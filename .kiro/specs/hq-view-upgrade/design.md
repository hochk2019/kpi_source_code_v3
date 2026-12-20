# Design: hq-view-upgrade

## 1. Domain (`packages/domain/src/reportingLegacyMath.js`)

Trong vòng lặp tờ khai, mỗi chi cục (trong kỳ) gom thêm:

| Trường | Nghĩa |
|---|---|
| imports / exports | đếm theo `exportFlag` của dòng |
| kpi | cộng `kpiValue` của dòng |
| unassigned | số tờ có staffKey rỗng |
| staff | đủ danh sách `{ staffKey, staffName, decls }`, decls giảm, hoà theo tên (vi) rồi key — `topStaff` = phần tử đầu (giữ nguyên hợp đồng cũ) |
| companyCount | số MST khác nhau (MST rỗng thì dùng tên công ty) |
| topCompanies | 5 doanh nghiệp nhiều tờ nhất `{ mst, name, decls }`, decls giảm, hoà theo tên |
| timeline | `[{ key, decls }]` tăng dần theo key, chỉ key có tờ; key = `YYYY-MM-DD` khi kỳ ≤ 62 ngày, `YYYY-MM` khi dài hơn hoặc thiếu from/to |
| prevDecls | số tờ trong cùng kỳ trước (`previousPeriodRange`, cùng cửa sổ với "So với kỳ trước"); 0 khi thiếu from/to |

Báo cáo thêm `timelineUnit: "day" | "month"` cho offices và `officesPreviousOnly: [{ maHq, decls }]` —
chi cục có tờ ở cùng kỳ trước nhưng không có tờ trong kỳ (xếp decls giảm, mã tăng).
Read model: `officesPreviousOnly` qua `resolveOfficeDisplayNames`; `summary.officesTimelineUnit`.
api-client `toOffices` thêm đủ trường; `buildReportingViewModel` thêm `officesPreviousOnly`, `officesTimelineUnit`; d.ts cập nhật.

Bảng test domain (fixture `tests/reportOfficeStats.test.js` + 4 dòng kỳ trước; kỳ 01/11–30/11, kỳ trước 02/10–31/10):

| Đầu vào thêm | Kỳ vọng |
|---|---|
| 201 18A3 B11 Hòa 15/10; 202 18A3 A11 Đức 20/10; 203 77XX B11 Hòa 31/10; 204 18A3 B11 Hòa 30/09 | 18A3: decls 3, prevDecls 2 (204 ngoài cửa sổ) |
| như trên | 18A3: staff = [Hòa 2, Đức 1], unassigned 0, companyCount 1, topCompanies = [{ mst 0100000001, CÔNG TY A, 3 }], timeline = [{ 2026-11-10, 3 }], imports + exports = 3 |
| như trên | 99ZZ: unassigned 1, staff [] |
| như trên | officesPreviousOnly = [{ maHq 77XX, decls 1 }]; timelineUnit "day" |
| kỳ 01/09–30/11 | timelineUnit "month"; 18A3 timeline có key 2026-09, 2026-10, 2026-11 |
| tổng kpi chi cục | bằng tổng `kpi` các dòng chi tiết cùng `ma_hq` |

## 2. Model thuần (`src/components/reporting/hq/hqViewModel.js`)

`buildHqOverview({ offices, previousOnly })` → `{ strip, insights, rows }`.

- `rows[i]`: office + `assigned = decls − unassigned`, `dependent` (assigned ≥ 5 và (1 nhân viên hoặc người đầu ≥ 80% assigned)), `change` (null khi prevDecls = 0, ngược lại (decls − prev)/prev).
- strip: totalDecls, officeCount (mã khác rỗng), prevTotal (Σ prevDecls + Σ previousOnly), top3Share, unassignedDecls, unassignedOffices.
- insights (thứ tự cố định, mỗi mục `{ kind, text, maHq?, action }`):
  1. `up` — prev ≥ 10, change ≥ 0,2, chọn chênh lệch tờ lớn nhất: `{tên} tăng {x%} so với kỳ trước ({prev} → {decls} tờ).` action select.
  2. `down` — prev ≥ 10, change ≤ −0,2, chênh lệch âm lớn nhất: `{tên} giảm {x%} so với kỳ trước ({prev} → {decls} tờ).` action select.
  3. `dependent` — `{n} chi cục phụ thuộc một người (người đó khai từ 80% số tờ đã gán): {tên} ({người}), … và {k} chi cục khác. Nên có người dự phòng khi nghỉ phép.` (liệt kê tối đa 4).
  4. `noStaffAll` — chi cục mọi tờ đều chưa gán: `Chưa ai được gán ở {tên} ({n} tờ), … — các tờ này chưa tính KPI cho nhân viên nào.` action assign.
  5. `noStaff` — chi cục còn lại có unassigned lớn nhất: `{tên} có {n} tờ chưa gán nhân viên ({x%} số tờ tại chi cục).` action assign.
  6. `gone` — `Có {n} chi cục có tờ khai kỳ trước nhưng kỳ này chưa có: {tên}, ….`
  Phần trăm làm tròn số nguyên, số dùng `vi-VN`.

Bảng test (offices: 18A3 HQ Bắc Ninh 100/prev 80 staff Mai 90 Lan 5 unassigned 5; 18ID HQ Tiên Sơn 40/60 Lan 20 Thắng 20; 18BE HQ Yên Phong 18/0 không ai, unassigned 18; 29PF HQ Vinh 27/14 Bảo 17 unassigned 10; 28PE HQ Nam Định 4/12 Bảo 4; previousOnly 01M9 HQ Hòa Lạc 3):

| Kỳ vọng |
|---|
| strip: total 189, officeCount 5, prevTotal 169, top3Share 167/189, unassignedDecls 33, unassignedOffices 3 |
| dependent: 18A3 true, 29PF true, 18ID false, 28PE false (assigned 4 < 5) |
| insights[0] up: "HQ Bắc Ninh tăng 25% so với kỳ trước (80 → 100 tờ)." |
| insights[1] down: "HQ Tiên Sơn giảm 33% so với kỳ trước (60 → 40 tờ)." |
| dependent: "2 chi cục phụ thuộc một người (người đó khai từ 80% số tờ đã gán): HQ Bắc Ninh (Mai), HQ Vinh (Bảo). Nên có người dự phòng khi nghỉ phép." |
| noStaffAll: "Chưa ai được gán ở HQ Yên Phong (18 tờ) — các tờ này chưa tính KPI cho nhân viên nào." |
| noStaff: "HQ Vinh có 10 tờ chưa gán nhân viên (37% số tờ tại chi cục)." |
| gone: "Có 1 chi cục có tờ khai kỳ trước nhưng kỳ này chưa có: HQ Hòa Lạc." |

## 3. Giao diện (`ReportHqView.jsx`, câu chữ nguyên văn)

1. Dải 4 số (StatStrip): "Tờ khai trong kỳ" (sub "tại {n} chi cục"); "So với kỳ trước ({dd/mm}–{dd/mm})" — khoảng liền trước cùng số ngày, như ô "So với kỳ trước" sẵn có của báo cáo (▲/▼ x%, tone up/down; sub "{prev} → {cur} tờ"; prevTotal 0 → "—"); "3 chi cục lớn nhất" (x%; sub 3 tên bỏ tiền tố "HQ "); "Chưa gán nhân viên" ({n}; sub "tờ khai ở {k} chi cục").
2. Khung "Nhận định trong kỳ" (ẩn khi không có mục): icon Lucide (TrendingUp, TrendingDown, User, AlertTriangle, Layers), câu, nút "Xem chi cục" (chọn chi cục) hoặc liên kết "Xem tờ khai chưa gán" (`declarationsHref({ from, to, hq, flags: "noStaff" })`).
3. Thẻ hai cột (≥ lg `18rem | 1fr`, hẹp hơn xếp dọc):
   - Trái (`role=group`, nhãn "Chi cục"): nút `aria-pressed` — tên + số tờ; mã + nhãn "phụ thuộc 1 người" (màu warning-text) + so cùng kỳ (▲ x% xanh / ▼ x% đỏ / "mới" khi prev 0); vạch tỷ lệ.
   - Phải (`section` nhãn = tên chi cục): tiêu đề tên + mã + cờ "Phụ thuộc 1 người"; 5 ô: "Tờ khai" (sub "kỳ trước {prev}"), "Nhập / Xuất", "Điểm KPI", "Nhân viên" (sub "{n} tờ chưa gán" hoặc "Đã gán hết"), "Doanh nghiệp"; biểu đồ cột "Tờ khai theo ngày" / "Tờ khai theo tháng" (đủ mọi ngày/tháng trong kỳ, ô trống = 0, nhãn đầu/giữa/cuối dd/mm hoặc mm/yyyy); 3 cột "Loại hình ({n})" (tên VNACCS, tối đa 8 + "và {k} loại hình khác"), "Nhân viên ({n}[ + chưa gán])" (tên là nút mở chi tiết nhân viên; dòng "Chưa gán nhân viên" màu warning-text), "Doanh nghiệp nhiều tờ nhất ({companyCount})"; liên kết "Xem {n} tờ khai tại {tên}".
4. Chú thích dữ liệu cũ giữ như hiện tại khi có chi cục rỗng.
Trạng thái tải/lỗi/trống giữ như cũ. Chỉ token `--ds-*`, Lucide, tabular-nums, không `transition-all`.
