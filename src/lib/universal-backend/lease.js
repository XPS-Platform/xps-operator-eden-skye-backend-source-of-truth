// 03 — the fenced lease over one admitted job.
// A claim is a compare-and-set: it wins only if the row is still the one that was
// read and the lease is free. Every lease carries a token that increments, so a
// worker that wakes up after expiry cannot complete work under a dead lease.
import { iso } from "./hash.js";

export const DEFAULT_LEASE_MS = 30_000;
const CLAIMABLE = ["queued", "claimed"];

export async function claim(store, jobId, workerId, { now = Date.now(), leaseMs = DEFAULT_LEASE_MS } = {}) {
  if (!workerId) return { claimed: false, reason: "WORKER_REQUIRED" };
  const row = await store.findOne("admission", (entry) => entry.job_id === jobId);
  if (!row) return { claimed: false, reason: "NO_SUCH_JOB" };
  if (!CLAIMABLE.includes(row.status)) return { claimed: false, reason: `JOB_${String(row.status).toUpperCase()}` };
  if (row.lease_expires_at > now) return { claimed: false, reason: `LEASE_HELD_BY_${row.lease_owner || "UNKNOWN"}` };

  const token = row.lease_token + 1;
  const result = await store.updateIf(
    "admission",
    row._key,
    (current) =>
      current.lease_token === row.lease_token &&
      current.lease_expires_at <= now &&
      CLAIMABLE.includes(current.status),
    {
      status: "claimed",
      lease_owner: workerId,
      lease_token: token,
      lease_expires_at: now + leaseMs,
      claimed_at: iso(now),
      attempts: row.attempts + 1,
    },
  );
  if (!result.updated) return { claimed: false, reason: "CLAIM_RACED" };
  return { claimed: true, lease_token: token, lease_expires_at: result.row.lease_expires_at, attempts: result.row.attempts };
}

export async function assertLease(store, jobId, leaseToken, { now = Date.now() } = {}) {
  const row = await store.findOne("admission", (entry) => entry.job_id === jobId);
  if (!row) return { held: false, reason: "NO_SUCH_JOB" };
  if (row.status !== "claimed") return { held: false, reason: `JOB_${String(row.status).toUpperCase()}` };
  if (row.lease_token !== leaseToken) return { held: false, reason: "LEASE_SUPERSEDED" };
  if (row.lease_expires_at <= now) return { held: false, reason: "LEASE_EXPIRED" };
  return { held: true, reason: "", row };
}

// Durable checkpoint: written under the live lease, survives a restart because the
// store persists it. A superseded lease cannot move the checkpoint.
export async function checkpoint(store, jobId, leaseToken, { stage, evidence = "", now = Date.now() }) {
  const lease = await assertLease(store, jobId, leaseToken, { now });
  if (!lease.held) return { saved: false, reason: lease.reason };
  const result = await store.updateIf(
    "admission",
    lease.row._key,
    (current) => current.lease_token === leaseToken && current.lease_expires_at > now,
    { checkpoint: { stage: String(stage), evidence: String(evidence), at: iso(now), lease_token: leaseToken } },
  );
  return result.updated ? { saved: true, checkpoint: result.row.checkpoint } : { saved: false, reason: "CHECKPOINT_RACED" };
}

export async function release(store, jobId, leaseToken, { now = Date.now(), status = "queued", detail = "" } = {}) {
  const row = await store.findOne("admission", (entry) => entry.job_id === jobId);
  if (!row) return { released: false, reason: "NO_SUCH_JOB" };
  const result = await store.updateIf(
    "admission",
    row._key,
    (current) => current.lease_token === leaseToken,
    // A release ends a session, not the job: `finished_at` stays reserved for the
    // states that actually end the work (done, cancelled, expired, archived).
    { status, lease_owner: "", lease_expires_at: 0, last_exit_at: iso(now), last_exit_status: status, detail },
  );
  return result.updated ? { released: true } : { released: false, reason: "LEASE_SUPERSEDED" };
}