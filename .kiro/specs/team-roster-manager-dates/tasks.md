# Tasks: nhóm Quản lý và sửa ngày trên trang Tổ đội

> Written 2026-12-08 from Lan's decisions L1 to L5. WAITING FOR LAN'S APPROVAL; not started.
> Epic bead: see `progress.md`. Prompt for the executing model: `handoff-prompt.md`.

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`requirements.md`, `design.md`, `progress.md`, then the task. For tasks A3, B3 and B5 also read
`.devin/skills/kpi-ui-craft/SKILL.md`.

## Rules for every task

The rules 1 to 11 of `.kiro/specs/team-roster-upgrade/tasks.md` apply word for word, with these
changes:

- Rule 4: the only migration file you may create or edit is the new `024_team_kind.ts` (plus
  `index.ts`).
- Rule 6: bead titles start with `team-manager` (`bd create "team-manager <task id> <short title>" -t task -p 2 --parent <epic id>`).
- Rule 11: every sentence a user sees comes from `design.md` sections 2.3, 3.2, 4.3, 4.4 and 5.

Names for anything written to the test stack start with `ACCEPT`; MSTs `0999000041` to
`0999000049`. Delete what you create; print row counts before and after.

---

## Group A: date correction

- [x] **A1 Correction commands in the plan** (R1). Difficulty HIGH (date edge cases). DONE 2026-12-08: 61/61 tests green (25 rows design 2.5 + immutability + 36 parent rows intact), file 547 lines, typecheck+lint server-v4 clean.
  - Files: `server-v4/src/modules/teams/teamRosterPlan.ts`, `tests/server-v4/teamRosterPlan.test.js`.
  - Steps: 1. Add the two command types, the optional `toDate` of the effect, `period_not_found`
    (design 2.1, 2.3). 2. One red-green cycle per row of design 2.5, fixture `D` written in the
    test as given. 3. Implement design 2.2 with `dayBefore`/`dayAfter` of `mstPeriodRules.ts`.
  - Not allowed: changing the behaviour of existing commands (all parent rows stay green).
  - Done when: rows 1-26 green; the existing plan tests green; file under 800 lines.
  - Verify: `pnpm exec vitest run tests/server-v4/teamRosterPlan.test.js --environment node --maxWorkers=2`; `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.

- [x] **A2 Correction on the server** (R2). Difficulty MEDIUM. Depends on A1.
  - Files: `postgresTeamCommandsStore.ts`, `teamsService.ts`, `TeamsController.ts`,
    `teamsRoutes.ts`, `teamsStore.ts` (store interface); tests `tests/server-v4/postgresTeamCommandsStore.test.js`,
    `teamsCommandsRoute.test.js`, `teamsOverview.test.js` (or the service test that covers `getOverview`).
  - Steps (design 2.6): 1. Zod schemas for the two commands and the preview body. 2. Admin guard
    in `runCommand` and in the new `previewDateChange`; `canEditDates` in the overview. 3. Store:
    range SQL when `toDate` is set, `previewDateChange`, `declarations` on `period_date_changed`,
    declaration events with `source: 'team_date_fix'`. 4. Route `POST /date-change-preview`.
  - Test table:

    | Input | Expected |
    |---|---|
    | correction by an account with `teamsEdit`, role `staff` | 403 `admin_required`, store not called |
    | correction by role `admin` | 200, store called |
    | preview by role `admin`, store returns `{willChange:2,...}` | 200 with the five fields |
    | preview by `teamsEdit` non-admin | 403 `admin_required` |
    | store: effect with `toDate` | the SQL with the upper bound is used, parameters `[fromDate, names, toDate]` |
    | store: `expected` differs from the count | 409 `preview_stale`, no write |
    | overview as admin / as `teamsEdit` non-admin | `canEditDates` true / false |
  - Verify: the three test files with `--environment node`; `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.

- [x] **A3 Correction on the page** (R3). Difficulty MEDIUM. Depends on A2. DONE 2026-12-08: 62/62 frontend tests green (9 new dialog/panel rows), review protocol mục 11 pass đủ 6 bước (8/8 ảnh xem mắt thường, 1024/768 không tràn, focus ring 2px, guest không thấy bút chì, 4 grep gates sạch), typecheck+lint clean. Fix kèm regression A2: facade PostgresTeamsStore thiếu uỷ quyền previewDateChange (production 501) — test hồi quy + server 32/32 green, endpoint verify 200 trên stack thật.
  - Files: `model/rosterView.js`, `MemberPanel.jsx`, `dialogs/EditPeriodDateDialog.jsx` (new),
    `model/eventText.js`, `teamRosterApi.js`, `teamRosterCopy.js`, `TeamRosterPage.jsx`; tests
    `tests/teamRosterView.test.js`, `teamRosterMemberPanel.test.jsx`, `teamRosterEventText.test.js`,
    `teamRosterApi.test.js`, new `tests/teamRosterEditDate.test.jsx`.
  - Steps: 1. `correctableDates` with the table of design 5.2. 2. API client `previewDateChange`.
    3. Panel buttons only when `canEditDates` (from the overview). 4. Dialog of design 5.3
    (copy verbatim). 5. History sentences of design 5.4.
  - Test table (dialog and panel, in addition to the tables of 5.2 and 5.4):

    | Case | Expected |
    |---|---|
    | panel of huong, `canEditDates` false | no button "Sửa ngày" |
    | panel of huong, `canEditDates` true | one button with label "Sửa ngày 01/12/2026" |
    | panel of bao (left) | line ends with "· nghỉ từ 01/10/2026" and its button |
    | dialog move, new day typed, preview `{willChange:3, skippedReviewed:1, fromDate:'2026-11-20', toDate:'2026-11-30', toTeam:'Tổ 2'}` | checkbox ticked with "Cập nhật tổ trên 3 tờ khai từ 20/11/2026 đến 30/11/2026 thành Tổ 2" and "Giữ nguyên 1 tờ đã rà soát." |
    | submit ticked | command `changePeriodStart` with `updateDeclarations: true, expectedDeclarations: 3` |
    | submit unticked | command without both fields |
    | dialog leave | no preview request; command `changeLeaveDate` |
    | new day equal to the old | "Lưu ngày mới" disabled |
    | error `preview_stale` | preview runs again, dialog stays open |
  - Verify: the five test files `--maxWorkers=2`; `pnpm run typecheck:frontend`; `pnpm lint`;
    screenshots of the panel and the dialog at 1440x900 and 390x844, light and dark, opened and
    looked at; review protocol (kpi-ui-craft section 11).

## Group B: management group

- [x] **B1 Migration 024 and kind in the roster** (R4). Difficulty MEDIUM.
  - Files: `server-v4/src/migration/files/024_team_kind.ts` (new), `index.ts`,
    `teamRosterPlan.ts`, `postgresTeamCommandsStore.ts`, `postgresTeamRosterAsyncReader.ts`,
    `teamRosterDocument.ts`, `teamsOverview.ts`, `src/lib/teamRoster.js`; tests
    `tests/server-v4/migrationFiles.test.ts`, `teamRosterPlan.test.js`, `teamRosterDocument.test.js`,
    `postgresTeamRosterAsyncReader.test.js`, `postgresTeamCommandsStore.test.js`, `teamsOverview.test.js`,
    `tests/teamRosterStore.test.js`, and a test of the whole-roster write keeping `kind`.
  - Steps: design 3.1 and 3.2 in that order; rows B1-B10; then apply the migration on the test
    stack (`pnpm run build:server-v4`, `node .cutover/run-migration.mjs`) and paste the result.
  - Stop if: the migration result is not `compatible: true`.
  - Verify: the test files above; `pnpm run typecheck:server-v4`; `pnpm run typecheck:frontend`; `pnpm lint`.

- [ ] **B2 Count only in the rule and the report** (R5.1, R5.2). Difficulty HIGH (report blast radius).
  - Files: `packages/domain/src/teamTimeline.js`, `teamTimeline.d.ts`,
    `packages/domain/src/reportingLegacyMath.js`; tests `tests/teamTimeline.test.js`,
    `tests/reportTeamTimeline.test.js`.
  - Steps: 1. `countOnly` with the table of design 3.3. 2. Report changes of design 4.1, test
    table of 4.1. 3. Run every existing report test unchanged.
  - Not allowed: touching adjustment logic; reformatting the file.
  - Verify: the two test files `--maxWorkers=2`; `pnpm test:safe` (frontend group, it holds the
    report tests); `pnpm run typecheck:frontend`; `pnpm lint`.

- [ ] **B3 Report views and declarations list** (R5.3, R5.4). Difficulty MEDIUM. Depends on B2.
  - Files: the four rows of design 4.2, `src/lib/useTeamTimeline.js` (new),
    `DeclarationsListTab.jsx`, `DeclKpiTab.jsx`, and their tests (find them with `git grep -l`).
  - Steps: confirm the `/reporting/view` pass-through first (design 4.2 last line); then one
    test per row of 4.2 ("a countOnly entry is not ranked", "shows —"), and for the list: a row of
    a manager on a management day shows 0 points and the KPI tab sentence.
  - Verify: touched tests; `pnpm run typecheck:frontend`; `pnpm lint`; screenshots of the report
    overview and "Theo tổ đội" with a management group (test stack), opened and looked at.

- [ ] **B4 Operators** (R6). Difficulty MEDIUM. Depends on B2.
  - Files: `server-v4/src/modules/ecus-operators/splitPlan.ts`, `ecusOperatorsService.ts`,
    `src/components/mst-periods/MstDetailPanel.jsx` (preview sentence), `SettleDialog.jsx`;
    tests `tests/server-v4/splitPlan.test.js`, `ecusOperatorsService.test.js`,
    `tests/declarationsSettle.test.jsx`, the MST panel test.
  - Test table: the two rows of design 4.4; split suggestion with people [Hà, Sơn(manager)] gives
    no suggestion; settle dialog with two selected mismatch rows both by Sơn on a management day:
    initial choice `keep`; with one of two: initial `actual` and the warning "1 tờ do quản lý
    truyền. Tính cho quản lý thì các tờ này không còn điểm KPI."; choosing `keep` hides it.
  - Verify: touched tests; both typechecks; `pnpm lint`.

- [ ] **B5 Management group on the page** (R7). Difficulty MEDIUM. Depends on B1.
  - Files: `TeamRosterTable.jsx`, `TeamNumbersStrip.jsx`, `dialogs/TeamDialog.jsx`,
    `dialogs/MoveMemberDialog.jsx`, `model/rosterView.js`, `teamRosterCopy.js`; tests
    `tests/teamRosterTable.test.jsx`, `teamRosterTeamActions.test.jsx`, `teamRosterMoveDialog.test.jsx`,
    `teamRosterView.test.js`, `teamRosterPage.test.jsx`.
  - Test table:

    | Case | Expected |
    |---|---|
    | roster with management group | its group row first, badge "Quản lý", text "Chỉ đếm số tờ, không tính điểm" |
    | its member row | badge "Quản lý"; point cells "—" |
    | its team menu | exactly "Thêm nhân viên", "Đổi tên", "Xóa" |
    | strip with 3 teams, 16 staff, 1 manager | "Tổ 3", "Nhân viên 16", "Quản lý 1" |
    | strip without managers | no "Quản lý" item |
    | create dialog without management group | radio "Loại" visible; choosing "Nhóm quản lý" fills "Ban quản lý"; command has `kind:'management'` |
    | create dialog with management group | no radio |
    | move dialog | option "Ban quản lý (quản lý)" present |
  - Verify: touched tests; `pnpm run typecheck:frontend`; `pnpm lint`; screenshots 1440x900 and
    390x844 light and dark, opened and looked at; review protocol.

## Group C: acceptance

- [ ] **C1 API acceptance on the test stack** (R8.3). Difficulty MEDIUM. Depends on all above.
  - Files: `.cutover/accept-team-roster-manager-api.mjs` (new).
  - Steps: design section 6, twice in a row.
  - Verify: `node .cutover/accept-team-roster-manager-api.mjs` (through PowerShell) prints PASS
    twice; counts before equal counts after.

- [ ] **C2 Gates and bookkeeping**. Difficulty LOW.
  - Steps: `pnpm lint`; both typechecks; `pnpm test:safe:all`; `pnpm run build:safe` (not at the
    same time); close the epic; `task.md`, `docs/open-backlog.md`, `pnpm bd:check`; local commit,
    no push. Report to Lan in Vietnamese: what users see, how to try it, go-live note (apply
    migrations 022, 023 and 024).

## Order

A1 → A2 → A3 → B1 → B2 → B3 → B4 → B5 → C1 → C2. Group A alone is shippable: Lan may ask to
stop after A3.
