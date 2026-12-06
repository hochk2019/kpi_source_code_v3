# Progress ledger: declarations-page-upgrade ("Tờ khai")

Epic bead: `cng-s4ca`. Newest entry on top. After each task append: task id, bead id, commit hash,
the last lines of every Verify command, decisions taken, and anything left open.

## 2026-12-06 - A3 DANG LAM DO - ghi chu chuan bi (chua xong, chua commit)

Neu phien bi ngat: doc ky muc nay truoc khi lam tiep A3. Trang thai cap nhat luc dang lam: DA viet xong postgresDeclarationPageStore.ts
(19/19 test store xanh luc 23:45, can chay lai sau edit audit fields), declarationPageService.ts,
declarationPageRoutes.ts; DA export CanonicalDeclarationRow/READ_CANONICAL_DECLARATION_ROWS_SQL/
buildCanonicalDeclaration trong postgresDeclarationAsyncReader.ts (khong doi hanh vi).
CON LAI: (1) edit declarationsRoutes.ts - them option pool?: PoolLike, tao store bang
createPostgresDeclarationPageStore khi co pool, tao service bang createDeclarationPageService
(readAllRows = repository.listDeclarations, licenseRules = bien importLicenseRules co san),
goi registerDeclarationPageRoutes ngay sau dong registerLicenseReconcileRoutes;
(2) edit build-v4-app.ts - tao `new Pool({ connectionString: config.postgresUrl, max: 4 })`
khi persistenceMode postgres va truyen vao options cua buildDeclarationsRouter (runtimePersistence
KHONG expose pool, quyet dinh nay da ghi o day vi task chi cho edit build-v4-app);
(3) viet tests/server-v4/declarationPageRoutes.test.js theo mau publicViewerMode.test.js
(express + supertest, fake pool lap trinh theo SQL text);
(4) chay lai test store + test routes + typecheck + lint:server-v4 + test:safe:server;
(5) build server, restart API test stack, do nghiem thu month=2026-11 (50 rows, total 370, <150 KiB);
(6) ghi so + dong bead + commit.
Khi doc lai muc nay sau compaction: xoa muc prenote nay va viet muc A3 hoan chinh thay the. Commit A2 dang chay nen (job shell 0428fb) - kiem tra `git log --oneline -3`
truoc khi lam gi; neu chua co commit A2 thi xem output hook va xu ly theo luat.

Du kien da thu thap cho A3 (dung luon, khoi doc lai):
- Dang ky route: `buildDeclarationsRouter(domainModule, reader, store, authStore, options)` trong
  declarationsRoutes.ts; route `/page` phai dang ky TRUOC dong `router.get('/:declarationId/events')`
  (khoang dong 270), theo mau `registerLicenseReconcileRoutes` o dong 268-269 (comment: phai dung
  truoc cac route co :declarationId de "reconcile" khong bi doc thanh id). options can them pool;
  build-v4-app.ts truyen pool vao (can doc cach pool co san o do).
- `DeclarationsRepository.attachLicenseReconcileState` (private): load() tu importLicenseRules,
  loi thi ca stamp/applyFrom deu ''; gan licenseReconcileState voi sourceCount =
  licenseSourceCodes.length, stamp = licenseRuleStamp, reviewed, declaredAt = row.date.
  Service moi lam giong vay nhung declaredAt lay declared_at.
- `createImportLicenseRules(kpiRulesReader).load()` tra { ruleSet, stamp, applyFrom, timeline }
  hoac null (bo quy tac dau tien neu khong trung activeId).
- postgresDeclarationAsyncReader.ts: can export `READ_CANONICAL_DECLARATION_ROWS_SQL` va
  `buildCanonicalDeclaration` (hien la private, khong doi hanh vi). Cuoi file co san bien the
  REPLACE cho `WHERE d.deleted_at IS NULL` -> them `AND d.declaration_no = ANY(...)` (xem
  READ_DECLARATION_ROWS_BY_SO_TK_SQL lam mau). Cho readRowsByIds: `WHERE d.id = ANY($1::text[])`,
  can lay them `d.late_arrival_at::text`, `d.created_at::text`, `d.deleted_at::text` va ke ca dong
  da xoa mem khi duoc yeu cau (tuc KHONG loc deleted_at khi query.deleted=1; loc `IS NULL` khi
  binh thuong - can doc lai design 3.3 muc 2 cho dung).
- buildCanonicalDeclaration(row) da biet shape day du (so_tk, so_tk_full, branch, declared_at,
  date, tax_code+mst, company_name, customs_type_code, item_count, license_count,
  staff_name_snapshot, team_name_snapshot, is_export, co_line_count, reviewed, licenseCodes,
  licenseSourceCodes, licenseExcludedCodes, licenseRuleStamp...).
- Response 3.3: `key` la `<so_tk>_<nhanh>`; moi row them late_arrival_at, created_at, deleted_at,
  late (bool), duplicate (bool), operator: null; strip { total, noStaff, noTeam, stale, late,
  unreviewed }; options { staff, teams, types }.
- Done-when A3: test stack `GET /api/v4/declarations/page?month=2026-11` tra 50 rows, total 370,
  co strip, duoi 150 KiB (dan kich thuoc + thoi gian vao so).
- Test table A3 (9 dong, trong tasks.md): fake pool kiem WHERE text + tham so; q `%' OR 1=1 --`
  phai la mot tham so escape, khong xuat hien trong SQL text; flags=stale dung SQL design 3.2 voi
  stamp la tham so; readRowsByIds(['b','a']) giu thu tu b,a; route 200 voi operator null; route
  khong pool dung twin cung shape; guest 200; month=2026-13 -> 400; keysOnly=1 voi 600 khop -> 500
  keys, total 600.
- Verify A3: hai test file + typecheck + lint:server-v4 + `pnpm test:safe:server`.

Da doc xong, bo sung:
- build-v4-app.ts dong 123: `persistence = options.persistence ?? createRuntimePersistence(config)`;
  cho goi buildDeclarationsRouter truyen `...options.declarations` + cac store tu persistence.
  build-v4-app KHONG co san pool; config co postgresUrl/persistenceMode.
- runtimePersistence.ts: pool tao o dong 133 trong nhanh postgres; nhanh sqlite khong co pool.
- licenseReconcileRoutes.ts la mau route file: controller ke thua BaseController, zod schema,
  isCalendarDate, requireEditor cho ghi; doc auth session qua readSessionAccount.

Con phai doc: build-v4-app.ts (cach truyen pool + noi co pool), licenseReconcileRoutes.ts lam mau
route file, cach allowPublicViewer hoat dong (guest), shape dong cua /imports/search hien tai.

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
