# Findings: admin-area-upgrade (S1 của kpi-feature-pipeline)

Trạng thái: **đã thay bằng spec đầy đủ (2026-12-14)**. Nguồn chính thức là `requirements.md`,
`design.md`, `tasks.md`; file này giữ lại làm nhật ký khảo sát. Khác biệt so với mục P và Đ bên
dưới: bảng quyền chốt 17 khoá (thêm `reportsSchedule`, quyết định T20), `accountManage` cấp được
cho mọi vai trò, migration 028 dọn giá trị cũ để ngày triển khai không ai đổi quyền; Lan chọn làm
Đ1 đến Đ8, hoãn Đ9. Mục T2 bên dưới ghi sai một điểm: tài khoản runtime KHÔNG có quyền TRUNCATE
trên 11 bảng và không `setval` được 5 sequence (đo lại cùng ngày), nên khôi phục dùng DELETE và
`nextval` (design 8.4). Mục Truy cập chỉ dành cho người có quyền quản lý tài khoản (L10). File này là bản nháp
khảo sát; khi viết spec, nội dung chuyển vào `requirements.md` mục 1 (F…) và mục 2 (L/T/D).
Phạm vi gốc: task 3.7 và 3.8 của `.kiro/specs/ui-refresh-2026/tasks.md`, Lan yêu cầu nâng cấp cả
giao diện lẫn tính năng, gom trang, tăng tốc tải trang, và làm luôn các khu vực chưa refresh.

Cách đo: stack test (API 5001, UI 4180, Postgres 25433), tài khoản admin, chỉ đọc.
Script: `.cutover/measure-admin-before.mjs` (đếm request + chụp ảnh), `.cutover/check-admin-mockup.mjs`
(tự kiểm mockup, 33 check). Ảnh hiện trạng: `.tmp/test-runs/admin-before/`.

## F. Hiện trạng (có bằng chứng)

| # | Phát hiện | Bằng chứng |
|---|---|---|
| F1 | Trang "Sức khoẻ dữ liệu" chết trên v4: `GET /api/v4/data-health/summary` và `/api/v4/duplicate-policy` trả 503 "runtime chưa sẵn sàng"; mọi thẻ hiện "—", banner "Lỗi tải dữ liệu HTTP 503". | `apps/api/src/startApiServer.js` không truyền `dataHealth`/`duplicatePolicy` cho `buildV4App` (`server-v4/src/app/build-v4-app.ts:88-105`); probe 2026-12-14 |
| F2 | Trang đó còn hiện thuật ngữ tiếng Anh cho lập trình viên ("Tiến độ rollout server-v4", "Compat guard mode", "Production cutover ready") và bảng "Hiệu năng frontend". | `src/components/data-health-dashboard/DataHealthRolloutStatusPanel.jsx`, `DataHealthFrontendPerformancePanel.jsx` |
| F3 | "Nhật ký" trống: `audit_logs_v1` = 0 dòng. Nhật ký do trình duyệt tự ghi (`pushAuditLog`, 26 nơi gọi trong `src/lib/*`), phần lớn nằm ở store cũ không còn chạy. Trong khi máy chủ đã có vết thật: `declaration_events` 1.677, `mst_assignment_events` 693, `kpi_rule_set_history` 105, `team_events` 49, `import_jobs` 25, `kpi_adjustments.history_jsonb`, export audit 30. | probe DB 2026-12-14; `src/lib/storeRuntime.js:1459` |
| F4 | Đăng nhập, tạo/sửa/xoá tài khoản, đổi quyền, đặt lại mật khẩu không được ghi vết ở đâu cả. | `server-v4/src/modules/auth/authService.ts` không có lệnh ghi sự kiện |
| F5 | Sao lưu trong app không chạy được trên Postgres: chỉ biết chép file `storage-*.sqlite`; lịch `active:false`, thư mục trỏ về `server\data\backups` của v3, chưa có bản nào; `GET /backups/schedule` 404. Dữ liệu thật trên Postgres hiện không có sao lưu từ app. | `server-v4/src/modules/backup/backupDomain.js:80,193`; probe `/api/v4/backups/summary` |
| F6 | "Lịch sử xuất" hiện ở 3 nơi: tab riêng trên rail, nhúng trong trang Nhật ký, nút trong Báo cáo KPI. | `src/components/KPICalculator.tsx:402-437`; ảnh `audit-1440.png` |
| F7 | Trang "Tài khoản": form tạo tài khoản + 17 ô quyền chiếm trọn màn hình đầu, danh sách nằm dưới 1.250px; đặt lại mật khẩu dùng `window.prompt` (mật khẩu hiện rõ); không thấy lần đăng nhập gần nhất, không khoá tạm, tài khoản đã xoá (4 dòng `status='deleted'`) không xem/khôi phục được; nhãn quyền còn tiếng Anh ("Import Data – chỉnh sửa & lưu") và mô tả đã lệch sau quyết định 2026-12-13. | `src/components/AccountManager.tsx:807`; `src/components/account-manager/accountManagerPermissions.js`; ảnh `accounts-1440.png` |
| F8 | "Trợ lý AI" chết: 4 request 503 "chưa được cấu hình" mỗi lần mở, toast lỗi đỏ; mục vẫn nằm trên rail. 3.500 dòng mã, chunk 80 KB. | probe; `server-v4/src/modules/ai/aiRoutes.ts`; ảnh `ai-1440.png` |
| F9 | Mở thẳng `?tab=accounts` (hay health/audit/export-audit/ai) lúc tải trang bị rơi về Báo cáo KPI: phiên chưa nạp xong nên tab có điều kiện quyền chưa "nhìn thấy". | `src/lib/appShellNavigation.ts` `resolveVisibleAppTab`; đo 2026-12-14 |
| F10 | Chuông: 5 request khi mở app (`alerts/notifications`, `…/stream`, `kpi-adjustments/inbox`, `kpi-rules/unknown-type-codes`, `declarations/sync/inbox`); luồng `alerts/notifications` của máy chủ là bộ nhớ rỗng không ai ghi; mỗi lần đổi tab lại mở lại `…/stream`. | `server-v4/src/modules/alerts/alertsRuntime.ts`; đo request |
| F11 | Ô tìm kiếm Ctrl K chỉ nhảy trang và vài lệnh cũ ("dashboard insight", "Mở hướng dẫn xuất dashboard PNG"); không tìm được tờ khai, doanh nghiệp, nhân viên. | `src/components/command-center/commandCenterCommands.js` |
| F12 | Đăng nhập: không có `<form>` nên Enter không gửi; nhãn không gắn với ô; không `autocomplete`; không nút hiện mật khẩu; placeholder "admin"; máy chủ không giới hạn số lần sai. Đăng nhập máy mới thì máy cũ bị đăng xuất (`deleteSessionsForUser` khi login). | `src/components/Login.tsx`; `server-v4/src/modules/auth/authService.ts:87` |
| F13 | Tải lần đầu: `vendor-misc` 627 KB được preload ở mọi lần mở app và chứa cả thư viện Excel (SheetJS) dù code gọi `import("xlsx")` lười — `manualChunks` gom mọi gói "misc" vào một chunk. JS preload lần đầu ≈ 1.315 KB + CSS 199 KB (build 2026-12-10). | `dist/index.html`, `dist/assets/vendor-misc-*.js`, `src/build/chunkStrategy.js`, `src/lib/loadXlsx.js` |
| F14 | Chunk khu quản trị hiện tại: DataHealthDashboard 64 KB + AccountManager 32 + AuditLog 23 + ExportAuditReport 19 + AiAssistant 80 = 218 KB. Nhật ký mở tốn 9 request, Sức khoẻ 7 request (2 lỗi). | `dist/assets`; đo request |
| F15 | Nợ giao diện còn lại (class màu thô của Tailwind): data-health 580, ai-assistant 154, command-center 75, NotificationCenter 45, account-manager 31, PageSkeleton 22, errorBoundaries 22, ThemeToggle 5, lẻ tẻ ở mst-assignment/reporting/App/appShell 9. `window.prompt` còn ở AccountManager và DataHealthDashboard. | `.tmp/ui-debt` scan 2026-12-14 (script trong lịch sử phiên) |

## Đề xuất gom trang (mockup phương án A, đề xuất)

Rail nhóm 3 từ 5 mục (Sức khoẻ dữ liệu, Tài khoản, Nhật ký, Lịch sử xuất, Trợ lý AI) còn **1 mục
"Quản trị"** với 4 mục con chọn bằng tham số URL `view` (cùng kiểu Báo cáo KPI):

1. `status` Tình trạng hệ thống — thay "Sức khoẻ dữ liệu": một câu kết luận, dải số, "Việc cần xử lý"
   (mỗi dòng có nút mở đúng trang đúng bộ lọc), Nguồn dữ liệu (ECUS + lần nhập gần đây), Kho dữ
   liệu, Hoạt động gần đây. Quyền: `dataHealthView` | `dataHealthManage` | `accountManage`.
2. `log` Nhật ký — một bảng duy nhất do máy chủ ghi, gộp mọi nguồn sự kiện kể cả xuất báo cáo và
   đăng nhập; lọc theo khu vực, người, thời gian; bấm dòng xem trước/sau và mở đối tượng. Quyền:
   `auditView` | `accountManage`.
3. `accounts` Tài khoản — bảng trước, tạo trong hộp thoại; panel chi tiết (quyền so với mẫu vai
   trò, hoạt động); chế độ "Theo quyền"; khoá, xoá mềm, khôi phục; mật khẩu tạm. Quyền:
   `accountManage`.
4. `backup` Sao lưu — sao lưu Postgres thật, lịch, tải về, (khôi phục tuỳ L3). Quyền:
   `dataHealthManage` | `accountManage`.

Phương án B trong mockup: hai mục rail "Hệ thống" (status, log, backup) và "Tài khoản".

Phần vỏ (task 3.8): chuông thành "Việc cần bạn xử lý" lấy từ 1 endpoint dùng chung với Tình trạng
hệ thống; Ctrl K tìm dữ liệu thật; màn đăng nhập là form chuẩn; đổi mật khẩu; ThemeToggle,
PageSkeleton, error boundary, toast, trạng thái rỗng/lỗi dùng token.

## Mục tiêu hiệu năng (đo trước/sau bằng script, ghi vào spec)

- JS preload lần đầu giảm ít nhất 30% (tách SheetJS khỏi `vendor-misc`, F13).
- Mỗi mục của Quản trị hiện nội dung bằng 1 request, không request nào 4xx/5xx.
- Chuông: 5 request còn 1, bỏ kết nối stream chết.
- Tổng chunk khu quản trị từ 218 KB xuống không quá 110 KB.
- Nhật ký phân trang ở máy chủ (50 dòng/lần), dòng đầu tiên trong 220px.

## L. Quyết định của Lan (2026-12-14, đã chốt, không hỏi lại)

| # | Quyết định |
|---|---|
| L1 | Gom thành **một trang "Quản trị"** trên rail, các mục con chọn bằng `view`. |
| L2 | Trợ lý AI: Lan giao cho người viết spec quyết (xem T1). Về sau Lan muốn một bot trợ lý dạng popup: biểu tượng nhỏ trên màn hình, bấm ra khung chat, trả lời dựa trên dữ liệu hệ thống. |
| L3 | Sao lưu: **tự động + tải về + khôi phục ngay trong app**, phải có cơ chế chống nhầm và hoàn tác (rollback). |
| L4 | Đăng nhập sai **10 lần** liên tiếp thì tạm khoá **5 phút**. Mật khẩu do quản trị cấp phải đổi ở lần đăng nhập đầu. |
| L5 | Một tài khoản được đăng nhập **nhiều máy cùng lúc**. |
| L6 | Nhật ký **giữ mãi**. |
| L7 | Rà lại bảng quyền: bổ sung quyền còn thiếu, bỏ quyền thừa (đề xuất ở mục P, chờ Lan xác nhận). |
| L8 | Bổ sung **giám sát lịch sử truy cập** (IP hoặc tên máy trong mạng LAN); vị trí và thiết kế do người viết spec chọn (xem T3). |

## T. Quyết định kỹ thuật của người viết spec (báo Lan, không hỏi)

| # | Quyết định | Lý do |
|---|---|---|
| T1 | **Gỡ hẳn Trợ lý AI hiện tại** (frontend `AiAssistant.tsx` + `ai-assistant/*` ≈ 3.250 dòng, 12 file test, chunk 80 KB; module máy chủ `ai` chỉ là stub trả 503; 2 quyền `aiAssistUse`, `aiAssistManage`). | Không tận dụng được cho bot popup: bản cũ là trang đầy màn hình, cấu hình nhà cung cấp và lịch sử chat nằm ở trình duyệt, máy chủ chưa có gì. Bot mới cần phần lõi ở máy chủ (khoá API, quyền đọc dữ liệu theo người hỏi). Mã cũ vẫn nằm trong lịch sử git. Ý tưởng bot ghi ở bead `cng-1clf`. |
| T2 | Sao lưu do **chính app** làm bằng driver `pg` (không cần `pg_dump`): mỗi bảng `SELECT jsonb_agg(to_jsonb(t))::text`, ghi một file `.kpibak` (gzip, có header: thời điểm, phiên bản cấu trúc, số dòng từng bảng, sha256). Khôi phục: một transaction duy nhất, `TRUNCATE` các bảng nghiệp vụ, nạp bằng `jsonb_populate_recordset(null::<bảng>, $1::jsonb)`, `setval` các sequence. | Đo 2026-12-14: đọc toàn bộ 33 bảng, 34.847 dòng, 11,5 MB JSON trong 300 ms; DB 21 MB; tài khoản runtime có quyền TRUNCATE. Không phụ thuộc Postgres cài ở đâu. Kiểu cột (text, timestamptz, jsonb, uuid, mảng, daterange, numeric) do Postgres tự chuyển cả hai chiều, không qua số của JavaScript. |
| T3 | Giám sát truy cập là mục con thứ 5 **"Truy cập"** của Quản trị (Đang đăng nhập, Máy đã truy cập, Lịch sử đăng nhập), đồng thời hiện trong panel tài khoản và trong Nhật ký (khu vực "Tài khoản"). Ghi: IP, tên máy (tra ngược DNS nội bộ, được thì dùng, không thì chỉ IP), trình duyệt/hệ điều hành; quản trị đặt tên cho máy. | Ba câu hỏi khác nhau (ai đang vào, máy nào hay vào, ai đăng nhập khi nào) cần ba bảng; nhét vào Nhật ký thì không trả lời được "đang đăng nhập" và "máy lạ". |
| T4 | Ba lớp an toàn khi khôi phục: (1) tự tạo bản "Trước khi khôi phục" rồi mới làm, tạo không được thì dừng; (2) cả lần khôi phục nằm trong một transaction, lỗi giữa chừng thì dữ liệu nguyên như cũ; (3) nút "Hoàn tác khôi phục" nạp lại bản ở (1). Chống nhầm: bảng so sánh số dòng hiện tại và sau khôi phục, gõ `KHOI PHUC`, nhập lại mật khẩu của chính mình, chỉ nhận file có header và sha256 đúng. Trong lúc khôi phục máy chủ từ chối mọi lệnh ghi. | L3 |
| T5 | Khôi phục **không đè** các bảng: `_migrations`, `auth_sessions`, bảng sự kiện đăng nhập/truy cập/hệ thống mới. | Người đang khôi phục không bị đăng xuất; dấu vết "ai khôi phục lúc nào" không bị chính lần khôi phục xoá. |
| T6 | Chỉ khôi phục trong app được bản sao lưu **cùng phiên bản cấu trúc dữ liệu** với hệ thống đang chạy. Bản cũ hơn bị từ chối kèm câu giải thích. Sau mỗi lần nâng cấp cấu trúc, hệ thống tự sao lưu một bản mới. | Nạp dữ liệu cũ vào bảng đã đổi cột dễ hỏng âm thầm; an toàn hơn là từ chối. |
| T7 | Phiên đăng nhập: bỏ `deleteSessionsForUser` khi login (L5); phiên hết hạn sau 12 giờ không dùng; khoá, xoá, đặt lại mật khẩu thì đăng xuất mọi máy của tài khoản đó; quản trị đăng xuất được từng máy. | L5 + cần cách thu hồi khi cho nhiều máy |
| T8 | Nhật ký là **truy vấn gộp** (UNION ALL, phân trang theo thời gian) trên các bảng sự kiện sẵn có + một bảng mới cho sự kiện hệ thống (đăng nhập, tài khoản, sao lưu, khôi phục, đồng bộ). Không ghi hai lần, không chuyển dữ liệu cũ. Gỡ `pushAuditLog` phía trình duyệt. | Dữ liệu thật đã có sẵn và đúng; ghi lặp dễ lệch |
| T9 | `accountManage` tiếp tục bao trùm mọi quyền sửa khác (hiện 18 nơi kiểm `… || accountManage`), và nhãn nói thẳng điều đó. | Người có quyền này tự cấp được mọi quyền, tách ra chỉ là hình thức |

## P. Đề xuất bảng quyền (chờ Lan xác nhận)

Hiện 17 quyền. Sau thay đổi: **16 quyền**.

| Thay đổi | Quyền | Chi tiết |
|---|---|---|
| Bỏ | `aiAssistUse`, `aiAssistManage` | Máy chủ không kiểm ở đâu; đi cùng T1 |
| Bỏ | `notificationView` | Quyền "ma": máy chủ có kiểm (`alertsRoutes.ts:185`) nhưng không nằm trong danh sách quyền nên không ai cấp hay gỡ được |
| Đổi nghĩa | `dataHealthView` → "Xem tình trạng hệ thống" | Hiện chỉ mở một trang đã chết |
| Đổi nghĩa | `dataHealthManage` → "Sao lưu và khôi phục dữ liệu" | Hiện không dùng vào việc gì |
| Thêm | `dataOverride` "Thao tác dữ liệu nâng cao" | Gom các việc nguy hiểm đang bị buộc vào `accountManage` hoặc vai trò admin nên không cấp riêng được: xoá vĩnh viễn tờ khai và xoá nhóm trùng có tờ đã rà soát (`declarationsLifecycleService.ts:55,116`), sửa hàng loạt tờ đã rà soát (`declarationsService.ts:120`), sửa ngày vào tổ và ngày nghỉ (`teamsService.ts:96,111`, đang đòi vai trò admin), đối chiếu lại toàn bộ giấy phép (`licenseReconcileRoutes.ts:85`), tải lại người khai ECUS (`ecusOperatorsRoutes.ts:130`) |
| Đổi nhãn | `alertsManage` → "Rà soát tờ khai và xử lý cảnh báo" | Quyền này chính là quyền đánh dấu đã rà soát |
| Đổi nhãn | `reportsExport` → "Xuất báo cáo và đặt lịch gửi" | Quyền này cũng mở lịch gửi (`ReportingController.ts:224`) |
| Đổi nhãn | `auditView` → "Xem nhật ký và truy cập" | Mở mục Nhật ký và mục Truy cập |
| Đổi nhãn | `accountManage` → "Quản lý tài khoản và phân quyền" | Kèm câu: người có quyền này tự cấp được mọi quyền khác |
| Đổi nhãn | `importEdit`, `importUpload`, `syncManage`, `mstEdit`, `teamsEdit`, `rulesEdit` | Bỏ tiếng Anh ("Import Data"), mô tả theo luật mới 2026-12-14 |
| Sửa luật | Quản lý tài khoản | Hiện đòi vai trò admin **và** quyền `accountManage` (`authService.ts:363`); đổi thành chỉ cần quyền, cho khớp nguyên tắc "quyền là cơ chế duy nhất" Lan chốt ở QĐ-02 |

Mẫu quyền theo vai trò sau thay đổi: Quản trị viên 16/16; Quản lý 13/16 (không có `accountManage`,
`dataOverride`, `dataHealthManage`); Trưởng nhóm và Nhân viên giữ như hiện tại trừ 2 quyền AI.

## Đ. Tính năng quản trị đề xuất thêm (chờ Lan chọn)

| # | Tính năng | Mặc định của người viết spec |
|---|---|---|
| Đ1 | "Nhân viên chưa có tài khoản": lấy từ Tổ đội, một bấm tạo tài khoản đã gắn sẵn nhân viên | Làm |
| Đ2 | Cảnh báo tài khoản: gắn với nhân viên đã nghỉ, hoặc 90 ngày không đăng nhập; hiện ở Việc cần xử lý kèm nút Khoá | Làm |
| Đ3 | Cảnh báo máy lạ: máy lần đầu đăng nhập vào một tài khoản thì hiện ở chuông của quản trị | Làm |
| Đ4 | Tốc độ phản hồi của máy chủ (trung bình, chậm nhất trong 1 giờ) trong Tình trạng hệ thống | Làm |
| Đ5 | Hiện trạng thái "Xem không cần đăng nhập" (đang bật hay tắt) trong Tình trạng hệ thống, chỉ xem | Làm |
| Đ6 | Kiểm tra dữ liệu tự động mỗi đêm (tờ khai gán cho người không còn trong tổ, MST gán cho người đã nghỉ, phiếu điểm của người không tồn tại), kết quả vào Việc cần xử lý | Làm |
| Đ7 | "Xem với quyền của tài khoản này": quản trị xem thử app đúng như tài khoản đó thấy, không sửa được gì | Chưa làm, để sau |
| Đ8 | Chặn hẳn một máy (IP) không cho truy cập | Chưa làm, để sau |
| Đ9 | Gửi email/Zalo khi có sự cố | Chưa làm (đi cùng module gửi báo cáo Lan đã hoãn) |

## Chờ Lan xác nhận (vòng 2)

1. Bảng quyền ở mục P (đặc biệt quyền mới "Thao tác dữ liệu nâng cao" và việc bỏ điều kiện vai trò
   admin khi quản lý tài khoản).
2. Danh sách Đ1–Đ9: giữ mặc định hay đổi.
3. Mockup bản 2: mục Truy cập, hộp thoại khôi phục, câu chữ.
