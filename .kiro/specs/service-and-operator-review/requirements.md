# Khách dịch vụ và thực hiện tờ khai

Lan duyệt 1B, 2C, 3A ngày 27/12/2026. Nghiệm thu trên bản sao kho thử, chưa đẩy mã hoặc triển khai.

- R1. Khách dịch vụ là vai trò bổ sung theo MST, độc lập gán nhân viên và gán đại lý. Bên thuê dịch vụ khác với doanh nghiệp đứng tên tờ. Cho phép nhập, sửa và tra cứu phiếu không có tờ khi loại phiếu cho phép. Giữ yêu cầu số thật với loại sửa/hủy hiện hành. Tách ngày thực hiện để báo cáo tuần không tính lặp. Phiếu cũ giữ cách tính cũ.
- R2. Hiển thị cảnh báo theo MST, chiều, giai đoạn, từng công đoạn. Không tự chuyển giao. Loại máy ngoài, máy chung thiếu căn cứ, máy lạ và XML khỏi thống kê làm hộ. Tách chuyển giao khỏi hỗ trợ lặp lại.
- R3. Tắt, chỉ gợi ý (mặc định), tự xử lý. Bảo vệ quyết định tay, tờ đã rà, sửa người thủ công và MST đang chia. Giữ quyền ghi đè có căn cứ, hoàn tác có nhật ký. Tờ cũ trước 01/12/2026 tuyệt đối không tự thay đổi theo cơ chế mới, chỉ hiện dấu hiệu rõ để xem. Ngày khai, không dùng thời điểm đồng bộ. Không hồi tố khi bật tự động.
- R4. Không tự chấm XML, không nhân đôi điểm, đồng bộ lại không nhân đôi quyết định. Tổng hợp trên máy chủ từ dữ kiện đã có. Chỉ quản trị điều khiển tự động. Người có quyền sửa theo chức năng được xác minh.
