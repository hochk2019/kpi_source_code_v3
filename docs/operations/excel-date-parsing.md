# Đọc ô ngày Excel an toàn múi giờ (`xlsx` 0.18.5)

> Áp dụng cho mọi trình đọc file Excel (`.xlsx`, `.xls`) trong frontend (`cng-874`).

## Quy tắc bắt buộc

1. **Không bật `cellDates: true`** khi gọi `XLSX.read(...)` của thư viện `xlsx` `^0.18.5`.
   - `cellDates: true` chuyển số serial Excel sang đối tượng `Date` theo múi giờ cục bộ, gây lệch ngày (thường lùi 1 ngày) trên máy đặt múi giờ `UTC+7` (Việt Nam).
2. **Đọc workbook với `cellNF: true`** rồi chuẩn hóa ô số bằng helper **`normalizeWorkbookCellText(sheet, xlsx)`** tại `src/components/dataImporter/workbookCellText.js`:
   - Kiểm tra định dạng ngày của ô bằng `xlsx.SSF.is_date(cell.z)`.
   - Giải mã số serial Excel bằng `xlsx.SSF.parse_date_code(cell.v)` để lấy trực tiếp `{ y, m, d }` và ghi chuỗi ISO `yyyy-mm-dd` vào `cell.w`, hoàn toàn độc lập múi giờ máy.
   - Đồng thời giữ đủ chữ số cho các ô số nguyên định dạng `General` (tránh bị rút gọn dạng khoa học như `1.05123E+11` khi chuyển bằng `raw: false`).
3. **Chuẩn hóa số serial ở tầng nghiệp vụ (khi không qua `cell.w`)**: dùng `excelSerialToIsoDate(value)` tại `packages/domain/src/excelSerialDate.js` (tính từ mốc UTC `1899-12-30` và đọc bằng các getter UTC, giới hạn hợp lệ `01/01/2000`–`31/12/2099`).

## Các điểm áp dụng hiện có

- `src/components/dataImporter/dataImporterWorkbookParser.js` (nhập tờ khai)
- `src/components/hq-agency-catalog/ImportAgenciesDialog.jsx` (nhập danh mục đại lý HQ)
- `src/components/mst-periods/dialogs/ImportListDialog.jsx` (nhập danh sách gán MST)
