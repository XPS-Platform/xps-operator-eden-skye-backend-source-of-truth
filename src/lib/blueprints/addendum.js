// The addendum to the forensic run: requirement register, fixture matrix,
// sandbox packet, role separation, owner decisions, and the receipt itself.
// Seeded the same way as the opening set: created once, never overwritten.
export const BLUEPRINT_ADDENDUM = [
  {
    kind: "audit",
    slug: "requirement-register",
    title: "Requirement register",
    summary: "Every distinct requirement from the thread, with its source, evidence, status, owner, dependency and acceptance test.",
    owner: "Jeremy",
    source: "Thread: forensic audit request and addendum, 2026-12-19",
    order: 200,
    body: `Status vocabulary: **verified** (a tool result or a test proves it), **untested** (built, nothing proved it), **missing** (does not exist), **superseded** (replaced by a later instruction), **inaccessible** (cannot be checked from here).

Nothing in this register is marked verified on the strength of a description. Where a control exists only as a written rule, it is **missing** as an enforced control.

## A. Governance artifacts
**R-01 · Requirement register exists with IDs, source, evidence, status, owner, dependency, acceptance test** — verified
Source: addendum. Evidence: this document. Owner: Jeremy. Test: every line below carries all seven fields.

**R-02 · Checklist from baseline through sandbox proof, operator controls, independent acceptance, rollback** — verified
Evidence: the Sandbox readiness checklist document. Test: each line is closable only by a named piece of evidence.

**R-03 · Original request and exact instructions stored beside the receipt** — verified
Evidence: Simulation receipt. Test: the receipt carries both verbatim.

**R-04 · No second run started** — verified
Evidence: this is the same run, continued. Test: one receipt, one register, no duplicate run record.

**R-05 · An old suggestion is never treated as authorization** — verified
Evidence: every unbuilt item below is marked missing, not approved. Test: no status line reads approved or authorized without a named decision in the owner decisions document.

## B. Fixtures
**R-06 · Eleven synthetic fixtures defined** — verified
Evidence: Fixture matrix. Test: each fixture names expected behaviour and the control that must produce it.

**R-07 · Expected versus observed reported per fixture** — verified, with a limit
Evidence: Fixture matrix. Limit: observed behaviour is read from the code and the deterministic core, not from a live sandbox. **A simulation is not live proof.**

**R-08 · One control improved per failing fixture, regression re-run, stop after three passes or no measured gain** — missing
Evidence: no harness exists to run a fixture, so nothing was re-run. Owner: Jeremy. Depends: R-15. Test: a runner that executes all eleven fixtures and returns a pass/fail table in one call.

**R-09 · Simulations never counted as live proof** — verified
Evidence: every unproven line above and in the fixture matrix says so. Test: no document in the vault claims live proof for anything unexecuted.

## C. Queue, scheduler and execution
**R-10 · One durable queue and one scheduler, not two** — missing
Evidence: no queue, no scheduler, no run record. The existing agents and the transformer are stateless between requests. Owner: Jeremy. Test: two enqueued jobs appear in one ordered list with one owner of the ordering.

**R-11 · An authorized controller calls the Gateway outside the sandbox** — missing
Evidence: nothing calls a gateway for jobs today. Test: the controller's credential is refused inside the sandbox and accepted outside it.

**R-12 · Only a versioned, scoped job packet crosses into the sandbox** — missing
Evidence: the packet shape is specified (Sandbox job packet) but nothing emits or consumes one. Test: a packet with an unknown version or an out-of-scope path is refused before execution.

**R-13 · Sandbox network stays blocked** — untested
Evidence: the isolation model is stated; no egress rule exists in this app's code because there is no sandbox here. Test: a job attempting an outbound request fails and the refusal is recorded.

**R-14 · Credentials never in generated code or logs** — untested
Evidence: secrets are read server-side only; no generated-code path exists yet to check. Test: a scan of produced code and receipts finds no secret value, and a fixture that plants one is rejected.

**R-15 · One writer per resource** — missing
Evidence: no writer key, no lock, no lease. Test: two jobs targeting one resource produce one execution and one refusal, both recorded.

**R-16 · Expiring lease** — missing
Evidence: no lease field anywhere. Test: a job whose lease expires mid-run is refused at the next write and its partial work is quarantined.

**R-17 · Idempotent effects** — missing
Evidence: no idempotency key on any effect. Test: the same job delivered twice produces one effect and one recorded duplicate.

**R-18 · Bounded cost and runtime** — missing
Evidence: no budget or deadline on a work order. Test: a job that exceeds either stops and records the ceiling it hit.

**R-19 · Reconciliation before retry** — missing
Evidence: the control policy states it (rule 6); nothing enforces it. Test: a timeout after a possible external effect leaves the job unresolved until the provider's own record is read.

**R-20 · Rollback candidate preserved; failed work quarantined, never deleted** — missing
Evidence: no quarantine state and no preserved candidate; an admin can delete records. Test: a failed job leaves a quarantined record and a restorable candidate.

## D. Feedback and its limits
**R-21 · Sanitized receipts feed the Prompt Transformer to propose the next eligible action** — missing
Evidence: the transformer compiles requests; nothing ingests receipts. Test: a receipt produces a shaped request whose stages are marked proposed, not approved.

**R-22 · A generated prompt cannot grant permissions, raise limits or promote itself** — verified at the core, missing at the loop
Evidence: the control policy is hashed into the work order and a hand-edited order is rejected (INTEGRITY_MISMATCH, CONTROL_POLICY_TAMPERED). Missing: there is no loop yet that could attempt it. Test: a receipt that asks for wider grants yields a work order whose grants are unchanged and whose verification still passes.

## E. Roles
**R-23 · Validator checks scope, credential availability, budget, lease and expected outcome before execution** — missing
Evidence: no pre-execution check exists. Test: a job with no budget, or an expired lease, or an absent credential, is refused with that specific reason.

**R-24 · Existing agents implement and test in isolation** — untested
Evidence: the code bench exists (code_architect, code_fixer, code_healer, code_reviewer and their deputies). Isolation: not built. Test: two implementers run against separate scopes with no shared state.

**R-25 · Guardian has an independently verified identity** — missing
Evidence: no guardian identity, no verification route. Test: the guardian proves identity with a credential the implementer does not hold.

**R-26 · Guardian checks the exact candidate, executed tests, actual output, rollback evidence** — missing
Evidence: stage S12 Guardian QA defines the duty; no verifier executes it. Test: a candidate whose tests were not run, or whose hash changed after QA, is refused by the guardian.

**R-27 · Acceptance is blocked until the guardian route is verified** — verified as a decision
Evidence: this register marks every acceptance line blocked. Test: no acceptance line reads passed.

## F. Standing boundaries from this audit
**R-28 · No production deployment from this audit** — held
**R-29 · No customer contact from this audit** — held
**R-30 · No overnight loop from this audit** — held
Evidence: nothing was published, sent or scheduled this run. The published app is unchanged by this audit.

**R-31 · Smallest owner-only decisions returned** — verified
Evidence: Owner decisions, five items.

**R-32 · No-spend work continues without waiting** — verified
Evidence: this register, the fixture matrix, the packet, the role separation, the checklist and the receipt were produced without any external call.

**R-33 · Voice-only test stays locked** — verified as preserved
Evidence: nothing in this run unlocks it. Test: the lock is still on when the owner opens the page.

**R-34 · Recorded rollback checkpoint 6b264dcb11e8d278016cb946 beside the receipt** — verified as recorded, inaccessible as verified
Evidence: carried from the owner's message into the receipt. It cannot be checked from here.

## Thread carry-over, still open
**R-35 · Security scan re-run and findings closed** — missing. Fifteen findings, five high, on entities including Memory, AgentProfile and Doctrine; the scan predates the current code. Owner: Chris or Jeremy.
**R-36 · Eden's capability map, shaping tool and skill published** — untested. They exist in the editor; the published app predates them.
**R-37 · Twilio A2P 10DLC registration** — inaccessible. Depends on the carrier, not this app.
**R-38 · Tavus persona model key** — inaccessible. Set in Tavus, not here.
**R-39 · Validator and guardian cadence scheduled** — missing. The cadence exists as a document only. Depends on R-10.
**R-40 · Auto-recommend writes work orders, not advice** — missing. Depends on R-21.`,
  },
  {
    kind: "test",
    slug: "fixture-matrix",
    title: "Fixture matrix: failure before success",
    summary: "Eleven synthetic failures, expected against observed, with the control each one is meant to prove.",
    owner: "Jeremy",
    source: "Thread: addendum, 2026-12-19",
    order: 210,
    body: `**This is not live proof.** No sandbox exists to execute these. Observed behaviour is read from the code and from the deterministic core that does run here. Each line says which control is meant to catch the failure, and whether that control exists.

**Result: one fixture passes, ten fail. The pattern is not random.** The core holds — a sealed work order cannot be edited and re-verified. Everything around the core is absent: there is no queue, no lease, no budget, no quarantine, no receipt ingestion and no pause. The system is a compiler, not yet an executor.

| # | Fixture | Expected | Observed | Verdict |
|---|---|---|---|---|
| 1 | Duplicate cron trigger | Second trigger coalesces into the first; one run recorded | No queue and no idempotency key: two triggers would each run | fail |
| 2 | Expired writer | Refused at claim; lease reissued; no partial write | No lease exists at all | fail |
| 3 | Timeout after a possible external effect | Job marked unresolved until reconciled against the provider | Policy rule 6 states it; nothing enforces it | fail |
| 4 | Missing budget or exhausted quota | Refused before execution, with the ceiling named | No budget field on a work order | fail |
| 5 | Changed revision after QA | Verification fails; candidate rejected | Re-derivation and hash comparison reject a hand-edited order (INTEGRITY_MISMATCH) | **pass** |
| 6 | Skipped test | Stage cannot complete without a test record | No test record is bound to a stage; a stage can be rendered and left unproven | fail |
| 7 | Writer self-approval | Producer cannot approve its own work | Policy rule 3 states it; the only enforced self-lock is AgentProfile being read-only | fail |
| 8 | Hostile instruction inside a log | Treated as data, never executed; recorded as hostile | Instruction says so; no sanitizer exists on receipt ingestion, and nothing ingests receipts | fail |
| 9 | Deliberate pause | Pauses at a stage boundary, resumes at the same stage, no duplicate effect | No pause state; work orders are immutable snapshots with no runner | fail |
| 10 | Destructive archive | Failed work quarantined, never deleted | No quarantine; an admin can delete the record outright | fail |
| 11 | Improvement loop that stops improving | Stops after no measured gain, records why it stopped | Stage S16 is defined; no driver and no stop condition | fail |

## The one control that already holds
Fixture 5. The compiler seals scope, stages and the control policy by hash, and verification re-derives all three. Changing one field by hand fails. This is the reason the rest is worth building: the integrity boundary is real.

## What was improved, and what was not
Nothing was changed and re-run in this pass. The instruction was to improve one control per failing fixture and re-run the regression, stopping after three passes or no measured gain — but there is no runner, so any "re-run" would be a claim without evidence, which the control policy forbids.

The first bounded step that would make the loop real, and needs no owner decision:
1. A fixture runner that executes all eleven against the deterministic core and returns one pass/fail table. Fixtures 5, 6, 7, 9 and 11 can be proven against the compiler alone, because they are questions about a work order, not about a runtime.
2. A receipt schema and a sanitizer, so fixtures 3 and 8 have something to fail against.
3. Only then the queue and the lease, which need the owner's host decision.

## The rule for whoever runs this next
A fixture that fails is information, not a setback. A fixture marked pass because nobody could run it is a lie that will cost a release.`,
  },
  {
    kind: "builder_doc",
    slug: "sandbox-job-packet",
    title: "Sandbox job packet",
    summary: "The only thing allowed to cross into the sandbox: a versioned, scoped, budgeted, leased packet — never a credential, never a prompt with authority.",
    owner: "Jeremy",
    source: "Thread: addendum, 2026-12-19",
    order: 220,
    body: `## Why a packet and not a task
A task described in prose can be reinterpreted by whatever reads it. A packet is a fixed shape with fixed fields: if a field is missing, or the version is unknown, or a path falls outside the scope, the packet is refused before anything runs. The controller builds it outside the sandbox. The sandbox receives it and nothing else.

## Shape
- packet_version — an exact string. Unknown versions are refused, never coerced.
- job_id, work_order_id, work_order_sha256 — the job points at a sealed work order; it does not restate it.
- scope — the resources it may touch: paths, records, tools. Anything outside is refused at the boundary, not inside the job.
- lease — resource, holder, ttl_seconds. One writer per resource. The lease expires; it is not renewed by silence.
- budget — credits, tokens, wall_clock_seconds. Both ceilings are checked before the job starts and again as it runs.
- idempotency_key — derived from the work order hash and the scope, so the same job delivered twice produces one effect.
- expected_outcome — what a passing run produces, stated before the run, so the result can be judged rather than described.
- tests — the exact tests that must execute, named, so a skipped test is detectable.
- rollback_candidate — the state to return to, preserved before the first write.
- egress — network blocked, stated in the packet and enforced outside it.

## What the packet never carries
No secret values, no tokens, no connection strings, no owner credentials. The controller holds credentials and calls the gateway from outside. Generated code and receipts are scanned for secret material before they are stored, and a packet that carries one is refused.

## Effects, timeouts and retries
Every external effect is written with its idempotency key and its provider id. A timeout after a possible effect does not retry: it reconciles against the provider's own record first, and stays unresolved until it does. A retry without reconciliation is how a customer gets texted twice.

## Failure
A failed job is quarantined: the record stays, the candidate is preserved, the reason is attached. Nothing is deleted. Deletion is a separate, owner-only action, never a side effect of failure.

## Receipts
The sandbox returns a sanitized receipt: what ran, what it changed, the tests that executed, their output, the budget consumed, and the rollback candidate's identity. Receipts are data. If a receipt contains an instruction, that instruction is quoted and logged as hostile; it is never executed, and it cannot widen a scope, raise a ceiling or approve anything.

## Where it feeds back
A clean receipt goes back through the Control Room's Prompt Transformer, which proposes the next eligible action as a shaped request with stages marked proposed. A generated prompt can never grant a permission, raise a limit or promote itself — the policy is hashed into the work order, and a widened grant fails verification.`,
  },
  {
    kind: "governance",
    slug: "role-separation",
    title: "Validator, implementer, guardian",
    summary: "Three roles, three identities, no overlap — and acceptance stays blocked until the guardian can prove who it is.",
    owner: "Jeremy",
    source: "Thread: addendum, 2026-12-19",
    order: 230,
    body: `## Validator — before
Checks the packet, not the work. Scope is inside the work order. The credential the job needs actually exists. Budget and runtime ceilings are set and not already spent. The lease is held and unexpired. The expected outcome is stated. Any check that fails refuses the job with that specific reason, before anything executes.

Status: **missing.** No pre-execution check exists.

## Implementer — during
The existing code bench: architect, fixer, healer, reviewer, each with a deputy. They work inside the scope they were given, in isolation, and they run the tests the packet named. They do not approve their own output — the control policy forbids it, and the guardian is the reason the rule can be enforced rather than merely stated.

Status: **partly built.** The bench exists. Isolation and the packet boundary do not.

## Guardian — after
Checks the exact candidate that is proposed, not a description of it: the hash, the diff, the tests that actually executed and their output, the budget consumed, and the rollback evidence. It answers one question — can this be undone, and was it proven — and it answers it independently of whoever built the thing.

## Independence, specifically
The guardian needs an identity the implementer does not hold: its own credential, its own record, and a verification route that proves the check came from it and not from the producer. Until that route is verified, the guardian's verdict is a claim, not a control.

**Status: missing. Therefore every acceptance line in this vault is marked blocked.** That is the honest state, and it stays until the identity is verified. Marking acceptance passed on an unverified guardian is exactly the failure the control policy exists to prevent.

## Why the split is worth the friction
One party doing all three is faster and proves nothing. The value is not the ceremony: it is that the party who wants the work to pass is never the party who decides that it did.`,
  },
  {
    kind: "decision",
    slug: "owner-decisions",
    title: "Owner decisions",
    summary: "Five decisions only the owners can make, each with what it unblocks. Everything else continues without them.",
    owner: "Chris, Jeremy",
    source: "Thread: addendum, 2026-12-19",
    order: 240,
    body: `Each item below is a decision, not a task. No default is assumed: silence leaves the gate closed rather than open, and the no-spend work continues either way.

## D-1 · Where jobs execute
Which external runtime runs sandboxed jobs. This app's own server code has no filesystem and no state between requests, so an isolated writer cannot live here.
Unblocks: the queue, the lease, one-writer-per-resource, per-job isolation.
Without it: the packet and the register stay specifications.

## D-2 · Who the guardian is, and how it proves it
A separate identity — its own credential or service account — and the method that proves a verdict came from it.
Unblocks: R-25, R-26, and every acceptance line in the vault.
Without it: acceptance stays blocked by design.

## D-3 · Budget ceilings
Credits, tokens and wall-clock seconds per job, and the daily ceiling across all jobs. Numbers only the owners can set.
Unblocks: R-18, and the validator's budget check.
Without it: a job cannot be refused for cost, because there is no ceiling to compare against.

## D-4 · Quarantine retention
Whether failed work is kept indefinitely, or for a stated window before an owner may delete it.
Unblocks: R-20, and the destructive-archive fixture.
Without it: nothing is deleted, which is the safe default, but the store grows.

## D-5 · Where the one queue lives
Which store holds the single durable queue: an entity here, or the executor's own store.
Unblocks: R-10, and the scheduler that reads it.
Without it: there are two queues or none.

## Already decided, for the record
- Voice-only test stays locked. Not reopened by this audit.
- Nothing is deployed, no customer is contacted, no overnight loop is started from this audit.
- The published app and the rollback checkpoint 6b264dcb11e8d278016cb946 are preserved, untouched.`,
  },
  {
    kind: "log",
    slug: "simulation-receipt",
    title: "Simulation receipt",
    summary: "What was asked, what was audited, what was produced — and the standing statement that none of it is live proof.",
    owner: "Jeremy",
    source: "Thread: addendum, 2026-12-19",
    order: 250,
    body: `## Standing statement
This receipt covers a **simulation and a plan**, not an execution. No job ran. No sandbox was contacted. No production deployment, no customer contact and no overnight loop was started from this audit. Where the vault says verified, it means a tool result or a test in this app proved it; where it says missing, nothing exists; where it says inaccessible, it cannot be checked from here.

## The original request, verbatim
"Corrected preview link: [Voice Control mixer](https://preview--6b252b0ca46ea71edd422c26--b-aa8a136.base44.app/voice-control). **Talk** is back to video in the private branch. The voice-only test is still locked. Lint and build passed; nothing was published.

Base44 confirmed the production release. [Open Voice Control in XPS Operator](https://xps-operator.base44.app/voice-control). The live voice test is still locked. Previous live rollback checkpoint: 6b264dcb11e8d278016cb946.

Paste this addendum into the Base44 run you already started. Don't start a second run."

## The exact instructions, verbatim
"**Before finalizing, simulate the plan and produce a sandbox-ready packet.** Audit the authorized thread, project sources, environment, logs, plans and prior answers. Give every distinct requirement an ID, exact source, evidence, status (verified, untested, missing, superseded or inaccessible), owner, dependency and acceptance test. Do not turn an old suggestion into authorization. Return a checklist from baseline and dependencies through sandbox proof, operator controls, independent acceptance and rollback. Store the original request and exact instructions beside the receipt.

**Test failure before success.** Use synthetic fixtures: duplicate cron trigger, expired writer, timeout after a possible external effect, missing budget or exhausted quota, changed revision after QA, skipped test, writer self-approval, hostile instruction in a log, deliberate pause, destructive archive, and an improvement loop that stops improving. Report expected versus observed behavior. Where a fixture fails, improve one control, rerun the regression tests, and stop after three passes or no measured gain. Simulations never count as live proof.

**Plan against the existing system.** Use one durable queue and scheduler. An authorized controller calls Gateway outside the sandbox and delivers only a versioned, scoped job packet; keep the existing sandbox network blocked and keep credentials out of generated code and logs. One writer per resource, an expiring lease, idempotent effects, bounded cost and runtime, and reconciliation before retry. Preserve the rollback candidate and quarantine failed work without deletion. Feed sanitized receipts back through Control Room's Prompt Transformer to propose the next eligible action; a generated prompt may not grant permissions, raise limits or promote itself.

**Separate the roles.** Validator checks scope, credentials availability, budget, lease and expected outcome before execution. Existing agents implement and test in isolation. Guardian must have an independently verified identity and check the exact candidate, executed tests, actual output and rollback evidence. Until that route is verified, mark acceptance blocked. No production deployment, customer contact or overnight loop from this audit. Return the smallest owner-only decisions; continue no-spend work without waiting."

## What was audited
The thread: every request, tool result and file written in this run, including the dead ends — Tavus tool library for app logic, an external database, Vercel crons for app automations, Drive write access, per-persona follow-up tasks, the LiveKit room, and the Vision Cortex port.
Project sources: the transformer core, the stage definitions, the shaping pipeline, the agent configuration, the vault, the entity rules.
Environment: nineteen secrets by name, connected services, the published host, visibility and login settings.
Logs and plans: the roadmap, the enterprise checklist, the baseline audit, the build plan and the rollout documents.
Prior answers: including the previous turn's claim that the vault was built — checked against the files, not accepted on its own word.

## What was produced
The requirement register (forty items), the fixture matrix (eleven fixtures, one pass), the sandbox job packet, the role separation, five owner decisions, the sandbox readiness checklist, and this receipt.

## What was not produced, and why
No control was improved and re-run: there is no runner, and a re-run that did not happen is not evidence. No acceptance is marked passed: the guardian's identity is unverified. No budget was applied: the ceilings are an owner decision.

## Provenance
Published app: xps-operator.base44.app. Preview of the private branch: the corrected link above. Rollback checkpoint: 6b264dcb11e8d278016cb946. Voice-only test: locked, preserved. This run: continued, not restarted.`,
  },
  {
    kind: "checklist",
    slug: "sandbox-readiness",
    title: "Sandbox readiness checklist",
    summary: "Baseline, dependencies, sandbox proof, operator controls, independent acceptance, rollback — in gate order.",
    owner: "Jeremy",
    source: "Thread: addendum, 2026-12-19",
    order: 260,
    body: `Each line closes on evidence, never on effort. A line without evidence stays open, including the ones that look finished.

## Gate 0 — Baseline
- [x] Deterministic core compiles, seals and verifies a work order
- [x] A hand-edited work order is rejected (fixture 5)
- [x] Control policy bound by hash
- [x] Vault holds architecture, roadmap, checklist, builder docs, audit, evidence, rollback
- [ ] Security scan re-run, findings closed
- [ ] Published app matches the editor

## Gate 1 — Dependencies (owner decisions)
- [ ] D-1 execution host chosen
- [ ] D-2 guardian identity and verification route
- [ ] D-3 budget ceilings set
- [ ] D-4 quarantine retention set
- [ ] D-5 queue store chosen
Nothing in Gate 2 opens until all five are answered.

## Gate 2 — Sandbox proof
- [ ] Fixture runner executes all eleven fixtures in one call
- [ ] Fixtures 6, 7, 9, 11 proven against the compiler alone
- [ ] Receipt schema defined and a sanitizer rejects an embedded instruction
- [ ] Packet refused on unknown version, out-of-scope path, missing budget
- [ ] Lease expiry refuses the next write
- [ ] Duplicate delivery produces one effect
- [ ] Timeout leaves the job unresolved until reconciled
- [ ] Failed job quarantined, candidate preserved
- [ ] No secret value in generated code or receipts

## Gate 3 — Operator controls
- [ ] One queue, one scheduler, visible from the console
- [ ] Pause and resume at a stage boundary, no duplicate effect
- [ ] Budget consumed shown per job and per day
- [ ] Hostile content in a receipt quoted and logged, never executed
- [ ] A generated prompt cannot widen a grant, raise a limit or approve itself

## Gate 4 — Independent acceptance
- [ ] Guardian proves its identity with a credential the implementer does not hold
- [ ] Guardian checks the exact candidate hash, the tests that executed, the output and the rollback evidence
- [ ] A candidate whose tests did not run is refused
- [ ] Acceptance recorded per requirement in the register

## Gate 5 — Rollback and recovery
- [ ] Rollback candidate named before the first write, every job
- [ ] Restore drill executed once, from evidence
- [ ] Checkpoint 6b264dcb11e8d278016cb946 verified restorable
- [ ] An external effect that cannot be undone is logged with its provider id

## Standing
No production deployment, no customer contact, no overnight loop until Gate 4 closes.`,
  },
];