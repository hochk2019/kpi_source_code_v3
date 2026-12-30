# Progress ledger: kpi-reconcile-and-rules

Epic bead: cng-6y3v. Newest entry on top. After each task append: task id, commit hash, the last
lines of every Verify command, and anything left open.

## 30/12/2026 — Bố cục Bộ quy tắc và Excel một sheet (cng-hpcd)

- Mở tab **Bộ quy tắc** để chọn bộ và xem phiên bản, hiệu lực, nhóm loại hình, giấy phép, C/O và phân luồng.
- **Xuất Excel để in** mặc định chọn bộ đang xem. Chọn bộ khác trong hộp xuất. File lấy phiên bản đã lưu, có một sheet **Bộ quy tắc KPI**, khổ A4 dọc và lặp tiêu đề khi in qua nhiều trang.
- **Chỉnh sửa** và các thao tác ghi chỉ dành cho Quản trị viên có quyền **Sửa quy tắc KPI**. Giữ cách lưu theo ngày hiệu lực, xem trước tác động và cách tính điểm hiện hành.
- Kiểm tra kho thử cổng 4180 và API cổng 5001. Quyền Quản lý đọc được bộ và lịch sử, máy chủ từ chối xem trước tác động sửa. So sánh tháng 12 trước và sau đều có 2.509 tờ khai với 5.918,5 điểm KPI.

## 2026-12-02 - D7 done (bead cng-6y3v.18)

- Goal: bo cuc gon theo design 7.6 — moi nhom mot dong, hai bang giay phep canh nhau, bo o
  chon mac dinh trung, ten tab moi, vung soan <= 1000 px o 1440x900 (R8.5, F12).
- Caller inventory: handleSetDefault chi dung o RulesEditor -> RuleSetList (select mac dinh) va
  test hook; onSetDefault chi trong RuleSetList + tests/ruleSetList.test.jsx. Da xoa ca hai.
- Cai dat: CodeMultiSelect them showChips (mac dinh true; RuleGroupsTable va AgencyExcludeEditor
  truyen false, o ma loai tru cua giay phep giu chips); LicensePointTable va AgencyExcludeEditor
  thanh bang thuc (header, nut xoa icon X voi aria-label "Xoa ma ZB02"/"Xoa dai ly G&B"), dat
  canh nhau trong grid xl:grid-cols-2 cua RuleLicenseSection; RuleSetList bo select mac dinh va
  prop onSetDefault, nut doi thanh "Dat lam mac dinh" (copy); hook bo handleSetDefault;
  RulesEditor: tab "Bo quy tac"/"Thu tinh diem", cot editor max-w-5xl; sections co
  border-t pt; GeneralInfoPanel gop mot hang; siet padding bang nhom; bo cau chu thich dai ly.
- Su co trong qua trinh: script xoa handleSetDefault (PowerShell/node) xoa nham mot phan hook
  (mat handleSetDefaultButton/handleDeleteRule/exportCurrentRule va dau importCurrentRule) — da
  khoi phuc 4 khoi tu git HEAD va test lai; bai hoc: khong cat hook bang regex rong.
- Verify:
  - 17 file test lien quan: Tests 134 passed (134) (bang test D7: chips nhom an/ma loai tru hien,
    bang co header + nut xoa co ten ro, list khong con combobox wide + "Dat lam mac dinh", tab
    ten moi — do dung truoc khi cai dat).
  - node .cutover/measure-kpi-rules-height.mjs: {"contentScrollHeight":964,"viewport":900,
    "groupsHeight":235,"licenseHeight":343} — tu 1372 (truoc D7) va 1182 (sau vong dau) xuong
    964 <= 1000, dat Done-when.
  - Anh: .tmp/kpi-rules/d7/rules-{1440,390}-{light,dark}.png — 4/4, consoleErr=0, scrollW ==
    clientW ca hai do rong; da mo xem tung anh doi voi anh after (d6) va before.
  - typecheck:frontend exit 0; lint exit 0 (0 loi, 22 canh bao co san).
  - grep D2 tren RulesEditor.tsx + rules-editor: trong (G=1).
  - pnpm test:safe: PASS - === Tổng frontend: PASS | 4 lô | file 437 pass, 0 fail, 0 skip (437) | test 4108 pass, 0 fail, 9 skip (4117) | 307.4 s | RAM trống thấp nhất 10.3 GB
- UI skill review (muc 11): token ds-* dung, khong mau tho (grep); text mau dung token
  -ds-text (contrast >= 4.5:1); icon lucide (X, ChevronsUpDown), khong emoji; copy tieng Viet;
  nguoi dung ban phim: moi control la button/input that, popover Radix co focus; khong su dung
  animation/backdrop-blur moi. Tat ca chu moi cua man nam trong rulesEditorCopy (cac nhan nho
  cua bang giay phep la ten truong, giu nguyen vi chung la chu cu cua control).

## 2026-12-02 - D6 done (bead cng-6y3v.17)

- Goal: o ma giay phep va dai ly tim duoc ngay khi go, con tro khong nhay (R8.1-R8.4, F10, F11).
- Caller inventory: useRulesConfigState (RulesEditor + tests/useRulesConfigState.test.jsx);
  findRuleWarnings (RulesEditor + tests/ruleWarnings.test.js); LicenseCodeInput/AgencyInput chi dung trong
  LicensePointTable/AgencyExcludeEditor + tests/rulesEditor.controls.test.jsx. Giao dien giu nguyen nen
  khong phai sua caller khac.
- Cai dat: model/optionSearch.js (foldText + filterOptions, khong dau, khong phan biet hoa thuong);
  controls/OptionCombobox.jsx (chon 1 gia tri, loc ngay khi go, cho phep them moi, excludeValues, dedupe);
  LicenseCodeInput/AgencyInput viet lai tren nền OptionCombobox (props giu nguyen, LicenseCodeInput them
  excludeValues); LicensePointTable truyen excludeValues = cac ma da co dong rieng + key={index};
  AgencyExcludeEditor key={index}; useRulesConfigState them keywords (fullName, shortName, taxCode) + hint
  cho danh muc dai ly va them systemAgencyKeys (normalizeAgencyKey cua licenseSummary.js — cung kieu chuan
  hoa voi luat khop); ruleWarnings them tham so 3 tuy chon + kind agency_unknown (R8.4); RulesEditor truyen
  systemAgencyKeys (da chuyen block canh bao xuong sau destructure de het loi TDZ).
- Verify:
  - test: optionSearch 6/6, optionCombobox 6/6, ruleWarnings 7/7, rulesEditor.controls 14/14 (do dung truoc,
    gom 2 test focus moi dung cho buoc 1: truoc khi sua, input la DOM node khac va mat focus),
    rulesEditor 3/3; batch 17 file lien quan 129/129 xanh.
  - typecheck:frontend exit 0; lint exit 0 (0 loi, 22 canh bao co san).
  - git grep datalist -- src/components/rules-editor: chi con 4 dong cua RulesTestWorkspacePanel.jsx (dung Done-when; D9 xoa).
  - Nghiem thu UI tren stack thu: seed 2 dai ly demo vao danh muc (POST /api/v4/hq-agencies/catalog 201;
    lan dau 403 csrf_invalid vi thieu x-csrf-token, da them token). Probe Playwright: o ma go "z" ->
    danh sach chi con ZN02 (1 to); o dai ly go "g" -> G&B, G&B DEMO (kem ten day du), JNB DEMO. Anh:
    .tmp/kpi-rules/d6/d6-code-search.png va d6-agency-search.png. Da xoa 2 dai ly demo (200, 200) va file
    tam; so danh muc tra ve nhu ban dau.
- Quyet dinh: OptionCombobox tu loc (shouldFilter=false) vi mock command cua vitest.setup khong loc; dedupe
  gợi ý trong combobox giu hop dong cu cua AgencyInput; canAdd chi khi ma chua co trong gợi ý (neu da co
  thi chon tu danh sach); transformCustom cua LicenseCodeInput viet hoa nhu cu.

## 2026-12-02 - Spec bo sung R8 sau khi Lan thu man Quy tac KPI (chua code)

- Lan thu tren stack thu sau D5 va bao: giao dien chua gon; go ma giay phep / dai ly khong
  tim duoc; hoi Lich su phien ban co duoc toi uu khong va tab Kiem thu co con can khong.
- Kiem tra thuc te (khong sua code):
  - F10: probe vitest tam (da xoa) — sau khi go 1 ky tu vao o ma giay phep cua
    LicensePointTable va o ten dai ly cua AgencyExcludeEditor, input la DOM node khac va mat
    focus ("same node: false | focus: false" ca hai). Nguyen nhan: key cua dong chua chinh
    chu dang go. Loi co tu truoc nhom D; D3 giu nguyen control theo design 7.2.
  - F11: nguon goi y da lay tu he thong (useRulesConfigState) nhung hien qua datalist. Stack
    thu: decl_rows_v1 375 dong, 8 ma giay phep khac nhau, 0 to khai co truong dai ly;
    hq_agencies_v1 1 dong; danh muc dai ly 1 muc.
  - F12: node .cutover/measure-kpi-rules-height.mjs (1440x900):
    {"contentScrollHeight":1372,"viewport":900,"groupsHeight":364,"licenseHeight":599}.
    Tab dau van ten "Dang ap dung" (design 7.2 ghi "Bo quy tac") — sot cua D2.
  - F13: GET /api/v4/rules/history tra 12 ban, moi ban co id, ruleId, version, name, action,
    actor, savedAt, rules; rules.points khong ton tai o ca 5 ban moi nhat -> cot "Diem co ban"
    luon "—" va o "Xem" rong. Client bo actor/action/ruleId/version. "So voi ban truoc" cua D5
    so voi dong ke tiep, sai khi dong do thuoc bo quy tac khac.
- Da viet them: requirements.md R8 (bang F10-F14, 8 yeu cau, 1 quyet dinh mo ve tab Kiem thu),
  design.md 7.6, tasks.md nhom "Group D, second pass" (D6, D7, D8, D9), thu tu chay moi
  (… D5, D6, D7, D8, D9, E1, E2, E3) va bo sung kiem tra 4 cua E2.
- Quyet dinh mo cho Lan: tab Kiem thu — A giu va nang cap thanh "Thu tinh diem" (mac dinh, D9),
  B giu nguyen, C xoa.

## 2026-12-02 - D5 done (bead cng-6y3v.16)

- Goal: danh sach canh bao cau hinh phia tren thanh luu (R6.8), "So voi ban truoc" trong lich su
  (R6.9), token cho panel Kiem thu, xoa ba panel cu va test cua chung (R6.10, R6.11, design 7.5).
- Cai dat:
  - RulesEditor.tsx: typeCodeCounts (Map ma loai hinh -> so to khai tu getData()) +
    findRuleWarnings(rule, counts) -> danh sach canh bao khong chan luu, style warning
    (bg-ds-warning-soft, text-ds-warning-text, icon AlertTriangle); bo render RulesSimulationPanel.
  - RulesHistoryPanel.jsx: viet lai — nut "So voi ban truoc" tren moi ban tru ban cuoi danh sach
    (moi nhat truoc), mo RuleChangesDialog voi diffRuleSets(banTruoc.snapshot, banHien.snapshot);
    khach chi doc van so sanh duoc; token day du.
  - RulesTestWorkspacePanel.jsx: token (text-gray-* -> ds).
  - Xoa RulesConfigTabsPanel.jsx, RulesSimulationPanel.jsx, RulesApplyActionsPanel.jsx va 3 file
    test tuong ung.
- Mapping test cu -> test moi (yeu cau cua task):
  - rulesEditorConfigTabsPanel.test.jsx: cap nhat nhom loai hinh -> tests/ruleGroupsTable.test.jsx
    (D2); cau hinh giay phep (them ma, them dai ly) -> tests/ruleLicenseSection.test.jsx (D3);
    cong diem C/O -> tests/ruleBonusSection.test.jsx (D3).
  - rulesEditorSimulationPanel.test.jsx: mo phong KPI -> tests/ruleImpactDialog.test.jsx (D4) +
    useRulesEditorWorkflow luong luu (D4) — design 7.2 thay mo phong bang hop thoai tac dong.
  - rulesApplyActionsPanel.test.jsx: Luu/Khoi phuc/Xuat/Nhap/Xoa -> tests/ruleSaveBar.test.jsx
    (D4, ke data-testid import-rule-json / import-rules-collection); applyNow -> xoa theo
    design 7.4 (grep recalcFrom|applyNow trong).
- Verify:
  - tests/rulesHistoryPanel.test.jsx 4/4 va tests/rulesEditor.test.jsx 3/3 (canh bao 4 loai: ca
    canh bao dai ly sinh bang cach go ma dai ly ngay tren giao vi chuan hoa bo muc dai ly trong
    khi nap; khach chi doc khong co dieu khien ghi nao bat) — do dung truoc khi cai dat.
  - pnpm test:safe: PASS — 4 lo, file 435 pass 0 fail (435), test 4087 pass 0 fail 9 skip (4096),
    303.8 s, EXIT=0 (437 - 3 test file xoa + 1 file moi = 435).
  - pnpm run build:safe: PASS ca 3 buoc (build:server-v4, vite build, build:server-v4 lai).
  - pnpm run typecheck:frontend: exit 0; pnpm lint: exit 0 — 0 loi, 22 canh bao co san.
  - grep D2 tren src/components/RulesEditor.tsx + src/components/rules-editor: trong (GREP=1).
  - data-testid cua rules-editor truoc khi xoa (import-rule-json, import-rules-collection) van
    con trong RuleSaveBar.
  - Anh "after": .tmp/kpi-rules/after/rules-{1440,390}-{light,dark}.png — 4/4 anh, consoleErr=0,
    scrollW == clientW ca hai do rong; da xem anh 1440-light: bo cuc dung design 7.2.

### Checklist design 7.1 — AFTER (sau khi nhom D viet lai man hinh)

Bang chung: anh .tmp/kpi-rules/after/rules-1440-light.png so voi before (truoc D1).

- [x] Rule sets: select (danh sach trai / o chon o man hep), add ("Them bo quy tac"), delete
  (menu ⋯, khong phai cai cuoi), set active ("Dat bo dang mo lam mac dinh"), name, note.
- [x] Groups: title, description (cot Nhom), type codes multi-select (triggerLabel "A11, A12,
  +3 ma"), base points, points per item, tiers khi perItem=0 (nut "3 bac" mo TierEditor).
- [x] Licence: default points, excluded codes, points per code (LicensePointTable), exclusions
  per agency (AgencyExcludeEditor) + dong dem "371 to khai dang co ma bi loai tru · Xem trong
  To khai".
- [x] C/O bonus: on/off (checkbox "Bat"), points per declaration, points per line.
- [x] Apply: "Ap dung tu ngay" (o chon ngay), "Tinh lai khi luu" DA XOA dung design 7.4,
  save (Luu), reset (Hoan tac), export this set, import this set (import-rule-json),
  export all, import all (import-rules-collection), delete — tat ca trong thanh luu/menu ⋯.
- [x] Simulation: DA THAY BANG hop thoai tac dong (7.4) — dung y chinh sua cua checklist.
- [x] History tab: list, expand details, refresh, restore + MOI "So voi ban truoc" (7.5).
- [x] Test tab: test a stored declaration, test typed values (giu nguyen, chi token).
- [x] Read-only banner (PermissionBanner) + khach khong co dieu khien ghi nao bat (R6.11).

## 2026-12-02 - D4 done (bead cng-6y3v.15)

- Goal: thanh luu co dinh, hop thoai "Xem thay doi", hop thoai tac dong truoc khi luu bo dang
  ap dung, thong bao luu dung theo nhung gi may chu da lam; go "Tinh lai khi luu" (R6.3, R6.4,
  R6.5, F5, design 7.4).
- Caller inventory (truoc khi sua, rule 2):
  - saveRules: useRulesEditorWorkflow.js (handleSave, import bo dang mo), rules.js re-export;
    test: rules.test.js, automation.flows.test.js, useRulesEditorWorkflow.test.jsx,
    v4SavePaths.bugCondition(.hooks).test, v4SavePathsWriteGuard.property.test.
  - option recalcFrom: chi useRulesEditorWorkflow.handleSave (tu applyNow) va
    rules.test.js (2 test); applyNow: RulesEditor.tsx, RulesApplyActionsPanel.jsx(+test), hook.
- Cai dat:
  - src/lib/rulesApi.js: previewReconcile(ruleId, ruleSet) -> POST
    /api/v4/kpi-rules/sets/:ruleId/reconcile-preview { ruleSet }.
  - src/lib/rulesMutations.js: bo recalcFrom va recalcKPIFrom (audit giu, meta bo recalcFrom);
    them option returnResult (tra { ruleSet, licenseReconcile }, null khi may chu khong gui);
    them previewRuleReconcile(rule) (dung toWireRuleSet nhu luc luu); rules.js re-export.
  - model/ruleSaveMessage.js (moi): buildRuleSaveMessage (4 dong cua bang 7.4),
    buildReconcilePreviewText, buildReconcilePreviewError, buildDiscardChangesQuestion.
  - hooks/useRulesEditorWorkflow.js: bo applyNow; savedSnapshot doc lai theo version (truoc
    day stale sau khi luu); changes = diffRuleSets(savedSnapshot, rule), changeCount; requestSave
    (bo dang ap dung -> mo hop thoai tac dong + previewRuleReconcile; bo khac -> luu thang);
    handleSave dung returnResult va dung cau tu licenseReconcile; doi bo khi con thay doi hoi
    "Bo N thay doi chua luu?" (O lai / Bo thay doi); useUnsavedChangesGuard chan beforeunload.
  - RuleSaveBar.jsx, RuleChangesDialog.jsx, RuleImpactDialog.jsx (moi); RulesEditor.tsx thay
    RulesApplyActionsPanel bang thanh luu + hop thoai tac dong.
  - useAppDialog.tsx: them option cancelLabel (mac dinh "Huy", khong doi caller cu).
  - RulesApplyActionsPanel.jsx: bo checkbox applyNow (khong con render, D5 xoa file).
  - Sua loi cua chinh D2/D3: 4 lop mau khong co token that (text-ds-text-tertiary,
    hover:bg-ds-surface-hover, text-ds-destructive-text, bg-ds-surface) -> text-ds-text-muted,
    bg-ds-surface-muted, text-ds-destructive, bg-ds-surface-card. Phat hien khi kiem token cho
    thanh luu dinh day (bg trong suot se de len noi dung).
- Verify:
  - Bang test cua task (9 dong): ruleSaveBar 6/6 (dong 1, 2), ruleImpactDialog 5/5 (dong 3, 4),
    useRulesEditorWorkflow 20/20 (dong 3-9: mo hop thoai + preview voi ban nhap + saveRules mot
    lan; preview loi van luu duoc; 30 to tu 01/11/2026, 4 to doi; cau failed; bo khong active
    luu thang; luu loi giu nhap (test cu); "Bo 3 thay doi chua luu?"; beforeunload).
    Cac file moi do dung truoc khi cai dat.
  - rulesApi.test + rules.test: previewReconcile va returnResult do dung truoc, xanh sau.
  - Batch 13 file lien quan: Tests 105 passed (105).
  - git grep -n "recalcFrom|applyNow|tinh lai KPI tu" -- src tests: trong (GREP_EXIT=1).
  - pnpm run typecheck:frontend: exit 0.
  - pnpm lint: exit 0, 0 loi, 22 canh bao co san (canh bao moi exhaustive-deps cho version da
    giai thich bang eslint-disable-next-line co ly do).
  - pnpm test:safe: PASS - 4 lo, file 437 pass 0 fail (437), test 4088 pass 0 fail 9 skip (4097), 257.5 s, EXIT=0
  - Lan chay test:safe dau tien bat 1 hoi quy cua chinh task C3: tests/importWorkspace.copy.test.tsx
    ghim danh sach khoa copy, C3 them result.licenseReconciled va result.licenseReconcileFailed ma
    khong cap nhat (C3 chi chay test ten file, khong chay full suite). Da bo sung 2 khoa kem chu
    thich, chay lai 3/3 xanh roi chay lai test:safe tren cay cuoi.
- Quyet dinh ky thuat:
  - saveRules giu kieu tra ve cu cho moi caller; ket qua doi chieu chi tra khi returnResult —
    tranh doi hop dong cua ~10 test/caller va tranh dua truong licenseReconcile vao bo quy tac.
  - N cua cau xem truoc = changed + stamped + alreadyCurrent, cung cong thuc cau sau khi luu (C3,
    bang test D4) de hai con so khop nhau.
  - "Roi trang" = tai lai/dong tab (beforeunload qua useUnsavedChangesGuard co san); chuyen tab
    trong app khong mat du lieu vi KPICalculator giu tab Quy tac da mo (loadedTabs).
  - Hop thoai tac dong dong khi luu thanh cong; luu loi thi hop thoai giu nguyen kem cau may chu.
  - Panel Mo phong cu van render den D5 (D5 xoa, impact dialog da thay the).

## 2026-12-02 - D3 done (bead cng-6y3v.14)

- Goal: hai khu vuc moi "Giay phep" va "Thuong C/O" luon sua duoc truc tiep (bo nut but chi),
  kem dong dem to khai dang co ma bi loai tru (R6.1, R6.7, design 7.2).
- Cai dat:
  - RuleLicenseSection.jsx (moi): diem mac dinh, ma loai tru (CodeMultiSelect giu nguyen
    agencies khi doi codes), LicensePointTable, AgencyExcludeEditor, dong dem
    "N to khai dang co ma bi loai tru · Xem trong To khai" (link ?tab=import&importTab=list)
    chi hien khi N > 0.
  - RuleBonusSection.jsx (moi): checkbox "Bat" (goi onRuleChange voi bonuses.co.enabled), o
    diem moi to khai va moi dong, tooltip chu thich dong C/O.
  - RulesEditor.tsx: bo render ConfigTabsPanel (phan cua no da nam o RuleGroupsTable + hai
    section); tinh excludedDeclarationsCount tu getData() (licenseExcludedCodes.length > 0).
  - rulesEditorCopy.js: chu moi cho hai section; controls token refresh: AgencyExcludeEditor,
    LicensePointTable, CodeMultiSelect (text-gray-* -> text-ds-text-secondary,
    hover:bg-white/text-red-600 -> ds tokens).
- Verify:
  - 8 file test lien quan: Tests 32 passed (32) — truoc do do dung (2 file moi chua ton tai).
  - pnpm run typecheck:frontend: exit 0.
  - pnpm lint: exit 0 — 0 loi, 22 canh bao fast-refresh co san tu truoc.
  - grep mau tho/backdrop-blur tren 5 file cua task (2 section + 3 controls): trong (GREP=1).
- Quyet dinh ky thuat:
  - ConfigTabsPanel va test cua no duoc giu nguyen (khong render nua) cho den D5 xoa — tranh
    sua test chet; viec "chuyen" la chuyen UI soan thao sang section moi, controls dung chung.
  - Dong dem luon hien cho moi bo quy tac dang mo (khong phan biet active set) vi no dem theo
    du lieu to khai, khong theo bo quy tac — ghi nhan khac nhe so voi cau chu R6.7; bang test
    cua task chi doi so va link.
  - customPoints cua card cu khong co trong bang mau 7.2 va khong co test nao trong task —
    LicensePointTable chi quan ly codePoints (nhu truoc), khong them UI moi cho customPoints.

## 2026-12-02 - D2 done (bead cng-6y3v.13)

- Goal: bo cuc moi cua man Quy tac KPI — danh sach bo quy tac ben trai (o man hep la mot o chon),
  thong tin chung (ten, ghi chu, ngay ap dung, dong phien ban), bang nhom loai hinh sua truc tiep
  (R6.1, R6.2, R6.6, R6.10, design 7.2).
- Cai dat:
  - src/components/rules-editor/RuleSetList.jsx (moi): danh sach ben trai, huy hieu "Dang ap dung"
    va "Chua luu", nut them + o chon bo mac dinh + nut dat mac dinh (chuyen tu GeneralInfoPanel cu);
    duoi 640px thanh o chon (useNarrowScreen theo matchMedia).
  - src/components/rules-editor/RuleGroupsTable.jsx (moi): bang mot dong moi nhom, sua truc tiep
    diem co ban/moi muc hang qua RuleNumberInput, ma loai hinh qua CodeMultiSelect (triggerLabel
    "A11, A12, +3 ma"), bac qua TierEditor trong popover khi perItem=0 va co tiers.
  - RulesGeneralInfoPanel.jsx: chi con ten, ghi chu, ngay ap dung (input type=date, luu
    yyyy-mm-dd) va dong "Phien ban N · luu dd/mm/yyyy"; go bo set picker cu.
  - RulesEditor.tsx: luoi trai 240px + cot phai; dung <300 dong; ConfigTabsPanel them prop
    hideGroupsTab (mac dinh false, khong anh huong test cu); ApplyActionsPanel go bo o ngay ap
    dung (da chuyen ve GeneralInfoPanel, tranh hai o cung gia tri); rulesEditorCopy.js chua moi
    chu moi; RuleNumberInput them ariaLabel + token; CodeMultiSelect them triggerLabel (mac dinh
    nhu cu).
- Verify:
  - 6 file test lien quan: Test Files 6 passed (6), Tests 24 passed (24) — truoc do do dung:
    ruleSetList/ruleGroupsTable chua ton tai, generalInfo hop dong cu sai.
  - pnpm run typecheck:frontend: exit 0.
  - pnpm lint: exit 0 — 0 loi, 22 canh bao fast-refresh co san tu truoc.
  - grep mau tho va backdrop-blur tren 4 file cua task: khong co ket qua (GREP_EXIT=1).
- Quyet dinh ky thuat:
  - O ma loai hinh nhung truc tiep CodeMultiSelect (ban than la popover) thay vi popover boc ngoai:
    popover long popover gay loi jsdom va UX xau.
  - Huy hieu "Chua luu" chi cho bo dang mo khi dirty || savedVersion === null (chi bo dang mo sua
    duoc nen du de nhan dien).
  - Tests cap nhat ngoai danh sach task: rulesApplyActionsPanel (bo assertion ngay ap dung — tinh
    nang da chuyen nha, test moi o rulesGeneralInfoPanel) va rulesEditor (van ban phien ban moi).
  - "Dang ap dung" thay cho chu "Mac dinh" cu (R6.1); chuc nang dat mac dinh van con o danh sach.
  - Kiem tra "first editable control trong 220px dau" (R6.1) danh cho acceptance E1 bang do that.

## 2026-12-02 - D1 done (bead cng-6y3v.12)

- Goal: ba model thuan cua man Quy tac KPI — ruleDiff (so sanh hai bo quy tac), ruleImpact (tac
  dong len KPI theo nhan vien/to), ruleWarnings (canh bao cau hinh) — theo design 7.3 (R6.3, R6.4,
  R6.8). Kem buoc dau nhom D: chup anh before cua man hinh o 1440 va 390 px, sang va toi, vao
  .tmp/kpi-rules/before/ de D5 so sanh after.
- Cai dat:
  - src/components/rules-editor/model/ruleDiff.js: diffRuleSets(before, after) — moi truong cua
    design 7.3 (ten, ghi chu, ngay ap dung, tung truong nhom, giay phep, thuong C/O); so hien dau
    phay thap phan; ma loai hinh sap xep nen xep lai thu tu khong tao dong; nhom them/xoa thi phia
    thieu hien chuoi rong.
  - src/components/rules-editor/model/ruleImpact.js: summarizeRuleImpact(rows, savedRule,
    draftRule, computeKPI) — gop theo nhan vien va theo to, xep theo |diff| giam dan roi ten
    localeCompare('vi'), lam tron mot chu so thap phan chi o cuoi.
  - src/components/rules-editor/model/ruleWarnings.js: findRuleWarnings(rule,
    declarationTypeCodeCounts) — bon loai canh bao dung nguyen van cau cua design 7.3.
- Verify:
  - pnpm exec vitest run tests/ruleDiff.test.js tests/ruleImpact.test.js tests/ruleWarnings.test.js
    --maxWorkers=2: luc dau "3 failed (3), no tests" (module chua ton tai — do dung); sau cai dat
    "Test Files 3 passed (3), Tests 31 passed (31)".
  - pnpm lint: exit 0 — 0 loi, 22 canh bao fast-refresh co san tu truoc, khong them canh bao moi.
  - Probe before: node .cutover/shoot-kpi-rules-before.mjs — 4/4 anh chup duoc
    (.tmp/kpi-rules/before/rules-{1440,390}-{light,dark}.png), consoleErr=0 moi trang,
    scrollW == clientW o ca hai do rong (khong cuon ngang). Da xem anh 1440-light: man hinh hien
    tai render dung (tab Đang ap dung / Lich su phien ban / Kiem thu, the nhom 1-3, mo phong).
- Quyet dinh ky thuat:
  - Shape byTeam cua ruleImpact (design khong noi): [{ team, count, before, after, diff }] — cung
    truong voi byStaff nhung khoa la team; ghim bang test. Tie-break xep theo ten to.
  - Nhom duoc them/xoa: van sinh mot dong moi truong so sanh, phia thieu hien chuoi rong '' —
    design chi doi test them/xoa nhom chu khong noi dang hien thi; cach nay giu nguyen tac mot
    truong mot dong, de doc trong hop thoai thay doi.
  - Dau noi danh sach: ma loai hinh dung ", "; bac va diem-theo-ma dung "; " — theo dung vi du
    cua design; dai ly dung "<ten>: <ma1, ma2>".
  - Ma lap trong cung mot nhom khong tinh la "nam o hai nhom" (guard dedupe trong ruleWarnings).
  - Chup anh before dung cong cu accept hien co (openSession + theme qua localStorage
    kpi_theme_preference_v1) thay vi viet harness moi.

### Checklist design 7.1 — BEFORE (truoc khi nhom D viet lai man hinh)

Bang chung: anh .tmp/kpi-rules/before/rules-1440-light.png + ma nguon hien tai
(RulesGeneralInfoPanel, RulesConfigTabsPanel, RulesHistoryPanel, RulesTestWorkspacePanel,
RulesApplyActionsPanel, RulesSimulationPanel).

- [x] Rule sets: select, add ("Them bo quy tac"), delete (khong phai cai cuoi), set active
  ("Dat lam mac dinh"), name, note — co trong anh (select "Rule v2 / Mac dinh", nut Them) va
  RulesGeneralInfoPanel.
- [x] Groups: title, description, type codes multi-select, base points, points per item, tiers —
  cac the Nhom 1-3 trong anh; edit qua but chi mo editor trong RulesConfigTabsPanel.
- [x] Licence: default points, excluded codes, points per code table, exclusions per agency — tab
  "Giay phep & loai tru" cua RulesConfigTabsPanel (LicensePointTable, AgencyExcludeEditor).
- [x] C/O bonus: on/off, points per declaration, points per line — tab "Diem cong them".
- [x] Apply: "Ap dung tu ngay", checkbox "Tinh lai khi luu" (se xoa o 7.4), save, reset, export
  this set, import this set (data-testid="import-rule-json"), export all, import all
  (data-testid="import-rules-collection"), delete — RulesApplyActionsPanel.
- [x] Simulation — RulesSimulationPanel ("Mo phong KPI Thu" trong anh; se thay bang impact dialog).
- [x] History tab: list, expand details, refresh, restore — RulesHistoryPanel.
- [x] Test tab: test stored declaration, test typed values — RulesTestWorkspacePanel.
- [x] Read-only banner — co o RulesEditor cho khach.

## 2026-12-02 - C3 done (bead cng-6y3v.11)

- Goal: wizard import (Excel va ECUS) hien mot dong tong ket doi chieu giay phep trong man ket qua
  (R5.3, design 6.3).
- Cai dat:
  - src/components/importWorkspace/importWorkspaceTypes.ts: them LicenseReconcileSummary (mirror
    ReconcileSummary cua server) va truong licenseReconcile? trong ImportCommitResult, dat canh
    mstRegistration dung nhu task chi dan.
  - src/components/importWorkspace/importWorkspaceCopy.wizard.ts: hai cau copy moi trong result.
  - src/components/importWorkspace/importWizard/ImportResultPanel.tsx: khi result co
    licenseReconcile — co failed thi cau canh bao voi text-ds-warning-text kem huong dan vao
    Cong cu > Doi chieu lai ky nay; binh thuong thi cau tong ket voi
    total = changed + stamped + alreadyCurrent.
- Verify:
  - tests/importWizard.progress.test.tsx 16/16 xanh — 2 test moi do dung truoc khi cai dat:
    changed 4 + stamped 6 + alreadyCurrent 0 -> "Giay phep: da doi chieu 10 to khai, 4 to doi so
    giay phep."; failed -> cau canh bao dung nguyen van kem class text-ds-warning-text; test thu 3
    (khong truong licenseReconcile -> khong dong nao) la regression guard xanh san.
  - tests/importWorkspace.updatesDialog.test.tsx: Test Files 1 passed (1) — khong hoi quy.
  - pnpm run typecheck:frontend: exit 0 (tsc -p tsconfig.json --noEmit).
  - pnpm lint: exit 0 — 0 loi, 22 canh bao fast-refresh co san tu truoc, khong them canh bao moi.
- Quyet dinh ky thuat:
  - total = changed + stamped + alreadyCurrent theo dung so hoc cua bang test task (4+6+0=10) va
    khop cong thuc da xac nhan o bang test D4 (4+6+20=30): alreadyCurrent van la to khai da duoc
    doi chieu nen tinh vao so da doi chieu.
  - Khong them nhanh an dong khi total = 0 vi spec khong yeu cau (YAGNI); khi failed co mat thi
    nhanh canh bao thay the hoan toan cau tong ket, dung chu "or" cua design 6.3.
- Mo: khong.

## 2026-12-02 - C2 done (bead cng-6y3v.10)

- Goal: menu Cong cu co muc "Doi chieu lai ky nay" mo dialog xem truoc/xac nhan tren may chu; xoa
  toan bo co che doi chieu cu phia browser; nut "Luu chinh sua" chi bat khi thuc su co thay doi
  (R5.2, R5.4, T8, F9; design 6.2 + 6.4).
- Reader inventory cua duong xoa (design 6.4 yeu cau danh sach truoc khi xoa — da khao sat day du
  truoc khi xoa trong phien, paste lai day du tai day):
  - src/components/dataImporter/useDataImporterLicenseExclusions.js — hook goc cua co che cu,
    dinh nghia handleApplyLicenseExclusion + handleAutoApplyLicenseExclusion (da xoa cung test cua no
    tests/useDataImporterLicenseExclusions.test.jsx).
  - src/components/dataImporter/useDataImporterResultsSurface.jsx — import hook o dong 16, goi o
    dong 185-209, truyen handleApplyLicenseExclusion xuong resultsController (dong 262 cu), tra
    handleAutoApplyLicenseExclusion trong object ket qua (dong 301 cu).
  - src/components/dataImporter/useDataImporterResultsController.js — nhan param o dong 60 cu,
    chuyen tiep xuong selectionBulkActions o dong 295 cu. (Design 6.4 viet thieu mat xich nay.)
  - src/components/dataImporter/useDataImporterSelectionBulkActions.js — nhan param o dong 29 cu,
    map thanh onApplyLicenseExclusion o dong 104 cu. (Design 6.4 cung viet thieu mat xich nay.)
  - src/components/dataImporter/DataImporterSelectionActions.jsx — consumer cuoi cung: nut
    "Doi chieu giay phep" trong mang actions o dong 24-31 cu.
  - src/components/dataImporter/useDataImporterContainerProps.js — dong 456 cu truyen
    onAutoApplyLicenseExclusion vao createDataImporterListProps.
  - src/components/dataImporter/dataImporterListProps.js — nhan param va chuyen vao
    duplicateWorkflowControlsProps.
  - src/components/dataImporter/DataImporterDuplicateWorkflowControls.jsx — muc menu
    "Doi chieu KPI tu dong" o dong 44-58 cu.
  - Test readers: tests/useDataImporterContainerProps.test.jsx, tests/useDataImporterResultsController.test.jsx,
    tests/useDataImporterSelectionBulkActions.test.jsx (mock key chet), tests/dataImporterSelectionActions.test.jsx
    (ky vong nut cu), tests/dataImporterDuplicateWorkflowControls.test.jsx (nhan cu).
- Cai dat:
  - Slice 1 (checkpoint e61c032): licenseReconcileApi.js (previewReconcile/applyReconcile qua
    requestV4Json, route constants moi trong apiRoutes.js) + test 4/4.
  - Slice 2 (checkpoint e61c032): ReconcileDialog.jsx theo mau ReapplyDialog cua mst-periods, moi
    trang thai cua design 6.2 (xem truoc -> xac nhan -> 409 preview_stale xem lai -> 500 Thu lai),
    toan bo chu trong reconcileCopy.js; test 6/6 phu 6 dong dau bang test cua task.
  - Slice 3+4: menu moi render ReconcileDialog voi scope tu searchRange cua sessionController;
    onApplied = loadSavedRows({ bypassConfirm: true, preserveFilters: true }) qua
    handleReconcileApplied trong containerProps; popover dieu khien thu cong de dong khi mo dialog.
    Xoa toan bo chuoi cu trong inventory tren; don tiep phan lint danh dau unused (import computeKPI/
    extractLicenseCodesFromRowObj/extractAgencyKeys/normalizeAgencyKey/normalizeLicenseCode/
    computeLicenseSnapshot, param canAutoReconcile/getLicenseExcludeSetForRow/licenseAgencyExcludeMap/
    licenseExcludeSet trong resultsSurface, param rawRowsLength trong listProps).
  - Slice 5 F9: derivedCanSave trong dataImporterListProps gio tinh theo pendingEditCount tu
    rowDiffMap (thay vi rawRowsLength) — nut chi bat khi co it nhat mot dong dang sua do.
- Verify:
  - tests/reconcileDialog.test.jsx 6/6 — mo dialog xem truoc 1 lan dung range; willChange 0 chi hien
    cau thong bao + nut Dong; tick checkbox xem truoc lai voi includeManual; apply thanh cong dung
    expectedWillChange + toast sau khi xong + reload + dong; 409 preview_stale hien cau may chu +
    xem truoc lai + khong dong; 500 hien cau + Thu lai + khong toast khong reload.
  - tests/licenseReconcileApi.test.js 4/4 (URL, method, body, error shape).
  - tests/dataImporterDuplicateWorkflowControls.test.jsx 6/6 — mo dialog dung scope; muc an khi
    canAutoReconcile false / canEdit false (read-only, dong 7 bang test) / mode khac saved.
  - tests/dataImporterListProps.test.js 4/4 — F9: khong co rowDiffMap hoac rowDiffMap rong thi
    canSave false du rawRowsLength 10; co 1 dong diff thi true (dong 8 bang test).
  - Batch chuoi bi anh huong 58/58 (containerProps, resultsController, resultsSurface,
    selectionBulkActions, sessionController, editAccess, declMutationStore, listTab...).
  - git grep "useDataImporterLicenseExclusions|handleAutoApplyLicenseExclusion|Doi chieu KPI tu dong"
    -- src tests: khong con ket qua (Done when dat).
  - pnpm run typecheck:frontend exit 0.
  - pnpm lint exit 0 (0 loi; 22 canh bao fast-refresh co san tu truoc, khong con canh bao unused moi).
  - pnpm test:safe: PASS 428 file / 4008 test / 0 fail (luot xac nhan cuoi tren cay final, log
    .tmp/test-runs/20261202-144128-frontend). Luot dau 4006/4008 voi dung 2 fail da biet — xem duoi.
- Quyet dinh ky thuat:
  - Design 6.4 viet thieu 2 mat xich trung gian (resultsController, selectionBulkActions) trong danh
    sach xoa — bat buoc phai go thi grep Done-when moi sach; da ghi nhan va lam dung y do thiet ke.
  - Hai test lo sot tu C1 chi full suite moi bat duoc: (a) tests/importColumnIds.test.js pinning
    snapshot thieu cot reconcile — da cap nhat snapshot co chu dich kem chu thich ly do; (b) test
    uiPreferencesRoutes da sua tu phien C1. Day la bang chung gia tri cua viec Done-when doi
    pnpm test:safe day du thay vi batch ten-file.
  - canAutoReconcile van giu nguyen chuoi truyen vi no la co quyen manager gate muc menu moi, khong
    thuoc co che xoa; state licenseExcludeSet/licenseAgencyExcludeMap van giu vi phuc vu workflow
    trung-11 va hien thi snapshot giay phep, khong phai duong ghi doi chieu cu.
  - Popover menu dieu khien bang state thu cong (toolsOpen) de dong popover khi mo dialog — tranh
    hai lop noi chong nhau.
- Mo: khong con gi trong pham vi task. Viec nghiem thu tren stack that (UI preview) deffered theo
  thong le cua nhom C — Lan co the thu bang cach mo ky da luu, menu Cong cu -> Doi chieu lai ky nay.

## 2026-12-02 - C1 done (bead cng-6y3v.9)

- Goal: danh sach to khai co cot trang thai doi chieu, bo loc "Can doi chieu lai" va the tom tat;
  server search hieu needsReconcile (R5.1, R5.5; design 4.5 + 6.1).
- Files: dung danh sach task — declSearch.js, declarationsController.ts (+ DeclarationsRepository.ts,
  declarationsRoutes.ts de noi state tinh toan vao search), 3 module browser moi trong reconcile/,
  chuoi wiring useDataImporter* (controller, sessionFilters, derivedState, queryFilters, resultRows,
  resultsSurface, workflowSession, savedSession, overview, resultsProps, resultsController,
  TableResults/Header/Body, ListControlsPanel, importColumnIds, dataImporterConfig) va ImportListTab.
- Cai dat:
  - Server slice (da commit checkpoint truoc): filterDeclRows hieu needsReconcile qua context.reconcileStateOf
    hoac row.licenseReconcileState; repository tim kiem gan licenseReconcileState len tung dong bang
    licenseReconcileState() thuan tuy voi bo quy tac active; zod schema nhan needsReconcile.
  - Cot reconcile (id moi append sau licenses trong IMPORT_COLUMN_IDS — khong xep lai vi cau hinh nguoi
    dung tham chieu id): header + body render ReconcileStateBadge voi row + activeRule.
  - Bo loc: state filterNeedsReconcile khoi tao tu URL needsReconcile=1; chay qua sessionFilters vao
    baseFilterInputs/pageResetKey; server search them param needsReconcile=1; client filter dung context
    reconcileStateOf dong goi rowReconcileState(row, activeRule); chip "Can doi chieu lai" trong panel.
  - The tom tat: overview dem so to stale (bo qua hang xoa mem khi khong xem), chi hien the khi count > 0,
    actionKey needsReconcile; ImportListTab noi onToggle vao onFilterNeedsReconcileChange.
  - activeRule di tu controller (rules) qua sync bundle (spread props, khong can sua bundle) xuong
    workflowSession roi overview (activeRule) va qua resultsSurface xuong resultRows + resultsController.
  - loadSavedRows khong co preserveFilters thi reset filterNeedsReconcile cung cac filter khac.
- Verify:
  - tests/useDataImporterSessionController.test.jsx 6/6 (2 test URL needsReconcile).
  - tests/useDataImporterSavedSession.test.jsx 7/7 (preserveFilters giu filter / khong co thi reset).
  - tests/useDataImporterOverview.reconcile.test.jsx 3/3 (an the khi khong stale / hien count dung /
    khong dem hang xoa mem).
  - tests/importWorkspace.listTab.test.tsx 14/14 (toggle filter qua cardActions; khach chi xem van thay).
  - tests/reconcileState.test.js + reconcileStateBadge.test.jsx 16/16 (tu checkpoint).
  - tests/declSearch.test.js + server-v4 declarationSearchNeedsReconcile 10/10 (tu checkpoint).
  - Regression batch 120 file / 1531 test: luc dau 3 fail do exact-match contract moi (needsReconcile
    trong summaryStats, normalizedFilters, pageResetKey) — da cap nhat 2 file test cu theo hop dong moi,
    sau do 7/7 xanh khi chay lai; 1528 test con lai xanh nguyen.
  - pnpm run typecheck:frontend exit 0.
  - pnpm lint exit 0 (0 error, 22 warning fast-refresh co san tu truoc o file khac).
- Quyet dinh ky thuat:
  - Test wiring viet sau cai dat (vi wiring da hoan tat trong cung luot truoc khi test duoc bo sung) —
    khac voi thu tu red-first cua cac slice truoc; bu lai bang regression batch rong 120 file.
  - importLicenseRules tai dung trong declarationsRoutes de tinh state server-side; neu sau nay nhieu
    noi can thi tach loader dung chung.
  - Cot reconcile hien mac dinh voi moi vai tro (khong gate) dung test row 8 cua bang test.
- Mo: chua co cong cu "Doi chieu lai ky nay" tren UI (task C2); filter preset chua luu needsReconcile
  (presets van hoat dong nhu cu, khong regression).

## 2026-12-02 - B5 done (bead cng-6y3v.8)

- Goal: sua tay giay phep thi to khai duoc dong dau 'manual' (license_rule_stamp + license_reconciled_at)
  trong cung giao dich, de doi chieu tu dong khong ghi de (R3.4, T4; design 5.4).
- Files: sua postgresDeclarationsStore.ts + tests/server-v4/postgresDeclarationsStoreTransaction.test.js.
  Dung dung danh sach task, khong file nao khac.
- Cai dat:
  - Them UPDATE_DECLARATION_LICENSE_STAMP_SQL: UPDATE declarations SET license_rule_stamp = 'manual',
    license_reconciled_at = $2::timestamptz WHERE id::text = $1 AND deleted_at IS NULL.
  - patchDeclaration: ngay sau UPDATE chinh, neu shouldMarkLicenseManual(normalizedPatch) thi chay them
    lenh UPDATE dau thu 2 trong cung transaction, tham so [declarationId, timestamp cua patch]. Design 5.4
    cho phep "extend UPDATE_DECLARATION_SQL hoac them lenh thu hai" — chon lenh thu hai vi dieu kien ghi la
    tuy chon, diff nho nhat.
  - shouldMarkLicenseManual = shouldSyncLicenseCodes HOAC requestedFields chua 'licenses'. Day la diem
    mo rong co chu dich so voi cau chu cua design 5.4 ("shouldSyncLicenseCodes da noi du"): thuc te trong
    declarationsStore.ts, patch sua tay SO giay phep (licenses: 3) danh dau requested field 'licenses',
    KHONG nam trong shouldSyncLicenseCodes. Test cua task doi dung dieu nay (patch licenses: 3 -> mang dau
    manual), va y nghia nghiep vu R3.4 la moi sua tay giay phep deu phai duoc danh dau de doi chieu khong
    ghi de — ca sua so lan sua ma.
  - Duong batch cua sharedSyncDeclarationPatch.ts khong can sua: PostgresDeclarationsStore khong cai dat
    patchDeclarationsBatch nen batch roi ve patchDeclaration tung dong — mot cho sua lo tron ca hai duong,
    dung yeu cau design 5.4 ("applies to patchDeclaration and to the batch path").
  - SQLite store khong dong vao: task chi dat ten postgres store; SQLite la fallback khong co 2 cot moi.
  - Test harness createFakePool duoc mo rong CONG THEM mang clientFull (sql + params day du), khong anh
    huong test cu (chi doc clientLog/poolLog nhu truoc).
- Verify (output moi nhat):
  - vitest run tests/server-v4/postgresDeclarationsStoreTransaction.test.js: 9/9 passed
    (trong do 2 test dau manual do dung truoc khi cai dat; test nhan_vien xanh ngay vi dung la chua ghi dau).
  - vitest run tests/server-v4/postgresDeclarationsRoute.test.js + sharedSyncDeclarationPatch.test.js:
    2 file passed, 19/19 passed.
  - pnpm run typecheck:server-v4: exit 0.
  - pnpm run lint:server-v4: exit 0 (canh bao nen nhu cu).
- Khong chay test:safe:server toan bo: thay doi la 1 lenh UPDATE them vao trong 1 transaction, chi kich hoat
  khi patch cham truong giay phep; route test + shared-sync patch test da xanh. Rui ro hoi quy toi thieu.
- Mo rong ngoai task: sqliteDeclarationLifecycleStore.patchDeclaration chua dong dau manual (SQLite fallback);
  neu sau nay can tinh nang nay o che do SQLite thi mo bead rieng.

## 2026-12-02 - B4 done (bead cng-6y3v.7)

- Goal: luu/kich hoat/khoi phuc bo quy tac dang ap dung thi tu dong doi chieu giay phep tu ngay ap
  dung, ket qua nam trong response; them route chi-doc xem truoc doi chieu theo ban nhap (design 5.3).
- Files: sua kpiRulesService.ts, KpiRulesController.ts, kpiRulesRoutes.ts, build-v4-app.ts
  + 2 file test (kpiRulesService.test.js, postgresKpiRulesRoute.test.js). Dung dung danh sach task.
- Cai dat:
  - KpiRulesService nhan tham so constructor thu 3 tuy chon afterActiveRuleChange. saveRuleSet goi no
    sau khi giao dich commit, chi khi collection.activeId sau ghi trung ruleId vua luu (ke ca khi
    setAsDefault vua bat); activateRuleSet goi mot lan sau commit; restoreCollection goi khi tap moi
    co activeId. createRuleSet/deleteRuleSet khong goi (dung design) nhung van tra licenseReconcile:
    null cho hop dong nhat quan. Ket qua dat trong response truong licenseReconcile; null khi khong goi.
  - Callback duoc boc try/catch: neu no tu ném loi (ly thuyet — reconcileForRuleChange von khong nem),
    viec luu van thanh cong va licenseReconcile.failed la cau 'May chu gap loi khi doi chieu giay phep.'
    kem summary toan 0.
  - Route moi POST /api/v4/kpi-rules/sets/:ruleId/reconcile-preview, body { ruleSet: <nhap> }, dang ky
    truoc PUT /sets/:ruleId. Quyen: rulesEdit hoac accountManage (giong sua quy tac); thieu phien 401;
    che do SQLite (khong co licenseReconcileStore) tra 501 not_supported.
  - build-v4-app.ts: khi persistence.licenseReconcileStore ton tai, tao mot LicenseReconcileService
    (loader quy tac active) cho afterActiveRuleChange = reconcileForRuleChange; previewDraftRuleSet tao
    mot service tam voi loader tinh tra chinh ban nhap, dau 'draft' (khong dong nao alreadyCurrent),
    pham vi { kind: 'from', from: draft.applyFrom || null }, mode rule_change. Module kpi-rules khong
    import code declarations — moi noi dau tap trung o composition root.
  - Schema body nhap long leo (z.object({}).passthrough()): nhap do UI gui la bo quy tac day du, khong
    chat hon de tranh tu choi nhap hop le khi them truong moi. Ghi nhan: khong validate noi dung nhap.
- Test (TDD):
  - Service: 6 test moi do truoc (chua co constructor tham so 3) roi xanh 16/16. Phat hien them hop dong
    thieu: create/delete tra undefined thay vi null — da sra trong cung task (null khi khong goi).
  - Route: 2 test moi do truoc (404) roi xanh. Test 200 chung minh readCandidates nhan scope
    { kind: 'from', from: '2026-11-01' } tu applyFrom cua nhap, ruleStamp 'draft', applyChanges khong
    bao gio duoc goi (chi doc); test 403 chung minh staff bi tu choi va khong doc ung vien.
- Verify (output moi nhat):
  - pnpm exec vitest run tests/server-v4/postgresKpiRulesRoute.test.js tests/server-v4/kpiRulesService.test.js
    --environment node --maxWorkers=2 → Tests 32 passed (32).
  - pnpm run typecheck:server-v4 → exit 0 (loi duy nhat gap luc dau: kieu tra ve activateRuleSet thieu
    licenseReconcile — da sra ngay).
  - pnpm run lint:server-v4 → exit 0.
  - pnpm test:safe:server → PASS | file 153 pass, 0 fail | test 1486 pass, 0 fail, 1 skip | 71.4 s.
- Con mo / cho task sau:
  - Gia tri 'from' truyen nguyen dang draft.applyFrom (yyyy-mm-dd hoac ISO); design 5.3 viet dung nhu vay.
    Neu thuc te thay lech so sanh ngay khi nghiem thu nhom E thi xu ly o do.
  - Chua co nut UI goi reconcile-preview — viec cua nhom C/D.

## 2026-12-02 - B3 done (bead cng-6y3v.6)

- Goal: nhap Excel va dong bo ECUS tu doi chieu giay phep — dong moi da dung ngay trong preview,
  sau commit cac to them/cap nhat duoc doi chieu tren may chu (design 5.1, 5.2).
- Files: sua declarationsImportPlan.ts, declarationsImportService.ts, declarationsFileImportService.ts,
  declarationsRoutes.ts + 4 file test (declarationsImportPlan.test.ts, declarationsImportMstRegistration.test.js,
  declarationsFileImportRoute.test.js, postgresDeclarationsRoute.test.js).
  legacyCompatRoutes.ts KHONG can sua (constructor goi positional chi 3 tham so dau, hai tham so moi deu optional o cuoi).
  build-v4-app.ts KHONG can sua: tu B2 da truyen licenseReconcileStore + kpiRulesReader vao buildDeclarationsRouter,
  chi can noi lai ben trong router.
- RED->GREEN: 5 test do dau phien (response chua co licenseReconcile, plan chua ap dung luat) -> xanh sau implementation.
  Them test thu 6 (reconcileKeys nem loi bat ngo): do 1 ca -> xanh sau khi co helper bat loi.
- Quyet dinh ky thuat:
  1. Tham so moi cua DeclarationsImportService theo thu tu (assignees, mstDiscovery, licenseRules, licenseReconcile)
     — licenseReconcile dung cuoi dung design 5.2; licenseRules (design 5.1) dung truoc no.
  2. buildDeclarationImportPlan nap bo quy tac mot lan truoc vong lap; loi nap bi nuot thanh null (import khong hong, R3.5);
     chi dong MOI (khong co existing) duoc ap dung reconcileLicenseCodes + applyLicenseReconcileToRecord —
     tuyet doi khong doi mergeDeclarationRows va khong doi chieu dong cu trong plan (dung "not allowed").
  3. Helper reconcileLicenseKeysAfterCommit (dung chung cho ECUS va file): khong co port -> null;
     port nem loi bat ngo -> bat, log, tra summary failed voi cau "May chu gap loi khi doi chieu giay phep."
     de loi doi chieu khong bao gio lam hong commit (R3.2). Ban than LicenseReconcileService.reconcileKeys da khong nem.
  4. Trong buildDeclarationsRouter tao mot licenseReconcileService va mot importLicenseRules (createImportLicenseRules)
     roi truyen vao ca DeclarationsImportService lan DeclarationsFileImportService.
  5. Response commit (ECUS + file) co them truong licenseReconcile (summary hoac null). Ba test exact-match cu
     duoc cap nhat them "licenseReconcile: null" — thay doi hop dong co chu dich cua task, khong phai che loi.
- Verify output:
  - pnpm exec vitest run tests/server-v4/declarationsImportPlan.test.ts tests/server-v4/declarationsImportMstRegistration.test.js
    --environment node --maxWorkers=2 -> Test Files 2 passed (2), Tests 51 passed (51), exit 0.
  - tests/server-v4/declarationsFileImportRoute.test.js + postgresDeclarationsRoute.test.js -> 25/25 passed, exit 0.
  - pnpm run typecheck:server-v4 -> exit 0. pnpm run lint:server-v4 -> exit 0. pnpm run build:server-v4 -> exit 0.
  - pnpm test:safe:server -> Tong server: PASS | 2 lo | file 153 pass, 0 fail | test 1478 pass, 0 fail, 1 skip.
- Done when (stack thu, admin, probe tam da xoa): them ZZT1 vao ma loai tru cua bo quy tac active roi commit Excel
  to 999000000011 (nhanh TST, MST 0999000021, ma ZZT1,ZZT2):
  - preview: licenseCodes [ZZT2], licenseExcludedCodes [ZZT1], license_count 1 (dong moi da dung tu preview).
  - commit 200; licenseReconcile: checked 1, changed 0, stamped 1, failed null, ruleStamp rule-v2@2026-12-01T03:41:44.164Z.
  - DB sau commit: license_count = 1, ZZT1 is_excluded = true, ZZT2 is_excluded = false, stamp rule-v2@2026-12-01T03:41:44.164Z.
  - Da xoa to thu va khoi phuc rules_jsonb goc; so dong declarations truoc = sau: 375 = 375.
- Left open: khong co. Next: task B4 — luu bo quy tac active thi tu doi chieu (design 5.3).

## 2026-12-02 - B2 done (bead cng-6y3v.5)

(Ngay theo dong ho may hom nay; hai muc A3 va B1 ben duoi ghi 12-03 tu cac phien truoc.)

- Goal: may chu doi chieu giay phep theo yeu cau: store PostgreSQL (doc ung vien theo trang, ghi trong mot
  transaction), service (preview / apply / reconcileKeys / reconcileForRuleChange / markManual), hai route
  POST /api/v4/declarations/reconcile/preview va /reconcile.
- Files: tao postgresLicenseReconcileStore.ts, licenseReconcileService.ts, licenseReconcileRoutes.ts,
  importLicenseRules.ts (server-v4/src/modules/declarations/) + 3 file test; sua declarationsRoutes.ts,
  build-v4-app.ts va server-v4/src/persistence/runtimePersistence.ts.
- RED->GREEN tung lat: store (do: chua co module -> 14/14), service (do -> 22/22), routes (do 16/16 vi
  route chua ton tai -> xanh 16/16).
- Quyet dinh ky thuat (khac chu cua design/task, kem ly do):
  1. runtimePersistence.ts KHONG co trong danh sach file cua task nhung bat buoc phai sua: build-v4-app.ts
     khong co pool. Them truong tuy chon licenseReconcileStore vao RuntimePersistence va tao
     PostgresLicenseReconcileStore(pool) o che do PostgreSQL, dung mau cua mstReapplyStore. SQLite de trong.
  2. applyChanges doi thu tu: UPDATE declarations chay TRUOC va co RETURNING id; UPDATE co loai tru va INSERT
     su kien chi lam tren cac id tra ve. Ly do: chot chan reviewed/deleted duoc danh gia dung mot lan, mot to
     vua duoc ra soat giua luc phan lop va luc ghi se khong bi doi nua chung (R2.4). Van la 3 cau lenh moi lo,
     mot transaction; includeReviewed suy ra tu mode backfill.
  3. Ma giay phep doc ra va so khi ghi deu qua upper(btrim(code)). Ly do: reconcileLicenseCodes tra ma da
     chuan hoa; neu so ma tho thi mot ma luu chu thuong se bi coi la "can doi" moi lan chay, khong bao gio hoi tu.
  4. Payload su kien: mang changes chi ghi truong thuc su doi (ma loai tru va/hoac license_count).
  5. Route: /reconcile bat buoc co expectedWillChange (so nguyen >= 0); vua keys vua khoang ngay -> 400;
     from sau to -> 400; ngay bo trong ('' hoac null) = khong chan; kiem tra ngay co that tren lich vi rieng
     regex cua design van nhan 2026-13-01. Thu tu kiem tra: 401 -> 403 quyen -> 501 -> 400 -> 403 backfill.
  6. Cau failed khi store loi: "May chu gap loi khi doi chieu giay phep." (co dau trong code); bo doc quy tac
     nem loi o hai duong tu dong thi dung cau cua R3.5.
  7. createImportLicenseRules tra null khi bo quy tac khong co id (dau rong thi khong dong dau duoc).
- Verify output:
  - pnpm exec vitest run tests/server-v4/licenseReconcileRoutes.test.js tests/server-v4/licenseReconcileService.test.js
    tests/server-v4/postgresLicenseReconcileStore.test.js --environment node --maxWorkers=2
    -> Test Files 3 passed (3), Tests 52 passed (52), exit 0.
  - pnpm run typecheck:server-v4 -> exit 0. pnpm run lint:server-v4 -> exit 0.
  - pnpm test:safe:server (vi da sua 3 file dung chung) -> Tong server: PASS | 2 lo | file 153 pass, 0 fail |
    test 1469 pass, 0 fail, 1 skip (skip co san cua cutoverIntegrationSmoke).
  - pnpm run build:server-v4 -> exit 0; node .cutover/run-migration.mjs -> appliedCount 0, actualVersion 18.
- Done when (stack thu, admin, probe tam da xoa):
  - POST /api/v4/declarations/reconcile/preview voi {} -> 200; summary: checked 375, changed 0, stamped 104,
    skippedNoSource 271, cac lop con lai 0; tong = 375.
  - SELECT count(*) FROM declarations WHERE deleted_at IS NULL -> 375. Hai con so bang nhau.
- Kiem them SQL ghi tren PostgreSQL that (fake pool khong kiem duoc cu phap): tao 2 to thu 999000000011/012
  (MST 0999000021, ma ZZT1/ZZT2) -> preview keys: 1 doi + 1 ghi dau; apply sai expectedWillChange -> 409
  preview_stale; apply dung -> 200; DB: license_count 2 va 1, ca hai mang dau rule-v2@..., co thoi diem, co loai
  tru cua ZZT1 ve FALSE, dung 1 su kien license_reconcile (mode keys, actor admin); preview lan hai:
  alreadyCurrent 2. Da xoa du lieu thu; so dong truoc = sau: declarations 375, license_codes 105, events 1627.
  Khach/chua dang nhap -> 401.
- Su co nho trong phien: ghi file bang heredoc qua WSL bash da nuot 4 doan nam giua dau backtick trong chu
  thich cua licenseReconcileService.ts (dung nhu quy tac 10); code khong anh huong, da sua lai bang cong cu
  sua file. Bai hoc: file co backtick hoac dau do-la thi chi dung cong cu ghi/sua file.
- Luu y cho B3/B4: LicenseReconcileService dang duoc tao ben trong buildDeclarationsRouter. B3 dung lai ngay
  tai do (reconcileKeys). B4 can service o build-v4-app.ts cho kpi-rules (reconcileForRuleChange) va can them
  tuy chon "bo quy tac nhap" cho preview (design 5.3) - chua co trong ReconcileRequestOptions.
- Left open: khong co. 104 to tren stack thu dang o lop "chi ghi dau" (ket qua luu da dung, chua co dau);
  E3 (backfill) se dong dau. Next: task B3 (difficulty MEDIUM).

## 2026-12-03 - B1 done (bead cng-6y3v.4)

- Goal: module phan lop thuan server-v4/src/modules/declarations/licenseReconcilePlan.ts —
  classifyLicenseReconcile theo bang 6 luat cua design 4.1 (types ReconcileCandidate/ReconcileOptions/
  ReconcileChange/ReconcilePlan).
- Files: tao licenseReconcilePlan.ts + tests/server-v4/licenseReconcilePlan.test.js. Khong sua
  file nao co san (thay doi hoan toan moi, khong co rui ro hoi quy nen khong chay test:safe:all).
- RED->GREEN dung: test do truoc (module chua ton tai, no tests collected), xanh 15/15 sau khi
  viet implementation.
- Verify output:
  - pnpm exec vitest run tests/server-v4/licenseReconcilePlan.test.js --environment node
    --maxWorkers=2 -> Test Files 1 passed (1), Tests 15 passed (15), exit 0.
    (13 dong bang 4.1 + tong cac lop = 20 ung vien + willChange giu thu tu dau vao.)
  - pnpm run typecheck:server-v4 -> exit 0.
  - pnpm run lint:server-v4 -> exit 0.
- Import theo dung style authService.ts: '../../../../packages/domain/src/licenseReconcile.js';
  type KpiRuleSet lay tu ../kpi-rules/kpiRuleDefaults.js.
- Left open: khong co. Next: task B2 (difficulty HIGH — store/service/routes).

## 2026-12-03 - A3 done (bead cng-6y3v.3)

- Goal: migration 018 them cot license_reconciled_at + license_rule_stamp vao bang declarations;
  reader doc va map ra licenseRuleStamp/licenseReconciledAt/licenseReconciled.
- Files: tao server-v4/src/migration/files/018_declaration_license_reconcile.ts; sua
  migration/files/index.ts, tests/server-v4/migrationFiles.test.ts (test 018 + them ten vao danh
  sach loai tru cua test trigger updated_at), postgresDeclarationAsyncReader.ts + test.
- RED->GREEN dung: test migration do truoc (chua co file), xanh sau khi viet migration; test reader
  do 2/7 truoc khi sua, xanh 7/7 sau khi sua.
- Verify output:
  - pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js
    --environment node --maxWorkers=2 -> Tests 45 passed (45), exit 0.
  - pnpm exec vitest run tests/server-v4/postgresDeclarationAsyncReader.test.js --environment node
    --maxWorkers=2 -> Tests 7 passed (7), exit 0.
  - pnpm run typecheck:server-v4 -> exit 0. pnpm run lint:server-v4 -> exit 0.
  - node .cutover/run-migration.mjs lan 1 -> MIGRATION_RESULT {"appliedCount":1,"actualVersion":18,...};
    lan 2 -> {"appliedCount":0,"actualVersion":18,...} (idempotent, khong loi).
  - Probe information_schema tren stack thu: license_r columns: ["license_reconciled_at","license_rule_stamp"];
    index: ["idx_declarations_license_rule_stamp"].
  - GET /api/v4/declarations/imports/search?page=1&pageSize=1 (sau khi build + restart API):
    status 200, total 375, co key licenseRuleStamp: true; gia tri hien tai ""/false vi chua co
    dong nao duoc dong dau (B2 moi ghi dau).
- Follow-through theo design 4.5: chuoi doc (sanitizeDeclaration -> service -> route) toan spread
  ...row nen khong can sua them file nao ngoai reader; schema chi dong cho PATCH (duong ghi).
- Su co trong phien: tasks.md bi hong dinh dang do lenh PowerShell -replace + Set-Content -NoNewline
  (noi het ve 1 dong); da khoi phuc byte-perfect tu git show HEAD bang node, sau do tick lai bang
  cong cu sua file. Bai hoc: khong dung Set-Content -NoNewline cho file markdown.
- Left open: khong co. Migration 018 PHAI chay o moi truong that truoc khi trien khai ban moi.
  Next: task B1 (difficulty LOW).

## 2026-12-02 - A1 done (bead cng-6y3v.1)

- Goal: module luat doi chieu thuan tuy packages/domain/src/licenseReconcile.js + licenseReconcile.d.ts,
  export qua index.js/index.d.ts; tests/licenseReconcile.test.js (25 tests: 9 dong bang 3.1,
  11 dong bang 3.3, ruleStampOf, applyLicenseReconcileToRecord, tinh chat R1.2 voi seed co dinh).
- Khong sua licenseSummary.js; chi import tu ./licenseSummary.js; khong doc dong ho.
- Verify output:
  - pnpm exec vitest run tests/licenseReconcile.test.js --maxWorkers=2 -> Test Files 1 passed (1), Tests 25 passed (25), exit 0.
  - Select-String 'Date\.now|new Date\(\)' trong licenseReconcile.js -> khong tim thay.
  - pnpm run typecheck:frontend -> exit 0.
  - pnpm run typecheck:server-v4 -> exit 0.
  - pnpm lint -> 0 errors, 22 warnings (bang baseline).
- normalizeAgencyKey('HQ Bac Ninh') da duoc doc trong ma nguon: normalizeStr + viet hoa ->
  'HQ BAC NINH', khop agency cua bo quy tac trong bang 3.1; khong can scratch test rieng.
- Left open: khong co. Next: task A2 (difficulty HIGH).

## 2026-12-01 (late) - F3 fixed before the spec starts (bead cng-i2du, closed)

- Correction of an earlier note: the KPI POINTS of a declaration with all licence codes excluded
  were already right. What was wrong is the NUMBER of licences shown by reports (column and totals):
  checked through the real buildReportData, the row showed licenses 1 instead of 0.
- Fix: packages/domain/src/licenseSummary.js, end of computeLicenseSnapshot: a row with source
  codes counts its included codes (0 when all are excluded); the stored raw count is used only
  when the row has no code list. One line changed.
- Tests: tests/licenseSnapshotAllExcluded.test.js (6 tests, 2 were red before the fix).
- Measure: node .cutover/measure-license-fallback.mjs on the test stack: 375 declarations, 104
  with codes, TONG dong dem thua 0 (the affected rows had already been reconciled by the
  acceptance of cng-elb1, so a before/after size could not be measured there).
- Consequence for the tasks: A2 only adds the stamped-row rule; O1 is closed.


## 2026-12-01 - Spec written (not started)

- Done: requirements.md, design.md, tasks.md written after reproducing the bugs on the test stack
  and checking F3 (see the entry above: the licence COUNT was over-counted, not the points;
  fixed).
- Already fixed outside this spec (bead cng-elb1, closed): "Luu chinh sua" 413. Evidence: probe
  .cutover/probe-reconcile-save.mjs, PATCH 200, 12,965 bytes, 94 declarations, still reconciled
  after a page reload.
- Side effect of that probe on the test stack: 94 declarations of the test database now carry
  stored exclusions written through the old browser tool (manual_patch events on licence fields,
  no stamp). Task E3 (backfill) stamps them; nothing to clean.
- O1 closed (see the entry above).
- Next: task A1.

## 2026-12-02 - Task A2 done: stamped rows trusted in all three KPI paths

- Goal: dong da dong dau (licenseReconciled === true) duoc tin trong computeLicenseSnapshot va
  ca hai computeKPI (packages/domain/src/reportingKpiComputation.js, src/lib/rules.js).
- Phat hien quan trong nho test do: extractCodesFromStructuredRow quet moi key co chu "license"
  va bien boolean licenseReconciled: true thanh ma gia "TRUE" (probe: sourceCodes cua dong 4/5
  thanh ["AA01","TRUE"]). Da sua tai goc: chi gia tri kieu chuoi moi duoc tach thanh ma giay phep.
- Ba thay doi:
  1. licenseSummary.js: bo gia tri khong phai chuoi trong extractCodesFromStructuredRow;
     dong dong dau bo qua loai tru theo quy tac trong computeLicenseSnapshot (loai tru luu san
     van ap dung). Khong doi quy tac dem cuoi cung (F3 da sua).
  2. reportingKpiComputation.js + rules.js: resolveLicenseSource tra { codes: [], directCount: null }
     cho dong dong dau co licenseSourceCodes nhung licenseCodes rong (khong fallback ve so tho);
     vong tinh diem giay phep bo qua loai tru hien tai voi dong dong dau.
- reportingLegacyMath.js khong can sua: sanitizeRow spread {...row} nen licenseReconciled di qua.
- Dong 6 (CC03 bi loai tru tu cu, hom nay khong loai) da xanh ngay truoc khi implement vi logic
  hien tai da ton trong licenseExcludedCodes luu san - du doan cua spec "dong 6 phai do" khong
  chinh xac o diem nay, ghi nhan lai.
- Verify output:
  - pnpm exec vitest run tests/licenseStampedRows.test.js tests/licenseSnapshotAllExcluded.test.js
    tests/licenseReconcile.test.js tests/rules.test.js tests/reportingRuleSelection.test.js
    --maxWorkers=2 -> Test Files 5 passed (5), Tests 84 passed (84), exit 0.
  - pnpm test:safe (frontend) -> PASS, 423 file, 3982 test, 0 fail (9 skip san co).
  - pnpm test:safe:server -> PASS, 149 file, 1400 test, 0 fail (1 skip san co).
  - Khong test nao ngoai task bi vo -> dong chua dong dau tinh dung nhu truoc.
  - node .cutover/measure-license-fallback.mjs tren stack thu (API port 5001, build moi):

    ```
    bo quy tac: Rule v2 | ma loai tru: 2 | tong to khai: 375
    2026-09 | co ma: 1 | dem thua: 0 | so giay phep thua: 0
    2026-11 | co ma: 103 | dem thua: 0 | so giay phep thua: 0
    TONG dong dem thua: 0
    ```

  - pnpm lint -> 0 errors, 22 warnings (bang baseline).
- Da don server thu sau khi do.
- Left open: khong co. Next: task A3 (migration 018 + doc dau doi chieu).

## Checklist of design 7.1 (fill "before" before D1 and "after" in D5)

| Feature | Before | After |
|---|---|---|
| select / add / delete / set active rule set | | |
| name, note | | |
| group: title, description, type codes, base, per item, tiers | | |
| licence: default points, excluded codes, points per code, per-agency exclusions | | |
| C/O bonus: on/off, per declaration, per line | | |
| apply-from date | | |
| save, reset | | |
| export set, import set, export all, import all | | |
| history: list, expand, refresh, restore | | |
| test tab: stored declaration, typed values | | |
| read-only banner | | |

## 2026-12-02 — Polish sau khi Lan thu D7: phan biet khu vuc ro hon

Lan thu tren stack that va nhan xet: cac khu vuc da gon nhung kho phan biet ranh gioi giua chung. Sua nho theo dung kpi-ui-craft (khong phai task moi trong spec):

- Tieu de 3 khu vuc (Nhom loai hinh, Giay phep, Thuong C/O): 14px -> 16px font-semibold — dung type scale "16 section title" cua rulebook (truoc do sai chuan nen chiu khong noi).
- Duong phan tach tren moi khu vuc: border-ds-border-subtle (#dbe3ec) -> border-ds-border-strong (#bccad8) — van la hairline, khong boc the (rulebook: space + hairline truoc khi nghi den box).
- Chieu cao vung soan: 964 -> 976 px, van <= 1.000.
- Verify: 5 file test lien quan 31/31 xanh; typecheck exit 0; lint exit 0 (22 canh bao cu); grep mau tho rong; anh 1440 sang/toi: 3 tieu de khu vuc noi bat ro, khong loi console, khong cuon ngang.

## 2026-12-02 — D8 Lich su phien ban: ai luu, thao tac gi, thay doi bao nhieu (xong)

- Module thuan `model/ruleHistory.js` moi: `buildHistoryRows` (previous = ban ke tiep CUNG bo trong danh sach khong loc — so sanh khong bao gio nhay sang bo khac, sua loi F13 cua D5) + `historyActionLabel` (save/import/restore/restore_collection -> tieng Viet).
- `fetchRulesHistoryFromServer` (src/lib/rules.js): entry gio giu truong server — `id` la ma hang lich su dang chuoi (truoc do bi ghi de bang id bo quy tac), them `ruleId`, `version`, `actor`, `action`. Entry local fallback khong co actor/action -> hien "—".
- `RuleChangesTable.jsx` moi: tach bang Truoc/Sau tu `RuleChangesDialog` ra dung chung; dialog gio render component nay (khong doi behavior "Xem thay doi" cua thanh luu).
- `RulesHistoryPanel` viet lai theo design 7.6: 7 cot Thoi diem / Bo quy tac / Phien ban / Nguoi luu / Thao tac / Thay doi / hanh dong; bo loc mac dinh = bo dang mo (co "Tat ca"); "Xem thay doi" mo rong inline ngay trong bang (bo hop thoai "So voi ban truoc" cua D5 — dung 1 cho duy nhat); nhan "N thay doi"/"Khong doi"/"Ban dau tien"; ban dau tien khong co nut xem. Props cu (collapsed, onToggleCollapsed, expandedId, onToggleExpanded) bo han; mo rong la state cuc bo.
- Wiring: `RulesEditor.tsx` truyen `ruleSets`/`activeRuleId`; `expandedHistoryId` + setter va 5 cho reset go bo khoi `useRulesEditorWorkflow` (khong con ai doc). Copy moi trong `RULE_HISTORY_PANEL`.
- Tests: `tests/ruleHistory.test.js` moi 6/6; `tests/rulesHistoryPanel.test.jsx` viet lai 8/8 (loc mac dinh, Tat ca, 2 thay doi + mo rong before/after, ban dau tien, entry cuc bo hien —, khach chi doc, restore, lam moi); `tests/rules.test.js` +2 ca mapping server (id chuoi, actor/action/version/ruleId; entry khong rules bi loai); `tests/rulesEditor.test.jsx` +1 ca tich hop (tab lich su mac dinh chi hien bo dang mo). Xoa `tests/rulesEditorHistoryPanel.test.jsx` (toan props cu da xoa khoi thiet ke, hanh vi da cover boi file moi — restore/refresh/expand/readonly).
- Verify: 5 file test 100% xanh; typecheck:frontend exit 0; lint exit 0 (22 canh bao cu); git grep "points?\.base|snapshot?\.points" trong src/components/rules-editor rong (0 file khop); probe tren stack thu (12+ versions that): 7 cot dung thiet ke, actor demo.creator/admin hien ro, 13 rows loc theo bo dang mo / 14 rows Tat ca, mo rong inline hien "Nhom 1 - Diem moi muc hang 0,1 -> 0,15", 0 loi console. Anh: .tmp/kpi-rules/d8/ (history-default, history-expanded, history-all).
- Quyet dinh: bo loc la state cuc bo — chua cham vao thi di theo bo dang mo, da chon thi giu lua chon; doi bo loc thu gon hang dang mo. Loi test tu viet sai 2 lan (regex nhan "Ten bo quy tac" vs nhan thuc "Ten"; getByRole("table") trung 2 bang long nhau) — sua test, khong sua code. Mot lan heredoc bash thuc thi backtick lam hong phan ghi chep nay — viet lai bang script file, bai hoc: khong dan noi dung co backtick qua heredoc.
- Left open: khong co. Next: task D9 (tab "Thu tinh diem" tach diem da luu / ban nhap).

## 2026-12-02 — Kiem thu G12 o hai nhom + D8b (xong)

Lan hoi: G12 o ca Nhom 2 va Nhom 3 co hop le khong, tinh diem the nao. Probe `.cutover/probe-g12-two-groups.mjs` (tren stack thu):
- May chu luu duoc (201), giu ca hai cho; computeKPI lay nhom dau tien theo thu tu Nhom 1, 2, 3 => G12 tinh theo Nhom 2. G12 10 muc hang: 2,2 -> 1,7 diem; 5 muc: 1,2 -> 1,0; 1 muc: 0,4 (bang nhau do lam tron).
- Giao dien chi canh bao vang "Ma loai hinh G12 nam o ca Nhom 2 va Nhom 3."; nut Luu van bam duoc.
- Bo quy tac tam da xoa (3 bo, khong dong lich su). Lan xoa dau that bai vi script gui expectedVersion=undefined; xoa lai thanh cong.

Lan chon phuong an C (tu chuyen nhom) va them tooltip danh sach ma => task D8b (R8.9, R8.10, design 7.6):
- `model/groupCodes.js` moi: `assignGroupCodes` (chi ma VUA THEM vao nhom dich moi bi go khoi nhom khac; ma trung tu truoc giu nguyen de canh bao "nam o ca" van hien) + `movedCodesMessage`.
- `useRulesConfigState.handleCodesChange`: tinh viec chuyen tu rule hien tai, ap trong mot updateRule, toast.success("Da chuyen G12 tu Nhom 3 sang Nhom 2.", { prefix: false }).
- `RuleGroupsTable`: bang chon cua moi nhom ghi "Dang o Nhom X" duoi ma thuoc nhom khac.
- `CodeMultiSelect` them `tooltipTitle`: khi co ma, tooltip "Tieu de: A, B, C". Trigger tooltip la span boc ngoai, nut co disabled:pointer-events-none => khach (chi doc) van xem duoc. Dung o: ma loai hinh tung nhom, ma giay phep bi loai tru ("Ma bi loai tru"), ma cua tung dai ly ("G&B: ...").
- Tests: groupCodes 8/8 moi; useRulesConfigState +2; ruleGroupsTable +3 (tooltip, chi doc, "Dang o"); ruleLicenseSection +2. Batch 10 file 70/70; typecheck exit 0; lint 0 loi (22 canh bao cu).
- Ghi chu ky thuat: mock tooltip trong vitest.setup.js dang nam trong khoi comment => test chay Radix that, mo tooltip bang focus.
- Probe `.cutover/probe-d8b-move-tooltip.mjs` (ban nhap, khong luu): option "G12 Dang o Nhom 3"; chon xong toast "Da chuyen G12 tu Nhom 3 sang Nhom 2.", Nhom 3 con 7 ma, 0 canh bao "nam o ca"; tooltip dai ly "G&B: ZB02, ZB03"; 0 loi console. Anh: .tmp/kpi-rules/d8b/.
- Left open: khong. Next: D9.


## D9 — cac truong computeKPI doc (ghi truoc khi viet code, theo spec)

**Truong giay phep** (resolveLicenseSource/parseLicenseInfoFromRow trong src/lib/rules.js): licenseManualCount, manual_license_count (override thu cong, uu tien cao nhat); licenseReconciled (co dau da reconcile — anh huong cach ap dung loai tru); licenseSourceCodes, licenseCodes; licenses, so_luong_gp, soLuongGiayPhep (fallback dem truc tiep); __raw (row import tho — chi dung de fallback parse giay phep, computeKPI khong doc __raw cho muc dich nao khac, nen rowWithoutLicences bo luon __raw); ngoai ra design liet ke them license_count, licenseExcludedCodes, licensesList (khong doc truc tiep nhung bo cho chac).

**Truong C/O** (hasCOFlag + coLineCount trong packages/domain/src/co.js): has_co; co (text: co/có/yes/x); co_codes (mang ma uu dai); cac khoa dem dong theo pattern: colinecount, colines, coline, co_lines, coitems, coitem, co_count, cocount, co_dong, codong, donghangapco, donghangco, so_dong_co, sodongco, so_dong_ap_co, sodongapco (readCoLineCount quet khoa cua row theo dang chuan hoa); design them hasCO, coLines, co_line_count (bien the ten).

## D9 — ket qua (2026-12-02)

- ruleScoreBreakdown: phuong phap hieu so — tinh dong gop tung phan bang cach bat/tat dau vao qua
  chinh computeKPI, khong copy cong thuc. 7/7 test xanh (viet do truoc).
- Panel viet lai: mot the; chon to khai bang OptionCombobox (go de loc, cho phep nhap tu do);
  bang tach diem 4 dong (Co ban va muc hang / Giay phep / C/O / Tong) x 2 cot "Ban da luu" va
  "Ban dang sua"; nhap tay giu o giay phep text thuong; khong con datalist nao trong rules-editor.
- Loi phat hien va sua trong cung phien (theo chi thi standing): o chon to khai luon rong vi
  RulesEditor dong bang data bang useMemo luc mount, trong khi khong buoc nao cua luong quy tac
  nap cache decl_rows_v1 trong bo nho. Hook moi useDeclRowsData (subscribe + refresh khi cache
  rong, cung mau report viewer); test hoi quy tests/useDeclRowsData.test.jsx (2 ca). Panel cu
  cung mac loi nay — ly do workspace chua bao gio hien to khai.
- Test: ruleScoreBreakdown 7/7, hook 6/6, panel 7/7 (deu viet do truoc), useDeclRowsData 2/2.
  Probe tren stack thu: combobox 50 muc (dung tran thiet ke), muc dau 30921364824, bang du 2 cot
  4 dong, 0 loi console; anh .tmp/kpi-rules/d9/.
- Gates: pnpm test:safe PASS 440 file / 4153 test / 0 fail; typecheck:frontend exit 0;
  pnpm lint exit 0 (dung 22 canh bao baseline); build:safe xem ket qua trong commit message.

## D8d (2026-12-02) — nhập bậc mở được + tự về 0 + khung card

- Ô Bậc của nhóm chưa có bậc hiện nút "Thêm bậc" (trước: không có đường thêm bậc đầu tiên — chức năng chết).
- TierEditor có ô chọn kiểu tính bậc: "Chỉ lấy bậc cao nhất" / "Cộng dồn các bậc" (ghi tierMode).
- Thêm bậc khi "Mỗi mục hàng" khác 0: tự đưa về 0 trong cùng một lần cập nhật + toast báo rõ; xung đột cũ (nhập file) có cảnh báo tiers_ignored không chặn lưu.
- Tab "Bộ quy tắc" bọc khung Card giống hai tab còn lại.
- Verify: 47/47 test các file liên quan; typecheck exit 0; lint 22 cảnh báo baseline; probe stack thử: khung card đúng, 3 nút thêm bậc, ô chọn kiểu đổi được, toast đúng chữ, 0 lỗi console. Ảnh .tmp/kpi-rules/d8d-*.png.

## E1 — nghiệm thu API trên stack thử (2026-12-02)

Script `.cutover/accept-kpi-reconcile-api.mjs` mới, theo mẫu `accept-mst-periods-api.mjs`. Lệch spec có chủ đích, đã ghi trong đầu script: ba số tờ khai spec `999000000011/12/13` cùng chuẩn hóa thành 11 số `99900000001` (kho cắt số kiểm cuối) nên trùng nhau — script dùng `999000000011 / 999100000012 / 999200000013` (thành `99900000001 / 99910000001 / 99920000001`) kèm nhánh N1/N2/N3 để khóa phân biệt và endpoint rà soát không bỏ qua khóa nhánh rỗng. Ngày thử 2026-12-05 (sau applyFrom 2026-12-02, không trùng dữ liệu thật — phase a kiểm chứng 0 dòng ngoài ngày này).

Output đầy đủ các phase (lần chạy cuối, sau cleanup tự động của lượt thất bại trước):

```
PASS a.counts {"declarations":375,"declaration_events":1628,"declaration_license_codes":105}
PASS a.readActiveSet {"http":200,"id":"rule-v2","name":"Rule v2"}
PASS a.addZZT1 {"http":200,"savedHasZZT1":true}
PASS a.applyFromCoversTestDate {"applyFrom":"2026-12-02","testDate":"2026-12-05"}
PASS a.noForeignRowsOnTestDate {"n":0}
ACCEPT_RESULT kpi-reconcile/a: PASS (5/5)
PASS b.commit200 {"http":200}
PASS b.licenseReconcileNotFailed {"failed":"missing","checked":3,"changed":0}
PASS b.threeRowsStored {"found":3,"branches":["N1","N2","N3"]}
PASS b.r11excludedAndCount {"count":1,"excluded":["ZZT1"],"codes":["ZZT1","ZZT2"]}
PASS b.r12excludedAndCount {"count":0,"excluded":["ZZT1"]}
PASS b.r13noCodes {"count":0,"codes":[]}
PASS b.stampsWritten {"r11":"rule-v2@...","r12":"rule-v2@...","r13":""}
PASS b.searchStates {"r11":"current","r12":"current","r13":"none","http":[200,200,200]}
ACCEPT_RESULT kpi-reconcile/b: PASS (8/8)
PASS c.patchManual200 {"http":200}
PASS c.stampManualInDb {"stamp":"manual","count":5}
PASS c.stateManual {"state":"manual"}
PASS c.markReviewed200 {"http":200}
PASS c.reviewedInDb {"reviewed":true}
PASS c.saveRule200 {"http":200}
PASS c.reconcileSkips {"skippedManual":1,"skippedReviewed":1,"failed":null}
PASS c.manualAndReviewedRowsUntouched {"r11":{"before":[5,"manual"],"after":[5,"manual"]},"r12":{"before":[0,"rule-v2@..."],"after":[0,"rule-v2@..."]}}
PASS c.previewIncludeManualListsR11 {"http":200,"willChange":1,"sampleKeys":["99900000001_N1"]}
ACCEPT_RESULT kpi-reconcile/c: PASS (9/9)
PASS d.previewCounts {"http":200,"willChange":1,"summary":{"checked":3,"changed":1,"skippedManual":0,"skippedReviewed":1,"skippedNoSource":1}}
PASS d.staleConflict {"status":409,"code":"preview_stale"}
PASS d.apply200 {"http":200,"summary":{"checked":3,"changed":1}}
PASS d.r11ReconciledValues {"count":2,"excluded":[],"stamp":"rule-v2@..."}
PASS d.secondPreviewZero {"http":200,"willChange":0}
ACCEPT_RESULT kpi-reconcile/d: PASS (5/5)
PASS e.guest401 {"status":401}
PASS e.tempAccountReady {"http":201}
PASS e.noImportEdit403 {"status":403,"code":"forbidden"}
PASS e.backfillForbidden {"status":403,"code":"forbidden"}
PASS e.periodPreviewAllowed {"status":200}
ACCEPT_RESULT kpi-reconcile/e: PASS (5/5)
PASS f.reportLicenseCountZero {"http":200,"licenses":0,"found":true}
ACCEPT_RESULT kpi-reconcile/f: PASS (1/1)
PASS cleanup.testDataDeleted {"licenseCodes":3,"declarationEvents":2,"declarations":3,"importJobs":1}
PASS cleanup.ruleSetRestored {"http":200,"hasZZT1":false}
PASS cleanup.tempAccountDeleted {"http":200}
PASS cleanup.countsEqual {"before":{"declarations":375,"declaration_events":1628,"declaration_license_codes":105},"after":{"declarations":375,"declaration_events":1628,"declaration_license_codes":105}}
ACCEPT_RESULT kpi-reconcile/cleanup: PASS (4/4)
```

Ghi chú:
- Mọi phase chỉ in PASS; số dòng 3 bảng trước/sau bằng nhau tuyệt đối (375 / 1628 / 105) — không dữ liệu thật bị ảnh hưởng.
- `licenseReconcile.failed` trong response commit là `null` (chi tiết in "missing" chỉ là cách hiển thị fallback của script).
- Trong lúc chạy phát hiện một nghi vấn lỗi riêng (không thuộc phạm vi spec): PATCH theo khóa `<số>_<nhánh>` khi nhiều nhánh trùng số tờ khai có thể trúng nhầm dòng — test unit mới thêm vào `tests/server-v4/declarationsRepositoryBySoTk.test.ts` (2 ca, khóa đúng hành vi mong muốn) không tái hiện được trên dữ liệu giả, nên chưa kết luận; đã mở bead điều tra riêng. Dữ liệu thật hiện không có hai nhánh trùng số nên rủi ro thực tế thấp.

## E2 — nghiệm thu trình duyệt trên stack thử — HOÀN THÀNH (2026-12-04)

**Kết quả cuối: `ACCEPT_RESULT ok:true, pass:22, fail:0`** — script `.cutover/accept-kpi-reconcile-ui.mjs` xanh toàn bộ trên stack thử.

### Ba lỗi thật đã sửa trong phiên E2 (mỗi lỗi có test hồi quy trước khi sửa)

1. **Bộ lọc "Cần đối chiếu lại" mất khi tải lại trang** (lỗi của C1): click thẻ chỉ đổi state trong bộ nhớ,
   không ghi `needsReconcile=1` vào URL, nên reload mất lọc — trái nghiệm thu R5.1.
   Sửa: thêm effect đồng bộ hai chiều trong `useDataImporterSessionController.js`.
   Test: `tests/useDataImporterSessionController.test.jsx` 7/7 xanh.
2. **Thẻ "Cần đối chiếu lại" không cập nhật sau khi áp dụng đối chiếu trong cùng phiên**:
   `handleReconcileApplied` chỉ đọc lại cache `decl_rows_v1` trong bộ nhớ mà không nạp lại từ máy chủ,
   nên dòng vẫn mang dấu cũ — người dùng phải tự tải lại trang mới thấy thẻ biến mất.
   Sửa: `await refreshDeclRowsFromServer()` trước `loadSavedRows` trong `useDataImporterContainerProps.js`,
   đúng mẫu đã có sau xử lý trùng. Test: `tests/useDataImporterContainerProps.test.jsx` 2/2 xanh.
3. **Padding kép trong màn Quy tắc KPI**: `Card` đã có `py-6` nhưng cả ba `CardContent` lại thêm `p-6`,
   thừa 48px chiều dọc (1102px → 1054px sau sửa). Sửa: bỏ `p-6` khỏi `CardContent` trong `RulesEditor.tsx`,
   giữ padding chuẩn của primitive.

### Chẩn đoán đáng nhớ: phiên đăng nhập bị thu hồi giữa chừng (không phải lỗi sản phẩm)

Các run 9–11 thất bại vì check 4h gọi script đo chiều cao riêng — script đó mở một phiên đăng nhập
admin mới, khiến máy chủ thu hồi phiên của trình duyệt E2 đang chạy; mọi request sau đó đều 401
(lưu quy tắc thất bại, hộp thoại tác động sót lại, nút Lưu khóa — tất cả là hệ quả).
Sửa trong script nghiệm thu: đo chiều cao ngay trong phiên hiện tại, không mở phiên mới.
Sản phẩm hoạt động đúng: khi lưu thất bại do 401, hộp thoại tác động giữ nguyên để người dùng thử lại
— đúng thiết kế.

### Quyết định của Lan (2026-12-04)

Ngưỡng chiều cao vùng soạn quy tắc nâng 1000px → **1100px** (đã cập nhật `tasks.md` R8.5 và script
nghiệm thu). Lý do: khung card bo tròn Lan yêu cầu ở D8d thêm ~98px so với thiết kế gốc lúc viết spec.
Sau khi sửa padding kép, màn đo 1054px ở 1440x900 — trong ngưỡng mới.

### Bằng chứng nghiệm thu

- `accept-kpi-reconcile-ui.mjs`: **22 PASS / 0 FAIL** — gồm: thẻ đếm đúng và biến mất sau áp dụng
  (kể cả sau reload), click thẻ đặt `needsReconcile=1` trong URL và giữ lọc sau reload, hộp thoại
  đối chiếu hiện đúng số liệu + áp dụng thật qua API, khách không thấy công cụ và không request lỗi,
  ô nhập đầu tiên trong 220px (103px), thanh lưu/hoàn tác đúng (không PUT khi hoàn tác), lọc mã giấy
  phép giữ focus (R8.1/R8.2), lịch sử không ô "—" và xem thay đổi có nhãn (R8.6), chiều cao 1054 ≤ 1100,
  lưu ghi chú thật hai chiều với thông báo nêu đúng số liệu đối chiếu, không request ≥ 400 ngoài 404 đã biết.
- `measure-shell.mjs --tabs import,rules`: **32 PASS / 0 FAIL** (1920/1440/1024/390: không cuộn ngang,
  đúng 1 h1, khách không 401/403/503).
- Số dòng 3 bảng trước/sau bằng nhau tuyệt đối (375 / 1628 / 105) — không dữ liệu thật bị ảnh hưởng.
- Ảnh chụp: `.tmp/kpi-rules/after/` — 1440 sáng/tối/tương phản cao + 390 sáng của cả hai màn,
  hộp thoại đối chiếu, hộp thoại tác động, lịch sử phiên bản.

### Review kpi-ui-craft mục 11 cho các file đã sửa (C/D)

- Static pass: `RulesEditor.tsx` ✓ pass (chỉ bỏ class thừa, dùng đúng primitive);
  `useDataImporterContainerProps.js` ✓ pass; `useDataImporterSessionController.js` ✓ pass.
- Motion pass: không có thay đổi animation/transition nào — không có gì để báo cáo.
- Browser pass: measure-shell phủ 4 độ rộng cả hai tab (không cuộn ngang, không chồng lấn);
  E2 kiểm chứng ô nhập đầu tiên trong 220px, không request lỗi, ảnh 3 theme đã mở xem — cân đối, không vỡ.
- Guest pass: E2 check 3 + measure-shell — khách không thấy công cụ không dùng được, không 401/403.
- Grep gates (transition-all, màu raw, outline-none không focus-visible, "..." trong copy): sạch.
- Repo checks: do pre-commit hook chạy (lint, typecheck, test) — xanh ở commit E2.

## E3 — 2026-12-04 (task cuoi, spec hoan thanh)

Backfill tren stack thu (admin):
- preview: {"checked":375,"changed":0,"stamped":104,"skippedNoSource":271,"ruleStamp":"rule-v2@2026-12-02T20:49:42.545Z"} — 200
- backfill mode=backfill expectedWillChange=0: cung summary — 200
- node .cutover/measure-license-fallback.mjs: TONG dong dem thua: 0 (dat nguong bat buoc)

Cong cuoi (chay tuan tu, mot heavy run mot luc):
- pnpm lint: exit 0
- pnpm run typecheck:frontend: exit 0
- pnpm run typecheck:server-v4: exit 0
- pnpm test:safe:all: PASS — 8 lo, 639 file pass 0 fail, 5.949 test pass / 0 fail / 10 skip, 362s (log .tmp/test-runs/20261203-063000-all)
- pnpm run build:safe: PASS (3/3 buoc)
- E1 tat ca phase: a 5/5, b 8/8, c 9/9, d 5/5, e 5/5, f 1/1, cleanup 4/4 — ACCEPT_RESULT PASS tung phase
- E2 .cutover/accept-kpi-reconcile-ui.mjs: ACCEPT_RESULT ok:true, pass:22, fail:0

Bookkeeping:
- task 3.5 ui-refresh-2026 da tick voi con tro sang spec nay
- bead cng-ot2n mo cho "date-effective scoring" (requirements muc 4)
- task.md + docs/open-backlog.md cap nhat; epic cng-6y3v dong

Bai hoc: script accept-kpi-reconcile-api.mjs can chay tung phase qua --phase a..cleanup; chay khong tham so chi in huong dan (exit 2) — khong phai loi san pham.
