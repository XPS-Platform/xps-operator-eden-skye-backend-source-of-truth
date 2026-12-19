// One bounded unit of work, resumed from durable memory.
// The worker never decides what it is allowed to do: the stored manifest decides, the
// stored approved packet decides which operation, and the stored admission key keeps
// the job id stable across processes. A stop control is checked before anything else.
import { checkManifest } from "../manifest.js";
import { verifyPacket } from "../intake.js";
import { jobIdFor } from "../admission.js";
import { effectKeyFor, openSession, resumeJob, runSession } from "../session.js";
import { reconcile } from "../outbox.js";
import { iso } from "../hash.js";
import {
  latestOf,
  readControl,
  readOnce,
  recordDecision,
  recordEvent,
  saveCheckpoint,
  saveResult,
} from "./memory.js";

// The only reasons a second attempt is allowed: the effect was not observed, or the
// delivery answer was lost. Anything else holds with the exact blocker.
const TRANSIENT = new Set(["EFFECT_NOT_OBSERVED", "DELIVERY_UNKNOWN"]);

export async function runUnit({ store, work_id, now, worker_id, transport, verifier, effect_body }) {
  const stop = readControl(store, "stop");
  if (stop?.stopped) return { ran: false, reason: "STOP_CONTROL_SET", work_id, effects: 0, receipts: 0 };

  const intent = readOnce(store, "intent", work_id);
  const contract = latestOf(store, "contract", work_id);
  const packetRow = readOnce(store, "packet", work_id);
  const manifestRow = readOnce(store, "manifest", work_id);
  const missing = [
    !intent && "intent",
    !contract && "contract",
    !packetRow && "packet",
    !manifestRow && "manifest",
  ].filter(Boolean);
  if (missing.length) {
    await recordEvent(store, { work_id, kind: "held", detail: { reason: "DURABLE_MEMORY_INCOMPLETE", missing }, at: now });
    return { ran: false, reason: "DURABLE_MEMORY_INCOMPLETE", missing, work_id, effects: 0, receipts: 0 };
  }

  // Re-verified from disk, every time: an edited packet fails its own seal.
  const packet = packetRow.body;
  const seal = await verifyPacket(packet);
  if (!seal.valid) {
    await recordEvent(store, { work_id, kind: "held", detail: { reason: `PACKET_${seal.reason}` }, at: now });
    await recordDecision(store, { work_id, decision: "hold_invalid_packet", detail: { reason: seal.reason }, at: now });
    return { ran: false, reason: `PACKET_${seal.reason}`, work_id, effects: 0, receipts: 0 };
  }

  const manifest = manifestRow.body;
  const authority = await checkManifest(manifest, { operation: packet.operation, now, role: "builder", tenant: manifest.tenant });
  if (!authority.allowed) {
    await recordEvent(store, { work_id, kind: "held", detail: { reason: authority.reason }, at: now });
    await recordDecision(store, { work_id, decision: "hold_authority", detail: { reason: authority.reason }, at: now });
    return { ran: false, reason: authority.reason, work_id, effects: 0, receipts: 0 };
  }

  const key = intent.body.admission_key;
  const job_id = await jobIdFor(manifest.tenant, packet.operation, key);
  const effect_key = effectKeyFor(job_id);

  // No admission row yet means this is the first attempt: the loop admits it, using
  // the stored key, so the job id is the same one every later process computes.
  const resume = await resumeJob(store, job_id, { now, transport });
  const first_attempt = resume.status === "missing";
  if (!first_attempt && !resume.resumable) {
    await recordDecision(store, { work_id, decision: "not_resumed", detail: { job_id, reason: resume.reason, status: resume.status }, at: now });
    return { ran: false, reason: resume.reason, job_id, work_id, status: resume.status, effects: 0, receipts: 0 };
  }

  // An attempt that was interrupted may or may not have landed. Read it back before
  // retrying it; the effect row is the evidence either way.
  let recovery = "none";
  const outbox = store.get("outbox", effect_key);
  if (outbox && outbox.state === "in_flight") {
    const reconciled = await reconcile(store, effect_key, transport, { now });
    recovery = reconciled.state === "delivered" ? "effect_found_no_resend" : "effect_absent_safe_to_send";
    await recordEvent(store, { work_id, kind: "recovery", detail: { job_id, outbox_state: "in_flight", result: recovery }, at: now });
  }

  await saveCheckpoint(store, work_id, {
    job_id,
    stage: "resuming",
    prior_status: resume.status,
    prior_attempts: resume.attempts ?? 0,
    recovery,
    at: iso(now),
  });

  const session = await openSession({ work_id, job_id, owner: worker_id, now, wall_clock_ms: 60_000, max_steps: 1 });
  const loopArgs = {
    store,
    manifest,
    packet,
    operation: packet.operation,
    key,
    transport,
    verifier,
    effect_body: effect_body ?? `sandbox-os unit ${work_id} :: work_order ${packet.work_order_id}`,
    next_cost_minor: 0,
    turns_used: 0,
  };

  let result = await runSession({ ...loopArgs, session, now, steps: 0, clock: () => now, writer_id: store.writer_id });

  if (!result.completed && TRANSIENT.has(String(result.reason))) {
    const retrySession = await openSession({ work_id, job_id, owner: `${worker_id}-retry`, now, wall_clock_ms: 60_000, max_steps: 1 });
    result = await runSession({ ...loopArgs, session: retrySession, now, steps: 0, clock: () => now, writer_id: store.writer_id });
    recovery = `${recovery}+one_bounded_retry`;
  }

  await saveResult(store, effect_key, {
    job_id,
    outcome: String(result.reason || result.status || (result.completed ? "done" : "unknown")),
    receipt_id: result.receipt_id ?? "",
    accepted: Boolean(result.accepted),
    duplicate_suppressed: Boolean(result.duplicate_suppressed),
    effects: Number(result.effects ?? 0),
    receipts: Number(result.receipts ?? 0),
    recovery,
    at: iso(now),
  });

  await saveCheckpoint(store, work_id, {
    job_id,
    session_id: result.session_id ?? session.session_id,
    stage: result.completed ? "unit_done" : "unit_held",
    reason: String(result.reason ?? ""),
    receipt_id: result.receipt_id ?? "",
    recovery,
    at: iso(now),
  });

  await recordEvent(store, {
    work_id,
    kind: result.completed ? "unit_done" : "unit_held",
    detail: {
      job_id,
      receipt_id: result.receipt_id ?? null,
      reason: result.reason || "",
      effects: Number(result.effects ?? 0),
      receipts: Number(result.receipts ?? 0),
      duplicate_suppressed: Boolean(result.duplicate_suppressed),
      recovery,
    },
    at: now,
  });

  if (!result.completed) {
    await recordDecision(store, {
      work_id,
      decision: "hold_with_blocker",
      detail: { job_id, blocker: String(result.reason || result.status || "UNKNOWN") },
      at: now,
    });
  }

  return {
    ran: Boolean(result.ran),
    job_id,
    work_id,
    status: result.job_state ?? resume.status,
    completed: Boolean(result.completed),
    reason: String(result.reason ?? ""),
    receipt_id: result.receipt_id ?? null,
    effects: Number(result.effects ?? 0),
    receipts: Number(result.receipts ?? 0),
    duplicate_suppressed: Boolean(result.duplicate_suppressed),
    recovery,
  };
}