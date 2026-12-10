# Requirements: tab "Điểm cộng trừ" theo hướng thống kê

The view `adjustments` of "Báo cáo KPI" today repeats the list of the page "Điểm cộng trừ"
with four numbers on top. Lan wants it to answer management questions instead: where the
points come from, who makes mistakes, which companies cause rework, and whether the slips
change the ranking. Lan chose ideas 1, 2, 3, 4, 5 and 7 on 2026-12-10 (idea 6, approval speed,
is out). Epic bead: see `tasks.md`.

Shared language: `.devin/skills/kpi-delivery-workflow/SKILL.md` section 1 and
`.kiro/specs/report-page-upgrade/requirements.md`, plus:

| Term | Meaning |
|---|---|
| phiếu | one KPI adjustment (`kpi_adjustments_v1`), item of `report.adjustments.list` |
| phiếu đã duyệt | `status === "approved"`; only these change KPI points |
| loại phiếu | `category`, one of the 12 keys of `KPI_ADJUSTMENT_CATEGORY_CONFIG` (`packages/domain/src/kpiAdjustments.js`) |
| nhóm phiếu | `groupKey` of the category: Hỗ trợ thông quan, Hỗ trợ giấy phép, Hỗ trợ khác, Sửa tờ khai, Huỷ tờ khai, Hoàn thuế, Tinh thần hoạt động nhóm |
| lỗi nhân viên | categories `cancel_staff`, `correction_staff`, `tax_refund_staff` |
| lỗi khách hàng | categories `cancel_customer`, `correction_customer`, `tax_refund_customer` |
| tờ khai lỗi | the `quantity` of a fault slip (a slip for 3 cancelled declarations counts 3) |
| KPI thuần | `stats.kpi − adjustmentMetrics.totalPoints` (the page's existing meaning) |

## 1. What was measured (2026-12-10, test stack, period 01/11–30/11/2026)

| Id | Fact |
|---|---|
| M1 | `report.adjustments.list` holds every slip of the months in the period (13: 9 approved, 3 pending, 1 rejected) with `category`, `quantity`, `totalPoints`, `status`, `staffName`, `teamName`, `taxCode`, `companyName`, `references`, `note`, `createdAt`, `approvedAt`, `approvedBy`. |
| M2 | Every slip already carries the company (`taxCode`, `companyName`): idea 7 needs no join through declarations. |
| M3 | Staff items carry `stats.decls`, `stats.kpi` and `adjustmentMetrics.totalPoints`; KPI thuần and both rankings can be computed on the client. |
| M4 | `report.previous` has `summary {decls, kpi}`, `teams`, `staff` but nothing about slips: "so với kỳ trước" for slips needs a server addition. |
| M5 | 12 of the 13 test slips use category "Hỗ trợ khác" even when the note describes a staff error ("Khai sai mã hàng phải sửa tờ khai", −2). Statistics by category are only as good as the category chosen when the slip is written (see D4). |

## 2. Requirements

### R1 Key numbers (idea 1)
1. One strip (dividers, not cards) at the top of the view with: Điểm cộng, Điểm trừ, Điểm
   ròng, Phiếu, Tỉ lệ từ chối.
2. Điểm cộng/trừ/ròng sum the approved slips; Điểm ròng also shows its share of the period's
   KPI ("1,6% tổng điểm KPI").
3. Phiếu shows the approved count and, below, "n chờ duyệt · n từ chối"; when pending > 0 a
   link "Duyệt phiếu" opens the slip page on the month of the period filtered to pending
   (existing `adjustmentsHref`).
4. Tỉ lệ từ chối = rejected ÷ (approved + rejected), "—" when the denominator is 0.
5. Điểm cộng, Điểm trừ and Phiếu show the change against the previous period
   ("+2,5 so với kỳ trước").

### R2 Balance by group (idea 2)
1. One horizontal bar per group that has an approved slip: points of positive slips to the
   right, negative to the left of a shared zero line; label with net points and slip count.
2. Groups ordered by absolute net points, largest first.
3. A tooltip per bar lists the categories inside the group with their points and counts.

### R3 Error rate per 100 declarations (idea 3)
1. A table with a switch "Nhân viên | Tổ đội": Tờ khai, Tờ khai lỗi nhân viên, Lỗi NV / 100
   tờ khai, Tờ khai lỗi khách hàng, Lỗi KH / 100 tờ khai.
2. Rate = tờ khai lỗi ÷ declarations × 100, one decimal; "—" when declarations are 0.
3. Rows: every staff member (or team) with declarations in the period, sorted by Lỗi NV / 100
   descending; count-only staff and teams and the unassigned row are excluded.
4. The team-wide rate appears in the table footer so a row can be read against it.
5. Clicking a staff row opens that person's dialog in the view "Theo nhân viên" (existing
   click-through).

### R4 Staff × group matrix (idea 4)
1. Rows: staff with at least one approved slip; columns: groups that occur.
2. A cell shows net points; its tint shows sign (success tone positive, destructive tone
   negative) and strength (absolute value against the largest cell); empty when no slip.
3. The cell's accessible name and tooltip: "Lê Thị Mai — Hỗ trợ khác: +4 điểm, 2 phiếu".
4. A row total column; rows ordered by row total descending.

### R5 Ranking changed by slips (idea 5)
1. Rank every staff member twice with exactly the rules of "Nhân viên dẫn đầu" (`rankStaff`
   of `overviewMath.js`: count-only excluded, ties by name): by KPI thuần and by KPI after
   slips. The after-slips rank therefore equals the rank shown in "Nhân viên dẫn đầu".
2. List the people whose rank differs: name, "hạng 5 → 4", arrow up or down, slip points.
3. Ordered by absolute rank change, then by slip points; a caption "n người đổi hạng do điểm
   cộng trừ"; an empty state "Điểm cộng trừ không làm đổi hạng ai trong kỳ" when none.

### R6 Companies with customer-fault rework (idea 7)
1. Group approved customer-fault slips by `taxCode` (fallback `companyName`): company name,
   MST, tờ khai lỗi khách hàng, slip count, points.
2. Ordered by tờ khai lỗi descending; top 10 with "Xem tất cả" expanding the list.
3. Slips without a company form one row "Chưa ghi doanh nghiệp" at the end.
4. The company name links to the declarations page filtered by that MST and period
   (existing `declarationsHref`).
5. Empty state: "Không có phiếu do lỗi khách hàng trong kỳ".

### R7 The slip list stays
1. The current list (search, status, team, sortable table) moves below the statistics,
   under the heading "Danh sách phiếu", unchanged in behaviour and URL params.

### R8 Common
1. One `/view` request as today; statistics are computed on the client from the view model,
   except R1.5 (server).
2. Layout, tokens, copy and accessibility follow `.devin/skills/kpi-ui-craft/SKILL.md`; the
   view never scrolls sideways at 390 px (tables scroll inside their container).
3. The view stays hidden for guests (current rule).
4. Excel export of the page is unchanged (out of scope).

## 3. Decisions for Lan

| Id | Question | Options | Recommended |
|---|---|---|---|
| D1 | "Tờ khai lỗi" counts | A: the quantity on the slip; B: the number of slips | A (a slip for 3 cancelled declarations is 3 errors) |
| D2 | Which slips count in R2–R6 | A: approved only; B: approved and pending | A (only approved slips change KPI) |
| D3 | The slip list | A: below the statistics, always visible; B: hidden behind "Xem danh sách phiếu" | A |
| D4 | Test data (M5) | A: keep; the numbers will become meaningful as real slips are typed with the right category; B: also add a reminder on the slip form | A for this spec; B is a separate idea |
