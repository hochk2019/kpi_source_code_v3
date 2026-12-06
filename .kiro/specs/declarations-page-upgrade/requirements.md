# Requirements: declarations page upgrade ("Tờ khai"), run 1 of 2

The page "Tờ khai" becomes a fast list that the server filters and pages, with a detail panel, bulk
actions, an automatic ECUS synchronisation that runs inside the API server, and a mechanism that
finds declarations arriving late in ECUS. Epic bead: `cng-s4ca`.

Run 2 is the spec `.kiro/specs/ecus-operator-attribution/` (who really made a declaration, shared
machines, MSTs worked by several people). It starts after this run is accepted.

Words used here are the shared language of `.devin/skills/kpi-delivery-workflow/SKILL.md`
section 1, plus:

| Term | Meaning |
|---|---|
| danh sách (list) | the tab "Danh sách tờ khai" of the page, `importTab=list` |
| trang dữ liệu (page request) | one call of `GET /api/v4/declarations/page`: one page of rows plus the numbers of the period |
| kỳ (period) | the date range the list shows: one month, a custom range, or every date |
| khung chi tiết (detail panel) | the panel that opens on the right when a row is clicked |
| lượt đồng bộ (sync run) | one automatic or "Đồng bộ ngay" execution: window, inventory, backfill, late marking |
| cửa sổ (window) | the last N days by registration date that a run fetches again to catch changes |
| kiểm kê (inventory) | the light list of declaration numbers ECUS holds for the last months, compared with the KPI database |
| bổ sung (backfill) | fetching the dates of the declarations the inventory found missing |
| về muộn (late arrival) | a declaration first stored after the month of its registration date was closed |
| cập nhật giả (false update) | a synchronisation that reports a declaration as updated although ECUS did not change |

## 1. What was measured (2026-12-06; details in `progress.md`)

| Id | Fact |
|---|---|
| S1 | The list downloads every declaration (`decl_rows_v1`) and filters in the browser. Click to first data row: 1.1 s at 375 declarations, 2.6 s and 16.5 MiB at 7,895, 7.8 s, 65.7 MiB and 468 MB of browser memory at 32,000. Real volume: about 2,700 declarations a month. |
| S2 | `GET /imports/search`, `/imports/alerts` and `/reporting/view` read the whole table on every call. |
| S3 | Rows are 116 px high with three open selects and a number input each; 10 rows a page; first row at 345 px; the table is wider than a 1440 px window. |
| S4 | Real ECUS, read only: preview of 1, 7, 31, 90 days takes 8.0 to 9.4 s (124 to 8,103 rows); commit of 90 days 21 s; two commits at once produce no duplicate. |
| S5 | v4 has no schedule runner: "Bật đồng bộ định kỳ" is stored and never executed (bead `cng-s4ca.1`). v3 has one. |
| S6 | A repeated synchronisation reports 26 to 31% of the rows as updated and writes about 1,900 events per 8,103 rows (bead `cng-s4ca.2`). Causes: licence fields treated as blank when every code is excluded; text field `co` not stored by PostgreSQL; two versions of one declaration (suffix 0 and 1) in one batch overwrite each other. |
| S7 | A commit whose `to` is before `from` answers "completed, 0 rows". |
| S8 | `DTOKHAIMD._DToKhaiMDID` is an identity: a declaration imported from XML gets a new id on the day of the import, whatever its registration date. Of the last 3,000 XML imports only 24 arrived within one day; 2,107 arrived in a later month than their registration month; 908 arrived more than 31 days late. |
| S9 | The stored schedule fetches one day (`rangeDays` 1). With S8, almost every XML import (17% of all declarations) is never fetched unless someone synchronises a wide range by hand. |
| S10 | The inventory of 13 months (number, registration date, MST of 36,463 declarations) takes 0.12 to 0.16 s on ECUS. |
| S11 | The bell has no server-side notification source that anything publishes to; the point-slip inbox (`GET /api/v4/kpi-adjustments/inbox`, polled by `usePointSlipInbox`) is the working pattern. |
| S12 | The form "Thêm phiếu điểm" already opens prefilled from the URL `?tab=adjustments&new=1&ref=<số tờ khai>`. |

## 2. Decisions

Decided by Lan (2026-12-06):

| Id | Decision |
|---|---|
| L1 | The table is read only. A declaration is edited in the detail panel; several declarations are edited with bulk actions. No select or input inside table rows. |
| L2 | Default schedule: every 30 minutes during working hours, plus one run at night that fetches the last 7 days again. Adjustable in "Cấu hình nguồn". |
| L3 | Two runs. Run 1 (this spec): speed, new list, automatic synchronisation, late arrivals. Run 2: actual operator. A stronger model accepts each run. |
| L4 | Extra features of run 1: "Thêm phiếu điểm" from a declaration and the slips linked to it; a short explanation of the KPI points of a declaration; Excel export of exactly the filtered list; a bell notification for administrators when the synchronisation fails twice in a row. The suggestion of a person from the transmit machine belongs to run 2. |
| L5 | Declarations that reach ECUS late (XML taken from another machine weeks or months later) are found and added by the system itself, with as little manual work as possible. |
| L6 | An MST worked by several people is split automatically from the ECUS history: run 2. |

Defaults chosen by the spec author where Lan did not decide (change them only when Lan says so):

| Id | Default |
|---|---|
| D1 | A late declaration is counted in the month of its registration date, as today. The system marks it "Về muộn", tells the administrators, and shows which months changed. It does not move it to another month. |
| D2 | A month is closed 3 days after its last day (`lateGraceDays`, adjustable 0 to 15). |
| D3 | Working hours for the schedule: Monday to Saturday, 07:00 to 19:00; night run 03:00. |
| D4 | Removed from the list: card view, frozen columns, column widths, hide and show columns, the banner of updated rows, the dialog of hard-deleted rows. Kept in another form: see R13. |

Technical decisions (change them only with a reason written in `progress.md`):

| Id | Decision |
|---|---|
| T1 | New list code lives in `src/components/declarations/`. The tabs, the wizard, the history and the settings of `src/components/importWorkspace/` stay. The list parts of `src/components/dataImporter/` are deleted in task C9. |
| T2 | PostgreSQL filters, sorts and pages with SQL. In any other persistence mode the same endpoint answers from a pure in-memory twin, so development without PostgreSQL keeps working. The twin is also the oracle of the acceptance script. |
| T3 | A row of the page request has exactly the shape `GET /imports/search` returns today, plus a few fields. `computeKPI`, the patch route and the reconcile routes keep working unchanged. |
| T4 | KPI points are computed in the browser for the rows on screen with the existing `computeKPI` and `rulesForRow`. The explanation is a new pure function beside it; nothing in the report computation changes. |
| T5 | The schedule runner is a one-minute ticker inside `server-v4` driven by pure planning functions. It does not use `node-cron`. Its state is one document in `config_documents`. A PostgreSQL advisory lock allows one run at a time across API processes. Without PostgreSQL the runner is off and the status says so. |
| T6 | The inventory is one fixed SELECT with `WITH (NOLOCK)`. Backfill reuses the existing date-range fetch (the configurable query): no second detail query. |
| T7 | A late arrival is stored as `declarations.late_arrival_at` (migration 021). |
| T8 | The bell reads a new inbox endpoint polled like the point-slip inbox. |
| T9 | Excel export runs in the browser with the `xlsx` package already installed, by paging the page request; at most 20,000 rows. |
| T10 | No dependency is added. No migration before 021 is edited. No file of this spec is longer than 400 lines. |
| T11 | `decl_rows_v1` and `GET /imports/search` are not removed: other pages still read them. The list stops calling them. |
| T12 | Times of the schedule and the meaning of "month" use the fixed zone `Asia/Ho_Chi_Minh`. |
| T13 | The page request carries `operator: null` on every row; run 2 fills it. |
| T14 | No task connects to the real ECUS database. Fetched rows are simulated with `rawRows` and a fake runner. The repeat test on real ECUS belongs to the acceptance tasks D2 and D3. |

## 3. Requirements

"SHALL" is mandatory. Ids are used by `tasks.md`.

### R1 Speed

1. Opening the list SHALL issue one page request and SHALL NOT request `decl_rows_v1`.
2. With 100,000 declarations in the database, the time from the click on "Tờ khai" to the first
   data row SHALL have a median of at most 1,000 ms over 5 runs (production build, 1440x900), and
   the response of the page request SHALL be under 150 KiB for 50 rows.
3. While a page loads, the table SHALL show skeleton rows of the final row height; it SHALL NOT
   show an empty-state sentence before the answer arrived.

### R2 Table

1. Columns: checkbox, "Ngày", "Số tờ khai", "Công ty" (MST below), "Loại hình", "Mục hàng",
   "Giấy phép", "C/O", "Nhân viên" (team below), "Đại lý", "Điểm", "Trạng thái".
2. Rows are 40 px high (two-line cells 48 px), 50 rows a page by default (25, 50, 100, 200).
3. The first data row SHALL start within 220 px of the top of the content area at 1440x900.
4. The page SHALL never scroll sideways at 1440, 1024, 768 and 390 px; columns are hidden by
   priority (design 7.3).
5. Status badges: "Đã rà soát", "Về muộn", "Cần đối chiếu", "Trùng số", "Đã xoá".

### R3 Finding rows

1. Period: one month with previous and next buttons (default: the current month), a custom range
   of at most 366 days, or every date.
2. One search box for declaration number, MST, company name and staff name, debounced 300 ms. A
   search of 6 digits or more searches every date and says so.
3. Filters: staff, team, customs type, import or export, and the flags of the numbers strip.
4. Sorting by date (default newest first), declaration number, company, staff, items.
5. Period, search, filters, sort, page, page size and the open declaration live in the URL; a
   reload or a shared link reopens the same view. The links `?tab=import&noStaff=1`,
   `&needsReconcile=1` and `&q=<text>` used by other pages SHALL keep working.
6. "Bộ lọc đã lưu": save the current view under a name, apply it, delete it (per account).

### R4 Numbers strip

1. One strip with dividers (not cards) for the period: total, "Chưa gán nhân viên", "Chưa gán
   tổ", "Cần đối chiếu", "Về muộn", "Chưa rà soát".
2. Every number except the total is a toggle button that filters the table; its accessible name
   says so; a number of 0 is not a button.

### R5 Detail panel

1. A click on a row opens the panel without leaving the list; Escape closes it; the row stays
   highlighted; the key is in the URL.
2. Tab "Thông tin": every field of the declaration, the licence codes with the excluded ones
   marked, the reconcile state, the late-arrival note with the date it was added.
3. Editing (people allowed to edit, declaration not locked by review unless administrator):
   staff, team, agency, number of licences. "Lưu thay đổi" saves at once; the success sentence
   appears only after the server answered; an error keeps the form.
4. Tab "Điểm KPI": the points of the declaration with one line per part (base of the customs type
   group, items, licences, C/O) and the rule set used; the slips of "Điểm cộng trừ" that reference
   the declaration; the button "Thêm phiếu điểm" that opens the slip form prefilled (S12).
5. Tab "Lịch sử": the events of the declaration, newest first (signed-in users).
6. Row actions in the panel: mark reviewed or unreviewed, reconcile licences, delete, restore.

### R6 Bulk actions

1. Selecting rows shows a bar with the count and: "Gán nhân viên", "Gán đại lý", "Đánh dấu đã rà
   soát", "Bỏ rà soát", "Đối chiếu giấy phép", "Xoá", "Bỏ chọn".
2. "Chọn tất cả N tờ khớp bộ lọc" selects up to 500 declarations across pages; above 500 the bar
   says to narrow the filter.
3. "Gán nhân viên" sets the staff and, for each declaration, the team of that person on the
   registration date. Reviewed declarations are left alone unless the user is an administrator.
   The result sentence gives the numbers changed, unchanged and left alone.
4. Destructive actions ask once and say the number.

### R7 Permissions

1. Guests and read-only users see the list, the numbers, the panel (without history) and the
   freshness line; they see no checkbox, no edit form, no bulk bar, no "Đồng bộ ngay". No request
   of the page answers 401 or 403 for a guest.
2. Editing follows the rules the server already enforces for `PATCH /api/v4/declarations/:id`.
3. "Đồng bộ ngay" and the schedule settings need the permission the ECUS commit route needs.

### R8 Quiet synchronisation (fixes S6, S7)

1. Committing the same rows twice SHALL change nothing the second time: 0 imported, 0 updated, no
   new event.
2. A declaration whose licence data is settled (it has source codes or a reconcile stamp) SHALL
   NOT get its licence fields filled again.
3. The text field `co` SHALL never be a reason for an update.
4. When one batch holds several versions of a declaration, only the highest suffix sets its
   fields; a version lower than the stored one changes nothing.
5. A range whose end is before its start, or longer than 366 days, SHALL be refused with 400
   and a Vietnamese sentence.

### R9 Automatic synchronisation (fixes S5)

1. When enabled, the server SHALL run by itself: every N minutes (15, 30, 60 or 120) between the
   working hours on the chosen weekdays, and once at the night time. Defaults: L2 and D3.
2. A daytime run fetches the last 2 days by registration date; the night run the last 7 days
   (both adjustable).
3. Only one run at a time, also when two API processes are up. A run that should have happened
   while the server was down happens once after the start (the night run of today, or the
   current daytime slot); older missed runs are not replayed.
4. Every run is recorded as import jobs, so "Lịch sử nhập" shows it with its numbers.
5. The list shows one line: state (working, failing, off), last successful run, next run; for
   people with the permission also "Đồng bộ ngay" and the error sentence of a failing run.
6. A failing run never stops the schedule; the next slot tries again.

### R10 Late arrivals (L5, S8 to S10)

1. Every run SHALL compare the ECUS inventory of the last 13 months (adjustable 1 to 24) with
   the KPI database and fetch the registration dates of the declarations that are missing.
2. Deleted declarations (soft or hard) are not missing. MST filters of the configuration apply.
3. A number that is still missing after two attempts is no longer fetched and is listed in the
   status as "không lấy được".
4. A declaration first stored after its month was closed (D2) is marked "Về muộn" with the time.
   Marking starts at `lateTrackingSince` so the first load of history is not marked.
5. The administrators get one bell notification per run that added late declarations: the count
   per month and a link to the list filtered on them.
6. Nothing in the report computation changes (D1).

### R11 Bell

1. Accounts with the permission to manage the synchronisation see in the bell: "Đồng bộ ECUS
   lỗi N lần liên tiếp" when the last two or more runs failed, and the late-arrival notification
   of R10.5. Each has "Đã xem", which hides it until something new happens.
2. Other accounts and guests call nothing and see nothing.

### R12 Export

1. "Xuất Excel" writes the declarations that match the current period, search and filters, in
   the current sort order, with the columns of the table plus MST, licence codes and reconcile
   state. Above 20,000 rows the button explains the limit instead of exporting.

### R13 What happens to the features of the old list

| Old feature | New form |
|---|---|
| Inline staff, team, agency, licence inputs and "Lưu chỉnh sửa" | detail panel and bulk actions, saved at once (L1) |
| "Chưa gán nhân viên", "Chưa gán tổ đội", "Cần đối chiếu" cards | numbers strip (R4) |
| "Cảnh báo chờ xử lý" card | removed from the list; the flags "Chưa gán nhân viên" and "Chưa gán tổ" carry the same rows; the alert settings stay in "Cấu hình nguồn" |
| Time presets and range | period control (R3.1) |
| Saved filters | kept (R3.6), new scope, old ones are not migrated |
| Duplicate review dialogs | flag "Trùng số" and the delete action of the panel |
| List of deleted declarations | filter "Đã xoá" with "Khôi phục"; hard-deleted ones stay visible in "Nhật ký" |
| Row history | panel tab "Lịch sử" |
| C/O filter | flag "Có C/O" |
| Card view, frozen columns, column widths, column chooser, updated-rows banner | removed (D4) |
| Page size 10 | 50 |

### R14 Quality

1. Pure rules have test tables; routes have tests for 200, 400, 401, 403, 409; stores are tested
   with a fake pool; the inventory query text is tested for: no word of INSERT, UPDATE, DELETE,
   MERGE, DROP, ALTER, CREATE, TRUNCATE, EXEC, EXECUTE, INTO; `WITH (NOLOCK)` on the table;
   parameters `@from` and `@to`; no semicolon.
2. Acceptance on the test stack: an API script (design 8.2), a speed and size script on 100,000
   seeded declarations in a scratch database (design 8.3), a browser script (task D2).
3. No secret is printed or stored. The ECUS password stays where it is today.

## 4. Out of scope

- Who really made a declaration, machines, shared MSTs: run 2.
- Moving late declarations to another month, or locking a month (D1).
- Making `/imports/alerts`, `/reporting/view` and the report page read by period (bead `cng-vz4r`
  and a new bead opened in task D1).
- Removing `decl_rows_v1` and `/imports/search` (T11).
- Changing the wizard, the import pipeline rules other than R8, or the ECUS import query.
- A read-only ECUS account: recommended to Lan and IT; not a code change.
