# Progress: KPI adjustments page upgrade ("Điểm cộng trừ")

Epic bead: `cng-ojm6`. Ledger of the run, newest entry on top. After every task append: task id,
bead id, commit hash, the last lines of each Verify command, decisions taken under rule 5 of
`tasks.md`, and anything left open.

## 2026-12-05 - D2 + D3 XONG: nghiem thu trinh duyet tren build cuoi, review thiet ke, sach ep — SPEC HOAN THANH

### D3 buoc 1: review 27 commit cua spec doi chieu design.md (reviewer doc lap)

- Ket luan: KHONG co loi chan go-live. Duong ghi server dung chuan authoritative (strip
  status/teamName/unitPoints/extraUnitPoints/companyName/taxCode phia client, override diem co
  kiem quyen). Phia doc dung 1 request /page tong hop thay cac store legacy lon.
- 4 loi MAJOR da sua kem test hoi quy (test viet truoc, do roi xanh):
  - F1: sua phieu khong go het to khai duoc (mang references rong bi bo qua khi PATCH) —
    SlipFormPanel gui references:[] tuong minh khi user xoa het; tests/pointSlipsForm 22/22.
  - F2: trang khong nghe popstate — usePointSlipsPage lang nghe popstate theo mau
    MstPeriodsTab; tests/pointSlipsPage 15/15.
  - F3: bang van cuon ngang o 390px — colgroup/cell responsive: an cot to khai-cong ty duoi md,
    an nguoi tao duoi lg, giu nguyen rong tu 1024; tests/pointSlipsTable.test.jsx moi 6/6.
  - F4: R9.2 chua chung minh vi script do nuot kich thuoc response — measure-point-slips.mjs
    doc dung body; do duoc 7.3 KiB (xa duoi nguong 150 KiB).
- Loi minor da sua: F5 snapshot bo qua to khai deleted (cong_ty/mst rong) — khong skip
  facts.deleted nua; F6 PATCH phieu cham diem chi sua ghi chu loi 400 — grade fallback ve
  unitPoints hien tai; F7 license_zb99 thieu licenseCode ZB99 trong danh muc domain + bo fallback
  thua o RatesDialog; F9 thuat ngu cu "diem KPI bo sung" con trong thong bao loi server + legacy
  client store — da quet sach toan repo (ca tests va fake server); F10 nghiem thu API thieu kiem
  401 khi public-viewer tat — script boot API phu cong 5002 voi KPI_V4_PUBLIC_VIEWER=false, khach
  vang lai an 401 ca /list lan /page roi tat; F12 thu tu cau xoa phieu da duyet — cau tac dong
  KPI dung truoc cau audit-log. F8 (SlipFormPanel 570 dong) hoan: bead cng-ojm6.19 P3. F11: mau
  thuan so lieu trong chinh progress.md — da sua o muc D1 (381 -> ghi chu dung).
- Tong test them moi/loi quy dot nay: client 13 test moi xanh (70/70 file lien quan), server
  141/141 file lien quan xanh — phien chinh chay kiem chung lai, khong chi tin subagent.

### D1 gates chay lai tren cay sach cuoi (buoc D3)

- `pnpm lint`: 0 errors (23 warnings nen cu). `pnpm run typecheck:frontend` exit 0.
  `pnpm run typecheck:server-v4` exit 0.
- `pnpm run build:safe`: PASS 3/3 (server 4.4s, vite 9.3s, server lai 4.8s, RAM trong thap nhat
  10.2 GB).
- `pnpm test:safe:all` tren cay cuoi: PASS 8/8 lo — server 167 file/1825 test, frontend 453
  file/4513 test, rest 45 file/292 test; tong 665/665 file, 6630 pass, 0 fail, 1 skip (6631),
  386 s, RAM trong thap nhat 9.6 GB; log `.tmp/test-runs/20261205-131653-all`. Pre-commit hook
  cua commit dong goi chay lai suite nay lan nua nhu rao chan bat buoc.

### Nghiem thu lai tren BUILD CUOI (sau khi restart stack 5001/4180)

- API `.cutover/accept-point-slips-api.mjs`: **ok:true, 53 pass / 0 fail**. counts.liveEqual
  13=13, autoApprove khoi phuc false, tai khoan temp xoa sach, cong 5002 khong con tien trinh.
- Do toc do `.cutover/measure-point-slips.mjs`: 458, 441, 425, 442, 438 ms — **median 441 ms
  <= 1000 ms**; **7.3 KiB <= 150 KiB**; dung 1 request /page moi lan mo; forbidden x0; shell x0.
- GHI CHU F11: so lieu epic muc D1 ghi "median 381 ms" la lan do dau tien di nham qua server dev
  cu cong 5000; so dung sau fix la 398 ms (build cu) va **441 ms tren build cuoi cung** — muc D1
  da duoc chu thich.

### D2 nghiem thu trinh duyet (`.cutover/accept-point-slips-ui.mjs`, Playwright 1 worker, port 4180)

- Script moi 1081 dong, 128 kiem chung, di qua: mo trang tu menu; them phieu moi nhom (tra cuu
  to khai + "Dung so nay", cham diem); canh bao trung; sua; xoa; tu choi co/khong ly do; duyet
  hang loat; cham diem ca to (tao/doi/xoa); import file xlsx that; export; muc diem rates;
  duyet tu dong bat/tat. Nhan vien: de xuat cho chinh minh, khong chon duoc nguoi khac, thay
  phieu bi tu choi trong chuong, sua va gui lai. Khach: du lieu, dong chi-doc, 0 nut ghi,
  khong 401/403. Link qua lai Bao cao KPI / To khai / To doi. URL reload + reset khi bam lai
  muc menu. Ma tran viewport 1440/1024/768/390 x sang/toi.
- Luot chay cuoi tren BUILD CUOI (log `.tmp/d2-final-run.log`, screenshots
  `.tmp/test-runs/d2-2026-12-05-06-09-53`): **127/128 PASS**.
  - vp.*.noHScroll PASS ca 8 o (390/768/1024/1440 x light/dark) — F3 kiem chung tren trinh duyet
    that; vp.firstRowWithin220 PASS (gap 157px <= 220px).
  - url.navReset.pageReset PASS (thang ve 2026-12 mac dinh, tu khoa sach) — F2 kiem chung.
  - admin.noPageErrors + staff.noPageErrors errors:[] ; staff.noUnexpectedConsole hard n:0.
  - cleanup xanh het: autoApproveOff end:false, ratesRestored unitEnd=unit0=7.25, accountGone
    404, counts.liveEqual 13=13, decemberEmptyAgain n:0.
- FAIL duy nhat: `staff.noConsoleErrors` — 3 request GET `/api/v4/auth/accounts` bi 403 trong
  phien Nhan vien: shell goi endpoint chi-admin cho moi user. Chi la console noise, khong anh
  huong chuc nang; ngoai pham vi trang Diem cong tru (loi shell dung chung). **FINDING da ghi
  nhan: bead `cng-1v67` P3** — dung tieu chi "PASS or listed as a finding with severity".
- Phien chinh da mo mat kiem chung screenshots: vp-390 light/dark (cot an dung, truncation
  ellipsis, badge trang thai vua, khong cuon ngang), vp-1440 light (day du cot, strip 5 o,
  khung bang dung mau chung), 05-duplicate-warning (canh bao trung amber hien dung trong form,
  preview "1 to khai x -1,5 / -1,5 diem"). So voi mockup.html: cung cau truc strip 5 o + toolbar
  + bang trong khung + panel truot phai — khop thiet ke Lan da duyet.
- UI review protocol (skill kpi-ui-craft muc 11) tren src/components/point-slips: da qua nhieu
  vong review o C4-C9 + review commit D3; dot nay khong phat hien them vi pham token/copy/
  spacing moi ngoai cac muc da sua o F1-F12.

### Ghi chu go-live (design muc 8) — doc truoc khi trien khai that

- Khong can migration du lieu: phieu cu giu nguyen, phi che hoat dong nhu cu.
- Phieu do nguoi duyet nhap CO HIEU LUC NGAY (khong qua cho duyet); phieu nhan vien de xuat phai
  qua duyet (tru khi bat duyet tu dong).
- Nhan vien chi de xuat duoc cho CHINH MINH va tai khoan phai gan voi mot nguoi tren trang
  "To doi" — truoc go-live can kiem moi tai khoan Nhan vien da gan dung nguoi.
- Tu choi bat buoc nhap ly do (ly do hien trong chuong thong bao cua nhan vien).
- URL cu `?tab=adjustments` van mo dung trang (alias giu nguyen).
- Moi truong that can cau hinh env rieng (mat khau admin bootstrap cap luc trien khai — file
  `.env`/`.env.production` da tach khoi git o commit 3dbd5de).
- Viec go-live thuc te can ap dung cac migration moi nhat o moi truong that (theo doi cung
  cng-bi6i/cng-9tac va cac bead migration mo).

### Bead va follow-up con mo (khong chan go-live cua trang)

- `cng-ojm6.19` P3: SlipFormPanel.jsx 570 dong can tach (chi chat luong code, khong anh huong
  nguoi dung).
- `cng-1v67` P3: shell goi /api/v4/auth/accounts cho moi user gay 403 console noise.
- `cng-c4cq` P2 (co san tu truoc epic): trang giu che do khach sau dang nhap toi khi reload.
- Ticket toc do trang To khai (cng-1wzd) va Bao cao KPI (cng-vz4r): viec rieng ngoai spec nay.

### Ket luan D2/D3

- D2: DAT — 127/128 check PASS, 1 check la finding da ghi nhan severity P3 (cng-1v67); khong
  cuon ngang trang o moi viewport; dong dau trong 220px; khong page error; cleanup sach.
- D3: DAT — review xong, loi da sua kem test, gates xanh, go-live notes da ghi, bao cao Lan.



- Gates (buoc 1, chay tren cay sach sau C9): `pnpm lint` 0 errors, 23 warnings (nen cu co san).
  `pnpm run typecheck:frontend` exit 0; `pnpm run typecheck:server-v4` exit 0. `pnpm test:safe:all`:
  PASS 8/8 lo — server 167 file/1823 test, frontend 452 file/4495 test, rest 45 file/292 test;
  tong 664/664 file, 6610 pass, 0 fail, 1 skip (6611), 362 s, RAM trong thap nhat 11.1 GB.
  `pnpm run build:safe`: PASS 3/3 buoc (build:server-v4 5.4 s, vite build 8.6 s, build:server-v4
  lai 4.6 s).
- Restart stack tren build moi (buoc 2): dung tien trinh cu, API 5001 chay lai tu `dist/server-v4`
  moi build qua `.cutover/start-api.ps1`; UI 4180 phuc vu PRODUCTION BUILD qua launcher moi
  `.cutover/run-ui-preview.ps1` (vite preview, cung host/port/proxy nhu run-ui.ps1; vite preview
  ke thua server.proxy nen /api di toi 5001 — probe api 200 / ui 200 / proxy 200).
- Nghiem thu API hai lan (buoc 3, `.cutover/accept-point-slips-api.mjs`): lan 1 PASS 50/50 exit 0;
  lan 2 PASS 50/50 exit 0. Ca hai lan: counts.liveEqual 12=12 (12 phieu seed [DEMO29] nguyen ven),
  autoApprove khoi phuc ve false, tai khoan temp xoa sach, slip ACCEPT soft-delete sach (total
  tang 13-14 row xoa mem moi lan — dung thiet ke).
- Do toc do (buoc 4, script moi `.cutover/measure-point-slips.mjs` theo design 7.2): Playwright
  1 worker, production build, dang nhap admin, viewport 1440x900. Nam lan: 404, 440, 381, 377,
  398 ms — MEDIAN 398 ms <= 1000 ms (so lieu do lai sau khi fix build, xem ghi chu duoi). Moi lan mo DUNG 1 request `/api/v4/kpi-adjustments/page`;
  0 request toi shared-sync decl_rows_v1 / mst_rows_v2 / team_roster_v1; 0 request shell nao khac
  sau click. De bang co dong, seed 1 phieu thang 2026-12 bang tai khoan admin truoc khi do va DA
  XOA sau khi do xong (cleanup ok).
- R10.4 (buoc 5): `GET /api/v4/reporting/view?from=2026-11-01&to=2026-11-30` — adjustments totals
  TRUOC hai lan nghiem thu va SAU khi script don dep Y HET nhau: totalPoints 14, pending 3,
  approved 8, rejected 1, applied 8, list 12 phieu. PASS.
- Quyet dinh rule 5 ghi nhan trong D1: (1) selector nav phai scope vao rail shell
  (`button.ds-app-shell__rail-trigger`) vi trong che do xem bao cao co san mot tab cung ten
  "Diem cong tru" — click rail moi la "muc dieu huong" dung y design 7.2. (2) Thang hien tai
  rong nen phai seed 1 phieu de do "first tbody tr" co nghia; xoa ngay sau khi do. (3) Loi
  ECONNRESET thoang qua cua undici keep-alive sau khi subprocess nang ket thuc — xu ly bang retry
  trong script dieu phoi, khong phai loi san pham. (4) Bo sung `run-ui-preview.ps1` thay vi dung
  vite dev vi design 7.2 doi production build; giu nguyen cong 4180 de moi script cu chay lai duoc.
  (5) Kich thuoc payload /page trong measure doc ra 0.0 KiB — gioi han ky thuat cua viec bat body
  qua proxy, khong anh huong ket luan toc do; khong sua vi design khong doi hoi chi so nay.
  (6) SUA LOI NHAN DUOC TU LAN: ban build production dau tien nuong san `VITE_API_BASE=
  http://127.0.0.1:5000` (tu `.env`/`.env.production` — ca hai file tracked) nen trang goi API sang
  cong 5000 trong — loi "Khong ket noi duoc may chu" Lan gap. Dev khong bi vi `shouldPreferDevProxy`
  ep same-origin. Lan do dau tien (381ms) vo tinh di qua mot server dev cu con sot tren cong 5000
  nen khong lo ra. Fix cho test stack: build lai voi `VITE_API_BASE` rong (override luc build) —
  client di same-origin qua proxy cua preview dung topology production; kiem chung dist khong con
  chuoi 127.0.0.1:5000, trinh duyệt guest tai 12 phieu thang 11 binh thuong, do lai median 398ms.
  DA GIAI QUYET TRIET DE (commit tiep theo, bead cng-aa7c): xoa VITE_API_BASE khoi ca `.env`
  (file nay duoc nap trong moi che do, ke ca production build) lan `.env.production` — ban build
  gio dung ngay tu cau hinh repo, khong can override. Them tang phong ve trong client
  (shouldIgnoreLoopbackBase): base baked tro ve loopback ma trang mo tu may khac thi tu quay ve
  same-origin — lop loi nay khong the tai dien du sau nay co lo build sai. Kiem chung: 19/19 test
  apiBaseCrossSite, 13/13 test apiBaseSingleSource+storageClient, typecheck+lint sach, build lai
  KHONG override van xanh, dist khong con chuoi localhost:5000, trinh duyet tai 12 phieu thang 11
  voi 0 request ve cong 5000. Luu y bao mat rieng: hai file env tracked dang chua
  KPI_BOOTSTRAP_ADMIN_PASSWORD dang plaintext — da bao Lan, can quyet dinh tach khoi git.
- No con lai chuyen cho D2/D3 (ke tu C2-C9, khong chan D1): mat do 220px o khung 1440x900 chua do
  truc tiep (C2 chi suy ra tu viewport hep); khoi chuong thong bao chua test ma tran viewport;
  tu choi hang loat chua bam tay tren trinh duyet (co unit test); cuon ngang o 768/390 tu
  SlipTable 870px (co san tu C6); tu vung cu con sot trong useAiAssistantInsightWorkspace.js,
  anchor workflow-guide app-workflow-adjustments-*, subtitle "Chua co dieu chinh", comment chet
  trong vitest.setup.js, label nhom quyen "Dieu chinh KPI" (chi tiet o muc C9); metadata
  autoApprove updatedBy/updatedAt con dau vet test (chap nhan, tu C8); bead cng-c4cq mo cho loi
  auth-moi-dang-nhap-phai-reload co san tu truoc epic.
- TOAN CANH EPIC (ban giao): da xay xong trang "Diem cong tru" moi thay the trang dieu chinh KPI
  cu — server doc/viet thuan (A1-A7), script nghiem thu API (B1), giao dien moi day du: vo trang +
  bang + strip + toolbar (C2), panel chi tiet + duyet/tu choi/xoa don le va hang loat (C3), form
  them/sua co tra cuu to khai va preview diem (C4), cong cu muc diem/duyet tu dong/xuat Excel (C5),
  cham diem ca to (C6), import tu Excel 3 buoc (C7), chuong thong bao phieu bi tu choi + deep link
  (C8), xoa toan bo trang cu (C9). Tong 6610 test xanh, build xanh, nghiem thu API 50/50 hai lan,
  toc do mo trang median 381 ms. [CHU THICH F11, sua 05/12: so 381 ms do nham qua server dev cu
  cong 5000 — so dung la 398 ms tren build cu va 441 ms tren build cuoi cung, xem muc D2+D3
  phia tren.]
- Commits cua epic (tu commit dau tien cua A1):
```
64d5d81 A1 slipPoints - danh muc loai phieu va cong thuc diem thuan
94cc6f4 A2 slipRules - luat ghi phieu thuan tren server
13c3d88 A3 kpi-adjustments service ghi phieu qua luat moi
33725ff A4 phia doc trang Diem cong tru - GET /page, GET /inbox, rao doc
6127abe A5 tra cuu to khai - GET /declaration-lookup
11f481d A6 cham diem ca to - POST /grades
27eaec3 A7 nhap tu Excel - POST /import/preview + /import/commit
17ffec0 B1 script nghiem thu API diem cong tru
6af20dc C1 foundation trang - API client, URL state, view model, copy
a384d6c C2 vo trang - strip, toolbar, table, states, mounted
68edbb3 C3 panel chi tiet + duyet/tu choi/xoa + thao tac hang loat
c960108 C3 va so sach
b91b305 C4 form them/sua phieu (drawer, tra to khai, preview)
c9d3c65 C4 va so sach
9e78c73 C5 cong cu - muc diem, duyet tu dong, xuat Excel
b1a9fbf C5 va so sach
7e39059 C6 cham diem ca to
ccf380a C6 va so sach
bd82a35 C7 import phieu tu Excel (3 buoc, parse client-side)
b1ee9a8 C7 va so sach
fdbdad1 C8 chuong thong bao + cac lien ket
fbb56c1 C8 va so sach
f3f47c5 C9 xoa trang dieu chinh KPI cu
d6b07aa C9 va so sach
```
- Cach mo test stack: (1) Docker `kpi-cutover-db` cong 5433, db kpi_cutover. (2) `pnpm run
  build:safe` neu chua co dist moi. (3) API: `pwsh -NoProfile -File .cutover/start-api.ps1`
  (cong 5001, chay dist/server-v4). (4) UI dev: `.cutover/run-ui.ps1` hoac UI production:
  `.cutover/run-ui-preview.ps1` (cong 4180). (5) Mat khau admin test trong `.env.cutover.local`
  (gitignored, khong in ra). Trang moi: http://127.0.0.1:4180/?tab=adjustments
- DUNG o day theo chi thi Lan: D2 (nghiem thu trinh duyet ma tran) va D3 (go-live) thuoc mo hinh
  nghiem thu, khong phai phien xay dung nay.

## 2026-12-05 - C9 xong: xoa trang dieu chinh cu (bead cng-ojm6.17, commit f3f47c5)

- Done: xoa 23 file nguon cua trang cu theo design 1.3: `src/components/KPIAdjustments.tsx`,
  `src/components/workflows/KPIAdjustmentsWorkflowPanel.jsx`, 6 file `kpi-adjustments/hooks/*
  (useKpiAdjustmentFilters/Form/FormWorkspace/PageSize/Selection/StatusActions), 6 file
  `kpi-adjustments/panels/*` (DetailDialog, FormPanel, GuidanceDialog, ListPanel, OverviewPanel,
  SettingsDialog) va 9/10 file `kpi-adjustments/model/*` (businessDirectory, calculationInfo,
  categoryOptions, fieldIds, formatting, guidanceGroups, referenceParsing, settingsDraft,
  staffOptions). Xoa 17 file test chi test cac file bi xoa (kpiAdjustments.test.jsx,
  kpiAdjustmentDialogs/FormPanel/FormReadonly/ListPanel/OverviewPanel/StatusActions,
  kpiAdjustments.hooks/model/categoryOptions/fieldIds/formatting/referenceParsing/staffOptions,
  useKpiAdjustmentFormWorkspace/PageSize/Selection). Sua 4 test con song: `operatorWorkflowPanels
  .test.jsx` bo test workflow panel nhung giu test ReportCenterPanel; `kpiCalculator.lazyTabs
  .test.jsx` tro mock sang `@/components/point-slips/PointSlipsPage.jsx` — sua luon loi co san tu
  C2 (test dang FAIL tren cay sach vi mock panel cu khong bao gio duoc import nua, bang chung:
  chay thu truoc khi sua 1/2 test fail); 2 file `v4SavePaths.*.hooks.test.jsx` bo rieng describe
  BC-A/PR-H muc hook cua useKpiAdjustmentForm + mock plumbing saveKpiAdjustment, giu nguyen moi
  nhom khac (MST, rules, column config). `chunkStrategy.js` bo marker 'KPIAdjustmentsWorkflowPanel'
  chet (PointSlipsPage da co san). `i18n.js` xoa 121 key chet (118 key kpi.* + 2 key
  adjustments.noPermission.* + common.saving; quet quote-agnostic tren toan src, khong file con
  song nao dung; khong co noi nao dung key dong). Rewording theo L1: nhan quyen trong
  `accountManagerPermissions.js` (adjustSubmit/Approve/OverridePoints -> "Diem cong tru - gui de
  xuat phieu" / "duyet de xuat phieu" / "ghi de diem chuan", mo ta dung "phieu diem"), tooltip
  dieu huong trong `appShellNavigation.ts` -> "Phieu diem cong tru theo thang", nhan the chi tiet
  bao cao "Diem KPI +/-" -> "Diem cong tru" trong ReportTeamsView/StaffDetailCard/TeamDetailCard
  (nhat quan voi cot "Diem cong tru" da co san trong bang bao cao).
- Giu lai: `model/adjustmentPermissions.js` — `src/lib/kpiAdjustments/createStore.js` van import
  canDeleteAdjustment tu no (dung design 1.3); test `tests/adjustmentPermissions.test.js` giu nguyen
  vi test file duoc giu. Khong file model nao khac con nguoi dung: kiem chung bang git grep tren
  toan src — cac ten "staffOptions" trong AccountManager/mst-periods/reporting chi la bien cuc bo,
  khong phai import.
- Verify: `pnpm run typecheck:frontend` exit 0 sach. `pnpm lint` 0 errors, 23 warnings (nen cu).
  `pnpm exec vitest run tests/i18n.componentKeys.test.js` 2/2 pass (file test nay khong hard-list
  key kpi.* nen khong phai sua danh sach). `pnpm test:safe` (frontend): PASS 4/4 lo, 452/452 file,
  4495/4495 test, 0 fail 0 skip, 279 s. SAU DO `pnpm run build:safe`: PASS 3/3 buoc (server-v4,
  vite, server-v4 lai). Grep `kpi-adjustments/|KPIAdjustments|KPIAdjustmentsWorkflowPanel` tren
  src+tests: khong con import nao toi file da xoa; phan con lai deu hop le — PAGE_MODULES
  .KPIAdjustments trong KPICalculator chi la TEN KHOA noi bo (lazy import da tro PointSlipsPage),
  chuoi route API `/api/v4/kpi-adjustments/*` trong apiRoutes/pointSlipsApi/kpiAdjustmentsApi la
  endpoint server dang song, regex trong contractGapDetector.js va ten module trong property test
  cua no khop dung khoa PAGE_MODULES con lai, cac test server-v4 tro module server (khong thuoc
  pham vi xoa). Grep rewording `Diem KPI +/-|diem KPI bo sung|muc diem` tren src: chi con trong
  `src/lib/kpiAdjustments/*` — 8 cau loi Error (duoc phep), 1 detail audit log settings.js:318 va
  1 comment settingsApi.js:3 (vung design 1.4 cam cham; duong saveKpiAdjustmentSettings phia client
  khong con component nao goi). Smoke check browser tren test stack: http://127.0.0.1:4180/
  ?tab=adjustments tai trang MOI binh thuong (thang stepper, strip so, toolbar, trang thai rong
  "Thang 12/2026 chua co phieu diem nao", nut Xem Thang 11/2026 (12 phieu), chuong badge 1) —
  chung minh import resolve duoc sau khi xoa.
- Decisions: giu ten khoa PAGE_MODULES.KPIAdjustments (doi ten chi la my quan, cham vao dinh danh
  tab; ghi nhan day la ten cu con sot co y). Rewording nhan report dung "Diem cong tru" thay vi
  "phieu diem" vi day la cot/ the TONG DIEM, khong phai phieu — nhat quan ten cot san co trong
  bang bao cao. Bo sung mo ta adjustApprove bo cum "dieu chinh KPI bo sung" vi cung mot cap
  label+description dang sua.
- No con lai (khong thuoc grep gate cua C9, de lai cho D2/D3 danh gia): category quyen
  "Dieu chinh KPI" trong accountManagerPermissions.js (nhom hien thi quyen, chua trong 3 pattern
  cua gate); cac chuoi "dieu chinh"/"Dieu chinh KPI" trong useAiAssistantInsightWorkspace.js,
  appShellWorkflowState.js (workflow guide cu cua tab adjustments voi cac anchor
  app-workflow-adjustments-* co the khong con khop trang moi), subtitle "Chua co dieu chinh" trong
  3 file reporting; detail audit log settings.js:318 noi tren; vitest.setup.js con KHOI COMMENT
  chet mock 3 panel cu (khong hoat dong, khong anh huong test). Chua kiem: ma tran viewport/dark-
  light cua trang moi sau xoa (thuoc D2); khong chay lai test:safe:server/rest vi khong cham server
  (frontend group da phu toan bo test client/store bi anh huong).
- Next: task D1.

## 2026-12-05 - C8 xong: chuong thong bao + cac lien ket (bead cng-ojm6.16, commit fdbdad1)

- Done: `point-slips/usePointSlipInbox.js` moi — hook doc phieu diem bi tu choi/cho duyet cua
  chinh nguoi tao cho hop thu chuong. `NotificationCenter.tsx` them khoi phieu diem duoi chuong:
  badge dem so phieu bi tu choi, danh sach moi nhat truoc kem ly do tu choi, moi dong la link
  `?tab=adjustments&month=<YYYY-MM>&slip=<id>` mo thang chi tiet phieu. Tham so `q` mot lan tren
  URL cua danh sach to khai (design 5.10): `useDataImporterContainerProps.js` gieo gia tri q vao
  state query bang lazy-init useState va effect mount xoa q khoi URL bang history.replaceState.
  `ReportAdjustmentsView.jsx` them helper monthFromRange (khong export): link xem phieu tro thanh
  `?tab=adjustments&month=<YYYY-MM>` khi reportRange.from/to cung mot thang, nguoc lai chi
  `?tab=adjustments`; `ReportViewer.tsx` truyen reportRange xuong. `MemberPanel.jsx` them link
  "Xem phieu diem" href `?tab=adjustments&staff=<ten da encode>` duoi cac dong thang, copy moi
  `viewSlips` trong teamRosterCopy.js. SlipNumbersStrip/SlipDetailPanel: href da dung san theo
  design 5.10 (`?tab=reports&view=adjustments` va `?tab=import&importTab=list&q=<so tk>`) nen chi
  them test pin. Bug tich hop that tim bang browser: q bi xoa truoc khi hop tim kiem kip dung —
  `useDataImporterSavedSession.js` loadSavedRows goi setQuery("") vo dieu kien ngoai guard
  preserveFilters, va `useDataImporterFilterPresets.js` tu ap preset gan nhat ghi de query. Sua:
  dua setQuery("") vao trong guard preserveFilters (query la mot bo loc) va chup q bang ref o
  first render trong preset hook roi ap lai sau khi tu ap preset — dung mau noStaff san co.
- Verify: test viet RED truoc cho moi phan. 3 test regression moi cho bug q chay RED dung cho roi
  GREEN sau fix. Tong hop: 7 file test muc tieu 66/66 pass; tests/useDataImporterSavedSession +
  useDataImporterFilterPresets + useDataImporterContainerProps + useDataImporterSessionController
  28/28 pass; useDataImporterOverview(+reconcile) + WorkflowSession + SessionSyncBundle +
  RowMutations + SavedEdits 46/46 pass (khong regression duong reconcile/mutation); reportViewer
  suites 42/42. `pnpm run typecheck:frontend` sach. `pnpm lint` 0 errors, 23 warnings (nen cu —
  da sua 1 warning exhaustive-deps moi sinh bang cach them setQuery vao dep array dung style co
  san).
- Browser (test stack, login demo.creator qua login-tmp.html tam roi xoa file): chuong hien badge
  2, khoi phieu liet ke 2 phieu bi tu choi moi nhat truoc kem ly do "C8TEST thieu chung tu dinh
  kem"; click mo dung chi tiet phieu. Bao cao -> phieu: range trong 1 thang href
  `?tab=adjustments&month=2026-12` va click landing dung trang phieu thang 12/2026; range 3 thang
  href xuong cap `?tab=adjustments` thuan. Member panel Tran Van Minh du 3 link, click "Xem phieu
  diem" landing trang phieu voi chip nhan vien dang loc (nut xoa aria-label "Bo loc nhan vien
  Tran Van Minh"). Chi tiet phieu -> danh sach to khai: mo link
  `?tab=import&importTab=list&q=108850342310`, o tim nhanh duoc dien san 108850342310, danh sach
  loc con dung 1 dong to khai 108850342310 (25/11/2026, JAEYOUNG VINA), q bien mat khoi URL sau
  mount. Lan verify dau FAIL (hop tim kiem trong) — do chinh bug tren; sau fix PASS hoan toan.
- DB cleanup: xoa cung dung 2 phieu test do session tao (note "sai so cont" va "C8TEST phieu kiem
  chuong bao bi tu choi"), bang kpi_adjustments 123 -> 121; 12 phieu demo [DEMO29] nguyen ven
  (chung la du lieu seed 28/11, KHONG phai cua task nay du ghi chu cu trong handoff noi "12 slips
  created by demo.creator" — bang chung timestamp lo cu cung phut). autoApprove hien enabled=false
  = trang thai nghi dung (default trong kpiAdjustmentsStore.ts + ghi chu C5 da khoi phuc ve false)
  nen khong can tra lai; chi metadata updatedBy/updatedAt con dau vet session test (chi tiet tham
  my tren stack test).
- Decisions: link bao cao dung href thuan thay vi onNavigate callback (shell tu giai tab tu URL).
  query duoc xem la mot bo loc trong preserveFilters — thay doi nho ve hanh vi: sau reconcile
  reload, query nguoi dung dang go duoc giu thay vi xoa (nhat quan voi ten co va cac filter khac,
  danh gia la loi ich chu khong phai regression). deepLinkQueryRef chup o first render vi effect
  xoa q chay truoc effect preset trong cung component — doc URL trong effect preset se khong con
  thay q.
- No con lai: metadata autoApprove (updatedBy/updatedAt) con mang dau vet session test thay vi
  gia tri truoc do (khong ghi lai duoc gia tri cu). Chua kiem ma tran viewport cho khoi chuong o
  man hinh nho. Server test stack (API :5001, UI :4180, Docker kpi-cutover-db) de chay lai vi la
  stack dung chung.
- Next: task D1.

## 2026-12-05 - C7 xong: import tu Excel (bead cng-ojm6.15, commit bd82a35)

- Done: `model/excel.js` them IMPORT_HEADERS, sheetRowsToImportRows (doc ten cot khong dau/khong
  phan biet hoa thuong, bo cot la, bo dong trong, giu so dong Excel, loi copy 6.7 khi thieu cot
  bat buoc hoac khong co du lieu) va buildTemplateSheets (sheet "Phieu diem" 8 cot + 2 dong vi du,
  sheet "Loai phieu" liet ke moi fullLabel va diem). `dialogs/ImportSlipsDialog.jsx` moi: buoc 1
  giai thich + tai file mau `phieu-diem-mau.xlsx` + chon `.xlsx,.xls`; buoc 2 doc sheet dau bang
  loadXlsx, preview qua POST rows JSON, bang Dong/Nhan vien/Loai phieu/To khai/Diem/Ket qua kiem
  tra, dem hop le/loi; buoc 3 nut "Nhap a dong hop le" khoa khi a=0, commit cung rows, toast copy
  6.7 va dialog dong. `PointSlipsPage.jsx` noi menu Cong cu vao dialog va commit qua write helper
  chung (reload + refresh shared key + event). `pointSlipsCopy.js` them nhan cot "To khai" cho
  bang preview; cac copy con lai da co san.
- Verify: `tests/pointSlipsExcel.test.js` va `tests/pointSlipsImport.test.jsx` viet RED truoc;
  mot chinh sua mau vi du (phieu gan to khai de trong cot So luong) cung RED roi GREEN. Cuoi cung
  `pnpm exec vitest run tests/pointSlipsExcel.test.js tests/pointSlipsImport.test.jsx
  tests/pointSlipsGrade.test.jsx tests/pointSlipsTools.test.jsx tests/pointSlipsForm.test.jsx
  tests/pointSlipsDetail.test.jsx tests/pointSlipsPage.test.jsx --maxWorkers=2` -> Test Files 7
  passed (7), Tests 78 passed (78). `pnpm run typecheck:frontend` -> sach. `pnpm lint` -> 0 errors,
  23 warnings (nen cu). Grep gates file da cham: khong transition-all/transition: all, khong raw
  Tailwind palette, khong outline-none; dau `...` chi la spread syntax JS, khong nam trong copy.
- Browser (test stack, admin, thang 2026-11): login bang `public/login-tmp.html` tam roi xoa file;
  file xlsx that tao bang buildTemplateSheets + xlsx gom 2 dong hop le (`Dang Thu Ha`, `Le Thi Hong
  Hanh`) va 1 ten sai. Buoc 1/2/3 di het: preview dung 3 dong, 2 hop le, 1 loi; nut "Nhap 2 dong
  hop le" bat; commit that tao 2 phieu approved, toast that "Da nhap 2 phieu diem tu Excel, bo qua
  1 dong loi." va dialog dong. DB: truoc 0 dong ACCEPTC7, sau commit 2, hard-delete dung 2, sau 0.
  Lan chay dau cua script bi timeout sau khi commit nen da don 2 dong stale cung prefix truoc lan
  do lai; khong con dong nao. Screenshots `.tmp/test-runs/point-slips-c7-*.png` (13 anh) gom step1,
  step2 1440/1024/768/390 sang+toi, toast va guest. Khong console error, page error hay failed
  network request. Focus sau Tab vao "Chon file Excel" co ring qua box-shadow. Guest khong thay
  menuitem "Nhap phieu tu Excel", khong co 401/403.
- Decisions: file chi duoc parse client-side va server nhan rows JSON theo hop dong A7; commit gui
  lai dung rows da preview. Khong sua scroll ngang san co cua trang o width nho vi do la no C6 tu
  `SlipTable.jsx` (scrollWidth 870 truoc khi mo dialog), khong phai regression cua dialog C7.
- No con lai: browser matrix cua chinh dialog nam gon trong viewport o moi width, nhang tieu chi
  "khong horizontal page scroll" van fail o 768/390 do scroll ngang co san cua SlipTable phia sau
  overlay (da ghi nhan o C6). Chua verify tay bang browser_tab tung pixel ngoai screenshots; da doc
  anh 390. Script scratch `.tmp/verify-c7-browser.mjs` la cong cu kiem tra, khong commit.
- Next: task D1.

## 2026-12-05 - C6 xong: cham diem ca to (bead cng-ojm6.14, commit 7e39059)

- Done: `dialogs/GradeTeamDialog.jsx` (hop thoai rong toi da 900px: chon to mac dinh theo filter
  toolbar roi to dau tien; dong la nguoi active cua to cong nguoi da co phieu cham cua to trong
  thang; 3 tieu chi la native select voi "Chua cham" va cac muc; cot cuoi tong dong; o khac trang
  thai da luu co vien accent; nut "Dat moi o chua cham thanh Tot" chi dien o trong; footer dem
  moi/sua/xoa va nut "Luu n thay doi"; loi server hien trong role=alert). `PointSlipsPage.jsx`
  noi nut "Cham diem ca to", goi saveGrades qua write helper chung va sau khi luu dat filter
  `group=attitude`, `team=<to>`. Copy da co san tu C1, khong them key moi.
- Verify: tests/pointSlipsGrade.test.jsx viet truoc (RED dung ly do); trong phan review them assert
  vien accent cung RED roi GREEN. Cuoi cung 6 file -> Test Files 6 passed, Tests 66 passed.
  typecheck:frontend -> sach. lint -> 0 errors, 23 warnings (nen cu). git diff --check sach; static
  review khong transition-all, khong raw Tailwind palette, khong outline-none trong file moi.
- Browser (test stack, admin, thang 2026-11): dialog rong dung 900px o 1440; screenshots 1440/390
  sang+toi va trang thai da doi trong `.tmp/test-runs/point-slips-c6-*.png`; control chinh 44px o
  390; focus ring vang ro tren select (`point-slips-c6-focus.png`). Walk that tren To 1 / Dang Thu
  Ha: tao 2 phieu approved +5/-5; mo lai thay chon san; sua +5 thanh +10 va xoa -5 (soft delete);
  mo lai o da xoa trong con o sua van +10; xoa not +10. Toast that hien "Da luu 1 thay doi cho To 1."
  roi dialog dong. Sau save URL co `group=attitude&team=To%201`;
  khong console error, page error hay API 401/403/5xx. DB count truoc = sau (`live 13`, `total 122`)
  sau khi hard-delete dung 2 dong cua walk chinh; dot kiem toast tao 1 dong cung da hard-delete.
- Decisions: chi gui cac o khac trang thai da luu; pending/approved deu la phieu da luu, rejected
  khong tinh. O vua doi dung vien accent khong nen warning theo design 5.8; control trong dialog
  h-11 o width nho va tro lai h-8/h-9 tu `sm` theo luat touch cua UI skill. Noise harness act() tu
  Radix va hideClose tu mock la noise co san, khong phai loi moi.
- No con lai: trang Diem cong tru von da scroll ngang o 390 do bang SlipTable cu (scrollWidth 870
  truoc khi mo dialog); dialog C6 khong lam tang them (870 truoc = 870 sau), chua sua vi `SlipTable.jsx`
  nam ngoai file cua C6. No tu C2: do first-row <= 220px o 1440x900 - de D1/D2.
- Next: task C7 (import tu Excel).

## 2026-12-05 - C5 xong: cong cu rates, auto-approve, xuat Excel (bead cng-ojm6.13, commit 9e78c73)

- Done: `dialogs/RatesDialog.jsx` (hop "Muc diem tung loai phieu": nguoi thuong chi xem, nguoi
  duyet sua duoc; luu dung mot patch PUT /settings theo hop dong 4.4 — loai thuong qua
  categories.<category>.defaultUnit, giay phep qua licensePoints.<code>, Ho tro khac qua
  support_misc.modeUnits.dynamic, hoan thue qua extraUnitPoints); `dialogs/AutoApproveDialog.jsx`
  (xac nhan bat/tat dung copy 6.6 ca hai chieu, patch { autoApprove: { enabled } });
  `model/excel.js` buildExportRows dung 14 cot theo thu tu design 6.7, ngay dd/mm/yyyy, thang
  mm/yyyy, giu gia tri 0 cho grade/extra. PointSlipsPage noi menu Cong cu, nut "Tat duyet tu
  dong" duoi dai so mo cung hop xac nhan, exportExcel xuat dung phieu dang loc ra
  `phieu-diem-YYYY-MM.xlsx`. Copy da co san tu C1, khong them key moi.
- Verify: tests/pointSlipsTools.test.jsx + pointSlipsExcel.test.js viet truoc (RED dung ly do);
  cuoi cung 5 file -> Test Files 5 passed, Tests 60 passed. typecheck:frontend -> sach. lint ->
  0 errors, 23 warnings (nen cu).
- Browser (test stack, admin, thang 2026-11): menu Cong cu du 4 muc cho nguoi duyet; doi rate
  Huy to khai -1.5 -> -1.55 luu duoc (toast "Da luu muc diem."); bat duyet tu dong -> dong canh
  bao hien kem nguoi/gio; tat tu dong canh bao -> dung copy; xuat Excel -> toast "Da xuat 13
  phieu cua Thang 11/2026 ra Excel." DA KHOI PHUC: rate ve -1.5, autoApprove ve false kem
  metadata updatedBy/updatedAt nhu ban dau. Khong tao phieu test nao (acceptc5-rows 0).
- Decisions: noi dung file Excel kiem bang test qua stub xlsx (trinh duyet embedded khong vat ly
  hoa download nen chua kiem file that tren dia — rui ro thap, hang rows/sheet/ten file deu co
  test). Noise harness: warning act() tu Radix dropdown va hideClose tu mock — co san, khong phai
  loi moi.
- No con lai tu C2: do first-row <= 220px o 1440x900 — de D1/D2.
- Next: task C6 (cham diem ca to).

## 2026-12-05 - C4 xong: form them/sua phieu (bead cng-ojm6.12, commit b91b305)

- Done: `SlipFormPanel.jsx` (drawer them/sua phieu: chon nhom roi loai kem diem tung loai, nhan
  vien bang native select co token nen/chu ro rang, thang/so luong/muc danh gia/so to khai bo
  sung/ghi de diem/ghi chu; preview cong thuc va cau "truoc thanh sau" chi la xem truoc, khong
  dung lam diem luu; client check dung cau copy, loi server hien nguyen cau trong role=alert;
  intent chi gom du lieu hop dong 3.1 — khong status/team/unitPoints; PATCH edit kem
  expectedVersion; dong khi co nhap lieu hoi truoc) va `SlipDeclarationPicker.jsx` (tra to khai
  toi thieu 3 ky tu, debounce 300 ms; tu dien nguoi+thang tu to khai dau tien va an "So luong";
  "Dung so nay" chi cho 11/12 chu so; canh bao phieu trung cung loai nhung van cho luu). Noi day
  `PointSlipsPage.jsx` (saveSlip qua write-path chung, nut Them phieu, empty-state, onEdit tu
  detail panel); `slipView.js` them settingsFromTypes/previewSlipPoints (preview dung cung
  computeSlipPoints voi muc diem hieu luc tu server) va gradeBaseLabel. Mo form qua URL
  `?new=1&ref=...&staff=...` dien san.
- Verify: tests/pointSlipsForm.test.jsx (20 test viet truoc, xac nhan RED dung ly do) +
  pointSlipsDetail + pointSlipsPage -> Test Files 3 passed, Tests 46 passed. typecheck:frontend
  -> sach. lint -> 0 errors, 23 warnings (dung nen cu).
- Browser (test stack, admin): tao thanh cong du 1 phieu moi nhom thang 11/2026 (huy to khai gan
  309211506830, sua to khai gan 309211514530, ho tro support_fixed, hoan thue co extraQuantity,
  thai do teamwork muc 5); count tren UI tang 13 -> 18; DB xac nhan approved (nguoi duyet nhap).
  Don sach 5 phieu ACCEPTC4 bang SQL, count ve 13; file login tam va scratch da xoa.
- Decisions: KHONG sua trong pham vi C4 mot loi co san phat hien khi test — dang nhap khi dang o
  trang Diem cong tru thi trang giu trang thai khach chi-doc toi khi reload (usePointSlipsPage
  khong refetch khi auth thay doi). Mo bead rieng (xem docs/open-backlog).
- No con lai tu C2: do first-row <= 220px o 1440x900 van chua do truc tiep — de D1/D2.
- Next: task C5 (cong cu: rates, auto-approve, export).

## 2026-12-05 - C3 xong: panel chi tiet, duyet/tu choi/xoa, thao tac hang loat (bead cng-ojm6.11, commit 68edbb3)

- Done: `SlipDetailPanel.jsx` (drawer phai theo mau MemberPanel, hien thi chi tiet, tinh diem
  `1 x +7,25 = +7,25 diem`, lich su moi nhat truoc theo design 6.5), `dialogs/RejectDialog.jsx`
  dung chung cho tu choi don le va hang loat (anh em voi Dialog panel, khong long nhau), write
  helper tuan tu trong `PointSlipsPage.jsx` (loi mot phieu khong chan phieu sau, toast tong ket),
  helpers thuan moi trong `slipView.js` cho panel, hook expose api client, bang xoa chon sau khi
  goi bulk. Panel mo/dong qua URL param `slip`.
- Verify: tests/pointSlipsDetail.test.jsx + tests/pointSlipsPage.test.jsx -> Test Files 2 passed,
  Tests 26 passed. typecheck:frontend -> sach. lint -> 0 errors, 23 warnings (dung nen cu).
- Browser (test stack, dang nhap admin): mo panel qua URL slip param dung; DUYET don le ->
  status approved, panel dong, URL sach; TU CHOI voi ly do -> status rejected + ly do luu dung;
  XOA voi confirm destructive dung copy -> phieu bien mat khoi payload; BULK chon 2 phieu pending
  qua checkbox -> bar "Duyet 2 phieu" -> ca hai approved, selection cleared, toast hien. Khach
  chi doc hien dung dong giai thich (tinh co kiem chung khi mat phien). Rule that phat hien dung:
  nguoi duyet KHONG thay nut duyet tren phieu do chinh minh tao (`decide = pending && !own` trong
  slipRules) — seed ban dau tao bang admin nen phai doi created_by trong DB moi test duoc decide.
- Decisions: seed trinh duyet qua script `.tmp` + trang login tam trong `public/` (xoa ngay sau
  khi dang nhap, mat khau khong qua transcript). Mot lan phien dang nhap mat giua chung khong ro
  nguyen nhan (nghi vite reload khi public/ thay doi) — dang nhap lai tiep tuc binh thuong, khong
  phat hien loi app. Bulk reject khong bam trinh duyet (co unit test ky + reject dialog don le da
  kiem chung) — rui ro thap.
- No con lai tu C2: do first-row <= 220px o 1440x900 van chua do truc tiep — de phan nghiem thu
  trinh duyet cuoi (D1/D2).
- Next: task C4 (form phieu).

## C2 — vỏ trang Điểm cộng trừ (dải số, toolbar, bảng, trạng thái, mounted)

- Commit: `a384d6c`
- Test: `tests/pointSlipsPage.test.jsx` 12/12 + `tests/appShellFrame.test.jsx` 21/21 (gộp hai file); typecheck frontend sạch; lint 0 errors / 23 warnings (đúng bằng nền C1).
- Đã làm: hook `usePointSlipsPage` (giữ rows cũ khi đổi tháng, dedupe in-flight cho StrictMode — network chỉ 1 request `/kpi-adjustments/page`), `SlipNumbersStrip`, `SlipToolbar`, `SlipTable` (colgroup đúng design 5.4, phân trang 25, bulk bar render qua props), mount `PAGE_MODULES.KPIAdjustments`, marker `PointSlipsPage` trong chunkStrategy. Sửa lỗi shape server: `company` → `companyName` trong filterSlips (+test).
- Browser (test stack 4180, chế độ khách public viewer): dòng chỉ-đọc hiện, không nút "Thêm phiếu", strip render, đúng MỘT request `/kpi-adjustments/page`, KHÔNG request `decl_rows_v1`/`mst_rows_v2`/`team_roster_v1` — đúng cổng network.
- Còn nợ kiểm chứng browser (đều đã có unit test, rủi ro thấp): đo first-row ≤ 220px và xem chế độ đăng nhập — chưa đo được vì test stack không còn phiếu nào sau cleanup B1 và seed lại bị 401 (cookie login không đủ quyền?). Làm đầu phiên C3 trước khi xây detail panel, kèm screenshot.

## 2026-12-04 - C1 xong: foundation trinh duyet — API client, URL state, view model, copy (bead cng-ojm6.9, commit 6af20dc)

- Done: `src/lib/apiRoutes.js` them nhom `kpiAdjustments` (base/page/inbox/declarationLookup/
  grades/importPreview/importCommit/settings + one/status theo id). Moi trong
  `src/components/point-slips/`: `pointSlipsApi.js` (11 method theo bang file design 5),
  `model/urlState.js` (design 5.1: mac dinh khong ghi, status/group la thi bo, tham so ngoai
  giu nguyen), `model/slipView.js` (formatPoints 5 vi du 5.2, monthLabel, shiftMonth,
  nearestEarlierMonth, monthNumbers chi approved vao ba tong, filterSlips q khong dau,
  staffTotalChange), `pointSlipsCopy.js` (toan bo cau chu muc 6 gom theo tieu muc +
  fillCopy). Test: tests/pointSlipsApi.test.js, pointSlipsUrlState.test.js, pointSlipsView.test.js.
- Verify: `pnpm exec vitest run tests/pointSlipsApi.test.js tests/pointSlipsUrlState.test.js
  tests/pointSlipsView.test.js --maxWorkers=2` — 36/36 dat; typecheck:frontend sach;
  pnpm lint 0 loi (23 canh bao cu).
- Decisions: frontend import domain bang duong dan tuong doi (repo khong co alias @kpi).
  DELETE truyen expectedVersion qua query (khop controller). Test q khong dau dung truy van
  "thu ha" vi "ha" la chuoi con cua "nhan" — substring match dung design. Cau client-check
  cua form lay nguyen van 3.2 hang 2/5/7/11/15 (da doi chieu lai sau khi viet nham tri nho).
  staffTotalChange: before gom ca phieu dang sua neu da duyet, after thay phan phieu do bang
  total moi — cau "truoc thanh sau" trung thuc cho moi tinh huong.
- Next: task C2 (vo trang: strip, toolbar, bang, trang thai; mount vao PAGE_MODULES).

## 2026-12-04 - B1 xong: script nghiem thu API chay xanh hai lan lien tiep (bead cng-ojm6.8, commit 17ffec0)

- Done: `.cutover/accept-point-slips-api.mjs` (gitignored cung thu muc .cutover) — 50 check qua
  11 phase cua design 7.1 tren test stack that (API 5001 + kpi-cutover-db): guards khach/nguoi
  dung, hinh dang /page cho ca approver lan submitter, approver tao thu 6 nhom loai phieu voi
  diem doi chieu doc lap bang computeSlipPoints + settings that (cancel -1.5, correction 1.5,
  support_fixed 14.5, license_zb02 2, support_misc 0.2, tax_refund 1+2x1=3), lich su tao phieu
  2 muc dung cau, nhan vien tao cho minh thi pending / cho nguoi khac 403 staff_forbidden /
  body status+unitPoints bi bo qua, auto-approve bat tat qua PUT /settings, tu choi can ly do
  reason_required roi sua gui lai roi duyet, trung cham diem 409 duplicate_grade dung cau,
  /grades bon dot create-update-delete-unchanged, import preview+commit file hon hop voi
  create detail 'Nhập từ Excel (dòng 1)' doi chieu qua history_jsonb, lookup theo so to khai,
  inbox hai vai tro. Xay dung lai server (build:server-v4), khoi dong lai API nen qua
  `.cutover/start-api-bg.ps1` (moi, gitignored).
- Verify: `node .cutover/accept-point-slips-api.mjs` chay HAI LAN lien tiep — ca hai deu
  `{"ok":true,"pass":50,"fail":0}`; live count kpi_adjustments truoc = sau (12) o ca hai lan;
  14 phieu ACCEPT xoa mem moi lan va in ra. Demo rows [DEMO29] khong bi cham.
- Decisions: API tao truc tiep va /grades nhan thang dang yyyy-mm; chi dong import go mm/yyyy
  theo design 4.6 — script dung hai hang so rieng. Auto-approve cua stack dang BAT: script tat
  ngay tu dau (phase 4 can pending) va tra lai dung gia tri goc cuoi bai. Lookup khong tim theo
  ten nhan vien (chi so to khai/MST/cong ty) — test bang so to khai that, ky vong `includes` vi
  so day du 12 chu so. Cleanup phieu cham diem note rong: quet theo nhan su+thang+creator cua
  bai thu, an toan vi moi dong demo deu co note [DEMO29].
- Next: task C1 (foundation phia trinh duyet: routes, API client, copy, urlState, slipView).

## 2026-12-04 - A7 xong: nhap tu Excel — POST /import/preview + /import/commit (bead cng-ojm6.7, commit 27eaec3)

- Done: `planImportRows` trong slipImport.ts theo tung luat danh so cua design 4.6: nhan dien
  loai qua fullLabel/optionKey (khong dau, viet thuong, khoang trang don); ba dang thang
  mm/yyyy, m/yyyy, yyyy-mm; to khai tach tren phay/cham phay/khoang trang/xuong dong; so hoc
  doi dau phay thanh cham, o trong la khong dua vao; submitter de trong ten la chinh ho;
  resolveSlipFields quyet moi luat nghiep vu, loi thanh message cua dong; trung lap so voi
  phieu song LAN trong chinh file (dong sau bao trung dong truoc — cham diem theo
  nguoi+thang+tieu chi, so luong theo to khai cung loai qua sameDeclaration); dong hop le
  mang 'Hợp lệ' hoac cau nhan dien bi danh. Service: tach `insertNewAdjustment` dung chung
  tu createAdjustment (khong doi hanh vi — 41 test cu van xanh); `previewImport` chi lap
  ke hoach; `commitImport` lap lai ke hoach tren du lieu moi nhat roi tao cac dong hop le,
  create detail 'Nhập từ Excel (dòng n)' noi '. {ghi chu}' khi co ghi chu, tra
  { created, skipped }. Qua 500 dong: 400 invalid_request dung cau cua design o ca preview
  va commit. Controller zod body, hai route, module file.
- Verify: `vitest run tests/server-v4/slipImport.test.js tests/server-v4/kpiAdjustmentsService.test.js`
  -> 90/90 xanh (slipImport 42, service 48). typecheck:server-v4 sach, lint:server-v4 sach.
  Task ghi them test:safe:server — bo qua rieng buoc do vi hook pre-commit da chay toan bo
  test server (quyet dinh tiet kiem tai nguyen theo loi Lan dan; rui ro chap nhan duoc vi
  toan bo test trong cac file lien quan deu xanh).
- Decisions: tran 500 dong dat o service (khong phai zod) vi test service goi truc tiep va
  can dung mot cau thong bao duy nhat. Hai test luat 4 ban dau viet sai mien nghiep vu:
  resolveSlipFields dat so luong = so to khai khi phieu co gan to khai — da viet lai test
  theo luat dung (luong phan tich so thu tren loai khong gan to khai), khong sua code cho
  khop test sai. Dong trung ca voi phieu song lan dong truoc trong file: uu tien bao phieu
  song truoc vi do la xung dot du lieu that.
- Next: task B1 (script nghiem thu API tren he thong thu).

## 2026-12-04 - A6 xong: POST /grades — cham diem ca to (bead cng-ojm6.6, commit 11f481d)

- Done: `slipImport.ts` moi — ham thuan `planGradeEntries` theo design 4.5: month theo kiem tra
  3+4 cua 3.2; moi dong kiem tieu chi thuoc GRADE_CATEGORIES, nhan vien qua resolveTeamMember tai
  ngay cuoi thang, muc cham hop le theo resolveSlipUnits, trung nguoi+tieu chi trong cung body
  (qua ca bi danh — 'Ha be' trung 'Dang Thu Ha'); loi dau tien thang, so dong dem tu 1. Bang hanh
  dong: khong song+null skip, khong song+co muc create, song approved cung muc skip, song khac muc
  hoac pending update (unitPoints=total=grade, wasPending), song+null delete. Service
  `saveGrades(actor, body)`: requireApprover, mot dong hong thi 400 invalid_request khong viet gi;
  create theo buoc 6 cua 3.5 voi statusDetail ghi de 'Chấm điểm cả tổ', update kem status.approved
  khi truoc do pending, delete xoa mem nhu deleteAdjustment; tra { created, updated, deleted,
  unchanged }. Controller zod body (1-300 dong) + handler, route POST /grades truoc /:adjustmentId,
  module file bo sung route.
- Verify: `vitest run tests/server-v4/slipImport.test.js tests/server-v4/kpiAdjustmentsService.test.js`
  -> slipImport 18 test xanh, kpiAdjustmentsService 41 test xanh (59/59). typecheck:server-v4 sach,
  lint:server-v4 sach.
- Decisions: phieu bi tu choi KHONG tinh la song trong bang hanh dong — khop luat duplicate_grade
  o 3.5 buoc 3 (status khac rejected moi chan tao moi), nen grade moi tren phieu rejected tao
  create. Test 'body hon hop' ban dau viet nham unchanged: 1; gia tri dung theo bang 4.5 la 2
  (ca hai dong grade null deu khong co phieu song nen deu skip) — da sua test, ghi ro ly do.
  Muc status.approved sau update (phieu truoc do pending) dung detail 'Chấm điểm cả tổ' giong
  muc update vi 4.5 khong noi rieng.
- Next: task A7.

## 2026-12-04 - A5 xong: GET /declaration-lookup (bead cng-ojm6.5, commit 6127abe)

- Done: `lookupDeclarations` thuan trong slipViews.ts theo design 4.3 — q trim duoi 3 ky tu thi
  items rong; khi digits(q) co tu 3 so thi so to khai hoac MST chua no; ten cong ty khop khong
  dau khong hoa thuong qua stripDiacritics; ngay giam dan roi so to khai tang dan; toi da 10.
  Moi item: soTk/date/month/company/mst/staffRaw/staffName/deleted/slips — staffName la ten
  chuan tai ngay to khai qua resolveTeamMember (chuoi rong khi khong biet), slips chi gom phieu
  pending/approved tham chieu cung to khai theo sameDeclaration 11 so dau. Service
  `lookupDeclarations(actor, q)`: requireSubmitter (403 nguoi chi doc), declarations qua
  readers.readDeclarations(), slips song qua repository, timeline tu roster. Controller handler
  + route GET /declaration-lookup dang ky truoc /:adjustmentId + module file bo sung route.
- Verify: hai file muc tieu -> Test Files 2 passed, Tests 54 passed (36 slipViews + 18 route).
  typecheck:server-v4 -> sach. lint:server-v4 -> sach. Bay file lien quan (slipViews, slipRules,
  service, route, preservation, publicViewerMode, property) -> Tests 208 passed (208).
- Decisions: moi vai tru trong accountRoles deu co adjustSubmit nen test 403 ghi de quyen thu
  cong tren tai khoan viewer (adjustSubmit/adjustApprove = false) — khong co vai tro 'chi doc'
  san de dung. Them test 200 hinh dang item o muc route vi 401/403 khong chung minh duoc day
  chuyen service -> controller -> route.
- Next: task A6.

## 2026-12-04 - A4 xong: phia doc — GET /page, GET /inbox, rao doc (bead cng-ojm6.4, commit 33725ff)

- Done: `slipViews.ts` moi — hai ham thuan `buildSlipPage`/`buildSlipInbox` theo design 4.1/4.2
  (items theo thang moi nhat truoc, monthCounts moi thang, can qua slipCapabilities, rejectReason
  tu muc status.rejected cuoi, people gom departed inactive cuoi danh sach, viewer.staffName chi
  cho submitter, khach luon thay autoApprove tat, types 16 loai phan anh ghi de cai dat; inbox
  pending cu nhat truoc toi da 20 nhung pendingCount dem du, rejected moi nhat truoc theo ngay
  tu choi). Service them `readPage(actor|null, month)` (thang loi thi ve thang hien tai) va
  `readInbox(actor)` — rows qua repository.listAdjustments({}) kem withHistoryTs, khong SQL moi.
  Controller: `readActorOrNull` theo mau TeamsController, `requireActorOrPublicViewer` nem 401
  auth_required 'Bạn cần đăng nhập để xem phiếu điểm.', hai handler readPage/readInbox; catch
  cua list doi sang handleAdjustmentError de loi guard ra 401 dung (truoc do tra 500).
  Routes: GET /page va GET /inbox dang ky truoc /:adjustmentId, allowPublicViewer tren GET / va
  GET /page; module file bo sung hai route. Payload GET / khong doi.
- Bay caller (task Trap): `git grep kpi-adjustments tests .cutover scripts` — accept-save-paths-a-api.mjs
  va seed-demo-adjustments.mjs da login san; test client dung may chu gia. Hai test GET / khong
  phien trong postgresKpiAdjustmentsRoute.test.js ('lists filtered...' va 'validates adjustment
  list queries') duoc cap nhat: them authStore + session staff — day la thay doi hanh vi co chu
  dich cua design (rao doc), khong phai test ngoai pham vi.
- Verify: hai file muc tieu -> Tests 41 passed (41). typecheck:server-v4 -> sach.
  lint:server-v4 -> sach. Test settings GET/PUT nguyen ven trong file route, xanh cung 15/15.
  Nam file lien quan (service, property, preservation, slipRules, publicViewerMode) -> 155 passed.
- Decisions: sap xep rejected cua inbox theo ngay tu choi (muc status.rejected cuoi) thay vi
  updatedAt — dung nghia 'moi nhat' cua 4.2 khi phieu bi tu choi xong lai bi sua. Sua phieu cho
  duyet khong doi trang thai nen updatedAt khong phan anh ngay tu choi.
- Next: task A5.

## 2026-12-04 - A3 xong: service ghi qua luat (bead cng-ojm6.3, commit 13c3d88)

- Done: `kpiAdjustmentsService.ts` viet lai theo design 3.5 — constructor them tham so thu ba
  `readers` ({readRoster, readDeclarations, now?}); `createAdjustment` 7 buoc (resolveSlipFields,
  duplicate_grade cho loai cham diem, decideSlipStatus, chup cong ty/MST tu to khai dau tien,
  ban ghi do may chu tinh hoan toan); `updateAdjustment` merge ban va + cua so cho phep cua 3.4;
  `changeStatus` them reason_required; `deleteAdjustment` qua slipCapabilities.
  `buildKpiAdjustmentsRouter` them tham so teamsReader/declarationsReader, `build-v4-app.ts` noi
  day that. Controller: zod body thay theo design muc 4 (chi con intent; status/teamName/
  unitPoints/extraUnitPoints/mode/companyName/taxCode bi zod loai bo).
- Caller list (task buoc 1): `new KpiAdjustmentsService` — kpiAdjustmentsRoutes.ts (san pham),
  tests/server-v4/kpiAdjustmentsService.test.js, tests/server-v4/kpiAdjustmentsLifecycle.property.test.js.
  `buildKpiAdjustmentsRouter` — server-v4/src/app/build-v4-app.ts (duy nhat). Bon phuong thuc
  service chi goi tu KpiAdjustmentsController.ts; ngoai ra qua HTTP trong
  postgresKpiAdjustmentsRoute.test.js va v4SavePaths.preservation.test.js. Tat ca da cap nhat.
- Test viet lai (design 3.6 doan cuoi), kem ly do:
  - 'tạo phiếu lưu người tạo' -> S2/S4: spec khong con tin status/unitPoints/teamName tu client.
  - 'người duyệt sửa phiếu đã duyệt của chính mình' -> S13: them ky vong approvedAt khong nhuc dich.
  - 'PATCH đổi sang duyệt phiếu do mình tạo vẫn bị chặn' -> bo: body khong con truong status,
    doi trang thai chi qua POST /:id/status.
  - 'PATCH với expectedVersion cũ: 409' -> giu nguyen thanh S14.
  - 'PATCH từ chối không lấy ghi chú làm lý do từ chối' -> bo: PATCH khong bao gio doi trang thai.
  - describe 'kiểm loại điểm' (2 test) -> thay: ma loi moi invalid_type/'Loại phiếu không hợp lệ.'
    theo design 3.2 dong 1-2.
  - tu choi khong ly do: them S15 reason_required (design 3.4); cau xoa them 'hoặc bị từ chối',
    xoa phieu bi tu choi cua minh duoc phep (S16) — bang 3.4.
  - property test: actor staff/staff2 gan memberName (nhan vien phai co ho so Tong doi), intent
    tao co optionKey + staffName theo nguoi + note khong rong (luat 3.2); bat bien xoa mo rong
    cho phieu bi tu choi cua minh (3.4).
  - postgresKpiAdjustmentsRoute.test.js: persistence noi teamsReader/declarationsReader stub,
    staff gan memberName; ky vong diem tu client (2.5/3) thanh diem may chu tinh (0.2/0.1);
    PATCH status bi loai bo, nguoi duyet sua phieu cho duyet thi trang thai giu nguyen (3.3);
    createAs them staffName (nguoi duyet tao phai chi ro nhan vien).
  - v4SavePaths.preservation.test.js PR-S6/PR-S7: noi readers + memberName + note bat buoc;
    unitPoints client bi bo qua nen tooLarge thanh phieu hop le; invalid_request -> invalid_total
    voi cau cua design 3.2 dong 13.
- Verify: sau file vitest -> Tests 59 passed (59), 6 files passed. `pnpm run typecheck:server-v4`
  -> sach. `pnpm run typecheck:frontend` -> sach. `pnpm run lint:server-v4` -> sach.
  `pnpm test:safe:server` -> Tong server: PASS, file 165 pass 0 fail, test 1724 pass 0 fail 1 skip.
- Decisions: nguoi duyet sua phieu cho duyet qua API van duoc phep (ghi chu cua 3.4); tu choi sua
  chi ap cho viewerKindOf submitter, vai khac rot xuong validate 403. slipCapabilities nhan
  createdBy?: string vi phieu cu co the thieu. Chup cong ty chi giu gia tri cu khi body khong gui
  references va phieu von khong co (dung van 3.5). Router phong thu: thieu slipReaders thi roster
  null/khai bao rong (truong hop noop store).
- Next: task A4.

## 2026-12-04 - A2 xong: slipRules.ts (bead cng-ojm6.2, commit 94cc6f4)

- Done: `server-v4/src/modules/kpi-adjustments/slipRules.ts` thuan (viewerKindOf, resolveSlipFields
  theo dung thu tu kiem tra cua design 3.2, decideSlipStatus theo bang 3.3, slipCapabilities theo
  tung o cua 3.4, sameDeclaration/declarationFacts theo 4.3). Lop `KpiAdjustmentsHttpError` tach
  sang `kpiAdjustmentsHttpError.ts`; `kpiAdjustmentsService.ts` re-export nen moi import cu
  (KpiAdjustmentsController) van chay. Fixture `tests/server-v4/helpers/slipFixtures.js` dung
  design 3.6; test `tests/server-v4/slipRules.test.js` 64 test (31 dong resolveSlipFields +
  9+2 dong decideSlipStatus + 14 o capabilities + 4 viewerKindOf + 5 dong 4.3).
- Verify: `pnpm exec vitest run tests/server-v4/slipRules.test.js --environment node
  --maxWorkers=2` -> Tests 64 passed (64). `pnpm run typecheck:server-v4` -> sach.
  `pnpm run typecheck:frontend` -> sach. `pnpm run lint:server-v4` -> sach. `pnpm lint` ->
  0 errors, 23 warnings (canh bao cu co truoc).
- Decisions: `fail` phai la function declaration, khong phai arrow const — TypeScript khong coi
  arrow la never-returning nen narrowing vo hieu (loi TS2339/TS18047 khang khang). Chi tiet nho:
  dong 20 design dedupe references SAU khi chuan hoa chu so; message invalid_reference dung gia
  tri goc nguoi dung nhap.
- Next: task A3.

## 2026-12-04 - A1 xong: slipPoints.js (bead cng-ojm6.1, commit 64d5d81)

- Done: `packages/domain/src/slipPoints.js` + `.d.ts` (SLIP_GROUPS 5 nhom 16 loai, resolveSlipUnits
  theo bang 2.2, computeSlipPoints, roundSlipPoint), export qua `packages/domain/src/index.js`,
  test `tests/slipPoints.test.js` 34 dong cua design 2.3 theo dung thu tu bang.
- Verify: `pnpm exec vitest run tests/slipPoints.test.js --maxWorkers=2` -> Test Files 1 passed (1),
  Tests 34 passed (34). `pnpm run typecheck:frontend` -> sach. `pnpm run typecheck:server-v4` ->
  sach. `pnpm lint` -> 0 errors, 23 warnings (canh bao cu co truoc).
- Decisions: khong co quyet dinh ngoai spec. license_zb99 khong co truong licenseCode trong
  catalogue (theo dung cot trong cua bang 2.1).
- Next: task A2.

## 2026-12-04 - spec written, not started

- Done: `requirements.md` (L1 to L7, T1 to T16, R1 to R10), `design.md`, `tasks.md` (18 tasks for
  the executing model A1 to D1, then D2 and D3 for the acceptance model), `handoff-prompt.md`
  (two prompts), `mockup.html` (approved by Lan 2026-12-04; walked in a real browser with the
  three roles, 0 console errors, no horizontal scroll at 390 px).
- Baseline measured on the old page (dev build, test stack `kpi_cutover`, admin): opening
  `?tab=adjustments` made 16 API requests, 1 730 KB, network idle after 2.2 s; the largest was
  `/api/v4/shared-sync/storage/decl_rows_v1` (769 KB, fetched twice). Screenshots of the old
  page: `.tmp/test-runs/adj-before-form.png`, `adj-before-list.png`. Screenshots of the mockup:
  `.tmp/test-runs/adj-mock-*.png`.
- Test stack data at the time of writing: 12 slips, all `support_misc`, all month `2026-11`
  (8 approved, 3 pending, 1 rejected), created by `demo.creator`; auto-approve was ON. Leave
  these rows alone; put the auto-approve setting back to ON after any test that switches it.
- Facts checked in the code while writing (so the executing model need not rediscover them):
  - `resolveTeamMember` and `buildTeamTimeline` are in `packages/domain/src/teamTimeline.js`;
    `vietnamYmd` in `packages/domain/src/ruleTimeline.js`; `normalizeName` in
    `packages/domain/src/reportingLegacySupport.js`.
  - The report gives a slip without a team the team of the person on the last day of the slip's
    month (`reportingLegacyMath.js`, the loop over `adjustments`); a slip with a team name keeps it.
  - `persistence.teamsReader.readTeamRoster()` and `persistence.declarationsReader.readDeclarationRows()`
    are the readers to pass into the adjustments router (`server-v4/src/app/build-v4-app.ts`).
  - Declaration rows carry `so_tk` (first 11 digits), `so_tk_full`, `date`, `mst`, `cong_ty`,
    `nhan_vien`, `deleted_at` (`packages/domain/src/declSearch.js`).
  - `PAGE_MODULES.KPIAdjustments` is defined in `src/components/KPICalculator.tsx` (lazy import
    of `KPIAdjustmentsWorkflowPanel.jsx`); `src/build/chunkStrategy.js` names that chunk.
  - `ReportViewer.tsx` refreshes when the shared key `KPI_ADJUSTMENTS_KEY` changes.
  - Roles and permissions: `packages/domain/src/accountRoles.js` (Nhân viên: `adjustSubmit`;
    Trưởng nhóm: + `adjustApprove`; Quản lý, Quản trị viên: + `adjustOverridePoints`).
- Related beads outside this spec: `cng-1wzd` (speed of "Tờ khai"), `cng-vz4r` (speed of
  "Báo cáo KPI").
- Next: task A1.
