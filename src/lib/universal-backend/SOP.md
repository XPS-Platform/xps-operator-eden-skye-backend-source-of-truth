# XPS sandbox backend — operating SOP

**Version 1.0 · 2026-12-19 · work `xps-sandbox-operations-sop-01`**
Applies to branch `xps-universal-backend-private` (`b44/6b267d73ff98047b0d7a64e9`),
revision `efccb046a62a94e4cc1cf0adde8231e9a0f06731`.
Owner: Jeremy. Writer of this document: one (the Builder turn that produced it).

This is the operating procedure for the 00–07 reference loop and the governance
cycle in this directory. It describes what the code **actually does today**, with
the evidence that shows it. It is not a description of a running service.

> **There is no 24/7 operation to describe.** No scheduler, worker, route or hosted
> store is bound to this code. Unattended behaviour is proven only inside the local
> fixture. A claim of continuous operation waits for a live isolated run, which has
> not happened.

---

## 1. What this is, and what it is not

**Is:** a no-model, no-network reference implementation of admission, sealed work
orders, a fenced queue, one scoped auto-repair, archiving with a deterministic
reopen condition, and independent acceptance — reproducible offline in seconds.

**Is not:** deployed, scheduled, wired to an entity, reachable from the app, or
authorised to spend, publish, grant or send externally.

| Layer | Status | Where |
|---|---|---|
| Manifest, packet, admission, lease, outbox, limits, verifier, loop | **Local, tested** | `manifest.js` … `loop.js` |
| Governance, repair, cycle | **Local, tested** | `governance.js`, `repair.js`, `cycle.js` |
| Durable store | **Local fixture only** | `test/fixtures/local-store.js` (JSON file) |
| Scheduler wake, worker process, queue runner | **Absent** | — |
| Hosted entity / JobRecord / JobReceipt binding | **Absent** | — |
| Real transport (provider, HTTP, deploy) | **Absent** — fixture transport | tests |
| Independent verifier as a separate authenticated principal | **Absent** — interface with explicit state | `verifier.js` |
| Model calls, spend, credentials, billing | **Absent** | — |

---

## 2. Operating model in one page

- **One writer.** `store.assertWriter(writer_id)` throws `WRITER_CONFLICT` before any
  write. A second writer is refused; there is no failover writer.
- **A lane** is one admitted job: `tenant + operation + key`. Its id is derived, not
  generated: `job_<sha256(tenant:operation:key)[0..32]>`. The same key always yields
  the same job, before and after a restart.
- **Lane states:** `queued` → `claimed` → `done`, plus `awaiting_owner`,
  `archived_blocked`, `paused`, `cancelled`. Only `queued`, or `claimed` with an
  expired lease, is pickable.
- **Five collections:** `admission`, `outbox`, `effects`, `receipts`, `cycles`.
- **A step** is one bounded pass of `runLoop` for one lane. **The cycle** is the loop
  that picks the next eligible lane and decides what to do with the result.
- **Nothing waits for a person except an owner-only gate.**

---

## 3. Deterministic step table

Columns: what starts the step and what it needs → what the system is authorised to do
→ the evidence it leaves → the state it moves to → the exact condition that stops it
or reopens it.

| # | Trigger & input | Authorised action | Evidence | Next state | Stop / reopen |
|---|---|---|---|---|---|
| S0 | Owner supplies manifest inputs | `createManifest` — sorts operations/roles, hashes content, freezes | `manifest_id = man_<sha256(content)[0..32]>`, `rollback` string | Frozen manifest | `MANIFEST_MISSING`, `MANIFEST_VERSION_UNSUPPORTED` |
| S1 | Manifest + limits | `createStopControls` → `{manifest_id, max_steps, deadline, owner_stop}` frozen | Controls object (in memory, not persisted) | Armed | `CONTROLS_MISSING`, `MANIFEST_MISMATCH` |
| S2 | Raw intent + intake + identity | `buildPacket` → existing `compileWorkOrder` + `verifyWorkOrder` | Packet: `packet_id = pkt_<sha>`, `raw` verbatim, `status: draft_not_permission`, `transformer_valid` | Sealed **draft** (never permission) | `RAW_INTENT_REQUIRED`, `PACKET_SEAL_INVALID`, `DRAFT_TREATED_AS_PERMISSION`, `RAW_INTENT_ALTERED`, `WORK_ORDER_SUBSTITUTED`, `WORK_ORDER_INVALID:<issues>` |
| S3 | Controls, before anything is admitted | `checkStopControls` | `cycles` row created: `started_at`, `steps: 0` | Running, or halted | `OWNER_STOP`, `DEADLINE_REACHED`, `MAX_STEPS_REACHED`, `MANIFEST_MISMATCH` — nothing is admitted |
| S4 | Packet + tenant + operation + key | `checkManifest` → `verifyPacket` → scope compare → `insertIfAbsent(admission, admission_key)` | Admission row: `job_id`, `packet_sha256`, `status: queued`, `lease_token: 0` | `queued` | Denied: `MANIFEST_TAMPERED`, `MANIFEST_EXPIRED`, `MANIFEST_TENANT_MISMATCH`, `OPERATION_NOT_GRANTED`, `ROLE_NOT_GRANTED`, `SPEND_CAP_REACHED`, `TURN_CAP_REACHED`, `PACKET_SCOPE_MISMATCH`, `MANIFEST_MISMATCH`, `PACKET_CHANGED_FOR_KEY` |
| S5 | Lane flagged `requires_owner` | `holdForOwner` (gate must be one of `publish`, `spend`, `grant`, `external_send`) | `status: awaiting_owner`, `owner_gate`, `reopen_condition`, lease cleared | `awaiting_owner` — **not pickable by any path** | Reopen: `reopen:<operation>:owner_gate_<gate>#<sha256[0..16]>` |
| S6 | Cycle loop | `isEligible` over admission rows in store order | `cycles.events: step` with lane key and job id | Step begins | No eligible lane → S19 |
| S7 | Eligible lane | `claim` — compare-and-set on `lease_token` + `lease_expires_at <= now`, token +1 | `status: claimed`, `lease_owner`, `lease_token`, `lease_expires_at` (default +30 000 ms), `attempts + 1` | `claimed` | `LEASE_HELD_BY_<owner>`, `CLAIM_RACED`, `JOB_AWAITING_OWNER`, `JOB_<STATUS>` |
| S8 | Claimed lane + manifest | `enforce` — re-checks status then manifest with spend/turn inputs | `stopped_before_effect` event, lease released | `queued` | `JOB_PAUSED`, `JOB_CANCELLED`, `MANIFEST_EXPIRED`, `SPEND_CAP_REACHED`, `TURN_CAP_REACHED` |
| S9 | Live lease | `checkpoint` under the lease | `admission.checkpoint = {stage, evidence, at, lease_token}` | `claimed`, checkpointed | `LEASE_EXPIRED`, `LEASE_SUPERSEDED`, `CHECKPOINT_RACED` |
| S10 | Checkpoint saved | `assertLease` again, immediately before the effect | `lease_lost_before_effect` event | Stop before any effect | `LEASE_EXPIRED`, `LEASE_SUPERSEDED` |
| S11 | Fenced lease | `handoff` → `insertIfAbsent(outbox, "<job>:effect")` | Outbox row: `correlation_id` (packet id), `payload`, `state: pending` | Handed off | Idempotent: an existing row is reused, never duplicated |
| S12 | Outbox row | `deliver` — one send | Outbox `in_flight` → `delivered`; transport writes the `effects` row | Delivered | `DELIVERY_UNKNOWN` → S13; `REPAIR_REQUIRED` → S15 |
| S13 | Unknown result (timeout, dropped ack) | `reconcile` — `transport.readBack(effect_key)` only | `reconciled` event: state, `duplicate_suppressed` | `delivered` (no replay) or `pending` (one replay) | If the replay is also unknown → release + archive (S18) |
| S14 | Delivered effect | `transport.readBack` → must observe it | `effect_not_observed` event | Observed, or stopped | `EFFECT_NOT_OBSERVED` |
| S15 | Observed effect | `attemptRepair` — **only** `reset_rejected_handoff`, ceiling 1 per lane | `last_repair = {kind, inverse, effect_key, fault, at}`, outbox back to `pending`, `repair_attempts: 1` | Retry lane from S6, or archive | `REPAIR_BUDGET_EXHAUSTED`, `NO_REVERSIBLE_REPAIR`, `EFFECT_ALREADY_LANDED`, `LEASE_HELD_BY_ANOTHER_WORKER`, `REPAIR_RACED`, `NO_HANDOFF` |
| S16 | Repair succeeded | Rerun the affected lane's tests (`lane.test`) | `repaired` event: `repair`, `inverse`, `tests: pass\|fail` | Pass → S6 again; fail → S18 | Fail archives as `routine_fault:<reason>;repair_tests_failed` |
| S17 | Observed effect + verifier | `verifyResult` — ready, independent, effect sha matches | `verified` event: `accepted`, `reason`, `identity_state` | Accepted or blocked | `VERIFIER_MISSING`, `VERIFIER_NOT_READY`, `VERIFIER_NOT_INDEPENDENT`, `EFFECT_MISMATCH` |
| S18 | Verified effect | `writeReceipt` → `insertIfAbsent(receipts, rcpt_<sha>)` | Receipt: `acceptance: pass` or `blocked: <reason>`, `effect_key`, `created_at` | Receipt exists (a duplicate is impossible) | Blocked receipt → archive as unresolved |
| S19 | Receipt written | `updateIf(admission, lease_token === token)` → `done` | `status: done`, `receipt_id`, `finished_at` | `done` | `completion_refused` if the lease changed |
| S20 | Unresolved lane | `archive(blocker, unblock_criteria)` — both required | `status: archived_blocked`, `blocker`, `unblock_criteria`, `archived_at` | `archived_blocked` — **never counted as completion** | `BLOCKER_REQUIRED`, `UNBLOCK_CRITERIA_REQUIRED`; reopen: `reopen:<operation>:<reason-slug>#<sha16>` |
| S21 | Loop exhausted, every lane settled | Assess lanes against accepted receipts | Acceptance receipt `acc_<sha256(work_id\|manifest_id)>` **only if every lane is `done` with `acceptance: pass`** | `complete` | Otherwise `incomplete` with `OWNER_GATE_OPEN`, `LANE_ARCHIVED`, `LANE_PENDING` or `NO_LANES`, and no acceptance receipt |
| S22 | Stop condition, any time | Record and release | `cycles.events: stopped` with reason and phase; checkpoints and receipts left readable | Halted | First of: all accepted, `OWNER_STOP`, `MAX_STEPS_REACHED`, `DEADLINE_REACHED`, pause, cancel, expiry, budget, unverifiable effect, action outside scope |

---

## 4. Failure classification

| Class | Signals | Authorised response | Human needed |
|---|---|---|---|
| Authority | `MANIFEST_*`, `OPERATION_NOT_GRANTED`, `ROLE_NOT_GRANTED`, `SPEND_CAP_REACHED`, `TURN_CAP_REACHED` | Stop before any effect; release the lease | No — routine. Re-arm only when a new manifest is legitimately issued |
| Integrity | `PACKET_SEAL_INVALID`, `RAW_INTENT_ALTERED`, `WORK_ORDER_SUBSTITUTED`, `DRAFT_TREATED_AS_PERMISSION`, `PACKET_CHANGED_FOR_KEY` | Refuse admission; write nothing | No |
| Contention | `LEASE_HELD_BY_<owner>`, `CLAIM_RACED`, `LEASE_SUPERSEDED`, `LEASE_EXPIRED`, `CHECKPOINT_RACED` | Leave it; another step is picked | No |
| Ambiguity | `DELIVERY_UNKNOWN`, `RECONCILE_REQUIRED` | Read back before any replay; replay only when the read-back proves nothing landed | No |
| Definitive rejection | `REPAIR_REQUIRED` (transport threw with `definitive: true`) | One `reset_rejected_handoff`, then regression, then retry | No |
| Verification | `EFFECT_MISMATCH`, `EFFECT_NOT_OBSERVED`, `VERIFIER_*` | Archive as unresolved; do not retry the effect | No |
| Owner gate | `awaiting_owner` on `publish`, `spend`, `grant`, `external_send` | Hold that lane only; never claim it; never bypass | **Yes — the only class that does** |
| Writer | `WRITER_CONFLICT` | Refuse to start; a second writer is not authorised | Yes (deliberate) |

**Repair bounds.** One repair per lane, one inverse recorded, and never on a lane
where an effect already landed, where another worker holds a live lease, or where the
outbox row is not `rejected`. A repair that cannot be proven reversible is refused and
the lane is archived instead.

---

## 5. Startup and resume (operator runbook)

1. Confirm the branch and revision (`git rev-parse --abbrev-ref HEAD`, `git rev-parse HEAD`).
2. Run both suites. Do not proceed on any failure (§8).
3. Fix the writer identity. One writer only; a second `assertWriter` call throws.
4. Load the store. If a `cycles` row exists for the work id, the cycle resumes it
   rather than opening a second one.
5. Build controls for this run: `max_steps`, absolute `deadline`, `owner_stop: false`.
6. Admit the lanes. Same keys → same job ids as last time; a changed packet under the
   same key is denied, so a "retry" can never silently become different work.
7. Run the cycle. Lanes whose lease expired while nobody was watching are picked up
   automatically; the new claim increments the token, so the old worker cannot write.
8. Read the result: per-lane `status`, `repair_attempts`, `reopen_condition`, and the
   `acceptance` block. `incomplete` is a valid, honest outcome.
9. Leave it. Checkpoints, receipts and the cycle log stay readable after any stop.

**What resume actually proves** (test 3 of the cycle suite): after a crash the
checkpoint survives, the expired lease is refused (`LEASE_EXPIRED`), the new worker
completes exactly once, and the stale token cannot write afterwards.

---

## 6. Archiving, and why independent work continues

- `archive` requires a blocker **and** unblock criteria. The criteria are derived, so
  the same failure yields the same string on any machine, forever:
  `reopen:<operation>:<reason-slug>#<first 16 hex of sha256(job_id|operation|reason)>`.
- Archiving one lane never touches another. The cycle then picks the next eligible
  lane, which is how an unresolved lane sits archived while an independent lane
  completes.
- An archived lane is **not** a completion and is excluded from acceptance.
- To reopen: satisfy the condition named in `unblock_criteria` (a new manifest, a
  granted owner gate, a fixed transport), then admit the same key again.

---

## 7. Money, expiry, pause, cancel

- `enforce` runs **after** the claim and **before** the effect. Stopping there writes
  no effect at all.
- The manifest is re-checked on every step, so an expired manifest stops the cycle at
  the next lane, not at the end of the work.
- **Honest limit:** the spend cap only bites when the caller declares the step's cost
  (`next_cost_minor`). The default is `0`, so with defaults the cap is checked but
  nothing is consumed. Likewise `turn_cap: 0` denies every step with
  `TURN_CAP_REACHED` — set it deliberately.
- `pause` and `cancel` clear the lease and are the only two states the cycle will not
  touch. `resume` returns a paused lane to `queued`.
- An owner can halt everything with `owner_stop: true`, which is checked before launch
  and before every step.

---

## 8. Independent acceptance and completion

- The verifier is a separate identity: `verifyResult` refuses when
  `verifier_id === builder_id` (`VERIFIER_NOT_INDEPENDENT`) and when `ready` is false.
  Today that identity is an interface with explicit state, **not** a separately
  authenticated principal.
- One receipt per effect, keyed `rcpt_<sha256(job_id|effect_key)>`; a retry or two
  concurrent completions cannot mint a second one.
- A blocked receipt is written too, with `acceptance: blocked: <reason>` — the record
  says what happened, not what was hoped.
- The work ends only when **every** lane is `done` with an accepted receipt; then one
  acceptance receipt is written. Otherwise the result is `incomplete` with the reason
  and no acceptance receipt.
- Promotion is deliberately not implemented: `requestPromotion` returns
  `owner_authorisation_required`.

---

## 9. Rollback and freeze

**Rollback** — nothing is wired in, so rollback is deleting this branch. If it is ever
wired in: stop the caller first (no route imports these modules today), leave receipts
and checkpoints readable, restore the previous revision. Deleting the directory
changes no live behaviour.

**Freeze-ready template manifest** — fill the values, then freeze it as issued; the id
is derived from the content, so any later edit changes the id and is refused as
`MANIFEST_TAMPERED`.

```json
{
  "tenant": "<tenant>",
  "environment": "sandbox",
  "source": "owner_request",
  "operations": ["<operation>"],
  "roles": ["builder"],
  "spend_cap_minor": 0,
  "turn_cap": 1,
  "issued_at": "<ISO-8601>",
  "expires_at": "<ISO-8601, short>",
  "rollback": "restore pinned revision"
}
```

Freeze checklist: `expires_at` is hours, not weeks · `turn_cap` is the real maximum ·
`spend_cap_minor` matches the authorised ceiling · `operations` lists only what this
run needs · `rollback` names a revision that exists · controls set `max_steps` and the
same deadline.

---

## 10. After closing chat

**Stops.** Everything that would pick work up: there is no scheduler, no worker, no
queue consumer, no hosted store. No lane advances, no receipt is written, no repair is
attempted. Nothing runs unattended between turns.

**Does not stop, and is not lost.** The code, the SOP and the tests are on the branch
and reproduce offline with the commands below. The local fixture persists only when a
test writes a file path, and that file lives on the machine that ran it.

**Therefore:** unattended operation is proven as logic, not as a running service. A
24/7 claim requires a live isolated run: a real wake path, a hosted store with a
genuine unique index on `tenant+operation+key`, a worker that can be killed and
restarted, an independent verifier, and an enforced ceiling. None of those exist yet.

---

## 11. Verification — exact commands and recorded results

Run from the repository root. Date recorded: **2026-12-19**, revision
`efccb046a62a94e4cc1cf0adde8231e9a0f06731`.

```
node --import ./test/helpers/register.mjs --test test/universal-backend.test.js
node --import ./test/helpers/register.mjs --test test/universal-backend-cycle.test.js
node --import ./test/helpers/register.mjs --test test/universal-backend.test.js test/universal-backend-cycle.test.js
```

Recorded output, unedited:

| Run | Tests | Pass | Fail | Duration |
|---|---|---|---|---|
| reference loop (00–07) | 16 | 16 | 0 | 226.4 ms |
| governance cycle | 5 | 5 | 0 | 174.1 ms |
| both suites together | 21 | 21 | 0 | 345.1 ms |

Reference loop suite — 16 passing:
00 manifest scoped/versioned, refused on expiry, tamper, scope, spend, turns ·
01 raw intent verbatim, real Transformer seal verified, draft is not permission ·
02 five simultaneous admissions create one job and return one id ·
02 the hosted check-then-create pattern admits twice (atomic insert is what prevents it) ·
02 same key with a changed packet denied ·
03 checkpoint survives a restart, expired writer fenced out ·
03 held lease refused, archived job cannot be claimed ·
04 timeout after a successful effect: one effect, one receipt, duplicate suppressed ·
04 unknown result refuses a second send until reconciled ·
05 stops before the spend cap with no effect written ·
05 expired manifest stops before admission, nothing written ·
05 archiving a blocked job leaves an independent job running ·
06 unready verifier blocks acceptance, promotion refused ·
06 verifier sharing the builder identity refused ·
07 second source writer refused before any write ·
07 loop completes once deterministically, rerun writes no second receipt.

Governance cycle suite — 5 passing:
1. a routine fault heals without a human and the work still ends in one acceptance receipt ·
2. an unresolved lane is archived with a deterministic reopen condition while an independent lane completes ·
3. unattended restart resumes the same job, and the expired lease cannot write ·
4. an owner-only gate holds one lane, cannot be bypassed, and does not stall another ·
5. stop controls are immutable, checked before launch, and bound the cycle between steps.

Durations vary a little per machine; counts and verdicts are what the tests assert.

---

## 12. Change control for this document

Bump the version and the revision line whenever the step table, a reason code, a bound
(lease, repair ceiling, step ceiling) or a test count changes. Never cite a result that
was not produced by the command in §11 on the stated revision.
