# Thiết kế — Khu vực "Nhập liệu tờ khai" (Import Area Redesign)

## Overview

### Mục tiêu

Thay khu vực "Import Dữ liệu" hiện tại bằng một trang **"Nhập liệu tờ khai"** gồm 4 tab có deep-link, một wizard 4 bước dùng chung cho nguồn Excel và nguồn ECUS, lịch sử nhập dựa trên job store của server, và các form cấu hình nguồn chỉnh sửa được. Mọi thao tác ghi tờ khai từ khu vực này đi qua API v4 (`/api/v4/declarations/...`), không còn ghi `decl_rows_v1`/`import_logs_v1` qua shared-sync storage.

Người đọc tài liệu là model lập trình mức thấp. Mỗi quyết định ghi "**Đã chốt**" là bắt buộc làm đúng như mô tả. Mục "Quyết định còn mở" ở cuối liệt kê phần chưa chốt, kèm phương án khuyến nghị để dùng mặc định nếu không có chỉ đạo khác.

### Phạm vi

- Frontend: trang mới trong thư mục `src/components/importWorkspace/`, điểm mount `src/components/DataImporter.tsx`, token màu bổ sung trong `src/App.css`, chuyển các đường ghi hỏng trong `src/lib/*` và `src/components/dataImporter/*`.
- Server v4: endpoint mới (`file-preview`, `jobs`, `delete`, `restore`, `duplicates/resolve`, `duplicates/marks`), mở rộng payload preview, ghi job cho import file, parser JSON giới hạn riêng cho import file, sửa transaction PostgreSQL của declarations store, cập nhật catalog module.
- Test: frontend trong `tests/` (vitest + Testing Library, jsdom), server trong `tests/server-v4/` (vitest node + supertest).

### Ngoài phạm vi

- Sửa logic gộp hậu tố / khóa rà soát trong `buildImportPlan` (giữ nguyên hành vi, chỉ bổ sung bộ đếm).
- Lưu các field `ma_hq`, `phan_luong`, `van_don` ở v4 (đã ghi nhận ở bảng review, xử lý bằng bead riêng).
- Đổi `--ds-*` hiện có, đổi font toàn app, sửa các trang khác dùng `PageLayout` + `PageHeader` chồng nhau.
- Đường ghi `audit_logs_v1`, `hq_history_v1` ngoài phạm vi Req 7.5 (ghi nhận ở rủi ro, tạo bead).
- Hủy job ECUS phía server (không có endpoint hủy; UI chỉ hỗ trợ "Chạy nền").

### Hiện trạng điểm mount (đã xác minh)

| Lớp | Bằng chứng | Ghi chú |
|---|---|---|
| Tab app shell `import` | `src/lib/appShellNavigation.ts:92-100` | Nhãn điều hướng "Import Data" |
| Query param của app shell | `src/lib/appShellNavigation.ts:4-5` (`section`, `tab`) | `?tab=` đã bị app shell dùng cho tab cấp trang |
| Mount module | `src/components/KPICalculator.tsx:28`, `:248-260` | Truyền `canEdit`, `canImportUpload`, `currentUser`, `canManageSync`, `canManageAlerts` |
| Wrapper | `src/components/DataImporter.tsx:12-20` | `<PageLayout title="Import Dữ liệu">` bọc `DataImporterShell` |
| Shell | `src/components/dataImporter/DataImporterShell.jsx:87-264` | 4 tab trong `useState` |
| Focus target app shell | `src/components/appShell/appShellWorkflowState.js:1`, `:69-99`; `src/components/appShell/useKpiShellState.js:106-154` | Cuộn/focus tới id `data-importer-stage-1/2/3` |

### Quy ước tài liệu

- Số requirement theo dàn ý chung (R1–R9, ví dụ 4.4).
- Bằng chứng dạng `path:line` hoặc `path:start-end`, số dòng tại thời điểm viết.
- Chuỗi hiển thị lấy từ bảng copy deck (mục "Bảng chuỗi văn bản"), không tự đặt chuỗi mới.

## Bảng review hiện trạng

| # | Vấn đề | Bằng chứng | Ảnh hưởng | Cách xử lý | Req |
|---|---|---|---|---|---|
| RV-01 | Hai tiêu đề trang chồng nhau: `PageLayout` h1 "Import Dữ liệu" và `PageHeader` "Import dữ liệu" | `src/components/DataImporter.tsx:16`; `src/components/layout/PageLayout.tsx:60-62`; `src/components/dataImporter/DataImporterShell.jsx:153-162` | Lặp tiêu đề, tốn chiều cao, hai cách viết hoa | Chỉ giữ header của `PageLayout`, tiêu đề "Nhập liệu tờ khai"; không render `PageHeader` bên trong (xem QĐ-01) | 3.1 |
| RV-02 | `DataImporterWorkflowGuide` có h1 thứ ba "Quản lý Nhập liệu", "GIAI ĐOẠN x/3", glassmorphism, nút trùng file actions | `src/components/dataImporter/DataImporterWorkflowGuide.jsx:67-72`, `:80`, `:99-110` | Component không được import ở đâu trong `src/` (grep `DataImporterWorkflowGuide` chỉ khớp chính file) → code chết | Xóa ở task dọn dẹp | 9.3 |
| RV-03 | Tab giữ trong `useState`, không deep-link, không theo URL | `DataImporterShell.jsx:109`, `:137-142`, `:178-188` | Không chia sẻ/khôi phục được tab, Back của trình duyệt không hoạt động | Tab con theo query `importTab` (không dùng `tab` vì app shell đã dùng) | 3.2, 3.3 |
| RV-04 | Tab "Xem trước" lặp lại `DataImporterImportPreviewSummary` đã render trong tab bảng | `DataImporterShell.jsx:210`, `:239-243` | Hai nơi cùng nội dung, người dùng không biết dùng nơi nào | Bỏ tab; số liệu kiểm tra chỉ ở Bước 2 của wizard | 9.3 |
| RV-05 | Tab "Lịch sử" là placeholder | `DataImporterShell.jsx:256-260` | Không có lịch sử nhập | Tab "Lịch sử nhập" dùng `GET /imports/jobs` | 5.1, 5.3, 9.3 |
| RV-06 | Tab đồng bộ gate bằng `isAdminRole` | `DataImporterShell.jsx:245`; `src/components/dataImporter/useDataImporterImportPreview.js:152-153` | Lệch quyền server (server yêu cầu `syncManage` + vai trò admin/manager) | Một hàm `resolveImportWorkspaceAccess` mô phỏng đúng rule server | 3.4 |
| RV-07 | `WorkflowStageSection` dùng `Info` chưa import | `DataImporterShell.jsx:10` (chỉ import `FileUp, History, RefreshCw, Table`), `:48-60` | Crash `ReferenceError` nếu được render; hiện là code chết | Xóa cùng `DataImporterShell.jsx` | 9.3 |
| RV-08 | `DataImporterFileActions` render tới 3 chỗ | `DataImporterShell.jsx:198-201`, `:206-208`, `:221` | Nút "Chọn file" trùng | Khu chọn file chỉ có ở Bước 1 | 3.5 |
| RV-09 | 3 panel legacy bị comment → mất cấu hình mã C/O, giám sát, lịch | `DataImporterShell.jsx:249-253` | Không chỉnh được whitelist/blacklist C/O, đối soát, cảnh báo, lịch | Tab "Cấu hình nguồn" khôi phục đủ trường | 6.3, 6.4 |
| RV-10 | `accept=".xls,.xlsx"` lệch `ACCEPTED_IMPORT_EXTENSIONS = [".xlsx",".xlsm"]` | `src/components/dataImporter/DataImporterFileActions.jsx:26`; `src/components/dataImporter/dataImporterConfig.js:212` | Chọn được `.xls` rồi bị từ chối | `accept=".xlsx,.xlsm"` lấy từ hằng số | 4.2 |
| RV-11 | Nút import `bg-black` hard-code; không kéo-thả; không file mẫu | `DataImporterFileActions.jsx:41-50` | Lệch design system | Dùng shadcn `Button` + dropzone + "Tải file mẫu" | 4.2, 8.1 |
| RV-12 | Nút "Hiển thị dữ liệu đã lưu" luôn hiện | `DataImporterFileActions.jsx:62-65` | Thừa: tab Danh sách luôn hiển thị dữ liệu đã lưu | Xóa | 9.4 |
| RV-13 | Tùy chọn import nằm trong khối điều khiển danh sách | `src/components/dataImporter/DataImporterListControlsPanel.jsx:61-90` | Sai ngữ cảnh | "Tự gán nhân viên" chuyển sang Bước 3; 2 tùy chọn còn lại xóa | 3.5, 4.5 |
| RV-14 | "Upsert theo 11 số đầu" chỉ cắt `so_tk` ở frontend (mặc định bật) | `DataImporterListControlsPanel.jsx:71-77`; `useDataImporterImportPreview.js:116-149`; `src/components/dataImporter/useDataImporterContainerProps.js:121` | Thừa: server luôn khóa theo 11 số + hậu tố | Xóa checkbox, state và nhánh cắt | 9.1 |
| RV-15 | "Ghi đè toàn bộ" không được v4 hỗ trợ, chỉ cảnh báo rồi merge | `DataImporterListControlsPanel.jsx:79-89`; `src/components/dataImporter/useDataImporterImportFlow.js:336-341` | Gây hiểu nhầm | Xóa | 9.2 |
| RV-16 | Số liệu "Xem trước" tính ở frontend, không phải dry-run server | `src/components/dataImporter/DataImporterImportPreviewSummary.jsx:43-49` | Số liệu có thể khác kết quả ghi thật | `POST /imports/file-preview` dùng `buildImportPlan` | 4.4 |
| RV-17 | Preview ECUS không có số tổng theo trạng thái, không trả `previewHash` | `server-v4/src/modules/declarations/declarationsImportService.ts:48-61`, `:137-143`; `server-v4/src/modules/declarations/DeclarationsController.ts:296-302` (bỏ `previewHash`) | Không chặn được commit khi dữ liệu ECUS đổi; không hiển thị được tổng | Thêm `summary`, `issues`, `previewHash`, `rowsTruncated`, `action` | 4.4 |
| RV-18 | `limit` của preview ECUS giới hạn luôn số hàng lấy từ ECUS; commit lấy lại không giới hạn | `declarationsImportService.ts:125-131`, `:151-160`, `:220-225` | Nếu preview dùng `limit`, `previewHash` luôn lệch → 409 | Thêm `rowsLimit` (chỉ cắt mảng trả về), giữ nguyên nghĩa `limit` | 4.4 |
| RV-19 | Schema route preview/commit ECUS không có `requestTimeout`; `validateBody` thay `req.body` bằng dữ liệu đã parse | `server-v4/src/modules/declarations/declarationsRoutes.ts:46-67`; `server-v4/src/middleware/validateBody.ts:22`; `DeclarationsController.ts:126-130` | `requestTimeout` từ UI bị loại trước khi tới controller | Thêm `requestTimeout` vào `ecusImportPreviewSchema` | 4.3 |
| RV-20 | Khoảng ngày ECUS mặc định rỗng → server lấy 24 giờ gần nhất | `src/hooks/useEcusSyncTab.ts:131`; `declarationsImportService.ts:571-590` | Người dùng tưởng đồng bộ "tất cả" | Mặc định 7 ngày (hôm nay − 6 → hôm nay) | 4.3 |
| RV-21 | `ConfigPanel` chỉ đọc (`onConfigChange: _onConfigChange`) | `src/components/ecus-sync/ConfigPanel.tsx:111` | Không sửa được kết nối/MST/lịch | Form chỉnh sửa ở tab Cấu hình nguồn | 6.1, 6.2 |
| RV-22 | Thông báo thành công dùng số hàng xem trước, không dùng kết quả server | `src/components/ecus-sync/EcusSyncTab.tsx:189`, `:307-311` | Sai số liệu | Bước 4 hiển thị `result.imported/updated/skipped/reviewLocked` | 4.7 |
| RV-23 | Hộp thoại commit ghi "Thao tác này không thể hoàn tác" | `EcusSyncTab.tsx:111-114` | Sai: commit là hợp nhất | Câu chữ mới trong copy deck | 4.5, 8.6 |
| RV-24 | `startedAt = Date.now() - elapsedMs` tính lại mỗi render | `EcusSyncTab.tsx:181`; `src/components/ecus-sync/ProgressIndicator.tsx:43-51` | Interval bị tạo lại mỗi render | `startedAt` lưu một lần trong state wizard | 4.6 |
| RV-25 | Không refresh danh sách sau commit ECUS | `EcusSyncTab.tsx:184-192` (chỉ đổi `commitState`) | Danh sách cũ | Sau commit gọi `refreshDeclRowsFromServer()` và tăng `listRefreshToken` | 4.7 |
| RV-26 | Polling job cố định 2 giây, không backoff | `src/hooks/useEcusPolling.ts:53-55`, `:183-185` | Tải không cần thiết khi job dài | `useImportJobPoller` có backoff | 4.6 |
| RV-27 | `express.json()` giới hạn mặc định 100KB → frontend chia lô 80KB | `server-v4/src/app/build-v4-app.ts:154`; `src/components/dataImporter/dataImporterFileCommit.js:7-9`, `:55-70`, `:128-142` | Import file lớn chia nhiều request, không nguyên tử | Parser riêng 8MB cho `file-preview`/`file-commit` (QĐ mục Hợp đồng API) | 2.3 |
| RV-28 | Transaction PostgreSQL chạy `BEGIN/COMMIT` bằng `pool.query` | `server-v4/src/modules/declarations/postgresDeclarationsStore.ts:39`, `:173`, `:239-283`; `server-v4/src/persistence/runtimePersistence.ts:103-106` (`new Pool`) | Mỗi `pool.query` có thể lấy client khác → câu lệnh không nằm trong cùng transaction, có thể để client "idle in transaction" | Dùng `pool.connect()` + client riêng (mẫu `server-v4/src/migration/migrationEngine.ts:287-291`) | 2.1 |
| RV-29 | `file-commit` không ghi job | `server-v4/src/modules/declarations/declarationsFileImportService.ts:50-81` | Không có lịch sử import file | Ghi job `source:'file'` | 5.2 |
| RV-30 | `listJobs` có ở store/service nhưng chưa có route | `server-v4/src/modules/declarations/declarationsImportJobStore.ts:11`; `server-v4/src/modules/declarations/declarationsImportJobService.ts:98-111`; `declarationsRoutes.ts:158-186` | Không đọc được lịch sử | `GET /imports/jobs` | 5.1 |
| RV-31 | `activityLogStore` không được truyền ở build app | `server-v4/src/app/build-v4-app.ts:302-311`; `DeclarationsController.ts:429-432` | `ecus-activity-log` trả rỗng | Lịch sử dựa vào job store, không dùng activity log | 5.1 |
| RV-32 | Catalog module chưa liệt kê `file-commit` | `server-v4/src/modules/declarations/declarations.module.ts:17-23` | `__meta` thiếu route | Thêm toàn bộ route mới | 2.1 |
| RV-33 | Không có JSON error handler cho lỗi body parser | grep `entity.too.large`/error middleware trong `server-v4/src` không có kết quả | 413/400 parse trả HTML mặc định của Express | Thêm `bodyParseErrorHandler` | 4.8 |
| RV-34 | `validateBody` trả message tiếng Anh, không có `ok:false` | `server-v4/src/middleware/validateBody.ts:13-21` | UI hiện "Request body validation failed" | Frontend ánh xạ `VALIDATION_FAILED` sang tiếng Việt (không sửa middleware dùng chung) | 4.8, 8.6 |
| RV-35 | Đường ghi `decl_rows_v1` còn hỏng (404 `Unknown storage key`) | `server-v4/src/app/shared-sync/sharedSyncStorage.ts:129-150`; chi tiết ở mục "Kế hoạch chuyển đường ghi" | Xóa/khôi phục/sửa/rà soát/xử lý trùng/Đại lý HQ thất bại | Chuyển sang API v4 | 7.1–7.6 |
| RV-36 | Rà soát ghi local trước rồi mới gọi alerts API | `src/components/dataImporter/useDataImporterReviewActions.js:50-63`, `:116`; `src/lib/declMutationStore.js:539`, `:583` | `writeDeclRows` ném lỗi 404 → alerts API không được gọi | Chỉ gọi `POST /imports/alerts/review|unreview` | 7.3 |
| RV-37 | `PATCH /shared-sync/declarations` ném `Error` thường khi thiếu quyền | `server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts:29-31`; `server-v4/src/app/shared-sync/sharedSyncRoutes.ts:230` | Trả 500 thay vì 403 | Ném `AuthHttpError(403, 'forbidden', …)` | 7.1 |
| RV-38 | Import upsert đặt `deleted_at = NULL` → hồi sinh tờ khai đã xóa mềm | `postgresDeclarationsStore.ts:117-135` | Tờ khai đã xóa xuất hiện lại sau đồng bộ, preview báo "Thêm mới" | Giữ hành vi, ghi nhận QĐ-03 | 4.4 |
| RV-39 | Admin không ghi đè được hàng đã rà soát khi import file | `declarationsImportService.ts:295-298` (khóa rà soát trong `buildImportPlan`) | Khác hành vi cũ (`allowReviewedOverride`) | Giữ khóa rà soát; số "Bị khóa" hiển thị rõ ở Bước 2 | 4.4 |
| RV-40 | `ma_hq`, `phan_luong`, `van_don` không được lưu ở v4 | `postgresDeclarationsStore.ts:246-262` (danh sách cột upsert) | Mất dữ liệu phụ khi import | Ngoài phạm vi, tạo bead | — |
| RV-41 | `useDataImporterWorkflowSession` nhận `saveDeclRows`, `isAdminRole` không dùng | `src/components/dataImporter/useDataImporterWorkflowSession.js:15`, `:61`, `:171`, `:196` | Rối luồng dữ liệu | Xóa tham số khi dọn dẹp | 9.3 |
| RV-42 | Test frontend `.test.ts` không chạy bằng `pnpm test` | `vitest.frontend.config.mjs:9` (chỉ `.test.jsx`, `.test.js`, `.test.tsx`); `tests/useEcusSyncTab.test.ts` | Test viết nhầm đuôi sẽ không chạy | Test mới dùng đuôi `.test.tsx` | — |
| RV-43 | Toast dùng chung tự thêm emoji | `src/shared/toast.js:18-28`, `:120-124` | Vi phạm "không emoji" | Mọi toast trong importWorkspace truyền `{ prefix: false }` | 8.1 |

## Hệ thống thiết kế

### Quyết định áp dụng kết quả ui-ux-pro-max (Đã chốt)

Không nhập bảng màu và font do skill sinh ra (Primary #1E40AF, Fira Sans/Fira Code). Lý do: app đã có token `--ds-*` là nguồn sự thật duy nhất (`src/App.css:73-120`), có dark mode (`src/App.css:183-210`) và high-contrast (`src/App.css:1261`). Nhập bảng màu mới sẽ làm trang này lệch các trang khác. Chỉ áp dụng các nguyên tắc: Minimalism/Swiss (không trang trí, không blur, không gradient), mật độ cao, chuyển động nhẹ, checklist a11y.

### Ánh xạ vai trò màu

| Vai trò (ui-ux-pro-max) | Giá trị skill sinh | Token dùng | Lớp Tailwind | Dùng cho |
|---|---|---|---|---|
| Primary | #1E40AF | `--ds-accent-strong` | `text-ds-accent-strong`, `border-ds-accent-strong` | Tab đang chọn, bước hiện tại của stepper, link |
| Nút hành động chính | — | shadcn `Button` `variant="default"` (`--color-primary` = `--ds-text-primary`, `src/App.css:19-20`) | `<Button>` | "Kiểm tra dữ liệu", "Tiếp tục", "Bắt đầu nhập", "Lưu" |
| Secondary | #3B82F6 | `--ds-accent` | `bg-ds-accent` | Chỉ nền thanh tiến độ, không dùng cho chữ (tương phản ~3.6:1) |
| Accent | #D97706 | `--ds-warning` | `bg-ds-warning` | Chỉ icon/viền cảnh báo; chữ dùng `--ds-warning-text` |
| Background | #F8FAFC | `--ds-surface-base` | `bg-ds-surface-base` | Nền trang |
| Card | — | `--ds-surface-card` | `bg-ds-surface-card` | Thẻ, bảng, form |
| Muted | #E9EEF6 | `--ds-surface-muted` | `bg-ds-surface-muted` | Header bảng, vùng dropzone |
| Foreground | #1E3A8A | `--ds-text-primary` | `text-ds-text-primary` | Chữ chính |
| Chữ phụ | — | `--ds-text-secondary`, `--ds-text-muted` | `text-ds-text-secondary`, `text-ds-text-muted` | Mô tả, meta. Không dùng `--ds-text-muted-soft` cho chữ |
| Border | #DBEAFE | `--ds-border-subtle`, `--ds-border-strong` | `border-ds-border-subtle` | Viền thẻ/bảng; viền input dùng `border-ds-border-strong` |
| Focus ring | — | `--ds-accent-ring` | `focus-visible:ring-2 focus-visible:ring-ds-accent-ring focus-visible:ring-offset-2` | Mọi phần tử tương tác |
| Destructive | #DC2626 | `--ds-destructive` | `text-ds-destructive`, `<Button variant="destructive">` | Lỗi, xóa |

### Trạng thái màu và token mới (thay đổi cần làm trong `src/App.css`)

Token có sẵn `--ds-success: #059669` (tương phản 3.77:1 trên nền trắng) và `--ds-warning: #d97706` (3.19:1) không đạt 4.5:1 cho chữ nhỏ. `--ds-info: #2563eb` đạt 5.17:1. **Đã chốt:** thêm token mới (chỉ thêm, không sửa token cũ):

| Token mới | `:root` | `.dark` | Tailwind (thêm vào khối `@theme inline`, sau `src/App.css:66`) |
|---|---|---|---|
| `--ds-success-text` | `oklch(0.508 0.118 165.612)` (≈ #047857, 5.48:1) | `oklch(0.845 0.143 164.978)` | `--color-ds-success-text: var(--ds-success-text);` |
| `--ds-success-soft` | `oklch(0.979 0.021 166.113)` | `color-mix(in oklch, var(--ds-success) 16%, var(--ds-surface-card))` | `--color-ds-success-soft: var(--ds-success-soft);` |
| `--ds-warning-text` | `oklch(0.555 0.163 48.998)` (≈ #b45309, 5.02:1) | `oklch(0.879 0.169 91.605)` | `--color-ds-warning-text: var(--ds-warning-text);` |
| `--ds-warning-soft` | `oklch(0.987 0.022 95.277)` | `color-mix(in oklch, var(--ds-warning) 16%, var(--ds-surface-card))` | `--color-ds-warning-soft: var(--ds-warning-soft);` |
| `--ds-info-soft` | `oklch(0.97 0.014 254.604)` | `color-mix(in oklch, var(--ds-info) 16%, var(--ds-surface-card))` | `--color-ds-info-soft: var(--ds-info-soft);` |
| `--ds-destructive-soft` | `oklch(0.971 0.013 17.38)` | `color-mix(in oklch, var(--ds-destructive) 16%, var(--ds-surface-card))` | `--color-ds-destructive-soft: var(--ds-destructive-soft);` |

Vị trí chèn: `:root` sau `src/App.css:120`; `.dark` sau `src/App.css:209`.

| Trạng thái | Nền | Chữ | Viền | Icon Lucide | Ví dụ |
|---|---|---|---|---|---|
| success | `bg-ds-success-soft` | `text-ds-success-text` | `border-ds-success/30` | `CircleCheckBig` | "Hoàn tất", "Đã kết nối" |
| warning | `bg-ds-warning-soft` | `text-ds-warning-text` | `border-ds-warning/40` | `TriangleAlert` | "Kết quả bị giới hạn", "Bị khóa" |
| destructive | `bg-ds-destructive-soft` | `text-ds-destructive` | `border-ds-destructive/30` | `CircleX` | "Thất bại", lỗi |
| info | `bg-ds-info-soft` | `text-ds-info` | `border-ds-info/30` | `Info` | "Đang chạy", gợi ý |
| neutral | `bg-ds-surface-muted` | `text-ds-text-secondary` | `border-ds-border-subtle` | `Minus` | "Không đổi" |

Badge trạng thái trong trang mới là component riêng `ImportStatusBadge` (không dùng `StatusBadge` ở `packages/ui/src/primitives.tsx:411-416` vì nó dùng `text-ds-success` / `text-ds-warning` không đạt tương phản). Badge luôn có icon + chữ, không truyền đạt trạng thái chỉ bằng màu.

### Typography

| Vai trò | Lớp | Ghi chú |
|---|---|---|
| Tiêu đề trang (h1) | do `PageLayout` render (`text-lg sm:text-xl font-semibold`) | Duy nhất một h1 |
| Tiêu đề bước/section (h2) | `text-base font-semibold text-ds-text-primary` | Có `tabIndex={-1}` để nhận focus khi đổi bước |
| Tiêu đề thẻ (h3) | `text-sm font-semibold` | |
| Nội dung | `text-sm text-ds-text-primary` | Font `--ds-font-sans` (Be Vietnam Pro) kế thừa |
| Meta, chú thích | `text-xs text-ds-text-muted` | Cỡ nhỏ nhất 12px |
| Số liệu thẻ thống kê | `text-2xl font-semibold tabular-nums` | |
| Số tờ khai, MST, mã | `font-[family-name:var(--ds-font-mono)] text-[13px] tabular-nums` | |
| Số trong bảng | `tabular-nums text-right` | Định dạng `toLocaleString('vi-VN')` |

### Spacing, radius, chuyển động

- Lưới 4px của Tailwind. Khoảng cách giữa các section `space-y-4` (16px); trong thẻ `p-4 sm:p-5`; nhóm control `gap-2` (8px) hoặc `gap-3` (12px); ô bảng `px-3 py-2`.
- Chiều cao control: `h-9` (36px) từ `sm` trở lên; `h-11` (44px) ở mobile cho nút và input chính (`h-11 sm:h-9`).
- Radius: thẻ dùng `SectionSurface` (`ds-card ds-section`, `packages/ui/src/shellPrimitives.tsx:12-15`); nút/input theo shadcn (`rounded-md`); badge `rounded-full`; dropzone `rounded-[var(--ds-radius-sm)]` (12px).
- Không `backdrop-blur`, không gradient, không shadow lớn hơn `shadow-sm`.
- Chuyển động: `transition-colors duration-200` cho hover/focus; spinner `motion-safe:animate-spin`; không animation khác. Khối `@media (prefers-reduced-motion: reduce)` có sẵn ở `src/App.css:171` tắt animation toàn cục.

### Icon Lucide theo hành động

| Hành động / khái niệm | Icon | Hành động / khái niệm | Icon |
|---|---|---|---|
| Tab Danh sách tờ khai | `Table2` | Tab Nhập dữ liệu | `Upload` |
| Tab Lịch sử nhập | `History` | Tab Cấu hình nguồn | `Settings2` |
| Nguồn Excel | `FileSpreadsheet` | Nguồn ECUS | `Database` |
| Tải file mẫu | `Download` | Bỏ chọn file | `X` |
| Khoảng ngày | `CalendarRange` | Lọc MST | `Filter` |
| Kiểm tra dữ liệu | `ScanSearch` | Tiếp tục | `ChevronRight` |
| Quay lại | `ChevronLeft` | Bắt đầu nhập | `Play` |
| Chạy nền | `Minimize2` | Đang xử lý | `LoaderCircle` (`motion-safe:animate-spin`) |
| Thành công | `CircleCheckBig` | Thất bại / lỗi | `CircleX` |
| Cảnh báo | `TriangleAlert` | Thông tin | `Info` |
| Thêm mới | `Plus` | Cập nhật | `PenLine` |
| Không đổi | `Minus` | Bị khóa (đã rà soát) | `Lock` |
| Tải danh sách dòng lỗi | `FileDown` | Thử lại | `RefreshCw` |
| Nhập lô khác | `RotateCcw` | Xem trong danh sách | `ListChecks` |
| Lưu cấu hình | `Save` | Kiểm tra kết nối | `PlugZap` |
| Làm mới lịch sử | `RefreshCw` | Chạy đối soát ngay | `Play` |

Icon trang trí có `aria-hidden="true"`; nút chỉ có icon phải có `aria-label`.

## Architecture

### Kiến trúc thông tin

```
Nhập liệu tờ khai (PageLayout h1)
├── PermissionBanner (khi chỉ đọc)
└── Tabs  (query: importTab)
    ├── list     "Danh sách tờ khai"  — mọi người vào được trang
    │     ListControls (đã bỏ tùy chọn import) + ResultsPanel + dialog xóa/trùng/cột
    ├── import   "Nhập dữ liệu"       — canUploadFile || canSyncEcus
    │     Wizard: Bước 1 Chọn nguồn → Bước 2 Kiểm tra → Bước 3 Xác nhận → Bước 4 Kết quả
    ├── history  "Lịch sử nhập"       — canViewHistory
    │     Bộ lọc nguồn/trạng thái + bảng job + chi tiết lỗi
    └── settings "Cấu hình nguồn"     — canManageSources || canManageAlerts
          Kết nối ECUS │ Lọc MST & lịch │ Mã C/O │ Đối soát C/O │ Cảnh báo tờ khai
```

### Deep-link (Đã chốt)

- Query param tab con: **`importTab`**, giá trị `list | import | history | settings`. Không dùng `tab` vì `APP_SHELL_TAB_QUERY_PARAM = 'tab'` (`src/lib/appShellNavigation.ts:5`) đang giữ giá trị `import` cho tab cấp trang. Req 3.3 ghi `?tab=` được hiện thực bằng `?tab=import&importTab=<id>`.
- Ví dụ URL: `/?section=operations&tab=import&importTab=history`.
- Mặc định khi thiếu hoặc không hợp lệ hoặc không có quyền: `list`; ghi lại URL bằng `history.replaceState` (không thêm entry).
- Người dùng bấm tab → `history.pushState` (Back quay về tab trước). Lắng nghe `popstate` để đồng bộ.
- `serializeAppShellLocation` giữ nguyên các param khác (`src/lib/appShellNavigation.ts:243-252`, `:306-322`), nên `importTab` không bị app shell xóa.
- Focus target của app shell: gắn `id="data-importer-stage-1"` lên `TabsTrigger` "Nhập dữ liệu", `id="data-importer-stage-2"` lên `TabsTrigger` "Danh sách tờ khai", `id="data-importer-stage-3"` lên `TabsTrigger` "Lịch sử nhập". `useKpiShellState` gọi `target.focus()` (`src/components/appShell/useKpiShellState.js:114-123`); Radix Tabs mặc định `activationMode="automatic"` nên focus vào trigger sẽ chọn tab (hành vi thư viện, cần test xác nhận — xem mục bằng chứng chưa xác minh). Hằng số id chuyển sang `src/components/importWorkspace/importWorkspaceFocusTargets.ts` trước khi xóa `dataImporterWorkflowGuideState.js`.

### Quyền (Đã chốt)

Hàm thuần `resolveImportWorkspaceAccess(user)` trong `src/components/importWorkspace/importWorkspaceAccess.ts` là nơi duy nhất suy quyền. Không component nào đọc `role` hoặc `isAdminRole` trực tiếp.

| Cờ | Công thức | Rule server tương ứng |
|---|---|---|
| `canViewList` | `true` khi có `user` | `GET /shared-sync/storage/decl_rows_v1` (session) |
| `canEditRows` | `p.importEdit \|\| p.accountManage` | `declarationsService.ts:176-178` |
| `canEditReviewedRows` | `p.accountManage` | `declarationsService.ts:117-119` |
| `canHardDelete` | `p.accountManage` | endpoint mới `POST /imports/delete` (mode `hard`) |
| `canUploadFile` | `p.importUpload \|\| p.syncManage` | `declarationsFileImportService.ts:85-93` |
| `canSyncEcus` | `p.syncManage && ['admin','manager'].includes(normalizeRoleKey(user.role))` | `server-v4/src/modules/declarations/ecusBridgeAccess.ts:76-79` (QĐ-02) |
| `canViewHistory` | `p.syncManage \|\| p.importUpload` | route mới `GET /imports/jobs` |
| `canViewAllHistory` | `p.syncManage` | như trên |
| `canManageSources` | `canSyncEcus` | ECUS config dùng `readEcusBridgeActor`; C/O dùng `syncManage` (`declarationsCoMonitoringService.ts:209-212`) |
| `canManageAlerts` | `p.alertsManage` | `declarationsAlertsService.ts:126-128` |
| `canReviewRows` | `p.alertsManage` | alerts review yêu cầu `alertsManage` |
| `visibleTabs` | `['list', canUploadFile\|\|canSyncEcus && 'import', canViewHistory && 'history', (canManageSources\|\|canManageAlerts) && 'settings'].filter(Boolean)` | |

`p = user.permissions ?? {}`; `normalizeRoleKey` import từ `packages/domain/src/accountRoles.js:223`.

### Luồng dữ liệu tổng quát

```
Excel: File ─► parseImportWorkbookFile (client: parser + mapRow + ensureLicenseFields)
            ─► POST /imports/file-preview (dry-run)  ─► Bước 2
            ─► POST /imports/file-commit (1 request, transaction, ghi job 'file') ─► Bước 4
ECUS : {from,to,includeTaxCodes} ─► POST /imports/ecus-preview ─► Bước 2
            ─► POST /imports/ecus-commit {async:true, previewHash} ─► job ─► poll /imports/ecus-jobs/:id ─► Bước 4
Sau commit thành công: refreshDeclRowsFromServer() ─► listRefreshToken + 1 ─► tab Danh sách tải lại
```

Ký hiệu trong wireframe (▣ ⇪ ⟲ ⚙ ✔ ✖ ⚠ ⟳ ▶ ‹ › ↓ ✕) chỉ đại diện icon Lucide ở bảng icon; khi code dùng component Lucide, không dùng ký tự hoặc emoji.

### Wireframe — khung trang và tab

Desktop (≥1024):
```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Nhập liệu tờ khai                                                            │ ← PageLayout h1
├──────────────────────────────────────────────────────────────────────────────┤
│ [i] Chế độ chỉ xem — Bạn có thể xem danh sách nhưng không thể nhập dữ liệu.  │ ← PermissionBanner (tùy quyền)
│ ┌───────────────────┬───────────────┬──────────────┬─────────────────┐       │
│ │▣ Danh sách tờ khai│⇪ Nhập dữ liệu │⟲ Lịch sử nhập│⚙ Cấu hình nguồn │       │ ← TabsList
│ └━━━━━━━━━━━━━━━━━━━┴───────────────┴──────────────┴─────────────────┘       │   (gạch dưới accent-strong)
│ <nội dung tab, max-w-[1440px] mx-auto>                                       │
└──────────────────────────────────────────────────────────────────────────────┘
```
Mobile (375):
```
┌───────────────────────────────┐
│ Nhập liệu tờ khai             │
├───────────────────────────────┤
│ ◄ ▣ Danh sách │ ⇪ Nhập dữ… ►  │ ← TabsList overflow-x-auto, cuộn ngang
├───────────────────────────────┤
│ <nội dung tab, 1 cột, px-4>   │
└───────────────────────────────┘
```

### Wireframe — tab Danh sách tờ khai

Desktop:
```
┌ Thẻ tổng quan (DataImporterSummaryCards) ────────────────────────────────────┐
├ ListControls: [Tìm kiếm số TK / MST / công ty…] [Lọc ▾] [Cột] [Cỡ trang 20▾]  │
│               (không còn 3 checkbox tùy chọn import)                         │
├ ResultsPanel: bảng tờ khai (overflow-x-auto) + chọn nhiều + thanh hành động   │
│   * Số lượng GP được tự động đếm …   (chú thích hiện có, giữ nguyên)         │
└──────────────────────────────────────────────────────────────────────────────┘
```
Mobile: ListControls xếp dọc, ô tìm kiếm full width; bảng giữ `overflow-x-auto`; thanh hành động hàng loạt (`BulkActionBar`) dính đáy `sticky bottom-0`.

Trạng thái rỗng (không có tờ khai): `EmptyState` tiêu đề `list.empty.title`, mô tả `list.empty.description`, hành động `list.empty.action` → chuyển `importTab=import` (chỉ hiện khi `import` có trong `visibleTabs`).

### Wireframe — wizard, khung chung

Desktop:
```
┌ Nhập dữ liệu ────────────────────────────────────────────────────────────────┐
│ Bước 2/4 · Kiểm tra                                                          │
│ ①Chọn nguồn ──── ②Kiểm tra ──── ③Xác nhận ──── ④Kết quả                      │ ← <ol> stepper
│ ═════════════════════════════════════════════                                │
│ <nội dung bước, h2 nhận focus khi đổi bước>                                  │
│ ───────────────────────────────────────────────────────────────────────────  │
│ [‹ Quay lại]                                          [Tiếp tục ›] (primary) │ ← footer
└──────────────────────────────────────────────────────────────────────────────┘
```
Mobile:
```
┌───────────────────────────────┐
│ Bước 2/4 · Kiểm tra           │ ← chỉ hiện nhãn bước hiện tại
│ ▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░ (50%)    │ ← thanh tiến độ bước
│ <nội dung bước>               │
├───────────────────────────────┤ ← footer sticky bottom-0, nền card, border-t
│ [      Tiếp tục ›       ]     │   nút full width h-11
│ [      ‹ Quay lại       ]     │
└───────────────────────────────┘
```

### Wireframe — Bước 1 Chọn nguồn

Desktop, nguồn Excel:
```
Chọn nguồn dữ liệu                                                         (h2)
┌─────────────────────────────────┐ ┌─────────────────────────────────┐
│ (●) ▤ File Excel                │ │ ( ) ⛁ Đồng bộ ECUS              │ ← radiogroup 2 thẻ
│ Tải file .xlsx/.xlsm từ máy     │ │ Lấy tờ khai trực tiếp từ ECUS   │   (ECUS ẩn nếu !canSyncEcus)
└─────────────────────────────────┘ └─────────────────────────────────┘
┌ dropzone (border-dashed, bg-ds-surface-muted) ───────────────────────────────┐
│        ⇪  Kéo thả file vào đây hoặc  [Chọn file]                            │
│        Hỗ trợ .xlsx, .xlsm · tối đa 5 MB · tối đa 5.000 dòng                │
└──────────────────────────────────────────────────────────────────────────────┘
[↓ Tải file mẫu]
Sau khi chọn:
┌ ▤ to_khai_thang5.xlsx · 1,2 MB · Sheet "Sheet1" · 1.234 dòng      [✕ Bỏ chọn]┐
└──────────────────────────────────────────────────────────────────────────────┘
                                                        [⌕ Kiểm tra dữ liệu]
```
Desktop, nguồn ECUS:
```
┌ Trạng thái kết nối: [✔ Đã kết nối] 192.168.1.10/ECUS5VNACCS · kiểm tra 09:12 ┐
├ Khoảng ngày:  Từ ngày [2026-05-07]  Đến ngày [2026-05-13]   (mặc định 7 ngày) │
├ Chỉ lấy MST:  [0101234567 ✕] [0312345678 ✕] [+ Thêm MST ____ ]  Để trống =   │
│               tất cả MST theo cấu hình                                        │
└ Cấu hình kết nối ở tab "Cấu hình nguồn" ↗                                     ┘
                                                        [⌕ Kiểm tra dữ liệu]
```
Mobile: hai thẻ nguồn xếp dọc; dropzone cao 160px, chữ "Chạm để chọn file" (`source.file.dropzoneTouch`) thay chữ kéo thả khi `(pointer: coarse)`; hai ô ngày xếp dọc; chip MST xuống dòng.

### Wireframe — Bước 2 Kiểm tra

Desktop:
```
Kết quả kiểm tra                                                         (h2)
[⚠ Đang hiển thị 2.000/4.800 dòng đầu. Số liệu tổng tính trên toàn bộ dữ liệu.] ← khi rowsTruncated
[⚠ ECUS trả về kết quả bị giới hạn. Thu hẹp khoảng ngày để lấy đủ dữ liệu.]    ← khi limited
┌────────┬────────┬────────┬────────┬────────┬────────┐
│ Đã đọc │Thêm mới│Cập nhật│Không   │Bị khóa │Dòng lỗi│  ← 6 thẻ (lg:grid-cols-6)
│ 4.800  │ 1.200  │  300   │đổi 3.250│  40    │  10    │    + "Bị lọc theo MST: n" dạng meta nếu > 0
└────────┴────────┴────────┴────────┴────────┴────────┘
┌ Tóm tắt lỗi (role=alert) — 10 dòng lỗi sẽ bị bỏ qua  [↓ Tải danh sách dòng lỗi]┐
│ Dòng 15: Thiếu số tờ khai.  ·  Dòng 22: Ngày tờ khai trống hoặc sai định dạng │
└──────────────────────────────────────────────────────────────────────────────┘
Lọc: (Tất cả 4.800) (Thêm mới 1.200) (Cập nhật 300) (Không đổi 3.250) (Bị khóa 40) ← toggle group
┌ bảng (overflow-x-auto) ─────────────────────────────────────────────────────┐
│Trạng thái │Số tờ khai     │Nhánh│Ngày ĐK   │MST        │Công ty   │Trường đổi │
│[+ Thêm mới]│105123456781 │ 1   │07/05/2026│0101234567 │Cty A     │—          │
│[✎ Cập nhật]│105123456782 │ 1   │08/05/2026│0312345678 │Cty B     │Nhân viên  │
└──────────────────────────────────────────── ‹ 1 2 3 … › (50 dòng/trang) ─────┘
[‹ Quay lại]                                                     [Tiếp tục ›]
```
Khi `toInsert + toUpdate = 0`: nút "Tiếp tục" disabled; dưới nút hiện `review.nothingToImport` (id liên kết `aria-describedby`).

Mobile: thẻ thống kê `grid-cols-2`; toggle lọc cuộn ngang; bảng giữ 4 cột Trạng thái/Số tờ khai/Ngày ĐK/MST hiển thị, các cột còn lại vẫn trong bảng và cuộn ngang.

### Wireframe — Bước 3 Xác nhận

Desktop:
```
Xác nhận nhập dữ liệu                                                    (h2)
┌ Tóm tắt ─────────────────────────────────────────────────────────────────────┐
│ Nguồn: File Excel · to_khai_thang5.xlsx                                      │
│ Sẽ thêm mới 1.200 · cập nhật 300 · bỏ qua 3.290 (không đổi 3.250, lỗi 10,    │
│ bị lọc 0) · bị khóa 40 (đã rà soát, không bị ghi đè)                          │
├ Tùy chọn ────────────────────────────────────────────────────────────────────┤
│ [✓] Tự gán nhân viên theo MST khi ô nhân viên trống   (chỉ nguồn Excel)      │
│ Ghi chú lô nhập (không bắt buộc): [______________________________] 0/200      │
└──────────────────────────────────────────────────────────────────────────────┘
[‹ Quay lại]                                                     [▶ Bắt đầu nhập]
```
Hộp thoại (AlertDialog):
```
┌ Xác nhận nhập 1.500 tờ khai ───────────────────────────┐
│ Hệ thống sẽ thêm mới 1.200 và cập nhật 300 tờ khai.    │
│ Dữ liệu được hợp nhất vào danh sách hiện có; tờ khai   │
│ đã rà soát không bị ghi đè.                            │
│                               [Hủy] [▶ Nhập dữ liệu]   │
└────────────────────────────────────────────────────────┘
```
Mobile: hộp thoại `w-[calc(100%-2rem)]`, hai nút xếp dọc, nút chính ở trên.

### Wireframe — Bước 4 Kết quả

Đang chạy (ECUS):
```
Đang nhập dữ liệu                                                        (h2)
⟳ Đang xử lý dữ liệu… (bước: querying)                  Đã chạy 00:42
▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░ 60%   (role=progressbar; không có progress → dạng indeterminate)
Bạn có thể chuyển sang việc khác; tiến độ vẫn được theo dõi.
                                                   [⇲ Chạy nền]
```
Đang chạy (Excel): như trên, không có nút "Chạy nền", có dòng `progress.file.keepOpen`.

Thành công:
```
✔ Nhập dữ liệu hoàn tất                                                  (h2)
┌────────┬────────┬────────┬────────┐
│Thêm mới│Cập nhật│Bỏ qua  │Bị khóa │   ← số từ result của server
│ 1.200  │  300   │ 3.290  │  40    │
└────────┴────────┴────────┴────────┘
Lô: file-import-job-… · 09:15 13/05/2026 · người nhập: lan.tt
[☰ Xem trong danh sách]   [↺ Nhập lô khác]
```
Thất bại:
```
✖ Nhập dữ liệu thất bại                                                  (h2)
┌ (role=alert) Máy chủ gặp lỗi khi xử lý. Vui lòng thử lại sau ít phút.     ┐
│ Mã lỗi: internal_error                                                      │
└─────────────────────────────────────────────────────────────────────────────┘
Không có tờ khai nào được ghi (lô nhập được ghi trong một giao dịch).   ← chỉ nguồn Excel
[⟳ Thử lại]   [‹ Quay lại kiểm tra]   [↺ Nhập lô khác]
```

### Wireframe — tab Lịch sử nhập

Desktop:
```
Lịch sử nhập                                           [⟳ Làm mới]  Cập nhật 09:20
Nguồn: [Tất cả ▾]  Trạng thái: [Tất cả ▾]       (scope own → "Chỉ hiển thị lô do bạn nhập")
┌──────────────┬───────┬─────────┬────────────────────┬──────────┬────┬────┬────┬────┬───────┐
│Bắt đầu       │Nguồn  │Người    │Phạm vi / Tệp       │Trạng thái│Thêm│Cập │Bỏ  │Khóa│Thời   │
│              │       │chạy     │                    │          │mới │nhật│qua │    │lượng  │
├──────────────┼───────┼─────────┼────────────────────┼──────────┼────┼────┼────┼────┼───────┤
│09:15 13/05/26│Excel  │lan.tt   │to_khai_thang5.xlsx │✔ Hoàn tất│1200│300 │3290│ 40 │00:18  │
│08:00 13/05/26│ECUS   │admin    │07/05–13/05/2026    │✖ Thất bại│ —  │ —  │ —  │ —  │15:00  │
│              │       │         │  ↳ Job đồng bộ ECUS không cập nhật trạng thái quá 15 phút…│
└──────────────┴───────┴─────────┴────────────────────┴──────────┴────┴────┴────┴────┴───────┘
```
Mobile: mỗi job là một thẻ:
```
┌───────────────────────────────┐
│ ✔ Hoàn tất · Excel            │
│ 09:15 13/05/2026 · lan.tt     │
│ to_khai_thang5.xlsx           │
│ +1.200 · ✎300 · bỏ qua 3.290  │
│ khóa 40 · 00:18               │
└───────────────────────────────┘
```
Trạng thái rỗng: `EmptyState` `history.empty.title` + hành động `history.empty.action` (→ `importTab=import`).

### Wireframe — tab Cấu hình nguồn

Desktop (≥1024): cột trái 220px là danh sách section (nav, `sticky top-4`), cột phải là form của section đang chọn. Section lưu bằng query `importSection` (`connection | filters | coCodes | coMonitor | alerts`), mặc định section đầu tiên có quyền.
```
┌ Kết nối ECUS ◄ ┐ ┌ Kết nối ECUS ─────────────────────────────────────────────┐
│ Lọc MST & lịch │ │ Máy chủ SQL Server* [192.168.1.10\SQL2019 ]  Cổng [1433]  │
│ Mã C/O         │ │ Cơ sở dữ liệu*      [ECUS5VNACCS          ]               │
│ Đối soát C/O   │ │ Tài khoản*          [sa                   ]               │
│ Cảnh báo tờ    │ │ Mật khẩu            [(giữ nguyên nếu để trống)]           │
│ khai           │ │ Thời gian chờ truy vấn (giây) [120]                        │
└────────────────┘ │ [■] Mã hóa kết nối   [■] Tin cậy chứng chỉ máy chủ        │
                   │ ⚠ Có thay đổi chưa lưu                                    │
                   │ [Save Lưu cấu hình kết nối] [PlugZap Kiểm tra kết nối]    │
                   │ ("Kiểm tra kết nối" disabled                              │
                   │  khi có thay đổi chưa lưu)                                │
                   └───────────────────────────────────────────────────────────┘
```
Mobile và 768: nav section thành `Select` ở đầu tab; form một cột; nút xếp dọc full width.

## Components and Interfaces

### Quy ước file (Đã chốt)

- Thư mục mới: `src/components/importWorkspace/`. Component `.tsx`, hook/logic thuần `.ts`. Lý do: `pnpm run typecheck:frontend` chạy `tsc -p tsconfig.json --noEmit` (`package.json:31`) và `tsconfig.json` include `src/**/*.ts(x)` với `strict: false`; component ECUS mới nhất cũng là `.tsx` (`src/components/ecus-sync/*.tsx`).
- Import tuyệt đối qua alias `@/` (`tsconfig.json` `paths`).
- Mỗi file ≤ 250 dòng (trần cứng 800). File vượt 250 dòng khi code phải tách theo trách nhiệm trước khi merge.
- Test frontend đặt ở `tests/`, đuôi **`.test.tsx`** (kể cả test logic thuần) vì `vitest.frontend.config.mjs:9` không chạy `.test.ts`.
- Mọi chuỗi hiển thị lấy từ `importWorkspaceCopy.ts`. Mọi gọi API đi qua `importWorkspaceApi.ts`.
- Toast: `import { toast } from '@/shared/toast'`, luôn truyền `{ prefix: false }`.

### Cây component

```
src/components/DataImporter.tsx                      (sửa: chọn v1/v2)
└── PageLayout title="Nhập liệu tờ khai"
    └── importWorkspace/ImportWorkspacePage.tsx
        ├── PermissionBanner                        (@/components/designSystem/primitives)
        ├── ImportLiveRegion.tsx  (+ ImportAnnouncerContext)
        └── Tabs (@/components/ui/tabs)
            ├── ImportListTab.tsx                   (forceMount, tái dùng legacy)
            ├── importWizard/ImportWizard.tsx       (forceMount)
            │   ├── ImportWizardStepper.tsx
            │   ├── ImportSourceStep.tsx
            │   │   ├── ExcelSourcePanel.tsx
            │   │   └── EcusSourcePanel.tsx
            │   ├── ImportReviewStep.tsx
            │   │   ├── ImportPreviewSummary.tsx
            │   │   ├── ImportIssuesList.tsx
            │   │   └── ImportPreviewTable.tsx
            │   ├── ImportConfirmStep.tsx
            │   │   └── ImportCommitDialog.tsx
            │   ├── ImportProgressStep.tsx
            │   ├── ImportResultPanel.tsx
            │   └── ImportWizardFooter.tsx
            ├── history/ImportHistoryTab.tsx
            │   └── history/ImportHistoryTable.tsx
            └── settings/ImportSettingsTab.tsx
                ├── settings/EcusConnectionForm.tsx
                ├── settings/EcusFilterScheduleForm.tsx
                ├── settings/CoCodeConfigForm.tsx
                ├── settings/CoDiscrepancyMonitorForm.tsx
                └── settings/DeclarationAlertConfigForm.tsx
Shared: ImportStatusBadge.tsx, ImportErrorSummary.tsx
Logic : importWorkspaceAccess.ts, useImportWorkspaceTab.ts, importWorkspaceFocusTargets.ts,
        importWorkspaceCopy.ts, importWorkspaceFormat.ts, importWorkspaceApi.ts, importApiErrors.ts,
        importWorkspaceTypes.ts,
        importWizard/importWizardMachine.ts, importWizard/excelImportParsing.ts,
        importWizard/importTemplate.ts, importWizard/useImportJobPoller.ts,
        importWizard/useImportWizardEffects.ts, importWizard/activeImportJobStorage.ts,
        history/useImportHistory.ts, settings/useSettingsForm.ts, settings/mstListCodec.ts
```

### Đặc tả từng file

Tất cả đường dẫn dưới đây tương đối `src/components/importWorkspace/` trừ khi ghi khác.

#### `src/components/DataImporter.tsx` (sửa)

- Trách nhiệm: chọn giao diện. Giai đoạn song song: nếu `new URLSearchParams(window.location.search).get('importUi') === 'v2'` → render `<PageLayout title="Nhập liệu tờ khai"><ImportWorkspacePage {...props} /></PageLayout>`; ngược lại giữ nguyên code hiện tại (`src/components/DataImporter.tsx:12-20`). Giai đoạn chuyển route: đảo điều kiện (`importUi === 'v1'` mới dùng giao diện cũ). Giai đoạn dọn dẹp: chỉ còn v2.
- Props: giữ `DataImporterProps` hiện có. Hằng `IMPORT_UI_QUERY_PARAM = 'importUi'`.
- Test: `tests/importWorkspace.mount.test.tsx` (v2 render đúng 1 `h1` "Nhập liệu tờ khai"; v1 vẫn render shell cũ).

#### `ImportWorkspacePage.tsx`

```ts
export interface ImportWorkspacePageProps {
  currentUser?: AuthAccountView | null;   // từ KPICalculator
  canEdit?: boolean;                      // bỏ qua, quyền tính lại từ currentUser
  canImportUpload?: boolean;              // bỏ qua
  canManageSync?: boolean;                // bỏ qua
  canManageAlerts?: boolean;              // bỏ qua
}
```
- Trách nhiệm: tính `access = resolveImportWorkspaceAccess(currentUser)`; render `PermissionBanner` (`level="info"`, `title=copy.permission.readOnly.title`, `description=copy.permission.readOnly.description`) khi `!access.canUploadFile && !access.canSyncEcus && !access.canEditRows`; render `Tabs` theo `access.visibleTabs`.
- State: `listRefreshToken: number` (khởi tạo 0).
- Hook: `useImportWorkspaceTab(access.visibleTabs)` → `{ activeTab, setActiveTab }`.
- Tabs: `<Tabs value={activeTab} onValueChange={setActiveTab}>`; `TabsList` có `aria-label={copy.tabs.ariaLabel}` và `className="w-full justify-start overflow-x-auto"`; mỗi `TabsTrigger` có icon + nhãn và `id` theo `IMPORT_WORKSPACE_FOCUS_TARGETS`. `TabsContent value="list"` và `value="import"` dùng `forceMount` + `hidden={activeTab !== value}`; `history`, `settings` unmount khi không chọn.
- Callback truyền xuống wizard: `onCommitted = async () => { await refreshDeclRowsFromServer(); setListRefreshToken((n) => n + 1); }` (`refreshDeclRowsFromServer` từ `@/lib/store.js`, định nghĩa `src/lib/storeRuntime.js:1069-1072`). `onOpenList = () => setActiveTab('list')`. `onOpenSettings = () => setActiveTab('settings')`.
- Test: `tests/importWorkspace.page.test.tsx`.

#### `importWorkspaceAccess.ts`

```ts
export type ImportWorkspaceTabId = 'list' | 'import' | 'history' | 'settings';
export interface ImportWorkspaceAccess {
  canViewList: boolean; canEditRows: boolean; canEditReviewedRows: boolean; canHardDelete: boolean;
  canUploadFile: boolean; canSyncEcus: boolean; canViewHistory: boolean; canViewAllHistory: boolean;
  canManageSources: boolean; canManageAlerts: boolean; canReviewRows: boolean;
  visibleTabs: ImportWorkspaceTabId[];
}
export function resolveImportWorkspaceAccess(user: { role?: string; permissions?: Record<string, unknown> } | null | undefined): ImportWorkspaceAccess;
```
- Công thức: bảng "Quyền" ở mục Architecture. Quyền chỉ nhận `true` khi giá trị `=== true`. `user` null → mọi cờ `false`, `visibleTabs = []` và trang render `EmptyState` `copy.permission.noAccess`.
- Test: `tests/importWorkspace.access.test.tsx` (unit + Property 4).

#### `useImportWorkspaceTab.ts`

```ts
export const IMPORT_TAB_QUERY_PARAM = 'importTab';
export function resolveImportTab(search: string, visibleTabs: ImportWorkspaceTabId[]): ImportWorkspaceTabId;
export function serializeImportTab(search: string, tab: ImportWorkspaceTabId): string; // trả "?..." giữ mọi param khác
export function useImportWorkspaceTab(visibleTabs: ImportWorkspaceTabId[]): {
  activeTab: ImportWorkspaceTabId; setActiveTab: (tab: string) => void;
};
```
- `resolveImportTab`: lấy `importTab`; nếu thuộc `visibleTabs` trả nó; ngược lại trả `visibleTabs[0] ?? 'list'`.
- Hook: `useState(() => resolveImportTab(window.location.search, visibleTabs))`; effect mount: nếu param hiện tại khác giá trị resolve → `history.replaceState(history.state, '', pathname + serializeImportTab(...) + hash)`. `setActiveTab(tab)`: bỏ qua nếu không thuộc `visibleTabs`; `history.pushState(...)`; set state. Lắng nghe `popstate` → set lại từ `resolveImportTab`. Khi `visibleTabs` đổi (đổi tài khoản) → resolve lại.
- Test: `tests/importWorkspace.tab.test.tsx` (unit + Property 2).

#### `importWorkspaceFocusTargets.ts`

```ts
export const IMPORT_WORKSPACE_FOCUS_TARGETS = Object.freeze({
  import: 'data-importer-stage-1', list: 'data-importer-stage-2', history: 'data-importer-stage-3',
});
```
- Ở task dọn dẹp, `src/components/appShell/appShellWorkflowState.js:1` đổi import sang hằng này (giữ đúng 3 id cũ, ánh xạ `1→import`, `2→list`, `3→history`).

#### `ImportListTab.tsx`

```ts
export interface ImportListTabProps {
  legacyProps: Record<string, unknown>; // chính props của ImportWorkspacePage, truyền vào useDataImporterContainerProps
  refreshToken: number;
}
```
- Trách nhiệm: gọi `useDataImporterContainerProps(legacyProps)` (`src/components/dataImporter/useDataImporterContainerProps.js`), render theo thứ tự: các dialog (`DataImporterDeletedRowsDialog`, `DataImporterColumnConfigDialog`, `DataImporterDuplicateDiffDialog`, `DataImporterDuplicateReviewDialog`), `DataImporterSummaryCards`, `DataImporterUpdatedRowsBanner`, `DataImporterListControlsPanel {...listControlsPanelProps}`, `DataImporterResultsPanel {...resultsPanelProps}`. Không render `DataImporterFileActions`, `DataImporterImportPreviewSummary`, `EcusSyncTab`.
- Effect: khi `refreshToken` thay đổi và `> 0` → gọi `containerProps.resultsPanelProps?.onLoadSavedRows?.({ bypassConfirm: true })` hoặc hàm `loadSavedRows` tương đương lấy từ container (task lập trình xác minh tên prop chính xác bằng `rg "loadSavedRows" src/components/dataImporter/dataImporterContainerProps.js`).
- Effect mount: nếu container đang ở `mode !== 'saved'`, gọi `loadSavedRows({ bypassConfirm: true })` để tab luôn hiển thị dữ liệu đã lưu.
- Test: `tests/importWorkspace.listTab.test.tsx` (không có checkbox "Upsert…", "Ghi đè…", "Tự gán…"; không có nút "Hiển thị dữ liệu đã lưu"; `refreshToken` tăng → gọi tải lại).

#### `importWizard/ImportWizard.tsx`

```ts
export interface ImportWizardProps {
  access: ImportWorkspaceAccess;
  currentUser: AuthAccountView | null;
  onCommitted: () => Promise<void>;
  onOpenList: () => void;
  onOpenSettings: () => void;
}
```
- State: `const [state, dispatch] = useReducer(importWizardReducer, access, createInitialWizardState)`.
- Hook: `useImportWizardEffects(state, dispatch, { onCommitted })` (gọi API theo trạng thái), `useImportJobPoller`, `useUnsavedChangesGuard({ dirty: isWizardBusy(state), message: copy.wizard.leaveWarning })` (`src/hooks/useUnsavedChangesGuard.ts:142-206`, có sẵn chặn `beforeunload`), `useImportAnnouncer()`.
- Render: `ImportWizardStepper` + bước theo `stepOf(state.status)` + `ImportWizardFooter`. Khi `stepOf` đổi → focus `h2` của bước mới (ref) và announce `copy.wizard.stepAnnounce`.
- Nếu `!access.canUploadFile && !access.canSyncEcus` → không render (tab đã ẩn).
- Test: `tests/importWizard.flow.test.tsx` (luồng Excel đầy đủ với fetch giả lập server, luồng ECUS async, lỗi 409/413/500).

#### `importWizard/importWizardMachine.ts`

- Trách nhiệm: kiểu state/event, reducer thuần, guard, `stepOf`, `isWizardBusy`, `createInitialWizardState`. Không gọi API, không đọc `window`. Đặc tả đầy đủ ở mục "Máy trạng thái wizard".
- Test: `tests/importWizardMachine.test.tsx` (unit + Property 1).

#### `importWizard/ImportWizardStepper.tsx`

```ts
export interface ImportWizardStepperProps { currentStep: 1 | 2 | 3 | 4; }
```
- Render: `<p className="text-sm font-medium">{format(copy.wizard.stepCounter, { current, total: 4, label })}</p>`; `<ol aria-label={copy.wizard.stepperAriaLabel} className="hidden sm:flex …">` 4 `<li>`; bước hiện tại `aria-current="step"`, vòng số `bg-ds-accent-strong text-ds-text-inverse`; bước đã qua icon `Check` + `text-ds-text-secondary`; bước sau `text-ds-text-muted`. Mobile (`sm:hidden`): `<div role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={currentStep} aria-label={copy.wizard.stepperAriaLabel}>` thanh `bg-ds-accent` rộng `currentStep*25%`.
- Stepper chỉ hiển thị, không bấm được (không cho nhảy bước).

#### `importWizard/ImportSourceStep.tsx`

```ts
export interface ImportSourceStepProps {
  state: ImportWizardState; dispatch: Dispatch<ImportWizardEvent>;
  access: ImportWorkspaceAccess; onOpenSettings: () => void; headingRef: Ref<HTMLHeadingElement>;
}
```
- Render h2 `copy.source.title`; `RadioGroup` (`@/components/ui/radio-group`) 2 thẻ nguồn (`FileSpreadsheet`/`Database`), ẩn thẻ không có quyền; nếu chỉ có 1 nguồn thì chọn sẵn và không render radiogroup. Đổi nguồn → `dispatch({ type: 'SELECT_SOURCE', source })`.
- Render `ExcelSourcePanel` hoặc `EcusSourcePanel`.

#### `importWizard/ExcelSourcePanel.tsx`

```ts
export interface ExcelSourcePanelProps {
  file: ImportWizardState['file']; status: WizardStatus; error: ImportUiError | null;
  onFileChosen: (file: File) => void;   // ImportWizard: validate + parse + dispatch
  onClear: () => void;                  // dispatch CLEAR_FILE
  onDownloadTemplate: () => void;       // importTemplate.downloadImportTemplate()
}
```
- Dropzone: `<div onDragOver onDragLeave onDrop>` chứa `<label htmlFor="import-file-input">` và `<Button type="button" onClick={() => inputRef.current?.click()}>`; `<input id="import-file-input" type="file" className="sr-only" accept={ACCEPTED_IMPORT_EXTENSIONS.join(',')}>` (`src/components/dataImporter/dataImporterConfig.js:212`). Kéo vào → viền `border-ds-accent-strong bg-ds-accent-soft`. Thả nhiều file → chỉ lấy file đầu và announce `copy.source.file.multipleDropped`.
- `status === 'parsing'` → thay dropzone bằng dòng `LoaderCircle` + `copy.source.file.parsing`.
- File đã đọc → thẻ thông tin (tên, cỡ `formatBytes`, sheet, số dòng) + nút `X` `copy.source.file.clear`.
- Lỗi chọn file (`error.stage === 'parse'`) → `ImportErrorSummary`.

#### `importWizard/EcusSourcePanel.tsx`

```ts
export interface EcusSourcePanelProps {
  ecus: ImportWizardState['ecus']; connection: EcusConnectionState;
  onChange: (patch: Partial<ImportWizardState['ecus']>) => void; // dispatch ECUS_PARAMS_CHANGED
  onOpenSettings: () => void; fieldErrors: Partial<Record<'from' | 'to' | 'includeTaxCodes', string>>;
}
export type EcusConnectionState =
  | { state: 'loading' } | { state: 'ready'; label: string; checkedAt: string }
  | { state: 'not_configured' } | { state: 'timeout'; message: string } | { state: 'error'; message: string };
```
- Mount: ImportWizard gọi `readEcusStatus()` một lần khi chọn nguồn ECUS; ánh xạ `database.ok === true` → `ready` (`label = "${config.connection.server}/${config.connection.database}"`), `database.state === 'not_configured'` → `not_configured`, `'timeout'` → `timeout`, còn lại → `error` (`database.message`).
- Hai `<Input type="date">` id `ecus-from`, `ecus-to`, nhãn `copy.source.ecus.from`/`to`. Mặc định do reducer (7 ngày).
- MST: chip list + input `ecus-mst-input` (Enter hoặc nút `copy.source.ecus.addMst` để thêm); dùng `parseMstList` của `settings/mstListCodec.ts`. Mặc định lấy `config.includeTaxCodes` (khi load status) qua `dispatch({ type: 'ECUS_DEFAULTS_LOADED', includeTaxCodes })`.
- `connection.state !== 'ready'` → nút "Kiểm tra dữ liệu" vẫn bật (server trả lỗi rõ ràng) nhưng hiện cảnh báo `copy.source.ecus.connectionWarning` + link `onOpenSettings`.

#### `importWizard/ImportReviewStep.tsx`, `ImportPreviewSummary.tsx`, `ImportIssuesList.tsx`, `ImportPreviewTable.tsx`

```ts
export interface ImportReviewStepProps { preview: ImportPreview; filter: ReviewFilter; onFilterChange: (f: ReviewFilter) => void; headingRef: Ref<HTMLHeadingElement>; }
export interface ImportPreviewSummaryProps { summary: ImportPreviewSummary; mode: 'preview' | 'result'; result?: ImportCommitResult; }
export interface ImportIssuesListProps { issues: ImportPreviewIssue[]; invalidCount: number; truncated: boolean; fileName?: string; }
export interface ImportPreviewTableProps { rows: ImportPreviewRow[]; filter: ReviewFilter; pageSize?: number /* mặc định 50 */; }
```
- `ImportPreviewSummary` (mode `preview`): 6 thẻ theo thứ tự `received, toInsert, toUpdate, unchanged, reviewLocked, invalid`, grid `grid-cols-2 md:grid-cols-3 lg:grid-cols-6`; `filteredByTaxCode > 0` → dòng meta `copy.review.filteredByTaxCode`. Mode `result`: 4 thẻ `imported, updated, skipped, reviewLocked` lấy từ `result`.
- `ImportIssuesList`: `invalidCount === 0` → không render. Ngược lại `ImportErrorSummary` tone warning, tiêu đề `copy.review.issuesTitle`, liệt kê tối đa 5 issue đầu, nút `FileDown` `copy.review.downloadIssues` xuất CSV (`buildIssuesCsv(issues)` trong `importWorkspaceFormat.ts`, BOM UTF-8, cột `Dòng,Mã lỗi,Mô tả`, tên file `loi-nhap-${yyyyMMdd-HHmm}.csv`). `truncated` → thêm `copy.review.issuesTruncated`.
- Lọc: `ToggleGroup type="single"` (`@/components/ui/toggle-group`) 5 giá trị `all|insert|update|unchanged|locked`, nhãn kèm số đếm từ `summary`.
- `ImportPreviewTable`: `Table` shadcn trong `<div className="overflow-x-auto">`, `<caption className="sr-only">`; cột: Trạng thái (`ImportStatusBadge` theo `action`), Số tờ khai (`so_tk_full || so_tk`, mono), Nhánh, Ngày ĐK (`formatDisplayDate`), MST (mono), Công ty, Loại hình, Trường thay đổi (`changedFields` map qua `copy.fieldLabels`, tối đa 3 + "+n"). Phân trang client 50 dòng/trang bằng `@/components/ui/pagination`. Bảng rỗng sau lọc → `copy.review.filterEmpty`.
- Test: `tests/importWizard.review.test.tsx`.

#### `importWizard/ImportConfirmStep.tsx`, `ImportCommitDialog.tsx`

```ts
export interface ImportConfirmStepProps {
  state: ImportWizardState; dispatch: Dispatch<ImportWizardEvent>; headingRef: Ref<HTMLHeadingElement>;
}
export interface ImportCommitDialogProps {
  open: boolean; source: ImportSourceKind; summary: ImportPreviewSummary;
  onConfirm: () => void; onCancel: () => void; pending: boolean;
}
```
- Tóm tắt theo `copy.confirm.summaryLine`. Tùy chọn: `Checkbox` id `opt-auto-assign` nhãn `copy.confirm.autoAssign` (chỉ nguồn `file`; mặc định `true` như hiện tại `useDataImporterContainerProps.js:124`); đổi → `dispatch({ type: 'OPTIONS_CHANGED', options: { autoAssignStaff } })` (reducer chuyển `validating` để kiểm tra lại). `Textarea` id `opt-reason` maxLength 200, nhãn `copy.confirm.reasonLabel`.
- Nút chính `copy.confirm.start` → `dispatch({ type: 'OPEN_CONFIRM_DIALOG' })`.
- `ImportCommitDialog` dùng `AlertDialog` (`@/components/ui/alert-dialog`): title `copy.dialog.title`, description `copy.dialog.description`, `AlertDialogCancel` `copy.dialog.cancel`, `AlertDialogAction` `copy.dialog.confirm`. `pending` → disable 2 nút.

#### `importWizard/ImportProgressStep.tsx`, `ImportResultPanel.tsx`

```ts
export interface ImportProgressStepProps {
  source: ImportSourceKind; job: ImportWizardState['job']; startedAt: number; rowCount: number;
  onRunInBackground: () => void; headingRef: Ref<HTMLHeadingElement>;
}
export interface ImportResultPanelProps {
  status: 'done' | 'failed'; source: ImportSourceKind; result: ImportCommitResult | null; error: ImportUiError | null;
  onOpenList: () => void; onReset: () => void; onRetry: () => void; onBackToReview: () => void; headingRef: Ref<HTMLHeadingElement>;
}
```
- Thời gian đã chạy: `useElapsed(startedAt)` (interval 1s, deps `[startedAt]`; `startedAt` là số cố định trong state). Định dạng `mm:ss`.
- `job.progress` là số trong [0,1] → `role="progressbar" aria-valuenow={Math.round(p*100)}`; không có → thanh indeterminate (`aria-valuetext={copy.progress.indeterminate}`, không `aria-valuenow`).
- Nhãn bước: `copy.progress.steps[job.step]` với `step ∈ connecting|querying|processing|completed`, fallback `copy.progress.running`.
- `ImportResultPanel` `done` → `ImportPreviewSummary mode="result"` + meta lô + nút `ListChecks` `copy.result.openList`, `RotateCcw` `copy.result.importAnother`. `failed` → `ImportErrorSummary` + nút `RefreshCw` `copy.result.retry`, `ChevronLeft` `copy.result.backToReview` (ẩn khi `error.code === 'preview_stale'`, thay bằng `copy.result.recheck`), `RotateCcw`.

#### `importWizard/ImportWizardFooter.tsx`

```ts
export interface ImportWizardFooterProps {
  backLabel?: string; onBack?: () => void; backDisabled?: boolean;
  primaryLabel?: string; primaryIcon?: LucideIcon; onPrimary?: () => void;
  primaryDisabled?: boolean; primaryBusy?: boolean; primaryDescribedBy?: string;
}
```
- `className="sticky bottom-0 z-10 -mx-4 flex flex-col-reverse gap-2 border-t border-ds-border-subtle bg-ds-surface-card px-4 py-3 sm:static sm:mx-0 sm:flex-row sm:justify-between sm:border-0 sm:bg-transparent sm:px-0"`.
- `primaryBusy` → icon `LoaderCircle motion-safe:animate-spin`, `aria-busy="true"`, nút disabled.

#### `importWizard/excelImportParsing.ts`

```ts
export interface ParsedWorkbook { fileName: string; fileSize: number; sheetName: string; sheetRows: Record<string, unknown>[]; }
export function validateImportFile(file: { name: string; size: number }): ImportUiError | null;
export async function readImportWorkbook(file: File, deps?: { parse?: (buf: ArrayBuffer) => Promise<{ sheetName: string; rows: unknown[] }> }): Promise<ParsedWorkbook>;
export function mapSheetRows(sheetRows: Record<string, unknown>[], opts: { autoAssignStaff: boolean }): MappedImportRow[];
```
- `validateImportFile`: đuôi không thuộc `ACCEPTED_IMPORT_EXTENSIONS` → `{ stage:'parse', code:'file_type', message: copy.errors.fileType }`; `size > MAX_IMPORT_FILE_SIZE_BYTES` (5MB, `dataImporterConfig.js:210`) → `file_too_large`; `size === 0` → `file_empty`.
- `readImportWorkbook`: `file.arrayBuffer()` → `parseDataImporterWorkbook(buffer, { xlsx, xlsxLoader })` (`src/components/dataImporter/dataImporterWorkbookParser.js:97-100`). Không có sheet → `no_sheet`; 0 dòng → `no_rows`; `> MAX_IMPORT_ROWS` (5000, `dataImporterConfig.js:211`) → `too_many_rows`.
- `mapSheetRows`: tái dùng đúng pipeline hiện tại `useDataImporterImportFlow.js:168-193`: `loadRules()`, `detectDateOrder(rows)` (`src/lib/importer.js:215`), `getTeamRoster()`, `mapMemberNamesToTeams`, `mapHQAgenciesByMST`, `mapRow(row, {autoAssignStaff, rules, licenseExcludes, preferMonthFirst, memberMap, agencyMap})` (`src/lib/importer.js:291`), `ensureLicenseFields` (`src/components/dataImporter/dataImporterLicenseUtils.js:18`). Khác biệt có chủ đích: **không** chặn cả file khi có dòng sai ngày và **không** lọc bỏ dòng thiếu `so_tk`/`date`; mọi dòng được gửi lên server kèm `source_row_number = index + 2` (dòng 1 là header) để server báo lỗi theo số dòng Excel.
- Test: `tests/importWorkspace.excelParsing.test.tsx`.

#### `importWizard/importTemplate.ts`

```ts
export const IMPORT_TEMPLATE_HEADERS = ['Số tờ khai','Nhánh','Ngày đăng ký','Mã HQ','Loại hình','Mục hàng','MST','Công ty','Đại lý HQ','Số dòng C/O','Số lượng GP'] as const;
export async function downloadImportTemplate(): Promise<void>; // file "mau-nhap-to-khai.xlsx", sheet "To khai", 1 dòng header + 1 dòng ví dụ
```
- Dùng `xlsx` (`package.json:128`) nạp lazy (`await import('xlsx')`). Dòng ví dụ: `['10512345678','1','07/05/2026','01PR','A11','5','0101234567','Công ty mẫu','','0','2']`.
- Test bắt buộc: với mỗi header, `mapRow` của `src/lib/importer.js` ánh xạ đúng field (`so_tk, nhanh, date, ma_hq, loai_hinh, num_items, mst, cong_ty, agency, co_line_count`, số GP qua `DIRECT_LICENSE_COUNT_FIELDS` `src/lib/rules.js:1131-1134`). Header nào không ánh xạ được thì bỏ khỏi mẫu.

#### `importWizard/useImportJobPoller.ts`

```ts
export interface ImportJobPollerOptions {
  readJob: (jobId: string, signal: AbortSignal) => Promise<ImportJob>;
  onUpdate: (job: ImportJob) => void; onTerminal: (job: ImportJob) => void; onGiveUp: (error: ImportUiError) => void;
  now?: () => number; schedule?: (attempt: number, elapsedMs: number) => number;
}
export function nextPollDelay(elapsedMs: number): number; // thuần
export function useImportJobPoller(opts: ImportJobPollerOptions): { start: (jobId: string, startedAt: number) => void; stop: () => void; polling: boolean };
```
- Lịch poll (Đã chốt): lần đầu sau 1000ms; `elapsed < 30s` → 2000ms; `< 5 phút` → 5000ms; còn lại 10000ms. Dùng `setTimeout` nối tiếp (không `setInterval`).
- Lỗi mạng/5xx: thử lại sau 2000, 4000, 8000ms; quá 3 lần liên tiếp → `onGiveUp({ stage:'poll', code:'poll_failed', message: copy.errors.pollFailed })`. Thành công một lần reset bộ đếm.
- 404 → `onGiveUp({ stage:'poll', code:'job_not_found', message: copy.errors.jobNotFound })` ngay.
- Dừng khi `job.status ∈ {completed, failed}` → `onTerminal`.
- Tạm dừng khi `document.visibilityState === 'hidden'` và tiếp tục ngay khi `visible` (sự kiện `visibilitychange`).
- Unmount → abort request đang chạy + clear timeout.
- Test: `tests/importWorkspace.jobPoller.test.tsx` (fake timers, Property 5).

#### `importWizard/useImportWizardEffects.ts`

```ts
export function useImportWizardEffects(state: ImportWizardState, dispatch: Dispatch<ImportWizardEvent>, deps: {
  api: ImportWorkspaceApi; onCommitted: () => Promise<void>; announce: (msg: string) => void;
}): { connection: EcusConnectionState; handleFileChosen: (file: File) => Promise<void> };
```
- Side effect theo `state.status` (bảng side-effect ở mục máy trạng thái). Mỗi request có `AbortController`; đổi trạng thái hoặc unmount → abort. Phản hồi tới sau khi đã abort bị bỏ qua (so `requestId` trong state).
- `background` + job: `backgroundOperationsStore.start({ id: jobId, kind: 'sync', label: copy.background.label })` (`src/lib/backgroundOperationsStore.ts:52`, `:159-161`); terminal → `complete(id, 'success' | 'error')` và toast.

#### `importWizard/activeImportJobStorage.ts`

```ts
export const ACTIVE_IMPORT_JOB_KEY = 'importWorkspace.activeJob.v1';
export interface ActiveImportJob { jobId: string; source: 'ecus'; startedAt: number; rowCount: number; }
export function saveActiveImportJob(job: ActiveImportJob): void;   // sessionStorage, try/catch
export function readActiveImportJob(): ActiveImportJob | null;     // JSON sai → xóa key, trả null
export function clearActiveImportJob(): void;
```
- Dùng `sessionStorage` (không dùng shared-sync storage). Wizard mount: có job → `dispatch({ type: 'RESUME_JOB', job })` và bắt đầu poll.

#### `importWorkspaceApi.ts`, `importApiErrors.ts`

```ts
export interface ImportWorkspaceApi {
  previewFile(body: { rows: FileImportRow[]; fileName: string; rowsLimit: number }, signal?: AbortSignal): Promise<ImportPreview>;
  commitFile(body: { rows: FileImportRow[]; fileName: string; reason?: string; previewHash: string }, signal?: AbortSignal): Promise<ImportCommitResult>;
  previewEcus(body: EcusPreviewBody, signal?: AbortSignal): Promise<ImportPreview>;
  commitEcus(body: EcusCommitBody, signal?: AbortSignal): Promise<ImportJob>;
  readJob(jobId: string, signal?: AbortSignal): Promise<ImportJob>;
  listJobs(query: { source: 'all' | 'ecus' | 'file'; status: 'all' | ImportJobStatus; limit: number }, signal?: AbortSignal): Promise<{ jobs: ImportJob[]; scope: 'all' | 'own' }>;
  readEcusConfig(): Promise<EcusSyncConfig>; saveEcusConfig(config: Partial<EcusSyncConfig>, preservePassword: boolean): Promise<EcusSyncConfig>;
  readEcusStatus(): Promise<EcusStatus>;
  readCoCodes(): Promise<CoCodeConfig>; saveCoCodes(config: Pick<CoCodeConfig, 'whitelist' | 'blacklist'>): Promise<CoCodeConfig>;
  readCoDiscrepancy(): Promise<CoDiscrepancyPayload>; saveCoDiscrepancyConfig(config: CoDiscrepancyConfig): Promise<CoDiscrepancyConfig>;
  runCoDiscrepancy(range?: { from: string; to: string }): Promise<Record<string, unknown>>;
  readAlertConfig(): Promise<DeclarationAlertConfig>; saveAlertConfig(config: DeclarationAlertConfig): Promise<{ config: DeclarationAlertConfig }>;
}
export function createImportWorkspaceApi(fetchFn = fetchWithAuth): ImportWorkspaceApi;
export class ImportApiError extends Error { status: number; code: string; details?: unknown; }
export async function toImportApiError(response: Response | null, cause?: unknown): Promise<ImportApiError>;
export function messageForImportError(status: number, code: string, serverMessage?: string): string;
```
- `fetchWithAuth` từ `@/auth/localAuth` (dùng như `src/hooks/useEcusSyncTab.ts:26`). Mọi request JSON: `method`, `headers: {'Content-Type':'application/json'}`, `credentials:'include'`, `cache:'no-store'` cho GET.
- `toImportApiError`: đọc JSON an toàn; `code = body?.error?.code ?? ''`; ưu tiên `messageForImportError` theo bảng lỗi ở mục Error Handling; message server tiếng Việt (bắt đầu không phải `Request body`) được giữ nguyên cho 403/409.
- Hàm chuyển hàng: `toFileImportRow` tái dùng từ `src/components/dataImporter/dataImporterFileCommit.js:25`, thêm field `source_row_number`.
- Test: `tests/importWorkspace.api.test.tsx` (URL/method/body từng hàm, ánh xạ lỗi, Property 7).

#### `ImportLiveRegion.tsx`

```ts
export function ImportAnnouncerProvider({ children }: { children: ReactNode }): JSX.Element;
export function useImportAnnouncer(): { announce: (message: string) => void };
```
- Một `<div role="status" aria-live="polite" aria-atomic="true" className="sr-only">` duy nhất cho cả trang. `announce` xóa nội dung rồi set lại sau 50ms để đọc lại cùng câu.

#### `ImportStatusBadge.tsx`, `ImportErrorSummary.tsx`

```ts
export type ImportBadgeTone = 'success' | 'warning' | 'destructive' | 'info' | 'neutral';
export interface ImportStatusBadgeProps { tone: ImportBadgeTone; icon: LucideIcon; label: string; }
export interface ImportErrorSummaryProps {
  tone: 'destructive' | 'warning'; title: string; items: Array<{ message: string; href?: string }>;
  autoFocus?: boolean; actions?: ReactNode;
}
```
- Badge: `inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium` + màu theo bảng trạng thái.
- Error summary: `<div role="alert" tabIndex={-1}>`, `autoFocus` → focus khi mount; `href="#field-id"` để nhảy tới trường lỗi.

#### `history/ImportHistoryTab.tsx`, `history/ImportHistoryTable.tsx`, `history/useImportHistory.ts`

```ts
export interface ImportHistoryTabProps { access: ImportWorkspaceAccess; onStartImport: () => void; }
export interface ImportHistoryTableProps { jobs: ImportJob[]; }
export function useImportHistory(api: ImportWorkspaceApi, filters: HistoryFilters): {
  jobs: ImportJob[]; scope: 'all' | 'own'; loading: boolean; error: ImportUiError | null; lastLoadedAt: number | null; reload: () => void;
};
export interface HistoryFilters { source: 'all' | 'ecus' | 'file'; status: 'all' | 'running' | 'completed' | 'failed'; }
```
- Bộ lọc lưu ở query `historySource`, `historyStatus` (cùng cơ chế `replaceState`). `status: 'running'` gửi lên server là `queued` và `running` (server nhận `status=active`, xem API).
- Poll: khi có job `queued|running` và trang `visible` → reload mỗi 5000ms; không có → không poll. Nút `copy.history.refresh`.
- Bảng desktop (`hidden md:block`), danh sách thẻ mobile (`md:hidden`). Lỗi job hiển thị ở hàng phụ `colSpan` đủ cột, `text-ds-destructive text-xs`.
- `scope === 'own'` → meta `copy.history.scopeOwn`.
- Test: `tests/importWorkspace.history.test.tsx`.

#### `settings/ImportSettingsTab.tsx` và các form

```ts
export interface ImportSettingsTabProps { access: ImportWorkspaceAccess; api: ImportWorkspaceApi; }
export function useSettingsForm<T>(load: () => Promise<T>, save: (draft: T) => Promise<T>): {
  initial: T | null; draft: T | null; setDraft: (updater: (prev: T) => T) => void;
  dirty: boolean; loading: boolean; saving: boolean; error: ImportUiError | null;
  fieldErrors: Record<string, string>; setFieldErrors: (e: Record<string, string>) => void;
  submit: () => Promise<boolean>; reset: () => void;
};
```
- `ImportSettingsTab`: danh sách section theo quyền (`connection`, `filters`, `coCodes`, `coMonitor` cần `canManageSources`; `alerts` cần `canManageAlerts`); query `importSection`. Đổi section hoặc rời tab khi form `dirty` → `useUnsavedChangesGuard({ dirty, message: copy.settings.unsavedConfirm })` (`guardNavigation`).
- `useSettingsForm`: `dirty = JSON.stringify(initial) !== JSON.stringify(draft)`; `submit` thành công → `initial = draft = kết quả server`, toast `copy.settings.saved`; lỗi → `error`, giữ `draft`.
- `mstListCodec.ts`: `parseMstList(text: string): { values: string[]; invalid: string[] }` (tách theo `/[\s,;]+/`, bỏ ký tự `-`, giữ chuỗi khớp `^\d{10}(\d{3})?$`, bỏ trùng, giữ thứ tự xuất hiện); `formatMstList(values: string[]): string` (nối `\n`).
- Trường từng form ở mục "Data Models → Form cấu hình nguồn".
- Test: `tests/importWorkspace.settings.test.tsx`, `tests/importWorkspace.mstListCodec.test.tsx` (Property 8).

#### `importWorkspaceCopy.ts`, `importWorkspaceFormat.ts`

```ts
export const IMPORT_COPY = { /* cây key theo bảng copy deck */ } as const;
export function formatCopy(template: string, vars: Record<string, string | number>): string; // thay {name}; số → toLocaleString('vi-VN')
export function formatCount(n: number): string;          // toLocaleString('vi-VN')
export function formatBytes(n: number): string;          // "1,2 MB" / "850 KB"
export function formatDateTime(iso: string | null): string; // "HH:mm dd/MM/yyyy", null → "—"
export function formatDuration(ms: number): string;      // "mm:ss" hoặc "h:mm:ss"
export function buildIssuesCsv(issues: ImportPreviewIssue[]): string;
```
- Test: `tests/importWorkspace.copy.test.tsx` (mọi key copy deck tồn tại, không chuỗi rỗng, không chứa "Import", "Upsert", "Ghi đè", "Preview", "Sync" — trừ bảng thuật ngữ).

### Thành phần tái sử dụng (không đổi API)

| Thành phần | Đường dẫn | Dùng ở |
|---|---|---|
| `PageLayout` | `src/components/layout/PageLayout.tsx:39` | `DataImporter.tsx` |
| `PermissionBanner`, `EmptyState`, `BulkActionBar` | `src/components/designSystem/primitives.jsx:16-19` | Trang, tab rỗng, danh sách |
| `SectionHeader`, `SectionSurface` | `src/components/designSystem/shellPrimitives.tsx:1-6` | Mọi khối nội dung |
| shadcn `Tabs`, `Button`, `Input`, `Label`, `Checkbox`, `Switch`, `RadioGroup`, `Select`, `Textarea`, `Table`, `ToggleGroup`, `AlertDialog`, `Pagination`, `Tooltip` | `src/components/ui/*.tsx` | |
| `useUnsavedChangesGuard` | `src/hooks/useUnsavedChangesGuard.ts:142` | Wizard, settings |
| `backgroundOperationsStore` | `src/lib/backgroundOperationsStore.ts:159` | Chạy nền |
| `DataImporterListControlsPanel`, `DataImporterResultsPanel`, `DataImporterSummaryCards`, các dialog | `src/components/dataImporter/` | Tab Danh sách |

## Máy trạng thái wizard

### Kiểu dữ liệu (`importWizard/importWizardMachine.ts`)

```ts
export type ImportSourceKind = 'file' | 'ecus';
export type WizardStatus =
  | 'idle'          // Bước 1: chưa đủ điều kiện kiểm tra
  | 'parsing'       // Bước 1: đang đọc file Excel
  | 'sourceReady'   // Bước 1: đủ điều kiện, nút "Kiểm tra dữ liệu" bật
  | 'validating'    // đang gọi dry-run (Bước 1 hoặc Bước 3 tùy revalidateTarget)
  | 'review'        // Bước 2
  | 'confirm'       // Bước 3
  | 'confirmDialog' // Bước 3 + AlertDialog mở
  | 'committing'    // Bước 4: đang ghi / đang theo dõi job
  | 'done'          // Bước 4: thành công
  | 'failed';       // Bước 4: lỗi khi ghi
export type ReviewFilter = 'all' | 'insert' | 'update' | 'unchanged' | 'locked';

export interface ImportWizardState {
  status: WizardStatus;
  source: ImportSourceKind | null;
  file: null | { fileName: string; fileSize: number; sheetName: string; sheetRows: Record<string, unknown>[]; rows: MappedImportRow[] };
  ecus: { from: string; to: string; includeTaxCodes: string[] };   // 'YYYY-MM-DD'
  ecusTouched: boolean;
  options: { autoAssignStaff: boolean; reason: string };
  preview: ImportPreview | null;
  revalidateTarget: 'review' | 'confirm';
  reviewFilter: ReviewFilter;
  requestId: number;                       // tăng khi bắt đầu/hủy request; phản hồi lệch id bị bỏ qua
  job: null | { id: string; status: ImportJobStatus; step?: string; progress?: number };
  startedAt: number | null;                // epoch ms, đặt một lần lúc COMMIT_START / RESUME_JOB
  runInBackground: boolean;
  result: ImportCommitResult | null;
  error: ImportUiError | null;
  fieldErrors: Partial<Record<'from' | 'to' | 'includeTaxCodes', string>>;
}
export interface ImportUiError { stage: 'parse' | 'preview' | 'commit' | 'poll'; status?: number; code: string; message: string; }
```

`createInitialWizardState(access, now = new Date())`:
- `source = access.canUploadFile ? 'file' : access.canSyncEcus ? 'ecus' : null`.
- `ecus = { from: toYmd(addDays(startOfDay(now), -6)), to: toYmd(startOfDay(now)), includeTaxCodes: [] }` (7 ngày tính cả hôm nay, giờ địa phương).
- `options = { autoAssignStaff: true, reason: '' }`; `status = 'idle'`, còn lại null/false/0/`'all'`/`'review'`/`{}`. Với `source === 'ecus'` và khoảng ngày mặc định hợp lệ → `status = 'sourceReady'`.

### Hàm suy diễn và guard

| Hàm | Định nghĩa |
|---|---|
| `stepOf(s)` | `idle, parsing, sourceReady` → 1; `validating` → `s.revalidateTarget === 'confirm' ? 3 : 1`; `review` → 2; `confirm, confirmDialog` → 3; `committing, done, failed` → 4 |
| `hasWork(p)` | `p !== null && p.summary.toInsert + p.summary.toUpdate > 0` |
| `validateEcusParams(e, today)` | lỗi `from`: trống → `copy.errors.dateRequired`; lỗi `to`: trống → `dateRequired`; `from > to` → `copy.errors.dateOrder` (gán vào `to`); `to > today` → `copy.errors.dateFuture`; số ngày `> 31` → `copy.errors.dateRangeTooLong` (gán vào `from`) |
| `isSourceReady(s)` | `file`: `s.file !== null && s.file.rows.length > 0`; `ecus`: `Object.keys(validateEcusParams(s.ecus)).length === 0` |
| `isWizardBusy(s)` | `s.status ∈ {parsing, validating}` hoặc (`s.status === 'committing' && !s.runInBackground`) |
| `canGoBack(s)` | `s.status ∈ {review, confirm}` hoặc (`s.status === 'failed' && s.error?.code !== 'preview_stale'`) |

### Bảng chuyển trạng thái

| Event | Trạng thái nguồn | Guard | Trạng thái đích | Cập nhật khác |
|---|---|---|---|---|
| `SELECT_SOURCE {source}` | `idle`, `sourceReady` | nguồn có quyền | `isSourceReady ? sourceReady : idle` | `preview = null`, `error = null` |
| `FILE_PARSE_STARTED` | `idle`, `sourceReady` | `source === 'file'` | `parsing` | `requestId++`, `error = null` |
| `FILE_PARSED {requestId, workbook, rows}` | `parsing` | `requestId` khớp; `rows.length > 0` | `sourceReady` | `file = {...workbook, rows}` |
| `FILE_REJECTED {requestId, error}` | `parsing`, `idle`, `sourceReady` | `requestId` khớp (khi có) | `idle` | `file = null`, `error` |
| `CLEAR_FILE` | `idle`, `sourceReady` | — | `idle` | `file = null`, `error = null`, `preview = null` |
| `ECUS_DEFAULTS_LOADED {includeTaxCodes}` | bất kỳ | `!ecusTouched` | giữ | `ecus.includeTaxCodes = includeTaxCodes` |
| `ECUS_PARAMS_CHANGED {patch}` | `idle`, `sourceReady` | `source === 'ecus'` | `isSourceReady ? sourceReady : idle` | `ecus` merge, `ecusTouched = true`, `fieldErrors = validateEcusParams(...)` |
| `SUBMIT_SOURCE` | `sourceReady` | — | `validating` | `revalidateTarget = 'review'`, `requestId++`, `error = null` |
| `PREVIEW_SUCCEEDED {requestId, preview, rows?}` | `validating` | `requestId` khớp | `revalidateTarget` | `preview`, `reviewFilter = 'all'`; `rows` có → `file.rows = rows` |
| `PREVIEW_FAILED {requestId, error}` | `validating` | `requestId` khớp | `revalidateTarget === 'confirm' ? 'confirm' : 'sourceReady'` | `error` |
| `CANCEL_PREVIEW` | `validating` | — | như `PREVIEW_FAILED` | `requestId++`, `error = null` |
| `SET_REVIEW_FILTER {filter}` | `review` | — | `review` | `reviewFilter` |
| `GO_CONFIRM` | `review` | `hasWork(preview)` | `confirm` | — |
| `BACK` | `review` | — | `sourceReady` | `preview = null` |
| `BACK` | `confirm` | — | `review` | — |
| `BACK` | `failed` | `error.code !== 'preview_stale'` | `confirm` | `error = null` |
| `OPTIONS_CHANGED {options}` | `confirm` | — | nếu `source === 'file'` và `autoAssignStaff` đổi: `validating`; ngược lại `confirm` | `options` merge; khi `validating`: `revalidateTarget = 'confirm'`, `requestId++` |
| `OPEN_CONFIRM_DIALOG` | `confirm` | `hasWork(preview)` | `confirmDialog` | — |
| `CLOSE_CONFIRM_DIALOG` | `confirmDialog` | — | `confirm` | — |
| `COMMIT_START {now}` | `confirmDialog` | `hasWork(preview)` | `committing` | `startedAt = now`, `requestId++`, `job = null`, `result = null`, `error = null`, `runInBackground = false` |
| `COMMIT_JOB_CREATED {requestId, job}` | `committing` | `source === 'ecus'`, `requestId` khớp | `committing` | `job` |
| `JOB_UPDATED {job}` | `committing` | `job.id === state.job?.id` | `committing` | `job` (status/step/progress) |
| `COMMIT_SUCCEEDED {result}` | `committing` | — | `done` | `result` |
| `COMMIT_FAILED {error}` | `committing` | — | `failed` | `error` |
| `RUN_IN_BACKGROUND` | `committing` | `source === 'ecus' && job !== null` | `committing` | `runInBackground = true` |
| `RETRY` | `failed` | `error.code === 'preview_stale'` | `validating` | `revalidateTarget = 'review'`, `requestId++`, `error = null` |
| `RETRY` | `failed` | `error.stage === 'poll' && job !== null` | `committing` | `error = null` (poll lại cùng job) |
| `RETRY` | `failed` | các trường hợp còn lại | `committing` | như `COMMIT_START` (gửi lại commit) |
| `RESUME_JOB {job, now}` | `idle`, `sourceReady` | `access.canSyncEcus` | `committing` | `source = 'ecus'`, `job = {id, status:'running'}`, `startedAt = job.startedAt`, `runInBackground = true` |
| `RESET {now}` | mọi trạng thái trừ `committing`, `parsing`, `validating` | — | `createInitialWizardState(access, now)` với `source` giữ nguyên | — |

Event không có dòng tương ứng với trạng thái hiện tại → trả về **cùng tham chiếu state** (không đổi).

### Side-effect theo trạng thái (`importWizard/useImportWizardEffects.ts`)

| Khi vào | Điều kiện | Side-effect | Event phát ra |
|---|---|---|---|
| `parsing` | — | `validateImportFile` → `readImportWorkbook` → `mapSheetRows(sheetRows, options)` | `FILE_PARSED` / `FILE_REJECTED` |
| `validating` | `source === 'file'` | `rows = revalidateTarget === 'confirm' ? mapSheetRows(file.sheetRows, options) : file.rows`; `api.previewFile({ rows: rows.map(toFileImportPayloadRow), fileName, rowsLimit: 2000 })` | `PREVIEW_SUCCEEDED {rows}` / `PREVIEW_FAILED` |
| `validating` | `source === 'ecus'` | `api.previewEcus({ from, to, includeTaxCodes, rowsLimit: 2000 })` | `PREVIEW_SUCCEEDED` / `PREVIEW_FAILED` |
| `committing` | `file` | `api.commitFile({ rows, fileName, reason, previewHash })` | `COMMIT_SUCCEEDED` / `COMMIT_FAILED` |
| `committing` | `ecus`, `job === null` | `api.commitEcus({ from, to, includeTaxCodes, previewHash, fetchedTotal: preview.fetched, reason, async: true })` → `saveActiveImportJob` → `poller.start(job.id, startedAt)` | `COMMIT_JOB_CREATED` |
| `committing` | `ecus`, `job !== null` (sau `RESUME_JOB`/`RETRY` poll) | `poller.start(job.id, startedAt)` | `JOB_UPDATED` |
| poller `onTerminal` | `completed` | `clearActiveImportJob()` | `COMMIT_SUCCEEDED {result: job.result}` |
| poller `onTerminal` | `failed` | `clearActiveImportJob()` | `COMMIT_FAILED {error: {stage:'commit', code: job.error.code ?? 'job_failed', message: job.error.message}}` |
| poller `onGiveUp` | — | giữ `activeJob` trong sessionStorage | `COMMIT_FAILED {error}` |
| `done` | — | `await onCommitted()`; announce `copy.result.announceDone`; `toast.success(copy.toast.importDone, { prefix:false })`; `runInBackground` → `backgroundOperationsStore.complete(id, 'success')` | — |
| `failed` | — | announce `copy.result.announceFailed`; `runInBackground` → `toast.error(…)`, `complete(id,'error')` | — |
| `RUN_IN_BACKGROUND` | — | `backgroundOperationsStore.start({ id: job.id, kind: 'sync', label: copy.background.label })`; `toast.info(copy.toast.runningInBackground, { prefix:false })` | — |
| rời trạng thái bất kỳ | — | abort `AbortController` của request đang chạy | — |

`toFileImportPayloadRow(row) = { ...toFileImportRow(row), source_row_number: row.source_row_number }` (`toFileImportRow` ở `src/components/dataImporter/dataImporterFileCommit.js:25-49`).

### Reducer (pseudo-code)

```ts
export function importWizardReducer(state: ImportWizardState, event: ImportWizardEvent, access: ImportWorkspaceAccess): ImportWizardState {
  switch (event.type) {
    case 'SELECT_SOURCE':
      if (!['idle', 'sourceReady'].includes(state.status)) return state;
      if (event.source === 'file' && !access.canUploadFile) return state;
      if (event.source === 'ecus' && !access.canSyncEcus) return state;
      return withReadiness({ ...state, source: event.source, preview: null, error: null });
    case 'FILE_PARSE_STARTED':
      if (state.source !== 'file' || !['idle', 'sourceReady'].includes(state.status)) return state;
      return { ...state, status: 'parsing', requestId: state.requestId + 1, error: null };
    case 'FILE_PARSED':
      if (state.status !== 'parsing' || event.requestId !== state.requestId) return state;
      return { ...state, status: event.rows.length > 0 ? 'sourceReady' : 'idle', file: { ...event.workbook, rows: event.rows } };
    case 'SUBMIT_SOURCE':
      if (state.status !== 'sourceReady') return state;
      return { ...state, status: 'validating', revalidateTarget: 'review', requestId: state.requestId + 1, error: null };
    case 'PREVIEW_SUCCEEDED':
      if (state.status !== 'validating' || event.requestId !== state.requestId) return state;
      return { ...state, status: state.revalidateTarget, preview: event.preview, reviewFilter: 'all',
               file: event.rows && state.file ? { ...state.file, rows: event.rows } : state.file };
    case 'GO_CONFIRM':
      return state.status === 'review' && hasWork(state.preview) ? { ...state, status: 'confirm' } : state;
    case 'COMMIT_START':
      if (state.status !== 'confirmDialog' || !hasWork(state.preview)) return state;
      return { ...state, status: 'committing', startedAt: event.now, requestId: state.requestId + 1,
               job: null, result: null, error: null, runInBackground: false };
    // …các event còn lại đúng theo bảng chuyển trạng thái
    default:
      return state;
  }
}
// withReadiness(s) = { ...s, status: isSourceReady(s) ? 'sourceReady' : 'idle', fieldErrors: s.source === 'ecus' ? validateEcusParams(s.ecus, today()) : {} }
```

`useReducer` cần `access` → `useReducer((s, e) => importWizardReducer(s, e, access), access, createInitialWizardState)`; `today()` đưa vào event (`now`) để reducer thuần (ECUS_PARAMS_CHANGED mang `today: string`).

### Quay lại, đổi nguồn, reset

- Quay lại từ Bước 2 xóa `preview` nhưng giữ file/khoảng ngày; người dùng bấm "Kiểm tra dữ liệu" lại để có số liệu mới.
- Quay lại từ Bước 3 giữ `preview` và `options`.
- Đổi nguồn chỉ được ở Bước 1. Dữ liệu của nguồn kia được giữ trong state (chuyển lại không mất), `preview` bị xóa.
- Trong `parsing`, `validating`, `committing` nút Quay lại bị disable; `validating` có nút "Hủy kiểm tra" (`CANCEL_PREVIEW`).
- "Nhập lô khác" (`RESET`) giữ `source`, xóa file, preview, kết quả, đặt lại khoảng ngày 7 ngày.
- Rời tab Nhập dữ liệu (đổi tab con) không reset wizard (TabsContent `forceMount`).
- Đóng/tải lại trang khi `isWizardBusy` → hộp thoại `beforeunload` của trình duyệt (qua `useUnsavedChangesGuard`). Job ECUS đã tạo được khôi phục qua `sessionStorage`.

## Data Models

### Frontend (`importWorkspaceTypes.ts`)

```ts
export type ImportRowAction = 'insert' | 'update' | 'unchanged' | 'locked';
export interface ImportPreviewSummary {
  received: number;          // số dòng nhận (file: rows.length; ECUS: số dòng lấy được)
  toInsert: number; toUpdate: number; unchanged: number; reviewLocked: number;
  invalid: number; filteredByTaxCode: number;
}
export interface ImportPreviewRow {
  key: string; so_tk: string; so_tk_full?: string; nhanh: string; date: string; mst: string;
  cong_ty?: string; loai_hinh?: string; num_items?: number; source_row_number?: number;
  status: 'new' | 'existing'; locked: boolean; changedFields: string[]; action: ImportRowAction;
}
export interface ImportPreviewIssue { rowNumber: number | null; code: 'missing_so_tk' | 'invalid_date' | 'invalid_row'; message: string; }
export interface ImportPreview {
  source: 'file' | 'ecus'; summary: ImportPreviewSummary;
  rows: ImportPreviewRow[]; rowsTruncated: boolean; limited: boolean;
  issues: ImportPreviewIssue[]; issuesTruncated: boolean;
  fetched: number; range: { from: string; to: string }; previewHash: string;
}
export interface ImportCommitResult {
  fetched: number; imported: number; updated: number; skipped: number; reviewLocked: number;
  runAt: string; actor: string; reason: string; jobId?: string;
}
export type ImportJobStatus = 'queued' | 'running' | 'completed' | 'failed';
export interface ImportJob {
  id: string; source: 'ecus' | 'file'; status: ImportJobStatus; actor: string; reason: string;
  fileName: string | null; rowCount: number | null; from: string; to: string;
  includeTaxCodes: string[]; excludeTaxCodes: string[];
  createdAt: string; updatedAt: string; startedAt: string | null; finishedAt: string | null;
  step?: string; progress?: number; result: ImportCommitResult | null;
  error: { message: string; code?: string; number?: number } | null;
}
export type MappedImportRow = Record<string, unknown> & { so_tk?: string; date?: string; source_row_number: number };
```

### Server — thay đổi kiểu

| File | Thay đổi |
|---|---|
| `server-v4/src/modules/declarations/declarationsImportService.ts:48-61` | `DeclarationsImportPreviewRow` thêm `action: 'insert' \| 'update' \| 'unchanged' \| 'locked'`. `DeclarationsImportPreviewResponse` thêm `source`, `summary`, `issues`, `issuesTruncated`, `rowsTruncated` (giữ `rows`, `limited`, `fetched`, `range`, `previewHash`). |
| `declarationsImportService.ts:82-91` (`ImportPlan`) | Thêm `invalid`, `filteredByTaxCode`, `unchanged`, `issues: ImportPlanIssue[]`. Giữ `skipped = invalid + filteredByTaxCode + unchanged` để response commit không đổi nghĩa. |
| File mới `server-v4/src/modules/declarations/declarationsImportPlan.ts` | Chuyển thân `buildImportPlan` (`declarationsImportService.ts:240-329`) sang `buildDeclarationImportPlan(deps, payload)`; `DeclarationsImportService.buildImportPlan` thành hàm ủy quyền 3 dòng (chữ ký không đổi). Bắt buộc vì `declarationsImportService.ts` đã 899 dòng (> 800). Thêm `describeInvalidImportRow(input, options): 'missing_so_tk' \| 'invalid_date' \| 'invalid_row'`. |
| File mới `server-v4/src/modules/declarations/declarationsImportPreviewPayload.ts` | `toImportPreviewPayload(plan, { source, fetched, limited, range, rawRows, rowsLimit })`: tính `action`, sắp xếp ổn định theo thứ tự `update, insert, locked, unchanged`, cắt `rowsLimit` (mặc định 5000), cắt `issues` 1000, tính `previewHash = computeRawRowsHash(rawRows)` (chuyển hàm từ `declarationsImportService.ts:885-889` sang file này và export). |
| `server-v4/src/modules/declarations/declarationsImportJobService.ts:19-41` | `DeclarationsImportJobRecord` thêm `source: 'ecus' \| 'file'`, `fileName: string \| null`, `rowCount: number \| null`. `createCommitJob` đặt `source: 'ecus'`. Thêm `recordFileImportJob(...)` và `listJobsForActor(actor, filters)`. |
| `server-v4/src/modules/declarations/postgresDeclarationsImportJobStore.ts` | Migration idempotent trong `initialize` (cạnh `ALTER TABLE ... ADD COLUMN IF NOT EXISTS step`, `:165-170`): `ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'ecus'`, `... ADD COLUMN IF NOT EXISTS file_name TEXT NULL`, `... ADD COLUMN IF NOT EXISTS row_count INTEGER NULL`. Thêm 3 cột vào `UPSERT_IMPORT_JOB_SQL` (`:57-82`), `READ_IMPORT_JOB_SQL`, `LIST_IMPORT_JOBS_SQL` (`:84-97`) và `normalizeImportJobRow` (`source` không hợp lệ → `'ecus'`). |
| `server-v4/src/modules/declarations/sqliteDeclarationsImportJobStore.ts` | Lưu JSON nên không đổi schema; `readJobsArray` chuẩn hóa `source ?? 'ecus'`, `fileName ?? null`, `rowCount ?? null`. |

`ImportPlanIssue = { rowNumber: number | null; code: 'missing_so_tk' | 'invalid_date' | 'invalid_row'; message: string }`. `rowNumber = Number(row.source_row_number)` nếu là số nguyên dương, ngược lại `index + 1`. Message: `missing_so_tk` → "Thiếu số tờ khai."; `invalid_date` → "Ngày tờ khai trống hoặc sai định dạng (dd/mm/yyyy)."; `invalid_row` → "Dòng không đọc được.".

### Server — store vòng đời tờ khai (mới)

File mới `server-v4/src/modules/declarations/declarationLifecycleStore.ts`:

```ts
export type DeclarationLifecycleTarget = { key: string; soTk: string; nhanh: string };
export type DeclarationLifecycleOutcome = { key: string; outcome: 'done' | 'not_found' | 'already' | 'review_locked' };
export interface DeclarationLifecycleStore {
  softDelete(targets: DeclarationLifecycleTarget[], actor: DeclarationActor, reason: string): Promise<DeclarationLifecycleOutcome[]>;
  restore(keys: string[], actor: DeclarationActor, reason: string): Promise<DeclarationLifecycleOutcome[]>;
  hardDelete(keys: string[], actor: DeclarationActor, reason: string): Promise<DeclarationLifecycleOutcome[]>;
  resolveDuplicates(groups: DuplicateResolutionGroup[], actor: DeclarationActor): Promise<DuplicateResolutionResult>;
  readDuplicateReviewMarks(): Promise<DuplicateReviewMarks>;
}
export type DuplicateReviewMarks = Record<string, { note: string; actor: string; updatedAt: string }>;
```

| Implementation | File mới | Cơ chế |
|---|---|---|
| PostgreSQL | `server-v4/src/modules/declarations/postgresDeclarationLifecycleStore.ts` | Mọi thao tác trong `withPgTransaction(pool, fn)`. Xóa mềm: `UPDATE declarations SET deleted_at = $3::timestamptz WHERE declaration_no = $1 AND branch_code = $2 AND deleted_at IS NULL` + `INSERT_DECLARATION_EVENT_SQL` (`postgresDeclarationsStore.ts:111-114`) với `event_type = 'delete.soft'`, payload `{ key, so_tk, nhanh, mst, ten_dn, type: 'soft', reason }`. Khôi phục: `UPDATE ... SET deleted_at = NULL ... AND deleted_at IS NOT NULL` + event `restore`. Xóa vĩnh viễn: `DELETE FROM declaration_license_codes WHERE declaration_id = $1`, `DELETE FROM declarations WHERE id = $1` + event `delete.hard`. Dấu xử lý trùng: config document key `duplicate_review_marks_v1` qua `READ_CONFIG_DOCUMENT_SQL` / `UPSERT_CONFIG_DOCUMENT_SQL` sẵn có. |
| SQLite | `server-v4/src/modules/declarations/sqliteDeclarationLifecycleStore.ts` | Một `database.transaction`. Đọc/ghi mảng hàng và `DECLARATION_DELETE_LOG_STORAGE_KEY` giống `sqliteDeclarationsStore.ts:290-320`; cập nhật bảng canonical bằng `upsertCanonicalSqliteDeclarationRows` (`sqliteDeclarationRowsTable.ts`). Các helper private cần dùng (`readRows`, `readStoredArray`, ghi kv) tách thành hàm export trong `server-v4/src/modules/declarations/sqliteDeclarationStorageHelpers.ts` (không đổi hành vi). |
| Noop | `createNoopDeclarationLifecycleStore()` trong `declarationLifecycleStore.ts` | Ném `DeclarationsHttpError(503, 'lifecycle_unavailable', 'Chức năng xoá/khôi phục tờ khai chưa sẵn sàng trên máy chủ này.')` |

`withPgTransaction(pool, fn)` (file mới `server-v4/src/persistence/postgresTransaction.ts`): `const client = await pool.connect(); try { await client.query('BEGIN'); const r = await fn(client); await client.query('COMMIT'); return r; } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }`. Nếu `typeof pool.connect !== 'function'` (fake pool trong test) → chạy `fn(pool)` với `BEGIN/COMMIT/ROLLBACK` trên `pool` như cũ.

Wiring: `server-v4/src/persistence/runtimePersistence.ts:103-110` tạo `declarationLifecycleStore` cạnh `declarationsStore`; `build-v4-app.ts:308` truyền `{ ..., jobStore, lifecycleStore: persistence.declarationLifecycleStore }`; `declarationsRoutes.ts:113-122` thêm option `lifecycleStore?: DeclarationLifecycleStore`.

Sửa transaction import (RV-28): `PoolLike` trong `postgresDeclarationsStore.ts:39` đổi thành `Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>`; `patchDeclaration` (`:186-230`), `commitImportedDeclarations` (`:239-283`), `markDeclarationsReviewed` (`:466-485`), `unmarkDeclarationsReviewed` (`:495-514`) chuyển sang `withPgTransaction`, các `this.pool.query` bên trong đổi thành `client.query`.

Danh sách đã xóa: `LIST_DELETED_DECLARATION_EVENTS_SQL` (`postgresDeclarationsStore.ts:143-150`) thêm điều kiện loại bản ghi đã khôi phục: `AND NOT EXISTS (SELECT 1 FROM declaration_events r WHERE r.declaration_id = declaration_events.declaration_id AND r.event_type = 'restore' AND r.occurred_at > declaration_events.occurred_at)`. SQLite: `restore` xóa entry khỏi delete log.

### Form cấu hình nguồn

| Form | Endpoint đọc/ghi | Trường (id input → field) | Validate |
|---|---|---|---|
| `EcusConnectionForm` | `GET/PUT /imports/ecus-config` | `ecus-server` → `connection.server` (bắt buộc); `ecus-port` → `connection.port` (1–65535, trống = không gửi); `ecus-database` → `connection.database` (bắt buộc); `ecus-user` → `connection.user` (bắt buộc); `ecus-password` → `connection.password` (type password, `autoComplete="new-password"`, không bao giờ điền sẵn); `ecus-timeout` → `connection.requestTimeout` (10–600, mặc định 120, theo `ecusSyncConfig.ts:63-65`); `ecus-encrypt` → `connection.options.encrypt`; `ecus-trust-cert` → `connection.options.trustServerCertificate` | Lưu: `{ config: { connection: {...} }, preservePassword: password === '' }`. Không gửi field `password` khi trống. |
| `EcusFilterScheduleForm` | `GET/PUT /imports/ecus-config` | `ecus-include-mst` → `includeTaxCodes` (textarea, `mstListCodec`); `ecus-exclude-mst` → `excludeTaxCodes`; `ecus-sync-enabled` → `enabled`; `ecus-schedule-mode` → `schedulePreset.mode` (`minutes \| hours \| daily \| custom`); `ecus-schedule-value` → `schedulePreset.value` (minutes 5–59, hours 1–23); `ecus-schedule-time` → `schedulePreset.time` (`HH:mm`, khi daily); `ecus-schedule-cron` → `schedule` (khi custom, 5 trường cách nhau khoảng trắng); `ecus-range-days` → `rangeDays` (1–31); `ecus-month-first` → `preferMonthFirst` | MST sai → lỗi trường `copy.settings.filters.invalidMst` liệt kê giá trị sai. Lưu: `{ config: {...}, preservePassword: true }`. |
| `CoCodeConfigForm` | `GET/PUT /imports/co-codes` | `co-whitelist` → `whitelist`; `co-blacklist` → `blacklist` (mỗi dòng một mã, trim, bỏ dòng trống, upper-case, bỏ trùng) | Một mã có trong cả hai danh sách → lỗi `copy.settings.coCodes.conflict` |
| `CoDiscrepancyMonitorForm` | `GET /imports/co-discrepancy`, `PUT /imports/co-discrepancy/config`, `POST /imports/co-discrepancy/run` | `co-monitor-enabled` → `enabled`; `co-monitor-cron` → `cron`; `co-monitor-range` → `rangeDays` (1–31); `co-monitor-threshold` → `threshold` (≥ 0); `co-monitor-sample` → `sampleLimit` (1–200) | Hiển thị chỉ đọc `state.lastRunAt`, `mismatchCount`, `totalChecked`, `status`, `error` (`declarationCoMonitoring.ts:24-35`) |
| `DeclarationAlertConfigForm` | `GET/PUT /imports/alerts/config` | `alert-enabled` → `enabled`; `alert-threshold-days` → `thresholdDays` (1–90); `alert-auto-resolve` → `autoResolveReviewed`; `channel` hiển thị chỉ đọc (`declarationAlerts.ts:4-9`) | — |

Mật khẩu không bao giờ hiển thị: server trả `password: ''` + `hasPassword` (`ecusSyncConfig.ts:342-345`); UI hiện placeholder `copy.settings.connection.passwordKept` khi `hasPassword`. "Kiểm tra kết nối" gọi `GET /imports/ecus-status` (kiểm tra cấu hình đã lưu) và bị disable khi form `dirty` (tooltip `copy.settings.connection.testNeedsSave`). Không thêm endpoint kiểm tra cấu hình chưa lưu: tránh để server kết nối tới host tùy ý từ dữ liệu chưa lưu, giảm bề mặt tấn công.

## Hợp đồng API

Prefix chung: `/api/v4/declarations` (`server-v4/src/modules/declarations/declarations.module.ts:5`). Mọi request ghi cần cookie phiên `kpi_session` và header CSRF `x-csrf-token` (`server-v4/src/modules/auth/authShared.ts:75-78`); `fetchWithAuth` lo phần này. Thành công trả `{ ok: true, ... }`. Lỗi nghiệp vụ trả `{ ok: false, error: { code, message } }` (`DeclarationsController.ts:613-626`). Lỗi zod của `validateBody` trả `{ status: 400, error: { code: 'VALIDATION_FAILED', message: 'Request body validation failed', details } }` (`server-v4/src/middleware/validateBody.ts:13-21`), frontend ánh xạ sang tiếng Việt.

### Giới hạn kích thước body (Đã chốt: phương án b)

| Tiêu chí | (a) Giữ chia lô 80KB ở client | (b) Parser riêng 8MB cho `file-preview` / `file-commit` |
|---|---|---|
| Nguyên tử | Không: lô sau lỗi thì lô trước đã ghi | Có: 1 request = 1 transaction (sau khi sửa RV-28) |
| Dry-run | Phải gộp kết quả nhiều lô preview; lô sau không thấy hàng của lô trước → số "Thêm mới/Cập nhật" có thể sai khi file có hàng trùng khóa | Một lần `buildImportPlan` trên toàn bộ file |
| Số request cho 5.000 dòng | ~40 (ước tính 600 byte/dòng sau `toFileImportRow`) | 1 |
| Bộ nhớ server mỗi request | ≤ 100KB body | ≤ 8MB body, ước tính ~40MB sau parse cho 5.000 dòng |
| Rủi ro | Trạng thái nửa vời, khó báo lỗi | Body lớn trước khi xác thực → giảm bằng kiểm tra cookie phiên trước parser và giới hạn chỉ 2 path |

Lý do chọn (b): Req 2.3 và Req 4.4 yêu cầu số liệu kiểm tra trùng với kết quả ghi; chỉ (b) bảo đảm. Giới hạn dữ liệu nguồn đã chặn ở client (5MB file, 5.000 dòng — `dataImporterConfig.js:210-211`) và server (`FILE_IMPORT_MAX_ROWS = 5000`, `declarationsFileImportService.ts:8`).

Thay đổi `server-v4/src/app/build-v4-app.ts` (chèn trước `app.use(express.json())` ở `:154`):

```ts
import { FILE_IMPORT_BODY_LIMIT, FILE_IMPORT_BODY_PATHS, requireSessionCookie, bodyParseErrorHandler } from './largeBodyParser.js';
app.use(FILE_IMPORT_BODY_PATHS, requireSessionCookie, express.json({ limit: FILE_IMPORT_BODY_LIMIT }));
app.use(express.json());
// … cuối hàm, sau khi mount mọi router:
app.use(bodyParseErrorHandler);
```

File mới `server-v4/src/app/largeBodyParser.ts`:
- `FILE_IMPORT_BODY_LIMIT = '8mb'`; `FILE_IMPORT_BODY_PATHS = ['/api/v4/declarations/imports/file-preview', '/api/v4/declarations/imports/file-commit']`.
- `requireSessionCookie(req, res, next)`: chỉ áp dụng `POST`; không có cookie `kpi_session` (đọc qua `getSessionTokenFromRequest`, `authShared.ts:230-233`) → `401 { ok:false, error:{ code:'auth_required', message:'Bạn cần đăng nhập để import tờ khai từ file Excel.' } }` **trước khi** đọc body.
- `bodyParseErrorHandler(err, req, res, next)`: `err.type === 'entity.too.large'` → `413 { ok:false, error:{ code:'payload_too_large', message:'Dữ liệu gửi lên vượt giới hạn 8 MB. Vui lòng tách file thành nhiều phần nhỏ hơn.' } }`; `err.type === 'entity.parse.failed'` → `400 { ok:false, error:{ code:'invalid_json', message:'Dữ liệu gửi lên không đúng định dạng JSON.' } }`; lỗi khác → `next(err)`.
- `body-parser` bỏ qua parse lần hai khi `req._body === true`, nên `express.json()` toàn cục không parse lại.

### Endpoint dùng lại

| # | Method + path | Quyền | Dùng ở | Thay đổi |
|---|---|---|---|---|
| E1 | `GET /imports/ecus-config` | session + vai trò admin/manager + `syncManage` | Settings, EcusSourcePanel | — |
| E2 | `PUT /imports/ecus-config` body `{ config, preservePassword }` | như E1 | Settings | — |
| E3 | `GET /imports/ecus-status` | như E1 | EcusSourcePanel, "Kiểm tra kết nối" | — |
| E4 | `POST /imports/ecus-preview` | như E1 | Bước 1 → 2 (ECUS) | Mở rộng (xem dưới) |
| E5 | `POST /imports/ecus-commit` | như E1 | Bước 4 (ECUS) | Dùng `async:true` + `previewHash` |
| E6 | `GET /imports/ecus-jobs/:jobId` | như E1 | Poll | Job có thêm `source`, `fileName`, `rowCount` |
| E7 | `POST /imports/file-commit` | session + (`importUpload` \|\| `syncManage`) | Bước 4 (Excel) | Mở rộng (xem dưới) |
| E8 | `GET/PUT /imports/co-codes` | session + `syncManage` | Settings | — |
| E9 | `GET /imports/co-discrepancy`, `PUT /imports/co-discrepancy/config`, `POST /imports/co-discrepancy/run` | session + `syncManage` | Settings | — |
| E10 | `GET/PUT /imports/alerts/config` | session + `alertsManage` | Settings | — |
| E11 | `POST /imports/alerts/review`, `/imports/alerts/unreview` body `{ keys }` | session + `alertsManage` | Tab Danh sách (rà soát) | — |
| E12 | `PATCH /:declarationId` (`declarationPatchSchema`, `declarationsRoutes.ts:87-108`) | `importEdit` \|\| `accountManage`; hàng đã rà soát cần `accountManage` | Sửa 1 tờ khai | — |
| E13 | `PATCH /api/v4/shared-sync/declarations` body `{ updates: [{ key, updates }] }` | `importEdit` \|\| `accountManage` | Sửa nhiều tờ khai, cập nhật đại lý | 403 thay vì 500 (RV-37) |
| E14 | `GET /imports/deleted-declarations?type=&from=&to=` | session | Dialog "Tờ khai đã xoá" | Loại bản ghi đã khôi phục |
| E15 | `POST /api/v4/hq-agencies`, `DELETE /api/v4/hq-agencies/:taxCode` (`server-v4/src/modules/hq-agencies/hqAgenciesRoutes.ts:27-30`) | `mstEdit` \|\| `accountManage` | `upsertHQAgencies` | — |

#### E4 `POST /imports/ecus-preview` (mở rộng)

Schema route (`declarationsRoutes.ts:46-56`) đổi thành:
```ts
const ecusImportPreviewSchema = z.object({
  rawRows: z.array(z.unknown()).optional(),
  range: ecusRangeSchema, from: z.string().trim().optional(), to: z.string().trim().optional(),
  limit: optionalPositiveInt(5000),            // giữ nghĩa cũ: giới hạn số dòng LẤY từ ECUS
  rowsLimit: optionalPositiveInt(5000),        // mới: chỉ giới hạn số dòng TRẢ VỀ
  requestTimeout: optionalIntInRange(10, 600), // mới: sửa RV-19
  includeTaxCodes: z.array(z.string().trim()).optional(),
  excludeTaxCodes: z.array(z.string().trim()).optional(),
});
// optionalPositiveInt(max) = z.preprocess(emptyToUndefined, z.coerce.number().int().positive().max(max).optional())
```
Controller (`DeclarationsController.ts:115-131`, `:280-307`): thêm `rowsLimit` vào `ecusImportPreviewBodySchema`; response dùng `toImportPreviewPayload` và trả đủ `previewHash`.

Request:
```json
{ "from": "2026-05-07", "to": "2026-05-13", "includeTaxCodes": ["0101234567"], "rowsLimit": 2000, "requestTimeout": 120 }
```
Response 200:
```json
{
  "ok": true,
  "preview": {
    "source": "ecus",
    "summary": { "received": 320, "toInsert": 120, "toUpdate": 30, "unchanged": 160, "reviewLocked": 8, "invalid": 2, "filteredByTaxCode": 0 },
    "rows": [
      { "key": "10512345678_1", "so_tk": "10512345678", "so_tk_full": "105123456781", "nhanh": "1", "date": "2026-05-08",
        "mst": "0101234567", "cong_ty": "Công ty A", "loai_hinh": "A11", "num_items": 5,
        "status": "existing", "locked": false, "changedFields": ["nhan_vien"], "action": "update" }
    ],
    "rowsTruncated": false, "limited": false,
    "issues": [ { "rowNumber": 17, "code": "invalid_date", "message": "Ngày tờ khai trống hoặc sai định dạng (dd/mm/yyyy)." } ],
    "issuesTruncated": false,
    "fetched": 320, "range": { "from": "2026-05-07", "to": "2026-05-13" },
    "previewHash": "3f2a9c0d1e4b5a6978c0d1e2f3a4b5c6"
  }
}
```
Lỗi: 400 `VALIDATION_FAILED`; 401 `auth_required`; 403 `forbidden` ("Bạn không có quyền quản lý đồng bộ ECUS."); 500 lỗi kết nối ECUS (message từ runner). Field cũ giữ nguyên nên `EcusSyncTab` cũ không vỡ trong giai đoạn song song.

#### E5 `POST /imports/ecus-commit`

Request:
```json
{ "from": "2026-05-07", "to": "2026-05-13", "includeTaxCodes": ["0101234567"], "requestTimeout": 120,
  "previewHash": "3f2a9c0d1e4b5a6978c0d1e2f3a4b5c6", "fetchedTotal": 320, "reason": "Đồng bộ tuần 19", "async": true }
```
Response 200: `{ "ok": true, "job": { "id": "ecus-sync-job-6c1f…", "source": "ecus", "status": "queued", "actor": "admin", "reason": "Đồng bộ tuần 19", "fileName": null, "rowCount": null, "from": "2026-05-07", "to": "2026-05-13", "includeTaxCodes": ["0101234567"], "excludeTaxCodes": [], "createdAt": "2026-05-13T02:15:00.000Z", "updatedAt": "2026-05-13T02:15:00.000Z", "startedAt": null, "finishedAt": null, "result": null, "error": null } }`.

Lỗi: 409 `preview_stale` (`declarationsImportService.ts:152-160`) → UI chuyển `failed` với nút "Kiểm tra lại". Trong job chạy nền, lỗi 409 xuất hiện dưới dạng `job.status = 'failed'`, `job.error.code = 'preview_stale'`.

#### E6 `GET /imports/ecus-jobs/:jobId`

Response 200 `{ ok: true, job }` (cùng shape E5, `status` `running` có `step` ∈ `connecting|querying|processing|completed`, `progress` ∈ [0,1]; `completed` có `result` dạng `ImportCommitResult`). 404 `not_found` "Không tìm thấy job đồng bộ ECUS.". Job quá 15 phút không cập nhật → `failed` + `error.code = 'job_stale'` (`declarationsImportJobService.ts:13-16`, `:204-236`).

#### E7 `POST /imports/file-commit` (mở rộng)

Schema (`declarationsFileImportService.ts:11-15`):
```ts
export const fileImportCommitBodySchema = z.object({
  rows: z.array(z.record(z.unknown())).min(1).max(FILE_IMPORT_MAX_ROWS),
  fileName: z.string().trim().max(260).optional(),
  reason: z.string().trim().max(200).optional(),
  previewHash: z.string().trim().regex(/^[a-f0-9]{32}$/).optional(),   // mới
});
```
Service `commitFileImport`:
1. `requireFileImportPermission(actor)` (giữ).
2. Có `previewHash` và `computeRawRowsHash(rows) !== previewHash` → `409 preview_stale` "Dữ liệu file đã thay đổi kể từ lúc kiểm tra. Vui lòng kiểm tra lại trước khi nhập.".
3. Ghi job `{ id: 'file-import-job-' + randomUUID(), source: 'file', status: 'running', fileName, rowCount: rows.length, actor, reason, from: '', to: '', includeTaxCodes: [], excludeTaxCodes: [], startedAt: now, ownerUsername: actor.username, commitPayload: { fileName, rowCount } }` qua `jobService.recordFileImportJob`. Lỗi ghi job chỉ `console.error`, không chặn import.
4. `buildImportPlan` + `commitImportedDeclarations` (một transaction).
5. Thành công → cập nhật job `completed`, `result`, `finishedAt`; lỗi → job `failed` với `error: { code, message }` rồi ném lại lỗi.
6. Constructor `DeclarationsFileImportService(importService, store, jobService?)` — `declarationsRoutes.ts:131` truyền `importJobService`.

Request (rút gọn):
```json
{ "fileName": "to_khai_thang5.xlsx", "reason": "Bổ sung tháng 5", "previewHash": "9b1c…",
  "rows": [ { "so_tk": "10512345678", "so_tk_full": "105123456781", "nhanh": "1", "date": "2026-05-08", "mst": "0101234567",
              "cong_ty": "Công ty A", "loai_hinh": "A11", "num_items": 5, "licenseSourceCodes": ["GP01"], "nhan_vien": "Trần Thị Lan",
              "team": "Blue Team", "agency": "Agency B", "source_row_number": 2 } ] }
```
Response 200:
```json
{ "ok": true, "result": { "fetched": 1234, "imported": 800, "updated": 300, "skipped": 124, "reviewLocked": 10,
  "runAt": "2026-05-13T02:15:18.000Z", "actor": "lan.tt", "reason": "Bổ sung tháng 5", "jobId": "file-import-job-2d4e…" } }
```
Lỗi: 400 `VALIDATION_FAILED`/`invalid_json`; 401; 403 (`declarationsFileImportService.ts:85-93`); 409 `preview_stale`; 413 `payload_too_large`; 500; 503 `file_import_unavailable` (`DeclarationsController.ts:355-359`).

#### E13 `PATCH /api/v4/shared-sync/declarations` (sửa lỗi quyền)

`server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts:29-31`: thay `throw new Error(...)` bằng `throw new AuthHttpError(403, 'forbidden', 'Bạn không có quyền chỉnh sửa tờ khai.')` (`respondSharedSyncError` đã xử lý `AuthHttpError`, `sharedSyncRoutes.ts:216-229`).

### Endpoint mới

Đăng ký trong `declarationsRoutes.ts` ngay sau dòng `:166` (trước `router.get('/', …)` ở `:184`). Thêm vào catalog `declarations.module.ts:17-23` (nhóm `ingestion`: `file-preview`, `file-commit`, `jobs`; nhóm mới `lifecycle`: `delete`, `restore`, `duplicates/resolve`, `duplicates/marks`).

#### N1 `POST /imports/file-preview`

- Quyền: session + (`importUpload` || `syncManage`) — dùng chung `requireFileImportPermission`.
- Schema (thêm vào `declarationsFileImportService.ts`):
```ts
export const fileImportPreviewBodySchema = z.object({
  rows: z.array(z.record(z.unknown())).min(1).max(FILE_IMPORT_MAX_ROWS),
  fileName: z.string().trim().max(260).optional(),
  rowsLimit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(FILE_IMPORT_MAX_ROWS).optional()),
});
```
- Service: `previewFileImport(actor, { rows, fileName, rowsLimit })` → `buildImportPlan({ rawRows: rows })` → `toImportPreviewPayload(plan, { source: 'file', fetched: rows.length, limited: false, range: plan.range, rawRows: rows, rowsLimit: rowsLimit ?? 2000 })`. Không ghi gì.
- Controller: `previewFileImport(req, res)` cạnh `commitFileImport` (`DeclarationsController.ts:351-369`), trả `{ ok: true, preview }`.
- Request: như E7 nhưng có `rowsLimit: 2000`, không có `reason`/`previewHash`.
- Response: cùng shape E4 với `"source": "file"`, `"range": { "from": "", "to": "" }` hoặc range server tự suy (giữ nguyên giá trị `plan.range`).
- Lỗi: 400, 401, 403, 413, 500.

#### N2 `GET /imports/jobs`

- Quyền: session (`readActor`). `syncManage` → `scope: 'all'`; chỉ `importUpload` → `scope: 'own'` (chỉ job `source === 'file' && ownerUsername === actor.username`); không có cả hai → `403 forbidden` "Bạn không có quyền xem lịch sử nhập liệu.".
- Query schema (controller):
```ts
const importJobsQuerySchema = z.object({
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).optional()),
  source: z.enum(['all', 'ecus', 'file']).optional(),
  status: z.enum(['all', 'active', 'completed', 'failed']).optional(),
});
```
- Service `DeclarationsImportJobService.listJobsForActor(actor, { limit = 50, source = 'all', status = 'all' })`: `store.listJobs(200)` → `expireStaleJob` từng job (`:207-236`) → lọc scope, `source`, `status` (`active` = `queued|running`) → sắp `createdAt` giảm dần → cắt `limit` → `toPublicJob`. Không có store → `[]`. Giữ `listJobs(actor)` cũ cho tương thích.
- Response 200:
```json
{ "ok": true, "scope": "all", "total": 2, "jobs": [
  { "id": "file-import-job-2d4e…", "source": "file", "status": "completed", "actor": "lan.tt", "reason": "Bổ sung tháng 5",
    "fileName": "to_khai_thang5.xlsx", "rowCount": 1234, "from": "", "to": "", "includeTaxCodes": [], "excludeTaxCodes": [],
    "createdAt": "2026-05-13T02:15:00.000Z", "updatedAt": "2026-05-13T02:15:18.000Z", "startedAt": "2026-05-13T02:15:00.000Z",
    "finishedAt": "2026-05-13T02:15:18.000Z", "result": { "fetched": 1234, "imported": 800, "updated": 300, "skipped": 124, "reviewLocked": 10,
    "runAt": "2026-05-13T02:15:18.000Z", "actor": "lan.tt", "reason": "Bổ sung tháng 5" }, "error": null },
  { "id": "ecus-sync-job-6c1f…", "source": "ecus", "status": "failed", "actor": "admin", "reason": "manual", "fileName": null, "rowCount": null,
    "from": "2026-05-07", "to": "2026-05-13", "includeTaxCodes": [], "excludeTaxCodes": [], "createdAt": "2026-05-13T01:00:00.000Z",
    "updatedAt": "2026-05-13T01:15:01.000Z", "startedAt": "2026-05-13T01:00:01.000Z", "finishedAt": "2026-05-13T01:15:01.000Z",
    "result": null, "error": { "code": "job_stale", "message": "Job đồng bộ ECUS không cập nhật trạng thái quá 15 phút nên đã bị đánh dấu thất bại. Vui lòng chạy lại đồng bộ." } }
] }
```
- Lỗi: 400 `invalid_request` "Tham số lọc lịch sử không hợp lệ." (controller dùng `safeParse`; thất bại → ném `DeclarationsHttpError(400, 'invalid_request', …)`), 401, 403, 500.

#### N3 `POST /imports/delete`

- Quyền: `mode: 'soft'` → `importEdit` || `accountManage`; `mode: 'hard'` → `accountManage`. Hàng đã rà soát (`reviewed`) chỉ `accountManage` được xóa (outcome `review_locked` cho người khác).
- Schema:
```ts
const declarationKeySchema = z.string().trim().min(3).max(64);
const declarationDeleteBodySchema = z.object({
  keys: z.array(declarationKeySchema).min(1).max(500),
  mode: z.enum(['soft', 'hard']),
  reason: z.string().trim().max(200).optional(),
});
```
- Service mới `server-v4/src/modules/declarations/declarationsLifecycleService.ts`: đọc hàng hiện có bằng `repository.listDeclarationsByKeys(keys)` để lấy `soTk/nhanh/reviewed`; gọi `lifecycleStore.softDelete` hoặc `hardDelete`; trả outcome từng key. Không có key nào `done` và có ít nhất một `not_found` → vẫn 200 (UI báo theo outcome).
- Request: `{ "keys": ["10512345678_1", "10512345679_1"], "mode": "soft", "reason": "Xóa từ danh sách tờ khai" }`
- Response 200: `{ "ok": true, "result": { "done": 1, "notFound": 0, "already": 0, "reviewLocked": 1, "outcomes": [ { "key": "10512345678_1", "outcome": "done" }, { "key": "10512345679_1", "outcome": "review_locked" } ] } }`
- Lỗi: 400, 401, 403 ("Bạn không có quyền xoá tờ khai." / "Chỉ quản trị viên được xoá vĩnh viễn tờ khai."), 503 `lifecycle_unavailable`, 500.

#### N4 `POST /imports/restore`

- Quyền: `importEdit` || `accountManage`.
- Schema: `z.object({ keys: z.array(declarationKeySchema).min(1).max(500), reason: z.string().trim().max(200).optional() })`.
- Response 200: `{ "ok": true, "result": { "done": 1, "notFound": 0, "already": 0, "reviewLocked": 0, "outcomes": [ { "key": "10512345678_1", "outcome": "done" } ] } }` (`already` = hàng không bị xóa).
- Lỗi: 400, 401, 403 "Bạn không có quyền khôi phục tờ khai.", 503, 500.

#### N5 `POST /imports/duplicates/resolve`

- Quyền: `importEdit` || `accountManage`; nhóm chứa hàng đã rà soát cần `accountManage`.
- Schema:
```ts
const duplicateResolveBodySchema = z.object({
  groups: z.array(z.discriminatedUnion('resolution', [
    z.object({ resolution: z.literal('delete'), prefix: z.string().trim().min(1).max(32),
               keeperKey: declarationKeySchema, removeKeys: z.array(declarationKeySchema).min(1).max(50),
               keeperPatch: z.record(z.unknown()).optional(), keeperReviewed: z.boolean().optional() }),
    z.object({ resolution: z.literal('review'), prefix: z.string().trim().min(1).max(32),
               keys: z.array(declarationKeySchema).min(1).max(50), note: z.string().trim().max(500).optional() }),
  ])).min(1).max(200),
});
```
- Xử lý (một transaction): nhóm `delete` → `keeperPatch` qua `normalizeDeclarationPatch` (chỉ các field trong `declarationPatchSchema`; `DUPLICATE_MERGE_FIELDS` ở `src/components/dataImporter/dataImporterConfig.js:198-208` có `kpi` và `reviewed` không patch được: bỏ `kpi`, `reviewed` chuyển thành `keeperReviewed`), áp patch cho keeper, `keeperReviewed === true` → `markDeclarationsReviewed([keeperKey])`, xóa mềm `removeKeys` với `reason = 'duplicate:' + prefix`, xóa dấu xử lý trùng của mọi key trong nhóm. Nhóm `review` → ghi dấu `{ note, actor, updatedAt }` cho từng key vào document `duplicate_review_marks_v1`.
- Response 200: `{ "ok": true, "result": { "deleteGroups": 3, "reviewGroups": 1, "removed": 4, "marked": 2, "skippedReviewLocked": 0 } }`.
- Lỗi: 400, 401, 403, 409 `review_locked` "Nhóm trùng có tờ khai đã rà soát, chỉ quản trị viên được xử lý.", 503, 500.

#### N6 `GET /imports/duplicates/marks`

- Quyền: session.
- Response 200: `{ "ok": true, "marks": { "10512345678_1": { "note": "Chờ xác minh với khách", "actor": "lan.tt", "updatedAt": "2026-05-13T03:00:00.000Z" } } }`.
- Frontend: `applyDuplicateReviewMarks(rows, marks)` (file mới `src/lib/duplicateReviewMarks.js`) đặt `duplicate_review_pending = true`, `duplicate_review_note`, `duplicate_review_actor`, `duplicate_review_updated_at` cho hàng có dấu; gọi trong `refreshDeclRowsFromServer` sau `applyAgenciesToDeclRows` (`src/lib/declReadStore.js:34-38`).

### Tóm tắt thay đổi server theo file

| File | Hàm/khối | Thay đổi |
|---|---|---|
| `server-v4/src/app/build-v4-app.ts` | `:154`, `:302-311`, cuối hàm | Parser 8MB, truyền `lifecycleStore`, `bodyParseErrorHandler` |
| `server-v4/src/app/largeBodyParser.ts` | mới | Như trên |
| `server-v4/src/persistence/postgresTransaction.ts` | mới | `withPgTransaction` |
| `server-v4/src/persistence/runtimePersistence.ts` | `:103-110` + nhánh SQLite | Tạo `declarationLifecycleStore` |
| `server-v4/src/modules/declarations/postgresDeclarationsStore.ts` | `PoolLike`, 4 hàm transaction, `LIST_DELETED_DECLARATION_EVENTS_SQL` | RV-28, E14 |
| `server-v4/src/modules/declarations/declarationsImportPlan.ts` | mới | Thân `buildImportPlan` + bộ đếm + issues |
| `server-v4/src/modules/declarations/declarationsImportPreviewPayload.ts` | mới | `toImportPreviewPayload`, `computeRawRowsHash` |
| `server-v4/src/modules/declarations/declarationsImportService.ts` | `buildImportPlan` (ủy quyền), `previewEcusImport` (dùng payload mới, `rowsLimit`) | |
| `server-v4/src/modules/declarations/declarationsFileImportService.ts` | schema, `previewFileImport`, `commitFileImport` ghi job + `previewHash` | |
| `server-v4/src/modules/declarations/declarationsImportJobService.ts` | kiểu job, `createCommitJob` (`source:'ecus'`), `recordFileImportJob`, `listJobsForActor`, `toPublicJob` | |
| `server-v4/src/modules/declarations/postgresDeclarationsImportJobStore.ts`, `sqliteDeclarationsImportJobStore.ts` | cột/field `source`, `file_name`, `row_count` | |
| `server-v4/src/modules/declarations/declarationLifecycleStore.ts`, `postgresDeclarationLifecycleStore.ts`, `sqliteDeclarationLifecycleStore.ts`, `sqliteDeclarationStorageHelpers.ts`, `declarationsLifecycleService.ts` | mới | N3–N6 |
| `server-v4/src/modules/declarations/DeclarationsController.ts` (634 dòng) | handler mới | Đặt handler N2–N6 trong file mới `declarationsLifecycleController.ts` và `declarationsImportJobsController.ts` để controller cũ không vượt 800 dòng; `declarationsRoutes.ts` khởi tạo cả hai |
| `server-v4/src/modules/declarations/declarationsRoutes.ts` | schema E4, route N1–N6, option `lifecycleStore` | |
| `server-v4/src/modules/declarations/declarations.module.ts` | catalog | |
| `server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts` | `:29-31` | 403 |

## Bảng chuỗi văn bản (copy deck)

Key là đường dẫn trong `IMPORT_COPY` (`importWorkspaceCopy.ts`). `{x}` là biến thay bằng `formatCopy`; số tự định dạng `vi-VN`.

### Trang, tab, quyền

| Key | Tiếng Việt | Ngữ cảnh |
|---|---|---|
| `page.title` | Nhập liệu tờ khai | `PageLayout` title, h1 duy nhất |
| `tabs.ariaLabel` | Các mục nhập liệu tờ khai | `TabsList` |
| `tabs.list` | Danh sách tờ khai | Tab |
| `tabs.import` | Nhập dữ liệu | Tab |
| `tabs.history` | Lịch sử nhập | Tab |
| `tabs.settings` | Cấu hình nguồn | Tab |
| `permission.readOnly.title` | Chế độ chỉ xem | PermissionBanner |
| `permission.readOnly.description` | Bạn có thể xem danh sách tờ khai nhưng chưa được cấp quyền nhập hoặc chỉnh sửa dữ liệu. | PermissionBanner |
| `permission.noAccess.title` | Bạn chưa có quyền truy cập | EmptyState khi `visibleTabs` rỗng |
| `permission.noAccess.description` | Liên hệ quản trị viên để được cấp quyền xem tờ khai. | EmptyState |
| `list.empty.title` | Chưa có tờ khai nào | EmptyState tab Danh sách |
| `list.empty.description` | Nhập file Excel hoặc đồng bộ từ ECUS để bắt đầu. | EmptyState |
| `list.empty.action` | Nhập dữ liệu | Nút EmptyState → tab Nhập dữ liệu |

### Wizard chung

| Key | Tiếng Việt | Ngữ cảnh |
|---|---|---|
| `wizard.stepCounter` | Bước {current}/{total} · {label} | Trên stepper |
| `wizard.stepperAriaLabel` | Tiến trình nhập dữ liệu | `<ol>` / progressbar mobile |
| `wizard.steps.source` | Chọn nguồn | Nhãn bước 1 |
| `wizard.steps.review` | Kiểm tra | Nhãn bước 2 |
| `wizard.steps.confirm` | Xác nhận | Nhãn bước 3 |
| `wizard.steps.result` | Kết quả | Nhãn bước 4 |
| `wizard.stepAnnounce` | Bước {current}/{total}: {label} | Live region khi đổi bước |
| `wizard.back` | Quay lại | Footer |
| `wizard.next` | Tiếp tục | Footer bước 2 |
| `wizard.leaveWarning` | Dữ liệu đang được xử lý. Nếu rời trang bây giờ, thao tác có thể bị gián đoạn. | `useUnsavedChangesGuard` |

### Bước 1 — Chọn nguồn

| Key | Tiếng Việt | Ngữ cảnh |
|---|---|---|
| `source.title` | Chọn nguồn dữ liệu | h2 |
| `source.file.label` | File Excel | Thẻ nguồn |
| `source.file.description` | Tải file .xlsx hoặc .xlsm từ máy tính | Thẻ nguồn |
| `source.ecus.label` | Đồng bộ ECUS | Thẻ nguồn |
| `source.ecus.description` | Lấy tờ khai trực tiếp từ cơ sở dữ liệu ECUS | Thẻ nguồn |
| `source.file.dropzone` | Kéo thả file vào đây hoặc | Dropzone (con trỏ chuột) |
| `source.file.dropzoneTouch` | Chạm để chọn file Excel | Dropzone (`pointer: coarse`) |
| `source.file.choose` | Chọn file | Nút trong dropzone |
| `source.file.hint` | Hỗ trợ .xlsx, .xlsm · tối đa {maxMb} MB · tối đa {maxRows} dòng | Dưới dropzone |
| `source.file.template` | Tải file mẫu | Nút |
| `source.file.parsing` | Đang đọc file {fileName}… | Khi `parsing` |
| `source.file.summary` | {fileName} · {size} · Sheet "{sheetName}" · {rows} dòng | Thẻ file đã đọc |
| `source.file.clear` | Bỏ chọn file | Nút `X` (`aria-label`) |
| `source.file.multipleDropped` | Chỉ nhận một file mỗi lần. Đã dùng file {fileName}. | Live region |
| `source.ecus.connection` | Trạng thái kết nối | Nhãn |
| `source.ecus.connected` | Đã kết nối | Badge success |
| `source.ecus.checking` | Đang kiểm tra kết nối… | Badge info |
| `source.ecus.notConfigured` | Chưa cấu hình kết nối | Badge warning |
| `source.ecus.timeout` | Hết thời gian chờ kết nối | Badge warning |
| `source.ecus.connectionError` | Lỗi kết nối | Badge destructive |
| `source.ecus.checkedAt` | Kiểm tra lúc {time} | Meta |
| `source.ecus.connectionWarning` | Kết nối ECUS chưa sẵn sàng. Bạn vẫn có thể thử kiểm tra dữ liệu hoặc xem lại cấu hình. | Cảnh báo |
| `source.ecus.openSettings` | Mở cấu hình nguồn | Link |
| `source.ecus.from` | Từ ngày | Label |
| `source.ecus.to` | Đến ngày | Label |
| `source.ecus.rangeHint` | Mặc định 7 ngày gần nhất, tối đa 31 ngày. | Mô tả khoảng ngày |
| `source.ecus.mstLabel` | Chỉ lấy các MST | Label |
| `source.ecus.mstPlaceholder` | Nhập MST rồi nhấn Enter | Placeholder |
| `source.ecus.addMst` | Thêm MST | Nút |
| `source.ecus.removeMst` | Bỏ MST {mst} | `aria-label` nút xóa chip |
| `source.ecus.mstHint` | Để trống để lấy tất cả MST theo cấu hình đồng bộ. | Mô tả |
| `source.submit` | Kiểm tra dữ liệu | Nút chính bước 1 |
| `source.submitting` | Đang kiểm tra… | Nút khi `validating` |
| `source.cancel` | Hủy kiểm tra | Nút khi `validating` |

### Bước 2 — Kiểm tra

| Key | Tiếng Việt | Ngữ cảnh |
|---|---|---|
| `review.title` | Kết quả kiểm tra | h2 |
| `review.stats.received` | Đã đọc | Thẻ |
| `review.stats.toInsert` | Thêm mới | Thẻ |
| `review.stats.toUpdate` | Cập nhật | Thẻ |
| `review.stats.unchanged` | Không đổi | Thẻ |
| `review.stats.reviewLocked` | Bị khóa | Thẻ |
| `review.stats.reviewLockedHint` | Tờ khai đã rà soát, không bị ghi đè | Tooltip thẻ Bị khóa |
| `review.stats.invalid` | Dòng lỗi | Thẻ |
| `review.filteredByTaxCode` | {count} dòng bị lọc theo danh sách MST. | Meta |
| `review.rowsTruncated` | Đang hiển thị {shown}/{total} dòng đầu. Số liệu tổng tính trên toàn bộ dữ liệu. | Cảnh báo |
| `review.limited` | ECUS trả về kết quả bị giới hạn. Thu hẹp khoảng ngày để lấy đủ dữ liệu. | Cảnh báo |
| `review.issuesTitle` | {count} dòng lỗi sẽ bị bỏ qua | ImportErrorSummary |
| `review.issueItem` | Dòng {row}: {message} | Mục lỗi |
| `review.issuesTruncated` | Chỉ liệt kê {shown} lỗi đầu tiên. | Khi `issuesTruncated` |
| `review.downloadIssues` | Tải danh sách dòng lỗi | Nút CSV |
| `review.filter.ariaLabel` | Lọc theo trạng thái | ToggleGroup |
| `review.filter.all` | Tất cả ({count}) | Toggle |
| `review.filter.insert` | Thêm mới ({count}) | Toggle |
| `review.filter.update` | Cập nhật ({count}) | Toggle |
| `review.filter.unchanged` | Không đổi ({count}) | Toggle |
| `review.filter.locked` | Bị khóa ({count}) | Toggle |
| `review.filterEmpty` | Không có dòng nào ở trạng thái này. | Bảng rỗng |
| `review.tableCaption` | Danh sách tờ khai sau khi kiểm tra | `<caption>` |
| `review.columns.status` | Trạng thái | Cột |
| `review.columns.soTk` | Số tờ khai | Cột |
| `review.columns.nhanh` | Nhánh | Cột |
| `review.columns.date` | Ngày ĐK | Cột |
| `review.columns.mst` | MST | Cột |
| `review.columns.company` | Công ty | Cột |
| `review.columns.type` | Loại hình | Cột |
| `review.columns.changed` | Trường thay đổi | Cột |
| `review.nothingToImport` | Không có tờ khai nào cần thêm mới hoặc cập nhật. Kiểm tra lại nguồn dữ liệu. | Dưới nút Tiếp tục (disabled) |
| `status.insert` | Thêm mới | ImportStatusBadge |
| `status.update` | Cập nhật | ImportStatusBadge |
| `status.unchanged` | Không đổi | ImportStatusBadge |
| `status.locked` | Bị khóa | ImportStatusBadge |
| `fieldLabels.nhan_vien` | Nhân viên | Cột Trường thay đổi |
| `fieldLabels.team` | Tổ đội | |
| `fieldLabels.agency` | Đại lý HQ | |
| `fieldLabels.licenses` | Số GP | |
| `fieldLabels.licenseCodes` | Mã giấy phép | |
| `fieldLabels.num_items` | Số mục hàng | |
| `fieldLabels.co_line_count` | Dòng C/O | |
| `fieldLabels.other` | Trường khác | Fallback |
| `fieldLabels.more` | +{count} | Khi > 3 trường |

### Bước 3 — Xác nhận và hộp thoại

| Key | Tiếng Việt | Ngữ cảnh |
|---|---|---|
| `confirm.title` | Xác nhận nhập dữ liệu | h2 |
| `confirm.sourceFile` | Nguồn: File Excel · {fileName} | Tóm tắt |
| `confirm.sourceEcus` | Nguồn: Đồng bộ ECUS · {from} – {to} | Tóm tắt |
| `confirm.summaryLine` | Sẽ thêm mới {toInsert} · cập nhật {toUpdate} · bỏ qua {skipped} (không đổi {unchanged}, lỗi {invalid}, bị lọc {filtered}) · bị khóa {locked} | Tóm tắt |
| `confirm.optionsTitle` | Tùy chọn | h3 |
| `confirm.autoAssign` | Tự gán nhân viên theo MST khi ô nhân viên trống | Checkbox (Excel) |
| `confirm.autoAssignHint` | Đổi tùy chọn này sẽ kiểm tra lại dữ liệu. | Mô tả |
| `confirm.reasonLabel` | Ghi chú lô nhập (không bắt buộc) | Textarea |
| `confirm.reasonCounter` | {count}/200 | Bộ đếm |
| `confirm.rechecking` | Đang kiểm tra lại theo tùy chọn mới… | Khi `validating` ở bước 3 |
| `confirm.start` | Bắt đầu nhập | Nút chính |
| `dialog.title` | Xác nhận nhập {total} tờ khai | AlertDialog |
| `dialog.description` | Hệ thống sẽ thêm mới {toInsert} và cập nhật {toUpdate} tờ khai. Dữ liệu được hợp nhất vào danh sách hiện có; tờ khai đã rà soát không bị ghi đè. | AlertDialog |
| `dialog.descriptionEcus` | Hệ thống sẽ lấy lại dữ liệu ECUS trong khoảng {from} – {to} và hợp nhất vào danh sách hiện có. Tờ khai đã rà soát không bị ghi đè. | AlertDialog (ECUS) |
| `dialog.cancel` | Hủy | AlertDialogCancel |
| `dialog.confirm` | Nhập dữ liệu | AlertDialogAction |

### Bước 4 — Tiến độ và kết quả

| Key | Tiếng Việt | Ngữ cảnh |
|---|---|---|
| `progress.title` | Đang nhập dữ liệu | h2 |
| `progress.running` | Đang xử lý dữ liệu… | Nhãn mặc định |
| `progress.steps.connecting` | Đang kết nối ECUS… | `job.step` |
| `progress.steps.querying` | Đang truy vấn dữ liệu ECUS… | `job.step` |
| `progress.steps.processing` | Đang ghi tờ khai… | `job.step` |
| `progress.steps.completed` | Đang hoàn tất… | `job.step` |
| `progress.file.writing` | Đang ghi {count} tờ khai… | Nguồn Excel |
| `progress.file.keepOpen` | Vui lòng giữ trang này mở cho đến khi hoàn tất. | Nguồn Excel |
| `progress.elapsed` | Đã chạy {time} | Meta |
| `progress.indeterminate` | Đang xử lý, chưa xác định tiến độ | `aria-valuetext` |
| `progress.background` | Chạy nền | Nút (ECUS) |
| `progress.backgroundHint` | Bạn có thể chuyển sang việc khác; tiến độ vẫn được theo dõi. | Mô tả |
| `progress.backgroundBanner` | Đang đồng bộ ECUS ở chế độ nền. | Banner khi `runInBackground` |
| `result.doneTitle` | Nhập dữ liệu hoàn tất | h2 |
| `result.failedTitle` | Nhập dữ liệu thất bại | h2 |
| `result.stats.imported` | Thêm mới | Thẻ kết quả |
| `result.stats.updated` | Cập nhật | Thẻ kết quả |
| `result.stats.skipped` | Bỏ qua | Thẻ kết quả |
| `result.stats.reviewLocked` | Bị khóa | Thẻ kết quả |
| `result.meta` | Lô {jobId} · {time} · người nhập: {actor} | Meta |
| `result.atomicNote` | Không có tờ khai nào được ghi (lô nhập được ghi trong một giao dịch). | Lỗi nguồn Excel |
| `result.errorCode` | Mã lỗi: {code} | Chi tiết lỗi |
| `result.openList` | Xem trong danh sách | Nút |
| `result.importAnother` | Nhập lô khác | Nút |
| `result.retry` | Thử lại | Nút |
| `result.backToReview` | Quay lại xác nhận | Nút |
| `result.recheck` | Kiểm tra lại | Nút khi `preview_stale` |
| `result.announceDone` | Nhập dữ liệu hoàn tất: thêm mới {imported}, cập nhật {updated}. | Live region |
| `result.announceFailed` | Nhập dữ liệu thất bại. {message} | Live region |
| `background.label` | Đồng bộ ECUS | `backgroundOperationsStore` |

### Toast

| Key | Tiếng Việt | Loại |
|---|---|---|
| `toast.importDone` | Đã nhập xong: thêm mới {imported}, cập nhật {updated}, bỏ qua {skipped}. | success |
| `toast.importFailed` | Nhập dữ liệu thất bại: {message} | error |
| `toast.runningInBackground` | Đồng bộ ECUS tiếp tục chạy nền. Bạn sẽ nhận thông báo khi xong. | info |
| `toast.templateDownloaded` | Đã tải file mẫu. | success |
| `toast.issuesDownloaded` | Đã tải danh sách dòng lỗi. | success |
| `toast.deleteDone` | Đã xoá {count} tờ khai. | success |
| `toast.restoreDone` | Đã khôi phục {count} tờ khai. | success |
| `toast.partialSkipped` | {count} tờ khai bị bỏ qua vì đã rà soát hoặc không tìm thấy. | warning |
| `toast.reviewDone` | Đã đánh dấu rà soát {count} tờ khai. | success |
| `toast.unreviewDone` | Đã bỏ đánh dấu rà soát {count} tờ khai. | success |
| `toast.duplicatesResolved` | Đã xử lý {groups} nhóm trùng, xoá {removed} bản ghi. | success |

### Lỗi (frontend)

| Key | Tiếng Việt | Khi nào |
|---|---|---|
| `errors.fileType` | Chỉ hỗ trợ file Excel định dạng .xlsx hoặc .xlsm. | Đuôi sai |
| `errors.fileTooLarge` | File vượt quá {maxMb} MB. Vui lòng tách nhỏ hoặc xoá bớt sheet trước khi nhập. | > 5MB |
| `errors.fileEmpty` | File rỗng. Vui lòng chọn file khác. | size 0 |
| `errors.fileRead` | Không thể đọc file Excel. Vui lòng thử lại hoặc kiểm tra định dạng file. | Parser lỗi |
| `errors.noSheet` | File Excel không chứa sheet dữ liệu nào. | `no_sheet` |
| `errors.noRows` | File Excel không có dữ liệu tờ khai. | `no_rows` |
| `errors.tooManyRows` | File chứa {rows} dòng, vượt giới hạn {maxRows} dòng cho mỗi lần nhập. Vui lòng tách file. | `too_many_rows` |
| `errors.dateRequired` | Vui lòng chọn ngày. | ECUS |
| `errors.dateOrder` | "Đến ngày" phải sau hoặc bằng "Từ ngày". | ECUS |
| `errors.dateFuture` | "Đến ngày" không được sau hôm nay. | ECUS |
| `errors.dateRangeTooLong` | Khoảng ngày tối đa 31 ngày. | ECUS |
| `errors.invalidMst` | MST không hợp lệ: {values}. MST gồm 10 hoặc 13 chữ số. | ECUS, settings |
| `errors.validation` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại. | 400 `VALIDATION_FAILED`/`invalid_request` |
| `errors.invalidJson` | Dữ liệu gửi lên không đúng định dạng JSON. | 400 `invalid_json` |
| `errors.authRequired` | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. | 401 |
| `errors.forbidden` | Bạn không có quyền thực hiện thao tác này. | 403 không có message server |
| `errors.notFound` | Không tìm thấy dữ liệu yêu cầu. | 404 |
| `errors.previewStale` | Dữ liệu nguồn đã thay đổi kể từ lúc kiểm tra. Vui lòng kiểm tra lại trước khi nhập. | 409 `preview_stale` |
| `errors.reviewLocked` | Tờ khai đã rà soát chỉ quản trị viên mới được chỉnh sửa. | 409 `review_locked` |
| `errors.payloadTooLarge` | Dữ liệu gửi lên vượt giới hạn 8 MB. Vui lòng tách file thành nhiều phần nhỏ hơn. | 413 |
| `errors.server` | Máy chủ gặp lỗi khi xử lý. Vui lòng thử lại sau ít phút. | 500 |
| `errors.unavailable` | Chức năng này chưa sẵn sàng trên máy chủ. Vui lòng liên hệ quản trị viên. | 503 |
| `errors.network` | Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại. | `fetch` ném lỗi |
| `errors.pollFailed` | Mất kết nối khi theo dõi tiến độ. Job có thể vẫn đang chạy — xem tab Lịch sử nhập. | Poll lỗi 3 lần |
| `errors.jobNotFound` | Không tìm thấy job đồng bộ. Job có thể đã bị xoá khỏi lịch sử. | Poll 404 |
| `errors.jobStale` | Job đồng bộ không cập nhật trạng thái quá 15 phút nên đã bị đánh dấu thất bại. Vui lòng chạy lại. | `job_stale` |
| `errors.unknown` | Đã xảy ra lỗi không xác định. Vui lòng thử lại. | Fallback |

### Lịch sử nhập

| Key | Tiếng Việt | Ngữ cảnh |
|---|---|---|
| `history.title` | Lịch sử nhập | h2 |
| `history.refresh` | Làm mới | Nút |
| `history.lastLoaded` | Cập nhật {time} | Meta |
| `history.scopeOwn` | Chỉ hiển thị các lô do bạn nhập từ file Excel. | Meta khi `scope = own` |
| `history.filters.source` | Nguồn | Select label |
| `history.filters.status` | Trạng thái | Select label |
| `history.filters.all` | Tất cả | Option |
| `history.source.file` | Excel | Badge/option |
| `history.source.ecus` | ECUS | Badge/option |
| `history.status.queued` | Đang chờ | Badge info |
| `history.status.running` | Đang chạy | Badge info |
| `history.status.active` | Đang chạy | Option lọc |
| `history.status.completed` | Hoàn tất | Badge success |
| `history.status.failed` | Thất bại | Badge destructive |
| `history.columns.startedAt` | Bắt đầu | Cột |
| `history.columns.source` | Nguồn | Cột |
| `history.columns.actor` | Người chạy | Cột |
| `history.columns.scope` | Phạm vi / Tệp | Cột |
| `history.columns.status` | Trạng thái | Cột |
| `history.columns.imported` | Thêm mới | Cột |
| `history.columns.updated` | Cập nhật | Cột |
| `history.columns.skipped` | Bỏ qua | Cột |
| `history.columns.locked` | Bị khóa | Cột |
| `history.columns.duration` | Thời lượng | Cột |
| `history.tableCaption` | Lịch sử các lô nhập tờ khai | `<caption>` |
| `history.rangeValue` | {from} – {to} | Cột Phạm vi (ECUS) |
| `history.empty.title` | Chưa có lô nhập nào | EmptyState |
| `history.empty.description` | Các lần nhập file Excel và đồng bộ ECUS sẽ hiển thị tại đây. | EmptyState |
| `history.empty.action` | Nhập dữ liệu | EmptyState action |
| `history.filterEmpty` | Không có lô nhập nào khớp bộ lọc. | Lọc rỗng |
| `history.loadError` | Không tải được lịch sử nhập. {message} | ImportErrorSummary |

### Cấu hình nguồn

| Key | Tiếng Việt | Ngữ cảnh |
|---|---|---|
| `settings.title` | Cấu hình nguồn | h2 |
| `settings.sections.connection` | Kết nối ECUS | Nav |
| `settings.sections.filters` | Lọc MST và lịch đồng bộ | Nav |
| `settings.sections.coCodes` | Mã C/O | Nav |
| `settings.sections.coMonitor` | Đối soát C/O | Nav |
| `settings.sections.alerts` | Cảnh báo tờ khai | Nav |
| `settings.sectionSelect` | Chọn mục cấu hình | Select mobile |
| `settings.save` | Lưu cấu hình | Nút (chung) |
| `settings.saving` | Đang lưu… | Nút busy |
| `settings.saved` | Đã lưu cấu hình. | Toast success |
| `settings.reset` | Hoàn tác thay đổi | Nút phụ |
| `settings.unsaved` | Có thay đổi chưa lưu | Badge warning |
| `settings.unsavedConfirm` | Bạn có thay đổi chưa lưu. Rời mục này sẽ mất các thay đổi đó. | `useUnsavedChangesGuard` |
| `settings.loadError` | Không tải được cấu hình. {message} | Lỗi |
| `settings.connection.server` | Máy chủ SQL Server | Label |
| `settings.connection.port` | Cổng | Label |
| `settings.connection.database` | Cơ sở dữ liệu | Label |
| `settings.connection.user` | Tài khoản | Label |
| `settings.connection.password` | Mật khẩu | Label |
| `settings.connection.passwordKept` | (giữ nguyên nếu để trống) | Placeholder khi `hasPassword` |
| `settings.connection.passwordNew` | Nhập mật khẩu | Placeholder khi chưa có |
| `settings.connection.timeout` | Thời gian chờ truy vấn (giây) | Label |
| `settings.connection.encrypt` | Mã hoá kết nối | Switch |
| `settings.connection.trustCert` | Tin cậy chứng chỉ máy chủ | Switch |
| `settings.connection.test` | Kiểm tra kết nối | Nút |
| `settings.connection.testNeedsSave` | Lưu cấu hình trước khi kiểm tra kết nối. | Tooltip khi disabled |
| `settings.connection.testOk` | Kết nối ECUS thành công. | Kết quả |
| `settings.connection.testFailed` | Không kết nối được ECUS: {message} | Kết quả |
| `settings.connection.required` | Vui lòng nhập {field}. | Lỗi trường |
| `settings.filters.include` | Chỉ đồng bộ các MST | Textarea |
| `settings.filters.exclude` | MST loại trừ | Textarea |
| `settings.filters.mstHint` | Mỗi dòng một MST, hoặc cách nhau bằng dấu phẩy. | Mô tả |
| `settings.filters.invalidMst` | MST không hợp lệ: {values}. | Lỗi trường |
| `settings.filters.enabled` | Bật đồng bộ định kỳ | Switch |
| `settings.filters.scheduleMode` | Tần suất | Select |
| `settings.filters.modeMinutes` | Mỗi N phút | Option |
| `settings.filters.modeHours` | Mỗi N giờ | Option |
| `settings.filters.modeDaily` | Hằng ngày | Option |
| `settings.filters.modeCustom` | Tùy chỉnh (cron) | Option |
| `settings.filters.value` | Giá trị N | Input |
| `settings.filters.time` | Giờ chạy | Input time |
| `settings.filters.cron` | Biểu thức cron | Input |
| `settings.filters.cronHint` | Ví dụ: 0 3 * * * (3 giờ sáng mỗi ngày). | Mô tả |
| `settings.filters.rangeDays` | Khoảng mặc định (số ngày) | Input |
| `settings.filters.monthFirst` | Ngày trong ECUS dạng MM/DD/YYYY | Switch |
| `settings.coCodes.whitelist` | Mã ưu tiên có C/O | Textarea |
| `settings.coCodes.blacklist` | Mã không tính C/O | Textarea |
| `settings.coCodes.hint` | Mỗi dòng một mã. Để trống nếu không dùng. | Mô tả |
| `settings.coCodes.conflict` | Mã {codes} có trong cả hai danh sách. | Lỗi |
| `settings.coMonitor.enabled` | Bật đối soát C/O tự động | Switch |
| `settings.coMonitor.cron` | Lịch chạy (cron) | Input |
| `settings.coMonitor.rangeDays` | Số ngày đối soát | Input |
| `settings.coMonitor.threshold` | Ngưỡng cảnh báo chênh lệch | Input |
| `settings.coMonitor.sampleLimit` | Số mẫu chênh lệch lưu lại | Input |
| `settings.coMonitor.runNow` | Chạy đối soát ngay | Nút |
| `settings.coMonitor.lastRun` | Lần chạy gần nhất: {time} · kiểm tra {checked} tờ khai · chênh lệch {mismatch} | Meta |
| `settings.coMonitor.never` | Chưa chạy lần nào | Meta |
| `settings.coMonitor.runDone` | Đã chạy đối soát C/O. | Toast |
| `settings.alerts.enabled` | Bật cảnh báo tờ khai thiếu thông tin | Switch |
| `settings.alerts.thresholdDays` | Cảnh báo sau (ngày) | Input |
| `settings.alerts.autoResolve` | Tự đóng cảnh báo khi tờ khai đã rà soát | Switch |
| `settings.alerts.channel` | Kênh gửi | Chỉ đọc |

### Tab Danh sách (thao tác đã chuyển API)

| Key | Tiếng Việt | Ngữ cảnh |
|---|---|---|
| `list.delete.confirmTitle` | Xoá {count} tờ khai? | AlertDialog xoá mềm |
| `list.delete.confirmDescription` | Tờ khai sẽ chuyển vào mục "Tờ khai đã xoá" và có thể khôi phục. | AlertDialog |
| `list.hardDelete.confirmTitle` | Xoá vĩnh viễn {count} tờ khai? | AlertDialog |
| `list.hardDelete.confirmDescription` | Thao tác này không thể hoàn tác. Tờ khai bị xoá khỏi hệ thống. | AlertDialog (đúng nghĩa không hoàn tác) |
| `list.delete.confirm` | Xoá | Nút destructive |
| `list.hardDelete.confirm` | Xoá vĩnh viễn | Nút destructive |

### Bảng thuật ngữ

| Thuật ngữ dùng trong UI | Nghĩa | Không dùng |
|---|---|---|
| Nhập liệu / Nhập dữ liệu | Đưa tờ khai vào hệ thống (file hoặc ECUS) | Import, Upload |
| Đồng bộ ECUS | Lấy tờ khai từ cơ sở dữ liệu ECUS | Sync |
| Kiểm tra | Chạy thử phía server, không ghi (dry-run) | Preview, Xem trước |
| Lô nhập | Một lần nhập (một file hoặc một lần đồng bộ), ứng với một job | Batch, Job (trên UI chỉ dùng "Lô"; mã job hiển thị ở meta) |
| Thêm mới | Tờ khai chưa có, sẽ được tạo | Insert |
| Cập nhật | Tờ khai đã có và có trường thay đổi | Upsert, Update |
| Không đổi | Tờ khai đã có, không có thay đổi | Skip |
| Bỏ qua | Tổng không đổi + dòng lỗi + bị lọc theo MST (số `skipped` của server) | |
| Bị khóa | Tờ khai đã rà soát, server không ghi đè | Locked |
| Dòng lỗi | Dòng thiếu số tờ khai hoặc ngày tờ khai | Invalid |
| Hợp nhất | Cách ghi của v4: chỉ thêm/cập nhật, không xoá dữ liệu có sẵn | Ghi đè, Overwrite |
| Rà soát | Đánh dấu tờ khai đã kiểm tra (alerts review) | Review |
| Xoá / Xoá vĩnh viễn / Khôi phục | Xoá mềm / xoá hẳn / đưa tờ khai đã xoá mềm trở lại | Soft delete, Hard delete |
| Số tờ khai (Số TK) | 12 số đầy đủ; khóa nội bộ dùng 11 số + nhánh | |
| MST | Mã số thuế doanh nghiệp, 10 hoặc 13 chữ số | |
| Chạy nền | Tiếp tục theo dõi job ECUS khi người dùng làm việc khác | Background |

Viết hoa: chỉ chữ đầu câu/nhãn ("Nhập dữ liệu", không "Nhập Dữ Liệu"). Chữ "xoá" viết thống nhất dạng "xoá" theo chuỗi server sẵn có (`DeclarationsController.ts:237`).

## Accessibility và responsive

### Checklist accessibility (mỗi mục có cách kiểm)

| # | Yêu cầu | Hiện thực | Cách kiểm | Req |
|---|---|---|---|---|
| A1 | Một h1 duy nhất, h2 cho bước/section | `PageLayout` h1; mỗi bước/tab có h2 | `getAllByRole('heading', { level: 1 })` có độ dài 1 | 3.1, 8.2 |
| A2 | Tab dùng bàn phím | Radix Tabs: mũi tên trái/phải, Home/End | userEvent `{ArrowRight}` đổi focus + chọn tab | 8.2 |
| A3 | Stepper đọc được | `<ol aria-label>`, `aria-current="step"`; mobile `role="progressbar"` có `aria-valuenow/min/max` | query `aria-current="step"` | 4.1, 8.2 |
| A4 | Focus khi đổi bước | h2 bước mới `tabIndex={-1}` nhận focus | `expect(document.activeElement).toBe(heading)` | 8.2 |
| A5 | Focus nhìn thấy | `focus-visible:ring-2 ring-ds-accent-ring ring-offset-2` trên mọi control tự viết; shadcn đã có | snapshot class + kiểm tay | 8.2 |
| A6 | Dropzone dùng được không cần kéo thả | Nút "Chọn file" thật + `<input type=file>` có `<label>` | `getByLabelText` input file; upload bằng `userEvent.upload` | 4.2, 8.2 |
| A7 | Nhãn cho mọi input | `<Label htmlFor>`; input lỗi có `aria-invalid="true"` + `aria-describedby` trỏ id thông báo lỗi | vitest-axe không có vi phạm `label` | 8.2 |
| A8 | Tóm tắt lỗi | `ImportErrorSummary role="alert" tabIndex={-1}`, focus khi xuất hiện; mục lỗi trường là link `#field-id` | focus vào summary sau submit lỗi | 8.3 |
| A9 | Một live region | `ImportLiveRegion` (`role="status" aria-live="polite" aria-atomic="true"`) duy nhất; toast Sonner không thay live region cho thông tin quan trọng | đếm `[aria-live]` do trang tạo = 1 (không tính Sonner) | 8.3 |
| A10 | Không thành công im lặng | Mọi thao tác ghi kết thúc bằng toast + announce, hoặc thông báo lỗi tại chỗ | test từng luồng có toast/announce | 4.8 |
| A11 | Trạng thái không chỉ bằng màu | Badge có icon + chữ | test badge chứa text | 8.2 |
| A12 | Tương phản ≥ 4.5:1 | Chữ chỉ dùng `--ds-text-primary/secondary/muted`, `--ds-accent-strong`, `--ds-info`, `--ds-destructive`, `--ds-success-text`, `--ds-warning-text` | test `tests/importWorkspace.contrast.test.tsx` tính tỉ lệ cho cặp hex đã liệt kê | 8.2 |
| A13 | Disabled rõ ràng | `disabled` + `disabled:opacity-50 disabled:cursor-not-allowed`; lý do disable nằm ở text liên kết `aria-describedby` | test nút "Tiếp tục" có `aria-describedby` khi 0 hàng | 8.2 |
| A14 | Hộp thoại | `AlertDialog`: focus trap, Esc đóng (trừ khi `pending`), trả focus về nút mở | test focus quay về "Bắt đầu nhập" sau Hủy | 4.5, 8.2 |
| A15 | Bảng | `<table>` semantic với `<caption className="sr-only">`, `<th scope="col">` | vitest-axe | 8.2 |
| A16 | Giảm chuyển động | Chỉ dùng `motion-safe:` cho spinner; không transition vị trí; `src/App.css:171` đã tắt animation khi reduce | kiểm class `motion-safe:animate-spin` | 8.4 |
| A17 | Vùng chạm | Nút/inputs chính `h-11` ở `< sm` | kiểm class | 8.5 |
| A18 | `cursor-pointer` | Mọi phần tử bấm được tự viết (thẻ nguồn, dropzone, chip) có `cursor-pointer` | kiểm class | 8.1 |
| A19 | Ngôn ngữ | Chuỗi từ copy deck; `lang="vi"` có sẵn ở `index.html` (xác minh khi làm) | test copy | 8.6 |
| A20 | Kiểm tra tự động | `vitest-axe` (`package.json:165`) chạy trên trang ở từng tab và từng bước wizard | `tests/importWorkspace.a11y.test.tsx` | 8.2 |

### Hành vi theo breakpoint

| Thành phần | 375 (mặc định) | 768 (`md`) | 1024 (`lg`) | 1440 (`2xl` / ≥1440) |
|---|---|---|---|---|
| Khung nội dung | `px-0` trong `PageLayout` (`p-6` của `PageLayout`), mọi khối full width | như 375 | như 375 | `mx-auto max-w-[1440px]` |
| TabsList | Cuộn ngang `overflow-x-auto`, không xuống dòng, trigger `h-11` | trigger `h-9` | như 768 | như 768 |
| Stepper | Chỉ "Bước x/4 · nhãn" + progressbar | `<ol>` ngang đủ 4 bước | như 768 | như 768 |
| Footer wizard | `sticky bottom-0`, nút full width xếp dọc, nút chính trên | tĩnh, ngang, `justify-between` | như 768 | như 768 |
| Thẻ nguồn | Xếp dọc | 2 cột | 2 cột, `max-w-3xl` | như 1024 |
| Dropzone | Cao 160px, chữ "Chạm để chọn file Excel" khi `pointer: coarse` | Cao 192px | như 768 | như 768 |
| Khoảng ngày ECUS | 2 input xếp dọc | 2 input cùng hàng | như 768 | như 768 |
| Thẻ thống kê | `grid-cols-2` | `grid-cols-3` | `grid-cols-6` | `grid-cols-6` |
| Bảng kiểm tra | `overflow-x-auto`, `min-w-[720px]`; 4 cột đầu hiển thị trước | như 375 | Bảng vừa khung, không cuộn ngang ở 1024 khi ẩn cột "Loại hình" (`hidden xl:table-cell`) | Đủ cột |
| Lọc trạng thái | ToggleGroup cuộn ngang | Một hàng | Một hàng | Một hàng |
| Lịch sử | Danh sách thẻ | Bảng (ẩn cột Thời lượng, Bị khóa: `hidden lg:table-cell`) | Bảng đủ cột | Bảng đủ cột |
| Settings | `Select` chọn section ở đầu, form 1 cột | `Select` + form 2 cột (`md:grid-cols-2`) | Nav trái 220px `sticky top-4` + form 2 cột | như 1024 |
| AlertDialog | `w-[calc(100%-2rem)]`, nút xếp dọc | `max-w-lg`, nút ngang | như 768 | như 768 |

## Danh sách gỡ bỏ

Thực hiện trong **task dọn dẹp riêng** sau khi chuyển route (Rollout giai đoạn 4). Trước khi xoá mỗi file chạy `rtk grep "<TênComponent>" src tests` để chắc không còn import; còn import ngoài danh sách thì dừng và báo.

### Gỡ thành phần UI theo Req 9

| Req | Thành phần | Vị trí | Hành động |
|---|---|---|---|
| 9.1 | Checkbox "Upsert theo 11 số đầu của Số tờ khai" | `src/components/dataImporter/DataImporterListControlsPanel.jsx:71-78`, props `upsert11`, `onUpsert11Change` (`:20`, `:33`) | Xoá |
| 9.1 | State và nhánh cắt `so_tk` | `useDataImporterContainerProps.js:121`, `:340`, `:688`, `:699`; `useDataImporterImportPreview.js:116`, `:133-149`; `useDataImporterSessionController.js:102`, `:274`; `dataImporterShellProps.js:81`, `:92`, `:235`, `:248` | Xoá; `effectivePreviewRows = rawRows` |
| 9.2 | Checkbox "Ghi đè toàn bộ dữ liệu hiện có" | `DataImporterListControlsPanel.jsx:79-89`, props `canOverwriteData`, `overwrite`, `onOverwriteToggle` | Xoá |
| 9.2 | State/handler ghi đè | `useDataImporterContainerProps.js:120`, `:339-340`, `:690`, `:700`; `useDataImporterListPreferences.js:124-143`; `useDataImporterImportPreview.js:152-153`, `:159`, `:191-194`; `useDataImporterImportFlow.js:30-31`, `:336-341`; `useDataImporterWorkflowSession.js:24-26`, `:168-170` | Xoá |
| 4.5 | Checkbox "Tự gán nhân viên theo MST nếu trống (ON)" ở ListControls | `DataImporterListControlsPanel.jsx:62-69`, props `autoAssignStaff`, `onAutoAssignStaffChange` | Xoá khỏi ListControls (đã có ở Bước 3) |
| 9.3 | Tab "Xem trước", placeholder "Lịch sử", `WorkflowStageSection` | `DataImporterShell.jsx:48-74`, `:137-142`, `:239-261` | Xoá cả file `DataImporterShell.jsx` |
| 9.3 | Header thứ hai "Quản lý Nhập liệu" | `DataImporterWorkflowGuide.jsx` (cả file) | Xoá file |
| 9.3 | `PageHeader` "Import dữ liệu" | `DataImporterShell.jsx:153-162` | Xoá cùng file |
| 9.4 | Nút "Hiển thị dữ liệu đã lưu" | `DataImporterFileActions.jsx:62-65` | Xoá cả file `DataImporterFileActions.jsx` |

### File xoá hẳn

| File | Thay thế bởi | Ghi chú |
|---|---|---|
| `src/components/dataImporter/DataImporterShell.jsx` | `ImportWorkspacePage.tsx` | |
| `src/components/dataImporter/dataImporterShellProps.js` | — | Chỉ phục vụ shell; giữ phần `listControlsPanelProps` bằng cách chuyển vào `ImportListTab.tsx` nếu còn cần |
| `src/components/dataImporter/DataImporterWorkflowGuide.jsx` | — | Code chết |
| `src/components/dataImporter/dataImporterWorkflowGuideState.js` | `importWorkspaceFocusTargets.ts` | Sửa `src/components/appShell/appShellWorkflowState.js:1` trước |
| `src/components/dataImporter/DataImporterFileActions.jsx` | `ExcelSourcePanel.tsx` | |
| `src/components/dataImporter/DataImporterImportPreviewSummary.jsx` | `ImportPreviewSummary.tsx` | |
| `src/components/dataImporter/DataImporterSyncConfigPanel.jsx` | `EcusConnectionForm.tsx`, `EcusFilterScheduleForm.tsx` | |
| `src/components/dataImporter/DataImporterCoCodeConfigPanel.jsx` | `CoCodeConfigForm.tsx` | |
| `src/components/dataImporter/DataImporterMonitoringPanel.jsx` | `CoDiscrepancyMonitorForm.tsx`, `DeclarationAlertConfigForm.tsx` | |
| `src/components/dataImporter/dataImporterSyncPanelProps.js`, `useDataImporterSync.js`, `useDataImporterCoMonitoring.js` | API mới | Xoá nếu grep không còn import ngoài file bị xoá |
| `src/components/dataImporter/dataImporterFileCommit.js` (chỉ phần chia lô) | `importWorkspaceApi.commitFile` | Giữ `toFileImportRow`; xoá `chunkFileImportRows`, `commitFileImportRows`, `FILE_IMPORT_CHUNK_*`; cập nhật `tests/dataImporterFileCommit.test.js` |
| `src/components/ecus-sync/EcusSyncTab.tsx`, `ConfigPanel.tsx`, `ControlsBar.tsx`, `ProgressIndicator.tsx`, `ErrorPresenter.tsx`, `TimeoutControl.tsx`, `index.ts` | Wizard + settings | |
| `src/hooks/useEcusSyncTab.ts`, `src/hooks/useEcusPolling.ts` | `useImportWizardEffects.ts`, `useImportJobPoller.ts` | Kiểm tra `useEcusPolling` không còn caller |
| `tests/ConfigPanel.test.tsx`, `tests/ControlsBar.test.tsx`, `tests/useEcusSyncTab.test.ts` và test khác chỉ test file bị xoá | Test mới | |
| Các `it.skip` liên quan ECUS trong `tests/dataImporter.preview.test.jsx:599-713` | `tests/importWizard.flow.test.tsx` | Xoá test skip; phần còn lại của file cập nhật theo ListTab |

### Dọn tham số thừa

- `src/components/dataImporter/useDataImporterWorkflowSession.js`: bỏ `isAdminRole` (`:15`, `:171`) và `saveDeclRows` (`:61`, `:196`) nếu sau khi xoá luồng import cũ không còn dùng; cập nhật caller `useDataImporterSessionController.js`.
- `src/components/DataImporter.tsx`: bỏ nhánh v1 và `IMPORT_UI_QUERY_PARAM`.
- `src/components/dataImporter/useDataImporterImportFlow.js`: xoá `handleFileChange`/`handleImport` cũ khi tab Danh sách không còn dùng (wizard thay thế); nếu file chỉ còn phần này thì xoá cả file.

## Kế hoạch chuyển đường ghi decl_rows_v1

Gốc lỗi: `writeSharedSyncValue` chỉ hỗ trợ `team_roster_v1` và `kpi_command_center_pins_v1` (`server-v4/src/app/shared-sync/sharedSyncStorage.ts:129-150`); `PUT /shared-sync/storage/decl_rows_v1` và `import_logs_v1` luôn 404. Mọi hàm dưới đây phải chuyển sang API v4 và cập nhật cache cục bộ bằng `updateCachedItem` (`src/lib/storageClient.js:45`) hoặc `refreshDeclRowsFromServer()`; không gọi `setItem` cho 2 key này.

| # | Hàm | File:dòng | Cách gọi hiện tại | API đích | Thay đổi server | Req |
|---|---|---|---|---|---|---|
| W1 | `updateDeclRowFields` | `src/lib/declMutationStore.js:208-295` (ghi `:266`); wrapper `src/lib/storeRuntime.js:1396-1406`; caller `src/components/dataImporter/useDataImporterSavedEdits.js:136` | `persistAndAnnotateDeclRows` → `setItem(DECL_KEY)` | `PATCH /api/v4/declarations/:key` (`encodeURIComponent(key)`), body = field đã sanitize | Không | 7.1 |
| W2 | `saveDeclRowDiffs` | `declMutationStore.js:33-206` (gọi `patchDeclRows` `:165`); `src/lib/storageClient.js:82-100` | `PATCH /shared-sync/declarations` — **đang hoạt động** (`sharedSyncRoutes.ts:114-141`) | Giữ | 403 thay 500 (RV-37) | 7.1 |
| W3 | `softDeleteDeclRows` | `declMutationStore.js:296-378` (ghi `:350`); caller `useDataImporterRowMutations.js:69` | `persistAndAnnotateDeclRows` | `POST /imports/delete {mode:'soft'}` | N3 | 7.2 |
| W4 | `hardDeleteDeclRows` | `declMutationStore.js:379-449` (ghi `:423`); caller `useDataImporterRowMutations.js:145` | như trên | `POST /imports/delete {mode:'hard'}` | N3 | 7.2 |
| W5 | `restoreDeclRows` | `declMutationStore.js:450-504` (gọi `updateDeclRowFields(…{deleted_at:null})` `:466`); caller `useDataImporterRowMutations.js:341` | Gián tiếp qua W1 (PATCH schema không nhận `deleted_at`) | `POST /imports/restore` | N4 | 7.2 |
| W6 | `markDeclRowsReviewed` / `unmarkDeclRowsReviewed` | `declMutationStore.js:505-550` (ghi `:539`), `:551-598` (ghi `:583`); caller `useDataImporterReviewActions.js:50`, `:116` | `writeDeclRows` trước, alerts API sau | Chỉ `POST /imports/alerts/review` / `unreview` (`declarationsAlertsService.ts:63-90` đã gọi `store.markDeclarationsReviewed`); dùng `result.updated` để báo | Không | 7.3 |
| W7 | `handleConfirmDuplicateRemoval` | `src/components/dataImporter/useDataImporterDuplicateReview.js:197-355` (ghi `:319-324`, không `await`) | `saveDeclRows(nextRows, {overwrite:true})` | `POST /imports/duplicates/resolve` (gửi `keeperPatch` thay vì cả mảng hàng) | N5, N6 | 7.4 |
| W8 | `upsertHQAgencies` | `src/lib/hqAgencies.js:296-380` (`setItem(hqKey)` `:323`, `setItem(hqHistoryKey)` `:221`, `saveDeclRows(...overwrite)` `:362-367`); caller `src/components/HQAgencyManager.tsx:801`, `hqAgencies.js:397`, `:413` | 3 lần ghi shared-sync | Binding mới/đổi → `POST /api/v4/hq-agencies` (từng binding); binding bị bỏ → `DELETE /api/v4/hq-agencies/:taxCode`; lịch sử do server ghi (bỏ `setItem(hqHistoryKey)`); field đại lý trên tờ khai → `PATCH /shared-sync/declarations` theo lô 200 key `{ key, updates: { agency } }` chỉ cho hàng có `agency` đổi | Không (xác minh body `POST` theo `buildHqBindingDocument`) | 7.5 |
| W9 | `getDeclRowsRaw` | `src/lib/declReadStore.js:13-33` (`setItem` không `await` `:20`) | Ghi lại khi chuẩn hoá khác chuỗi gốc → 404 và unhandled rejection | `updateCachedItem(declKey, serialized)` (không gọi mạng) | Không | 7.6 |
| W10 | `pushImportLog` | `src/lib/storeRuntime.js:1506-1589` (`setItem('import_logs_v1')` `:1586`); caller `useDataImporterImportFlow.js:388` | Ghi log 404 | Xoá lệnh ghi; hàm thành no-op có `console.debug`; lịch sử dùng `GET /imports/jobs` | N2 + job file | 7.6 |
| W11 | `setData` | `storeRuntime.js:1452-1456`; caller `src/lib/rules.js:1677` (`recalcKPIFrom`, `:1649`) | `saveDeclRows(rows, {overwrite:true})` | Chỉ cập nhật cache (`updateCachedItem(DECL_KEY, …)`); không ghi server (QĐ-04) | Không | 7.6 |
| W12 | `saveDeclRows` | `storeRuntime.js:1368-1381` → `src/lib/declWriteStore.js:412` → `writeDeclRows` `storeRuntime.js:1051-1058` (`setItem` `:1055`) | Ghi cả mảng | Sau W1–W11: `saveDeclRows` ném `Error('saveDeclRows không còn được hỗ trợ trên máy chủ v4. Dùng API /api/v4/declarations.')`; xoá ở task dọn dẹp khi không còn caller | Không | 7.6 |
| W13 | `persistAndAnnotateDeclRows`, `writeDeclRows` | `storeRuntime.js:1331-1352`, `:1051-1058` | `setItem(DECL_KEY)` | Xoá sau W1, W3, W4, W6 | Không | 7.6 |

Thứ tự làm: W9 → W6 → W1 → W3/W4/W5 (sau N3/N4) → W7 (sau N5/N6) → W8 → W10 → W11 → W12/W13. Mỗi bước có test riêng, chạy được độc lập.

Sau mỗi thao tác ghi thành công trong tab Danh sách: gọi `refreshDeclRowsFromServer()` rồi `loadSavedRows({ bypassConfirm: true })` (như luồng hiện tại `useDataImporterReviewActions.js:68`), toast theo copy deck. Lỗi: toast lỗi với `messageForImportError`; không cập nhật cache khi lỗi.

Chặn hồi quy (Req 7.6):
- `tests/declWritePathGuard.test.js`: quét tĩnh `src/**/*.{js,jsx,ts,tsx}`; thất bại nếu có `setItem(` với đối số đầu là `DECL_KEY`, `'decl_rows_v1'`, `"decl_rows_v1"`, `LOG_KEY` trong `pushImportLog`, `'import_logs_v1'`. Danh sách ngoại lệ rỗng.
- Test runtime: mock `fetch`, gọi lần lượt W1, W3–W8, W10, W11 qua module thật; assert không request nào có URL chứa `/shared-sync/storage/decl_rows_v1` hoặc `/shared-sync/storage/import_logs_v1` với method `PUT`.
- `tests/server-v4/sharedSyncStorageWriteGuard.test.js`: `writeSharedSyncValue(persistence, 'decl_rows_v1', [])` trả `undefined` (không được mở lại ghi cả mảng).

## Error Handling

| Tình huống | Phát hiện | Hành vi UI | Trạng thái wizard |
|---|---|---|---|
| File sai đuôi / quá 5MB / rỗng | `validateImportFile` | `ImportErrorSummary` dưới dropzone (`errors.fileType`/`fileTooLarge`/`fileEmpty`), focus summary, input file reset | `idle` |
| File hỏng, không sheet, không dòng, > 5.000 dòng | `readImportWorkbook` | Như trên với `errors.fileRead`/`noSheet`/`noRows`/`tooManyRows` | `idle` |
| Có dòng thiếu số TK / sai ngày | Server `issues` | Bước 2 hiện tóm tắt lỗi + CSV; vẫn cho tiếp tục nếu còn hàng hợp lệ | `review` |
| 0 hàng thêm/cập nhật | `hasWork = false` | Nút Tiếp tục disabled + `review.nothingToImport` | `review` |
| Khoảng ngày ECUS sai | `validateEcusParams` | Lỗi tại trường (`aria-invalid`), nút Kiểm tra disabled | `idle` |
| ECUS chưa cấu hình / mất kết nối | `ecus-status` | Badge + `source.ecus.connectionWarning` + link cấu hình | `sourceReady` vẫn cho thử |
| ECUS preview lỗi (timeout, SQL lỗi) | 500 từ E4 | `ImportErrorSummary` ở bước 1 với message server; nút Kiểm tra dùng lại được | `sourceReady` |
| Kết quả ECUS bị giới hạn | `preview.limited` | Cảnh báo `review.limited` | `review` |
| Mảng hàng bị cắt | `preview.rowsTruncated` | Cảnh báo `review.rowsTruncated` | `review` |
| 400 `VALIDATION_FAILED` / `invalid_request` / `invalid_json` | `toImportApiError` | `errors.validation` / `errors.invalidJson` | Trạng thái trước request |
| 401 | status 401 | `errors.authRequired` + toast; không tự chuyển trang | Trạng thái trước request |
| 403 | status 403 | Message server (tiếng Việt) hoặc `errors.forbidden` | Trạng thái trước request |
| 404 job | Poll | `errors.jobNotFound` | `failed` (`stage: poll`) |
| 409 `preview_stale` | Commit | `errors.previewStale`, nút `result.recheck` → `RETRY` → `validating` | `failed` |
| 409 `review_locked` | PATCH / delete / duplicates | Toast `errors.reviewLocked`; hàng giữ nguyên | — |
| 413 | Body > 8MB | `errors.payloadTooLarge` | Trạng thái trước request |
| 500 | Commit file | `errors.server` + `result.atomicNote` (không có dòng nào được ghi) + nút Thử lại | `failed` |
| 503 | `file_import_unavailable` / `lifecycle_unavailable` | `errors.unavailable` | Trạng thái trước request |
| Mất mạng (`fetch` ném) | `TypeError` | `errors.network`; commit file: không biết server đã ghi hay chưa → nút Thử lại an toàn vì ghi là hợp nhất (gửi lại không tạo bản sao) | `failed` |
| Poll lỗi 3 lần liên tiếp | `useImportJobPoller` | `errors.pollFailed` + nút Thử lại (poll lại cùng job) + link tab Lịch sử | `failed` (`stage: poll`) |
| Job `failed` / `job_stale` | `job.status` | Message `job.error.message`; `job_stale` dùng `errors.jobStale` | `failed` |
| Rời trang khi đang xử lý | `beforeunload` | Hộp thoại trình duyệt | — |
| Tải lại trang khi job ECUS chạy | `sessionStorage` | Wizard mở Bước 4, poll tiếp | `committing` (`runInBackground`) |
| Lưu cấu hình lỗi | `useSettingsForm.submit` | `ImportErrorSummary` ở đầu form, giữ draft, không toast thành công | — |
| Rời section settings khi chưa lưu | `dirty` | `settings.unsavedConfirm` qua `useAppDialog` | — |
| Ghi job lỗi khi import file | Server | Import vẫn thành công; server `console.error`; lịch sử thiếu lô đó | — |
| Response tới sau khi đã hủy/đổi bước | `requestId` lệch | Bỏ qua | không đổi |

Ánh xạ trong `messageForImportError(status, code, serverMessage)`: ưu tiên `code` (`preview_stale`, `review_locked`, `payload_too_large`, `invalid_json`, `VALIDATION_FAILED`, `invalid_request`, `auth_required`, `job_stale`, `file_import_unavailable`, `lifecycle_unavailable`), sau đó `status` (400, 401, 403, 404, 409, 413, 500–599), cuối cùng `errors.unknown`. Với 403 và 409 có `serverMessage` tiếng Việt → dùng `serverMessage`. Không bao giờ hiển thị chuỗi bắt đầu bằng `Request body`.

## Correctness Properties

*Property là đặc tính phải đúng với mọi lần chạy hợp lệ; mỗi property dưới đây được kiểm bằng property-based test dùng `fast-check` (`package.json:151`), tối thiểu 200 lần chạy.*

### Property 1: Reducer wizard giữ bất biến

For all chuỗi event ngẫu nhiên (độ dài 1–60, gồm cả event không hợp lệ ở trạng thái hiện tại) áp lên `createInitialWizardState(access)` với `access` ngẫu nhiên: (a) `status ∈ {review, confirm, confirmDialog}` ⇒ `preview !== null`; (b) `status === 'confirmDialog'` hoặc vừa chuyển vào `committing` từ `confirmDialog` ⇒ `hasWork(preview)`; (c) `source === 'file'` ⇒ `access.canUploadFile`, `source === 'ecus'` ⇒ `access.canSyncEcus`; (d) `stepOf(status) ∈ {1,2,3,4}` và chỉ tăng tối đa 1 bước mỗi event, trừ `RESUME_JOB` (1 → 4); (e) event không có trong bảng chuyển trạng thái trả về đúng tham chiếu state cũ.

**Validates: Requirements 4.1, 4.4, 4.5**

### Property 2: Deep-link tab luôn hợp lệ và không phá query của app shell

For all chuỗi query ngẫu nhiên (có/không có `importTab`, `tab`, `section`, param khác) và mọi `visibleTabs` không rỗng: `resolveImportTab(search, visibleTabs) ∈ visibleTabs`; `serializeImportTab(search, t)` giữ nguyên giá trị mọi param khác `importTab`; `resolveImportTab(serializeImportTab(search, t), visibleTabs) === t` với mọi `t ∈ visibleTabs`.

**Validates: Requirements 3.2, 3.3, 3.4**

### Property 3: Bảo toàn số liệu kiểm tra và khớp với kết quả ghi

For all mảng hàng ngẫu nhiên (hợp lệ, thiếu `so_tk`, thiếu `date`, trùng khóa, MST trong/ngoài bộ lọc) và tập tờ khai có sẵn ngẫu nhiên (có/không `reviewed`): `summary.received = toInsert + toUpdate + unchanged + reviewLocked + invalid + filteredByTaxCode`; số dòng `issues` (trước khi cắt) `= invalid`; và với cùng dữ liệu, kết quả `commitFileImport` thỏa `imported = toInsert`, `updated = toUpdate`, `reviewLocked = reviewLocked`, `skipped = unchanged + invalid + filteredByTaxCode`.

**Validates: Requirements 2.1, 4.4, 4.7**

### Property 4: Quyền giao diện không rộng hơn quyền server

For all tổ hợp `role ∈ {staff, lead, manager, admin, giá trị lạ}` và tập `permissions` ngẫu nhiên: `'import' ∈ visibleTabs ⇔ (importUpload || syncManage)`; `canSyncEcus ⇒ syncManage && role ∈ {admin, manager}`; `'history' ∈ visibleTabs ⇔ (syncManage || importUpload)`; không cờ nào là `true` khi `user` null.

**Validates: Requirements 3.4, 5.4**

### Property 5: Lịch poll bị chặn và không giảm

For all dãy `elapsedMs` tăng dần trong [0, 2 giờ]: `nextPollDelay(e) ∈ [2000, 10000]` (lần đầu 1000) và `nextPollDelay` không giảm theo `e`; với mọi dãy phản hồi ngẫu nhiên (thành công/lỗi mạng/404/terminal), poller dừng sau phản hồi terminal hoặc 404 đầu tiên, hoặc sau đúng 3 lỗi mạng liên tiếp.

**Validates: Requirements 4.6**

### Property 6: Không còn ghi decl_rows_v1 / import_logs_v1

For all danh sách key ngẫu nhiên (1–50 key hợp lệ) và field patch ngẫu nhiên, gọi từng hàm ghi đã chuyển (W1, W3–W8, W10, W11) với `fetch` giả: không request nào là `PUT` tới `/shared-sync/storage/decl_rows_v1` hoặc `/shared-sync/storage/import_logs_v1`.

**Validates: Requirements 7.6**

### Property 7: Mọi lỗi API có thông điệp tiếng Việt

For all `status ∈ [0, 599]`, `code` ngẫu nhiên (gồm các code đã biết và chuỗi lạ) và `serverMessage` ngẫu nhiên: `messageForImportError` trả chuỗi không rỗng, không bắt đầu bằng `Request body`, và thuộc tập chuỗi copy deck `errors.*` hoặc bằng `serverMessage` chỉ khi `status ∈ {403, 409}` và `serverMessage` không bắt đầu bằng `Request body`.

**Validates: Requirements 4.8, 8.6**

### Property 8: Bộ mã hóa danh sách MST ổn định

For all danh sách MST hợp lệ ngẫu nhiên (10 hoặc 13 chữ số, có trùng): `parseMstList(formatMstList(values)).values` bằng `values` đã bỏ trùng giữ thứ tự; for all chuỗi nhập ngẫu nhiên, mọi phần tử `values` khớp `^\d{10}(\d{3})?$` và `values ∩ invalid = ∅`.

**Validates: Requirements 6.2**

### Property 9: Lịch sử theo phạm vi quyền

For all tập job ngẫu nhiên (nguồn, chủ sở hữu, trạng thái, thời gian) và actor ngẫu nhiên: actor chỉ có `importUpload` nhận đúng các job `source === 'file' && ownerUsername === actor.username`; actor có `syncManage` nhận mọi job; kết quả luôn sắp `createdAt` giảm dần và dài không quá `limit`.

**Validates: Requirements 5.1, 5.4**

## Testing Strategy

### Lệnh chạy

- Frontend: `rtk vitest run --config vitest.frontend.config.mjs tests/importWorkspace.*.test.tsx tests/importWizard*.test.tsx tests/declWritePathGuard.test.js`.
- Server: `rtk vitest run tests/server-v4 --environment node`.
- Typecheck: `pnpm run typecheck:frontend`, `pnpm run typecheck:server-v4`. Lint: `pnpm lint`, `pnpm run lint:server-v4`.
- Test có property (`fast-check`) là test chạy lâu; chạy riêng khi cần.

### Frontend (`tests/`, jsdom, Testing Library)

| File test | Module | Nội dung chính |
|---|---|---|
| `importWorkspace.mount.test.tsx` | `DataImporter.tsx` | `importUi=v2` render trang mới, 1 h1 "Nhập liệu tờ khai"; mặc định giai đoạn 1 vẫn shell cũ |
| `importWorkspace.page.test.tsx` | `ImportWorkspacePage.tsx` | Tab theo quyền; PermissionBanner; `listRefreshToken` tăng sau `onCommitted`; id focus target trên trigger; focus trigger chọn tab |
| `importWorkspace.access.test.tsx` | `importWorkspaceAccess.ts` | Bảng quyền; Property 4 |
| `importWorkspace.tab.test.tsx` | `useImportWorkspaceTab.ts` | `replaceState` khi không hợp lệ, `pushState` khi bấm, `popstate`; Property 2 |
| `importWizardMachine.test.tsx` | `importWizardMachine.ts` | Từng dòng bảng chuyển trạng thái; Property 1 |
| `importWizard.flow.test.tsx` | `ImportWizard.tsx` + effects | Excel: chọn file → Kiểm tra → lọc → Xác nhận → dialog → kết quả lấy số từ server → `onCommitted` được gọi; đổi "Tự gán" gọi lại `file-preview`; ECUS: mặc định 7 ngày gửi đúng `from/to`, commit gửi `async:true` + `previewHash`, poll tới `completed`, "Chạy nền"; lỗi 409/413/500/mạng |
| `importWizard.review.test.tsx` | Review step | 6 thẻ đúng số; cảnh báo `rowsTruncated`/`limited`; CSV lỗi có BOM và đúng cột; 0 hàng → nút disabled + `aria-describedby` |
| `importWorkspace.excelParsing.test.tsx` | `excelImportParsing.ts`, `importTemplate.ts` | Validate đuôi/cỡ; giữ dòng lỗi với `source_row_number`; header mẫu ánh xạ đúng `mapRow` |
| `importWorkspace.api.test.tsx` | `importWorkspaceApi.ts`, `importApiErrors.ts` | URL/method/body từng hàm; ánh xạ lỗi; Property 7 |
| `importWorkspace.jobPoller.test.tsx` | `useImportJobPoller.ts` | Fake timers: lịch 1s/2s/5s/10s, retry 2/4/8s, dừng terminal/404, tạm dừng khi hidden; Property 5 |
| `importWorkspace.history.test.tsx` | History | Bảng/thẻ, lọc đổi query, poll 5s chỉ khi có job đang chạy, `scope: own`, empty state có hành động |
| `importWorkspace.settings.test.tsx` | Settings forms | Không điền sẵn mật khẩu; `preservePassword` đúng; "Kiểm tra kết nối" disabled khi dirty; cảnh báo chưa lưu khi đổi section; validate MST, C/O trùng |
| `importWorkspace.mstListCodec.test.tsx` | `mstListCodec.ts` | Property 8 |
| `importWorkspace.listTab.test.tsx` | `ImportListTab.tsx` | Không còn 3 checkbox và nút "Hiển thị dữ liệu đã lưu"; reload khi `refreshToken` đổi |
| `importWorkspace.copy.test.tsx` | `importWorkspaceCopy.ts` | Đủ key, không rỗng, không thuật ngữ cấm |
| `importWorkspace.contrast.test.tsx` | token | Tỉ lệ tương phản cặp hex tương đương token ≥ 4.5:1 |
| `importWorkspace.a11y.test.tsx` | Toàn trang | `vitest-axe` từng tab, từng bước; một live region |
| `declWritePathGuard.test.js` | `src/**` | Quét tĩnh + runtime; Property 6 |
| Cập nhật: `dataImporterFileCommit.test.js`, `dataImporter.preview.test.jsx`, test của `declMutationStore`/`hqAgencies`/`useDataImporterReviewActions`/`useDataImporterDuplicateReview` | Đường ghi | Theo W1–W13 |

### Server (`tests/server-v4/`, node, supertest qua `buildV4App` như `tests/server-v4/declarationsFileImportRoute.test.js:1-10`)

| File test | Nội dung |
|---|---|
| `declarationsImportPlan.test.ts` | Bộ đếm `invalid`/`filteredByTaxCode`/`unchanged`, `issues` theo `source_row_number`; Property 3 (phần bảo toàn) |
| `declarationsFilePreviewRoute.test.js` | 200 shape đầy đủ, không ghi store; 403 thiếu quyền; 400 body sai; Property 3 (preview khớp commit trên cùng store) |
| `declarationsFileImportRoute.test.js` (cập nhật) | `previewHash` sai → 409; ghi job `source:'file'` `completed`/`failed`; response có `jobId` |
| `largeBodyParser.test.js` | Body 2MB vào `file-commit` → không 413; body > 8MB → 413 JSON tiếng Việt; không cookie → 401 trước khi đọc body; path khác vẫn giới hạn 100KB; JSON hỏng → 400 `invalid_json` |
| `declarationsEcusPreviewContract.test.js` | `rowsLimit` chỉ cắt mảng, `previewHash` trả về, `requestTimeout` tới runner (sửa RV-19), field cũ còn nguyên |
| `declarationsImportJobsListRoute.test.js` | `scope` all/own, lọc `source`/`status`, `limit`, stale job thành `failed`; 403; Property 9 |
| `postgresDeclarationsImportJobStore.test.js` (cập nhật) | Cột `source`/`file_name`/`row_count` round-trip; job cũ không có cột → `source: 'ecus'` |
| `postgresTransaction.test.js` | `withPgTransaction` dùng cùng client cho BEGIN/…/COMMIT, ROLLBACK khi lỗi, luôn `release`; fallback pool không có `connect` |
| `postgresDeclarationsStoreTransaction.test.js` | `commitImportedDeclarations` lỗi giữa chừng → không câu lệnh nào commit (fake client ghi nhận thứ tự) |
| `declarationsLifecycleRoutes.test.js` | N3–N6: quyền, outcome `review_locked`/`not_found`/`already`, xoá mềm rồi khôi phục, danh sách đã xoá loại bản ghi đã khôi phục, duplicates resolve một transaction |
| `sharedSyncDeclarationPatchPermission.test.js` | Thiếu quyền → 403 |
| `sharedSyncStorageWriteGuard.test.js` | `decl_rows_v1` vẫn không ghi được |
| `declarationsModuleCatalog.test.js` | Catalog có đủ route mới |

### Tiêu chí nghiệm thu đo được

1. Trang v2 có đúng 1 `h1`; 4 tab đổi `importTab` trên URL; mở URL có `importTab=history` hiển thị tab Lịch sử ngay (người có quyền).
2. Import 5.000 dòng Excel: đúng 1 request `file-preview` + 1 request `file-commit`; số ở Bước 4 bằng `result` server; `refreshDeclRowsFromServer` được gọi đúng 1 lần sau khi commit trả về và trước khi nút "Xem trong danh sách" hiển thị (kiểm bằng thứ tự gọi mock).
3. Lỗi giữa chừng khi commit (giả lập ném ở hàng thứ 3.000 trong test PostgreSQL fake) → 0 hàng được ghi.
4. ECUS: khoảng ngày mặc định = 7 ngày tính cả hôm nay; commit dùng `async:true`; số lần poll trong 5 phút đầu ≤ 1 + 15 + 54 = 70 (1 lần 1s, 2s trong 30s đầu, 5s tới 5 phút).
5. `vitest-axe` 0 vi phạm ở mọi tab/bước.
6. `declWritePathGuard.test.js` pass; không còn request `PUT …/storage/decl_rows_v1` trong toàn bộ test suite frontend.
7. Không file mới nào vượt 250 dòng (kiểm bằng script đếm dòng trong task dọn dẹp); không file sửa nào vượt 800 dòng.
8. `typecheck:frontend`, `typecheck:server-v4`, `lint`, `lint:server-v4` exit 0.

## Rollout và quyết định còn mở

### Giai đoạn

| GĐ | Nội dung | Điều kiện chuyển | Hoàn nguyên |
|---|---|---|---|
| 0 | Server: `withPgTransaction` + sửa 4 hàm transaction; `declarationsImportPlan.ts` + payload preview; schema E4; parser 8MB + error handler; N1; job `source` + ghi job file; N2; N3–N6 + lifecycle store; RV-37; catalog | Test server pass; `EcusSyncTab` cũ vẫn chạy (field cũ giữ nguyên) | Revert commit server; không đổi dữ liệu (chỉ thêm cột nullable/default) |
| 1 | Frontend trang mới sau `?importUi=v2`; token màu mới | Test frontend pass; QA thủ công 375/768/1024/1440 | Không ai vào v2 nếu không có param |
| 2 | Chuyển đường ghi W1–W13 (áp dụng cho cả v1 và v2) | Guard test pass | Revert từng W độc lập |
| 3 | Chuyển route: v2 mặc định, `?importUi=v1` để quay lại giao diện cũ trong 1 bản phát hành | Không lỗi nghiêm trọng trong 1 bản phát hành | Thêm `importUi=v1` vào URL hoặc revert 1 dòng điều kiện |
| 4 | Dọn dẹp theo "Danh sách gỡ bỏ"; đổi `appShellWorkflowState.js:1`; bỏ nhánh v1 | GĐ 3 ổn định | Revert commit dọn dẹp |

Mỗi giai đoạn là các commit tách theo phạm vi. Không commit/push khi chưa được yêu cầu (AGENTS.md).

### Quyết định đã chốt (tóm tắt)

| Mã | Quyết định |
|---|---|
| ĐC-01 | Thư mục `src/components/importWorkspace/`, `.tsx`/`.ts`, test `.test.tsx` trong `tests/` |
| ĐC-02 | Tab con dùng query `importTab` (không `tab`) |
| ĐC-03 | Chỉ một header: `PageLayout` h1 "Nhập liệu tờ khai" |
| ĐC-04 | Không nhập bảng màu/font của skill; thêm 6 token `--ds-*-text/-soft` |
| ĐC-05 | Wizard 4 bước dùng chung, dry-run server cho cả hai nguồn (`file-preview` mới, `ecus-preview` mở rộng) |
| ĐC-06 | Parser JSON 8MB riêng cho `file-preview`/`file-commit`, một request một transaction; sửa transaction PostgreSQL dùng client riêng |
| ĐC-07 | ECUS commit `async:true` + `previewHash`; poll có backoff; "Chạy nền" + khôi phục qua `sessionStorage` |
| ĐC-08 | Lịch sử từ job store qua `GET /imports/jobs`; `syncManage` xem tất cả, `importUpload` xem lô file của mình |
| ĐC-09 | "Kiểm tra kết nối" kiểm tra cấu hình đã lưu, không thêm endpoint kiểm tra cấu hình chưa lưu |
| ĐC-10 | Endpoint vòng đời mới `delete`/`restore`/`duplicates/resolve`/`duplicates/marks`; store vòng đời tách file |
| ĐC-11 | Khoảng ngày ECUS mặc định 7 ngày, tối đa 31 ngày |
| ĐC-12 | Dòng lỗi không chặn cả file; server báo theo số dòng Excel |

### Quyết định còn mở

| Mã | Câu hỏi | Phương án | Khuyến nghị |
|---|---|---|---|
| QĐ-01 | Req 3.1 ghi "một PageHeader": dùng header của `PageLayout` hay bỏ `PageLayout` để render `PageHeader` (`packages/ui/src/PageHeader.tsx`)? | (a) `PageLayout` h1 (thống nhất với 10 module khác trong `src/components/*.tsx` dùng `PageLayout`); (b) `PageHeader` có `eyebrow`/`info`/`meta` nhưng lệch layout chung | (a). Nếu requirements bắt buộc component `PageHeader`, đổi sang (b) trong `DataImporter.tsx` và giữ đúng 1 h1 |
| QĐ-02 | Server ECUS yêu cầu vai trò admin/manager **và** `syncManage` (`ecusBridgeAccess.ts:76`). Có nới về chỉ `syncManage`? | (a) Giữ, frontend mô phỏng; (b) Nới server | (a) trong spec này; tạo bead xem xét (b) |
| QĐ-03 | Import hồi sinh tờ khai đã xoá mềm (`postgresDeclarationsStore.ts:135` `deleted_at = NULL`) | (a) Giữ, ECUS là nguồn sự thật; (b) Thêm `action: 'restore'` và số đếm ở preview; (c) Bỏ qua hàng đã xoá | (a) + bead cho (b) |
| QĐ-04 | `recalcKPIFrom` (`src/lib/rules.js:1649-1680`) ghi cả mảng qua `setData`. Có cần lưu kết quả KPI lên server? | (a) Chỉ cập nhật cache; (b) Thêm endpoint lưu KPI | (a); bead xác minh báo cáo server có tự tính KPI không |
| QĐ-05 | Thời gian `file-commit` 5.000 dòng (mỗi dòng ≥ 3 câu SQL) có thể > 30 giây | (a) Giữ đồng bộ; (b) Chuyển sang job async như ECUS | (a); đo trên staging, nếu > 30 giây thì làm (b) bằng bead |
| QĐ-06 | Bảng `import_jobs` PostgreSQL không giới hạn số dòng (SQLite giữ 50, `sqliteDeclarationsImportJobStore.ts:26-28`) | (a) Không dọn; (b) Giữ 500 job mới nhất khi ghi | (b) bằng bead riêng |
| QĐ-07 | Có hiển thị `requestTimeout` ở Bước 1 ECUS không? | (a) Chỉ ở cấu hình kết nối; (b) Cho chỉnh mỗi lần chạy | (a) (giảm control trùng, Req 3.5) |

### Kết quả chốt (Lan, 2026-12-13)

- **QĐ-01, QĐ-07**: đã dùng phương án khuyến nghị trong khi triển khai spec.
- **QĐ-02**: Lan chọn nới — quản trị viên hoặc **bất kỳ tài khoản nào được cấp quyền** `syncManage` đều được đồng bộ ECUS (bỏ điều kiện vai trò manager). Triển khai: bead `cng-5kpd`.
- **QĐ-03**: Lan chọn (a) giữ hồi sinh **kèm** (b): preview đếm rõ số tờ khai đã xoá sẽ được khôi phục. Triển khai: bead `cng-fgum`.
- **QĐ-04**: **lỗi thời, đóng không làm** — server đã tự tính KPI phía server khi import, câu hỏi "có cần lưu KPI lên server" hết nghĩa.
- **QĐ-05**: việc kỹ thuật, agent tự lo — đo thời gian `file-commit` 5.000 dòng trên staging, nếu > 30 giây thì chuyển job async. Bead `cng-nxyj`.
- **QĐ-06**: việc kỹ thuật, agent tự lo — giữ 500 `import_jobs` mới nhất. Bead `cng-1osi`.
- **Ghi đè tờ khai đã rà soát khi import** (bead `cng-wmn`, đã đóng): Lan chốt **giữ khoá cho mọi vai trò** — import không bao giờ ghi đè dữ liệu tờ khai đã rà soát. Hai quyết định bổ sung cùng ngữ cảnh:
  - Import **được bổ sung các trường còn trống/thiếu** của tờ đã rà soát (không ghi đè giá trị có sẵn), preview đếm số tờ được bổ sung. Triển khai: bead `cng-p1w3`. Caveat đã báo Lan: trường bị người rà soát cố ý xoá trống sẽ bị điền lại — trường hợp hiếm, sửa tay lại được.
  - **Sửa tay** tờ đã rà soát mở rộng từ chỉ quản trị viên sang quản trị viên + tài khoản có quyền chỉnh sửa (`importEdit`): rà soát là khoá chống import hàng loạt, còn sửa tay tuân theo quyền chỉnh sửa chung. Triển khai: bead `cng-9ppf`.
- **Đã triển khai 2026-12-14** (4 bead trên đã đóng): cổng ECUS chỉ kiểm `syncManage`; import tờ đã rà soát chỉ bổ sung trường nguồn còn trống (MST, công ty, loại hình, mã/tên chi cục, số mục hàng, nhóm C/O) — không chạm nhân viên/tổ/đại lý/giấy phép; preview có `reviewedFilled` và `restored` kèm câu giải thích; sửa tay từng tờ theo quyền chỉnh sửa, còn sửa hàng loạt từ 2 tờ trở lên vẫn bỏ qua tờ đã rà soát (chỉ quản trị viên ghi đè).

### Rủi ro và follow-up cần bead

- `audit_logs_v1`, `hq_history_v1`, `hq_agencies_v1` cũng không ghi được qua shared-sync (`sharedSyncStorage.ts:129-150`); W8 xử lý `hq_*` trong luồng Đại lý HQ, `pushAuditLog` (`storeRuntime.js:1632`) còn hỏng → bead.
- `ma_hq`, `phan_luong`, `van_don` không lưu ở v4 (RV-40) → bead.
- `readDeclarationByIdentifier` và `patchSharedSyncDeclarations` đọc toàn bộ tờ khai mỗi lần (`DeclarationsRepository.ts:85-92`, `sharedSyncDeclarationPatch.ts:33`) → hiệu năng khi dữ liệu lớn → bead.
- Các store PostgreSQL khác có thể cùng mẫu `pool.query('BEGIN')` → rà soát bằng `rtk grep "pool.query('BEGIN')" server-v4/src` → bead.

### Bằng chứng chưa xác minh được trong lần viết này

- Radix Tabs chọn tab khi trigger nhận focus (`activationMode="automatic"`): hành vi thư viện, chưa đọc mã nguồn trong `node_modules`; test `importWorkspace.page.test.tsx` phải xác nhận. Nếu sai, thêm `onFocus={() => setActiveTab(value)}` cho 3 trigger có id focus target.
- `TabsContent` cấp app shell (`KPICalculator.tsx:248-260`) có giữ module mounted khi đổi tab app hay không: chưa kiểm; wizard đã có `sessionStorage` để không phụ thuộc.
- Shape body `POST /api/v4/hq-agencies` (`buildHqBindingDocument`) chưa đọc chi tiết; task W8 phải đọc `server-v4/src/modules/hq-agencies/hqAgenciesStore.ts` trước khi code.
- Tên prop chính xác để gọi `loadSavedRows` từ `useDataImporterContainerProps` chưa xác minh (ghi chú ở `ImportListTab.tsx`).
- `formatEcusSyncConfigForClient` có trả mô tả lịch dạng chữ (cronstrue) hay không chưa kiểm; UI hiện chỉ hiển thị biểu thức cron.
- Tương phản tính từ giá trị hex tương đương; giá trị `oklch` của `--ds-accent-strong` và `--ds-destructive` cần kiểm lại bằng công cụ đo trên trình duyệt.
- `lang="vi"` trong `index.html` chưa kiểm.
- Kết luận `saveDeclRowDiffs` hoạt động dựa trên đọc route/handler (`sharedSyncRoutes.ts:114-141`, `sharedSyncDeclarationPatch.ts:24-110`), chưa gọi thật.
