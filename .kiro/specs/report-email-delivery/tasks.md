# Tasks: Gửi báo cáo KPI qua email

## Tài khoản gửi email

- [x] Cấu hình máy chủ cho danh sách, thêm và sửa tài khoản, kiểm tra kết nối và đặt mặc định. Kiểm thử quyền, giữ mật khẩu khi sửa, xác thực SMTP, lỗi của mặc định và cấu hình cũ.
- [x] Thêm mục Quản trị, biểu mẫu Gmail và email công ty, trạng thái tải/lỗi và thao tác trên bảng. Kiểm thử tab theo quyền, lựa chọn tài khoản mặc định và trạng thái kết nối.
- [x] Nghiệm thu bằng nguồn SMTP giả trên PostgreSQL thử và giao diện thật. Kiểm tra lại sau khi khởi động API, chạy kiểm tra kiểu, lint và bộ kiểm thử an toàn.

Đọc `requirements.md` và `design.md` trước. Làm tuần tự, TDD (test đỏ trước), mỗi task commit cục bộ riêng. Cấm: push, thêm thư viện mới, sửa migration cũ, echo/commit secrets, xoá test để xanh.

- [ ] **Task 1 — Khảo sát + migration nhật ký gửi**
  - Files: `server-v4/src/migration/files/016_report_delivery_runs.ts` (mới), `server-v4/src/migration/files/index.ts`.
  - Bước 0 (bắt buộc, chưa viết code): theo mục "Khảo sát" trong design.md — xác nhận schema thật `report_schedules`, cách `/exports` sinh số liệu, nơi bootstrap server, quy ước migration. Ghi kết quả 5-10 dòng vào `progress.md` của spec này.
  - Viết migration 016 theo đúng mẫu file 015 (idempotent up, down theo quy ước). Test: migration chạy 2 lần không lỗi; unique `(schedule_id, period_key)` tồn tại.
  - Done when: test migration xanh; `pnpm run typecheck:server-v4` xanh.
  - Verify: `pnpm exec vitest run <file test migration> --environment node --maxWorkers=2`

- [ ] **Task 2 — Bộ sinh XLSX báo cáo**
  - Files: `server-v4/src/modules/report-delivery/reportDigestBuilder.ts` (mới) + test.
  - TDD theo test T9 trong design.md. Tái dùng logic đọc số liệu của reporting module (xác định ở bước 0) — không tự tính lại KPI.
  - Done when: workbook sinh ra đọc lại được bằng exceljs, đúng sheet/cột; test xanh.
  - Verify: vitest file test + typecheck server.

- [ ] **Task 3 — Mailer + cấu hình SMTP**
  - Files: `server-v4/src/modules/report-delivery/reportDeliveryMailer.ts` (mới) + test.
  - TDD theo T3/T4: thiếu host → trạng thái "chưa cấu hình" không ném; transport lỗi → bắt và trả lỗi. Dùng `getEmailConfig` với prefix `REPORT` từ backend-shared. Test dùng `jsonTransport` hoặc stub — không gửi thật.
  - Done when: T3/T4 xanh; subject/thư tiếng Việt đúng mẫu trong design.
  - Verify: vitest file test + typecheck server.

- [ ] **Task 4 — Scheduler + chống gửi trùng**
  - Files: `server-v4/src/modules/report-delivery/reportDeliveryScheduler.ts` (mới) + test; gắn vào bootstrap server với cờ `REPORT_DELIVERY_DISABLED`.
  - TDD theo T1/T2/T5: đến hạn → gửi + ghi nhật ký; cùng kỳ chạy lại → không gửi; chưa đến hạn → không gửi. Test gọi hàm tick trực tiếp (fake timers nếu cần) — không chờ 60s thật.
  - Done when: T1/T2/T5 xanh; server khởi động/tắt bình thường với scheduler gắn vào.
  - Verify: vitest file test + `pnpm run build:server-v4` + typecheck.

- [ ] **Task 5 — API xem nhật ký gửi**
  - Files: routes trong module reporting hoặc report-delivery (theo quyết định bước 0, ghi vào progress.md) + test.
  - TDD theo T6/T7/T8. Không `allowPublicViewer`.
  - Done when: T6/T7/T8 xanh.
  - Verify: vitest file test + typecheck server + lint.

- [ ] **Task 6 — Kiểm chứng tổng + nghiệm thu**
  - Chạy `pnpm test:safe:all` (ghi nhận 3 test hydration fail có sẵn ở bead `cng-7ft6.7` — không liên quan, không được xoá), `pnpm lint`, typecheck cả hai phía, `pnpm run build:server-v4`.
  - Nếu Lan đã có thông tin SMTP thật: cấu hình vào `.env` local (không commit), tạo 1 lịch đến hạn trong DB test, chạy tick thật, xác nhận email tới hộp thư thật. Nếu chưa có: ghi rõ "chờ thông tin SMTP" vào báo cáo — vẫn được coi là xong code.
  - Cập nhật `progress.md`, `task.md`, `docs/open-backlog.md`, đóng bead `cng-7ft6.8`, `pnpm bd:check`.
  - Done when: R1-R8 trong requirements.md — dòng nào đạt có bằng chứng lệnh, dòng nào chưa nói rõ vì sao.
  - Verify: output các lệnh trên.

- [x] **cng-mfip — Mẫu email và Excel mới**
  - Lấy các chỉ số tổng hợp từ lượt đọc Báo cáo KPI của kỳ, giữ phạm vi dữ liệu theo lịch.
  - Nghiệm thu thư HTML, bản văn bản thuần, bốn tab Excel và lượt gửi lại trong cùng kỳ. Đối chiếu với tệp Lan cung cấp và API thử kỳ 14–20/12/2026. Kỳ dữ liệu tuần là 2026-W51, tổng 531 tờ khai và 1.178 điểm KPI.
