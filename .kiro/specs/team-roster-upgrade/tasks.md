# Tasks: team roster upgrade

> Written 2026-12-03 from Lan's decisions L1 to L7; approved by Lan the same day. Epic bead: see
> `progress.md`. Not started. Prompt for the executing model: `handoff-prompt.md`.
> This spec is task 3.4 of `.kiro/specs/ui-refresh-2026`; tick 3.4 there when D3 is done.

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`requirements.md`, `design.md`, `progress.md`, then the task. For tasks of group C also read
`.devin/skills/kpi-ui-craft/SKILL.md` and open `mockup.html` in a browser.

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
   the new `020_*` and `index.ts`; touch `data/storage.sqlite`, production, the real ECUS database
   or the Docker stack `congno-*`; add a dependency; skip or delete a test to get green (the tests
   of the files deleted in task C9 are the only exception); print secrets.
5. Stop and ask Lan (in Vietnamese, 2-3 options, a recommendation) only when: a "Stop if" is hit;
   a file or symbol named in the task does not exist; a test outside the task fails and the cause
   is not your change and is not small; three fix attempts on one problem have failed; a visible
   product choice is not covered by the spec. Everything else: decide, note it in `progress.md`,
   continue.
6. A task is finished only when: steps done; its tests green; every "Verify" command run now and
   its last lines pasted into `progress.md`; the task ticked here; the bead closed (create it
   first: `bd create "team-roster <task id> <short title>" -t task -p 2 --parent <epic id in progress.md>`,
   no parentheses in titles); `task.md` updated (5 lines Done / Verify / Risk / Decision / Next);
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
   `pwsh -NoProfile -File .cutover/start-api.ps1` in the background (the running process keeps the
   old build in memory). Stop the servers you started when the run ends.
10. Shell: commands that need `node` or `pnpm` run in PowerShell (WSL has no node). In WSL bash,
    text between backticks is executed even inside single quotes or a quoted heredoc, and
    variables in one-line loops get lost: write and edit files that contain backticks with the
    file tools, put longer shell logic in a script file, pass commit messages with
    `git commit -F <file>`.
11. Vietnamese text: files are UTF-8 without BOM; read the file again after editing. Every
    sentence a user sees comes from `design.md` section 4.3 or 6; do not reword it.

Names for anything written to the test stack start with `ACCEPT`; MSTs `0999000021` to
`0999000029`. Delete what you create; print row counts before and after.

---

## Group A: rules and database

### [x] A1 Aliases in the roster sanitizers and in `mapMemberNamesToTeams`

- Requirements: R6.3, R2.2 (document part). Design: 5.7, 5.1 (first paragraph), section 2 (wire shape).
- Files: `packages/domain/src/reportingLegacySupport.js` (+ `.d.ts`), `src/lib/teamRoster.js`,
  `server-v4/src/modules/teams/teamRosterDocument.ts`; tests `tests/reportingLegacySupport.test.js`,
  `tests/teamRosterStore.test.js`, new `tests/server-v4/teamRosterDocument.test.js`.
- Steps:
  1. Tests first: the three rows of the table of design 5.7 against **both** copies; for
     `normalizeTeamRoster`: a document with every optional field of design section 2 comes back
     with them; `{ version: 1, teams: [...] }` comes back with exactly the keys of today; a
     membership with `from: '2026-02-30'` is dropped; `revision: -1` is dropped.
  2. `sanitizeMember`, `sanitizeTeam`, `sanitizeRoster`, `deepCloneRoster`, `mapMemberNamesToTeams`
     in both JavaScript copies (design 5.7). Keep the two copies textually parallel.
  3. `teamRosterDocument.ts`: types and `normalizeTeamRoster` (design 5.1).
- Not allowed: changing the built-in `DEFAULT_ROSTER`; changing what a roster without the new
  fields produces; touching `reportingLegacyMath.js`.
- Done when: new tests green; `git grep -ln "mapMemberNamesToTeams\|normalizeTeamRoster\|sanitizeRoster" tests`
  files all green untouched (except the three test files above).
- Verify: `pnpm exec vitest run tests/reportingLegacySupport.test.js tests/teamRosterStore.test.js tests/teamRosterSqlite.test.js --maxWorkers=2`;
  `pnpm exec vitest run tests/server-v4/teamRosterDocument.test.js tests/server-v4/postgresTeamRosterAsyncReader.test.js tests/server-v4/sqliteTeamsStore.test.js --environment node --maxWorkers=2`;
  both typechecks; `pnpm lint`.
- Difficulty: LOW. Trap: existing tests compare whole objects, so never add a key with an empty value.

### [x] A2 `teamTimeline.js` (pure)

- Requirements: R1. Design: section 3.
- Files: new `packages/domain/src/teamTimeline.js`, `teamTimeline.d.ts`; `packages/domain/src/index.js`;
  new `tests/teamTimeline.test.js` (pattern `tests/ruleTimeline.test.js`).
- Steps: 1. Test file with fixture `R` and every row of the tables of section 3 (14 rows, the two
  extra cases under the table, `periodsOfMember`, `lastDayOfMonth`). 2. The four functions.
  3. Export from `index.js`; write the `.d.ts` (pattern `ruleTimeline.d.ts`).
- Not allowed: reading the clock; importing anything but the three functions and `isYmd` named in
  section 3; changing `reportingLegacySupport.js`.
- Done when: all rows green; a Node import of `packages/domain/src/index.js` lists the four names.
- Verify: `pnpm exec vitest run tests/teamTimeline.test.js --maxWorkers=2`; both typechecks; `pnpm lint`.
- Difficulty: LOW.

### [x] A3 Migration 020

- Requirements: R2.1. Design: section 2.
- Files: new `server-v4/src/migration/files/020_team_roster_periods.ts`; `index.ts` of that folder;
  `tests/server-v4/migrationFiles.test.ts`.
- Steps: 1. Extend the test the way migration 019 was added to it. 2. Write the file (shape of
  `016_mst_assignment_periods.ts`; copy its trigger function and trigger, renamed, comparing
  `member_id`). 3. Register it. 4. On the test stack: print the counts of `teams`, `team_members`;
  run `node .cutover/run-migration.mjs` twice; print the count of `team_memberships` (equals the
  number of active members both times) and confirm no row has an empty `legacy_member_id` or
  `legacy_team_id`.
- Not allowed: `CREATE EXTENSION`; editing migrations 001 to 019; an `EXCLUDE` constraint (needs an extension).
- Done when: tests green; the second run changes nothing.
- Verify: `pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js --environment node --maxWorkers=2`;
  the output of step 4.
- Difficulty: MEDIUM. Stop if the first run fails on existing data.

### [x] A4 `teamRosterPlan.ts` (pure commands)

- Requirements: R3.1, R3.4. Design: section 4 (4.1 to 4.4).
- Files: new `server-v4/src/modules/teams/teamRosterPlan.ts`; new `tests/server-v4/teamRosterPlan.test.js`.
- Steps: 1. Types and `TeamPlanError`. 2. One test per row of the table of section 4 (34 rows),
  each red then green, in table order; assert state, event types and payloads, effects, and for
  errors `code`, `statusCode` and the exact message. 3. `toRosterDocument` with its test.
  4. A last test: the input state is not mutated (deep-freeze `S` before every call).
- Not allowed: reading the clock or the database; importing `randomUUID`; functions over 60
  lines (one function per command type).
- Done when: 34 rows + `toRosterDocument` + immutability green.
- Verify: `pnpm exec vitest run tests/server-v4/teamRosterPlan.test.js --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.
- Difficulty: HIGH (rules of `moveMember`: rows 17 to 21 are the core; do them one at a time).
  Stop if `slugify` does not give `team-to-3` for row 1 or `team-to-2-le-van-an` for row 11: report
  what it gives.

### [x] A5 `teamMembershipReconcile.ts` and `teamsOverview.ts` (pure)

- Requirements: R5.1 (plan part), R7.1 (plan part). Design: 4.5, 5.3.
- Files: new `server-v4/src/modules/teams/teamMembershipReconcile.ts`, `teamsOverview.ts`; new
  `tests/server-v4/teamMembershipReconcile.test.js`, `tests/server-v4/teamsOverview.test.js`.
- Steps: 1. The five rows of 4.5, plus "a period of a member not in the list is untouched".
  2. The rows of the table of 5.3.
- Not allowed: database access; changing `teamTimeline.js`.
- Verify: `pnpm exec vitest run tests/server-v4/teamMembershipReconcile.test.js tests/server-v4/teamsOverview.test.js --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.
- Difficulty: LOW.

## Group B: server

### [x] B1 Reader returns the extended document

- Requirements: R2.2. Design: 5.1.
- Files: `server-v4/src/modules/teams/postgresTeamRosterAsyncReader.ts`; new
  `server-v4/src/modules/teams/postgresTeamCommandsStore.ts` (only `rowsToRosterState` and the read
  SQL constants in this task); `tests/server-v4/postgresTeamRosterAsyncReader.test.js`.
- Steps: 1. Tests: extras present → document has `revision`, `leadMemberId`, `aliases`, `departed`,
  `formerTeams`, `memberships`; an extra query that throws (fake pool rejects any SQL containing
  `team_memberships`) → exactly today's document; an inactive member is not in `teams[].members`.
  2. `rowsToRosterState` (pure, exported, own tests in the same file). 3. The reader.
- Not allowed: changing the two existing queries or `buildRosterSnapshot`; letting an error of the
  extras reach the caller.
- Done when: the existing tests of the file are green untouched and the new ones are green.
- Verify: `pnpm exec vitest run tests/server-v4/postgresTeamRosterAsyncReader.test.js tests/server-v4/postgresTeamsRoute.test.js --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`.
- Difficulty: MEDIUM.

### [x] B2 Command store

- Requirements: R3, R4, R7 (facts and history). Design: 5.2.
- Files: `postgresTeamCommandsStore.ts`, `teamsStore.ts`, `postgresTeamsStore.ts` (export
  `LOCK_TEAM_ROSTER_SQL`; delegate the four new methods); new
  `tests/server-v4/postgresTeamCommandsStore.test.js` (fake pool, pattern
  `tests/server-v4/postgresMstReapplyStore.test.js`).
- Steps (each with its test first):
  1. `applyCommand` happy path for `createTeam`: order of statements is lock, revision, three
     reads, upserts, delete + insert of periods, insert of events, MST sync, read back; all on one
     client between `BEGIN` and `COMMIT`.
  2. Stale revision → `roster_stale`, `ROLLBACK`, no write statement.
  3. `renameTeam` → the three `UPDATE`s of step 6 of design 5.2 and the counts in the event payload.
  4. `moveMember` with `updateDeclarations`: candidates read, count mismatch → `preview_stale` and
     no write; match → `UPDATE declarations`, `INSERT INTO declaration_events` with the payload of
     design 5.2, count in `member_moved`.
  5. `removeMember`: any guard count above 0 → `member_in_use`; all 0 → the member row is deleted.
  6. A plan error (`team_name_taken`) → `ROLLBACK`, error passed through.
  7. `previewMove`, `readHistory` (`before` → `WHERE id < $2`, `ORDER BY id DESC LIMIT $1`,
     `nextBefore` = the smallest id returned when the page is full, else null), `readOverviewFacts`.
- Not allowed: changing `syncMstAssignmentsWithRoster`; touching reviewed or deleted declarations;
  string-built SQL with values (parameters only); a file over 800 lines (split the SQL constants
  into `teamCommandsSql.ts` if needed).
- Done when: all tests green; `postgresTeamsHqAgenciesStoreTransaction.test.js` and
  `postgresTeamsStoreStableIds.property.test.js` green untouched.
- Verify: `pnpm exec vitest run tests/server-v4/postgresTeamCommandsStore.test.js tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js tests/server-v4/postgresTeamsStoreStableIds.property.test.js tests/server-v4/mstRosterSync.test.js --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.
- Difficulty: HIGH. Stop if `kpi_adjustments`, `auth_accounts` or `declaration_events` do not have
  the columns named in design 5.2 (check with `git grep -n` in `server-v4/src/migration/files`).

### [x] B3 The old whole-roster write stays safe

- Requirements: R5. Design: 5.2 (last block), 4.5.
- Files: `server-v4/src/modules/teams/postgresTeamsStore.ts`;
  `tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js` (add tests; change an existing
  expectation only where it asserts the exact text of the two `DELETE` statements).
- Steps: 1. Tests: both stale deletes contain `active = 1`; with the table present the ops of
  `planMembershipReconcile` are applied and one `roster_replaced` event is inserted; a lead who is
  not in the team is cleared; with `to_regclass` answering not ready none of the additions run.
  2. The three changes of design 5.2.
- Not allowed: changing `matchRosterRowIds`, the upsert statements or the order of the existing
  statements; removing the old write path.
- Done when: the property test and the transaction tests are green.
- Verify: the same command as B2.
- Difficulty: MEDIUM. Trap: fake pools of older tests answer unknown SQL with an empty result;
  the guard must treat "no row" as not ready.

### [x] B4 Service, controller, routes

- Requirements: R3, R4.2, R7, T19, T20. Design: 5.4, 5.3 (service part).
- Files: `teamsService.ts`, `TeamsController.ts`, `teamsRoutes.ts`; `tests/server-v4/postgresTeamsRoute.test.js`
  (add), new `tests/server-v4/teamsCommandsRoute.test.js`.
- Steps: 1. Route tests of design section 7 ("Server routes"): 401, 403, guest reads `overview`
  and `history`, guest gets `canEdit: false` and `accountByMember: null`, a user with
  `accountManage` gets accounts, 501 with a store that lacks `applyCommand`, zod refusals (unknown
  command type, missing `expectedRevision`, `limit` 0), a `TeamPlanError` becomes
  `{ ok: false, error: { code, message } }` with its status. 2. Service methods `getOverview`,
  `getHistory`, `previewMove`, `runCommand` (`today` and `now` computed here). 3. Controller and
  routes; `allowPublicViewer` on the two `GET`s (pattern `mstAssignmentsRoutes.ts`).
- Not allowed: changing `GET /` and `PUT /`; sending accounts to a caller without `accountManage`.
- Verify: `pnpm exec vitest run tests/server-v4/postgresTeamsRoute.test.js tests/server-v4/teamsCommandsRoute.test.js --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.
- Difficulty: MEDIUM.

### [x] B5 Reports take person and team from the timeline

- Requirements: R6.1. Design: 5.5.
- Files: `packages/domain/src/reportingLegacyMath.js`; new `tests/reportTeamTimeline.test.js`.
- Steps: 1. Before any change run the report tests listed under Verify and keep the output
  (baseline). 2. New test through `buildReportData` with roster `R` of design section 3 and three
  declarations of "Nguyễn Thị Hương" (2026-11-20, 2026-12-05, and one stored with staff "Huong NT"
  dated 2026-12-06) plus one adjustment of month 2026-11 without a team and one of 2026-12 with
  team "Tổ 1": team "Tổ 1" has 1 declaration, "Tổ 2" has 2; one staff entry "Nguyễn Thị Hương"
  with 3 declarations; the November adjustment lands in "Tổ 1", the December one in "Tổ 1"
  (stored team wins). 3. The two blocks of design 5.5.
- Not allowed: changing any other line of `buildReportData`; changing a test of the baseline.
- Done when: the new test is green and the baseline tests give the same result as in step 1.
- Verify: `pnpm exec vitest run tests/reportTeamTimeline.test.js tests/legacyReportingBridge.test.js tests/reportingReadModels.test.js tests/reportingKpiComputation.test.js tests/reportingLegacyMathDependencies.test.js --maxWorkers=2`;
  `pnpm exec vitest run tests/server-v4/reportingService.test.js tests/server-v4/reportingTimeline.service.test.ts tests/server-v4/reportingRuntime.test.js --environment node --maxWorkers=2`.
- Difficulty: MEDIUM. Stop if a baseline test changes: paste the diff of the assertion.

### [x] B6 Import stamps the team of the day and resolves aliases

- Requirements: R6.2. Design: 5.6.
- Files: `server-v4/src/modules/declarations/importAssigneeLookup.ts`, `declarationsImportPlan.ts`;
  `tests/server-v4/importAssigneeLookup.test.js`, `tests/server-v4/declarationsImportPlan.test.ts`.
- Steps: 1. The four rows of the table of 5.6 (first two in the lookup test, last two in the plan
  test with a lookup stub that has `canonicalStaff`). 2. Code.
- Not allowed: changing `resolveAssignee`; overwriting a team a row already carries.
- Verify: `pnpm exec vitest run tests/server-v4/importAssigneeLookup.test.js tests/server-v4/declarationsImportPlan.test.ts --environment node --maxWorkers=2`;
  `pnpm run typecheck:server-v4`.
- Difficulty: LOW.

## Group C: interface

Every task of this group ends with the review protocol of the UI skill (section 11) on the files it
touched, pasted into `progress.md`.

### [x] C1 API client, copy and pure models

- Requirements: R8 (foundation). Design: 6.9, 6.5, 6.7, 6.8.
- Files: `src/lib/apiRoutes.js`; new `src/components/team-roster/teamRosterApi.js`,
  `teamRosterCopy.js`, `model/rosterView.js`, `model/eventText.js`, `model/urlState.js`,
  `model/exportWorkbook.js`; new tests `tests/teamRosterApi.test.js`, `tests/teamRosterView.test.js`,
  `tests/teamRosterEventText.test.js`, `tests/teamRosterUrlState.test.js`,
  `tests/teamRosterExportWorkbook.test.js`.
- Steps: 1. `rosterView`: every row of the tables of 6.9 (`monthRanges`, `buildRosterGroups`) and `leadNamesByTeam`. 2. `eventText`:
  every row of 6.5. 3. `urlState`: read defaults, write keeps `tab` and unknown params, defaults not
  written. 4. `exportWorkbook`: row builders of 6.7 for roster `R`. 5. API client (pattern
  `mstPeriodsApi.js`; tests with an injected `request`). 6. Copy file: every sentence of 6.1 to 6.6.
- Not allowed: React in `model/*`; sentences outside the copy file; `Math.random` or the clock in
  the models (the month and today come in as arguments).
- Verify: `pnpm exec vitest run tests/teamRosterApi.test.js tests/teamRosterView.test.js tests/teamRosterEventText.test.js tests/teamRosterUrlState.test.js tests/teamRosterExportWorkbook.test.js --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`.
- Difficulty: LOW.

### [x] C2 The page, read-only: numbers line, toolbar, table

- Requirements: R8.1, R8.7, R8.8, R8.9, L4. Design: 6.1, 6.2, 6.8, 6.9.
- Files: new `TeamRosterPage.jsx`, `TeamNumbersStrip.jsx`, `TeamToolbar.jsx`, `TeamRosterTable.jsx`,
  `useTeamOverview.js`, `useMonthStats.js`; `src/components/TeamManager.tsx` (thin wrapper); new
  `tests/teamRosterPage.test.jsx`, `tests/teamRosterTable.test.jsx`.
- Steps: 1. Component tests with a stub API and stub stats: groups and rows of roster `R`; lead
  badge; aliases in brackets; links of 6.2 have the exact `href`; search hides rows; the switch
  shows the group "Đã nghỉ"; the header has two levels, "Tháng <p>" and "Tháng <m>" above
  "Tờ khai" and "Điểm", previous month first, and with `today` in January it reads "Tháng 12" and
  "Tháng 1"; the previous month failing alone shows "—" only in its two columns
  and the line with "Tải lại"; with
  `canEdit: false` no menu button and no "Thêm" button exists; empty roster shows the empty state.
  2. Hooks. 3. Components. 4. Wire `TeamManager.tsx`. Menus are rendered but their items only call
  `onAction(type, target)`; the page ignores them until C3.
- Not allowed: a card around the table; a second page title; raw palette classes, hex colours,
  `backdrop-blur`, `transition-all`; emoji; pagination; fetching inside the table component.
- Done when: tests green; on the test stack (after B4 is deployed there) the page shows the real
  roster at 1440 and 390; first member row within 220px of the content top at 1440x900
  (`node .cutover/measure-shell.mjs --phase 1` where it applies, else measure in a probe script).
- Verify: `pnpm exec vitest run tests/teamRosterPage.test.jsx tests/teamRosterTable.test.jsx --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`; one screenshot at 1440 opened and described in `progress.md`.
- Difficulty: MEDIUM.

### [x] C3 Team actions

- Requirements: R8.2, R8.6 (page part), R3.2 (interface part). Design: 6.6 (rows Thêm tổ, Đổi tên
  tổ, Chọn trưởng tổ, Xóa tổ; "Đưa lên" / "Đưa xuống"; lead from the row menu).
- Files: new `dialogs/TeamDialog.jsx`, `dialogs/LeadDialog.jsx`; `TeamRosterPage.jsx`; new
  `tests/teamRosterTeamActions.test.jsx`.
- Steps: 1. Tests: each dialog sends exactly the command of design 4.1 with the revision of the
  overview; success → toast text of 6.6, overview reloaded, shared keys refreshed; a server error
  stays in the dialog with `role="alert"`; `roster_stale` shows "Tải lại"; "Đưa lên" on the first
  team is disabled; reorder sends every active team id. 2. A `runCommand` helper in the page used
  by every later task. 3. Dialogs.
- Not allowed: a draft kept in the page; optimistic changes of the table before the server answers.
- Verify: `pnpm exec vitest run tests/teamRosterTeamActions.test.jsx tests/teamRosterPage.test.jsx --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`.
- Difficulty: MEDIUM.

### [x] C4 Add, edit and delete a member

- Requirements: R8.2, L6. Design: 6.6 (rows Thêm nhân viên, Sửa thông tin, Xóa nhân viên).
- Files: new `dialogs/MemberDialog.jsx`; `TeamRosterPage.jsx`; new `tests/teamRosterMemberDialog.test.jsx`.
- Steps: 1. Tests: add sends `addMember` with trimmed aliases and no empty alias; "Thêm nhân viên
  vào tổ này" preselects the team; edit sends only the changed fields; changing the name shows the
  sentence about the old name; the sixth alias input cannot be added; delete confirms then sends
  `removeMember`; `member_in_use` is shown as the server says it. 2. Dialog.
- Verify: `pnpm exec vitest run tests/teamRosterMemberDialog.test.jsx --maxWorkers=2`; typecheck; lint.
- Difficulty: LOW.

### [x] C5 Move a member

- Requirements: R8.3, L1. Design: 6.6 (row Chuyển tổ and the paragraph under the table).
- Files: new `dialogs/MoveMemberDialog.jsx`; `TeamRosterPage.jsx`; new `tests/teamRosterMoveDialog.test.jsx`.
- Steps: 1. Tests with fake timers: the day defaults to `today` of the overview and cannot exceed
  it; changing team or day calls `previewMove` once after 300ms; `willChange: 7` shows the ticked
  checkbox with 7 and the command carries `updateDeclarations: true, expectedDeclarations: 7`;
  unticked → neither field is sent; `willChange: 0` hides the checkbox; `skippedReviewed: 2` shows
  its sentence; a lead shows its sentence; `preview_stale` re-runs the preview and keeps the dialog
  open. 2. Dialog.
- Not allowed: sending the command while a preview request is running.
- Verify: `pnpm exec vitest run tests/teamRosterMoveDialog.test.jsx --maxWorkers=2`; typecheck; lint.
- Difficulty: MEDIUM.

### [x] C6 Leave and return

- Requirements: R8.4, L2. Design: 6.6 (rows Cho nghỉ, Cho đi làm lại).
- Files: new `dialogs/LeaveMemberDialog.jsx`, `dialogs/ReturnMemberDialog.jsx`; `TeamRosterPage.jsx`;
  new `tests/teamRosterLeaveReturn.test.jsx`.
- Steps: 1. Tests: leave shows the MST sentence and the link with the exact `href` only when
  `mstByMember` is above 0; the account sentence only when `accountByMember` has the member; sends
  `leaveMember`; return has `min` = the leave day, sends `returnMember`. 2. Dialogs.
- Verify: `pnpm exec vitest run tests/teamRosterLeaveReturn.test.jsx --maxWorkers=2`; typecheck; lint.
- Difficulty: LOW.

### [x] C7 Member panel

- Requirements: R8.1, R8.8. Design: 6.3.
- Files: new `MemberPanel.jsx`; `TeamRosterPage.jsx`; new `tests/teamRosterMemberPanel.test.jsx`.
- Steps: 1. Tests: opening by click sets `member` in the URL and a reload with that param opens
  it; periods newest first with the texts of 6.3; the two lines of "Hai tháng gần nhất"; links;
  footer buttons only for editors and they
  open the dialogs of C4 to C6; Escape closes and returns focus to the name button. 2. Panel
  (pattern `MstDetailPanel.jsx`).
- Verify: `pnpm exec vitest run tests/teamRosterMemberPanel.test.jsx --maxWorkers=2`; typecheck; lint.
- Difficulty: LOW.

### [x] C8 "Cần xử lý" and history

- Requirements: R8.5, L5, R7.2 (interface). Design: 6.4, 6.5.
- Files: new `AttentionPanel.jsx`, `HistoryPanel.jsx`; `TeamRosterPage.jsx`; new
  `tests/teamRosterAttention.test.jsx`, `tests/teamRosterHistory.test.jsx`.
- Steps: 1. Tests: each section of 6.4 appears only when it has lines; "Thêm vào tổ" opens the
  member dialog with the name filled; "Gộp vào nhân viên" sends `updateMember` with the old aliases
  plus the name; links have the exact `href`; a viewer sees no button; empty → "Không có gì cần xử
  lý."; history shows sentences and "Xem thêm" loads the next page with `before`. 2. Panels.
  3. `panel` in the URL.
- Verify: `pnpm exec vitest run tests/teamRosterAttention.test.jsx tests/teamRosterHistory.test.jsx --maxWorkers=2`;
  typecheck; lint.
- Difficulty: MEDIUM.

### [x] C9 Lead in the report, Excel, removal of the old page

- Requirements: R8.6, R8.9, R9. Design: 6.7, last paragraph of 6.9, section 1 (deleted files).
- Files: `src/components/ReportViewer.tsx`, `src/components/reporting/ReportTeamsView.jsx`;
  `TeamToolbar.jsx` / `TeamRosterPage.jsx` (Excel); delete `src/components/team-manager/*` and
  `tests/teamManagerCompaniesPanel.test.jsx`, `teamManagerHistoryModel.test.js`,
  `teamManagerHistoryPanel.test.jsx`, `teamManagerMemberPanel.test.jsx`, `teamManagerToolbar.test.jsx`,
  `teamRosterSaveFlow.test.js`; `src/lib/i18n.js` (remove `team.*` keys that no file reads any more).
- Steps: 1. Test: `ReportTeamsView` shows "Trưởng tổ: <tên>" for a team that has one and nothing
  for one that has none. 2. Code. 3. "Xuất Excel" with `loadXlsx` and the builders of C1; test with
  a stub `loadXlsx`: four sheets with the names of 6.7. 4. Before deleting: `git grep -n` every
  export of the files to delete; nothing outside the deleted set may import them. 5. For each
  `team.` key of `i18n.js`: `git grep -n "'<key>'"`; remove it only when nothing reads it.
  6. Grep gates of the UI skill section 11 step 5 on `src/components/team-roster` and
  `src/components/TeamManager.tsx`: each prints nothing.
- Not allowed: deleting `src/lib/teamRoster.js`, `saveTeamRoster` or their tests (other pages and
  the old write path use them).
- Verify: `pnpm exec vitest run tests/reportTeamsView.test.jsx tests/teamRosterPage.test.jsx --maxWorkers=2`;
  `pnpm run typecheck:frontend`; `pnpm lint`; the grep gates.
- Difficulty: MEDIUM. Stop if a file outside the deleted set imports from `team-manager/`.

## Group D: acceptance

### [x] D1 API acceptance

- Requirements: R9.3 and every server requirement. Design: section 8.
- Files: new `.cutover/accept-team-roster-api.mjs` (pattern `.cutover/accept-rule-timeline-api.mjs`;
  helpers of `.cutover/accept-save-paths-lib.mjs`).
- Steps: build the server, apply migrations, restart the test API (rule 9); the script walks the
  table of section 8, prints `PASS`/`FAIL` per check and `ok: true` at the end, and restores:
  deletes its declarations, declaration events, MST period, members, teams, periods and the
  `team_events` rows it created (ids above the maximum read at the start); counts before and after
  are equal. It can be run twice in a row.
- Done when: `ok: true`, counts equal, second run also `ok: true`.
- Verify: `node .cutover/accept-team-roster-api.mjs` (paste the last 30 lines).
- Difficulty: MEDIUM. Trap: the import cuts declaration numbers to 11 digits; make them differ
  within the first 11.

### [x] D2 Browser acceptance and UI review

- Requirements: R8, R9.2. Design: section 6.
- Files: new `.cutover/accept-team-roster-ui.mjs` (pattern `.cutover/accept-rule-timeline-ui.mjs`).
- Steps: Playwright, 1 worker, preview on port 4180. Walk as admin: add team, add member with an
  alias, choose lead, move with the preview, leave, return, "Cần xử lý", history, search, URL
  reload, Excel button; then as guest: data visible, no write control, no 401 or 403 in the
  network log. Screenshots at 1440, 1024, 768 and 390, light and dark, to `.tmp/test-runs/`; open
  and look at each. Then the full review protocol of the UI skill section 11. Clean up as in D1.
- Done when: all checks PASS; no horizontal page scroll; first member row within 220px at
  1440x900; no console error.
- Verify: `node .cutover/accept-team-roster-ui.mjs`.
- Difficulty: MEDIUM.

### [ ] D3 Final gates and bookkeeping

- Steps: `pnpm lint`; both typechecks; `pnpm test:safe:all`; then `pnpm run build:safe` (never at
  the same time); D1 again on the new build; tick task 3.4 in
  `.kiro/specs/ui-refresh-2026/tasks.md`; close the epic; update `task.md`,
  `docs/open-backlog.md`; `pnpm bd:check`; write the go-live order in `progress.md`: apply
  migration 020 (it writes the go-live periods), deploy, nothing else; report to Lan with the
  screenshots of D2.
- Done when: every gate green with output pasted in `progress.md`.

## Order

A1 → A2 → A3 → A4 → A5 → B1 → B2 → B3 → B4 → B5 → B6 → C1 → C2 → C3 → C4 → C5 → C6 → C7 → C8 → C9 → D1 → D2 → D3.

B5 and B6 need only A1 and A2. C1 needs A2 (`periodsOfMember`). C2 needs B4 deployed on the test
stack only for its screenshot. D1 may run right after B6 and again in D3. Do not reorder without a
note in `progress.md`.
