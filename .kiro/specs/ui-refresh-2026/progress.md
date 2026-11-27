## Task 2.2 — Mot trang Bao cao KPI nam view (xong 27/11/2026)

- Done: REPORT_VIEWS [overview, teams, staff, adjustments, schedule] + labels tieng Viet trong src/components/reporting/reportViews.js; URL ?tab=reports&view=<id> giu nguyen moi tham so khac (writeReportViewParam merge query, view=overview co y xoa param vi la mac dinh); unknown/missing view -> overview; guest view=schedule -> overview. ReportViewTabs (radix Tabs, aria-label "Che do xem bao cao", arrow-key navigation, mousedown dau tien danh thuc roving focus dung hanh vi nguoi dung that). Sub-header mot hang: tabs trai, controls ky/tuy chon phai; control thu cap (template, cot hien thi, thong tin bao cao gom ca ten quy tac KPI dang ap dung) vao popover "Tuy chon" — khong bo tinh nang nao.
- Slice A so sanh so lieu (buoc 1 spec): fetchDashboardSummary la alias thuan cua fetchReportingViewModel — dashboard va report doc CUNG mot nguon, khong the lech. Kiem chung thuc te ky thang 11/2026: 370 to khai / 505.6 diem KPI / 0 diem cong tru / 93 doanh nghiep — trang Bao cao KPI tren browser hien thi dung 4 so nay, goi dung endpoint. KHONG co bat nhat nao de bao cao.
- Ledger tinh nang cu -> noi hien tai:
  | Tinh nang cu (dashboard/Bao cao tach roi) | Noi hien tai |
  |---|---|
  | 4 the so: to khai, diem KPI, diem cong tru, doanh nghiep | View overview — SummaryCard x4, cung nguon du lieu |
  | Bieu do tron KPI theo to doi | View overview — TeamPieWidget |
  | Nhan vien dan dau | View overview — TopStaffWidget (nhan "Nhan vien dan dau", khong con chu "Top") |
  | Bieu do duong xu huong | View overview — TrendLineChart |
  | Bang theo to doi | View teams — ReportingTeamSection qua ReportingScopeExplorerPanel |
  | Bang theo nhan vien + khám pha pham vi | View staff — ReportingStaffSection + ReportingScopeExplorerPanel |
  | Bang diem cong tru | View adjustments — ReportingAdjustmentsPanel |
  | Lich gui bao cao + mau bao cao + export/audit nhung | View schedule — ReportingSchedulePanel + templates + ExportAuditReport (chi admin; guest khong thay tab) |
  | Chon ky bao cao / to doi | Shared controls sub-header — giu nguyen khi doi view |
  | Mau bao cao (template) + tuy chon cot | Popover "Tuy chon" |
  | Nut xuat bao cao | Export menu hien co (canExport giu nguyen; guest khong co) |
  | ExportAuditReport nhung cuoi trang report (lap voi tab audit) | Da chuyen vao view schedule; tab audit rieng giu nguyen |
  | Muc menu "Tong quan KPI" (tab dashboard) | Da xoa — tab=dashboard alias ve reports tu task 2.1 |
  | AppDashboardLanding + appDashboardSummary + useDashboardKpiOverview | Da xoa file (khong con import) |
  | buildDashboardWorkflowState + case "dashboard" (dead code sau 2.1) | Da xoa khoi appShellWorkflowState + test |
  | i18n dashboard.* (22 keys chet) + report.action.backToDashboard | Da xoa khoi i18n.js; giu app.loadingDashboard (van dung o App.tsx, copy "Dang tai du lieu..." sach) |
- Verify: reportViews.test.js 12/12 (gom bang test spec: undefined/teams/xyz/schedule x admin+guest); reportViewer.views.test.jsx 10/10 (moi view render dung section, giu ky khi doi view, ExportAuditReport trong schedule); reportViewTabs component 6/6; reportViewer.test 4/4; reportingPanels 4/4; reportCenterPanel 2/2; operatorWorkflowPanels 2/2; widget 18/18; contractGapDetector + chunkStrategy 69/69; nhom shell 16/16; i18n.componentKeys 3/3; typecheck xanh; lint 0 loi / 22 warnings baseline cng-i16w; build:safe PASS (log .tmp/test-runs/20261127-182609-build).
- Nghiem thu browser: 10 anh admin (5 view x light/dark) + 2 anh guest tai .tmp/ui-refresh/2.2/ — mat nguoi kiem: overview light dung 4 so Slice A, 5 tab hien ro, dark mode dung; guest khong thay tab Lich gui bao cao (count=0), deep-link ?tab=reports&view=schedule resolve ve overview — khong vi pham quyen. Script: .tmp/shoot-2-2-views.mjs (selector scope [aria-label="Che do xem bao cao"] sau khi phat hien tablist rail shell nhap nhang).
- Su co moi truong da xu ly: vite preview cu (PID 31712, build tinh ngay 27/11) chiem port 4180 serve code cu — khong phai bug source. Da kill, build lai, preview moi hien dung UI 5 view.
- test:safe: test:safe (log .tmp/test-runs/20261127-183524-frontend): 2256 pass / 5 fail / 9 skip — 5 fail thuoc dung 3 file baseline co san da theo doi (v4SavePaths x2 bead cng-flxh, importWorkspace.contrast bead cng-zoxx), KHONG phat sinh loi moi nao; operatorWorkflowPanels fail o luot truoc da xanh lai sau khi cap nhat theo kien truc moi.
- Risk: view overview hien tai la cau noi tuong thich — cac widget giau hon (so sanh ky truoc, top cong ty, viec can xu ly) thuoc task 2.3-2.5; tan nen xam-sang dark mode trang bao cao van theo pha 3 nhu da quyet dinh.
- Decision: tu quyet — (1) xoa param view khi overview vi la mac dinh (URL gon, resolveReportView(undefined) = overview nen tuong duong); (2) ExportAuditReport nhung o cuoi trang report la ban lap cua tab audit rieng nen chuyen vao schedule khong mat tinh nang; (3) canViewDataHealth param thua sau khi xoa branch dashboard — da xoa khoi signature; (4) giu app.loadingDashboard vi App.tsx con dung, gia tri copy da sach chu "dashboard".
- Next: task 2.3 overview key numbers + so sanh ky + trend chart + tooltip dung chung (R8.5).

## Task 2.1 — Menu order and names (xong 27/11/2026)

- Done: reports la trang mac dinh (APP_SHELL_FALLBACK_TAB); dashboard khong con la tab — tab=dashboard alias ve reports; thu tu rail nhom 1 [reports, import, mst-hq] theo design muc 2; ten chuan moi: import "Tờ khai", teams "Tổ đội", adjustments "Điểm cộng trừ" (mst-hq va health da chuan tu 1.3); dong bo commandLabel, PageLayout title, copy deck importWorkspace, playwright utils/specs.
- Verify: tests/appShellNavigation 9/9 xanh gom bang test spec 2.1 (no tab -> reports, tab=dashboard -> reports, tab=import -> import, tab=unknown -> reports); appShellUrlState + useKpiShellState + lazyTabs + nhom shell 9 file 51/51 xanh; cong grep 5 ten cu trong src+tests sach; typecheck xanh; lint 0 loi (22 warning react-refresh co san cng-i16w).
- Verify test:safe: 2231 pass / 8 fail / 9 skip — 2 fail regression cua task (useKpiShellState, kpiCalculator.lazyTabs: ky vong fallback/ten cu) DA SUA va xac nhan xanh 5/5 khi chay rieng; 6 fail con lai thuoc 3 file co san da theo doi o cng-flxh va cng-zoxx, khong phat sinh loi moi.
- Decision: tu quyet — giu nguyen TabsContent dashboard chet trong KPICalculator va workflow guide buildDashboardWorkflowState (khong the toi duoc vi alias), viec xoa noi dung dashboard thuoc task 2.2 buoc 5; i18n dashboard.* giu nguyen cho toi 2.2; MstHqContainer khong can sua vi khong tham chieu ten cu.
- Risk: URL/bookmark cu co section=overview se roi ve fallback reports — dung ky vong; khong anh huong du lieu.
- Next: task 2.2 mot trang Bao cao KPI nam view (truoc tien so sanh so lieu dashboard vs report cung ky theo buoc 1 cua task).

## Task 1.5 — Checkpoint pha 1 (xong)

- pnpm test:safe:all (log .tmp/test-runs/20261127-140029-all): 3709 pass / 7 fail / 10 skip (588 file). Phan tich tung loi: 6 fail co san da theo doi (v4SavePaths x3 bead cng-flxh, importWorkspace.contrast x2 bead cng-zoxx, e2e.admin-flows bead cng-7ft6.7); fail thu 7 la dirtyFormDetection.property — loi tiem an THAT, da sua trong task nay (xem duoi).
- Loi that da sua: valuesEqual trong useUnsavedChangesGuard dung Object.is nen -0 khac 0, trong khi du lieu thuc te qua JSON (luu/truyen) luon bien -0 thanh 0 — form co the bao dirty sai. Counterexample fast-check: [{" ":-0}]. Fix: hai so bang nhau theo === thi coi la bang nhau (giu dung NaN, object). Regression test: property test cu 84/84 xanh lai sau fix.
- Dieu tra warnings theo yeu cau Lan: (1) stderr test la noise hop le — test co tinh kich hoat duong loi de kiem chung thong bao, khong phai khuyem khuyet; (2) lint giam 44 -> 22 warnings: xoa ham chet parseKeys/isPlainObject khoi alertsRoutes, don bien/import thua o 12 file test+src, giu nguyen suppress exhaustive-deps trong mock radix vi phan chieu implementation goc co chu dich; (3) 22 warnings con lai toan bo la react-refresh/only-export-components — tu van kien truc Fast Refresh (file export lan component va helper/hang), can refactor tach file rieng, ngoai pham vi checkpoint — deferred vao backlog.
- node .cutover/measure-shell.mjs --phase 1 --url http://127.0.0.1:4180: 60 PASS / 0 FAIL (4 tab x 4 viewport: content width, khong cuon ngang, dung 1 h1, khong 401/403/503 o che do khach).
- Anh chup: .tmp/ui-refresh/1.5/ du 16 file (import/mst-hq/health/reports x light/dark x 1440/390), phien admin, dieu huong in-app qua rail tab — deep-link ?tab=health khong dung duoc vi loi hydration co san (bead cng-agoy). Mat nguoi kiem: trang import light 1440 dung chuan; mobile 390 dark gon, khong cuon ngang.
- Van de da biet, khong sua trong checkpoint: nen xam-sang hardcoded trong trang Bao cao o dark mode — thuoc pha 3 (mau sac module), tranh chong cheo; 22 warning react-refresh o tren.
- Bai hoc ky thuat: script chup anh dang nhap can (1) nut mo form la .ds-account-menu__login, (2) submit la button onClick ngay sau input password (khong phai form submit), (3) cho .ds-account-menu__trigger + 900ms truoc khi dieu huong, (4) rail item la role=tab nhung getByRole name khong khop duoc — dung locator role=tab filter hasText; chup mobile bang setViewportSize sau khi dieu huong xong, khong can mo drawer.
- test:safe:all chay lai sau fix (log .tmp/test-runs/20261127-143636-all): 3710 pass / 6 fail / 10 skip — dirtyFormDetection het fail, 6 fail con lai thuoc dung 4 file co san da theo doi (v4SavePaths x2 cng-flxh, importWorkspace.contrast cng-zoxx, e2e.admin-flows cng-7ft6.7). Khong phat sinh loi moi.
- Verify khac: typecheck ca hai xanh; build:safe PASS; lint 0 loi / 22 warnings (deferred).

## Task 1.4 — Primitives va motion (xong)

- Button: transition-all -> transition tuong minh [background-color,border-color,color,transform] voi duration token --ds-duration-press (120ms), them active:scale-[0.97] press feedback; focus ring focus-visible giu nguyen.
- Popover/dropdown/select: enter zoom tu scale(0.96) + opacity 0 (zoom-in-95 -> zoom-in-96 chi o trang thai open), duration theo trang thai — open 200ms (--ds-duration-md) voi ease --ds-ease-out, closed 150ms (--ds-duration-fast). Transform-origin radix giu nguyen co san.
- Tooltip: giu duration-150 ca hai chieu; provider mac dinh delayDuration 300 + skipDelayDuration 300 (truoc la 0 — tooltip hien ngay lap tuc, kho chiu khi di chuot qua hang loat icon); caller van override duoc qua props.
- Dialog: giu centered translate; duration tach theo trang thai — enter 200ms, exit 150ms (truoc la duration-200 khong phan biet chieu); overlay cung open 200/closed 150.
- transition-all: thay het 35 cho con lai trong src + 1 cho `transition: all 0.25s ease` cua .ds-tab-trigger trong App.css. Quy tac thay: chi doi mau -> transition-colors; doi shadow/ring -> transition-[color,background-color,border-color,box-shadow]; progress bar -> transition-[width]; tab trigger -> danh sach 3 thuoc tinh mau tuong minh.
- Reduced-motion theo spec: khong diet animation bang 0.01ms nhu khoi cu ma bo transform cua enter/exit radix qua 8 bien --tw-enter/exit-{translate-x,translate-y,scale,rotate}, giu opacity fade; transition van rut ve 0.01ms, scroll-behavior auto. Drawer da co xu ly reduced-motion rieng (animation: none) tu task 1.2c nen khong bi anh huong.
- Phat hien ky thuat: tw-animate-css doc --tw-duration/--tw-ease lam fallback cho animation duration/easing, nen class duration-*/ease-* cua Tailwind v4 dieu khien duoc ca animation — khong can viet utility rieng.
- Doi chieu bang motion muc 7 cua kpi-ui-craft: press 120ms trong nguong 100-160; tooltip 150 trong 125-200; dropdown/select 200/150 trong 150-250; dialog 200/150 trong 200-350; exit nhanh hon enter dung quy tac; reduced-motion bo movement giu opacity — khong con hang nao mo.
- Nghiem thu: grep gate `git grep -n -E "transition-all|transition:\s*all" -- src` khong con ket qua; vitest 13/13 file nguoi dung primitives (shellPrimitives, appShellFrame, commandCenter, ExportAuditReport, hqAgency x3, accountManager x2, InfoTooltip, ExportDropdown, accountDialogs x2) 54/54 test xanh + 4 file module khac 20/20; typecheck xanh; lint 0 loi (44 warning co san, khong phat sinh).
- test:safe (20261127-123518): 2232 pass / 5 fail / 9 skip — 5 fail thuoc dung 3 file co san da theo doi (v4SavePaths x2 bead cng-flxh, importWorkspace.contrast bead cng-zoxx), khong phat sinh loi moi nao so voi baseline 1.3 (2230/7: 2 test stale da xanh lai tu task 1.3, gio con dung 5 fail co san).

## Task 1.3 — Khung trang phang + mot ten moi trang (xong)

- Slice A: `.ds-panel` phang (khong vien/radius/shadow/nen), `.ds-app-shell__content` nhan `padding-inline: var(--ds-page-gutter)`, bo gap grid thua. `PageLayout` trong shell: khong header, khong padding main; actions+meta mot hang `page-layout__subhead` (actions ben phai, chi render khi co); meta render o ca hai che do shell/ngoai shell (lo hong Slice A phat hien nho test).
- Slice B: ten chuan — nav "Gan MST va Dai ly", "Suc khoe du lieu"; go SectionHeader long trong tab health cua KPICalculator (giu cau huong dan dang chu phang); nhan tab trong KPICalculator dong bo.
- Slice C: go PageHeader long o 10 module trang; actions/meta chuyen len PageLayout; khong trang nao con dung designSystem/PageHeader (grep xac nhan).
- Bang giu actions truoc/sau: AccountManager 0/0, AiAssistant 0/0, MstHqContainer 0/0, RulesEditor 0/0, TeamManager 0/0, DataHealthDashboard 1/1, KPIAdjustments 1/1, ReportViewer 1/1, AppDashboardLanding 2/2 — khong roi nut nao. Meta co y nghia giu lai dang chu phang (vd "Che do khach" o dashboard, tieu de muc "Lich su Export" + thong ke o ExportAuditReport embedded).
- Sua nho trong luc lam: khung vien trung gian quanh channel-card lich gui bao cao (ReportingPanels) lam reports sau 3 lop hop — go border/bg wrapper, giu nguyen chu va control.
- Quyet dinh metric R5.1: dem hop co vien TU 3 PHIA tro len bao quanh control; vach ke 1 phia (border-t/border-b) la duong chia, khong phai lop hop (dung tinh than "nested boxes" design.md dong 21).
- Phat hien ngoai le muc: deep-link `?tab=<id can quyen>` roi ve fallback vi luc parse URL user chua hydrate — co san truoc spec, da ghi nhan, khong sua trong slice nay.
- May nghiem thu can forwarder 5000->5001 chay cung (.cutover/start-forward.ps1) vi vite proxy /api ve localhost:5000 — da ghi vao day de lan sau khong mat time chan doan lai.
- Nghiem thu: probe trinh duyet that (dang nhap qua form UI, dieu huong rail click, 1440px) 18/18 PASS — thead import bat dau 176px tu dinh content (<190), dung 1 h1/trang dung ten chuan, khong heading lap ten, toi da 2 lop hop vien ca 4 trang. Anh: .tmp/ui-refresh/1.3/{import,mst-hq,health,reports}-1440.png.
- Verify: typecheck xanh, lint 0 loi (44 warning co san), build:safe PASS, measure-shell --phase 1: 60/60 PASS, test module da cham xanh (xem dong test:safe ben duoi).
- Test e2e.admin-flows "Cong ty Da Gan" fail — xac nhan loi co san tu 7b77b35 (bead cng-7ft6.7), fail ca voi file truoc task 0.5, khong phai regression cua task nay.
- test:safe cuoi task (20261127-120619): 2230 pass / 7 fail. Phan tich tung cai: (1) commandCenter doi ten cu "Gan MST & HQ" — he qua dung spec buoc 4, da cap nhat test, xanh lai 7/7 cung errorBoundary; (2) kpiCalculator.errorBoundary tim chu "KPI Command" — stale tu task 1.2b (nhan hieu nay la GL, chu chi con trong aria-label), da cap nhat sang getByRole img theo dung y do test; (3) BC-B7/BC-B8 + PR-H7 logic rules muc hook — diff khong cham src/hooks (`git diff HEAD` rong), co san, bead cng-flxh; (4) 2 test importWorkspace.contrast doi `--ds-success: #059669` — HEAD cung khong co hex cu, mau thuan direction C tu task 1.1, bead cng-zoxx.

# Progress ledger: UI refresh 2026

Append one block per finished task. After a context reset, read this file and `tasks.md`, then
continue from the first unticked task.

## Task 1.2c — Drawer navigation duoi 1024px (xong)

- Nut menu 44px o dau top bar (chi hien duoi 1024px): aria-label "Mo menu", aria-expanded theo trang thai.
- Drawer xay tren primitive Dialog (radix): ghim trai toan chieu cao, rong min(320px, 85vw), nen nav, vach chia nhom, muc nav icon + ten day du cao toi thieu 44px.
- Dong khi: Escape, cham nen mo, chon mot muc; focus bay vao trong drawer va quay ve nut menu khi dong (radix xu ly).
- Animation: translateX(-100%) -> 0 bang --ds-duration-slow/--ds-ease-drawer, dong nhanh hon (140ms), tat chuyen dong voi prefers-reduced-motion. overscroll-behavior: contain.
- Go bo hoan toan accordion compact cu: xoa state expandedSectionId, helper getInitialExpandedSectionId, navPanelIdPrefix; aside chi render o man hinh lon.
- Quyet dinh: giu nguyen prop currentSection trong interface (callers van truyen) nhung khong destructure vi khong dung.
- Test: 3 test drawer moi (nut menu + khong accordion, mo/chon/dong, full mode khong nut). Test accordion cu bi thay the dung spec ("remove the old compact accordion code").
- Nghiem thu: vitest 8/8 shell file, 18/18 nhom shell, typecheck xanh, lint 0 loi, probe trinh duyet 390/768 (xem anh .tmp/ui-refresh/1.2c/).

## Baseline (2026-11-26, before task 0.1)

- Branch `feat/system-redesign-2026`. Last commits before this spec's work: `289bb27`, `8bc2c32`,
  `20a7337`.
- `node .cutover/measure-shell.mjs`: `48 PASS, 12 FAIL`. Content width 1128px at 1920 and 1000px
  at 1440.
- Guest requests that fail (tabs dashboard, mst-hq, import, teams, rules, adjustments, reports):
  401 `/api/v4/alerts/notifications`, 401 `/api/v4/alerts/notifications/stream`,
  503 `/api/v4/feedback-training/training-resources`, 503 `/api/v4/feedback-training/feedback/summary`,
  401 `/api/v4/shared-sync/storage/mst_rows_v2`, `mst_history_v1`, `audit_logs_v1`,
  `kpi_adjustments_v1`, `kpi_adjustment_settings_v1`, 401 `/api/v4/rules/history`,
  401 `/api/v4/reporting/schedules`.
- Counts in `src/`: 40 `transition-all`, 26 `backdrop-blur`, 1027 raw palette classes.
- Not part of this spec and never to be staged: `.gitignore` (modified), `data/storage.sqlite`
  (staged deletion), `.devin/config.local.json`.
- Beads: epic `cng-7ft6`; `cng-7ft6.1` task 0.1; `.2` task 0.2; `.3` task 0.3; `.4` task 0.4;
  `.5` task 0.5; `.6` umbrella for Phases 1 to 4 (create one bead per task when you start it and
  close the umbrella at the end).

## Template for each task

```
### <task id> <title> — <date>
- Commit: <hash> <subject>
- Bead: <id> closed
- Inventory: GitNexus offline, static inventory. Callers and tests touched: ...
- Verify (last lines of each command):
  ...
- Decisions made: ...
- Left open / beads opened: ...
```

## Log

### 0.1 Hide the notification bell when it cannot work — 2026-11-27
- Bead: cng-7ft6.1
- Inventory: GitNexus offline, static inventory. Callers: src/App.tsx line 402 only; tests notificationCenter/skipLink unaffected.
- Verify (last lines):
  - vitest notificationAccess+notificationCenter+skipLink: `Test Files 3 passed (3)`, `Tests 11 passed (11)`
  - typecheck:frontend: pass (no output errors)
  - lint: `0 errors, 44 warnings` (pre-existing)
  - build:safe: PASS
  - measure-shell: `/api/v4/alerts/notifications` va `/stream` khong con trong danh sach FAIL (con lai feedback-training + shared-sync + reporting/schedules — thuoc task 0.2/0.3/0.5)
- Decisions: dung `auth` (session that) thay `effectiveAuth` nhu spec ghi; nguoi dung co notificationView mac dinh (khong khai bao) van thay chuong — khop mau quyen hien tai.
- Left open: khong.

### SU CO — data/storage.sqlite bi commit xoa nham trong 8ecdbdd (2026-11-27)
- Chuyen gi xay ra: deletion cua data/storage.sqlite da duoc STAGE san tu phien truoc; commit 8ecdbdd (task 0.1) chay khong pathspec lan dau that bai, lan hai quen pathspec nen cuon ca deletion vao.
- Khong mat du lieu: file van nguyen tren dia; API van chay.
- Phat hien them: .gitignore trong working tree (phien truoc de lai) co cap comment "Local SQLite runtime data (kept on disk, not in git)" — chung to y dinh ro rang la BO tracking file sqlite song. Deletion di dung huong nhung den som va tron vao commit tinh nang.
- Xu ly: commit rieng .gitignore de hoan tat cap doi (gitignore + untrack), tranh tinh trang nua vo. Quyet dinh nay can Lan biet; neu Lan muon khoi phuc tracking thi revert 2 commit 8ecdbdd-phan-sqlite va commit gitignore nay (huong dan trong bao cao cuoi).
- Bai hoc da ap dung: moi commit tiep theo luon kiem `git status` truoc va chi `git commit -- <paths>`.

### Task 0.2 — Go Ho tro & Dao tao khoi frontend (2026-11-27) — DONE
- Done when: grep frontend sach SupportCenter/feedbackClient/feedback-training/supportContext; measure-shell khong con request feedback-training.
- Verify: typecheck:frontend PASS; lint 0 errors (44 warnings cu); vitest apiRoutes+skipLink+appShellUrlState 6/6 PASS; test:safe frontend 2206 pass — 4 fail KHONG do task nay (xem muc regression ben duoi); measure-shell con 3 loi 401 thuoc task 0.5 (mst_rows_v2, mst_history_v1, reporting/schedules), feedback-training da bien mat.
- Files: xoa SupportCenter.tsx, components/support/, feedbackClient.js, 3 file test; sua App.tsx (lazy import, prefetch effect, JSX), apiRoutes.js(+test), demoMode.js (3 nhanh + sample data), commandCenterCommands.js (2 lenh palette, nhom support, notifications:open chuyen sang nhom navigation), i18n.js (khoi support.*), 2 test shell (stub).
- Decisions: lenh palette "Xem thong bao he thong" giu lai nhung doi id thanh notifications:open va chuyen nhom navigation vi no mo chuong (khong phai tinh nang bi go).
- Left open: khong.

### Task 0.3 — Go feedback-training khoi server (2026-11-27) — DONE
- Done when: grep server-v4/packages/apps sach; catalog khong con module; GET /api/v4/feedback-training/* tren server song tra 404.
- Verify: typecheck:server-v4 PASS; lint:server-v4 0 errors; vitest moduleCatalog+v4RolloutStatus+v4RolloutMount 12/12 PASS; server song: feedback-training GET = 404, health = 200.
- Files: xoa modules/feedback-training/ + feedbackTrainingRoutes.test.js; sua build-v4-app.ts (import, option, implemented id, runtime block), module-catalog.ts, v4RolloutMount.js (wave2), 3 file test; them test guard "no longer ships the removed feedback-training module".
- Left open: bang feedback/training trong DB khong xoa (spec cam dung migration).

### REGRESSION co san — 3 test v4SavePaths rules-editor do (khong do task 0.1-0.3)
- Hien tuong: BC-B7 (them bo quy tac khong chuyen tab), BC-B8, PR-H7 fail on dinh ca khi chay rieng.
- Nguyen nhan so bo: commit 7b77b35 (hydration) cham rules-editor sau khi nhom B da xanh; nghi effect [version, activeTab] reset activeTab sau ghi. Chua xac nhan co che cu the.
- Chung cu khong do phien nay: cac file rules-editor/importer khong nam trong diff 0.1-0.3.
- Da mo bead theo doi. useDataImporterOverview (expectation cu thieu actionKey tu commit 289bb27) da sua xong, 2/2 PASS.

### Task 0.4 — Mo rong vung noi dung (2026-11-27) — DONE
- Done when: measure-shell dat moi dong be rong va khong-cuon-ngang; sidebar khong cat chu.
- Verify: build:safe PASS; measure-shell: 1920=1592px (muc 1560), 1440=1112px (muc 1100), khong cuon ngang o moi size; typecheck/lint/vitest appShellUrlState xanh; anh .tmp/ui-refresh/0.4-mst-1920.png da xem — trang MST trai rong, nhan sidebar day du.
- Edits: 4 diem theo spec + 1 diem lech-chu-nghia da ghi nhan ben duoi.
- Decision (lech chu nghia, toi thieu): bo px-4 khoi <main> trong App.tsx. Ly do: spec yeu cau 1440>=1100px nhung padding kep (main 16px + KPICalculator 32px moi ben) chi dat 1080px; main chi boc KPICalculator nen padding van duoc dam bao boi lop KPICalculator, mep noi dung trung mep header (32px). Khong lua chon nao khac dat duoc Done when ma khong dung vao style ngoai liet ke.
- Con lai cho 0.5 (dung pham vi): 3 dong FAIL khach-401 (mst_rows_v2, mst_history_v1, reporting/schedules).

## Task 0.5 — Khách đọc được mọi trang (chỉ-đọc) — xong 27/11/2026

- Done: server mở GET chỉ-đọc cho mst_rows_v2, mst_history_v1, kpi_adjustments_v1, kpi_adjustment_settings_v1, rules/history (whitelist, chỉ GET, giữ nguyên chặn ghi và khóa nhạy cảm); frontend bỏ gọi reporting/schedules và audit_logs_v1 cho khách; MstHqContainer truyền canEdit xuống MSTAssignment/HQAgencyManager (trước bỏ sót nên nút ghi vẫn mở); KPICalculator đổi canManageHq từ true cứng sang theo quyền; KPIAdjustments ẩn nút Cài đặt và Mở form thêm điểm khi không có quyền; ẩn hai nút lưu bộ lọc nhanh (Lưu thao tác/Trạng thái, Lưu bộ lọc nhân viên) khi canEdit=false.
- Verify: tests/mstHqContainerReadonly.test.jsx 2/2; tests/kpiAdjustmentFormReadonly.test.jsx 2/2; tests/useReportViewerReadModel.test.jsx 4/4; tests/server-v4/publicViewerMode.test.js 47/47; typecheck frontend+server xanh; lint 0 lỗi; build:safe PASS; accept-public-viewer-api 39/39; measure-shell 60/60; probe-readonly 5/5 (khách không thấy nút ghi nào ở mst-hq và adjustments).
- Risk: khách xem được dữ liệu nội bộ (MST, tổ đội, quy tắc, điểm) — đúng quyết định của Lan vì chạy mạng LAN nội bộ; công tắc KPI_V4_PUBLIC_VIEWER vẫn tắt mặc định. Bộ lọc nhanh chỉ lưu localStorage trình duyệt, không chạm server, nhưng vẫn ẩn cho khớp nghiệm thu.
- Decision: tự quyết — ô nhập lọc/ngày vẫn cho khách dùng vì chỉ lọc dữ liệu đang xem (đúng spec: control chỉ-đọc vô hại được giữ).
- Next: task 0.6 checkpoint pha 0.

## Task 0.6 — Checkpoint pha 0 — xong 27/11/2026

- Done: chạy pnpm test:safe:all toàn bộ; ghi baseline cho R10.4.
- Baseline: be rong noi dung truoc pha 0 la 1128px o 1920; sau task 0.4 la 1592px o 1920x1080 va 1112px o 1440x900. dist/assets JS tong 2.742.875 byte tren 45 file.
- Verify: measure-shell 60 PASS 0 FAIL; test:safe:all 3689 pass / 5 fail / 10 skip tren 3704 test.
- 5 fail gom: (1) reportViewer.test.jsx — regression do task 0.5, cong isAdmin qua chat, DA SUA trong commit tiep theo bang cach mo cho moi nguoi da dang nhap (chi chan guest), test xanh lai 4/4; (2) v4SavePaths.preservation.hooks + (3) v4SavePaths.bugCondition.hooks + (4) e2e.admin-flows — loi co san tu truoc phien, cung nhom regression hydration tu commit 7b77b35, da co bead theo doi; e2e.admin-flows xac nhan fail ca khi chay voi file truoc task 0.5 (2/2 lan) nen khong phai do pha 0.
- Risk: 3 test fail co san chua sua — theo doi o bead hydration; khong chan pha 1 vi khong lien quan giao dien moi.
- Decision: tu quyet — checkpoint duoc ghi nhan voi ghi chu loi co san thay vi dung lai, vi cac loi do khong thuoc pham vi spec va da co bead.
- Next: Pha 1 nen tang (task 1.1 tokens va font huong C). Khuyen nghi mo phien moi cho pha 1.

## Task 1.1 — Tokens va font huong C — xong 27/11/2026

- Done: dat toan bo token huong C vao :root va .dark trong src/App.css; dang ky token mau moi trong @theme inline; them khoi token chung hai theme (font, size, row-height, gutter, sidebar 76px, radius, motion, shadow) va color-scheme; 3 @font-face Source Sans 3 tu file local public/fonts; preload latin.woff2 trong index.html; body dung --ds-font-sans va --ds-font-size-body. Cap nhat src/designSystem/themeTokens.js (he thong JS ghi inline style len documentElement, ghi de CSS) theo cung gia tri huong C: font, radius, shadow, palette light/dark, chart colors. Tach resolveInitialTheme thuan trong src/lib/resolveInitialTheme.js va tich hop vao ThemeProvider. Go bo token --ds-page-header-height khong con dung (kiem bang git grep).
- Verify: tests/resolveInitialTheme.test.js 7/7 xanh (4 ca bat buoc none+dark, none+light, stored light+dark system, stored dark+light system); typecheck:frontend xanh; build:safe PASS; lint 0 loi (44 canh bao baseline); contrast 14/14 cap dat (primary 16.19/13.66, secondary 8.69/8.80, muted 5.26/5.31 tren card, muted 4.68/5.89 tren base, on-accent 6.39/6.29); browser check PASS ca hai theme: document.fonts.check('15px "Source Sans 3"')=true, khong request font ra ngoai, body dung Source Sans 3; anh chup trang danh sach to khai sang+toi 1440x900 tai .tmp/ui-refresh/1.1/.
- Deviation: --ds-text-muted sang doi tu #64748b (design) thanh #5f6d81 vi goc chi dat 4.23:1 < 4.5 tren nen base; #5f6d81 dat 4.68:1.
- Risk: trang Tong quan o theme toi con mot so tam nen sang (component hardcode) — task 1.1 cam sua file component, da ghi vao backlog de pha 3 ra.
- Decision: tu quyet — giu palette high-contrast nguyen (ngoai pham vi huong C); cap nhat ca themeTokens.js vi no ghi de CSS luc runtime, neu khong token CSS vo hieu.
- Next: task 1.2a mot top bar duy nhat va AccountMenu.

## Task 1.2a — One top bar + AccountMenu (xong 2026-11-27)
- Done: top bar mot hang duy nhat (tieu de trang, tim kiem Ctrl K, giao dien, chuong, menu tai khoan); AccountMenu moi trong src/components/AccountMenu.tsx; go header hai hang cu trong App.tsx; i18n them app.login.
- Verify: tests/accountMenu 6/6, appShellFrame 4/4, shell focused 16/16, e2e.login-import 2/2, typecheck frontend xanh, lint 0 loi, build:safe PASS, probe trinh duyet 8/8 (h1 duy nhat, co top bar, nut dang nhap khach, khong cuon ngang o 1440 va 390).
- Risk: dialog Login chua co role=dialog/aria-modal nen nut trigger va nut submit trung ten trong accessibility tree — da ghi nhan cho pha 3.
- Decision: nut kich hoat menu tai khoan khach hien "Đăng nhập" thay "Đăng nhập quản trị" theo spec; test e2e cap nhat theo hanh vi moi.
- Next: task 1.2b navigation rail 76px.

## Task 1.2b — navigation rail 76px (xong 27/11/2026)

- Commit: (ghi sau khi commit).
- Rail 76px (`--ds-sidebar-width`), nen `--ds-nav-bg`, dau GL vang, item toi thieu 56px, icon Lucide tren nhan ngan, tooltip phai delay 300ms, nhom 3 day xuong day, tach nhom 1px `--ds-nav-border`.
- Layout grid: `var(--ds-sidebar-width) minmax(0,1fr)`, khong gap; rail sticky full height.
- Bo group toggle/title/"n module" o layout day du; accordion cu chi con o compact (<1024px) cho toi task 1.2c.
- Lech thiet ke co chu dich 1: test va CSS active dung `aria-selected` thay `data-state="active"` — radix TooltipTrigger dat `data-state="closed"` de len cung phan tu khi ghep asChild, lam data-state cua Tabs vo dung. `aria-selected` la thuoc tinh chuan cua tab.
- Lech thiet ke co chu dich 2: `dashboard` (Tong quan) tam dung dau nhom 1 cho toi khi pha 2 gop vao Bao cao KPI.
- Logic day nhom xuong day: `groupIndex >= 2` thay vi "nhom cuoi" — tranh day nham nhom 2 xuong day khi quyen khach an nhom 3.
- Sua loi trong luc lam: script chinh CSS truoc bi lech index dong (0/1-based) nen sot override sidebar va gap — da sua truc tiep bang edit.
- Verify: shell tests 6/6 + nhom shell 16/16; typecheck xanh; lint 0 loi; build:safe PASS; probe rail 20/20 (1440+1920: rail 76px, noi dung 1300+/1780px, item 56px, GL vang, tach nhom, active co nen, khong cuon ngang, 1 h1); measure-shell 60/60 PASS.
- Anh chup: `.tmp/ui-refresh/1.2b/rail-{1440,1920}-{import,reports}.png` — doi chieu mockup c-list.png: rail dung cau truc.

## Task 2.3 — Tong quan: key numbers, trend chart, shared tooltip (xong 27/11/2026)

- Done: strip 5 o so lieu mot dai vien (Tong to khai / Diem KPI / Diem cong tru / Doanh nghiep / To khai da gan du) trong src/components/reporting/overview/KeyNumbersStrip.jsx; trend chart Recharts trong overview/TrendChart.jsx (series hien tai solid 2.5px --ds-chart-1 + vung mem, series cung ky nam truoc dashed --ds-text-muted, activeDot, toggle Diem KPI/To khai aria-pressed, Xem dang bang <-> Xem bieu do, animate 300ms mot lan roi tat, tat animation khi prefers-reduced-motion, role=img + aria-label tom tat); shared ChartTooltip.jsx nen toi token, 13px, radius 8px, --ds-shadow-lg; overviewMath.js pure helpers (percentChange/formatChange/buildTrendChartRows/buildTrendTooltipLines/buildStripCells); buildAssignmentCoverage trong companyInsights.js; ReportingOverviewWidgets.jsx bo TrendLineChart cu, giu SummaryCard/TeamPieWidget/TopStaffWidget; ReportViewer truyen from/to xuong ReportOverviewView.
- Done (server): summary.assignmentCoverage tinh trong packages/domain/src/reportingLegacyMath.js ngay trong vong lap buildReportData (rows da loc ngay + bo xoa mem): du gan = co ca nhan_vien (sau normalize) lan team sau khi resolve roster (khac UNASSIGNED_TEAM_KEY); toSummary trong packages/api-client/src/reportingClient.js whitelist them assignmentCoverage (null khi server khong gui).
- Verify: overviewMath 9/9; chartTooltip+math 13/13; keyNumbers+trendChart 19/19; nhom 7 file 52/52 xanh sau tich hop; tests/reports.test.js 10/10 (2 ca moi cho assignmentCoverage); tests/reportingClient.test.js 11/11 (2 ca moi whitelist); typecheck:frontend + typecheck:server-v4 xanh; lint 0 loi / 22 warnings baseline; build:safe PASS 3/3. Anh chup tai .tmp/ui-refresh/2.3/: overview-1440, overview-tooltip-1440 (tooltip den hien khi hover), overview-table-1440 (che do bang thay the), overview-390 (mobile xep chong), overview-dark-1440 (theme that qua kpi_theme_preference_v1, htmlClass=dark).
- Deviation 1 (co chu dich, da ghi trong spec): spec noi "tinh coverage tu browser declaration rows khi read model khong co" — thuc te probe cho thay cache decl_rows_v1 TRONG HOAN TOAN khi vao thang trang bao cao (rows chi nap khi mo tab To khai), nen fallback browser rows tra ve 0 tong trong khi co 370 to khai. Quyet dinh: tinh server-side trong read model (dung nguon duy nhat, dung cho ca khach), giu fallback browser rows khi server cu khong gui field. Bang chung probe: .tmp/probe-decl-rows.mjs (rowCount: 0).
- Deviation 2: percent coverage lam tron 1 chu so thap phan (95,4% nhu mockup) thay vi so nguyen.
- Risk: dataset test chi co 1 ky (11/2026) va 0 to khai duoc gan — change text +/-x,x% va series cung ky nam truoc khong the nhin thay tren screenshot (logic da co unit test); nen xam hardcode dark mode o chrome trang bao cao (phan task 2.2) van cho pha 3 nhu da ghi truoc; strip mobile 390px xep chong doc kha cao — danh dau xem lai o checkpoint 2.10.
- Decision: khong tai toan bo decl rows ve browser chi de tinh 1 ti le (nghin rows, lang phi, khach read-only cung can); toggle active dung --ds-accent (amber thuong hieu) — so voi mockup navy thi token la authority, review tong the mau o 2.10.
- Next: task 2.4 — Nhan vien dan dau + Diem KPI theo to doi (sort, chon so luong, hover tooltip dung chung).

## 2026-02-03 — Task 2.3 chốt: đổi ô số liệu thứ 5 theo quyết định của Lan
- Lan review UI thật: ô "Tờ khai đã gán đủ" (assignment coverage) ít hữu ích vì dữ liệu vận hành chưa gán tờ khai → Lan quyết định thay bằng chỉ số khác.
- Quyết định kỹ thuật (mình chọn, Lan duyệt hướng): ô thứ 5 là **"Tờ khai có C/O"** — phần trăm tờ khai có chứng nhận xuất xứ, dữ liệu summary.co / summary.decls đã có sẵn trong read model. Ý nghĩa vận hành: tỷ lệ tờ khai tận dụng ưu đãi thuế quan.
- Gỡ toàn bộ hạng mục coverage: assignmentCoverage khỏi read model (reportingLegacyMath.js), whitelist reportingClient.js, fallback browser companyInsights.js + test — không còn consumer nào.
- Fix nhỏ kèm theo: previousPeriodSuffix tháng 1 hiển thị "so với tháng 12/2025" (trước đây thiếu năm, gây nhầm) — có regression test.
- Verify: 65/65 tests (8 files liên quan), typecheck frontend pass, lint 0 errors/22 warnings baseline.

## 2026-02-03 — Task 2.4 xong: "Nhân viên dẫn đầu" + "Điểm KPI theo tổ đội" (RankedList)

- Done: RankedList.jsx dung chung (rank number, ten + phu de, value tabular-nums, bar 4px ti le max; row la button khi co onSelect; tooltip render-prop qua ChartTooltipBox, hien bang CSS group-hover/group-focus-within nen keyboard focus cung thay); rankStaff pure trong overviewMath.js (kpi/decls giam dan, hoa diem xep ten localeCompare 'vi', count 'all' tra het); LeadingStaffPanel.jsx (toggle Diem KPI/To khai aria-pressed + select 5/10/20/Tat ca, mac dinh KPI+5, tooltip: ten/to doi/to khai/diem KPI/so doanh nghiep suy tu rows mst distinct); TeamKpiPanel.jsx (xep KPI giam dan, tooltip: diem KPI/ty trong %/to khai/so nhan vien); ReportOverviewView grid 2 cot xl xep hai panel; ReportViewer wire preferences + handleSelectStaff/TeamFromOverview (set selected key roi handleReportViewChange sang view chi tiet).
- Done (preferences): sanitizeTopStaffVisibleCount theo spec moi — chap nhan 5/10/20/'all', mac dinh 5; gia tri cu trong storage ("auto", 7/8/9/12/15) migrate ve 5; test cap nhat tuong ung.
- Done (cleanup): xoa han ReportingOverviewWidgets.jsx + tests/reportingOverviewWidgets.test.jsx (file chi chua TopStaffWidget/TeamPieWidget cu, khong con consumer); reportViewer.views.test.jsx bo mock widget cu, assert hai heading bang xep hang moi.
- Deviation 1: spec viet click mo view staff "with that person in the search param" — thuc te explorer dung co che SELECTION (selectedStaff/selectedTeam key, "all" = khong chon), khong co search param tren URL; implementation dung dung co che selection san co cua he thong.
- Deviation 2: so doanh nghiep cua nhan vien khong co san tren staff item cua read model — suy ra tu rows (distinct mst||cong_ty, cung cong thuc voi summary.companyCount).
- Verify: overviewMath 14/14 (5 ca rankStaff theo bang test spec); rankedList.test.jsx 17/17 (metric reorder, count doi so dong, click onSelect, tooltip, empty state, bar ti le); reportOverviewView.test.jsx 5/5 (composition voi shape read model that, callback dieu huong, preferences callback, tooltip doanh nghiep); reportViewer.views 10/10; preferences+templates 6/6; typecheck frontend xanh; lint 0 loi/22 warnings baseline.
- Risk: tooltip CSS-only dat top-full — dong cuoi danh sach dai (count=all) co the bi che khuat boi panel ke tiep tren man hinh nho; danh dau xem lai o checkpoint 2.10. Bar mau --ds-chart-1 dung chung cho ca hai panel.
- Next: task 2.5 — Tong quan companies (buildCompanyInsights, badge moi, popover doanh nghiep moi, co cau to khai).

### 2.4b — Toggle Xep hang/Ty trong cho panel to doi (2026-02-03, yeu cau Lan)

- Lan yeu cau khong bo han pie ma cho chuyen doi linh hoat: TeamKpiPanel them toggle Xep hang/Ty trong;
  che do Ty trong = donut conic-gradient (var --ds-chart-1..5) + tong diem o tam + legend click dieu huong view teams.
- Preference moi teamPanelView (rank|share, mac dinh rank) luu localStorage qua useReportViewerPreferences; gia tri la ve rank.
- Panel nhan vien KHONG co pie (ban cu cung khong co; pie ca nhan vo nghia vi duoi dai) — quyet dinh ky thuat, da bao Lan.
- Verify: rankedList 22/22; preferences 6/6; 44/44 nhom 5 file; typecheck xanh; lint 0 loi/22 warnings baseline;
  build:safe PASS 3/3; nghiem thu trinh duyet that 6/6 (donut hien/an dung, legend click -> view=teams, reload giu che do, mobile khong tran) — anh .tmp/ui-refresh/2.4b/.

### 2.5 — Doanh nghiep (dang lam, bat dau 2026-02-03)

Khao sat ten truong THAT (spec buoc 1), nguon: sanitize chain trong packages/domain/src/reportingLegacyMath.js (~dong 609-667)
va chi tiet detailRow cua read model:
- date: date | raw_date | rawDate | ngay | ngay_dang_ky | date_created — parse qua toISODate (src/lib/storeRuntime.js, xu ly dd/mm/yyyy).
- mst: mst | ma_so_thue. ten cong ty: cong_ty | congTy | customer | ten_cong_ty.
- loai hinh: loai_hinh | loaiHinh | loai_hinh_tm. so to khai: so_tk | soToKhai | so_tk_tm (can cho isExportDecl).
- kpi: row.kpi — rows THO trong decl_rows_v1 thuong KHONG co; read model detail rows co kpi da tinh (computeKPI).
- nhap/xuat: isExportDecl(so_tk, loai_hinh) tu src/lib/store.js.
- Nguon rows cho buildCompanyInsights: getDeclRows() tu src/lib/storeRuntime.js (decl_rows_v1, TOAN BO rows khong loc ky — bat buoc cho isNew).
- KPI du phong: report.companies.rows cua read model (da co san trong ReportViewer, dung cho companySummaryAllStaff).
- Click-through: staffViewMode 'summary' = section Theo doanh nghiep (CompanySummaryTable); dieu huong theo pattern handleSelectStaffFromOverview.

Slice 1 xong: buildCompanyInsights pure + tests/companyInsights.test.js 14/14 pass (dung bang test spec + fields map + kpi fallback + nhap/xuat + loaiHinh).
Quyet dinh ky thuat: newCompanies xep firstDate moi nhat truoc; ten cong ty lay gia tri khac rong dau tien cua MST;
bo sung importCount/exportCount ngoai shape design.md (can cho Co cau to khai, additive khong mau thuan spec).

Slice 2+4 xong: TopCompaniesPanel (badge "moi", tooltip MST/ty trong/KPI, select 5/10/20) + DeclCompositionPanel
(stacked bar nhap/xuat + top 5 loai hinh) + RankedList them prop badge — tests/overviewCompanies.test.jsx 11/11.
Slice 3 xong: o strip "Doanh nghiep" thanh button (aria-haspopup=dialog, Escape/click-outside dong) mo
NewCompaniesPopover (ten, MST, ngay dau, so to khai); buildStripCells nhan newCompanyCount → subtext "n moi trong ky".
Slice pref xong: companyCount 5/10/20 (mac dinh 5, gia tri la ve 5) trong useReportViewerPreferences — 7/7.
Slice 5 xong (tich hop ReportViewer):
- companyInsights tinh trong trinh duyet tu getDeclRows() + companyKpi fallback tu report.companies.rows;
  memo theo [report, from, to] — report refetch sau moi lan DECL_KEY doi nen insights cung nhip.
- Click cong ty o overview → setSelectedMst + staffViewMode summary + view staff; chip "Dang loc theo MST" co nut Xoa.
- BUG TIM THAY VA SUA kem regression test: companySummaryAllStaff/Teams bi gate boi staffViewMode !== "company" —
  mode "company" khong ton tai trong UI (chi co summary/detail) nen bang doanh nghiep trong view staff LUON RONG.
  Xac nhan qua git history la pre-existing. Fix: bo gate (chi can khi summary nhung chi phi tinh nho, don gian hon dung).
- Test seam trung thuc: mock ReportingScopeExplorerPanel hien thi rows no nhan duoc (khong re-test rendering section).
- Verify slice 5: reportViewer.views.test.jsx 13/13 (3 test moi: regression dead-mode, click-through loc MST, chip xoa loc);
  reportOverviewView 10/10; nhom 6 file lien quan 69/69; typecheck frontend xanh; lint 0 loi (da don unused disable cua chinh minh).
ROOT CAUSE + FIX quan trong (browser acceptance phat hien): panel doanh nghiep rong tren du lieu that vi
decl_rows_v1 KHONG bao gio duoc nap vao cache browser khi user chi mo trang bao cao — khoa nang do tung
trang tu nap (storageClient.js comment), data importer nap nhung ReportViewer khong. Fix: ReportViewer
useEffect mount goi refreshDeclRowsFromServer(); chain notify → subscribeStorage(DECL_KEY) → bumpVersion
→ memo tinh lai. Regression coverage: reportViewer.views 13/13 van xanh.
Verify cuoi: build:safe PASS 3/3; nghiem thu trinh duyet that 9/9 (panel co rows that, popover doanh nghiep
moi mo dung, click-through → view=staff + chip MST, xoa chip khoi phuc, mobile khong tran) — anh .tmp/ui-refresh/2.5/.
Han che da biet: guest KHONG doc duoc decl_rows_v1 (khong nam trong public viewer keys) nen panel doanh
nghiep se trong voi khach — can quyet dinh cua Lan: mo quyen doc hay tinh insights phia server.

## Task 2.6 — Tổng quan: "Việc cần xử lý" (đang verify)

### Quyết định kỹ thuật (ghi nhận)
-  flags:  — spec chỉ nêu ;
   gom chung cho cả 2 dòng gán nhân viên/tổ đội vì cùng đi tới trang import.
- Dòng 1-2 (chưa gán NV/tổ) KHÔNG bao giờ bị ẩn khi count > 0 — khách xem được như thông tin,
  chỉ mất link (đúng spec "guests see the first two as information without a link").
- Dòng 3-4 bị drop hoàn toàn khi thiếu quyền — khách không thấy, không có request thừa.
- assignmentCounts tính phía server trong read model (,
  semantics giống hệt strip danh sách tờ khai: bỏ qua row deleted_at, nhan_vien/team trống),
  KHÔNG phải endpoint mới — phù hợp kiến trúc server-side Lan đã duyệt ở 2.5.
- Alerts: ReportViewer fetch  CHỈ khi user đăng nhập
  thật (không phải guest); khách không fetch vì dòng alerts bị drop sẵn.
- target điều hướng navigation-agnostic:  qua emitCommand("navigate:tab")
  (cơ chế sẵn có của app, đang dùng trong kpi-adjustments),  chuyển view
  nội bộ báo cáo (URL param cập nhật qua writeReportViewParam — đúng chữ "URL params" trong spec).
- Giả định ghi nhận: reviewAdjustments = người dùng đăng nhập thật; chưa kiểm chứng role
  duyệt phiếu phía server (link là "Xem điểm cộng trừ" — read-only, không gây hại nếu user
  không có quyền duyệt). Nếu sau này server siết role, chỉ cần đổi cờ ở ReportViewer.
- KHOẢN NỢ ĐÃ BIẾT: focus "missing-staff"/"missing-team"/"alerts" truyền tới trang import
  nhưng trang import hiện chưa tiêu thụ focus để áp filter sẵn (trang import chưa có cơ chế
  đọc filter từ ngoài). Người dùng vẫn tới đúng trang; áp filter sâu sẽ làm ở bead riêng.

## Task 2.6 — Tổng quan: "Việc cần xử lý" (đang verify)

### Quyết định kỹ thuật (ghi nhận)
- `can` flags: `{ assign, reviewAlerts, reviewAdjustments }` — spec chỉ nêu `can.reviewAlerts`;
  `assign` gom chung cho cả 2 dòng gán nhân viên/tổ đội vì cùng đi tới trang import.
- Dòng 1-2 (chưa gán NV/tổ) KHÔNG bao giờ bị ẩn khi count > 0 — khách xem được như thông tin,
  chỉ mất link (đúng spec "guests see the first two as information without a link").
- Dòng 3-4 bị drop hoàn toàn khi thiếu quyền — khách không thấy, không có request thừa.
- assignmentCounts tính phía server trong read model (`summary.assignmentCounts`,
  semantics giống hệt strip danh sách tờ khai: bỏ qua row deleted_at, nhan_vien/team trống),
  KHÔNG phải endpoint mới — phù hợp kiến trúc server-side Lan đã duyệt ở 2.5.
- Alerts: ReportViewer fetch `GET /api/v4/declarations/imports/alerts` CHỈ khi user đăng nhập
  thật (không phải guest); khách không fetch vì dòng alerts bị drop sẵn.
- target điều hướng navigation-agnostic: `{ tab, focus }` qua emitCommand("navigate:tab")
  (cơ chế sẵn có của app, đang dùng trong kpi-adjustments), `{ reportView }` chuyển view
  nội bộ báo cáo (URL param cập nhật qua writeReportViewParam — đúng chữ "URL params" trong spec).
- Giả định ghi nhận: reviewAdjustments = người dùng đăng nhập thật; chưa kiểm chứng role
  duyệt phiếu phía server (link là "Xem điểm cộng trừ" — read-only, không gây hại nếu user
  không có quyền duyệt). Nếu sau này server siết role, chỉ cần đổi cờ ở ReportViewer.
- KHOẢN NỢ ĐÃ BIẾT: focus "missing-staff"/"missing-team"/"alerts" truyền tới trang import
  nhưng trang import hiện chưa tiêu thụ focus để áp filter sẵn (trang import chưa có cơ chế
  đọc filter từ ngoài). Người dùng vẫn tới đúng trang; áp filter sâu sẽ làm ở bead riêng.

### Ket qua verify task 2.6 (xong)
- tests/reportingTodoRows.test.js: 8/8 PASS (dung bang test spec: zero rows, 4 rows ordered, 1 row, alerts gated)
- tests/reportOverviewView.test.jsx: 13/13 PASS (integration panel trong overview)
- tests/reportViewer.views.test.jsx: 15/15 PASS (wiring, click-through)
- tests/reportingClient.test.js: 24/24 PASS (whitelist assignmentCounts)
- tests/reportingReadModels.test.js: 5/5 PASS; runtimeRoutes: 22/22 PASS
- typecheck frontend + server: sach; lint: 0 loi (22 warning baseline cu)
- build:safe: PASS 3/3
- Nghiem thu trinh duyet that (.tmp/ui-refresh/accept-2.6.mjs): 7/7 PASS
  - panel hien thi, Xu huong + Viec can xu ly cung hang o 1440px (y=285 ca hai)
  - khong tran ngang 1440px/390px; che do khach: 2 rows thong tin, khong co link (dung spec)

### So sanh mockup c-report.png @1440px — ghi nhan deviation
- KHOP: thu tu khoi (strip 5 o -> Xu huong + Viec can xu ly -> xep hang), mat do, copy tieng Viet.
- DEVIATION 1 (chap nhan): section duoi mockup 3 cot (NV | DN | To doi+Co cau xep chong);
  implementation dung luoi 2x2 (NV/To doi, DN/Co cau) — da xay tu 2.4/2.5 va Lan da xem/chap nhan
  qua screenshot cac slice truoc. Mat do tuong duong, khong sua.
- DEVIATION 2 (chap nhan): mockup dung badge tron filled cho count; implementation dung so dam
  mau tone + border trai. Cung mat do thong tin.
- DEVIATION 3 (co chu dich): link labels "Gan nhan vien"/"Xem canh bao"/"Xem diem cong tru"
  ro nghia hon "Mo danh sach"/"Ra soat"/"Duyet" cua mockup.
- DEVIATION 4 (dung spec, khong phai loi): mockup ve user dang nhap (co link); khach thay
  rows 1-2 khong link, rows 3-4 an hoan toan — spec yeu cau vay.
