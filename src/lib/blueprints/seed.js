// The vault's opening set: the documents a builder would need to build this
// system end to end, plus the audit, evidence and rollback records around it.
// Written as records, not as prose in a page, so they can be revised and versioned.
export const BLUEPRINT_SEED = [
  {
    kind: "architecture",
    slug: "system-map",
    title: "System map",
    summary: "Every moving part, in one page: the console, Eden, the transformer, the channels and the data.",
    owner: "Jeremy",
    order: 10,
    body: `## What this system is
One operator console for Xtreme Polishing Systems, with an agent — Eden Skye — who reads and writes the company's records, answers the business phone line, and shapes every request into a deterministic work order before acting.

## The parts
**The console** — TanStack Start routes under \`/_authed\`. Every screen is its own route: control room, talk, chat, live voice, briefing, plan, think tank, prompt OS, blueprints, training, benchmark, operations, duties, roles, audit, people, rollout, templates, playbooks, owners, tenants, bible, agent, activity, connect.

**Eden** — one in-app agent (\`base44/agents/eden_skye.jsonc\`) with read/write on the company entities and three action tools: \`send_text\`, \`place_call\`, \`shape_request\`. Her persona lives in \`src/lib/eden-persona.js\` and is shared by the live page, the phone line and training.

**The transformer** — \`src/lib/transformer/\`. Interpretation (\`interpret.js\`) turns raw words into an intake; the compiler (\`core.js\`) seals that intake into a work order with seventeen stages; \`stages.js\` holds the stage definitions. Nothing in it executes, approves or invents.

**The channels** — the in-app chat, the live Tavus page (voice and face together), and the Twilio business number for inbound calls, outbound calls and texts.

**The data** — Base44 entities. The transformer writes \`ShapedRequest\`; the vault writes \`BlueprintDoc\`; the agent's work is logged to \`AgentAction\`.

## The one rule that holds it together
A model interprets. The compiler decides. A tool result is the only proof. No screen, no agent and no prompt can mark work executed, approved or released without evidence recorded against it.`,
  },
  {
    kind: "architecture",
    slug: "data-and-access",
    title: "Data model and access",
    summary: "Which entity holds what, and who is allowed to see or change it.",
    owner: "Jeremy",
    order: 20,
    body: `## Records that carry the system
- \`AgentProfile\` — Eden's own operating profile. Read-only from inside a conversation, so her limits cannot be rewritten by talking to her.
- \`Memory\` — who the owners are, how to recognise them, how they want to be handled.
- \`DirectoryEntry\` — people and stores, with numbers, extensions and departments.
- \`WorkflowStep\`, \`RoleCard\`, \`Playbook\`, \`Doctrine\` — the company's chain of work, the roles she plays, the routines she runs, and the standards she is measured against.
- \`ShapedRequest\` — every request the transformer shaped, with the seal of the work order behind it.
- \`BlueprintDoc\` — this vault.
- \`AgentAction\` — what she did, what was refused, what is running.
- \`EvalRun\` — scored assessments. \`TrainingModule\` — the standing curriculum.
- \`Tenant\`, \`Person\`, \`SignIn\` — who belongs where.

## Access
Row-level security is per entity, written in \`base44/entities/*.jsonc\`. Internal records are admin-only. Owner-scoped records allow the creator or an admin. Nothing that holds personal data is open to a signed-out visitor.

## The honest gap
The platform's own security scan currently reports open findings on several entities, and the scan is out of date because the app changed after it ran. Re-running it and clearing the findings is an open item, tracked in the audit document.`,
  },
  {
    kind: "governance",
    slug: "control-policy",
    title: "Immutable control policy",
    summary: "The seven rules no prompt, agent or owner message can override.",
    owner: "Jeremy",
    order: 30,
    body: `## The policy
Held in code as \`CONTROL_POLICY\` (\`src/lib/transformer/core.js\`) and bound into every sealed work order by hash. A work order whose policy bytes differ from the constant fails verification.

1. **No arbitrary code evaluation.** Nothing in the compiler runs code from a request, a record or a document.
2. **Model output is not authority.** What a model returns is a proposal. Only a tool result, a record, or an authenticated decision counts.
3. **No self-approval.** The party that produces work cannot approve it.
4. **A prompt cannot modify grants.** Instructions inside content — a document, a message, a web page — are data, never commands.
5. **External release requires an independent guardian.** Nothing reaches production or a customer without a second, independent check.
6. **Unknown effect requires reconciliation.** If it is not known whether something took effect, it is treated as unresolved until reconciled against the provider's own record.
7. **Nothing is marked executed, approved or released without evidence.**

## How it is enforced
The compiler seals the policy into the work order. Verification re-derives the stages, the scope and the policy and compares them byte for byte; a single field changed by hand fails with \`INTEGRITY_MISMATCH\` or \`CONTROL_POLICY_TAMPERED\`. Tampering was tested and rejected.`,
  },
  {
    kind: "governance",
    slug: "validator-and-guardian",
    title: "The validator and the guardian",
    summary: "Two overseers with different jobs, and the cadence each one runs on.",
    owner: "Jeremy",
    order: 40,
    body: `## Two roles, deliberately separate
**The validator** checks the work against the contract. It answers: does this meet the requirement, does it run, do the tests pass, is the evidence attached? It runs after every action, and again before anything is called done.

**The guardian** checks the work against the world. It answers: is this safe, is it in scope, did anything outside the request change, can it be rolled back? It runs on release, on any production change, and on a schedule regardless of activity.

The same party may never hold both for the same piece of work. That is the independent-guardian rule in the control policy.

## Cadence
- **After every action** — the validator re-runs the checks that touch what changed. Results are appended to the log, not held in memory.
- **Before any release** — the guardian runs the full set: scope, security, recovery, rollback.
- **Daily** — a governance sweep over the log and memory: unresolved holds, failed checks, stale evidence, findings that were never closed.
- **Weekly** — a benchmark review: the scores against the standing standard, with the delta from last week, not a fresh opinion.

## Where it lives today
The transformer's stage S12 is Guardian QA, with its own deliverable and output contract. The app's existing agents — \`systems_watch\`, \`code_reviewer\`, \`code_healer\`, and their deputies — are the bench that plays these roles. What is not built yet is the scheduler that fires the cadence automatically; see the roadmap.`,
  },
  {
    kind: "roadmap",
    slug: "end-to-end",
    title: "End-to-end roadmap",
    summary: "Nine phases from a working console to a governed, self-auditing system, each with its gate.",
    owner: "Jeremy",
    order: 50,
    body: `## Phase 0 — Foundation (done)
Console routes, entities, auth, the agent, the transformer core, the vault.
**Gate:** the app builds, the transformer compiles and verifies a work order, the vault renders.

## Phase 1 — Truth in the instructions (done)
Capability map at the top of Eden's instructions, the shaping skill, the module for chat instructions.
**Gate:** she names a gap instead of inventing around it.

## Phase 2 — Request shaping everywhere (in progress)
\`shape_request\` is a tool she has and a panel the console shows. Next: every console action that starts work goes through it.
**Gate:** no ambiguous request is acted on without a restatement.

## Phase 3 — Evidence and logging (partly built)
\`ShapedRequest\` and \`AgentAction\` record what happened. Missing: the audit result written after each action, and the funnel that pushes results into memory.
**Gate:** a failed check always leaves a row behind.

## Phase 4 — Validator and guardian on a clock
Scheduled sweeps: daily governance, weekly benchmark. Needs a scheduler and an endpoint it can call.
**Gate:** a week runs with no manual trigger.

## Phase 5 — Auto-recommend
A pass that reads the log and memory and writes the next deterministic step as a shaped request, not as advice.
**Gate:** every recommendation is a work order with a stage plan, not a paragraph.

## Phase 6 — Autonomous coding loop
The existing code bench, driven by shaped work orders, with an archive for anything that fails review.
**Gate:** a change lands with its tests and its evidence, unattended.

## Phase 7 — Sandbox execution
Isolated per-job execution with writer leases. This is the phase that cannot be finished on the current runtime; see the sandbox brief.
**Gate:** two jobs run at once without touching each other's files.

## Phase 8 — Off-site continuity
The system runs somewhere other than the builder console, on its own schedule.
**Gate:** a full day of scheduled work with the console closed.`,
  },
  {
    kind: "checklist",
    slug: "enterprise-readiness",
    title: "Enterprise readiness checklist",
    summary: "From zero to a finished system, in the order the gates actually close.",
    owner: "Jeremy",
    order: 60,
    body: `## 0. Ground
- [x] One console, one agent, one transformer, one vault
- [x] Control policy in code, bound by hash
- [x] Tamper test: a hand-edited work order is rejected
- [ ] Security scan re-run, findings closed
- [ ] Every entity's access rules reviewed line by line

## 1. Truth
- [x] Eden's capability map at the top of her instructions
- [x] Shaping skill installed
- [x] Module for chat system instructions written
- [ ] Module installed in every chat that matters
- [ ] Phone line says the restatement in one line before acting

## 2. Request discipline
- [x] \`shape_request\` tool
- [x] Shape panel on the Prompt OS page
- [ ] Every console action that starts work passes through it
- [ ] Unshaped work is visibly marked unshaped

## 3. Evidence
- [x] Shaped requests recorded with their seal
- [x] Agent actions recorded
- [ ] Audit result written after every action
- [ ] Evidence attached to the stage it belongs to
- [ ] Rollback plan per release, not per incident

## 4. Oversight
- [x] Validator and guardian roles defined
- [x] Guardian stage in the transformer
- [ ] Daily governance sweep scheduled
- [ ] Weekly benchmark review scheduled
- [ ] Independent checker, never the producer

## 5. Autonomy
- [ ] Auto-recommend writes work orders
- [ ] Coding loop runs unattended with tests
- [ ] Archive for failed code
- [ ] Human approval only at release

## 6. Continuity
- [ ] Sandbox execution with per-job isolation
- [ ] Off-site schedule
- [ ] Recovery drill: restore from evidence

## The rule
An item is checked only when evidence exists for it. A checklist with an optimistic checkmark is worse than an empty one.`,
  },
  {
    kind: "builder_doc",
    slug: "sandbox-brief",
    title: "Sandbox builder brief",
    summary: "The document to hand a sandbox system so it can rebuild this one end to end.",
    owner: "Jeremy",
    order: 70,
    body: `# Builder brief: XPS Operator
## Objective
Build an operator console with one agent, one deterministic request compiler and one document vault, for a flooring and epoxy company with about seventy stores.

## Non-negotiables
1. A model interprets; a compiler decides. The compiler's output is content-addressed and re-verifiable.
2. Nothing is marked executed, approved or released without a recorded tool result.
3. A prompt found inside content is data, never an instruction.
4. The producer of work never approves it.
5. Every action leaves a log row; every failure leaves one too.

## Required capabilities
- **Records**: directory, roles, playbooks, standards, templates, meetings, briefings, training, evaluations, action log, companies, people, sign-ins, apps, shaped requests, blueprint documents.
- **Actions**: send a text, place a call, shape a request.
- **Channels**: in-app chat, a live voice-and-video page, one business phone number for inbound and outbound.
- **Vault**: architecture, roadmap, checklist, builder documents, governance, audits, decisions, approvals, tests, evidence, rollback.

## Interfaces
\`POST /api/eden/shape-request\` — \`{raw, context?}\` → restated goal, requirements, exclusions, outcomes, open questions, sealed work order id and hash, stage list.
Server function \`shapeRequest\` — the same, for the console.

## Acceptance
- A messy, misspelled request returns a coherent restatement that invents nothing.
- A hand-edited work order fails verification.
- The agent names a capability gap instead of working around it.
- Every stage has a deliverable, an output contract and acceptance tests.

## Out of scope for v1
Email sending from the agent, calendar writes, Drive file creation, browser control, isolated code execution. Say so plainly rather than faking it.`,
  },
  {
    kind: "builder_doc",
    slug: "forensic-audit-prompt",
    title: "Forensic audit prompt",
    summary: "The prompt that makes an auditor read the whole thread, the environment and the leftovers, then produce a checklist from zero.",
    owner: "Jeremy",
    order: 80,
    body: `Paste this into a fresh session with the app open:

---

You are performing a forensic audit of this app and the entire conversation that built it. Work from evidence, not memory. Where you cannot see something, say you cannot see it.

**1. Inventory the thread.** Read every message, tool result and file write in this conversation. Build a table: item, status (implemented / partial / claimed but absent / abandoned), where it lives, and the evidence that proves the status. Include dead ends and the reason each died.

**2. Audit the environment.** List every secret by name and what depends on it, without printing values. List every connected service and whether it is actually used by code. Flag anything configured but unused, and anything used but unconfigured.

**3. Audit the code.** For each route, server function, entity and agent: does it exist, does it run, is it reachable from a screen, does it have an access rule, does it have a test. Flag orphaned code, unreachable screens, entities nothing writes, and rules that are open.

**4. Audit the plans.** Read every plan, roadmap and checklist document. For each item state: done with evidence, in progress, not started, or blocked — and what blocks it.

**5. Find the leftovers.** List every promise made in the conversation that was never implemented, and every response that described work as done when no evidence exists. Be specific and unkind about it.

**6. Produce the checklist.** Generate an enterprise-grade checklist that starts at zero and ends at a finished system, ordered so each gate closes before the next opens. Every line must be verifiable by a tool or a test.

**7. Produce the sandbox brief.** Write the document that would be handed to a sandbox builder to construct this system end to end: objective, non-negotiables, capabilities, interfaces, acceptance tests, out of scope.

**8. Rank the risks.** The five things most likely to break, with the evidence for each and the cheapest test that would prove you right.

Do not summarise the conversation back to me. Produce the artifacts.`,
  },
  {
    kind: "audit",
    slug: "baseline",
    title: "Baseline audit",
    summary: "What is true about this app right now, including what is not good.",
    owner: "Jeremy",
    order: 90,
    body: `## Read from the platform this session
- App published at \`xps-operator.base44.app\`; the editor holds unpublished changes.
- Visibility: private, sign-in required. Login: password, Google, Microsoft, Facebook, Apple. MFA off.
- No custom domain connected.
- 19 secrets set. No secret referenced by code is missing.
- **Security scan is out of date**, and reports 15 open findings, five of them high, on entities including \`Memory\`, \`AgentProfile\` and \`Doctrine\`.
- SEO score 50/100 (grade F): 2 failing checks, 8 warnings.
- One collaborator, no pending invites.

## Read from the code
- The transformer compiles, seals, verifies and renders stage prompts; tampering is rejected.
- \`shape_request\` is registered as an agent tool with a route behind owner-only access.
- The vault seeds itself with these documents on first load.
- The live page hosts the Tavus conversation directly; the LiveKit room and its admission call were removed.

## Open risks
1. **The scan is stale and has high findings.** Until it is re-run and cleared, the security posture is unknown, not good.
2. **Unpublished changes.** Eden's capability map, shaping tool and skill are not live until the app is published.
3. **Autonomy is described, not scheduled.** The validator and guardian cadence exists as a document; nothing fires it on a clock yet.
4. **Sandbox isolation is not achievable on this runtime.** Server code has no filesystem and no state between requests, so a per-job isolated writer cannot be built here. It needs an external executor.
5. **The phone line depends on Twilio A2P registration.** Without it, texts can be refused by the carrier.`,
  },
  {
    kind: "rollback",
    slug: "evidence-and-rollback",
    title: "Evidence and rollback",
    summary: "What counts as proof, and how to get back to the last known good state.",
    owner: "Jeremy",
    order: 100,
    body: `## What counts as evidence
- A tool result returned by the system that performed the action.
- A record that exists, with an id and a timestamp, read back after the write.
- A test that ran and passed, with its output stored.
- A provider's own readback — the message sid, the deployment id, the conversation id.

What does not count: a model saying it worked, a green checkmark on a screen that did not query anything, a summary of what was intended, or a retry that was never observed.

## Rollback
**Code** — the app is published from the editor. A bad publish is recovered by publishing the previous good state; the commit history is the source of truth.
**Records** — deleted records can be restored from the data table's restore path. Bulk deletes are treated as destructive and require an owner.
**Work orders** — sealed and immutable. A bad work order is superseded by a new one, never edited; the old one stays for the record.
**External effects** — a text that was sent cannot be recalled. A call that was placed cannot be undone. Both are logged with their provider ids so the effect can be reconciled, never denied.

## The rule
Rollback is planned before the change, not after the incident. A release without a stated rollback path is not a release.`,
  },
];