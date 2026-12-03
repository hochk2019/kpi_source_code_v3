# Tasks: KPI points by declaration date

> Written 2026-12-04 from Lan's decisions 1A 2A 3A. Epic bead `cng-ot2n`. Not started.

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`requirements.md`, `design.md`, `progress.md`, then the task. For tasks of group C also read
`.devin/skills/kpi-ui-craft/SKILL.md`.

## Rules for every task

1. One task = one bead = one local commit (if the prompt that started the run allows local
   commits; otherwise leave the work uncommitted and say so). Follow the order at the end. Finish
   a task completely (rule 6) before the next one.
2. Before editing an existing function: list its callers and the tests that call or mock it
   (`pnpm codegraph:sync`, then `pnpm exec codegraph callers <symbol>`; cross-check with
   `git grep -n`). A changed signature changes every caller and every mock in the same task.
3. Test first. Each row of a test table is one red-then-green cycle. Expected values come from the
   tables of `design.md`, never from the code under test.
4. Never: push; `--no-verify`; `--amend` after a failed hook; `git stash`, `git worktree`,
   `git reset --hard`, `git clean`; edit a file under `server-v4/src/migration/files/` other than
   the new `019_*` and `index.ts`; touch `data/storage.sqlite`, production, the real ECUS database
   or the Docker stack `congno-*`; add a dependency; skip or delete a test to get green; print
   secrets.
5. Stop and ask Lan (in Vietnamese, 2-3 options, a recommendation) only when: a "Stop if" is hit;
   a file or symbol named in the task does not exist; a test outside the task fails and the cause
   is not your change and is not small; three fix attempts on one problem have failed; a visible
   product choice is not covered by the spec. Everything else: decide, note it in `progress.md`,
   continue.
6. A task is finished only when: steps done; its tests green; every "Verify" command run now and
   its last lines pasted into `progress.md`; the task ticked here; the bead closed (create it
   first: `bd create "date-effective <task id> <short title>" -t task -p 2 --parent cng-ot2n`, no
   parentheses in titles); `task.md` updated (5 lines Done / Verify / Risk / Decision / Next);
   `docs/open-backlog.md` reconciled; `pnpm bd:check` OK; then the commit of rule 1.
7. Commit: stage only the files of the task with `git add -- <paths>`; never `git add -A`; never
   stage `.gitignore`, `data/storage.sqlite`, `.devin/config.local.json`, `.tmp/`. Message in the
   style of `git log --oneline -8`, saying why.
8. Heavy runs (AGENTS.md section 3): one at a time; full suites only through `pnpm test:safe:all`;
   builds only through `pnpm run build:safe`. Single test files:
   `pnpm exec vitest run <file> --maxWorkers=2` (frontend and domain) and the same with
   `--environment node` (files under `tests/server-v4/`).
9. Test stack (AGENTS.md section 8). The API runs `dist/server-v4`: after a server change run
   `pnpm run build:server-v4`, apply migrations with `node .cutover/run-migration.mjs`, restart
   `pwsh -NoProfile -File .cutover/start-api.ps1` in the background. The interface preview is
   `pwsh -NoProfile -File .cutover/run-ui-preview.ps1` (port 4180) after `pnpm run build:safe`.
   Stop the servers you started when the run ends.
10. Shell: on this machine text between backticks, `$name` and `$(...)` are mangled when a
    command goes through WSL bash, even inside single quotes or a quoted heredoc. Write and edit
    files that contain backticks or `$` with the file tools, not with `sed`, heredocs or inline
    Python. Check `git diff --stat` after every shell edit.
11. A pure function reads no clock: `now` and `today` are parameters.
12. Only one session may log in as admin on the test stack at a time: a second login revokes the
    first (this broke task E2 of the previous spec for several runs).

Test data for anything written to the test stack: declaration numbers `999000000031` to
`999000000039`, MST `0999000031`, licence codes `ZZT1`, `ZZT2`. Delete what you create; print row
counts before and after (declarations, `kpi_rule_timeline`, `kpi_rule_set_history`).

---

## Group A: the timeline

### [x] A1 Pure module `ruleTimeline.js`

- Requirements: R1. Design: section 3.
- Files: new `packages/domain/src/ruleTimeline.js`, new `packages/domain/src/ruleTimeline.d.ts`,
  new `tests/ruleTimeline.test.js`. Check how other domain modules are exported
  (`packages/domain/src/licenseReconcile.js` and its `.d.ts`) and follow the same pattern.
- Steps:
  1. One test per row of the four tables of design section 3, plus `timelinePeriods(T)` and the two
     `vietnamYmd` rows. Watch each fail.
  2. Implement the nine functions of the contract table. Plain JavaScript, JSDoc types, no imports
     outside `packages/domain/src`.
  3. `.d.ts` with `RuleTimelineEntry` (design section 2) and the nine signatures.
- Not allowed: reading the clock; mutating the input arrays; any other file.
- Done when: all rows green; the module is importable from the browser (`@/../packages/...` path the
  browser already uses for `licenseReconcile.js`) and from server-v4.
- Verify: `pnpm exec vitest run tests/ruleTimeline.test.js --maxWorkers=2`; `pnpm lint`.
- Difficulty: easy. Watch the tie rule of `normalizeRuleTimeline` and invalid dates such as
  2026-02-30.

### [x] A2 Migration 019 and the store

- Requirements: R2.1, R2.4, R2.6. Design: sections 2 and 4.1.
- Files: new `server-v4/src/migration/files/019_kpi_rule_timeline.ts`,
  `server-v4/src/migration/files/index.ts`, `server-v4/src/modules/kpi-rules/kpiRulesStore.ts`,
  `postgresKpiRulesStore.ts`, `postgresKpiRulesAsyncReader.ts`, `sqliteKpiRulesStore.ts`,
  `noopKpiRulesStore.ts`, new `tests/server-v4/kpiRuleTimeline.store.test.ts`; the migration
  registry test if one lists versions (`git grep -n "migration018" tests`).
- Steps:
  1. Tests with a fake `pg` client (follow `tests/server-v4/postgresKpiRulesStore.test.js`; new server
     test files in this spec may be `.js` like their neighbours — keep the names of design section 8
     but use the extension the folder uses):
     `appendTimelineEntry` sends the `UPDATE … superseded_at` before the `INSERT`; with no ids it
     sends only the `INSERT`; `readTimeline` maps rows to `RuleTimelineEntry` (date as yyyy-mm-dd,
     `effectiveFrom: null` for NULL) and passes them through `normalizeRuleTimeline`;
     `readCollection` carries `timeline`; the SQLite and noop stores return `timeline: []`.
  2. Migration file exactly as design section 2, registered.
  3. Store code.
- Not allowed: changing migrations 001-018; DDL at start-up; changing the history table.
- Done when: tests green; `node .cutover/run-migration.mjs` on the test stack applies 019 once and a
  second run reports nothing to apply (paste both outputs).
- Verify: `pnpm exec vitest run tests/server-v4/kpiRuleTimeline.store.test.ts --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.
- Difficulty: medium. The `DATE` column comes back from `pg` as a JS `Date` at local midnight: format
  it with its local year, month and day, not `toISOString()`.

### [x] A3 Every write that changes the rules in force records an entry

- Requirements: R2.2, R2.3, R2.5, T7, T8, T9. Design: section 4.2.
- Files: `server-v4/src/modules/kpi-rules/kpiRulesService.ts`, `kpiRuleSetMutations.ts`
  (`planDelete`), `KpiRulesController.ts`, `kpiRulesRoutes.ts`, `kpiRuleSetSchemas.ts`, new
  `tests/server-v4/kpiRuleTimeline.service.test.ts`; existing tests of `planDelete` and of the
  service that expect the old delete behaviour (update them: the behaviour change is T9).
- Test table (in-memory unit of work; dates from design section 7):

| Case | Expected |
|---|---|
| empty timeline, save of the set in force with `effectiveFrom: '2026-12-10'` | 2 entries: baseline (snapshot = version before the save, action `baseline`), entry from 2026-12-10 (snapshot = saved version, action `save`); saved set `applyFrom` = '2026-12-10' |
| then save again from '2026-12-01' | entry 2026-12-10 superseded; current: baseline, 2026-12-01 |
| save of a set that is not in force | no entry |
| `activateRuleSet('rule-x')` from '2026-12-15' | entry action `activate`, snapshot = rule-x; rule-x `applyFrom` = '2026-12-15', version and `updatedAt` unchanged |
| `createRuleSet` with `setAsDefault` | entry action `create` |
| `restoreCollection` | entry action `restore_collection` for the new set in force |
| save without `effectiveFrom`, clock 2026-12-04T17:30:00Z | entry from '2026-12-05' |
| `effectiveFrom: '2026-02-30'` | 400 `invalid_effective_from`, nothing written |
| delete the set in force | 409 `active_rule_set` "Hãy đặt bộ khác làm mặc định trước khi xóa bộ đang áp dụng.", nothing written |
| body with `timeline: [...]` | ignored |
| write fails after the rule update (store throws on `appendTimelineEntry`) | whole transaction rolled back (no rule change either) |

- Steps: one red-then-green cycle per row; the service gets the clock as a constructor parameter
  (default `() => new Date()`), like `LicenseReconcileService`.
- Not allowed: changing the reconcile callback (`runReconcileAfterSave`); writing an entry outside the
  transaction.
- Done when: table green; existing kpi-rules tests green.
- Verify: `pnpm exec vitest run tests/server-v4/kpiRuleTimeline.service.test.ts --environment node --maxWorkers=2`;
  `pnpm exec vitest run tests/server-v4 -t "kpi-rules" --environment node --maxWorkers=2` (or the list
  of kpi-rules test files from `git grep -ln KpiRulesService tests/server-v4`); `pnpm run typecheck:server-v4`.
- Difficulty: medium-hard (many write paths). Stop if a write path not listed in design 4.2 changes
  the set in force.

## Group B: reading on the server

### [x] B1 `buildReportData` scores each row with the rules of its date

- Requirements: R3.1, R3.4 (output fields). Design: section 5.2, example section 7.
- Files: `packages/domain/src/reportingLegacyMath.js`, `reportingLegacyMath.d.ts`, new
  `tests/reportingTimeline.test.js`.
- Test table (rows A and B of design section 7, one licence `ZZT1` each, set otherwise identical):

| `ruleTimeline` | `from`/`to` | Expected KPI from licences: A, B | `ruleMode` | `rulePeriodsInRange` |
|---|---|---|---|---|
| absent | none | 0.4, 0.4 | 'single' | 0 |
| baseline 0.4 + from 2026-12-10 0.5 | none | 0.4, 0.5 | 'timeline' | 2 |
| same | 2026-12-11 to 2026-12-31 | (A filtered out), 0.5 | 'timeline' | 1 |
| baseline 0.4 + from 2026-12-01 0.6 | none | 0.4, 0.6 | 'timeline' | 2 |

  Assert through the public output (staff totals or row KPI), not internals. Also: licence maps are
  built once per entry (spy on nothing; instead a test with 2 000 rows and 2 entries finishes under
  the same time budget as the absent case ±50 %, or skip this check and say so in `progress.md`).
- Not allowed: changing `computeKPI` or `computeLicenseSnapshot` signatures (T15).
- Done when: table green; every existing reporting test green.
- Verify: `pnpm exec vitest run tests/reportingTimeline.test.js --maxWorkers=2`; then the reporting
  tests (`git grep -ln buildReportData tests`).
- Difficulty: medium.

### [x] B2 Reporting service passes the timeline

- Requirements: R3.2, R3.3, R3.4, T10. Design: sections 5.1, 5.3.
- Files: `server-v4/src/modules/kpi-rules/KpiRulesRepository.ts`,
  `server-v4/src/modules/reporting/ReportingRepository.ts`, `reportingService.ts`,
  `reportingAggregateBuilder.ts`, `packages/backend-shared/src/reporting/reportingReadModels.js` if
  it forwards options, new `tests/server-v4/reportingTimeline.service.test.ts`.
- Test table: the three query rows of design 5.3 (assert what `buildReportData` receives through a
  fake repository, and the `ruleMode` of the response); a stored monthly aggregate built with
  timeline key 'a' is stale when the key is 'a,b'; timeline entries come out of the repository as
  normalised `KpiRuleSet` (an entry whose snapshot has a string `points: '0.5'` becomes 0.5 like a set).
- Done when: table green; existing reporting service tests green.
- Verify: `pnpm exec vitest run tests/server-v4/reportingTimeline.service.test.ts --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`.
- Difficulty: medium.

### [x] B3 Licence reconcile picks the rules of the declaration date

- Requirements: R4, T11. Design: section 5.4.
- Files: `server-v4/src/modules/declarations/licenseReconcileService.ts`, `licenseReconcilePlan.ts`,
  `server-v4/src/app/build-v4-app.ts` (loader), new `tests/server-v4/licenseReconcileTimeline.test.ts`.
- Test table (timeline: baseline excludes `ZZT2`, entry from 2026-12-10 excludes nothing; rows with
  source codes `ZZT1`, `ZZT2`):

| Mode | Row date | Expected excluded | Expected stamp |
|---|---|---|---|
| import | 2026-11-20 | ['ZZT2'] | baseline snapshot stamp |
| import | 2026-12-15 | [] | entry snapshot stamp |
| period | 2026-11-20 | ['ZZT2'] | baseline stamp |
| backfill | 2026-12-15 | [] | entry stamp |
| rule_change (applyFrom 2026-12-10) | 2026-11-20 | skipped before applyFrom (unchanged) | unchanged |
| import, empty timeline | 2026-11-20 | as today with the active set | active stamp |

- Not allowed: changing `licenseReconcileState`; changing the summary shape.
- Done when: table green; every existing reconcile test green.
- Verify: `pnpm exec vitest run tests/server-v4/licenseReconcileTimeline.test.ts --environment node --maxWorkers=2`;
  existing files from `git grep -ln LicenseReconcileService tests/server-v4`; `pnpm run typecheck:server-v4`.
- Difficulty: medium.

## Group C: the browser

### [x] C1 Client collection keeps the timeline; the declarations list uses it

- Requirements: R5.1, R5.2, T16. Design: section 6.1.
- Files: `src/lib/rules.js` (`normalizeCollection`, new `loadRuleTimeline`, new `rulesForRow`),
  `src/lib/rulesMutations.js` (restore must not send `timeline`),
  `src/components/dataImporter/useDataImporterRowPresentation.js`,
  `src/components/dataImporter/useDataImporterRowEditing.js`, the hook that passes `rules` to them,
  new `tests/rulesTimelineClient.test.js`; existing tests of those hooks.
- Test table: `normalizeCollection({ …, timeline: [E3, B, E2] })` keeps them ordered and each
  `rules` normalised; `rulesForRow({date:'2026-11-20'})` → baseline; `({date:'2026-12-15'})` → entry;
  `({})` with today '2026-12-20' → entry; empty timeline → fallback; card KPI of rows A and B of
  design section 7 shows 0.4 and 0.5 (through the hook's return value).
- Done when: table green; existing dataImporter and rules tests green.
- Verify: `pnpm exec vitest run tests/rulesTimelineClient.test.js --maxWorkers=2`; the dataImporter
  hook tests (`git grep -ln getCardKpiDisplay tests`); `pnpm run typecheck:frontend`.
- Difficulty: easy-medium.

### [x] C2 Save dialog asks "Áp dụng từ ngày"

- Requirements: R5.3 (impact), R6.1, R6.2, R6.5, R6.7, T13, T14. Design: sections 6.2, 6.4 (first bullet).
- Files: `src/components/rules-editor/RuleImpactDialog.jsx`,
  `src/components/rules-editor/hooks/useRulesEditorWorkflow.js`,
  `src/components/rules-editor/model/ruleImpact.js`, `model/ruleSaveMessage.js`,
  `src/components/rules-editor/RulesGeneralInfoPanel.jsx`, `rulesEditorCopy.js`,
  `src/lib/rulesMutations.js`; new `tests/ruleImpactDialogDate.test.jsx`; existing
  `tests/useRulesEditorWorkflow.test.jsx`, `tests/ruleImpact.test.js`, `tests/rulesEditor.test.jsx`.
- Test table (today 2026-12-20 with fake timers; data rows A and B of design section 7):

| Case | Expected |
|---|---|
| open the dialog | date field = 2026-12-20; confirm enabled |
| clear the date | confirm disabled |
| date 2026-12-10, draft `ZZT1 = 0.5`, empty timeline | impact: 1 row changes; text "Điểm KPI của 1 tờ khai từ 10/12/2026 đến nay sẽ thay đổi." |
| timeline baseline + from 2026-12-10, date 2026-12-01 | text "Lần lưu này thay quy tắc đang áp dụng từ 10/12/2026." |
| date 2027-01-01 | text "Quy tắc mới bắt đầu tính từ 01/01/2027; trước ngày đó giữ quy tắc hiện tại." and 0 rows change |
| confirm | `saveRules` called with `effectiveFrom: '2026-12-10'`; message ends "Áp dụng từ 10/12/2026." |
| `summarizeRuleImpact` with two rule objects | same output as today (existing tests unchanged) |
| "Thông tin chung" for the set in force, timeline baseline + from 2026-12-10 | "Đang áp dụng từ 10/12/2026", no date input |

- Not allowed: changing the impact tables' layout; a new date picker dependency.
- Done when: table green; UI review of `kpi-ui-craft` section 11 for the touched files noted in
  `progress.md`.
- Verify: `pnpm exec vitest run tests/ruleImpactDialogDate.test.jsx tests/useRulesEditorWorkflow.test.jsx tests/ruleImpact.test.js tests/rulesEditor.test.jsx --maxWorkers=2`;
  `pnpm lint`; `pnpm run typecheck:frontend`.
- Difficulty: medium-hard (state of the dialog, derived impact).

### [x] C3 "Đặt mặc định", restore, import, "Khôi phục toàn bộ", "Xóa"

- Requirements: R6.3, R6.4, R6.6, R5.3 (simulation, "Thử tính điểm"). Design: sections 6.3, 6.4.
- Files: `useRulesEditorWorkflow.js`, new `src/components/rules-editor/RuleEffectiveDateDialog.jsx`,
  `src/components/RulesEditor.tsx`, `src/components/rules-editor/hooks/useRulesTestWorkspace.js`,
  `src/lib/rulesMutations.js` (`setDefaultRule`, `restoreRuleVersion`, `restoreRuleCollection` send
  `effectiveFrom`), `rulesEditorCopy.js`; new `tests/ruleEffectiveDateDialog.test.jsx`; existing
  workflow and editor tests.
- Test table: "Đặt mặc định" opens the impact dialog and sends `effectiveFrom`; restore of a version
  of the set in force asks the date and sends it; restore of a version of another set does not ask;
  "Khôi phục toàn bộ" asks the date; "Xóa" is disabled on the set in force with the title text of
  design 6.3; simulation "điểm hiện tại" of rows A and B with timeline baseline `ZZT1` 0.4 + from
  2026-12-10 `ZZT1` 0.5: the licence part is 0.9 (build the two rule sets so every other point is
  0, then the total is 0.9).
- Done when: table green.
- Verify: `pnpm exec vitest run tests/ruleEffectiveDateDialog.test.jsx tests/useRulesEditorWorkflow.test.jsx tests/rulesEditor.test.jsx tests/rulesEditor.controls.test.jsx --maxWorkers=2`;
  the v4 save-path hook tests (`tests/v4SavePaths.*.hooks.test.jsx`); `pnpm lint`; `pnpm run typecheck:frontend`.
- Difficulty: medium.

### [x] C4 "Lịch áp dụng" and the report viewer label

- Requirements: R7. Design: section 6.5.
- Files: new `src/components/rules-editor/model/ruleTimelineRows.js`,
  `src/components/rules-editor/RulesHistoryPanel.jsx`, `rulesEditorCopy.js`,
  `src/components/reporting/ReportingPanels.tsx`; new `tests/ruleTimelineRows.test.js`; the report
  viewer test that renders the rule selector.
- Test table: `timelinePeriods(T)` of design section 3 → display rows newest first: "Từ 01/01/2027 ·
  nay", "Từ 10/12/2026 đến 31/12/2026", "Từ đầu đến 09/12/2026"; empty timeline → no section; active
  option label ends with " (theo ngày tờ khai)".
- Done when: table green; screenshot of the history panel on the preview opened and looked at.
- Verify: `pnpm exec vitest run tests/ruleTimelineRows.test.js --maxWorkers=2` and the touched
  component tests; `pnpm lint`; `pnpm run typecheck:frontend`.
- Difficulty: easy.

## Group D: acceptance and finish

### [x] D1 API acceptance on the test stack

- Requirements: R8.3. Design: section 7.
- Files: new `.cutover/accept-rule-timeline-api.mjs` (pattern: `.cutover/accept-kpi-reconcile-api.mjs`).
- Steps: build the server, migrate, start the API (rule 9). The script: prints counts; records the
  active set JSON and the current timeline rows; inserts declarations A (`999000000031`, 2026-11-20)
  and B (`999000000032`, 2026-12-15) with `ZZT1`; runs save 1 and save 2 of design section 7 through
  the API; checks after each: timeline rows (baseline appears once), report KPI of A and B, the
  superseded flag; checks delete of the set in force answers 409; then cleans up: deletes A and B, the
  timeline rows it created (SQL, test stack only) and restores the set JSON it recorded; prints counts.
- Done when: script prints `ok: true` with counts before = after.
- Verify: `node .cutover/accept-rule-timeline-api.mjs` (paste the last 20 lines).
- Difficulty: medium.

### [ ] D2 Browser acceptance

- Requirements: R8.3, R6, R7. Design: section 7.
- Files: new `.cutover/accept-rule-timeline-ui.mjs` (pattern: `.cutover/accept-kpi-reconcile-ui.mjs`).
- Steps: Playwright, 1 worker, one admin session (rule 12). Same data as D1; walk: edit mode, change
  `ZZT1`, "Lưu", dialog date and warnings, confirm, message, "Thông tin chung" line, "Lịch áp dụng",
  declarations list KPI of A and B equals the report; screenshots to `.tmp/test-runs/`. Clean up as
  in D1.
- Done when: all checks PASS; screenshots opened and looked at.
- Verify: `node .cutover/accept-rule-timeline-ui.mjs`.
- Difficulty: medium (timing of dialogs; reuse the waits of the previous spec's script).

### [ ] D3 Final gates and bookkeeping

- Steps: `pnpm lint`; both typechecks; `pnpm test:safe:all`; then `pnpm run build:safe` (never at the
  same time); D1 again; open a bead for the lock date of requirements section 4 (P3); close
  `cng-ot2n`; update `task.md`, `docs/open-backlog.md`; `pnpm bd:check`; write the go-live order in
  `progress.md`: apply migration 019, deploy, nothing else (the baseline is written by the first save,
  T4); report to Lan.
- Done when: every gate green with output pasted in `progress.md`.

## Order

A1 → A2 → A3 → B1 → B2 → B3 → C1 → C2 → C3 → C4 → D1 → D2 → D3.
B1 needs only A1; C1 needs A1 and A2 (collection shape). Do not reorder without a note in `progress.md`.
