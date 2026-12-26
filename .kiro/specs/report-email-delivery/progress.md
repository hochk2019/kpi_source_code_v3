# Progress: report-email-delivery

- 2026-11-27: tao spec (requirements/design/tasks). Quyet dinh cua Lan: email SMTP noi bo, Zalo de sau. Phat hien: nodemailer + alertsDelivery da co san trong backend-shared - tai dung, khong them thu vien.
- 2026-11-27: Lan xac nhan email nhan thu nghiem thu la dia chi Gmail (nguoi nhan test). Luu y trien khai: may chu SMTP noi bo phai relay ra ngoai internet moi toi Gmail; neu khong relay duoc, test bang hop thu noi bo roi bao Lan.
- 2026-12-26: Cursor hoàn thành luồng tạo tệp báo cáo, kiểm tra cấu hình, gửi thử, lập lịch và lưu nhật ký theo kỳ. Có kiểm thử SMTP giả, quyền truy cập và chống gửi lặp.
- Gửi theo lịch mặc định tắt. Khi triển khai, bật `REPORT_DELIVERY_ENABLED=1` sau khi xác nhận SMTP nội bộ và người nhận. `REPORT_DELIVERY_DISABLED=1` vẫn ưu tiên tắt lịch. Cần thử thư và tệp đính kèm trên môi trường được phép trước khi mở lịch chính thức.
