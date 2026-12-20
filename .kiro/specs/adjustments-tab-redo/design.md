# Design: tab Điểm cộng trừ ý tưởng B

## 1. Model thuần `src/components/reporting/adjustments/adjustmentsOverview.js`

`buildAdjustmentsOverview({ list, staffList, range, summaryKpi, now })` →
`{ strip, insights, people, avgErrRate, timelineUnit, outsideCount }`.

- `inRange = filterAdjustmentsInRange(list, range)`; `approved = inRange` có `status === "approved"`.
- `strip = buildAdjustmentKeyNumbers({ list: inRange, summaryKpi })` (giữ hàm cũ).
- Lỗi: `buildErrorRates({ list: inRange, rows: staffList, by: "staff" })` → `avgErrRate = total.staffRate`, lỗi từng người.
- Hạng: `buildRanks(staffList)` (thay `buildRankShifts`, trả mọi người) → `rank`, `pureRank`, `move = pureRank − rank`.
- `people`: một mục mỗi người trong `staffList` (bỏ `__unassigned_staff__`) có tờ khai hoặc có phiếu trong kỳ, cộng người chỉ có trên phiếu. Khớp phiếu bằng `normalizeName(staffName)`. Mục: `key, name, team, decls, plus, minus (≥0), net, approvedCount, pendingCount, rejectedCount, staffErrors, errRate, rank, move, types[], slips[], timeline[]`. Sắp: net giảm dần, rồi decls giảm dần, rồi tên.
- `types`: phiếu đã duyệt nhóm theo `optionKey || category`, nhãn `label`, nhóm `groupLabel`; sắp |điểm| giảm dần.
- `slips`: mọi phiếu trong kỳ của người đó, mới nhất trước (`createdAt`).
- `timelineUnit`: "day" khi kỳ ≤ 62 ngày, "month" khi dài hơn. Ngày = ngày địa phương của `createdAt`; tháng = `month` của phiếu. Phiếu ngày nằm ngoài kỳ → không vào timeline, cộng `outsideCount`.
- `insights` (thứ tự cố định, câu tiếng Việt, số `vi-VN`): `topPlus`, `staffFault`, `worstRate` (decls ≥ 20, staffErrors ≥ 1, errRate > avgErrRate; kèm `staffKey`), `rankMoves`, `faultCompany` (từ `buildFaultCompanies`, bỏ "Chưa ghi doanh nghiệp"; kèm `taxCode`), `pending` (ngày chờ = now − createdAt cũ nhất, làm tròn xuống).

## 2. Giao diện `ReportAdjustmentsView.jsx`

Giống bố cục `ReportHqView`: `StatStrip` 4 ô → khung nhận định → thẻ `lg:grid-cols-[18rem_minmax(0,1fr)]` (danh sách nhân viên `role=group aria-label="Nhân viên"`, nút `aria-pressed`) + phần chi tiết `section aria-labelledby`. Màu: `--ds-success-text` (cộng), `--ds-destructive-text` (trừ), `--ds-warning-text` (lỗi cao gấp đôi mức chung, chờ duyệt). Thanh ròng hai phía quanh vạch 0.

Props giữ: `adjustmentsReport, reportRange, staffList, summaryKpi, onNavigate, onSelectStaff, formatDecimal`. ReportViewer bỏ state/handler `q/status/team/sort/errBy` của tab và prop `previousAdjustments`.

Xoá: `GroupBalancePanel, RankShiftPanel, ErrorRatePanel, FaultCompaniesPanel, StaffGroupMatrix` và `buildGroupBalance, buildStaffGroupMatrix, buildRankShifts`; `AdjustmentKeyNumbers` thay bằng `StatStrip`. Trong `adjustmentsViewModel.js` bỏ phần chỉ tab cũ dùng (`buildAdjustmentRows`, `filterAdjustmentRows`, `buildAdjustmentStrip`, params) nếu không còn ai gọi.

## 3. Bảng test model (tính tay)

| Ca | Đầu vào | Kỳ vọng |
|---|---|---|
| T1 | 3 phiếu tháng 12 (+3 duyệt, −1,5 duyệt lỗi NV qty 1, +1 chờ) + 1 phiếu tháng 11 duyệt | strip cộng 3, trừ 1,5, ròng 1,5; chờ 1; phiếu tháng 11 không vào |
| T2 | Mai 100 tờ, 2 tờ lỗi NV; Lan 100 tờ, 0 lỗi | avg 1,0; Mai errRate 2,0; worstRate = Mai |
| T3 | Người 10 tờ, 1 lỗi (10/100) | không thành worstRate (dưới 20 tờ) |
| T4 | KPI thuần A 100, B 99; B +3 phiếu | B hạng 1 move +1, A move −1; rankMoves "2 người đổi hạng" |
| T5 | Phiếu createdAt 05/12, kỳ 01–31/12 | timeline day, ngày 2026-12-05 = điểm phiếu |
| T6 | Phiếu tháng 12 nhưng createdAt 02/01/2027 | không vào timeline, outsideCount 1 |
| T7 | Phiếu chờ createdAt 10/12, now 20/12 | insight pending "đã chờ 10 ngày" |
| T8 | Phiếu staffName không có trong staffList | vẫn có mục người đó, decls 0, errRate null |
| T9 | Không phiếu nào trong kỳ | insights rỗng; people chỉ người có tờ khai (net 0) |
