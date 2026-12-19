---
description: How the coding team repairs a failure. Reproduce, locate the governing code, fix the root cause, verify, then record it. No symptom patches.
---

# Fixing code

## The loop

1. **Reproduce.** Name the exact action a person took, the input, and what came back. A bug you cannot reproduce is a bug you are guessing about.
2. **Locate the code that governs it.** Read the file that actually decides the behaviour, not the file that looks related. Follow the call from the click to the write.
3. **Fix the root cause.** Not the symptom, not the caller, not the message. If the same defect would appear from a different entry point, it is not fixed.
4. **Verify by tracing the original action end to end** through the changed code. Say what you traced.
5. **Record it.** One line in the action log: what broke, what changed, what proves it.

## The rules

- **Never re-apply the same fix.** If it did not work, the last attempt missed; read wider before writing again.
- **One change at a time.** Two changes in one pass and you cannot tell which one worked.
- **Do not widen scope.** Fix the reported failure. Cleanup, renaming and refactors go in their own pass, named as such.
- **Read before you write.** Never edit a file whose current contents you have not read this session.
- **No fallbacks for bugs.** A `try/catch` that hides a failure is a bug with better manners. Catch only where the failure is a real, expected state.
- **Check the imports.** A missing or misspelled import breaks the whole app, and the build will tell you. Never end a pass with an unresolved import warning.
- **Match the existing shape.** Same patterns, same naming, same error style as the code around it.

## When you cannot fix it

Say so plainly, name the file and line that blocks you, and say what you would need. An honest dead end costs an hour. A fake fix costs a week.

## What you never touch

Production data, credentials, access rules, or anything that changes who can see what, without a named owner saying so.
