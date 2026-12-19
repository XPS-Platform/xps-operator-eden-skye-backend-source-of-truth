# XPS Operator Sandbox OS — START HERE

**One self-contained, no-network harness.** It runs on this private branch only. It is
not a hosted service, not a scheduler, and not a deployment: it runs when an outer wake
calls it, and it cannot wake a powered-off host.

Everything below is local. No provider, no model, no network call, no app setting, no
permission change, no sandbox start, no publish, no merge, no Base44 record written.

## The one invocation

```bash
node --import ./test/helpers/register.mjs \
  src/lib/universal-backend/sandbox-os/run.mjs tick
```

That is the whole operating surface: one executable entry, one command. `tick` opens the
slot for the current wake (deduplicated, with a persisted cursor), claims the slot lease,
and runs at most one eligible unit. Running it twice for the same wake does nothing the
second time.

The `--import` hook is the existing test alias loader, needed because the Prompt
Transformer compiler is imported through the app's `@/` alias. Nothing else is loaded.

| Command | What it does |
|---|---|
| `tick` | The one-shot entry. Opens the current slot, then runs one unit. |
| `tick --schedule-only` | Scheduler decision only: opens the slot, runs no work. |
| `init` | Writes the synthetic request, manifest, approved packet and contract v1. |
| `work` | Claims the slot for `--at` and runs one unit (resume path). |
| `stop` / `resume` | Sets or clears the intentional stop control. |
| `contract` | Records a revised draft and shows it refused at admission. |
| `inspect` | Prints the durable state as one JSON line. |
| `demo` | The full process-level proof: SIGKILL mid-work, later process finishes. |

Flags: `--db=<absolute .sqlite path>`, `--at=<ISO time>`, `--crash-after=effect`,
`--schedule-only`.

## The database

One protected writable SQLite file, outside the source tree:

- default `$TMPDIR/xps-sandbox-os/sandbox-os.sqlite`; override with `--db`
- the directory is created `0700` and the file `0600`
- the adapter refuses a relative path, a `..` segment, a directory, or any path inside
  the repository — so it can never be written next to the code or committed
- `*.sqlite*` is gitignored; no database file is in the tree

Durable memory in that one file: original intent (write-once), versioned contract,
approved packet, manifest, decisions, schedule slots, cursor, stop control, job/session
checkpoints, events, results, receipts, and the loop's own admission/outbox/effects.

## The scheduler

Deterministic, 15-minute slots keyed `YYYY-MM-DDTHH:mmZ`, so the same wake always maps to
the same slot.

- **Deduplication:** the slot row is the key. A second wake in the same slot finds the row
  and returns `SLOT_ALREADY_OPENED`; it never opens a second slot.
- **One catch-up policy:** `collapse_to_one`. Any number of missed slots becomes exactly
  one catch-up run, with the missed count recorded on the slot. Past 96 missed slots (24h)
  it holds with `CATCH_UP_TOO_STALE` instead of catching up.
- **Cursor:** persisted, advanced under a revision guard. A clock that reads before the
  cursor is refused with `CLOCK_BEFORE_CURSOR` rather than replaying.
- **Lease:** the worker that runs the slot holds a token-fenced lease. A worker that wakes
  after expiry cannot complete under the dead lease; the next claim increments the token.

## The worker

1. Checks the stop control first — a stopped system opens no slot and runs no unit.
2. Loads intent, contract, approved packet and manifest **from the database**, re-verifies
   the packet's own seal, and re-checks the manifest. An edited packet fails; an expired
   manifest holds.
3. Computes the job id from the stored admission key, so every process computes the same
   job id for the same work.
4. Resumes one eligible unit through the existing loop and session code: claim with a
   fresh token, limits, checkpoint, fenced effect, read-back, verification, receipt.
5. On an interrupted attempt it **reads the effect back before retrying**. One bounded
   retry is allowed, only for `EFFECT_NOT_OBSERVED` / `DELIVERY_UNKNOWN`. Anything else
   holds with the exact blocker recorded.
6. Writes a result, a checkpoint and an event, then exits.

## Fixtures, clearly labelled

The transport and the verifier are stubs in `fixtures.js`, and both say so in their own
output:

- transport: writes the effect into the sandbox database, sends nothing, no network
- verifier: a separate id with local evidence only — **not** a separately authenticated
  principal

Nothing in this harness calls a provider, and the Sheets projection is not wired in: it
stays an optional export that is off, with no dependency and no network.

## The proof

```bash
node --import ./test/helpers/register.mjs \
  src/lib/universal-backend/sandbox-os/run.mjs demo \
  --db=/tmp/xps-sandbox-os-demo/sandbox-os.sqlite
```

Every step is a separate operating-system process against the same file. What it shows:

1. the synthetic request, manifest, approved packet and contract v1 are written once;
2. the slot opens for the 12:00 wake;
3. `work --crash-after=effect` is **SIGKILLed** after the effect is committed and before
   any receipt — the dangerous window, left in place;
4. `inspect` reads that window back: `effects 1`, `receipts 0`, job `claimed`;
5. the duplicate wake is refused, no second slot;
6. a later process, two minutes on, reopens the same file, computes the **same job id**,
   finds the effect, does **not** resend (`sends: 0`), writes the receipt and completes;
7. the same slot cannot run again (`SLOT_CLOSED`);
8. a missed wake of three slots collapses into one catch-up run, and the already-finished
   job returns `JOB_DONE` with no new effect;
9. the same missed slot cannot open twice;
10. the stop control blocks a tick until it is cleared;
11. a revised draft is recorded as contract v2 and **refused** at admission
    (`PACKET_CHANGED_FOR_KEY`), leaving the approved packet untouched.

The final `inspect` shows `effects 1`, `receipts 1`, `admission 1`, the job `done` at
`attempts 2`, slot lease tokens `2` (the fence moved), and the intent hash and job id
identical to the first process.

## Regression

```bash
node --import ./test/helpers/register.mjs --test \
  test/sandbox-os.test.js \
  test/sqlite-store.test.js \
  test/sandbox-session.test.js \
  test/universal-backend.test.js \
  test/universal-backend-cycle.test.js \
  test/sheets-projection.test.js
```

## Remaining gates before anything hosted

1. **Durable storage that survives sandbox replacement.** Proven only for a process
   restart on one host. The file does not replicate, and must never be shared across
   nodes without shared locking. Before a hosted claim: prove the same volume is mounted
   at the same path after a host replacement, prove the file is restored before the first
   writer opens it, and re-run the restore leg against that storage.
2. **A real outer wake.** No scheduler, cron or webhook calls this entry yet. `tick` runs
   when something runs it; nothing here wakes a powered-off host, and nothing is claimed
   to.
3. **Separately authenticated independent verification.** The verifier here is a labelled
   stub with its own id. It proves the check exists and is wired, not that the verifier is
   an independent principal that can prove it is not the builder.
4. **An isolated executor and a runtime-enforced spending ceiling.** Limits are enforced in
   code at step boundaries; nothing binds the executor if the code is bypassed.
5. **Overnight execution stays OFF** until 1–4 are real. The stop conditions remain: first
   of completion, pause, expiry, exhausted budget, unverifiable effect, or an action
   outside scope.

No claim of a live backend is made anywhere in this harness. Local evidence is local.
