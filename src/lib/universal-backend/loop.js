// The reference loop: one source writer, one ordered path, every step recorded.
// It never acknowledges before admission is persisted, never sends before the
// handoff row exists, never replays an unknown result, and never writes a receipt
// that claims acceptance it did not get.
import { checkManifest } from "./manifest.js";
import { admit } from "./admission.js";
import { assertLease, checkpoint, claim, release } from "./lease.js";
import { deliver, handoff, reconcile } from "./outbox.js";
import { enforce, expire } from "./limits.js";
import { verifyResult, writeReceipt } from "./verifier.js";
import { iso, sha256 } from "./hash.js";

export async function runLoop({
  store,
  writer_id,
  manifest,
  packet,
  operation,
  key,
  transport,
  verifier,
  worker_id = "worker-1",
  clock = () => Date.now(),
  next_cost_minor = 0,
  turns_used = 0,
  effect_body = "",
}) {
  store.assertWriter(writer_id);
  const trace = [];
  const note = (step, detail = {}) => {
    trace.push({ step, at: iso(clock()), ...detail });
  };
  const finish = (result) => ({ trace, effects: 0, receipts: 0, completed: false, ...result });

  const authority = await checkManifest(manifest, { operation, role: "builder", now: clock(), tenant: manifest?.tenant });
  if (!authority.allowed) {
    note("authority_denied", { reason: authority.reason });
    return finish({ ran: false, reason: authority.reason, job_id: null });
  }

  const admission = await admit(store, { tenant: manifest.tenant, operation, key, packet, manifest, now: clock() });
  if (admission.denied) {
    note("admission_denied", { reason: admission.reason });
    return finish({ ran: false, reason: admission.reason, job_id: admission.job_id ?? null });
  }
  const job_id = admission.job_id;
  note(admission.duplicate ? "admission_replayed" : "admission_created", { job_id });

  const claimResult = await claim(store, job_id, worker_id, { now: clock() });
  if (!claimResult.claimed) {
    note("claim_refused", { reason: claimResult.reason });
    return finish({ ran: false, reason: claimResult.reason, job_id });
  }
  const token = claimResult.lease_token;
  note("claimed", { lease_token: token });

  const limits = await enforce(store, job_id, { manifest, now: clock(), next_cost_minor, turns_used });
  if (limits.action !== "continue") {
    // The job's deadline is not a session exit: it ends the work as `expired` so it
    // cannot be re-claimed, re-released and churned forever as a pending lane.
    if (limits.reason === "MANIFEST_EXPIRED") {
      const recorded = await expire(store, job_id, { reason: limits.reason, now: clock() });
      note("job_expired", { reason: limits.reason, recorded: recorded.expired });
      return finish({ ran: false, reason: limits.reason, job_id, job_state: "expired" });
    }
    await release(store, job_id, token, { now: clock(), detail: limits.reason });
    note("stopped_before_effect", { reason: limits.reason });
    return finish({ ran: false, reason: limits.reason, job_id, job_state: "queued" });
  }

  const saved = await checkpoint(store, job_id, token, { stage: "claimed", evidence: packet.packet_id, now: clock() });
  if (!saved.saved) {
    note("checkpoint_failed", { reason: saved.reason });
    return finish({ ran: false, reason: saved.reason, job_id });
  }

  // The fence is re-checked immediately before the effect, not only at claim time.
  const fenced = await assertLease(store, job_id, token, { now: clock() });
  if (!fenced.held) {
    note("lease_lost_before_effect", { reason: fenced.reason });
    return finish({ ran: false, reason: fenced.reason, job_id });
  }

  const effect_key = `${job_id}:effect`;
  const payload = { body: effect_body, work_order_id: packet.work_order_id };
  await handoff(store, { job_id, correlation_id: packet.packet_id, effect_key, payload, now: clock() });

  let delivery = await deliver(store, effect_key, transport, { now: clock() });
  let duplicate_suppressed = false;
  if (delivery.unknown) {
    note("delivery_unknown", { effect_key });
    const reconciled = await reconcile(store, effect_key, transport, { now: clock() });
    note("reconciled", { state: reconciled.state, duplicate_suppressed: Boolean(reconciled.duplicate_suppressed) });
    duplicate_suppressed = Boolean(reconciled.duplicate_suppressed);
    if (reconciled.state === "delivered") {
      delivery = { delivered: true, duplicate: true, reply_id: reconciled.reply_id };
    } else if (reconciled.state === "pending") {
      note("replay_after_reconciliation", { effect_key });
      delivery = await deliver(store, effect_key, transport, { now: clock() });
    }
  }
  if (!delivery.delivered) {
    await release(store, job_id, token, { now: clock(), detail: delivery.reason });
    note("delivery_failed", { reason: delivery.reason });
    return finish({ ran: false, reason: delivery.reason, job_id });
  }
  note("delivered", { effect_key, duplicate_suppressed });

  const observed = await transport.readBack(effect_key);
  if (!observed?.found) {
    await release(store, job_id, token, { now: clock(), detail: "EFFECT_NOT_OBSERVED" });
    note("effect_not_observed");
    return finish({ ran: false, reason: "EFFECT_NOT_OBSERVED", job_id });
  }

  const verification = await verifyResult(verifier, {
    job_id,
    effect_key,
    expected_effect_sha256: await sha256({ body: effect_body }),
    observed_effect_sha256: await sha256(observed.effect),
    builder_id: writer_id,
  });
  note("verified", { accepted: verification.accepted, reason: verification.reason, identity_state: verification.identity_state });

  const receipt = await writeReceipt(store, {
    job_id,
    effect_key,
    outcome: "effect_delivered",
    accepted: verification.accepted,
    reason: verification.reason,
    detail: duplicate_suppressed ? "reconciled after unknown, one effect" : "delivered once",
    now: clock(),
  });
  note("receipt_written", { receipt_id: receipt.receipt.receipt_id, acceptance: receipt.receipt.acceptance, duplicate: receipt.duplicate });

  const row = await store.findOne("admission", (entry) => entry.job_id === job_id);
  const completed = await store.updateIf("admission", row._key, (current) => current.lease_token === token, {
    status: "done",
    receipt_id: receipt.receipt.receipt_id,
    finished_at: iso(clock()),
    lease_owner: "",
    lease_expires_at: 0,
  });
  note(completed.updated ? "completed" : "completion_refused", { lease_token: token });

  return finish({
    ran: true,
    reason: "",
    job_id,
    admitted: !admission.duplicate,
    delivered: true,
    duplicate_suppressed,
    accepted: verification.accepted,
    verification_reason: verification.reason,
    receipt_id: receipt.receipt.receipt_id,
    receipts: receipt.duplicate ? 0 : 1,
    effects: 1,
    completed: completed.updated,
  });
}