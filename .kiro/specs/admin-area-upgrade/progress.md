# Progress: admin area upgrade ("Quản trị") and shell leftovers

Epic bead: `cng-gtdy`. Ledger of the run, newest entry on top. After every task append: task id,
bead id, commit hash, the last lines of each Verify command, decisions taken under rule 5 of
`tasks.md`, and anything left open.

## Status

- Spec written and approved by Lan on 2026-12-14 (decisions L1 to L12). Done: A0–A5, B1–B6, C1–C3,
  D1–D6, E1–E4, F1, F2, G1, G2, G3 — spec xong. Nghiệm thu G1–G3 ngày 2026-12-16 tìm 2 lỗi chặn
  go-live và 7 lỗi nên sửa, đã sửa cả 9 với test hồi quy; 3 việc còn lại ở bead cng-gtdy.22/.23/.24.
  Migration 028 is applied on the test stack (schema version 28).
- Related beads: `cng-gtdy` (epic), `cng-1clf` (later idea: popup AI assistant bot; not part of
  this spec).

## Facts the executor needs (checked on 2026-12-14; check again if a task depends on one)

- Branch `feat/system-redesign-2026`, last commit before this spec `cb6a05d`. Never push.
- Test stack: API `http://127.0.0.1:5001`, UI `http://127.0.0.1:4180`, PostgreSQL on host port
  **25433** (Windows reserved 5433 after a hibernate; the value lives in `.env.cutover.local` and
  `docker-compose.cutover.yml`, both gitignored). Schema version 28 since A4. Never trigger an ECUS sync
  there: it talks to the real ECUS.
- Accounts on the test stack: `admin` (role admin), `demo.creator` (manager), `Nhanvien`
  (staff); four more rows have `status = 'deleted'`.
- Database: 33 tables, 21 MB; reading everything through `pg` took 300 ms; 15 foreign keys, 10
  sequences, 1 view (`declaration_operator_view`), no generated column. The runtime role has
  SELECT, INSERT, UPDATE, DELETE on every table and USAGE, SELECT on sequences; it has no
  TRUNCATE on 11 tables (`customs_agencies`, `declaration_operator_decisions`,
  `declaration_operators`, `ecus_machine_owners`, `ecus_machines`, `hq_office_catalog`,
  `kpi_rule_set_history`, `kpi_rule_timeline`, `mst_operator_modes`, `team_events`,
  `team_memberships`) and no UPDATE (so no `setval`) on 5 sequences. Migrations run under a
  separate, stronger role (`.cutover/run-migration.mjs`).
- Every active account stores a full map of the 17 old permission keys in
  `permissions_override` (so role-template changes alone never reach existing accounts).
- Columns used by `design.md`: `declarations(declaration_no, declaration_no_raw, declared_at,
  company_name, staff_name_snapshot, deleted_at)`, `kpi_adjustments(status, deleted_at,
  month_start, staff_name_snapshot, history_jsonb)`, `import_jobs(source, status, file_name,
  actor, finished_at, updated_at, result_jsonb)` with status `queued | running | completed |
  failed`, `team_members(full_name, aliases, left_on, active)`, `team_memberships(member_id,
  team_id, valid_during)`, `mst_assignments(tax_code, company_name, person_import_name,
  person_export_name, valid_during, status)`, `auth_accounts(username, role, display_name,
  permissions_override, member_id, status, created_at, updated_at)`, `auth_sessions(session_token,
  username, created_at, expires_at)`, `config_documents(config_key, document,
  updated_by_account_id)`, `_migrations(version, name, checksum)`. Event tables carry
  `actor_username` and `occurred_at` (`kpi_rule_set_history`: `saved_at`).
- Role keys: `admin`, `manager`, `lead`, `staff`. Today `mergePermissions` forces
  `accountManage` from the role (design 3.2 P0).
- Import page tabs: `list`, `import`, `history`, `settings` (param `importTab`). Declaration list
  flags include `noStaff` and `duplicate`; `range=all` is valid.
- Existing tests to read before changing their subject: `tests/server-v4/authRoutes.test.js`,
  `postgresAuthStoreDeleteAccount.test.js`, `moduleCatalog.test.js`, `migrationFiles.test.ts`,
  `alertsRoutes.test.js`; `tests/notificationCenter.test.jsx`, `notificationAccess.test.js`,
  `commandCenter.test.jsx`, `useCommandCenterState.test.jsx`, `chunkStrategy.test.js`,
  `appShellNavigation.test.js`, `accountRoles.test.js`, `e2e.login-import.test.jsx`.
- Scripts already present (gitignored `.cutover/`): `measure-admin-before.mjs` (request counts
  and screenshots of the old pages), `check-admin-mockup.mjs` (45 checks on `mockup.html`),
  `accept-lib.mjs`, `accept-public-viewer-api.mjs`, `run-migration.mjs`, `start-api.ps1`,
  `run-ui.ps1`.
- Known bookkeeping warnings of `pnpm bd:check` that are not yours: beads `cng-0jr`,
  `cng-7ft6.6`, `cng-sr1.6` are in progress outside the active slice.

## Baseline before the work (from the investigation; task A0 measures again on a fresh build)

- Requests when opening a page (admin, test stack): Sức khoẻ dữ liệu 7 (2 answer 503), Tài khoản 4,
  Nhật ký 9, Lịch sử xuất 3, Trợ lý AI 10 (4 answer 503); the bell 5 on app start.
- Chunks (build of 2026-12-10): `vendor-misc` 627 KB preloaded and containing SheetJS; preloaded
  JS about 1,315 KB; CSS 199 KB; old admin chunks 218 KB in total.

## A0 baseline (measured 2026-12-14 on commit 207ca9f, build 20:24)

`node .cutover/measure-admin.mjs`:

```
preloadJsKB=1286 preloadCssKB=194 adminChunksKB=213
preloaded files: common-CHJkDPJE.js:169KB index-BaOGO8DJ.js:99KB index-CGUvqGui.css:194KB vendor-form-Bbop0Btk.js:52KB vendor-lucide-CTng3vsa.js:33KB vendor-misc-6MznrPMW.js:612KB vendor-radix-BTa4g6na.js:136KB vendor-react-dom-DF-MOsi8.js:184KB
vendor chunks: vendor-form-Bbop0Btk.js:52KB vendor-lucide-CTng3vsa.js:33KB vendor-misc-6MznrPMW.js:612KB vendor-radix-BTa4g6na.js:136KB vendor-react-dom-DF-MOsi8.js:184KB vendor-recharts-BiXZPBrl.js:326KB
admin chunks: AccountManager-gUXM6FV2.js:31KB AiAssistant-BkgU2ZkU.js:78KB AuditLog-CClgbF6i.js:23KB DataHealthDashboard-6mqJ1C4E.js:63KB ExportAuditReport-B4m46ysk.js:19KB
```

Targets for task F1: preloadJs at most 900 KB (−30% of 1286), admin chunks at most 110 KB.

Request counts of F14 (captured 2026-12-14, admin login): opening "Sức khoẻ dữ liệu" costs
7 requests (2 answer 503), "Tài khoản" 4, "Nhật ký" 9, "Lịch sử xuất" 3, "Trợ lý AI" 10
(4 answer 503). The bell sends 5 requests at app start.

Build evidence (PowerShell): `[build 1/3 build:server-v4] PASS`, `[build 2/3 vite build] PASS`,
`[build 3/3 build:server-v4 (lại)] PASS`, `=== Build: PASS | RAM trống thấp nhất 11.5 GB`
(log `.tmp/test-runs/20261214-202414-build`).

## Log

### G1–G3 — nghiệm thu, soát mã, đóng spec (2026-12-16; người nghiệm thu: model mạnh hơn)

- Phạm vi: 27 commit từ `23c496b` (A0) tới `e2636f6` (F2) trên `feat/system-redesign-2026`; cây mã
  sạch lúc bắt đầu. Không tin lời "đã xong": mọi lệnh chạy lại trên bản build mới
  (`build:safe` 00:46, rồi build lại 01:36 sau khi sửa), hệ thống thử API 5001 + preview 4180,
  kho thử cổng 25433.
- Cổng kiểm chứng trên bản build mới (trước khi sửa):
  - `node .cutover/accept-admin-api.mjs` lần 1 → `RESULT: PASS (35 checks)`; lần 2 →
    `RESULT: PASS (35 checks)`.
  - `node .cutover/accept-public-viewer-api.mjs` → `39 PASS, 0 FAIL`.
  - `node .cutover/measure-admin.mjs` → `preloadJsKB=698 preloadCssKB=158 adminChunksKB=83`.
  - `node .cutover/measure-admin.mjs --api --page` → `api overview: n=20 p95=89ms min=77ms max=91ms non200=0`,
    5/5 view `endpoints=1 requests=1 bad=0`, `page-mode: PASS — one endpoint per view, no 4xx/5xx`.
  - Dump an toàn trước: `pg_dump` trong container `kpi-cutover-db` → `.tmp/cutover-before-c3.sql`
    (5.558.992 byte, 36 bảng, kết thúc "dump complete"). Rồi
    `node .cutover/accept-admin-backup-api.mjs` → `RESULT: PASS (22 pass, 0 fail)`; sao lưu 674 ms,
    khôi phục 1567 ms; LIST COMMIT 14.2 giữ nguyên 1→1.
- G1 trên trình duyệt (Playwright 1 worker, preview production, kịch bản `.cutover/g1-*.tmp.mjs`,
  ảnh `.tmp/g1-shots/`, đã mở và xem từng nhóm ảnh, so với `mockup.html`):
  - Quản trị viên: 5 mục × 1440/1024/768/390 × sáng/tối/tương phản cao = 60 ảnh,
    `RESULT p2 admin: 240 pass` — không cuộn ngang, không request lỗi, không lỗi console, URL giữ `view`.
  - Quản lý chỉ có `auditView` + `dataHealthView` (`accept-g1-ql`): chỉ thấy 2 mục, mở
    `view=accounts` về `status`, 96/97 (lỗi là phép đo R12.4 sai mốc, đo lại đúng mốc → đạt).
  - Nhân viên (`accept-g1-nv`): không có Quản trị, có chuông, không gọi `admin/inbox`,
    Ctrl K không có nhóm Tài khoản — 36/36 ảnh + 7/7 kiểm.
  - Khách: 6 ảnh, không gọi `/api/v4/admin/*` (trừ search), không 401/403, không chuông, không Quản trị.
  - Đổi mật khẩu bắt buộc (2 tài khoản mới): mật khẩu tạm đúng dạng `Kpi-xxxx-xxxx`, Escape và bấm
    ngoài không đóng, không có nút Hủy, câu lỗi nhập lại khớp nguyên văn.
  - Ca dùng sai: sai mật khẩu 10 lần (câu "Còn 9 lần thử" … "tạm khóa … 5 phút", lần 11 đúng mật
    khẩu vẫn khóa; đặt lại mật khẩu mở khóa ngay); gỡ quyền người quản lý tài khoản cuối cùng →
    câu `last_admin`, ô được tick lại; tự khóa mình bị chặn; tải lên file không phải bản sao lưu →
    câu `backup_invalid`, không để lại file; gõ `KHOI PHUK` → nút Khôi phục tắt, không có lần khôi
    phục nào; bấm "Sao lưu ngay" dồn dập → mỗi lần chạy xong mới nhận lần kế, không chạy chồng,
    không 5xx; link cũ `?tab=health|accounts|audit|export-audit|ai` 5/5 đúng; mở
    `?tab=admin&view=accounts` khi chưa đăng nhập → về Báo cáo (đúng 2.3); xem thử → banner, request
    ghi bị 403 `view_as_read_only`, "Thoát xem thử" trở lại; chặn máy giả `10.9.9.9` (qua
    X-Forwarded-For) → màn hình "Máy này đã bị chặn", bỏ chặn mở lại được; chặn loopback → 409 đúng câu.
- G2 — phát hiện (file:dòng tại HEAD `e2636f6`) và xử lý:
  - **Chặn go-live, đã sửa** B1 (L10, design 13.10): sự kiện `account/session.revoked` có câu
    "Đăng xuất {u} khỏi máy {máy}" (IP/tên máy) nhưng khu vực `account` nên người chỉ có "Xem nhật ký"
    đọc được trong danh sách, chi tiết, CSV, "Hoạt động gần đây" (thấy thật trên trình duyệt và CSV).
    `logSources/sysSource.ts:63`, `logDetail.ts:323`. Sửa: nguồn `sys` loại `action <> 'session.revoked'`
    và chi tiết trả 404 cho người không có `accountManage`. Test: `adminLogSources.test.js`,
    `adminLogRoutes.test.js` (2 + 2 ca mới, đỏ trước).
  - **Chặn go-live, đã sửa** B2 (R6.4, design 5.1/5.2): port `readBackupStatus` không được nối ở
    đâu (`adminOverviewRoutes.ts:68-95`) → ô "Bản sao lưu gần nhất" luôn "—" và sự cố
    `backup-stale` không bao giờ bật (sao lưu lỗi/trễ không ai biết, chuông cũng không báo). Test
    route cũ chỉ kiểm "có khóa backup". Sửa: `createBackupStatusReader` trong `overviewReaders.ts`
    (cài đặt + sự kiện `backup/created`/`failed`), một lần đọc dùng chung cho ô sao lưu và rule.
    Test: 4 ca reader + 2 ca route (đã chứng minh đỏ trên mã HEAD).
  - **Nên sửa, đã sửa** M1: hai quản trị viên cùng sửa quyền một tài khoản → quyền người kia vừa
    cấp bị mất không báo (thấy thật: `importUpload=false` sau khi A cấp). Nguyên nhân: panel gửi cả
    bản đồ 17 quyền (`AccountPanel.jsx:109-111`), máy chủ ghép lên mẫu vai trò. Sửa: panel chỉ gửi
    ô vừa đổi; `authService.ts` ghép phần gửi lên TRÊN quyền hiện tại. Test máy chủ + client (test
    client cũ ghim "full map" được viết lại theo hành vi đúng).
  - **Nên sửa, đã sửa** M2: phiên tạo sau khi tự đổi mật khẩu không có IP/máy/trình duyệt
    (`authService.ts:717`) — mọi tài khoản mới đều qua bước này nên mục Truy cập hiện "Không rõ".
  - **Nên sửa, đã sửa** M3: câu nhật ký đổi quyền hiện mã tiếng Anh ("bớt adjustApprove, …")
    (`authService.ts:452-457`). Nhãn quyền design 3.1 gom vào `packages/domain/src/accountRoles.js`
    `PERMISSION_LABELS`, dùng chung cho câu sự kiện và chi tiết nhật ký. Các dòng cũ đã ghi giữ nguyên
    (nhật ký không sửa).
  - **Nên sửa, đã sửa** M4: chuông không đóng bằng Escape, nút không có `aria-expanded`, icon thiếu
    `aria-hidden` (`NotificationCenter.tsx`). M5: tiêu đề in hoa giãn chữ (khung chuông, nhóm quyền,
    nhóm Ctrl K, dòng "Lỗi runtime" ngoài copy 10.9). M6: hai luật client đọc vai trò
    (`localAuth.js:687` tải danh sách tài khoản chỉ khi vai trò admin; "Không cần" theo vai trò ở
    `AccountPanelSections.jsx:51`, `AdminAccountsView.jsx:274`) → theo quyền `accountManage`.
    M7: bảng Nhật ký xuống dòng ở cột ngắn (dòng ~54 px, mockup 1 dòng) → cột ngắn `whitespace-nowrap`.
  - **Mở bead**: `cng-gtdy.22` chữ nút tìm "Tìm kiếm..." và nhãn đọc màn hình "Command Center" chưa
    theo copy 10.7 (đụng helper Playwright); `cng-gtdy.23` `saveAccounts` ghi lại cả bảng — hai quản
    trị sửa HAI tài khoản khác nhau cùng lúc vẫn có thể ghi đè (kiến trúc có từ trước spec);
    `cng-gtdy.24` khóa i18n chết `ai.*`, `backup.*`, `audit.*`… còn trong `i18n.js` (xong 2026-12-16: xóa 302 khóa không còn chỗ gọi, giữ 103 khóa đang hiện).
  - **Góp ý, hoãn (ghi tại đây)**: thứ tự middleware lệch 7.3 (responseTimer đứng đầu, bảo trì trước
    xem thử — vô hại); `accessTracker` lấy token xem thử thay cho `kpi_session`; đăng nhập sai tên
    lưu nguyên chuỗi gõ vào `system_events` (nếu gõ nhầm mật khẩu vào ô tên) và trả lời nhanh hơn
    (dò được tên tồn tại); upload nhận 64 MB vào bộ nhớ trước khi kiểm quyền; xóa tên máy ghi
    "Đặt tên máy {ip}: " cụt; ô `input[type=file]` ẩn trùng tên đọc màn hình với nút "Khôi phục từ
    file"; ô Ctrl K nhận focus sau ~150 ms (gõ ngay có thể mất ký tự đầu); R7.4 khi bật xem không
    đăng nhập: link Quản trị mở lúc chưa đăng nhập về Báo cáo rồi không quay lại sau đăng nhập (đúng
    2.3 nhưng còn tham số `view` thừa); bảng Sao lưu ở 768 px phải cuộn mới thấy nút "Tải về".
  - Soát bất biến design 13: (1) không luật truy cập nào đọc `role` trừ P10 và mẫu vai trò — đạt
    sau M6; (2) không UPDATE/DELETE bảng sự kiện ngoài migration cũ — đạt; (3) mọi đường lỗi của
    khôi phục đều ROLLBACK trong `restoreRunner.ts:306-433`, bật/tắt bảo trì trong `finally` — đạt;
    (4) token/hash/mật khẩu tạm không vào log, `system_events` (payload chỉ `{ username }` hoặc
    `{ added, removed }`), danh sách tài khoản dùng whitelist, phiên chỉ trả 16 ký tự sha256 — đạt;
    (5) xem thử không ghi được (guard + thử thật 403) — đạt; (6) bốn middleware chỉ làm trong bộ nhớ
    — đạt; (7) câu trên màn hình — lệch nhỏ ở Ctrl K (bead .22) và dòng "Chi tiết kỹ thuật" của màn
    hình lỗi; (8) grep gates trên 115 file `src/` spec đụng: không palette thô, hex, transition-all,
    backdrop-blur, window.prompt/confirm, emoji — đạt; (9) khách — đạt; (10) L10 — đạt sau B1;
    (11) khôi phục chỉ dùng SELECT/INSERT/UPDATE/DELETE + nextval, đường file khóa bằng mẫu tên — đạt.
  - Nhận xét từng nhóm commit: A0–A5 đạt; B1–B6 đạt trừ B4 (thiếu nối `readBackupStatus`, B2) và B2
    (luật L10 sót `session.revoked`, B1); C1–C3 đạt (khôi phục chắc chắn, 22/22); D1 đạt trừ ô sao lưu
    (hệ quả B2); D2 đạt trừ mật độ bảng (M7); D3 đạt trừ ghi đè quyền (M1) và "Không cần" theo vai trò
    (M6); D4–D6 đạt; E1 đạt; E2 đạt trừ Escape/in hoa (M4/M5); E3 đạt trừ copy nút (bead .22); E4 đạt
    trừ dòng "Lỗi runtime"; F1–F2 đạt.
- Kiểm lại trên trình duyệt sau khi sửa (build 01:36): `RESULT p5: PASS (10 pass, 0 fail)` (ô sao lưu
  "01:14 hôm nay", chuông Escape + `aria-expanded`, dòng Nhật ký ≤ 44 px, phiên sau đổi mật khẩu có IP
  và "Chrome trên Windows", câu đổi quyền tiếng Việt); `RESULT p4 concurrent: PASS (3 pass)`;
  pha 3 chạy lại 70/71 (chỉ còn R7.4 khách, ghi góp ý), dòng L10 và CSV sạch.
- R9.4 (so quyền thực tế từng tài khoản trước/sau 028): A4 đã ghi `COMPARE: 7 tai khoan kiem tra,
  0 van de` lúc chạy migration (ảnh chụp "trước" không giữ lại). G1 tính lại độc lập bằng
  `accountRoles.js` trước A2 (`git show abf4717~1`) cộng quyền ẩn theo vai trò (F16/F17) so với luật
  mới, trên dữ liệu tài khoản hiện tại: `R9.4: 7 tai khoan co tu truoc migration 028, 0 tai khoan doi
  quyen thuc te` (admin 16=16, demo.creator 12=12, Nhanvien 5=5, 4 tài khoản accept đã xóa khớp).

- G3 — cổng cuối (chạy tuần tự, không chồng nhau):
  - `pnpm lint` → `✖ 2 problems (0 errors, 2 warnings)` (2 cảnh báo có từ trước); `pnpm run
    typecheck:frontend` rc=0; `pnpm run typecheck:server-v4` rc=0.
  - `pnpm test:safe:all` → `=== Tổng tất cả: PASS | 8 lô | file 686 pass, 0 fail, 0 skip (686) | test
    7649 pass, 0 fail, 1 skip (7650) | 375.4 s` (log `.tmp/test-runs/20261216-014426-all`; +19 ca hồi quy).
  - `pnpm run build:safe` → `=== Build: PASS` (log `.tmp/test-runs/20261216-015140-build`).
  - Trên bản cuối: `accept-admin-api` → `RESULT: PASS (35 checks)` hai lần; `accept-public-viewer-api`
    → `39 PASS, 0 FAIL`; `measure-admin --api --page` → `p95=86ms`, `page-mode: PASS`;
    `accept-admin-backup-api` → `RESULT: PASS (22 pass, 0 fail)` (khôi phục 1501 ms).
  - Dọn dữ liệu thử: xóa hẳn 8 tài khoản `accept-…` (5 tài khoản sót từ các lượt trước + 3 của G1) và
    9 phiên của chúng, máy giả `10.9.9.9`, 6 bản sao lưu thủ công của G1; còn lại bản `upgrade`
    09:16 15/12. So số dòng trước/sau mọi bảng: bảng nghiệp vụ không đổi, LIST COMMIT 14.2 giữ
    nguyên (1); `auth_sessions` +36 là phiên của `admin` do các script đăng nhập (tự hết hạn sau
    7 ngày); `system_events` +202 (nhật ký giữ mãi). Tài khoản `d4viewas` (đã xóa mềm, của D4) để
    nguyên chờ Lan quyết.
  - Bead: D1 `cng-gtdy.19` còn mở dù đã commit `07f306a` → đóng; epic `cng-gtdy` đóng; việc tiếp theo
    ở `cng-gtdy.13`, `.22`, `.23`, `.24`, `cng-lpvv`.

| Yêu cầu | Kết quả | Bằng chứng |
|---|---|---|
| R1 Một trang Quản trị | Đạt | rail 1 mục theo quyền; quản lý thấy 2 mục; URL `view/account/event/mode`; link cũ 5/5; mỗi mục 1 request, không 4xx/5xx |
| R2 Tình trạng hệ thống | Đạt sau sửa B2 | câu tình trạng, 6 việc cần xử lý có nút, nguồn dữ liệu, kho, tốc độ, khách; ô sao lưu trước sửa "—" |
| R3 Nhật ký | Đạt sau sửa B1, M3, M7 | 1 bảng gộp, lọc, panel chi tiết `event=`, CSV; L10 lộ tên máy trước sửa |
| R4 Truy cập | Đạt (4.5 chỉ test đơn vị) | phiên/máy/lịch sử; đặt tên, chặn, bỏ chặn, màn hình chặn; cảnh báo chuyển tiếp không tái hiện được trên hệ thống thử |
| R5 Tài khoản | Đạt sau sửa M1, M6 | bảng trước, tạo bằng hộp thoại, mật khẩu tạm, guard người cuối, tự khóa bị chặn |
| R6 Sao lưu | Đạt sau sửa B2 | sao lưu tay, tải lên, khôi phục + hoàn tác 22/22; sự cố sao lưu trễ trước sửa không bao giờ bật |
| R7 Đăng nhập, phiên | Đạt; 7.4 một phần | form, khóa 10 lần, đổi bắt buộc, 2 phiên song song; khách mở link Quản trị về Báo cáo (2.3) |
| R8 Chuông, Ctrl K, vỏ | Đạt sau sửa M4, M5; copy Ctrl K → bead .22 | chuông 4 hộp thư, Ctrl K tìm tờ khai `10888…`, tên, tài khoản theo quyền |
| R9 Quyền và vai trò | Đạt sau sửa M6 | 17 khóa; P1–P8; R9.4 7 tài khoản 0 thay đổi |
| R10 Đ1–Đ8 | Đạt | todo nhân viên chưa có tài khoản, đối chiếu ban đêm, tốc độ, khách, xem thử, chặn máy |
| R11 Đã bỏ | Đạt (khóa i18n chết → bead .24) | không file/route/chunk AI; `src/` sạch `pushAuditLog`/`audit_logs_v1` |
| R12 Hiệu năng | Đạt | preload 698 KB (−46% so với 1286), admin 83 KB, p95 89 ms, dòng đầu Nhật ký cách thanh trên cùng < 220 px |
| R13 Không hồi quy | Đạt | lint 0 lỗi, 2 typecheck sạch, `test:safe:all` và `build:safe` dưới đây; viewer 39/0; chỉ thêm migration 028 |

### F2 — release-note.md + chuỗi kiểm cuối (2026-12-16; bead cng-gtdy.21)

- Done (tasks F2):
  - `release-note.md` (mới, tiếng Việt đơn giản, đúng 3 phần spec yêu cầu): người dùng thấy gì
    khác (5 mục Quản trị mới, đăng nhập/đổi mật khẩu, chuông 4 hộp thư, Ctrl K, xem-thử, màn
    hình lỗi, trang mở nhanh hơn); cách xem thử từng view với tên copy khớp UI thật (Tình trạng
    hệ thống / Nhật ký / Truy cập / Tài khoản / Sao lưu; nút `Sao lưu ngay` / `Đổi thư mục` /
    `Tải về`); việc quản trị viên phải làm sau deploy — chạy migration 028 bằng
    `node .cutover/run-migration.mjs`, chọn thư mục sao lưu, bảo proxy chuyển tiếp địa chỉ khách
    (X-Forwarded-For), và lưu ý vai trò không còn tự cấp quyền (không ai mất hay được thêm quyền
    nhờ migration dọn override một lần).
  - `.cutover/measure-admin.mjs` sửa một lỗi phát hiện khi chạy đúng lệnh spec: `process.exit(0)`
    cuối mode `--api` khiến `--page` không bao giờ chạy khi gọi chung `--api --page` một lệnh —
    giờ cả hai mode chạy tuần tự trong cùng lời gọi (file nằm trong `.cutover/` gitignored nên
    không vào commit, nhưng đây là lệnh verify của spec).
- Verify — last lines của từng lệnh (đúng yêu cầu tasks F2):
  - `pnpm test:safe:all` → `=== Tổng tất cả: PASS | 8 lô | file 686 pass, 0 fail, 0 skip (686) |
    test 7630 pass, 0 fail, 1 skip (7631) | 381.6 s | RAM trống thấp nhất 8.2 GB` (rc=0; log
    `.tmp/test-runs/20261215-235130-all`).
  - `pnpm lint` → `✖ 2 problems (0 errors, 2 warnings)` (rc=0; 2 warnings pre-existing baseline).
  - `pnpm run typecheck:frontend` → rc=0 (tsc không in gì khi xanh).
  - `pnpm run typecheck:server-v4` → rc=0.
  - `pnpm run build:safe` → `=== Build: PASS | RAM trống thấp nhất 9.4 GB` (rc=0; log
    `.tmp/test-runs/20261215-234709-build`).
  - `node .cutover/accept-admin-api.mjs` → `RESULT: PASS (35 checks)` (rc=0; system_events tăng
    +21 rows đúng kỳ vọng, accounts/sessions nguyên, test row xóa sạch).
  - `node .cutover/accept-admin-backup-api.mjs` → `RESULT: PASS (22 pass, 0 fail)` (rc=0; sao lưu
    830 ms, khôi phục 1779 ms, LIST COMMIT 14.2 giữ nguyên 1→1, 3 file sao lưu của script đã xóa).
  - `node .cutover/accept-public-viewer-api.mjs` → `39 PASS, 0 FAIL` (rc=0; key nhạy cảm đều 401).
  - `node .cutover/measure-admin.mjs --api --page` → `api overview: n=20 p95=88ms min=77ms
    max=104ms non200=0` + 5/5 view `endpoints=1 requests=1 bad=0` +
    `page-mode: PASS — one endpoint per view, no 4xx/5xx` (rc=0).
- Quyết định kỹ thuật tự chịu (quy tắc 5):
  - Test stack dựng bằng `.cutover/start-api.ps1` + production preview 4180 như F1; probe endpoint
    đúng `/api/v4/auth/login` (400 = sống), không phải `/api/system/health` (không tồn tại — 404).
  - Accept chain chạy tuần tự trong một batch file (lockout test của admin-api có sleep, tránh
    chạy song song đụng tài khoản test nhau).
  - Dừng stack sau verify bằng taskkill theo port 5001/4180 — đã xác nhận cả hai 000 (connection
    refused) trước khi dọn dẹp.

### F1 — lighter first load: vendor-xlsx chunk + measure --api/--page (2026-12-16; bead cng-79ep)

- Done (design 12; tasks F1):
  - `src/build/chunkStrategy.js`: them category `vendor-xlsx` (pattern `/^xlsx$/`, priority 4 —
    disjoint voi moi pattern khac nen chi can thang vendor-misc=1). xlsx (~420 KB minified) truoc
    bi ep chung vao vendor-misc nen bi preload du business code chi dung no qua lazy graph
    (loadXlsx, import wizard, declarations export). Sau tach: vendor-misc con 176 KB (chi giu
    sonner + cmdk nho, deu eager — khong con package lazy-only nao tren ~60 KB nen khong tach
    them, dung design 12).
  - `tests/chunkStrategy.test.js`: 3 rows moi cua spec (module trong `node_modules/xlsx/` ->
    vendor-xlsx; pnpm store path xlsx -> vendor-xlsx; xlsx khong bao gio roi vao vendor-misc hay
    vendor-react-dom) — viet DO truoc (fail 3/3 vi chua co category), implement xong xanh 39/39
    ca property test.
  - `.cutover/measure-admin.mjs` viet lai 3 mode: dist (mac dinh), `--api`, `--page`.
    - dist: admin regex sua thanh STARTS-WITH `Admin|DataHealthDashboard|AccountManager|
      AuditLog|ExportAuditReport|AiAssistant` dung design 12 (regex cu khong match ten chunk
      hien tai nen adminChunksKB bao 0 sai).
    - `--api`: login admin qua accept-lib, GET /api/v4/admin/overview 20 lan, in p95/min/max.
    - `--page`: Playwright qua `@playwright/test` (repo khong co dependency `playwright` truc
      tiep), login form that, do tung view admin: click tab/muc, dem API requests toi khi
      endpoint dau tien cua view tra ve 200 + them 1.2s render. PASS criterion dem DISTINCT
      endpoint paths (bo query) = 1 moi view — vi vite dev server double-fire cung endpoint
      duoi React StrictMode (noise), con production preview requests == endpoints == 1.
- Verify (command output):
  - `pnpm exec vitest run tests/chunkStrategy.test.js tests/properties/chunkCategorization.
    property.test.js`: 39/39 pass (2 files).
  - `pnpm run build:safe`: PASS 3/3 buoc (log .tmp/test-runs/20261215-225659-build).
  - `node .cutover/measure-admin.mjs`: `preloadJsKB=698 preloadCssKB=158 adminChunksKB=83` —
    preloadJs giam 46% so voi A0 (1286 -> 698, muc tieu toi thieu -30% tuc <=900); vendor-xlsx
    VANG MAT khoi preload list (chi con common 63, index 123, vendor-lucide 27, vendor-misc 176,
    vendor-radix 125, vendor-react-dom 184); adminChunksKB=83 <= 110 (6 chunk Admin*).
  - `--api` tren test stack that: `n=20 p95=109ms min=77ms max=121ms non200=0` — duoi 300ms.
  - `--page` tren production preview (vite preview port 4180, proxy /api sang 5001): 5/5 view
    endpoints=1 requests=1 bad=0 — `page-mode: PASS — one endpoint per view, no 4xx/5xx`.
  - Production preview mo duoc (khong blank page — stop condition sach) va export Excel bao
    cao KPI tai file: `bao-cao-kpi-01-12-2026-31-12-2026.xlsx` 190559 bytes (~186 KB) — day
    cung la bang chung vendor-xlsx chunk lazy-load dung tren production sau khi tach.
  - `pnpm lint`: 0 errors, 2 warnings pre-existing (baseline). `pnpm run typecheck:frontend`:
    exit 0.
  - Full suite `pnpm test:safe:all`: PASS | 8 lo | file 686 pass, 0 fail (686) | test 7630 pass,
    0 fail, 1 skip (7631) | 371.8 s (log .tmp/test-runs/20261215-231346-all).
- Quyet dinh ky thuat tu chiu (quy tac 5):
  - `--page` do tren production preview thay vi vite dev: spec chi noi "port 4180", ma dev mode
    StrictMode khien moi view fire 2 lan cung endpoint nen KHONG BAO GIO dat "one request per
    view" — do production moi la hanh vi nguoi dung that. Ghi chu trong header script.
  - Khong tach them package nao khac: sau khi xlsx ra khoi, vendor-misc chi con 176 KB voi
    sonner/cmdk nho va eager — design 12 chi yeu cau tach package lazy-only tren ~60 KB.
  - Priority 4 cho vendor-xlsx: patterns disjoint nhau nen moi gia tri > vendor-misc(1) deu
    dung; khong anh huong thu tu load.
  - vite preview tren stack test proxy /api duoc (server.proxy trong vite.config ap dung cho
    ca preview trong vite version hien tai — xac nhan bang content-type application/json) nen
    khong can sua vite.config.
- Mo lai cho slice sau / beads: khong co gi moi — 2 failures pre-existing cua lazy-tab-shell
  van nam o bead `cng-lpvv` nhu da ghi o E4.

### E4 — token sweep shell files + error boundary copy 10.9 (2026-12-16; bead cng-9n2r)

- Done (design 10.9, 11.3 hai muc cuoi; tasks E4):
  - `src/components/errorBoundaries/RuntimeErrorBoundary.jsx` viet lai: copy 10.9 (tieu de
    `Trang nay gap loi`, than `Tai lai trang. Neu van loi, bao quan tri vien kem thoi diem xay
    ra.`, nut `Tai lai trang`) o ca hai muc `panel` va `page`; nut goi `window.location.reload()`
    that thay vi reset state cu (copy moi noi tai lai trang nen nut phai tai lai trang — Lan
    chot phuong an nay khi duoc hoi); panel dung semantic tokens (`--ds-danger-*` / surface).
  - Bo copy overrides o 3 use sites (`src/AppRoot.jsx`, `src/components/appShell/AppShellFrame.tsx`,
    `src/components/KPICalculator.tsx`) de mot copy thong nhat; xoa dead i18n keys `shell.error.*`
    trong `src/lib/i18n.js` (khong con ai dung sau khi boundary tu giu copy).
  - Token sweep (raw palette -> `--ds-*`, khong them token moi): `src/components/PageSkeleton.tsx`,
    `src/components/ThemeToggle.tsx` (hover dung `--ds-surface-muted` vi `--ds-surface-raised`
    trung mau card trong light mode nen hover cu vo hinh), `src/components/CommandCenter.tsx`,
    `src/components/command-center/CommandCenterFooter.jsx`, `CommandCenterResultsList.jsx`,
    `CommandCenterSearchInput.jsx` — bo `backdrop-blur` theo convention overlay cua repo
    (`bg-black/50` nhu `ui/dialog.tsx`); 4 file stray cua F15 (`src/App.tsx`,
    `src/components/appShell/AppShellAsyncStates.jsx`,
    `src/components/mst-assignment/table/PageSizeControl.jsx`,
    `src/components/reporting/CompanySummaryTable.jsx`).
  - Fix blast radius E1 trong playwright helpers (nho, block verify — quy tac §0):
    `tests/playwright/utils.js` `loginAsAdmin` van tim copy login cu (`Dang nhap quan tri`,
    placeholders) nen khong spec nao dung no chay duoc — doi sang nut `Dang nhap` (exact,
    tranh strict-mode voi nut submit trong modal), fill theo label `Ten dang nhap` / `Mat
    khau`, va dau hieu da dang nhap la trigger cua AccountMenu (vi `Dang xuat` gio nam trong
    dropdown, khong hien san); `tests/playwright/runtime-login-smoke.spec.js` 2 copy fixes
    cung dang. `tests/playwright/lazy-tab-shell.spec.js` cap nhat copy error boundary 10.9.
- Verify (command output):
  - Grep gates UI skill 11.5 (raw palette `slate-|zinc-|neutral-|stone-|gray-`, `bg-white`,
    `bg-black`, `text-white`, `backdrop-blur`, `outline-none`) tren tat ca file da dung: in ra
    khong gi — DONE-when cua spec dat.
  - `pnpm exec vitest run` batch cac file da dung (runtimeErrorBoundary, kpiCalculator.
    errorBoundary, appRoot.errorBoundary, commandCenter, useCommandCenterState, reportLinks):
    34/34 pass; boundary tests pin copy 10.9 + hanh vi reload moi (4/4).
  - `pnpm lint`: 0 errors, 2 warnings pre-existing (baseline — adminBackupRoutes.test.js zlib,
    adminDataCheck.test.js fn).
  - `pnpm run typecheck:frontend`: exit 0 (chay mot minh vi chay song song bi OOM exit
    2147483651 nhu da gap o E3).
  - Full suite `pnpm test:safe:all`: PASS | file 686 pass, 0 fail (686) | test 7627 pass,
    0 fail, 1 skip (7627+skip) | log `.tmp/test-runs/20261215-220535-all`.
  - Browser check playwright tren stack that (API 5001 dist moi, UI 4180): PASS 12/12 — copy
    10.9 verbatim (`Trang nay gap loi` / than bai / nut `Tai lai trang`) tren ca light va dark;
    screenshots `.tmp/e4-shots/` (errorboundary, skeleton, ctrlk moi ca hai theme) kiem chung
    truc quan: panel do semantic tren nen surface token, skeleton token dung do tuong phan.
  - Playwright `tests/playwright/lazy-tab-shell.spec.js` tren production build (`vite preview`,
    dist rebuild vi dist cu tu truoc E1): test 2 `admin tab hien thi runtime error boundary khi
    lazy chunk tai loi` PASS — muc tieu chinh cua E4 xac nhan end-to-end.
- Decisions: copy 10.9 + reload that la quyet dinh cua Lan (hoi mot lan, chot ca hai muc);
  chi tiet ky thuat tu quyet (quy tac 5): hover ThemeToggle dung surface-muted, overlay bo
  backdrop-blur theo convention repo, xoa dead keys thay vi giu, fix playwright helpers trong
  cung slice vi nho va block verify.
- Open: (1) 2 test con lai cua `lazy-tab-shell.spec.js` FAIL nhung pre-existing, khong lien
  quan E4 (test 1 focus `#app-tab-root-admin`; test 3 trang ket o `Dang tai Bao cao KPI` nen
  quick action khong render — ca hai broken tu thoi E1, chua tung xanh) — da mo bead
  `cng-lpvv` de dieu tra rieng; (2) `runtime-login-smoke.spec.js` da va copy nhung chua chay
  lai duoc vi spec can backend that phia sau preview (ngoai moi truong hien tai); (3) cac spec
  khac dung `loginAsAdmin` (accessibility-admin, adjustments, export-flow, hq-agency,
  import-flow, import-monitoring, page-heading, report-viewer, runtime-import-reporting-smoke)
  chua re-run — grep copy cu da sach nhung chi lazy-tab-shell duoc chay thuc te.

### E3 — Ctrl K tim kiem server + key nhan vien khong dau (2026-12-15; bead cng-cyma)

- Done (design 11.2, 10.7; tasks E3):
  - `server-v4/src/modules/admin/search.ts`: them `staffReportKey` (ban sao dung tung buoc cua
    client `normalizeName`: collapse whitespace + trim, NFD, xoa combining marks U+0300-U+036F,
    trim, lowercase — giu nguyen chu đ); href staff dung `encodeURIComponent(staffReportKey(name))`.
  - `src/components/reporting/shared/reportLinks.js`: `staffReportHref` normalize key inline qua
    `normalizeName` truoc khi encode — ca hai phia (server search href + client href) cung tra
    mot key, ReportViewer match dung row.key va mo dialog chi tiet dung nguoi.
  - SPEC BUG da phat hien bang browser probe: design 11.2 viet `staff={ho ten}` nhung
    ReportViewer match param theo row key khong dau — truyen ten co dau thi dialog chi tiet
    khong mo va param bi go khoi dia chi sau ~4 s. Ground truth probe: click ten trong bang xep
    hang mo dialog voi key `duong hoang huy` / `đo thi lan` (chu đ giu nguyen, chi bo dau
    thanh). Da amend design.md 11.2 cho khop implementation (`{key ho ten}` + ghi chu
    normalizeName).
  - Client E3 (da implement tu phien truoc): commandCenterCommands chi con navigation + theme +
    auth (xoa reports:scope/dashboard/export, data:favorites/sync-status,
    automation:export-dashboard, account list tu GET /auth/accounts); useCommandCenterState
    debounce 250 ms + race guard (cau tra loi cu khong bao gio de len cau moi); adminApi.search
    goi GET /api/v4/admin/search; CommandCenter render server groups + copy 10.7 (placeholder
    `Tim to khai, doanh nghiep, nhan vien…`, empty sentence mang query, footer hint); xoa
    pinStorage.js + commandCenterUsage.js + test pin (khong con cho trong copy moi).
- Verify (command output):
  - `pnpm exec vitest run tests/commandCenter.test.jsx tests/useCommandCenterState.test.jsx
    tests/reportLinks.test.js tests/server-v4/adminSearch.test.js`: 50/50 pass — du moi hang
    test cua spec (debounce 250 ms mot request sau phim cuoi; hai query nhanh cau tra loi dau
    ve sau khong de len cau hai; result mo href; command ids da xoa khong con; admin views chi
    hien duoi `Di toi` khi du quyen; mot ky tu khong gui request; empty sentence mang query;
    khong request GET /auth/accounts; khong animation class tren list) + 2 test pin key
    normalized (`nguyen van an`, `duong hoang huy`) + edge case chu đ (`%C4%91o+thi+lan`).
  - Blast radius batch (legacyReportingBridge, appShellUrlState, appShellWorkflowState,
    appShellNavigation): 58/58 pass.
  - `pnpm lint`: 0 errors, 2 warnings pre-existing (baseline — adminBackupRoutes.test.js zlib,
    adminDataCheck.test.js fn).
  - `pnpm run typecheck:frontend` + `typecheck:server-v4`: exit 0 (lan dau ca hai bi OOM exit
    2147483651/134 vi stack test + vite con chay; sau khi tat stack chay lai xanh).
  - `pnpm build:server-v4`: xanh (da rebuild cho browser check).
  - Browser check playwright tren stack that (Postgres test, API 5001 dist moi, UI 4180 proxy
    dung VITE_API_PROXY_TARGET): case `Duong Hoang Huy` PASS 8/8 — Ctrl K mo dialog, server
    result hien, href `staff=duong+hoang+huy`, click land trang bao cao, dialog chi tiet mo
    dung nguoi, param stable sau 5 s; case edge chu đ `Do Thi Lan` PASS 8/8 — key `đo thi lan`
    dung, dialog mo dung nguoi.
  - Full checkpoint `pnpm test:safe:all`: PASS | 8 lo | file 686 pass, 0 fail (686) | test 7626
    pass, 0 fail, 1 skip (7627) | 393.6 s | log `.tmp/test-runs/20261215-211527-all`.
- Decisions: key normalization la chi tiet ky thuat thuan tuy (quy tac 5 — design tu chi dinh
  "the params ReportViewer.tsx reads" + yeu cau browser verify "lands on that person", hai cau
  do manh hon chu viet tat `{ho ten}`) nen khong dung hoi Lan, ghi nhan o day va amend design;
  server khong dung `stripDiacritics` co san trong legacy-normalizers vi ham do bien đ thanh d
  — sai voi key that cua report rows (probe xac nhan `đo thi lan` giu đ); test commandCenter
  pin href client xay bang key normalized thay vi ten encode nguyen van (fixture mock server
  href `staff=server` chung minh client xay lai, khong dung href server nguyen van).
- Open: khong con gi trong pham vi E3. E4 token sweep shell files tiep theo.


### E2 — chuông thông báo 4 hộp thư (2026-12-15; bead cng-2mul)

- Done (design 11.1, 10.7, 5.5, 3.3-P9; tasks E2):
  - `src/components/admin/useAdminInbox.js` (mới): gọi `GET /api/v4/admin/inbox` đúng một lần
    khi mount nếu `resolveAdminViews(permissions).length > 0` và đã đăng nhập; expose `refetch`
    (useCallback stable theo `enabled`); KHÔNG interval, KHÔNG stream; lỗi swallow về rỗng theo
    pattern `usePointSlipInbox`; guest không bao giờ gọi.
  - `NotificationCenter.tsx` viết lại hoàn toàn: xóa live events/EventSource/history/unread/
    mark-all-read/group-theo-ngày và mọi raw palette class cũ; còn đúng 4 hộp thư theo thứ tự
    quản trị → phiếu điểm → đồng bộ → mã loại hình; badge = slips + sync + (unknown codes ? 1
    : 0) + admin count; mỗi lần mở chuông là một lần `refetch` inbox quản trị (effect theo
    `open`); admin rows render `item.text` + `<a href>` cho `item.action`; vẫn lắng command
    `open:notifications` (commandCenter giữ nguyên).
  - Copy 10.7 trong `src/lib/i18n.js`: `notification.title` = `Việc cần bạn xử lý`,
    `notification.ariaLabel` = `Việc cần bạn xử lý, {count} mục`, `notification.empty` =
    `Không có việc nào đang chờ bạn.`, footer link `Xem tình trạng hệ thống` (href
    `?tab=admin&view=status`) chỉ khi `resolveAdminViews` chứa `status`, ngược lại câu
    `Chuông chỉ hiện việc thuộc quyền của bạn.`; các key cũ (`loading`, `itemCount`,
    `markAllRead`, `unknownDate`, `new`, `unknownType`, `unknownTime`) xóa theo component cũ.
  - `src/lib/notificationAccess.js` (P9): `canShowNotifications` chỉ cần `auth.username` —
    không đọc `permissions.notificationView` nữa.
  - Cleanup: xóa `src/lib/notificationClient.js` + `tests/notificationClient.test.js` (không
    còn importer nào sau rewrite); xóa `alerts.notifications`/`notificationsStream` khỏi
    `src/lib/apiRoutes.js` + cập nhật `tests/apiRoutes.test.js` pin `not.toHaveProperty('alerts')`.
  - Not allowed tôn trọng: `usePointSlipInbox`, `useSyncInbox`, `useUnknownTypeCodes` không
    đổi một dòng (kiểm bằng git status — không nằm trong diff); server routes alerts giữ
    nguyên, bead phụ T14 `cng-whxh` đã mở.
- Verify (command output):
  - `pnpm exec vitest run tests/notificationCenter.test.jsx`: 23/23 pass — đủ mọi hàng test của
    spec (zero alerts requests on mount/open/tab-switch; user không admin views không gọi
    inbox; holder gọi đúng 1 lần mount + 1 lần mở, không interval; count = 4 hộp thư; incident
    row text + action link; footer theo quyền status; guest không có chuông; 3 hộp thư cũ giữ
    nguyên hành vi copy/link/ack).
  - `tests/notificationAccess.test.js`: 7/7 (P9).
  - Grep gates UI skill: không hit raw numbered palette class, không `transition-all` trong 2
    file đã sửa.
  - `pnpm lint`: 0 errors, 2 warnings pre-existing (baseline).
  - `pnpm run typecheck:frontend`: exit 0.
  - Browser check playwright trên stack thật (Postgres test, API 5001, UI 4180), paste request
    list sau login + 3 lần đổi tab (Tờ khai → Tổ đội → Quản trị): `POST /api/v4/auth/login`,
    `GET /api/v4/auth/session`, `GET /api/v4/auth/accounts`, `GET /api/v4/admin/inbox`,
    `GET /api/v4/admin/overview`, `GET /api/v4/declarations/page`, `GET /api/v4/declarations/
    sync/inbox`, `GET /api/v4/declarations/sync/status`, `GET /api/v4/kpi-adjustments/inbox`,
    `GET /api/v4/kpi-rules/unknown-type-codes`, `GET /api/v4/reporting/schedules`,
    `GET /api/v4/reporting/view` ×3, `GET /api/v4/shared-sync/bootstrap`,
    `GET /api/v4/teams/overview` — **không một request nào tới `/api/v4/alerts/*`**, đúng 1
    request `/api/v4/admin/inbox`; bell copy mới hiện, panel title đúng, footer link hiện cho
    admin. RESULT: PASS 7/7.
  - Full checkpoint `pnpm test:safe:all`: PASS | 8 lô | file 687 pass, 0 fail (687) | test 7613
    pass, 0 fail, 1 skip (7614) | 482.0 s | log `.tmp/test-runs/20261215-195046-all`.
- Decisions: copy chuông đưa vào i18n keys thay vì constant trong component (khớp convention
  toàn app — mọi copy UI đi qua `t()`); demoMode dòng 789 còn mock endpoint chết
  `/api/v4/alerts/notifications` — KHÔNG xóa ở đây vì demoMode ngoài Files list của E2, đã ghi
  chú vào bead `cng-onyk` (dọn mock endpoints chết) xử lý gộp; blocks admin inbox đặt TRƯỚC
  phiếu điểm vì incident là việc khẩn nhất (design 11.1 nói "four inboxes" không ép thứ tự,
  test pin thứ tự này).
- Open: server routes `GET /api/v4/alerts/notifications` + `/notifications/stream` chờ bead
  T14 `cng-whxh`; `notificationView` còn sót trong server alertsRoutes + migration 028 +
  server tests — cùng phạm vi T14, không đụng trong E2.

### E1 — đăng nhập + đổi mật khẩu forced mustChangePassword (2026-12-15; bead cng-xc6y)

- Done (design 10.8, 11.3, 4.4; tasks E1):
  - `Login.tsx` viết lại hoàn toàn: `<form onSubmit>` (Enter submit được), `<label htmlFor>` +
    `name`/`autoComplete` (`username`/`current-password`), nút Hiện/Ẩn `type="button"`, lỗi có
    `role="alert"`, validate trống ở client (câu `Nhập tên đăng nhập và mật khẩu.` + focus ô
    trống đầu tiên), câu server 401/429 hiện nguyên văn, link `Xem không cần đăng nhập` (page)
    / nút Hủy (modal); bỏ placeholder `admin` gợi ý sai.
  - `ChangePasswordDialog.tsx` viết lại với forced mode: khi session có `mustChangePassword`
    thì không nút close/Hủy, Escape và click ngoài không đóng được, có nút `Đăng xuất`; client
    validation mismatch/same-as-current; toast `Đã đổi mật khẩu.` sau khi đổi thành công.
  - `App.tsx`: tự mở forced dialog khi session có `mustChangePassword` (wire ở phần render
    dialog).
  - `src/lib/i18n.js`: keys `login.*` và `changePassword.*` theo copy design 10.8.
  - `src/auth/localAuth.js`: (1) `toUserFacingLoginError` passthrough câu server nguyên văn,
    chỉ network error (failed to fetch/networkerror/cors) dùng câu `Không kết nối được máy
    chủ. Kiểm tra mạng rồi thử lại.`; (2) BUG THẬT phát hiện nhờ browser check: `requestJson`
    lấy `payload.error` làm message nhưng server thật trả `error` là OBJECT `{code, message}`
    → người dùng thấy `[object Object]` trước đây (copy rewrite cũ đã che bug này); đã sửa
    extract `payload.error.message`; (3) câu validate trống trong `login()` cập nhật theo copy
    chuẩn `Nhập tên đăng nhập và mật khẩu.`
  - `src/types/index.ts`: thêm `mustChangePassword?: boolean` vào `AuthAccountView`;
    `src/components/ui/input.tsx`: forward `ref` (Login cần focus).
  - Tests mới/vá: `tests/login.test.jsx` (mới), `tests/changePasswordDialog.test.jsx` (mới),
    `tests/auth.test.jsx` (selector label thay placeholder, copy mới),
    `tests/helpers/mockApiState.js` (error shape object đúng server thật),
    `tests/playwright/runtime-login-smoke.spec.js` (label + câu server),
    `tests/e2e.login-import.test.jsx` (label thay placeholder — bắt được nhờ batch blast radius).
- Verify (command output):
  - `pnpm exec vitest run tests/login.test.jsx tests/changePasswordDialog.test.jsx tests/auth.test.jsx`:
    `Test Files 3 passed (3)`, `Tests 30 passed (30)` — đủ 10 hàng test của spec E1.
  - Batch blast radius 25 file (mọi file import localAuth/Login/ChangePasswordDialog/mockApiState):
    246/246 sau khi vá e2e.login-import.
  - `pnpm lint`: 0 errors, 2 warnings pre-existing (baseline).
  - `pnpm run typecheck:frontend`: exit 0.
  - Browser check playwright trên stack thật (dist mới + Postgres test, UI 4180): PASS 32/32
    checks trên 4 combo (1440/390 × sáng/tối) — câu server nguyên văn `Sai tên đăng nhập hoặc
    mật khẩu. Còn 9 lần thử, sau đó tài khoản tạm khóa 5 phút.`, forced dialog không đóng được
    bằng Escape/click ngoài/không nút Hủy, toggle Hiện/Ẩn, focus username; screenshots 1440 +
    390 đã xem trực quan: copy đúng, layout sạch, dark mode đúng token.
  - Full checkpoint `pnpm test:safe:all`: PASS | 8 lô | file 688 pass, 0 fail (688) | test 7608
    pass, 0 fail, 1 skip (7609) | 382.7 s | log `.tmp/test-runs/20261215-192003-all` — bắt buộc
    vì `requestJson` đổi semantics cho mọi endpoint.
- Decisions: giữ `requestJson` extract `error.message` cho MỌI endpoint (không chỉ login) vì
  shape server `{error: {code, message}}` thống nhất toàn API — blast radius đã cover bằng full
  suite xanh; nhánh validate trống trong `login()` cập nhật copy dù unreachable từ UI (Login
  validate client trước) để copy nhất quán nếu caller khác dùng trực tiếp.
- Open: không có cho E1. Console noise 401 trong browser check là lần nhập sai cố ý (expected).
  `tests/securityHardening.test.js` giữ fixture `Sai tài khoản hoặc mật khẩu` — payload mock
  server-side không assert, ngoài scope.

### D5 — backup view (2026-12-15; bead cng-gtdy.20)

- Done (design 8.3, 10.6, 2.5):
  - `backup/AdminBackupView.jsx` (350 dong) + `backup/BackupTable.jsx` (88 dong) +
    `backup/BackupDialogs.jsx` (99 dong: FolderDialog + UndoRestoreDialog) +
    `backup/RestoreDialog.jsx` (229 dong) + `backup/backupHeadline.js` (34 dong) +
    `backup/backupCopy.js` (90 dong, re-export qua `adminCopy.js`):
    - Banner `lastRestore` nguyen van 10.6 + nut `Hoàn tác khôi phục` mo AlertDialog xac nhan
      truoc khi goi `undoRestore` + toast thanh cong + refetch.
    - Headline 4 trang thai (`ok`, `never`, `stale` >= 48h + `lastError` neu co, `off`).
    - Thanh cai dat: bat/tat tu dong + chon gio `HH:mm` + giu lai `7/14/30/60` ban + `Lưu tại` +
      link `Đổi thư mục` (Dialog giữ mở khi 400 `directory_not_writable` voi cau server), nut
      `Khôi phục từ file` (upload `application/octet-stream` roi mo `RestoreDialog` cho id tra ve),
      nut `Sao lưu ngay` (tu vo hieu `Đang sao lưu…` khi dang chay + refetch).
    - Bang 6 cot + cot thao tac (`relative` tren `th` cho `sr-only`), `Tải về` co auth,
      `Khôi phục…` hoac `Khác phiên bản cấu trúc` khi `restorable false`.
    - `RestoreDialog`: goi preview khi mo, bang so sanh (`bớt {n}`, `thêm {n}`, `Giống nhau`),
      dong `Còn {n} bảng dữ liệu khác cũng thay đổi.` khi `otherTablesDiffer > 0`, hai doan
      an toan 10.6, nut gui vo hieu cho toi khi go `KHOI PHUC` (trim, khong phan biet hoa/thuong)
      va co mat khau, 403 `wrong_password` giu dialog mo voi cau server, xoa o mat khau sau
      MOI phan hoi.
  - `adminApi.js`: 8 phuong thuc backup/restore (`getBackups`, `runBackup`, `updateBackupSettings`,
    `downloadBackup`, `uploadBackup`, `previewRestore`, `restoreBackup`, `undoRestore`);
    `AdminPage.tsx`: dang ky lazy `backup`.
- Quyet dinh tu chon (rule 5):
  1. `GET /admin/backups` theo design 8.3 khong co `lastError`/`settingsChangedAt`: kiem
     `settings.enabled === false` truoc cho `off`; khi `items` rong cho `never`; khi ban thanh cong
     gan nhat >= 48h cho `stale` (khop `backupStale.ts`) va noi `lastError` neu payload co.
  2. Bat/tat tu dong bang checkbox `Tự động mỗi ngày lúc` kem `<select>` gio (24 gio + giu gio le
     hien tai neu DB luu phut khac `:00`) de `PUT /settings` luon co `time` hop le `HH:mm`.
  3. `item.actor === null` (auto/upgrade) hien `Hệ thống`; `settings.directory === null` hien
     `Mặc định (data/backups-v4)`.
  4. Tach `backupCopy.js` (re-export qua `adminCopy.js`) va `BackupTable.jsx` de moi file duoi
     gioi han 400 dong (design 2.5) va khong co warning `react-refresh`.
  5. Them `toasts.actionError` va `toasts.downloadError` lam cau fallback cho thao tac loi.
- Verify (all run 2026-12-15):
  - `pnpm exec vitest run tests/adminBackupView.test.jsx --maxWorkers=2`:
    `Test Files 1 passed (1)`, `Tests 15 passed (15)` — du 8 nhom kiem thu bang test D5 + edge
    cases (`preview.valid false`, `downloadBackup`, `adminApi.uploadBackup` `application/octet-stream`).
  - Regression toan khu admin (9 file `tests/admin*.test.*`):
    `Test Files 9 passed (9)`, `Tests 108 passed (108)`.
  - `pnpm lint`: 0 errors (2 warnings pre-existing trong `tests/server-v4/`, 0 warning moi).
  - `pnpm run typecheck:frontend`: exit 0.
  - Browser that (UI 4180 + API 5001): 1440/1024/768/390 x light/dark (6 to hop) — `consoleErr=0`,
    `pageErr=0`, `failedReq=0`, `scrollW=clientW` tren moi kich thuoc, `h1=1`, `contentToFirstRow=185px`
    (nguong 220px), focus ring visible `2px solid`, `FolderDialog` + `RestoreDialog` preview that
    (9 -> 8 tai khoan `bớt 1`, `Còn 1 bảng dữ liệu khác cũng thay đổi.`) da mo anh xem bang mat;
    Guest pass (`/?tab=admin&view=backup` chua dang nhap): chuyen ve `reports`, `adminTabs=0`, `authFailures=0`.

### D4 — access view + view-as banner + blocked screen (2026-12-15; bead cng-dubn)

- Done (design 7.4, 7.6, 4.6, 10.5, 10.9):
  - `access/AdminAccessView.jsx` (302 dong) + `access/AccessTables.jsx` (ba bang phien/may/lich
    su tach rieng) + `access/accessMachine.js` (quy tac ten may): strip 4 o nguyen van 10.5,
    segmented 3 mode ghi `mode` len URL, dong may dang dung hien `Máy bạn đang dùng` khong nut;
    machine cell theo quy tac label/ten mang/`Chưa có tên`, dong hai ten con lai + IP; canh bao
    forwarding `forwarding.ok false` + vo hieu `Chặn máy`; note giai thich duoi bang; lich su
    dang nhap `Tải thêm` theo cursor trong component state, khong dua cursor len URL; dialog dat
    ten + chan may qua AlertDialog, 409 hien nguyen cau server.
  - `appShell/ViewAsBanner.jsx`: banner xem thu nguyen van 10.9 (`Đang xem thử với quyền của
    {họ tên}.` + cau phu), nut `Thoát xem thử` goi stopViewAs roi `loadSession`, toast
    `Đã thoát xem thử, trở lại tài khoản của bạn.` voi `{ prefix:false }`.
  - `appShell/MachineBlockedScreen.jsx`: man hinh thay TOAN BO shell khi `machineBlocked`.
  - `localAuth.js`: shell-state emitter (`getShellState`/`subscribeShellState`,
    `machineBlocked` + `sessionVersion`); `inspectShellBlocking` trong `fetchWithAuth` — 403
    `machine_blocked` set state, 403 `view_as_read_only` toast cau server roi tai lai phien MOT
    LAN voi guard chong tai nhap/in-flight (xem bug 1 ben duoi); `loadSession` gan `viewAs`/
    `viewAsBy` tu payload goc vao session; `sanitizeUserForSession` giu `mustChangePassword`.
  - `App.tsx`: subscribe shell state; `machineBlocked` render `<MachineBlockedScreen/>` thay ca
    shell; `auth.viewAs` render `<ViewAsBanner/>` tren khung trang; `sessionVersion` tang thi
    `setAuth(getAuth())` dong bo lai giao dien.
  - `types/index.ts`: `AuthAccountView` them `viewAs`/`viewAsBy` optional.
  - `adminCopy.js`: block ACCESS nguyen van 10.5 + SHELL_STATES nguyen van 10.9; `adminApi.js`:
    getAccess/getAccessLogins/patchMachine/revokeSession/startViewAs/stopViewAs.
- Bug that phat hien trong khi lam (ca hai da sua, co regression test):
  1. Vong lap vo han `/auth/session -> /auth/accounts -> /auth/session ...` khi server tra 403
     `view_as_read_only` cho bat ky request nao trong chuoi reload — `inspectShellBlocking` goi
     `loadSession()`, ma `loadSession()` cua admin lai phat `/auth/accounts` qua `fetchWithAuth`;
     neu request do cung bi 403 thi lai reload. Trong production se lap den het bo nho/tab treo.
     Sua bang guard chong tai nhap + in-flight quanh nhanh reload (design chi yeu cau "tai lai
     phien mot lan"). Truoc khi sua probe dem 500+ fetch lap; sau khi sua con dung 3 fetch.
  2. Regression `tests/sharedStorageWrite.test.js`: `inspectShellBlocking` goi
     `response.clone().json()` — response mock khong co `clone()` throw sync ngay trong chuoi
     `.then()` cua `fetchWithAuth`, bien moi request 403 thanh loi gia mang
     (`Không kết nối được máy chủ.`). Kenh phu khong bao gio duoc phe pha response chinh: da boc
     `clone()` trong try/catch dong bo, khong clone duoc thi bo qua inspection.
- Bug UI that thu ba (da sua): trang access bi cuon ngang o 390 px (scrollW 490) vi
  `span.sr-only` trong `th` khong phai containing block nen thoat khoi vung clip cua wrapper
  `overflow-x-auto` va day scrollWidth cua trang. Sua bang `relative` tren `th`; sau do
  scrollW = clientW = 390 tren ca 4 muc admin.
- Quyet dinh tu chon (rule 5): (1) khong them nut `Xuất Excel` cho lich su dang nhap — copy
  Fixed 10.5 va API 7.4 deu khong co, mockup chi minh hoa; (2) shell-state qua emitter nho
  trong localAuth vi design 7.6 chi dinh fetchWithAuth la diem phat hien; (3) `viewAs`/`viewAsBy`
  nam ngoai `user` trong response nen `loadSession` doc payload goc; (4) paging lich su dang
  nhap dung `Tải thêm` cursor trong component state, khong dua cursor len URL; (5) them key
  `ACCESS.actionError` (`Không thực hiện được. Thử lại.`) va cau loi thoat xem thu tu viet vi
  design 10.5/10.9 khong fix cau loi cho cac thao tac nay.
- Verify (all run 2026-12-15):
  - `pnpm exec vitest run tests/adminAccessView.test.jsx tests/viewAsBanner.test.jsx
    --maxWorkers=2`: `Test Files 2 passed (2)`, `Tests 15 passed (15)` — du 8 dong bang test
    cua D4 (mode len URL, dong may dang dung, forwarding vo hieu chan may, machine cell theo
    quy tac, dialog chan/ten + refetch, 409, banner viewAs + thoat, machine_blocked thay shell).
  - Regression admin: `vitest run` 8 file:
    `Test Files 8 passed (8)`, `Tests 89 passed (89)`.
  - Regression shell (vi sua localAuth + App.tsx): auth/appShellFrame/appShellAsyncStates/
    appShellNavigation/appShellUrlState/useKpiShellState/app.skipLink/appRoot.errorBoundary —
    16/16 xanh sau khi bo sung `getShellState`/`subscribeShellState` vao mock localAuth cua
    `appShellUrlState.test.jsx` va `app.skipLink.test.jsx` (hai file render App).
  - `pnpm lint` 0 loi (2 warning pre-existing trong tests/server-v4/, khong thuoc D4);
    `pnpm run typecheck:frontend` exit 0.
  - `pnpm test:safe:all` (luot sach sau fix regression, run 20261215-143820-all):
    PASS | 8 lo | file 712 pass, 0 fail | test 7636 pass, 0 fail, 1 skip (7637) | 439.8 s.
  - Browser that (UI 4180, test stack, phien admin): sessions/machines/logins o 1440/390 x
    sang/toi — khong loi console, khong request hong, scrollW = clientW tren moi man hinh;
    flow xem thu END-TO-END: view-as start 200, banner hien dung copy nguyen van, menu doi theo
    quyen viewer (mat muc Quan tri), bam `Thoát xem thử` banner bien mat + toast dung cau, tai
    khoan test da xoa sach.
- Open: man hinh `machine_blocked` khong kiem end-to-end bang browser (chan may that tren test
  stack se khoa luon trinh duyet kiem thu vi moi request deu tu 127.0.0.1); da cover bang unit
  test emit + component + wire.

### D3 — accounts view (2026-12-15; bead cng-pijc)

- Done (design 3, 4.2-4.5, 10.4):
  - `accounts/AdminAccountsView.jsx` (339 dong): strip 5 o (count va label trong cung mot text
    element; nut ghi `status` explicit len URL ke ca `active`), toolbar tim kiem debounce 300 ms /
    vai tro / Theo tai khoan-Theo quyen / Thêm tài khoản, bang 7 cot dung 10.4, badge `thêm 2 so
    với vai trò`/`thieu`, `{n}/17 quyền`, deep-link `create=1` va `account=<username>`; bang Theo
    quyen tach `PermModeTable.jsx` (chi active, copy nguyen van, `Chưa ai có`, click ten mo panel).
  - `accounts/AccountPanel.jsx` (352) + `AccountPanelSections.jsx` (163): facts, doi vai tro theo
    `accountRoles`, tick quyen PATCH full map 17 keys qua `clonePermissions` + toast
    `Đã cấp quyền "Đồng bộ ECUS" cho thang.vd.`, 409 `last_admin` hien cau server va revert
    checkbox, `Đặt lại theo vai trò` gui template; sessions + hoat dong tu server; khoa/mo khoa/
    xoa/khoi phuc (tai khoan deleted chi co `Khôi phục tài khoản`); `Xem thử với quyền này` goi
    view-as API (banner thuoc D4); doi nhan vien KPI bang select inline (chua co + nguoi dang gan).
  - `accounts/AccountCreateDialog.jsx` (163) + `ResetPasswordDialog.jsx` (83): khong
    `window.prompt`/`confirm`; mat khau tam hien mot lan trong `TemporaryPasswordDialog` dung
    chung, xoa khoi state sau khi dong; copy `Đã chép mật khẩu tạm.`; conflict username map ma
    loi sang cau Fixed `Tên đăng nhập này đã có.`; `DialogTitle asChild` + h2 (mock dialog trong
    vitest.setup render div).
  - `adminApi.js`: getAccounts/getAccount/updateAccount/createAccount/resetAccountPassword/
    deleteAccount/restoreAccount/revokeSession/startViewAs base `/api/v4/auth`; `adminCopy.js`
    them block ACCOUNTS nguyen van 10.4.
- Quyet dinh tu chon (rule 5): (1) server tra 409 `Tài khoản đã tồn tại.` nhung copy Fixed bat
  `Tên đăng nhập này đã có.` — client map theo error code conflict; (2) `Đổi` nhan vien KPI la
  select inline vi design khong chi tiet; (3) `Xem thử` render + goi API, banner/thoat xem thu
  thuoc D4; (4) mat khau tam la text that trong dialog (khong chi input value); (5) admin role
  hien `Không cần` trong panel giong bang.
- Verify (all run 2026-12-15):
  - `pnpm exec vitest run tests/adminAccountsView.test.jsx tests/adminAccountPanel.test.jsx
    --maxWorkers=2`: `Test Files 2 passed (2)`, `Tests 28 passed (28)` — du 17 dong bang test
    cua D3 (strip, row->panel, PATCH full map, toast, 409 revert, role toast, template, create
    validation/focus, staff fill, temp password mot lan, reset/delete confirm, deleted chi khoi
    phuc, Theo quyen, create=1, badge, {n}/17).
  - Regression admin: `vitest run` 8 file (`adminAccess adminAccountPanel adminAccountsView
    adminFormat adminLogView adminPage adminPermissions adminStatusView`):
    `Test Files 8 passed (8)`, `Tests 88 passed (88)`.
  - `pnpm lint` 0 loi (2 warning pre-existing trong tests/server-v4/adminBackupRoutes.test.js va
    adminDataCheck.test.js, khong thuoc D3); `pnpm run typecheck:frontend` exit 0.
  - Browser that (UI 4180, test stack, phien admin): 1440/390 x sang/toi dep ca hai theme, khong
    loi console, khong request hong, khong cuon ngang trang; panel drawer mo dung voi bang quyen
    nhom, dialog tao day du truong va hint; mobile wrap gon trong card.
- Open: nothing.

### D2 — log view (2026-12-15; bead cng-33wd)

- Done (design 2.4, 6.3, 10.3):
  - `log/AdminLogView.jsx`: bang hop nhat moi nhat truoc; bo loc q/area/actor/range ghi URL va
    mot refetch theo sau (o chu sau 300 ms); `Tải thêm` gui `before` = `nextBefore` va noi vao
    cuoi bang; `Xóa bộ lọc` chi hien khi co bo loc khac mac dinh; click dong dat `event=<id>` va
    mo panel; `Tải CSV` qua blob co auth (khong <a href> tran); footer nguyen van.
  - `log/LogDetailPanel.jsx`: drawer phai theo mau SlipDetailPanel (mot nut X); tieu de = nhan
    khu vuc; facts `Thời gian`/`Người thực hiện`/`Đối tượng` roi facts cua may chu; bang
    `Mục`/`Trước`/`Sau` hoac cau `Không có chi tiết thay đổi.`; `Mở {đối tượng}` la `<a href>`
    that; `Xem mọi việc của {người}` dat actor vao URL va dong panel.
  - `log/logFilters.js`: doc/ghi URL bang replaceState; range today/7d/30d/custom tinh ra
    from/to theo gio Viet Nam qua `rangeDates`/`vietnamDateString`/`addDays` moi trong
    `adminFormat.js`; mac dinh 7d khong ghi len URL.
  - `adminApi.js`: them getLog/getLogDetail/downloadLogCsv qua requestV4Json/fetchWithAuth;
    `adminCopy.js`: block LOG nguyen van 10.3 (kiem chung 149 dau nguyen ven); `AdminPage.tsx`:
    dang ky lazy `log` trong VIEW_COMPONENTS.
- Quyet dinh tu chon (rule 5 cua tasks.md): design khong noi select `Mọi người` lay danh sach
  nguoi tu dau, va khong co endpoint nao mo cho quyen `auditView` — gom cac nguoi xuat hien
  trong du lieu da tai (giu ca lua chon hien tai khi deep-link nho unshift vao dau options);
  tim nguoi chua tung xuat hien van dung duoc o chu `q` vi may chu tim ca cot actor trong SQL.
- Verify (all run 2026-12-15):
  - `pnpm exec vitest run tests/adminLogView.test.jsx --maxWorkers=2`:
    `Test Files 1 passed (1)`, `Tests 18 passed (18)` — du 10 dong bang test cua D2 (filters/URL/
    refetch, tai them, xoa bo loc, empty, preselect area, panel, xem moi viec, subject link, CSV).
  - Regression admin: `vitest run tests/adminPage.test.jsx tests/adminStatusView.test.jsx tests/adminAccess.test.js tests/adminFormat.test.js`:
    `Test Files 4 passed (4)`, `Tests 38 passed (38)`.
  - `pnpm lint` exit 0 loi (2 warning pre-existing trong tests/server-v4/adminBackupRestore.test.js
    va adminDataCheck.test.js, khong thuoc D2); `pnpm run typecheck:frontend` exit 0.
  - Browser that (UI 4180, test stack, phien admin): 1440/390 x sang/toi dep ca hai theme, khong
    loi console, khong request hong (request /declarations/page bi huy la artifact dieu huong
    nhanh sau login — endpoint tra 200 khi goi truc tiep), khong cuon ngang trang; panel mo dung
    voi facts may chu (Máy 127.0.0.1, Trình duyệt Chrome trên Windows) va nut `Xem mọi việc của
    Quản trị viên`; URL co `event=` sau click dong.
  - Do trong browser that o 1440x900 (paste the number): dinh content y=154, dong dau bang
    y=240 → **khoang cach 86px**, trong nguong 220px cua tasks.md.
- Open: nothing.

### D1 — page frame and the status view (2026-12-15; bead cng-gtdy.19)

- Done (design 2, 5, 10.1, 10.2):
  - `adminAccess.js` (ban client cua resolveAdminViews + `resolveAdminView` cho 2.4),
    `adminFormat.js` (ngay gio theo Asia/Ho_Chi_Minh, `HH:mm hôm nay`, `812 KB`/`4,2 MB`,
    `Vừa xong`/`{n} phút trước`/`{n} giờ trước`, nhom so vi-VN), `adminCopy.js` (nguyen van 10.1,
    10.2; `fillCopy` nhan khoa co dau), `adminApi.js` (getOverview, runDataCheck qua requestV4Json
    = fetchWithAuth).
  - `AdminPage.tsx`: muc theo quyen, thanh muc chi khi co tu 2 muc, `?view=` sai/khong duoc phep
    → muc dau tien va URL ghi lai, doi muc thi bo tham so rieng cua muc cu (2.4), moi muc mot
    chunk React.lazy; luc phien chua tai xong hien `Đang tải…` va khong dong vao URL.
  - `status/AdminStatusView.jsx`: dung MOT `getOverview` luc mo; dong tinh trang + `Kiểm tra lại
    dữ liệu` + `Tải lại`; dai so 5 muc (Đồng bộ ECUS → cai dat dong bo, Việc cần xử lý → cuon toi
    muc, Bản sao lưu gần nhất / Thao tác hôm nay → mo muc Sao lưu / Nhật ký khi duoc phep); hai cot
    Việc cần xử lý (nut an khi nguoi xem khong co quyen `requires`, accountManage luon tinh),
    Hoạt động gần đây, Nguồn dữ liệu, Kho dữ liệu (phan degraded hien partRow), Thông tin kỹ thuật
    chi voi accountManage; bang cuon ngang trong khung cua no o man hep.
  - `appShellNavigation.ts`: tab `admin` dung 2.1, `AppShellAccess.adminViews`, nhom rail thu ba
    them `admin` (tab cu giu toi D6); tuy chon `authResolved` cho resolveVisibleAppTab /
    parseAppShellLocation / serializeAppShellLocation / planTabShellWrite (mac dinh true — moi
    noi goi cu khong doi).
  - Cold-load 2.3: `App.tsx` co `authResolved` (true khi request phien khoi dong xong, co hoac khong
    co phien) va truyen vao parse/plan/KPICalculator; `useKpiShellState.js` khong ha tab khi
    authResolved false; `KPICalculator.tsx` mot entry lazy `AdminPage` va TabsContent `admin`
    (hien ca luc phien chua tai xong de giu khung).
  - Loi ngoai pham vi tim thay qua anh chup, sua kem test hoi quy: `overviewReaders.ts`
    activityToday dem 0 vi `$1::date AT TIME ZONE` bi ep sang timestamptz theo gio phien (UTC) →
    moc 07:00 hom nay; nay `$1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'` (kiem tren DB
    test: 0 → 90 su kien; overview that sau khi rebuild: 91 su kien, 2 nguoi).
- Verify (all run 2026-12-15):
  - 5 file test cua task + shell lien quan: 9 file 87/87 (adminAccess 10, adminFormat 10,
    adminPage 6, adminStatusView 12, appShellNavigation 39, ...); quet 14 file shell truoc do
    130/130; `tests/server-v4/adminOverview.test.js` 33/33.
  - `pnpm lint` 0 loi (2 canh bao co tu truoc o test C1/B4); typecheck:frontend + typecheck:server-v4 exit 0.
  - Trinh duyet (UI 4180, API 5001 dist moi): chup 1440 va 390, sang va toi, da mo xem va so mockup;
    khong loi console, khong request API hong, khong cuon ngang trang; mo thang
    `?tab=admin&view=accounts` URL giu nguyen (khong bao gio ve reports).
  - Review protocol: grep transition-all / mau tho / outline-none / `...` tren src/components/admin:
    khong in gi; moi file duoi 400 dong.
  - Checkpoint `pnpm test:safe:all`: `Tổng tất cả: PASS | 8 lô | file 707 pass, 0 fail, 0 skip (707) | test 7575 pass, 0 fail, 1 skip (7576) | 406.4 s` (log `.tmp/test-runs/20261215-105744-all`).
- Decisions (rule 5):
  - Muc chua co (Nhật ký, Truy cập, Tài khoản, Sao lưu) hien khung trong cho toi D2-D5; test cua
    D1 kiem muc duoc chon qua data-testid + URL.
  - Dai so va bang dung lai mau cua trang Phiếu điểm (cung lop token, StatusBadge, Button,
    buttonVariants) — khong tach SlipNumbersStrip vi no gan voi thang/phieu va nam ngoai danh
    sach file.
  - `Kiểm tra lại dữ liệu` dat o dong tinh trang (design ghi cau nhung khong ghi vi tri; ket qua
    hien thanh viec can xu ly sau khi tai lai).
  - Phan doc loi o dai so hien `—`; Bản sao lưu gần nhất van `—` vi overview chua noi backup
    (bead `cng-nyzi` van mo).
  - Mau chu bao loi dung `text-ds-destructive` vi theme khong co token `-text` cho destructive;
    nhieu file cu dung `text-ds-destructive-text` (khong ra mau) → bead `cng-gtdy.18` (P3).

### C3 — backup and restore acceptance on the test stack (2026-12-15; bead cng-gtdy.17)

- Done:
  - Ban sao an toan NGOAI ung dung truoc tien: `pg_dump --no-owner --format=plain` trong
    container `kpi-cutover-db` → `.tmp/cutover-before-c3.sql` (5,500,299 bytes, 36 khoi COPY =
    36 bang). GIU file nay cho toi khi G1 qua.
  - `pnpm run build:server-v4`, kill node cu tren 5001 (pid 13616), start lai (pid 23708), health 200.
  - `.cutover/accept-admin-backup-api.mjs` (moi, gitignored): tu choi chay khi DB khong phai
    `kpi_cutover` tai 127.0.0.1, API khong phai 127.0.0.1:5001, hoac chua co ban dump; dem moi
    bang (`before`), B1, tao `accept-admin-bk` + dat ten may 127.0.0.1 `ACCEPT máy`, preview,
    tu choi confirm sai / mat khau sai / upload file bi sua 1 ky tu, khoi phuc B1 that, so
    dem, phien, nhat ky, system_events, hoan tac, don du lieu test, dem lai, in thoi gian;
    xoa 3 file sao luu cua script khi PASS.
- Verify (all run 2026-12-15):
  - `node .cutover/accept-admin-backup-api.mjs` → `RESULT: PASS (22 pass, 0 fail)`:
    36 bang / 34,937 dong truoc; moi bang cua tap khoi phuc bang dung before sau khi khoi
    phuc; tai khoan mat roi tro lai sau hoan tac; phien admin cua script van dung duoc; nhat ky
    co `Khôi phục dữ liệu về bản …`; system_events khong bi xoa (75 → 84 luc cuoi, chi tang);
    ten may (access_machines, T5) giu nguyen qua khoi phuc; cuoi cung 0 bang ngoai T5 lech.
  - Thoi gian tren toan bo database test: **sao luu 808 ms, khoi phuc 1,839 ms** (gom ban
    prerestore + mot giao dich DELETE/INSERT).
  - Dong mau "LIST COMMIT 14.2": 1 truoc, 1 sau.
  - Sau khoi phuc: `node .cutover/accept-public-viewer-api.mjs` → `39 PASS, 0 FAIL`.
  - Checkpoint `pnpm test:safe:all`: `Tổng tất cả: PASS | 8 lô | file 703 pass, 0 fail, 0 skip (703) | test 7531 pass, 0 fail, 1 skip (7532) | 421.6 s` (log `.tmp/test-runs/20261215-102615-all`).
- Decisions (rule 5):
  - So sanh "counts equal before" ap cho moi bang NGOAI T5 (T5 khong bao gio bi khoi phuc nen
    system_events/access_*/auth_sessions doi la dung thiet ke).
  - Script xoa file sao luu cua chinh no chi khi PASS (FAIL thi giu de dieu tra).

### C2 — restore, maintenance, undo, upload (2026-12-15; bead cng-gtdy.16)

- Done (design 8.3 to 8.5):
  - `restorePlan.ts` (thuan, viet va test TRUOC runner theo chi thi tasks.md):
    `sortTablesByDependency` (cha truoc con, giu thu tu dau vao giua bang ngang hang, FK toi
    chinh no va FK toi bang ngoai danh sach bo qua, chu trinh → `RestoreUnsupportedError`
    code `restore_unsupported`), `chooseRestoreSet` (T5: `_migrations`,
    `_cutover_backfill_checkpoint`, `auth_sessions` khong bao gio; `system_events`,
    `access_machines`, `access_daily` chi khi dang rong; bang ma o file khong con thi bo),
    `insertableColumns` (is_generated NEVER va identity khac ALWAYS), `computeNextvalCount`
    (buoc 7f, tran 5,000,000).
  - `maintenance.ts`: co bao tri trong RAM + `createMaintenanceWriteGuard` — moi method khac
    GET/HEAD/OPTIONS bi 503 `maintenance` cau nguyen van 8.5, tru dung hai route khoi phuc.
  - `restoreRunner.ts`: 8 buoc 8.4 dung thu tu, tu choi o buoc dau tien hong: (1) doc + gunzip +
    sha256 → 400 `backup_invalid` / 404 `not_found`; (2) schema version → 409 `backup_version`;
    (3) `KHOI PHUC` sau trim+upper → 400 `confirm_required`, mat khau cua chinh nguoi goi
    (bcrypt tren passwordHash cua tai khoan phien) → 403 `wrong_password`; busy lock CHUNG voi
    backup runner → 409 `backup_busy`; (4) import_jobs queued/running cap nhat trong 15 phut →
    409 `import_running`; (5) bat bao tri, luon tat trong finally; (6) ban `prerestore` → loi la
    500 `prerestore_failed`, khong DELETE nao; (7) MOT giao dich tren mot client: doc bang/FK
    (pg_constraint)/cot (information_schema.columns), tap khoi phuc, giu phien + document
    `backup_settings_v1`, `DELETE FROM auth_sessions` roi DELETE con truoc cha, INSERT cha
    truoc con bang `jsonb_populate_recordset(NULL::"<t>", $1::jsonb)` voi $1 = raw text nguyen
    van, duoi sequence bang `SELECT count(*) FROM (SELECT nextval($1::regclass) FROM
    generate_series(1, n)) s`, dat lai document cai dat (upsert; khong co thi xoa dong cua
    file), chen lai phien cua tai khoan con active, COMMIT; loi bat ky → ROLLBACK, event
    `restore.failed` `Khôi phục dữ liệu lỗi, dữ liệu giữ nguyên: {lý do}`, 500 `restore_failed`
    (hoac `restore_unsupported`) voi cau 8.4 buoc 7h; (8) sau commit luu `lastRestore`, nap lai
    danh sach may chan, event `restored` `Khôi phục dữ liệu về bản {HH:mm dd/mm/yyyy}` (hoac
    `restore.undone` `Hoàn tác khôi phục` va xoa lastRestore). Khong TRUNCATE, setval, ALTER
    SEQUENCE, GRANT o bat ky dau (test ghim). Them `preview` (7 dong dung nhan + thu tu 8.3,
    current tu count(*), after tu header, otherTablesDiffer) va `upload` (kiem buoc 1-2, luu
    kind `upload`, raw text giu nguyen, chi header doi kind).
  - `backupRoutes.ts`: `POST /backups/upload` (express.raw octet-stream 64 MB),
    `POST /backups/undo-restore`, `POST /backups/:id/restore-preview`, `POST /backups/:id/restore`
    — moi route qua `requireView('backup')` + id qua BACKUP_ID_PATTERN; mot khung chung
    `restoreRoute` giu file duoi 300 dong (292) theo design 9.
  - `adminRoutes.ts`: `backup.restore?: RestoreRunner` (additive).
  - `build-v4-app.ts` (chi che do PostgreSQL): co bao tri + guard ngay sau csrf; restore runner
    dung `backupRunner.lock` (lock chung 8.2); ban prerestore ghi qua mot runner rieng co lock
    noi bo (neu dung lock chung, restore dang giu lock se tu chan chinh minh o buoc 6);
    `reloadBlockedIps` = `machineBlockGuard.reload`; test tiem `options.admin.maintenance`.
- Stop-if da kiem (chi doc) tren test stack: 15 khoa ngoai; duy nhat `auth_sessions →
  auth_accounts` di tu ngoai tap khoi phuc vao trong, va auth_sessions bi xoa truoc theo 7d →
  dieu kien dung KHONG xay ra.
- Verify (all run 2026-12-15):
  - `adminRestorePlan.test.js` 15/15, `adminRestoreRunner.test.js` 34/34,
    `adminMaintenance.test.js` 8/8 (gom 2 test wiring build-v4-app) — 57/57, du 25 dong bang
    test C2.
  - `adminBackupRoutes.test.js` (C1) van 19/19; regression `tests/server-v4/admin*` + `auth*` +
    moduleCatalog: 26 file 406/406.
  - `pnpm test:safe:server`: PASS 2810 test, 0 fail, 1 skip (227 file; log
    `.tmp/test-runs/20261215-101458-server`).
  - `pnpm run lint:server-v4` exit 0; `pnpm run typecheck:server-v4` exit 0.
  - KHONG chay khoi phuc that nao (dung chi thi task; khoi phuc that chi o C3 sau khi co ban dump).
- Decisions (rule 5):
  - Cong thuc 7f: "0 khi bang rong hoac ket qua am" doc la "0 khi gia tri nextval se tra tiep
    theo (is_called ? last_value + 1 : last_value) da lon hon max" — cach doc duy nhat khop ca
    bon dong bang test (10/true/10 → 0; 25 → 16; 1/false/3 → 4) va cau "khoi phuc ban cua
    chinh database nay khong bao gio can"; con lai dung nguyen max − last + 1 / + 2.
  - Ban prerestore qua runner rieng (lock noi bo) — xem wiring o tren; backupWriter.ts khong sua.
  - Lock lay sau buoc 3 (file/version/confirm/mat khau hong thi khong can lock), truoc buoc 4.
  - `restore_unsupported` tra 500 voi code rieng va cau 7h kem ly do (design chi noi "abort").
  - 409 `nothing_to_undo`: design khong ghim cau — dung `Không có lần khôi phục nào để hoàn tác.`
    (giao dien 10.6 chi hien nut Hoan tac khi co lastRestore).
  - Upload luu header kind `upload` (giu createdAt/actor goc) de danh sach hien dung "tải lên";
    sha256 chi tinh tren than nen van khop.
  - otherTablesDiffer bo qua bang khong bao gio bi khoi phuc (system_events, access_*,
    auth_sessions) vi lech so dong cua chung khong co nghia voi nguoi dung.
  - Hai chinh sua test trong luc lam (khong noi long ky vong): thu tu giua bang ngang hang la
    thu tu trong file (rang buoc that cha-truoc-con van ghim); pool gia them snapshot o BEGIN /
    tra lai o ROLLBACK de test loi giua giao dich co y nghia.
  - Don bead trung `cng-gtdy.7`/`cng-gtdy.9` (B1/B2 tao hai lan; ban that `.8`/`.10` da dong).
- Open: `cng-nyzi` (P3) van mo — wire readBackupStatus cua overview vao backup store that (D1
  can no cho dai so "Bản sao lưu gần nhất").

### C1 — backup writer, list, settings, schedule, download (2026-12-15; bead cng-gtdy.15)

- Done (design 8.1 to 8.3):
  - `backupFormat.ts`: dinh dang `.kpibak` — gzip JSON-lines, dong dau header JSON thuong
    (format/version/schemaVersion/kind/actor/createdAt/tables), moi dong sau la mot bang
    `{ table, rows }` voi `rows` la TEXT THO jsonb_agg doc tu SQL — tuyet doi khong qua
    `JSON.parse` nen so lon 9007199254740993 giu nguyen chu so (test ghim byte-identical);
    sha256 hex dong cuoi, read kiem gzip + checksum + header, bat ky sai khac nao la
    `BackupInvalidError` (routes anh xa thanh `backup_invalid`). Id pattern
    `kpi-yyyymmdd-hhmmss-{auto|manual|prerestore|upgrade|upload}.kpibak`; `buildBackupId`
    theo gio local server; `formatSizeVi` KB nguyen duoi 1 MB, MB mot so le dau phay;
    `formatHmDdMmYyyy` cho cau event downloaded/restored; `kindLabelVi` cho `{kiểu}`.
  - `backupStore.ts`: settings trong `config_documents` key `backup_settings_v1` (upsert,
    doc mac dinh `{ enabled: true, time: '02:30', keep: 14, directory: null }` khi chua co
    hoac JSON loi); validators time `HH:mm` 00-23:00-59, keep trong [7, 14, 30, 60];
    `resolveBackupDirectory` mac dinh `<cwd>/data/backups-v4`, `ensureBackupDirectory`,
    `probeWritable` viet+xoa file tam — thu muc khong ghi duoc la `directory_not_writable`
    voi cau nguyen van 8.3; `listBackupItems` doc header tung file (bo qua file hong/ten
    la), newest-first; `pruneBackups` giu keep auto moi nhat + 5 prerestore moi nhat + 3
    upgrade moi nhat, khong bao gio xoa manual/upload; `backupFilePath` tra null cho id
    khong hop le — khong bao gio join path tu id chua kiem.
  - `backupWriter.ts`: query danh sach base table schema public tru 3 bang loai tru
    (`_migrations`, `_cutover_backfill_checkpoint`, `auth_sessions`), settings doc TRUOC
    transaction, sau do MOT transaction `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`
    doc tung bang bang mot SQL count + `jsonb_agg(to_jsonb(t))::text` (raw text truyen
    nguyen vao file), COMMIT roi moi build+ghi file — nen transaction khong bao gom ghi
    dia; busy lock la object injectable (mot instance chia se cho restore o C2), hai
    backup dong thoi thi cai sau 409 `backup_busy`; loi bat ky ghi event `backup/failed`
    roi rethrow, lock release trong `finally`; auto thanh cong thi prune (loi prune chi
    log). Event `backup/created` summary dung design: `Sao lưu thủ công xong, 812 KB` cho
    file 831,488 bytes (test ghim nguyen cau; stack that in `990 KB` cho 1,013,647 bytes).
  - `backupRoutes.ts`: `GET /admin/backups` shape 8.3 (settings/lastRestore/schemaVersion/
    nextRunAt/items, restorable = schemaVersion file khop server), `POST /admin/backups`
    tao manual, `PUT /admin/backups/settings` validate tung truong + probe thu muc +
    `onSettingsChanged` hook de wiring reload cron, `GET /admin/backups/:id/download` —
    id xau (`../x.kpibak`, `kpi-….kpibak/..`, `kpi-2026-auto.kpibak`) 400 `invalid_request`,
    khong tim thay 404 `not_found`, thanh cong stream octet-stream content-disposition
    attachment + event `backup/downloaded` summary `Tải bản sao lưu {HH:mm dd/mm/yyyy}`;
    moi route sau `requireView('backup')` — auditView-only 403, dataHealthManage 200.
  - `backupSchedule.ts`: factory SYNC (vi `buildV4App` sync) tra handle co `ready`
    promise — init doc settings tu config_documents trong ready; cron node-cron injectable
    chay auto hang ngay theo `time` khi `enabled`; `computeNextRunAt` hom nay neu chua qua
    gio nguoc lai ngay mai, null khi enabled=false; timer upgrade 10s sau tao — backup
    kind `upgrade` chi khi schema version hien tai cao hon moc da thay lan chay truoc
    (luu config_documents `backup_upgrade_marker_v1`), khong backup lai khi restart cung
    version; `reload(settings)` cap nhat cron ngay, race voi init thi settings reload THANG
    (init khong ghi de — ghim bang test); `stop()` huy ca cron lan timer.
  - Wiring `build-v4-app.ts`: runner + schedule chi tao khi co `declarationsPagePool`
    (PostgreSQL mode; sqlite mode tiep tuc 501 `postgres_only` nhu truoc), dispose goi
    `backupSchedule.stop()`, admin router nhan runner dung chung + hook reload cron sau
    PUT settings.
  - `.gitignore`: them `data/backups-v4/` — mot file `.kpibak` chua TOAN BO database nen
    tuyet doi khong duoc commit, ke ca file cua test stack (decision them sau khi thay
    file upgrade that xuat hien untracked).
  - `.cutover/accept-c1-backup.mjs` (new, gitignored): chay backup that tren test stack,
    kiem file tren dia, header gunzip, download quyen + id xau, newest-first, settings
    xau bi chan, cleanup file test o cuoi.
- Verify (all run 2026-12-15):
  - `adminBackupFormat.test.js` 14/14, `adminBackupStore.test.js` 12/12 — hai file phu
    26/26; routes+schedule gop 36/36 (routes 19 gom du 13 dong bang test bat buoc cua task
    + wiring dispose/hook; schedule 17 gom race reload-vs-init).
  - Regression sweep admin+auth 225/225 pass (14 file).
  - `pnpm test:safe:all` sau moi sua doi: PASS 7474 test, 0 fail, 1 skip (700 file,
    400.9 s; log `.tmp/test-runs/20261215-090751-all`).
  - lint:server-v4 + typecheck:server-v4 exit 0.
  - Test stack rebuild + restart (process cu tren port 5001 kill truoc): `node
    .cutover/accept-c1-backup.mjs` ket thuc `RESULT: PASS (23 pass, 0 fail)`. Metrics
    theo yeu cau cua task: POST /admin/backups as admin in
    **size 1,013,647 bytes (~990 KB), rows 34,894, duration ~950 ms** cho toan bo
    database test. Events tren DB that dung copy design: `backup/created` summary
    `Sao lưu thủ công xong, 990 KB`, `backup/downloaded` `Tải bản sao lưu 09:16
    15/12/2026`, `backup/settings` `Đổi lịch sao lưu`. File .kpibak test da cleanup.
  - Bang chung song cua upgrade flow: 10 s sau khi API restart, schedule tu tao
    `data/backups-v4/kpi-20261215-091607-upgrade.kpibak` — kiem chung doc lai doc lap
    (gunzip + sha256 trong header tinh tren body) HOP LE, kind upgrade, actor null,
    schema v28, 33 bang/34,891 rows. File giu lai tren dia (gitignored) nhu mot ban sao
    luu van hanh binh thuong cua test stack.
- Decisions (rule 5):
  - Settings doc truoc transaction (8.2 im lang; doc trong transaction cung duoc nhung
    khong can — settings khong phai du lieu snapshot) — test ghim BEGIN truoc moi
    table-read va COMMIT cuoi thay vi ghim vi tri dau tien.
  - `computeNextRunAt` tra null khi enabled=false — design khong ghim; UI hien thi 'tat'
    tu settings.enabled chu khong can nextRunAt.
  - Upgrade backup chi chay khi schema version CAO HON lan truoc (marker trong
    config_documents) — design noi '10 s sau server start/listen khi schema version
    changed'; restart cung version khong phai 'changed' nen khong backup lai.
  - writeFileSync mot lan tu buffer da build xong trong RAM (khong tmp+rename) — file hong
    do crash giua ghi van bi sha256/gzip tu choi khi restore nen khong the doc du lieu
    hong; design khong yeu cau atomic.
  - `backup/downloaded` ghi event voi `actor` lay tu phien dang nhap — nhat quan moi
    route admin khac.
- Open: bead follow-up `cng-nyzi` (P3) — wire `readBackupStatus` cua admin overview vao
  backup store that (hien overview tra backup null); viec do thuoc C2/D vi can
  lastRestore + auto status day du tu runner.

### B6 — view-as on the server + accept-admin-api.mjs (2026-12-15; bead cng-gtdy.14)

- Done (design 4.6):
  - `authShared.ts`: `VIEW_AS_COOKIE_NAME = 'kpi_view_as'`, `VIEW_AS_TTL_MS` = 30 minutes,
    `setViewAsCookie`/`clearViewAsCookie` with the exact same flags as `kpi_session` (httpOnly,
    lax, secure by environment) but no CSRF companion — every write is blocked while viewing.
    `getSessionTokenFromRequest` returns a non-empty `kpi_view_as` first, else `kpi_session`;
    an empty `kpi_view_as=` falls back to `kpi_session`. This is the only change to session
    resolution, exactly as the design prescribes — every consumer of the session (large body
    parser, legacy compat, AuthController, session context) inherits it.
  - `adminViewAsRoutes.ts` (new): `POST /admin/view-as` requires `accountManage` on the REAL
    session — the route reads `kpi_session` directly, never the resolved token. 409
    `view_as_active` when a view-as cookie is already present, 409 `self_forbidden` when the
    target is the actor, 404 `not_found` when the target is not active; on success it creates
    a session for the target with `viewAsBy` = the actor and `ttlMs` = 30 minutes, sets the
    cookie and records `account` / `view_as.start` with the summary of 10.x. `POST
    /admin/view-as/stop` always answers 200, deletes exactly that session, clears the cookie
    and records `account` / `view_as.stop` with actor = the session's `view_as_by`.
  - `viewAsWriteGuard.ts` (new): a request carrying a non-empty `kpi_view_as` cookie whose
    method is not GET/HEAD/OPTIONS is refused with 403 `view_as_read_only` and the exact
    sentence of 4.6; the sole exception is `POST /api/v4/admin/view-as/stop`. Wired in
    `build-v4-app.ts` directly after the CSRF middleware and before `accessTracker` (order
    7.3), only when the postgres pool exists — sqlite mode never installs the guard (a test
    pins that).
  - `AuthController.session`: answers `viewAs: { username, name } | null` and `viewAsBy`.
    When a non-empty `kpi_view_as` names a session that is gone or expired, the response
    clears that cookie and answers for the real `kpi_session` — `kpi_session` is never
    cleared because of a view-as problem.
  - `.cutover/accept-admin-api.mjs` (new, gitignored): the exact flow of the task — row
    counts before/after, temporary password, 10 wrong passwords, lock, reset, two sessions,
    revoke one, log order, overview `degraded: []`, search hit, view-as start / refused
    write / stop, delete, counts.
- Verify (all run 2026-12-15):
  - `tests/server-v4/adminViewAs.test.js` 23/23 pass — all 13 rows of the task's test table
    plus wiring rows (guard installed in postgres mode, absent in sqlite mode, stop passes
    the guard).
  - Regression sweep: authLogin + authRoutes + postgresAuthStoreAdmin + adminViewAs +
    authAccountsApi 58/58 pass; admin routers sweep 108/108 pass.
  - Test stack rebuilt and restarted (the pre-change API process was found holding port 5001
    and killed first — the B4 lesson): `node .cutover/accept-admin-api.mjs` ends `RESULT:
    PASS (35 checks)`; counts `accounts 8 → 8`, `sessions 9 → 9`, `system_events 27 → 48`
    (+21, expected). `node .cutover/accept-public-viewer-api.mjs` prints `39 PASS, 0 FAIL`.
  - `pnpm test:safe:all` PASS — 7412 tests passed, 0 failed, 1 skipped (696 files, 399.7 s; log .tmp/test-runs/20261215-075545-all) — after every edit.
  - `pnpm run lint:server-v4` and `pnpm run typecheck:server-v4` exit 0.
- Decisions:
  - **Password reset clears the temporary lockout (behaviour change, outside the file
    list).** The task's acceptance flow pins "wait is not needed (reset the lock by `POST
    …/password`)" but design 4.4 is silent about the lock and the implementation did NOT
    clear it — proven empirically on the test stack before the fix (429 right after the
    reset). The two fixed texts can only both hold when the reset clears `locked_until`, and
    operationally that is the obvious intent: the lockout exists against brute force, an
    administrator resetting the password is a stronger signal than any timer. Implemented
    test-first (RED: locked account still 429 after reset; GREEN: 200) as the optional store
    method `clearLoginLock` in the exact pattern of design 4.2 T17 — sqlite stores simply do
    not implement it (they have no lockout at all). No wrapper around authStore exists that
    could swallow the new optional method (checked: the service calls the store directly).
  - Three files outside the task's file list were already required in round 5 for the design
    to be implementable at all, minimal and additive in the T17 pattern: `authTypes.ts`
    (+optional `viewAsBy` on the session record), `postgresAuthStore.ts` (`view_as_by` added
    to the existing `READ_AUTH_SESSION_SQL` select list — same row, no extra query — and
    `normalizeSessionRow` returns it), `authService.ts` (threads `viewAsBy` through
    `restoreSession`). `readSession` previously never returned the column although the
    design's `viewAs` answer is built from it.
  - `AuthController` reads the view-as cookie although the task says "not allowed: reading
    the view-as cookie anywhere except `getSessionTokenFromRequest`, the guard and the two
    routes". The stale-cookie cleanup is a pinned behaviour of `GET /auth/session` in the
    same design section, and it cannot be implemented without reading the cookie there; the
    prohibition targets business modules resolving the cookie on their own, not the session
    endpoint itself. All other reads remain exactly the three allowed places.
  - "accounts equal" of the acceptance spec: deletion is soft (`status = 'deleted'`, the row
    stays), so raw row counts can never be equal after create+delete. The script hard-deletes
    exactly the `accept-admin-nv` row (and its sessions) before counting and again at the end
    — the repo rule "delete the test data you create" — while still verifying through SQL
    that the API delete itself was soft. Counts then compare equal exactly as the spec
    prints.
  - CSRF interplay: the guard sits after `createCsrfProtection` per 7.3; the CSRF middleware
    only engages when `kpi_session` is present, so a probe request carrying only
    `kpi_view_as` reaches the guard — pinned by a wiring test.


### B5 — search endpoint Ctrl K server (2026-12-15; bead cng-gtdy.12)

- Done (design 11.2 server part):
  - `admin/search.ts`: `buildAdminSearchRouter` — `GET /api/v4/admin/search?q=` mounted at the
    admin router root. Open to every signed-in account, and to guests only when the public
    viewer switch is on, exactly the way `declarationPageRoutes.ts` lets guests read
    (`allowPublicViewer` on the route, `isPublicViewerRequest` check; NOT `requireView` — the
    endpoint is not admin-view-only). `q` trimmed, 2 to 60 characters, otherwise
    `{ ok: true, groups: [] }` without a single query. Four group queries run in parallel and
    each is cut to at most 5 items both in SQL (`LIMIT 5`) and in JS (`slice`) so the contract
    holds regardless of the layer; groups without items are omitted, order declaration,
    company, staff, account.
  - `declaration` only when q is 4+ digits and digits-only: non-deleted rows, `declaration_no`
    or `declaration_no_raw` starts with q, newest `declared_at` first; title the full number;
    subtitle `{company}, {dd/mm/yyyy Vietnam}, {staff or "chưa gán nhân viên"}`; href
    `?tab=import&importTab=list&range=all&q=<full number>`.
  - `company`: tax code starts with q OR company name `ILIKE` contains q (the table has no
    folded column — migration 023 provides the `vn_fold` function but no folded column — so
    the design's fallback `ILIKE` applies); subtitle `MST {mst}`; href `?tab=mst-hq&q={mst}`.
  - `staff`: `team_members` of the active roster snapshot (`snapshot_key = 'active'`,
    `active = 1`) whose `full_name` contains q, team name through `teams` on `team_id`;
    subtitle the team; href `?tab=reports&view=staff&staff={name}`.
  - `account` only when the caller holds `accountManage` (the exact check of
    `requireAccountManage`): username or display name contains q; subtitle the role label
    through `ROLE_LABELS[normalizeRoleKey(role)]` — the same convention as
    `adminAccountsRoutes.ts`; href `?tab=admin&view=accounts&account={username}`.
  - LIKE wildcards in q (`%`, `_`, `\`) are escaped so q stays a literal "contains/starts
    with" term; every dynamic href part passes `encodeURIComponent`.
- Verify (all run 2026-12-15):
  - `tests/server-v4/adminSearch.test.js` 13/13 pass — all 9 rows of the task's test table
    plus 4 extra rows pinning the subtitle/href shape of each group.
  - Regression sweep on the touched router: the 10 admin test files plus apiContract 162/162
    pass; the 6 remaining admin files 88/88 pass.
  - `pnpm test:safe:all` PASS — 7388 tests passed, 0 failed, 1 skipped (695 files, 359 s; log .tmp/test-runs/20261215-065428-all) — after every edit.
  - `pnpm run lint:server-v4` and `pnpm run typecheck:server-v4` exit 0.
- Decisions:
  - The 401 sentence for a guest while the public viewer is off: design 11.2 pins no sentence.
    Following the `declarationPageRoutes.ts` pattern (a feature-specific sentence — that route
    answers 'Bạn cần đăng nhập để tra cứu tờ khai.') the endpoint answers 'Bạn cần đăng nhập
    để tìm kiếm.' — NOT the admin sentence, because search is open to every signed-in account.
  - `encodeURIComponent` on every dynamic href part: the design pins the href shapes with raw
    placeholders, but Vietnamese staff names carry spaces and diacritics; URLSearchParams
    decodes transparently, so encoding is correct by construction and the pinned shapes are
    unchanged for ASCII values (declaration numbers, tax codes, usernames).
  - Company/staff/account matching uses `ILIKE` (accent-sensitive) exactly as the design's
    fallback prescribes; introducing `vn_fold` into the queries would go beyond the design.
  - `ORDER BY company_name` / `full_name` / `username` ascending for deterministic output —
    the design pins an order only for declarations (newest first).
  - Accounts of any status except `deleted` may match — the search serves account management,
    where locked accounts must be findable too.
  - `.slice(0, 5)` in JS on top of SQL `LIMIT 5`: the mandatory "7 matching companies → 5
    items" row is verified through a pool stub that does not execute SQL, so the cap is
    enforced in JS as well; cost is zero because SQL already limits.

### B4 — overview, todos, metrics, nightly check, inbox (2026-12-15; bead cng-bfj6)

- Done (design 5.1-5.5, 9):
  - `admin/responseTimer.ts`: `createResponseTimer` — counts `/api/` requests (paths ending in
    `/stream` excluded) into 60 one-minute buckets; `snapshot()` = `{ avgMs, maxMs, samples }` of
    the last hour, empty window = all zeros. Wired in `build-v4-app.ts` right after cors (the
    fullest possible view of the pipeline), PostgreSQL modes only.
  - `admin/todos/` — one file per rule of design 5.2 plus `index.ts` (`runTodoRules`): the 12
    fixed ids in the fixed order with the exact Vietnamese texts (`1.234` grouping through
    `vi-VN`), incidents first; a rule whose reader is missing answers null, a throwing rule is
    skipped and its id joins `degraded` while the overview still answers.
  - `admin/overview.ts`: `buildOverview` — all sub-reads in parallel; a missing reader leaves
    its field `null` without a degraded entry, a throwing one adds the field name to `degraded`;
    todo-rule degraded ids merge in; viewers without `accountManage` never see
    `new-machine-login` (L10); response fallback `{ avgMs: 0, maxMs: 0, samples: 0 }`.
  - `admin/overviewReaders.ts`: real SQL readers — counts (declarations/slips excluding soft
    deletes, staff `active = 1`, all `mst_assignments`, account counts by status), activityToday
    from `system_events` since midnight Vietnam time (the centralized v4 activity log),
    recentImports shaped per design with source file/ecus, duplicate groups, staff without
    account, departed accounts, 90-day stale accounts, new-machine logins (an `(actor, ip)`
    first seen in the last 24 h while the account logged in before — the first-ever login of an
    account yields no todo), database stats (latency, size, schema version read straight from
    `_migrations`).
  - `admin/dataCheck.ts`: `runDataChecks` (the three fixed checks of design 5.4 — departed MST
    assignees, declarations of the last 90 days whose staff snapshot matches no name or alias
    through the existing `normalizeName`, pending slips of departed staff),
    `writeStoredDataCheck` into `config_documents` key `admin_data_check_v1`,
    `readStoredDataCheck`, and `createNightlyDataCheck` — node-cron `30 2 * * *` (server-local
    time, the same convention as every cron in this server), `{ stop, runNow }`, errors caught
    and logged. The nightly check NEVER runs inside `GET /admin/overview` — the overview reads
    the stored document only (not-allowed of the task).
  - `admin/adminOverviewRoutes.ts`: `GET /admin/overview` (view `status`), `GET /admin/inbox`
    (any signed-in account; staff without admin views get `{ items: [], count: 0 }` 200;
    incidents only for `status` viewers, machine/account findings only for `accountManage`),
    `POST /admin/check/run` runs the check at once and stores it. `recentActivity` reuses
    `fetchLogPage` with the 6 newest items and the auth-visibility rule of 6.3.
  - `declarations/ecusAutoSyncStatus.ts` (new): `readSyncStatusSnapshot` + `computeHealth`
    extracted out of `ecusAutoSyncRoutes.ts`; the `/sync/status` route now consumes the same
    snapshot and deletes the sensitive fields for non-manage callers — no logic copied into the
    admin module (not-allowed of the task). Route behaviour unchanged (20/20 existing tests).
  - `app/build-v4-app.ts` wiring: `createResponseTimer` + `createNightlyDataCheck` instantiated
    in PostgreSQL modes only, both disposable through `runtimePersistenceDispose`
    (`nightlyDataCheck.stop()`); `buildAdminRouter` receives `responseTimer`, `startedAt` and
    `ports` — `readSyncStatus` reading the same `EcusAutoSyncService` instance lazily through
    `ecusAutoSyncServiceOut.current`, `readUnknownTypeCodes` delegating to the existing
    `listUnknownTypeCodes` service (no route logic copied), `isPublicViewerEnabled` from
    `auth/publicViewer.ts`, `schemaVersion` reading `max(version)` from `_migrations`.
- Verify (all run 2026-12-15):
  - The four task test files together 72/72 pass: `adminTodos.test.js` 20/20,
    `adminResponseTimer.test.js` 9/9 (incl. the four wiring tests — timer mounted in postgres
    mode only, nightly stopped on dispose), `adminOverview.test.js` 32/32,
    `adminDataCheck.test.js` 11/11. All 21 rows of the task's test table covered.
  - Regression sweep on the touched wiring: `ecusAutoSyncRoutes`/`ecusAutoSyncPlan`/
    `ecusAutoSyncService`/`apiContract`/`adminAccessTracker`/`adminMachineBlockGuard` 112/112 pass.
  - `pnpm test:safe:all` PASS — 7375 tests passed, 0 failed, 1 skipped (694 files, 366 s) — after every edit.
  - `pnpm run lint:server-v4` and `pnpm run typecheck:server-v4` exit 0.
  - Test stack (rebuild + restart): `GET /api/v4/admin/overview` as admin answers 200 with
    `degraded: []`; todo ids: `["decl-no-staff","mst-unassigned","slips-pending","unknown-type-codes","staff-no-account"]`; after `POST /check/run` the stored finding surfaced `check-decl-unknown-staff` (73 declarations) exactly one todo per positive finding. Inbox 200, database schema v28 latency 17 ms.
- Decisions:
  - `readBackupStatus` deliberately left unwired: the backup system of design 8 is task C1 and
    does not exist yet, and the design never names a backup source for the overview. The field
    answers `null` (no degraded entry — the semantics of a missing reader); follow-up bead
    `cng-nyzi` tells C1 to wire the port (`backup_settings_v1` + `system_events` area `backup`).
  - `activityToday` counts `system_events` (the only centralized activity log of v4) since
    midnight Vietnam time; business writes that do not emit events are not counted.
  - `readSyncStatusSnapshot` carries the full state and the route deletes sensitive fields for
    non-manage callers, so both consumers share exactly one logic source.
  - Server `startedAt` is the build time of the app object (within milliseconds of process
    start); the response timer is mounted after cors so even machine-blocked requests count
    toward the observed response behaviour.

### B3 — access tracking, machines, sessions, block (2026-12-15; bead cng-gtdy.11)

- Done (design 7.1-7.5, 9):
  - `admin/access/machineNames.ts`: `createMachineNameResolver` — reverse-DNS lookup with a 2 s
    timeout, first label of `KETOAN-02.congty.local` becomes `KETOAN-02`; failures and timeouts
    resolve to `null` and every outcome is cached per IP.
  - `admin/access/accessTracker.ts`: `createAccessTracker` — in-memory per-IP hit counting, no
    database query in the request path; flushes every 30 s and on dispose; skips `/api/v4/health`
    and non-`/api/` requests; batch-upserts `access_machines` (first/last seen, user agent, last
    username of authenticated callers) and `access_daily` per Vietnam date; keeps the data for the
    next flush when a flush fails; memory capped at 5000 IPs; `touchSessions` on the auth store;
    starts machine-name resolution for unnamed IPs after each flush (name written by raw UPDATE,
    failures cached as null and never retried).
  - `admin/access/machineBlockGuard.ts`: `createMachineBlockGuard` — in-memory blocked-IP set
    refreshed from `access_machines` every 60 s and through `reload()`; blocked requests get 403
    `machine_blocked` with the exact design sentence; a failed load/reload keeps the previous set;
    the guard never throws into the request path. Exposes `{ middleware, reload, ready, dispose,
    isBlocked }`.
  - `admin/access/accessStore.ts`: read/store helpers — `listAccessMachines` (joined with the
    Vietnam-date daily hits), `upsertMachine`, `listLoginEvents` (system_events area `auth`,
    keyset pagination on `(occurred_at, id)` with the bigint cast), `countFailedLoginsToday`,
    `listIpsSeenOn`, `fetchSystemActorNames`.
  - `admin/adminAccessRoutes.ts`: `GET /admin/access` — summary strip (sessions, machinesToday,
    failedLoginsToday, newMachines), `forwarding.ok` true when at least one active session was
    seen today through a non-loopback IP; sessions shaped per design 7.4 (id = first 16 hex of
    sha256(token), no raw token, `current` by caller token, display names from the account list,
    `Khách (không đăng nhập)` for null usernames); machines sorted by lastSeenAt desc, at most
    500, `isNew` = first seen within 24 h. `GET /admin/access/logins` — login events with
    machine label/name joined from `access_machines`, `nextBefore` cursor. Both require
    `accountManage`; `auditView`-only callers get 403.
  - `PATCH /admin/machines/:ip` — label at most 60 chars (400 `invalid_request`), empty string
    clears; block rules per design: loopback → 409 `block_forbidden` `Không chặn được chính máy
    chủ.`, caller's own IP → `Không chặn được máy bạn đang dùng.`, untrustworthy real-IP
    forwarding → `Chưa chặn được vì hệ thống chưa nhận được địa chỉ máy thật.`; a successful
    block awaits `machineBlockReload()` before answering so the guard refuses that IP at once;
    events `machine.named`/`machine.blocked`/`machine.unblocked` with the exact summaries
    (`Đặt tên máy 192.168.1.15: Máy của Lan`). `DELETE /admin/sessions/:id` — 409
    `self_forbidden` for the caller's own current session, 404 `not_found` otherwise when
    missing; event `session.revoked`.
  - `app/build-v4-app.ts`: both middlewares instantiated only in the PostgreSQL modes (never in
    `sqlite-dual-write`) and mounted in the exact relative order of design 7.3 — after cors,
    before gzip/parsers for the guard; after the CSRF/write guards, before API version headers
    for the tracker; both disposed with the app; `machineBlockReload` passed into the admin
    router (`AdminRouterOptions.machineBlockReload`, optional and additive).
- Verify (all run 2026-12-15):
  - The three task test files together 40/40 pass: `adminAccessTracker.test.js` 14/14 (incl. the
    four wiring tests — guard/tracker mounted, relative order of design 7.3, disposal, absent in
    `sqlite-dual-write`), `adminMachineBlockGuard.test.js` 5/5, `adminAccessRoutes.test.js` 21/21.
    All 17 rows of the task's test table covered.
  - Regression sweep: wiring/catalog/log/accounts/contract files `Tests 106 passed (106)`; auth +
    shell files `Tests 43 passed (43)`.
  - `pnpm run typecheck:server-v4` exit 0; `pnpm run lint:server-v4` exit 0.
  - Full checkpoint `pnpm test:safe:all`: PASS 7303 test 0 fail 1 skip (690 file; log .tmp/test-runs/20261215-043551-all).
- Decisions: (a) `touchSessions` treated as optional on the auth store type — the production
  PostgreSQL store implements it, the SQLite store does not need it; (b) `machineName` is not part
  of `readClientNetwork`'s `ClientNetwork`, so admin PATCH/DELETE events record it as null exactly
  like the auth events do — the machine identity shown in events comes from the `machine:` fact
  strings instead; (c) login-events cursor uses the `(occurred_at, id)` tuple with a `::bigint`
  cast because `system_events.id` is BIGSERIAL; (d) the summary `machinesToday` counts distinct
  IPs present in `access_daily` for the Vietnam date — machines that actually hit the API today.
- Open: nothing.


### B2 — log sources, merge, detail, CSV, routes (2026-12-15; bead cng-gtdy.10)

- Done (design 6.2, 6.3, 3.1, 9; visibility L10):
  - `admin/logMerge.ts`: `mergeLogPages` — newest-first merge of per-source pages, ties broken by
    the higher id string, plus the opaque cursor `<iso at>|<id>` (`parseLogCursor`/
    `formatLogCursor`).
  - `admin/logSources/` (10 files): one source per event family — `declSource` (declaration_events
    joined to declarations for the number, summaries per event_type incl. manual_patch key minus
    the trailing underscore, soft/hard delete), `mstSource` (mst_assignment_events, field labels
    of design 6.2, auto-create origin), `agencySource` (binding events), `teamSource` (team_events
    payload shapes incl. member_moved from/to teams), `ruleSource` (kpi_rule_set_history),
    `slipSource` (kpi_adjustments history_jsonb elements with ids `slip:<adjustment>:<history>`),
    `jobSource` (import_jobs completed/failed, counters from result_jsonb), `exportSource`
    (reporting_projections audit entries), `sysSource` (system_events incl. the L10 filter —
    auth/access areas only for `accountManage` holders). Shared SQL helpers in `index.ts`
    (`applyCommonSqlFilters`, `cursorCondition`, `resolveActorName` — `system`/
    `ecus-bridge-service`/empty all map to `Hệ thống`) plus a memory-filter helper for the
    JSONB-backed sources. Every source answers `limit+1` rows newest-first; no SQL UNION, no
    writes, `audit_logs_v1` is never read.
  - `admin/logDetail.ts`: `fetchLogDetail` re-reads the original row by `<source>:<id>` and builds
    `changes`/`facts` — declaration field translation table of design 6.3 (unknown fields keep the
    raw name), team `member_updated` `{field,from,to}` normalized, mst/agency from/to pairs,
    permission added/removed rendered with the Vietnamese labels of design 3.1 (`Không`/`Có`),
    delete reasons, job range+counters, slip month, rule name+version, export `Mã xác thực file`.
    Visibility L10: callers without `accountManage` get 404 for sys auth/access items and never
    see `Máy`/`Trình duyệt` facts (exports included).
  - `admin/logCsv.ts`: UTF-8 BOM, `;`-separated columns `Thời gian;Người thực hiện;Khu vực;Việc đã
    làm;Đối tượng`, timestamps `HH:mm dd/mm/yyyy` Asia/Ho_Chi_Minh, filename
    `nhat-ky-{yyyymmdd-HHmm}.csv`.
  - `admin/adminLogRoutes.ts`: `GET /log` (filters q/area/actor/from/to, q shorter than 2 chars
    ignored, cursor pagination with `nextBefore`, limit max 100), `GET /log/detail` (404
    `not_found`/`Không tìm thấy mục nhật ký.`), `GET /log/export` (same filters, no cursor, cap
    5000 rows). All behind `requireView('log')` — auditView passes, dataHealthView-only is 403.
  - `admin/adminAccountsRoutes.ts`: `recentActivity` of the account detail endpoint now wired —
    10 newest merged log items with `actor` = the username; the endpoint requires
    `accountManage` so `includeAuthAccess` is always true there. `fetchLogPage` now loads
    account display names itself when the caller passes none.
  - Internal server imports use the `.js` extension throughout the new files (the server tsconfig
    does not enable `allowImportingTsExtensions`).
- Verify (all run 2026-12-15):
  - The three task test files: `adminLogMerge.test.js` 8/8, `adminLogSources.test.js`,
    `adminLogRoutes.test.js` — plus `adminAccountsRoutes.test.js`; together 83/83 pass across the
    four files. All 24 rows of the task's test table covered.
  - Regression sweep of 9 related files (module wiring, catalog, auth): `Tests 132 passed (132)`;
    plus `apiContract + postgresAuthStoreAdmin + v4RolloutStatus` 32/32.
  - `pnpm run typecheck:server-v4` exit 0; `pnpm run lint:server-v4` exit 0 (no warnings).
  - Full checkpoint `pnpm test:safe:all`: PASS 7263 test 0 fail 1 skip (687 file; log .tmp/test-runs/20261215-032737-all).
- Decisions: (a) detail re-reads the source row by id instead of carrying payload through the
  list item — keeps list items small and matches the design contract; (b) the CSV export caps at
  5000 rows per design 6.3 without a cursor; (c) export audit `Máy` uses the entry `ipAddress`,
  sys `Máy` prefers `machine_name` then `ip`; (d) `changes` for permission events use the design
  3.1 Vietnamese labels, unknown permission keys keep the raw key.
- Open: none for B2 — the log backend is complete. B3 (access tracking, machines, sessions,
  block) is next; the status/inbox/search/check routes and view-as/backup groups are still
  catalog metadata only.

### B1 — module skeleton and account endpoints (2026-12-15; bead cng-gtdy.8)

- Done (design 9, 2.1, 5.2 rule 8, 7.4):
  - `admin/adminAccess.ts`: server copy of `resolveAdminViews` — same table as design 2.1, strict
    `=== true` so the string `'true'` grants nothing.
  - `admin/adminHttp.ts`: the single error helper `{ ok: false, error: { code, message } }` of
    design 9 plus `requireAccountManage` and `requireView(view)`; 401 `auth_required` and 403
    `forbidden` reuse the exact sentences of authService/design 3.3.
  - `admin/admin.module.ts`: catalog entry `admin` at `/api/v4/admin` listing every route of the
    design file (status/log/access/accounts/view-as/backups groups); runtime wiring lands task by
    task. `runtimeRouteCoverage.ts` needed no edit — it derives from the catalog.
  - `admin/adminRoutes.ts`: `buildAdminRouter` — `/__meta` open, then the pool gate: no pool
    (SQLite mode/tests) answers 501 `postgres_only` with `Tính năng này chỉ có trên hệ thống PostgreSQL.`
    on every feature route. Mounted in `build-v4-app.ts` with the existing `declarationsPagePool`
    (no new pool), the auth store and the system-events writer; `implementedModuleIds` gains `admin`.
  - `admin/adminAccountsRoutes.ts` (under 300 lines): `GET /accounts` — every status, the account
    shape of design 9 (`extra`/`missing` diffed against `getPermissionTemplate` over the 17 keys,
    `permissionCount` counts held keys, `sessionCount` counts non-expired sessions, never any
    `passwordHash`); `staffWithoutAccount` per design 5.2 rule 8 — a `team_memberships` row whose
    `valid_during` contains today (Asia/Ho_Chi_Minh), linked member ids read as `legacy_member_id`,
    only `active`/`locked` accounts count as "has account", deterministic `ORDER BY`;
    `GET /accounts/:username` — same account plus `sessions` in the design 7.4 shape (id = first
    16 hex of sha256(token), token never leaves the server, `current` = the caller's own session,
    `userAgentLabel` via `describeUserAgent`, `machineLabel` looked up from `access_machines`),
    404 `not_found`/`Không tìm thấy tài khoản.`, `recentActivity: []` until B2 per tasks.md.
    Both handlers are try/catch wrapped (500 `internal_error`) per repo controller style.
- Verify (all run 2026-12-15):
  - The three task test files: `adminModule.test.js` 10/10, `adminAccountsRoutes.test.js` 15/15,
    `moduleCatalog.test.js` — together 29/29 pass; all 11 rows of the task's test table covered.
  - Regression sweep `adminModule + adminAccountsRoutes + moduleCatalog + appShell +
    v4RolloutStatus + authRoutes + authAccountsAdmin + authLogin + postgresAuthStoreAdmin`:
    `Test Files 9 passed (9)`, `Tests 91 passed (91)`.
  - `pnpm run typecheck:server-v4` exit 0; `pnpm run lint:server-v4` exit 0.
- Test-only fixture updates (task allows): `moduleCatalog.test.js` boundary list gains `admin`
  after `auth`; `v4RolloutStatus.test.js` implemented-modules mirror gains `admin` (both pin the
  module inventory, which this task extends).
- Decision: (a) `holders` counts `active` accounts holding `accountManage` — consistent with the
  by-permission view footer `Chỉ tính tài khoản đang dùng.` and with the G1 guard semantics of A5;
  (b) `requireView(view)` is curried so route files can pre-bind `const requireStatus = requireView('status')`;
  (c) when the auth store lacks `listAllAccounts` (SQLite) the accounts endpoints answer the same
  501 `postgres_only` — that combination cannot occur in the production wiring;
  (d) account sorting follows the store order (`sortAuthAccounts` by username) — design pins none.
- Open: `recentActivity` of the detail endpoint is `[]` until B2 wires the log merge; view-as,
  access, log, status and backup routes are catalog metadata only until B2–B5/D land.

### A5 — accounts, sessions, lockout, temporary passwords (2026-12-15; bead cng-gtdy.6)

- Done (design 4.2–4.5, 6.1):
  - `authStore.ts`/`authTypes.ts`: new optional members (`listAllAccounts`, `setAccountStatus`,
    `setMustChangePassword`, `recordLoginSuccess`, `recordLoginFailure`, `listSessions`,
    `touchSessions`, `deleteSessionsForUser`, `createSession` metadata) — only
    `PostgresAuthStore` implements them; the SQLite/fake fallback is untouched.
  - `postgresAuthStore.ts`: full implementation of the optional members; the nine columns of
    design 4.1 in both `CREATE TABLE IF NOT EXISTS` statements (the A4 handoff requirement),
    plus the missing `created_at`; `saveAccounts` upsert never touches the admin columns and
    soft-deletes active accounts missing from the payload (never on an empty payload);
    the 5-minute lock resets the failure counter to 0 per design 4.3 row 5.
  - `authService.ts`: login table of design 4.3 — unknown/deleted username is a bare 401,
    admin-locked accounts get 403 `account_locked`, a temporary lock answers 429 `login_locked`
    even with the right password, attempts 1–9 count down in the Vietnamese sentence, attempt 10
    locks for 5 minutes and writes `auth/login.locked`; concurrent sessions allowed, created with
    ip/machineName/userAgent; logout and session restore write events; `generateTemporaryPassword`
    (`Kpi-xxxx-xxxx`, `crypto.randomInt`, regenerated until it holds lower+upper+digit) when
    creating/resetting without a password, forcing `mustChangePassword`; lifecycle —
    `PATCH` accepts `status: active|locked` (locking deletes the account's sessions), `DELETE`
    soft-deletes, `POST /accounts/:username/restore` only revives deleted ones; guards G1/G2 count
    holders as `status='active'` accounts holding `accountManage` on post-change state (counted
    before stripping admin fields, fixing a subtle miscount of locked holders); every action
    writes `system_events` per design 6.1 — no field ever holds password/hash/token/temp password
    (test asserts this over a full action chain).
  - `AuthController`/`authRoutes`: status in the patch schema, optional password in create/reset
    schemas, the restore route, network context plumbed into every service call.
  - `build-v4-app.ts`: `buildAuthRouter` now receives `{ events, readNetwork }` — system events
    written through `declarationsPagePool`; `auth.module.ts` catalog lists all account routes.
- Test-stack verification (the part unit tests cannot cover — real Postgres):
  - Wrote `.cutover/accept-a5-auth-api.mjs` (gitignored like its siblings): wrong password once
    answers the exact countdown sentence (proves lockout works on real SQL), correct login 200,
    session carries `mustChangePassword`, `/accounts` 200 without `passwordHash`, and
    `system_events` holds `login.ok`/`login.failed` rows with no password anywhere.
    Final result: **16 PASS, 0 FAIL**. `accept-public-viewer-api.mjs`: **39 PASS, 0 FAIL**.
  - During that acceptance the API answered `accountManage: false` for admin — traced layer by
    layer (DB rows correct, domain merge correct, store output wrong) to a real production bug:
    `normalizePermissionOverrides` turned every key missing from `permissions_override` into an
    explicit `false`, so the role template never applied. Before migration 028 the override rows
    always carried every key, so the bug was invisible; the clean-up of design 3.2 exposed it —
    admin lost all admin powers on the real system. Fixed by returning a sparse map (only keys
    explicitly present), with a regression test in `postgresAuthStoreAdmin.test.js`.
- Verify (all run 2026-12-15):
  - `pnpm test:safe:all` (final run, after every production edit including the sparse-override fix):
    `=== Tổng tất cả: PASS | 8 lô | file 682 pass, 0 fail, 0 skip (682) | test 7170 pass, 0 fail, 1 skip (7171) | 359.9 s`
    (log `.tmp/test-runs/20261215-005858-all`).
  - The two changed auth files plus regression: `authLogin`/`authAccountsAdmin`/`authRoutes`/
    `postgresAuthStoreAdmin`/`postgresAuthStoreDeleteAccount` 51/51 pass.
  - `pnpm run lint:server-v4` exit 0; `pnpm run typecheck:server-v4` exit 0.
- Test-only pre-existing fixes made during the checkpoint (disclosed per task rules):
  `tests/reportViewer.test.jsx` fixtures now pass explicit permissions (P7 reads permissions,
  not role — regression left over from A3); `tests/ExportAuditReport.test.jsx`
  `computeDefaultRange` now formats local dates like production (`toISOString` is UTC — the
  test failed between 00:00 and 07:00 ICT).
- Decision: (a) `normalizePermissionOverrides` is now sparse — the bug was small, central to A5
  acceptance, and blocking, so it is fixed here with its regression test rather than deferred;
  (b) permission-event summaries use the technical keys (`dataOverride`), not the Vietnamese
  labels — those labels live in the client-only `adminPermissions.js`; (c) accounts whose store
  lacks `listAllAccounts` treat restore as 404 (degraded capability, consistent with 4.2);
  (d) `saveAccounts` still writes merged full-key permissions back to `permissions_override`
  when a profile is saved — pre-existing behaviour, unchanged here; the new admin UI tasks own
  the decision to write sparse overrides.
- Open: nothing for A5. The next admin-UI tasks should decide whether account editing writes
  sparse overrides (design 3.1) — currently every save re-freezes the full key set.

### A4 — migration 028, system events, client network identity (2026-12-14; bead cng-gtdy.5)

- Done:
  - Migration 028 `admin_area`: nine new columns on `auth_accounts`/`auth_sessions` (design 4.1),
    tables `system_events` (design 6.1) and `access_machines`/`access_daily` (design 7.2), plus the
    one-time override clean-up of design 3.2 (removes `accountManage`, `dataHealthManage`,
    `aiAssistUse`, `aiAssistManage`, `notificationView` from every stored `permissions_override`).
    `down` drops the three tables and exactly the nine columns. `admin_area` was added to the
    exclusion list of the test "all entity tables have updated_at triggers" — the new tables are
    log/access tables without `updated_at`, per design.
  - `server-v4/src/http/clientNetwork.ts`: `readClientNetwork`, `normalizeIp`,
    `describeUserAgent`, `isLoopback` per T13 — `X-Forwarded-For` is only trusted when the socket
    peer is loopback or listed in `KPI_TRUSTED_PROXIES`.
  - `server-v4/src/modules/admin/systemEvents.ts`: `createSystemEventWriter`; `record()` never
    throws (one `console.error` on pool failure); the INSERT holds no password or token column.
  - `reportingRuntime.ts`: `resolveClientNetworkMeta` now reads ip/user-agent through
    `readClientNetwork`; `clientHost` still comes from `x-client-hostname`/`x-forwarded-host`
    (unchanged). The old unconditional-XFF helper is deleted.
  - `vite.config.js`: `xfwd: true` on the `/api` dev proxy (the config has no `preview` section).
- Test-stack verification (the required before/after comparison):
  - Before snapshot printed for all 7 accounts with the pre-A2 `mergePermissions`
    (`git show abf4717~1:packages/domain/src/accountRoles.js` saved under `.tmp/`).
  - `node .cutover/run-migration.mjs` printed
    `MIGRATION_RESULT {"appliedCount":1,"actualVersion":28,"compatible":true,"allowsDataMigration":true,"runtimeRW":"verified"}`
    — **actualVersion 28**.
  - After snapshot printed with the new code; comparison:
    `COMPARE: 7 tai khoan kiem tra, 0 van de` / `COMPARE OK: hai danh sach khop nhau theo luat task A4`.
    The only differences are the allowed ones: AI keys gone everywhere; `dataOverride`,
    `reportsSchedule`, `dataHealthManage` true exactly for `admin` (the only account that had
    `accountManage`); `demo.creator` (manager, no `accountManage`) correctly lost `dataHealthManage`.
- Verify (all run 2026-12-14):
  - `pnpm exec vitest run tests/server-v4/reportingRuntime.test.js tests/server-v4/reportingExportRoutes.test.js tests/server-v4/reportingService.test.js tests/server-v4/reportingProjectionPostgres.test.js tests/server-v4/reportingTimeline.service.test.ts tests/server-v4/migrationFiles.test.ts tests/server-v4/clientNetwork.test.js tests/server-v4/adminSystemEvents.test.js --environment node`:
    `Test Files 8 passed (8)`, `Tests 88 passed (88)`.
  - `pnpm run lint:server-v4` exit 0; `pnpm run typecheck:server-v4` exit 0.
- Decision (rule 5): the matching `CREATE TABLE IF NOT EXISTS` columns in `postgresAuthStore.ts`
  (last sentence of design 4.1) are deferred to task A5 — that file is not in A4's file list but
  heads A5's, and design 4.2 makes A5 implement the store members that use those columns.
  **A5 must add the nine columns to both CREATE TABLE statements there.**
- Open: nothing.

### A3 — permission rules P1 to P8 and guards (2026-12-14)

- Done: every rule of design 3.3 now reads permissions instead of role; guards G1/G2/G3 of
  design 3.4 in `authService.ts`.
  - P1 `authService.ts`: account administration depends only on `accountManage` (role no longer
    force-grants it); message `Tài khoản hiện chưa được cấp quyền quản lý tài khoản.`
  - P2 `teamsService.ts`: team date edits need `dataOverride || accountManage`, code stays
    `admin_required`, message `Bạn cần quyền "Thao tác dữ liệu nâng cao" để sửa ngày.`
  - P3 `declarationsLifecycleService.ts`: hard delete and reviewed-row override need
    `dataOverride || accountManage` (on top of `importEdit`).
  - P4 `declarationsService.ts`: bulk edit of reviewed rows — same pair; message `Sửa hàng loạt
    bỏ qua tờ khai đã rà soát; cần quyền "Thao tác dữ liệu nâng cao" để ghi đè.`
  - P5 `licenseReconcileRoutes.ts`: backfill needs `dataOverride || accountManage`, message unchanged.
  - P6 `ecusOperatorsRoutes.ts`: `/refetch` needs `dataOverride || accountManage`, message unchanged.
  - P7 server `ReportingController.ts`: `saveSchedule`/`deleteSchedule` need
    `reportsSchedule || accountManage` (was `reportsExport || accountManage`), message unchanged;
    client `ReportViewer.tsx` offers "Lịch gửi báo cáo" for `reportsSchedule || accountManage`
    instead of admin role (9 use sites).
  - P8 `importWorkspaceAccess.ts`: `canHardDelete` = `dataOverride || accountManage`.
  - G1/G2/G3 `authService.ts`: holder = account actually holding `accountManage`
    (`countAccountManagers` replaces the role-based `countAdmins`); deleting or stripping the
    last holder (permission edit or role change) → 409 `last_admin`; deleting one's own account →
    409 `self_forbidden`; role change resets permissions to the new role template, then G1 applies.
  - Extra needed by the grep gate (not in the P table, decision logged): the legacy modules
    `backup/backupRoutes.ts` and `duplicate-policy/duplicatePolicyRoutes.ts` also checked role
    (`isAdminRole`, `isAdminRole || manager`) right above an existing permission check
    (`accountManage`, `syncManage`). Removed only the role checks; the permission checks — already
    the spec-conformant rules — are unchanged. Both modules are deleted entirely in task D6.
  - P9 not touched (task E2); P10 not touched; what `accountManage` implies not changed (T9).
- Verify (all run 2026-12-14 after the change):
  - `pnpm exec vitest run tests/server-v4/authRoutes.test.js tests/server-v4/teamsCommandsRoute.test.js tests/server-v4/declarationsLifecycleRoutes.test.js tests/server-v4/declarationDetailBulk.test.js tests/server-v4/licenseReconcileRoutes.test.js tests/server-v4/ecusOperatorsRoutes.test.js tests/server-v4/runtimeRoutes.test.js tests/server-v4/duplicatePolicyRoutes.test.js tests/server-v4/backupRoutes.test.js --environment node`: `Test Files 9 passed (9)`, `Tests 156 passed (156)`.
  - `pnpm exec vitest run tests/reportViewer.views.test.jsx tests/importWorkspace.access.test.tsx`: `Test Files 2 passed (2)`, `Tests 59 passed (59)`.
  - `pnpm exec vitest run tests/server-v4/authRoutes.test.js` after adding the G1 role-change row: `Tests 10 passed (10)`.
  - grep gate: `git grep -n "isAdminRole(" -- server-v4/src/modules src` prints only
    `authShared.ts:166`, `authShared.ts:213`, `uiPreferencesService.ts:90`, `uiPreferencesService.ts:104`
    (the allowed files; `sharedSyncStorage.ts` sits outside the grep paths).
  - `pnpm lint` exit 0; `pnpm run typecheck:frontend` exit 0; `pnpm run typecheck:server-v4` exit 0.
- Known follow-up for A5 (noted in a code comment): `countAccountManagers` counts every record
  because accounts have no `status` before migration 028; when A5 adds locking, the count must
  filter `status active` and the lock path must apply G1 (test row "lock the only holder").
- Open: nothing.

### A2 — permission keys, templates and labels (2026-12-14)

- Done: `ACCOUNT_PERMISSION_KEYS` is now exactly the 17 keys of design 3.1 in table order
  (dropped `aiAssistUse`/`aiAssistManage`; added `dataOverride`, `reportsSchedule`). Templates:
  admin 17 true, manager 13 (lost `dataHealthManage` per design 3.2), lead 9, staff 2. P0:
  `mergePermissions` no longer forces `accountManage` from the role — it merges like every
  other key. New `src/components/admin/adminPermissions.js` holds `PERMISSION_GROUPS`
  (Tờ khai, Tổ chức, KPI, Báo cáo, Quản trị) and `PERMISSION_DETAILS` verbatim from design 3.1;
  `accountManagerPermissions.js` re-exports it (`PERMISSION_CATEGORY_ORDER` = groups + `Khác`).
  `useKpiPermissions` gained `canDataOverride`/`canScheduleReports` (both cascade
  `|| accountManage`, mirroring P2–P7). `localAuth.js` guest viewer and `App.tsx` guest default
  updated to the 17-key shape; `.d.ts` and `src/types/index.ts` updated.
- Verify (all run 2026-12-14):
  - `pnpm exec vitest run tests/accountRoles.test.js tests/adminPermissions.test.js tests/accountManagerPermissions.test.js tests/useKpiPermissions.test.jsx`: `Test Files 4 passed (4)`, `Tests 25 passed (25)`.
  - `git grep -n "aiAssist" -- src server-v4/src packages tests` prints nothing.
  - `pnpm lint` exit 0; `pnpm run typecheck:frontend` exit 0; `pnpm run typecheck:server-v4` exit 0.
  - Pre-commit rehearsal: `pnpm exec vitest run tests/server-v4 --environment node` — `Test Files 201 passed (201)`, `Tests 2369 passed | 1 skipped (2370)`; the 4 hook frontend files `Tests 92 passed (92)`.
- Rewritten pinning tests (spec allows): `tests/accountRoles.test.js` (old file pinned the AI
  keys the spec deletes; rewritten to the A2 test table), `tests/accountManagerPermissions.test.js`
  (grouped-permission test used the pre-A2 category names; rewritten to the new groups).
- Readers of `accountManage` that assume the admin role on the client — for task A3:
  - `src/auth/localAuth.js:588` `user?.role !== "admin" || !user?.permissions?.accountManage` (reload accounts gate).
  - `src/components/AuditLog.tsx:141` `role === "admin" && permissions.accountManage`.
  - `src/components/AccountManager.tsx:550,749` forces the `accountManage` checkbox off for non-admin roles (old page, replaced in D6).
  - `src/components/account-manager/AccountCreateFormPanel.jsx:163` and `AccountPermissionsDialog.jsx:115` disable the checkbox for non-admin roles (same note).
  - `src/components/ReportViewer.tsx:166` `isAdminRole` for the "Lịch gửi báo cáo" view (P7).
  - `src/components/importWorkspace/importWorkspaceAccess.ts:45-46` `canEditRows`/`canHardDelete` read `accountManage` (P8).
  - `src/components/MstHqContainer.tsx:125` `canRefetch` reads `accountManage` (P6 client mirror).
  - No role assumption (read-only cascades, keep): `useKpiPermissions.js`, `appShellNavigation.ts:235-236`, `NotificationCenter.tsx:114`.
- SQLite fallback note (design 3.2): the override clean-up runs only in migration 028 on
  PostgreSQL; the SQLite fallback mode gets no such clean-up — it is a development mode only.
- Constraint held: did not rebuild or restart the test-stack API (must stay untouched until
  migration 028 is applied in A4).
- Open: nothing.

### A1 — remove the old AI assistant (2026-12-14)

- Done: deleted `src/components/AiAssistant.tsx`, `src/components/ai-assistant/`, `src/lib/aiClient.js`,
  `server-v4/src/modules/ai/` and the 10 AI test files; removed every AI reference from
  `KPICalculator.tsx`, `appShellNavigation.ts` (tab, access flag, rail group; added alias
  `ai → reports`), `useKpiPermissions.js`, `apiRoutes.js`, `chunkStrategy.js`,
  `contractGapDetector.js`, `module-catalog.ts`, `build-v4-app.ts`; rewrote the pinning tests.
  Permission keys `aiAssistUse`/`aiAssistManage` untouched (task A2).
- Verify (all run 2026-12-14 after the change):
  - grep gate: `git grep -n -i "aiassist|ai-assistant|aiClient|API_V4_ROUTES.ai|buildAiRouter|aiModule|canUseAi" -- src server-v4/src tests packages` prints only lines of the six allowed files
    (accountRoles.*, types/index.ts, localAuth.js, App.tsx, accountManagerPermissions.js, accountRoles.test.js).
  - `pnpm exec vitest run tests/appShellNavigation.test.js tests/useKpiPermissions.test.jsx tests/apiRoutes.test.js tests/commandCenter.test.jsx tests/useCommandCenterState.test.jsx tests/kpiCalculator.lazyTabs.test.jsx`: `Test Files 6 passed (6)`, `Tests 54 passed (54)`.
  - `pnpm exec vitest run tests/server-v4/moduleCatalog.test.js --environment node`: `Tests 6 passed (6)` —
    includes "GET /api/v4/ai/profile tra 404".
  - `pnpm lint` exit 0; `pnpm run typecheck:frontend` exit 0; `pnpm run typecheck:server-v4` exit 0.
- Rewritten pinning tests (spec allows): appShellNavigation (tab list, new A1 test), moduleCatalog
  (boundary list + 2 new A1 tests), apiRoutes (no `ai` key), useKpiPermissions (no canUseAi),
  commandCenter/useCommandCenterState/kpiCalculator.lazyTabs (fixtures without aiAssist keys),
  v4RolloutStatus (dropped `'ai'` from the implementedModuleIds fixture — the pinned inventory no
  longer exists).
- Extra verify after the first commit attempt failed in the hook: full server suite
  `pnpm exec vitest run tests/server-v4 --environment node`: `Test Files 201 passed (201)`,
  `Tests 2369 passed | 1 skipped (2370)`.
- Open: nothing.

### A0 — baseline numbers (2026-12-14)

- Done: script `.cutover/measure-admin.mjs` written; `pnpm run build:safe` PASS; numbers pasted
  under "A0 baseline" above. No product code changed (allowed files only).
- Verify: `node .cutover/measure-admin.mjs` prints `preloadJsKB=1286 preloadCssKB=194 adminChunksKB=213`.
- Open: nothing.

### D6 — chuyển mạch và xóa trang cũ (2026-12-15; bead cng-cz7e)

- Done (design 1, 2.1, 2.2; tasks D6):
  - Server: xóa 3 module `backup/`, `data-health/`, `duplicate-policy/` (SQLite-only) khỏi
    `build-v4-app.ts`, `module-catalog.ts`, `index.ts` + xóa CLI `scripts/run-backup*.mjs` cùng
    test của chúng; catalog implemented 15 → 12. Xác nhận trên stack thật (dist mới, Postgres
    test): `/api/v4/data-health/summary`, `/api/v4/backups/summary`, `/api/v4/duplicate-policy`
    đều 404; `/api/v4/admin/backups` sống (401 chưa đăng nhập).
  - Navigation (`appShellNavigation.ts`): xóa 4 shell tab cũ (`health`, `accounts`, `audit`,
    `export-audit`); alias canonicalize idempotent trong `planTabShellWrite` —
    `?tab=health` → `admin` + `view=status`, `?tab=accounts` → `view=accounts`,
    `?tab=audit` → `view=log`, `?tab=export-audit` → `view=log&area=export`; injection view
    hoạt động cả hai chiều (deep-link URL lẫn lệnh `activeTab` in-app); rail holder đúng 7 mục
    (Báo cáo KPI, Tờ khai, Gán MST và Đại lý, Tổ đội, Quy tắc KPI, Điểm cộng trừ, Quản trị),
    guest 6.
  - Access shape mới `ADMIN_VIEW_IDS = [status, log, access, accounts, backup]`:
    `status` = dataHealthView|dataHealthManage|accountManage; `log` = auditView|accountManage;
    `access`/`accounts` = accountManage; `backup` = dataHealthManage|accountManage.
  - Readers: `commandCenterCommands.js` (lệnh đi tới theo view admin, icon lấy từ tab
    definitions, bỏ NAVIGATION_ICONS), `appShellWorkflowState.js` (shape mới), `useKpiShellState`
    (relax guard cho alias ids), `ReportCenterPanel` (nút theo quyền mới), `useKpiPermissions`
    (gỡ cờ tab cũ).
  - Xóa frontend: `DataHealthDashboard.tsx` + `data-health-dashboard/` (8 file),
    `AccountManager.tsx` + `account-manager/` (6 file), `AuditLog.tsx`, `ExportAuditReport.tsx`,
    `src/lib/auditLog.js`, `src/lib/frontendPerformanceTelemetry.js` (đã vắng sẵn) + toàn bộ
    test của chúng; `e2e.admin-flows` gỡ describe tài khoản cũ.
  - `ReportViewer`/`ScheduleView`: gỡ khung sub-tab "Lịch sử xuất" (ExportAuditReport);
    ScheduleView còn một vùng nội dung duy nhất.
  - Gỡ `pushAuditLog`/`getAuditLogs`/`clearAuditLogs` khỏi 9 store + `storeRuntime.js` +
    buffer audit write-only trong `filterPresets` server (hố đen — audit thật đã ghi qua
    `audit_events`); xóa key seed `audit_logs_v1` trong demoMode.
  - `apiRoutes.js`: xóa `dataHealth`, `duplicatePolicy`, `backups`, `reporting.exportsAudit`,
    `reporting.adminAuditExport`, `meta` (unused — spec cho phép xóa khi unused; route server
    `/api/v4/meta/rollout` vẫn sống, script rehearsal tự hardcode endpoint).
  - Xóa 53 i18n key `account.*` chết (kiểm chứng các "usage" chỉ là property access);
    cập nhật `runtime-v4-admin.mjs` + runbook hypercare (lệnh backup CLI đã xóa → thao tác qua
    trang Quản trị); `chunkStrategy` gỡ entry component chết.
- Quyet dinh tu chon (rule 5):
  1. Xóa CLI `pnpm backup:run` cùng module backup SQLite-only theo đúng T14 — runbook cutover
     đã hướng PostgreSQL nên dòng CLI vốn lạc hậu; thay bằng hướng dẫn thao tác trên trang
     Quản trị → Sao lưu.
  2. `healthcheck-core.mjs` giữ nguyên (block backup-health có guard `typeof getDataHealthSnapshot
     === 'function'` nên unreachable, không ảnh hưởng build) — bead cng-p9sw xử lý riêng.
  3. `demoMode.js` chỉ gỡ key `audit_logs_v1` (bắt buộc bởi done-grep); mock endpoint cũ còn lại
     → bead cng-onyk (quyết định product ngoài scope D6).
  4. Playwright: rework cơ khí ngay (openAccountsTab→openAdminTab, rename adjustments-health,
     rewrite lazy-tab-shell cho chunk admin); migration sâu account-management + validation pass
     → bead cng-qiy9 vì mockApiState chưa hỗ trợ `/api/v4/admin/*`.
  5. Canonicalize alias ở `planTabShellWrite`/`serializeAppShellLocation` (idempotent, một nguồn
     truth) thay vì rải logic ở nhiều nơi.
  6. `buildAppShellWorkflowState` không còn consumer trong src (dead pre-existing) — chỉ cập
     nhật shape theo spec, không xóa (ngoài scope).
- Verify (command output):
  - `pnpm test:safe:all`: PASS | 8 lô | file 686 pass, 0 fail (686) | test 7589 pass, 0 fail,
    1 skip (7590) | 363.7 s | log `.tmp/test-runs/20261215-182816-all`. Lưu ý minh bạch: lần
    chạy này có `apiRoutes.js` còn entry `meta`; sau đó xóa `meta` theo spec (grep chứng minh 0
    consumer ngoài chính test pin) và verify riêng `tests/apiRoutes.test.js` 2/2 — delta không
    ảnh hưởng bất kỳ test nào khác vì không ai import `API_V4_ROUTES.meta`.
  - `pnpm run build:safe`: PASS cả 3 bước (build:server-v4, vite build, build:server-v4 lại) |
    log `.tmp/test-runs/20261215-183451-build`.
  - `node .cutover/accept-admin-api.mjs`: RESULT: PASS (35 checks) trên dist mới + Postgres thật.
  - `node .cutover/accept-public-viewer-api.mjs`: 39 PASS, 0 FAIL.
  - Done-grep 1 `pushAuditLog|getAuditLogs|clearAuditLogs|audit_logs_v1` trong src: rỗng.
  - Done-grep 2 `DataHealthDashboard|AccountManager|ExportAuditReport|AuditLog\b` trong src+tests:
    rỗng.
  - Lint: 0 errors, 2 warnings pre-existing (baseline). Typecheck frontend + server: xanh.
  - 4 regression do sweep sót đã bắt được nhờ checkpoint full-suite và sửa (v4RolloutStatus pin
    module list, auth.test shell tabs, skipLink mock thiếu fetchWithAuth, apiRoutes test pin
    routes đã xóa) — đúng lý do spec bắt chạy toàn bộ trước khi xóa xong.
- Risk / còn lại:
  - Playwright validation chưa chạy (bead cng-qiy9); visual-regression cần baseline admin mới.
  - `pnpm backup:run` không còn — ai quen lệnh cũ cần đọc runbook mới.
  - Ba bead mở: cng-qiy9 (playwright), cng-onyk (demoMode), cng-p9sw (healthcheck).
- Next: E1 đăng nhập/đổi mật khẩu forced mustChangePassword.
