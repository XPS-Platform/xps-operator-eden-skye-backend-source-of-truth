// The one scenario shared by the SQLite test and its child workers, so a parent and a
// child process build the identical manifest and packet: same tenant, same operation,
// same idempotency key, same packet seal.
//
// Synthetic data only. No app record, no user file, no network.
import { createManifest } from "../../src/lib/universal-backend/manifest.js";
import { buildPacket } from "../../src/lib/universal-backend/intake.js";
import { createVerifier } from "../../src/lib/universal-backend/verifier.js";

export const NOW = Date.parse("2026-12-19T13:00:00.000Z");
export const OPERATION = "prepare_checklist";
export const TENANT = "xps-sandbox";
export const KEY = "sqlite-lane-01";

export const IDENTITY = {
  tenant_id: TENANT,
  project_id: "ub-sqlite-01",
  actor_id: "builder-1",
  policy_version: "x1.immutable-controls/1",
  now: NOW,
};

export const INTAKE = {
  intake_kind: "goal",
  environment: "sandbox",
  preferred_mode: "manual",
  requirements: ["List the steps that must happen before launch"],
  exclusions: ["No external publishing"],
  outcomes: ["A checklist the owners can read"],
};

export const makeManifest = (overrides = {}) =>
  createManifest({
    tenant: TENANT,
    environment: "sandbox",
    source: "owner_request",
    operations: [OPERATION],
    roles: ["builder"],
    spend_cap_minor: 100,
    turn_cap: 2,
    issued_at: "2026-12-19T12:00:00.000Z",
    expires_at: "2026-12-19T17:00:00.000Z",
    rollback: "restore pinned copy of the .sqlite file",
    ...overrides,
  });

export async function makePacket(manifest, key = KEY, variant = "") {
  const goal = `Prepare the ${key} checklist${variant ? ` ${variant}` : ""}`;
  return buildPacket({
    raw: goal,
    intake: { ...INTAKE, original_goal: goal, title: goal },
    identity: IDENTITY,
    manifest,
    operation: OPERATION,
  });
}

// An effect transport that writes the effect into the same SQLite file, so a second
// process reads back what the first one sent — the effect is durable, not in memory.
export const storeTransport = (store) => ({
  async send(payload, meta) {
    const reply_id = `reply-${meta.effect_key}`;
    await store.insertIfAbsent("effects", meta.effect_key, {
      effect_key: meta.effect_key,
      body: payload.body,
      reply_id,
      created_at: new Date(NOW).toISOString(),
    });
    return { reply_id };
  },
  async readBack(effect_key) {
    const row = await store.get("effects", effect_key);
    return row ? { found: true, reply_id: row.reply_id, effect: { body: row.body } } : { found: false };
  },
});

export const independentVerifier = (builderId) =>
  createVerifier({ verifier_id: "guardian-1", builder_id: builderId, ready: true, evidence_scope: "SQLITE_SANDBOX" });