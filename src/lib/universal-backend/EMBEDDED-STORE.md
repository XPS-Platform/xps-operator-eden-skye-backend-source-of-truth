# Embedded SQLite store (sandbox-local)

**Status: implemented and tested on this branch. It is an independent database on
disk — not a hosted database, and not proof of continuity across sandboxes.**

Adapter: `sqlite-store.js`. Tests: `test/sqlite-store.test.js`, with real child
processes from `test/fixtures/sqlite-worker.js`.

## What it is

The same store interface the reference loop already uses — `insertIfAbsent`, `put`,
`get`, `findOne`, `updateIf`, `list`, `count`, `save`, `assertWriter`, `writer_id`,
`path` — backed by a real engine instead of a JSON fixture.

Engine: **Node 24.22.1's built-in `node:sqlite`** (`DatabaseSync`), checked in the
pinned local runtime before anything was written. No install, no network, no paid
service, no second database provisioned.

Local tooling only. It imports `node:sqlite` and touches the filesystem, so no route,
server function or Worker bundle may import it, and none does. The platform runtime
has no filesystem; this file is for the sandbox harness.

## Why it exists

The loop's safety argument depends on two primitives the hosted entity API does not
offer: atomic insert-if-absent, and check-and-write under a fence. This provides both
locally, on its own file, without reading or writing a single app record.

## Guarantees, and what enforces each

| Guarantee | Mechanism | Proven by |
|---|---|---|
| One admission row per `(tenant, operation, idempotency key)` | real `UNIQUE (tenant, operation, idem_key)`; `INSERT … ON CONFLICT DO NOTHING` plus read-back inside one `BEGIN IMMEDIATE` | test 2: 8 callers → 1 row, 1 job id; the engine itself refuses a raw duplicate. Test 3: 6 processes → 1 row |
| Atomic insert-or-readback | the loser reads the winner back **by the unique tuple**, not by the key string | test 2: a different `_key` with the same tuple reads the existing row, never a second one |
| Lease fencing | every check-and-write runs inside `BEGIN IMMEDIATE`, and the `UPDATE` carries the row's `_rev` | test 5: token 1 is refused after token 2 takes over |
| Unique effect, outbox and receipt keys | primary keys plus unique indexes (`outbox.effect_key`, `receipts.receipt_id`, `receipts.effect_key`, `effects.effect_key`) | tests 4 and 5: one effect, one receipt, after a restart and after a takeover |
| Bounded waiting | `PRAGMA busy_timeout` (default 4000 ms, clamped to 30000); a lock not taken in the bound is `STORE_BUSY` | test 6: 200 ms bound, refused at 202 ms, same handle recovers |
| Explicit file location | absolute, `.sqlite`, no `..`, must resolve outside the repository | test 1 |
| Schema version | `PRAGMA user_version = 1`; any other version is refused | test 1 |
| No silent fresh database | a non-database or corrupt file is `STORE_FILE_UNREADABLE` | test 1 |

Failure codes: `STORE_PATH_REQUIRED`, `STORE_PATH_NOT_ABSOLUTE`, `STORE_PATH_UNSAFE`,
`STORE_FILE_UNREADABLE`, `SCHEMA_VERSION_UNSUPPORTED`, `STORE_BUSY`,
`COLLECTION_UNKNOWN`, `WRITER_CONFLICT`.

## Evidence

```
node --import ./test/helpers/register.mjs --test --test-reporter=spec test/sqlite-store.test.js
→ tests 7 · pass 7 · fail 0
  pids=2297,2298,2299,2306,2307,2309 winner=2299 job=job_9ded20a0ec1104c114574858acc6c382 rows=1
  job=job_9ded20a0ec1104c114574858acc6c382 status=done receipt=rcpt_f291f1ba4518cb1a4d2225c1bda99b99 effects=1 receipts=1
  job=job_9ded20a0ec1104c114574858acc6c382 a_token=1 a_release=LEASE_SUPERSEDED a_checkpoint=JOB_DONE b_completed=true receipt=rcpt_f291f1ba4518cb1a4d2225c1bda99b99 effects=1 receipts=1
  busy_bound_ms=200 waited_ms=202 refused=STORE_BUSY recovered=true
  job=job_9ded20a0ec1104c114574858acc6c382 deleted_rows=0 re_admitted_attempts=0 restored_status=done restored_receipt=rcpt_f291f1ba4518cb1a4d2225c1bda99b99
```

Six distinct operating-system processes raced the same key and the same packet on one
disposable file. One admitted, five read the same row back, and the file held exactly
one admission row.

## Persistence: proven, and not proven

**Proven.** The `.sqlite` file outlives the process that wrote it. A later process
reopens it, sees the row it never saw written, and finishes the same job exactly once
(test 4: restart → `done`, one effect, one receipt). A completed job and its receipt
are still readable after reopening (test 7, restore leg).

**Not proven — cross-sandbox persistence is missing.** Nothing here replicates,
snapshots, or ships the file anywhere. If the host, container or VM is replaced, the
work is gone unless the file was copied off first. Test 7 shows the honest failure
mode: delete the file and the next open is a correctly versioned, *empty* database —
the same key is admitted again with `attempts: 0`, because the record that said
otherwise lived only in that file. This is sandbox-local persistence, not hosted
continuity, and it must not be described as such.

**Never share the active file across nodes.** SQLite's locking is POSIX advisory
locking on a local filesystem. On a network mount, or a volume attached to more than
one host without shared locking, WAL and advisory locks are unsafe and the file can be
corrupted. One writer host per file, always.

**Continuity requires one of these, neither of which is in place:**

1. **Verified persistent storage** — the same volume mounted at the same path on every
   wake, proven to survive host replacement, with the file present before the first
   writer opens it.
2. **Clean single-owner checkpoint / restore** — close the store so the WAL folds in
   (`-wal` gone, asserted in test 7), copy the file while no process holds it, and
   copy it back before any writer opens it. `node:sqlite` also exposes `backup` for an
   online copy, which is still a single-owner operation and still not multi-node.

Before anyone claims hosted continuity: prove the storage is the same volume across a
host replacement, prove the restore happens before the first writer, and re-run test
7's restore leg against that storage rather than against a temp directory.

## Operating rules

- One file per sandbox. Explicit path outside the repository; `.gitignore` covers
  `*.sqlite`, `*.sqlite-wal`, `*.sqlite-shm`, `*.sqlite-journal`, `*.db`. No database
  file, credential or transient artifact is committed.
- Synthetic data only. Never point it at app records, repository contents, user files
  or the production database.
- `save()` returns `true` and does nothing: commits are already durable
  (`synchronous = FULL`).
- `put()` is the deliberately unsafe path (`INSERT OR REPLACE`), kept only to mirror
  the fixture's modelled hazard. It carries no uniqueness guarantee; the loop never
  calls it.
- `findOne` and `list` scan the table, as the fixture does. Correct at sandbox scale;
  not a query engine for 70 stores.

## What this does not do

No hosted sandbox is started. No scheduler, wake source, isolated executor,
independent verifier principal or runtime-enforced spending ceiling is added — those
four bindings remain missing (see `SANDBOX-MODE.md` §8). No deployment, no Base44
setting, no live record, no provider or model call beyond the Builder turn that wrote
this, and no merge or publish.
