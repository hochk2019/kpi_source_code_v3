---
description: Run blast-radius analysis before editing any function/class/method
---

# /pre-edit-impact <symbol_name>

## Steps

1. Sync the index, then run impact analysis on the target symbol:
```bash
pnpm codegraph:sync
pnpm exec codegraph callers "<symbol_name>"
```

2. Run context analysis to see the symbol's source plus caller/callee trail:
```bash
pnpm exec codegraph node "<symbol_name>"
```
(In Devin sessions the `codegraph_explore` / `codegraph_node` MCP tools answer the same questions.)

3. Output a **blast radius table** to the user:

| Depth | Risk | Count | Files |
|-------|------|-------|-------|
| d=1 WILL BREAK | ... | ... | list of files:lines |
| d=2 LIKELY AFFECTED | ... | ... | list of files:lines |
| d=3 MAY NEED TESTING | ... | ... | list of files:lines |

4. If risk is HIGH or CRITICAL:
   - **STOP. Do NOT edit.**
   - Present risk to user with concrete description of what will break.
   - Wait for explicit user confirmation before proceeding.

5. If risk is LOW/MEDIUM:
   - Present table, note any d=1 dependents that MUST be updated together.
   - Proceed only after user acknowledges the scope.

## Rules
- This workflow is **MANDATORY** before editing any function signature, renaming, or changing sync/async.
- Skip only for trivial changes (typo in string literal, comment-only edits).
- Evidence of running this workflow must appear in the chat before any code edit.
