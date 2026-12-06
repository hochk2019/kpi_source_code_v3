# Tasks: declarations page upgrade ("Tờ khai"), run 1

> Written 2026-12-06 from Lan's decisions L1 to L6. Epic bead: `cng-s4ca`. Not started.
> Prompt for the executing model: `handoff-prompt.md`.
> Tasks A1 to D1 are run by the executing model in one go. Tasks D2 and D3 are run by a stronger
> model when Lan asks for the acceptance. Run 2 (`.kiro/specs/ecus-operator-attribution/`) starts
> only after D3.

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
   `git reset --hard`, `git clean`; edit a file under `server-v4/src/migration/files/` other than
   the new `021_*` and `index.ts`; touch `data/storage.sqlite`, production or the Docker stack
   `congno-*`; add a dependency; skip or delete a test to get green (the only exception: tests
   of the files deleted in task C9); print or store a secret; change
   `packages/domain/src/reportingLegacyMath.js` or what `computeKPI` returns.
5. **ECUS**: never connect to the real ECUS database from a task of groups A to D1, and never
   call `POST /imports/ecus-preview`, `POST /imports/ecus-commit` without `rawRows`, or
   `POST /sync/run` on the test stack (its ECUS connection is the real one). Never switch the
   schedule on in the test stack. Never write a statement for ECUS that is not a single SELECT.
   Never change `ECUS_INVENTORY_QUERY`.
6. A task is finished only when: steps done; its tests green; every "Verify" command run now and
   its last lines pasted into `progress.md`; the task ticked here; the bead closed (create it
   first: `bd create "declarations <task id> <short title>" -t task -p 2 --parent cng-s4ca`, no
   parentheses in titles); `task.md` updated (5 lines Done / Verify / Risk / Decision / Next);
   `docs/open-backlog.md` reconciled; `pnpm bd:check` OK; then the commit of rule 1.
7. Commit: stage only the files of the task with `git add -- <paths>`; never `git add -A`; never
   stage `.gitignore`, `data/storage.sqlite`, `.devin/config.local.json`, `.tmp/`, `.cutover/`.
   Message in the style of `git log --oneline -8`, saying why; write it to a file and use
   `git commit -F <file>`.
8. Stop and ask Lan (in Vietnamese, 2-3 options, a recommendation) only when: a "Stop if" is hit;
   a file or symbol named in the task does not exist; a test outside the task fails and the cause
   is not your change and is not small; three fix attempts on one problem have failed; a visible
   product choice is not covered by the spec or the mockup. Everything else: decide, note it in
   `progress.md`, continue.
9. Heavy runs (AGENTS.md section 3): one at a time; full suites only through `pnpm test:safe:all`;
   builds only through `pnpm run build:safe`. Single test files:
   `pnpm exec vitest run <file> --maxWorkers=2` (frontend and domain) and the same with
   `--environment node` (files under `tests/server-v4/`).
10. Test stack (AGENTS.md section 8). The API runs `dist/server-v4`: after a server change run
    `pnpm run build:server-v4`, `node .cutover/run-migration.mjs` when a migration was added,
    then restart `pwsh -NoProfile -File .cutover/start-api.ps1` in the background. The UI for a
    browser check: `pwsh -NoProfile -File .cutover/run-ui.ps1` (port 4180). Stop the servers you
    started when the run ends, unless Lan is using them.
11. Shell: commands that need `node` or `pnpm` run in PowerShell (WSL has no node). In WSL bash,
    text between backticks and `$(...)` is executed even inside single quotes or a quoted
    heredoc, and variables in one-line loops get lost: write and edit files that contain
    backticks, `$(` or `$name` with the file tools.
12. Vietnamese text: files are UTF-8 without BOM, LF line ends for new files; read the file again
    after editing. Every sentence a user sees comes from `design.md` section 7.8 (or the tables
    of sections 3 to 6 for server messages); do not reword it.
13. No file of this spec over 400 lines. A pure function reads no clock: `today` and `now` are
    parameters.

---

## Group A: reading (server)

### [x] A1 Migration 021

- Requirements: T7. Design: section 2. Difficulty LOW.
- Files: new `server-v4/src/migration/files/021_declarations_page.ts`; `index.ts` of that
  folder; `tests/server-v4/migrationFiles.test.ts`.
- Steps: copy the structure of `020_team_roster_periods.ts`; build the server; run
  `node .cutover/run-migration.mjs` twice on the test stack.
- Done when (paste the output): the column `late_arrival_at` and the four indexes exist; the
  second run changes nothing.
- Verify: `pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`.

### [x] A2 Page query rules and the in-memory twin (pure)

- Requirements: R3, R4, T2. Design: 3.1, 3.2, last paragraph but one of 3.3. Difficulty MEDIUM.
- Files: new `server-v4/src/modules/declarations/declarationPageQuery.ts`; new
  `tests/server-v4/declarationPageQuery.test.js`.
- Steps: `parsePageQuery`, then `selectPageInMemory` (filter, sort, page, strip, options), then
  `escapeLike`.
- Not allowed: reading the clock; importing a store.
- Tests: the table of 3.1 (11 rows); one test per line of 3.2 on a fixture of 12 records; the
  extra cases listed under the response of 3.3; `escapeLike`: each of the three characters `%`,
  `_` and backslash gets one backslash before it and nothing else changes (input of the six
  characters 5, 0, %, _, a, backslash gives the nine characters 5, 0, backslash, %, backslash,
  _, a, backslash, backslash).
- Verify: the test file; `pnpm run typecheck:server-v4`.

### [x] A3 PostgreSQL page store, service and route `GET /page`

- Requirements: R1, R2, R3, R4, R7.1, T3, T13. Design: 3.3. Difficulty HIGH.
- Files: new `postgresDeclarationPageStore.ts`, `declarationPageService.ts`,
  `declarationPageRoutes.ts`; edit `postgresDeclarationAsyncReader.ts` (export the canonical row
  SQL and `buildCanonicalDeclaration`; no behaviour change), `declarationsRoutes.ts` (register
  the routes before the `/:declarationId` routes, like the reconcile routes),
  `server-v4/src/app/build-v4-app.ts` (pass the pool); tests
  `tests/server-v4/postgresDeclarationPageStore.test.js`, `tests/server-v4/declarationPageRoutes.test.js`.
- Steps: the six store functions in the order of design 3.3; the service; the route with
  `allowPublicViewer`.
- Tests:

  | Case | Expected |
  |---|---|
  | each filter of 3.2 through the store with a fake pool | the WHERE text holds the condition and the value travels as a parameter |
  | `q = "%' OR 1=1 --"` | one parameter holding the escaped text; no quote of `q` in the SQL text |
  | `flags=stale` with active stamp `rs1@2026-11-01` | the SQL of design 3.2 with the stamp as a parameter |
  | `readRowsByIds(['b', 'a'])` when the pool returns a, b | rows in the order b, a |
  | route, PostgreSQL mode, fake store | 200 with the response shape of 3.3; `operator: null` on every row |
  | route, no pool | answers from the twin with the same shape |
  | route as guest | 200 |
  | `month=2026-13` | 400 "Tháng không hợp lệ." |
  | `keysOnly=1` with 600 matches | 500 keys, `total` 600 |

- Done when: on the test stack `GET /api/v4/declarations/page?month=2026-11` returns 50 rows,
  `total` 370 and a strip, in under 150 KiB (paste the size and the time).
- Verify: the two test files; `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`;
  `pnpm test:safe:server`.

### [x] A4 Detail and bulk routes

- Requirements: R5, R6.3, R7.2. Design: section 4. Difficulty MEDIUM.
- Files: extend `declarationPageService.ts` and `declarationPageRoutes.ts`; edit
  `declarationsRoutes.ts` and `build-v4-app.ts` (ports `slipsByDeclaration`, team timeline);
  tests `tests/server-v4/declarationDetailBulk.test.js`.
- Stop if: the slips table has no column that holds the declaration numbers as an array
  (`"references"`). Report what it has.
- Tests:

  | Case | Expected |
  |---|---|
  | detail of a known key | row, events mapped, slips from the port |
  | detail as guest | `events: []`, `eventsHidden: true` |
  | unknown key | 404 "Không tìm thấy tờ khai." |
  | bulk `{ keys: [k1, k2, k3], patch: { nhan_vien: 'Lê Thị Mai' } }`; k2 reviewed, actor not admin; k3 already hers | `changed 1`, `skippedReviewed 1`, `unchanged 1` |
  | bulk with staff and no team; the timeline says "Tổ 2" on the date of k1 | the patch of k1 carries team "Tổ 2" |
  | bulk with 501 keys | 400 "Mỗi lần xử lý tối đa 500 tờ khai." |
  | bulk without session / without the edit permission | 401 / 403 |

- Verify: the test file; typecheck; lint; `pnpm test:safe:server`.

## Group B: synchronisation (server)

### [x] B1 Quiet import and range check

- Requirements: R8. Design: section 5. Difficulty HIGH (the merge is easy to break).
- Files: new `declarationsImportQuiet.ts`; edit `declarationsImportService.ts`
  (`mergeDeclarationRows` only), `declarationsImportPlan.ts`, `declarationsController.ts`; new
  `tests/server-v4/declarationsImportQuiet.test.js`; the existing merge, plan and controller
  tests.
- Steps: rules Q1 to Q5 in order, each with its rows of the test table first.
- Not allowed: changing any other behaviour of the merge; adding code to
  `declarationsImportService.ts` outside `mergeDeclarationRows`.
- Stop if: an existing merge or plan test goes red for a reason other than the five rules.
  Report the test and the diff; do not rewrite it.
- Done when: on the test stack, committing a `rawRows` batch of 6 test declarations twice gives
  `imported 0`, `updated 0` the second time and the same number of `declaration_events`; the
  declarations are deleted afterwards (paste the two results and the counts).
- Verify: the test files; `pnpm test:safe:server`; typecheck; lint.

### [x] B2 Schedule settings and planning (pure)

- Requirements: R9.1 to R9.3, R10.1 to R10.4, T5, T12. Design: 6.1, 6.2. Difficulty MEDIUM.
- Files: edit `ecusSyncConfig.ts` (the object `auto`); new `ecusAutoSyncPlan.ts`,
  `ecusAutoSyncState.ts`; tests `tests/server-v4/ecusAutoSyncPlan.test.js`,
  `tests/server-v4/ecusAutoSyncState.test.js`, the existing `ecusSyncConfig` tests.
- Tests: every table of design 6.2; `auto` normalisation: missing object → defaults; each field
  out of range → its default; `workStart` after `workEnd` → both defaults; a patch of one field
  keeps the others; `normalizeAutoSyncState(null)` → empty state; more than 20 `lateArrivals` →
  20 kept; more than 200 `unresolved` → 200 kept.
- Not allowed: `new Date()` without an argument, `Date.now()`, `node-cron` in these files.
- Verify: the test files; typecheck.

### [x] B3 Inventory query and bridge function

- Requirements: R10.1, R14.1, T6. Design: 6.3. Difficulty LOW.
- Files: new `packages/backend-shared/src/ecus/inventoryQuery.js`, `inventoryQuery.d.ts`; edit
  `bridgeService.js`, `bridgeService.d.ts`, `index.js`, `index.d.ts` of that folder and
  `server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts`; tests
  `tests/server-v4/ecusInventoryQuery.test.js`.
- Tests:

  | Case | Expected |
  |---|---|
  | query text, whole words, case-insensitive | none of INSERT, UPDATE, DELETE, MERGE, DROP, ALTER, CREATE, TRUNCATE, EXEC, EXECUTE, INTO |
  | query text | has `@from`, `@to`, exactly one `dbo.` and one `WITH (NOLOCK)`, no `;` |
  | `fetchDeclarationInventory` with a fake pool | one `query` call with the constant; inputs `from` and `to`; returns the recordset |
  | no server configured | rejects with the sentence `fetchDeclarations` uses |

- Verify: the test file; `pnpm run typecheck:server-v4`; `pnpm test:safe:server`.

### [x] B4 State store, lock and late marking

- Requirements: R9.3, R10.2, R10.4. Design: 6.4. Difficulty MEDIUM.
- Files: new `postgresEcusAutoSyncStore.ts`; tests
  `tests/server-v4/postgresEcusAutoSyncStore.test.js`.
- Stop if: design 6.4 "Stop if".
- Tests (fake pool):

  | Case | Expected |
  |---|---|
  | `withRunLock`, lock query returns true | `fn` runs; `pg_advisory_unlock` is called; the client is released |
  | lock query returns false | `{ ran: false }`; `fn` not called; the client is released |
  | `fn` throws | unlock and release still happen; the error is thrown on |
  | `readKnownNumbers('2025-11-01')` | one query for declarations from `2025-10-01`, one for `delete.hard` events; `decl-10859201766` and `decl-10859201766_a` both give `10859201766` |
  | `markLateArrivals` | the statement of design 6.4, parameters in the order since, grace, trackingSince; rows mapped to `{ month, count }` |
  | `writeState` then `readState` | the same state |

- Done when: phase `f` of design 8.2 run by hand with SQL on the test stack: two test rows, one
  marked (paste the rows; delete them).
- Verify: the test file; typecheck; lint.

### [x] B5 Service, ticker and routes

- Requirements: R9, R10, R11, R7.3. Design: 6.5, 6.6. Difficulty HIGH.
- Files: new `ecusAutoSyncService.ts`, `ecusAutoSyncRoutes.ts`; edit
  `declarationsImportJobService.ts` (`createCommitJobAndWait`), `declarationsRoutes.ts`,
  `build-v4-app.ts` (start the ticker in PostgreSQL mode unless `KPI_ECUS_AUTO_SYNC=off`; stop
  it in dispose), `.cutover/start-api.ps1` is NOT edited (rule 5: the ticker of the test stack
  stays harmless because the schedule is off there); tests
  `tests/server-v4/ecusAutoSyncService.test.js`, `tests/server-v4/ecusAutoSyncRoutes.test.js`,
  the job service test.
- Tests: the service table of design 6.5; the route tests listed at the end of 6.6; ticker with
  fake timers: `dueRun` `none` → nothing; a due run → `run` called once; a tick during a run →
  ignored; `stop()` → no more ticks; `KPI_ECUS_AUTO_SYNC=off` → not started.
- Not allowed: running against ECUS (rule 5). All ECUS access is a fake runner.
- Done when: on the test stack `GET /api/v4/declarations/sync/status` answers `enabled: false`,
  `health: 'off'` as admin and as guest (paste both).
- Verify: the test files; typecheck; lint; `pnpm test:safe:server`.

## Group C: browser

Before C2: screenshots of the list at 1440 and 390, light and dark, into
`.tmp/declarations/before/` (or reuse `.tmp/declarations-baseline/before-*.png` when present).

### [x] C1 `explainKPI` (pure)

- Requirements: R5.4, T4. Design: 7.5. Difficulty MEDIUM.
- Files: new `packages/domain/src/kpiExplain.js`, `kpiExplain.d.ts`; `index.js` and `index.d.ts`
  of that folder only if sibling modules are exported there; new `tests/kpiExplain.test.js`.
- Not allowed: changing what `computeKPI` returns for any input (run its existing tests).
- Verify: the test file; the existing tests of `reportingKpiComputation`;
  `pnpm run typecheck:frontend`; `pnpm run typecheck:server-v4`.

### [x] C2 API client, URL state, text, page hook

- Requirements: R3.5, R1.1. Design: 7.2, 7.8. Difficulty MEDIUM.
- Files: new `declarationsApi.js`, `declarationsCopy.js`, `model/urlState.js`,
  `model/rowView.js`, `useDeclarationsPage.js` in `src/components/declarations/`; tests
  `tests/declarationsUrlState.test.js`, `tests/declarationsApi.test.js`,
  `tests/useDeclarationsPage.test.jsx`.
- Tests: URL round trip of every managed parameter; defaults not written; other parameters
  kept; `?tab=import&noStaff=1` → flags `noStaff` and the legacy parameter removed; the same
  for `needsReconcile=1` → `stale`; `q` typed → one request after 300 ms, the older request
  aborted; a filter change sets `page` 1; API errors become the sentence `loadError`.
- Verify: the tests; `pnpm run typecheck:frontend`; `pnpm lint`.

### [ ] C3 Strip, toolbar, table; the tab uses the new list

- Requirements: R1.3, R2, R3.1 to R3.4, R4, R7.1. Design: 7.1, 7.3. Difficulty HIGH.
- Files: new `DeclarationsListTab.jsx`, `DeclNumbersStrip.jsx`, `DeclToolbar.jsx`,
  `DeclTable.jsx`; edit `src/components/importWorkspace/ImportWorkspacePage.tsx` (render the new
  tab); tests `tests/declarationsListTab.test.jsx`, `tests/declarationsTable.test.jsx`.
- Tests: one page request at mount and none for `decl_rows_v1`; skeleton rows while loading and
  no empty sentence; strip numbers are toggle buttons with the accessible name "Lọc: …", a 0 is
  plain text; clicking a number sets the flag in the URL and requests again; month buttons;
  sort buttons set `aria-sort`; the two empty states with their buttons; guest: no checkbox
  column; columns hidden by width through CSS classes (assert the classes of design 7.3).
- Done when: screenshots at 1440, 1024, 768, 390, light and dark, opened and compared with the
  mockup; no sideways page scroll; first row within 220 px at 1440x900 (paste the measurement).
- Verify: the tests; typecheck; lint; the review protocol of `kpi-ui-craft` section 11 on the
  new files.

### [ ] C4 Detail panel: information, edit, history

- Requirements: R5.1 to R5.3, R5.5, R5.6, R7. Design: 7.4. Difficulty HIGH.
- Files: new `DeclDetailPanel.jsx`, `DeclEditForm.jsx`, `DeclHistoryTab.jsx`,
  `dialogs/ConfirmDeleteDialog.jsx`; tests `tests/declarationsDetailPanel.test.jsx`.
- Tests: row click opens the panel and writes `decl` to the URL; Escape closes and returns
  focus; staff change → `POST /bulk` with the one key; licence change → `PATCH`; success toast
  only after the response; a 409 keeps the form and shows "Không lưu được: …"; reviewed and not
  admin → the sentence `locked`, no form; guest → no form, history sentence; "Đánh dấu đã rà
  soát" → review route then reload; "Xoá tờ khai" asks first; a deleted row shows "Khôi phục".
- Verify: the tests; typecheck; lint; review protocol.

### [ ] C5 Panel tab "Điểm KPI"

- Requirements: R5.4, L4. Design: 7.4 third bullet, 7.5. Difficulty MEDIUM.
- Files: new `DeclKpiTab.jsx`; tests `tests/declarationsKpiTab.test.jsx`.
- Tests: the lines of `explainKPI` and the total shown with one decimal in Vietnamese format;
  the rule set name; a row with no group → the sentence of 7.8; slips listed with signed points
  and status; the slip link carries `month` and `slip`; "Thêm phiếu điểm" navigates to
  `?tab=adjustments&new=1&ref=<full number>`; hidden for guests.
- Verify: the tests; typecheck; lint.

### [ ] C6 Bulk bar and dialogs

- Requirements: R6. Design: 7.6. Difficulty HIGH.
- Files: new `DeclBulkBar.jsx`, `dialogs/AssignDialog.jsx`, `dialogs/ReconcileDialog.jsx`;
  tests `tests/declarationsBulk.test.jsx`.
- Tests: the bar appears with the count; "Chọn tất cả … khớp bộ lọc" requests `keysOnly=1`;
  total above 500 → the sentence `bulkLimit`, nothing selected beyond the page; assign → one
  `POST /bulk` with the keys and the result sentence built from the answer (cases: all changed;
  some unchanged and locked; some failed); review and unreview; reconcile: preview, then apply
  with `expectedWillChange`, a 409 asks for a new preview; delete with reason; after each
  action the selection is cleared and the list reloads; read-only user: no bar.
- Verify: the tests; `pnpm test:safe`; typecheck; lint; review protocol.

### [ ] C7 Status line, schedule settings, bell

- Requirements: R9.5, R11, R7.3. Design: 7.7 first three bullets, 6.1. Difficulty MEDIUM.
- Files: new `SyncStatusLine.jsx`, `useSyncStatus.js`, `useSyncInbox.js`; edit
  `settings/EcusFilterScheduleForm.tsx`, `importWorkspaceCopy.settings.ts`,
  `importWorkspaceTypes.ts`, `src/components/NotificationCenter.tsx`; tests
  `tests/declarationsSyncStatus.test.jsx`, `tests/useSyncInbox.test.jsx`, the settings form
  test, the notification centre test.
- Tests: one sentence per `health` value; "Đồng bộ ngay" only with the permission; 202 → toast
  and polling every 5 s until `running` is false, then the list reloads; 409 → the busy
  sentence; settings: each field validated by the table of 6.1, the save sends `enabled` and
  `auto` with `preservePassword: true` and does not send `connection`; inbox: no request without
  a signed-in user; items add to the bell count; "Đã xem" posts the ack and hides the item.
- Verify: the tests; typecheck; lint; review protocol.

### [ ] C8 Excel export and saved filters

- Requirements: R12, R3.6. Design: 7.7 last three bullets. Difficulty MEDIUM.
- Files: new `exportDeclarations.js`; extend `DeclToolbar.jsx`; tests
  `tests/declarationsExport.test.js`, `tests/declarationsPresets.test.jsx`.
- Tests: 450 rows → 3 page requests of 200 in the current sort and one workbook with the header
  row of design 7.7 and 450 rows; total 20,001 → the limit sentence and no request for rows;
  saving a preset stores the query without `page`, `decl`, `dtab`; applying it restores the
  filters; deleting it.
- Verify: the tests; typecheck; lint.

### [ ] C9 Remove the old list

- Requirements: T1, R13. Difficulty MEDIUM (deleting the wrong file breaks the wizard).
- Steps:
  1. `git grep -n "dataImporter/" -- src tests` and `git grep -n "ImportListTab" -- src tests`:
     write the list of importers into `progress.md`.
  2. Delete `src/components/importWorkspace/ImportListTab.tsx`, then each file of
     `src/components/dataImporter/` that no file outside the set being deleted imports (the
     wizard, the reconcile dialog you moved, the rules editor and the tests of kept files are
     "outside"). Repeat until nothing more can go. Keep everything still imported.
  3. Delete the tests of deleted files only. Remove copy keys of
     `importWorkspaceCopy.*` that nothing uses any more.
  4. `git grep -n "decl_rows_v1" -- src`: the list must not appear; other pages may.
- Stop if: a file you want to delete is imported by a file you must keep and the import is not
  trivially dead.
- Done when: the list of deleted and kept files is in `progress.md`.
- Verify: `pnpm test:safe`; `pnpm run typecheck:frontend`; `pnpm lint`; `pnpm run build:safe`.

## Group D: acceptance

### [ ] D1 API acceptance, speed, gates, handover (executing model)

- Requirements: R1.2, R14.2. Design: 8.2, 8.3. Difficulty HIGH.
- Files: new `.cutover/accept-declarations-api.mjs`, `.cutover/measure-declarations.mjs` (both
  gitignored).
- Steps:
  1. `pnpm lint`; `pnpm run typecheck:frontend`; `pnpm run typecheck:server-v4`;
     `pnpm test:safe:all`; `pnpm run build:safe` (one at a time).
  2. Restart the test stack on the new build (rule 10; UI through
     `pwsh -NoProfile -File .cutover/run-ui-preview.ps1`).
  3. Run the API acceptance script twice: only PASS, counts equal before and after.
  4. Run the speed script: all limits of design 8.3 met; paste the five times and the size.
  5. Open a bead for reading `/imports/alerts` and `/reporting/view` by period (out of scope
     here). Update `progress.md` (handover entry: what was built, every gate with its output
     lines, the commit list, decisions taken under rule 8, what you are unsure about),
     `task.md`, `docs/open-backlog.md`; `pnpm bd:check`.
- Report to Lan in Vietnamese: what changed for users; how to try it (URL, account, steps);
  each gate with its result; the local commits; what is left for D2 and D3; that nothing was
  pushed and that the schedule was never switched on.

### [ ] D2 Browser acceptance and UI review (acceptance model)

- Files: new `.cutover/accept-declarations-ui.mjs` (pattern
  `.cutover/accept-point-slips-ui.mjs`; 1 worker; port 4180).
- Checks: open the list from the navigation; period, search (also 6 digits across months), each
  filter and strip flag, sort, paging, reload keeps the view, legacy links `noStaff=1`,
  `needsReconcile=1`; panel: information, edit staff and licences, review, delete and restore,
  KPI lines equal the "Điểm" cell, add-slip link opens the slip form prefilled; bulk: assign,
  review, reconcile, delete, the 500 limit; export opens as a workbook with the right row count;
  saved filter; status line and settings form (save, reload, values kept; switch left off);
  roles: administrator, staff account, guest (no write control, no 401 or 403, no console
  error); viewport matrix 1440, 1024, 768, 390, light and dark: no sideways scroll, first row
  within 220 px; every screenshot opened and compared with `mockup.html`; review protocol of
  `kpi-ui-craft` section 11 on `src/components/declarations`.
- Done when: every check is PASS or listed as a finding with a severity; test data cleaned.

### [ ] D3 Real synchronisation test, final gate, bookkeeping (acceptance model)

- Steps:
  1. Review the commits of this spec against `design.md`: blocking, should fix, note.
  2. With Lan's agreement in that session, on a scratch database only
     (`.cutover/loadtest-ecus.mjs`: `setup`, `serve`): real ECUS, read only. Commit 90 days,
     then the same 90 days again: the second run must report `imported 0` and `updated` at most
     1% of the rows (they are real changes in ECUS during the test), and the event count must
     grow by no more than that. Then one full run of the service (`POST /sync/run` on the
     scratch API with the schedule enabled there): the inventory finds the missing declarations
     of 13 months, the backfill adds them, a second run finds none; print `lastInventory`.
     Measure the list on that database. Drop the scratch database.
  3. Fix what was found (small: with a regression test first; large: a bead under `cng-s4ca`).
  4. `pnpm lint`; both typechecks; `pnpm test:safe:all`; `pnpm run build:safe`; the two scripts
     of D1 again.
  5. Compare `.kiro/specs/ecus-operator-attribution/` with the code that now exists and correct
     its file names and insertion points (its task A0).
  6. Close beads `cng-s4ca.1`, `cng-s4ca.2`, `cng-1wzd` when their checks pass; write the
     go-live notes of design section 9 into `progress.md`; update `task.md`,
     `docs/open-backlog.md`; `pnpm bd:check`; local commit, no push.
- Report to Lan in Vietnamese: what changed for users, how to try it, a table of the gates with
  their real output, strengths and weaknesses of the work with evidence, the findings fixed and
  left, the decisions Lan must take (each with 2 or 3 options and a recommendation), and that
  nothing was pushed.

## Order

```
A1 -> A2 -> A3 -> A4
B1 -> B2 -> B3 -> B4 -> B5
C1 -> C2 -> C3 -> C4 -> C5 -> C6 -> C7 -> C8 -> C9
A4, B5, C9 -> D1 -> D2 -> D3
```

Run it in this single order: A1, A2, A3, A4, B1, B2, B3, B4, B5, C1, C2, C3, C4, C5, C6, C7, C8,
C9, D1. Then stop: D2 and D3 belong to the acceptance model.
