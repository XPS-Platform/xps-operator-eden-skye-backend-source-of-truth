// The Sandbox OS, exercised as a module: durable memory, the scheduler policy, the
// stop control, and one unit that finishes with one effect and one receipt across a
// restart. The real SIGKILL proof lives in `run.mjs demo`; here the interrupted window
// is constructed deterministically so the suite stays fast and repeatable.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSqliteStore, simpleTables } from "../src/lib/universal-backend/sqlite-store.js";
import { admit, jobIdFor } from "../src/lib/universal-backend/admission.js";
import { claim } from "../src/lib/universal-backend/lease.js";
import { handoff } from "../src/lib/universal-backend/outbox.js";
import { effectKeyFor } from "../src/lib/universal-backend/session.js";
import { iso } from "../src/lib/universal-backend/hash.js";
import {
  MEMORY_TABLES,
  readOnce,
  setControl,
  versionsOf,
} from "../src/lib/universal-backend/sandbox-os/memory.js";
import { initialise, reviseContract } from "../src/lib/universal-backend/sandbox-os/setup.js";
import { slotKeyFor, tick } from "../src/lib/universal-backend/sandbox-os/scheduler.js";
import { runUnit } from "../src/lib/universal-backend/sandbox-os/worker.js";
import {
  OPERATION,
  TENANT,
  WORK_ID,
  createFixtureTransport,
  effectBodyFor,
  fixtureVerifier,
} from "../src/lib/universal-backend/sandbox-os/fixtures.js";

const T0 = Date.parse("2026-12-19T12:00:00.000Z");
const minutes = (n) => T0 + n * 60_000;

function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), "xps-sandbox-os-"));
  const path = join(dir, "sandbox-os.sqlite");
  const open = (writer_id = "writer-1") => createSqliteStore({ path, writer_id, extra_tables: simpleTables(MEMORY_TABLES) });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { path, open };
}

const unit = (store, at) =>
  runUnit({
    store,
    work_id: WORK_ID,
    now: at,
    worker_id: "worker-1",
    transport: createFixtureTransport(store, { now: at }),
    verifier: fixtureVerifier(store.writer_id),
  });

test("intent is written once and a later run cannot replace it", async (t) => {
  const s = sandbox(t);
  const store = s.open();
  const first = await initialise({ store, now: T0 });
  assert.equal(first.created, true);

  const second = await initialise({ store, now: minutes(5), raw: "A different request entirely" });
  assert.equal(second.reason, "ORIGINAL_INTENT_IMMUTABLE");

  const stored = readOnce(store, "intent", WORK_ID);
  assert.equal(stored.sha256, first.intent_sha256);
  assert.equal(stored.body.admission_key, WORK_ID);
  store.close();
});

test("the same slot can never open twice", async (t) => {
  const s = sandbox(t);
  const store = s.open();
  await initialise({ store, now: T0 });

  const first = await tick({ store, now: T0, work_id: WORK_ID });
  const second = await tick({ store, now: T0, work_id: WORK_ID });

  assert.equal(first.ran, true);
  assert.equal(first.slot_key, slotKeyFor(T0));
  assert.equal(second.ran, false);
  assert.equal(second.duplicate, true);
  assert.equal(second.reason, "SLOT_ALREADY_OPENED");
  assert.equal(store.list("schedule").length, 1);
  store.close();
});

test("a missed wake collapses into exactly one catch-up slot", async (t) => {
  const s = sandbox(t);
  const store = s.open();
  await initialise({ store, now: T0 });

  await tick({ store, now: T0, work_id: WORK_ID });
  const late = await tick({ store, now: minutes(60), work_id: WORK_ID });

  assert.equal(late.ran, true);
  assert.equal(late.catch_up, true);
  assert.equal(late.missed, 3);
  assert.equal(late.policy, "collapse_to_one");
  assert.equal(store.list("schedule").length, 2);

  const again = await tick({ store, now: minutes(60), work_id: WORK_ID });
  assert.equal(again.duplicate, true);
  assert.equal(store.list("schedule").length, 2);
  store.close();
});

test("a stop control halts the tick until it is cleared", async (t) => {
  const s = sandbox(t);
  const store = s.open();
  await initialise({ store, now: T0 });

  await setControl(store, "stop", { stopped: true, reason: "test_stop", at: iso(T0) });
  const stopped = await tick({ store, now: T0, work_id: WORK_ID });
  assert.equal(stopped.ran, false);
  assert.equal(stopped.reason, "STOP_CONTROL_SET");
  assert.equal(store.list("schedule").length, 0);

  await setControl(store, "stop", { stopped: false, cleared_at: iso(T0) });
  const cleared = await tick({ store, now: T0, work_id: WORK_ID });
  assert.equal(cleared.ran, true);
  store.close();
});

test("one unit finishes with one effect and one receipt, and a later process reads it back", async (t) => {
  const s = sandbox(t);
  const store = s.open();
  const setup = await initialise({ store, now: T0 });

  const first = await unit(store, T0);
  assert.equal(first.completed, true);
  assert.equal(first.effects, 1);
  assert.equal(first.receipts, 1);
  assert.equal(store.count("effects"), 1);
  assert.equal(store.count("receipts"), 1);
  store.close();

  // A later process opens the same file and sees the same work.
  const reopened = s.open();
  const intent = readOnce(reopened, "intent", WORK_ID);
  assert.equal(intent.sha256, setup.intent_sha256);
  assert.equal(await jobIdFor(TENANT, OPERATION, intent.body.admission_key), setup.job_id);
  assert.equal(reopened.list("receipts")[0].acceptance, "pass");

  const again = await unit(reopened, minutes(60));
  assert.equal(again.reason, "JOB_DONE");
  assert.equal(reopened.count("effects"), 1);
  assert.equal(reopened.count("receipts"), 1);
  reopened.close();
});

test("an interrupted attempt is read back, not resent", async (t) => {
  const s = sandbox(t);
  const store = s.open();
  const setup = await initialise({ store, now: T0 });

  const packet = readOnce(store, "packet", WORK_ID).body;
  const manifest = readOnce(store, "manifest", WORK_ID).body;
  const key = readOnce(store, "intent", WORK_ID).body.admission_key;

  // The exact window a SIGKILL leaves: admitted and claimed, effect written, no receipt.
  await admit(store, { tenant: TENANT, operation: OPERATION, key, packet, manifest, now: T0 });
  await claim(store, setup.job_id, "worker-crashed", { now: T0 });
  const effect_key = effectKeyFor(setup.job_id);
  await handoff(store, {
    job_id: setup.job_id,
    correlation_id: packet.packet_id,
    effect_key,
    payload: { body: effectBodyFor(WORK_ID, packet) },
    now: T0,
  });
  await store.updateIf("outbox", effect_key, () => true, { state: "in_flight", attempts: 1 });
  await store.insertIfAbsent("effects", effect_key, {
    effect_key,
    body: effectBodyFor(WORK_ID, packet),
    reply_id: "fixture-reply-crashed",
    created_at: iso(T0),
  });

  const resumed = await unit(store, minutes(2));
  assert.equal(resumed.completed, true);
  assert.equal(resumed.recovery, "effect_found_no_resend");
  assert.equal(resumed.effects, 1);
  assert.equal(resumed.receipts, 1);
  assert.equal(store.count("effects"), 1, "the effect was never written twice");
  assert.equal(store.count("receipts"), 1);

  const job = store.findOne("admission", (row) => row.job_id === setup.job_id);
  assert.equal(job.status, "done");
  assert.equal(job.lease_token, 2, "the fence moved past the dead writer");
  store.close();
});

test("a revised draft is recorded but cannot take over the admitted job", async (t) => {
  const s = sandbox(t);
  const store = s.open();
  const setup = await initialise({ store, now: T0 });
  await unit(store, T0);

  const revised = await reviseContract({ store, now: minutes(3) });
  assert.equal(revised.admitted, false);
  assert.equal(revised.reason, "PACKET_CHANGED_FOR_KEY");
  assert.equal(revised.approved_packet_id, setup.approved_packet_id);
  assert.equal(versionsOf(store, "contract", WORK_ID).length, 2);
  assert.equal(readOnce(store, "packet", WORK_ID).body.packet_id, setup.approved_packet_id);
  store.close();
});