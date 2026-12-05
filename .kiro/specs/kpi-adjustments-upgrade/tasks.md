# Tasks: KPI adjustments page upgrade ("Điểm cộng trừ")

> Written 2026-12-04 from Lan's decisions L1 to L7; mockup approved by Lan the same day.
> Epic bead: `cng-ojm6` (see `progress.md`). Not started. Prompt for the executing model:
> `handoff-prompt.md`. This spec is task 3.6 of `.kiro/specs/ui-refresh-2026`; tick 3.6 there
> when D3 is done.
> Tasks A1 to D1 are run by the executing model in one go. Tasks D2 and D3 are run by a stronger
> model when Lan asks for the acceptance (decision T16).

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`requirements.md`, `design.md`, `progress.md`, then the task. For tasks of group C also read
`.devin/skills/kpi-ui-craft/SKILL.md` and open `mockup.html` in a browser and click through it.

## Rules for every task

1. One task = one bead = one local commit. Follow the order at the end. Finish a task completely
   (rule 6) before the next one.
2. Before editing an existing function: list its callers and the tests that call or mock it
   (`pnpm codegraph:sync`, then `pnpm exec codegraph callers <symbol>`; cross-check with
   `git grep -n`). A changed signature changes every caller and every mock in the same task.
3. Test first. Each row of a test table of `design.md` is one red-then-green cycle. Expected
   values come from the tables of `design.md`, never from the code under test.
4. Never: push; `--no-verify`; `--amend` after a failed hook; `git stash`, `git worktree`,
   `git reset --hard`, `git clean`; touch any file under `server-v4/src/migration/files/` (this
   spec has no migration); touch `data/storage.sqlite`, production, the real ECUS database or the
   Docker stack `congno-*`; add a dependency; skip or delete a test to get green (the only
   exceptions: the tests named in design 3.6 last paragraph, which are rewritten, and the tests
   of the files deleted in task C9); print secrets.
5. Stop and ask Lan (in Vietnamese, 2-3 options, a recommendation) only when: a "Stop if" is hit;
   a file or symbol named in the task does not exist; a test outside the task fails and the cause
   is not your change and is not small; three fix attempts on one problem have failed; a visible
   product choice is not covered by the spec. Everything else: decide, note it in `progress.md`,
   continue.
6. A task is finished only when: steps done; its tests green; every "Verify" command run now and
   its last lines pasted into `progress.md`; the task ticked here; the bead closed (create it
   first: `bd create "point-slips <task id> <short title>" -t task -p 2 --parent cng-ojm6`, no
   parentheses in titles); `task.md` updated (5 lines Done / Verify / Risk / Decision / Next);
   `docs/open-backlog.md` reconciled; `pnpm bd:check` OK; then the commit of rule 1.
7. Commit: stage only the files of the task with `git add -- <paths>`; never `git add -A`; never
   stage `.gitignore`, `data/storage.sqlite`, `.devin/config.local.json`, `.tmp/`, `.cutover/`.
   Message in the style of `git log --oneline -8`, saying why; write it to a file and use
   `git commit -F <file>`.
8. Heavy runs (AGENTS.md section 3): one at a time; full suites only through `pnpm test:safe:all`;
   builds only through `pnpm run build:safe`. Single test files:
   `pnpm exec vitest run <file> --maxWorkers=2` (frontend and domain) and the same with
   `--environment node` (files under `tests/server-v4/`).
9. Test stack (AGENTS.md section 8). The API runs `dist/server-v4`: after a server change run
   `pnpm run build:server-v4`, then restart `pwsh -NoProfile -File .cutover/start-api.ps1` in the
   background (the running process keeps the old build in memory). The UI for a browser check:
   `pwsh -NoProfile -File .cutover/run-ui.ps1` (port 4180). Stop the servers you started when the
   run ends, unless Lan is using them.
10. Shell: commands that need `node` or `pnpm` run in PowerShell (WSL has no node). In WSL bash,
    text between backticks and `$(...)` is executed even inside single quotes or a quoted
    heredoc, and variables in one-line loops get lost: write and edit files that contain
    backticks, `$(` or `$name` with the file tools, put longer shell logic in a script file
    written with the file tools.
11. Vietnamese text: files are UTF-8 without BOM, LF line ends for new files; read the file again
    after editing. Every sentence a user sees comes from `design.md` section 6 (or the tables of
    section 3 for server messages); do not reword it.
12. No file of this spec over 400 lines. No function over 60 lines in `slipRules.ts`,
    `slipViews.ts`, `slipImport.ts`.

Anything written to the test stack has a note that starts with `ACCEPT`. Delete what you create;
print row counts before and after.

---

## Group A: rules and server

### [x] A1 `slipPoints.js`: catalogue and formula (pure)

- Requirements: R3.1, R3.7, R8.1. Design: section 2.
- Files: new `packages/domain/src/slipPoints.js`, `packages/domain/src/slipPoints.d.ts`;
  `packages/domain/src/index.js` (export, only if the other modules of that folder are exported
  there: look at how `teamTimeline.js` is exported and do the same); new `tests/slipPoints.test.js`
  (pattern `tests/teamTimeline.test.js`).
- Steps: 1. Test file with the 34 rows of design 2.3, in table order. 2. `SLIP_GROUPS` and the
  derived fields (2.1). 3. `resolveSlipUnits` (table of 2.2). 4. `computeSlipPoints`.
  5. The `.d.ts` (pattern `teamTimeline.d.ts`).
- Not allowed: changing `packages/domain/src/kpiAdjustments.js`; reading the clock; importing
  anything but `KPI_ADJUSTMENT_CATEGORY_CONFIG`.
- Done when: 34 rows green.
- Verify: `pnpm exec vitest run tests/slipPoints.test.js --maxWorkers=2`; both typechecks; `pnpm lint`.
- Difficulty: LOW. Trap: `3 * 0.05` is `0.15000000000000002` in JavaScript: round with
  `roundSlipPoint` before comparing (row 4).

### [x] A2 `slipRules.ts`: validation, staff and team, status, capabilities (pure)

- Requirements: R2.1 to R2.5, R3.3, R3.4. Design: 3.1 to 3.4, the fixture and tables of 3.6, the
  `sameDeclaration`/`declarationFacts` bullet of 4.3.
- Files: new `server-v4/src/modules/kpi-adjustments/slipRules.ts`; new
  `server-v4/src/modules/kpi-adjustments/kpiAdjustmentsHttpError.ts` (move the class
  `KpiAdjustmentsHttpError` there; `kpiAdjustmentsService.ts` re-exports it so that every
  existing import keeps working); new `tests/server-v4/helpers/slipFixtures.js`; new
  `tests/server-v4/slipRules.test.js`.
- Steps: 1. Fixture file (design 3.6); prove with one test that `buildTeamTimeline(ROSTER)`
  resolves `Hà bé` to `Đặng Thu Hà` in `Team 1` at `2026-11-30` and `Team 2` at `2026-10-31`.
  2. `viewerKindOf`. 3. `resolveSlipFields`: the 31 rows in table order, each red then green;
  for errors assert `statusCode`, `code` and the exact message. 4. `decideSlipStatus`: 9 rows.
  5. `slipCapabilities`: every cell of 3.4. 6. `sameDeclaration`, `declarationFacts`: the rows
  given in 4.3.
- Not allowed: importing the store, the repository or `express`; reading the clock (the caller
  passes `today`); changing `teamTimeline.js` or `reportingLegacySupport.js`.
- Done when: every row green; `git grep -n "KpiAdjustmentsHttpError" -- server-v4 tests` shows
  no broken import (both typechecks pass).
- Verify: `pnpm exec vitest run tests/server-v4/slipRules.test.js --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.
- Difficulty: MEDIUM. Stop if the roster fixture cannot be made to resolve the alias without
  changing product code.

### [x] A3 The service writes through the rules

- Requirements: R2 (all), R3.3, R3.4, R3.7, R10.4. Design: 3.5, table S1 to S17 of 3.6, the route
  table and the zod body of section 4.
- Files: `server-v4/src/modules/kpi-adjustments/kpiAdjustmentsService.ts`,
  `KpiAdjustmentsController.ts`, `kpiAdjustmentsRoutes.ts`; `server-v4/src/app/build-v4-app.ts`
  (pass the two readers); `tests/server-v4/kpiAdjustmentsService.test.js`,
  `tests/server-v4/kpiAdjustmentsLifecycle.property.test.js`,
  `tests/server-v4/postgresKpiAdjustmentsRoute.test.js` (only the cases named below).
- Steps:
  1. List every caller and test of `KpiAdjustmentsService`, `buildKpiAdjustmentsRouter`,
     `createAdjustment`, `updateAdjustment`, `changeStatus`, `deleteAdjustment` (rule 2). Write
     the list into `progress.md`.
  2. Constructor: third argument `readers` (design 3.5). `buildKpiAdjustmentsRouter` gains the
     parameters `teamsReader` and `declarationsReader` and builds
     `{ readRoster: () => teamsReader.readTeamRoster(), readDeclarations: () => declarationsReader.readDeclarationRows() }`.
     Update every construction site, tests included (tests pass
     `{ readRoster: async () => ROSTER, readDeclarations: async () => [], now: () => new Date('2026-12-04T03:00:00Z') }`).
  3. Tests S1 to S8 red, then `createAdjustment` by the seven steps of 3.5.
  4. Tests S9 to S14 red, then `updateAdjustment`.
  5. S15: `reason_required` in `changeStatus`. S16, S17: `deleteAdjustment` through
     `slipCapabilities`.
  6. Controller: the zod body of section 4 for `POST /` and `PATCH /:id` (replace
     `adjustmentBodySchema`); nothing else in the controller changes in this task.
  7. Rewrite, and only rewrite, the old tests whose expectation this spec changes (design 3.6,
     last paragraph). The property test `kpiAdjustmentsLifecycle.property.test.js`: read what
     it asserts; keep every property that still holds; a property about a body `status` on
     create or PATCH becomes a property of the table of 3.3. List each rewritten test in
     `progress.md`.
  8. Delete the now unused helpers of the service (`resolveNextStatus`, the old
     `buildStoredRecord`) only when nothing references them.
- Not allowed: changing the store interface or either store; changing `toOutputRecord`'s
  existing fields; changing the response of `GET /`; touching the report code.
- Done when: S1 to S17 green; every other test of the three test files green; a slip created
  through the service by `LEAD` for `Hà bé` in `2026-11` is stored with staff `Đặng Thu Hà`,
  team `Team 1`, status `approved`.
- Verify: `pnpm exec vitest run tests/server-v4/kpiAdjustmentsService.test.js tests/server-v4/kpiAdjustmentsLifecycle.property.test.js tests/server-v4/postgresKpiAdjustmentsRoute.test.js tests/server-v4/kpiAdjustmentStatusChange.test.js tests/server-v4/postgresKpiAdjustmentsStore.test.js tests/server-v4/sqliteKpiAdjustmentsSoftDelete.test.js --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`; then
  `pnpm test:safe:server` (the whole server group: another module may build the router).
- Difficulty: HIGH (the hardest task with A7). Traps: the history of a slip must keep every old
  entry; `approvedAt` must not move when an approved slip is edited (S13); `version` goes up by
  exactly 1; the route test builds the app with a mocked pool: give it readers that return the
  fixture roster and an empty declaration list. Stop if a test of another module fails and the
  cause is not the new constructor argument.

### [x] A4 Read side: `GET /page`, `GET /inbox`, read guard

- Requirements: R1.2 to R1.4, R1.7, R6, R9.1. Design: 4.1, 4.2, the read guard of section 4.
- Files: new `server-v4/src/modules/kpi-adjustments/slipViews.ts`; `kpiAdjustmentsService.ts`
  (`readPage(actor, month)`, `readInbox(actor)`), `KpiAdjustmentsController.ts`,
  `kpiAdjustmentsRoutes.ts`, `kpi-adjustments.module.ts`; new `tests/server-v4/slipViews.test.js`;
  `tests/server-v4/postgresKpiAdjustmentsRoute.test.js`.
- Steps: 1. `buildSlipPage`: one test per bullet of the test paragraph of 4.1. 2. `buildSlipInbox`:
  the cases of 4.2. 3. Service methods (read rows through `repository.listAdjustments({})`,
  roster and settings through the readers and the store). 4. Controller: `readActorOrNull`
  (pattern `TeamsController`), the guard, the two handlers; `allowPublicViewer` on `GET /` and
  `GET /page`. 5. Route tests: 401 without session when the public viewer is off, for `GET /` and
  `GET /page`; 200 with `viewer.kind: 'guest'` when it is on (look at how
  `tests/server-v4/teamsRoute*.test.js` or the public-viewer tests switch `KPI_V4_PUBLIC_VIEWER`);
  `GET /inbox` 401 without session. 6. Routes registered before `/:adjustmentId`; module file updated.
- Not allowed: a database query of its own (no new SQL); changing the payload of `GET /`.
- Done when: tests green; `GET /settings` and `PUT /settings` behave as before (their tests untouched and green).
- Verify: `pnpm exec vitest run tests/server-v4/slipViews.test.js tests/server-v4/postgresKpiAdjustmentsRoute.test.js --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.
- Difficulty: MEDIUM. Trap: an existing test or script may call `GET /api/v4/kpi-adjustments`
  without a session (`git grep -n "kpi-adjustments" -- tests .cutover scripts`): with the guard
  it must log in or switch the public viewer on.

### [x] A5 `GET /declaration-lookup`

- Requirements: R3.2, R3.6. Design: 4.3.
- Files: `slipViews.ts` (`lookupDeclarations`), service (`lookupDeclarations(actor, q)`),
  controller, routes, module file; `tests/server-v4/slipViews.test.js`; route test file.
- Steps: 1. Tests of the test paragraph of 4.3 (pure function first, then two route cases: 403
  for a reader, 401 without session). 2. The function, using `declarationFacts` and
  `sameDeclaration` of A2. 3. Service: declarations through `readers.readDeclarations()`, live
  slips through the repository, timeline from the roster. 4. Route.
- Not allowed: returning more than 10 items; returning fields of the declaration row other than
  those of 4.3.
- Done when: tests green.
- Verify: as A4.
- Difficulty: LOW.

### [x] A6 `POST /grades`

- Requirements: R4. Design: 4.5.
- Files: new `server-v4/src/modules/kpi-adjustments/slipImport.ts` (`planGradeEntries`); service
  (`saveGrades(actor, body)`), controller (zod body), routes, module file; new
  `tests/server-v4/slipImport.test.js`; `tests/server-v4/kpiAdjustmentsService.test.js`.
- Steps: 1. `planGradeEntries`: one test per validation message and per row of the action table.
  2. Service: plan, then apply `create` (as step 6 of 3.5), `update` (as `updateAdjustment`'s
  record building, status approved), `delete` (as `deleteAdjustment`); count the results.
  3. Service tests: a submitter gets 403; one invalid entry writes nothing; a mixed body returns
  the right four counts and the store holds the expected slips. 4. Route.
- Not allowed: writing anything before the whole body is valid.
- Done when: tests green.
- Verify: `pnpm exec vitest run tests/server-v4/slipImport.test.js tests/server-v4/kpiAdjustmentsService.test.js --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.
- Difficulty: MEDIUM.

### [x] A7 `POST /import/preview` and `POST /import/commit`

- Requirements: R5. Design: 4.6.
- Files: `slipImport.ts` (`planImportRows`); service (`previewImport`, `commitImport`),
  controller (zod body, 500-row limit), routes, module file; `tests/server-v4/slipImport.test.js`;
  `tests/server-v4/kpiAdjustmentsService.test.js`.
- Steps: 1. One test per numbered rule of 4.6 (type match with and without accents, three month
  shapes, declaration split, number parsing with a comma, empty staff for a submitter, each
  duplicate message, the alias message). 2. `planImportRows`. 3. Service: `previewImport`
  returns the plan with counts; `commitImport` plans again and creates the valid rows through
  the same private function `createAdjustment` uses (extract it in this task if A3 left it
  inline), with the history detail of 4.6. 4. Service tests: mixed file, statuses by actor kind
  and auto-approve, 501 rows refused, commit after the data changed (a row valid at preview that
  became a duplicate is skipped and reported). 5. Routes.
- Not allowed: parsing Excel on the server; creating a row the plan marked invalid.
- Done when: tests green.
- Verify: as A6, then `pnpm test:safe:server`.
- Difficulty: HIGH. Trap: duplicates must also be detected between two rows of the same file,
  and the second row is the one that fails.

---

## Group B: checkpoint on the test stack

### [x] B1 API acceptance script, first run

- Requirements: R10.3. Design: 7.1.
- Files: new `.cutover/accept-point-slips-api.mjs` (gitignored: not committed; the commit of this
  task holds only the bookkeeping files).
- Steps: 1. `pnpm run build:server-v4`; restart the API (rule 9). 2. Write the script, phases 1
  to 11 of design 7.1, on the helpers of `.cutover/accept-save-paths-lib.mjs` (read
  `.cutover/accept-team-roster-api.mjs` first: login, counts, cleanup). 3. Run it twice.
- Done when: `ok: true` twice in a row; live row count of `kpi_adjustments` equal before and
  after; the auto-approve setting is back to its starting value.
- Verify: `node .cutover/accept-point-slips-api.mjs` (paste the last 30 lines of both runs).
- Difficulty: MEDIUM. Stop if a Nhân viên account linked to a roster person cannot be created
  or found by script: ask Lan (rule 5). A check that fails because the server is wrong is fixed
  in the server with a unit test first; never bend the script to pass.

---

## Group C: the page

Every task of this group ends with the review protocol of `.devin/skills/kpi-ui-craft/SKILL.md`
section 11 on the files it touched (static pass, motion pass, grep gates; the browser pass at
1440 and 390, light and dark, with screenshots saved to `.tmp/test-runs/point-slips-<task>-*.png`
and opened). Paste the result into `progress.md`.

### [x] C1 Foundation: routes, API client, copy, URL state, view model

- Requirements: R1.5, R1.6, R10.1. Design: section 5 (file table), 5.1, 5.2 (`formatPoints`), 5.4
  (`filterSlips`), section 6.
- Files: `src/lib/apiRoutes.js`; new in `src/components/point-slips/`: `pointSlipsApi.js`,
  `pointSlipsCopy.js`, `model/urlState.js`, `model/slipView.js`; new tests
  `tests/pointSlipsApi.test.js` (pattern `tests/teamRosterApi.test.js`),
  `tests/pointSlipsUrlState.test.js` (pattern `tests/teamRosterUrlState.test.js`),
  `tests/pointSlipsView.test.js`.
- Steps: 1. API client: one test per method (method, path, body). 2. URL state: tests of 5.1.
  3. `slipView.js`, test first: `formatPoints` (the five examples of 5.2), `monthLabel`
  (`'2026-11'` gives `Tháng 11/2026`, `'2026-01'` gives `Tháng 1/2026`), `shiftMonth` (December
  to January and back), `nearestEarlierMonth(monthCounts, month)` (nearest earlier month with a
  count above 0, or `null`), `monthNumbers(items)` (only approved slips in the three sums;
  pending counted), `filterSlips` (each filter alone, `q` without accents: `ha` finds `Hà`),
  `staffTotalChange` (excludes the slip being edited; only approved slips of that person).
  4. Copy file: every string of section 6, grouped by sub-section.
- Not allowed: React in `model/*`; strings typed into components later instead of the copy file.
- Done when: tests green.
- Verify: `pnpm exec vitest run tests/pointSlipsApi.test.js tests/pointSlipsUrlState.test.js tests/pointSlipsView.test.js --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`.
- Difficulty: LOW.

### [x] C2 The page shell: strip, toolbar, table, states; mounted

- Requirements: R1 (all), R9. Design: 5.2, 5.3 (without the menu actions), 5.4.
- Files: new `PointSlipsPage.jsx`, `usePointSlipsPage.js`, `SlipNumbersStrip.jsx`,
  `SlipToolbar.jsx`, `SlipTable.jsx`; `src/components/KPICalculator.tsx` (line of
  `PAGE_MODULES.KPIAdjustments`), `src/build/chunkStrategy.js`; new `tests/pointSlipsPage.test.jsx`
  (pattern `tests/teamRosterPage.test.jsx`: mock the API module, render the page).
- Steps: 1. Tests: loads `getPage` once with the URL's month; shows the five numbers; clicking
  "Chờ duyệt" filters; next-month button disabled on the current month; empty month shows the
  sentence and the jump button; filtered-empty shows "Xoá bộ lọc"; guest sees the read-only line
  and no "Thêm phiếu"; a submitter without a linked person sees the sentence instead of the
  button; changing month keeps the old rows until the new data arrives; the person chip appears
  from `?staff=` and its X clears it; an API error shows the server sentence and "Tải lại".
  2. The components. Buttons whose feature comes in a later task ("Thêm phiếu", "Chấm điểm cả
  tổ", menu items) are rendered and call a prop; the page passes a handler that opens nothing
  yet only for those not built in this task. 3. Mount: `PAGE_MODULES.KPIAdjustments` imports
  `@/components/point-slips/PointSlipsPage.jsx`; the page ignores the `onNavigate` prop.
  4. Browser check on port 4180, logged in and logged out; screenshots.
- Not allowed: reading `@/lib/store.js` or `storeRuntime` getters for data (only
  `refreshSharedKeys` and `KPI_ADJUSTMENTS_KEY` may be imported, and only from the write helper,
  which arrives in C3); a `setTimeout` to simulate loading; a second `h1`.
- Done when: tests green; in the browser the page opens on the current month, the network panel
  shows one `/kpi-adjustments/page` request and none to `decl_rows_v1`, `mst_rows_v2`,
  `team_roster_v1` caused by this page; first table row within 220 px of the content top at 1440x900.
- Verify: `pnpm exec vitest run tests/pointSlipsPage.test.jsx tests/appShellFrame.test.jsx --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`; the screenshots.
- Difficulty: MEDIUM. Trap: the old page's tests still exist and must stay green until C9: do
  not delete or edit the old files in this task.

### [x] C3 Detail panel, approve, reject, delete, bulk actions

- Requirements: R2.3 to R2.7, R7.1. Design: 5.5, copy 6.4, 6.5, the write helper of section 5.
- Files: new `SlipDetailPanel.jsx`, `dialogs/RejectDialog.jsx`; `PointSlipsPage.jsx`,
  `SlipTable.jsx` (selection); new `tests/pointSlipsDetail.test.jsx`.
- Steps: 1. Tests: a row click opens the panel and writes `slip=` to the URL; buttons follow
  `can`; approve calls `changeStatus` with `expectedVersion`; reject without a reason shows the
  sentence and sends nothing; delete asks for confirmation; history lines by the table of 6.5;
  the bulk bar appears on selection and approves each selected slip; a partial failure gives the
  partial toast; a 409 shows the server sentence. 2. Components and the write helper (reload,
  `refreshSharedKeys`, the window event). 3. Browser check with the test stack: approve, reject,
  delete one `ACCEPT` slip each; clean up.
- Not allowed: optimistic updates; hiding a server error.
- Done when: tests green; browser check done.
- Verify: `pnpm exec vitest run tests/pointSlipsDetail.test.jsx tests/pointSlipsPage.test.jsx --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`.
- Difficulty: MEDIUM.

### [x] C4 The slip form

- Requirements: R3 (all), R2.1, R2.2. Design: 5.6, copy 6.3.
- Files: new `SlipFormPanel.jsx` (split the declaration picker into `SlipDeclarationPicker.jsx`
  if the file passes 400 lines); `PointSlipsPage.jsx`; new `tests/pointSlipsForm.test.jsx`.
- Steps: 1. Tests: group then option; picking a declaration fills person and month and hides
  "Số lượng"; a submitter's person is fixed; the note label changes for a minus slip; the preview
  sentence with "thành"; the duplicate warning; "Dùng số này" only for 11 or 12 digits; client
  checks show the sentences and send nothing; submit sends exactly the intent of design 3.1 (no
  status, no team, no unit); editing sends `expectedVersion`; the button says "Gửi duyệt" for a
  submitter with auto-approve off and "Lưu phiếu" otherwise; `?new=1&ref=...&staff=...` opens
  the form pre-filled; closing with input asks first. 2. The component. 3. Browser check: create
  one slip per group as admin on the test stack; clean up.
- Not allowed: computing the saved points on the client (the preview is only a preview); a team
  field; free text for the person.
- Done when: tests green; browser check done; the lookup request fires at most once per 300 ms of typing.
- Verify: `pnpm exec vitest run tests/pointSlipsForm.test.jsx --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`.
- Difficulty: HIGH. Trap: native `<select>` needs explicit background and text token classes for
  the dark theme (UI skill section 4).

### [x] C5 "Công cụ": rates, auto-approve, Excel export

- Requirements: R8, R2.3. Design: 5.7 (first three bullets), 4.4, copy 6.6, 6.7 (export part).
- Files: new `dialogs/RatesDialog.jsx`, `dialogs/AutoApproveDialog.jsx`, `model/excel.js`
  (`buildExportRows`); `SlipToolbar.jsx`, `PointSlipsPage.jsx`; new `tests/pointSlipsTools.test.jsx`,
  `tests/pointSlipsExcel.test.js`.
- Steps: 1. Tests: the menu items per viewer kind; rates read-only for a submitter, editable
  for an approver, the patch of 4.4 for a normal option, a licence option, `support_misc` and
  the extra unit; auto-approve confirm both ways and the line under the strip; `buildExportRows`
  gives the 14 columns in order with dates dd/mm/yyyy. 2. Components. 3. Browser check; put the
  auto-approve setting back.
- Done when: tests green.
- Verify: `pnpm exec vitest run tests/pointSlipsTools.test.jsx tests/pointSlipsExcel.test.js --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`.
- Difficulty: MEDIUM.

### [x] C6 "Chấm điểm cả tổ"

- Requirements: R4. Design: 5.8, copy 6.8.
- Files: new `dialogs/GradeTeamDialog.jsx`; `PointSlipsPage.jsx`; new `tests/pointSlipsGrade.test.jsx`.
- Steps: 1. Tests: rows are the active people of the chosen team; stored grades are pre-selected;
  the counter and the summary follow the changes; "Đặt mọi ô chưa chấm thành Tốt" fills only
  empty cells; save sends only changed cells; clearing a stored cell sends `grade: null`; after
  success the filters are set. 2. Component. 3. Browser check; clean up.
- Done when: tests green.
- Verify: `pnpm exec vitest run tests/pointSlipsGrade.test.jsx --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`.
- Difficulty: MEDIUM.

### [x] C7 Import from Excel

- Requirements: R5. Design: 5.7 (import bullet), copy 6.7.
- Files: new `dialogs/ImportSlipsDialog.jsx`; `model/excel.js` (`IMPORT_HEADERS`,
  `sheetRowsToImportRows`, `buildTemplateSheets`); `PointSlipsPage.jsx`; `tests/pointSlipsExcel.test.js`;
  new `tests/pointSlipsImport.test.jsx` (mock `@/lib/loadXlsx.js` as `tests/mstPeriodsTools.test.jsx` does).
- Steps: 1. Tests of `sheetRowsToImportRows`: header match without accents and case; unknown
  columns ignored; empty rows dropped; row numbers as in Excel; missing column error; no data
  error. 2. Dialog tests: three steps; counts; the button text with the valid count; disabled at
  zero; commit toast with and without skipped rows. 3. Components. 4. Browser check with a real
  `.xlsx` made from the template (two valid rows, one bad name); clean up.
- Not allowed: sending the file to the server; importing `xlsx` directly (use `loadXlsx()`).
- Done when: tests green; browser check done.
- Verify: `pnpm exec vitest run tests/pointSlipsExcel.test.js tests/pointSlipsImport.test.jsx --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`.
- Difficulty: MEDIUM.

### [x] C8 The bell and the links

- Requirements: R6, R7. Design: 5.9, 5.10, copy 6.8.
- Files: new `src/components/point-slips/usePointSlipInbox.js`; `src/components/NotificationCenter.tsx`;
  `src/components/reporting/ReportAdjustmentsView.jsx`, `src/components/ReportViewer.tsx` (pass
  the period), `src/components/dataImporter/useDataImporterContainerProps.js` (one-shot `q`), `src/components/team-roster/MemberPanel.jsx`, `src/components/team-roster/teamRosterCopy.js`
  (the link text); `SlipNumbersStrip.jsx`, `SlipDetailPanel.jsx` (final hrefs); tests: new
  `tests/pointSlipInbox.test.jsx`; the existing tests of the three touched components.
- Steps: 1. Confirm the facts of design 5.10 in the code (the list's search state `query`,
  `report.range`) and write what you found into `progress.md`; add the one-shot `q` param with a
  test (initial value from the URL; `q` removed from the URL after mount).
  2. Hook test: no call when logged out; reload on the window event. 3. Bell: test that the
  badge adds `count` and the block lists items with the right hrefs. 4. Links with tests in the
  components' existing test files.
- Not allowed: restyling `NotificationCenter` outside the new block; changing the report's
  numbers or its other params.
- Done when: tests green; in the browser a rejected slip of the logged-in creator shows in the
  bell and its link opens the slip.
- Verify: `pnpm exec vitest run tests/pointSlipInbox.test.jsx tests/reportAdjustmentsView.test.jsx tests/teamRosterMemberPanel.test.jsx --maxWorkers=2`
  plus the test file of `NotificationCenter` if one exists (`git grep -ln "NotificationCenter" -- tests`);
  `pnpm run typecheck:frontend`; `pnpm lint`.
- Difficulty: MEDIUM. Stop if `query` of `useDataImporterContainerProps.js` is not the search
  text of the declarations list (5.10).

### [x] C9 Remove the old page

- Requirements: L1, T12. Design: 1.3.
- Files: deleted: the files of design 1.3 and the tests that test only them (list them with
  `git grep -ln "kpi-adjustments/\|KPIAdjustments\|KPIAdjustmentsWorkflowPanel" -- tests src`);
  `src/lib/i18n.js` (keys used only by the deleted files); `tests/appShellFrame.test.jsx` or
  others only if they import a deleted file.
- Steps: 1. List what imports each file to delete; keep any file still imported by
  `src/lib/kpiAdjustments/*` or the report. 2. Delete; remove dead i18n keys (a key is dead when
  `git grep -n "'<key>'" -- src` finds only `i18n.js`). 3. `git grep -n "Điểm KPI +/-\|điểm KPI bổ sung\|mục điểm" -- src`
  must find no user-facing string outside `src/lib/kpiAdjustments/*` error messages; reword
  those that a user of the new page can still see to say "phiếu điểm". 4. Full frontend group.
- Not allowed: deleting `src/lib/kpiAdjustments.js`, `src/lib/kpiAdjustments/*`,
  `src/components/reporting/*`; deleting a test that also tests something that stays.
- Done when: no import of a deleted file remains; build of the frontend passes.
- Verify: `pnpm run typecheck:frontend`; `pnpm lint`; `pnpm test:safe`; then `pnpm run build:safe`
  (after the tests, never together).
- Difficulty: MEDIUM. Trap: `tests/i18n*.test.*` checks that every key used on screen exists and
  may list keys: update the lists, never the checker.

---

## Group D: acceptance

### [x] D1 API acceptance on the final build, speed measurement, handover

- Requirements: R9, R10.3, R10.4. Design: section 7.
- Files: `.cutover/accept-point-slips-api.mjs` (from B1), new `.cutover/measure-point-slips.mjs`;
  `progress.md`.
- Steps: 1. `pnpm lint`; both typechecks; `pnpm test:safe:all`; then `pnpm run build:safe`.
  2. Restart API and UI on the new build. 3. The API script twice. 4. The speed script (design
  7.2); paste the five times, the median and the request list. 5. Report check for R10.4: with
  the script of B1 cleaned up, `GET /api/v4/reporting/view` for last month returns the same
  `adjustments` totals as before the run (record them at the start of step 3). 6. Write the
  handover entry in `progress.md`: what was built, every decision taken under rule 5, every
  known gap, the list of local commits (`git log --oneline` since the first commit of A1), and
  how to start the test stack. 7. Report to Lan in Vietnamese (AGENTS.md section 11) and stop:
  D2 and D3 belong to the acceptance model.
- Done when: every gate green with output in `progress.md`; speed limits of design 7.2 met.
- Verify: the commands of steps 1, 3, 4.
- Difficulty: MEDIUM. If the median is over 1 000 ms: find the cause with the request list and
  fix it (a test first); do not raise the limit.

### [x] D2 Browser acceptance and UI review (acceptance model) — XONG 05/12/2026: 127/128 PASS trên build cuối, 1 finding P3 `cng-1v67` (shell 403 console noise); chi tiết `progress.md`

- Requirements: every R, with the eyes of a daily user. Design: sections 5, 6, the mockup.
- Files: new `.cutover/accept-point-slips-ui.mjs` (pattern `.cutover/accept-team-roster-ui.mjs`).
- Steps: Playwright, 1 worker, port 4180. Walk as Quản trị viên: open the page from the
  navigation; add a slip of each group (with a declaration search, with "Dùng số này", with a
  grade); the duplicate warning; edit; delete; reject with and without a reason; bulk approve;
  "Chấm điểm cả tổ" (create, change, clear); import a real file; export; rates; auto-approve on
  and off. As Nhân viên: propose for oneself, cannot choose another person, sees the rejected
  slip in the bell, edits and resends. As guest: data, read-only line, no write control, no 401
  or 403. Links to and from "Báo cáo KPI", "Tờ khai", "Tổ đội". URL reload and the reset by
  clicking the active navigation item. Screenshots at 1440, 1024, 768, 390, light and dark, to
  `.tmp/test-runs/`; open and look at each one. Compare each screen with `mockup.html`. Then
  the full review protocol of the UI skill section 11 over `src/components/point-slips`. Clean up.
- Done when: every check PASS or listed as a finding with severity; no horizontal page scroll;
  first row within 220 px at 1440x900; no console error.
- Verify: `node .cutover/accept-point-slips-ui.mjs`.

### [x] D3 Final gate, assessment and bookkeeping (acceptance model) — XONG 05/12/2026: review xong, F1–F12 đã xử lý, gates xanh, go-live notes trong `progress.md`

- Steps: read every commit of this spec against `design.md` (rules of section 3 first); fix
  what is wrong with a test first, or open beads under `cng-ojm6` for what is large; rerun D1's
  gates; tick task 3.6 in `.kiro/specs/ui-refresh-2026/tasks.md`; close the epic if nothing
  blocking is left; update `task.md`, `docs/open-backlog.md`; `pnpm bd:check`; write the go-live
  notes of design section 8 into `progress.md`; report to Lan: what changed for users, how to
  try it, strengths and weaknesses of the delivered work, what is left, decisions needed.
- Done when: every gate green with output pasted in `progress.md`; the report is sent.

## Order

A1 → A2 → A3 → A4 → A5 → A6 → A7 → B1 → C1 → C2 → C3 → C4 → C5 → C6 → C7 → C8 → C9 → D1, then
stop. D2 → D3 by the acceptance model.

A5, A6, A7 need A2 and A3. C1 needs only the route names of section 4. C2 needs A4 on the test
stack (B1 done). C4 needs A5; C6 needs A6; C7 needs A7; C8 needs A4. Do not reorder without a
note in `progress.md`.
