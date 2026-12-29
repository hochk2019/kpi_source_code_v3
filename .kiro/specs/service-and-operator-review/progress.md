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

## 29/12/2026 — cng-9vu9

Cửa sổ Xử lý lệch ECUS mặc định lọc Cần xử lý. Các quyết định đã lưu được đọc độc lập với gợi ý tính lại từ công đoạn. Tờ có quyết định cũ chỉ cho xem ở đây. Trường hợp đã đổi người sau khi chốt có cảnh báo. Không sửa quy tắc ghi, tự xử lý, phân công hoặc tính điểm.

Trên bản sao thử, từ 01/10 đến 29/12/2026 có 4 tờ cần xử lý khớp từng số với danh sách chính. Hai tờ xác minh tại cửa sổ ECUS, hai tờ người truyền thuộc tổ chỉ đếm tờ có chỉ dẫn dùng chức năng của danh sách. Bảy tờ đã khớp người nhận được đưa vào Gợi ý thêm.

Tất cả có 210 tờ. Đã so theo khóa số tờ và nhánh với PostgreSQL, đủ 193 chốt tay cũ gồm 147 làm hộ và 46 giữ người. Trước đó chỉ 51 chốt tay cũ xuất hiện và bị ghi là đề xuất. Còn 2 tự xử lý, 3 sửa tay và 1 tờ cũ chỉ xem. Một tờ từng chốt làm hộ sau đó đã sửa người và tổ thủ công.

Đối chiếu trước và sau trên kho kpi_cutover. Dữ liệu 45.994 bản ghi tờ, 906 quyết định, 653 giai đoạn MST, 224 phiếu và bảng KPI nhân viên hai tháng khớp. Tháng 11 có 2.529 tờ, 5.836,3 điểm. Tháng 12 có 2.372 tờ, 5.545,8 điểm.

Còn cng-xrx3 để đánh giá trường hợp giữ người cũ khi áp dụng lại MST. Bản thử không cập nhật Docker vận hành.

## 29/12/2026 — cng-8ru9

Chuyển Xử lý lệch ECUS vào đầu Công cụ, giữ riêng thao tác Xử lý lệch hàng loạt. Đã kiểm tra hai lần mở và đóng cửa sổ trên 4180. Giữ cả hai tờ được chọn, chỉ hiện cho người có quyền. Không tràn ngang ở 390, 768, 1024 và 1440 px trong hai giao diện. Khi kiểm tra lại, kho thử có 3 tờ cần xử lý khớp danh sách chính và 193 chốt tay cũ.

Bộ kiểm thử toàn dự án đạt 798 tệp, 8.836 ca. Hai ca yêu cầu PostgreSQL được chạy lại cùng nhóm 61 ca trên kho thử và đều đạt. Lan yêu cầu commit và cập nhật Docker KPI, không push.
