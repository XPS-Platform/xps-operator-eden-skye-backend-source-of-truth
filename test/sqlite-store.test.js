// Acceptance tests for the embedded SQLite store.
// Run: node --import ./test/helpers/register.mjs --test test/sqlite-store.test.js
// Disposable temp files only. No network, no model, no hosted sandbox, no app data.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

import { STORE_SCHEMA_VERSION, createSqliteStore } from "../src/lib/universal-backend/sqlite-store.js";
import { admit } from "../src/lib/universal-backend/admission.js";
import { KEY, NOW, OPERATION, TENANT, makeManifest, makePacket } from "./fixtures/sqlite-scenario.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WORKER = join(ROOT, "test/fixtures/sqlite-worker.js");
const NODE = globalThis.process.execPath;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const freshFile = () => join(mkdtempSync(join(tmpdir(), "ub-sqlite-")), "sandbox.sqlite");

// One real second process, parsed line by line so a test can act between events.
function runWorker(mode, args, { onLine } = {}) {
  return new Promise((resolve, reject) => {
    // The same alias hook the suite uses, so a child resolves the app's @/ imports too.
    const child = spawn(NODE, ["--import", "./test/helpers/register.mjs", WORKER, mode, JSON.stringify(args)], { cwd: ROOT });
    const lines = [];
    let buffer = "";
    child.stdout.on("data", (chunk) => {
      buffer += String(chunk);
      let cut;
      while ((cut = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, cut).trim();
        buffer = buffer.slice(cut + 1);
        if (!line) continue;
        const space = line.indexOf(" ");
        const entry = { label: space < 0 ? line : line.slice(0, space), value: space < 0 ? null : JSON.parse(line.slice(space + 1)) };
        lines.push(entry);
        onLine?.(entry.label, entry.value);
      }
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({
        code,
        stderr,
        lines,
        result: lines.find((entry) => entry.label === "RESULT")?.value ?? null,
        first: (label) => lines.find((entry) => entry.label === label)?.value ?? null,
      });
    });
  });
}

const waitFor = async (probe, timeoutMs = 5000) => {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (probe()) return true;
    await sleep(25);
  }
  return false;
};

test("the file is explicit, outside the repository, versioned, and never guessed", () => {
  assert.throws(() => createSqliteStore({}), /STORE_PATH_REQUIRED/);
  assert.throws(() => createSqliteStore({ path: "relative/sandbox.sqlite" }), /STORE_PATH_NOT_ABSOLUTE/);
  assert.throws(() => createSqliteStore({ path: join(ROOT, "tmp", "sandbox.sqlite") }), /STORE_PATH_UNSAFE/);
  assert.throws(() => createSqliteStore({ path: join(tmpdir(), "ub-x", "store.json") }), /STORE_PATH_UNSAFE/);
  assert.throws(() => createSqliteStore({ path: `${tmpdir()}/ub-x/../sandbox.sqlite` }), /STORE_PATH_UNSAFE/);
  assert.throws(() => createSqliteStore({ path: tmpdir() }), /STORE_PATH_UNSAFE/);

  const file = freshFile();
  const store = createSqliteStore({ path: file, writer_id: "writer-1" });
  const described = store.describe();
  assert.equal(described.path, file);
  assert.equal(described.schema_version, STORE_SCHEMA_VERSION);
  assert.equal(described.journal_mode, "wal");
  assert.equal(described.busy_timeout_ms, 4000);
  store.insertIfAbsent("cycles", "c1", { cycle_id: "c1" });
  store.close();

  // Reopening an existing file keeps its schema and its rows: no re-migration.
  const reopened = createSqliteStore({ path: file, writer_id: "writer-1" });
  assert.equal(reopened.describe().schema_version, STORE_SCHEMA_VERSION);
  assert.equal(reopened.count("cycles"), 1);
  reopened.close();

  // An unreadable file is a refusal, not a silent fresh database.
  const corrupt = freshFile();
  writeFileSync(corrupt, "this is not a sqlite database");
  assert.throws(() => createSqliteStore({ path: corrupt }), /STORE_FILE_UNREADABLE/);

  // A file from a future schema version is refused rather than migrated blind.
  const future = freshFile();
  const raw = new DatabaseSync(future);
  raw.exec(`PRAGMA user_version = ${STORE_SCHEMA_VERSION + 1}`);
  raw.close();
  assert.throws(() => createSqliteStore({ path: future }), /SCHEMA_VERSION_UNSUPPORTED/);
});

test("one admission row per tenant, operation and key, enforced by a real UNIQUE index", async () => {
  const file = freshFile();
  const store = createSqliteStore({ path: file, writer_id: "writer-1" });
  const manifest = await makeManifest();
  const packet = await makePacket(manifest);

  // Eight callers, one key: the UNIQUE tuple decides, not the order of arrival.
  const attempts = await Promise.all(
    Array.from({ length: 8 }, () => admit(store, { tenant: TENANT, operation: OPERATION, key: KEY, packet, manifest, now: NOW })),
  );
  assert.equal(attempts.filter((entry) => entry.admitted).length, 1, "exactly one caller admits the key");
  assert.equal(attempts.filter((entry) => entry.duplicate).length, 7);
  assert.equal(new Set(attempts.map((entry) => entry.job_id)).size, 1, "every caller sees the same job id");
  assert.equal(store.count("admission"), 1);

  // Insert-or-readback is atomic by the unique tuple, not by the key string: a
  // different _key with the same (tenant, operation, key) reads the winner back.
  const imposter = store.insertIfAbsent("admission", "imposter-key", {
    tenant: TENANT,
    operation: OPERATION,
    key: KEY,
    job_id: "job_imposter",
    status: "queued",
  });
  assert.equal(imposter.inserted, false);
  assert.equal(imposter.row.job_id, attempts[0].job_id, "the loser reads the existing row, never a second one");
  assert.equal(store.count("admission"), 1);

  // And the database itself refuses a plain duplicate, with no help from the adapter.
  const raw = new DatabaseSync(file);
  assert.throws(
    () =>
      raw
        .prepare("INSERT INTO admission (_key, tenant, operation, idem_key, job_id, status, doc) VALUES (?,?,?,?,?,?,?)")
        .run("raw-dupe", TENANT, OPERATION, KEY, "job_raw", "queued", "{}"),
    /UNIQUE|constraint/i,
  );
  raw.close();

  // The same key with a different packet is denied: a key is a promise about content.
  const changed = await admit(store, { tenant: TENANT, operation: OPERATION, key: KEY, packet: await makePacket(manifest, KEY, "v2"), manifest, now: NOW });
  assert.equal(changed.denied, true);
  assert.equal(changed.reason, "PACKET_CHANGED_FOR_KEY");
  assert.equal(changed.job_id, attempts[0].job_id);
  assert.equal(store.count("admission"), 1);
  store.close();
});

test("real processes racing one key: one row, one job id, no second admission", async (t) => {
  const file = freshFile();
  const manifest = await makeManifest();
  const startAt = Date.now() + 700;

  const workers = await Promise.all(
    Array.from({ length: 6 }, (_unused, index) =>
      runWorker("admit", { path: file, key: KEY, writer_id: `worker-${index}`, start_at: startAt }),
    ),
  );

  for (const worker of workers) assert.equal(worker.code, 0, worker.stderr);
  const results = workers.map((worker) => worker.result);
  assert.equal(new Set(results.map((entry) => entry.pid)).size, 6, "six distinct operating-system processes");
  assert.equal(results.filter((entry) => entry.admitted).length, 1, "exactly one process admits the key");
  assert.equal(results.filter((entry) => entry.duplicate).length, 5);
  assert.equal(new Set(results.map((entry) => entry.job_id)).size, 1, "all six report the same job id");
  t.diagnostic(
    `pids=${results.map((entry) => entry.pid).join(",")} winner=${results.find((entry) => entry.admitted).pid} job=${results[0].job_id} rows=1`,
  );

  const store = createSqliteStore({ path: file, writer_id: "reader" });
  assert.equal(store.count("admission"), 1);
  assert.equal(store.list("admission")[0].job_id, results[0].job_id);
  store.close();

  const raw = new DatabaseSync(file);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM admission").get().n, 1, "one row in the file itself");
  raw.close();
});

test("a process restart reopens the persisted file and finishes the same job once", async (t) => {
  const file = freshFile();

  const admitted = await runWorker("admit", { path: file, key: KEY, writer_id: "worker-1" });
  assert.equal(admitted.result.admitted, true);
  const jobId = admitted.result.job_id;
  assert.equal(existsSync(file), true, "the database file is the record");

  // A second process, after the first exited, reads the row it never saw written.
  const resumed = await runWorker("resume", { path: file, job_id: jobId, writer_id: "worker-2" });
  assert.equal(resumed.result.found, true);
  assert.equal(resumed.result.job_id, jobId);
  assert.equal(resumed.result.status, "queued");

  const ran = await runWorker("run-loop", { path: file, key: KEY, writer_id: "worker-2" });
  assert.equal(ran.result.completed, true);
  assert.equal(ran.result.effects, 1);
  assert.equal(ran.result.receipts, 1);
  assert.equal(ran.result.accepted, true);

  const store = createSqliteStore({ path: file, writer_id: "reader" });
  const row = store.findOne("admission", (entry) => entry.job_id === jobId);
  assert.equal(row.status, "done");
  assert.equal(row.receipt_id, ran.result.receipt_id);
  assert.equal(store.count("effects"), 1);
  assert.equal(store.count("receipts"), 1);
  t.diagnostic(`job=${jobId} status=done receipt=${ran.result.receipt_id} effects=1 receipts=1`);
  store.close();
});

test("a stale writer is fenced once the lease moves, and the work still lands one effect", async (t) => {
  const file = freshFile();
  const seed = await runWorker("admit", { path: file, key: KEY, writer_id: "worker-0" });
  const jobId = seed.result.job_id;

  // Worker A claims with a 300ms lease and then sits well past it.
  let staleDone;
  const stalePromise = new Promise((resolve) => {
    staleDone = resolve;
  });
  const stale = runWorker(
    "stale-writer",
    { path: file, job_id: jobId, lease_ms: 300, hold_ms: 1800, writer_id: "worker-a" },
    {
      onLine: (label, value) => {
        if (label === "CLAIMED") staleDone(value);
      },
    },
  );

  const claim = await Promise.race([stalePromise, sleep(4000).then(() => null)]);
  assert.equal(claim.claimed, true, "worker A holds the lease first");
  assert.equal(claim.lease_token, 1);

  // Worker B takes over the expired lease while A is still asleep. The scenario clock
  // is explicit (NOW + 5s), so expiry is a fact of the record rather than a race.
  const takeover = await runWorker("run-loop", { path: file, key: KEY, writer_id: "worker-b", clock_ms: NOW + 5000 });
  assert.equal(
    takeover.result.completed,
    true,
    `the work completes under the new lease (reason: ${takeover.result.reason}, effects: ${takeover.result.effects}, receipts: ${takeover.result.receipts})`,
  );

  // A wakes up and tries to write: its token is superseded, so nothing it says lands.
  const late = await stale;
  assert.equal(late.result.released.released, false);
  assert.equal(late.result.released.reason, "LEASE_SUPERSEDED");
  // Either refusal is a fence: the token moved, or the work was already finished.
  assert.equal(late.result.saved.saved, false);
  assert.ok(["LEASE_SUPERSEDED", "JOB_DONE"].includes(late.result.saved.reason), late.result.saved.reason);

  const store = createSqliteStore({ path: file, writer_id: "reader" });
  assert.equal(store.count("effects"), 1, "one effect, not two");
  assert.equal(store.count("receipts"), 1, "one receipt");
  assert.equal(store.findOne("admission", (entry) => entry.job_id === jobId).status, "done");
  t.diagnostic(
    `job=${jobId} a_token=${claim.lease_token} a_release=${late.result.released.reason} a_checkpoint=${late.result.saved.reason} b_completed=${takeover.result.completed} receipt=${takeover.result.receipt_id} effects=1 receipts=1`,
  );
  store.close();
});

test("a lock that cannot be taken inside the bound is a refusal, and the store recovers", async (t) => {
  const file = freshFile();
  const store = createSqliteStore({ path: file, writer_id: "writer-1", busy_ms: 200 });
  assert.equal(store.describe().busy_timeout_ms, 200);
  store.insertIfAbsent("cycles", "warmup", { cycle_id: "warmup" });

  let locked;
  const lockedSignal = new Promise((resolve) => {
    locked = resolve;
  });
  const holder = runWorker("hold-lock", { path: file, hold_ms: 1400 }, { onLine: (label, value) => label === "LOCKED" && locked(value) });
  await Promise.race([lockedSignal, sleep(4000)]);

  const started = Date.now();
  assert.throws(() => store.insertIfAbsent("cycles", "blocked", { cycle_id: "blocked" }), /STORE_BUSY/);
  const waited = Date.now() - started;
  assert.ok(waited >= 150 && waited < 1200, `waited inside the bound, not forever (${waited}ms)`);

  const released = await holder;
  assert.equal(released.result.released, true);

  // The same handle works once the lock is gone: the refusal was bounded, not fatal.
  const after = store.insertIfAbsent("cycles", "blocked", { cycle_id: "blocked" });
  assert.equal(after.inserted, true);
  t.diagnostic(`busy_bound_ms=200 waited_ms=${waited} refused=STORE_BUSY recovered=true`);
  store.close();
});

test("the file is the only copy: deleting it loses the work, restoring a copy brings it back", async (t) => {
  const file = freshFile();
  const backup = `${file}.backup`;
  const ran = await runWorker("run-loop", { path: file, key: KEY, writer_id: "worker-1" });
  assert.equal(ran.result.completed, true);
  const jobId = ran.result.job_id;

  const before = createSqliteStore({ path: file, writer_id: "reader" });
  assert.equal(before.count("receipts"), 1);
  before.close();
  // A clean single-owner checkpoint needs no live sidecar: closing folds the WAL in.
  assert.equal(existsSync(`${file}-wal`), false, "no uncheckpointed WAL left beside a closed file");

  // Single-owner checkpoint: copy while nobody holds the file.
  copyFileSync(file, backup);

  // The file disappears. Reopening is not silent corruption and not silent continuity:
  // it is an empty, correctly versioned database with the work gone.
  rmSync(file);
  const empty = createSqliteStore({ path: file, writer_id: "reader" });
  assert.equal(empty.describe().schema_version, STORE_SCHEMA_VERSION);
  assert.equal(empty.count("admission"), 0);
  assert.equal(empty.count("receipts"), 0);
  const manifest = await makeManifest();
  const readmitted = await admit(empty, { tenant: TENANT, operation: OPERATION, key: KEY, packet: await makePacket(manifest), manifest, now: NOW });
  assert.equal(readmitted.admitted, true, "the same key is admitted again: the prior admission is gone");
  assert.equal(readmitted.job_id, jobId, "the job id is derived from the key, so it repeats");
  assert.equal(empty.findOne("admission", (entry) => entry.job_id === jobId).attempts, 0, "and the work starts over");
  empty.close();

  // Restore: put the copy back and the completed work is readable again.
  rmSync(file);
  copyFileSync(backup, file);
  const restored = createSqliteStore({ path: file, writer_id: "reader" });
  const row = restored.findOne("admission", (entry) => entry.job_id === jobId);
  assert.equal(row.status, "done");
  assert.equal(restored.count("receipts"), 1);
  assert.equal(restored.list("receipts")[0].receipt_id, ran.result.receipt_id);
  t.diagnostic(`job=${jobId} deleted_rows=0 re_admitted_attempts=0 restored_status=done restored_receipt=${ran.result.receipt_id}`);
  restored.close();
});