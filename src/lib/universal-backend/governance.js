// 00/05 — the immutable stop envelope and the lane rules the cycle obeys.
// Controls are created once, frozen, and checked before launch and on every step.
// An owner-only gate holds exactly one lane; it never stalls another, and it cannot
// be claimed by any path while it is held.
import { sha256 } from "./hash.js";
import { iso } from "./hash.js";

export const STOP_CONTROLS_VERSION = "ub.stop-controls/1";

// Routine operation needs no human. These are the gates that still do.
export const OWNER_GATES = Object.freeze(["publish", "spend", "grant", "external_send"]);

export function createStopControls({ manifest, max_steps = 24, deadline, owner_stop = false }) {
  if (!manifest?.manifest_id) throw new Error("MANIFEST_REQUIRED");
  if (!Number.isFinite(Number(deadline))) throw new Error("DEADLINE_REQUIRED");
  return Object.freeze({
    schema_version: STOP_CONTROLS_VERSION,
    manifest_id: manifest.manifest_id,
    max_steps: Number(max_steps),
    deadline: Number(deadline),
    owner_stop: Boolean(owner_stop),
  });
}

// Checked before launch and again before every step. Any doubt stops the cycle.
export function checkStopControls(controls, { manifest, steps = 0, now = Date.now() } = {}) {
  if (!controls) return { stop: true, reason: "CONTROLS_MISSING" };
  if (controls.owner_stop) return { stop: true, reason: "OWNER_STOP" };
  if (!manifest || controls.manifest_id !== manifest.manifest_id) return { stop: true, reason: "MANIFEST_MISMATCH" };
  if (now >= controls.deadline) return { stop: true, reason: "DEADLINE_REACHED" };
  if (steps >= controls.max_steps) return { stop: true, reason: "MAX_STEPS_REACHED" };
  return { stop: false, reason: "" };
}

// A lane is pickable when it is queued, or when it was claimed by a worker that
// never came back. Everything else is either finished, held, or needs an owner.
export const isEligible = (row, now) =>
  Boolean(row) && (row.status === "queued" || (row.status === "claimed" && row.lease_expires_at <= now));

// The deterministic condition that would let an archived lane be reopened. Derived
// from the lane, its operation and the reason, so the same failure always yields
// the same condition and it can be re-derived years later.
export async function reopenCondition({ job_id, operation, reason }) {
  const slug = String(reason).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);
  const code = `reopen:${operation}:${slug || "unknown"}`;
  const digest = (await sha256(`${job_id}|${operation}|${reason}`)).slice(0, 16);
  return { code, digest, text: `${code}#${digest}` };
}

// Holds one lane for an owner. The lane stops being claimable, and the reason and
// reopen condition are recorded so nothing has to be reconstructed later.
export async function holdForOwner(store, jobId, { gate, now = Date.now() } = {}) {
  if (!OWNER_GATES.includes(String(gate))) return { held: false, reason: "OWNER_GATE_UNKNOWN" };
  const row = await store.findOne("admission", (entry) => entry.job_id === jobId);
  if (!row) return { held: false, reason: "NO_SUCH_JOB" };
  if (["done", "cancelled", "expired", "archived_blocked", "awaiting_owner"].includes(row.status)) {
    return {
      held: false,
      reason: `JOB_${String(row.status).toUpperCase()}`,
      gate: row.owner_gate ?? String(gate),
      reopen_condition: row.reopen_condition ?? "",
    };
  }
  const reopen = await reopenCondition({ job_id: jobId, operation: row.operation, reason: `owner_gate:${gate}` });
  const result = await store.updateIf(
    "admission",
    row._key,
    (current) => ["queued", "claimed"].includes(current.status),
    {
      status: "awaiting_owner",
      owner_gate: String(gate),
      reopen_condition: reopen.text,
      held_at: iso(now),
      lease_owner: "",
      lease_expires_at: 0,
    },
  );
  return { held: result.updated, reason: result.updated ? "" : "LANE_STATE_CHANGED", gate: String(gate), reopen_condition: reopen.text };
}