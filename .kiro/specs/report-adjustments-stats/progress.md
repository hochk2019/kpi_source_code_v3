# Progress: report-adjustments-stats

Epic bead: `cng-livg` (mở 2026-12-10, chờ Lan duyệt).

## 2026-12-10 — spec viết xong, chờ duyệt

- Lan chọn ý tưởng 1, 2, 3, 4, 5, 7 (bỏ 6 tốc độ duyệt).
- Khảo sát dữ liệu thật kỳ 11/2026 (requirements mục 1): phiếu đã mang sẵn MST + tên doanh
  nghiệp (ý 7 không cần nối tờ khai); `report.previous` chưa có số liệu phiếu (cần A1 ở
  server); 12/13 phiếu thử là "Hỗ trợ khác" kể cả phiếu mô tả lỗi nhân viên (M5).
- Bản xem trước `mockup.html`: số liệu minh họa dựng trên danh sách nhân viên thật; đã chụp
  1440 sáng/tối và 390, không cuộn ngang, không lỗi console. Sửa sau khi soát: bỏ chuỗi chấm
  giữa (luật kpi-ui-craft), dữ liệu minh họa có người đổi hạng, nhãn nhóm lên dòng riêng dưới 640 px.
- Chờ Lan: D1-D4 (requirements mục 3) và duyệt bố cục.

## 2026-12-10 — thi công xong, đang nghiệm thu C1

- Lan duyệt spec + 4 quyết định theo đề xuất. Thứ tự làm: A1 → A2 → B1-B3 → B4 → C1.
- A1 server: `buildPreviousSummary` + `toPrevious` trả `previous.adjustments`; verify trên
  payload thật (shape đúng, toàn 0 cho tháng 10 vì không có phiếu — expected).
- A2: `ADJUSTMENT_FAULT_BY_CATEGORY` trong domain + `adjustmentsStats.js`; 10 trường hợp tính
  tay từ design khớp ngay lần đầu (15/15).
- B1-B3: 6 panel mới trong `src/components/reporting/adjustments/`. Phát hiện chuẩn app là
  dấu phẩy vi-VN (`formatDecimal` trong reportingDetailUtils.js) — hoàn nguyên panel theo
  Intl vi-VN sau khi lỡ đổi.
- B4: ghép vào `ReportAdjustmentsView` + `ReportViewer`; errBy nằm trên URL (`errBy=team`),
  khôi phục khi back/forward; deep link `?status=pending` giữ nguyên. Test: 29/29 view +
  63/63 viewer xanh.
- Hai bug thật phát hiện qua browser và đã sửa:
  1. Cuộn ngang mobile 390px: chuỗi flex thiếu min-w-0 — fix ở
     `src/components/layout/PageLayout.tsx` (thêm `min-w-0` vào `main.page-layout__content`,
     cả hai nhánh). Lưu ý: sửa ở layout shell chung, lý thuyết chỉ cho phép co, không đổi
     trang đang vừa; full suite + browser verify không thấy hồi quy.
  2. Click-through nhân viên (R5/R8): bấm tên trong ma trận/lỗi không mở dialog vì không
     chuyển view — thêm `handleSelectStaffFromAdjustments` theo pattern
     `openStaffViewWithParams` (đặt key + URL params + `setActiveView("staff")`). TDD:
     test RED rồi implement; verify trình duyệt thật mở dialog đúng, URL chuyển view=staff.
- C1.1: Điểm ròng khớp tay và khớp ô Tổng quan — API +12.5 == tính tay +12.5 == strip hiển
  thị +12,50. Highlight vàng đúng ngưỡng 2x (Phạm Quốc Bảo 2,6 vs mức chung 0,3); matrix
  tint xanh/đỏ rõ.
- C1.2: 12 ảnh (1440/1024/768/390 x sáng/tối/high-contrast) — không cuộn ngang ở mọi cỡ,
  0 lỗi console. Chú ý: key theme đúng là `kpi_theme_preference_v1`.
- C1.3 grep gates: sạch (không transition-all, không raw palette, không outline-none).
- Full suite: 6842 pass, 0 fail, 1 skip (8 lô). Còn lại: build:safe + restart API + báo cáo.
