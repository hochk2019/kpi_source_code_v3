---
description: How to synchronize with CodeGraph context
---

Whenever starting a new task, analyzing, planning, or editing code in this project, you MUST synchronize the shared code intelligence index using CodeGraph.

1. **Before modifying code or planning**, sync the index (fast when nothing changed):
// turbo
```bash
pnpm codegraph:sync
```

2. Use the `view_file` tool to read `AGENTS.md` (and `CLAUDE.md` if necessary) in the project root. This tells you what other agents (Claude, Codex, Kiro, etc.) have been doing, so you do not overwrite their dependencies or miss crucial architectural decisions.

3. Proceed with your standard workflow (planning, executing) keeping the shared context from `AGENTS.md` in mind.

4. The post-commit and post-merge hooks run `pnpm codegraph:sync` automatically. You do not need to manually sync on commits, but do sync after pulling external changes or before impact analysis.
