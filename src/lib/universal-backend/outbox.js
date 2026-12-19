// 04 — durable handoff and reconciliation.
// One outbox row per effect key, written before the send. An attempt whose answer is
// lost becomes `unknown`, and an unknown is never retried blind: it is read back
// from the far side first, and only a confirmed absence allows a replay.
import { iso } from "./hash.js";

export async function handoff(store, { job_id, correlation_id, effect_key, payload, now = Date.now() }) {
  if (!effect_key) throw new Error("EFFECT_KEY_REQUIRED");
  const row = {
    job_id,
    correlation_id: String(correlation_id),
    effect_key: String(effect_key),
    payload,
    state: "pending",
    attempts: 0,
    provider_reply_id: "",
    created_at: iso(now),
  };
  const result = await store.insertIfAbsent("outbox", effect_key, row);
  return result.inserted ? { created: true, row: result.row } : { created: false, row: result.row };
}

export async function deliver(store, effectKey, transport, { now = Date.now() } = {}) {
  const row = await store.get("outbox", effectKey);
  if (!row) return { delivered: false, reason: "NO_HANDOFF" };
  if (row.state === "delivered") return { delivered: true, duplicate: true, reply_id: row.provider_reply_id };
  if (row.state === "unknown") return { delivered: false, reason: "RECONCILE_REQUIRED" };

  const attempts = row.attempts + 1;
  await store.updateIf("outbox", effectKey, (current) => current.attempts === row.attempts, { attempts, state: "in_flight" });
  try {
    const reply = await transport.send(row.payload, { effect_key: effectKey, correlation_id: row.correlation_id });
    await store.updateIf("outbox", effectKey, () => true, {
      state: "delivered",
      provider_reply_id: String(reply?.reply_id ?? ""),
      delivered_at: iso(now),
    });
    return { delivered: true, duplicate: false, reply_id: String(reply?.reply_id ?? "") };
  } catch (error) {
    // The effect may or may not have landed. Record the doubt; do not guess.
    await store.updateIf("outbox", effectKey, () => true, {
      state: "unknown",
      error: String(error?.message ?? "DELIVERY_UNKNOWN").slice(0, 200),
      unknown_at: iso(now),
    });
    return { delivered: false, unknown: true, reason: "DELIVERY_UNKNOWN" };
  }
}

export async function reconcile(store, effectKey, transport, { now = Date.now() } = {}) {
  const row = await store.get("outbox", effectKey);
  if (!row) return { reconciled: false, reason: "NO_HANDOFF" };
  if (row.state === "delivered") {
    return { reconciled: true, state: "delivered", reply_id: row.provider_reply_id, replayed: false };
  }

  const found = await transport.readBack(effectKey);
  if (found?.found) {
    await store.updateIf("outbox", effectKey, () => true, {
      state: "delivered",
      provider_reply_id: String(found.reply_id ?? ""),
      reconciled_at: iso(now),
    });
    return { reconciled: true, state: "delivered", reply_id: String(found.reply_id ?? ""), replayed: false, duplicate_suppressed: true };
  }

  // Confirmed absent: the replay is now a decision backed by evidence.
  await store.updateIf("outbox", effectKey, () => true, { state: "pending", reconciled_at: iso(now) });
  return { reconciled: true, state: "pending", replayed: false };
}