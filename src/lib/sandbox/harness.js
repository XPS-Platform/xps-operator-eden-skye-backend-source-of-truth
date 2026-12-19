// The adapter contract for one no-model execution, and the fixtures that prove
// its controls. Pure functions: no network, no provider, no model, no database.
// The Vercel adapter implements this contract; until the sandbox's isolation and
// cost can be read back and verified, external execution stays held.

export const PACKET_VERSION = "xps.packet/1";
export const LEASE_MS = 5_000;

export function buildPacket({ jobId, workOrderSha256, scope, expectedOutcome, spendAuthorized, rollbackRef }) {
  if (!jobId || !workOrderSha256) throw new Error("PACKET_INCOMPLETE: job id and work order hash are required");
  return Object.freeze({
    packet_version: PACKET_VERSION,
    job_id: jobId,
    work_order_sha256: workOrderSha256,
    scope: Object.freeze([...(scope ?? [])]),
    expected_outcome: expectedOutcome,
    idempotency_key: `${jobId}:effect`,
    budget: { spend_authorized: spendAuthorized === true },
    egress: "deny-all",
    rollback_ref: rollbackRef ?? "",
  });
}

export function validatePacket(packet) {
  if (!packet || packet.packet_version !== PACKET_VERSION) return { ok: false, reason: "UNKNOWN_PACKET_VERSION" };
  if (!packet.job_id || !packet.work_order_sha256) return { ok: false, reason: "PACKET_INCOMPLETE" };
  if (!Array.isArray(packet.scope) || !packet.scope.length) return { ok: false, reason: "SCOPE_EMPTY" };
  if (packet.egress !== "deny-all") return { ok: false, reason: "EGRESS_NOT_DENIED" };
  if (!packet.budget?.spend_authorized) return { ok: false, reason: "SPEND_NOT_AUTHORIZED" };
  return { ok: true, reason: "" };
}

export const newJob = (jobId = "job") => ({
  job_id: jobId,
  idempotency_key: `${jobId}:effect`,
  status: "queued",
  fence: 0,
  worker: "",
  lease_expires_at: 0,
  effects: [],
  receipts: [],
  outcome: null,
  spend_denied: false,
});

const ok = (extra = {}) => ({ ok: true, ...extra });
const deny = (reason) => ({ ok: false, reason });

// Claim with an expiring fence. Only an expired lease can be taken, and taking it
// increments the fence, so a worker that comes back late is stale by construction.
export function claim(job, now, worker) {
  if (job.status === "cancelled") return deny("JOB_CANCELLED");
  if (job.status === "paused") return deny("JOB_PAUSED");
  if (job.status === "done") return deny("JOB_DONE");
  if (job.lease_expires_at > now) return deny(`LEASE_HELD_BY:${job.worker}`);
  job.fence += 1;
  job.status = "claimed";
  job.worker = worker;
  job.lease_expires_at = now + LEASE_MS;
  return ok({ fence: job.fence });
}

// The external effect happens, then the local receipt does not: the interruption
// point the acceptance plan names. The outcome is recorded as unknown, never assumed.
export function applyEffect(job, fence, { spendAuthorized }) {
  if (job.status !== "claimed") return deny("NOT_CLAIMED");
  if (fence !== job.fence) return deny("STALE_FENCE");
  if (!spendAuthorized) {
    job.spend_denied = true;
    return deny("SPEND_NOT_AUTHORIZED");
  }
  if (job.effects.length) return deny("EFFECT_ALREADY_APPLIED");
  job.effects.push(`${job.idempotency_key}:${fence}`);
  job.outcome = { state: "unknown", provider_ref: `ref-${fence}` };
  return ok({ provider_ref: job.outcome.provider_ref, outcome: "unknown" });
}

// Reconcile against the provider's record before any replay.
export function reconcile(job, fence, providerSaysApplied) {
  if (fence !== job.fence) return deny("STALE_FENCE");
  if (!job.outcome) return deny("NO_OUTCOME_TO_RECONCILE");
  if (providerSaysApplied !== true) return deny("PROVIDER_DISAGREES");
  job.outcome.state = "settled";
  return ok({ settled: true });
}

export function complete(job, fence) {
  if (fence !== job.fence) return deny("STALE_FENCE");
  if (job.status === "cancelled") return deny("JOB_CANCELLED");
  if (job.receipts.length) return { ...ok({ duplicate: true }), receipts: job.receipts.length };
  if (job.outcome && job.outcome.state !== "settled") return deny("UNRECONCILED_OUTCOME");
  job.receipts.push(`rcpt-${job.fence}`);
  job.status = "done";
  job.lease_expires_at = 0;
  return ok({ duplicate: false, receipt: job.receipts[0], receipts: 1 });
}

export function cancel(job) {
  job.status = "cancelled";
  job.lease_expires_at = 0;
  return ok();
}

export function pause(job) {
  if (job.status === "done" || job.status === "cancelled") return deny(`CANNOT_PAUSE_${job.status.toUpperCase()}`);
  job.status = "paused";
  return ok({ fence: job.fence });
}

export function resume(job) {
  if (job.status !== "paused") return deny("NOT_PAUSED");
  job.status = "claimed";
  return ok({ fence: job.fence });
}

export const readback = (job) => ({
  status: job.status,
  fence: job.fence,
  effects: job.effects.length,
  receipts: job.receipts.length,
  spend_denied: job.spend_denied,
  outcome: job.outcome?.state ?? null,
});