# Thiết kế: Gửi báo cáo KPI qua email

## Tài khoản gửi email

- Thêm tab **Tài khoản gửi email** vào trang Quản trị cho quyền `accountManage`. Dùng bảng theo bố cục Lịch gửi báo cáo, gồm tên tài khoản, địa chỉ gửi, loại kết nối và trạng thái mặc định. Thao tác gồm **Thêm tài khoản**, **Sửa**, **Kiểm tra kết nối** và **Đặt mặc định**.
- Biểu mẫu có hai lựa chọn **Gmail** và **Email công ty**. Gmail dùng `smtp.gmail.com` với TLS và mật khẩu ứng dụng. Email công ty cho nhập SMTP, với TLS hoặc STARTTLS bắt buộc. Trường mật khẩu được che ký tự. Để trống khi sửa thì giữ bí mật đã lưu.
- PostgreSQL lưu danh sách và mã tài khoản mặc định trong một tài liệu cấu hình dành riêng cho dịch vụ gửi báo cáo. Dùng cơ chế mã hóa hiện có và giao dịch để cập nhật danh sách cùng tài khoản mặc định. Chỉ trả về thông tin cần hiển thị.
- Gửi thử lịch và bộ lập lịch dùng chung cách chọn kết nối. Khi có tài khoản mặc định, lỗi kết nối của tài khoản đó phải hiện thành thất bại cho lượt gửi. Cấu hình máy chủ tiếp tục phục vụ bản cũ khi quản trị viên chưa chọn mặc định.

## Nguyên tắc

- Tái dùng tối đa: `getEmailConfig` / `sendEmail` trong `packages/backend-shared/src/runtime/alertsDelivery.js`; `nodemailer` và `exceljs` đã là dependency — **không thêm thư viện mới**.
- Server là nguồn quyết định duy nhất; scheduler chạy trong tiến trình server-v4 (không thêm tiến trình riêng — hệ thống LAN nhỏ).
- Test không gửi email thật: dùng `nodemailer.createTransport({ jsonTransport: true })` hoặc stub; cấu hình SMTP thật chỉ đọc từ biến môi trường, **tuyệt đối không commit**.

## Khảo sát trước khi code (bước 0 bắt buộc của task 1)

Implementer phải xác nhận bằng lệnh grep/đọc code, không đoán:

1. Schema thật của `report_schedules` (cột nào lưu tần suất, giờ gửi, người nhận, kỳ báo cáo, định dạng) — xem nơi tạo bảng (`schemaTargets` trong `reporting.module.ts` dẫn tới nơi định nghĩa) và `ReportingController.saveSchedule/listSchedules`.
2. Cách sinh nội dung báo cáo hiện có: endpoint `/exports` (`exportReport`) — tái dùng logic sinh số liệu đó, KHÔNG viết lại cách tính KPI.
3. Cách server bootstrap khởi động (nơi tạo app/listen) để gắn scheduler.
4. Quy ước migration: file số tiếp theo sau `015` trong `server-v4/src/migration/files/`.

## Kiến trúc

```
report_schedules (đã có)          report_delivery_runs (MỚI, migration 016)
      |                                    ^
      v                                    |
ReportDeliveryScheduler (trong server-v4)  |
  - mỗi 60s: tìm lịch đến hạn chưa gửi     |
  - sinh XLSX (exceljs) từ số liệu báo cáo |
  - gửi qua sendEmail/transport nodemailer |
  - ghi 1 dòng nhật ký --------------------+
```

### 1. Migration 016 `report_delivery_runs`

Cột tối thiểu: `id` (uuid/serial theo quy ước repo), `schedule_id`, `period_key` (text, ví dụ `2026-11` — chống gửi trùng, R5), `recipients` (text/json), `status` (`sent`/`failed`), `error` (text nullable), `attachment_name` (text), `created_at` (timestamp). Unique `(schedule_id, period_key)` để chống trùng ở mức DB. down-migration theo đúng quy ước repo (xem file 015 làm mẫu). **Không sửa migration cũ.**

### 2. Module mới `server-v4/src/modules/report-delivery/`

- `reportDeliveryScheduler.ts`: hàm `startReportDeliveryScheduler({ intervalMs = 60_000, ...deps })` trả về handle có `stop()`. Mỗi tick:
  1. Đọc các lịch đang bật từ `report_schedules`.
  2. Tính lịch nào "đến hạn" (theo tần suất + giờ trong cấu hình — implementer suy ra từ schema thật ở bước 0) và chưa có dòng `sent` cho `period_key` hiện tại.
  3. Với mỗi lịch đến hạn: sinh XLSX → gửi email → ghi nhật ký. Lỗi của một lịch không ảnh hưởng lịch khác; lỗi không ném ra ngoài tick (R3/R4).
- `reportDigestBuilder.ts`: sinh workbook XLSX bằng `exceljs` từ số liệu báo cáo **tái dùng logic đọc của reporting module** (không nhân đôi cách tính). Tên file: `bao-cao-kpi-<period_key>.xlsx`.
- `reportDeliveryMailer.ts`: bọc việc tạo transporter từ `getEmailConfig` với prefix `REPORT` (khóa `REPORT_EMAIL_HOST`, `REPORT_SMTP_HOST`, …) — cho phép cấu hình riêng với hệ cảnh báo. Nếu thiếu cấu hình host → trả trạng thái `chưa cấu hình` thay vì ném lỗi (R3). Nội dung email: subject `Báo cáo KPI kỳ <kỳ> - Golden Logistics`, thân plain-text tiếng Việt ngắn (kỳ báo cáo, giờ gửi, số liệu tóm tắt chính), đính kèm workbook.
- `reportDeliveryRoutes.ts` (hoặc gắn vào reporting module nếu hợp hơn — quyết ở bước 0, ghi quyết định): `GET /api/v4/reporting/delivery-runs` trả nhật ký gửi, yêu cầu actor đăng nhập có `reportsExport` hoặc `accountManage` (thống nhất với quyền cấu hình lịch). Không `allowPublicViewer` (R6).

### 3. Gắn vào bootstrap server

Khởi động scheduler cùng server; `stop()` khi shutdown. Cho phép tắt bằng biến môi trường `REPORT_DELIVERY_DISABLED=1` (mặc định **bật**). Trong test, không start scheduler tự động — test gọi hàm tick trực tiếp.

### 4. Tính "kỳ hạn" và chống trùng (R5)

- `period_key` suy ra từ tần suất: tháng → `YYYY-MM`; tuần → `YYYY-Www` (theo đúng định nghĩa tần suất trong schema thật).
- Trước khi gửi: kiểm tra đã có dòng `sent` với `(schedule_id, period_key)` chưa; unique constraint ở DB là lớp chốt cuối (xử lý lỗi duplicate = coi như đã gửi).

## Bảo mật

- Mật khẩu SMTP chỉ trong `.env` / `.env.cutover.local` (gitignored). Script/test đọc trong process, không echo.
- Nhật ký gửi không lưu mật khẩu, không lưu nội dung file đính kèm — chỉ metadata.
- Endpoint nhật ký: không mở cho khách; test 401/403 kèm theo.

## Bảng test tối thiểu (server, vitest `--environment node`)

| # | Input | Kỳ vọng |
|---|---|---|
| T1 | Lịch đến hạn + transport giả | 1 email gửi đi đúng recipients, đính kèm tên đúng; 1 dòng `sent` |
| T2 | Cùng lịch chạy lại trong cùng kỳ | Không gửi thêm, không dòng mới |
| T3 | Thiếu cấu hình SMTP host | Dòng `failed` với lỗi "chưa cấu hình", scheduler không ném |
| T4 | Transport ném lỗi (giả lập SMTP chết) | Dòng `failed` kèm message, tick hoàn tất bình thường |
| T5 | Lịch chưa đến hạn | Không gửi gì |
| T6 | GET delivery-runs không đăng nhập | 401 |
| T7 | GET delivery-runs user thường không quyền | 403 |
| T8 | GET delivery-runs user có quyền | 200 + danh sách |
| T9 | XLSX sinh ra | Mở được bằng exceljs đọc lại, sheet/cột đúng kỳ vọng |

## Quyết định kỹ thuật đã chọn (khỏi hỏi Lan)

- Scheduler trong tiến trình server thay vì cron Windows/Service riêng — đơn giản nhất cho LAN một máy chủ.
- Prefix biến môi trường riêng `REPORT_*` — tách cấu hình thư báo cáo khỏi thư cảnh báo hệ thống.
- XLSX (không PDF): exceljs đã có sẵn, người dùng quen Excel.
- V1 không retry trong ngày — ghi failed, kỳ sau gửi lại theo lịch.

## Mẫu email và Excel cho người nhận báo cáo

- Email dùng bố cục gọn với tên kỳ, ngày bắt đầu và kết thúc, các số tổng hợp và lời chỉ dẫn mở tệp. Màu xanh đậm và vàng lấy từ nhận diện Golden Logistics. Thư có phần văn bản để đọc trên ứng dụng không hiển thị mẫu định dạng.
- Excel đặt Tổng hợp đầu tiên, sau đó là Nhân viên, Tổ đội và Theo ngày. Tái sử dụng số liệu trang Báo cáo KPI. Danh sách dài có bộ lọc và tiêu đề cố định. So sánh kỳ trước ghi rõ khoảng ngày. Bảng phân tổ và phân người chỉ mang số tổng hợp.
- Tên kỳ xuất bản lấy từ dữ liệu báo cáo. Khóa kỳ theo dõi lịch tự gửi tiếp tục dùng kỳ chạy lịch để giữ quy tắc chống gửi trùng.
