# Design: report page upgrade ("Báo cáo KPI")

Read `requirements.md` first. Visual authority: `mockup.html` (open it in a browser, switch the
three themes, click every tab, open a team and a person). Where this file and the mockup differ
on a number, a contract or a sentence, this file wins; where they differ on spacing or placement
that this file does not state, the mockup wins.

Sections: 1 map, 2 view model contract, 3 server, 4 shared UI, 5 URL state, 6 overview,
7 deep links, 8 teams, 9 staff, 10 companies, 11 sub-header, 12 motion, 13 loading rows,
14 copy, 15 clean-up, 16 acceptance, 17 risks, 18 exports.

## 1. Map of the change

| Layer | New | Changed | Deleted (task E4) |
|---|---|---|---|
| `packages/domain/src/` | `reportPeriods.js`, `reportDaily.js` | none (`reportingLegacyMath.js` is frozen, D6) | none |
| `shared/` | `reportPeriods.js`, `reportDaily.js` (one-line re-exports, like `shared/companyInsights.js`) | | |
| `packages/backend-shared/src/reporting/` | `reportingTrend.js`, `reportingViewExtras.js` (each with a `.d.ts`) | `reportingReadModels.js` (add `export` to `groupRowsByMonth`, `createMonthlyRange`), `index.js`, `index.d.ts` | |
| `server-v4/src/modules/reporting/` | | `reportingService.ts`, `reportingController.ts`, `reportingRoutes.ts` | |
| `packages/api-client/src/` | | `reportingClient.js`, `reportingClient.d.ts` | |
| `src/components/reporting/shared/` | `SegmentedControl.jsx`, `ReportTooltip.jsx`, `StatStrip.jsx`, `DailyComboChart.jsx`, `RankMove.jsx`, `motion.js`, `reportLinks.js` | | |
| `src/components/reporting/overview/` | `insights.js`, `InsightsPanel.jsx`, `volumeModel.js`, `DailyVolumeChart.jsx`, `rankModel.js`, `teamShareModel.js` | every panel, `overviewMath.js`, `todoRows.js` | `ChartTooltip.jsx` |
| `src/components/reporting/` | `ReportCompaniesView.jsx`, `companiesViewModel.js`, `StaffDetailDialog.jsx`, `TeamDetail.jsx`, `TeamSwitcher.jsx`, `pagination.js`, `ReportFreshLine.jsx`, `ScoringInfo.jsx`, `reportUrlState.js`, `useReportDetailRows.js` | `ReportViewTabs.jsx`, `reportViews.js`, `ReportOverviewView.jsx`, `ReportTeamsView.jsx`, `ReportStaffView.jsx`, `useReportViewerReadModel.js`, `useReportViewerPreferences.js`, `teamsViewModel.js`, `staffViewModel.js`, `ReportViewerExportMenu.tsx`, `useReportViewerActions.js` | `StaffDetailCard.jsx`, `ReportStaffDetailPanel.jsx`, `TeamDetailCard.jsx`, `ReportingStaffSection.jsx`, `ReportingTeamSection.jsx`, `ReportingScopeExplorerPanel.jsx` |
| `src/components/` | | `ReportViewer.tsx` | |

No migration. No new dependency. No file of this spec over 400 lines; `ReportViewer.tsx`
(1,060 lines today) must end shorter than it starts.

## 2. View model contract (additions only)

`GET /api/v4/reporting/view?from&to&ruleId&rows=0|1` answers what it answers today plus the
fields below. Without the param `rows` (or with `rows=1`) the answer carries the rows as today,
so every other caller keeps working; the report page asks `rows=0` from task E1 on.

```
summary.summary.licensedDecls : integer            // R2.4
summary.daily                 : DailyPoint[]       // the whole period
summary.trend.series          : TrendMonth[]       // REPLACED: six months ending at month(to)
summary.previous              : PreviousSummary | null
summary.ruleMode, summary.rulePeriodsInRange        // exist today; the client must keep them
staff.items[i].daily          : DailyPoint[]
staff.items[i].licensedDecls  : integer
staff.items[i].rowCount       : integer            // declarations of the person, adjustments excluded
staff.items[i].adjustmentMetrics : { totalPoints, entryCount, positive, negative, neutral }
teams.items[i].daily, .licensedDecls, .rowCount, .adjustmentMetrics   // same meaning for a team
staff.items[i].rows, teams.items[i].rows            // absent when rows=0

DailyPoint      = { date: "YYYY-MM-DD", decls: integer, kpi: number }      // kpi rounded to 1 decimal
TrendMonth      = { key: "YYYY-MM", period: "MM/YYYY", decls, kpi, declsPrev: integer|null,
                    kpiPrev: number|null, teams: [{ key, name, kpi, decls }] }   // teams: not count-only
PreviousSummary = { range: { from, to }, summary: { decls, kpi },
                    teams: [{ key, name, kpi, decls }],                     // not count-only
                    staff: [{ key, name, kpi, decls, rank }] }              // ranked people only
```

`GET /api/v4/reporting/detail?from&to&ruleId&scope=staff|team&key=<key>` (task E1, open to guests
like `/view`) answers `{ range, scope, key, rows: Row[] }` with the rows `/view?rows=1` would
carry for that item; an unknown key answers `rows: []`; a `scope` other than the two values
answers 400 with `error.code = "invalid_scope"`.

`adjustmentMetrics` moves to the server because the client computes it from `rows` today
(`toAdjustmentMetrics` in `reportingClient.js`); the rule is unchanged: count rows with
`isAdjustment`; `positive` when `kpi > 0.0001`, `negative` when `kpi < -0.0001`, else `neutral`;
`totalPoints` is the sum of `adjustmentSummary` points exactly as `toAdjustmentTotals` computes
it today. When the server sends `adjustmentMetrics`, the client uses it; otherwise it computes as
today.

## 3. Server

### 3.1 `packages/domain/src/reportPeriods.js` (pure, no clock)

```js
export function previousWindow(from, to)   // -> { from, to } | null
export function trendMonths(to, count = 6) // -> ["YYYY-MM", ...] ascending, [] when `to` is unreadable
export function monthRange(key)            // "2026-02" -> { from: "2026-02-01", to: "2026-02-28" }
export function sameMonthLastYear(key)     // "2026-11" -> "2025-11"
```

`previousWindow`: both dates must match `YYYY-MM-DD` and be real dates with `to >= from`, else
`null`. When `from` is the first day of a month and `to` is the last day of a month (whole
months), the result is the same number of whole months immediately before. Otherwise the result
has the same number of days and ends the day before `from`. Use UTC date arithmetic only.

| # | from | to | result |
|---|---|---|---|
| 1 | 2026-11-01 | 2026-11-30 | 2026-10-01 .. 2026-10-31 |
| 2 | 2026-10-01 | 2026-12-31 | 2026-07-01 .. 2026-09-30 |
| 3 | 2026-03-01 | 2026-03-31 | 2026-02-01 .. 2026-02-28 |
| 4 | 2024-03-01 | 2024-03-31 | 2024-02-01 .. 2024-02-29 |
| 5 | 2026-01-01 | 2026-01-31 | 2025-12-01 .. 2025-12-31 |
| 6 | 2026-11-10 | 2026-11-19 | 2026-10-31 .. 2026-11-09 |
| 7 | 2026-11-01 | 2026-11-15 | 2026-10-17 .. 2026-10-31 |
| 8 | 2026-03-01 | 2026-03-01 | 2026-02-28 .. 2026-02-28 |
| 9 | 2026-11-30 | 2026-11-01 | null |
| 10 | (empty) | 2026-11-30 | null |
| 11 | 2026-02-30 | 2026-03-01 | null |

| # | call | result |
|---|---|---|
| 12 | `trendMonths("2026-11-30")` | 2026-06, 2026-07, 2026-08, 2026-09, 2026-10, 2026-11 |
| 13 | `trendMonths("2026-02-10")` | 2025-09, 2025-10, 2025-11, 2025-12, 2026-01, 2026-02 |
| 14 | `trendMonths("2026-01-15", 3)` | 2025-11, 2025-12, 2026-01 |
| 15 | `trendMonths("")` | (empty array) |
| 16 | `monthRange("2024-02")` | 2024-02-01 .. 2024-02-29 |
| 17 | `monthRange("2026-13")` | `{ from: "", to: "" }` |
| 18 | `sameMonthLastYear("2026-11")` | 2025-11 |

Row 1 changes today's behaviour on purpose: the strip says "so với tháng 10", so the previous
period of a whole month is the whole previous month (today it is 02/10..31/10). After task A1
`computePreviousWindow` of `teamsViewModel.js` returns `previousWindow(from, to)` and its test
moves to the table above.

### 3.2 `packages/domain/src/reportDaily.js` (pure)

```js
export function buildDailySeries(rows, { from, to } = {}) // -> DailyPoint[]
export function countLicensedDecls(rows)                   // -> integer
export function countDeclarationRows(rows)                 // -> integer
```

- A row counts when it is an object, `row.isAdjustment !== true`, and the first 10 characters of
  `row.date` match `YYYY-MM-DD`.
- `buildDailySeries`: one entry per calendar day from `from` to `to` inclusive, ascending, also
  for days without rows. `decls` = counted rows of that day; `kpi` = sum of `Number(row.kpi) || 0`,
  then `Math.round(sum * 10) / 10`. Rows outside the range are ignored. Unreadable range,
  `to < from`, or more than 366 days: `[]`.
- `countLicensedDecls`: counted rows (any date) with `Number(row.licenses) > 0`.
- `countDeclarationRows`: rows that are objects with `isAdjustment !== true` (date not required).

Fixture `D`: `a` 2026-11-01 kpi 0.4 licenses 0; `b` 2026-11-01 kpi 1.2 licenses 2; `c`
2026-11-03 kpi 2 licenses "3"; `d` 2026-11-03 kpi 5 licenses 1 `isAdjustment: true`; `e`
2026-10-31 kpi 1 licenses 0; `f` date "" kpi 1 licenses 1.

| # | call | result |
|---|---|---|
| 1 | `buildDailySeries(D, { from: "2026-11-01", to: "2026-11-03" })` | 01: decls 2, kpi 1.6; 02: decls 0, kpi 0; 03: decls 1, kpi 2 |
| 2 | `buildDailySeries(D, { from: "2026-11-03", to: "2026-11-01" })` | `[]` |
| 3 | `buildDailySeries(D, { from: "2025-01-01", to: "2026-12-31" })` | `[]` (over 366 days) |
| 4 | `buildDailySeries(null, { from: "2026-11-01", to: "2026-11-02" })` | two entries, both decls 0, kpi 0 |
| 5 | `countLicensedDecls(D)` | 2 (`b`, `c`; `d` is an adjustment; `f` has no date) |
| 6 | `countDeclarationRows(D)` | 5 (all but `d`) |

### 3.3 `packages/backend-shared/src/reporting/reportingTrend.js`

```js
export function buildReportingTrend(rowsInput, { roster, rules, ruleTimeline, adjustments, to, months = 6 } = {})
// -> { series: TrendMonth[] }
```

1. `keys = trendMonths(to, months)`; empty: return `{ series: [] }`.
2. `grouped = groupRowsByMonth(rows)` (the exported helper of `reportingReadModels.js`).
3. For each key, `range = monthRange(key)` and
   `report = buildLegacyReportData(grouped.get(key) ?? [], { roster, rules, ruleTimeline, from: range.from, to: range.to, adjustments })`.
   `decls = report.summary.decls`, `kpi = report.summary.kpi`,
   `teams = report.teams.list.filter(t => t.countOnly !== true && t.key !== "__unassigned_team__").map(t => ({ key, name, kpi: t.stats.kpi, decls: t.stats.decls }))`.
4. `prevKey = sameMonthLastYear(key)`. When `grouped` has no rows for `prevKey`:
   `declsPrev = null`, `kpiPrev = null`. Otherwise build the report of that month the same way
   and take its `summary.decls` and `summary.kpi`.
5. `period` is `MM/YYYY`.

The month is computed exactly like the page computes a period that is this month, so the number
of a month equals what the strip shows when that month is selected. At most 12 reports are built.

Fixture `T` (use the roster `M` of `tests/reportTeamTimeline.test.js`: Hà in "Tổ 1"; Sơn in
"Tổ 1" until 2026-11-30, then in "Ban quản lý", a management team; `plainRow` of that file gives
0.4 points per row): r1 2026-09-10 Hà; r2 2026-09-11 Hà; r3 2026-11-15 Sơn; r4 2026-11-16 Hà;
r5 2026-12-02 Sơn; r6 2026-12-03 Hà; r7 2025-11-20 Hà. Call with `to: "2026-12-31"`.

| # | month | decls | kpi | declsPrev | kpiPrev | teams |
|---|---|---|---|---|---|---|
| 1 | 2026-07 | 0 | 0 | null | null | Tổ 1: kpi 0, decls 0 |
| 2 | 2026-08 | 0 | 0 | null | null | Tổ 1: kpi 0, decls 0 |
| 3 | 2026-09 | 2 | 0.8 | null | null | Tổ 1: kpi 0.8, decls 2 |
| 4 | 2026-10 | 0 | 0 | null | null | Tổ 1: kpi 0, decls 0 |
| 5 | 2026-11 | 2 | 0.8 | 1 | 0.4 | Tổ 1: kpi 0.8, decls 2 |
| 6 | 2026-12 | 2 | 0.4 | null | null | Tổ 1: kpi 0.4, decls 1 ("Ban quản lý" absent) |

| # | case | expected |
|---|---|---|
| 7 | `T` plus one approved adjustment `{ month: "2026-11", staffName: "Đặng Thu Hà", totalPoints: 2, quantity: 1, status: "approved" }` | month 2026-11 has `decls` 2 (S6); `kpi` is not asserted |
| 8 | `to: ""` | `{ series: [] }` |
| 9 | `T`, `to: "2026-11-30"`, `months: 2` | two entries, keys 2026-10 and 2026-11 |

### 3.4 `packages/backend-shared/src/reporting/reportingViewExtras.js`

```js
export function attachViewExtras(readModels, { from, to })   // returns a new object, input untouched
export function buildPreviousSummary(rowsInput, { roster, rules, ruleTimeline, adjustments, from, to })
export function stripDetailRows(readModels)                  // returns a new object without rows
export function pickDetailRows(readModels, scope, key)       // -> Row[]
```

`attachViewExtras`: for every staff item and every team item add `daily`
(`buildDailySeries(item.rows, { from, to })`), `licensedDecls`, `rowCount`
(`countDeclarationRows`), `adjustmentMetrics` (section 2). Add `summary.daily` and
`summary.summary.licensedDecls` from the rows of all staff items together (every declaration row
of the period is in exactly one staff item, "Chưa gán" included). `from` and `to` are
`readModels.summary.range.from` and `.to` when present.

`buildPreviousSummary`: `w = previousWindow(from, to)`; `null` when `w` is `null`. Otherwise
`report = buildLegacyReportData(rows, { ...options, from: w.from, to: w.to })` and

- `summary = { decls: report.summary.decls, kpi: report.summary.kpi }`;
- `teams` = teams that are not count-only and not `__unassigned_team__`;
- `staff` = people that are not count-only and not `__unassigned_staff__`, in the order of
  `report.staff.list` (points descending, then declarations descending, then name), each with
  `rank` = position in that filtered list starting at 1.

`pickDetailRows(readModels, "staff" | "team", key)`: the `rows` array of the item with that key,
`[]` when absent.

| # | case | expected |
|---|---|---|
| 1 | `attachViewExtras` on the read models of fixture `T`, period 2026-11-01..2026-11-30 | `summary.daily` has 30 entries; entry 2026-11-15 `{ decls: 1, kpi: 0.4 }`; entry 2026-11-17 `{ decls: 0, kpi: 0 }`; `summary.summary.licensedDecls` 0; staff item Hà: `rowCount` 1, `daily` 30 entries |
| 2 | same, the input object | deep-equal to a clone taken before the call |
| 3 | `buildPreviousSummary(T, { ..., from: "2026-12-01", to: "2026-12-31" })` | `range` 2026-11-01..2026-11-30; `summary` `{ decls: 2, kpi: 0.8 }`; `teams` Tổ 1 kpi 0.8 decls 2; `staff` two entries with kpi 0.4 and ranks 1 and 2 |
| 4 | `buildPreviousSummary(T, { ..., from: "", to: "" })` | `null` |
| 5 | `stripDetailRows` | no staff or team item has the key `rows`; `companies`, `daily`, `stats` unchanged |
| 6 | `pickDetailRows(models, "team", "unknown")` | `[]` |

### 3.5 Service, controller, route (task A4)

- `ReportingQuery` gains `rows?: boolean`. `reportingQuerySchema` accepts `rows` as `"0"` or
  `"1"`; absent or anything else means rows are wanted (today's behaviour).
- `ReportingService.getView`: build the read models as today, then
  `summary.trend.series = buildReportingTrend(snapshot.declarations, { roster, rules, ruleTimeline, adjustments, to: query.to }).series`
  (keep `teamSeries`, `comparison`, `topTeams` as they are), `summary.previous =
  buildPreviousSummary(...)`, then `attachViewExtras`. When rows are not wanted,
  `stripDetailRows` last. Use the same `rules` and `ruleTimeline` values the read models used.
- `ReportingService.getDetail(query, scope, key)`: build the read models for the query and
  return `pickDetailRows`. Route `GET /detail` with `allowPublicViewer`, next to `/view`.
- Tests: `tests/reportingTrend.test.js`, `tests/reportingViewExtras.test.js` (tables above),
  and in `tests/server-v4/reportingService.test.js`: `getView` returns `summary.previous`,
  `summary.daily`, six `trend.series` entries for a period of one month; `rows: false` returns
  no `rows`; `getDetail` returns the rows of one staff key.

### 3.6 `packages/api-client/src/reportingClient.js` (task A5)

This file rebuilds objects field by field and drops what it does not name (it lost `countOnly`
once). Add, with tests in `tests/reportingClient.test.js` for each:

- `toSummary`: `licensedDecls`, `items`.
- `toTrend`: unchanged shape; `series` passes through; add `previous: toPrevious(source)` on
  the view model root as `report.previous` (null when absent) and `report.daily` (array).
- `buildReportingViewModel`: `ruleMode`, `rulePeriodsInRange`.
- `normalizeStaffItem`, `normalizeTeamItem`: `daily`, `licensedDecls`, `rowCount`,
  `adjustmentMetrics` from the server when it is an object, `teamNames` (staff), and
  `rows: undefined` kept distinguishable from `[]`: the item has `rowsLoaded: boolean`
  (`true` when the server sent an array).
- `fetchReportingViewModel(query)` passes `rows` through; new
  `fetchReportingDetailRows({ from, to, ruleId, scope, key })` returns the rows mapped with the
  existing `normalizeDetailRow`.
- `createEmptyReportingViewModel`: the new keys with empty values.

## 4. Shared UI (`src/components/reporting/shared/`)

| Component | Contract |
|---|---|
| `SegmentedControl({ label, options: [{ value, label }], value, onChange, size = "sm" })` | `role="group"` with `aria-label={label}`; each option a `<button aria-pressed>`. Container: border `--ds-border-subtle`, radius 6px, padding 2px. Pressed: background `--ds-surface-muted`, text `--ds-text-primary`, weight 600. Not pressed: text `--ds-text-secondary`, hover background `--ds-surface-muted`. Never the accent colour. Height 28px (`sm`), 44px at widths under 1024px. |
| `ReportTooltipBox({ title, lines })` and `ReportTooltip` (Recharts `content` adapter, same props as today's `ChartTooltip`) | Background `--ds-surface-raised`, border 1px `--ds-border-strong`, radius 8px, shadow `--ds-shadow-lg`, 13px; title `--ds-text-primary` weight 600; lines `--ds-text-secondary`. No inversion, no `dark:` class. Max width 260px. |
| `StatStrip({ items: [{ key, label, value, sub, title, tone }] })` | One bordered strip with dividers (as `KeyNumbersStrip`), labels 12px sentence case, value 18px weight 600 tabular, `sub` 12px muted. `<dl>` semantics. Wraps on narrow widths. |
| `DailyComboChart({ daily, height = 210 })` | Recharts `ComposedChart` with the encoding of the whole page (below): `Bar` `decls` (left axis, `--ds-chart-1`, opacity 0.8) and `Line` `kpi` (right axis, `--ds-chart-3`, 2.5px, no dots). X ticks `dd/mm`. Tooltip: title `Ngày dd/mm/yyyy`, lines `Tờ khai: <integer>` and `Điểm KPI: <1 decimal>`. Legend under the chart: "Tờ khai (cột, trục trái)", "Điểm KPI (đường, trục phải)". Empty `daily` or all zero: the text "Chưa có tờ khai trong kỳ". `role="img"` with `aria-label` "Số tờ khai và điểm KPI theo ngày trong kỳ". Periods over 92 days: show the last 92 days and the note "Hiển thị 92 ngày gần nhất của kỳ". |
| `RankMove({ move })` | `move > 0`: an up triangle icon (Lucide `ChevronUp`, 14px) and the number, colour `--ds-success-text`, `aria-label` "Lên <n> hạng"; `move < 0`: `ChevronDown`, `--ds-destructive`, "Xuống <n> hạng"; `0`: a dash, "Giữ hạng"; `null`: nothing. |
| `reportLinks.js` | The pure builders of section 7. |
| `motion.js` | The hooks of section 12. |

One encoding for the whole page (D9): wherever a chart shows declarations and KPI points
together (`TrendChart`, `DailyComboChart`), declarations are columns on the left axis in
`--ds-chart-1` and KPI points are a line on the right axis in `--ds-chart-3`, with the legend
texts above. Never the other way round.

View tabs (`ReportViewTabs.jsx`): the selected tab uses `bg --ds-nav-active-bg` and
`text --ds-nav-active-text`; nothing else changes. Replace every toggle group of the page
(`TrendChart`, `TeamKpiPanel`, `LeadingStaffPanel`, the display toggle of the teams view,
`getSegmentedButtonClass` users) with `SegmentedControl`, and every tooltip (`ChartTooltip`,
`RankedList`, `TeamMiniTrend`, `title=` attributes that carry numbers) with `ReportTooltip*`.

Contrast table to verify in task B1 (compute with the WCAG formula from the token values of
`src/App.css`; high contrast adds the class `.dark`, so nav tokens are the dark ones):

| Pair | light | dark | high contrast | Needed |
|---|---|---|---|---|
| tab selected: `--ds-nav-active-text` on `--ds-nav-active-bg` | #ffffff on #1c4266 | same | same | at least 4.5 |
| segmented pressed: `--ds-text-primary` on `--ds-surface-muted` | #0f2233 on #e8eef4 | #e6edf3 on #24394e | token values of `themeTokens.js` | at least 4.5 |
| tooltip line: `--ds-text-secondary` on `--ds-surface-raised` | #3c4d5e on #ffffff | #b3c1cf on #142230 | token values | at least 4.5 |

## 5. URL state (`reportUrlState.js`, task B2)

Params of the page, all optional, defaults not written:

| Param | Values | Default | Meaning |
|---|---|---|---|
| `view` | the six view ids | `overview` | view tab |
| `range` | a key of `QUICK_RANGE_OPTIONS` (`src/lib/reports.js`) or `custom` | the stored preference, else the existing default | quick range |
| `from`, `to` | `YYYY-MM-DD` | computed from `range` | written only when `range=custom` |
| `staff` | a staff key | none | the open person dialog (view `staff`) |
| `team` in view `teams` | a team key | none | the expanded team |
| `q`, `team` (view `staff`), `sort`, `display`, `status` | as today | | filters |
| `show` (view `staff`) | `above`, `below`, `idle` | all | quick filter by state (section 9) |
| `new` (view `companies`) | `1` | off | "Chỉ doanh nghiệp mới" |
| `size`, `page` (view `companies`) | `size`: 25, 50, 100, 200; `page`: integer from 1 | 50, 1 | rows a page, page (section 10) |

```js
export function readReportUrlState(search)             // -> { view, range, from, to, staff, teamKey }
export function writeReportUrlState(search, patch)     // -> new search string, other params kept
```

Rules: `range=custom` needs both dates valid and `to >= from`, else the three params are
ignored. On mount the URL wins over `localStorage`; a change of period writes both. Switching
view removes `staff` and the teams `team` key. `view=staff&by=company` is rewritten once on mount
to `view=companies` keeping `q` (D8), then `by` is never written again.

| # | search | result |
|---|---|---|
| 1 | `?tab=reports` | view `overview`, range from preferences |
| 2 | `?tab=reports&view=teams&range=custom&from=2026-11-01&to=2026-11-30` | view `teams`, custom, those dates |
| 3 | `?tab=reports&range=custom&from=2026-11-30&to=2026-11-01` | range from preferences, dates ignored |
| 4 | `?tab=reports&view=staff&by=company&q=samsung` | view `companies`, `q=samsung`, `by` removed from the URL |
| 5 | `writeReportUrlState("?tab=reports&x=1", { view: "companies" })` | `?tab=reports&x=1&view=companies` |
| 6 | `writeReportUrlState("?tab=reports&view=staff&staff=abc", { view: "overview" })` | `?tab=reports` |

`reportViews.js`: `REPORT_VIEWS = ["overview", "teams", "staff", "companies", "adjustments", "schedule"]`,
label of `companies`: "Theo doanh nghiệp".

## 6. Overview

Layout (R3.1). Every row is a grid `minmax(0, 2fr) minmax(0, 1fr)` that becomes one column
under 1024px:

```
strip (5 cells)
[ Xu hướng 6 tháng                  2fr ] [ Nhân viên dẫn đầu   1fr ]
[ Điểm KPI theo tổ đội              2fr ] [ Nhận định trong kỳ  1fr ]
[ Khối lượng theo ngày              2fr ] [ Cơ cấu tờ khai      1fr ]
[ Doanh nghiệp nhiều tờ khai nhất   2fr ] [ Việc cần xử lý      1fr ]
```

Which period a block shows (L8): the title of every block of the period is followed by a muted
caption (`<small>`, 12px, `--ds-text-muted`): "trong kỳ" for "Nhân viên dẫn đầu", "Điểm KPI theo
tổ đội", "Việc cần xử lý", "Khối lượng theo ngày", "Cơ cấu tờ khai"; "trong kỳ dd/mm đến
dd/mm/yyyy" for "Doanh nghiệp nhiều tờ khai nhất". "Xu hướng 6 tháng" has the caption
"<MM/YYYY of the first month> đến <MM/YYYY of the last month>, không đổi theo kỳ đang chọn".
"Nhận định trong kỳ" needs none.

The note block (`SectionSurface` with `report.notes.*`) is removed from the overview (D5).

### 6.1 Strip (`buildStripCells` of `overviewMath.js`)

Input gains `previous` (`report.previous`). Changes: the change of "Tổng tờ khai" and "Điểm KPI"
is `percentChange(summary.X, previous.summary.X)` (today it reads `trend.comparison`); the fifth
cell becomes:

```
key "licensed", label "Tờ khai có giấy phép",
value  = <licensedDecls>            subvalue = "<share>%"   (share = licensedDecls / decls, 1 decimal; absent when decls is 0)
subtext = "<licenses> giấy phép · <co> tờ có C/O"
tooltip = title "Tờ khai có giấy phép"; lines "<licensedDecls> trên <decls> tờ khai",
          "<licenses> giấy phép, <licenseCount> mã khác nhau", "<co> tờ có C/O, <coLines> dòng C/O"
```

"Tổng tờ khai" is a link (section 7, `declarations({ from, to })`). Cells "Điểm cộng trừ" and
"Doanh nghiệp" switch to the views `adjustments` and `companies`.

| # | input | fifth cell |
|---|---|---|
| 1 | decls 369, licensedDecls 8, licenses 10, licenseCount 6, co 20, coLines 129 | value "8", subvalue "2,2%", subtext "10 giấy phép · 20 tờ có C/O" |
| 2 | decls 0, everything 0 | value "0", no subvalue, subtext "0 giấy phép · 0 tờ có C/O" |
| 3 | decls 369 kpi 787, previous decls 347 kpi 731 | "Tổng tờ khai" change "+6,3%", "Điểm KPI" change "+7,7%" |
| 4 | previous null | no change text in either cell |

### 6.2 Trend, leading staff, team panel, top companies

**`TrendChart`** reads `report.trend.series` (six months). Modes (`SegmentedControl`): `all`
"Tờ khai và điểm KPI" (default) and `team` "Theo tổ"; button "Xem dạng bảng".
Lan 2026-12-19: mode `team` shows declarations and KPI together, one chart per team.

- Mode `all` (L11): one `ComposedChart` with the encoding of section 4: `Bar` `decls`, `Line`
  `kpi`, and `Line` `kpiPrev` dashed in `--ds-text-muted` on the right axis (no line through a
  month whose `kpiPrev` is null). Legend: the two texts of section 4 and "Điểm KPI cùng kỳ năm
  trước". `aria-label` "Số tờ khai và điểm KPI 6 tháng gần đây, có điểm KPI cùng kỳ năm trước".
- Mode `team` (Lan chọn cách 2, 2026-12-19): one small combo chart per team that appears in
  any month, ordered like before by last-month points. Grid: one column, two from `md`.
  Each chart: `Bar` `decls` in the team colour `--ds-chart-1..5` on the left axis, `Line`
  `kpi` in `--ds-text-primary` on the right axis. Tooltip of a team-month: title `Tháng MM/YYYY`,
  team name, `Tờ khai: <n>`, `Điểm KPI: <điểm, 1 decimal>`. Legend: "Tờ khai (cột, trục trái)"
  and "Điểm KPI (đường, trục phải)". Count-only teams stay out of these charts, as before.
  Lan 2026-12-20: these team charts appear only here, not again in `TeamKpiPanel`.
- Table: mode `all` columns Tháng, Tờ khai, Điểm KPI, Tờ khai năm trước, Điểm KPI năm trước
  ("—" when null); mode `team`: Tháng and, for each team, `<tên tổ> · Tờ khai` and
  `<tên tổ> · Điểm KPI`.

`overviewMath.js` (the two functions lose their `metric` parameter; rewrite their tests):

```js
export function buildTrendChartRows(series)   // -> [{ period, decls, kpi, declsPrev, kpiPrev, prevMonthKpi }]
// prevMonthKpi = kpi of the entry before, null for the first entry
export function buildTrendTooltipLines(row)   // -> { title: "Tháng <period>", lines: [{ key, text }] }
```

| # | row | lines |
|---|---|---|
| 1 | period "11/2026", decls 369, kpi 787, declsPrev 331, kpiPrev 702, prevMonthKpi 731 | "Tờ khai: 369 (năm trước 331)"; "Điểm KPI: 787,0 (năm trước 702,0)"; "So với tháng trước: +7,7% điểm KPI" |
| 2 | decls 369, kpi 787, declsPrev null, kpiPrev null, prevMonthKpi null | "Tờ khai: 369"; "Điểm KPI: 787,0" |
| 3 | decls 0, kpi 0, prevMonthKpi 0 | "Tờ khai: 0"; "Điểm KPI: 0,0" (no change line: the baseline is 0) |

**`LeadingStaffPanel`** (L9) sits beside the trend. Controls: metric toggle as today; a select
"Số nhân viên hiển thị" with `auto` "Tự động" (default for a user without a stored choice), `5`,
`10`, `20`, `all` "Tất cả" (`topStaffVisibleCount` of `useReportViewerPreferences.js` and its
sanitiser accept these five values). Under the list the link "Xem tất cả <n> nhân viên" (view
`staff`). Each row has `RankMove`. The panel is as tall as the trend panel and never taller; no
JavaScript measures anything:

- At 1024px and above the grid cell is `position: relative` and the panel is
  `position: absolute; inset: 0; display: flex; flex-direction: column`.
- `auto`: the list is `display: flex; flex-direction: column; flex-wrap: wrap;
  align-content: flex-start; overflow: hidden; flex: 1; min-height: 0`; every row is
  `height: 32px; width: 100%; flex: none`. Rows that do not fit wrap into a second column that
  the overflow hides, so no row is ever cut in half. Render at most 30 rows.
- `5`, `10`, `20`, `all`: the list is `flex: 1; min-height: 0; overflow-y: auto`.
- Under 1024px: `auto` gives the list `height: 192px` (six rows); the other values
  `max-height: 320px` with scrolling.

Rank movement (`rankModel.js`):

```js
export function buildRankMoves(staffList, previousStaff) // -> Map<key, number|null>
// current rank: position among staffList entries that are not count-only and not "__unassigned_staff__",
// in the given order (the server order: points desc, declarations desc, name). move = previousRank - currentRank.
// null when the key is absent from previousStaff or previousStaff is not an array.
```

| # | current order | previous ranks | moves |
|---|---|---|---|
| 1 | a, b, c | a:3, b:2, c:1 | a +2, b 0, c −2 |
| 2 | a, b | b:1 | a null, b −1 |
| 3 | a, m (count-only), b | a:1, b:2 | a 0, b 0 (m has no entry) |
| 4 | a | previous `null` | a null |

Declaration change on the Tờ khai ranking (`buildDeclsDeltas`): current declarations minus the
person's previous declarations. A person absent from `previous.staff` counts as 0 last period.
The unassigned bucket has no previous count, so its delta is null and the row shows no arrow.
`previous` not an array: every delta is null. The row uses `CountDelta`: up chevron "Tăng n tờ",
down chevron "Giảm n tờ", zero "Không đổi số tờ". The tooltip adds "Tờ khai kỳ trước: n".
The Điểm KPI ranking keeps `RankMove` and does not show this count.

**`TeamKpiPanel`**: modes `share` (default), `rank`, `prev`; `sanitizeTeamPanelView`
accepts the three values and falls back to `share`. Saved `trend` also falls back to `share`.

- `share` (L12): two donuts side by side, "Điểm KPI" (centre: total points, 1 decimal, caption
  "Tổng điểm") and "Tờ khai" (centre: total declarations, caption "Tổng tờ khai"), and one legend
  table beside them: Tổ đội, Điểm KPI, Tỷ trọng, Tờ khai, Tỷ trọng. Data from `teamShareModel.js`:

```js
export function buildTeamShares(teamList)
// -> { kpiTotal, declTotal, rows: [{ key, name, countOnly, kpi, kpiShare, decls, declShare, colorIndex }] }
```

  Rows: first the teams that are not count-only, by points descending then name (`vi`), with
  `colorIndex` 0, 1, 2, … ; then the count-only teams that have at least one declaration, with
  `colorIndex: null`, `kpi: null`, `kpiShare: null`. `kpiTotal` sums the first group;
  `declTotal` sums the declarations of every row, so it equals the strip (D10). Shares are
  percentages with one decimal (`Math.round(x * 1000) / 10`), 0 when the total is 0. The points
  donut draws the first group; the declarations donut draws every row; a team keeps its colour
  (`--ds-chart-<colorIndex % 5 + 1>`) in both; `colorIndex: null` uses `--ds-border-strong`.
  Count-only rows show "—" in the two point columns and the badge "Quản lý". Hover or focus on a
  legend row or a segment keeps that team at full opacity in both donuts and drops the others to
  0.3 (150ms, opacity only). A row click opens view `teams` with that team selected. Tooltip of a
  segment: team; "Điểm KPI: x" or "Tờ khai: n"; "Tỷ trọng: p%".

| # | teams (name, kpi, decls) | result |
|---|---|---|
| 1 | T3 296.4 139; T1 214.0 98; T2 178.6 80; T4 98.0 40; QL count-only 0 12 | kpiTotal 787, declTotal 369; kpiShare 37.7, 27.2, 22.7, 12.5, null; declShare 37.7, 26.6, 21.7, 10.8, 3.3; colorIndex 0, 1, 2, 3, null |
| 2 | QL count-only with 0 declarations | no row for QL |
| 3 | no team | totals 0, rows `[]` |
| 4 | A 0 0; B 0 0 | shares all 0, two rows in name order |

- `rank`: as today. `prev`:
  per team two bars, "Kỳ này" (`--ds-chart-1`) and "Kỳ trước" (`--ds-chart-5`, opacity 0.6) from
  `report.previous.teams` (a team absent there has 0); tooltip: team, "Kỳ này: x", "Kỳ trước: y",
  "Thay đổi: ±z%" (the third line absent when y is 0).
- Modes `rank` and `prev` never show count-only teams; under the block, when count-only
  teams exist: "<tên>: <n> tờ khai, chỉ đếm số tờ, không tính điểm."

**`TopCompaniesPanel`**: content and its select 5 / 10 / 20 unchanged; caption of L8; under the
list the link "Xem tất cả <companyCount> doanh nghiệp" (view `companies`).

### 6.3 "Nhận định trong kỳ" (`insights.js`, pure)

```js
export function buildInsights({ summary, previous, teams, staff, companyInsights, suffix }) // -> Insight[] (max 5)
// Insight = { id, tone: "up" | "down" | "warn" | "info", text, target?: { view, sort?, new? } }
```

`suffix` is `previousPeriodSuffix(from, to)` ("so với tháng 10" or "so với kỳ trước"). Rules run
in this order; each adds at most one remark; stop at five. Percentages have one decimal and a
comma; a change is `percentChange(current, previous)` and a rule that needs it is skipped when
it is `null`.

| Id | Condition | Text | Tone | Target |
|---|---|---|---|---|
| `decls-change` | `previous` exists and the absolute change of declarations is at least 5 | "Tờ khai tăng <p>% <suffix> (<cur> so với <prev>)." or "Tờ khai giảm …" | up / down | none |
| `team-up` | the team (not count-only) with the largest positive change of points, at least 10, previous points above 0 | "<Tổ> tăng <p>% điểm KPI <suffix>, mạnh nhất trong các tổ." | up | view `teams` |
| `team-down` | the team with the largest negative change, at most −10 | "<Tổ> giảm <p>% điểm KPI <suffix>." | down | view `teams` |
| `idle-staff` | n ≥ 1 people, not count-only, not unassigned, with 0 declarations | "<n> nhân viên chưa có tờ khai trong kỳ." | warn | view `staff`, `sort=decls:asc` |
| `top-company` | the first company of `companyInsights.companies` holds at least 15% of the declarations | "<Tên> chiếm <p>% số tờ khai của kỳ." | info | view `companies` |
| `new-companies` | `newCompanyCount` ≥ 1 | "<n> doanh nghiệp mới trong kỳ." | info | view `companies`, `new=1` |
| `leader` | at least one ranked person with points above 0 | "<Tên> dẫn đầu với <decls> tờ khai, <kpi> điểm KPI." | info | view `staff` |

Ties: the first in the order of the input list. Company names are shown as stored. Numbers use
`vi-VN` formatting (points one decimal).

Fixture `I`: summary decls 369; previous summary decls 347, teams `[T3 251.2, T1 226.5, T2 162.1]`;
teams `[T3 296.4, T1 214.0, T2 178.6, QL count-only 0]`; staff `[Mai 75 tờ 142.5 đ, Huy 0 tờ 0 đ, QLx count-only 0 tờ]`;
companyInsights companies `[{ name: "SAMSUNG", decls: 81 }]`, newCompanyCount 5; suffix "so với tháng 10".

| # | input | expected texts, in order |
|---|---|---|
| 1 | `I` | "Tờ khai tăng 6,3% so với tháng 10 (369 so với 347)."; "T3 tăng 18,0% điểm KPI so với tháng 10, mạnh nhất trong các tổ."; "1 nhân viên chưa có tờ khai trong kỳ."; "SAMSUNG chiếm 22,0% số tờ khai của kỳ."; "5 doanh nghiệp mới trong kỳ." |
| 2 | `I` with previous `null` | "1 nhân viên chưa có tờ khai trong kỳ."; "SAMSUNG chiếm 22,0% số tờ khai của kỳ."; "5 doanh nghiệp mới trong kỳ."; "Mai dẫn đầu với 75 tờ khai, 142,5 điểm KPI." |
| 3 | everything empty | `[]` |
| 4 | `I` with previous decls 360 | no `decls-change` remark (2,5%) |

(T1 falls 5,5%: under the threshold of `team-down`, so row 1 has no such remark.)

### 6.4 "Khối lượng theo ngày" (`volumeModel.js`, pure, and `DailyVolumeChart.jsx`)

A column chart (L10; it replaces the heat map of the first preview, which hid the quantities).

```js
export function buildDailyVolume(daily, metric /* "decls" | "kpi" */)
// -> { bars: [{ date, value, decls, kpi, weekday /* 1 = Thứ Hai .. 7 = Chủ nhật */, weekend }],
//      average: number|null, peak: { date, value }|null, truncated: boolean }
export function buildWeekdayVolume(daily, metric)
// -> [{ weekday, days, total, average }]   always seven entries, Thứ Hai first
```

- Both use the last 92 entries of `daily` (`truncated` true when more were given). The weekday
  comes from the UTC date; `weekend` is Saturday or Sunday.
- `average`: mean of `value` over the bars that are not weekend, one decimal; `null` when there
  is none. `peak`: the bar with the highest `value` above 0 (earliest date on a tie), else `null`.
- `buildWeekdayVolume`: `days` = number of dates of that weekday; `total` = sum of `value`
  (one decimal); `average` = `total / days` with one decimal, 0 when `days` is 0.

Fixture `V`: 2026-11-01 (a Sunday) to 2026-11-08, `decls` 0, 10, 12, 14, 16, 18, 4, 0 and
`kpi` twice the declarations.

| # | call | expected |
|---|---|---|
| 1 | `buildDailyVolume(V, "decls")` | 8 bars; `weekend` true for 01, 07, 08; `weekday` of 02 is 1; `average` 14; `peak` 2026-11-06 with 18; `truncated` false |
| 2 | `buildDailyVolume(V, "kpi")` | `average` 28; `peak` value 36 |
| 3 | `buildWeekdayVolume(V, "decls")` | Thứ Hai days 1 total 10 average 10; Thứ Sáu 18; Thứ Bảy days 1 average 4; Chủ nhật days 2 total 0 average 0 |
| 4 | `buildDailyVolume([], "decls")` | bars `[]`, `average` null, `peak` null |
| 5 | 100 entries | 92 bars, `truncated` true |
| 6 | two working days with value 5 | `peak` is the earlier one |
| 7 | all values 0 on working days | `average` 0, `peak` null |

`DailyVolumeChart`: controls "Theo ngày / Theo thứ", "Tờ khai / Điểm KPI" (`SegmentedControl`)
and the button "Xem dạng bảng".

- "Theo ngày": one bar a day; working days `--ds-chart-1`, weekend `--ds-chart-5`; a dashed
  horizontal line at `average` in `--ds-chart-3` with the label "Trung bình ngày làm việc:
  <1 decimal>"; the value written above the peak bar only; x ticks `dd`. Tooltip: title
  "<Thứ>, dd/mm/yyyy"; "Tờ khai: n"; "Điểm KPI: x"; "Bấm để mở tờ khai của ngày này". A click on
  a bar follows `declarationsHref({ from: date, to: date })`. Legend: "Ngày làm việc", "Cuối
  tuần", "Trung bình ngày làm việc" and, at the right, "Cao nhất: dd/mm với <n> tờ khai" (with
  metric `kpi`: "Cao nhất: dd/mm với <x> điểm KPI"); the last text is absent when `peak` is null.
- "Theo thứ": seven bars T2, T3, T4, T5, T6, T7, CN with the value of `average` written above
  each; same two colours. Tooltip: title "<Thứ>"; "Trung bình <x> tờ khai mỗi ngày" (or "điểm
  KPI"); "<days> ngày trong kỳ, tổng <total>". At the right of the legend: "<Thứ> bận nhất,
  trung bình <x> tờ khai mỗi ngày" (highest `average`, earliest weekday on a tie; absent when
  all are 0).
- "Xem dạng bảng": a table Ngày (a deep link of the day), Thứ, Tờ khai, Điểm KPI for the days
  above zero; this is also the keyboard path to the days.
- `role="img"`, `aria-label` "Số tờ khai theo ngày trong kỳ" (or "Điểm KPI theo ngày trong kỳ").
  `truncated`: the note "Hiển thị 92 ngày gần nhất của kỳ".

### 6.5 "Việc cần xử lý" (`todoRows.js`)

Counts come from `strip` of `GET /api/v4/declarations/page?range=custom&from&to&size=25` (one
request per period, issued by the report page, also for a guest; on failure the panel shows the
rows it can from `report.assignmentCounts` as today) and `report.adjustments.pendingCount`.
`/declarations/imports/alerts` is no longer called by the report.

| Row id | Count | Text | Tone | Link label | Target |
|---|---|---|---|---|---|
| `unassigned-staff` | `strip.noStaff` | Tờ khai chưa gán nhân viên | amber | Gán nhân viên | `declarations({ from, to, flags: "noStaff" })` |
| `unassigned-team` | `strip.noTeam` | Tờ khai chưa gán tổ đội | amber | Gán tổ đội | `declarations({ from, to, flags: "noTeam" })` |
| `unreviewed` | `strip.unreviewed` | Tờ khai chưa rà soát | red | Rà soát | `declarations({ from, to, flags: "unreviewed" })` |
| `late` | `strip.late` | Tờ khai về muộn | amber | Xem tờ khai | `declarations({ from, to, flags: "late" })` |
| `pending-adjustments` | `pendingCount` | Phiếu cộng trừ chờ duyệt | blue | Duyệt phiếu | `?tab=adjustments` |

Rows with 0 are dropped; links only with `can.assign` / `can.reviewAlerts` /
`can.reviewAdjustments` as today (rows `unreviewed` and `late` use `can.reviewAlerts`; without
it they are dropped). Links are real `<a href>`. Rewrite the table of
`tests/reportingTodoRows.test.js` from this table.

## 7. Deep links (`reportLinks.js`, pure)

```js
export function declarationsHref({ from, to, staff, team, q, flags } = {})
export function mstHref({ q } = {})          // "?tab=mst-hq&q=<q>"
export function adjustmentsHref()            // "?tab=adjustments"
export function rulesHref()                  // "?tab=rules"
```

`declarationsHref` builds `?tab=import&importTab=list&range=custom&from=<from>&to=<to>` and
appends, when given and non-empty, `staff` (the display name, as stored on declarations),
`team` (the team name), `q`, `flags`; values are URL-encoded with `URLSearchParams`; when `from`
or `to` is missing, `range`, `from` and `to` are omitted.

| # | call | result |
|---|---|---|
| 1 | `declarationsHref({ from: "2026-11-01", to: "2026-11-30" })` | `?tab=import&importTab=list&range=custom&from=2026-11-01&to=2026-11-30` |
| 2 | same plus `flags: "noStaff"` | row 1 + `&flags=noStaff` |
| 3 | same plus `staff: "Vũ Đức Thắng"` | row 1 + `&staff=V%C5%A9+%C4%90%E1%BB%A9c+Th%E1%BA%AFng` |
| 4 | `declarationsHref({ q: "2300861878" })` | `?tab=import&importTab=list&q=2300861878` |
| 5 | `mstHref({ q: "2300861878" })` | `?tab=mst-hq&q=2300861878` |

Before task B3 check in the code that the tab ids `import`, `mst-hq`, `adjustments` and `rules`
(page "Quy tắc KPI") are still what `src/App.tsx` and `src/components/KPICalculator.tsx` route
(search `tab=` and `TabsContent value=`). Where used: R7.1. A person or team that is count-only links the same
way.

## 8. Teams view (`ReportTeamsView.jsx`, `TeamSwitcher.jsx`, `TeamDetail.jsx`)

The detail no longer opens inside the table (L14): with a long detail between two rows, the
other teams were pushed out of sight and the user had to scroll back to pick another one.

```
[ search ]                                             [ Bảng | Biểu đồ ] [ Xuất Excel tất cả tổ ]
table of teams (unchanged columns; the row of the selected team is highlighted)
--------------------------------------------------------------------------------- sticky bar
Chi tiết tổ [ Tổ 3 | Tổ 1 | Tổ 2 | Tổ 4 | Ban quản lý ] [‹ Tổ trước] [Tổ sau ›]
                                   [Xem 139 tờ khai của tổ] [Xuất Excel tổ này] [Đóng chi tiết]
---------------------------------------------------------------------------------
Tổ 3   Trưởng tổ: Nguyễn Văn Học · 7 nhân viên
StatStrip: Tờ khai | Điểm KPI | Điểm cộng trừ | Tổng điểm | Mục hàng | Giấy phép | C/O
[ Theo ngày trong kỳ: DailyComboChart   3fr ] [ Nhân viên: table  2fr ]
[Xem doanh nghiệp của tổ (n)]  [Xem n tờ khai chi tiết]      <- each opens its table below, loaded on demand
```

- Table: unchanged except "So với kỳ trước" reads `report.previous.teams` (the extra request
  for the previous period is removed). A row is a button: click or Enter selects the team
  (URL `team=<key>`, section 5); the selected row has the background `--ds-accent-soft`, a 3px
  inset bar in `--ds-accent` at its left and `aria-selected="true"`. No row expands.
- `TeamSwitcher` renders only when a team is selected: `position: sticky`, top = the height of
  whatever the shell keeps fixed above the page content (measure it in the browser; 0 when the
  content scrolls under nothing), background `--ds-surface-base`, a hairline under it, `z-index`
  above the detail. Content: the label "Chi tiết tổ"; a `SegmentedControl` with the team names
  in the order of the table (a `<select>` instead when there are more than eight teams);
  buttons "Tổ trước" and "Tổ sau" (Lucide `ChevronLeft` / `ChevronRight`, wrapping round); at the
  right the link "Xem <n> tờ khai của tổ" (`declarationsHref({ from, to, team: name })`), the
  button "Xuất Excel tổ này" and the button "Đóng chi tiết" (removes `team` from the URL).
- Selecting a team from the table calls `scrollIntoView({ block: "nearest" })` on the switcher
  (no smooth scrolling); selecting from the switcher does not scroll.
- Without a selection the text under the table is "Bấm một tổ trong bảng để xem chi tiết ngay
  bên dưới."
- `TeamDetail`: one header line (name, "Trưởng tổ: <tên>" when there is one, "<n> nhân viên"),
  then the strip, the chart with the members table beside it, then the two on-demand tables.

Strip items (values from `team.stats`, `team.adjustmentMetrics`, `team.licensedDecls`):

| Label | Value | Sub |
|---|---|---|
| Tờ khai | `decls` | "<import> nhập · <export> xuất" |
| Điểm KPI | `kpi` (1 decimal) | change against `previous.teams` + suffix, absent without a baseline |
| Điểm cộng trừ | signed `totalPoints` | "<positive> cộng · <negative> trừ" or "Chưa có phiếu" |
| Tổng điểm | the value the table column "Tổng điểm" shows | |
| Mục hàng | `items` | |
| Giấy phép | `licenses` | "<licensedDecls> tờ có giấy phép"; `title` = the licence codes |
| C/O | "<co> tờ" | "<coLines> dòng" |

A count-only team shows "—" for the three point items and the sub "Chỉ đếm số tờ, không tính
điểm" under "Tờ khai". The line "Thành viên: …" is removed. The members table keeps its five
columns and its row click (opens the person, view `staff`). Column visibility and page size
controls move into the on-demand declarations table. `TeamMiniTrend` and `buildTeamMiniTrend`
are removed in favour of `DailyComboChart` with `team.daily`.

## 9. Staff view (`ReportStaffView.jsx`, `StaffDetailDialog.jsx`)

Toolbar (L13): search box with a suggestion list, team select, quick filter by state, "Xuất
Excel".

- Search box, placeholder "Gõ hoặc chọn tên nhân viên…", `aria-label` "Lọc nhanh nhân viên":
  typing filters the table as today (`q`); the box also offers the names of the people of the
  table as suggestions, and picking one opens that person's dialog at once (`staff=<key>`) and
  clears the box. Build it with the searchable picker the app already has (search
  `src/components` for a staff picker built on `ui/command.tsx` and `ui/popover.tsx`; reuse its
  pattern); if there is none, use an `<input list>` with a `<datalist>`.
- Quick filter by state (`SegmentedControl`, URL `show`): "Tất cả" (default), "Trên trung bình
  tổ" (`above`), "Dưới trung bình tổ" (`below`), "Chưa có tờ khai" (`idle`).

Table columns: Hạng (rank + `RankMove`), Nhân viên, Tổ đội, Tờ khai (count + `CountDelta`
against the previous period, Lan 2026-12-20), Mục hàng, Điểm KPI, Cộng
trừ, Tổng điểm, Doanh nghiệp, So với trung bình tổ. The toggle "Theo nhân viên / Theo doanh
nghiệp" and its company table leave this view (section 10). The unassigned bucket shows the
count with no declaration delta.

`staffViewModel.js` additions (pure):

```js
export function attachRanks(rows, moves)        // adds rank (1-based among ranked rows, null for count-only/unassigned) and move
export function attachTeamAverage(rows)         // adds vsTeam: percent difference of the row's kpi from the mean kpi
                                                // of ranked rows with the same first team name; null when the team has
                                                // fewer than 2 ranked people or the mean is 0
export function filterStaffByState(rows, show)  // "above": vsTeam > 0; "below": vsTeam < 0;
                                                // "idle": decls === 0 and rank !== null; anything else: all rows
```

| # | rows (name, team, kpi) | `vsTeam` |
|---|---|---|
| 1 | A T1 120; B T1 80 | A +20, B −20 (mean 100) |
| 2 | C T2 50 (alone) | null |
| 3 | D T3 0; E T3 0 | null, null |
| 4 | F count-only | null, rank null |

| # | rows (name, vsTeam, decls, rank) and `show` | result |
|---|---|---|
| 5 | A +20 5 1; B −20 3 2; C null 0 3; F null 0 null — `above` | A |
| 6 | same — `below` | B |
| 7 | same — `idle` | C (F is count-only: not idle) |
| 8 | same — `""` or `"x"` | A, B, C, F |

Dialog (`AppDialog`, width `min(1120px, 94vw)`, max height 90vh, body scrolls):

```
<Tên>                         [‹ Người trước] [Người sau ›] [Xem n tờ khai] [Xuất Excel] [Đóng]
<Tổ> · Hạng r trên N nhân viên, lên/xuống k hạng <suffix>
StatStrip (the seven items of section 8, for the person; "Điểm KPI" sub: "<kpi/decls, 2 decimals> điểm mỗi tờ")
[ Theo ngày trong kỳ: DailyComboChart 3fr ] [ So với trung bình <tổ>: three pairs of bars 2fr ]
inner tabs: Doanh nghiệp (n) | Tờ khai (n) | Phiếu điểm (n)                         [Cột hiển thị]
```

- "Người trước" / "Người sau": the previous and next person of the rows the table shows now
  (after search, team, state filter and sort), wrapping round; the URL `staff` changes with
  `replaceState`; hidden when the table shows one person.
- "So với trung bình <tổ>": for Tờ khai, Điểm KPI and Điểm mỗi tờ khai, the person's value and
  the mean of the ranked people of the team, two horizontal bars each scaled to the larger of the
  two, with the numbers in text. Hidden when `vsTeam` is null.
- Inner tab "Doanh nghiệp": `CompanySummaryTable` with `staff.companies`. "Tờ khai": the
  declarations table (columns of today's detail table with correct Vietnamese headers: Ngày, Số
  tờ khai, Loại hình, Nhập/Xuất, Mục hàng, Số giấy phép, C/O, Dòng C/O, Mã giấy phép, Điểm KPI,
  MST, Công ty), rows loaded on demand (section 13), paginated with the existing page size
  preference. "Phiếu điểm": the rows with `isAdjustment` (Tháng, Loại, Số lượng, Điểm, Ghi chú)
  and the link "Mở trang Điểm cộng trừ".
- "Cột hiển thị" is a popover with the five checkboxes of today.
- Count-only person: R5.3.
- The dialog key is the URL param `staff`; closing removes it; Escape closes; focus returns to
  the row (or to the search box when the dialog was opened from a suggestion).

## 10. Companies view (`ReportCompaniesView.jsx`, `companiesViewModel.js`, `pagination.js`)

Move `buildCompanyRows`, `filterCompanyRows`, `COMPANY_TABLE_SORT_KEYS` and their tests from
`staffViewModel.js` to `companiesViewModel.js` without changing behaviour, then add:

```js
export function buildCompanyStrip(rows, totalDecls)
// -> { count, newCount, topFiveShare /* percent, 1 decimal, 0 when totalDecls is 0 */, withoutStaff }
```

| # | rows (decls, isNew, staff) and total | result |
|---|---|---|
| 1 | (81, false, "A"), (52, false, "B"), (40, false, ""), (27, true, "C"), (22, true, "D"), (10, false, "E"); total 369 | count 6, newCount 2, topFiveShare 60.2, withoutStaff 1 |
| 2 | no rows, total 0 | all 0 |

Strip: "Doanh nghiệp có tờ khai" (sub "trong kỳ"), "Mới trong kỳ" (sub "lần đầu có tờ khai"),
"5 doanh nghiệp lớn nhất" (value "<p>%", sub "số tờ khai của kỳ"), "Chưa gán nhân viên" (sub
"doanh nghiệp"). Toolbar: search (name or MST, placeholder "Tìm tên doanh nghiệp hoặc MST…"),
checkbox "Chỉ doanh nghiệp mới" (`new=1`), "Xuất Excel" (the existing company export). Table:
Doanh nghiệp (+ badge "mới"), MST (monospace), Nhân viên phụ trách, Tờ khai, Tỷ trọng (bar +
percent of the period's declarations), Điểm KPI, actions "Xem tờ khai"
(`declarationsHref({ from, to, q: mst })`) and, for a logged-in user, "Mở Gán MST"
(`mstHref({ q: mst })`). Sort in the URL as today.

Rows a page (L15), `pagination.js` (pure):

```js
export const PAGE_SIZES = [25, 50, 100, 200];
export function paginate(total, page, size)
// -> { size, page, pages, start /* 0-based index of the first row */, end /* exclusive */ }
// size not in PAGE_SIZES -> 50; pages = max(1, ceil(total / size)); page clamped to 1..pages
```

| # | call | result |
|---|---|---|
| 1 | `paginate(93, 1, 50)` | size 50, page 1, pages 2, start 0, end 50 |
| 2 | `paginate(93, 2, 50)` | page 2, start 50, end 93 |
| 3 | `paginate(93, 9, 50)` | page 2, start 50, end 93 |
| 4 | `paginate(93, 1, 30)` | size 50 |
| 5 | `paginate(0, 1, 25)` | pages 1, start 0, end 0 |
| 6 | `paginate(93, 1, 200)` | pages 1, start 0, end 93 |

Footer under the table: "Hiển thị <start+1> đến <end> trên <total> doanh nghiệp" (with 0 rows:
"Không có doanh nghiệp nào khớp bộ lọc"), the label "Số dòng mỗi trang" with a select of
`PAGE_SIZES`, the buttons "Trang trước" and "Trang sau" (disabled at the ends) and "Trang
<page> / <pages>". `size` and `page` live in the URL (section 5); a change of search, filter,
sort or size goes back to page 1. The same four sizes as the page "Tờ khai".

## 11. Sub-header

```
[tabs]                         Kỳ [select] [from] đến [to] [Tải lại] [Cách tính điểm] [Tuỳ chọn] [Sao chép liên kết] [Xuất báo cáo]
Kỳ đang xem: dd/mm/yyyy đến dd/mm/yyyy. Dữ liệu ECUS cập nhật lúc hh:mm dd/mm/yyyy. Kỳ này có n tờ khai về muộn sau khi tháng đã chốt.
```

- `ReportFreshLine`: the first sentence "Kỳ đang xem: <from> đến <to>." is always shown
  (L8). For the second sentence, for a logged-in user, one call of `GET /api/v4/declarations/sync/status` on
  mount (read `SyncStatusLine.jsx` and `useSyncStatus.js` for the field that holds the time of
  the last finished run and reuse its formatting; no polling here). The third sentence shows
  when `strip.late > 0` (the strip of 6.5), "n tờ khai về muộn" being a deep link with
  `flags=late`. A guest sees the first and the third sentence.
- `ScoringInfo` ("Cách tính điểm"): a popover with "Bộ quy tắc: <tên> <phiên bản>", "Kỳ này áp
  dụng <rulePeriodsInRange> giai đoạn quy tắc" (only when `ruleMode` is `timeline` and the
  number is above 1), "Mã giấy phép loại trừ: <codes or 'không có'>", the sentence of
  `report.notes.kpiCalculation`, and the link "Mở Quy tắc KPI".
- "Sao chép liên kết": copies `location.href`; toast "Đã sao chép liên kết" (`@/shared/toast`,
  `{ prefix: false }`); when the clipboard is unavailable: toast "Không sao chép được. Hãy chép
  địa chỉ trên thanh trình duyệt."

## 12. Motion (`motion.js`, R9, D2)

```js
export function useReducedMotion()                 // move the hook out of TrendChart.jsx
export function useEntranceKey(periodKey)          // -> { animate: boolean, key }
export function useCountUp(target, { duration = 600, decimals = 0, animate })  // -> number to display
```

- `useEntranceKey`: `animate` is true for the first render of the overview after the page module
  loaded, and for the first render after `periodKey` (`from|to|ruleId`) changed and its data
  arrived; false otherwise (switching views and back does not replay) and always false under
  reduced motion. A module-level `Set` of played keys implements it.
- Count-up: `requestAnimationFrame`, ease-out cubic, from 0 to the target; the element carries
  `aria-label` with the final formatted value and the animated text is `aria-hidden`.
- Entrance: the strip and the four rows of section 6 get the class `report-enter` when `animate`; CSS in
  `src/App.css` inside `@media (prefers-reduced-motion: no-preference)`:
  `opacity 0 -> 1` and `translateY(8px) -> none`, 300ms `--ds-ease-out`, delays 0, 50, 100, 150,
  200ms, `animation-fill-mode: both`.
- Charts: Recharts `isAnimationActive={animate}`, `animationDuration={500}`; the donut segments
  and the bars of `prev` mode the same; ranked and share bars use
  `transform: scaleX()` with `transition: transform 400ms var(--ds-ease-out)` (no width
  transition).
- Volume chart: its bars grow like the other charts. Tables: no entrance of their own beyond
  the row they sit in.
- Team expansion and inner tabs: content fades in 200ms (opacity only); no height animation.
- Budget: the last element finishes within 900ms of the data arriving. Input is never blocked.

Tests (`tests/reportMotion.test.jsx`): with `matchMedia` reporting reduced motion,
`useCountUp(369, { animate: true })` returns 369 on the first render; `useEntranceKey("a")`
returns `animate` true once and false on a second mount with the same key; a new key returns
true again.

## 13. Loading rows and export (group E)

- `useReportViewerReadModel`: one `fetchReportingViewModel({ from, to, ruleId, rows: 0 })` per
  `(from, to, ruleId, version)`. Remove the previous-period request (`includePreviousPeriod`,
  `previousReport`) and derive what used it from `report.previous`. The baseline request stays
  only when the selected rule set differs from the active one. The effect must not depend on an
  object whose identity changes on every render: depend on `ruleId` strings and `version`; pass
  `rules` through a ref. Requests of a superseded effect are ignored as today.
- `useReportDetailRows({ from, to, ruleId, version })` (created in task D1) returns
  `{ getRows(scope, item), retry(scope, key) }`: when `item.rowsLoaded` is true it returns
  `item.rows`; otherwise it uses an in-memory cache keyed by `from|to|ruleId|scope|key`, cleared
  when `version` changes: `getRows` returns `{ status: "ready", rows }`, or starts
  `fetchReportingDetailRows` and returns `{ status: "loading" }` until it lands, or
  `{ status: "error" }`, shown as "Không tải được tờ khai. Bấm Thử lại." with the button "Thử
  lại". Until task E1 the model always has rows, so the hook never fetches; from E1 on it does.
- Export of the header menu (section 18.1) needs every row: before building a file it calls
  `fetchReportingViewModel({ from, to, ruleId, rows: 1 })` once (menu item text "Đang chuẩn
  bị…" meanwhile). The four "Xuất Excel" handlers of `useReportViewerActions.js` need no rows:
  they post a small payload to `POST /api/v4/reporting/exports` and the server builds the file
  (section 18.2).
- Other caller of the view model: `src/components/team-roster/useMonthStats.js` reads only
  aggregate numbers; give it `rows: 0` explicitly and run its tests.

## 14. Copy

Every sentence a user sees is in sections 4 to 13 or in this list; do not reword. Loading:
"Đang tải…". Empty overview block: "Chưa có dữ liệu trong kỳ". Empty table: "Không có dòng nào
khớp bộ lọc" with the button "Xoá bộ lọc". Error of the page: "Không tải được báo cáo. Kiểm tra
kết nối rồi bấm Tải lại." Remarks empty: "Chưa có nhận định cho kỳ này". Count-only: "Chỉ đếm số
tờ, không tính điểm". No ALL CAPS, no emoji, `…` as one character, numbers and dates through
`Intl` `vi-VN`, dates `dd/mm/yyyy`.

## 15. Clean-up (task E4)

Delete the files of the "Deleted" column of section 1 with the tests that test only them
(`reportingDetailCards.test.jsx`, `reportingScopeExplorerPanel.test.jsx`,
`reportingScopeSections.test.jsx`; check each test file first: a test that also covers a kept
module is edited, not deleted). Remove `getSegmentedButtonClass` when unused, the `scope` /
`selectedStaff` preferences that only the explorer used, the `report.notes.*` strings no longer
shown, and `focus: "missing-staff"`-style targets. Close bead `cng-mtl8`. `git grep` for each
deleted name must print nothing under `src/` and `tests/`.

## 16. Acceptance

- F1 (executing model): `.cutover/accept-report-page-api.mjs`, API only, on the test stack, with
  the checks of `tasks.md` F1 (shape, six months, declarations without adjustments, size under
  150 KB, detail rows, guest access, strip numbers equal to the declarations page).
- F2, F3 (stronger model, when Lan asks): browser pass in three themes and four widths,
  request count on open, export equality, motion rules, then strengths and weaknesses.

## 17. Risks

| Risk | Mitigation |
|---|---|
| Twelve month reports plus one previous-period report per request make `/view` slower | F1 measures the answer time before and after on the test stack; over 1.5× the time of S7 (357 ms): stop and report, with the option of caching the trend by the freshness key of `reportingService.ts` |
| A field added by the server is dropped by `reportingClient.js` | A5 adds a test per field; F1 checks the page-facing shape through the client |
| An export shows a number the page does not | Both read the same view model fields (18.1) and the same domain helpers (18.2); F1 compares the totals of the files with `/view`; F2 compares cell by cell for one person |
| The server template file is 2,295 lines and feeds scheduled reports | E3 only adds rows, sections and columns through the existing helpers; "Stop if" on any schedule test failing for another reason |
| `previousWindow` of whole months changes "So với kỳ trước" numbers | Intended (3.1 row 1); reported to Lan in the hand-over |
| `licenses` on a row is not the counted number | A2 "Stop if": on the test stack the sum of `licenses` over declaration rows of November differs from `summary.licenses` |

## 18. Exports (R11, L16, D15, D16)

Two paths exist today and both stay:

| Path | Where | What it gives today |
|---|---|---|
| Header menu "Xuất báo cáo" | browser: `reportViewerExportModel.js`, `src/lib/reportExport/clientFileExport.js`, `ReportViewerExportMenu.tsx`, `src/print.css` | Excel with "Tổng hợp" and "Chi tiết"; CSV of "Tổng hợp"; PDF through the print dialog |
| "Xuất Excel" of a person, a team, all people, all teams | server: `packages/backend-shared/src/reporting/reportExport.js` (exceljs), reached by `POST /api/v4/reporting/exports`; also used by scheduled reports | one sheet per file with a form layout: title, "1. Báo cáo tổng quát", "2. Báo cáo tổng hợp theo Công ty", "3. Báo cáo chi tiết theo Tờ khai" |

### 18.1 Header menu

```js
export function buildReportExportDataset({ report, view, teamRows, staffRows, companyRows, insights, columnVisibility, suffix, exportedAt })
// -> { range, sheets: [{ name, preface?: string[][], table }], csv: { slug, table } }
// table = { columns: [{ header, type }], rows } as today. Pure: `exportedAt` ("dd/mm/yyyy hh:mm") is a parameter.
```

`report` is a `rows: 1` model. `teamRows`, `staffRows`, `companyRows` are the rows the views
build (`buildTeamRows`, `buildStaffRows` + `attachRanks` + `attachTeamAverage`,
`buildCompanyRows`), unfiltered and in their default sort. The parameters `scope`,
`activeStaff`, `activeTeam` and the keys `summary`, `detail` of the old dataset are removed
(D15); `resolveReportExportBlockReason` checks `summary.decls > 0` only. Rewrite
`tests/reportViewerExportModel.test.js`, `tests/reportClientFileExport.test.js` and
`tests/ReportViewerExportMenu.test.tsx` for the new shape.

Sheets, in this order; a sheet whose table has no rows is left out, except the first:

| Sheet | Columns (type) | Rows |
|---|---|---|
| Tổng quan | Chỉ tiêu (text), Giá trị (decimal), Kỳ trước (decimal), Thay đổi (%) (decimal) | 11 rows, in order: Tổng tờ khai, Tờ khai nhập, Tờ khai xuất, Điểm KPI, Điểm cộng trừ, Doanh nghiệp, Doanh nghiệp mới, Tờ khai có giấy phép, Số giấy phép, Tờ khai có C/O, Dòng C/O. "Kỳ trước" and "Thay đổi (%)" are filled for Tổng tờ khai and Điểm KPI when `report.previous` exists, empty text otherwise and for the other rows. `preface`: `["Báo cáo KPI"]`, `["Kỳ báo cáo", "<from dd/mm/yyyy> – <to dd/mm/yyyy>"]`, `["Bộ quy tắc", "<name>"]`, `["Xuất lúc", exportedAt]` |
| Nhận định | Nhận định trong kỳ (text) | the texts of `insights` |
| Theo tổ đội | Tổ đội, Nhân viên (int), Tờ khai (int), Điểm KPI, Điểm cộng trừ, Tổng điểm, Tỷ trọng điểm (%), Tỷ trọng tờ khai (%), Điểm kỳ trước, Thay đổi (%), then the visible optional columns of today (`OPTIONAL_SUMMARY_COLUMNS`), then Ghi chú | one row per team; shares from `buildTeamShares`; a count-only team has empty point cells and "Chỉ đếm số tờ, không tính điểm" in Ghi chú |
| Theo nhân viên | Hạng (int), Thay đổi hạng (int), Nhân viên, Tổ đội, Tờ khai, Mục hàng, Điểm KPI, Cộng trừ, Tổng điểm, Doanh nghiệp (int), So với trung bình tổ (%), the visible optional columns except "Mục hàng", Ghi chú | one row per person; empty text where the page shows nothing (rank of a count-only person, movement without a baseline) |
| Theo doanh nghiệp | Doanh nghiệp, MST (text), Nhân viên phụ trách, Tờ khai (int), Tỷ trọng (%), Điểm KPI, Mới trong kỳ (text "Có" / "Không") | one row per company |
| Theo ngày | Ngày (date), Thứ (text), Tờ khai (int), Điểm KPI | every day of `report.daily` |
| Xu hướng 6 tháng | Tháng (text), Tờ khai (int), Điểm KPI, Tờ khai năm trước, Điểm KPI năm trước, then for each team `<tên tổ> · Tờ khai` and `<tên tổ> · Điểm KPI` | the six entries of `report.trend.series`; empty text for null; team columns omitted when the series has no teams |
| Tờ khai | the columns of today's "Chi tiết" | the rows of all staff items with `isAdjustment` not true |
| Phiếu điểm | Tháng (text), Nhân viên, Tổ đội, Loại, Số lượng (decimal), Điểm (decimal), Ghi chú | `report.adjustments.applied` |

Decimal cells keep today's number format; percentages are numbers with one decimal, not text.

`csv`: the table of the view in front — `overview` and `schedule`: "Tổng quan" (slug
`tong-quan`); `teams`: "Theo tổ đội" (`to-doi`); `staff`: "Theo nhân viên" (`nhan-vien`);
`companies`: "Theo doanh nghiệp" (`doanh-nghiep`); `adjustments`: "Phiếu điểm"
(`diem-cong-tru`). File names: Excel `bao-cao-kpi-<from>-<to>.xlsx` (unchanged), CSV
`bao-cao-kpi-<slug>-<from>-<to>.csv`, PDF title `bao-cao-kpi-<slug>-<from>-<to>`.

`clientFileExport.js`: `buildReportWorkbook(xlsx, dataset)` appends one sheet per entry of
`dataset.sheets`; `buildSheet` writes the `preface` rows first, then one empty row, then the
header row and the data; the auto-filter covers the table only. Menu descriptions: Excel "Cả
báo cáo của kỳ, mỗi tab một trang tính"; CSV "Bảng của tab đang xem, mở đúng tiếng Việt trong
Excel"; PDF "In tab đang xem, chọn “Lưu dưới dạng PDF”".

Fixture `X`: summary decls 369, import 182, export 187, kpi 787, licensedDecls 8, licenses 10,
co 20, coLines 129, companyCount 93; adjustments totalPoints 12.5; companyInsights
newCompanyCount 5; previous summary decls 347, kpi 731; two team rows (T3, and QL count-only);
one staff row; one company row; `daily` of two days; six trend entries; one insight; staff rows
with two declarations and one adjustment; `adjustments.applied` with one entry.

| # | case | expected |
|---|---|---|
| 1 | `X` | sheet names in order: Tổng quan, Nhận định, Theo tổ đội, Theo nhân viên, Theo doanh nghiệp, Theo ngày, Xu hướng 6 tháng, Tờ khai, Phiếu điểm |
| 2 | `X` without insights and without adjustments | no "Nhận định", no "Phiếu điểm" |
| 3 | `X`, sheet "Tổng quan" | first column: the 11 labels in order; row 1 `["Tổng tờ khai", 369, 347, 6.3]`; row 4 `["Điểm KPI", 787, 731, 7.7]`; row 8 `["Tờ khai có giấy phép", 8, "", ""]`; preface row 2 starts with "Kỳ báo cáo" |
| 4 | `X`, sheet "Theo tổ đội", row of QL | point cells empty text; last cell "Chỉ đếm số tờ, không tính điểm" |
| 5 | `X` | "Tờ khai" has 2 rows; "Phiếu điểm" has 1 |
| 6 | `X` with `view: "staff"`, then `"schedule"` | `csv.slug` `nhan-vien` with the table of "Theo nhân viên"; then `tong-quan` |
| 7 | file name for CSV, view staff, 2026-11-01..2026-11-30 | `bao-cao-kpi-nhan-vien-01-11-2026-30-11-2026.csv` |
| 8 | summary decls 0 | `resolveReportExportBlockReason` returns "Không có dữ liệu để xuất" |

Print (`src/print.css`, `ReportViewerExportMenu.tsx`): inside `@media print`, for
`html.kpi-report-printing`:

- `@page { size: A4 landscape; margin: 10mm; }`.
- Redeclare the surface, border, text and chart tokens (`--ds-surface-*`, `--ds-border-*`,
  `--ds-text-*`, `--ds-chart-*`, `--ds-accent*`, `--ds-success-text`, `--ds-destructive`) with
  the values of the light block of `src/App.css` (copy the values), and `color-scheme: light`,
  so a dark or high-contrast screen prints dark text on white.
- Not printed (`print:hidden`): the sub-header controls, every toolbar, `SegmentedControl`,
  buttons, `TeamSwitcher`, the links "Xem …", pagination. Deep links print as plain text.
- Every block of the overview, `TeamDetail` and each table header: `break-inside: avoid`;
  tables repeat their header (`thead { display: table-header-group }`).
- `LeadingStaffPanel` prints `position: static` with its list unclipped, at most 20 rows.
- The head line (the existing `hidden print:block` paragraph) reads: "Báo cáo KPI · <tên tab> ·
  Kỳ báo cáo: <from> – <to> · Bộ quy tắc: <tên> · In lúc dd/mm/yyyy hh:mm".
- No animation in print: `.report-enter` and chart animations are off (`animation: none`).

### 18.2 Server templates (`reportExport.js`)

Read the whole file and `tests/reportExport.test.js`, `tests/reportExportPayloads.test.js`,
`tests/server-v4/reportingExportRoutes.test.js` first. The sheet has a fixed grid (`configureSheet`);
every new table goes through `addSectionTitle`, `addTableHeader`, `addDataRows` and is padded
to the grid as the existing tables are. Import `buildDailySeries` and `countLicensedDecls` from
`../../../../shared/reportDaily.js`. Changes:

| # | Where | Change |
|---|---|---|
| 1 | `workbook.addWorksheet(...)` of the four generators | names "Nhân viên", "Tổ đội", "Tổng hợp nhân viên", "Tổng hợp tổ đội" |
| 2 | `buildSummaryRows` | a row "Tờ khai có giấy phép" (value `countLicensedDecls(rows)`) right after "Số giấy phép hợp lệ"; the STT of the rows after it moves by one. The function gets the rows as a new last parameter; update every caller |
| 3 | `generateStaffReport`, `generateTeamReport` | after section 2 a section "3. Theo ngày trong kỳ" with the header STT, Ngày, Thứ, Tờ khai, Điểm KPI and one row per day of `buildDailySeries(rows, range)` that has at least one declaration ("Thứ": Thứ Hai … Chủ nhật; "Ngày": dd/mm/yyyy); left out when the range has no `from` or `to` or no day qualifies. The detail section becomes "4. Báo cáo chi tiết theo Tờ khai" (stays "3." when the per-day section is left out) |
| 4 | `generateAllStaffReport` | a column "Hạng" right after "STT" (position among the people that are not count-only, in the order the file lists them; empty for count-only) and a column "Tờ khai có giấy phép" right after the licence count column |
| 5 | `generateAllTeamReport` | a column "Tỷ trọng điểm (%)" right after "Điểm KPI" (share of the points of the teams that are not count-only, one decimal; empty for count-only) and "Tờ khai có giấy phép" as in row 4 |
| 6 | all four | an item with `countOnly === true`: the single-item files add the subtitle line "Chỉ đếm số tờ, không tính điểm"; the two summary files write that text in a last column "Ghi chú" |

File names, the cache, the watermark and the signature are untouched. Tests in
`tests/reportExport.test.js` (read the workbook back with exceljs): the four sheet names; the
row "Tờ khai có giấy phép" with the value of a fixture where 2 of 3 declarations carry a
licence (expected 2); the titles "3. Theo ngày trong kỳ" and "4. Báo cáo chi tiết theo Tờ khai"
and one day row "02/11/2026 | Thứ Hai | 2 | <points>"; a staff file without a range has no
per-day section and keeps "3. Báo cáo chi tiết theo Tờ khai"; "Hạng" 1 and 2 for two ranked
people and empty for a count-only one; "Tỷ trọng điểm (%)" 60 and 40 for teams with 3 and 2
points. Existing assertions on the old sheet names and section numbers are updated to the new
ones; no other existing assertion changes.

