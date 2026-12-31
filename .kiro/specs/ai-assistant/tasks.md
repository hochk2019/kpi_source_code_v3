# Thứ tự

Đợt 5–7 nối tiếp các bước bên dưới. Xem [các đầu việc cng-sgaz, cng-ge4k, cng-2k05](learning.md) và [sổ nghiệm thu](progress.md).

1. cng-9ktz. ai-assistant, build-v4-app, cửa sổ trợ lý và kiểm thử. Xác thực trước khi đọc. Thiếu người thì từ chối, dữ liệu tổ khác không xuất hiện, không đưa tên hoặc nội dung riêng ra ngoài, tra cứu không cần khóa. Khó nhất là giữ đúng quyền cho mọi nguồn.
2. cng-4amg. Hồ sơ, quy tắc và kiểm thử. Mỗi hồ sơ có nguồn và không ghi dữ liệu. Thiếu căn cứ thì không suy diễn. Đối chiếu báo cáo trước và sau trên 5001. Khó nhất là ngày hiệu lực.
3. Chạy pnpm test:safe:all, pnpm lint, kiểm tra kiểu hai phía, kiểm tra thao tác tại 4180. Không thay đổi bộ tính điểm hoặc triển khai.
4. cng-0tgf. Đọc từ các nguồn sẵn có qua aiOperations, kết nối aiRoutes và AssistantWidget. Xác minh quản trị thấy đúng nguồn, khách và nhân viên không đọc được, một nguồn lỗi không mất nguồn khác. Kiểm tra đường dẫn mở danh sách lệch và hộp xác nhận bên thuê. Khó nhất là tách các lần thử khỏi trạng thái thật.
5. cng-qpst. Nối bản tin vào NotificationCenter. Kiểm tra số trên chuông khi có cảnh báo trùng với quản trị và đồng bộ, khi mở lại, khi đã xử lý và khi mất quyền. Dùng tests/notificationCenter.test.jsx và kiểm tra trực tiếp ở 4180. Không ghi vào nhật ký nghiệp vụ hoặc gửi thư.

## Cải tiến hội thoại cng-8eb6

- [x] Kiểm tra mặc định chung, tùy chọn cá nhân, chuyển tài khoản và bàn phím.
- [x] Hỏi ngày cụ thể, hạng tiếp nối, nguồn báo cáo, lọc quyền, xử lý thiếu dữ liệu và kiểm tra AI với API mô phỏng.
- [x] Đối chiếu trên hệ thống thử và ghi kết quả.

## Tìm hướng dẫn theo nghĩa cng-rhb9

- [x] Gọi BGE-M3 và kiểm tra dữ liệu trả về. Kiểm thử giới hạn kết nối, lỗi mạng và tái sử dụng tài liệu.
- [x] Tích hợp vào hội thoại và xác minh bằng câu hỏi diễn đạt khác, trường hợp tắt AI, hỏi số và hết ngân sách.
- [x] Kiểm tra API thử và xác minh bản triển khai Docker.
