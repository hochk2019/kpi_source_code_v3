# ecus-import-overhaul — Thiết kế (hợp đồng)

Câu chữ người dùng thấy ghi nguyên văn ở đây. Câu nào không có trong file này thì người thực thi KHÔNG tự đặt: dừng và báo.

## 1. Đã có sau lô A (hợp đồng máy chủ cho lô B)

`GET /api/v4/declarations/imports/ecus-jobs/:jobId` → `{ ok, job }`, `job` có thêm:

```ts
job.step: 'connecting' | 'querying' | 'planning' | 'writing' | 'finalizing' | 'completed' | 'failed'
job.progress: number            // 0..1, số thật
job.detail?: {                   // chỉ có khi job đang chạy; là sự kiện MỚI NHẤT
  stage: 'querying' | 'planning' | 'writing' | 'finalizing';
  written?: number; total?: number;   // chỉ ở stage 'writing'
  fetched?: number; fromSnapshot?: boolean; // chỉ ở stage 'planning'
}
job.error?: { message: string; code?: string; number?: number; stage?: 'querying' | 'planning' | 'writing' | 'finalizing' }
job.result?.usedPreviewSnapshot?: boolean
```

Bảng step → progress: `connecting 0`, `querying 0.05`, `planning 0.2`, `writing 0.2 + 0.7·written/total`, `finalizing 0.92`, `completed 1`. Khi commit dùng ảnh chụp thì KHÔNG có bước `querying`.

## 2. Lô B — giao diện tiến trình và thất bại (wizard nhập, nguồn ECUS)

### 2.1 Trạng thái wizard

`ImportWizardState['job']` thêm `detail?: ImportJob['detail']` và `fromSnapshot?: boolean`. Sự kiện `JOB_UPDATED` mang `detail`; reducer đặt `fromSnapshot = true` khi thấy `detail.fromSnapshot === true` và GIỮ cờ đó ở các lần cập nhật sau (vì `detail` chỉ là sự kiện mới nhất). `ImportJob` (types) thêm `detail`, `error.stage`; `ImportCommitResult` thêm `usedPreviewSnapshot?: boolean`. `jobFailureError` chuyển `job.error.stage` sang trường MỚI `ImportUiError.failedStage?: string` (trường `stage` sẵn có của `ImportUiError` mang nghĩa khác — giữ nguyên).

### 2.2 `ImportProgressStep` (nguồn ECUS)

Giữ tiêu đề, thanh `role="progressbar"`, dòng thời gian đã chạy, nút "Chạy nền" như hiện có. Thêm:

1. Dòng trạng thái (thay nhãn bước hiện tại) theo `job.step`:

| step | Câu |
|---|---|
| chưa có / `connecting` | `Đang chuẩn bị…` |
| `querying` | `Đang truy vấn dữ liệu ECUS…` |
| `planning` có `detail.fetched` | `Đang đối chiếu {count} tờ với dữ liệu hiện có…` |
| `planning` không có số | `Đang đối chiếu với dữ liệu hiện có…` |
| `writing` có `detail.written/total` | `Đang ghi tờ khai: {written}/{total}` |
| `writing` không có số | `Đang ghi tờ khai…` |
| `finalizing` | `Đang hoàn tất: đăng ký MST mới, đối chiếu giấy phép, ghi nhận máy truyền…` |
| giá trị khác | giữ câu chung hiện có (`IMPORT_COPY.progress.running`) |

Số dùng `formatCount` (vi-VN).

2. Danh sách 4 bước dạng `<ol>` (không phải stepper điều hướng), ngay dưới thanh tiến trình, mỗi mục có trạng thái xong / đang làm / chưa làm:

| # | Nhãn | Đang làm khi step = | Xong khi step ở sau |
|---|---|---|---|
| 1 | `Lấy dữ liệu` | `connecting`, `querying` | `planning` trở đi |
| 2 | `Đối chiếu` | `planning` | `writing` trở đi |
| 3 | `Ghi tờ khai` | `writing` | `finalizing` trở đi |
| 4 | `Hoàn tất` | `finalizing` | `completed` |

Mục đang làm: `aria-current="step"`, chữ `text-ds-text-primary` đậm, biểu tượng `LoaderCircle` (motion-safe spin). Mục xong: biểu tượng `Check`, chữ `text-ds-text-secondary`. Mục chưa làm: biểu tượng `Circle`, chữ `text-ds-text-muted`. Mỗi mục có chữ ẩn cho trình đọc màn hình: `(đã xong)` / `(đang làm)` / `(chưa làm)`. Không dùng màu làm tín hiệu duy nhất. Mục 3 khi đang làm hiện thêm `{written}/{total} tờ` (tabular-nums).

3. Khi `job.fromSnapshot === true`: một dòng `text-sm text-ds-text-secondary` dưới danh sách: `Dùng lại dữ liệu đã kiểm tra, không truy vấn lại ECUS.`

Nguồn file không đổi gì.

### 2.3 `ImportResultPanel` khi thất bại (nguồn ECUS)

Dưới `ImportErrorSummary`, thêm theo `error.failedStage` / `error.code`:

| Điều kiện | Câu (mỗi câu một `<p class="text-sm text-ds-text-secondary">`) |
|---|---|
| `failedStage` ∈ `querying`, `planning`, `writing` HOẶC `code === 'preview_stale'` | `Không có tờ khai nào được ghi.` |
| `failedStage === 'finalizing'` | `Tờ khai đã được ghi, nhưng bước hoàn tất gặp lỗi. Hãy mở danh sách tờ khai để kiểm tra.` |
| có `failedStage` | thêm dòng `Lỗi ở bước: {tên bước}` với tên bước: `querying` → `Lấy dữ liệu`, `planning` → `Đối chiếu`, `writing` → `Ghi tờ khai`, `finalizing` → `Hoàn tất` |
| không có `failedStage` và code khác `preview_stale` | không thêm gì (không khẳng định điều chưa biết) |

Câu `atomicNote` của nguồn file giữ nguyên.

### 2.4 Khóa copy mới (đặt cạnh nhóm `progress` / `result` hiện có)

`progress.ecus.preparing`, `.querying`, `.planning`, `.planningCount`, `.writing`, `.writingCount`, `.finalizing`, `.fromSnapshot`; `progress.stages.fetch|plan|write|finish`; `progress.stageState.done|active|pending`; `result.ecusNothingWritten`, `result.ecusFinalizeFailed`, `result.failedStage`. Các test "copy" hiện có (`importWorkspace.copy.test.tsx`…) phải cập nhật cho khớp.

## 3. Lô C — máy chủ

### 3.1 Runner đọc cấu hình đã lưu (R5)

`createDefaultCoDiscrepancyRunner(reader, options?: { loadConfig?: () => Promise<EcusSyncConfigDocument | null>; loadCoCodes?: () => Promise<CoCodeConfigDocument | null> })`.
Mỗi lần `fetch` / `fetchInventory` / `fetchOperators`: `stored = await options.loadConfig?.()`; có thì `normalizeEcusSyncConfig(stored, { connectionDefaults: RUNNER_CONNECTION_DEFAULTS })`, `null`/lỗi thì giữ cách cũ (`readLegacyEcusSyncConfig`). `declarationsRoutes.ts` và `build-v4-app.ts` (router `ecus-operators`) truyền `loadConfig: () => store.readEcusSyncConfig()`, `loadCoCodes: () => store.readCoCodeConfig()`. `legacyCompatRoutes.ts` cũng vậy nếu nó tự tạo runner.
Mật khẩu rỗng trong cấu hình vẫn rơi về `ECUS_SQL_PASSWORD` như hiện nay (`buildSqlConnectionConfig`) — không đổi.

### 3.2 Hồ sơ kết nối (R6, L2, T1, T6)

Tài liệu `EcusSyncConfigDocument` thêm:

```ts
profiles: EcusConnectionProfile[];   // 1..10
activeProfileId: string;
type EcusConnectionProfile = { id: string; name: string; connection: EcusSyncConnectionConfig; updatedAt: string | null; updatedBy: string | null };
```

`normalizeEcusSyncConfig`: tài liệu chưa có `profiles` ⇒ `profiles = [{ id: 'default', name: 'Mặc định', connection: <connection gốc> }]`, `activeProfileId = 'default'`. `activeProfileId` không khớp hồ sơ nào ⇒ lấy hồ sơ đầu. Sau normalize, `connection` gốc LUÔN bằng `connection` của hồ sơ đang dùng. `PUT /imports/ecus-config` có `connection` ⇒ cập nhật hồ sơ đang dùng (giữ nguyên hành vi `preservePassword`).

Route mới (đều cần quyền `syncManage`, lỗi theo phong bì hiện có của module):

| Route | Body | Trả | Lỗi |
|---|---|---|---|
| `GET /imports/ecus-profiles` | – | `{ ok, profiles: ProfileView[], activeProfileId }` | 403 |
| `POST /imports/ecus-profiles` | `{ name, connection }` | 201 `{ ok, profile, profiles, activeProfileId }` | 400 `invalid_profile_name`; 409 `profile_name_taken`; 409 `profile_limit` |
| `PUT /imports/ecus-profiles/:id` | `{ name?, connection?, preservePassword? }` | `{ ok, profile, profiles, activeProfileId }` | 404 `profile_not_found`; 400/409 như trên |
| `DELETE /imports/ecus-profiles/:id` | – | `{ ok, profiles, activeProfileId }` | 404; 409 `profile_active` (đang dùng); 409 `profile_last` (hồ sơ cuối) |
| `POST /imports/ecus-profiles/:id/activate` | – | `{ ok, profiles, activeProfileId }` | 404 |
| `POST /imports/ecus-profiles/:id/test` | – | `{ ok, database }` (cùng dạng `database` của `/imports/ecus-status`) | 404 |

`ProfileView = { id, name, isActive, connection: <như formatEcusSyncConfigForClient: không có password, có hasPassword>, updatedAt, updatedBy }`.
`id` mới: `profile-<randomUUID>`. Tên: trim, 1..60 ký tự, so trùng không phân biệt hoa thường.
`GET /imports/ecus-status` và `GET /imports/ecus-config`: `config` thêm `activeProfile: { id, name }` (và `profiles` dạng `ProfileView[]`).
`activate` và `PUT`/`DELETE` thành công ⇒ gọi `onSourceChanged()`; `declarationsRoutes.ts` nối nó vào `importService.clearPreviewSnapshots()` (thêm `ImportSnapshotCache.clear()`). Ghi nhật ký hoạt động theo cách module đang ghi khi lưu cấu hình (nếu có).

### 3.3 Mã C/O có tác dụng (R7, T4)

Trong `ecusSyncConfig.ts`:

```ts
export function buildDefaultEcusQuery(coCodes?: { whitelist?: unknown; blacklist?: unknown } | null): string
export const DEFAULT_ECUS_QUERY = buildDefaultEcusQuery(null); // PHẢI giống từng ký tự bản hiện tại
```

(Sửa 2026-12-17 16:25 sau khi lô C dừng đúng luật: bảng dưới đã khớp `isPreferentialCode` của `packages/domain/src/co.js` — có whitelist thì blacklist bị BỎ QUA. Đây là bản chốt, không dừng nữa.)

- Chuẩn hóa mã (như `normalizeCode` của `co.js`): `String(x).trim().toUpperCase()`, xóa mọi ký tự ngoài `A-Z0-9`, rồi CẮT còn 3 ký tự đầu (SQL so theo 3 ký tự đầu); bỏ chuỗi rỗng, bỏ trùng, giữ thứ tự xuất hiện. Sau chuẩn hóa mã chỉ còn chữ/số nên chèn vào SQL dạng `'MÃ'` là an toàn; tuyệt đối không chèn chuỗi chưa chuẩn hóa.
- Blacklist rỗng sau chuẩn hóa ⇒ dùng mặc định `['B01', 'B02', 'B03', 'B30']` (đúng thứ tự này để chuỗi mặc định không đổi).
- Biểu thức mã của dòng hàng (đặt tên `CODE3`): `LEFT(UPPER(LTRIM(RTRIM(CAST(h.TS_XNK_MA_BT AS nvarchar(10))))), 3)`.
- Whitelist rỗng: dòng là C/O khi `CODE3 LIKE 'B%' AND CODE3 NOT IN (<blacklist>)` — đúng dạng hiện tại.
- Whitelist có mã: dòng là C/O khi `CODE3 IN (<whitelist>)`; blacklist bị bỏ qua (màn hình đã chặn lưu khi một mã nằm ở cả hai danh sách).

Runner: cấu hình hiệu lực có `query === DEFAULT_ECUS_QUERY` ⇒ dùng `buildDefaultEcusQuery(await loadCoCodes())`; truy vấn tùy biến ⇒ giữ nguyên. `updateCoCodeConfig` thành công ⇒ `onSourceChanged()`.

### 3.4 Gỡ Đối soát C/O (R8, L1)

Gỡ: 3 route `/imports/co-discrepancy*`, schema của chúng, các method controller/service `readCoDiscrepancy` / `updateCoDiscrepancyConfig` / `runCoDiscrepancy` và hàm phụ chỉ chúng dùng; kiểu + hàm `CoDiscrepancyConfig*` / `CoDiscrepancyState*` trong `declarationCoMonitoring.ts`; method kho `read/writeCoDiscrepancyConfig`, `read/writeCoDiscrepancyState` ở interface và mọi kho (PostgreSQL, SQLite, noop); đường tương ứng trong `legacy-compat`. Mọi nơi khác còn tham chiếu (admin overview, log, module catalog…) phải được liệt kê bằng grep và xử lý trong cùng lần sửa.
GIỮ: mọi thứ của Mã C/O (`readCoCodeConfig`, `updateCoCodeConfig`, route `/imports/co-codes`), tên kiểu `CoDiscrepancyRunner` và tên file `ecusCoDiscrepancyRunner.ts` (đổi tên là việc khác), tài liệu `co_discrepancy_state_v1` đã có trong DB (không đụng dữ liệu).
Test: xóa các ca chỉ kiểm Đối soát (ví dụ các ca `reports a mismatch…` trong `declarationsEcusCoCount.test.ts`), giữ các ca map `co_count_num`. Ghi danh sách test đã xóa vào báo cáo.

## 4. Lô D — giao diện Cấu hình nguồn

### 4.1 Gỡ mục Đối soát C/O

Xóa mục `coMonitor` khỏi `importSettingsSections.ts`, `ImportSettingsTab.tsx`; xóa `CoDiscrepancyMonitorForm.tsx`, `coMonitorValidation.ts`, 3 method API, kiểu, copy, test riêng (`importWorkspace.settingsMonitoring.test.tsx`) và phần giả lập tương ứng trong `tests/helpers/mockApiState.js`, `tests/playwright/fixtures.js`. URL cũ `?importSection=coMonitor` rơi về mục đầu (hành vi sẵn có của `resolveSettingsSection`).

### 4.2 Mục "Mã C/O" — chỉ sửa câu gợi ý

Thêm vào cuối câu gợi ý hiện có (`COPY.coCodes.hint`) câu: ` Thay đổi áp dụng cho tờ khai lấy về từ lúc lưu. Với tờ khai đã có, đồng bộ lại khoảng ngày đó sẽ cập nhật số dòng C/O mới, nhưng tờ đang có C/O sẽ không bị đưa về 0.`

(Sửa 2026-12-17 sau khi kiểm luật gộp QĐ-2 ở `declarationsImportService.ts`: giá trị 0 của nguồn sau không bao giờ ghi đè số C/O > 0 đang có. Bản đầu của câu này hứa quá — phiên chính tự sửa chuỗi nếu người thực thi đã chép bản cũ.)

### 4.3 Mục "Kết nối ECUS" — hồ sơ kết nối

API client thêm: `listEcusProfiles()`, `createEcusProfile({ name, connection })`, `updateEcusProfile(id, { name, connection }, preservePassword)`, `deleteEcusProfile(id)`, `activateEcusProfile(id)`, `testEcusProfile(id)`.

Bố cục (trong mục "Kết nối ECUS", thay form đơn hiện tại):

1. Tiêu đề phụ `Hồ sơ kết nối` + nút `Thêm hồ sơ` (biểu tượng `Plus`, `variant="outline"`). Đủ 10 hồ sơ: nút bị vô hiệu, `title`/mô tả `Tối đa 10 hồ sơ.`
2. Danh sách hồ sơ (`role="radiogroup"`, `aria-label="Hồ sơ kết nối"`): mỗi hồ sơ là một nút `role="radio"` chọn hồ sơ để sửa, hiển thị `{tên}` (đậm) và `{máy chủ} · {cơ sở dữ liệu}` (`text-ds-text-secondary`; thiếu máy chủ thì `Chưa nhập máy chủ`). Hồ sơ đang dùng có nhãn `Đang dùng` (badge, kèm biểu tượng `Check`). Hồ sơ đang được chọn để sửa có viền `border-ds-accent`.
3. Form của hồ sơ đang chọn: trường mới đầu tiên `Tên hồ sơ` (bắt buộc), rồi các trường hiện có (Máy chủ SQL Server, Cổng, Cơ sở dữ liệu, Tài khoản, Mật khẩu, Thời gian chờ truy vấn (giây), Mã hoá kết nối, Tin cậy chứng chỉ máy chủ) — giữ nguyên nhãn và kiểm tra hiện có.
4. Hàng nút: `Lưu hồ sơ` (chính) · `Hoàn tác thay đổi` · `Kiểm tra kết nối` · `Dùng hồ sơ này` (chỉ hiện khi hồ sơ chọn KHÔNG phải đang dùng) · `Xóa hồ sơ` (`variant` phá hủy dạng viền; vô hiệu khi là hồ sơ đang dùng, mô tả `Không xóa được hồ sơ đang dùng.`).
   - `Kiểm tra kết nối` và `Dùng hồ sơ này` vô hiệu khi form có thay đổi chưa lưu, mô tả `Lưu hồ sơ trước.`
   - Đổi sang hồ sơ khác khi có thay đổi chưa lưu: dùng đúng cơ chế chặn rời mục hiện có (`onDirtyChange`), không tự chế hộp thoại mới.

Hộp thoại xác nhận (dùng component hộp thoại xác nhận sẵn có của khu này):

| Hành động | Tiêu đề | Nội dung | Nút |
|---|---|---|---|
| Dùng hồ sơ này | `Chuyển sang hồ sơ «{name}»?` | `Nhập tay và đồng bộ tự động sẽ lấy dữ liệu từ máy chủ {server} / {database}.` | `Chuyển hồ sơ` · `Hủy` |
| Xóa hồ sơ | `Xóa hồ sơ «{name}»?` | `Thao tác này không hoàn tác được.` | `Xóa hồ sơ` · `Hủy` |

Toast (`@/shared/toast`, `{ prefix: false }`): `Đã thêm hồ sơ.` · `Đã lưu hồ sơ.` · `Đã chuyển sang hồ sơ «{name}».` · `Đã xóa hồ sơ «{name}».`
Lỗi theo mã: `profile_name_taken` → `Tên hồ sơ đã tồn tại.` (gắn vào trường Tên hồ sơ) · `invalid_profile_name` → `Nhập tên hồ sơ (tối đa 60 ký tự).` · `profile_limit` → `Tối đa 10 hồ sơ.` · `profile_active` → `Không xóa được hồ sơ đang dùng.` · `profile_last` → `Phải còn ít nhất một hồ sơ.` · `profile_not_found` → `Hồ sơ không còn tồn tại. Hãy tải lại trang.`
Hồ sơ mới: tên `Hồ sơ mới` (trùng thì `Hồ sơ mới 2`, `3`…), máy chủ rỗng, cơ sở dữ liệu `ECUS5VNACCS`, tài khoản rỗng, thời gian chờ 120, tùy chọn mặc định như hồ sơ gốc; tạo xong tự chọn hồ sơ đó để sửa.
Kết quả kiểm tra kết nối hiển thị đúng như hiện nay (thành công/thất bại + thông điệp).

### 4.4 Wizard nhập — cho biết đang lấy từ đâu

`EcusSourcePanel`: dưới dòng trạng thái kết nối, một dòng `text-sm text-ds-text-secondary`: `Hồ sơ đang dùng: {name}` (lấy từ `status.config.activeProfile.name`; không có thì không hiện).

## 5. Luật chung cho giao diện

Theo `.devin/skills/kpi-ui-craft/SKILL.md`: token `ds-*`, chữ theo `--ds-*-text`, biểu tượng Lucide, không emoji, tiếng Việt, một `h1` do shell vẽ, toast `{ prefix: false }`, vùng bấm tối thiểu `h-11 sm:h-9` như các nút hiện có, mọi điều khiển có nhãn truy cập được.

## 2.5 (bổ sung 2026-12-17 khi nghiệm thu N4) Hộp thoại xác nhận nhập ECUS

Câu cũ "Hệ thống sẽ lấy lại dữ liệu ECUS…" sai sự thật sau lô A. Câu chốt (`IMPORT_COPY.dialog.descriptionEcus`):
`Hệ thống dùng lại dữ liệu ECUS vừa kiểm tra (khoảng {from} – {to}) và hợp nhất vào danh sách hiện có, không truy vấn lại ECUS. Nếu đã quá 30 phút kể từ lúc kiểm tra, hệ thống sẽ lấy lại dữ liệu và báo nếu có thay đổi. Tờ khai đã rà soát không bị ghi đè.`

## 6. Đợt 2 — danh mục mã C/O (lô E máy chủ, lô F giao diện)

### 6.1 Máy chủ

`GET /api/v4/declarations/imports/co-codes/catalog?months=12` (quyền `syncManage`; `months` nguyên 1..24, mặc định 12, ngoài khoảng ⇒ 400 `bad_request`).
Khoảng: `to` = hôm nay (giờ Việt Nam), `from` = ngày đầu của tháng cách `months - 1` tháng trước (ví dụ 17/12/2026, 12 tháng ⇒ 2026-01-01 … 2026-12-17).

Câu SQL (đã đo trên ECUS thật: 12 tháng 0,73 giây; CHỈ ĐỌC; đặt trong file mới `server-v4/src/modules/declarations/ecusCoCodeCatalogQuery.ts`, không đổi nếu chưa đo lại):

```sql
SELECT LEFT(UPPER(LTRIM(RTRIM(CAST(h.TS_XNK_MA_BT AS nvarchar(10))))), 3) AS code,
       COUNT(*) AS line_count,
       COUNT(DISTINCT h._DToKhaiMDID) AS declaration_count
FROM dbo.DTOKHAIMD AS md WITH (NOLOCK)
INNER HASH JOIN dbo.DHANGMDDK AS h WITH (NOLOCK) ON h._DToKhaiMDID = md._DToKhaiMDID
WHERE md.NGAY_DK >= @from AND md.NGAY_DK <= @to
GROUP BY LEFT(UPPER(LTRIM(RTRIM(CAST(h.TS_XNK_MA_BT AS nvarchar(10))))), 3)
```

Runner thêm `fetchCoCodeCatalog(range): Promise<Array<{ code: string | null; line_count: number; declaration_count: number }>>`, dùng cùng cấu hình hồ sơ đang dùng + giải mã mật khẩu như `fetch` (design §7), cùng pool/timeout.

Phản hồi:

```ts
{ ok: true, catalog: {
  range: { from: string; to: string };
  codes: Array<{ code: string; lineCount: number; declarationCount: number }>; // code đã chuẩn hóa như §3.3 (A-Z0-9, 3 ký tự), bỏ rỗng/null, sắp lineCount giảm dần rồi code tăng dần
  noCodeLineCount: number;      // tổng line_count của dòng code null/rỗng
  totalLineCount: number;       // tổng mọi dòng
  fetchedAt: string;            // ISO
} }
```

Lỗi ECUS (không kết nối được, hết giờ) ⇒ 502 `ecus_unavailable`, `message` là thông điệp lỗi gốc rút gọn ≤ 200 ký tự. Kết quả được nhớ trong RAM 10 phút theo (`activeProfileId`, `months`); `?refresh=1` bỏ qua bộ nhớ; đổi hồ sơ/lưu Mã C/O (`onSourceChanged`) xóa bộ nhớ này.

### 6.2 Giao diện — mục "Mã C/O" (thay hai ô nhập dạng chữ)

API client: `readCoCodeCatalog({ months, refresh })`.
Bố cục:

1. Dòng mô tả: `Bật mã biểu thuế nào được tính là dòng hàng có C/O. Số liệu lấy từ ECUS {months} tháng gần nhất ({from} – {to}).` (ngày dd/mm/yyyy) + nút `Tải lại số liệu` (biểu tượng `RefreshCw`, `variant="outline"`).
2. Dòng chế độ (`text-sm text-ds-text-secondary`):
   - loại trừ: `Chế độ loại trừ: mã bắt đầu bằng B mới xuất hiện sau này sẽ tự được tính là C/O.`
   - chỉ định: `Chế độ chỉ định: chỉ các mã đang bật được tính là C/O; mã mới xuất hiện sẽ không được tính.`
3. Bảng (`<table>`, có `<caption class="sr-only">Mã biểu thuế và cách tính C/O</caption>`): cột `Mã` · `Số dòng hàng` · `Số tờ khai` · `Tính là C/O`. Số theo vi-VN, `tabular-nums`, căn phải. Cột cuối là `Switch` có `aria-label="Tính mã {code} là C/O"`.
   - Hàng: các mã trong `catalog.codes`, cộng các mã có trong cấu hình đã lưu mà không có trong catalog (hiện `—` ở hai cột số, thêm chữ nhỏ `Không thấy trong {months} tháng gần nhất`).
   - Trạng thái công tắc: chế độ loại trừ ⇒ bật khi mã bắt đầu bằng `B` và KHÔNG nằm trong blacklist; mã không bắt đầu bằng `B` ⇒ tắt + vô hiệu + chữ nhỏ `Chỉ mã bắt đầu bằng B mới được tính ở chế độ loại trừ`. Chế độ chỉ định ⇒ bật khi mã nằm trong whitelist.
   - Một hàng cuối không có công tắc: `Dòng không có mã biểu thuế` · `{noCodeLineCount}` · `—` · `Không tính`.
4. Dòng tổng (live, `role="status"`): `Theo lựa chọn hiện tại: {on} / {total} dòng hàng được tính là C/O.` (`on` = tổng lineCount các mã đang bật; `total` = totalLineCount).
5. Câu gợi ý cũ (`COPY.coCodes.hint`) giữ nguyên dưới bảng, bỏ phần `Mỗi dòng một mã. Để trống nếu không dùng.` ở đầu câu (không còn ô nhập).
6. Nút `Lưu cấu hình` · `Hoàn tác thay đổi` như form hiện có (`useSettingsForm`, chặn rời mục khi chưa lưu).
   - Lưu chế độ loại trừ: `whitelist = []`, `blacklist` = các mã đang tắt (chỉ mã bắt đầu B), sắp tăng dần; nếu rỗng gửi `[]` (máy chủ tự dùng mặc định — đúng hành vi hiện có, phải hiện lại danh sách sau lưu theo phản hồi).
   - Lưu chế độ chỉ định: `whitelist` = các mã đang bật, sắp tăng dần; `blacklist` giữ nguyên giá trị đang lưu.
7. Đang tải: dòng `Đang tải số liệu từ ECUS…` (LoaderCircle motion-safe). Lỗi `ecus_unavailable` hoặc lỗi khác: `ImportErrorSummary` cảnh báo `Không lấy được số liệu từ ECUS: {message}. Vẫn có thể bật/tắt các mã đã lưu.` — bảng vẫn hiện các mã trong cấu hình (cột số `—`) và lưu được.

Toast sau lưu: giữ câu hiện có của form cấu hình.

## 7. Đợt 2 — mã hóa mật khẩu ECUS (lô E)

- File mới `server-v4/src/config/secretBox.ts`:
  - `sealSecret(plain: string): string` ⇒ `''` khi rỗng; giá trị đã có tiền tố `enc:v1:` trả nguyên; còn lại AES-256-GCM, IV 12 byte ngẫu nhiên, kết quả `enc:v1:<iv b64url>.<tag b64url>.<ciphertext b64url>`.
  - `openSecret(value: string): { ok: true; value: string } | { ok: false; reason: 'bad_key' | 'malformed' }` ⇒ chuỗi không có tiền tố trả nguyên (dữ liệu cũ dạng thường).
  - `isSealedSecret(value)`.
  - Khóa: `KPI_CONFIG_ENCRYPTION_KEY` (≥ 32 ký tự; khóa AES = SHA-256 của chuỗi). Không có biến ⇒ file `KPI_CONFIG_ENCRYPTION_KEY_FILE` (mặc định `path.resolve(process.cwd(), 'data', 'config-encryption.key')`): có thì đọc (base64, đúng 32 byte, sai ⇒ ném lỗi rõ ràng khi khởi tạo), chưa có thì tạo thư mục + file 32 byte ngẫu nhiên, `mode 0o600`, ghi một dòng log `[config-secret] Đã tạo khóa mã hóa cấu hình mới tại <đường dẫn>. Hãy sao lưu file này cùng cơ sở dữ liệu.` (không in khóa). Khóa nạp lười một lần; có hàm reset cho test.
- Niêm phong khi GHI: `writeEcusSyncConfig` của kho PostgreSQL và SQLite niêm phong `connection.password` và `password` của từng `profiles[].connection` trước khi lưu (một hàm dùng chung `sealEcusConfigSecrets(doc)` đặt trong `ecusSyncConfig.ts`). Đọc ra giữ nguyên chuỗi đã niêm phong; `formatEcusSyncConfigForClient` vẫn không bao giờ trả `password`, `hasPassword` đúng như cũ (chuỗi niêm phong khác rỗng ⇒ true).
- Mở khi DÙNG: một hàm `openEcusConnectionSecrets(config)` trả bản sao có `connection.password` đã giải mã; gọi ở runner (`fetch`, `fetchInventory`, `fetchOperators`, `fetchCoCodeCatalog`) và ở health check / `testProfile` ngay trước khi dựng cấu hình SQL. Giải mã lỗi ⇒ không ném lỗi giải mã ra ngoài: runner ném `DeclarationsHttpError(409, 'ecus_password_unreadable', 'Mật khẩu ECUS đã lưu không giải mã được (khóa mã hóa đã thay đổi). Hãy nhập lại mật khẩu ở Cấu hình nguồn → Kết nối ECUS.')`; health check trả `{ ok: false, state: 'error', code: 'ecus_password_unreadable', message: <câu trên> }`.
- `preservePassword` (giữ mật khẩu cũ khi lưu không gõ mật khẩu) tiếp tục hoạt động: chuỗi niêm phong được giữ nguyên, không niêm phong hai lần.
- Không đổi hành vi rơi về biến môi trường `ECUS_SQL_PASSWORD` khi mật khẩu rỗng.
- Không ghi mật khẩu (dạng thường hay niêm phong) vào log, phản hồi, lỗi.


## 8. Đợt 3 — bảng xem trước chia đều theo trạng thái (lô G máy chủ, lô H giao diện)

Lỗi Lan gặp 17/12: 2.588 dòng, tab «Không đổi» (56) trống vì máy chủ cắt 2.000 dòng đầu theo thứ tự cập nhật → thêm mới → bị khóa → không đổi (367 + 1.633 dòng thêm mới đã hết chỗ).

### 8.1 Máy chủ — toImportPreviewPayload

Thay việc cắt rowsLimit dòng đầu bằng chia đều: gọi L = rowsLimit, c_a = số dòng của từng trạng thái (update, insert, locked, unchanged). Lặp: các trạng thái chưa đủ chia đều phần còn lại (chia nguyên, phần dư cho trạng thái theo thứ tự update, insert, locked, unchanged); trạng thái nào cần ít hơn phần chia thì lấy đủ c_a và phần thừa chia lại cho các trạng thái còn lại. Trong mỗi trạng thái giữ thứ tự nguồn. Kết quả vẫn sắp theo nhóm update, insert, locked, unchanged. rowsTruncated giữ nghĩa cũ (tổng dòng > L). Thêm trường rowsByAction: { update, insert, locked, unchanged } = số dòng THỰC TRẢ của từng trạng thái.

### 8.2 Giao diện — bảng xem trước

- Khi tab đang lọc có số đếm (theo summary) lớn hơn số dòng hiện có của trạng thái đó: hiện phía trên bảng một dòng text-sm text-ds-text-secondary: «Đang hiển thị {shown}/{count} dòng ở trạng thái này. Số liệu tổng tính trên toàn bộ dữ liệu.»
- Câu rowsTruncated cũ («Đang hiển thị {shown}/{total} dòng đầu…») đổi chữ «dòng đầu» thành «dòng, chia đều theo trạng thái»: «Đang hiển thị {shown}/{total} dòng, chia đều theo trạng thái. Số liệu tổng tính trên toàn bộ dữ liệu.»
- Ô thống kê «Bị khóa» thêm dòng gợi ý đã có sẵn reviewLockedHint làm title/aria-describedby nếu chưa có (không đổi câu).

## 9. Đợt 3 — lựa chọn khôi phục tờ khai đã xóa (lô G, lô H)

Lan 17/12: khi nhập gặp tờ khai đã xóa (xóa mềm) mà nguồn vẫn còn, hệ thống tự khôi phục (QĐ-03) nhưng không cho chọn bỏ qua.

### 9.1 Máy chủ

- Yêu cầu commit ECUS (ecus-commit) và file (file-commit) nhận thêm restoreDeleted?: boolean (mặc định true = hành vi hiện tại). Đồng bộ tự động giữ mặc định true.
- restoreDeleted === false: sau khi tính danh sách khóa đã xóa trong các dòng insert, BỎ các dòng đó khỏi commitEntries (không ghi), imported giảm tương ứng, skipped tăng tương ứng, thêm deletedSkipped = số dòng bị bỏ. restored = 0 trong kết quả commit.
- Kết quả commit luôn có deletedSkipped (0 khi không bỏ). Không đổi previewHash, không đổi cách dùng ảnh chụp.

### 9.2 Giao diện

- Bước Xác nhận, chỉ khi summary.restored > 0 (cả nguồn ECUS và file): Checkbox «Khôi phục {count} tờ khai đã xóa (vẫn còn trong dữ liệu nguồn)», mặc định BẬT; dưới có chữ nhỏ text-sm text-ds-text-muted: «Bỏ chọn để giữ các tờ khai này ở trạng thái đã xóa.» Giá trị vào options.restoreDeleted (mặc định true) và gửi theo commit.
- Hộp thoại xác nhận và dòng tổng ở bước Xác nhận khi bỏ chọn: số «thêm mới» trừ đi số tờ bị bỏ (ví dụ «Sẽ thêm mới 122 …» thay vì 123).
- Màn kết quả: khi result.deletedSkipped > 0 thêm dòng text-sm text-ds-text-primary: «Đã bỏ qua {count} tờ khai đã xóa (không khôi phục).»

## 10. Đợt 4 — điểm theo phân luồng Xanh/Vàng/Đỏ (lô I máy chủ + tính điểm, lô J giao diện)

Lan chốt 2026-12-17: dùng phân luồng làm điểm KPI, kiểu CỘNG ĐIỂM CỐ ĐỊNH mỗi tờ khai theo luồng, mặc định 0 (Lan tự sửa sau), nằm ở trang Quy tắc KPI cạnh "Thưởng C/O", có hiệu lực theo ngày áp dụng như mọi quy tắc khác. Tờ nhập từ Excel áp đúng quy tắc khi file có cột "Phân luồng".

### 10.1 Dữ liệu tờ khai

- Giá trị chuẩn lưu trữ: `'xanh' | 'vang' | 'do' | ''` (rỗng = chưa biết).
- Chuẩn hóa (một hàm dùng chung ở `packages/domain`, tên `normalizeCustomsChannel(value)`): bỏ dấu tiếng Việt, trim, chữ thường; `xanh`, `x`, `green` ⇒ `xanh`; `vang`, `v`, `yellow` ⇒ `vang`; `do`, `d`, `red` ⇒ `do`; còn lại ⇒ `''`. (ECUS trả `Xanh`, `Vang`, `Do`.)
- Cột mới `declarations.customs_channel TEXT NOT NULL DEFAULT ''` — migration MỚI `029_declaration_customs_channel.ts` (idempotent, `ADD COLUMN IF NOT EXISTS`), kèm cột SQLite tương ứng. Đi đúng đường dữ liệu mà `customs_office_code` (migration 025, spec `.kiro/specs/hq-office-stats`) đã đi: ánh xạ nhập (`FIELD_ALIASES` thêm `customs_channel: ['customs_channel', 'phan_luong', 'pluong', 'customsChannel']`), ghi/đọc ở kho PostgreSQL + SQLite, bản ghi đọc ra cho báo cáo/tính KPI có trường `customs_channel`.
- Luật gộp QĐ-2: giá trị rỗng của nguồn sau KHÔNG xóa luồng đang có (thêm vào nhóm `keepIfBlankText` và nhóm được bổ sung cho tờ đã rà soát `REVIEWED_FILLABLE_TEXT`); giá trị khác rỗng mới hơn thì ghi đè (ECUS có thể chuyển luồng).
- Câu truy vấn ECUS mặc định thêm cột `phan_luong` lấy từ `md.PLUONG` (CTE `base` + SELECT ngoài, đặt ngay sau `ten_hq`). `isLegacyDefaultEcusQuery` PHẢI nhận cả bản mặc định ngay trước thay đổi này (bản hiện tại của `buildDefaultEcusQuery(null)`) là bản cũ để cấu hình đã lưu tự nâng cấp; truy vấn tùy biến giữ nguyên. Test hình dạng truy vấn cập nhật có chủ đích (ghi rõ trong báo cáo).
- Excel: tiêu đề cột `Phân luồng` (thêm vào cuối mẫu tải về), giá trị gửi lên máy chủ trong trường `phan_luong` (chuỗi nguyên văn); máy chủ chuẩn hóa. File không có cột ⇒ `''` (không xóa luồng sẵn có theo QĐ-2).

### 10.2 Quy tắc KPI

- `rules.bonuses.channel = { enabled: true, label: 'Cộng điểm theo phân luồng', xanh: 0, vang: 0, do: 0 }` trong bộ mặc định (`packages/domain/src/defaultRules.js` và `server-v4/src/modules/kpi-rules/kpiRuleDefaults.ts`). Bộ quy tắc đã lưu không có `channel` ⇒ coi như mọi mức = 0 (không lỗi, không đổi điểm cũ).
- Điểm mỗi tờ khai cộng thêm `Number(channel[customs_channel] || 0)` khi `channel.enabled` và luồng khác rỗng. Áp ở MỌI chỗ đang tính thưởng C/O, giữ cùng thứ tự cộng: `packages/domain/src/reportingKpiComputation.js`, `src/lib/rules.js`, `packages/domain/src/kpiExplain.js` (thêm phần `{ key: 'channel', label: 'Phân luồng {Xanh|Vàng|Đỏ}', points }` khi điểm khác 0, đặt sau phần C/O).
- Không đổi điểm của bất kỳ tờ khai nào khi mọi mức = 0 (đây là điều kiện nghiệm thu chính: báo cáo KPI trước/sau trùng khớp).

### 10.3 Giao diện Quy tắc KPI (`RuleBonusSection.jsx`)

- Dưới khối "Thưởng C/O", khối mới tiêu đề `Cộng điểm theo phân luồng`, công tắc `Bật` như khối C/O, ba ô số dùng `RuleNumberInput` (bước 0.1, nhận số thập phân như "0.1", "0.05"): `Luồng xanh (điểm mỗi tờ khai)`, `Luồng vàng (điểm mỗi tờ khai)`, `Luồng đỏ (điểm mỗi tờ khai)`. Dòng gợi ý `text-sm text-ds-text-muted`: `Cộng thêm vào điểm của mỗi tờ khai theo luồng hải quan. Để 0 nếu không cộng. Tờ khai chưa có thông tin luồng không được cộng.`
- `ruleDiff.js` thêm 4 dòng so sánh: `Phân luồng · Bật`, `Phân luồng · Luồng xanh`, `Phân luồng · Luồng vàng`, `Phân luồng · Luồng đỏ`.
- Hồ sơ cũ không có `channel` hiển thị Bật + 0/0/0.

## 11. Đợt 5 — luồng ở danh sách/chi tiết, sắp lại khối phân luồng, phiếu huỷ do lỗi nhân viên (lô L máy chủ, lô K giao diện)

Lan chốt 2026-12-17 đêm: (1) tờ khai huỷ do lỗi nhân viên chỉ bị trừ khi nhập phiếu ở trang Điểm cộng trừ (đã có ô "Tờ khai liên quan", bắt buộc với nhóm Huỷ tờ khai); phiếu trừ CẢ HAI: điểm KPI của chính tờ khai đó + mức của loại phiếu (mặc định −1,5 mỗi tờ). (2) Danh sách tờ khai có cột luồng; chi tiết tờ khai thấy luồng và phần điểm cộng do luồng. (3) Khối "Cộng điểm theo phân luồng" ở Quy tắc KPI sắp lại cho gọn.

### 11.1 Máy chủ — luồng trong API trang Tờ khai

Hàng danh sách và payload chi tiết của trang Tờ khai (`postgresDeclarationPageStore.ts` và đường SQLite tương ứng nếu có) trả thêm `customs_channel` (`'xanh' | 'vang' | 'do' | ''`). Không thêm bộ lọc, không thêm sắp xếp.

### 11.2 Máy chủ — phiếu "Huỷ tờ khai (do lỗi nhân viên)" trừ cả điểm của tờ

- Chỉ áp cho `optionKey === 'cancel_staff'`. Các loại khác giữ nguyên.
- `declarationPoints` = tổng điểm KPI của từng tờ khai trong `references`, mỗi tờ tính bằng hàm tính điểm dùng chung của báo cáo (`packages/domain/src/reportingKpiComputation.js`) với bộ quy tắc có hiệu lực ở NGÀY của tờ khai — chọn bộ quy tắc đúng cách báo cáo đang chọn (đọc `packages/backend-shared/src/reporting/reportingRuleSelection.js`, chỉ đọc). Tờ không tìm thấy ⇒ 0 điểm. Làm tròn 2 chữ số như `roundSlipPoint`.
- `totalPoints = unitPoints × quantity − declarationPoints` (ví dụ 1 tờ có 0,8 điểm: −1,5 − 0,8 = −2,3). Quyền ghi đè tổng điểm (`adjustOverridePoints`) vẫn thắng như hiện nay.
- Tính lúc tạo và lúc sửa phiếu (ảnh chụp); đổi quy tắc/dữ liệu sau đó không tự cập nhật phiếu cũ.
- Lưu `declarationPoints` (số dương, hoặc `null` với loại phiếu khác) — cột mới `declaration_points NUMERIC(12,2) NULL` bằng migration MỚI `030_slip_declaration_points.ts` (idempotent), kho SQLite theo cách `extra_unit_points` đang làm. Trả `declarationPoints` trong mọi view phiếu (danh sách, chi tiết, hộp thư duyệt) và trong phiếu gắn với tờ khai ở tab Điểm KPI của chi tiết tờ khai.
- `GET .../declaration-lookup` trả thêm `kpiPoints` (số, 2 chữ số) cho từng tờ khai tìm được, cùng cách tính trên, để form xem trước.
- Nhập phiếu từ Excel (`slipImport.ts`) dùng cùng cách tính.

### 11.3 Giao diện — danh sách tờ khai (`DeclTable.jsx`)

- Cột mới `Luồng` ngay sau cột `Loại hình`, cùng mức ẩn/hiện theo bề rộng như cột `Loại hình`, rộng `w-20`.
- Ô: chấm tròn `size-2` + chữ `Xanh` / `Vàng` / `Đỏ` (chấm dùng màu token sẵn có: xanh = success, vàng = warning, đỏ = destructive; chữ dùng `text-ds-text-primary`, không dùng màu làm tín hiệu duy nhất); rỗng ⇒ `—`. Xuất Excel danh sách (`exportDeclarations.js`) thêm cột `Luồng` cùng chữ.
- Panel chi tiết (`DeclDetailPanel.jsx`): thêm dòng thông tin `Phân luồng` với cùng chữ/chấm, đặt cạnh dòng `Loại hình`. Tab `Điểm KPI` đã dùng `explainKPI` nên tự hiện dòng `Phân luồng {Xanh|Vàng|Đỏ}` khi mức > 0 — chỉ cần chắc trường `customs_channel` được truyền vào (thêm test).

### 11.4 Giao diện — khối "Cộng điểm theo phân luồng" (`RuleBonusSection.jsx`) sắp lại

Bố cục giống hệt khối "Thưởng C/O" phía trên:
- Tiêu đề `Cộng điểm theo phân luồng`, ngay dưới là dòng gợi ý `text-sm text-ds-text-muted`: `Điểm cộng thêm cho mỗi tờ khai theo luồng hải quan. Để 0 nếu không cộng. Tờ khai chưa có thông tin luồng không được cộng.`
- MỘT hàng `flex flex-wrap items-end gap-6`: ô `Bật` · `Luồng xanh` · `Luồng vàng` · `Luồng đỏ`; mỗi ô số cùng bề rộng với ô số của khối C/O (dùng đúng class container của ô C/O). Nhãn ngắn đúng 3 chữ trên (bỏ "(điểm mỗi tờ khai)"); tên truy cập của ô giữ nghĩa đầy đủ bằng `aria-describedby` trỏ tới dòng gợi ý.
- Màn hẹp (390 px) các ô tự xuống dòng, không tràn ngang.

### 11.5 Giao diện — phiếu điểm (point-slips)

- Form (`SlipFormPanel.jsx`), khi loại là `Huỷ tờ khai · Do lỗi nhân viên`: dưới ô chọn tờ khai một dòng `text-sm text-ds-text-muted`: `Phiếu này trừ thêm điểm KPI của chính các tờ khai được chọn.` Khung xem trước điểm hiện 3 dòng: `{n} lần × −1,5` (dòng hiện có) · `Điểm của tờ khai: −{x}` · tổng `−{tổng} điểm`; `x` = tổng `kpiPoints` của các tờ đã chọn (từ lookup). Chưa chọn tờ ⇒ không có dòng thứ hai.
- Chi tiết phiếu (`SlipDetailPanel.jsx`) và tab Điểm KPI của chi tiết tờ khai: khi `declarationPoints > 0` thêm dòng `Điểm của tờ khai bị trừ: −{x}`. Số theo vi-VN 1–2 chữ số thập phân như các số điểm hiện có.
