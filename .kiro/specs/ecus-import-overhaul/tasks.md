# ecus-import-overhaul — Việc

Đọc theo thứ tự: `AGENTS.md` → `requirements.md` → `design.md` → file này → `progress.md`.
Xung đột: `AGENTS.md` thắng, rồi tới spec này.

## Luật cho mọi lô

- Chỉ sửa file trong "Phạm vi" của lô mình. Hai lô chạy song song KHÔNG chung file.
- KHÔNG commit, push, `git stash`/`reset`/`worktree`/`clean`. So bản gốc bằng `git show HEAD:<file>`.
- KHÔNG kết nối ECUS, KHÔNG kết nối PostgreSQL thử, KHÔNG chạy `.cutover/*`, KHÔNG khởi động/tắt máy chủ nào.
- KHÔNG chạy full suite, KHÔNG build. Chỉ chạy từng file test, trong PowerShell/cmd của Windows:
  - máy chủ: `pnpm exec vitest run <file> --environment node --maxWorkers=2`
  - giao diện: `pnpm exec vitest run <file> --maxWorkers=2`
- TDD: mỗi dòng bảng test viết test trước, thấy ĐỎ đúng lý do, rồi mới viết mã. Kỳ vọng lấy từ spec, không tính lại bằng mã đang test.
- Không thêm dependency, không thêm migration, không đổi tên hàng loạt, không refactor ngoài việc.
- Trước khi sửa/xóa một hàm: liệt kê 100% nơi gọi và test gọi/mock nó (grep), cập nhật hết trong cùng lần sửa.
- Câu chữ người dùng thấy: chép nguyên văn từ `design.md`. Thiếu câu ⇒ dừng, báo.
- Mã nguồn mâu thuẫn spec ⇒ dừng, ghi vào báo cáo, không ứng biến.
- KHÔNG sửa `task.md`, `docs/`, `.beads/`, `.kiro/` (phiên chính lo sổ sách).
- Kết thúc: viết báo cáo vào file ghi ở lô (mục: file đã đổi; quyết định kỹ thuật tự chọn; lệnh kiểm chứng + 3 dòng cuối output; lệch spec/việc dở/rủi ro).

## Lô A — máy chủ: truy vấn nhanh, ảnh chụp, tiến trình thật — [x] XONG, đã nghiệm thu (xem progress.md)

## Lô B — giao diện tiến trình + thất bại (design §2)

Phạm vi: `src/components/importWorkspace/importWizard/**`, `src/components/importWorkspace/importWorkspaceTypes.ts`, `src/components/importWorkspace/importWorkspaceCopy.ts` (và file copy con của nhóm progress/result nếu tách riêng), test giao diện tương ứng trong `tests/importWizard*.test.tsx`, `tests/importWorkspace.copy.test.tsx`, `tests/importWorkspace.jobPoller.test.tsx`, `tests/importWorkspace.a11y.test.tsx`, `tests/importWorkspace.liveRegion.test.tsx`.
Không được: đụng `settings/**`, `importWorkspaceApi.ts`, máy chủ.

Bảng test (thêm vào `tests/importWizard.progress.test.tsx` và test reducer/result hiện có):

| # | Đầu vào | Kỳ vọng |
|---|---|---|
| B1 | nguồn ecus, `job = { step: 'connecting' }` | dòng trạng thái `Đang chuẩn bị…`; mục 1 `aria-current="step"`; mục 2-4 chưa làm |
| B2 | `step: 'querying', progress: 0.05` | `Đang truy vấn dữ liệu ECUS…`; `aria-valuenow = 5` |
| B3 | `step: 'planning', detail: { stage: 'planning', fetched: 1234 }` | `Đang đối chiếu 1.234 tờ với dữ liệu hiện có…`; mục 1 xong, mục 2 đang làm |
| B4 | `step: 'planning'` không có detail | `Đang đối chiếu với dữ liệu hiện có…` |
| B5 | `step: 'writing', progress: 0.49, detail: { stage: 'writing', written: 25, total: 60 }` | `Đang ghi tờ khai: 25/60`; mục 3 đang làm kèm `25/60 tờ`; `aria-valuenow = 49` |
| B6 | `step: 'finalizing', progress: 0.92` | câu hoàn tất nguyên văn; mục 1-3 xong, mục 4 đang làm; `aria-valuenow = 92` |
| B7 | `step: 'la'` (giá trị lạ) | câu chung hiện có (`IMPORT_COPY.progress.running`); cả 4 mục ở trạng thái chưa làm, không mục nào có `aria-current` |
| B8 | `job.fromSnapshot = true` | có dòng `Dùng lại dữ liệu đã kiểm tra, không truy vấn lại ECUS.`; `false`/thiếu ⇒ không có |
| B9 | reducer: `JOB_UPDATED` với `detail.fromSnapshot = true`, rồi `JOB_UPDATED` với `detail = { stage: 'writing', written: 1, total: 2 }` | `state.job.fromSnapshot === true` sau cả hai; `state.job.detail.stage === 'writing'` |
| B10 | nguồn file | không có danh sách 4 bước, hành vi cũ nguyên vẹn |
| B11 | panel thất bại ecus, `error = { code: 'x', failedStage: 'writing', message: 'm' }` | có `Không có tờ khai nào được ghi.` và `Lỗi ở bước: Ghi tờ khai` |
| B12 | `error = { code: 'preview_stale' }` | có `Không có tờ khai nào được ghi.`; không có dòng `Lỗi ở bước` |
| B13 | `failedStage: 'finalizing'` | có `Tờ khai đã được ghi, nhưng bước hoàn tất gặp lỗi. Hãy mở danh sách tờ khai để kiểm tra.` và `Lỗi ở bước: Hoàn tất`; KHÔNG có câu "Không có tờ khai nào được ghi." |
| B14 | `error = { code: 'poll_failed' }` | không thêm câu nào trong ba câu trên |
| B15 | `jobFailureError({ error: { message: 'm', code: 'c', stage: 'planning' } })` | `failedStage === 'planning'` |
| B16 | poller `onUpdate` nhận job có `detail` | sự kiện `JOB_UPDATED` mang `detail` |

Done when: các file test đã chạm xanh khi chạy riêng; `pnpm exec eslint <file đã sửa>` 0 lỗi; `pnpm run typecheck:frontend` exit 0.
Báo cáo: `.tmp/agent-report-lot-b.tmp.md`.

## Lô C — máy chủ: runner đọc cấu hình, hồ sơ kết nối, Mã C/O, gỡ Đối soát (design §3)

Phạm vi: `server-v4/src/**`, `tests/server-v4/**`. Chỉ đọc: `packages/domain/src/co.js`, `apps/ecus-bridge/src/sqlBridge.js`, `packages/backend-shared/src/ecus/bridgeService.js`.
Không được: đụng `src/**`, `tests/*.test.*` ngoài `tests/server-v4/`, `tests/helpers/**`, `packages/**`, `apps/**`.
Thứ tự bắt buộc: C1 → C2 → C3 → C4 (mỗi bước xanh rồi mới sang bước sau).

### C1 — runner đọc cấu hình đã lưu (design §3.1)

| # | Kịch bản (runner thật + `bridgeService`/pool giả hoặc kiểm cấu hình truyền xuống) | Kỳ vọng |
|---|---|---|
| C1.1 | `loadConfig` trả tài liệu có `connection.server = 'SRV-A'`, `requestTimeout = 360` | cấu hình xuống SQL có `server 'SRV-A'`, `requestTimeout 360000` (ms) |
| C1.2 | `loadConfig` trả `null`, reader không có file cũ | hành vi cũ: kết nối mặc định rỗng ⇒ lỗi 400 `bad_request` "Chưa cấu hình kết nối SQL Server…" (trừ khi biến môi trường cấp — test phải tự xóa/đặt biến môi trường liên quan) |
| C1.3 | `loadConfig` ném lỗi | rơi về cách cũ, không ném lỗi của `loadConfig` |
| C1.4 | cấu hình lưu có `includeTaxCodes: ['0101']`, gọi `fetch` không truyền bộ lọc | bộ lọc xuống bridge chứa `0101` |
| C1.5 | cấu hình lưu có `query` đời cũ (legacy default) | truy vấn chạy là `DEFAULT_ECUS_QUERY` mới |
| C1.6 | `fetchInventory` và `fetchOperators` | cũng dùng `loadConfig` |
| C1.7 | `declarationsRoutes` dựng router với kho giả có `readEcusSyncConfig` | runner mặc định gọi `store.readEcusSyncConfig` khi fetch (kiểm qua spy) |

### C2 — hồ sơ kết nối (design §3.2)

| # | Kịch bản | Kỳ vọng |
|---|---|---|
| C2.1 | normalize tài liệu cũ không có `profiles`, `connection.server = 'S1'` | `profiles.length === 1`, `profiles[0]` = `{ id: 'default', name: 'Mặc định' }` với `connection.server 'S1'`; `activeProfileId === 'default'` |
| C2.2 | normalize `activeProfileId` trỏ hồ sơ không tồn tại | `activeProfileId` = id hồ sơ đầu; `connection` gốc = của hồ sơ đầu |
| C2.3 | tạo hồ sơ `{ name: '  Dự phòng ', connection: { server: 'S2', password: 'p' } }` | 201; tên `Dự phòng`; id khớp `/^profile-[0-9a-f-]{36}$/`; phản hồi không chứa `password`, có `hasPassword: true`; hồ sơ đang dùng không đổi |
| C2.4 | tạo trùng tên `dự PHÒNG` | 409 `profile_name_taken` |
| C2.5 | tên rỗng / 61 ký tự | 400 `invalid_profile_name` |
| C2.6 | tạo hồ sơ thứ 11 | 409 `profile_limit` |
| C2.7 | sửa hồ sơ với `preservePassword: true`, không gửi mật khẩu | mật khẩu cũ còn nguyên trong kho |
| C2.8 | xóa hồ sơ đang dùng | 409 `profile_active` |
| C2.9 | chỉ còn 1 hồ sơ, xóa nó | 409 `profile_last` (luật ưu tiên: kiểm `profile_last` TRƯỚC `profile_active`) |
| C2.10 | activate hồ sơ B | `activeProfileId === B`; `GET /imports/ecus-config` trả `connection.server` của B; `onSourceChanged` được gọi đúng 1 lần |
| C2.11 | `PUT /imports/ecus-config` với `connection.server = 'S9'` | hồ sơ đang dùng có `server 'S9'`; hồ sơ khác không đổi |
| C2.12 | `test` hồ sơ không đang dùng | `sqlHealthCheck` nhận đúng kết nối của hồ sơ đó |
| C2.13 | id lạ ở PUT/DELETE/activate/test | 404 `profile_not_found` |
| C2.14 | actor không có `syncManage` | 403 ở cả 6 route |
| C2.15 | `GET /imports/ecus-status` | `config.activeProfile` = `{ id, name }` của hồ sơ đang dùng |
| C2.16 | preview, activate hồ sơ khác, commit cùng `previewHash` | commit KHÔNG dùng ảnh chụp (runner `fetch` được gọi lại) |

### C3 — Mã C/O có tác dụng (design §3.3)

| # | Đầu vào `buildDefaultEcusQuery` | Kỳ vọng |
|---|---|---|
| C3.1 | `null` | `=== ` chuỗi `DEFAULT_ECUS_QUERY` hiện tại (chép nguyên văn bản HEAD của lô A vào test) |
| C3.2 | `{ blacklist: ['b01', ' B30 '] }` | chứa `NOT IN ('B01', 'B30')`; vẫn chứa `LIKE 'B%'` |
| C3.3 | `{ whitelist: ['B05', 'B18'], blacklist: ['B01'] }` | chứa `IN ('B05', 'B18')`; không chứa `LIKE 'B%'` |
| C3.4 | `{ whitelist: ['B05', 'B01'], blacklist: ['B01'] }` | chứa `IN ('B05', 'B01')` (blacklist bị bỏ qua khi có whitelist); không chứa `NOT IN` |
| C3.5 | `{ whitelist: ['b-05', ' b18 ', 'B05'] }` | chứa `IN ('B05', 'B18')` |
| C3.6 | `{ blacklist: ["B01'); DROP TABLE x;--", 'B0', 'b5x', '12', ''] }` | chứa `NOT IN ('B01', 'B0', 'B5X', '12')`; toàn bộ chuỗi không chứa `DROP` |
| C3.7 | `{ whitelist: ['B0512'] }` | chứa `IN ('B05')` |
| C3.8 | runner, cấu hình dùng truy vấn mặc định, `loadCoCodes` trả `{ blacklist: ['B01'] }` | SQL chạy chứa `NOT IN ('B01')` |
| C3.9 | runner, cấu hình có truy vấn tùy biến | SQL chạy là truy vấn tùy biến, không gọi `buildDefaultEcusQuery` |
| C3.10 | `updateCoCodeConfig` thành công | `onSourceChanged` được gọi |
| C3.11 | mọi biến thể ở trên | vẫn đúng 1 `ORDER BY`, dòng cuối `ORDER BY src.ngay_dang_ky, src.so_tk` |

### C4 — gỡ Đối soát C/O (design §3.4)

| # | Kiểm | Kỳ vọng |
|---|---|---|
| C4.1 | `GET/PUT/POST /imports/co-discrepancy*` | 404 |
| C4.2 | grep `co-discrepancy`, `runCoDiscrepancy`, `CoDiscrepancyConfig`, `CoDiscrepancyState` trong `server-v4/src` | 0 kết quả (trừ tên kiểu `CoDiscrepancyRunner*` và tên file runner) |
| C4.3 | `GET/PUT /imports/co-codes` | hoạt động như cũ |
| C4.4 | `pnpm run typecheck:server-v4`, `pnpm run lint:server-v4` | exit 0 |

Done when: mọi file test đã chạm xanh khi chạy riêng; C4.4 đạt.
Báo cáo: `.tmp/agent-report-lot-c.tmp.md`.

## Lô D — giao diện Cấu hình nguồn (design §4) — làm SAU lô B, cùng người thực thi

Phạm vi: `src/components/importWorkspace/settings/**`, `src/components/importWorkspace/importWorkspaceApi.ts`, `importWorkspaceTypes.ts`, `importWorkspaceCopy*.ts`, `importApiErrors.ts`, `importWizard/EcusSourcePanel.tsx`, `importWizard/ecusSourceMapping.ts`, test giao diện `tests/importWorkspace.settings*.test.tsx`, `tests/importSettings.copy.test.tsx`, `tests/importWorkspace.api.test.tsx`, `tests/importWorkspace.copy.test.tsx`, `tests/importWorkspace.a11y.test.tsx`, `tests/importWizard.ecusSource.test.tsx`, `tests/helpers/mockApiState.js`, `tests/playwright/fixtures.js`, `tests/playwright-mock/**`.
Không được: đụng máy chủ. Lô D viết theo hợp đồng `design.md` §3.2 với API giả trong test (máy chủ do lô C làm song song).

| # | Kịch bản | Kỳ vọng |
|---|---|---|
| D1 | `resolveSettingsSections` cho người quản lý nguồn | `['connection', 'filters', 'coCodes']` (+ `'alerts'` nếu có quyền); không còn `coMonitor` |
| D2 | `?importSection=coMonitor` | rơi về `connection` |
| D3 | grep `coMonitor`, `CoDiscrepancy`, `co-discrepancy` trong `src/` | 0 kết quả |
| D4 | mục Mã C/O | câu gợi ý kết thúc bằng câu mới ở design §4.2 |
| D5 | 2 hồ sơ, B đang dùng | radiogroup `Hồ sơ kết nối` có 2 radio; B có nhãn `Đang dùng`; hồ sơ đang dùng được chọn sẵn để sửa |
| D6 | chọn hồ sơ A (không đang dùng) | form điền dữ liệu A; có nút `Dùng hồ sơ này`; `Xóa hồ sơ` bật |
| D7 | chọn hồ sơ đang dùng | không có `Dùng hồ sơ này`; `Xóa hồ sơ` vô hiệu, mô tả `Không xóa được hồ sơ đang dùng.` |
| D8 | sửa tên rồi chưa lưu | `Kiểm tra kết nối` và `Dùng hồ sơ này` vô hiệu, mô tả `Lưu hồ sơ trước.` |
| D9 | bấm `Thêm hồ sơ` | gọi `createEcusProfile` với tên `Hồ sơ mới`, cơ sở dữ liệu `ECUS5VNACCS`, thời gian chờ 120; hồ sơ mới được chọn; toast `Đã thêm hồ sơ.` |
| D10 | đã có `Hồ sơ mới`, bấm thêm | tên gửi lên `Hồ sơ mới 2` |
| D11 | 10 hồ sơ | `Thêm hồ sơ` vô hiệu, mô tả `Tối đa 10 hồ sơ.` |
| D12 | lưu, máy chủ trả 409 `profile_name_taken` | lỗi `Tên hồ sơ đã tồn tại.` gắn vào trường Tên hồ sơ (aria-invalid + aria-describedby) |
| D13 | `Dùng hồ sơ này` → xác nhận | hộp thoại tiêu đề `Chuyển sang hồ sơ «A»?`; bấm `Chuyển hồ sơ` gọi `activateEcusProfile('A-id')`; toast `Đã chuyển sang hồ sơ «A».`; A mang nhãn `Đang dùng` |
| D14 | `Xóa hồ sơ` → xác nhận | hộp thoại `Xóa hồ sơ «A»?`; gọi `deleteEcusProfile`; toast `Đã xóa hồ sơ «A».`; chọn về hồ sơ đang dùng |
| D15 | `Kiểm tra kết nối` | gọi `testEcusProfile(id hồ sơ đang chọn)`, hiển thị kết quả như hiện nay |
| D16 | wizard nguồn ECUS, status có `config.activeProfile.name = 'Dự phòng'` | có dòng `Hồ sơ đang dùng: Dự phòng`; thiếu `activeProfile` ⇒ không có dòng |
| D17 | client API | 6 method gọi đúng method/URL/body ở design §3.2 |
| D18 | a11y (axe sẵn có của khu này) trên mục Kết nối ECUS với 2 hồ sơ | 0 vi phạm |

Done when: các file test đã chạm xanh khi chạy riêng; eslint file đã sửa 0 lỗi; `pnpm run typecheck:frontend` exit 0.
Báo cáo: `.tmp/agent-report-lot-d.tmp.md`.

## Lô E — máy chủ đợt 2: danh mục mã C/O + mã hóa mật khẩu (design §6.1, §7)

Phạm vi: `server-v4/src/**`, `tests/server-v4/**`. Không được: `src/**`, `packages/**`, `apps/**`, `scripts/**`, `.cutover/**`.
Thứ tự: E1 (secretBox) → E2 (niêm phong/mở trong cấu hình, runner, health check) → E3 (danh mục mã C/O).

| # | Kịch bản | Kỳ vọng |
|---|---|---|
| E1.1 | `KPI_CONFIG_ENCRYPTION_KEY` = chuỗi 40 ký tự; `openSecret(sealSecret('abc'))` | `{ ok: true, value: 'abc' }`; chuỗi niêm phong bắt đầu `enc:v1:` và không chứa `abc` |
| E1.2 | niêm phong 'abc' hai lần | hai kết quả khác nhau (IV ngẫu nhiên), cả hai mở ra 'abc' |
| E1.3 | `sealSecret('')`; `sealSecret(<đã niêm phong>)` | `''`; trả nguyên chuỗi |
| E1.4 | `openSecret('mat-khau-cu')` (không tiền tố) | `{ ok: true, value: 'mat-khau-cu' }` |
| E1.5 | niêm phong bằng khóa A, mở bằng khóa B | `{ ok: false, reason: 'bad_key' }` |
| E1.6 | `openSecret('enc:v1:hong')` | `{ ok: false, reason: 'malformed' }` |
| E1.7 | không có biến môi trường, file khóa chưa có (thư mục tạm) | tạo file 32 byte base64; lần sau dùng lại đúng khóa đó |
| E1.8 | biến môi trường dài < 32 ký tự | ném lỗi khi khởi tạo khóa |
| E2.1 | `writeEcusSyncConfig` (kho PostgreSQL với pool giả, và SQLite) với `connection.password = 'p1'`, hồ sơ phụ `password = 'p2'` | tài liệu thực sự ghi xuống không chứa `p1`/`p2`, cả hai trường bắt đầu `enc:v1:` |
| E2.2 | `GET /imports/ecus-config`, `GET /imports/ecus-profiles` sau E2.1 | không có `password`; `hasPassword: true` |
| E2.3 | sửa hồ sơ với `preservePassword: true`, không gửi mật khẩu | chuỗi niêm phong giữ nguyên từng ký tự |
| E2.4 | runner `fetch` với cấu hình đã niêm phong | cấu hình SQL nhận `password = 'p1'` (mở đúng) |
| E2.5 | runner với mật khẩu niêm phong bằng khóa khác | lỗi 409 `ecus_password_unreadable` đúng câu trong design §7 |
| E2.6 | health check / `testProfile` với mật khẩu hỏng khóa | `{ ok: false, code: 'ecus_password_unreadable' }`, không ném |
| E2.7 | tài liệu cũ có mật khẩu dạng thường | runner vẫn kết nối với mật khẩu đó; lần lưu kế tiếp ghi xuống dạng `enc:v1:` |
| E3.1 | catalog 12 tháng, đồng hồ giả 2026-12-17 | runner nhận `{ from: '2026-01-01', to: '2026-12-17' }` |
| E3.2 | runner trả `[{code:'b01 ',line_count:5,declaration_count:2},{code:null,line_count:7,declaration_count:3},{code:'B30',line_count:5,declaration_count:1},{code:'',line_count:1,declaration_count:1}]` | `codes = [{B01,5,2},{B30,5,1}]` (bằng nhau thì code tăng dần), `noCodeLineCount = 8`, `totalLineCount = 18` |
| E3.3 | `months=0`, `months=25`, `months=abc` | 400 `bad_request` |
| E3.4 | runner ném lỗi kết nối | 502 `ecus_unavailable`, message ≤ 200 ký tự |
| E3.5 | gọi 2 lần trong 10 phút | runner chỉ chạy 1 lần; `refresh=1` chạy lại; sau `activateProfile` chạy lại |
| E3.6 | actor không có `syncManage` | 403 |
| E3.7 | `ECUS_CO_CODE_CATALOG_QUERY` | chỉ có SELECT, không chứa từ khóa ghi (INSERT/UPDATE/DELETE/MERGE/EXEC/INTO) và không có dấu `;` |

Done when: test đã chạm xanh khi chạy riêng; `typecheck:server-v4`, `lint:server-v4` exit 0.
Báo cáo: `.tmp/agent-report-lot-e.tmp.md`.

## Lô F — giao diện đợt 2: màn Mã C/O kiểu mới (design §6.2)

Phạm vi: `src/components/importWorkspace/settings/CoCodeConfigForm.tsx` (viết lại), `settings/coCodeUtils.ts`, `importWorkspaceApi.ts` (thêm `readCoCodeCatalog`), `importWorkspaceTypes.ts`, `importWorkspaceCopy.settings.ts`, test `tests/importWorkspace.settingsCoCodes.test.tsx`, `tests/importWorkspace.api.test.tsx`, `tests/importWorkspace.copy.test.tsx`, `tests/importSettings.copy.test.tsx`, `tests/importWorkspace.a11y.test.tsx`, `tests/helpers/mockApiState.js`, `tests/playwright/fixtures.js`.
Không được: máy chủ, `settings/EcusConnectionForm.tsx`, wizard.

| # | Kịch bản (API giả) | Kỳ vọng |
|---|---|---|
| F1 | cấu hình `{ whitelist: [], blacklist: ['B01','B02','B03','B30'] }`, catalog `B01 74644/8135, B30 65481/6372, B05 11374/1563`, `noCodeLineCount 141501`, `totalLineCount 293000` | 3 hàng mã theo thứ tự catalog; B01 và B30 tắt, B05 bật; có dòng chế độ loại trừ; hàng `Dòng không có mã biểu thuế` với `141.501` |
| F2 | như F1 | dòng tổng `Theo lựa chọn hiện tại: 11.374 / 293.000 dòng hàng được tính là C/O.` |
| F3 | bật B30 | dòng tổng thành `76.855 / 293.000`; form bẩn |
| F4 | tắt B05 rồi lưu | gọi `saveCoCodes({ whitelist: [], blacklist: ['B01','B02','B03','B05','B30'] })` (B02/B03 không có trong catalog vẫn được giữ vì đang tắt) |
| F5 | cấu hình blacklist có `B02` không có trong catalog | có hàng B02 với `—` và chữ `Không thấy trong 12 tháng gần nhất` |
| F6 | catalog có mã `C12` ở chế độ loại trừ | công tắc tắt, vô hiệu, có chữ `Chỉ mã bắt đầu bằng B mới được tính ở chế độ loại trừ` |
| F7 | cấu hình `{ whitelist: ['B05'], blacklist: ['B01'] }` | dòng chế độ chỉ định; chỉ B05 bật; bật B18 rồi lưu gửi `{ whitelist: ['B05','B18'], blacklist: ['B01'] }` |
| F8 | catalog lỗi `ecus_unavailable` message `Login failed` | cảnh báo đúng câu design §6.2 mục 7; bảng hiện mã từ cấu hình; vẫn lưu được |
| F9 | bấm `Tải lại số liệu` | gọi `readCoCodeCatalog({ months: 12, refresh: true })` |
| F10 | công tắc | mỗi công tắc có `aria-label` `Tính mã B05 là C/O`; bảng có caption ẩn |
| F11 | client API | `readCoCodeCatalog({ months: 12, refresh: true })` gọi `GET /api/v4/declarations/imports/co-codes/catalog?months=12&refresh=1` |
| F12 | a11y (axe) mục Mã C/O | 0 vi phạm |

Done when: test đã chạm xanh khi chạy riêng; eslint 0 lỗi; `typecheck:frontend` exit 0.
Báo cáo: `.tmp/agent-report-lot-f.tmp.md`.

## Lô G — máy chủ đợt 3: xem trước chia đều + restoreDeleted (design §8.1, §9.1)

Phạm vi: `server-v4/src/**`, `tests/server-v4/**`. Không được: `src/**`, `packages/**`, `apps/**`, `scripts/**`, `.cutover/**`.

| # | Kịch bản | Kỳ vọng |
|---|---|---|
| G1 | plan có update 367, insert 2165, unchanged 56, locked 0; rowsLimit 2000 | rows trả 2000; rowsByAction = { update: 367, insert: 1577, locked: 0, unchanged: 56 }; rowsTruncated true |
| G2 | update 10, insert 10, unchanged 10, locked 10; rowsLimit 20 | mỗi trạng thái 5 |
| G3 | update 3, insert 100, unchanged 0, locked 0; rowsLimit 10 | update 3, insert 7 |
| G4 | update 1, insert 1, unchanged 1, locked 0; rowsLimit 2 (phần dư) | update 1, insert 1, unchanged 0 (dư chia theo thứ tự update, insert, locked, unchanged) |
| G5 | tổng ≤ rowsLimit | trả đủ, rowsTruncated false, rowsByAction = số đếm thật |
| G6 | thứ tự trong một trạng thái | giữ thứ tự nguồn; các nhóm theo update, insert, locked, unchanged |
| G7 | commit ECUS có 2 dòng insert trùng tờ đã xóa mềm, restoreDeleted false | 2 dòng không có trong entries gửi kho; imported giảm 2; skipped tăng 2; deletedSkipped 2; restored 0 |
| G8 | như G7 nhưng không gửi restoreDeleted | hành vi cũ: khôi phục; deletedSkipped 0 |
| G9 | file-commit restoreDeleted false | giống G7 |
| G10 | commit dùng ảnh chụp + restoreDeleted false | vẫn dùng ảnh chụp (usedPreviewSnapshot true) và bỏ đúng 2 dòng |
| G11 | schema route | restoreDeleted nhận boolean, giá trị khác ⇒ 400 |

Done when: test đã chạm xanh khi chạy riêng (gồm `declarationsImportPreviewPayload.test.js`, `declarationsImportPreviewSnapshotReuse.test.ts`, `declarationsImportPlan.test.ts`); `typecheck:server-v4`, `lint:server-v4` exit 0.
Báo cáo: `.tmp/agent-report-lot-g.tmp.md`.

## Lô H — giao diện đợt 3: bảng xem trước + lựa chọn khôi phục (design §8.2, §9.2)

Phạm vi: `src/components/importWorkspace/importWizard/**`, `importWorkspaceTypes.ts`, `importWorkspaceApi.ts` (chỉ kiểu body commit), `importWorkspaceCopy*.ts`, test `tests/importWizard*.test.tsx`, `tests/importWorkspace.copy.test.tsx`, `tests/importWorkspace.api.test.tsx`, `tests/importWorkspace.a11y.test.tsx`.
Không được: máy chủ, `settings/**`.

| # | Kịch bản (API giả) | Kỳ vọng |
|---|---|---|
| H1 | summary unchanged 56, rowsByAction.unchanged 56, lọc «Không đổi» | hiện 56 dòng (bảng phân trang), không có dòng «Đang hiển thị …/… dòng ở trạng thái này» |
| H2 | summary toInsert 2165, rows insert 1577, lọc «Thêm mới» | có «Đang hiển thị 1.577/2.165 dòng ở trạng thái này. Số liệu tổng tính trên toàn bộ dữ liệu.» |
| H3 | rowsTruncated true | câu mới «… dòng, chia đều theo trạng thái …» |
| H4 | summary.restored 1, bước Xác nhận | có checkbox «Khôi phục 1 tờ khai đã xóa (vẫn còn trong dữ liệu nguồn)» đang bật + chữ nhỏ; restored 0 ⇒ không có |
| H5 | bỏ chọn rồi Bắt đầu nhập (ECUS) | body commitEcus có restoreDeleted false; hộp thoại/dòng tổng trừ 1 tờ thêm mới |
| H6 | như H5 nguồn file | body commitFile có restoreDeleted false |
| H7 | giữ chọn | body có restoreDeleted true (hoặc không gửi) |
| H8 | result.deletedSkipped 1 | màn kết quả có «Đã bỏ qua 1 tờ khai đã xóa (không khôi phục).»; 0 ⇒ không có |
| H9 | a11y (axe) bước Xác nhận có checkbox | 0 vi phạm |

Done when: test đã chạm xanh khi chạy riêng; eslint 0 lỗi; `typecheck:frontend` exit 0.
Báo cáo: `.tmp/agent-report-lot-h.tmp.md`.

## Lô I — máy chủ + tính điểm: phân luồng (design §10.1, §10.2)

Phạm vi: `server-v4/src/**`, `tests/server-v4/**`, `packages/domain/src/**` (+ `.d.ts` cạnh file JS đã sửa), `src/lib/rules.js`, test domain/rules tương ứng trong `tests/`. Không được: `src/components/**`, `apps/**`, `scripts/**`, `.cutover/**`.

| # | Kịch bản | Kỳ vọng |
|---|---|---|
| I1 | `normalizeCustomsChannel` với `'Xanh'`, `'VÀNG'`, `' Đỏ '`, `'Do'`, `'x'`, `'red'`, `''`, `null`, `'tím'` | `xanh`, `vang`, `do`, `do`, `xanh`, `do`, `''`, `''`, `''` |
| I2 | migration 029 chạy 2 lần trên pool giả/SQLite | không lỗi; có cột `customs_channel` mặc định `''` |
| I3 | `buildDefaultEcusQuery(null)` | có `md.PLUONG` trong `base` và `phan_luong` ở SELECT ngoài; vẫn đúng 1 `ORDER BY` cuối |
| I4 | cấu hình lưu có truy vấn mặc định đời trước (bản lô A–F) | runner chạy truy vấn mới (có `phan_luong`) |
| I5 | ánh xạ dòng ECUS `phan_luong: 'Vang'` | bản ghi `customs_channel: 'vang'` |
| I6 | tờ đang `do`, nguồn sau `phan_luong: ''` | giữ `do`, không tính là cập nhật |
| I7 | tờ đang `vang`, nguồn sau `'Do'` | cập nhật thành `do` (changedFields có `customs_channel`) |
| I8 | tờ đã rà soát (khóa) đang `''`, nguồn có `'Xanh'` | được bổ sung `xanh` (reviewedFilled) |
| I9 | kho PostgreSQL (pool giả) và SQLite: ghi rồi đọc | `customs_channel` khứ hồi đúng |
| I10 | tính KPI 1 tờ `do`, quy tắc `channel { enabled: true, xanh: 0, vang: 0.1, do: 0.3 }` | điểm = điểm cũ + 0.3, ở cả `reportingKpiComputation.js` và `src/lib/rules.js` (cùng một bộ dữ liệu, cùng kết quả) |
| I11 | quy tắc không có `bonuses.channel` hoặc mọi mức 0 | điểm từng tờ khai y hệt trước thay đổi (so trên bộ dữ liệu mẫu có đủ 3 luồng) |
| I12 | `channel.enabled: false` | không cộng |
| I13 | tờ `customs_channel: ''` | không cộng |
| I14 | `explainKPI` tờ `vang`, mức vàng 0.1 | có phần `{ key: 'channel', label: 'Phân luồng Vàng', points: 0.1 }` sau phần C/O; mức 0 ⇒ không có phần này |
| I15 | file-preview/file-commit có trường `phan_luong: 'Đỏ'` | bản ghi `customs_channel: 'do'` |

Done when: test đã chạm xanh khi chạy riêng (gồm các test hiện có của `reportingKpiComputation`, `kpiExplain`, `rules`, `ecusDefaultQueryShape`, `ecusCoCodeQuery`, `declarationsImportUpdates`/merge, migration); `typecheck:server-v4`, `typecheck:frontend`, `lint:server-v4` exit 0.
Báo cáo: `.tmp/agent-report-lot-i.tmp.md`.

## Lô J — giao diện: khối phân luồng ở Quy tắc KPI + cột Excel (design §10.1 phần Excel, §10.3)

Phạm vi: `src/components/rules-editor/**`, `src/components/importWorkspace/importWizard/importTemplate.ts`, `src/components/importWorkspace/importWizard/excelImportParsing.ts` (và file copy tiêu đề cột nếu có), test giao diện tương ứng trong `tests/`. Không được: máy chủ, `packages/**`, `src/lib/rules.js`.

| # | Kịch bản | Kỳ vọng |
|---|---|---|
| J1 | bộ quy tắc có `channel { enabled: true, xanh: 0, vang: 0.1, do: 0.3 }` | khối "Cộng điểm theo phân luồng" hiện 3 ô đúng giá trị, công tắc Bật |
| J2 | bộ quy tắc không có `channel` | Bật + 0/0/0 |
| J3 | gõ `0.15` vào Luồng đỏ | `onChange` nhận `bonuses.channel.do = 0.15`, các trường khác giữ nguyên |
| J4 | tắt công tắc | `bonuses.channel.enabled = false` |
| J5 | `ruleDiff` giữa 2 bộ khác mức đỏ 0 → 0.3 | có dòng `Phân luồng · Luồng đỏ` 0 → 0,3 (định dạng số như các dòng C/O) |
| J6 | mẫu Excel tải về | có cột cuối `Phân luồng` |
| J7 | file Excel có cột `Phân luồng` giá trị `Vàng` | dòng gửi lên có `phan_luong: 'Vàng'` |
| J8 | file không có cột | dòng không có `phan_luong` (hoặc rỗng), không lỗi |
| J9 | ô số có nhãn truy cập đúng 3 nhãn ở design §10.3; axe khối quy tắc 0 vi phạm (nếu khu này có test axe) |

Done when: test đã chạm xanh khi chạy riêng; eslint file đã sửa 0 lỗi; `typecheck:frontend` exit 0.
Báo cáo: `.tmp/agent-report-lot-j.tmp.md`.

## Lô L — máy chủ đợt 5: luồng trong API trang Tờ khai + phiếu huỷ trừ điểm tờ (design §11.1, §11.2)

Phạm vi: `server-v4/src/**`, `tests/server-v4/**`, `packages/domain/src/**` (chỉ khi cần hàm dùng chung, kèm `.d.ts`). Chỉ đọc: `packages/backend-shared/**`. Không được: `src/**`, `apps/**`, `scripts/**`, `.cutover/**`.

| # | Kịch bản | Kỳ vọng |
|---|---|---|
| L1 | trang Tờ khai: danh sách + chi tiết với tờ có `customs_channel = 'do'` | cả hai trả `customs_channel: 'do'`; tờ không có ⇒ `''` |
| L2 | tạo phiếu `cancel_staff`, 1 tờ có điểm KPI 0,8 theo quy tắc ngày tờ | `unitPoints −1,5`, `quantity 1`, `declarationPoints 0,8`, `totalPoints −2,3` |
| L3 | 2 tờ, điểm 0,8 và 1,2 | `quantity 2`, `declarationPoints 2`, `totalPoints −5` |
| L4 | 2 tờ khác ngày, rơi vào 2 bộ quy tắc khác nhau | mỗi tờ tính theo bộ quy tắc của ngày nó (test có 2 bộ quy tắc khác điểm gốc) |
| L5 | tờ tham chiếu không tồn tại | tờ đó 0 điểm, không lỗi |
| L6 | `cancel_customer`, `correction_staff` | `declarationPoints null`, tổng như cũ |
| L7 | người có `adjustOverridePoints` gửi `totalPoints −9` | `totalPoints −9`, `declarationPoints` vẫn lưu giá trị tính |
| L8 | sửa phiếu đổi tờ tham chiếu | tính lại `declarationPoints` và `totalPoints` |
| L9 | kho PostgreSQL (pool giả) + SQLite: ghi rồi đọc phiếu | `declarationPoints` khứ hồi đúng; phiếu cũ không có ⇒ `null` |
| L10 | migration 030 chạy 2 lần | không lỗi |
| L11 | `declaration-lookup` | mỗi kết quả có `kpiPoints` đúng cách tính L2 |
| L12 | nhập phiếu từ Excel loại `cancel_staff` có số tờ | cùng kết quả L2 |
| L13 | báo cáo KPI tháng có phiếu L2 đã duyệt | tổng điểm điều chỉnh của nhân viên giảm đúng 2,3 |

Done when: test đã chạm xanh khi chạy riêng (gồm các test phiếu điểm/kpi-adjustments hiện có); `typecheck:server-v4`, `lint:server-v4` exit 0.
Báo cáo: `.tmp/agent-report-lot-l.tmp.md`.

## Lô K — giao diện đợt 5 (design §11.3, §11.4, §11.5)

Phạm vi: `src/components/declarations/**`, `src/components/rules-editor/**`, `src/components/point-slips/**`, test giao diện tương ứng trong `tests/`, `tests/helpers/mockApiState.js`. Không được: máy chủ, `packages/**`, `src/lib/rules.js`.

| # | Kịch bản (API giả) | Kỳ vọng |
|---|---|---|
| K1 | hàng `customs_channel: 'vang'` | cột `Luồng` (sau `Loại hình`) hiện chấm + `Vàng`; `''` ⇒ `—` |
| K2 | xuất Excel danh sách | có cột `Luồng` với chữ `Xanh`/`Vàng`/`Đỏ`/rỗng |
| K3 | panel chi tiết tờ `do` | dòng `Phân luồng` = `Đỏ` |
| K4 | tab Điểm KPI, tờ `do`, quy tắc `channel { enabled: true, do: 0.3 }` | có dòng `Phân luồng Đỏ` +0,3 |
| K5 | khối phân luồng | 1 hàng: `Bật`, `Luồng xanh`, `Luồng vàng`, `Luồng đỏ`; gợi ý nguyên văn §11.4 nằm dưới tiêu đề; 3 ô có `aria-describedby` tới gợi ý; ô số dùng cùng class container với ô C/O |
| K6 | form phiếu `Huỷ tờ khai · Do lỗi nhân viên`, chọn 1 tờ `kpiPoints 0.8` | có dòng gợi ý §11.5; xem trước `1 lần × −1,5`, `Điểm của tờ khai: −0,8`, tổng `−2,3 điểm` |
| K7 | form loại `Do lỗi khách hàng` | không có dòng gợi ý và dòng điểm tờ khai |
| K8 | chi tiết phiếu `declarationPoints 0.8` | dòng `Điểm của tờ khai bị trừ: −0,8`; `null` ⇒ không có |
| K9 | tab Điểm KPI chi tiết tờ khai có phiếu `declarationPoints 0.8` | dòng `Điểm của tờ khai bị trừ: −0,8` trong mục phiếu |
| K10 | axe trên khối quy tắc + form phiếu (nếu khu có test axe) | 0 vi phạm |

Done when: test đã chạm xanh khi chạy riêng; eslint file đã sửa 0 lỗi; `typecheck:frontend` exit 0.
Báo cáo: `.tmp/agent-report-lot-k.tmp.md`.

## Nghiệm thu (phiên chính, không giao)

- N1. Soi diff từng lô; chạy lại test đã chạm; `pnpm lint`; hai typecheck.
- N2. `pnpm run build:server-v4`, khởi động lại API 5001, `node .cutover/accept-ecus-import-speed-api.mjs` 10/10; thêm script API cho hồ sơ + Mã C/O trên kho thử (tạo hồ sơ `ACCEPT …` rồi xóa; đếm trước/sau).
- N3. Đối chiếu SQL sinh từ Mã C/O mặc định với bản HEAD trên ECUS thật (dấu vân tay `CHECKSUM_AGG`).
- N4. Tự đi cả luồng trên giao diện 4180 (kiểm tra → nhập → tiến trình → kết quả; cấu hình hồ sơ) trước khi mời Lan.
- N5. `pnpm test:safe:all` trước khi commit; commit khi Lan bảo; không push.
