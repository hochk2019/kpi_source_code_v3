# Progress ledger: kpi-reconcile-and-rules

Epic bead: cng-6y3v. Newest entry on top. After each task append: task id, commit hash, the last
lines of every Verify command, and anything left open.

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
