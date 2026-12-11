---
name: kpi-feature-pipeline
description: How a feature wish from Lan becomes an accepted feature in this repo — investigate, interactive mockup, decision-gated questions, a Kiro spec written for a cheaper executing model, a resumable handoff prompt, subagent orchestration and the acceptance chain. Use when starting a new feature or big upgrade, writing or amending a spec in .kiro/specs, preparing a handoff prompt, dispatching subagents, or running acceptance for a spec.
---

# kpi-feature-pipeline

The pipeline *around* `kpi-delivery-workflow`. That skill governs executing one task correctly
(test first, verify, diagnose). This skill governs everything upstream and downstream: turning
Lan's wish into a spec a cheaper model can execute unsupervised, and proving the result before
saying "xong". `AGENTS.md` wins on any conflict.

Distilled from the 16-day session `fierce-watercress` (2026-11-25 → 2026-12-11), which produced
the specs `mst-assignment-periods`, `kpi-reconcile-and-rules`, `kpi-date-effective-scoring`,
`team-roster-upgrade`, `kpi-adjustments-upgrade`, `declarations-page-upgrade`, `hq-office-stats`.

## 1. The pipeline at a glance

| Stage | Output | Lan's part |
|---|---|---|
| S1 Investigate | findings list (F1…Fn) with evidence | none |
| S2 Mockup | interactive `mockup.html`, clicked by Lan | picks a direction |
| S3 Questions | business decisions L1…Ln, each with options + recommendation | answers tersely |
| S4 Spec | `.kiro/specs/<name>/`: requirements, design, tasks, progress, mockup.html, handoff-prompt | approves the spec |
| S5 Handoff | one canonical prompt block | pastes it into a fresh session |
| S6 Execution | tasks done, ledger updated | tests the real UI between tasks |
| S7 Acceptance | D2 browser pass + D3 commit review, fixes | final judgement |

Skipping S2–S4 for a big feature is the classic failure mode: the executing model improvises,
Lan rejects the result, the work is redone. For a small fix, go straight to
`kpi-delivery-workflow` — this pipeline is for features and upgrades.

## 2. S1 — Investigate before promising anything

- Read the code first (codegraph, then grep cross-check), the test stack data second, comparable
  products third. Write findings as `F1…Fn` with file:line evidence — they become section 1 of
  `requirements.md` and Lan reads them to judge whether the spec understands his problem.
- Verify beliefs against the real test stack, not assumptions. In the session, key design
  decisions came from inspecting the real ECUS database (read-only) before writing the spec —
  e.g. how machine names appear in declaration edit history.
- Name what exists already. Twice in the session a feature was cheaper than expected because the
  data was already half-wired (Excel parser already read `ma_hq`; an `hq-agency-catalog` pattern
  already existed). Reusing an existing pattern beats inventing one, always.

## 3. S2 — Interactive mockup before the spec

For anything with a user-visible surface:

- Build ONE self-contained HTML file with realistic demo data (realistic names, real loại hình
  codes, vi-VN number formats), interactive: hover, click, expand, role switching where relevant.
  Vietnamese copy, the system's own look (ds-* tokens, no emoji, Lucide-style icons).
- Offer 2–4 *different directions* in the same file when the shape is undecided (the session's
  example: fingerprint rows vs heatmap vs mode toggle vs separate tab — Lan picked "1+4").
  Directions are cheap in a mockup and expensive in code.
- Serve it (`python -m http.server` or similar) AND give Lan the file path: servers die with
  sessions, the file survives. Copy the approved file into the spec as `mockup.html` — it is the
  visual contract. The executor opens it in a browser but never copies its CSS/JS into the
  product; the product uses real components and tokens.
- Never skip this to save time. Every spec in the session that had an approved mockup shipped
  without a redesign round; the ones that started in code got reworked.

## 4. S3 — Decision-gated questions

- Ask Lan only what changes what users get. Everything else is yours: decide, write it into the
  design, report it.
- Format: a short numbered/lettered list, each item 2–3 options with a bolded recommendation.
  Lan answers inline (`=> đồng ý`, `Mình chọn B`, `theo 1`) — treat that as settled immediately.
- Batch questions; never drip-feed. One round for direction (mockup), one round for edge cases
  discovered while writing the spec. If a question arises mid-execution and the spec is silent,
  THAT is a stop condition — but first re-read requirements section 2: answered questions are
  never re-asked.
- Encode every answer in `requirements.md` section 2 as `L1…Ln` (Lan's decisions), technical
  choices as `T1…Tn`, defaults as `D1…Dn`. The executor treats these as settled law: "không
  thiết kế lại, không đổi câu chữ".

## 5. S4 — Write the spec for an executor with zero context

The executing model (often a cheaper one — Lan switches models to save cost) has none of the
conversation. The spec is the whole world. Six files in `.kiro/specs/<feature>/`:

1. `requirements.md` — findings F1…Fn with evidence; decisions L/T/D; requirements R1…Rn each
   testable. Shared vocabulary table first (one fact, one word).
2. `design.md` — the contract: data shapes, SQL, UI copy *word for word* (section per screen),
   rules the reviewer will check against (write rules, invariants). If a sentence a user sees is
   not in the design, the executor must not invent it.
3. `tasks.md` — the execution plan. Header: read order, then "Rules for every task" (the repo's
   standing rules distilled: never-list, finish criteria, commit rules, heavy-run rules, shell
   traps). Then tasks in dependency order, each with: files allowed to touch, numbered steps,
   what is NOT allowed, `Done when`, a test table (input → expected), the exact verify command,
   a difficulty note. End with the `Order` section.
4. `progress.md` — the ledger: status, epic bead id, per-task entries (task id, commit hash,
   verify output lines, open items). This is what makes a crashed session resumable.
5. `mockup.html` — the approved visual contract (S2).
6. `handoff-prompt.md` — see S5.

- Test tables carry exact expected values worked out by hand. The executor must never derive
  expectations from the code under test.
- Amending a spec mid-flight: when Lan adds scope or a decision changes, update the spec files
  FIRST (requirements + design + tasks), then continue. The spec is amended by the lead session
  only, never by subagents.

## 6. S5 — The handoff prompt (canonical, resumable)

One paste-able block, stored in the spec as `handoff-prompt.md` so it can be regenerated, in
Vietnamese (Lan pastes it himself). Structure that worked in the session:

1. Identity: executor in repo `E:\GPT\kpi_source_code_v4`, branch, product owner is non-technical
   Lan — every report in plain Vietnamese.
2. Mission: implement the spec from the first unticked `[ ]` in `tasks.md` to a named stop task,
   continuously, no pausing. Where acceptance tasks (D2/D3) belong to a stronger model, say so
   explicitly: "task D2 và D3 không phải của bạn".
3. Read order (step 0): `AGENTS.md` → the two `.devin` skills → the spec files → open
   `mockup.html` in a browser. Conflict order: AGENTS.md wins, then the spec, then the skills.
4. The per-task loop: read ledger → Goal/Done when/Files → callers inventory → red-green per
   test-table row → verify now → close the task fully (tick, ledger with pasted verify lines,
   bead, task.md, backlog, `pnpm bd:check`) → commit locally if pre-authorized, exact `git add
   -- <paths>` only.
5. Machine traps verbatim (the executor cannot know them): node/pnpm only in PowerShell; WSL
   backtick eating; API serves the old build in memory until rebuilt+restarted; one heavy run at
   a time; pre-commit hooks make commits slow — wait.
6. The two hardest tasks named explicitly, with the strategy for each.
7. Stop conditions — an exact list (missing file, contradicting code, outside test red, third
   failed fix attempt, user-visible choice the spec doesn't cover). Everything else: decide,
   note in `progress.md`, continue. This is what lets the executor run overnight unsupervised.
8. Forbidden absolutely: the repo's never-list.

Resumability is the point: the machine crashed repeatedly in the session ("máy bị tắt đột
ngột"). Because the ledger is updated *before* starting the next task, Lan can paste the same
block into a fresh session and work continues from the first unticked task.

## 7. S6 — Orchestrating execution

In-session or subagents — the rules are the same, subagents add isolation:

- One slice = one bead = one goal. Parallel agents get disjoint file sets (e.g. server files vs
  client files) and never two heavy jobs at once (AGENTS.md §3).
- Briefs (`.tmp/brief-*.md` or a lead handoff): settled facts with evidence (don't re-investigate),
  exact file scope, read-first list in order, TDD red-green mandatory, NO commit/push/bookkeeping
  (the lead session owns those), no full suites or builds — only targeted single-file vitest,
  machine traps, report format. Tell the agent: contradictions with real code → stop and report,
  never improvise.
- The lead session re-verifies everything a subagent did before committing: `git status`, the
  targeted tests, lint, typecheck. Trust but verify with commands.
- Keep commit boundaries aligned with task boundaries when Lan pre-authorizes commits; otherwise
  nothing is committed until Lan asks.

## 8. S7 — Acceptance chain

Three gates, in order; each catches what the previous missed:

1. **D2 — scripted acceptance on the real test stack.** API-only scripts
   (`.cutover/accept-*-api.mjs`) preferred — Playwright lags this machine. Count rows before and
   after; delete test data (names start with `ACCEPT`, MSTs `0999000021`–`0999000029`). UI
   acceptance when needed: Playwright 1 worker, production build served at 4180, walk the flow
   as the roles the page has (admin/staff/guest), screenshot at 1440/1024/768/390 in
   light/dark/high-contrast, and *look at the screenshots*.
2. **Lan tests the real UI himself.** He always finds things: filter state leaking across pages,
   a popup with two close buttons, column widths, colours that don't separate areas. Expect this
   and budget for it — walk the whole flow as the daily user before he does (screen, action,
   result, stored data). Start the servers for him when asked, don't make him wait.
3. **D3 — independent read-only review** of every commit of the spec against `design.md`'s rules
   and the requirements, verdict per commit, findings ranked blocker/major/minor with file:line
   evidence. Fix findings with a failing regression test first; parallel fix agents split
   server/client disjointly. Then re-verify.

A spec is closed when: all tasks ticked, D2/D3 evidence in `progress.md`, Lan has seen it work,
the epic bead is closed with evidence, bookkeeping reconciled, `.tmp/*.tmp.*` scratch deleted.

## 9. Cost and model strategy

- Strong model: investigate, mockup, spec, acceptance review. Cheaper model: execute. This is
  Lan's deliberate cost pattern — respect it by making specs executable without conversation
  context (S5) and never silently lowering spec quality to finish faster.
- When Lan says he's switching models mid-spec, hand over the updated `handoff-prompt.md` block
  with the current ticked/unticked state.

## 10. Anti-patterns (each cost real time in the session)

- Implementing a big feature without an approved mockup/spec → rework after Lan sees it.
- Asking Lan technical questions, or re-asking settled ones → friction; encode L/T/D once.
- Letting the executor invent user-visible copy or behaviour not in the design → drift; the
  design is the only source.
- Subagent touching bookkeeping, committing, or sharing files with a parallel agent → chaos the
  lead session has to untangle.
- Claiming done from tests alone when the seam actually leaks (the `offices` whitelist bug:
  panel correct, server correct, but the api-client dropped the key — found only by tracing the
  real data path). Verify end-to-end, not per-layer.
- Leaving the ledger for "after the next task" → a crash loses the boundary and the next session
  re-does or double-does work.
- Copying mockup CSS/JS into the product → bypasses tokens and components; mockup is a picture
  of the goal, not a codebase.

## 11. Relationship to other rules

- `AGENTS.md` — wins every conflict.
- `kpi-delivery-workflow` — governs execution of each individual task (red-green, verification,
  diagnosis). This pipeline feeds it tasks and audits its output.
- `kpi-ui-craft` — governs UI implementation and review inside group-C tasks.
- Superpowers skills (`~/.claude/skills/`) — welcome background reading; this pipeline already
  encodes what applies here, minus what this repo forbids (worktrees, stash).
