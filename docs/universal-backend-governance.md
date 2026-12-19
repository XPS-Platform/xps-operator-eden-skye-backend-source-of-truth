# Universal Bootstrap governance — autonomous routine operation

Status: implemented and proven on the private branch with local fixtures only.
No hosted binding, schedule, webhook or model call is enabled.

## The change

Routine operation and maintenance of the XPS sandbox no longer require a human.
The cycle picks its own next step, heals one recoverable fault, archives what it
cannot heal, and moves on. Waiting on an owner never stops unrelated work.

What still requires an owner, and can never be self-granted: `publish`, `spend`,
`grant`, `external_send`.

## The stop envelope

`createStopControls` produces a frozen object bound to one manifest:

- `manifest_id` — controls from another manifest are refused (`MANIFEST_MISMATCH`)
- `max_steps` — a hard ceiling on steps per cycle (`MAX_STEPS_REACHED`)
- `deadline` — an absolute epoch-ms expiry (`DEADLINE_REACHED`)
- `owner_stop` — an owner can halt everything (`OWNER_STOP`)

It is checked **before launch** (before any lane is admitted) and **before every
step**. The manifest's own expiry, operation scope, role, spend cap and turn cap are
re-checked inside each step by the existing loop, so the cycle cannot outlive its
authority by one step.

## Lane states

| State | Meaning | Pickable |
|---|---|---|
| `queued` | admitted, free | yes |
| `claimed` | leased by a worker | only when the lease has expired |
| `awaiting_owner` | held on an owner-only gate | never, by any path |
| `archived_blocked` | unresolved, with blocker and reopen condition | never |
| `paused` / `cancelled` | owner action | never |
| `done` | accepted receipt written | never |

`isEligible` is the only thing that decides what runs next. The pick order is the
store's admission order, so two cycles over the same store behave the same way.

## The cycle

```
check stop controls (before launch)
admit each lane once (stable job id from tenant+operation+key)
hold owner-gated lanes before any claim
loop:
  check stop controls
  pick the next eligible lane  ── none left ──▶ assess
  run one bounded step (existing runLoop: manifest → admit → claim → fence →
                        checkpoint → handoff → deliver → reconcile → verify → receipt)
  accepted                    → next lane
  receipt blocked             → archive with reopen condition → next lane
  paused/cancelled/held       → record, do not touch → next lane
  fault                       → reconcile if unknown
                              → one reversible repair
                              → rerun the lane's tests
                                   pass → retry the lane next step
                                   fail → archive with reopen condition → next lane
                              → repair refused → archive with reopen condition → next lane
assess → acceptance receipt only if every lane is accepted
```

Every iteration writes to the cycle row (`steps`, `events`) before moving on, so a
restart resumes the same cycle rather than starting a second one.

## Fault taxonomy

- **Unknown** — the send may or may not have landed. Reconciled by read-back; if the
  effect is found, no replay and no repair; if confirmed absent, the replay is a
  decision backed by evidence.
- **Rejected** — the far side definitively refused and nothing landed. This is the
  only repairable fault: `reset_rejected_handoff` returns the outbox row to
  `pending`, records the inverse (`reject the handoff again and archive the lane`),
  and increments `repair_attempts` to its ceiling of 1.
- **Verifier denial** — the effect landed but acceptance was blocked. Not a fault to
  retry; the lane is archived as unresolved.

A repair refuses to run if an effect already landed, if another worker holds a live
lease, if the repair budget is spent, or if the outbox row is not in `rejected`.

## Archive and reopen

`archive` requires both a blocker and unblock criteria. The criteria are derived:

```
reopen:<operation>:<reason-slug>#<first 16 hex of sha256(job|operation|reason)>
```

The same failure always produces the same condition, so it can be re-derived later
without trusting the archive row. Archiving one lane never touches another.

## Acceptance

- An archive is never a completion.
- A blocked receipt is never a completion.
- Work ends only when **every** lane is `done` with an accepted receipt; then one
  deterministic acceptance receipt is written (`acc_<sha256(work_id|manifest_id)>`).
- Otherwise the cycle reports `incomplete` with `OWNER_GATE_OPEN`, `LANE_ARCHIVED`,
  `LANE_PENDING` or `NO_LANES`, and writes no acceptance receipt.

## Evidence (local fixtures)

`test/universal-backend-cycle.test.js` — 5 tests:

1. one recoverable rejection → repair → tests pass → retry → accepted → one
   acceptance receipt, one effect, one delivery receipt, `repair_attempts: 1`
2. unresolved lane (repair then failing tests) → archived with blocker
   `routine_fault:REPAIR_REQUIRED;repair_tests_failed` and a reopen condition that is
   byte-identical across two independent runs; independent lane completes; acceptance
   `incomplete`, no acceptance receipt
3. crash after claim → restart from the persisted store → same job id, checkpoint
   intact, expired lease refused (`LEASE_EXPIRED`), new worker completes once, stale
   token cannot write
4. owner gate on one lane → `awaiting_owner`, other lane completes, gate cannot be
   claimed or run directly (`JOB_AWAITING_OWNER`), a second cycle does not bypass or
   duplicate
5. stop controls frozen, `OWNER_STOP` before launch admits nothing, `max_steps: 1`
   stops mid-cycle and a later cycle finishes the rest

## Hosted bindings still absent

Nothing here is connected to the running app. Absent, by design:

- no route, page, workflow, schedule, webhook or agent imports these modules
- no entity records, no hosted reads or writes, no Base44 ledger writes
- no model call, no provider call, no deployment, no credential, no billing change
- no real scheduler wake: the cycle is invoked by its caller, not by a timer
- the verifier is an interface with explicit state, not a separate authenticated
  principal
- the store is a local JSON fixture; the hosted entity API cannot enforce the
  uniqueness boundary 02 depends on

## Cheapest next real proof

Bind `admit` to a datastore with a genuine unique index on tenant+operation+key
(the already-connected Supabase Postgres is the least new moving part), then run the
concurrent-admission test and one cycle against it. That is the single step that
turns fixture atomicity into runtime atomicity. It needs owner authorisation.
