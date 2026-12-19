// FIXTURE ONLY — this is not a provider, not a model, and not a network client.
// The transport below writes the effect into the sandbox database and sends nothing
// anywhere. The verifier below is a local stub with its own id; it is not a
// separately authenticated principal. Both are labelled wherever they are reported.
import { createVerifier } from "../verifier.js";
import { iso } from "../hash.js";

export const WORK_ID = "xps-self-contained-sandbox-os-01";
export const TENANT = "xps";
export const OPERATION = "sandbox_os_unit";

export const FIXTURE_TRANSPORT_LABEL = "FIXTURE transport: writes the effect to the sandbox DB, sends nothing, no network";
export const FIXTURE_VERIFIER_LABEL = "FIXTURE verifier stub: separate id, local evidence only, not separately authenticated";

// A synthetic request. It stands where a shaped operator request would arrive; the
// existing Transformer compiler turns it into a draft work order that grants nothing.
export const SYNTHETIC_RAW =
  "Synthetic sandbox request: assemble one internal unit inside the private sandbox and produce one effect for verification.";

export const INTAKE = {
  original_goal: "Assemble one internal sandbox unit and produce one verifiable effect",
  title: "Sandbox OS unit (synthetic)",
  intake_kind: "goal",
  environment: "sandbox",
  preferred_mode: "manual",
  requirements: ["Use only the local sandbox database", "Produce exactly one effect"],
  exclusions: ["No network", "No provider call", "No deployment", "No publish"],
  outcomes: ["One effect and one receipt, readable after a restart"],
};

export const IDENTITY = {
  tenant_id: TENANT,
  project_id: "xps-sandbox-os",
  actor_id: "builder-1",
  policy_version: "x1.immutable-controls/1",
  now: Date.parse("2026-12-19T11:00:00.000Z"),
};

export const MANIFEST_INPUT = {
  tenant: TENANT,
  environment: "sandbox",
  source: "owner_request",
  operations: [OPERATION],
  roles: ["builder"],
  spend_cap_minor: 100,
  turn_cap: 4,
  issued_at: "2026-12-19T11:00:00.000Z",
  expires_at: "2026-12-19T18:00:00.000Z",
  rollback: "restore pinned revision",
};

// Deterministic, so the same packet always yields the same effect body across
// processes. Nothing here is random or time-dependent.
export const effectBodyFor = (workId, packet) => `sandbox-os unit ${workId} :: work_order ${packet.work_order_id}`;

export function createFixtureTransport(store, { now = Date.now(), crash_after = "" } = {}) {
  let sends = 0;
  return {
    label: FIXTURE_TRANSPORT_LABEL,
    sends: () => sends,
    async send(payload, meta) {
      sends += 1;
      const existing = await store.get("effects", meta.effect_key);
      if (!existing) {
        await store.insertIfAbsent("effects", meta.effect_key, {
          effect_key: meta.effect_key,
          body: payload.body,
          reply_id: `fixture-reply-${meta.effect_key.slice(-12)}`,
          created_at: iso(now),
        });
      }
      if (crash_after === "effect") {
        // A real SIGKILL at a real point: the effect row is committed, nothing else.
        globalThis.process.kill(globalThis.process.pid, "SIGKILL");
      }
      const stored = await store.get("effects", meta.effect_key);
      return { reply_id: stored.reply_id };
    },
    async readBack(effect_key) {
      const row = await store.get("effects", effect_key);
      return row ? { found: true, reply_id: row.reply_id, effect: { body: row.body } } : { found: false };
    },
  };
}

export const fixtureVerifier = (builder_id) =>
  createVerifier({ verifier_id: "fixture-guardian-1", builder_id, ready: true, evidence_scope: "LOCAL_FIXTURE_STUB" });