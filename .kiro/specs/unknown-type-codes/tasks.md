# Tasks: loại hình chưa có trong quy tắc KPI

Requirements `requirements.md`, design `design.md`, ledger `progress.md`. Epic bead and one child
bead per group: ids in `progress.md`.

## Rules for every task

- `AGENTS.md` and `.devin/skills/kpi-delivery-workflow/SKILL.md`: failing test first, one task at a
  time in this order, ledger line after each task.
- UI tasks follow `.devin/skills/kpi-ui-craft/SKILL.md`.
- Not allowed: a migration, a new dependency, changing scoring of known codes, blocking imports.
- File content never travels inside a shell command (`AGENTS.md` section 13).

## Group A: domain (no UI)

### [x] A1 Quiet `detectGroup` (R1.1, R1.2, R1.3)
Files: `packages/domain/src/reportingKpiComputation.js`; test `tests/unknownTypeCodes.domain.test.js`.
Done when: an unknown code returns `{ key: '', group: null }` without any `console.warn`;
`computeKPI` for an unknown code with one license code returns only the license points.

### [x] A2 `rulesWithLaterCodes` + `resolveRuleForDate` (R3)
Files: `packages/domain/src/ruleTimeline.js`, `.d.ts`, `reportingLegacyMath.js`; same test file.
Done when: the design 2 test table and the removal case pass; a report over the table timeline
scores the 2026-10-05 E54 row with base 2.

### [x] A3 `listUnclassifiedTypeCodes` (R2)
Files: `packages/domain/src/unclassifiedTypeCodes.js`, `.d.ts`; same test file.
Done when: counts, first/last dates, sorting and the invalid-date case pass.

## Group B: data paths

### [x] B1 Report period list (R2.2)
Files: `packages/backend-shared/src/reporting/reportingReadModels.js`, `packages/api-client/src/reportingClient.js`;
tests: the read-model and client tests that cover `assignmentCounts`.

### [x] B2 Server list endpoint (R2.1)
Files: `server-v4/src/modules/kpi-rules/unknownTypeCodesService.ts`, Postgres query, route in
`kpiRulesRoutes.ts`, client route in `src/lib/apiRoutes.js`; server test.
Done when: 401 / 403 / 200 with the sorted list.

### [x] B3 Import commit list (R2.3)
Files: `server-v4/src/modules/declarations/declarationsImportService.ts`; server test.
Done when: a commit with an E54 row returns `unknownTypeCodes: [{ code: 'E54', count: 1, ... }]`;
a failing classifier returns `[]` and the commit still succeeds.

## Group C: UI

### [x] C1 Todo row (R4.1, R4.5) — `todoRows.js`, `ReportViewer.tsx`
### [x] C2 Import result line (R4.2) — `ImportResultPanel.tsx`, copy file
### [x] C3 Rules page block (R4.3) — `UnknownTypeCodesPanel.jsx`, `RulesEditor.tsx`, `ruleWarnings.js`
### [x] C4 Bell item (R4.4) — `useUnknownTypeCodes.js`, `NotificationCenter.tsx`
### [x] C5 Declaration KPI tab (R5) — `DeclKpiTab.jsx`, `declarationsCopy.js`

## Group D: acceptance

### [x] D1 Lint, both typechecks, `pnpm test:safe:all`, `build:safe`; restart the test API; API
probe on the real E54 row (todo row, endpoint, declaration detail); screenshots of the Rules
block and the bell at 1440 and 390; ledger; close beads.
