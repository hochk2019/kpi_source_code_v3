# Requirements: KPI adjustments page upgrade ("Điểm cộng trừ")

> Written 2026-12-04 from Lan's decisions L1 to L7 (taken the same day). Epic bead: `cng-ojm6`.
> This spec is task 3.6 of `.kiro/specs/ui-refresh-2026`; tick 3.6 there when task D3 is done.
> Target of layout, wording and flows: `mockup.html` in this folder (approved by Lan). Open it in
> a browser and click through it before any UI task.

## 1. What the review found (2026-12-04, test stack `kpi_cutover`, and code)

Screenshots of the old page: `.tmp/test-runs/adj-before-form.png`, `adj-before-list.png`.

1. The tab "Danh sách" opens empty: it filters by the current month, the 12 slips of the test
   stack are in the month before, and nothing on screen says why.
2. Two filter rows sit on top of each other. In the upper one (`KPIAdjustments.tsx`, `FilterBar`)
   all three controls are broken: the search box is bound to the declaration search of the form,
   "Tháng" offers "Tháng 1, 2, 3" with values `01..03` while the filter expects `YYYY-MM`, and
   "Trạng thái: Tất cả" sends `''` where the filter expects `'all'`, which empties the list.
3. The tab "Tổng quan" is the entry form. Its four numbers count all months together.
4. One thing has four names on screen: "Điểm cộng trừ", "Điểm KPI +/-", "điểm KPI bổ sung",
   "mục điểm".
5. A slip is tied to a person by a typed name and the team is picked by hand. Nothing checks the
   name against the roster of page "Tổ đội", so a person who moved team can be booked on the
   wrong team.
6. `POST`/`PATCH /api/v4/kpi-adjustments` trust the `unitPoints` the client sends
   (`buildStoredRecord` in `kpiAdjustmentsService.ts`): an account that may only propose can
   post any unit value. Only `totalPoints` is guarded by `adjustOverridePoints`.
7. `GET /api/v4/kpi-adjustments` answers without a session even when `KPI_V4_PUBLIC_VIEWER` is
   off (`KpiAdjustmentsController.list` never reads the actor).
8. Opening the page downloads every declaration (`decl_rows_v1`, 769 KB on the test stack), all
   MST rows, the roster and the whole adjustment list through shared-sync, only to suggest
   declaration numbers in the form. It then shows a fake 100 ms skeleton (`setTimeout`).
   Measured on the dev build: 16 API requests, 1 730 KB, network idle after 2.2 s.
9. The wrapper `KPIAdjustmentsWorkflowPanel.jsx` still carries the old "Lumina Ivory" banner
   (raw palette classes, `backdrop-blur`, two buttons that only navigate).

## 2. Decisions

### 2.1 Decided by Lan (do not reopen)

| # | Decision |
|---|---|
| L1 | The page keeps the name "Điểm cộng trừ". One row is a "phiếu điểm" (short: "phiếu"). No other name appears in text a user sees ("Điểm KPI +/-", "điểm KPI bổ sung", "mục điểm", "điều chỉnh" are gone). |
| L2 | Two kinds of writer. **Người duyệt** = account with permission `adjustApprove` (roles Trưởng nhóm, Quản lý, Quản trị viên): a slip they enter takes effect at once (status "Đã duyệt"), for any person of any team, themselves included. **Người đề xuất** = account with `adjustSubmit` but not `adjustApprove` (role Nhân viên): may only propose slips for themselves; a proposal waits for approval. |
| L3 | "Duyệt tự động" stays. While it is on, a proposal is approved at the moment it is created. Only a người duyệt can switch it. While it is on, every logged-in user sees one line that says so. Switching it never changes slips that already exist. |
| L4 | All five groups of slip types are in daily use and all must stay: Huỷ tờ khai, Sửa tờ khai, Hỗ trợ, Hoàn thuế, Thái độ. |
| L5 | New features: grade a whole team in one grid ("Chấm điểm cả tổ"), bell notifications for slips that wait and slips that were rejected, import of many slips from Excel. Not wanted now: locking a closed month. |
| L6 | `mockup.html` (approved 2026-12-04) is the target for layout, wording and flows. |
| L7 | The page must open fast. The slowness of "Tờ khai" and "Báo cáo KPI" is handled outside this spec (beads `cng-1wzd`, `cng-vz4r`). |

### 2.2 Technical decisions (taken for Lan; do not reopen)

| # | Decision |
|---|---|
| T1 | The page reads and writes only through `/api/v4/kpi-adjustments`. It never reads `decl_rows_v1`, `mst_rows_v2` or `team_roster_v1` from shared-sync. One request, `GET /page?month=`, returns everything the first paint needs. |
| T2 | After every successful write the page calls `refreshSharedKeys([KPI_ADJUSTMENTS_KEY])` and does not wait for it: "Báo cáo KPI" recomputes from that cache (`ReportViewer.tsx` subscribes to the key). |
| T3 | The server alone decides status, canonical staff name, team, unit points and total. The client sends intent only (type, option, quantity or grade, declarations, note, month, person). `status`, `teamName`, `unitPoints` in a request body are ignored. `totalPoints` is honoured only for accounts with `adjustOverridePoints`, as today. |
| T4 | Staff and team come from the roster of page "Tổ đội": `buildTeamTimeline(roster)` and `resolveTeamMember(timeline, name, lastDayOfMonth(month))` from `packages/domain/src/teamTimeline.js`. This is the rule the report already uses for a slip without a team, so page and report always agree. A name that the roster does not know is refused. |
| T5 | The points formula lives in one pure module, `packages/domain/src/slipPoints.js`, used by the server (authority) and by the form (preview). |
| T6 | No migration. A slip keeps the canonical name as its link to the person (the roster command that renames a person already rewrites it). Columns `staff_member_id` and `team_id` stay `NULL`. |
| T7 | "One grade slip per person, month and criterion" is enforced in the service, not by a database index (old data may already break it). "Live" means not deleted and status not `rejected`. |
| T8 | "Same declaration, same type" is a warning in the form and an error for that row in the Excel import. It never blocks a single slip. |
| T9 | Notifications are computed from the slips (`GET /inbox`), not stored as events: nothing to migrate, nothing to mark as read. A slip leaves the inbox when it is approved, rejected, edited or deleted. |
| T10 | Excel is parsed in the browser with the existing `loadXlsx()` (`src/lib/loadXlsx.js`). The server validates the rows; preview and commit run the same validator. At most 500 rows a file. |
| T11 | URL state follows `src/components/team-roster/model/urlState.js` (replaceState, defaults not written). The shell's per-tab memory (`planTabShellWrite`) then keeps it when the user leaves and returns. |
| T12 | Old page files and their tests are deleted in task C9. `src/lib/kpiAdjustments.js` and `src/lib/kpiAdjustments/*` stay: the report uses that store. |
| T13 | `GET /api/v4/kpi-adjustments` and the new read routes need a session or the public-viewer switch (finding 7). |
| T14 | A declaration number that is not in the system can still be put on a slip ("Dùng số này"), with a visible note. Reason: a cancelled declaration may have been removed from the list. |
| T15 | The server accepts a rejection only with a reason. |
| T16 | The cheaper model runs tasks A1 to D1. Tasks D2 (browser acceptance) and D3 (final gate and review) are run by a stronger model on Lan's request. |

## 3. Requirements

Each requirement is checked by the task named in `tasks.md`. "Người duyệt", "người đề xuất" as
in L2. "Khách" = not logged in, public viewer on.

### R1 One screen by month

1.1 The page shows one month at a time: a month stepper, a line of numbers, one toolbar row, the
    table, the footer. No tabs. First table row within 220 px of the content top at 1440x900.
1.2 It opens on the current month (Vietnam time, from the server's `today`), or on the month in
    the URL.
1.3 Numbers of the month: slips, slips waiting ("Chờ duyệt", a button that filters), approved
    plus points, approved minus points, net. Only approved slips count in the three sums.
1.4 A month without slips says so and offers "Thêm phiếu" (writers only) and a button that jumps
    to the nearest earlier month that has slips, with its count.
1.5 Filters: search (person, type, declaration number, company, note; accent-insensitive),
    status, team, group of types, person (a chip with an X, set by clicking a name), "Chỉ phiếu
    của tôi" (người đề xuất only, on by default). Filters that hide every slip of a non-empty
    month show "Xoá bộ lọc".
1.6 Month, filters and the open slip are in the URL. A copied link reopens the same view.
1.7 Khách sees the same data, the read-only line, no write control, no bell item, and causes no
    401 or 403.

### R2 Who may do what (L2, L3)

2.1 A slip entered by a người duyệt is approved at once and counts in KPI immediately.
2.2 A người đề xuất can only create a slip for the person their account is linked to. An account
    without a linked person gets a clear message instead of a form that fails on save.
2.3 A proposal is "Chờ duyệt" until a người duyệt approves or rejects it; with "Duyệt tự động"
    on it is approved at creation and its history says "Duyệt tự động".
2.4 Rejection needs a reason; the creator sees it on the slip and in the bell.
2.5 The creator may edit and resend, or delete, their own slip while it is "Chờ duyệt" or
    "Từ chối"; never once it is "Đã duyệt". A người duyệt may edit or delete any slip.
2.6 Approve and reject work on one slip and on many selected slips. Nobody approves or rejects a
    slip they created themselves (unchanged rule; with L2 it only still matters for an account
    that was promoted after creating the slip).
2.7 Two people editing the same slip: the second save is refused with the existing
    version-conflict message, nothing is overwritten (unchanged).
2.8 Every refusal of the server is a Vietnamese sentence that says what to do next.

### R3 The slip form

3.1 Step 1 is the group (five buttons), then the type inside the group, with the points of each
    type shown next to it.
3.2 Typing a declaration number, MST or company name searches the server; picking a result
    fills the person (người duyệt only), the scoring month and the company; quantity becomes the
    number of declarations picked. Several declarations can be picked.
3.3 The team is never typed. The form shows the team the roster gives for the scoring month.
3.4 Types of groups "Huỷ tờ khai" and "Sửa tờ khai" need at least one declaration. A slip that
    takes points away, and "Hỗ trợ khác", need a note.
3.5 Before saving, the form shows the points of this slip and how the person's approved
    plus-minus total of that month changes ("+1,5 thành +3,0").
3.6 A declaration that already has a live slip of the same type shows a warning with the person
    and status of that slip; saving stays possible.
3.7 The extra field of "Hoàn thuế theo yêu cầu khách hàng" ("Số tờ khai bổ sung") and the three
    licence choices (ZB02, ZB03, giấy phép khác) stay available. Accounts with
    `adjustOverridePoints` can still enter a total that differs from the formula.

### R4 Grade a whole team (L5)

4.1 A người duyệt opens a grid: one row per person of a team in that month, one column for each
    of the three attitude criteria, each cell a choice from "Rất tốt (+10)" to "Kém (−10)" or
    "Chưa chấm".
4.2 Cells that were graded before show their grade. Changing one edits the old slip; clearing
    one deletes it; a new one creates a slip. No duplicate slip can result.
4.3 The save button says how many cells changed; nothing is written until it is pressed.

### R5 Import from Excel (L5)

5.1 A template file can be downloaded. Each row is one slip.
5.2 After a file is chosen, a preview lists every row with "Hợp lệ" or the reason it fails.
    Names are matched through the roster, alternative names included.
5.3 "Nhập n dòng hợp lệ" creates exactly the valid rows under the rules of R2; failing rows are
    skipped and reported. Nothing is written before that click.

### R6 Notifications (L5)

6.1 The bell of a người duyệt lists slips that wait for approval; the bell of a creator lists
    their rejected slips with the reason. Each item opens the slip on this page.
6.2 The count on the bell includes these items. Khách has none.

### R7 Links with the rest of the system

7.1 A declaration number on a slip opens "Tờ khai" filtered to that declaration.
7.2 "Xem trong Báo cáo KPI" opens the report view "Điểm cộng trừ" (on the period the report is
    set to). The report's link "Mở trang Điểm cộng trừ" opens this page on the report's month when
    the report shows a single month.
7.3 The member panel of page "Tổ đội" links to this page filtered to that person.
7.4 A change made here shows in "Báo cáo KPI" without a reload of the app (T2).

### R8 Settings

8.1 "Mức điểm từng loại phiếu" (menu "Công cụ") lists the points of every type for everyone
    logged in; a người duyệt can change them there. A change applies to slips created
    afterwards only.
8.2 "Bật/Tắt duyệt tự động" is in the same menu for a người duyệt, behind a confirm dialog that
    states the consequence (L3).

### R9 Speed (L7)

9.1 Opening the page makes one request to `/api/v4/kpi-adjustments/page` and no request to
    `/api/v4/shared-sync/storage/decl_rows_v1`, `mst_rows_v2` or `team_roster_v1`.
9.2 On the test stack, production build, warm server: the first table row is visible within
    1 000 ms of the click on the navigation item (median of 5 runs); the page response is under
    150 KB for a month of up to 300 slips.
9.3 No artificial delay, no layout jump between skeleton and table. Changing month keeps the
    old rows on screen until the new ones arrive.

### R10 Quality

10.1 UI follows `.devin/skills/kpi-ui-craft/SKILL.md`: `--ds-*` tokens only, existing primitives,
     Lucide icons, no emoji, Vietnamese copy from `design.md` section 6, dates dd/mm/yyyy, toasts
     with `{ prefix: false }`.
10.2 Works at 1440, 1024, 768 and 390 px, light and dark; the page never scrolls sideways.
10.3 Every new rule has a unit test; every new route has a route test; the API acceptance script
     (tasks B1 and D1) passes twice in a row and leaves row counts unchanged.
10.4 Reports of months that have no new slip produce exactly the numbers they produce today.

## 4. Out of scope

- Locking a closed month (L5). Evidence attachments. Suggesting slips automatically from ECUS
  (C/O monitoring, cancelled declarations). Per-team limits for Trưởng nhóm.
- The redesign of `NotificationCenter.tsx` itself (task 3.8 of ui-refresh-2026); this spec only
  adds one section to it.
- The speed of "Tờ khai" (`cng-1wzd`) and "Báo cáo KPI" (`cng-vz4r`).
- Setting the period of "Báo cáo KPI" from a link: the report keeps its period in the user's
  preferences, not in the URL.
- Any change to how the report computes KPI from approved slips.
