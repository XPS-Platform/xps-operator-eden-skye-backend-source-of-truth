// A real second process for the SQLite tests. Each mode opens the same disposable
// .sqlite file through the adapter and reports what it observed on stdout as JSON.
//
// Usage: node test/fixtures/sqlite-worker.js <mode> '<json args>'
import { createSqliteStore } from "../../src/lib/universal-backend/sqlite-store.js";
import { admit } from "../../src/lib/universal-backend/admission.js";
import { checkpoint, claim, release } from "../../src/lib/universal-backend/lease.js";
import { runLoop } from "../../src/lib/universal-backend/loop.js";
import { KEY, NOW, OPERATION, TENANT, independentVerifier, makeManifest, makePacket, storeTransport } from "./sqlite-scenario.js";

const [mode, rawArgs = "{}"] = process.argv.slice(2);
const args = JSON.parse(rawArgs);

const say = (label, value) => process.stdout.write(`${label} ${JSON.stringify(value)}\n`);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function main() {
  if (mode === "hold-lock") {
    // Hold the write lock so another process must wait inside its bound.
    const store = createSqliteStore({ path: args.path, writer_id: "lock-holder", busy_ms: args.busy_ms });
    store.insertIfAbsent("cycles", "lock-probe", { cycle_id: "lock-probe" });
    const { DatabaseSync } = await import("node:sqlite");
    const raw = new DatabaseSync(args.path);
    raw.exec("PRAGMA busy_timeout = 5000");
    raw.exec("BEGIN IMMEDIATE");
    raw.prepare("UPDATE cycles SET doc = doc WHERE _key = ?").run("lock-probe");
    say("LOCKED", { pid: process.pid });
    await sleep(args.hold_ms);
    raw.exec("COMMIT");
    raw.close();
    store.close();
    say("RESULT", { released: true });
    return;
  }

  const store = createSqliteStore({ path: args.path, writer_id: args.writer_id ?? "worker", busy_ms: args.busy_ms });
  const manifest = await makeManifest();

  try {
    if (mode === "admit") {
      const packet = await makePacket(manifest, args.key ?? KEY, args.variant ?? "");
      // A start barrier, so every worker races on the same instant rather than in turn.
      if (args.start_at) {
        const wait = args.start_at - Date.now();
        if (wait > 0) await sleep(wait);
      }
      const result = await admit(store, {
        tenant: TENANT,
        operation: OPERATION,
        key: args.key ?? KEY,
        packet,
        manifest,
        now: NOW,
      });
      say("RESULT", {
        pid: process.pid,
        admitted: result.admitted,
        duplicate: Boolean(result.duplicate),
        reason: result.reason ?? "",
        job_id: result.job_id,
      });
      return;
    }

    if (mode === "resume") {
      const row = await store.findOne("admission", (entry) => entry.job_id === args.job_id);
      say("RESULT", {
        pid: process.pid,
        found: Boolean(row),
        job_id: row?.job_id ?? null,
        status: row?.status ?? null,
        attempts: row?.attempts ?? null,
        checkpoint: row?.checkpoint ?? null,
      });
      return;
    }

    if (mode === "stale-writer") {
      // Claim, then sit past the lease: another process takes over and the token moves.
      const claimed = await claim(store, args.job_id, `worker-a-${process.pid}`, { now: NOW, leaseMs: args.lease_ms });
      say("CLAIMED", { pid: process.pid, claimed: claimed.claimed, lease_token: claimed.lease_token });
      await sleep(args.hold_ms);
      const released = await release(store, args.job_id, claimed.lease_token, { status: "queued" });
      const saved = await checkpoint(store, args.job_id, claimed.lease_token, { stage: "stale", evidence: "late" });
      say("RESULT", { pid: process.pid, released, saved });
      return;
    }

    if (mode === "run-loop") {
      const packet = await makePacket(manifest, args.key ?? KEY);
      const result = await runLoop({
        store,
        writer_id: args.writer_id ?? "worker",
        manifest,
        packet,
        operation: OPERATION,
        key: args.key ?? KEY,
        transport: storeTransport(store),
        verifier: independentVerifier(args.writer_id ?? "worker"),
        worker_id: args.writer_id ?? "worker",
        clock: () => args.clock_ms ?? NOW,
        effect_body: `${args.key ?? KEY} body`,
      });
      say("RESULT", {
        pid: process.pid,
        ran: result.ran,
        reason: result.reason,
        job_id: result.job_id,
        completed: result.completed,
        effects: result.effects,
        receipts: result.receipts,
        receipt_id: result.receipt_id ?? null,
        accepted: result.accepted ?? false,
      });
      return;
    }

    throw new Error(`UNKNOWN_MODE:${mode}`);
  } finally {
    store.close();
  }
}

main().catch((error) => {
  process.stdout.write(`FAILED ${JSON.stringify({ code: error.code ?? "", message: String(error.message).slice(0, 200) })}\n`);
  process.exitCode = 1;
});