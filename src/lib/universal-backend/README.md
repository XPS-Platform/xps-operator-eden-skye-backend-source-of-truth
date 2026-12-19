# Universal Bootstrap reference loop (00-07)

A no-model, no-network reference implementation of the 00-07 architecture, on this
private branch only. It reuses the existing Prompt Transformer compiler and the
existing ledger vocabulary (job, lease, effect key, receipt) but does not import
the legacy hosted ledger and does not replace it.

## What is here

| Boundary | File | Guarantee it demonstrates |
|---|---|---|
| 00 authority | `manifest.js` | versioned, content-addressed, tenant/operation/role scoped, expiry, spend and turn caps checked before any effect |
| 01 intake | `intake.js` | raw intent kept verbatim; packet wraps the real `compileWorkOrder` output; status is `draft_not_permission`; any edit breaks the seal |
| 02 admission | `admission.js` | one row per tenant+operation+key via atomic `insertIfAbsent`; deterministic job id; changed packet under the same key denied |
| 03 wake | `lease.js` | compare-and-set claim, incrementing lease token, durable checkpoint, superseded and expired writers refused |
| 04 handoff | `outbox.js` | outbox row before send; unknown result is reconciled by read-back before any replay |
| 05 limits | `limits.js` | stop before spend cap, turn cap, expiry, pause, cancel; archive carries blocker and unblock criteria |
| 06 verifier | `verifier.js` | explicit verifier identity and readiness; one deterministic receipt per effect; promotion not enabled |
| 07 loop | `loop.js` | single ordered path, one source writer, full trace of every step |

## Running the tests

```
node --import ./test/helpers/register.mjs --test test/universal-backend.test.js
```

The tests run against `test/fixtures/local-store.js`, a disposable JSON store. Its
mutators are synchronous between check and write, which is what makes
`insertIfAbsent` and `updateIf` genuinely atomic there. The hosted entity API has no
insert-if-absent, so the same guarantee does not transfer; one test reproduces the
hosted check-then-create hazard on purpose to show the difference.

## What is intentionally not enabled

- No route, page, workflow, schedule or agent imports these modules. The loop is not
  reachable from the running app.
- No entity records, no hosted reads or writes, no model call, no deployment, no
  promotion, no credential.
- `requestPromotion` always returns `owner_authorisation_required`.
- The verifier here is an interface with explicit state, not an independent
  authenticated principal.

## Rollback and disable

Nothing is wired in, so disabling is deleting the branch. If any of it is ever
wired in, the rollback is: stop the caller (no route imports it), leave receipts
readable, and restore the previous revision. Deleting the modules changes no live
behaviour, because no live code path imports them.
