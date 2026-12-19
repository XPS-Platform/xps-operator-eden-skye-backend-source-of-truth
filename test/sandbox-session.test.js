// Acceptance tests for sandbox mode: WORK vs SESSION.
// Run: node --import ./test/helpers/register.mjs --test test/sandbox-session.test.js
// Local disposable fixtures only. No network, no model, no hosted data, no sandbox.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createStore } from "./fixtures/local-store.js";
import { createManifest } from "../src/lib/universal-backend/manifest.js";
import { buildPacket } from "../src/lib/universal-backend/intake.js";
import { admit, jobIdFor } from "../src/lib/universal-backend/admission.js";
import { checkpoint, claim } from "../src/lib/universal-backend/lease.js";
import { deliver, handoff } from "../src/lib/universal-backend/outbox.js";
import { enforce, expire } from "../src/lib/universal-backend/limits.js";
import { createVerifier } from "../src/lib/universal-backend/verifier.js";
import { createStopControls } from "../src/lib/universal-backend/governance.js";
import { runCycle } from "../src/lib/universal-backend/cycle.js";
import { closeSession, effectKeyFor, openSession, resumeJob, runSession, sessionBudget } from "../src/lib/universal-backend/session.js";

const NOW = Date.parse("2026-12-19T13:00:00.000Z");
const LATE = Date.parse("2026-12-19T18:00:00.000Z"); // after the manifest's 17:00 expiry
const DEADLINE = Date.parse("2026-12-19T18:00:00.000Z");
const OPERATION = "prepare_checklist";
const IDENTITY = { tenant_id: "xps", project_id: "ub-session-01", actor_id: "builder-1", policy_version: "x1.immutable-controls/1", now: NOW };
const INTAKE = {
  intake_kind: "goal",
  environment: "sandbox",
  preferred_mode: "manual",
  requirements: ["List the steps that must happen before launch"],
  exclusions: ["No external publishing"],
  outcomes: ["A checklist the owners can read"],
};

const okVerifier = () => createVerifier({ verifier_id: "guardian-1", builder_id: "writer-1", ready: true, evidence_scope: "LOCAL_FIXTURE" });

const makeManifest = (overrides = {}) =>
  createManifest({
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
    ...overrides,
  });

async function makePacket(manifest, key) {
  const goal = `Prepare the ${key} checklist`;
  return buildPacket({ raw: goal, intake: { ...INTAKE, original_goal: goal, title: goal }, identity: IDENTITY, manifest, operation: OPERATION });
}

// A local transport: it records an effect in the fixture store. `loseReply` models a
// send that landed while its answer was lost; `rejectSends` models a definitive refusal.
function transportFor(store, { rejectSends = 0, loseReply = false } = {}) {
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
      if (loseReply) throw new Error("REPLY_LOST");
      return { reply_id: (await store.get("effects", meta.effect_key)).reply_id };
    },
    async readBack(effect_key) {
      const row = await store.get("effects", effect_key);
      return row ? { found: true, reply_id: row.reply_id, effect: { body: row.body } } : { found: false };
    },
  };
}

async function admitLane(store, manifest, key, now = NOW) {
  const packet = await makePacket(manifest, key);
  const admitted = await admit(store, { tenant: "xps", operation: OPERATION, key, packet, manifest, now });
  return { packet, job_id: admitted.job_id, key };
}

async function makeCycleLane(store, manifest, { key, rejectSends = 0, test: laneTest = null }) {
  const lane = await admitLane(store, manifest, key);
  return {
    key,
    operation: OPERATION,
    packet: lane.packet,
    effect_body: `${key} body`,
    transport: transportFor(store, { rejectSends }),
    job_id: lane.job_id,
    test: laneTest,
  };
}

test("a disposable restart: session A checkpoints and exits, session B resumes the same work and finishes once", async (t) => {
  const path = join(mkdtempSync(join(tmpdir(), "ub-session-")), "store.json");
  const manifest = await makeManifest();
  const storeA = createStore({ writer_id: "writer-1", path });

  // ---- session A: admitted, claimed, checkpointed, then the window ends
  const lane = await admitLane(storeA, manifest, "lane-restart");
  const sessionA = await openSession({ work_id: "work-restart-01", job_id: lane.job_id, owner: "worker-1", now: NOW, wall_clock_ms: 60_000, max_steps: 2 });
  const claimedA = await claim(storeA, lane.job_id, sessionA.owner, { now: NOW, leaseMs: 1000 });
  assert.equal(claimedA.claimed, true);
  assert.equal((await checkpoint(storeA, lane.job_id, claimedA.lease_token, { stage: "claimed", evidence: lane.packet.packet_id, now: NOW })).saved, true);

  const closedA = await closeSession(storeA, sessionA, { outcome: "expired", now: NOW + 1500, steps: 1, lease_token: claimedA.lease_token, detail: "SESSION_EXPIRED" });
  assert.equal(closedA.released, true, "a session that ends hands the lease back");

  const afterA = await storeA.findOne("admission", (entry) => entry.job_id === lane.job_id);
  assert.equal(afterA.status, "queued", "a session ending leaves the job resumable");
  assert.notEqual(afterA.status, "done");
  assert.notEqual(afterA.status, "cancelled");
  assert.equal(afterA.finished_at, undefined, "a session exit never writes a completion timestamp");
  assert.equal(afterA.last_exit_at, new Date(NOW + 1500).toISOString());
  assert.equal(await storeA.count("effects"), 0);
  assert.equal(await storeA.count("receipts"), 0);
  storeA.save();

  // ---- session B: a new store instance reading the same file, same work, same job
  const storeB = createStore({ writer_id: "writer-1", path });
  const restored = await resumeJob(storeB, lane.job_id, { now: NOW + 2000 });
  assert.equal(restored.resumable, true);
  assert.equal(restored.ready_now, true);
  assert.equal(restored.checkpoint.stage, "claimed", "the checkpoint survived the restart");

  const transportB = transportFor(storeB);
  const sessionB = await openSession({ work_id: "work-restart-01", job_id: lane.job_id, owner: "worker-2", now: NOW + 2000 });
  const ran = await runSession({
    store: storeB,
    session: sessionB,
    now: NOW + 2000,
    manifest,
    packet: lane.packet,
    operation: OPERATION,
    key: lane.key,
    transport: transportB,
    verifier: okVerifier(),
    clock: () => NOW + 2000,
  });

  assert.equal(ran.completed, true);
  assert.equal(ran.receipts, 1);
  assert.equal(transportB.sends(), 1, "one effect, sent once");

  const effects = await storeB.count("effects");
  assert.equal(effects, 1);
  const receipts = (await storeB.list("receipts")).filter((entry) => entry.job_id === lane.job_id);
  assert.equal(receipts.length, 1, "exactly one durable receipt");
  assert.equal(receipts[0].acceptance, "pass");

  const done = await storeB.findOne("admission", (entry) => entry.job_id === lane.job_id);
  assert.equal(done.status, "done");
  assert.equal(done.receipt_id, receipts[0].receipt_id);
  assert.equal(done.attempts, 2, "two claims: one per session");

  const sessions = await storeB.list("sessions");
  t.diagnostic(
    `job=${lane.job_id} receipt=${receipts[0].receipt_id} effect=${effectKeyFor(lane.job_id)} sessions=${sessions
      .map((entry) => `${entry.session_id}:${entry.outcome}`)
      .join(",")}`,
  );
  assert.equal(sessions.length, 2, "two sessions, one work");
  assert.deepEqual(sessions.map((entry) => entry.outcome).sort(), ["exited", "expired"]);
  assert.equal(sessions.every((entry) => entry.work_id === "work-restart-01"), true);
  assert.equal(sessions.every((entry) => entry.job_id === lane.job_id), true);
});

test("a duplicate wake cannot produce a second effect", async () => {
  const store = createStore();
  const manifest = await makeManifest();
  const lane = await admitLane(store, manifest, "lane-dupe");
  const transport = transportFor(store);

  const first = await openSession({ work_id: "work-dupe-01", job_id: lane.job_id, owner: "worker-1", now: NOW });
  const ranFirst = await runSession({
    store,
    session: first,
    now: NOW,
    manifest,
    packet: lane.packet,
    operation: OPERATION,
    key: lane.key,
    transport,
    verifier: okVerifier(),
    clock: () => NOW,
  });
  assert.equal(ranFirst.completed, true);
  assert.equal(transport.sends(), 1);

  // The same wake arrives again after the work is done.
  const repeat = await openSession({ work_id: "work-dupe-01", job_id: lane.job_id, owner: "worker-2", now: NOW + 1000 });
  const ranRepeat = await runSession({
    store,
    session: repeat,
    now: NOW + 1000,
    manifest,
    packet: lane.packet,
    operation: OPERATION,
    key: lane.key,
    transport,
    verifier: okVerifier(),
    clock: () => NOW + 1000,
  });
  assert.equal(ranRepeat.ran, false);
  assert.equal(ranRepeat.reason, "JOB_DONE");
  assert.equal(transport.sends(), 1, "the duplicate wake sent nothing");
  assert.equal(await store.count("effects"), 1);
  assert.equal((await store.list("receipts")).filter((entry) => entry.job_id === lane.job_id).length, 1);
  assert.equal((await resumeJob(store, lane.job_id, { now: NOW + 1000 })).reason, "JOB_DONE");

  // Two wakes at the same instant on a fresh job: one lease, one winner.
  const other = await admitLane(store, manifest, "lane-race");
  const winner = await claim(store, other.job_id, "worker-1", { now: NOW, leaseMs: 30_000 });
  assert.equal(winner.claimed, true);
  const loser = await claim(store, other.job_id, "worker-2", { now: NOW });
  assert.equal(loser.claimed, false);
  assert.equal(loser.reason, "LEASE_HELD_BY_worker-1");
  assert.equal(await store.count("effects"), 1);
});

test("job-level expiry is a recorded job state, not a session exit and not a completion", async () => {
  const store = createStore();
  const manifest = await makeManifest();
  const lane = await admitLane(store, manifest, "lane-expiry");
  const claimed = await claim(store, lane.job_id, "worker-1", { now: NOW, leaseMs: 30_000 });
  assert.equal(claimed.claimed, true);

  // The job's own deadline passes while a session still holds the lease.
  const stopped = await enforce(store, lane.job_id, { manifest, now: LATE });
  assert.equal(stopped.action, "stop");
  assert.equal(stopped.reason, "MANIFEST_EXPIRED");

  const recorded = await expire(store, lane.job_id, { reason: "MANIFEST_EXPIRED", now: LATE });
  assert.equal(recorded.expired, true);
  const row = await store.findOne("admission", (entry) => entry.job_id === lane.job_id);
  assert.equal(row.status, "expired");
  assert.notEqual(row.status, "done");
  assert.notEqual(row.status, "cancelled");
  assert.equal(row.blocker, "job_deadline:MANIFEST_EXPIRED");
  assert.match(row.unblock_criteria, /new manifest/);
  assert.equal(row.expired_at, new Date(LATE).toISOString());

  // Nothing may continue it: not a claim, not a session, not the old lease.
  assert.equal((await claim(store, lane.job_id, "worker-2", { now: LATE + 1000 })).reason, "JOB_EXPIRED");
  const resumed = await resumeJob(store, lane.job_id, { now: LATE + 1000 });
  assert.equal(resumed.resumable, false);
  assert.equal(resumed.reason, "JOB_EXPIRED");
  assert.equal((await checkpoint(store, lane.job_id, claimed.lease_token, { stage: "late", now: LATE + 1000 })).reason, "JOB_EXPIRED");

  // A fresh manifest does not extend the expired job: the same key is not re-admitted.
  const fresh = await makeManifest({ expires_at: "2026-12-20T17:00:00.000Z" });
  const again = await runSession({
    store,
    session: await openSession({ work_id: "work-expiry-01", job_id: lane.job_id, owner: "worker-2", now: LATE + 2000 }),
    now: LATE + 2000,
    manifest: fresh,
    packet: lane.packet,
    operation: OPERATION,
    key: lane.key,
    transport: transportFor(store),
    verifier: okVerifier(),
    clock: () => LATE + 2000,
  });
  assert.equal(again.ran, false);
  assert.equal((await store.findOne("admission", (entry) => entry.job_id === lane.job_id)).status, "expired");
  assert.equal(await store.count("effects"), 0);
  assert.equal(await store.count("receipts"), 0);
});

test("a session that dies with an unknown effect resumes without a second send", async () => {
  const store = createStore();
  const manifest = await makeManifest();
  const lane = await admitLane(store, manifest, "lane-unknown");
  const effect_key = effectKeyFor(lane.job_id);

  const lossy = transportFor(store, { loseReply: true });
  const sessionA = await openSession({ work_id: "work-unknown-01", job_id: lane.job_id, owner: "worker-1", now: NOW });
  const claimedA = await claim(store, lane.job_id, sessionA.owner, { now: NOW, leaseMs: 1000 });
  await checkpoint(store, lane.job_id, claimedA.lease_token, { stage: "claimed", evidence: lane.packet.packet_id, now: NOW });
  await handoff(store, { job_id: lane.job_id, correlation_id: lane.packet.packet_id, effect_key, payload: { body: "lane-unknown body" }, now: NOW });
  const first = await deliver(store, effect_key, lossy, { now: NOW });
  assert.equal(first.unknown, true);
  assert.equal(lossy.sends(), 1, "the effect landed once; the reply was lost");
  assert.equal((await store.get("outbox", effect_key)).state, "unknown");
  await closeSession(store, sessionA, { outcome: "failed", now: NOW + 500, steps: 1, lease_token: claimedA.lease_token });

  const healthy = transportFor(store);
  const restored = await resumeJob(store, lane.job_id, { now: NOW + 1000, transport: healthy });
  assert.equal(restored.resumable, true);
  assert.equal(restored.reconciled, true);
  assert.equal(restored.prior_effect, "delivered");
  assert.equal(restored.next, "complete_from_existing_effect");

  const ran = await runSession({
    store,
    session: await openSession({ work_id: "work-unknown-01", job_id: lane.job_id, owner: "worker-2", now: NOW + 1000 }),
    now: NOW + 1000,
    manifest,
    packet: lane.packet,
    operation: OPERATION,
    key: lane.key,
    transport: healthy,
    verifier: okVerifier(),
    effect_body: "lane-unknown body",
    clock: () => NOW + 1000,
  });

  assert.equal(ran.completed, true);
  assert.equal(healthy.sends(), 0, "the ambiguous effect was reconciled, never re-sent");
  assert.equal(await store.count("effects"), 1);
  const receipts = (await store.list("receipts")).filter((entry) => entry.job_id === lane.job_id);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].acceptance, "pass");
});

test("an irrecoverable lane archives while an unrelated lane finishes in the same cycle", async () => {
  const store = createStore();
  const manifest = await makeManifest();
  const broken = await makeCycleLane(store, manifest, { key: "lane-broken", rejectSends: 1, test: async () => false });
  const healthy = await makeCycleLane(store, manifest, { key: "lane-healthy" });

  const result = await runCycle({
    store,
    writer_id: "writer-1",
    work_id: "work-archive-01",
    manifest,
    lanes: [broken, healthy],
    controls: createStopControls({ manifest, max_steps: 12, deadline: DEADLINE }),
    verifier: okVerifier(),
    clock: () => NOW,
  });

  assert.equal(result.acceptance.status, "incomplete");
  assert.equal(result.acceptance.reason, "LANE_ARCHIVED");
  assert.equal(result.acceptance.archived, 1);
  assert.equal(result.acceptance.completed, 1);
  assert.equal(result.acceptance.receipt_id, null, "an archive never ends the work");

  const archived = await store.findOne("admission", (entry) => entry.job_id === broken.job_id);
  assert.equal(archived.status, "archived_blocked");
  assert.match(archived.unblock_criteria, /^reopen:prepare_checklist:/);

  const finished = await store.findOne("admission", (entry) => entry.job_id === healthy.job_id);
  assert.equal(finished.status, "done");
  assert.equal(await store.count("effects"), 1, "only the healthy lane produced an effect");
  assert.equal((await resumeJob(store, broken.job_id, { now: NOW })).reason, "JOB_ARCHIVED_BLOCKED");
});

test("a session cap ends the window only, and nothing in it touches the network", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("NETWORK_FORBIDDEN_IN_FIXTURE");
  };

  try {
    const store = createStore();
    const manifest = await makeManifest();
    const lane = await admitLane(store, manifest, "lane-cap");
    const transport = transportFor(store);

    const session = await openSession({ work_id: "work-cap-01", job_id: lane.job_id, owner: "worker-1", now: NOW, wall_clock_ms: 1000, max_steps: 1 });
    assert.equal(sessionBudget(session, NOW, 0).steps_left, 1);
    assert.equal(sessionBudget(session, NOW + 1500, 0).reason, "SESSION_EXPIRED");

    // The one allowed step is already spent: the window closes without running.
    const capped = await runSession({
      store,
      session,
      now: NOW,
      steps: 1,
      manifest,
      packet: lane.packet,
      operation: OPERATION,
      key: lane.key,
      transport,
      verifier: okVerifier(),
      clock: () => NOW,
    });
    assert.equal(capped.ran, false);
    assert.equal(capped.reason, "SESSION_STEPS_EXHAUSTED");
    assert.equal(capped.completed, false);
    assert.equal(capped.receipts, 0);
    assert.equal(capped.resumable, true);
    assert.equal(capped.job_state, "queued");

    const row = await store.findOne("admission", (entry) => entry.job_id === lane.job_id);
    assert.equal(row.status, "queued", "the job is resumable, not done and not cancelled");
    assert.equal(row.finished_at, undefined);
    assert.equal(await store.count("effects"), 0);
    assert.equal(await store.count("receipts"), 0);
    const closed = (await store.list("sessions"))[0];
    assert.equal(closed.outcome, "expired");

    // A later session with a fresh budget continues the same work.
    const resumed = await runSession({
      store,
      session: await openSession({ work_id: "work-cap-01", job_id: lane.job_id, owner: "worker-2", now: NOW + 2000 }),
      now: NOW + 2000,
      manifest,
      packet: lane.packet,
      operation: OPERATION,
      key: lane.key,
      transport,
      verifier: okVerifier(),
      clock: () => NOW + 2000,
    });
    assert.equal(resumed.completed, true);
    assert.equal(await store.count("effects"), 1);
    assert.equal((await store.list("sessions")).length, 2);
  } finally {
    globalThis.fetch = realFetch;
  }
});