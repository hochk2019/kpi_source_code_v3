# Requirements: report page upgrade ("Báo cáo KPI")

The page "Báo cáo KPI" becomes readable in every theme, tells the truth (six real months, real
declaration counts), links every number to the page where the work is done, gains a company tab,
automatic remarks and a per-day volume chart, and loads fast. Epic bead: `cng-uewx`.

Words used here are the shared language of `.devin/skills/kpi-delivery-workflow/SKILL.md`
section 1, plus:

| Term | Meaning |
|---|---|
| view | one tab of the page, URL param `view`: `overview`, `teams`, `staff`, `companies`, `adjustments`, `schedule` |
| kỳ (period) | the date range `from`..`to` (inclusive, `YYYY-MM-DD`) the page shows |
| kỳ trước (previous period) | the range of the same length that ends the day before `from` (existing `computePreviousWindow`) |
| dải số (strip) | one bordered row of key numbers with dividers; never separate cards |
| chuỗi tháng (monthly trend) | the six calendar months that end at the month of `to` |
| chuỗi ngày (daily series) | one entry per calendar day of the period: declarations and KPI points of that day |
| phiếu điểm | a KPI adjustment (`kpi_adjustments_v1`); in report rows it has `isAdjustment: true` |
| count-only | a team of kind `management` and its members: declarations are counted, points are 0, never ranked |
| view model | what `fetchReportingViewModel` of `packages/api-client/src/reportingClient.js` returns |
| deep link | an `<a href>` that opens another page with its filters already set through the URL |

## 1. What was measured (2026-12-08, test stack, 389 declarations; details in `progress.md`)

| Id | Fact |
|---|---|
| S1 | The selected view tab uses `--ds-nav-active-bg` (#1c4266 in every theme) with `--ds-text-inverse`, which is #06202e in the dark theme and near black in high contrast: dark text on a dark tab. The token `--ds-nav-active-text` (#ffffff) exists and is not used. |
| S2 | `ChartTooltipBox` inverts the theme (background `--ds-text-primary`, text `--ds-surface-base`) and its secondary lines use `dark:text-[--ds-text-secondary]`: light grey on a light box in the dark theme. `TeamMiniTrend` (view teams) uses the default Recharts tooltip, white in every theme, and shows only "Điểm KPI". |
| S3 | "Việc cần xử lý" navigates with `emitCommand("navigate:tab", { tab: "import", focus: "missing-staff" })`. No code consumes `missing-staff`, `missing-team` or `alerts` any more: the user lands on the unfiltered list. The declarations page reads its filters from the URL (`flags=noStaff`, `noTeam`, `unreviewed`, `late`; `staff`, `team`, `q`, `range`, `from`, `to`). |
| S4 | `assignmentCounts` (the numbers of "Việc cần xử lý") is computed over every stored declaration, not over the period; the declarations page counts per period. The two pages show different numbers for the same words. |
| S5 | "Xu hướng 6 tháng" is built from the rows inside the period only. With the default period (one month) it is one dot. Period 01/11..30/11: the series has one entry although 09/2026 and 12/2026 hold data. |
| S6 | The trend series counts approved adjustments as declarations: 11/2026 shows 378, the strip shows 369 (9 approved adjustments). |
| S7 | `GET /api/v4/reporting/view` for 369 declarations answers 682.5 KB: every declaration row is sent in `staff.items[].rows` and again in `teams.items[].rows` (378 + 378 rows). At the real volume (about 2,700 declarations a month) this is about 5 MB a call. |
| S8 | Opening the page calls `/api/v4/reporting/view` 7 times (bead `cng-vz4r`). One effect of `useReportViewerReadModel` issues up to 3 calls (current, baseline rule set, previous period) and re-runs when the identity of `rules` changes. |
| S9 | `StaffDetailCard.jsx` and `TeamDetailCard.jsx` are pre-refresh screens: raw palette classes (`bg-white`, `text-gray-900`, `bg-gray-50`) that do not follow the theme, ALL CAPS labels, table headers without diacritics ("Ngay", "So to khai"). `StaffDetailCard` is what the dialog "Chi tiết nhân viên" shows. |
| S10 | `ReportingScopeExplorerPanel.jsx`, `ReportingStaffSection.jsx`, `ReportingTeamSection.jsx` and `TeamDetailCard.jsx` are imported by nothing that renders (bead `cng-mtl8`). |
| S11 | The stats of the view model hold `licenses` (number of licences counted) and `licenseCount` (distinct codes) but no number of declarations that have a licence. November: 10 licences, 6 codes, 20 declarations with C/O. |
| S12 | The period lives in `localStorage` (`kpi_report_viewer_prefs_v1`), not in the URL: a copied link does not reopen the same period. |
| S13 | `GET /api/v4/declarations/page` (open to guests) returns `strip: { total, noStaff, noTeam, stale, late, unreviewed }` for a period. `GET /api/v4/declarations/sync/status` returns the state of the automatic ECUS synchronisation. |
| S14 | The team expansion repeats the members twice (the line "Thành viên: …" and the table "Nhân viên"), puts the statistics beside the members as a loose wrap of nine labels in ALL CAPS, and gives the chart a third of the width. |

## 2. Decisions

Decided by Lan (2026-12-08):

| Id | Decision |
|---|---|
| L1 | Fix what Lan reported: the tabs and the tooltips in the dark and high-contrast themes; the links of "Việc cần xử lý"; "Doanh nghiệp nhiều tờ khai nhất" and "Việc cần xử lý" swap places; the team expansion (no duplicate member line, a tidy strip, the members table beside the chart, a declarations line on the chart); the staff dialog (tidy numbers, the same chart). |
| L2 | The fifth strip cell becomes "Tờ khai có giấy phép": the big number is the count of declarations with a licence and its share; the small line is the number of licences and the number of declarations with C/O. C/O and licences stay counted separately. |
| L3 | "Điểm KPI theo tổ đội" opens on "Tỷ trọng" and has three modes: Tỷ trọng, Xếp hạng, So kỳ trước (two bars per team). Team trend lives only in "Xu hướng N tháng" / "Theo tổ" (Lan 2026-12-20). |
| L4 | New in this run: the view "Theo doanh nghiệp"; "Nhận định trong kỳ" (automatic remarks from fixed rules, no AI); "Khối lượng theo ngày" (first asked as a heat map, changed by L10). Monthly KPI targets are not in this run. |
| L5 | Motion level "sinh động hơn": the key numbers count up, the blocks of the overview appear one after another, charts draw themselves. |
| L6 | Comprehensive upgrade: tidy, consistent with the other upgraded pages, linked to the rest of the system, faster. One preview (`mockup.html`) approved before the work starts. |

Decided by Lan after the first preview (2026-12-08, second round; `mockup.html` is the second preview):

| Id | Decision |
|---|---|
| L7 | Order of the overview (final, third preview): "Xu hướng 6 tháng" with "Nhân viên dẫn đầu" beside it; "Điểm KPI theo tổ đội" with "Nhận định trong kỳ"; "Khối lượng theo ngày" with "Cơ cấu tờ khai"; "Doanh nghiệp nhiều tờ khai nhất" with "Việc cần xử lý". |
| L8 | Every block says which period it shows: "trong kỳ" for the blocks of the selected period; "Doanh nghiệp nhiều tờ khai nhất" names the dates; the trend names its six months and says it does not follow the selected period. |
| L9 | "Nhân viên dẫn đầu" lets the user choose how many people it shows and has a mode "Tự động" that fills the height of its cell. |
| L10 | "Khối lượng theo ngày" is a column chart (not a heat map), so that quantities can be read and days compared. |
| L11 | "Xu hướng 6 tháng" shows declarations and KPI points in one chart. |
| L12 | "Điểm KPI theo tổ đội", mode Tỷ trọng: a second donut beside the first one shows the share of declarations. |
| L13 | The view "Theo nhân viên" has a quick filter that reaches one person at once. |
| L14 | The view "Theo tổ đội": seeing another team must not require scrolling back through an open detail. |
| L15 | The view "Theo doanh nghiệp": the number of companies shown is adjustable. |
| L16 | Everything the page can export (Excel, CSV, PDF of the header menu; the Excel files of a person, a team, all people, all teams) is redesigned to match the upgraded page. Lan approved the second preview with this and the order of L7 (2026-12-08). |

Defaults chosen by the spec author where Lan did not decide (change them only when Lan says so):

| Id | Default |
|---|---|
| D1 | The staff detail stays a wide dialog (Lan knows it); it is rebuilt, not moved to a side panel, because the declarations table is wide. |
| D2 | The motion of L5 plays once per load of the page and again when the period changes. It never plays on switching view tabs, sorting, filtering or hovering, never delays data, lasts under 900 ms in total and is off under `prefers-reduced-motion`. |
| D3 | The detail tables of declarations inside the report stay, but load on demand. Every place that shows them also links to the page "Tờ khai" filtered the same way. |
| D4 | Numbers of "Việc cần xử lý" are those of the period, read from the same source as the page "Tờ khai", so the count equals what the link shows. |
| D5 | The note block at the bottom of the overview becomes a popover "Cách tính điểm" in the sub-header. |
| D6 | `packages/domain/src/reportingLegacyMath.js` and what `computeKPI` returns are not changed. New numbers come from new pure modules that read its output. |
| D7 | Views `adjustments` and `schedule` keep their layout and features; they only receive the shared controls and tooltip. |
| D8 | Old links `?view=staff&by=company` open the view `companies` with the same `q`. |
| D9 | One encoding for the whole page: where a chart shows both, declarations are columns (left axis) and KPI points are a line (right axis), always in the same two colours. This also applies to the per-day chart of a team and of a person. |
| D10 | The declarations donut of L12 includes the count-only teams (they do count declarations), in a neutral colour, so its total equals the strip. The points donut never includes them. |
| D11 | For L13, besides the name picker: a quick filter by state (Trên trung bình tổ, Dưới trung bình tổ, Chưa có tờ khai) and "Người trước / Người sau" inside the dialog. Proposed by the author; Lan may drop them. |
| D12 | For L14: the team detail opens under the table, with a bar that stays at the top of the screen while scrolling and switches team (names, "Tổ trước", "Tổ sau"). |
| D13 | For L10: no overlay of the previous period on the per-day chart, because weekends of two periods do not line up and the comparison would mislead; the comparison offered is between weekdays ("Theo thứ") and against the working-day average. |
| D14 | For L15: 25, 50, 100 or 200 rows a page, default 50, the same sizes as the page "Tờ khai". |
| D15 | For L16: the Excel file of the header menu always holds the whole report of the period, one sheet per view; the CSV is the table of the view in front; the PDF prints the view in front on a white page whatever the theme. Narrowing to one person or one team is the job of the "Xuất Excel" buttons of that person or team. |
| D16 | For L16: the four Excel files built by the server keep their familiar form layout; they gain Vietnamese sheet names, the licence row, a per-day section, rank and share columns and the count-only note. Scheduled reports use the same builders and change with them. |

## 3. Requirements

Each requirement is checked by the tests and the acceptance steps named in `design.md` and
`tasks.md`.

### R1 Readable in every theme

1. The selected view tab has a contrast of at least 4.5:1 between text and background in the
   themes light, dark and high contrast.
2. Segmented controls (the small groups of toggle buttons) have one shared look in the whole
   page; the pressed button differs from the others by background and weight, with a contrast of
   at least 4.5:1 in the three themes.
3. Every chart and ranked list of the page uses one tooltip component. Its background, border,
   title and lines come from tokens that are correct in the three themes; no token inversion and
   no `dark:` class in it.
4. No file under `src/components/reporting/` contains a raw palette class or a raw hex colour.

### R2 True numbers

1. "Xu hướng 6 tháng" shows the six calendar months ending at the month of `to`, whatever the
   length of the period. A month without declarations shows 0. "Cùng kỳ năm trước" is the same
   month one year earlier, absent (no point) when that month has no declaration.
2. The count of declarations of a month never includes adjustments.
3. The change against the previous period shown in the strip, the teams table and the rank
   movement comes from one previous-period summary computed by the server.
4. "Tờ khai có giấy phép" counts the declarations of the period whose counted licences are above
   zero (after the exclusion rules, as stored on the row); adjustments are never counted.
5. The numbers of "Việc cần xử lý" are those of the period and equal the numbers the page
   "Tờ khai" shows for the same period.

### R3 Overview

1. Order of the blocks (L7): strip; "Xu hướng 6 tháng" with "Nhân viên dẫn đầu" beside it;
   "Điểm KPI theo tổ đội" with "Nhận định trong kỳ" beside it; "Khối lượng theo ngày" with "Cơ
   cấu tờ khai" beside it; "Doanh nghiệp nhiều tờ khai nhất" with "Việc cần xử lý" beside it.
   Every block states its period (L8).
2. The strip has five cells: Tổng tờ khai, Điểm KPI, Điểm cộng trừ, Doanh nghiệp, Tờ khai có
   giấy phép (L2).
3. "Xu hướng 6 tháng" shows declarations as columns and KPI points as a line in one chart, with
   the points of the same month one year earlier as a dashed line (L11, D9); a second mode
   "Theo tổ" shows one small chart per team: columns are declarations, the line is KPI;
   "Xem dạng bảng" works in both.
4. "Điểm KPI theo tổ đội" has the three modes of L3 and opens on Tỷ trọng for a user without a
   stored choice. A stored "Xu hướng" choice opens Tỷ trọng. Tỷ trọng shows two donuts, points
   and declarations, with one legend table (L12, D10). Count-only teams appear in no points
   chart; one line under the block names them. Hovering or focusing a team highlights its part
   in both donuts and dims the rest.
5. "Nhân viên dẫn đầu" shows the rank movement against the previous period for each person
   when ranked by Điểm KPI. When ranked by Tờ khai it shows how many declarations that person
   gained or lost against the previous period (Lan 2026-12-20, option 1). It offers Tự động, 5,
   10, 20 and Tất cả, is as tall as the block beside it, and in Tự động shows as many whole rows
   as fit (L9).
6. "Nhận định trong kỳ" shows at most five remarks produced by the fixed rules of `design.md`
   section 6.3; with none it shows "Chưa có nhận định cho kỳ này". A remark never shows a number
   that is not in the view model.
7. "Khối lượng theo ngày" is a column chart of the days of the period (the last 92 days when the
   period is longer): weekend columns in a second colour, a line at the working-day average, the
   value written on the highest day, a toggle Tờ khai / Điểm KPI, a mode "Theo thứ" that
   compares the seven weekdays by their daily average, a tooltip per column and a table
   alternative (L10, D13).
8. "Việc cần xử lý" shows up to five rows (chưa gán nhân viên, chưa gán tổ đội, chưa rà soát,
   về muộn, phiếu cộng trừ chờ duyệt); rows with 0 are hidden; action links only for a logged-in
   user.

### R4 Teams view

1. The table of teams stays whole; selecting a team highlights its row and shows the detail
   under the table (L14, D12). A bar that stays visible while the detail scrolls names the
   teams and has "Tổ trước" and "Tổ sau": another team is one click away from anywhere in the
   detail.
2. The detail shows, in this order: one header line (name, lead, number of members); one strip
   of statistics; the per-day chart with the members table beside it; then the companies of the
   team and the declarations table, each loaded on demand. The link to the declarations of the
   team and the Excel button sit in the bar.
3. The line "Thành viên: …" is gone.
4. The per-day chart shows declarations as columns and KPI points as a line on a second axis
   (D9); its tooltip shows the date, the declarations and the points.

### R5 Staff view

1. The table has a rank column with the movement against the previous period and a column
   comparing the person's points with the average of the team.
2. The dialog of a person shows: name, team, rank and movement; one strip of statistics; the
   per-day chart; the comparison with the team average; three inner tabs: Doanh nghiệp, Tờ khai,
   Phiếu điểm; the Excel button and the link to the declarations of the person.
3. A count-only person has no rank, no movement and no comparison; the dialog says "Chỉ đếm số
   tờ, không tính điểm".
4. The open dialog is in the URL (`staff=<key>`), so a link reopens it.
5. The search box suggests the names of the people; choosing a name opens that person's dialog
   at once (L13). A quick filter by state narrows the table to the people above the average of
   their team, below it, or without a declaration (D11).
6. The dialog has "Người trước" and "Người sau", which walk through the people the table shows
   (D11).

### R6 Companies view

1. A sixth view "Theo doanh nghiệp" (`view=companies`) shows a strip (companies with
   declarations, new in the period, share of the five largest, companies without staff) and a
   sortable, searchable table: Doanh nghiệp, MST, Nhân viên phụ trách, Tờ khai, Tỷ trọng, Điểm
   KPI, with the badge "mới" and a filter "Chỉ doanh nghiệp mới".
2. Each row links to the page "Tờ khai" filtered by the MST and the period and, for a logged-in
   user, to the page "Gán MST" searching that MST.
3. The view `staff` loses its toggle "Theo doanh nghiệp"; D8 holds.
4. The table shows 25, 50, 100 or 200 companies a page (default 50), with the range shown, the
   total and page buttons; the choice is in the URL (L15, D14).

### R7 Linked to the system

1. Deep links (`design.md` section 7) exist from: the total of declarations; each row of "Việc
   cần xử lý"; each day of "Khối lượng theo ngày"; a team; a person; a company; the late-arrival
   notice.
   Every deep link carries the period.
2. The period is in the URL (`from`, `to`, and `range` for a quick range); a copied link reopens
   the same period, view, filters and open detail. "Sao chép liên kết" copies it.
3. A line under the sub-header states the period in view, shows when ECUS data was last
   synchronised (logged-in users) and,
   when the period has late arrivals, how many, with a deep link.
4. "Cách tính điểm" shows the rule set in use, the number of rule periods inside the period and
   the excluded licence codes, with a link to the page "Quy tắc KPI".

### R8 Fast

1. Opening the page issues exactly one request to `/api/v4/reporting/view` (a second one only
   when the user selects a rule set other than the active one).
2. The answer the page asks for (`rows=0`) carries no declaration rows. For the test stack
   period 01/11..30/11/2026 it is under 150 KB (682.5 KB before). Without that param the answer
   keeps the rows, for the other callers.
3. Declaration rows of one person or one team are fetched when the user opens that table; the
   full rows are fetched when the user exports.
4. Changing the view tab issues no request.

### R9 Motion (L5, D2)

1. On the first paint of the overview after a page load and after a period change: the strip
   numbers count up (600 ms); the blocks enter one after another (at most six, 50 ms apart,
   300 ms each, opacity and 8 px of vertical offset); lines draw, bars grow and donut segments
   sweep (500 ms).
2. Ranked bars and share bars change width with a 400 ms transition when their data changes.
3. Nothing of R9.1 plays on a view change, a sort, a filter, a hover or a mode toggle.
4. Under `prefers-reduced-motion: reduce` nothing moves and numbers show their final value at
   once. Screen readers always get the final value.
5. Only `transform`, `opacity` and SVG stroke properties animate; no `transition: all`.

### R10 Nothing lost

1. Every existing feature stays: quick ranges, rule set selection with its comparison, templates,
   export Excel / CSV / PDF, schedules, export history, column visibility, page size of the
   detail tables, guest read-only access (no request answers 401 or 403 for a guest, nothing a
   guest cannot use is shown as usable), count-only rules of spec
   `team-roster-manager-dates`.
2. No number in an export differs from the number the page shows for the same period and rule
   set (R11 defines the exports).
3. The files of S10 and `StaffDetailCard.jsx` are deleted with their tests once nothing uses
   them.

### R11 Exports in step with the page (L16)

1. Excel of the header menu: one workbook for the period with the sheets, in this order, "Tổng
   quan", "Nhận định", "Theo tổ đội", "Theo nhân viên", "Theo doanh nghiệp", "Theo ngày", "Xu
   hướng 6 tháng", "Tờ khai", "Phiếu điểm"; a sheet without rows is left out, except "Tổng
   quan". "Tổng quan" starts with the title, the period, the rule set and the time of export.
2. CSV of the header menu: the table of the view in front, named after that view.
3. PDF / print of the header menu: the view in front, A4 landscape, light colours in every
   theme, a head line (view, period, rule set, time), no control that cannot be used on paper,
   no block split across two pages.
4. The Excel files of one person, one team, all people and all teams: sheet names in Vietnamese
   with diacritics; the row "Tờ khai có giấy phép"; a section of the days of the period for one
   person and one team; "Hạng" for all people; "Tỷ trọng điểm (%)" for all teams; "Chỉ đếm số
   tờ, không tính điểm" for count-only people and teams.
5. Scheduled reports produce the same files as the buttons.

## 4. Out of scope

Monthly KPI targets (Lan: later run). The content of scheduled report e-mails
(`report-email-delivery`). Any change to KPI scoring. Tasks 3.7 and 3.8 of `ui-refresh-2026`.
The speed of `/reporting/view` computation on the server beyond what R8 needs (bead `cng-mun3`
stays open for a period-scoped read of the declarations table).
