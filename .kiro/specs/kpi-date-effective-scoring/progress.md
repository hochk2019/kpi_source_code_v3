# Progress: KPI points by declaration date

Ledger of the run. After every task append: task id, bead id, commit hash, the last lines of each
Verify command, decisions taken under rule 5 of `tasks.md`, and anything left open.

## 2026-12-04 — spec written

- Lan's decisions: 1A (ngày tờ khai decides), 2A (every change of the rules in force asks the start
  date, default today), 3A (the past is frozen at go-live, no replay of earlier saves).
- Review facts used by the spec (probe on the test stack `kpi_cutover`, read only):
  one rule set (`rule-v2`, active, version 78, `applyFrom` 2026-12-02, 1 307 bytes);
  79 history snapshots over 3 days, largest 1 326 bytes; 375 declarations dated 2026-09-04 to
  2026-11-26, none without date.
- Technical decisions T1 to T16 are in `requirements.md` section 2. Two of them change visible
  behaviour and were reported to Lan with the spec: T9 (the set in force cannot be deleted any more)
  and T2 (a save from D replaces every rule period that starts on or after D).
- Next: task A1.

## 2026-12-04 — A1 pure module `ruleTimeline.js` (bead `cng-ot2n.1`)

- Files: new `packages/domain/src/ruleTimeline.js`, `ruleTimeline.d.ts`, `tests/ruleTimeline.test.js`.
- Red first: the test file failed with `Failed to resolve import "../packages/domain/src/ruleTimeline.js"`.
- Verify (run now):
  - `pnpm exec vitest run tests/ruleTimeline.test.js --maxWorkers=2` → `Test Files 1 passed (1)`, `Tests 26 passed (26)`.
  - Node import from the repo root → `exports: applyPlannedEntry,isYmd,normalizeRuleTimeline,planSupersede,resolveRuleEntry,resolveRuleForDate,ruleTimelineKey,timelinePeriods,vietnamYmd`.
  - `pnpm lint` → exit 0, `22 problems (0 errors, 22 warnings)` (baseline, none in the new files).
  - `pnpm run typecheck:frontend` exit 0; `pnpm run typecheck:server-v4` exit 0.
- Decisions under rule 5: `resolveRuleEntry` does not rely on the order of its input (it scans for the
  latest start date), so a caller that forgets to normalise still gets the right entry;
  `applyPlannedEntry` with an invalid start date returns the timeline unchanged (the entry is dropped
  by `normalizeRuleTimeline`). Extra tests beyond the design tables: `isYmd`, `resolveRuleForDate`,
  `applyPlannedEntry`, `ruleTimelineKey`, no mutation of the input.
- Open: nothing.

## A2 — migration 019 + store (2026-12-04)

- Done: migration 019 (bang kpi_rule_timeline + 2 chi muc unique mot phan) da dang ky; module chung
  postgresKpiRuleTimeline.ts; uow them readTimeline/appendTimelineEntry; readCollection cua uow va
  bo doc async tra kem timeline; SQLite/noop: timeline []; tests/server-v4/kpiRuleTimeline.store.test.js (7 ca);
  registry test 019; cap nhat postgresKpiRulesAsyncReader.test.js theo hanh vi moi (co timeline).
- Verify (chay luc hoan thanh):
  - vitest 8 file kpi-rules + migration: Test Files 8 passed (8), Tests 86 passed (86)
  - typecheck:server-v4 exit 0; lint:server-v4 exit 0
  - test stack: build exit 0; migration lan 1: MIGRATION_RESULT {"appliedCount":1,"actualVersion":19,"compatible":true,"allowsDataMigration":true,"runtimeRW":"verified"};
    lan 2: {"appliedCount":0,"actualVersion":19,...} — luy dang, khong con gi de ap
- Decision: tap mo dau giao dich chi doc bo quy tac (khong doc timeline) de khoi phat sinh query thua;
  timeline doc rieng qua readTimeline/readCollection cua uow. noop store khong doi: runInTransaction
  cua no luon nem loi nen khong bao gio co uow. parseSnapshot/toIsoString dung chung trong postgresKpiRuleTimeline.ts
  de tranh import vong store <-> reader. Bo nho trong tests/helpers/kpiRulesMemoryStore.js se bo sung timeline o A3 khi service can.
- Regression fix (truoc commit): kpiRuleSetRoundTrip.property + v4SavePaths.preservation do bo gia pool
  chua biet bang kpi_rule_timeline (hoi quy do hanh vi moi co chu dinh: collection mang timeline). Da day
  mock tra [] cho cau timeline + cap nhat ky vong PR-S4 them timeline: []. Sau va: 9/9 test 2 file xanh.
- Next: A3 — moi lenh ghi doi bo dang ap dung deu ghi mot moc.

## A3 — done (commit pending)
- Test viet truoc: tests/server-v4/kpiRuleTimeline.service.test.ts, 11 ca theo bang test cua spec. RED 10/11
  (service chua ghi timeline), GREEN 11/11 ngay lan chay dau sau khi cai dat.
- Cai dat:
  - kpiRulesService.ts: saveRuleSet / activateRuleSet / deleteRuleSet / restoreCollection ghi moc timeline
    trong cung transaction qua uow.readTimeline() + uow.appendTimelineEntry(entry, supersededIds), dung
    planSupersede tu packages/domain/src/ruleTimeline.js. effectiveFrom: tu body (validate isYmd, sai -> 400)
    hoac mac dinh vietnamYmd(new Date()).
  - KpiRulesController.ts: activate endpoint doc effectiveFrom tu body. kpiRulesSchemas.ts: them effectiveFrom.
  - kpiRuleSetMutations.ts planDelete doi theo T9 (xoa bo dang ap dung phai day bo thay the len).
  - tests/helpers/kpiRulesMemoryStore.js: them state.timeline, readTimeline, appendTimelineEntry, tuy chon
    timelineError de mo phong loi ghi lich cho test rollback.
- T8 phat hien: luu bo dang ap dung dong dau applyFrom — Postgres store seed rule-v2 la active khi bang rong,
  nen property test round-trip va route test ky vong cu bi vo. Da cap nhat theo hanh vi moi co chu dinh.
- Verify: 66/66 (7 file kpi-rules) + route 16/16 + schemas/history/store/sqlite 29/29; typecheck server exit 0;
  lint server exit 0.
- Next: A4 hoac B1 theo tasks.md.

## B1 — done (commit pending)
- Test viet truoc: tests/reportingTimeline.test.js, 5 ca theo dung bang test cua tasks.md (4 ca bang +
  1 ca hieu nang 2000 dong x 2 moc, cau hinh giay phep 2000 ma de tin hieu thang nhieu). RED 4/5 dung
  ly do (chua co ruleMode, dong nao cung tinh theo bo hien hanh), GREEN 5/5 sau cai dat.
- Cai dat trong packages/domain/src/reportingLegacyMath.js: buildReportData nhan them ruleTimeline;
  chuan hoa bang normalizeRuleTimeline; moi dong resolve entry theo ngay dong do (resolveRuleEntry),
  rule thi du bang entry.rules, khong thi bo hien hanh; ban do giay phep dung lai theo tung entry id
  (Map, dung mot lan moi moc — khong tao lai moi dong). Output them ruleMode ("single"/"timeline")
  va rulePeriodsInRange (so khoang hieu luc cham vao [from,to], khong ky thi dem tat ca).
  computeKPI/computeLicenseSnapshot khong doi chu ky (T15). .d.ts cap nhat.
- Verify: 5/5 test moi; hoi quy reporting frontend 73/73 (11 file); server 22/22 (5 file dung
  buildReportData); lint exit 0; typecheck frontend + server exit 0.
- Quyet dinh: test hieu nang viet theo co che so sanh absent vs timeline voi nguong 1.5x+50ms —
  khong flake nho cau hinh giay phep lon khien duong khong cache cham gap hang chuc lan.
- Next: B2 — reporting service truyen timeline vao buildReportData, khoa freshness co ruleTimelineKey.

## B2 — reporting service truyền timeline (xong)

- `KpiRulesRepository.getRuleCollection()` giờ trả kèm `timeline`: rules trong từng mốc được chuẩn hóa bằng cùng `normalizeRuleSet` của sets (points chuỗi '0.5' -> số 0.5), rồi qua `normalizeRuleTimeline`; không có timeline thì trả mảng rỗng.
- `ReportingSourceSnapshot` có thêm `ruleTimeline`; `getView` truyền timeline chỉ khi bộ được chọn trùng bộ đang áp dụng (không truyền ruleId hoặc ruleId = active id); chọn bộ khác để "xem thử" thì không kèm timeline — đúng bảng 5.3.
- `materializeMonthlyAggregateSnapshot` truyền timeline; `reportingAggregateBuilder` forward vào từng `buildLegacyReportData` của tháng; backend-shared `reportingReadModels` forward cả hai đường và lộ `ruleMode` + `rulePeriodsInRange` trong summary read model.
- Khóa freshness của snapshot tháng và `projectionState.owner` có thêm `ruleTimelineKey`: đổi lịch => snapshot cũ bị coi là cũ, materialize lại. Snapshot lưu trước B2 (không có khóa) tự mismatch một lần rồi tái tạo — hành vi mong muốn.
- Quyết định kỹ thuật: ruleId không tồn tại rơi về bộ active (fallback sẵn có) nên vẫn kèm timeline — khớp nghĩa "xem theo bộ đang áp dụng".
- Hồi quy có chủ định: `postgresKpiRulesRoute.test.js` cập nhật kỳ vọng vì GET /api/v4/kpi-rules giờ trả kèm `timeline` (bổ sung, không phá vỡ).
- Kiểm chứng: test mới 6/6 xanh (đỏ 6/6 trước khi cài); hồi quy reporting 20/20 + projection 5/5 + kpi-rules 85/85 xanh; typecheck server + frontend 0 lỗi; lint server 0 lỗi.


## B3 xong (2026-01): licence reconcile dung quy tac cua ngay to khai

- `ActiveLicenseRules` co them `timeline` (optional): moi moc gom `{ entry, ruleSet la snapshot cua moc, stamp la <id>@<updatedAt> cua snapshot }`. Loader `createImportLicenseRules` dien tu `collection.timeline`; SQLite/khong co lich thi mang rong — he thong nhu truoc.
- `ReconcileOptions` co them `rulesForDate(ymd)`; `classifyLicenseReconcile` chon ruleSet + stamp theo ngay tung to khai khi co, nguoc lai dung bo dang ap dung nhu cu. `toClassifyOptions` chi bat cho import/keys/period/backfill khi timeline khac rong; `rule_change` co y KHONG dung lich (to truoc ngay ap dung da bi L3 bo qua, to sau do luon thuoc moc moi nhat).
- Dau ghi len moi to la dau cua snapshot da doi chieu to do (R4.1): `ReconcileChange` mang `ruleStamp`; service.write gom lo theo dau trong cung mot trang — khong lich thi moi to cung mot dau nen van dung mot loi goi moi trang nhu truoc, khong can doi store Postgres. To khong co ngay: du phong ve bo dang ap dung.
- Hoi quy co chu dinh: `licenseReconcileService.test.js` cap nhat ky vong loader (them `timeline: []`); `licenseReconcileRoutes.test.js` cap nhat sample (them truong `ruleStamp`). Ca hai deu la bo sung truong, khong pha vo.
- Kiem chung: test moi 10/10 xanh (do 10/10 truoc khi cai); hoi quy 7 file (plan/service/routes/store/search/import/kpiRulesService) xanh het; typecheck server 0 loi; lint server 0 loi.


## C1 xong (2026-01): client giu lich ap dung, danh sach to khai tinh theo ngay

- `normalizeCollection` giu `timeline`: ban chup rules cua moi moc qua `normalizeRule` (moc thieu rules giu nguyen de validate loai bo, khong fabricate thanh bo mac dinh), roi `normalizeRuleTimeline` sap xep. Export moi `loadRuleTimeline()` va `rulesForRow(row, { timeline, fallback, today })` = `resolveRuleForDate` theo ngay dong, khong hop le thi theo hom nay.
- `exportRuleCollection` khong kem timeline trong file JSON (lich thuoc may chu). `restoreRuleCollection` khong can doi: payload von chi gom version/activeId/sets.
- Hai hook `useDataImporterRowPresentation`/`useDataImporterRowEditing` nhan them param `rulesForRow` (ham, optional — khong truyen thi dung bo co dinh nhu truoc); controller `useDataImporterResultsController` doc lich + hom nay mot lan moi render roi truyen closure xuong ca hai hook. Khong memo: doc storage dong bo re, render lai von xay ra khi rows doi.
- Kiem chung: test moi 8/8 xanh trong tong 46/46 (do 7/7 truoc khi cai); hoi quy 2 hook + rules.test.js xanh; typecheck frontend 0 loi; lint 0 loi (22 canh bao cu).
- Chua co tac dung nhin thay: lich trong cache client chi xuat hien sau khi co lenh luu ghi moc (server tu A3 da ghi) VA collection tai lai tu server — ngay ca vay, dong nao cung can moc thi moi khac. Man hinh thay doi ro tu C2.


## C2 dang lam do (bead cng-3po9) — ghi chu thiet ke da chot

- Server T4 da kiem chung: lich rong thi lan luu dau ghi MOC GOC (rules cua bo dang ap dung TRUOC giao dich, effectiveFrom null). Xem truoc phia client phai lam y het: khi timeline rong, tu tong hop moc baseline {id:'baseline-preview', effectiveFrom:null, rules: savedSnapshot, savedAt:'z'} roi moi applyPlannedEntry. Nho do dong A (truoc ngay ap dung) khong doi diem — dung bang test spec (chi 1 dong doi).
- before resolver: rulesForRow(row, {timeline: baseTimeline, fallback: savedSnapshot, today}); after: rulesForRow(row, {timeline: planned, fallback: rule(draft), today}).
- summarizeRuleImpact nhan rule HOAC ham (row)=>rule cho moi phia — thay doi duy nhat, test cu nguyen.
- N (so dong doi diem) = dem dong co round1(after) != round1(before), tinh rieng trong hook.
- Warnings thu tu: (1) thay the: planSupersede khong rong -> "Lan luu nay thay quy tac dang ap dung tu dd/mm/yyyy." (ngay bat dau SOM NHAT trong cac moc bi thay); (2) qua khu: effectiveFrom < today VA N>0 -> "Diem KPI cua N to khai tu dd/mm/yyyy den nay se thay doi."; (3) tuong lai: effectiveFrom > today -> "Quy tac moi bat dau tinh tu dd/mm/yyyy; truoc ngay do giu quy tac hien tai."
- effectiveFrom state thuoc hook, reset = vietnamYmd(new Date()) moi lan requestSave mo dialog; khoi tao cung hom nay. Confirm disabled khi rong/khong hop le (isYmd false).
- handleSave truyen effectiveFrom CHI KHI collection.activeId === rule.id; rulesMutations.saveRules them effectiveFrom vao BODY POST (writeRuleSet), BO opts.applyFrom cu.
- buildRuleSaveMessage them effectiveFrom: co thi bo "tu dd/mm/yyyy" o ve doi chieu va KET THUC bang "Ap dung tu dd/mm/yyyy." — test cu ky vong "Da luu bo quy tac Rule v2." SE DO (hoi quy co chu dinh, can cap nhat ky vong theo ngay that hoac fake timers).
- RulesGeneralInfoPanel: bo input ngay; prop moi inForceApplyLabel (string|null). Derivation (dat trong src/lib/rules.js, ten buildInForceApplyLabel({timeline, applyFrom, today})): timeline khong rong -> entry phu hom nay: co ngay -> "Dang ap dung tu dd/mm/yyyy", baseline -> "Dang ap dung tu dau"; timeline rong -> applyFrom co thi "Dang ap dung tu <applyFrom>", khong thi null. Hook truyen null khi bo khong phai dang ap dung.
- RulesEditor.tsx phai noi day: dialog props effectiveFrom/onEffectiveFromChange/warnings + applyFrom cho PreviewLine dung effectiveFrom; panel prop inForceApplyLabel.
- Luu y da biet: previewReconcile server van dung applyFrom cu cua draft (chua theo effectiveFrom) — ngoai pham vi C2, ghi follow-up.
- Test hien co dang mock rulesModule.saveRules (spy tren rules.js — rules.js RE-EXPORT saveRules; hook import tu rules.js). Test case 6 mock tuong tu va kiem args.

## 2026-12-03 14:17 — C3 GREEN: day chuyen effectiveFrom cho moi lenh ghi (dang lam do)

### Trang thai: TEST MOI 7/7 XANH. Hoi quy useRulesEditorWorkflow 5 test vo CO CHU DINH (importAllRules gio mo hop thoai ngay thay vi confirm+restore thang) — dang cap nhat ky vong. CHUA COMMIT.

### Da xong trong phien nay
- **Sua loi day chuyen that (C2 bug)**: `rulesApi.js` gio chuyen tiep `effectiveFrom` trong body cua `saveRuleSet`/`activateRuleSet`/`restoreRuleCollection` — truoc do ngay tu hop thoai C2 KHONG BAO GIO toi may chu.
- `rulesMutations.js`: `setDefaultRule`/`restoreRuleVersion`/`restoreRuleCollection` nhan va chuyen tiep `effectiveFrom`.
- Component moi `src/components/rules-editor/RuleEffectiveDateDialog.jsx`: props open/title/description/confirmLabel/onConfirm(ymd)/onClose, ngay mac dinh hom nay gio Viet, reset moi lan mo, xac nhan khoa khi ngay khong hop le.
- `RuleImpactDialog.jsx`: them prop `confirmLabel` (mac dinh "Lưu và áp dụng"); khong hien PreviewLine khi preview idle/null (che do dat mac dinh khong xem truoc doi chieu).
- `RuleSaveBar.jsx`: prop `isDefaultRule` — nut Xoa khoa kem title "Hãy đặt bộ khác làm mặc định trước khi xóa bộ đang áp dụng." (design 6.3).
- `useRulesEditorWorkflow.js`: may trang thai `effectiveDateRequest` (hoi ngay cho restore-in-force/import-into-in-force/restore-collection); `impactMode` save|setDefault; `requestSetDefault` mo hop thoai tac dong (before=lich hien tai, moc goc tu noi dung bo DANG ap dung; after=lich+moc bo nay cham theo ban DA LUU); `confirmImpactDialog` phan phoi save/activate; xoa `handleSetDefaultButton`; `handleDeleteRule` chan bo dang ap dung; `runSimulation` baseline theo ngay to khai qua `savedRuleForRow` (design 6.4); import bo khac khong hoi ngay.
- `useRulesTestWorkspace.js` + panel: `resolveSavedRule` cham theo ngay to khai + nhan "Điểm hiện tại (theo ngày tờ khai)"/"Điểm theo bản đang sửa" khi bo dang ap dung.
- `RulesEditor.tsx`: noi day day du, bo handleSave khong dung.
- Copy keys moi: RULE_EFFECTIVE_DATE_DIALOG (restoreVersion/importCurrent/restoreCollection), RULE_SAVE_BAR.deleteInForceTitle, RULE_IMPACT_DIALOG.setDefaultConfirm ("Đặt làm mặc định"), RULE_TEST_WORKSPACE.colSavedInForce/colDraftInForce.

### Bay da gap (quan trong)
1. **Script cat chuoi bang indexOf("};")** cat nham vao giua template literal tieng Viet (chuoi chua `${fn()};` — co `};` ben trong). Da sua tay. Khong bao gio cat bang indexOf vao file co template literal — dung replace chuoi day du.
2. **`vi.restoreAllMocks()` xoa ca implementation cua vi.fn() thuong** (khong chi spyOn) — beforeEach phai `mockReset().mockResolvedValue(...)` dat lai implementation, neu khong test sau test dau bi confirm tra undefined.
3. File test C3 da viet lai hoan chinh: harness co nut select-tab-v2 (can thiet vi Dat mac dinh chi hien tren bo KHONG mac dinh), nut import-all dung fileEvent gia (mau cua useRulesEditorWorkflow.test.jsx), confirm label theo tung lenh, aria menu la "Thao tác khác".

### CON LAI de xong C3
1. Cap nhat 5 test hoi quy trong tests/useRulesEditorWorkflow.test.jsx (importAllRules gio can them buoc confirmEffectiveDateDialog sau khi mo hop thoai).
2. typecheck frontend + lint.
3. UI review muc 11 kpi-ui-craft (static pass).
4. So sach: tasks.md tick C3, task.md, bead C3 (CHUA TAO — kiem tra bd ready), bd:check.
5. Commit `git commit -F` — NHO kem theo loi lint 1 dong trong tests/ruleImpactDialogDate.test.jsx (bo import act thua, tu C2, da co san trong working tree).


---

## C4 — Man "Lich ap dung" trong panel lich su phien ban (xong, bead cng-pqne)

**Verify:**
- `pnpm exec vitest run tests/ruleTimelineRows.test.js --maxWorkers=2` — 5/5 xanh (RED truoc, dung ly do).
- Hoi quy 6 file (ruleTimelineRows, reportViewer, reportingRuleSelection, useRulesEditorWorkflow, ruleImpactDialogDate, rulesTimelineClient) — 87/87 xanh.
- `pnpm run typecheck:frontend` — 0 loi. `pnpm lint` — 0 loi, 22 canh bao cu y nguyen.
- ANH CHUP NGHIEM THU tren test stack (yeu cau Done-when): seed that qua API (luu rule voi effectiveFrom 2026-12-10, timeline tu 0 thanh 2 dong: baseline + moc), mo tab Lich su phien ban tren UI 4180, chup `.tmp/test-runs/c4-history-panel.png` va DOC ANH — muc "Lich ap dung" hien tren dau panel, hang moi nhat truoc: "Từ 10/12/2026 · nay / Rule v2 · phiên bản 80", hang goc "Từ đầu đến 09/12/2026 / phiên bản 79". Don sach xong: timeline ve 0 dong, noi dung rule khoi phuc nguyen trang (probe in ok:true).

**Quyet dinh ky thuat:**
1. `buildTimelineRows` la model thuan (ruleTimelineRows.js): timelinePeriods -> dong hien thi (periodLabel/ruleLabel/savedByLabel), moi nhat truoc. Panel chi mount khi mo tab history nen loadRuleTimeline() luon tuoi, khong can cache.
2. Dinh dang dong nguoi luu theo mau SAN CO cua panel (formatHistoryTimestamp, toLocaleString vi-VN: "15:26:27 3/12/2026") thay vi "dd/mm/yyyy HH:mm" nhu chu thich design 6.5 — chu dong chon nhat quan trong cung mot panel; neu Lan muon dung y design thi doi ca panel theo.
3. Nhan bo dang ap dung trong report them hau to "(theo ngay to khai)" — i18n key report.rule.activeSuffix, ap o ReportViewer.tsx (noi dung options), selector render o ReportingPanels.tsx.
4. File xuat/nhap quy tac JSON khong kem timeline — lich thuoc may chu (da co tu C1, xac nhan lai).

**Bay da gap (quan trong cho D1/D2):**
1. API test tren cong 5001 chay dist CU trong bo nho — save 200 nhung khong ghi timeline. Phai restart process API sau moi lan build lai server. Dau hieu nhan biet: kpi_rule_timeline van 0 dong sau save thanh cong.
2. expectedVersion cua PUT save la version LOGIC trong collection shared-sync (vi du 79), KHONG phai version_no cua bang kpi_rule_sets (la 1). Doc tu GET /api/v4/shared-sync/storage/kpi_rules_v2.
3. Login UI khong can form: ctx.request.post den /api/v4/auth/login qua UI origin (cookie) — mau openSession trong accept-save-paths-lib.mjs. Sau openSession phai login() lai cho api().
4. App khach (chua login) khong co gi trong localStorage — rules chi song trong cache bo moi tu shared-sync. Khong the seed localStorage cho probe.

**Nhan chung moi truong:** probe `.cutover/probe-c4-timeline-section.mjs` la harness nghiem thu hoan chinh (seed that -> chup -> don sach sach) — D2 nen tan dung lai thay vi viet tu dau.


---

## D1 — nghiệm thu API trên test stack (xong)

**Kết quả: `ok: true` — 19/19 PASS, counts trước = sau tuyệt đối.** Script: `.cutover/accept-rule-timeline-api.mjs` (chạy lại được, tự dọn sạch).

Output chính:
```
PASS baseline.staffRowsFound kpiA=1 kpiB=1
PASS save1.baselineOnce baselineCount=1 totalRows=2
PASS save1.Aunchanged 1 -> 1 | PASS save1.BplusPoint1 1 -> 1.1
PASS save2.supersededFlag row1210 sup=true, row1201 sup=false
PASS save2.Aunchanged 1 -> 1 | PASS save2.BplusPoint2 1 -> 1.2
PASS deleteInForce.409 code=last_rule_set
PASS cleanup.pointsRestored 0.4 | PASS counts.sameBeforeAfter (375/1628/105/0 ca truoc lan sau)
```

### Quyết định & thích nghi so với design mục 7
1. **Dùng ZB02 (giá 0.4 sẵn có) thay vì ZZT1** — bộ quy tắc thật trên test DB không có ZZT1; ZB02 có đúng giá trị khởi đầu 0.4 của design nên giữ nguyên được ngữ nghĩa kịch bản mà không cần save setup làm bẩn timeline.
2. **Số tờ khai A=999300000031, B=999400000032** — import cắt còn 11 số đầu (đã biết từ accept-reconcile); hai số của design cắt xuống trùng nhau nên phải tách ở chữ số thứ 11.
3. **KPI đọc qua `data.staff.items[].stats.kpi`** (không phải `staff.list`); mỗi tờ khai thử gán một `nhan_vien` duy nhất (ACCEPT-TL-A/B) nên KPI mức staff = KPI của đúng tờ khai đó. Import map `nhan_vien` → `staff_name_snapshot` hoạt động đúng.
4. **Assert theo delta (+0.1, +0.2)** thay vì giá trị tuyệt đối — chỉ có điểm license đổi giữa các save, cách này bền với mọi thành phần KPI khác.
5. 409 khi xóa bộ đang áp trên test DB bắn mã `last_rule_set` (test DB chỉ có 1 bộ nên guard "bộ cuối cùng" nổ trước) — đúng hành vi người dùng: không xóa được.

### Bẫy mới ghi nhận
- `kpi_rule_timeline.id` là **bigint** — pg trả về string; cleanup `id = any($1::bigint[])` (không phải text[]). Mảng rỗng vẫn đúng (xóa hết) nên không cần fallback.
- Baseline KPI của tờ 1 item + 1 license ZB02 là 1 (không phải 0.4) — điểm license chỉ là một thành phần; đây là lý do assert theo delta.


---

## D2 — nghiệm thu trình duyệt (xong)

**Kết quả: `ok: true` — 17/17 PASS, counts trước = sau tuyệt đối.** Script: `.cutover/accept-rule-timeline-ui.mjs` (Playwright 1 worker, một phiên admin; tự dọn sạch, chạy lại được).

Output chính:
```
PASS ui.editButtonVisible | PASS ui.zb02Edited
PASS ui.dialogDateVisible + dialogDateDefaultToday (mac dinh hom nay)
PASS ui.dialogHasImpactText — "Quy tac moi bat dau tinh tu 10/12/2026; truoc ngay do giu quy tac hien tai."
PASS ui.successMessage — "Da luu bo quy tac Rule v2. Da doi chieu lai 1 to khai, 0 to doi so giay phep. Ap dung tu 10/12/2026."
PASS ui.inForceApplyLine — "Dang ap dung tu dau" (dung voi dong ho test 03/12, truoc moc)
PASS ui.timelineSection + timelineRows — day du 2 dong trong tab Lich su phien ban
PASS ui.declListKpiMatchesReport — danh sach to khai: A=1.0, B=1.1
PASS api.reportKpiAfterSave — bao cao: kpiA=1, kpiB=1.1 (khop danh sach)
PASS counts.sameBeforeAfter (375/1628/105/0 ca truoc lan sau)
```

Anh chup kiem chung bang mat (`.tmp/test-runs/d2-*.png`): dialog tac dong hien dung bang
ACCEPT-TL-B Truoc 1 / Sau 1,1 / +0,1 con ACCEPT-TL-A giu nguyen; man hinh To khai co dung dong 999400000032.

### Quyet dinh & phat hien trong phien
1. **Modal "Thong bao" sau khi luu chan moi dieu huong** — phai bam OK truoc khi di tiep; day chinh la buoc "message" cua spec nen da them check noi dung modal.
2. **"Dang ap dung tu dau" la dung** cho dong ho test 03/12/2026 (truoc moc 10/12) — luat dang ap luc do van la baseline; design viet "tu dd/mm/yyyy" theo gia dinh hom nay sau moc.
3. **URL danh sach to khai la `?tab=import`** (khong phai `?section=import`) — theo mau accept-kpi-reconcile-ui.
4. **Danh sach to khai hien dau cham thap phan ("1.1") trong khi man bao cao dung dau phay ("1,1")** — khong nhat quan nhe ve dinh dang so Viet Nam; khong sửa trong pham vi spec nay, ghi nhan de Lan quyet co can chinh hay khong.
5. Nhan xac nhan dialog la "Luu va ap dung" (khong phai "Xac nhan").


---

## D3 — cong cuoi (DANG LAM, checkpoint giua chung)

Gate 1+2 xanh: lint 0 loi (22 canh bao cu nguyen ven); typecheck frontend + server-v4 sach exit 0.
Bead chot so (P3) da mo: cng-1bj5.

Gate 3 test:safe:all: FAIL 7 test / 5 file — TOAN BO la hoi quy co chu dinh cua C2/C3 ma cac phien truoc chua cap nhat (chung chi chay hoi quy 4 file, bo sot 5 file nay; hook pre-commit cung khong bat duoc):
1. v4SavePaths.preservation.hooks.test.jsx PR-H7 — ky vong confirm() xoa/khoi phuc; C3 da chuyen restore sang dialog ngay
2. rulesEditor.test.jsx 'giu duoc flow refresh lich su va khoi phuc phien ban' — cung flow restore moi
3. ruleImpactDialog.test.jsx x2 — nut xac nhan gio khoa khi chua co ngay (C2); harness render truc tiep chua dien ngay
4. rulesGeneralInfoPanel.test.jsx x2 — ky vong o input date trong panel; C2 da xoa co chu dich, thay bang dong chu read-only
5. v4SavePaths.bugCondition.hooks.test.jsx BC-B8 — dat mac dinh gio mo dialog tac dong truoc (C3)

Khong phai loi san pham — can cap nhat ky vong test dung nhu C2/C3 da lam voi cac file khac.
Log: .tmp/test-runs/20261203-171223-all (rest 292/292 PASS; server PASS; chi frontend shard co fail).
CON LAI cua D3: va 5 file test -> chay lai -> build:safe -> D1 lai -> dong cng-ot2n -> backlog/task.md -> bd:check -> go-live order.


---

## D3 — handoff giua chung (het ngữ cảnh phiên, state sach tren dia)

### Da xong trong phien nay
- Gate 1+2 xanh: lint 0 loi / 22 canh bao cu; typecheck frontend + server-v4 exit 0.
- Bead chot so P3 da mo: **cng-1bj5**.
- test:safe:all lan 1: 7 test do / 5 file — TOAN BO hoi quy co chu dinh cua C2/C3 chua cap nhat. rest 292/292 PASS, server PASS.
- **Da va xanh 2/5 file (9/9 test PASS, verify bang vitest chay that):**
  - `tests/ruleImpactDialog.test.jsx` — them prop `effectiveFrom: "2026-12-20"` + `onEffectiveFromChange: vi.fn()` vao harness renderDialog (dialog C2 khoa nut xac nhan khi ngay rong).
  - `tests/rulesGeneralInfoPanel.test.jsx` — 2 test viet lai: panel khong con input date (C2 design 6.4); assert `document.querySelector('input[type="date"]')` la null + dong read-only `inForceApplyLabel` hien dung.

### 3 file con lai — PHAN TICH XONG, chi can va theo huong dan

**Hanh vi hook hien tai (da doc useRulesEditorWorkflow.js):**
- `handleDeleteRule`: bo dang ap dung (`collection.activeId === rule.id`) thi RETURN THAM LANG — khong confirm, khong alert (nut Xoa tren UI da khoa kem giai thích). Bo KHONG ap dung van hoi window.confirm nhu cu. <=1 bo: alert "Khong the xoa bo quy tac cuoi cung."
- `handleRestoreEntry`: snapshot cua bo DANG AP DUNG → mo `effectiveDateDialog` (state `setEffectiveDateRequest`, copy `EFFECTIVE_DATE_COPY.restoreVersion`) THAY cho window.confirm; snapshot bo khac van confirm cu. Hook expose `effectiveDateDialog.open` + `confirmEffectiveDateDialog(date)` (mau dung: tests/useRulesEditorWorkflow.test.jsx da xanh 25/25 — COPY PATTERN TU FILE NAY).

**1. tests/v4SavePaths.preservation.hooks.test.jsx — test PR-H7:**
Harness: `renderRules(sets)` luon dat activeId='rule-v2'. Test cu goi handleDeleteRule (tren rule-v2 = ACTIVE → gio bi chan tham lang, khong confirm) + handleRestoreEntry(snapshot rule-v2 = active → gio mo date dialog, khong confirm). Vi vay confirm texts = [].
Cach va: viet lai test theo thuc te moi — (a) xoa bo dang ap dung: assert `mocks.confirm` KHONG duoc goi va `mocks.deleteRule` khong goi (day la hanh vi chan moi — dang assert); (b) restore phien ban bo dang ap dung: assert `result.current.effectiveDateDialog.open === true` va khi KHONG xac nhan thi `restoreRuleVersion` khong goi. Nen doi ten test cho dung (vd: "bo dang ap dung: xoa bi chan, khoi phuc hoi ngay — huy khong goi mutation"). Neu muon giu ca test cancel-confirm cu thi can xoa bo KHONG active (phuc tap hon, khong can thiet).

**2. tests/v4SavePaths.bugCondition.hooks.test.jsx — test BC-B8 (dong 261):**
Test ky vong sau khi dat mac dinh loi thi alert chua MSG_500. Gio "Dat mac dinh" mo dialog tac dong co ngay truoc (C3) nen luu khong he duoc goi. Can doc body test (probe bang file script — PowerShell an quote; tim `BC-B8` khong phai comment) roi them buoc xac nhan qua dialog: sau lenh dat mac dinh, cho `effectiveDateDialog.open===true` roi goi confirmEffectiveDateDialog(date) — xem harness cua file co expose nut do chua (chua — can them y nhu tests/useRulesEditorWorkflow.test.jsx dong 'confirm-effective-date').

**3. tests/rulesEditor.test.jsx — test "giu duoc flow refresh lich su va khoi phuc phien ban":**
Component test that: click "Khoi phuc" xong cho restoreRuleVersion duoc goi. Gio mo date dialog (RuleEffectiveDateDialog render that trong AppDialogProvider). Va: sau click "Khoi phuc", tim dialog ngay (input[type=date] hoac title tu EFFECTIVE_DATE_COPY.restoreVersion trong rulesEditorCopy.js — DOC COPY FILE DE BIET LABEL CHINH XAC), dien ngay/nhan nut xac nhan cua dialog, roi assertions cu chay tiep. Luu y test mock rulesModule — dialog la component that nen can tuong tac UI that.

### CON LAI cua D3 sau khi 3 file xanh
1. `pnpm exec vitest run tests/v4SavePaths.preservation.hooks.test.jsx tests/v4SavePaths.bugCondition.hooks.test.jsx tests/rulesEditor.test.jsx --maxWorkers=2` — phai xanh
2. Chay lai `pnpm test:safe:all` — paste output vao progress.md
3. `pnpm run build:safe` (KHONG bao gio dong thoi test) — paste output
4. Chay lai D1: `node .cutover/accept-rule-timeline-api.mjs` — can ok:true (test stack 5001/4180 + kpi-cutover-db dang chay)
5. Dong bead `cng-ot2n`; cap nhat task.md + docs/open-backlog.md; `pnpm bd:check`
6. Viet thu tu go-live vao progress.md: apply migration 019, deploy, khong gi khac (baseline do lan luu dau tien ghi — T4)
7. Bao cao Lan; commit; KHONG push.


---

## D3 — phan 2/2 (phien tiep tuc): va xong 3 file test con lai + BAT DUOC BUG THAT

### Bug that trong san pham (da sua cung phien, co test hoi quy)

Cua test `rulesEditor.test.jsx` bat ra bug that cua C3: **hai hộp thoại (tác động + ngày áp dụng) chỉ được
mount bên trong nhánh `mainTab === "active"` của RulesEditor.tsx**, trong khi nút "Khôi phục" nằm ở tab
"Lịch sử phiên bản". Hệ quả: Lan bấm "Khôi phục" một phiên bản của bộ đang áp dụng ở tab lịch sử thì state
hộp thoại bật nhưng component không render — **không có gì xảy ra trên màn hình**, lệnh khôi phục chết yên.
D2 không bắt được vì D2 chỉ đi flow lưu (xảy ra trên tab active). Sửa: đưa cả hai dialog ra cấp gốc của vùng
tab content — modal không phụ thuộc tab nào (Radix portal ra body sẵn, không đổi layout). Test component đã
vá chính là test hồi quy cho bug này.

### Ba file test đã vá (hồi quy có chủ định C2/C3)

1. `tests/v4SavePaths.preservation.hooks.test.jsx` — PR-H7 viết lại thành 2 ca theo hành vi mới: xóa bộ đang
   áp dụng bị chặn thầm lặng (không hỏi, không mutation); khôi phục phiên bản bộ đang áp dụng mở hộp thoại
   ngày, chưa xác nhận thì không mutation. Thêm ca bộ không áp dụng: bấm Hủy thì không xóa.
2. `tests/v4SavePaths.bugCondition.hooks.test.jsx` — BC-B8: `handleSetDefaultButton` đã đổi tên thành
   `requestSetDefault` ở C3; flow giờ qua hộp thoại tác động nên phải `requestSetDefault()` rồi
   `confirmImpactDialog()` trong **hai act() riêng** (state hộp thoại cần flush giữa hai bước — dính closure
   cũ nếu gom chung một act, lỗi này đã tốn một vòng chạy).
3. `tests/rulesEditor.test.jsx` — click "Khôi phục" xong phải xác nhận hộp thoại ngày ( nút "Khôi phục" trong
   dialog, scope bằng within(dialog) vì trùng tên nút ngoài panel ).

### Kiểm chứng trước cổng full

- 6 file cụm rules-editor: **60/60 xanh** (vitest run 6 file, exit 0).
- `pnpm lint`: 0 lỗi, 22 cảnh báo cũ nguyên vẹn.
- `pnpm run typecheck:frontend`: exit 0.

### Bẫy ghi thêm

- Khi gọi nhiều bước stateful của cùng một hook trong test, **mỗi bước một act() riêng** — gom chung một act
  khiến closure useCallback đọc state cũ (impactMode chưa kịp là "setDefault" nên confirmImpactDialog chạy
  nhầm nhánh lưu). Mẫu chuẩn đã có sẵn trong useRulesEditorWorkflow.test.jsx — nên nhìn mẫu đó trước.


---

## D3 — CONG CUOI: TAT CA XANH (2026-12-03, commit cuoi cua spec)

### Output tung cong (yeu cau "Done when")

**`pnpm lint`**: 0 errors, 22 warnings (canh bao co san tu truoc spec, nguyen ven).

**`pnpm run typecheck:frontend`**: exit 0, khong loi. **`pnpm run typecheck:server-v4`**: exit 0, khong loi.

**`pnpm test:safe:all`** — exit 0:

```
[server 1/2] PASS | test 712 pass, 0 fail, 1 skip
[server 2/2] PASS | test 819 pass, 0 fail, 0 skip
[frontend 1/4] PASS | test 1164 pass, 0 fail, 0 skip
[frontend 2/4] PASS | test 1522 pass, 0 fail, 0 skip
[frontend 3/4] PASS | test 770 pass, 0 fail, 0 skip
[frontend 4/4] PASS | test 781 pass, 0 fail, 9 skip
[rest 1/2] PASS | test 145 pass, 0 fail, 0 skip
[rest 2/2] PASS | test 147 pass, 0 fail, 0 skip
=== Tong tat ca: PASS | 8 lo | file 649 pass, 0 fail (649) | test 6060 pass, 0 fail, 10 skip (6070) | 369.6 s
```

**`pnpm run build:safe`** — exit 0:

```
[build 1/3 build:server-v4] PASS | 4.5 s
[build 2/3 vite build] PASS | 10.4 s
[build 3/3 build:server-v4 (lai)] PASS | 5.0 s
=== Build: PASS
```

**Chay lai D1** (`node .cutover/accept-rule-timeline-api.mjs`, API test da restart voi dist moi):

```
"ok": true, "passed": 19, "failed": []
counts before/after bang nhau tuyet doi: declarations 375, declaration_events 1628, declaration_license_codes 105, timeline 0
```

### Thu tu go-live (ghi theo dung tasks.md D3)

**Apply migration 019 (`server-v4/src/migration/files/019_kpi_rule_timeline.ts`), deploy, khong gi khac.**

Baseline cua lich ap dung KHONG can backfill: moc goc duoc ghi mot lan duy nhat boi LAN LUU DAU TIEN
co ngay ap dung (logic applyPlannedEntry, kiem chung D1: baseline ghi dung mot lan, cac lan sau chi them
moc moi). Truoc lan luu dau tien, he thong cham diem nhu cu (quy tac hien tai cho moi ngay) — dung y thiet ke.

### Ket thuc spec

- Bead `cng-ot2n` dong. Bead follow-up `cng-1bj5` (chot so — lock date requirements muc 4, P3) da mo tu truoc.
- 13/13 task A1-D3 xong. Spec hoan thanh.
