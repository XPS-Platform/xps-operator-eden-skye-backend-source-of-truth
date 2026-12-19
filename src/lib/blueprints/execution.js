// What the execution-path check found, and the host decision it produced.
// Both are records of evidence, not claims of execution.
export const BLUEPRINT_EXECUTION = [
  {
    kind: "evidence",
    slug: "execution-path-check",
    title: "Execution path check",
    summary: "Is there a durable job ledger to reuse? No — but the lease, the single claim and the run history already exist and are in use.",
    owner: "Jeremy",
    source: "Code read of xps-document-sync.server.js, the entity schemas and sandbox-quickstart, 2026-12-19",
    order: 300,
    body: `## The question
Before building a queue, check whether a durable XPS job ledger already exists that we can reuse.

## The answer
There is no general job ledger. But four of its parts already exist, are wired, and are used in production by the document sync. Building a queue from scratch would duplicate them.

**A lease with an expiry.** XpsDocumentSyncControl carries lease_owner and lease_expires_at. A run claims it atomically: it filters for a control row that is enabled and whose lease has expired, then sets the owner and a five-minute expiry (xps-document-sync.server.js, lines 104 to 112). Two runs cannot both win that filter.

**A lease re-check before every write.** The run re-reads the lease before it writes and throws LEASE_LOST if it no longer owns it or the lease has expired (line 217). A writer that loses its lease cannot keep writing.

**A verified release.** Releasing is a scoped update filtered on the owner, and the result is counted. If the count is not zero or one, the run fails with LEASE_RELEASE_UNVERIFIED (lines 365 to 368). Release is proven, not assumed.

**Run history with status.** XpsDocumentSyncRun records each run with its status, start and finish, and the control row points at the last run id.

**And a single-claim ticket with an expiry.** EdenGrant carries claimed_by — described in the schema as the job id that claimed the grant, "so two jobs cannot share one ticket" — plus expires_at.

**Budget deferral exists in a narrow form.** The sync already defers work with COPY_BUDGET_DEFERRED and BYTE_BUDGET_DEFERRED rather than overspending.

## What is genuinely missing
- A general job record: job id, work order hash, packet version, scope, status, receipt id. Nothing holds this today.
- An idempotency key on effects. The lease prevents concurrent writers; it does not prevent a retry producing a second effect.
- A quarantine state, and a reconciliation state for a timeout after a possible effect.
- Any link from the app to the sandbox.

## The sandbox itself
It exists, and it is already isolated: sandbox-quickstart targets sandbox my-sandbox-378924 through @vercel/sandbox 3.9.1 with networkPolicy deny-all, persistent, writing and running /vercel/generated.mjs. It is an independent package. **No server function or route in this app reaches it**, so today it is a capable machine with no road to it.

## The dry run, defined
One no-model job, no paid call, no cron:
1. Write one job record with a fixed payload and a fixed expected outcome.
2. Claim it once. A second concurrent claim must be refused, and the refusal recorded.
3. Stop the worker mid-run. Restart it.
4. Read back exactly one receipt and exactly one effect.

**Pass:** one receipt, one effect, one recorded claim refusal, no duplicate. **Fail:** anything else, and the reason recorded.
**Not passable by argument:** a dry run described but not run is not evidence. This document records a code read, not a run.

## The gate
Cron stays off. Paid Gateway calls stay off. Both stay off until the dry run passes. The guardian's independent verification of the receipt is a second gate, and its GitHub connection is uncommissioned, so acceptance stays blocked regardless of the dry run's result.`,
  },
  {
    kind: "decision",
    slug: "execution-host-proposal",
    title: "Execution host: proposed, not approved",
    summary: "Reuse the existing Vercel Sandbox. Recorded as a proposal, with spending and retention deferred to before those features are enabled.",
    owner: "Chris, Jeremy",
    source: "Owner message, 2026-12-19, relaying a recommendation",
    order: 310,
    body: `## Proposed
Reuse the existing isolated Vercel Sandbox — my-sandbox-378924, @vercel/sandbox 3.9.1, networkPolicy deny-all — as the execution host, rather than standing up a new one.

**Status: proposed.** It is recorded because you named it as the plan to work from. It is **not** an approval, and nothing in the app was changed to depend on it. The recommendation arrived as a recommendation, and a recommendation is not authorization.

## Why it is the sensible proposal
The sandbox already runs with the network denied, it is persistent, and the quickstart in this repo already writes and runs a generated program inside it. That removes the largest unknown — whether an isolated executor exists at all. It does.

## Order of work, from tonight
1. **Verify the execution path.** Done: the lease, the claim and the run history exist (Execution path check). The job record does not.
2. **Prove one no-model job.** Persist, claim once, restart the worker, read back exactly one receipt.
3. **Commission the guardian.** Independent identity, and its GitHub connection, which is not commissioned.
4. **Then** spending ceilings and retention.
5. **Then** cron and paid Gateway calls.

## Deferred on purpose
**Spending ceilings (D-3)** and **retention (D-4)** are chosen before those features are switched on — not before the dry run. A dry run that spends nothing does not need a budget ceiling to be safe, and setting a ceiling tonight without the dry run's numbers would be a guess dressed as a control.

## What only the owners can approve
- The host choice itself.
- The guardian's identity, and who commissions it.
- The ceilings and the retention window, when their turn comes.

## Standing
No cron started. No paid call made. No deployment. Nothing enabled tonight.`,
  },
];