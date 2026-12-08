# Design: nhóm Quản lý và sửa ngày trên trang Tổ đội

Read `requirements.md` first. Section numbers are referenced by `tasks.md`. The parent spec is
`.kiro/specs/team-roster-upgrade`; "parent design 4.2" means section 4.2 of its `design.md`.

## 1. Shape of the change

| Part | Files (new = N) |
|---|---|
| A rules | `server-v4/src/modules/teams/teamRosterPlan.ts` (2 commands, 1 event, 1 effect field) |
| A server | `postgresTeamCommandsStore.ts` (restamp with `toDate`, preview), `teamsService.ts` (admin guard, `canEditDates`), `TeamsController.ts` + `teamsRoutes.ts` (schemas, `/date-change-preview`) |
| A page | `src/components/team-roster/MemberPanel.jsx`, `dialogs/EditPeriodDateDialog.jsx` (N), `model/rosterView.js` (`correctableDates`), `model/eventText.js`, `teamRosterApi.js`, `teamRosterCopy.js`, `TeamRosterPage.jsx` |
| B data | `server-v4/src/migration/files/024_team_kind.ts` (N) + `index.ts`; `teamRosterPlan.ts` (kind); `postgresTeamCommandsStore.ts`, `postgresTeamRosterAsyncReader.ts`, `teamRosterDocument.ts`, `teamsOverview.ts`; `src/lib/teamRoster.js` |
| B rules | `packages/domain/src/teamTimeline.js` (+ `.d.ts`): `countOnly`; `packages/domain/src/reportingLegacyMath.js` |
| B consumers | report views (4.2); `src/components/declarations/DeclarationsListTab.jsx`, `DeclKpiTab.jsx`; `src/lib/useTeamTimeline.js` (N); `server-v4/src/modules/ecus-operators/splitPlan.ts`, `ecusOperatorsService.ts`; `src/components/declarations/operator/SettleDialog.jsx`; MST split preview copy |
| B page | `TeamRosterTable.jsx`, `TeamNumbersStrip.jsx`, `dialogs/TeamDialog.jsx`, `dialogs/MoveMemberDialog.jsx`, `model/rosterView.js`, `teamRosterCopy.js` |
| C | `.cutover/accept-team-roster-manager-api.mjs` (N) |

## 2. Part A: date correction (`teamRosterPlan.ts`, pure)

### 2.1 Commands and effect

```ts
  | { type: 'changePeriodStart'; memberId: string; from: string; newFrom: string; updateDeclarations?: boolean; expectedDeclarations?: number }
  | { type: 'changeLeaveDate'; memberId: string; leftOn: string; newLeftOn: string }
```

`PlanEffect` `restampDeclarations` gains an optional `toDate?: string` (inclusive). Without it the
effect behaves exactly as today (moves).

### 2.2 Rules

Common: the member exists (active or not), else `not_found`. Both dates `isYmd`, else
`invalid_date` "Ngày không hợp lệ."; new date `> today`: `date_in_future`; new date equal to the
old one: `no_change`. Periods of the member sorted as in `moveMember`. The administrator check is
not here (section 2.5). The member's `teamId`, `active` and the leads never change.

`changePeriodStart`, old day `F`, new day `N`:

1. `P` = the period with `from === F`. None: `period_not_found`.
2. `P.to !== null && N > P.to`: `invalid_date` "Ngày mới phải trước hoặc bằng ngày kết thúc giai đoạn (<P.to>)."
3. `Q` = the period just before `P`. Kind:
   - no `Q`: `start`; set `P.from = N`.
   - `Q.to === dayBefore(F)`: `move`. `Q.from !== null && N <= Q.from`: `invalid_date`
     "Ngày mới phải sau ngày bắt đầu giai đoạn trước (<Q.from>)."; set `Q.to = dayBefore(N)`, `P.from = N`.
   - otherwise: `return`. `N <= Q.to`: `invalid_date` "Ngày đi làm lại không được trước ngày nghỉ (<dayAfter(Q.to)>)." (the parent message); set `P.from = N`.
4. Event `period_date_changed { memberId, name, kind, team: <P team name>, fromTeam: <Q team name or ''>, oldDate: F, newDate: N }`.
5. Kind `move` or `return` with `updateDeclarations`: effect `restampDeclarations { memberId,
   names: [name, ...aliases], toTeam, fromDate: min(F, N), toDate: dayBefore(max(F, N)),
   expected: expectedDeclarations ?? -1 }` where `toTeam` = P's team name when `N < F`, else Q's
   team name. Kind `start` never has this effect (T12).

`changeLeaveDate`, old day `L`, new day `N`:

1. `P` = the period with `P.to !== null && dayAfter(P.to) === L` whose next period `R` (if any)
   does not start on `L`; when there is no `R` the member must be inactive with `leftOn === L`.
   None: `period_not_found` (a day that ends a move is not a leave).
2. `P.from !== null && N <= P.from`: `invalid_date` "Ngày nghỉ phải sau ngày vào tổ (<P.from>)." (parent message).
3. `R && N > R.from`: `invalid_date` "Ngày nghỉ không được sau ngày đi làm lại (<R.from>)."
4. `P.to = dayBefore(N)`; no `R`: `leftOn = N`.
5. Event `period_date_changed { memberId, name, kind: 'leave', team: <P team name>, fromTeam: '', oldDate: L, newDate: N }`. Never an effect.

### 2.3 Errors (added to the parent table, `TeamPlanError`)

| Code | Status | Message |
|---|---|---|
| `period_not_found` | 409 | "Giai đoạn này vừa thay đổi. Tải lại trang rồi thử lại." |
| `admin_required` | 403 | "Chỉ quản trị viên được sửa ngày." (thrown by the service, `TeamsHttpError`) |

Dates inside messages are dd/mm/yyyy, as in the parent.

### 2.4 Event

`period_date_changed {memberId, name, kind: 'move'|'return'|'start'|'leave', team, fromTeam, oldDate, newDate, declarations}`;
`declarations` is added by the store (0 without restamp), like `member_moved`.

### 2.5 Test table (`applyTeamCommand`)

Fixture `D` (today `'2026-12-10'`), teams `t1` "Tổ 1", `t2` "Tổ 2":

```js
const D = {
  teams: [
    { id: 't1', name: 'Tổ 1', active: true, leadMemberId: null },
    { id: 't2', name: 'Tổ 2', active: true, leadMemberId: null },
  ],
  members: [
    { id: 'huong', name: 'Nguyễn Thị Hương', notes: '', aliases: ['Huong NT'], active: true, teamId: 't2', leftOn: null },
    { id: 'tuan', name: 'Tuấn', notes: '', aliases: [], active: true, teamId: 't1', leftOn: null },
    { id: 'lan', name: 'Lan', notes: '', aliases: [], active: true, teamId: 't2', leftOn: null },
    { id: 'bao', name: 'Bảo', notes: '', aliases: [], active: false, teamId: 't1', leftOn: '2026-10-01' },
  ],
  memberships: [
    { memberId: 'huong', teamId: 't1', from: null, to: '2026-11-30' },
    { memberId: 'huong', teamId: 't2', from: '2026-12-01', to: null },
    { memberId: 'tuan', teamId: 't1', from: null, to: '2026-05-31' },
    { memberId: 'tuan', teamId: 't2', from: '2026-06-01', to: '2026-08-31' },
    { memberId: 'tuan', teamId: 't1', from: '2026-09-01', to: null },
    { memberId: 'lan', teamId: 't1', from: '2026-02-01', to: '2026-03-31' },
    { memberId: 'lan', teamId: 't2', from: '2026-08-01', to: null },
    { memberId: 'bao', teamId: 't1', from: null, to: '2026-09-30' },
  ],
};
```

`C` = `changePeriodStart`, `L` = `changeLeaveDate`. Periods are written `{team, from, to}`.

| # | Command | Expected |
|---|---|---|
| 1 | `C huong '2026-12-01' → '2026-11-20'` | huong `[{t1,null,'2026-11-19'},{t2,'2026-11-20',null}]`; event `{kind:'move', fromTeam:'Tổ 1', team:'Tổ 2', oldDate:'2026-12-01', newDate:'2026-11-20'}`; no effect |
| 2 | row 1 with `updateDeclarations, expectedDeclarations 3` | as 1 plus effect `restampDeclarations {memberId:'huong', names:['Nguyễn Thị Hương','Huong NT'], toTeam:'Tổ 2', fromDate:'2026-11-20', toDate:'2026-11-30', expected:3}` |
| 3 | `C huong '2026-12-01' → '2026-12-05'`, `updateDeclarations, expectedDeclarations 2` | `[{t1,null,'2026-12-04'},{t2,'2026-12-05',null}]`; effect `toTeam:'Tổ 1', fromDate:'2026-12-01', toDate:'2026-12-04', expected:2` |
| 4 | `C huong '2026-12-01' → '2026-12-11'` | `date_in_future` |
| 5 | `C huong '2026-12-01' → '2026-12-01'` | `no_change` |
| 6 | `C huong '2026-11-15' → '2026-11-10'` | `period_not_found` |
| 7 | `C huong '2026-12-01' → '2026-13-01'` | `invalid_date` "Ngày không hợp lệ." |
| 8 | `C tuan '2026-09-01' → '2026-06-01'` | `invalid_date` (message has 01/06/2026) |
| 9 | `C tuan '2026-09-01' → '2026-06-02'` | `[{t1,null,'2026-05-31'},{t2,'2026-06-01','2026-06-01'},{t1,'2026-06-02',null}]` |
| 10 | `C tuan '2026-06-01' → '2026-09-01'` | `invalid_date` (message has 31/08/2026) |
| 11 | `C tuan '2026-06-01' → '2026-08-31'`, `updateDeclarations, expectedDeclarations 0` | `[{t1,null,'2026-08-30'},{t2,'2026-08-31','2026-08-31'},{t1,'2026-09-01',null}]`; effect `toTeam:'Tổ 1', fromDate:'2026-06-01', toDate:'2026-08-30', expected:0` |
| 12 | `C lan '2026-08-01' → '2026-07-01'`, `updateDeclarations, expectedDeclarations 1` | kind `return`; `[{t1,'2026-02-01','2026-03-31'},{t2,'2026-07-01',null}]`; effect `toTeam:'Tổ 2', fromDate:'2026-07-01', toDate:'2026-07-31', expected:1` |
| 13 | `C lan '2026-08-01' → '2026-03-31'` | `invalid_date` "Ngày đi làm lại không được trước ngày nghỉ (01/04/2026)." |
| 14 | `C lan '2026-08-01' → '2026-04-01'` | kind `return`; `[{t1,'2026-02-01','2026-03-31'},{t2,'2026-04-01',null}]` |
| 15 | `C lan '2026-02-01' → '2026-01-15'`, `updateDeclarations` | kind `start`; first period from `'2026-01-15'`; effects `[]` |
| 16 | `C lan '2026-02-01' → '2026-04-01'` | `invalid_date` (message has 31/03/2026) |
| 17 | `C bao '2026-01-01' → '2026-01-02'` | `period_not_found` (the only period has no first day) |
| 18 | `L bao '2026-10-01' → '2026-09-15'` | `{t1,null,'2026-09-14'}`; `leftOn '2026-09-15'`; still inactive; event `{kind:'leave', team:'Tổ 1', fromTeam:'', oldDate:'2026-10-01', newDate:'2026-09-15'}`; effects `[]` |
| 19 | `L bao '2026-10-01' → '2026-12-11'` | `date_in_future` |
| 20 | `L bao '2026-10-01' → '2026-10-01'` | `no_change` |
| 21 | `L lan '2026-04-01' → '2026-05-01'` | `[{t1,'2026-02-01','2026-04-30'},{t2,'2026-08-01',null}]`; active; `leftOn null` |
| 22 | `L lan '2026-04-01' → '2026-08-02'` | `invalid_date` "Ngày nghỉ không được sau ngày đi làm lại (01/08/2026)." |
| 23 | `L lan '2026-04-01' → '2026-02-01'` | `invalid_date` "Ngày nghỉ phải sau ngày vào tổ (01/02/2026)." |
| 24 | `L huong '2026-12-01' → '2026-11-20'` | `period_not_found` (that day ends a move) |
| 25 | `C` or `L` with member `'khong-co'` | `not_found` |
| 26 | any row | the input `D` is not mutated (deep-equal to a copy taken before) |

### 2.6 Server

- Controller schema: two new members of `teamCommandSchema` with the shapes of 2.1.
- `TeamsService.runCommand`: when `command.type` is `changePeriodStart` or `changeLeaveDate` and
  `!isAdminRole(actor.role)`: throw `TeamsHttpError(403, 'admin_required', …)` before calling the
  store. The existing `teamsEdit`/`accountManage` check still runs first.
- `POST /api/v4/teams/date-change-preview` body `{ memberId, from, newFrom }` (zod, strings).
  Administrator only (403 as above). The store runs `planCommand` with
  `{ type: 'changePeriodStart', …, updateDeclarations: true }` like `previewMove`, and returns
  `{ willChange, skippedReviewed, fromDate, toDate, toTeam }` (all 0/'' when there is no effect).
  Planning errors are returned unchanged (the dialog shows them).
- Store: `READ_MOVE_CANDIDATES_SQL` gets an upper bound when `toDate` is set (a second constant
  `READ_RANGE_CANDIDATES_SQL` with `AND d.declared_at <= $3::date`; pick by `effect.toDate`). The
  event payload of `period_date_changed` gets `declarations` exactly as `member_moved` does.
  Declaration events keep `event_type 'team_move'` with `source: 'team_date_fix'`.
- Overview: `canEditDates = Boolean(actor && isAdminRole(actor.role))`.

## 3. Part B: management group data and rule

### 3.1 Migration 024 (`024_team_kind.ts`)

```sql
ALTER TABLE teams ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'team';
ALTER TABLE teams DROP CONSTRAINT IF EXISTS teams_kind_check;
ALTER TABLE teams ADD CONSTRAINT teams_kind_check CHECK (kind IN ('team', 'management'));
```

`down`: drop the constraint and the column. Add migration 024 to the exclusion list of the test
"all entity tables have updated_at triggers" in `tests/server-v4/migrationFiles.test.ts` (it
creates no table), as 023 does.

### 3.2 Plan, document and readers

- `TeamState` gains `kind: 'team' | 'management'`. `rowsToRosterState` reads it (missing or
  unknown value: `'team'`) and orders active management teams before the others.
- `createTeam { name, kind? }` (default `'team'`). `kind: 'management'` while an active
  management team exists: `management_exists` 409 "Đã có nhóm quản lý <tên>." A new management
  team goes to index 0. Event `team_created {teamId, name, kind}`.
- `setTeamLead` on a management team: `lead_not_allowed` 409 "Nhóm quản lý không có trưởng tổ."
- `reorderTeams`: `teamIds` must be exactly the active teams of kind `'team'` (else
  `invalid_order`); result order: the active management team, the given order, inactive teams.
- `toRosterDocument`: `teams[]` in state order; `kind: 'management'` only on a management team
  (no key for ordinary teams, so old readers and the report stay byte-identical); `formerTeams`
  entries carry `kind: 'management'` the same way.
- Store upsert of teams writes `kind`. The whole-roster write (`postgresTeamsStore.ts`) does not
  list `kind` in its upsert, so it keeps the stored value (R4.3: add a test that proves it).
- Readers that already keep `leadMemberId` keep `kind`: `teamRosterDocument.ts`
  (`normalizeTeamRecord`, `FormerTeam`, `TeamRecord` types), `postgresTeamRosterAsyncReader.ts`,
  `src/lib/teamRoster.js` (`deepCloneRoster`: copy `kind` when it is `'management'`; formerTeams
  are already deep-cloned).
- `teamsOverview.ts`: `teamsWithoutLead` skips management teams.

Test table (fixture `S` of parent design 4.4, today `'2026-12-03'`):

| # | Command | Expected |
|---|---|---|
| B1 | `createTeam {name:'Ban quản lý', kind:'management'}` | `teams[0]` = `{ id: 'team-' + slugify('Ban quản lý'), name: 'Ban quản lý', kind: 'management', active: true, leadMemberId: null }`; event `team_created` with `kind:'management'` |
| B2 | after B1: `createTeam {name:'Quản lý 2', kind:'management'}` | `management_exists` "Đã có nhóm quản lý Ban quản lý." |
| B3 | after B1: `setTeamLead <mgmt id> 'huong'` | `lead_not_allowed` |
| B4 | after B1: `reorderTeams ['team-to-2','team-to-1']` | order `[<mgmt id>, 'team-to-2', 'team-to-1']` |
| B5 | after B1: `reorderTeams [<mgmt id>,'team-to-2','team-to-1']` | `invalid_order` |
| B6 | after B1: `moveMember huong → <mgmt id> from '2026-12-01'` | as parent row 17 with `toTeam:'Ban quản lý'` |
| B7 | after B1: `removeTeam <mgmt id>` | inactive, `kind` kept; `toRosterDocument(…).formerTeams` = `[{ id: <mgmt id>, name: 'Ban quản lý', kind: 'management' }]` |
| B8 | `toRosterDocument` after B1 | `teams[0]` has `kind:'management'` and `members: []`; `teams[1]` has no `kind` key |
| B9 | `createTeam {name:'Tổ 3'}` | event `kind:'team'`; document team has no `kind` key |
| B10 | `rowsToRosterState` with a management row whose `sort_order` is 5 | that team is first |

### 3.3 Rule: `resolveTeamMember(...).countOnly` (`teamTimeline.js`)

`resolveTeamMember` returns `{ known, name, team, memberId, countOnly }`. `countOnly` is true when
the chosen period's team has `kind === 'management'`. Kind lookup: by team id over `roster.teams`
then `roster.formerTeams`; when the period has no team id (roster without memberships, step 1 of
parent design 3), by `normalizeName(team name)` over the same lists. Unknown name: `false`.
Update `teamTimeline.d.ts`.

Fixture `M`:

```js
const M = {
  version: 1,
  teams: [
    { id: 'team-ban-quan-ly', name: 'Ban quản lý', kind: 'management', members: [{ id: 'son', name: 'Phạm Văn Sơn' }] },
    { id: 't1', name: 'Tổ 1', members: [{ id: 'ha', name: 'Đặng Thu Hà' }] },
  ],
  formerTeams: [{ id: 't9', name: 'Quản lý cũ', kind: 'management' }],
  departed: [{ id: 'binh', name: 'Bình', leftOn: '2026-06-01', lastTeamId: 't9' }],
  memberships: [
    { memberId: 'son', teamId: 't1', from: null, to: '2026-11-30' },
    { memberId: 'son', teamId: 'team-ban-quan-ly', from: '2026-12-01', to: null },
    { memberId: 'ha', teamId: 't1', from: null, to: null },
    { memberId: 'binh', teamId: 't9', from: null, to: '2026-05-31' },
  ],
};
```

| rawName | ymd | Expected `{ team, countOnly }` |
|---|---|---|
| `'Phạm Văn Sơn'` | `'2026-11-15'` | `'Tổ 1'`, false |
| `'Phạm Văn Sơn'` | `'2026-12-01'` | `'Ban quản lý'`, true |
| `'pham van son'` | `''` | `'Ban quản lý'`, true |
| `'Đặng Thu Hà'` | `'2026-12-01'` | `'Tổ 1'`, false |
| `'Bình'` | `'2026-03-01'` | `'Quản lý cũ'`, true |
| `'Bình'` | `'2026-08-01'` | `'Quản lý cũ'`, true |
| `'Người lạ'` | `'2026-12-01'` | `''`, false (known false) |

`{ version: 1, teams: M.teams }` (no memberships): `'Phạm Văn Sơn'`, `'2026-11-15'` gives
`'Ban quản lý'`, true. Every row of the parent table keeps its result and gets `countOnly: false`.

## 4. Part B: consumers

### 4.1 Reports (`buildReportData`)

- Resolve the person before the comparison push (today `comparisonRows.push` happens before
  `resolveTeamMember`), so both the comparison series and the detail row use `kpi = 0` when
  `resolved.countOnly`. Counts (`decls`, items, licences, companies) are unchanged.
- A team entry gets `countOnly: true` when the team is a management team (by the same lookup).
- A staff entry gets `countOnly: true` when every declaration row of it in the period was
  count-only. The key is absent otherwise (byte-identical output without a management group).
- Adjustments: unchanged (T5).

Test (in the existing report test file, rules fixture of those tests; write the per-declaration
point value `p` of a plain declaration as a literal worked out by hand): roster `M`, rows
r1 Sơn `2026-11-15`, r2 Sơn `2026-12-02`, r3 Hà `2026-12-02`, all plain.

| Period | Expected |
|---|---|
| 2026-11-01 to 2026-12-31 | summary `decls 3`, `kpi 2p`; team "Ban quản lý" `countOnly: true`, `decls 1`, `kpi 0`; team "Tổ 1" no `countOnly`, `decls 2`, `kpi 2p`; staff Sơn `decls 2`, `kpi p`, no `countOnly`; detail row r2 `kpi 0` |
| 2026-12-01 to 2026-12-31 | staff Sơn `countOnly: true`, `kpi 0`; summary `kpi p` |
| any, roster without management team | identical to today (existing snapshot tests stay green) |

### 4.2 Report views (T4)

Rankings and charts skip `countOnly`; tables show "—" in point cells with
`title="Quản lý: chỉ đếm số tờ"`:

| File | Change |
|---|---|
| `src/components/reporting/overview/overviewMath.js` `rankStaff` (+ `LeadingStaffPanel.jsx`) | skip `countOnly` staff for both metrics |
| `src/components/reporting/overview/TeamKpiPanel.jsx` | skip `countOnly` teams in ranking, donut and their total |
| `src/components/reporting/ReportTeamsView.jsx`, `teamsViewModel.js` | ranking/donut/chart skip; the table keeps the row with "—" |
| `src/components/reporting/staffViewModel.js` (staff table) | row kept, points "—" |

Before editing, confirm that `/api/v4/reporting/view` passes `countOnly` through (it serializes
`buildReportData` output); if a mapper drops unknown keys, add the field there.

### 4.3 Declarations list (T8)

`src/lib/useTeamTimeline.js` (N): `useTeamTimeline()` returns `buildTeamTimeline(roster)` for the
roster of `@/lib/store.js` (`getTeamRoster` + `subscribeTeamRoster`), memoised on the roster.
Used by the list, the KPI tab and the settle dialog.

- `DeclarationsListTab.jsx`: in `views` and `pointForRow`, points are 0 when
  `resolveTeamMember(timeline, <row staff>, <row date>).countOnly`.
- `DeclKpiTab.jsx`: same rule; above the lines show "Tờ khai do quản lý làm: chỉ đếm số tờ, không tính điểm KPI." and the total 0.

### 4.4 Operators (T6, T7)

- `SplitContext` gains `countOnlyOn(staffName, isoDate): boolean`; `SplitPlan` gains
  `skippedManager`. In `classifySplit`, after `resolved.outcome === 'staff'`: when
  `context.countOnlyOn(resolved.staff, candidate.declaredAt)`, `skippedManager += 1` and continue.
  `ecusOperatorsService.ts` builds it from the same timeline as `teamOn`
  (`resolveTeamMember(timeline, name, date).countOnly`) and the default is `() => false`.
- Tests: a candidate resolving to Sơn (fixture `M` as roster) on `2026-12-02` gives
  `skippedManager 1`, `willChange []`; the same on `2026-11-15` gives one `willChange`.
- `splitSuggestion(byStaff)`: ignore names that are count-only today; a list that drops below two
  people suggests nothing.
- The split preview sentence of `MstDetailPanel.jsx` (parent spec ecus-operator-attribution 6.4)
  appends ", {m} do quản lý truyền" when `skippedManager > 0` (server returns it in the preview).
- `SettleDialog.jsx` (receives `rows`): `managerRows` = selected rows in state `mismatch` whose
  `operator.actualStaff` is count-only on the row date. When `managerRows.length > 0` and equals
  the number of selected `mismatch` rows, the initial choice (and first preview) is `keep`
  instead of `actual`. While `choice === 'actual'` and `managerRows.length > 0`, show (role
  `note`, under the choices): "{n} tờ do quản lý truyền. Tính cho quản lý thì các tờ này không còn điểm KPI."

## 5. Interface (`src/components/team-roster/`)

Follow `.devin/skills/kpi-ui-craft/SKILL.md`; patterns of the parent design 6.

### 5.1 Management group on the page

- `rosterView.js`: groups carry `kind`; the management group is first (the document already
  orders it).
- `TeamRosterTable.jsx`, management group header: name, then the badge "Quản lý" (neutral tone),
  then "Chỉ đếm số tờ, không tính điểm" (`text-xs text-ds-text-secondary`); no lead link. Its
  member rows show the badge "Quản lý" after the name. Point cells of its rows: "—" with
  `title="Quản lý: chỉ đếm số tờ"`. Team menu: "Thêm nhân viên", "Đổi tên", "Xóa" only.
- `TeamNumbersStrip.jsx`: "Tổ" and "Nhân viên" count without the management group; a new item
  "Quản lý" with the number of managers, shown only when it is above 0. Points totals are the
  report's (managers add 0).
- `TeamDialog.jsx` (create mode only, while no management group exists): radio group "Loại" with
  "Tổ nhân viên" (default) and "Nhóm quản lý"; under the second: "Thành viên chỉ đếm số tờ, không
  tính điểm và không xếp hạng cùng các tổ." Choosing "Nhóm quản lý" with an empty name fills
  "Ban quản lý".
- `MoveMemberDialog.jsx`: the management group is a target like any team; its option text is
  "<name> (quản lý)".

### 5.2 Correctable days in the member panel

`rosterView.js` exports `correctableDates(periods, leftOn)` (pure): from the client periods
`[{teamId, team, from, to}]` (oldest first) returns `[{ kind, date, team, fromTeam }]` sorted by
date, using the kinds of 2.2: every period with `from !== null` gives `start`, `move` (previous
ends the day before) or `return`; every period whose end is followed by a gap, or which is the
last period of a member with `leftOn`, gives `leave` with `date = dayAfter(to)`.

| periods (fixture `D`, client shape) | leftOn | Expected |
|---|---|---|
| huong | null | `[{kind:'move', date:'2026-12-01', team:'Tổ 2', fromTeam:'Tổ 1'}]` |
| tuan | null | `[{move,'2026-06-01','Tổ 2','Tổ 1'}, {move,'2026-09-01','Tổ 1','Tổ 2'}]` |
| lan | null | `[{start,'2026-02-01','Tổ 1',''}, {leave,'2026-04-01','Tổ 1',''}, {return,'2026-08-01','Tổ 2','Tổ 1'}]` |
| bao | `'2026-10-01'` | `[{leave,'2026-10-01','Tổ 1',''}]` |
| one period `{t1, null, null}` | null | `[]` |

`MemberPanel.jsx`: when `canEditDates`, each period line keeps its text and gets a small ghost
button (Lucide `Pencil`, 16px, `aria-label` "Sửa ngày dd/mm/yyyy") after the start day of each
correctable `start`/`move`/`return` day; a period that ends in a leave gets " · nghỉ từ dd/mm/yyyy"
and the same button for that day. Without `canEditDates` the lines are unchanged.

### 5.3 Dialog `EditPeriodDateDialog.jsx` (pattern `MoveMemberDialog.jsx`)

| Element | Copy |
|---|---|
| Title | move "Sửa ngày chuyển tổ"; return "Sửa ngày đi làm lại"; start "Sửa ngày vào tổ"; leave "Sửa ngày nghỉ" |
| Description | move "{name} · {fromTeam} → {team}"; others "{name} · {team}" |
| Line | "Ngày đang ghi: {dd/mm/yyyy}" |
| Field | label "Ngày đúng"; `type="date"`, `max` today, default the old day |
| Note | "Báo cáo các tháng trước sẽ tính lại theo ngày mới." |
| Preview (move/return, after a valid new day; debounce 300ms, `/date-change-preview`) | `willChange > 0`: checkbox ticked "Cập nhật tổ trên {n} tờ khai từ {fromDate} đến {toDate} thành {toTeam}"; `skippedReviewed > 0`: "Giữ nguyên {a} tờ đã rà soát."; `willChange 0`: "Không có tờ khai nào cần đổi tổ." |
| Buttons | "Huỷ" / "Lưu ngày mới" (disabled while the day equals the old one or a preview runs) |
| Success toast | "Đã sửa ngày thành {dd/mm/yyyy}." (`{ prefix: false }`) |

Errors show in the error box of the pattern; `preview_stale` re-runs the preview and keeps the
dialog open; `roster_stale` shows the reload hint, as the move dialog does.

### 5.4 History sentences (`eventText.js`, `period_date_changed`)

| kind | Sentence |
|---|---|
| move | "Sửa ngày chuyển tổ của {name} ({fromTeam} → {team}): {old} thành {new}." |
| return | "Sửa ngày đi làm lại của {name} ({team}): {old} thành {new}." |
| start | "Sửa ngày vào tổ của {name} ({team}): {old} thành {new}." |
| leave | "Sửa ngày nghỉ của {name} ({team}): {old} thành {new}." |

When `declarations > 0` append " Cập nhật tổ trên {n} tờ khai." (as `member_moved`). Dates dd/mm/yyyy.

## 6. Acceptance (test stack, `.cutover/accept-team-roster-manager-api.mjs`)

API only. Names start with `ACCEPT`. Print row counts of `teams`, `team_members`,
`team_memberships`, `team_events`, `declarations`, `declaration_events` before and after; they
must be equal. Steps:

1. As admin: create ordinary team `ACCEPT Tổ X` and member `ACCEPT Nhân viên A` in an existing
   team; move A to `ACCEPT Tổ X` from the 1st of the current month; insert 2 declarations of A
   dated on the 3rd and the 10th (test rows; MSTs `0999000041`, `0999000042`).
2. Preview a correction of the move to the 5th: `willChange 1` (the row of the 3rd moves back).
   Apply with `expectedDeclarations 1`: stored team of the row of the 3rd = the old team; history
   newest event `period_date_changed` with `declarations 1`.
3. Same correction as a non-admin account with `teamsEdit` (create `ACCEPT-editor`): 403
   `admin_required`; nothing written (revision unchanged).
4. Leave A from today, then correct the leave to yesterday: member `left_on` = yesterday.
5. Create `ACCEPT Ban quản lý` with `kind: 'management'` (skip and use the existing one if a
   management group exists: then do not delete it); a second one: 409 `management_exists`.
6. Add member `ACCEPT Quản lý B` to it, insert one declaration of B today; `GET
   /api/v4/reporting/view` for the current month: team `ACCEPT Ban quản lý` has `countOnly true`,
   `kpi 0`, `decls 1`; the overall points equal those before step 6.
7. Cleanup: delete the test declarations (and their events), members, teams, events written by
   the script, the editor account. Counts equal the first print.

Run it twice in a row; both runs pass.

## 7. Risks

| Risk | Answer |
|---|---|
| `reportingLegacyMath.js` is large and used by every report | change only the resolve point and the flags; existing snapshot tests must stay byte-identical (R5.2) |
| A correction rewrites report history | intended (T13); administrator only; one history line per correction with old and new day |
| A manager's points disappear when Lan chooses "Tính cho người làm thực tế" | warning line of 4.4; default `keep` |
| Old browsers with a cached roster without `kind` | they see the group as an ordinary team until reload; the server report is right |
| Adjustments written for a manager still count | out of scope (T5); mention in the report to Lan |
