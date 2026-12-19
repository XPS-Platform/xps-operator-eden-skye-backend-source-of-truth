// 06 — a verifier that is not the builder, and one durable receipt per effect.
// The verifier's identity and readiness are explicit state, not an assumption. A
// receipt is written either way; only an accepted receipt may be promoted, and
// promotion needs a separate owner authorisation that this loop does not hold.
import { iso, sha256 } from "./hash.js";

export const receiptIdFor = async (jobId, effectKey) => `rcpt_${(await sha256(`${jobId}|${effectKey}`)).slice(0, 32)}`;

export function createVerifier({ verifier_id, builder_id, ready = false, evidence_scope = "" }) {
  return Object.freeze({
    verifier_id: String(verifier_id),
    builder_id: String(builder_id),
    ready: Boolean(ready),
    identity_state: ready ? "verified" : "unverified",
    evidence_scope: String(evidence_scope),
  });
}

export async function verifyResult(verifier, { job_id, effect_key, expected_effect_sha256, observed_effect_sha256, builder_id }) {
  if (!verifier) return { accepted: false, reason: "VERIFIER_MISSING", identity_state: "unverified" };
  if (!verifier.ready) return { accepted: false, reason: "VERIFIER_NOT_READY", identity_state: verifier.identity_state };
  if (verifier.verifier_id === String(builder_id ?? verifier.builder_id)) {
    return { accepted: false, reason: "VERIFIER_NOT_INDEPENDENT", identity_state: verifier.identity_state };
  }
  if (!expected_effect_sha256 || expected_effect_sha256 !== observed_effect_sha256) {
    return { accepted: false, reason: "EFFECT_MISMATCH", identity_state: verifier.identity_state };
  }
  return { accepted: true, reason: "", identity_state: verifier.identity_state, job_id, effect_key };
}

// insertIfAbsent on the deterministic id: a retry, or two concurrent completions,
// cannot mint a second receipt for the same effect.
export async function writeReceipt(store, { job_id, effect_key, outcome, accepted, reason = "", detail = "", duration_ms = 0, now = Date.now() }) {
  const receipt_id = await receiptIdFor(job_id, effect_key);
  const row = {
    job_id,
    receipt_id,
    effect_key,
    outcome: String(outcome),
    acceptance: accepted ? "pass" : `blocked: ${reason}`,
    detail: String(detail),
    duration_ms: Number(duration_ms),
    created_at: iso(now),
  };
  const result = await store.insertIfAbsent("receipts", receipt_id, row);
  return result.inserted ? { created: true, receipt: result.row } : { created: false, duplicate: true, receipt: result.row };
}

// Not enabled by this loop: promotion requires an accepted receipt and an owner grant.
export async function requestPromotion(store, receiptId) {
  const receipt = await store.get("receipts", receiptId);
  if (!receipt) return { promotion: "denied", reason: "RECEIPT_MISSING" };
  if (receipt.acceptance !== "pass") return { promotion: "denied", reason: "RECEIPT_NOT_ACCEPTED" };
  return { promotion: "owner_authorisation_required", reason: "PROMOTION_NOT_ENABLED" };
}