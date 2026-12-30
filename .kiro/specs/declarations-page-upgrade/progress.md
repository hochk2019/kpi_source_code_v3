# Progress ledger: declarations-page-upgrade ("Tờ khai")

Epic bead: `cng-s4ca`. Newest entry on top. After each task append: task id, bead id, commit hash,
the last lines of every Verify command, decisions taken, and anything left open.

## 2026-12-30 — Khung chi tiết tờ khai · cng-kv8r

- Goal — Gọn phần đọc, dễ tìm thao tác sửa, rà soát và đối chiếu thông tin ECUS.
- Done when — Số tờ, doanh nghiệp, MST và ba tab luôn nhìn thấy. Thông tin phân theo tờ khai, phân công và người truyền. Chỉ mở biểu mẫu khi bấm Chỉnh sửa. Sửa đại lý vẫn xem trước KPI rồi mới lưu.
- Quyết định phát hành — Lan đã duyệt bản thử, yêu cầu commit chung với phần chọn đại lý và cập nhật Docker từ mã cục bộ.
- Nghiệm thu trực tiếp tờ EM-TECH 30933642290 ở quyền khách trên cổng 4180. Đã kiểm tra giao diện sáng và tối ở bốn cỡ khung từ 390 đến 1440 px, mở các bước ECUS, chuyển tab và kiểm tra tiêu điểm về đúng dòng khi đóng.
- 82 ca kiểm thử tự động đạt, gồm luồng sửa, xem trước KPI, rà soát, xoá và khôi phục. Biểu mẫu giữ bản nháp khi đổi tab, hỏi trước khi bỏ thay đổi và hiện lỗi riêng của tờ khai trước khi đóng. Typecheck giao diện đạt, lint toàn dự án có 0 lỗi.

## 2026-12-30 — Chọn đại lý khi sửa tờ khai · cng-3nrc

- Dùng một danh mục cho **Sửa đại lý** trong chi tiết và **Gán đại lý** khi chọn nhiều tờ. Gộp theo MST đã chuẩn hóa, ưu tiên nhãn HQ đang dùng cho quy tắc giấy phép. Mục HQ chưa có MST vẫn hiện riêng.
- Xem trước tổng điểm, điểm từng tờ và số giấy phép tính điểm. Áp dụng quy tắc theo ngày khai, điểm phân luồng và trường hợp tổ chỉ đếm số tờ. Tờ đã rà soát có thể được bỏ qua trong lô theo quyền cũ.
- Xác nhận kiểm tra lại tờ khai và điểm, lưu MST đại lý và ghi lịch sử. Bỏ gán là lựa chọn riêng và được giữ khi đồng bộ. Sửa người, tổ và số giấy phép vẫn lưu qua biểu mẫu riêng.
- API qua cổng 4180 đã xác nhận 38 lựa chọn, gồm 28 tên HQ chưa có MST. JNB loại CZ02 và điểm tờ mẫu từ 6,4 xuống 1,4. Gán hai tờ cho NNR khớp tổng xem trước 1,4 → 6,4, trong đó tờ của tổ quản lý có 0 điểm. Lượt đối chiếu giấy phép tính theo đại lý cũ bị chặn sau khi đổi đại lý. Đã đọc lại lịch sử, thử bỏ gán và dọn tờ mẫu. Tổng tờ khai trước và sau đều là 46.128.
- Kiểm thử giao diện, xử lý lệch và nhãn Excel 70 ca đạt. Chạy lại toàn bộ máy chủ 291 tệp đạt. Lượt kiểm thử toàn dự án trước đó bắt thiếu điểm phân luồng và ba nhãn kiểm thử Excel từ bản trước. Cả hai lỗi đã được sửa và kiểm thử lại. Lint toàn dự án có 0 lỗi.

## 2026-12-07 - B1 DANG LAM DO - prenote chong mat ngu canh (chua xong, chua commit)

Neu phien bi ngat: doc muc nay truoc khi lam tiep B1. Trang thai: CHUA viet gi ngoai khao sat.
Commit cuoi cung la A4 = 77e6929 (cay ma sach). Khao sat da xong, trich trong cac file .cutover
(doc lai chung thay vi doc code tu dau):
- .cutover/b1-task.tmp.txt, .cutover/b1-design5.tmp.txt: task va bang test Q1-Q5.
- .cutover/b1-merge.tmp.txt: toan bo mergeDeclarationRows + promoteSuffixFields + suffixDigit.
- .cutover/b1-plan.tmp.txt, b1-plan2.tmp.txt: toan bo declarationsImportPlan.ts.
- .cutover/b1-ctl.tmp.txt: previewEcusImport/commitEcusImport cua controller.
- .cutover/b1-helpers.tmp.txt: fillNumericIfPresent/fillListIfBlank/fillIfBlank/isEmptyValue...

Ke hoach implement da phan tich (lam dung, khoi phan tich lai):
- Q1: licenceSettled(existing) = licenseSourceCodes co >= 1 ma HOAC licenseRuleStamp la chuoi
  khac rong. Trong mergeDeclarationRows, khi true thi bo qua 3 lenh fillNumericIfPresent va 3
  lenh fillListIfBlank nhom giay phep (cuoi ham). Luu y cac truong nay da nam trong skipFields
  cua vong lap chinh nen chi can boc 6 lenh fill.
- Q2: truong 'co' — truoc assign chung, neu gia tri incoming khong blank thi chep thang vao
  merged KHONG danh dau changed/changedFields. Incoming blank van giu hanh vi cu (keepIfBlankText
  da xu ly). Test: existing khong co co; incoming co 'Co' -> changed false nhung merged.co='Co'.
- Q3: supersededInBatch(rows) tra Set chi so cac dong ma mot dong khac CUNG KEY trong batch co
  suffix cao hon (suffixOf(so_tk_full ?? so_tk)). Trong plan TRUOC vong lap: map rawRows mot
  luot de tinh; trong vong lap neu index nam trong set -> unchanged += 1, bo qua khong merge
  (ap dung ca khi dong la new). Can than: extractKeysFromRawRows da map san — co the tai dung
  ket qua map do (map hai lan ton kem nhung don gian; quyet dinh: map lai trong mot vong duyet
  truoc, luu mapped vao mang de dung luon trong vong chinh neu khong bi superseded).
- Q4: trong mergeDeclarationRows, ngay sau nhanh !existing: neu suffixOf(incoming.so_tk_full ??
  incoming.so_tk) < suffixOf(existing.so_tk_full ?? existing.so_tk) thi return existing unchanged
  (changed false, changedFields [], row = cloneRecord(existing)). suffixDigit co san trong service
  lam dieu tuong tu — pure module export suffixOf, service dung no.
- Q5: validateImportRange({from,to}) trong controller goi NGAY SAU schema.parse ca preview lan
  commit (truoc nhanh async de khong tao job): hai ngay deu co va to < from -> 400 invalid_range
  'Ngay ket thuc phai sau hoac bang ngay bat dau.'; qua 366 ngay -> 400 invalid_range
  'Khoang ngay toi da 366 ngay.'; thieu mot ngay thi bo qua (default cu ap dung).
- Dong goi: file moi server-v4/src/modules/declarations/declarationsImportQuiet.ts (pure, 4 ham
  export theo design 5.1); test moi tests/server-v4/declarationsImportQuiet.test.js theo bang
  design 5.1 (9 dong). Test hien co can xem: declarationsImportMergeBlank/SuffixMerge/Updates/
  Plan (.ts). Stop-if: test merge/plan cu do vi ly do khac 5 luat -> DUNG bao Lan.
- Controller: can xem exact message throw cua DeclarationsHttpError (400, 'invalid_range', msg).
- Done when (tren stack thu): commit rawRows 6 to test (99900000101-106, MST 0999000051) hai lan,
  lan hai imported 0 updated 0, so declaration_events khong doi; xoa du lieu sau. Verify: test
  files, test:safe:server, typecheck, lint.

## 2026-12-07 - A4 xong: GET /detail + POST /bulk (bead cng-s4ca.6, commit dien sau khi commit)

- Done: `declarationPageService.ts` them readDetail/applyBulk + type SlipRef + helper
  createTeamResolverLoader (nap timeline To doi mot lan moi dot bulk, mau importAssigneeLookup).
  `declarationPageRoutes.ts` them GET /detail (allowPublicViewer; khach chi-xem van xem row/slips
  nhung events rong + eventsHidden true) va POST /bulk (POST ghi du lieu nen khong phien luon 401,
  ke ca khi public viewer bat vi isPublicViewerRequest chi ap cho GET). `declarationsRoutes.ts`
  noi 5 port: findByKey = repository.readDeclarationByIdentifier, listEvents = service
  .listDeclarationEvents(key, {limit: 50}).items, patchDeclaration = service.patchDeclaration,
  createTeamResolver tu teamsReader, slipsByDeclaration tu options (them vao type options).
  `build-v4-app.ts`: port slipsByDeclaration that — mot SELECT tren kpi_adjustments
  (WHERE deleted_at IS NULL AND "references" && $1::text[], ORDER BY month_start DESC, id DESC,
  LIMIT 20) dung declarationsPagePool; nhan phieu = findSlipOption(slipOptionKeyOf(category,
  license_code)).fullLabel, fallback category tho; total_points ep Number vi pg tra numeric dang
  chuoi.
- Test truoc (TDD): tests/server-v4/declarationDetailBulk.test.js viet truoc, 10/10 do dung ly do
  (route chua ton tai), sau implement xanh dan. 9 test cuoi cung (7 ca bang test cua task + 2 ca
  them: patch rong -> 400 "Thieu danh sach...", va tach ro 401 khong phien / 403 khong quyen).
- Verify: vitest file -> 9 passed (9). Hoi quy 4 file trang -> 67 passed (67).
  typecheck:server-v4 -> exit 0. eslint 5 file -> exit 0. `pnpm test:safe:server` tren ma cuoi ->
  Tong server: PASS, file 171 pass 0 fail, test 1893 pass 0 fail 1 skip (62 s).
- Decisions (ghi so vi design khong noi ro):
  - type su kien map tu kind: update -> 'patch' (vi du cua design 4.1), cac kind khac giu nguyen;
    timestamp -> at; changes rong khi su kien khong co.
  - Bo truong failedTotal tu them ban dau: design 4.2 chi ghi response {ok, changed, unchanged,
    skippedReviewed, failed: [...]} va client suy ra tong loi tu cac bo dem — giu dung spec.
  - loi 500-key va loi thieu keys/patch: kiem 500 truoc (de test 501 keys nhan dung cau cap du
    patch hop le).
  - Chi tiet to da xoa mem: design noi "deleted rows included" nhung readDeclarationByIdentifier
    doc bang chinh; to xoa mem nam o kho lifecycle rieng nen chi tiet to da xoa mem chua mo duoc
    — cho model nghiem thu soi (khong co ca nao trong bang test cua task).
- Next: task A5.

## 2026-12-06 - A2 Page query rules + in-memory twin done (bead pending, commit pending)

- Files: new `server-v4/src/modules/declarations/declarationPageQuery.ts`;
  new `tests/server-v4/declarationPageQuery.test.js` (test viet truoc, do dung ly do roi xanh).
- Verify `pnpm exec vitest run tests/server-v4/declarationPageQuery.test.js --environment node --maxWorkers=2`:
  `Test Files 1 passed (1)`, `Tests 33 passed (33)`.
- Verify `pnpm run typecheck:server-v4`: exit 0, khong loi.
- Bao phu: du 11 dong bang test 3.1 cua parsePageQuery; moi dong bang 3.2 mot test tren fixture
  12 to; cac ca them cuoi 3.3 (sort mac dinh, staff __none__, kind export, deleted=1, trang vuot
  cuoi ve trang cuoi, keysOnly nap 500 voi 600 to); escapeLike dung vi du 6 ky tu cua tasks.
- Quyet dinh ky thuat:
  - Test `.js` import module bang duoi `.ts` (`declarationPageQuery.ts`) theo quy uoc san co cua
    repo (migrationEngine.test.js), vi Vitest chi resolve `.js` -> `.ts` cho file import la TS.
  - Thuoc tinh loi la `statusCode` (khong phai `status`) theo class DeclarationsHttpError san co.
  - Fixture ban dau de mac dinh cong ty Alpha cho moi to khien test tim ALPHA khop 10 dong:
    loi fixture, khong phai loi code; da sua fixture.
- Mo: khong.

## 2026-12-06 - A1 Migration 021 done (bead cng-s4ca.3, commit pending)

- Files: new `server-v4/src/migration/files/021_declarations_page.ts`; `index.ts`;
  `tests/server-v4/migrationFiles.test.ts` (test viet truoc, do dung ly do roi xanh).
- Verify `pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js --environment node --maxWorkers=2`:
  `Test Files 2 passed (2)`, `Tests 48 passed (48)`.
- Verify `pnpm run typecheck:server-v4`: exit 0, khong loi.
- Test stack: `node .cutover/run-migration.mjs` lan 1 `{"appliedCount":1,"actualVersion":21,...}`;
  lan 2 `{"appliedCount":0,...}` (khong doi gi). psql kiem chung: cot `late_arrival_at` co mat;
  4 index `idx_declarations_created_at`, `idx_declarations_late`, `idx_declarations_live_order`,
  `idx_declarations_staff_live` deu ton tai.
- Quyet dinh ky thuat: user postgres cua container thu la `kpi_cutover_admin` (khong phai `kpi`
  hay `postgres`).
- Mo: khong.

## 2026-12-06 - Spec written (run 1), not started

- Lan decided (requirements section 2): L1 read-only table with detail panel and bulk actions;
  L2 schedule every 30 minutes in working hours plus a night run of 7 days; L3 two runs, each
  accepted by a stronger model; L4 extras (add slip from a declaration, short KPI explanation,
  Excel export of the filter, bell after two failed runs); L5 late XML arrivals found and added
  automatically; L6 MSTs worked by several people split automatically (run 2).
- Second ECUS survey, read only, with the password Lan gave for it (SELECT statements only,
  through `.cutover/ecus-ro.mjs`, which refuses anything else; queries kept in `.tmp/ecus-ro/`):
  - `DTOKHAIMD._DToKhaiMDID` is an identity; an XML import gets a new id on the import day.
    Declarations 309091427910 (registered 2026-10-22) and 309041710300 (2026-10-08) entered ECUS
    around 2026-12-05.
  - Lateness of the last 3,000 XML imports (registration date against the newest local
    registration date among the 300 ids before it): 0-1 day 24; 2-7 days 355; 8-15 days 954;
    16-31 days 759; 32-62 days 449; over 62 days 459. 2,107 arrived in a later month.
  - The stored schedule fetches 1 day, so these are never fetched without a manual wide run.
  - Inventory of 13 months (`ECUS_INVENTORY_QUERY` of design 6.3): 36,463 rows, 0.12 to 0.16 s.
  - `DTBLP` has at most one row per declaration; its number differs from `DTOKHAIMD.SOTK` on 30
    of 1,965 rows of 30 days (suffix), its date never: the inventory by `DTOKHAIMD` and 11-digit
    numbers covers what the import query returns.
  - Shared MSTs and shared machines: recorded in
    `.kiro/specs/ecus-operator-attribution/amendment-2026-12-06.md` (facts E15 to E21).
- Written: `requirements.md`, `design.md`, `tasks.md` (19 tasks A1 to D1 for the executing
  model, D2 and D3 for the acceptance model), `mockup.html` (opened in a browser at 1440 and
  390, no script error), `handoff-prompt.md`. Run 2: `amendment-2026-12-06.md` and
  `handoff-prompt.md` in `.kiro/specs/ecus-operator-attribution/`; its task A0 (merge the
  amendment, check the SQL view against the pure rule) is step 5 of task D3 here.
- Defaults chosen for Lan, to confirm (requirements D1 to D4): a late declaration stays in the
  month of its registration date and is only flagged; a month counts as closed 3 days after its
  end; working hours Monday to Saturday 07:00 to 19:00; card view, frozen columns, column widths
  and the column chooser are dropped.
- Not verified by a run: the SQL view of run 2 (its A0 does it); the page SQL of design 3.2 for
  `stale` (covered by the parity check of phase `c`, design 8.2).
- State: test stack running (API 5001, UI 4180), test database unchanged, no product code
  changed, nothing committed.
- Next: Lan looks at `mockup.html`; then prompt 1 of `handoff-prompt.md`, task A1.

## 2026-12-06 - Survey done, spec NOT written yet (waiting for Lan's decisions)

Lan asked for a full upgrade of the page "Tờ khai" (interface and features), faster loading, load
tests of page and ECUS synchronisation (manual and automatic), and for the paused spec
`ecus-operator-attribution` (epic `cng-ubvz`) to be merged or adjusted. This entry holds what was
measured so the spec can be written from facts. Nothing in `src/`, `server-v4/` or `packages/` was
changed. Scripts used are in `.cutover/` (gitignored): `measure-declarations-baseline.mjs`,
`measure-declarations-volume.mjs`, `loadtest-ecus.mjs`, `probe-ecus-preview-load.mjs`,
`probe-ecus-autosync.mjs`, `probe-sync-flipflop.mjs`, `shoot-declarations-before.mjs`. Screenshots
of the page before the upgrade: `.tmp/declarations-baseline/before-*.png`.

### How the page works today

- Page: `src/components/importWorkspace/ImportWorkspacePage.tsx`, four tabs (`importTab` = list,
  import, history, settings). The wizard, the history and the settings were rebuilt in November
  (spec `import-area-redesign`, ui-refresh tasks 3.1 and 3.2). The list tab still runs on the old
  `src/components/dataImporter/*` (about 80 files of hooks and panels).
- The list loads the WHOLE table: `GET /api/v4/shared-sync/storage/decl_rows_v1`, then filters,
  sorts and pages in the browser. Above 5,000 rows it switches to
  `GET /api/v4/declarations/imports/search`, but the full download still happens first.
- The server search is not a database search either: `DeclarationsRepository.searchDeclarations`
  reads every row (`readDeclarationRows`, one SELECT with GROUP BY over the whole table) and
  filters in memory with `packages/domain/src/declSearch.js`. The same full read feeds
  `/imports/alerts` and `/reporting/view`.
- Edits: every row shows three selects (staff, team, agency) and a number input; changes are
  collected and saved with one button "Lưu chỉnh sửa".

### Page speed (production build, same machine, admin, 1440x900)

| Declarations in the database | Click "Tờ khai" to first data row | Downloaded | Browser memory |
|---|---|---|---|
| 375 (test stack today) | 1,093 ms median of 5 (cold load 1,345 ms) | 0.8 MiB, 10 requests | not measured |
| 7,895 (real ECUS, 90 days) | 2,550 ms median of 3 | 16.5 MiB, 17 requests | 48 MB |
| 32,000 (about one year, cloned rows) | 7,810 ms median of 3 | 65.7 MiB, 18 requests | 468 MB |

Server read times, median of 3 (375 / 7,895 / 32,000 rows): `decl_rows_v1` 122 ms 0.77 MiB /
1,275 ms 15.6 MiB / 1,408 ms 62.4 MiB; `/imports/search?pageSize=50` 77 / 154 / 397 ms;
`/imports/alerts` 78 ms 10 KiB / 405 ms 0.8 MiB / 1,269 ms 3.3 MiB;
`/reporting/view` of one month 2,186 ms at 32,000 rows. API process memory 277 MB at 7,895 rows,
507 MB at 32,000.

Real volume: 2,761 declarations in 31 days, 8,103 in 90 days (about 2,700 a month, 32,000 a year).

Layout numbers at 1440x900: first table row at 345 px from the top (rule: within 220 px); row
height 116 px (rule: 36 to 40 px); 10 rows a page, so 790 pages at 7,895 rows; table 1,487 px wide
inside a 1,440 px window (the last columns are cut); at 390 px wide the first row starts at 723 px.
While the first load runs the table says "Không có dữ liệu".

### ECUS synchronisation, real ECUS, read only (SELECT), into a scratch database

The scratch database `kpi_loadtest` was a copy of the test database, served by a second API on port
5002, and was dropped after the run. The test database `kpi_cutover` was not written.

| Step | Result |
|---|---|
| Preview 1 day (124 rows) / 7 days (616) / 31 days (2,761) / 90 days (8,103) | 8.0 s / 8.0 s / 8.5 s / 9.4 s, no error, not limited |
| Commit job 1 day, first time | completed 8.7 s: imported 122, updated 2 |
| Commit job 31 days | completed 13.0 s: imported 2,211, updated 211, skipped 339 |
| Two commit jobs at the same time (90 days and 7 days) | both completed (21.3 s and 11.6 s), no duplicate key |
| Commit of a day without data | completed 1.2 s, 0 rows |
| Commit with `to` before `from` | "completed", 0 rows: should be a validation error |

### Findings

| Id | Finding | Evidence | Bead |
|---|---|---|---|
| F1 | Automatic synchronisation does not exist in v4. "Bật đồng bộ định kỳ" is stored and nothing runs it: `createSyncScheduler` (`apps/ecus-bridge/src/syncScheduler.js`) is referenced by tests only; `server-v4` has no ECUS schedule runner. v3 (`server/index.js`, `scheduledSync`) has one. | schedule set to every 5 minutes on the test stack at 21:14; at 21:22 after two ticks: no new import job, activity log empty; schedule restored | `cng-s4ca.1` (P1, blocks the v4 go-live) |
| F2 | A repeated synchronisation is not quiet. Running the same range again reports 26 to 31% of the rows as updated and writes events for them every time. | 1 day again: updated 32 of 124; 90 days again: updated 2,531 of 8,103 and about 1,900 new `declaration_events` | `cng-s4ca.2` (P2) |
| F2a | Cause 1: `licenses` and `licenseCodes` are "manual fields, filled when blank". A declaration whose licence codes are all excluded by the rules is stored as 0 and `[]`, which reads as blank, so each run fills it again (`filled_blank`, for example before 0 / `[]`, after 1 / `["HDGC"]`) and the reconcile then excludes it again. | `declarationsImportUpdates.ts` `MANUAL_FIELDS`, `isBlank` | |
| F2b | Cause 2: the text field `co` ("Có") is not stored by the PostgreSQL store (only `co_line_count`), so before is always null (`source_changed`). | sample update: `co` null to "Có" | |
| F2c | Cause 3: `co_line_count` flips between two values (10 and 11) when ECUS returns two rows for one declaration. | sample update | |
| F3 | Every read path scans the whole table (list, search, alerts, report). | table above | replaces `cng-1wzd` |
| F4 | The list is an editor, not a list: 30 open selects on a page of 10 rows; batch save. | layout numbers above | |
| F5 | The summary strip is a row of pills with ALL CAPS labels; other upgraded pages use one strip with dividers. | `before-list-1440.png` | |
| F6 | The spec `ecus-operator-attribution` records the facts only when the server itself fetched from ECUS (`payload.rawRows` absent). With F1 fixed inside the server this is fine; it must be stated in the merged design. Its migration number (019) is taken: the next free number is 021. | `tasks.md` of that spec, bead note of `cng-ubvz` | |

### Direction proposed to Lan (not decided)

1. New list on the pattern of "Điểm cộng trừ" and "Tổ đội": one page request, SQL filtering,
   sorting and paging with indexes, 50 rows a page, compact read-only rows, a right panel for
   detail, edit and history, a bulk bar for the selected rows, numbers strip that filters, state
   in the URL. Target: first row under 1,000 ms and under 150 KiB at 100,000 declarations.
2. Synchronisation engine inside `server-v4`: schedule runner with a lock, catch-up after a
   restart, run history, a status card (last success, last attempt, next run, "Đồng bộ ngay"),
   a notification after repeated failures; quiet repeated runs (F2).
3. Merge `ecus-operator-attribution` into this spec as its own group (facts fetched in the same
   run, column "Người truyền", numbers "Lệch người làm" and "Máy chờ quy đổi", settlement, tab
   "Máy tính").
4. Keep the wizard, the history and the settings built in November; only move and restyle.

### Open decisions (asked on 2026-12-06)

- Q1 how rows are edited: read-only table plus right panel and bulk bar (recommended), or keep
  selects on every row, or click a cell to edit in place.
- Q2 default schedule: every 30 minutes during working hours plus one wide run at night
  (recommended), hourly, or once a day.
- Q3 delivery: two runs (speed, new list and automatic synchronisation first; actual operator
  second) (recommended), one run, or first run only.
- Q4 extra features wanted: suggestion of the person from the transmit machine, "Thêm phiếu điểm"
  from a declaration, explanation of the KPI points of a declaration, Excel export of the
  filtered list on the server, notification when the synchronisation fails.

### State left behind

- Test stack running for Lan: API 5001, UI 4180 (production build of commit `00220d9`).
- Test database unchanged: 375 declarations, schedule back to disabled, 03:00 daily.
- Scratch database dropped; ports 5002 and 4181 free.
- Next: after Lan answers, write `mockup.html`, `requirements.md`, `design.md`, `tasks.md`,
  `handoff-prompt.md`; update `ecus-operator-attribution` (mark superseded or renumber).

## A3 — PostgreSQL page store, service, route GET /page (xong 2026-12-07)

Files: postgresDeclarationPageStore.ts, declarationPageService.ts, declarationPageRoutes.ts (moi);
postgresDeclarationAsyncReader.ts (export canonical, khong doi hanh vi); declarationsRoutes.ts
(dang ky truoc route :declarationId, them option pool); build-v4-app.ts (pool rieng max 4 cho
trang, chi khi postgres); tests postgresDeclarationPageStore.test.js (19) + declarationPageRoutes.test.js (6).

Quyet dinh ky thuat da chon:
- runtimePersistence khong expose pool nen build-v4-app tao pool rieng `new Pool({connectionString, max: 4})`
  chi cho trang nay, dung chu "pass the pool" cua task.
- Controller /page tu kiem phien hoac public viewer (mau readActor cua DeclarationsController) vi
  allowPublicViewer chi danh dau request, khong tu chan 401 — bat buoc de test 401 khi co tat.
- keysOnly: goi readPageIds (lay total) + readKeys song song; khong doi chu ky store.
- readRowsByIds xay tu READ_CANONICAL_DECLARATION_ROWS_SQL bang replace chuoi: them cot audit
  late_arrival_at/created_at/deleted_at va doi WHERE thanh `d.id = ANY($1::text[])`.

Kiem chung:
- vitest postgresDeclarationPageStore.test.js: 19/19 pass; declarationPageRoutes.test.js: 6/6 pass.
  (2 loi viet test fake pool da sua: 'd.id::text AS id' la tien to cua 'AS declaration_id', va SQL
  canonical chua FILTER/DISTINCT long trong array_agg — nhan dien strip bang 'AS nostaff'.)
- pnpm run typecheck:server-v4 exit 0; pnpm run lint:server-v4 exit 0.
- pnpm test:safe:server: PASS, file 170 pass, test 1884 pass / 0 fail / 1 skip, 63.9 s.
- Nghiem thu tren stack thu (sau build + restart API): node .cutover/accept-a3-page.mjs
  PASS a3-page {"status":200,"rows":50,"total":370,"hasStrip":true,"hasOptions":true,
  "strip":{"total":370,"noStaff":24,"noTeam":24,"stale":0,"late":0,"unreviewed":370},
  "bytes":58994,"kib":57.6,"ms":106}
  → dung "Done when": 50 rows, total 370, co strip, 57.6 KiB < 150 KiB, 106 ms.
- Luu y van hanh: start-api.ps1 khong ghi de duoc api.log khi API cu con chay; phai giet process
  node apps/api truoc roi chay start-api-bg.ps1.

## B1 — Quiet import và kiểm tra khoảng ngày (xong 2026-12-07)

**Done**: năm luật Q1–Q5 của design mục 5.
- Module mới `declarationsImportQuiet.ts`: `licenceSettled`, `suffixOf`, `supersededInBatch`, `validateImportRange` (ném `DeclarationsHttpError` 400 `invalid_range`).
- Q1: giấy phép đã chốt (có `licenseSourceCodes` hoặc `licenseRuleStamp`) thì merge bỏ qua 6 lệnh fill licence. Q2: `co` chép thầm lặng, không bao giờ đánh dấu thay đổi. Q4: incoming suffix thấp hơn existing → trả nguyên existing, đặt ngay sau nhánh `!existing`. Q3: pre-pass `supersededInBatch` trong plan — dòng bị thay thế trong cùng batch đếm `unchanged`, không merge, không có preview row (quyết định của tôi: không hiện trong preview vì không có gì để hiển thị; nếu reviewer thấy cần hiện thì sửa nhỏ). Q5: `validateImportRange` gọi trong `previewEcusImport` và `commitEcusImport` ngay sau parse zod, trước nhánh async tạo job.
- Test mới `tests/server-v4/declarationsImportQuiet.test.js` (18 test) + 5 test route Q5 trong `declarationsEcusPreviewContract.test.js`.
- Test hiện có sửa đúng phạm vi luật cho phép: `declarationsImportSuffixMerge.test.ts` — scenario C và property test chuyển sang kỳ vọng Q3 (dòng suffix cao nhất trong batch thắng, trường nghiệp vụ lấy của dòng đó); `declarationsImportUpdates.test.ts` — test inBatch dựng lại bằng kịch bản cùng suffix khác nội dung (kịch bản cũ là đúng thứ Q3 loại bỏ). Không test nào đỏ vì lý do ngoài năm luật.

**Verify**:
- `vitest declarationsImportQuiet + 5 file merge/plan hiện có`: 97/97 pass.
- `vitest declarationsEcusPreviewContract`: 9/9 pass (route commit range ngược → 400 invalid_range, không tạo job, runner không được gọi).
- `typecheck:server-v4` exit 0; `eslint` 4 file sửa exit 0.
- `pnpm test:safe:server`: PASS — 172 file, 1916 test pass, 0 fail, 1 skip, 68.4s, log `.tmp/test-runs/20261207-005401-server`.
- Stack thử (`accept-b1-quiet-import.mjs`, 5/5 PASS): commit batch 6 tờ khai (99900000101-106, MST 0999000051) lần một → `imported 6`; commit lại cùng batch → `imported 0, updated 0, skipped 6`; range ngược → 400 invalid_range; xóa sạch dữ liệu test sau đó (remaining 0). Ghi chú: `declaration_events` trên stack này chỉ ghi cho thao tác tay (manual_patch/delete/restore) chứ không ghi cho import, nên tiêu chí "events không đổi" kiểm chứng qua `updated 0` và count events bằng nhau (0=0) giữa hai lần commit.

**Decision**: bead `cng-s4ca.2` (bug cập nhật giả) đã có sẵn từ trước và chính là việc B1 sửa — đóng bead đó thay vì tạo bead mới. `supersededInBatch`/`validateImportRange` chấp nhận mảng có phần tử null (dòng invalid) — rộng hơn chữ ký minh họa trong design nhưng đúng ngữ nghĩa.

## B2 — Schedule settings and planning (pure) — 2026-12-07

Goal: ham thuan lap lich dong bo tu dong theo design 6.1/6.2 + object `auto` trong cau hinh dong bo.

Da lam:
- `ecusAutoSyncPlan.ts` moi: KPI_TIME_ZONE, localParts, dueRun (bang 4 luat), nextRunAt (quet tung phut, toi da 8 ngay),
  inventoryRange, diffInventory, planBackfillRanges, isLate. Khong new Date() trong rong, khong Date.now(), khong node-cron.
- `ecusAutoSyncState.ts` moi: type AutoSyncState + normalizeAutoSyncState (input la thu gi cung ra empty state;
  lateArrivals cat con 20, unresolved cat con 200) + emptyAutoSyncState + AUTO_SYNC_STATE_STORAGE_KEY.
- `ecusSyncConfig.ts`: them type EcusAutoSyncConfig + DEFAULT_ECUS_AUTO_SYNC + normalizeAutoSyncConfig;
  auto vao createDefault/normalize/merge/format. Merge patch mot truong giu cac truong con lai.
  workStart >= workEnd thi ca hai ve mac dinh. everyMinutes chi nhan 15/30/60/120.

Verify (chay luc 01:13):
- `pnpm exec vitest run tests/server-v4/ecusAutoSyncPlan.test.js tests/server-v4/ecusAutoSyncState.test.js tests/server-v4/ecusSyncConfigRequestTimeout.test.js --environment node --maxWorkers=2` -> 86 passed (33 plan + 9 state + 44 config), 0 fail.
- `pnpm run typecheck:server-v4` -> exit 0.
- eslint 6 file da sua -> exit 0.
- `pnpm test:safe:server` -> PASS, 174 file pass 0 fail, 1971 test pass 0 fail 1 skip, 66.4s, log .tmp/test-runs/20261207-011353-server.

Quyet dinh ky thuat tu chon (ghi nho cho B3-B5):
- diffInventory so MST sau khi trim, KHONG normalizeMst (giu nguyen van so trung chinh xac nhu include/exclude da normalize tu truoc);
  so to khai luon qua normalizeDeclarationNumber truoc khi so voi `known`.
- nextRunAt tra chuoi dang `yyyy-mm-ddThh:mm+07:00` (khong giay) dung nhu bang design.
- Ngay trong dueRun/nextRunAt tinh theo Asia/Ho_Chi_Minh qua Intl, khong thu vien.
- inventoryRange: tru dung inventoryMonths thang tu thang cua hom nay, lay ngay dau thang do (theo dung van ban design).

Bead: cng-s4ca.7 (da dong). Commit: xem git log.

## B3 xong (2026-12-07)

Inventory query + bridge function (design 6.3). ECUS_INVENTORY_QUERY copy nguyen van cau SELECT da kiem chung tren ECUS that (13 thang, 36.463 dong, 0,16 s): mot dbo., mot WITH (NOLOCK), khong dau cham phay, khong tu khoa ghi. fetchDeclarationInventory dat ben canh fetchDeclarations trong bridgeService: cung cach dung connection, pool, timeout, input from/to qua normalizeRangeDate, mot request.query duy nhat, tra recordset. Runner ecusCoDiscrepancyRunner co them fetchInventory(range) nap cau hinh giong fetch. Khong viet gi vao ECUS.

Verify da chay:
- pnpm exec vitest run tests/server-v4/ecusInventoryQuery.test.js: 6/6 pass (4 ca query text + fake pool + cau loi chua cau hinh)
- pnpm run typecheck:server-v4: exit 0
- eslint 5 file da sua: exit 0
- pnpm test:safe:server: PASS, file 175 pass 0 fail, test 1977 pass 0 fail 1 skip, 60,9 s, log .tmp/test-runs/20261207-012422-server

## B4 xong (2026-12-07)

State store, lock va danh dau ve muon (design 6.4). postgresEcusAutoSyncStore.ts moi: readState/writeState qua config_documents key ecus_auto_sync_state_v1; withRunLock dung mot pooled client voi pg_try_advisory_lock(hashtext('kpi_ecus_auto_sync')), unlock trong finally, release client moi truong hop; readKnownNumbers lay declaration_no tu moc from - 31 ngay (ke ca xoa mem, ke ca declared_at NULL) cong so trich tu declaration_events delete.hard (decl-10859201766 va decl-10859201766_a deu cho 10859201766); markLateArrivals chay dung mot cau cua design 6.4, tham so theo thu tu since, grace, trackingSince. Stop-if da kiem: id trong postgresDeclarationsStore dung dang decl- + key, khong vi pham. Module chua duoc noi vao dau (B5 se dung).

Verify da chay:
- pnpm exec vitest run tests/server-v4/postgresEcusAutoSyncStore.test.js: 7/7 pass
- pnpm run typecheck:server-v4: exit 0
- eslint 2 file: exit 0
- Nghiem thu phase f design 8.2 bang node .cutover/accept-b4-late-marking.mjs: PASS ALL 7/7. Hai dong test da dan vao so:

  row107: declaration_no 99900000107, declared 2026-10-15, created 2026-10-20 10:00 (trong han) -> marked false
  row108: declaration_no 99900000108, declared 2026-10-15, created 2026-12-05 10:00 (qua han 3/11) -> marked true

  Cau lenh con danh dau dung 5 to khai co san trong stack thu ve muon thang 2026-09 (bang chung cau chay dung tren du lieu that). Don dep: xoa 2 dong test, reset late_arrival_at ve NULL cho 5 dong that (cot moi them nen truoc do trong rong), kiem tra sau don: 0 dong marked, 0 dong test con lai.

## B5 prenote (2026-12-07, CHUA BAT DAU — chi moi doc task)

Goal: service + ticker + routes dong bo tu dong (design 6.5, 6.6). Difficulty HIGH — mot trong bon task kho nhat.
Done when: tren stack thu GET /api/v4/declarations/sync/status tra enabled: false, health: 'off' voi ca admin lan khach (dan ca hai). Verify: cac file test; typecheck; lint; test:safe:server.
Files: moi server-v4/src/modules/declarations/ecusAutoSyncService.ts + ecusAutoSyncRoutes.ts; sua declarationsImportJobService.ts (createCommitJobAndWait), declarationsRoutes.ts, build-v4-app.ts (start ticker trong PostgreSQL mode tru khi KPI_ECUS_AUTO_SYNC=off; stop trong dispose). KHONG sua .cutover/start-api.ps1. Tests: tests/server-v4/ecusAutoSyncService.test.js, ecusAutoSyncRoutes.test.js, test job service.
Tests theo task: bang service cua design 6.5; route tests cuoi 6.6; ticker voi fake timers: dueRun none -> khong gi; due run -> run goi mot lan; tick giua luc dang chay -> bo qua; stop() -> khong tick nua; KPI_ECUS_AUTO_SYNC=off -> khong start.
Luat thep: KHONG bao gio chay that vao ECUS — moi truy cap ECUS la fake runner. Khong dung node-cron. Khong de mot luot chay loi lam sap server hay dung lich. Toan bo logic thoi gian da co trong ham thuan B2 (dueRun/nextRunAt/inventoryRange/diffInventory/planBackfillRanges/isLate) — service chi ghep cac buoc.
Da co san tu B2-B4: ecusAutoSyncPlan.ts (KPI_TIME_ZONE, dueRun, nextRunAt, inventoryRange, diffInventory, planBackfillRanges, isLate); ecusAutoSyncState.ts (AutoSyncState, emptyAutoSyncState, normalizeAutoSyncState, AUTO_SYNC_STATE_STORAGE_KEY); config auto trong ecusSyncConfig.ts; ECUS_INVENTORY_QUERY + runner.fetchInventory (B3); PostgresEcusAutoSyncStore (readState/writeState/withRunLock/readKnownNumbers/markLateArrivals) (B4).
Buoc tiep: doc design 6.5 + 6.6 nguyen van (trich ra file UTF-8 nhu thuong le), doc declarationsImportJobService.ts hien co, roi viet test truoc theo TDD.

Tien do tong: A1 c60b2be, A2 f653185, A3 dab7895, A4 77e6929, B1 447eb0f, B2 3347547, B3 c43098a, B4 6853a1a — tat ca da commit, cay ma sach. Con lai theo Order: B5, roi nhom C (trinh duyet), roi D1. D2/D3 khong phai viec cua model nay.

## B5 — service + ticker + routes dong bo ECUS tu dong (xong 2026-12-07)

**Muc tieu**: bo may chay ngam doc ECUS theo lich va nhap to khai khong can ai bam tay, cong voi
dong ho bam gio va cua API `/api/v4/declarations/sync` (design 6.5 va 6.6).

**Da lam**
- `declarationsImportJobService.ts`: them `createCommitJobAndWait` — dung job commit roi chay
  ngay trong tien trinh, cho xong va doc lai trang thai job (tai dung nguyen `buildCommitJobRecord`
  va `runCommitJob`, khong doi loi di cu cua `createCommitJob` / worker).
- `ecusAutoSyncService.ts` (moi): service ghep cac manh B2-B4 — `planInputs`/`decidePlan`/`dueRun`
  (logic thoi gian thuan), `PostgresEcusAutoSyncStore` (state, khoa chay, so da biet, danh dau ve
  muon), runner ECUS, `createCommitJobAndWait`. Mot luot `run`: khoa chay (409 neu ban), quet kho
  truoc de biet "unresolved", keo inventory ECUS, quyet dinh defer/backfill theo bang 6.2, commit
  tung thang trong cua so, danh dau ve muon theo cau lenh nguyen van cua design 6.4, ghi nhat ky
  vao state. Mot luot loi KHONG bao gio lam sap server hay dung lich: moi loi duoc bat, tang
  `consecutiveFailures`, ghi `lastError`, lich tiep tuc.
- Ticker `startEcusAutoSyncTicker`: timer unref, tick mac dinh 60s, goi `scanLate` ngay ca khi
  `enabled=false` (sau 30 phut — hanh vi dung thiet ke 6.5, da ghi quyet dinh o duoi).
- `ecusAutoSyncRoutes.ts` (moi): 4 route theo nguyen van design 6.6 — GET /status (cong khai
  phan nen, truong rieng tu chi khi co quyen ECUS), POST /run (actor giong ecus-commit, 202
  khong cho, 409 `sync_busy` voi cau nguyen van "Dang co mot luot dong bo chay. Cho luot nay
  xong roi thu lai."), GET /inbox, POST /inbox/ack.
- Wiring: `declarationsRoutes.ts` tao service khi co `postgresMode + pool + autoSyncServiceOut`;
  `build-v4-app.ts` khoi dong ticker sau vong lap module, dispose ticker cung app. Kieu pool mo
  rong them `connect` (khoa chay can client rieng); nguon cung duy nhat la pg Pool that nen khong
  ai vo.

**Kiem chung (dan nguyen van ket qua lenh Verify)**
- `pnpm exec vitest run tests/server-v4/ecusAutoSyncService.test.js tests/server-v4/ecusAutoSyncRoutes.test.js tests/server-v4/declarationsImportJobStepProgress.test.js` — Test Files 3 passed (3), Tests 51 passed (51).
- `pnpm run typecheck:server-v4` — exit 0.
- `pnpm exec eslint <8 file cua B5>` — exit 0.
- `pnpm test:safe:server` — PASS | file 178 pass, 0 fail | test 2030 pass, 0 fail, 1 skip | 61.4 s.
- Nghiem thu stack test (`node .cutover/accept-b5-autosync-status.mjs`) — PASS ALL 10/10:
  - guest: `{"ok":true,"supported":true,"enabled":false,"running":false,"health":"off","lastSuccessAt":"","lastAttemptAt":"","nextRunAt":null}` — khong co `lastError`.
  - admin: cung `enabled:false, health:"off"`, them `lastError`, `consecutiveFailures`, `lastInventory`, `unresolved:[]`, `lateArrivals:[]`.
  - Khong tao du lieu nao (chi doc), khong goi ECUS that, khong bat cong tac dong bo.

**Quyet dinh tu chon**
- `scanLate` chay sau 30 phut ke ca khi `enabled=false`: dung thiet ke 6.5 (chu ky quet muon doc
  lap voi cong tac bat/tat). No chi danh dau `late_arrival_at` trong DB minh va ghi state, khong
  goi ECUS. Da dong gop them 5 to khai that trong stack thu duoc danh dau muon tu B4 — dung luat.
- Ticker chay trong stack thu nhung `enabled` mac dinh false nen khong bao gio goi ECUS that;
  vong tick chi doc config+state moi 60s.
- `autoSyncServiceOut` la tham so tuy chon de route-test mount khong can app day du.

**Bead**: cng-s4ca.10 (B5) va cng-s4ca.1 (bug goc "v4 khong co bo lap lich dong bo ECUS tu dong"
— chinh la thu B5 lam nen) dong cung luc.

## C1 — explainKPI ham thuan boc tach diem (xong 2026-12-07)

**Muc tieu**: ham thuan `explainKPI(row, rules)` tra `{ total, parts }` — boc tach diem KPI cua
mot to khai thanh tung phan (goc nhom / muc hang / giay phep / C-O) phuc vu tab "Diem KPI" cua
panel chi tiet (design 7.5).

**Da lam**
- `packages/domain/src/kpiExplain.js` (moi): lap lai dung cac buoc cua computeKPI bang chinh cac
  helper cua no. `total` la computeKPI(row, rules), khong bao gio cong lai. `parts` giu do chinh
  xac day du (khong lam tron) de tong parts lam tron 1 chu so luon bang total — dung invariant
  cua design. Phan 0 diem bi loai; thu tu khoa base, items, licenses, co.
- `reportingKpiComputation.js`: chi THEM tu khoa `export` cho 4 helper co san
  (resolveLicenseSource, computeGroupItemPoints, detectGroup, hasCOFlag) — khong dong vao than
  ham, khong doi ket qua computeKPI voi bat ky dau vao nao (12/12 test cu van xanh).
  file .d.ts cap nhat dong bo 4 chu ky.
- `kpiExplain.d.ts` (moi), `index.js` them mot dong re-export (dung vi tri alphabet).
- `detail` la object co cau truc ({groupKey} / {items} / {counted, kind} / {lines}) de C4 tu
  dinh dang ngoac don kieu mockup ("Muc hang (25 muc)", "Giay phep (N ma duoc tinh)").

**Quyet dinh tu chon**
- Khong refactor than computeKPI: vong loai tru giay phep (~10 dong) duoc lap lai trong
  kpiExplain bang cac helper export, thay vi tach than cua computeKPI thanh ham moi — rui ro
  thay doi hanh vi bang khong, va design cho phep dung cach nay ("repeats the steps using the
  helpers that file exports").
- `norm` (trim+hoa, 3 dong thuan ky thuat) nhan ban cuc bo thay vi export — ten qua chung se dam
  nhau trong index.js star-export. Da kiem: khong ten nao moi bi trung trong packages/domain.
- detectGroup chay hai lan moi explain (mot trong computeKPI, mot trong phan parts) nen ma khong
  khop nhom se console.warn hai lan — chi la canh bao dev, khong anh huong dung dan.

**Kiem chung (dan nguyen van ket qua lenh Verify)**
- `pnpm exec vitest run tests/kpiExplain.test.js` — Test Files 1 passed (1), Tests 12 passed (12).
- `pnpm exec vitest run tests/reportingKpiComputation.test.js` — Tests 12 passed (12).
- `pnpm run typecheck:frontend` — exit 0. `pnpm run typecheck:server-v4` — exit 0.
- `pnpm exec eslint packages/domain/src/kpiExplain.js reportingKpiComputation.js index.js tests/kpiExplain.test.js` — exit 0.
- `pnpm test:safe:all` — PASS | 8 lo | file 677 pass, 0 fail (677) | test 6847 pass, 0 fail, 1 skip (6848) | 386.2 s.

**Bead**: cng-s4ca.11.

## C2 — API client, URL state, copy, page hook (xong 2026-12-07)

**Muc tieu**: nen tang trinh duyet cho trang To khai — client API, trang thai URL, file cau
chu, hook tai trang (design 7.2/7.8, R3.5/R1.1).

**Da lam** (tat ca moi trong `src/components/declarations/`)
- `model/urlState.js`: doc/ghi 16 tham so managed; mac dinh khong ghi (range month, sort
  date_desc, page 1, size 50, dtab info); giu nguyen tham so ngoai; legacy noStaff/noTeam/
  needsReconcile gop vao flags roi xoa khoi URL; cham filter reset page 1 (tru khi patch tu
  chi page); month validate ddung mm 01-12 (server tu choi 2026-13, client chan truoc).
- `declarationsApi.js`: createDeclarationsApi({request}) — getPage map size->pageSize va chi
  gui tham so khac mac dinh; getDetail/bulk/patchLicenses/review/unreview/deleteRows(soft
  +reason)/restoreRows/getSyncStatus/runSync. requestV4Json khong ho tro abort nen getPage
  nhan signal va boc fetchFn gan signal vao init (khong sua file ngoai pham vi).
- `declarationsCopy.js`: toan bo cau chu design 7.8 nguyen van, placeholder doi {m} thanh <m>
  cho mot co che fillCopy duy nhat (mau pointSlipsCopy).
- `model/rowView.js`: view-model thuan — formatDeclDate dd/mm/yyyy (timestamp chi lay phan
  ngay), badges theo thu tu copy (reviewed/late/stale/duplicate/deleted), coLabel so dong
  hoac gach ngang, licenseCount theo license_count that (licenseSourceCodes la ma quy tac,
  khong phai so giay phep — fallback khi count thieu).
- `useDeclarationsPage.js`: mot request moi lan state doi; debounce 300ms CHI khi rieng q doi
  (so key khong-q); abort request bi thay the (AbortController) + seq guard bo ket qua ve tre;
  AbortError khong thanh loi; giu data cu khi dang tai; reload(); refreshToken doi tai lai;
  popstate doc lai URL; legacy cleanup mot lan luc mount. StrictMode double-effect tu vo hai
  nho cleanup clear timer + abort truoc khi lan chay hai len lich.

**Quyet dinh tu chon**
- requestV4Json khong sua: boc fetchFn trong client, dung dung tinh than khong mo rong pham vi.
- badge stale theo licenseReconcileState==='stale', khong phai co rieng.
- licenseCount uu tien license_count cua to khai (so that) — test ban dau viet ky vong sai ban
  chat (dem ma quy tac), da sua test cho dung du lieu.

**Kiem chung (dan nguyen van ket qua lenh Verify)**
- `pnpm exec vitest run tests/declarationsUrlState.test.js` — Tests 18 passed (18).
- `pnpm exec vitest run tests/declarationsApi.test.js` — Tests 12 passed (12).
- `pnpm exec vitest run tests/declarationsRowView.test.js` — Tests 16 passed (16).
- `pnpm exec vitest run tests/useDeclarationsPage.test.jsx` — Tests 16 passed (16). Tong 62/62.
- `pnpm run typecheck:frontend` — exit 0.
- `pnpm lint` — exit 0 (23 warnings co san cua repo, 0 errors).

**Note "Before C2"**: anh baseline `.tmp/declarations-baseline/before-list-1440.png` va
`before-list-390.png` co san — reuse theo dung note trong tasks.md.

**Bead**: cng-s4ca.12.

## C3 — Danh sach to khai moi: dai so, thanh cong cu, bang (xong 2026-12-07)

**Muc tieu**: dung bang danh sach to khai that len tab Danh sach (design 7.1/7.3, R1.3/R2/R3.1-3.4/R4/R7.1).

**Da lam** (moi trong `src/components/declarations/`)
- `DeclNumbersStrip.jsx`: stepper thang + 6 con so tren cung mot dong (Tong la text; 5 so loc la
  nut toggle aria-pressed voi accessible name "Loc: <nhan>"; so 0 la text thuong). Layout INLINE
  theo mockup (so dam 16px nam ngang canh nhan nho, vach chia border-left) — ban dau viet theo kieu
  dung doc cua SlipNumbersStrip, chup anh 390px thay vo layout (~350px chieu cao), da sua lai cho
  khop mockup: strip gon ~80px o 390, mot dong o 768/1024/1440.
- `DeclToolbar.jsx`: SearchField (mau SlipToolbar) + 4 select Nhan vien/To/Loai hinh/Nhap-Xuat;
  option dau "<ten>: Tat ca". Copy SEARCH khong co khoa aria nen label lay tu placeholder.
- `DeclTable.jsx`: bang 12 cot theo mockup (checkbox, Ngay, So to khai, Cong ty+MST, Loai hinh,
  Muc hang, Giay phep, C/O, Nhan vien+To, Dai ly, Diem, Trang thai badges); sort aria-sort tren
  3 cot; skeleton 8 dong khi tai, khong bao gio hien empty som; hai empty state dung copy voi nut
  Xem thang truoc / Nhap du lieu; khach khong co cot checkbox; responsive bang lop CSS design 7.3
  (only-narrow, c-company, c-type, c-items, c-lic, c-co, c-agency) — cty lap lai o subline hep
  la co chu dich.
- `DeclarationsListTab.jsx`: noi useDeclarationsPage + 3 phan tren; click hang ghi decl len URL
  (panel o C4); giu rows cu lam mo khi tai lai.
- `ImportWorkspacePage.tsx`: tab list render DeclarationsListTab (props access/refreshToken/
  canOpenImport/onOpenImport) thay ImportListTab — ImportListTab cu VAN TON TAI, C9 moi go.
  `tests/importWorkspace.page.test.tsx`: doi seam mock sang component moi.
  `tests/dataImporter.preview.test.jsx`: repoint render seam sang ImportListTab (xem muc quyet dinh).

**Quyet dinh tu chon**
- Checkbox hien khi access.canEditRows===true (admin/staff quan tri), khong phai bat ky ai dang nhap.
- C3 toolbar CHI search + 4 select: presets/export thuoc C8, dong sync thuoc C7, bulk bar C6 —
  khong lam vuot pham vi.
- Strip inline theo mockup thay vi vertical cua SlipNumbersStrip: mockup la dich den giao dien.
- `tests/dataImporter.preview.test.jsx` (8 test hoi quy cua list CU): hook pre-commit do vi test
  render `DataImporter` -> `ImportWorkspacePage` -> gio thay list moi. Spec khong noi gi ve test
  chuyen tiep; C9 moi duoc go file cu. Quyet dinh: REPOINT 8 cho render tu `<DataImporter>` sang
  `<ImportListTab legacyProps={...} refreshToken={0} canOpenImport onOpenImport>` — render truc tiep
  component cu (van ton tai), dung nguyen tac workspace cu truyen legacyProps xuong nguyen ven.
  Moi assertion trong test giu nguyen khong doi -> gia tri hoi quy bao toan tron ven toi C9.
  Ket qua: 8/8 xanh. Day la hoi quy do chinh C3 gay ra nen sua la nghia vu cua task (luat 6:
  test do sau khi sua — regression thi sua), khong phai xoa/bo test.

**Kiem chung (dan nguyen van ket qua lenh Verify)**
- `pnpm exec vitest run` 7 file (declarationsTable, declarationsListTab, importWorkspace.page, useDeclarationsPage, urlState, api, rowView) — Tests 108 passed (108), 0 do.
- `pnpm run typecheck:frontend` — exit 0.
- `pnpm exec eslint src/components/declarations/ src/components/importWorkspace/ImportWorkspacePage.tsx` — exit 0.
- Anh chup `.tmp/c3-list/` (script `.cutover/shoot-c3-list.mjs`, month=2026-11 co 370 to that):
  1440/1024/768/390 x sang+toi DA MO RA XEM va so voi mockup — khop cau truc; khong scroll ngang
  trang o bat ky width nao (scrollW==clientW); hien thi dau tien trong tab o 1440x900:
  **rowTopInTab=145px (<= 220px) ca hai theme**; 0 loi console; 0 request loi; khach: khong 401/403,
  khong checkbox. Review protocol muc 11: grep gates sach (khong transition-all/palette tho/
  outline-none/ellipsis copy); motion chi transition-colors; tokens ds-* xuyen suot.

**Bead**: cng-s4ca.13.

## C4 — Panel chi tiet to khai: thong tin, sua, lich su (xong 2026-12-07)

**Muc tieu**: khung chi tiet 480px ben phai theo design 7.4 — xem thong tin, sua nhan vien/to/
dai ly/giay phep, lich su thay doi, cac nut ra soat/xoa/khoi phuc (R5.1-5.3, R5.5, R5.6, R7).

**Da lam** (moi trong `src/components/declarations/`)
- `DeclDetailPanel.jsx`: Radix Dialog drawer phai theo mau SlipDetailPanel; mo theo tham so URL
  `decl`, tai GET /detail khi mo va sau moi lenh ghi; danh muc nhan vien/to/dai ly nap LUOI mot
  lan khi form hien (teamRosterApi.getOverview + hqAgencyCatalogApi.list); toast chi sau khi may
  chu tra loi; panel khong dong sau ghi — form dong bo lai theo du lieu moi. Luu form tach dung
  hai duong: nhan vien/to/dai ly -> POST /bulk mot key; so giay phep -> PATCH. Loi 409/loi khac
  giu nguyen form va hien "Khong luu duoc: <ly do>". Tinh trang khoa (da ra soat, khong phai
  quan tri) thay form bang cau SAVE.locked; khach khong thay form; hang da xoa hien nut Khoi phuc.
- `DeclEditForm.jsx`: 3 select + input so giay phep, dirty-tracking TUNG TRUONG (chi truong thay
  doi moi gui di); nut Luu thay doi tat khi khong co gi thay doi; Hoan tac tra ve gia tri server.
- `DeclHistoryTab.jsx`: su kien moi nhat truoc; cau rong/guest theo eventsHidden cua server.
- `dialogs/ConfirmDeleteDialog.jsx`: xac nhan xoa voi ly do tuy chon, theo mau RejectDialog.
- `DeclarationsListTab.jsx`: render panel khi url.decl; closePanel xoa decl khoi URL va tra focus
  ve dung hang qua [data-decl-key] + requestAnimationFrame; onChanged = reload danh sach.
- `DeclTable.jsx`: them data-decl-key tren hang (phuc vu tra focus).
- `declarationsCopy.js`: them PANEL.deleteOne/licenseCount/excludedTitle (nguyen van mockup).

**Quyet dinh da chon** (chi tiet .cutover/c4-plan.tmp.md)
- KHONG nut doi chieu trong C4: ReconcileDialog thuoc task thanh xu ly hang loat sau; hien trang
  thai doi chieu chi doc bang loi (RECONCILE.*).
- Nut ra soat trong panel dung cau BULK.review/unreview (cung mot cau nguyen van 7.8).
- Tab "Diem KPI" la C5 — C4 chi co Thong tin va Lich su.
- Fixture test guest su dung eventsHidden: true dung hop dong server (server an su kien voi khach).

**Kiem chung** (dong cuoi moi lenh)
- `pnpm exec vitest run tests/declarationsDetailPanel.test.jsx`: `Tests 13 passed (13)`.
- Hoi quy `declarationsListTab + declTable + importWorkspace.page + importWorkspace.listTab`:
  `Tests 42 passed (42)` va `Tests 25 passed (25)`.
- `pnpm run typecheck:frontend`: exit 0.
- `pnpm exec eslint src/components/declarations/ tests/declarationsDetailPanel.test.jsx`: sach.
- Review protocol `node .cutover/shoot-c4-panel.mjs`: `RESULT PASS ALL` — panel mo 4 width x
  sang/toi, rong 480px (390px tren mobile), URL co decl, khong scroll ngang, Escape dong + xoa
  decl khoi URL, khong loi console/request; guest mo panel khong thay form (0 select), khong
  401/403. Da MO ANH so voi mockup.html: 1440 sang/toi khop bo cuc panel; 390 full width dung
  thiet ke; tab Lich su hien su kien that moi nhat truoc; guest chi doc.

## C5 — Panel tab Điểm KPI (XONG)

- Test tests/declarationsKpiTab.test.jsx: 7/7 XANH; test panel bổ sung 2 case tab KPI trong declarationsDetailPanel.test.jsx → gộp 22/22 xanh. typecheck:frontend exit 0, eslint sạch.
- Component src/components/declarations/DeclKpiTab.jsx + wiring tab thứ 2 trong DeclDetailPanel.jsx.
- Bug tự gây từ C4 đã sửa trong task này: activeTab whitelist cứng 2 tab (info/history) nên dtab=kpi sập về info — sửa thành whitelist 3 tab + test hồi quy.
- Quyết định kỹ thuật:
  - computeKPI/explainKPI đọc loaiHinh/num_items trong khi detail payload canonical dùng customs_type_code/item_count → component map một lần trong kpiInputRow().
  - Rules resolve theo ngày của dòng: resolveRulesForRow(row, timeline=loadRuleTimeline(), fallback=loadRules(), today=vietnamYmd) — đúng mẫu useDataImporterResultsController.js; prop rules override cho test.
  - isGuest suy từ detail.eventsHidden === true (server-authoritative).
  - Link phiếu điểm anchor thường ?tab=adjustments&month=..&slip=..; nút Thêm ?tab=adjustments&new=1&ref=encodeURIComponent(so_tk_full || so_tk). Phía SlipFormPanel digits-normalize ref nên hợp đồng an toàn cả hai dạng.
  - Nhãn trạng thái phiếu tái dùng pointSlipsCopy.NAMES, fallback chuỗi thô. Điểm vi-VN 1 chữ số thập phân; phiếu có dấu +/−.
- Review protocol: .cutover/shoot-c5-kpi-tab.mjs RESULT PASS ALL — heading/ruleset/slips/add-link đủ ở 1440+390 x sáng+tối; khách thấy điểm nhưng không nút Thêm, không 401/403; không lỗi console/request. Ảnh .tmp/c5-kpi/*.png đã mở so mockup: khớp.
- QUAN SÁT ngoài phạm vi (ghi backlog): khách xem KPI tính theo bộ quy tắc mặc định built-in (trùng tên "Rule v2" tình cờ) thay vì rule thật trên server → cùng tờ khai user thấy 2,5 khách thấy 1,7. Không phải bug C5: component dùng đúng chung đường đọc rules với toàn app (loadRuleTimeline/loadRules/rulesForRow); đây là hành vi hydration rules cho khách của hệ thống. Cần quyết: rules có nên public cho viewer không.

## C6 — Bulk bar và dialogs (XONG)

- Test tests/declarationsBulk.test.jsx: 14/14 XANH; hồi quy gộp 5 file (bulk+listTab+detailPanel+kpiTab+table) 71/71 xanh. typecheck:frontend exit 0, eslint các file đụng sạch.
- Component mới: src/components/declarations/DeclBulkBar.jsx, dialogs/AssignDialog.jsx (một component hai mode staff/agency), dialogs/ReconcileDialog.jsx (tái cấu trúc flow đối chiếu cũ từ dataImporter/reconcile, phạm vi keys thay khoảng ngày). Wiring trong DeclarationsListTab.jsx: bar giữa toolbar và bảng, keys=[...selection], onDone xoá lựa chọn + reload.
- API/copy mở rộng: declarationsApi.getKeys(urlState) → GET /page keysOnly=1 đúng bộ lọc hiện tại; licenseReconcileApi thêm keys vào preview/apply; reconcileCopy.keysLine; declarationsCopy bổ sung ASSIGN.titleAgency/staffLabel/agencyLabel/cancel/confirm.
- Quyết định kỹ thuật:
  - Câu kết quả gán dựng từ bộ đếm server POST /bulk: luôn có phần đã gán; thêm phần giữ nguyên khi unchanged+skippedReviewed>0; thêm phần lỗi — server chỉ liệt tối đa 20 lỗi nên tổng lỗi suy ra số học (count - changed - unchanged - locked).
  - Review/unreview toast dùng answer.updated từ DeclarationsAlertsService.
  - Tổng >500: thay nút chọn tất cả bằng câu giới hạn BULK.limit (R6.2); không chọn vượt trang.
  - Roster/đại lý nạp lười trong AssignDialog khi mở (teamRosterApi.getOverview, hqAgencyCatalogApi.list); lỗi nạp → danh sách rỗng, dialog vẫn dùng được.
  - Dialog giữ lỗi submit trong role=alert và không đóng (ném lỗi ngược từ onSubmit); lỗi action trực tiếp (review/unreview/selectAll) qua toast.error.
  - Reconcile 409 preview_stale: hiện câu máy chủ, tự xem trước lại, vẫn mở — y hệt flow cũ.
- Bug trong quá trình nghiệm thu (không phải bug app): selector script chụp button:has-text("Gán nhân viên") khớp nhầm nút metric "chưa gán nhân viên" của dải số (substring, case-insensitive, nằm trước trong DOM) nên click thật không mở dialog. Probe chứng minh app đúng: click synthetic mở dialog ngon, click thật nút Xoá mở dialog ngon. Sửa script sang text-is chính xác.
- Review protocol: .cutover/shoot-c6-bulk.mjs RESULT PASS ALL — bar đếm/chọn-tất-cả/đủ hành động ở 1440+390 x sáng+tối; dialog gán mở đúng tiêu đề/nút Bỏ gán/chú thích tổ; khách không checkbox không bar; không lỗi console/request. Ảnh .tmp/c6-bulk/*.png đã mở so mockup: khớp, mobile xuống dòng gọn.


## 2026-12-08 — C7 lát 1: SyncStatusLine + useSyncStatus

- Mới: src/components/declarations/SyncStatusLine.jsx, useSyncStatus.js; wiring vào DeclarationsListTab giữa strip và toolbar (đúng mockup).
- Copy SYNC đã có sẵn từ C2 — không cần thêm.
- Hook: poll 60s khi visible; sau 202 poll 5s tới khi running=false rồi onFinished (reload list) + bắn event kpi:declarations-sync-changed cho lát 3.
- Nút Đồng bộ ngay: chỉ khi access.canSyncEcus; disabled khi running; ẩn khi unsupported; 409 → toast câu bận (err.message từ server).
- tests/declarationsSyncStatus.test.jsx: 13/13 xanh; hồi quy 66/66 xanh (5 file); typecheck+lint exit 0.
- Còn lại của C7: lát 2 form settings (9 trường auto theo 6.1), lát 3 useSyncInbox + NotificationCenter — xem .cutover/c7-plan.md.


## 2026-12-08 — C7 lát 3: useSyncInbox + NotificationCenter

- Mới: src/components/declarations/useSyncInbox.js — cùng nhịp usePointSlipInbox (chỉ khi đăng nhập, mount + 60s visible + event kpi:declarations-sync-changed); ack(kind) POST rồi ẩn item cùng kind khỏi state.
- declarationsApi: thêm getSyncInbox/ackSyncInbox; copy SYNC_BELL trong declarationsCopy.
- NotificationCenter: badgeCount += syncCount; block "Đồng bộ tờ khai" (data-testid sync-bell-block) — mỗi item text + link theo kind (late_arrivals → ?tab=import&importTab=list&range=all&flags=late; sync_failed → ?tab=import&importTab=settings) + nút "Đã xem" gọi ack.
- Bài học test: tests/notificationCenter.test.jsx có 2 describe ANH EM (không lồng nhau), mỗi describe một beforeEach riêng — state mock phải reset ở cả hai, nếu không rò rỉ giữa các test (đã sửa).
- tests/useSyncInbox.test.jsx 6/6; notificationCenter 12/12; hồi quy 57/57; typecheck+lint exit 0.
- Quyết định: review protocol (chụp ảnh so mockup) làm MỘT LẦN khi C7 hoàn chỉnh cả 3 lát, vì status line + chuông + form cùng nằm trong một màn hình liền mạch.
- Còn lại của C7: lát 2 form settings (9 trường auto theo 6.1) — lát lớn nhất, xem .cutover/c7-plan.md.


## 2026-12-08 — C7 khép session: lát 1+3 commit, lát 2 sẵn sàng thực thi

- Commit `5ac1115` — C7 lát 3 (useSyncInbox + NotificationCenter). HEAD hiện tại.
- Review protocol lát 1: script `.cutover/shoot-c7-statusline.mjs` PASS 11/11 — ảnh `.tmp/c7-statusline/`: vị trí đúng mockup (giữa dải số và toolbar), trạng thái off thật của stack thử, dark/mobile 390 xuống dòng gọn, không overflow, không lỗi console.
- HOÃN review ảnh block chuông có lý do: stack thử không có item inbox thật (sync off, không bao giờ chạy); tạo item thật đòi chạy sync tay 2 lần — rủi ro chạm ECUS thật không kiểm soát được vì không xác minh nổi cấu hình bridge trong stack thử trỏ đâu. Thay vào đó: 12/12 test component của chuông đã kiểm render block với items + link + nút Đã xem; CSS kế thừa nguyên block phiếu điểm cộng trừ. Session lát 2 cân nhắc chụp nếu tìm được cách seed an toàn qua DB.
- Lát 2 (form cài đặt lịch): khảo sát HOÀN TẤT, kế hoạch thực thi chi tiết ở `.cutover/c7-plan.md` mục cuối — file thật, type thiếu, bảng validation 6.1, test phải cập nhật, cạm bẫy. Session sau thực thi ngay không cần khảo sát lại.

## C7 lát 2 — form cài đặt lịch đồng bộ 9 trường (xong)

- Viết lại `EcusFilterScheduleForm.tsx`: bỏ trường lịch cũ (tần suất/cron/rangeDays), thay bằng 9 trường `auto` theo design 6.1/7.7 (Chạy mỗi, giờ làm việc, ngày trong tuần, lượt ban đêm, cửa sổ ngày/đêm, kiểm kê, về muộn). Giữ MST include/exclude và preferMonthFirst.
- Types: thêm `EcusAutoSyncConfig` + `auto?` trong `importWorkspaceTypes.ts`. Copy: khóa `autoXxx` mới trong `importWorkspaceCopy.settings.ts`; đổi nhãn switch thành "Tự động đồng bộ"; tên ngày là hằng trong form (copy deck chỉ chứa chuỗi).
- Save gửi `enabled` + `auto` (9 trường đã parse), `preservePassword: true`, KHÔNG gửi connection/schedulePreset/schedule/rangeDays/lateTrackingSince (merge server theo từng trường nên bỏ qua an toàn).
- Quyết định: bỏ trống cả 7 ngày trong tuần được phép (theo hợp đồng server: subset của 1..7). Bỏ khối mô tả cron chỉ đọc (lịch cũ không còn).
- Verify: 10/10 test form mới xanh (viết lại `tests/importWorkspace.settingsFilters.test.tsx` đỏ trước), 13/13 kèm copy test, hồi quy 46/46 vùng importWorkspace+chuông, typecheck+lint sạch. Review protocol: 31/31 PASS, đã xem ảnh 1440 sáng/tối + 390 — đúng mockup, dữ liệu thật điền sẵn.

## C8 — xuất Excel + bộ lọc đã lưu + menu Công cụ (2026-12-07)

- Xuất Excel: `src/components/declarations/exportDeclarations.js` — trang 200 theo sort hiện tại, total lấy từ trang đang hiển thị nên vượt 20.000 báo câu giới hạn ngay không tốn request; workbook 17 cột đúng design 7.7, file `to-khai-<from>-<to>.xlsx`; điểm KPI tính lại đúng cách của bảng (rulesForRow theo ngày tờ khai).
- Bộ lọc đã lưu: select trên `DeclToolbar.jsx`, hook `useFilterPresets` scope `declarations-list` có sẵn — query cất trừ page/decl/dtab; áp preset reset mọi filter key rồi khôi phục; xoá hai nhấp; lưu qua inline row (không dialog).
- Menu Công cụ: Hiện/Ẩn tờ khai đã xoá (toggle deleted=1), Tải lại danh sách.
- TDD: test đỏ trước (export không chạy được vì module chưa có, presets 8/8 fail) rồi xanh sau implement.
- Verify: `tests/declarationsExport.test.js` 9/9, `tests/declarationsPresets.test.jsx` 8/8, hồi quy 95/95 tám file vùng declarations + chuông; typecheck sạch; lint 0 lỗi (2 warning react-refresh do export hàm thuần cho test — cùng loại đã chấp nhận).
- Review protocol: `.cutover/shoot-c8-toolbar.mjs` — mọi check PASS (toolbar đủ 3 control mới, inline save row, mobile 390 không scroll ngang, không lỗi console); đã mở ảnh xem: đúng mockup, save row xuống dòng riêng khi toolbar dài (chấp nhận).
- Nghiệm thật end-to-end: `.cutover/accept-c8-export.mjs` RESULT PASS — bấm Xuất Excel trên stack thử, file `to-khai-2026-11-01-2026-11-30.xlsx` đủ 370/370 hàng, header 17 cột chính xác; sửa nhỏ sau nghiệm: cột Đối chiếu map stale→"Cần đối chiếu" thay vì chữ "none" thô.

## C9 — gỡ trang danh sách cũ (2026-12-07)

- Phân tích đồ thị import (`.cutover/c9-graph2.tmp.py` → `c9-analysis.json`): ImportListTab.tsx đã mồ côi hoàn toàn (không ai import); 7 file dataImporter còn sống vì wizard hải quan, dialog đối chiếu mới và các dialog nhập của trang khác dùng.
- Đã xoá 80 file nguồn (ImportListTab.tsx + 79 file dataImporter) và 77 file test của chúng; gỡ section copy `list` khỏi `importWorkspaceCopy.page.ts` (giữ `tabs.list` — nhãn điều hướng còn sống) và 10 key khỏi copy test; sửa điểm bám tab danh sách trong `importWorkspace.a11y.test.tsx` sang nút "Xuất Excel".
- Verify: test:safe PASS 386 file/3605 test; typecheck:frontend exit 0; lint 0 loi; build:safe PASS
- decl_rows_v1: không còn trong danh sách; các trang khác (demoMode, declMutationStore — lib chung) vẫn nhắc, đúng phạm vi spec cho phép.

**File giữ lại (7) — và ai giữ:**
- `src/components/dataImporter/dataImporterConfig.js` ← importWorkspace/importWizard/ExcelSourcePanel.tsx, importWorkspace/importWizard/excelImportParsing.ts
- `src/components/dataImporter/dataImporterFileCommit.js` ← importWorkspace/importWorkspaceApi.ts
- `src/components/dataImporter/dataImporterLicenseUtils.js` ← importWorkspace/importWizard/excelImportParsing.ts
- `src/components/dataImporter/dataImporterWorkbookParser.js` ← importWorkspace/importWizard/excelImportParsing.ts
- `src/components/dataImporter/reconcile/licenseReconcileApi.js` ← declarations/dialogs/ReconcileDialog.jsx
- `src/components/dataImporter/reconcile/reconcileCopy.js` ← declarations/dialogs/ReconcileDialog.jsx
- `src/components/dataImporter/workbookCellText.js` ← hq-agency-catalog/ImportAgenciesDialog.jsx, mst-periods/dialogs/ImportListDialog.jsx

**File đã xoá (nguồn):**
- `src/components/dataImporter/DataImporterAssignmentComboboxes.jsx`
- `src/components/dataImporter/DataImporterCardResults.jsx`
- `src/components/dataImporter/DataImporterColumnConfigDialog.jsx`
- `src/components/dataImporter/DataImporterDeclarationStatus.jsx`
- `src/components/dataImporter/DataImporterDeletedRowsDialog.jsx`
- `src/components/dataImporter/DataImporterDuplicateDiffDialog.jsx`
- `src/components/dataImporter/DataImporterDuplicateReviewDialog.jsx`
- `src/components/dataImporter/DataImporterDuplicateWorkflowControls.jsx`
- `src/components/dataImporter/DataImporterFilterPresetControls.jsx`
- `src/components/dataImporter/DataImporterGridToolbarControls.jsx`
- `src/components/dataImporter/DataImporterLastSyncSummaryCard.jsx`
- `src/components/dataImporter/DataImporterListControlsPanel.jsx`
- `src/components/dataImporter/DataImporterQueryFilterControls.jsx`
- `src/components/dataImporter/DataImporterResultsFooter.jsx`
- `src/components/dataImporter/DataImporterResultsPanel.jsx`
- `src/components/dataImporter/DataImporterSelectionActions.jsx`
- `src/components/dataImporter/DataImporterSummaryCards.jsx`
- `src/components/dataImporter/DataImporterTableBody.jsx`
- `src/components/dataImporter/DataImporterTableHeader.jsx`
- `src/components/dataImporter/DataImporterTableResults.jsx`
- `src/components/dataImporter/DataImporterUpdatedRowsBanner.jsx`
- `src/components/dataImporter/buildDataImporterSessionControllerResult.js`
- `src/components/dataImporter/dataImporterCoFilterSummary.js`
- `src/components/dataImporter/dataImporterContainerProps.js`
- `src/components/dataImporter/dataImporterDeclarationStatus.js`
- `src/components/dataImporter/dataImporterDeletedEntries.js`
- `src/components/dataImporter/dataImporterDialogProps.js`
- `src/components/dataImporter/dataImporterDuplicateDiffPreparation.js`
- `src/components/dataImporter/dataImporterDuplicateDiffUtils.js`
- `src/components/dataImporter/dataImporterDuplicateReviewUtils.js`
- `src/components/dataImporter/dataImporterDuplicateSummary.js`
- `src/components/dataImporter/dataImporterListProps.js`
- `src/components/dataImporter/dataImporterResponseErrors.js`
- `src/components/dataImporter/dataImporterResultsProps.js`
- `src/components/dataImporter/dataImporterRowUtils.js`
- `src/components/dataImporter/dataImporterSessionDerivedState.js`
- `src/components/dataImporter/dataImporterWorkbook.worker.js`
- `src/components/dataImporter/reconcile/ReconcileDialog.jsx`
- `src/components/dataImporter/reconcile/ReconcileStateBadge.jsx`
- `src/components/dataImporter/reconcile/reconcileState.js`
- `src/components/dataImporter/useDataImporterActionGuards.js`
- `src/components/dataImporter/useDataImporterAssignments.js`
- `src/components/dataImporter/useDataImporterBaselineSnapshot.js`
- `src/components/dataImporter/useDataImporterCoMismatches.js`
- `src/components/dataImporter/useDataImporterColumnConfig.jsx`
- `src/components/dataImporter/useDataImporterContainerProps.js`
- `src/components/dataImporter/useDataImporterContainerWidth.js`
- `src/components/dataImporter/useDataImporterDeletedRows.js`
- `src/components/dataImporter/useDataImporterDisplayPreferences.js`
- `src/components/dataImporter/useDataImporterDuplicateDiff.js`
- `src/components/dataImporter/useDataImporterDuplicateReview.js`
- `src/components/dataImporter/useDataImporterDuplicateWorkflow.js`
- `src/components/dataImporter/useDataImporterEditAccess.js`
- `src/components/dataImporter/useDataImporterFilterPresets.js`
- `src/components/dataImporter/useDataImporterImportPreview.js`
- `src/components/dataImporter/useDataImporterLayout.js`
- `src/components/dataImporter/useDataImporterLicenseSummary.js`
- `src/components/dataImporter/useDataImporterListPreferences.js`
- `src/components/dataImporter/useDataImporterListSnapshot.js`
- `src/components/dataImporter/useDataImporterOverview.js`
- `src/components/dataImporter/useDataImporterQueryFilters.js`
- `src/components/dataImporter/useDataImporterResultRows.js`
- `src/components/dataImporter/useDataImporterResultsController.js`
- `src/components/dataImporter/useDataImporterResultsSurface.jsx`
- `src/components/dataImporter/useDataImporterReviewActions.js`
- `src/components/dataImporter/useDataImporterRowEditing.js`
- `src/components/dataImporter/useDataImporterRowHistory.js`
- `src/components/dataImporter/useDataImporterRowMutations.js`
- `src/components/dataImporter/useDataImporterRowPresentation.js`
- `src/components/dataImporter/useDataImporterSavedEdits.js`
- `src/components/dataImporter/useDataImporterSavedHighlights.js`
- `src/components/dataImporter/useDataImporterSavedSession.js`
- `src/components/dataImporter/useDataImporterSelectionActions.js`
- `src/components/dataImporter/useDataImporterSelectionBulkActions.js`
- `src/components/dataImporter/useDataImporterSessionController.js`
- `src/components/dataImporter/useDataImporterSessionFilters.js`
- `src/components/dataImporter/useDataImporterSessionSyncBundle.js`
- `src/components/dataImporter/useDataImporterSyncStatusToast.js`
- `src/components/dataImporter/useDataImporterWorkflowSession.js`
- `src/components/importWorkspace/ImportListTab.tsx`

**Test đã xoá theo:**
- `tests/buildDataImporterSessionControllerResult.test.js`
- `tests/dataImporter.preview.test.jsx`
- `tests/dataImporterAssignmentComboboxes.test.jsx`
- `tests/dataImporterCardResults.test.jsx`
- `tests/dataImporterCoFilterSummary.test.js`
- `tests/dataImporterColumnConfigDialog.test.jsx`
- `tests/dataImporterContainerProps.test.js`
- `tests/dataImporterDeclarationStatus.test.jsx`
- `tests/dataImporterDeletedEntries.test.js`
- `tests/dataImporterDeletedRowsDialog.test.jsx`
- `tests/dataImporterDialogProps.test.js`
- `tests/dataImporterDuplicateDiffDialog.test.jsx`
- `tests/dataImporterDuplicateDiffPreparation.test.js`
- `tests/dataImporterDuplicateDiffUtils.test.js`
- `tests/dataImporterDuplicateReviewDialog.test.jsx`
- `tests/dataImporterDuplicateReviewUtils.test.js`
- `tests/dataImporterDuplicateSummary.test.js`
- `tests/dataImporterDuplicateWorkflowControls.test.jsx`
- `tests/dataImporterFilterPresetControls.test.jsx`
- `tests/dataImporterGridToolbarControls.test.jsx`
- `tests/dataImporterLastSyncSummaryCard.test.jsx`
- `tests/dataImporterListControlsPanel.test.jsx`
- `tests/dataImporterListProps.test.js`
- `tests/dataImporterQueryFilterControls.test.jsx`
- `tests/dataImporterResponseErrors.test.js`
- `tests/dataImporterResultsPanel.test.jsx`
- `tests/dataImporterResultsProps.test.js`
- `tests/dataImporterRowUtils.test.js`
- `tests/dataImporterSelectionActions.test.jsx`
- `tests/dataImporterSessionDerivedState.test.js`
- `tests/dataImporterSummaryCards.test.jsx`
- `tests/dataImporterTableBody.test.jsx`
- `tests/dataImporterTableHeader.test.jsx`
- `tests/dataImporterTableResults.test.jsx`
- `tests/dataImporterUpdatedRowsBanner.test.jsx`
- `tests/importWorkspace.listTab.test.tsx`
- `tests/reconcileDialog.test.jsx`
- `tests/reconcileState.test.js`
- `tests/reconcileStateBadge.test.jsx`
- `tests/rulesTimelineClient.test.js`
- `tests/useDataImporterActionGuards.test.jsx`
- `tests/useDataImporterAssignments.test.jsx`
- `tests/useDataImporterBaselineSnapshot.test.jsx`
- `tests/useDataImporterContainerProps.test.jsx`
- `tests/useDataImporterContainerWidth.test.jsx`
- `tests/useDataImporterDeletedRows.test.jsx`
- `tests/useDataImporterDuplicateDiff.test.jsx`
- `tests/useDataImporterDuplicateReview.test.jsx`
- `tests/useDataImporterDuplicateWorkflow.test.jsx`
- `tests/useDataImporterEditAccess.test.jsx`
- `tests/useDataImporterImportPreview.test.jsx`
- `tests/useDataImporterLayout.test.jsx`
- `tests/useDataImporterLicenseSummary.test.jsx`
- `tests/useDataImporterListPreferences.test.jsx`
- `tests/useDataImporterListSnapshot.test.jsx`
- `tests/useDataImporterOverview.test.jsx`
- `tests/useDataImporterQueryFilters.test.jsx`
- `tests/useDataImporterResultRows.test.jsx`
- `tests/useDataImporterResultsController.test.jsx`
- `tests/useDataImporterResultsSurface.test.jsx`
- `tests/useDataImporterReviewActions.test.jsx`
- `tests/useDataImporterRowEditing.test.jsx`
- `tests/useDataImporterRowHistory.test.jsx`
- `tests/useDataImporterRowMutations.test.jsx`
- `tests/useDataImporterRowPresentation.test.jsx`
- `tests/useDataImporterSavedEdits.test.jsx`
- `tests/useDataImporterSavedHighlights.test.jsx`
- `tests/useDataImporterSavedSession.test.jsx`
- `tests/useDataImporterSelectionActions.test.jsx`
- `tests/useDataImporterSelectionBulkActions.test.jsx`
- `tests/useDataImporterSessionController.test.jsx`
- `tests/useDataImporterSessionFilters.test.jsx`
- `tests/useDataImporterSessionSyncBundle.test.jsx`
- `tests/useDataImporterSyncStatusToast.test.jsx`
- `tests/useDataImporterWorkflowSession.test.jsx`
- `tests/v4SavePaths.bugCondition.hooks.test.jsx`
- `tests/v4SavePaths.preservation.hooks.test.jsx`

---

## D1 — nghiệm thu API, tốc độ, gates, bàn giao (2026-12-07)

### Đã xây gì trong spec này (tóm tắt cho người đọc sau)

Trang Tờ khai mới thay thế hoàn toàn trang cũ: danh sách phân trang server-side với bộ lọc
theo kỳ/tìm kiếm/cờ strip, panel chi tiết (thông tin, sửa, lịch sử, điểm KPI explain), thanh
hành động hàng loạt (gán, rà soát, đối chiếu, xoá — chọn tất cả qua keysOnly), dòng trạng thái
đồng bộ + thông báo lên chuông, form cài đặt lịch đồng bộ tự động 9 trường, xuất Excel toàn bộ
kết quả lọc, bộ lọc đã lưu, menu Công cụ. Server: migration 021 (late_arrival_at + index),
store PostgreSQL + GET /page với twin in-memory, GET /detail, POST /bulk, quiet import theo
khoảng ngày (B1), inventory query + bridge (B3), state store + lock + đánh dấu về muộn (B4),
service/ticker/routes đồng bộ tự động (B5). Trang cũ gỡ sạch (80 file nguồn + 81 file test,
giữ 7 file còn sống cho wizard và trang khác).

### Các cổng D1 — kết quả chạy thật

1. `pnpm lint` — PASS, 0 errors (chỉ warning đã biết ở file export hàm thuần cho test).
2. `pnpm run typecheck:frontend` + `pnpm run typecheck:server-v4` — PASS cả hai.
3. `pnpm test:safe:all` — PASS: **609/609 file, 5926/5927 test xanh** (1 skip có sẵn),
   8 lô, 400 s, RAM trống thấp nhất 7.5 GB (log `.tmp/test-runs/20261207-120750-all`).
   Sửa phát sinh: `tests/e2e.login-import.test.jsx` có 1 test case của UI cũ (seed storage
   `decl_rows_v1` — sót dọn dẹp C9 vì nấp qua storage không qua import) — đã gỡ đúng test case
   đó theo ngoại lệ của rule 4, giữ test đăng nhập + wizard còn hiệu lực.
4. `pnpm run build:safe` — PASS cả 3 bước (server 5.2 s, vite 8.8 s, server lại 5.2 s).
5. Stack test khởi động lại trên build mới (API 5001 + `run-ui-preview.ps1` 4180).
6. `.cutover/accept-declarations-api.mjs` — **PASS 27/27 cả 2 lần liên tiếp** trên build mới;
   counts trước/sau bằng nhau tuyệt đối (declarations 375, events 1631, license_codes 105,
   import_jobs 19, kpi_adjustments 278), không sót job, test rows dọn sạch.
   Bao phủ: commit 12 tờ hai tháng/ba loại hình/hai phiên bản một số; quiet import imported 0 /
   updated 0 / events không đổi; trang tháng mặc định, tháng 10/11, tìm 6 số xuyên tháng
   (period.ignored), tìm tên công ty, cờ noStaff/co/unreviewed, sort asc, phân trang không
   trùng lặp, keysOnly; **twin in-memory khớp SQL 12/12 query**; detail; bulk gán 3 key —
   staff_name_snapshot ghi đúng DB; reviewed bị skippedReviewed=1 với tài khoản thường có
   importEdit; guest page/detail 200 + bulk 401; sync status guest/admin 200 + run guest 401;
   đánh dấu về muộn bằng SQL — chỉ tờ sau hạn chót có late_arrival_at, cờ late trả đúng.
7. `.cutover/measure-declarations.mjs` (design 8.3, DB nhân bản kpi_declperf 100.000 dòng,
   API phụ 5002 + UI 4181, trình duyệt thật):
   **PASS 6/6** (log .tmp/measure-run3.txt):
   - 5 lan mo trang bang trinh duyet that: **365, 368, 369, 377, 380 ms** — median **369 ms**
     (nguong 1000 ms), do tu luc dieu huong toi khi dong du lieu dau tien hien.
   - Kich thuoc response /declarations/page lon nhat: **55.987 byte ~ 55 KiB** (nguong 150 KiB).
   - So request toi kho cu decl_rows_v1: **0**.
   - So call /declarations/page moi lan mo: dung 1 — xac nhan bang probe rieng
     (.cutover/d1-verify-timing.tmp.mjs tren stack chinh: 1/1 call moi lan mo, dong dau tien
     la du lieu that luc selector khop). Bo dem trong script do hien 0 do race condition cua
     instrumentation (response event toi Node tre vai ms sau khi DOM da render) — khong phai
     van de san pham.
   - API timings bo sung tren 100k dong: tim 8 so 80 ms (1000 khop), tim ten cong ty 429 ms
     (55.302 khop — query nang nhat), trang ke 68 ms (total 100.000), cac co strip 67-196 ms,
     thang mac dinh 19 ms (2.730 to).

### Commit của spec (theo thứ tự)

`33afd9b` spec đợt 1 · `c60b2be` A1 migration 021 · `f653185` A2 parsePageQuery + twin ·
`dab7895` A3 store + GET /page · `77e6929` A4 GET /detail + POST /bulk · `447eb0f` B1 quiet
import · `3347547` B2 lập lịch thuần · `c43098a` B3 inventory query + bridge · `6853a1a` B4
state store + lock + về muộn · `1d48037` B5 service/ticker/routes · `81e8cca` C1 explainKPI ·
`fa3f2b2` C2 nền tảng trình duyệt · `4dd237c` C3 bảng danh sách · `329573d` C4 panel chi tiết ·
`988aca6` C5 panel tab Điểm KPI · `a22e6e8` C6 thanh hành động hàng loạt · `68244a8` C7 lát 1
dòng trạng thái · `5ac1115` C7 lát 3 thông báo chuông · `a62ac7b` C7 sổ sách · `dea633a` C7
lát 2 form cài đặt lịch · `9c99858` C8 xuất Excel + bộ lọc đã lưu + menu Công cụ · `b0a2241`
C9 gỡ trang cũ · D1 commit sổ sách (commit này).

### Quyết định đã tự lấy (rule 8)

1. Test case "khóa tờ khai đã rà soát" trong `tests/e2e.login-import.test.jsx` thuộc UI đã xoá
   ở C9 (seed kho cũ `decl_rows_v1` mà trang mới không đọc) — gỡ theo ngoại lệ duy nhất của
   rule 4 (test của file đã xoá). Hành vi khoá reviewed của UI mới đã được bao phủ bởi test
   trang mới và check `d.skippedReviewed` của script nghiệm thu.
2. Script nghiệm thu: tìm 6 chữ số dùng tiền tố `999000` đúng design 3.2 (digits-only q khớp
   tiền tố số tờ khai/MST); patch bulk dùng trường tiếng Việt `nhan_vien/team/agency`; đánh
   dấu reviewed cho test skip bằng SQL (deterministic) thay vì endpoint alerts — đối tượng test
   là bulk, không phải alerts; tài khoản tạm được cấp `importEdit` qua PATCH accounts để đúng
   tình huống "có quyền sửa nhưng không phải admin".
3. Script đo 8.3: sửa hai lỗi của bản nháp — `pg_dump -q` không tồn tại (copy rỗng, che bởi
   exit code pipeline; đã thêm kiểm chứng đếm trực tiếp sau copy) và mốc ngày seed
   `2023-12-01 + x%1095` kết thúc 30/11/2026 khiến tháng hiện tại trống (phép đo vô nghĩa) —
   dời thành `2024-01-01` để 36 tháng phủ đến hiện tại.
4. Events không được tạo khi import thêm mới (hệ thống vốn thế) — check `a.rowCounts` chỉ khẳng
   định số tờ khai; bất biến "không sinh event thừa" được kiểm chính xác ở phase b.

### Chưa chắc / cần D2-D3 xác nhận

- `measure.onePageCallPerOpen` và kích thước response đo trên UI thật — nếu FAIL sẽ thành
  finding cho D2.
- Hoãn chụp ảnh block thông báo đồng bộ trên chuông từ C7 lát 3 (hệ thống thử không có dữ liệu
  sync thật, tạo giả có nguy cơ chạm ECUS) — D2 nên xem xét khi có cách tạo dữ liệu an toàn.
- Bead `cng-mun3` mở theo chỉ đạo spec: đọc lại `/imports/alerts` + `/reporting/view` theo kỳ
  sau khi bụi lắng.
- Không có gì được push; lịch đồng bộ chưa bao giờ bật trên hệ thống thử; probe `/sync/run`
  duy nhất là guest mong 401.

---

## Ban giao D2/D3 (2026-12-07, acceptance model)

### Cong viec them ngoai spec (Lan yeu cau truoc D2/D3)
1. Bo chon ky trang To khai: preset Tuan/Thang/Quy/Nam/Tat ca + khoang ngay tu chon, mui ten dich theo don vi (model/period.js 45 test, DeclPeriodPicker.jsx).
2. Nut bat/tat "Nho trang thai trang" trong menu Giao dien, mac dinh TAT, luu localStorage (dung ca khi chua dang nhap): appShellNavigation.planTabShellWrite + pageStateMemory.js. Tat: F5/chuyen trang ve tab dau, link co tham so van mo dung cho. Bat: nho tab con + loc nhanh cua tung trang.
3. Loi so giay phep bang != panel: bang hien ma nguon bi loai tru (HDGC) canh so 0 — rowView + Excel gio dung licenseCodes hieu luc.

### Loi lon tim duoc trong D2/D3 (da sua, test hoi quy viet truoc)
1. **Diem KPI bang != panel** (0,4 vs 0,5): bang chot bo quy tac mac dinh tu luc mount vi cache quy tac tai ve sau; useKpiRuleContext moi subscribe RULES_KEY nhu ReportViewer — bang, Excel, panel cung mot nguon. Test: declarationsListTab 26/26.
2. **Kiem ke ECUS khong bao gio khop** — LOI CHAN GO-LIVE: so ECUS 12 chu so, khoa kho 11 chu so; diffInventory dung nham normalize cua packages/domain (khong cat do dai). He qua tren ECUS that: moi luot tu dong bao thieu 36.631/37.047 to va tai lai 6 thang cu nhat — phi nang ECUS vo ich. Sua: dung dung ham cua khau nhap. Sau sua: luot 1 bu 11.151 to that thieu trong 71 s, luot 2 thieu 0 trong 10,5 s. Test: ecusAutoSyncPlan 58/58.
3. **Dialog gan nhan vien/dai ly trong rong**: doc shape bia payload.staff/item.name thay vi roster.teams[].members/item.label; mock test cung bia nen che loi. Sua bang helper chung rosterRefs.js, mock test doi thanh shape that truoc khi sua (red->green).
4. Chi tiet to da xoa khong mo duoc (design 4.2) — doc qua page store; preset loc trang to khai bi server tu choi — da sua o cac luot truoc.

### Ket qua cong kiem chung (lenh that, output that)
| Cong | Ket qua |
|---|---|
| pnpm lint | PASS 0 loi (26 warning co san) |
| typecheck frontend + server-v4 | PASS |
| pnpm test:safe:all | PASS — 6015/6016 test, 617/617 file, RAM thap nhat 8.1 GB |
| pnpm run build:safe | PASS |
| accept-declarations-ui.mjs (trinh duyet, 3 vai, 4 co man hinh sang/toi) | PASS 63/63; 2 KNOWN da co bead: vp.firstRowWithin220 (cng-lh7q, gap 232>220), staff.accounts403 (cng-cx71, loi shell cu ngoai spec) |
| D3 ECUS that tren kpi_loadtest (chi doc) | commit 90 ngay lan 1: 8.068 fetched, 7.491 imported; lan 2: imported 0, updated 0/8068 (0%), event +0, trung khoa 0. Autorun: bu 11.151 to thieu 13 thang, luot 2 missing 0. Do trang 35.853 to: median 76-190 ms. DB nhap da xoa (con lai: kpi_cutover, postgres) |
| Cau hinh ECUS he thu | da khoi phuc dayWindowDays=2, dong bo tu dong van TAT; khong bao gio ghi gi vao ECUS |

### Go-live notes (design muc 9)
- Ap migration 021 len he that.
- Dat lich trong "Cau hinh nguon" roi bat cong tac; dem dau tien kiem ke 13 thang se tim hang nghin to thieu (XML chua tung tai) — day la dieu binh thuong lan dau.
- lateTrackingSince bat dau tu thang go-live.
- Tat bo lap lich v3 khi v4 len song de ECUS khong bi doc hai lan.
- MOI: truoc go-live phai co ban build chua fix khop so 11/12 chu so, neu khong dem dau se tai lai 6 thang moi luot trong vo vong.
- LAN QUYET 2026-12-07 (sau D3): CHUA bat dong bo tu dong cho den khi chuyen xong du lieu ban v3 dang chay sang v4 (bead cng-e8ot); sau do dong bo tu dong chi lay to khai tu moc ngay Lan chon, khong quet bu 13 thang.

### Sau D3 (2026-12-07, theo yeu cau Lan)
- Nho trang thai trang: mac dinh BAT; them nho ky/thang (range, month, from, to) CHI o trang To khai; thang hien tai la mac dinh nen khong nho. Khoi phuc bo loc (loc nhanh hoac ky) thi hien dai canh bao "Trang dang dung bo loc cua lan truoc" + nut Bo loc + nut dong; tu an khi nguoi dung doi loc. Tab con khong tinh la loc.
- So to khai 12 chu so: chu so 12 = so lan khai sua doi, bo sung (Cong van 5922/TCHQ-VNACCS); bang va panel hien 11 so chinh + chu so 12 nhat mau, select-none (boi den sao chep ra 11 so), tooltip "Khai lan dau" / "Khai sua doi, bo sung lan N". Tim kiem 11 hay 12 so deu ra (da thu tren he thu). Excel giu nguyen cot so day du.

### Spec dot 2 (ecus-operator-attribution) — buoc 5 cua D3
Da doi chieu voi ma run 1 va sua cho khoi lac: migration 019 -> 022 (019-021 da co chu), host src/components/dataImporter/* -> danh sach run 1 src/components/declarations/* (DeclNumbersStrip, DeclTable, DeclDetailPanel, DeclBulkBar, useDeclarationsPage...), duong dan do /imports/search -> /page. CON LAI cho model thuc thi dot 2: phan merge day du cua amendment vao 3 file + kiem chung view SQL voi fixture operatorState trong transaction rollback + do 2 flag tren scratch 100k (task A0 day du — vuot ngoai pham vi doi chieu cua D3).
