# Implementation Plan: Import Area Redesign (Nhập liệu tờ khai)

## Overview

Kế hoạch gồm 2 phần. Phần 1 sửa 2 lỗi chặn đã tái hiện trên runtime PostgreSQL (đồng bộ ECUS treo, import Excel không ghi). Các phần sau (bổ sung khi hoàn tất review UI) mô tả việc thiết kế lại khu vực import, viết đủ chi tiết để model lập trình mức thấp hơn thực hiện được.

## Tasks

- [x] 1. Sửa lỗi chặn ghi dữ liệu trên runtime PostgreSQL
  - [x] 1.1 Sửa job đồng bộ ECUS kẹt `queued` vĩnh viễn
    - File: `server-v4/src/modules/declarations/postgresDeclarationsImportJobStore.ts`, `server-v4/src/modules/declarations/declarationsImportJobService.ts`.
    - Nguyên nhân gốc (đã tái hiện): `normalizeImportJobRow` dùng `String(row.created_at)`; driver `pg` trả TIMESTAMPTZ là `Date`, nên chuỗi sinh ra có dạng `Wed Nov 18 2026 17:43:23 GMT+0700 (...)`. Khi `runCommitJob` đọc job rồi ghi lại, PostgreSQL báo lỗi 22007. Lần ghi `running` đầu tiên nằm ngoài try/catch và được gọi bằng `void`, nên lỗi thành unhandled rejection; job không bao giờ sang `failed` và UI poll mãi.
    - Sửa: thêm helper `toIsoTimestamp(value)` (Date → ISO; chuỗi parse được → ISO; không hợp lệ → null) cho 4 cột created_at/updated_at/started_at/finished_at; bọc toàn bộ `runCommitJob` trong try/catch, catch ghi job `failed`, nếu ghi tiếp tục lỗi thì chỉ `console.error`; job `queued`/`running` có `updatedAt` cũ hơn 15 phút được trả về và lưu thành `failed` với `error.code = 'job_stale'` và message tiếng Việt.
    - Rà các store `server-v4/src/modules/**/postgres*.ts` khác có cùng mẫu `String(row.<timestamptz>)` rồi ghi lại; sửa nếu có, nêu danh sách.
    - Test: round-trip `Date` → ISO hợp lệ ở tham số ghi; `runCommitJob` không tạo unhandled rejection khi store ném lỗi ở lần ghi đầu; job stale trả `failed` + `job_stale`.
    - _Requirements: 1.1, 1.2, 1.3_

  - [x] 1.2 Sửa import tờ khai từ file Excel không ghi được
    - Nguyên nhân gốc (đã tái hiện bằng request thật): `handleImport` (`src/components/dataImporter/useDataImporterImportFlow.js`) → `saveDeclRows` (`src/lib/declWriteStore.js`) → `writeDeclRows` (`src/lib/storeRuntime.js`) → `setItem('decl_rows_v1', cả mảng)` → `PUT /api/v4/shared-sync/storage/decl_rows_v1`. `writeSharedSyncValue` (`server-v4/src/app/shared-sync/sharedSyncStorage.ts`) chỉ hỗ trợ `team_roster_v1` và `kpi_command_center_pins_v1`, nên trả 404 `Unknown storage key: decl_rows_v1` ở mọi persistence mode.
    - Server: thêm `POST /api/v4/declarations/imports/file-commit` (routes + controller + service `commitFileImport(actor, { rows, fileName, reason })`). Tái sử dụng đúng pipeline `buildImportPlan` + `store.commitImportedDeclarations` của `commitEcusImport` (giữ logic gộp hậu tố và khóa rà soát). Quyền: `importUpload` hoặc `syncManage`, thiếu quyền → 403 tiếng Việt. Validate zod: `rows` là mảng 1..5000 phần tử. Trả `{ ok: true, result: { fetched, imported, updated, skipped, reviewLocked, runAt, actor, reason } }`. Nếu `declarationsImportService.ts` vượt 800 dòng thì tách module mới.
    - Bắt buộc kiểm tra tương thích field: hàng frontend gửi là hàng đã qua `mapRow` của importer (so_tk, so_tk_full, nhanh, mst, date, loai_hinh, licenseCodes/license_codes, num_items, agency/dai_ly, nhan_vien, team, co…). Viết test với hàng đúng shape đó và assert server ghi đúng các field nghiệp vụ; field nào không map thì chuẩn hóa ở frontend trước khi gửi hoặc thêm alias ở server (chọn cách ít ảnh hưởng, nêu lý do).
    - Frontend: `handleImport` gọi endpoint mới qua `fetchWithAuth` (`src/auth/localAuth.js`), không gọi `saveDeclRows`. Thành công → `refreshDeclRowsFromServer` rồi `loadSavedRows`, toast số liệu server trả về. Lỗi HTTP → toast lỗi tiếng Việt kèm message server. Nếu `overwrite` đang bật: thông báo v4 chỉ hỗ trợ hợp nhất rồi tiếp tục merge (giữ checkbox, phần thiết kế lại sẽ bỏ).
    - KHÔNG sửa các đường ghi khác dùng `setItem('decl_rows_v1')` trong task này; chỉ liệt kê file + hàm trong báo cáo.
    - Test server: 200 với `importUpload`, 403 thiếu quyền, 400 body sai, ghi đúng store. Test frontend: gọi đúng URL/method/body, toast lỗi 403/500, không gọi `saveDeclRows`.
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 1.3 Kiểm chứng toàn bộ sau sửa lỗi
    - `pnpm run typecheck:server-v4` exit 0; `pnpm run build:server-v4`; `pnpm exec vitest run tests/server-v4 --environment node`; test frontend importer liên quan.
    - Test fail nào xuất hiện phải xác định pre-existing hay regression bằng `git stash` (AGENTS.md).
    - Không khởi động server, không chạm Docker, không chạm `data/storage.sqlite`.
    - _Requirements: 1.1, 2.1_


- [x] 2. Viết tài liệu thiết kế lại khu vực nhập liệu (đủ chi tiết cho model lập trình mức thấp)
  - [x] 2.1 Viết `requirements.md` dạng EARS
    - File tạo mới: `.kiro/specs/import-area-redesign/requirements.md`. Chỉ viết tài liệu, không sửa code.
    - Requirement 1 và 2 mô tả hành vi đã sửa ở mục 1; Requirement 3 đến 9 mô tả phần thiết kế lại theo dàn ý trong prompt điều phối.
    - _Requirements: 1.1, 2.1, 3.1_
  - [x] 2.2 Viết `design.md`
    - File tạo mới: `.kiro/specs/import-area-redesign/design.md`. Chỉ viết tài liệu, không sửa code.
    - Gồm bảng review (vấn đề, bằng chứng file/dòng, cách sửa), kiến trúc thông tin đích, cây component (file, props, state), máy trạng thái wizard, hợp đồng API từng bước, chuỗi văn bản tiếng Việt, token `--ds-*`, checklist accessibility, breakpoint, danh sách gỡ bỏ, kế hoạch chuyển các đường ghi `decl_rows_v1` còn hỏng.
    - _Requirements: 3.1, 4.1, 5.1, 6.1, 7.1, 8.1_
  - [x] 2.3 Bổ sung `tasks.md` mục 3 trở đi (task lập trình)
    - Chỉ thêm mục mới sau mục 2, không sửa dòng có sẵn. Mỗi task nhỏ, có file, bước làm, tiêu chí nghiệm thu, test, tham chiếu requirement.
    - _Requirements: 3.1, 4.1, 5.1, 6.1, 7.1, 8.1_
  - [x] 2.4 Cập nhật sổ tay, backlog và bead follow-up
    - `task.md` (Active Slice + Handoff), `docs/open-backlog.md`, tạo bead prefix `cng` qua `pnpm bd:safe -- create` cho các follow-up đã biết.
    - _Requirements: 7.6_

- [x] 3. Nền tảng server v4 (Rollout GĐ 0)
  - [x] 3.1 Thêm `withPgTransaction` chạy transaction trên một client riêng
    - File: tạo mới `server-v4/src/persistence/postgresTransaction.ts`; tạo mới `tests/server-v4/postgresTransaction.test.js`.
    - Bước làm:
      1. Export `withPgTransaction<T>(pool, fn: (client) => Promise<T>): Promise<T>` đúng mẫu ở design mục "Server — store vòng đời tờ khai (mới)" (RV-28, mẫu `server-v4/src/migration/migrationEngine.ts:287-291`): `pool.connect()` → `BEGIN` → `fn(client)` → `COMMIT`; lỗi → `ROLLBACK` (nuốt lỗi của chính lệnh rollback) rồi ném lại lỗi gốc; `finally` luôn `client.release()`.
      2. Nhánh fallback: `typeof pool.connect !== 'function'` → chạy `BEGIN`/`COMMIT`/`ROLLBACK` và `fn(pool)` trên chính `pool` (giữ tương thích fake pool của test cũ).
      3. Kiểu tham số `pool`: `Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>` (import type từ `pg`).
    - Nghiệm thu: file ≤ 80 dòng; `pnpm run typecheck:server-v4` exit 0.
    - Test: `tests/server-v4/postgresTransaction.test.js` — (a) `BEGIN`, câu lệnh của `fn`, `COMMIT` chạy trên cùng một client; (b) `fn` ném → `ROLLBACK`, không `COMMIT`, lỗi gốc được ném lại; (c) `release` được gọi ở cả hai nhánh; (d) pool không có `connect` → chạy trên pool.
    - _Requirements: 2.1, 4.8_

  - [x] 3.2 Chuyển 4 hàm transaction của declarations store PostgreSQL sang `withPgTransaction` (RV-28)
    - File: sửa `server-v4/src/modules/declarations/postgresDeclarationsStore.ts`; tạo mới `tests/server-v4/postgresDeclarationsStoreTransaction.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "patchDeclaration|commitImportedDeclarations|markDeclarationsReviewed|unmarkDeclarationsReviewed|PoolLike" server-v4/src tests/server-v4`; liệt kê d=1 caller + test dùng fake pool hoặc mock các hàm này trong báo cáo. Chữ ký 4 hàm không đổi.
      2. Đổi `PoolLike` (`:39`) thành `Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>` (chỉ nới kiểu, caller cũ vẫn hợp lệ).
      3. `patchDeclaration` (`:186-230`), `commitImportedDeclarations` (`:239-283`), `markDeclarationsReviewed` (`:466-485`), `unmarkDeclarationsReviewed` (`:495-514`): bỏ `this.pool.query('BEGIN'|'COMMIT'|'ROLLBACK')`, bọc thân bằng `withPgTransaction(this.pool, async (client) => …)` và đổi mọi `this.pool.query` bên trong thành `client.query`.
      4. File đang 767 dòng: nếu sau khi sửa vượt 800 dòng thì chuyển các hằng SQL sang file mới `server-v4/src/modules/declarations/postgresDeclarationsStoreSql.ts` (giữ nguyên giá trị).
      5. Chạy `rtk grep "query('BEGIN')" server-v4/src` và liệt kê các store khác cùng mẫu trong báo cáo; KHÔNG sửa (follow-up bead, xem Notes).
    - Nghiệm thu: không còn `this.pool.query('BEGIN')` trong file; file ≤ 800 dòng; `tests/server-v4/postgresDeclarationsRoute.test.js` và `tests/server-v4/declarationsStore.test.js` pass.
    - Test: `tests/server-v4/postgresDeclarationsStoreTransaction.test.js` — fake pool có `connect()` trả fake client ghi thứ tự câu lệnh; `commitImportedDeclarations` với 5 hàng, client ném ở hàng thứ 3 → client nhận `BEGIN … ROLLBACK`, không có `COMMIT`, `release` được gọi, `pool.query` không nhận câu lệnh ghi nào (tiêu chí nghiệm thu đo được số 3 của design); nhánh thành công của 4 hàm dùng đúng một client.
    - _Requirements: 2.1, 4.8, 7.3_

  - [x] 3.3 Tách `buildImportPlan` sang `declarationsImportPlan.ts`, thêm bộ đếm và danh sách lỗi
    - File: tạo mới `server-v4/src/modules/declarations/declarationsImportPlan.ts`; sửa `server-v4/src/modules/declarations/declarationsImportService.ts`; tạo mới `tests/server-v4/declarationsImportPlan.test.ts`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "buildImportPlan|ImportPlan\b" server-v4/src tests/server-v4`. Caller đã biết (đổi return type theo kiểu chỉ thêm field, phải liệt kê 100%): `declarationsImportService.ts:126` (preview), `:162` (commit), `declarationsFileImportService.ts:54`; liệt kê thêm test mock.
      2. Chuyển nguyên thân `buildImportPlan` (`declarationsImportService.ts:240-329`) sang `buildDeclarationImportPlan(deps, payload)` với `deps = { store, repository }`; `DeclarationsImportService.buildImportPlan` thành hàm ủy quyền ≤ 3 dòng, chữ ký không đổi.
      3. `ImportPlan` (`:82-91`) thêm `invalid`, `filteredByTaxCode`, `unchanged`, `issues: ImportPlanIssue[]`; giữ `skipped = invalid + filteredByTaxCode + unchanged` (design mục "Server — thay đổi kiểu").
      4. Thêm `describeInvalidImportRow(input, options)` trả `'missing_so_tk' | 'invalid_date' | 'invalid_row'`; `rowNumber = Number(row.source_row_number)` nếu là số nguyên dương, ngược lại `index + 1`; message dùng đúng 3 chuỗi tiếng Việt trong design.
      5. Không đổi quy tắc gộp Hậu tố tờ khai và Khóa rà soát (ngoài phạm vi).
    - Nghiệm thu: `declarationsImportService.ts` còn < 800 dòng; file mới ≤ 400 dòng; `tests/server-v4/declarationsImportSuffixMerge.test.ts` và `tests/server-v4/declarationsFileImportRoute.test.js` pass không sửa.
    - Test: `tests/server-v4/declarationsImportPlan.test.ts` — hàng thiếu `so_tk` → issue `missing_so_tk`; sai ngày → `invalid_date`; MST ngoài `includeTaxCodes` → tăng `filteredByTaxCode`; hàng không đổi → tăng `unchanged`; `rowNumber` lấy từ `source_row_number`; `skipped` bằng tổng 3 bộ đếm.
    - _Requirements: 2.1, 4.4_

  - [x] 3.4 Property test bảo toàn số liệu của import plan (Property 3, phần bảo toàn)
    - File: sửa `tests/server-v4/declarationsImportPlan.test.ts`.
    - Bước làm:
      1. Property `fast-check` (≥ 200 lần chạy): generator hàng hợp lệ, thiếu `so_tk`, thiếu `date`, trùng khóa, MST trong/ngoài bộ lọc; tập tờ khai có sẵn có/không `reviewed` (repository giả trong bộ nhớ).
      2. Assert `rawRows.length = toInsert + toUpdate + unchanged + reviewLocked + invalid + filteredByTaxCode` và `issues.length = invalid`.
      3. Gắn chú thích `**Validates: Requirements 2.1, 4.4**`.
    - Nghiệm thu: property pass ở 200 lần chạy, thời gian < 30 giây; fail → ghi counterexample, không sửa code trong task này.
    - Test: `pnpm exec vitest run tests/server-v4/declarationsImportPlan.test.ts --environment node`.
    - _Requirements: 2.1, 4.4_

  - [x] 3.5 Thêm `toImportPreviewPayload` và chuyển `computeRawRowsHash`
    - File: tạo mới `server-v4/src/modules/declarations/declarationsImportPreviewPayload.ts`; sửa `server-v4/src/modules/declarations/declarationsImportService.ts`; tạo mới `tests/server-v4/declarationsImportPreviewPayload.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "computeRawRowsHash|DeclarationsImportPreviewRow|DeclarationsImportPreviewResponse" server-v4/src tests src`. Caller đã biết của `computeRawRowsHash`: `declarationsImportService.ts:141`, `:153` (định nghĩa `:885-889`); liệt kê d=1 + test mock.
      2. Chuyển `computeRawRowsHash` sang file mới và export; `declarationsImportService.ts` import lại (không đổi thuật toán).
      3. `toImportPreviewPayload(plan, { source, fetched, limited, range, rawRows, rowsLimit })`: tính `action` từng hàng (`insert | update | unchanged | locked`); sắp xếp ổn định theo `update, insert, locked, unchanged`; cắt `rows` theo `rowsLimit` (mặc định 5000) và đặt `rowsTruncated`; cắt `issues` ở 1000 và đặt `issuesTruncated`; tính `summary` (`received, toInsert, toUpdate, unchanged, reviewLocked, invalid, filteredByTaxCode`); `previewHash = computeRawRowsHash(rawRows)` tính trên toàn bộ `rawRows`, không phụ thuộc `rowsLimit` (RV-18).
      4. `DeclarationsImportPreviewRow` thêm `action`; `DeclarationsImportPreviewResponse` thêm `source`, `summary`, `issues`, `issuesTruncated`, `rowsTruncated` (giữ mọi field cũ).
    - Nghiệm thu: payload đúng shape JSON mẫu ở E4; file mới ≤ 200 dòng.
    - Test: `tests/server-v4/declarationsImportPreviewPayload.test.js` — thứ tự sắp xếp; `rowsLimit` cắt `rows` nhưng `summary` và `previewHash` không đổi; > 1000 issue → `issuesTruncated: true`; cùng `rawRows` → cùng hash.
    - _Requirements: 4.4, 4.8_

  - [x] 3.6 Mở rộng `POST /imports/ecus-preview` (E4: `rowsLimit`, `requestTimeout`, `summary`, `previewHash`)
    - File: sửa `server-v4/src/modules/declarations/declarationsRoutes.ts`, `server-v4/src/modules/declarations/DeclarationsController.ts`, `server-v4/src/modules/declarations/declarationsImportService.ts`; tạo mới `tests/server-v4/declarationsEcusPreviewContract.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "ecusImportPreviewSchema|ecusImportPreviewBodySchema|previewEcusImport" server-v4/src tests src`; liệt kê d=1 caller (gồm `src/hooks/useEcusSyncTab.ts` đọc response cũ) + test mock.
      2. `ecusImportPreviewSchema` (`declarationsRoutes.ts:46-56`) thêm `rowsLimit: optionalPositiveInt(5000)` và `requestTimeout: optionalIntInRange(10, 600)` đúng đoạn code ở E4 (sửa RV-19); giữ nguyên nghĩa `limit`.
      3. Controller (`DeclarationsController.ts:115-131`, `:280-307`): thêm `rowsLimit` vào `ecusImportPreviewBodySchema`, truyền `requestTimeout` tới service, trả `preview` dựng bằng `toImportPreviewPayload` kèm `previewHash` (hiện bị bỏ ở `:296-302`).
      4. `previewEcusImport` dùng `toImportPreviewPayload(plan, { source: 'ecus', fetched, limited, range, rawRows, rowsLimit })`.
      5. Xác minh: khi body không gửi `excludeTaxCodes`, `ecusImportRunner.fetch` (`declarationsImportService.ts:220-225`) có tự áp `excludeTaxCodes` của cấu hình ECUS không. Ghi kết luận vào báo cáo; kết luận này quyết định bước 3 của task 7.11.
    - Nghiệm thu: response giữ `rows`, `limited`, `fetched`, `range` để `EcusSyncTab` cũ không vỡ trong giai đoạn song song; `DeclarationsController.ts` ≤ 800 dòng.
    - Test: `tests/server-v4/declarationsEcusPreviewContract.test.js` (supertest qua `buildV4App`, runner giả) — `rowsLimit` chỉ cắt `rows`, `summary.received` vẫn đủ; `previewHash` có trong response và trùng hash mà commit tính; `requestTimeout: 120` tới được runner; `requestTimeout: 5` → 400; field cũ còn nguyên.
    - _Requirements: 4.3, 4.4_

  - [x] 3.7 Thêm `source`, `fileName`, `rowCount` cho Import_Job (migration idempotent)
    - File: sửa `server-v4/src/modules/declarations/declarationsImportJobService.ts`, `server-v4/src/modules/declarations/postgresDeclarationsImportJobStore.ts`, `server-v4/src/modules/declarations/sqliteDeclarationsImportJobStore.ts`; sửa `tests/server-v4/postgresDeclarationsImportJobStore.test.js`; tạo mới `tests/server-v4/sqliteDeclarationsImportJobStore.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "DeclarationsImportJobRecord|normalizeImportJobRow|createCommitJob|toPublicJob|readJobsArray" server-v4/src tests/server-v4`; liệt kê d=1 caller + test mock.
      2. `DeclarationsImportJobRecord` (`declarationsImportJobService.ts:19-41`) thêm `source: 'ecus' | 'file'`, `fileName: string | null`, `rowCount: number | null`; `createCommitJob` đặt `source: 'ecus'`, `fileName: null`, `rowCount: null`; `toPublicJob` trả 3 field này.
      3. PostgreSQL `initialize` (cạnh `ADD COLUMN IF NOT EXISTS step`, `:165-170`): thêm `ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'ecus'`, `... file_name TEXT NULL`, `... row_count INTEGER NULL`; thêm 3 cột vào `UPSERT_IMPORT_JOB_SQL` (`:57-82`), `READ_IMPORT_JOB_SQL`, `LIST_IMPORT_JOBS_SQL` (`:84-97`) và `normalizeImportJobRow` (`source` lạ → `'ecus'`).
      4. SQLite: `readJobsArray` chuẩn hóa `source ?? 'ecus'`, `fileName ?? null`, `rowCount ?? null` (không đổi schema JSON).
    - Nghiệm thu: gọi `initialize` hai lần không lỗi; job cũ thiếu cột/field đọc ra `source: 'ecus'`; `tests/server-v4/declarationsImportJobFailureHandling.test.js`, `tests/server-v4/declarationsImportJobStepProgress.test.js` pass.
    - Test: `tests/server-v4/postgresDeclarationsImportJobStore.test.js` (thêm case: SQL `initialize` có 3 câu `ADD COLUMN IF NOT EXISTS`; round-trip 3 cột; hàng không có `source` → `'ecus'`); `tests/server-v4/sqliteDeclarationsImportJobStore.test.js` (job JSON cũ thiếu field → chuẩn hóa đúng; round-trip `source: 'file'`).
    - _Requirements: 5.1, 5.2_

  - [x] 3.8 Thêm `recordFileImportJob` và `listJobsForActor` vào job service
    - File: sửa `server-v4/src/modules/declarations/declarationsImportJobService.ts`; tạo mới `tests/server-v4/declarationsImportJobService.listForActor.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "listJobs\(|expireStaleJob|DeclarationsImportJobService" server-v4/src tests/server-v4`; liệt kê d=1 caller + test mock. Giữ `listJobs(actor)` cũ.
      2. `recordFileImportJob(job)` (ghi mới hoặc cập nhật job file): ghi qua hàm ghi hiện có của store bản ghi `{ id: 'file-import-job-' + randomUUID(), source: 'file', status, fileName, rowCount, actor, reason, from: '', to: '', includeTaxCodes: [], excludeTaxCodes: [], ownerUsername, startedAt, finishedAt, result, error }` theo E7 bước 3; không có store → no-op.
      3. `listJobsForActor(actor, { limit = 50, source = 'all', status = 'all' })` theo N2: `store.listJobs(200)` → `expireStaleJob` từng job (`:207-236`) → lọc phạm vi (`syncManage` → `scope: 'all'`; chỉ `importUpload` → `scope: 'own'`, giữ job `source === 'file' && ownerUsername === actor.username`) → lọc `source`, `status` (`active` = `queued | running`) → sắp `createdAt` giảm dần → cắt `limit` → `toPublicJob`; trả `{ scope, total, jobs }`. Thiếu cả hai quyền → ném `DeclarationsHttpError(403, 'forbidden', 'Bạn không có quyền xem lịch sử nhập liệu.')`.
      4. File đang 367 dòng; nếu vượt 500 dòng thì tách phần lọc sang `server-v4/src/modules/declarations/declarationsImportJobQuery.ts`.
    - Nghiệm thu: `listJobs(actor)` cũ giữ hành vi; job stale trong danh sách được trả và lưu `failed` + `job_stale`.
    - Test: `tests/server-v4/declarationsImportJobService.listForActor.test.js` — scope `all`/`own`; lọc `source`, `status: 'active'`; `limit`; sắp xếp; stale → `failed`; 403 khi thiếu quyền; `recordFileImportJob` không có store không ném.
    - _Requirements: 5.1, 5.2, 5.4_

  - [x] 3.9 Property test lịch sử theo phạm vi quyền (Property 9)
    - File: sửa `tests/server-v4/declarationsImportJobService.listForActor.test.js`.
    - Bước làm:
      1. Property `fast-check` (≥ 200 lần chạy): tập job ngẫu nhiên (nguồn, `ownerUsername`, trạng thái, `createdAt`) trong store giả bộ nhớ; actor ngẫu nhiên (chỉ `importUpload`, chỉ `syncManage`, cả hai).
      2. Assert: chỉ `importUpload` → mọi job trả về có `source === 'file' && ownerUsername === actor.username` và không sót job thỏa điều kiện (trong giới hạn `limit`); có `syncManage` → nhận mọi job; luôn sắp `createdAt` giảm dần; độ dài ≤ `limit`.
      3. Gắn `**Validates: Requirements 5.1, 5.4**`.
    - Nghiệm thu: property pass; fail → ghi counterexample, không sửa code trong task này.
    - Test: như trên.
    - _Requirements: 5.1, 5.4_

  - [x] 3.10 Thêm route `GET /imports/jobs` (N2)
    - File: tạo mới `server-v4/src/modules/declarations/declarationsImportJobsController.ts`; sửa `server-v4/src/modules/declarations/declarationsRoutes.ts`; tạo mới `tests/server-v4/declarationsImportJobsListRoute.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "buildDeclarationsRouter" server-v4/src tests` (caller đã biết duy nhất: `server-v4/src/app/build-v4-app.ts:303`); chữ ký router không đổi ở task này.
      2. Controller mới: `importJobsQuerySchema` đúng đoạn code N2; `safeParse` thất bại → `DeclarationsHttpError(400, 'invalid_request', 'Tham số lọc lịch sử không hợp lệ.')`; `readActor` → `importJobService.listJobsForActor`; trả `{ ok: true, scope, total, jobs }`; lỗi đi qua cùng cách trả lỗi của `DeclarationsController.ts:613-626`.
      3. Đăng ký `router.get('/imports/jobs', …)` sau `declarationsRoutes.ts:166`, trước `router.get('/', …)` (`:184`).
    - Nghiệm thu: response đúng JSON mẫu N2; 401 khi không có phiên.
    - Test: `tests/server-v4/declarationsImportJobsListRoute.test.js` (supertest qua `buildV4App`, mẫu `tests/server-v4/declarationsFileImportRoute.test.js:1-10`) — 200 `scope: 'all'` với `syncManage`; 200 `scope: 'own'` với chỉ `importUpload`; 403 thiếu quyền (message tiếng Việt); 400 với `limit=0`, `limit=101`, `source=x`, `status=queued`; job thiếu `source` trả `'ecus'`.
    - _Requirements: 5.1, 5.4, 5.5_

  - [x] 3.11 `file-commit` ghi job `source: 'file'` và kiểm `previewHash` (E7)
    - File: sửa `server-v4/src/modules/declarations/declarationsFileImportService.ts`, `server-v4/src/modules/declarations/declarationsRoutes.ts`; sửa `tests/server-v4/declarationsFileImportRoute.test.js`.
    - Bước làm:
      1. Đổi chữ ký constructor `DeclarationsFileImportService(importService, store)` → `(importService, store, jobService?)`. Liệt kê 100% caller bằng `rtk grep "DeclarationsFileImportService" server-v4/src tests` (caller đã biết duy nhất: `declarationsRoutes.ts:130`; test hiện không khởi tạo trực tiếp, xác nhận lại) và present bảng trước khi sửa; caller truyền `importJobService`.
      2. `fileImportCommitBodySchema` thêm `previewHash: z.string().trim().regex(/^[a-f0-9]{32}$/).optional()`.
      3. `commitFileImport` theo 6 bước E7: kiểm quyền → `previewHash` khác `computeRawRowsHash(rows)` → `409 preview_stale` với message ở E7 → ghi job `running` (lỗi ghi job chỉ `console.error`) → `buildImportPlan` + `commitImportedDeclarations` → cập nhật job `completed` + `result` + `finishedAt`, hoặc `failed` + `error: { code, message }` rồi ném lại lỗi.
      4. `result` trong response thêm `jobId`.
    - Nghiệm thu: request không có `previewHash` vẫn chạy như cũ (tương thích luồng v1); file service ≤ 250 dòng.
    - Test: `tests/server-v4/declarationsFileImportRoute.test.js` — `previewHash` sai → 409 `preview_stale` và store không ghi hàng nào; thành công ghi job `source: 'file'`, `status: 'completed'`, `fileName`, `rowCount`; commit lỗi → job `failed` có `error.code`; job store ném khi ghi → import vẫn 200; response có `jobId`.
    - _Requirements: 2.1, 4.8, 5.2_

  - [x] 3.12 Thêm `POST /imports/file-preview` (N1)
    - File: sửa `server-v4/src/modules/declarations/declarationsFileImportService.ts`, `server-v4/src/modules/declarations/DeclarationsController.ts`, `server-v4/src/modules/declarations/declarationsRoutes.ts`; tạo mới `tests/server-v4/declarationsFilePreviewRoute.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "commitFileImport|requireFileImportPermission" server-v4/src tests/server-v4`; liệt kê d=1 caller + test mock.
      2. Thêm `fileImportPreviewBodySchema` đúng đoạn code N1 và `previewFileImport(actor, { rows, fileName, rowsLimit })`: `requireFileImportPermission` → `buildImportPlan({ rawRows: rows })` → `toImportPreviewPayload(plan, { source: 'file', fetched: rows.length, limited: false, range: plan.range, rawRows: rows, rowsLimit: rowsLimit ?? 2000 })`. Không ghi store, không ghi job.
      3. Controller: `previewFileImport(req, res)` cạnh `commitFileImport` (`DeclarationsController.ts:351-369`), trả `{ ok: true, preview }`; 503 `file_import_unavailable` giống commit.
      4. Route `POST /imports/file-preview` với `validateBody(fileImportPreviewBodySchema)`, đặt cạnh route `file-commit`.
    - Nghiệm thu: `preview.previewHash` bằng hash mà `file-commit` tính trên cùng `rows`.
    - Test: `tests/server-v4/declarationsFilePreviewRoute.test.js` — 200 đủ field E4 với `source: 'file'`; store không nhận lời gọi ghi; `issues[].rowNumber` bằng `source_row_number`; 403 thiếu quyền; 400 khi `rows` rỗng hoặc > 5000.
    - _Requirements: 2.2, 4.4_

  - [x] 3.13 Property test số liệu kiểm tra khớp kết quả ghi (Property 3, phần preview–commit)
    - File: sửa `tests/server-v4/declarationsFilePreviewRoute.test.js`.
    - Bước làm:
      1. Property `fast-check` (≥ 200 lần chạy) trên store bộ nhớ hoặc SQLite tạm trong thư mục test (không dùng `data/storage.sqlite`): sinh mảng hàng và tập tờ khai có sẵn; gọi `previewFileImport` rồi `commitFileImport` trên cùng store.
      2. Assert `imported = toInsert`, `updated = toUpdate`, `reviewLocked = summary.reviewLocked`, `skipped = unchanged + invalid + filteredByTaxCode`.
      3. Gắn `**Validates: Requirements 2.1, 4.4, 4.7**`.
    - Nghiệm thu: property pass; fail → ghi counterexample, không sửa code trong task này.
    - Test: như trên.
    - _Requirements: 2.1, 4.4, 4.7_

  - [x] 3.14 Parser JSON 8 MB riêng cho `file-preview`/`file-commit` và handler lỗi body (ĐC-06, RV-27, RV-33)
    - File: tạo mới `server-v4/src/app/largeBodyParser.ts`; sửa `server-v4/src/app/build-v4-app.ts`; tạo mới `tests/server-v4/largeBodyParser.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "express.json|buildV4App" server-v4/src tests/server-v4`; liệt kê test gọi `buildV4App` (d=1) có thể bị ảnh hưởng bởi thứ tự middleware.
      2. File mới theo design mục "Giới hạn kích thước body": `FILE_IMPORT_BODY_LIMIT = '8mb'`; `FILE_IMPORT_BODY_PATHS` (2 path); `requireSessionCookie` (chỉ áp dụng `POST`; thiếu cookie `kpi_session`, đọc qua `getSessionTokenFromRequest` `authShared.ts:230-233` → 401 JSON `auth_required` trước khi đọc body); `bodyParseErrorHandler` (`entity.too.large` → 413 `payload_too_large`; `entity.parse.failed` → 400 `invalid_json`; lỗi khác → `next(err)`); message dùng đúng chuỗi trong design.
      3. `build-v4-app.ts`: chèn `app.use(FILE_IMPORT_BODY_PATHS, requireSessionCookie, express.json({ limit: FILE_IMPORT_BODY_LIMIT }))` trước `app.use(express.json())` (`:154`); thêm `app.use(bodyParseErrorHandler)` sau khi mount mọi router.
    - Nghiệm thu: path khác vẫn giới hạn 100KB; `build-v4-app.ts` ≤ 400 dòng.
    - Test: `tests/server-v4/largeBodyParser.test.js` — body 2MB vào `file-commit` có cookie → không 413; body > 8MB → 413 JSON tiếng Việt; không cookie → 401 trước khi đọc body; body 200KB vào route khác → 413 JSON; JSON hỏng → 400 `invalid_json`.
    - _Requirements: 2.3, 4.8_

  - [x] 3.15 Store vòng đời tờ khai: interface, noop và bản PostgreSQL (xóa mềm, khôi phục, xóa vĩnh viễn)
    - File: tạo mới `server-v4/src/modules/declarations/declarationLifecycleStore.ts`, `server-v4/src/modules/declarations/postgresDeclarationLifecycleStore.ts`; sửa `server-v4/src/modules/declarations/postgresDeclarationsStore.ts` (chỉ `LIST_DELETED_DECLARATION_EVENTS_SQL`); tạo mới `tests/server-v4/postgresDeclarationLifecycleStore.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "LIST_DELETED_DECLARATION_EVENTS_SQL|listDeletedDeclarations|INSERT_DECLARATION_EVENT_SQL" server-v4/src tests/server-v4`; liệt kê d=1 caller + test.
      2. `declarationLifecycleStore.ts`: kiểu `DeclarationLifecycleTarget`, `DeclarationLifecycleOutcome`, `DeclarationLifecycleStore`, `DuplicateReviewMarks` đúng design mục "Server — store vòng đời tờ khai (mới)"; `createNoopDeclarationLifecycleStore()` ném `DeclarationsHttpError(503, 'lifecycle_unavailable', 'Chức năng xoá/khôi phục tờ khai chưa sẵn sàng trên máy chủ này.')`.
      3. PostgreSQL: `softDelete`, `restore`, `hardDelete` trong `withPgTransaction` với SQL và event (`delete.soft`, `restore`, `delete.hard`) đúng bảng Implementation; outcome `done | not_found | already`. `resolveDuplicates`, `readDuplicateReviewMarks` tạm ném 503 `lifecycle_unavailable` (hoàn thiện ở 3.17).
      4. `LIST_DELETED_DECLARATION_EVENTS_SQL` (`postgresDeclarationsStore.ts:143-150`) thêm điều kiện `AND NOT EXISTS (SELECT 1 FROM declaration_events r WHERE r.declaration_id = declaration_events.declaration_id AND r.event_type = 'restore' AND r.occurred_at > declaration_events.occurred_at)` (E14).
    - Nghiệm thu: mỗi thao tác dùng một client qua `withPgTransaction`; `postgresDeclarationsStore.ts` ≤ 800 dòng.
    - Test: `tests/server-v4/postgresDeclarationLifecycleStore.test.js` (fake pool có `connect`) — xóa mềm hàng đang có → `done` + event `delete.soft`; xóa lại → `already`; key lạ → `not_found`; khôi phục → `done` + event `restore`; xóa vĩnh viễn xóa `declaration_license_codes` trước `declarations`; lỗi giữa chừng → `ROLLBACK`; SQL danh sách đã xóa chứa điều kiện `restore`.
    - _Requirements: 7.2_

  - [x] 3.16 Store vòng đời tờ khai bản SQLite và tách helper lưu trữ
    - File: tạo mới `server-v4/src/modules/declarations/sqliteDeclarationLifecycleStore.ts`, `server-v4/src/modules/declarations/sqliteDeclarationStorageHelpers.ts`; sửa `server-v4/src/modules/declarations/sqliteDeclarationsStore.ts`; tạo mới `tests/server-v4/sqliteDeclarationLifecycleStore.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "readRows|readStoredArray|DECLARATION_DELETE_LOG_STORAGE_KEY|upsertCanonicalSqliteDeclarationRows" server-v4/src tests/server-v4`; liệt kê d=1 caller + test.
      2. Chuyển các helper private cần dùng (`readRows`, `readStoredArray`, ghi kv) của `sqliteDeclarationsStore.ts` sang `sqliteDeclarationStorageHelpers.ts` dạng hàm export; `sqliteDeclarationsStore.ts` import lại, không đổi hành vi.
      3. `softDelete`, `restore` (xóa entry khỏi delete log), `hardDelete` trong một `database.transaction`; đọc/ghi mảng hàng và `DECLARATION_DELETE_LOG_STORAGE_KEY` giống `sqliteDeclarationsStore.ts:290-320`; cập nhật bảng canonical bằng `upsertCanonicalSqliteDeclarationRows` (`sqliteDeclarationRowsTable.ts`). `resolveDuplicates`, `readDuplicateReviewMarks` hoàn thiện ở 3.17.
    - Nghiệm thu: `tests/server-v4/sqliteDeclarationsStore.test.js` pass không sửa; `sqliteDeclarationsStore.ts` (760 dòng) không tăng dòng.
    - Test: `tests/server-v4/sqliteDeclarationLifecycleStore.test.js` (SQLite trong bộ nhớ hoặc file tạm trong thư mục test, không dùng `data/storage.sqlite`) — cùng bộ case outcome như 3.15; khôi phục xóa entry khỏi delete log.
    - _Requirements: 7.2_

  - [x] 3.17 Xử lý trùng lặp và dấu "đã xem xét trùng" trong hai store vòng đời
    - File: sửa `server-v4/src/modules/declarations/postgresDeclarationLifecycleStore.ts`, `server-v4/src/modules/declarations/sqliteDeclarationLifecycleStore.ts`; sửa `tests/server-v4/postgresDeclarationLifecycleStore.test.js`, `tests/server-v4/sqliteDeclarationLifecycleStore.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "READ_CONFIG_DOCUMENT_SQL|UPSERT_CONFIG_DOCUMENT_SQL|normalizeDeclarationPatch|markDeclarationsReviewed" server-v4/src`; liệt kê d=1 caller.
      2. `resolveDuplicates(groups, actor)` trong một transaction theo đoạn "Xử lý" của N5: nhóm `delete` → `keeperPatch` qua `normalizeDeclarationPatch` (bỏ `kpi`; `reviewed` chuyển thành `keeperReviewed`), áp patch cho keeper, `keeperReviewed === true` → đánh dấu rà soát keeper, xóa mềm `removeKeys` với `reason = 'duplicate:' + prefix`, xóa dấu trùng của mọi key trong nhóm; nhóm `review` → ghi `{ note, actor, updatedAt }` cho từng key vào document `duplicate_review_marks_v1`. Trả `{ deleteGroups, reviewGroups, removed, marked, skippedReviewLocked }`.
      3. `readDuplicateReviewMarks()` đọc document `duplicate_review_marks_v1` (thiếu → `{}`).
    - Nghiệm thu: lỗi ở nhóm thứ 2 → không nhóm nào được ghi.
    - Test: 2 file test store — nhóm `delete` xóa mềm `removeKeys` và patch keeper; nhóm `review` ghi dấu; dấu của nhóm bị xóa sau khi nhóm được resolve `delete`; lỗi giữa chừng → không ghi gì.
    - _Requirements: 7.4_

  - [x] 3.18 Nối `lifecycleStore` vào runtime persistence, app và router
    - File: sửa `server-v4/src/persistence/runtimePersistence.ts`, `server-v4/src/app/build-v4-app.ts`, `server-v4/src/modules/declarations/declarationsRoutes.ts`; tạo mới `tests/server-v4/runtimePersistenceLifecycleStore.test.js`.
    - Bước làm:
      1. Đổi chữ ký options của `buildDeclarationsRouter` (`declarationsRoutes.ts:110-122`): thêm `lifecycleStore?: DeclarationLifecycleStore`. Liệt kê 100% caller bằng `rtk grep "buildDeclarationsRouter" server-v4/src tests` (caller đã biết duy nhất: `build-v4-app.ts:303`). Kiểu trả về của runtime persistence thêm `declarationLifecycleStore`: liệt kê 100% caller của hàm tạo persistence trong `runtimePersistence.ts` (tìm tên hàm export rồi `rtk grep "<tên hàm>" server-v4/src tests`) và mọi test fake persistence; present bảng trước khi sửa.
      2. `runtimePersistence.ts:103-110`: tạo `declarationLifecycleStore` PostgreSQL cạnh `declarationsStore`; nhánh SQLite tạo bản SQLite; không có backend → noop.
      3. `build-v4-app.ts:308`: truyền `lifecycleStore: persistence.declarationLifecycleStore`; router không nhận store → dùng `createNoopDeclarationLifecycleStore()`.
    - Nghiệm thu: `pnpm run typecheck:server-v4` exit 0; mọi test `tests/server-v4` đang pass trước task vẫn pass.
    - Test: `tests/server-v4/runtimePersistenceLifecycleStore.test.js` — mode SQLite trả store SQLite; không cấu hình backend → noop ném 503 `lifecycle_unavailable`.
    - _Requirements: 7.2, 7.4_

  - [x] 3.19 Thêm `POST /imports/delete` và `POST /imports/restore` (N3, N4)
    - File: tạo mới `server-v4/src/modules/declarations/declarationsLifecycleService.ts`, `server-v4/src/modules/declarations/declarationsLifecycleController.ts`; sửa `server-v4/src/modules/declarations/declarationsRoutes.ts`; tạo mới `tests/server-v4/declarationsLifecycleRoutes.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "listDeclarationsByKeys" server-v4/src tests/server-v4`; liệt kê d=1 caller (service mới chỉ đọc qua hàm này).
      2. `declarationKeySchema`, `declarationDeleteBodySchema` đúng N3; schema restore đúng N4.
      3. Service: soft và restore cần `importEdit || accountManage`; hard cần `accountManage`; hàng `reviewed` chỉ `accountManage` xóa được (người khác nhận outcome `review_locked`); đọc hàng qua `repository.listDeclarationsByKeys(keys)`; gọi lifecycle store; trả `{ done, notFound, already, reviewLocked, outcomes }`; message 403 đúng chuỗi N3/N4.
      4. Controller mới; route đăng ký sau `declarationsRoutes.ts:166`.
    - Nghiệm thu: response đúng JSON mẫu N3/N4; `DeclarationsController.ts` không đổi.
    - Test: `tests/server-v4/declarationsLifecycleRoutes.test.js` — soft 200 với `importEdit`; hard 403 với `importEdit`, 200 với `accountManage`; hàng đã rà soát → `review_locked` khi thiếu `accountManage`; xóa mềm rồi khôi phục → `GET /imports/deleted-declarations` không còn bản ghi đó; 400 khi `keys` rỗng; 503 khi dùng noop.
    - _Requirements: 7.2_

  - [x] 3.20 Thêm `POST /imports/duplicates/resolve` và `GET /imports/duplicates/marks` (N5, N6)
    - File: sửa `server-v4/src/modules/declarations/declarationsLifecycleService.ts`, `server-v4/src/modules/declarations/declarationsLifecycleController.ts`, `server-v4/src/modules/declarations/declarationsRoutes.ts`; sửa `tests/server-v4/declarationsLifecycleRoutes.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "declarationsLifecycleService|DeclarationsLifecycleController" server-v4/src tests/server-v4`; liệt kê d=1.
      2. `duplicateResolveBodySchema` đúng N5; quyền `importEdit || accountManage`; nhóm có hàng đã rà soát mà người gọi thiếu `accountManage` → 409 `review_locked` với message N5.
      3. N6: chỉ cần session; trả `{ ok: true, marks }`.
    - Nghiệm thu: response đúng mẫu N5/N6.
    - Test: thêm case vào `tests/server-v4/declarationsLifecycleRoutes.test.js` — resolve nhóm `delete` + `review` trong một request; 409 `review_locked`; 400 khi `removeKeys` rỗng; `marks` trả dấu vừa ghi.
    - _Requirements: 7.4_

  - [x] 3.21 `PATCH /shared-sync/declarations` trả 403 khi thiếu quyền (E13, RV-37) và chặn ghi `decl_rows_v1` ở server
    - File: sửa `server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts`; tạo mới `tests/server-v4/sharedSyncDeclarationPatchPermission.test.js`, `tests/server-v4/sharedSyncStorageWriteGuard.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "patchSharedSyncDeclarations|writeSharedSyncValue" server-v4/src tests/server-v4`; liệt kê d=1 caller + test (`tests/server-v4/sharedSyncDeclarationPatch.test.js`, `tests/server-v4/sharedSyncRoutes.test.js`).
      2. `sharedSyncDeclarationPatch.ts:29-31`: thay `throw new Error(...)` bằng `throw new AuthHttpError(403, 'forbidden', 'Bạn không có quyền chỉnh sửa tờ khai.')`.
      3. Không sửa `sharedSyncStorage.ts`.
    - Nghiệm thu: thiếu quyền → 403 JSON (trước đây 500).
    - Test: `tests/server-v4/sharedSyncDeclarationPatchPermission.test.js` (supertest) — thiếu `importEdit` và `accountManage` → 403; có `importEdit` → 200 và tờ khai được cập nhật (xác minh điểm chưa rõ "`saveDeclRowDiffs` hoạt động" ở cuối design); `tests/server-v4/sharedSyncStorageWriteGuard.test.js` — `writeSharedSyncValue(persistence, 'decl_rows_v1', [])` và key `'import_logs_v1'` trả `undefined`.
    - _Requirements: 7.1, 7.6_

  - [x] 3.22 Cập nhật catalog module declarations (RV-32)
    - File: sửa `server-v4/src/modules/declarations/declarations.module.ts`; sửa `tests/server-v4/moduleCatalog.test.js` (đã kiểm module `declarations`).
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "declarations.module" server-v4/src tests/server-v4`; liệt kê d=1.
      2. Nhóm `ingestion` (`:16-23`) thêm `POST /imports/file-preview`, `POST /imports/file-commit`, `GET /imports/jobs`; nhóm mới `lifecycle` gồm `POST /imports/delete`, `POST /imports/restore`, `POST /imports/duplicates/resolve`, `GET /imports/duplicates/marks`; `purpose` viết tiếng Anh như các mục cũ.
    - Nghiệm thu: `__meta` liệt kê đủ 7 route.
    - Test: `tests/server-v4/moduleCatalog.test.js` assert catalog chứa đủ 7 cặp method + path.
    - _Requirements: 2.1, 5.1, 7.2, 7.4_

  - [x] 3.23 Checkpoint server v4
    - Lệnh: `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`; `pnpm run build:server-v4`; `pnpm exec vitest run tests/server-v4 --environment node`.
    - Kiểm tương thích giai đoạn song song: `pnpm exec vitest run tests/useEcusSyncTab.test.ts tests/dataImporterFileCommit.test.js tests/useDataImporterImportFlow.test.jsx` pass.
    - Test fail mới: `git stash` → chạy lại test đó trên baseline → `git stash pop`; ghi pre-existing hay regression vào báo cáo; pre-existing → tạo bead, không sửa trong slice này.
    - Không khởi động server, không chạm Docker, không chạm `data/storage.sqlite`.
    - Nghiệm thu: 4 lệnh exit 0.
    - _Requirements: 2.1, 4.4, 5.1, 7.2_

- [x] 4. Chuỗi giao diện, API client và chuyển đường ghi frontend (Rollout GĐ 1–2)
  - [x] 4.1 Tạo copy deck `importWorkspaceCopy.ts` và helper định dạng `importWorkspaceFormat.ts`
    - File: tạo mới `src/components/importWorkspace/importWorkspaceCopy.ts`, `src/components/importWorkspace/importWorkspaceFormat.ts`; tạo mới `tests/importWorkspace.copy.test.tsx`, `tests/importWorkspace.format.test.tsx`.
    - Bước làm:
      1. `IMPORT_COPY` (`as const`) chứa mọi key của mục "Bảng chuỗi văn bản (copy deck)", giữ nguyên chữ. Nếu file > 250 dòng thì tách theo nhóm (`importWorkspaceCopy.page.ts`, `.wizard.ts`, `.history.ts`, `.settings.ts`, `.errors.ts` trong cùng thư mục) và `importWorkspaceCopy.ts` chỉ gộp thành `IMPORT_COPY`.
      2. `importWorkspaceFormat.ts`: `formatCopy`, `formatCount`, `formatBytes`, `formatDateTime`, `formatDuration`, `buildIssuesCsv` đúng chữ ký ở design mục `importWorkspaceCopy.ts`, `importWorkspaceFormat.ts`; CSV có BOM UTF-8, cột `Dòng,Mã lỗi,Mô tả`.
    - Nghiệm thu: mỗi file ≤ 250 dòng; chuỗi hiển thị chỉ lấy từ copy deck.
    - Test: `tests/importWorkspace.copy.test.tsx` — mọi key copy deck tồn tại (danh sách key viết sẵn trong test), không chuỗi rỗng, không chứa "Import", "Upsert", "Ghi đè", "Preview", "Sync" ngoài các mục của bảng thuật ngữ; `tests/importWorkspace.format.test.tsx` — `formatCopy` thay biến và định dạng số `vi-VN`; `formatBytes` ra "1,2 MB"/"850 KB"; `formatDateTime(null)` ra "—"; `formatDuration` dạng mm:ss và h:mm:ss; CSV bắt đầu bằng `\uFEFF` và escape dấu phẩy, ngoặc kép.
    - _Requirements: 8.6_

  - [x] 4.2 Kiểu dữ liệu frontend và ánh xạ lỗi API
    - File: tạo mới `src/components/importWorkspace/importWorkspaceTypes.ts`, `src/components/importWorkspace/importApiErrors.ts`; tạo mới `tests/importWorkspace.apiErrors.test.tsx`.
    - Bước làm:
      1. `importWorkspaceTypes.ts`: chép đúng các kiểu ở design mục "Data Models → Frontend" (`ImportPreview`, `ImportPreviewSummary`, `ImportPreviewRow`, `ImportPreviewIssue`, `ImportCommitResult`, `ImportJob`, `ImportJobStatus`, `MappedImportRow`, `ImportRowAction`) và kiểu cấu hình (`EcusSyncConfig`, `EcusStatus`, `CoCodeConfig`, `CoDiscrepancyConfig`, `CoDiscrepancyPayload`, `DeclarationAlertConfig`) theo bảng "Form cấu hình nguồn".
      2. `importApiErrors.ts`: `ImportApiError`, `toImportApiError(response, cause)` (đọc JSON an toàn; `code = body?.error?.code ?? ''`; `fetch` ném `TypeError` → `status: 0`, `code: 'network'`), `messageForImportError(status, code, serverMessage)` theo thứ tự ưu tiên ở cuối mục Error Handling; 403/409 có message server tiếng Việt (không bắt đầu `Request body`) → dùng message server.
    - Nghiệm thu: không bao giờ trả chuỗi bắt đầu bằng `Request body`; mọi chuỗi còn lại lấy từ `IMPORT_COPY.errors`.
    - Test: `tests/importWorkspace.apiErrors.test.tsx` — mỗi code đã biết (`preview_stale`, `review_locked`, `payload_too_large`, `invalid_json`, `VALIDATION_FAILED`, `invalid_request`, `auth_required`, `job_stale`, `file_import_unavailable`, `lifecycle_unavailable`) ra đúng chuỗi; status 401, 404, 413, 500, 503; body không phải JSON; lỗi mạng.
    - _Requirements: 4.8, 8.6_

  - [ ]* 4.3 Property test mọi lỗi API có thông điệp tiếng Việt (Property 7)
    - File: sửa `tests/importWorkspace.apiErrors.test.tsx`.
    - Bước làm:
      1. Property `fast-check` (≥ 200 lần chạy): `status ∈ [0, 599]`, `code` gồm code đã biết và chuỗi lạ, `serverMessage` ngẫu nhiên (có cả chuỗi bắt đầu `Request body`).
      2. Assert kết quả không rỗng, không bắt đầu `Request body`, thuộc tập `IMPORT_COPY.errors.*` hoặc bằng `serverMessage` chỉ khi `status ∈ {403, 409}`.
      3. Gắn `**Validates: Requirements 4.8, 8.6**`.
    - Nghiệm thu: property pass.
    - Test: như trên.
    - _Requirements: 4.8, 8.6_

  - [x] 4.4 API client `importWorkspaceApi.ts` cho wizard, lịch sử và cấu hình
    - File: tạo mới `src/components/importWorkspace/importWorkspaceApi.ts`; tạo mới `tests/importWorkspace.api.test.tsx`.
    - Bước làm:
      1. `createImportWorkspaceApi(fetchFn = fetchWithAuth)` cài đủ hàm của interface `ImportWorkspaceApi` (design mục `importWorkspaceApi.ts`, `importApiErrors.ts`): URL dưới `/api/v4/declarations/imports/...`; header `Content-Type: application/json`; `credentials: 'include'`; GET có `cache: 'no-store'`; HTTP lỗi → ném kết quả của `toImportApiError`.
      2. `listJobs`: bộ lọc UI `status: 'running'` gửi thành `status=active`; bỏ query khi giá trị là `all`; trả `{ jobs, scope }`.
      3. `saveEcusConfig(config, preservePassword)` gửi `{ config, preservePassword }`; không gửi `password` khi chuỗi rỗng.
      4. Hàm chuyển hàng: `toFileImportPayloadRow(row) = { ...toFileImportRow(row), source_row_number: row.source_row_number }` (`toFileImportRow` từ `src/components/dataImporter/dataImporterFileCommit.js:25-49`, không sửa file đó).
    - Nghiệm thu: file ≤ 250 dòng (vượt thì tách nhóm settings sang `importWorkspaceSettingsApi.ts`).
    - Test: `tests/importWorkspace.api.test.tsx` — với `fetchFn` giả: URL, method, body, header của từng hàm; response 409/413 ném `ImportApiError` đúng `status`, `code`; `listJobs({ status: 'running' })` gửi `status=active`; `commitFile` gửi `previewHash`.
    - _Requirements: 2.3, 4.3, 5.1, 6.1, 6.3, 6.4_

  - [x] 4.5 Client ghi tờ khai cho lớp `src/lib` (`declarationsWriteApi.js`)
    - File: tạo mới `src/lib/declarationsWriteApi.js`; tạo mới `tests/declarationsWriteApi.test.js`.
    - Bước làm:
      1. `createDeclarationsWriteApi(fetchFn)` trả: `patchDeclaration(key, fields)` → `PATCH /api/v4/declarations/${encodeURIComponent(key)}`; `deleteDeclarations({ keys, mode, reason })` → `POST /api/v4/declarations/imports/delete`; `restoreDeclarations({ keys, reason })` → `POST …/imports/restore`; `reviewDeclarations(keys)`, `unreviewDeclarations(keys)` → `POST …/imports/alerts/review|unreview` body `{ keys }`; `resolveDuplicates({ groups })` → `POST …/imports/duplicates/resolve`; `readDuplicateMarks()` → `GET …/imports/duplicates/marks`; `upsertHqAgency(body)`, `deleteHqAgency(taxCode)` → `POST /api/v4/hq-agencies`, `DELETE /api/v4/hq-agencies/:taxCode` (body chốt ở 4.13).
      2. HTTP lỗi → ném `Error` có `status`, `code` (`body.error.code`), `message` (`body.error.message`); component ánh xạ bằng `messageForImportError`.
      3. Lý do có file riêng (bổ sung ngoài design, xem Notes): lớp `src/lib` không import từ `src/components`.
    - Nghiệm thu: file ≤ 200 dòng; không phụ thuộc React.
    - Test: `tests/declarationsWriteApi.test.js` — URL, method, body từng hàm với `fetchFn` giả; lỗi 403/409 ném đúng `status`, `code`, `message`.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 4.6 W9: `getDeclRowsRaw` chỉ cập nhật cache, không gọi mạng
    - File: sửa `src/lib/declReadStore.js`, `src/lib/storeRuntime.js` (chỉ chỗ wiring `:1704`); sửa `tests/declReadStore.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "getDeclRowsRaw|createDeclReadStore" src tests`. Đã biết: `declMutationStore.js` (7), `declWriteStore.js` (3), `storeRuntime.js` (4, wiring `:1704`), `src/lib/stores/declStore.js` (1); test `tests/declReadStore.test.js` (`:23`, `:47`), `tests/declMutationStore.test.js`, `tests/declWriteStore.test.js`. Liệt kê d=1 + test mock.
      2. Đổi chữ ký options của `createDeclReadStore`: thêm `updateCachedItem = () => {}`; `getDeclRowsRaw` (`:13-33`) thay `setItem(declKey, serialized)` không `await` (`:20`) bằng `updateCachedItem(declKey, serialized)`; bỏ option `setItem` nếu không còn dùng trong file. Cập nhật 100% caller: `storeRuntime.js:1704` (truyền `updateCachedItem` đã import ở `:14`), `tests/declReadStore.test.js:23`, `:47`.
    - Nghiệm thu: `getDeclRowsRaw` không gọi `setItem`; giá trị trả về không đổi.
    - Test: `tests/declReadStore.test.js` — dữ liệu cần chuẩn hóa → `updateCachedItem` được gọi, `setItem` không được gọi; không có unhandled rejection.
    - _Requirements: 7.6_

  - [x] 4.7 W6: Đánh dấu rà soát chỉ gọi alerts API
    - File: sửa `src/lib/declMutationStore.js` (`markDeclRowsReviewed` `:505-550`, `unmarkDeclRowsReviewed` `:551-598`), `src/components/dataImporter/useDataImporterReviewActions.js` (`:50-63`, `:116`); sửa `tests/declMutationStore.test.js`, `tests/useDataImporterReviewActions.test.jsx`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "markDeclRowsReviewed|unmarkDeclRowsReviewed" src tests`. Đã biết: `useDataImporterReviewActions.js` (6), `useDataImporterSessionController.js` (4), `useDataImporterWorkflowSession.js` (4), `storeRuntime.js` (5); test `declMutationStore.test.js`, `store.test.js`, `useDataImporterReviewActions.test.jsx`, `useDataImporterSessionSyncBundle.test.jsx`, `useDataImporterWorkflowSession.test.jsx`. Nếu đổi chữ ký hoặc giá trị trả về → present bảng caller cho user duyệt trước khi sửa và cập nhật đủ.
      2. Hook gọi `createDeclarationsWriteApi(fetchWithAuth).reviewDeclarations(keys)` / `unreviewDeclarations(keys)` (hook đã nhận `fetchWithAuth`), dùng `result.updated` để báo; thành công → `refreshDeclRowsFromServer()` rồi `loadSavedRows({ bypassConfirm: true })` (như `useDataImporterReviewActions.js:68`); lỗi → toast `messageForImportError(...)` với `{ prefix: false }`, không cập nhật cache.
      3. `markDeclRowsReviewed` / `unmarkDeclRowsReviewed` không còn gọi `writeDeclRows` hoặc `persistAndAnnotateDeclRows` (`:539`, `:583`); nếu vẫn cần cho caller khác thì chỉ cập nhật cache bằng `updateCachedItem`. Chọn cách ít đổi chữ ký nhất, nêu lý do trong báo cáo.
    - Nghiệm thu: luồng rà soát không phát request `PUT …/storage/decl_rows_v1`; alerts API luôn được gọi trước mọi cập nhật cache.
    - Test: `tests/useDataImporterReviewActions.test.jsx` — đánh dấu và bỏ đánh dấu gọi đúng URL/body, không gọi `writeDeclRows`; lỗi 403 → toast lỗi, không refresh; `tests/declMutationStore.test.js` cập nhật theo hành vi mới.
    - _Requirements: 7.3, 7.6_

  - [x] 4.8 W1: Sửa một tờ khai qua `PATCH /api/v4/declarations/:key`
    - File: sửa `src/lib/declMutationStore.js` (`updateDeclRowFields` `:208-295`), `src/lib/storeRuntime.js` (wrapper `:1396-1406`, wiring `createDeclMutationStore` `:1743`), `src/components/dataImporter/useDataImporterSavedEdits.js` (`:136`); sửa `tests/declMutationStore.test.js`, `tests/useDataImporterSavedEdits.test.jsx`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "updateDeclRowFields|createDeclMutationStore" src tests`. Đã biết: `useDataImporterSavedEdits.js` (3), `useDataImporterResultsSurface.jsx` (2), `storeRuntime.js` (2 + `:1743`); test `declMutationStore.test.js` (`:101`, `:145`), `store.test.js` (6), `useDataImporterSavedEdits.test.jsx` (6).
      2. Đổi chữ ký options của `createDeclMutationStore`: thêm `declarationsWriteApi = null`. Cập nhật 100% caller: `storeRuntime.js:1743` (truyền `createDeclarationsWriteApi(fetchWithAuth)`; kiểm vòng import giữa `storeRuntime.js` và `@/auth/localAuth`, nếu có vòng thì truyền hàm lười `(...args) => import('@/auth/localAuth').then((m) => m.fetchWithAuth(...args))`), `tests/declMutationStore.test.js:101`, `:145`.
      3. `updateDeclRowFields(key, fields)`: sanitize như cũ → `declarationsWriteApi.patchDeclaration(key, sanitized)` → cập nhật cache theo bản ghi server trả về (`updateCachedItem`) → trả kết quả; lỗi ném tiếp (giữ `status`, `code`, `message`), không gọi `persistAndAnnotateDeclRows`.
      4. Xác minh body khớp `declarationPatchSchema` (`server-v4/src/modules/declarations/declarationsRoutes.ts:87-108`); field ngoài schema (ví dụ `deleted_at`) không gửi.
    - Nghiệm thu: sửa nhân viên, team, đại lý hoặc giấy phép gửi đúng 1 request PATCH; lỗi 403/409 hiển thị message tiếng Việt.
    - Test: `tests/declMutationStore.test.js` (fetch giả: URL dùng `encodeURIComponent(key)`, body đã sanitize, cache cập nhật theo response, không gọi `setItem`); `tests/useDataImporterSavedEdits.test.jsx` (lỗi → toast lỗi); `tests/store.test.js` cập nhật các case `updateDeclRowFields`.
    - _Requirements: 7.1, 7.6_

  - [x] 4.9 W3/W4: Xóa mềm và xóa vĩnh viễn qua `POST /imports/delete`
    - File: sửa `src/lib/declMutationStore.js` (`softDeleteDeclRows` `:296-378`, `hardDeleteDeclRows` `:379-449`), `src/components/dataImporter/useDataImporterRowMutations.js` (`:69`, `:145`); sửa `tests/declMutationStore.test.js`, `tests/useDataImporterRowMutations.test.jsx`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "softDeleteDeclRows|hardDeleteDeclRows" src tests`. Đã biết: `useDataImporterResultsController.js` (4), `useDataImporterResultsSurface.jsx` (4), `useDataImporterRowMutations.js` (6), `storeRuntime.js` (5); test `declMutationStore.test.js`, `store.test.js` (8), `useDataImporterResultsController.test.jsx`, `useDataImporterRowMutations.test.jsx` (20). Nếu đổi giá trị trả về (mảng hàng → outcome) → present bảng caller trước khi sửa và cập nhật đủ.
      2. Gọi `declarationsWriteApi.deleteDeclarations({ keys, mode: 'soft' | 'hard', reason })`; thành công → `refreshDeclRowsFromServer()` + `loadSavedRows({ bypassConfirm: true })`; toast theo outcome (`done`, `reviewLocked`, `notFound`) bằng chuỗi copy deck mục "Tab Danh sách (thao tác đã chuyển API)", `{ prefix: false }`.
      3. Xóa vĩnh viễn giữ hộp thoại xác nhận hiện có.
      4. Bỏ ghi `persistAndAnnotateDeclRows` (`:350`, `:423`) và log xóa cục bộ (server ghi event).
    - Nghiệm thu: không phát request `PUT …/storage/decl_rows_v1`; outcome `review_locked` được báo rõ cho người dùng.
    - Test: `tests/useDataImporterRowMutations.test.jsx` — soft và hard gửi đúng body; outcome hỗn hợp → toast đúng số; lỗi 403 → toast lỗi, không refresh; `tests/declMutationStore.test.js` và `tests/store.test.js` cập nhật theo hành vi mới.
    - _Requirements: 7.2, 7.6_

  - [x] 4.10 W5: Khôi phục qua `POST /imports/restore`
    - File: sửa `src/lib/declMutationStore.js` (`restoreDeclRows` `:450-504`), `src/components/dataImporter/useDataImporterRowMutations.js` (`:341`); sửa `tests/useDataImporterRowMutations.test.jsx`, `tests/declMutationStore.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "restoreDeclRows" src tests`. Đã biết: `useDataImporterResultsController.js` (2), `useDataImporterResultsSurface.jsx` (2), `useDataImporterRowMutations.js` (3), `storeRuntime.js` (3); test `declMutationStore.test.js`, `useDataImporterResultsController.test.jsx`, `useDataImporterRowMutations.test.jsx` (4).
      2. Bỏ lời gọi `updateDeclRowFields(…, { deleted_at: null })` (`:466`); gọi `declarationsWriteApi.restoreDeclarations({ keys, reason })`; thành công → refresh + `loadSavedRows`; dialog "Tờ khai đã xoá" tải lại danh sách qua E14.
    - Nghiệm thu: khôi phục xong, tờ khai biến khỏi danh sách đã xóa và có lại trong danh sách chính.
    - Test: `tests/useDataImporterRowMutations.test.jsx` — gọi đúng URL/body; outcome `already` báo đúng; lỗi → toast lỗi.
    - _Requirements: 7.2, 7.6_

  - [x] 4.11 N6 phía frontend: áp dấu "đã xem xét trùng" từ server
    - File: tạo mới `src/lib/duplicateReviewMarks.js`; sửa `src/lib/declReadStore.js` (khối `applyAgenciesToDeclRows` `:34-38`) hoặc `src/lib/storeRuntime.js` (`refreshDeclRowsFromServer` `:1069-1072`), chọn nơi có sẵn dependency; tạo mới `tests/duplicateReviewMarks.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "refreshDeclRowsFromServer|applyAgenciesToDeclRows|duplicate_review_pending" src tests`; liệt kê d=1 + test mock.
      2. `applyDuplicateReviewMarks(rows, marks)` (thuần, không mutate input): hàng có dấu → `duplicate_review_pending = true`, `duplicate_review_note`, `duplicate_review_actor`, `duplicate_review_updated_at`.
      3. Khi refresh: đọc `declarationsWriteApi.readDuplicateMarks()` (lỗi → bỏ qua dấu, `console.warn`, không chặn refresh) rồi áp lên hàng sau `applyAgenciesToDeclRows`.
    - Nghiệm thu: `storeRuntime.js` không tăng dòng ròng (logic nằm ở file mới).
    - Test: `tests/duplicateReviewMarks.test.js` — áp đúng 4 field; hàng không có dấu giữ nguyên; input không bị đổi; API lỗi vẫn trả hàng.
    - _Requirements: 7.4_

  - [x] 4.12 W7: Xử lý trùng lặp qua `POST /imports/duplicates/resolve`
    - File: sửa `src/components/dataImporter/useDataImporterDuplicateReview.js` (`handleConfirmDuplicateRemoval` `:197-355`); sửa `tests/useDataImporterDuplicateReview.test.jsx`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "handleConfirmDuplicateRemoval|useDataImporterDuplicateReview" src tests`; liệt kê d=1 + test mock (gồm `useDataImporterDuplicateWorkflow.js` nếu truyền tiếp handler).
      2. Dựng `groups` theo schema N5: `resolution: 'delete'` với `prefix`, `keeperKey`, `removeKeys`, `keeperPatch` lấy từ `DUPLICATE_MERGE_FIELDS` (`src/components/dataImporter/dataImporterConfig.js:198-208`, bỏ `kpi`, `reviewed` chuyển thành `keeperReviewed`); `resolution: 'review'` với `prefix`, `keys`, `note`. Gọi `declarationsWriteApi.resolveDuplicates({ groups })` có `await` (hiện tại không `await`, `:319-324`).
      3. Bỏ `saveDeclRows(nextRows, { overwrite: true })`; thành công → refresh + `loadSavedRows`; 409 `review_locked` → toast `errors.reviewLocked` với `{ prefix: false }`.
    - Nghiệm thu: `useDataImporterDuplicateReview.js` không còn gọi `saveDeclRows`.
    - Test: `tests/useDataImporterDuplicateReview.test.jsx` — body `groups` đúng cho cả 2 loại; không gọi `saveDeclRows`; 409 → toast, không refresh.
    - _Requirements: 7.4, 7.6_

  - [x] 4.13 W8: Danh mục Đại lý HQ ghi qua `/api/v4/hq-agencies`
    - File: sửa `src/lib/hqAgencies.js` (`upsertHQAgencies` `:296-380`), `src/lib/storeRuntime.js` (chỉ wiring `createHQAgencyStore` `:1690`); sửa `tests/hqAgenciesStore.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "upsertHQAgencies|createHQAgencyStore" src tests`. Đã biết: `src/components/HQAgencyManager.tsx:801`, `hqAgencies.js:397`, `:413`, `storeRuntime.js` (4 + `:1690`), `src/lib/stores/hqStore.js:11`; test `hqAgenciesStore.test.js`, `hqIntegration.test.js`, `store.test.js`. Thêm option `declarationsWriteApi` cho `createHQAgencyStore` là đổi chữ ký options → cập nhật 100% caller trên.
      2. Xác minh trước khi code (điểm chưa rõ của design): đọc `server-v4/src/modules/hq-agencies/hqAgenciesStore.ts` (`buildHqBindingDocument`) và `hqAgenciesRoutes.ts:27-30` để chốt body `POST /api/v4/hq-agencies`; ghi shape vào báo cáo.
      3. Binding mới hoặc đổi → `upsertHqAgency` từng binding; binding bị bỏ → `deleteHqAgency(taxCode)`; bỏ `setItem(hqHistoryKey)` (`:221`) và `setItem(hqKey)` (`:323`); trường đại lý trên tờ khai → `PATCH /api/v4/shared-sync/declarations` theo lô 200 key `{ key, updates: { agency } }`, chỉ gồm hàng có `agency` đổi; bỏ `saveDeclRows(..., { overwrite: true })` (`:362-367`).
      4. Phần không chuyển được (ví dụ lịch sử `hq_history_v1` nếu server không tự ghi) → không ghi cục bộ và ghi tên bead cần tạo vào báo cáo (Req 7.5).
    - Nghiệm thu: `hqAgencies.js` không còn `setItem` cho `hq_agencies_v1`, `hq_history_v1`, `decl_rows_v1`.
    - Test: `tests/hqAgenciesStore.test.js` — POST và DELETE đúng URL/body; PATCH theo lô 200 key chỉ gồm hàng đổi đại lý; không gọi `setItem`; cập nhật `tests/hqIntegration.test.js` nếu fail do hành vi mới.
    - _Requirements: 7.5, 7.6_

  - [x] 4.14 W10/W11: `pushImportLog` thành no-op và `setData` chỉ cập nhật cache
    - File: sửa `src/lib/storeRuntime.js` (`pushImportLog` `:1506-1589`, `setData` `:1452-1456`); tạo mới `tests/storeRuntime.writePaths.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "pushImportLog|setData\(" src tests`. `pushImportLog` đã biết: `useDataImporterImportFlow.js` (3, gồm `:388`), `useDataImporterSessionController.js` (2), `useDataImporterWorkflowSession.js` (2), `declMutationStore.js` (4); test `declMutationStore.test.js`, `ecusBridgeMutations.test.js`, `useDataImporterImportFlow.test.jsx`, `useDataImporterSessionSyncBundle.test.jsx`, `useDataImporterWorkflowSession.test.jsx`. `setData` đã biết: `src/lib/rules.js:1677` (`recalcKPIFrom` `:1649`); `useAsyncRequest.js`, `useDashboardKpiOverview.js` là `setData` của React state, loại khỏi danh sách. Chữ ký 2 hàm không đổi.
      2. `pushImportLog`: xóa `setItem('import_logs_v1')` (`:1586`), thân chỉ còn `console.debug` (lịch sử dùng `GET /imports/jobs`).
      3. `setData`: thay `saveDeclRows(rows, { overwrite: true })` bằng `updateCachedItem(DECL_KEY, …)` (QĐ-04 phương án a).
    - Nghiệm thu: `storeRuntime.js` giảm dòng; `recalcKPIFrom` không gọi mạng.
    - Test: `tests/storeRuntime.writePaths.test.js` — `pushImportLog` không gọi `setItem`; `setData` gọi `updateCachedItem`, không gọi `fetch`; `tests/rules.test.js` vẫn pass.
    - _Requirements: 7.6_

  - [x] 4.15 W12/W13: Chặn `saveDeclRows`, xóa `persistAndAnnotateDeclRows` và `writeDeclRows`
    - File: sửa `src/lib/storeRuntime.js` (`saveDeclRows` `:1368-1381`, `persistAndAnnotateDeclRows` `:1331-1352`, `writeDeclRows` `:1051-1058`), `src/lib/declWriteStore.js` (`:412`); sửa `tests/declWriteStore.test.js`, `tests/store.test.js` và các test khác gọi `saveDeclRows` để seed dữ liệu.
    - Bước làm:
      1. Đổi hợp đồng `saveDeclRows` (từ ghi sang ném lỗi) → liệt kê 100% caller bằng `rtk grep "saveDeclRows|persistAndAnnotateDeclRows|writeDeclRows" src tests`. Đã biết ở `src`: `useDataImporterContainerProps.js` (2), `useDataImporterDuplicateReview.js` (3, đã xử lý ở 4.12), `useDataImporterDuplicateWorkflow.js` (2), `useDataImporterSessionController.js` (2), `useDataImporterWorkflowSession.js` (2), `declWriteStore.js` (2), `hqAgencies.js` (2, đã xử lý ở 4.13), `storeRuntime.js` (5). Ở `tests`: `store.test.js` (37), `declWriteStore.test.js` (4), `hqIntegration.test.js` (5), `useDataImporterImportFlow.test.jsx` (4), `automation.flows.test.js` (3), `e2e.login-import.test.jsx` (2), `hqAgenciesStore.test.js` (2), `sampleDeclarations.test.js`, `storeShim.test.js`, `useDataImporterContainerProps.test.jsx`, `useDataImporterDuplicateWorkflow.test.jsx`, `useDataImporterSessionSyncBundle.test.jsx`, `useDataImporterWorkflowSession.test.jsx`. Present bảng caller + test cho user duyệt TRƯỚC KHI sửa.
      2. Caller trong `src` còn gọi `saveDeclRows` thật (không chỉ truyền tham số) ngoài phạm vi W1–W11 → STOP, báo user, không tự chuyển.
      3. `saveDeclRows` ném `Error('saveDeclRows không còn được hỗ trợ trên máy chủ v4. Dùng API /api/v4/declarations.')`; xóa `persistAndAnnotateDeclRows` và `writeDeclRows` khi không còn caller (W13).
      4. Test seed dữ liệu bằng `saveDeclRows` → đổi sang `updateCachedItem(DECL_KEY, …)` hoặc helper seed cache của test; không xóa assertion nghiệp vụ.
      5. Số file test phải sửa > 10, hoặc impact HIGH/CRITICAL → dừng và đợi user xác nhận (AGENTS.md).
    - Nghiệm thu: `rtk grep "setItem\((DECL_KEY|'decl_rows_v1')" src` không còn kết quả.
    - Test: `tests/declWriteStore.test.js` — `saveDeclRows` ném đúng message; mọi test đã sửa pass.
    - _Requirements: 7.6_

  - [x] 4.16 Test chặn hồi quy đường ghi `decl_rows_v1` / `import_logs_v1` (Property 6)
    - File: tạo mới `tests/declWritePathGuard.test.js`.
    - Bước làm:
      1. Quét tĩnh `src/**/*.{js,jsx,ts,tsx}`: fail nếu có `setItem(` với đối số đầu là `DECL_KEY`, `'decl_rows_v1'`, `"decl_rows_v1"`, `'import_logs_v1'`, hoặc `LOG_KEY` trong `pushImportLog`; danh sách ngoại lệ rỗng.
      2. Runtime: mock `fetch`, gọi lần lượt W1, W3–W8, W10, W11 qua module thật; assert không request `PUT` nào có URL chứa `/shared-sync/storage/decl_rows_v1` hoặc `/shared-sync/storage/import_logs_v1`.
      3. Property `fast-check` (≥ 200 lần chạy): 1–50 key hợp lệ và field patch ngẫu nhiên cho từng hàm ở bước 2; gắn `**Validates: Requirements 7.6**`.
    - Nghiệm thu: test pass; thêm tạm một dòng `setItem('decl_rows_v1', [])` vào một file `src` → test fail (kiểm tay rồi xóa dòng đó).
    - Test: như trên.
    - _Requirements: 7.6_

  - [x] 4.17 Checkpoint lớp dữ liệu frontend
    - Lệnh: `pnpm run typecheck:frontend`; `pnpm lint`; `pnpm exec vitest run tests/importWorkspace.copy.test.tsx tests/importWorkspace.format.test.tsx tests/importWorkspace.apiErrors.test.tsx tests/importWorkspace.api.test.tsx tests/declarationsWriteApi.test.js tests/declReadStore.test.js tests/declMutationStore.test.js tests/declWriteStore.test.js tests/useDataImporterReviewActions.test.jsx tests/useDataImporterSavedEdits.test.jsx tests/useDataImporterRowMutations.test.jsx tests/useDataImporterDuplicateReview.test.jsx tests/duplicateReviewMarks.test.js tests/hqAgenciesStore.test.js tests/storeRuntime.writePaths.test.js tests/store.test.js tests/declWritePathGuard.test.js`; `pnpm test`.
    - Test fail mới: xác định pre-existing hay regression bằng `git stash` (như 3.23); test fail pre-existing đã biết liệt kê ở Notes.
    - Nghiệm thu: các lệnh exit 0, trừ test pre-existing đã biết.
    - _Requirements: 7.1, 7.6_

- [x] 5. Token màu và primitive dùng chung
  - [x] 5.1 Thêm 6 token màu trạng thái vào `src/App.css` (ĐC-04)
    - File: sửa `src/App.css`; tạo mới `tests/importWorkspace.contrast.test.tsx`.
    - Bước làm:
      1. Kiểm kê: `rtk grep "ds-success-text|ds-success-soft|ds-warning-text|ds-warning-soft|ds-info-soft|ds-destructive-soft" src` phải rỗng (tránh trùng tên).
      2. Chèn 6 token đúng bảng "Trạng thái màu và token mới": `:root` sau `src/App.css:120`, `.dark` sau `:209`, dòng `--color-ds-*` trong khối `@theme inline` sau `:66`. Không sửa token cũ.
      3. Xác minh (điểm chưa rõ của design): đo tương phản thật của `--ds-accent-strong` và `--ds-destructive` (giá trị `oklch`) bằng hàm chuyển oklch → sRGB viết trong test; nếu không chuyển được thì ghi rõ cần đo tay trên trình duyệt.
    - Nghiệm thu: `pnpm run build` không lỗi CSS; lớp `text-ds-success-text`, `bg-ds-warning-soft` có trong CSS build.
    - Test: `tests/importWorkspace.contrast.test.tsx` — tính tỉ lệ WCAG cho cặp màu (`#047857`, `#b45309`, `#2563eb`, `--ds-text-primary/secondary/muted`, `--ds-destructive`) trên nền trắng và nền `-soft` tương ứng, assert ≥ 4.5:1; đọc `src/App.css` assert 6 token có ở cả `:root` và `.dark`.
    - _Requirements: 8.1, 8.2_

  - [x] 5.2 `ImportStatusBadge` và `ImportErrorSummary`
    - File: tạo mới `src/components/importWorkspace/ImportStatusBadge.tsx`, `src/components/importWorkspace/ImportErrorSummary.tsx`; tạo mới `tests/importWorkspace.primitives.test.tsx`.
    - Bước làm:
      1. Props đúng design mục `ImportStatusBadge.tsx`, `ImportErrorSummary.tsx`; màu theo bảng trạng thái (5 tone); icon Lucide `aria-hidden="true"`; badge luôn có chữ.
      2. Error summary: `<div role="alert" tabIndex={-1}>`; `autoFocus` → focus khi mount; mục có `href` render `<a href="#field-id">`.
      3. Không dùng `StatusBadge` của `packages/ui/src/primitives.tsx:411-416`.
    - Nghiệm thu: không dùng lớp chữ `text-ds-success`/`text-ds-warning` (token cũ không đạt tương phản).
    - Test: `tests/importWorkspace.primitives.test.tsx` — badge có text + icon, đúng lớp theo tone; summary có `role="alert"`, nhận focus khi `autoFocus`, link `#field-id`.
    - _Requirements: 8.1, 8.2, 8.3_

  - [x] 5.3 Live region dùng chung `ImportLiveRegion`
    - File: tạo mới `src/components/importWorkspace/ImportLiveRegion.tsx`; tạo mới `tests/importWorkspace.liveRegion.test.tsx`.
    - Bước làm:
      1. `ImportAnnouncerProvider` render đúng một `<div role="status" aria-live="polite" aria-atomic="true" className="sr-only">`; `useImportAnnouncer().announce(msg)` xóa nội dung rồi set lại sau 50ms.
      2. Gọi `useImportAnnouncer` ngoài provider → `announce` là no-op, không ném.
    - Nghiệm thu: một provider tạo đúng một live region.
    - Test: `tests/importWorkspace.liveRegion.test.tsx` (fake timers) — announce cùng câu hai lần vẫn cập nhật nội dung; số `[aria-live]` bằng 1.
    - _Requirements: 8.3_

  - [x] 5.4 Test chặn toast có emoji trong `importWorkspace` (RV-43)
    - File: tạo mới `tests/importWorkspace.toastPrefix.test.tsx`.
    - Bước làm:
      1. Quét tĩnh `src/components/importWorkspace/**/*.{ts,tsx}`: mọi lời gọi `toast.success|error|info|warning(` phải có `prefix: false` trong cùng lời gọi.
      2. Quét thêm: không có ký tự emoji (`\p{Extended_Pictographic}`) và không có lớp `bg-black`, `backdrop-blur`, `bg-gradient` trong thư mục đó.
    - Nghiệm thu: test pass khi thư mục còn ít file và tiếp tục có hiệu lực khi các mục 6–10 thêm file.
    - Test: như trên.
    - _Requirements: 8.1_

- [x] 6. Khung trang "Nhập liệu tờ khai": quyền, deep-link, cờ `?importUi=v2` (Rollout GĐ 1)
  - [x] 6.1 Hàm suy quyền `resolveImportWorkspaceAccess`
    - File: tạo mới `src/components/importWorkspace/importWorkspaceAccess.ts`; tạo mới `tests/importWorkspace.access.test.tsx`.
    - Bước làm:
      1. Kiểu `ImportWorkspaceTabId`, `ImportWorkspaceAccess` và công thức đúng bảng "Quyền (Đã chốt)"; quyền chỉ `true` khi giá trị `=== true`; `normalizeRoleKey` import từ `packages/domain/src/accountRoles.js:223`; `user` null → mọi cờ `false`, `visibleTabs = []`.
      2. Không import `isAdminRole`; `canSyncEcus` mô phỏng `server-v4/src/modules/declarations/ecusBridgeAccess.ts:76-79` (QĐ-02 phương án a).
    - Nghiệm thu: file ≤ 80 dòng.
    - Test: `tests/importWorkspace.access.test.tsx` — staff chỉ `importUpload` → tab `list, import, history`, không ECUS; manager + `syncManage` → 4 tab, `canSyncEcus`; staff + `syncManage` (không admin/manager) → có `import`, `history`, không ECUS, không `settings` nếu thiếu `alertsManage`; chỉ `alertsManage` → `list, settings`; `permissions.importUpload = 'true'` (chuỗi) → `false`; user null → `visibleTabs` rỗng.
    - _Requirements: 3.4, 5.4_

  - [x] 6.2 Property test quyền giao diện không rộng hơn quyền server (Property 4)
    - File: sửa `tests/importWorkspace.access.test.tsx`.
    - Bước làm:
      1. Property `fast-check` (≥ 200 lần chạy) với `role ∈ {staff, lead, manager, admin, chuỗi lạ}` và `permissions` ngẫu nhiên (có cả giá trị không phải boolean).
      2. Assert 4 mệnh đề của Property 4; gắn `**Validates: Requirements 3.4, 5.4**`.
    - Nghiệm thu: property pass; fail → ghi counterexample, không sửa code trong task này.
    - Test: như trên.
    - _Requirements: 3.4, 5.4_

  - [x] 6.3 Deep-link tab con `useImportWorkspaceTab` (ĐC-02)
    - File: tạo mới `src/components/importWorkspace/useImportWorkspaceTab.ts`; tạo mới `tests/importWorkspace.tab.test.tsx`.
    - Bước làm:
      1. `IMPORT_TAB_QUERY_PARAM = 'importTab'`, `resolveImportTab`, `serializeImportTab` (giữ mọi param khác, gồm `section` và `tab`), `useImportWorkspaceTab` đúng design mục `useImportWorkspaceTab.ts`.
      2. Mount: param hiện tại khác giá trị resolve → `history.replaceState(history.state, '', pathname + serializeImportTab(...) + hash)`; `setActiveTab` bỏ qua tab không thuộc `visibleTabs`, ngược lại `history.pushState` rồi set state; lắng nghe `popstate`; `visibleTabs` đổi → resolve lại.
    - Nghiệm thu: không đụng `APP_SHELL_TAB_QUERY_PARAM` (`src/lib/appShellNavigation.ts:5`).
    - Test: `tests/importWorkspace.tab.test.tsx` — `?tab=import&importTab=history` → `history`; `importTab=xyz` → `list` + `replaceState`, không `pushState`; tab không được phép → `list`; bấm tab → `pushState` giữ `section`, `tab`; `popstate` đổi tab.
    - _Requirements: 3.3, 3.4_

  - [ ]* 6.4 Property test deep-link (Property 2)
    - File: sửa `tests/importWorkspace.tab.test.tsx`.
    - Bước làm:
      1. Property `fast-check` (≥ 200 lần chạy): query ngẫu nhiên (có/không `importTab`, `tab`, `section`, param khác) và `visibleTabs` không rỗng.
      2. Assert 3 mệnh đề của Property 2; gắn `**Validates: Requirements 3.2, 3.3, 3.4**`.
    - Nghiệm thu: property pass.
    - Test: như trên.
    - _Requirements: 3.2, 3.3, 3.4_

  - [x] 6.5 Hằng focus target cho app shell
    - File: tạo mới `src/components/importWorkspace/importWorkspaceFocusTargets.ts`; tạo mới `tests/importWorkspace.focusTargets.test.tsx`.
    - Bước làm:
      1. Kiểm kê: `rtk grep "data-importer-stage-|WORKFLOW_STAGE_IDS" src tests`; đã biết nơi định nghĩa `src/components/dataImporter/dataImporterWorkflowGuideState.js:202-204` (`WORKFLOW_STAGE_IDS`) và nơi dùng `src/components/appShell/appShellWorkflowState.js:1`. Không sửa các file đó ở task này (đổi import ở 12.2).
      2. Export `IMPORT_WORKSPACE_FOCUS_TARGETS` (frozen) đúng 3 id: `import: 'data-importer-stage-1'`, `list: 'data-importer-stage-2'`, `history: 'data-importer-stage-3'`.
    - Nghiệm thu: 3 id trùng giá trị `WORKFLOW_STAGE_IDS[1..3]`.
    - Test: `tests/importWorkspace.focusTargets.test.tsx` so với `WORKFLOW_STAGE_IDS` import từ file cũ (đổi sang so với chuỗi cố định ở 12.2).
    - _Requirements: 3.2, 8.2_

  - [x] 6.6 Khung trang `ImportWorkspacePage`
    - File: tạo mới `src/components/importWorkspace/ImportWorkspacePage.tsx`; tạo mới `tests/importWorkspace.page.test.tsx`.
    - Bước làm:
      1. Props `ImportWorkspacePageProps` đúng design; `access = resolveImportWorkspaceAccess(currentUser)`; bọc nội dung trong `ImportAnnouncerProvider`.
      2. `visibleTabs` rỗng → `EmptyState` `permission.noAccess.*`; `!canUploadFile && !canSyncEcus && !canEditRows` → `PermissionBanner level="info"` với `permission.readOnly.*`.
      3. `<Tabs value={activeTab} onValueChange={setActiveTab}>`; `TabsList` có `aria-label={copy.tabs.ariaLabel}` và `className="w-full justify-start overflow-x-auto"`; trigger có icon (`Table2`, `Upload`, `History`, `Settings2`, `aria-hidden`) + nhãn và `id` theo `IMPORT_WORKSPACE_FOCUS_TARGETS`; `list` và `import` dùng `forceMount` + `hidden={activeTab !== value}`; `history`, `settings` unmount khi không chọn.
      4. Nội dung tab lấy từ map nội bộ `panels: Record<ImportWorkspaceTabId, ReactNode>`; ở task này mọi panel là `null` (gắn component thật ở 10.1, 8.2, 9.6, 7.17). State `listRefreshToken`, callback `onCommitted` (`await refreshDeclRowsFromServer()` rồi tăng token), `onOpenList`, `onOpenSettings` đúng design.
      5. Xác minh (điểm chưa rõ của design): focus vào trigger có chọn tab không (Radix `activationMode="automatic"`); nếu không, thêm `onFocus={() => setActiveTab(value)}` cho 3 trigger có id focus target; ghi kết luận vào báo cáo.
      6. Không render `PageHeader` hay `h1` (QĐ-01 phương án a; h1 do `PageLayout` render).
    - Nghiệm thu: file ≤ 250 dòng.
    - Test: `tests/importWorkspace.page.test.tsx` — tab theo 3 bộ quyền; banner chỉ đọc; `EmptyState` khi user null; trigger có đúng id; `document.getElementById('data-importer-stage-3').focus()` chọn tab Lịch sử; `onCommitted` gọi `refreshDeclRowsFromServer` (mock) rồi tăng `listRefreshToken`; không có `h1` trong trang.
    - _Requirements: 3.1, 3.2, 3.4, 8.2_

  - [x] 6.7 Mount song song sau cờ `?importUi=v2`
    - File: sửa `src/components/DataImporter.tsx`; tạo mới `tests/importWorkspace.mount.test.tsx`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "components/DataImporter" src tests` (caller đã biết: `src/components/KPICalculator.tsx:28`, `:248-260`); props `DataImporterProps` không đổi.
      2. Thêm `IMPORT_UI_QUERY_PARAM = 'importUi'`; `new URLSearchParams(window.location.search).get('importUi') === 'v2'` → `<PageLayout title="Nhập liệu tờ khai"><ImportWorkspacePage {...props} /></PageLayout>`; ngược lại giữ nguyên code `:12-20`.
    - Nghiệm thu: không có param → giao diện cũ như trước (`tests/dataImporter.preview.test.jsx` pass).
    - Test: `tests/importWorkspace.mount.test.tsx` — `?importUi=v2` → đúng 1 `h1` "Nhập liệu tờ khai"; không param → shell cũ render (có tiêu đề "Import Dữ liệu").
    - _Requirements: 3.1_

  - [x] 6.8 Checkpoint khung trang
    - Lệnh: `pnpm run typecheck:frontend`; `pnpm lint`; `pnpm exec vitest run tests/importWorkspace.contrast.test.tsx tests/importWorkspace.primitives.test.tsx tests/importWorkspace.liveRegion.test.tsx tests/importWorkspace.toastPrefix.test.tsx tests/importWorkspace.access.test.tsx tests/importWorkspace.tab.test.tsx tests/importWorkspace.focusTargets.test.tsx tests/importWorkspace.page.test.tsx tests/importWorkspace.mount.test.tsx tests/dataImporter.preview.test.jsx`.
    - Test fail mới: xác định pre-existing hay regression bằng `git stash`.
    - Nghiệm thu: các lệnh exit 0.
    - _Requirements: 3.1, 3.4, 8.1_

- [x] 7. Wizard nhập dữ liệu (một luồng cho Nguồn Excel và Nguồn ECUS)
  - [x] 7.1 Kiểu state và hàm guard của wizard
    - File: tạo mới `src/components/importWorkspace/importWizard/importWizardMachine.ts`; tạo mới `tests/importWizardMachine.test.tsx`.
    - Bước làm:
      1. Kiểu `ImportSourceKind`, `WizardStatus`, `ReviewFilter`, `ImportWizardState`, `ImportUiError` và `ImportWizardEvent` (union mọi event của bảng chuyển trạng thái) đúng mục "Kiểu dữ liệu".
      2. `createInitialWizardState(access, now)` (7 ngày tính cả hôm nay theo giờ địa phương; `source === 'ecus'` và ngày hợp lệ → `sourceReady`), `stepOf`, `hasWork`, `validateEcusParams(e, today)` (trống, `from > to`, `to > today`, > 31 ngày), `isSourceReady`, `isWizardBusy`, `canGoBack` đúng bảng "Hàm suy diễn và guard". Hàm thuần, không đọc `window`, không import React.
      3. File > 250 dòng → tách guard sang `importWizard/importWizardGuards.ts`, `importWizardMachine.ts` re-export.
    - Nghiệm thu: mọi hàm thuần, test không cần DOM.
    - Test: `tests/importWizardMachine.test.tsx` — state đầu cho 3 bộ quyền; `from`/`to` mặc định với `now` cố định (gồm ngày đầu tháng); `validateEcusParams` đủ 5 lỗi; `stepOf` cho mọi status; `isWizardBusy` với `runInBackground`.
    - _Requirements: 4.1, 4.3, 4.4_

  - [x] 7.2 Reducer `importWizardReducer` theo bảng chuyển trạng thái
    - File: sửa `src/components/importWorkspace/importWizard/importWizardMachine.ts` (hoặc tạo mới `importWizard/importWizardReducer.ts` nếu machine > 250 dòng); sửa `tests/importWizardMachine.test.tsx`.
    - Bước làm:
      1. Cài đủ các dòng của "Bảng chuyển trạng thái" theo pseudo-code "Reducer (pseudo-code)"; event không khớp trạng thái → trả đúng tham chiếu state cũ.
      2. `ECUS_PARAMS_CHANGED` mang `today: string`; `COMMIT_START`, `RESET`, `RESUME_JOB` mang `now` để reducer thuần; `withReadiness` tính `fieldErrors`.
      3. Đổi nguồn, file, khoảng ngày hoặc bộ lọc xóa `preview` (Req 4.9); `committing` không nhận `COMMIT_START` lần hai (Req 4.10).
    - Nghiệm thu: mỗi dòng bảng có ít nhất một test.
    - Test: `tests/importWizardMachine.test.tsx` — một `it` cho mỗi dòng bảng (gồm guard sai → cùng tham chiếu); `BACK` từ `failed` với `preview_stale` không đổi state; 3 nhánh `RETRY`.
    - _Requirements: 4.1, 4.4, 4.5, 4.8, 4.9, 4.10_

  - [x] 7.3 Property test bất biến reducer (Property 1)
    - File: sửa `tests/importWizardMachine.test.tsx`.
    - Bước làm:
      1. Property `fast-check` (≥ 200 lần chạy): chuỗi event ngẫu nhiên dài 1–60 (gồm event không hợp lệ) áp lên `createInitialWizardState(access)` với `access` ngẫu nhiên.
      2. Assert 5 mệnh đề (a)–(e) của Property 1; gắn `**Validates: Requirements 4.1, 4.4, 4.5**`.
    - Nghiệm thu: property pass; fail → ghi counterexample, không sửa code trong task này.
    - Test: như trên.
    - _Requirements: 4.1, 4.4, 4.5, 4.10_

  - [x] 7.4 Đọc và ánh xạ file Excel `excelImportParsing.ts`
    - File: tạo mới `src/components/importWorkspace/importWizard/excelImportParsing.ts`; tạo mới `tests/importWorkspace.excelParsing.test.tsx`.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline) các hàm tái dùng (không sửa): `rtk grep "parseDataImporterWorkbook|detectDateOrder|ensureLicenseFields|ACCEPTED_IMPORT_EXTENSIONS|MAX_IMPORT_FILE_SIZE_BYTES|MAX_IMPORT_ROWS" src tests`.
      2. `validateImportFile`, `readImportWorkbook`, `mapSheetRows` đúng chữ ký và mã lỗi (`file_type`, `file_too_large`, `file_empty`, `no_sheet`, `no_rows`, `too_many_rows`) ở design mục `importWizard/excelImportParsing.ts`.
      3. `mapSheetRows` tái dùng pipeline `useDataImporterImportFlow.js:168-193`; KHÔNG chặn cả file khi có dòng sai ngày; KHÔNG lọc dòng thiếu `so_tk`/`date`; mỗi hàng có `source_row_number = index + 2` (ĐC-12).
    - Nghiệm thu: không sửa file trong `src/lib` và `src/components/dataImporter`.
    - Test: `tests/importWorkspace.excelParsing.test.tsx` — `.xls` → `file_type`; 6MB → `file_too_large`; 0 byte → `file_empty`; parser giả trả 0 dòng → `no_rows`, 5001 dòng → `too_many_rows`; dòng thiếu `so_tk` vẫn có trong kết quả với `source_row_number` đúng.
    - _Requirements: 4.2, 4.4_

  - [x] 7.5 File mẫu `importTemplate.ts`
    - File: tạo mới `src/components/importWorkspace/importWizard/importTemplate.ts`; sửa `tests/importWorkspace.excelParsing.test.tsx`.
    - Bước làm:
      1. `IMPORT_TEMPLATE_HEADERS` và `downloadImportTemplate()` (nạp `xlsx` lazy bằng `await import('xlsx')`, file `mau-nhap-to-khai.xlsx`, sheet "To khai", 1 dòng header + 1 dòng ví dụ) đúng design.
      2. Header nào `mapRow` (`src/lib/importer.js:291`) không ánh xạ được → bỏ khỏi mẫu và ghi vào báo cáo.
    - Nghiệm thu: mọi header còn lại ánh xạ đúng field.
    - Test: với mỗi header, `mapRow` của dòng ví dụ ra đúng field (`so_tk, nhanh, date, ma_hq, loai_hinh, num_items, mst, cong_ty, agency, co_line_count`, số GP qua `DIRECT_LICENSE_COUNT_FIELDS` `src/lib/rules.js:1131-1134`).
    - _Requirements: 4.2_

  - [x] 7.6 Poller job có giãn cách `useImportJobPoller.ts`
    - File: tạo mới `src/components/importWorkspace/importWizard/useImportJobPoller.ts`; tạo mới `tests/importWorkspace.jobPoller.test.tsx`.
    - Bước làm:
      1. `nextPollDelay` (thuần) và hook đúng design mục `importWizard/useImportJobPoller.ts`: lần đầu 1000ms; `elapsed < 30s` → 2000ms; `< 5 phút` → 5000ms; còn lại 10000ms; dùng `setTimeout` nối tiếp.
      2. Lỗi mạng/5xx thử lại sau 2000, 4000, 8000ms, quá 3 lần liên tiếp → `onGiveUp(poll_failed)`; 404 → `onGiveUp(job_not_found)` ngay; `completed`/`failed` → `onTerminal`; tạm dừng khi `document.visibilityState === 'hidden'`; unmount → abort request + clear timeout.
    - Nghiệm thu: không dùng `setInterval`.
    - Test: `tests/importWorkspace.jobPoller.test.tsx` (fake timers) — lịch 1s/2s/5s/10s; retry 2/4/8s rồi give up; một lần thành công reset bộ đếm; 404; dừng ở `completed`; hidden không poll; số lần poll trong 5 phút đầu ≤ 70 (tiêu chí nghiệm thu đo được số 4 của design).
    - _Requirements: 4.6_

  - [ ]* 7.7 Property test lịch poll (Property 5)
    - File: sửa `tests/importWorkspace.jobPoller.test.tsx`.
    - Bước làm:
      1. Property `fast-check` (≥ 200 lần chạy): dãy `elapsedMs` tăng dần trong [0, 2 giờ] và dãy phản hồi ngẫu nhiên (thành công, lỗi mạng, 404, terminal).
      2. Assert các mệnh đề của Property 5; gắn `**Validates: Requirements 4.6**`.
    - Nghiệm thu: property pass.
    - Test: như trên.
    - _Requirements: 4.6_

  - [x] 7.8 Lưu job ECUS đang chạy trong `sessionStorage`
    - File: tạo mới `src/components/importWorkspace/importWizard/activeImportJobStorage.ts`; tạo mới `tests/importWorkspace.activeJobStorage.test.tsx`.
    - Bước làm: `ACTIVE_IMPORT_JOB_KEY`, `saveActiveImportJob`, `readActiveImportJob` (JSON sai → xóa key, trả null), `clearActiveImportJob` đúng design; mọi thao tác trong try/catch; không dùng shared-sync storage.
    - Nghiệm thu: `sessionStorage` ném lỗi (chế độ riêng tư) không làm hàm ném ra ngoài.
    - Test: round-trip; JSON hỏng → null và key bị xóa; `sessionStorage.setItem` ném → không ném.
    - _Requirements: 4.6_

  - [x] 7.9 Stepper và footer của wizard
    - File: tạo mới `src/components/importWorkspace/importWizard/ImportWizardStepper.tsx`, `src/components/importWorkspace/importWizard/ImportWizardFooter.tsx`; tạo mới `tests/importWizard.chrome.test.tsx`.
    - Bước làm:
      1. Stepper đúng design mục `importWizard/ImportWizardStepper.tsx`: nhãn `wizard.stepCounter`; `<ol aria-label>` với lớp `hidden sm:flex`, bước hiện tại `aria-current="step"`; dưới `sm` hiện `role="progressbar"` (`sm:hidden`) có `aria-valuenow/min/max`; chỉ hiển thị, không bấm được.
      2. Footer đúng design mục `importWizard/ImportWizardFooter.tsx` (sticky ở mobile, tĩnh từ `sm`); `primaryBusy` → `LoaderCircle` với `motion-safe:animate-spin`, `aria-busy="true"`, nút disabled; `primaryDescribedBy` → `aria-describedby`.
    - Nghiệm thu: control chính có lớp `h-11 sm:h-9`.
    - Test: `aria-current="step"` đúng bước; progressbar có `aria-valuenow`; footer disabled + `aria-describedby`; spinner có `motion-safe:animate-spin`.
    - _Requirements: 4.1, 4.10, 8.4, 8.5_

  - [x] 7.10 Bước 1: chọn nguồn và panel Excel
    - File: tạo mới `src/components/importWorkspace/importWizard/ImportSourceStep.tsx`, `src/components/importWorkspace/importWizard/ExcelSourcePanel.tsx`; tạo mới `tests/importWizard.source.test.tsx`.
    - Bước làm:
      1. `ImportSourceStep` đúng design: h2 `source.title` có `ref` và `tabIndex={-1}`; `RadioGroup` 2 thẻ nguồn (`FileSpreadsheet`/`Database`, `cursor-pointer`); ẩn thẻ không có quyền; chỉ 1 nguồn → không render radiogroup; đổi nguồn → `SELECT_SOURCE`.
      2. `ExcelSourcePanel` đúng design: một nút "Chọn file" + `<input id="import-file-input" type="file" className="sr-only" accept={ACCEPTED_IMPORT_EXTENSIONS.join(',')}>` có `<label>`; kéo-thả (nhiều file → lấy file đầu và announce `source.file.multipleDropped`); `(pointer: coarse)` → chữ `source.file.dropzoneTouch`; `parsing` → spinner; thẻ thông tin file + nút bỏ chọn; lỗi `stage === 'parse'` → `ImportErrorSummary` ngay dưới vùng chọn file; nút `Download` "Tải file mẫu".
    - Nghiệm thu: DOM chỉ có một nút chọn file (Req 3.5).
    - Test: `tests/importWizard.source.test.tsx` — chỉ quyền file → không có radiogroup; `getByLabelText` tìm được input file và `userEvent.upload` hoạt động; `accept=".xlsx,.xlsm"`; lỗi định dạng hiển thị tại vùng chọn file; số nút "Chọn file" bằng 1.
    - _Requirements: 3.5, 4.2, 8.2_

  - [x] 7.11 Panel ECUS và bộ mã hóa danh sách MST
    - File: tạo mới `src/components/importWorkspace/settings/mstListCodec.ts`, `src/components/importWorkspace/importWizard/EcusSourcePanel.tsx`; tạo mới `tests/importWorkspace.mstListCodec.test.tsx`, `tests/importWizard.ecusSource.test.tsx`.
    - Bước làm:
      1. `parseMstList`, `formatMstList` đúng design mục `settings/ImportSettingsTab.tsx` và các form (tách `/[\s,;]+/`, bỏ `-`, giữ chuỗi khớp `^\d{10}(\d{3})?$`, bỏ trùng giữ thứ tự).
      2. `EcusSourcePanel` đúng design: trạng thái kết nối theo `EcusConnectionState` (ánh xạ từ `readEcusStatus()`); 2 `<Input type="date">` id `ecus-from`, `ecus-to`; chip MST + input `ecus-mst-input` (Enter hoặc nút thêm); lỗi trường có `aria-invalid` + `aria-describedby`; kết nối chưa sẵn sàng → cảnh báo `source.ecus.connectionWarning` + link mở tab Cấu hình; không hiển thị `requestTimeout` (QĐ-07 phương án a).
      3. Theo kết luận ở 3.6 bước 5: nếu server không tự áp `excludeTaxCodes` của cấu hình thì wizard gửi `excludeTaxCodes` lấy từ `readEcusConfig()` ở cả preview và commit; ghi lựa chọn vào báo cáo.
    - Nghiệm thu: chip MST mặc định bằng `config.includeTaxCodes` qua `ECUS_DEFAULTS_LOADED`.
    - Test: `tests/importWorkspace.mstListCodec.test.tsx` (chuỗi lẫn dấu phẩy và xuống dòng, MST 13 số, giá trị sai vào `invalid`); `tests/importWizard.ecusSource.test.tsx` (4 trạng thái kết nối; MST sai → lỗi trường; khoảng > 31 ngày → lỗi `dateRangeTooLong`).
    - _Requirements: 4.3, 6.2_

  - [ ]* 7.12 Property test bộ mã hóa MST (Property 8)
    - File: sửa `tests/importWorkspace.mstListCodec.test.tsx`.
    - Bước làm:
      1. Property `fast-check` (≥ 200 lần chạy) theo 2 mệnh đề của Property 8.
      2. Gắn `**Validates: Requirements 6.2**`.
    - Nghiệm thu: property pass.
    - Test: như trên.
    - _Requirements: 6.2_

  - [x] 7.13 Bước 2: Kiểm tra (thẻ số liệu, danh sách lỗi, bảng hàng)
    - File: tạo mới `src/components/importWorkspace/importWizard/ImportReviewStep.tsx`, `src/components/importWorkspace/importWizard/ImportPreviewSummary.tsx`, `src/components/importWorkspace/importWizard/ImportIssuesList.tsx`, `src/components/importWorkspace/importWizard/ImportPreviewTable.tsx`; tạo mới `tests/importWizard.review.test.tsx`.
    - Bước làm:
      1. Props và hành vi đúng design mục `importWizard/ImportReviewStep.tsx`, …: 6 thẻ (`grid-cols-2 md:grid-cols-3 lg:grid-cols-6`) + meta `filteredByTaxCode` khi > 0; cảnh báo `review.rowsTruncated` và `review.limited`; `ImportIssuesList` tối đa 5 issue + nút tải CSV (`buildIssuesCsv`, tên `loi-nhap-${yyyyMMdd-HHmm}.csv`); `ToggleGroup` 5 bộ lọc kèm số đếm; bảng trong `overflow-x-auto` có `<caption className="sr-only">`, `<th scope="col">`, phân trang 50 dòng, cột "Loại hình" `hidden xl:table-cell`.
      2. `hasWork = false` → nút "Tiếp tục" disabled và `aria-describedby` trỏ tới đoạn `review.nothingToImport`.
    - Nghiệm thu: mỗi file ≤ 250 dòng.
    - Test: `tests/importWizard.review.test.tsx` — 6 thẻ đúng số; lọc đổi bảng; bảng rỗng sau lọc → `review.filterEmpty`; CSV có BOM và đúng cột; cảnh báo truncated/limited; 0 hàng thêm/cập nhật → nút disabled + `aria-describedby`.
    - _Requirements: 4.4, 8.2, 8.5_

  - [x] 7.14 Bước 3: Xác nhận và hộp thoại ghi
    - File: tạo mới `src/components/importWorkspace/importWizard/ImportConfirmStep.tsx`, `src/components/importWorkspace/importWizard/ImportCommitDialog.tsx`; tạo mới `tests/importWizard.confirm.test.tsx`.
    - Bước làm:
      1. Tóm tắt `confirm.summaryLine`; checkbox `opt-auto-assign` (chỉ nguồn `file`, mặc định `true`) → `OPTIONS_CHANGED` (reducer chạy lại kiểm tra); `Textarea` `opt-reason` maxLength 200; nút `confirm.start` → `OPEN_CONFIRM_DIALOG`.
      2. `ImportCommitDialog` dùng `AlertDialog` với chuỗi `dialog.*` (không dùng câu "không thể hoàn tác", RV-23); `pending` → disable 2 nút và Esc không đóng; đóng hộp thoại → focus về nút "Bắt đầu nhập".
    - Nghiệm thu: bước này không có checkbox "Upsert…" hoặc "Ghi đè…".
    - Test: `tests/importWizard.confirm.test.tsx` — checkbox ẩn với nguồn ECUS; đổi checkbox phát `OPTIONS_CHANGED`; dialog mở/đóng và focus trả về; `pending` disable nút (chặn gửi trùng).
    - _Requirements: 4.5, 4.10, 8.2_

  - [x] 7.15 Bước 4: Tiến độ và kết quả
    - File: tạo mới `src/components/importWorkspace/importWizard/ImportProgressStep.tsx`, `src/components/importWorkspace/importWizard/ImportResultPanel.tsx`; tạo mới `tests/importWizard.progress.test.tsx`.
    - Bước làm:
      1. `ImportProgressStep` đúng design: `useElapsed(startedAt)` (interval 1s, deps `[startedAt]`, sửa RV-24); `progress` trong [0,1] → `role="progressbar" aria-valuenow`; không có → indeterminate với `aria-valuetext`; nhãn bước `progress.steps[job.step]`, fallback `progress.running`; nút "Chạy nền" chỉ với ECUS; nguồn Excel hiện `progress.file.keepOpen`.
      2. `ImportResultPanel`: `done` → `ImportPreviewSummary mode="result"` (4 số từ `result` server, RV-22) + meta lô + nút `result.openList`, `result.importAnother`; `failed` → `ImportErrorSummary` (message + mã lỗi) + nút `result.retry`, `result.backToReview` (đổi thành `result.recheck` khi `preview_stale`), `result.importAnother`; nguồn Excel lỗi hiện `result.atomicNote`.
    - Nghiệm thu: không hiển thị thành công khi `result` là null.
    - Test: `tests/importWizard.progress.test.tsx` — elapsed tăng theo fake timer và interval không bị tạo lại khi re-render; progressbar determinate và indeterminate; kết quả hiện đúng 4 số server; failed hiện mã lỗi; `preview_stale` đổi nút.
    - _Requirements: 4.6, 4.7, 4.8_

  - [x] 7.16 Side-effect của wizard `useImportWizardEffects.ts`
    - File: tạo mới `src/components/importWorkspace/importWizard/useImportWizardEffects.ts`; tạo mới `tests/importWizard.effects.test.tsx`.
    - Bước làm:
      1. Cài đủ bảng "Side-effect theo trạng thái": `parsing` → parse file; `validating` (file: `mapSheetRows` lại khi `revalidateTarget === 'confirm'`, `previewFile` với `rowsLimit: 2000`; ECUS: `previewEcus` với `from`, `to`, `includeTaxCodes`, `rowsLimit: 2000`); `committing` (file: một `commitFile` có `previewHash`; ECUS: `commitEcus` với `async: true`, `previewHash`, `fetchedTotal` → `saveActiveImportJob` → `poller.start`); `done` → `await onCommitted()` + announce + `toast.success(copy.toast.importDone, { prefix: false })`; `failed` → announce; `RUN_IN_BACKGROUND` → `backgroundOperationsStore.start({ id, kind: 'sync', label })` (`src/lib/backgroundOperationsStore.ts:52`, `:159-161`), terminal → `complete(id, 'success' | 'error')`.
      2. Mỗi request có `AbortController`; rời trạng thái hoặc unmount → abort; phản hồi lệch `requestId` bị bỏ qua.
      3. File > 250 dòng → tách nhánh commit sang `importWizard/useImportWizardCommitEffects.ts`.
    - Nghiệm thu: file Excel 5.000 dòng phát đúng 1 `file-preview` + 1 `file-commit` (tiêu chí nghiệm thu đo được số 2 của design).
    - Test: `tests/importWizard.effects.test.tsx` (API giả) — số request và body; ECUS commit gửi `async: true`, `previewHash`, `from`/`to` đang chọn; phản hồi đến sau abort bị bỏ qua; `onCommitted` được gọi đúng 1 lần trước khi nút "Xem trong danh sách" xuất hiện; toast có `{ prefix: false }`.
    - _Requirements: 2.3, 4.3, 4.6, 4.7, 4.8_

  - [x] 7.17 Lắp `ImportWizard` và gắn vào tab "Nhập dữ liệu"
    - File: tạo mới `src/components/importWorkspace/importWizard/ImportWizard.tsx`; sửa `src/components/importWorkspace/ImportWorkspacePage.tsx` (panel `import`); tạo mới `tests/importWizard.flow.test.tsx`.
    - Bước làm:
      1. Props đúng design mục `importWizard/ImportWizard.tsx`; `useReducer((s, e) => importWizardReducer(s, e, access), access, createInitialWizardState)`; `useImportWizardEffects`; `useUnsavedChangesGuard({ dirty: isWizardBusy(state), message: copy.wizard.leaveWarning })` (`src/hooks/useUnsavedChangesGuard.ts:142-206`); `stepOf` đổi → focus h2 của bước mới + announce `wizard.stepAnnounce`.
      2. Mount: `readActiveImportJob()` có job và `access.canSyncEcus` → `RESUME_JOB` rồi poll tiếp.
      3. Xác minh (điểm chưa rõ của design): `TabsContent` cấp app shell (`src/components/KPICalculator.tsx:248-260`) có giữ module mounted khi đổi tab app không; ghi kết luận vào báo cáo (wizard đã dùng `sessionStorage` nên kết luận không chặn task).
      4. Gắn `<ImportWizard …/>` vào panel `import` của `ImportWorkspacePage.tsx`.
    - Nghiệm thu: đổi tab con rồi quay lại không mất trạng thái wizard (`forceMount`).
    - Test: `tests/importWizard.flow.test.tsx` (fetch giả lập server) — Excel: chọn file → Kiểm tra → lọc → Xác nhận → hộp thoại → kết quả lấy số từ server → `onCommitted` được gọi; đổi "Tự gán" gọi lại `file-preview`; ECUS: mặc định 7 ngày gửi đúng `from`/`to`, commit `async: true` + `previewHash`, poll tới `completed`, "Chạy nền" gỡ `beforeunload`; mount mới với job trong `sessionStorage` → tiếp tục poll; lỗi 409 → nút `result.recheck`; 413; 500 (Excel hiện `result.atomicNote`); lỗi mạng.
    - _Requirements: 2.3, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10_

  - [x] 7.18 Checkpoint wizard
    - Lệnh: `pnpm run typecheck:frontend`; `pnpm lint`; `pnpm exec vitest run tests/importWizardMachine.test.tsx tests/importWorkspace.excelParsing.test.tsx tests/importWorkspace.jobPoller.test.tsx tests/importWorkspace.activeJobStorage.test.tsx tests/importWizard.chrome.test.tsx tests/importWizard.source.test.tsx tests/importWizard.ecusSource.test.tsx tests/importWorkspace.mstListCodec.test.tsx tests/importWizard.review.test.tsx tests/importWizard.confirm.test.tsx tests/importWizard.progress.test.tsx tests/importWizard.effects.test.tsx tests/importWizard.flow.test.tsx tests/importWorkspace.page.test.tsx`.
    - Test fail mới: xác định pre-existing hay regression bằng `git stash`.
    - Nghiệm thu: các lệnh exit 0.
    - _Requirements: 4.1, 4.4, 4.7_

- [x] 8. Tab "Lịch sử nhập"
  - [x] 8.1 Hook `useImportHistory`
    - File: tạo mới `src/components/importWorkspace/history/useImportHistory.ts`; tạo mới `tests/importWorkspace.historyHook.test.tsx`.
    - Bước làm:
      1. Chữ ký đúng design mục `history/ImportHistoryTab.tsx`, …; gọi `api.listJobs({ source, status, limit: 50 })`; bộ lọc đọc/ghi query `historySource`, `historyStatus` bằng `history.replaceState` (giữ mọi param khác).
      2. Poll: có job `queued | running` và `document.visibilityState === 'visible'` → reload mỗi 5000ms bằng `setTimeout` nối tiếp; không có → dừng; unmount → abort.
    - Nghiệm thu: không poll khi không có job đang chạy.
    - Test: `tests/importWorkspace.historyHook.test.tsx` (fake timers) — poll 5s khi có job `running`, dừng khi hết; tab ẩn không poll; đổi bộ lọc → gọi lại với query đúng và cập nhật URL; lỗi → `error` có message tiếng Việt.
    - _Requirements: 5.3_

  - [x] 8.2 Bảng lịch sử, tab Lịch sử và gắn vào trang
    - File: tạo mới `src/components/importWorkspace/history/ImportHistoryTab.tsx`, `src/components/importWorkspace/history/ImportHistoryTable.tsx`; sửa `src/components/importWorkspace/ImportWorkspacePage.tsx` (panel `history`); tạo mới `tests/importWorkspace.history.test.tsx`.
    - Bước làm:
      1. Theo wireframe "tab Lịch sử nhập" và copy deck mục "Lịch sử nhập": h2; nút `history.refresh` + "Cập nhật HH:mm"; 2 `Select` lọc nguồn/trạng thái có nhãn; `scope === 'own'` → meta `history.scopeOwn`.
      2. Bảng desktop `hidden md:block` trong `overflow-x-auto` (cột Thời lượng và Bị khóa `hidden lg:table-cell`); thẻ mobile `md:hidden`; `ImportStatusBadge` cho trạng thái; lỗi job ở hàng phụ `colSpan` (`job_stale` dùng `errors.jobStale`); số `tabular-nums text-right`; thời lượng `formatDuration`.
      3. Không có job → `EmptyState` `history.empty.*` với hành động gọi `onStartImport` (chỉ khi `import` có trong `visibleTabs`).
      4. Gắn `<ImportHistoryTab …/>` vào panel `history` của trang.
    - Nghiệm thu: mỗi file ≤ 250 dòng.
    - Test: `tests/importWorkspace.history.test.tsx` — render bảng và thẻ từ dữ liệu mẫu N2; đổi lọc cập nhật query; `scope: 'own'` hiện ghi chú; empty state có hành động; lỗi job hiển thị ở hàng phụ.
    - _Requirements: 5.3, 5.4, 8.5_

- [x] 9. Tab "Cấu hình nguồn"
  - [x] 9.1 Hook form cấu hình `useSettingsForm`
    - File: tạo mới `src/components/importWorkspace/settings/useSettingsForm.ts`; tạo mới `tests/importWorkspace.settingsForm.test.tsx`.
    - Bước làm: `useSettingsForm<T>(load, save)` đúng chữ ký ở design; `dirty = JSON.stringify(initial) !== JSON.stringify(draft)`; `submit` thành công → `initial = draft = kết quả server` + `toast.success(copy.settings.saved, { prefix: false })`; lỗi → `error`, giữ `draft`; `reset` trả `draft` về `initial`.
    - Nghiệm thu: file ≤ 120 dòng.
    - Test: `tests/importWorkspace.settingsForm.test.tsx` — load; sửa → `dirty`; submit thành công hết `dirty`; submit lỗi giữ `draft` và đặt `error`; `reset`.
    - _Requirements: 6.5_

  - [x] 9.2 Form kết nối ECUS
    - File: tạo mới `src/components/importWorkspace/settings/EcusConnectionForm.tsx`; tạo mới `tests/importWorkspace.settingsConnection.test.tsx`.
    - Bước làm:
      1. Trường và validate đúng dòng `EcusConnectionForm` của bảng "Form cấu hình nguồn"; mỗi input có `<Label htmlFor>`; lỗi trường `aria-invalid` + `aria-describedby`; `ImportErrorSummary` có link `#field-id`.
      2. Ô mật khẩu luôn trống khi tải, `autoComplete="new-password"`, placeholder `settings.connection.passwordKept` khi `hasPassword`; lưu gửi `preservePassword: password === ''` và không gửi field `password` khi trống.
      3. "Kiểm tra kết nối" gọi `readEcusStatus()` (kiểm cấu hình đã lưu) và bị disable khi `dirty`, tooltip `settings.connection.testNeedsSave` (ĐC-09).
    - Nghiệm thu: mật khẩu không bao giờ được điền sẵn.
    - Test: `tests/importWorkspace.settingsConnection.test.tsx` — ô mật khẩu trống khi server trả `hasPassword: true`; lưu với ô trống → `preservePassword: true` và body không có `password`; có nhập mật khẩu → `preservePassword: false`; nút kiểm tra disabled khi dirty; validate cổng 1–65535 và timeout 10–600.
    - _Requirements: 6.1, 6.5, 8.2, 8.3_

  - [x] 9.3 Form lọc MST và lịch đồng bộ
    - File: tạo mới `src/components/importWorkspace/settings/EcusFilterScheduleForm.tsx`; tạo mới `tests/importWorkspace.settingsFilters.test.tsx`.
    - Bước làm:
      1. Trường và validate đúng dòng `EcusFilterScheduleForm`; MST qua `mstListCodec` (7.11); MST sai → lỗi `settings.filters.invalidMst` liệt kê giá trị sai; lưu `{ config, preservePassword: true }`.
      2. Xác minh (điểm chưa rõ của design): `formatEcusSyncConfigForClient` có trả mô tả lịch dạng chữ (cronstrue) không; có → hiển thị chỉ đọc cạnh biểu thức cron; không → chỉ hiển thị cron. Ghi kết luận vào báo cáo.
    - Nghiệm thu: lưu form này không làm mất mật khẩu đã lưu.
    - Test: `tests/importWorkspace.settingsFilters.test.tsx` — MST sai báo lỗi tại trường; `minutes` ngoài 5–59 báo lỗi; `custom` cron sai số trường báo lỗi; `rangeDays` ngoài 1–31 báo lỗi; lưu gửi `preservePassword: true`.
    - _Requirements: 6.2, 6.5_

  - [x] 9.4 Form mã C/O
    - File: tạo mới `src/components/importWorkspace/settings/CoCodeConfigForm.tsx`; tạo mới `tests/importWorkspace.settingsCoCodes.test.tsx`.
    - Bước làm: textarea `co-whitelist`, `co-blacklist` (mỗi dòng một mã; trim, bỏ dòng trống, upper-case, bỏ trùng); mã có trong cả hai danh sách → lỗi `settings.coCodes.conflict`; đọc/lưu qua `readCoCodes` / `saveCoCodes`.
    - Nghiệm thu: body lưu chỉ gồm `whitelist`, `blacklist`.
    - Test: `tests/importWorkspace.settingsCoCodes.test.tsx` — chuẩn hóa danh sách; xung đột chặn lưu; lưu thành công cập nhật `initial`.
    - _Requirements: 6.3, 6.5_

  - [x] 9.5 Form đối soát C/O và cảnh báo tờ khai
    - File: tạo mới `src/components/importWorkspace/settings/CoDiscrepancyMonitorForm.tsx`, `src/components/importWorkspace/settings/DeclarationAlertConfigForm.tsx`; tạo mới `tests/importWorkspace.settingsMonitoring.test.tsx`.
    - Bước làm:
      1. `CoDiscrepancyMonitorForm`: trường và validate đúng bảng; hiển thị chỉ đọc `state.lastRunAt`, `mismatchCount`, `totalChecked`, `status`, `error` (`declarationCoMonitoring.ts:24-35`); nút `Play` "Chạy đối soát ngay" → `runCoDiscrepancy()`.
      2. `DeclarationAlertConfigForm`: `alert-enabled`, `alert-threshold-days` (1–90), `alert-auto-resolve`; `channel` chỉ đọc.
    - Nghiệm thu: hai form có đủ trường của các panel cũ đang bị comment (`DataImporterShell.jsx:249-253`).
    - Test: `tests/importWorkspace.settingsMonitoring.test.tsx` — validate `rangeDays`, `sampleLimit`, `thresholdDays`; "Chạy đối soát ngay" gọi API; lưu gửi đúng body.
    - _Requirements: 6.4, 6.5_

  - [x] 9.6 Lắp tab "Cấu hình nguồn" và gắn vào trang
    - File: tạo mới `src/components/importWorkspace/settings/ImportSettingsTab.tsx`; sửa `src/components/importWorkspace/ImportWorkspacePage.tsx` (panel `settings`); tạo mới `tests/importWorkspace.settings.test.tsx`.
    - Bước làm:
      1. Section theo quyền: `connection`, `filters`, `coCodes`, `coMonitor` cần `canManageSources`; `alerts` cần `canManageAlerts`; section lưu ở query `importSection` (mặc định section đầu tiên có quyền).
      2. Từ `lg` (1024px): nav trái 220px `sticky top-4`; dưới `lg`: `Select` chọn section ở đầu tab; form 1 cột dưới `md`, 2 cột từ `md`.
      3. Form `dirty` khi đổi section hoặc rời tab → `useUnsavedChangesGuard({ dirty, message: copy.settings.unsavedConfirm })` (`guardNavigation`); rời trang khi `dirty` → `beforeunload`.
      4. Gắn `<ImportSettingsTab …/>` vào panel `settings` của trang.
    - Nghiệm thu: người chỉ có `alertsManage` chỉ thấy section `alerts`.
    - Test: `tests/importWorkspace.settings.test.tsx` — section theo 2 bộ quyền; `importSection` trên URL; đổi section khi dirty → hộp thoại xác nhận, Hủy giữ section cũ; rời tab khi dirty → hộp thoại xác nhận.
    - _Requirements: 6.1, 6.4, 6.5, 8.5_

- [x] 10. Tab "Danh sách tờ khai"
  - [x] 10.1 Tab Danh sách tái sử dụng ResultsPanel, bỏ tùy chọn import
    - File: tạo mới `src/components/importWorkspace/ImportListTab.tsx`; sửa `src/components/importWorkspace/ImportWorkspacePage.tsx` (panel `list`); tạo mới `tests/importWorkspace.listTab.test.tsx`.
    - Bước làm:
      1. Xác minh (điểm chưa rõ của design): tên chính xác của hàm tải lại dữ liệu đã lưu mà `useDataImporterContainerProps` trả về và đường truyền tới `resultsPanelProps` (`rtk grep "loadSavedRows|onLoadSavedRows" src/components/dataImporter`; đã thấy ở `useDataImporterContainerProps.js:252`, `:422`); ghi tên vào báo cáo.
      2. `ImportListTab` đúng design mục `ImportListTab.tsx`: gọi `useDataImporterContainerProps(legacyProps)`; render các dialog, `DataImporterSummaryCards`, `DataImporterUpdatedRowsBanner`, `DataImporterListControlsPanel`, `DataImporterResultsPanel`; KHÔNG render `DataImporterFileActions`, `DataImporterImportPreviewSummary`, `EcusSyncTab`.
      3. Ẩn 3 tùy chọn import mà không sửa file cũ: truyền `{ ...listControlsPanelProps, canEdit: false }` cho `DataImporterListControlsPanel` (trong panel này `canEdit` chỉ điều khiển khối tùy chọn import `:59-90`; xác nhận lại bằng `rtk grep "canEdit" src/components/dataImporter/DataImporterListControlsPanel.jsx` trước khi dùng). Khối này bị xóa hẳn ở 12.7.
      4. Effect: `refreshToken` đổi và `> 0` → gọi hàm tải lại với `{ bypassConfirm: true }`; mount khi container ở `mode !== 'saved'` → tải dữ liệu đã lưu.
      5. Không có tờ khai → `EmptyState` `list.empty.*`, hành động mở tab `import` khi tab này có trong `visibleTabs`.
      6. Không sửa `useDataImporterContainerProps.js` (đang 806 dòng).
      7. Gắn `<ImportListTab …/>` vào panel `list` của trang.
    - Nghiệm thu: tab không có checkbox "Upsert…", "Ghi đè…", "Tự gán…" và không có nút "Hiển thị dữ liệu đã lưu".
    - Test: `tests/importWorkspace.listTab.test.tsx` — 3 checkbox và nút trên không có (`queryByText` trả null); `refreshToken` 0 → 1 gọi tải lại đúng 1 lần; empty state có hành động khi có quyền nhập.
    - _Requirements: 3.5, 4.7, 9.1, 9.2, 9.4_

  - [x] 10.2 Checkpoint tab Lịch sử, Cấu hình nguồn, Danh sách
    - Lệnh: `pnpm run typecheck:frontend`; `pnpm lint`; `pnpm exec vitest run tests/importWorkspace.historyHook.test.tsx tests/importWorkspace.history.test.tsx tests/importWorkspace.settingsForm.test.tsx tests/importWorkspace.settingsConnection.test.tsx tests/importWorkspace.settingsFilters.test.tsx tests/importWorkspace.settingsCoCodes.test.tsx tests/importWorkspace.settingsMonitoring.test.tsx tests/importWorkspace.settings.test.tsx tests/importWorkspace.listTab.test.tsx tests/importWorkspace.page.test.tsx tests/dataImporter.preview.test.jsx`.
    - QA thủ công (người dùng thực hiện; agent không tự khởi động server): mở `?tab=import&importUi=v2` ở 375/768/1024/1440, đi qua 4 tab và luồng wizard Excel; ghi kết quả vào báo cáo.
    - Test fail mới: xác định pre-existing hay regression bằng `git stash`.
    - Nghiệm thu: các lệnh exit 0.
    - _Requirements: 3.2, 5.3, 6.5, 8.5_

- [x] 11. Chuyển mặc định sang giao diện mới (Rollout GĐ 3)
  - [x] 11.1 Đảo cờ: v2 mặc định, `?importUi=v1` quay lại giao diện cũ
    - File: sửa `src/components/DataImporter.tsx`; sửa `tests/importWorkspace.mount.test.tsx` và test cũ phụ thuộc giao diện v1 mặc định.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "components/DataImporter|Import Dữ liệu|Import dữ liệu" src tests`; liệt kê caller (`src/components/KPICalculator.tsx`) và test đang mong đợi giao diện cũ khi không có param (sẽ fail khi đổi mặc định).
      2. Điều kiện mới: `get('importUi') === 'v1'` → giao diện cũ; còn lại → v2.
      3. Test cũ phụ thuộc v1: đặt `?importUi=v1` trong test (`window.history.replaceState`) thay vì xóa test.
    - Nghiệm thu: không param → 1 `h1` "Nhập liệu tờ khai"; `?importUi=v1` → giao diện cũ.
    - Test: `tests/importWorkspace.mount.test.tsx` đổi 2 case theo điều kiện mới; chạy `pnpm test`, test fail mới xác định pre-existing hay regression bằng `git stash`.
    - _Requirements: 3.1, 3.2_

- [x] 12. Dọn dẹp và gỡ chức năng thừa (Rollout GĐ 4, Req 9)
  - [x] 12.1 Xóa shell cũ và nhánh v1
    - File: xóa `src/components/dataImporter/DataImporterShell.jsx`, `src/components/dataImporter/dataImporterShellProps.js`, `src/components/dataImporter/DataImporterFileActions.jsx`, `src/components/dataImporter/DataImporterImportPreviewSummary.jsx`; sửa `src/components/DataImporter.tsx`; sửa `tests/importWorkspace.mount.test.tsx`, `tests/dataImporter.preview.test.jsx`.
    - Bước làm:
      1. Kiểm kê: `rtk grep "DataImporterShell|dataImporterShellProps|DataImporterFileActions|DataImporterImportPreviewSummary|IMPORT_UI_QUERY_PARAM" src tests`; file nào còn import ngoài danh sách xóa → STOP và báo.
      2. Phần `listControlsPanelProps` của `dataImporterShellProps.js` còn được `ImportListTab.tsx` cần → chuyển vào `ImportListTab.tsx` trước khi xóa.
      3. `DataImporter.tsx` chỉ còn v2; bỏ `IMPORT_UI_QUERY_PARAM` và test v1 đã thêm ở 11.1.
      4. `tests/dataImporter.preview.test.jsx`: xóa các `it.skip` ECUS (`:599-713`); phần còn lại cập nhật theo `ImportListTab`.
    - Nghiệm thu: grep không còn kết quả; `tests/importWorkspace.mount.test.tsx` chỉ còn case v2.
    - Test: các test trên + `pnpm test`.
    - _Requirements: 9.3, 9.4_

  - [x] 12.2 Đổi focus target app shell và xóa `DataImporterWorkflowGuide`
    - File: sửa `src/components/appShell/appShellWorkflowState.js` (`:1`); xóa `src/components/dataImporter/dataImporterWorkflowGuideState.js`, `src/components/dataImporter/DataImporterWorkflowGuide.jsx`, `tests/dataImporterWorkflowGuideState.test.js`; sửa `tests/importWorkspace.focusTargets.test.tsx`.
    - Bước làm:
      1. Kiểm kê: `rtk grep "dataImporterWorkflowGuideState|DataImporterWorkflowGuide|WORKFLOW_STAGE_IDS|buildWorkflowGuideState" src tests` (đã biết trước 12.1: `appShellWorkflowState.js:1`, `DataImporterShell.jsx:6`, `DataImporterWorkflowGuide.jsx:2`, `tests/dataImporterWorkflowGuideState.test.js`); còn import ngoài danh sách → STOP và báo.
      2. `appShellWorkflowState.js:1` import `IMPORT_WORKSPACE_FOCUS_TARGETS` và dựng lại map `1 → import`, `2 → list`, `3 → history` (giữ đúng 3 id).
      3. Xóa 3 file; `tests/importWorkspace.focusTargets.test.tsx` so với 3 chuỗi id cố định.
    - Nghiệm thu: grep không còn kết quả; app shell vẫn focus đúng 3 id.
    - Test: `tests/importWorkspace.focusTargets.test.tsx` + test app shell hiện có tìm bằng `rtk grep "data-importer-stage|appShellWorkflowState" tests`.
    - _Requirements: 9.3_

  - [x] 12.3 Xóa panel cấu hình cũ của dataImporter
    - File: xóa `src/components/dataImporter/DataImporterSyncConfigPanel.jsx`, `src/components/dataImporter/DataImporterCoCodeConfigPanel.jsx`, `src/components/dataImporter/DataImporterMonitoringPanel.jsx`, `src/components/dataImporter/dataImporterSyncPanelProps.js`, `src/components/dataImporter/useDataImporterSync.js`, `src/components/dataImporter/useDataImporterCoMonitoring.js`; xóa hoặc sửa test chỉ phục vụ các file này.
    - Bước làm:
      1. Kiểm kê: `rtk grep "DataImporterSyncConfigPanel|DataImporterCoCodeConfigPanel|DataImporterMonitoringPanel|dataImporterSyncPanelProps|useDataImporterSync\b|useDataImporterCoMonitoring" src tests`; file nào còn import ngoài các file bị xóa → không xóa file đó, STOP và báo.
      2. Xóa file; test chỉ test file bị xóa → xóa; test dùng một phần → cập nhật.
    - Nghiệm thu: grep không còn kết quả; `pnpm run typecheck:frontend` exit 0.
    - Test: `pnpm test`.
    - _Requirements: 6.4, 9.3_

  - [x] 12.4 Xóa `ecus-sync` cũ và hook polling cũ
    - File: xóa `src/components/ecus-sync/EcusSyncTab.tsx`, `src/components/ecus-sync/ConfigPanel.tsx`, `src/components/ecus-sync/ControlsBar.tsx`, `src/components/ecus-sync/ProgressIndicator.tsx`, `src/components/ecus-sync/ErrorPresenter.tsx`, `src/components/ecus-sync/TimeoutControl.tsx`, `src/components/ecus-sync/index.ts`, `src/hooks/useEcusSyncTab.ts`, `src/hooks/useEcusPolling.ts`; xóa `tests/ConfigPanel.test.tsx`, `tests/ControlsBar.test.tsx`, `tests/useEcusSyncTab.test.ts` và test khác chỉ test file bị xóa.
    - Bước làm:
      1. Kiểm kê: `rtk grep "ecus-sync/|EcusSyncTab|useEcusSyncTab|useEcusPolling|ProgressIndicator|ErrorPresenter|TimeoutControl" src tests`; caller ngoài danh sách (ví dụ `useEcusPolling` được dùng nơi khác) → không xóa file đó, STOP và báo.
      2. Xóa file và test tương ứng.
    - Nghiệm thu: grep không còn import tới file đã xóa; `pnpm run typecheck:frontend` exit 0.
    - Test: `pnpm test`.
    - _Requirements: 4.3, 4.6, 9.3_

  - [x] 12.5 Gỡ luồng import file cũ và tham số thừa (RV-41)
    - File: sửa `src/components/dataImporter/useDataImporterImportFlow.js`, `src/components/dataImporter/dataImporterFileCommit.js`, `src/components/dataImporter/useDataImporterWorkflowSession.js`, `src/components/dataImporter/useDataImporterSessionController.js`; sửa `tests/dataImporterFileCommit.test.js`, `tests/useDataImporterImportFlow.test.jsx`, `tests/useDataImporterWorkflowSession.test.jsx`.
    - Bước làm:
      1. Đổi signature `useDataImporterWorkflowSession` (bỏ `isAdminRole` `:15`, `:171` và `saveDeclRows` `:61`, `:196`) → liệt kê 100% caller bằng `rtk grep "useDataImporterWorkflowSession" src tests` (đã biết: `useDataImporterSessionController.js`; test `useDataImporterWorkflowSession.test.jsx`, `useDataImporterSessionSyncBundle.test.jsx`); present bảng trước khi sửa; cập nhật đủ.
      2. `useDataImporterImportFlow.js`: xóa `handleFileChange` và `handleImport` cũ khi grep xác nhận tab Danh sách không dùng; file chỉ còn phần này → xóa cả file và cập nhật caller.
      3. `dataImporterFileCommit.js`: giữ `toFileImportRow`; xóa `chunkFileImportRows`, `commitFileImportRows`, `FILE_IMPORT_CHUNK_*`; cập nhật `tests/dataImporterFileCommit.test.js`.
    - Nghiệm thu: `rtk grep "commitFileImportRows|chunkFileImportRows|isAdminRole" src/components/dataImporter` không còn kết quả.
    - Test: các test đã liệt kê pass.
    - _Requirements: 2.3, 9.3_

  - [x] 12.6 Gỡ "Upsert theo 11 số đầu" (Req 9.1)
    - File: sửa `src/components/dataImporter/DataImporterListControlsPanel.jsx`, `src/components/dataImporter/useDataImporterContainerProps.js`, `src/components/dataImporter/useDataImporterImportPreview.js`, `src/components/dataImporter/useDataImporterSessionController.js`; sửa test liên quan.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "upsert11|onUpsert11Change|Upsert theo 11" src tests`; liệt kê d=1 + test.
      2. Xóa checkbox (`DataImporterListControlsPanel.jsx:71-78`), props `upsert11`, `onUpsert11Change`; xóa state và nhánh cắt `so_tk` theo các vị trí ở bảng "Gỡ thành phần UI theo Req 9" (dòng 9.1); `effectivePreviewRows = rawRows`.
    - Nghiệm thu: grep không còn kết quả; `useDataImporterContainerProps.js` giảm dòng (mục tiêu ≤ 800).
    - Test: test hiện có của các hook trên pass; `tests/importWorkspace.listTab.test.tsx` pass.
    - _Requirements: 9.1_

  - [x] 12.7 Gỡ "Ghi đè toàn bộ" và checkbox "Tự gán" khỏi ListControls (Req 9.2, RV-13)
    - File: sửa `src/components/dataImporter/DataImporterListControlsPanel.jsx`, `src/components/dataImporter/useDataImporterContainerProps.js`, `src/components/dataImporter/useDataImporterListPreferences.js`, `src/components/dataImporter/useDataImporterImportPreview.js`; sửa `src/components/importWorkspace/ImportListTab.tsx` (bỏ override `canEdit: false`); sửa test liên quan.
    - Bước làm:
      1. Kiểm kê caller tĩnh bằng rg (GitNexus offline): `rtk grep "canOverwriteData|onOverwriteToggle|onAutoAssignStaffChange|Ghi đè toàn bộ|Tự gán nhân viên" src tests`; liệt kê d=1 + test. Vị trí còn lại trong `useDataImporterImportFlow.js` hoặc `useDataImporterWorkflowSession.js` (nếu 12.5 chưa xóa hết) → báo và xử lý ở task con riêng, không gộp vào task này.
      2. Xóa khối tùy chọn import (`DataImporterListControlsPanel.jsx:59-90`) và props `canOverwriteData`, `overwrite`, `onOverwriteToggle`, `autoAssignStaff`, `onAutoAssignStaffChange`; xóa state/handler theo dòng 9.2 và 4.5 của bảng "Gỡ thành phần UI theo Req 9".
      3. `ImportListTab.tsx` bỏ `canEdit: false` khi panel không còn dùng `canEdit` cho khối này.
    - Nghiệm thu: grep không còn props đã xóa; panel không còn khối tùy chọn import.
    - Test: test hiện có của các hook pass; `tests/importWorkspace.listTab.test.tsx` pass.
    - _Requirements: 4.5, 9.2_

  - [x] 12.8 Test xác nhận các control thừa không còn render (Req 9.5)
    - File: tạo mới `tests/importWorkspace.removedControls.test.tsx`.
    - Bước làm:
      1. Render `DataImporter` (v2 mặc định) với user đủ quyền (`importUpload`, `syncManage`, `alertsManage`, `importEdit`, vai trò `admin`) và đi qua 4 tab.
      2. Assert không có: "Upsert theo 11 số đầu", "Ghi đè toàn bộ dữ liệu hiện có", tab "Xem trước", tab "Lịch sử" cũ (chỉ có "Lịch sử nhập"), "Quản lý Nhập liệu", `PageHeader` "Import dữ liệu", nút "Hiển thị dữ liệu đã lưu"; trang có đúng 1 `h1`.
      3. Quét tĩnh: các file đã xóa ở 12.1–12.4 không còn trong `src`.
    - Nghiệm thu: test pass.
    - Test: như trên.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

- [x] 13. Checkpoint cuối: accessibility, responsive, toàn bộ test
  - [x] 13.1 Kiểm tra accessibility tự động
    - File: tạo mới `tests/importWorkspace.a11y.test.tsx`.
    - Bước làm:
      1. `vitest-axe` (`package.json:164`) trên trang ở từng tab và từng bước wizard (Excel: 4 bước; ECUS: bước 1 và 4); 0 vi phạm.
      2. Số `[aria-live]` do trang tạo bằng 1 (không tính vùng toast Sonner); `ImportErrorSummary` nhận focus sau submit form lỗi; phím mũi tên đổi tab (A2); đổi bước thì h2 nhận focus (A4).
      3. Xác minh (điểm chưa rõ của design): `index.html` có `lang="vi"` (A19); nếu không có thì ghi vào báo cáo và hỏi user trước khi sửa (file ngoài phạm vi trang).
    - Nghiệm thu: 0 vi phạm axe; báo cáo đánh dấu đạt/chưa đạt cho checklist A1–A20.
    - Test: như trên.
    - _Requirements: 8.2, 8.3_

  - [x] 13.2 Kiểm tra responsive và giảm chuyển động
    - File: tạo mới `tests/importWorkspace.responsive.test.tsx`.
    - Bước làm:
      1. Assert lớp theo bảng "Hành vi theo breakpoint": `TabsList` có `overflow-x-auto`; stepper `hidden sm:flex` + progressbar `sm:hidden`; footer `sticky bottom-0` và `sm:static`; mọi `<table>` nằm trong phần tử `overflow-x-auto`; thẻ thống kê `grid-cols-2 md:grid-cols-3 lg:grid-cols-6`; lịch sử `hidden md:block` / `md:hidden`; nút chính `h-11 sm:h-9`.
      2. Giảm chuyển động: spinner chỉ dùng `motion-safe:animate-spin`; transition chỉ `transition-colors duration-200` (trong khoảng 150–250ms); quét tĩnh `src/components/importWorkspace/**` không có `backdrop-blur`, `bg-gradient`, `bg-black`.
      3. QA thủ công ở 375/768/1024/1440 (người dùng thực hiện): đối chiếu bảng breakpoint; ghi kết quả vào báo cáo.
    - Nghiệm thu: test pass; checklist QA có kết quả cho 4 độ rộng.
    - Test: như trên.
    - _Requirements: 8.1, 8.4, 8.5_

  - [x] 13.3 Chạy toàn bộ test, typecheck, lint và kiểm giới hạn dòng
    - Lệnh: `pnpm run typecheck:frontend`; `pnpm run typecheck:server-v4`; `pnpm lint`; `pnpm run lint:server-v4`; `pnpm run build:server-v4`; `pnpm exec vitest run tests/server-v4 --environment node`; `pnpm test`.
    - Giới hạn dòng: `Get-ChildItem src/components/importWorkspace -Recurse -File | ForEach-Object { "$((Get-Content $_.FullName).Count) $($_.FullName)" }` — mọi file mới ≤ 250 dòng; mọi file đã sửa ≤ 800 dòng, trừ file đã vượt trước spec (`src/lib/storeRuntime.js`, `src/components/dataImporter/useDataImporterContainerProps.js` nếu 12.6 chưa đưa về ≤ 800) và các file này không được tăng dòng.
    - Kiểm không còn `fetch(` trực tiếp trong `src/components/importWorkspace/**` ngoài `importWorkspaceApi.ts`.
    - Test fail pre-existing đã biết (không sửa trong spec này): `tests/appDashboardLanding.test.jsx:59`, `tests/operatorWorkflowPanels.test.jsx:56`, `tests/rulesEditor.test.jsx:121`, `tests/ecus-bridge/healthEndpoint.test.js`. Test fail khác: `git stash` → chạy lại trên baseline → `git stash pop`; ghi pre-existing hay regression; regression phải sửa trước khi đóng task; pre-existing → tạo bead.
    - Không khởi động server, không chạm Docker, không chạm `data/storage.sqlite`; không commit/push khi user chưa yêu cầu.
    - Nghiệm thu: mọi lệnh exit 0 ngoài test pre-existing đã liệt kê; báo cáo đánh dấu 8 tiêu chí nghiệm thu đo được của design.
    - _Requirements: 3.1, 4.1, 5.1, 6.1, 7.6, 8.2, 9.5_

- [x] 14. Sửa lỗi sau nghiệm thu của người dùng

  - [x] 14.1 Sửa 2 lỗi console: `teamRoster` Failed to fetch và `ERR_UNSAFE_PORT`
    - Tìm nguyên nhân gốc trên stack test (UI 5175, API 5001), sửa và thêm test chặn hồi quy.
    - _Requirements: 8.2_

  - [x] 14.2 Tab "Danh sách tờ khai" trống sau khi import thành công
    - Tái hiện trên stack test, tìm nguyên nhân gốc (luồng tải danh sách sau khi bỏ shell cũ), sửa và kiểm chứng trên UI thật.
    - _Requirements: 4.7, 3.5_

  - [x] 14.3 Minh bạch phần "Cập nhật" của mỗi lần nhập
    - Ghi danh sách tờ khai được cập nhật kèm trường thay đổi (trước/sau) vào kết quả job; hiển thị ở Lịch sử nhập; phân biệt gộp hậu tố trong cùng lô với cập nhật tờ khai đã có. Không đổi quy tắc gộp hiện tại.
    - _Requirements: 4.4, 4.7, 5.3_

  - [x] 14.4 Viết lại Playwright `sync-flow` và cập nhật visual baseline trang import
    - _Requirements: 8.5_

  - [x] 14.5 Chuyển `postgresTeamsStore` và `postgresHqAgenciesStore` sang `withPgTransaction`
    - _Requirements: 7.5_
  - [x] 14.6 Sửa bản build production trắng trang (`useLayoutEffect` undefined trong chunk `vendor-radix`)
    - _Requirements: 8.1_

  - [x] 14.7 Sửa lỗi nhỏ phát hiện khi chạy Playwright: tương phản tab đang chọn, `EcusConnectionForm` thiếu `connection.options`, `.env` trỏ cổng 6000, Vite reload khi `evidence/` đổi
    - _Requirements: 8.2, 6.1_
  - [x] 14.8 Sửa các spec Playwright còn fail và tương phản chữ trạng thái kết nối
    - `accessibility-admin` (selector `mst` → `mst-hq`), `hq-agency`, `team-management`, `report-viewer`, visual `accounts`; `EcusConnectionForm` dùng `text-ds-success-text`.
    - _Requirements: 8.2_
- [x] 15. Review xử lý trùng tờ khai giữa hai nguồn và định dạng ngày khi nhập Excel

  - [x] 15.1 Review và viết spec sửa đổi `.kiro/specs/import-dates-and-dedup/`
    - Chỉ đọc code và chạy thử, không sửa code. Kết quả: `review.md` và `tasks.md` chi tiết cho model rẻ hơn.
    - _Requirements: 2.1, 4.4_
- [x] 16. Dọn dẹp, commit và xử lý bead tồn đọng

  - [x] 16.1 Dọn file rác và commit cục bộ các thay đổi mã nguồn hiện có
    - _Requirements: 7.6_

  - [x] 16.2 `cng-p37`: nút "Xuất báo cáo" xuất được Excel/PDF/CSV
    - _Requirements: 8.1_

  - [x] 16.3 `cng-6u2`: bỏ h1 trùng giữa `PageLayout` và `PageHeader`
    - _Requirements: 3.1, 8.2_

  - [x] 16.4 `cng-ebm`: dọn code chết sau redesign
    - _Requirements: 9.3_

  - [x] 16.5 Cập nhật spec `import-dates-and-dedup` theo quyết định của người dùng
    - _Requirements: 2.1_
## Notes


- Không commit/push nếu người dùng chưa yêu cầu. Không chạm Docker stack `congno-*` và `data/storage.sqlite`.
- Mục 2 chỉ viết tài liệu; mục 3 trở đi là task lập trình do mục 2.3 bổ sung.
- Kiểm kê caller (mục 3–13): GitNexus đang offline nên dùng tìm kiếm tĩnh. Trên máy hiện tại `rtk grep` báo không tìm thấy `rg` trong PATH; khi đó dùng công cụ grep của agent hoặc `Select-String -Path <files> -Pattern <regex>`. Danh sách caller "đã biết" trong task là kết quả kiểm kê lúc viết tài liệu, phải chạy lại trước khi sửa.
- Impact HIGH/CRITICAL hoặc đổi signature: present bảng caller + test mock, đợi user duyệt rồi mới sửa, cập nhật mọi caller d=1 trong cùng task (AGENTS.md, CQ-001).
- Giới hạn dòng: file mới ≤ 250 dòng (trần 800). File đã vượt 800 dòng trước spec không được tăng dòng ròng: `src/lib/storeRuntime.js` (1932), `src/components/dataImporter/useDataImporterContainerProps.js` (806), `server-v4/src/modules/declarations/declarationsImportService.ts` (899, giảm ở 3.3). Gần ngưỡng: `postgresDeclarationsStore.ts` (767), `sqliteDeclarationsStore.ts` (760).
- Lệnh test: frontend một file `pnpm exec vitest run tests/<file>` (config `vite.config.js`, jsdom); toàn bộ frontend `pnpm test` (`vitest.frontend.config.mjs` chỉ nhận `.test.js`, `.test.jsx`, `.test.tsx`, RV-42); server `pnpm exec vitest run tests/server-v4 --environment node`.
- Property test dùng `fast-check` ≥ 200 lần chạy và ghi `**Validates: Requirements x.y**`. Task `- [ ]*` (4.3, 6.4, 7.7, 7.12) là tùy chọn; property về an toàn dữ liệu và quyền (3.4, 3.9, 3.13, 4.16, 6.2, 7.3) bắt buộc.
- Mọi toast mới trong khu vực nhập liệu truyền `{ prefix: false }` (RV-43).
- Quyết định còn mở dùng phương án khuyến nghị của design: QĐ-01 (a) h1 của `PageLayout`; QĐ-02 (a) giữ quy tắc vai trò `admin`/`manager` + `syncManage`; QĐ-03 (a) giữ hành vi nhập hồi sinh tờ khai đã xóa mềm; QĐ-04 (a) `setData` chỉ cập nhật cache; QĐ-05 (a) `file-commit` chạy đồng bộ; QĐ-06 không dọn bảng `import_jobs` trong spec này; QĐ-07 (a) `requestTimeout` chỉ có ở cấu hình kết nối.
- Bổ sung nhỏ ngoài design để model lập trình không phải tự quyết: `src/lib/declarationsWriteApi.js` (4.5) để lớp `src/lib` không import từ `src/components`; test cấu hình nguồn tách theo form (9.1–9.6) để các form làm song song; `ImportListTab` ẩn tùy chọn import bằng `canEdit: false` trong giai đoạn song song (10.1), khối đó bị xóa ở 12.7.
- Follow-up cần bead (tạo ở 2.4, ngoài phạm vi mục 3–13): `pushAuditLog` / `audit_logs_v1` còn hỏng; `ma_hq`, `phan_luong`, `van_don` không lưu ở v4 (RV-40); hiệu năng `readDeclarationByIdentifier` và `patchSharedSyncDeclarations`; store PostgreSQL khác còn `pool.query('BEGIN')` (kết quả grep ở 3.2); QĐ-02 phương án b; QĐ-03 phương án b; QĐ-05 đo thời gian `file-commit` 5.000 dòng trên staging; QĐ-06 giữ 500 job mới nhất.
- Test fail pre-existing đã biết (không sửa trong spec này): `tests/appDashboardLanding.test.jsx:59`, `tests/operatorWorkflowPanels.test.jsx:56`, `tests/rulesEditor.test.jsx:121`, `tests/ecus-bridge/healthEndpoint.test.js`.
- Nhãn điều hướng app shell "Import Data" (`src/lib/appShellNavigation.ts:92-100`) không có trong design; không đổi trong spec này.
- Wave của mục 3–13: task cùng wave không sửa chung file; checkpoint frontend (6.8, 4.17, 7.18, 10.2) nằm ở wave không có task sửa code frontend; checkpoint server (3.23) nằm ở wave không có task sửa code server.


## Task Dependency Graph


```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3"] },
    { "id": 2, "tasks": ["2.1", "2.2"] },
    { "id": 3, "tasks": ["2.3", "2.4"] },
    { "id": 4, "tasks": ["3.1", "3.3", "3.7", "3.14", "3.21", "4.1", "4.5", "5.1", "5.3"] },
    { "id": 5, "tasks": ["3.2", "3.4", "3.5", "3.8", "4.2", "4.6", "5.2", "5.4", "6.1", "6.5"] },
    { "id": 6, "tasks": ["3.6", "3.9", "3.15", "4.3", "4.4", "4.7", "6.2", "6.3"] },
    { "id": 7, "tasks": ["3.10", "3.16", "4.8", "6.4", "6.6", "7.1", "7.4", "7.6", "7.8", "7.9", "8.1", "9.1"] },
    { "id": 8, "tasks": ["3.11", "3.17", "4.9", "4.11", "6.7", "7.2", "7.5", "7.10", "7.11", "7.13", "9.2", "9.4", "9.5", "10.1"] },
    { "id": 9, "tasks": ["3.12", "6.8"] },
    { "id": 10, "tasks": ["3.13", "3.18", "4.10", "4.12", "7.3", "7.7", "7.12", "7.14", "7.15", "8.2", "9.3"] },
    { "id": 11, "tasks": ["3.19", "4.13", "7.16", "9.6"] },
    { "id": 12, "tasks": ["3.20", "4.14", "7.17"] },
    { "id": 13, "tasks": ["3.22", "4.15"] },
    { "id": 14, "tasks": ["3.23", "4.16"] },
    { "id": 15, "tasks": ["4.17", "7.18", "10.2"] },
    { "id": 16, "tasks": ["11.1"] },
    { "id": 17, "tasks": ["12.1"] },
    { "id": 18, "tasks": ["12.2", "12.3", "12.4", "12.5"] },
    { "id": 19, "tasks": ["12.6"] },
    { "id": 20, "tasks": ["12.7"] },
    { "id": 21, "tasks": ["12.8"] },
    { "id": 22, "tasks": ["13.1", "13.2"] },
    { "id": 23, "tasks": ["13.3"] },
    { "id": 24, "tasks": ["14.1", "14.2", "14.4", "14.5"] },
    { "id": 25, "tasks": ["14.3", "14.6", "14.7"] },
    { "id": 26, "tasks": ["14.8"] },
    { "id": 27, "tasks": ["15.1"] },
    { "id": 28, "tasks": ["16.1"] },
    { "id": 29, "tasks": ["16.2", "16.3", "16.5"] },
    { "id": 30, "tasks": ["16.4"] }
  ]
}
```