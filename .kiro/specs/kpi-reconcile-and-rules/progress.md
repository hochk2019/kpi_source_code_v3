# Progress ledger: kpi-reconcile-and-rules

Epic bead: cng-6y3v. Newest entry on top. After each task append: task id, commit hash, the last
lines of every Verify command, and anything left open.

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
