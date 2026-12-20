# Design: staff-hq-tab

## 1. Máy chủ (domain)

`packages/domain/src/reportingLegacyMath.js`, đối tượng `detailRow`: thêm `ma_hq: officeCode`
(đã chuẩn hoá chữ hoa, rỗng khi không có). `reportingLegacyMath.d.ts`: thêm `ma_hq: string;`.
Không đổi gì khác. Golden `detailStaff` trong `tests/server-v4/reportingPerfGolden.test.js` đổi
hash vì thêm trường — cập nhật kèm ghi chú (chỉ thêm khoá `ma_hq`, mọi giá trị khác giữ nguyên).

## 2. Danh mục tên loại hình

`src/components/reporting/hq/loaiHinhNames.js`: `LOAI_HINH_NAMES` (mã → tên) và
`loaiHinhName(code)` trả tên hoặc "Chưa có tên trong danh mục". Danh sách đúng như mockup
(A11, A12, A21, A31, A41, B11, B12, B13, E11, E13, E15, E21, E23, E31, E42, E52, E54, E62, G13,
G23, G51, H11, H21).

## 3. Model thuần `src/components/reporting/hq/staffHqModel.js`

`buildStaffHqModel({ rows, offices })` → `{ total, offices: [...], loaiHinhCount, topLoaiHinh, leadCount, notes, colorOf }`

- Bỏ dòng `isAdjustment === true`. Mã chi cục = `String(row.ma_hq || "").trim().toUpperCase()`.
  Mã loại hình = `String(row.loai_hinh || "").trim().toUpperCase()`, rỗng → "Khác".
- Mỗi chi cục: `{ maHq, name, decls, imports, exports, kpi, share, companyDecls, companyShare, isLead, loaiHinh: [{ code, decls }] }`.
  `exports` đếm `row.isExport === true`. `kpi` cộng `Number(row.kpi) || 0`.
  `companyDecls` từ `offices` cùng `maHq` (0 nếu không có) — `companyShare = decls / companyDecls`, `null` khi `companyDecls` = 0.
  `isLead = companyDecls >= 5 && decls / companyDecls >= 0.5`.
- Tên: `offices[].displayName` → mã → "Chưa rõ chi cục" (mã rỗng).
- Sắp xếp chi cục: decls giảm, hoà thì mã tăng, mã rỗng cuối. Loại hình: decls giảm, hoà thì mã tăng.
- Màu: xếp loại hình của cả nhân viên (decls giảm, mã tăng); 4 đầu → 1..4, còn lại → 5.
- Ghi chú (notes, mảng chuỗi thuần, phần in đậm là tên chi cục/mã loại hình):
  - có đầu mối: `Đầu mối của công ty tại {tên} ({a}/{b} tờ), {tên} ({a}/{b} tờ).`
  - mỗi chi cục decls ≥ 10 có loại hình đứng đầu ≥ 85% (tối đa 2):
    `Tại {tên} gần như chỉ khai {mã} — {tên loại hình viết thường chữ đầu} ({n}/{decls} tờ).`

Bảng test (tính tay):

| Đầu vào | Kỳ vọng |
|---|---|
| r1 18A3 E31 nhập kpi 2; r2 18A3 E31 nhập 1,5; r3 18A3 B11 xuất 1; r4 18B1 E11 nhập 3; r5 (không mã) A12 nhập 0,5; r6 phiếu điểm; offices: 18A3 6 "HQ Bắc Ninh", 18B1 1 "HQ Thái Nguyên", "" 4 | total 5; thứ tự 18A3, 18B1, "" |
| như trên | 18A3: decls 3, imports 2, exports 1, kpi 4,5, share 0,6, companyDecls 6, companyShare 0,5, isLead true, loaiHinh [E31:2, B11:1] |
| như trên | 18B1: isLead false (công ty 1 tờ < 5); "" tên "Chưa rõ chi cục" |
| như trên | loaiHinhCount 4; topLoaiHinh {E31, 2}; leadCount 1; màu E31→1, A12→2, B11→3, E11→4 |
| như trên | notes = ["Đầu mối của công ty tại HQ Bắc Ninh (3/6 tờ)."] |
| 12 tờ 18ID: 11 E42 + 1 B11; offices 18ID 40 | notes chứa "Tại 18ID gần như chỉ khai E42 — xuất sản phẩm của DN chế xuất (11/12 tờ)." (không có displayName → hiện mã) |
| rows rỗng | total 0, offices [] |

## 4. Giao diện (ý tưởng C, câu chữ nguyên văn)

`StaffDetailDialog.jsx`: `TAB_KEYS` thêm `{ key: "hq", label: "Hải quan" }` sau "Phiếu điểm";
đếm = số chi cục trong model. Nội dung trong `src/components/reporting/hq/StaffHqTab.jsx`.
Dialog nhận thêm prop `offices` (ReportStaffView nhận `offices` từ ReportViewer `report.offices`).

Thứ tự từ trên xuống:

1. `StatStrip` 4 ô:
   - "Chi cục" — N.
   - "Chi cục chính" — tên chi cục đầu; phụ "{x%} số tờ của nhân viên".
   - "Loại hình" — số loại hình; phụ "Nhiều nhất {mã} ({n} tờ)".
   - "Đầu mối của công ty" — số; phụ "Chi cục khai từ 50% số tờ của công ty".
2. Danh sách ghi chú (nếu có), chữ 13px màu secondary.
3. Khối hai cột (≥ md: `260px | 1fr`, dưới md xếp dọc), một viền hairline bao ngoài:
   - Trái: mỗi chi cục một nút (`aria-pressed`): tên (500) + số tờ phải; dòng dưới mã (monospace 12px) + tỷ lệ; vạch 4px tỷ lệ theo chi cục lớn nhất màu `--ds-chart-1`.
   - Phải: tiêu đề "{tên} {mã}"; lưới 4 ô: "Tờ khai" ({n}; phụ "{a} nhập · {b} xuất"), "Điểm KPI" ({kpi}; phụ "{x} điểm mỗi tờ"; nhân viên chỉ đếm số tờ: "—" không phụ), "Loại hình" ({n}), "Phần của công ty" ({x%}; phụ "{a}/{b} tờ tại chi cục"; không có số công ty: "—").
   - Thanh loại hình: mã | tên (cắt dòng, `title` đủ tên) | thanh tỷ lệ theo loại hình lớn nhất của chi cục, màu theo L2 | số tờ.
   - Liên kết: "Xem {n} tờ khai tại {tên}" → `declarationsHref({ from, to, staff: staff.name, hq: maHq || "__none__" })`.
4. Chú thích: "Tính trên {n} tờ khai của kỳ đang xem. “Phần của công ty” là số tờ của nhân viên chia cho tổng số tờ cả công ty tại chi cục đó trong kỳ."

Trạng thái: đang tải/lỗi dùng `rowsGate` sẵn có; không có tờ khai: "Chưa có tờ khai nào trong giai đoạn được chọn."

Quy tắc UI: chỉ token `--ds-*`, số `tabular-nums`, không emoji, không `transition-all`, nút có focus-visible.
