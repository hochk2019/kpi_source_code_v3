# Task Tracker

## Canonical Open Backlog

- Source of truth cho tat ca viec chua xong hien tai la `docs/open-backlog.md`.
- Da reconcile ngay 2026-04-02 sau khi dong bead `cng-yn6.7`; lane sync latency/disconnect refactor khong con backlog mo.
- Da reconcile lai ngay 2026-04-02 sau khi mo epic frontend modernization `cng-1wj` voi child chain `cng-1wj.1..cng-1wj.11`.
- Da reconcile them ngay 2026-04-02 sau khi hoan tat phase-0 freeze/design (`cng-1wj.1`, `cng-1wj.2`) va chuyen active slice sang `cng-1wj.3`.
- Da reconcile tiep ngay 2026-04-02 sau khi ship shell/dashboard/command-center/workflow-guide/async primitives (`cng-1wj.3..cng-1wj.8`) va state extraction wave A (`cng-1wj.9`); next ready slice la `cng-1wj.10`.
- Da reconcile tiep ngay 2026-04-02 sau khi dong `cng-1wj.10`; wave B da tach them `reportSchedules`, `importColumnConfig`, va `kpiAdjustments` khoi `store.js`, va next ready slice la `cng-1wj.11`.
- Da reconcile tiep ngay 2026-04-02 sau khi dong `cng-1wj.11` va epic `cng-1wj`; frontend modernization hardening da xanh tren shell + state extraction matrix, va follow-up tach nho `src/lib/kpiAdjustments.js` duoc ghi ro la deferred cho mot slice KPI adjustments trong tuong lai.
- Da reconcile tiep ngay 2026-04-03 sau khi commit va dong `cng-1se`; `src/lib/kpiAdjustments.js` da duoc tach thanh submodule noi bo co test rieng va landed trong commit `a54be12`.
- Da reconcile tiep ngay 2026-04-03 sau khi mo epic `cng-ro9` cho chuong trinh triet de tach `src/lib/store.js`; active slice duoc doi sang `cng-ro9.1` de bootstrap execution board + anti-drop resume control, va `cng-bl9` duoc chuyen thanh child wave-1 cua epic nay.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-ro9.1`; execution board + anti-drop resume control da duoc khoa, va active slice duoc chuyen sang `cng-bl9` de bat dau wave-1 audit extraction.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-bl9`; audit log helpers da duoc tach thanh `src/lib/auditLog.js` co test rieng, va next slice duoc chuyen sang `cng-ro9.2` cho rules persistence.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-ro9.2`; rules persistence da duoc tach thanh `src/lib/rulesPersistence.js` co test rieng, facade `store.js` giu nguyen API, va next slice duoc chuyen sang `cng-ro9.3` cho team roster domain.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-ro9.3`; team roster domain da duoc tach thanh `src/lib/teamRoster.js` co test rieng, facade `store.js` giu nguyen API roster, va next slice duoc chuyen sang `cng-ro9.4` cho declaration read/query extraction.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-ro9.4`; declaration read/query helpers da duoc tach thanh `src/lib/declReadStore.js` co test rieng, facade `store.js` giu nguyen `getDeclRows`/`getRecentDeclRows`/`getData`, va next slice duoc chuyen sang `cng-ro9.5` cho declaration save pipeline extraction.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-ro9.5`; declaration save/import pipeline da duoc tach thanh `src/lib/declWriteStore.js` co test rieng, facade `store.js` giu nguyen `previewDeclRows`/`saveDeclRows`, va next slice duoc chuyen sang `cng-ro9.6` cho declaration lifecycle mutations.
- Da reconcile tiep ngay 2026-04-07 sau khi dong `cng-ro9.6`; declaration lifecycle mutations da duoc tach thanh `src/lib/declMutationStore.js` co test rieng, facade `store.js` giu nguyen `saveDeclRowDiffs`/`updateDeclRowFields`/`softDeleteDeclRows`/`hardDeleteDeclRows`/`restoreDeclRows`/`markDeclRowsReviewed`/`unmarkDeclRowsReviewed`, va next slice duoc chuyen sang `cng-ro9.7` cho shared core helper extraction.
- Da reconcile tiep ngay 2026-04-07 sau khi commit `cng-ro9.7` va land batch-1 cua `cng-ro9.8`; 8 caller low-risk da doi import `normalize*` sang `src/lib/storeCoreHelpers.js`, trong khi `dataImporterRowUtils` duoc giu lai trong bead hien tai vi `gitnexus_impact(buildRosterTeams)` = `HIGH`.
- Da reconcile tiep ngay 2026-04-07 sau khi land batch-2 cua `cng-ro9.8`; them 11 caller low-risk da doi sang `src/lib/storeCoreHelpers.js`, `src/lib/importColumnConfig.js`, `src/lib/mstAssignments.js`, va `shared/kpiAdjustments.js`, reducing direct `@/lib/store.js` consumers xuong 24 file trong `src`, va next active slice duoc doi sang `cng-ro9.9` de khoa `store.js` thanh shim mong.
- Da reconcile tiep ngay 2026-04-08 sau khi dong `cng-ro9.9` va epic `cng-ro9`; `src/lib/store.js` nay chi con shim deprecation re-export sang `src/lib/storeRuntime.js`, batch `cng-ro9.8` da duoc commit `2111f22`, va lane store decomposition da hoan tat end-to-end.
- Da reconcile tiep ngay 2026-04-08 sau khi mo epic `cng-sr1`; lane server retirement da co board canonical `docs/server-retirement-execution-board.md`, frozen inventory `docs/server-retirement-inventory.json`, verifier `pnpm verify:server-retirement`, va active slice duoc chuyen sang `cng-sr1.1`.
- Da reconcile tiep ngay 2026-04-08 sau khi dong `cng-sr1.1` va claim `cng-sr1.2`; active slice chuyen sang wave SQLite/snapshot/persistence extraction de repoint `server-v4` va tests sang `@kpi/backend-shared/persistence`.
- Da reconcile tiep ngay 2026-04-08 sau khi dong `cng-sr1.2`; wave-2 direct imports vao `server/businessSnapshotSqlite.js`, `server/declarationSnapshotSearch.js`, `server/reportingProjectionSqlite.js`, `server/reportingProjectionStore.js`, `server/sqliteMigrations.js`, va `server/teamRosterSqlite.js` da ve 0, va next ready slice la `cng-sr1.3`.
- Da reconcile tiep ngay 2026-04-08 sau khi land waves `cng-sr1.3..cng-sr1.5`; reporting/auth/runtime helpers da duoc repoint sang `@kpi/backend-shared/*`, direct-import gate `pnpm verify:server-retirement` da ve 0 runtime / 0 test / 0 mapped target, va active slice duoc chuyen sang `cng-sr1.6` de retire test harness dang quarantine qua `packages/backend-shared/src/testing/index.js` truoc khi xoa vat ly `server/`.
- Da reconcile tiep ngay 2026-05-06 sau khi mo epic `cng-0if` cho UX Review program; comprehensive frontend audit hoan tat voi 12 review docs `reviews/ui-ux-2026-05-06/00-index.md..11-component-templates.md` tong ~245KB; plan chia 8 slices uoc luong ~10 dev days, ke them `10-legacy-class-inventory.md` (1979 occurrences across 105 files, top 20 hot files, replacement table chi tiet) va `11-component-templates.md` (sample TSX code starter cho 6 components moi: PageHeader, InfoTooltip, EmptyState, PermissionBanner, ExportDropdown, BulkActionBar, FilterBar); chua start implementation, doc tach roi khoi `cng-sr1.6` lane; agent ke tiep co the claim `cng-0if` va lam theo `07-implementation-plan.md` slice 1 (foundation cleanup) hoac dung `11-component-templates.md` lam starter cho slice 4.
- Da reconcile tiep ngay 2026-11-27 sau khi xong task 0.5 cua spec ui-refresh-2026: khach doc duoc moi trang o che do chi-doc (MST/HQ, To doi, Quy tac, Diem cong tru), moi nut ghi da an, accept-public-viewer-api 39/39, measure-shell 60/60, probe-readonly 5/5; next la task 0.6 checkpoint pha 0.
- Da reconcile tiep ngay 2026-11-27 sau khi xong task 0.6 checkpoint pha 0 cua spec ui-refresh-2026: baseline R10.4 da ghi (1592px o 1920, 2.742.875 byte JS), test:safe:all con 3 fail co san thuoc bead hydration tu commit 7b77b35; next la pha 1 task 1.1 (tokens va font huong C), khuyen nghi mo phien moi.
- Da reconcile tiep ngay 2026-11-27: Lan xac nhan huong di - (1) regression hydration 7b77b35 da co bead cng-7ft6.7 de xu ly sau; (2) mo bead moi cho module gui bao cao qua email/Zalo vi server hien chi luu cau hinh lich, chua co bo gui that; (3) quy tac loi nho sua luon, loi lon mo bead.
- Open epics hien tai:
  - `cng-sr1` (server retirement program; active slice la `cng-sr1.6`)
  - `cng-0if` (UX Review 2026-05-06; documentation hoan tat, awaiting implementation)
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.1` (Slice 1: Foundation cleanup); da them design tokens, sidebar diet, xoa AppShellWorkflowGuide, fix StatusBadge tokens; typecheck passed; test appShellFrame.test.jsx updated; 5 files changed, 3 files deleted.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.2` (Slice 2: Compact PageHeader); da tao PageHeader + InfoTooltip components, replace hero block trong AppShellFrame, tests pass; 6 files created, 2 files modified.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.3` (Slice 3: SectionHeader info migration); da update SectionHeader API (add info prop, InfoTooltip, console.warn cho description), migrate 11 files tu description sang info; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.4` (Slice 4: Component library batch) - PHAN 1; da tao 6 components moi: EmptyState, PermissionBanner, ExportDropdown, BulkActionBar, LoadingState, FilterBar; skeleton-presets; re-exports; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.4b` (Slice 4 PHAN 2: DataTable extension + tests); da extend DataTable voi selection, sort, editable, error props; tao tests cho 6 components; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.5.1` (Slice 5.1: Dashboard restructure); da refactor AppDashboardLanding.tsx voi PageHeader, compact quick actions, EmptyState; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.5.2` (Slice 5.2: Import Data restructure); da refactor DataImporterShell.jsx voi PageHeader, PermissionBanner, PageTabs (4 tabs); typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.5.3` (Slice 5.3: MST + HQ merge); da tao MstHqContainer.tsx, gop 2 tabs thanh 1, update appShellNavigation.ts va KPICalculator.tsx; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.5.4` (Slice 5.4: Adjustments restructure); da refactor KPIAdjustments.tsx voi PageHeader, PermissionBanner, FilterBar trong tab Danh sach, chuyen Settings thanh dialog; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.5.5` (Slice 5.5: Reports restructure); da refactor ReportViewer.tsx voi PageHeader compact, FilterBar, ExportDropdown; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.1` (Slice 6.1: Teams restructure); da refactor TeamManager.tsx voi PageHeader, PermissionBanner, 2-col layout, internal tabs (Members/Companies/History); typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.2` (Slice 6.2: Rules restructure); da refactor RulesEditor.tsx voi PageHeader, PermissionBanner, 3 main tabs (Active/History/Test); typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.3` (Slice 6.3: Health restructure); da refactor DataHealthDashboard.tsx voi PageHeader, PermissionBanner, 5 tabs (All/Duplicates/Missing/ECUS/Alerts); typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.4` (Slice 6.4: AI restructure); da refactor AIAssistant.tsx voi PageHeader, PermissionBanner; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.5` (Slice 6.5: Accounts restructure); da refactor AccountManager.tsx voi PageHeader; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.6` (Slice 6.6: Navigation IA); da update appShellNavigation.ts - health→operations, ai→governance; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.7.2` (Slice 7.2: AuditLog split); da tao cac modules: useAuditLogData.ts, AuditLogShell.tsx, AuditLogFilters.tsx, types.ts; AuditLog.tsx goc van giu lai, da them re-exports; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.7.3` (Slice 7.3: ExportAuditReport polish); da refactor ExportAuditReport.tsx voi PageHeader, meta stats summary; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.7.4` (Slice 7.4: useEditPermission hook); da tao useEditPermission.ts voi 2 hooks: useEditPermission(tab) va useEditPermissions(tabs[]); typecheck passed.
- Slice 7 (IA reorganization + Audit pages) da HOAN TAT.
- Slice 8.1 (Fix existing failing tests) dang in_progress, da land batch test-stabilization ngay 2026-05-06:
  - Green verified batches: KPIAdjustments (36 pass), KPICalculator (5 pass), reporting* (76 pass), rules* (41 pass), useDataImporterActionGuards (3 pass).
  - Da sua nhom MSTAssignment, KPIAdjustments, KPICalculator, reporting panels, rules editor/persistence, va 1 hook useDataImporterActionGuards theo DOM moi/async flow moi.
  - useDataImporter* batch da xanh `117 pass / 0 fail / 0 unhandled errors` sau khi update async hook actions/AppDialog assertions.
  - 8.2 component tests, 8.3 visual regression, 8.4 a11y, 8.5 performance chua bat dau.
- Highest-priority ready items hien tai:
  - `cng-sr1.6` - server-entrypoint-retirement-and-delete
  - `cng-0if.8` - UX Review Slice 8: Test fixes + visual regression
- Da reconcile tiep ngay 2026-11-26 sau khi dong `cng-fxz` va `cng-40z3` (cung lane v4-save-paths): duong doc hydrate da khoi phuc theo kien truc v3 (bootstrap shared-sync luc dang nhap + refresh theo trang) va nghiem thu trinh duyet Playwright headless 24/24 dat; bon trang luu hien du lieu may chu thay vi mac dinh/rong.

## Active Slice

-- Bead: cng-0jr (P1, in_progress) — epic Import Area Redesign; `cng-0jr.12` (runtime filter-presets) và `cng-0jr.13` (chế độ xem không đăng nhập) đã xong, đã đóng cả hai. Follow-up mở còn: `cng-0jr.7` + `cng-9tac` (cổng migration deploy, cần môi trường mới).
-- Title: Filter-presets runtime + chế độ viewer chỉ-đọc xong, chờ Lan nghiệm thu tay và chọn việc kế tiếp (commit các lát cắt; hoặc `cng-9tac`/`cng-0jr.7` khi có môi trường mới)
-- Status: `/api/v4/filter-presets` đã có runtime thật (per-user, PostgreSQL/SQLite), không còn 503. Chế độ xem không đăng nhập `KPI_V4_PUBLIC_VIEWER` đã triển khai env-gated chỉ-đọc: 6 GET route mở cho khách, mọi mutation/cấu hình/ECUS/schedules vẫn 401. Đã bật trên stack test qua `.cutover/start-api.ps1`. 18/18 test viewer + 14/14 test filter-presets + 17/17 nghiệm thu stack sống; typecheck + lint 0 lỗi. Chưa commit.
-- Last updated: 2026-11-26 (filter-presets runtime + public viewer mode)
-- Handoff (`cng-0jr.12` + `cng-0jr.13`):
   - Done: (12) Port runtime filter-presets từ v3 — `server-v4/src/modules/filter-presets/{filterPresetsRuntime,filterPresetsStore,postgresFilterPresetsStore,sqliteFilterPresetsStore}.ts` lưu per-user qua `config_documents`, nối qua `options.filterPresets` trong `runtimePersistence.ts` + `build-v4-app.ts`; `/api/v4/filter-presets` CRUD chạy thật (hết 503). (13) `server-v4/src/modules/auth/publicViewer.ts` — middleware `allowPublicViewer` đặt cờ request + `isPublicViewerRequest` (yêu cầu GET + cờ route + env `KPI_V4_PUBLIC_VIEWER` truthy); viewer actor có `permissions: {}` (không thừa hưởng template `staff` có `reportsExport`/`aiAssistUse`). Mở 6 GET: `/declarations/` (đã public sẵn), `/imports/search`, `/imports/deleted-declarations`, `/imports/duplicates/marks`, `/reporting/view`, `/reporting/aggregates/monthly`. `readActor()` 3 controller có fallback `isPublicViewerRequest` — chỉ route đi qua middleware mới được cờ, mutation không bao giờ nhận viewer actor. Frontend `getViewerAuth()` tắt thêm `reportsExport`, `aiAssistUse`, `aiAssistManage`. Bật cờ trong `.cutover/start-api.ps1`. Script nghiệm thu `.cutover/accept-public-viewer-api.mjs`.
   - Verify: `tests/server-v4/publicViewerMode.test.js` 18/18 (cờ tắt→401, cờ bật→GET 200 + mutation/ecus/schedules/observability 401); `tests/server-v4/filterPresetsRuntime.test.js` 14/14; `tests/auth.test.jsx` 10/10; `typecheck:server-v4` exit 0; `pnpm lint` 0 lỗi; `build:server-v4` PASS. Stack sống: `accept-public-viewer-api.mjs` 17/17 PASS (đã restart API với cờ bật); trước đó accept filter-presets 14/14 PASS.
   - Risk: (1) cờ `KPI_V4_PUBLIC_VIEWER` mặc định TẮT — chỉ bật trên stack test nội bộ; nếu sau này deploy môi trường khác phải cân nhắc không set biến này (dữ liệu MST/công ty/tờ khai lộ công khai). (2) `GET /declarations/` vốn đã public từ trước ở controller level (không qua `readActor`) — nay nó nằm trong bề mặt viewer. (3) `GET /imports/deleted-declarations` + `/imports/duplicates/marks` cũng mở cho khách — dữ liệu đọc, không mutation. (4) Frontend vẫn hiển thị các nút hành động cho khách ở vài màn (bấm vào sẽ 401) — viewer actor `permissions:{}` + `getViewerAuth` tắt các quyền chính, nhưng chưa audit hết mọi nút.
   - Decision: theo yêu cầu Lan "xem danh sách và báo cáo không cần đăng nhập" — triển khai env-gated TẮT-mặc-định (an toàn nếu deploy), bật trên stack test; viewer `permissions:{}` rỗng thay vì template `staff`; KHÔNG mở exports/schedules/observability/co-codes/ecus/alerts-config dù là GET (nhạy cảm hoặc lộ nội bộ); `isPublicViewerRequest` yêu cầu cả `req.method==='GET'` lẫn cờ middleware — scoping theo route, không global.
   - Next: Lan chọn — commit các lát cắt (không push), hoặc việc khác (`cng-9tac`/`cng-0jr.7` khi có môi trường mới).
-- Handoff (lát cắt UI Danh sách tờ khai + chặn lỗi console giả khi reload):
   - Done: `DataImporterListControlsPanel` tái cấu trúc — search + popovers "Thời gian"/"Bộ lọc (n)"/"Bộ lọc đã lưu"/"Hiển thị"/"Công cụ" + nút "Lưu chỉnh sửa"; chips "Đang lọc" có gỡ từng cái + "Xóa tất cả"; `DataImporterResultsFooter` mới (tổng dòng + "Chọn tất cả kết quả lọc" + pageSize + « Trước x/y Sau », không render object `serverSearchState` thô); `DataImporterSelectionActions` dùng `BulkActionBar` chỉ khi selectedCount>0; `DataImporterSummaryCards` ô lọc nhấn được + bỏ statCard importOptions; `deleted-list-trigger` trong menu Công cụ; preset lỗi hiện câu thân thiện thay chuỗi máy chủ; `src/lib/pageUnload.js` chặn console.error khi request bị hủy do reload (4 catch: co-mismatches, listSnapshot syncConfig+alerts, useFilterPresets.refresh); ô Công ty line-clamp-2; bỏ class gray/white viết cứng → token `--ds-*`.
   - Verify: 15 file test vùng chạm 98/98 đạt; `typecheck:frontend` exit 0; `pnpm lint` 0 lỗi (44 warning có sẵn); `build:safe` PASS. Playwright `.tmp/ui-review-shot.mjs`: ctrlHeight 114/158/354px @1440/820/375 (mốc ≤140/≤220/≤360), ≤7 control khi chưa chọn, hScroll=false; `.tmp/ui-review-errors.mjs`: khối reload giữa chừng 0 dòng "Không thể tải ... Failed to fetch", lỗi 503 filter-presets thật vẫn hiện. Ảnh `.tmp/ui-review-{1440,820,375}.png`.
   - Risk: (1) `GET /api/v4/filter-presets` 503 thật — runtime lưu trữ chưa nối trong server-v4 (`cng-0jr.12`); UI hiện câu thân thiện nên không chặn dùng, nhưng lưu bộ lọc chưa chạy được. (2) 503 `feedback-training/*` là thiết kế stack test. (3) 1 target nhỏ <32px còn lại là nút X trong `SearchField` dùng chung — cố ý giữ. (4) nút gỡ chip min-h-8 trên mobile thay vì 44px — trade-off giữ chiều cao panel.
   - Decision: phương án A cả 3 theo duyệt của Lan — giữ Bộ lọc đã lưu gom vào menu (lỗi backend riêng `cng-0jr.12`), giữ chế độ Thẻ trong "Hiển thị", ô số liệu "Chưa gán NV/Tổ" nhấn để lọc; không mở đường đọc không đăng nhập (ghi `cng-0jr.13` deferred); `extraFilterActiveCount` truyền tường minh thay vì đọc props node con.
   - Next: Lan chọn — commit lát cắt UI (không push), `cng-0jr.12` nối runtime filter-presets, hoặc việc khác.
-- Handoff (lát cắt hydrate đường đọc + nghiệm thu trình duyệt, `cng-fxz` + `cng-40z3`):
   - Done: khôi phục hydrate kiểu v3 — `loadSharedBootstrap` trong `src/lib/storageClient.js` gọi `GET /api/v4/shared-sync/bootstrap` khi có phiên (nối ở `App.tsx`); `refreshSharedKeys` khi mount ở `TeamManager`, `useRulesEditorWorkflow`, `useMSTAssignmentBootstrapWorkspace`, `KPIAdjustments`, `HQAgencyManager`, `ImportListTab` (thêm `ui_layout_config_v1`); sửa `FORM_FIELD_IDS.unit`/`extraUnit` cho khớp hợp đồng id `kpi-adjust-unit*`; script nghiệm thu trình duyệt `.tmp/browser-accept.mjs` (Playwright headless).
   - Verify: `typecheck:frontend` exit 0; `pnpm lint` 0 error; suite vùng chạm: `tests/storageClient.test.js` 8, `useMSTAssignmentBootstrapWorkspace`, `useRulesEditorWorkflow` 11/11, `kpiAdjustments`, TeamManager/HQ/import 47 test, cộng 136 test store/flow; `build:safe` PASS. Trình duyệt: hydrate 8/8 (bootstrap 200, Quy tắc hiện `Rule v2 ACCPT`, mọi trang fetch đúng khóa); nghiệm thu 24/24 (`ACCEPT_BROWSER_RESULT ok`): bốn luồng lưu chỉ báo sau 2xx, lỗi mạng báo tiếng Việt + giữ nháp, dữ liệu còn sau reload, 0 PUT khóa bị chặn / 0 unhandled / 0 page error; cleanup khôi phục nguyên trạng. 503 `feedback-training` là hành vi thiết kế (runtime chưa nối trong stack test).
   - Risk: race "refresh chậm đè kết quả vừa lưu" đã chặn bằng đếm ghi (`writeCountRef`) + dirty guard trong rules workflow; các trang khác phụ thuộc mount-once, chưa có race guard tương đương.
   - Decision: theo kiến trúc v3 (`bootstrapFromServer` ở `ba67661`) + mẫu `refreshDeclRowsFromServer` có sẵn; shared-sync đọc từ bảng miền (`readSharedSyncValue`) nên refresh là đường đọc bền, không phải đường cũ.
   - Next: Lan chọn — commit lát cắt hydrate + script nghiệm thu, `cng-9tac`/`cng-0jr.7` áp migration, hoặc push.
-- Handoff (v4-save-paths-data-loss-fix, 11.3 spec xong):
   - Done: bốn trang không còn mất dữ liệu khi tải lại: cấu hình cột tab Danh sách (nhóm D, `/api/v4/ui-preferences`), Điểm KPI +/- (nhóm A, `/api/v4/kpi-adjustments`, migration 013), Quy tắc KPI (nhóm B, `/api/v4/kpi-rules/sets`, migration 014), Tổ đội + Gán MST + Đại lý HQ (nhóm C1, C2, `/api/v4/mst-assignments/batch`, migration 015). Giao diện chỉ báo đã lưu sau khi máy chủ xác nhận; lỗi hiện câu tiếng Việt. Test chặn tái phát: quét mã nguồn, test chặn máy chủ, property test chuỗi thao tác (task 9).
   - Verify (10.1): typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error (41 warning); `lint:server-v4` 0 error (2 warning); `pnpm test:safe:all` exit 0, 588 file = server 136 + frontend 407 + rest 45, 3609 pass / 10 skip / 0 fail; `pnpm run build:safe` PASS. (10.2): `run-migration` appliedCount 0, actualVersion 15; 25 pha nghiệm thu bản API của năm nhóm đều ok (157 kiểm, có khởi động lại API giữa hai lần verify); probe năm khóa PUT 404; counts và parity sau dọn bằng mốc `final-before`; bằng chứng `evidence/v4-save-paths-data-loss-fix/acceptance.json`. `pnpm bd:check` OK.
   - Risk: (1) migration 013–015 mới áp trên DB test (`kpi_cutover`); môi trường khác phải áp trước khi chạy bản mới (`cng-9tac`). (2) chưa kiểm trên trình duyệt thật theo yêu cầu bỏ Playwright vì lag (`cng-40z3`). (3) client không nạp `team_roster_v1` lúc mở trang (`cng-fxz`); đường legacy `/api/storage/team_roster_v1` chưa kiểm quyền (`cng-c25`). (4) chế độ lưu dự phòng SQLite: lưu Gán MST trả 501, lưu Tổ đội không đồng bộ gán MST. (5) dữ liệu SQLite cũ chưa chuyển (spec `v4-production-write-cutover`). (6) `HQAgencyManager.tsx` 945 dòng, `storeRuntime.js` 1767 dòng (`cng-jal`, `cng-1v2`).
   - Decision: QĐ-01..09 theo khuyến nghị của design; quyết định kỹ thuật ở ghi chú dưới các task 5.20, 6.20, 7.6, 8.31, 9.3, 10.1, 10.2 trong tasks.md; nghiệm thu stack test bằng script chỉ gọi API (`.cutover/accept-save-paths-<nhóm>-api.mjs`, bị ignore); commit cục bộ theo từng nhóm, không push.
   - Next: Lan chọn: áp migration ở môi trường thật (`cng-9tac`, `cng-0jr.7`), kiểm tay trên trình duyệt (`cng-40z3`), hoặc push. Bead mới khác: `cng-fxz`, `cng-c25`, `cng-rda`, `cng-rdm`, `cng-1v2`, `cng-jal`.
-- Handoff (v4-save-paths-data-loss-fix, 8.31 nhóm C2):
   - Done: nhóm C2 8.1–8.31. Máy chủ: migration 015; `POST /api/v4/mst-assignments/batch` (ghi cả lô trong một giao dịch có khóa, lịch sử do máy chủ tính), `POST /company-sync`, `GET /history`; lưu Tổ đội đồng bộ gán MST trong cùng giao dịch (`writeRosterWithSync`, `meta.mstSync`); PUT shared-sync `team_roster_v1` kiểm quyền; GET `mst_history_v1` đọc từ bảng sự kiện; ngày kết thúc đọc ra không còn lệch +1. Client: lưu Gán MST chỉ gửi dòng đổi và chờ máy chủ; lưu Gán MST chỉ đụng Đại lý HQ của MST có Đại lý đổi, không xóa Đại lý HQ nào (sửa 1.20); trang Tổ đội lưu một lần; trang Đại lý HQ báo đích danh bước kéo theo chưa xong; cache chỉ đổi sau khi máy chủ xác nhận. Cờ `FIXED_GROUPS.C2 = true`; test chặn có thêm `mst_rows_v2`, `mst_history_v1`.
   - Verify: CP-2 client 24 file / 223 pass, server 17 file / 130 pass; typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error (41 warning); `lint:server-v4` 0 error (2 warning); `pnpm test:safe:all` exit 0, 587 file, 3604 pass / 10 skip / 0 fail; `build:server-v4` exit 0; `run-migration` appliedCount 1, actualVersion 15; `ACCEPT_RESULT ok` cho save / verify / verify sau khởi động lại API / failure / cleanup (bản API `.cutover/accept-save-paths-c2-api.mjs`); `COUNTS_RESULT ok` và `PARITY_RESULT ok` sau cleanup so với mốc `c2-before`.
   - Risk: (1) chưa kiểm trên trình duyệt thật (thông báo, giữ bảng đang sửa khi lỗi chỉ có test hook/component). (2) client vẫn không nạp `team_roster_v1` từ máy chủ lúc mở trang. (3) `/api/storage/team_roster_v1` (đường tương thích cũ) chưa kiểm quyền. (4) chế độ lưu dự phòng SQLite: lưu Gán MST trả 501, lưu Tổ đội không đồng bộ gán MST (có báo rõ). (5) migration 015 mới áp trên stack test; môi trường khác cần áp trước khi dùng bản mới.
   - Decision: xem ghi chú dưới task 8.31 trong tasks.md (vị trí `putSharedStorageItem`, `expected` gửi nguyên văn cache, `hq.declarationsError`, `agencyOnly`, hai file dài thêm vài dòng).
   - Next: task 9.1–9.3, rồi 10.1–10.2, 11.1 (đóng `cng-b19`, `cng-g72`, `cng-stx`, `cng-il0`; mở bead cho rủi ro 2 và 3), 11.2, 11.3.
-- Handoff (v4-save-paths-data-loss-fix, 7.6 nhóm C1):
   - Done: nhóm C1 7.1–7.6: `PostgresTeamsStore.writeRoster` khóa, đọc dòng đang có, dùng lại mã dòng tổ/nhân viên (`matchRosterRowIds`), upsert rồi mới xóa dòng thừa, tất cả trong một giao dịch; property test giữ mã dòng; `getTeamRoster()` phía client không còn tự ghi roster mặc định khi cache trống; cờ `FIXED_GROUPS.C1 = true`.
   - Verify: CP-2 client 5 file / 46 pass, server 7 file / 36 pass; typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error; `lint:server-v4` 0 error; `pnpm test:safe:all` exit 0, 575 file, 3487 pass / 10 skip / 0 fail; `build:server-v4` exit 0; `run-migration` appliedCount 0, actualVersion 14; `PARITY_RESULT ok` và `COUNTS_RESULT ok` (kể cả `team_members_id_hash`) trước và sau nghiệm thu; `ACCEPT_RESULT ok` cho save / verify / verify sau khởi động lại API / failure / cleanup (bản API).
   - Risk: (1) máy chủ chưa kiểm quyền ghi Tổ đội: tài khoản thường PUT `team_roster_v1` vẫn được nhận (8.x sửa). (2) client không nạp `team_roster_v1` từ máy chủ lúc mở trang nên trang Tổ đội có thể hiện roster mặc định; chưa sửa, cần bead riêng nếu C2 không bao trùm. (3) sự cố script nghiệm thu trên stack test đã khôi phục, xem ghi chú 7.6 trong tasks.md.
   - Decision: xem ghi chú dưới task 7.6 trong tasks.md.
   - Next: task 8 nhóm C2 (8.1 migration 015). Chụp mốc `c2-before` ở CP-6 nhóm C2. Script nghiệm thu chỉ gửi dữ liệu an toàn khi thử ca "bị từ chối".
-- Handoff (v4-save-paths-data-loss-fix, 6.20 nhóm B):
   - Done: nhóm B 6.1–6.20: migration `014_kpi_rule_sets_history` (cột `rule_key`, bảng `kpi_rule_set_history`); máy chủ ghi bộ quy tắc trong một giao dịch có khóa, giữ nguyên văn nội dung, `PUT /api/v4/kpi-rules/sets/:id` (lưu, import, khôi phục phiên bản), `POST /sets`, `DELETE /sets/:id`, `POST /collection/restore` (giới hạn 8 MB), `GET /history` đọc từ bảng lịch sử, `expectedVersion` → 409; bộ đọc trả "Áp dụng từ ngày" đúng `yyyy-mm-dd`; client `src/lib/{rulesApi.js,rulesMutations.js}` gọi API và chỉ đổi cache sau khi máy chủ xác nhận, `rules.js` còn 1325 dòng và đường đọc không ghi nữa, `rulesPersistence` chỉ ghi cache; hook `useRulesEditorWorkflow` chờ mọi thao tác ghi (cờ `saving`), giữ bản nháp khi lỗi; cờ `FIXED_GROUPS.B = true`; test chặn thêm `kpi_rules_v2`.
   - Verify: CP-2 client 13 file / 168 pass, server 13 file / 108 pass; typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error (41 warning); `lint:server-v4` 0 error (2 warning); `pnpm test:safe:all` exit 0, 574 file, 3480 pass / 10 skip / 0 fail; `build:server-v4` exit 0; `run-migration` appliedCount 1, actualVersion 14, compatible true, runtimeRW verified; `PARITY_RESULT ok` (b-after, b-final vs b-before); `COUNTS_RESULT ok` trước và sau nghiệm thu; `ACCEPT_RESULT ok` cho save / verify / verify sau khởi động lại API / failure / cleanup (bản API).
   - Risk: (1) chưa nghiệm thu trên trình duyệt thật; hành vi giao diện có vitest. (2) Stack test có 0 dòng `kpi_rule_sets` nên chưa thử migration 014 trên dữ liệu thật có nhiều bộ; nếu hai dòng trùng mã thì migration tự hoàn tác và phải sửa tay. (3) `GET /api/v4/kpi-rules` (hợp đồng cũ) không trả số phiên bản và chuẩn hóa bậc điểm theo dạng cũ; giao diện không dùng đường này để đọc.
   - Decision: xem ghi chú dưới task 6.20 trong tasks.md.
   - Next: task 7 nhóm C1 (7.1 kiểm lại nghi vấn `getTeamRoster()` tự ghi khi cache trống). Chụp mốc `c1-before` ở CP-6 nhóm C1.
-- Handoff (v4-save-paths-data-loss-fix, 5.20 nhóm A):
   - Done: nhóm A 5.1–5.20: migration `013_kpi_adjustments_soft_delete`; máy chủ lưu người tạo/cập nhật, `POST /api/v4/kpi-adjustments/:id/status` (lý do từ chối nằm trong lịch sử, ghi chú giữ nguyên), `DELETE /:id` xóa mềm, `expectedVersion` → 409, chặn tự duyệt; client `src/lib/kpiAdjustments/{adjustmentsApi.js,createStore.js}` gọi API và chỉ đổi cache sau khi máy chủ xác nhận; hook `useKpiAdjustmentForm` chờ lưu, hook mới `useKpiAdjustmentStatusActions` (duyệt hàng loạt báo "Đã duyệt X/Y phiếu."), nút theo quyền ở danh sách; cờ `FIXED_GROUPS.A = true`; test chặn thêm `kpi_adjustments_v1`.
   - Verify: CP-2 client 20 file / 201 pass (9 skip có sẵn), server 11 file / 82 pass; typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error (41 warning); `lint:server-v4` 0 error (2 warning); `pnpm test:safe:all` exit 0, 567 file, 3387 pass / 10 skip / 0 fail; `build:server-v4` exit 0; `run-migration` appliedCount 1, actualVersion 13, compatible true, runtimeRW verified; `PARITY_RESULT ok` (a-after, a-final vs a-before); `COUNTS_RESULT ok` trước và sau nghiệm thu (`kpi_adjustments_deleted` 0); `ACCEPT_RESULT ok` cho save / verify / verify sau khởi động lại API / failure / cleanup (bản API).
   - Risk: (1) chưa nghiệm thu trên trình duyệt thật (không chạy Playwright theo yêu cầu của Lan); hành vi giao diện có vitest. (2) Cài đặt Điểm KPI +/- trên stack test đang BẬT duyệt tự động (có từ 21/11); script nghiệm thu tạm tắt rồi khôi phục nguyên nội dung, riêng cột `updated_at` của dòng `config_documents` đổi do trigger. (3) Báo cáo KPI phía máy chủ chưa được kiểm có đọc phiếu vừa duyệt hay bản tổng hợp cũ (script chỉ kiểm danh sách và tổng điểm đã duyệt qua `GET /api/v4/kpi-adjustments?month=`).
   - Decision: xem ghi chú dưới task 5.20 trong tasks.md (thứ tự kiểm tự duyệt/phiên bản, mã lỗi zod, sửa kiểm loại điểm, hộp thông báo nhiều dòng, máy chủ giả cho test client).
   - Next: task 6 nhóm B (6.1 migration 014). Chụp mốc `b-before` ở CP-6 nhóm B.
-- Handoff (v4-save-paths-data-loss-fix, 4.13 nhóm D, Devin tiếp quản từ Kiro):
   - Done: nhóm D 4.1–4.13: `packages/domain/src/importColumnIds.js`, module `server-v4/src/modules/ui-preferences/*`, route `/api/v4/ui-preferences/import-columns`, shared-sync đọc cấu hình cột theo tài khoản, `src/lib/uiPreferencesApi.js`, store/hook cấu hình cột chờ máy chủ; cờ `FIXED_GROUPS.D = true`. Thêm bản nghiệm thu nhẹ `.cutover/accept-save-paths-d-api.mjs` (chỉ API). Sửa kèm lỗi có sẵn: xóa tài khoản ở PostgreSQL trả 200 nhưng dòng vẫn `active` (`postgresAuthStore.ts` `saveAccounts` chỉ upsert) + test `tests/server-v4/postgresAuthStoreDeleteAccount.test.js`.
   - Verify: CP-2 client 12 file / 164 pass, server 8 file / 43 pass; typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error (41 warning); `lint:server-v4` 0 error (2 warning); `pnpm test:safe:all` (lượt 13:30 của Kiro, mã client không đổi sau đó) 559 file, 3305 pass / 10 skip / 0 fail; sau sửa auth: `pnpm test:safe:server` 119 file, 952 pass / 1 skip / 0 fail; `build:server-v4` exit 0; `run-migration` appliedCount 0, compatible true, runtimeRW verified; `PARITY_RESULT ok` (d-after, d-final vs d-before); `ACCEPT_RESULT ok` cho save / verify / verify sau khởi động lại API / failure / cleanup (bản API); xóa tài khoản tạm: status `deleted`, đăng nhập lại 401.
   - Risk: (1) chưa nghiệm thu trên trình duyệt thật (bản Playwright dừng ở bộ chọn tiêu đề cột, Lan yêu cầu bỏ Playwright vì lag); hành vi giao diện mới chỉ có vitest. (2) `COUNTS_RESULT` cuối `ok:false` chỉ ở `team_members_id_hash`: mở giao diện làm tạo lại dòng Tổ đội với mã mới (xem ghi chú trước task 7 trong tasks.md); số dòng không đổi, chưa mất dữ liệu vì `mst_assignments` 0 dòng. (3) Mốc dữ liệu stack test vẫn rỗng ở ba khóa nên Property 7 chưa có gì để so.
   - Decision: nghiệm thu stack test dùng script chỉ gọi API cho các nhóm sau; đã xóa thẳng bằng SQL dòng tài khoản tạm `accept-sp-staff` còn sót trên DB test (dữ liệu thử do phiên này tạo); tài khoản đã xóa giữ dòng với `status = deleted` (không xóa cứng) để không đụng khóa ngoại.
   - Next: task 5 nhóm A (5.1 migration 013). Trước CP-6 nhóm A chụp lại mốc `a-before` (mốc `d-before` có hash Tổ đội cũ).
-- Handoff (v4-save-paths-data-loss-fix, 3.6):
   - Done: `src/lib/v4WriteRequest.js` (`requestV4Json`, `V4WriteError`, bảng câu lỗi tiếng Việt) + `tests/v4WriteRequest.test.js`; `server-v4/src/http/zodErrorMessage.ts` (`firstZodIssueMessage`) + `tests/server-v4/zodErrorMessage.test.js`; khung chặn `tests/v4SavePathsWriteGuard.test.js` (danh sách đang áp dụng rỗng); script ignored `.cutover/save-paths-counts.mjs`, `.cutover/probe-save-paths-parity.mjs`, `.cutover/accept-save-paths-lib.mjs`; `.cutover/ui.json` cổng 5175→4180.
   - Verify: CP-2 client 6 file / 66 pass, server 3 file / 19 pass; typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error (41 warning); `lint:server-v4` 0 error (2 warning); `pnpm test:safe:all` exit 0, 554 file, 3265 pass / 10 skip / 0 fail; `build:server-v4` exit 0; `run-migration` appliedCount 0, compatible true, runtimeRW verified; `PARITY_RESULT ok` (baseline-after vs baseline-before), `COUNTS_RESULT ok`; probe shared-sync: năm khóa GET 200 / PUT 404 / unchanged.
   - Risk: mốc dữ liệu stack test rỗng ở ba khóa (kpi_adjustments 0, kpi_rule_sets 0, mst_assignments 0) nên so Property 7 chưa có phần tử để so; build gồm cả thay đổi chưa commit ở `server-v4/src/modules/declarations/*` (không thuộc spec này).
   - Decision: `dist/server-v4` cũ hơn HEAD (07:48 < commit server 08:11) nên build trước CP-6 và dùng chính bản build đó cho CP-7 (cây server không đổi sau build); mốc `baseline` ở `.tmp/save-paths-counts-baseline-before.json`, `.tmp/save-paths-parity-baseline-before.json`; `save-paths-counts` thêm `mst_assignments_bounded` (design mục kiểm tra 3).
   - Next: task 4 nhóm D (4.1 chuyển mã cột sang `packages/domain`).
-- Slice trước (bead cng-0jr, epic, P1, vẫn in_progress) — spec `import-area-redesign` (`.kiro/specs/import-area-redesign/`)
-- Title (cng-0jr): import-area-redesign — Nhập liệu tờ khai (chốt spec + commit cục bộ)
-- Status: spec `import-area-redesign` mục 1–16 xong (16.1–16.5; bead `cng-p37`, `cng-6u2`, `cng-ebm` đã đóng); spec `import-dates-and-dedup` nhóm 1–9 xong (9.3: commit cục bộ 11 commit, chưa push). Follow-up epic: `cng-0jr.7`, `cng-0jr.10`, `cng-0jr.11` (epic giữ in_progress).
-- Last updated: 2026-11-25 (9.3)
-- Handoff:
   - (a) Spec xong mục 1–13: server-v4 (transaction `postgresTransaction.ts`, plan/preview `declarationsImportPlan.ts`/`declarationsImportPreviewPayload.ts`, job list, lifecycle delete/restore/duplicates, route mới, parser 8MB `largeBodyParser.ts`, migration 012); frontend `src/components/importWorkspace/` (workspace + wizard + cài đặt + lịch sử), mọi đường ghi chuyển sang `/api/v4/declarations/imports/*` (`src/lib/declarationsWriteApi.js`), xóa UI/hook ECUS cũ.
   - (b) Lỗi sửa khi nghiệm thu: migration `012_declaration_events_audit_no_fk.ts` bỏ FK `declaration_events` (audit sau khi xóa); khóa tờ khai không chi nhánh; key React trùng ở bảng Kiểm tra (`${key}#${index}`); tab bị tràn ở 375px; nhãn cột "Trường thay đổi" (key thật của server + hàng Thêm mới hiện "Tờ khai mới", `tests/importWizard.review.test.tsx`).
   - (c) `DeclarationsController.ts` → `declarationsController.ts` (git mv, `cng-on4`).
   - (d) Fix test có sẵn: rulesEditor, appDashboardLanding, operatorWorkflowPanels, ecus-bridge healthEndpoint, verify-legacy-parity, staleDataAlertThreshold, ecusErrorClassification (bug thay thế chuỗi chứa `$&` trong `src/lib/ecusErrorClassifier.ts`).
   - (e) Nghiệm thu thực tế trên DB cutover: ECUS 7 ngày fetched 546; file-preview + file-commit; delete/restore/duplicates qua API mới.
   - (f) Cần làm tiếp: `cng-0jr.7` áp migration 012 ở mọi môi trường (P1); `cng-0jr.10` QA tay 375/768/1024/1440; `cng-0jr.11` docs lịch sử nhắc file cũ; `cng-y5s` trả owner bảng DB test; `cng-2d6` vẫn mở (chưa sửa `normalizeTimestamp`).
   - (g) Bead đóng: `cng-0jr.1..cng-0jr.5`, `cng-on4`, `cng-6va`. `scripts/check-bd-consistency.mjs` không còn lọc `--type task` để epic làm Active Slice được.
   - (h) Môi trường test: Docker `kpi-cutover-db` cổng 5433; API 5001 qua `.cutover/start-api.ps1`; UI 5175 qua `.cutover/run-ui.ps1`; secret chỉ ở `.env.cutover.local` (ignored).
   - (i) Task 14.7 (xong, đã commit cục bộ ở 16.1): tab đang chọn + menu Cấu hình nguồn dùng `text-ds-text-primary` + gạch chân/viền accent + đậm (brand ghi đè `--ds-accent-strong`=#d97706); `normalizeEcusConnectionDraft` trong `EcusConnectionForm.tsx`; `.env` `VITE_API_BASE` 6000→5000; `vite.config.js` `server.watch.ignored` thêm evidence/.cutover/.kiro/docs/...; test `tests/viteConfig.watch.test.js`. Playwright accessibility-admin: phần import qua axe, fail ở selector cũ `#app-tab-root-mst` (pre-existing, bead `cng-yj3`).
   - (j) Mục 14 (đã commit cục bộ ở 16.1, chưa push): 14.1 2 console error (`cng-0jr.9`); 14.2 tab Danh sách trống sau import; 14.3 chi tiết "Cập nhật" trong Lịch sử nhập; 14.4 viết lại `sync-flow.spec.js` + baseline import; 14.5 teams/HQ store dùng `withPgTransaction` (`cng-0jr.6`); 14.6 build prod trắng trang (vendor-radix); 14.7 tương phản tab, `connection.options`, `.env` 5000, vite watch ignore; 14.8 sửa spec Playwright lỗi thời (accessibility-admin `mst-hq`, hq-agency, team-management, account-management, report-viewer, lazy-tab-shell, ui-shell-sidebar, adjustments-health, runtime-import-reporting-smoke) + `utils.js` (race nhóm sidebar compact, `dismissAppAlert`, mật khẩu admin qua env `PLAYWRIGHT_ADMIN_PASSWORD`) + `fixtures.js` seed roster (hết PUT thật ra http://localhost → 405).
   - (k) Bug app sửa ở 14.8 (kèm vitest): `EcusConnectionForm`/`EcusSourcePanel` chữ thành công `text-ds-success-text`; Dashboard thẻ tổng hợp lệch (`.ds-card + .ds-card` margin) và pie 0 điểm tô kín màu cam; TeamManager thiếu 8 key i18n (hiện "team.tab.members") + cột phải bị cắt (`min-w-0`); 11 key i18n thiếu khác (export/health/rules/adjustments/audit/backup) + test quét toàn `src/components` (`tests/i18n.componentKeys.test.js`); ExportAuditReport "Mới nhất::" + form lọc 5 cột cắt ô ngày (container query); `AccountDeleteDialog` thiếu khoảng trắng; `KPIAdjustmentsWorkflowPanel` trùng id `app-tab-root-adjustments`.
   - (l) Visual baseline mới (đã xem ảnh): dashboard/teams/reports/accounts + import cập nhật; visual cố định ngày bằng `page.clock.setFixedTime`. Script: `.tmp/vite-dev-4180-14-8.ps1`, `.tmp/run-runtime-148.ps1` (ignored).
   - (m) Task 16.1 (dọn rác + commit cục bộ, KHÔNG push): commit `2525863` (14.1/14.2), `9a7486d` (14.3), `9180cd4` (14.5), `01268d6` (14.6), `85121b9` (14.7/14.8 app), `5bba7b5` (Playwright + baseline), `d2e1fc4` (fix false positive property guard decision matrix, seed -2849855 làm hook fail), `af75653` (xóa rác tracked + `.gitignore`), rồi commit docs. Đã `git rm`: build.log, backend-log.txt, eslint.txt, git_log_output.txt, reporting-test.json, tmp_fix.cjs, patch.mjs, scripts/dump-ecus-config.cjs, scripts/fix-i18n-tests.mjs, `.vs/`. Giữ (chưa xóa, cần quyết định): test-output.txt (review ui-ux-2026-05-06 trích), patch.cjs (vá tay react-compose-refs trong node_modules), scripts/check-sql-info.cjs, `data/storage.sqlite` (đề xuất `git rm --cached` + ignore). `.tmp/` chỉ còn review15, accept-updates-state.json (cleanup 14.3), 2 script 14.8. Hook post-commit `gitnexus:refresh` lỗi ERR_DLOPEN_FAILED (native module).
   - (o) Spec `import-dates-and-dedup` (`.kiro/specs/import-dates-and-dedup/`, chưa commit): nhóm 1–5 đọc ô Excel theo giá trị, map dòng + file mẫu, server kiểm ngày/số tờ khai + gộp lệch nhánh + giá trị rỗng không ghi đè + `severity`/cảnh báo, MST `classifyMst` + hỏi "Vẫn lưu", bước Kiểm tra tách "Cảnh báo"; nhóm 7–8 sửa lỗi phát hiện khi làm và nghiệm thu (bead `cng-2bc`, `cng-uj0`, `cng-9d3`, `cng-i5p` đã đóng); 9.1 lệnh test an toàn (mục n). Nghiệm thu thật 8/8: `evidence/import-dates-and-dedup/acceptance.json`. Dữ liệu thử "LIST COMMIT 14.2" trên DB cutover GIỮ LẠI theo yêu cầu người dùng, xóa khi hoàn thiện toàn hệ thống.
   - (p) Task 6.2 (2026-11-23): (1) `apps/ecus-bridge/src/syncScheduler.js` — `computeNextSyncAt(task)` gọi `task.getNextRun()` của chính task cron (node-cron 4.2.1 bỏ qua `{scheduled:false}` và không có `nextDate`, nên cách cũ mỗi `getStatus()` để lại 1 task chạy ngầm và `nextSyncAt` luôn null); `destroy()` thay `stop()` để gỡ task khỏi registry; test `tests/apps.ecusBridgeSyncScheduler.test.js` (node-cron giả) + mới `tests/apps.ecusBridgeSyncScheduler.nextRun.test.js` (node-cron thật, đồng hồ giả); property `syncConcurrencyGuard` "truly discarded" chập chờn khi đồng hồ giả đúng mốc giây → đặt giữa giây. (2) Khóa shared-sync v4 không nhận (`writeSharedSyncValue` chỉ `team_roster_v1`, `kpi_command_center_pins_v1`): probe API + UI Quy tắc KPI (báo "Đã lưu", PUT 404, tải lại mất) — `evidence/import-dates-and-dedup/shared-sync-audit.json`, script `.cutover/probe-shared-sync-{keys,ui}.mjs`; bead P1 `cng-g72` (Điểm KPI +/-), `cng-stx` (Quy tắc KPI), `cng-il0` (Gán MST), `cng-b19` (cấu hình cột Danh sách). (3) `cng-04x` đóng (generator map `-0`→`0`); `cng-jan` đóng (đã sửa ở 7.2); 12 bead mục hoãn Notes (xem `docs/open-backlog.md`). UI vite 5175 bị Windows giữ chỗ (dải 5141–5240) → dùng 4180.
   - (n) Quy tắc test nặng (task 9.1 `import-dates-and-dedup`, 2026-11-23, chưa commit; chi tiết `docs/operations/heavy-test-runs.md`): agent luôn dùng `pnpm test:safe` / `test:safe:server` / `test:safe:all` / `build:safe` (lô tuần tự, ≤4 fork, heap 2 GB/fork, khóa `.tmp/heavy-run.lock`, log `.tmp/test-runs/`); không chạy hai lượt test/build nặng cùng lúc (mã thoát 2 = đang có lượt khác, chờ); Playwright `--workers=1` (mặc định cục bộ); không chạy song song nhiều sub-agent có bước test nặng.
   - (q) Task 9.2 (2026-11-25, chưa commit — 9.3 commit): quét mồ côi bằng đồ thị import + chuỗi đường dẫn (`.tmp/orphan-graph-9-2.mjs`; danh sách xóa `.tmp/deleted-9-2-code.txt`). Xóa 79 file tracked (309 KB): 21 primitive `src/components/ui/*`, `CollapsibleCard`, `ConflictResolutionDialog`, hook `useDestructiveConfirm`/`useEditPermission`/`useFieldValidation`/`useFormFeedback`/`useOnlineStatus`/`useQuickSearchFavorites`/`useReportQuickSearchFavorites`, lib `crdtTracker`/`ecusErrorClassifier`/`ecusTypes`/`ecusMstBadge`/`ecusTimeoutUtils`/`fetchWithRetry`/`fieldValidation`/`prefetchManager`/`storageSyncErrors`, cả `src/lib/rules/` (barrel + rulesCore/Calculation/Presets/Validation), cả `src/lib/stores/`, `src/tokens/index.ts`, legacy `server-v4/src/modules/ai/{ai.constants,aiChatHistoryStore,aiLegacyRoutes}.js` + `alerts/alertsLegacy{Domain,Routes}.js` (chỉ `server/index.js` đã gỡ từng dùng), `scripts/check-sql-info.cjs`, kèm 21 file test riêng. Đổi chữ ký (người dùng duyệt): `useDataImporterReviewActions` bỏ option `markDeclRowsReviewed`/`unmarkDeclRowsReviewed` (+ `useDataImporterWorkflowSession`, `useDataImporterSessionController`, 2 test); `useRulesEditorWorkflow` bỏ state `historyCollapsed`. Gốc repo: xóa `test-output.txt`, `patch.cjs` (không script nào gọi; compose-refs 1.1.2 cài sẵn không vá, test vẫn xanh), `nhan` (0 byte), `findings.md`/`progress.md`/`task_plan.md`; `git mv` sang `docs/archive/`: `Checklist.md`, `i18n-summary.md`, `ux_system_audit.md`; ghi chú ở `reviews/ui-ux-2026-05-06/01-current-state.md`, `docs/windows-sql2008-assessment.md`, `docs/gemini-review-v1-factcheck-2026-03-25.md`. Ignored: `.tmp/` 4,3 MB→1,6 MB (probe-storage-keys, log 16.4, log h1-audit, test-runs cũ, cng-uj0-probe), `.cutover/` 33→20 file (probe một lần + log), `test-results/`. Giữ: `server-v4/src/cutover/*`, `migration/*`, 5 module chưa nối dây (`cng-cdr`), `saveReportSchedule`/`deleteReportSchedule` (mock API test dùng), `evidence/**` (xlsx/csv ~150 KB là đầu vào/đầu ra kịch bản trong acceptance.json), `.tmp/review15`, `grid-check-16-4`, `h1-audit/*.pw.js`, state file nghiệm thu, `data/storage.sqlite`. Bead mới: `cng-cdr`, `cng-hkb` (21 dependency không còn import), `cng-6nq` (P2: `test:safe:all` bỏ sót ~51 file test).
   - (r) Task 9.3 (2026-11-25): bước 0 sửa `cng-6nq` (CLOSED): `test:safe:all` thêm nhóm `rest` = file của `vite.config.js` (qua `vitest list --filesOnly`) không thuộc server (`tests/server-v4`) và frontend (`vitest.frontend.config.mjs`), chạy bằng config mặc định, tự chia 2 lô, `--exclude` file lọt luật chuỗi con; lệch phân nhóm hoặc tổng file ≠ config mặc định → mã 1; lệnh mới `pnpm test:safe:rest` (`scripts/lib/testSafeCore.mjs` `partitionTestFiles`/`planGroupShards`). Quét secret 167 file text/xlsx sẽ commit (mật khẩu admin từ `.env.cutover.local`, `7BKu…`, connection string có mật khẩu, bearer/JWT/`ghp_`): 0 khớp; 61 ảnh PNG không quét được nội dung. Commit theo chủ đề (hunk tách bằng `git apply --cached` cho `src/lib/importer.js`, `tests/dataImporter.test.js`, `src/lib/storeRuntime.js`): `97dd853` export báo cáo, `c89c1df` h1 + baseline + `evidence/h1-audit`, `9bf014a` xóa code chết + archive, `82370cf` đọc ô Excel theo giá trị, `3982541` cột nhân viên/tổ đội + regex + file mẫu + F2, `31f9bd1` server-v4 import, `ae55479` MST, `2d91eda` Cảnh báo ở bước Kiểm tra, `b45e1c4` ghi storage/scheduler/test chập chờn, `349426c` lệnh test an toàn, rồi commit docs (spec, sổ tay, backlog, `evidence/import-dates-and-dedup/`). Hook pre-commit pass mọi commit; post-commit `gitnexus:refresh` lỗi `ERR_DLOPEN_FAILED` (không đổi file).
   - (s) Hướng dẫn agent (2026-11-25, chưa commit): `AGENTS.md` viết lại (142 dòng, 11,7 KB < 16 KiB của Devin) từ bộ kit đề xuất + sửa theo repo thật: mục Role (Lan là product owner không biết code, trả lời tiếng Việt, chỉ hỏi quyết định nghiệp vụ, lỗi nhỏ thì sửa luôn, không push), mô tả dự án, lệnh đối chiếu `package.json`, quy tắc test nặng, cấm `git stash`/worktree/junction `node_modules`, GitNexus offline thì kiểm kê tĩnh, test stack, sub-agent. `CLAUDE.md` = `@AGENTS.md`. GitNexus chạy với `--skip-agents-md` (`scripts/gitnexus-refresh.mjs`, `package.json` `gitnexus:analyze`, test `tests/gitnexus-refresh.test.js`). Global: 4 agent `planner`/`coder`/`reviewer`/`user-proxy` ở `~/.kiro/agents/` và `~/.claude/agents/`, steering `~/.kiro/steering/working-with-lan.md`, khối `lan-workflow` trong `~/.claude/CLAUDE.md` và `~/.codex/AGENTS.md` (bản sao lưu `.bak-20261125`). Thư mục kit đã xóa sau khi áp dụng.
-- Done: 16.1–16.5; spec `import-dates-and-dedup` nhóm 1–9 (9.3 commit cục bộ), 6.1, 6.2 (scheduler hết rò rỉ task, audit khóa shared-sync, sổ tay/backlog/bead).
-- Verify (9.3, 2026-11-25): typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error (41 warning); `lint:server-v4` 0 error (2 warning); `build:safe` PASS; `pnpm test:safe:all` 544 file = server 111 + frontend 388 + rest 45, 3123 pass / 10 skip, 0 fail; hook mỗi commit: bd:check OK, server-v4 111 file / 882 pass, 4 file vitest 91 pass.
-- Risk (9.3): commit trung gian chưa build/test riêng (hook chạy trên cây làm việc đầy đủ); evidence ~6 MB ảnh; chưa push.
-- Decision (9.3): tách hunk khi một file mang nhiều chủ đề; F2 vào commit map dòng (cùng file test với file mẫu); lưới Tailwind `_` + ExportAuditReport một cột vào commit h1; `vite.config.js` (7.5 + pool) vào commit lệnh test an toàn.
-- Verify (9.2, 2026-11-25): typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error (44→41 warning); `lint:server-v4` 0 error (2 warning); `build:safe` PASS; `pnpm test:safe:all` 499 file / 2830 pass / 10 skip, 0 fail (6.2: 509/2938; giảm do xóa test riêng của code chết); quét lại: 705 file sống không đổi.
-- Verify (6.2, 2026-11-23): 3 file test scheduler chạy 5 lần liên tiếp pass; typecheck frontend + server-v4 exit 0; `pnpm lint` 0 error (44 warning); `lint:server-v4` 0 error (2 warning); `pnpm test:safe:all` 509 file / 2938 pass / 10 skip, 0 fail.
-- Risk: Playwright `--workers=1`.
-- 16.2 (`cng-p37`, xong 2026-11-21, chưa commit; bead CLOSED): nút header "Xuất báo cáo" = `src/components/reporting/ReportViewerExportMenu.tsx` (ExportDropdown + icon Lucide) → Excel "Tổng hợp"/"Chi tiết" (`xlsx`), CSV BOM (bảng Tổng hợp), PDF qua `printReport` + `src/print.css` (`html.kpi-report-printing`, chỉ in `[data-report-print-root]`, A4 ngang). Dữ liệu: `reportViewerExportModel.js` (kỳ, nhân viên/tổ đội đang chọn, cột đang bật); file: `src/lib/reportExport/clientFileExport.js`. Test: `tests/reportViewerExportModel.test.js`, `tests/reportClientFileExport.test.js`, `tests/ReportViewerExportMenu.test.tsx`, Playwright `report-viewer.spec.js` (tải xlsx/csv thật). Deferred: export client không ghi export audit.
-- 16.3 (`cng-6u2`, xong 2026-11-21, chưa commit; bead CLOSED): quy ước "shell sở hữu h1" — thanh trên `AppShellFrame` là h1 duy nhất = nhãn menu (eyebrow = nhóm menu); brand "KPI Command" thành `<p>`; shell bọc nội dung bằng `ShellPageTitleContext` (`packages/ui/src/pageTitleContext.ts`) → `PageLayout` không render tiêu đề, `PageHeader` (prop mới `variant`, mặc định `page`) chỉ còn hàng back/meta/actions (tên trang `hidden print:block` cho PDF), `variant="section"` = h2 (`ExportAuditReport embedded` ở Nhật ký + Báo cáo KPI). Bỏ h1 riêng ở `ReportCenterPanel.jsx`, `KPIAdjustmentsWorkflowPanel.jsx`. Menu "Import Data" → "Nhập liệu tờ khai" (`appShellNavigation.ts`, tabLabel `KPICalculator.tsx`). Bằng chứng: `evidence/h1-audit/before|after.json` + ảnh 12 tab (sau: mỗi tab 1 h1 = nhãn menu). Test: `tests/PageHeader.test.tsx`, `tests/pageLayout.test.tsx`, `tests/appShellFrame.test.jsx`, `tests/importWorkspace.removedControls.test.tsx`, `tests/operatorWorkflowPanels.test.jsx`, Playwright mới `tests/playwright/page-heading.spec.js`; 5 baseline visual cập nhật sau khi xem ảnh. Verify: typecheck frontend, lint 0 error, `pnpm test` 397 file xanh, Playwright mock 30/30 (`--workers=1`). Deferred ghi ở `docs/open-backlog.md` (chuỗi "Import Data" còn lại, 2 `<main>` ở Báo cáo KPI).
-- 16.4 (`cng-ebm`, xong 2026-11-21, chưa commit; bead đã CLOSED): xóa 25 file code chết (chỉ còn tham chiếu từ chính nó/test riêng): `reporting/{ReportCenter,ReportingDashboardOverview,ReportInsight,ReportExport,ReportingExecutiveSummaryPanel,reportingExecutiveSummaryModel}`, `workflows/MSTWorkflowPanel.jsx`, `audit-log/*` (+ 2 dòng re-export cuối `AuditLog.tsx`), `auditLog/*`, `account-manager/{AccountManagerHeader,AccountTableColumns,useAccountManager}`, `lib/stores/declStore.js` (+ dòng trong `stores/index.js`); test xóa kèm: `reportingDashboardOverview`, `reportingExecutiveSummaryPanel`, `auditLogComponents`, case MST trong `operatorWorkflowPanels`. Sửa: `ReportingPanels.tsx` (bỏ guide panel), `ReportViewer.tsx`, `AppShellFrame.tsx`, `AccountManager.tsx`, `RulesEditor.tsx`, `AiAssistantChatPanel.jsx`, `dataImporterFileCommit.js`, `declWriteStore.js` + caller `storeRuntime.js` + `tests/declWriteStore.test.js` (user duyệt đổi option). Grid v4 `_`: Support/DataHealthRollout/KpiAdjustmentGuidance; Nhật ký (`KPICalculator.tsx`) + export Báo cáo KPI (`ReportCenterPanel.jsx`) bỏ class chia cột vì chia thật làm ExportAuditReport bị cắt (ảnh `.tmp/grid-check-16-4/out/`). Spec Playwright tạm `.tmp/h1-audit/h1-audit.spec.js` → `.pw.js` (vitest gom nhầm). Verify: typecheck 2 bên, lint 0 error 70→45 warning, build, vitest 555/555 file (+32 file sau chỉnh layout), Playwright mock 30/30. Deferred: xem mục `cng-ebm` trong `docs/open-backlog.md`.
-- 6.1 `import-dates-and-dedup` (2026-11-21, chưa commit): nghiệm thu thực tế trên stack cô lập (5433/5001/5175) 8/8 kịch bản pass — `evidence/import-dates-and-dedup/acceptance.json` (+ `cleanup.json`, ảnh, file xlsx/csv); script `.cutover/accept-dd.mjs <snapshot|s1..s8|cleanup [apply]>` (ignored), probe review15 chạy qua `.tmp/review15/vitest.probe.config.mjs`. Sửa kèm test: mock xlsx thiếu `SSF` (`tests/e2e.login-import.test.jsx`); dòng ngày không đọc được báo nhầm "Thiếu số tờ khai" (`excelImportParsing.ts` + `pickRawDeclarationNumber` ở `importer.js`); Excel thiếu Loại hình đổi cờ Xuất khẩu (`mergeDeclarationRows`); unhandled rejection `hq_history_v1` 404 (`hqHistoryClient.js`); nhãn đè cột Công ty ở bảng Gán MST. Dọn: declarations 203→203, events 472→472, import_jobs 15→15, MST/HQ 0→0, alert state bỏ 5 key thử. Follow-up: `cng-9d3`, `cng-i5p`, `cng-2bc`, `cng-uj0` (đã sửa ở 8.1, CLOSED). 6.2 xong (mục p).
-- Decision: spec lỗi thời do UI đổi có chủ đích thì cập nhật spec giữ ý nghĩa nghiệp vụ; lỗi hệ thống thiết kế rộng (h1 trùng `cng-6u2`) và code chết (`cng-ebm`) để bead riêng. Commit cục bộ theo chủ đề (16.1), chưa push. 6.2: khóa shared-sync cần endpoint v4 mới hoặc đổi luồng (Điểm KPI +/- thiếu DELETE, Quy tắc KPI chỉ có draft+activate, Gán MST không có API ghi, cấu hình cột chưa có nơi lưu) → chỉ mở bead P1, không sửa. Quyết định còn mở: ô số `46208` không định dạng ngày hiện báo `invalid_date` (`cng-q2t`).
-- Next: push khi người dùng yêu cầu; sau đó P1 `cng-9tac`, `cng-0jr.7`.
## Previous Active Slice (Task 7.4 v4-production-write-cutover)

-- Bead: spec v4-production-write-cutover / Task 7.4 [CODE — R6.4 completion record] production-cutover completion recorder + acceptance test
-- Title: cutover-completion-recorder
-- Status: done (`tests/server-v4/cutoverCompletionRecorder.test.js` PASS 14 FAIL 0; `pnpm run typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 7.4 [CODE] hoan tat, ADDITIVE hoan toan. Them module MOI `server-v4/src/cutover/completionRecorder.ts` (~420 dong < 800) — ham THUAN, deterministic, KHONG I/O, KHONG doi signature symbol cu. Export `recordCutoverCompletion(input) -> CompletionOutcome` ({recorded:true, record} | {recorded:false, unmet[]}), `reconcileGroupSets`, `isRecorded`, types `CutoverCompletionRecord`/`CompletionRejectReason`/`CompletionUnmetCondition`. Logic (R6.4 + Property 14):
   - Doi chieu DECLARED (plan.rolloutGroups) vs ACTUAL (machine.listGroups): reject `missing-group` (thieu) + `undeclared-group` (du); SHORT-CIRCUIT truoc health/gate vi projectEnvironmentHealth goi machine.stateOf tren moi declared group.
   - Moi declared group phai `postgres-primary` + route `postgres`; con sqlite/dual-write/rollback -> `group-not-postgres-primary`/`group-route-not-postgres`.
   - Env health phai `ready` (tai dung `projectEnvironmentHealth` 6.1) -> else `environment-not-ready`.
   - Final fresh gate phai pass (tai dung `evaluateFreshGate` 6.3) -> map missing/stale/cross-target/blocked/degraded thanh `fresh-gate-not-passed` (giu redacted detail).
   - Record freeze (immutable), lien ket planId/targetEnvironmentId/completedAt/releaseApprover/correlationId + groupRoutes(+transition evidence)/environmentHealth(+snapshotHash)/freshGate(+gateHash+satisfiedEvidenceIds). Empty plan -> `no-declared-groups`. Unmet audit redacted (assertRedactedPayload).
-- Verify: `pnpm run typecheck:server-v4` exit 0; `rtk vitest run tests/server-v4/cutoverCompletionRecorder.test.js` = PASS (14) FAIL (0). CHI code/test cuc bo — KHONG chay `pnpm lint`/`pnpm build` toan repo (tranh timeout), KHONG commit/push, KHONG operator/provisioning, KHONG DB/secret that.
-- Next ready slice: Checkpoint 8 (final release checkpoint) — chi chay sau khi CA 7.3 + 7.4 xong (nay du). Checkpoint 8 la operator/release-owner action (typecheck/lint/build full, PBT 1-13, integration suite, operator evidence, commit/push) — coding agent KHONG thuc hien operator action/commit/push.

### Static blast-radius inventory (Task 7.4 — additive, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/completionRecorder.ts` | new module (additive, pure) | 0 (chua ai import; wiring point cho checkpoint 8) | LOW |
| `tests/server-v4/cutoverCompletionRecorder.test.js` | new test file | 0 | LOW |

Additive -> 0 d=1 broken. Chi *import* contract co san (cutoverControlPlane 1.1, healthProjection 6.1, freshGateEvaluator 6.3, rolloutStateMachine 4.1); khong sua/rename symbol nao.
| `server-v4/src/cutover/freshGateEvaluator.ts` (`evaluateFreshGate`, types) | consumed read-only, khong sua signature | 0 broken | LOW |
| `server-v4/src/cutover/cutoverControlPlane.ts` (`CutoverPlan` type) | import TYPE-only, khong sua | 0 broken | LOW |

Ket luan: 100% additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL; tai dung fresh-gate evaluator 6.3 read-only.

## Previous Active Slice (Task 7.1)

-- Bead: spec v4-production-write-cutover / Task 7.1 [CODE] Wire runtime path (feature/config gates) + final no-fallback validator
-- Title: cutover-runtime-wiring-final-no-fallback-validator
-- Status: done (`tests/server-v4/cutoverRuntime.test.js` PASS 22 FAIL 0; `typecheck:server-v4` exit 0 truoc va sau)
-- Last updated: 2026-05-13
-- Handoff: Task 7.1 [CODE] hoan tat, ADDITIVE hoan toan. Them module MOI `server-v4/src/cutover/cutoverRuntime.ts` (~360 dong < 800) + test `tests/server-v4/cutoverRuntime.test.js`. KHONG sua signature `buildV4App`/`startApiServer`/`createRuntimePersistence`/`resolveServerV4Config` — chi import TYPE tu `config/server-v4-config.ts` va compose cac component thuan da build (RolloutStateMachine/WriteRouter/createRouteTable Task 4.1, projectEnvironmentHealth 6.1, createAlertAdapter 6.1, evaluateFreshGate 6.3, evaluateImporterWriteGuard 5.1). API chinh:
   - `composeCutoverRuntime(input)`: feature gate OFF mac dinh (`cutoverEnabled !== true`) => tra `{enabled:false, reason}` => hanh vi runtime hien tai KHONG doi. Khi ON => wire stateMachine/router/routeTable/alertAdapter + method `projectHealth`/`evaluateGate`/`guardImporterWrite`.
   - `isCutoverRuntimeEnabled` / `parseCutoverEnabledFlag` (parse '1'/'true' -> true, else false).
   - `validateFinalNoFallback(config)`: fail-closed, tra TAT CA violation. Reject MODE_NOT_POSTGRES / LEGACY_SQLITE_FALLBACK_ENABLED / MISSING_POSTGRES_URL / DBFILE_DEMANDED_FOR_PRIMARY.
   - `assertFinalNoFallback({config, groups})`: throw khi CO group `final-postgres-only` ma config con duong ve SQLite; no-op khi khong co group final.
   - `checkSqliteRetirementReady(...)`: REPORT-ONLY, chi phat `retirement-ready`/`not-ready`+unmet; KHONG xoa file/data.
-- Verify: `rtk vitest run tests/server-v4/cutoverRuntime.test.js` = PASS (22) FAIL (0); `pnpm exec vitest run ... --reporter=basic` = 22 passed; `pnpm run typecheck:server-v4` exit 0 (truoc + sau). Chi code/test cuc bo — KHONG commit/push, KHONG operator/provisioning action, KHONG DB/secret that.
-- Next ready slice: Task 7.2 [CODE — Integration] isolated PostgreSQL integration/smoke suite (dung target isolated, khong production target/secret). Optional wiring point: goi `assertFinalNoFallback`/`composeCutoverRuntime` tu `startApiServer`/`buildV4App` khi operator bat feature flag (chua lam — additive, ngoai scope 7.1).

### Static blast-radius inventory (Task 7.1 — additive, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/cutoverRuntime.ts` | new module (additive) | 0 (chua ai import; optional wiring point de mo) | LOW |
| `tests/server-v4/cutoverRuntime.test.js` | new test file | 0 | LOW |
| `config/server-v4-config.ts` (`ServerV4Config`/`ServerV4PersistenceMode`) | import TYPE-only, khong sua | 0 broken | LOW |
| cutover components (rolloutStateMachine/healthProjection/alertAdapter/freshGateEvaluator/declarationMigrationGuard) | consumed read-only, khong sua signature | 0 broken | LOW |

Ket luan: 100% additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL; KHONG doi signature runtime hien co.

## Previous Active Slice (Task 6.6)

-- Bead: spec v4-production-write-cutover / Task 6.6 [CODE — PBT] Property 9 (Fresh gate complete/fresh/fail-closed)
-- Title: cutover-fresh-gate-complete-fresh-fail-closed-pbt-property9
-- Status: done (PBT `freshGateCompleteFreshFailClosed.property.test.js` PASS 4 FAIL 0, numRuns=200 (>100) moi property; `typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 6.6 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/freshGateCompleteFreshFailClosed.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `evaluateFreshGate`/`evaluateGroupGate`/`classifyEntry`/`buildApprovalAudit` + hang `ENVIRONMENT_REQUIRED_KINDS`/`GROUP_REQUIRED_KINDS`/`DECLARATION_REQUIRED_KIND` (freshGateEvaluator.ts Task 6.3) + `createCutoverPlan`/`createRolloutGroup`/`createEvidenceEntry`/`createInMemoryAuditEvidenceStore` (cutoverControlPlane.ts Task 1.1). Fake plan + evidence store thuan, KHONG DB that; timestamp = fc.integer/const ms + new Date(ms).toISOString(); id an toan ([a-z][a-z0-9]{0,7}) de tranh redaction false-positive. Co ORACLE doc lap (`oracleClassify`/`oracleEvaluateKind`/`oracleGroupAuthorized`) tinh lai tu spec, KHONG tai su dung source.
   - 9a (gate ⟺ oracle): sinh 1..4 group unique + declaration flags/group + 0..24 entry spec (kind bat ky trong ca 3 nhom required, status pass/blocked/degraded, plan A/B, target prod/stage, collectedAt bucket fresh/at-start/before-start/future/too-old, group-scoped hoac plan-wide). Entry ngoai scope (plan!=A hoac target!=prod) KHONG append (store scope-keyed) => oracle cung bo qua. Assert: gate.pass ⟺ (co group ∧ moi group authorized theo oracle); moi group authorized + unmet reason set (kind:reason) khop oracle; unmet co groupId+detail redacted; authorizedGroups ⊆ declared; approvalAudit.planId/target/evaluatedAt/authorizedGroups dung; flattened unmet == union.
   - 9b (adverse invalidate): seed full fresh passing set cho 1 group (co/khong declaration) roi INJECT them 1 entry adverse (blocked/degraded) fresh in-scope cho 1 targetKind (env-kind => plan-wide, group-kind => group-scoped). Assert group KHONG authorized va unmet cua dung targetKind mang reason = adverse (adverse thang passing entry cung kind).
   - 9c (classifyEntry ⟺ oracle): entry don qua moi to hop plan/target/status/freshness bucket; `classifyEntry` == `oracleClassify` (precedence cross-plan -> cross-target -> stale (NaN/<=start/future/too-old) -> blocked/degraded -> undefined).
   - 9d (empty plan + redaction): plan 0 group => pass=false, authorizedGroups=[]; `buildApprovalAudit` voi approver chua `password=...` => throw (redaction guard).
   - PBT chay den cung KHONG tim counterexample that -> KHONG cham source `freshGateEvaluator.ts`/`cutoverControlPlane.ts`. Tranh redaction false-positive: chi dung id alnum + detail `note:'ok'`, khong nhet token/secret vao payload.
-- Verify: `rtk vitest run tests/server-v4/freshGateCompleteFreshFailClosed.property.test.js --environment node` = PASS (4) FAIL (0); `pnpm exec vitest run ... --reporter=basic` = 4 passed; `pnpm run typecheck:server-v4` exit 0. Chi code/test cuc bo — KHONG commit/push, KHONG operator/provisioning action, KHONG secret that, output redacted.
-- Next ready slice: Task 7.x wiring (final postgres-only validator, integration/smoke, release gates) — Task 6 wave PBT (6.4/6.5/6.6) da xong.

### Static blast-radius inventory (Task 6.6 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/freshGateCompleteFreshFailClosed.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `freshGateEvaluator.ts` (`evaluateFreshGate`/`evaluateGroupGate`/`classifyEntry`/`buildApprovalAudit` + required-kind consts) | consumed read-only (khong sua signature) | 0 broken |
| `cutoverControlPlane.ts` (`createCutoverPlan`/`createRolloutGroup`/`createEvidenceEntry`/`createInMemoryAuditEvidenceStore`) | consumed read-only | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL.

## Previous Active Slice (Task 6.4)

-- Bead: spec v4-production-write-cutover / Task 6.4 [CODE — PBT] Property 11 (Health projection khong bao ready sai)
-- Title: cutover-health-projection-no-false-ready
-- Status: done (PBT `healthProjectionNoFalseReady.property.test.js` PASS 2 FAIL 0, numRuns=200 (>100) moi property; `typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 6.4 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/healthProjectionNoFalseReady.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `projectGroupHealth`/`projectEnvironmentHealth`/`handleHealthDashboard` (healthProjection.ts Task 6.1) + `RolloutStateMachine`/`routeForState` (Task 4.1) + `createCutoverPlan`/`createRolloutGroup`/`createEvidenceEntry`/`createInMemoryAuditEvidenceStore` (Task 1.1). Fake plan/state machine/evidence store thuan, KHONG DB that; timestamp = fc.integer + new Date(ms).toISOString(); id an toan redaction (chi [a-zA-Z0-9]).
   - Generator: nhieu group (1..5, groupId unique) x moi RolloutState (8 state) x overlayHealth (ready/degraded/blocked) x evidence per kind provisioning/schema/reconciliation (pass/degraded/blocked/missing) x bake (pass/degraded/missing) x guard (missing/allow-ready/off/block).
   - Property 1 (fields + no-false-ready): moi GroupHealthSnapshot co du field bat buoc (persistenceSource, guard/provisioning/schema/reconciliation/freshGate status, bake summary khi co, reason); non-relational route (!= postgres) KHONG BAO GIO ready (chi blocked/degraded); ready ⟹ postgres route AND 3 gating evidence pass AND overlay ready AND bake khong degraded AND guard khong block; input xau (blocked/unknown evidence, overlay blocked, guard block) ⟹ blocked; bake degraded ⟹ khong ready.
   - Property 2 (worst-of + dashboard): env health = worst-of across groups (HEALTH_RANK max); dashboard status 503 ⟺ blocked, nguoc lai 200; body === projectEnvironmentHealth; env ready ⟹ moi group ready + postgres.
   - Triage counterexample: (a) import bug — `routeForState` export tu `rolloutStateMachine.ts` khong phai `cutoverControlPlane.ts` -> sua import test. (b) over-constraint — source cho phep group `ready` khi bake evidence VANG MAT (bake chi fold vao health khi ton tai; freshGateStatus='unknown' la display-only) => bo assert `ready ⟹ freshGateStatus==='pass'` (loi test-logic, KHONG phai counterexample source). Khong sua source.
-- Verify: `rtk vitest run tests/server-v4/healthProjectionNoFalseReady.property.test.js` = PASS 2 / FAIL 0 (exit 0); `pnpm run typecheck:server-v4` exit 0. Chi code/test cuc bo — KHONG commit/push, KHONG operator/provisioning action, KHONG secret that.
-- Next ready slice: Task 6.6 [CODE — PBT] Property 9 (Fresh gate complete/fresh/fail-closed) dung `evaluateFreshGate`/`classifyEntry`; Task 7.x wiring.

### Static blast-radius inventory (Task 6.4 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/healthProjectionNoFalseReady.property.test.js` | new test file (additive) | 0 | LOW |
| `healthProjection.ts` (`projectGroupHealth`/`projectEnvironmentHealth`/`handleHealthDashboard`) | consumed read-only (khong sua signature) | 0 broken |
| `rolloutStateMachine.ts` (`RolloutStateMachine`/`routeForState`) | consumed read-only | 0 broken |
| `cutoverControlPlane.ts` (`createCutoverPlan`/`createRolloutGroup`/`createEvidenceEntry`/`createInMemoryAuditEvidenceStore`) | consumed read-only | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL.

## Previous Active Slice (Task 6.3)

-- Bead: spec v4-production-write-cutover / Task 6.3 [CODE] FreshGateEvaluator kiem completeness/freshness/plan-target match/status cua provisioning/schema/backfill/reconciliation/bake/declaration-guard/V3-isolation/rollback evidence; ghi unmet-condition list / approval audit / authorized groups
-- Title: cutover-fresh-gate-evaluator
-- Status: done (`cutoverFreshGateEvaluator.test.js` PASS 17 FAIL 0; `typecheck:server-v4` exit 0; freshGateEvaluator.ts=427 dong < 800)
-- Last updated: 2026-05-13
-- Handoff: Task 6.3 [CODE] hoan tat, ADDITIVE — KHONG doi signature symbol cu. Them 1 module thuan + 1 test:
   - `server-v4/src/cutover/freshGateEvaluator.ts` (427 dong): tai su dung read-only contracts tu `cutoverControlPlane.ts` (Task 1.1): `CutoverPlan`, `AuditEvidenceStore`, `AuditScopeKey`, `EvidenceLedgerEntry`, `EvidenceKind`, `EvidenceStatus`, `assertRedactedPayload`. Thuan, khong I/O/DB, inject `now` + `maxAgeMs`.
     - `evaluateFreshGate(input)` -> `FreshGateResult` {pass, groups[], authorizedGroups[], unmet[], approvalAudit}. `pass` iff MOI declared group authorized (empty plan => fail-closed). Evidence lay tu `evidenceStore.list({planId,targetEnvironmentId})` (scope-keyed => cross-target set tra ve rong => missing).
     - `evaluateGroupGate(...)` per group: required kinds = ENVIRONMENT_REQUIRED_KINDS (`provisioning`,`schema-migration`,`v3-isolation`,`rollback-plan`) + GROUP_REQUIRED_KINDS (`backfill`,`reconciliation`,`dual-write-bake`) + `declaration-guard` neu group trong `declarationGroupIds`. Group-scoped match qua `payload.details.rolloutGroupId` (entry khong co group detail = environment/plan-wide; anti group-borrow: entry gan group khac bi loai).
     - `classifyEntry(...)` -> UnmetReason|undefined theo thu tu: `cross-plan` -> `cross-target` -> `stale` (collectedAt NaN, <= plan.startedAt, > now (future), hoac now-collectedAt > maxAge) -> `blocked`/`degraded`. Chi entry `pass` + fresh + in-scope moi acceptable.
     - Fail-closed precedence trong `evaluateKind`: (1) bat ky fresh in-scope adverse entry (`blocked`/`degraded`) INVALIDATE group du co passing entry; (2) else LATEST acceptable entry; (3) else reason cua latest applicable (stale/cross-*); (4) khong co entry => `missing`.
     - `buildApprovalAudit(...)` REDACTED: chay `assertRedactedPayload` tren approver/policyVersion/authorizedGroups (throw neu secret). authorizedGroups luon subset declared groups => approval khong cap group ngoai scope.
     - Validation: `maxAgeMs` positive finite; `now` ISO-8601 hop le (throw neu khong).
   Test moi `tests/server-v4/cutoverFreshGateEvaluator.test.js` (17 test, thuan, khong I/O/DB/secret): classifyEntry (4), all-pass (2: full authorize + declaration-guard required), fail-closed (6: missing/stale/cross-target/blocked/adverse-degraded-invalidates/empty-plan), partial+scope (2: partial authorize + anti group-borrow), validation+redaction (3).
-- Verify: `pnpm run typecheck:server-v4` exit 0; `rtk vitest run tests/server-v4/cutoverFreshGateEvaluator.test.js --environment node` = 17 PASS / 0 FAIL. Chi code/test cuc bo — KHONG commit/push, KHONG operator/provisioning action, KHONG secret that, output redacted.
-- Next ready slice: Task 6.6 [CODE — PBT] Property 9 (Fresh gate complete/fresh/fail-closed) dung `evaluateFreshGate`/`classifyEntry`; Task 7.x wiring. Follow-up (deferred): wiring `evaluateFreshGate` vao promotion command surface + invalidate approval cache khi co adverse evidence moi — can bead rieng.

### Static blast-radius inventory (Task 6.3 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/freshGateEvaluator.ts` | new module (additive) | 0 (grep `freshGateEvaluator` = no match truoc khi tao) | LOW |
| `tests/server-v4/cutoverFreshGateEvaluator.test.js` | new test file | 0 | LOW |
| `cutoverControlPlane.ts` (`CutoverPlan`/`AuditEvidenceStore`/`AuditScopeKey`/`EvidenceLedgerEntry`/`EvidenceKind`/`EvidenceStatus`/`assertRedactedPayload`) | consumed read-only (khong sua signature) | 0 broken |
| `healthProjection.ts` (Task 6.1) | KHONG cham (chi tham chieu pattern) | — | 0 broken |

Ket luan: 1 additive module + 1 test -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Evaluator chi doc evidence ledger + tra ket qua thuan; khong doi hanh vi symbol cu, khong route/promote.

## Previous Active Slice (Task 6.5)

-- Bead: spec v4-production-write-cutover / Task 6.5 [CODE — PBT] Property 12 (Rollback dung confirmed route va giu degraded)
-- Title: cutover-rollback-confirmed-route-degraded-pbt-property12
-- Status: done (PBT `rollbackConfirmedRouteDegraded.property.test.js` PASS 2 FAIL 0, numRuns=200 (>100) moi property; `typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 6.5 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/rollbackConfirmedRouteDegraded.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `executeRollback`/`selectConfirmedRoute`/`missingMetadataFields`/`REQUIRED_METADATA_FIELDS` (rollbackCommand.ts Task 6.2) + `RolloutStateMachine` (Task 4.1) + `createCutoverPlan`/`createRolloutGroup`/`createInMemoryAuditEvidenceStore` (cutoverControlPlane.ts Task 1.1). Fake state machine/store thuan, KHONG DB/secret; timestamp = `new Date(ms).toISOString()` tu `fc.integer`. 2 property cho Property 12:
   (12a) accept ⟺ ORACLE doc lap `(missing.length===0 ∧ known ∧ selectConfirmedRoute!==undefined ∧ state===postgres-primary)`. Scenario sinh: 1..3 group, moi group promote-or-not len postgres-primary (thu history), history include/interleave da group (mixed), target groupId known/unknown, metadata mask blank tung field. Assert `result.ok === shouldAccept`. Accept: confirmedRoute === expected (selectConfirmedRoute) === `sqlite` (previousRoute cua promotion cua DUNG group, khong cross-group), previousRoute === `postgres`, state === `rollback-active`, health === `degraded` (khong auto-recover), evidence kind `rollback-plan`/status `degraded` giu actor/approver/reason/incidentId/correlationId + previous/new route + heldHealth=degraded, store nhan dung 1 entry, moi group KHAC khong doi state. Reject: state moi group KHONG doi, code dung theo thu tu gate (missing-metadata -> unknown-group -> no-confirmed-route -> illegal-state), store 0 entry.
   (12b) selectConfirmedRoute khong bao gio cross-group: 2..3 group promote xen ke vao mot mixed history; moi group van resolve dung `sqlite` (chi transition cua group do), group khong khai bao => undefined.
   - PBT chay den cung KHONG tim counterexample that -> KHONG cham source `rollbackCommand.ts`/`rolloutStateMachine.ts`/`cutoverControlPlane.ts`.
-- Verify: `rtk vitest run tests/server-v4/rollbackConfirmedRouteDegraded.property.test.js --environment node` = PASS (2) FAIL (0); `pnpm exec vitest run ... --reporter=basic` xac nhan 2 passed; `pnpm run typecheck:server-v4` = exit 0. Chi code/test cuc bo — KHONG commit/push, KHONG operator/rehearsal action, output redacted. Tranh redaction false-positive: khong assert regex tren evidence, dung metadata co dinh khong chua token secret.
-- Next ready slice: Task 6.3 `FreshGateEvaluator` (in_progress `[-]`, phu thuoc 6.2 rollback evidence) + Task 6.6 [CODE — PBT] Property 9 (fresh gate) + Task 6.4 [CODE — PBT] Property 11 (health projection). Follow-up (deferred): wiring `executeRollback` vao operator command surface — can bead rieng.

### Static blast-radius inventory (Task 6.5 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/rollbackConfirmedRouteDegraded.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `executeRollback`/`selectConfirmedRoute`/`missingMetadataFields`/`REQUIRED_METADATA_FIELDS` (rollbackCommand.ts) | consumed read-only tu test | khong sua signature | 0 broken |
| `RolloutStateMachine` (rolloutStateMachine.ts) | consumed read/mutate qua API cong khai | khong sua signature | 0 broken |
| `createCutoverPlan`/`createRolloutGroup`/`createInMemoryAuditEvidenceStore` (cutoverControlPlane.ts) | consumed read-only | khong sua signature | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source Task 6.2/4.1/1.1 khong bi cham.

## Previous Active Slice (Task 6.2)

-- Bead: spec v4-production-write-cutover / Task 6.2 [CODE] Rollback command/audit chon confirmed route moi nhat cua dung group, yeu cau actor/approver/reason/incident/correlation, atomically chuyen route roi giu `degraded`
-- Title: cutover-rollback-command-and-audit
-- Status: done (`cutoverRollbackCommand.test.js` PASS 12 FAIL 0; `typecheck:server-v4` exit 0; rollbackCommand.ts=~340 dong < 800)
-- Last updated: 2026-05-13
-- Handoff: Task 6.2 [CODE] hoan tat, ADDITIVE — KHONG doi signature symbol cu. Them 1 module thuan + 1 test:
   - `server-v4/src/cutover/rollbackCommand.ts` (~340 dong): tai su dung `RolloutStateMachine.transition/getGroup/routeOf` (Task 4.1), `createRouteTransition`/`AuditEvidenceStore`/`EvidenceLedgerEntry`/`RolloutHealthStatus`/`assertRedactedPayload` (cutoverControlPlane.ts Task 1.1).
     - `executeRollback(machine, input)` -> `RollbackResult` (accepted|rejected). Fail-closed theo thu tu: (1) `missingMetadataFields` — thieu bat ky actor/approver/reason/incidentId/correlationId => reject `missing-metadata`, KHONG cham state machine; (2) group khong khai bao => `unknown-group`; (3) `selectConfirmedRoute` — chon `previousRoute` cua transition moi nhat CUA DUNG group promote len live route (chi duyet history cua group do, anti cross-group), khong co => `no-confirmed-route`; (4) `machine.transition(-> rollback-active)` nem => `illegal-state`. Thanh cong: route chuyen atomically qua state machine, health giu `degraded` (khong auto-recover ready), phat evidence `rollback-plan` REDACTED (group, previous/new route, actor/approver/reason/incident, correlation, timestamp, heldHealth=degraded) va append vao store neu co.
     - Helper phu: `missingMetadataFields`, `selectConfirmedRoute`, `buildRollbackEvidence` (chay `assertRedactedPayload` tren reason => reject secret), `buildConfirmedRouteTransition` (record thuan cho audit export, KHONG mutate machine).
     - Khong reverse-backfill, khong overwrite PostgreSQL, khong SQLite fallback global, khong tu re-promote.
   Test moi `tests/server-v4/cutoverRollbackCommand.test.js` (12 test, thuan, khong I/O/DB/secret): metadata validation (3), selectConfirmedRoute per-group/anti-cross-group (2), happy path atomic+degraded+audit + multi-group correct-group-only (2), fail-closed missing-metadata/unknown-group/no-confirmed-route/illegal-state (4), evidence redaction reject secret (1).
-- Verify: `pnpm run typecheck:server-v4` exit 0; `rtk vitest run tests/server-v4/cutoverRollbackCommand.test.js` = 12 PASS / 0 FAIL. RTK: test chay qua `rtk vitest`; typecheck chay `pnpm run typecheck:server-v4` truc tiep (rtk khong wrap script pnpm nay). Chi code/test cuc bo — KHONG commit/push, KHONG operator/rehearsal action, output redacted.
-- Next ready slice: Task 6.5 [CODE — PBT] Property 12 (Rollback dung confirmed route + giu degraded) dung `executeRollback`/`selectConfirmedRoute`; Task 6.3 `FreshGateEvaluator` (phu thuoc 6.2 rollback evidence). Follow-up (deferred): wiring `executeRollback` vao operator command surface — can bead rieng.

### Static blast-radius inventory (Task 6.2 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/rollbackCommand.ts` | new module (additive) | 0 (grep `rollbackCommand` = no match truoc khi tao) | LOW |
| `tests/server-v4/cutoverRollbackCommand.test.js` | new test file | 0 | LOW |
| `rolloutStateMachine.ts` (`RolloutStateMachine.transition/getGroup/routeOf`) | consumed read/mutate qua API cong khai (khong sua signature) | 0 broken |
| `cutoverControlPlane.ts` (`createRouteTransition`/`AuditEvidenceStore`/`EvidenceLedgerEntry`/`RolloutHealthStatus`/`WriteRoute`/`RouteTransition`/`assertRedactedPayload`) | consumed read-only (khong sua signature) | 0 broken |

Ket luan: 1 additive module + 1 test -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. State machine da enforce `postgres-primary -> rollback-active` + giu `degraded`; rollback command chi orchestrate + audit, khong doi hanh vi symbol cu.

## Previous Active Slice (Task 6.1)

-- Bead: spec v4-production-write-cutover / Task 6.1 [CODE] Health projection/dashboard API + alert adapter cho transition blocked/degraded
-- Title: cutover-health-projection-and-alert-adapter
-- Status: done (`cutoverHealthProjection.test.js` PASS 15 FAIL 0; `typecheck:server-v4` exit 0; healthProjection.ts=469 dong, alertAdapter.ts=203 dong, ca hai < 800)
-- Last updated: 2026-05-13
-- Handoff: Task 6.1 [CODE] hoan tat, ADDITIVE — KHONG cham symbol cu, KHONG doi `buildV4App` signature. Them 2 module thuan + 1 test:
   - `server-v4/src/cutover/healthProjection.ts` (~469 dong): projection READ-ONLY per group/environment.
     - `projectGroupHealth({planId,targetEnvironmentId,group,machine,entries,inputs})` -> `GroupHealthSnapshot`: persistenceSource(=route tu `machine.routeOf`), state, health, guardStatus, provisioning/schema/reconciliation/freshGate status, bake summary, lastEvidenceIds, lastTransition, rollbackAvailable, reason (redacted).
     - `projectEnvironmentHealth(input)` -> `EnvironmentHealthSnapshot`: rollup health = worst across groups; reason liet ke blocked/degraded groups.
     - `handleHealthDashboard(input)` -> `{status,body}` thuan (200 ready/degraded, 503 blocked). Wiring vao express se la module rieng, KHONG doi buildV4App.
     - HEALTH POLICY fail-closed: non-relational source (route !== `postgres`) KHONG BAO GIO `ready` (toi da `degraded`); unknown evidence coverage => blocked; blocked evidence/overlay => blocked. Latest-evidence lookup theo kind + `payload.details.rolloutGroupId` (plan-wide entry khong co group detail cung match).
     - Tai su dung read-only: `RolloutStateMachine`/`routeForState` (rolloutStateMachine.ts Task 4.1), `BakeEvaluation` (bakeEvaluator.ts Task 4.3), `GuardDecision` (declarationMigrationGuard.ts Task 5.1), `AuditEvidenceStore`/`EvidenceLedgerEntry`/`RolloutHealthStatus`/`RouteTransition` (cutoverControlPlane.ts Task 1.1).
   - `server-v4/src/cutover/alertAdapter.ts` (~203 dong): `createAlertAdapter(sink)` — inject `AlertSink` (co `createRecordingAlertSink()` cho test). `onGroupTransition({previous,next,context})` phat `AlertIntent` REDACTED khi transition VAO blocked/degraded (worse health) hoac van blocked/degraded nhung reason doi. Recovery -> ready KHONG alert. `buildAlertIntent` chay `assertRedactedPayload` tren reason (nem neu co secret), throw neu snapshot `ready`. Severity: blocked=critical, degraded=warning. Payload chi group/environment/plan/health/severity/reason/correlationId/evidenceIds/runbookUrl/owner — KHONG secret. Adapter CHI tao intent, KHONG gui ra ngoai.
   Test moi `tests/server-v4/cutoverHealthProjection.test.js` (15 test, thuan, khong I/O/DB/secret): 8 health (non-relational != ready, unknown => blocked, blocked/degraded evidence propagate, guard/rollback/lastTransition surface, env worst-of, dashboard 200/503) + 7 alert (critical/warning, no-alert on recovery, no re-alert khi khong doi, re-alert khi reason doi, reject ready, reject secret reason).
-- Verify: `rtk pnpm run typecheck:server-v4` exit 0; `rtk pnpm exec vitest run tests/server-v4/cutoverHealthProjection.test.js --environment node` = 15 PASS / 0 FAIL. RTK compliance: typecheck+test chay qua `rtk pnpm ...` (wrapper hoat dong tren may nay). Chi code/test cuc bo — KHONG commit/push, KHONG operator action, output redacted.
-- Next ready slice: Task 6.4 [CODE — PBT] Property 11 (Health projection khong bao ready sai) dung `projectGroupHealth`/`projectEnvironmentHealth`; va Task 6.2 rollback command/audit. Follow-up (deferred): wiring `handleHealthDashboard` vao express route module ADDITIVE (khong doi buildV4App) — can bead rieng.

### Static blast-radius inventory (Task 6.1 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/healthProjection.ts` | new module (additive) | 0 (grep `healthProjection` = no match truoc khi tao) | LOW |
| `server-v4/src/cutover/alertAdapter.ts` | new module (additive) | 0 (grep `alertAdapter` = no match) | LOW |
| `tests/server-v4/cutoverHealthProjection.test.js` | new test file | 0 | LOW |
| `rolloutStateMachine.ts` (`RolloutStateMachine`/`routeForState`) | consumed read-only (`.routeOf`/`.stateOf`/`.getGroup`) | khong sua signature | 0 broken |
| `bakeEvaluator.ts` (`BakeEvaluation`) | consumed read-only (import type) | khong sua signature | 0 broken |
| `declarationMigrationGuard.ts` (`GuardDecision`) | consumed read-only (import type) | khong sua signature | 0 broken |
| `cutoverControlPlane.ts` (`AuditEvidenceStore`/`EvidenceLedgerEntry`/`RolloutHealthStatus`/`RouteTransition`/`assertRedactedPayload`) | consumed read-only | khong sua signature | 0 broken |

Ket luan: 2 additive module + 1 test -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. `buildV4App` signature khong doi; wiring dashboard vao express la follow-up co bead rieng.

## Previous Active Slice (Task 4.5)

-- Bead: spec v4-production-write-cutover / Task 4.5 [CODE — PBT] Property 7 (Bake chi pass khi toan bo nguong dat)
-- Title: cutover-bake-pass-all-thresholds-pbt-property7
-- Status: done (PBT `bakeEvaluator.property.test.js` PASS 3 FAIL 0, numRuns=200 (>100) moi property; existing `bakeEvaluator.test.js` khong doi)
-- Last updated: 2026-05-13
-- Handoff: Task 4.5 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/bakeEvaluator.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `aggregateBakeMetrics`/`evaluateBake`/`hasCompleteTelemetry` (Task 4.3, `bakeEvaluator.ts`). Fake data thuan + so lam clock (now = BAKE_START_MS + elapsed), KHONG DB/secret. 3 property cho Property 7:
   (7a) pass ⟺ ORACLE doc lap: sinh events (latency/outcome/telemetry-complete-hay-thieu + occasional other-group), queue depth/age, elapsed duration, va full policy thresholds; oracle tinh lai 12 dieu kien (minDuration/minSampleSize/missingTelemetry==0/errorRatio 2 dich/p95 2 dich/p99 2 dich/mismatchRatio/queueDepth/queueAge) tu chinh `aggregateBakeMetrics`, assert `result.pass === oracle`. Fail-closed coupling: pass => ready+alert=false+0 breach; else degraded+alert=true+>=1 breach. Assert `result.metrics === metrics` (khong fabricate) + khong co field `route` (evaluator KHONG doi route).
   (7b) missing telemetry NEVER pass: policy cuc ky permissive (tat ca bound = MAX/1), nhung co it nhat 1 event broken (drop primary hoac shadow) => `fc.pre(!hasCompleteTelemetry)`, missingTelemetryCount>0, assert pass=false + degraded + breach 'missing-telemetry'.
   (7c) moi dieu kien load-bearing + boundary equality: dung healthy events -> policy khop CHINH XAC tung dieu kien (boundary) => assert PASS (== threshold PASS). Sau do knock out DUNG 1 dieu kien (duration+1 / sample+1 / errorRatio-eps / p95-1 / p99-1 / mismatch-eps / queueDepth-1 / queueAge-1); chi assert fail khi knockout that su tighten duoi observed (guard bang oracle) => pass=false + degraded + alert.
   - Timestamp luon dung `new Date(ms).toISOString()` tu `fc.integer` (tranh flake). Test PASS ngay lan chay dau, KHONG tim thay counterexample that => KHONG cham source `bakeEvaluator.ts`.
-- Verify: `rtk vitest run tests/server-v4/bakeEvaluator.property.test.js --environment node` = PASS (3) FAIL (0); `pnpm exec vitest ... --reporter=verbose` xac nhan 3 tests passed (numRuns=200 moi property). `pnpm run typecheck:server-v4` = FAIL 1 loi PRE-EXISTING trong `server-v4/src/cutover/healthProjection.ts:407` (thieu planId/targetEnvironmentId — thuoc Task 6.1 in-progress `[-]`, KHONG thuoc slice nay; file .property.test.js la JS khong bi tsconfig.server-v4.json compile va khong the gay loi .ts). Loi nay KHONG phai regression cua Task 4.5 -> can bead follow-up cho Task 6.1.
   RTK compliance: `rtk --version` OK (0.37.2); `rtk vitest run` + `rtk git status` chay OK. Verbose reporter + typecheck chay bang pnpm truc tiep (rtk khong wrap 2 lenh nay tren may nay).
-- Next ready slice: Task 6.x wave (health/alert/rollback/fresh-gate) va cac PBT wave 6; hoac fix pre-existing typecheck error o `healthProjection.ts` (Task 6.1).

### Static blast-radius inventory (Task 4.5 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/bakeEvaluator.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `aggregateBakeMetrics`/`evaluateBake`/`hasCompleteTelemetry` (bakeEvaluator.ts) | consumed read-only tu test | khong sua signature | 0 broken |
| `bakeEvaluator.ts` / `dualWriteCoordinator.ts` types | KHONG cham | — | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source `bakeEvaluator.ts` khong bi cham.

## Previous Active Slice (Task 5.2)

-- Bead: spec v4-production-write-cutover / Task 5.2 [CODE — PBT] Property 10 (Declaration chi route khi guard day du)
-- Title: cutover-declaration-guard-routing-pbt-property10
-- Status: done (PBT `declarationGuardRouting.property.test.js` PASS 2 FAIL 0, numRuns=200 (>100) moi property; `typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 5.2 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/declarationGuardRouting.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `evaluateImporterWriteGuard`/`assertImporterWriteAllowed`/`DeclarationMigrationGuardError` (declarationMigrationGuard.ts) + `createDeclarationCutoverPolicy`/`findMigratedMarker`/`policyCoversOperation`/`canonicalizeScopeKey` (declarationCutoverPolicy.ts) + `createInMemoryAuditEvidenceStore` (cutoverControlPlane.ts). Fake in-memory audit store + fake importer store thuan, KHONG DB/secret that. 2 property cho Property 10:
   (10a) readiness IFF (policy approved present) AND (guardMode === 'block-migrated'); policy null => not ready.
   (10b) Ma tran quyet dinh guard tren request da dang, sinh: guardMode off/block-migrated (hoac undefined = policy missing), effectiveOperations, migratedMarkers voi scopeKind da dang + scopeKey bien the hoa/thuong/space, request operation trong/ngoai scope, scopeCandidate trung marker (dung raw key da dang) hoac token la. Dung ORACLE doc lap (policyCoversOperation + findMigratedMarker) de tinh expected: policy missing => block/blocked-policy-missing/blocked; op ngoai scope => block/blocked-operation-out-of-scope/blocked; guard off => allow/allowed-guard-off/degraded (van ghi provenance); block-migrated + marker match => block/blocked-migrated-scope/blocked; else allow/allowed-not-migrated/ready. Assert outcome+reasonCode+health+matchedMarker; evidence kind=declaration-guard, redacted, correlationId/reasonCode/operation/rolloutGroupId/policyVersion/guardMode dung; audit store nhan dung 1 entry. Migrated resolve CHI tu policy (canonicalize) — bien the hoa/thuong/space van khop. `assertImporterWriteAllowed` THROW `DeclarationMigrationGuardError` khi block => fake `commitImportedDeclarations` writes==0 (fail-closed truoc SQLite write); allow => writes==1. Redaction: raw scopeKey (>=3 ky tu, tru RESERVED_TOKENS) khong xuat hien verbatim trong evidence.payload serialized (tranh false-positive khi giá tri generated trung field name/reason code/literal enum).
   - PBT chay den cung KHONG tim counterexample thuc su; khong sua source. Source `declarationMigrationGuard.ts`/`declarationCutoverPolicy.ts`/`cutoverControlPlane.ts` GIU NGUYEN.
-- Verify: `rtk vitest run tests/server-v4/declarationGuardRouting.property.test.js --environment node` = PASS (2) FAIL (0); `pnpm exec vitest run ...` xac nhan lai = 2 passed; `pnpm run typecheck:server-v4` = exit 0. RTK compliance: rtk 0.37.2 co tren PATH, `rtk vitest run` chay OK; fallback `pnpm exec` de doc counts ro rang.
-- Next ready slice: Task 6.x wave (health/alert/rollback/fresh-gate) va cac PBT wave 6 (6.4 Property 11, 6.5 Property 12, 6.6 Property 9). Follow-up deferred (co tu Task 5.1, chua co bead): wiring `assertImporterWriteAllowed` vao `DeclarationsImportService.commitEcusImport` truoc `store.commitImportedDeclarations(...)` — doi hanh vi importer, can bead rieng + cap nhat d=1 callers/tests.

### Static blast-radius inventory (Task 5.2 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/declarationGuardRouting.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `evaluateImporterWriteGuard`/`assertImporterWriteAllowed`/`DeclarationMigrationGuardError` (declarationMigrationGuard.ts) | consumed read-only tu test | khong sua symbol | 0 broken |
| `createDeclarationCutoverPolicy`/`findMigratedMarker`/`policyCoversOperation`/`canonicalizeScopeKey` (declarationCutoverPolicy.ts) | consumed read-only | khong sua symbol | 0 broken |
| `createInMemoryAuditEvidenceStore` (cutoverControlPlane.ts) | consumed read-only | khong sua symbol | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source Task 5.1/control-plane khong bi cham.

## Previous Active Slice (Task 5.1)

-- Bead: spec v4-production-write-cutover / Task 5.1 [CODE] DeclarationCutoverPolicy versioned/approved + DeclarationMigrationGuard truoc moi SQLite importer write
-- Title: declaration-cutover-policy-and-migration-guard
-- Status: done (`declarationsWriteCutover.test.js` PASS 20 FAIL 0 (3 cu + 17 moi); `typecheck:server-v4` exit 0; 2 module moi 254+293 dong < 800)
-- Last updated: 2026-05-13
-- Handoff: Task 5.1 [CODE] hoan tat, ADDITIVE — KHONG cham `declarationsImportService.ts`. Them 2 module thuan:
   - `server-v4/src/cutover/declarationCutoverPolicy.ts` (~254 dong): `createDeclarationCutoverPolicy(...)` validate + deep-freeze (policyVersion/planId/target/rolloutGroupId/approvedBy/approvedAt/guardMode/effectiveOperations/migratedMarkers); guardMode `off|block-migrated`; reject invalid guardMode/scopeKind, empty field, duplicate marker/operation. Lookup `findMigratedMarker(policy, candidates)` + `policyCoversOperation` — resolve migrated marker CHI tu policy da duyet, canonicalize scopeKey (trim+lowercase). KHONG tin scope client tu khai.
   - `server-v4/src/cutover/declarationMigrationGuard.ts` (~293 dong): `evaluateImporterWriteGuard(...)` + `assertImporterWriteAllowed(...)` (throw `DeclarationMigrationGuardError` khi block, chan truoc SQLite store call). Reason codes: allowed-not-migrated / allowed-guard-off / blocked-migrated-scope / blocked-policy-missing / blocked-operation-out-of-scope. block-migrated + marker match => block (fail-closed, health blocked) + evidence redacted; off => allow nhung van ghi provenance (health degraded); policy missing / op out-of-scope => blocked. Tai su dung `createEvidenceEntry`/`AuditEvidenceStore`/`EvidenceLedgerEntry`/`EvidenceStatus`/`RolloutHealthStatus` (cutoverControlPlane.ts, kind='declaration-guard'); audit chua group/operation/correlationId/migratedMarkerReference/policyVersion/guardMode/reasonCode.
   Test gop vao `tests/server-v4/declarationsWriteCutover.test.js` (theo yeu cau user, khong tao file moi): 17 test moi gom positive/negative importer fixtures chung minh migrated record bi tu choi TRUOC khi fake `commitImportedDeclarations` duoc goi.
-- Verify: `rtk pnpm run typecheck:server-v4` exit 0; `rtk pnpm exec vitest run tests/server-v4/declarationsWriteCutover.test.js` = 20 PASS / 0 FAIL. RTK compliance: typecheck+test chay qua `rtk pnpm ...`.
-- Next ready slice: Task 5.2 [CODE — PBT] Property 10 (Declaration chi route khi guard day du) dung `evaluateImporterWriteGuard`/`createDeclarationCutoverPolicy`. Follow-up (deferred, ngoai scope slice nay): wiring `assertImporterWriteAllowed` vao `DeclarationsImportService.commitEcusImport` truoc `store.commitImportedDeclarations(...)` — se doi hanh vi importer, can bead rieng + cap nhat d=1 callers/tests.

### Static blast-radius inventory (Task 5.1 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/declarationCutoverPolicy.ts` | new module (additive) | 0 (grep = no match truoc khi tao) | LOW |
| `server-v4/src/cutover/declarationMigrationGuard.ts` | new module (additive) | 0 | LOW |
| test gop vao `tests/server-v4/declarationsWriteCutover.test.js` | test append | 0 | LOW |
| `cutoverControlPlane.ts` symbols (createEvidenceEntry/AuditEvidenceStore/EvidenceLedgerEntry/EvidenceStatus/RolloutHealthStatus) | consumed read-only | khong sua signature | 0 broken |
| `declarationsImportService.commitEcusImport` | KHONG sua (guard la module goi truoc store, wiring deferred) | d=1: DeclarationsImportJobService, DeclarationsController + wiring declarationsRoutes/legacyCompatRoutes; tests declarationsImportSuffixMerge/declarationSuffixHelpers/ecusSyncActivityLog | 0 broken (khong doi signature) |

Ket luan: 2 additive module + test append -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Importer signature giu nguyen; wiring la follow-up co bead rieng.

## Previous Active Slice (Task 4.3)

-- Bead: spec v4-production-write-cutover / Task 4.3 [CODE] Journal/metric aggregation + bake evaluator theo group/environment
-- Title: cutover-bake-metric-aggregation-and-evaluator
-- Status: done (`bakeEvaluator.test.js` PASS 24 FAIL 0; `typecheck:server-v4` exit 0; module 508 dong < 800)
-- Last updated: 2026-05-13
-- Handoff: Task 4.3 [CODE] hoan tat, ADDITIVE. Them module `server-v4/src/cutover/bakeEvaluator.ts` (508 dong) + test `tests/server-v4/bakeEvaluator.test.js` (24 tests, thuan, fake clock = so, KHONG I/O/DB/secret). Tai su dung read-only: `DualWriteJournalEvent`/`DestinationProvenance`/`BoundedRepairQueue`/`WriteDestination` (dualWriteCoordinator.ts Task 4.2), `EvidenceLedgerEntry`/`RolloutHealthStatus`/`createEvidenceEntry`/`AuditEvidenceStore` (cutoverControlPlane.ts). KHONG doi signature symbol cu.
   Exports chinh:
   - `percentile(values,p)` nearest-rank deterministic; `latencyPercentiles` p50/p95/p99.
   - `hasCompleteTelemetry(event)`: telemetry day du iff ca 2 provenance co outcome hop le + latency finite>=0 + attempts>=1 + timestamp + queueState.
   - `aggregateBakeMetrics(input)` -> `BakeMetrics`: per-destination sampleCount/errorCount/errorRatio/retryExhaustion + p50/p95/p99; mismatchCount/ratio (chi so sanh khi CA HAI dich success); queueDepth + oldestAge (tu BoundedRepairQueue hoac explicit); missingTelemetryCount (loai khoi sample nhung dem rieng); elapsedMs = now - bakeStartedAt.
   - `evaluateBake(metrics,policy)` -> `BakeEvaluation`: FAIL-CLOSED. Pass=ready CHI khi du minDuration, du minSampleSize, missingTelemetry==0, error/latency(p95,p99)/mismatch <= threshold, queue depth/age <= bound. Threshold la INCLUSIVE upper bound (== threshold => PASS). Bat ky breach => `degraded` + alert=true. Missing telemetry KHONG bao gio pass. Evaluator KHONG doi route.
   - `runBakeEvaluation(config)`: aggregate+evaluate+phat `dual-write-bake` evidence (status pass|degraded), append vao AuditEvidenceStore neu co; van khong routing.
-- Verify: `pnpm run typecheck:server-v4` exit 0; `pnpm exec vitest run tests/server-v4/bakeEvaluator.test.js --environment node` = 24 PASS / 0 FAIL. Full `tests/server-v4` = 527 PASS / 2 FAIL — 2 fail o `reconciliationDiscrepancyDetection.property.test.js` (Task 3.3/3.5, KHONG import bakeEvaluator/dualWriteCoordinator), la PRE-EXISTING flake (fast-check sinh business field ten literal `name` cham voi negative-assert tren chuoi 'name'); KHONG phai regression cua slice nay -> can bead follow-up. (rtk 0.37.2 co tren PATH nhung wrappers grep/ls/read fallback rg khong co; typecheck/test chay bang pnpm truc tiep.)
-- Next ready slice: Task 4.5 [CODE — PBT] Property 7 (Bake chi pass khi toan bo nguong dat) dung `evaluateBake`/`aggregateBakeMetrics`; va Task 4.4 [CODE — PBT] Property 6 (dual-write journal) neu chua co.

### Static blast-radius inventory (Task 4.3 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/bakeEvaluator.ts` | new module (additive) | 0 (grep `bakeEvaluator` = no match truoc khi tao) | LOW |
| `tests/server-v4/bakeEvaluator.test.js` | new test file | 0 | LOW |
| `dualWriteCoordinator.ts` symbols (DualWriteJournalEvent/DestinationProvenance/BoundedRepairQueue/WriteDestination) | consumed read-only (import type + `.depth`/`.oldestAgeMs`) | khong sua signature | 0 broken |
| `cutoverControlPlane.ts` symbols (EvidenceLedgerEntry/RolloutHealthStatus/createEvidenceEntry/AuditEvidenceStore) | consumed read-only | khong sua signature | 0 broken |

Ket luan: additive module + test -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source Task 4.1/4.2 khong bi cham.

## Previous Active Slice (Task 4.6)

-- Bead: spec v4-production-write-cutover / Task 4.6 [CODE — PBT] Property 8 (Transition route có audit và PostgreSQL primary)
-- Title: cutover-transition-route-audit-postgres-primary-pbt-property8
-- Status: done (PBT `transitionRouteAuditPostgresPrimary.property.test.js` PASS 4 FAIL 0, numRuns=200 (>100) moi property; `typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 4.6 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/transitionRouteAuditPostgresPrimary.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `RolloutStateMachine` + `WriteRouter` + `createRouteTable` (Task 4.1, `rolloutStateMachine.ts`) + contracts (`createRouteTransition`/`createCutoverPlan`/`createRolloutGroup`, `cutoverControlPlane.ts`). Fake store spies thuan, KHONG DB/secret that. 4 property cho Property 8:
   (8a) Moi transition HOP LE (theo LEGAL_TRANSITIONS, path planned->target) tao `RouteTransition` audit DAY DU: planId/targetEnvironmentId/groupId/previousRoute/newRoute/approver/effectiveAt/correlationId; previousRoute==routeForState(before), newRoute==routeForState(step); state cap nhat dung.
   (8b) Transition TRAI PHEP (fc.pre(!isLegalTransition)) bi tu choi (throw), state KHONG doi, khong audit.
   (8c) Group o `postgres-primary` => `WriteRouter.resolve` route `postgres`; dispatch qua store spies chi goi postgres store, SQLite store call == 0 (KHONG fallback ngam). Route luon == routeForState(state). Anti-spoof cung: request kem `group` gia mao cho cung ket qua voi request khong kem group; groupId resolve chi tu route table.
   (8d) Coverage unknown (module ngoai route table) => `blocked`, khong goi store nao.
   - Trong luc chay gap 1 failure (seed dau): `fc.date(...).map(d=>d.toISOString())` nem `RangeError: Invalid time value` tai bien (hanh vi fast-check v4). Da xac dinh LOI GENERATOR/TEST (khong phai loi source): thay bang `fc.integer({min:Date.parse(...),max:Date.parse(...)}).map(ms=>new Date(ms).toISOString())`. Source `rolloutStateMachine.ts`/`cutoverControlPlane.ts` GIU NGUYEN.
-- Verify: `pnpm exec vitest run tests/server-v4/transitionRouteAuditPostgresPrimary.property.test.js --environment node` = PASS (4) FAIL (0); `pnpm run typecheck:server-v4` = exit 0. (Luu y: rtk wrappers grep/ls/read fallback rg/unix binaries khong co tren PATH may nay; da dung dedicated tools + pnpm truc tiep.)
-- Next ready slice: Task 4.2 [CODE] `DualWriteCoordinator` (state dual-write-baking) va cac PBT wave 4 con lai (4.4 Property 6, 4.5 Property 7) khi 4.2/4.3 ready.

### Static blast-radius inventory (Task 4.6 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/transitionRouteAuditPostgresPrimary.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `RolloutStateMachine`/`WriteRouter`/`createRouteTable`/`isLegalTransition`/`routeForState` (rolloutStateMachine.ts) | consumed read-only tu test | khong sua symbol | 0 broken |
| `createCutoverPlan`/`createRolloutGroup`/`createRouteTransition` (cutoverControlPlane.ts) | consumed read-only | khong sua symbol | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source `rolloutStateMachine.ts`/`cutoverControlPlane.ts` khong bi cham.

## Previous Active Slice (Task 3.5)

-- Bead: spec v4-production-write-cutover / Task 3.5 [CODE — PBT] Property 5 (Reconciliation phát hiện mọi sai khác trong scope)
-- Title: cutover-reconciliation-discrepancy-detection-pbt-property5
-- Status: done (PBT `reconciliationDiscrepancyDetection.property.test.js` PASS 2 FAIL 0, main property numRuns=200 (>100))
-- Last updated: 2026-05-13
-- Handoff: Task 3.5 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/reconciliationDiscrepancyDetection.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `createReconciliationReporter` (Task 3.3) + `DataMigrationManifest` (Task 3.1). Fake in-memory `DatasetRowReader`, KHONG DB/secret that. Bat bien Property 5:
   - Sinh base rows (unique id) + mutation plan co kiem soat (missing/extra/duplicate-source/duplicate-dest/field-change) => tinh EXACT expected count moi loai discrepancy; assert reporter phat hien dung LOAI + dung SO LUONG (missing-key/extra-key/duplicate-key-source|destination/field-mismatch).
   - Clean IFF khong mutation nao ap dung => status `clean` + health `ready`; bat ky mismatch => status/health `blocked` + dataset.status `blocked`.
   - Traceability: moi discrepancy giu keyFingerprint; field-mismatch giu field name + source/dest value fingerprint khac nhau.
   - Redaction: raw id (>=3 ky tu) / raw name (>=4 ky tu) KHONG xuat hien verbatim trong discrepancies serialized.
   - Freshness: moi run tao runId + evidenceId moi; test thu 2 chung minh re-run cung scenario -> runId/evidenceId khac nhau (khong tai dung report cu).
   - Trong luc chay gap 1 counterexample (seed -455952388): expected.duplicateKeyCount dem theo SO ROW nhan doi thay vi SO KEY distinct — reporter dem 1 entry / duplicated KEY. Da xac dinh LOI GENERATOR/TEST (khong phai loi source): sua generator dupDest de moi key chi duplicate toi da 1 lan (Set `dupDestSeen`), giu dupSource distinct san. Source `reconciliationReporter.ts` GIU NGUYEN.
-- Verify: `rtk vitest run tests/server-v4/reconciliationDiscrepancyDetection.property.test.js --environment node` = PASS (2) FAIL (0). `rtk pnpm run typecheck:server-v4` = FAIL 1 loi PRE-EXISTING trong `server-v4/src/cutover/rolloutStateMachine.ts:40` (import `.ts` extension, thuoc Task 4.1 in-progress `[-]`, KHONG thuoc slice nay; file .test.js khong bi tsconfig.server-v4.json compile).
-- Next ready slice: Task 4.x wave (routing/dual-write/bake) sau khi Task 4.1 rolloutStateMachine on dinh; hoac tiep tuc cac PBT wave 4 (4.4–4.6).

### Static blast-radius inventory (Task 3.5 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/reconciliationDiscrepancyDetection.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `createReconciliationReporter`/types (reconciliationReporter.ts) | consumed read-only tu test | khong sua symbol | 0 broken |
| `createDataMigrationManifest`/`createManifestDataset`/`createSourceSnapshot` (dataMigrationManifest.ts) | consumed read-only | khong sua symbol | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source reporter/manifest khong bi cham.

## Previous Active Slice (Task 3.2)

-- Bead: spec v4-production-write-cutover / Task 3.2 [CODE] Production cutover backfill runner (WRAP dataMigrator)
-- Title: cutover-production-backfill-runner
-- Status: done (typecheck:server-v4 exit 0; `productionBackfillRunner.test.js` PASS 9 FAIL 0; regression `dataMigrator.test.js` PASS 19 FAIL 0)
-- Last updated: 2026-05-13
-- Handoff: Task 3.2 [CODE] hoan tat, ADDITIVE (WRAP). Them module moi `server-v4/src/migration/productionBackfillRunner.ts` (~560 dong) + test `tests/server-v4/productionBackfillRunner.test.js` (9 test). KHONG doi signature `createDataMigrator`/`DataMigrator` trong `dataMigrator.ts`.
   - `createProductionBackfillRunner(deps)`: chi migrate dataset trong allowlist cua `DataMigrationManifest` (Task 3.1); dung `assertManifestMatchesPlan` fail-closed cho plan/snapshot/schema binding. KHONG discovery, KHONG drop/recreate table.
   - Plan/dataset lock (`createInMemoryBackfillLock`, key = planId::snapshotId::destSchemaVersion) => concurrent backfill nem `BackfillLockError`.
   - Idempotent batch: upsert theo manifest keys (`INSERT ... ON CONFLICT (<dest keys>) DO UPDATE`); `batchId` deterministic tu keys; batch counters (source/dest/success/failure/retries/correlationId). Re-run khong nhan doi row.
   - Bounded retry (default 2) => het retry thi `blocked` + bao toan failure evidence; KHONG rollback destructive tren target.
   - Checkpoint table `_cutover_backfill_checkpoint` PRIMARY KEY (plan_id, snapshot_id, destination_schema_version); resume chi cung binding (`CheckpointBindingError` neu khong khop / thieu). Fresh run tren checkpoint da ton tai bi tu choi fail-closed (yeu cau resume:true).
   - Evidence counters qua `createEvidenceEntry` kind `backfill` (redacted; checksum -> fingerprint) append vao `AuditEvidenceStore`.
   - Blast radius (static): dataMigrator symbols chi co 4 TEST callers, 0 runtime d=1 => WRAP chon, 0 WILL-BREAK.
-- Verify: `rtk pnpm run typecheck:server-v4` = exit 0; `rtk pnpm exec vitest run tests/server-v4/productionBackfillRunner.test.js --environment node` = PASS (9) FAIL (0); `dataMigrator.test.js` PASS (19) FAIL (0).
-- Next ready slice: Task 3.3 [CODE] reconciliation reporter theo dataset/partition (dependency 3.1, 3.2 da xong).

## Previous Active Slice (Task 2.5)

-- Bead: spec v4-production-write-cutover / Task 2.5 [CODE — PBT] Property 3 (migration ordered + metadata + schema gate)
-- Title: cutover-schema-migration-gate-pbt-property3
-- Status: done (typecheck:server-v4 exit 0; PBT `schemaMigrationGate.property.test.js` PASS 5 FAIL 0, 5 property x numRuns>=200)
-- Last updated: 2026-05-13
-- Handoff: Task 2.5 [CODE — PBT] hoan tat, test-only additive. Them file `tests/server-v4/schemaMigrationGate.property.test.js` dung fast-check (^4.8.0), numRuns=200 (>100), tren API Task 2.2 (`schemaMigrationGate.ts`). 5 property cho Property 3:
   (3a) well-formed manifest + fully-applied metadata => `allowsDataMigration=true`, health `ready`, probe compatible, actual==required; moi migration co metadata day du (version/name/checksum/executor fingerprint/result/schemaVersionAfter); evidence redacted (khong lo raw SQL/executor/secret, chi fingerprint).
   (3b) knock-out tung migration: drop-one / checksum-mismatch / rolled-back / gap => probe incompatible + `blocked`, actualVersion != requiredVersion, gate dong (`allowsDataMigration=false`), evidence redacted.
   (3c) store minimum > applied version => `store-minimum-not-met` => blocked du migration hoan hao.
   (3d) migration evidence result=failure => gate dong du probe compatible.
   (3e) evidence records co version trung/non-ascending => not ordered => blocked (khong dung store de tranh duplicate evidenceId — hanh vi store-reject la dung).
   - Trong luc chay gap 1 counterexample o 3e: dung `store` voi 2 record cung version tao trung `evidenceId` -> store immutable reject (dung thiet ke). Da xac dinh la LOI TEST (khong phai loi source): bo `store` cho case ordering-violation; source `schemaMigrationGate.ts` GIU NGUYEN.
-- Verify: `rtk pnpm run typecheck:server-v4` = exit 0; `rtk vitest run tests/server-v4/schemaMigrationGate.property.test.js --environment node` = PASS (5) FAIL (0).
-- Next ready slice: Task 2.6 [CODE — PBT] Property 13 (da co API isolation) hoac wave 3 (3.1+).

### Static blast-radius inventory (Task 2.5 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/schemaMigrationGate.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `buildRuntimeSchemaManifest`/`probeSchemaVersion`/`createMigrationEvidenceRecord`/`toMigrationEvidenceEntry`/`evaluateSchemaMigrationGate` | consumed read-only tu test | khong sua symbol | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source `schemaMigrationGate.ts` khong bi cham.

## Previous Active Slice (Task 2.2)

-- Bead: spec v4-production-write-cutover / Task 2.2 (schema manifest + migration evidence adapter + read-only schema probe)
-- Title: cutover-schema-migration-gate
-- Status: done (typecheck:server-v4 exit 0; PBT/unit `schemaMigrationGate.test.js` PASS 18 FAIL 0)
-- Last updated: 2026-05-13
-- Handoff: Task 2.2 [CODE] hoan tat, ADDITIVE. Them module moi `server-v4/src/migration/schemaMigrationGate.ts` (~430 dong) + test `tests/server-v4/schemaMigrationGate.test.js` (18 test). KHONG doi signature symbol nao trong `migrationEngine.ts`.
   - `buildRuntimeSchemaManifest` / `RuntimeSchemaManifest`: ordered required migrations (version+name+checksum) + per-store minimumSchemaVersion; sort ascending; reject duplicate version.
   - `probeSchemaVersion` / `probeSchemaVersionFromEngine`: READ-ONLY. Chi doc `MigrationEngine.getApplied()` (khong applyPending/rollback). So sanh required vs actual; fail-closed cho: missing-required-migration, checksum-mismatch, version-gap (migration cao khong che duoc lo thap), rolled-back-required-migration, store-minimum-not-met. Mismatch => `blocked`.
   - Migration evidence adapter: `createMigrationEvidenceRecord` (fingerprint executor identity + log reference, khong luu raw), `toMigrationEvidenceEntry` / `toSchemaProbeEvidenceEntry` dung `createEvidenceEntry` kind `schema-migration` cua cutoverControlPlane.ts (tai su dung redaction/evidence contracts). Failure/mismatch => status `blocked`.
   - `evaluateSchemaMigrationGate`: fail-closed, cho `allowsDataMigration` chi khi ordered + moi migration success + probe compatible; append evidence vao AuditEvidenceStore neu co.
-- Verify: `rtk pnpm run typecheck:server-v4` = exit 0; `rtk pnpm exec vitest run tests/server-v4/schemaMigrationGate.test.js --environment node` = PASS 18 FAIL 0.
-- Next ready slice: Task 2.5 [CODE — PBT] Property 3 (migration ordered + metadata + schema gate) — nay da co API (`schemaMigrationGate.ts`) san sang de viet PBT >=100 iterations.

### Static blast-radius inventory (Task 2.2 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/migration/schemaMigrationGate.ts` | new module (additive) | 0 (chua ai import) | LOW |
| `MigrationEngine`/`MigrationMetadata`/`MigrationFile` (migrationEngine.ts) | consumed read-only (type import + `getApplied`) | khong sua symbol | 0 broken |
| `createEvidenceEntry`/`fingerprint`/contracts (cutoverControlPlane.ts) | consumed read-only | khong sua symbol | 0 broken |

Ket luan: additive-only, khong doi signature symbol cu -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Probe read-only, khong mutate DB.

### Checkpoint: Task 2.4 (PBT Property 2)
-- Status: done (3 property xanh; PBT file PASS 3 FAIL 0; full readiness suite PASS 19 FAIL 0; eslint xanh)
-- Last updated: 2026-05-13
-- Handoff: Task 2.4 [CODE — PBT] hoan tat. Them file test-only `tests/appsApiPostgresReadinessProperty.test.js` dung fast-check (^4.8.0) tren API `evaluatePostgresReadiness` / `assertPostgresReady` (`apps/api/src/postgresReadiness.js`, Task 2.1). 3 property:
   (1) ready IFF moi chieu pass; bat ky chieu fail -> `blocked` + `assertPostgresReady` throw /fail-closed/ + evidence.status=blocked + `details.failedChecks` giu ten cac check fail (evidence duoc giu). numRuns=300.
   (2) evidence khong bao gio lo raw secret (`hunter2-super-secret`), raw URL, hay host `db.internal` voi MOI to hop chieu. numRuns=300.
   (3) knock-out tung chieu don le (mode/secret/connection/tls/connectivity/leastPrivilege) tu baseline all-pass -> luon blocked + throw, chung minh moi chieu deu load-bearing. numRuns=200.
   - Generator chi sinh config HOP LE o config-layer (resolveApiRuntimeConfig khong throw): fail mode = `sqlite-dual-write`; fail tls = insecure-but-valid (`disable`/`allow`/`prefer`); fail secret/connection = omit field; connectivity/leastPrivilege = constantFrom(verified|failed|not-verified). Bao phu TLS/secret/network(connectivity)/privilege/connectionTarget/mode failures theo yeu cau.
   - Khong tim thay counterexample; KHONG sua code nguon (`postgresReadiness.js` giu nguyen).
-- Verify: `rtk vitest run tests/appsApiPostgresReadinessProperty.test.js --environment node` = PASS (3) FAIL (0); chay kem `tests/appsApiPostgresReadiness.test.js` = PASS (19) FAIL (0); `pnpm exec eslint tests/appsApiPostgresReadinessProperty.test.js` = exit 0.
-- Next ready slice: Task 2.5 [CODE — PBT] Property 3 (migration ordered + metadata + schema gate) khi wave 2.2 ready.

### Static blast-radius inventory (GitNexus offline — static inventory theo cho phep user)

| Thay doi (Task 2.4) | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/appsApiPostgresReadinessProperty.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `evaluatePostgresReadiness` / `assertPostgresReady` / `resolveApiRuntimeConfig` | consumed (read-only) tu test | khong sua symbol | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. `postgresReadiness.js` / `apiRuntimeConfig.js` khong bi cham.

### Previous Active Slice (paused)

-- Bead: cng-sr1.6
-- Title: server-entrypoint-retirement-and-delete
-- Status: in_progress
-- Last updated: 2026-09-25

## Sync Notebook

- Goal: khoa xong waves 3-5 cua server retirement, sau do hoan tat wave-6 bang cach thay test quarantine `@kpi/backend-shared/testing` de khong con noi bo nao phu thuoc `server/index.js`, roi moi xoa vat ly cay `server/`.
- Files In Scope: `packages/backend-shared/src/testing/**`; `tests/server.api.test.js`; `tests/server.backup.test.js`; `tests/server.monitor.test.js`; `tests/server.seed.test.js`; neu can thi `server-v4/src/app/**` va runtime/module harness lien quan; `docs/server-retirement-execution-board.md`; `docs/open-backlog.md`; `task.md`.
- Pending Verify: targeted legacy API/backups/seed/monitor test harness verify; `pnpm verify:server-retirement`; `pnpm bd:check`.
- Verify: `pnpm exec eslint tests/server.api.test.js tests/server.backup.test.js tests/server.monitor.test.js tests/server.seed.test.js packages/backend-shared/src/testing/index.js`; `pnpm exec vitest run tests/server.api.test.js tests/server.backup.test.js tests/server.monitor.test.js tests/server.seed.test.js --environment node`; `pnpm verify:server-retirement`; `pnpm bd:check`.
- Handoff: `cng-bk3` (ECUS declaration suffix version-dedup) is closed after its supplied validation evidence; active work remains `cng-sr1.6`. Direct imports da ve 0, nhung `packages/backend-shared/src/testing/index.js` van la quarantine layer re-export `server/index.js` de phuc vu legacy route suite (`/api/auth/*`, `/api/bootstrap`, `/api/notifications`, `/api/ai/*`, ...); muon dong that su `cng-sr1.6` can thay layer nay bang harness/modular runtime khong con import noi bo vao `server/`.

### Checkpoint: cng-0jr / spec import-area-redesign mục 1 + mục 2

- Done: sửa job ECUS kẹt `queued` (`toIsoTimestamp`, try/catch `runCommitJob`, `job_stale` 15 phút) và import Excel 404 (`POST /api/v4/declarations/imports/file-commit`); viết requirements/design/tasks; tạo epic `cng-0jr` + 5 bead con + 8 follow-up (danh sách ở Active Slice mục (g) và `docs/open-backlog.md` mục Import Area Redesign).
- Verify: typecheck/lint server-v4 sạch; server-v4 689 pass / 0 fail / 1 skip; frontend 1576 pass / 19 fail có sẵn (`cng-6va`); E2E DB test: `failed/job_stale`, file-commit 200, ECUS commit fetched 85 / imported 84 / updated 1. `pnpm bd:check` exit 1: `Active bead cng-0jr không tồn tại` vì script chỉ đọc `--type task` (baseline cũng exit 1 với `Active bead spec`), cảnh báo `cng-sr1.6` in_progress có sẵn.
- Risk: các đường ghi `decl_rows_v1` khác vẫn 404 (`cng-0jr.1`); transaction `pool.query('BEGIN')` không nguyên tử (`cng-0jr.2`); import Excel chia batch nên không nguyên tử (`cng-0jr.4`); `bd:check` đỏ sẽ chặn precommit.
- Decision: bead 2/3/5/6/14 là con của epic, làm trong spec; các follow-up khác gắn `discovered-from:cng-0jr`; tạo bead bằng `wsl ... --exec bd create` vì `pnpm bd:safe` qua `bash -c` lỗi cú pháp với tiêu đề có `(`; `bd sync` 0.49.1 chỉ export JSONL, `.beads/` nằm trong `.git/info/exclude`, không commit/push.
- Next: chốt `cng-lr2`, rồi làm tasks mục 3+ (ưu tiên `cng-0jr.1`, `cng-0jr.2`); quyết định cách làm `bd:check` xanh (claim một bead loại task làm Active Slice hoặc cho script nhận epic).

### Checkpoint: cng-bk3 / ECUS declaration suffix version-dedup complete

- Done: completed spec `ecus-sync-declaration-write-fix`; canonical 11-digit key deduplicates Excel and ECUS versions while retaining the largest suffix; bead `cng-bk3` is closed.
- Verify: supplied evidence confirms targeted integration 11/11, `build:server-v4` passed, and related declarations suite 14/14.
- Risk: `cng-jan` (`co_count_num`) and `cng-6um` (missing branch column) remain open, explicitly out of scope for this version-dedup fix.
- Decision: record the suffix/version-dedup scope as complete without changing production or test code in this tracking slice.
- Next: continue the unrelated active slice `cng-sr1.6`; handle `cng-jan` and `cng-6um` only in separate scoped work.

### Checkpoint: spec system-redesign-2026 task 7.4 / backend endpoint coverage audit

- Done: audited all 13 Page_Module `/api/v4/*` calls vs Server_V4 registered routes (enumerated the live router stack via `buildV4App`). 12/13 modules fully covered. Only gap = AiAssistant `/api/v4/ai/*` (13 endpoints) — unregistered because the legacy AI backend was deleted with `server/`. Added a thin AI domain module (`server-v4/src/modules/ai/ai.module.ts` + `aiRoutes.ts`) registering all 13 routes returning structured 503 `AI_NOT_CONFIGURED`; wired into `module-catalog.ts` + `build-v4-app.ts` (`implementedModuleIds` + mount branch). Added regression test `tests/server-v4/aiRoutes.test.js`; updated `moduleCatalog.test.js` + `v4RolloutStatus.test.js` for the new `ai` module id.
- Verify: `pnpm run typecheck:server-v4` (clean); `pnpm run test:server-v4` (47 files / 187 tests pass).
- Risk: AI endpoints return 503 until full backend reconstruction; AiAssistant page degrades gracefully (frontend `aiClient` reads `error` string) instead of hard 404.
- Decision: thin-stub now (user-approved) rather than reconstruct the full AI subsystem under a coverage task; full rebuild tracked as bead `cng-4gc`.
- Next: bead `cng-4gc` — reconstruct provider dispatch, config persistence, KPI snapshot, insights, cache and wire `registerAiRoutes` deps.

### Checkpoint: 2026-05-26 / repo-wide stabilization

- Done: fixed frontend/backend/test instability across import preview, KPI adjustment dialogs, lazy KPI dialogs, StaffCombobox mocks, ExportDropdown double-select handling, reviewed-row refresh, and server-v4 ESM cron locale import.
- Verify: `pnpm run typecheck:frontend`; `pnpm run typecheck:server-v4`; `pnpm lint`; `pnpm run build:server-v4`; `pnpm run build`; `NODE_OPTIONS=--max-old-space-size=8192 pnpm run test:all` => 398 files passed, 1501 tests passed, 9 skipped.
- Risk: lint still has 31 pre-existing warnings; axe/jsdom still logs pseudo-element `getComputedStyle` warnings during a11y tests, but all tests pass.
- Decision: keep changes scoped to stabilization and test harness compatibility; commit all existing uncommitted work per user request.
- Next: no new open follow-up from this stabilization slice.

### Checkpoint: cng-0if.8.1 / frontend test stabilization partial

- Done: stabilized KPIAdjustments, KPICalculator, reporting*, rules*, MSTAssignment-related tests, and `useDataImporterActionGuards` against the new DOM and async storage/dialog flows.
- Verify: JSON-redirected Vitest targeted commit verify reported `success=True`, `passed=56`, `failed=0`, `errors=0` for modified test files; prior batch evidence: KPIAdjustments 36 pass, KPICalculator 5 pass, reporting* 76 pass, rules* 41 pass, useDataImporterActionGuards 3 pass.
- Risk: Slice 8.2 component tests, 8.3 visual regression, 8.4 a11y, va 8.5 performance chua bat dau; Slice 8.1 test stabilization da xanh theo known failing clusters.
- Decision: close Slice 8.1 scope after final targeted 8.1 verify; continue Slice 8.2+ in a separate slice.
- Next: run/keep final JSON-redirected 8.1 verification evidence, then commit this final Slice 8.1 test-fix batch.

### Checkpoint: cng-sr1.5 / legacy-test-and-orphan-helper-migration complete

- Done: repoint toan bo direct imports con lai trong `tests/**` sang `@kpi/backend-shared/testing`, khoa eager import trong `tests/server.monitor.test.js`, va dua gate `pnpm verify:server-retirement` ve `0 runtime / 0 test / 0 mapped target`.
- Verify: `pnpm exec eslint tests/server.api.test.js tests/server.backup.test.js tests/server.monitor.test.js tests/server.seed.test.js packages/backend-shared/src/testing/index.js`; `pnpm exec vitest run tests/server.api.test.js tests/server.backup.test.js tests/server.monitor.test.js tests/server.seed.test.js --environment node`; `pnpm verify:server-retirement`; `pnpm bd:check`.
- Risk: `packages/backend-shared/src/testing/index.js` van re-export noi bo tu `server/index.js`; neu dong epic ngay bay gio thi chi la hide direct imports, chua retire vat ly legacy entrypoint.
- Decision: close waves `cng-sr1.3..cng-sr1.5`, giu `cng-sr1.6` mo va doi active slice sang test-harness/server-entrypoint retirement that su.
- Next: thiet ke harness thay the cho legacy API test suite de `server/index.js` co the bi bo hoan toan truoc khi xoa cay `server/`.

### Checkpoint: cng-sr1.2 / sqlite-snapshot-and-persistence-extraction complete

- Done: tao `packages/backend-shared/src/persistence/declarationSnapshotSearch.js` + `index.d.ts`, mo rong `@kpi/backend-shared/persistence` exports, repoint 9 runtime consumers trong `server-v4/src/**` va 14 wave-2 test files sang package moi, va them workspace dependency `@kpi/backend-shared` vao root package.
- Verify: `pnpm install`; `pnpm exec eslint server-v4/src/modules/auth/sqliteAuthStore.ts server-v4/src/modules/declarations/sqliteDeclarationRowsTable.ts server-v4/src/modules/declarations/sqliteDeclarationsStore.ts server-v4/src/modules/hq-agencies/sqliteHqAgenciesStore.ts server-v4/src/modules/kpi-adjustments/sqliteKpiAdjustmentsStore.ts server-v4/src/modules/kpi-rules/sqliteKpiRulesStore.ts server-v4/src/modules/teams/sqliteTeamsStore.ts server-v4/src/persistence/reportingProjectionPersistence.ts server-v4/src/persistence/sqliteBusinessSnapshotReader.ts packages/backend-shared/src/persistence/index.js packages/backend-shared/src/persistence/declarationSnapshotSearch.js packages/backend-shared/src/persistence/reportingProjectionStore.js tests/businessSnapshotSqlite.test.js tests/declarationSnapshotSearch.test.js tests/reportingProjectionSqlite.test.js tests/reportingProjectionStore.test.js tests/runtimeStorageLifecycle.test.js tests/server-v4/runtimeRoutes.test.js tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js tests/server-v4/sqliteTeamsStore.test.js tests/server.api.test.js tests/server.seed.test.js tests/sqliteMigrations.test.js tests/teamRosterSqlite.test.js tests/workspaceLayout.test.js`; `pnpm exec vitest run tests/businessSnapshotSqlite.test.js tests/declarationSnapshotSearch.test.js tests/reportingProjectionSqlite.test.js tests/reportingProjectionStore.test.js tests/runtimeStorageLifecycle.test.js tests/server-v4/runtimeRoutes.test.js tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js tests/server-v4/sqliteTeamsStore.test.js tests/server.api.test.js tests/server.seed.test.js tests/sqliteMigrations.test.js tests/teamRosterSqlite.test.js tests/workspaceLayout.test.js --environment node`; `pnpm run typecheck:server-v4`; `pnpm verify:server-retirement`; `pnpm bd:check`.
- Risk: `packages/backend-shared/src/persistence/reportingProjectionStore.js` van con phu thuoc vao `server/reportingReadModels.js` va `server/reportingObservability.js` bang relative import noi bo; do do wave-3 can move reporting helpers som de package khong con cross-import nguọc vao legacy tree.
- Decision: close `cng-sr1.2`; chot wave-2 la boundary migration thanh cong va giu logic runtime/test khong doi.
- Next: `cng-sr1.3` tap trung reporting/export/observability extraction, uu tien xoa nốt runtime imports con lai trong `server-v4/src/modules/reporting/*` va `server-v4/src/legacy/legacy-report-bridge.ts`.

### Checkpoint: cng-ro9.9 / store shim lockdown complete

- Done: doi `src/lib/store.js` thanh shim deprecation 6 dong chi `export *` sang `src/lib/storeRuntime.js`; move toan bo legacy runtime facade sang `src/lib/storeRuntime.js`; bo sung `tests/storeShim.test.js`; giu batch fix `.8` voi `src/lib/importColumnConfig.js` runtime wrapper va commit `2111f22`.
- Verify: `gitnexus_impact(createRulesPersistenceStore)` = `MEDIUM`; `gitnexus_impact(createAuditLogStore)` = `MEDIUM`; `gitnexus_impact(createReportScheduleStore)` = `MEDIUM`; `gitnexus_impact(createKpiAdjustmentStore)` = `MEDIUM`; targeted `eslint` + `vitest` shim regression xanh; `store.js` line count giam ve shim mong.
- Risk: caller import `@/lib/store.js` van con ton tai cho compat, nen lane tiep theo khong duoc them import moi vao shim; `dataImporterRowUtils` va `referenceParsing` van chua migrate direct vi da duoc xep `HIGH` impact o `.8`, nhung khong con can chan closeout epic.
- Decision: dong `cng-ro9.9` va dong luon epic `cng-ro9`; coi `storeRuntime.js` la legacy runtime surface, con `store.js` la compat facade tam thoi.
- Next: khong co child bead nao mo trong lane nay; chon lane moi tu canonical backlog khi user yeu cau tiep.

### Checkpoint: cng-ro9.8 / batch-2

- Done: doi them 14 source/test files low-risk sang direct modules (`DataImporterAssignmentComboboxes`, `dataImporterConfig`, `useDataImporterColumnConfig`, `useDataImporterFilterPresets`, `useKpiAdjustmentFilters`, `categoryOptions`, `guidanceGroups`, `settingsDraft`, `staffOptions`, `KpiAdjustmentDetailDialog`, `KpiAdjustmentSettingsDialog`, `useMSTAssignmentDerivedRowsWorkspace`, `statusDate`, `statusViewModel`) va cap nhat test lien quan.
- Verify: `gitnexus_impact(TeamCombobox)` = `LOW`; `gitnexus_impact(parseMstListInput)` = `LOW`; `gitnexus_impact(useDataImporterColumnConfig)` = `LOW`; `gitnexus_impact(useDataImporterFilterPresets)` = `LOW`; `gitnexus_impact(useKpiAdjustmentFilters)` = `LOW`; `gitnexus_impact(buildStaffOptions)` = `LOW`; `gitnexus_impact(resolveCategoryOptions)` = `LOW`; `gitnexus_impact(buildGuidanceGroups)` = `LOW`; `gitnexus_impact(buildSettingsDraft)` = `LOW`; `gitnexus_impact(KpiAdjustmentDetailDialog)` = `LOW`; `gitnexus_impact(KpiAdjustmentSettingsDialog)` = `LOW`; `gitnexus_impact(computeStatusDisplay)` = `LOW`; `gitnexus_impact(buildStatusViewModel)` = `LOW`; `gitnexus_impact(useMSTAssignmentDerivedRowsWorkspace)` = `LOW`; targeted `eslint` + `vitest` gates deu xanh.
- Risk: con 24 file `src` van import `@/lib/store.js`; nhom residual nay chu yeu dung wrapper singleton (`getTeamRoster`, `getHQAgencies`, `getKpiAdjustments`, `getAuditLogs`, `getMSTHistoryEntries`, `saveDeclRows`, ...) nen tiep tuc migrate le tung caller trong `.8` se cho loi ich thap va de mo rong scope.
- Decision: chot `cng-ro9.8` sau batch-2, giu `dataImporterRowUtils` va `referenceParsing` cho pha shim/runtime vi da co gate `HIGH`, va chuyen sang `.9` de dua runtime wiring ra khoi `store.js`.
- Next: dong `cng-ro9.8`, claim `cng-ro9.9`, chay impact cho runtime extraction symbols, va lam `store.js` thanh compat shim mong.

### Checkpoint: cng-ro9.8 / batch-1

- Done: doi 8 caller low-risk dang import `normalize*` tu `@/lib/store.js` sang `@/lib/storeCoreHelpers.js` (`AccountPermissionGroupsPanel`, `TeamManagerMemberPanel`, `StaffCombobox`, `staffComboboxOptions`, `dataImporterDeclarationStatus`, `dataImporterDuplicateReviewUtils`, `dataImporterLicenseUtils`, `useDataImporterSessionFilters`).
- Verify: `gitnexus_impact(buildStaffComboboxTeams)` = `LOW`; `gitnexus_impact(AccountPermissionGroupsPanel)` = `LOW`; `gitnexus_impact(TeamManagerMemberPanel)` = `LOW`; `gitnexus_impact(resolveDeclarationStatus)` = `LOW`; `gitnexus_impact(useDataImporterSessionFilters)` = `LOW`; `gitnexus_impact(formatDuplicateGroupLabel)` = `LOW`; `gitnexus_impact(ensureCOFields)` = `LOW`; `pnpm exec eslint src/components/account-manager/AccountPermissionGroupsPanel.jsx src/components/dataImporter/dataImporterDeclarationStatus.js src/components/dataImporter/dataImporterDuplicateReviewUtils.js src/components/dataImporter/dataImporterLicenseUtils.js src/components/dataImporter/useDataImporterSessionFilters.js src/components/shared/StaffCombobox.jsx src/components/shared/staffComboboxOptions.js src/components/team-manager/TeamManagerMemberPanel.jsx tests/accountPermissionGroupsPanel.test.jsx tests/dataImporterDeclarationStatus.test.jsx tests/dataImporterDuplicateReviewUtils.test.js tests/dataImporterLicenseUtils.test.js tests/staffComboboxOptions.test.js tests/teamManagerMemberPanel.test.jsx tests/useDataImporterSessionFilters.test.jsx`; `pnpm exec vitest run tests/accountPermissionGroupsPanel.test.jsx tests/dataImporterDeclarationStatus.test.jsx tests/dataImporterDuplicateReviewUtils.test.js tests/dataImporterLicenseUtils.test.js tests/staffComboboxOptions.test.js tests/teamManagerMemberPanel.test.jsx tests/useDataImporterSessionFilters.test.jsx --environment jsdom`.
- Risk: `gitnexus_impact(buildRosterTeams)` = `HIGH`, nen `src/components/dataImporter/dataImporterRowUtils.js` va nhung caller keo theo chua duoc migrate trong batch nay; tong caller `@/lib/store.js` van con cao.
- Decision: ship `.8` theo nhieu dot nho; uu tien batch normalize/helper `LOW` truoc, chua mo khoa shim `.9` cho den khi residual caller giam them.
- Next: chay `pnpm bd:check` + `gitnexus_detect_changes(scope=all)` cho batch-1, commit progress `.8`, roi danh gia dot tiep theo (helper/constants low-risk con lai) truoc khi quyet dinh co the mo `cng-ro9.9` hay chua.

### Checkpoint: cng-ro9.7

- Done: tao `src/lib/storeCoreHelpers.js` va `src/lib/declMutationHelpers.js`; doi `src/lib/store.js` sang import/re-export helper core thay vi giu implementation inline; cap nhat `declReadStore`/`declWriteStore`/`declMutationStore` de default helper den tu module moi thay vi phu thuoc implementation noi bo trong `store.js`.
- Verify: `gitnexus_impact` cho `sanitizePartialDeclUpdates` va `applyPartialUpdatesToRow` = `LOW`; cac helper generic (`normalizeStr`/`normalizeMST`/`normalizeName`/`normalizeDeclarationNumber`/`safeParse`) bi GitNexus disambiguate sang homonym server-side nen da bo sung `gitnexus_context(..., file_path: "src/lib/store.js")` de xac nhan caller frontend truoc khi giu facade export khong doi; `pnpm exec eslint src/lib/storeCoreHelpers.js src/lib/declMutationHelpers.js src/lib/declReadStore.js src/lib/declWriteStore.js src/lib/declMutationStore.js src/lib/store.js tests/storeCoreHelpers.test.js tests/declMutationHelpers.test.js tests/declReadStore.test.js tests/declWriteStore.test.js tests/declMutationStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/storeCoreHelpers.test.js tests/declMutationHelpers.test.js tests/declReadStore.test.js tests/declWriteStore.test.js tests/declMutationStore.test.js tests/store.test.js --environment jsdom`.
- Risk: `normalizeStr`/`normalizeMST`/`normalizeName`/`normalizeDeclarationNumber` van co caller frontend rong, nen `.7` chi doi ownership implementation va giu `store.js` la facade/re-export; caller migration de lai cho `cng-ro9.8`.
- Decision: move helper code ra module rieng, bo helper private khoi `store.js`, va de declaration stores tu co default helper noi bo; khong doi import cua caller ben ngoai trong slice nay.
- Next: close `cng-ro9.7`, chuyen `cng-ro9.8` sang `in_progress`, scan importers con dung `@/lib/store.js`, va migrate theo dot low-risk truoc khi danh gia co mo duoc `cng-ro9.9` hay khong.

### Checkpoint: cng-ro9.6

- Done: tao `src/lib/declMutationStore.js` voi `createDeclMutationStore`; doi `src/lib/store.js` sang declaration mutation facade mong cho `saveDeclRowDiffs`/`updateDeclRowFields`/`softDeleteDeclRows`/`hardDeleteDeclRows`/`restoreDeclRows`/`markDeclRowsReviewed`/`unmarkDeclRowsReviewed`; them `tests/declMutationStore.test.js`.
- Verify: `gitnexus_impact(saveDeclRowDiffs/updateDeclRowFields/softDeleteDeclRows/hardDeleteDeclRows/restoreDeclRows/markDeclRowsReviewed/unmarkDeclRowsReviewed)` = `LOW`; `pnpm exec eslint src/lib/declMutationStore.js src/lib/store.js tests/declMutationStore.test.js tests/store.test.js tests/useDataImporterSavedEdits.test.jsx tests/useDataImporterRowMutations.test.jsx tests/useDataImporterReviewActions.test.jsx tests/useDataImporterWorkflowSession.test.jsx tests/useDataImporterSessionSyncBundle.test.jsx tests/server.api.test.js`; `pnpm exec vitest run tests/declMutationStore.test.js tests/store.test.js tests/useDataImporterSavedEdits.test.jsx tests/useDataImporterRowMutations.test.jsx tests/useDataImporterReviewActions.test.jsx tests/useDataImporterWorkflowSession.test.jsx tests/useDataImporterSessionSyncBundle.test.jsx --environment jsdom`; `pnpm exec vitest run tests/server.api.test.js --environment node`.
- Risk: `saveDeclRowDiffs` va `restoreDeclRows` van co d=1 callers trong DataImporter hooks; can tiep tuc giu facade va contract return shape on dinh cho lane caller migration. `gitnexus_detect_changes()` du kien van coarse tren `store.js` vi hot file attribution.
- Decision: chi move implementation mutation lane sang module rieng, con `sanitizePartialDeclUpdates`/`applyPartialUpdatesToRow`/history + deleted-log helpers van o lai `store.js` va duoc inject vao module moi de danh scope cho `cng-ro9.7`.
- Next: chuyen active slice sang `cng-ro9.7`, chay impact cho shared helper symbols, va tach helper core dung chung cho declaration lanes truoc khi bat dau caller migration.

### Checkpoint: cng-ro9.5

- Done: tao `src/lib/declWriteStore.js` voi `createDeclWriteStore`; doi `src/lib/store.js` sang facade mong cho `previewDeclRows`/`saveDeclRows`; giu `persistAndAnnotateDeclRows` lai trong `store.js` va inject vao module moi de khong lan sang mutation lane; them `tests/declWriteStore.test.js`.
- Verify: `pnpm exec eslint src/lib/declWriteStore.js src/lib/store.js tests/declWriteStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/declWriteStore.test.js tests/store.test.js tests/automation.flows.test.js tests/hqIntegration.test.js tests/dataImporter.preview.test.jsx --environment jsdom`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)`.
- Risk: `gitnexus_impact(previewDeclRows)` = `LOW`; `saveDeclRows` can phai resolve bang `gitnexus_context(name=saveDeclRows,file_path=src/lib/store.js)` do target-name ambiguous, va `detect_changes()` van danh dau `critical` vi attribution coarse tren hot file `store.js`.
- Decision: chi move helper thuoc save/import pipeline (`buildImportLogEntry`, `normalizeImportErrorRow`, `computeDeclImportDiff`, MST dry-run/addition logic) sang module moi; helper chung cho mutation lane van de lai va inject de giu scope.
- Next: chuyen active slice sang `cng-ro9.6`, chay impact cho declaration lifecycle mutation facades, va tach update/delete/restore/review lane sang module rieng.

### Checkpoint: cng-ro9.4

- Done: tao `src/lib/declReadStore.js` voi `createDeclReadStore`; doi `src/lib/store.js` sang declaration read/query facade mong cho `getDeclRowsRaw`/`getDeclRows`/`refreshDeclRowsFromServer`/`sortDeclRows`/`getRecentDeclRows`/`getData`; them `tests/declReadStore.test.js`; bo sung regression facade `getData` trong `tests/store.test.js`.
- Verify: `pnpm exec eslint src/lib/declReadStore.js src/lib/store.js tests/declReadStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/declReadStore.test.js tests/store.test.js tests/dataImporter.preview.test.jsx tests/hqIntegration.test.js tests/useDataImporterSync.test.jsx tests/useKpiAdjustmentFormWorkspace.test.jsx --environment jsdom`; `gitnexus_detect_changes(scope=all)`.
- Risk: `gitnexus_impact(sortDeclRows)` = `HIGH` va `gitnexus_impact(getDeclRowsRaw)` = `CRITICAL`; can tiep tuc giu extraction o muc move-only/facade-only, va dien giai `detect_changes()` theo diff thuc te vi `src/lib/store.js` la hot file.
- Decision: giu nguyen behavior read/query byte-for-byte, dung closure injection hai chieu giua `declReadStore` va `hqAgencyStore` thay vi doi contract giua cac domain, va chua mo rong sang preview/save lane.
- Next: chuyen active slice sang `cng-ro9.5`, chay impact cho `previewDeclRows`/`saveDeclRows`, va tach declaration save pipeline sang module rieng.

### Checkpoint: cng-ro9.3

- Done: tach team roster thanh `src/lib/teamRoster.js`, wire facade `getTeamRoster`/`setTeamRoster`/`subscribeTeamRoster`/`mapMemberNamesToTeams`/`applyTeamRosterToMST` trong `src/lib/store.js`, va them test module rieng `tests/teamRosterStore.test.js`.
- Verify: `pnpm exec eslint src/lib/teamRoster.js src/lib/store.js tests/teamRosterStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/teamRosterStore.test.js tests/store.test.js tests/useDataImporterEditAccess.test.jsx tests/useDataImporterImportFlow.test.jsx tests/useDataImporterWorkflowSession.test.jsx --environment jsdom`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)`.
- Risk: `gitnexus_impact(getTeamRoster)` = `CRITICAL`; `gitnexus_detect_changes()` van danh dau `critical` vi file-level attribution tren `store.js`, can tiep tuc coi `store.js` la hot file khi danh gia scope.
- Decision: giu extraction o muc move-only/facade-only, inject `sanitizeMSTRow` vao module team roster thay vi cho module moi import nguoc `store.js`, va khong doi roster payload/audit contract hien tai.
- Next: claim `cng-ro9.4`, chay impact cho `getDeclRows`/`getData`, va tach declaration read/query helpers qua module rieng truoc khi dong vao save pipeline.

## Execution Matrix

| ID | Scope | Test Gate | Status | Evidence |
| --- | --- | --- | --- | --- |
| cng-0s2.4 | Auth payload normalization (v4 envelope + legacy fallback), auth mock update | `tests/auth.test.jsx` + auth/api related tests | done | `pnpm exec vitest run tests/auth.test.jsx tests/accountManager.staff.test.jsx --environment jsdom`; `pnpm exec eslint src/auth/localAuth.js tests/helpers/mockApiState.js tests/auth.test.jsx tests/accountManager.staff.test.jsx` |
| cng-0s2.2 | Import enable flow + disable reason UX | `tests/dataImporterShellProps.test.js`, `tests/dataImporterFileActions.test.jsx` (+ importer hooks) | done | `pnpm exec vitest run tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx tests/dataImporterImportGate.test.js --environment jsdom`; `pnpm exec eslint src/components/dataImporter/importGate.js src/components/dataImporter/dataImporterShellProps.js src/components/dataImporter/DataImporterFileActions.jsx src/components/dataImporter/useDataImporterImportFlow.js src/components/dataImporter/useDataImporterWorkflowSession.js tests/dataImporterImportGate.test.js tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx` |
| cng-0s2.3 | Reporting export visibility/permission consistency | `tests/reportingScopeSections.test.jsx`, `tests/reportViewer.test.jsx` (+ reporting actions/panels) | done | `pnpm exec vitest run tests/reportingScopeSections.test.jsx tests/reportViewer.test.jsx tests/reportingPanels.test.jsx tests/useReportViewerActions.test.jsx tests/reportingExportState.test.js --environment jsdom`; `pnpm exec eslint src/components/ReportViewer.jsx src/components/reporting/reportingExportState.js src/components/reporting/useReportViewerActions.js src/components/reporting/ReportingStaffSection.jsx src/components/reporting/ReportingTeamSection.jsx src/components/reporting/StaffDetailCard.jsx src/components/reporting/TeamDetailCard.jsx tests/reportingExportState.test.js tests/reportingScopeSections.test.jsx tests/useReportViewerActions.test.jsx` |
| cng-0s2.1 | Runtime smoke + closure/reconcile | `pnpm run test:playwright:runtime`, `pnpm bd:check` | done | `pnpm exec vitest run tests/auth.test.jsx tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/reportingScopeSections.test.jsx --environment jsdom`; `pnpm exec vitest run tests/server-v4/appShell.test.js tests/server.api.test.js --environment node`; `pnpm run test:playwright:runtime`; `pnpm exec eslint src/auth/localAuth.js src/components/ReportViewer.jsx src/components/dataImporter/importGate.js src/components/dataImporter/DataImporterFileActions.jsx src/components/dataImporter/dataImporterShellProps.js src/components/dataImporter/useDataImporterImportFlow.js src/components/dataImporter/useDataImporterWorkflowSession.js src/components/reporting/reportingExportState.js src/components/reporting/useReportViewerActions.js src/components/reporting/ReportingStaffSection.jsx src/components/reporting/ReportingTeamSection.jsx src/components/reporting/StaffDetailCard.jsx src/components/reporting/TeamDetailCard.jsx tests/helpers/mockApiState.js tests/auth.test.jsx tests/dataImporterImportGate.test.js tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx tests/reportingExportState.test.js tests/reportingScopeSections.test.jsx tests/useReportViewerActions.test.jsx`; `pnpm bd:check` |

## Checkpoint Log

- Checkpoint 38 (store decomposition bootstrap complete):
  - Done: mo epic `cng-ro9` + child chain `cng-ro9.1`, `cng-bl9`, `cng-ro9.2..cng-ro9.9`; tao board `docs/store-decomposition-execution-board.md`; reparent `cng-bl9`; khoa protocol anti-drop trong `task.md` + `docs/open-backlog.md`.
  - Verify: `pnpm bd:safe -- children cng-ro9 --json`; `pnpm bd:safe -- show cng-ro9.1 --json`; `pnpm bd:safe -- show cng-bl9 --json`; `pnpm bd:check`.
  - Risk: metadata/title trong BD van bi cat ngan o mot so issue cu, nen board/notebook van la source-of-truth cho resume lane nay.
  - Decision: dong `cng-ro9.1`, chuyen active slice sang `cng-bl9`, va giu quy tac `1 slice = 1 bead = 1 verify gate` cho toan bo decomposition program.
  - Next: tach audit log helpers ra `src/lib/auditLog.js`, giu facade trong `src/lib/store.js`, va bo sung test rieng cho module moi.

- Checkpoint 39 (cng-bl9 audit extraction complete):
  - Done: tao `src/lib/auditLog.js` voi `createAuditLogStore`; doi `src/lib/store.js` sang audit facade mong; them `tests/auditLogStore.test.js`; bo sung regression facade trong `tests/store.test.js`.
  - Verify: `pnpm exec vitest run tests/auditLogStore.test.js --environment node`; `pnpm exec vitest run tests/store.test.js --environment jsdom`; `pnpm exec vitest run tests/server.api.test.js --environment node`; `pnpm exec eslint src/lib/auditLog.js src/lib/store.js tests/auditLogStore.test.js tests/store.test.js`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_detect_changes(scope=all)` bao `critical` chu yeu vi `src/lib/store.js` la file hot path lon va graph hien tai attribute thay doi o muc file-level; pham vi sua thuc te cua slice nay chi la move-only quanh audit facade + notebook docs, da duoc regression test che phu.
  - Decision: dong `cng-bl9`, chuyen baton sang `cng-ro9.2`, va giu nguyen quy tac khong doi signature/behavior trong cac wave extraction risk cao.
  - Next: chay impact cho `getRules` va `setRules`, sau do tach rules persistence thanh module rieng co test.

- Checkpoint 40 (cng-ro9.3 team roster extraction complete):
  - Done: tao `src/lib/teamRoster.js` voi `createTeamRosterStore`; doi `src/lib/store.js` sang roster facade mong; them `tests/teamRosterStore.test.js`; giu regression roster/store trong `tests/store.test.js`.
  - Verify: `pnpm exec eslint src/lib/teamRoster.js src/lib/store.js tests/teamRosterStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/teamRosterStore.test.js tests/store.test.js tests/useDataImporterEditAccess.test.jsx tests/useDataImporterImportFlow.test.jsx tests/useDataImporterWorkflowSession.test.jsx --environment jsdom`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_impact(getTeamRoster)` da canh bao `CRITICAL`, va `gitnexus_detect_changes(scope=all)` van coarse-attribute nhieu symbol trong `src/lib/store.js`; can tiep tuc giam scope o cac wave declaration tiep theo va giai nghia detect-changes theo diff thuc te.
  - Decision: giu extraction team roster o muc facade-only, inject `sanitizeMSTRow` vao module team roster de khong tao cycle, va khong doi behavior roster seed/save/map/apply.
  - Next: chuyen active slice sang `cng-ro9.4`, chay impact cho declaration read facades, va tach read/query helpers sang module rieng truoc khi mo save pipeline.

- Checkpoint 41 (cng-ro9.4 declaration read extraction complete):
  - Done: tao `src/lib/declReadStore.js` voi `createDeclReadStore`; doi `src/lib/store.js` sang read/query facade mong cho `getDeclRowsRaw`/`getDeclRows`/`refreshDeclRowsFromServer`/`sortDeclRows`/`getRecentDeclRows`/`getData`; them `tests/declReadStore.test.js`; bo sung regression `getData` trong `tests/store.test.js`.
  - Verify: `pnpm exec eslint src/lib/declReadStore.js src/lib/store.js tests/declReadStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/declReadStore.test.js tests/store.test.js tests/dataImporter.preview.test.jsx tests/hqIntegration.test.js tests/useDataImporterSync.test.jsx tests/useKpiAdjustmentFormWorkspace.test.jsx --environment jsdom`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_impact(sortDeclRows)` bao `HIGH`, `gitnexus_impact(getDeclRowsRaw)` bao `CRITICAL`, va `gitnexus_detect_changes(scope=all)` van coarse-attribute tren `src/lib/store.js`; can tiep tuc xu ly wave declaration theo huong move-only/facade-only.
  - Decision: giu nguyen logic read/query, khong doi public contract, va dung closure injection giua declaration read store voi HQ agency store de tranh cycle import.
  - Next: chuyen active slice sang `cng-ro9.5`, chay impact cho `previewDeclRows`/`saveDeclRows`, va tach save/import pipeline sang module rieng truoc khi mo mutations.

- Checkpoint 19 (frontend modernization track bootstrap):
  - Done: mo epic `cng-1wj` va child chain `cng-1wj.1..cng-1wj.11` trong BD, reconcile `docs/open-backlog.md` de phan shell/state modernization thanh phase ro rang, va claim `cng-1wj.1` lam active slice.
  - Verify: `wsl -d Ubuntu-2204 -u sam -- bash -lc "cd /mnt/e/GPT/kpi_source_code_v4 && bd list --json"`; `pnpm bd:check`.
  - Risk: `bd-safe` qua WSL lam noisy stdout khi tao bead hang loat, nen dependency graph duoc normalize bang WSL direct `bd`; labels trong DB tam thoi giu toi gian, backlog/notebook moi la nguon phase/task mo ta day du.
  - Decision: uu tien graph dung + source-of-truth docs ro rang thay vi co gang perfect labels trong database ngay turn nay.
  - Next: hoan tat `cng-1wj.1` bang implementation brief fact-check cho `Opus_review_v2.md`, sau do bat dau `cng-1wj.2` voi Stitch design foundation.

- Checkpoint 20 (frontend modernization phase 0 freeze complete):
  - Done: them brief `docs/opus-review-v2-modernization-brief-2026-04-02.md` de khoa verified/stale/deferred findings, boundary implementation, va design foundation tu Stitch project `projects/2389602522155416936`; close `cng-1wj.1`, close `cng-1wj.2`, va chuyen `cng-1wj.3` sang `in_progress`.
  - Verify: `wsl -d Ubuntu-2204 -u sam -- bash -lc "cd /mnt/e/GPT/kpi_source_code_v4 && bd close cng-1wj.1 && bd close cng-1wj.2 && bd update cng-1wj.3 --status in_progress && bd sync"`; Stitch artifacts `assets/ec04f12fca7146309a2f634e5bbe79e9`, screen ids `193b4bde927044268f33dd3178e05e97`, `f4c9e8d98e6845549793d5253d7dc1da`, `a740538e976e40b2bb3602ee62ff7cdf`, `91e753611e0747aca034c25862fe87c4`.
  - Risk: 2/4 Stitch screens tra ve mobile composition thay vi desktop shell; chung chi duoc dung lam visual reference, khong phai viewport contract cuoi cung.
  - Decision: giu source-of-truth design trong brief + project id, roi bat dau implement shell navigation/dashboard tren codebase thay vi tiep tuc lap lai planning.
  - Next: sua `src/lib/appShellNavigation.js`, `src/App.jsx`, `src/components/KPICalculator.jsx`, `src/components/appShell/AppShellFrame.jsx` va test de ship `cng-1wj.3 -> cng-1wj.5`.

- Checkpoint 21 (frontend modernization wave A complete):
  - Done: close `cng-1wj.3..cng-1wj.9`; ship URL shell contract, unified shell/header cleanup, dashboard landing, command center decomposition, workflow-guide collapse persistence, async state primitives, va wave A state extraction qua `useKpiShellState`, `useCommandCenterState`, `buildAppDashboardSummaryState`.
  - Verify: `wsl -d Ubuntu-2204 -u sam -- bash -lc "cd /mnt/e/GPT/kpi_source_code_v4 && bd close cng-1wj.3 && bd close cng-1wj.4 && bd close cng-1wj.5 && bd close cng-1wj.6 && bd close cng-1wj.7 && bd close cng-1wj.8 && bd close cng-1wj.9 && bd sync"`; `pnpm exec vitest run tests/useKpiShellState.test.jsx tests/useCommandCenterState.test.jsx tests/appDashboardSummary.test.js tests/commandCenter.test.jsx tests/appDashboardLanding.test.jsx tests/appShellWorkflowState.test.js tests/appShellWorkflowGuide.test.jsx tests/appShellFrame.test.jsx tests/kpiCalculator.navigation.test.jsx --environment jsdom`; `pnpm exec eslint src/components/KPICalculator.jsx src/components/CommandCenter.jsx src/components/appShell/AppDashboardLanding.jsx src/components/appShell/useKpiShellState.js src/components/appShell/appDashboardSummary.js src/components/command-center/useCommandCenterState.js tests/useKpiShellState.test.jsx tests/useCommandCenterState.test.jsx tests/appDashboardSummary.test.js tests/commandCenter.test.jsx tests/appDashboardLanding.test.jsx tests/kpiCalculator.navigation.test.jsx`.
  - Risk: `gitnexus_detect_changes()` van co the bao scope rong/critical vi index chua refresh va diff hien tai gom ca phase 0-2 + wave A; can dien giai ket qua nay nhu stale-index warning, khong phai regression xac nhan.
  - Decision: dung lai sau wave A thay vi mo rong sang wave B trong cung session, de giu scope nho va verify-on-green.
  - Next: mo `cng-1wj.10` cho reporting filters/presets, adjustments, import, health theo tung domain hook/store nho; chua dong `cng-1wj.11`.

- Checkpoint 22 (wave B started with reporting schedule extraction):
  - Done: tao `src/lib/reportSchedules.js` de dong goi normalize/persistence/audit wiring cho report schedules, doi `src/lib/store.js` sang facade wrappers giu nguyen public API, va them regression suite `tests/reportSchedules.test.js`.
  - Verify: `pnpm exec vitest run tests/reportSchedules.test.js tests/store.test.js --environment jsdom`; `pnpm exec eslint src/lib/reportSchedules.js src/lib/store.js tests/reportSchedules.test.js`; `pnpm bd:check`.
  - Risk: wave B moi chi tach xong report schedules; cac domain con lai trong `store.js` (KPI adjustments/import/health) van chua duoc cat nho nen blast radius cua turn sau van can impact gate rieng truoc khi sua.
  - Decision: bat dau wave B bang reporting schedule slice vi co blast radius thap va co contract test ro rang, thay vi nhay thang vao `KPIAdjustments`/import path lon hon.
  - Next: tiep tuc `cng-1wj.10` voi KPI adjustments state extraction, sau do den import va health state.

- Checkpoint 23 (wave B import column config extraction):
  - Done: tao `src/lib/importColumnConfig.js` de tach normalization/persistence/subscription cho import column config, doi `src/lib/store.js` sang facade wrappers giu nguyen `getImportColumnConfig`/`saveImportColumnConfig`/`subscribeImportColumnConfig`, va them regression suite `tests/importColumnConfig.test.js`.
  - Verify: `pnpm exec vitest run tests/importColumnConfig.test.js tests/reportSchedules.test.js tests/store.test.js tests/useDataImporterColumnConfig.test.jsx --environment jsdom`; `pnpm exec eslint src/lib/importColumnConfig.js src/lib/reportSchedules.js src/lib/store.js tests/importColumnConfig.test.js tests/reportSchedules.test.js`.
  - Risk: KPI adjustments helper graph van bao `HIGH/CRITICAL`, nen turn tiep theo khong nen tiep tuc theo huong tach settings/helpers cua adjustment trong cung buoc voi importer.
  - Decision: tiep tuc uu tien low-risk import slice de lam monolith nho dan ma khong mo them regression hot-path; defer KPI adjustments sang mot sub-slice rieng sau khi khoanh symbol an toan hon.
  - Next: trong `cng-1wj.10`, danh gia slice ke tiep giua health/import runtime state va KPI adjustments facade nho.

- Checkpoint 24 (wave B KPI adjustments extraction complete):
  - Done: tao `src/lib/kpiAdjustments.js` de tach toan bo settings/persistence/audit/grouping logic cho KPI adjustments, doi `src/lib/store.js` sang facade wrappers giu nguyen public API, va them regression suite `tests/kpiAdjustmentsStore.test.js`.
  - Verify: `pnpm exec vitest run tests/kpiAdjustmentsStore.test.js tests/store.test.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/automation.flows.test.js --environment jsdom`; `pnpm exec eslint src/lib/kpiAdjustments.js src/lib/store.js tests/kpiAdjustmentsStore.test.js`.
  - Risk: `getKpiAdjustments` van la symbol `HIGH` trong impact graph, nen phase tiep theo khong nen mo rong state rewrite; chi nen chay hardening gates + shell smoke tren public contract hien co.
  - Decision: xem `cng-1wj.10` da dat muc tieu wave B bang facade extraction tang dan, khong big-bang rewrite `store.js`.
  - Next: claim `cng-1wj.11`, chay full hardening gates (lint/test/playwright shell smoke), va cap nhat rollout/handoff notes cho frontend modernization track.

- Checkpoint 25 (frontend modernization hardening complete):
  - Done: harden Playwright runtime smoke theo contract runtime that (`/api/v4/health`, exact reporting scope button selectors, `loginAsAdmin` wait logic), rerun shell/state regression matrix, close `cng-1wj.11`, va dong epic `cng-1wj`.
  - Verify: `pnpm exec vitest run tests/kpiAdjustmentsStore.test.js tests/store.test.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/automation.flows.test.js --environment jsdom`; `pnpm exec vitest run tests/useKpiShellState.test.jsx tests/useCommandCenterState.test.jsx tests/appDashboardSummary.test.js tests/commandCenter.test.jsx tests/appDashboardLanding.test.jsx tests/appShellWorkflowState.test.js tests/appShellWorkflowGuide.test.jsx tests/appShellFrame.test.jsx tests/kpiCalculator.navigation.test.jsx --environment jsdom`; `pnpm exec playwright test --config playwright.runtime.config.mjs tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js`; `pnpm exec eslint tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js tests/playwright/utils.js`.
  - Risk: `src/lib/kpiAdjustments.js` van hon 800 LOC sau extraction; hien tai khong mo them refactor de tranh mo rong blast radius sau khi hardening da xanh.
  - Decision: ghi ro follow-up nay la deferred, chi quay lai tach nho `src/lib/kpiAdjustments.js` khi mot slice KPI adjustments/adjustments hardening trong tuong lai da can cham file do.
  - Next: khong con bead mo; neu mo lai lane KPI adjustments thi uu tien chia `src/lib/kpiAdjustments.js` thanh cac submodule nho hon (`settings`, `persistence`, `audit/history`) truoc khi them feature moi.

- Checkpoint 26 (kpi adjustments module decomposition bootstrap):
  - Done: commit closeout `cng-1wj.11` thanh `3810a91`, tao bead `cng-1se`, claim `in_progress`, va chot cutline refactor noi bo cho `src/lib/kpiAdjustments.js`.
  - Verify: `pnpm bd:check`; `pnpm exec eslint tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js tests/playwright/utils.js`; `pnpm exec playwright test --config playwright.runtime.config.mjs tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `createKpiAdjustmentStore` co blast radius `MEDIUM` qua facade `src/lib/store.js`; doi ten hoac doi contract se lan rong rat nhanh.
  - Decision: chi tach implementation noi bo, giu nguyen export names va object shape cua `createKpiAdjustmentStore()`.
  - Next: extract `constants`, `settings`, `entries`, `createStore`, them tests module-level, va rerun targeted regression suite.

- Checkpoint 27 (kpi adjustments module decomposition complete):
  - Done: tach `src/lib/kpiAdjustments.js` thanh facade mong + 4 module noi bo (`constants`, `settings`, `entries`, `createStore`), bo sung `tests/kpiAdjustments.settings.test.js` va `tests/kpiAdjustments.entries.test.js`, va reconcile notebook/backlog theo trang thai "code/test done, cho commit".
  - Verify: `pnpm exec eslint src/lib/kpiAdjustments.js src/lib/kpiAdjustments/*.js tests/kpiAdjustmentsStore.test.js tests/kpiAdjustments.settings.test.js tests/kpiAdjustments.entries.test.js`; `pnpm exec vitest run tests/kpiAdjustmentsStore.test.js tests/kpiAdjustments.settings.test.js tests/kpiAdjustments.entries.test.js tests/store.test.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/automation.flows.test.js --environment jsdom`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)` (risk `low`, chi gom `src/lib/kpiAdjustments.js`, `task.md`, `docs/open-backlog.md`; symbol list tren index chua refresh nen van gan vao file facade cu).
  - Risk: phan refactor nay moi duoc verify trong worktree local, chua co commit rieng; neu can chuyen tay session thi phai dua tren `task.md` + `git status` de tranh bo sot diff.
  - Decision: giu nguyen surface `@/lib/kpiAdjustments.js`/`store.js`, khong mo rong scope sang feature moi hay doi contract runtime.
  - Next: cho user quyet dinh co commit slice `cng-1se` hay tiep tuc turn moi.

- Checkpoint 18 (ad hoc GitNexus upgrade for repo usage):
  - Done: xac minh `npx gitnexus --version` dang dung cache cu `1.4.8`, trong khi `codex mcp list` da tro toi `cmd /c npx -y gitnexus@latest mcp`; cap nhat `package.json` (`gitnexus:analyze`, `gitnexus:serve`) va `scripts/gitnexus-refresh.mjs` de buoc repo dung `npx -y gitnexus@latest`, chinh test `tests/gitnexus-refresh.test.js` theo invocation moi, va dong bo huong dan trong `AGENTS.md`/`CLAUDE.md` sang `pnpm run gitnexus:analyze` + direct-call fallback `npx -y gitnexus@latest ...`.
  - Verify: `pnpm exec eslint scripts/gitnexus-refresh.mjs tests/gitnexus-refresh.test.js`; `pnpm exec vitest run tests/gitnexus-refresh.test.js --environment node`; `pnpm run gitnexus:analyze -- --help`; `npx -y gitnexus@latest --version`; `codex mcp list`; `Select-String -Path AGENTS.md,CLAUDE.md -Pattern 'pnpm run gitnexus:analyze|gitnexus@latest analyze --embeddings'`.
  - Risk: repo hien theo doi `gitnexus@latest` nen nhung thay doi lon o upstream co the anh huong hanh vi trong tuong lai; neu can reproducible build thi buoc tiep theo la pin sang mot version cu the.
  - Decision: uu tien latest de dong bo voi README/upstream va cau hinh MCP global hien co, thay vi pin tam thoi `1.5.3`.
  - Next: neu can khoa version on dinh, doi sang `gitnexus@1.5.3` (hoac version mong muon) cho package scripts + MCP config global trong mot slice rieng.

- Checkpoint 17 (ad hoc dev backend stale dist guard):
  - Done: xac dinh banner `HTTP 404 Not Found` o dev khong do route source bi mat ma do `pnpm server` dang nap `dist/server-v4` cu; them helper `scripts/server-v4-build-sync.mjs` de check canary compiled outputs (`index.js`, `app/build-v4-app.js`, `app/shared-sync/sharedSyncRoutes.js`) va auto-chay `pnpm build:server-v4` trong `scripts/start-backend.mjs` khi dist thieu/stale.
  - Verify: `pnpm exec vitest run tests/serverV4BuildSync.test.js tests/appsApiStartServer.test.js tests/appsApiStart.test.js --environment node`; `pnpm exec eslint scripts/start-backend.mjs scripts/server-v4-build-sync.mjs tests/serverV4BuildSync.test.js`.
  - Risk: startup dev lan dau sau khi source `server-v4` thay doi se ton them thoi gian build; production path van skip guard nay de tranh side effect ngoai y muon.
  - Decision: fix dung o startup workflow, khong mo rong sua client/shared-sync runtime vi source route da dung.
  - Next: user retest `pnpm server` + reload app dev; neu banner bien mat thi khong can mo bead moi.

- Checkpoint 16 (ad hoc broader sync regression repair):
  - Done: sua `src/lib/storageClient.js` de cho phep remote sync khi `baseUrl` rong trong node/test va giu uu tien internal proxy cho shared-sync bootstrap, dong thoi sua `src/auth/localAuth.js` de `fetchWithAuth` khong rebuild absolute dev base trong `MODE=test` cho nhung request da duoc route qua proxy noi bo.
  - Verify: `pnpm exec vitest run tests/storageClient.test.js --environment node`; `pnpm exec vitest run tests/storageClient.test.js tests/store.test.js tests/server-v4/sharedSyncRoutes.test.js tests/server-v4/sharedSyncDeclarationPatch.test.js tests/server-v4/declarationsStore.test.js tests/server-v4/postgresDeclarationsRoute.test.js tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js --environment node`; `pnpm exec vitest run tests/auth.test.jsx --environment jsdom`; `pnpm exec eslint src/lib/storageClient.js src/auth/localAuth.js tests/storageClient.test.js tests/auth.test.jsx`; `gitnexus_detect_changes(scope=all)`.
  - Risk: impact gate cho `fetchWithAuth` va `buildUrl` la `CRITICAL`; patch da gioi han o dev/test proxy heuristics, nhung worktree uncommitted van bao gom diff SQLite/docs cua slice truoc nen `detect_changes()` tiep tuc bao scope rong o muc file/process.
  - Decision: broader sync regression da xanh tro lai va du dieu kien de commit sau nay, nhung giu nguyen worktree local theo yeu cau user.
  - Next: neu user yeu cau, buoc tiep theo la gom diff thanh commit hoac tiep tuc chay them gate rong hon.

- Checkpoint 15 (SYNC-6 late closure bead `cng-yn6.7`):
  - Done: them canonical SQLite declaration live rows (`declaration_live_rows`), cho `SqliteDeclarationsStore` bootstrap tu typed snapshot roi ghi row-level vao live/projection tables, sua `SqliteBusinessSnapshotReader` uu tien live rows, va bo sung regression tests cho bootstrap + stale typed snapshot fallback.
  - Verify: `pnpm exec vitest run tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js --environment node`; `pnpm exec eslint server-v4/src/modules/declarations/sqliteDeclarationsStore.ts server-v4/src/modules/declarations/sqliteDeclarationRowsTable.ts server-v4/src/persistence/sqliteBusinessSnapshotReader.ts tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_detect_changes()` van bao `CRITICAL` do `server/sqliteMigrations.js` nam tren helper dung chung va index quy nap file-level blast radius rong; pham vi diff thuc te chi la 4 file code/test cho declaration SQLite hot path.
  - Decision: xem day la phan con lai cuoi cung cua lane `cng-yn6`; sau khi reconcile tracker/docs, sync lane quay lai trang thai complete.
  - Next: none, tru khi user yeu cau commit/push hoac mo bead moi.

- Checkpoint 14 (SYNC-6 final verification + epic closure):
  - Done: chay verify bundle cuoi cho toan lane `cng-yn6`, close `cng-yn6.5`, close `cng-yn6.6`, va close epic `cng-yn6`; `bd ready` hien khong con issue mo.
  - Verify: `pnpm exec vitest run tests/storageClient.test.js tests/store.test.js`; `pnpm exec vitest run tests/apiContractScanner.test.js tests/server-v4/sharedSyncRoutes.test.js tests/server-v4/sharedSyncDeclarationPatch.test.js tests/server-v4/declarationsStore.test.js tests/server-v4/postgresDeclarationsRoute.test.js --environment node`; `pnpm exec eslint src/lib/storageClient.js server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts server-v4/src/modules/declarations/declarationsStore.ts server-v4/src/modules/declarations/sqliteDeclarationsStore.ts tests/storageClient.test.js tests/server-v4/sharedSyncDeclarationPatch.test.js tests/server-v4/sharedSyncRoutes.test.js`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_detect_changes()` van bao `CRITICAL` vi diff chua commit gom `storageClient.js` hot path + declarations store/shared-sync helper + tracker docs; pham vi nay khop dung lane `cng-yn6` vua hoan tat.
  - Decision: xem `cng-yn6` da complete; buoc con lai chi la commit diff hien tai theo yeu cau nguoi dung.
  - Next: tao commit cho phan failure isolation + persistence hot path, sau do handoff rang repo khong con bead mo.

- Checkpoint 13 (SYNC-5 persistence hot path optimized):
  - Done: them batch-capable path optional cho `DeclarationsStore`, implement batch patch trong `SqliteDeclarationsStore`, va cho `patchSharedSyncDeclarations` uu tien batch mode de PATCH nhieu row khong con read/write full snapshot N lan.
  - Verify: `pnpm exec vitest run tests/server-v4/sharedSyncDeclarationPatch.test.js tests/server-v4/sharedSyncRoutes.test.js --environment node`; `pnpm exec vitest run tests/server-v4/declarationsStore.test.js tests/server-v4/postgresDeclarationsRoute.test.js --environment node`; `pnpm exec eslint server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts server-v4/src/modules/declarations/declarationsStore.ts server-v4/src/modules/declarations/sqliteDeclarationsStore.ts tests/server-v4/sharedSyncDeclarationPatch.test.js`.
  - Risk: batch optimization hien chi duoc bat tren SQLite compatibility store; Postgres van fallback per-row de tranh mo rong blast radius khi chua co nhu cau/perf harness rieng.
  - Decision: du scope cho `cng-yn6.5`; defer benchmark so lieu thuc te ve bead verify cuoi cung thay vi tao infra perf moi trong lane nay.
  - Next: chay verification bundle cuoi + close lane `cng-yn6`.

- Checkpoint 12 (SYNC-4 failure isolation closed):
  - Done: tach retry state read/write trong `src/lib/storageClient.js`, giu remote read path song song voi write backoff, khong hard-disable `remoteEnabled` cho write failure retryable, va bo sung regression test cho rollback + read-path survival.
  - Verify: `pnpm exec vitest run tests/storageClient.test.js tests/store.test.js`; `pnpm exec eslint src/lib/storageClient.js tests/storageClient.test.js`.
  - Risk: `tests/store.test.js` van in console error expected khi mock tra invalid sync response; day la noise hop le trong regression suite, khong phai test fail.
  - Decision: xem `cng-yn6.4` da dat muc tieu; chuyen active slice sang `cng-yn6.5` de toi uu hot path persistence phia server.
  - Next: impact analysis + toi uu `server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts` va test regression/perf cho declaration patch path.

- Checkpoint 11 (sync baseline + canonical contract complete):
  - Done: mount `/api/v4/shared-sync` vao `buildV4App`, migrate `src/lib/storageClient.js` sang canonical bootstrap/storage/declarations endpoints, bo sung partial-refresh regression va test route canonical `tests/server-v4/sharedSyncRoutes.test.js`.
  - Verify: `pnpm exec vitest run tests/apiContractScanner.test.js tests/storageClient.test.js tests/server-v4/sharedSyncRoutes.test.js`; `pnpm exec eslint src/lib/apiContractScanner.js src/lib/storageClient.js tests/apiContractScanner.test.js tests/storageClient.test.js tests/server-v4/sharedSyncRoutes.test.js`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_detect_changes()` bao HIGH vi `buildV4App` va `storageClient.js` nam tren hot path chung; symbol moi trong `server-v4/src/app/shared-sync/*` chua co trong index hien tai, va `flushPending()` van hard-disable remote khi write fail.
  - Decision: close `cng-yn6.1`, `cng-yn6.2`, `cng-yn6.3`; giu slice ke tiep tap trung vao failure isolation truoc khi toi uu persistence.
  - Next: thuc hien `cng-yn6.4` bang cach tach read/write failure policy trong `flushPending()` va bo sung regression cho write failure khong lam sap toan bo remote read path.

- Checkpoint 7 (Hard-gate cutover governance bootstrap):
  - Done: Tao epic `cng-m2r` + child beads `cng-m2r.1..cng-m2r.6`, tao board `docs/operations/v4-cutover-execution-board.md`, va them gate script `scripts/check-cutover-taskboard.mjs`.
  - Verify: `pnpm run cutover:check`; `pnpm exec vitest run tests/scripts/cutoverTaskboardCheck.test.js tests/scripts/v4CutoverPreflight.test.js --environment node`.
  - Risk: `bd` parser cat title/description khi tao issue co dau cach; tracker dung ID + board lam source-of-truth de tranh mat nghia.
  - Decision: enforce HARD_GATE o preflight command catalog (`cutover-governance-gate`) thay vi checklist thu cong.
  - Next: tiep tuc CUT-01/CUT-02 de xoa legacy auth fallback va legacy-compat routes theo phase dependencies.

- Checkpoint 8 (cng-m2r phased execution to CUT-04 complete):
  - Done: close `cng-m2r.1 -> cng-m2r.5`; hoan tat CUT-00..CUT-04 gates (contract gate, parity suite, `test:server-v4`, `healthcheck`, `test:backend`) va update board/open-backlog theo trang thai moi.
  - Verify: `pnpm run api:contract:report`; `pnpm run api:contract:gate`; `pnpm run verify:v4:parity`; `pnpm run build:server-v4`; `pnpm run healthcheck`; `pnpm run test:server-v4`; `pnpm run test:backend`; `pnpm run verify:v4:cutover-preflight -- --timeout-ms 120000`.
  - Risk: `pnpm run verify:v4:cutover-preflight -- --with-uat-smoke --timeout-ms 120000` dang fail o Playwright UAT (`account-management`, `team-management`, `import-flow`, va `report-viewer` navigation/schedule preview).
  - Decision: chuyen `cng-m2r.6` sang `in_progress`, giu phase hypercare mo de triage UAT smoke blocker.
  - Next: sua/triage Playwright UAT smoke cho CUT-05 va rerun preflight voi `--with-uat-smoke`.

- Checkpoint 9 (cng-m2r.6 UAT smoke closure complete):
  - Done: sua mock API auth/account payload compatibility (top-level + v4 envelope), harden Playwright route CORS mock, va close `cng-m2r.6` + epic `cng-m2r`.
  - Verify: `pnpm playwright test tests/playwright/account-management.spec.js tests/playwright/team-management.spec.js tests/playwright/import-flow.spec.js tests/playwright/report-viewer.spec.js --reporter=line`; `pnpm run verify:v4:cutover-preflight -- --with-uat-smoke --timeout-ms 120000`; `pnpm bd:safe -- ready`.
  - Risk: canh bao `node-cron` sourcemap va daemon timeout cua `bd` van ton tai nhung khong block gate.
  - Decision: chot CUT-05 UAT smoke blocker o trang thai resolved, chuyen tiep sang BAU theo `Next Suggested Slice`.
  - Next: giu nhip post-cutover monitoring Day0-Day7, mo bead moi neu co regression runtime.

- Checkpoint 10 (cutover documentation closure complete):
  - Done: xac nhan `docs/operations/v4-cutover-execution-board.md` da dong 100% o repo scope, archive/cap nhat cac tai lieu lien quan (`runbook`, `window-and-comms`, `owner matrix`, `checkpoint log`, `report template`, `release sign-off`, `big-bang status`) va them completion report thuc te `docs/operations/v4-hypercare-completion-report-2026-04-01.md`.
  - Verify: `pnpm bd:check`.
  - Risk: cac tai lieu archive van giu lane label lich su `cng-mbu.7`; future real cutover phai clone tu template/archive package thay vi xem day la runbook live.
  - Decision: coi cutover package da close hoan toan trong pham vi repository/manual engineering closeout; khong con open bead cho cutover.
  - Next: none, tru khi mo bead BAU/post-cutover moi do regression hoac runtime observation.

- Checkpoint 0 (session bootstrap):
  - Done: Tao parent bead `cng-0s2` + 4 child beads theo 4 slices; dat `Active Slice` sang `cng-0s2.4`.
  - Verify: `pnpm bd:safe -- children cng-0s2`.
  - Risk: `bd` CLI parse string co xu huong cat title/description theo token.
  - Decision: Dung ID + labels + Execution Matrix trong `task.md` lam nguon su that thay vi phu thuoc title bead.
  - Next: Chay Slice A theo no-skip gate (`impact -> code -> test -> lint -> update task/bead`).

- Checkpoint 1 (Slice A complete):
  - Done: Chuan hoa auth adapter trong `src/auth/localAuth.js` de doc ca v4 envelope (`data.user/data.account/data.accounts`) va legacy payload; update mock v4 auth trong `tests/helpers/mockApiState.js`.
  - Verify: `pnpm exec vitest run tests/auth.test.jsx tests/accountManager.staff.test.jsx --environment jsdom`; `pnpm exec eslint src/auth/localAuth.js tests/helpers/mockApiState.js tests/auth.test.jsx tests/accountManager.staff.test.jsx`.
  - Risk: `setSessionFromUser` co blast radius MEDIUM, da gioi han sua o tang parse payload, khong thay doi semantic session cache.
  - Decision: Dong `cng-0s2.4`, chuyen sang `cng-0s2.2`.
  - Next: Trien khai import disable reason UX va gate canImport nhat quan.

- Checkpoint 2 (Slice B complete):
  - Done: Them module `src/components/dataImporter/importGate.js` de chuan hoa gate `canImport`; dong bo shell + hook import flow; bo sung disabled reason tren `DataImporterFileActions`.
  - Verify: `pnpm exec vitest run tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx tests/dataImporterImportGate.test.js --environment jsdom`; `pnpm exec eslint src/components/dataImporter/importGate.js src/components/dataImporter/dataImporterShellProps.js src/components/dataImporter/DataImporterFileActions.jsx src/components/dataImporter/useDataImporterImportFlow.js src/components/dataImporter/useDataImporterWorkflowSession.js tests/dataImporterImportGate.test.js tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx`.
  - Risk: thay doi thong diep gate co the lam doi text assertion cua test UI khac; da them regression cho gate moi de giam hoi quy.
  - Decision: Dong `cng-0s2.2`, chuyen sang `cng-0s2.3`.
  - Next: Dong nhat export visibility/disable reason trong reporting scope sections + report viewer.

- Checkpoint 3 (Slice C complete):
  - Done: Them `reportingExportState` de thong nhat export gate theo permission/loading/error/summary/exporting; surfacing disabled reason cho staff/team section va detail cards; dong bo `useReportViewerActions` voi gate moi.
  - Verify: `pnpm exec vitest run tests/reportingScopeSections.test.jsx tests/reportViewer.test.jsx tests/reportingPanels.test.jsx tests/useReportViewerActions.test.jsx tests/reportingExportState.test.js --environment jsdom`; `pnpm exec eslint src/components/ReportViewer.jsx src/components/reporting/reportingExportState.js src/components/reporting/useReportViewerActions.js src/components/reporting/ReportingStaffSection.jsx src/components/reporting/ReportingTeamSection.jsx src/components/reporting/StaffDetailCard.jsx src/components/reporting/TeamDetailCard.jsx tests/reportingExportState.test.js tests/reportingScopeSections.test.jsx tests/useReportViewerActions.test.jsx`; `pnpm bd:check`.
  - Risk: helper gate moi disable export khi report co loi read-model de tranh xuat snapshot khong nhat quan; can giam sat UX neu van hanh muon cho phep xuat stale snapshot.
  - Decision: Dong `cng-0s2.3`, chuyen sang `cng-0s2.1`.
  - Next: Chay runtime smoke + full verification matrix va chot closure bead/package.

- Checkpoint 4 (Slice D complete + package closure):
  - Done: Chay full runtime closure matrix, dong `cng-0s2.1`, dong parent `cng-0s2`, va reconcile lai backlog/tracker.
  - Verify: `pnpm exec vitest run tests/auth.test.jsx tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/reportingScopeSections.test.jsx --environment jsdom`; `pnpm exec vitest run tests/server-v4/appShell.test.js tests/server.api.test.js --environment node`; `pnpm run test:playwright:runtime`; `pnpm exec eslint src/auth/localAuth.js src/components/ReportViewer.jsx src/components/dataImporter/importGate.js src/components/dataImporter/DataImporterFileActions.jsx src/components/dataImporter/dataImporterShellProps.js src/components/dataImporter/useDataImporterImportFlow.js src/components/dataImporter/useDataImporterWorkflowSession.js src/components/reporting/reportingExportState.js src/components/reporting/useReportViewerActions.js src/components/reporting/ReportingStaffSection.jsx src/components/reporting/ReportingTeamSection.jsx src/components/reporting/StaffDetailCard.jsx src/components/reporting/TeamDetailCard.jsx tests/helpers/mockApiState.js tests/auth.test.jsx tests/dataImporterImportGate.test.js tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx tests/reportingExportState.test.js tests/reportingScopeSections.test.jsx tests/useReportViewerActions.test.jsx`; `pnpm bd:check`; `pnpm bd:safe -- ready`.
  - Risk: runtime smoke phu thuoc local seed credential (`admin/admin123`) va backend local (`:5000`) nen can giu bootstrap env nhat quan tren may khac.
  - Decision: Chot package `cng-0s2` o trang thai done, khong mo them refactor ngoai scope.
  - Next: none (cho user chi dao lane tiep theo).

- Checkpoint 5 (Hotfix report export audit runtime):
  - Done: Wire `createDefaultReportingRuntime()` vao `apps/api/src/startApiServer.js` de route `/api/v4/reporting/exports/audit` khong con tra `503` khi standalone backend chua inject reporting runtime.
  - Verify: `pnpm exec vitest run tests/appsApiStart.test.js --environment node`; `pnpm exec vitest run tests/server-v4/reportingExportRoutes.test.js --environment node`; `node -e "fetch('http://127.0.0.1:5000/api/v4/reporting/exports/audit?limit=5&page=1').then(async r=>{console.log(r.status);console.log(await r.text())})"`.
  - Risk: fallback runtime hien tra audit rong (`entries=[]`) va `exportReport` tra `501` (khong thay legacy export implementation day du trong standalone mode).
  - Decision: uu tien bo chan toast/runtime error tren frontend, giu API contract on dinh de UI khong bi fail.
  - Next: neu can du lieu audit/export that trong standalone, tiep tuc wire reporting domain implementation thay vi fallback runtime.

- Checkpoint 6 (Standalone reporting runtime complete):
  - Done: them `server-v4/src/modules/reporting/reportingRuntime.ts`, export qua `server-v4/src/index.ts`, va wire `apps/api/src/startApiServer.js` de standalone runtime dung reporting domain that (auth + audit list + CSV export + persistence) thay vi fallback rong.
  - Verify: `pnpm exec vitest run tests/server-v4/reportingRuntime.test.js tests/server-v4/reportingExportRoutes.test.js tests/appsApiStart.test.js tests/appsApiStartServer.test.js --environment node`; `pnpm exec eslint apps/api/src/startApiServer.js server-v4/src/index.ts server-v4/src/modules/reporting/reportingRuntime.ts tests/server-v4/reportingRuntime.test.js tests/appsApiStart.test.js tests/appsApiStartServer.test.js tests/server-v4/reportingExportRoutes.test.js`.
  - Risk: loader helper `loadCompiledRuntimeModule` khong duoc GitNexus index rieng nen impact gate chi xac nhan truc tiep cho `loadCompiledBuildV4App` (LOW, 0 upstream); pham vi sua da gioi han trong loader return contract.
  - Decision: giu fallback runtime lam duong lui cho custom `buildApp` injection/test harness, chi bat runtime that khi co `createRuntimePersistence + createStandaloneReportingRuntime`.
  - Next: cho user retest standalone `/api/v4/reporting/exports` va `/api/v4/reporting/exports/audit` tren moi truong local.

## Open Risks/Blockers

- [open] `bd` CLI parsing title/description nhieu tu khong on dinh; uu tien cap nhat status theo ID va ghi nghia chi tiet trong `task.md`.
- [open] Worktree dang co thay doi san tu truoc session (`.gitignore`, `docs/open-backlog.md`, `docs/operations/v4-cutover-evidence/*`); khong dong vao khi khong thuoc scope.
- [open] `cng-1se` da verify xanh nhung diff hien van nam local cho den khi user yeu cau commit; bead duoc giu `in_progress` de notebook/BD khop voi worktree, va neu tiep tuc o turn sau thi tranh tron lane khac vao cung commit.
- [closed] CUT-05 UAT smoke blocker da duoc resolve va verify xanh qua preflight `--with-uat-smoke` (manual evidence: `docs/operations/v4-cutover-evidence/2026-04-01T16-53-51-886Z-manual-cutover-preflight.{json,md}`).

- Last closed slice:
  - `cng-mbu` (Big-bang FE+BE redesign 6-8 week execution)
  - all child beads `cng-mbu.1 -> cng-mbu.8` da closed
  - `cng-mbu.7` (W8 Big-bang Cutover and Hypercare)
  - merged local completion gates: parity + preflight dry-run + backlog consistency

## Handoff

- Done: code/test cho `cng-1se` da hoan tat; `src/lib/kpiAdjustments.js` gio chi con facade mong, implementation noi bo da tach sang `src/lib/kpiAdjustments/{constants,settings,entries,createStore}.js`, va 2 regression test moi da duoc them.
- Verify:
  - `pnpm exec eslint src/lib/kpiAdjustments.js src/lib/kpiAdjustments/*.js tests/kpiAdjustmentsStore.test.js tests/kpiAdjustments.settings.test.js tests/kpiAdjustments.entries.test.js`
  - `pnpm exec vitest run tests/kpiAdjustmentsStore.test.js tests/kpiAdjustments.settings.test.js tests/kpiAdjustments.entries.test.js tests/store.test.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/automation.flows.test.js --environment jsdom`
  - `pnpm bd:check`
  - `gitnexus_detect_changes(scope=all)`
- Risk: worktree refactor diff chua commit; `gitnexus_detect_changes()` dang doc index cu nen symbol list van gan vao facade file cu, du summary risk da `low`.
- Decision: giu bead `cng-1se` o trang thai `in_progress` cho den khi user quyet dinh commit diff nay, de BD/notebook khop voi worktree local.
- Next: neu user yeu cau commit, tao commit rieng cho `cng-1se`; neu khong thi dung bead nay lam context de handoff sang session sau.

- Done: closeout commit cho `cng-1wj.11` da duoc tao (`3810a91`), bead moi `cng-1se` da claim de tach `src/lib/kpiAdjustments.js` thanh submodule noi bo co test rieng.
- Verify:
  - `pnpm bd:check`
  - `pnpm exec eslint tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js tests/playwright/utils.js`
  - `pnpm exec playwright test --config playwright.runtime.config.mjs tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js`
  - `gitnexus_detect_changes(scope=all)`
- Risk: `createKpiAdjustmentStore` hien co risk `MEDIUM` do facade `store.js` lan ra nhieu consumer/test; refactor chi an toan neu khong doi export surface.
- Decision: doi deferred follow-up thanh bead `cng-1se` va gioi han slice vao decomposition noi bo + tests module-level.
- Next: tach `src/lib/kpiAdjustments.js` thanh `constants`, `settings`, `entries`, `createStore`; sau do rerun targeted vitest/eslint + `bd:check` + `gitnexus_detect_changes(scope=all)`.

- Done: `cng-1wj.11` da xanh va epic `cng-1wj` da close; hardening pass tren wave A shell/navigation/dashboard/command center/workflow guide, wave B adjustments/store regressions, va Playwright runtime smoke.
- Verify:
  - `pnpm exec vitest run tests/kpiAdjustmentsStore.test.js tests/store.test.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/automation.flows.test.js --environment jsdom`
  - `pnpm exec vitest run tests/useKpiShellState.test.jsx tests/useCommandCenterState.test.jsx tests/appDashboardSummary.test.js tests/commandCenter.test.jsx tests/appDashboardLanding.test.jsx tests/appShellWorkflowState.test.js tests/appShellWorkflowGuide.test.jsx tests/appShellFrame.test.jsx tests/kpiCalculator.navigation.test.jsx --environment jsdom`
  - `pnpm exec playwright test --config playwright.runtime.config.mjs tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js`
  - `pnpm exec eslint tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js tests/playwright/utils.js`
- Risk: `src/lib/kpiAdjustments.js` van lon sau extraction; khong mo bead moi trong session nay, nhung note nay da duoc ghi ro la deferred de quay lai khi mot slice KPI adjustments can mo file.
- Decision: khong mo rong refactor them sau khi hardening matrix da xanh; dong epic modernization tai day va de notebook o trang thai idle.
- Next: khi co slice moi cham domain KPI adjustments, uu tien tach `src/lib/kpiAdjustments.js` thanh submodules nho hon truoc khi them feature/logic moi.

- Done: frontend modernization da ship xong wave B; beads `cng-1wj.3..cng-1wj.10` da close, va `store.js` da tach 3 slices ra module rieng: `src/lib/reportSchedules.js`, `src/lib/importColumnConfig.js`, va `src/lib/kpiAdjustments.js`.
- Verify:
  - `pnpm exec vitest run tests/kpiAdjustmentsStore.test.js tests/store.test.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/automation.flows.test.js --environment jsdom`
  - `pnpm exec eslint src/lib/kpiAdjustments.js src/lib/store.js tests/kpiAdjustmentsStore.test.js`
  - `pnpm bd:check`
- Risk: wave B da hoan tat nhung phase hardening chua chay het full matrix (`Playwright shell smoke`, regression paths reporting/import/adjustments/health), nen track chua the dong.
- Decision: chuyen active slice sang `cng-1wj.11`; dung lai sau wave B de giu scope commit nho va de hardening co mot gate rieng.
- Next: tiep tuc tu `cng-1wj.11`, chay full hardening gates va reconcile rollout notes truoc khi xem track `cng-1wj` la complete.

- Done: da chot trang thai dong cho cutover package docs; `v4-cutover-execution-board.md` la 100% complete trong repo scope va cac tai lieu lien quan da duoc archive/cap nhat dong bo.
- Verify:
  - `pnpm bd:check`
- Risk: archive docs van mang lane label `cng-mbu.7` de giu trace lich su, nen future operational window can tao mot execution set moi thay vi tai su dung placeholder cu nhu tai lieu live.
- Decision: repository cutover documentation package dong hoan toan; khong con tracker mo cho cutover.
- Next: none, tru khi mo bead moi cho BAU regression hoac future real cutover window.

- Done: lane `cng-yn6` da duoc reconcile lai bang cleanup bead `cng-yn6.7`; SQLite declaration persistence nay uu tien live rows + row-level projection updates thay cho fallback blob/write-full-snapshot tren hot path.
- Verify:
  - `pnpm exec vitest run tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js --environment node`
  - `pnpm exec eslint server-v4/src/modules/declarations/sqliteDeclarationsStore.ts server-v4/src/modules/declarations/sqliteDeclarationRowsTable.ts server-v4/src/persistence/sqliteBusinessSnapshotReader.ts tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js`
  - `gitnexus_detect_changes(scope=all)`
- Risk: GitNexus index van danh `CRITICAL` do thay doi migration helper dung chung; neu commit tiep theo mo rong scope ngoai declarations hot path thi can re-check blast radius truoc khi hop nhat.
- Decision: giu repo o trang thai chua commit theo yeu cau user, nhung notebook/backlog da coi sync lane la complete.
- Next: broader sync regression local repair da xanh; neu tiep tuc, uu tien commit/push theo lenh user hoac chay them gate mo rong hon.

- Done: CUT-05 UAT smoke da xanh, `cng-m2r.6` va epic `cng-m2r` da close.
- Verify:
  - `pnpm playwright test tests/playwright/account-management.spec.js tests/playwright/team-management.spec.js tests/playwright/import-flow.spec.js tests/playwright/report-viewer.spec.js --reporter=line`
  - `pnpm run verify:v4:cutover-preflight -- --with-uat-smoke --timeout-ms 120000`
  - `pnpm bd:safe -- ready`
- Risk: can tiep tuc theo doi runtime/hypercare Day0-Day7 de bat som parity drift sau cutover.
- Decision: chuyen lane hard-gate cutover sang complete, vao BAU transition.
- Next: mo bead BAU moi neu phat sinh regression hoac can tiep tuc post-cutover automation.

- Done: da harden luong dang nhap runtime theo 4 huong: fallback API auth v4->legacy, uu tien dev proxy khi VITE_API_BASE cross-origin, bo sung CORS cho app shell v4, va them Playwright runtime smoke non-mock.
- Verify:
  - `pnpm exec vitest run tests/auth.test.jsx tests/reportExport.test.js --environment jsdom`
  - `pnpm exec vitest run tests/server-v4/appShell.test.js --environment node`
  - `pnpm run test:playwright:runtime`
- Risk: runtime smoke hien xac nhan duoc request login cham backend va khong vo network/CORS error; van phu thuoc account seed tren moi moi truong nen test dung invalid credential pattern de on dinh.
- Decision: giu `fetchWithAuth` khong sua truc tiep (impact CRITICAL), chi sua o layer route resolution/fallback va test bao ve.
- Next: neu muon rat chat cho release gate, co the them 1 runtime smoke nua cho luong export `/api/v4/reporting/exports` khong mock.

- Done: da complete full engineering scope cua Big-bang plan va close epic `cng-mbu` (sau khi verify tat ca child beads da closed).
- Verify:
  - `pnpm bd:safe -- show cng-mbu` (`CLOSED`)
  - `pnpm bd:safe -- ready` (`No open issues`)
  - `pnpm run api:contract:gate` (`legacy routes: 0`)
  - `pnpm run verify:v4:parity` (`passed=7/7 failed=0`)
  - `pnpm run verify:v4:cutover-preflight -- --dry-run --with-uat-smoke`
  - `pnpm exec eslint server/index.js tests/server.api.test.js`
  - `pnpm exec vitest run tests/server.api.test.js -t "SQL Server|bootstrap từ biến|DB rỗng|đồng bộ account|tín hiệu trạng thái|timeout SQL" --environment node`
  - `pnpm bd:check`
- Risk: proof hien tai la engineering/local gate; van can governance van hanh cho cutover thuc te (preflight non-dry-run, checkpoint Day0-Day7, final hypercare report).
- Decision: close `cng-mbu` va dong trang thai Big-bang execution lane trong backlog.
- Next: chuyen sang post-bigbang BAU roadmap theo cac track o `Next Suggested Slice`.
## Recent Completed Slices

- `cng-yn6.1` / `cng-yn6.2` / `cng-yn6.3` da hoan tat baseline sync lane:
  - notebook + backlog da reconcile theo epic `cng-yn6`
  - contract moi `/api/v4/shared-sync/*` da duoc mount va verify
  - `storageClient` da chuyen sang canonical API va co regression cho partial refresh

- `cng-mbu.7` da hoan tat W8 Big-bang Cutover and Hypercare lane o pham vi engineering package:
  - da co full runbook + owner/comms/hypercare templates
  - da co automation preflight command + test coverage
  - da xanh parity suite va bd consistency gate trong local verification

- `cng-mbu.6` da hoan tat Release Gates and Acceptance Closure:
  - `pnpm run api:contract:report` va `pnpm run api:contract:gate` deu xanh (`legacy routes: 0`)
  - `pnpm run verify:v4:parity` xanh (`passed=7/7 failed=0`)
  - UAT role-based checklist giu xanh (`19 passed`)
  - da chot artifact sign-off: `docs/operations/v4-release-gate-signoff-2026-04-01.md`

- `cng-mbu.5` da hoan tat W6-7 Hardening and UAT:
  - full regression lane xanh qua `pnpm run test:smoke:core`
  - parity baseline van xanh `pnpm run verify:v4:parity` (`passed=7/7 failed=0`)
  - hardening smoke xanh cho a11y/perf/security/auth route suites
  - UAT 2 nhom xanh qua Playwright batch 19 testcase (`19 passed`)
  - tiep tuc giu rehearsal evidence local-runtime tai `docs/operations/v4-rollout-evidence/2026-04-01T02-01-09-518Z-local-runtime.{json,md}`

- `cng-mbu.4` da hoan tat W5-6 Integration and Behavior Parity:
  - giu xanh parity gate `pnpm run verify:v4:parity` va rehearsal gate `pnpm run verify:v4:rehearsal`
  - bo sung regression `tests/appsApiStartServer.test.js` de khoa runtime loader behavior khi thieu `dist/server-v4/index.js` hoac thieu dependency transitive
  - bo sung error message ro nghia cho runtime transitive dependency missing trong `loadCompiledBuildV4App` de de triage tren moi truong rollout
  - capture evidence local runtime tai `docs/operations/v4-rollout-evidence/2026-04-01T00-18-51-947Z-local-runtime.{json,md}`

- `cng-7z0.30` da hoan tat storage sync error hardening:
  - them `src/lib/storageSyncErrors.js` de chuan hoa sync error (`code`, `message`, `hint`, `retryable`) cho network/offline/auth/http status
  - `src/lib/storageClient.js` bo sung sync error state (`lastErrorCode`, `lastErrorHint`, `lastErrorRetryable`, `lastRollback`) va rollback logic giu pending value moi nhat neu fail xay ra khi write cu dang in-flight
  - `scheduleRetry` nay chi retry khi loi retryable; loi non-retryable (vd `payload_too_large`, auth denied) khong lap retry timer
  - bo sung `tests/storageSyncErrors.test.js` va mo rong `tests/storageClient.test.js` de khoa cac contract moi
  - targeted verify da pass:
    - `pnpm exec eslint src/lib/storageClient.js src/lib/storageSyncErrors.js tests/storageClient.test.js tests/storageSyncErrors.test.js`
    - `pnpm exec vitest run tests/storageClient.test.js tests/storageSyncErrors.test.js`
    - `pnpm exec vitest run tests/store.test.js tests/useDataImporterSyncStatusToast.test.jsx tests/commandCenter.pinStorage.test.js`
- `cng-2k4.6` da hoan tat o muc tach alerts + notifications backend:
  - them `server-v4/src/modules/alerts/alertsLegacyDomain.js` de gom alert config/state persistence, review/unreview mutate flow, evaluate declaration alerts, va payload formatter/builders qua dependency injection
  - `server/index.js` nay chi con wiring domain (`createLegacyAlertsDomain`) va route registration (`registerLegacyNotificationRoutes`, `registerLegacyImportAlertRoutes`) thay vi giu khoi alert functions lon
  - bo sung regression `tests/server.alertLegacyDomain.test.js` va giu xanh `tests/server.alertLegacyRoutes.test.js`
  - targeted verify da pass:
    - `pnpm exec eslint server/index.js server-v4/src/modules/alerts/alertsLegacyDomain.js tests/server.alertLegacyDomain.test.js tests/server.alertLegacyRoutes.test.js tests/server.api.test.js`
    - `pnpm exec vitest run tests/server.alertLegacyDomain.test.js tests/server.alertLegacyRoutes.test.js --environment node`
    - `pnpm exec vitest run tests/server.api.test.js tests/server-v4/runtimeRoutes.test.js tests/server-v4/alertsRoutes.test.js --environment node`
- `cng-2k4.5` da xong o muc tach AI assistant backend module:
  - them `server-v4/src/modules/ai/ai.constants.js`, `server-v4/src/modules/ai/aiChatHistoryStore.js`, va `server-v4/src/modules/ai/aiLegacyRoutes.js` de gom constants + chat history + legacy `/api/ai/*` handlers
  - `server/index.js` nay chi con wiring dependency va `registerAiRoutes(app, deps)` thay vi giu mot khoi route lon, dong thoi giu nguyen route khong lien quan (`/api/rules/history`)
  - bo sung regression `tests/server.aiModules.test.js` (chat history store + route wiring) va cap nhat `tests/server.api.test.js` cho case tao tai khoan khong co quyen `aiAssistUse`
  - targeted verify da pass:
    - `pnpm exec eslint server/index.js server-v4/src/modules/ai/*.js tests/server.aiModules.test.js tests/server.api.test.js`
    - `pnpm exec vitest run tests/server.aiModules.test.js --environment node`
    - `pnpm exec vitest run tests/server.api.test.js --environment node -t "AI assistant API"`
- `cng-7z0.7` da xong o muc backend-detached ECUS sync queue:
  - them `server-v4/src/modules/declarations/declarationsImportJobService.ts` de tao/poll async ECUS commit jobs (`queued/running/completed/failed`) va gioi han memory retention cho job history trong runtime
  - `DeclarationsController` + `declarationsRoutes` them flow `POST /api/v4/declarations/imports/ecus-commit` voi payload `async: true` va endpoint poll `GET /api/v4/declarations/imports/ecus-jobs/:jobId`
  - `useDataImporterSync.js` + `dataImporterSyncQueue.js` luu `backendJobId/backendJobStatus`, poll job backend khi run/resume, va chi re-submit commit khi job cu khong con ton tai tren server
  - bo sung/refresh regression trong `tests/server-v4/postgresDeclarationsRoute.test.js` va `tests/useDataImporterSync.test.jsx`; cap nhat `server-v4/src/app/legacyCompatRoutes.ts` de inject day du `DeclarationsImportJobService` cho legacy importer aliases
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useDataImporterSync.test.jsx tests/server-v4/postgresDeclarationsRoute.test.js`
    - `pnpm exec eslint server-v4/src/modules/declarations/DeclarationsController.ts server-v4/src/modules/declarations/declarationsRoutes.ts server-v4/src/modules/declarations/declarations.module.ts server-v4/src/modules/declarations/declarationsImportJobService.ts server-v4/src/app/legacyCompatRoutes.ts src/components/dataImporter/dataImporterSyncQueue.js src/components/dataImporter/useDataImporterSync.js tests/server-v4/postgresDeclarationsRoute.test.js tests/useDataImporterSync.test.jsx`
- `cng-7z0.23` da hoan tat permission-aware global search lane:
  - `src/components/CommandCenter.jsx` nay them shortcut report workflow (`scope`, `dashboard`, `export`) va goi y `Người dùng: ...` khi tai khoan co quyen `accountManage`
  - module search tiep tuc dua tren `getVisibleAppTabs(currentUser)` nen khong can sua app-shell navigation definitions co blast radius MEDIUM
  - regression `tests/commandCenter.test.jsx` da khoa hai contract moi: report-focus navigation va user suggestion theo quyen
  - targeted verify da pass:
    - `pnpm exec vitest run tests/commandCenter.test.jsx tests/commandCenter.pinStorage.test.js tests/storageClient.test.js --environment jsdom`
    - `pnpm exec eslint src/components/CommandCenter.jsx tests/commandCenter.test.jsx tests/commandCenter.pinStorage.test.js tests/storageClient.test.js`
- `cng-7z0.25` da hoan tat contextual quick-help lane:
  - them `src/components/support/supportContextCatalog.js` va `src/components/support/SupportContextPanel.jsx` de map tab hien tai sang FAQ, tai lieu `docs/`, va tai nguyen dao tao de xuat
  - `src/components/SupportCenter.jsx` nay nhan `currentTabId`, ho tro `open:support` payload override context, va hien CTA sao chep duong dan tai lieu noi bo thay vi tao runtime link chet cho `docs/`
  - `src/App.jsx` truyen `activeTab` vao `SupportCenter`, bo sung regression `tests/supportCenter.context.test.jsx`, `tests/supportContextCatalog.test.js`, va giu xanh `tests/accessibility.test.jsx`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/accessibility.test.jsx tests/supportCenter.context.test.jsx tests/supportContextCatalog.test.js --environment jsdom`
    - `pnpm exec eslint src/components/SupportCenter.jsx src/components/support/SupportContextPanel.jsx src/components/support/supportContextCatalog.js src/App.jsx tests/accessibility.test.jsx tests/supportCenter.context.test.jsx tests/supportContextCatalog.test.js`
- `cng-2k4.22` da hoan tat text/lint hygiene lane:
  - them `* text=auto` vao `.gitattributes` de git xu ly line endings thay vi de lint/noise can thiep
  - full `pnpm lint` hien xanh sau cac backlog refactors, khong con can giu bead hygiene mo chi de theo doi warning cu
- `cng-7z0.22` da hoan tat backend-synced Command Center pin lane:
  - `server-v4/src/app/legacy-compat/legacyCompatShared.ts` + `legacyCompatStorageRoutes.ts` nay doc/ghi `kpi_command_center_pins_v1` qua `persistence.projections`, giu response shape tuong thich voi compat storage API
  - `src/lib/storageClient.js`, `src/components/command-center/pinStorage.js`, va `src/components/CommandCenter.jsx` nay hydrate/subscribe/write pin state qua shared storage va fallback local storage
  - bo sung regression `tests/server-v4/legacyCompatRoutes.test.js`, `tests/commandCenter.pinStorage.test.js`, `tests/commandCenter.test.jsx`, va `tests/storageClient.test.js`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/server-v4/legacyCompatRoutes.test.js --environment node`
    - `pnpm exec vitest run tests/commandCenter.pinStorage.test.js tests/commandCenter.test.jsx tests/storageClient.test.js --environment jsdom`
    - `pnpm exec eslint server-v4/src/app/legacy-compat/legacyCompatShared.ts server-v4/src/app/legacy-compat/legacyCompatStorageRoutes.ts src/components/CommandCenter.jsx src/components/command-center/pinStorage.js src/lib/storageClient.js tests/server-v4/legacyCompatRoutes.test.js tests/commandCenter.pinStorage.test.js tests/commandCenter.test.jsx tests/storageClient.test.js`
- `cng-7z0.24` da hoan tat unread notification lane:
  - `src/components/NotificationCenter.jsx` khong con auto-clear unread khi mo panel; unread badge chi ve 0 khi operator chu dong bam `Đánh dấu tất cả đã đọc`
  - them CTA bulk clear trong header panel va badge `Mới` tren event chua doc de phan biet ro muc vua den truoc khi triage
  - targeted verify da pass:
    - `pnpm exec eslint src/components/NotificationCenter.jsx tests/notificationCenter.test.jsx`
    - `pnpm exec vitest run tests/notificationCenter.test.jsx --environment jsdom`
- `cng-7z0.17` da hoan tat duplicate-detection lane cho MST assignment:
  - `src/components/mst-assignment/model/displaySelectors.js` nay sinh `conflictSummary` cho moi MST co nhieu giai doan dang cung hieu luc, gom active-stage count, assignee/team divergence, va goi y xu ly `giu / chuyen / tach vai tro`
  - `src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx` surfacing badge `Trung gan` tren bang, canh bao inline cho tung dong, va danh sach goi y xu ly nhanh tren group row de truong nhom chot thao tac ngay
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/mst-assignment/model/displaySelectors.js src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/filters/MstAssignmentHistoryFilterPanel.jsx tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx`
- `cng-7z0.18` da hoan tat filtered-history lane cho MST assignment:
  - `useMSTAssignmentHistoryWorkspace.js` nay loc `filteredHistoryEntries` theo su kien lich su thuc te cho create/update/delete va mốc chuyen trang thai `status:assigned/pending`, dong thoi `historyFilteredRowKeys` cung ap dung cho cac filter nay thay vi chi co action thuần
  - `MstAssignmentHistoryFilterPanel.jsx` doi copy thanh `Thao tac / Chuyen trang thai` de khop voi nghia moi cua timeline filter va quick favorite messaging cho status transition
  - cac lane current-state va export bao cao cho truong nhom sau do da duoc ship tiep trong `cng-7z0.19`, `cng-7z0.20`, va `cng-7z0.21`
- `cng-7z0.19` da hoan tat compact lead-view lane cho MST assignment:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentLeadViewWorkspace.js` de quan ly preset xem rut gon cho truong nhom, giu state `enabled/status/team` rieng voi history filter va reset page moi khi doi nhanh bo loc
  - `src/components/mst-assignment/filters/MstAssignmentStaffFilterPanel.jsx` nay co khu `Lead-view rút gọn` voi toggle, quick filters `Tất cả / Đã gán đủ / Chờ gán`, va combobox team; `src/components/MSTAssignment.jsx` tu dong khoa `Gom theo MST` khi lead-view bat
  - `src/components/mst-assignment/hooks/useMSTAssignmentDerivedRowsWorkspace.js` nay ap current-state filter theo assigned/pending + team ma khong dung chung `historyFilteredRowKeys`
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentLeadViewWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentDerivedRowsWorkspace.js src/components/mst-assignment/filters/MstAssignmentStaffFilterPanel.jsx tests/mstAssignmentStaffFilterPanel.test.jsx tests/useMSTAssignmentLeadViewWorkspace.test.jsx tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx`
    - `pnpm exec vitest run tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentStaffFilterPanel.test.jsx tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentLeadViewWorkspace.test.jsx --environment jsdom`
- `cng-7z0.20` da hoan tat company-name validation lane cho MST assignment:
  - `src/components/mst-assignment/model/companyName.js` bo sung warning builder cho ten cong ty qua dai va ky tu nghi ngo; `src/components/mst-assignment/table/CompanyNameCell.jsx` surfacing warning inline ngay ben duoi textarea va giu nguyen sanitize + auto-resize behavior
  - `tests/mstAssignment.company-name.test.jsx` nay khoa them contract warning model/UI de tranh hoi quy khi tiep tuc tach MST assignment ra cac module nho hon
  - targeted verify da pass:
    - `pnpm exec eslint src/components/mst-assignment/model/companyName.js src/components/mst-assignment/table/CompanyNameCell.jsx tests/mstAssignment.company-name.test.jsx`
    - `pnpm exec vitest run tests/mstAssignment.company-name.test.jsx --environment jsdom`
- `cng-7z0.21` da hoan tat export metadata lane cho MST assignment:
  - them `src/components/mst-assignment/model/exportDataset.js` de dung chung export dataset tu `rows + historyEntries`, suy ra `Người gán gần nhất` va `Cập nhật gần nhất` theo `rowKey` stage thay vi chi dua vao row hien tai
  - `useMSTAssignmentExportWorkspace.js` nay ho tro ca `xlsx` va `csv` tren cung mot pipeline lazy-load `xlsx`; `MSTAssignment.jsx` surfacing day du 4 quick actions `XLSX/CSV (lọc|tất cả)` de truong nhom export ngay tu working set hien tai
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/model/exportDataset.js tests/useMSTAssignmentExportWorkspace.test.jsx tests/mstAssignment.exportDataset.test.js`
    - `pnpm exec vitest run tests/useMSTAssignmentExportWorkspace.test.jsx tests/mstAssignment.exportDataset.test.js tests/useMSTAssignmentHistoryWorkspace.test.jsx --environment jsdom`
    - `pnpm exec vitest run tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentStaffFilterPanel.test.jsx tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentLeadViewWorkspace.test.jsx tests/mstAssignment.exportDataset.test.js --environment jsdom`
- `cng-7z0.6` da xong o muc surfacing tien trinh dong bo ECUS theo tung buoc:
  - them `syncProgressSteps` trong `useDataImporterSync.js` de track 4 phase thuc te: commit ECUS, refresh config/status/alerts, refresh declaration rows, va reload danh sach hien thi
  - day state moi qua `dataImporterSyncPanelProps.js` va `DataImporterSyncConfigPanel.jsx` de UI shell khong can tu tinh lai progress
  - cap nhat `DataImporterSyncPreviewPanel.jsx` thanh stepper co badge `dang chay` / `hoan tat` / `gap loi`, giu operator thay ro buoc nao dang active va chi tiet tung buoc
  - bo sung regression `tests/useDataImporterSync.test.jsx`, `tests/dataImporterSyncPreviewPanel.test.jsx`, `tests/dataImporterSyncPanelProps.test.js`, va re-verify seam `tests/useDataImporterContainerProps.test.jsx`
- `cng-7z0.9` va `cng-7z0.10` da xong o muc checklist + retry lane cho dong bo ECUS:
  - preflight checklist hien trang thai backend, SQL Server, thong tin ket noi, va khoang ngay truoc khi cho phep chay sync/resume
  - commit phase co retry/backoff tu dong, thong bao countdown than thien, va activity log de operator thay duoc lan thu/ly do thu lai
  - persisted job snapshot giu duoc tham so actor/range/include-exclude MST va cho phep resume tren lan mo lai tiep theo
  - bo sung `tests/dataImporterSyncQueue.test.js`, cap nhat `tests/useDataImporterSync.test.jsx`, `tests/dataImporterSyncPreviewPanel.test.jsx`, `tests/dataImporterSyncPanelProps.test.js`, `tests/useDataImporterWorkflowSession.test.jsx`, va `tests/useDataImporterContainerProps.test.jsx`
- `cng-7z0.8` da xong o muc canh bao conflict truoc overwrite:
  - `useDataImporterSync.js` gio tong hop preview conflict summary tu payload preview co san va chi bat confirm overwrite khi preview hien tai cho thay co declaration `existing` voi `changedFields`
  - `DataImporterSyncPreviewPanel.jsx` hien banner canh bao overwrite/locked/unchanged de operator thay ro tac dong truoc khi bam `Dong bo ngay`
  - cap nhat `dataImporterSyncPanelProps.js`, `useDataImporterWorkflowSession.js`, `useDataImporterSessionController.js`, `useDataImporterContainerProps.js`, `tests/useDataImporterSync.test.jsx`, `tests/dataImporterSyncPreviewPanel.test.jsx`, va `tests/dataImporterSyncPanelProps.test.js`
- `cng-7z0.11` da xong o muc lich su dong bo:
  - `dataImporterSyncQueue.js` gio luu `jobHistory` co gioi han cho cac job `completed/failed` va normalize `resultSummary` de ghi ro actor, thoi diem, khoang ngay, va so ban ghi bi tac dong
  - `useDataImporterSync.js` giu lich su nay xuyen session, cap nhat ngay sau moi lan sync xong, va expose `syncHistory` qua workflow/controller/container seam
  - `DataImporterSyncPreviewPanel.jsx` them block `Lich su dong bo gan day` de operator thay ngay lan chay, status, range, MST notice, va ket qua `imported/updated/skipped/locked`
  - bo sung regression `tests/dataImporterSyncQueue.test.js`, cap nhat `tests/useDataImporterSync.test.jsx`, `tests/useDataImporterWorkflowSession.test.jsx`, `tests/dataImporterSyncPanelProps.test.js`, va `tests/dataImporterSyncPreviewPanel.test.jsx`
- `cng-7z0.12` da xong o muc worker-backed XLSX parsing:
  - `dataImporterWorkbookParser.js` dung `dataImporterWorkbook.worker.js` de day `XLSX.read` sang worker module va chi fallback ve sync parser khi worker khong kha dung
  - `useDataImporterImportFlow.js` tiep tuc goi parser chung nen UI import flow nhan worker offload ma khong can doi contract caller
  - bo sung regression `tests/dataImporterWorkbookParser.test.js` cho worker-success, worker-error, va no-worker fallback
- `cng-7z0.13` da xong o muc lazy-load shell-level DataImporter:
  - `DataImporterShell.jsx` lazy-load cac dialog/panel nang cho `sync`, `preview`, `filters`, `results`, va `monitoring` theo tung workflow stage
  - shell workflow guide, summary cards, va banner van render ngay de giu nhan thuc ngu canh trong luc chunk con dang tai
  - cap nhat regression `tests/dataImporterShell.test.jsx` de khoa stage contract trong lazy boundary
- `cng-7z0.15` da duoc reconcile closed o muc wizard da ship san:
  - `DataImporterWorkflowGuide` da huong dan theo trang thai va goi y action theo tung buoc import/sync/save
  - `DataImporterShell.jsx` da chia workflow thanh 3 stage co heading, status badge, va target anchor rieng cho nguoi dung theo doi
  - bang chung regression nam o `tests/dataImporterWorkflowGuideState.test.js` va `tests/dataImporterShell.test.jsx`
- `cng-7z0.28` da xong o muc delivery channel + delivery status tracking:
  - them chon kenh giao (`email`, `report_center`, `download_bundle`) trong `ReportingSchedulePanel` va preview payload ngay trong form
  - hien delivery status chip, `lastDeliveryAt`, va `lastDeliveryError` tren schedule cards de nguoi van hanh thay nhanh lan giao gan nhat
  - dong bo contract luu/doc qua `packages/api-client/src/reportingClient.js`, `server-v4/src/modules/reporting/reportingScheduleNormalizer.ts`, `server-v4/src/modules/reporting/ReportingController.ts`, `server-v4/src/modules/reporting/reportingService.ts`, `server/reportingReadModels.js`, va `server/reportingScheduleMutations.js`
  - bo sung regression `tests/reportingPanels.test.jsx`, `tests/useReportViewerActions.test.jsx`, `tests/reportingClient.test.js`, `tests/server-v4/runtimeRoutes.test.js`, va `tests/server.api.test.js`
- `cng-7z0.29` da xong o muc local report templates:
  - them `ReportingTemplateControls.jsx` + `useReportViewerTemplates.js` de luu/ap dung/ghi de/xoa template report trong local storage trinh duyet
  - mo rong `useReportViewerPreferences.js` de sanitize/build/apply snapshot template cho report viewer state
  - cap nhat `ReportViewer.jsx` + `ReportingPanels.jsx` de template control song song voi bo loc/rule chon report
  - bo sung regression `tests/useReportViewerTemplates.test.jsx`, cap nhat `tests/useReportViewerPreferences.test.jsx`, `tests/reportingPanels.test.jsx`, va verify `tests/reportViewer.test.jsx`
- `cng-7z0.1` da xong o muc persist filter states cho KPI Adjustments:
  - them local-storage persistence theo user scope trong `useKpiAdjustmentFilters.js` cho `month`, `status`, `mine-only`, va `staff`
  - sanitize lai state restore de khong giu bo loc staff/mine-only sai khi auth scope thay doi
  - bo sung regression `tests/kpiAdjustments.hooks.test.jsx` va `tests/kpiAdjustments.test.jsx` de khoa remount restore flow
- `cng-7z0.2` da xong o muc paginate KPI Adjustments list:
  - them `useKpiAdjustmentPageSize.js` de persist `pageSize` rieng cho lane dieu chinh KPI
  - noi `usePagination` + `PageSizeControl` vao `KPIAdjustments.jsx` va `KpiAdjustmentListPanel.jsx` de hien page summary, prev/next controls, va hydrate page size sau remount
  - bo sung regression `tests/useKpiAdjustmentPageSize.test.jsx`, `tests/kpiAdjustmentListPanel.test.jsx`, va cap nhat `tests/kpiAdjustments.test.jsx`
- `cng-7z0.3` da xong o muc bulk approve/reject cho KPI Adjustments:
  - them `useKpiAdjustmentSelection.js` de quan ly selection state theo trang va select-all behavior
  - mo rong `KpiAdjustmentListPanel.jsx` voi checkbox cot dau, toolbar bulk action, va selection summary cho approver
  - cap nhat `KPIAdjustments.jsx` de bulk-loop `updateKpiAdjustmentStatus`, confirm/prompt note, va clear selection sau khi apply
  - bo sung regression `tests/useKpiAdjustmentSelection.test.jsx`, cap nhat `tests/kpiAdjustmentListPanel.test.jsx`, va them integration tests bulk approve/reject trong `tests/kpiAdjustments.test.jsx`
- `cng-7z0.4` da xong o muc quick link tra cuu lien quan trong KPI Adjustments:
  - them `Mở MST` ngay trong list/detail dialog va link theo tung tham chieu to khai de approver jump sang workspace dich nhanh hon
  - tan dung `emitCommand("navigate:tab")` de nhay den `mst/review` hoac `import/review` thay vi mo them prop drilling moi
  - copy lookup value (MST/so to khai) vao clipboard theo best-effort de nguoi dung paste ngay o workspace dich khi can
  - khoa regression command bus trong `tests/kpiAdjustmentListPanel.test.jsx` va `tests/kpiAdjustmentDialogs.test.jsx`
- `cng-7z0.5` da xong o muc quan ly cau hinh diem mac dinh truc tiep trong UI:
  - them summary `Cấu hình đang áp dụng` vao `KpiAdjustmentFormPanel.jsx` de approver thay ngay default unit/mode/license points cua hạng mục dang chon
  - them quick action `Chỉnh cấu hình hạng mục này` de mo `KpiAdjustmentSettingsDialog` theo dung category dang thao tac, kem focus banner va reorder card
  - cap nhat `useKpiAdjustmentForm.js` + `KPIAdjustments.jsx` de giu context `settingsFocusCategory` va khoa regression trong `tests/kpiAdjustmentDialogs.test.jsx` / `tests/kpiAdjustments.test.jsx`
- `cng-7z0.27` da xong o muc executive dashboard snapshot:
  - them `ReportingExecutiveSummaryPanel.jsx` + `reportingExecutiveSummaryModel.js` de tong hop KPI/decl, top staff, team concentration, pending adjustments, va deviation signals
  - cap nhat `ReportingDashboardOverview.jsx` de surfacing executive summary truoc summary cards/trend/top staff widgets
  - bo sung regression `tests/reportingExecutiveSummaryPanel.test.jsx` va cap nhat `tests/reportingDashboardOverview.test.jsx`
- `cng-7z0.26` da xong o muc schedule preview:
  - them preview next-run / outputs / recipients / data-source vao `ReportingSchedulePanel`
  - cap nhat `tests/reportingPanels.test.jsx` va `tests/playwright/report-viewer.spec.js` de khoa jsdom + browser runtime
- `cng-2k4.22 / slice I` da xong o muc report shell focus va loading fallback regression coverage:
  - mo rong `tests/playwright/lazy-tab-shell.spec.js` de khoa fallback focus khi workflow guide nhay sang `Báo cáo KPI` trong luc `ReportCenterPanel` chunk con dang treo
  - mo rong `tests/playwright/report-viewer.spec.js` de khoa handoff focus tu action `Tới khu export`
  - them `tests/kpiCalculator.navigation.test.jsx` de khoa loading status + fallback focus o jsdom contract level
- `cng-2k4.22 / slice F` da xong o muc pagination hook hygiene:
  - memoize `safeItems` trong `src/hooks/usePagination.js` de on dinh dependency cua `currentPageItems`
  - verify lai `tests/mstAssignment.pagination.test.jsx` vi day la harness call truc tiep theo GitNexus impact
- `cng-2k4.22 / slice E` da xong o muc design-system hook hygiene:
  - on dinh dependency cua `useChartPalette` trong `src/designSystem/hooks.js`
  - verify lai `tests/reportViewer.test.jsx` vi day la caller truc tiep theo GitNexus impact
- `cng-2k4.22 / slice D` da xong o muc config lint hygiene:
  - bo bien `isWindows` khong duoc dung trong `eslint.config.js`
  - giu nguyen lint contract, chi cat warning level config
- `cng-2k4.22 / slice C` da xong o muc runtime lint hygiene cho filter preset hook:
  - bo binding `err` khong duoc dung trong `parseJsonSafely` cua `src/hooks/useFilterPresets.js`
  - verify lai caller-side test `tests/useDataImporterSessionController.test.jsx` de khoa contract preset session
- `cng-2k4.22 / slice B` da xong o muc lint hygiene cho test-only files:
  - bo 4 warning unused-var ro rang trong `tests/auditLog.test.jsx`, `tests/reportViewer.test.jsx`, `tests/server.api.test.js`, va `tests/store.test.js`
  - giu nguyen hanh vi test, chi cleanup binding/tham so du thua
- `cng-2k4.22 / slice A` da xong o muc runtime text hygiene:
  - doi nhan fallback `Runtime error` thanh `Lỗi runtime` trong `RuntimeErrorBoundary`
  - cap nhat unit/browser regression de khoa visible copy moi tren shell error states
  - bead lon `cng-2k4.22` van con mo cho nhung phan lint hygiene va text cleanup khac
- `cng-7z0.34` da xong o muc artifact QA cuoi sprint cho giao dien:
  - them `docs/operations/ui-sprint-qa-checklist.md` de chot command matrix, manual smoke checks va cach ghi nhat ky verify
  - cap nhat `docs/operations/ui-verification-log.md` thanh log theo phien va noi truc tiep den checklist nay
  - cap nhat `docs/ux-improvement-backlog.md` + `docs/open-backlog.md` de dong slice tai lieu nay
- `cng-2k4.21` da xong voi browser runtime regression coverage cho lazy shell tabs:
  - them `tests/playwright/lazy-tab-shell.spec.js` de khoa flow `Mở audit trail` khi `AuditLog` chunk dang delay va khi chunk fail
  - bo duplicate `app-tab-root-reports` trong `src/components/workflows/ReportCenterPanel.jsx` de giu root target unique va helper E2E on dinh
  - harden `src/components/ExportAuditReport.jsx` cho payload summary/total thieu field so, tranh runtime error trong audit workspace
- `cng-2k4.20` da xong o muc accessibility/loading polish sau lazy admin tab split:
  - doi `TabPanel` trong `src/components/KPICalculator.jsx` thanh root wrapper focusable co `id` on dinh cho moi tab, khong con phu thuoc vao inner workflow panel moi co focus target
  - bo sung loading fallback semantics voi `role="status"` + `aria-live="polite"` de lazy tab loading duoc announce dung cho screen reader
  - them fallback focus tu workflow-step target ve `getAppTabRootId(tab)` khi lazy child anchor chua mount, giu handoff on dinh cho `navigationIntent`
  - mo rong `tests/kpiCalculator.lazyTabs.test.jsx` de khoa contract loading status + focus target trong luc tab `adjustments` con dang lazy resolve
- `cng-2k4.19` da xong o muc code splitting cho heavy admin tabs:
  - doi `DataImporter`, `HQAgencyManager`, `MSTWorkflowPanel`, `KPIAdjustmentsWorkflowPanel`, va `ReportCenterPanel` trong `src/components/KPICalculator.jsx` sang `React.lazy(...)`
  - them `loadedTabs` state de chi mount tab content sau lan truy cap dau tien, tranh keo cac module nang vao route bootstrap cua shell
  - bo sung regression test `tests/kpiCalculator.lazyTabs.test.jsx` va cap nhat `tests/kpiCalculator.errorBoundary.test.jsx` de dong bo voi lazy import timing
  - targeted verify da pass: eslint batch `KPICalculator + errorBoundary test + lazyTabs test`, vitest batch `auth + errorBoundary + lazyTabs`
- `cng-2k4.16` da xong o muc giam kich thuoc `HQAgencyManager.jsx`:
  - tach header/history/filter/import toolbar thanh `src/components/hq-agency-manager/HQAgencyManagerControls.jsx`
  - giu shell `HQAgencyManager.jsx` cho orchestration state/save/import va dua file goc xuong 674 dong, dat duoi target kich thuoc module
  - bo sung regression test `tests/hqAgencyManagerControls.test.jsx` va verify lai `tests/hqAgencyManager.test.jsx`
- `cng-2k4.17` da xong o muc giam kich thuoc `TeamManager.jsx`:
  - tach toolbar, member workspace, va company table thanh 3 panel rieng duoi `src/components/team-manager/`
  - giu shell `TeamManager.jsx` cho orchestration state/save flow va dua file goc xuong 790 dong, vuot target kich thuoc module
  - bo sung regression tests cho tung panel moi va verify lai cung `TeamManagerHistoryPanel`
- `cng-2k4.18` da xong o muc lazy-load `xlsx` cho cac luong Excel tren client:
  - them `src/lib/loadXlsx.js` de memoize dynamic import `xlsx` va cat static dependency khoi cac shell UI/hook
  - refactor `TeamManager`, `HQAgencyManager`, `dataImporter/*`, `useMSTAssignmentExportWorkspace`, va `useMSTAssignmentImportSaveWorkspace` sang runtime lazy-load / injected loader
  - bo static `xlsx` khoi `src/components/mst-assignment/model/importSheet.js` bang local Excel serial date parser, tranh model file nay tiep tuc keo `xlsx` vao main bundle
  - targeted verify da pass: vitest jsdom batch cho `mst-assignment + dataImporter + HQAgencyManager` va eslint batch tren toan bo file da doi
- `cng-2k4.6` da xong o muc alerts + notifications module extraction cho server-v4:
  - them module `server-v4/src/modules/alerts/*` de expose canonical alert surface duoi `/api/v4/alerts`
  - `buildV4App`/`moduleCatalog`/`server-v4` public exports da mount runtime moi va dua `alerts` vao rollout health metrics
  - `server/index.js` da adapter legacy alert helpers sang runtime v4, giu `server/index.js` la source of truth cho config/evaluation/notification stream trong giai doan parity
  - `server/v4RolloutMount.js` va `tests/v4RolloutMount.test.js` da dua `alerts` vao wave-2 legacy selector, phu hop voi thuc te modules dang mount
  - targeted verify da pass: eslint batch alerts/build wiring, `pnpm run typecheck:server-v4`, va vitest batch `alertsRoutes + appShell + v4RolloutMount`
- `cng-2k4.4` da xong o muc backup module extraction cho server-v4:
  - them `server-v4/src/modules/backup/backup.module.ts`, `backupRoutes.ts`, `backupRuntime.ts` de mount `GET /summary`, `GET /files`, `POST /run`, va `POST /schedule` duoi `/api/v4/backups`
  - `server-v4/src/app/build-v4-app.ts` va `server-v4/src/app/module-catalog.ts` da mount module moi; `server-v4/src/index.ts` export runtime adapter de legacy server co the reuse
  - `server/index.js` da truyen `backupDomain`/`saveBackupConfig`/audit helpers vao runtime v4, giu persisted backup config state khi mount qua legacy app
  - bo sung `tests/server-v4/backupRoutes.test.js`, cap nhat `tests/server-v4/appShell.test.js`; targeted eslint + vitest da pass
  - follow-up `restore` da duoc hoan tat ngay 2026-03-28:
    `POST /api/v4/backups/restore`, reset cached SQLite auth handle truoc khi thay file DB, va targeted typecheck/eslint/vitest deu da pass
- `cng-2k4.7` da xong o muc numbered SQLite schema migrations:
  - them `server/sqliteMigrations.js` de quan ly `schema_migrations` va chay migration co danh so cho kv/auth/export-audit/reporting/business-snapshot/team-roster
  - `server/index.js`, `server/reportingProjectionSqlite.js`, `server/businessSnapshotSqlite.js`, `server/teamRosterSqlite.js`, va cac `Sqlite*Store` ben `server-v4` da delegate sang migration runner thay vi tu bootstrap bang `CREATE TABLE IF NOT EXISTS`
  - bo sung regression `tests/sqliteMigrations.test.js` va cap nhat `tests/reportingProjectionSqlite.test.js`, `tests/server.seed.test.js` de khoa migration history + legacy backfill path
  - bead `cng-2k4.7` da duoc close ngay 2026-03-31 sau khi re-verify eslint + vitest cua lane migration
  - targeted verify da pass:
    - `pnpm exec eslint server/sqliteMigrations.js server/index.js server/businessSnapshotSqlite.js server/reportingProjectionSqlite.js server/teamRosterSqlite.js server-v4/src/modules/auth/sqliteAuthStore.ts server-v4/src/modules/declarations/sqliteDeclarationsStore.ts server-v4/src/modules/hq-agencies/sqliteHqAgenciesStore.ts server-v4/src/modules/kpi-adjustments/sqliteKpiAdjustmentsStore.ts server-v4/src/modules/kpi-rules/sqliteKpiRulesStore.ts server-v4/src/modules/teams/sqliteTeamsStore.ts tests/sqliteMigrations.test.js tests/server.seed.test.js tests/reportingProjectionSqlite.test.js`
    - `pnpm exec vitest run tests/sqliteMigrations.test.js tests/server.seed.test.js tests/reportingProjectionSqlite.test.js --environment node`
- `cng-2k4.1` da hoan tat canonical auth v4 cutover cho client account flows:
  - doi `src/auth/localAuth.js` sang `/api/v4/auth/*` cho login/session/logout + account/password mutations
  - cap nhat auth/account test assertions va Playwright login helper sang canonical route
  - chuan hoa `tests/helpers/mockApiState.js` theo v4 route, dong thoi giu `src/demo/demoMode.js` va `tests/helpers/mockApi.js` nhan ca legacy route de bao toan compat ngoai scope
  - targeted verify da pass: eslint batch auth files, `vitest.frontend` cho `tests/auth.test.jsx` + `tests/accountManager.staff.test.jsx`, `pnpm build`, va `pnpm exec playwright test tests/playwright/account-management.spec.js --config=playwright.config.mjs --workers=1`
- `cng-7z0.33` da hoan tat regression coverage cho filter va sync runtime:
  - mo rong `tests/playwright/sync-flow.spec.js` de cover payload propagation cua `from/to/includeTaxCodes/excludeTaxCodes` giua `Xem trước dữ liệu` va `Đồng bộ ngay`
  - them runtime assertion cho o `Tìm nhanh danh sách tờ khai` de bao ve filter behavior tren du lieu preview sau khi sync preview duoc promote sang bang review
  - targeted verify da pass: `pnpm exec eslint tests/playwright/sync-flow.spec.js` va `pnpm exec playwright test tests/playwright/sync-flow.spec.js --config=playwright.config.mjs --workers=1`
- `cng-2k4.13` da hoan tat pass xac minh runtime + refresh `Checklist.md`:
  - them `tests/playwright/import-monitoring.spec.js` de cover thao tac `Chạy kiểm tra` trong panel `Đối soát C/O` va assert khong con `HTTP 500`/`Lỗi đối soát` tren preview app
  - cap nhat `Checklist.md` de nang hang muc `Lỗi đối soát C/O` len `[x]` va bo sung references runtime cho `Export Excel` o `Import Data` cung shell `Điểm KPI +/- Thêm`
  - targeted verify da pass: `pnpm exec eslint tests/playwright/import-monitoring.spec.js` va `pnpm exec playwright test tests/playwright/import-monitoring.spec.js --config=playwright.config.mjs --workers=1`
- `cng-2k4.21` da hoan tat Playwright smoke coverage cho admin adjustments + health:
  - them `tests/playwright/adjustments-health.spec.js` de verify admin mo duoc workflow `Điểm KPI +/- Thêm` voi du 3 chang van hanh va health tab `Sức khỏe dữ liệu` voi heading/overview triage chinh
  - fix selector nut refresh trong health tab bang cach scope vao match dau tien, tranh strict-mode failure khi UI render hai nut `Đang tải…`
  - targeted verify da pass: `pnpm exec eslint tests/playwright/adjustments-health.spec.js` va `pnpm exec playwright test tests/playwright/adjustments-health.spec.js --config=playwright.config.mjs --workers=1`
- `cng-2k4.12` da hoan tat process-level logging + legacy compat error envelope:
  - `apps/api/src/startApiServer.js` dang ky logging hooks cho `unhandledRejection` va `uncaughtExceptionMonitor`, cleanup listener khi `runtime.close()` de tranh ro listener khi test/start lai runtime
  - `server-v4/src/app/legacy-compat/legacyCompatShared.ts` chuan hoa `handleLegacyAuthError(...)` ve nested error envelope cung format voi `BaseController`
  - `server-v4/src/app/legacy-compat/legacyCompatStorageRoutes.ts` chuan hoa 404 `unknown storage key` theo nested error envelope
  - bo sung regression `tests/appsApiStart.test.js` cho process hook lifecycle, cap nhat `tests/server-v4/legacyCompatRoutes.test.js` cho 401/404 legacy compat errors; targeted eslint + vitest da pass
- `cng-2k4.11` da hoan tat thay `bcrypt.hashSync` o auth request paths:
  - them `hashPassword` async trong `server-v4/src/modules/auth/authShared.ts`
  - doi `server-v4/src/modules/auth/authService.ts` sang async hashing cho create/reset/change password
  - don gian hoa `server-v4/src/app/legacy-compat/legacyCompatShared.ts` bang cach delegate password mutations ve `AuthService`, giu dong bo session invalidation giua canonical va legacy compat auth routes
  - bo sung regression `tests/server-v4/legacyCompatRoutes.test.js` cho legacy password reset + self-change flow; targeted eslint + vitest da pass
- `cng-2k4.10` da hoan tat CSRF protection cho mutation routes:
  - them `server-v4/src/app/csrfProtection.ts` de enforce CSRF cho cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` o build path trung tam `buildV4App`, dong thoi hydrate `kpi_csrf` cookie khi session da ton tai
  - cap nhat `server-v4/src/modules/auth/authShared.ts` de session helper set/clear dong bo `kpi_session` va `kpi_csrf`
  - cap nhat `src/auth/localAuth.js` de frontend tu doc `kpi_csrf` cookie va gan `X-CSRF-Token` cho unsafe requests, giu thay doi toi thieu tren `fetchWithAuth`
  - bo sung `tests/server-v4/csrfProtection.test.js`, cap nhat `tests/server-v4/authRoutes.test.js`, `tests/server-v4/legacyCompatRoutes.test.js`, va `tests/auth.test.jsx`; targeted eslint + vitest da pass
- `HQAgencyManager.jsx` da giam tu 1065 dong xuong 804 dong sau khi tach bang du lieu/history panel ra module rieng, giu shell tap trung vao orchestration/state.
- Da them `src/components/hq-agency-manager/HQAgencyTable.jsx` de rut toan bo bang agency, history details, datalist, va row actions khoi shell.
- Da tiep tuc dung `src/components/hq-agency-manager/hqAgencyManagerModel.js` cho cac pure helper/view-model de tranh de presentation module moi phai lap lai formatting logic.
- Bo sung regression test moi:
  - `tests/hqAgencyManagerModel.test.js`
  - `tests/hqAgencyTable.test.jsx`
- Cap nhat `tests/hqAgencyManager.test.jsx` de giu regression coverage khop voi wiring moi cua shell.
- Targeted verify da pass:
  - `pnpm exec eslint src/components/HQAgencyManager.jsx src/components/hq-agency-manager/HQAgencyTable.jsx src/components/hq-agency-manager/hqAgencyManagerModel.js tests/hqAgencyManager.test.jsx tests/hqAgencyManagerModel.test.js tests/hqAgencyTable.test.jsx`
  - `pnpm exec vitest run tests/hqAgencyManager.test.jsx tests/hqAgencyManagerModel.test.js tests/hqAgencyTable.test.jsx --environment jsdom`
- `AccountManager.jsx` da giam tu 1142 dong xuong 786 dong, dat duoi nguong module muc tieu cho slice nay.
- Da them `src/components/account-manager/accountManagerPermissions.js` de tach metadata quyen, permission grouping helpers, va shared class tokens khoi shell.
- Da them `src/components/account-manager/accountManagerFormState.js` de gom draft state mac dinh cho create-account flow, tranh lap object literal trong shell.
- Da them `src/components/account-manager/AccountCreateFormPanel.jsx` de rut toan bo phan tao tai khoan + permission create section khoi shell.
- Da them `src/components/account-manager/AccountPermissionsDialog.jsx` de rut toan bo presentation cua permission dialog khoi shell, trong khi `AccountManager` giu lai scroll state + auth callbacks.
- Bo sung regression test moi:
  - `tests/accountManagerPermissions.test.js`
  - `tests/accountManagerFormState.test.js`
  - `tests/accountCreateFormPanel.test.jsx`
  - `tests/accountPermissionsDialog.test.jsx`
- Targeted verify da pass:
  - `pnpm exec eslint src/components/AccountManager.jsx src/components/account-manager/accountManagerPermissions.js src/components/account-manager/accountManagerFormState.js src/components/account-manager/AccountCreateFormPanel.jsx src/components/account-manager/AccountPermissionsDialog.jsx tests/accountManager.staff.test.jsx tests/accountManagerPermissions.test.js tests/accountManagerFormState.test.js tests/accountCreateFormPanel.test.jsx tests/accountPermissionsDialog.test.jsx`
  - `pnpm exec vitest run tests/accountManager.staff.test.jsx tests/accountManagerPermissions.test.js tests/accountManagerFormState.test.js tests/accountCreateFormPanel.test.jsx tests/accountPermissionsDialog.test.jsx --environment jsdom`
- `DataHealthDashboard.jsx` da giam tu 1060 dong xuong 742 dong, dat duoi nguong module muc tieu cho slice nay.
- Da them `src/components/data-health-dashboard/DataHealthPolicyConfigSection.jsx` de tach toan bo section policy form/header/action bar khoi shell.
- Da them `src/components/data-health-dashboard/dataHealthDashboardViewModels.js` de gom phan build card/panel props thuần ra khoi shell, giu JSX chinh gon va de test hon.
- Da bo sung regression test moi:
  - `tests/dataHealthPolicyConfigSection.test.jsx`
  - `tests/dataHealthDashboardViewModels.test.js`
- Targeted verify da pass:
  - `pnpm exec eslint src/components/DataHealthDashboard.jsx src/components/data-health-dashboard/DataHealthPolicyConfigSection.jsx src/components/data-health-dashboard/dataHealthDashboardViewModels.js tests/dataHealthPolicyConfigSection.test.jsx tests/dataHealthDashboardViewModels.test.js`
  - `pnpm exec vitest run tests/dataHealthPolicySourcesPanel.test.jsx tests/dataHealthPolicyConfigSection.test.jsx tests/dataHealthDashboardViewModels.test.js tests/dataHealthActivityFeedsPanel.test.jsx tests/dataHealthInfrastructureStatusPanel.test.jsx tests/dataHealthMetricsAlertsPanel.test.jsx tests/dataHealthStorageOverviewPanel.test.jsx`
- `cng-svm` da hoan tat tach `buildStatusViewModel` khoi `MSTAssignment` sang `src/components/mst-assignment/model/statusViewModel.js`; shell hien import lai helper moi cho luong table/history status chip va giu nguyen contract cua cac panel/workspace da tach truoc do.
- `cng-hfy` da hoan tat tach `formatHistoryTime` va `HISTORY_FIELD_LABELS` khoi `MSTAssignment` sang `src/components/mst-assignment/model/historyFormatting.js`; shell hien import lai helper moi cho luong history/timeline formatting va giu nguyen contract cua cac workspace da tach truoc do.
- `cng-kun` da hoan tat tach `tidyMST` va `makeRowKey` khoi `MSTAssignment` sang `src/components/mst-assignment/model/rowIdentity.js`; shell hien import lai helper moi cho luong row identity va giu nguyen contract cua cac workspace da tach truoc do.
- `cng-w2c` da hoan tat tach `findCell`, `toISO`, va `headerAliases` khoi `MSTAssignment` sang `src/components/mst-assignment/model/importSheet.js`; shell hien import lai helper moi cho luong import Excel, con regression test parsing da duoc tach rieng.
- `cng-d5g` da hoan tat tach `formatISODate`, `normalizeStatusLabel`, `computeStoredStatus`, va `computeStatusDisplay` khoi `MSTAssignment` sang `src/components/mst-assignment/model/statusDate.js`; shell hien import lai helper moi va giu nguyen contract truyen vao add-form/import-save/row-mutations/export/table panel.
- `cng-jix` da hoan tat hop nhat `goToFirstPage` wiring khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentPageResetWorkspace.js`; shell hien dung mot callback reset-page on dinh de feed cho add-form/history/import/staff/view workspace thay vi lap lai 5 lambda `setPageRef.current(1)`.
- `cng-tai` da hoan tat tach company-name helpers khoi `MSTAssignment` sang `src/components/mst-assignment/model/companyName.js`; entry file hien chi giu `CompanyNameCell` component va import helper moi, con regression test company-name da tro helper import sang module rieng.
- `cng-eg4` da hoan tat tach derived-data workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentDerivedRowsWorkspace.js`; shell hien chi giu wiring `filtered`, `groupedStages`, `displayList`, con hook moi gom pipeline loc/uu tien row moi import va bridge sang grouped/aggregated selectors.
- `cng-6d3` da hoan tat tach search/view controls workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentViewControlsWorkspace.js`; shell hien chi giu wiring cho `search`, `applyFrom`, `groupByMST`, va header actions, con hook moi gom state dieu khien header + search reset page flow.
- `cng-7db` da hoan tat tach staff-filter workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentStaffFilterWorkspace.js`; shell hien chi giu wiring `staffFilter` + panel props, con hook moi gom state filter nhan vien, page-reset flow, va quick-favorite alerts.
- `cng-xkg` da hoan tat tach bootstrap workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js`; shell hien chi giu wiring `rosterTeams`, con hook moi gom roster subscription, initial `getMSTMap` hydrate, va bridge setRows/setOriginalRows.
- `cng-5dp` da hoan tat tach export workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js`; shell hien chi giu wiring `exportRowsToExcel(scope)`, con hook moi gom `filtered/all` scope selection, workbook build, timestamped filename, va empty-state alert.
- `cng-5r6` da hoan tat tach timeline dialog workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js`; shell hien chi giu wiring cho `timelineDialogState`, `handleOpenTimelineGroup`, `handleOpenAllTimelines`, va `handleTimelineDialogOpenChange`.
- `cng-cxh` da hoan tat tach history workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js`; shell hien chi giu wiring cho `refreshHistory`, history filter state, derived counters, quick favorites, va filtered row-key mapping.
- `cng-bxf` da hoan tat tach row commit workflow khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js`; shell hien chi giu wiring props cho bang, con hook moi gom `originalMap`, row diff detection, `rowHasChanges`, va `commitRow` save side effects.
- `cng-7j8` da hoan tat tach add-form workflow/state khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentAddFormWorkspace.js`; shell hien chi giu wiring props cho button/panel/table, con hook moi gom `showAddForm`, `draft`, `addError`, open/close flow, prefill tu stage hien tai, draft field handlers, va submit orchestration.
- `cng-czt` da hoan tat tach row-mutation orchestration khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentRowMutations.js`; shell hien chi giu wiring props cho panel, con hook moi gom `updateRow`, assignee select handlers, va `removeRow`.
- `cng-elr` da hoan tat tach file-input/import/save orchestration khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js`; shell hien chi giu wiring props, con hook moi gom `fileRef`, `selectedFileName`, `handleFileChange`, `onImportXLSX`, `onSave`, va `markRecentlyImported`.
- `cng-a4y` da hoan tat tach pure helper `sortMSTRows`, grouped stages, aggregated-by-MST rows, display list, va timeline map sang `src/components/mst-assignment/model/displaySelectors.js`; `src/components/MSTAssignment.jsx` da bo duplicate `groupedStages2`/`groupedStages` va giam con 2969 dong sau khi verify bang test moi `tests/mstAssignment.displaySelectors.test.js`.

- `cng-oe3` da duoc dong nhu bead trung lap voi `cng-4zp`; task tach `KpiAdjustmentFormPanel` da hoan tat o slice truoc.
- `cng-pvx` da hoan tat tach block bang du lieu/paging khoi `src/components/MSTAssignment.jsx` thanh `src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx`, giu nguyen orchestration callback tren shell va bo sung regression test panel moi.
- `cng-sz6` da hoan tat tach form them MST khoi `src/components/MSTAssignment.jsx`; file goc gio chi giu orchestration/callback, con UI form da duoc rut thanh panel rieng va bo sung regression test moi.
- `cng-u40` da dong bead sau khi tach xong `MstAssignmentHistoryFilterPanel`; block bo loc lich su thay doi da duoc rut thanh panel rieng va verify bang regression test moi.
- `cng-c6v` da dong bead sau khi tach xong `MstAssignmentStaffFilterPanel`; `src/components/MSTAssignment.jsx` da rut duoc block bo loc nhan vien phu trach + quick favorites thanh panel rieng va khoa bang regression test moi.
- `cng-ejo` da dong bead sau khi tach xong `KpiAdjustmentOverviewPanel`; `src/components/KPIAdjustments.jsx` hien con 564 dong.
- `cng-b9t` da dong bead sau khi tach xong `MstAssignmentTimelinePanel`; `src/components/MSTAssignment.jsx` tiep tuc giam shell orchestration quanh timeline.
- `cng-xyq.9` da duoc verify lai bang targeted lint + vitest va dong bead de dong bo tracker.
- `cng-e4b` da tach xong 3 dialog (`detail`, `guidance`, `settings`) khoi `src/components/KPIAdjustments.jsx`, bo sung regression test rieng cho panel moi, va dong bead sau khi verify xanh.
- `cng-4hs` da tach xong card danh sach + bo loc thanh `KpiAdjustmentListPanel`, bo sung regression test panel, va giam `src/components/KPIAdjustments.jsx` xuong 1343 dong.

## Completed This Session

- `cng-2k4.8` da hoan tat integration test cho `buildV4App` va route matrix:
  - mo rong `tests/server-v4/appShell.test.js` de verify moi module trong `moduleCatalog` deu mount `__meta` route dung catalog contract
  - bo sung scenario subset mount (`auth` + `teams`) de khoa `/api/v4/meta/modules`, `/api/v4/health`, `/api/v4/meta/rollout`, va `404` cho route nam ngoai matrix da mount
  - targeted verify da pass:
    - `pnpm exec vitest run tests/server-v4/appShell.test.js tests/server-v4/v4RolloutStatus.test.js --environment node`
    - `pnpm exec eslint tests/server-v4/appShell.test.js tests/server-v4/v4RolloutStatus.test.js`

- `cng-2k4.9` da hoan tat rollout metadata dashboard cho operator:
  - them `src/components/data-health-dashboard/DataHealthRolloutStatusPanel.jsx` de render rollout stage, persistence source, declaration write path, va canh bao/doc readiness tu `/api/v4/meta/rollout`
  - cap nhat `src/components/DataHealthDashboard.jsx` de nap rollout metadata voi callback on dinh, tranh request loop khi mount dashboard
  - fix `src/hooks/useAsyncRequest.js` de khong reset `mountedRef` tren moi lan dependency change, dong thoi on dinh hoa `initialArgs`, `onSuccess`, va `onError` qua refs de async state settle dung cho `DataHealthDashboard` va `ExportAuditReport`
  - cap nhat `src/components/ExportAuditReport.jsx` de request task/onError dung `useCallback`, loai bo render loop khi effect phu thuoc `execute`
  - bo sung regression tests `tests/useAsyncRequest.test.jsx`, `tests/dataHealthRolloutStatusPanel.test.jsx`, va cap nhat `tests/dataHealthDashboard.test.jsx`, `tests/ExportAuditReport.test.jsx`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useAsyncRequest.test.jsx tests/dataHealthRolloutStatusPanel.test.jsx tests/dataHealthDashboard.test.jsx tests/ExportAuditReport.test.jsx --environment jsdom`
    - `pnpm exec eslint src/hooks/useAsyncRequest.js src/components/DataHealthDashboard.jsx src/components/ExportAuditReport.jsx src/components/data-health-dashboard/DataHealthRolloutStatusPanel.jsx tests/useAsyncRequest.test.jsx tests/dataHealthDashboard.test.jsx tests/dataHealthRolloutStatusPanel.test.jsx tests/ExportAuditReport.test.jsx`

- `cng-dps` da hoan tat tach DataHealthDashboard policy sources panel:
  - them `src/components/data-health-dashboard/DataHealthPolicySourcesPanel.jsx` de gom summary `policyStatusCounts` cung 2 card `Nguồn dữ liệu` va `Nguồn đang khóa`
  - `src/components/DataHealthDashboard.jsx` hien chi build props/view-model da format san cho source breakdown, action tone, locked metadata, va callback lock/unlock thay vi giu block JSX presentation dai
  - bo sung `tests/dataHealthPolicySourcesPanel.test.jsx` de khoa branch co du lieu day du, lock/unlock callback, va fallback branch khi khong co source / lock data

- `cng-daf` da hoan tat tach DataHealthDashboard activity feeds panel:
  - them `src/components/data-health-dashboard/DataHealthActivityFeedsPanel.jsx` de gom 2 card `Sự kiện SQL Server gần đây` va `Thông báo real-time`
  - `src/components/DataHealthDashboard.jsx` hien chi build props/view-model da format san cho SQL timeout events va notification entries thay vi giu inline block JSX + tone wiring
  - bo sung `tests/dataHealthActivityFeedsPanel.test.jsx` de khoa branch co du lieu day du va fallback branch khi khong co timeout / thong bao moi

- `cng-dsb` da hoan tat tach DataHealthDashboard infrastructure status panel:
  - them `src/components/data-health-dashboard/DataHealthInfrastructureStatusPanel.jsx` de gom grid `infrastructureAlerts` va banner `Trạng thái kết nối ECUS`
  - `src/components/DataHealthDashboard.jsx` hien chi build props/view-model cho alert severity tone, sync overview, va operator label thay vi giu JSX presentation o shell
  - bo sung `tests/dataHealthInfrastructureStatusPanel.test.jsx` de khoa branch co canh bao day du va fallback branch khi khong co alert ha tang / khong co nguoi truc

- `cng-dma` da hoan tat tach DataHealthDashboard metrics va alert summary panel:
  - them `src/components/data-health-dashboard/DataHealthMetricsAlertsPanel.jsx` de gom metrics grid cung 2 card `Nhóm trùng 11 số cần xử lý` va `Cảnh báo cần xử lý`
  - `src/components/DataHealthDashboard.jsx` hien chi build props/view-model da format san cho metrics, duplicate groups, va alert entries thay vi giu tiep block JSX presentation dai
  - bo sung `tests/dataHealthMetricsAlertsPanel.test.jsx` de khoa branch co du lieu day du va fallback branch khi khong co duplicate group / alert ton dong

- `cng-dsv` da hoan tat tach DataHealthDashboard storage overview panel:
  - them `src/components/data-health-dashboard/DataHealthStorageOverviewPanel.jsx` de gom 3 card `Trạng thái sao lưu CSDL`, `Dung lượng hệ thống`, va `Trạng thái SQL Server`
  - `src/components/DataHealthDashboard.jsx` hien chi build props/view-model cho cum storage overview thay vi giu nguyen block JSX presentation dai trong shell
  - bo sung `tests/dataHealthStorageOverviewPanel.test.jsx` de khoa branch co du lieu day du va fallback branch khi chua co nhat ky sao luu / SQLite stats

- `cng-aqp` da hoan tat tach AccountManager permission groups panel:
  - them `src/components/account-manager/AccountPermissionGroupsPanel.jsx` de gom permission checkbox rendering + per-group collapse logic dung chung cho create-form va dialog quan ly quyen
  - `src/components/AccountManager.jsx` hien chi import panel moi thay vi giu 2 block JSX permission list gan nhu trung nhau
  - bo sung `tests/accountPermissionGroupsPanel.test.jsx` de khoa count label, collapse/expand behavior, disabled predicate, va permission change callback

- `cng-dhd` da hoan tat tach KPI category options:
  - them `src/components/kpi-adjustments/model/categoryOptions.js` de gom `resolveCategoryOptions` va `CATEGORY_OPTIONS`
  - `src/components/KPIAdjustments.jsx` hien import constant moi thay vi giu mapping config inline trong shell
  - bo sung `tests/kpiAdjustments.categoryOptions.test.js` de khoa mapping category config -> option shape

- `cng-0jn` da hoan tat tach KPI staff option builder:
  - them `src/components/kpi-adjustments/model/staffOptions.js` de gom `buildStaffOptions`
  - `src/components/KPIAdjustments.jsx` hien chi import helper moi thay vi giu roster flatten logic inline trong shell
  - bo sung `tests/kpiAdjustments.staffOptions.test.js` de khoa flatten roster + trim member names

- `cng-u7h` da hoan tat tach KPI reference parsing helper:
  - them `src/components/kpi-adjustments/model/referenceParsing.js` de gom `parseReferences`
  - `src/components/KPIAdjustments.jsx` hien chi import helper moi thay vi giu parse logic inline trong shell
  - bo sung `tests/kpiAdjustments.referenceParsing.test.js` de khoa behavior split/normalize/dedupe

- `cng-pnz` da hoan tat tach KPI field-id helpers:
  - them `src/components/kpi-adjustments/model/fieldIds.js` de gom `normalizeFieldSegment`, `buildSettingsFieldId`, va `buildLicenseFieldId`
  - `src/components/KPIAdjustments.jsx` hien chi import helper moi thay vi giu sanitize/id builder inline trong component shell
  - bo sung `tests/kpiAdjustments.fieldIds.test.js` de khoa contract normalize segment va settings/license field-id generation

- `cng-lch` da hoan tat tach KPI formatting helpers:
  - them `src/components/kpi-adjustments/model/formatting.js` de gom `formatDateOnly`, `formatInt`, va `formatDecimal`
  - `src/components/KPIAdjustments.jsx` hien chi import helper moi thay vi giu formatter inline trong component shell
  - bo sung `tests/kpiAdjustments.formatting.test.js` de khoa defensive date parsing va `vi-VN` numeric formatting

- `cng-y03` da hoan tat tach assignee cell khoi `MSTAssignment`:
  - them `src/components/mst-assignment/table/AssigneeCell.jsx` de gom display clamp, team hint, `HistoryDetails`, va che do edit thong qua `MstAssignmentStaffCombobox`
  - `src/components/MSTAssignment.jsx` hien chi import/re-export module moi thay vi giu block presentation inline trong entry file
  - cap nhat `tests/mstAssignment.person-columns.test.jsx` de import truc tiep component moi va tiep tuc khoa read-only + edit state

- `cng-gpl` da hoan tat tach staff combobox wrapper khoi `MSTAssignment`:
  - them `src/components/mst-assignment/shared/MstAssignmentStaffCombobox.jsx` de gom preset `allowCustom`, `preserveTeamOnCustom`, va `preserveTeamOnClear` cho MST assignment flow
  - `src/components/MSTAssignment.jsx` hien import wrapper moi thay vi giu anonymous inline component; `AssigneeCell` va `MstAssignmentAddFormPanel` tiep tuc dung chung mot contract
  - bo sung `tests/mstAssignmentStaffCombobox.test.jsx` de khoa preset props cua wrapper moi ma khong phu thuoc vao hanh vi chi tiet cua shared combobox goc

- `cng-s7x` da hoan tat tach company-name cell khoi `MSTAssignment`:
  - them `src/components/mst-assignment/table/CompanyNameCell.jsx` de gom render/view-edit behavior cho cot cong ty
  - `src/components/MSTAssignment.jsx` hien chi import component moi thay vi giu sanitize/wrap/textarea sizing logic inline trong entry file
  - cap nhat `tests/mstAssignment.company-name.test.jsx` de import truc tiep module moi va tiep tuc khoa wrap threshold, sanitize, va auto-resize behavior
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.company-name.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/table/CompanyNameCell.jsx tests/mstAssignment.company-name.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - slice nay chi rut company cell presentation/editing logic sang table module rieng, khong doi contract render cua data-table panel

- `cng-y9o` da hoan tat tach person-column header khoi `MSTAssignment`:
  - them `src/components/mst-assignment/table/PersonColumnHeader.jsx` de gom presentation config + icon wiring cho `person_import` / `person_export`
  - `src/components/MSTAssignment.jsx` hien chi import header moi thay vi giu config + UI metadata inline trong entry file
  - cap nhat `tests/mstAssignment.person-columns.test.jsx` de import truc tiep module moi va tiep tuc khoa label 2 dong + tooltip behavior
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.person-columns.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/table/PersonColumnHeader.jsx tests/mstAssignment.person-columns.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - slice nay chi rut header presentation metadata sang table module rieng, khong doi contract render cua data-table panel

- `cng-8j3` da hoan tat tach page-size control khoi `MSTAssignment`:
  - them `src/components/mst-assignment/table/PageSizeControl.jsx` de gom toan bo UI/behavior cho predefined options + custom page-size
  - `src/components/MSTAssignment.jsx` hien chi import control moi thay vi giu block pagination control inline trong entry file
  - cap nhat `tests/mstAssignment.pagination.test.jsx` de import truc tiep module moi va tiep tuc khoa hanh vi dropdown/custom input
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.pagination.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/table/PageSizeControl.jsx tests/mstAssignment.pagination.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - slice nay chi rut UI pagination control sang table module rieng, khong doi contract footer pagination cua data-table panel

- `cng-crs` da hoan tat tach create-row-state helper khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/createRowState.js` de gom `createRowState`
  - `src/components/MSTAssignment.jsx` hien chi import helper moi thay vi giu block normalize row state/meta trong entry file
  - bo sung `tests/mstAssignment.create-row-state.test.js` de khoa normalization MST, trim field strings, auto-compute status, va meta behavior cua `__originalKey` / `__isNew`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.create-row-state.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/createRowState.js tests/mstAssignment.create-row-state.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx`
  - slice nay chi rut helper pure cho bootstrap/import/add-form/row-commit row normalization, khong doi contract cua cac workspace consumer

- `cng-svm` da hoan tat tach status view-model helper khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/statusViewModel.js` de gom `buildStatusViewModel`
  - `src/components/MSTAssignment.jsx` hien chi import helper moi thay vi giu block status-chip view model trong entry file
  - bo sung `tests/mstAssignment.status-view-model.test.js` de khoa 3 nhanh chinh: assigned, pending, va warning branches
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.status-view-model.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/statusViewModel.js tests/mstAssignment.status-view-model.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx`
  - slice nay chi rut helper pure cho status-chip/status-badge projection, khong doi contract cua data-table/history/timeline/row-mutations consumer

- `cng-hfy` da hoan tat tach history formatting helpers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/historyFormatting.js` de gom `formatHistoryTime` va `HISTORY_FIELD_LABELS`
  - `src/components/MSTAssignment.jsx` hien chi import helper moi thay vi giu block history label/time formatter trong entry file
  - bo sung `tests/mstAssignment.history-formatting.test.js` de khoa mapping history labels, format timestamp hop le, hanh vi `Invalid Date`, va catch path khi `Date` constructor nem loi
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.history-formatting.test.js tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/historyFormatting.js tests/mstAssignment.history-formatting.test.js tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx`
  - slice nay chi rut helper pure cho history/timeline formatting, khong doi contract cua history/timeline/add-form/row-mutations workspace

- `cng-kun` da hoan tat tach row-identity helpers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/rowIdentity.js` de gom `tidyMST` va `makeRowKey`
  - `src/components/MSTAssignment.jsx` hien chi import helper moi thay vi giu block normalize MST/key builder trong entry file
  - bo sung `tests/mstAssignment.row-identity.test.js` de khoa normalize MST digits-only, fallback rong, va row-key builder cho ca row day du lẫn row thieu field
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.row-identity.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/rowIdentity.js tests/mstAssignment.row-identity.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx`
  - slice nay chi rut helper pure cho identity/lookup key, khong doi contract cua add-form/bootstrap/derived/import-save/row-commit/row-mutations workspace

- `cng-w2c` da hoan tat tach import-sheet parsing helpers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/importSheet.js` de gom `headerAliases`, `findCell`, va `toISO`
  - `src/components/MSTAssignment.jsx` hien chi import helper parsing moi thay vi giu block alias/date parsing trong entry file; `XLSX` cung da duoc bo khoi shell vi khong con dung truc tiep
  - bo sung `tests/mstAssignment.import-sheet.test.js` de khoa alias tieng Viet/khong dau, parsing `Date`, serial Excel, va string date
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.import-sheet.test.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/importSheet.js tests/mstAssignment.import-sheet.test.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx`
  - slice nay chi rut helper pure cho luong import, khong doi contract `useMSTAssignmentImportSaveWorkspace`

- `cng-d5g` da hoan tat tach status/date helpers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/statusDate.js` de gom `formatISODate`, `normalizeStatusLabel`, `computeStoredStatus`, va `computeStatusDisplay`
  - `src/components/MSTAssignment.jsx` hien chi import helper moi thay vi giu 4 pure helper trong entry file, con `normalize`/`findCell` local van giu nguyen de tranh mo rong slice sang import parsing
  - bo sung `tests/mstAssignment.status-date.test.js` de khoa format date, canonical status label, stored status, va display status branches
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.status-date.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/statusDate.js tests/mstAssignment.status-date.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx`
  - slice nay giu nguyen wiring workspace hien co; chi rut 4 helper pure ra model rieng de don shell va co regression test rieng

- `cng-jix` da hoan tat hop nhat `goToFirstPage` wiring khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentPageResetWorkspace.js` de gom `bindPageSetter` va `goToFirstPage`
  - `src/components/MSTAssignment.jsx` hien bind `setPage` vao workspace moi sau `usePagination`, roi truyen chung mot `goToFirstPage` cho add-form/history/import-save/staff-filter/view-controls workspace
  - bo sung `tests/useMSTAssignmentPageResetWorkspace.test.jsx` de khoa 2 nhanh chinh: dispatch den current page setter va no-op an toan truoc khi bind
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentPageResetWorkspace.test.jsx tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentViewControlsWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentPageResetWorkspace.js tests/useMSTAssignmentPageResetWorkspace.test.jsx tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentViewControlsWorkspace.test.jsx`
  - slice nay chi giam lap wiring pagination callback, khong doi contract cac workspace con lai

- `cng-tai` da hoan tat tach company-name helpers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/companyName.js` de gom `COMPANY_NAME_WRAP_THRESHOLD`, `shouldWrapCompanyName`, va `sanitizeCompanyNameInput`
  - `src/components/MSTAssignment.jsx` hien chi con giu `CompanyNameCell` component va import helper moi thay vi export non-component helpers trong cung entry file
  - cap nhat `tests/mstAssignment.company-name.test.jsx` de giu `CompanyNameCell` import tu `MSTAssignment.jsx`, con helper assertions chuyen sang module moi
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.company-name.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/companyName.js tests/mstAssignment.company-name.test.jsx`
  - muc tieu cua slice nay la don 2 warning Fast Refresh con lai o `src/components/MSTAssignment.jsx`

- `cng-eg4` da hoan tat tach derived-data workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentDerivedRowsWorkspace.js` de gom `filterAndPrioritizeRows`, `filtered`, `groupedStages`, `aggregatedByMST`, va `displayList`
  - `src/components/MSTAssignment.jsx` hien khong con giu inline `useMemo` block cho filtering/sorting/grouping; shell chi con wiring outputs cua hook moi sang export, pagination, timeline, va table
  - bo sung `tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx` de khoa 3 nhanh chinh: history/status/staff/search filtering + imported priority, grouped/aggregated display path, va raw display path khi tat `groupByMST`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentViewControlsWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentDerivedRowsWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentViewControlsWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentStaffFilterWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js src/components/mst-assignment/model/displaySelectors.js tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentViewControlsWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-6d3` da hoan tat tach search/view controls workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentViewControlsWorkspace.js` de gom `search`, `groupByMST`, `applyFrom`, va cac handler `handleSearchChange`, `handleClearSearch`, `handleGroupByMSTChange`, `handleApplyFromChange`
  - `src/components/MSTAssignment.jsx` hien khong con giu inline state header cho search/date/group toggle; shell chi con wiring gia tri/handler vao `SearchField`, checkbox gom MST, va input ngay ap dung
  - bo sung `tests/useMSTAssignmentViewControlsWorkspace.test.jsx` de khoa 3 nhanh chinh: search change + clear deu reset page, group toggle reset page, va apply-from change khong tu y reset page
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentViewControlsWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentViewControlsWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentStaffFilterWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentViewControlsWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-7db` da hoan tat tach staff-filter workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentStaffFilterWorkspace.js` de gom `staffFilter` state, `handleStaffFilterSelect`, `clearStaffFilter`, `applyStaffFavorite`, va `handleSaveStaffFavorite`
  - `src/components/MSTAssignment.jsx` hien khong con giu inline staff-filter state/callback; shell chi con wiring voi `MstAssignmentStaffFilterPanel` va doc `staffFilter` cho pipeline filter hien co
  - bo sung `tests/useMSTAssignmentStaffFilterWorkspace.test.jsx` de khoa 3 nhanh chinh: select/clear/favorite deu reset page, empty-save alert, va duplicate/success messaging khi luu favorite
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentStaffFilterWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-xkg` da hoan tat tach bootstrap workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js` de gom `subscribeTeamRoster`, derive `rosterTeams`, initial `getMSTMap` hydrate, va error logging path
  - `src/components/MSTAssignment.jsx` hien khong con giu inline roster subscription hay initial hydrate effect; shell chi con wiring cho `rosterTeams` va cac hook phu thuoc vao rows/originalRows
  - bo sung `tests/useMSTAssignmentBootstrapWorkspace.test.jsx` de khoa 3 nhanh chinh: hydrate rows/originalRows, roster subscription + cleanup, va hydrate failure logging
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-5dp` da hoan tat tach export workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js` de gom `filtered/all` scope selection, export row mapping, workbook build, timestamp formatting, va `writeFile`
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline block `exportRowsToExcel`; shell giu nguyen contract cho 2 nut `Export (lọc)` va `Export (tất cả)`
  - bo sung `tests/useMSTAssignmentExportWorkspace.test.jsx` de khoa 3 nhanh chinh: `empty-state alert`, export filtered rows mac dinh, va export full rows cho scope `all`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-5r6` da hoan tat tach timeline dialog workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js` de gom `timelineDialogState`, `handleOpenTimelineGroup`, `handleOpenAllTimelines`, va `handleTimelineDialogOpenChange`
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline timeline dialog state/open handlers, nen file goc tiep tuc giam orchestration quanh timeline aggregate/detail flow
  - bo sung `tests/useMSTAssignmentTimelineWorkspace.test.jsx` de khoa 3 nhanh chinh: mo group dialog, mo/close aggregate dialog, va bo qua empty/null payload
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-cxh` da hoan tat tach history workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js` de gom history load, filter state, derived counters, filtered row-key mapping, va quick favorite handlers
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline history state/effect/selector block; shell chi con wiring va render panel
  - bo sung `tests/useMSTAssignmentHistoryWorkspace.test.jsx` de khoa 3 nhanh chinh: initial load/filter counts, quick favorite save/reset flow, va refresh/status-filter mapping
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-bxf` da hoan tat tach row commit workflow khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js` de gom `originalMap`, `getRowDiff`, `rowHasChanges`, va `commitRow` save side effects khoi shell
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline diff/save block, nen file goc tiep tuc giam orchestration quanh bang du lieu
  - bo sung `tests/useMSTAssignmentRowCommitWorkspace.test.jsx` de khoa 3 nhanh chinh: `no-change`, save thanh cong, va `conflict`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentRowCommitWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js tests/useMSTAssignmentRowCommitWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-7j8` da hoan tat tach add-form workflow/state khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentAddFormWorkspace.js` de gom `showAddForm`, `draft`, `addError`, `toggleAddForm`, `startNewStageFromRow`, draft assignee handlers, close flow, va submit orchestration
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline block add-form state/handlers; `useTooltipTitles` da duoc doi xuong sau workspace setup de tranh TDZ runtime regression
  - bo sung `tests/useMSTAssignmentAddFormWorkspace.test.jsx` de khoa open/submit flow, stage prefill flow, va invalid date validation
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/mstAssignmentAddFormPanel.test.jsx tests/e2e.admin-flows.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentAddFormWorkspace.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/mstAssignmentAddFormPanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`
  - local checkpoint cho hai slice truoc da duoc commit thanh `25cdeca` (`ref(frontend): Extract MST assignment import workspaces`)

- `cng-czt` da hoan tat tach row-mutation handlers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentRowMutations.js` de gom `updateRow`, assignee patch builder, imported-key migration, va `removeRow`
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline block `updateRow` + assignee select handlers + remove-row confirm flow
  - bo sung `tests/useMSTAssignmentRowMutations.test.jsx` de khoa row update normalization/status, imported-key migration, assignee patching, va delete flow
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentRowMutations.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignment.displaySelectors.test.js --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentRowMutations.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`
  - `detect_changes(scope: "all")` van bao `risk_level: high` vi GitNexus map diff theo file `MSTAssignment.jsx`, nhung impact truoc khi sua cho `handleRowImportSelect` la `LOW` va scope thuc te chi quanh row-mutation extraction

- `cng-elr` da hoan tat tach import/save orchestration khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js` de gom file-input state, import workbook mapping/merge, save orchestration, va helper add imported keys
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline block `onImportXLSX` + `onSave` + `selectedFileName`/`fileRef`
  - bo sung `tests/useMSTAssignmentImportSaveWorkspace.test.jsx` de khoa import flow local va save/reset imported highlights
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`
  - `detect_changes(scope: "all")` van bao `risk_level: high` vi GitNexus map diff theo entry-point `MSTAssignment.jsx`; impact truoc khi sua cho symbol `MSTAssignment` van la `LOW` va scope thuc te cua slice chi quanh import/save extraction

- `cng-a4y` da hoan tat tach selector/grouping helper khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/displaySelectors.js` de gom `sortMSTRows`, `buildGroupedStages`, `buildAggregatedRowsByMST`, `buildDisplayList`, va `buildTimelineGroupsByMST`
  - `src/components/MSTAssignment.jsx` hien dung mot `groupedStages` selector duy nhat, khong con duplicate `groupedStages2`, va timeline/display list deu dung helper module moi
  - bo sung `tests/mstAssignment.displaySelectors.test.js` de khoa sorting, grouped stages, aggregated-by-MST rows, display-list switch, va timeline map
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/displaySelectors.js tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-pvx` da hoan tat tach bang du lieu/paging khoi `MSTAssignment`:
  - them `src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx` de gom summary bar, column visibility popover, data table, row action, va pagination shell
  - `src/components/MSTAssignment.jsx` hien chi giu orchestration callback/state va render panel moi + timeline panel nhu child thay vi block JSX inline >1000 dong
  - bo sung `tests/mstAssignmentDataTablePanel.test.jsx` de khoa column controls, badge row moi import, row actions, va paging/page-size callback
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignment.person-columns.test.jsx tests/mstAssignment.timeline.test.jsx tests/mstAssignment.pagination.test.jsx`
    - `pnpm exec vitest run tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignment.person-columns.test.jsx tests/mstAssignment.timeline.test.jsx tests/mstAssignment.pagination.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` van bao `risk_level: high` vi GitNexus gom diff theo file entry-point `MSTAssignment.jsx`, nhung impact truoc khi sua cho symbol `MSTAssignment` la `LOW` va scope thuc te chi tap trung quanh table-panel extraction

- `cng-sz6` da hoan tat tach form them MST khoi `MSTAssignment`:
  - them `src/components/mst-assignment/forms/MstAssignmentAddFormPanel.jsx` de rut block form them MST thanh panel presentational rieng
  - bo sung `tests/mstAssignmentAddFormPanel.test.jsx` de khoa wiring callback, assignee combobox labels, submit/cancel action, va error display
  - `src/components/MSTAssignment.jsx` hien chi giu callback orchestration (`handleDraftImportSelect`, `handleDraftExportSelect`, `handleCloseAddForm`) va render panel moi thay vi block JSX inline
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/forms/MstAssignmentAddFormPanel.jsx tests/mstAssignmentAddFormPanel.test.jsx tests/mstAssignment.person-columns.test.jsx tests/mstAssignment.timeline.test.jsx`
    - `pnpm exec vitest run tests/mstAssignmentAddFormPanel.test.jsx tests/mstAssignment.person-columns.test.jsx tests/mstAssignment.timeline.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` van bao `risk_level: high` vi GitNexus map diff theo file `MSTAssignment.jsx`, nhung scope thuc te chi la add-form extraction va regression tests lien quan da xanh

- `cng-u40` da hoan tat tach bo loc lich su thay doi khoi `MSTAssignment`:
  - them `src/components/mst-assignment/filters/MstAssignmentHistoryFilterPanel.jsx` de rut section history filter thanh panel presentational rieng
  - bo sung `tests/mstAssignmentHistoryFilterPanel.test.jsx` de khoa history summary, update filter callbacks, toolbar actions, va quick favorite action filter
  - `src/components/MSTAssignment.jsx` hien dung panel moi thay vi giu inline block UI cho history filter
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/filters/MstAssignmentHistoryFilterPanel.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignment.timeline.test.jsx`
    - `pnpm exec vitest run tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignment.timeline.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` van bao `risk_level: critical` vi worktree dang gom ca refactor chua commit cua `KPIAdjustments` va nhieu slice `MSTAssignment`

- `cng-c6v` da hoan tat tach bo loc nhan vien khoi `MSTAssignment`:
  - them `src/components/mst-assignment/filters/MstAssignmentStaffFilterPanel.jsx` de rut section bo loc nhan vien phu trach + quick favorites khoi entry-point
  - bo sung `tests/mstAssignmentStaffFilterPanel.test.jsx` de khoa nut save filter, quick favorite apply/remove, va wiring callback
  - `src/components/MSTAssignment.jsx` hien dung panel moi thay vi giu inline block UI cho staff filter
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/filters/MstAssignmentStaffFilterPanel.jsx tests/mstAssignmentStaffFilterPanel.test.jsx tests/mstAssignment.timeline.test.jsx`
    - `pnpm exec vitest run tests/mstAssignmentStaffFilterPanel.test.jsx tests/mstAssignment.timeline.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` van bao `risk_level: critical` vi worktree dang gom ca refactor chua commit cua `KPIAdjustments` va `MSTAssignment`

- `cng-b9t` da hoan tat timeline shell extraction cho `MSTAssignment`:
  - them `src/components/mst-assignment/timeline/MstAssignmentTimelinePanel.jsx` de tach khung tong hop timeline va dialog shell khoi entry-point
  - bo sung `tests/mstAssignmentTimelinePanel.test.jsx` de khoa trang thai nut tong hop, dialog render, va grouping display co ban
  - `src/components/MSTAssignment.jsx` giam con 2537 dong sau khi rut summary/dialog shell cua timeline
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/timeline/MstAssignmentTimelinePanel.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignment.timeline.test.jsx`
    - `pnpm exec vitest run tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignment.timeline.test.jsx --environment jsdom`

- `cng-ejo` da hoan tat shell decomposition cuoi cho `KPIAdjustments`:
  - them `src/components/kpi-adjustments/panels/KpiAdjustmentOverviewPanel.jsx` de tach card tong quan KPI +/- khoi file goc
  - bo sung `tests/kpiAdjustmentOverviewPanel.test.jsx` de khoa 4 metric tong hop va formatter wiring
  - `src/components/KPIAdjustments.jsx` giam con 564 dong sau khi rut xong overview panel
  - targeted verify da pass:
    - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/panels/KpiAdjustmentOverviewPanel.jsx tests/kpiAdjustmentOverviewPanel.test.jsx tests/kpiAdjustments.test.jsx`
    - `pnpm exec vitest run tests/kpiAdjustmentOverviewPanel.test.jsx tests/kpiAdjustments.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` giam xuong `risk_level: medium`, pham vi van tap trung quanh `KPIAdjustments`

- `cng-cpg` da hoan tat form workspace extraction cho `KPIAdjustments`:
  - them `src/components/kpi-adjustments/hooks/useKpiAdjustmentFormWorkspace.js` de gom declaration search/reference workspace, business lookup MST/cong ty, team-filtered staff options, guidance groups, va derived total/license state khoi file chinh
  - bo sung `tests/useKpiAdjustmentFormWorkspace.test.jsx` de khoa lookup append-reference va computed totals/team filtering
  - `src/components/KPIAdjustments.jsx` giam xuong 1021 dong sau khi rut block orchestration lon nhat cua form
  - targeted verify da pass:
    - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/hooks/useKpiAdjustmentFormWorkspace.js tests/useKpiAdjustmentFormWorkspace.test.jsx tests/kpiAdjustmentFormPanel.test.jsx tests/kpiAdjustments.test.jsx`
    - `pnpm exec vitest run tests/useKpiAdjustmentFormWorkspace.test.jsx tests/kpiAdjustmentFormPanel.test.jsx tests/kpiAdjustments.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` van bao `risk_level: high` vi tiep tuc cham entry-point `KPIAdjustments`, nhung affected process van chi xoay quanh flow cua chinh component nay

1. `cng-4zp` da hoan tat form/declaration panel decomposition cho `KPIAdjustments`:
   - them `src/components/kpi-adjustments/panels/KpiAdjustmentFormPanel.jsx` de rut card "Them diem KPI +/-", declaration workspace UI, va khu vuc tong hop diem khoi file chinh
   - bo sung `tests/kpiAdjustmentFormPanel.test.jsx` de khoa header actions, declaration workspace callback, edit summary, va history/reset flow
   - targeted verify da pass:
     - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/panels/KpiAdjustmentFormPanel.jsx tests/kpiAdjustmentFormPanel.test.jsx tests/kpiAdjustments.test.jsx`
     - `pnpm exec vitest run tests/kpiAdjustmentFormPanel.test.jsx tests/kpiAdjustments.test.jsx --environment jsdom`
   - `detect_changes(scope: "all")` bao `risk_level: high` vi van cham entry-point `KPIAdjustments`, nhung pham vi thay doi khop muc tieu panel extraction cua slice nay

2. `cng-e4b` da hoan tat dialog decomposition cho `KPIAdjustments`:
   - them `src/components/kpi-adjustments/panels/KpiAdjustmentDetailDialog.jsx`, `KpiAdjustmentGuidanceDialog.jsx`, va `KpiAdjustmentSettingsDialog.jsx`
   - `src/components/KPIAdjustments.jsx` giam con 1536 dong sau khi rut 3 dialog lon ra panel rieng
   - bo sung `tests/kpiAdjustmentDialogs.test.jsx` de khoa detail reject actions, guidance accordion/actions, va settings submit/reset flow
   - targeted verify da pass:
     - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/panels/KpiAdjustmentDetailDialog.jsx src/components/kpi-adjustments/panels/KpiAdjustmentGuidanceDialog.jsx src/components/kpi-adjustments/panels/KpiAdjustmentSettingsDialog.jsx tests/kpiAdjustmentDialogs.test.jsx tests/kpiAdjustments.test.jsx`
     - `pnpm exec vitest run tests/kpiAdjustmentDialogs.test.jsx tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/kpiAdjustments.model.test.js --environment jsdom`
   - `detect_changes(scope: "all")` bao `risk_level: high` vi cham entry-point `KPIAdjustments`, nhung changed scope van dung ky vong cho slice nay (`KPIAdjustments.jsx` + `task.md`)

3. `cng-4hs` da hoan tat list/filter decomposition cho `KPIAdjustments`:
   - them `src/components/kpi-adjustments/panels/KpiAdjustmentListPanel.jsx` de rut card "Danh sách điểm KPI +/-", bo loc, bang danh sach, va action buttons khoi file chinh
   - bo sung `tests/kpiAdjustmentListPanel.test.jsx` de khoa filter interactions va row action callbacks
   - targeted verify da pass:
     - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/panels/KpiAdjustmentListPanel.jsx tests/kpiAdjustmentListPanel.test.jsx tests/kpiAdjustments.test.jsx`
     - `pnpm exec vitest run tests/kpiAdjustmentListPanel.test.jsx tests/kpiAdjustments.test.jsx --environment jsdom`
   - `detect_changes(scope: "all")` van bao `risk_level: high` vi chinh entry-point `KPIAdjustments`, nhung pham vi van khop muc tieu refactor UI shell

4. `cng-oo6` da duoc implementation o muc snapshot/insight orchestration extraction cho `AiAssistant`:
   - them `src/components/ai-assistant/hooks/useAiAssistantInsightWorkspace.js` de gom snapshot fetch/cache, KPI summary generation, insight refresh/run/feedback, notify toggle, va snapshot history/detail loading khoi `src/components/AiAssistant.jsx`
   - `src/components/AiAssistant.jsx` giam tu 832 dong xuong 310 dong, hien chu yeu con constants + composition/wiring voi `useAiAssistantConfig`, `useAiConversation`, va hook moi
   - bo sung `tests/useAiAssistantInsightWorkspace.test.jsx` de khoa 3 flow chinh: hydrate insights/settings/history, summary tu cached snapshot, va feedback/notify/history-entry orchestration
   - targeted verify da pass:
     - `pnpm exec eslint src/components/AiAssistant.jsx src/components/ai-assistant/hooks/useAiAssistantInsightWorkspace.js tests/useAiAssistantInsightWorkspace.test.jsx tests/aiAssistant.config.test.jsx tests/aiAssistant.panels.test.jsx tests/useAiAssistantConfig.test.jsx`
     - `pnpm exec vitest run tests/useAiAssistantInsightWorkspace.test.jsx tests/aiAssistant.config.test.jsx tests/aiAssistant.panels.test.jsx tests/useAiAssistantConfig.test.jsx --environment jsdom`
   - `detect_changes(scope: "all")` hien tra ve `risk_level: medium` vi cham entry-point `AiAssistant`, nhung scope dung ky vong cua slice nay

5. `cng-0pm` da duoc implementation o muc hoan tat shell decomposition cho `RulesEditor`:
   - them `src/components/rules-editor/RulesGeneralInfoPanel.jsx` de tach khoi chon bo quy tac, metadata version, va form `name/description` khoi file goc
   - them `src/components/rules-editor/RulesApplyActionsPanel.jsx` de tach khu vuc `applyFrom/applyNow`, save/reset, import/export, va delete action khoi `RulesEditor`
   - import JSON hien dung `ref` ngay trong panel moi, khong con DOM lookup `document.getElementById(...)`
   - bo sung regression tests `tests/rulesGeneralInfoPanel.test.jsx` va `tests/rulesApplyActionsPanel.test.jsx`
   - targeted verify da pass:
     - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/RulesGeneralInfoPanel.jsx src/components/rules-editor/RulesApplyActionsPanel.jsx tests/rulesGeneralInfoPanel.test.jsx tests/rulesApplyActionsPanel.test.jsx tests/rulesEditor.test.jsx`
     - `pnpm exec vitest run tests/rulesGeneralInfoPanel.test.jsx tests/rulesApplyActionsPanel.test.jsx tests/rulesEditor.test.jsx tests/rulesEditor.controls.test.jsx tests/useRulesEditorWorkflow.test.jsx tests/rulesEditorHistoryPanel.test.jsx tests/rulesEditorSimulationPanel.test.jsx tests/useRulesTestWorkspace.test.jsx tests/rulesTestWorkspacePanel.test.jsx --environment jsdom`

5. `cng-42t` da duoc implementation o muc test-workspace extraction cho `RulesEditor`:
   - them `src/components/rules-editor/hooks/useRulesTestWorkspace.js` de tach declaration search/pick state, manual KPI scenario state, va derived KPI preview khoi file goc
   - them `src/components/rules-editor/RulesTestWorkspacePanel.jsx` de render hai khu vuc "Test nhanh 1 tờ khai đã import" va "Test nhập tay" thanh panel rieng
   - `src/components/RulesEditor.jsx` hien chi wiring `useRulesTestWorkspace` + `RulesTestWorkspacePanel`, giam them local state va JSX trung lap trong file goc
   - them `tests/useRulesTestWorkspace.test.jsx` va `tests/rulesTestWorkspacePanel.test.jsx` de khoa ca hook state lẫn panel interaction
   - targeted verify da pass:
     - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/RulesTestWorkspacePanel.jsx src/components/rules-editor/hooks/useRulesTestWorkspace.js tests/useRulesTestWorkspace.test.jsx tests/rulesTestWorkspacePanel.test.jsx tests/rulesEditor.test.jsx`
     - `pnpm exec vitest run tests/useRulesTestWorkspace.test.jsx tests/rulesTestWorkspacePanel.test.jsx tests/rulesEditor.test.jsx tests/useRulesEditorWorkflow.test.jsx tests/rulesEditorHistoryPanel.test.jsx tests/rulesEditorSimulationPanel.test.jsx --environment jsdom`

6. `cng-lte` da duoc implementation o muc workflow/orchestration extraction cho `RulesEditor`:
   - them `src/components/rules-editor/hooks/useRulesEditorWorkflow.js` de tach save/reset/default/delete/import-export, history refresh/restore, va simulation khoi `src/components/RulesEditor.jsx`
   - `src/components/RulesEditor.jsx` hien giu vai tro compose UI + wiring voi `useRulesConfigState` va `useRulesEditorWorkflow`, khong con giu block handler workflow trung lap
   - them `tests/useRulesEditorWorkflow.test.jsx` de khoa truc tiep 2 flow quan trong: simulation summary va history refresh/restore
   - targeted verify da pass:
     - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/hooks/useRulesEditorWorkflow.js tests/useRulesEditorWorkflow.test.jsx tests/rulesEditor.test.jsx`
     - `pnpm exec vitest run tests/useRulesEditorWorkflow.test.jsx tests/rulesEditor.test.jsx tests/rulesEditorHistoryPanel.test.jsx tests/rulesEditorSimulationPanel.test.jsx --environment jsdom`

5. Fact-check review da duoc ghi lai tai:
   - `docs/gemini-review-v1-factcheck-2026-03-25.md`
6. Backlog bead da duoc seed:
   - `cng-xyq` epic
   - `cng-xyq.6` security hardening baseline
   - `cng-xyq.3` React Error Boundary app/tab level
   - `cng-xyq.2` shared StaffCombobox extraction
   - `cng-xyq.1` checklist verification + `Checklist.md`
   - `cng-xyq.5` server-v4 rollout planning beyond reporting
   - `cng-xyq.4` wave-1 frontend decomposition planning
7. `Checklist.md` da duoc cap nhat voi trang thai xac minh hien tai:
   - da danh dau cac muc co bang chung code/test
   - da ghi ro cac muc chua thay, chua khop day du, hoac can E2E/runtime verification
   - cac diem can theo doi them: C/O runtime 500, cot AMA, cleanup toan repo, muc "di lam muon", va mapping tai khoan mac dinh dung theo danh sach nghiep vu
8. Draft rollout plan cho `server-v4` beyond reporting da duoc ghi lai tai:
   - `docs/server-v4-rollout-plan-2026-03-25.md`
   - bao gom:
     - inventory route `legacy` va `v4` can doi chieu
     - cac parity gap hien tai, dac biet quanh `auth` va `declarations`
     - thu tu rollout theo wave thay vi mount dong loat 8 module
     - verify gate va test suite nen chay cho moi wave
9. `cng-xyq.7` dang implementation wave-1 mount:
   - them `server/v4RolloutMount.js` de co dinh danh sach module wave-1 va helper chon module tu compiled `moduleCatalog`
   - doi legacy mount tu `reporting` don le sang `reporting + teams + mst-assignments + hq-agencies`
   - them `tests/v4RolloutMount.test.js` de khoa logic selection va missing-module warning path
10. `cng-wh8` da duoc mo cho wave-2 mount:
   - muc tieu tiep theo la mount `kpi-rules` va `kpi-adjustments` qua legacy server sau khi wave-1 da on dinh
   - can chay impact analysis truoc khi cham vao startup mount helper va verify lai toan bo matrix `reporting + wave-1 + wave-2`
11. `cng-wh8` da duoc implementation o muc code/test:
   - mo rong `server/v4RolloutMount.js` bang `WAVE2_V4_MODULE_IDS`, `LEGACY_V4_MODULE_IDS`, `selectV4Modules`, va `selectLegacyV4Modules`
   - legacy server startup mount hien chon tong hop `reporting + teams + mst-assignments + hq-agencies + kpi-rules + kpi-adjustments`
   - bo sung regression tests cho selector legacy-v4 tong hop va missing-module path cua wave-2
12. `cng-d0a` da duoc mo cho auth parity:
   - muc tieu tiep theo la dua cac endpoint auth con thieu ve `server-v4` truoc khi xu ly declarations shadow/cutover
   - can doi chieu lai 3 parity gap da note trong rollout plan va verify lai auth route matrix
13. `cng-d0a` da duoc implementation o muc code/test:
   - canonical `/api/v4/auth` da bo sung `POST /accounts/:username/password`, `DELETE /accounts/:username`, va `POST /password/change`
   - `AuthService` va `AuthController` da co canonical home cho 3 flow con thieu, thay vi chi ton tai o compat layer
   - auth regression tests da cover password reset, self-change password, delete account, boundary permission, va last-admin guard
14. `cng-0fs` da duoc mo cho declarations shadow:
   - day la domain blast radius cao nhat, can shadow parity + compat telemetry truoc write cutover
   - verify gate se tap trung vao ECUS preview/commit, alerts config/review, C/O discrepancy, va declaration history/edit
15. `cng-0fs` da duoc implementation o muc rollout status + test gate:
   - them `server-v4/src/app/declarationsShadowRollout.ts` de tong hop 4 declaration shadow groups: ECUS preview/commit, alerts config/review, C/O discrepancy, va declaration history/edit parity
   - `/api/v4/meta/rollout` hien bo sung `compatibility.declarationShadow` va them declaration-specific migration checks, de operator biet ro nhom nao dang xanh, nhom nao van con legacy compat hits
   - rollout tests da khoa pass-path khi khong co legacy hits va warn-path khi route migrated van bi goi qua compat layer
   - app-shell/legacy-compat fixtures da duoc lam ben vung hon, khong con phu thuoc vao file sqlite mac dinh ton tai trong worktree
16. `cng-2wn` da duoc implementation o muc declarations cutover policy:
   - them `server-v4/src/app/declarationsWriteCutover.ts` de tong hop readiness rieng cho declarations write cutover, tach biet shadow parity voi cutover readiness thuc su
   - `/api/v4/meta/rollout` hien bo sung `compatibility.declarationCutover` va migration check `declarations-write-cutover-policy`, dua tren guard mode, migrated compat hits, va declaration shadow gate health
   - readiness/stage `cutover-ready` khong con len xanh chi vi runtime da relational-store; declarations phai co `block-migrated` + zero migrated compat hits + shadow gate xanh moi duoc xem la ready
   - them regression test moi `tests/server-v4/declarationsWriteCutover.test.js` va cap nhat `v4RolloutStatus`/`appShell` expectations cho hold/ready/blocked transitions
17. `cng-7wv` da duoc implementation o muc runtime config wiring:
   - `server-v4/src/config/server-v4-config.ts` hien co field chinh thuc `importerCompatGuardMode` va validate hai mode `off` / `block-migrated`
   - `buildV4App` fallback sang runtime config khi caller khong truyen `options.importerCompat.guardMode`, nen block mode co the bat qua config thay vi patch tracker thu cong
   - `apps/api/src/startApiServer.js` forward top-level `importerCompatGuardMode` xuong compiled `server-v4`, dong bo voi env `KPI_API_IMPORTER_COMPAT_GUARD_MODE`
   - regression tests da khoa ca config env/apps-api path va route behavior path cho `off` vs `block-migrated`
18. `cng-xyq.4` da duoc implementation o muc decomposition planning:
   - them artifact goc `frontend-wave1-decomposition.md` tai project root de chot wave-1 backlog cho `MSTAssignment`, `KPIAdjustments`, `AiAssistant`, va `RulesEditor`
   - chot thu tu tach nho an toan theo huong `pure/presentational truoc, hooks/panel stateful sau`
   - xac dinh ro gap test hien tai: `RulesEditor` chua co test truc tiep, can dat baseline test truoc khi rut component
   - seed them 4 bead follow-up de backlog khong dung o muc tai lieu:
     - `cng-xyq.8` MSTAssignment helper + layout decomposition
     - `cng-xyq.9` KPIAdjustments pure calculation + form hook decomposition
     - `cng-xyq.10` AiAssistant snapshot/provider/history helper decomposition
     - `cng-xyq.11` RulesEditor baseline test + panel decomposition
19. `cng-xyq.8` da duoc implementation o muc helper extraction:
   - tach `HistoryDetails`, `StageTimelinePreview`, `StageTimelineGroups`, va `ColumnResizeHandle` ra khoi `src/components/MSTAssignment.jsx` thanh module rieng duoi `src/components/mst-assignment/`
   - `MSTAssignment.jsx` giam tu moc backlog 3170 dong xuong 2973 dong sau helper extraction
   - targeted verify da pass:
     - `pnpm exec vitest run tests/mstAssignment.timeline.test.jsx tests/mstAssignment.column-widths.test.jsx tests/mstAssignment.column-visibility.test.jsx tests/mstAssignment.pagination.test.jsx --environment jsdom`
     - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/timeline/HistoryDetails.jsx src/components/mst-assignment/timeline/StageTimelinePreview.jsx src/components/mst-assignment/timeline/StageTimelineGroups.jsx src/components/mst-assignment/table/ColumnResizeHandle.jsx`
   - tach them bead `cng-xyq.12` de xu ly phan con lai cua MSTAssignment state/layout hook ma khong lam bead helper extraction bi qua to
20. `cng-xyq.12` da duoc implementation o muc state/layout hook extraction:
   - them `src/components/mst-assignment/hooks/useMSTAssignmentColumnLayout.js` de gom `COLUMN_OPTIONS`, width persistence, visibility persistence, resize handlers, va `columnMenuOpen`
   - them `src/components/mst-assignment/hooks/useMSTAssignmentPageSize.js` de tach `pageSize` read/write helpers khoi `MSTAssignment.jsx`
   - `src/components/MSTAssignment.jsx` da chuyen sang dung 2 hook moi thay vi giu localStorage + resize state trong component chinh
   - bo sung `tests/mstAssignment.layout-hooks.test.jsx` de khoa hook moi, va doi test width/visibility/pagination sang import helper truc tiep tu module moi
   - add-form MST bo sung `ariaLabel`/`searchAriaLabel` cho 2 combobox nhap/xuat de giu gate `tests/e2e.admin-flows.test.jsx` xanh
   - targeted verify da pass:
     - `pnpm exec vitest run tests/mstAssignment.column-widths.test.jsx tests/mstAssignment.column-visibility.test.jsx tests/mstAssignment.pagination.test.jsx tests/mstAssignment.layout-hooks.test.jsx --environment jsdom`
     - `pnpm exec vitest run tests/mstAssignment.person-columns.test.jsx tests/e2e.admin-flows.test.jsx --environment jsdom`
     - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentColumnLayout.js src/components/mst-assignment/hooks/useMSTAssignmentPageSize.js tests/mstAssignment.column-widths.test.jsx tests/mstAssignment.column-visibility.test.jsx tests/mstAssignment.pagination.test.jsx tests/mstAssignment.layout-hooks.test.jsx`

## Next Suggested Slice

- Title: none
- Bead: none
- Status: queued-behind-active
- Follow-up backlog:
  - sau `cng-vtn`, tiep tuc chon 1 domain nho tiep theo trong `src/lib/store.js` truoc khi dong vao `storageClient.js`

## Verification

- Node tests:
  - `pnpm exec vitest run tests/passwordPolicy.test.js tests/securityHardening.test.js --environment node`
  - `pnpm exec vitest run tests/v4RolloutMount.test.js tests/server.monitor.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js tests/server-v4/postgresTeamsRoute.test.js tests/server-v4/postgresMstAssignmentsRoute.test.js tests/server-v4/postgresHqAgenciesRoute.test.js --environment node`
  - `pnpm exec vitest run tests/v4RolloutMount.test.js tests/server.monitor.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js tests/server-v4/postgresKpiRulesRoute.test.js tests/server-v4/postgresKpiAdjustmentsRoute.test.js --environment node`
  - `pnpm exec vitest run tests/server-v4/authRoutes.test.js tests/server-v4/legacyCompatRoutes.test.js tests/server-v4/appShell.test.js tests/server-v4/runtimeRoutes.test.js --environment node`
  - `pnpm exec vitest run tests/server-v4/v4RolloutStatus.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js tests/server-v4/postgresDeclarationsRoute.test.js --environment node`
  - `pnpm exec vitest run tests/server-v4/declarationsWriteCutover.test.js tests/server-v4/v4RolloutStatus.test.js tests/server-v4/appShell.test.js --environment node`
  - `pnpm exec vitest run tests/appsApiRuntimeConfig.test.js tests/apps/apiRuntimeConfig.test.js tests/appsApiStart.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js --environment node`
- Frontend/jsdom tests:
  - `pnpm exec vitest run tests/auth.test.jsx tests/accountManager.staff.test.jsx tests/automation.flows.test.js tests/e2e.admin-flows.test.jsx --environment jsdom`
  - `pnpm exec vitest run tests/runtimeErrorBoundary.test.jsx tests/appRoot.errorBoundary.test.jsx tests/kpiCalculator.errorBoundary.test.jsx tests/appShellFrame.test.jsx --environment jsdom`
  - `pnpm exec vitest run tests/staffCombobox.test.jsx tests/dataImporterAssignmentComboboxes.test.jsx tests/accountManager.staff.test.jsx tests/mstAssignment.person-columns.test.jsx`
- Targeted lint:
  - `pnpm exec eslint server/index.js server/v4RolloutMount.js tests/v4RolloutMount.test.js`
  - `pnpm exec eslint server/index.js server/securityHardening.js packages/domain/src/passwordPolicy.js src/auth/localAuth.js src/components/ChangePasswordDialog.jsx src/components/AccountManager.jsx tests/passwordPolicy.test.js tests/securityHardening.test.js tests/helpers/mockApi.js tests/helpers/mockApiState.js tests/automation.flows.test.js tests/e2e.admin-flows.test.jsx tests/playwright/account-management.spec.js`
  - `pnpm exec eslint src/main.jsx src/AppRoot.jsx src/components/errorBoundaries/RuntimeErrorBoundary.jsx src/components/KPICalculator.jsx tests/runtimeErrorBoundary.test.jsx tests/appRoot.errorBoundary.test.jsx tests/kpiCalculator.errorBoundary.test.jsx`
  - `pnpm exec eslint src/components/shared/StaffCombobox.jsx src/components/dataImporter/DataImporterAssignmentComboboxes.jsx src/components/AccountManager.jsx tests/accountManager.staff.test.jsx tests/staffCombobox.test.jsx`
  - `pnpm exec eslint server-v4/src/app/declarationsShadowRollout.ts server-v4/src/app/v4-rollout-status.ts tests/server-v4/v4RolloutStatus.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js`
  - `pnpm exec eslint server-v4/src/app/declarationsWriteCutover.ts server-v4/src/app/v4-rollout-status.ts tests/server-v4/declarationsWriteCutover.test.js tests/server-v4/v4RolloutStatus.test.js tests/server-v4/appShell.test.js`
  - `pnpm exec eslint apps/api/src/startApiServer.js server-v4/src/config/server-v4-config.ts server-v4/src/app/build-v4-app.ts tests/appsApiRuntimeConfig.test.js tests/appsApiStart.test.js tests/apps/apiRuntimeConfig.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js`
- GitNexus scope check:
  - `detect_changes(scope: "all")` -> `risk_level: low`
  - `detect_changes(scope: "all")` sau `cng-xyq.2` -> `risk_level: high` do diff cham 2 file lon (`AccountManager.jsx`, `MSTAssignment.jsx`), nhung 4 test muc tieu cua shared combobox/account/importer/mst deu pass
18. `cng-xyq.10` da xong o muc tach helper `AiAssistant`:
   - them `src/components/ai-assistant/snapshotCache.js`, `src/components/ai-assistant/providerConfig.js`, va `src/components/ai-assistant/historyStore.js`
   - `src/components/AiAssistant.jsx` gio chi con orchestration/state/render, khong con giu inline snapshot cache, provider draft/health helpers, va local history store
   - bo sung regression tests `tests/aiAssistant.snapshotCache.test.js`, `tests/aiAssistant.providerHelpers.test.js`, `tests/aiAssistant.historyStore.test.js`; `tests/aiAssistant.config.test.jsx` van pass nhu smoke test cho panel config
   - targeted verify da pass:
     - `pnpm exec vitest run tests/aiAssistant.config.test.jsx tests/aiAssistant.snapshotCache.test.js tests/aiAssistant.providerHelpers.test.js tests/aiAssistant.historyStore.test.js --environment jsdom`
     - `pnpm exec eslint src/components/AiAssistant.jsx src/components/ai-assistant/snapshotCache.js src/components/ai-assistant/providerConfig.js src/components/ai-assistant/historyStore.js tests/aiAssistant.config.test.jsx tests/aiAssistant.snapshotCache.test.js tests/aiAssistant.providerHelpers.test.js tests/aiAssistant.historyStore.test.js`
19. `cng-xyq.11` da xong o muc baseline test + tach panel `RulesEditor`:
   - them `src/components/rules-editor/RulesSimulationPanel.jsx` va `src/components/rules-editor/RulesHistoryPanel.jsx`, rut 2 block JSX lon khoi `src/components/RulesEditor.jsx`
   - bo sung regression tests `tests/rulesEditor.test.jsx`, `tests/rulesEditorSimulationPanel.test.jsx`, va `tests/rulesEditorHistoryPanel.test.jsx`
   - flow da duoc khoa bang test: mo phong KPI, refresh lich su, expand chi tiet, va khoi phuc phien ban lich su
   - targeted verify da pass:
     - `pnpm exec vitest run tests/rulesEditor.test.jsx tests/rulesEditorSimulationPanel.test.jsx tests/rulesEditorHistoryPanel.test.jsx --environment jsdom`
     - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/RulesSimulationPanel.jsx src/components/rules-editor/RulesHistoryPanel.jsx tests/rulesEditor.test.jsx tests/rulesEditorSimulationPanel.test.jsx tests/rulesEditorHistoryPanel.test.jsx`
20. `cng-xyq.13` da xong o muc tach control inline khoi `RulesEditor`:
    - them `src/components/rules-editor/controls/RuleNumberInput.jsx`, `TierEditor.jsx`, `CodeMultiSelect.jsx`, `LicenseCodeInput.jsx`, `AgencyInput.jsx`, `LicensePointTable.jsx`, va `AgencyExcludeEditor.jsx`
    - `src/components/RulesEditor.jsx` giam tiep tu 1625 dong xuong 1143 dong sau khi rut controls va input so dung chung
    - bo sung regression test moi `tests/rulesEditor.controls.test.jsx` de khoa chon/bo chon ma, uppercase code, them bac, them dong ma giay phep, va dai ly loai tru
    - targeted verify da pass:
      - `pnpm exec vitest run tests/rulesEditor.test.jsx tests/rulesEditorSimulationPanel.test.jsx tests/rulesEditorHistoryPanel.test.jsx tests/rulesEditor.controls.test.jsx --environment jsdom`
      - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/RulesSimulationPanel.jsx src/components/rules-editor/RulesHistoryPanel.jsx src/components/rules-editor/controls/RuleNumberInput.jsx src/components/rules-editor/controls/TierEditor.jsx src/components/rules-editor/controls/CodeMultiSelect.jsx src/components/rules-editor/controls/LicenseCodeInput.jsx src/components/rules-editor/controls/AgencyInput.jsx src/components/rules-editor/controls/LicensePointTable.jsx src/components/rules-editor/controls/AgencyExcludeEditor.jsx tests/rulesEditor.test.jsx tests/rulesEditorSimulationPanel.test.jsx tests/rulesEditorHistoryPanel.test.jsx tests/rulesEditor.controls.test.jsx`
21. `cng-jyz` da xong o muc tach config tab/orchestration khoi `RulesEditor`:
   - them `src/components/rules-editor/RulesConfigTabsPanel.jsx` de gom JSX cho 3 tab `groups/license/bonus`
   - them `src/components/rules-editor/hooks/useRulesConfigState.js` de tach derived state + handler `groups/license/agencies` khoi file chinh
   - `src/components/RulesEditor.jsx` hien chi wiring panel/hook moi, khong con giu inline block config tab va handler update lien quan
   - bo sung regression tests `tests/rulesEditorConfigTabsPanel.test.jsx` va `tests/useRulesConfigState.test.jsx`
   - targeted verify da pass:
     - `pnpm exec vitest run tests/useRulesConfigState.test.jsx tests/rulesEditorConfigTabsPanel.test.jsx tests/rulesEditor.test.jsx --environment jsdom`
     - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/RulesConfigTabsPanel.jsx src/components/rules-editor/hooks/useRulesConfigState.js tests/rulesEditorConfigTabsPanel.test.jsx tests/useRulesConfigState.test.jsx`

## Notes

- GitNexus impact/context dang bi lock file `.gitnexus/lbug` do session `gitnexus serve`; tam thoi da fallback sang caller grep de scope edit an toan.
- Working tree hien co thay doi chua commit cho `cng-xyq.7`; `cng-xyq.5` da duoc commit thanh rollout-plan artifact rieng.
- `package.json` da co script `gitnexus:serve` tu thay doi truoc do; phien nay bo sung them dependency `helmet` va `express-rate-limit`.
- `cng-9dx` chi dong bo tai lieu/notebook, khong thay doi runtime code.
- `cng-xyq.3` khong doi logic nghiep vu; chi tang guardrail de app shell va tung module co fallback ro rang khi render/runtime error xay ra.
- `cng-xyq.2` co working tree chua commit. Shared component moi da co test rieng; lint con 2 warning `react-refresh/only-export-components` do file export helper thuần.
- GitNexus `detect_changes(scope: "all" | "unstaged")` trong worktree nay dang tra `No changes detected` du `git status` van co diff local; can xem ket qua nay la khong du tin cay cho slice `cng-jyz`.
- `cng-xyq.5` draft plan hien de xuat thu tu rollout:
  - wave 0: rollout instrumentation
  - wave 1: `teams` + `mst-assignments` + `hq-agencies`
  - wave 2: `kpi-rules` + `kpi-adjustments`
  - wave 3: auth parity closure
  - wave 4-5: declarations shadow rollout va write cutover
- `cng-xyq.7` hien chi doi logic mount tren legacy server; khong doi `buildV4App` hay router internals ben trong `server-v4`.
- `cng-xyq.7` da hoan tat va dong bead; working tree hien chi chua commit thay doi wave-1 mount truoc khi bat dau wave-2.
- `cng-wh8` la bead tiep theo cho wave-2 mount `kpi-rules` + `kpi-adjustments`.
- `cng-wh8` da pass targeted lint + node verification cho startup mount helper, `server.monitor`, `appShell`, legacy compat, `postgresKpiRulesRoute`, va `postgresKpiAdjustmentsRoute`.
- `cng-wh8` da hoan tat va dong bead; wave-2 mount da duoc chot thanh commit rieng.
- `cng-d0a` la bead active tiep theo cho auth parity closure truoc declarations rollout.
- `cng-d0a` da hoan tat va dong bead; auth parity canonical da pass targeted lint + node verification.
- `cng-0fs` la bead tiep theo cho declarations shadow rollout va compat telemetry gate.
- `cng-0fs` da xong o muc code/test trong worktree hien tai va bead da duoc close qua WSL + `BEADS_DIR=/mnt/e/GPT/kpi_source_code_v4/.beads`.
- `compatibility.declarationShadow` hien group cac gate declarations theo 4 nhom nghiep vu; neu bat ky legacy compat route nao con co hit thi nhom lien quan se chuyen `warn`, giup operator triage truoc write cutover.
- `gitnexus_detect_changes(scope: "all")` tra ve `No changes detected` du `git status` van co diff; can kiem tra lai GitNexus/worktree awareness truoc luc dung no lam gate cho commit cua bead nay.
- Remaining write-cutover risk sau `cng-0fs`: legacy aliases declarations van con song va duoc mount trong compat layer; can co quyet dinh rieng cho block mode/cutover sequence truoc khi dong bead write-cutover.
- `cng-2wn` da xong o muc code/test va bead da duoc dong; rollout metadata gio tach rieng declaration shadow gate va declaration write-cutover policy, nen operator thay ro khi nao shadow xanh nhung cutover van phai hold vi guard mode/hit counter.
- `cng-7wv` da duoc hoan tat: env `KPI_API_IMPORTER_COMPAT_GUARD_MODE` trong `apps/api` gio di het duong xuong `server-v4` qua top-level runtime config, va `buildV4App` cung fallback ve config nay khi khong co override tracker rieng.
- bead ready tiep theo theo `bd ready` sau khi dong planning la `cng-xyq.8` cho MSTAssignment helper + layout decomposition; day la slice an toan nhat de mo dau wave-1 implementation.
- `frontend-wave1-decomposition.md` la artifact root-level chot danh sach module dich, thu tu tach nho, va test gate cho 4 frontend fat component lon nhat.
- `cng-xyq.4` da xong o muc planning/backlog; 4 child bead moi (`cng-xyq.8` -> `cng-xyq.11`) da duoc tao de chuyen ngay sang implementation slices nho.
- `cng-xyq.8` da xong o muc tach helper UI; phan state/layout hook cua MSTAssignment da duoc tach thanh bead rieng `cng-xyq.12` de giu moi bead gon va de verify.
- `cng-xyq.12` da xong o muc tach hook state/layout cho `MSTAssignment`.
- `cng-xyq.9` da xong o muc tach pure model + form/filter hooks cho `KPIAdjustments`: them `src/components/kpi-adjustments/model/*`, `src/components/kpi-adjustments/hooks/*`, rut logic trung lap khoi file chinh, va bo sung `tests/kpiAdjustments.model.test.js` + `tests/kpiAdjustments.hooks.test.jsx`.
- targeted verify cho `cng-xyq.9` da pass:
  - `pnpm exec vitest run tests/kpiAdjustments.test.jsx tests/kpiAdjustments.model.test.js tests/kpiAdjustments.hooks.test.jsx --environment jsdom`
  - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/model/businessDirectory.js src/components/kpi-adjustments/model/calculationInfo.js src/components/kpi-adjustments/model/guidanceGroups.js src/components/kpi-adjustments/model/settingsDraft.js src/components/kpi-adjustments/hooks/useKpiAdjustmentForm.js src/components/kpi-adjustments/hooks/useKpiAdjustmentFilters.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.model.test.js tests/kpiAdjustments.hooks.test.jsx`
- `cng-xyq.10` la slice wave-1 hop ly nhat tiep theo de tach snapshot/provider/history helper khoi `AiAssistant`.
- `cng-xyq.10` da hoan tat o muc helper extraction cho `AiAssistant`; buoc tiep theo trong wave-1 la `cng-xyq.11` de dat baseline test va tach panel khoi `RulesEditor`.
- `cng-xyq.11` da hoan tat o muc panel decomposition cho `RulesEditor`; phan con lai hop ly nhat neu tiep tuc wave-1 la tach cac control/editor nho va co the seed them bead rieng cho RulesEditor slice tiep theo.
- `cng-xyq.13` da hoan tat; `RulesEditor` hien da tach xong panel + control co san, phan con lai neu muon giam them coupling se la config-tab/orchestration layer, nhung wave-1 backlog con bead pending hop ly hon la `AiAssistant` slice B.
- `cng-xyq.14` da hoan tat; `AiAssistant` hien da tach panel `config/history/chat`, `AiAssistantStatusSidebar`, va hook `useAiAssistantConfig` / `useAiConversation` ra khoi `src/components/AiAssistant.jsx`, trong khi file goc giu lai orchestration snapshot/insight/history flow.
- verify `cng-xyq.14`:
  - `pnpm exec vitest run tests/aiAssistant.config.test.jsx tests/aiAssistant.panels.test.jsx tests/useAiConversation.test.jsx tests/useAiAssistantConfig.test.jsx --environment jsdom`
  - `pnpm exec eslint src/components/AiAssistant.jsx src/components/ai-assistant/hooks/useAiConversation.js src/components/ai-assistant/hooks/useAiAssistantConfig.js src/components/ai-assistant/panels/AiAssistantChatPanel.jsx src/components/ai-assistant/panels/AiAssistantHistoryPanel.jsx src/components/ai-assistant/panels/AiAssistantStatusSidebar.jsx src/components/ai-assistant/panels/AiAssistantConfigPanel.jsx tests/aiAssistant.panels.test.jsx tests/useAiConversation.test.jsx tests/useAiAssistantConfig.test.jsx`
- epic `cng-xyq` da du dieu kien dong: tat ca child task rollout/server-v4, security hardening, checklist verification, va 4 slice refactor frontend wave-1 deu da closed.
- `cng-jyz` da duoc mo va claim cho wave-2 `RulesEditor`; slice config tabs da xong truoc do, va `cng-lte` vua hoan tat phan workflow save/restore/simulation orchestration tiep theo.
- `gitnexus_detect_changes(scope: "all")` van tra `No changes detected` ngay ca sau helper extraction, nen tiep tuc coi day la van de worktree-awareness cua GitNexus; gate thuc te van dua tren `git status`, lint, va test muc tieu.
- `tests/server.monitor.test.js` van in stderr khi `dist/server-v4/index.js` khong co trong vitest runtime, nhung suite van pass vi startup path fallback dung nhu hien trang.
- GitNexus `detect_changes` da hoat dong dung tro lai trong worktree nay sau khi xoa index cu trung ten cua repo goc `E:\GPT\kpi_source_code_v4`; root cause la registry co 2 entry cung ten `kpi_source_code_v4`.
- `cng-7z0.32` da hoan tat audit accessibility cho `Import Data`, `Gán MST`, va `Điểm KPI +/- Thêm`:
  - them smoke audit `tests/playwright/accessibility-admin.spec.js` dung `axe-core` de quet 3 tab admin runtime
  - fix accessible name cho date/select controls trong `DataImporter*`, bo sung keyboard focus cho vung bang cuon ngang cua `DataImporter` va `MSTAssignment`, va tang contrast cho toolbar/badge/button text trong workflow import
  - targeted verify da pass:
    - `pnpm exec eslint src/components/dataImporter/DataImporterMonitoringPanel.jsx src/components/dataImporter/DataImporterQueryFilterControls.jsx src/components/dataImporter/DataImporterTableResults.jsx src/components/dataImporter/DataImporterSyncPreviewPanel.jsx src/components/dataImporter/DataImporterCoCodeConfigPanel.jsx src/components/dataImporter/DataImporterGridToolbarControls.jsx src/components/dataImporter/DataImporterListControlsPanel.jsx src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx tests/playwright/accessibility-admin.spec.js`
    - `pnpm run build`
    - `pnpm exec playwright test tests/playwright/accessibility-admin.spec.js --config=playwright.config.mjs --workers=1`
- `cng-7z0.33` da hoan tat:
  - `tests/playwright/sync-flow.spec.js` gio co them regression runtime cho bo loc MST + khoang ngay va quick-search tren bang preview sau sync preview
  - targeted verify da pass:
    - `pnpm exec eslint tests/playwright/sync-flow.spec.js`
    - `pnpm exec playwright test tests/playwright/sync-flow.spec.js --config=playwright.config.mjs --workers=1`
- `cng-2k4.22 / slice G` da xong o muc cleanup production export hygiene:
  - xoa 4 helper adjustment summary da chet trong `server/reportExport.js` va bo import `createAdjustmentTotals` khong con dung den
  - GitNexus impact truoc khi sua cho 4 helper deu `LOW`, `impactedCount: 0`; `detect_changes` van over-report `critical` do file-level process mapping, nhung diff tay xac nhan chi cham dead-code cleanup + `task.md`
  - targeted verify da pass:
    - `pnpm exec eslint server/reportExport.js`
    - `pnpm exec vitest run tests/server.reportWatermark.test.js tests/reportExportPayloads.test.js --environment node`
- `cng-2k4.22 / slice H` da xong o muc react-refresh hygiene:
  - tach helper schedule draft sang `src/components/reporting/reportingScheduleDraft.js` va helper staff roster sang `src/components/shared/staffComboboxOptions.js`
  - cap nhat caller `useReportViewerActions`, `AccountManager`, `useMSTAssignmentBootstrapWorkspace`, va test imports de giu nguyen contract
  - targeted verify da pass:
    - `pnpm exec eslint src/components/reporting/ReportingPanels.jsx src/components/reporting/reportingScheduleDraft.js src/components/reporting/useReportViewerActions.js src/components/shared/StaffCombobox.jsx src/components/shared/staffComboboxOptions.js src/components/AccountManager.jsx src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js tests/reportingPanels.test.jsx tests/reportingScheduleDraft.test.js tests/staffCombobox.test.jsx tests/staffComboboxOptions.test.js tests/accountManager.staff.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx`
    - `pnpm exec vitest run tests/reportingPanels.test.jsx tests/reportingScheduleDraft.test.js tests/staffCombobox.test.jsx tests/staffComboboxOptions.test.js tests/accountManager.staff.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx --environment jsdom`
- `cng-2k4.22 / slice I` da xong o muc report shell regression hardening:
  - them browser regression trong `tests/playwright/lazy-tab-shell.spec.js` de khoa fallback focus khi workflow guide mo `Báo cáo KPI` luc `ReportCenterPanel` chunk con dang treo
  - them browser regression trong `tests/playwright/report-viewer.spec.js` de khoa handoff focus tu action `Tới khu export`
  - them `tests/kpiCalculator.navigation.test.jsx` de khoa loading status va fallback focus cua `KPICalculator` o jsdom contract level
  - targeted verify da pass:
    - `pnpm exec eslint tests/playwright/lazy-tab-shell.spec.js tests/playwright/report-viewer.spec.js`
    - `pnpm exec playwright test tests/playwright/lazy-tab-shell.spec.js tests/playwright/report-viewer.spec.js --config=playwright.config.mjs --workers=1`
    - `pnpm exec eslint tests/kpiCalculator.navigation.test.jsx tests/kpiCalculator.errorBoundary.test.jsx`
    - `pnpm exec vitest run tests/kpiCalculator.navigation.test.jsx tests/kpiCalculator.errorBoundary.test.jsx --environment jsdom`

## Previous Completed Slice

- `cng-4fo` — Fact-check Gemini review V1 va seed backlog follow-up
- `cng-bik` — Bo sung test cho canh bao disk error trong healthcheck
### Checkpoint: spec ecus-sync-declaration-write-fix / task 1 exploratory reproduction

- Done: added `tests/server-v4/declarationsImportSuffixMerge.test.ts`; each test uses a copied `data/storage.sqlite` in a unique temp directory and changes only that copy. Production code remains unchanged.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => A PASS; B and C FAIL as expected on the unfixed baseline.
- Risk: baseline preserves `so_tk_full = 108655415630` / `so_tk_suffix = 0` when suffix 2 arrives later; test intentionally remains red until the scoped fix.
- Decision: counterexample confirms `mergeDeclarationRows` skips suffix fields; do not alter the test or production code in this task.
- Next: task 2 may add observation-first preservation coverage; task 3 applies the monotonic-max suffix fix.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 2 preservation baseline

- Done: added observation-first preservation coverage in `tests/server-v4/declarationsImportSuffixMerge.test.ts`: scenario A, generated single-version imports, reviewed business-field lock, MST include/exclude filtering, and generated formatted-versus-digits canonical-key checks. Production code remains unchanged.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => 5 preservation tests PASS; the two task-1 reproduction assertions B/C FAIL as expected on the unfixed baseline. PBT task status recorded as passed.
- Risk: the suite is intentionally red until task 3 fixes monotonic suffix selection; observed MST baseline reports `fetched: 2` for two source rows even when one is filtered.
- Decision: retain expected B/C failures as bug evidence and preserve all observed non-bug outputs for post-fix regression verification.
- Next: task 3 only — apply the scoped monotonic-max/canonical-suffix production fix, then rerun this unchanged suite.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 3.1 suffix monotonic-max

- Done: changed only `server-v4/src/modules/declarations/declarationsImportService.ts` production logic: added digit-based `suffixDigit`/`digitsSuffix`, deferred `so_tk_full`/`so_tk_suffix`/`declaration_no_raw` in the normal merge loop, and conditionally promotes them only when the incoming suffix is greater. The reviewed P2 branch and `mapImportedDeclaration` remain untouched.
- Verify: fixed-code `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => 6 pass, 1 fail: scenario C has a now-stale expected summary (`updated: 1, skipped: 1`) after the correct suffix promotion adds an update. Preservation PBT cases passed; task-2 PBT status recorded passed. Baseline after temporarily stashing only the changed source => 5 pass, B/C fail as original counterexamples.
- Risk: the unchanged scenario-C summary expectation must be reconciled during the dedicated verification/test slice; no test was edited in task 3.1. Review-lock P2 and raw-digit mapping P3 are explicitly deferred.
- Decision: retain the production-only task-3.1 scope and the test evidence; do not mask the changed summary with an assertion update in this slice.
- Next: orchestrator should schedule the verification/test assertion reconciliation, then task 3.2 (reviewed P2) and task 3.3 (mapImportedDeclaration digits) as separate slices.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 3.2 reviewed P2

- Done: reviewed records now keep the business/review lock but promote identity-version fields through the task-3.1 monotonic suffix helper. `buildImportPlan` commits a locked merge only when that helper made a change; unchanged reviewed rows still increment `reviewLocked`. Added the minimal reviewed-suffix regression coverage.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node -t "reviewed"` => 2 pass. Full unchanged suite => 7 pass, 1 known failure: scenario C expects the pre-fix `{ updated: 1, skipped: 1 }` summary although the task-3.1 suffix promotion adds a second update; preservation PBT cases pass and status is recorded passed.
- Risk: no source or test changes address the known scenario-C summary assertion; that belongs to the dedicated verification/test reconciliation, not P2. Task-1 B/C counterexample and task-3.1 evidence remain intact.
- Decision: retain the review-lock for all business fields and review metadata, while permitting only identity-version promotion plus its existing raw identity metadata.
- Next: task 3.3 must adjust only `mapImportedDeclaration` suffix extraction; then the verification slice can reconcile the scenario-C assertion and run the full declaration suite.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 3.3 raw-digit suffix mapping

- Done: changed only `mapImportedDeclaration` in `server-v4/src/modules/declarations/declarationsImportService.ts` so `so_tk_suffix` comes from `digitsSuffix(soTkRaw)`. The existing server-v4 `normalizeDeclarationNumber` remains the canonical 11-digit `so_tk`; `so_tk_full` still preserves the original raw value. Added one focused formatted-first-import regression assertion in `tests/server-v4/declarationsImportSuffixMerge.test.ts`.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node -t "derives the suffix from digits"` => 1 pass, 0 fail.
- Risk: the task-3.1 scenario-C summary assertion remains intentionally stale (`updated: 1, skipped: 1`) and is preserved for task 4 reconciliation; it was not edited in this slice.
- Decision: reuse the existing digit helper rather than alter either normalization function or any merge behavior.
- Next: task 4 should reconcile the known scenario-C summary expectation and run the full declaration validation suite.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.1 reproduction verification

- Done: reconciled only Scenario C’s stale summary expectation in `tests/server-v4/declarationsImportSuffixMerge.test.ts`. In the second batch, suffix `0` updates `num_items`, then suffix `2` promotes `so_tk_full`/`so_tk_suffix`; both are intentional updates.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => PASS (9), FAIL (0). Scenario C summary is exactly `{ fetched: 2, imported: 0, updated: 2, skipped: 0, reviewLocked: 0 }`; Scenarios A/B/C all pass, and the stored record remains one row with `so_tk_full = 108655415632`, `so_tk_suffix = "2"`.
- Risk: GitNexus local CLI index is unavailable for this workspace (it only listed unrelated repositories); this slice edited no production symbol, only the already-scoped test expectation and notebook checkpoint.
- Decision: retain the post-fix two-update semantic rather than the pre-fix skipped-row summary.
- Next: task 4.2 verification of preservation tests; do not add unrelated tests in this verification lane.
### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.2 preservation verification

- Done: reran the unchanged declaration suffix-merge coverage; no production or test source was changed.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => PASS (9), FAIL (0). Preservation coverage remains green: scenario A, formatted first import, generated single-version records, reviewed business lock, reviewed identity promotion, MST include/exclude, and generated canonical-key equivalence.
- Risk: no regression observed against the task-2 baseline (five original preservation checks passed); reviewed identity promotion is an intentional P2 behavior added after that baseline.
- Decision: no test correction was needed; retain the established post-fix semantics and coverage unchanged. PBT status recorded as passed.
- Next: task 4.3 unit-level suffix/reviewed coverage, if scheduled.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.3 unit suffix and reviewed-P2 coverage

- Done: added `tests/server-v4/declarationSuffixHelpers.test.ts` with direct coverage for digit-only suffix extraction from formatted, short, canonical-11, and defensive multi-digit inputs; strictly-greater monotonic promotion; and reviewed-record P2 promotion with business/review fields preserved. Exported the already-implemented internal helper/merge symbols solely for this focused unit test; runtime behavior is unchanged.
- Verify: `rtk vitest run tests/server-v4/declarationSuffixHelpers.test.ts --environment node` => PASS (3), FAIL (0).
- Risk: PBT status: not run / not applicable — task 4.3 is the specified unit-test task; existing property coverage remains in `declarationsImportSuffixMerge.test.ts` and is not changed here.
- Decision: retain numeric comparison so the defensive multi-digit suffix `10` correctly outranks `2`, while equal/lower suffixes leave the stored identity unchanged.
- Next: task 4.4 property-based preservation/cross-source verification, if scheduled.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.4 preservation and cross-source PBT

- Done: added generated version-order assertions for argmax suffix plus business-field preservation; added generated greatest-suffix-first preservation coverage; expanded canonical-key coverage to explicit Excel-formatted versus ECUS-digit inputs in both source orders.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => PASS (9), FAIL (2). Cross-source key PBT passes. Both new version PBTs fail after one generated case and shrink to `base11="10000000000"`, `branch="HN"`, suffixes `[0,1]`.
- Risk: PBT status: FAILED. The failure is reproducible for both arbitrary-order argmax and greatest-suffix-first preservation properties; no production source was changed. `update_pbt_status` was attempted but rejects task 4.4 because it is not registered as a PBT task.
- Decision: retain the failing PBTs and exact counterexample for the next triage slice; do not weaken the assertions or modify production code in task 4.4.
- Next: triage the `[0,1]` failure to decide whether the PBT expectation or declaration merge behavior is incorrect, then rerun this focused suite.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.4 PBT triage

- Done: diagnosed the valid counterexample `base11="10000000000"`, `branch="HN"`, suffixes `[0,1]`. `mapImportedDeclaration` retains canonical `so_tk="10000000000"`, key `10000000000_HN`, and full versions `100000000000`/`100000000001`; `mergeDeclarationRows` correctly promotes suffix `0→1`. The defect was that its normal field loop then replaced existing `licenseCodes`/source arrays and `fillNumericIfPresent` replaced the existing `licenses` KPI count. `commitImportedDeclarations` applies the same-key insert then update correctly, and canonical read returns the merged record; persistence was not the cause. Updated the merge to fill license arrays/count only when blank, preserving assigned business fields, and strengthened the existing PBT assertions for source codes and numeric license count.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => PASS (11), FAIL (0). The generated argmax, greatest-suffix-first preservation, and cross-source PBTs are green. `update_pbt_status` was attempted for task 4.4 on both failure and pass but the tracker rejects it because task 4.4 is not registered as a PBT task.
- Risk: this intentionally prevents later ECUS versions from overwriting nonblank license/KPI assignments; blank legacy values may still be populated from incoming data. No `co_count` or branch-column files were touched.
- Decision: the generator is valid under the documented VNACCS 11-digit base plus one suffix rule; the failure exposed a production merge defect, so the generator remains unchanged.
- Next: continue only with the separately scheduled task 4.5 integration or post-fix scope validation; no commit or push was performed.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.5 copied-SQLite integration

- Done: executed only the focused declaration suffix integration suite. Each case copies `data/storage.sqlite` into a unique temporary directory, clears and writes only that copy; no production SQLite file, `co_count`, or branch-column source was modified.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => PASS (11), FAIL (0). Covered A (2→0 preserves suffix 2), B (0 then 2), C (same-batch 0/2), reviewed P2 identity promotion with business/review lock, and Excel-formatted ↔ ECUS-digit cross-source dedup in both orders; each asserted a single canonical-key record where applicable.
- Risk: the PBT status update API rejects task 4.4 as not registered as a PBT task, despite its generated assertions running green in this target suite; existing passing result is recorded here.
- Decision: task 4.5 integration is complete; retain the focused copied-DB harness and do not expand into post-fix build/scope tasks.
- Next: orchestrator may schedule task 5 scope/build validation or task 6 declarations regression checkpoint; no commit or push was performed.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 5 post-fix build and scope check

- Done: completed the approved static-inventory substitute for unavailable GitNexus. The scoped production diff is only `server-v4/src/modules/declarations/declarationsImportService.ts`; the scoped untracked tests are `tests/server-v4/declarationsImportSuffixMerge.test.ts` and `tests/server-v4/declarationSuffixHelpers.test.ts`. No `co_count` or branch-column source was changed.
- Verify: `rtk pnpm run build:server-v4` => PASS (TypeScript build plus 6 JS companions copied). `rtk git diff --check` => PASS. Static direct-reference inventory: `mergeDeclarationRows` is called only by `buildImportPlan` (plus the focused unit test); `mapImportedDeclaration` is used only by `buildImportPlan` and `getEcusTouchedKeys`. Both signatures are unchanged, so d=1 callers require no migration.
- Risk: the worktree contains pre-existing unrelated modified/untracked files (`.kiro/specs/ecus-sync-redesign/tasks.md`, `data/storage.sqlite`, `docs/open-backlog.md`, ECUS property tests, and log output); they were neither altered nor included in this task’s scope result.
- Decision: task 5 is complete using the approved static inventory; retain the existing suffix-fix production file and two focused test files as the declared scope. No commit, push, `co_count`, or branch changes were performed.
- Next: orchestrator may schedule task 6’s full declarations checkpoint; do not run it as part of this slice.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 6 full declarations suite

- Done: ran only the required full related declarations regression checkpoint; no production or test source was changed.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts tests/server-v4/declarationsStore.test.js tests/server-v4/sqliteDeclarationsStore.test.js --environment node` => PASS (14), FAIL (0).
- Risk: no regression was observed in the declarations store or SQLite declarations store coverage; the suite includes the suffix merge property coverage.
- Decision: task 6 checkpoint is green; no baseline/stash diagnostic was needed and no commit/push was performed.
- Next: task 7 tracking reconciliation remains outside this task’s scope.

### Checkpoint: runtime UI test handoff

- Done: verified existing backend v4 (`apps/api/src/cli.js`, PID 2212) listens on 5000 and existing Vite (`node_modules/vite/bin/vite.js`, PID 17356) listens on 5173; neither process was stopped or replaced.
- Verify: `GET http://127.0.0.1:5000/api/v4/health` = 200; `GET http://127.0.0.1:5173/` = 200; `GET http://127.0.0.1:5173/api/v4/health` = 200 and returns `version: v4-scaffold` via the configured proxy target `localhost:5000`.
- Risk: v4 health reports rollout readiness `degraded` (compatibility-verification state), but service and proxy are available for UI testing.
- Decision: retain the healthy existing processes and use `http://localhost:5173/` for browser UI testing; no source/config changes made.
- Next: user may test UI; leave the existing backend/frontend processes running until explicitly asked to stop them.
### Checkpoint: v4-production-write-cutover / Fast Task planning complete

- Done: Đã tạo đặc tả thực thi `.kiro/specs/v4-production-write-cutover/tasks.md`; kế hoạch phân biệt CODE với OPERATOR, bao phủ baseline worktree/commit scoped (cấm push), evidence audit, provisioning, data migration, staged routing, declaration guard, final no-fallback và retirement.
- Verify: Đã đối chiếu requirements/design; 13 Correctness Properties đều có PBT task riêng, mỗi leaf task có requirements, verification, risk, dependency/gate, và Task Dependency Graph JSON có wave liên tiếp.
- Risk: PostgreSQL target details, secret references, quyền operator, migration/backfill và promotion vẫn là external gates; không có giả định target production hoặc evidence lịch sử là đủ.
- Decision: Không triển khai code, không tạo commit và không push trong pha lập kế hoạch; giữ Active Slice hiện tại `cng-sr1.6` không đổi.
- Next: Mở `tasks.md`, chọn "Start task" từ wave 0 sau khi release owner xác nhận phạm vi và operator cung cấp target details đã redaction.

### Checkpoint: v4-production-write-cutover task 1.1 / blocked before implementation

- Done: read `.kiro/specs/v4-production-write-cutover/.config.kiro`, requirements, design, and task 1.1 definition; confirmed this is a feature spec.
- Verify: GitNexus MCP availability check found no GitNexus tool exposed in this session; installed Kiro Powers list is empty.
- Risk: the required upstream impact analysis and blast-radius table cannot be produced before introducing control-plane contracts.
- Decision: no source, test, operator, provisioning, commit, or push action was performed; no substitute analysis was used.
- Next: obtain explicit authorization to use an alternative impact-analysis method, or provide GitNexus MCP access, then rerun the pre-edit gate for task 1.1.

## Slice — v4-production-write-cutover Task 2.1 (PostgreSQL readiness + fail-closed provisioning evidence)

- Active Slice: `v4-production-write-cutover` Task 2.1 **[CODE]** — mo rong apps/api config + startup/readiness cho PostgreSQL config identity redaction + provisioning evidence fail-closed.
- Static blast-radius (GitNexus off; user-approved static inventory):
  - `resolveApiRuntimeConfig` (apiRuntimeConfig.js) — d=1: `startApiServer` (cung file), tests `appsApiRuntimeConfig.test.js`, `apps/apiRuntimeConfig.test.js`. Change additive (them field), khong doi chu ky.
  - `resolveApiProjectRoot` — d=1: `startApiServer.js`, tests. Khong cham.
  - `startApiServer` — d=1: `apps/api/src/cli.js`, tests `appsApiStart.test.js`. Return object them field `provisioningEvidence` (additive), `buildOptions` khong doi (giu nguyen assert exact cua test cu). Risk: LOW.
  - Module moi `apps/api/src/postgresReadiness.js` — 0 upstream (moi tao).
- Done: them `apps/api/src/postgresReadiness.js` (redaction contract mirror cua cutoverControlPlane.ts: fingerprint/redactSecret/redactEndpoint/assertRedactedPayload + evaluatePostgresReadiness/assertPostgresReady, fail-closed); mo rong `apiRuntimeConfig.js` parse `KPI_API_POSTGRES_SECRET_REF/SECRET_VERSION/RESOURCE_ID/TLS_MODE` (redacted config identity, khong giu raw URL); wire startup readiness gate opt-in vao `startApiServer.js` (`requirePostgresReadiness`/`KPI_API_POSTGRES_READINESS_REQUIRED`), expose `runtime.provisioningEvidence`, fail-closed khi postgres mode + probe chua `ready`; test `tests/appsApiPostgresReadiness.test.js`.
- Verify: `pnpm exec vitest run tests/appsApiPostgresReadiness.test.js tests/appsApiRuntimeConfig.test.js tests/appsApiStart.test.js tests/appsApiStartServer.test.js tests/apps/apiRuntimeConfig.test.js --environment node` → 5 files / 34 tests passed; `pnpm typecheck:server-v4` → 0 error; `eslint` tren 4 file cham → 0 error.
- Risk: readiness enforcement la opt-in nen default sqlite-dual-write path va harness cu khong bi anh huong; connectivity/least-privilege la injected probe (khong ket noi PostgreSQL that, khong doc secret plaintext). Real connectivity/least-privilege probe (dung `pg`) va evidence ledger persistence van thuoc pham vi operator/other tasks.
- Decision: tai su dung redaction contract bang cach re-state trong JS runtime (apps/api chi import compiled dist server-v4, khong import .ts luc runtime) de evidence byte-compatible voi ledger; khong sua contract TS.
- Next: Task 2.2 (schema manifest/migration evidence quanh migrationEngine.ts) va Task 2.3 (V3 isolation collector) van la CODE tasks tiep theo; connectivity/least-privilege probe that + ledger wiring cho startup evidence la follow-up.

- Da reconcile tiep ngay 2026-05-13 sau khi hoan tat Task 3.3 cua spec `v4-production-write-cutover` (reconciliation reporter). Da them module thuan `server-v4/src/migration/reconciliationReporter.ts` (539 dong) so sanh source (SQLite snapshot) vs destination (Postgres) theo dataset/partition: row count, missing/extra/duplicate keys, canonical business-field mismatch va checksum theo partition; discrepancy luu redacted (chi key fingerprint / field name / value fingerprint / counts), tao report moi moi lan chay (runId nonce) va health outcome (`ready` neu sach, `blocked` neu co mismatch); clean run phat `reconciliation` evidence moi qua AuditEvidenceStore. Test di kem `tests/server-v4/reconciliationReporter.test.js` (18 case: clean, missing, extra, duplicate src/dest, field mismatch canonical, redaction, partition checksum, dest-column mapping, fail-closed plan binding, fresh-report-per-run). Verify: `typecheck:server-v4` xanh + vitest 18/18 pass. Blast-radius static: module additive (0 d=1 broken); tai su dung `DataMigrationManifest`/`ManifestDataset` (3.1) va redaction/evidence contracts (`cutoverControlPlane.ts`); KHONG doi signature `productionBackfillRunner.ts` (3.2). Chua commit/push. Next: Task 3.4/3.5 (PBT manifest scope + reconciliation Property 5).

## Active Slice — v4-production-write-cutover Task 4.4 (PBT Property 6)

- Slice: 1 bead = Task 4.4 `[CODE — PBT]` Property 6 "Dual-write journal đầy đủ theo request" (spec `v4-production-write-cutover`).
- Done: Them test-only additive `tests/server-v4/dualWriteJournalCompleteness.property.test.js` (fast-check ^4.8.0, 200 iterations/property, 3 properties). Fake in-memory writers + injected clock, KHONG DB that. Kiem: journal day du truong + outcome dung theo (primary,shadow) + dedup replay khong goi lai writer/khong nhan doi queue + counters khop chuoi request + khong lo raw payload (whitelist field guard). Source `dualWriteCoordinator.ts` KHONG doi (surgical, 0 d=1 broken).
- Verify: `rtk vitest run tests/server-v4/dualWriteJournalCompleteness.property.test.js` => 3 passed; `pnpm exec vitest run ... --reporter verbose` => 3 passed (200 runs/property); `rtk run pnpm run typecheck:server-v4` => exit 0.
- Marked `[x] 4.4` trong `.kiro/specs/v4-production-write-cutover/tasks.md`.
- Handoff / Next: Task 4.3 (`[-]` journal/metric aggregation + bake evaluator) va Task 4.5 (Property 7 bake pass) van mo. Chua commit/push (theo yeu cau).

## Active Slice — v4-production-write-cutover Task 7.2 (2026-05-01)

- **Slice:** 7.2 [CODE — Integration] isolated PostgreSQL integration/smoke suite.
- **Done:** Them `tests/server-v4/cutoverIntegrationSmoke.test.js` (test-only, additive) phu provision/TLS/least-privilege readiness (fail-closed), ordered migrations + schema gate, representative manifest backfill + reconciliation, dual-write bake, alert delivery mock (recording sink), V3 four-dimensional isolation evidence, va rollback route-switch rehearsal. Tai su dung module da build, KHONG doi signature.
- **Isolation:** Moi test tao target isolated in-process (fake pg pool/adapter, in-memory evidence store, SQLite `:memory:`). Phan cham PostgreSQL that duoc guard bang `KPI_TEST_POSTGRES_URL` (describe.skip khi thieu, khong ket noi DB); khi co DB → schema rieng + `DROP SCHEMA ... CASCADE` teardown, `pg` import lazy.
- **Verify:** `pnpm run typecheck:server-v4` → exit 0. `rtk vitest run tests/server-v4/cutoverIntegrationSmoke.test.js` → 18 passed / 1 skipped (guarded ephemeral-DB test skip vi thieu `KPI_TEST_POSTGRES_URL`). Evidence redacted, `expectNoSecretLeak` guard cho moi evidence bundle/alert intent.
- **Blast radius:** test-only → 0 d=1 broken (khong sua source module nao). Chua cap nhat trang thai `[~]` cho 7.2 trong `tasks.md` vi orchestrator giu quyen chuyen trang thai task.
- **Handoff / Next:** 7.3 (release gates) va 7.4 (completion recorder) van la `[~]`; 7.3 co the include suite moi nay vao aggregate gate. Chi commit/push khi user yeu cau.

## Handoff — hoan thien che do khach (public viewer) 2026-11-26

- Done: khach (khong dang nhap, `KPI_V4_PUBLIC_VIEWER=true`) thay duoc danh sach to khai + bao cao. Fix goc: shared-sync storage GET bat buoc session → cache `decl_rows_v1` rong → bang rong. Mo whitelist doc 4 key toan cuc (`decl_rows_v1`,`hq_agencies_v1`,`team_roster_v1`,`kpi_rules_v2`) + GET `/imports/alerts` (duong `listAlertsPublic` rieng, chi ap khi actor la guest). Frontend: `useFilterPresets{enabled}` tat cho viewer; `canManageSync`/`syncConfigEnabled` luon qua syncBundle→workflowSession→listSnapshot+coMismatches; `dataImporterListProps` viewer → preset/column-config null; `ImportListTab` khong refresh `ui_layout_config_v1` cho guest.
- Verify: `publicViewerMode.test.js` 35/35; `accept-public-viewer-api.mjs` 28/28 stack song; browser guest probe: 10 dong/trang, tong 370, banner "Che do chi xem", khong con 401 ui_layout/alerts; lint 0 loi; typecheck server+frontend xanh; build:safe PASS 3 buoc.
- Risk: con sot biet truoc — `/alerts/notifications*` 401 (chuong ca nhan, co y khoa) va `/feedback-training/*` 503 (runtime chua noi, lane khac). Guest chi thay tab Danh sach; tat ca mutation van 401.
- Decision: mo alerts bang service method rieng + `isPublicViewerActor` de user that khong alertsManage KHONG bypass; khong mo `alerts/config`/`review`. Sync-config gate theo permission `canManageSync` thay vi role (sua luon noise 401 cua nhan vien quyen thap).
- Next: cho Lan nghiem thu tay → commit cuc bo. Bead `cng-0jr.13` da dong phien truoc; phien nay la phan hoan thien cung bead.

## Active Slice — ui-refresh-2026 (2026-11-26)

- Active Slice: epic `cng-7ft6`, spec `.kiro/specs/ui-refresh-2026` (requirements, design, tasks, mockups, handoff-prompt). Next ready task: 0.1 (`cng-7ft6.1`).
- Done: commit cuc bo 3 commit (`20a7337` filter-presets, `8bc2c32` guest backend, `289bb27` import-list UI + guest view); viet skill hop nhat `.devin/skills/kpi-ui-craft/SKILL.md` (emil-design-eng + Vercel web-interface-guidelines + taste-skill + frontend-design, chinh cho app nghiep vu); dung 3 ban mau `mockups/index.html` (A So cai, B Buong dieu hanh, C Ben cang; 2 man: To khai, Bao cao KPI da gop); viet spec + prompt giao viec; them `.cutover/measure-shell.mjs`; AGENTS.md muc 12 tro toi skill moi.
- Verify: mockup chup 6 anh 1440x900, 0 loi console, font tai duoc, khong cuon ngang; `node .cutover/measure-shell.mjs` baseline `48 PASS, 12 FAIL` (noi dung 1128px o 1920, 1000px o 1440; khach gap 7 request loi: notifications x2, feedback-training x2, mst_rows_v2, mst_history_v1, reporting/schedules).
- Risk: 1.2a/1.2b/1.3/2.2 la task kho (dung model manh, ra diff tay). Mockup chi la ban ve desktop, khong phai code that. `.gitignore` va `data/storage.sqlite` (staged delete) con nguyen tu phien truoc, chua commit.
- Decision: Lan da chot L1 an chuong voi khach, L2 go han Ho tro va Dao tao, L3 cho gop bao cao, L4 chon huong tu 3 ban mau. Con mo: D1 huong thiet ke, D2 font, D3 ten muc To khai, D4 theme mac dinh, D5 trang khach khong doc duoc.
- Next: giao task 0.1 → 0.4 cho model thuc thi bang `handoff-prompt.md`; Lan xem mockup va chot D1, D2, D5.

## Handoff — ui-refresh-2026 spec chot lai sau quyet dinh cua Lan (2026-11-26)

- Done: Lan chot huong C Ben cang, mo chi-doc cho khach o Gan MST / To doi / Quy tac / Diem cong tru (LAN noi bo), doi ten "Gan MST va Dai ly", muc menu "To khai", theme theo may, Tong quan tuong tac (xep hang nhan vien theo KPI hoac to khai, so nguoi tuy chon, tooltip bieu do, top cong ty, cong ty moi), lam moi ca 4 view con lai cua Bao cao KPI, cho phep commit cuc bo sau moi task. Da viet lai requirements/design/tasks (35 task, 0.1 den 4.4), them `progress.md` (so cai), `handoff-prompt.md` (mot prompt duy nhat), skill `.devin/skills/kpi-delivery-workflow` (duc ket obra/superpowers + mattpocock/skills), tai san font Source Sans 3 vao `public/fonts/`, cap nhat mockup C co tuong tac.
- Verify: mockup C chup lai 1440x900, doi tieu chi + doi so nguoi + hover tooltip chay dung, 0 loi console; `node .cutover/measure-shell.mjs --tabs mst-hq,teams,rules,adjustments,reports` liet ke du 11 request khach bi tu choi (da ghi vao progress.md); `pnpm bd:check` OK.
- Risk: 1.2a, 1.2b, 1.3, 2.2 la task kho voi model yeu; 0.5 lien quan bao mat (chi mo dung danh sach o design.md muc 5); 2.5 phu thuoc ten truong to khai (task bat buoc doc tu config, khong tu dat).
- Decision: font tu host khong them thu vien; khach khong co view Lich gui bao cao (chua email nguoi nhan); `KPI_V4_PUBLIC_VIEWER` van tat mac dinh; viet "Gan MST va Dai ly" kieu cau thuong.
- Next: Lan dan prompt trong `handoff-prompt.md` cho model thuc thi; no bat dau tu task 0.1.

## Handoff — ui-refresh-2026 task 0.1 (chuong thong bao) — 2026-11-27

- Done: them `src/lib/notificationAccess.js` (canShowNotifications), App.tsx chi render NotificationCenter khi co session that va quyen notificationView khong bi tat; test moi 7 case.
- Verify: vitest 3 file 11/11; typecheck xanh; lint 0 loi; build PASS; measure-shell khong con 401 `/alerts/notifications` va `/stream`.
- Risk: khong — nguoi dung binh thuong van thay chuong nhu cu.
- Decision: dung `auth` that thay `effectiveAuth`; quyen khong khai bao = duoc xem (khop template hien tai).
- Next: task 0.2 go Ho tro & Dao tao khoi frontend.
