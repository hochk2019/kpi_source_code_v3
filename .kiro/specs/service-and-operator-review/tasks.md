# Triển khai theo thứ tự

Đọc AGENTS, yêu cầu, thiết kế, tiến độ. Chỉ dùng môi trường thử, không dữ liệu thật, không cập nhật Docker. Không thêm thư viện. Viết kiểm thử trước, chạy từng nhóm, không chạy đồng thời hai lệnh nặng.

- [x] cng-ssp6. Khách dịch vụ. modules/kpi-adjustments, point-slips, reporting và Gán MST. Tìm khách, tạo vai trò, chọn trên phiếu, chụp khi ghi, kiểm tra báo cáo. Ca thử phiếu thông quan không có tờ, khách khác công ty, ngày khác tuần, trùng MST và thiếu quyền. Khó ở bảo toàn phiếu cũ.
- [x] cng-4lyl. Cảnh báo. modules/ecus-operators, Gán MST, thông báo. Nhóm bằng chứng, thống kê và xem từng tờ. Ca thử 3 tờ 2 ngày, 5 tờ liên tiếp, tách chiều và giai đoạn, máy chung và XML không định danh. Khó ở trường hợp đổi chủ.
- [x] cng-c9u9. Phân loại. modules/ecus-operators, declarations, UI tờ khai. Thử toàn bộ bảng trong design, chốt và hoàn tác, bật tắt, đồng bộ lặp, cuối tháng 11, MST đang chia. Khó ở bảo vệ chốt tay trong giao dịch.

Nghiệm thu bằng pnpm exec vitest run với từng tệp và --maxWorkers=1, pnpm run typecheck:frontend, pnpm run typecheck:server-v4, pnpm lint, pnpm run build:safe, pnpm test:safe:all và luồng PostgreSQL thử. Ghi sổ và chờ yêu cầu commit.
