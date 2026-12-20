# Requirements: team roster upgrade (trang Tổ đội)

Spec for the page "Tổ đội": backend and interface. It replaces task 3.4 of
`.kiro/specs/ui-refresh-2026` (which was a colour-token refresh only). Epic bead: see `progress.md`.

Words used here are the shared language of `.devin/skills/kpi-delivery-workflow/SKILL.md`
section 1, plus:

| Term | Meaning |
|---|---|
| tổ (team) | one row of `teams` with `snapshot_key = 'active'` |
| nhân viên (member) | one row of `team_members`; a person, in one team at a time |
| mã nhân viên, mã tổ (member id, team id) | the id the interface knows: `legacy_member_id`, `legacy_team_id` (roster field `id`) |
| tên chính (name) | `full_name` of a member; the name shown everywhere |
| tên gọi khác (alias) | another spelling of a member's name; a declaration or adjustment that carries it belongs to that member |
| giai đoạn ở tổ (membership period) | one row of `team_memberships`: a member, a team, a first day and a last day (both inclusive; empty = no bound) |
| chuyển tổ (move) | putting a member in another team from a day: the running period ends the day before |
| cho nghỉ (leave) | the member stops working from a day; the person is kept, marked "đã nghỉ" |
| cho đi làm lại (return) | a member who left starts a new period |
| trưởng tổ (lead) | the member a team names as its lead; display only |
| lịch sử tổ đội (team events) | rows of `team_events`: one row per change, written by the server |
| cần xử lý (attention list) | things the page asks the user to settle (R8) |
| hôm nay (today) | the calendar day in Vietnam (UTC+7): `vietnamYmd(new Date())` of `packages/domain/src/ruleTimeline.js` |

## 1. What the review found (2026-12-03, code, test stack `kpi_cutover`, screenshots in `.tmp/team-before/`)

| Id | Finding | Evidence |
|---|---|---|
| F1 | A team cannot be added, renamed or deleted in the interface. The button "Tạo tổ đội đầu tiên" only reloads. With an empty cache the browser shows three built-in teams "Team 1/2/3". | no such handler in `src/components/TeamManager.tsx`; `DEFAULT_ROSTER` in `src/lib/teamRoster.js` |
| F2 | The badge "Lead"/"Staff" is invented (more than 30 MSTs = "Lead") and the dot "Active" is shown for everybody. No lead is stored. | `TeamManagerMemberPanel.jsx` lines 71-73, 92 |
| F3 | Reports give every declaration of a person to the team the person is in **today**. Moving a person moves all the KPI of past months to the new team. Adjustments keep their stored team, so the two disagree. | `packages/domain/src/reportingLegacyMath.js` lines 1055-1067 and 1220-1234 |
| F4 | Removing a member deletes the row. MST periods keep the name as plain text; the confirm dialog does not say how many MSTs the person holds. | `mstRosterSync.ts`; test stack: 18 of 119 MST rows name a person who is not a member; declarations name "Linh" (5) and "Hà Bé" (1), who are in no team |
| F5 | The page keeps a draft and saves the whole roster with "Lưu thay đổi". Two people saving: the later one silently wins. | no revision check in `teamsService.ts`, `postgresTeamsStore.ts` |
| F6 | The history says "Cập nhật 3 tổ đội" and nothing else. It is written by the browser. | `saveTeamRoster` in `src/lib/teamRoster.js` |
| F7 | Renaming a member breaks the link to stored declarations: they keep the old name, which no longer matches anybody. | declarations store `staff_name_snapshot`; reports match by name |
| F8 | The same name in two teams is accepted; the first one wins everywhere. | `mapMemberNamesToTeams` |
| F9 | Interface: 59 raw palette classes, `backdrop-blur`, tracked upper-case headings, English labels ("Active", "Staff", "Export Excel"), unstyled toolbar buttons, the detail of a member under the list, a tab "Doanh nghiệp" that copies "Gán MST" without a link to it, nothing in the URL. | `src/components/team-manager/*`; screenshots |

## 2. Decisions

Decided by Lan (2026-12-03):

| Id | Decision |
|---|---|
| L1 | A move asks "Chuyển từ ngày nào?". Declarations dated before that day stay with the old team; from that day they count for the new team. Reports of past months do not change. |
| L2 | A member who stops working is marked "Đã nghỉ từ ngày ...", not deleted. The person disappears from every list where staff are picked; history and past KPI stay. The dialog shows the MSTs the person still holds and leads to "Gán MST". The person can come back. |
| L3 | Each team may name one lead among its members. Display only (page "Tổ đội" and report view "Theo tổ đội"). Permissions stay with the account role. |
| L4 | The page shows, per team and per member: MSTs held today, declarations and points of the current month; the numbers lead to the report. |
| L5 | The page has a list "Cần xử lý": names on declarations that belong to nobody, MSTs of people who left, teams without a lead, members without an account. Each item has an action. |
| L6 | A member may have other spellings of the name ("tên gọi khác"). Imports and reports treat them as the same person. |
| L7 | (2026-12-03, after reading the spec) Next to the current month the page also shows declarations and points of the previous month. Reason: the data of a month is often complete only after the month ends, so early in a month the current numbers say little. |

Decided by the spec author (technical, or the direct reading of L1 to L6; change one only with a
reason written in `progress.md`):

| Id | Decision |
|---|---|
| T1 | One pure module answers "which person and which team for this name on this day": `packages/domain/src/teamTimeline.js`. Reports and the import use it. Nobody else compares dates of membership periods. |
| T2 | A person is identified by the member id, a team by the team id. Migration 020 fills empty ids. |
| T3 | Membership periods live in a new table. Periods of one member never overlap. At go-live every active member gets one period in the present team with no first day ("từ đầu"): the past is frozen as the teams of that day. |
| T4 | The day of a move, a leave or a return is today or earlier. A future day is refused (nothing in the system fires on a date). |
| T5 | A move from day D means "from D on, without end": periods that start on or after D are dropped, the period that contains D ends on D-1, a new period starts on D. Neighbouring periods of the same team are merged. Same idea as T2 of `kpi-date-effective-scoring`. |
| T6 | Team of a declaration in reports: when the name (or an alias) belongs to a person, active or not, the team of the period that contains the declaration date; a date outside every period takes the nearest earlier period, or the first period when there is none earlier; an unknown name keeps the stored team, as today. The name shown is the tên chính. |
| T7 | Adjustments keep their stored team, as today. An adjustment without a team takes the person's team on the last day of its month. The name shown is the tên chính. |
| T8 | The roster document (`GET /api/v4/teams`, shared key `team_roster_v1`) keeps `teams[].members[]` = the people of each team today, so every existing reader keeps working and people who left vanish from pickers. It gains optional fields: `revision`, `teams[].leadMemberId`, `members[].aliases`, `departed`, `formerTeams`, `memberships`. |
| T9 | The page writes with commands: `POST /api/v4/teams/commands`, one command per request, each saved at once. A pure function applies a command to the roster state; the store persists the result. |
| T10 | The old whole-roster write (`PUT /api/v4/teams`, shared key, legacy path) stays for scripts, tests and SQLite mode, with its code unchanged except: it no longer deletes people who left, and afterwards the server brings the membership periods in line "as of today" and writes one event. |
| T11 | Every write adds at least one row to `team_events`. `revision` is the id of the newest row (0 when none). A command carries `expectedRevision`; a mismatch is refused (409) and nothing is written. |
| T12 | A name or alias is unique among the names and aliases of active members (compared without diacritics, case and extra spaces). Adding a name that belongs to a person who left is refused with the hint "Cho đi làm lại". |
| T13 | Renaming a member keeps the old name as an alias, so stored declarations keep resolving (F7). |
| T14 | Renaming a team rewrites the stored team name on declarations (all rows), adjustments and accounts in the same transaction; MST periods follow through the existing roster sync. |
| T15 | A move may also rewrite the team stored on declarations dated on or after the day (the list and the filters read that column): only when the user keeps the checkbox ticked, after seeing the count; reviewed and deleted declarations are never changed; each changed declaration gets an event. Reports do not depend on it (T6). |
| T16 | A leave does not touch MST periods (they keep the name, as today) or accounts; the dialog and the attention list show them. |
| T17 | A team can be removed only when nobody is in it today; it is kept inactive for its past periods. A member can be deleted for good only when never used (one period, no MST, no declaration, no account); otherwise "Cho nghỉ". |
| T18 | Numbers of the current month and of the previous month come from the existing report API (one request per month), so they equal the report. No new computation on the server. The sums of a team for a month are the team totals of that month's report: a person who moved counts in the team of that time (L1), so a team sum may differ from the sum of the rows under it. |
| T19 | Permissions do not change: `teamsEdit` or `accountManage` to write; any signed-in user and guests (`KPI_V4_PUBLIC_VIEWER=true`) read. Account information is sent only to callers with `accountManage`. |
| T20 | PostgreSQL only. In SQLite mode commands answer 501 `not_supported` "Tính năng Tổ đội mới chỉ dùng được khi máy chủ chạy PostgreSQL.", the document has no periods and reports behave as today. |
| T21 | The page is one table grouped by team (about 16 people), not a master-detail layout. Detail, attention list and history open in a side panel. State lives in the URL. |

## 3. Requirements

"SHALL" is mandatory. Ids are used by `tasks.md`.

### R1 One rule for person and team of a day (T1, T6, L6)

1. `teamTimeline.js` SHALL export pure functions (no clock, no network, no storage) with the
   contracts and test tables of design section 3.
2. A name SHALL be matched by tên chính or alias, without diacritics, case or extra spaces. An
   active member wins over a person who left; among people who left the latest leave wins.
3. A roster document without `memberships` (SQLite mode, old cache) SHALL behave as today: each
   member is in the present team for every date.

### R2 The server keeps periods, aliases, lead and events (T2, T3, T11)

1. Migration 020 SHALL add the columns and tables of design section 2, fill empty ids and write
   the go-live period of every active member. Running it twice changes nothing.
2. The roster document SHALL carry the fields of T8, read in a way that still works when
   migration 020 is not applied (design 5.1).

### R3 Commands (T4, T5, T9, T11, T12, T13, T17)

1. `POST /api/v4/teams/commands` SHALL accept the commands of design 4.1 and apply the rules and
   error table of design 4.2 and 4.3, in one transaction, with the roster lock held.
2. A command with a stale `expectedRevision` SHALL answer 409 `roster_stale` and write nothing.
3. Every accepted command SHALL write the events of design 4.4 and run the existing MST roster
   sync in the same transaction.
4. A move, a leave or a return of a lead SHALL clear the lead of the team the person leaves.

### R4 Side effects on stored data (T14, T15)

1. Renaming a team SHALL rewrite the stored names of T14 and report the counts in the event.
2. `POST /api/v4/teams/move-preview` SHALL return how many declarations a move would rewrite and
   how many it leaves alone because they are reviewed. A move with `updateDeclarations` SHALL
   rewrite exactly those rows when `expectedDeclarations` equals the count, and answer 409
   `preview_stale` otherwise.

### R5 The old whole-roster write stays safe (T10)

1. After a whole-roster write in PostgreSQL mode the periods SHALL match the roster: a new member
   gets a period (no first day when the person never had one, else from today); a member whose
   team changed gets the old period ended yesterday and a new one from today; a lead who is no
   longer in the team is cleared; one event `roster_replaced` is written.
2. People who left SHALL survive a whole-roster write.

### R6 Reports and import use the rule (L1, L6, T6, T7)

1. `buildReportData` SHALL take person and team from `teamTimeline.js` for declarations (T6) and
   adjustments (T7). With a roster that has no periods and no aliases the report SHALL be
   byte-for-byte what it is today.
2. The import SHALL stamp the team of the assignee on the declaration date, and SHALL replace an
   alias typed in a file by the tên chính.
3. `mapMemberNamesToTeams` (both copies) SHALL also answer for aliases.

### R7 Overview for the page (L4, L5, T19)

1. `GET /api/v4/teams/overview` SHALL return the roster document, the MSTs held today per member,
   the attention list of design 5.3 and, for callers with `accountManage`, the account of each
   member.
2. `GET /api/v4/teams/history` SHALL return the events, newest first, 50 per page.

### R8 The page (L1 to L6, T21)

1. One table grouped by team, with the columns, the numbers line, the toolbar and the panels of
   design section 6. First member row within 220px of the content top at 1440x900.
2. Every action is a dialog that saves at once and says what will happen (copy in design 6.6).
   No "Lưu thay đổi" for the page.
3. The move dialog asks the day (default today), shows the preview count and the checkbox of T15.
4. The leave dialog asks the day, shows the MSTs still held with a link to "Gán MST" filtered by
   that person, and the account when the caller may see it.
5. "Cần xử lý" lists the items of L5; each has an action (design 6.4).
6. The lead is shown on the page and in the report view "Theo tổ đội".
7. A guest or a user without the permission sees the data and no write control; no request
   answers 401 or 403.
8. Search, "Hiện người đã nghỉ", the open panel and the open member are in the URL.
9. "Xuất Excel" stays, with the sheets of design 6.7.
10. The member panel SHALL show declarations and points of the previous month next to those
    of the current month (L7, T18). The numbers line and the table (Lan, 2026-12-20) show only
    the current month, with a compact up/down change against the previous month on Tờ khai and
    Điểm. Hovering a current-month number shows this month, last month, and the change. The
    month numbers come from today's date, so they move on by themselves every month.

### R9 Quality

1. No dependency is added; no migration before 020 is edited; files stay under 800 lines.
2. UI follows `.devin/skills/kpi-ui-craft/SKILL.md`: `--ds-*` tokens only, Lucide icons,
   Vietnamese copy, dates dd/mm/yyyy, numbers through `Intl` `vi-VN`.
3. Acceptance on the test stack (design section 8) leaves its data as it found it.

## 4. Out of scope

- A lead with permissions of its own (Lan chose display only).
- Future-dated moves and leaves (T4).
- Rewriting the staff name stored on old declarations when an alias is added (reports resolve it
  on read).
- Importing the roster from Excel.
- Suggesting who should take over the MSTs of a person who left.
- The permission check of the legacy path `PUT /api/storage/team_roster_v1` (bead `cng-c25` stays open).
- Making the edit rights of the declarations list read the account link instead of the display
  name (`useDataImporterEditAccess.js`).
- The built-in roster "Team 1/2/3" that other pages show while their cache is empty (F1, second half).
