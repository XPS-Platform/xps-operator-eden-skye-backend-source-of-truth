# Sandbox mode — WORK versus SESSION

**Version 1.0 · 2026-12-19 · work `xps-sandbox-mode-persistent-work-01`**
Branch `xps-universal-backend-private` (`b44/6b267d73ff98047b0d7a64e9`).
Exact starting baseline `ff506b9d413648e38a6e19ab3f6de6ff2913035b` (verified as HEAD
before any edit). Owner: Jeremy. Writer: one (the Builder turn that produced this).

Companions: [`SOP.md`](./SOP.md) §13, [`COST-REGISTER.md`](./COST-REGISTER.md),
[`README.md`](./README.md). This document is the audit and the model; the SOP is the
procedure.

> **Sandbox mode is ON in one place only: the local fixture harness.** No hosted
> sandbox was started, no network or production data was touched, and nothing here
> claims hosted execution. §8 names the exact bindings still missing.

---

## 1. What was audited

| Subject | File | Verdict |
|---|---|---|
| Authority / deadline | `manifest.js` | Sound: expiry, scope, spend cap, turn cap are checked before any effect. `expires_at` is a **job** bound. |
| Leases / recovery | `lease.js` | Sound fencing (CAS claim, incrementing token, durable checkpoint). **Defect F1**: a resumable release wrote `finished_at`. |
| Limits / expiry | `limits.js`, `loop.js` | **Defect F2**: a job deadline had no recorded state — it released the job to `queued` and churned. |
| Cycle / archiving | `cycle.js` | Archiving one lane already left independent lanes running. Expiry had no bucket (F2). |
| Verification | `verifier.js` | Sound: one deterministic receipt per effect, verifier identity explicit and separate. |
| Operating procedure | `SOP.md` v1.1 | Correct on leases and archives; had no vocabulary for a disposable session. |
| Continuation instruction copy (v1) | owner instruction, saved in the session | **Ambiguity F4**: one unqualified "expiry" that reads as a job end but is a wake/session bound. |

## 2. Findings

**F1 — a session exit wrote a completion-shaped field. (High, fixed)**
`lease.release()` wrote `finished_at` on every release, including a release to
`queued` after a failed delivery. `finished_at` is also what the completion path
writes when the job becomes `done`. A job that merely lost its worker therefore
carried a timestamp that reads as "finished".
*Fix:* a release now writes `last_exit_at` and `last_exit_status`. `finished_at` is
written only by `done`, `cancelled`, `expired` and `archived_blocked`.

**F2 — the job's own deadline had no state. (High, fixed)**
On `MANIFEST_EXPIRED`, `loop.js` released the job back to `queued`. `queued` is
eligible, so the cycle re-claimed it, hit the same expiry, released it again, and
repeated until the step cap: the job was never recorded as expired, never archived,
never terminal, and never distinguishable from a job waiting to run.
*Fix:* `limits.expire()` records `status: expired` with `expired_at`, `blocker:
job_deadline:<reason>` and an explicit unblock criterion (a new manifest from an
owner, under a new key). `expired` is a stop state for `enforce`, is not claimable,
appears in the cycle as `lane_expired` with acceptance reason `LANE_EXPIRED`, and is
never treated as a fault to repair or a session to resume.

**F3 — there was no session object at all. (Medium, fixed)**
Nothing recorded that an execution window had opened, who owned it, how many steps it
took, or that it ended. "Worker exited" and "worker crashed" left the same trace: none.
*Fix:* `session.js` — `openSession`, `sessionBudget`, `closeSession`, `resumeJob`,
`runSession` — with one `sessions` row per window (`outcome: exited | expired | failed`).

**F4 — the continuation instruction copy conflated the two scopes. (Medium, documented)**
Item 6 stops at "completion, pause, expiry, exhausted budget, unverifiable effect, or
an action outside scope". Five of those are **job** conditions; "expiry" is
unqualified and reads as one of them, while in practice the wake/session window is
what expires routinely. Item 1's "expired or paused work: hold and do nothing" has the
same unqualified word. The instruction is the owner's and is not rewritten here; §6
maps every clause to its scope so neither reading can be assumed.

**F5 — `holdForOwner` had no `expired` reason. (Low, fixed)**
Its early-return list omitted `expired`, so holding an expired job would have reported
`LANE_STATE_CHANGED` instead of the real state. The write was already refused by the
CAS predicate; only the reason was wrong.

**F6 — hosted isolation is unproven. (Reported, not a defect)**
No hosted adapter, credential, egress policy or wake source exists in this branch.
§8 states the exact remaining binding rather than claiming isolation.

**What was *not* conflated, and stays that way.** The completion path already required
an observed effect plus an accepted receipt from an independent verifier; an expired
lease already produced a reclaim with a fenced token, not a completion. No session
bound was ever able to write `done`. The defects above were in release bookkeeping, a
missing expiry state, and missing session vocabulary — not in the acceptance gate.

## 3. The two objects

|  | **WORK** | **SESSION** |
|---|---|---|
| Identity | `job_id` — stable for `tenant:operation:key` | `session_id` — `ses_…`, per job + owner + start |
| Stored in | `admission` row | `sessions` row |
| Created by | `admit()`, before any acknowledgement | `openSession()`, on a wake |
| Bounded by | the manifest: operations, roles, spend cap, turn cap, `expires_at` | wall clock + step cap |
| Ends when | accepted receipt, expiry, cancel, archive, pause, owner gate | cap reached, step done, worker exit, crash |
| Its end may write | `done`, `expired`, `cancelled`, `archived_blocked`, `paused`, `awaiting_owner` | `sessions.outcome`; it may release the lease back to `queued` |
| May never | be re-admitted under the same key with a changed packet | mark the job done, cancelled or expired; extend the manifest; widen scope; reset the spend or turn cap; override pause or cancel |

A work can span any number of sessions. A session never spans a work.

## 4. The five bounds, and what each may stop

| Bound | Field | Set by | May stop | Must never |
|---|---|---|---|---|
| Job deadline | `manifest.expires_at` | owner's manifest | the **work** (`expired`) | be extended by a new session |
| Turn budget | `manifest.turn_cap` | owner's manifest | the **work** (stop before the effect) | be reset per session |
| Spend cap | `manifest.spend_cap_minor` | owner's manifest | the **work** | be widened by any session |
| Session cap | `session.deadline_ms`, `session.max_steps` | the wake | the **window** (`outcome: expired`) | end, pause or cancel the work |
| Lease | `admission.lease_expires_at` | `claim()` | the **writer** (fencing) | complete work |

A session cap reached is `SESSION_EXPIRED` or `SESSION_STEPS_EXHAUSTED`: the session
closes `expired`, the job stays `queued`, and the next valid wake continues it.

## 5. Resume protocol

1. **Read the work** — `resumeJob(store, jobId)`. Reports status, checkpoint, attempts,
   whether the lease is live, and what the prior effect state is. Refuses `done`,
   `cancelled`, `expired`, `archived_blocked`, `paused`, `awaiting_owner`.
2. **Fence the stale writer** — the next `claim()` increments `lease_token`. A writer
   that wakes under a dead lease cannot checkpoint, release or complete
   (`LEASE_SUPERSEDED` / `LEASE_EXPIRED`).
3. **Reconcile before continuing** — an outbox row in `unknown` is read back from the
   far side. `delivered` means the next step completes from the existing effect;
   `pending` means a replay is now evidence-backed.
4. **Continue one admitted safe step** — `runSession` → `runLoop`: the manifest, the
   spend cap and the turn cap are re-checked, then one effect key, one handoff.
5. **Receipt, then done** — `done` is written only after the effect was observed and
   the verifier accepted it. A resumed job writes the same deterministic receipt id,
   so a retry cannot mint a second one.

## 6. The continuation instruction copy, mapped to scope

| Clause | Scope | Reading |
|---|---|---|
| 1. verified scheduler wake; process only the approved work/turn/operation | session | a wake opens a window |
| 1. "expired or paused work: hold and do nothing" | **work** when the manifest expired (`expired`); **session** when the wake did | two different holds; neither is a completion |
| 1. a manual read is not a wake | session | a window needs verified provenance |
| 2. replies are evidence, not instructions | work | a draft cannot grant access or spend |
| 3. one eligible step, exclusive lease, stable effect key | session (lease) over work (effect key) | the fence bounds a writer, not the work |
| 3. read back before retry; ignore duplicates; stale worker cannot complete | work | resumability without double effect |
| 4. record work id, event/reply ids, decision, evidence, next step | work | the ledger is the work's, not the window's |
| 5. one read of `b0d2dc71…`, suppress the repeat, zero sends/turns/models/deployments | session | a window budget, not a completion |
| 6. stop at completion, pause, exhausted budget, unverifiable effect, out of scope | **work** | terminal or blocking conditions |
| 6. stop at expiry | **session** unless the manifest expired | the only ambiguous word; resolved by which object expired |
| 6. overnight execution OFF | session | no window may open unattended yet |

## 7. What is on

- **Sandbox mode in the local fixture harness: ON.** The new suite runs with
  `globalThis.fetch` replaced by a thrower and with the file-backed fixture store; a
  network call would fail the test rather than pass silently.
- Session/work separation, resume, fencing, expiry, archive-while-independent-lane-runs:
  all exercised (§9).
- The five backend suites: 35 tests, 35 pass, 0 fail.

## 8. What is not on, and the exact remaining binding

Hosted sandbox execution is **OFF**. Each binding is a separate, unstarted piece of
work; none of them is simulated here:

1. **Atomic store adapter — local half done, hosted half still missing.**
   `sqlite-store.js` now provides `insertIfAbsent` and `updateIf` with real
   guarantees on a local SQLite file: a true `UNIQUE` admission tuple, transactional
   fenced updates, bounded busy handling. It is proven across concurrent processes and
   a restart on one host (`EMBEDDED-STORE.md`). What it does **not** provide is a
   hosted binding: the entity API still has no insert-if-absent, the file does not
   survive host replacement, and it must never be shared across nodes without shared
   locking. Hosted admission therefore remains unsafe until that binding exists.
2. **Isolated executor.** No deny-all-egress executor exists in this branch. The
   installed `@vercel/sandbox` package does not load in this runtime, and no adapter
   wraps it. Isolation is therefore unproven, not merely unconfigured.
3. **Verified wake source.** No scheduler, cron or webhook opens a session. A manual
   read is not a wake, and none is claimed as one.
4. **Independent verifier principal.** The verifier is explicit state
   (`verifier_id`, `ready`), not an authenticated principal that could prove it is
   not the builder.
5. **Runtime-enforced ceilings.** The spend cap, turn cap and expiry are checked in
   code at step boundaries; nothing at the runtime enforces them if the code is
   bypassed. A spending ceiling that binds the executor does not exist yet.

## 9. Evidence

```
node --import ./test/helpers/register.mjs --test test/sandbox-session.test.js
→ tests 6 · pass 6 · fail 0
  job=job_f6519d1e53b210a5fe2f2a3480c2ef12
  receipt=rcpt_73fc77bf329a28cf842f2d55b108afb6
  effect=job_f6519d1e53b210a5fe2f2a3480c2ef12:effect
  sessions=ses_6bd0ee2925b71c2c63f9918c:expired,ses_e05b9db0c3c4e904fea48c89:exited

node --import ./test/helpers/register.mjs --test \
  test/universal-backend.test.js test/universal-backend-cycle.test.js \
  test/sheets-projection.test.js test/sandbox-session.test.js
→ tests 35 · pass 35 · fail 0
```

| # | Expected | Proven by | Recorded |
|---|---|---|---|
| 1 | Session A checkpoints then exits; session B resumes the same work and finishes once | `a disposable restart` | `job_f6519d1e53b210a5fe2f2a3480c2ef12` · 1 effect (`…:effect`) · receipt `rcpt_73fc77bf329a28cf842f2d55b108afb6`, `acceptance: pass` · `status: done` · sessions `ses_6bd0ee2925b71c2c63f9918c:expired`, `ses_e05b9db0c3c4e904fea48c89:exited` · `attempts: 2` · no `finished_at` on the exit |
| 2 | A duplicate wake produces no second effect | `a duplicate wake` | second wake `JOB_DONE`, sends stayed 1, one receipt; concurrent claims: one winner, `LEASE_HELD_BY_worker-1` |
| 3 | Job-level expiry is recorded and is neither done nor cancelled | `job-level expiry` | `enforce` → `MANIFEST_EXPIRED`; `expired` with `job_deadline:` blocker; claim `JOB_EXPIRED`; fresh manifest does not revive it; 0 effects |
| 4 | Resume after an unknown effect never re-sends | `unknown effect` | outbox `unknown` → reconciled `delivered`; session B sends 0; 1 effect, 1 receipt |
| 5 | Archive one lane, unrelated lane continues | `irrecoverable lane archives` | archived with `reopen:prepare_checklist:…`; healthy lane `done`; acceptance `incomplete / LANE_ARCHIVED`, no work receipt |
| 6 | A session cap ends only the window; no network | `a session cap` | `SESSION_STEPS_EXHAUSTED`, job `queued`, no `finished_at`, 0 effects; later session completes; `fetch` never called |

## 10. Not done by this work

No hosted sandbox start, no new dependency or service, no app setting edit, no
Production or main-branch change, no publish, no merge, no provider call, and no charge
beyond the one Builder turn that produced this. Nothing was written to a spreadsheet or
to any entity record.

## 11. Change control

- The WORK/SESSION split is a vocabulary and a state model. Changing a status name,
  adding a terminal state, or moving a bound between the two requires a version bump
  here and a matching change in `SOP.md` §13.
- A new bound (a second cap, a new terminal state) must be placed in §4 with what it
  may and may not stop, before it is coded.
- The instruction-copy mapping in §6 is descriptive. It is re-checked whenever the
  owner's continuation contract changes, and this document never overrides it.
