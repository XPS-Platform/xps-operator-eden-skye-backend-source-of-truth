// 05 — bounded repair, pause/cancel/expiry, and archive with unblock criteria.
// The worker stops itself. Only an owner action escalates to an owner, and archiving
// one blocked job never stops an independent one.
import { checkManifest } from "./manifest.js";
import { iso } from "./hash.js";

const STOP_STATES = { paused: "JOB_PAUSED", cancelled: "JOB_CANCELLED", archived_blocked: "JOB_ARCHIVED_BLOCKED", done: "JOB_DONE" };

export async function enforce(store, jobId, { manifest, now = Date.now(), spend_minor = 0, next_cost_minor = 0, turns_used = 0 }) {
  const row = await store.findOne("admission", (entry) => entry.job_id === jobId);
  if (!row) return { action: "stop", reason: "NO_SUCH_JOB" };
  if (STOP_STATES[row.status]) return { action: "stop", reason: STOP_STATES[row.status] };

  const authority = await checkManifest(manifest, {
    operation: row.operation,
    role: "builder",
    now,
    spend_minor,
    next_cost_minor,
    turns_used,
    tenant: row.tenant,
  });
  if (!authority.allowed) return { action: "stop", reason: authority.reason };
  return { action: "continue", reason: "" };
}

async function setState(store, jobId, patch) {
  const row = await store.findOne("admission", (entry) => entry.job_id === jobId);
  if (!row) return { ok: false, reason: "NO_SUCH_JOB" };
  const result = await store.updateIf("admission", row._key, () => true, patch);
  return { ok: result.updated, row: result.row };
}

export const pause = (store, jobId, { reason = "", now = Date.now() } = {}) =>
  setState(store, jobId, { status: "paused", pause_reason: String(reason), paused_at: iso(now), lease_owner: "", lease_expires_at: 0 });

export const resume = (store, jobId, { now = Date.now() } = {}) =>
  setState(store, jobId, { status: "queued", resume_reason: "", resumed_at: iso(now) });

export const cancel = (store, jobId, { reason = "", now = Date.now() } = {}) =>
  setState(store, jobId, { status: "cancelled", cancel_reason: String(reason), cancelled_at: iso(now), lease_owner: "", lease_expires_at: 0 });

// A blocked job is archived with the exact blocker and what would unblock it, so it
// can be picked up later without re-deriving why it stopped.
export async function archive(store, jobId, { blocker, unblock_criteria, now = Date.now() } = {}) {
  if (!blocker) return { archived: false, reason: "BLOCKER_REQUIRED" };
  if (!unblock_criteria) return { archived: false, reason: "UNBLOCK_CRITERIA_REQUIRED" };
  const result = await setState(store, jobId, {
    status: "archived_blocked",
    blocker: String(blocker),
    unblock_criteria: String(unblock_criteria),
    archived_at: iso(now),
    lease_owner: "",
    lease_expires_at: 0,
  });
  return { archived: result.ok, reason: result.ok ? "" : result.reason };
}