# Progress: report-email-delivery

- Lan xác nhận mẫu mới nhận qua Gmail ổn. Nghiệm thu lần cuối chỉ đọc trên kho thử xác nhận đang dùng Gmail mặc định và lượt gửi thử đúng người nhận, đúng tệp tuần 2026-W51. Phát lại qua bộ gửi thư giả kiểm tra hai loại tài khoản, kiểm tra kết nối, gửi theo lịch, chống gửi trùng và đối chiếu 531 tờ khai, 1.178 điểm KPI với tệp Lan cung cấp.
- Bộ kiểm thử cuối ngày 27/12/2026 đạt 772 tệp, 8.491 ca và 2 ca bỏ qua theo cấu hình. Nhật ký kiểm thử ở `.tmp/test-runs/20261227-101351-all/`.

- cng-mfip: Thiết kế mới email và Excel. Email có tổng số, nhập xuất, so sánh kỳ trước, số tờ chưa gán. Excel thêm bảng Tổ đội và Theo ngày, số liệu gốc của Nhân viên giữ đủ để đối chiếu. Mã kỳ trên thư và tệp lấy từ khoảng số liệu. Nhật ký đặt tên cột «Kỳ chạy lịch» để phân biệt với kỳ báo cáo.
- Nghiệm thu qua bộ gửi giả cho nút gửi thử và lượt tự động. Kỳ 14–20/12/2026 đúng 2026-W51, tổng 531 tờ khai và 1.178 điểm KPI khớp tệp Lan cung cấp và API thử. Đối chiếu từng dòng nhân viên với tệp cũ, tổ đội và ngày với API. Mở lại và xem bố cục bốn tab Excel, xem email ở độ rộng 390 và 900 px. 40 ca liên quan, kiểm tra kiểu hai phía và build đạt. API thử 5001 đã nạp bản mới để Lan dùng qua 4180.

- cng-nrac: Hộp sửa lịch và thao tác gửi thử từ danh sách cùng hiện địa chỉ gửi và người nhận đã lưu. Máy chủ đối chiếu hai thông tin lúc gửi. Gửi thử dùng kỳ trước theo chu kỳ đã lưu, kể cả khi lịch đang tạm tắt. Tiêu đề thư và nhật ký nhận biết lượt gửi thử.
- Nghiệm thu trên trình duyệt với PostgreSQL cách ly và bộ gửi thư giả đạt. Giao diện chọn được Gmail mặc định, tạo lịch, lưu xong vẫn giữ thông tin gửi, gửi đúng một tệp Excel tới người nhận đã lưu, ghi nhật ký và đóng hộp xác nhận không gửi thêm. Kiểm tra độ rộng 1440, 1024, 768 và 390 px. Kho thử tạm đã dọn.

- cng-1zqu: Lan đã duyệt gửi mã nguồn và kiểm thử liên quan cho Cursor. Grok 4.7 High triển khai mục Tài khoản gửi email trên bản sao lọc riêng. Codex kiểm tra và bổ sung quy tắc nhập lại mật khẩu khi đổi đích SMTP, chuẩn hóa mật khẩu ứng dụng Gmail khi dán và giữ lỗi mặc định ổn định nếu tài khoản không còn đọc được.
- Nghiệm thu PostgreSQL cách ly và SMTP giả có TLS đạt. Giao diện thêm được Gmail, kiểm tra tài khoản SMTP công ty mà không gửi thư, đổi mặc định và giữ lựa chọn qua khởi động lại API. Hai tài khoản mô phỏng gửi báo cáo thử đúng địa chỉ gửi. Tài khoản chỉ có quyền lập lịch nhận 403 khi mở cấu hình tài khoản gửi. Kiểm tra cả giao diện sáng và tối ở 1440, 1024, 768 và 390 px.
- Kho PostgreSQL nghiệm thu và thư mục Cursor đã được dọn. Môi trường kiểm thử của Lan ở cổng 4180 đã nạp bản mới, với lịch tự gửi vẫn tắt. Kết nối Gmail và SMTP công ty thực tế chờ cấu hình do Lan nhập.
- Rà soát độc lập phát hiện hai điểm đã xử lý và có kiểm thử hồi quy: giữ chính sách TLS của kết nối cấu hình cũ và xóa mật khẩu chưa lưu trên biểu mẫu khi người dùng đổi đích xác thực. Tài khoản mới dùng TLS hoặc bắt buộc STARTTLS theo lựa chọn.
- cng-1zqu đã đóng. Kiểm tra kiểu hai phía và build đều đạt. Lint 0 lỗi, 8 cảnh báo cũ. Bộ kiểm thử toàn dự án ngày 26/12/2026 đạt 772 tệp, 8.486 ca đạt và 2 ca bỏ qua theo cấu hình. Nhật ký ở `.tmp/test-runs/20261226-193901-all/`.

- 2026-11-27: tao spec (requirements/design/tasks). Quyet dinh cua Lan: email SMTP noi bo, Zalo de sau. Phat hien: nodemailer + alertsDelivery da co san trong backend-shared - tai dung, khong them thu vien.
- 2026-11-27: Lan xac nhan email nhan thu nghiem thu la dia chi Gmail (nguoi nhan test). Luu y trien khai: may chu SMTP noi bo phai relay ra ngoai internet moi toi Gmail; neu khong relay duoc, test bang hop thu noi bo roi bao Lan.
- 2026-12-26: Cursor hoàn thành luồng tạo tệp báo cáo, kiểm tra cấu hình, gửi thử, lập lịch và lưu nhật ký theo kỳ. Có kiểm thử SMTP giả, quyền truy cập và chống gửi lặp.
- Gửi theo lịch mặc định tắt. Khi triển khai, bật `REPORT_DELIVERY_ENABLED=1` sau khi xác nhận SMTP nội bộ và người nhận. `REPORT_DELIVERY_DISABLED=1` vẫn ưu tiên tắt lịch. Cần thử thư và tệp đính kèm trên môi trường được phép trước khi mở lịch chính thức.
