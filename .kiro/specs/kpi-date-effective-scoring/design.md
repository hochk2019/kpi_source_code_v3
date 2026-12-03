# Design: KPI points by declaration date

Read `requirements.md` first. Section numbers here are referenced by `tasks.md`.

## 1. Shape of the change

```
                   write with effectiveFrom (T7)
 "Quy tắc KPI"  ───────────────────────────────►  kpi-rules service
  dialog asks D                                    │ same transaction:
                                                   │  1. rule write (as today)
                                                   │  2. baseline if timeline empty (T4)
                                                   │  3. supersede entries starting >= D (T2)
                                                   │  4. insert entry {D, snapshot in force}
                                                   ▼
                                   kpi_rule_timeline (migration 019)
                                                   │ read with the collection (T6)
            ┌──────────────────────────────────────┼─────────────────────────────┐
            ▼                                      ▼                             ▼
 reports: buildReportData           licence reconcile (import,         browser: declarations
 (ruleTimeline) per row             period, backfill) per row          list + "Quy tắc KPI" tools
            └──────────── all call ruleTimeline.js (pure, packages/domain) ──────┘
```

Nothing is stored per declaration. Points stay computed on read, as today; only the choice of the
rule set per row changes. That keeps one source of truth (the timeline) and makes a supersede take
effect everywhere at once.

## 2. Data model: migration 019

File `server-v4/src/migration/files/019_kpi_rule_timeline.ts`, registered in `index.ts`, same shape
as `014_kpi_rule_sets_history.ts`.

```sql
CREATE TABLE IF NOT EXISTS kpi_rule_timeline (
  id BIGSERIAL PRIMARY KEY,
  effective_from DATE NULL,              -- NULL = mốc gốc (từ đầu)
  rule_key TEXT NOT NULL,                -- id of the rule set as the UI knows it
  rule_version INTEGER NOT NULL DEFAULT 0,
  rule_name TEXT NOT NULL DEFAULT '',
  snapshot JSONB NOT NULL,               -- full rule set in force, as stored in kpi_rule_sets.rules_jsonb
  action TEXT NOT NULL,                  -- baseline | save | import | restore | activate | create | restore_collection
  actor_username TEXT NOT NULL,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  superseded_at TIMESTAMPTZ NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_kpi_rule_timeline_current_from
  ON kpi_rule_timeline (effective_from) WHERE superseded_at IS NULL AND effective_from IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_kpi_rule_timeline_current_baseline
  ON kpi_rule_timeline ((1)) WHERE superseded_at IS NULL AND effective_from IS NULL;
```

`down`: `DROP TABLE IF EXISTS kpi_rule_timeline;`. No foreign key to `kpi_rule_sets` (deleting a set
keeps its entries, like the history table). Snapshots are about 1.3 KB; even one save per working
day for years stays small.

Wire shape of an entry (server to browser, inside the collection):

```ts
type RuleTimelineEntry = {
  id: string;                 // BIGSERIAL as text
  effectiveFrom: string | null; // 'yyyy-mm-dd' or null for the baseline
  ruleSetId: string;          // rule_key
  ruleVersion: number;
  ruleName: string;
  action: string;
  actor: string;
  savedAt: string;            // ISO
  rules: Record<string, unknown>; // snapshot
};
```

## 3. Rules (pure functions): `packages/domain/src/ruleTimeline.js` (+ `ruleTimeline.d.ts`)

| Function | Contract |
|---|---|
| `isYmd(value)` | true for a real calendar date 'yyyy-mm-dd' (2026-02-30 is false) |
| `vietnamYmd(now)` | yyyy-mm-dd of `now` (a `Date`) in UTC+7 (Vietnam has no daylight saving) |
| `normalizeRuleTimeline(input)` | array of valid entries (has `rules` object, `effectiveFrom` null or `isYmd`), sorted by start (baseline first); two entries with the same start: keep the later `savedAt` (then the larger numeric `id`); at most one baseline (same tie rule); input not an array: `[]` |
| `resolveRuleEntry(timeline, ymd)` | R1.2; expects a normalised timeline |
| `resolveRuleForDate(timeline, ymd, fallbackRule)` | `resolveRuleEntry(...)?.rules ?? fallbackRule` |
| `planSupersede(timeline, effectiveFrom)` | ids of entries with `effectiveFrom !== null && effectiveFrom >= D` (R1.3) |
| `applyPlannedEntry(timeline, entry)` | normalised timeline without the superseded entries plus `entry` (browser previews, R5.3) |
| `ruleTimelineKey(timeline)` | ids joined with `,` in timeline order; `''` when empty |
| `timelinePeriods(timeline)` | `[{ from, to, entry }]`: `to` = the day before the next start, `null` for the last |

Test tables (fixtures by hand, ids are strings):

Timeline `T = [B{id:'1', from:null}, E2{id:'5', from:'2026-12-10'}, E3{id:'9', from:'2027-01-01'}]`.

`resolveRuleEntry`:

| Timeline | ymd | Expected |
|---|---|---|
| T | '2026-09-04' | B |
| T | '2026-12-09' | B |
| T | '2026-12-10' | E2 |
| T | '2026-12-31' | E2 |
| T | '2027-01-01' | E3 |
| T | '2030-05-05' | E3 |
| T | '' | null |
| T | '2026-13-01' | null |
| `[]` | '2026-12-10' | null |
| `[E2]` (no baseline) | '2026-12-01' | E2 |
| `[B]` | '2027-06-01' | B |

`planSupersede(T, D)`:

| D | Expected |
|---|---|
| '2026-12-20' | ['9'] |
| '2026-12-10' | ['5', '9'] |
| '2026-11-01' | ['5', '9'] |
| '2027-02-01' | [] |

`normalizeRuleTimeline`:

| Input | Expected |
|---|---|
| `[E3, B, E2]` | `[B, E2, E3]` |
| two entries from '2026-12-10', savedAt 10:00 (id '5') and 11:00 (id '6') | only id '6' |
| entry without `rules` | dropped |
| entry with `effectiveFrom: '10/12/2026'` | dropped |
| `null` | `[]` |

`timelinePeriods(T)`: `[{from:null,to:'2026-12-09',B}, {from:'2026-12-10',to:'2026-12-31',E2}, {from:'2027-01-01',to:null,E3}]`.

`vietnamYmd(new Date('2026-12-04T17:30:00Z'))` = '2026-12-05'; `('2026-12-04T16:59:59Z')` = '2026-12-04'.

## 4. Server writes (module kpi-rules)

### 4.1 Store

`KpiRulesUnitOfWork` gains:

```ts
readTimeline(): Promise<RuleTimelineEntry[]>;                       // entries in force, normalised
appendTimelineEntry(entry: Omit<RuleTimelineEntry, 'id' | 'savedAt'>, supersededIds: string[]): Promise<void>;
```

`appendTimelineEntry` runs `UPDATE kpi_rule_timeline SET superseded_at = NOW() WHERE id = ANY($1::bigint[])`
**before** the `INSERT` (the unique indexes of section 2 would refuse the insert otherwise).
`readCollection()` (uow and `postgresKpiRulesAsyncReader`) returns `{ version, activeId, sets, timeline }`.
SQLite and noop stores: `readTimeline` returns `[]`, `appendTimelineEntry` does nothing, `timeline: []`.

### 4.2 Service: one helper for every write of T7

```ts
private async recordInForce(uow, input: {
  before: StoredRuleCollection;        // uow.collection at transaction start
  effectiveFrom: string;               // already validated
  action: string;
  actor: string;
}): Promise<void>
```

1. `after = await uow.readCollection()`; `inForce = after.sets.find(id === after.activeId)`.
2. `timeline = await uow.readTimeline()`. If empty: append the baseline
   `{ effectiveFrom: null, snapshot: active set of before, action: 'baseline', actor }` with no
   superseded ids (T4). Re-read the timeline.
3. `ids = planSupersede(timeline, effectiveFrom)`; `appendTimelineEntry({ effectiveFrom, snapshot: inForce, … }, ids)`.

Before step 1 the service sets `applyFrom = effectiveFrom` on the set in force (T8):
- `saveRuleSet`: on `plan.ruleSet` before `updateRuleSet` (the client value is overwritten);
- `activateRuleSet`, `createRuleSet` with `setAsDefault`, `restoreCollection`: `updateRuleSet` of the
  set in force with only `applyFrom` changed (same `version`, same `updatedAt`, so its stamp and
  the stamps of rows already reconciled with that content stay valid).

Which writes call it:

| Write | Calls `recordInForce` when |
|---|---|
| `saveRuleSet` (actions save, import, restore) | the saved set is in force after the write |
| `activateRuleSet` | always (also when the set was already active: the date may change) |
| `createRuleSet` | `setAsDefault` is true |
| `restoreCollection` | always |
| `deleteRuleSet` | never; deleting the set in force → 409 `active_rule_set` (T9) before any write |

`effectiveFrom` comes from the body (`effectiveFrom`, string). Missing or `''`: `vietnamYmd(new Date())`.
Not `isYmd`: `KpiRulesHttpError(400, 'invalid_effective_from', 'Ngày áp dụng không hợp lệ.')`, thrown
before the transaction starts. Route schemas (`KpiRulesController.ts`, `kpiRulesRoutes.ts`,
`kpiRuleSetSchemas.ts`) accept the optional field; the service ignores `timeline` in bodies.

The reconcile after the write (`runReconcileAfterSave`) is unchanged: it reads `applyFrom` of the
set in force, which is now `effectiveFrom`.

## 5. Server reads

### 5.1 Repository

`KpiRulesRepository.getRuleCollection()` returns `timeline` with every `rules` normalised by the same
`normalizeRuleSet` it uses for `sets` (so reports get `KpiRuleSet` shapes), then `normalizeRuleTimeline`.
`ReportingSourceSnapshot` gains `ruleTimeline: RuleTimelineEntry[]`.

### 5.2 `buildReportData(rows, { rules, ruleTimeline, … })` (R3.1)

- `timeline = normalizeRuleTimeline(ruleTimeline)`. Empty: everything as today.
- Otherwise, per row after `sanitizeRow`: `entry = resolveRuleEntry(timeline, sanitized.date)`;
  `rowRules = entry ? entry.rules : effectiveRules`. Licence maps cached per entry id in a `Map`
  (built once per entry, not per row).
- `computeKPI(sanitized, rowRules, mapsOf(entry))` and `computeLicenseSnapshot(sanitized, rowRules)`.
- The output `rules` stays the set in force (for display); new output field
  `ruleMode: timeline.length ? 'timeline' : 'single'` and `rulePeriodsInRange`: number of entries
  whose period (section 3, `timelinePeriods`) overlaps `[from, to]` of the report (all of them when
  the report has no range).
- `.d.ts` updated.

### 5.3 Reporting service (R3.2, R3.3, R3.4)

| Query | Passed to `buildReportData` |
|---|---|
| no `ruleId` | `rules: activeRuleSet, ruleTimeline: snapshot.ruleTimeline` |
| `ruleId` = active id | same |
| other `ruleId` | `rules: thatSet`, no timeline (today's "xem thử") |

`materializeMonthlyAggregateSnapshot` passes the timeline. `buildStoredMonthlyAggregateFreshnessKey`
and `projectionState.owner` gain `ruleTimelineKey: ruleTimelineKey(snapshot.ruleTimeline)`; a stored
snapshot whose key differs is stale.

### 5.4 Licence reconcile (R4)

- `ActiveLicenseRules` gains `timeline: Array<{ entry: RuleTimelineEntry; ruleSet: KpiRuleSet; stamp: string }>`
  (stamp = `ruleStampOf(ruleSet)` = `<id>@<updatedAt>` of the snapshot). The loader in
  `build-v4-app.ts` fills it from the collection; empty in SQLite mode.
- `ReconcileOptions` gains `rulesForDate?: (ymd: string) => { ruleSet: KpiRuleSet; stamp: string }`.
  `classifyReconcileCandidates` uses it for each candidate when set, otherwise `ruleSet`/`activeStamp`
  as today.
- `toClassifyOptions` sets `rulesForDate` for modes `import`, `keys`, `period`, `backfill` when the
  timeline is not empty. Mode `rule_change` does not (rows on or after D map to the new entry anyway,
  T2, and rows before D are skipped by L3 of the previous spec).
- `summary.ruleStamp` / `ruleSetName` stay those of the set in force.

## 6. Browser

### 6.1 Collection and declarations list (R5.1, R5.2)

- `normalizeCollection` (`src/lib/rules.js`) keeps `timeline`: each entry's `rules` through
  `normalizeRule`, then `normalizeRuleTimeline`. New export `loadRuleTimeline()` = timeline of
  `loadRuleCollection()`.
- New helper in `src/lib/rules.js`: `rulesForRow(row, { timeline, fallback, today })` =
  `resolveRuleForDate(timeline, isYmd(row?.date) ? row.date : today, fallback)`.
- `useDataImporterRowPresentation.getCardKpiDisplay` and `useDataImporterRowEditing` call
  `computeKPI(row, rulesForRow(row, …))`. `today` = `vietnamYmd(new Date())`, computed once per render
  in the hook that already holds `rules`.
- `restoreRuleCollection` and the JSON export do not send `timeline`.

### 6.2 Save dialog (R6.1, R6.2, R6.7)

`RuleImpactDialog` gains a required date field "Áp dụng từ ngày" (native `type="date"`, value
yyyy-mm-dd, default `vietnamYmd(new Date())`), props `effectiveFrom`, `onEffectiveFromChange`,
`warnings`. Confirm is disabled while the field is empty or invalid.

The workflow hook (`useRulesEditorWorkflow.js`) owns `effectiveFrom` (reset to today each time the
dialog opens) and computes:

```js
const timeline = loadRuleTimeline();
const planned = applyPlannedEntry(timeline, { id: 'draft', effectiveFrom, rules: draft, savedAt: 'z' });
const impact = summarizeRuleImpact(rows,
  (row) => rulesForRow(row, { timeline, fallback: savedSnapshot, today }),
  (row) => rulesForRow(row, { timeline: planned, fallback: draft, today }),
  computeKPI);
```

`summarizeRuleImpact` accepts a rule **or** a function `(row) => rule` for each side (no other
change; existing tests keep passing). Warnings (copy in `rulesEditorCopy.js`, dates dd/mm/yyyy):

| Condition | Text |
|---|---|
| `effectiveFrom < today` and N rows changed points | "Điểm KPI của N tờ khai từ dd/mm/yyyy đến nay sẽ thay đổi." |
| `planSupersede(timeline, effectiveFrom)` not empty | "Lần lưu này thay quy tắc đang áp dụng từ dd/mm/yyyy." (earliest superseded start) |
| `effectiveFrom > today` | "Quy tắc mới bắt đầu tính từ dd/mm/yyyy; trước ngày đó giữ quy tắc hiện tại." |

N = rows whose before and after points differ (rounded to one decimal). `handleSave` sends
`saveRules(rule, { …, effectiveFrom })`; `rulesMutations.saveRules` puts `effectiveFrom` in the body
(it replaces today's `opts.applyFrom`). The message after saving ends with "Áp dụng từ dd/mm/yyyy."
(`buildRuleSaveMessage` gets `effectiveFrom`).

### 6.3 Other writes (R6.3, R6.4, R6.6)

| Action | Dialog |
|---|---|
| "Đặt mặc định" | `RuleImpactDialog` with `before` = timeline, `after` = timeline + entry of that set from D; confirm calls `setDefaultRule(id, { actor, effectiveFrom })` |
| Restore a version of the set in force, import JSON into the set in force | new `RuleEffectiveDateDialog` (title, one sentence, the date field, "Hủy" / confirm); replaces the current `confirm(...)` for those two cases only |
| "Khôi phục toàn bộ" | `RuleEffectiveDateDialog` |
| "Xóa" on the set in force | button disabled, `title` = "Hãy đặt bộ khác làm mặc định trước khi xóa bộ đang áp dụng." |

`RuleEffectiveDateDialog.jsx` (new, `src/components/rules-editor/`): props `open`, `title`,
`description`, `confirmLabel`, `onConfirm(effectiveFrom)`, `onClose`. Uses the same dialog parts as
`RuleImpactDialog`.

### 6.4 "Thông tin chung", simulation, "Thử tính điểm" (R5.3, R6.5)

- `RulesGeneralInfoPanel.jsx`: the date input is removed; for the set in force a line
  "Đang áp dụng từ dd/mm/yyyy" (start of the entry covering today, or "Đang áp dụng từ đầu" for the
  baseline, or nothing when the timeline is empty and `applyFrom` is empty; when the timeline is empty
  and `applyFrom` is set, that date). For another set: nothing.
- Simulation (`runSimulation`) and `useRulesTestWorkspace`: when the edited set is in force, the
  "saved" side uses `rulesForRow(row, { timeline, fallback: savedSnapshot, today })`; labels say
  "Điểm hiện tại (theo ngày tờ khai)" and "Điểm theo bản đang sửa".

### 6.5 "Lịch áp dụng" and report viewer (R7)

- History panel: a section "Lịch áp dụng" above the version list, built from
  `timelinePeriods(loadRuleTimeline())` newest first. Line: "Từ dd/mm/yyyy đến dd/mm/yyyy" ("Từ đầu",
  "nay"), "<tên bộ> · phiên bản N", "<người lưu> · dd/mm/yyyy HH:mm". Empty timeline: the section is
  hidden. Pure model `rules-editor/model/ruleTimelineRows.js` turns periods into display rows.
- Report viewer rule selector (`ReportingPanels.tsx`): the active set's option label gets the suffix
  " (theo ngày tờ khai)".

UI rules of `.devin/skills/kpi-ui-craft/SKILL.md` apply (ds-* tokens, Vietnamese copy, dd/mm/yyyy,
Lucide icons, no emoji).

## 7. Example (used by tests and acceptance)

Declarations: A dated 2026-11-20, B dated 2026-12-15. Licence code `ZZT1` worth 0.4 in the set in
force (version 10). Timeline empty. Today is 2026-12-20.

Save 1: the admin saves `ZZT1 = 0.5` with "Áp dụng từ 2026-12-10". The server writes the baseline
(version 10, from null) and the entry from 2026-12-10 (version 11).

| Row | Points from `ZZT1` before save 1 | after save 1 |
|---|---|---|
| A (2026-11-20) | 0.4 | 0.4 (baseline) |
| B (2026-12-15) | 0.4 | 0.5 |

The dialog of save 1 says "Điểm KPI của 1 tờ khai từ 10/12/2026 đến nay sẽ thay đổi." (only B).

Save 2: the admin saves `ZZT1 = 0.6` from 2026-12-01. Entry 2026-12-10 is superseded; the dialog
says "Lần lưu này thay quy tắc đang áp dụng từ 10/12/2026." and "Điểm KPI của 1 tờ khai từ
01/12/2026 đến nay sẽ thay đổi." (B goes 0.5 to 0.6; A is dated before 01/12 and stays 0.4).
Timeline after save 2: baseline (version 10), entry from 2026-12-01 (version 12).

## 8. Tests and acceptance

| Layer | File | What |
|---|---|---|
| domain | `tests/ruleTimeline.test.js` | section 3 tables |
| domain | `tests/reportingTimeline.test.js` | `buildReportData` with the example of section 7; empty timeline = today's numbers |
| server | `tests/server-v4/kpiRuleTimeline.store.test.ts` | SQL order, unique index conflict impossible, SQLite empty |
| server | `tests/server-v4/kpiRuleTimeline.service.test.ts` | baseline on first write, supersede, each write of section 4.2, 400, 409 |
| server | `tests/server-v4/reportingTimeline.service.test.ts` | section 5.3 table, freshness key |
| server | `tests/server-v4/licenseReconcileTimeline.test.ts` | per-date rules and stamps per mode |
| browser | `tests/rulesTimelineClient.test.js` | `normalizeCollection` keeps timeline, `rulesForRow` |
| browser | `tests/ruleImpactDialogDate.test.jsx`, `tests/useRulesEditorWorkflow.test.jsx` | date field, warnings, body sent |
| browser | `tests/ruleTimelineRows.test.js` | display rows of "Lịch áp dụng" |
| stack | `.cutover/accept-rule-timeline-api.mjs` | section 7 end to end through the API |
| stack | `.cutover/accept-rule-timeline-ui.mjs` | dialog, warnings, "Lịch áp dụng", list KPI |

## 9. Risks

| Risk | Mitigation |
|---|---|
| A back-dated save changes closed months | warning with the number of declarations (R6.2); impact table; lock date proposed as follow-up |
| The baseline is created from a set that was edited between deploy and the first write | impossible: every write goes through `recordInForce`, which reads the content before the write |
| Monthly aggregate cache served with old rules | freshness key includes the timeline key (5.3) |
| Browser and server disagree on the rules of a row | both call the same pure module (T1); acceptance compares the list KPI with the report |
| Many entries make the collection big | ~1.3 KB per entry; superseded entries are not sent |
| A future start date confuses "điểm hiện tại" | warning row 3 of 6.2; "Lịch áp dụng" shows the future period |

## 10. How others solve it (Rule 5 of AGENTS.md)

- SAP pricing condition records have a validity period; a new record whose period overlaps existing
  ones cuts or replaces them ("the existing condition records are updated with the new validity
  periods or replaced and therefore deleted",
  https://learning.sap.com/courses/configuring-pricing-in-sap-s-4hana-sales/using-reports-for-condition-records_eecd5ee0-856f-43ea-8aac-ce0a28977a0c).
  SAP note 2954021 shows customers asking for a deletion flag instead of physical deletion
  (https://userapps.support.sap.com/sap/support/knowledge/en/2954021) — hence T3 (soft supersede).
- Workday payroll evaluates a pay component "based on the appropriate effective date" of each period
  and offers a "No Retro Processing Prior To" date to stop retroactive changes
  (https://doc.workday.com/admin-guide/en-us/payroll/retroactive-payroll/concepts-retroactive-processing-touchpoints/dan1370796353158.html).
  The first part is this spec; the second is the lock-date follow-up of requirements section 4.
- Improvement over both for this app: the impact dialog shows, before saving, exactly which staff
  gain or lose points from the chosen day.
