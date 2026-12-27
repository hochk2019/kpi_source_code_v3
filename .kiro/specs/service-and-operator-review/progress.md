# Tiến độ

Lan duyệt 1B, 2C, 3A. Cả ba đợt đã qua nghiệm thu và nạp vào môi trường thử.

cng-ssp6. Nghiệm thu bản sao PostgreSQL, khách không sinh phân công hoặc tờ, giữ 531 tờ. Phiếu 14,5 điểm chỉ vào tuần thực hiện. Xóa phiếu trả số ban đầu. Chuyển sang cng-4lyl.

cng-ssp6. Một trong hai yêu cầu gửi cùng lúc tạo phiếu thành công. Yêu cầu kia được báo đã trùng. Excel theo ngày giữ ngày chỉ có dịch vụ. Trình duyệt xác nhận lưu khách và lập phiếu qua giao diện thật.

cng-4lyl. Nghiệm thu cảnh báo theo chiều, bằng chứng 5 tờ trong các ngày riêng biệt, lượng hiển thị trên chuông, phân trang và nhắc lại khi có tờ mới sau xác nhận hỗ trợ.

cng-c9u9. Nghiệm thu đồng bộ thủ công và Đồng bộ ngay bằng nguồn ECUS giả. Tờ tháng 11, tờ có sửa tay, tờ đã rà soát và tờ thiếu bằng chứng giữ người đang tính. MST mẫu đang chia dùng chế độ cũ. Hoàn tác ghi nhật ký, đồng bộ lại không lặp, tổng điểm kỳ giữ nguyên. Chờ hoàn tất kiểm tra toàn bộ và nạp API thử.

Kiểm tra lại trên trình duyệt thật với kho cách ly. Xem được phương án ba công đoạn ngay từ chi tiết MST đang chia và lý do tự xử lý trong lịch sử tờ. Kiểm tra bố cục ở 390, 768, 1024 và 1440 px cho cả hai tông màu.

Kiểm tra phát hành thử ngày 27/12/2026. Bộ kiểm thử toàn dự án đạt 782 tệp, 8.620 ca đạt và 2 ca bỏ qua theo cấu hình. Lượt kiểm tra riêng cuối đạt 28 ca. Kiểm tra kiểu hai phía và build ba bước đạt. Lint 0 lỗi, 8 cảnh báo đã có.

Đã áp migration 035 và 036 cho kho thử kpi_cutover. Trước và sau đều có 36.970 tờ, 480 giai đoạn MST, 291 phiếu điểm, 346 quyết định người làm và 1 MST đang chia. Từ giao diện 4180, API trả HTTP 200 và kỳ 14–20/12/2026 vẫn khớp 531 tờ, 1.178 điểm KPI. Lịch đồng bộ và lịch gửi báo cáo nền tắt trên kho thử. Cấu hình xử lý lệch mặc định là Chỉ gợi ý.

Nguồn ECUS trong nghiệm thu là dữ liệu mô phỏng. Mã chưa commit, push hoặc đưa lên Docker vận hành.
