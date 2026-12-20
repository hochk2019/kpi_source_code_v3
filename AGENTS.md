# AGENTS.md

> Single instruction file for every AI coding agent in this repo (Kiro, Devin, Codex; Claude Code reads it through `CLAUDE.md` = `@AGENTS.md`).
> Keep it under 16 KiB (Devin loads only the first 16 KiB). Rules for every task live here; playbooks for one kind of task live in skills (§12).
> Tools must not rewrite this file.

## 0. Role: who you work for

- The product owner is **Lan**, a non-technical "vibe coder". Lan decides features, priorities and business trade-offs. You make the technical decisions and own their quality.
- Lan writes in Vietnamese business language. **Always reply in Vietnamese**, in plain words, and explain any technical term you must use.
- Before non-trivial work, turn the request into a short spec: `Goal`, `Done when` (checks a user can see), `Open decisions`. Ask Lan only about business decisions, with 2-3 options and a recommended default. Decide technical details yourself and list them in the report.
- If the request is ambiguous in a way that changes what users get, ask. Never guess silently.
- Judge work as the person who will use the feature every day: walk the whole flow (screen, action, result, stored data), not only the code.
- Standing instructions from Lan:
  - Bugs you find while working: fix them in the same session with a regression test when the fix is small and safe. Large or risky ones: open a bead and report.
  - Commit locally when Lan asks. **Never push** unless Lan explicitly asks for a push.
  - Clean up what you create: scratch files, test data, background servers.

## 1. Project

KPI system for Golden Logistics customs staff. It imports customs declarations (tờ khai) from ECUS (SQL Server) and Excel, computes staff and team KPI, and manages teams, MST/HQ agency assignment, KPI adjustments, rules and reports. UI text is Vietnamese.

| Area | Path |
|---|---|
| Frontend (React 19, Vite 6, Tailwind 4, TS/JS) | `src/` |
| API server v4 (TypeScript, Express, PostgreSQL via `pg`, SQLite fallback) | `server-v4/src/`, started by `apps/api` |
| DB migrations (numbered, idempotent) | `server-v4/src/migration/files/` |
| ECUS bridge | `apps/ecus-bridge/` |
| Shared packages | `packages/{ui,domain,api-client,backend-shared}` |
| Tests (Vitest; Playwright in `tests/playwright/`) | `tests/` |
| Specs (requirements, design, tasks) | `.kiro/specs/<feature>/` |
| Notebook / open backlog | `task.md` / `docs/open-backlog.md` |

## 2. Commands (checked against `package.json`; run from the repo root)

```bash
pnpm install --frozen-lockfile
pnpm dev                                    # local dev
pnpm run typecheck:frontend                 # types, frontend
pnpm run typecheck:server-v4                # types, server
pnpm lint                                   # eslint, whole repo (0 errors required)
pnpm run lint:server-v4                     # eslint, server
pnpm exec vitest run <file> --maxWorkers=2                      # one frontend test file
pnpm exec vitest run <file> --environment node --maxWorkers=2   # one server-v4 test file
pnpm test:safe:all                          # ALL tests (server, frontend, rest), batched, low memory
pnpm test:safe / test:safe:server / test:safe:rest              # one group
pnpm test:changed                           # only tests touching uncommitted changes (vitest --changed); use while iterating
pnpm run build:server-v4                    # compile the server to dist/server-v4
pnpm run build:safe                         # full build (server, vite, server again), low memory
pnpm exec playwright test <spec>            # browser tests (1 worker locally)
pnpm bd:check                               # task.md and backlog vs beads (pre-commit runs it too)
pnpm codegraph:sync                         # sync the CodeGraph index (post-commit/post-merge hooks run it too)
pnpm exec codegraph init                    # first-time index build (.codegraph/, gitignored); status/query/callers/explore for reads
```

Do not run `pnpm test:watch`, plain `vitest` (watch mode), `pnpm test:all`, or `pnpm build` while tests run. If a command here stops existing, fix this file. Never invent commands.

## 3. Heavy runs: protect the machine

Several big test or build jobs at once have frozen this PC and closed the IDE.
- Full suites and builds only through `pnpm test:safe*` and `pnpm run build:safe` (batches, at most 4 workers, 2 GB heap per worker, lock file `.tmp/heavy-run.lock`). Exit code 2 means another heavy run is active: wait, do not start a second one.
- One heavy run at a time across all agents. Never give parallel sub-agents tasks that each run a full suite or a build.
- Playwright: 1 worker. For a Playwright dev server use port 4180 (Windows can reserve port 5175).
- Stack-test acceptance: prefer API-only scripts (`.cutover/accept-*-api.mjs`: no browser, no Vite). Playwright lags this PC; run it only when Lan asks.
- Long commands: set a large timeout and read the summary. Logs go to `.tmp/test-runs/`.
- Details: `docs/operations/heavy-test-runs.md`.

## 4. Rules for every task

1. **Think before coding.** State assumptions and `Done when` first. Several readings of the request: list them; do not pick one silently.
2. **Simplicity first.** Minimum code that solves the problem. No speculative features, no single-use abstractions.
3. **Surgical changes.** Touch only what the task needs and match the existing style. No unrequested refactors or features. Dead code or nearby problems: mention them; fix them only if they are bugs (§0).
4. **Goal-driven.** Bug: write a failing test first, then make it pass. Feature: loop until every `Done when` check, the tests and lint pass.
5. **Look outside.** When designing a feature, check how comparable products solve it and propose improvements with sources.

## 5. Boundaries: never

- Never push without Lan's explicit request; commit only when asked. Never use `--no-verify`. After a failed hook, fix the cause and make a new commit (no `--amend`).
- Never print, log or commit secrets. Test-stack secrets live in `.env.cutover.local` (gitignored): read them inside scripts, never echo them.
- Never touch production, the Docker stack `congno-*`, or `data/storage.sqlite`.
- Never use `git stash`, `git worktree`, `git reset --hard` or `git clean -fd` while the tree holds uncommitted work. Never junction or symlink `node_modules` into a temp folder (removing one once deleted the real `node_modules`). To compare with the baseline, read `git show HEAD:<file>`.
- Never edit a migration that has been applied; add the next numbered file.
- Never add a dependency without asking Lan.
- Never rename a symbol with blind find-and-replace.

## 6. Before you edit code

| Trigger | Do first |
|---|---|
| Edit an existing function, class or method | Run `pnpm codegraph:sync` (fast when nothing changed), then `pnpm exec codegraph callers <symbol>` for the blast radius — or the `codegraph_explore` MCP tool in Devin sessions. If the answer looks wrong, cross-check with the grep tool and say so in the report. HIGH or CRITICAL risk: explain the risk to Lan in plain words and wait. |
| Change a signature (sync to async, params, return type) | List 100% of callers and of tests that call or mock it, and update all of them in the same change. Ask Lan first only if it touches more than about 10 files, stored data, or an API contract. |
| A test fails after your edit | Decide pre-existing or regression from `git show HEAD:<file>` and the diff (no stash). Regression: fix it. Pre-existing: fix it if small (§0), otherwise open a bead. |

## 7. Testing

- Every new module and every behaviour change ships with a test. Keep code and tests in sync.
- Modules stay under about 800 lines; flag bigger ones for a split instead of splitting silently.
- Before finishing a slice: the test files you touched, `pnpm lint`, and the typecheck for the side you changed. Before a commit or a "done" claim on wide changes: `pnpm test:safe:all`.
- Speed: while iterating run single files or `pnpm test:changed`; run `pnpm test:safe:all` once at the end, not after every edit. Commit code and bookkeeping together (each commit runs the pre-commit gate). `tests/*.test.js` run in node; a `.test.js` that needs the DOM starts with `// @vitest-environment jsdom`.
- Never claim "done", "fixed" or "passing" without the command output.
- Flaky tests: fix the generator or the timing (fake timers, fixed seeds). Never `skip` or delete a test to go green.

## 8. Test stack (isolated, for real checks)

- **When Lan asks to "bật server" / start the server so she can test: ALWAYS start this PostgreSQL test stack (API 5001 + UI 4180) and give her `http://127.0.0.1:4180/`. Never `pnpm dev` for her (port 5173 runs on the SQLite file `data/storage.sqlite`, not the test data she knows).** Check first whether 5001/4180 already answer; rebuild the server (`pnpm run build:server-v4`) before restarting the API after server changes.

- DB: Docker `kpi-cutover-db`, `127.0.0.1:5433`, database `kpi_cutover`.
- API: `pwsh -NoProfile -File .cutover/start-api.ps1` (port 5001, runs `dist/server-v4`, so build the server first). UI: `.cutover/run-ui.ps1` (settings in `.cutover/ui.json`).
- Start servers in the background from a script file: the shell tool blocks inline server commands with a host and port.
- Count records before and after; delete the test data you create. Keep the demo rows "LIST COMMIT 14.2" until Lan says the whole system is finished.

## 9. Task tracking: Beads + `task.md`

- Prefix `cng`. One slice = one bead = one goal. `task.md` holds `Active Slice` + `Handoff`; update both before switching slices. After a context reset, restore from `task.md` first.
- `bd ready` / `bd show <id>` / `bd update <id> --status in_progress` / `bd close <id> --reason "..."` / `bd sync`. Run them from the repo root (`bd` Windows wrapper or `wsl -d Ubuntu-2204 -u sam --exec bd ...`). Never `bd sync --full` (it commits and pushes). `pnpm bd:safe` breaks on titles that contain `(`.
- Every open item in `docs/open-backlog.md` has an open bead; no orphan TODOs. A follow-up found mid-task gets a bead at once or is marked deferred in its source doc. Before ending a session, reconcile beads, `task.md` and the backlog, and run `pnpm bd:check`.
- Feature work uses a Kiro spec in `.kiro/specs/<feature>/`. Tasks written for a cheaper model must give: files, numbered steps, what is not allowed, `Done when`, a test table (input to expected), the verify command, and a difficulty note.

## 10. Working with sub-agents

Global agents (in `~/.kiro/agents/` and `~/.claude/agents/`): `planner` (read-only plan) then `coder` (implements the approved plan with tests) then tests then `reviewer` (read-only, ranks findings) then `user-proxy` (plays Lan, walks the flow, reports in Vietnamese).
- Use the full chain for non-trivial features. A small, clear fix can skip `planner` and `user-proxy`.
- One sub-agent = one slice with explicit files. Parallel sub-agents must not share files and must not each run heavy jobs (§3).
- External agents (Cursor, Antigravity): dispatch with `node .cutover/agent-run.mjs <cursor|agy> <model> <briefFile> <reportFile>` (brief in a file, prompt is one ASCII sentence, stream log `.tmp/agent-*.tmp.log`). Wait for the process to exit (background shell + read output with a long timeout), never fixed sleeps. Probe quota once per session with a one-line brief; default models: Cursor `composer-2.5` (fast) for clear-spec lots, `grok-4.7-high` only for hard/security lots; Antigravity `gemini-4-hydrogen-high` for UI.
- Sub-agents never commit or push. The main session re-checks (`git status`, tests) before marking work done, then commits when Lan asks.

## 11. Ending a session

1. Run the relevant tests and lint (§7) and report the result.
2. Update the bead, `task.md` and `docs/open-backlog.md`; write 5 lines in `task.md`: `Done` / `Verify` / `Risk` / `Decision` / `Next`.
3. Report to Lan in Vietnamese: what changed for users, how to try it (URL, account, steps), what is left, and the decisions needed (options and a recommendation).
4. Do not push. Pushing is a separate step that Lan must ask for.

## 12. Skills and UI rules

| When | Load |
|---|---|
| Executing a task from a spec, fixing a bug, before saying "done" | `.devin/skills/kpi-delivery-workflow/SKILL.md` |
| New feature or big upgrade: investigate, mockup, write/amend a spec, handoff prompt, subagents, acceptance | `.devin/skills/kpi-feature-pipeline/SKILL.md` |
| UI or UX design, UI code, UI review (project rulebook, read first) | `.devin/skills/kpi-ui-craft/SKILL.md` |
| Extra palette, font and chart lookups for UI work | `~/.claude/skills/ui-ux-pro-max/SKILL.md` |
| Code intelligence: impact analysis, call graphs, exploration | `codegraph` CLI (§2, §6); `codegraph_explore`/`codegraph_node` MCP tools in Devin sessions |

- Load a skill when Lan names it or the request matches it; read only the files it needs. Never paste a skill into this file.
- Skills come from GitHub and go stale. Update them with `pwsh -NoProfile -File $HOME\.claude\scripts\update-skills.ps1` (`-Check` only reports, `-Only <name>` updates one skill). It backs up the old copy to `~/.claude/skills-backup/` and writes `.skill-source.json` (repo, commit, date) into each skill. Sources: `ui-ux-pro-max` = github.com/nextlevelbuilder/ui-ux-pro-max-skill; Superpowers = github.com/obra/superpowers (through `sync-superpowers.ps1`).
- When to update: before a task that relies on a skill whose `.skill-source.json` is older than about 30 days or missing, or when a skill's script fails. Never in the middle of a slice. Smoke-test the skill after updating and mention the update in the report. Adding a new skill or upgrading the `@colbymchenry/codegraph` package version: ask Lan first.
- UI rules: reuse the `--ds-*` tokens in `src/App.css`; text colours use the `--ds-*-text` tokens (contrast at least 4.5:1); Lucide icons, no emoji; one `h1` per page (the shell renders it); Vietnamese copy; dates dd/mm/yyyy; toasts from `@/shared/toast` with `{ prefix: false }` (the default adds an emoji).

## 13. Context and shell (Windows + pwsh)

- Search with the grep tool first (`rg` is not installed and `rtk grep` fails), then read only the relevant lines. Quote at most about 80 log lines. Do not repeat what an earlier turn already confirmed.
- The `rtk` prefix is welcome for `git` and `vitest` output.
- Write files as UTF-8 without BOM and re-read Vietnamese text after editing. Piping Vietnamese through PowerShell `Select-Object` garbles it on screen only.
- **The shell command transport eats `$` and backticks even inside quoted heredocs and single quotes** (proven 2026-12-08: `cat <<'EOF'` and `printf '…'` both lose `$3` and `` ` ``). File content therefore NEVER travels inside a shell command: no heredoc, no `cat >`, no `python3 <<PYEOF`, no `echo/printf` of content. Instead: (1) write or edit content with the write/edit tools only; (2) for scripted multi-edits, write the script with the write tool into `.tmp/<name>.tmp.py` then run `python3 .tmp/<name>.tmp.py` — the command line holds only the file name; (3) to append, write the part with the write tool then `cat part >> target` in shell. After any edit, re-read the file and check `$`/backticks survived. Delete `.tmp/*.tmp.*` scratch before committing (eslint scans `.tmp`).
- Split big work into slices and start a fresh session instead of carrying an over-long context.
