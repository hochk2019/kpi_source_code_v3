# Progress: unknown-type-codes

Epic bead `cng-4wns`; groups A `cng-4wns.1`, B `cng-4wns.2`, C `cng-4wns.3`, D `cng-4wns.4`.

## 2026-12-10 — spec

- Lan's request and decisions D1-D3: `requirements.md` sections 0 and 3.
- Measured on the test stack: only `E54` is unknown (1 declaration, 09/12/2026); `detectGroup`
  floods the log (30 lines per report request) but never throws; the test API died because of
  its PowerShell launcher, fixed the same day in `.cutover/start-api.ps1` (local, not in git).

## 2026-12-10 — group A done

- A1: `detectGroup` no longer warns per row (`reportingKpiComputation.js`, `src/lib/rules.js`);
  a group without `codes` no longer throws. `tests/unknownTypeCodes.domain.test.js` 5/5, red proven
  by restoring the old lines.
- A2: `rulesWithLaterCodes` in `ruleTimeline.js` (+ `.d.ts`); `reportingLegacyMath` scores each row
  with it. `tests/unknownTypeCodes.timeline.test.js`, 53/53 with the existing timeline tests.
- A3: `listUnclassifiedTypeCodes` in `unclassifiedTypeCodes.js` (+ `.d.ts`), 18/18.

## 2026-12-10 — group B done

- B1: `summary.unknownTypeCodes` in `reportingLegacyMath` (per-period `typeCodeItems`),
  `reportingReadModels.js` copies it, `reportingClient.js` whitelists via `toUnknownTypeCodes`. 56/56.
- B2: `GET /api/v4/kpi-rules/unknown-type-codes` — service `unknownTypeCodesService.ts`, Postgres
  counts `postgresTypeCodeCounts.ts`, controller + route + module entry, client path in
  `apiRoutes.js`. Route test 4/4 (401/403/200/500-safe), server typecheck clean.
- B3: commit results carry `unknownTypeCodes` — helper `importUnknownTypeCodes.ts` reuses the
  licenseRules lookup the import already resolves; wired into `commitEcusImport` and
  `commitFileImport` (6th constructor arg, wired in `declarationsRoutes.ts`). Errors swallow to
  `[]` with one `[unknown-type-codes]` log. `declarationsImportUnknownTypeCodes.test.js` 6/6;
  updated the exact-shape assertion in `declarationsFileImportRoute.test.js` (14/14 together).

## 2026-12-10 — group C in progress

- C1: todo row in the report — `formatUnknownCodes` + the `unknown-type-codes` row in
  `todoRows.js` (amber, editRules only, link "Thêm vào quy tắc"), wired in `ReportViewer.tsx`
  with `can.editRules` from `currentUser.permissions.rulesEdit`; data from
  `report.unknownTypeCodes` (B1). `tests/reportingTodoRows.test.js` 13/13 (red first),
  frontend typecheck clean. Browser check pending in D1.
- C2: import result warning — shared `formatUnknownTypeCodes` in `src/lib/unknownTypeCodes.js`
  (todoRows refactored to use it), copy `unknownTypeCodes`/`openRules` in
  `importWorkspaceCopy.wizard.ts`, `unknownTypeCodes` on `ImportCommitResult`, amber line +
  "?tab=rules" link in `ImportResultPanel.tsx`. `tests/importWizard.progress.test.tsx` 19/19
  (red first), todo rows still 13/13. Browser check pending in D1.

- C3: rules page warning block — `useUnknownTypeCodes.js` hook (fetch endpoint, refetch on
  `kpi:rules-saved` window event + 60s visible poll), `UnknownTypeCodesPanel.jsx` (per-code group
  picker, adds to draft via `handleCodesChange`, "da them vao" line), copy in `rulesEditorCopy.js`,
  wired into `RulesEditor.tsx` between general info and groups table; picker only when
  `canEdit && !isReadOnly` (page edit mode). Old `code_without_group` warning removed from
  `ruleWarnings.js` (9/9). `writeRuleSet` dispatches `kpi:rules-saved` (rules.test 34/34).
  Tests: `unknownTypeCodesRulesPage.test.jsx` 11/11. Typecheck + lint clean (54/54 across the
  three touched test files). Browser verification on the real stack: probe `c3-probe-ui` 8/8 —
  panel visible, E54 copy exact ("1 to khai, ngay 09/12/2026"), add-to-group draft flow works in
  edit mode, no horizontal scroll at 1440/390, no console errors; screenshots eyeballed at both
  sizes. API probe `c3-probe-api` ALL PASS on real data (401 guest, 200 admin, E54 count 1).
- C4: bell item — `formatUnknownTypeCodesLine` + `UNKNOWN_TYPE_CODES_BELL` copy in
  `src/lib/unknownTypeCodes.js` (todoRows refactored onto the shared line, same sentence as the
  design table), `NotificationCenter.tsx` reads `getAuth().permissions` and enables
  `useUnknownTypeCodes` only for rulesEdit/accountManage; one bell item contributes exactly 1 to
  the badge; block renders blockTitle "Quy tắc KPI" + line + link `?tab=rules` after the sync
  block. `tests/notificationCenter.test.jsx` 16/16 (red first: 3 fail), todoRows still 13/13,
  typecheck clean, lint 0 errors. Browser verification on the real stack: probe `c4-probe-ui`
  5/5 — badge counted, block visible with real-data copy "1 tờ khai … E54", link href correct,
  no console errors; screenshot eyeballed.

- C5: declaration KPI tab — `declarationsCopy.js` new `ungrouped` copy ("Chờ phân loại: loại hình
  {code} chưa có trong quy tắc KPI nên phần điểm loại hình đang là 0."), `DeclKpiTab.jsx` merged
  the grouped/ungrouped branches into one render flow: title + total always visible, parts render
  per `explainKPI` (license/C/O still scored), pending-classification line when ungrouped.
  `tests/declarationsKpiTab.test.jsx` 12/12 (red first: 2 fail) together with
  `declarationsKpiTab.ruleDate.test.jsx`. Browser verification on the real stack: probe
  `c5-probe-ui` 3/3 — declaration 30925482014 (E54, 09/12/2026) KPI tab shows total 0,0 + the
  pending line + no base-group/items parts; screenshot eyeballed.
- C1/C2 browser verification (was pending in D1): probe `c1-probe-ui` 3/3 — the todo warning line
  shows in the KPI report for the admin with the exact copy, link "Thêm vào quy tắc" hrefs
  "?tab=rules", no console errors; screenshot eyeballed. C2 stays unit/integration-verified
  (importWizard.progress 19/19): the result panel only renders right after a real import commit,
  live verification deferred to the next real import on the test stack.

## D1 — final acceptance (2026-12-10)

- First full `pnpm test:safe:all` (run 20261210-114556-all): 5 failures in 4 files, all of them
  exact-shape or exact-copy assertions that had not been updated for the spec's intentional new
  field/copy — NOT product bugs:
  1. `postgresDeclarationsRoute.test.js` (2 tests): commit/run response now carries
     `unknownTypeCodes: []` (B3 design) — added the field to both exact-shape expectations.
  2. `runtimeRoutes.test.js` (1 test): the unified reporting view model carries
     `summary.unknownTypeCodes` (B1 design) — added to the exact-shape expectation.
  3. `importWorkspace.copy.test.tsx` (1 test): copy deck gained `result.unknownTypeCodes` +
     `result.openRules` (C2 design) — added both keys to EXPECTED_KEYS.
  4. `rulesEditor.test.jsx` (1 test): expected the old `code_without_group` warning which spec C3
     intentionally removed in favor of UnknownTypeCodesPanel — updated to three warnings and
     removed the X99 assertion.
  Each file re-verified green individually right after its fix.
- Re-run full `pnpm test:safe:all` (run 20261210-115538-all): **PASS — 671 files, 6900/6901 tests
  green, 0 fail, 1 skip (pre-existing)**, exit code 0. Lint earlier: 0 errors, 26 pre-existing
  warnings. Both typechecks clean (frontend + server-v4).
- `pnpm run build:safe` (run 20261210-120321-build): PASS all 3 steps. Test API restarted on the
  fresh build (PID 8776); endpoint probe `c3-probe-api` ALL PASS on real data — E54 count=1,
  firstDate/lastDate 2026-12-09. Final `pnpm lint`: 0 errors, 26 warnings (all pre-existing,
  verified against HEAD). D1 complete — all 12 tasks ticked.
- Extra scope in the same session (Lan's request): declarations list column widths —
  `DeclTable.jsx` switched to colgroup-controlled widths, company column takes the spare width
  (266px at 1440px), narrow columns tightened, min-width per breakpoint so the table scrolls
  inside its container instead of crushing columns at 1024px; no horizontal page scroll at 390px.
  `tests/declarationsTable.test.jsx` 20/20 green; screenshots eyeballed at 1440/1024/390.
