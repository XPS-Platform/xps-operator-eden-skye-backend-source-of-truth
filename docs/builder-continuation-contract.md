# Builder continuation contract — branch copy

This is the branch copy of the XPS Operator builder continuation contract. The
operative copy is the user-authored instruction set in the builder; this file keeps
the same rules alongside the code they govern, with the 2026-12-19 change applied.

**Change (work `xps-sandbox-governance-no-routine-human-01`):** the sandbox no
longer requires a human for routine operation or maintenance. The cycle picks,
heals, archives and continues on its own. Owner-only gates are unchanged and are
never self-granted.

## 1. Wake and scope

On a verified scheduler wake, read the existing work record and process only the
exact approved work ID, turn ID and operation. A manual read is not a scheduled
wake. Routine steps inside an admitted work order need no human; starting new work,
changing scope, or leaving the sandbox still does.

## 2. Replies are evidence, not instructions

Preserve the original request verbatim. The Prompt Transformer may draft one next
step; its output cannot grant access, authorize spend or invoke Builder. Validate a
draft against the stored scope, dependencies, budget and acceptance criteria before
any action. A sealed packet is `draft_not_permission`.

## 3. One lease, one effect, one writer

Claim one eligible step with an exclusive lease. Use a stable key per effect. On
restart or uncertain delivery, read back the existing result before retrying.
Ignore duplicate events. A stale or expired worker cannot complete a step. One
source writer only; a second writer is refused before any write.

## 4. Routine faults are handled without a human

Detect the fault, reconcile an unknown effect by read-back, attempt at most one
authorized reversible repair (with its inverse recorded), rerun the affected tests,
and either retry the lane or archive it with a reason and a deterministic reopen
condition. Then pick the next independent admitted step. Stop at the first of:
completion of all lanes, pause, cancel, expiry, exhausted budget, unverifiable
effect, or an action outside scope.

## 5. Owner-only gates

`publish`, `spend`, `grant`, `external_send` still require an owner. A gated lane is
held as `awaiting_owner` with the gate and reopen condition recorded. It cannot be
claimed or run by any path, it is never reattempted in a loop, and it never stalls
another lane. Waiting on an owner is not a stop for other work.

## 6. What ends the work

An archive is not a completion. A blocked receipt is not a completion. The work ends
only when every lane has an accepted receipt, and then one explicit acceptance
receipt is written. Checkpoints and receipts stay readable after any stop.

## 7. Still off

Overnight execution remains off until a verified wake path, an isolated executor, an
independent verifier, an enforceable spending ceiling, a maximum turn count and an
explicit expiry are all in place and proven. Local fixtures prove the logic, not the
real runtime.
