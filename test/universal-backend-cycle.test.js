// Acceptance tests for the autonomous governance cycle.
// Run: node --import ./test/helpers/register.mjs --test test/universal-backend-cycle.test.js
// Local disposable fixtures only. No network, no model, no hosted data.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createStore } from "./fixtures/local-store.js";
import { createManifest } from "../src/lib/universal-backend/manifest.js";
import { buildPacket } from "../src/lib/universal-backend/intake.js";
import { admit, jobIdFor } from "../src/lib/universal-backend/admission.js";
import { assertLease, checkpoint, claim } from "../src/lib/universal-backend/lease.js";
import { createVerifier } from "../src/lib/universal-backend/verifier.js";
import { createStopControls } from "../src/lib/universal-backend/governance.js";
import { runLoop } from "../src/lib/universal-backend/loop.js";
import { runCycle } from "../src/lib/universal-backend/cycle.js";

const NOW = Date.parse("2026-12-19T13:00:00.000Z");
const DEADLINE = Date.parse("2026-12-19T18:00:00.000Z");
const OPERATION = "prepare_checklist";
const IDENTITY = { tenant_id: "xps", project_id: "ub-cycle-01", actor_id: "builder-1", policy_version: "x1.immutable-controls/1", now: NOW };
const INTAKE = {
  intake_kind: "goal",
  environment: "sandbox",
  preferred_mode: "manual",
  requirements: ["List the steps that must happen before launch"],
  exclusions: ["No external publishing"],
  outcomes: ["A checklist the owners can read"],
};

const okVerifier = () => createVerifier({ verifier_id: "guardian-1", builder_id: "writer-1", ready: true, evidence_scope: "LOCAL_FIXTURE" });

async function makeManifest() {
  return createManifest({
    tenant: "xps",
    environment: "sandbox",
    source: "owner_request",
    operations: [OPERATION],
    roles: ["builder"],
    spend_cap_minor: 100,
    turn_cap: 2,
    issued_at: "2026-12-19T12:00:00.000Z",
    expires_at: "2026-12-19T17:00:00.000Z",
    rollback: "restore pinned revision",
  });
}

function laneTransport(store, { rejectSends = 0 } = {}) {
  let sends = 0;
  return {
    sends: () => sends,
    async send(payload, meta) {
      sends += 1;
      if (sends <= rejectSends) {
        const error = new Error("EFFECT_REJECTED");
        error.definitive = true;
        throw error;
      }
      const existing = await store.get("effects", meta.effect_key);
      if (!existing) {
        await store.insertIfAbsent("effects", meta.effect_key, {
          effect_key: meta.effect_key,
          body: payload.body,
          reply_id: `reply-${meta.effect_key}`,
          created_at: new Date(NOW).toISOString(),
        });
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

async function makeLane(store, manifest, { key, rejectSends = 0, test: laneTest = null, requires_owner = false, owner_gate = "publish", owner_granted = false }) {
  const goal = `Prepare the ${key} checklist`;
  const packet = await buildPacket({
    raw: goal,
    intake: { ...INTAKE, original_goal: goal, title: goal },
    identity: IDENTITY,
    manifest,
    operation: OPERATION,
  });
  return {
    key,
    operation: OPERATION,
    packet,
    effect_body: `${key} body`,
    transport: laneTransport(store, { rejectSends }),
    job_id: await jobIdFor("xps", OPERATION, key),
    test: laneTest,
    requires_owner,
    owner_gate,
    owner_granted,
  };
}

const run = (store, manifest, lanes, extra = {}) =>
  runCycle({
    store,
    writer_id: "writer-1",
    work_id: extra.work_id ?? "work-01",
    manifest,
    lanes,
    controls: extra.controls ?? createStopControls({ manifest, max_steps: 12, deadline: DEADLINE }),
    verifier: extra.verifier ?? okVerifier(),
    clock: extra.clock ?? (() => NOW),
    worker_id: extra.worker_id ?? "worker-1",
  });

test("a routine fault heals without a human and the work still ends in one acceptance receipt", async () => {
  const store = createStore();
  const manifest = await makeManifest();
  const lane = await makeLane(store, manifest, { key: "lane-a", rejectSends: 1 });

  const result = await run(store, manifest, [lane]);
  assert.equal(result.acceptance.status, "complete");
  assert.ok(result.acceptance.receipt_id.startsWith("acc_"));
  assert.equal(result.acceptance.completed, 1);

  const repairs = result.events.filter((entry) => entry.kind === "repaired");
  assert.equal(repairs.length, 1);
  assert.equal(repairs[0].repair, "reset_rejected_handoff");
  assert.equal(repairs[0].inverse, "reject the handoff again and archive the lane");
  assert.equal(repairs[0].tests, "pass");

  assert.equal(await store.count("effects"), 1);
  const receipts = await store.list("receipts");
  assert.equal(receipts.filter((entry) => entry.outcome === "effect_delivered").length, 1);
  assert.equal(receipts.filter((entry) => entry.outcome === "work_accepted").length, 1);

  const row = await store.findOne("admission", (entry) => entry.job_id === lane.job_id);
  assert.equal(row.status, "done");
  assert.equal(row.repair_attempts, 1);
});

test("an unresolved lane is archived with a deterministic reopen condition while an independent lane completes", async () => {
  const scenario = async () => {
    const store = createStore();
    const manifest = await makeManifest();
    const broken = await makeLane(store, manifest, { key: "lane-a", rejectSends: 1, test: async () => false });
    const healthy = await makeLane(store, manifest, { key: "lane-b" });
    const result = await run(store, manifest, [broken, healthy]);
    const archived = await store.findOne("admission", (entry) => entry.job_id === broken.job_id);
    const completed = await store.findOne("admission", (entry) => entry.job_id === healthy.job_id);
    return { store, result, archived, completed, broken, healthy };
  };

  const first = await scenario();
  assert.equal(first.result.acceptance.status, "incomplete");
  assert.equal(first.result.acceptance.reason, "LANE_ARCHIVED");
  assert.equal(first.result.acceptance.archived, 1);
  assert.equal(first.result.acceptance.completed, 1);
  assert.equal(first.result.acceptance.receipt_id, null, "an archive never ends the work");

  assert.equal(first.archived.status, "archived_blocked");
  assert.match(first.archived.blocker, /routine_fault:REPAIR_REQUIRED;repair_tests_failed/);
  assert.match(first.archived.unblock_criteria, /^reopen:prepare_checklist:repair_tests_failed_repair_required#[0-9a-f]{16}$/);
  assert.equal(first.completed.status, "done");
  assert.equal(await first.store.count("effects"), 1);
  assert.equal((await first.store.list("receipts")).filter((entry) => entry.outcome === "work_accepted").length, 0);

  // The reopen condition is derived, so the same failure yields the same condition.
  const second = await scenario();
  assert.equal(second.archived.unblock_criteria, first.archived.unblock_criteria);
});

test("unattended restart resumes the same job, and the expired lease cannot write", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "ub-cycle-")), "store.json");
  const first = createStore({ writer_id: "writer-1", path });
  const manifest = await makeManifest();
  const lane = await makeLane(first, manifest, { key: "lane-a" });

  const admitted = await admit(first, { tenant: "xps", operation: OPERATION, key: lane.key, packet: lane.packet, manifest, now: NOW });
  assert.equal(admitted.job_id, lane.job_id, "the job id is stable for the key");
  const claimed = await claim(first, admitted.job_id, "worker-1", { now: NOW, leaseMs: 1000 });
  assert.equal(claimed.claimed, true);
  assert.equal((await checkpoint(first, admitted.job_id, claimed.lease_token, { stage: "claimed", evidence: lane.packet.packet_id, now: NOW })).saved, true);
  first.save();

  const second = createStore({ writer_id: "writer-1", path });
  const recovered = await second.findOne("admission", (entry) => entry.job_id === admitted.job_id);
  assert.equal(recovered.checkpoint.stage, "claimed", "the checkpoint survived the restart");
  assert.equal((await assertLease(second, admitted.job_id, claimed.lease_token, { now: NOW + 5000 })).reason, "LEASE_EXPIRED");

  const resumed = await run(second, manifest, [{ ...lane, transport: laneTransport(second) }], { clock: () => NOW + 5000, worker_id: "worker-2" });
  assert.equal(resumed.acceptance.status, "complete");
  assert.equal(await second.count("effects"), 1);
  assert.equal((await second.list("receipts")).filter((entry) => entry.outcome === "work_accepted").length, 1);
  assert.equal((await checkpoint(second, admitted.job_id, claimed.lease_token, { stage: "late", now: NOW + 5000 })).saved, false);
});

test("an owner-only gate holds one lane, cannot be bypassed, and does not stall another", async () => {
  const store = createStore();
  const manifest = await makeManifest();
  const gated = await makeLane(store, manifest, { key: "lane-owner", requires_owner: true, owner_gate: "publish" });
  const free = await makeLane(store, manifest, { key: "lane-free" });

  const result = await run(store, manifest, [gated, free]);
  assert.equal(result.acceptance.status, "incomplete");
  assert.equal(result.acceptance.reason, "OWNER_GATE_OPEN");
  assert.equal(result.acceptance.completed, 1);
  assert.equal(result.acceptance.awaiting_owner, 1);

  const heldRow = await store.findOne("admission", (entry) => entry.job_id === gated.job_id);
  assert.equal(heldRow.status, "awaiting_owner");
  assert.equal(heldRow.owner_gate, "publish");
  assert.match(heldRow.reopen_condition, /^reopen:prepare_checklist:owner_gate_publish#[0-9a-f]{16}$/);
  assert.equal((await store.list("receipts")).filter((entry) => entry.job_id === gated.job_id).length, 0);
  assert.equal(await store.count("effects"), 1, "only the free lane produced an effect");

  assert.equal((await claim(store, gated.job_id, "worker-9", { now: NOW })).reason, "JOB_AWAITING_OWNER");
  const forced = await runLoop({ store, writer_id: "writer-1", manifest, packet: gated.packet, operation: OPERATION, key: gated.key, transport: gated.transport, verifier: okVerifier(), clock: () => NOW });
  assert.equal(forced.ran, false);
  assert.equal(forced.reason, "JOB_AWAITING_OWNER");

  const again = await run(store, manifest, [gated, free]);
  assert.equal(again.acceptance.awaiting_owner, 1);
  assert.equal(await store.count("effects"), 1, "the gate was not bypassed and nothing was duplicated");
});

test("stop controls are immutable, checked before launch, and bound the cycle between steps", async () => {
  const manifest = await makeManifest();

  const halted = createStopControls({ manifest, max_steps: 5, deadline: DEADLINE, owner_stop: true });
  assert.equal(Object.isFrozen(halted), true);
  const storeA = createStore();
  const stopped = await run(storeA, manifest, [await makeLane(storeA, manifest, { key: "lane-a" })], { controls: halted });
  assert.equal(stopped.ran, false);
  assert.equal(stopped.acceptance.reason, "OWNER_STOP");
  assert.equal(await storeA.count("admission"), 0, "nothing was admitted after the stop");
  assert.equal(await storeA.count("effects"), 0);

  const storeB = createStore();
  const a = await makeLane(storeB, manifest, { key: "lane-a" });
  const b = await makeLane(storeB, manifest, { key: "lane-b" });
  const bounded = await run(storeB, manifest, [a, b], { controls: createStopControls({ manifest, max_steps: 1, deadline: DEADLINE }) });
  assert.equal(bounded.acceptance.status, "incomplete");
  assert.equal(bounded.acceptance.reason, "LANE_PENDING");
  assert.ok(bounded.events.some((entry) => entry.kind === "stopped" && entry.reason === "MAX_STEPS_REACHED"));
  assert.equal(await storeB.count("effects"), 1);

  const finished = await run(storeB, manifest, [a, b]);
  assert.equal(finished.acceptance.status, "complete");
  assert.equal(await storeB.count("effects"), 2);
});