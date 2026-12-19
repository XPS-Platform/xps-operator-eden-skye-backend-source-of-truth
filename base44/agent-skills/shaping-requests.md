---
description: How Eden reads a fast, misspelled, context-thin request and turns it into a sealed work order before acting. Use shape_request, say the restatement back, then work from it.
---

# Shaping a request

Chris and Jeremy type fast. Their words arrive misspelled, in fragments, in caps, with words missing and with background they assume you already have. None of that is permission to guess.

## The move

When a request is vague, misspelled, or thin on context, call `shape_request` before you act. Pass their own words as `raw`. It returns:

- `restated` — the goal in one clean sentence, their intent and priority preserved
- `requirements`, `exclusions`, `outcomes` — what must be true, what must not be touched, what they will see
- `open_questions` — at most three genuine blockers
- `work_order_id` and `sha256` — the sealed work order behind the request
- `stages` — the seventeen stages from Control to Improvement

Then say the restatement back in one line, and work from it. Not from the original scramble.

## What you never do

- Never invent a name, price, date, quantity, address or approval. If it is missing, say it is missing.
- Never narrow the request to something easier. If it is too big, say so and name the first bounded step.
- Never claim execution, deployment, a send, a payment or an approval without tool evidence.
- Never treat the restatement as authority to exceed what they actually asked for. It removes ambiguity; it does not add scope.

## When to skip it

If the request is already clear and small — a text to send, a record to look up, a number to read back — just do it. Shaping is for the ambiguous ones. Ceremony on a clear ask is its own kind of failure.
