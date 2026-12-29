# ecus-import-overhaul — Sổ tiến độ

## cng-7g64 · Xác định bên thuê khi nhập Excel

Tệp gửi đúng cột Đại lý, gồm ô trống. Máy chủ ưu tiên vai trò tại ngày khai rồi đến liên kết HQ cũ. Bảng Kiểm tra hiển thị bên thuê do máy chủ xác định hoặc trạng thái chờ. Giữ chuẩn hóa tên công ty và luồng cập nhật tờ cũ. Kiểm thử tệp XLSX bao gồm vai trò mới, liên kết cũ, tên khai rõ và tên mâu thuẫn. 167 ca đạt, kho thử kiểm tra được FCL và trạng thái chờ qua API.

Bead: `cng-em59` (in_progress). Chưa commit gì của spec này. KHÔNG PUSH.

## Lô A — XONG, đã nghiệm thu 2026-12-17

- Người làm: Cursor `composer-2.5` (phiếu `.tmp/brief-cursor-ecus1.tmp.md`), 10 phút. Phiên chính nghiệm thu độc lập.
- File: `ecusSyncConfig.ts` (truy vấn theo tập hợp + `isLegacyDefaultEcusQuery`), `declarationsImportSnapshotCache.ts` (mới), `declarationsImportService.ts`, `declarationsImportJobService.ts`, `declarationsStore.ts`, `postgresDeclarationsStore.ts`, `sqliteDeclarationsStore.ts`, `postgresDeclarationsImportJobStore.ts`, `sqliteDeclarationsImportJobStore.ts`; test mới `ecusDefaultQueryShape`, `declarationsImportSnapshotCache`, `declarationsImportPreviewSnapshotReuse`, `declarationsImportCommitProgress`; test cập nhật `declarationsImportJobStepProgress`, `postgresDeclarationsImportJobStore`, `sqliteDeclarationsImportJobStore`.
- Phiên chính sửa thêm 2 lỗ hổng tìm thấy khi soi diff (test đỏ trước rồi mới sửa):
  1. `flushStageHooks` dùng `Promise.all` không bắt lỗi ⇒ một lần ghi tiến trình hỏng làm cả commit báo lỗi dù dữ liệu đã ghi; và khi kho ném lỗi thì hook đang dở có thể ghi đè trạng thái `failed`. Sửa: `Promise.allSettled` + `try/finally` quanh bước ghi.
  2. Hai kho job (PostgreSQL, SQLite) làm rơi `error.stage` khi đọc lại (test của agent dùng kho giả nên không lộ). Sửa `parseErrorField` / `normalizeError`.
- Kiểm chứng:
  - 16 file / 166 test liên quan xanh; `typecheck:server-v4` exit 0; eslint file đã sửa 0 lỗi; `build:server-v4` xong.
  - ECUS thật (chỉ đọc), SQL lấy từ mã nguồn: 1 ngày 50 tờ — HEAD 22.142 ms, mới 642 ms, cùng dấu vân tay `1853015835`; 3 ngày 244 tờ 320 ms; 31 ngày 2.694 tờ 512 ms.
  - `node .cutover/accept-ecus-import-speed-api.mjs 2026-12-15 2026-12-15`: 10/10 PASS — xem trước 516 ms / 111 tờ; job 2.343 ms, `usedPreviewSnapshot = true`, thấy `writing [50/110]`; commit lần 2 (ảnh chụp đã xóa) truy vấn lại 2.512 ms.
  - Lưu ý: lượt nghiệm thu đó đã nhập thật 105 tờ mới + cập nhật 5 tờ của ngày 15/12/2026 vào kho thử (dữ liệu ECUS thật, như một lần đồng bộ bình thường).
- Công cụ giữ lại (không theo git): `.cutover/accept-ecus-import-speed-api.mjs`; `.tmp/q/build-wrap.tmp.mjs` (sinh SQL đối chiếu từ một file nguồn) — xóa `.tmp/q` trước khi commit.

## Lô B — XONG, đã nghiệm thu 2026-12-17

- Antigravity `claude-sonnet-5-5-high` (báo cáo `.tmp/agent-report-lot-b.tmp.md`); Antigravity hết hạn mức ngay sau lô này.
- Phiên chính: soi diff, chạy lại 8 file / 157 test. Full suite lần 1 bắt hồi quy `importWorkspace.responsive.test.tsx` (luật repo: chuỗi `animate-*` phải đứng ngay sau `motion-safe:` trong mã nguồn) — sửa `ImportProgressStep.tsx`.
- Bổ sung design §2.5: câu hộp thoại xác nhận nhập ECUS cũ ("Hệ thống sẽ lấy lại dữ liệu ECUS…") sai sự thật sau lô A — thay câu mới, test đỏ trước.

## Lô C — XONG, đã nghiệm thu 2026-12-17

- Cursor `grok-4.7-high` làm C1, C2, C4 (Codex 5.3 không nằm trong gói Cursor); C3 dừng đúng luật vì design §3.3 bản đầu khác `packages/domain/src/co.js` (có whitelist thì bỏ qua blacklist). Phiên chính sửa design §3.3 + bảng C3, giao lại C3 cho Cursor `composer-2.5` (3 phút).
- Kiểm chứng: 19 file / 184 test máy chủ xanh; `typecheck:server-v4`, `lint:server-v4` exit 0; `build:server-v4`; API 5001 khởi động lại.
  - `node .cutover/accept-ecus-profiles-api.mjs`: 28/28 PASS (tạo/sửa/chuyển/thử/xóa hồ sơ ACCEPT, trả lại hồ sơ gốc, kết nối ECUS thật vẫn tốt, 3 route Đối soát 404, Mã C/O còn chạy).
  - `node .cutover/accept-ecus-import-speed-api.mjs 2026-12-15 2026-12-15`: 10/10 PASS.
  - ECUS thật, SQL sinh từ bản build: mặc định (16/12, 83 tờ) 313 ms, dấu vân tay `681377513` = HEAD cũ 30.495 ms; thêm B05 vào loại trừ ⇒ C/O 32 → 1; chỉ tính B05 ⇒ 31 (Mã C/O có tác dụng thật).
- Full suite lần 1 bắt hồi quy `verify-legacy-parity.test.ts` (3 route Đối soát còn trong `scripts/legacy-route-inventory.json`): thêm loại phủ `retired` bắt buộc `retiredReason` vào `scripts/verify-legacy-parity.ts` (test đỏ trước), đánh dấu 3 route đó `retired`.

## Lô D — XONG, đã nghiệm thu 2026-12-17

- Cursor `composer-2.5` (báo cáo `.tmp/agent-report-lot-d.tmp.md`).
- Phiên chính sửa: bỏ nhãn tự đặt 'Đồng ý' khi đổi hồ sơ lúc có thay đổi chưa lưu (dùng mặc định của hộp thoại); bỏ tham số thừa trong `tests/helpers/mockApiState.js`.
- 16 file / 252 test giao diện xanh; `typecheck:frontend` exit 0; `pnpm lint` 0 lỗi.

## Nghiệm thu giao diện thật (N4)

- `node .cutover/accept-ecus-overhaul-ui.mjs 2026-12-14`: 22/22 PASS; ảnh ở `.tmp/ecus-overhaul-ui` đã xem: màn hồ sơ, kiểm tra kết nối "Kết nối ECUS thành công.", Mã C/O, wizard có "Hồ sơ đang dùng", Kiểm tra dữ liệu 0,9 s, tiến trình 4 bước, kết quả nhập 123 mới + 6 cập nhật trong 3,4 s; không lỗi console, không phản hồi ≥ 400; 390 px không tràn ngang.
- Lưu ý dữ liệu: các lượt nghiệm thu đã đồng bộ thật ngày 14/12 và 15/12/2026 từ ECUS vào kho thử (như một lần đồng bộ bình thường).

## Đợt 2 (Lan duyệt 2026-12-17 tối): lô E + F — XONG, đã nghiệm thu

- Kiểm thực tế hạn mức (mỗi model một câu hỏi): Cursor chỉ còn `grok-4.7-high` và `composer-2.5` (Claude Opus/Sonnet/Fable, GPT-5.x, Codex 5.3 đều báo "not included in your weekly usage"); Antigravity còn `gemini-4-carbon/neon/hydrogen-high`, Claude hết.
- Lô E (máy chủ: hộp mã hóa `server-v4/src/config/secretBox.ts`, niêm phong khi ghi ở cả hai kho, mở ở runner + health check, danh mục mã C/O `GET /imports/co-codes/catalog`): Cursor `grok-4.7-high`. Phiên chính thêm dấu `;` thiếu và sửa `.cutover/ecus-ro.mjs` để không dùng mật khẩu đã niêm phong. 14 file / 116 test máy chủ xanh; typecheck/lint/build máy chủ.
- Lô F (giao diện màn Mã C/O kiểu mới): Antigravity `gemini-4-hydrogen-high`. Phiên chính tự sửa `tests/importWorkspace.settings.test.tsx` (6 ca dùng ô nhập cũ — file bị sót khỏi phạm vi giao). 8 file / 80 test giao diện xanh.
- API thật: `node .cutover/accept-ecus-secret-catalog-api.mjs` 13/13 (CSDL không còn mật khẩu dạng thường, lưu `enc:v1:` 79 ký tự, API không trả cả chuỗi niêm phong, sửa tên giữ nguyên chuỗi, kiểm tra kết nối mở được mật khẩu; danh mục 12 tháng 806 ms: 11 mã, tổng 304.166 dòng khớp từng phần); hồ sơ 28/28; tốc độ 10/10. Khóa tự tạo tại `data/config-encryption.key` (đã thêm vào `.gitignore`).
- Giao diện thật: `node .cutover/accept-ecus-cocodes-ui.mjs` 9/9 — bảng mã thật, B01/B30/B03/B02 tắt theo mặc định, tổng 22.145 / 304.166 dòng; tắt B05 → 10.771; hoàn tác không lưu; 390 px không tràn. Ảnh `.tmp/ecus-cocodes-ui` đã xem.
- Tài liệu vận hành: thêm mục khóa mã hóa vào `docs/operations/ecus-credentials.md` (sao lưu file khóa cùng CSDL).
- Ghi nhận: lưu Mã C/O với danh sách loại trừ rỗng thì máy chủ tự dùng lại mặc định B01/B02/B03/B30 (hành vi có sẵn) — người dùng bật cả 4 mã mặc định sẽ thấy chúng tắt lại sau khi lưu. Hiếm gặp, chưa sửa.

## Đợt 3 (Lan 2026-12-17 tối): lô G + H — XONG, đã nghiệm thu

- Lô G (máy chủ: xem trước chia đều theo trạng thái + `rowsByAction`; `restoreDeleted` cho ecus-commit/file-commit/job, `deletedSkipped`): Cursor `grok-4.7-high`. 9 file / 135 test máy chủ xanh; typecheck/lint/build.
- Lô H (giao diện: dòng "Đang hiển thị x/y dòng ở trạng thái này", ô "Khôi phục n tờ khai đã xóa" ở bước Xác nhận, dòng kết quả "Đã bỏ qua"): Antigravity `gemini-4-hydrogen-high`. 11 file / 228 test.
- Phiên chính sửa: dòng "Đang hiển thị x/y" hiện cả khi KHÔNG bị cắt (2 dòng "Không đổi" là bản cũ cùng tờ khai bị bản mới thay trong cùng lô — `superseded`, có từ trước, không có dòng chi tiết) → chỉ hiện khi `rowsTruncated`; test đỏ trước.
- API thật `node .cutover/accept-ecus-restore-deleted-api.mjs` 12/12: tự xóa mềm 1 tờ ngày 14/12 qua API, xem trước báo khôi phục 1, commit `restoreDeleted: false` → `deletedSkipped 1`, tờ vẫn đã xóa trong CSDL, xem trước lại vẫn báo 1; cuối kịch bản khôi phục lại tờ đó.
- AGENTS.md §8: thêm quy tắc "Lan bảo bật server = bộ máy thử PostgreSQL 5001 + 4180, không `pnpm dev`" (lần đầu phiên này bật nhầm `pnpm dev` dùng SQLite).

## Đợt 4 (Lan 2026-12-17 tối): phân luồng làm điểm KPI — lô I + J — XONG, đã nghiệm thu

- Lan chốt: cộng điểm cố định mỗi tờ theo luồng, mặc định 0 (Lan tự sửa sau, nhập số thập phân như 0.1). Tờ khai hủy do lỗi nhân viên: chỉ trừ khi nhập ở trang Điểm cộng trừ có số tờ khai (đang chờ Lan chốt cách trừ — xem cuối file).
- Giao bằng trình mới `.cutover/agent-run.mjs`: lô I Cursor `composer-2.5` 12,3 phút; lô J Antigravity `gemini-4-hydrogen-high` 7,7 phút; chạy song song.
- Lô I: `packages/domain/src/customsChannel.js` (chuẩn hóa + điểm + nhãn), migration 029 `customs_channel`, truy vấn ECUS thêm `md.PLUONG AS phan_luong` (+ nhận bản mặc định ngay trước là bản cũ để tự nâng cấp), ánh xạ/gộp QĐ-2/rà soát, kho PostgreSQL + reader, điểm ở `reportingKpiComputation.js` + `src/lib/rules.js` + `kpiExplain.js`, mặc định quy tắc máy chủ + domain.
- Lô J: khối "Cộng điểm theo phân luồng" trong `RuleBonusSection.jsx`, 4 dòng `ruleDiff`, cột "Phân luồng" trong mẫu Excel (bộ đọc Excel cũ đã có ánh xạ cột này).
- Phiên chính tự sửa: hàng Excel gửi lên máy chủ (`toFileImportRow`) làm rơi `phan_luong` — mỗi lô tưởng lô kia lo; test đỏ trước rồi sửa. Kho SQLite không lưu cột riêng (giống `customs_office_code`, chấp nhận).
- Kiểm chứng: domain/giao diện 8 file 114 test, máy chủ 8 file 163 test; typecheck 2 phía, lint máy chủ, build; migration 029 áp vào kho thử (`appliedCount 1, version 29`); `node .cutover/accept-ecus-channel-api.mjs 2026-12-15` 9/9 (108 tờ được lấp luồng xanh 87 / vàng 20 / đỏ 1 khớp ECUS; tổng KPI tháng 12 giữ 2.650,9; đồng bộ lần 2 không còn cập nhật). Ngày 16/12 cũng đã được lấp luồng.
- Triển khai thật: thêm migration 029 vào danh sách migration phải áp; tờ khai cũ cần đồng bộ lại để có luồng (lần đầu sẽ hiện nhiều "cập nhật").

## Đợt 5 (Lan 2026-12-17 đêm): lô K + L — XONG, đã nghiệm thu

- Lan chốt phiếu "Huỷ tờ khai · Do lỗi nhân viên" trừ CẢ điểm KPI của tờ + mức loại phiếu (−1,5/tờ). Form đã có sẵn ô "Tờ khai liên quan" (bắt buộc với nhóm Huỷ) — phiên chính đã kết luận sai trước đó vì chỉ đọc phần tính, chưa mở form.
- Lô L (Cursor `composer-2.5`, 13,5 phút): `customs_channel` trong API trang Tờ khai; `declarationPoints` cho `cancel_staff` theo quy tắc ngày tờ (`packages/domain/src/slipDeclarationKpi.js`, `server-v4/.../slipDeclarationPoints.ts`), migration 030 `declaration_points`, `kpiPoints` ở tra cứu tờ khai, nhập Excel cùng cách tính. Phiên chính sửa: chỉ đọc toàn bộ tờ khai khi phiếu là `cancel_staff` có gắn tờ (trước đó đọc ở mọi lần lưu phiếu).
- Lô K (Antigravity `gemini-4-hydrogen-high`, 12,5 phút): cột `Luồng` + xuất Excel + dòng `Phân luồng` ở chi tiết; khối phân luồng sắp lại một hàng như khối C/O; form/chi tiết phiếu hiện `Điểm của tờ khai: −x`.
- Kiểm chứng: máy chủ 9 file 286 test; giao diện 44 file 565 test; typecheck 2 phía, lint máy chủ, build; migration 030 áp vào kho thử (version 30); `node .cutover/accept-slip-cancel-points-api.mjs` 10/10 (tờ 0,8 điểm ⇒ phiếu −2,3; lỗi khách hàng +1,5; dọn phiếu thử — còn bản ghi xoá mềm như mọi phiếu đã xoá); ảnh màn Quy tắc KPI 1440/390 (không tràn) và danh sách tờ khai đã xem.
- Kho thử: đồng bộ lại 01–17/12/2026 để lấp luồng (1.118 cập nhật, 10 tờ mới từ ECUS): xanh 989, vàng 290, đỏ 34, rỗng 11.
- Sự cố trong lúc nghiệm thu: một lệnh chạy test bị shell làm mất danh sách file ⇒ vitest chạy toàn bộ test ngoài bộ chạy an toàn; phiên chính dừng ngay (không còn tiến trình vitest), chạy lại đúng cách bằng script.

## Việc mở ngoài spec

- Màn kết quả nhập ECUS hiện "Lô —" (thiếu mã lô) — có từ trước, chưa xử lý.
- Truy vấn "máy truyền" sau commit (`ECUS_OPERATOR_QUERY`): đo 17/12 — 1 ngày 1,2 s, 7 ngày 8,2 s (~16 ms/tờ). Chấp nhận được cho đồng bộ 1–2 ngày; tối ưu sau nếu cần.
- Tờ khai đã hủy: Lan quyết 17/12 VẪN TÍNH KPI, TRỪ tờ hủy do lỗi nhân viên. ECUS không có mã lý do có cấu trúc (HUY_MA_LY_DO rỗng; LyDoHuy là chữ tự do, 79/105 tờ từ 2025 để trống) ⇒ không tự nhận ra được; cần đánh dấu tay — chờ Lan chọn phương án.
