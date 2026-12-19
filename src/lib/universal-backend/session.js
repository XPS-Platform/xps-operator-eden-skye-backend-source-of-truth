// SESSION vs WORK.
// A session is a disposable execution window: one owner, a wall-clock cap, a step
// cap. It is never the work. The work is the admitted job: it outlives every
// session, keeps its checkpoint, its attempts and its one effect key.
// A session that ends — cap reached, worker exit, crash — leaves the job resumable.
// It never marks the job done, cancelled or expired, and it never extends the
// manifest's deadline, widens the scope, or overrides pause/cancel/spend controls.
import { iso, sha256 } from "./hash.js";
import { claim, release } from "./lease.js";
import { reconcile } from "./outbox.js";
import { runLoop } from "./loop.js";

export const SESSION_VERSION = "ub.session/1";
export const DEFAULT_SESSION_MS = 5 * 60_000;
export const DEFAULT_SESSION_STEPS = 4;
export const SESSION_OUTCOMES = Object.freeze(["exited", "expired", "failed"]);

// Job states that no session may resume: the work itself ended.
const TERMINAL = ["done", "cancelled", "expired", "archived_blocked"];
// Held states: the work is not ended, but it is not ours to pick up either.
const HELD = ["paused", "awaiting_owner"];

export const effectKeyFor = (jobId) => `${jobId}:effect`;

export async function openSession({
  work_id = "",
  job_id,
  owner = "worker-1",
  now = Date.now(),
  wall_clock_ms = DEFAULT_SESSION_MS,
  max_steps = DEFAULT_SESSION_STEPS,
}) {
  if (!job_id) throw new Error("JOB_ID_REQUIRED");
  const started_at = iso(now);
  return Object.freeze({
    schema_version: SESSION_VERSION,
    session_id: `ses_${(await sha256(`${job_id}|${owner}|${started_at}`)).slice(0, 24)}`,
    work_id: String(work_id),
    job_id: String(job_id),
    owner: String(owner),
    started_at,
    deadline_ms: Number(now) + Number(wall_clock_ms),
    max_steps: Number(max_steps),
  });
}

// The session budget, never the job budget. Running out here ends the window.
export function sessionBudget(session, now = Date.now(), steps = 0) {
  if (!session) return { open: false, expired: false, reason: "SESSION_MISSING", remaining_ms: 0, steps_left: 0 };
  const remaining_ms = Math.max(0, Number(session.deadline_ms) - Number(now));
  const steps_left = Math.max(0, Number(session.max_steps) - Number(steps));
  const reason = remaining_ms === 0 ? "SESSION_EXPIRED" : steps_left === 0 ? "SESSION_STEPS_EXHAUSTED" : "";
  return { open: !reason, expired: Boolean(reason), reason, remaining_ms, steps_left };
}

// Closing a session records the window only. It touches no job status.
// A graceful exit hands the lease back so the next session resumes at once; a crash
// leaves the lease to expire, and the incrementing token fences the dead writer.
export async function closeSession(store, session, { outcome = "exited", now = Date.now(), steps = 0, lease_token = 0, detail = "" } = {}) {
  const safe = SESSION_OUTCOMES.includes(outcome) ? outcome : "failed";
  const result = await store.insertIfAbsent("sessions", session.session_id, {
    session_id: session.session_id,
    work_id: session.work_id,
    job_id: session.job_id,
    owner: session.owner,
    outcome: safe,
    steps: Number(steps),
    started_at: session.started_at,
    ended_at: iso(now),
    detail: String(detail).slice(0, 200),
  });
  const released = lease_token
    ? Boolean((await release(store, session.job_id, lease_token, { now, status: "queued", detail: `session_${safe}` })).released)
    : false;
  return { closed: result.inserted, session_id: session.session_id, outcome: safe, released };
}

// Read the work, fence nothing, decide nothing: report what a new session inherits.
// An ambiguous prior effect is reconciled here, before any new step is attempted.
export async function resumeJob(store, jobId, { now = Date.now(), transport = null } = {}) {
  const row = await store.findOne("admission", (entry) => entry.job_id === jobId);
  if (!row) return { resumable: false, ready_now: false, reason: "NO_SUCH_JOB", job_id: jobId, status: "missing" };

  const status = String(row.status);
  if (TERMINAL.includes(status)) return { resumable: false, ready_now: false, reason: `JOB_${status.toUpperCase()}`, job_id: jobId, status };
  if (HELD.includes(status)) return { resumable: false, ready_now: false, reason: `JOB_${status.toUpperCase()}`, job_id: jobId, status };

  const effect_key = effectKeyFor(jobId);
  const outbox = await store.get("outbox", effect_key);
  let prior_effect = outbox?.state ?? "none";
  let reconciled = false;
  if (outbox?.state === "unknown" && transport) {
    prior_effect = (await reconcile(store, effect_key, transport, { now })).state;
    reconciled = true;
  }

  const lease_live = Number(row.lease_expires_at ?? 0) > Number(now);
  return {
    resumable: true,
    ready_now: status === "queued" || (status === "claimed" && !lease_live),
    reason: "",
    job_id: jobId,
    status,
    effect_key,
    prior_effect,
    reconciled,
    lease_live,
    lease_owner: row.lease_owner ?? "",
    checkpoint: row.checkpoint ?? null,
    attempts: Number(row.attempts ?? 0),
    next: prior_effect === "delivered" ? "complete_from_existing_effect" : prior_effect === "rejected" ? "repair_or_archive" : "effect_pending",
  };
}

// One session, at most one bounded step, through the existing loop.
// The loop claims with a fresh token (that is the fence), re-checks the manifest and
// the spend/turn limits, and writes a receipt only when the effect was observed.
export async function runSession({ store, session, now = Date.now(), steps = 0, clock, ...loopArgs }) {
  const budget = sessionBudget(session, now, steps);
  const before = await store.findOne("admission", (entry) => entry.job_id === session.job_id);
  const beforeState = String(before?.status ?? "missing");

  if (!budget.open) {
    const closed = await closeSession(store, session, { outcome: "expired", now, steps, detail: budget.reason });
    return {
      session_id: session.session_id,
      ran: false,
      reason: budget.reason,
      job_state: beforeState,
      resumable: ["queued", "claimed"].includes(beforeState),
      ready_now: beforeState === "queued",
      completed: false,
      effects: 0,
      receipts: 0,
      receipt_id: null,
      released: closed.released,
    };
  }

  const result = await runLoop({
    ...loopArgs,
    store,
    writer_id: loopArgs.writer_id ?? store.writer_id,
    worker_id: session.owner,
    clock: clock ?? (() => now),
  });
  const after = await store.findOne("admission", (entry) => entry.job_id === session.job_id);
  const job_state = String(after?.status ?? "missing");
  await closeSession(store, session, { outcome: "exited", now, steps: steps + 1, detail: result.reason || "step_done" });

  return {
    ...result,
    session_id: session.session_id,
    job_state,
    resumable: ["queued", "claimed"].includes(job_state),
    ready_now: job_state === "queued",
    completed: job_state === "done",
  };
}

// Exposed so a caller can fence a stale writer without running a step: the claim is
// the fence, and a token that is one higher refuses the previous owner's writes.
export const fence = (store, jobId, owner, options = {}) => claim(store, jobId, owner, options);