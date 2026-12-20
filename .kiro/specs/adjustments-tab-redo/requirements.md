# Requirements: làm lại tab "Điểm cộng trừ" của Báo cáo KPI (ý tưởng B)

Lan (20/12/2026): tab hiện tại dài (6 khối + bảng phiếu dài), muốn "ngắn gọn, thông minh, thống kê đơn giản".
Mockup 3 hướng: `mockup.html` (dữ liệu minh hoạ: nhân viên + số tờ khai thật tháng 12, phiếu sinh theo 16 loại phiếu thật).
Lan chọn **B — chọn nhân viên, xem chi tiết** (21/12/2026). Mockup là hợp đồng hình ảnh.

## Đo được

| Id | Sự thật |
|---|---|
| M1 | `report.adjustments.list` chứa mọi phiếu của snapshot (mọi tháng). Kỳ 12/2026 vẫn nhận 13 phiếu tháng 11 — bảng phiếu cuối tab cũ hiện cả phiếu ngoài kỳ (lỗi). Thống kê cũ đã lọc bằng `filterAdjustmentsInRange`. |
| M2 | Phiếu có `label`, `groupKey/groupLabel`, `fault` (server gắn theo danh mục), `quantity`, `totalPoints`, `status`, `staffName`, `teamName`, `taxCode`, `companyName`, `createdAt`, `month`. |
| M3 | `report.staff.list` có `stats.decls`, `stats.kpi` (đã gồm phiếu), `adjustmentMetrics.totalPoints`; KPI thuần = kpi − totalPoints. |

## Yêu cầu

- R1 Dải 4 số: Điểm cộng, Điểm trừ (phiếu đã duyệt, kèm số phiếu), Điểm ròng (+ % tổng KPI kỳ), Chờ duyệt (+ số từ chối, liên kết "Duyệt phiếu" khi có phiếu chờ).
- R2 "Nhận định trong kỳ" (chỉ hiện câu có dữ liệu): loại phiếu nhiều điểm cộng nhất; lỗi nhân viên (số tờ, điểm, % điểm trừ, mức chung lỗi/100 tờ); người tỉ lệ lỗi cao nhất (≥ 20 tờ khai, cao hơn mức chung) + nút "Xem nhân viên" chọn người đó; số người đổi hạng nhờ phiếu; doanh nghiệp gây sửa/huỷ nhiều nhất (lỗi khách hàng) + "Xem tờ khai"; phiếu chờ duyệt + số ngày phiếu lâu nhất đã chờ + "Duyệt phiếu".
- R3 Thẻ hai cột: trái là danh sách nhân viên (có phiếu trong kỳ hoặc có tờ khai) sắp theo điểm ròng giảm dần — tên, điểm ròng, tổ, số phiếu, số chờ, đổi hạng, thanh ròng; phải là chi tiết người đang chọn (mặc định người đầu).
- R4 Chi tiết: điểm ròng (cộng · trừ), lỗi/100 tờ (n tờ lỗi / n tờ · mức chung), hạng (đổi bao nhiêu bậc nhờ phiếu), số phiếu (n chờ duyệt); biểu đồ điểm theo ngày ghi phiếu (kỳ > 62 ngày: theo tháng của phiếu); theo loại phiếu (điểm, số phiếu); 8 phiếu gần nhất (ngày, loại, số lượng, điểm, trạng thái) + "Xem tất cả ở trang Điểm cộng trừ"; nút mở phiếu điểm của người đó (dialog Theo nhân viên).
- R5 Chỉ phiếu trong kỳ (theo tháng của phiếu); chỉ phiếu đã duyệt vào điểm và lỗi; phiếu chờ/từ chối chỉ đếm.
- R6 Bỏ: 5 khối cũ (cán cân nhóm, đổi hạng, lỗi/100 tờ, doanh nghiệp, ma trận) và bảng phiếu dài cùng bộ lọc/URL `q/status/team/sort/errBy` của tab. Danh sách đầy đủ ở trang Điểm cộng trừ.
- R7 Trạng thái trống: "Chưa có phiếu nào trong kỳ" + liên kết trang Điểm cộng trừ. Sáng/tối, 390px không tràn, focus bàn phím.

## Quyết định tự đưa ra (Lan đi ngủ, báo cáo sau)

- D1 Bỏ bảng phiếu dài (đề xuất của em, Lan chưa trả lời): B đã có "phiếu gần nhất" từng người + liên kết trang đầy đủ.
- D2 Người đang chọn là state cục bộ (như tab Theo hải quan), không lên URL.
- D3 Ngày của biểu đồ = ngày ghi phiếu (`createdAt`); phiếu ghi ngoài kỳ không vẽ, có dòng chú thích đếm.
