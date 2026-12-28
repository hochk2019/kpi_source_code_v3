# Học từ quyết định của người quản trị
[Mẫu tương tác](learning-preview.html) · Tiếp nối bản tin vận hành. Kinh nghiệm được tổng hợp lại theo dữ liệu nguồn khi xem. Chỉ quản trị viên có quyền trợ lý, quản trị tài khoản, sửa tờ, gán MST và duyệt phiếu mới được xem và duyệt.

## Căn cứ và thiết kế
- operatorReviewService.ts lưu bằng chứng, quyết định cuối có thể khác phân loại ban đầu. declarationPayers.ts phân biệt tự nhận dạng với quyết định có người xác nhận. mst_assignment_events lưu từng chiều. kpi_adjustments lưu phiếu đã duyệt.
- Tách bước duyệt và bước làm theo [Power Automate](https://learn.microsoft.com/en-us/power-automate/get-started-approvals). Mức thay đổi dùng hai tuần đủ ngày để đối chiếu cùng thứ. Quản trị kiểm tra dữ liệu trước khi quyết định.
- Có hoặc không có API đều tính tại máy chủ. Bấm yêu cầu diễn giải mới gửi số đếm đã loại thông tin định danh. Không dùng văn bản AI làm lệnh, bằng chứng hay dữ liệu đầu vào tính điểm.

## Thứ tự thực hiện và kiểm tra
1. cng-sgaz. aiHistory, aiRoutes, aiService, LearningPanel. Xem theo loại và MST trong 30 ngày từ 01/12/2026 trở đi. 4/5 lần cùng lựa chọn vẫn chỉ để tham khảo. Nhân viên có aiUse không đọc được lịch sử chung. Khó nhất là nhận diện quyết định thủ công và hoàn tác.
2. cng-ge4k. aiTrends và thẻ Xu hướng. 140 lên 210 là tăng 50%, tuần trước không có tờ thì không chia cho 0. Kiểm tra thay người, tờ lệch, thiếu phân công, chờ duyệt và rủi ro KPI. Mô phỏng nhà cung cấp và mất kết nối. Khó nhất là ẩn danh và tránh suy diễn.
3. cng-2k05. aiPatternRules và thẻ Gợi ý. 5/5 nhất trí mới đủ điều kiện, quản trị có thể nâng ngưỡng, bỏ qua, tạm dừng hoặc xóa quyết định. Mỗi lần duyệt chỉ áp dụng cho tờ tạo sau đó còn phù hợp. Thay đổi bằng chứng hoặc có quyết định trái chiều phải ngừng gợi ý. Không sửa điểm, tờ, giai đoạn hay bên thuê. Kiểm thử xung đột giữa hai người duyệt. Khó nhất là ngăn áp dụng nhầm.
4. Chạy kiểm thử Vitest theo tệp, pnpm lint, kiểm tra kiểu hai phía, pnpm run build:server-v4 và pnpm test:safe:all. Kiểm tra kho thử có dọn mẫu, đối chiếu KPI ba kỳ. Không push, không triển khai.
