# Vai trò MST theo ngày hiệu lực

Lan đã duyệt bản xem trước và yêu cầu triển khai trên môi trường thử. Quản trị viên và người có quyền sửa MST được lưu vai trò và xem lịch sử. Tài khoản chỉ xem được tra cứu. Vai trò gồm Khách trực tiếp, Khách qua đại lý và Đại lý thuê Golden. Phạm vi mở tờ khai và dịch vụ khác được chọn độc lập.

Lưu vai trò giữ cách phân công nhập, xuất theo giai đoạn, trạng thái Chờ gán, đại lý dùng trong quy tắc KPI và phiếu đã lưu. Gợi ý bên thuê trên phiếu mới lấy theo ngày làm dịch vụ và để người lập xác nhận. Mọi hồ sơ cũ giữ nguyên cho đến khi có phân loại xác nhận. Môi trường thử dùng PostgreSQL. Không push, cập nhật Docker hay commit khi chưa được yêu cầu.

Lan duyệt thêm ba bước. Mở cùng hồ sơ từ Gán MST, Đại lý HQ và Khách dịch vụ. Kiểm tra khách liên kết hiện tại và đã hẹn trước khi đổi MST hoặc xóa đại lý. Lưu nơi được phục vụ cùng bên thuê trên phiếu dịch vụ mới, đưa cả hai vào tra cứu và xuất báo cáo.
