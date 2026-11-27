# Spec: Gửi báo cáo KPI qua email (SMTP nội bộ)

Bead: `cng-7ft6.8` · Ngày tạo: 2026-11-27 · Trạng thái: đã chốt yêu cầu, chờ triển khai

## Bối cảnh

Trang Báo cáo KPI đã có tab "Lịch gửi báo cáo": admin lưu được lịch (tần suất, định dạng, danh sách email người nhận) vào bảng `report_schedules`. Nhưng **chưa có bộ phận nào thực sự gửi** — lịch chỉ là ghi chú ý định.

Phát hiện quan trọng khi khảo sát (2026-11-27): repo **đã có sẵn nền gửi email** ở `packages/backend-shared/src/runtime/alertsDelivery.js` — dùng `nodemailer` (đã là dependency), đọc cấu hình SMTP từ biến môi trường qua `getEmailConfig(env)` (các khóa `<prefix>_EMAIL_HOST/PORT/SECURE/USER/PASS` hoặc `_SMTP_*`), hàm `sendEmail(event, env)`. Nền này đang phục vụ cảnh báo hệ thống. Vì vậy tính năng này **không cần thêm thư viện mới** — chỉ cần bộ lập lịch + sinh file báo cáo + vòng đời gửi.

## Quyết định của Lan (đã chốt)

1. **Kênh: email qua máy chủ SMTP nội bộ của công ty.** Zalo OA để sau (bead riêng khi cần).
2. Hệ thống chạy trong LAN nội bộ — không phụ thuộc dịch vụ ngoài.

## Mục tiêu

Khi đến giờ theo lịch đã lưu, máy chủ tự động:
1. Sinh file báo cáo KPI (theo cấu hình của lịch: kỳ báo cáo, phạm vi) định dạng XLSX.
2. Gửi email kèm file đính đính tới danh sách người nhận của lịch, qua SMTP nội bộ.
3. Ghi nhật ký mỗi lần gửi (thành công / thất bại, lỗi gì, gửi cho ai) để admin xem lại.

## Done when (kiểm chứng được)

- R1: Với cấu hình SMTP hợp lệ trong biến môi trường, một lịch đến hạn được gửi: email tới đúng người nhận, đính kèm XLSX mở được, nội dung email tiếng Việt có tên kỳ báo cáo.
- R2: Mỗi lần chạy (kể cả thất bại) có một dòng trong bảng nhật ký `report_delivery_runs`; admin xem được lịch sử gửi (tối thiểu qua API, có test).
- R3: Không cấu hình SMTP → scheduler không crash server; lần chạy ghi nhận thất bại "chưa cấu hình email" trong nhật ký.
- R4: Lỗi SMTP (sai mật khẩu, máy chủ thư tắt) → ghi nhận thất bại kèm thông điệp lỗi, không làm sập tiến trình, lần sau vẫn thử lại theo lịch.
- R5: Không gửi trùng trong cùng một kỳ: một lịch đã gửi thành công cho một kỳ hạn thì không gửi lại kỳ đó (dù server khởi động lại).
- R6: Khách (chưa đăng nhập) không đọc được nhật ký gửi; người không có quyền không tạo/sửa được lịch (vốn đã chặn sẵn — thêm test hồi quy).
- R7: Toàn bộ test không gửi email thật — dùng transport giả của nodemailer.
- R8: `pnpm test:safe:all` không đỏ thêm; typecheck server xanh; lint 0 lỗi.

## Ngoài phạm vi (lần này KHÔNG làm)

- Zalo OA / kênh khác.
- Giao diện quản trị SMTP trên web — cấu hình qua biến môi trường / `.env` (gitignored).
- Retry tự động nhiều lần trong ngày, backoff — v1 chỉ thử lại ở kỳ lịch kế tiếp.
- Sửa lại UI tab "Lịch gửi báo cáo" (thuộc spec ui-refresh-2026 pha 2).

## Thông tin Lan cần cung cấp khi triển khai thật (không chặn viết code)

- Địa chỉ máy chủ SMTP nội bộ (host), cổng (port), có bắt TLS không.
- Tài khoản/mật khẩu gửi thư (nếu máy chủ yêu cầu) và địa chỉ "người gửi" (ví dụ kpi@goldenlogistics.local).
- Một địa chỉ email thật để nhận thử khi nghiệm thu.
