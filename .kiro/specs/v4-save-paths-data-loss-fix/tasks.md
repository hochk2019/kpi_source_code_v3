# Implementation Plan: Đường lưu v4 làm mất dữ liệu (v4-save-paths-data-loss-fix)

## Overview

Kế hoạch sửa bốn nhóm đường lưu trên API v4 theo `bugfix.md` và `design.md` (cùng thư mục): Điểm KPI +/- (`cng-g72`), Quy tắc KPI (`cng-stx`), Gán MST & HQ (`cng-il0`, gồm lỗi 1.19 và 1.20), Cấu hình cột tab Danh sách (`cng-b19`).

Thứ tự làm (design.md, mục "Nhóm, bead, migration, thứ tự"):

1. Task 1 (Property 1) và task 2 (Property 2): test khám phá lỗi và test giữ nguyên hành vi, chạy trên mã CHƯA sửa.
2. Task 3, Bước 0: `src/lib/v4WriteRequest.js` + bảng câu lỗi tiếng Việt, `firstZodIssueMessage`, khung test chặn, script đo dữ liệu và thư viện nghiệm thu.
3. Task 4 nhóm D (cấu hình cột) → task 5 nhóm A (Điểm KPI +/-, migration 013) → task 6 nhóm B (Quy tắc KPI, migration 014) → task 7 nhóm C1 (Tổ đội giữ mã dòng, sửa 1.19) → task 8 nhóm C2 (đường ghi Gán MST, lịch sử, đồng bộ, sửa 1.20, migration 015).
4. Task 9: test chặn năm khóa shared-sync.
5. Task 10: kiểm chứng cuối và nghiệm thu thật trên stack test.
6. Task 11: `task.md`, `docs/open-backlog.md`, đóng và mở bead. Không có task commit: phiên điều phối commit.

Mỗi nhóm kết thúc bằng một checkpoint theo quy trình CP ở dưới: kiểm kiểu, lint, test của nhóm, bộ test đầy đủ qua lệnh an toàn, build server, migration trên DB test, nghiệm thu thật (lưu → tải lại trang → còn; khởi động lại API → còn; không có `PUT /api/v4/shared-sync/storage/<khóa bị chặn>`; lỗi bắt buộc hiện câu tiếng Việt).

Mỗi sub-task có: `File`, `Bước làm` (đánh số), `Không được`, `Nghiệm thu`, `Test`, `Lệnh verify`, `Độ khó`, `_Requirements_`. Sub-task sửa mã có thêm `_Bug_Condition_`, `_Expected_Behavior_`, `_Preservation_`. Mã yêu cầu theo `bugfix.md`: 1.x lỗi hiện tại, 2.x hành vi đúng, 3.x hành vi phải giữ. "design §X" là mục X của `design.md`.

## Quy ước chung (áp dụng cho mọi task)

- Đọc `AGENTS.md` trước. Trả lời và báo cáo bằng tiếng Việt.
- Đọc lại file trước khi sửa: số dòng trong `design.md` và tài liệu này lấy lúc viết, có thể lệch.
- Trước khi sửa một hàm có sẵn: kiểm kê nơi gọi bằng công cụ grep (GitNexus đang lỗi `ERR_DLOPEN_FAILED`); ghi "GitNexus offline, static inventory" vào báo cáo. Danh sách nơi gọi ở design §"Nơi gọi bị ảnh hưởng" là điểm khởi đầu, phải chạy lại. Đổi chữ ký thì sửa 100% nơi gọi và test gọi hoặc giả lập hàm đó trong cùng sub-task (hoặc sub-task được ghi rõ).
- Lệnh test một file: client `pnpm exec vitest run <file...> --maxWorkers=2`; server (`tests/server-v4/*`) `pnpm exec vitest run <file...> --environment node --maxWorkers=2`. Lint file đã sửa: `pnpm exec eslint <file...>`.
- Lượt nặng chỉ chạy trong task checkpoint (CP), mỗi lần một lượt, không chạy song song với lượt nặng khác: `pnpm test:safe:server`, `pnpm test:safe:all`, `pnpm run build:server-v4`, `pnpm run build:safe`, `pnpm lint` toàn repo, `pnpm run typecheck:*`, khởi động API/UI, Playwright. Mã thoát 2 của `test:safe*`/`build:safe` = đang có lượt nặng khác: chờ rồi chạy lại, không chạy lượt thứ hai. Không chạy `vitest` chế độ watch, `pnpm test:all`, `pnpm build`.
- Không `git stash`, `git worktree`, `git reset --hard`, `git clean -fd`. So với mã gốc bằng `git show HEAD:<file>`. Không junction/symlink `node_modules`. Không commit, không push, không `--no-verify`.
- Test fail sau khi sửa: so `git show HEAD:<file>` để biết lỗi có sẵn hay do mình. Do mình thì sửa. Có sẵn và nhỏ thì sửa kèm test; lớn thì mở bead (task 11.1 ghi lại) và báo. Không `skip`, không xóa test để xanh.
- Không thêm dependency. `fast-check`, `supertest`, `@playwright/test`, `pg` đã có.
- Máy chủ: kiểm quyền trong service của module; mã lỗi và câu tiếng Việt đúng bảng lỗi của từng nhóm trong design (A.1, B.2, C.4, D.2). Lệnh ghi nhiều câu SQL chạy trong `withPgTransaction` (`server-v4/src/persistence/postgresTransaction.ts`). Store Postgres khai báo `type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>`. Không thêm câu `ALTER TABLE`/`CREATE INDEX` chạy lúc khởi động (design N6). Bộ đọc Postgres bị sửa thêm `console.error` trong nhánh `catch`.
- Client: hàm ghi ở `src/lib/*` là `async`, gọi API miền qua `requestV4Json`, không gọi `setItem`/`removeItem` với năm khóa bị chặn; cache chỉ đổi bằng `updateCachedItem(<khóa>, <dữ liệu máy chủ trả về>)` sau phản hồi 2xx (design N1). Nơi gọi `await` trong `try/catch`, thông báo thành công đặt sau `await`, lỗi hiện `error.message`, không xóa nội dung đang nhập (design N2). Toast mới dùng `toast.*(msg, { prefix: false })` từ `@/shared/toast.js`. Chữ hiển thị tiếng Việt, icon Lucide, không emoji, màu chữ dùng token `--ds-*-text`.
- Kích thước file: không tăng dòng ròng ở `src/lib/storeRuntime.js` (1771 dòng) và `src/components/HQAgencyManager.tsx` (942 dòng); `src/components/KPIAdjustments.tsx` về dưới 800 dòng sau 5.14; file mới dưới 350 dòng. Kiểm bằng `(Get-Content <file>).Count`.
- Dữ liệu thử trên stack test: chữ đánh dấu `ACCEPT-SAVE-PATHS`, MST thử `0999000001`–`0999000009`, tài khoản tạm `accept-sp-staff` (vai trò `staff`). Giữ nguyên các dòng demo "LIST COMMIT 14.2". Không chạm production, Docker `congno-*`, `data/storage.sqlite`.
- Bí mật (`.env.cutover.local`) chỉ đọc bên trong script; không in, không ghi vào log, không commit.
- File UTF-8 không BOM; đọc lại chữ tiếng Việt sau khi sửa.
- Mỗi file test mới phải nằm đúng chỗ để `scripts/run-tests-safe.mjs` gom được: test máy chủ trong `tests/server-v4/`, test client trong `tests/`.
- Ba file test khám phá (`tests/v4SavePaths.bugCondition*.test.js[x]`, `tests/server-v4/v4SavePaths.bugCondition.test.js`) chạy ca của nhóm chưa xác nhận dưới dạng `it.fails`. Khi một nhóm đang sửa dở, ca của nhóm đó có thể báo "expected to fail but passed": đó là dấu hiệu đã sửa, không phải hồi quy. Vì vậy sub-task sửa mã KHÔNG chạy ba file này; chỉ task xác nhận Property 1 của nhóm (đổi cờ trong `tests/helpers/v4SavePathsFixedGroups.js`) và các checkpoint chạy. Checkpoint luôn đứng sau task xác nhận của nhóm.

## Quy trình checkpoint nhóm (CP)

Mỗi task checkpoint chạy đủ các bước dưới với tham số của nhóm (danh sách test, migration, script nghiệm thu, bead). Bước nào fail thì dừng, sửa trong đúng file của nhóm, chạy lại từ bước đó.

- CP-1. `git status --short` (ghi lại). Kiểm không có lượt nặng khác: `Test-Path .tmp/heavy-run.lock` phải là `False` (nếu `True`, chờ).
- CP-2. Chạy các file test của nhóm (danh sách ở task checkpoint): một lệnh client và một lệnh server như mục "Quy ước chung". Mọi file pass.
- CP-3. `pnpm run typecheck:frontend` và/hoặc `pnpm run typecheck:server-v4` (theo nhóm): exit 0.
- CP-4. `pnpm lint`: 0 error. Khi nhóm sửa server: thêm `pnpm run lint:server-v4`: 0 error.
- CP-5. Bộ test đầy đủ (theo nhóm): `pnpm test:safe:all` (nhóm sửa cả client và server) hoặc `pnpm test:safe:server` (chỉ server). Exit 0. Đọc tóm tắt ở `.tmp/test-runs/` (không dán quá 80 dòng log). Chỉ chạy sau khi CP-2..CP-4 xong.
- CP-6. Stack test, chụp trạng thái TRƯỚC với bản API đang có trong `dist/server-v4` (bản build của checkpoint trước):
  1. `docker ps --filter name=kpi-cutover-db --format "{{.Names}} {{.Status}}"` phải thấy container chạy. Nếu dừng: `docker start kpi-cutover-db`. Không đụng container khác.
  2. Kiểm cổng 5001 và 4180 rảnh: `Get-NetTCPConnection -LocalPort 5001,4180 -State Listen -ErrorAction SilentlyContinue`. Nếu bận bởi tiến trình không do phiên này khởi động: dừng lại và báo, không tự tắt.
  3. Khởi động API nền: công cụ tiến trình nền, lệnh `pwsh -NoProfile -File .cutover/start-api.ps1` (log ở `.cutover/api.log`), rồi `node .cutover/accept-save-paths-lib.mjs --wait-health` (exit 0).
  4. `node .cutover/save-paths-counts.mjs --out .tmp/save-paths-counts-<nhóm>-before.json` và `node .cutover/probe-save-paths-parity.mjs --snapshot <nhóm>-before`.
  5. Dừng tiến trình API nền. Kiểm cổng 5001 đã rảnh.
- CP-7. Build và migration:
  1. `pnpm run build:server-v4`: exit 0 (không chạy cùng lúc với lượt test nào).
  2. `node .cutover/run-migration.mjs`: dòng `MIGRATION_RESULT` có `"compatible":true` và `"runtimeRW":"verified"`; `appliedCount` bằng số migration mới của nhóm (0 nếu nhóm không có migration). Phải chạy TRƯỚC khi khởi động API mới (design N6).
- CP-8. Khởi động API mới (như CP-6.3) và UI nền: lệnh `pwsh -NoProfile -File .cutover/run-ui.ps1` (cổng 4180 theo `.cutover/ui.json`, log `.cutover/ui.log`); chờ `Invoke-WebRequest http://127.0.0.1:4180 -UseBasicParsing` trả 200.
- CP-9. Dữ liệu đang có còn nguyên (Property 7): `node .cutover/probe-save-paths-parity.mjs --snapshot <nhóm>-after --compare <nhóm>-before` in `PARITY_RESULT {"ok":true,...}`; `node .cutover/save-paths-counts.mjs --compare .tmp/save-paths-counts-<nhóm>-before.json` in `COUNTS_RESULT {"ok":true,...}`.
- CP-10. Nghiệm thu thật bằng `.cutover/accept-save-paths-<nhóm>.mjs`, lần lượt:
  1. `--phase save`: thao tác lưu trên giao diện; thông báo thành công chỉ hiện SAU phản hồi 2xx (script làm chậm phản hồi 1500 ms bằng `page.route` và kiểm không có thông báo thành công trong 1000 ms đầu).
  2. `--phase verify`: tải lại trang, dữ liệu còn đúng.
  3. Khởi động lại API (dừng tiến trình nền, chạy lại CP-6.3), rồi `--phase verify` lần nữa: dữ liệu còn đúng.
  4. `--phase failure`: lỗi bắt buộc (mất mạng giả lập bằng `route.abort('connectionrefused')`, 500 giả lập, tài khoản thiếu quyền gửi thẳng API → 403, sửa với phiên bản cũ → 409): câu tiếng Việt đúng bảng, không có thông báo thành công, nội dung đang nhập còn nguyên, dữ liệu máy chủ không đổi.
  5. `--phase cleanup`: xóa dữ liệu thử, khôi phục cấu hình/roster/quy tắc về như trước.
  Mỗi pha in một dòng `ACCEPT_RESULT {...}` và ghi `.tmp/accept-save-paths-<nhóm>-<pha>.json`; mọi pha phải có `"ok":true`, `"guardedPuts":0`, `"unhandled":0`, `"pageErrors":0` (riêng C1 xem ghi chú ở task 7.6).
- CP-11. `node .cutover/save-paths-counts.mjs --compare .tmp/save-paths-counts-<nhóm>-before.json`: `COUNTS_RESULT {"ok":true}` (số dòng trước và sau nghiệm thu khớp; dữ liệu thử đã dọn).
- CP-12. Dừng tiến trình UI và API nền đã khởi động trong task; kiểm cổng 5001, 4180 rảnh. Không để lại file tạm ngoài `.tmp/`.
- CP-13. Cập nhật mục `Handoff` của `task.md`: 5 dòng `Done` / `Verify` (lệnh + exit code + số test) / `Risk` / `Decision` / `Next` cho nhóm. Không đổi `docs/open-backlog.md` (task 11.2 làm).
- CP-14. Báo cáo: lệnh đã chạy, exit code, số file/số test pass, dòng `PARITY_RESULT`, `COUNTS_RESULT`, `ACCEPT_RESULT` của từng pha. Không ghi "xong" nếu thiếu output. Có câu hỏi nghiệp vụ thì hỏi Lan (2–3 phương án, có khuyến nghị).

## Tasks

- [x] 1. Viết test khám phá điều kiện lỗi (chạy trên mã CHƯA sửa)
  - **Property 1: Bug Condition** - Lưu bền vững, chỉ báo thành công khi máy chủ xác nhận
  - **CRITICAL**: Test này PHẢI FAIL trên mã chưa sửa. Fail chứng minh lỗi có thật.
  - **KHÔNG sửa test hay mã nguồn khi test fail** ở task này.
  - **NOTE**: Test mã hóa hành vi đúng (Expected Behavior). Sau khi sửa từng nhóm, chính test này phải PASS (task 4.10, 5.17, 6.17, 7.3, 8.28).
  - **GOAL**: Tìm phản ví dụ chứng minh lỗi.
  - **Scoped PBT Approach**: Lỗi tất định, nên property chỉ chạy trên các thao tác cụ thể trong bảng dưới: `fc.constantFrom(...)` cho thao tác và chế độ máy chủ (`'ok'`, `'fail'`), `numRuns: 20`, `endOnFailure: true`.
  - Điều kiện lỗi (design §Bug Condition): `isBugCondition(X)` = `X.group ∈ {ADJUSTMENT, RULES, MST, COLUMN_LAYOUT}` và `X.op ∈ WRITE_OPS(X.group)` và tài khoản đủ quyền và dữ liệu hợp lệ ở client; cộng hai điều kiện riêng `isRosterLinkBug` (1.19) và `isHqReplaceBug` (1.20).
  - Hành vi mong đợi (`expectedBehavior`): máy chủ nhận → giao diện báo thành công sau phản hồi 2xx, cache bằng dữ liệu máy chủ trả về; máy chủ lỗi → không báo thành công, câu lỗi tiếng Việt, nội dung đang nhập còn, cache không đổi; luôn 0 lệnh `PUT /api/v4/shared-sync/storage/<k>` với k ∈ {`kpi_adjustments_v1`, `kpi_rules_v2`, `mst_rows_v2`, `mst_history_v1`, `ui_layout_config_v1`}; 0 unhandled rejection.
  - File (5 file, đều mới; cờ nhóm tách ra file riêng để task xác nhận sau chỉ sửa một dòng; hai file helper dưới 200 dòng):
    - `tests/helpers/v4SavePathsHarness.js`
    - `tests/helpers/v4SavePathsFixedGroups.js`
    - `tests/v4SavePaths.bugCondition.test.js` (mức store, gọi hàm thật qua `@/lib/store.js` và `@/lib/rules.js`, giả `fetch`)
    - `tests/v4SavePaths.bugCondition.hooks.test.jsx` (mức hook, giả hàm lib)
    - `tests/server-v4/v4SavePaths.bugCondition.test.js` (mức máy chủ, pool giả)
  - Bước làm:
    1. `tests/helpers/v4SavePathsHarness.js` export:
       - `GUARDED_KEYS` = năm khóa trên.
       - `installFetchStub({ mode = 'fail', failStatus = 500, guardedPutStatus = 404, okHandlers = {} })`: `vi.spyOn(globalThis, 'fetch')`; ghi mọi lời gọi `{ method, path, body }` (đọc `URL(url, 'http://localhost').pathname`, `JSON.parse(init.body)` nếu có); trả `{ calls, guardedPuts(), callsTo(method, regex), restore() }`. Bảng định tuyến:

         | Lời gọi | Trả về |
         |---|---|
         | `PUT /api/v4/shared-sync/storage/<khóa bị chặn>` | `guardedPutStatus`, `{ ok:false, error:{ code:'not_found', message:'Not Found' } }` (như máy chủ thật hiện nay) |
         | `PUT /api/v4/shared-sync/storage/team_roster_v1` hoặc `kpi_command_center_pins_v1` | 200, cùng dạng phản hồi route PUT `/storage/:key` trong `server-v4/src/app/shared-sync/sharedSyncRoutes.ts` (đọc file), thêm `meta: { mstSync: { status:'synced', updatedRows:0, historyCount:0 } }` cho `team_roster_v1` |
         | `GET /api/v4/shared-sync/storage/<k>` | 200, cùng dạng route GET `/storage/:key` (đọc file), giá trị `null` |
         | Lệnh ghi miền: `/api/v4/kpi-adjustments*`, `/api/v4/kpi-rules*`, `/api/v4/rules*`, `/api/v4/mst-assignments*`, `/api/v4/ui-preferences*`, `POST`/`DELETE /api/v4/hq-agencies*`, `PATCH /api/v4/shared-sync/declarations` | `mode = 'fail'`: `failStatus`, `{ ok:false, error:{ code:'internal_error', message:'boom' } }`. `mode = 'ok'`: handler trong `okHandlers` theo khóa `"<METHOD> <mẫu đường dẫn>"` (ví dụ `'POST /api/v4/kpi-adjustments/:id/status'`, tham số `:id` truyền vào handler), không có handler thì 200 `{ ok:true, data: <body> ?? {} }` |
         | Còn lại | 200 `{ ok:true }` |
       - `captureUnhandledRejections()`: lưu `process.listeners('unhandledRejection')`, gỡ hết, gắn listener đếm `events`; `restore()` gỡ listener đếm và gắn lại listener cũ. Lý do: mã chưa sửa sinh unhandled rejection; nếu để Vitest bắt, cả lượt chạy fail dù test đánh dấu `it.fails`.
       - `settle(fn)`: `await` kết quả `fn()`; trả `{ ok:false, error }` nếu ném lỗi hoặc kết quả có `ok === false`, ngược lại `{ ok:true, value }`.
       - `flushAsync(ms = 30)`: chờ `setTimeout`.
       - `preHandledReject(error)`: tạo `Promise.reject(error)`, gắn `.catch(() => {})` rồi trả promise gốc (không thành unhandled nếu nơi gọi không chờ).
    2. `tests/helpers/v4SavePathsFixedGroups.js`: `export const FIXED_GROUPS = { D: false, A: false, B: false, C1: false, C2: false };` và `export function bugIt(group) { return FIXED_GROUPS[group] ? it : it.fails; }` (import `it` từ `vitest`). Chỉ ba file test khám phá import file này; file test giữ nguyên hành vi không import.
    3. `tests/v4SavePaths.bugCondition.test.js`: mỗi nhóm một `describe('BC-<nhóm> ...')` (tên bắt đầu bằng `BC-D`, `BC-A`, `BC-B`, `BC-C2` để lọc bằng `-t`). `beforeEach`: `clearStorageCache()` (`@/lib/storageClient.js`), nạp cache bằng `updateCachedItem`, `captureUnhandledRejections()`. `afterEach`: `restore()` cả hai, `vi.restoreAllMocks()`. Mỗi ca: `bugIt(<nhóm>)(<tên>, () => fc.assert(fc.asyncProperty(fc.constantFrom('ok','fail'), fc.constantFrom(...thaoTác), async (mode, op) => { ... })))`, trong thân: nạp lại cache, `installFetchStub({ mode, okHandlers })`, `const before = structuredClone(getItem(<khóa>))`, `const outcome = await settle(op.run)`, `await flushAsync()`, rồi khẳng định theo bảng "Test" và ba khẳng định chung: `stub.guardedPuts()` rỗng; `unhandled.events` rỗng; mode `fail` thì `outcome.ok === false` và `getItem(<khóa>)` deep-equal `before`.
    4. `tests/v4SavePaths.bugCondition.hooks.test.jsx`: `vi.mock('@/lib/store.js', ...)` (giữ phần thật bằng `vi.importActual`, thay hàm ghi bằng `vi.fn`), `vi.mock('@/lib/rules.js', ...)` cùng cách, `vi.mock('@/lib/importColumnConfig.js', ...)`, `vi.mock('@/shared/toast.js', ...)`, `vi.mock('@/hooks/useAppDialog.tsx', ...)`; dựng hook bằng `renderHook` như các test hiện có (`tests/useRulesEditorWorkflow.test.jsx`, `tests/kpiAdjustments.hooks.test.jsx`, `tests/useMSTAssignmentRowCommitWorkspace.test.jsx`, `tests/useMSTAssignmentImportSaveWorkspace.test.jsx`, `tests/useDataImporterColumnConfig.test.jsx`). Hàm ghi lỗi luôn trả `preHandledReject(new Error(<câu tiếng Việt>))`. Ca theo bảng "Test", tên bắt đầu `BC-<nhóm>`, dùng `bugIt(<nhóm>)`.
    5. `tests/server-v4/v4SavePaths.bugCondition.test.js`: pool giả `{ query: vi.fn(async (sql, params) => ...) }` ghi `[sql, params]`, trả dữ liệu theo regex của câu SQL; bản "có giao dịch" coi câu giữa `BEGIN` và `ROLLBACK` là chưa commit (hàm `committedStatements(log)`). Khởi tạo store/bộ đọc như test hiện có (`tests/server-v4/postgresKpiAdjustmentsStore.test.js`, `postgresKpiRulesAsyncReader.test.js`, `postgresMstAssignmentAsyncReader.test.js`, `postgresTeamsHqAgenciesStoreTransaction.test.js`, `sharedSyncStorageWriteGuard.test.js`). Ca theo bảng "Test", tên bắt đầu `BC-<nhóm>`.
    6. Đặt tạm mọi cờ trong `FIXED_GROUPS` = `true`, chạy ba file: mọi ca phải FAIL. Ghi phản ví dụ (thao tác, mode, khẳng định nào sai, giá trị thật) vào khối chú thích đầu mỗi file test, mục `// Phản ví dụ trên mã chưa sửa (HEAD <7 ký tự sha từ git rev-parse --short HEAD>):`.
    7. Đặt lại mọi cờ = `false`, chạy lại: exit 0 (các ca chạy dạng `it.fails`, Vitest báo pass, không có lỗi unhandled ở mức lượt chạy).
  - Không được: sửa file nào trong `src/` hoặc `server-v4/`; dùng `it.skip`/`describe.skip`; giả lập ngay hàm cần kiểm ở test mức store (chỉ giả `fetch`); gọi mạng thật.
  - Nghiệm thu: bước 6 có ít nhất một phản ví dụ cho mỗi dòng bảng dưới, khớp nguyên nhân ở design §Hypothesized Root Cause (nếu một dòng PASS trên mã chưa sửa: dừng, báo, không tự đổi kỳ vọng); bước 7 exit 0; ba file helper/test không import gì từ `tests/helpers/v4SavePathsFixedGroups.js` ngoài `bugIt`, `FIXED_GROUPS`.
  - Test:

    Mức store (`tests/v4SavePaths.bugCondition.test.js`). Dữ liệu mẫu: `SEED_ADJ = { id:'adj-seed-1', category:'support_misc', month:'2026-11', status:'pending', staffName:'Lan', teamName:'Team 1', quantity:1, unitPoints:2, totalPoints:2, note:'Ghi chú gốc', createdBy:'nv.lan', version:1, history:[] }`; `SEED_RULES` = `{ version:2, activeId:'rule-v2', sets:[<bộ mặc định từ packages/domain/src/defaultRules.js, id 'rule-v2', name 'Rule v2', version 1>, <bản sao id 'rule-x', name 'Rule X'>] }` (bậc điểm dùng `to` hữu hạn); `SERVER_RULES` = `SEED_RULES` với `activeId:'rule-x'` và mọi `version` = 7; `SEED_MST` = 2 dòng `{ mst:'0101234567', company:'Công ty A', person_import:'Phương', person_export:'Hạnh', team:'Team 1', effective_from:'2026-01-01', effective_to:'', status:'Đã gán nhân viên' }` và `0107654321`; `SEED_HQ` = 5 MST (2 MST trên + `0100000003..5`) theo dạng `hq_agencies_v1` của `src/lib/hqAgencies.js`; `SERVER_MST` = `SEED_MST` với `company` dòng 1 = `'Công ty A (máy chủ)'`.

    | Mã | Thao tác | Cache nạp sẵn | mode `ok`: handler và kỳ vọng thêm | Phản ví dụ mong đợi trên mã chưa sửa |
    |---|---|---|---|---|
    | BC-D1 | `saveImportColumnConfig({ hidden:[...mặc định, 'agency'] }, { actor:'admin' })` (`@/lib/store.js`) | `ui_layout_config_v1` = `{}` | `PUT /api/v4/ui-preferences/import-columns` trả `{ ok:true, data:{ layout:{ importData:{ columns:{ hidden:[...body.hidden,'company'], version:2, widths: body.widths ?? {} } } }, updatedAt:'2026-11-24T03:10:00.000Z' } }`; `getImportColumnConfig().hidden` chứa `'company'` | PUT `ui_layout_config_v1` 404; unhandled rejection; mode `fail` cache vẫn đổi |
    | BC-A1 | `saveKpiAdjustment({ category:'support_misc', month:'2026-11', staffName:'Lan', teamName:'Team 1', quantity:1, unitPoints:2, note:'ACCEPT' }, { actor:'nv.lan', permissions:{ adjustSubmit:true } })` | `kpi_adjustments_v1` = `[SEED_ADJ]` | `POST /api/v4/kpi-adjustments` trả 201 `{ ok:true, data:{ ...body, id:'adj-srv-1', status:'pending', version:1, createdBy:'srv.creator', updatedBy:'srv.creator', history:[] } }`; `getKpiAdjustments()` có phiếu `adj-srv-1` với `createdBy === 'srv.creator'` | PUT `kpi_adjustments_v1`; phiếu mới nằm trong cache dù máy chủ lỗi |
    | BC-A2 | `updateKpiAdjustmentStatus('adj-seed-1', 'rejected', { note:'Thiếu chứng từ', actor:'tp.minh', permissions:{ adjustApprove:true } })` | như BC-A1 | `POST /api/v4/kpi-adjustments/:id/status` trả `{ ok:true, data:{ ...SEED_ADJ, status:'rejected', version:2, rejectedBy:'tp.minh' } }`; phiếu trong cache có `status:'rejected'`, `version:2`, `note:'Ghi chú gốc'` | PUT `kpi_adjustments_v1`; cache đổi trạng thái dù máy chủ lỗi |
    | BC-A3 | `removeKpiAdjustment('adj-seed-1', { actor:'tp.minh', permissions:{ adjustApprove:true, adjustSubmit:true } })` | như BC-A1 | `DELETE /api/v4/kpi-adjustments/:id` trả `{ ok:true, data:{ deleted:true, id:'adj-seed-1' } }`; phiếu không còn trong cache | PUT `kpi_adjustments_v1`; phiếu biến mất khỏi cache dù máy chủ lỗi |
    | BC-B1 | `saveRules({ ...SEED_RULES.sets[0], applyFrom:'2099-12-31' }, { actor:'admin' })` (`@/lib/rules.js`) | `kpi_rules_v2` = `SEED_RULES` | mọi route `/api/v4/kpi-rules/*` trả `{ ok:true, data:{ collection: SERVER_RULES, ruleSet: SERVER_RULES.sets[0] } }`; `getItem('kpi_rules_v2')` deep-equal `SERVER_RULES` | PUT `kpi_rules_v2`; unhandled rejection |
    | BC-B2 | `setDefaultRule('rule-x', { actor:'admin' })` | như BC-B1 | như BC-B1 | PUT `kpi_rules_v2`; lỗi chỉ ghi console |
    | BC-B3 | `deleteRule('rule-x', { actor:'admin' })` | như BC-B1 | như BC-B1 | PUT `kpi_rules_v2` |
    | BC-B4 | `restoreRuleCollection(SEED_RULES, { actor:'admin' })` | như BC-B1 | như BC-B1 | PUT `kpi_rules_v2` |
    | BC-B5 | `loadRuleCollection()` (chỉ đọc), cả hai mode | `kpi_rules_v2` không nạp (null) | `stub.calls` rỗng (đường đọc không gửi gì, KT-15) | PUT `kpi_rules_v2` từ `persistCollectionSync` |
    | BC-C2a | `upsertMSTRows([{ ...SEED_MST[0], effective_to:'2026-12-31' }, SEED_MST[1]], { actor:'admin', detail:'t' })` (`@/lib/store.js`) | `mst_rows_v2` = `SEED_MST`, `hq_agencies_v1` = `SEED_HQ` | `POST /api/v4/mst-assignments/batch` trả `{ ok:true, data:{ created:0, updated:1, deleted:0, historyCount:1, rows: SERVER_MST } }`; `getItem('mst_rows_v2')` deep-equal `SERVER_MST`; thêm: `stub.callsTo('DELETE', /\/api\/v4\/hq-agencies\//)` rỗng (cả hai mode) | PUT `mst_rows_v2`; có `DELETE /api/v4/hq-agencies/0100000003..5` (1.20) |
    | BC-C2b | `saveMSTRow({ ...SEED_MST[0], person_export:'Lan' }, { originalKey:'0101234567__2026-01-01__', actor:'admin' })` | như BC-C2a | như BC-C2a; `outcome.value.ok === true` | PUT `mst_rows_v2`, `mst_history_v1` |

    Mức hook (`tests/v4SavePaths.bugCondition.hooks.test.jsx`):

    | Mã | Hook | Giả lập | Thao tác | Kỳ vọng (mã đã sửa) | Trên mã chưa sửa |
    |---|---|---|---|---|---|
    | BC-D2 | `useDataImporterColumnConfig({ actor:'admin', isAdminRole:true })` | `saveImportColumnConfig` → `preHandledReject(new Error('Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.'))` | mở hộp thoại, đổi 1 cột trong bản nháp, `await act(() => result.current.handleApplyColumnConfig())` | `toast.success` không được gọi với "Đã cập nhật cấu hình cột Import Data."; `columnDraftError` = câu lỗi; `columnConfigOpen === true` | toast thành công hiện, hộp thoại đóng |
    | BC-D3 | như trên | như trên | `handleResetColumnConfig()` | không có toast "Đã khôi phục cấu hình cột Import Data mặc định."; có `toast.error('Không thể khôi phục cấu hình cột. Vui lòng thử lại.', { prefix:false })` | toast thành công hiện |
    | BC-D4 | như trên | như trên | bắt đầu kéo độ rộng cột rồi `fireEvent.mouseUp(window)` (như test hiện có) | `toast.error('Không thể lưu chiều rộng cột. Vui lòng thử lại.', { prefix:false })` được gọi | không có thông báo |
    | BC-A4 | `useKpiAdjustmentForm` | `saveKpiAdjustment` → `preHandledReject(new Error('Bạn không có quyền thao tác điểm KPI bổ sung.'))` | điền `staffName:'Lan'`, `month:'2026-11'`, gọi `handleSubmit({ preventDefault(){} })`, chờ | `formError` = câu lỗi; `form.staffName === 'Lan'` (không bị xóa) | biểu mẫu bị xóa, `formError` rỗng |
    | BC-B6 | `useRulesEditorWorkflow` | `saveRules` → `preHandledReject(new Error('Bộ quy tắc "Rule v2" đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.'))` | sửa `applyFrom`, `await handleSave()` | không có lời gọi alert chứa "Đã lưu bộ quy tắc"; có alert chứa câu lỗi; `dirty === true` | alert "Đã lưu bộ quy tắc Rule v2." |
    | BC-B7 | `useRulesEditorWorkflow` | `addRuleSet` = `vi.fn(async (template) => ({ ...template, id:'rule-new' }))`; `saveRules` = `vi.fn(async (r) => r)` | `await handleAddRule()`, chờ | `activeTab === 'rule-new'` | tab không chuyển (1.11) |
    | BC-B8 | `useRulesEditorWorkflow` | `setDefaultRule` → `preHandledReject(new Error('Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.'))` | `await handleSetDefaultButton()` (bộ đang xem khác bộ mặc định) | không có alert chứa "làm bộ quy tắc mặc định."; có alert câu lỗi | alert thành công (1.8) |
    | BC-C2c | `useMSTAssignmentRowCommitWorkspace` | `saveMSTRow` = `vi.fn(async () => ({ ok:true, row, key, previousKey }))` | `await commitRow(<dòng có thay đổi>)` | `alertFn` được gọi với "Đã lưu thay đổi cho dòng này." | "Không thể lưu dòng này. Vui lòng thử lại sau." (1.14) |
    | BC-C2d | `useMSTAssignmentImportSaveWorkspace` | `persistRows` → `preHandledReject(new Error('Bạn không có quyền cập nhật gán MST.'))` | `await onSave()` | `alertFn` không có "Lưu thành công!"; có lời gọi bắt đầu bằng "Lưu thất bại" chứa câu lỗi | "Lưu thành công!" (1.13) |

    Mức máy chủ (`tests/server-v4/v4SavePaths.bugCondition.test.js`):

    | Mã | Đối tượng | Dữ liệu giả | Kỳ vọng (mã đã sửa) | Trên mã chưa sửa |
    |---|---|---|---|---|
    | BC-A5 | `new PostgresKpiAdjustmentsStore(pool).createAdjustment(record)` với `record.createdBy='nv.lan'`, `record.updatedBy='nv.lan'` | pool trả `{ rows:[], rowCount:1 }` | lời gọi có `INSERT INTO kpi_adjustments`: `params[20] === 'nv.lan'` và `params[22] === 'nv.lan'` | `null` (1.6) |
    | BC-A6 | `readAdjustmentById('adj-1')` | pool trả `{ rows:[] }` | câu SQL chứa `AS created_by`, `AS approved_by`, `deleted_at IS NULL` | thiếu (1.6) |
    | BC-B9 | `new PostgresKpiRulesStore(pool).writeRuleCollection(<2 bộ>)` | pool ném lỗi ở câu `INSERT INTO kpi_rule_sets` thứ hai | promise bị từ chối; `committedStatements(log)` không có `DELETE FROM kpi_rule_sets` | `DELETE` chạy ngoài giao dịch (2.29) |
    | BC-B10 | `PostgresKpiRulesAsyncReader.readRuleCollection()` | 1 dòng, `rules_jsonb.applyFrom = '2099-12-31'` | `sets[0].applyFrom === '2099-12-31'` | `'2099-12-31T00:00:00.000Z'` (2.7) |
    | BC-C1 | `new PostgresTeamsStore(pool).writeRoster(roster)`; roster: tổ `team-1` có nhân viên `team-1-phuong` (Phương) | `SELECT ... FROM teams` trả `[{ id:'row-t1', legacy_team_id:'team-1' }]`; `SELECT ... FROM team_members` trả `[{ id:'row-m1', team_id:'row-t1', legacy_member_id:'team-1-phuong', full_name:'Phương' }]`; câu khác trả `{ rows:[] }` | câu `INSERT INTO teams` của `team-1` dùng id `'row-t1'`; `INSERT INTO team_members` của `team-1-phuong` dùng id `'row-m1'` (vị trí tham số id đọc từ hằng `INSERT_*_SQL` trong `postgresTeamsStore.ts`); không có `DELETE FROM team_members` thiếu `id = ANY` | id ngẫu nhiên, xóa toàn bộ (1.19) |
    | BC-C2e | `PostgresMstAssignmentAsyncReader.readMstAssignmentRows()` | pool trả `{ rows:[] }` | câu SQL chứa `upper(ma.valid_during) - 1` và `person_import_name` | không có (KT-07, QĐ-06) |
    | BC-C2f | `readSharedSyncValue(persistence, 'mst_history_v1')` | `persistence.mstAssignmentsReader.readHistoryEntries = vi.fn(async () => [E])` với `E = { id:'mst-evt-7', mst:'0101234567', field:'person_import', from:'A', to:'B', actor:'admin', timestamp:'2026-11-24T03:10:00.000Z', rowKey:'0101234567__2026-01-01__', type:'update' }` | trả `[E]` | `[]` (1.18) |
    | BC-D5 | `readSharedSyncValue(persistence, 'ui_layout_config_v1', { username:'admin', role:'admin' })` | `persistence.uiPreferencesStore.readLayout = vi.fn(async () => L)`, `L = { importData:{ columns:{ hidden:['history','update','status','agency'], version:2, widths:{ mst:140 } } } }` | trả `L` | `{}` (1.23) |
  - Lệnh verify: `pnpm exec vitest run tests/v4SavePaths.bugCondition.test.js tests/v4SavePaths.bugCondition.hooks.test.jsx --maxWorkers=2` và `pnpm exec vitest run tests/server-v4/v4SavePaths.bugCondition.test.js --environment node --maxWorkers=2`.
  - Độ khó: khó. Nhiều giả lập; phần khó nhất là bảng định tuyến `fetch` và việc gỡ/gắn lại listener `unhandledRejection`. Làm từng nhóm một, chạy từng `describe` bằng `-t "BC-D"` trước khi viết nhóm sau.
  - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 1.13, 1.14, 1.18, 1.19, 1.20, 1.21, 1.22, 1.23, 1.24_

- [x] 2. Viết test giữ nguyên hành vi (TRƯỚC khi sửa)
  - **Property 2: Preservation** - Hành vi ngoài điều kiện lỗi giữ nguyên
  - **IMPORTANT**: Làm theo cách "quan sát trước": chạy mã CHƯA sửa với đầu vào không thỏa `isBugCondition` (chỉ đọc, ghi khóa khác, thao tác bị giao diện chặn), ghi lại kết quả thật, rồi viết property khẳng định đúng kết quả đó.
  - Đầu vào không thỏa điều kiện lỗi (design §Preservation Requirements): mọi thao tác chỉ đọc; ghi `team_roster_v1`, `kpi_command_center_pins_v1`, cài đặt Điểm KPI +/-, Đại lý HQ trên trang Đại lý HQ; thao tác bị giao diện chặn vì thiếu quyền, dữ liệu sai, không có thay đổi, bấm Hủy.
  - File (3 file mới; dùng lại `tests/helpers/v4SavePathsHarness.js`, KHÔNG import `v4SavePathsFixedGroups.js`):
    - `tests/v4SavePaths.preservation.test.js`
    - `tests/v4SavePaths.preservation.hooks.test.jsx`
    - `tests/server-v4/v4SavePaths.preservation.test.js`
  - Bước làm:
    1. Với từng dòng bảng dưới: viết lời gọi, chạy trên mã chưa sửa, in kết quả bằng `console.log` tạm, ghi kết quả quan sát thành hằng trong test (chú thích `// Quan sát trên mã chưa sửa (HEAD <sha>)`), xóa `console.log`.
    2. Viết property bằng `fast-check` (`numRuns: 100`, seed cố định khi báo lỗi) cho dòng có ghi "property"; ca cụ thể cho dòng còn lại. Tên `describe` bắt đầu `PR-<nhóm>`.
    3. Test mức store dùng `installFetchStub({ mode:'ok', guardedPutStatus:200 })` và `captureUnhandledRejections()` (không khẳng định số unhandled ở task này) để mã chưa sửa chạy êm.
    4. Chạy ba file: phải PASS trên mã chưa sửa.
  - Không được: sửa file trong `src/` hoặc `server-v4/`; khẳng định hành vi mà quan sát không thấy; đổi kỳ vọng cho khớp mã đã sửa ở task sau (task sau phải giữ các test này xanh không sửa, trừ chỗ ghi rõ ở design là thay đổi có chủ đích).
  - Nghiệm thu: ba file PASS trên mã chưa sửa; mỗi dòng bảng có ít nhất một khẳng định; nếu quan sát khác cột "Dự kiến" thì ghi giá trị thật vào test và nêu trong báo cáo (không tự sửa mã).
  - Test:

    | Mã | Hành vi giữ | Đối tượng | Dự kiến (xác nhận bằng quan sát) |
    |---|---|---|---|
    | PR-A1 | 3.6 công thức điểm | property: `computeAdjustmentTotal({ category, unitPoints, quantity, mode, extraQuantity, extraUnitPoints }, { normalizeStr, roundAdjustmentPoint })` (`src/lib/kpiAdjustments/entries.js`; lấy `normalizeStr`, `roundAdjustmentPoint` từ nơi `storeRuntime.js` truyền vào `createKpiAdjustmentStore`), `quantity`, `extraQuantity` nguyên 0..200, điểm bội số 0,5 trong -20..20 | kết quả = giá trị quan sát (ghi công thức quan sát được) |
    | PR-A2 | 3.7 chỉ cộng phiếu đã duyệt | property: `createKpiAdjustmentStore({ getItem:() => null, setItem: vi.fn(), updateCachedItem: vi.fn(), normalizeStr, normalizeMST, roundAdjustmentPoint }).mapAdjustmentsByMonth(list)`, `list` ngẫu nhiên trạng thái `pending/approved/rejected` | mọi phiếu trong kết quả có `status === 'approved'`; mọi phiếu `approved` có tháng đều có mặt |
    | PR-A3 | 3.4 cài đặt Điểm KPI | `saveKpiAdjustmentSettings({ autoApprove:{ enabled:true } }, { actor:'admin', permissions:{ adjustApprove:true } })` (`@/lib/store.js`) | đúng 1 lời gọi `PUT /api/v4/kpi-adjustments/settings`; 0 PUT shared-sync |
    | PR-B1 | 3.9 không xóa bộ cuối | `deleteRule('rule-v2', { actor:'admin' })` khi `kpi_rules_v2` chỉ có 1 bộ (bọc `settle`) | lỗi chứa "Không thể xóa bộ quy tắc cuối cùng."; `stub.calls` rỗng |
    | PR-B2 | 3.1 đọc quy tắc | `loadRuleCollection()` với `SEED_RULES` đầy đủ (bậc `to` hữu hạn) | `id`, `name`, `applyFrom`, `groups`, `license`, `bonuses` từng bộ bằng giá trị quan sát; `stub.calls` rỗng |
    | PR-C1 | 3.11 chuẩn hóa dòng MST | property: `createMSTAssignmentStore({ getItem: <trả bảng ngẫu nhiên>, setItem: vi.fn(), removeItem: vi.fn(), updateCachedItem: vi.fn(), mstApi:{ saveMstChanges: vi.fn() } }).getMSTMap()`; MST có chữ, khoảng trắng, gạch; người phụ trách rỗng hoặc có | MST chỉ còn chữ số; `status` = "Đã gán nhân viên" khi đủ hai người, "Chưa gán nhân viên" khi thiếu (theo quan sát, kể cả khi đầu vào có `status`) |
    | PR-C2 | 3.8, 3.11 chặn ở client | cùng store, `saveMSTRow`: dòng thiếu MST; dòng đổi khóa trùng dòng khác; dòng giống hệt; `originalKey` không tồn tại | `reason` lần lượt `invalid`, `conflict`, `no-change`, `not-found`; `setItem`, `removeItem`, `updateCachedItem`, `mstApi.saveMstChanges` không được gọi |
    | PR-C3 | 3.12 tra người phụ trách theo ngày | property: `getMSTFor(mst, isoDate)` của cùng store, 1..5 khoảng hiệu lực không chồng nhau, ngày nằm trong một khoảng | trả đúng dòng chứa ngày |
    | PR-C4 | 3.13 trang Đại lý HQ | `upsertHQAgencies(rows, { actor:'admin' })` (`@/lib/store.js`), `hq_agencies_v1` 3 MST, `rows` = 2 MST cũ (1 đổi đại lý) + 1 MST mới | tập MST của `POST /api/v4/hq-agencies` và `DELETE /api/v4/hq-agencies/:mst` bằng tập quan sát (trang Đại lý HQ là danh mục đầy đủ: MST không còn trong `rows` bị xóa); mỗi `PATCH /api/v4/shared-sync/declarations` ≤ 200 dòng |
    | PR-D1 | 3.14 store cấu hình cột | `createImportColumnConfigStore({ readUILayoutConfig:() => L0, writeUILayoutConfig: spyW, saveImportColumnsRemote: spyR, updateCachedLayout: spyC })`: `saveImportColumnConfig({ hidden: <mọi mã trong IMPORT_COLUMN_IDS> })` và lưu lại đúng cấu hình đang có | trả cấu hình hiện tại; `spyW`, `spyR`, `spyC` không được gọi |
    | PR-D2 | 3.1, 3.14 đọc cấu hình cột | property: `getImportColumnConfig()` của cùng store với `L0` ngẫu nhiên (mã cột lạ, trùng, độ rộng âm/lớn) | `hidden` không trùng, chỉ gồm mã hợp lệ; độ rộng theo quan sát (≥ 80); ẩn hết cột dữ liệu → trả mặc định |
    | PR-T1 | 3.2 Tổ đội | `setTeamRoster(<roster 2 tổ>, { actor:'admin' })` (`@/lib/store.js`) | đúng 1 `PUT /api/v4/shared-sync/storage/team_roster_v1`; `getTeamRoster()` sau đó bằng roster đã chuẩn hóa (quan sát) |

    Mức hook (`tests/v4SavePaths.preservation.hooks.test.jsx`, giả hàm ghi bằng `vi.fn`):

    | Mã | Hook và thao tác | Dự kiến |
    |---|---|---|
    | PR-H1 | `useKpiAdjustmentForm`: `staffName` rỗng, `handleSubmit` | `formError` = "Vui lòng nhập tên nhân viên."; `saveKpiAdjustment` không được gọi |
    | PR-H2 | `useKpiAdjustmentForm`: tài khoản không có `adjustSubmit`/`adjustApprove` | `formError` = "Tài khoản hiện không có quyền tạo điểm KPI bổ sung."; không gọi |
    | PR-H3 | `useMSTAssignmentRowCommitWorkspace`: `isReadOnly`; dòng không đổi | "Bạn không có quyền cập nhật dòng này."; "Không có thay đổi mới để lưu."; `saveMSTRow` không được gọi |
    | PR-H4 | `useMSTAssignmentImportSaveWorkspace`: `isReadOnly`, `onSave` | "Bạn không có quyền lưu bảng MST."; `persistRows` không được gọi |
    | PR-H5 | `useDataImporterColumnConfig`: bản nháp ẩn mọi cột dữ liệu, Áp dụng; tài khoản không phải admin đổi cột `status` | `columnDraftError` = "Cần giữ lại ít nhất một cột dữ liệu hiển thị."; câu "Chỉ tài khoản admin mới được thay đổi hiển thị của mục này."; `saveImportColumnConfig` không được gọi |
    | PR-H6 | `useDataImporterColumnConfig`: `handleResetColumnConfig` với `saveImportColumnConfig = vi.fn(async (c) => c)` | được gọi một lần với `hidden` chứa `history`, `update`, `status` và `widths` = `{}` (theo quan sát) |
    | PR-H7 | `useRulesEditorWorkflow`: `confirm` trả `false` khi xóa bộ và khi khôi phục phiên bản | `deleteRule`, `restoreRuleVersion` không được gọi |

    Mức máy chủ (`tests/server-v4/v4SavePaths.preservation.test.js`):

    | Mã | Hành vi giữ | Đối tượng | Dự kiến |
    |---|---|---|---|
    | PR-S1 | 3.2 | `writeSharedSyncValue(persistence, 'team_roster_v1', roster)`; `persistence.teamsStore` giả có cả `writeRoster` và `writeRosterWithSync` (trả `roster` / `{ roster, mstSync }`) | trả roster như quan sát; một trong hai hàm được gọi đúng 1 lần |
    | PR-S2 | 3.2 | `writeSharedSyncValue(persistence, 'kpi_command_center_pins_v1', pins)` (persistence giả theo nhánh đang dùng trong `sharedSyncStorage.ts`) | trả giá trị như quan sát |
    | PR-S3 | 3.1, Property 7 | `PostgresAdjustmentAsyncReader.readAdjustmentRows()` với 2 dòng mẫu (cột như câu SQL hiện tại) | kết quả `toMatchObject(<hằng quan sát>)` (chỉ so trường đang có, cho phép thêm trường) |
    | PR-S4 | 3.1, Property 7 | `PostgresKpiRulesAsyncReader.readRuleCollection()` với 2 dòng, `applyFrom` dạng `2099-12-31` | mọi trường trừ `applyFrom` khớp hằng quan sát; `applyFrom.slice(0, 10) === '2099-12-31'` |
    | PR-S5 | 3.1, Property 7 | `PostgresMstAssignmentAsyncReader.readMstAssignmentRows()`, pool trả dòng đã có đủ cột `mst, company, person_import, person_export, team, effective_from, effective_to, status` | kết quả bằng hằng quan sát |
    | PR-S6 | 3.5 duyệt tự động | `KpiAdjustmentsService` (khởi tạo như `tests/server-v4/postgresKpiAdjustmentsRoute.test.js`) với store giả trong bộ nhớ; cài đặt duyệt tự động bật bởi `tp.minh`; `staff` tạo phiếu | `status:'approved'`, `approvedBy:'tp.minh'`, lịch sử có mục chi tiết bắt đầu "Duyệt tự động" |
    | PR-S7 | 3.6 giới hạn điểm | cùng service: tổng điểm 10001; tài khoản không có `adjustOverridePoints` gửi `totalPoints` | lỗi 400 với câu có sẵn; tổng điểm theo công thức (quan sát) |
  - Lệnh verify: `pnpm exec vitest run tests/v4SavePaths.preservation.test.js tests/v4SavePaths.preservation.hooks.test.jsx --maxWorkers=2` và `pnpm exec vitest run tests/server-v4/v4SavePaths.preservation.test.js --environment node --maxWorkers=2`.
  - Độ khó: trung bình–khó. Phải quan sát trước, không đoán. Làm từng nhóm.
  - _Requirements: 3.1, 3.2, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.11, 3.12, 3.13, 3.14_

- [x] 3. Bước 0 — Nền chung

  - [x] 3.1 Tạo `requestV4Json` và `V4WriteError` với bảng câu lỗi tiếng Việt
    - File: tạo `src/lib/v4WriteRequest.js`; tạo `tests/v4WriteRequest.test.js`.
    - Bước làm:
      1. `export class V4WriteError extends Error { constructor(status, code, message, details) }`, gán `name = 'V4WriteError'`, `status`, `code`, `details`.
      2. `export const V4_FALLBACK_MESSAGES` = bảng design §Bước 0 (0, 400, 401, 403, 404, 409, 413, 501, mặc định ≥ 500); `export function fallbackMessageForStatus(status)`.
      3. `export async function requestV4Json(method, url, body, { fetchFn } = {})`; mặc định `fetchFn = (...args) => fetchWithAuth(...args)` (`fetchWithAuth` từ `src/auth/localAuth.js`, import theo cách các file `src/lib/*` khác đang import). Làm đúng 5 bước của design §Bước 0: bỏ `body` và header khi `body === undefined`; `fetch` ném → `V4WriteError(0, 'network_error', <câu 0>)`; đọc JSON an toàn; `!response.ok || json?.ok === false` → ném với câu theo thứ tự (chuỗi `json.error` → `json.error.message` khi code không thuộc {`validation_error`, `VALIDATION_FAILED`, `internal_error`} và `status < 500` → câu dự phòng); thành công trả `json?.data !== undefined ? json.data : json`.
      4. JSDoc 2–3 dòng tiếng Việt: hàm dùng cho mọi đường ghi v4 mới; câu lỗi đã là tiếng Việt để hiện thẳng.
    - Không được: ghi cache; thử lại tự động; `console.log`; sửa file khác.
    - Nghiệm thu: file dưới 120 dòng; không import `storageClient`.
    - Test (`fetchFn` giả):

      | Đầu vào | Kỳ vọng |
      |---|---|
      | `fetchFn` ném `TypeError('Failed to fetch')` | ném `V4WriteError` `status 0`, `code 'network_error'`, câu "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại." |
      | 200 `{ ok:true, data:{ a:1 } }` | trả `{ a:1 }` |
      | 200 `{ a:1 }` | trả `{ a:1 }` |
      | 201 thân rỗng | trả `null` |
      | 200 `{ ok:false, error:{ code:'x', message:'Câu máy chủ.' } }` | ném, `code 'x'`, câu "Câu máy chủ." |
      | 403 `{ ok:false, error:{ code:'forbidden', message:'Bạn không có quyền quản lý bộ quy tắc KPI.' } }` | câu của máy chủ |
      | 400 `{ error:{ code:'validation_error', message:'Invalid input' } }` | "Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại." |
      | 500 `{ error:{ code:'db', message:'relation x does not exist' } }` | "Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau." |
      | 501 `{ ok:false, error:'Chế độ lưu dự phòng (SQLite) chưa lưu lịch sử quy tắc.' }` | chuỗi đó |
      | 501 `{ ok:false, error:{ code:'persistence_unsupported', message:'...' } }` | "Chế độ lưu dự phòng (SQLite) chưa hỗ trợ thao tác này." |
      | 401, 404, 409, 413, 503 thân rỗng | câu tương ứng trong bảng; 503 → câu mặc định ≥ 500 |
      | `body === undefined` | `fetchFn` nhận `{ method }`, không có `body`, không có `Content-Type` |
      | `body = { x:1 }` | header `Content-Type: application/json`, `body === '{"x":1}'` |
    - Lệnh verify: `pnpm exec vitest run tests/v4WriteRequest.test.js --maxWorkers=2`; `pnpm exec eslint src/lib/v4WriteRequest.js tests/v4WriteRequest.test.js`.
    - Độ khó: dễ.
    - _Bug_Condition: nền cho mọi X thỏa isBugCondition (đường ghi mới dùng hàm này)_
    - _Expected_Behavior: lỗi máy chủ thành câu tiếng Việt cụ thể (2.26)_
    - _Preservation: không đổi `storageClient.setItem` và các đường ghi hiện có_
    - _Requirements: 2.24, 2.26_

  - [x] 3.2 Tạo `firstZodIssueMessage` cho máy chủ
    - File: tạo `server-v4/src/http/zodErrorMessage.ts`; tạo `tests/server-v4/zodErrorMessage.test.js`.
    - Bước làm:
      1. `export function firstZodIssueMessage(error: unknown, fallback: string): string`.
      2. `error instanceof ZodError` và `error.issues[0]?.message` chứa ký tự tiếng Việt có dấu (regex `/[À-ỹĐđ]/u`) → trả câu đó; ngược lại trả `fallback`. Chú thích: câu do schema đặt luôn là tiếng Việt có dấu; câu mặc định của zod là tiếng Anh.
    - Không được: sửa controller có sẵn ở sub-task này.
    - Nghiệm thu: file dưới 30 dòng.
    - Test:

      | Đầu vào | Kỳ vọng |
      |---|---|
      | `z.object({ name: z.string().min(1, 'Tên bộ quy tắc KPI không được để trống.') })` parse `{ name:'' }` | "Tên bộ quy tắc KPI không được để trống." |
      | `z.object({ a: z.string() })` parse `{}` | `fallback` |
      | `new Error('x')` | `fallback` |
      | `null` | `fallback` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/zodErrorMessage.test.js --environment node --maxWorkers=2`; `pnpm exec eslint server-v4/src/http/zodErrorMessage.ts`.
    - Độ khó: dễ.
    - _Bug_Condition: nền cho lỗi 400 của mọi đường ghi mới_
    - _Expected_Behavior: 400 `invalid_request` kèm câu tiếng Việt (design N4)_
    - _Preservation: không đổi controller có sẵn_
    - _Requirements: 2.26, 2.31_

  - [x] 3.3 Tạo khung test chặn tái phát
    - File: tạo `tests/v4SavePathsWriteGuard.test.js`.
    - Bước làm:
      1. Hằng `ALL_GUARDED_KEYS` (năm khóa) và `ALL_GUARDED_IDENTIFIERS` (`KPI_ADJUSTMENTS_KEY`, `RULES_KEY`, `MST_KEY`, `MST_HISTORY_KEY`, `UI_LAYOUT_KEY`, `rulesKey`, `mstKey`, `mstHistoryKey`, `uiLayoutKey`) theo design §"Chặn tái phát".
      2. Danh sách đang áp dụng, ban đầu rỗng, mỗi nhóm thêm khi ship: `GUARDED_KEYS = []`, `GUARDED_IDENTIFIERS = []`, `WIRED_BLOCKS = []` (tên lời gọi trong `src/lib/storeRuntime.js`).
      3. Hàm: `buildSetItemPattern(keys, identifiers)` → regex `\b(setItem|removeItem)\(\s*(<IDENT>|'<key>'|"<key>"|`<key>`)\s*[,)]` hoặc `null` khi cả hai rỗng; `buildUrlPattern(keys)` → regex chuỗi `shared-sync/storage/<key>` hoặc `null`; `listSourceFiles(dir)` (`.js/.jsx/.ts/.tsx` trong `src/`); `findHits(files, pattern)` → mảng `file:dòng: nội dung`; `extractCallBlock(source, name)` → đoạn từ `name({` tới dấu `})` khớp ngoặc (đếm `{`/`}`).
      4. Test tĩnh: `setItem/removeItem` với khóa đang chặn → `[]`; chuỗi URL → `[]`; mỗi khối trong `WIRED_BLOCKS` không chứa `\bsetItem\b` hoặc `\bremoveItem\b`.
      5. Test tự kiểm: ghi file tạm `tests/.tmp-v4-save-paths-guard-sample.js` gồm 7 dòng mẫu cấm (`setItem('kpi_rules_v2', x)`, `setItem(MST_KEY, x)`, `removeItem(mstHistoryKey)`, `setItem("ui_layout_config_v1", x)`, `` setItem(`kpi_adjustments_v1`, x) ``, `fetch('/api/v4/shared-sync/storage/mst_rows_v2')`, `setItem(RULES_KEY)`), quét bằng mẫu của `ALL_*` → đúng 7 lần bắt; xóa file trong `finally`. `extractCallBlock` trên chuỗi mẫu có ngoặc lồng trả đúng đoạn.
    - Không được: sửa file trong `src/`; bỏ test tự kiểm.
    - Nghiệm thu: PASS với danh sách rỗng; file tạm không còn sau khi chạy (`Test-Path tests/.tmp-v4-save-paths-guard-sample.js` = False).
    - Test: như bước 4–5.
    - Lệnh verify: `pnpm exec vitest run tests/v4SavePathsWriteGuard.test.js --maxWorkers=2`.
    - Độ khó: dễ–trung bình (mẫu theo `tests/declWritePathGuard.test.js`).
    - _Requirements: 2.27_

  - [x] 3.4 Script đếm dòng và so dữ liệu trước/sau trên stack test
    - File: tạo `.cutover/save-paths-counts.mjs`; tạo `.cutover/probe-save-paths-parity.mjs` (thư mục `.cutover/` bị ignore, không commit).
    - Bước làm:
      1. `save-paths-counts.mjs [--out <file>] [--compare <file>]`: kết nối `pg` bằng tài khoản migration như `.cutover/apply-pending.mjs` (đọc `env` từ `./accept-lib.mjs`), không in chuỗi kết nối. Với từng bảng kiểm `to_regclass('public.<bảng>')`; bảng chưa có → `null`. Đếm: `kpi_adjustments` (tổng; số dòng `deleted_at IS NOT NULL` nếu cột có, kiểm bằng `information_schema.columns`), `kpi_rule_sets`, `kpi_rule_set_history`, `mst_assignments`, `mst_assignment_events`, `teams`, `team_members`, `tax_code_agency_bindings`, `tax_code_agency_binding_agents`, `tax_code_agency_binding_events`, `config_documents WHERE config_key LIKE 'ui_layout_config_v1:%'`, `auth_accounts`, `declarations`. Thêm `team_members_id_hash` = sha256 của danh sách `id` đã sắp xếp (để thấy mã dòng đổi). In một dòng `COUNTS_RESULT {...}`; `--out` ghi file; `--compare` so với file, in khác biệt, exit 1 nếu khác. Khi so: giá trị `null` ở bản trước (bảng/cột chưa có) và `0` ở bản sau (migration vừa tạo) coi là bằng nhau.
      2. `probe-save-paths-parity.mjs --snapshot <tên> [--compare <tên trước>]`: `login()` từ `./accept-lib.mjs`; `GET /api/v4/shared-sync/storage/<k>` cho `kpi_adjustments_v1`, `kpi_rules_v2`, `mst_rows_v2`; giá trị lấy từ trường `raw` (parse JSON); ghi `.tmp/save-paths-parity-<tên>.json`. `--compare`: theo Property 7 — cùng số phần tử; ghép phần tử theo `id` (phiếu KPI, bộ quy tắc trong `sets`) hoặc `mst__effective_from__effective_to` (MST); mọi trường có ở bản trước phải bằng ở bản sau, riêng `applyFrom` so 10 ký tự đầu. In `PARITY_RESULT {"ok":...,"diffs":[...]}`; exit 1 khi lệch.
    - Không được: ghi dữ liệu; in mật khẩu hoặc URL có mật khẩu; đặt script ngoài `.cutover/`.
    - Nghiệm thu: `node --check` cả hai file exit 0; chạy thật ở checkpoint 3.6.
    - Test: kiểm thật ở 3.6 (script vận hành cục bộ, không có vitest).
    - Lệnh verify: `node --check .cutover/save-paths-counts.mjs; node --check .cutover/probe-save-paths-parity.mjs`.
    - Độ khó: dễ.
    - _Requirements: 2.30_

  - [x] 3.5 Thư viện nghiệm thu chung và cổng UI 4180
    - File: tạo `.cutover/accept-save-paths-lib.mjs`; sửa `.cutover/ui.json` (bị ignore).
    - Bước làm:
      1. `.cutover/ui.json`: đổi cổng trong `args` từ `5175` sang `4180` (Windows giữ chỗ dải 5141–5240; probe cũ dùng 4180). Giữ `api: http://127.0.0.1:5001`.
      2. `accept-save-paths-lib.mjs` re-export `api`, `login`, `env`, `BASE` từ `./accept-lib.mjs` và export:
         - `UI = 'http://127.0.0.1:4180'`, `GUARDED_KEYS`, `MARK = 'ACCEPT-SAVE-PATHS'`, `TEMP_USER = 'accept-sp-staff'`, `TEST_MSTS` (`0999000001`..`0999000009`).
         - `tempPassword()`: sha256(`env.KPI_BOOTSTRAP_ADMIN_PASSWORD` + `':accept-sp'`) cắt 20 ký tự + `'Aa1!'`; không bao giờ in.
         - `ensureTempAccount(role = 'staff')`: admin `POST /api/v4/auth/accounts` `{ username: TEMP_USER, password: tempPassword(), role, name: 'ACCEPT tài khoản tạm' }`; đã có → bỏ qua. `deleteTempAccount()`: `DELETE /api/v4/auth/accounts/accept-sp-staff`.
         - `apiAs(username, password)`: phiên `fetch` riêng (cookie jar riêng, header `x-csrf-token` như `accept-lib.mjs`) trả hàm `(method, path, body) → { status, json }`.
         - `openSession(browser, { username, password })`: `browser.newContext({ viewport:{ width:1440, height:900 } })`; `ctx.request.post(UI + '/api/v4/auth/login', ...)`; `ctx.addInitScript` gom `unhandledrejection` vào `window.__unhandled`; `page.on('pageerror')`; `page.on('response')` đếm `PUT` có đường dẫn `/shared-sync/storage/<khóa bị chặn>`; `page.goto(UI)`, chờ nút "Đăng xuất". Trả `{ ctx, page, monitor }`; `monitor.snapshot(page)` → `{ guardedPuts, unhandled, pageErrors, guardedPutKeys }`.
         - `openTab(page, label)`: mở tab theo nhãn menu, mở nhóm menu thu gọn nếu cần (tổng quát hóa `openRules` của `.cutover/probe-shared-sync-ui.mjs`).
         - `delayRoute(page, pattern, ms)`, `abortRoute(page, pattern)`, `fulfillRoute(page, pattern, status, json)`, `unroute(page, pattern)`.
         - `expectNotVisibleWithin(page, locator, ms)`: trả `true` nếu `locator` không hiện trong `ms`.
         - `pgQuery(sql, params)`: pool tài khoản migration (như `apply-pending.mjs`), đóng pool sau mỗi lần gọi.
         - `readState(name)`, `writeState(name, obj)`: `.tmp/accept-save-paths-<name>.json`.
         - `finish(name, phase, checks, monitorSnapshot)`: in `ACCEPT_RESULT {"group":..., "phase":..., "ok":..., "checks":[{id, ok, detail}], "guardedPuts":..., "unhandled":..., "pageErrors":...}`, ghi `.tmp/accept-save-paths-<name>-<phase>.json`, `process.exitCode = ok ? 0 : 1`.
         - `waitHealth(timeoutMs = 60000)`: hỏi `BASE + '/api/v4/health'` mỗi 1 s tới khi 200.
      3. Chạy trực tiếp: `--wait-health` → `waitHealth()`, exit 0/1; `--self-check` → kiểm `env` có các khóa cần (không in giá trị) và `ui.json` cổng 4180, in `SELF_CHECK ok`.
    - Không được: in mật khẩu, cookie, chuỗi kết nối; tạo tài khoản ngoài `accept-sp-staff`; dùng cổng khác 4180/5001.
    - Nghiệm thu: `node --check` exit 0; `node .cutover/accept-save-paths-lib.mjs --self-check` in `SELF_CHECK ok`.
    - Test: kiểm thật ở 3.6 và các checkpoint nhóm.
    - Lệnh verify: `node --check .cutover/accept-save-paths-lib.mjs; node .cutover/accept-save-paths-lib.mjs --self-check`.
    - Độ khó: trung bình.
    - _Requirements: 2.26, 2.27, 2.30_

  - [x] 3.6 Checkpoint Bước 0 — test xanh, chụp mốc dữ liệu
    - Chạy CP-1 đến CP-5 với: test client `tests/v4WriteRequest.test.js tests/v4SavePathsWriteGuard.test.js tests/v4SavePaths.bugCondition.test.js tests/v4SavePaths.bugCondition.hooks.test.jsx tests/v4SavePaths.preservation.test.js tests/v4SavePaths.preservation.hooks.test.jsx`; test server `tests/server-v4/zodErrorMessage.test.js tests/server-v4/v4SavePaths.bugCondition.test.js tests/server-v4/v4SavePaths.preservation.test.js`; typecheck cả hai phía; CP-5 dùng `pnpm test:safe:all` (xác nhận các ca `it.fails` và việc gỡ listener không làm hỏng lượt chạy đầy đủ).
    - Nghiệm thu thật của Bước 0 (chưa có đường lưu mới): CP-6 với tên nhóm `baseline` (mốc cho task 10.2), thêm `node .cutover/probe-shared-sync-keys.mjs` (phải thấy năm khóa GET 200, PUT 404, `unchanged: true`: lỗi vẫn còn, dữ liệu không đổi); rồi CP-7 (`appliedCount: 0`), CP-8, CP-9 (`baseline-after` so `baseline-before`), CP-12.
    - Sổ sách: `task.md` mục `Active Slice` đổi sang spec `v4-save-paths-data-loss-fix` (bead `cng-b19`, `cng-g72`, `cng-stx`, `cng-il0`); chạy từ gốc repo `wsl -d Ubuntu-2204 -u sam --exec bd update <id> --status in_progress` cho bốn bead; CP-13.
    - Ensure all tests pass, ask the user if questions arise.
    - Độ khó: dễ (chỉ chạy lệnh), lâu.
    - _Requirements: 1.1, 1.7, 1.13, 1.21, 2.30_

- [x] 4. Nhóm D — Cấu hình cột tab Danh sách (`cng-b19`, khóa `ui_layout_config_v1`, không có migration)

  - [x] 4.1 Chuyển danh sách mã cột sang `packages/domain` để client và máy chủ dùng chung
    - File: tạo `packages/domain/src/importColumnIds.js`; tạo `packages/domain/src/importColumnIds.d.ts`; sửa `src/lib/importColumnConfig.js`; tạo `tests/importColumnIds.test.js`.
    - Bước làm:
      1. Kiểm kê nơi dùng `IMPORT_COLUMN_IDS`, `IMPORT_AUX_COLUMN_IDS`, `IMPORT_SENSITIVE_COLUMNS` trong `src/` và `tests/` (grep). Tên export giữ nguyên.
      2. Chép sang `importColumnIds.js` (giữ `Object.freeze`): `IMPORT_COLUMN_IDS`, `IMPORT_AUX_COLUMN_IDS`, `IMPORT_SENSITIVE_COLUMNS`, `IMPORT_CONFIG_COLUMN_IDS` (hằng nội bộ hiện có ở `importColumnConfig.js:21`), `DEFAULT_HIDDEN_IMPORT_COLUMN_IDS` (danh sách ẩn mặc định đang dùng trong `DEFAULT_IMPORT_COLUMN_CONFIG`), `DEFAULT_IMPORT_COLUMN_VERSION = 2`, `MIN_IMPORT_COLUMN_WIDTH = 80`.
      3. `importColumnIds.d.ts`: khai báo `readonly string[]` và `number` cho các export (theo kiểu các file `.d.ts` khác trong `packages/domain/src`).
      4. `importColumnConfig.js`: import các hằng từ `../../packages/domain/src/importColumnIds.js` (đường dẫn tương đối như `src/lib/storageClient.js`), xóa định nghĩa trùng, vẫn `export` ba hằng cũ (re-export cùng tham chiếu).
    - Không được: đổi giá trị hoặc thứ tự mã cột; đổi logic chuẩn hóa; thêm vào `packages/domain/src/index.js`.
    - Nghiệm thu: `src/lib/importColumnConfig.js` ngắn đi; giá trị bằng bản `git show HEAD:src/lib/importColumnConfig.js`.
    - Test (`tests/importColumnIds.test.js`):

      | Kiểm | Kỳ vọng |
      |---|---|
      | `IMPORT_COLUMN_IDS`, `IMPORT_AUX_COLUMN_IDS`, `IMPORT_SENSITIVE_COLUMNS` | bằng mảng chép từ `git show HEAD:src/lib/importColumnConfig.js` (dán cứng vào test) |
      | export từ `@/lib/importColumnConfig.js` | `toBe` cùng tham chiếu với export từ `packages/domain/src/importColumnIds.js` |
      | `MIN_IMPORT_COLUMN_WIDTH` | `80` |
      | `DEFAULT_HIDDEN_IMPORT_COLUMN_IDS` | chứa `history`, `update`, `status` |
    - Lệnh verify: `pnpm exec vitest run tests/importColumnIds.test.js tests/importColumnConfig.test.js tests/useDataImporterColumnConfig.test.jsx --maxWorkers=2`; `pnpm exec eslint packages/domain/src/importColumnIds.js src/lib/importColumnConfig.js tests/importColumnIds.test.js`.
    - Độ khó: dễ.
    - _Bug_Condition: chuẩn bị cho X.group = COLUMN_LAYOUT_
    - _Expected_Behavior: máy chủ chuẩn hóa đúng như client (design D.1)_
    - _Preservation: 3.14 — danh sách cột và cột mặc định không đổi_
    - _Requirements: 2.21, 3.14_

  - [x] 4.2 Store máy chủ cho cấu hình cột (PostgreSQL, SQLite, chưa cấu hình)
    - File: tạo `server-v4/src/modules/ui-preferences/uiPreferencesStore.ts`; tạo `server-v4/src/modules/ui-preferences/postgresUiPreferencesStore.ts`; tạo `server-v4/src/modules/ui-preferences/sqliteUiPreferencesStore.ts`; tạo `tests/server-v4/uiPreferencesStore.test.js`.
    - Bước làm:
      1. `uiPreferencesStore.ts`: `export type ImportColumnsConfig = { hidden: string[]; version: number; widths: Record<string, number> }`; interface `UiPreferencesStore` đúng design D.3; `export class UiPreferencesHttpError extends Error { constructor(public status: number, public code: string, message: string) }`; `export function uiLayoutConfigKey(usernameKey: string) { return 'ui_layout_config_v1:account:' + usernameKey; }`; `export function createUnsupportedUiPreferencesStore(): UiPreferencesStore` — cả hai hàm ném `UiPreferencesHttpError(501, 'persistence_unsupported', 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ thao tác này.')`.
      2. `postgresUiPreferencesStore.ts`: `class PostgresUiPreferencesStore implements UiPreferencesStore`, constructor `(pool: PoolLike)`. `readLayout(k)`: `SELECT document FROM config_documents WHERE config_key = $1` → `rows[0]?.document ?? null`. `writeImportColumns(k, columns, actor)`: chạy nguyên câu UPSERT ở design D.2 với `[$1 = uiLayoutConfigKey(k), $2 = JSON.stringify(columns), $3 = actor]`, trả `{ layout: row.document, updatedAt: new Date(row.updated_at).toISOString() }`. Không có `ensureInitialized`/DDL.
      3. `sqliteUiPreferencesStore.ts`: constructor `(dbFile: string)`; mở DB và bảng `kv_store` theo đúng cách `server-v4/src/modules/kpi-rules/sqliteKpiRulesStore.ts` (dùng `ensureSqliteKvStore` của `@kpi/backend-shared/persistence`); cùng khóa; `writeImportColumns` đọc tài liệu, gộp `importData.columns`, ghi lại trong `database.transaction(...)`; trả cùng dạng.
    - Không được: thêm migration; đổi bảng `config_documents`; ghi đè phần khác của tài liệu.
    - Nghiệm thu: ba file mới, mỗi file dưới 150 dòng.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | PG `readLayout('admin')`, pool trả 0 dòng | `null`; tham số `['ui_layout_config_v1:account:admin']` |
      | PG `writeImportColumns('admin', cols, 'admin')` | 1 câu `INSERT INTO config_documents ... ON CONFLICT (config_key) DO UPDATE`; `params[1] === JSON.stringify(cols)`; trả `layout` và `updatedAt` ISO |
      | SQLite (file DB tạm trong thư mục tạm của OS, như `tests/server-v4/sqliteTeamsStore.test.js`): ghi rồi đọc | đọc ra `{ importData:{ columns: cols } }` |
      | SQLite: tài liệu đã có `{ other:1, importData:{ x:1 } }` rồi ghi | giữ `other:1` và `importData.x:1` |
      | `createUnsupportedUiPreferencesStore().readLayout('a')` | ném `status 501`, `code 'persistence_unsupported'` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/uiPreferencesStore.test.js --environment node --maxWorkers=2`; `pnpm exec eslint server-v4/src/modules/ui-preferences`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.group = COLUMN_LAYOUT, X.runtime ∈ {V4_POSTGRES, V4_SQLITE}_
    - _Expected_Behavior: lưu theo từng tài khoản ở `config_documents` (KT-12, QĐ-07); SQLite ghi bền vững (2.25)_
    - _Preservation: tài liệu `config_documents` khác không bị đụng_
    - _Requirements: 2.21, 2.23, 2.25, 2.29_

  - [x] 4.3 Service cấu hình cột: chuẩn hóa, giữ một cột, chặn cột nhạy cảm
    - File: tạo `server-v4/src/modules/ui-preferences/uiPreferencesService.ts`; tạo `tests/server-v4/uiPreferencesService.test.js`.
    - Bước làm:
      1. `export const importColumnsBodySchema` đúng design D.2.
      2. `export function normalizeImportColumns(input): ImportColumnsConfig` (hàm thuần): bỏ mã không thuộc `IMPORT_CONFIG_COLUMN_IDS`, bỏ trùng, giữ thứ tự xuất hiện; `version = 2`; độ rộng: bỏ mã lạ, `Math.round`, kẹp `[MIN_IMPORT_COLUMN_WIDTH, 4000]`. Import hằng từ `../../../../packages/domain/src/importColumnIds.js`.
      3. `export function applySensitiveColumnDefaults(columns, isAdmin)`: không phải admin → thêm `status`, `history`, `update` vào `hidden` nếu thiếu (QĐ-08).
      4. `export class UiPreferencesService { constructor(private store: UiPreferencesStore) }`: `getImportColumns(actor)` và `saveImportColumns(actor, body)`. Không có `actor` → `UiPreferencesHttpError(401, 'auth_required', 'Bạn cần đăng nhập để lưu cấu hình cột.')`. `saveImportColumns`: parse schema (lỗi → 400 `invalid_request`, câu `firstZodIssueMessage(error, 'Danh sách cột ẩn không hợp lệ.')`); chuẩn hóa; ẩn hết mọi mã trong `IMPORT_COLUMN_IDS` → 400 `at_least_one_column` "Cần giữ lại ít nhất một cột dữ liệu hiển thị."; không phải admin (`isAdminRole(actor.role)` từ `packages/domain/src/accountRoles.js`) mà `hidden` thiếu một trong `status`, `history`, `update` → 403 `forbidden` "Chỉ tài khoản admin mới được thay đổi hiển thị của mục này."; gọi `store.writeImportColumns(toUsernameKey(actor.username), cols, actor.username)` (`toUsernameKey` từ `server-v4/src/modules/auth/authShared.ts`).
    - Không được: đọc/ghi `config_documents` trực tiếp; dùng câu tiếng Anh.
    - Nghiệm thu: file dưới 160 dòng.
    - Test (store giả trong bộ nhớ):

      | Đầu vào | Kỳ vọng |
      |---|---|
      | admin, `hidden:['agency','agency','xyz']`, `widths:{ mst:50, company:140.4, xyz:100 }` | lưu `hidden:['agency']`, `widths:{ mst:80, company:140 }`, `version:2` |
      | admin, `widths:{ mst:5000 }` | `mst:4000` |
      | admin, ẩn mọi mã trong `IMPORT_COLUMN_IDS` | 400 `at_least_one_column` |
      | staff, `hidden:['agency']` (thiếu cột nhạy cảm) | 403 câu "Chỉ tài khoản admin…" |
      | staff, `hidden:['agency','status','history','update']` | lưu được |
      | admin bỏ ẩn `status` | lưu được |
      | `actor = null` | 401 |
      | `hidden` là chuỗi | 400 `invalid_request` |
      | actor `Admin` và `admin` | cùng khóa `toUsernameKey` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/uiPreferencesService.test.js --environment node --maxWorkers=2`; `pnpm exec eslint server-v4/src/modules/ui-preferences`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.group = COLUMN_LAYOUT, X.op ∈ {applyColumns, resetColumns, resizeColumn}_
    - _Expected_Behavior: máy chủ tự kiểm quyền và dữ liệu (2.31, Property 8)_
    - _Preservation: 3.14 — luật giữ một cột, chỉ admin đổi cột nhạy cảm, độ rộng tối thiểu 80_
    - _Requirements: 2.21, 2.26, 2.31, 3.14_

  - [x] 4.4 Route `/api/v4/ui-preferences`, gắn vào app và `RuntimePersistence`
    - File: tạo `server-v4/src/modules/ui-preferences/uiPreferencesRoutes.ts`; sửa `server-v4/src/app/build-v4-app.ts`; sửa `server-v4/src/persistence/runtimePersistence.ts`; tạo `tests/server-v4/uiPreferencesRoutes.test.js`.
    - Bước làm:
      1. `buildUiPreferencesRouter(store: UiPreferencesStore | undefined, authStore)`: lấy tài khoản đang đăng nhập theo đúng cách `server-v4/src/modules/hq-agencies/` đang làm (đọc routes/controller của module đó); `store` không có → `createUnsupportedUiPreferencesStore()`. `GET /import-columns` → `{ ok:true, data:{ layout } }` (layout đã áp `applySensitiveColumnDefaults`); `PUT /import-columns` → `{ ok:true, data:{ layout, updatedAt } }`. Bắt `UiPreferencesHttpError` → `res.status(e.status).json({ ok:false, error:{ code, message } })`; lỗi khác → 500 `internal_error` + `console.error`.
      2. `build-v4-app.ts`: mount `/api/v4/ui-preferences` cạnh chỗ mount `/api/v4/shared-sync` (1–3 dòng). Không thêm vào `moduleCatalog`. Giữ nguyên middleware CSRF/cookie áp cho route ghi khác.
      3. `runtimePersistence.ts`: thêm `uiPreferencesStore: UiPreferencesStore` vào kiểu `RuntimePersistence`; nhánh PostgreSQL `new PostgresUiPreferencesStore(pool)`; nhánh SQLite `new SqliteUiPreferencesStore(dbFile)`. Tìm mọi chỗ TS khác dựng object `RuntimePersistence` (grep `projections:` và `teamsStore:` trong `server-v4/src`) và thêm `uiPreferencesStore: createUnsupportedUiPreferencesStore()`.
    - Không được: sửa route shared-sync ở sub-task này; đổi số module trong catalog.
    - Nghiệm thu: route mới trả đúng mã lỗi và câu tiếng Việt; test `appShell`, `moduleCatalog` không đổi kỳ vọng.
    - Test (supertest + `buildV4App` với `persistence` giả, theo `tests/server-v4/postgresHqAgenciesRoute.test.js`):

      | Ca | Kỳ vọng |
      |---|---|
      | GET không đăng nhập | 401 `auth_required` |
      | PUT admin `{ hidden:['agency'], widths:{ mst:140 } }` | 200, `data.layout.importData.columns.hidden` chứa `agency` |
      | PUT staff bỏ ẩn `status` | 403 "Chỉ tài khoản admin mới được thay đổi hiển thị của mục này." |
      | PUT admin ẩn hết cột dữ liệu | 400 `at_least_one_column` |
      | admin lưu, staff GET | staff thấy layout của mình (`{}` hoặc mặc định), không thấy layout của admin |
      | `persistence.uiPreferencesStore` vắng | 501 `persistence_unsupported` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/uiPreferencesRoutes.test.js tests/server-v4/appShell.test.js tests/server-v4/moduleCatalog.test.js --environment node --maxWorkers=2`; `pnpm exec eslint server-v4/src/modules/ui-preferences server-v4/src/app/build-v4-app.ts server-v4/src/persistence/runtimePersistence.ts`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.group = COLUMN_LAYOUT_
    - _Expected_Behavior: PUT trả layout máy chủ đã lưu (design N7); thiếu quyền 403 (2.31); SQLite không hỗ trợ → 501 (Property 9)_
    - _Preservation: 3.15 — các route đọc và module khác không đổi_
    - _Requirements: 2.21, 2.23, 2.25, 2.26, 2.31_

  - [x] 4.5 Shared-sync đọc cấu hình cột theo tài khoản đang đăng nhập
    - File: sửa `server-v4/src/app/shared-sync/sharedSyncStorage.ts`; sửa `server-v4/src/app/shared-sync/sharedSyncRoutes.ts`; sửa `tests/server-v4/sharedSyncRoutes.test.js`; sửa `tests/server-v4/sharedSyncStorageWriteGuard.test.js`.
    - Bước làm:
      1. Kiểm kê nơi gọi `readSharedSyncValue`, `buildSharedSyncBootstrapResponse` (đã biết: `sharedSyncRoutes.ts`, `legacyCompatShared.ts`, test).
      2. Thêm tham số cuối `viewer?: { username: string; role: string } | null` cho hai hàm. Nhánh `UI_LAYOUT_STORAGE_KEY`: có `viewer` → `const layout = await persistence.uiPreferencesStore.readLayout(toUsernameKey(viewer.username)) ?? {}`; không phải admin → áp `applySensitiveColumnDefaults` lên `layout.importData.columns` nếu có; lỗi store → `console.error('[ui-preferences] read failed', error.message)` và `{}`. Không có `viewer` → `{}` như cũ.
      3. `sharedSyncRoutes.ts`: GET `/storage/:key` và GET `/bootstrap` truyền `user` (từ `requireSharedSyncUser`) làm `viewer`. `legacyCompatShared.ts` không đổi.
      4. `tests/server-v4/sharedSyncStorageWriteGuard.test.js`: thêm `'ui_layout_config_v1'` vào `it.each`.
    - Không được: thêm nhánh ghi `ui_layout_config_v1` vào `writeSharedSyncValue`; đổi tên khóa hoặc dạng phản hồi.
    - Nghiệm thu: PUT `ui_layout_config_v1` qua shared-sync vẫn 404; GET trả cấu hình đúng tài khoản.
    - Test (`sharedSyncRoutes.test.js`):

      | Ca | Kỳ vọng |
      |---|---|
      | GET `/storage/ui_layout_config_v1` bằng admin, store giả trả L | `raw` parse ra L |
      | GET bằng staff, store trả layout không có `status` trong `hidden` | `hidden` có thêm `status`, `history`, `update` |
      | GET `/bootstrap` bằng admin | phần `ui_layout_config_v1` (nếu khóa có trong bootstrap) bằng L |
      | store ném lỗi | GET trả `{}`, không 500 |
      | PUT `/storage/ui_layout_config_v1` | 404 (giữ) |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/sharedSyncRoutes.test.js tests/server-v4/sharedSyncStorageWriteGuard.test.js tests/server-v4/v4SavePaths.preservation.test.js --environment node --maxWorkers=2`; `pnpm exec eslint server-v4/src/app/shared-sync`.
    - Độ khó: trung bình.
    - _Bug_Condition: tải lại trang sau khi lưu cấu hình cột (1.23)_
    - _Expected_Behavior: GET và bootstrap trả ngay giá trị đã lưu của tài khoản (2.23, 2.28)_
    - _Preservation: 3.1 — tên khóa, dạng phản hồi; 3.3 — chặn ghi `decl_rows_v1`, `import_logs_v1`_
    - _Requirements: 2.23, 2.28, 3.1, 3.3_

  - [x] 4.6 Client: API cấu hình cột, store chỉ đổi cache sau khi máy chủ xác nhận
    - File: tạo `src/lib/uiPreferencesApi.js`; sửa `src/lib/importColumnConfig.js`; sửa `src/lib/storeRuntime.js`; sửa `tests/importColumnConfig.test.js`.
    - Bước làm:
      1. Kiểm kê nơi gọi `createImportColumnConfigStore`, `configureImportColumnConfigRuntime` (đã biết: `storeRuntime.js`, `tests/importColumnConfig.test.js`).
      2. `uiPreferencesApi.js`: `export function createUiPreferencesApi({ request = requestV4Json } = {})` → `{ saveImportColumnsRemote({ hidden, widths }) { return request('PUT', '/api/v4/ui-preferences/import-columns', { hidden, widths }); } }`.
      3. `importColumnConfig.js` (`createImportColumnConfigStore`): bỏ tham số `writeUILayoutConfig`, thêm `saveImportColumnsRemote = null`, `updateCachedLayout = null`. Trong `saveImportColumnConfig`: giữ nguyên phần tính `next` và nhánh trả `current` khi không đổi hoặc ẩn hết cột dữ liệu. Có thay đổi: thiếu `saveImportColumnsRemote` → ném `Error('saveImportColumnsRemote chưa được cấu hình.')`; ngược lại xếp hàng: `const run = async () => { const data = await saveImportColumnsRemote({ hidden: next.hidden, widths: next.widths }); updateCachedLayout?.(data.layout); pushAuditLog?.(...như cũ...); return normalizeImportColumnConfig(data?.layout?.importData?.columns); }; const p = queue.then(run); queue = p.catch(() => undefined); return p;` (`let queue = Promise.resolve()` trong closure).
      4. `storeRuntime.js`: xóa hàm `writeUILayoutConfig` (khoảng dòng 156–163, chỗ gọi `setItem(UI_LAYOUT_KEY, …)`); lời gọi `configureImportColumnConfigRuntime({...})` truyền `saveImportColumnsRemote: uiPreferencesApi.saveImportColumnsRemote`, `updateCachedLayout: (layout) => updateCachedItem(UI_LAYOUT_KEY, layout)`, giữ `readUILayoutConfig`, `subscribeKey`, `pushAuditLog`, `uiLayoutKey`. Tạo `const uiPreferencesApi = createUiPreferencesApi()` một lần.
    - Không được: ghi cache trước khi gọi API; tăng dòng ròng của `storeRuntime.js`; đổi chữ ký export `saveImportColumnConfig(config, options)`.
    - Nghiệm thu: `(Get-Content src/lib/storeRuntime.js).Count` nhỏ hơn hoặc bằng trước khi sửa; grep `setItem(UI_LAYOUT_KEY` trong `src/` không còn.
    - Test (`tests/importColumnConfig.test.js`, sửa các ca cũ đang truyền `writeUILayoutConfig`):

      | Ca | Kỳ vọng |
      |---|---|
      | lưu có thay đổi, remote trả `{ layout: L }` | `updateCachedLayout` được gọi với `L`; kết quả = cột của `L` |
      | remote ném `V4WriteError(500, ...)` | promise bị từ chối; `updateCachedLayout` không được gọi; `getImportColumnConfig()` không đổi |
      | lưu không đổi | remote không được gọi |
      | hai lần lưu liên tiếp, lần 1 trả chậm 50 ms | `updateCachedLayout` được gọi theo thứ tự gọi (lần 1 rồi lần 2) |
      | lần 1 lỗi, lần 2 thành công | lần 2 vẫn chạy và cập nhật cache |
      | thiếu `saveImportColumnsRemote` | ném "saveImportColumnsRemote chưa được cấu hình." |
    - Lệnh verify: `pnpm exec vitest run tests/importColumnConfig.test.js tests/importColumnIds.test.js tests/store.test.js --maxWorkers=2`; `pnpm exec eslint src/lib/uiPreferencesApi.js src/lib/importColumnConfig.js src/lib/storeRuntime.js`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.group = COLUMN_LAYOUT (1.21, 1.22, 1.24)_
    - _Expected_Behavior: cache chỉ đổi bằng dữ liệu máy chủ sau 2xx; lỗi giữ cache (2.24, Property 3)_
    - _Preservation: 3.14 — chuẩn hóa, nhánh không đổi, nhật ký `import.columns.update`_
    - _Requirements: 2.21, 2.22, 2.24, 2.27, 3.14_

  - [x] 4.7 Hook cấu hình cột: chờ kết quả, báo lỗi, giữ bản nháp
    - File: sửa `src/components/dataImporter/useDataImporterColumnConfig.jsx`; sửa `tests/useDataImporterColumnConfig.test.jsx`; sửa `tests/dataImporterColumnConfigDialog.test.jsx`.
    - Bước làm:
      1. `handleUp` (khoảng dòng 141–158): `saveImportColumnConfig({ widths: sanitized }, { actor }).catch((error) => { console.error('Không thể lưu chiều rộng cột Import Data', error); toast.error('Không thể lưu chiều rộng cột. Vui lòng thử lại.', { prefix: false }); });`. Độ rộng trên màn hình giữ nguyên.
      2. `handleApplyColumnConfig` thành `async`: giữ các kiểm tra hiện có (3.14) trước khi gửi; `await saveImportColumnConfig(...)`; thành công → cập nhật state, đóng hộp thoại, `toast.success('Đã cập nhật cấu hình cột Import Data.', { prefix: false })`; lỗi → `setColumnDraftError(error.message)`, hộp thoại mở, bản nháp giữ.
      3. `handleResetColumnConfig` thành `async`: toast "Đã khôi phục cấu hình cột Import Data mặc định." chỉ sau thành công; lỗi → `toast.error('Không thể khôi phục cấu hình cột. Vui lòng thử lại.', { prefix: false })`, cấu hình đang hiện giữ.
      4. Chống gửi trùng: `const savingRef = useRef(false)`; Áp dụng/Khôi phục khi `savingRef.current === true` thì bỏ qua; đặt `true` trước `await`, `false` trong `finally`. (Quyết định kỹ thuật: không thêm prop `disabled` vì phải sửa thêm 4 file truyền props.)
      5. Kiểm toast cũ trong file có `{ prefix: false }`; thiếu thì thêm.
    - Không được: đổi luật chặn ở giao diện và câu thông báo hiện có; đổi kiểu trả về khác của hook.
    - Nghiệm thu: không còn lời gọi `saveImportColumnConfig` không có `await` hoặc `.catch` trong file.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | Áp dụng, save resolve | đóng hộp thoại, toast thành công sau khi promise xong |
      | Áp dụng, save reject "Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau." | `columnDraftError` = câu đó, hộp thoại mở, không có toast thành công |
      | Khôi phục, save reject | toast lỗi đúng câu, `{ prefix:false }`; không có toast thành công |
      | thả chuột, save reject | toast "Không thể lưu chiều rộng cột. Vui lòng thử lại." `{ prefix:false }`; `columnWidths` giữ giá trị mới |
      | bấm Áp dụng 2 lần khi lần 1 chưa xong | save được gọi 1 lần |
      | ẩn hết cột dữ liệu; staff đổi `status` | câu chặn cũ, save không được gọi (3.8) |
    - Lệnh verify: `pnpm exec vitest run tests/useDataImporterColumnConfig.test.jsx tests/dataImporterColumnConfigDialog.test.jsx tests/v4SavePaths.preservation.hooks.test.jsx --maxWorkers=2`; `pnpm exec eslint src/components/dataImporter/useDataImporterColumnConfig.jsx`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.op ∈ {applyColumns, resetColumns, resizeColumn} (1.21, 1.22)_
    - _Expected_Behavior: thông báo thành công sau `await`; lỗi tiếng Việt; bản nháp giữ; không unhandled rejection (2.21, 2.22, 2.24, 2.27)_
    - _Preservation: 3.8, 3.14 — chặn trước khi gửi, cùng câu_
    - _Requirements: 2.21, 2.22, 2.24, 2.26, 2.27, 3.8, 3.14_

  - [x] 4.8 Test chặn: thêm khóa `ui_layout_config_v1`
    - File: sửa `tests/v4SavePathsWriteGuard.test.js`.
    - Bước làm:
      1. Thêm `'ui_layout_config_v1'` vào `GUARDED_KEYS`; `'UI_LAYOUT_KEY'`, `'uiLayoutKey'` vào `GUARDED_IDENTIFIERS`; `'configureImportColumnConfigRuntime'` vào `WIRED_BLOCKS`.
      2. Chạy: không có vị trí nào bị bắt. Nếu bị bắt: báo vị trí (`file:dòng`), không nới mẫu.
    - Không được: sửa file `src/`.
    - Nghiệm thu: PASS.
    - Test: các test tĩnh và tự kiểm có sẵn.
    - Lệnh verify: `pnpm exec vitest run tests/v4SavePathsWriteGuard.test.js tests/declWritePathGuard.test.js --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.27_

  - [x] 4.9 Property test: chuẩn hóa máy chủ bằng chuẩn hóa client
    - **Property 2: Preservation** - Chuẩn hóa cấu hình cột của máy chủ trùng với client; người không phải admin luôn ẩn cột nhạy cảm
    - File: tạo `tests/server-v4/uiPreferencesNormalization.property.test.js`.
    - Bước làm:
      1. Bộ sinh: `hidden` = tập con ngẫu nhiên của `IMPORT_CONFIG_COLUMN_IDS` cộng 0–3 mã lạ, có thể trùng; `widths` = record mã (thật hoặc lạ) → số trong `[-100, 5000]`.
      2. Property A (admin): `normalizeImportColumns({ hidden, widths })` (máy chủ) so với `createImportColumnConfigStore({ readUILayoutConfig: () => ({ importData:{ columns:{ hidden, version:2, widths } } }) }).getImportColumnConfig()` (client) khi chưa ẩn hết cột dữ liệu: cùng tập `hidden`; cùng `widths` với độ rộng trong `[80, 4000]` (client không có cận trên: chỉ so mã có độ rộng ≤ 4000).
      3. Property B: `applySensitiveColumnDefaults(normalizeImportColumns(x), false).hidden` luôn chứa `status`, `history`, `update`.
      4. `numRuns: 100`; in seed khi fail.
    - Không được: sửa mã nguồn để test xanh mà không báo; nếu lệch thật giữa hai bên, ghi phản ví dụ và báo.
    - Nghiệm thu: PASS.
    - Test: như bước 2–3.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/uiPreferencesNormalization.property.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Requirements: 2.31, 3.14_

  - [x] 4.10 Xác nhận test khám phá nhóm D đã PASS
    - **Property 1: Expected Behavior** - Lưu bền vững, chỉ báo thành công khi máy chủ xác nhận (nhóm D)
    - **IMPORTANT**: Chạy lại ĐÚNG test của task 1, không viết test mới.
    - File: sửa `tests/helpers/v4SavePathsFixedGroups.js` (chỉ đổi `D: false` thành `D: true`).
    - Bước làm: đổi cờ; chạy các ca `BC-D` (store, hook, server).
    - Không được: sửa nội dung test khám phá; đổi cờ nhóm khác.
    - Nghiệm thu: **EXPECTED OUTCOME**: mọi ca `BC-D` PASS dạng `it` thường (lỗi đã sửa). Ca nhóm khác vẫn chạy dạng `it.fails` và cả file exit 0.
    - Test: BC-D1..BC-D5.
    - Lệnh verify: `pnpm exec vitest run tests/v4SavePaths.bugCondition.test.js tests/v4SavePaths.bugCondition.hooks.test.jsx --maxWorkers=2 -t "BC-D"`; `pnpm exec vitest run tests/server-v4/v4SavePaths.bugCondition.test.js --environment node --maxWorkers=2 -t "BC-D"`; rồi chạy lại hai lệnh không có `-t`: exit 0.
    - Độ khó: dễ.
    - _Requirements: 2.21, 2.22, 2.23, 2.24, 2.27_

  - [x] 4.11 Xác nhận test giữ nguyên hành vi vẫn PASS (sau nhóm D)
    - **Property 2: Preservation** - Hành vi ngoài điều kiện lỗi giữ nguyên
    - **IMPORTANT**: Chạy lại ĐÚNG test của task 2, không viết test mới, không sửa kỳ vọng.
    - File: không sửa file nào.
    - Bước làm: chạy ba file test của task 2.
    - Nghiệm thu: **EXPECTED OUTCOME**: PASS (không có hồi quy).
    - Lệnh verify: `pnpm exec vitest run tests/v4SavePaths.preservation.test.js tests/v4SavePaths.preservation.hooks.test.jsx --maxWorkers=2`; `pnpm exec vitest run tests/server-v4/v4SavePaths.preservation.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 3.1, 3.8, 3.14, 3.15_

  - [x] 4.12 Script nghiệm thu nhóm D
    - File: tạo `.cutover/accept-save-paths-d.mjs` (dùng `./accept-save-paths-lib.mjs`).
    - Bước làm (mỗi pha một hàm, chọn bằng `--phase`):
      1. `save`: `writeState('d', { adminLayoutBefore: <GET storage ui_layout_config_v1 của admin>, adminHadDoc: <có dòng config_documents 'ui_layout_config_v1:account:admin' không> })`; `ensureTempAccount()`. Admin mở "Nhập liệu tờ khai" → tab "Danh sách" → hộp thoại cấu hình cột; `delayRoute(page, '**/api/v4/ui-preferences/import-columns', 1500)`; bỏ chọn cột "Đại lý" (mã cột lấy từ `IMPORT_COLUMN_IDS`), bấm "Áp dụng"; kiểm `expectNotVisibleWithin(toast "Đã cập nhật cấu hình cột Import Data.", 1000)` rồi toast hiện; phản hồi 200. Kéo tay cầm độ rộng cột MST tới khoảng 160 px; chờ PUT 200. Bấm khôi phục mặc định (toast sau 2xx), rồi ẩn lại "Đại lý".
      2. `verify`: tải lại; cột "Đại lý" không hiện trong bảng; độ rộng cột MST trong khoảng 158–162 px (đọc `getBoundingClientRect().width` của ô tiêu đề); GET storage `ui_layout_config_v1` của admin có `agency` trong `hidden`. Mở phiên tài khoản tạm (context mới): cột "Đại lý" hiện (cấu hình mặc định, tài khoản khác không bị ảnh hưởng).
      3. `failure`: `apiAs(TEMP_USER)` PUT `/api/v4/ui-preferences/import-columns` `{ hidden:['agency'] }` → 403, câu "Chỉ tài khoản admin mới được thay đổi hiển thị của mục này.". Trên giao diện admin: `abortRoute(...)`, đổi một cột, Áp dụng → hộp thoại vẫn mở, hiện "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.", không có toast thành công; `fulfillRoute(..., 500, { ok:false, error:{ code:'internal_error', message:'x' } })` → "Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau."; GET storage cho thấy cấu hình máy chủ không đổi.
      4. `cleanup`: khôi phục cấu hình admin: nếu trước đó không có dòng → `pgQuery("DELETE FROM config_documents WHERE config_key = 'ui_layout_config_v1:account:admin'")`, ngược lại PUT lại `adminLayoutBefore.importData.columns`; xóa dòng `config_documents` của tài khoản tạm; `deleteTempAccount()`.
      5. Mọi pha gọi `finish('d', phase, checks, monitor.snapshot(page))`.
    - Không được: đổi cấu hình cột của tài khoản khác `admin` và tài khoản tạm; in bí mật.
    - Nghiệm thu: `node --check` exit 0; chạy thật ở 4.13.
    - Lệnh verify: `node --check .cutover/accept-save-paths-d.mjs`.
    - Độ khó: trung bình (bộ chọn DOM phải đọc từ giao diện thật; dùng nhãn tiếng Việt và vai trò ARIA).
    - _Requirements: 2.21, 2.22, 2.23, 2.26, 2.27, 2.31_

  - [x] 4.13 Checkpoint nhóm D
    - Ghi chú 2026-11-25 (Devin tiếp quản từ Kiro): CP-10 chạy bằng bản nhẹ `.cutover/accept-save-paths-d-api.mjs` (chỉ gọi API, không mở trình duyệt, không cần Vite) theo yêu cầu của Lan vì Playwright làm máy lag. Bản Playwright `.cutover/accept-save-paths-d.mjs` dừng ở bước tìm tiêu đề cột `MST` (bộ chọn `columnheader` không khớp giao diện thật), chưa sửa. Phần "thông báo chỉ hiện sau 2xx / câu lỗi / giữ bản nháp" do vitest kiểm (`tests/useDataImporterColumnConfig.test.jsx`, `tests/v4SavePaths.bugCondition*.test.js[x]`), chưa kiểm trên trình duyệt thật. Các nhóm sau: viết `.cutover/accept-save-paths-<nhóm>-api.mjs` theo cùng mẫu; chỉ chạy Playwright khi Lan yêu cầu.
    - Chạy CP-1 đến CP-14, tham số:
      - Test client: `tests/importColumnIds.test.js tests/importColumnConfig.test.js tests/useDataImporterColumnConfig.test.jsx tests/dataImporterColumnConfigDialog.test.jsx tests/store.test.js tests/v4SavePathsWriteGuard.test.js tests/declWritePathGuard.test.js tests/v4WriteRequest.test.js tests/v4SavePaths.bugCondition.test.js tests/v4SavePaths.bugCondition.hooks.test.jsx tests/v4SavePaths.preservation.test.js tests/v4SavePaths.preservation.hooks.test.jsx`.
      - Test server: `tests/server-v4/uiPreferencesStore.test.js tests/server-v4/uiPreferencesService.test.js tests/server-v4/uiPreferencesRoutes.test.js tests/server-v4/uiPreferencesNormalization.property.test.js tests/server-v4/sharedSyncRoutes.test.js tests/server-v4/sharedSyncStorageWriteGuard.test.js tests/server-v4/v4SavePaths.bugCondition.test.js tests/server-v4/v4SavePaths.preservation.test.js`.
      - Typecheck: frontend và server. Lint: `pnpm lint`, `pnpm run lint:server-v4`. CP-5: `pnpm test:safe:all`.
      - Migration: không có (`appliedCount: 0`). Script nghiệm thu: `.cutover/accept-save-paths-d.mjs`. Tên nhóm cho file mốc: `d`.
    - Ensure all tests pass, ask the user if questions arise.
    - Độ khó: dễ (chạy lệnh), lâu.
    - _Requirements: 2.21, 2.22, 2.23, 2.24, 2.25, 2.26, 2.27, 2.28, 2.30, 2.31, 3.1, 3.14_

- [x] 5. Nhóm A — Điểm KPI +/- (`cng-g72`, khóa `kpi_adjustments_v1`, migration 013)

  - [x] 5.1 Migration 013: xóa mềm phiếu điểm KPI
    - File: tạo `server-v4/src/migration/files/013_kpi_adjustments_soft_delete.ts`; sửa `server-v4/src/migration/files/index.ts`; sửa `tests/server-v4/migrationFiles.test.ts`.
    - Bước làm:
      1. Viết theo mẫu `012_declaration_events_audit_no_fk.ts`: `export const migration013: MigrationFile = { version: 13, name: 'kpi_adjustments_soft_delete', up: up.trim(), down: down.trim(), checksum: computeChecksum(up.trim()) }`, chú thích đầu file tiếng Anh 3–4 dòng như các migration khác.
      2. `up`, `down` đúng design A.3 (bỏ nhãn `-- up`/`-- down`). `down` cố ý giữ hai cột (chú thích lý do).
      3. `index.ts`: import `migration013` và thêm vào mảng.
      4. `migrationFiles.test.ts`: thêm `'kpi_adjustments_soft_delete'` vào danh sách loại trừ của test "all entity tables have updated_at triggers" (migration chỉ thêm cột, không tạo bảng); thêm test "migration 013 adds soft delete columns": `version === 13`, `up` chứa `ADD COLUMN IF NOT EXISTS deleted_at` và `idx_kpi_adjustments_active_month_status`.
    - Không được: sửa migration 001–012; thêm DDL vào store.
    - Nghiệm thu: test migration PASS; `up` chạy lại nhiều lần không lỗi (mọi câu `IF NOT EXISTS`).
    - Test: như bước 4.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: X.group = ADJUSTMENT, X.op = delete (1.4)_
    - _Expected_Behavior: xóa mềm có người xóa và thời điểm (QĐ-01, KT-02)_
    - _Preservation: 2.30 — dòng cũ `deleted_at = NULL` vẫn hiện_
    - _Requirements: 2.4, 2.30_

  - [x] 5.2 Hàm thuần đổi trạng thái và lịch sử phiếu
    - File: tạo `server-v4/src/modules/kpi-adjustments/kpiAdjustmentStatusChange.ts`; tạo `tests/server-v4/kpiAdjustmentStatusChange.test.js`.
    - Bước làm (design A.1 mục "File mới"):
      1. `createAdjustmentHistoryEntry({ action, actor, detail, changes, now })` → `{ id: 'adj-hist-' + randomUUID(), ts: now, timestamp: now, actor, action, detail, ...(changes ? { changes } : {}) }`.
      2. `buildStatusChangeRecord(current, { status, reason, actor, now })`: bản sao `current`; `approved` → đặt `approvedAt/approvedBy`, xóa `rejectedAt/rejectedBy`; `rejected` → ngược lại; `note` giữ nguyên; thêm mục `createAdjustmentHistoryEntry({ action: 'status.' + status, actor, detail: reason, now })` vào cuối `history`; `version = (current.version ?? 1) + 1`; `updatedAt = now`, `updatedBy = actor`.
      3. `buildDeleteHistoryEntry(actor, now)` → mục `action: 'delete'`.
    - Không được: đọc/ghi store; đổi `note`, `createdBy`.
    - Nghiệm thu: file dưới 140 dòng.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | từ chối `{ note:'Ghi chú gốc', version:2 }`, lý do "Thiếu chứng từ" | `note === 'Ghi chú gốc'`; mục lịch sử cuối `action 'status.rejected'`, `detail 'Thiếu chứng từ'`; `version === 3`; có `rejectedBy`, không có `approvedBy` |
      | duyệt phiếu đã từ chối | có `approvedAt/By`; không còn `rejectedAt/By` |
      | mục lịch sử | có cả `ts` và `timestamp` bằng `now`; `id` bắt đầu `adj-hist-` |
      | `createdBy` | không đổi |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/kpiAdjustmentStatusChange.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: X.op ∈ {approve, reject} (1.5)_
    - _Expected_Behavior: lý do từ chối nằm trong lịch sử, ghi chú gốc giữ (QĐ-04, 2.5)_
    - _Preservation: lịch sử cũ dạng `timestamp` vẫn đọc được_
    - _Requirements: 2.2, 2.5_

  - [x] 5.3 Store PostgreSQL: lưu người tạo/cập nhật, đọc đủ người duyệt, xóa mềm
    - File: sửa `server-v4/src/modules/kpi-adjustments/kpiAdjustmentsStore.ts`; sửa `server-v4/src/modules/kpi-adjustments/postgresKpiAdjustmentsStore.ts`; sửa `tests/server-v4/postgresKpiAdjustmentsStore.test.js`.
    - Bước làm (design A.2):
      1. Interface: thêm `deletedAt?`, `deletedBy?` vào `KpiAdjustmentStoredRecord`; thêm `softDeleteAdjustment(input)` vào `KpiAdjustmentsStore` (chữ ký design A.2).
      2. `toUpsertParams`: tham số 21 (`params[20]`) = `record.createdBy ?? null`, tham số 23 (`params[22]`) = `record.updatedBy ?? null`. Câu upsert: `created_by_account_id = COALESCE(kpi_adjustments.created_by_account_id, EXCLUDED.created_by_account_id)`; điều kiện cuối `WHERE kpi_adjustments.version = $29 - 1 AND kpi_adjustments.deleted_at IS NULL` (đọc lại số tham số version thật trong file; giữ cơ chế 0 dòng → lỗi `version_conflict` đang có).
      3. `READ_ADJUSTMENT_BY_ID_SQL`: thêm bốn alias `created_by`, `updated_by`, `approved_by`, `rejected_by` (`COALESCE(<cột>_account_id,'')`) và `AND deleted_at IS NULL`; `normalizeCanonicalAdjustment` đọc `createdBy`, `updatedBy`, `approvedBy`, `rejectedBy` từ alias (sửa lỗi đọc `row.approved_by` khi câu chọn `approved_by_account_id`).
      4. `softDeleteAdjustment`: trong `withPgTransaction` chạy đúng câu `UPDATE ... RETURNING id, version` ở design A.2 với `[$1 id, $2 deletedAt, $3 actor, $4 JSON.stringify([historyEntry]), $5 expectedVersion]`; 0 dòng → ném lỗi `version_conflict` cùng loại lỗi mà `updateAdjustment` đang ném; trả `{ id, deletedAt, deletedBy: actor, version }`.
    - Không được: đổi tên cột; xóa dòng thật; thêm DDL; sửa SQLite/noop ở sub-task này.
    - Nghiệm thu: test cũ của file PASS (sửa kỳ vọng chuỗi SQL có chủ đích, ghi chú `// đổi có chủ đích: v4-save-paths 5.3`).
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | `createAdjustment({ ..., createdBy:'nv.lan', updatedBy:'nv.lan' })` | `params[20] === 'nv.lan'`, `params[22] === 'nv.lan'` |
      | câu upsert | chứa `COALESCE(kpi_adjustments.created_by_account_id` và `deleted_at IS NULL` |
      | `readAdjustmentById` với dòng `{ created_by:'nv.lan', approved_by:'tp.minh', ... }` | `createdBy === 'nv.lan'`, `approvedBy === 'tp.minh'` |
      | `softDeleteAdjustment` thành công (pool có `connect`) | thứ tự `BEGIN`, `UPDATE kpi_adjustments SET deleted_at`, `COMMIT` |
      | `softDeleteAdjustment`, `UPDATE` trả 0 dòng | ném `version_conflict`; có `ROLLBACK` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresKpiAdjustmentsStore.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình (câu SQL dài, đếm đúng vị trí tham số).
    - _Bug_Condition: X.group = ADJUSTMENT (1.6)_
    - _Expected_Behavior: người tạo được lưu và không bị ghi đè; xóa mềm trong giao dịch (2.4, 2.6, 2.29)_
    - _Preservation: 3.6, 3.7 — các cột điểm và trạng thái không đổi_
    - _Requirements: 2.4, 2.6, 2.29_

  - [x] 5.4 Store SQLite và noop: xóa trả 501
    - File: sửa `server-v4/src/modules/kpi-adjustments/sqliteKpiAdjustmentsStore.ts`; sửa `server-v4/src/modules/kpi-adjustments/noopKpiAdjustmentsStore.ts`; tạo `tests/server-v4/sqliteKpiAdjustmentsSoftDelete.test.js`.
    - Bước làm:
      1. SQLite: `softDeleteAdjustment` ném `KpiAdjustmentsHttpError(501, 'persistence_unsupported', 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ xóa điểm KPI bổ sung.')` (lớp lỗi đang dùng trong module; đọc file để lấy đúng tên và đường import).
      2. noop: thêm `softDeleteAdjustment` ném lỗi giống các hàm khác của file.
    - Không được: đổi hành vi tạo/sửa của SQLite.
    - Nghiệm thu: typecheck sau này không báo thiếu thành viên interface.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | SQLite `softDeleteAdjustment(...)` | ném `status 501`, `code 'persistence_unsupported'`, câu trên |
      | noop `softDeleteAdjustment(...)` | ném lỗi như các hàm noop khác |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/sqliteKpiAdjustmentsSoftDelete.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: X.runtime = V4_SQLITE, X.op = delete_
    - _Expected_Behavior: không báo thành công giả (2.25, KT-11, Property 9)_
    - _Preservation: 3.15_
    - _Requirements: 2.25, 3.15_

  - [x] 5.5 Bộ đọc phiếu KPI: thêm người tạo, phiên bản, lọc phiếu đã xóa
    - File: sửa `server-v4/src/modules/kpi-adjustments/postgresAdjustmentAsyncReader.ts`; sửa `tests/server-v4/postgresAdjustmentAsyncReader.test.js`.
    - Bước làm (design A.2 mục "Bộ đọc"):
      1. `READ_CANONICAL_ADJUSTMENTS_SQL`: thêm alias `created_by`, `updated_by`, `approved_by`, `rejected_by`, `COALESCE(version,1) AS version`; `WHERE deleted_at IS NULL` trước `ORDER BY`.
      2. `buildCanonicalAdjustment`: thêm `createdBy`, `updatedBy`, `approvedBy`, `rejectedBy`, `version`; giữ mọi trường cũ.
      3. Nhánh `catch`: `console.error('[kpi-adjustments] read failed', error.message)`.
    - Không được: bỏ hoặc đổi trường cũ (3.1).
    - Nghiệm thu: test cũ PASS; `tests/server-v4/v4SavePaths.preservation.test.js` (PR-S3) PASS không sửa.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | câu SQL | chứa `deleted_at IS NULL` và `AS created_by` |
      | dòng có `created_by:'nv.lan'`, `version:3` | phần tử có `createdBy:'nv.lan'`, `version:3` |
      | pool ném lỗi | trả theo nhánh dự phòng như cũ và `console.error` được gọi |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresAdjustmentAsyncReader.test.js tests/server-v4/v4SavePaths.preservation.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: đọc lại phiếu sau khi lưu (1.6)_
    - _Expected_Behavior: GET có `createdBy`, `version`; phiếu đã xóa không hiện và không vào báo cáo (2.4, 2.6, 2.28)_
    - _Preservation: 3.1, 3.7; Property 7_
    - _Requirements: 2.4, 2.6, 2.28, 3.1, 3.7_

  - [x] 5.6 Service: `expectedVersion`, đổi trạng thái riêng, xóa mềm, chặn tự duyệt
    - File: sửa `server-v4/src/modules/kpi-adjustments/kpiAdjustmentsService.ts`; tạo `tests/server-v4/kpiAdjustmentsService.test.js`.
    - Bước làm (design A.1 mục "Quy tắc service", 5 điểm):
      1. `updateAdjustment`: `payload.expectedVersion` có và khác `current.version` → 409 `version_conflict` (câu có sẵn). Chặn tự duyệt chỉ khi trạng thái ĐỔI sang `approved`/`rejected`; so người bằng `toUsernameKey`. Lý do từ chối không lấy từ `note` ở đường PATCH.
      2. `changeStatus(actor, id, { status, reason, expectedVersion })` (mới): `requireApprover`; đọc `current` (không có → 404 `not_found`); version lệch → 409; `toUsernameKey(current.createdBy) === toUsernameKey(actor.username)` → 403 `self_approval_forbidden` "Bạn không thể tự duyệt điểm KPI do mình tạo."; trạng thái không đổi → trả `current`, không ghi; ngược lại `buildStatusChangeRecord` rồi `store.updateAdjustment`.
      3. `deleteAdjustment(actor, id, { expectedVersion })` (mới): đọc `current` (404 nếu không có); quyền QĐ-02: có `adjustApprove` → được; không thì cần `adjustSubmit` và `toUsernameKey(current.createdBy) === toUsernameKey(actor.username)` và `current.status === 'pending'`, sai → 403 `delete_forbidden` "Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt."; version lệch → 409; gọi `store.softDeleteAdjustment({ id, actor: actor.username, deletedAt: now, expectedVersion: current.version, historyEntry: buildDeleteHistoryEntry(actor.username, now) })`.
      4. Mọi mục lịch sử mới dựng bằng `createAdjustmentHistoryEntry`.
      5. `buildStoredRecord`: `createdBy: current?.createdBy ?? actor.username`, `updatedBy: actor.username`.
    - Không được: đổi luật duyệt tự động (3.5), công thức điểm và giới hạn (3.6); thêm quyền mới.
    - Nghiệm thu: service tăng không quá 120 dòng; logic thuần nằm ở `kpiAdjustmentStatusChange.ts`.
    - Test (store giả trong bộ nhớ):

      | Ca | Kỳ vọng |
      |---|---|
      | `changeStatus` bởi người tạo | 403 `self_approval_forbidden` |
      | `changeStatus` bởi `tp.minh`, phiếu của `nv.lan`, từ chối "Thiếu chứng từ" | `status:'rejected'`, `note` giữ, lịch sử có lý do, `version + 1` |
      | `changeStatus` cùng trạng thái | không gọi `store.updateAdjustment` |
      | `changeStatus` `expectedVersion` cũ | 409 |
      | `changeStatus` bởi staff không có `adjustApprove` | 403 "Bạn không có quyền duyệt điểm KPI bổ sung." |
      | `deleteAdjustment` người tạo, `pending` | gọi `softDeleteAdjustment` |
      | `deleteAdjustment` người tạo, `approved` | 403 `delete_forbidden` |
      | `deleteAdjustment` staff, phiếu người khác | 403 `delete_forbidden` |
      | `deleteAdjustment` người có `adjustApprove`, phiếu đã duyệt của người khác | được |
      | `updateAdjustment` người duyệt sửa phiếu đã duyệt của chính mình, trạng thái không đổi | không bị chặn |
      | `createAdjustment` | bản ghi lưu có `createdBy = actor.username` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/kpiAdjustmentsService.test.js tests/server-v4/kpiAdjustmentStatusChange.test.js tests/server-v4/v4SavePaths.preservation.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình–khó (nhiều luật quyền).
    - _Bug_Condition: X.op ∈ {edit, approve, reject, delete} (1.2, 1.4, 1.5, 1.6)_
    - _Expected_Behavior: 2.2, 2.4, 2.5, 2.6; máy chủ tự kiểm quyền (Property 8)_
    - _Preservation: 3.5, 3.6_
    - _Requirements: 2.2, 2.4, 2.5, 2.6, 2.31, 3.5, 3.6_

  - [x] 5.7 Controller, route và catalog: `POST /:id/status`, `DELETE /:id`
    - File: sửa `server-v4/src/modules/kpi-adjustments/KpiAdjustmentsController.ts`; sửa `server-v4/src/modules/kpi-adjustments/kpiAdjustmentsRoutes.ts`; sửa `server-v4/src/modules/kpi-adjustments/kpi-adjustments.module.ts`; sửa `tests/server-v4/postgresKpiAdjustmentsRoute.test.js`.
    - Bước làm:
      1. Controller: thêm `expectedVersion` vào schema PATCH; thêm `adjustmentStatusBodySchema`, `adjustmentDeleteQuerySchema` đúng design A.1; hàm `changeStatus(req,res)` → 200 `{ ok:true, data: <bản ghi> }`; `deleteAdjustment(req,res)` → 200 `{ ok:true, data:{ deleted:true, id, deletedAt, deletedBy } }`. Lỗi zod → 400 `invalid_request` với `firstZodIssueMessage(error, 'Dữ liệu điểm KPI bổ sung không hợp lệ.')`. Bản ghi trả về có `createdBy`, `updatedBy`, `version`; mỗi mục `history` có `ts` (nếu thiếu thì lấy `timestamp`).
      2. Routes: `router.post('/:adjustmentId/status', ...)`, `router.delete('/:adjustmentId', ...)`. Kiểm route `PUT /settings` không bị `/:adjustmentId` chặn (thứ tự khai báo).
      3. Module: thêm hai route vào `routeGroups`.
    - Không được: đổi hợp đồng route có sẵn (chỉ thêm trường).
    - Nghiệm thu: `tests/server-v4/appShell.test.js`, `tests/server-v4/v4RolloutStatus.test.js` PASS (số route tự tính).
    - Test (thêm vào `postgresKpiAdjustmentsRoute.test.js`):

      | Ca | Kỳ vọng |
      |---|---|
      | `POST /:id/status` không đăng nhập | 401 |
      | staff từ chối | 403 |
      | lead từ chối phiếu của staff, `reason:'Thiếu chứng từ'` | 200, `note` giữ, lịch sử có lý do |
      | lead duyệt phiếu do chính lead tạo | 403 "Bạn không thể tự duyệt điểm KPI do mình tạo." |
      | `DELETE /:id?expectedVersion=1`: người tạo + chờ duyệt | 200 |
      | `DELETE`: người tạo + đã duyệt | 403 |
      | `DELETE`: người duyệt | 200 |
      | `PATCH` với `expectedVersion` cũ | 409 |
      | `status:'xyz'` | 400 "Trạng thái điểm KPI bổ sung không hợp lệ." |
      | persistence giả dạng SQLite: `DELETE` | 501 `persistence_unsupported` |
      | `PUT /settings` | như cũ (3.4) |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresKpiAdjustmentsRoute.test.js tests/server-v4/appShell.test.js tests/server-v4/v4RolloutStatus.test.js tests/server-v4/moduleCatalog.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.group = ADJUSTMENT_
    - _Expected_Behavior: endpoint riêng cho duyệt/từ chối (KT-01), xóa mềm (KT-02), 403/409/501 tiếng Việt (2.26, 2.31)_
    - _Preservation: 3.4 cài đặt; hợp đồng POST/PATCH cũ_
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.25, 2.26, 2.31, 3.4_

  - [x] 5.8 Property test vòng đời phiếu KPI và quyền máy chủ
    - **Property 8: Bug Condition** - Máy chủ tự kiểm quyền; vòng đời phiếu giữ đúng luật
    - File: tạo `tests/server-v4/kpiAdjustmentsLifecycle.property.test.js`.
    - Bước làm:
      1. Store giả trong bộ nhớ cài `KpiAdjustmentsStore` với cùng luật như store Postgres: `updateAdjustment` từ chối khi `version` lệch hoặc phiếu đã xóa; `softDeleteAdjustment` đặt `deletedAt`; `readAdjustmentById` bỏ phiếu đã xóa.
      2. Bộ sinh: 3 tài khoản (`staff` chỉ `adjustSubmit`; `lead` có `adjustApprove`; `admin`), chuỗi 1–20 thao tác ngẫu nhiên `create | update | changeStatus(approved|rejected, reason chuỗi bất kỳ) | delete`, người gửi ngẫu nhiên, `expectedVersion` đúng hoặc lệch.
      3. Bất biến sau mỗi bước: danh sách đọc không có phiếu đã xóa; `version` mỗi lần ghi thành công tăng đúng 1; `note` không đổi khi đổi trạng thái; `createdBy` không bao giờ đổi; người tạo đổi trạng thái phiếu của mình luôn 403; staff xóa phiếu không phải của mình hoặc không còn `pending` luôn 403; lỗi không làm đổi store.
      4. `numRuns: 100`.
    - Không được: gọi DB thật.
    - Nghiệm thu: PASS; khi fail in seed và chuỗi thao tác rút gọn.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/kpiAdjustmentsLifecycle.property.test.js --environment node --maxWorkers=2`.
    - Độ khó: khó.
    - _Requirements: 2.2, 2.4, 2.5, 2.6, 2.29, 2.31_

  - [x] 5.9 Client: API gọi `/api/v4/kpi-adjustments`
    - File: tạo `src/lib/kpiAdjustments/adjustmentsApi.js`; tạo `tests/kpiAdjustmentsApi.test.js`.
    - Bước làm: `export function createKpiAdjustmentsApi({ request = requestV4Json } = {})` → `create(payload)`, `update(id, payload)`, `changeStatus(id, { status, reason, expectedVersion })`, `remove(id, { expectedVersion })` đúng method/URL ở design A.4; mã phiếu qua `encodeURIComponent`; `remove` thêm `?expectedVersion=<n>` khi có.
    - Không được: ghi cache; bắt lỗi (để `V4WriteError` đi lên).
    - Nghiệm thu: file dưới 70 dòng.
    - Test (`request` giả):

      | Gọi | `request` nhận |
      |---|---|
      | `create({ a:1 })` | `('POST', '/api/v4/kpi-adjustments', { a:1 })` |
      | `update('a b', { x:1 })` | `('PATCH', '/api/v4/kpi-adjustments/a%20b', { x:1 })` |
      | `changeStatus('id1', { status:'rejected', reason:'r', expectedVersion:2 })` | `('POST', '/api/v4/kpi-adjustments/id1/status', { status:'rejected', reason:'r', expectedVersion:2 })` |
      | `remove('id1', { expectedVersion:3 })` | `('DELETE', '/api/v4/kpi-adjustments/id1?expectedVersion=3', undefined)` |
    - Lệnh verify: `pnpm exec vitest run tests/kpiAdjustmentsApi.test.js --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.1, 2.2, 2.4_

  - [x] 5.10 Client: giữ `version` khi chuẩn hóa phiếu, đọc `ts` từ `timestamp`, bỏ ghi dự phòng cài đặt
    - File: sửa `src/lib/kpiAdjustments/entries.js`; sửa `src/lib/kpiAdjustments/settings.js`; sửa `tests/kpiAdjustments.entries.test.js`; sửa `tests/kpiAdjustments.settings.test.js`.
    - Bước làm:
      1. `normalizeAdjustmentInput`: giữ `version`, `updatedAt`, `updatedBy`, `createdBy` từ `input` hoặc `current` vào `payload` (design A.4).
      2. `normalizeAdjustmentHistoryEntry`: `ts` = `entry.ts ?? entry.timestamp` (chỉ dùng "bây giờ" khi cả hai thiếu).
      3. `settings.js`: bỏ nhánh `setItem(KPI_ADJUSTMENT_SETTINGS_KEY, …)` khi thiếu `saveSettingsRemote` (khoảng dòng 143–147), thay bằng `throw new Error('saveSettingsRemote chưa được cấu hình.')`.
    - Không được: đổi công thức điểm (3.6); đổi đường `PUT /api/v4/kpi-adjustments/settings` (3.4).
    - Nghiệm thu: test PR-A1, PR-A3 vẫn PASS.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | `normalizeAdjustmentInput({ ..., version:3, updatedBy:'x' })` | `payload.version === 3`, `payload.updatedBy === 'x'` |
      | mục lịch sử chỉ có `timestamp:'2026-11-24T02:00:00.000Z'` | `ts === '2026-11-24T02:00:00.000Z'` |
      | lưu cài đặt khi không có `saveSettingsRemote` | ném "saveSettingsRemote chưa được cấu hình."; `setItem` không được gọi |
    - Lệnh verify: `pnpm exec vitest run tests/kpiAdjustments.entries.test.js tests/kpiAdjustments.settings.test.js tests/kpiAdjustmentSettingsApi.test.js tests/v4SavePaths.preservation.test.js --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: sửa phiếu cần `expectedVersion` (KT-04)_
    - _Expected_Behavior: client gửi được `expectedVersion`; lịch sử cũ hiện đúng thời điểm (2.5, 2.26)_
    - _Preservation: 3.4, 3.6_
    - _Requirements: 2.5, 2.26, 3.4, 3.6_

  - [x] 5.11 Client store phiếu KPI gọi API, cache chỉ đổi sau xác nhận
    - File: sửa `src/lib/kpiAdjustments/createStore.js`; sửa `src/lib/storeRuntime.js`; sửa `tests/kpiAdjustmentsStore.test.js`; sửa `tests/automation.flows.test.js`.
    - Bước làm (design A.4):
      1. Kiểm kê nơi gọi `createKpiAdjustmentStore`, `saveKpiAdjustment`, `updateKpiAdjustmentStatus`, `removeKpiAdjustment` (đã biết: `storeRuntime.js:1493`, hook form, `KPIAdjustments.tsx`, 4 file test ở design §"Nơi gọi bị ảnh hưởng").
      2. Tham số: bỏ `setItem`; thêm `adjustmentsApi`; `updateCachedItem` bắt buộc. Thiếu `adjustmentsApi` → hàm ghi ném `Error('adjustmentsApi chưa được cấu hình.')`.
      3. Xóa `persistAdjustments`; thêm `replaceInCache(record)` và `removeFromCache(id)` (đọc `getItem(KPI_ADJUSTMENTS_KEY)`, thay/chèn đầu theo `id`, `updateCachedItem`).
      4. `saveKpiAdjustment`: giữ kiểm quyền và `normalizeAdjustmentInput` (3.8); gửi đúng các trường nghiệp vụ liệt kê ở design A.4 (`totalPoints` chỉ khi `permissions.adjustOverridePoints`); có `current` → `update(id, { ...fields, status, expectedVersion: current.version })`, không có → `create(fields)` (không gửi `status`); bỏ duyệt tự động và dựng lịch sử phía client; thành công → `replaceInCache(record)`, `pushAuditLog` (sau API), trả `record`.
      5. `updateKpiAdjustmentStatus(id, status, { note, permissions, actor })`: giữ kiểm `adjustApprove` và trạng thái hợp lệ; `changeStatus(id, { status, reason: note ?? '', expectedVersion: current.version })`; thành công → `replaceInCache`.
      6. `removeKpiAdjustment(id, { permissions, actor })`: kiểm sơ bộ bằng `canDeleteAdjustment` (`src/components/kpi-adjustments/model/adjustmentPermissions.js`, task 5.12); `remove(id, { expectedVersion: current.version })`; thành công → `removeFromCache(id)`, trả `true`.
      7. `storeRuntime.js`: khối `createKpiAdjustmentStore({...})` bỏ `setItem`, thêm `updateCachedItem`, `adjustmentsApi: createKpiAdjustmentsApi()` (design A.4). Không tăng dòng ròng.
      8. `tests/automation.flows.test.js`: chỉ sửa các ca gọi ba hàm trên (giả `fetch`/API thay cho `setItem`); ca khác không đụng.
    - Không được: gọi `setItem(KPI_ADJUSTMENTS_KEY, …)`; ghi cache trước khi API trả 2xx; đổi tên export.
    - Nghiệm thu: grep `setItem(KPI_ADJUSTMENTS_KEY` trong `src/` không còn; `storeRuntime.js` không dài thêm.
    - Test (`tests/kpiAdjustmentsStore.test.js`, `adjustmentsApi` giả):

      | Ca | Kỳ vọng |
      |---|---|
      | tạo, API trả bản ghi có `createdBy:'srv.creator'` | cache có bản ghi máy chủ; trả bản ghi đó |
      | tạo, API ném `V4WriteError(403, ...)` | ném lại; cache không đổi; `pushAuditLog` không được gọi |
      | sửa phiếu `version:2` | `update` nhận `expectedVersion:2` |
      | staff không có `adjustOverridePoints` gửi `totalPoints` | không có `totalPoints` trong payload |
      | từ chối với `note:'Thiếu chứng từ'` | `changeStatus` nhận `reason:'Thiếu chứng từ'` |
      | xóa thành công | phiếu ra khỏi cache |
      | xóa, API lỗi | phiếu còn |
      | thiếu `adjustmentsApi` | ném "adjustmentsApi chưa được cấu hình." |
    - Lệnh verify: `pnpm exec vitest run tests/kpiAdjustmentsStore.test.js tests/automation.flows.test.js tests/kpiAdjustments.settings.test.js tests/store.test.js tests/v4SavePaths.preservation.test.js --maxWorkers=2`.
    - Độ khó: trung bình–khó.
    - _Bug_Condition: X.group = ADJUSTMENT, X.op ∈ {create, edit, approve, reject, delete} (1.1–1.4, 1.24)_
    - _Expected_Behavior: gửi API, cache = dữ liệu máy chủ sau 2xx, lỗi giữ cache (2.1–2.4, 2.24, 2.27)_
    - _Preservation: 3.5 (máy chủ tự duyệt), 3.6, 3.7, 3.8_
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.24, 2.27, 3.5, 3.6, 3.7, 3.8_

  - [x] 5.12 Hàm quyền phía giao diện cho phiếu KPI
    - File: tạo `src/components/kpi-adjustments/model/adjustmentPermissions.js`; tạo `tests/adjustmentPermissions.test.js`.
    - Bước làm: `isOwnAdjustment(item, username)` (so `createdBy` và `username` sau `trim().toLowerCase()`, rỗng → `false`); `canDecideAdjustment(item, { username, permissions })` = `permissions.adjustApprove === true && !isOwnAdjustment(item, username)`; `canDeleteAdjustment(item, { username, permissions })` = `permissions.adjustApprove === true || (permissions.adjustSubmit === true && isOwnAdjustment(item, username) && item.status === 'pending')`.
    - Không được: import store.
    - Nghiệm thu: file dưới 40 dòng.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | `createdBy:'NV.Lan'`, `username:'nv.lan'` | `isOwn === true` |
      | `createdBy:''` | `isOwn === false` |
      | người duyệt, phiếu của mình | `canDecide === false` |
      | người duyệt, phiếu người khác | `canDecide === true` |
      | staff, phiếu của mình `pending` / `approved` | `canDelete` `true` / `false` |
      | staff, phiếu người khác | `false` |
      | người duyệt, mọi phiếu | `canDelete === true` |
    - Lệnh verify: `pnpm exec vitest run tests/adjustmentPermissions.test.js --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.2, 2.4_

  - [x] 5.13 Hook biểu mẫu phiếu: chờ lưu, giữ biểu mẫu khi lỗi
    - File: sửa `src/components/kpi-adjustments/hooks/useKpiAdjustmentForm.js`; sửa `tests/kpiAdjustments.hooks.test.jsx`.
    - Bước làm: `handleSubmit` thành `async`; khoảng dòng 293–301: `await saveKpiAdjustment(...)`; thành công → `setAdjustments(getKpiAdjustments())`, `resetForm()`; lỗi → `setFormError(err?.message || 'Không thể lưu điểm KPI bổ sung.')`, không reset. Thêm state `formSaving` (đặt `true` trước `await`, `false` trong `finally`; đang `true` thì `handleSubmit` bỏ qua) và trả `formSaving` từ hook. Không sửa component biểu mẫu ở sub-task này: chống gửi trùng nằm trong hook.
    - Không được: đổi các câu chặn trước khi gửi (3.8); đổi luồng lưu cài đặt.
    - Nghiệm thu: không còn lời gọi `saveKpiAdjustment` không `await` trong file.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | save resolve | `resetForm` chạy, danh sách cập nhật sau khi promise xong |
      | save reject "Bạn không có quyền thao tác điểm KPI bổ sung." | `formError` = câu đó; `form.staffName` giữ |
      | gửi 2 lần khi lần 1 chưa xong | save gọi 1 lần |
      | thiếu tên nhân viên | câu chặn cũ, save không được gọi |
    - Lệnh verify: `pnpm exec vitest run tests/kpiAdjustments.hooks.test.jsx tests/useKpiAdjustmentFormWorkspace.test.jsx tests/kpiAdjustmentFormPanel.test.jsx tests/v4SavePaths.preservation.hooks.test.jsx --maxWorkers=2`.
    - Độ khó: dễ–trung bình.
    - _Bug_Condition: X.op ∈ {create, edit} (1.1)_
    - _Expected_Behavior: chờ xác nhận rồi mới xóa biểu mẫu (2.1, 2.24)_
    - _Preservation: 3.8_
    - _Requirements: 2.1, 2.24, 2.26, 3.8_

  - [x] 5.14 Hook duyệt/từ chối/xóa (đơn lẻ và hàng loạt), rút gọn `KPIAdjustments.tsx`
    - File: tạo `src/components/kpi-adjustments/hooks/useKpiAdjustmentStatusActions.js`; sửa `src/components/KPIAdjustments.tsx`; tạo `tests/kpiAdjustmentStatusActions.test.jsx`; sửa `tests/kpiAdjustments.test.jsx`.
    - Bước làm (design A.5):
      1. Chuyển `handleDelete`, `handleStatusChange`, `handleBulkStatusChange` (khoảng dòng 451–540) sang hook mới; `KPIAdjustments.tsx` gọi hook và truyền kết quả như cũ; truyền thêm `currentUsername` (tên đăng nhập hiện tại) xuống `KpiAdjustmentListPanel`.
      2. Đơn lẻ: `await updateKpiAdjustmentStatus` / `await removeKpiAdjustment`; thành công → `setAdjustments(getKpiAdjustments())`; lỗi → `alert(error.message)`. Hộp thoại chi tiết (`handleDetailConfirm`) chỉ đóng khi thành công.
      3. Hàng loạt: bỏ qua phiếu của chính mình (`isOwnAdjustment`) với lý do "Bạn không thể tự duyệt điểm KPI do mình tạo."; gửi TUẦN TỰ từng phiếu; thu `ok`/`failed`; xong → `setAdjustments(getKpiAdjustments())`, `toggleSelection(id, false)` cho phiếu thành công, phiếu lỗi vẫn chọn; báo `Đã duyệt X/Y phiếu.` (hoặc `Đã từ chối X/Y phiếu.`), có lỗi thì thêm mỗi dòng `• <nhân viên> – <tháng>: <lý do>`.
    - Không được: đổi giao diện danh sách ở sub-task này (5.15 làm); để `KPIAdjustments.tsx` dài thêm.
    - Nghiệm thu: `(Get-Content src/components/KPIAdjustments.tsx).Count` < 800.
    - Test (`tests/kpiAdjustmentStatusActions.test.jsx`):

      | Ca | Kỳ vọng |
      |---|---|
      | duyệt hàng loạt 2 phiếu, 1 do chính mình tạo | 1 lời gọi API; thông báo "Đã duyệt 1/2 phiếu." + dòng lý do tự duyệt; phiếu của mình vẫn chọn |
      | từ chối hàng loạt 3 phiếu, phiếu 2 lỗi 409 | 3 lời gọi tuần tự (lời gọi sau bắt đầu khi lời gọi trước xong); "Đã từ chối 2/3 phiếu." + dòng lỗi; phiếu 2 vẫn chọn |
      | duyệt đơn lẻ lỗi | `alert` câu lỗi; danh sách không đổi |
      | xóa thành công | phiếu biến mất sau khi promise xong |
      | hộp thoại chi tiết, lỗi | hộp thoại không đóng |
    - Lệnh verify: `pnpm exec vitest run tests/kpiAdjustmentStatusActions.test.jsx tests/kpiAdjustments.test.jsx tests/kpiAdjustmentDialogs.test.jsx tests/useKpiAdjustmentSelection.test.jsx --maxWorkers=2`.
    - Độ khó: trung bình–khó (file component lớn).
    - _Bug_Condition: X.op ∈ {approve, reject, bulkApprove, bulkReject, delete} (1.2, 1.3, 1.4)_
    - _Expected_Behavior: 2.2, 2.3, 2.4_
    - _Preservation: 3.8 (bấm Hủy ở hộp xác nhận không gửi)_
    - _Requirements: 2.2, 2.3, 2.4, 2.26, 3.8_

  - [x] 5.15 Danh sách phiếu: hiện nút theo quyền mới
    - File: sửa `src/components/kpi-adjustments/panels/KpiAdjustmentListPanel.jsx`; sửa `tests/kpiAdjustmentListPanel.test.jsx`.
    - Bước làm: nhận prop `currentUsername`; nút Duyệt/Từ chối hiện khi `canDecideAdjustment`; phiếu của chính mình: nút bị khóa (`disabled`) với `title="Bạn không thể tự duyệt điểm KPI do mình tạo."`; nút Xóa hiện khi `canDeleteAdjustment`.
    - Không được: đổi bố cục, màu; dùng emoji.
    - Nghiệm thu: test cũ PASS (thêm `currentUsername` vào props của test khi cần).
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | người duyệt xem phiếu của người khác | có nút Duyệt, Từ chối bật |
      | người duyệt xem phiếu của mình | nút khóa, có `title` đúng câu |
      | staff xem phiếu của mình `pending` | có nút Xóa |
      | staff xem phiếu của mình `approved` | không có nút Xóa |
    - Lệnh verify: `pnpm exec vitest run tests/kpiAdjustmentListPanel.test.jsx --maxWorkers=2` (không chạy `tests/kpiAdjustments.test.jsx` ở đây vì 5.14 sửa file đó cùng sóng; checkpoint 5.20 chạy).
    - Độ khó: dễ.
    - _Bug_Condition: QĐ-02, QĐ-03 chưa thể hiện ở giao diện_
    - _Expected_Behavior: nút khớp luật máy chủ (2.2, 2.4)_
    - _Preservation: 3.8_
    - _Requirements: 2.2, 2.4, 3.8_

  - [x] 5.16 Test chặn: thêm khóa `kpi_adjustments_v1`
    - File: sửa `tests/v4SavePathsWriteGuard.test.js`; sửa `tests/server-v4/sharedSyncStorageWriteGuard.test.js`.
    - Bước làm: thêm `'kpi_adjustments_v1'` vào `GUARDED_KEYS`, `'KPI_ADJUSTMENTS_KEY'` vào `GUARDED_IDENTIFIERS`, `'createKpiAdjustmentStore'` vào `WIRED_BLOCKS`; thêm `'kpi_adjustments_v1'` vào `it.each` của test máy chủ.
    - Không được: sửa `src/`, `server-v4/`.
    - Nghiệm thu: PASS, không có vị trí bị bắt.
    - Lệnh verify: `pnpm exec vitest run tests/v4SavePathsWriteGuard.test.js --maxWorkers=2`; `pnpm exec vitest run tests/server-v4/sharedSyncStorageWriteGuard.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.27_

  - [x] 5.17 Xác nhận test khám phá nhóm A đã PASS
    - **Property 1: Expected Behavior** - Lưu bền vững, chỉ báo thành công khi máy chủ xác nhận (nhóm A)
    - **IMPORTANT**: Chạy lại ĐÚNG test của task 1, không viết test mới.
    - File: sửa `tests/helpers/v4SavePathsFixedGroups.js` (chỉ đổi `A: false` thành `A: true`).
    - Bước làm: đổi cờ; chạy các ca `BC-A`.
    - Nghiệm thu: **EXPECTED OUTCOME**: mọi ca `BC-A` PASS; cả ba file exit 0.
    - Lệnh verify: `pnpm exec vitest run tests/v4SavePaths.bugCondition.test.js tests/v4SavePaths.bugCondition.hooks.test.jsx --maxWorkers=2 -t "BC-A"`; `pnpm exec vitest run tests/server-v4/v4SavePaths.bugCondition.test.js --environment node --maxWorkers=2 -t "BC-A"`; rồi chạy lại không có `-t`.
    - Độ khó: dễ.
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.6, 2.24, 2.27_

  - [x] 5.18 Xác nhận test giữ nguyên hành vi vẫn PASS (sau nhóm A)
    - **Property 2: Preservation** - Hành vi ngoài điều kiện lỗi giữ nguyên
    - **IMPORTANT**: Chạy lại ĐÚNG test của task 2, không viết test mới, không sửa kỳ vọng.
    - File: không sửa file nào.
    - Nghiệm thu: **EXPECTED OUTCOME**: PASS.
    - Lệnh verify: như 4.11.
    - Độ khó: dễ.
    - _Requirements: 3.4, 3.5, 3.6, 3.7, 3.8_

  - [x] 5.19 Script nghiệm thu nhóm A
    - File: tạo `.cutover/accept-save-paths-a.mjs`.
    - Bước làm:
      1. `save`: `ensureTempAccount('staff')`; ghi `runStartedAt`. Phiên tài khoản tạm trên trang "Điểm KPI +/-": tạo phiếu #1 ghi chú `ACCEPT-SAVE-PATHS 1` (tháng 2026-11, nhân viên có trong Tổ đội), `delayRoute('**/api/v4/kpi-adjustments', 1500)` → biểu mẫu chưa xóa và phiếu chưa hiện trong 1000 ms đầu, sau 201 phiếu hiện; tạo #2 (`ACCEPT-SAVE-PATHS 2`) và #4 (`ACCEPT-SAVE-PATHS 4`). Phiên admin: tạo #3 (`ACCEPT-SAVE-PATHS 3`); từ chối #1 với lý do "Thiếu chứng từ ACCEPT"; chọn #2 và #3, duyệt hàng loạt → thông báo "Đã duyệt 1/2 phiếu." kèm dòng lý do tự duyệt. Phiên tài khoản tạm: xóa #4 (phiếu của mình, chờ duyệt) → 200. Ghi mã 4 phiếu vào state.
      2. `verify`: tải lại; GET storage `kpi_adjustments_v1`: #1 `status:'rejected'`, `note` = `ACCEPT-SAVE-PATHS 1`, lịch sử có mục `status.rejected` với lý do; #2 `approved`, `createdBy:'accept-sp-staff'`; #3 `pending`, `createdBy:'admin'`; #4 không có. Trên giao diện: #4 không hiện; lịch sử #1 hiện lý do. Báo cáo KPI tháng 2026-11 (gọi API mà trang Báo cáo đang gọi, xem tab Network khi viết script): tổng điểm bổ sung của nhân viên thử tăng đúng bằng điểm #2 so với số ghi ở `save`; nếu báo cáo đọc bản tổng hợp cũ → ghi `check.ok=false` với chi tiết "projection" và báo (design: mở bead làm mới projection).
      3. `failure`: tài khoản tạm `POST /:id/status` cho #3 → 403 "Bạn không có quyền duyệt điểm KPI bổ sung."; tài khoản tạm `DELETE` #2 → 403 "Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt."; admin `POST /:#3/status` → 403 "Bạn không thể tự duyệt điểm KPI do mình tạo."; admin `PATCH /:#3` với `expectedVersion` cũ → 409 "Điểm KPI bổ sung đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại."; giao diện: `abortRoute` rồi bấm Lưu phiếu mới → "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.", biểu mẫu còn nguyên, không có phiếu mới (GET không đổi).
      4. `cleanup`: `pgQuery("DELETE FROM kpi_adjustments WHERE note LIKE 'ACCEPT-SAVE-PATHS%'")` (xóa hẳn cả phiếu đã xóa mềm); `deleteTempAccount()`.
    - Không được: đụng phiếu không có chữ đánh dấu; dùng nhân viên/tháng của dữ liệu demo "LIST COMMIT 14.2" để ghi.
    - Nghiệm thu: `node --check` exit 0; chạy thật ở 5.20.
    - Lệnh verify: `node --check .cutover/accept-save-paths-a.mjs`.
    - Độ khó: trung bình–khó.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.26, 2.27, 2.31, 3.7_

  - [x] 5.20 Checkpoint nhóm A
    - Ghi chú 2026-11-26 (Devin): CP-10 chạy bằng `.cutover/accept-save-paths-a-api.mjs` (chỉ gọi API; 5.19 không viết bản Playwright). Khác với mô tả sub-task, có chủ đích: (1) 5.6 `changeStatus` kiểm tự duyệt TRƯỚC khi kiểm phiên bản, để người tạo tự duyệt luôn nhận 403 (property test 5.8 bắt được thứ tự ngược); (2) 5.7 lỗi zod ở POST/PATCH cũ giữ mã `validation_error` (không đổi hợp đồng), chỉ hai endpoint mới trả `invalid_request` kèm câu tiếng Việt; (3) sửa kèm lỗi có sẵn ở `buildStoredRecord`: loại điểm hợp lệ bị từ chối khi cài đặt trên máy chủ chưa có mục cho loại đó (kiểm theo `KPI_ADJUSTMENT_CATEGORY_CONFIG`); (4) hộp thông báo `useAppDialog` giữ xuống dòng để hiện danh sách phiếu lỗi khi duyệt hàng loạt; (5) thêm `tests/helpers/kpiAdjustmentsFakeServer.js` cho các test client cũ từng dựa vào ghi shared-sync.
    - Chạy CP-1 đến CP-14, tham số:
      - Test client: `tests/kpiAdjustmentsApi.test.js tests/kpiAdjustments.entries.test.js tests/kpiAdjustments.settings.test.js tests/kpiAdjustmentSettingsApi.test.js tests/kpiAdjustmentsStore.test.js tests/automation.flows.test.js tests/adjustmentPermissions.test.js tests/kpiAdjustments.hooks.test.jsx tests/useKpiAdjustmentFormWorkspace.test.jsx tests/kpiAdjustmentFormPanel.test.jsx tests/kpiAdjustmentStatusActions.test.jsx tests/kpiAdjustments.test.jsx tests/kpiAdjustmentDialogs.test.jsx tests/kpiAdjustmentListPanel.test.jsx tests/store.test.js tests/v4SavePathsWriteGuard.test.js tests/v4SavePaths.bugCondition.test.js tests/v4SavePaths.bugCondition.hooks.test.jsx tests/v4SavePaths.preservation.test.js tests/v4SavePaths.preservation.hooks.test.jsx`.
      - Test server: `tests/server-v4/migrationFiles.test.ts tests/server-v4/kpiAdjustmentStatusChange.test.js tests/server-v4/postgresKpiAdjustmentsStore.test.js tests/server-v4/sqliteKpiAdjustmentsSoftDelete.test.js tests/server-v4/postgresAdjustmentAsyncReader.test.js tests/server-v4/kpiAdjustmentsService.test.js tests/server-v4/postgresKpiAdjustmentsRoute.test.js tests/server-v4/kpiAdjustmentsLifecycle.property.test.js tests/server-v4/sharedSyncStorageWriteGuard.test.js tests/server-v4/v4SavePaths.bugCondition.test.js tests/server-v4/v4SavePaths.preservation.test.js`.
      - Typecheck: frontend và server. Lint: `pnpm lint`, `pnpm run lint:server-v4`. CP-5: `pnpm test:safe:all`.
      - Migration: 013 (`appliedCount: 1`). Sau CP-7, `node .cutover/save-paths-counts.mjs` phải in số "đã xóa mềm" là `0` (cột `deleted_at` đã có), không phải `null`. Script nghiệm thu: `.cutover/accept-save-paths-a.mjs`. Tên nhóm: `a`.
    - Ensure all tests pass, ask the user if questions arise.
    - Độ khó: dễ (chạy lệnh), lâu.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.24, 2.25, 2.26, 2.27, 2.28, 2.29, 2.30, 2.31, 3.4, 3.5, 3.6, 3.7, 3.8_

- [x] 6. Nhóm B — Quy tắc KPI (`cng-stx`, khóa `kpi_rules_v2`, migration 014)

  - [x] 6.1 Migration 014: mã bộ quy tắc và bảng lịch sử phiên bản
    - File: tạo `server-v4/src/migration/files/014_kpi_rule_sets_history.ts`; sửa `server-v4/src/migration/files/index.ts`; sửa `tests/server-v4/migrationFiles.test.ts`.
    - Bước làm:
      1. Theo mẫu 012/013: `migration014`, `version: 14`, `name: 'kpi_rule_sets_history'`; `up`/`down` đúng design B.4. Chú thích: không có khóa ngoại từ lịch sử sang `kpi_rule_sets` (xóa bộ không xóa lịch sử); trùng `rules_jsonb->>'id'` làm `CREATE UNIQUE INDEX` lỗi và cả migration hoàn tác.
      2. `index.ts`: thêm `migration014`.
      3. `migrationFiles.test.ts`: thêm `'kpi_rule_sets_history'` vào danh sách loại trừ của test trigger `updated_at` (bảng lịch sử chỉ thêm, không có `updated_at`); thêm test: `version === 14`, `up` chứa `uq_kpi_rule_sets_rule_key` và `CREATE TABLE IF NOT EXISTS kpi_rule_set_history`.
    - Không được: sửa migration cũ.
    - Nghiệm thu: test PASS.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: lịch sử quy tắc chỉ ở cache (1.12)_
    - _Expected_Behavior: lịch sử phiên bản bền vững (2.12, QĐ-09)_
    - _Preservation: 2.30 — `rule_key` sao từ `rules_jsonb->>'id'`, dòng cũ không đổi_
    - _Requirements: 2.12, 2.30_

  - [x] 6.2 Schema zod cho bộ quy tắc
    - File: tạo `server-v4/src/modules/kpi-rules/kpiRuleSetSchemas.ts`; tạo `tests/server-v4/kpiRuleSetSchemas.test.js`.
    - Bước làm: chép đúng năm schema ở design B.2 (`ruleSetPayloadSchema`, `createRuleSetBodySchema`, `saveRuleSetBodySchema`, `restoreCollectionBodySchema`, `ruleHistoryQuerySchema`), giữ `.passthrough()` để trường lạ không bị bỏ (KT-03).
    - Không được: chuẩn hóa nội dung `groups`, `license`, `bonuses`.
    - Nghiệm thu: file dưới 70 dòng.
    - Test:

      | Đầu vào | Kỳ vọng |
      |---|---|
      | bộ có `groups.group1.tiers:[{ from:1, to:5, add:2 }]` và trường lạ `foo:1` | parse giữ nguyên cả hai |
      | `name:''` | lỗi "Tên bộ quy tắc KPI không được để trống." |
      | `applyFrom:'31/12/2099'` | lỗi "Ngày áp dụng phải theo dạng yyyy-mm-dd." |
      | `applyFrom:''` | hợp lệ |
      | `restoreCollectionBodySchema` với `sets:[]` | lỗi "File sao lưu không có bộ quy tắc nào." |
      | `ruleHistoryQuerySchema` `{}` | `limit === 20` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/kpiRuleSetSchemas.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.7, 2.10, 2.26_

  - [x] 6.3 Bộ đọc quy tắc: `applyFrom` trả phần ngày, export `buildRuleCollection`
    - File: sửa `server-v4/src/modules/kpi-rules/postgresKpiRulesAsyncReader.ts`; sửa `tests/server-v4/postgresKpiRulesAsyncReader.test.js`.
    - Bước làm (design B.3 mục "Bộ đọc"):
      1. Export hàm dựng tập quy tắc từ các dòng (đặt tên `buildRuleCollection(rows)`; nếu đã có hàm tương đương thì export và đổi tên cho khớp).
      2. `applyFrom`: chuỗi khớp `^\d{4}-\d{2}-\d{2}` → 10 ký tự đầu, ngược lại `''`; bỏ việc đổi sang ISO và bỏ dự phòng bằng `activated_at`.
      3. Đọc thêm cột `rule_key` nếu câu SQL có (dùng `COALESCE(rule_key, rules_jsonb->>'id', id::text)` làm mã bộ); `version` lấy từ `rules_jsonb.version`.
      4. `catch`: `console.error('[kpi-rules] read failed', error.message)`.
    - Không được: đổi dạng `{ version: 2, activeId, sets }`; đổi nội dung bộ quy tắc (nguyên văn).
    - Nghiệm thu: PR-S4 PASS không sửa.
    - Test:

      | Dòng `rules_jsonb.applyFrom` | `applyFrom` trả |
      |---|---|
      | `'2099-12-31'` | `'2099-12-31'` |
      | `'2099-12-31T00:00:00.000Z'` | `'2099-12-31'` |
      | `''` hoặc thiếu (có `activated_at`) | `''` |
      | `'abc'` | `''` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresKpiRulesAsyncReader.test.js tests/server-v4/v4SavePaths.preservation.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: lưu "Áp dụng từ ngày" (1.7)_
    - _Expected_Behavior: hiện đúng ngày, không lệch múi giờ (2.7)_
    - _Preservation: 3.1; Property 7 (so 10 ký tự đầu)_
    - _Requirements: 2.7, 3.1_

  - [x] 6.4 Hàm thuần cho thao tác ghi bộ quy tắc
    - File: tạo `server-v4/src/modules/kpi-rules/kpiRuleSetMutations.ts`; tạo `tests/server-v4/kpiRuleSetMutations.test.js`.
    - Bước làm: hàm thuần trên `StoredRuleCollection` (không đụng store) theo bảng design B.2 "Quy tắc service": `planCreate(collection, ruleSet, now)` (trùng mã → lỗi 409 `rule_set_exists`; `version = (ruleSet.version ?? 0) + 1`; `updatedAt = now`), `planSave(collection, ruleId, body, now)` (mã khác đường dẫn → 400 "Mã bộ quy tắc không khớp đường dẫn."; không có → 404; `expectedVersion` lệch → 409 `version_conflict` câu có tên bộ; `version = stored + 1`), `planDelete(collection, ruleId, expectedVersion)` (không có → 404; còn 1 bộ → 409 `last_rule_set` "Không thể xóa bộ quy tắc cuối cùng."; lệch → 409; bộ mặc định bị xóa → bộ đầu tiên còn lại làm mặc định), `planRestore(input)` (mã trùng → 400 `duplicate_rule_id` "File sao lưu có hai bộ quy tắc trùng mã "<id>"."; `activeId` không có trong `sets` → bộ đầu). Lỗi ném `KpiRulesHttpError` (lớp lỗi đang dùng trong module; đọc `kpiRulesService.ts`).
    - Không được: sửa nội dung bộ quy tắc ngoài `version`, `updatedAt`.
    - Nghiệm thu: file dưới 200 dòng.
    - Test: mỗi nhánh lỗi một ca, mỗi nhánh thành công một ca (tăng phiên bản, đổi mặc định khi xóa bộ mặc định, khôi phục chọn bộ đầu khi `activeId` sai).
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/kpiRuleSetMutations.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.op ∈ {save, addRuleSet, delete, restoreCollection}_
    - _Expected_Behavior: 2.9, 2.10, 2.11; 409 khi người khác sửa trước (KT-04)_
    - _Preservation: 3.9 — không xóa bộ cuối, phiên bản +1_
    - _Requirements: 2.9, 2.10, 2.11, 2.26, 3.9_

  - [x] 6.5 Store quy tắc PostgreSQL: giao dịch, khóa, lịch sử
    - File: sửa `server-v4/src/modules/kpi-rules/kpiRulesStore.ts`; sửa `server-v4/src/modules/kpi-rules/postgresKpiRulesStore.ts`; tạo `tests/server-v4/postgresKpiRulesStore.test.js`.
    - Bước làm (design B.3):
      1. Interface: thêm `StoredRuleSet`, `StoredRuleCollection`, `RuleHistoryEntry`, `KpiRulesUnitOfWork`, và `runInTransaction`, `listHistory?` vào `KpiRulesStore` đúng design; giữ `writeRuleCollection`.
      2. `PostgresKpiRulesStore.runInTransaction(work)`: `withPgTransaction(pool, async (client) => { khóa; đọc; bảng rỗng → chèn bộ mặc định (createDefaultKpiRuleCollection, rule_key 'rule-v2', version_no 1, is_active true); dựng uow; return work(uow); })`. Mỗi thao tác của `uow` là đúng một câu SQL trong bảng design B.3; `readCollection()` đọc lại trong cùng client và dựng bằng `buildRuleCollection` (task 6.3). `uow.collection` là tập đã đọc lúc đầu.
      3. `writeRuleCollection(collection)` = `runInTransaction(uow => uow.replaceAll(collection).then(() => uow.readCollection()))`.
      4. `listHistory({ limit, ruleId })`: câu "Đọc lịch sử" ở design B.3, ánh xạ sang `RuleHistoryEntry` (`savedAt` ISO).
      5. Lỗi `23505` → `KpiRulesHttpError(409, 'rule_set_exists', 'Mã bộ quy tắc đã tồn tại. Vui lòng tải lại trang.')`.
      6. Bỏ `ensureInitialized`/DDL nếu store đang tạo bảng lúc chạy (nếu bỏ làm hỏng test khác thì giữ và ghi vào báo cáo; không thêm DDL mới).
    - Không được: xóa-rồi-chèn ngoài giao dịch; dùng mã dòng ngẫu nhiên làm mã bộ.
    - Nghiệm thu: test dưới PASS; không còn câu `DELETE FROM kpi_rule_sets` chạy ngoài `withPgTransaction` (kiểm bằng đọc mã; ca BC-B9 được xác nhận ở 6.17).
    - Test (pool giả có `connect`):

      | Ca | Kỳ vọng thứ tự câu |
      |---|---|
      | `runInTransaction(uow => uow.updateRuleSet(r))`, bảng có 2 dòng | `BEGIN`, `pg_advisory_xact_lock`, `SELECT ... FROM kpi_rule_sets`, `UPDATE kpi_rule_sets SET name`, `COMMIT` |
      | bảng rỗng | sau `SELECT` có `INSERT` bộ mặc định `rule_key 'rule-v2'` trước thao tác |
      | `insertRuleSet` | câu `INSERT ... (SELECT COALESCE(MAX(version_no),0)+1 ...)` |
      | `setActive('rule-x')` | câu `UPDATE ... SET is_active = (rule_key = $1)` |
      | `appendHistory` | `INSERT INTO kpi_rule_set_history` 6 tham số |
      | lỗi ở thao tác thứ hai | `ROLLBACK`, không `COMMIT` |
      | lỗi `23505` | 409 `rule_set_exists` |
      | `listHistory({ limit:20 })` | câu có `ORDER BY saved_at DESC, id DESC LIMIT $2`, kết quả có `ruleId`, `version`, `rules` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresKpiRulesStore.test.js tests/server-v4/postgresKpiRulesRoute.test.js --environment node --maxWorkers=2`.
    - Độ khó: khó.
    - _Bug_Condition: X.group = RULES, máy chủ ghi giữa chừng lỗi (1.9, 2.29)_
    - _Expected_Behavior: ghi trọn vẹn hoặc không ghi gì; lịch sử phiên bản (2.12, 2.29, KT-05)_
    - _Preservation: 2.30 — bảng rỗng: lần ghi đầu lưu cả bộ mặc định người dùng đang thấy_
    - _Requirements: 2.7, 2.8, 2.9, 2.10, 2.12, 2.29, 2.30_

  - [x] 6.6 Store quy tắc SQLite và noop
    - File: sửa `server-v4/src/modules/kpi-rules/sqliteKpiRulesStore.ts`; sửa `server-v4/src/modules/kpi-rules/noopKpiRulesStore.ts`; tạo `tests/server-v4/sqliteKpiRulesStoreTransaction.test.js`.
    - Bước làm (design B.3 mục SQLite): `runInTransaction` đọc tập ở `kv_store` khóa `kpi_rules_v2` (rỗng → bộ mặc định), áp thao tác trên bản sao trong bộ nhớ, cuối cùng gọi `writeRuleCollection` có sẵn; `appendHistory` không làm gì; không cài `listHistory`. noop: `runInTransaction` ném lỗi "chưa cấu hình" như các hàm khác.
    - Không được: đổi định dạng `kv_store`.
    - Nghiệm thu: lưu một bộ qua SQLite rồi đọc lại thấy thay đổi.
    - Test: SQLite DB tạm: `runInTransaction(uow => uow.updateRuleSet({...applyFrom:'2099-12-31'}))` rồi đọc lại → `applyFrom` đúng; thao tác ném lỗi giữa chừng → `kv_store` không đổi; `listHistory` không có (`undefined`).
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/sqliteKpiRulesStoreTransaction.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.runtime = V4_SQLITE (1.25)_
    - _Expected_Behavior: ghi bền vững; lịch sử báo 501 ở route (2.25, Property 9)_
    - _Preservation: 3.15_
    - _Requirements: 2.25, 3.15_

  - [x] 6.7 Service quy tắc: các thao tác ghi mới, bỏ bản sao trong bộ nhớ
    - File: sửa `server-v4/src/modules/kpi-rules/kpiRulesService.ts`; tạo `tests/server-v4/kpiRulesService.test.js`.
    - Bước làm (design B.2 "Quy tắc service"):
      1. Thêm `createRuleSet`, `saveRuleSet`, `deleteRuleSet`, `activateRuleSet` (viết lại theo `uow`), `restoreCollection`, `listHistory`. Mỗi hàm: `requireRulesManage(actor)` (có sẵn; `listHistory` chỉ cần đăng nhập) → `store.runInTransaction(async (uow) => { const plan = planX(uow.collection, ...); áp plan bằng uow; appendHistory khi bảng design yêu cầu (action `save`/`import`/`restore`, `restore_collection` cho từng bộ); return { collection: await uow.readCollection(), ruleSet } })`.
      2. `POST /` (tạo bản nháp có sẵn): viết lại để chỉ `insertRuleSet` một dòng.
      3. Xóa `lastWrittenCollection` và mọi chỗ đọc nó; đọc tập hiện tại qua store.
      4. `listHistory(query)`: `store.listHistory` không có → `KpiRulesHttpError(501, 'persistence_unsupported', 'Chế độ lưu dự phòng (SQLite) chưa lưu lịch sử quy tắc.')`.
    - Không được: đổi quyền (`rulesEdit` hoặc `accountManage`); đổi hợp đồng `GET /`.
    - Nghiệm thu: service tăng không quá 130 dòng.
    - Test (store giả có `runInTransaction` trong bộ nhớ):

      | Ca | Kỳ vọng |
      |---|---|
      | `saveRuleSet` bởi staff | 403 "Bạn không có quyền quản lý bộ quy tắc KPI." |
      | `saveRuleSet` `expectedVersion` đúng | phiên bản +1; có 1 mục lịch sử `save` |
      | `saveRuleSet` `action:'import'` | mục lịch sử `import` (KT-13) |
      | `createRuleSet` | không ghi lịch sử |
      | `deleteRuleSet` bộ mặc định | bộ đầu còn lại thành mặc định |
      | `restoreCollection` | thay toàn bộ; lịch sử `restore_collection` cho mỗi bộ |
      | `activateRuleSet` bộ đã mặc định | không gọi `setActive` |
      | `listHistory` khi store không có `listHistory` | 501 |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/kpiRulesService.test.js tests/server-v4/kpiRuleSetMutations.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình–khó.
    - _Bug_Condition: X.group = RULES (1.7–1.12)_
    - _Expected_Behavior: 2.7–2.12, 2.31_
    - _Preservation: 3.9_
    - _Requirements: 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.31, 3.9_

  - [x] 6.8 Controller, route và catalog cho bộ quy tắc
    - File: sửa `server-v4/src/modules/kpi-rules/KpiRulesController.ts`; sửa `server-v4/src/modules/kpi-rules/kpiRulesRoutes.ts`; sửa `server-v4/src/modules/kpi-rules/kpi-rules.module.ts`; sửa `tests/server-v4/postgresKpiRulesRoute.test.js`.
    - Bước làm: thêm `POST /sets` (201), `PUT /sets/:ruleId`, `DELETE /sets/:ruleId?expectedVersion=<n>`, `POST /collection/restore`; viết lại `POST /:ruleSetId/activate` dùng `activateRuleSet` (tham số là `rule_key`). Phản hồi `{ ok:true, data:{ collection, ruleSet? } }` (design B.2). Lỗi zod → 400 `invalid_request` qua `firstZodIssueMessage(error, 'Dữ liệu bộ quy tắc KPI không hợp lệ.')`. Khai báo `/sets`, `/collection/restore`, `/history` TRƯỚC `/:ruleSetId/...`. Thêm các route vào `routeGroups`. Route đã mount ở cả `/api/v4/kpi-rules` và `/api/v4/rules` (`build-v4-app.ts`, không sửa).
    - Không được: sửa route lịch sử ở sub-task này (6.9 làm); sửa `largeBodyParser.ts`.
    - Nghiệm thu: `appShell`, `v4RolloutStatus`, `moduleCatalog` PASS.
    - Test:

      | Ca (chạy dưới cả `/api/v4/kpi-rules` và `/api/v4/rules`) | Kỳ vọng |
      |---|---|
      | `PUT /sets/rule-v2` admin, `applyFrom:'2099-12-31'` | 200; `data.collection.sets[0].applyFrom === '2099-12-31'`; `version` +1 |
      | `PUT /sets/rule-v2` staff | 403 |
      | `PUT /sets/rule-v2` hai lần cùng `expectedVersion` | lần hai 409 câu có "Rule v2" |
      | `PUT /sets/rule-x` với `ruleSet.id:'rule-v2'` | 400 "Mã bộ quy tắc không khớp đường dẫn." |
      | `POST /sets` mã đã có | 409 `rule_set_exists` |
      | `DELETE /sets/<bộ cuối>` | 409 `last_rule_set` |
      | `POST /rule-x/activate` | 200, `activeId === 'rule-x'` |
      | `POST /collection/restore` trùng mã | 400 `duplicate_rule_id` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresKpiRulesRoute.test.js tests/server-v4/appShell.test.js tests/server-v4/v4RolloutStatus.test.js tests/server-v4/moduleCatalog.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.group = RULES_
    - _Expected_Behavior: 2.7–2.11, 2.26, 2.31_
    - _Preservation: hợp đồng `GET /`, `POST /` cũ_
    - _Requirements: 2.7, 2.8, 2.9, 2.10, 2.11, 2.26, 2.31_

  - [x] 6.9 Route lịch sử đọc từ store; giới hạn 8 MB cho khôi phục toàn bộ
    - File: sửa `server-v4/src/modules/kpi-rules/kpiRulesRoutes.ts`; sửa `server-v4/src/app/largeBodyParser.ts`; sửa `tests/server-v4/kpiRulesHistoryRoutes.test.js`.
    - Bước làm:
      1. `GET /history?limit=&ruleId=`: không có `runtime.getRulesHistory` → dùng `service.listHistory`; phản hồi `{ ok:true, history:[...] }` (dạng `fetchRulesHistoryFromServer` đọc ở `src/lib/rules.js`); 501 trả `{ ok:false, error:'<câu>' }` như route lịch sử cũ. Không có store/service → 503 như ca cũ.
      2. `largeBodyParser.ts`: thêm `'/api/v4/kpi-rules/collection/restore'` và `'/api/v4/rules/collection/restore'` vào `FILE_IMPORT_BODY_PATHS`.
    - Không được: đổi giới hạn đường khác.
    - Nghiệm thu: ca 503 cũ giữ nguyên.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | store giả có 2 mục | 200, `history.length === 2`, mục có `ruleId`, `version`, `rules` |
      | store SQLite giả (không `listHistory`) | 501, `error` là chuỗi tiếng Việt |
      | không có store (ca cũ) | 503 |
      | thân `collection/restore` 1 MB | không bị 413 |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/kpiRulesHistoryRoutes.test.js tests/server-v4/postgresKpiRulesRoute.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ–trung bình.
    - _Bug_Condition: xem lịch sử sau khi tải lại (1.12)_
    - _Expected_Behavior: `GET /api/v4/rules/history` trả lịch sử thay cho 503 (2.12)_
    - _Preservation: 3.15_
    - _Requirements: 2.10, 2.12, 2.25_

  - [x] 6.10 Property test: lưu bộ quy tắc giữ nguyên văn, ghi trọn vẹn
    - **Property 3: Bug Condition** - Ghi trọn vẹn hoặc không ghi gì; bộ quy tắc đọc lại nguyên văn
    - File: tạo `tests/server-v4/kpiRuleSetRoundTrip.property.test.js`.
    - Bước làm:
      1. Bộ sinh: bộ quy tắc với `id`, `name`, `description`, `applyFrom` (rỗng hoặc ngày `yyyy-mm-dd` từ `fc.date`), `groups` (1–3 nhóm, bậc `{ from, to, add }` số hữu hạn), `license`, `bonuses` lồng nhau, 0–3 trường lạ.
      2. Property A: `PostgresKpiRulesStore` với pool giả lưu dòng trong bộ nhớ (giải thích được các câu ở design B.3) → `saveRuleSet` qua service → `readCollection()`/`buildRuleCollection` trả bộ bằng đầu vào (deep-equal) trừ `version` (= cũ + 1) và `updatedAt`.
      3. Property B: pool giả ném lỗi ở câu ngẫu nhiên thứ k trong giao dịch → các dòng sau giao dịch bằng các dòng trước.
      4. `numRuns: 100`.
    - Nghiệm thu: PASS.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/kpiRuleSetRoundTrip.property.test.js --environment node --maxWorkers=2`.
    - Độ khó: khó.
    - _Requirements: 2.7, 2.24, 2.29_

  - [x] 6.11 Client: API bộ quy tắc
    - File: tạo `src/lib/rulesApi.js`; sửa `src/lib/apiRoutes.js`; tạo `tests/rulesApi.test.js`.
    - Bước làm: `API_V4_ROUTES.rules` thêm `sets`, `collectionRestore`, `activate(id)` (design B.5); `createRulesApi({ request = requestV4Json } = {})` với năm hàm đúng method/URL ở design B.5 (`encodeURIComponent` cho mã).
    - Không được: ghi cache.
    - Nghiệm thu: file dưới 80 dòng.
    - Test: mỗi hàm một ca kiểm `request` nhận đúng method, URL, body (kể cả `DELETE .../sets/rule-x?expectedVersion=3`).
    - Lệnh verify: `pnpm exec vitest run tests/rulesApi.test.js --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.7, 2.8, 2.9, 2.10, 2.11_

  - [x] 6.12 Client: chuyển hàm ghi quy tắc sang `rulesMutations.js`, gọi API
    - File: tạo `src/lib/rulesMutations.js`; sửa `src/lib/rules.js`; sửa `tests/rules.test.js`.
    - Bước làm (design B.5 bảng hàm):
      1. Kiểm kê nơi gọi sáu hàm (`useRulesEditorWorkflow.js`, `tests/rules.test.js`, `tests/useRulesEditorWorkflow.test.jsx`, `tests/automation.flows.test.js`, `tests/rulesEditor.test.jsx`).
      2. `rulesMutations.js`: `saveRules`, `addRuleSet`, `restoreRuleVersion`, `setDefaultRule`, `deleteRule`, `restoreRuleCollection` đều `async`, đúng hành vi ở bảng design B.5. Thành công → `updateCachedItem(RULES_KEY, data.collection)` và cập nhật khóa phụ `kpi_rules` chỉ trong cache; `recalcKPIFrom` chỉ chạy sau khi lưu thành công (3.10); `pushAuditLog` sau API. Lỗi → ném, cache không đổi. `deleteRule` giữ chặn "Không thể xóa bộ quy tắc cuối cùng." phía client trước khi gửi (3.9). `restoreRuleVersion` trả bộ có `version` máy chủ.
      3. `rules.js`: xóa thân cũ của sáu hàm; `export { saveRules, restoreRuleVersion, setDefaultRule, deleteRule, restoreRuleCollection, addRuleSet } from './rulesMutations.js';` để import cũ không đổi. Nếu `rulesMutations.js` cần hàm nội bộ của `rules.js` (`normalizeRule`, `normalizeCollection`, `loadRuleCollection`), export chúng từ `rules.js` (tránh vòng import: `rulesMutations.js` import từ `rules.js`, `rules.js` chỉ re-export).
    - Không được: gọi `setItem(RULES_KEY, …)`; đổi tên export; xử lý `loadRuleCollection` ở sub-task này (6.13 làm).
    - Nghiệm thu: `src/lib/rules.js` ngắn đi; `src/lib/rulesMutations.js` dưới 300 dòng.
    - Test (`tests/rules.test.js`, giả API bằng `vi.mock('@/lib/rulesApi.js')` hoặc `fetch` giả):

      | Ca | Kỳ vọng |
      |---|---|
      | `saveRules` bộ có sẵn, API trả `{ collection: C, ruleSet: R }` | gọi `saveRuleSet('rule-v2', { expectedVersion: <đã tải>, action:'save', ... })`; cache = `C`; trả `R` |
      | `saveRules` API lỗi | ném; cache không đổi; `recalcKPIFrom` không chạy |
      | `saveRules` bộ chưa có | gọi `createRuleSet` |
      | `restoreRuleVersion(snapshot)` | `saveRuleSet` với `action:'restore'`, không có `expectedVersion`; trả bộ có `version` mới |
      | `deleteRule` khi còn 1 bộ | ném "Không thể xóa bộ quy tắc cuối cùng.", không gọi API |
      | `setDefaultRule('rule-x')` | gọi `activateRuleSet('rule-x')`; cache = tập máy chủ |
    - Lệnh verify: `pnpm exec vitest run tests/rules.test.js tests/rulesApi.test.js --maxWorkers=2`.
    - Độ khó: khó (file lớn, nhiều hàm phụ thuộc nhau).
    - _Bug_Condition: X.group = RULES, X.op ∈ WRITE_OPS(RULES) (1.7–1.11, 1.24)_
    - _Expected_Behavior: 2.7–2.11, 2.24, 2.27_
    - _Preservation: 3.9, 3.10_
    - _Requirements: 2.7, 2.8, 2.9, 2.10, 2.11, 2.24, 2.27, 3.9, 3.10_

  - [x] 6.13 Client: đường đọc quy tắc không ghi; bậc "từ X trở lên" giữ sau khi lưu
    - File: sửa `src/lib/rules.js`; sửa `tests/rules.test.js`.
    - Bước làm (design B.5 mục `src/lib/rules.js`):
      1. `loadRuleCollection` chỉ đọc và chuẩn hóa trong bộ nhớ; xóa mọi lời gọi `persistCollectionSync` còn lại (khoảng dòng 575, 611, 627, 645); xóa hàm `persistCollectionSync` và `persistCollectionAsync`. `rollbackLegacyRules` chỉ dựng tập và trả `{ success, data }`.
      2. Bỏ `appendHistory` cục bộ (máy chủ ghi lịch sử).
      3. `normalizeGroup`: `tier.to == null` đọc thành `Number.POSITIVE_INFINITY` (sửa lỗi JSON biến `Infinity` thành `null` rồi `0`).
    - Không được: đổi dạng dữ liệu đọc ra (3.1) ngoài sửa bậc `to: null`.
    - Nghiệm thu: grep `persistCollection` trong `src/` không còn; PR-B2 PASS.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | `loadRuleCollection()` với cache rỗng | không gọi `fetch`; trả bộ mặc định |
      | `loadRuleCollection()` với dữ liệu thiếu trường | không gọi `fetch` |
      | nhóm có bậc `{ from:10, to:null, add:5 }` | sau chuẩn hóa `to === Infinity`; tính điểm cho 50 mục vẫn cộng bậc đó |
    - Lệnh verify: `pnpm exec vitest run tests/rules.test.js tests/v4SavePaths.preservation.test.js --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: đường đọc tự ghi nền (KT-15, design root cause 4)_
    - _Expected_Behavior: đường đọc không ghi; không unhandled rejection (2.27)_
    - _Preservation: 3.1, 3.9_
    - _Requirements: 2.7, 2.27, 3.1, 3.9_

  - [x] 6.14 Client: `rulesPersistence` chỉ ghi cache; nối dây trong `storeRuntime`
    - File: sửa `src/lib/rulesPersistence.js`; sửa `src/lib/storeRuntime.js`; sửa `tests/rulesPersistenceStore.test.js`; sửa `tests/store.test.js`.
    - Bước làm: `createRulesPersistenceStore` nhận `updateCachedItem` thay `setItem`; `setRules(value)` đổi tên nội bộ `setRulesCache`, chỉ gọi `updateCachedItem(rulesKey, value)`. `storeRuntime.js` khối `createRulesPersistenceStore({...})` (khoảng dòng 1434–1440) truyền `updateCachedItem`; export `setRules` gọi `setRulesCache` với chú thích "chỉ cache". Không tăng dòng ròng.
    - Không được: gọi `setItem(rulesKey, …)`.
    - Nghiệm thu: grep `setItem(rulesKey` không còn.
    - Test: `setRules(v)` → `updateCachedItem('kpi_rules_v2', v)` được gọi, `fetch` không được gọi.
    - Lệnh verify: `pnpm exec vitest run tests/rulesPersistenceStore.test.js tests/store.test.js tests/rules.test.js --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: X.group = RULES_
    - _Expected_Behavior: không còn PUT `kpi_rules_v2` (2.27)_
    - _Preservation: 3.10 — "Tính lại KPI từ ngày" chỉ cache_
    - _Requirements: 2.27, 3.10_

  - [x] 6.15 Hook trang Quy tắc KPI: chờ kết quả cho mọi thao tác ghi
    - File: sửa `src/components/rules-editor/hooks/useRulesEditorWorkflow.js`; sửa `tests/useRulesEditorWorkflow.test.jsx`; sửa `tests/rulesEditor.test.jsx`; sửa `tests/automation.flows.test.js`.
    - Bước làm (design B.6, bảy hàng): thêm state `saving` (trả từ hook); `handleSave`, `handleSetDefault`, `handleSetDefaultButton`, `handleDeleteRule`, `handleRestoreEntry`, `importCurrentRule` (`reader.onload` async, `action:'import'`), `importAllRules`, `handleAddRule` (async, `await addRuleSet` rồi mới `setActiveTab(saved.id)`) đều `await` trong `try/catch`; câu thành công giữ nguyên chữ và đặt sau `await`; lỗi → `alert(error.message)` hoặc `toast.error(error.message, { prefix: false })` theo bảng; `handleSetDefault` lỗi → ô chọn trở lại `collection.activeId` cũ; `handleRestoreEntry` hiện "Đã khôi phục phiên bản <restored.version> của <restored.name>."; `handleSave` lỗi giữ `rule` và `dirty`. Đang `saving` thì bỏ qua lần bấm mới. `tests/automation.flows.test.js`: chỉ sửa ca quy tắc.
    - Không được: đổi câu chặn quyền (3.8); đổi luồng "Tính lại KPI từ ngày" (3.10).
    - Nghiệm thu: không còn lời gọi hàm ghi quy tắc thiếu `await` trong file.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | `handleSave` thành công | alert "Đã lưu bộ quy tắc Rule v2." sau khi promise xong; `dirty === false` |
      | `handleSave` lỗi 409 | alert câu 409; `dirty === true`; `rule.applyFrom` giữ |
      | `handleAddRule` | `activeTab === <id máy chủ trả>` |
      | `handleSetDefault` lỗi | ô chọn = `activeId` cũ; alert lỗi |
      | `handleDeleteRule` thành công | "Đã xóa bộ quy tắc Rule X." sau `await` |
      | `handleRestoreEntry` | câu có số phiên bản thật, không có "undefined" |
      | `importCurrentRule` JSON hỏng | "File JSON không hợp lệ." |
      | `importAllRules` máy chủ lỗi | `toast.error(<câu>, { prefix:false })` |
      | bấm Lưu 2 lần khi lần 1 chưa xong | `saveRules` gọi 1 lần |
    - Lệnh verify: `pnpm exec vitest run tests/useRulesEditorWorkflow.test.jsx tests/rulesEditor.test.jsx tests/automation.flows.test.js tests/v4SavePaths.preservation.hooks.test.jsx --maxWorkers=2`.
    - Độ khó: trung bình–khó.
    - _Bug_Condition: X.group = RULES (1.7, 1.8, 1.9, 1.10, 1.11)_
    - _Expected_Behavior: 2.7–2.11, 2.24, 2.26_
    - _Preservation: 3.8, 3.9, 3.10_
    - _Requirements: 2.7, 2.8, 2.9, 2.10, 2.11, 2.24, 2.26, 3.8, 3.9, 3.10_

  - [x] 6.16 Test chặn: thêm khóa `kpi_rules_v2`
    - File: sửa `tests/v4SavePathsWriteGuard.test.js`; sửa `tests/server-v4/sharedSyncStorageWriteGuard.test.js`.
    - Bước làm: thêm `'kpi_rules_v2'` vào `GUARDED_KEYS`; `'RULES_KEY'`, `'rulesKey'` vào `GUARDED_IDENTIFIERS`; `'createRulesPersistenceStore'` vào `WIRED_BLOCKS`; thêm `'kpi_rules_v2'` vào `it.each` máy chủ.
    - Nghiệm thu: PASS.
    - Lệnh verify: như 5.16.
    - Độ khó: dễ.
    - _Requirements: 2.27_

  - [x] 6.17 Xác nhận test khám phá nhóm B đã PASS
    - **Property 1: Expected Behavior** - Lưu bền vững, chỉ báo thành công khi máy chủ xác nhận (nhóm B)
    - **IMPORTANT**: Chạy lại ĐÚNG test của task 1, không viết test mới.
    - File: sửa `tests/helpers/v4SavePathsFixedGroups.js` (chỉ `B: true`).
    - Nghiệm thu: **EXPECTED OUTCOME**: mọi ca `BC-B` PASS; cả ba file exit 0.
    - Lệnh verify: như 5.17 với `-t "BC-B"`.
    - Độ khó: dễ.
    - _Requirements: 2.7, 2.8, 2.9, 2.10, 2.11, 2.24, 2.27, 2.29_

  - [x] 6.18 Xác nhận test giữ nguyên hành vi vẫn PASS (sau nhóm B)
    - **Property 2: Preservation** - Hành vi ngoài điều kiện lỗi giữ nguyên
    - **IMPORTANT**: Chạy lại ĐÚNG test của task 2.
    - File: không sửa file nào.
    - Nghiệm thu: **EXPECTED OUTCOME**: PASS.
    - Lệnh verify: như 4.11.
    - Độ khó: dễ.
    - _Requirements: 3.1, 3.8, 3.9, 3.10_

  - [x] 6.19 Script nghiệm thu nhóm B
    - File: tạo `.cutover/accept-save-paths-b.mjs`.
    - Bước làm:
      1. `save`: `writeState('b', { runStartedAt, rulesBefore: <GET storage kpi_rules_v2>, ruleSetsCountBefore: <SELECT count(*) FROM kpi_rule_sets> })`. Admin mở "Quy tắc KPI": `delayRoute('**/api/v4/kpi-rules/sets/**', 1500)`; đổi "Áp dụng từ ngày" thành `2099-12-31`, Lưu → không có hộp thoại "Đã lưu bộ quy tắc" trong 1000 ms đầu, sau 200 có. Thêm bộ mới → tab chuyển sang bộ mới sau `POST /sets` 201. Đặt bộ mới làm mặc định → `POST .../activate` 200; `GET /api/v4/kpi-rules` có `activeId` = bộ mới (báo cáo phía máy chủ dùng bộ này). Khôi phục phiên bản đầu của "Rule v2" từ lịch sử → câu có số phiên bản (không có "undefined"). Xóa bộ mới → "Đã xóa bộ quy tắc <tên>." sau 200.
      2. `verify`: tải lại; ô "Áp dụng từ ngày" của "Rule v2" có giá trị theo phiên bản đã khôi phục (ghi rõ giá trị kỳ vọng vào state ở `save`); lịch sử "Rule v2" có các phiên bản đã lưu; bộ mặc định = "Rule v2"; bộ mới không còn.
      3. `failure`: tài khoản tạm `PUT /api/v4/kpi-rules/sets/rule-v2` → 403 "Bạn không có quyền quản lý bộ quy tắc KPI."; admin gửi hai `PUT` cùng `expectedVersion` → lần hai 409 câu "Bộ quy tắc "Rule v2" đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại."; giao diện: `abortRoute`, sửa ngày, Lưu → hộp thoại "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.", ô ngày giữ giá trị đang sửa; GET không đổi.
      4. `cleanup`: nếu `ruleSetsCountBefore === 0`: `DELETE FROM kpi_rule_set_history WHERE saved_at >= $1` và `DELETE FROM kpi_rule_sets` (về bộ mặc định của máy chủ); ngược lại `POST /api/v4/kpi-rules/collection/restore` với `rulesBefore` rồi xóa lịch sử từ `runStartedAt`. `deleteTempAccount()`. GET `kpi_rules_v2` bằng `rulesBefore` (so theo Property 7).
    - Không được: xóa dòng `kpi_rule_sets` có từ trước khi chạy.
    - Nghiệm thu: `node --check` exit 0; chạy thật ở 6.20.
    - Lệnh verify: `node --check .cutover/accept-save-paths-b.mjs`.
    - Độ khó: trung bình–khó.
    - _Requirements: 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.26, 2.27, 2.31_

  - [x] 6.20 Checkpoint nhóm B
    - Ghi chú 2026-11-26 (Devin): CP-10 chạy bằng `.cutover/accept-save-paths-b-api.mjs` (chỉ gọi API; 6.19 không viết bản Playwright). Khác với mô tả sub-task, có chủ đích: (1) bậc điểm "từ X trở lên": client gửi lên không có `to` (JSON không chứa được Infinity) và cả `src/lib/rules.js` lẫn `packages/domain/src/reportingKpiComputation.js` đọc `to` thiếu hoặc `null` là vô cùng, vì báo cáo phía máy chủ dùng bộ tính điểm ở `packages/domain`; (2) client gửi `applyFrom` đúng phần `yyyy-mm-dd` (bản lưu cũ có thể ở dạng ISO, schema máy chủ sẽ từ chối); (3) khôi phục toàn bộ: file không có `sets` bị chặn ở giao diện với câu "File sao lưu không hợp lệ." thay vì thay toàn bộ quy tắc bằng bộ mặc định; (4) `activateRuleSet` trả thêm `collection` bên cạnh dạng cũ (`activeId`, `sets`, `ruleSetCount`) để không đổi hợp đồng `POST /:id/activate`; (5) `GET /history` cần đăng nhập khi đọc từ store (đường runtime tiêm vào giữ nguyên); (6) hook dùng một cờ `saving` chung cho mọi thao tác ghi; (7) thêm `tests/helpers/kpiRulesFakeServer.js` và `tests/helpers/kpiRulesMemoryStore.js`.
    - Chạy CP-1 đến CP-14, tham số:
      - Test client: `tests/rulesApi.test.js tests/rules.test.js tests/rulesPersistenceStore.test.js tests/store.test.js tests/useRulesEditorWorkflow.test.jsx tests/rulesEditor.test.jsx tests/automation.flows.test.js tests/v4SavePathsWriteGuard.test.js tests/v4SavePaths.bugCondition.test.js tests/v4SavePaths.bugCondition.hooks.test.jsx tests/v4SavePaths.preservation.test.js tests/v4SavePaths.preservation.hooks.test.jsx`.
      - Test server: `tests/server-v4/migrationFiles.test.ts tests/server-v4/kpiRuleSetSchemas.test.js tests/server-v4/postgresKpiRulesAsyncReader.test.js tests/server-v4/kpiRuleSetMutations.test.js tests/server-v4/postgresKpiRulesStore.test.js tests/server-v4/sqliteKpiRulesStoreTransaction.test.js tests/server-v4/kpiRulesService.test.js tests/server-v4/postgresKpiRulesRoute.test.js tests/server-v4/kpiRulesHistoryRoutes.test.js tests/server-v4/kpiRuleSetRoundTrip.property.test.js tests/server-v4/sharedSyncStorageWriteGuard.test.js tests/server-v4/v4SavePaths.bugCondition.test.js tests/server-v4/v4SavePaths.preservation.test.js`.
      - Typecheck: frontend và server. Lint: `pnpm lint`, `pnpm run lint:server-v4`. CP-5: `pnpm test:safe:all`.
      - Migration: 014 (`appliedCount: 1`; nếu lỗi `CREATE UNIQUE INDEX` vì trùng mã: dừng, báo, không tự sửa dữ liệu). Script nghiệm thu: `.cutover/accept-save-paths-b.mjs`. Tên nhóm: `b`.
    - Ensure all tests pass, ask the user if questions arise.
    - Độ khó: dễ (chạy lệnh), lâu.
    - _Requirements: 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.24, 2.25, 2.26, 2.27, 2.28, 2.29, 2.30, 2.31, 3.9, 3.10_

- Ghi chú 2026-11-25 cho nhóm C1: khi mở giao diện trên stack test (phiên dò Playwright lúc 16:41 UTC), toàn bộ dòng `teams`/`team_members` bị tạo lại với mã mới dù không ai bấm lưu Tổ đội (`team_members_id_hash` đổi, số dòng và `legacy_member_id` giữ nguyên, `mst_assignments` đang 0 dòng nên chưa mất gì). Nghi do `getTeamRoster()` ở `src/lib/teamRoster.js` tự `setItem(teamKey, …)` khi cache chưa có roster, cộng lỗi 1.19. Chưa xác minh nguyên nhân; kiểm lại và thêm test ở 7.1.

- [x] 7. Nhóm C1 — Lưu Tổ đội giữ mã dòng (`cng-il0`, sửa 1.19, không có migration)

  - [x] 7.1 `PostgresTeamsStore.writeRoster` giữ mã dòng theo mã cũ, trong một giao dịch
    - File: sửa `server-v4/src/modules/teams/postgresTeamsStore.ts`; sửa `tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js`.
    - Bước làm (design C.3, bước 1–7; bước 8 đồng bộ MST làm ở 8.7):
      1. Kiểm kê nơi gọi `writeRoster` (đã biết: `sharedSyncStorage.ts:137`, `legacyCompatShared.ts:123`, `teamsService.ts:44`) và các test giả lập nó. Chữ ký `writeRoster(roster): Promise<TeamRoster>` KHÔNG đổi ở C1.
      2. Trong `withPgTransaction`: `SELECT pg_advisory_xact_lock(hashtext('team_roster'))`; đọc `SELECT id, legacy_team_id FROM teams WHERE snapshot_key = 'active'` và `SELECT id, team_id, legacy_member_id, full_name FROM team_members WHERE snapshot_key = 'active'`.
      3. Ghép mã (hàm thuần trong cùng file, export để test: `matchRosterRowIds(existingTeams, existingMembers, roster)`): tổ trùng `legacy_team_id` → dùng lại `id`; không có → `randomUUID()`. Nhân viên: `id` cũ đầu tiên chưa dùng có cùng `legacy_member_id`; `legacy_member_id` rỗng → ghép theo (tổ cũ của dòng, tên đã chuẩn hóa: bỏ dấu, chữ thường, gộp khoảng trắng); không ghép được → `randomUUID()`.
      4. Upsert tổ: `INSERT INTO teams (...) VALUES (...) ON CONFLICT (id) DO UPDATE SET legacy_team_id = EXCLUDED.legacy_team_id, name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, active = 1, updated_at = EXCLUDED.updated_at` (cột theo hằng `INSERT_*_SQL` đang có).
      5. Upsert nhân viên tương tự, cập nhật cả `team_id`.
      6. `DELETE FROM team_members WHERE snapshot_key = 'active' AND NOT (id = ANY($1::text[]))`.
      7. `DELETE FROM teams WHERE snapshot_key = 'active' AND NOT (id = ANY($1::text[]))`. Thứ tự 5 → 6 → 7 bắt buộc (chú thích lý do: khóa ngoại `ON DELETE CASCADE` từ `team_members` sang `teams`).
      8. Trả roster đọc lại như hiện tại.
    - Không được: đổi interface `TeamsStore`; đổi dạng roster trả về (3.2); thêm DDL; sửa `sqliteTeamsStore.ts`.
    - Nghiệm thu: lưu cùng roster hai lần không đổi `id` nào; test transaction cũ sửa chuỗi SQL kỳ vọng có chủ đích (chú thích `// đổi có chủ đích: v4-save-paths 7.1`).
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | thứ tự câu | `BEGIN`, `pg_advisory_xact_lock`, `SELECT` teams, `SELECT` team_members, upsert tổ, upsert nhân viên, `DELETE` team_members, `DELETE` teams, `COMMIT` |
      | `matchRosterRowIds`: tổ `team-1` có sẵn `row-t1` | id tổ = `row-t1` |
      | nhân viên chuyển từ `team-1` sang `team-2` | giữ `id` cũ, `team_id` = id của `team-2` |
      | nhân viên `legacy_member_id` rỗng, cùng tổ, tên "Phương" vs "phuong" | ghép được |
      | hai nhân viên cùng `legacy_member_id` | mỗi id cũ dùng một lần |
      | lỗi ở câu upsert nhân viên | `ROLLBACK`, không `COMMIT` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js tests/server-v4/postgresTeamsRoute.test.js tests/server-v4/sharedSyncRoutes.test.js --environment node --maxWorkers=2`.
    - Độ khó: khó.
    - _Bug_Condition: isRosterLinkBug(R) — lưu Tổ đội khi có nhân viên còn mã cũ trong roster mới (1.19)_
    - _Expected_Behavior: mã dòng `teams`, `team_members` của mã cũ còn trong roster giữ nguyên; không làm rỗng tham chiếu gán MST (2.19, Property 5)_
    - _Preservation: 3.2 — nội dung roster trả về không đổi_
    - _Requirements: 2.19, 2.29, 3.2_

  - [x] 7.2 Property test: lưu Tổ đội giữ mã dòng
    - **Property 5: Bug Condition** - Lưu Tổ đội giữ liên kết gán MST
    - File: tạo `tests/server-v4/postgresTeamsStoreStableIds.property.test.js`.
    - Bước làm:
      1. Pool giả có bảng trong bộ nhớ, hiểu đúng các câu của 7.1 (khớp bằng regex: hai `SELECT`, hai upsert `ON CONFLICT (id)`, hai `DELETE ... NOT (id = ANY($1))`, `BEGIN/COMMIT/ROLLBACK`, khóa).
      2. Bộ sinh roster R0: 1–4 tổ, 0–6 nhân viên/tổ, tên tiếng Việt có dấu, `legacy_member_id` có thể trùng giữa các tổ hoặc rỗng. R1 = biến đổi ngẫu nhiên của R0: đổi tên, chuyển tổ, thêm, xóa nhân viên/tổ.
      3. Property A: `writeRoster(R0)`; ghi `id` theo mã cũ; `writeRoster(R1)` → mọi tổ/nhân viên có mã cũ còn trong R1 giữ `id`.
      4. Property B: `writeRoster(R0)` hai lần → tập `id` không đổi, không có `DELETE` xóa `id` nào còn trong R0.
      5. `numRuns: 100`.
    - Nghiệm thu: PASS.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresTeamsStoreStableIds.property.test.js --environment node --maxWorkers=2`.
    - Độ khó: khó.
    - _Requirements: 2.16, 2.19_

  - [x] 7.3 Xác nhận test khám phá nhóm C1 đã PASS
    - **Property 1: Expected Behavior** - Lưu Tổ đội giữ mã dòng (ca BC-C1)
    - **IMPORTANT**: Chạy lại ĐÚNG test của task 1, không viết test mới.
    - File: sửa `tests/helpers/v4SavePathsFixedGroups.js` (chỉ `C1: true`).
    - Nghiệm thu: **EXPECTED OUTCOME**: ca `BC-C1` PASS; ba file exit 0.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/v4SavePaths.bugCondition.test.js --environment node --maxWorkers=2 -t "BC-C1"`; rồi chạy ba file không có `-t`.
    - Độ khó: dễ.
    - _Requirements: 2.19_

  - [x] 7.4 Xác nhận test giữ nguyên hành vi vẫn PASS (sau nhóm C1)
    - **Property 2: Preservation** - Hành vi ngoài điều kiện lỗi giữ nguyên
    - **IMPORTANT**: Chạy lại ĐÚNG test của task 2.
    - File: không sửa file nào.
    - Nghiệm thu: **EXPECTED OUTCOME**: PASS (đặc biệt PR-S1, PR-T1).
    - Lệnh verify: như 4.11.
    - Độ khó: dễ.
    - _Requirements: 3.2_

  - [x] 7.5 Script nghiệm thu nhóm C1
    - File: tạo `.cutover/accept-save-paths-c1.mjs`.
    - Bước làm:
      1. `save`: `writeState('c1', { rosterBefore: <GET storage team_roster_v1>, membersBefore: <SELECT id, legacy_member_id, full_name, team_id FROM team_members WHERE snapshot_key='active' ORDER BY id>, teamsBefore: <SELECT id, legacy_team_id FROM teams ...> })`. Admin mở "Tổ đội", bấm Lưu không đổi gì → `PUT .../team_roster_v1` 200; SQL: tập `id` nhân viên và tổ bằng trước. Đổi tên một nhân viên (thêm hậu tố ` ACCEPT`), Lưu → `id` của nhân viên đó không đổi, tên mới trong `team_members`.
      2. `verify`: tải lại → tên mới hiện; SQL: tập `id` bằng `membersBefore`.
      3. `failure`: `abortRoute('**/api/v4/shared-sync/storage/team_roster_v1')`, bấm Lưu → ghi lại câu hiện ra vào `checks` (C1 chưa sửa `handleSave`; câu không phải tiếng Việt thì `ok:true` kèm ghi chú "C2 sửa", không chặn C1).
      4. `cleanup`: PUT lại `rosterBefore`; SQL: tập `id` và `full_name` bằng `membersBefore`.
    - Ghi chú: ở C1, trang Tổ đội vẫn gọi đồng bộ MST cũ, nên PUT `mst_rows_v2`/`mst_history_v1` có thể xuất hiện. Script ghi `guardedPutKeys` và chỉ tính `guardedPuts` cho ba khóa còn lại.
    - Không được: xóa hoặc thêm nhân viên/tổ thật.
    - Nghiệm thu: `node --check` exit 0; chạy thật ở 7.6.
    - Lệnh verify: `node --check .cutover/accept-save-paths-c1.mjs`.
    - Độ khó: trung bình.
    - _Requirements: 2.19, 3.2_

  - [x] 7.6 Checkpoint nhóm C1
    - Ghi chú 2026-11-26 (Devin): CP-10 chạy bằng `.cutover/accept-save-paths-c1-api.mjs` (chỉ gọi API; 7.5 không viết bản Playwright). Khác với mô tả sub-task, có chủ đích: (1) xác minh nghi vấn ghi trước task 7: `getTeamRoster()` ở `src/lib/teamRoster.js` tự gửi roster mặc định lên máy chủ khi cache chưa có dữ liệu (client hiện không nạp `team_roster_v1` lúc mở trang), ghi đè roster thật; đã bỏ lệnh ghi ở đường đọc, kèm test ở `tests/teamRosterStore.test.js` và `tests/store.test.js`. Việc client không nạp roster từ máy chủ lúc mở trang là vấn đề riêng, chưa sửa ở C1; (2) `matchRosterRowIds` ghép nhân viên theo ba lượt (cùng mã và cùng tổ, cùng mã, rồi theo tổ và tên khi dòng cũ chưa có mã) để nhân viên chuyển tổ không lấy mất mã dòng của người cùng mã còn ở tổ cũ; (3) CP-5 chạy `pnpm test:safe:all` vì có sửa client; (4) sửa kèm test chập chờn có sẵn `tests/server-v4/declarationGuardRouting.property.test.js` (so nhầm `migratedMarkerReference` chứa khóa phạm vi, seed -1971857222). Sự cố khi viết script nghiệm thu: bản đầu của bước failure gửi roster bỏ hết nhân viên tổ 1 bằng tài khoản thường vì tưởng sẽ bị 403; máy chủ ở C1 chưa kiểm quyền ghi Tổ đội nên đã nhận, 4 nhân viên stack test bị tạo lại với mã dòng mới. Đã khôi phục đúng 4 mã dòng cũ bằng SQL theo bản chụp (bảng gán MST đang 0 dòng nên không mất liên kết), `COUNTS_RESULT` sau đó khớp mốc; script đã sửa để không bao giờ gửi dữ liệu phá hủy. Máy chủ chưa chặn tài khoản thường ghi Tổ đội: 8.x (KT-14) sửa.
    - Chạy CP-1 đến CP-14, tham số:
      - Test client: `tests/v4SavePaths.bugCondition.test.js tests/v4SavePaths.bugCondition.hooks.test.jsx tests/v4SavePaths.preservation.test.js tests/v4SavePaths.preservation.hooks.test.jsx tests/teamRosterStore.test.js`.
      - Test server: `tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js tests/server-v4/postgresTeamsStoreStableIds.property.test.js tests/server-v4/postgresTeamsRoute.test.js tests/server-v4/sqliteTeamsStore.test.js tests/server-v4/sharedSyncRoutes.test.js tests/server-v4/v4SavePaths.bugCondition.test.js tests/server-v4/v4SavePaths.preservation.test.js`.
      - Typecheck: server. Lint: `pnpm lint`, `pnpm run lint:server-v4`. CP-5: `pnpm test:safe:server` (chỉ sửa server).
      - Migration: không có (`appliedCount: 0`). Script nghiệm thu: `.cutover/accept-save-paths-c1.mjs`. Tên nhóm: `c1`. CP-10: `guardedPuts` của C1 không tính `mst_rows_v2`, `mst_history_v1` (xem 7.5). CP-11: thêm `team_members_id_hash` trước và sau phải bằng nhau.
    - Ensure all tests pass, ask the user if questions arise.
    - Độ khó: dễ (chạy lệnh), lâu.
    - _Requirements: 2.19, 2.29, 2.30, 3.2_

- [x] 8. Nhóm C2 — Đường ghi Gán MST, lịch sử, đồng bộ Tổ đội/Đại lý HQ, sửa 1.20 (`cng-il0`, khóa `mst_rows_v2`, `mst_history_v1`, migration 015)

  - [x] 8.1 Migration 015: cột tên chụp lại, khóa duy nhất, lịch sử không phụ thuộc dòng
    - File: tạo `server-v4/src/migration/files/015_mst_assignments_write_path.ts`; sửa `server-v4/src/migration/files/index.ts`; sửa `tests/server-v4/migrationFiles.test.ts`.
    - Bước làm: theo mẫu 012; `migration015`, `version: 15`, `name: 'mst_assignments_write_path'`; `up`/`down` đúng design C.2 (chú thích bốn ý ở design C.2). `index.ts` thêm `migration015`. Test: loại trừ `'mst_assignments_write_path'` khỏi test trigger `updated_at`; thêm test `version === 15`, `up` chứa `uq_mst_assignments_tax_code_valid_during`, `DROP CONSTRAINT IF EXISTS mst_assignment_events_assignment_id_fkey`, `person_import_name`.
    - Không được: sửa migration 009.
    - Nghiệm thu: test PASS.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: X.group = MST (1.13, 1.18)_
    - _Expected_Behavior: giữ tên ngoài Tổ đội (QĐ-06, KT-08); xóa dòng không mất lịch sử (2.18)_
    - _Preservation: 2.30 — `UPDATE` sao tên đang hiện, GET trả như trước_
    - _Requirements: 2.13, 2.18, 2.30_

  - [x] 8.2 Schema zod cho lô thay đổi gán MST
    - File: tạo `server-v4/src/modules/mst-assignments/mstAssignmentSchemas.ts`; tạo `tests/server-v4/mstAssignmentSchemas.test.js`.
    - Bước làm: chép đúng các schema ở design C.4 (`mstRowSchema`, `mstRowKeySchema`, `mstChangeSchema`, `mstBatchBodySchema`, `mstCompanySyncBodySchema`, `mstHistoryQuerySchema`); export kiểu `MstRow`, `MstChange` (`z.infer`).
    - Không được: thêm luật nghiệp vụ ngoài schema.
    - Nghiệm thu: file dưới 80 dòng.
    - Test:

      | Đầu vào | Kỳ vọng |
      |---|---|
      | `mst:'0101-234 567'` | `'0101234567'` |
      | `mst:'abc'` | lỗi "MST không hợp lệ." |
      | `effective_from:'01/01/2026'` | lỗi "Ngày phải theo dạng yyyy-mm-dd." |
      | `changes:[]` | lỗi "Không có thay đổi để lưu." |
      | `op:'update'` thiếu `expected` | lỗi |
      | `source` thiếu | `'table'` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/mstAssignmentSchemas.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.13, 2.14, 2.26_

  - [x] 8.3 Hàm thuần: kiểm lô, giải tên, trạng thái mặc định, sự kiện lịch sử
    - File: tạo `server-v4/src/modules/mst-assignments/mstAssignmentChanges.ts`; tạo `tests/server-v4/mstAssignmentChanges.test.js`.
    - Bước làm (design C.1, C.4 điểm 1, 3, 4, 5, 7):
      1. `normalizePersonName(name)`: bỏ dấu, chữ thường, gộp khoảng trắng (giống `normalizeName` của `src/lib/teamRoster.js`).
      2. `makeRowKey({ mst, effective_from, effective_to })` = `"<mst>__<from>__<to>"`.
      3. `validateChanges(changes)`: `effective_to` có và nhỏ hơn `effective_from` → lỗi 400 "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu (MST <mst>)."; hai thay đổi cùng khóa đích → 409 `mst_row_conflict`. Lỗi kèm `details` (`index`, `mst`, `effective_from`, `effective_to`). Ngày trong câu hiện `dd/mm/yyyy`, rỗng hiện "không giới hạn".
      4. `planChanges(currentRows, changes)`: áp luật 3, 4 của design C.4 (`create` trùng → 409 `mst_row_conflict`; `update`/`delete` không thấy → 404 `mst_row_not_found`; khác `expected` ở bất kỳ trường nào sau trim → 409 `mst_row_stale`; đổi khóa sang khóa của dòng khác → 409); trả `{ inserts, updates, deletes }`.
      5. `resolveMembers(row, activeMembers)`: so `normalizePersonName`; nhân viên đầu tiên theo thứ tự tổ rồi thứ tự thành viên thắng; trả `{ import_member_id, export_member_id, team_id }` (null khi không khớp) và luôn giữ tên đã nhập.
      6. `defaultStatus(row)`: `status` rỗng → "Đã gán nhân viên" khi có đủ hai người, ngược lại "Chưa gán nhân viên".
      7. `buildHistoryEvents(plan, actor, now)`: trường theo dõi `person_import`, `person_export`, `effective_from`, `effective_to`; dòng mới → `create` mỗi trường có giá trị; sửa cùng khóa → `update` mỗi trường đổi; xóa → `delete` mỗi trường có giá trị; sửa đổi khóa → `delete` theo khóa cũ + `create` theo khóa mới. `payload = { field, from, to, rowKey, mst }`.
      8. Lớp lỗi `MstAssignmentsHttpError(status, code, message, details?)` đặt ở file này (hoặc dùng lớp có sẵn của module nếu có).
    - Không được: gọi DB.
    - Nghiệm thu: file dưới 250 dòng.
    - Test: mỗi luật một ca; thêm ca "sửa đổi khóa" ra đúng 1 nhóm `delete` + 1 nhóm `create`; ngày trong câu lỗi dạng `dd/mm/yyyy`.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/mstAssignmentChanges.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình–khó.
    - _Bug_Condition: X.group = MST, X.op ∈ {saveTable, saveRow, saveAfterImport}_
    - _Expected_Behavior: chỉ dòng đổi bị ghi; dòng người khác vừa lưu không bị ghi đè (KT-06, 2.13); lịch sử đúng (2.18)_
    - _Preservation: 3.11 — khóa dòng, chặn trùng, trạng thái tự đặt_
    - _Requirements: 2.13, 2.14, 2.18, 2.26, 3.11_

  - [x] 8.4 Property test: lịch sử máy chủ trùng `diffMSTRows` cũ
    - **Property 2: Preservation** - Lịch sử gán MST tính ở máy chủ giống hệt cách tính cũ ở client
    - File: tạo `tests/server-v4/mstAssignmentHistoryParity.property.test.js`.
    - Bước làm:
      1. Chép nguyên hàm `diffMSTRows` (và hàm phụ nó cần, ví dụ `makeMSTRowKey`, `toISODate`) từ `git show HEAD:src/lib/mstAssignments.js` vào test làm "đáp án"; chú thích nguồn và commit.
      2. Bộ sinh: bảng trước/sau 0..50 dòng, MST 1..5 giá trị, ngày rỗng hoặc hợp lệ, người phụ trách từ tập nhỏ.
      3. Dựng `changes` từ cặp bảng (theo khóa dòng), chạy `planChanges` + `buildHistoryEvents`; so với `diffMSTRows(prev, next, actor)`: cùng tập `(rowKey, field, from, to, type)` (bỏ qua `id`, `timestamp`).
      4. `numRuns: 100`.
    - Nghiệm thu: PASS; lệch thật → ghi phản ví dụ, báo, không sửa "đáp án".
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/mstAssignmentHistoryParity.property.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Requirements: 2.18, 3.11_

  - [x] 8.5 Store gán MST PostgreSQL: `applyChanges`, `syncCompanyNames`
    - File: tạo `server-v4/src/modules/mst-assignments/mstAssignmentsStore.ts`; tạo `server-v4/src/modules/mst-assignments/postgresMstAssignmentsStore.ts`; tạo `tests/server-v4/postgresMstAssignmentsStore.test.js`.
    - Bước làm (design C.4 điểm 2, 6, 8; C.5):
      1. `mstAssignmentsStore.ts`: interface `MstAssignmentsStore` đúng design C.5; `createUnsupportedMstAssignmentsStore()` ném 501 `persistence_unsupported` "Chế độ lưu dự phòng (SQLite) chưa hỗ trợ lưu gán MST.".
      2. `PostgresMstAssignmentsStore.applyChanges({ changes, actor, now })` trong `withPgTransaction`: `SELECT pg_advisory_xact_lock(hashtext('mst_assignments'))`; đọc MỘT lần các dòng của mọi MST trong lô (`WHERE ma.tax_code = ANY($1)`, phép chiếu như bộ đọc 8.10 + `ma.id`); đọc nhân viên đang hoạt động (câu ở design C.6 bước 2); `planChanges`; `resolveMembers`, `defaultStatus`; ghi theo lô tối đa 4 câu (`INSERT … SELECT FROM unnest(...)`, `UPDATE … FROM unnest(...)`, `DELETE … WHERE id = ANY($1)`, `INSERT INTO mst_assignment_events (assignment_id, tax_code, event_type, payload, actor_username, occurred_at) SELECT … FROM unnest(...)`); `valid_during = daterange(NULLIF(from,'')::date, NULLIF(to,'')::date, '[]')`; `created_by_username`/`updated_by_username` = actor; lỗi `23505` → 409 `mst_row_conflict`. Trả `{ created, updated, deleted, historyCount, rows }` với `rows` = toàn bộ danh sách sau ghi (cùng phép chiếu của bộ đọc), đọc trong cùng giao dịch.
      3. `syncCompanyNames({ items, actor })`: cùng khóa; câu `UPDATE ... FROM unnest($1::text[], $2::text[])` ở design C.4; không ghi lịch sử; trả `{ updated, rows }`.
    - Không được: ghi từng dòng một trong vòng lặp; xóa sự kiện lịch sử; thêm DDL.
    - Nghiệm thu: file store dưới 320 dòng.
    - Test (pool giả có `connect`):

      | Ca | Kỳ vọng |
      |---|---|
      | lô 1 `create` + 1 `update` | `BEGIN`, khóa, `SELECT` dòng (1 lần), `SELECT` nhân viên, `INSERT ... unnest`, `UPDATE ... unnest`, `INSERT INTO mst_assignment_events`, `SELECT` danh sách, `COMMIT` |
      | `update` với `expected` khác giá trị DB | 409 `mst_row_stale`, `ROLLBACK`, không có câu ghi |
      | `create` khóa đã có | 409 `mst_row_conflict` |
      | `delete` khóa không có | 404 `mst_row_not_found` |
      | `23505` từ `INSERT` | 409 `mst_row_conflict` |
      | tên người phụ trách không có trong Tổ đội | `import_member_id` null, `person_import_name` giữ tên |
      | `syncCompanyNames` | 1 câu `UPDATE` có `ma.company_name <> u.company`; không có `INSERT INTO mst_assignment_events` |
      | `createUnsupportedMstAssignmentsStore().applyChanges(...)` | 501 |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresMstAssignmentsStore.test.js tests/server-v4/mstAssignmentChanges.test.js --environment node --maxWorkers=2`.
    - Độ khó: khó.
    - _Bug_Condition: X.group = MST (1.13, 1.14, 1.18)_
    - _Expected_Behavior: 2.13, 2.14, 2.18, 2.29; SQLite → 501 (Property 9)_
    - _Preservation: 3.11, 3.12_
    - _Requirements: 2.13, 2.14, 2.17, 2.18, 2.25, 2.29, 3.11_

  - [x] 8.6 Đồng bộ Tổ đội → gán MST trong cùng giao dịch
    - File: tạo `server-v4/src/modules/mst-assignments/mstRosterSync.ts`; tạo `tests/server-v4/mstRosterSync.test.js`.
    - Bước làm: `export async function syncMstAssignmentsWithRoster(client, { actor, now })` đúng 6 bước ở design C.6 (khóa `mst_assignments` sau khóa `team_roster` của nơi gọi; đọc nhân viên; đọc mọi dòng gán; tính tên/tổ mới theo khóa ngoại rồi theo tên chụp lại; `UPDATE` theo lô; sự kiện `update` cho `person_import`/`person_export` đổi; trả `{ status:'synced', updatedRows, historyCount }`). Dùng `normalizePersonName`, `buildHistoryEvents` hoặc hàm con của 8.3.
    - Không được: mở giao dịch riêng (nhận `client` của nơi gọi); xóa dòng gán.
    - Nghiệm thu: file dưới 200 dòng.
    - Test (client giả):

      | Ca | Kỳ vọng |
      |---|---|
      | nhân viên `m1` đổi tên "Phương" → "Phương A" | dòng có `import_member_id = m1` nhận `person_import_name = 'Phương A'`; 1 sự kiện `update` `person_import` |
      | nhân viên chuyển tổ | `team_id`, `team_name` đổi theo tổ của người phụ trách nhập |
      | nhân viên bị xóa (khóa ngoại null) | tên chụp lại giữ nguyên, không có sự kiện |
      | tên chụp lại khớp nhân viên mới (chưa có khóa ngoại) | gắn khóa ngoại, tên theo `full_name` |
      | không có gì đổi | không có câu `UPDATE`; `updatedRows = 0` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/mstRosterSync.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình–khó.
    - _Bug_Condition: X.op = syncFromTeamRoster (1.16)_
    - _Expected_Behavior: đồng bộ trong cùng thao tác lưu Tổ đội (QĐ-05, 2.16, 2.19)_
    - _Preservation: luật của `applyTeamRosterToMST` (`src/lib/teamRoster.js:248-330`)_
    - _Requirements: 2.16, 2.18, 2.19_

  - [x] 8.7 `TeamsStore.writeRosterWithSync` (PostgreSQL)
    - File: sửa `server-v4/src/modules/teams/teamsStore.ts`; sửa `server-v4/src/modules/teams/postgresTeamsStore.ts`; sửa `tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js`.
    - Bước làm: interface thêm `writeRosterWithSync(roster, options?)` (chữ ký design C.3). Postgres: tách thân `writeRoster` của 7.1 thành `writeRosterWithSync`; sau bước 7 gọi `syncMstAssignmentsWithRoster(client, { actor: options?.actor ?? 'system', now })` trong cùng giao dịch; trả `{ roster, mstSync }`. `writeRoster(roster)` = `(await this.writeRosterWithSync(roster, { actor: 'system' })).roster`.
    - Không được: đổi thứ tự khóa (`team_roster` rồi `mst_assignments`).
    - Nghiệm thu: test 7.1 và 7.2 vẫn PASS (cập nhật chuỗi SQL kỳ vọng thêm bước đồng bộ, có chú thích).
    - Test: thứ tự câu có thêm `pg_advisory_xact_lock(hashtext('mst_assignments'))` trước `COMMIT`; lỗi trong đồng bộ → `ROLLBACK` (Tổ đội cũng không lưu); `writeRoster` trả roster như cũ.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js tests/server-v4/postgresTeamsStoreStableIds.property.test.js tests/server-v4/mstRosterSync.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.op = syncFromTeamRoster (1.16)_
    - _Expected_Behavior: 2.16, 2.19, 2.29_
    - _Preservation: 3.2_
    - _Requirements: 2.16, 2.19, 2.29, 3.2_

  - [x] 8.8 `writeRosterWithSync` cho SQLite và noop
    - File: sửa `server-v4/src/modules/teams/sqliteTeamsStore.ts`; sửa `server-v4/src/modules/teams/noopTeamsStore.ts`; sửa `tests/server-v4/sqliteTeamsStore.test.js`.
    - Bước làm: SQLite `writeRosterWithSync` gọi ghi roster như cũ, trả `mstSync: { status:'unsupported', updatedRows:0, historyCount:0 }`; noop ném lỗi như hàm khác.
    - Nghiệm thu: test SQLite cũ PASS.
    - Test: SQLite `writeRosterWithSync(roster)` → `roster` lưu được, `mstSync.status === 'unsupported'`.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/sqliteTeamsStore.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: X.runtime = V4_SQLITE_
    - _Expected_Behavior: báo rõ chưa đồng bộ, không thành công giả (2.25)_
    - _Preservation: 3.2, 3.15_
    - _Requirements: 2.25, 3.2, 3.15_

  - [x] 8.9 `TeamsService.replaceRoster` dùng `writeRosterWithSync`
    - File: sửa `server-v4/src/modules/teams/teamsService.ts`; sửa `tests/server-v4/postgresTeamsRoute.test.js`.
    - Bước làm: `replaceRoster` gọi `store.writeRosterWithSync(roster, { actor: actor.username })` và trả `.roster` (phản hồi `/api/v4/teams` giữ nguyên). Cập nhật store giả trong test route (thêm `writeRosterWithSync`).
    - Không được: đổi phản hồi `/api/v4/teams`.
    - Nghiệm thu: test route PASS.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresTeamsRoute.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.16, 3.2_

  - [x] 8.10 Bộ đọc gán MST: sửa lệch ngày, rơi về tên chụp lại, đọc lịch sử
    - File: sửa `server-v4/src/modules/mst-assignments/mstAssignmentAsyncReader.ts`; sửa `server-v4/src/modules/mst-assignments/postgresMstAssignmentAsyncReader.ts`; sửa `tests/server-v4/postgresMstAssignmentAsyncReader.test.js`.
    - Bước làm (design C.1 "Đọc ra"):
      1. `READ_MST_ASSIGNMENTS_SQL` = đúng câu ở design C.1 (`upper(ma.valid_during) - 1`, `COALESCE` về cột tên).
      2. Interface `MstAssignmentAsyncReader`: thêm `readHistoryEntries?(limit?: number): Promise<unknown[]>` (TÙY CHỌN, để bộ đọc snapshot SQLite/noop không phải sửa; nơi gọi coi thiếu hàm là `[]`).
      3. Postgres `readHistoryEntries(limit = 500)`: câu đọc `mst_assignment_events` ở design C.1, ánh xạ sang `{ id: 'mst-evt-' + id, mst: tax_code, field: payload.field, from: payload.from, to: payload.to, actor: actor_username, timestamp: <ISO>, rowKey: payload.rowKey, type: event_type }`; lỗi → `console.error` và `[]`.
      4. `catch` của `readMstAssignmentRows`: thêm `console.error`.
    - Không được: đổi tên trường đọc ra (3.1).
    - Nghiệm thu: PR-S5 PASS không sửa.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | câu SQL | chứa `upper(ma.valid_during) - 1` và `ma.person_import_name` |
      | `readHistoryEntries()` với 1 dòng sự kiện | đúng dạng trên, `timestamp` ISO |
      | `limit` mặc định | tham số `[500]` |
      | pool ném lỗi ở `readHistoryEntries` | `[]` và `console.error` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresMstAssignmentAsyncReader.test.js tests/server-v4/v4SavePaths.preservation.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ–trung bình.
    - _Bug_Condition: đọc lại gán MST và lịch sử sau khi tải lại (1.18, KT-07)_
    - _Expected_Behavior: 2.13, 2.18, 2.28_
    - _Preservation: 3.1, 3.12; Property 7_
    - _Requirements: 2.13, 2.18, 2.28, 3.1_

  - [x] 8.11 Service và controller gán MST: `applyChanges`, `syncCompanyNames`, `listHistory`
    - File: sửa `server-v4/src/modules/mst-assignments/mstAssignmentsService.ts`; sửa `server-v4/src/modules/mst-assignments/MstAssignmentsController.ts`; tạo `tests/server-v4/mstAssignmentsService.test.js`.
    - Bước làm: service nhận thêm `store?: MstAssignmentsStore`, `authStore?` (giữ tham số cũ); `requireManage(actor)` giống `HqAgenciesService.requireManage` (`mstEdit` hoặc `accountManage`; thiếu đăng nhập 401 "Bạn cần đăng nhập để thao tác gán MST.", thiếu quyền 403 "Bạn không có quyền cập nhật gán MST."); `applyChanges(actor, body)` (parse `mstBatchBodySchema`, `validateChanges`, `store.applyChanges`); `syncCompanyNames(actor, body)`; `listHistory(actor, query)` (đã đăng nhập; đọc `reader.readHistoryEntries`, lọc theo `mst` nếu có). Controller: ba hàm HTTP; lỗi `MstAssignmentsHttpError` → `{ ok:false, error:{ code, message, details } }`; zod → 400 qua `firstZodIssueMessage(error, 'Dữ liệu gán MST không hợp lệ.')`.
    - Không được: đổi `GET /`, `GET /resolve`.
    - Nghiệm thu: service tăng dưới 120 dòng.
    - Test (store và reader giả):

      | Ca | Kỳ vọng |
      |---|---|
      | staff `applyChanges` | 403 "Bạn không có quyền cập nhật gán MST." |
      | không đăng nhập | 401 |
      | lead `applyChanges` hợp lệ | gọi `store.applyChanges` với `actor:'<lead>'` |
      | `effective_to < effective_from` | 400 câu ngày |
      | `listHistory({ mst:'0101234567' })` | chỉ mục của MST đó |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/mstAssignmentsService.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.group = MST_
    - _Expected_Behavior: 2.13, 2.14, 2.17, 2.18, 2.31_
    - _Preservation: GET hiện có_
    - _Requirements: 2.13, 2.14, 2.17, 2.18, 2.26, 2.31_

  - [x] 8.12 Route và catalog gán MST
    - File: sửa `server-v4/src/modules/mst-assignments/mstAssignmentsRoutes.ts`; sửa `server-v4/src/modules/mst-assignments/mst-assignments.module.ts`; sửa `tests/server-v4/postgresMstAssignmentsRoute.test.js`.
    - Bước làm: `buildMstAssignmentsRouter(domainModule, reader, store?, authStore?)`; `store` thiếu → `createUnsupportedMstAssignmentsStore()`; thêm `GET /history`, `POST /batch`, `POST /company-sync` (khai báo trước route có tham số). `module.ts`: thay hai route giữ chỗ `POST /` và `PATCH /:assignmentId` bằng `POST /batch`, `POST /company-sync`; giữ `GET /history`.
    - Không được: sửa `build-v4-app.ts` ở sub-task này (8.13 làm).
    - Nghiệm thu: `appShell`, `v4RolloutStatus`, `moduleCatalog` PASS.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | `POST /batch` admin hợp lệ | 200 `{ ok:true, data:{ created, updated, deleted, historyCount, rows } }` |
      | `POST /batch` staff | 403 |
      | `POST /batch` `changes:[]` | 400 "Không có thay đổi để lưu." |
      | store trả 404/409 | mã và câu đúng bảng C.4, có `details` |
      | `POST /company-sync` | 200 `{ updated, rows }` |
      | `GET /history?mst=...` | 200 danh sách |
      | không có store | `POST /batch` 501 |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresMstAssignmentsRoute.test.js tests/server-v4/appShell.test.js tests/server-v4/v4RolloutStatus.test.js tests/server-v4/moduleCatalog.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Requirements: 2.13, 2.14, 2.17, 2.18, 2.25, 2.26, 2.31_

  - [x] 8.13 Nối store gán MST vào `RuntimePersistence` và app; giới hạn 8 MB cho `/batch`
    - File: sửa `server-v4/src/persistence/runtimePersistence.ts`; sửa `server-v4/src/app/build-v4-app.ts`; sửa `server-v4/src/app/largeBodyParser.ts`.
    - Bước làm: `RuntimePersistence` thêm `mstAssignmentsStore: MstAssignmentsStore` (PostgreSQL `new PostgresMstAssignmentsStore(pool)`, SQLite `createUnsupportedMstAssignmentsStore()`; các chỗ TS khác dựng `RuntimePersistence` thêm bản unsupported); `build-v4-app.ts` truyền `persistence.mstAssignmentsStore`, `persistence.authStore` cho `buildMstAssignmentsRouter`; `largeBodyParser.ts` thêm `'/api/v4/mst-assignments/batch'` vào `FILE_IMPORT_BODY_PATHS`.
    - Không được: đổi thứ tự mount khác.
    - Nghiệm thu: test route và app PASS.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/postgresMstAssignmentsRoute.test.js tests/server-v4/appShell.test.js --environment node --maxWorkers=2`; `pnpm exec eslint server-v4/src/persistence/runtimePersistence.ts server-v4/src/app/build-v4-app.ts server-v4/src/app/largeBodyParser.ts`.
    - Độ khó: dễ.
    - _Requirements: 2.13, 2.25_

  - [x] 8.14 Shared-sync: lưu Tổ đội kèm đồng bộ MST và kiểm quyền; đọc lịch sử MST
    - File: sửa `server-v4/src/app/shared-sync/sharedSyncStorage.ts`; sửa `server-v4/src/app/shared-sync/sharedSyncRoutes.ts`; sửa `tests/server-v4/sharedSyncRoutes.test.js`; sửa `tests/server-v4/sharedSyncStorageWriteGuard.test.js`.
    - Bước làm (design C.6 "Đường shared-sync"):
      1. `writeSharedSyncEntry(persistence, key, value, actor?)` → `{ value, meta? } | undefined`; nhánh `team_roster_v1` gọi `persistence.teamsStore.writeRosterWithSync(roster, { actor: actor?.username ?? 'system' })`, trả `{ value: roster, meta: { mstSync } }`. `writeSharedSyncValue` giữ chữ ký, gọi `writeSharedSyncEntry` và trả `.value`.
      2. Nhánh đọc `mst_history_v1`: `persistence.mstAssignmentsReader.readHistoryEntries ? await ...readHistoryEntries(500) : []`.
      3. Route PUT `/storage/:key`: dùng `user` của `requireSharedSyncUser`; `team_roster_v1` mà user thiếu `teamsEdit` và `accountManage` → 403 `forbidden` "Bạn không có quyền quản lý tổ đội." (KT-14); phản hồi gộp `meta.mstSync`.
      4. Guard test: thêm `'mst_rows_v2'`, `'mst_history_v1'` vào `it.each`.
    - Không được: thêm nhánh ghi `mst_rows_v2`/`mst_history_v1`; sửa `legacyCompatShared.ts` (bead riêng ở task 11.1).
    - Nghiệm thu: PR-S1 PASS (persistence giả đã có cả hai hàm).
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | PUT `team_roster_v1` admin | 200, có `meta.mstSync.status` |
      | PUT `team_roster_v1` staff | 403 "Bạn không có quyền quản lý tổ đội." |
      | PUT `kpi_command_center_pins_v1` staff | như cũ (3.2) |
      | GET `mst_history_v1`, reader có `readHistoryEntries` | mục từ reader |
      | GET `mst_history_v1`, reader không có hàm | `[]` |
      | PUT `mst_rows_v2`, `mst_history_v1` | 404 (giữ) |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/sharedSyncRoutes.test.js tests/server-v4/sharedSyncStorageWriteGuard.test.js tests/server-v4/v4SavePaths.preservation.test.js --environment node --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.op = syncFromTeamRoster (1.16, 1.18)_
    - _Expected_Behavior: 2.16, 2.18, 2.28, 2.31_
    - _Preservation: 3.1, 3.2, 3.3_
    - _Requirements: 2.16, 2.18, 2.28, 2.31, 3.1, 3.2, 3.3_

  - [x] 8.15 Client: API gán MST
    - File: tạo `src/lib/mstAssignmentsApi.js`; tạo `tests/mstAssignmentsApi.test.js`.
    - Bước làm: `createMstAssignmentsApi({ request = requestV4Json } = {})` → `saveMstChanges({ changes, source, detail })` → `POST /api/v4/mst-assignments/batch`; `syncMstCompanyNames(items)` → `POST /api/v4/mst-assignments/company-sync` với `{ items }`.
    - Nghiệm thu: file dưới 50 dòng.
    - Test: hai ca kiểm method/URL/body.
    - Lệnh verify: `pnpm exec vitest run tests/mstAssignmentsApi.test.js --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.13, 2.17_

  - [x] 8.16 Client store gán MST: gửi lô thay đổi, bỏ ghi shared-sync
    - File: sửa `src/lib/mstAssignments.js`; sửa `tests/mstAssignmentsStore.test.js`.
    - Bước làm (design C.7 `src/lib/mstAssignments.js`):
      1. Tham số `createMSTAssignmentStore`: bỏ `setItem`, `removeItem`, `legacyMstKey`; thêm `mstApi`, `updateCachedItem`, `refreshSharedKeys`.
      2. Xóa `migrateLegacyMSTRows`, `ensureLegacyMSTMigrated`, `appendMSTHistoryEntries`, `diffMSTRows` và mọi lời gọi.
      3. Thêm và export hàm thuần `buildMstChanges(baselineRows, nextRows)` đúng mô tả design C.7.
      4. `upsertMSTRows(rows, { actor, detail, baseline, source = 'table' })`: `baseline` mặc định `getMSTMap()`; không đổi → `{ ok:true, changed:0 }` không gọi API; có → `mstApi.saveMstChanges`; thành công → `updateCachedItem(MST_KEY, data.rows)`, rồi `await refreshSharedKeys([MST_HISTORY_KEY])` trong `try` (lỗi chỉ `console.warn`); trả `{ ok:true, changed, rows: data.rows }`.
      5. `saveMSTRow(row, { originalKey, actor, detail })`: giữ kiểm tra client (`invalid`, `not-found`, `conflict`, `no-change`); gửi 1 thay đổi (`update` với `key` gốc và `expected` = dòng gốc trong cache, hoặc `create`); ánh xạ lỗi: `mst_row_conflict` → `{ ok:false, reason:'conflict' }`, `mst_row_not_found` → `'not-found'`, `mst_row_stale` → `'stale'`, `invalid_request` → `'invalid'`, khác → ném; thành công → cập nhật cache như trên, trả `{ ok:true, row, key, previousKey }`.
    - Không được: gọi `setItem`/`removeItem`; ghi cache trước API.
    - Nghiệm thu: grep `setItem(mstKey`, `setItem(mstHistoryKey`, `removeItem(legacyMstKey` trong `src/` không còn; file ngắn đi.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | `buildMstChanges` thêm/xóa/sửa 1 dòng | 3 thay đổi đúng `op`, `update`/`delete` có `expected` |
      | `buildMstChanges` không đổi | `[]` |
      | `upsertMSTRows` không đổi | API không được gọi |
      | `upsertMSTRows` thành công | cache = `data.rows`; `refreshSharedKeys(['mst_history_v1'])` được gọi |
      | `upsertMSTRows` API lỗi | ném; cache không đổi |
      | `saveMSTRow` máy chủ 409 `mst_row_stale` | `{ ok:false, reason:'stale' }` |
      | `saveMSTRow` không đổi | `reason:'no-change'`, API không được gọi |
      | `upsertMSTRows` với `baseline` cũ thiếu dòng người khác vừa thêm | dòng đó không vào thay đổi `delete` |
    - Lệnh verify: `pnpm exec vitest run tests/mstAssignmentsStore.test.js tests/v4SavePaths.preservation.test.js --maxWorkers=2`.
    - Độ khó: trung bình–khó.
    - _Bug_Condition: X.op ∈ {saveTable, saveRow, saveAfterImport} (1.13, 1.14, 1.24)_
    - _Expected_Behavior: 2.13, 2.14, 2.24, 2.27_
    - _Preservation: 3.8, 3.11, 3.12_
    - _Requirements: 2.13, 2.14, 2.24, 2.27, 3.8, 3.11, 3.12_

  - [x] 8.17 Property test: lô thay đổi gán MST chỉ chứa dòng thật sự đổi
    - **Property 1: Expected Behavior** - Áp `buildMstChanges(baseline, next)` lên `baseline` ra đúng `next`; dòng không đổi không bị gửi
    - File: tạo `tests/mstAssignmentChanges.property.test.js`.
    - Bước làm: bộ sinh bảng 0..50 dòng (khóa không trùng), `next` = biến đổi ngẫu nhiên; hàm `applyChanges(baseline, changes)` trong test (theo nghĩa `create`/`update`/`delete`); khẳng định `applyChanges(baseline, buildMstChanges(baseline, next))` bằng `next` (so theo khóa); mọi thay đổi có `expected` bằng đúng dòng baseline; không có thay đổi cho dòng giống hệt. `numRuns: 100`.
    - Nghiệm thu: PASS.
    - Lệnh verify: `pnpm exec vitest run tests/mstAssignmentChanges.property.test.js --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Requirements: 2.13_

  - [x] 8.18 `hqAgencies.js`: đồng bộ tên công ty qua endpoint riêng, chạy đủ bước, báo bước lỗi
    - File: sửa `src/lib/hqAgencies.js`; sửa `tests/hqAgenciesStore.test.js`.
    - Bước làm (design C.7 `src/lib/hqAgencies.js`):
      1. Tham số `upsertMSTRows` đổi thành `syncMstCompanyNames(items) → Promise<{ updated, rows }>`.
      2. Tách phần cập nhật Đại lý HQ trên tờ khai (khoảng dòng 272–301) thành `syncDeclarationsWithAgencies(finalByMst)` và export trong store (PATCH theo lô 200, giữ 3.13).
      3. `upsertHQAgencies` (trang Đại lý HQ): giữ phần lưu Đại lý HQ (POST/DELETE như cũ); sau đó chạy LẦN LƯỢT và đều chạy dù bước trước lỗi: (a) `syncMstCompanyNames` cho MST có tên công ty khác gán MST; (b) `syncDeclarationsWithAgencies`. Có bước lỗi → ném `HqSaveStepError` (export lớp mới) `{ agenciesSaved: true, failedSteps: [{ step: 'mst-company' | 'declarations', message }] }`.
      4. Export `formatHqSaveStepError(error)` → "Đã lưu Đại lý HQ. Chưa cập nhật được: <tên công ty ở Gán MST | Đại lý HQ trên tờ khai> (<lý do>). Vui lòng thử lại.".
    - Không được: gọi lại lưu MST từ luồng Đại lý HQ; đổi cách xóa trên trang Đại lý HQ (3.13).
    - Nghiệm thu: PR-C4 PASS không sửa.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | đổi tên công ty 1 MST | `syncMstCompanyNames` gọi 1 lần với MST đó; không gọi hàm lưu MST |
      | `syncMstCompanyNames` lỗi | `syncDeclarationsWithAgencies` vẫn chạy; ném `HqSaveStepError` có `failedSteps[0].step === 'mst-company'` |
      | cả hai lỗi | `failedSteps.length === 2` |
      | `formatHqSaveStepError` | đúng câu trên |
      | PATCH tờ khai 450 dòng | 3 lô (200, 200, 50) |
    - Lệnh verify: `pnpm exec vitest run tests/hqAgenciesStore.test.js tests/v4SavePaths.preservation.test.js --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.op = syncCompanyFromHq (1.17, 1.20)_
    - _Expected_Behavior: 2.17, 2.20; báo rõ bước lỗi (2.26)_
    - _Preservation: 3.13_
    - _Requirements: 2.17, 2.20, 2.26, 3.13_

  - [x] 8.19 Luồng lưu bảng MST kèm Đại lý HQ (`mstSaveFlow.js`)
    - File: tạo `src/lib/mstSaveFlow.js`; tạo `tests/mstSaveFlow.test.js`.
    - Bước làm (design C.7 `mstSaveFlow.js`): `createMstSaveFlow({ mstStore, hqStore, declarationsWriteApi, getHQAgencies, parseAgencyList, formatAgencyList, updateCachedItem, hqKey })` → `saveMstTable(rows, { actor, detail, baseline })` (5 bước ở design: lỗi MST ném luôn; chỉ MST có Đại lý HQ khác mới `upsertHqAgency`; không bao giờ `deleteHqAgency`; cache `hq_agencies_v1` chỉ cho MST lưu được; `hqStore.syncDeclarationsWithAgencies(changedByMst)`; không gọi `upsertHQAgencies`, không gọi lại lưu MST) và `saveMstRowWithAgency(row, { originalKey, actor, detail })` (kết quả `saveMSTRow` + `{ hq }`). Trả `{ mst:{ changed }, hq:{ saved: string[], failed: [{ mst, message }] } }`.
    - Không được: gọi `deleteHqAgency`; xóa Đại lý HQ của MST không có trong bảng.
    - Nghiệm thu: file dưới 170 dòng.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | HQ 5 MST, bảng 2 MST không đổi Đại lý | 0 `upsertHqAgency`, 0 `deleteHqAgency` |
      | bảng 2 MST, 1 MST đổi Đại lý | 1 `upsertHqAgency` cho đúng MST đó |
      | `upsertHqAgency` lỗi cho 1 MST | `hq.failed` có MST đó và câu lỗi; `mst.changed` vẫn đúng |
      | lưu MST lỗi | ném; không gọi bước HQ |
      | `saveMstRowWithAgency` `no-change` | không gọi HQ |
    - Lệnh verify: `pnpm exec vitest run tests/mstSaveFlow.test.js --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: isHqReplaceBug(S) (1.15, 1.20)_
    - _Expected_Behavior: 2.15, 2.20 (KT-10)_
    - _Preservation: 3.13_
    - _Requirements: 2.15, 2.20, 3.13_

  - [x] 8.20 Property test: lưu gán MST chỉ đụng Đại lý HQ của MST đổi
    - **Property 6: Bug Condition** - Lưu gán MST chỉ đụng Đại lý HQ của MST đổi
    - File: tạo `tests/mstSaveFlow.hq.property.test.js`.
    - Bước làm: bộ sinh danh mục HQ H (0..30 MST) và bảng MST S (tập con hoặc chồng lấn H, có/không cột Đại lý HQ); `createMstSaveFlow` với store giả; khẳng định: 0 lời gọi `deleteHqAgency`; tập MST được `upsertHqAgency` = tập MST có Đại lý HQ đổi; `mstStore.upsertMSTRows` gọi đúng 1 lần (một vòng); Đại lý HQ của MST không đổi giữ nguyên trong cache. `numRuns: 100`.
    - Nghiệm thu: PASS.
    - Lệnh verify: `pnpm exec vitest run tests/mstSaveFlow.hq.property.test.js --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Requirements: 2.15, 2.20_

  - [x] 8.21 Client lưu Tổ đội không ghi cache trước; nhận `mstSync`
    - File: sửa `src/lib/storageClient.js`; sửa `src/lib/teamRoster.js`; sửa `tests/teamRosterStore.test.js`; sửa `tests/storageClient.test.js`.
    - Bước làm: `storageClient.js` thêm `putSharedStorageItem(key, value) → Promise<{ value, meta }>` (cùng URL và cách gửi với `setItem`, KHÔNG ghi cache trước; đọc JSON; lỗi ném `V4WriteError` qua `requestV4Json` hoặc cùng bảng câu). `setItem` không đổi. `teamRoster.js`: thêm `saveTeamRoster(next, { actor, detail }) → { roster, mstSync }` dùng tham số `writeRemote` (mặc định `putSharedStorageItem`); thành công mới `updateCachedItem(TEAM_KEY, roster)`; `setTeamRoster` gọi `saveTeamRoster` và trả `.roster`.
    - Không được: đổi URL hoặc khóa `team_roster_v1`.
    - Nghiệm thu: PR-T1 PASS không sửa.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | `putSharedStorageItem` 200 có `meta` | trả `{ value, meta }`; cache chưa đổi |
      | `putSharedStorageItem` 403 | ném câu "Bạn không có quyền quản lý tổ đội." |
      | `saveTeamRoster` thành công | cache = roster máy chủ; trả `mstSync` |
      | `saveTeamRoster` lỗi | cache không đổi |
    - Lệnh verify: `pnpm exec vitest run tests/storageClient.test.js tests/teamRosterStore.test.js tests/v4SavePaths.preservation.test.js --maxWorkers=2`.
    - Độ khó: dễ–trung bình.
    - _Bug_Condition: lưu Tổ đội kéo theo MST (1.16, 1.24)_
    - _Expected_Behavior: 2.16, 2.24_
    - _Preservation: 3.2_
    - _Requirements: 2.16, 2.24, 3.2_

  - [x] 8.22 Nối dây nhóm C trong `storeRuntime.js`
    - File: sửa `src/lib/storeRuntime.js`; sửa `tests/hqIntegration.test.js`; sửa `tests/automation.flows.test.js`.
    - Bước làm (design C.7 `src/lib/storeRuntime.js`): `createMSTAssignmentStore({ getItem, updateCachedItem, refreshSharedKeys, mstApi: createMstAssignmentsApi(), ... })` không còn `setItem`/`removeItem`; `createHQAgencyStore({ ..., syncMstCompanyNames: async (items) => { const data = await mstApi.syncMstCompanyNames(items); updateCachedItem(MST_KEY, data.rows); return data; } })`; `createTeamRosterStore({ ..., writeRemote: putSharedStorageItem, updateCachedItem })`; export `upsertMSTRows`, `saveMSTRow` gọi `mstSaveFlow.saveMstTable` / `saveMstRowWithAgency` (thay hai wrapper khoảng dòng 948–973); export `saveTeamRoster`; xóa hằng `LEGACY_MST_KEY`. Không tăng dòng ròng (file phải ngắn đi).
    - Không được: đổi tên export cũ.
    - Nghiệm thu: `(Get-Content src/lib/storeRuntime.js).Count` nhỏ hơn trước sub-task; grep `LEGACY_MST_KEY` không còn.
    - Test: `tests/hqIntegration.test.js` và ca MST/Tổ đội của `tests/automation.flows.test.js` sửa theo luồng mới (giả `fetch`), giữ ý nghĩa kiểm cũ.
    - Lệnh verify: `pnpm exec vitest run tests/hqIntegration.test.js tests/automation.flows.test.js tests/store.test.js tests/mstSaveFlow.test.js --maxWorkers=2`.
    - Độ khó: trung bình–khó.
    - _Bug_Condition: X.group = MST (1.13–1.17, 1.20)_
    - _Expected_Behavior: 2.13–2.17, 2.20, 2.27_
    - _Preservation: 3.11, 3.13_
    - _Requirements: 2.13, 2.15, 2.16, 2.17, 2.20, 2.27, 3.11, 3.13_

  - [x] 8.23 Hook lưu bảng Gán MST (kể cả sau import Excel)
    - File: sửa `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js`; sửa `src/components/MSTAssignment.tsx`; sửa `tests/useMSTAssignmentImportSaveWorkspace.test.jsx`.
    - Bước làm (design C.8 hàng 1–2): hook nhận `originalRows`; `onSave`: `const result = await persistRows(rows, { actor, detail, baseline: originalRows })`; lỗi → `alertFn('Lưu thất bại: ' + error.message)`, bảng giữ; `result.hq.failed` có phần tử → nạp lại bảng từ cache, `alertFn('Đã lưu gán MST. Chưa lưu được Đại lý HQ cho ' + n + ' MST: <mst – lý do; ...>. Vui lòng thử lại.')`, không có "Lưu thành công!"; cả hai được → nạp lại, "Lưu thành công!"; `refreshHistory()` sau khi lưu xong. `MSTAssignment.tsx` (quanh dòng 253): truyền `originalRows`. Giữ bước hỏi "Vẫn lưu"/"Hủy" khi có MST nghi sai (3.11).
    - Không được: đổi luồng đọc Excel, xem trước, đánh dấu dòng mới import.
    - Nghiệm thu: không còn `persistRows(` thiếu `await`.
    - Test:

      | Ca | Kỳ vọng |
      |---|---|
      | lưu được cả hai | "Lưu thành công!" sau khi promise xong |
      | MST lỗi 403 | "Lưu thất bại: Bạn không có quyền cập nhật gán MST."; bảng giữ |
      | HQ lỗi 1 MST | câu "Đã lưu gán MST. Chưa lưu được Đại lý HQ cho 1 MST: ..."; không có "Lưu thành công!" |
      | `persistRows` nhận `baseline` | bằng `originalRows` |
      | MST nghi sai, người dùng bấm Hủy | `persistRows` không được gọi |
    - Lệnh verify: `pnpm exec vitest run tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/v4SavePaths.preservation.hooks.test.jsx --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.op ∈ {saveTable, saveAfterImport} (1.13, 1.15)_
    - _Expected_Behavior: 2.13, 2.15_
    - _Preservation: 3.8, 3.11_
    - _Requirements: 2.13, 2.15, 2.26, 3.8, 3.11_

  - [x] 8.24 Hook lưu từng dòng Gán MST
    - File: sửa `src/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js`; sửa `tests/useMSTAssignmentRowCommitWorkspace.test.jsx`.
    - Bước làm (design C.8 hàng 3): `commitRow` thành `async`; `const result = await saveMSTRow(...)`; thêm nhánh `reason === 'stale'` → "Dòng này đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại."; lỗi ném → `alertFn(error.message)`; `result.hq?.failed?.length` → thêm câu "Chưa lưu được Đại lý HQ: <lý do>." sau câu thành công. Các câu cũ giữ nguyên.
    - Không được: đổi các câu `conflict`, `invalid`, `not-found`, `no-change`.
    - Nghiệm thu: không còn `saveMSTRow(` thiếu `await`.
    - Test:

      | `saveMSTRow` trả | Câu |
      |---|---|
      | `{ ok:true, ... }` | "Đã lưu thay đổi cho dòng này." |
      | `{ ok:false, reason:'conflict' }` | "MST và ngày áp dụng trùng với dòng khác. Vui lòng đổi ngày áp dụng hoặc kiểm tra dữ liệu hiện có." |
      | `{ ok:false, reason:'stale' }` | "Dòng này đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại." |
      | ném `V4WriteError(0, ...)` | "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại." |
      | `{ ok:true, hq:{ failed:[{ mst, message:'x' }] } }` | câu thành công + "Chưa lưu được Đại lý HQ: x." |
    - Lệnh verify: `pnpm exec vitest run tests/useMSTAssignmentRowCommitWorkspace.test.jsx tests/v4SavePaths.preservation.hooks.test.jsx --maxWorkers=2`.
    - Độ khó: dễ–trung bình.
    - _Bug_Condition: X.op = saveRow (1.14)_
    - _Expected_Behavior: 2.14, 2.15_
    - _Preservation: 3.8_
    - _Requirements: 2.14, 2.15, 2.26, 3.8_

  - [x] 8.25 Trang Tổ đội: lưu một lần, máy chủ đồng bộ MST
    - File: tạo `src/components/team-manager/teamRosterSaveFlow.js`; sửa `src/components/TeamManager.tsx`; tạo `tests/teamRosterSaveFlow.test.js`.
    - Bước làm (design C.8 hàng TeamManager; tách logic ra hàm thuần để test được vì `TeamManager.tsx` chưa có test component):
      1. `export async function runTeamRosterSave({ roster, actor, detail, saveTeamRoster, refreshSharedKeys, getMSTMap, t })` → `{ message, mstRows }`: `const { roster: saved, mstSync } = await saveTeamRoster(roster, { actor, detail })`; rồi `try { await refreshSharedKeys(['mst_rows_v2','mst_history_v1']) } catch → message "Đã lưu Tổ đội và gán MST nhưng chưa tải lại được danh sách gán MST. Vui lòng tải lại trang."`; `mstRows = getMSTMap()`; message: `mstSync.updatedRows > 0` → `t('team.saveSyncSuccess')`; `mstSync.status === 'unsupported'` → "Đã lưu Tổ đội. Chế độ lưu dự phòng chưa đồng bộ gán MST."; còn lại → `t('team.saveSuccess')`. Lỗi lưu ném lên.
      2. `TeamManager.tsx` `handleSave` (khoảng dòng 539–575): gọi `runTeamRosterSave`; bỏ `applyTeamRosterToMST` + `upsertMSTRows`; `setMstRows(mstRows)`; `alert(message)`; lỗi → `alert(error.message)`, roster đang sửa giữ. Import `saveTeamRoster`, `refreshSharedKeys` từ nơi `TeamManager` đang import store. Không tăng số dòng file.
    - Không được: đổi giao diện Tổ đội; dùng emoji.
    - Nghiệm thu: grep `upsertMSTRows` trong `TeamManager.tsx` không còn; `(Get-Content src/components/TeamManager.tsx).Count` ≤ trước.
    - Test (`tests/teamRosterSaveFlow.test.js`):

      | Ca | Kỳ vọng |
      |---|---|
      | `mstSync.updatedRows = 2` | message = `t('team.saveSyncSuccess')` |
      | `mstSync.status = 'unsupported'` | "Đã lưu Tổ đội. Chế độ lưu dự phòng chưa đồng bộ gán MST." |
      | `refreshSharedKeys` lỗi | message tải lại lỗi; không ném |
      | `saveTeamRoster` ném 403 | ném lại câu "Bạn không có quyền quản lý tổ đội." |
    - Lệnh verify: `pnpm exec vitest run tests/teamRosterSaveFlow.test.js tests/teamManagerMemberPanel.test.jsx tests/teamManagerToolbar.test.jsx --maxWorkers=2`.
    - Độ khó: trung bình.
    - _Bug_Condition: X.op = syncFromTeamRoster (1.16)_
    - _Expected_Behavior: 2.16, 2.26_
    - _Preservation: 3.2_
    - _Requirements: 2.16, 2.26, 3.2_

  - [x] 8.26 Trang Đại lý HQ: báo rõ bước kéo theo nào chưa xong
    - File: sửa `src/components/HQAgencyManager.tsx`; sửa `tests/hqAgencyManager.test.jsx`.
    - Bước làm (design C.7): trong các khối `catch` quanh dòng 785 và 829: `error instanceof HqSaveStepError` → `alert(formatHqSaveStepError(error))`; lỗi khác giữ câu cũ "Không thể lưu cấu hình Đại lý HQ. Vui lòng thử lại.". Không tăng dòng ròng.
    - Không được: dựng câu trong component.
    - Nghiệm thu: số dòng file không tăng.
    - Test: `upsertHQAgencies` giả ném `HqSaveStepError` → alert "Đã lưu Đại lý HQ. Chưa cập nhật được: ..."; lỗi thường → câu cũ.
    - Lệnh verify: `pnpm exec vitest run tests/hqAgencyManager.test.jsx tests/hqAgencyManagerControls.test.jsx --maxWorkers=2`.
    - Độ khó: dễ.
    - _Bug_Condition: X.op = syncCompanyFromHq (1.17)_
    - _Expected_Behavior: 2.17_
    - _Preservation: 3.13_
    - _Requirements: 2.17, 3.13_

  - [x] 8.27 Test chặn: thêm khóa `mst_rows_v2`, `mst_history_v1`
    - File: sửa `tests/v4SavePathsWriteGuard.test.js`.
    - Bước làm: thêm `'mst_rows_v2'`, `'mst_history_v1'` vào `GUARDED_KEYS`; `'MST_KEY'`, `'MST_HISTORY_KEY'`, `'mstKey'`, `'mstHistoryKey'` vào `GUARDED_IDENTIFIERS`; `'createMSTAssignmentStore'` vào `WIRED_BLOCKS`.
    - Nghiệm thu: PASS, không có vị trí bị bắt.
    - Lệnh verify: `pnpm exec vitest run tests/v4SavePathsWriteGuard.test.js tests/declWritePathGuard.test.js --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.27_

  - [x] 8.28 Xác nhận test khám phá nhóm C2 đã PASS
    - **Property 1: Expected Behavior** - Lưu bền vững, chỉ báo thành công khi máy chủ xác nhận (nhóm C2)
    - **IMPORTANT**: Chạy lại ĐÚNG test của task 1, không viết test mới.
    - File: sửa `tests/helpers/v4SavePathsFixedGroups.js` (chỉ `C2: true`; lúc này mọi cờ đều `true`).
    - Nghiệm thu: **EXPECTED OUTCOME**: mọi ca `BC-C2` PASS; ba file exit 0, không còn ca nào chạy dạng `it.fails`.
    - Lệnh verify: như 5.17 với `-t "BC-C2"`; rồi chạy ba file không có `-t`.
    - Độ khó: dễ.
    - _Requirements: 2.13, 2.14, 2.15, 2.16, 2.18, 2.20, 2.24, 2.27_

  - [x] 8.29 Xác nhận test giữ nguyên hành vi vẫn PASS (sau nhóm C2)
    - **Property 2: Preservation** - Hành vi ngoài điều kiện lỗi giữ nguyên
    - **IMPORTANT**: Chạy lại ĐÚNG test của task 2.
    - File: không sửa file nào.
    - Nghiệm thu: **EXPECTED OUTCOME**: PASS.
    - Lệnh verify: như 4.11.
    - Độ khó: dễ.
    - _Requirements: 3.1, 3.2, 3.8, 3.11, 3.12, 3.13_

  - [x] 8.30 Script nghiệm thu nhóm C2
    - File: tạo `.cutover/accept-save-paths-c2.mjs`.
    - Bước làm:
      1. Trước `save` (trong pha `save`): `SELECT count(*) FROM mst_assignments WHERE NOT upper_inf(valid_during)` > 0 → dừng với `ok:false` "cần so tay quy ước ngày cuối" (design §Dữ liệu đang có, mục 3).
      2. `save`: `writeState('c2', { rosterBefore, membersBefore, mstRowsBefore: <SELECT id, tax_code, valid_during::text, import_member_id, export_member_id, person_import_name, person_export_name, team_id, team_name, company_name FROM mst_assignments ORDER BY id>, bindingsBefore: <count tax_code_agency_bindings> })`. Admin, tab Gán MST: thêm `0999000001` (người phụ trách nhập/xuất = hai tên có trong Tổ đội, Đại lý HQ `ACCEPT ĐL`) và `0999000002` (tên `ACCEPT Người ngoài` không có trong Tổ đội); `delayRoute('**/api/v4/mst-assignments/batch', 1500)`; Lưu → không có "Lưu thành công!" trong 1000 ms đầu, sau đó có; đúng 1 `POST /api/v4/hq-agencies` (cho `0999000001`), 0 `DELETE /api/v4/hq-agencies/...`. Sửa ngày kết thúc dòng `0999000002`, lưu dòng → "Đã lưu thay đổi cho dòng này.". Trang Tổ đội: đổi tên người phụ trách nhập của `0999000001` (hậu tố ` ACCEPT`), Lưu → câu `team.saveSyncSuccess`. Trang Đại lý HQ: đổi tên công ty của `0999000001` thành `ACCEPT Công ty mới`, lưu → không có câu lỗi.
      3. `verify`: tải lại; GET `mst_rows_v2`: hai dòng thử đúng từng trường (tên ngoài Tổ đội giữ nguyên, tên nhân viên mới, công ty mới, ngày kết thúc mới); GET `mst_history_v1` có sự kiện của hai MST thử; tab Gán MST và trang Tổ đội hiện lịch sử đó; `tax_code_agency_bindings` = `bindingsBefore + 1`; lưu Tổ đội không đổi gì rồi so `mst_assignments` với lần đọc trước đó: không dòng nào đổi.
      4. `failure`: tài khoản tạm `POST /api/v4/mst-assignments/batch` → 403 "Bạn không có quyền cập nhật gán MST."; tài khoản tạm PUT `team_roster_v1` → 403 "Bạn không có quyền quản lý tổ đội."; admin `POST /batch` `update` với `expected` cũ → 409 "Dòng MST 0999000001 đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại."; giao diện: `abortRoute('**/api/v4/mst-assignments/batch')`, sửa một ô, Lưu → "Lưu thất bại: Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.", bảng giữ ô đang sửa; GET không đổi.
      5. `cleanup`: `POST /batch` xóa hai dòng thử (hoặc SQL `DELETE FROM mst_assignments WHERE tax_code LIKE '0999000%'`); `DELETE /api/v4/hq-agencies/0999000001`; SQL xóa `mst_assignment_events` và `tax_code_agency_binding_events` của MST `0999000%`; PUT lại `rosterBefore`; `deleteTempAccount()`; so `mst_assignments` với `mstRowsBefore` (bằng nhau), `team_members` với `membersBefore`.
    - Không được: đụng MST ngoài `0999000001`–`0999000009`; đổi tên nhân viên mà không khôi phục.
    - Nghiệm thu: `node --check` exit 0; chạy thật ở 8.31.
    - Lệnh verify: `node --check .cutover/accept-save-paths-c2.mjs`.
    - Độ khó: khó (ba trang, nhiều bước khôi phục).
    - _Requirements: 2.13, 2.14, 2.15, 2.16, 2.17, 2.18, 2.19, 2.20, 2.26, 2.27, 2.31_

  - [x] 8.31 Checkpoint nhóm C2
    - Ghi chú 2026-11-26 (Devin): CP-10 chạy bằng `.cutover/accept-save-paths-c2-api.mjs` (chỉ gọi API; 8.30 không viết bản Playwright, hành vi màn hình do test hook 8.23–8.26 kiểm). Khác với mô tả sub-task, có chủ đích: (1) 8.21: `putSharedStorageItem` đặt ở file mới `src/lib/sharedStorageWrite.js` thay vì `storageClient.js`; khi `storageClient.js` import `v4WriteRequest.js`, các test mock `@/auth/localAuth.js` rồi nạp `storageClient.js` bằng `importActual` (rules, hqIntegration, kpiAdjustments...) không còn nhận lệnh ghi qua mock. (2) 8.16: `buildMstChanges` có tham số thứ ba `resolveExpected`; store gửi `expected` đúng nguyên văn giá trị máy chủ đang giữ trong cache (client chuẩn hóa gộp khoảng trắng giữa các từ, máy chủ thì không, nếu gửi bản đã chuẩn hóa sẽ bị 409 `mst_row_stale` oan). Đổi ngày hiệu lực ở lưu bảng đi thành `delete` + `create`. (3) 8.19: kết quả có thêm `hq.declarationsError` (Đại lý HQ lưu được nhưng chưa cập nhật lên tờ khai); `saveMstRowWithAgency` trả `ok:true, agencyOnly:true` khi dòng không đổi nhưng Đại lý HQ đổi và lưu được (trước đây wrapper cũng lưu Đại lý HQ ở ca `no-change`). (4) 8.5: thứ tự ghi trong giao dịch là xóa → thêm → sửa → lịch sử (để khóa của dòng vừa xóa dùng lại được trong cùng lô); câu đọc `MST_ROW_PROJECTION_SQL` dùng chung cho store và bộ đọc 8.10. (5) 8.16/8.22: bỏ đường chuyển đổi khóa cũ `mst_rows_v1`; ca test cũ trong `tests/store.test.js` thay bằng ca "không còn chuyển đổi, đọc không ghi gì". `tests/store.test.js`, `tests/hqIntegration.test.js`, `tests/automation.flows.test.js`, `tests/e2e.admin-flows.test.jsx` dùng máy chủ giả `tests/helpers/mstAssignmentsFakeServer.js` (ca e2e.admin-flows không nằm trong danh sách sub-task, lộ ra ở `pnpm test:safe:all`). (6) 8.22/8.26 không đạt yêu cầu "file không dài thêm": `storeRuntime.js` 1015 → 1020 dòng có nội dung (nối `mstSaveFlow`), `HQAgencyManager.tsx` 703 → 706 (nạp lại bảng khi bước kéo theo lỗi để màn hình hiện đúng dữ liệu đã lưu). `TeamManager.tsx` 653 → 648, `mstAssignments.js` 500 → 367. (7) 8.23: thêm câu riêng cho ca Đại lý HQ lưu được nhưng chưa cập nhật lên tờ khai. Chưa làm trong C2, để 11.1 mở bead: client không nạp `team_roster_v1` từ máy chủ lúc mở trang; `/api/storage/team_roster_v1` (legacyCompatShared) chưa kiểm quyền; lô `update` đổi khóa trùng khóa với `create` trong cùng lô sẽ bị DB từ chối 409 (client hiện không sinh lô như vậy). Kết quả: CP-2 client 24 file / 223 pass, server 17 file / 130 pass; `pnpm test:safe:all` 587 file, 3604 pass / 10 skip / 0 fail; migration 015 `appliedCount: 1`, phiên bản 15; nghiệm thu save 6, verify 7, verify sau khởi động lại API 7, failure 11, cleanup 4 kiểm đều đạt; `COUNTS_RESULT` và `PARITY_RESULT` sau cleanup bằng mốc `c2-before`.
    - Chạy CP-1 đến CP-14, tham số:
      - Test client: `tests/mstAssignmentsApi.test.js tests/mstAssignmentsStore.test.js tests/mstAssignmentChanges.property.test.js tests/hqAgenciesStore.test.js tests/mstSaveFlow.test.js tests/mstSaveFlow.hq.property.test.js tests/storageClient.test.js tests/teamRosterStore.test.js tests/hqIntegration.test.js tests/automation.flows.test.js tests/store.test.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx tests/teamRosterSaveFlow.test.js tests/hqAgencyManager.test.jsx tests/hqAgencyManagerControls.test.jsx tests/v4SavePathsWriteGuard.test.js tests/declWritePathGuard.test.js tests/v4SavePaths.bugCondition.test.js tests/v4SavePaths.bugCondition.hooks.test.jsx tests/v4SavePaths.preservation.test.js tests/v4SavePaths.preservation.hooks.test.jsx`.
      - Test server: `tests/server-v4/migrationFiles.test.ts tests/server-v4/mstAssignmentSchemas.test.js tests/server-v4/mstAssignmentChanges.test.js tests/server-v4/mstAssignmentHistoryParity.property.test.js tests/server-v4/postgresMstAssignmentsStore.test.js tests/server-v4/mstRosterSync.test.js tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js tests/server-v4/postgresTeamsStoreStableIds.property.test.js tests/server-v4/sqliteTeamsStore.test.js tests/server-v4/postgresTeamsRoute.test.js tests/server-v4/postgresMstAssignmentAsyncReader.test.js tests/server-v4/mstAssignmentsService.test.js tests/server-v4/postgresMstAssignmentsRoute.test.js tests/server-v4/sharedSyncRoutes.test.js tests/server-v4/sharedSyncStorageWriteGuard.test.js tests/server-v4/v4SavePaths.bugCondition.test.js tests/server-v4/v4SavePaths.preservation.test.js`.
      - Typecheck: frontend và server. Lint: `pnpm lint`, `pnpm run lint:server-v4`. CP-5: `pnpm test:safe:all`.
      - Trước CP-7: chạy kiểm `NOT upper_inf(valid_during)` (8.30 bước 1) bằng `pgQuery`; > 0 → dừng, báo Lan, không migration.
      - Migration: 015 (`appliedCount: 1`; lỗi khóa duy nhất vì trùng dòng → dừng, báo, không tự sửa dữ liệu). Script nghiệm thu: `.cutover/accept-save-paths-c2.mjs`. Tên nhóm: `c2`. CP-10: `guardedPuts` tính đủ năm khóa.
    - Ensure all tests pass, ask the user if questions arise.
    - Độ khó: dễ (chạy lệnh), lâu.
    - _Requirements: 2.13, 2.14, 2.15, 2.16, 2.17, 2.18, 2.19, 2.20, 2.24, 2.25, 2.26, 2.27, 2.28, 2.29, 2.30, 2.31, 3.2, 3.11, 3.12, 3.13_

- [x] 9. Test chặn năm khóa shared-sync

  - [x] 9.1 Khóa danh sách chặn đủ năm khóa, ở cả client và máy chủ
    - File: sửa `tests/v4SavePathsWriteGuard.test.js`; sửa `tests/server-v4/sharedSyncStorageWriteGuard.test.js`.
    - Bước làm:
      1. Client: thêm test "danh sách chặn đầy đủ": `[...GUARDED_KEYS].sort()` bằng `[...ALL_GUARDED_KEYS].sort()`; `GUARDED_IDENTIFIERS` bằng `ALL_GUARDED_IDENTIFIERS`; `WIRED_BLOCKS` gồm đủ `createKpiAdjustmentStore`, `createRulesPersistenceStore`, `createMSTAssignmentStore`, `configureImportColumnConfigRuntime`.
      2. Client: thêm test "không còn file nào trong `src/` import `setItem` chỉ để ghi năm khóa": quét `src/lib/{kpiAdjustments,mstAssignments.js,rules.js,rulesMutations.js,rulesPersistence.js,importColumnConfig.js}` không có chữ `setItem(`.
      3. Máy chủ: `it.each` có đủ `decl_rows_v1`, `import_logs_v1` và năm khóa; thêm test `team_roster_v1` vẫn ghi được (persistence giả có `writeRosterWithSync`) để chắc test chặn không chặn nhầm (3.2).
    - Không được: nới mẫu regex; sửa `src/`, `server-v4/`.
    - Nghiệm thu: PASS.
    - Lệnh verify: `pnpm exec vitest run tests/v4SavePathsWriteGuard.test.js tests/declWritePathGuard.test.js --maxWorkers=2`; `pnpm exec vitest run tests/server-v4/sharedSyncStorageWriteGuard.test.js --environment node --maxWorkers=2`.
    - Độ khó: dễ.
    - _Requirements: 2.27, 3.2, 3.3_

  - [x] 9.2 Property test: không còn PUT shared-sync cho năm khóa, không unhandled rejection
    - **Property 4: Bug Condition** - Không còn PUT shared-sync cho năm khóa, không unhandled rejection
    - File: tạo `tests/v4SavePathsWriteGuard.property.test.js` (tách khỏi file test tĩnh để dùng giả lập riêng).
    - Bước làm:
      1. Dùng `installFetchStub` và `captureUnhandledRejections` của `tests/helpers/v4SavePathsHarness.js`; chế độ máy chủ sinh ngẫu nhiên mỗi lời gọi: 200 `{ ok:true, data:… }` (handler như task 1), 403, 409, 500, hoặc mất mạng (`fetch` ném `TypeError`).
      2. Bộ sinh: chuỗi 1–15 thao tác chọn từ `saveKpiAdjustment`, `updateKpiAdjustmentStatus`, `removeKpiAdjustment`, `saveRules`, `setDefaultRule`, `deleteRule`, `restoreRuleCollection`, `upsertMSTRows`, `saveMSTRow`, `saveImportColumnConfig`, `setTeamRoster` (gọi thật qua `@/lib/store.js`, `@/lib/rules.js`) với tham số hợp lệ ngẫu nhiên; mỗi lời gọi bọc `await` + bắt lỗi.
      3. Khẳng định sau mỗi chuỗi (sau `flushAsync()`): `stub.guardedPuts()` rỗng; `unhandled.events` rỗng; với lời gọi lỗi, cache khóa tương ứng bằng trước lời gọi.
      4. `numRuns: 100` (200 nếu thời gian chạy dưới 60 s); in seed khi fail.
    - Không được: giả lập hàm cần kiểm (chỉ giả `fetch`).
    - Nghiệm thu: PASS.
    - Lệnh verify: `pnpm exec vitest run tests/v4SavePathsWriteGuard.property.test.js --maxWorkers=2`.
    - Độ khó: trung bình–khó.
    - _Requirements: 2.24, 2.27_

  - [x] 9.3 Checkpoint test chặn
    - Ghi chú 2026-11-26 (Devin): 9.1 thêm ca `kpi_command_center_pins_v1` vẫn ghi được ở test chặn máy chủ. 9.2: `installFetchStub` của `tests/helpers/v4SavePathsHarness.js` có thêm chế độ `network` (ném `TypeError` như mất mạng), tùy chọn `failOpenPuts` (PUT `team_roster_v1` cũng lỗi theo chế độ) và `setMode` để đổi cách máy chủ giả trả lời giữa chuỗi; test dùng ba máy chủ giả có sẵn (phiếu KPI, quy tắc, gán MST) nên lệnh ghi thành công thật sự đổi dữ liệu. Test tự kiểm không rỗng (hơn 100 lệnh ghi thành công, hơn 100 lệnh ghi gặp lỗi, đủ 11 thao tác). Đã thử chèn lỗi "ghi cache trước khi máy chủ xác nhận" vào `saveTeamRoster`: test bắt được, rồi gỡ lỗi thử. Kết quả 9.3: client 7 file / 54 pass, server 2 file / 17 pass, typecheck frontend exit 0, `pnpm lint` 0 error.
    - Chạy CP-1 đến CP-4: test client `tests/v4SavePathsWriteGuard.test.js tests/v4SavePathsWriteGuard.property.test.js tests/declWritePathGuard.test.js tests/v4SavePaths.bugCondition.test.js tests/v4SavePaths.bugCondition.hooks.test.jsx`; test server `tests/server-v4/sharedSyncStorageWriteGuard.test.js tests/server-v4/v4SavePaths.bugCondition.test.js`; `pnpm run typecheck:frontend`; `pnpm lint`. Không chạy bộ test đầy đủ và nghiệm thu ở đây (task 10 chạy, nhóm này chỉ thêm test, không đổi mã chạy).
    - Ensure all tests pass, ask the user if questions arise.
    - Độ khó: dễ.
    - _Requirements: 2.27_

- [x] 10. Kiểm chứng cuối và nghiệm thu thật toàn bộ

  - [x] 10.1 Kiểm chứng toàn repo (lần lượt, mỗi lượt nặng chạy xong mới chạy lượt sau)
    - Ghi chú 2026-11-26 (Devin): typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error / 41 warning; `lint:server-v4` 0 error / 2 warning (bằng mốc 9.3 của `import-dates-and-dedup`); `pnpm test:safe:all` exit 0: 588 file = server 136 + frontend 407 + rest 45, 3609 pass / 10 skip / 0 fail; `pnpm run build:safe` PASS (3 bước). Kích thước: `storeRuntime.js` 1767 dòng (≤ 1771), `KPIAdjustments.tsx` 736; `HQAgencyManager.tsx` 945, VƯỢT mốc 942 ba dòng (import + nạp lại bảng khi bước kéo theo lỗi, xem ghi chú 8.31; bead tách file `cng-jal`). 28 file mới trong `src/` và `server-v4/src/`, không file nào từ 350 dòng. Grep cuối: không còn `setItem(`/`removeItem(` với năm khóa, không còn `persistCollection`, không còn `LEGACY_MST_KEY` trong `src/`.
    - Bước làm:
      1. `pnpm run typecheck:frontend` → exit 0.
      2. `pnpm run typecheck:server-v4` → exit 0.
      3. `pnpm lint` → 0 error; `pnpm run lint:server-v4` → 0 error. Ghi số warning trước/sau (so `task.md` mục Verify 9.3: 41 và 2).
      4. `pnpm test:safe:all` → exit 0; ghi số file và số test (server / frontend / rest), 0 fail.
      5. `pnpm run build:safe` → PASS (build server, vite, server lần nữa).
      6. Kiểm kích thước: `src/lib/storeRuntime.js` ≤ 1771 dòng, `src/components/HQAgencyManager.tsx` ≤ 942, `src/components/KPIAdjustments.tsx` < 800, mọi file mới < 350 (liệt kê).
      7. Grep cuối: không còn `setItem(`/`removeItem(` với năm khóa trong `src/`; không còn `persistCollection`; không còn `LEGACY_MST_KEY`.
      8. Liệt kê file đã đổi bằng `rtk git status --short` (GitNexus offline, static inventory).
    - Không được: chạy hai lượt nặng cùng lúc; `skip` test để xanh.
    - Nghiệm thu: mọi bước có output và exit code trong báo cáo.
    - Độ khó: dễ, lâu.
    - _Requirements: 2.27, 3.1, 3.3_

  - [x] 10.2 Nghiệm thu thật cả bốn nhóm trên bản build cuối
    - Ghi chú 2026-11-26 (Devin): chạy bằng năm script bản API (`.cutover/accept-save-paths-{d,a,b,c1,c2}-api.mjs`), không mở trình duyệt nên `guardedPuts`/`unhandled`/`pageErrors` của trình duyệt không đo ở bước này (hành vi màn hình do test hook, component và property test 9.2 kiểm). Kết quả: `run-migration` appliedCount 0, phiên bản 15; 25 pha (5 nhóm × save, verify, verify sau khởi động lại API, failure, cleanup) đều `ok`, tổng 157 kiểm; C1 `failure.staffWriteObserved` giờ là 403 (C2 đã chặn tài khoản thường ghi Tổ đội). `PARITY_RESULT` final-before so với `baseline-before` (3.6): 0 khác biệt. `COUNTS_RESULT` so với `baseline-before`: chỉ khác `team_members_id_hash`: 16 nhân viên và 3 tổ bị tạo lại mã dòng ngày 2026-11-25 (giữa mốc d-before và a-before) khi giao diện được mở bằng Playwright để dò lỗi; đây là lỗi 1.19, đã sửa ở C1; số dòng và tên không đổi, bảng gán MST lúc đó trống nên không mất liên kết; từ a-before tới final mã dòng không đổi nữa. Probe năm khóa: PUT 404, `unchanged: true`. Sau dọn: counts và parity bằng final-before; `declarations` 203 (dòng demo còn). Bằng chứng: `evidence/v4-save-paths-data-loss-fix/acceptance.json` (đã quét, không có bí mật).
    - Bước làm:
      1. CP-6 với tên nhóm `final` (API bản `dist/server-v4` mới nhất của 10.1), CP-7 (`appliedCount: 0`), CP-8.
      2. CP-9 so `final-after` với `baseline-before` của 3.6 theo Property 7. Khác biệt chỉ được là dữ liệu người dùng chủ động thêm/xóa trong thời gian làm spec (liệt kê từng khác biệt và lý do); nếu có khác biệt không giải thích được → dừng, báo.
      3. Chạy lần lượt `.cutover/accept-save-paths-d.mjs`, `-a.mjs`, `-b.mjs`, `-c1.mjs`, `-c2.mjs` đủ năm pha của CP-10 (khởi động lại API giữa hai lần `verify` của mỗi nhóm). Với C1 lúc này `guardedPuts` phải tính đủ năm khóa (C2 đã sửa trang Tổ đội).
      4. `node .cutover/probe-shared-sync-keys.mjs`: năm khóa vẫn PUT 404 ở máy chủ (test chặn máy chủ còn hiệu lực), `unchanged: true`.
      5. CP-11 so `final` (sau dọn) với `final-before`: khớp. Kiểm dòng demo "LIST COMMIT 14.2" còn (số dòng `declarations` không đổi).
      6. Ghi bằng chứng không có bí mật vào `evidence/v4-save-paths-data-loss-fix/acceptance.json`: với mỗi nhóm và pha: `ok`, `checks` (`id`, `ok`, `detail` ngắn), `guardedPuts`, `unhandled`, `pageErrors`; kèm `PARITY_RESULT` và `COUNTS_RESULT` (chỉ số đếm). Quét file trước khi lưu: không chứa mật khẩu, cookie, chuỗi `postgres://`.
      7. CP-12.
    - Không được: in bí mật; để lại dữ liệu thử; xóa dữ liệu demo.
    - Nghiệm thu: mọi pha `ok:true`, `guardedPuts:0`, `unhandled:0`, `pageErrors:0`; parity và counts khớp.
    - Độ khó: trung bình, lâu.
    - _Requirements: 2.21, 2.22, 2.23, 2.24, 2.26, 2.27, 2.28, 2.30, 2.31, 3.1, 3.2, 3.13, 3.14_

- [x] 11. Sổ sách: bead, `task.md`, `docs/open-backlog.md`

  - [x] 11.1 Đóng bốn bead, mở bead cho việc tiếp theo
    - Ghi chú 2026-11-26 (Devin): đã đóng `cng-b19`, `cng-g72`, `cng-stx`, `cng-il0`. Bead mới: `cng-1v2` (tách `storeRuntime.js`), `cng-jal` (tách `HQAgencyManager.tsx`), `cng-c25` (kiểm quyền đường legacy `/api/storage/team_roster_v1`), `cng-rdm` (màn xem và khôi phục phiếu KPI đã xóa mềm), `cng-fxz` (client không nạp `team_roster_v1` lúc mở trang), `cng-rda` (kiểm báo cáo KPI phía máy chủ có đọc phiếu vừa duyệt), `cng-9tac` (áp migration 013–015 ở mọi môi trường), `cng-40z3` (kiểm bốn trang lưu trên trình duyệt thật). Đã commit cục bộ theo yêu cầu của Lan ở phiên này ("tự quyết và triển khai nốt"); không push.
    - Bước làm (chạy từ gốc repo; không dùng `bd sync --full`; tiêu đề không có dấu ngoặc tròn):
      1. `wsl -d Ubuntu-2204 -u sam --exec bd show <id>` cho `cng-g72`, `cng-stx`, `cng-il0`, `cng-b19` để chắc bead còn mở.
      2. Đóng từng bead: `wsl -d Ubuntu-2204 -u sam --exec bd close cng-b19 --reason "Cau hinh cot luu theo tai khoan qua /api/v4/ui-preferences; spec v4-save-paths-data-loss-fix nhom D; nghiem thu evidence/v4-save-paths-data-loss-fix/acceptance.json"`; tương tự `cng-g72` (nhóm A: POST/PATCH/status/DELETE /api/v4/kpi-adjustments, migration 013), `cng-stx` (nhóm B: /api/v4/kpi-rules/sets, lịch sử, migration 014), `cng-il0` (nhóm C1+C2: Tổ đội giữ mã dòng, /api/v4/mst-assignments/batch, lịch sử MST, sửa 1.20, migration 015). Lý do viết không dấu hoặc có dấu tùy wrapper, nhưng không có `(`, `)`.
      3. Mở bead (loại `task`, ưu tiên theo ghi chú), ghi lại mã bead mới:
         - `wsl -d Ubuntu-2204 -u sam --exec bd create "Tach storeRuntime.js duoi 800 dong" -t task -p 2` (file 1771 dòng, đã vượt giới hạn).
         - `... bd create "Tach HQAgencyManager.tsx duoi 800 dong" -t task -p 3`.
         - `... bd create "Kiem quyen teamsEdit cho PUT /api/storage/team_roster_v1 duong legacy" -t bug -p 2` (đường tương thích cũ `legacyCompatShared.ts` chưa kiểm quyền).
         - `... bd create "Man xem va khoi phuc phieu KPI da xoa mem" -t feature -p 3` (QĐ-01 để bead sau).
         - Thêm bead cho mọi lỗi lớn hoặc việc hoãn đã ghi lại trong các task trước (ví dụ projection báo cáo cũ ở 5.19, câu lỗi Tổ đội ở 7.5 nếu còn).
      4. `wsl -d Ubuntu-2204 -u sam --exec bd sync` (KHÔNG `--full`).
    - Không được: push; commit; đóng bead khi 10.2 chưa đạt.
    - Nghiệm thu: `bd show` của bốn bead là `closed`; danh sách mã bead mới có trong báo cáo.
    - Độ khó: dễ.
    - _Requirements: 2.27_

  - [x] 11.2 Cập nhật `task.md`, `docs/open-backlog.md`; kiểm nhất quán bead
    - File: sửa `task.md`; sửa `docs/open-backlog.md`.
    - Bước làm:
      1. `task.md`: `Active Slice` ghi spec xong và bead kế tiếp; `Handoff` thêm mục cho spec này: file chính đã đổi theo nhóm, migration 013–015 (áp ở DB test; môi trường khác chưa áp), lệnh nghiệm thu, đường dẫn bằng chứng; 5 dòng `Done` / `Verify` (lệnh + exit code + số test của 10.1, kết quả 10.2) / `Risk` (ví dụ: migration chưa áp ở môi trường khác; dữ liệu SQLite cũ chưa chuyển — spec `v4-production-write-cutover`) / `Decision` (QĐ-01..09 theo khuyến nghị; quyết định kỹ thuật ở Notes) / `Next`. Gỡ dòng Risk cũ "Gán MST, Quy tắc KPI, Điểm KPI +/-, cấu hình cột vẫn mất dữ liệu…".
      2. `docs/open-backlog.md`: mục "Khoa shared-sync may chu v4 khong nhan": đánh dấu `cng-g72`, `cng-stx`, `cng-il0`, `cng-b19` là CLOSED kèm tóm tắt một dòng; xóa bốn bead khỏi danh sách ưu tiên (dòng 136); thêm các bead mới ở 11.1 với mô tả một dòng; thêm dòng "Reconciled again on <ngày> after spec v4-save-paths-data-loss-fix".
      3. `pnpm bd:check` → exit 0. Không 0 → sửa cho khớp (không xóa bead).
    - Không được: xóa mục backlog còn mở khác; đổi định dạng file.
    - Nghiệm thu: `pnpm bd:check` exit 0 (dán dòng kết quả).
    - Lệnh verify: `pnpm bd:check`.
    - Độ khó: dễ.
    - _Requirements: 2.27_

  - [x] 11.3 Dọn dẹp và báo cáo cuối cho Lan
    - Bước làm:
      1. Dừng mọi tiến trình nền do spec khởi động; kiểm cổng 5001, 4180 rảnh.
      2. Xóa file tạm ngoài `.tmp/` (ví dụ `tests/.tmp-v4-save-paths-guard-sample.js` nếu còn); giữ `.tmp/accept-save-paths-*.json`, `.tmp/save-paths-*.json` (bị ignore) cho lần kiểm sau.
      3. `rtk git status --short`: chỉ còn file của spec (liệt kê theo nhóm).
      4. Báo cáo tiếng Việt cho Lan (AGENTS.md §11): người dùng thấy gì khác ở bốn trang; cách thử (URL `http://127.0.0.1:4180`, tài khoản `admin`, các bước lưu → tải lại → còn); việc còn lại (bead mới, migration ở môi trường khác, chuyển dữ liệu SQLite cũ); quyết định cần Lan chốt nếu có (2–3 phương án, khuyến nghị). Không commit, không push: phiên điều phối commit khi Lan yêu cầu.
    - Nghiệm thu: không còn tiến trình nền; báo cáo có đủ bốn phần.
    - Độ khó: dễ.
    - _Requirements: 2.27_

## Notes

- Quyết định kỹ thuật thêm khi viết tasks (bổ sung cho KT-01..KT-15 của design):
  - T-01: test khám phá dùng `it.fails` theo cờ nhóm (`tests/helpers/v4SavePathsFixedGroups.js`) để bộ test đầy đủ vẫn xanh giữa các nhóm mà không `skip`; task xác nhận Property 1 của mỗi nhóm chỉ đổi một cờ.
  - T-02: test khám phá gỡ tạm listener `unhandledRejection` của Vitest để đếm unhandled rejection của mã chưa sửa mà không làm hỏng cả lượt chạy.
  - T-03: nhóm D chặn bấm trùng bằng `useRef` trong hook thay cho `disabled` trên nút (tránh sửa thêm bốn file chỉ để truyền prop). Nhóm A biểu mẫu cũng chặn trong hook (`formSaving` trả ra để dùng sau).
  - T-04: `readHistoryEntries` là hàm tùy chọn của `MstAssignmentAsyncReader`; nơi gọi coi thiếu là `[]` (bộ đọc snapshot SQLite/noop không phải sửa).
  - T-05: C1 không đổi interface `TeamsStore`; `writeRosterWithSync` thêm ở C2 (8.7). C1 an toàn khi đứng một mình.
  - T-06: property test chặn tái phát tách sang `tests/v4SavePathsWriteGuard.property.test.js`.
  - T-07: logic lưu Tổ đội tách ra `src/components/team-manager/teamRosterSaveFlow.js` để có test (`TeamManager.tsx` chưa có test component).
  - T-08: nghiệm thu giả lập mất mạng bằng `page.route(...).abort('connectionrefused')`, vì khi tắt API, proxy của vite trả 5xx chứ không phải lỗi mạng.
  - T-09: UI nghiệm thu ở cổng 4180 qua `.cutover/ui.json` (Windows giữ chỗ dải 5141–5240).
  - T-10: mỗi migration mới thêm tên vào danh sách loại trừ của test "all entity tables have updated_at triggers" trong `tests/server-v4/migrationFiles.test.ts` (013–015 không tạo bảng có `updated_at`).
- Thứ tự ship đổi khác design (ví dụ C trước A): sau `node .cutover/run-migration.mjs` phải thấy `compatible: true`; nếu cổng kiểm phiên bản lược đồ báo lệch, ship đúng thứ tự 013 → 014 → 015.
- Nếu GitNexus chạy được lại: dùng `gitnexus_impact({ target, direction: "upstream" })` trước khi sửa hàm có sẵn; HIGH/CRITICAL → giải thích cho Lan và chờ.
- Việc hoãn có bead ở 11.1: tách `storeRuntime.js`; tách `HQAgencyManager.tsx`; kiểm quyền `PUT /api/storage/team_roster_v1` (đường legacy); màn xem và khôi phục phiếu KPI đã xóa mềm. Ngoài phạm vi (không mở bead mới): `audit_logs_v1` (`cng-3tx`), chuyển dữ liệu SQLite cũ (`v4-production-write-cutover`).
- Sub-agent: `coder` làm từng sub-task theo thứ tự giao việc ở mục cuối; `reviewer` và `user-proxy` do phiên điều phối gọi sau checkpoint mỗi nhóm. Sub-agent không commit, không push.
- Giao việc song song cho sub-agent (thứ tự tuyến tính ở trên là chuẩn; các task trong cùng một nhóm ngoặc vuông không sửa chung file, không chạy lượt nặng, và chỉ bắt đầu khi nhóm ngoặc trước đã xong; task checkpoint luôn đứng một mình):
  [1] → [2] → [3.1, 3.2, 3.3, 3.4, 3.5] → [3.6]
  → D: [4.1, 4.2] → [4.3, 4.6] → [4.4, 4.7] → [4.5, 4.8, 4.9, 4.12] → [4.10, 4.11] → [4.13]
  → A: [5.1, 5.2, 5.9, 5.12] → [5.3, 5.5, 5.10] → [5.4, 5.6, 5.11] → [5.7, 5.8, 5.13] → [5.14, 5.15, 5.16, 5.19] → [5.17, 5.18] → [5.20]
  → B: [6.1, 6.2, 6.3, 6.11] → [6.4, 6.5, 6.12] → [6.6, 6.7, 6.13] → [6.8, 6.10, 6.14] → [6.9, 6.15, 6.16, 6.19] → [6.17, 6.18] → [6.20]
  → C1: [7.1, 7.5] → [7.2] → [7.3, 7.4] → [7.6]
  → C2: [8.1, 8.2, 8.10, 8.15, 8.21] → [8.3, 8.16, 8.18] → [8.4, 8.5, 8.6, 8.17, 8.19] → [8.7, 8.11, 8.20, 8.22] → [8.8, 8.12, 8.23, 8.24] → [8.9, 8.13, 8.25, 8.26] → [8.14, 8.27, 8.30] → [8.28, 8.29] → [8.31]
  → [9.1, 9.2] → [9.3] → [10.1] → [10.2] → [11.1] → [11.2] → [11.3]
