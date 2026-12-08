# Requirements: nhóm Quản lý và sửa ngày trên trang Tổ đội

Follow-up of `.kiro/specs/team-roster-upgrade` (epic `cng-2kqj`, closed). Two independent parts:
part A lets an administrator correct a wrong day of a move, a leave or a return; part B adds a
management group ("Ban quản lý") whose members are tracked like staff but score no points.
Epic bead: see `progress.md`.

Words are the shared language of `.devin/skills/kpi-delivery-workflow/SKILL.md` section 1 and of
`.kiro/specs/team-roster-upgrade/requirements.md` (tổ, nhân viên, giai đoạn ở tổ, chuyển tổ, cho
nghỉ, cho đi làm lại, lịch sử tổ đội), plus:

| Term | Meaning |
|---|---|
| nhóm quản lý (management group) | a row of `teams` with `kind = 'management'`; at most one active |
| quản lý (manager) | a member whose period on a given day is in the management group |
| chỉ đếm số tờ (count only) | a declaration of a manager on that day: counted in "Tờ khai", 0 points |
| sửa ngày (date correction) | moving the first day of a period, or the day of a leave, to the right day; history keeps one line |
| quản trị viên (administrator) | an account whose role is `admin` (`isAdminRole` of `packages/domain/src/accountRoles.js`) |

## 1. What the review found (2026-12-08, code and Lan)

| Id | Finding | Evidence |
|---|---|---|
| F1 | No place for the manager of the three teams. Every staff picker (MST assignment, owner of an ECUS machine, account link) lists only roster members, so the manager cannot hold a new customer or own a machine. Declarations of the manager land in "Chưa gán tổ đội" and in the attention list as "tên không thuộc ai". | `src/components/shared/StaffCombobox.tsx`, `staffComboboxOptions.js`; `reportingLegacyMath.js` `ensureTeam` label "Chưa gán tổ đội"; `teamsOverview.ts` `unknownStaff` |
| F2 | Putting the manager in an ordinary team ("Ban quản lý") makes reports treat it as a fourth team: ranking, share donut, "tổ chưa có trưởng tổ". | `ReportTeamsView.jsx` (rank/donut), `overview/TeamKpiPanel.jsx`, `teamsOverview.ts` `teamsWithoutLead` |
| F3 | The account role `manager` exists but only grants permissions; it says nothing about who works. | `packages/domain/src/accountRoles.js` `MANAGER_ROLE` |
| F4 | A wrong day of a move cannot be corrected. "Sửa thông tin" edits name, aliases and notes only. The move dialog hides the team the person is in, so a move cannot be repeated with the right day; a later day is refused anyway (`same_team`). The only way round is two moves (back, then again), which leaves two wrong lines in the history. Same for the day of a leave or of a return. | `dialogs/MemberDialog.jsx`, `dialogs/MoveMemberDialog.jsx` (`targets` excludes the current team), `teamRosterPlan.ts` `moveMember` rule and table rows 18-21 of the parent design |

## 2. Decisions

Decided by Lan (2026-12-08):

| Id | Decision |
|---|---|
| L1 | The manager goes into a separate management group on the page "Tổ đội", with the title "Quản lý". Managers can hold MSTs, own ECUS machines and be linked to accounts like staff, but the group is NOT in rankings or charts that compare teams. |
| L2 | Declarations of a manager count as "Tờ khai" only: no KPI points. |
| L3 | The ECUS machine of the manager is assigned to the manager: when the manager transmits a declaration of a staff member ("làm hộ"), it shows as "Lệch". |
| L4 | Points of a declaration the manager did on behalf of a staff member stay with the staff member by default: the dialog "Xử lý lệch" proposes "Giữ người được gán" and warns that "Tính cho người làm thực tế" removes the points. Lan may still choose it. |
| L5 | Only an administrator corrects days, and for all three kinds: move, leave, return. |

Decided by the spec author (technical, or the direct reading of L1 to L5; change one only with a
reason written in `progress.md`):

| Id | Decision |
|---|---|
| T1 | A management group is a team with `kind = 'management'` (migration 024, column on `teams`). Everything that works for a team works for it: periods, moves (promotion = a move into the group from a day), leave, return, MST sync, pickers. At most one active management group. |
| T2 | "Count only" is decided per declaration by the day: the person's period that contains the declaration date (the rule T6 of the parent spec) is in a management group. A staff member promoted on 01/12 keeps the points of November. One pure function answers it: `resolveTeamMember(...).countOnly` in `packages/domain/src/teamTimeline.js`. |
| T3 | Reports: a count-only declaration has `kpi = 0` and still counts in `decls`, items and licences. The company total of "Tờ khai" includes it (it is real work and must match the declaration list); the company total of points is unchanged by it. The management group appears in the team list with `countOnly: true`; a staff entry whose declarations in the period are all count-only has `countOnly: true`. |
| T4 | Every ranking or chart that compares teams or staff skips entries with `countOnly: true`. Tables keep them and show "—" in the points columns. |
| T5 | Adjustments (điểm cộng trừ) are not changed: an adjustment written for a manager still counts, as today. Out of scope (section 4). |
| T6 | "Chia theo người truyền" never moves a declaration to a manager: such a declaration is left as it is (it shows "Lệch", L3/L4) and counted as `skippedManager` in the preview. The split suggestion of an MST counts only non-managers. |
| T7 | The dialog "Xử lý lệch" works on the selected rows it already receives: when every selected row that would change has a manager as the actual person on its date, the default choice is "Giữ người được gán"; when at least one has, a warning line is shown while "Tính cho người làm thực tế" is chosen. The server rules do not change. |
| T8 | The declarations list and its Excel export show 0 points for a count-only row; the tab "Điểm KPI" of the detail panel says why. |
| T9 | The management group is shown first on the page "Tổ đội" and in the roster document (`teams[0]`); it is not part of "Lên/Xuống" ordering (`reorderTeams` takes only the ids of ordinary teams). It has no lead: "Chọn trưởng tổ" is hidden and the attention item "tổ chưa có trưởng tổ" skips it. |
| T10 | Date correction is two new commands on the existing endpoint, `changePeriodStart` and `changeLeaveDate`, refused with 403 for a caller who is not an administrator. One new event type `period_date_changed`. No new table. |
| T11 | A correction only moves one boundary: the neighbouring period changes with it (a move), or the gap changes (a return, a leave). It never drops or merges periods. The new day is today or earlier (parent T4) and must keep both periods non-empty. |
| T12 | A corrected move or return may rewrite the team stored on declarations dated between the old and the new day, with the same preview, checkbox, `expected` count and `preview_stale` rule as a move (parent T15). Reviewed and deleted declarations are never changed. A corrected leave or a corrected first day of a first period never rewrites declarations: the team of those dates does not change (parent T6, nearest earlier period). |
| T13 | Reports of past months change after a correction: that is the purpose. The history line says so implicitly by showing the old and the new day. |
| T14 | `GET /api/v4/teams/overview` gains `canEditDates` (caller is an administrator) so the page shows the buttons only to them. |
| T15 | PostgreSQL only, like the parent (SQLite mode answers 501 `not_supported`). No dependency added. |

## 3. Requirements

"SHALL" is mandatory. Ids are used by `tasks.md`.

### R1 Date correction rules (L5, T10, T11, T12)

1. `applyTeamCommand` SHALL accept `changePeriodStart` and `changeLeaveDate` with the rules,
   errors and test table of design section 2.
2. Each accepted correction SHALL write exactly one event `period_date_changed` (design 2.4).

### R2 Date correction on the server (T10, T12, T14)

1. `POST /api/v4/teams/commands` with a correction SHALL answer 403 `admin_required` for a caller
   who is not an administrator, and write nothing.
2. `POST /api/v4/teams/date-change-preview` SHALL return how many declarations a correction would
   rewrite and how many it leaves alone because they are reviewed; administrators only.
3. A correction with `updateDeclarations` SHALL rewrite exactly the rows of the preview when
   `expectedDeclarations` equals the count, else answer 409 `preview_stale` and write nothing.
4. The overview SHALL carry `canEditDates`.

### R3 Date correction on the page (L5)

1. The member panel SHALL show "Sửa ngày" next to each correctable day, only when `canEditDates`.
2. The dialog SHALL show the old day, ask the right day, show the preview of declarations for a
   move or a return, and save at once (copy of design 5.3).
3. The history SHALL render `period_date_changed` with the sentences of design 5.4.

### R4 Management group data (L1, T1, T9)

1. Migration 024 SHALL add `teams.kind` (`'team'` or `'management'`, default `'team'`). Running it
   twice changes nothing.
2. `createTeam` SHALL accept `kind`; a second active management group is refused
   (`management_exists`); `setTeamLead` on it is refused (`lead_not_allowed`); `reorderTeams`
   takes only ordinary teams; the roster document lists the management group first with
   `kind: 'management'` (also in `formerTeams`).
3. The whole-roster write (`PUT /api/v4/teams`) SHALL keep `kind` of existing teams.
4. Every reader of the roster document that keeps `leadMemberId` SHALL also keep `kind`
   (design 3.2).

### R5 Count only in rules and reports (L2, T2, T3, T4)

1. `resolveTeamMember` SHALL return `countOnly` with the test table of design 3.3.
2. `buildReportData` SHALL give count-only declarations `kpi = 0`, keep them in counts, and flag
   entries as T3 says. With a roster that has no management group the report SHALL be
   byte-for-byte what it is today.
3. The views listed in design 4.2 SHALL skip `countOnly` entries in rankings and charts and show
   "—" for their points.
4. The declarations list, its export and the tab "Điểm KPI" SHALL follow T8.

### R6 Operators (L3, L4, T6, T7)

1. `classifySplit` SHALL skip declarations whose actual person is a manager on that date and count
   them in `skippedManager`; the split suggestion SHALL ignore managers.
2. The dialog "Xử lý lệch" SHALL follow T7 with the copy of design 4.4.

### R7 Management group on the page (L1, T9)

1. "Thêm tổ" SHALL offer the kind "Nhóm quản lý" while no management group exists.
2. The table SHALL show the management group first, with the badge "Quản lý" on its rows, "—" in
   its points columns and no "Chọn trưởng tổ", "Lên", "Xuống".
3. The numbers line SHALL count teams and staff without the management group and add the number
   of managers.
4. The move dialog SHALL offer the management group as a target.

### R8 Quality

1. No dependency is added; no migration before 024 is edited; files stay under 800 lines.
2. UI follows `.devin/skills/kpi-ui-craft/SKILL.md`.
3. Acceptance on the test stack (design section 6) leaves its data as it found it.

## 4. Out of scope

- Adjustments of a manager (T5).
- Permissions of a manager account: they stay with the account role (`manager`, `admin`, ...).
- A manager who belongs to a team and to the management group at the same time (one period per day).
- Correcting the day of a period that has no first day ("từ đầu").
- Future-dated corrections (parent T4).
- The AI assistant insights (`src/components/ai-assistant/`) that rank staff.
