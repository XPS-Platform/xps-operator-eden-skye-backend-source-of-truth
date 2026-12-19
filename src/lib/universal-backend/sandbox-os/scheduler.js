// A small deterministic scheduler tick, with its own durable cursor and slot lease.
// One policy for a missed wake: every missed slot collapses into a single catch-up
// run. The same slot can never be opened twice, because the slot row is the key.
import { iso } from "../hash.js";
import { readControl, recordDecision, recordEvent } from "./memory.js";

export const SLOT_MS = 15 * 60_000;
export const CATCH_UP_POLICY = "collapse_to_one";
export const MAX_MISSED_SLOTS = 96; // 24 hours at 15 minutes: past that, hold, do not catch up
export const DEFAULT_SLOT_LEASE_MS = 30_000;
const CURSOR = "control/cursor";

export const slotKeyFor = (now) => `${iso(Math.floor(Number(now) / SLOT_MS) * SLOT_MS).slice(0, 16)}Z`;

export async function claimSlot({ store, slot_key, now, worker_id, lease_ms = DEFAULT_SLOT_LEASE_MS }) {
  const key = `slot/${slot_key}`;
  const row = store.get("schedule", key);
  if (!row) return { claimed: false, reason: "NO_SLOT_FOR_WAKE" };
  if (row.state === "closed") return { claimed: false, reason: "SLOT_CLOSED" };
  if (Number(row.lease_expires_at) > now) return { claimed: false, reason: `SLOT_LEASED_BY_${row.lease_owner || "UNKNOWN"}` };

  const token = Number(row.lease_token) + 1;
  const result = await store.updateIf(
    "schedule",
    key,
    (current) => Number(current.lease_expires_at) <= now && current.state !== "closed",
    { state: "claimed", lease_owner: worker_id, lease_token: token, lease_expires_at: now + lease_ms, claimed_at: iso(now) },
  );
  if (!result.updated) return { claimed: false, reason: "SLOT_CLAIM_RACED" };
  return { claimed: true, lease_token: token, slot: result.row };
}

export const closeSlot = (store, slot_key, token, { now, detail = "" }) =>
  store.updateIf("schedule", `slot/${slot_key}`, (current) => Number(current.lease_token) === Number(token), {
    state: "closed",
    closed_at: iso(now),
    detail: String(detail).slice(0, 200),
  });

async function openSlot({ store, slot_key, now, work_id, missed }) {
  const slot_at = Date.parse(slot_key);
  const row = {
    slot_key,
    slot_at,
    work_id,
    policy: missed > 0 ? CATCH_UP_POLICY : "none",
    missed,
    catch_up_for: missed > 0 ? `${missed} missed slot(s) collapsed into this one` : "",
    state: "open",
    lease_owner: "",
    lease_token: 0,
    lease_expires_at: 0,
    opened_at: iso(now),
  };
  const result = await store.insertIfAbsent("schedule", `slot/${slot_key}`, row);
  return { opened: result.inserted, duplicate: !result.inserted, slot: result.row };
}

// The tick decides only whether a slot may run. It does not run work itself.
export async function tick({ store, now = Date.now(), work_id, worker_id = "scheduler-1", lease_ms = DEFAULT_SLOT_LEASE_MS }) {
  const stop = readControl(store, "stop");
  if (stop?.stopped) return { ran: false, reason: "STOP_CONTROL_SET", slot_key: null, slot: null };

  const cursor = store.get("control", CURSOR);
  const slot_key = slotKeyFor(now);

  if (cursor && String(cursor.last_slot_key) > slot_key) {
    return { ran: false, reason: "CLOCK_BEFORE_CURSOR", slot_key, cursor: cursor.last_slot_key, slot: null };
  }

  if (cursor && String(cursor.last_slot_key) === slot_key) {
    const existing = store.get("schedule", `slot/${slot_key}`);
    return { ran: false, duplicate: true, reason: "SLOT_ALREADY_OPENED", slot_key, slot: existing };
  }

  const missed = cursor ? Math.max(0, Math.floor((now - Number(cursor.last_slot_at)) / SLOT_MS) - 1) : 0;
  if (missed > MAX_MISSED_SLOTS) {
    await recordEvent(store, { work_id, kind: "catch_up_refused", detail: { missed, policy: CATCH_UP_POLICY }, at: now });
    await recordDecision(store, { work_id, decision: "hold_stale_catch_up", detail: { missed }, at: now });
    return { ran: false, reason: "CATCH_UP_TOO_STALE", missed, slot_key, slot: null };
  }

  const opened = await openSlot({ store, slot_key, now, work_id, missed });
  if (!opened.opened) {
    return { ran: false, duplicate: true, reason: "SLOT_ALREADY_OPENED", slot_key, slot: opened.slot };
  }

  const claimed = await claimSlot({ store, slot_key, now, worker_id, lease_ms });
  const nextCursor = {
    last_slot_key: slot_key,
    last_slot_at: Date.parse(slot_key),
    ticks: Number(cursor?.ticks ?? 0) + 1,
    last_tick_at: iso(now),
  };
  if (cursor) await store.updateIf("control", CURSOR, () => true, nextCursor);
  else await store.insertIfAbsent("control", CURSOR, nextCursor);

  await recordEvent(store, {
    work_id,
    kind: missed > 0 ? "catch_up_slot" : "slot_opened",
    detail: { slot_key, missed, policy: missed > 0 ? CATCH_UP_POLICY : "none", claimed: claimed.claimed },
    at: now,
  });
  if (missed > 0) {
    await recordDecision(store, { work_id, decision: "catch_up_collapsed", detail: { slot_key, missed }, at: now });
  }

  return {
    ran: claimed.claimed,
    duplicate: false,
    catch_up: missed > 0,
    missed,
    policy: missed > 0 ? CATCH_UP_POLICY : "none",
    slot_key,
    slot_lease_token: claimed.claimed ? claimed.lease_token : 0,
    reason: claimed.claimed ? "" : claimed.reason,
    slot: claimed.slot ?? opened.slot,
  };
}