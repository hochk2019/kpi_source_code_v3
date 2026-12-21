# Báo cáo KPI — làm lại tab "Theo doanh nghiệp" (hướng B, cng-zmtz)

Mockup đã duyệt: `mockup.html` (Hướng B). Dữ liệu mockup: `mock-data.json` (bản chính thức, chỉ đọc, 21/12/2026).

## 1. Phát hiện (dữ liệu thật, kỳ 01–31/12/2026, có tờ đến 21/12)

- F1. Tab hiện tại chỉ là bảng số của kỳ đang xem, không so sánh kỳ trước (`ReportCompaniesView.jsx`).
- F2. Không thấy doanh nghiệp "biến mất": 61 doanh nghiệp có tờ tháng 11 nhưng tháng 12 chưa có (8 DN từng ≥5 tờ, lớn nhất KOMOS VINA 71 tờ).
- F3. Không có chi tiết một doanh nghiệp (nhập/xuất, loại hình, chi cục, luồng, điểm/tờ).
- F4. "Mới trong kỳ" = 13 đúng; 21 doanh nghiệp "quay lại" (tháng trước không có tờ) chưa được tách.
- F5. 14/169 doanh nghiệp làm ra một nửa số tờ khai.
- F6. So sánh kỳ trước khi kỳ chưa hết (tháng này mới đến ngày 21) làm mọi thứ trông như "giảm". Tab Theo hải quan đang so với cả kỳ trước cùng độ dài.
- F7. Dữ liệu báo cáo gửi về trình duyệt chưa có luồng hải quan và đại lý của tờ khai; bản ghi tờ khai phía máy chủ đã có (`customs_channel`, `agency_text`).

## 2. Quyết định

- L1. Hướng B: dải 4 số + "Nhận định trong kỳ" + danh sách doanh nghiệp bên trái (lọc nhanh: Tất cả, Tăng, Giảm, Mới/quay lại, Kỳ này chưa có tờ, Chưa gán nhân viên) + chi tiết bên phải.
- L2. So với **cùng số ngày** của kỳ trước khi kỳ đang xem chưa hết (vd 01–21/12 so với 01–21/11); kỳ đã hết so với cả kỳ trước. Áp cho cả tab Theo hải quan.
- L3. Giữ "Xuất Excel", thêm cột: cùng kỳ trước, chênh lệch, điểm/tờ, trạng thái (Mới / Quay lại / Kỳ này chưa có tờ); thêm các dòng doanh nghiệp kỳ này chưa có tờ.

## 3. Kỹ thuật (tự quyết)

- T1. `comparisonWindow(from, to, today)` trong `packages/domain/src/reportPeriods.js` là nguồn duy nhất của kỳ so sánh: kỳ liền trước theo lịch (`previousWindow`), cắt còn cùng số ngày đã qua khi `from ≤ today < to`. Máy chủ trả `summary.comparison = { from, to, sameDays }` để giao diện ghi nhãn, không tự tính.
- T2. Số liệu theo doanh nghiệp cần cả lịch sử (cùng kỳ, cả kỳ trước, 12 tháng, lần trước có tờ) lấy trong `buildCompanyInsights` (chạy trên toàn bộ dòng đã đọc); số liệu trong kỳ (nhân viên, loại hình, chi cục, nhập/xuất, điểm) tính ở trình duyệt từ dòng tờ khai đã có — không đổi cách tính KPI.
- T3. "Quay lại" = không phải mới và cả kỳ trước không có tờ. "Kỳ này chưa có tờ" = có tờ trong cả kỳ trước, kỳ này 0.
- T4. Cache báo cáo thêm `today` vào khoá (kỳ so sánh đổi theo ngày).
- T5. Danh sách bên trái hiện tối đa 100 dòng, còn lại gõ để tìm; doanh nghiệp đang chọn giữ trong trạng thái màn hình, ô tìm vẫn ở URL (`q`) như cũ; lọc "Mới" giữ tham số `new=1` cũ.

- T6. Trang Báo cáo tải không kèm dòng tờ khai (`rows:false`): số tờ/điểm/nhân viên lấy từ `staff.companies` (gộp sẵn), loại hình/chi cục/nhập-xuất/theo ngày lấy từ `companyInsights` (máy chủ; theo ngày chỉ khi kỳ ≤ 62 ngày).
- T7. "Xuất Excel" của tab xuất ngay trên trình duyệt (`buildCompanyExportDataset`), cùng bảng với trang "Theo doanh nghiệp" của menu "Xuất báo cáo".

## 3b. Lỗi tìm thấy khi làm (đã sửa)

- B1. Nút "Xuất Excel" của tab gửi loại `companySummary` mà máy chủ không có → luôn báo "Loại báo cáo không hợp lệ".
- B2. Ô "Chưa gán nhân viên" luôn 0: tờ chưa gán nằm dưới nhân viên ảo "Chưa gán" nên được đếm như có người.
- B3. Test golden báo cáo phụ thuộc ngày thật (nay cố định đồng hồ 18/12/2026).

## 4. Done when

- Tab hiển thị đúng như mockup B với dữ liệu thật; số cùng kỳ khớp truy vấn SQL độc lập.
- Tab Theo hải quan ghi đúng kỳ so sánh và đếm theo kỳ đó.
- Excel có cột mới và dòng "kỳ này chưa có tờ".
- Test mới xanh, `pnpm test:safe:all`, lint, typecheck sạch; ảnh thật sáng/tối, 1440/390, không lỗi.
