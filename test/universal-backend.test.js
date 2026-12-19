// Acceptance tests for the no-model Universal Bootstrap reference loop (00-07).
// Run: node --import ./test/helpers/register.mjs --test test/universal-backend.test.js
// Everything here runs against a disposable local store. No network, no model,
// no database, no deployment.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createStore } from "./fixtures/local-store.js";
import { checkManifest, createManifest } from "../src/lib/universal-backend/manifest.js";
import { buildPacket, verifyPacket } from "../src/lib/universal-backend/intake.js";
import { admit, admissionKey } from "../src/lib/universal-backend/admission.js";
import { assertLease, checkpoint, claim } from "../src/lib/universal-backend/lease.js";
import { deliver, handoff, reconcile } from "../src/lib/universal-backend/outbox.js";
import { archive, pause } from "../src/lib/universal-backend/limits.js";
import { createVerifier, requestPromotion, verifyResult, receiptIdFor } from "../src/lib/universal-backend/verifier.js";
import { runLoop } from "../src/lib/universal-backend/loop.js";
import { verifyWorkOrder } from "../src/lib/transformer/core.js";

const NOW = Date.parse("2026-12-19T12:00:00.000Z");
const clock = () => NOW;
const OPERATION = "prepare_checklist";
const IDENTITY = {
  tenant_id: "xps",
  project_id: "ub-reference-01",
  actor_id: "builder-1",
  policy_version: "x1.immutable-controls/1",
  now: NOW,
};
const INTAKE = {
  original_goal: "Prepare an internal launch checklist",
  title: "Internal launch checklist",
  intake_kind: "goal",
  environment: "sandbox",
  preferred_mode: "manual",
  requirements: ["List the steps that must happen before launch"],
  exclusions: ["No external publishing", "No vendor contact"],
  outcomes: ["A checklist the owners can read"],
};

async function fixture(overrides = {}) {
  const store = overrides.store ?? createStore();
  const key = overrides.key ?? "launch-checklist-01";
  const manifest = await createManifest({
    tenant: "xps",
    environment: "sandbox",
    source: "owner_request",
    operations: [OPERATION],
    roles: ["builder"],
    spend_cap_minor: overrides.spend_cap_minor ?? 100,
    turn_cap: overrides.turn_cap ?? 1,
    issued_at: "2026-12-19T11:00:00.000Z",
    expires_at: overrides.expires_at ?? "2026-12-19T18:00:00.000Z",
    rollback: "restore pinned revision",
  });
  const packet = await buildPacket({
    raw: overrides.raw ?? "Prepare an internal launch checklist",
    intake: INTAKE,
    identity: IDENTITY,
    manifest,
    operation: OPERATION,
  });
  return { store, manifest, packet, key };
}

function createTransport(store, { dropAck = false } = {}) {
  let sends = 0;
  return {
    sends: () => sends,
    async send(payload, meta) {
      sends += 1;
      const existing = await store.get("effects", meta.effect_key);
      if (!existing) {
        await store.insertIfAbsent("effects", meta.effect_key, {
          effect_key: meta.effect_key,
          body: payload.body,
          reply_id: `reply-${meta.effect_key}`,
          created_at: new Date(NOW).toISOString(),
        });
      }
      if (dropAck && sends === 1) {
        const error = new Error("TIMEOUT_AFTER_WRITE");
        error.code = "TIMEOUT";
        throw error;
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

const okVerifier = () => createVerifier({ verifier_id: "guardian-1", builder_id: "writer-1", ready: true, evidence_scope: "LOCAL_FIXTURE" });

const run = (parts, extra = {}) =>
  runLoop({
    store: parts.store,
    writer_id: "writer-1",
    manifest: parts.manifest,
    packet: parts.packet,
    operation: OPERATION,
    key: parts.key,
    transport: extra.transport ?? createTransport(parts.store),
    verifier: extra.verifier ?? okVerifier(),
    clock: extra.clock ?? clock,
    next_cost_minor: extra.next_cost_minor ?? 0,
    effect_body: extra.effect_body ?? "launch checklist body",
  });

test("00 manifest: scoped and versioned, refused on expiry, tamper, scope, spend and turns", async () => {
  const { manifest } = await fixture();
  assert.equal((await checkManifest(manifest, { operation: OPERATION, now: NOW })).allowed, true);
  assert.equal((await checkManifest(manifest, { operation: OPERATION, now: Date.parse("2026-12-19T18:00:00.000Z") })).reason, "MANIFEST_EXPIRED");
  assert.equal((await checkManifest(manifest, { operation: "deploy_production", now: NOW })).reason, "OPERATION_NOT_GRANTED");
  assert.equal((await checkManifest({ ...manifest, spend_cap_minor: 999 }, { operation: OPERATION, now: NOW })).reason, "MANIFEST_TAMPERED");
  assert.equal((await checkManifest(manifest, { operation: OPERATION, now: NOW, spend_minor: 90, next_cost_minor: 20 })).reason, "SPEND_CAP_REACHED");
  assert.equal((await checkManifest(manifest, { operation: OPERATION, now: NOW, turns_used: 1 })).reason, "TURN_CAP_REACHED");
});

test("01 packet: raw intent kept verbatim, real Transformer seal verified, draft is not permission", async () => {
  const { packet } = await fixture();
  assert.equal(packet.raw, "Prepare an internal launch checklist");
  assert.equal(packet.status, "draft_not_permission");
  assert.deepEqual(await verifyPacket(packet), { valid: true, reason: "" });
  const order = await verifyWorkOrder(packet.envelope);
  assert.equal(order.valid, true);
  assert.equal(packet.envelope.payload.work_order_id, packet.work_order_id);
  assert.equal(packet.envelope.payload.execution_performed, false);
  const tampered = { ...packet, raw: "Prepare an internal launch checklist and publish it" };
  assert.equal((await verifyPacket(tampered)).reason, "PACKET_SEAL_INVALID");
});

test("02 concurrent replay: five simultaneous admissions create one job and return one id", async () => {
  const parts = await fixture();
  const attempts = await Promise.all(
    Array.from({ length: 5 }, () =>
      admit(parts.store, { tenant: "xps", operation: OPERATION, key: parts.key, packet: parts.packet, manifest: parts.manifest, now: NOW }),
    ),
  );
  assert.equal(attempts.filter((entry) => entry.admitted).length, 1);
  assert.equal(await parts.store.count("admission"), 1);
  assert.equal(new Set(attempts.map((entry) => entry.job_id)).size, 1);
});

test("02 the hosted check-then-create pattern admits twice; atomic insert is what prevents it", async () => {
  const store = createStore();
  const key = admissionKey("xps", OPERATION, "launch-checklist-01");
  const checkThenCreate = async (job_id) => {
    const existing = await store.findOne("admission", (row) => row.admission_key === key);
    if (existing) return { admitted: false, job_id: existing.job_id };
    await store.put("admission", `${key}#${job_id}`, { admission_key: key, job_id });
    return { admitted: true, job_id };
  };
  const naive = await Promise.all([checkThenCreate("job_a"), checkThenCreate("job_b")]);
  assert.equal(naive.filter((entry) => entry.admitted).length, 2, "the naive path acknowledges both callers");
  assert.equal(await store.count("admission"), 2, "and leaves two rows for one key");

  const atomicStore = createStore();
  const parts = await fixture({ store: atomicStore });
  const atomic = await Promise.all([
    admit(atomicStore, { tenant: "xps", operation: OPERATION, key: parts.key, packet: parts.packet, manifest: parts.manifest, now: NOW }),
    admit(atomicStore, { tenant: "xps", operation: OPERATION, key: parts.key, packet: parts.packet, manifest: parts.manifest, now: NOW }),
  ]);
  assert.equal(atomic.filter((entry) => entry.admitted).length, 1);
  assert.equal(await atomicStore.count("admission"), 1);
});

test("02 the same key with a changed packet is denied", async () => {
  const parts = await fixture();
  const first = await admit(parts.store, { tenant: "xps", operation: OPERATION, key: parts.key, packet: parts.packet, manifest: parts.manifest, now: NOW });
  assert.equal(first.admitted, true);
  const changed = await buildPacket({ raw: "Prepare an internal launch checklist and email every vendor", intake: INTAKE, identity: IDENTITY, manifest: parts.manifest, operation: OPERATION });
  const second = await admit(parts.store, { tenant: "xps", operation: OPERATION, key: parts.key, packet: changed, manifest: parts.manifest, now: NOW });
  assert.equal(second.denied, true);
  assert.equal(second.reason, "PACKET_CHANGED_FOR_KEY");
  assert.equal(await parts.store.count("admission"), 1);
});

test("03 checkpoint survives a restart; the expired writer is fenced out", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "ub-store-")), "store.json");
  const parts = await fixture({ store: createStore({ writer_id: "writer-1", path }) });
  const admitted = await admit(parts.store, { tenant: "xps", operation: OPERATION, key: parts.key, packet: parts.packet, manifest: parts.manifest, now: NOW });
  const claimA = await claim(parts.store, admitted.job_id, "worker-1", { now: NOW, leaseMs: 1000 });
  assert.equal(claimA.claimed, true);
  assert.equal((await checkpoint(parts.store, admitted.job_id, claimA.lease_token, { stage: "claimed", evidence: parts.packet.packet_id, now: NOW })).saved, true);
  assert.equal(parts.store.save(), true);

  const restarted = createStore({ writer_id: "writer-1", path });
  const row = await restarted.findOne("admission", (entry) => entry.job_id === admitted.job_id);
  assert.equal(row.checkpoint.stage, "claimed", "the checkpoint survived the restart");
  assert.equal((await claim(restarted, admitted.job_id, "worker-2", { now: NOW + 500 })).reason, "LEASE_HELD_BY_worker-1");

  const recovered = await claim(restarted, admitted.job_id, "worker-2", { now: NOW + 2000 });
  assert.equal(recovered.claimed, true);
  assert.equal(recovered.lease_token, 2);

  assert.equal((await checkpoint(restarted, admitted.job_id, claimA.lease_token, { stage: "effect", now: NOW + 2100 })).reason, "LEASE_SUPERSEDED");
  assert.equal((await assertLease(restarted, admitted.job_id, claimA.lease_token, { now: NOW + 2100 })).reason, "LEASE_SUPERSEDED");
});

test("03 a held lease is refused, and an archived job cannot be claimed", async () => {
  const parts = await fixture();
  const admitted = await admit(parts.store, { tenant: "xps", operation: OPERATION, key: parts.key, packet: parts.packet, manifest: parts.manifest, now: NOW });
  assert.equal((await claim(parts.store, admitted.job_id, "worker-1", { now: NOW, leaseMs: 60_000 })).claimed, true);
  assert.equal((await claim(parts.store, admitted.job_id, "worker-2", { now: NOW + 1 })).reason, "LEASE_HELD_BY_worker-1");
  assert.equal((await pause(parts.store, admitted.job_id, { reason: "owner asked to hold", now: NOW })).ok, true);
  assert.equal((await claim(parts.store, admitted.job_id, "worker-2", { now: NOW + 120_000 })).reason, "JOB_PAUSED");
});

test("04 timeout after a successful effect: one effect, one receipt, duplicate suppressed", async () => {
  const parts = await fixture();
  const transport = createTransport(parts.store, { dropAck: true });
  const result = await run(parts, { transport });
  assert.equal(result.ran, true);
  assert.equal(result.duplicate_suppressed, true);
  assert.equal(result.completed, true);
  assert.equal(await parts.store.count("effects"), 1);
  assert.equal(await parts.store.count("receipts"), 1);
  assert.equal(transport.sends(), 1, "the read-back found the effect, so nothing was re-sent");
  assert.ok(result.trace.some((step) => step.step === "reconciled"));
});

test("04 an unknown result refuses a second send until it is reconciled", async () => {
  const store = createStore();
  const effect_key = "job_x:effect";
  await handoff(store, { job_id: "job_x", correlation_id: "c1", effect_key, payload: { body: "b" }, now: NOW });
  const failing = { async send() { throw new Error("TIMEOUT"); }, async readBack() { return { found: false }; } };
  assert.equal((await deliver(store, effect_key, failing, { now: NOW })).unknown, true);
  assert.equal((await deliver(store, effect_key, failing, { now: NOW })).reason, "RECONCILE_REQUIRED");
  assert.equal((await reconcile(store, effect_key, failing, { now: NOW })).state, "pending");
  const replayed = await deliver(store, effect_key, { async send() { return { reply_id: "r2" }; } }, { now: NOW });
  assert.equal(replayed.delivered, true);
});

test("05 stops before the spend cap with no effect written", async () => {
  const parts = await fixture({ spend_cap_minor: 100 });
  const result = await run(parts, { next_cost_minor: 120 });
  assert.equal(result.ran, false);
  assert.equal(result.reason, "SPEND_CAP_REACHED");
  assert.equal(await parts.store.count("effects"), 0);
  assert.equal(await parts.store.count("receipts"), 0);
});

test("05 an expired manifest stops before admission, so nothing is written", async () => {
  const parts = await fixture();
  const late = () => Date.parse("2026-12-19T19:00:00.000Z");
  const result = await run(parts, { clock: late });
  assert.equal(result.reason, "MANIFEST_EXPIRED");
  assert.equal(await parts.store.count("admission"), 0);
});

test("05 archiving a blocked job leaves an independent job running", async () => {
  const store = createStore();
  const a = await fixture({ store, key: "job-a" });
  const b = await fixture({ store, key: "job-b" });
  const admittedA = await admit(store, { tenant: "xps", operation: OPERATION, key: "job-a", packet: a.packet, manifest: a.manifest, now: NOW });
  await admit(store, { tenant: "xps", operation: OPERATION, key: "job-b", packet: b.packet, manifest: b.manifest, now: NOW });
  assert.equal((await archive(store, admittedA.job_id, { blocker: "vendor list missing", unblock_criteria: "owner supplies the vendor list", now: NOW })).archived, true);
  assert.equal((await archive(store, admittedA.job_id, { blocker: "no criteria", now: NOW })).reason, "UNBLOCK_CRITERIA_REQUIRED");

  assert.equal((await run(a)).reason, "JOB_ARCHIVED_BLOCKED");
  const independent = await run(b);
  assert.equal(independent.completed, true);
  assert.equal(independent.accepted, true);
});

test("06 an unready verifier blocks acceptance, and promotion is refused", async () => {
  const parts = await fixture();
  const verifier = createVerifier({ verifier_id: "guardian-1", builder_id: "writer-1", ready: false });
  const result = await run(parts, { verifier });
  assert.equal(result.accepted, false);
  assert.equal(result.verification_reason, "VERIFIER_NOT_READY");
  const receipts = await parts.store.list("receipts");
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].acceptance, "blocked: VERIFIER_NOT_READY");
  assert.equal((await requestPromotion(parts.store, receipts[0].receipt_id)).promotion, "denied");
});

test("06 a verifier sharing the builder identity is refused", async () => {
  const verifier = createVerifier({ verifier_id: "writer-1", builder_id: "writer-1", ready: true });
  const outcome = await verifyResult(verifier, { job_id: "j", effect_key: "e", expected_effect_sha256: "a", observed_effect_sha256: "a", builder_id: "writer-1" });
  assert.equal(outcome.accepted, false);
  assert.equal(outcome.reason, "VERIFIER_NOT_INDEPENDENT");
});

test("07 a second source writer is refused before any write", async () => {
  const parts = await fixture();
  await assert.rejects(
    () => runLoop({ store: parts.store, writer_id: "writer-2", manifest: parts.manifest, packet: parts.packet, operation: OPERATION, key: parts.key, transport: createTransport(parts.store), verifier: okVerifier(), clock }),
    (error) => error.code === "WRITER_CONFLICT",
  );
  assert.equal(await parts.store.count("admission"), 0);
});

test("07 the loop completes once, deterministically, and a rerun writes no second receipt", async () => {
  const parts = await fixture();
  const first = await run(parts);
  assert.equal(first.completed, true);
  assert.equal(first.accepted, true);
  assert.equal(first.receipt_id, await receiptIdFor(first.job_id, `${first.job_id}:effect`));

  const rerun = await run(parts);
  assert.equal(rerun.ran, false);
  assert.equal(rerun.reason, "JOB_DONE");
  assert.equal(await parts.store.count("effects"), 1);
  assert.equal(await parts.store.count("receipts"), 1);
});