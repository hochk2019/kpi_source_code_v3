# Tasks: KPI reconcile on the server and the "Quy tắc KPI" screen

> **Status 2026-12-02: A1 to D5 done; D6 to D9 added after Lan tried the screen (R8).**
> Written 2026-12-01. Epic bead `cng-6y3v`. Bug `cng-elb1` (413 on
> "Lưu chỉnh sửa") is already fixed and is not part of these tasks.

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`requirements.md`, `design.md`, `progress.md`, then the task. For tasks of groups C and D also read
`.devin/skills/kpi-ui-craft/SKILL.md`.

## Rules for every task

1. One task = one bead = one local commit (if the prompt that started the run allows local
   commits; otherwise leave the work uncommitted and say so). Follow the order at the end. Finish
   a task completely (rule 6) before the next one.
2. Before editing an existing function: list its callers and the tests that call or mock it
   (`pnpm codegraph:sync`, then `pnpm exec codegraph callers <symbol>`; cross-check with
   `git grep -n`). A changed signature changes every caller and every mock in the same task.
3. Test first. Where a task has a test table, each row is one red-then-green cycle. Expected
   values come from the tables of `design.md`, never from the code under test.
4. Never: push; `--no-verify`; `--amend` after a failed hook; `git stash`, `git worktree`,
   `git reset --hard`, `git clean`; edit a file under `server-v4/src/migration/files/` other than
   the new `018_*` and `index.ts`; touch `data/storage.sqlite`, production, the real ECUS database
   or the Docker stack `congno-*`; add a dependency; skip or delete a test to get green (the tests
   of deleted code, named in tasks C2 and D5, are the only exception); print secrets.
5. Stop and ask Lan (in Vietnamese, 2-3 options, a recommendation) only when: a "Stop if" is hit;
   a file or symbol named in the task does not exist; a test outside the task fails and the cause
   is not your change and is not small; three fix attempts on one problem have failed; a visible
   product choice is not covered by the spec. Everything else: decide, note it in `progress.md`,
   continue.
6. A task is finished only when: steps done; its tests green; every "Verify" command run now and
   its last lines pasted into `progress.md`; the task ticked here; the bead closed (create it
   first: `bd create "kpi-reconcile <task id> <short title>" -t task -p 2 --parent cng-6y3v`, no
   parentheses in titles); `task.md` updated (5 lines Done / Verify / Risk / Decision / Next);
   `docs/open-backlog.md` reconciled; `pnpm bd:check` OK; then the commit of rule 1.
7. Commit: stage only the files of the task with `git add -- <paths>`; never `git add -A`; never
   stage `.gitignore`, `data/storage.sqlite`, `.devin/config.local.json`, `.tmp/`. Message in the
   style of `git log --oneline -8`, saying why.
8. Heavy runs (AGENTS.md section 3): one at a time; full suites only through `pnpm test:safe:all`;
   builds only through `pnpm run build:safe`. Single test files:
   `pnpm exec vitest run <file> --maxWorkers=2` (frontend) and the same with `--environment node`
   (files under `tests/server-v4/`).
9. Test stack (AGENTS.md section 8). The API runs `dist/server-v4`: after a server change run
   `pnpm run build:server-v4`, apply migrations with `node .cutover/run-migration.mjs`, restart
   `pwsh -NoProfile -File .cutover/start-api.ps1` in the background, and start
   `pwsh -NoProfile -File .cutover/start-forward.ps1` (port 5000). The interface preview is
   `pwsh -NoProfile -File .cutover/run-ui-preview.ps1` (port 4180) after `pnpm run build:safe`.
   Stop the servers you started when the run ends.
10. Shell: on this machine text between backticks, `$name` and `$(...)` are mangled when a
    command goes through WSL bash, even inside single quotes or a quoted heredoc. Write and edit
    files that contain backticks or `$` with the file tools, not with `sed` or heredocs. A `sed`
    that inserted one line once duplicated it on every line of a file: check `git diff --stat`
    after every shell edit.
11. A pure function reads no clock: `now` and `today` are parameters.

Test data for anything written to the test stack: declaration numbers `999000000011` to
`999000000019`, MST `0999000021`, licence codes `ZZT1`, `ZZT2`. Delete what you create; print row
counts before and after.

---

## Group A: rules and database

- [x] **A1 Pure reconcile rules** (R1.1, R1.2, T1). Difficulty LOW.
  - Files: create `packages/domain/src/licenseReconcile.js` and `licenseReconcile.d.ts`; edit
    `packages/domain/src/index.js` and `index.d.ts` (add the export line like the neighbours);
    create `tests/licenseReconcile.test.js`.
  - Steps:
    1. Signatures of `design.md` section 3.
    2. `ruleStampOf`: `''` when `ruleSet?.id` is empty, else `id + '@' + (updatedAt || '')`.
    3. `reconcileLicenseCodes` exactly as 3.1 (delegate to `computeLicenseSnapshot`).
    4. `applyLicenseReconcileToRecord` (3.2) and `licenseReconcileState` (3.3).
  - Not allowed: changing `licenseSummary.js` in this task; importing anything but
    `./licenseSummary.js`; reading the clock.
  - Tests: every row of tables 3.1 (9 rows) and 3.3 (11 rows), plus:

    | Input | Expected |
    |---|---|
    | `ruleStampOf({ id: 'r', updatedAt: '2026-12-01T00:00:00.000Z' })` | `'r@2026-12-01T00:00:00.000Z'` |
    | `ruleStampOf(null)`, `ruleStampOf({})` | `''` |
    | `applyLicenseReconcileToRecord({ licenses: 2 }, { sourceCodes: ['A','B'], includedCodes: ['B'], excludedCodes: ['A'] })` | `licenses`, `license_count`, `so_luong_gp`, `licenseManualCount` all 1; `licenseCodes` `['B']`; `licenseExcludedCodes` `['A']`; `licenseSourceCodes` `['A','B']` |
    | same with `sourceCodes: []` | the input record, unchanged (deep equal) |
    | for 50 random subsets of `['AA01','BB02','CC03','DD04']`: `reconcileLicenseCodes(...).excludedCodes` | equals `computeLicenseSnapshot({ licenseSourceCodes: subset, agency: 'HQ Bac Ninh' }, rules).excludedCodes` (R1.2; use a fixed seed) |

  - Done when: all tests green; `git grep -n "Date.now\|new Date()" packages/domain/src/licenseReconcile.js` prints nothing.
  - Verify: `pnpm exec vitest run tests/licenseReconcile.test.js --maxWorkers=2`;
    `pnpm run typecheck:frontend`; `pnpm run typecheck:server-v4`.

- [x] **A2 Stamped rows are trusted, in all three KPI paths** (R1.4, R1.5). Difficulty HIGH: this
  touches the KPI math; go slowly. The fallback bug F3 is **already fixed** (2026-12-01,
  `tests/licenseSnapshotAllExcluded.test.js`); do not redo it and do not change that test.
  - Files: edit `packages/domain/src/licenseSummary.js`,
    `packages/domain/src/reportingKpiComputation.js`, `src/lib/rules.js`,
    `packages/domain/src/reportingLegacyMath.js` (only if `sanitizeRow` drops `licenseReconciled`);
    create `tests/licenseStampedRows.test.js`.
  - Steps:
    1. Write the tests of table 3.4 (7 rows x the implementations each row names) and the
       report-path tests of rows 5 and 6 (design 3.4, last paragraph). Rows 1, 2, 3, 4 and 7 must
       be green before any code change (they describe today's behaviour); rows 5 and 6 must fail.
    2. `licenseSummary.js`: change 1 of design 3.4 only (stamped rows skip the rule block).
    3. `reportingKpiComputation.js` and `src/lib/rules.js`: the stamped-row rule of design 3.4 in
       `computeKPI`. In `resolveLicenseSource` of each file, a stamped row with an empty
       `licenseCodes` and a non-empty `licenseSourceCodes` returns `{ codes: [], directCount: null }`.
    4. Run `node .cutover/measure-license-fallback.mjs` on the test stack (it exists; read-only):
       "TONG dong dem thua" must be 0. Paste the output.
  - Not allowed: changing `src/lib/importer.js`; changing how points per code, base, items, tiers
    or C/O are computed; merging the implementations; changing the count rule at the end of
    `computeLicenseSnapshot`; changing a test expectation outside the files of this task.
  - Stop if: a test outside this task fails. An unstamped row must compute exactly as before
    this task; a failure means the change leaked to unstamped rows.
  - Done when: table 3.4 green in all named implementations; the measure output is in
    `progress.md`.
  - Verify: `pnpm exec vitest run tests/licenseStampedRows.test.js tests/licenseSnapshotAllExcluded.test.js tests/licenseReconcile.test.js tests/rules.test.js tests/reportingRuleSelection.test.js --maxWorkers=2`;
    `pnpm test:safe` (frontend group) and `pnpm test:safe:server`; `pnpm lint`.

- [x] **A3 Migration 018 and reading the stamp** (R2.1, R2.2). Difficulty MEDIUM.
  - Files: create `server-v4/src/migration/files/018_declaration_license_reconcile.ts`; edit
    `server-v4/src/migration/files/index.ts`, `tests/server-v4/migrationFiles.test.ts`,
    `server-v4/src/modules/declarations/postgresDeclarationAsyncReader.ts`, its test
    `tests/server-v4/postgresDeclarationAsyncReader.test.js` (find the real name with
    `git grep -ln postgresDeclarationAsyncReader tests`).
  - Steps:
    1. Copy the layout of `016_mst_assignment_periods.ts`; `up` and `down` are exactly the SQL of
       design section 2. Register in `index.ts`. Extend the migration test like 016/017 are covered.
    2. Reader: design 4.5, first paragraph (SELECT, GROUP BY, mapping of the three fields).
    3. `pnpm run build:server-v4`; `node .cutover/run-migration.mjs` twice (second run: nothing to
       apply, no error); restart the API.
  - Not allowed: editing migrations 001-017; changing existing rows.
  - Tests: reader test: a row with `license_rule_stamp: 'r@1'` maps to `licenseRuleStamp: 'r@1'`,
    `licenseReconciled: true`; `null` maps to `''` and `false`.
  - Done when: on the test stack
    `SELECT column_name FROM information_schema.columns WHERE table_name = 'declarations' AND column_name LIKE 'license_r%'`
    lists both columns (run it with `.cutover/probe-schema.mjs` or a small script; paste the
    output); `GET /api/v4/declarations/imports/search?page=1&pageSize=1` returns a row that has the
    key `licenseRuleStamp`.
  - Verify: `pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js --environment node --maxWorkers=2`;
    the reader test; `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.

## Group B: the server reconciles

- [x] **B1 Classification** (R2.4, L3, T4, T6). Difficulty LOW.
  - Files: create `server-v4/src/modules/declarations/licenseReconcilePlan.ts`,
    `tests/server-v4/licenseReconcilePlan.test.js`.
  - Steps: types and `classifyLicenseReconcile` of design 4.1. Import the pure functions with the
    relative path style of `server-v4/src/modules/auth/authService.ts`
    (`'../../../../packages/domain/src/licenseReconcile.js'`).
  - Tests: the 13 rows of table 4.1, plus: counts add up to the number of candidates for a mixed
    list of 20; `willChange` keeps the input order.
  - Verify: `pnpm exec vitest run tests/server-v4/licenseReconcilePlan.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`.

- [x] **B2 Store, service, routes** (R2.3, R4, T5). Difficulty HIGH.
  - Files: create `postgresLicenseReconcileStore.ts`, `licenseReconcileService.ts`,
    `licenseReconcileRoutes.ts`, `importLicenseRules.ts` in `server-v4/src/modules/declarations/`;
    edit `declarationsRoutes.ts`, `server-v4/src/app/build-v4-app.ts`; create
    `tests/server-v4/postgresLicenseReconcileStore.test.js`,
    `tests/server-v4/licenseReconcileService.test.js`,
    `tests/server-v4/licenseReconcileRoutes.test.js`.
  - Steps: design 4.2, 4.3, 4.4 in that order (store with its fake-pool tests, then service with
    a fake store, then routes). Mount the router before `'/:declarationId/events'`. Wiring: new
    options `licenseReconcileStore` and `kpiRulesReader` on the declarations router, passed in
    `build-v4-app.ts` where `mstAssignmentsReader` is passed; in SQLite mode pass nothing and the
    routes answer 501.
  - Not allowed: changing existing routes; reading every declaration into memory (pages of 500);
    writing outside a transaction.
  - Tests:

    | Case | Expected |
    |---|---|
    | store `applyChanges` with 2 changes and 1 stamp | one transaction; codes UPDATE, declarations UPDATE (text contains `reviewed = FALSE`), 2 event inserts with `event_type` `license_reconcile`; returns `{ changed: 2, stamped: 1 }` |
    | store: second statement rejects | `ROLLBACK` issued, error thrown |
    | service `preview`, 1,200 candidates | `readCandidates` called 3 times with `afterId` of the last row of the previous page; counts add up to 1,200; `sample` has at most 200 |
    | service `apply`, `expectedWillChange` 5, plan has 6 | throws 409 `preview_stale`, `applyChanges` never called |
    | service `reconcileKeys`, store throws | resolves with `failed` a Vietnamese sentence, no throw |
    | service, `rules.load()` returns null | `preview`/`apply` throw 409 `no_rule_set`; `reconcileKeys` resolves with the sentence of R3.5 |
    | route preview, no session | 401; guest session | 401 |
    | route preview, user without `importEdit` | 403 |
    | route apply `mode: 'backfill'`, user with `importEdit` only | 403 |
    | route preview, `from: '2026-13-01'` | 400 |
    | route preview, SQLite mode | 501 `not_supported` |
    | route preview, valid | 200 with `summary`, `sample`, `willChange` |

  - Done when: on the test stack, `POST /api/v4/declarations/reconcile/preview` with `{}` as admin
    returns 200 and counts whose sum equals `SELECT count(*) FROM declarations WHERE deleted_at IS NULL`
    (paste both numbers).
  - Verify: the three test files with `--environment node`; `pnpm run typecheck:server-v4`;
    `pnpm run lint:server-v4`.

- [x] **B3 Imports reconcile by themselves** (R3.1, R3.2, R3.5). Difficulty MEDIUM.
  - Files: edit `declarationsImportPlan.ts`, `declarationsImportService.ts`,
    `declarationsFileImportService.ts`, `declarationsRoutes.ts`,
    `server-v4/src/app/legacyCompatRoutes.ts` (only if it constructs the service positionally and
    needs the new last argument as `undefined`); edit `tests/server-v4/declarationsImportPlan.test.ts`
    and the service tests found with `git grep -ln "commitEcusImport\|DeclarationsFileImportService" tests`.
  - Steps: design 5.1, then 5.2.
  - Not allowed: changing `mergeDeclarationRows`; reconciling existing rows inside the plan;
    letting a reconcile error fail a commit.
  - Tests:

    | Case | Expected |
    |---|---|
    | plan, new row with source `['AA01','CC03']`, rules exclude `AA01` | commit entry and preview row: `licenseExcludedCodes` `['AA01']`, `licenseCodes` `['CC03']`, `license_count` 1 |
    | plan, same row, no `licenseRules` dependency | as today (`licenseExcludedCodes` `[]`, count 2) |
    | plan, `licenseRules.load()` rejects | as today, no throw |
    | plan, existing row with the same raw data | `unchanged` as today (the count of `unchanged` in the existing tests does not move) |
    | service commit with 3 entries | `reconcileKeys` called once with the 3 keys and `mode: 'import'`; response has `licenseReconcile` |
    | service commit, `reconcileKeys` resolves `{ failed: '...' }` | commit response still 200 with `imported`, and `licenseReconcile.failed` set |
    | service without the dependency | `licenseReconcile: null` |

  - Done when: on the test stack an Excel commit (use the request shape of
    `.cutover/accept-import.mjs`) of declaration `999000000011` with codes `ZZT1,ZZT2`, after adding
    `ZZT1` to the excluded codes of the active set, stores `is_excluded = true` for `ZZT1`,
    `license_count = 1` and a stamp; then delete the declaration and restore the rule set. Paste
    the three values.
  - Verify: `pnpm exec vitest run tests/server-v4/declarationsImportPlan.test.ts <service test files> --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`; `pnpm test:safe:server`.

- [x] **B4 Saving the active rule set reconciles** (R3.3, F5). Difficulty MEDIUM.
  - Files: edit `server-v4/src/modules/kpi-rules/kpiRulesService.ts`, `kpiRulesRoutes.ts`,
    `KpiRulesController.ts`, `server-v4/src/app/build-v4-app.ts`; edit
    `tests/server-v4/kpiRulesService.test.js`, `tests/server-v4/postgresKpiRulesRoute.test.js`.
  - Steps: design 5.3 (callback after commit, then the preview route).
  - Tests:

    | Case | Expected |
    |---|---|
    | `saveSet` of the active set | callback called once after the write; response `licenseReconcile` = its result |
    | `saveSet` of another set | callback not called; `licenseReconcile: null` |
    | `activate` | callback called once |
    | callback rejects | save still succeeds; `licenseReconcile.failed` is a Vietnamese sentence |
    | `POST /sets/:ruleId/reconcile-preview` with a draft | 200, uses the draft's `applyFrom`; no write (store `applyChanges` never called) |
    | same without the permission to edit rules | 403 |

  - Verify: the two test files with `--environment node`; `pnpm run typecheck:server-v4`.

- [x] **B5 Edits by hand are marked** (R3.4, T4). Difficulty LOW.
  - Files: edit `server-v4/src/modules/declarations/postgresDeclarationsStore.ts`,
    `tests/server-v4/postgresDeclarationsStore.test.js` (find the real name with `git grep`).
  - Steps: design 5.4.
  - Tests: patch with `licenses: 3` → the UPDATE carries `license_rule_stamp = 'manual'`; patch
    with only `nhan_vien` → the stamp is not written.
  - Verify: the store test; `tests/server-v4/postgresDeclarationsRoute.test.js`; typecheck.

## Group C: the declarations list

- [x] **C1 State column, filter, card** (R5.1, R5.5). Difficulty MEDIUM.
  - Files: design section 6.1 (new `reconcile/reconcileState.js`, `ReconcileStateBadge.jsx`,
    `reconcileCopy.js`; edits named there); `packages/domain/src/declSearch.js` and
    `server-v4/src/modules/declarations/declarationsController.ts` (design 4.5, last two
    paragraphs); tests `tests/reconcileState.test.js`, `tests/reconcileStateBadge.test.jsx`, and new
    cases in `tests/useDataImporterSessionController.test.jsx`,
    `tests/useDataImporterSavedSession.test.jsx`, `tests/importWorkspace.listTab.test.tsx`, the
    declSearch test file.
  - Steps:
    1. Server: state on search rows and the `needsReconcile` filter. In `filterDeclRows` use
       `(context.reconcileStateOf ? context.reconcileStateOf(row) : row.licenseReconcileState) === 'stale'`.
    2. Browser: `rowReconcileState`, badge, column, filter state from the URL, chip, card.
  - Tests:

    | Case | Expected |
    |---|---|
    | URL `?needsReconcile=1` | controller starts with `filterNeedsReconcile` true |
    | `loadSavedRows({ preserveFilters: true })` | filter stays true; without the option it is reset |
    | badge for each of the 5 states and for a row without the field | the text and `title` of table 6.1; nothing for the last |
    | `rowReconcileState` with a row that has `licenseReconcileState: 'current'` | `'current'` without calling the pure function |
    | cache row: source 2 codes, stamp `''` | `'stale'` |
    | server search `needsReconcile=1` over 3 rows (stale, current, none) | 1 row |
    | card | hidden when no row is stale; shows the count and toggles the filter |
    | guest | column and filter visible, no tool |

  - Verify: the test files; `pnpm run typecheck:frontend`; `pnpm lint`; the declSearch and
    controller tests with their environments.

- [x] **C2 Tool "Đối chiếu lại kỳ này"; the browser reconcile is removed** (R5.2, R5.4, T8, F9).
  Difficulty MEDIUM.
  - Files: design 6.2 and 6.4.
  - Steps:
    1. `licenseReconcileApi.js` with tests (URL, method, body, error shape).
    2. `ReconcileDialog.jsx` with every state of 6.2; text in `reconcileCopy.js`.
    3. Menu item; reload with `preserveFilters: true` after success.
    4. Deletion of 6.4 (list the readers first; paste the list into `progress.md`).
    5. F9.
  - Tests:

    | Case | Expected |
    |---|---|
    | open | preview requested once with the range of the list; counts shown |
    | `willChange` 0 and `stamped` 0 | "Tất cả tờ khai trong kỳ đã được đối chiếu." and only "Đóng" |
    | tick the checkbox | second preview with `includeManual: true` |
    | click the primary button | `applyReconcile` called with `expectedWillChange` of the preview; toast only after it resolves; list reloaded |
    | apply rejects 409 `preview_stale` | sentence shown, preview requested again, dialog stays open |
    | apply rejects 500 | sentence shown, "Thử lại", no toast, no reload |
    | read-only user | menu item absent |
    | no pending edit | "Lưu chỉnh sửa" disabled |

  - Done when: `git grep -n "useDataImporterLicenseExclusions\|handleAutoApplyLicenseExclusion\|Đối chiếu KPI tự động" -- src tests`
    prints nothing.
  - Verify: the new tests; `pnpm test:safe`; `pnpm run typecheck:frontend`; `pnpm lint`.

- [x] **C3 Wizard result line** (R5.3). Difficulty LOW.
  - Files: `src/components/importWorkspace/importWizard/ImportResultPanel.tsx`, its test; the type
    of the commit result in `src/components/importWorkspace/` (find with
    `git grep -n "mstRegistration" src`: add `licenseReconcile` beside it).
  - Tests: summary with `changed: 4, stamped: 6, alreadyCurrent: 0` → "Giấy phép: đã đối chiếu 10 tờ
    khai, 4 tờ đổi số giấy phép."; with `failed` → the warning sentence of 6.3; without the field →
    no line.
  - Verify: the test file; typecheck; lint.

## Group D: the "Quy tắc KPI" screen

Before D1: open the screen at 1440 and 390, light and dark, and save "before" screenshots into
`.tmp/kpi-rules/before/`. Tick the checklist of design 7.1 ("before") in `progress.md`.

- [x] **D1 Pure models** (R6.3, R6.4, R6.8). Difficulty LOW.
  - Files: create `src/components/rules-editor/model/ruleDiff.js`, `ruleImpact.js`,
    `ruleWarnings.js`; tests `tests/ruleDiff.test.js`, `tests/ruleImpact.test.js`,
    `tests/ruleWarnings.test.js`.
  - Steps and tests: design 7.3 (every bullet named there is a test).
  - Verify: the three test files; lint.

- [x] **D2 Layout: rule set list, general info, groups table** (R6.1, R6.2, R6.6, R6.10).
  Difficulty MEDIUM.
  - Files: `RulesEditor.tsx`, `RuleSetList.jsx`, `RulesGeneralInfoPanel.jsx`,
    `RuleGroupsTable.jsx`, `rulesEditorCopy.js`, `controls/*` (tokens); tests for the new parts;
    update `tests/rulesEditor.test.jsx`, `tests/rulesGeneralInfoPanel.test.jsx`.
  - Steps: design 7.2. Keep `useRulesConfigState` handlers (`handleCodesChange`,
    `handleGroupNumber`). The date field shows dd/mm/yyyy and stores yyyy-mm-dd (use the date input
    the app already has: `git grep -n "type=\"date\"" src/components | head`).
  - Tests: selecting a set calls `handleSelectTab`; "Thêm bộ quy tắc" calls `handleAddRule`; a
    base-points input calls `handleGroupNumber(groupKey, 'base', value)`; the badge "Đang áp dụng"
    is on the active set; read-only: every input disabled; at a 390px container the list is a
    `select`.
  - Verify: the tests; typecheck; lint;
    `git grep -nE "bg-(white|gray|blue|slate)|text-(gray|blue|slate)|backdrop-blur|transition-all" -- src/components/RulesEditor.tsx src/components/rules-editor/RuleSetList.jsx src/components/rules-editor/RulesGeneralInfoPanel.jsx src/components/rules-editor/RuleGroupsTable.jsx`
    prints nothing.

- [x] **D3 Licence and C/O sections** (R6.1, R6.7). Difficulty MEDIUM.
  - Files: `RuleLicenseSection.jsx`, `RuleBonusSection.jsx`, `controls/LicensePointTable.jsx`,
    `controls/AgencyExcludeEditor.jsx`, `controls/CodeMultiSelect.jsx` (tokens); tests.
  - Steps: move the editing parts of `ConfigLicenseCard` and `ConfigBonusCard`
    (`RulesConfigTabsPanel.jsx`) into the sections, always editable (no pencil toggle). The count
    line of R6.7: number of rows of `getData()` with `licenseExcludedCodes.length > 0`, link
    `?tab=import&importTab=list` (no new filter is needed).
  - Tests: changing the excluded codes calls `handleLicenseChange` with the new list and keeps the
    agencies; toggling C/O calls `updateRule` with `bonuses.co.enabled`; the count line shows the
    number and the link.
  - Verify: tests; typecheck; lint; the grep of D2 on the files of this task.

- [x] **D4 Save bar, changes dialog, impact dialog, real save message** (R6.3, R6.4, R6.5, F5).
  Difficulty HIGH.
  - Files: `RuleSaveBar.jsx`, `RuleChangesDialog.jsx`, `RuleImpactDialog.jsx`,
    `hooks/useRulesEditorWorkflow.js`, `src/lib/rulesMutations.js`, `src/lib/rulesApi.js`; tests
    `tests/useRulesEditorWorkflow.test.jsx`, `tests/rulesApi.test.js`, new dialog tests.
  - Steps: design 7.4. List the callers of `saveRules` and of the `recalcFrom` option first.
  - Tests:

    | Case | Expected |
    |---|---|
    | 0 changes | bar shows "Chưa có thay đổi"; "Lưu" disabled |
    | 3 changed fields | "3 thay đổi chưa lưu"; "Xem thay đổi" lists the 3 labels with before and after |
    | save active set | impact dialog opens; `previewReconcile` called with the draft; "Lưu và áp dụng" calls `saveRules` once |
    | preview request fails | the sentence "Chưa xem trước được phần đối chiếu: …" and saving still possible |
    | server response `licenseReconcile: { changed: 4, stamped: 6, alreadyCurrent: 20, failed: null }`, applyFrom `2026-11-01` | alert "Đã lưu bộ quy tắc Rule v2. Đã đối chiếu lại 30 tờ khai từ 01/11/2026, 4 tờ đổi số giấy phép." |
    | `failed: 'Mất kết nối cơ sở dữ liệu.'` | the third message of table 7.4 |
    | not active set | no dialog; "Đã lưu bộ quy tắc <tên>." |
    | save rejects | draft kept, the server sentence shown, no success text |
    | leave with unsaved changes | confirm "Bỏ 3 thay đổi chưa lưu?" |

  - Done when: `git grep -n "recalcFrom\|applyNow\|tính lại KPI từ" -- src tests` prints nothing.
  - Verify: tests; `pnpm test:safe`; typecheck; lint.

- [x] **D5 Warnings, history comparison, removal of the old panels** (R6.8, R6.9, R6.10, R6.11).
  Difficulty MEDIUM.
  - Files: `RulesEditor.tsx` (warnings list), `RulesHistoryPanel.jsx`,
    `RulesTestWorkspacePanel.jsx` (tokens only); delete `RulesConfigTabsPanel.jsx`,
    `RulesSimulationPanel.jsx`, `RulesApplyActionsPanel.jsx`,
    `tests/rulesEditorConfigTabsPanel.test.jsx`, `tests/rulesEditorSimulationPanel.test.jsx`,
    `tests/rulesApplyActionsPanel.test.jsx` after checking that each feature they tested has a
    test in D2 to D4 (write the mapping old test → new test in `progress.md`).
  - Tests: warnings render the four messages of 7.3; "So với bản trước" opens the dialog with the
    diff of two entries and is absent on the oldest entry; guest: no enabled write control.
  - Done when: checklist 7.1 ticked "after" in `progress.md`; the grep of D2 on
    `src/components/RulesEditor.tsx src/components/rules-editor` prints nothing; every `data-testid`
    of `git show HEAD~N:src/components/rules-editor/` (list them before deleting) still exists.
  - Verify: `pnpm test:safe`; typecheck; lint; `pnpm run build:safe`.

## Group D, second pass (R8, design 7.6)

Added 2026-12-02 after Lan tried the screen. Read `requirements.md` R8 (the table F10 to F14) and
`design.md` 7.6 first. Rules for every task apply. Before D6: run
`node .cutover/measure-kpi-rules-height.mjs` and note the numbers in `progress.md` (reference
2026-12-02: `contentScrollHeight` 1372, `groupsHeight` 364, `licenseHeight` 599).

- [x] **D6 Licence codes and agencies can be searched; the cursor stays** (R8.1 to R8.4, F10, F11).
  Difficulty MEDIUM.
  - Files: create `src/components/rules-editor/model/optionSearch.js`,
    `src/components/rules-editor/controls/OptionCombobox.jsx`; edit `controls/LicenseCodeInput.jsx`,
    `controls/AgencyInput.jsx`, `controls/LicensePointTable.jsx`, `controls/AgencyExcludeEditor.jsx`,
    `hooks/useRulesConfigState.js`, `model/ruleWarnings.js`, `RulesEditor.tsx`,
    `RuleLicenseSection.jsx`; tests: create `tests/optionSearch.test.js`,
    `tests/optionCombobox.test.jsx`; update `tests/rulesEditor.controls.test.jsx` (the two tests
    that look for `datalist`), `tests/ruleWarnings.test.js`, `tests/ruleLicenseSection.test.jsx`.
  - Steps:
    1. Bug first (rule 3): a test in `tests/rulesEditor.controls.test.jsx` that renders
       `LicensePointTable` with one row in a stateful wrapper, keeps a reference to the points
       input, changes the code of the row, and expects the points input to be the same DOM node;
       the same for `AgencyExcludeEditor` (reference: the trigger of the codes picker, change the
       agency). Both fail today. Fix: `key={index}`.
    2. `optionSearch.js` with its test table.
    3. `OptionCombobox.jsx` (design 7.6), then `LicenseCodeInput` and `AgencyInput` on top of it.
       `LicensePointTable` passes `excludeValues` = the codes of the other rows.
    4. `useRulesConfigState.js`: `keywords` and `hint` on catalogue entries; `systemAgencyKeys`.
       List the callers of the hook first; its other return values do not change.
    5. `ruleWarnings.js`: third argument and kind `agency_unknown`; `RulesEditor.tsx` passes
       `systemAgencyKeys`.
  - Not allowed: a new server route; a dependency; changing how the rule matches agencies;
    removing free text.
  - Tests:

    | Case | Expected |
    |---|---|
    | `filterOptions([ZB02, ZN02, HDGC], 'zb')` | `[ZB02]` |
    | `filterOptions(options, '')` | all options, same order |
    | agency `{ value: 'G&B', keywords: ['Công ty Giao nhận G&B', '0101234567'] }`, query `'giao nhan'` | matches |
    | same, query `'0101'` | matches |
    | query `'xyz'` | `[]` |
    | `foldText('Đại Lý Hải Quan')` | `'dai ly hai quan'` |
    | combobox: open, type `zn` | only `ZN02` is listed, with "2 tờ" when `count` is 2 |
    | click `ZN02` | `onChange('ZN02')`, list closed |
    | type `zz99`, no match | first row `Thêm mã "ZZ99"`; click → `onChange('ZZ99')` |
    | `excludeValues: ['ZB02']` | `ZB02` is not listed |
    | agency combobox: type `giao nhan` | row "G&B" with the full name under it; click → `onChange('G&B')` |
    | `disabled` | the trigger is disabled |
    | step 1, both controls | same DOM node after the change |
    | `findRuleWarnings(rule, counts, new Set(['JNB']))`, agencies `G&B` (codes) and `JNB` (codes) | one `agency_unknown` for `G&B`, with the sentence of R8.4 |
    | same without the third argument | no `agency_unknown` |

  - Done when: all rows green; `git grep -n "datalist" -- src/components/rules-editor` prints only
    lines of `RulesTestWorkspacePanel.jsx` (D9 removes them).
  - Verify: the test files above; `pnpm run typecheck:frontend`; `pnpm lint`; on the test stack:
    type `zn` in a code field of "Điểm theo mã" and `g` in an agency field, screenshot both open
    lists into `.tmp/kpi-rules/d6/` and look at them.

- [x] **D7 Compact layout** (R8.5, F12). Difficulty MEDIUM.
  - Files: `RulesEditor.tsx`, `RuleSetList.jsx`, `RuleGroupsTable.jsx`, `RuleLicenseSection.jsx`,
    `RuleBonusSection.jsx`, `controls/CodeMultiSelect.jsx`, `controls/LicensePointTable.jsx`,
    `controls/AgencyExcludeEditor.jsx`, `hooks/useRulesEditorWorkflow.js`, `rulesEditorCopy.js`;
    tests: `tests/ruleSetList.test.jsx`, `tests/ruleGroupsTable.test.jsx`,
    `tests/ruleLicenseSection.test.jsx`, `tests/rulesEditor.controls.test.jsx`,
    `tests/rulesEditor.test.jsx`, `tests/useRulesEditorWorkflow.test.jsx`.
  - Steps: design 7.6 "Layout", in this order: `showChips`; the two tables; `RuleSetList` without
    the default `select` (list the callers of `handleSetDefault` and of the prop `onSetDefault`
    first; the test "Đặt mặc định" of `useRulesEditorWorkflow.test.jsx` keeps its
    `handleSetDefaultButton` half); tab labels; spacing.
  - Not allowed: removing a feature of design 7.1 or a `data-testid`; raw palette classes; a class
    `*-ds-*` whose token is not in `src/App.css` (check with
    `git grep -ohE "(bg|text|border)-ds-[a-z-]+" -- src/components/rules-editor src/components/RulesEditor.tsx | sort -u`
    against the `--color-ds-*` names of `src/App.css`).
  - Tests:

    | Case | Expected |
    |---|---|
    | groups table, group with 5 codes | the trigger reads "A11, A12, +3 mã"; no chip `A21` in the document until the picker is open |
    | excluded-codes picker of the licence section | chips still shown |
    | "Điểm theo mã" | a `table` with the headers "Mã giấy phép", "Điểm"; the delete button of row ZB02 has the name "Xóa mã ZB02" and calls `onChange` without that row |
    | "Loại trừ theo đại lý" | a `table` with the headers "Đại lý", "Mã giấy phép"; "Xóa đại lý G&B" removes the row |
    | rule set list | no `combobox` at wide width; "Đặt làm mặc định" only on a set that is not active; calls `onSetDefaultButton` |
    | read-only | delete buttons and "Thêm mã" / "Thêm đại lý" absent or disabled |
    | `RulesEditor` | tabs named "Bộ quy tắc", "Lịch sử phiên bản", "Thử tính điểm" |

  - Done when: `node .cutover/measure-kpi-rules-height.mjs` prints `contentScrollHeight` <= 1100;
    screenshots 1440 and 390, light and dark, in `.tmp/kpi-rules/d7/`, each one opened and
    looked at next to `.tmp/kpi-rules/after/`; the UI skill review (section 11) run on the files
    of this task, findings fixed; checklist 7.1 ticked again in `progress.md`.
  - Verify: the tests; `pnpm test:safe`; `pnpm run typecheck:frontend`; `pnpm lint`; the grep of D2
    on `src/components/RulesEditor.tsx src/components/rules-editor`.

- [x] **D8 History shows who, what and how much changed** (R8.6, F13). Difficulty MEDIUM.
  - Files: create `src/components/rules-editor/model/ruleHistory.js`,
    `src/components/rules-editor/RuleChangesTable.jsx`; edit `src/lib/rules.js`
    (`fetchRulesHistoryFromServer` only), `RulesHistoryPanel.jsx`, `RuleChangesDialog.jsx`,
    `RulesEditor.tsx`, `hooks/useRulesEditorWorkflow.js` (drop `expandedHistoryId` and its
    setter after listing their readers), `rulesEditorCopy.js`; tests: create
    `tests/ruleHistory.test.js`; update `tests/rulesHistoryPanel.test.jsx`, `tests/rules.test.js`
    (history mapping), `tests/rulesEditor.test.jsx`, `tests/useRulesEditorWorkflow.test.jsx`.
  - Steps: design 7.6 "History". List the readers of the history entry fields first
    (`git grep -n "historyEntries\|entry\.id\|entry\.snapshot" -- src tests`): `handleRestoreEntry`
    uses `entry.id` as the row identifier and `entry.snapshot` for the restore; keep both working.
  - Not allowed: changing the server; changing what "Khôi phục" sends.
  - Tests:

    | Case | Expected |
    |---|---|
    | entries (newest first) A v3, B v2, A v2, A v1; `ruleId: 'A'` | 3 rows; `previous` of A v3 is A v2 (not B v2); A v1 has `previous: null`, `changes: null` |
    | `ruleId: null` | 4 rows, each `previous` of its own set |
    | A v3 and A v2 differ in name and one base point | `changes.length` 2 |
    | identical snapshots | `changes` is `[]` |
    | `historyActionLabel` | the four labels of design 7.6; `undefined` → "—" |
    | server entry `{ id: 7, ruleId: 'rule-v2', version: 4, action: 'import', actor: 'lan', savedAt, rules }` | mapped entry has `id: '7'`, `ruleId`, `version: 4`, `action`, `actor`, `snapshot` |
    | panel, filter default | the open rule set is selected; rows of other sets hidden; "Tất cả" shows them |
    | row with 2 changes | cell "2 thay đổi"; "Xem thay đổi" shows both labels with before and after in the row below |
    | oldest row of a set | cell "Bản đầu tiên"; no "Xem thay đổi" |
    | row of a local fallback entry | "Người lưu" and "Thao tác" show "—" |
    | read-only | no "Khôi phục"; "Xem thay đổi" still works |

  - Done when: no cell reads `snapshot.points`
    (`git grep -n "points?\.base\|snapshot?\.points" -- src/components/rules-editor` prints nothing).
  - Verify: the tests; `pnpm run typecheck:frontend`; `pnpm lint`; on the test stack (12 stored
    versions): screenshot of the tab into `.tmp/kpi-rules/d8/`, look at it.

- [x] **D8b One group per type code; tooltips with the full code lists** (R8.9, R8.10).
  Difficulty LOW. Added 2026-12-02 (Lan chose option C after the G12 check).
  - Files: create `src/components/rules-editor/model/groupCodes.js`; edit
    `hooks/useRulesConfigState.js` (`handleCodesChange` only), `RuleGroupsTable.jsx`,
    `controls/CodeMultiSelect.jsx`, `controls/AgencyExcludeEditor.jsx`, `RuleLicenseSection.jsx`,
    `rulesEditorCopy.js`; tests: create `tests/groupCodes.test.js`; update
    `tests/useRulesConfigState.test.jsx`, `tests/ruleGroupsTable.test.jsx`,
    `tests/ruleLicenseSection.test.jsx`.
  - Steps: design 7.6 "One group per type code". List the callers of `handleCodesChange` and of
    `CodeMultiSelect` first.
  - Not allowed: changing `computeKPI` or the server; removing the "nằm ở cả" warning.
  - Tests:

    | Case | Expected |
    |---|---|
    | add G12 to group2, group3 has G12 | group3 without G12; `moved` = `[{ code: 'G12', fromKey: 'group3', fromTitle: 'Nhóm 3' }]` |
    | X already in group2 and group3, add Y to group2 | X stays in both; only Y considered |
    | remove a code from group2 | no change elsewhere; `moved` empty |
    | `movedCodesMessage` one code / two codes / two sources | "Đã chuyển G12 từ Nhóm 3 sang Nhóm 2." / "Đã chuyển G12, H11 từ Nhóm 3 sang Nhóm 2." / two sentences |
    | hook `handleCodesChange` moving G12 | groups updated; toast with the message and `{ prefix: false }` |
    | groups table | tooltip "Nhóm 1: A11, A12, …"; option E21 in the picker of Nhóm 1 has "Đang ở Nhóm 2" |
    | licence section | tooltip of the excluded codes; tooltip "G&B: ZN02, HDGC" of an agency |
    | read-only | tooltips still rendered |

  - Verify: the tests; `pnpm run typecheck:frontend`; `pnpm lint`; on the test stack: pick G12 in
    Nhóm 2 (draft, not saved) and check the message and that Nhóm 3 lost G12; hover a picker;
    screenshots into `.tmp/kpi-rules/d8b/`.

- [x] **D8c Info hints on the scoring column headers** (Lan's pick, 2026-12). Difficulty LOW.
  Small info buttons next to the column headers (Base, Per item, Tiers, Default points, Per-code
  points, C/O per declaration) with one-line explanations written from the real scoring formula
  in computeKPI. Component InfoHint shared; wired into the groups table, the licence section and
  the bonus section. Guests can use the hints (they are not write controls). Also fixed the hint
  wrapping under "Mỗi mục hàng" in narrow columns.
  - Verify: tests of the touched files; typecheck; lint; probe on the test stack
    (.tmp/kpi-rules/d8c-hints.png).

- [x] **D8d Tier editing reachable + conflict auto-zero + card frame** (Lan's picks, 2026-12). Difficulty LOW.
  The tier editor existed but could never be opened for a group without tiers (chicken-and-egg).
  Now the Bậc cell always shows a button for editors: "Thêm bậc" when empty, "N bậc" when set;
  read-only still shows a dash when empty. TierEditor gained a tierMode select (highest/cumulative).
  Adding tiers while "Mỗi mục hàng" is non-zero auto-zeroes it in the same update and toasts
  'Đã đưa điểm "Mỗi mục hàng" của <nhóm> về 0 để tính theo bậc.' Imported/legacy conflicts keep a
  new non-blocking warning kind tiers_ignored. The active "Bộ quy tắc" tab content is wrapped in
  the same Card frame as the history and test-workspace tabs.
  - Verify: tests of the touched files (47/47); typecheck; lint (22 baseline warnings); probe on
    the test stack (.tmp/kpi-rules/d8d-*.png): card frame present, 3 add buttons, mode select works,
    auto-zero toast exact, 0 console errors.

- [x] **D9 "Thử tính điểm": saved against draft, split into parts** (R8.7, F14). Difficulty MEDIUM.
  Default of the open decision of R8 (option A). If Lan chose B: tick this task with the note
  "skipped, option B". If C: delete the panel, the hook and their tests instead, and remove the
  tab; adjust R6.9 and R6.11 in `requirements.md`.
  - Files: create `src/components/rules-editor/model/ruleScoreBreakdown.js`; edit
    `RulesTestWorkspacePanel.jsx`, `hooks/useRulesTestWorkspace.js`, `RulesEditor.tsx`,
    `rulesEditorCopy.js`; tests: create `tests/ruleScoreBreakdown.test.js`; update the tests of
    the panel and of the hook (`git grep -ln "useRulesTestWorkspace\|RulesTestWorkspacePanel" -- tests`).
  - Steps: design 7.6 "Thử tính điểm". Read `computeKPI` in `src/lib/rules.js` and write in
    `progress.md` the licence fields and the C/O fields it reads, before writing the code.
  - Not allowed: copying a scoring formula; changing `computeKPI`.
  - Tests (fake `computeKPI`: `(row, rule) => rule.base + (row.licenseCodes?.length || 0) * rule.lic + (row.has_co ? rule.co : 0)`):

    | Case | Expected |
    |---|---|
    | row with 2 licence codes and C/O, rule `{ base: 1, lic: 0.3, co: 0.5 }` | `{ total: 2.1, licenses: 0.6, co: 0.5, baseAndItems: 1 }` |
    | no licence, no C/O | `licenses: 0`, `co: 0`, `baseAndItems` equals `total` |
    | any row | `baseAndItems + licenses + co` equals `total` (to 2 decimals) |
    | real `computeKPI`, the default rule set, a row with one counted licence code | `licenses` equals the licence points of that code in the rule set |
    | panel, declaration chosen by typing its number | table with the four rows and the two columns "Bản đã lưu", "Bản đang sửa" |
    | draft equals saved | both columns equal |
    | guest (read-only) | the form works; no write control |

  - Done when: `git grep -n "datalist" -- src/components/rules-editor` prints nothing.
  - Verify: the tests; `pnpm test:safe`; `pnpm run typecheck:frontend`; `pnpm lint`;
    `pnpm run build:safe`; screenshot of the tab into `.tmp/kpi-rules/d9/`, look at it.

## Group E: real acceptance

- [x] **E1 API acceptance on the test stack** (R7.4). Difficulty MEDIUM.
  - Files: create `.cutover/accept-kpi-reconcile-api.mjs` (copy the structure, the `--phase`
    argument and the PASS/FAIL printing of `.cutover/accept-mst-periods-api.mjs`).
  - Phases (each prints PASS or FAIL per check and exits 1 on any FAIL):
    - `a` setup: print the three row counts; add `ZZT1` to the excluded codes of the active set
      (PUT of the set; keep the original JSON in `.tmp/accept-kpi-reconcile-state.json`).
    - `b` import: file-commit three declarations (`999000000011` codes `ZZT1,ZZT2`;
      `999000000012` code `ZZT1`; `999000000013` no codes). Check: response has
      `licenseReconcile.failed === null`; stored excluded codes, `license_count` (1, 0, 0) and
      stamps; states `current`, `current`, `none` through `/imports/search`.
    - `c` manual and reviewed: PATCH `licenses: 5` on `...011` → state `manual`; mark `...012`
      reviewed; remove `ZZT1` from the rule set (save) → response `licenseReconcile`:
      `skippedManual >= 1`, `skippedReviewed >= 1`; `...011` and `...012` unchanged in the
      database; preview with `includeManual: true` lists `...011`.
    - `d` tool: `reconcile/preview` for the dates of the test rows → counts; `reconcile` with a
      wrong `expectedWillChange` → 409 `preview_stale`; with the right one → 200; a second preview
      → `willChange: 0`.
    - `e` permissions: guest → 401; an account without `importEdit` (create a temporary one the
      way `accept-save-paths-lib.mjs` does) → 403; `mode: 'backfill'` with `importEdit` only → 403.
    - `f` report number: `computeKPI`/snapshot of `...012` read from the API is 0 licences.
    - `cleanup`: delete the three declarations and their events, restore the rule set from the
      state file, delete the temporary account, print the three row counts (equal to phase `a`).
  - Done when: every phase prints only PASS; counts before and after are equal; output pasted
    into `progress.md`.

- [x] **E2 Browser acceptance** (R5, R6, R7.4). Difficulty MEDIUM.
  - Files: create `.cutover/accept-kpi-reconcile-ui.mjs` (copy `.cutover/accept-mst-periods-ui.mjs`;
    1 worker; port 4180).
  - Checks:
    1. after phases `a` and `b` of E1 and a manual `UPDATE` that clears the stamp of `...011`
       (through the script's database helper): the list shows the card "Cần đối chiếu lại" with a
       count >= 1; clicking it sets `needsReconcile=1` in the URL and the list shows `...011`;
       reloading the page keeps the filter;
    2. "Công cụ › Đối chiếu lại kỳ này": the dialog shows counts; apply; toast with numbers; the
       card disappears or its count drops by the applied number; reload: still so;
    3. guest (log out; `KPI_V4_PUBLIC_VIEWER=true` on the test stack): column visible, no tool,
       no failed request;
    4. "Quy tắc KPI" at 1440x900: the first editable control is within 220px of the top; change a
       base point: the bar says "1 thay đổi chưa lưu"; "Xem thay đổi" lists it; "Lưu" opens the
       impact dialog with at least one staff row; "Quay lại"; "Hoàn tác" → bar back to no changes
       (nothing was saved: assert no PUT was sent); in "Điểm theo mã" type two characters in a
       code field: the field still has the focus and the list shows only matching codes (R8.1,
       R8.2); "Lịch sử phiên bản": no cell of the table is "—" in the column "Thay đổi" and "Xem
       thay đổi" of the newest row shows at least one label (R8.6); `contentScrollHeight` of
       `node .cutover/measure-kpi-rules-height.mjs` <= 1100 (R8.5; ngưỡng 1100 do Lan quyết
       2026-12-04 vì khung card bộ quy tắc — theo yêu cầu ở D8d — thêm ~98px so với thiết kế
       gốc lúc viết spec);
    5. change the note of the active set and save for real: the alert starts with "Đã lưu bộ quy
       tắc" and names the reconcile numbers; restore the note and save again;
    6. no request with status >= 400 other than the known `PUT .../shared-sync/storage/(decl_history_v1|audit_logs_v1)` 404 (bead `cng-3tx`);
    7. screenshots light, dark, high contrast at 1440 and light at 390 of both screens into
       `.tmp/kpi-rules/after/`; open and look at each one;
    8. run phase `cleanup` of E1.
  - Done when: only PASS lines; `node .cutover/measure-shell.mjs --tabs import,rules` (use the tab
    ids the script lists with `--help`) reports 0 FAIL; the UI skill review (section 11) run on
    the files of groups C and D, findings fixed; output pasted into `progress.md`.

- [ ] **E3 Backfill, final gates, bookkeeping** (L5). Difficulty LOW.
  - Steps:
    1. On the test stack, as admin: `POST /api/v4/declarations/reconcile/preview` with `{}` then
       `POST /api/v4/declarations/reconcile` with `{ mode: 'backfill', expectedWillChange }`. Paste
       the summary. Run `.cutover/measure-license-fallback.mjs` again: "TONG dong dem thua" is 0.
    2. `pnpm test:safe:all`; `pnpm lint`; `pnpm run typecheck:frontend`;
       `pnpm run typecheck:server-v4`; `pnpm run build:safe`; E1 all phases; E2.
    3. Tick task 3.5 in `.kiro/specs/ui-refresh-2026/tasks.md` with a pointer to this spec. Open
       a bead for "date-effective scoring" (requirements section 4). Update `progress.md`,
       `task.md`, `docs/open-backlog.md`; `pnpm bd:check`. Stop the servers you started.
  - Report to Lan in Vietnamese: what changed for users; how to try it (URLs, steps); the
    go-live order (apply migration 018, deploy, run the backfill once
    as admin from "Đối chiếu lại kỳ này" with no date filter or with the request of step 1); what
    is left.

## Order

```
A1 -> A2 -> A3
A1 -> B1 -> B2 (needs A3) -> B3 -> B4 -> B5
B2 -> C1 (needs A3) -> C2 -> C3 (needs B3)
D1 -> D2 -> D3 -> D4 (needs B4) -> D5 -> D6 -> D7 -> D8 -> D8b -> D8c -> D8d -> D9
C3, D9, B5 -> E1 -> E2 -> E3
```

Run it in this single order: A1, A2, A3, B1, B2, B3, B4, B5, C1, C2, C3, D1, D2, D3, D4, D5, D6, D7, D8, D8b, D8c, D8d, D9, E1,
E2, E3.
