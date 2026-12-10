# Tasks: tab "Điểm cộng trừ" theo hướng thống kê

Requirements `requirements.md`, design `design.md`, preview `mockup.html`, ledger
`progress.md`. Epic bead: created when Lan approves (`bd create ... --type epic`), one child
bead per task.

## Rules for every task

- Follow `AGENTS.md` and `.devin/skills/kpi-delivery-workflow/SKILL.md`: failing test first,
  then the code; one task at a time in the order below; ledger line after each task.
- UI tasks follow `.devin/skills/kpi-ui-craft/SKILL.md` (tokens, copy, review protocol).
- Not allowed: a new request, a new dependency, a migration, changing the slip page
  ("Điểm cộng trừ" in the navigation), changing scoring, changing Excel export.
- File content never travels inside a shell command (`AGENTS.md` section 13).

## Group A: data

### [x] A1 Previous period of slips (R1.5)

Files: `packages/backend-shared/src/reporting/reportingViewExtras.js`, `.../index.d.ts`,
`packages/api-client/src/reportingClient.js` (`toPrevious`); tests
`tests/server-v4/reportingService.test.js` (or the existing extras test), the client test that
covers `toPrevious`.

Steps (`design.md` section 2):
1. Test: a previous window with approved +3, −1 and one pending slip returns
   `adjustments { positive 3, negative 1, net 2, approvedCount 1, pendingCount 1, rejectedCount 0 }`.
2. Implement with the month filter the legacy report already applies; `null`-safe.
3. `toPrevious` copies `adjustments` (numbers) or `null`.

Done when: tests green; `GET /view` of 11/2026 on the test stack returns
`summary.previous.adjustments`.
Verify: the two test files; `pnpm run typecheck:server-v4`; `pnpm lint`.
Difficulty: low.

### [x] A2 Fault map and pure statistics (R1–R6)

Files: `packages/domain/src/kpiAdjustments.js` (`ADJUSTMENT_FAULT_BY_CATEGORY`); new
`src/components/reporting/adjustments/adjustmentsStats.js`; new test
`tests/reportAdjustmentsStats.test.js`.

Steps: the ten rows of the test table in `design.md` section 4, one function at a time
(test, then code). Plus: a slip whose staff is not in the staff list; an unknown category.

Done when: twelve tests green.
Verify: the test file; `pnpm lint`.
Difficulty: medium (name matching, rounding).

## Group B: interface

### [x] B1 Strip and balance (R1, R2)

Files: new `adjustments/AdjustmentKeyNumbers.jsx`, `adjustments/GroupBalancePanel.jsx`; tests
`tests/reportAdjustmentKeyNumbers.test.jsx`, `tests/reportGroupBalancePanel.test.jsx`.

Tests: five cells with the values of design case 1; "—" for case 2; "Duyệt phiếu" link only
when pending > 0 and pointing to `?tab=adjustments&month=2026-11&status=pending`; balance bars
in |net| order with the accessible names "Hỗ trợ khác: cộng 5, trừ 1, ròng +4, 3 phiếu".

Difficulty: low.

### [x] B2 Error rates and rank shifts (R3, R5)

Files: new `adjustments/ErrorRatePanel.jsx`, `adjustments/RankShiftPanel.jsx`; tests for both.

Tests: switch Nhân viên/Tổ đội changes the rows; footer total; warning tint only above twice
the total; click a staff row calls `onSelectStaff(staff)`; rank list "hạng 2 → 1" with the up
arrow; empty state text of R5.3.

Difficulty: medium.

### [x] B3 Companies and matrix (R4, R6)

Files: new `adjustments/FaultCompaniesPanel.jsx`, `adjustments/StaffGroupMatrix.jsx`; tests
for both.

Tests: company link equals `declarationsHref({ from, to, q: taxCode })`; top 10 then
"Xem tất cả"; "Chưa ghi doanh nghiệp" last; empty state of R6.5; matrix cell accessible name
"Lê Thị Mai — Hỗ trợ khác: +4 điểm, 2 phiếu"; empty cell has no text; rows by total.

Difficulty: medium (tint with `color-mix`, sticky first column).

### [x] B4 Compose the view and wire the page (R7, R8)

Files: `ReportAdjustmentsView.jsx` (optionally split the list into
`adjustments/AdjustmentsList.jsx`), `ReportViewer.tsx` (new props, URL param `errBy`,
`onSelectStaff` = existing `handleSelectStaffFromOverview`); tests
`tests/reportAdjustmentsView.test.jsx`, `tests/reportViewer.views.test.jsx`.

Tests: order of sections (strip, balance + rank, errors + companies, matrix, "Danh sách
phiếu"); existing list tests stay green unchanged; `errBy=team` in the URL opens the team
table; one `/view` request (existing request-count tests).

Difficulty: medium.

## Group C: acceptance

### [x] C1 Browser and numbers

1. API: Điểm ròng of the view equals the "Điểm cộng trừ" cell of Tổng quan (11/2026: +12,5).
2. Browser at 1440, 1024, 768, 390 in light, dark and high contrast: no sideways page scroll,
   matrix and tables scroll inside; screenshots in `.tmp/` looked at.
3. Review protocol of `kpi-ui-craft` section 11 (grep gates included).
4. Full suite `pnpm test:safe:all`; `pnpm run build:safe`; restart the API.
5. Report to Lan in Vietnamese; close the beads and the epic.

Difficulty: low.

Order: A1 → A2 → B1 → B2 → B3 → B4 → C1.
