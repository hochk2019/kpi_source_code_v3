# Design: team roster upgrade

Read `requirements.md` first. Section numbers here are referenced by `tasks.md`.

## 1. Shape of the change

```
 page "Tổ đội" ── POST /teams/commands {expectedRevision, command} ──► TeamsService.runCommand
 (one dialog per action)                                               │ one transaction, lock team_roster:
                                                                       │  1. revision check (T11)
                                                                       │  2. read state  3. applyTeamCommand (pure, §4)
                                                                       │  4. persist teams, members, periods, events
                                                                       │  5. side effects (rename cascade, move restamp)
                                                                       │  6. syncMstAssignmentsWithRoster (existing)
                                                                       ▼
        teams, team_members (+ columns)   team_memberships   team_events        (migration 020, §2)
                                                                       │ read as the roster document (T8, §5.1)
        ┌────────────────────────────────────┬─────────────────────────┴───────────────┐
        ▼                                    ▼                                         ▼
 reports: buildReportData             import: assignee lookup                 GET /teams/overview
 person + team per row                team on the declaration date            roster + MST held + attention
        └──────────── all call teamTimeline.js (pure, packages/domain, §3) ────────────┘
 old whole-roster write (PUT /teams, shared key) ── unchanged code ── then reconcile periods "as of today" (§4.5)
```

| Layer | New | Changed |
|---|---|---|
| Pure rules (server and browser) | `packages/domain/src/teamTimeline.js` + `.d.ts` | `packages/domain/src/index.js`, `reportingLegacySupport.js` (+ `.d.ts`), `reportingLegacyMath.js` |
| Database | `server-v4/src/migration/files/020_team_roster_periods.ts` | `server-v4/src/migration/files/index.ts` |
| Server module `server-v4/src/modules/teams/` | `teamRosterPlan.ts`, `teamMembershipReconcile.ts`, `teamsOverview.ts`, `postgresTeamCommandsStore.ts` | `teamRosterDocument.ts`, `postgresTeamRosterAsyncReader.ts`, `postgresTeamsStore.ts`, `teamsStore.ts`, `teamsService.ts`, `TeamsController.ts`, `teamsRoutes.ts` |
| Server, other modules | | `declarations/importAssigneeLookup.ts`, `declarations/declarationsImportPlan.ts` |
| Browser, page | folder `src/components/team-roster/` (§6.9) | `src/components/TeamManager.tsx` (becomes a thin wrapper), `src/lib/apiRoutes.js`, `src/lib/teamRoster.js`, `src/components/reporting/ReportTeamsView.jsx`, `src/components/ReportViewer.tsx` |
| Browser, deleted | | `src/components/team-manager/*` and their tests (task C9) |

Patterns to copy: migration and overlap trigger `016_mst_assignment_periods.ts`; pure plan plus
store with `expectedWillChange` `mstReapplyPlan.ts` + `postgresMstReapplyStore.ts` (fake-pool tests
`tests/server-v4/postgresMstReapplyStore.test.js`); routes with `allowPublicViewer`
`mstAssignmentsRoutes.ts`; page, API client, copy file, numbers line, side panel and dialogs
`src/components/mst-periods/*`; URL state `mst-periods/model/urlState.js`; date in a dialog
`src/components/rules-editor/` dialog of spec `kpi-date-effective-scoring` (task C2 there).

## 2. Data model: migration 020

File `server-v4/src/migration/files/020_team_roster_periods.ts`, version 20, name
`team_roster_periods`, registered in `index.ts` after `migration019`. Every statement can run again.

```sql
ALTER TABLE teams ADD COLUMN IF NOT EXISTS lead_member_key TEXT NOT NULL DEFAULT '';   -- member id of the lead, '' = none
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS aliases JSONB NOT NULL DEFAULT '[]'::jsonb;  -- array of strings as typed
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS left_on DATE NULL;                    -- first day not working; NULL = active

-- T2: every row has an id the interface knows
UPDATE teams SET legacy_team_id = 'team-' || id WHERE legacy_team_id = '';
UPDATE team_members SET legacy_member_id = id WHERE legacy_member_id = '';

CREATE TABLE IF NOT EXISTS team_memberships (
  id BIGSERIAL PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES team_members(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  valid_during DATERANGE NOT NULL,          -- '[from, to]' inclusive, like mst_assignments.valid_during
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_team_memberships_member ON team_memberships(member_id);

-- overlap guard: copy mst_assignments_reject_overlap of migration 016, renamed
-- team_memberships_reject_overlap / trg_team_memberships_no_overlap, comparing member_id instead of
-- tax_code, error text 'team_membership_overlap %' with ERRCODE '23P01', DEFERRABLE INITIALLY DEFERRED.

CREATE TABLE IF NOT EXISTS team_events (
  id BIGSERIAL PRIMARY KEY,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  actor_username TEXT NOT NULL DEFAULT '',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- T3: go-live period, only for active members that have none
INSERT INTO team_memberships (member_id, team_id, valid_during)
SELECT tm.id, tm.team_id, daterange(NULL, NULL, '[]')
FROM team_members tm
WHERE tm.snapshot_key = 'active' AND tm.active = 1
  AND NOT EXISTS (SELECT 1 FROM team_memberships x WHERE x.member_id = tm.id);
```

`down`: drop the trigger, the function, both tables; keep the three columns (dropping them loses data).

Reading a period: `lower(valid_during)::text` (NULL = no first day) and, for the last day,
`CASE WHEN upper_inf(valid_during) THEN NULL ELSE (upper(valid_during) - 1)::text END`
(same expressions as `READ_ASSIGNMENT_LINKS_SQL` in `mstRosterSync.ts`). Writing:
`daterange(NULLIF($from,'')::date, NULLIF($to,'')::date, '[]')`.

Wire shape of the roster document (T8). Fields marked `?` are left out when empty or unknown, so
documents of today stay valid:

```ts
type TeamRoster = {
  version: 1;
  revision?: number;                                   // T11
  teams: Array<{
    id: string; name: string;
    leadMemberId?: string;
    members: Array<{ id: string; name: string; notes?: string; aliases?: string[] }>;   // people in the team today
  }>;
  departed?: Array<{ id: string; name: string; notes?: string; aliases?: string[]; leftOn: string; lastTeamId: string }>;
  formerTeams?: Array<{ id: string; name: string }>;   // inactive teams that still own periods
  memberships?: Array<{ memberId: string; teamId: string; from: string | null; to: string | null }>;
};
```

## 3. Rules (pure functions): `packages/domain/src/teamTimeline.js` (+ `teamTimeline.d.ts`)

Imports only `normalizeName`, `normalizeStr`, `mapMemberNamesToTeams` from
`./reportingLegacySupport.js` and `isYmd` from `./ruleTimeline.js`. Add
`export * from "./teamTimeline.js";` to `index.js`.

| Function | Contract |
|---|---|
| `lastDayOfMonth(ym)` | `'2026-11'` gives `'2026-11-30'`; `'2028-02'` gives `'2028-02-29'`; not `yyyy-mm`: `''` |
| `buildTeamTimeline(roster)` | an object for `resolveTeamMember`; never throws; steps below |
| `resolveTeamMember(timeline, rawName, ymd)` | `{ known, name, team, memberId }`; rules below |
| `periodsOfMember(roster, memberId)` | the member's periods `[{ teamId, team, from, to }]`, oldest first (the browser shows them); a member without periods: one period of the present team with `from: null, to: null` |

`buildTeamTimeline(roster)`:

1. `current = mapMemberNamesToTeams(roster)` (keys: names and aliases of active members; values
   `{ team, name }`). For each distinct `name`: one person
   `{ memberId: '', name, active: true, leftOn: null, periods: [{ from: null, to: null, team }] }`.
   Every key of `current` points to its person. This step alone reproduces today's behaviour (R1.3).
2. When `roster.memberships` is a non-empty array: `teamName(id)` looks in `roster.teams` then
   `roster.formerTeams`. For every member of `roster.teams[].members` that has at least one valid
   period (member id matches, `from`/`to` null or `isYmd`, team name known): set `memberId` and
   replace `periods` of the person found by `normalizeName(member.name)`, sorted by `from` (null
   first).
3. For every entry of `roster.departed` (sorted so the later `leftOn` comes first): a person
   `{ memberId, name, active: false, leftOn, periods }` from its valid periods; skip it when it has
   none. Its keys are `normalizeName(name)` and each alias; a key already taken is not replaced.

`resolveTeamMember(timeline, rawName, ymd)`:

- `key = normalizeName(rawName)`; no key or no person: `{ known: false, name: normalizeStr(rawName), team: '', memberId: '' }`.
- Person found: `name` = the person's name; `team` =
  1. the period with `(from === null || from <= ymd) && (to === null || ymd <= to)` when `isYmd(ymd)`;
  2. else, when `isYmd(ymd)`, the last period with `from !== null && from <= ymd` or `from === null`
     (nearest earlier); when there is none, the first period;
  3. `ymd` not a date: the last period.

Test tables. Fixture `R`:

```js
const R = {
  version: 1,
  teams: [
    { id: 't1', name: 'Tổ 1', members: [{ id: 'minh', name: 'Trần Văn Minh' }] },
    { id: 't2', name: 'Tổ 2', members: [{ id: 'huong', name: 'Nguyễn Thị Hương', aliases: ['Huong NT'] }, { id: 'lan', name: 'Lan' }] },
  ],
  formerTeams: [{ id: 't9', name: 'Tổ cũ' }],
  departed: [{ id: 'bao', name: 'Bảo', leftOn: '2026-10-01', lastTeamId: 't1' }],
  memberships: [
    { memberId: 'huong', teamId: 't1', from: null, to: '2026-11-30' },
    { memberId: 'huong', teamId: 't2', from: '2026-12-01', to: null },
    { memberId: 'bao', teamId: 't9', from: null, to: '2026-03-31' },
    { memberId: 'bao', teamId: 't1', from: '2026-04-01', to: '2026-09-30' },
    { memberId: 'lan', teamId: 't1', from: '2026-02-01', to: '2026-03-31' },
    { memberId: 'lan', teamId: 't2', from: '2026-08-01', to: null },
  ],
};
```

| rawName | ymd | Expected `{ known, name, team }` |
|---|---|---|
| `'Nguyễn Thị Hương'` | `'2026-11-30'` | true, `'Nguyễn Thị Hương'`, `'Tổ 1'` |
| `'Nguyễn Thị Hương'` | `'2026-12-01'` | true, same name, `'Tổ 2'` |
| `'huong nt'` | `'2026-12-15'` | true, `'Nguyễn Thị Hương'`, `'Tổ 2'` |
| `'NGUYEN THI HUONG'` | `'2026-06-01'` | true, `'Nguyễn Thị Hương'`, `'Tổ 1'` |
| `'Trần Văn Minh'` (no period in the fixture) | `'2020-01-01'` | true, `'Trần Văn Minh'`, `'Tổ 1'` |
| `'Bảo'` | `'2026-02-10'` | true, `'Bảo'`, `'Tổ cũ'` |
| `'Bảo'` | `'2026-09-30'` | true, `'Bảo'`, `'Tổ 1'` |
| `'Bảo'` | `'2026-11-15'` (after leaving) | true, `'Bảo'`, `'Tổ 1'` |
| `'Lan'` | `'2026-05-10'` (gap) | true, `'Lan'`, `'Tổ 1'` |
| `'Lan'` | `'2026-01-01'` (before the first period) | true, `'Lan'`, `'Tổ 1'` |
| `'Lan'` | `'2026-08-01'` | true, `'Lan'`, `'Tổ 2'` |
| `'Nguyễn Thị Hương'` | `''` | true, same name, `'Tổ 2'` |
| `'Người lạ'` | `'2026-12-01'` | false, `'Người lạ'`, `''` |
| `''` | `'2026-12-01'` | false, `''`, `''` |

Roster without `memberships`: `{ version: 1, teams: R.teams }` and `'Nguyễn Thị Hương'`,
`'2026-06-01'` gives `'Tổ 2'` (today's team for every date). A roster where `'Bảo'` is also the
name of an active member of `'Tổ 2'`: `'Bảo'` resolves to the active one.

`periodsOfMember(R, 'huong')`: `[{teamId:'t1',team:'Tổ 1',from:null,to:'2026-11-30'},{teamId:'t2',team:'Tổ 2',from:'2026-12-01',to:null}]`;
`periodsOfMember(R, 'minh')`: `[{teamId:'t1',team:'Tổ 1',from:null,to:null}]`.

## 4. Commands: `server-v4/src/modules/teams/teamRosterPlan.ts` (pure)

No clock, no database. Imports: `normalizeStr`, `slugify` from `../../legacy/legacy-normalizers.js`;
`normalizePersonName` from `../mst-assignments/mstAssignmentChanges.js` (the name key);
`dayBefore` from `../mst-assignments/mstPeriodRules.js`; `isYmd` from
`../../../../packages/domain/src/ruleTimeline.js`.

```ts
export type TeamState = { id: string; name: string; active: boolean; leadMemberId: string | null };   // array order = display order
export type MemberState = { id: string; name: string; notes: string; aliases: string[]; active: boolean; teamId: string; leftOn: string | null };
export type MembershipState = { memberId: string; teamId: string; from: string | null; to: string | null };
export type RosterState = { teams: TeamState[]; members: MemberState[]; memberships: MembershipState[] };
export type PlanContext = { today: string };            // yyyy-mm-dd, Vietnam
export type TeamEvent = { type: string; payload: Record<string, unknown> };
export type PlanEffect =
  | { type: 'renameTeam'; teamId: string; from: string; to: string }
  | { type: 'renameMember'; memberId: string; to: string }
  | { type: 'restampDeclarations'; memberId: string; names: string[]; toTeam: string; fromDate: string; expected: number }
  | { type: 'guardUnused'; memberId: string; names: string[] };
export type PlanResult = { state: RosterState; events: TeamEvent[]; effects: PlanEffect[] };
export class TeamPlanError extends Error { constructor(readonly statusCode: number, readonly code: string, message: string) }
export function applyTeamCommand(state: RosterState, command: TeamCommand, ctx: PlanContext): PlanResult;
export function toRosterDocument(state: RosterState, revision: number): TeamRoster;   // §2 wire shape
```

`applyTeamCommand` never mutates its input.

### 4.1 Commands

```ts
export type TeamCommand =
  | { type: 'createTeam'; name: string }
  | { type: 'renameTeam'; teamId: string; name: string }
  | { type: 'reorderTeams'; teamIds: string[] }                 // every active team id, new order
  | { type: 'removeTeam'; teamId: string }
  | { type: 'setTeamLead'; teamId: string; memberId: string | null }
  | { type: 'addMember'; teamId: string; name: string; aliases?: string[]; notes?: string }
  | { type: 'updateMember'; memberId: string; name?: string; aliases?: string[]; notes?: string }
  | { type: 'moveMember'; memberId: string; toTeamId: string; from: string; updateDeclarations?: boolean; expectedDeclarations?: number }
  | { type: 'leaveMember'; memberId: string; from: string }
  | { type: 'returnMember'; memberId: string; teamId: string; from: string }
  | { type: 'removeMember'; memberId: string };
```

### 4.2 Rules

- Text: names, aliases and notes go through `normalizeStr`. Limits: name and each alias 1 to 80
  characters, notes at most 300, at most 5 aliases. Aliases: drop empties, drop one whose key equals
  the member's own name key, drop duplicates by key (keep the first).
- New team id: `team-` + `slugify(name)`; new member id: `slugify(teamId + '-' + slugify(name))`;
  when the id exists among all teams (or all members, active or not) append `-2`, `-3`, ….
- Name key = `normalizePersonName(text)`. "Taken" (T12) = the key equals the name key or an alias
  key of another **active** member. A key equal to the name key of an **inactive** member:
  `member_departed`.
- Team name: unique by key among active teams.
- `createTeam`: append `{ active: true, leadMemberId: null }`. Event `team_created`.
- `renameTeam`: same key and same text: `no_change`. Event `team_renamed`; effect `renameTeam`.
- `reorderTeams`: `teamIds` must be exactly the active team ids; inactive teams go last. Event
  `teams_reordered` with the names in the new order. Same order: `no_change`.
- `removeTeam`: no active member has this `teamId`, else `team_not_empty`. `active = false`,
  `leadMemberId = null`. Event `team_removed`.
- `setTeamLead`: `memberId` null clears; otherwise the member is active and in this team, else
  `lead_not_in_team`. Same value: `no_change`. Event `lead_changed` (names, `''` for none).
- `addMember`: team active; period `{ from: null, to: null }` (T3: a new person has no earlier
  declarations; an old name met on declarations gets its team for all of them). Event `member_added`.
- `updateMember`: member active. A changed name: the old name is added in front of the aliases
  (T13) unless its key equals the new name key or the list already has it; then the 5-alias limit
  drops the last ones. Effect `renameMember`. Event `member_updated` with
  `changes: [{ field, from, to }]` for `name`, `aliases` (joined with `, `), `notes`. Nothing
  changed: `no_change`.
- `moveMember` (T5), `D = from`: member active; target team active; `D` valid and `D <= today`.
  Periods of the member sorted by `from` (null first): drop those with `from !== null && from >= D`;
  in the rest, the one with `to === null || to >= D` gets `to = dayBefore(D)`; append
  `{ toTeamId, from: D, to: null }`; when the period before the new one has the same team and ends
  on `dayBefore(D)`, merge them (keep its `from`, `to = null`). Result equal to the periods before:
  `same_team`. `teamId = toTeamId`. When the member was lead of a team: clear it, event
  `lead_changed`. Event `member_moved` `{ memberId, name, fromTeam, toTeam, from: D }` (`fromTeam` =
  name of the team before the command). With `updateDeclarations`: effect `restampDeclarations`
  `{ names: [name, ...aliases], toTeam: <name>, fromDate: D, expected: expectedDeclarations ?? -1 }`.
- `leaveMember`, `D = from`: member active; `D` valid, `D <= today`; the open period `P`
  (`to === null`): when `P.from !== null`, `D > P.from`, else `invalid_date`; `P.to = dayBefore(D)`;
  `active = false`, `leftOn = D`; lead cleared as above. Event `member_left`.
- `returnMember`: member inactive, else `member_active`; team active; `D` valid, `D <= today`,
  `D >= leftOn`; append `{ teamId, from: D, to: null }`; `active = true`, `leftOn = null`,
  `teamId`. Its name or aliases now taken by an active member: `member_name_taken`. Event
  `member_returned`.
- `removeMember` (T17): the member has exactly one period, else `member_in_use`. Remove the member
  and the period; clear lead. Effect `guardUnused` (the store checks MST, declarations, accounts
  and throws `member_in_use`). Event `member_removed`.

### 4.3 Errors (`TeamPlanError`)

| Code | Status | Message |
|---|---|---|
| `invalid_name` | 400 | "Tên không được để trống và dài tối đa 80 ký tự." |
| `invalid_notes` | 400 | "Ghi chú dài tối đa 300 ký tự." |
| `invalid_date` | 400 | "Ngày không hợp lệ." / leave: "Ngày nghỉ phải sau ngày vào tổ (dd/mm/yyyy)." / return: "Ngày đi làm lại không được trước ngày nghỉ (dd/mm/yyyy)." |
| `date_in_future` | 400 | "Chưa hỗ trợ ngày trong tương lai. Hãy thực hiện vào đúng ngày đó." |
| `not_found` | 404 | "Không tìm thấy tổ hoặc nhân viên. Tải lại trang rồi thử lại." |
| `team_name_taken` | 409 | "Đã có tổ tên <tên>." |
| `member_name_taken` | 409 | "Tên <tên> đang được dùng cho <tên chính> (<tổ>)." |
| `member_departed` | 409 | "<tên> là nhân viên đã nghỉ từ dd/mm/yyyy. Hãy dùng “Cho đi làm lại”." |
| `team_not_empty` | 409 | "<tên tổ> còn <n> nhân viên. Chuyển họ sang tổ khác trước." |
| `lead_not_in_team` | 409 | "Trưởng tổ phải là nhân viên đang ở <tên tổ>." |
| `same_team` | 409 | "<tên> đã ở <tổ> từ ngày đó." |
| `member_inactive` | 409 | "<tên> đã nghỉ. Hãy dùng “Cho đi làm lại”." |
| `member_active` | 409 | "<tên> đang làm việc." |
| `member_in_use` | 409 | "<tên> đã có dữ liệu trong hệ thống. Hãy dùng “Cho nghỉ”." |
| `invalid_order` | 400 | "Danh sách tổ không khớp. Tải lại trang rồi thử lại." |
| `no_change` | 409 | "Không có gì thay đổi." |

Dates inside messages are dd/mm/yyyy. Team names are written as stored and never prefixed with the word "tổ" (a team is usually called "Tổ 1", and "Xóa tổ Tổ 1" reads badly). In the message of the code for a taken team name, <tên> is the name of the existing team, not the text typed.

### 4.4 Events (`team_events.event_type`, payload)

`team_created {teamId, name}`; `team_renamed {teamId, from, to, declarations, adjustments}` (counts
added by the store); `team_removed {teamId, name}`; `teams_reordered {order: string[]}`;
`lead_changed {teamId, teamName, from, to}`; `member_added {memberId, name, teamId, teamName}`;
`member_updated {memberId, name, changes}`; `member_moved {memberId, name, fromTeam, toTeam, from, declarations}`
(`declarations` added by the store, 0 without restamp); `member_left {memberId, name, teamName, from}`;
`member_returned {memberId, name, teamName, from}`; `member_removed {memberId, name, teamName}`;
`roster_replaced {teams, members}` (§4.5).

Test tables for `applyTeamCommand`. Fixture `S` (today `'2026-12-03'`):

```js
const S = {
  teams: [
    { id: 'team-to-1', name: 'Tổ 1', active: true, leadMemberId: 'huong' },
    { id: 'team-to-2', name: 'Tổ 2', active: true, leadMemberId: null },
  ],
  members: [
    { id: 'huong', name: 'Nguyễn Thị Hương', notes: '', aliases: ['Huong NT'], active: true, teamId: 'team-to-1', leftOn: null },
    { id: 'minh', name: 'Trần Văn Minh', notes: '', aliases: [], active: true, teamId: 'team-to-1', leftOn: null },
    { id: 'tuan', name: 'Tuấn', notes: '', aliases: [], active: true, teamId: 'team-to-2', leftOn: null },
    { id: 'bao', name: 'Bảo', notes: '', aliases: [], active: false, teamId: 'team-to-1', leftOn: '2026-10-01' },
  ],
  memberships: [
    { memberId: 'huong', teamId: 'team-to-1', from: null, to: null },
    { memberId: 'minh', teamId: 'team-to-1', from: null, to: null },
    { memberId: 'tuan', teamId: 'team-to-2', from: '2026-06-01', to: null },
    { memberId: 'bao', teamId: 'team-to-1', from: null, to: '2026-09-30' },
  ],
};
```

| # | Command | Expected |
|---|---|---|
| 1 | `createTeam 'Tổ 3'` | third team id `'team-to-3'`, active, no lead; event `team_created` |
| 2 | `createTeam ' tổ  1 '` | error `team_name_taken` |
| 3 | `createTeam ''` | error `invalid_name` |
| 4 | `renameTeam team-to-1 'Tổ A'` | name changed; event `team_renamed`; effect `renameTeam {from:'Tổ 1', to:'Tổ A'}` |
| 5 | `renameTeam team-to-1 'Tổ 2'` | `team_name_taken` |
| 6 | `reorderTeams ['team-to-2','team-to-1']` | order swapped; event `teams_reordered {order:['Tổ 2','Tổ 1']}` |
| 7 | `reorderTeams ['team-to-2']` | `invalid_order` |
| 8 | `removeTeam team-to-2` | `team_not_empty` (message has 1) |
| 9 | `setTeamLead team-to-2 'tuan'` | lead set; event `lead_changed {from:'', to:'Tuấn'}` |
| 10 | `setTeamLead team-to-2 'minh'` | `lead_not_in_team` |
| 11 | `addMember team-to-2 'Lê Văn An'` | member id `'team-to-2-le-van-an'`, active; period `{from:null,to:null}`; event `member_added` |
| 12 | `addMember team-to-2 'huong nt'` | `member_name_taken` |
| 13 | `addMember team-to-2 'bao'` | `member_departed` (message has 01/10/2026) |
| 14 | `updateMember minh {name:'Trần Minh'}` | name `'Trần Minh'`, aliases `['Trần Văn Minh']`; effect `renameMember`; event `member_updated` with one change `name` and one `aliases` |
| 15 | `updateMember minh {aliases:['Minh TV','minh tv','Trần Văn Minh','']}` | aliases `['Minh TV']` |
| 16 | `updateMember minh {name:'Tuấn'}` | `member_name_taken` |
| 17 | `moveMember huong → team-to-2 from '2026-12-01'` | periods of huong `[{team-to-1,null,'2026-11-30'},{team-to-2,'2026-12-01',null}]`; `teamId` team-to-2; lead of Tổ 1 cleared; events `lead_changed`, `member_moved {fromTeam:'Tổ 1', toTeam:'Tổ 2', from:'2026-12-01'}` |
| 18 | after 17: `moveMember huong → team-to-2 from '2026-11-15'` | periods `[{team-to-1,null,'2026-11-14'},{team-to-2,'2026-11-15',null}]` |
| 19 | after 17: `moveMember huong → team-to-1 from '2026-12-02'` | periods `[{team-to-1,null,'2026-11-30'},{team-to-2,'2026-12-01','2026-12-01'},{team-to-1,'2026-12-02',null}]` |
| 20 | after 17: `moveMember huong → team-to-1 from '2026-12-01'` | periods `[{team-to-1,null,null}]` (merged) |
| 21 | `moveMember huong → team-to-1 from '2026-12-01'` | `same_team` |
| 22 | `moveMember huong → team-to-2 from '2026-12-04'` | `date_in_future` |
| 23 | `moveMember huong → team-to-2 from '2026-02-30'` | `invalid_date` |
| 24 | `moveMember bao → team-to-2 from '2026-12-01'` | `member_inactive` |
| 25 | `moveMember huong → team-to-2 from '2026-12-01', updateDeclarations, expectedDeclarations 7` | as 17 plus effect `restampDeclarations {names:['Nguyễn Thị Hương','Huong NT'], toTeam:'Tổ 2', fromDate:'2026-12-01', expected:7}` |
| 26 | `leaveMember tuan from '2026-12-01'` | period `{team-to-2,'2026-06-01','2026-11-30'}`; inactive; `leftOn '2026-12-01'`; event `member_left` |
| 27 | `leaveMember tuan from '2026-06-01'` | `invalid_date` (message has 01/06/2026) |
| 28 | `leaveMember huong from '2026-12-03'` | lead of Tổ 1 cleared; period ends `'2026-12-02'` |
| 29 | `returnMember bao → team-to-2 from '2026-12-01'` | active; periods `[{team-to-1,null,'2026-09-30'},{team-to-2,'2026-12-01',null}]`; event `member_returned` |
| 30 | `returnMember bao → team-to-2 from '2026-09-15'` | `invalid_date` (message has 01/10/2026) |
| 31 | `returnMember huong …` | `member_active` |
| 32 | `removeMember minh` | member and period gone; effect `guardUnused {names:['Trần Văn Minh']}`; event `member_removed` |
| 33 | `removeMember bao` after command 29 | `member_in_use` (two periods) |
| 34 | any command with an unknown team or member id | `not_found` |

`toRosterDocument(S, 12)`: `revision 12`; `teams[0]` has `leadMemberId: 'huong'` and members
Hương (with `aliases`) and Minh sorted by name with `localeCompare(…, 'vi', { sensitivity: 'base' })`;
`departed: [{ id:'bao', name:'Bảo', leftOn:'2026-10-01', lastTeamId:'team-to-1' }]`; no
`formerTeams` key; `memberships` has the four rows.

### 4.5 After a whole-roster write: `server-v4/src/modules/teams/teamMembershipReconcile.ts` (pure)

```ts
export type ReconcileMember = { rowId: string; teamRowId: string };                       // active members after the write
export type ReconcilePeriod = { id: string; memberRowId: string; teamRowId: string; from: string | null; to: string | null };
export type ReconcileOps = { close: Array<{ id: string; to: string }>; remove: string[]; insert: Array<{ memberRowId: string; teamRowId: string; from: string | null }> };
export function planMembershipReconcile(members: ReconcileMember[], periods: ReconcilePeriod[], today: string): ReconcileOps;
```

Per active member, with `open` = its period where `to === null`:

| Situation | Ops |
|---|---|
| no period at all | insert `{ from: null }` |
| periods, none open (a person who left is back in the document) | insert `{ from: today }` |
| open, same team | nothing |
| open, other team, `open.from === null` or `open.from < today` | close `{ to: dayBefore(today) }`, insert `{ from: today }` |
| open, other team, `open.from >= today` | remove the open one, insert `{ from: today }` |

Each row is one test. Periods of members that are not in `members` are left alone.

## 5. Server

### 5.1 Document and reader

`teamRosterDocument.ts`: `TeamMember` gains `aliases?: string[]`; `TeamRecord` gains
`leadMemberId?: string`; `TeamRoster` gains the optional fields of §2. `normalizeTeamRoster` keeps
them when present and valid (strings normalised; `memberships` rows need two non-empty ids and
`from`/`to` null or `isYmd`; `revision` a non-negative integer) and adds no key when absent, so
`{ version: 1, teams }` documents come out unchanged (existing tests stay green untouched).

`postgresTeamRosterAsyncReader.ts`: the two existing queries and `buildRosterSnapshot` stay. After
them, inside its own `try`, run the extra queries; on any error return the document without extras
(R2.2: a server deployed before migration 020 still reads the roster):

```sql
SELECT id, legacy_team_id, lead_member_key, active, name FROM teams WHERE snapshot_key = 'active' ORDER BY sort_order, name;
SELECT id, legacy_member_id, team_id, full_name, notes, aliases, active, left_on::text AS left_on
  FROM team_members WHERE snapshot_key = 'active';
SELECT m.member_id, m.team_id, lower(m.valid_during)::text AS from_day,
       CASE WHEN upper_inf(m.valid_during) THEN NULL ELSE (upper(m.valid_during) - 1)::text END AS to_day
  FROM team_memberships m ORDER BY m.member_id, lower(m.valid_during) NULLS FIRST;
SELECT COALESCE(MAX(id), 0)::int AS revision FROM team_events;
```

Put the mapping from these rows to a `RosterState` in an exported function `rowsToRosterState`
(in `postgresTeamCommandsStore.ts`, used by the reader and the store), then
`toRosterDocument(state, revision)`. Row ids become member ids and team ids through
`legacy_member_id` / `legacy_team_id`. `formerTeams` lists inactive teams referenced by a period.

### 5.2 Store: `postgresTeamCommandsStore.ts`

`TeamsStore` (`teamsStore.ts`) gains optional methods; `PostgresTeamsStore` implements them by
delegating to this file; SQLite and noop stores do not have them.

```ts
applyCommand?(input: { command: TeamCommand; expectedRevision: number; actor: string; today: string; now: string }):
  Promise<{ roster: TeamRoster; mstSync: MstRosterSyncResult; declarations: number }>;
previewMove?(input: { memberId: string; toTeamId: string; from: string }): Promise<{ willChange: number; skippedReviewed: number }>;
readHistory?(input: { limit: number; before: number | null }): Promise<{ events: TeamEventRecord[]; nextBefore: number | null }>;
readOverviewFacts?(today: string): Promise<{ runningMst: Array<{ taxCode: string; personImport: string; personExport: string }>; staffCounts: Array<{ name: string; declarations: number; lastDate: string }> }>;
```

`applyCommand`, inside `withPgTransaction`:

1. `LOCK_TEAM_ROSTER_SQL` (export it from `postgresTeamsStore.ts`).
2. Revision query of §5.1; different from `expectedRevision`:
   `TeamPlanError(409, 'roster_stale', 'Tổ đội vừa được người khác sửa. Tải lại rồi thực hiện lại.')`.
3. Read the three row sets of §5.1, `rowsToRosterState`, `applyTeamCommand`.
4. Effects that can refuse, before any write:
   - `guardUnused`: `member_in_use` when any of these counts is above 0: MST rows
     (`import_member_id` or `export_member_id` = the row id, or `lower(person_import_name)` /
     `lower(person_export_name)` in the lower-cased names), declarations
     (`lower(staff_name_snapshot)` in the names), accounts (`auth_accounts.member_id` = member id).
   - `restampDeclarations`: read candidates (SQL below), compute `willChange`; when
     `expected !== willChange.length`: `TeamPlanError(409, 'preview_stale', 'Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi thực hiện.')`.
5. Persist the new state: upsert every team (row id = the existing row with that `legacy_team_id`,
   else `randomUUID()`; columns `name, sort_order, active, lead_member_key, updated_at`); upsert
   every member (row id by `legacy_member_id`; columns `team_id, full_name, notes, aliases, active,
   left_on, sort_order, updated_at`); delete the member rows of a `removeMember`;
   `DELETE FROM team_memberships` then insert every period of the state (the table is small; the
   deferred trigger checks at commit).
6. Effects that write: `renameTeam`:
   `UPDATE declarations SET team_name_snapshot = $2 WHERE lower(team_name_snapshot) = lower($1)`,
   `UPDATE kpi_adjustments SET team_name_snapshot = $2 WHERE lower(team_name_snapshot) = lower($1)`,
   `UPDATE auth_accounts SET team_name = $2 WHERE team_id = $3`; put both row counts into the
   `team_renamed` event. `renameMember`: `UPDATE auth_accounts SET member_name = $2 WHERE member_id = $1`.
   `restampDeclarations`: update and events below; count into `member_moved`.
7. Insert the events (`team_events`), `occurred_at = now`, `actor_username = actor`.
8. `syncMstAssignmentsWithRoster(client, { actor, now })` (existing; it reads active members).
9. Return the document read back with the new revision.

Move candidates and writes (pattern `postgresMstReapplyStore.ts`):

```sql
SELECT d.id::text AS id, d.declaration_no, d.branch_code, COALESCE(d.team_name_snapshot, '') AS team, d.reviewed
FROM declarations d
WHERE d.deleted_at IS NULL AND d.declared_at >= $1::date AND lower(d.staff_name_snapshot) = ANY($2::text[]);
-- willChange = not reviewed and normalizePersonName(team) !== normalizePersonName(toTeam)
-- skippedReviewed = reviewed and the same difference
UPDATE declarations d SET team_name_snapshot = $2
WHERE d.id::text = ANY($1::text[]) AND d.deleted_at IS NULL AND d.reviewed = FALSE;
INSERT INTO declaration_events (declaration_id, event_type, payload, actor_username, occurred_at)
SELECT u.id, 'team_move', u.payload::jsonb, $3, $4::timestamptz FROM unnest($1::text[], $2::text[]) AS u(id, payload);
-- payload: { key: `${declaration_no}_${branch_code}`, source: 'team_move', changes: [{ field: 'team', before, after }] }
```

`previewMove` runs steps 3 and the candidate read without a transaction and returns the two counts
(it applies the command only to get the names and the target team name; plan errors are returned
as they are).

`postgresTeamsStore.ts` (old path, T10), three changes only:

- `DELETE_STALE_TEAM_MEMBERS_SQL` and `DELETE_STALE_TEAMS_SQL` get `AND active = 1`.
- After the existing upserts and deletes, before `syncMstAssignmentsWithRoster`: read active
  members and all periods, `planMembershipReconcile(members, periods, today)`, apply the ops; clear
  `lead_member_key` of teams whose lead is not an active member of the team; insert one event
  `roster_replaced {teams: <count>, members: <count>}`. `today` = `vietnamYmd(new Date(updatedAt))`.
- Wrap these additions in a guard: when `team_memberships` does not exist
  (`SELECT to_regclass('team_memberships') IS NOT NULL AS ready`), skip them.

### 5.3 Overview: `teamsOverview.ts` (pure) and the service

```ts
export function buildTeamsOverview(input: {
  roster: TeamRoster;
  runningMst: Array<{ taxCode: string; personImport: string; personExport: string }>;
  staffCounts: Array<{ name: string; declarations: number; lastDate: string }>;
  accounts: Array<{ username: string; memberId: string | null }> | null;      // null = caller may not see accounts
}): {
  mstByMember: Record<string, number>;            // distinct tax codes of running periods naming the member (name or alias)
  attention: {
    unknownStaff: Array<{ name: string; declarations: number; lastDate: string }>;   // names known to nobody, most declarations first
    departedWithMst: Array<{ memberId: string; name: string; mst: number }>;
    unknownMstStaff: Array<{ name: string; mst: number }>;                            // on running MST periods, known to nobody
    teamsWithoutLead: Array<{ teamId: string; name: string }>;                        // teams with at least one member
    membersWithoutAccount: Array<{ memberId: string; name: string }>;                 // [] when accounts is null
  };
  accountByMember: Record<string, string> | null;
};
```

"Known" uses `buildTeamTimeline(roster)` + `resolveTeamMember(timeline, name, '')`. Test table
(roster `R` of §3 with lead `'minh'` on `t1`):

| Input | Expected |
|---|---|
| runningMst: 0101 import and export Trần Văn Minh; 0102 import huong nt, export Lan; 0103 import Bảo; 0104 import Ai Đó, export Bảo | `mstByMember = { minh: 1, huong: 1, lan: 1, bao: 2 }`; `departedWithMst [{bao,'Bảo',2}]`; `unknownMstStaff [{'Ai Đó',1}]` |
| staffCounts `[{'Linh',5,'2026-11-20'},{'Huong NT',3,'2026-12-01'},{'Bảo',2,'2026-09-01'}]` | `unknownStaff [{'Linh',5,'2026-11-20'}]` |
| teams | `teamsWithoutLead [{t2,'Tổ 2'}]` |
| accounts `[{username:'minh.tv', memberId:'minh'}]` | `accountByMember {minh:'minh.tv'}`; `membersWithoutAccount` Hương and Lan (document order) |
| accounts `null` | `accountByMember null`; `membersWithoutAccount []` |


Facts SQL (`readOverviewFacts`):

```sql
SELECT tax_code, person_import_name, person_export_name FROM mst_assignments WHERE valid_during @> $1::date;
SELECT staff_name_snapshot AS name, COUNT(*)::int AS declarations, MAX(declared_at)::text AS last_date
FROM declarations
WHERE deleted_at IS NULL AND COALESCE(staff_name_snapshot, '') <> '' AND declared_at >= ($1::date - 365)
GROUP BY staff_name_snapshot;
```

### 5.4 Routes (`teamsRoutes.ts`, base `/api/v4/teams`)

| Route | Who | Body / query | Answer |
|---|---|---|---|
| `GET /` and `PUT /` | as today | as today | as today (`GET` now carries the extra fields) |
| `GET /overview` | signed-in users and guests (`allowPublicViewer`) | | `{ ok, roster, mstByMember, attention, accountByMember, canEdit, today }` |
| `GET /history` | same | `limit` (1 to 100, default 50), `before` (event id) | `{ ok, events: [{ id, type, payload, actor, at }], nextBefore }` |
| `POST /move-preview` | `teamsEdit` or `accountManage` | `{ memberId, toTeamId, from }` | `{ ok, willChange, skippedReviewed }` |
| `POST /commands` | `teamsEdit` or `accountManage` | `{ expectedRevision: number, command }` (zod: discriminated union on `type`) | `{ ok, roster, mstSync, declarations }` |

Errors answer `{ ok: false, error: { code, message } }` through the existing `handleTeamsError`
(`TeamPlanError` is mapped like `TeamsHttpError`). A store without the method:
`TeamsHttpError(501, 'not_supported', 'Tính năng Tổ đội mới chỉ dùng được khi máy chủ chạy PostgreSQL.')`;
`GET /overview` in that mode answers with the roster, empty `mstByMember`, empty attention lists.
`today` = `vietnamYmd(new Date())`, computed in the service. `accounts` come from
`authStore.listAccounts()` only when the caller has `accountManage`; a guest gets
`canEdit: false`.

### 5.5 Reports (`packages/domain/src/reportingLegacyMath.js`, `buildReportData`)

Right after `memberTeamMap`: `const teamTimeline = buildTeamTimeline(sanitizedRoster);`.

Declarations (the block that starts with `const staffKey = normalizeName(sanitized.nhan_vien);`):

```js
const resolved = resolveTeamMember(teamTimeline, sanitized.nhan_vien, date);
const staffKey = resolved.known ? normalizeName(resolved.name) : normalizeName(sanitized.nhan_vien);
const staffName = resolved.known ? resolved.name : (sanitized.nhan_vien || "Chưa gán");
const rosterTeam = resolved.known ? resolved.team : "";
let teamName = sanitized.team;
if (rosterTeam && (!teamName || normalizeName(teamName) !== normalizeName(rosterTeam))) teamName = rosterTeam;
```

Adjustments (the block that starts with `const staffNameRaw = normalizeStr(adj.staffName) || 'Chưa gán';`):
`resolved = resolveTeamMember(teamTimeline, staffNameRaw, lastDayOfMonth(candidateMonth))`;
`staffKey` and `staffName` as above; `rosterTeam = resolved.known ? resolved.team : ""`; the two
lines that follow stay. Nothing else in the function changes; `memberTeamMap` stays for the code
that still reads it. `reportingLegacyMath.d.ts`: no signature change.

### 5.6 Import

`importAssigneeLookup.ts`: build `timeline = buildTeamTimeline(roster)` once in `load()`. In
`resolve`: after `resolveAssignee`, when `hit.staff`: `const r = resolveTeamMember(timeline, hit.staff, input.declaredAt)`;
`r.known && r.team` replaces `hit.team`. New method on the loaded object:
`canonicalStaff(name, declaredAt)` returning `{ name, team }` (`resolveTeamMember`; unknown:
`{ name: '', team: '' }`). `ImportAssigneeLookup` in `declarationsImportPlan.ts` declares it
optional.

`declarationsImportPlan.ts`, next to the existing block `if (lookup && !normalizeStr(mapped.nhan_vien))`:
when the row has a staff name and `lookup?.canonicalStaff`: `c = lookup.canonicalStaff(mapped.nhan_vien, String(mapped.date ?? ''))`;
when `c.name` and `c.name !== normalizeStr(mapped.nhan_vien)`: set `mapped.nhan_vien` and
`mapped.staff_name_snapshot` to `c.name`; when `c.name` and the row has no team: set `mapped.team`
and `mapped.team_name_snapshot` to `c.team`.

| Row | Roster `R` of §3 | Expected |
|---|---|---|
| no staff, MST period names `'Nguyễn Thị Hương'`, date 2026-11-20 | | staff `'Nguyễn Thị Hương'`, team `'Tổ 1'` |
| the same, date 2026-12-05 | | team `'Tổ 2'` |
| staff `'huong nt'`, no team, date 2026-12-05 | | staff `'Nguyễn Thị Hương'`, team `'Tổ 2'` |
| staff `'Người lạ'`, team `'Tổ X'` | | unchanged |

### 5.7 `mapMemberNamesToTeams` and the browser roster store

`packages/domain/src/reportingLegacySupport.js` and `src/lib/teamRoster.js` (two copies of the
same code): `sanitizeMember` keeps `aliases` (array of normalised non-empty strings, without the
one equal to the name key and without duplicates by key; no key when empty); `sanitizeTeam` keeps
`leadMemberId` when it is a non-empty string; `sanitizeRoster` copies `revision`, `departed`,
`formerTeams`, `memberships` when the input has them (deep copy, no validation beyond "is an
array" / "is a number"); `deepCloneRoster` copies the same. `mapMemberNamesToTeams`: after setting
the entry of the name key, for each alias key not yet in the map set the same `{ team, name }`.

| Roster | Expected map |
|---|---|
| `R` of §3 | `get('nguyen thi huong')` and `get('huong nt')` both `{ team: 'Tổ 2', name: 'Nguyễn Thị Hương' }`; size 4 |
| alias of one member equal to the name of another | the name wins; the alias is ignored |
| a roster of today (no aliases) | exactly the map of today |

## 6. Interface

Open `mockup.html` in a browser first; it is the target at 1440. Direction, tokens and primitives
are those of the app (`src/App.css`, `src/components/ui`, `src/components/designSystem`); the
mockup's own CSS is only an approximation and must not be copied. The mockup is clickable with sample data (menus, dialogs, side panels); its JavaScript only illustrates the flows and must not be copied either: the rules are sections 4 and 6.

### 6.1 Layout, top to bottom (UI skill section 3)

1. Numbers line (one strip with hairline dividers, pattern `MstNumbersStrip.jsx`): "Tổ",
   "Nhân viên", "MST đang giữ", "Tờ khai tháng <m>", "Điểm tháng <m>" (`<m>` = current month).
   The two current-month numbers are 20px, links to `?tab=reports&view=teams`, and each carries
   a compact up/down change against the previous month (Lan, 2026-12-20). Previous-month totals
   are not separate items. Hovering a current-month item shows this month, last month, and the
   change. "—" while loading or when the report fails. At the right end the button "Cần xử lý"
   with its count (warning text colour when above 0, hidden at 0).
2. Toolbar (one row): search "Tìm nhân viên…"; switch "Hiện người đã nghỉ (<n>)"; "Lịch sử";
   "Xuất Excel"; at the right end "Thêm tổ" (secondary) and "Thêm nhân viên" (primary, the only
   accent button). Without write permission the two right buttons are not rendered.
3. The table. No footer (no pagination: the roster is small).

No card around the table, no second title, no tabs. The old `PermissionBanner` is not used: the
shell already shows the read-only line.

### 6.2 Table (`TeamRosterTable.jsx`, semantic `<table>`)

Columns: "Nhân viên" (tên chính; aliases after it in muted text between brackets; neutral badge
"Trưởng tổ" for the lead), "Vào tổ từ" (dd/mm/yyyy or "Từ đầu"), "MST đang giữ", then the
current month (L7, table change 2026-12-20), "Tài khoản" (only when `accountByMember` is not
null: the user name or "Chưa có"), "Ghi chú" (truncated, full text in `title`), actions (icon
button `MoreHorizontal`, `aria-label` "Thao tác với <tên>").

The table shows only the current month (Lan, 2026-12-20). Header of two levels: first row
"Tháng <m>" (`<th colSpan={2} scope="colgroup">`, centred; `<m>` = number of the current
month); second row "Tờ khai" and "Điểm" (`<th scope="col">`). Every other column header spans
both rows (`rowSpan={2}`). A faint hairline (`border-ds-border-subtle`) sits on the left of
every column after "Nhân viên", including the month group, "Tài khoản" and "Ghi chú"
(Lan, 2026-12-20). "Tài khoản" is 144px so a login name is readable.
Each current-month number is followed by a compact change against the previous month (green
up, red down, a dash when unchanged; 11px so the current-month number stays primary). Points
use one decimal. The cell `title` lists this month, last month, and the change, for example
"Tháng 12: 284 tờ khai / Tháng 11: 464 tờ khai / Giảm 180 tờ so với tháng 11". When the
previous month failed to load, the current numbers stay and the arrows are omitted. Numbers
are right-aligned, `tabular-nums`, `Intl` `vi-VN`. The month numbers come from
`monthRanges(today)`; nothing is stored, so the labels move on by themselves when a new month
starts. The member panel still shows both months.

Rows:

- One group header row per team (`<tr>` with a `<th scope="rowgroup" colSpan>`): team name (16px,
  600), "Trưởng tổ: <tên>" or the text button "Chọn trưởng tổ", then "<n> nhân viên", and in the
  number columns the team sums; team menu: "Thêm nhân viên vào tổ này", "Đổi tên tổ", "Chọn trưởng
  tổ", "Đưa lên", "Đưa xuống", "Xóa tổ".
- Member rows, 36 to 40px, sorted by name. The name is a button that opens the member panel.
  Menu: "Sửa thông tin", "Chuyển tổ", "Đặt làm trưởng tổ" / "Bỏ trưởng tổ", "Cho nghỉ", "Xóa".
- With "Hiện người đã nghỉ": a last group "Đã nghỉ" with rows name, "Nghỉ từ dd/mm/yyyy", last team
  in "Ghi chú" position text "Tổ cuối: <tổ>", "MST đang giữ" in warning colour when above 0; menu
  "Cho đi làm lại".
- Search filters member rows by name and alias (no diacritics); a team without a match is hidden;
  nothing matches: empty state "Không tìm thấy nhân viên nào khớp “<q>”." with the button "Xóa tìm kiếm".
- No team at all: empty state "Chưa có tổ nào." with the button "Thêm tổ" (when allowed).
- Links: "MST đang giữ" of a member: `?tab=mst-hq&mstTab=mst&staff=<tên chính>`; declarations and
  points of a member: `?tab=reports&view=staff&q=<tên chính>`. The report opens on its own period
  (the period is not in the URL today); the link text in the panel says "Mở báo cáo".

The two months (L7, T18): `monthRanges(today)` of `model/rosterView.js` gives the current month
(first day of the month to `today` of the overview) and the previous month (its first to its
last day). Each month is one call of `fetchReportingViewModel({ from, to }, null)` of
`packages/api-client/src/reportingClient.js`, both started together. For a month: team header =
`teams.items[]` matched by `normalizeName(name)`; member = `staff.items[]` matched the same way
(people who left are matched too); "Tờ khai" = `stats.decls`; "Điểm" = `stats.kpi` (it already
includes adjustments, the same as "Tổng điểm" of the report). A team header shows the team total
of the report, not the sum of the rows under it: a person who moved in between counts in the
team of that time. Numbers of the previous month are plain text (the report period is not in
the URL, so a link could not open that month); numbers of the current month of a member are the
links above. Loading: skeleton text. A month that fails shows "—" in its own cells only, and one
line under the toolbar says "Chưa tải được số liệu tờ khai và điểm." with the button "Tải lại"
(it reloads both months).

### 6.3 Member panel (`MemberPanel.jsx`, side panel, pattern `MstDetailPanel.jsx`)

Title: tên chính. Sections: "Thông tin" (team, lead or not, aliases, notes, account when visible);
"Các tổ đã qua" (from `periodsOfMember`, newest first: "<tổ>: từ dd/mm/yyyy đến dd/mm/yyyy", "Từ
đầu", "đến nay"); "Hai tháng gần nhất" (two lines, "Tháng <p>: <n> tờ khai, <x> điểm" then "Tháng <m>: <n> tờ khai, <x> điểm"; "Mở báo cáo"); "MST đang giữ" (the count and
"Xem ở Gán MST"). Footer buttons for editors: "Sửa thông tin", "Chuyển tổ", "Cho nghỉ" (or "Cho đi
làm lại").

### 6.4 "Cần xử lý" (`AttentionPanel.jsx`, side panel)

One section per kind, hidden when empty; nothing at all: "Không có gì cần xử lý."

| Section | Line | Actions |
|---|---|---|
| "Tên trên tờ khai chưa thuộc tổ nào" | "<tên>: <n> tờ khai, gần nhất dd/mm/yyyy" | "Thêm vào tổ" (member dialog, name filled) and "Gộp vào nhân viên" (pick a member; adds the name as an alias with `updateMember`) |
| "MST của người đã nghỉ" | "<tên>: <n> MST" | link "Chuyển giao ở Gán MST" (`?tab=mst-hq&mstTab=mst&staff=<tên>`) |
| "Tên trên Gán MST chưa thuộc tổ nào" | "<tên>: <n> MST" | the same two actions as the first section |
| "Tổ chưa có trưởng tổ" | "<tổ>" | "Chọn trưởng tổ" |
| "Nhân viên chưa có tài khoản" | "<tên>" | link "Mở trang Tài khoản" (`?tab=accounts`) |

Viewers without the permission see the lines and the links, not the buttons.

### 6.5 History (`HistoryPanel.jsx`, side panel)

Newest first, 50 per page, "Xem thêm". Each line: sentence, then "<người làm>, hh:mm dd/mm/yyyy".
Sentences come from `model/eventText.js` (pure):

| Event | Sentence |
|---|---|
| `team_created` | "Thêm tổ mới: <name>." |
| `team_renamed` | "Đổi tên tổ: <from> thành <to>." plus, when counts above 0, " Cập nhật <n> tờ khai, <m> điểm cộng trừ." |
| `team_removed` | "Xóa tổ: <name>." |
| `teams_reordered` | "Sắp lại thứ tự tổ: <names joined with ', '>." |
| `lead_changed` | to set: "<to> làm trưởng tổ của <teamName>." / cleared: "<teamName> không còn trưởng tổ (trước là <from>)." |
| `member_added` | "Thêm <name> vào <teamName>." |
| `member_updated` | one clause per change: "Đổi tên <from> thành <to>", "Tên gọi khác: <to or 'không có'>", "Ghi chú: <to or 'trống'>"; joined with "; ", ending "." and starting with "<name>: " when the name did not change |
| `member_moved` | "Chuyển <name> từ <fromTeam> sang <toTeam> từ dd/mm/yyyy." plus " Cập nhật tổ trên <n> tờ khai." when above 0 |
| `member_left` | "<name> (<teamName>) nghỉ từ dd/mm/yyyy." |
| `member_returned` | "<name> đi làm lại ở <teamName> từ dd/mm/yyyy." |
| `member_removed` | "Xóa <name> khỏi <teamName>." |
| `roster_replaced` | "Lưu lại toàn bộ danh sách (<teams> tổ, <members> nhân viên)." |
| unknown type | "Thay đổi khác." |

Each row of this table is one test of `eventText`.

### 6.6 Dialogs (`src/components/ui/dialog.tsx`; pattern `mst-periods/dialogs/EndPeriodDialog.jsx`)

All: `<label>` on every field, first field focused, Enter submits, the submit button shows
"Đang lưu…" and is disabled while the request runs, a server error is shown inside the dialog
(`role="alert"`) with the server's sentence and the dialog stays open; success closes it, shows a
toast (`@/shared/toast`, `{ prefix: false }`) and reloads the overview and the shared keys
`TEAM_KEY`, `MST_KEY`, `MST_HISTORY_KEY`. On `roster_stale` the dialog shows the sentence and a
button "Tải lại" that reloads the overview and keeps the dialog open.

| Dialog | Fields | Text in the dialog | Submit / toast |
|---|---|---|---|
| Thêm tổ | "Tên tổ" | | "Thêm tổ" / "Đã thêm <tên>." |
| Đổi tên tổ | "Tên tổ" | "Tên mới sẽ thay tên cũ trên tờ khai, điểm cộng trừ và gán MST." | "Đổi tên tổ" / "Đã đổi tên tổ thành <tên>." |
| Chọn trưởng tổ | radio list of the team's members and "Không có trưởng tổ" | "Trưởng tổ chỉ để hiển thị, không đổi quyền của tài khoản." | "Lưu trưởng tổ" / "Đã lưu trưởng tổ của <tổ>." |
| Xóa tổ | confirm (`useAppDialog().confirm`, destructive) | "Xóa <tên>? Lịch sử của tổ vẫn được giữ." | "Xóa tổ" / "Đã xóa <tên>." |
| Thêm nhân viên | "Họ tên", "Tổ" (select), "Tên gọi khác" (up to 5 inputs, "Thêm tên gọi khác"), "Ghi chú" | under the alias field: "Cách viết khác của tên này trên tờ khai hoặc file Excel. Hệ thống coi là cùng một người." | "Thêm nhân viên" / "Đã thêm <tên> vào <tổ>." |
| Sửa thông tin | the same without "Tổ" | when the name changes: "Tên cũ được giữ làm tên gọi khác để tờ khai cũ vẫn tính cho người này." | "Lưu thông tin" / "Đã lưu thông tin <tên>." |
| Chuyển tổ | "Tổ mới" (select without the present team), "Chuyển từ ngày" (date, default today, max today), checkbox "Cập nhật tổ trên <n> tờ khai từ ngày này" (ticked; hidden when n is 0) | "Tờ khai trước ngày dd/mm/yyyy vẫn tính cho <tổ cũ>. Từ ngày này tính cho <tổ mới>."; when reviewed rows are skipped: "Giữ nguyên <m> tờ khai đã rà soát."; when the member is lead: "<tên> đang là trưởng tổ của <tổ cũ>; tổ này sẽ chưa có trưởng tổ." | "Chuyển tổ" / "Đã chuyển <tên> sang <tổ mới> từ dd/mm/yyyy." |
| Cho nghỉ | "Nghỉ từ ngày" (date, default today, max today) | "<tên> sẽ không còn trong các danh sách chọn nhân viên. Lịch sử và điểm KPI cũ được giữ."; when MSTs are held: "Đang giữ <n> MST." with the link "Chuyển giao ở Gán MST"; when an account is visible: "Tài khoản <username> vẫn đăng nhập được. Khóa ở trang Tài khoản nếu cần." | "Cho nghỉ" (destructive style) / "Đã ghi nhận <tên> nghỉ từ dd/mm/yyyy." |
| Cho đi làm lại | "Tổ" (select), "Đi làm lại từ ngày" (date, default today, min the leave day, max today) | | "Cho đi làm lại" / "Đã ghi nhận <tên> đi làm lại ở <tổ>." |
| Xóa nhân viên | confirm, destructive | "Xóa hẳn <tên>? Chỉ xóa được người chưa có tờ khai, MST hay tài khoản. Người đã có dữ liệu thì dùng “Cho nghỉ”." | "Xóa nhân viên" / "Đã xóa <tên>." |

The move dialog calls `POST /move-preview` when the team or the day changes (debounce 300ms) and
sends `updateDeclarations: true, expectedDeclarations: <n>` only when the checkbox is ticked and n
is above 0. "Đưa lên" / "Đưa xuống" and "Đặt làm trưởng tổ" / "Bỏ trưởng tổ" from a row menu save
at once without a dialog and show a toast.

Dates: an `<input type="date">` with `max`, like the date field of the rules dialog; texts show
dd/mm/yyyy through `formatDisplayDate` of `packages/domain/src/format.js`.

### 6.7 Excel (`model/exportWorkbook.js`: pure row builders; the component calls `loadXlsx`)

File `to-doi_<yyyy-mm-dd>.xlsx`. Sheets: `Thanh_vien` ("Tổ đội", "Nhân viên", "Tên gọi khác",
"Trưởng tổ" ("x" or empty), "Vào tổ từ", "Ghi chú"); `Da_nghi` ("Nhân viên", "Tổ cuối", "Nghỉ từ
ngày"); `Lich_su_to` ("Nhân viên", "Tổ", "Từ ngày", "Đến ngày"); `Cong_ty` exactly as today (move
the code of `handleExportExcel` that builds it, with its `getMSTMap` rows).

### 6.8 URL (`model/urlState.js`, pattern `mst-periods/model/urlState.js`)

Params next to `tab=teams`: `q` (search), `left=1` (show people who left), `panel` (`attention` or
`history`), `member` (member id, opens the member panel). Written with `history.replaceState`;
default values are not written; other params are kept.

### 6.9 Files of `src/components/team-roster/`

| File | Content | Limit |
|---|---|---|
| `teamRosterApi.js` | `createTeamRosterApi({ request })`: `getOverview`, `getHistory({ before })`, `previewMove`, `runCommand(expectedRevision, command)`; routes added to `API_V4_ROUTES.teams` (`overview`, `history`, `movePreview`, `commands`) | 60 lines |
| `teamRosterCopy.js` | every sentence of §6 as constants; `fillCopy(template, values)` | |
| `useTeamOverview.js` | loads the overview; `reload()`; state `{ data, loading, error }` (pattern `useMstOverview.js`) | 40 lines |
| `useMonthStats.js` | loads the report of the current and of the previous month (two requests started together); `{ current, previous, loading, error, reload }`, each month `{ byTeam, byStaff }` keyed by `normalizeName`, or `null` when that month failed | 80 lines |
| `model/rosterView.js` | pure: `monthRanges(today)`, `buildRosterGroups({ roster, mstByMember, stats, prevStats, accountByMember, query, showDeparted })`, `stripNumbers(groups)` (sums of the team groups), `joinedLabel(period)`, `leadNamesByTeam(roster)` | |
| `model/eventText.js`, `model/urlState.js`, `model/exportWorkbook.js` | §6.5, §6.8, §6.7 | |
| `TeamRosterPage.jsx` | state, loading, which dialog or panel is open, `runCommand` helper | 400 lines |
| `TeamNumbersStrip.jsx`, `TeamToolbar.jsx`, `TeamRosterTable.jsx`, `MemberPanel.jsx`, `AttentionPanel.jsx`, `HistoryPanel.jsx` | §6.1 to §6.5 | 300 lines each |
| `dialogs/TeamDialog.jsx`, `LeadDialog.jsx`, `MemberDialog.jsx`, `MoveMemberDialog.jsx`, `LeaveMemberDialog.jsx`, `ReturnMemberDialog.jsx` | §6.6 | 250 lines each |

`src/components/TeamManager.tsx` becomes:
`<PageLayout title="Tổ đội"><TeamRosterPage canEdit={canEdit} currentUser={currentUser} /></PageLayout>`
(the lazy import and the chunk name in `src/build/chunkStrategy.js` stay).

`monthRanges` test table:

| today | Expected |
|---|---|
| `'2026-12-03'` | current `{ from:'2026-12-01', to:'2026-12-03', month:12 }`, previous `{ from:'2026-11-01', to:'2026-11-30', month:11 }` |
| `'2027-01-05'` | current `{ from:'2027-01-01', to:'2027-01-05', month:1 }`, previous `{ from:'2026-12-01', to:'2026-12-31', month:12 }` |
| `'2028-03-31'` | previous `{ from:'2028-02-01', to:'2028-02-29', month:2 }` |

`buildRosterGroups` test table (roster `R` of §3 with lead `'minh'` on `t1`,
`mstByMember {minh: 2}`, stats `byStaff {'tran van minh': {decls: 10, kpi: 12.5}}`,
`byTeam {'to 1': {decls: 10, kpi: 12.5}}`, prevStats
`byStaff {'tran van minh': {decls: 40, kpi: 51}, 'nguyen thi huong': {decls: 30, kpi: 36.5}}`,
`byTeam {'to 1': {decls: 70, kpi: 87.5}}` (Hương was in Tổ 1 that month)):

| Input | Expected |
|---|---|
| defaults | 2 groups in document order; group 1 `{ name:'Tổ 1', leadName:'Trần Văn Minh', memberCount:1, mst:2, decls:10, kpi:12.5, prevDecls:70, prevKpi:87.5 }`, its row `{ id:'minh', isLead:true, joined:'Từ đầu', mst:2, decls:10, kpi:12.5, prevDecls:40, prevKpi:51 }`; group 2 `{ prevDecls:0, prevKpi:0 }` with rows Lan then Hương (sorted by name), Hương `joined:'01/12/2026'`, `aliases:['Huong NT']`, `decls:0, kpi:0, prevDecls:30, prevKpi:36.5` |
| `query: 'huong nt'` | only group 2 with only Hương |
| `query: 'zzz'` | no group |
| `showDeparted: true` | a last group `{ departed: true }` with Bảo `{ leftOn:'01/10/2026', lastTeam:'Tổ 1' }` |
| `stats: null` | `decls` and `kpi` are `null` everywhere; the `prev…` fields keep their values |
| `prevStats: null` | `prevDecls` and `prevKpi` are `null` everywhere; `decls` and `kpi` keep their values |
| `accountByMember: {minh:'minh.tv'}` | row minh `account:'minh.tv'`, others `account:''`; with `null`: no `account` key |

`leadNamesByTeam(R with lead)`: `{ 'to 1': 'Trần Văn Minh' }` (keys through `normalizeName`).

Report view "Theo tổ đội": `ReportViewer.tsx` computes `teamLeads = leadNamesByTeam(getTeamRoster())`
and passes it to `ReportTeamsView`; in the detail block that shows "Tổ đội: <tên>" add the line
"Trưởng tổ: <tên>" above "Thành viên: …" when the team has one.

## 7. Tests

| Layer | What |
|---|---|
| Domain | every table of §3 and §5.7; a report test: the fixture of §8 through `buildReportData`; existing report tests untouched and green |
| Server pure | tables of §4 (34 rows), §4.5, §5.3 |
| Server store | fake pool (pattern `postgresMstReapplyStore.test.js`): order of statements of §5.2, `roster_stale`, `preview_stale`, `member_in_use`, rollback on error; old path: stale deletes carry `active = 1`, reconcile ops applied, guard when the table is missing |
| Server routes | supertest (pattern `tests/server-v4/postgresTeamsRoute.test.js`): 401 without session, 403 without permission, guest reads `overview` and `history`, 501 with a store without commands, zod refusals |
| Import | table of §5.6 |
| Browser pure | `rosterView`, `eventText`, `urlState`, `exportWorkbook` |
| Browser components | Testing Library: table renders groups, menus and links; each dialog submits the right command and shows a server error; viewer sees no write control; `roster_stale` shows "Tải lại" |

## 8. Acceptance example (test stack)

All dates are in the past so that T4 (no future day) never interferes. Test data (delete it at the end; print row counts of `teams`, `team_members`, `team_memberships`,
`team_events`, `declarations`, `declaration_events`, `kpi_adjustments` before and after; the
script removes its own `team_events` rows and restores the teams it touched):

- team "ACCEPT Tổ X" and "ACCEPT Tổ Y" (created with commands);
- member "ACCEPT Nguyễn A" in X with alias "ACCEPT NVA";
- MST `0999000021` assigned to "ACCEPT Nguyễn A" (import and export) with no dates;
- declarations of that MST imported through the API: one dated 20/10/2026 with no staff, one dated
  15/11/2026 with no staff, one dated 16/11/2026 with staff "ACCEPT NVA".

| Step | Check |
|---|---|
| after the import | the three declarations carry staff "ACCEPT Nguyễn A", team "ACCEPT Tổ X" |
| `move-preview` A → Y from 01/11/2026 | `willChange` 2, `skippedReviewed` 0 |
| the move with `updateDeclarations` | 200; document: A in Y, two periods; declarations of November carry "ACCEPT Tổ Y", October "ACCEPT Tổ X"; two `team_move` declaration events |
| report 01/10 to 30/11/2026 | team X has the October declaration, team Y the two of November; staff "ACCEPT Nguyễn A" has 3 |
| the same command again with the old revision | 409 `roster_stale` |
| rename Y to "ACCEPT Tổ Z" | declarations of November carry "ACCEPT Tổ Z"; report shows Z, no Y |
| leave A from today | A not in `teams[].members`; in `departed`; overview: `departedWithMst` has A with 1 |
| report again | same numbers as before the leave |
| `removeMember` A | 409 `member_in_use` |
| `PUT /api/v4/teams` with the document read back | 200; A still in `departed`; one `roster_replaced` event |

## 9. Risks

| Risk | Answer |
|---|---|
| Reports change for existing data | step 1 of `buildTeamTimeline` is today's map; the go-live period has no bounds; existing report tests are a gate |
| A deploy before migration 020 | the reader keeps its two queries and treats the extras as optional (§5.1); the old write path guards on the table (§5.2) |
| Two writers | roster lock plus `expectedRevision`; lock order `team_roster` then `mst_assignments`, as today |
| Wrong team stamped on declarations | preview first, `expectedDeclarations`, reviewed rows never touched, an event per row |
| People who left deleted by an old client | the old path deletes only `active = 1` rows it no longer finds; R5.2 test |
| A name that changes | the old name stays as an alias (T13) |
| Overlapping periods | pure plan, deferred trigger, full replace of the small table inside the transaction |

## 10. Sources

- Workday "Put_Workteam": membership status changes are effective dated; set a member inactive
  instead of deleting to keep history (community.workday.com, Human_Resources v34.0).
- Odoo "Archive employees": people who leave are archived with a departure date and reason, not
  deleted (odoo.com/documentation, applications/hr/employees/archive).
- Crow HR "Employee lifecycle": transfer = a new record from an effective date; states derived
  from dates (hr.crow.sg/docs/people/lifecycle).
- This repo: `mst-assignment-periods` (periods, handover, re-apply with preview) and
  `kpi-date-effective-scoring` (one pure module decides by date; go-live freezes the past).
