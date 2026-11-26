---
name: kpi-delivery-workflow
description: How to carry out a planned task in this repo without drifting, forgetting or claiming unverified success. Distilled from obra/superpowers (executing plans, test-driven development, systematic debugging, verification before completion, code review) and mattpocock/skills (grilling, shared language, vertical-slice TDD at seams, diagnosing bugs with a feedback loop). Use when executing any task from a spec in .kiro/specs, fixing a bug, or before saying work is done.
---

# kpi-delivery-workflow

Working method for an agent executing a spec in this repo. `AGENTS.md` wins on any conflict
(for example: Superpowers suggests git worktrees; this repo forbids `git worktree` and
`git stash`, so never use them).

## 1. Shared language (use these words, in code and in reports)

| Term | Meaning |
|---|---|
| tờ khai | one customs declaration row (`decl_rows_v1`, API `/api/v4/declarations`) |
| MST | tax code identifying a company (doanh nghiệp) |
| đại lý (HQ) | customs agency bound to companies (`hq_agencies_v1`) |
| gán | assigning an MST to a staff member or a team |
| tổ đội | team of staff (`team_roster_v1`) |
| quy tắc KPI | scoring rules (`kpi_rules_v2`) |
| điểm cộng trừ | manual KPI adjustments (`kpi_adjustments_v1`) |
| kỳ | reporting period (from, to) |
| khách | guest: not logged in, read only, enabled by `KPI_V4_PUBLIC_VIEWER=true` |
| shell | navigation + top bar that wraps every page (`AppShellFrame.tsx`) |
| view | a sub-page of "Báo cáo KPI" chosen by the URL param `view` |
| seam | the public boundary a test exercises (a hook's return value, a component's rendered output, an HTTP route) |

One fact, one word. Do not introduce synonyms (not "preset" and "bộ lọc đã lưu" both).

## 2. Before a task: align, then plan small

- Read the task, its requirement ids and the files it names. Restate in three lines:
  `Goal`, `Done when`, `Files I will touch`.
- Grill the plan, not the user: list what is unclear. Answer each item from the spec or the
  code first. Ask Lan only what remains and only if it changes what users get; give 2-3 options
  and a recommended default. Technical choices are yours: decide, then report them.
- Review the task critically before starting. If a step cannot work as written (file missing,
  code differs from the description), stop and report; do not improvise around it.
- Inventory callers and tests of everything you will change (`git grep -n`). A changed
  signature means every caller and every mock changes in the same task.

## 3. Build in vertical slices, test first

- One slice = one failing test, the minimal code to pass it, then the next test. Never write all
  tests first and all code after (horizontal slicing tests imagined behaviour).
- Red before green: run the new test and see it fail for the right reason before writing code.
  Code written before its test gets deleted and redone.
- Test behaviour through the seam, not internals. A good test name reads like a capability:
  "khách không thấy nút Lưu". If a refactor that keeps behaviour would break the test, the test
  is coupled to implementation: fix the test.
- No tautologies. Expected values come from an independent source (a literal worked out by
  hand, the spec's test table), never recomputed the way the code computes them.
- Mock only at boundaries you do not own (network, time, storage). Do not mock the unit's own
  collaborators to make a test pass.
- Refactor only when green, and only what the task needs. YAGNI: no option, prop or abstraction
  that the task does not use.

## 4. When something fails: diagnose, do not guess

1. Build a feedback loop first: one command that goes red on this exact symptom (a test, a curl
   script, `node .cutover/measure-shell.mjs`, a small Playwright probe). Fast, deterministic,
   runnable without a human. No loop, no hypothesis.
2. Reproduce and shrink to the smallest case that is still red.
3. Write 3 to 5 ranked hypotheses, each with a prediction ("if X is the cause, changing Y makes
   it pass").
4. Probe one variable at a time. Tag temporary logs with a unique prefix (for example
   `[DEBUG-7f3a]`) so one grep removes them all.
5. Fix the root cause, never the symptom. Regression test before the fix; watch it fail, then
   pass. Re-run the loop from step 1 on the original scenario.
6. Clean up: tagged logs gone, scratch files deleted, the cause written in the commit message.
7. Three failed fix attempts on the same problem: stop and report what you tried; the plan or the
   architecture is probably wrong.
8. A test that was already failing before your change: prove it with `git show HEAD:<file>` and
   the diff, fix it if small, otherwise open a bead. Never skip or delete it.

## 5. Verification before completion

Iron rule: no claim without fresh evidence. Before writing "xong", "đã sửa", "đạt", "pass":

1. Name the command that proves the claim.
2. Run it now, completely (not from memory, not a previous run, not a subset).
3. Read the whole output and the exit code.
4. Only then state the result, and paste the last lines.

Words that mean you have not verified: "chắc là", "có lẽ", "sẽ chạy", "should", "probably",
"looks right". Replace them with a command and its output. For UI work the evidence is a
screenshot you opened and looked at, plus the measurement script.

After verifying your own work, review it as a stranger would (the review protocol of
`kpi-ui-craft` for UI; for other code: does it do exactly what the task says, nothing more;
names from section 1; no dead code; tests meaningful). Fix what you find before moving on.

## 6. Keeping a long run on track

- The spec's `progress.md` is the ledger. Before each task read it; after each task append the
  task id, the commit hash, the verify output lines and anything left open. After a context
  reset, read `progress.md` and `tasks.md` first and continue from the first unticked task.
- One task at a time, in the order of the dependency graph. Never start a task while a previous
  one has a red check.
- Finish means: steps done, tests green, verify commands run, ledger updated, bead updated,
  committed locally if the prompt allows it. Then, and only then, the next task.
- Found something outside the task: small and safe bug, fix it with a regression test and note
  it; anything else, open a bead and continue. Never silently drop it and never fold a new
  feature into the task.
- Blocked: stop, say what you tried, what blocks you, the options and your recommendation.

## 7. Sources

Distilled on 2026-11-26 from `obra/superpowers` (brainstorming, writing-plans, executing-plans,
test-driven-development, systematic-debugging, verification-before-completion,
requesting-code-review) and `mattpocock/skills` (grill-me, grill-with-docs, tdd,
diagnosing-bugs). Left out on purpose: git worktrees and sub-agent orchestration (forbidden or
unavailable here), issue-tracker setup (this repo uses beads), PRD tooling (specs live in
`.kiro/specs`). If the full Superpowers skills exist on the machine
(`~/.claude/skills/test-driven-development`, `systematic-debugging`,
`verification-before-completion`, `executing-plans`), reading them is welcome; this file and
`AGENTS.md` still decide.
