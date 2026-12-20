# Progress: report page upgrade ("Báo cáo KPI")

Epic bead: cng-uewx. Ledger of the run, newest entry at the bottom. After every task append:
task id, bead id, commit hash, the last lines of each Verify command, decisions taken under
rule 8 of tasks.md, and anything left open.

## 2026-12-08 - survey and measurements (before the spec)

Branch feat/system-redesign-2026 at commit 5539e87. Test stack: DB kpi-cutover-db, API 5001
built from that commit, 389 declarations (09/2026: 5, 11/2026: 369, 12/2026: 14).

Read-only probe of GET /api/v4/reporting/view as admin (probe deleted after use):

| Period | HTTP | Time | Size | summary | staff | teams |
|---|---|---|---|---|---|---|
| 2026-11-01..2026-11-30 | 200 | 357 ms | 682.5 KB | 116.5 KB | 213.8 KB | 352.0 KB |
| 2026-12-01..2026-12-31 | 200 | 104 ms | 72.4 KB | 18.3 KB | 32.5 KB | 21.3 KB |
| 2026-01-01..2026-12-31 | 200 | 177 ms | 710.5 KB | 119.7 KB | 222.4 KB | 368.2 KB |

Facts read from the answers:

- November: summary decls 369, kpi 787, licenses 10, licenseCount 6, co 20, coLines 129.
- November trend.series has ONE entry: period 11/2026, kpi 787, decls 378 (369 declarations
  plus 9 approved adjustments). Year 2026: entries 09, 10, 11, 12 only.
- Rows repeated: 378 in staff items and 378 in team items for November.
- Staff item keys: key, name, teamNames, teamLabel, stats, rows, adjustmentSummary, companies.
- Team item keys: key, name, stats, rows, members, memberNames, adjustmentSummary, companies.
- Row keys: date, displayDate, so_tk, mst, cong_ty, loai_hinh, num_items, licenses, nhan_vien,
  team, isExport, kpi, hasCO, coLineCount, coLabel, licenseCodes, licenseExcludedCodes,
  licenseSourceCodes, licenseManualCount (adjustment rows also carry isAdjustment and adjustment).
- summary also carries assignmentCounts { total, missingStaff, missingTeam } (all stored rows,
  not the period) and companyInsights.
- GET /api/v4/declarations/imports/alerts: summary { outstanding: 29, totalTracked: 29 }.

Root causes found in the code (requirements.md S1 to S14):

- Tabs: ReportViewTabs.jsx uses --ds-text-inverse on --ds-nav-active-bg.
- Tooltip: overview/ChartTooltip.jsx inverts tokens; TeamMiniTrend uses the Recharts default.
- Todo links: overview/todoRows.js targets focus ids nobody consumes.
- Trend: packages/domain/src/reportingLegacyMath.js builds timelineByMonth from preparedRows
  (rows inside the period, adjustments included).
- Repeated calls: useReportViewerReadModel.js effect, up to 3 requests per run.

## 2026-12-08 - spec written

- Lan decided L1-L6 (requirements.md section 2) in chat on 2026-12-08 after the survey.
- mockup.html checked in a real browser: six tabs render, four team modes, heat-map toggle,
  staff dialog, three themes; no script error; no horizontal scroll at 747 px.
- Spec waiting for Lan's approval of the mockup; no task started.

## 2026-12-08 - second preview after Lan's review

- Lan reviewed the first preview and decided L7-L15 (requirements.md section 2): new order of
  the overview, period stated on every block, leading staff that fills its cell, per-day volume
  as a column chart instead of the heat map, one combined trend chart, a second donut for
  declarations, a quick filter per person, team detail that does not hide the other teams,
  adjustable page size for companies.
- Author defaults D9-D14 added: one chart encoding for the page (columns = declarations, line =
  KPI points; the team and staff per-day charts follow it), declarations donut includes
  count-only teams, state filters and previous/next in the staff dialog, team detail under the
  table with a sticky switcher, no previous-period overlay on the per-day chart, page sizes
  25/50/100/200.
- mockup.html rewritten (second preview) and checked in a real browser: six tabs, four team
  modes, both trend modes, both volume modes and metrics, leading-staff select (auto shows whole
  rows only), team switcher (row click, name click, next, close, count-only team), staff dialog
  with previous/next, companies footer; no script error, no horizontal scroll at 747 px.
- design.md sections 1, 4, 5, 6, 6.2, 6.4, 8, 9, 10, 11, 12 and tasks C1, C2, C4, D1, D2, D3, F2
  updated to match. Spec waiting for Lan's approval of the second preview; no task started.

## 2026-12-08 - third preview, approved by Lan

- Lan approved the second preview ("Ok rồi") with two changes: the final order of the overview
  (L7 rewritten: Tổ đội | Nhận định; Khối lượng theo ngày | Cơ cấu; Doanh nghiệp | Việc cần xử
  lý) and L16: the exports are redesigned to match the page.
- Survey of the exports: two paths. Header menu = browser (xlsx library): sheets "Tổng hợp",
  "Chi tiết"; CSV of "Tổng hợp"; PDF by printing. The four "Xuất Excel" buttons = server
  (`packages/backend-shared/src/reporting/reportExport.js`, 2,295 lines, exceljs, also used by
  scheduled reports): they post a compact payload and need no rows from the page. The first
  draft of design 13 said these handlers needed rows; corrected.
- mockup.html (third preview): order of L7; a tab "Bản xuất (minh họa)" that shows the sheets
  of the new files (an illustration, not a tab to build). Checked in a real browser: block
  order as L7, every tab renders, no script error.
- requirements R11, D15, D16; design section 18 (18.1 header menu, 18.2 server templates) and
  the layout of section 6; tasks E2 rewritten, new E3 (server Excel), clean-up is now E4, F1
  check 14, F2 step 7. 21 tasks A1-F1 for the executing model.
- Spec approved by Lan; no task started.

## A1 - cng-uewx.1 - 2026-12-08

- Done: packages/domain/src/reportPeriods.js (previousWindow, trendMonths, monthRange, sameMonthLastYear) + shared/reportPeriods.js; computePreviousWindow of teamsViewModel.js now calls previousWindow.
- Verify: vitest reportPeriods + reportingTeamsViewModel 47/47 PASS (18 new rows of design 3.1 + 3 rewritten computePreviousWindow tests); pnpm lint 0 errors (26 baseline warnings).
- Decisions: old computePreviousWindow test (02/10..31/10) rewritten to design 3.1 row 1 as the spec says.
- Left open: nothing

## A2 - cng-uewx.2 - 2026-12-08

- Done: packages/domain/src/reportDaily.js (buildDailySeries, countLicensedDecls, countDeclarationRows) + shared/reportDaily.js.
- Verify: vitest reportDaily 6/6 PASS (design 3.2 rows 1-6).
- Decisions: test and implementation were written in the same step, so no separate red run was recorded for A2 (pure helpers, table rows from design 3.2). The Stop-if of A2 (sum of licenses vs summary.licenses) is checked in F1 check 7.
- Left open: nothing

## A3 - cng-uewx.3 - 2026-12-08

- Done: reportingTrend.js (buildReportingTrend), reportingViewExtras.js (attachViewExtras, buildPreviousSummary, stripDetailRows, pickDetailRows) with .d.ts; exported groupRowsByMonth and createMonthlyRange; index.js/index.d.ts; tests/helpers/reportFixtures.js.
- Verify: vitest reportingTrend 8 + reportingViewExtras 6 + reportingReadModels (unchanged) = 19/19 PASS (red first: modules missing); typecheck:server-v4 clean; pnpm lint 0 errors (26 baseline warnings). All rows of design 3.3 and 3.4 matched on the first run, no table was edited.
- Decisions: normalizeRoster is duplicated (4 lines) inside reportingTrend.js instead of exporting it, to keep the edit of reportingReadModels.js to the two exports named in the task.
- Left open: nothing

## A4 - cng-uewx.4 - 2026-12-08

- Done: ReportingService.getView now returns trend.series of six months, summary.previous, summary.daily, licensedDecls and per-item daily/rowCount/adjustmentMetrics, and drops rows with rows=false; new getDetail + GET /api/v4/reporting/detail (public viewer allowed, 400 invalid_scope); controller schema accepts rows=0.
- Verify: red first (6 failing), then vitest tests/server-v4 filtered to reporting/publicViewer: 31 files / 97 tests PASS; typecheck:server-v4 clean; lint:server-v4 and pnpm lint 0 errors.
- Decisions: Two existing exact-match assertions (runtimeRoutes 'builds the unified reporting view...' and reportingService 'ruleId' view test) were updated ONLY for the contract change the design mandates (trend.series is now six months; new keys daily, previous, licensedDecls, per-item extras); every value that existed before is asserted unchanged. When query.to is empty the trend uses summary.range.to, else series is [].
- Left open: nothing

## A5 - cng-uewx.5 - 2026-12-08

- Done: reportingClient.js keeps licensedDecls/items, daily, previous, ruleMode, rulePeriodsInRange, per-item daily/licensedDecls/rowCount/rowsLoaded/adjustmentMetrics (server value, else computed), staff teamNames; fetchReportingViewModel passes rows=0/1; new fetchReportingDetailRows; createEmptyReportingViewModel has the new keys; .d.ts updated.
- Verify: red first (9 failing), then vitest reportingClient 24/24 PASS; useReportViewerReadModel + reportViewer(.views) + reportTeamsView + reportStaffView 110 tests PASS after one expectation update; typecheck:frontend clean; pnpm lint 0 errors.
- Decisions: tests/useReportViewerReadModel.test.jsx asserted the OLD previous window (29/01-28/02 for March); updated to 01/02-28/02 because A1 (design 3.1) changes computePreviousWindow to whole months. The previous-period request itself disappears in E1.
- Left open: nothing

## B1 - cng-uewx.6 - 2026-12-08

- Done: shared/SegmentedControl.jsx + shared/ReportTooltip.jsx; ReportViewTabs uses --ds-nav-active-text; every toggle group (TrendChart, LeadingStaffPanel, TeamKpiPanel, teams display toggle, staff by-toggle) now SegmentedControl; every tooltip (RankedList, DeclCompositionPanel, TrendChart, TeamMiniTrend) now ReportTooltip; overview/ChartTooltip.jsx deleted (its test ported to ReportTooltip); .cutover/shot-report-page.mjs.
- Verify: red first (3 failing), then vitest 9 files / 121 tests PASS (reportViewTabs, reportSharedControls, chartTooltip, trendChart, reportOverviewView, reportTeamsView, reportStaffView, overviewCompanies, keyNumbersStrip); pnpm lint 0 errors; typecheck:frontend clean; grep gates (transition-all, raw palette, outline-none) print nothing for shared/ and overview/. Contrast ratios: tab 10.39 (light/dark/HC); pressed segmented button 13.85 / 10.04 / 15.88; tooltip line 8.69 / 8.80 / 13.45 (all >= 4.5). Screenshots overview-light/dark/high-contrast opened: selected tab white on blue, tooltip readable in all three, 0 console errors, 0 failed requests.
- Decisions: pointer-fine height rule written as [@media(pointer:fine)]:min-h-[28px] (no pointer-fine variant in this Tailwind setup). The screenshot URL carries the custom period but the page ignores it until B2, so shots show the default period.
- Left open: nothing

## B2 - cng-uewx.8 - 2026-12-08

- Done: reportUrlState.js (readReportUrlState / writeReportUrlState); REPORT_VIEWS now has 'companies' (placeholder 'Đang xây dựng' until D3); useReportViewerPreferences reads the period from the URL first (URL wins over localStorage); ReportViewer writes the period to the URL (replaceState) after the user changes it; new button 'Sao chép liên kết' (ReportCopyLinkButton) with the two toasts.
- Verify: red first (module missing), then vitest reportUrlState 14 + reportViews 15 + reportCopyLink 3 + useReportViewerPreferences 8 + reportViewer.views 37 + reportViewer + reportViewTabs all PASS; pnpm lint 0 errors; typecheck:frontend clean; screenshot teams-light.png (opened) shows the custom period 01/11/2026 - 30/11/2026 taken from the URL, the new tab 'Theo doanh nghiệp' and the copy-link button; 0 console errors, 0 failed requests.
- Decisions: Legacy links view=staff&by=company keep opening the old company mode inside the staff view until D3 (otherwise 3 existing reportViewer.views tests lose their UI mid-way); the redirect to view=companies is switched on in D3. The URL is written only after the user changes the period, so a normal open does not lengthen the address; the copy-link button builds the address from the current state, so the link always carries the period. staff / team params are only helpers now; D1/D2 wire them.
- Left open: nothing

## B3 - cng-uewx.9 - 2026-12-08

- Done: shared/reportLinks.js; buildTodoRows rewritten (5 rows, real <a href> to the declarations page with flags=noStaff/noTeam/unreviewed/late and ?tab=adjustments); useTodoCounts (strip of GET /declarations/page for the viewed period); the call of /declarations/imports/alerts is gone from ReportViewer; ReportFreshLine + useEcusSyncedAt; ScoringInfo ('Cách tính điểm' popover); the notes block at the bottom of the overview is removed.
- Verify: red first, then vitest reportLinks 8 + reportingTodoRows 8 + useTodoCounts 3 + reportFreshLine 7 + reportOverviewView 13 + reportViewer + reportViewer.views = 81 PASS; pnpm lint 0 errors (26 warnings baseline); typecheck:frontend clean. Browser (.cutover/probe-report-todo.mjs, period 01/11-30/11/2026): todo counts on the report vs the active chip on the declarations page after the click: chưa gán nhân viên 24 = 24, chưa gán tổ đội 24 = 24, chưa rà soát 369 = 369, phiếu chờ duyệt 3 (opens ?tab=adjustments); 'về muộn' row absent because the period has 0 late declarations. Screenshot overview-dark.png opened: 'Kỳ đang xem: 01/11/2026 đến 30/11/2026.', 'Cách tính điểm' button, no notes block; 0 console errors, 0 failed requests.
- Decisions: Tab ids checked in KPICalculator.tsx: import, mst-hq, rules, adjustments, reports (all still valid). tests/reportViewer.test.jsx and reportOverviewView.test.jsx updated for the two contract changes the design mandates (notes block removed, todo rows are links with href). The ECUS sentence did not show on the test stack because the sync status has no lastSuccessAt there; the rendering is covered by the unit test. Guest browser check is covered by F1 check 10 and F2 step 9.
- Left open: nothing

## C1 - cng-uewx.10 - 2026-12-08

- Done: buildStripCells reads report.previous and gets the fifth cell 'Tờ khai có giấy phép' (subvalue, subtext, tooltip); strip cells can be links (href), view switches (view -> onSwitchView) or hover/focus tooltips; overview grid = four rows 2fr:1fr in Lan's order with captions 'trong kỳ' (PanelTitle) and 'trong kỳ dd/mm đến dd/mm/yyyy' for companies; TrendChart is one chart of six months (bars = declarations, left axis; line = KPI, right axis; dashed line = KPI same period last year; legend with the three texts; mode 'Theo tổ'; table with the columns of design 6.2); buildTrendChartRows / buildTrendTooltipLines lost their metric parameter, new buildTrendTeamSeries.
- Verify: red first (26 failing), then green: overviewMath 20 + keyNumbersStrip 16 + trendChart 8 + reportOverviewView 18 + overviewCompanies 11 + companyStripCell 10 + reportViewer 5 + reportViewer.views 37 = all PASS; pnpm lint 0 errors (26 warnings baseline); typecheck:frontend clean. Screenshots overview-light/dark/high-contrast.png opened: one chart with blue/gold columns and an orange/pink line, six months 06/2026 to 11/2026 on a one-month period, new order, captions, tooltip readable in all three themes; 0 console errors, 0 failed requests.
- Decisions: The server answers previous = October with 0 declarations on the test stack, so percentChange is null and the strip shows 'nhập/xuất' instead of a % (data-driven, covered by unit tests with a non-zero previous). The 'Doanh nghiệp' cell keeps its popover of new companies (task 2.5) and gains a footer button 'Xem tất cả doanh nghiệp' that switches to view companies, because a plain view-switch would remove that popover. Strip subtext is now on its own line (long texts such as '10 giấy phép · 20 tờ có C/O' did not fit inline). Rows 2 and 3 of the grid have an empty slot until C3 (Nhận định trong kỳ) and C4 (Khối lượng theo ngày) land; the right-column blocks are pinned to column 2 with xl:col-start-2 so the order is already final.
- Left open: nothing

## C2 - cng-uewx.11 - 2026-12-08

- Done: rankModel.buildRankMoves + RankMove; teamShareModel (buildTeamShares, buildTeamPrevRows/Tooltip, buildDonutSegments); LeadingStaffPanel with select 'Số nhân viên hiển thị' (Tự động default, 5, 10, 20, Tất cả), compact 32px rows in auto mode (max 30 rows), scrolling list in fixed modes, link 'Xem tất cả n nhân viên', rank arrows; panel is absolutely positioned inside a stretched grid cell from 1024px so it is exactly as tall as the trend panel (CSS only); TeamKpiPanel with four modes Tỷ trọng (two SVG donuts + 5-column legend table, hover dims others to 0.3 in 150ms, tooltip), Xếp hạng, Xu hướng, So kỳ trước, count-only line; teamModes/*.jsx and TeamTrendChart extracted; preferences: topStaffVisibleCount accepts auto (default), teamPanelView accepts four modes (default share).
- Verify: tests: reportRankModel 6 + reportTeamShareModel 13 + reportRankMove 4 + rankedList + useReportViewerPreferences + reportOverviewView + trendChart + keyNumbersStrip + overviewCompanies + reportViewer + reportViewer.views = 163 PASS; pnpm lint 0 errors (26 warnings baseline); typecheck:frontend clean. Browser (.cutover/probe-report-c2.mjs): panel height = trend height at 1440 (364=364), 1280 (396=396), 1024 (396=396); Tự động shows whole rows with 0 clipped rows at 1440/1280/1024/390 (7/8/8/6 whole rows); Tất cả scrolls inside the panel; no horizontal overflow; ALL PASS. Screenshots opened: leading-auto-1440, leading-all-1440, leading-auto-390, overview-dark, team-rank-light, team-trend-light, team-prev-dark; 0 console errors, 0 failed requests.
- Decisions: Rank arrows show only when the list is ranked by Điểm KPI (previous ranks are by points; with Tờ khai the rank number would not match the arrow). The overview grid breakpoint is now lg (1024px) as in design, not xl. Panel select option labels for fixed numbers stay '5 người', '10 người', '20 người'. Test stack has no October data so the 'So kỳ trước' bars show only the current period.
- Left open: nothing

## C3 - cng-uewx.12 - 2026-12-08

- Done: overview/insights.js (buildInsights: seven rules, max five, texts character for character from design 6.3) and overview/InsightsPanel.jsx (tone dot, remark is a button when it has a target); ReportOverviewView renders the block in the narrow column of row 2.
- Verify: reportInsights (14 incl. thresholds 4.9/5.0, 9.9/10.0, -9.9/-10.0, 14.9/15.0 and table rows 1-4) + reportInsightsPanel 4 + reportOverviewView + overviewCompanies + reportViewer + reportViewer.views = 89 PASS; pnpm lint 0 errors (26 baseline); typecheck:frontend clean. Screenshot overview-light.png opened: block 'Nhận định trong kỳ' beside 'Điểm KPI theo tổ đội' with three remarks (16 nhân viên chưa có tờ khai, 93 doanh nghiệp mới, Vũ Đức Thắng dẫn đầu); 0 console errors, 0 failed requests.
- Decisions: Clicking a remark only switches the view for now (sort=decls:asc and new=1 of the targets are applied by D2/D3 when those views read them). Empty state sentence 'Chưa có nhận định nổi bật trong kỳ.' chosen by me (spec has none). The existing test of the 'Doanh nghiệp' strip cell was scoped to the strip because the new remarks add buttons with the word 'doanh nghiệp'.
- Left open: nothing

## C4 - cng-uewx.13 - 2026-12-08

- Done: overview/volumeModel.js (buildDailyVolume: last 92 entries, truncated flag, weekend via getUTCDay, average of non-weekend bars one decimal or null, peak highest value>0 earliest on tie; buildWeekdayVolume: seven entries Monday-first, total/days/average, busiest working weekday) and overview/DailyVolumeChart.jsx (two segmented controls Theo ngày/Theo thứ and Tờ khai/Điểm KPI, 'Xem dạng bảng' toggle, BarChart with per-bar Cell fill working --ds-chart-1 / weekend --ds-chart-5, dashed ReferenceLine '--ds-chart-3' labelled 'Trung bình ngày làm việc: <x>', peak label in day mode and per-bar average labels in weekday mode, tooltip 'Thứ X, dd/mm/yyyy' with Tờ khai/Điểm KPI lines and 'Bấm để mở tờ khai của ngày này', bar click opens declarationsHref of that day, table mode lists only days above zero with per-day links, aria-label, truncated note, legend right text per mode). ReportOverviewView row 3 grid: DailyVolumeChart left 2fr + DeclCompositionPanel right 1fr, receives daily series.
- Verify: reportVolumeModel 10 (design 6.4 rows 1-7 + extras) + reportDailyVolumeChart 7 = 17 PASS; combined with neighbours 35 PASS; pnpm lint 0 errors (26 warnings baseline); typecheck:frontend clean. Browser probe (.tmp/volumeshots.tmp.mjs): both fill vars used in both modes; --ds-chart-1 vs --ds-chart-5 resolve distinct in light (#0b6591/#64748b), dark (#4aa8d8/#8496a8), high-contrast (#facc15/#34d399). Screenshots opened volume-day-light, volume-weekday-dark, volume-day-high-contrast: bars, dashed average line with label 'Trung bình ngày làm việc: 17,5', peak label 119 on 25/11, weekday fractional labels 12,5 / 29,5 / 0,3, weekend bar visible in green in high-contrast; 0 console errors.
- Decisions: The first probe reported entries 0 because the client reads data.daily while I probed the response top level; the API response shape is { ok, data } and daily lives in data - no server or client fix was needed, the chart already had data (30 entries, 6 non-zero days). Weekday bar labels follow the mockup exactly: integer when whole, one decimal when fractional (0,3) instead of metric formatting. Bars with zero height are not rendered by recharts, so weekend colour proof uses the weekend day with data (21/11 has 1 declaration).
- Left open: nothing
## C5 - cng-uewx.14 - 2026-12-08

- Done: shared/motion.js (useReducedMotion listening to the media query; useEntranceKey with a module-level Set of played keys - once per period key from|to|ruleId, replay on a new period even inside the same mount, never under reduced motion; useCountUp with requestAnimationFrame, ease-out cubic, final value in aria-label and animated text aria-hidden). App.css: report-enter (opacity 0->1, translateY(8px)->none, 300ms --ds-ease-out, staggered 0/50/100/150/200ms via --report-enter-delay) and report-grow (500ms, transform-origin center), both inside @media (prefers-reduced-motion: no-preference). KeyNumbersStrip counts numbers up (600ms, vi-VN formatting kept, sign and subtext untouched). ReportOverviewView wires the entrance key and stagger into the strip and the four rows; TrendChart/DailyVolumeChart lost their local first-paint logic and take animate (isAnimationActive, duration 500); TeamKpiPanel passes animate into share donuts (report-grow on the SVG), prev bars and the team trend; RankedList bars animate with transform scaleX + transformOrigin left center instead of width.
- Verify: reportMotion 10 (design 12 rows + key-change-inside-one-mount regression) + keyNumbersStrip 16 + trendChart 8 = 34 PASS; combined neighbours (reportDailyVolumeChart, reportOverviewView, reportRankedList, reportTeamShareModel) 70 PASS; pnpm lint 0 errors (26 warnings baseline); typecheck:frontend clean; git grep "transition-all|transition: all" in src/components/reporting prints nothing. Browser probe (.tmp/c5-motionprobe.tmp.mjs, test stack, period 11/2026): reduced-motion emulation -> strip already shows final numbers (369 / 787,0 / +12,5 / 93) 50ms after data arrives; normal motion -> numbers mid-count at data arrival (261 vs final 369) and settled at final values after 1s; 0 page errors.
- Motion pass (kpi-ui-craft section 11 step 2):

| Before | After | Why |
|---|---|---|
| useReducedMotion duplicated inside TrendChart and DailyVolumeChart with local first-paint logic | one shared hook in shared/motion.js, charts take the animate prop | one entrance per period key instead of one per chart mount |
| isAnimationActive={false} hardcoded in the So ky truoc bars | isAnimationActive={animate} animationDuration={500} | spec design 12: bars grow on entrance |
| RankedList bar fill animated width | transform scaleX(0->ratio) with transformOrigin left center, transition transform 400ms | width animation triggers layout every frame; transform stays on the compositor |
| donut segments appear instantly | report-grow 500ms scale(0.85)->1, transform-origin center | scale(0) avoided (motion rule); 0.85 reads as growth, not a pop-in |
| no reduced-motion handling anywhere in reporting | entrance CSS inside no-preference media query; hooks return final values instantly under reduce | verified in the browser: final numbers 50ms after data arrives |
| transition: all | none found (grep empty) | gate of the task |
| duration over 300ms outside dialogs: count-up 600ms, recharts 500ms, grow 500ms, bar transition 400ms | kept as specced | design.md section 12 mandates these numbers; the spec wins over the 300ms skill default; the CSS entrance itself is 300ms |
| animation on things seen 100+ times a day | entrance plays once per period per session (module-level Set), never on tab switches, sorting or hover | replaying on every interaction is exactly the fatigue the rule warns about |
| same enter and exit speed / ease-in / keyboard-triggered animation | no exit animations exist; everything ease-out via --ds-ease-out; donut focus/hover keeps a 150ms opacity state change | nothing to fix |
- Decisions: useEntranceKey decides once per key inside a mount with a ref (not a useState initial) so a period change inside the same mounted overview replays the entrance - the useState version could not, caught by the new regression test. The entrance CSS fade may run while the shell still shows the empty state (the overview renders before data arrives); numbers and charts still animate on data arrival because useCountUp restarts when its target changes and recharts animates data changes, so the visible effect matches the design intent. The strip counts only when the cell value parses as a number; text cells (ty le GP dang phan tram) animate from 0 as well because they parse - counted as intended. Observation for F2, not a C5 defect: the GP cell shows 102,7% on the test stack (licences can exceed declarations because one declaration carries several licences) - the C1 spec defined this ratio, flagging for the acceptance pass.
- Left open: nothing

## D1 — Team detail under the table, with a switcher (R4)

**Done:** StatStrip + DailyComboChart + useReportDetailRows + TeamDetail + TeamSwitcher new; ReportTeamsView rewritten: rows select instead of expanding (aria-selected, accent-soft bg, 3px inset accent bar), detail renders under the table, hint text without selection, "So với kỳ trước" from embedded report.previous.teams; ReportViewer drops the separate previous-period request; buildTeamMiniTrend + TeamMiniTrend removed; rowsLoaded fallback `?? Array.isArray(rows)` because rows are embedded until E1.

**Root-cause fix outside the task file list (decision, justified):** sticky never engaged because both nested `<main class="page-layout__content">` shell elements carry `overflow-y-auto` while never scrolling themselves (the window scrolls — proven by probe: scrollTop stays 0 on both mains, window scrolls 1432). overflow other than visible/clip makes the element the sticky scrollport, so the switcher was trapped in a port that never moves. Fix: one scoped CSS rule in App.css `.page-layout__content:has([data-report-print-root]) { overflow-y: clip }` — clip creates no scrollport so sticky escapes to the window, while overflow-x still computes to auto exactly as before (CSS axis rule), so horizontal behaviour is unchanged. Verified: before fix top -838 at scrollY 1432, after fix top 0, uncovered, in all three themes. top stays 0 per design because measurement showed nothing fixed overlapping the content. PageLayout.tsx NOT touched (shell-wide risk); the scoped rule only applies while the report page is rendered.

**Verify:** 7 test files 86/86 PASS (reportTeamsView, reportingTeamsViewModel, reportTeamDetail, reportTeamSwitcher, reportDailyComboChart, useReportDetailRows, reportStatStrip); pnpm lint 0 errors 26 warnings (baseline); typecheck:frontend clean. Browser probe `.cutover/probe-d1-teams.mjs` at 1440x900 with the declarations disclosure open (detail genuinely long): hint exact text present; selected row aria-selected with accent-soft bg; sticky ok in light/dark/high-contrast (top 0, elementFromPoint hits the switcher itself); switching team via "Tổ sau" changes detail with scrollY 1432→1465 (33px browser scroll-anchoring, not a jump); 0 console errors. Screenshots opened and read in all three themes: selection highlight with left accent bar visible, strip/chart/staff table layout correct, chart column+line convention held, sticky bar readable while stuck over content. Width probe: no horizontal scroll at 1024/768, focus ring visible on Tab at all widths.

**Review protocol (kpi-ui-craft 11):**
- Static/grep gates: no transition-all, no raw palette classes; 3 `focus:outline-none` spots (TeamDetail x2 pagination inputs, TeamSwitcher select) gained `focus-visible:ring-2` with the accent-ring token; ReportTeamsView search input already had focus:ring-2. No `...` in user-facing copy.
- Motion pass: D1 adds no animation — detail render/close is instant by design (data-dense tool, seen many times a day); nothing flagged.
- Browser pass caveat: first table row sits below 220px of content top because the spec'd chrome (tabs, period controls, mode row) occupies the top — approved design, not a defect.
- Pre-existing issue NOT caused by D1 (verified: overview tab also scrolls horizontally at 390px, scrollWidth 506, offenders are shell subhead elements `<p>` description + action buttons in page-layout__subhead): opened bead, out of scope.

**Decisions:** disclosure "Xem n tờ khai chi tiết" state lives inside TeamDetail so switching teams starts it closed — consistent with "loads only after the click"; the 33px scroll shift on team switch is native scroll anchoring preserving the reading position, matches "the page does not jump" intent; `data-testid="team-switcher"` added for probes.

**Left open:** horizontal page scroll at 390px on report pages (pre-existing shell subhead) — bead opened; F2 acceptance should re-check.

## D2 — Staff table, quick filters and dialog (R5) — DANG LAM DO

**Da xong (chua commit):** 3 ham pure trong staffViewModel.js: attachRanks (hang 1-based theo thu tu server, count-only/unassigned rank null), attachTeamAverage (vsTeam phan tram lech so voi trung binh to, null khi <2 nguoi xep hang hoac mean 0, count-only khong tinh vao mean), filterStaffByState (above/below/idle/mac dinh). Test rows 1-8 cua design muc 9: 38/38 xanh trong tests/reportingStaffViewModel.test.js. moves lay tu Map cua buildRankMoves (overview/rankModel.js, da co tu C2). isRankedStaffRow: !countOnly && key !== __unassigned_staff__.

**Con lai:** cot Hang + So voi trung binh to trong bang; loc trang thai URL show + SegmentedControl; search box goi y (tim picker ui/command.tsx + ui/popover.tsx); StaffDetailDialog (header hang+move, Nguoi truoc/sau wrap-around, StatStrip 7 chi so, DailyComboChart, cap thanh so voi trung binh to, 3 tab Doanh nghiep/To khai/Phieu diem, Cot hien thi popover, URL param staff, focus tra ve); ReportStaffView bo import ReportStaffDetailPanel; noi lai ReportViewer.

**Khao sat da xong (khoi doc lai):**
- Picker pattern de tai su dung: src/components/shared/StaffCombobox.tsx (command.tsx + popover.tsx). Ghi nhan day la pattern da chon theo yeu cau design.
- report.previous.staff DA co san trong client (reportingClient normalize), ReportViewer chi can truyen previousStaff={report?.previous?.staff}; mau noi day o ReportOverviewView.jsx:123 (LeadingStaffPanel).
- Chi tiet hien tai DA la AppDialog khong trigger (ReportStaffDetailPanel.jsx 96 dong, boc StaffDetailCard.jsx). Logic khoi phuc focus da co san trong ReportStaffView.jsx (detailOpenerRowRef, searchInputRef, detailDialogWasOpenRef, khoang dong 505-535) — giu nguyen pattern nay cho dialog moi.
- StaffDetailCard.jsx chua bang to khai + bang cong ty + phan trang + export hien tai — tai su dung ben trong tab To khai/Doanh nghiep cua dialog moi.
- Pipeline hien tai trong ReportStaffView: filterStaffRows -> buildStaffRows -> sortRows (staffRows/sortedStaffRows); pipeline moi: buildStaffRows -> attachRanks(rows, moves) voi moves=buildRankMoves(safeStaff, previousStaff) -> attachTeamAverage -> filterStaffByState(show) -> sortRows.
- Cot bang hien tai 8 cot (STAFF_COLUMNS dong 31); cot moi theo design: them Hang (rank + RankMove) dau tien va So voi trung binh to cuoi cung. Sort keys moi: them rank, vsTeam vao STAFF_TABLE_SORT_KEYS.
- URL params q/team/by/sort parse trong ReportViewer.tsx; can them show (parse/serialize trong staffViewModel theo mau parseStaffTeamParam) va staff da co san o selectedStaffKey.
- View hien co SegmentedControl Theo nhan vien/Theo doanh nghiep: design muc 9 noi toggle nay ROI KHOI view nay (chuyen sang section 10 D3) — D2 chi can giu nguyen hien trang, D3 moi tach.

**Tien do them (cung chua commit):** parseStaffShowParam/serializeStaffShow xong (above/below/idle, mac dinh all, serialize all->null); tests 40/40 xanh. LUUY: StaffDetailCard.jsx (535 dong) chua mau cung text-gray-900/bg-gray-50 — khong tai su dung nguyen card vao dialog moi, chi mang logic bang to khai; cot bang To khai trong dialog phai dung token ds-*. Buoc tiep theo de xuat: xay StaffDetailDialog.jsx + tests/reportStaffDetailDialog.test.jsx (file moi, khong pha test hien co) roi moi noi day vao view.

**Tien do them (cung chua commit):** StaffDetailDialog.jsx XONG phan component — 544 dong, 12/12 test xanh trong tests/reportStaffDetailDialog.test.jsx. Hop dong props: staff, rank, move, rankedTotal, comparison ({teamName, person:{decls,kpi,perDecl}, mean:{...}} | null), navigation ({onPrev,onNext} | null - null khi 1 row), declarationsHref, from, to, visibleColumns/onToggleColumnVisibility, detailPageSize* props, canExport/exporting/onExport, onClose, formatInt/formatDecimal. Day la PHAN THAN — vo AppDialog van o ReportStaffView. Trong file co san: buildPersonStripItems (strip 7 o muc 8 cho nguoi, Diem KPI sub = <kpi/decls 2 decimals> diem moi to), ComparisonPanel (3 cap bar, --ds-chart-1 nguoi / --ds-chart-5 trung binh), StaffDeclarationTable (khong cot Nhan vien, phan trang theo preference), AdjustmentRowsTable (Thang/Loai/So luong/Diem/Ghi chu + link ?tab=adjustments), tab reset khi staff.key doi. Tab role=tab trong tablist. LUU Y quan trong: CompanySummaryTable.jsx co 3 cho mau cung gray (component cu, ngoai cong D2 - xu ly D3/E4); test cong mau quet MA NGUON file dialog khong quet cay render. CON LAI cua D2: (1) bang staff them cot Hang (rank+RankMove) va So voi trung binh to; (2) quick filter SegmentedControl show=above/below/idle/all; (3) search suggestion mo dialog + clear box; (4) xoa toggle by + company table khoi staff view, rewrite view=staff&by=company mot lan khi mount (doc design line ~310); (5) thay ReportStaffDetailPanel bang StaffDetailDialog trong AppDialog, navigation prev/next theo rows dang hien thi sau filter+sort, wrap-around, URL staff doi bang replaceState, focus ve row/search box; (6) ReportViewer truyen previousStaff (report.previous.staff), show param, rankMoves tu buildRankMoves(staffList server order, report.previous.staff); rank/vsTeam tinh tren FULL rows truoc filter; (7) cap nhat tests/reportStaffView.test.jsx; (8) gates: 3 test files, lint, typecheck, grep raw palette, anh 3 themes dialog.

**KE HOACH NOI DAY D2 (da khao sat xong ReportStaffView 670 dong — thuc thi theo dung thu tu nay):**

Cau truc ReportStaffView.jsx hien tai: STAFF_COLUMNS (8 cot, dong ~33); SortableHeader; PaginationControls; StaffTable (~dong 245-330, render cot inline trong map, co tfoot Tong); CompanyTable (~330-400); buildTeamOptions; component chinh tu dong 418. Pipeline trong component: teamFilteredStaff=filterStaffRows(safeStaff,{team}); filteredStaff=filterStaffRows(safeStaff,{q:query,team}); staffRows=buildStaffRows(filteredStaff); sortedStaffRows=sortRows(staffRows,effectiveSort); staffPagination=useTablePagination(sortedStaffRows,...). panelStaff chi render khi by==="staff", tim trong filteredStaff. Dialog hien tai o dong 640-662 dung ReportStaffDetailPanel. Toolbar dong 549+: search input (placeholder "Tim nhan vien, MST, cong ty..."), select team, SegmentedControl by, nut Xuat Excel.

Cac buoc noi day (sua ReportStaffView.jsx + staffViewModel.js + ReportViewer.tsx + tests/reportStaffView.test.jsx):
1. ReportViewer.tsx: them state show tu URL (parseStaffShowParam/serializeStaffShow da co trong staffViewModel), truyen xuong show/onShowChange; truyen previousStaff=report?.previous?.staff; them rankMoves=useMemo(buildRankMoves(staff, previousStaff)) — buildRankMoves o overview/rankModel.js. Kiem tra design line ~310 ve rewrite view=staff&by=company mot lan khi mount (company view roi sang D3) — DOC TRUOC KHI SUA.
2. View: nhan them props show, onShowChange, rankMoves, previousStaff (khong can), from, to (cho suffix dialog).
3. Pipeline moi: fullRows=buildStaffRows(filterStaffRows(safeStaff,{team})) KHONG q; gan rank+move bang attachRanks(fullRows, rankMoves); gan vsTeam bang attachTeamAverage; roi moi loc q bang filterStaffRows-like tren rows da gan (hoac loc truoc bang q roi attach — KIEM CHUNG bang spec: rank/vsTeam la thong ke population nen tinh tren full rows TRUOC khi loc q/show — attachX tinh tren population, filter chi an/hien). Thu tu dung: build rows tu team-filtered staff -> attachRanks -> attachTeamAverage -> filterStaffByState(rows, show) -> loc theo q (ten) -> sort -> paginate. q filter hien tai loc tren staff items (ten/MST/cong ty) — giu nguyen bang cach loc staff items truoc build rows nhu cu nhung attach rank/vsTeam tu population KHONG loc q: cach don gian nhat la build hai lan: population rows (chi loc team) de attach, roi filter theo q+show. attachRanks/attachTeamAverage nhan rows va tra rows moi co rank/move/vsTeam.
4. STAFF_COLUMNS moi: them {key:"rank"} dau tien (render rank + RankMove tu shared/RankMove.jsx, khong sort duoc thi bo sort) va {key:"vsTeam"} cuoi (render phan tram dau +/- hoac —). Luu y tfoot can them 2 td trong tuong ung.
5. Toolbar: placeholder doi thanh "Go hoac chon ten nhan vien…", aria-label "Loc nhanh nhan vien"; them SegmentedControl show voi 4 nut: Tat ca (all), Tren trung binh to (above), Duoi trung binh to (below), Chua co to khai (idle); XOA SegmentedControl by + CompanyTable + buildCompanyRows/filterCompanyRows/COMPANY_TABLE_SORT_KEYS khoi view (company view la D3).
6. Search suggestion: pattern StaffCombobox.tsx (ui/command.tsx + ui/popover.tsx) — go hien danh sach ten nguoi trong bang, chon mo dialog staff=<key> va clear box. Danh sach goi y la nguoi trong bang dang hien thi.
7. Dialog: thay ReportStaffDetailPanel bang StaffDetailDialog trong AppDialog; giu nguyen co che focus-restore hien co; navigation: rows theo sortedStaffRows sau filter+sort (KHONG phan trang — prev/next di qua toan bo danh sach da loc, wrap-around), navigation=null khi sortedStaffRows.length<2; onPrev/onNext goi selectStaffForPanel voi key ke tiep va URL doi qua onSelectStaff (replaceState phia ReportViewer); comparison: tinh mean cua ranked people trong first team cua nguoi do tu population rows (decls/kpi/perDecl trung binh) — null khi vsTeam null hoac countOnly; declarationsHref: tim helper hien co (link trang to khai loc theo nguoi) — kiem tra cach ReportAdjustmentsView hoac trang declarations nhan param nhan vien.
8. XOA import ReportStaffDetailPanel khi xong (design yeu cau ReportStaffView khong con import no).
9. Tests: cap nhat tests/reportStaffView.test.jsx (nhieu test cu se vo vi doi placeholder/xoa by/cot moi — viet lai theo hanh vi moi, khong xoa de chay xanh ma phai cap nhat dung hop dong).
CAY HIEN TAI NHAT QUAN: StaffDetailDialog.jsx + test moi da xanh nhung chua duoc import o dau — an toan tiep tuc tu bat ky diem nao.

**BO SUNG DIEU TRA:** ReportViewer o src/components/ReportViewer.tsx (KHONG phai reporting/). reportUrlState.js co san readReportUrlState/writeReportUrlState — URL state shape {view, range, from, to, staff, teamKey}; quy tac rewrite: view=staff&by=company viet lai MOT LAN khi mount thanh view=companies giu q, sau do by khong bao gio ghi nua (design test row 4). show param can bo sung vao reportUrlState (read/write) chu khong chi staffViewModel. Chuyen view bo staff va team key (da co san trong writeReportUrlState).


## D2 — Bảng nhân viên, lọc nhanh và dialog (đang hoàn tất)

**Đã làm:**
- `staffViewModel.js`: `attachRanks`/`attachTeamAverage`/`filterStaffByState` + parse/serialize `show` (từ phiên trước, 40/40).
- `StaffDetailDialog.jsx` (mới): header tên/tổ/hạng/movement, Người trước/sau, link tờ khai, StatStrip 7 ô, biểu đồ ngày + so sánh trung bình tổ, 3 tab trong + popover Cột hiển thị (12/12).
- `ReportStaffView.jsx`: bảng 10 cột (thêm Hạng + So với trung bình tổ), quick filter `show` 4 nút, search có gợi ý (role listbox/option, chọn gợi ý mở dialog + xoá query), dialog mới thay ReportStaffDetailPanel, điều hướng wrap-around qua `onNavigateStaff`, aria-label dialog "Chi tiết nhân viên: {tên}", trả focus về dòng sau khi đóng.
- `ReportViewer.tsx`: bỏ `staffBy`/chế độ company khỏi staff view; `writeStaffViewParams` còn {q, team, show, sort}; popstate đồng bộ show + staff key; typecheck sạch.
- `tests/reportStaffView.test.jsx` viết lại theo hợp đồng D2: 41/41 xanh (xoá 6 test company-mode, thêm test cột Hạng/vsTeam/show/gợi ý/điều hướng).

**Verify:**
- `pnpm exec vitest run tests/reportStaffView.test.jsx tests/reportingStaffViewModel.test.js tests/reportStaffDetailDialog.test.jsx` → 3 file, 93/93 xanh.
- `pnpm run typecheck:frontend` → sạch.
- `pnpm lint` → 0 lỗi; đã sửa 3 cảnh báo mình thêm (unused from/to trong buildPersonStripItems — xóa nhầm ở destructure component rồi khôi phục; unused within trong test).

**Cạm bẫy ghi nhận:** regex thay thế có thể khớp nhầm vị trí đầu tiên cùng pattern (đã xóa nhầm `from,to` của component thay vì của helper — 25 test đỏ ngay, phát hiện nhờ chạy test liền). Shell cmd.exe không có `tail`; `%http_code%` bị cmd ăn như biến môi trường.

**Còn lại trước khi commit:** probe UI + ảnh dialog 3 giao diện (.cutover/d2-probe.tmp.mjs), xoá scratch .tmp/*.tmp.*, bd:check, commit.

**Probe UI (.cutover/d2-probe.tmp.mjs, viewport 1440×900, kỳ 11/2026):** 16/16 PASS — cột Hạng/vsTeam có mặt, segmented 4 nút không còn "Theo doanh nghiệp", gợi ý search hiện 31 option khi gõ "a", dialog mở đúng, Người sau đổi người trong dialog (Vũ Đức Thắng → Nguyễn Thị Hương), console sạch 0 lỗi. Probe lần đầu bắt được lỗi a11y thật: Radix DialogContent thiếu DialogTitle — đã sửa bằng AppDialogTitle sr-only trong StaffDetailDialog, probe chạy lại xanh. Ảnh 3 giao diện (sáng/tối/tương phản cao) đã mở xem: bố cục đúng design mục 9, màu chart thích ứng từng theme.

**Lint:** 0 lỗi, 26 cảnh báo = nền. **Typecheck frontend:** sạch. **Bead:** cng-0rzf.

**Full suite lần đầu (test:safe:all):** 14 đỏ/6747 ở 3 file — phân loại: (1) `tests/rankedList.test.jsx` 1 đỏ là test lạc hậu từ C5 (RankedList đã chuyển scaleX, test còn assert width) — đã sửa assert transform; (2) `tests/reportViewer.views.test.jsx` 12 đỏ là hợp đồng cũ (chế độ doanh nghiệp, label search cũ, mockPreviousReport riêng) — đã vá theo hợp đồng D2; (3) `tests/e2e.admin-flows.test.jsx` 1 đỏ bấm nút "Theo doanh nghiệp" đã xóa — đã bỏ block chế độ cũ, cập nhật flow popover "Cột hiển thị".

**Bug thật bắt được nhờ test:** rewrite `view=staff&by=company` → `view=companies` chỉ tồn tại trong `writeReportUrlState` nhưng không nơi nào gọi ở mount — `resolveReportView` chỉ nhìn param `view`. Đã sửa: helper `resolveCanonicalReportView` dùng chung cho useState init + popstate, effect mount rewrite URL một lần bằng replaceState (giữ q).

**Hợp đồng deep-link xác nhận:** click dòng nhân viên đưa `staff=<key>` lên URL (deep-link mở thẳng dialog), Escape/đóng gỡ param — test 2.8a đã cập nhật theo hợp đồng này (hợp đồng cũ "không đưa selection lên URL" là của panel cũ, không còn đúng).

## D3 PLAN (ghi truoc khi lam — chong mat ngu canh)

**Contract da thu thap (design muc 10 + 5 + 6.2, tasks D3):**

File moi: companiesViewModel.js, pagination.js, ReportCompaniesView.jsx (trong src/components/reporting/); tests reportCompaniesView.test.jsx, reportCompaniesViewModel.test.js, reportPagination.test.js (trong tests/).
File sua: staffViewModel.js (go company fns), ReportViewer.tsx (wire), tests/reportingStaffViewModel.test.js (chuyen company tests), tests/reportStaffView.test.jsx, tests/overviewCompanies.test.jsx. ReportStaffView.jsx DA SACH company mode tu D2 (da kiem — khong con remnant).

Thu tu theo spec: (1) MOVE buildCompanyRows (staffViewModel.js:188) + filterCompanyRows (:236) + COMPANY_TABLE_SORT_KEYS (:7) + tests SANG companiesViewModel KHONG DOI, chay xanh truoc; (2) viet test design muc 10 roi implement: buildCompanyStrip 2 rows; paginate 6 rows; filter new=1; 2 links; "Mo Gan MST" vang mat voi khach; footer text; doi size -> ve trang 1 + ghi size len URL; (3) D8 redirect test; (4) TopCompanies rows + insight targets mo view nay. Done when: tests xanh + screenshot companies-light.png. Verify: 3 file test + lint + typecheck:frontend. Difficulty: medium.

Test tables:
- buildCompanyStrip: rows (81,false,"A"),(52,false,"B"),(40,false,""),(27,true,"C"),(22,true,"D"),(10,false,"E") total 369 -> count 6, newCount 2, topFiveShare 60.2, withoutStaff 1; empty -> all 0. topFiveShare = 222/369*100 = 60.1626 -> lam tron 1 tp = 60.2 (UI dung dau phay VN: 60,2%).
- paginate: (93,1,50) size 50 page 1 pages 2 start 0 end 50; (93,2,50) page 2 start 50 end 93; (93,9,50) clamp page 2; (93,1,30) size 50; (0,1,25) pages 1 start 0 end 0; (93,1,200) pages 1 start 0 end 93.

View: strip 4 o ("Doanh nghiep co to khai" sub "trong ky", "Moi trong ky" sub "lan dau co to khai", "5 doanh nghiep lon nhat" gia tri "<p>%" sub "so to khai cua ky", "Chua gan nhan vien" sub "doanh nghiep"). Toolbar: search placeholder "Tim ten doanh nghiep hoac MST…", checkbox "Chi doanh nghiep moi" (new=1), nut "Xuat Excel" goi exportCompanySummary({range,rules}) (src/lib/reportExport/summarySheet.js:12, ten file bao-cao-kpi-tong-hop-cong-ty.xlsx). Bang: Doanh nghiep (+badge "moi"), MST monospace, Nhan vien phu trach, To khai, Ty trong (bar + % cua ky), Diem KPI, actions "Xem to khai" declarationsHref({from,to,q:mst}), logged-in them "Mo Gan MST" mstHref({q:mst}); guest KHONG thay Mo Gan MST. Sort trong URL nhu cu. Footer: "Hien thi <start+1> den <end> tren <total> doanh nghiep"; 0 rows: "Khong co doanh nghiep nao khop bo loc"; label "So dong moi trang" + select PAGE_SIZES; "Trang truoc"/"Trang sau" disabled o dau/cuoi; "Trang <page> / <pages>". size+page tren URL; doi search/filter/sort/size -> ve trang 1. PAGE_SIZES = [25,50,100,200].

URL params (muc 5): new=1 bat, mac dinh tat khong ghi; size 25/50/100/200 mac dinh 50 khong ghi; page int tu 1 mac dinh 1 khong ghi.

Wiring hien tai can sua:
- ReportViewer.tsx:1031-1033 placeholder "Dang xay dung" cho companies.
- handleSelectCompanyFromOverview (ReportViewer.tsx:482-485) hien openStaffViewWithParams query=mst -> DOI thanh mo companies view voi q=mst.
- InsightsPanel onOpen -> ReportOverviewView.jsx:147 chi truyen target.view, MAT param new:"1" -> can truyen them params vao URL khi mo view.
- Insights da san target view=companies va view=companies+new=1 (insights.js:84,94).
- TopCompaniesPanel: them link "Xem tat ca <n> doanh nghiep" duoi list -> view companies (design 6.2); rows click mo companies view q=mst.
- writeStaffViewParams pattern o ReportViewer.tsx:103-113 (writeQueryParam tung param); parse helpers o staffViewModel.js:337-381 (parseStaffSortParam/QueryParam/TeamParam/ShowParam).
- Du lieu: buildCompanyRows(rows, companyInsights) — rows la chi tiet staff rows; can kiem shape thuc te luc wire (report.companies.groups ton tai o ReportViewer.tsx:776 dung cho team panel).

D8 redirect DA implement o D2 (resolveCanonicalReportView + mount rewrite, ReportViewer.tsx:116-121,193,368) — D3 chi can test con thieu.


---

## D3 — Companies view (đang chạy, CHƯA COMMIT)

### Đã xong
1. Move company model → `src/components/reporting/companiesViewModel.js` + tests (40/40 xanh)
2. `src/components/reporting/pagination.js` — PAGE_SIZES 25/50/100/200, parse/serialize
3. `buildCompanyStrip` — 4 ô strip (23/23 xanh gộp)
4. `src/components/reporting/ReportCompaniesView.jsx` + 10 test xanh
5. **Nối dây xong** (script `.tmp/d3wire.tmp.py` đã chạy):
   - `useReportViewerActions.js`: thêm `handleExportCompanySummary` (exportCompanySummary range+rules)
   - `ReportViewer.tsx`: state companiesNewOnly/companiesSize/companiesPage parse từ URL (`new`/`size`/`page`); writeCompaniesViewParams + 5 handler (đổi search/filter/sort/size → về trang 1); popstate sync; nhánh companies trong handleReportViewChange (canonical sort theo COMPANY_TABLE_SORT_KEYS, nhận targetParams.new=1 từ insight); handleSelectCompanyFromOverview mở view companies với q=MST; thay placeholder bằng ReportCompaniesView thật (staff=report.staff.list, companyInsights, totalDecls=report.summary?.decls, q dùng chung staffQuery/staffSort state)
   - `ReportOverviewView.jsx`: InsightsPanel onOpen truyền full target (fix bug mất new:"1"); TopCompaniesPanel thêm footer "Xem tất cả N doanh nghiệp" (onViewAll → view companies, totalCount=companyData.companies.length)
   - `TopCompaniesPanel.jsx`: props onViewAll/totalCount + nút footer theo pattern LeadingStaffPanel
6. Vá 2 test lạc hậu trong tests/reportViewer.views.test.jsx (click công ty → companies view) — 37/37 xanh
7. Test liên quan: 78/78 xanh (overviewCompanies, reportViewer.views, reportCompaniesView, overviewMath/leadingStaff)
8. Typecheck frontend sạch; lint 0 lỗi (đã gỡ cảnh báo unused `within` trong test mới)

### Phát hiện quan trọng — F5/reload reset param là CHỦ ĐÍCH (không phải bug D3)
- Probe phát hiện: sau reload, `size`/`page`/`q`/`sort`/`new` biến mất khỏi URL.
- Nguyên nhân gốc: `src/App.tsx` mount áp "Nhớ trạng thái trang" — `planTabShellWrite` (src/lib/appShellNavigation.ts:536) khi firstLoad+reload chỉ giữ pickRememberedParams (view, range, flags, state…); ô tìm kiếm/trang số/panel KHÔNG nhớ — comment: "F5 khi tắt → về mặc định; bật → khôi phục tab con + lọc nhanh đã nhớ" (Lan chốt 2026-12-07).
- Áp dụng cho MỌI view (staff mất q/sort y hệt) — không phải hồi quy. Deep-link mở mới đúng hoàn toàn (đã chứng minh size=25&page=2 → select 25, Trang 2/4).
- Probe đã sửa: kiểm deep-link navigation thay reload. **CÂU HỎI MỞ cho Lan**: có muốn F5 giữ nguyên q/sort/page/size không? (hiện tại F5 reset là thiết kế shell).

### Còn lại để xong D3
1. Probe chạy xong → xem ảnh `.tmp/d3-shots/companies-light.png` bằng mắt
2. Xoá scratch `.tmp/*.tmp.*` trước commit
3. `pnpm test:safe:all` (full suite, bắt buộc trước commit thay đổi rộng)
4. `pnpm lint` lần cuối + bd:check
5. Cập nhật `.kiro/specs/report-page-upgrade/progress.md` + tick tasks.md D3 + bead
6. Commit (message tiếng Việt không dấu theo style)
7. Kill servers `.cutover` sau khi xong (hoặc để lại nếu tiếp tục E1)

### Kết quả cuối D3 (hoàn thành)
- **Commit `326a3ed`** — 16 file, +1120/−179: `feat(report): D3 view Theo doanh nghiep voi phan trang tren URL`
- Full suite `pnpm test:safe:all`: server 2264 PASS; frontend 4215/4216 — lỗi duy nhất reportInsightsPanel (lạc hậu theo hợp đồng onOpen full target) đã vá và xác nhận xanh riêng 4/4; rest 293 PASS. Lint 0 lỗi; typecheck:frontend exit 0.
- Probe trình duyệt ALL PASS (24 check): strip 4 ô, toolbar search+checkbox+export, bảng 6 cột đúng thứ tự, phân trang footer, q/new/size/page lên URL, đổi filter về trang 1, deep-link size=25&page=2 đúng select+trang. Ảnh `.tmp/d3-shots/companies-light.png` đã mở xem bằng mắt — đúng thiết kế (badge "mới", MST monospace, bar tỷ trọng+%, KPI giảm dần, actions đủ, footer "Hiển thị 1 đến 25 trên 94 doanh nghiệp", Trang 1/4).
- Beads cng-h3wc + cng-bwqh đã đóng. tasks.md đã tick D3.

## E1 — One request, rows=0 (đang thực hiện)

### Probe TRƯỚC khi sửa (2026-12-10, test stack, `?tab=reports` đã đăng nhập)
```
REPORT-VIEW-REQUESTS: 7
  - rows=(mac dinh) from=2026-12-01 ruleId=rule-v2   (x7 lần y hệt)
```
7 request giống hệt nhau cho cùng (from,to,ruleId) — effect của `useReportViewerReadModel`
chạy lại nhiều lần vì dependency list chứa object đổi identity mỗi render (`rules` được
`setRulesState(loadRules())` tạo mới qua các effect khác của ReportViewer; subscription
storage → `bumpVersion` cũng góp phần). Không có request nào mang `rows` param → server trả
full rows tờ khai (nặng).

### Khảo sát xong
- Server đã hỗ trợ `rows=0` từ A4: `stripDetailRows` chỉ bỏ `rows` khỏi staff/team items,
  GIỮ `companies` aggregate → companiesViewModel fallback qua `staff.companies` vẫn đúng.
- `useReportDetailRows` (D1) đã sẵn sàng fetch lazy `/detail` khi dialog cần rows.
- Client encode: `rows: false` → `rows=0` trên URL (reportingClient.js:809).
- Không ai đọc `previousReport` từ hook ngoài test (ReportViewer đọc `report.previous` từ D1/D2)
  → xóa được `includePreviousPeriod`/`previousReport`/`computePreviousWindow` không vỡ ai.
- `useMonthStats.js:37` gọi không rows param → thêm `rows: false`.

### Kế hoạch (design mục 13)
1. Test mới hợp đồng E1 trong tests/useReportViewerReadModel.test.jsx:
   rows:false trong mọi call; rules object mới cùng nội dung không gây call thêm;
   không previous call; baseline chỉ khi rule khác; xóa 3 test includePreviousPeriod.
2. Implement: rows:false + rules qua ref + deps qua ref + dep list chỉ primitives
   [activeRuleId, from, selectedRuleId, selectedRuleKey, to, version].
3. useMonthStats thêm rows:false.
4. Probe lại → kỳ vọng 1.

### Kết quả probe SAU khi sửa (đạt hợp đồng)
```
REPORT-VIEW-REQUESTS: 1        (trước: 7)
  - rows=0 from=2026-12-01 ruleId=rule-v2
REQUESTS-AFTER-VIEW-SWITCH: 0  (đổi view teams/staff/companies/overview không tạo request mới)
```

### Chẩn đoán gốc và cấu trúc fix (3 lớp)
1. **Deps object identity** (7→3): `rules`/`deps` đưa qua ref; dep list chỉ primitives
   [activeRuleId, from, selectedRuleId, selectedRuleKey, to, version]. Xóa includePreviousPeriod/
   previousReport/computePreviousWindow — kỳ trước đọc từ report.previous server trả sẵn.
2. **StrictMode double-effect** (3→2 phần nào): `fetchViewModelDeduped` — module-level Map
   key=[from,to,ruleId,rows], request đang bay được share cho mọi caller cùng query.
3. **Version bump nhiễu boot** (2→1): HAI fix bổ trợ —
   a. `storageClient.updateCachedItem`: bỏ notify khi nội dung serialized trùng cache hiện tại
      (test mới trong tests/storageClient.test.js — đúng ngữ nghĩa: write không đổi gì không
      đáng notify; sửa cả nhiễu cho mọi trang khác).
   b. Hook staleness window 1500ms (mô hình React Query): query vừa fetch xong <1.5s không
      refetch khi version bump — chặn nhiễu hydration echo từ server lúc boot. Nút "Tải lại"
      đặt `forceNextFetchRef` nên vẫn fetch thật. Lý do cần (b): light bootstrap không nạp
      heavy keys, lần đầu refreshSharedKeys ghi là NỘI DUNG MỚI thật (cache trống) nên (a)
      không chặn được — nhưng dữ liệu đó echo từ server, fetch boot đã bao phủ.
- `useMonthStats` thêm rows:false + test mới tests/useMonthStats.test.jsx (trước không có test).
- Probe phụ: .cutover/probe-e1-deps.tmp.mjs, .cutover/probe-e1-tabs.tmp.mjs (scratch, gitignored).

### Còn treo khi commit E1
- 1 worker error khi chạy 4 file cùng lúc (60/61 pass) — đang chạy riêng từng file để xác định,
  nghi vấn crash worker do tài nguyên, không phải test đỏ.

E1 commit: 9a820d8 (2026-12-09). Full suite 6779/6780 PASS. Probe: REPORT-VIEW-REQUESTS 1, view-switch 0.

E2 bat dau 2026-12-09 (session tiep theo E1). Trang thai: dang khao sat hien trang. File chinh: reportViewerExportModel.js (169d, shape cu scope/staffList), clientFileExport.js (121d, buildSheet khong preface), ReportViewerExportMenu.tsx (useMemo dataset, chua fetch rows:1). Design 18.1: 9 sheet, dataset moi {range, sheets, csv}, fixture X 8 case. Chua viet gi.

## E2 khao sat xong, chua implement (2026-12-09, handoff cho session moi)

E1 da commit 9a820d8. E2 da khao sat day du — session moi chi can implement theo note nay.

### Hien trang cac file (da doc)
- `src/components/reporting/reportViewerExportModel.js` (169 dong): shape CU
  `buildReportExportDataset({report, scope, staffList, teamList, activeStaff, activeTeam, columnVisibility})`
  -> `{range, summary, detail}`. Helper san co: `toText/toNumber/toValue/buildTable/visibleOptional`,
  `OPTIONAL_SUMMARY_COLUMNS` (items/licenses/co/coLines/licenseCodes), `OPTIONAL_DETAIL_COLUMNS`,
  `buildReportExportFileName(range, ext)` -> `bao-cao-kpi-<dd>-<mm>-<yyyy>-...` (can mo rong slug cho CSV),
  `resolveReportExportBlockReason` (spec: chi check `summary.decls > 0`, bo dataset).
- `src/lib/reportExport/clientFileExport.js` (121 dong): `buildSheet(xlsx, table)` viet header o row 0,
  can them tham so preface (ghi preface rows truoc, 1 dong trong, roi header — header "Tong quan" nam o
  row thu 6 theo test spec); `buildReportWorkbook` dang dung dataset.summary/detail voi ten sheet
  "Tong hop"/"Chi tiet" — doi thanh lap qua `dataset.sheets` theo thu tu; `downloadReportCsv` dung
  `dataset.summary` — doi thanh `dataset.csv.table`; `toExcelDateSerial`, `printReport` giu nguyen.
- `src/components/reporting/ReportViewerExportMenu.tsx`: dataset build bang useMemo luc render.
  Spec moi: bam nut moi fetch model rows:1 DUNG 1 LAN, hien "Dang chuan bi…", loi thi toast
  "Khong xuat duoc vi khong tai duoc du lieu. Thu lai sau."; 3 description moi (design 18.1 cuoi).
  Head line `<p hidden print:block>` doi thanh: "Bao cao KPI · <ten tab> · Ky bao cao: <from> – <to>
  · Bo quy tac: <ten> · In luc dd/mm/yyyy hh:mm".
- ReportViewer.tsx dong ~1006-1018: truyen scope/staffList/teamList/activeStaff/activeTeam — phai doi
  sang view/teamRows/staffRows/companyRows/insights + fetcher rows:1.

### Shape du lieu da xac nhan
- teamRows (buildTeamRows): `{key,name,members,decls,kpi,adjust,total,share,change,countOnly?}` — share = % diem.
  Spec sheet "Theo to doi" can them ty trong TO KHAI — chua co ham buildTeamShares, can tu tinh (% decls).
- staffRows (buildStaffRows + attachRanks + attachTeamAverage): `{key,name,team,teamNames,decls,items,kpi,
  adjust,total,companies,companyNames,countOnly?,rank,move,vsTeam}`.
- companyRows (buildCompanyRows): `{key,cong_ty,mst,staff,decls,kpi,isNew}` (isNew true/false/null).
- trend series entries: `{key,period,decls,kpi,declsPrev,kpiPrev,teams}` (packages/backend-shared/src/reporting/reportingTrend.d.ts).
- daily entries: can doc them `buildDailyVolume` trong overview/ hoac packages/domain/src/reportDaily.js (chua doc).
- adjustments.applied entries: chua doc — xem adjustmentsViewModel.js / reportExport server cu.
- insights: danh sach nhan dinh co text — xem reportInsights build trong Overview (insight objects co field text/copy).

### Spec test (design 18.1) — fixture X
8 case trong tasks.md/design; sheet order: Tong quan, Nhan dinh, Theo to doi, Theo nhan vien, Theo doanh nghiep,
Theo ngay, Xu huong 6 thang, To khai, Phieu diem. Sheet khong co rows thi bo (tru sheet dau).
csv slug: overview/schedule -> tong-quan; teams -> to-doi; staff -> nhan-vien; companies -> doanh-nghiep;
adjustments -> diem-cong-tru. File CSV: `bao-cao-kpi-<slug>-<from>-<to>.csv`.

### Viec con lai cua E2 (theo thu tu)
1. Viet lai tests/reportViewerExportModel.test.js theo fixture X (RED truoc).
2. Viet lai buildReportExportDataset shape moi.
3. clientFileExport: buildSheet preface + workbook theo sheets + csv.table; tests/reportClientFileExport.test.js.
4. Menu: fetch rows:1 on click + ReportViewer wiring (teamRows/staffRows/companyRows can build o ReportViewer
   hoac truyen tu view — de xuat: build lai tu model rows:1 trong menu handler, vi rows:1 fetch moi co staff rows).
   Luu y: dataset can rows to khai cho sheet "To khai" — chi co trong model rows:1.
5. print.css (doc src/print.css hien tai) + head line.
6. Verify browser: xuat xlsx ky 01/11..30/11/2026, doc bang exceljs trong .tmp (xoa sau), PDF tu dark theme.
7. pnpm lint + typecheck + test:safe:all + commit.

---

## E2 — Header export mirrors report (2026-12, HOAN THANH)

### Slice 1-2 (da xanh, chua commit)
- tests/reportViewerExportModel.test.js viet lai: 14/14 GREEN — dataset 9 sheets theo design 18.1.
- src/components/reporting/reportViewerExportModel.js viet lai: buildReportExportDataset(report rows:1, view, teamRows/staffRows/companyRows/insights, columnVisibility, exportedAt) -> { range, sheets[{name, preface?, table}], csv:{slug, table} }; resolveReportExportBlockReason chi kiem summary.decls>0; them formatExportTimestamp (dd/mm/yyyy hh:mm) + buildReportExportRows(model) (pipeline giong view: buildTeamRows/buildStaffRows+attachRanks+attachTeamAverage/buildCompanyRows).
- src/lib/reportExport/clientFileExport.js viet lai: workbook tieu thu dataset.sheets, buildSheet co preface rows, CSV tu dataset.csv.table; giu typed cells, width/autofilter, BOM/CRLF, CSV-injection, printReport. 10/10 GREEN.

### Slice 3 (menu + wiring, da xanh)
- tests/ReportViewerExportMenu.test.tsx viet lai 9 test: 9/9 GREEN (mo ta 3 dinh dang dung design, fetch rows:1 dung 1 lan, ten file slug, head-line print, toast loi fetch, "Dang chuan bi…", block khi decls=0, canExport=false an).
- src/components/reporting/ReportViewerExportMenu.tsx viet lai: props view/columnVisibility/fetchExportReport; bam xuat -> fetch rows:1 -> buildReportExportRows -> dataset -> export; insights build tu report prop (rows-independent); print head line qua flushSync.
- src/components/ReportViewer.tsx: them useCallback + import fetchReportingViewModel; fetchExportReport = fetchReportingViewModel({from,to,ruleId,rows:true},rules); menu props moi (view=activeView).
- tests/reportViewer.views.test.jsx: mock menu cap nhat data-view; bo assertions activeStaff lac hau — 37/37 GREEN.

### Slice 4 (print.css)
- @page margin 12mm -> 10mm; them khoi @media print: redeclare 65 light --ds-* tokens + color-scheme light, an dieu khien tuong tac (tablist/combobox/select-trigger/team-switcher/pagination/input), deep-link in text thuong, thead display table-header-group, break-inside avoid section/overview-block/team-detail, animation/transition none.

### Gates (tat ca xanh tren cay cuoi)
- typecheck:frontend sach (sau cast buildInsights input as never — module JS type hep).
- lint 0 loi; don 4+2 bien chet trong ReportViewer (sortedStaffList/sortedTeamList/activeStaff/activeTeam/filtered*) — views test 37/37 sau don.
- Full suite PASS: 6790/6791 test (1 skip co san), 0 fail.
- PROBE-E2 ALL PASS 9/9 tren trinh duyet that (.cutover/e2-probe-export.mjs): tai trang 0 request rows=1; bam xuat fetch rows=1 dung 1 lan; workbook 9 sheets dung thu tu design; preface Tong quan; ten file xlsx khong slug, csv co slug nhan-vien; print title co slug; head-line dung format "Bao cao KPI · Theo nhan vien · Ky bao cao: ... · Bo quy tac: Rule v2 · In luc dd/mm/yyyy hh:mm"; html co class kpi-report-printing.
- Probe can dang nhap admin (menu an voi guest — canExportReports=false) qua POST /api/v4/auth/login + cookie vao context.

### Canh bao context
- Shell transport an $ + backtick: TUYET DOI khong heredoc noi dung co backtick — viet bang write/edit tool hoac python script.
- Servers test: UI 4180/API 5001 co the dang chay tu D3.
- Khi sang E3: doc design 18.2 (server Excel templates) — da co san trong design.md.


## E3 — Server Excel files in step with the page (2026-12, dang chay, bead cng-ixip)

Callers truoc khi sua: buildSummaryRows va 4 generator chi duoc dung trong reportExport.js (+ reportExport.d.ts khong doi chu ky). Khong test nao ngoai file nay phu thuoc ten sheet cu.

Phat hien khi khao sat: tests/reportExport.test.js la test CLIENT (jsdom), khong co test nao goi generator server. Quyet dinh: viet file moi tests/server-v4/reportExportTemplates.test.js (node env, doc workbook bang exceljs, 11 test) thay vi nhet vao file client. Ghi lai la lech nhe so voi spec.

Da lam (test truoc, RED 9/11 fail dung ly do, sau do GREEN 11/11):
- Hang 1: ten sheet "Nhan vien", "To doi", "Tong hop nhan vien", "Tong hop to doi" (co dau).
- Hang 2: buildSummaryRows co tham so cuoi sourceRows; dong "Tu khai co giay phep" (countLicensedDecls) ngay sau "So giay phep hop le"; STT cac dong sau tang 1 (C/O=8, coLines=9, ma GP=10, dieu chinh tu 11).
- Hang 3: addDailySection — muc "3. Theo ngay trong ky" (STT, Ngay dd/mm/yyyy, Thu, To khai, Diem KPI) chi ngay co to khai; muc chi tiet thanh "4." khi co muc theo ngay, giu "3." khi khong co ky hoac khong ngay nao co to khai.
- Hang 4: allStaff co cot "Hang" sau STT (vi tri trong nhung nguoi khong countOnly, theo thu tu file) va "To khai co giay phep" sau "So GP".
- Hang 5: allTeam co cot "Ty trong diem (%)" sau "Diem KPI" (1 chu so thap phan) va "To khai co giay phep".
- Hang 6: 2 file don them dong phu de "Chi dem so to, khong tinh diem"; 2 file tong hop them cot cuoi "Ghi chu".

Quyet dinh ky thuat (ghi vao bao cao):
- Luoi configureSheet (13 cot A..M) KHONG doi. Bang cong ty cua allTeam da san 14 cot truoc E3 nen tran luoi vi ban da co tien le. Cac bang moi toi 14-15 cot: chi dat do rong 18 cho cot N, O bang widenOverflowColumns trong generator (khong dung configureSheet, khong doi vung gop A:M).
- Hang va Ty trong loai ca "chua gan" (key __unassigned_staff__/__unassigned_team__) khoi xep hang/mau so, khop reportingViewExtras (trang cung loai). Spec chi noi countOnly.
- Cot Ghi chu luon co o 2 file tong hop (bo cuc on dinh), cot "To khai co giay phep" chi co khi cot Số GP dang hien.
- Dong "Khong co du lieu" cua bang nhan vien doi vi tri sang cot Nhan vien (index 2) vi them cot Hang.

### E3 bang chung buoc 3 (POST /api/v4/reporting/exports tren test stack, ky 01/11..30/11/2026, doc lai bang exceljs)

Luu y ha tang: test stack truoc do KHONG co KPI_EXPORT_SIGNATURE_SECRET nen xuat Excel tra 500 "Watermark signing secret not configured". Da them secret ngau nhien dung mot lan vao .cutover/start-api.ps1 (gitignored). POST /exports can header x-csrf-token (cookie kpi_csrf cua login).

```
VIEW status 200 staffItems 24 staffKey vu đuc thang
--- Tổng hợp nhân viên (allStaff) bytes=21874 file=attachment; filename="bao-cao-kpi-nhan-vien-tong-hop.xlsx"; filename*=UTF-8''bao-cao-kpi-nhan-vien-tong-hop.xlsx
sheet: Tổng hợp nhân viên sheets: Tổng hợp nhân viên | ChungThuc
licensed row: ["7","Tờ khai có giấy phép",10,""]
subtitle count-only: false
sections: 1. Tổng quan KPI || 2. Thống kê theo Nhân viên || 3. Tổng hợp theo Công ty
table2 header: ["STT","Hạng","Nhân viên","Tổ đội","Tờ khai","Điểm KPI","Nhập","Xuất","Mục hàng","Số GP","Tờ khai có giấy phép","Tờ khai C/O","Dòng C/O","Mã giấy phép","Ghi chú"]
table2 first row: [1,1,"Vũ Đức Thắng","Tổ 3",52,188.9,36,16,906,3,3,5,88,"KZ01, CZ05",""]
--- Tổng hợp tổ đội (allTeam) bytes=21334 file=attachment; filename="bao-cao-kpi-to-doi-tong-hop.xlsx"; filename*=UTF-8''bao-cao-kpi-to-doi-tong-hop.xlsx
sheet: Tổng hợp tổ đội sheets: Tổng hợp tổ đội | ChungThuc
licensed row: ["7","Tờ khai có giấy phép",10,""]
subtitle count-only: false
sections: 1. Tổng quan KPI || 2. Thống kê theo Tổ đội || 3. Tổng hợp theo Công ty
table2 header: ["STT","Tổ đội","Thành viên","Tờ khai","Điểm KPI","Tỷ trọng điểm (%)","Nhập","Xuất","Mục hàng","Số GP","Tờ khai có giấy phép","Tờ khai C/O","Dòng C/O","Mã giấy phép","Ghi chú"]
table2 first row: [1,"Tổ 3","Vũ Đức Thắng, Đỗ Thị Lan, Dương Hoàng Huy, Nguyễn Phương Thảo, Nguyễn Thế Linh, Nguyễn Thị Thanh, Nguyễn Văn Học",82,305.2,39.9,40,42,1512,3,3,5,88,"KZ01, CZ05",""]
--- Một nhân viên (staff) bytes=16113 file=attachment; filename="bao-cao-kpi-nhan-vien-vu-uc-thang.xlsx"; filename*=UTF-8''bao-cao-kpi-nhan-vien-vu-uc-thang.xlsx
sheet: Nhân viên sheets: Nhân viên | ChungThuc
licensed row: ["7","Tờ khai có giấy phép",3,""]
subtitle count-only: false
sections: 1. Báo cáo tổng quát || 2. Báo cáo tổng hợp theo Công ty || 3. Theo ngày trong kỳ || 4. Báo cáo chi tiết theo Tờ khai
daily first row: [1,"18/11/2026","Thứ Tư",10,14.3]
```


## BUGS Lan bao 2026-12-09 (truoc E4, may Lan bi tat dot ngot giua phien)

Hai loi trong view "Theo nhan vien" (D2), Lan chup man hinh kem theo:

1. O loc to doi cua bang nhan vien hien thi TRUNG LAP 2 dong "Chua gan to doi"
   (danh sach: Tat ca to doi, To 3, To 1, To 2, Chua gan to doi, Quan ly, Chua gan to doi).
2. Dialog chi tiet nhan vien: tab "To khai" va "Phieu diem" hien thi (0) du nhan vien
   co to khai that (vi du Pham Quoc Bao, Nguyen Thi Huong co 74 to). Tab Doanh nghiep
   van dung (24). URL: range=last_month.

Trang thai: CHUA chan doan. Server test stack co the da chet khi may tat dot ngot —
can kiem tra :4180/:5001 truoc khi probe.


## CHAN DOAN 2 BUGS — trang thai luc 14h 2026-12-09 (doc tiep tu day sau compaction)

### BUG 1 — trung lap "Chua gan to doi" trong o loc to doi

Da biet:
- Dropdown o `src/components/reporting/ReportStaffView.jsx` line 426: `teamOptions = buildTeamOptions(teams, safeStaff)` — CHUA DOC buildTeamOptions (khong nam trong staffViewModel.js; tim bang grep "function buildTeamOptions" trong src/components/reporting).
- Filter logic da doc (`src/components/reporting/staffViewModel.js` line 107-126): team value `__unassigned_team__` duoc xu ly rieng — khop staff khong co teamNames hoac teamLabel chuan hoa == "Chưa gán tổ đội".
- Anh chup cua Lan: danh sach hien "Tổ 3, Tổ 1, Tổ 2, Chưa gán tổ đội, Quản lý, Chưa gán tổ đội" — tuc co HAI nguon: mot tu bucket read model `__unassigned_team__`, mot tu teamLabel "Chưa gán tổ đội" cua chinh cac dong staff (hoac nguoc lai). Gia thuyet chinh: buildTeamOptions noi options tu `teams` (read model items, co ca bucket chua gan) + tu distinct teamLabel cua staff rows, khong loai trung.
- BUOC TIEP: doc buildTeamOptions; viet test do truoc (fixture teams co bucket __unassigned_team__ + staff teamLabel "Chưa gán tổ đội" -> options chi co 1 muc); sua; kiem chung probe.

### BUG 2 — tab "To khai" va "Phieu diem" trong dialog nhan vien hien (0)

Da biet:
- `src/components/reporting/StaffDetailDialog.jsx` (>386 dong) CHUA DOC. Line 386: teamLabel fallback "Chưa gán tổ đội".
- Anh chup: chart "Theo ngay trong ky" CO dung lieu (cot hien), tab Doanh nghiep (24) DUNG, nhung tab "Tờ khai (0)" va "Phiếu điểm (0)" SAI voi nhan vien co 74 to khai (Pham Quoc Bao, Nguyen Thi Huong; range=last_month).
- GIA THUYET MANH: E1 doi base read model sang rows:0 -> `staff.rows` rong. Cac phan khac (chart, cong ty) song nho aggregate/lazy fetch rieng, nhung 2 tab nay co the van doc tu staff.rows hoac tu lazy detail rows ma bi mismatch key. Can doc StaffDetailDialog + hook lazy detail (useReportStaffDetail?) de xac minh.
- LUU Y: day co the la HOI QUY do E1 gay ra — uu tien kiem tra dong nay truoc.
- BUOC TIEP: grep "useReportStaffDetail|/reporting/detail|detailRows" trong src/components/reporting; doc cach dialog lay rows cho 2 tab; viet test hoi quy do; sua; probe tren test stack.

### Hanh dong khi tiep tuc
1. Doc progress.md muc nay + task.md handoff.
2. Chan doan xong -> TDD: test do truoc -> fix -> xanh.
3. Verify: test file da sua + lint + typecheck:frontend. Commit chi khi Lan bao (Lan DA YEU CAU sua 2 loi nay trong phien — commit hop ly theo mau truoc).
4. Neu server test stack chet (may tat dot ngot): build lai khong can, chi chay lai `.cutover/start-api.ps1` + UI `.cutover/run-ui.ps1` (port 4180/5001), script health `.cutover/d3-check-health.ps1`.
5. Sau khi xong 2 bugs: bao Lan va hoi tiep tuc E4.

## BUGFIX tiend do (14h40): NGUYEN NHAN GOC da xac nhan 100%
- BUG1: buildTeamOptions (ReportStaffView.jsx:363) khua trung theo key; bucket __unassigned_team__ va teamLabel nhan vien "chua gan to doi" la 2 key khac nhau cung nhan -> FIX: khua theo normalized label.
- BUG2: ReportStaffView chua bao gio noi useReportDetailRows (chi TeamsView noi). Sau E1 rows:0 -> dialog staff.rows luon rong. FIX: noi hook nhu TeamsView, merge rows vao panelStaff cho dialog.
- Test regression da viet (tests/reportStaffView.test.jsx describe moi). RED: test1 dung ly do (2 muc trung). Test2/3 loi TEST-ONLY: describe moi thieu cleanup() trong afterEach -> render cu sot lai -> multiple tables. Dang va.
- Mock reportingClient them vao dau file test: fetchReportingDetailRows vi.fn.
- Endpoint server /api/v4/reporting/detail?scope&key TON TAI (reportingRoutes.ts:36). Hook useReportDetailRows co san, test rieng tests/useReportDetailRows.test.jsx.
- CON LAI: va cleanup -> RED dung -> implement 2 fix -> xanh -> lint/typecheck -> probe that (server :5001 co the chet, chay lai start-api.ps1 + run-ui.ps1) -> commit -> bao Lan -> E4.

## BUGFIX xanh cuc bo (15h00): CA HAI FIX DA XONG
- FIX1: buildTeamOptions khua trung them theo normalized label (ReportStaffView.jsx). Bucket __unassigned_team__ them truoc nen song sot, staffMatchesTeam xu ly rieng key do -> loc dung.
- FIX2: useReportDetailRows noi vao ReportStaffView, dialogStaff = panelStaff + rows tai luoi. Export trong dialog cung nhan dialogStaff (truoc do export chi tiet NV cung trong rows - cung ho loi!).
- TEST: reportStaffView 44/44 xanh; useReportDetailRows+reportViewer.views 43/43 xanh. RED da xac nhan dung ly do truoc khi fix.
- CON LAI: lint+typecheck -> probe that tren test stack (start-api.ps1 + run-ui.ps1, can build server? KHONG - fix thuan frontend, chi can UI) -> commit -> bao Lan -> E4.

## BUGFIX HOAN TAT - probe that ALL PASS (15h20)
Probe tren test stack du lieu that, ky 11/2026:
- PASS filter-khong-trung-chua-gan: dung 1 muc (truoc 2).
- PASS dialog-dem-to-khai-dung: Vu Duc Thang bang 52 to khai, dialog dem 52 (truoc 0); Phieu diem dem 2.
- PASS tab-to-khai-co-du-lieu: 20 dong hien thi (phan trang 20/trang).
- Lint 0 loi, typecheck frontend sach. Fix thuan frontend (1 file + test).
- CON LAI: commit -> bao Lan -> E4 (session moi).

## E5 THIET KE LAI TEMPLATE EXCEL (Lan duyet phuong an B, 15h40 09/12/2026)
- Lan hoi template Excel export da redesign chua sau E3 -> CHUA (spec D16 bat giu bo cuc cu). Lan chon PHUONG AN B: 1 sheet 1 noi dung, sheet Tong quan gon, bang phang 1 header row + freeze + AutoFilter + kieu so chuan, in vua kho.
- Pham vi: 4 file server (staff/team/allStaff/allTeam) trong reportExport.js + lich gui tu dong di qua cung builder. Sheet ChungThuc watermark GIUY NGUYEN. Ten file KHONG doi.
- Quy trinh: (1) dung file mau that bang script rieng (exceljs + du lieu test stack) cho Lan duyet; (2) sau khi duyet -> TDD viet lai builder trong reportExport.js o session moi.
- Bead + test hien co: tests/server-v4/reportExportTemplates.test.js (12 test mo ta cau truc cu, se viet lai).
- CON LAI: tao bead, doc test file de biet chinh xac cot/sections, viet script prototype, xuat 2 file mau (allStaff + staff), bao Lan mo xem.

## E5 implementation (session tiep)
- Test viet truoc: tests/server-v4/reportExportTemplates.test.js viet lai theo thiet ke moi — RED 10/11 fail dung ly do.
- Implement xong trong reportExport.js: helper moi writeOverviewSheet/writeTableSheet/buildOverviewMetrics + 4 generator viet lai; xoa code chet (configureSheet, applyHeader, addSectionTitle, addTableHeader, addDataRows, addDailySection, buildSummaryRows, buildSummaryEntry, withCountOnlyNote, widenOverflowColumns, formatAdjustmentPoints/Quantity).
- LOI SCRIPT da sua: span replacement nuot mat REPORT_GENERATORS — khoi phuc lai, watermark test xanh.
- Verify: reportExportTemplates 11/11 PASS; reportingExportRoutes+Runtime+Service+reportExport 15/15 PASS; server.reportWatermark 3/3 PASS; eslint file sach.
- Backup file goc: .tmp/reportExport.backup.tmp.js (xoa truoc commit).
- CON LAI: typecheck, build server, xuat that tu test stack doi chieu mau, full suite, commit.
## E5 probe that ALL PASS 25/25 + fix Hang trong ky (18h50 09/12/2026)
- Probe xuat that qua endpoint production POST /api/v4/reporting/exports (payload nhe dung nhu client),
  ky 11/2026 du lieu that, ca 4 loai file: allStaff/staff/allTeam/team.
- Ket qua chinh: sheets dung thu tu ["Tổng quan",...], khong tron o, freeze+AutoFilter, ChungThuc nguyen ven,
  filename giu nguyen. So lieu khop trang bao cao: 369 to khai, 7 nhan vien active, Vu Duc Thang 52 to khai /
  189.9 diem sau cong tru / 19 doanh nghiep phuc vu.
- LOI THAT probe bat duoc (unit test bo sot): "Hạng trong kỳ" vang mat trong file nhan vien vi generator chi
  nhan 1 nhan vien, khong the tu xep hang. FIX: reportExportPayloads truyen them staffList (in-memory) vao
  exportPayload kind=staff; generateStaffReport tinh rank bang rankPositions khi co staffList. countOnly/chua-gan
  khong xep hang (dung trang bao cao). Test RED truoc (1 fail dung ly do) -> GREEN 14/14.
- Ket qua sau fix: Hang trong ky "1 / 22" cho Vu Duc Thang — PASS.
- Hieu dung 2 diem probe tuong chung mau thuan: (1) sheet Tờ khai co them dong dieu chinh "Điểm bổ sung" — hanh vi
  ke thua template cu (rows tu read model), giu nguyen; (2) sheet Công ty allStaff la grain cong-ty x nhan-vien
  (128 dong / 96 ten distinct), chi tieu "Số doanh nghiệp"=94 dem theo to khai — nhat quan, khong loi.
- CON LAI: full suite dang chay -> commit -> bao Lan -> E4 (session moi).
## E5 full suite lan 1 bat hoi quy hop dong — da sua, cho suite lan 2 (19h05)
- Suite lan 1: server 2278/2278 PASS, frontend cac lo PASS, nhung FAIL 1 file tests/reportExportPayloads.test.js —
  test deep-equal hop dong exportPayload kind=staff. Day la hoi quy CO CHU DINH: them staffList vao exportPayload.
- Da cap nhat ky vong test them staffList: [staffItem] -> 2/2 PASS. Suite lan 2 dang chay (shell e5suite2,
  log .tmp/e5-fullsuite2.tmp.log).
- BAI HOC: khi doi shape exportPayload phai cap nhat tests/reportExportPayloads.test.js cung luot — test nay deep-equal
  toan bo payload nen bat moi truong them moi.
## E4 don man hinh bao cao cu — thuc thi xong, cho full suite (2026-12-09)
- Da xoa 10 file: 6 component cu (StaffDetailCard, ReportStaffDetailPanel, TeamDetailCard, ReportingStaffSection,
  ReportingTeamSection, ReportingScopeExplorerPanel) + 3 test chi test chung + src/components/ui/chart.tsx (module
  ChartTooltip chet con sot tu B1 — quyet dinh xoa luon vi grep khong ai import).
- Test chartTooltip.test.jsx GIUT LAI: test ReportTooltip thay the, khong phai component cu.
- Go getSegmentedButtonClass (chet), i18n report.notes.excludedLicenses/printExport (chet), state explorer-only
  scope/selectedStaff khoi useReportViewerPreferences + ReportViewer (ghi ma khong ai doc — vestigial).
  selectedTeam GIU LAI vi con dieu khien team mo rong o view moi. Template/pref cu chua scope van doc duoc, bi bo qua.
- useFilterPresets.js co sanitizeScope RIENG cua tinh nang preset to khai — khong lien quan, khong dung.
- Sua test: useReportViewerPreferences (ky vong moi + template cu van an toan), useReportViewerTemplates (fixture),
  reportViewer.views (bo mock/assertion explorer rong, bo test co che da xoa).
- Verify tung phan: 12/12 + 80/80 test PASS, lint 0 loi (26 warning co san), typecheck:frontend sach.
- Grep tong ket SACH: 6 ten component + getSegmentedButtonClass + ChartTooltip + scope/selectedStaff = 0 tham chieu.
- Bead cng-mtl8 + cng-k5xz da dong; backlog da reconcile. FULL SUITE dang chay -> commit -> F1.
- BAI HOC: python3 -c voi chuoi chua backtick bi bash an (command substitution) — lam hong 2 dong backlog phai sua lai.
  Luon viet script vao file .tmp/*.tmp.py roi chay, tuyet doi khong inline chuoi co backtick/$ trong shell.

## F1 nghiem thu cuoi — 13/14 PASS on dinh 2 lan, check 1 FAIL da mo bead cng-jxnc (2026-12-09 ~21h)
- Gates day du: lint 0 loi, typecheck frontend+server sach, test:safe:all PASS 6794/6794 (8 lo, 664 file),
  build:safe PASS. API test stack restart voi build moi nhat.
- Script .cutover/accept-report-page-api.mjs (14 checks, read-only, theo mau accept-team-roster-manager-api):
  chay 2 lan lien tiep deu 13/14 PASS giong het nhau.
- Check 1 FAIL ca 2 lan: rows=0 tra 430.105 bytes vs ngan sach 153.600. rows DA luoc dung (khong rows trong items).
  Trong luong: teams.items 211KB (members long 36KB/team), staff.items 94KB, summary.companies 77KB — cac truong
  cu theo hop dong "cong them" cua design muc 2, KHONG phai loi implementation. Server khong gzip: wire = raw
  (neu nen chi ~35KB, 8%). Median 201ms (check 12 PASS duoi 540ms). Da mo bead cng-jxnc voi 3 huong xu ly.
- Check 14 theo dung y nghia spec nhung ten sheet moi: spec viet truoc E5 ("sheet Tong hop nhan vien"); sau E5
  bang nhan vien nam o sheet "Nhân viên" — check xac nhan sheet do co header "Hạng". Ghi nhan lech co chu dinh.
- So lieu noi bat 2 lan chay: decls 369 khop trend/daily/summary; licenses 10/10; detail vu đuc thang 52+2adj=54
  khop view; strip noStaff/noTeam 24, unreviewed 369, late 0; guest 200/200; row counts 4 bang khong doi.
- CON LAI: bao Lan + don scratch. Epic cng-uewx KHONG dong (con F2/F3 cho model manh hon).

## F1 HOAN THANH 14/14 x2 + phuong an A nen gzip — 2026-12-09 ~21h35
- Lan duyet phuong an A. Implementation: server-v4/src/app/gzip-json-response.ts — middleware nen gzip
  cho JSON lon hon 1KB bang zlib co san cua Node (KHONG them thu vien ngoai). Chi bao res.json nen
  SSE (alerts, text/event-stream) va file xlsx/CSV di qua nguyen ven. Dang ky trong build-v4-app.ts sau cors.
- Test moi tests/server-v4/gzipResponses.test.js: 7/7 PASS — gom do wire bytes that bang raw http
  (nen con <50% ban goc), SSE pass-through, nhi phan nguyen ven, tich hop buildV4App.
- accept-report-page-api.mjs da sua check 1 do wire bytes that (raw http, accept-encoding: gzip)
  thay vi body sau giai nen. Ket qua 2 lan chay lien tiep deu 14/14 PASS:
  wireBytes 34.679-34.680 (8% cua 428.921 uncompressed, duoi ngan sach 153.600); median 233-240ms.
- Bead cng-jxnc DA DONG. E4 + F1 da danh dau [x] trong tasks.md.
- CON LAI: cho full suite xanh -> commit F1+gzip. Sau do F2 (browser acceptance Playwright 14 buoc)
  va F3 (danh gia + dong epic) theo yeu cau moi cua Lan.

## 2026-12-09 ~22h30 — F1 hoan tat: gzip (phuong an A cua Lan) + nghiem thu 14/14 x2
- Lan chon phuong an A cho cng-jxnc (bat nen gzip). Implement gzip-json-response.ts bang zlib built-in cua Node (compression package khong co san trong node_modules; khong them dependency moi). Middleware chan res.json, chi gzip JSON lon, ne SSE (alerts) / xlsx / client khong gui accept-encoding gzip. Dang ky app.use trong build-v4-app.ts.
- TDD: tests/server-v4/gzipResponses.test.js 7/7 xanh (RED dung ly do truoc). Hai loi test ban dau la loi cua test, khong phai implementation: supertest tu them Accept-Encoding: gzip (phai override trong test no-gzip); superagent khong dien .text cho text/event-stream (test SSE doc raw stream).
- Sua script nghiem thu .cutover/accept-report-page-api.mjs: fetch/undici tu giai nen nen do sai byte; them measureWireBytes() dung http.get tho voi accept-encoding: gzip dem byte nen thuc tren duong truyen; makeSession lo cookie jar.
- NGHIEM THU 2 LAN LIEN TIEP 14/14 PASS. So lieu lan 1: wireBytes 34.680 gzip (goc 428.921, ngan sach 153.600 — con 8%); median 233ms; lan 2: 240ms. Cac check khac on dinh nhu truoc.
- Full suite sau khi cham app shell: PASS 6801/6802 (1 skip, 0 fail), 665 file, log .tmp/test-runs/20261209-213400-all. Lint 0 loi, typecheck server sach, build:server-v4 xong, API test stack restart ban gzip tren cong 5001.
- Bead cng-jxnc DA DONG (bd close kem so lieu). backlog + tasks.md (E4, F1 tick [x]) cap nhat.
- Mo ra tiep: F2 nghiem thu trinh duyet 14 buoc — brief chuan bi san .cutover/f2-brief.md. F3 sau F2: dong cng-vz4r neu buoc 5 pass, tick follow-up ui-refresh-2026 2.x, dong epic cng-uewx.

---

## 2026-12-10 — F3: review độc lập + sửa lỗi export nghiêm trọng (đang làm)

### Review độc lập (subagent reviewer)

Review 6 nhóm A–E như người ngoài. Điểm mạnh xác nhận: domain reportPeriods/reportDaily đúng spec; extras tính trước stripDetailRows nên rows=0 vẫn đủ số tổng hợp; fetchViewModelDeduped chống fetch trùng StrictMode; gzip middleware né SSE/xlsx đúng; CSV chống formula injection.

### Phát hiện và xử lý

| # | Mức | Vấn đề | Xử lý |
|---|---|---|---|
| 1 | CAO | Export Excel cộng điều chỉnh hai lần: buildOverviewMetrics lấy stats.kpi (đã gồm điều chỉnh) rồi cộng adjustmentSummary lần nữa — lãnh đạo nhận số cao hơn thực (ví dụ 11 thay vì 8) | ĐÃ SỬA + regression test shape production |
| 2 | CAO | Sheet "Phiếu điểm" client export trống cột Tháng/Điểm trong production: đọc month/totalPoints nhưng shape thật là displayDate/kpi — test cũ dùng fixture tưởng tượng nên xanh giả | ĐÃ SỬA + regression test shape production |
| 3 | thấp | Toast export thiếu `{ prefix: false }` — mọi toast khác có | ĐÃ SỬA |
| 4 | thấp | Dialog nhân viên: cột Ghi chú phiếu điểm hiện references thay vì note người duyệt nhập | ĐÃ SỬA (note, fallback references) |
| 5 | TRUNG | useReportDetailRows không truyền ruleId — /detail chấm theo rule ACTIVE thay vì rule đang chọn | bead cng-kf1r |
| 6 | TRUNG | StaffDetailDialog thiếu loading/error/retry cho lazy rows (lệch spec 13) | bead cng-zba1 |
| 7 | TRUNG | Team mở rộng không ghi URL — copy link mất trạng thái tổ đang mở | bead cng-d1z1 |
| 8 | TRUNG/LỚN | Export server không truyền ruleTimeline — Excel lệch trang khi bộ quy tắc nhiều giai đoạn (pre-existing) | bead cng-h328 |
| 9 | THẤP | Staleness window 1.5s có thể nuốt cập nhật thật sau import | bead cng-696w |
| 10 | THẤP | limit làm summary sai lệch — bẫy caller tương lai | bead cng-k62d |
| 11 | LỚN/hiệu năng | /detail rebuild toàn bộ read model mỗi lần gọi | bead cng-j9pl |
| 12 | LỚN/cấu trúc | ReportViewer.tsx 1175 dòng + 5 file vượt chuẩn | bead cng-sv90 |

### Bài học kiểm chứng

- **Fixture phải theo shape production**: cả hai lỗi CAO đều lọt vì test fixture khớp implementation thay vì khớp shape thật từ read model/reportingClient. Quy tắc mới: fixture export phải comment nguồn shape.
- Ngữ nghĩa chuẩn (khớp StaffDetailDialog): `stats.kpi` = tổng sau cộng trừ; KPI thuần = stats.kpi − điều chỉnh.

### F2 trình duyệt hoàn tất (09/12/2026 ~23h)

Script `.cutover/accept-report-page-browser.mjs` — 14 bước, ổn định qua 2 lần chạy liên tiếp giống hệt nhau. Kết quả: **7 PASS / 7 FAIL**.

PASS: tương phản màu 3 theme (≥8.69), deep link tờ khai đủ 6 loại, xuất Excel/CSV/in (Tổ 3 khớp 82 tờ, Vũ Đức Thắng khớp 52+2), motion đúng quy tắc, khách xem công khai, teams sticky + điều hướng, staff tìm kiếm/lọc/điều hướng.

FAIL — 7 lỗi thật đã bead: cng-2dlu (P1 panel dẫn đầu sập 26px), cng-182o (link chờ duyệt sai tháng), cng-79j9 (schedules fetch trùng), cng-z8u4 (staff param bị xoá khi mở lại link — hồi quy Lan từng báo), cng-2nc6 (scroll ngang mobile 390px), cng-3oxr (page-size mất sau reload), cng-nmdd (bàn phím kẹt vòng — bead có sẵn từ trước, F2 xác nhận còn tồn tại).

Quyết định quan trọng: **cng-vz4r giữ mở** vì bước 5 FAIL (schedules ×2 + detail ×2 — cùng lớp lỗi StrictMode, bead cng-kuij/cng-79j9). **Epic cng-uewx giữ mở** cho tới khi xử lý xong các lỗi F2. Bước 5 đo mọi URL `/api/v4/reporting/` kể cả schedules — khi sửa xong cần chạy lại script xác nhận.

### 2026-12-10 — sửa 6 lỗi F2 + xu hướng 12 tháng → đóng epic cng-uewx

| Bead | Gốc lỗi | Sửa | Bằng chứng |
|---|---|---|---|
| cng-2dlu | `enterProps` spread `className: "report-enter"` sau `className={ROW}` → ghi đè lưới 2 cột ở lần mở đầu mỗi kỳ (animate=true) — cả 4 hàng Tổng quan vỡ, panel dẫn đầu xẹp 26px | gộp class gốc + class hiệu ứng | test reportOverviewView RED→GREEN; F2 bước 11 PASS (panel = xu hướng 364/396px) |
| cng-z8u4 | effect đóng dialog khi chưa tìm thấy người — chạy lúc báo cáo chưa về (danh sách rỗng) nên xoá param staff | chỉ đóng khi danh sách đã tải | test reportStaffView; F2 bước 6 PASS |
| cng-d1z1 | selectedTeam chỉ lấy từ tùy chọn đã lưu, không đọc/ghi URL; effect reset tổ khi danh sách rỗng | đọc team= khi mở, đồng bộ lên URL (replaceState), popstate khôi phục, chặn reset khi chưa tải | test preferences + views; F2 bước 6 PASS |
| cng-182o | adjustmentsHref() không mang tháng; trang phiếu mặc định tháng hiện tại | month của kỳ một tháng + status=pending, dùng chung với view Điểm cộng trừ | test reportLinks/todoRows; F2 bước 3 PASS |
| cng-kuij | pendingRef instance-level bị StrictMode remount đánh lừa; rời tab quay lại tải lại | inflight dedupe module + cache dòng đã tải theo đối tượng báo cáo (WeakMap) | 2 test mới; F2 bước 5 PASS |
| cng-79j9 | schedules gọi 2 lần: StrictMode + bump version hydration echo | inflight dedupe + bỏ qua 1.5s sau khi tải (Tải lại vẫn ép) | test StrictMode; F2 bước 5 PASS |
| cng-vz4r (gốc cuối) | /view thứ hai: selectedRuleId rỗng lúc bộ quy tắc chưa tải → baseline bắn ruleId=rule-v2 | bộ đang xem = bộ áp dụng thì gửi ruleId rỗng (server hiểu rỗng = áp dụng); baseline chỉ khi xem bộ khác; bỏ qua nếu khóa query + version không đổi | test mới; F2 bước 5 PASS ổn định |

Xu hướng 12 tháng (Lan yêu cầu): server `buildReportingTrend(months: 12)` (độ trễ không đổi, median 241ms); nút chọn 6/12 tháng ở biểu đồ (preference `trendMonths`, mặc định 6), cắt chuỗi ở ReportOverviewView cho cả biểu đồ tổ đội; Excel sheet "Xu hướng 12 tháng" đủ 12 dòng; nhãn trợ năng theo số tháng thật.

Kiểm chứng: full suite 6816 PASS (server 2285, frontend 4238, rest 293; 1 skip); typecheck sạch; lint 0 lỗi; API accept 14/14; F2 lượt toàn bộ 11/14 — FAIL còn lại đều có bead (cng-2nc6 chỉ còn tab Tổ đội 390px, cng-nmdd bàn phím, cng-3oxr page-size).

Bài học: (1) spread props sau `className` ghi đè class — gộp tường minh; (2) "chưa thấy item" ≠ "item không tồn tại" khi dữ liệu chưa tải — mọi effect dọn dẹp phải chờ danh sách đã có; (3) bước nghiệm thu trình duyệt phải cô lập khỏi tùy chọn đã lưu của bước trước.

## 2026-12-19 - xu hướng theo tổ cách 2

Lan chọn cách 2: mỗi tổ một ô, cột = tờ khai, đường = điểm KPI. Đồng bộ TrendChart Theo tổ, bảng, TeamKpiPanel Xu hướng, Excel sheet Xu hướng. Tổ count-only vẫn ngoài biểu đồ điểm.

Verify: vitest 104 PASS; lint 0 lỗi; live 4180 1440/1024/768/390 sáng/tối, khách, bảng kéo ngang trên 390.

## 2026-12-20 - bỏ tab Xu hướng trùng ở khối tổ đội

Lan chọn cách 1: khối Điểm KPI theo tổ đội còn Tỷ trọng, Xếp hạng, So kỳ trước. Xu hướng theo tổ chỉ còn ở khối Xu hướng N tháng / Theo tổ. Pref `trend` cũ về `share`.

Verify: test đỏ 4 rồi xanh; 5 file 101 PASS; lint 0 lỗi; live 4180 khối tổ đội 3 nút, Theo tổ vẫn 4 biểu đồ.

## 2026-12-20 - commit cục bộ 9ec357b

Lan bảo commit, không push. Gồm dọn theme, cột trái, bộ lọc tờ khai, dọn Báo cáo, xu hướng theo tổ cách 2, bỏ tab trùng.

Verify: pnpm test:safe:all PASS 724 file, 8108 test, 0 fail, 2 skip; lint 0 lỗi.

## 2026-12-20 - tab Tờ khai hiện số tờ tăng giảm

Lan chọn phương án 1: tab Tờ khai của Nhân viên dẫn đầu hiện số tờ tăng hoặc giảm so với kỳ trước. Tab Điểm KPI vẫn lên xuống hạng. Nhóm chưa gán không có số kỳ trước nên không hiện mũi tên. Người mới tính như kỳ trước 0 tờ.

Verify: test đỏ rồi xanh; 4 file 73 PASS; lint 0 lỗi; live 4180 Mai giảm 180 tờ, tooltip kỳ trước 464, 1440 sáng/tối, 1024/768/390, khách.

## 2026-12-20 - cột Tờ khai tab Theo nhân viên hiện tăng giảm

Lan yêu cầu cột Tờ khai ở tab Theo nhân viên cũng hiện mũi tên tăng giảm số tờ so với kỳ trước. Cột Hạng giữ mũi tên hạng. Chưa gán không hiện mũi tên số tờ.

Verify: test đỏ rồi xanh; 3 file 101 PASS; lint 0 lỗi; live 4180 Mai giảm 180 tờ, 1440 sáng/tối, 1024/768/390, khách.
