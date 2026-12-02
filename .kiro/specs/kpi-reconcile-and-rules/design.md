# Design: KPI reconcile on the server and the "Quy tắc KPI" screen

Read `requirements.md` first. Section numbers here are referenced by `tasks.md`.

## 1. Shape of the change

```
ECUS sync / Excel import ──> buildDeclarationImportPlan ──> commitImportedDeclarations
                                   │ (new rows: 5.1)              │
                                   ▼                              ▼ (5.2)
                         licenseReconcile.js  <──────  LicenseReconcileService.reconcileKeys
                          (pure rules, §3)                        ▲
                                   ▲                              │
"Lưu" on Quy tắc KPI ──> KpiRulesService ── after commit (5.3) ───┤
"Đối chiếu lại kỳ này" ──> POST /declarations/reconcile(/preview) ┘ (§4)

Reports and the list read the stored result through computeLicenseSnapshot / computeKPI (§3.4)
```

| Layer | New | Changed |
|---|---|---|
| Pure rules | `packages/domain/src/licenseReconcile.js` + `.d.ts` | `packages/domain/src/licenseSummary.js`, `packages/domain/src/reportingKpiComputation.js`, `src/lib/rules.js`, `packages/domain/src/index.js` (export) |
| Database | migration `018_declaration_license_reconcile.ts` | `server-v4/src/migration/files/index.ts` |
| Server | `server-v4/src/modules/declarations/licenseReconcilePlan.ts`, `postgresLicenseReconcileStore.ts`, `licenseReconcileService.ts`, `licenseReconcileRoutes.ts`, `importLicenseRules.ts` | `postgresDeclarationAsyncReader.ts`, `declarationsImportPlan.ts`, `declarationsImportService.ts`, `declarationsFileImportService.ts`, `declarationsRoutes.ts`, `postgresDeclarationsStore.ts`, `server-v4/src/app/build-v4-app.ts`, `server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts`, `kpi-rules/kpiRulesService.ts`, `kpi-rules/kpiRulesRoutes.ts`, `packages/domain/src/declSearch.js` |
| Browser, list | `src/components/dataImporter/reconcile/licenseReconcileApi.js`, `ReconcileDialog.jsx`, `reconcileCopy.js`, `ReconcileStateBadge.jsx` | `DataImporterDuplicateWorkflowControls.jsx`, `ImportListTab.tsx`, `useDataImporterQueryFilters.js`, `useDataImporterSessionController.js`, `useDataImporterResultRows.js`, `DataImporterGridToolbarControls.jsx`, `ImportResultPanel.tsx`; deleted: `useDataImporterLicenseExclusions.js` and its test |
| Browser, rules | `src/components/rules-editor/model/ruleDiff.js`, `ruleImpact.js`, `ruleWarnings.js`, `RuleSetList.jsx`, `RuleGroupsTable.jsx`, `RuleLicenseSection.jsx`, `RuleBonusSection.jsx`, `RuleSaveBar.jsx`, `RuleChangesDialog.jsx`, `RuleImpactDialog.jsx`, `rulesEditorCopy.js` | `RulesEditor.tsx`, `rules-editor/*` (rewritten or deleted, 7.2), `useRulesEditorWorkflow.js`, `src/lib/rulesMutations.js`, `src/lib/rulesApi.js` |

Patterns to copy (read them before writing the new file):

| New file | Copy the layout of |
|---|---|
| `licenseReconcilePlan.ts` | `server-v4/src/modules/mst-assignments/mstReapplyPlan.ts` |
| `postgresLicenseReconcileStore.ts` | `server-v4/src/modules/mst-assignments/postgresMstReapplyStore.ts` |
| route tests | `tests/server-v4/postgresMstAssignmentsRoute.test.js` |
| store tests (fake pool) | `tests/server-v4/postgresMstReapplyStore.test.js` |
| migration | `server-v4/src/migration/files/016_mst_assignment_periods.ts` |
| `ReconcileDialog.jsx` | `src/components/mst-periods/dialogs/ReapplyDialog.jsx` |
| `licenseReconcileApi.js` | `src/components/mst-periods/mstPeriodsApi.js` |
| copy file | `src/components/mst-periods/mstPeriodsCopy.js` |
| acceptance scripts | `.cutover/accept-mst-periods-api.mjs`, `.cutover/accept-mst-periods-ui.mjs` |

## 2. Data model: migration 018

File `server-v4/src/migration/files/018_declaration_license_reconcile.ts`, version 18, name
`declaration_license_reconcile`.

```sql
-- up
ALTER TABLE declarations ADD COLUMN IF NOT EXISTS license_reconciled_at TIMESTAMPTZ NULL;
ALTER TABLE declarations ADD COLUMN IF NOT EXISTS license_rule_stamp TEXT NULL;
CREATE INDEX IF NOT EXISTS idx_declarations_license_rule_stamp
  ON declarations (license_rule_stamp) WHERE deleted_at IS NULL;

-- down
DROP INDEX IF EXISTS idx_declarations_license_rule_stamp;
ALTER TABLE declarations DROP COLUMN IF EXISTS license_rule_stamp;
ALTER TABLE declarations DROP COLUMN IF EXISTS license_reconciled_at;
```

No existing row is changed by the migration. `declaration_license_codes` keeps its shape
(`declaration_id`, `code`, `is_excluded`). Event type `license_reconcile` is a new value of
`declaration_events.event_type` (free text column, no schema change), payload:

```json
{ "key": "108875275500_", "source": "license_reconcile", "mode": "import",
  "ruleStamp": "rule-v2@2026-12-01T03:00:00.000Z",
  "changes": [
    { "field": "licenseExcludedCodes", "before": [], "after": ["AA01"] },
    { "field": "license_count", "before": 2, "after": 1 }
  ],
  "overrodeManual": true }
```

`overrodeManual` is present only when a `manual` row was overwritten. `mode` is one of `import`,
`rule_change`, `period`, `keys`, `backfill`.

## 3. Rules (pure functions)

File `packages/domain/src/licenseReconcile.js` (ES module, JSDoc types, plus a `.d.ts` like its
neighbours). It may import only from `./licenseSummary.js`.

```js
export const MANUAL_LICENSE_STAMP = 'manual';

/** '' when the rule set has no id. */
export function ruleStampOf(ruleSet)            // `${id}@${updatedAt}`

/** Pure. `agencyText` is the declaration's agency text exactly as stored. */
export function reconcileLicenseCodes({ sourceCodes, agencyText }, ruleSet)
// -> { sourceCodes: string[], includedCodes: string[], excludedCodes: string[] }

/** Pure. See 3.3. */
export function licenseReconcileState({ sourceCount, stamp, activeStamp, reviewed, declaredAt, activeApplyFrom })
// -> 'none' | 'current' | 'frozen' | 'manual' | 'stale'

/** Pure. Writes every alias the stores read (3.2). Returns a new object. */
export function applyLicenseReconcileToRecord(record, result)
```

### 3.1 `reconcileLicenseCodes`

Implementation: normalise and de-duplicate `sourceCodes` with `normalizeLicenseCode`; when the
list is empty return three empty arrays; otherwise call
`computeLicenseSnapshot({ licenseSourceCodes: codes, agency: agencyText }, ruleSet)` and return its
`sourceCodes`, `includedCodes`, `excludedCodes`. Nothing else: this is what guarantees R1.2.

Rule set used in the table: `license.exclude.codes = ['AA01']`,
`license.exclude.agencies = [{ agency: 'HQ BAC NINH', codes: ['BB02'] }]`.

| # | sourceCodes | agencyText | included | excluded |
|---|---|---|---|---|
| 1 | `[]` | `''` | `[]` | `[]` |
| 2 | `['CC03']` | `''` | `['CC03']` | `[]` |
| 3 | `['AA01']` | `''` | `[]` | `['AA01']` |
| 4 | `['aa01', ' AA01 ', 'CC03']` | `''` | `['CC03']` | `['AA01']` |
| 5 | `['BB02', 'CC03']` | `'HQ Bac Ninh'` | `['CC03']` | `['BB02']` |
| 6 | `['BB02', 'CC03']` | `'HQ Ha Noi'` | `['BB02', 'CC03']` | `[]` |
| 7 | `['BB02']` | `'HQ Ha Noi, HQ Bac Ninh'` | `[]` | `['BB02']` (any agency of the list excludes, decision O1 of the MST spec) |
| 8 | `['AA01', 'BB02', 'CC03']` | `'HQ Bac Ninh'` | `['CC03']` | `['AA01', 'BB02']` |
| 9 | `['CC03']` | `''`, rule set `null` | `['CC03']` | `[]` |

Before writing the expected values of rows 5 to 7, run `normalizeAgencyKey('HQ Bac Ninh')` once in a
scratch test to see how agency keys are normalised, and write the rule set's `agency` so that it
matches; do not change `normalizeAgencyKey`.

### 3.2 `applyLicenseReconcileToRecord`

Returns `{ ...record }` with: `licenseSourceCodes = result.sourceCodes`,
`licenseCodes = result.includedCodes`, `licenseExcludedCodes = result.excludedCodes`, and the
count aliases `license_count`, `licenses`, `so_luong_gp`, `licenseManualCount` all set to
`result.includedCodes.length`. When `result.sourceCodes` is empty it returns the record unchanged
(T6).

### 3.3 `licenseReconcileState`

Evaluated top to bottom; the first matching row wins. Dates are `yyyy-mm-dd` strings compared as
strings.

| # | Condition | State | Shown as |
|---|---|---|---|
| 1 | `sourceCount === 0` | `none` | "Không có giấy phép" |
| 2 | `stamp === 'manual'` | `manual` | "Đã đối chiếu" + note "Sửa tay" |
| 3 | `stamp` not empty and `stamp === activeStamp` | `current` | "Đã đối chiếu" |
| 4 | `stamp` not empty and (`reviewed` or (`activeApplyFrom` not empty and `declaredAt < activeApplyFrom`)) | `frozen` | "Đã đối chiếu" + note "Theo quy tắc trước" |
| 5 | anything else (no stamp; or an older stamp on a row the active rule covers) | `stale` | "Cần đối chiếu lại" |

Test table (activeStamp `r@2`, activeApplyFrom `2026-11-01`):

| sourceCount | stamp | reviewed | declaredAt | Expected |
|---|---|---|---|---|
| 0 | `''` | false | `2026-11-10` | `none` |
| 0 | `r@2` | false | `2026-11-10` | `none` |
| 2 | `manual` | false | `2026-11-10` | `manual` |
| 2 | `r@2` | true | `2026-11-10` | `current` |
| 2 | `r@1` | true | `2026-11-10` | `frozen` |
| 2 | `r@1` | false | `2026-10-31` | `frozen` |
| 2 | `r@1` | false | `2026-11-01` | `stale` |
| 2 | `''` | false | `2026-10-01` | `stale` |
| 2 | `''` | true | `2026-11-10` | `stale` |
| 2 | `r@1` | false | `2026-10-31`, activeApplyFrom `''` | `stale` |
| 2 | `r@2` | false | `2026-11-10`, activeStamp `''` | `stale` |

### 3.4 Reading a declaration: stamped rows are trusted (R1.3 to R1.5)

A row is "stamped" when `row.licenseReconciled === true`.

`computeLicenseSnapshot(row, rules)` in `licenseSummary.js`:

1. Stamped: skip the block that adds rule codes to the excluded set (the global set and the agency
   map); the excluded set is the explicit one only.
2. Final count, for every row: when `manualCount !== null` use it; else when
   `sourceCodes.length > 0` use `includedCodes.length` (0 when everything is excluded); else when
   `fallbackCount > 0` use it; else 0. **This is already in the code since 2026-12-01 (F3 fix);
   do not change it, only keep its tests green.**

`computeKPI` in `reportingKpiComputation.js` and in `src/lib/rules.js`: when the row is stamped, do
not skip a code because of `excludeCodes` or `agencyExcluded`; the list `row.licenseCodes` already
holds the included codes only. A stamped row whose `licenseCodes` is empty and whose
`licenseSourceCodes` is not empty earns 0 licence points (do not fall through to `directCount`).

`src/lib/importer.js` is not changed (its rows are new and unstamped).

Test table, one test per row and per implementation that the row names. Rules: `defaultPoints: 1`,
`exclude.codes: ['AA01']`, no groups (so the score is the licence points only).

| # | Row | Snapshot `includedCount` | `computeKPI` domain | `computeKPI` `rules.js` |
|---|---|---|---|---|
| 1 | `licenses: 1`, source `['AA01']`, codes `['AA01']`, excluded `[]`, unstamped | 0 (already so) | 0 | 0 |
| 2 | `licenses: 2`, source `['AA01','BB02']`, codes `['AA01','BB02']`, unstamped | 1 | 1 | 1 |
| 3 | `licenses: 3`, no code lists, unstamped | 3 | 3 | 3 |
| 4 | `licenses: 0`, source `['AA01']`, codes `[]`, excluded `['AA01']`, stamped | 0 | 0 | 0 |
| 5 | `licenses: 1`, source `['AA01']`, codes `['AA01']`, excluded `[]`, stamped (frozen under an older rule that did not exclude `AA01`) | 1 | 1 | 1 |
| 6 | `licenses: 0`, source `['CC03']`, codes `[]`, excluded `['CC03']`, stamped (older rule excluded `CC03`, today's does not) | 0 | 0 | 0 |
| 7 | `licenseManualCount: 5`, source `['AA01']`, unstamped | 5 | 5 | 5 |

The report path is covered by `tests/licenseSnapshotAllExcluded.test.js` (real `buildReportData`:
`licenses` 0 and `kpi` = base points for row 1). Note how the report works: `kpi` comes from
`computeKPI(sanitizedRow, rules)` and the licence count from `computeLicenseSnapshot`; both must
honour stamped rows. Add report-path tests for rows 5 and 6 (stamped) the same way, with the row
carrying `licenseReconciled: true`; check first that `sanitizeRow` in `reportingLegacyMath.js`
keeps that field and add it there if it does not.

## 4. Server API (module declarations, base `/api/v4/declarations`)

Envelope and errors follow the module (`{ ok: true, ... }`, `{ ok: false, error: { code, message } }`).
New routes are registered in `licenseReconcileRoutes.ts` and mounted from `declarationsRoutes.ts`
**before** `router.get('/:declarationId/events'` so `reconcile` is not read as an id.

### 4.1 Plan (pure): `licenseReconcilePlan.ts`

```ts
export type ReconcileCandidate = {
  id: string; key: string; declaration_no: string; declared_at: string; tax_code: string;
  agency_text: string; reviewed: boolean; license_count: number;
  source_codes: string[]; excluded_codes: string[]; rule_stamp: string;
};
export type ReconcileMode = 'import' | 'rule_change' | 'period' | 'keys' | 'backfill';
export type ReconcileOptions = {
  mode: ReconcileMode; ruleSet: KpiRuleSet; activeStamp: string;
  applyFrom: string;          // '' = no lower bound; used only by mode 'rule_change'
  includeManual: boolean; includeReviewed: boolean; // includeReviewed is true only for 'backfill'
};
export type ReconcileChange = {
  id: string; key: string; declaration_no: string; declared_at: string;
  beforeExcluded: string[]; afterExcluded: string[]; beforeCount: number; afterCount: number;
  stampOnly: boolean;        // codes and count already right, only the stamp is written
  overrodeManual: boolean;
};
export type ReconcilePlan = {
  willChange: ReconcileChange[];   // rows whose codes or count change
  willStamp: ReconcileChange[];    // stampOnly rows
  skippedNoSource: number; skippedReviewed: number; skippedManual: number;
  skippedBeforeApplyFrom: number; alreadyCurrent: number;
};
export function classifyLicenseReconcile(candidates: ReconcileCandidate[], options: ReconcileOptions): ReconcilePlan
```

Classification of one candidate, first matching row wins:

| # | Condition | Class |
|---|---|---|
| 1 | `source_codes` empty | `skippedNoSource` |
| 2 | `reviewed` and not `includeReviewed` | `skippedReviewed` |
| 3 | `rule_stamp === 'manual'` and not `includeManual` | `skippedManual` |
| 4 | mode `rule_change`, `applyFrom` not empty, `declared_at < applyFrom` | `skippedBeforeApplyFrom` |
| 5 | result of `reconcileLicenseCodes` equals the stored excluded codes (as sets) and `license_count` equals the included count: when `rule_stamp === activeStamp` → `alreadyCurrent`, else → `willStamp` | |
| 6 | otherwise | `willChange` (`overrodeManual` true when the stamp was `manual`) |

Test table for `tests/server-v4/licenseReconcilePlan.test.js` (rule set of 3.1, activeStamp `r@2`,
mode `period` unless said):

| Candidate | Options | Expected class |
|---|---|---|
| source `[]` | | `skippedNoSource` |
| source `['AA01']`, excluded `[]`, count 1, reviewed | | `skippedReviewed` |
| same, reviewed | mode `backfill`, includeReviewed | `willChange`, after excluded `['AA01']`, after count 0 |
| source `['AA01']`, stamp `manual` | | `skippedManual` |
| same | includeManual | `willChange`, `overrodeManual` true |
| source `['AA01','CC03']`, excluded `[]`, count 2, stamp `''` | | `willChange`, after `['AA01']`, count 1 |
| source `['AA01','CC03']`, excluded `['AA01']`, count 1, stamp `''` | | `willStamp` |
| same, stamp `r@2` | | `alreadyCurrent` |
| same, stamp `r@1` | | `willStamp` |
| source `['CC03']`, excluded `['CC03']`, count 0, stamp `r@1` | | `willChange`, after excluded `[]`, count 1 |
| source `['AA01']`, date `2026-10-31` | mode `rule_change`, applyFrom `2026-11-01` | `skippedBeforeApplyFrom` |
| source `['AA01']`, date `2026-11-01` | mode `rule_change`, applyFrom `2026-11-01` | `willChange` |
| source `['AA01']`, date `2026-10-31` | mode `rule_change`, applyFrom `''` | `willChange` |

### 4.2 Store: `postgresLicenseReconcileStore.ts`

```ts
export type ReconcileScope =
  | { kind: 'range'; from: string | null; to: string | null }
  | { kind: 'keys'; keys: string[] }
  | { kind: 'from'; from: string | null };          // rule_change and backfill
export class PostgresLicenseReconcileStore {
  constructor(pool)
  readCandidates(scope: ReconcileScope, page: { afterId: string; limit: number }): Promise<ReconcileCandidate[]>
  applyChanges(input: { changes: ReconcileChange[]; stamps: ReconcileChange[]; ruleStamp: string;
                        mode: ReconcileMode; actor: string; now: string }): Promise<{ changed: number; stamped: number }>
  markManual(ids: string[], now: string): Promise<number>
}
```

- `readCandidates`: one query on `declarations d` (not deleted) with the scope filter, keyset
  pagination `d.id::text > $afterId ORDER BY d.id::text LIMIT $limit`, and two aggregated arrays
  from `declaration_license_codes` (all codes, excluded codes) exactly like
  `postgresDeclarationAsyncReader.ts` builds `license_source_codes` and `license_excluded_codes`.
  `key` is `declaration_no || '_' || COALESCE(branch_code, '')`. Scope `keys` filters on that
  expression with `= ANY($1::text[])`.
- `applyChanges` in one `withPgTransaction`: for `changes`, (1) `UPDATE declaration_license_codes
  SET is_excluded = (code = ANY(<after excluded of that declaration>))` using `unnest` of ids and
  a JSON array per id; (2) `UPDATE declarations SET license_count, license_rule_stamp,
  license_reconciled_at ... WHERE d.id::text = u.id AND d.deleted_at IS NULL AND (d.reviewed = FALSE
  OR $includeReviewed)`; (3) one `declaration_events` row per change (payload of section 2). For
  `stamps`: step (2) only with the same guard, no event. Returns the affected row counts.
- `markManual`: `UPDATE declarations SET license_rule_stamp = 'manual', license_reconciled_at = $2
  WHERE id::text = ANY($1) AND deleted_at IS NULL`.
- A failed statement rolls the batch back and throws; the service turns it into a Vietnamese
  message.

Store tests use a fake pool and assert: the SQL of each step is issued once per batch, the
parameters hold the ids and codes of the plan, the reviewed guard is in the UPDATE text, an error
in step (2) issues `ROLLBACK`.

### 4.3 Service: `licenseReconcileService.ts`

```ts
export type ReconcileSummary = {
  checked: number; changed: number; stamped: number;
  skippedNoSource: number; skippedReviewed: number; skippedManual: number;
  skippedBeforeApplyFrom: number; alreadyCurrent: number;
  ruleStamp: string; ruleSetName: string; failed: string | null;
};
export class LicenseReconcileService {
  constructor(store, rules: { load(): Promise<{ ruleSet: KpiRuleSet; stamp: string; applyFrom: string } | null> }, clock = () => new Date().toISOString())
  preview(scope, options): Promise<{ summary: ReconcileSummary; sample: ReconcileChange[]; willChange: number }>
  apply(scope, options & { expectedWillChange?: number; actor: string }): Promise<ReconcileSummary>
  reconcileKeys(keys: string[], input: { mode: 'import' | 'keys'; actor: string }): Promise<ReconcileSummary>
  reconcileForRuleChange(input: { actor: string }): Promise<ReconcileSummary>
  markManual(ids: string[]): Promise<void>
}
```

- Both `preview` and `apply` page through `readCandidates` with `limit = 500` until a page is
  shorter than the limit, classify each page, and add the counts. `sample` is the first 200
  `willChange`.
- `apply` with `expectedWillChange`: first run the whole classification without writing; when the
  number of `willChange` differs, throw 409 `preview_stale` "Dữ liệu đã thay đổi kể từ lúc xem
  trước. Hãy xem trước lại rồi đối chiếu."; otherwise apply page by page.
- `reconcileKeys` and `reconcileForRuleChange` never throw: on any error they return a summary with
  `failed` set (R3.2). `reconcileForRuleChange` uses scope `{ kind: 'from', from: applyFrom || null }`
  and mode `rule_change`. When `rules.load()` returns null: `failed` is the sentence of R3.5.
- Mode `backfill` is reached only through `apply` with `{ mode: 'backfill' }` and needs
  `accountManage`; it sets `includeReviewed: true`, `includeManual: false`.

`importLicenseRules.ts` builds the `rules` argument from `persistence.kpiRulesReader`:
`readRuleCollection()`, pick the set with `id === activeId` (else the first set, else null), return
`{ ruleSet, stamp: ruleStampOf(ruleSet), applyFrom: ruleSet.applyFrom || '' }`.

### 4.4 Routes

| Route | Body | 200 |
|---|---|---|
| `POST /reconcile/preview` | `{ from?: 'yyyy-mm-dd', to?: 'yyyy-mm-dd', keys?: string[], includeManual?: boolean }` (either a range or keys; both empty = every declaration) | `{ ok: true, summary, sample, willChange }` |
| `POST /reconcile` | same + `expectedWillChange: number`, `mode?: 'period' | 'backfill'` | `{ ok: true, summary }` |

Validation with zod like the other routes of the file; dates must match `^\d{4}-\d{2}-\d{2}$`;
`keys` at most 5,000. Errors:

| Case | Status, code | Message |
|---|---|---|
| no session | 401 `auth_required` | "Bạn cần đăng nhập để đối chiếu giấy phép." |
| no `importEdit` and no `accountManage` | 403 `forbidden` | "Bạn không có quyền đối chiếu giấy phép." |
| `mode: 'backfill'` without `accountManage` | 403 `forbidden` | "Chỉ quản trị viên được đối chiếu toàn bộ dữ liệu." |
| bad body | 400 `invalid_request` | "Khoảng ngày hoặc danh sách tờ khai không hợp lệ." |
| `expectedWillChange` differs | 409 `preview_stale` | sentence of 4.3 |
| no rule set | 409 `no_rule_set` | "Chưa có bộ quy tắc KPI đang áp dụng. Hãy lưu một bộ quy tắc trước." |
| SQLite mode | 501 `not_supported` | sentence of T5 |
| guest (public viewer) | 401 | same as no session |

### 4.5 Reading declarations (R2.2)

`postgresDeclarationAsyncReader.ts`: add to the SELECT and to the GROUP BY
`COALESCE(d.license_rule_stamp, '') AS license_rule_stamp` and
`d.license_reconciled_at::text AS license_reconciled_at`; map to `licenseRuleStamp`,
`licenseReconciledAt`, `licenseReconciled` (stamp not empty). Then follow one row through
`DeclarationsRepository.coerceDeclarationRecord`, the list route `GET /` and
`GET /imports/search`: if a step copies named fields only, add the three fields there.

`licenseReconcileState` is added where the route builds its response rows: the controller loads
the active rule once per request (same loader as 4.3; null → `activeStamp: ''`) and maps each row
with the pure function of 3.3 (`sourceCount = licenseSourceCodes.length`).

`packages/domain/src/declSearch.js`: add the filter `needsReconcile` exactly the way `noStaff` is
handled (normalise at line ~283, pass through at ~394, apply at ~560):
`row.licenseReconcileState === 'stale'`. Add `needsReconcile` and `filterNeedsReconcile` to the
zod query schema in `declarationsController.ts` beside `noStaff`.

## 5. Where reconcile runs by itself

### 5.1 New rows in the import plan (R3.1)

`declarationsImportPlan.ts`: new optional dependency

```ts
export type ImportLicenseRulesLookup = { load(): Promise<{ ruleSet: KpiRuleSet } | null> };
// DeclarationImportPlanDeps gets: licenseRules?: ImportLicenseRulesLookup
```

Load it once before the row loop (next to the assignee lookup; a rejected `load()` is caught and
treated as null here, unlike the assignee lookup: R3.5). In the branch `if (!existing)`, before
`previewRow` is built:

```ts
if (licenseRuleSet) {
  const result = reconcileLicenseCodes(
    { sourceCodes: mapped.licenseSourceCodes, agencyText: String(mapped.agency_text ?? '') }, licenseRuleSet);
  mapped = applyLicenseReconcileToRecord(mapped, result);
}
```

Existing rows are not touched in the plan (their merge rules stay as they are); 5.2 handles them.

### 5.2 After the commit (R3.1, R3.2)

`declarationsImportService.ts`: new optional constructor parameter (last)
`licenseReconcile?: { reconcileKeys(keys, input): Promise<ReconcileSummary> }`. In
`commitEcusImport`, after `registerMstDiscoveryAfterCommit`:

```ts
const licenseReconcile = this.licenseReconcile
  ? await this.licenseReconcile.reconcileKeys(plan.commitEntries.map((entry) => entry.key), { mode: 'import', actor: commitActor })
  : null;
```

and return it in the response as `licenseReconcile`. Do the same in the commit of
`declarationsFileImportService.ts`. Add `licenseReconcile?: ReconcileSummary | null` to the response
types. Wire in `declarationsRoutes.ts` (new options `licenseReconcileStore`, `kpiRulesReader`) and
pass them from `build-v4-app.ts` at the place that passes `mstAssignmentsReader` (line ~311);
PostgreSQL mode only, otherwise undefined.

### 5.3 Saving the active rule set (R3.3)

`kpiRulesService.ts`: new optional constructor dependency
`afterActiveRuleChange?: (input: { actor: string }) => Promise<ReconcileSummary>`. Call it after
the transaction of `saveSet`, `activate` and `restoreCollection` has committed, only when the
saved or activated set is the active one (`collection.activeId`), and put the result in the
response as `licenseReconcile` (null when not called). `createSet` and `deleteSet` do not call it.
The dependency is `LicenseReconcileService.reconcileForRuleChange`, wired in `build-v4-app.ts`.
Never let an error of the callback fail the save (the callback itself never throws, 4.3; wrap it
anyway).

New route `POST /api/v4/kpi-rules/sets/:ruleId/reconcile-preview`, body
`{ ruleSet: <draft rule set> }`: returns `LicenseReconcileService.preview` for scope
`{ kind: 'from', from: draft.applyFrom || null }`, mode `rule_change`, using the **draft** as the
rule set and stamp `draft` (so nothing is `alreadyCurrent`). Read-only; needs the permission to
edit rules; registered before `router.put('/sets/:ruleId'`.

### 5.4 Edits by hand (R3.4)

`postgresDeclarationsStore.ts`: `shouldSyncLicenseCodes(normalizedPatch)` already tells whether a
patch touches licence fields. When it is true, the UPDATE of that declaration also sets
`license_rule_stamp = 'manual', license_reconciled_at = <timestamp of the patch>` (same transaction;
extend `UPDATE_DECLARATION_SQL` with two parameters or add a second statement). Applies to
`patchDeclaration` and to the batch path used by `sharedSyncDeclarationPatch.ts`.

## 6. Declarations list (browser)

### 6.1 Column, filter, card (R5.1)

`ReconcileStateBadge.jsx` renders from `row.licenseReconcileState`:

| State | Text | Token |
|---|---|---|
| `stale` | "Cần đối chiếu lại" | warning (`--ds-warning-text` on `--ds-warning-surface`) |
| `current` | "Đã đối chiếu" | muted text, no surface |
| `frozen` | "Đã đối chiếu" + title "Giữ theo quy tắc trước (đã rà soát hoặc trước ngày áp dụng)" | muted |
| `manual` | "Đã đối chiếu" + small "Sửa tay", title "Giấy phép đã sửa tay; không tự đối chiếu lại" | muted |
| `none` | "—" with `aria-label="Không có giấy phép"` | muted |
| missing field (SQLite mode) | nothing | |

Where the state comes from: rows of the server search carry `licenseReconcileState` (4.5). Rows of
the browser cache (`decl_rows_v1`, read through shared-sync) carry only the stamp fields, so add
`reconcile/reconcileState.js` with `rowReconcileState(row, activeRule)`: return
`row.licenseReconcileState` when present, otherwise call `licenseReconcileState` of
`@kpi/domain` (check how other files of `src/` import from `packages/domain`) with
`sourceCount = (row.licenseSourceCodes || []).length`, `stamp = row.licenseRuleStamp || ''`,
`activeStamp = ruleStampOf(activeRule)`, `activeApplyFrom = activeRule.applyFrom || ''`,
`reviewed`, `declaredAt = row.date`. The active rule is the set `activeId` of the collection the
list already loads for `computeKPI` (`rules` prop of the results surface). The badge, the card
count and the client-side filter all use this one function.

The column "Đối chiếu" goes after the licence count column and is part of the column
configuration like the others (default visible). Filter state `filterNeedsReconcile` lives in
`useDataImporterSessionController.js` beside `filterNoStaff`, initialised from the URL parameter
`needsReconcile=1`, cleared by `loadSavedRows` only when `preserveFilters` is false (already the
case for every filter in `useDataImporterSavedSession.js`: add the new setter to that block),
sent to the server search as `needsReconcile=1` in `useDataImporterResultRows.js`, and shown as a
chip "Cần đối chiếu lại" in `DataImporterListControlsPanel.jsx`. Summary card in `ImportListTab.tsx`
beside `missingStaff`: label "Cần đối chiếu lại", count = rows with state `stale`, click toggles
the filter; hidden when the count is 0.

### 6.2 Tool "Đối chiếu lại kỳ này" (R5.2)

`DataImporterDuplicateWorkflowControls.jsx`: the item "Đối chiếu KPI tự động" becomes "Đối chiếu
lại kỳ này" and opens `ReconcileDialog`. The dialog gets `{ from, to }` of the list's date filter
(empty = every date) and the label of that range.

```
┌ Đối chiếu lại giấy phép ─────────────────────────────────────┐
│ Kỳ: 01/11/2026 – 30/11/2026 · Bộ quy tắc: Rule v2            │
│                                                              │
│ 38 tờ khai sẽ đổi số giấy phép · 1.204 tờ đã đúng            │
│ Giữ nguyên: 12 đã rà soát · 3 đã sửa tay · 410 không có mã   │
│ [ ] Đối chiếu lại cả 3 tờ đã sửa tay giấy phép               │
│                                                              │
│ Số tờ khai   Ngày        Loại trừ trước → sau     GP trước→sau│
│ 108875275500 01/12/2026  — → AA01                  2 → 1     │
│ … (tối đa 200 dòng, "và N tờ khác")                          │
│                                                              │
│                          [Để nguyên]  [Đối chiếu lại 38 tờ]  │
└──────────────────────────────────────────────────────────────┘
```

States: loading "Đang xem trước…"; nothing to do "Tất cả tờ khai trong kỳ đã được đối chiếu." with
one button "Đóng"; error (sentence of the server) with "Thử lại"; applying "Đang đối chiếu…" with
both buttons disabled; done: close, toast "Đã đối chiếu lại 38 tờ khai." (numbers from the server
summary; when `stamped > 0` and `changed === 0`: "Đã ghi nhận đối chiếu cho N tờ khai, không tờ nào
đổi số giấy phép."), then reload the list with `loadSavedRows({ bypassConfirm: true,
preserveFilters: true })`. 409 `preview_stale`: show the sentence and run the preview again.
Ticking the checkbox runs the preview again with `includeManual: true`.

All text lives in `reconcileCopy.js`. `licenseReconcileApi.js` exports `previewReconcile(body)` and
`applyReconcile(body)` built on the same request helper as `mstPeriodsApi.js`; errors carry
`status`, `code`, `message`.

### 6.3 Wizard result (R5.3)

`ImportResultPanel.tsx` shows one line when the result has `licenseReconcile`:
"Giấy phép: đã đối chiếu N tờ khai, M tờ đổi số giấy phép." or, when `failed` is set,
"Giấy phép: chưa đối chiếu được (<failed>). Vào Tờ khai › Công cụ › Đối chiếu lại kỳ này." with the
warning token.

### 6.4 Removal (T8) and F9

Delete `useDataImporterLicenseExclusions.js`, `tests/useDataImporterLicenseExclusions.test.jsx` (if
it exists) and every prop that only carried `handleApplyLicenseExclusion` /
`handleAutoApplyLicenseExclusion` / `canAutoReconcile` through
`useDataImporterResultsSurface.jsx`, `useDataImporterContainerProps.js`,
`useDataImporterSessionController.js`, `dataImporterListProps.js`,
`DataImporterSelectionActions.jsx`, `useDataImporterEditAccess.js`. Before deleting a prop, list
its readers with `git grep -n <name> -- src tests`; stop if a reader is outside the files named
here. The tool is shown when the user may edit declarations (same condition the old item used:
`canAutoReconcile && canEdit && mode === "saved"`; keep `canAutoReconcile` if it is the only source
of the role check and rename nothing).

F9: in `DataImporterGridToolbarControls.jsx` the button is disabled when `canSave` is false; find
where `canSave` is computed and make it `rowDiffMap.size > 0` (it is true too often today).

## 7. "Quy tắc KPI" screen

### 7.1 Features that must still exist (tick each in `progress.md` before and after)

Rule sets: select, add ("Thêm bộ quy tắc"), delete (not the last one), set as active ("Đặt làm
mặc định"), name, note. Groups: title, description, type codes (multi-select with the codes found
in declarations), base points, points per item, tiers (when `perItem` is 0 and tiers exist).
Licence: default points, excluded codes, points per code table, exclusions per agency (agency +
codes, suggestions from the agency catalogue). C/O bonus: on/off, points per declaration, points
per line. Apply: "Áp dụng từ ngày", "Tính lại khi lưu" checkbox (removed: 7.4), save, reset,
export this set, import this set (`data-testid="import-rule-json"`), export all, import all
(`data-testid="import-rules-collection"`), delete. Simulation (replaced by the impact dialog, 7.4).
History tab: list, expand details, refresh, restore. Test tab: test a stored declaration, test
typed values. Read-only banner.

### 7.2 Layout and files

```
┌ Quy tắc KPI ────────────────────────────────────────────────────────────────┐
│ [Bộ quy tắc] [Lịch sử phiên bản] [Kiểm thử]                                 │
├──────────────┬──────────────────────────────────────────────────────────────┤
│ Bộ quy tắc   │ Tên [Rule v2            ] Ghi chú [                     ]    │
│ ● Rule v2    │ Áp dụng từ ngày [01/11/2026]   Phiên bản 7 · lưu 01/12/2026  │
│   Đang áp dụng│                                                              │
│ ○ Thử nghiệm │ Nhóm loại hình                                               │
│   Chưa lưu   │  Nhóm    Mã loại hình        Cơ bản  Mỗi mục hàng  Bậc       │
│ [+ Thêm]     │  Nhóm 1  A11, A12, +3 mã [✎]  [1,0]   [0,1]        —         │
│              │  Nhóm 2  E21, E31 [✎]         [1,5]   [0]          3 bậc [✎] │
│              │ Giấy phép                                                    │
│              │  Điểm mặc định [0,5]  Mã loại trừ [AA01 ×][BB02 ×][+]        │
│              │  Điểm theo mã (bảng)   Loại trừ theo đại lý (bảng)           │
│              │  412 tờ khai đang có mã bị loại trừ · Xem trong Tờ khai      │
│              │ Thưởng C/O  [x] Bật   Mỗi tờ khai [0,5]  Mỗi dòng [0,1]      │
│              │ ⚠ Mã loại hình G13 có trong 14 tờ khai nhưng chưa thuộc nhóm │
├──────────────┴──────────────────────────────────────────────────────────────┤
│ 3 thay đổi chưa lưu   Xem thay đổi   Hoàn tác      ⋯ (xuất/nhập/xoá)  [Lưu] │
└─────────────────────────────────────────────────────────────────────────────┘
```

| File | Role |
|---|---|
| `RulesEditor.tsx` | page, the three tabs, wires hooks to the parts; stays under 300 lines |
| `RuleSetList.jsx` | list on the left (select at 390px); replaces the set picker of `RulesGeneralInfoPanel.jsx` |
| `RulesGeneralInfoPanel.jsx` | name, note, "Áp dụng từ ngày", version line only |
| `RuleGroupsTable.jsx` | one row per group, inputs in place; the type-code cell opens `CodeMultiSelect` in a popover; tiers open `TierEditor` in a popover |
| `RuleLicenseSection.jsx` | default points, excluded codes, `LicensePointTable`, `AgencyExcludeEditor`, the count line of R6.7 |
| `RuleBonusSection.jsx` | C/O |
| `RuleSaveBar.jsx` | the bottom bar; the "⋯" menu holds export, import, delete |
| `RuleChangesDialog.jsx` | "Xem thay đổi" and the history comparison |
| `RuleImpactDialog.jsx` | 7.4 |
| `controls/*` | kept; token refresh only |
| deleted | `RulesConfigTabsPanel.jsx`, `RulesSimulationPanel.jsx`, `RulesApplyActionsPanel.jsx` and their tests, after their features are covered by tests of the new parts |

`useRulesConfigState.js` and `useRulesTestWorkspace.js` keep their interface. All new text goes to
`rulesEditorCopy.js`.

### 7.3 Pure models (`rules-editor/model/`)

```js
// ruleDiff.js
export function diffRuleSets(before, after)
// -> [{ path: 'groups.group1.base', label: 'Nhóm 1 · Điểm cơ bản', before: '1', after: '1,5' }, ...]
```

Compared fields and labels: `name` "Tên", `description` "Ghi chú", `applyFrom` "Áp dụng từ ngày"
(dd/mm/yyyy, empty = "Ngay"); per group (label prefix = group title): `codes` "Mã loại hình"
(sorted, joined with ", "), `base` "Điểm cơ bản", `perItem` "Điểm mỗi mục hàng", `tiers` "Bậc"
(`from–to: points` joined with "; "); licence: `defaultPoints` "Giấy phép · Điểm mặc định",
`exclude.codes` "Giấy phép · Mã loại trừ", `codePoints` "Giấy phép · Điểm theo mã"
(`CODE=points`), `exclude.agencies` "Giấy phép · Loại trừ theo đại lý" (`agency: codes`);
`bonuses.co.enabled` "Thưởng C/O · Bật" ("Có"/"Không"), `.points` "Thưởng C/O · Mỗi tờ khai",
`.perLine` "Thưởng C/O · Mỗi dòng". Numbers are shown with a decimal comma. Order of codes does
not make a difference. Tests: one per field (changed, unchanged), an added and a removed group,
reordered codes give no entry, identical sets give `[]`.

```js
// ruleImpact.js
export function summarizeRuleImpact(rows, savedRule, draftRule, computeKPI)
// -> { totalBefore, totalAfter, byStaff: [{ name, team, count, before, after, diff }], byTeam: [...] }
```

`name` is `row.nhan_vien || 'Chưa gán'`, `team` is `row.team || '—'`; sort by `Math.abs(diff)`
descending then name with `localeCompare('vi')`; round to one decimal at the end only. Tests with
a fake `computeKPI` (`(row, rule) => row.base * rule.factor`): two staff, one unassigned row,
equal rules give all diffs 0, empty rows give empty lists.

```js
// ruleWarnings.js
export function findRuleWarnings(rule, declarationTypeCodeCounts /* Map code -> count */)
// -> [{ kind: 'code_in_two_groups' | 'code_without_group' | 'excluded_and_scored' | 'agency_without_codes', message }]
```

Messages: "Mã loại hình A11 nằm ở cả Nhóm 1 và Nhóm 2." · "Mã loại hình G13 có trong 14 tờ khai
nhưng chưa thuộc nhóm nào (0 điểm)." · "Mã giấy phép AA01 vừa bị loại trừ vừa có điểm riêng; mã
này sẽ không được tính điểm." · "Đại lý HQ BAC NINH chưa có mã giấy phép loại trừ nào." One test
per kind and one with no warning.

### 7.4 Saving (R6.4, R6.5)

Flow of "Lưu": (1) when the set is the active one, open `RuleImpactDialog`: left table "Theo nhân
viên", right "Theo tổ" from `summarizeRuleImpact(getData(), savedSnapshot, rule, computeKPI)`;
below, from `POST /api/v4/kpi-rules/sets/:ruleId/reconcile-preview`: "Sẽ đối chiếu lại N tờ khai
từ dd/mm/yyyy (M tờ đổi số giấy phép). Giữ nguyên: A đã rà soát, B đã sửa tay, C trước ngày áp
dụng." (when the request fails: "Chưa xem trước được phần đối chiếu: <lý do>." and saving is still
allowed); buttons "Quay lại" and "Lưu và áp dụng". (2) When the set is not active: save directly.
(3) `saveRules` returns the server response including `licenseReconcile`; the message is built
from it:

| Response | Message |
|---|---|
| not active set | "Đã lưu bộ quy tắc <tên>." |
| `licenseReconcile` with `failed === null` | "Đã lưu bộ quy tắc <tên>. Đã đối chiếu lại N tờ khai từ dd/mm/yyyy, M tờ đổi số giấy phép." (`N = changed + stamped + alreadyCurrent`, `M = changed`; without a date: "…N tờ khai, M tờ…") |
| `failed` set | "Đã lưu bộ quy tắc <tên>, nhưng chưa đối chiếu lại được giấy phép: <failed> Vào Tờ khai › Công cụ › Đối chiếu lại kỳ này." |
| null (SQLite mode) | "Đã lưu bộ quy tắc <tên>." |

The checkbox "Tính lại khi lưu" (`applyNow`) and the `recalcFrom` option are removed from the
interface, from `useRulesEditorWorkflow.js` and from `rulesMutations.js` (keep the audit entry,
drop its `recalcFrom` meta). `src/lib/rulesApi.js` gets `previewReconcile(ruleId, ruleSet)`.

"Hoàn tác" is the existing reset. Leaving the page or selecting another set with unsaved changes
asks "Bỏ 3 thay đổi chưa lưu?" with "Ở lại" / "Bỏ thay đổi" (use `useAppDialog().confirm`).

### 7.5 History comparison (R6.9)

Each history entry gets "So với bản trước": opens `RuleChangesDialog` with
`diffRuleSets(previousEntry.snapshot, entry.snapshot)`; for the oldest entry the button is absent.
Check in `RulesHistoryPanel.jsx` how an entry exposes its stored rule set and use that field.

### 7.6 Second pass (R8, tasks D6 to D9)

Added 2026-12-02. Nothing here changes the server or the rule format.

**Searchable fields (R8.1 to R8.3).** New pure module `model/optionSearch.js`:

```js
export function foldText(value)            // lower case, NFD, combining marks removed, 'đ' -> 'd'
export function filterOptions(options, query)
// options: [{ value, label?, hint?, count?, keywords?: string[] }]; query '' -> all, same order;
// a row matches when foldText of value, label, hint or any keyword contains foldText(query).
```

New control `controls/OptionCombobox.jsx`: one value, built like `CodeMultiSelect.jsx` (`Popover`
+ `Command`), props `{ value, onChange, options, placeholder, searchPlaceholder, emptyLabel,
addLabel, allowCustom = true, excludeValues = [], disabled, transformCustom }`. It filters with
`filterOptions` itself and passes `shouldFilter={false}` to `Command` (the test setup replaces
`@/components/ui/command.tsx` with a mock that does not filter: see `vitest.setup.js`). The
trigger shows the value or the placeholder; each row shows the label, the hint under it and
"N tờ" on the right when `count > 0`; when the typed text matches no value and `allowCustom`,
the first row is `${addLabel} "TEXT"`. `LicenseCodeInput.jsx` and `AgencyInput.jsx` keep their
names and props and render `OptionCombobox` (licence: `transformCustom` upper-cases; agency:
free text kept as typed). The `datalist` elements go away.

Cursor bug: in `LicensePointTable.jsx` and `AgencyExcludeEditor.jsx` the row key becomes the row
index (`key={index}`), never the typed text. Rows are controlled, so deleting a row with index
keys is correct.

`useRulesConfigState.js` (interface kept, two additions): each catalogue entry of
`agencyOptions` gets `keywords: [fullName, shortName, taxCode]` and `hint: fullName`; a new
value `systemAgencyKeys` (a `Set` of `normalizeAgencyKey(name)` from the catalogue, the MST
assignments and the declarations, **without** the names that only come from the rule set).
`normalizeAgencyKey` is exported by `packages/domain/src/licenseSummary.js`; it is the
normalisation the exclusion rule uses, so the warning and the rule agree.

`ruleWarnings.js`: `findRuleWarnings(rule, declarationTypeCodeCounts, systemAgencyKeys)`; the
third argument is optional (no argument: no such warning, the tests of D1 stay). New kind
`agency_unknown`, message "Đại lý G&B chưa khớp đại lý nào trong hệ thống. Kiểm tra lại tên ở
Gán MST và Đại lý.". An entry can raise both `agency_unknown` and `agency_without_codes`:
they say different things.

**Layout (R8.5).**

```
[Bộ quy tắc] [Lịch sử phiên bản] [Thử tính điểm]
┌──────────────┬───────────────────────────────────────────────────────────────┐
│ Bộ quy tắc   │ Tên [Rule v2        ] Ghi chú [                          ]    │
│ ● Rule v2    │ Áp dụng từ ngày [dd/mm/yyyy]      Phiên bản 12 · lưu 01/12/2026│
│   Đang áp dụng│ Nhóm loại hình                                                │
│ ○ Thử nghiệm │  Nhóm 1  Loại hình miễn…   [E11, E15, +10 mã ▾]  [0,2] [0,15] —│
│ [Đặt làm     │  Nhóm 2  Luồng đỏ…         [E41, B13, +4 mã ▾]   [0,2] [0,15] —│
│  mặc định]   │  Nhóm 3  Các tờ khai có…   [H11, A11, +6 mã ▾]   [0,2] [0,2]  —│
│ [+ Thêm]     │ Giấy phép   Điểm mặc định [0,3]  Mã loại trừ [2 mã ▾] ZN02 HDGC│
│              │ ┌ Điểm theo mã ────────┐ ┌ Loại trừ theo đại lý ─────────────┐│
│              │ │ ZB02 ▾   [0,4]   ✕   │ │ G&B ▾    [ZB02, ZB03 ▾]       ✕  ││
│              │ │ ZB03 ▾   [0,2]   ✕   │ │ JNB ▾    [ZB02, ZB03 ▾]       ✕  ││
│              │ │ + Thêm mã            │ │ + Thêm đại lý                     ││
│              │ └──────────────────────┘ └───────────────────────────────────┘│
│              │ 94 tờ khai đang có mã bị loại trừ · Xem trong Tờ khai         │
│              │ Thưởng C/O [x] Bật   Mỗi tờ khai [0,3]   Mỗi dòng [0,05]      │
├──────────────┴───────────────────────────────────────────────────────────────┤
│ Chưa có thay đổi   Xem thay đổi   Hoàn tác                       ⋯   [Lưu]   │
└──────────────────────────────────────────────────────────────────────────────┘
```

- `CodeMultiSelect.jsx` gets `showChips = true`. `RuleGroupsTable.jsx` and
  `AgencyExcludeEditor.jsx` pass `showChips={false}` (the trigger text already lists the codes:
  "ZB02, ZB03" or "E11, E15, +10 mã"); the excluded-codes picker keeps its chips.
- `LicensePointTable.jsx` and `AgencyExcludeEditor.jsx` render real tables with a header row and
  a delete button that is an icon (`X` of lucide, `aria-label="Xóa mã ZB02"` /
  `aria-label="Xóa đại lý G&B"`); the two sit in `grid xl:grid-cols-2 gap-6` inside
  `RuleLicenseSection.jsx`.
- `RuleSetList.jsx`: the `select` "Bộ quy tắc mặc định" and its prop `onSetDefault` go away
  (`handleSetDefault` leaves `useRulesEditorWorkflow.js`; `handleSetDefaultButton` stays); the
  button reads "Đặt làm mặc định". The narrow-screen `select` that chooses the open set stays.
- `RulesEditor.tsx`: tab labels "Bộ quy tắc" and "Thử tính điểm"; the editor column gets
  `max-w-5xl`; sections are separated by `border-t border-ds-border-subtle pt-5`.
- Numbers stay `type="number"` inputs (the browser decides comma or point); not in scope.

**History (R8.6).** `fetchRulesHistoryFromServer` (`src/lib/rules.js`) keeps what the server
sends: each entry becomes `{ id, ruleId, version, name, updatedAt, applyFrom, actor, action,
snapshot }` (`id` is the id of the history row, no longer the rule-set id; entries read from the
local fallback have no `actor`/`action` and show "—"). New pure module `model/ruleHistory.js`:

```js
export function buildHistoryRows(entries, { ruleId = null } = {})
// entries newest first. -> [{ entry, previous, changes }] for the entries of ruleId (all when null);
// previous = the next entry in the list with the same ruleId (null for the oldest of that set);
// changes = previous ? diffRuleSets(previous.snapshot, entry.snapshot) : null.
export function historyActionLabel(action)
// 'save' -> 'Lưu', 'import' -> 'Nhập từ file', 'restore' -> 'Khôi phục',
// 'restore_collection' -> 'Khôi phục toàn bộ', anything else -> '—'.
```

`RulesHistoryPanel.jsx`: props `entries, loading, error, isReadOnly, restoringId, ruleSets
(collection.sets), activeRuleId, onRefresh, onRestoreEntry, formatTimestamp`; the props
`collapsed`, `onToggleCollapsed`, `expandedId`, `onToggleExpanded` go away (the collapse button
did nothing; the open row is local state). Columns: "Thời điểm", "Bộ quy tắc", "Phiên bản",
"Người lưu", "Thao tác", "Thay đổi" ("3 thay đổi", "Không đổi", "Bản đầu tiên"), actions ("Xem
thay đổi" when `changes` has rows, "Khôi phục"). "Xem thay đổi" opens the change table in the
row below (reuse the table of `RuleChangesDialog.jsx`: move it to `RuleChangesTable.jsx` and use
it in both). The button "So với bản trước" of D5 is replaced by this; the dialog is no longer
used by the history tab.

**"Thử tính điểm" (R8.7).** New pure module `model/ruleScoreBreakdown.js`:

```js
export function breakdownScore(row, rule, computeKPI)
// -> { total, licenses, co, baseAndItems }, by difference, so the parts always add up:
// total = computeKPI(row, rule)
// licenses = total - computeKPI(rowWithoutLicences, rule)
// co = total - computeKPI(rowWithoutCo, rule)
// baseAndItems = total - licenses - co          (each rounded to 2 decimals at the end)
```

`rowWithoutLicences` and `rowWithoutCo` are copies of the row with every licence field
(`licenseCodes`, `licenseSourceCodes`, `licenseExcludedCodes`, `licenses`, `license_count`,
`so_luong_gp`, `licenseManualCount`, `licensesList`) or every C/O field (`has_co`, `hasCO`,
`co_line_count`, `coLines`) emptied; read `computeKPI` in `src/lib/rules.js` first and empty
exactly the fields it reads (list them in `progress.md`). No scoring formula is copied.
`RulesTestWorkspacePanel.jsx`: one card; the declaration is chosen with `OptionCombobox`
(options: number, company, type; search by number or company; first 50 matches); the typed-values
form stays; the result is a small table with the columns "Bản đã lưu" and "Bản đang sửa" and the
rows "Cơ bản và mục hàng", "Giấy phép", "C/O", "Tổng". `useRulesTestWorkspace.js` additionally
takes `savedRule`.

**One group per type code, code tooltips (R8.9, R8.10; task D8b).** New pure module
`model/groupCodes.js`: `assignGroupCodes(groups, groupKey, codes)` returns
`{ groups, moved: [{ code, fromKey, fromTitle }] }`; only the codes **added** to `groupKey` by
this change are removed from the other groups (a duplicate that existed before is left, so the
"nằm ở cả" warning still shows it). `movedCodesMessage(moved, targetTitle)` groups by source:
"Đã chuyển G12 từ Nhóm 3 sang Nhóm 2." (several codes: "G12, H11"; several sources: one sentence
each). `useRulesConfigState.handleCodesChange` computes the move from the current rule, applies
it in one `updateRule`, and shows the message with `toast.success(msg, { prefix: false })`.
`RuleGroupsTable` gives each picker options whose `label` is "Đang ở Nhóm 3" for codes owned by
another group. `CodeMultiSelect` gets an optional `tooltipTitle`; when at least one code is
selected the trigger is wrapped in `Tooltip` with "`tooltipTitle`: A, B, C". The tooltip trigger
is a wrapper `span` and the button gets `disabled:pointer-events-none`, so the tooltip still opens
when the picker is disabled (guests).

## 8. Tests and acceptance

| Level | What |
|---|---|
| Pure rules | tables of 3.1, 3.3, 3.4, 4.1, 7.3: one test per row |
| Server units | fake-pool tests for the store; service tests with a fake store (paging: 1,200 candidates → 3 pages; `preview_stale`; never-throw paths) |
| Routes | 200, 400, 401, 403, 409, 501 for both reconcile routes and the rules preview route |
| Import | plan tests: new row is reconciled, existing row untouched, no rule set → unchanged; service tests: `reconcileKeys` called with the commit keys, its failure does not fail the commit |
| Frontend | Testing Library on `ReconcileDialog`, the badge, the filter, the rules parts; hook tests for the save flow messages of 7.4 |
| Real database | `.cutover/accept-kpi-reconcile-api.mjs` (task E1) |
| Browser | `.cutover/accept-kpi-reconcile-ui.mjs` (task E2), `node .cutover/measure-shell.mjs` with 0 FAIL |

Test declarations of the acceptance scripts: numbers `999000000011` to `999000000019`, MST
`0999000021`, licence codes `ZZT1`, `ZZT2`. The scripts add `ZZT1` to the excluded codes of the
active rule set at the start and remove it at the end, delete their declarations and events, and
print `SELECT count(*)` of `declarations`, `declaration_license_codes`, `declaration_events`
before and after (equal).

## 9. Risks

| Risk | Guard |
|---|---|
| Numbers of past months change | F3 (licence count) is already fixed and accepted by Lan; stamped-row logic (A2) changes nothing for unstamped rows (table 3.4 rows 1-3, 7 must give today's values) |
| A reconcile rewrites rows it should not | pure classification with a table; reviewed and deleted rows excluded twice (classification and SQL guard); `manual` skipped unless asked; `expectedWillChange` check |
| Import becomes slower or fails | `reconcileKeys` only reads the keys of the commit; it never throws; plan-time step only touches new rows |
| Stored result and report disagree | T1: one function; table 3.4 runs against all three implementations |
| The executor changes merge rules of existing rows | 5.1 forbids it; `tests/server-v4/declarationsImportPlan.test.ts` must stay green untouched except for added cases |
| Rules screen loses a feature | 7.1 checklist before and after in `progress.md`; old panels are deleted only after the new tests cover them |
| Migration not applied in an environment | the reader selects the new columns: a missing column is a loud error at start, not silent; `progress.md` and `task.md` carry the reminder (bead `cng-9tac`) |
