# Universal Bootstrap reference loop (00-07)

A no-model, no-network reference implementation of the 00-07 architecture, on this
private branch only. It reuses the existing Prompt Transformer compiler and the
existing ledger vocabulary (job, lease, effect key, receipt) but does not import
the legacy hosted ledger and does not replace it.

Operating procedure: [`SOP.md`](./SOP.md) — versioned, written against a named revision,
covering routine recovery, stop and reopen conditions, and rollback.

Costs: [`COST-REGISTER.md`](./COST-REGISTER.md) — versioned, one row per deduplicated
provider receipt, credits / USD / compute kept apart, and explicitly not a project total.

Sandbox mode: [`SANDBOX-MODE.md`](./SANDBOX-MODE.md) — the audit and the WORK/SESSION
model, on in the local fixture only, with the hosted bindings still missing named.

Embedded store: [`EMBEDDED-STORE.md`](./EMBEDDED-STORE.md) — a real SQLite file behind
the same store interface, proven across concurrent processes and a restart on one
host; cross-sandbox persistence still unproven, and said so.

## What is here

| Boundary | File | Guarantee it demonstrates |
|---|---|---|
| 00 authority | `manifest.js` | versioned, content-addressed, tenant/operation/role scoped, expiry, spend and turn caps checked before any effect |
| 01 intake | `intake.js` | raw intent kept verbatim; packet wraps the real `compileWorkOrder` output; status is `draft_not_permission`; any edit breaks the seal |
| 02 admission | `admission.js` | one row per tenant+operation+key via atomic `insertIfAbsent`; stable `jobIdFor`; changed packet under the same key denied |
| 03 wake | `lease.js` | compare-and-set claim, incrementing lease token, durable checkpoint, superseded and expired writers refused |
| 04 handoff | `outbox.js` | outbox row before send; unknown reconciled by read-back before replay; a definitive rejection is `rejected`, not retried |
| 05 limits | `limits.js` | stop before spend cap, turn cap, expiry, pause, cancel; archive carries blocker and unblock criteria |
| 06 verifier | `verifier.js` | explicit verifier identity and readiness; one deterministic receipt per effect; promotion not enabled |
| 07 loop | `loop.js` | single ordered path, one source writer, full trace of every step |
| governance | `governance.js` | immutable stop controls, lane eligibility, owner-only gates, deterministic reopen conditions |
| repair | `repair.js` | one authorized reversible repair per lane, with the inverse recorded, never undoing an effect that landed |
| cycle | `cycle.js` | continuous checkpointed "pick next eligible step" cycle; routine faults healed without a human; acceptance only when every lane is accepted |
| projection | `sheets-projection.js` | disabled-by-default Sheets log projection; ledger stays authoritative; one row per stable event; an outage only lags reporting (see `SOP.md` §12) |
| sandbox mode | `session.js` | WORK vs SESSION: a disposable window (wall clock + step cap) over a durable job; a session ending leaves the work resumable, never done or cancelled (see `SANDBOX-MODE.md`) |
| store | `sqlite-store.js` | the same store interface on a real engine: true `UNIQUE` admission, transactional fenced updates, bounded busy handling, versioned file (see `EMBEDDED-STORE.md`) |
| sandbox OS | `sandbox-os/run.mjs` | the single executable entry: durable memory, scheduler tick with catch-up, one bounded unit per wake (operator guide: `sandbox-os/START-HERE.md`) |

## Routine operation needs no human

The cycle runs unattended for routine work and maintenance: it picks the next
eligible lane, runs one bounded step, reconciles an unknown result, attempts one
authorized reversible repair, reruns that lane's tests, and archives what it cannot
heal with a reason and a deterministic reopen condition. It never idles waiting for
text, and it is bounded by the manifest and the immutable stop controls rather than
by a person watching it.

Four gates still need an owner, and the cycle never bypasses them: `publish`,
`spend`, `grant`, `external_send`. A gated lane is held as `awaiting_owner`, cannot
be claimed by any path, and does not stall the other lanes.

An archive is never a completion. The work ends only when every lane has an
accepted receipt, at which point one explicit acceptance receipt is written.

## Running the tests

```
node --import ./test/helpers/register.mjs --test test/universal-backend.test.js
node --import ./test/helpers/register.mjs --test test/universal-backend-cycle.test.js
node --import ./test/helpers/register.mjs --test test/sandbox-session.test.js
node --import ./test/helpers/register.mjs --test test/sqlite-store.test.js
```

The tests run against `test/fixtures/local-store.js`, a disposable JSON store. Its
mutators are synchronous between check and write, which is what makes
`insertIfAbsent` and `updateIf` genuinely atomic there. The hosted entity API has no
insert-if-absent, so the same guarantee does not transfer; one test reproduces the
hosted check-then-create hazard on purpose to show the difference.

`test/sqlite-store.test.js` runs the same interface against a real SQLite file, with
several operating-system processes racing one key. That is the stronger evidence, and
it is still local: the file survives a process restart, not yet a host replacement.

## What is intentionally not enabled

- No route, page, workflow, schedule, webhook or agent imports these modules. The
  loop and the cycle are not reachable from the running app.
- No entity records, no hosted reads or writes, no model call, no deployment, no
  promotion, no credential, no billing change.
- `requestPromotion` always returns `owner_authorisation_required`.
- The verifier here is an interface with explicit state, not an independent
  authenticated principal.
- The transport is a local fixture, not a real provider call.

## Rollback and disable

Nothing is wired in, so disabling is deleting the branch. If any of it is ever
wired in, the rollback is: stop the caller (no route imports it), leave receipts
readable, and restore the previous revision. Deleting the modules changes no live
behaviour, because no live code path imports them.
