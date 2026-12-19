// The single executable entry for the XPS Operator Sandbox OS.
//
// FIXTURE ONLY. The transport and the verifier are local stubs (see fixtures.js):
// nothing is sent, no provider is called, no model is called, no app setting is read
// or changed, no sandbox is started, nothing is published or merged.
//
//   node --import ./test/helpers/register.mjs \
//     src/lib/universal-backend/sandbox-os/run.mjs <command> [flags]
//
// commands: init | contract | tick | work | stop | resume | inspect | demo
// flags:    --db=<absolute .sqlite path>   --at=<ISO time>   --crash-after=effect
//
// `tick` is the one-shot entry: it opens the slot for the current wake (deduplicated,
// with a lease and a persisted cursor) and runs one eligible unit. It cannot wake a
// powered-off host; it runs only when an outer wake calls it.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createSqliteStore, simpleTables } from "../sqlite-store.js";
import { jobIdFor } from "../admission.js";
import { effectKeyFor } from "../session.js";
import { iso } from "../hash.js";
import {
  MEMORY_TABLES,
  latestOf,
  readCheckpoint,
  readControl,
  readOnce,
  recordDecision,
  setControl,
  versionsOf,
} from "./memory.js";
import { initialise, reviseContract } from "./setup.js";
import { claimSlot, closeSlot, slotKeyFor, tick } from "./scheduler.js";
import { runUnit } from "./worker.js";
import {
  FIXTURE_TRANSPORT_LABEL,
  FIXTURE_VERIFIER_LABEL,
  OPERATION,
  TENANT,
  WORK_ID,
  createFixtureTransport,
  fixtureVerifier,
} from "./fixtures.js";

const SELF = fileURLToPath(import.meta.url);
const ALIAS_HOOK = resolve(dirname(SELF), "../../../../test/helpers/register.mjs");
const DEFAULT_DB = resolve(tmpdir(), "xps-sandbox-os", "sandbox-os.sqlite");

const out = (label, value) => console.log(`[${label}] ${JSON.stringify(value)}`);

const parse = (argv) => {
  const [command = "help", ...rest] = argv;
  const flags = {};
  for (const arg of rest) {
    if (!arg.startsWith("--")) continue;
    const [name, value = "true"] = arg.slice(2).split("=");
    flags[name] = value;
  }
  return { command, flags };
};

const atOf = (flags, fallback = Date.now()) => {
  if (!flags.at) return fallback;
  const parsed = Date.parse(flags.at);
  if (!Number.isFinite(parsed)) throw new Error(`AT_INVALID: ${flags.at}`);
  return parsed;
};

// One protected writable database, outside the source tree, owner-only.
function openStore(dbPath, writer_id) {
  mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
  const store = createSqliteStore({ path: dbPath, writer_id, extra_tables: simpleTables(MEMORY_TABLES) });
  chmodSync(store.path, 0o600);
  return store;
}

async function doWork(store, { at, slot_key, lease_token, crash_after = "" }) {
  const transport = createFixtureTransport(store, { now: at, crash_after });
  const result = await runUnit({
    store,
    work_id: WORK_ID,
    now: at,
    worker_id: "worker-1",
    transport,
    verifier: fixtureVerifier(store.writer_id),
  });
  const closed = await closeSlot(store, slot_key, lease_token, { now: at, detail: String(result.reason || result.status || "unit") });
  return { ...result, sends: transport.sends(), slot_closed: Boolean(closed.updated), transport: FIXTURE_TRANSPORT_LABEL };
}

// Claim the slot (the execution lease) and run one unit under it.
async function runSlot(store, { at, slot_key, crash_after = "" }) {
  const claim = await claimSlot({ store, slot_key, now: at, worker_id: "worker-1" });
  if (!claim.claimed) return { claimed: false, reason: claim.reason };
  const summary = await doWork(store, { at, slot_key, lease_token: claim.lease_token, crash_after });
  return { claimed: true, slot_lease_token: claim.lease_token, ...summary };
}

const commands = {
  async init({ db, at }) {
    const store = openStore(db, "writer-1");
    try {
      const summary = await initialise({ store, now: at });
      out("init", { db: store.path, ...summary });
      return summary;
    } finally {
      store.close();
    }
  },

  async contract({ db, at }) {
    const store = openStore(db, "writer-1");
    try {
      const summary = await reviseContract({ store, now: at });
      out("contract", { db: store.path, ...summary });
      return summary;
    } finally {
      store.close();
    }
  },

  async tick({ db, at, flags }) {
    const store = openStore(db, "scheduler-1");
    try {
      const decision = await tick({ store, now: at, work_id: WORK_ID });
      const summary = { tick: decision };
      if (decision.ran && !flags["schedule-only"]) {
        summary.work = await runSlot(store, { at, slot_key: decision.slot_key });
      }
      out("tick", { db: store.path, ...summary });
      return summary;
    } finally {
      store.close();
    }
  },

  async work({ db, at, flags }) {
    const store = openStore(db, "writer-1");
    try {
      const slot_key = slotKeyFor(at);
      const summary = await runSlot(store, {
        at,
        slot_key,
        crash_after: flags["crash-after"] ?? "",
      });
      out("work", { db: store.path, slot_key, ...summary });
      return summary;
    } finally {
      store.close();
    }
  },

  async stop({ db, at, flags }) {
    const store = openStore(db, "writer-1");
    try {
      const row = await setControl(store, "stop", { stopped: true, reason: flags.reason ?? "operator_stop", at: iso(at) });
      await recordDecision(store, { work_id: WORK_ID, decision: "stop_control_set", detail: { reason: row.reason }, at });
      out("stop", { db: store.path, stopped: true, reason: row.reason });
      return row;
    } finally {
      store.close();
    }
  },

  async resume({ db, at }) {
    const store = openStore(db, "writer-1");
    try {
      const row = await setControl(store, "stop", { stopped: false, cleared_at: iso(at) });
      await recordDecision(store, { work_id: WORK_ID, decision: "stop_control_cleared", detail: {}, at });
      out("resume", { db: store.path, stopped: Boolean(row.stopped) });
      return row;
    } finally {
      store.close();
    }
  },

  async inspect({ db }) {
    const store = openStore(db, "inspector");
    try {
      const intent = readOnce(store, "intent", WORK_ID);
      const packet = readOnce(store, "packet", WORK_ID);
      const manifest = readOnce(store, "manifest", WORK_ID);
      const job_id = intent ? await jobIdFor(TENANT, OPERATION, intent.body.admission_key) : null;
      const job = job_id ? store.findOne("admission", (row) => row.job_id === job_id) : null;
      const receipts = store.list("receipts");
      const result = job_id ? store.get("result", `result/${effectKeyFor(job_id)}`) : null;
      const checkpoint = readCheckpoint(store, WORK_ID);
      const summary = {
        db: store.path,
        counts: {
          memory: store.count("memory"),
          schedule: store.count("schedule"),
          control: store.count("control"),
          checkpoint: store.count("checkpoint"),
          event: store.count("event"),
          result: store.count("result"),
          admission: store.count("admission"),
          outbox: store.count("outbox"),
          effects: store.count("effects"),
          receipts: store.count("receipts"),
          sessions: store.count("sessions"),
        },
        work_id: WORK_ID,
        admission_key: intent?.body.admission_key ?? null,
        intent_sha256: intent?.sha256 ?? null,
        work_order_id: intent?.body.work_order_id ?? null,
        packet_id: packet?.body.packet_id ?? null,
        packet_status: packet?.body.status ?? null,
        manifest_id: manifest?.body.manifest_id ?? null,
        contract_versions: versionsOf(store, "contract", WORK_ID).length,
        job_id,
        job: job ? { status: job.status, attempts: job.attempts, lease_owner: job.lease_owner, lease_expires_at: job.lease_expires_at } : null,
        effect_keys: store.list("effects").map((row) => row.effect_key),
        receipts: receipts.map((row) => ({ receipt_id: row.receipt_id, acceptance: row.acceptance, effect_key: row.effect_key })),
        slots: store.list("schedule").map((row) => ({ slot_key: row.slot_key, state: row.state, missed: row.missed, policy: row.policy, lease_token: row.lease_token })),
        stop_control: readControl(store, "stop")?.stopped ?? false,
        checkpoint: checkpoint ? { stage: checkpoint.stage, recovery: checkpoint.recovery ?? "none", receipt_id: checkpoint.receipt_id ?? "" } : null,
        result: result ? { outcome: result.outcome, receipt_id: result.receipt_id, effects: result.effects, receipts: result.receipts, recovery: result.recovery } : null,
      };
      out("inspect", summary);
      return summary;
    } finally {
      store.close();
    }
  },
};

// The demonstration runs the real entry in real child processes: one is SIGKILLed
// mid-work, and a later process reopens the same file and finishes the same job.
async function demo({ db }) {
  const T0 = Date.parse("2026-12-19T12:00:00.000Z");
  const at = (minutes) => new Date(T0 + minutes * 60_000).toISOString();
  out("demo", {
    db,
    work_id: WORK_ID,
    fixture_transport: FIXTURE_TRANSPORT_LABEL,
    fixture_verifier: FIXTURE_VERIFIER_LABEL,
    note: "no network, no provider, no model, no app setting, no sandbox start, no publish, no merge",
  });

  const child = (label, args) => {
    const result = spawnSync(globalThis.process.execPath, ["--import", ALIAS_HOOK, SELF, ...args, `--db=${db}`], {
      encoding: "utf8",
    });
    const line = {
      exit: result.status,
      signal: result.signal ?? null,
      stdout: (result.stdout ?? "").trim().split("\n").filter(Boolean),
      stderr: (result.stderr ?? "").trim().split("\n").slice(-2).filter(Boolean),
    };
    out(label, line);
    return line;
  };

  child("1-init", ["init", `--at=${at(0)}`]);
  child("2-tick", ["tick", `--at=${at(0)}`, "--schedule-only"]);
  child("3-work-crash", ["work", `--at=${at(0)}`, "--crash-after=effect"]);
  child("4-inspect-after-crash", ["inspect"]);
  child("5-duplicate-wake", ["tick", `--at=${at(0)}`, "--schedule-only"]);
  child("6-resume-later-process", ["work", `--at=${at(2)}`]);
  child("7-same-slot-again", ["work", `--at=${at(2)}`]);
  child("8-missed-wake-oneshot", ["tick", `--at=${at(60)}`]);
  child("9-same-missed-slot-again", ["tick", `--at=${at(60)}`]);
  child("10-stop", ["stop", "--reason=operator_demo_stop"]);
  child("11-tick-while-stopped", ["tick", `--at=${at(75)}`]);
  child("12-resume", ["resume"]);
  child("13-tick-after-resume", ["tick", `--at=${at(75)}`]);
  child("14-revised-contract-refused", ["contract", `--at=${at(76)}`]);
  child("15-inspect-final", ["inspect"]);
  out("demo", { exit: 0, note: "every step above ran as a separate process against the same file" });
  return { ok: true };
}

async function main() {
  const { command, flags } = parse(globalThis.process.argv.slice(2));
  const db = flags.db ? resolve(flags.db) : DEFAULT_DB;
  const at = atOf(flags);

  const known = command === "demo" || Boolean(commands[command]);
  if (!known) {
    out("usage", {
      entry: "src/lib/universal-backend/sandbox-os/run.mjs",
      command: "node --import ./test/helpers/register.mjs src/lib/universal-backend/sandbox-os/run.mjs tick",
      commands: [...Object.keys(commands), "demo"],
      flags: ["--db=<absolute .sqlite>", "--at=<ISO>", "--crash-after=effect", "--schedule-only"],
      db_default: DEFAULT_DB,
    });
    if (command !== "help") globalThis.process.exitCode = 2;
    return;
  }

  if (command === "demo") {
    await demo({ db });
    return;
  }

  await commands[command]({ db, at, flags });
}

main().catch((error) => {
  out("error", { code: error?.code ?? "ERROR", message: String(error?.message ?? error).slice(0, 300) });
  globalThis.process.exitCode = 1;
});