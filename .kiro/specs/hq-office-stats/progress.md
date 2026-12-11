# Progress: hq office stats

> Log of evidence and outcomes, newest at the bottom. Each task appends its findings with
> file:line evidence. Read this together with `task.md` and the bead states to know where the
> work stands after any session break.

## 2026-12-11 — spec approved by Lan, work started

Lan approved the spec (decisions D1-D5 in requirements.md). Task D1 started: verification of
declaration storage, Excel import drop points, ECUS column evidence, migration shape.

## 2026-12-11 — D1 DONE: verification findings

### (a) Where declarations live

Physical storage is the PostgreSQL table `declarations` (typed columns, not kv blobs).
Proof: `server-v4/src/modules/declarations/postgresDeclarationAsyncReader.ts` lines 8-66 —
`READ_CANONICAL_DECLARATION_ROWS_SQL` selects `d.declaration_no, d.branch_code, d.declared_at,
d.tax_code, d.company_name, d.customs_type_code` `FROM declarations d`. Legacy kv blob
`decl_rows_v1` still exists as a concept in `persistence/businessSnapshotReader.ts` line 2
(source kinds: legacy-kv-store / dual-write / relational-store) but the relational store is
the live read path; kv blobs are schemaless JSON so they need no migration either way.

### (b) Exact drop points of ma_hq in the Excel path

Two choke points, both small:

1. `server-v4/src/modules/declarations/declarationsImportService.ts` `mapImportedDeclaration`
   (line 387, return object lines 431-460): builds the normalized record with explicit keys —
   every field triplicated under English+Vietnamese aliases (`customs_type_code`/`ma_loai_hinh`/
   `loai_hinh`). `ma_hq` is never read (`getField`) nor emitted. This is THE drop point; the
   import API itself passes rows as unstructured `z.record(z.unknown())`
   (`declarationsFileImportService.ts` line ~33) so frontend rows arrive intact.
   Alias resolution lives in `createFieldReader` (line 637) reading `FIELD_ALIASES` — adding
   `ma_hq` means: alias entries + one `getField('ma_hq')` + three emitted keys.
2. `server-v4/src/modules/declarations/postgresDeclarationsStore.ts`
   `UPSERT_IMPORTED_DECLARATION_SQL` (lines 122-143) + the row mapping in
   `commitImportedDeclarations` (lines 252-268): the INSERT column list and the
   `normalizeImportedText(row.x ?? row.y)` chain lack the office field. The alias-chain
   pattern (`row.customs_type_code ?? row.loai_hinh ?? row.ma_loai_hinh`) is the exact
   precedent to copy.

Bonus finding: ECUS sync flows through the SAME import pipeline (import jobs feed the shared
import plan, which calls `mapImportedDeclaration` — `declarationsImportPlan.ts` line 213).
One fix covers both sources; ECUS-specific work is only the SQL query columns.

### (c) ECUS column evidence

- `docs/samples/ECUS5VNACCS2018_ToKhai_105110557420_STT2131.xml` contains
  `MA_HQ=28NJ` and `TEN_HQ=CCHQHANAM` — the ECUS message format carries both.
- STRONG direct evidence for the SQL table: the live default query already uses `md.TEN_HQ`
  inside the cong_ty COALESCE (`ecusSyncConfig.ts` lines 131 and 141). A live query referencing
  a non-existent column would fail outright, so `TEN_HQ` exists in `dbo.DTOKHAIMD`.
- `MA_HQ` in DTOKHAIMD: highly probable (pairs with TEN_HQ in the XML schema) but NOT verified.
  No evidence for DTBLP (the lp base table) at all — the office columns may need to come from
  the md join for both base branches. Consequence for D3: implement with tolerance either way
  (query defaults to empty when columns absent) and prefer sourcing both columns from the
  DTOKHAIMD join, since that table is already joined for every row.
- Note for later: the existing `md.TEN_HQ` usage as a company-name fallback looks semantically
  odd (office name as company fallback) but is existing behaviour — out of scope, do not touch.

### (d) Migration shape decision

Plain column adds, following the exact pattern of `server-v4/src/migration/files/024_team_kind.ts`
(SQL up/down strings, `IF NOT EXISTS`, numbered file + index registration):

- migration 025 `hq_offices`:
  - `ALTER TABLE declarations ADD COLUMN IF NOT EXISTS customs_office_code TEXT NOT NULL DEFAULT ''`
  - `ALTER TABLE declarations ADD COLUMN IF NOT EXISTS customs_office_name TEXT NOT NULL DEFAULT ''`
  - `CREATE TABLE IF NOT EXISTS hq_office_catalog (ma_hq TEXT PRIMARY KEY, display_name TEXT NOT NULL, raw_name TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT 'seed', updated_at TEXT NOT NULL DEFAULT '')` + seed rows
- Column naming follows the table's English snake_case convention (`customs_type_code`,
  `branch_code`): `customs_office_code` + `customs_office_name` at rest; the row-object alias
  layer maps `ma_hq`/`ten_hq` onto them, same as `customs_type_code`/`loai_hinh` today.
- No backfill (empty default); kv blobs need nothing (schemaless); SQLite fallback store
  needs nothing (legacy fallback, reads tolerate missing keys per design rule).

D1 verify: no code changed, no tests needed. Read-only investigation, evidence above.

## 2026-12-11 — D2 implementation slices

- Slice A (migration): `server-v4/src/migration/files/025_hq_offices.ts` + registered in
  `files/index.ts`. Two column adds on declarations + `hq_office_catalog` table + 11 seed rows,
  all verified against the public Tổng cục Hải quan directory (Quyết định 10/QĐ-CHQ 2025):
  18A3 Bắc Ninh, 18ID Tiên Sơn, 18BE Yên Phong, 18BC Bắc Giang, 18B1 Thái Nguyên, 01PR Vĩnh Phúc,
  01PJ Phú Thọ, 01PQ Hòa Bình, 01E1 Bắc Hà Nội, 28NJ Hà Nam, 28PC Ninh Bình.
  Correction vs spec draft: 01PR is HQ Vĩnh Phúc, NOT "HQ Hà Nội" — the design.md test table
  fixture should use the real name (cosmetic, fixture-only). Red test in
  `tests/server-v4/migrationFiles.test.ts` (2 new assertions) went green; pre-existing
  trigger-scan test needed `hq_offices` added to its exclusion list (catalog manages updated_at
  as plain TEXT, same pattern as recent auxiliary migrations).
- Slice B (mapper): `declarationsImportService.ts` — FIELD_ALIASES gained `ma_hq`/`ten_hq`
  entries (reader is case-insensitive so ECUS `MA_HQ`/`TEN_HQ` match), `mapImportedDeclaration`
  reads both and emits the 4 keys (`ma_hq`, `customs_office_code`, `ten_hq`,
  `customs_office_name`). Merge guard: the 4 keys joined `keepIfBlankText` (QĐ-2) so a re-import
  of an old Excel without the column can never erase office data that arrived via ECUS.
- Slice C (store): `postgresDeclarationsStore.ts` — UPSERT carries `customs_office_code/name`
  ($16/$17) with ON CONFLICT CASE guards mirroring QĐ-2 at SQL level (blank never overwrites);
  auto-enrol: distinct office codes collected during the entry loop, then one upsert per code
  inside the same transaction — INSERT with source 'import', ON CONFLICT refreshes only
  raw_name/updated_at, display_name never in the SET clause (seed names are untouchable).
- Tests: new `tests/server-v4/declarationsImportMaHq.test.ts` 7/7 green (mapper 3, store 4,
  incl. seed-protection and no-blank-enrol). Regression: declarationsImportPlan/Updates/
  MergeBlank 59/59 green; FileImportRoute/FieldParsing/BranchAlias/migrationFiles all green;
  typecheck:server-v4 exit 0; lint:server-v4 clean.
- Deferred to D4 by design: reader SELECT surfacing (READ_CANONICAL_DECLARATION_ROWS_SQL) —
  D2 is write-side only, per tasks.md scoping.

## 2026-12-11 — D3 ECUS sync path: query columns + mapping (evidence-gated, gate PASSED)

- Gate evidence (decisive, no guessing): `docs/samples/BaoCaoToKhai.csv` line 4 —
  `4,1,a.MA_HQ,MA_HQ,1,a.MA_HQ,,Mã HQ,4` — the official ECUS report definition references
  column `a.MA_HQ` labelled "Mã HQ". XML declaration samples carry `<MA_HQ>28NJ</MA_HQ>` and
  `<TEN_HQ>CCHQHANAM</TEN_HQ>`; the live default query already selects `md.TEN_HQ` inside a
  COALESCE fallback, proving both columns exist in `dbo.DTOKHAIMD`.
- Implementation: `DEFAULT_ECUS_QUERY` in `ecusSyncConfig.ts` gained
  `ISNULL(LTRIM(RTRIM(md.MA_HQ)), N'') AS ma_hq` and the same shape for `TEN_HQ`/`ten_hq`,
  selected from the outer `LEFT JOIN dbo.DTOKHAIMD md` that every row already passes through —
  so both the DTBLP branch and the DTOKHAIMD branch carry office data. ISNULL + trim tolerance:
  a missing join or NULL never breaks sync, fields default to empty string.
- Mapping: nothing new needed — the D2 mapper aliases already read `ma_hq`/`ten_hq`
  case-insensitively, so the lowercase query output flows straight into the stored keys and the
  auto-enrol path (proven in `declarationsImportMaHq.test.ts`).
- Tests: new `tests/server-v4/ecusSyncQueryHqColumns.test.ts` 5/5 green:
  (1) query selects both columns with aliases, (2) ISNULL tolerance present,
  (3) SQL comma discipline — see incident below, (4) new-shape sync row maps into ma_hq/ten_hq,
  (5) negative: old-shape row without the two columns still syncs, office defaults to empty.
- Incident worth recording: the first green run hid a real SQL syntax break — `co_count_num`
  used to be the last column before FROM (no trailing comma); inserting the two new columns
  after it without adding that comma would have broken the LIVE sync query at deploy time, and
  the shallow string-contain tests still passed. Caught by adding assertion (3) as a RED test
  before fixing. Lesson: query-text tests must assert SQL structure, not just substrings.
- Second catch: the negative test exposed that D2's coverage never asserted empty `ten_hq`
  (only `ma_hq`); the empty-string default path is now pinned.
- Regression: declarationsEcusCoCount 5/5, ecusSyncConfigRequestTimeout 44/44,
  declarationsEcusPreviewContract 9/9, declarationsImportMaHq 7/7 — all green;
  typecheck:server-v4 exit 0; lint:server-v4 clean. Full server suite result recorded below
  once the background run finishes.
  RESULT: full server suite PASS — 2334 pass / 0 fail / 1 skip (201 files, run 20261210-235405).

### RELEASE NOTE — deploy-time action required on the live environment (D3 step 5)

The default query now carries `ma_hq`/`ten_hq`, but the LIVE environment uses a customised
query stored in the sync configuration (not the default). Whoever deploys this feature must
add the same two lines to that customised query — otherwise sync keeps working exactly as
before (tolerance proven) but office data never arrives from ECUS, and the statistics only
cover Excel imports. The two lines to add in the outer SELECT, after the `co_count_num` line
(and the `co_count_num` line then needs a trailing comma — see the incident above):

    ISNULL(LTRIM(RTRIM(md.MA_HQ)), N'') AS ma_hq,
    ISNULL(LTRIM(RTRIM(md.TEN_HQ)), N'') AS ten_hq

This is a manual step on the live system, to be done with Lan at deploy time (D8).

## D4 — Read model: per-office aggregation (2026-12-11)

**Trạng thái: HOÀN THÀNH (chờ xác nhận full server suite — xem cuối mục)**

### Đã làm

1. **Aggregation theo chi cục trong cùng pass của `buildReportData`** (`packages/domain/src/reportingLegacyMath.js`): tích lũy `officeAcc` ngay trong vòng lặp duyệt tờ khai, sau khi `staffKey`/`staffName` đã resolve — dùng chính xác attribution của staff view, không viết lại. Đọc `ma_hq`, fallback `customs_office_code`, trim + uppercase. Trả về `offices` trong report: `{ maHq, decls, share, loaiHinh, topStaff }`.
2. **Quy tắc xếp hạng đúng design 3**: decls giảm dần; hoà thì `maHq` tăng dần; mã rỗng (pseudo-office "Chưa rõ chi cục") luôn đứng CUỐI trong nhóm hoà. `share = decls / tổng tờ trong kỳ`. `topStaff` null khi chi cục không có tờ nào gán nhân viên (tờ không gán vẫn đếm số tờ/loại hình). Hoà topStaff thì theo tên (`localeCompare` vi). Adjustments không bao giờ đếm. Tôn trọng cửa sổ kỳ (tờ ngoài kỳ không vào).
3. **Display name server-side** (`packages/backend-shared/src/reporting/reportingReadModels.js`): `summary.offices` resolve qua `options.officeCatalog` (object mã→tên); mã lạ fallback về chính mã; mã rỗng thành "Chưa rõ chi cục". Không có catalog (môi trường SQLite/chưa migration) vẫn hoạt động với fallback. Top-5 + "Chi cục khác" KHÔNG gom ở đây — việc của UI (D5/D6).
4. **Reader surface cột office** (`server-v4/src/modules/declarations/postgresDeclarationAsyncReader.ts`): canonical SQL chọn thêm `COALESCE(d.customs_office_code,'')` / `customs_office_name` + GROUP BY tương ứng (tự lan sang `READ_DECLARATION_ROWS_BY_SO_TK_SQL` vì derive từ canonical). `buildCanonicalDeclaration` phát ra `ma_hq`/`customs_office_code`/`ten_hq`/`customs_office_name`; dòng thiếu dữ liệu ra chuỗi rỗng (tương thích cũ).
5. **Đường đọc danh mục** (câu hỏi layering còn treo từ reconnaissance — đã chốt): method optional `readHqOfficeCatalog()` trên `DeclarationAsyncReader`; implement ở Postgres reader (SELECT từ `hq_office_catalog`, lỗi/chưa có bảng → rỗng). `ReportingRepository.readReportingSnapshot()` đọc catalog song song cùng snapshot và trả `officeCatalog` dạng object keyed; `reportingService` truyền vào `buildReportingReadModels` ở cả `getView` và `getDetail`. Không phá persistence boundary: repository vẫn là nơi duy nhất nói chuyện với reader.
6. `.d.ts` của `buildReportingReadModels` bổ sung `officeCatalog?: Record<string, string>`.

### Phát hiện kỹ thuật đáng nhớ

- **Pipeline khôi phục dấu tên tiếng Việt**: `nhan_vien: "hoa"` → staff view hiển thị `"Hòa"`. Đây là hành vi có sẵn của attribution — topStaff theo chi cục kế thừa đúng y hệt (đúng spec "cùng logic staff view"). Test fixture phải dùng tên đã chuẩn ("Hòa", "Đức", "Trang") để không brittle.
- `reportingRuntime.ts` có type `ReportingSourceSnapshot` riêng nhưng đó là đường EXPORT EXCEL — không liên quan read model; không cần officeCatalog ở D4.

### Bằng chứng kiểm chứng

- Test mới `tests/reportOfficeStats.test.js` — 9/9 xanh (RED trước: 9 fail vì `report.offices` chưa tồn tại). Phủ đúng fixture bảng 7 design: ordering `18A3, 01PR, 03DA, 99ZZ, ""`; tie Đức/Hòa ở 01PR; topStaff null cho 99ZZ; pseudo-office attribute Hòa; adjustments không đếm; cửa sổ kỳ.
- Test mới `tests/server-v4/declarationReaderOfficeColumns.test.ts` — 4/4 xanh (RED trước: 4 fail). SQL có cột + GROUP BY; canonical emit cả 4 alias; thiếu dữ liệu ra rỗng; `readHqOfficeCatalog` đọc được và trả rỗng khi chưa có bảng.
- Regression: `reportOfficeStats + legacyReportingBridge + reportTeamTimeline + reportExportPayloads` 29/29 xanh; `reportingService + reportingRuntime + legacyReportBridge + declarationReaderOfficeColumns` 15/15 xanh.
- `pnpm run typecheck:server-v4` sạch.

### Đo payload (yêu cầu design 3)

Probe `.tmp/probe-payload.tmp.mjs`: 2.000 tờ khai giả lập, 8 chi cục, kỳ 1 tháng:

- `summary` đầy đủ: **8.487 bytes**; bỏ offices: 6.738 bytes → **offices thêm ~1.738 bytes cho 8 chi cục (~217 bytes/chi cục)**.
- Kết luận: impact không đáng kể so với tổng payload báo cáo (hàng trăm KB vì rows). Số liệu tham chiếu S7 của spec report-upgrade: không tìm thấy mục S7 trong progress.md của spec đó — ghi số đo thực tế ở đây làm chuẩn so sánh thay thế.

### Còn lại / xác nhận

- Full server suite `pnpm test:safe:server` đang chạy nền (log `.tmp/d4suite.log`) — cần xác nhận EXIT=0 trước khi đóng bead `cng-qhvz.4`.
- Probe scratch `.tmp/probe-office.tmp.mjs`, `.tmp/probe-staff.tmp.mjs`, `.tmp/probe-payload.tmp.mjs`, `.tmp/d4suite.tmp.bat`, `.tmp/d4progress.tmp.md` — dọn trước khi commit.

## D4 — chốt ngày 2026-12-11 (sáng)

### Suite lượt đầu đỏ 4 test — điều tra và kết luận

Full server suite lượt 20261211-002314: 2.334 pass / 4 fail / 3 file. Điều tra từng test theo
quy trình, kết quả chia hai loại:

1. **Regression thật (2 test, `postgresDeclarationPageStore.test.js`)**: page store derive SQL
   bằng 3 anchor chuỗi `.replace()` trên `READ_CANONICAL_DECLARATION_ROWS_SQL`. D4 thêm cột
   office vào CUỐI select và cuối GROUP BY làm gãy 2 anchor:
   `'license_reconciled_at FROM declarations d'` (chèn `late_arrival_at` + operator columns)
   và `'d.license_reconciled_at ORDER BY'` (chèn `v.state`, `f.*` vào GROUP BY).
   Hậu quả nếu deploy: trang danh sách tờ khai mất cột đi muộn + operator facts — suite đã
   bắt đúng lỗi nghiêm trọng trước khi ra ngoài.
   **Sửa gốc**: đảo thứ tự cột office đứng TRƯỚC `license_reconciled_at` trong cả SELECT lẫn
   GROUP BY của canonical SQL — cả 2 anchor tự khớp lại, không phải chạm vào page store
   (thứ tự cột không ảnh hưởng kết quả SQL). Đã thêm comment cảnh báo invariant trong
   `postgresDeclarationAsyncReader.ts` để người sau không lặp lại. Sau sửa: page store 25/25,
   test D4 reader vẫn 4/4.
2. **Expectation cũ cần cập nhật theo thiết kế (2 test)**:
   - `postgresDeclarationAsyncReader.test.js`: pin shape canonical row deep-equal — thêm 4 key
     `customs_office_code`, `ma_hq`, `customs_office_name`, `ten_hq` (giá trị `''` khi thiếu).
   - `runtimeRoutes.test.js`: pin response reporting view — thêm expectation `offices` với
     giá trị cụ thể: fixture 2 tờ không mã HQ → đúng 1 pseudo-office `maHq: ''`,
     `displayName: 'Chưa rõ chi cục'`, `decls: 2` (assertion này đồng thời là regression test
     cho hành vi dữ liệu cũ của QĐ-3).

### Verify cuối (bằng chứng)

- 4 test fail cũ chạy lại lẻ: 30/30 pass (page store 25 + runtimeRoutes 23 + async reader 7 —
  hai file cuối chạy chung một lượt).
- `pnpm run typecheck:server-v4`: sạch. `pnpm run lint:server-v4`: sạch.
- **Full server suite lượt 20261211-072707: PASS | file 202 pass / 0 fail | test 2.338 pass /
  0 fail / 1 skip | 80,0s** — log `.tmp/test-runs/20261211-072707-server/`.

### Bài học cho người sau

- Canonical SQL của declarations KHÔNG phải chuỗi tự do: `postgresDeclarationPageStore` derive
  bằng anchor chuỗi — `license_reconciled_at` phải luôn là cột cuối SELECT trước FROM và cột
  cuối GROUP BY trước ORDER BY. Mọi cột mới thêm vào canonical phải chèn TRƯỚC nó.

Bead `cng-qhvz.4` đã đóng. Tiếp theo: D5.

## D5 — UI fingerprint rows trong DeclCompositionPanel (2026-12-11, cung ngay)

### Lam gi

Requirement R3: hang "dau van tay" chi cuc trong khoi "Co cau to khai" (tab Tong quan),
pixel-consistent voi mockup da duyet (y tuong 1).

1. **Helper module moi** `src/components/reporting/overview/officeFingerprint.js` (thuan, de test):
   - `assignLoaiHinhColors(offices)`: tong loai hinh tren moi chi cuc, xep giam dan (hoa thi theo ma),
     gan mau `--ds-chart-1..5` tuan hoan — on dinh trong ky, legend/hang/tooltip dung chung mot phep gan.
   - `groupOfficesForDisplay(offices, 5)`: top 5 + mot hang gop "Chi cuc khac (n)";
     loaiHinh cua hang gop tinh lai tu tong dem (khong trung binh width).
   - `buildOfficeSegments(loaiHinh, total, colors)`: doan thanh mau theo ty trong trong chi cuc;
     doan nho hon 1.5% gom vao doan "khac" cuoi thanh mau chart-5.
2. **Panel**: prop moi `offices` (optional). Muc "Co quan hai quan trong ky" duoi legend,
   hairline `border-top` tren `--ds-surface-muted`, title 13px/600, legend toi da 5 loai hinh,
   hang dang `<li tabIndex=0>` grid `16px minmax(72px,180px) 1fr auto`: rank, ma HQ mono + ten
   (truncate, day du trong title), thanh nhieu mau h-2 rounded, tong canh phai. Tooltip
   `ReportTooltipBox` title `maHq · ten — N to khai`, dong theo loai hinh `CODE: n to khai (x,x%)`
   vi-VN 1 so thap phan. An hoan toan khi `offices` rong/vang mat — panel y nhu cu.
   Khong cham thanh nhap/xuat va 5 hang loai hinh hien co.
3. **Wiring**: `ReportOverviewView` truyen `offices={report?.offices}`.
4. **Seam fix quan trong — api-client**: `buildReportingViewModel` whitelist key nen `offices`
   tu server (D4) bi roi truoc khi toi frontend. Them `toOffices` (giu thu tu server, loc ban ghi loi,
   bo key thua) + `offices: []` trong empty fallback. Day la bug chi co the bat tai seam —
   test component dung fixture truc tiep khong bao gio lo.
5. **Bug tu review (da sra)**: pseudo-office (`maHq ""`) va hang gop (`maHq null`) cung fallback
   ve React key `"chi-cuc-khac"` — duplicate key khi 7+ chi cuc co chi cuc trang.
   Sua: hang gop key `"chi-cuc-khac"`, hang thuong key `maHq` hoac `"chua-ro-chi-cuc"`.

### Bang chung

- `tests/officeFingerprintRows.test.jsx` moi: 14/14 xanh (helper 5 + panel 9, gom test
  duplicate-key regression viet RED truoc khi sua).
- `tests/reportingClient.test.js`: them test whitelist offices (RED roi GREEN), 26/26 xanh.
- Regression xung quanh: overviewCompanies + reportOverviewView + reportInsightsPanel 35/35 xanh.
- `pnpm lint` sach; `pnpm run typecheck:frontend` sach.
- **Browser pass (harness fixture trong .tmp, da don)**: Playwright 12 to hop
  (1440/1024/768/390 x light/dark/high-contrast) — khong scroll ngang o bat cu to hop nao,
  15 segment render dung fixture; hover tooltip hien; focus ban phim vao `<li>` hien tooltip
  y nhu hover; case 7 chi cuc hien hang "Chi cuc khac (2)" voi 6 hang. Screenshot xac nhan
  khop y do mockup: mau nhat quan theo loai hinh xuyen suot cac hang (Bac Ninh/Ha Noi/Bac Giang
  nghieng xanh B11, Hai Phong mo dau bang A11), tooltip dung dinh dang
  "18A3 · HQ Bac Ninh — 386 to khai" + dong "B11: 268 to khai (69,4%)".
- Bai hoc quy trinh: sua code giua heavy run khien shard 2 bao fail test duplicate-key dung luc
  test RED ton tai ma fix chua kip ap dung. Da chay lai suite sach tren cay cuoi:
  **full frontend suite 437 file / 4.367 test / 0 fail / 0 skip** (4 shard, log
  `.tmp/test-runs/20261211-080853-frontend`), lint exit 0, typecheck:frontend exit 0,
  targeted 40/40 — tat ca chay sau fix, khong con mo ho nao.

## 2026-12-11 (chieu) — Lan nghiem thu D5 tren test stack, mot sua doi thiet ke + mot loi polish

### Boi canh

Dung test stack cach ly (docker `kpi-cutover-db`, API 5001, UI 4180) seed 120 to khai mau thang 12/2026 tren 7 chi cuc that cho Lan xem D5 tren trinh duyet. Lan nghiem thu truc tiep va phan hoi 2 diem.

### Sua doi thiet ke da duyet (QUAN TRONG — ap dung cho panel tu nay ve sau)

Lan quyet dinh: **bo han 5 hang xep hang loai hinh** (B11/A12/E21/E11/E31 kem so to toan cong ty) trong panel "Co cau to khai". Lan danh gia phan nay trung ve mat thi giac voi thanh loai hinh trong cac hang chi cuc moi. Panel gio chi giu:

1. Thanh xep chong ty le Nhap/Xuat + legend (phan Lan khoanh do giu lai).
2. Muc "Co quan hai quan trong ky" (fingerprint rows) — tro thanh noi dung chinh cua panel.

Dieu chinh kem theo:
- Empty state: hien "Chua co to khai trong ky" khi `importCount + exportCount <= 0` VA khong co hang chi cuc nao (truoc day phu thuoc ca loaiHinh).
- Prop `loaiHinh` bi xoa khoi DeclCompositionPanel va khoi wiring trong ReportOverviewView. Read model van tinh `loaiHinh` nhu cu (co the dung o noi khac), chi panel nay ngung tieu thu.
- He qua da biet va chap nhan: ky cu chua co du lieu chi cuc thi panel chi con thanh Nhap/Xuat — mong nhung trung thuc.

### Loi polish da sua

Chu "trong ky" trong tieu de muc chi cuc von lien mot cum voi tieu de (dung nguyen van mockup) — Lan phat hien lech chuan chung cua app (caption phai nho + mo). Da sua: tach `<small>` caption text-xs muted theo dung pattern PanelTitle. Co test pin regression (kich thuoc text-xs, noi dung "trong ky").

### Bang chung kiem chung

- TDD dung quy trinh: viet test RED cho ca quyet dinh moi (4 test do dung cho) roi moi sua implementation -> GREEN.
- 48/48 test xanh: overviewCompanies (13+2 moi) + officeFingerprintRows (15+1 moi) + reportOverviewView (20).
- Live probe tren test stack: khong con `[data-testid="loai-hinh-bar"]`, thanh Nhap/Xuat con, muc chi cuc 6 hang; caption 12px rgb(95,109,129) muted vs tieu de 13px rgb(15,34,51) — dung pattern toan app.
- Full frontend suite + lint + typecheck: (se dien khi chay xong — xem task.md).

## 2026-12-11 (chieu muon) — D7 xong: bo loc "Co quan hai quan" tren trang danh sach to khai (R5)

### Pham vi da lam

Bo loc chi cuc tren toolbar trang To khai, param `hq` thong suot URL -> API -> SQL:

- Server: `declarationPageQuery.ts` parse `hq` (viet hoa, `__none__` sentinel), filter in-memory
  bang `ma_hq` khong phan biet hoa thuong; `postgresDeclarationPageStore.ts` filter bang SQL
  `UPPER(customs_office_code)` + `__none__` khop rong/null; `readOptions` them query offices
  (GROUP BY ma, ten lay tu ten_hq dau tien khac rong).
- Frontend: `urlState.js` doc/ghi `hq` + chuan hoa viet hoa (tru `__none__`); `buildPageQuery`
  truyen len API; `DeclToolbar.jsx` them `<select>` native dat sau select loai hinh, nhan
  `ma · ten` tu `options.offices` kem tuy chon "Chua ro chi cuc" (`__none__`);
  `DeclarationsListTab.jsx` wiring prop + reset khi xoa bo loc; preset reset keys them `hq`.
- Xuat Excel ke thua `hq` tu dong (handleExport truyen `query: url` qua buildPageQuery).

### Lech thiet ke da duyet — GHI NHO, BAO LAN O D8

Control la `<select>` native thay vi "popover + search khi qua ~8 chi cuc" nhu design section 5.
Ly do: so chi cuc xuat hien trong mot ky thuc te chi vai cai, select native khop chuan toolbar
hien tai (staff/team/type deu la select native). Search popover chi can khi danh sach dai —
chua can (YAGNI). Neu sau nay so chi cuc vuot ~8 trong mot ky, nang cap sau.

### Bang chung kiem chung

- Server tests 72/72 xanh (declarationPageQuery 43, postgresDeclarationPageStore 29) — moi file
  chay rieng node environment.
- Frontend regression 98/98 xanh (declarationsListTab, declToolbarPresets, declarationsUrlState,
  declarationsPageApi, + 1 file lien quan); urlState+tab 60/60.
- `pnpm lint` exit 0, `typecheck:frontend` exit 0, `typecheck:server-v4` exit 0.
- Full frontend suite `pnpm test:safe`: 437 file / 4.387 test PASS, 0 fail
  (log `.tmp/test-runs/20261211-113818-frontend`).
- Acceptance probe `.cutover/accept-d7-office-filter.mjs` tren test stack that
  (API 5001 chay build moi, UI 4180): **13/13 PASS** voi bang chung chat — dung 35 hang trong
  bang khi loc 18A3 (footer "trong 35 to khai"), day 50 hang sau khi go loc, lowercase `hq=18a3`
  van ra 35, `__none__` tra 504 hang trong-chi-cuc, options.offices 7 chi cuc co ten danh muc,
  deep link ap dung select dung nhan "18A3 · HQ Bac Ninh", combine voi kind=export, mobile 390px
  khong tran. Anh chup: `.tmp/test-runs/d7-office-filter-2026-12-11-04-51-16/`.

### Cam bay da tranh / bai hoc

1. API cong 5001 KHONG hot-reload — probe dau fail toan bo vi process node cu dang chay build cu.
   Phai kill listener (Get-NetTCPConnection -LocalPort 5001, Stop-Process chi node) roi
   `.cutover/start-api.ps1` lai sau khi build. Script `.cutover/restart-api.tmp.ps1` luu mau nay.
2. Hai check count dau tien cua probe la duong tinh gia: "35" khop nhum trong "355 lech nguoi
   lam", "20" khop nhum trong ngay "2026". Da viet lai bang chung quyet dinh: dem `table tbody tr`
   + footer "trong N to khai". Bai hoc: assert chuoi so trong innerText luon phai kiem bien ngat.
3. Strip "624 to khai" khong doi khi loc la DUNG THIET KE — strip la chi so CA KY (chi tinh
   withinPeriod), khong phai ket qua loc; moi bo loc cu (staff/team/type) cung vay.

### Quyet dinh ky thuat

- `hq` KHONG duoc F5-nho (khong nam trong danh sach remember) — giong staff/team/type, dung
  quyet dinh bead `cng-3oxr` da chot truoc do.
- Case normalization dat trong `normalizeState` phia client (mirror logic parse server) de
  deep link viet thuong van khop options viet hoa.

## D6 — UI tab "Theo hai quan" (2026-12-11, xong)

### Bang chung kiem chung

- Test tung file: `tests/reportHqView.test.jsx` 25/25, `tests/hqViewModel.test.js` 13/13,
  `tests/reportViews.test.js` 17/17, `tests/reportLinks.test.js` 12/12,
  `tests/reportViewer.views.test.jsx` 44/44 — tong 111/111 xanh tren 5 file lien quan.
- `tests/reportingClient.test.js` 26/26 (sau khi sua con sau staffKey — muc duoi).
- `pnpm lint` exit 0; `pnpm run typecheck:frontend` exit 0 (sau khi bo sung type — muc duoi).
- Full frontend suite `pnpm test:safe`: 439 file / 4.435 test PASS, 0 fail
  (log `.tmp/test-runs/20261211-123142-frontend`). LUUY: luot nay khoi dong TRUOC khi sua
  staffKey 1 dong trong reportingClient.js — file test cua chinh no da chay lai xanh sau do,
  nhung bang chung cuoi cung cho ca cay la `pnpm test:safe:all` o D8.
- Acceptance probe `.cutover/accept-d6-hq-tab.mjs` tren test stack that: **16/16 PASS** —
  view=hq hien strip + bang 8 hang du lieu that; hang dau "Chua ro chi cuc" 504 to (80,8%)
  canh tranh xep hang binh thuong; mo rong 18A3 ra B11 27 to (77,1%) / A12 5 (14,3%) /
  E21 3 (8,6%) cham mau khop segment; deep link dung
  `?tab=import&importTab=list&range=custom&from=2026-12-01&to=2026-12-31&hq=18A3`;
  pseudo-office link `hq=__none__`; Enter/Space bat tat mo rong (aria-expanded); chevron
  xoay rotate-90; click link den trang to khai dung 35 hang + footer "trong 35 to khai";
  click ten nhan vien chuyen view=staff kem staff key that (`staff=le thi mai` — xac nhan
  dau-cuoi sau khi sua staffKey); khach doc duoc; 3 theme light/dark/high-contrast render
  day du; mobile 390px khong tran ngang ke ca khi mo rong; doi ky thang 10 khong con 18A3.
  Anh chup: `.tmp/test-runs/d6-hq-tab-2026-12-11-05-42-52/`.
- Khong request `/reporting/view` phu: view hq thuan trinh bay tren read model chung,
  0 lenh fetch/useEffect trong ca 2 file — giu nguyen pattern 1 call (S8 report-upgrade).

### Hai con sau that bat duoc trong slice

1. **`staffKey` bi loc mat o ranh gioi client** (lap lai dung bai hoc D5): server gui
   `topStaff: { staffKey, staffName, decls }` nhung `toOffices` trong
   `packages/api-client/src/reportingClient.js` chi giu `staffName, decls` — click-through
   nhan vien se mang `undefined` tren he thong that. Test D5 khong bat duoc vi fixture viet
   thieu staffKey ngay tu dau (fixture khong khop contract server that). Da sua whitelist +
   viet lai fixture dung contract, test do truoc khi xanh.
2. **Type `ReportingViewModel` thieu `offices`**: D5 tieu thu `report.offices` trong file JSX
   khong typed nen typecheck khong bat; den khi ReportViewer.tsx (TS) dung thi tsc do.
   Bo sung `ReportingOfficeItem` vao `packages/api-client/src/reportingClient.d.ts` (type
   that su dung) va `src/types/index.ts` (ban song song) cho dong nhat.

### Lech spec da ghi nhan (se trinh Lan o D8)

1. Spec noi "lazy loading — follow the teams view wiring" nhung teams/staff/companies deu
   import TINH trong ReportViewer (chi ExportAuditReportEmbedded la lazy). Da lam theo kien
   truc that: import tinh. Khong anh huong nguoi dung.
2. Spec viet "error with retry button (same copy pattern as staff/teams)" — staff/teams that
   ra KHONG co nut thu lai trong view (chi text loi, retry qua nut "Tai lai" chung). Da lam
   theo dung chu cai spec: co nut "Thu lai" trong error state, wire vao handleReloadData.
   Tab hq hien la tab duy nhat co nut nay — hon nhe ve tinh nang, khong mau thuan.
3. Loading: spec doi "skeleton matching final layout" thay vi text nhu staff/teams — da lam
   skeleton strip 3 o + 5 hang bang pulse (testid hq-skeleton).

### Quyet dinh ky thuat

- Trang thai mo rong la noi bo component (Set cac rowKey), khong dua len URL — mo nhieu hang
  cung luc duoc; dung pattern ReportTeamsView (tabIndex=0, Enter/Space, aria-expanded).
- Moi hang la Fragment 2 `<tr>` (hang chinh + hang mo rong colSpan=6) — giu dung cau truc bang.
- Deep link la `<a href>` thuong theo convention companies/staff, khong dieu huong tuy bien.
- Mau cham loai hinh trong expansion dung assignLoaiHinhColors qua viewModel (colorIndex
  truyen xuong tung item) — nhat quan voi segment mini-track tren cung hang.

## D8 — so do payload /reporting/view (2026-12-11)

Do tren test stack that, ky 01/12/2026-31/12/2026 — ky nang nhat hien co: 624 to khai,
8 muc offices (7 chi cuc + pseudo). Cau truc payload: envelope `{ ok, data }`,
offices nam tai `data.summary.offices`.

| Chi so | Gia tri |
|---|---|
| Payload sau (co offices) | 985.473 bytes (~962 KB) |
| Payload truoc (bo khoa offices, cung du lieu) | 983.039 bytes |
| Phan them vao cua tinh nang | **+2.434 bytes (~2,4 KB, +0,25%)** |
| So muc offices | 8 |

Nhan xet: chi phi them khong dang ke vi offices la du lieu TONG HOP san phia server
(8 object nho) thay vi them dong to khai tho. Payload ~1 MB von da lon tu truoc
(design read model nhung nhieu section) — khong phai van de cua tinh nang nay.
Luu y do dac: API nhan tham so ngay dang `dd/mm/yyyy` (vi-VN) — truyen ISO `yyyy-mm-dd`
khong bao loi nhung khong khop ky, tra offices rong. Khi do dac lai can dung dung format.

## D8 — NGHIEM THU TONG: LAN DA DUYET, SPEC HOAN THANH (2026-12-11)

### Bang chung cuoi cung (chay tren cay cuoi, sau moi sua doi)

- `pnpm test:safe:all`: **687 file / 7.077 test PASS, 0 fail**, 1 skip (log
  `.tmp/test-runs/20261211-124600-all`) — server 2.349 + frontend 4.435 + rest 293.
- `pnpm lint` exit 0; `pnpm run typecheck:frontend` exit 0; `pnpm run typecheck:server-v4` exit 0.
- So do payload o muc tren: +2.434 bytes (+0,25%) cho ky nang nhat.

### Nghiem thu voi Lan (6 tieu chi muc 5)

Lan da walkthrough tren test stack va tra loi "**ok roi**" cho ca luot:
tab Theo hai quan hien dung, expansion + deep link den trang to khai dung chi cuc/ky,
click nhan vien chuyen focus, doi ky cap nhat, khong tran mobile, theme sang/toi doc ro.
Lan xac nhan **danh muc 11 chi cuc seed la dung** — khong can sua ten.

### Don dep du lieu test (dem truoc/sau)

- TRUOC: 999 to khai tong, trong do 120 to mau seed (marker declaration_no '99900%' / id 'decl-testhq-').
- DA XOA: dung 120 dong trong transaction chi khop marker.
- SAU: 879 to tong (= 999 - 120 chinh xac), 0 dong seed con lai, 0 to con ma HQ tren test stack.
  Seed script chi tung INSERT vao bang declarations (khong bang con) nen khong co dong mo coi.
- Script seed `.tmp/seed-hq-demo.tmp.mjs` duoc giu lai trong .tmp (gitignored) de tai tao demo neu can.

### Cau hoi cua Lan va quyet dinh

Lan hoi: quan tri vien sau nay tu sua ten chi cuc duoc khong, neu phuc tap qua thi thoi.
Tra loi: hien khong co UI; danh muc TU HOC ma chi cuc moi khi nhap to khai (display_name mac
dinh = ten tho TEN_HQ; ten seed/custom khong bao gio bi ghi de vi ON CONFLICT chi cap nhat
raw_name). Nhu cau doi ten rat hiem. Quyet dinh: HOAN — mo bead cng-72i8 (P3) ghi nho y tuong
trang quan tri nho; khong lam cung khong anh huong van hanh.

### Lech spec tong hop da trinh Lan (Lan khong phan doi)

1. Bo loc chi cuc trang To khai: select native thay popover+search (D7).
2. Tab hq import tinh thay lazy loading — theo kien truc that cua cac view (D6).
3. Nut "Thu lai" trong error state chi co o tab hq — hon nhe tinh nang so cac tab cu (D6).

### Viec con lai — KHONG thuoc spec nay

- Deploy len moi truong that: them 2 cot MA_HQ + TEN_HQ vao cau truy van ECUS tuy bien
  (release note da ghi; D3 buoc 5). Day la viec tay mot lan luc cap nhat he thong that.
- Chua commit/push bat ky thay doi nao — cho Lan yeu cau.

---

## Bút tích bổ sung — lỗi sau nghiệm thu: cú pháp SQL ECUS (2026-12-11, cùng ngày)

**Bối cảnh.** Sau khi spec đóng, Lan thử chức năng "Kiểm tra dữ liệu / đồng bộ ECUS" trên server test (trỏ vào ECUS thật) và gặp lỗi đỏ. Nhật ký máy chủ: `Incorrect syntax near the keyword 'AS'`. Đây là phép thử cực kỳ giá trị — nếu không có lần thử này, lỗi sẽ phát nổ đúng lúc go-live.

**Gốc lỗi (đã chứng minh, không phỏng đoán).** Trong `DEFAULT_ECUS_QUERY` (`ecusSyncConfig.ts`), dòng cột `ma_hq` thiếu dấu phẩy **bên trong chuỗi SQL** — dấu phẩy nhìn thấy cuối dòng chỉ là phân tách mảng JavaScript, không phải ký tự SQL. Kiểm chứng bằng script in câu SQL ghép thật: `AS ma_hq` dính liền `ISNULL(...ten_hq` không có phẩy ngăn. Trớ trêu: D3 đã biết cạm bẫy này và viết test phòng thủ, nhưng test chỉ kiểm dấu phẩy của `co_count_num`, quên kiểm chính cột mới `ma_hq` cũng đứng giữa danh sách.

**Sửa (TDD).** Viết test hồi quy **tổng quát** mới: kiểm MỌI dòng cột của SELECT ngoài đều kết thúc đúng dấu phẩy (trừ dòng cuối trước FROM) — RED đúng chỗ (`ma_hq`), thêm đúng 1 ký tự `,` vào trong chuỗi → GREEN 6/6.

**Kiểm chứng đầu-cuối trên ECUS thật** (sau build + restart API): probe preview 1 ngày (09/12/2026) → HTTP 200, 7 tờ khai thật trả về, tất cả mang mã chi cục đúng ngữ nghĩa: `18A3/HQBACNINH` (Bắc Ninh), `18B1/HQTNGUYEN` (Thái Nguyên), `01PJ/HQVIETTRI` (Phú Thọ) — khớp danh mục đã duyệt. Điều này đồng thời chứng minh cột `MA_HQ`/`TEN_HQ` tồn tại thật trong `dbo.DTOKHAIMD` của ECUS.

**Bằng chứng.** `tests/server-v4/ecusSyncQueryHqColumns.test.ts` 6/6; 71 test xung quanh xanh (CoCount, PreviewContract, ImportMaHq, QueryHqColumns, ConfigRequestTimeout); typecheck server sạch; lint file nguồn sạch. Bead `cng-neps` đã đóng kèm bằng chứng.

**Phát sinh tách riêng (KHÔNG phải lỗi của tính năng này).** Khi thử khoảng ngày rộng (11 ngày ≈ 600 tờ), preview hết hạn sau 120 giây. Nguyên nhân: SQL Server của ECUS chạy compatibility level 100 nên không phân trang được — truy vấn phải quét+sắp xếp toàn bộ khoảng ngày; hình dáng truy vấn này có sẵn từ trước tính năng, hai cột ISNULL mới không đáng kể chi phí. Đồng bộ tự động hằng ngày (cửa sổ 1–2 ngày) không bị ảnh hưởng. Đã mở bead `cng-beh6` (P3) để quyết định sau: tăng timeout, tự chia nhỏ khoảng ngày, hay tối ưu truy vấn. Hướng dẫn tạm cho Lan: nhập tay khoảng rộng thì chia nhỏ 2–3 ngày một lần.

**Bài học đã rút.** Test phòng thủ cho chuỗi SQL ghép tay phải kiểm TỔNG QUÁT cấu trúc (mọi dòng cột), không chỉ điểm danh từng cột cụ thể — và mọi thay đổi chạm truy vấn ECUS nên có một lượt probe read-only lên ECUS thật trước khi chốt, vì chỉ ECUS thật mới có compat level 100 và dữ liệu thật.
