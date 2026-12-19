// 05 — one authorized, reversible repair per lane.
// Only a fault that provably produced no effect is repairable: a handoff the far
// side definitively rejected, with nothing written on the other side. The inverse
// is recorded, so the repair itself can be undone. Bounded to one attempt per lane.
import { iso } from "./hash.js";

export const MAX_REPAIRS_PER_LANE = 1;
export const REVERSIBLE_REPAIR = "reset_rejected_handoff";
export const REPAIR_INVERSE = "reject the handoff again and archive the lane";

export async function attemptRepair(store, { job_id, effect_key, worker_id = "", fault = "", now = Date.now() } = {}) {
  const row = await store.findOne("admission", (entry) => entry.job_id === job_id);
  if (!row) return { repaired: false, reason: "NO_SUCH_JOB" };

  const used = Number(row.repair_attempts ?? 0);
  if (used >= MAX_REPAIRS_PER_LANE) return { repaired: false, reason: "REPAIR_BUDGET_EXHAUSTED" };

  // Never repair under someone else's live lease.
  if (row.lease_expires_at > now && row.lease_owner && row.lease_owner !== worker_id) {
    return { repaired: false, reason: "LEASE_HELD_BY_ANOTHER_WORKER" };
  }

  const outbox = await store.get("outbox", effect_key);
  if (!outbox) return { repaired: false, reason: "NO_HANDOFF" };
  if (outbox.state !== "rejected") return { repaired: false, reason: "NO_REVERSIBLE_REPAIR" };

  // A repair must never undo something that actually landed.
  const landed = await store.get("effects", effect_key);
  if (landed) return { repaired: false, reason: "EFFECT_ALREADY_LANDED" };

  const reset = await store.updateIf("outbox", effect_key, (current) => current.state === "rejected", {
    state: "pending",
    repair: REVERSIBLE_REPAIR,
    repair_inverse: REPAIR_INVERSE,
    repaired_at: iso(now),
  });
  if (!reset.updated) return { repaired: false, reason: "REPAIR_RACED" };

  const recorded = await store.updateIf("admission", row._key, () => true, {
    repair_attempts: used + 1,
    last_repair: {
      kind: REVERSIBLE_REPAIR,
      inverse: REPAIR_INVERSE,
      effect_key,
      fault: String(fault),
      at: iso(now),
    },
  });
  if (!recorded.updated) return { repaired: false, reason: "REPAIR_NOT_RECORDED" };

  return { repaired: true, kind: REVERSIBLE_REPAIR, inverse: REPAIR_INVERSE, attempts: used + 1 };
}