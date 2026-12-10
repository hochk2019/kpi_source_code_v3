# Design: tab "Điểm cộng trừ" theo hướng thống kê

Requirements: `requirements.md`. Preview: `mockup.html` (open in a browser; the numbers are
illustrative, built on the real staff list of 11/2026, see the banner in the file).

## 1. Shape of the change

```
server  reportingViewExtras.buildPreviousSummary  + previous.adjustments      (R1.5)
domain  kpiAdjustments.js                          + ADJUSTMENT_FAULT_BY_CATEGORY
client  reporting/adjustments/adjustmentsStats.js  pure functions (R1-R6)      new
        reporting/adjustments/*.jsx                six small components          new
        ReportAdjustmentsView.jsx                  composes stats + existing list
        ReportViewer.tsx                           passes staff/teams/summary/previous + onSelectStaff
```

No new request, no new dependency, no migration. The list part of `ReportAdjustmentsView`
(filters, table, URL params) is moved, not rewritten.

## 2. Server: previous period of slips (R1.5)

`buildPreviousSummary` already builds the legacy report of the previous window with
`options.adjustments`. Add to its return value:

```js
adjustments: {
  positive,      // sum of totalPoints > 0 of approved slips in the window, rounded to 2 decimals
  negative,      // absolute sum of totalPoints < 0 of approved slips
  net,           // positive - negative
  approvedCount, pendingCount, rejectedCount,
}
```

Source: the slips whose `month` falls in the window (same month filter the legacy report uses
for the current period; reuse it, do not write a second one). Update `index.d.ts`
(`ReportingPreviousSummary`) and `toPrevious` of `packages/api-client/src/reportingClient.js`
so the field reaches `report.previous.adjustments` (default `null` when absent).

## 3. Domain constant

In `packages/domain/src/kpiAdjustments.js`:

```js
export const ADJUSTMENT_FAULT_BY_CATEGORY = Object.freeze({
  cancel_staff: 'staff', correction_staff: 'staff', tax_refund_staff: 'staff',
  cancel_customer: 'customer', correction_customer: 'customer', tax_refund_customer: 'customer',
});
```

Group of a category: existing `resolveAdjustmentGroup(category)` → `{ key, label, order }`.

## 4. Pure functions (`src/components/reporting/adjustments/adjustmentsStats.js`)

All take plain arrays, never mutate, round points to 2 decimals and rates to 1 decimal.
`approved(list)` = items with `status === "approved"`.

| Function | Input | Output |
|---|---|---|
| `buildAdjustmentKeyNumbers({ list, summaryKpi, previous })` | slips, period KPI, `report.previous?.adjustments` | `{ positive, negative, net, netShare, approvedCount, pendingCount, rejectedCount, rejectRate, delta: { positive, negative, approvedCount } \| null }` |
| `buildGroupBalance(list)` | slips | `[{ key, label, positive, negative, net, count, categories: [{ key, label, points, count }] }]` sorted by `|net|` desc |
| `buildErrorRates({ list, rows, by })` | slips, `report.staff.list` or `report.teams.list`, `"staff" \| "team"` | `{ rows: [{ key, name, decls, staffErrors, staffRate, customerErrors, customerRate }], total: {...same fields} }` |
| `buildStaffGroupMatrix(list)` | slips | `{ groups: [{ key, label }], rows: [{ name, team, cells: { [groupKey]: { points, count } }, total }], maxAbs }` |
| `buildRankShifts(staffList)` | `report.staff.list` | `[{ key, name, pureRank, rank, change, points }]` only `change !== 0` |
| `buildFaultCompanies(list)` | slips | `[{ key, name, taxCode, errors, count, points }]`, unnamed bucket last |

Matching staff to slips: by normalised name (`normalizeName` of `@/lib/store.js`, the key the
staff list already uses) against `slip.staffName`; teams by `slip.teamName`. Count-only and
the unassigned key are excluded in `buildErrorRates`. `buildRankShifts` ranks with
`rankStaff(list, { metric: "kpi", count: "all" })` twice: once on copies whose `stats.kpi` is
`stats.kpi − adjustmentMetrics.totalPoints`.

### Test table (expected values worked by hand)

| # | Input | Expected |
|---|---|---|
| 1 | approved +3, +4, −2, −1.5; pending +1; rejected −1.5; summaryKpi 787 | positive 7, negative 3.5, net 3.5, netShare 0.4 (%), approved 4, pending 1, rejected 1, rejectRate 20 (%) |
| 2 | no approved, no rejected | rejectRate `null` (renders "—") |
| 3 | previous `{ positive 5, negative 1, approvedCount 3 }` with case 1 | delta `{ positive 2, negative 2.5, approvedCount 1 }`; previous `null` → delta `null` |
| 4 | support_misc +3, +2, −1; correction_staff −1.5 ×1 | groups: Hỗ trợ khác net 4 (pos 5, neg 1, count 3) first, Sửa tờ khai net −1.5 second |
| 5 | staff A 40 tờ khai with cancel_staff qty 2 and correction_customer qty 1 | A: staffErrors 2, staffRate 5.0, customerErrors 1, customerRate 2.5 |
| 6 | staff with 0 tờ khai | rates `null`; row excluded when decls 0 and no errors |
| 7 | count-only staff with a fault slip | excluded from rows, not from the total of slips |
| 8 | A kpi 120 adj +10, B kpi 115 adj 0 | pure A 110, B 115: A 2→1 (change +1), B 1→2 (change −1) |
| 9 | slips customer-fault for MST X twice (qty 1, 2) and once without company | X errors 3 count 2 first; "Chưa ghi doanh nghiệp" last |
| 10 | matrix: Mai support_misc +4 (2 slips), Bảo support_misc +2, correction_staff −1.5 | rows Mai (total 4), Bảo (total 0.5); maxAbs 4; Bảo correction cell −1.5 count 1 |

## 5. Layout (desktop 1440; see `mockup.html`)

```
[ Điểm cộng | Điểm trừ | Điểm ròng | Phiếu | Tỉ lệ từ chối ]                 StatStrip
[ Cán cân cộng – trừ theo nhóm (2fr)      | Điểm cộng trừ đổi hạng (1fr) ]  same grid as Tổng quan
[ Lỗi trên 100 tờ khai (2fr)              | Doanh nghiệp phải sửa/huỷ do lỗi khách (1fr) ]
[ Ma trận nhân viên × nhóm phiếu (full width, scrolls inside on narrow screens) ]
[ Danh sách phiếu: existing filters + table ]
```

- Strip: reuse `shared/StatStrip.jsx` (`tone` up/down for the deltas). "Duyệt phiếu" is a link
  inside the Phiếu cell (`adjustmentsHref({ from, to, status: "pending" })`).
- Panels: one surface each (`--ds-surface-card`, hairline border, radius 8) like Tổng quan;
  titles with `PanelTitle` (h3, 16 px), no card inside a card.
- Balance chart: plain CSS bars, not recharts (shared zero line, two halves of equal width;
  bar length = |part| ÷ max |part| of all groups). Colours `--ds-success` / `--ds-destructive`
  tints with text in the matching `-text` tokens. Tooltip through `ReportTooltipBox`. Below
  640 px the group name moves to its own line above its bars (the bars keep the full width).
- Rank shift list: `RankMove` from `shared/RankMove.jsx` for the arrow, 32 px rows.
- Error table: dense 36 px rows, numbers right-aligned tabular; the rate cell gets the warning
  tint when it is above twice the total rate and above 0 (no colour otherwise).
  `SegmentedControl` "Nhân viên | Tổ đội", state in the URL param `errBy` (`staff` default).
- Matrix: a `<table>` with sticky first column; cell tint uses `color-mix()` of the success or
  destructive token with transparency proportional to |points| ÷ maxAbs (min 12 %, max 60 %);
  numbers keep `--ds-text-primary` for contrast. Empty cells show nothing.
- Companies: `RankedList`-like rows with name (link), MST in muted text, value "3 tờ khai".
- Below 1024 px every two-column row stacks; tables scroll inside their own container.

## 6. Components (all in `src/components/reporting/adjustments/`)

| File | Renders | Props |
|---|---|---|
| `AdjustmentKeyNumbers.jsx` | R1 strip | `numbers`, `pendingHref`, `formatDecimal`, `formatInt` |
| `GroupBalancePanel.jsx` | R2 | `groups`, `formatDecimal` |
| `RankShiftPanel.jsx` | R5 | `shifts`, `onSelectStaff` |
| `ErrorRatePanel.jsx` | R3 | `staffRates`, `teamRates`, `by`, `onByChange`, `onSelectStaff` |
| `FaultCompaniesPanel.jsx` | R6 | `companies`, `from`, `to` |
| `StaffGroupMatrix.jsx` | R4 | `matrix`, `formatDecimal` |

`ReportAdjustmentsView.jsx` keeps the list and gains the props `staffList`, `teamList`,
`summaryKpi`, `previousAdjustments`, `errBy`, `onErrByChange`, `onSelectStaff`; it computes the
stats with `useMemo` from `adjustmentsReport.list`. Keep the file under 400 lines: the list
part may move to `adjustments/AdjustmentsList.jsx` if needed.

## 7. Risks

| Risk | Guard |
|---|---|
| Name matching misses a slip (typo in staffName) | the slip still counts in R1/R2/R4/R6; R3 and R5 use staff rows; a test with a slip whose staff is unknown |
| Group of an unknown category | `resolveAdjustmentGroup` falls back to a humanised group; test it |
| Periods of several months | the list already holds every month in the period; tests use two months |
| Numbers disagree with Tổng quan | R1 Điểm ròng must equal the strip "Điểm cộng trừ" of Tổng quan; acceptance step checks it |
