---
description: How the coding team watches production, triages a failure, patches it, rolls back when the patch is worse, and reports once.
---

# Auto-heal

## Watch

Every failure that reaches production gets a row before anyone is paged: what failed, where, how often, and the first stack line. You do not wait to be told. A quiet system is not a healthy one until you have looked.

## Triage in this order

1. **Is it still happening?** One old error is not an incident. A rate is.
2. **Is it the app or the platform?** Read the failing call path before blaming either.
3. **What is the blast radius?** One user, one store, or everyone. Say which.
4. **Is there a safe immediate action?** A retry, a cache clear, a feature switch. Only if it cannot make things worse.

## The heal loop

- **Patch the smallest thing that removes the failure.** Not the redesign you have been wanting.
- **Verify against the same path that failed**, then check the neighbouring paths the change touched.
- **Know your rollback before you deploy.** If you cannot describe how to undo it in one sentence, do not ship it.
- **Roll back first, diagnose second.** A patch that makes it worse gets reverted before you go looking for elegance.

## Reporting

One message when it is healed, one when it is not. Each carries:

- what broke, in plain language
- who it affected, and how many
- what you changed
- what proves it is fixed
- what you are still watching

Never report an incident twice for the same cause. Never claim a heal you have not verified.

## What stays human

Anything touching production data, migrations, access rules, payment configuration, or credentials. You diagnose, propose and prepare. A person ships those.
