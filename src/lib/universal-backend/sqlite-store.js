// An embedded SQLite store for the sandbox reference loop: the independent database
// the loop was missing, without a hosted service and without touching live data.
//
// LOCAL TOOLING ONLY. This imports node:sqlite, Node's built-in engine, so it must
// never be imported by app runtime code (routes, server functions, the Worker
// bundle): the platform runtime has no filesystem. Nothing under src/routes or in a
// *.server.js module imports this file, and nothing should.
//
// What holds because SQLite holds it, not because this file hopes so:
//   - one admission row per (tenant, operation, idempotency key): a real UNIQUE
//     index, written with INSERT ... ON CONFLICT DO NOTHING and read back inside the
//     same transaction, so there is no read-then-create window.
//   - lease fencing: every check-and-write runs inside BEGIN IMMEDIATE, and the
//     UPDATE carries the row's _rev, so a write that raced the read changes nothing.
//   - unique effect, outbox and receipt keys: primary keys plus unique indexes.
// What it does NOT hold: survival of the host. See EMBEDDED-STORE.md.
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, isAbsolute, resolve, sep } from "node:path";

export const STORE_SCHEMA_VERSION = 1;
export const DEFAULT_BUSY_MS = 4_000;
const MAX_BUSY_MS = 30_000;

function storeError(code, detail = "") {
  const error = new Error(detail ? `${code}: ${detail}` : code);
  error.code = code;
  error.is_store_error = true;
  return error;
}

// An explicit, absolute, .sqlite file outside the repository. No default, no
// in-memory fallback, no path derived from the app: a missing or unsafe path fails.
// `globalThis.process`, not a bare `process`: this module is local tooling, but it
// lives under src/ where the linter expects browser globals.
const workingDirectory = () => globalThis.process?.cwd?.() ?? "";

export function assertSafePath(path, { repo_root = workingDirectory() } = {}) {
  if (typeof path !== "string" || !path.trim()) {
    throw storeError("STORE_PATH_REQUIRED", "an explicit .sqlite path is required");
  }
  if (!isAbsolute(path)) throw storeError("STORE_PATH_NOT_ABSOLUTE", path);
  if (path.split(/[\\/]/).includes("..")) throw storeError("STORE_PATH_UNSAFE", "path traversal segment");
  if (!path.endsWith(".sqlite")) throw storeError("STORE_PATH_UNSAFE", "the file must end in .sqlite");
  const resolved = resolve(path);
  const root = resolve(repo_root);
  if (resolved === root || resolved.startsWith(root + sep)) {
    throw storeError("STORE_PATH_UNSAFE", "the database file must live outside the repository");
  }
  if (existsSync(resolved) && statSync(resolved).isDirectory()) {
    throw storeError("STORE_PATH_UNSAFE", "path is a directory");
  }
  return resolved;
}

// One table per collection the loop already uses. `typed` columns are the ones a
// constraint or a fence needs; `doc` carries the whole row. A typed column is never
// allowed to drift from the row: both are written from the same object, and reads
// overlay the column so fencing always sees the guarded value.
const TABLES = {
  admission: {
    typed: [
      ["tenant", "tenant", (v) => String(v ?? "")],
      ["operation", "operation", (v) => String(v ?? "")],
      ["idem_key", "key", (v) => String(v ?? "")],
      ["job_id", "job_id", (v) => String(v ?? "")],
      ["status", "status", (v) => String(v ?? "")],
      ["lease_owner", "lease_owner", (v) => String(v ?? "")],
      ["lease_token", "lease_token", (v) => Number(v ?? 0)],
      ["lease_expires_at", "lease_expires_at", (v) => Number(v ?? 0)],
      ["attempts", "attempts", (v) => Number(v ?? 0)],
    ],
    ddl: `CREATE TABLE IF NOT EXISTS admission (
      _key TEXT PRIMARY KEY,
      _rev INTEGER NOT NULL DEFAULT 0,
      tenant TEXT NOT NULL,
      operation TEXT NOT NULL,
      idem_key TEXT NOT NULL,
      job_id TEXT NOT NULL,
      status TEXT NOT NULL,
      lease_owner TEXT NOT NULL DEFAULT '',
      lease_token INTEGER NOT NULL DEFAULT 0,
      lease_expires_at INTEGER NOT NULL DEFAULT 0,
      attempts INTEGER NOT NULL DEFAULT 0,
      doc TEXT NOT NULL,
      UNIQUE (tenant, operation, idem_key)
    )`,
    indexes: ["CREATE UNIQUE INDEX IF NOT EXISTS admission_job ON admission (job_id) WHERE job_id <> ''"],
    // The unique tuple, for the read-back half of an atomic insert-or-readback.
    conflict: {
      sql: "SELECT * FROM admission WHERE tenant = ? AND operation = ? AND idem_key = ?",
      params: (row) => [String(row.tenant ?? ""), String(row.operation ?? ""), String(row.key ?? "")],
    },
  },
  outbox: {
    typed: [
      ["effect_key", "effect_key", (v) => String(v ?? "")],
      ["job_id", "job_id", (v) => String(v ?? "")],
      ["state", "state", (v) => String(v ?? "")],
    ],
    ddl: `CREATE TABLE IF NOT EXISTS outbox (
      _key TEXT PRIMARY KEY,
      _rev INTEGER NOT NULL DEFAULT 0,
      effect_key TEXT NOT NULL,
      job_id TEXT NOT NULL,
      state TEXT NOT NULL,
      doc TEXT NOT NULL
    )`,
    indexes: ["CREATE UNIQUE INDEX IF NOT EXISTS outbox_effect ON outbox (effect_key) WHERE effect_key <> ''"],
    conflict: {
      sql: "SELECT * FROM outbox WHERE effect_key = ?",
      params: (row) => [String(row.effect_key ?? "")],
    },
  },
  receipts: {
    typed: [
      ["receipt_id", "receipt_id", (v) => String(v ?? "")],
      ["effect_key", "effect_key", (v) => String(v ?? "")],
      ["job_id", "job_id", (v) => String(v ?? "")],
      ["acceptance", "acceptance", (v) => String(v ?? "")],
    ],
    ddl: `CREATE TABLE IF NOT EXISTS receipts (
      _key TEXT PRIMARY KEY,
      _rev INTEGER NOT NULL DEFAULT 0,
      receipt_id TEXT NOT NULL,
      effect_key TEXT NOT NULL,
      job_id TEXT NOT NULL,
      acceptance TEXT NOT NULL,
      doc TEXT NOT NULL
    )`,
    // One receipt per effect, enforced by the database rather than by the caller.
    indexes: [
      "CREATE UNIQUE INDEX IF NOT EXISTS receipts_receipt ON receipts (receipt_id) WHERE receipt_id <> ''",
      "CREATE UNIQUE INDEX IF NOT EXISTS receipts_effect ON receipts (effect_key) WHERE effect_key <> ''",
    ],
    conflict: {
      sql: "SELECT * FROM receipts WHERE receipt_id = ? OR effect_key = ?",
      params: (row) => [String(row.receipt_id ?? ""), String(row.effect_key ?? "")],
    },
  },
  sessions: {
    typed: [
      ["session_id", "session_id", (v) => String(v ?? "")],
      ["job_id", "job_id", (v) => String(v ?? "")],
      ["outcome", "outcome", (v) => String(v ?? "")],
    ],
    ddl: `CREATE TABLE IF NOT EXISTS sessions (
      _key TEXT PRIMARY KEY,
      _rev INTEGER NOT NULL DEFAULT 0,
      session_id TEXT NOT NULL,
      job_id TEXT NOT NULL,
      outcome TEXT NOT NULL,
      doc TEXT NOT NULL
    )`,
    indexes: ["CREATE UNIQUE INDEX IF NOT EXISTS sessions_session ON sessions (session_id) WHERE session_id <> ''"],
    conflict: { sql: "SELECT * FROM sessions WHERE session_id = ?", params: (row) => [String(row.session_id ?? "")] },
  },
  effects: {
    typed: [["effect_key", "effect_key", (v) => String(v ?? "")]],
    ddl: `CREATE TABLE IF NOT EXISTS effects (
      _key TEXT PRIMARY KEY,
      _rev INTEGER NOT NULL DEFAULT 0,
      effect_key TEXT NOT NULL,
      doc TEXT NOT NULL
    )`,
    indexes: ["CREATE UNIQUE INDEX IF NOT EXISTS effects_effect ON effects (effect_key) WHERE effect_key <> ''"],
    conflict: { sql: "SELECT * FROM effects WHERE effect_key = ?", params: (row) => [String(row.effect_key ?? "")] },
  },
  cycles: { typed: [], ddl: simpleTable("cycles"), indexes: [], conflict: null },
  sheet_projection: { typed: [], ddl: simpleTable("sheet_projection"), indexes: [], conflict: null },
  sheet_batches: { typed: [], ddl: simpleTable("sheet_batches"), indexes: [], conflict: null },
};

function simpleTable(name) {
  return `CREATE TABLE IF NOT EXISTS ${name} (
      _key TEXT PRIMARY KEY,
      _rev INTEGER NOT NULL DEFAULT 0,
      doc TEXT NOT NULL
    )`;
}

const stripMeta = ({ _key, _rev, ...doc }) => doc;

// Additional doc-only tables, for callers that need durable memory beyond the loop's
// own collections. Additive only: the defaults above are unchanged, and an unknown
// collection name still fails rather than silently creating a table.
export const simpleTables = (names) =>
  Object.fromEntries(names.map((name) => [name, { typed: [], ddl: simpleTable(name), indexes: [], conflict: null }]));

export function createSqliteStore({
  path,
  writer_id = "writer-1",
  busy_ms = DEFAULT_BUSY_MS,
  repo_root = workingDirectory(),
  extra_tables = {},
} = {}) {
  const file = assertSafePath(path, { repo_root });
  const tables = { ...TABLES, ...extra_tables };
  const specFor = (name) => {
    const spec = tables[name];
    if (!spec) throw storeError("COLLECTION_UNKNOWN", `no table for "${name}" (known: ${Object.keys(tables).join(", ")})`);
    return spec;
  };
  const busyMs = Math.min(Math.max(Number(busy_ms) || DEFAULT_BUSY_MS, 1), MAX_BUSY_MS);
  mkdirSync(dirname(file), { recursive: true });

  let db;
  try {
    db = new DatabaseSync(file);
    db.exec(`PRAGMA busy_timeout = ${busyMs}`);
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA synchronous = FULL");
    const version = Number(db.prepare("PRAGMA user_version").get().user_version);
    if (version === 0) {
      for (const spec of Object.values(tables)) {
        db.exec(spec.ddl);
        for (const index of spec.indexes) db.exec(index);
      }
      db.exec(`PRAGMA user_version = ${STORE_SCHEMA_VERSION}`);
    } else if (version !== STORE_SCHEMA_VERSION) {
      throw storeError("SCHEMA_VERSION_UNSUPPORTED", `file is v${version}, adapter is v${STORE_SCHEMA_VERSION}`);
    }
    // Caller-supplied tables are created on every open, idempotently, so a file
    // written before they existed still gets them.
    for (const spec of Object.values(extra_tables)) db.exec(spec.ddl);
  } catch (error) {
    if (db) {
      try {
        db.close();
      } catch {
        /* the handle is already unusable */
      }
    }
    // Our own refusals pass through; the engine's own errors (a corrupt or
    // non-database file) become one explicit, documented code.
    if (error.is_store_error) throw error;
    throw storeError("STORE_FILE_UNREADABLE", String(error?.message ?? error).slice(0, 200));
  }

  const cache = new Map();
  const prepare = (sql) => {
    if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
    return cache.get(sql);
  };

  const sql = {};
  for (const [name, spec] of Object.entries(tables)) {
    const cols = spec.typed.map(([col]) => col);
    sql[name] = {
      insert: `INSERT INTO ${name} (_key, _rev, ${cols.length ? `${cols.join(", ")}, ` : ""}doc)
        VALUES (?, 0, ${cols.map(() => "?,").join("")} ?) ON CONFLICT DO NOTHING`,
      update: `UPDATE ${name} SET _rev = _rev + 1${cols.length ? `, ${cols.map((col) => `${col} = ?`).join(", ")}` : ""}, doc = ?
        WHERE _key = ? AND _rev = ?`,
      replace: `INSERT OR REPLACE INTO ${name} (_key, _rev, ${cols.length ? `${cols.join(", ")}, ` : ""}doc)
        VALUES (?, 0, ${cols.map(() => "?,").join("")} ?)`,
      get: `SELECT * FROM ${name} WHERE _key = ?`,
      all: `SELECT * FROM ${name} ORDER BY rowid`,
      count: `SELECT COUNT(*) AS n FROM ${name}`,
    };
  }

  const typedValues = (spec, row) => spec.typed.map(([, field, cast]) => cast(row[field]));

  const decode = (spec, dbRow) => {
    if (!dbRow) return null;
    const row = { ...JSON.parse(dbRow.doc), _key: dbRow._key, _rev: Number(dbRow._rev) };
    for (const [col, field] of spec.typed) row[field] = dbRow[col];
    return row;
  };

  const readByKey = (name, spec, key) => decode(spec, prepare(sql[name].get).get(String(key)));

  const readByConflict = (name, spec, row) => {
    if (!spec.conflict) return null;
    return decode(spec, prepare(spec.conflict.sql).get(...spec.conflict.params(row)));
  };

  // Bounded waiting: SQLite blocks for busy_timeout, then reports. A lock we could
  // not take inside the bound is a refusal, never a silent no-op.
  const isBusy = (error) => error?.errcode === 5 || /database is locked|SQLITE_BUSY/i.test(String(error?.message ?? ""));
  const mapBusy = (error) => (isBusy(error) ? storeError("STORE_BUSY", `write lock not acquired within ${busyMs}ms`) : error);

  let depth = 0;
  function tx(work) {
    if (depth > 0) {
      depth += 1;
      try {
        return work();
      } finally {
        depth -= 1;
      }
    }
    try {
      db.exec("BEGIN IMMEDIATE");
    } catch (error) {
      throw mapBusy(error);
    }
    depth = 1;
    try {
      const out = work();
      db.exec("COMMIT");
      return out;
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        /* nothing to roll back */
      }
      throw mapBusy(error);
    } finally {
      depth = 0;
    }
  }

  const store = {
    writer_id,
    path: file,
    engine: "node:sqlite",
    schema_version: STORE_SCHEMA_VERSION,

    assertWriter(id) {
      if (String(id) !== writer_id) {
        const error = new Error("WRITER_CONFLICT");
        error.code = "WRITER_CONFLICT";
        throw error;
      }
    },

    // The atomic insert-or-readback: one statement either creates the row or loses to
    // the UNIQUE index, and the loser reads the winner back inside the same
    // transaction. Two processes, one row.
    insertIfAbsent(name, key, row) {
      const spec = specFor(name);
      return tx(() => {
        const full = { ...row, _key: String(key) };
        const result = prepare(sql[name].insert).run(
          String(key),
          ...typedValues(spec, full),
          JSON.stringify(stripMeta(full)),
        );
        if (result.changes === 1) return { inserted: true, row: readByKey(name, spec, key) };
        const existing = readByConflict(name, spec, full) ?? readByKey(name, spec, key);
        return { inserted: false, row: existing };
      });
    },

    // Unconditional create, kept only to model the unsafe path the fixture also
    // models: it carries no uniqueness guarantee and can replace a conflicting row.
    put(name, key, row) {
      const spec = specFor(name);
      return tx(() => {
        const full = { ...row, _key: String(key) };
        prepare(sql[name].replace).run(String(key), ...typedValues(spec, full), JSON.stringify(stripMeta(full)));
        return { row: readByKey(name, spec, key) };
      });
    },

    get(name, key) {
      const spec = specFor(name);
      return readByKey(name, spec, key);
    },

    findOne(name, predicate) {
      const spec = specFor(name);
      for (const dbRow of prepare(sql[name].all).all()) {
        const row = decode(spec, dbRow);
        if (predicate(row)) return row;
      }
      return null;
    },

    // Check-and-write in one transaction: the predicate is evaluated against the row
    // as read under the write lock, and the UPDATE carries that row's _rev, so a
    // write that raced the read changes zero rows.
    updateIf(name, key, predicate, patch) {
      const spec = specFor(name);
      return tx(() => {
        const current = readByKey(name, spec, key);
        if (!current) return { updated: false, row: null };
        if (!predicate(current)) return { updated: false, row: current };
        const next = { ...current, ...patch };
        const result = prepare(sql[name].update).run(
          ...typedValues(spec, next),
          JSON.stringify(stripMeta(next)),
          String(key),
          current._rev,
        );
        return { updated: result.changes === 1, row: readByKey(name, spec, key) };
      });
    },

    list(name) {
      const spec = specFor(name);
      return prepare(sql[name].all).all().map((dbRow) => decode(spec, dbRow));
    },

    count(name) {
      specFor(name);
      return Number(prepare(sql[name].count).get().n);
    },

    // Commits are already durable (synchronous = FULL), so there is nothing to flush.
    save() {
      return true;
    },

    describe() {
      return {
        path: file,
        engine: "node:sqlite",
        schema_version: Number(prepare("PRAGMA user_version").get().user_version),
        journal_mode: String(prepare("PRAGMA journal_mode").get().journal_mode),
        busy_timeout_ms: Number(prepare("PRAGMA busy_timeout").get().timeout),
      };
    },

    close() {
      cache.clear();
      db.close();
    },
  };

  return store;
}