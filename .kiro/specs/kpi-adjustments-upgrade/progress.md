# Progress: KPI adjustments page upgrade ("Điểm cộng trừ")

Epic bead: `cng-ojm6`. Ledger of the run, newest entry on top. After every task append: task id,
bead id, commit hash, the last lines of each Verify command, decisions taken under rule 5 of
`tasks.md`, and anything left open.

## 2026-12-04 - A2 xong: slipRules.ts (bead cng-ojm6.2, commit dien sau khi commit)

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
