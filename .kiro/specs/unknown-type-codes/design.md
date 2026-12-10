# Design: loại hình chưa có trong quy tắc KPI

Requirements: `requirements.md`. No migration, no new dependency.

## 1. Shape of the change

| Layer | File | Change |
|---|---|---|
| domain | `packages/domain/src/reportingKpiComputation.js` | `detectGroup` stops calling `console.warn` (R1.2) |
| domain | `packages/domain/src/ruleTimeline.js` (+ `.d.ts`) | new `rulesWithLaterCodes(timeline, entry)`; `resolveRuleForDate` returns it (R3) |
| domain | `packages/domain/src/unclassifiedTypeCodes.js` (+ `.d.ts`) | new pure `listUnclassifiedTypeCodes` (R2) |
| domain | `packages/domain/src/reportingLegacyMath.js` | per-row rules through `rulesWithLaterCodes` (R3) |
| shared | `packages/backend-shared/src/reporting/reportingReadModels.js` | `summary.unknownTypeCodes` for the period (R2.2) |
| client | `packages/api-client/src/reportingClient.js` | `toUnknownTypeCodes`, copied onto the view model (R2.2) |
| server | `server-v4/src/modules/kpi-rules/unknownTypeCodes*.ts` | `GET /api/v4/kpi-rules/unknown-type-codes` (R2.1) |
| server | `server-v4/src/modules/declarations/declarationsImportService.ts` | commit result `unknownTypeCodes` (R2.3) |
| UI | `src/components/reporting/overview/todoRows.js`, `ReportViewer.tsx` | todo row (R4.1) |
| UI | `src/components/importWorkspace/importWizard/ImportResultPanel.tsx` | warning line (R4.2) |
| UI | `src/components/rules-editor/UnknownTypeCodesPanel.jsx`, `RulesEditor.tsx` | top block with "Thêm vào nhóm" (R4.3) |
| UI | `src/components/NotificationCenter.tsx`, `src/lib/useUnknownTypeCodes.js` | bell item (R4.4) |
| UI | `src/components/declarations/DeclKpiTab.jsx`, `declarationsCopy.js` | "Chờ phân loại" (R5) |

## 2. Later classification (`rulesWithLaterCodes`, R3)

```
rulesWithLaterCodes(timeline, entry) -> rules
```

- `from(e)` = `e.effectiveFrom ?? ''` (the baseline sorts first).
- `known` = every group code of every entry with `from(e) <= from(entry)` (the versions in force on
  or before the entry), normalized with `trim().toUpperCase()`.
- `later` = entries with `from(e) > from(entry)`, ascending.
- For each later entry, each group, each code not in `known` and not taken yet: take it into a
  copy of that group (`base`, `perItem`, `tiers`, `tierMode`, `title` kept; `codes` = the taken
  codes) stored under the key `later:<effectiveFrom>:<groupKey>`.
- Nothing taken: return `entry.rules` itself (same object, so caches keyed on it keep working).
  Otherwise `{ ...entry.rules, groups: { ...entry.rules.groups, ...taken } }`.
- Result cached in a `WeakMap` keyed by `entry` per timeline array (the report calls it per row).
- Own groups come first in `groups`, so `detectGroup` always prefers the quy tắc của ngày.

`resolveRuleForDate(timeline, ymd, fallback)` returns `rulesWithLaterCodes(timeline, entry)` when an
entry exists. `reportingLegacyMath` uses the same for `rowRules`; license maps stay per entry.

### Test table

Timeline: baseline B {g1: [A11]}, entry E1 from 2026-11-01 {g1: [A11], g2: [B13]}, entry E2 from
2026-12-15 {g1: [A11], g2: [B13], g3: [E54] base 2}.

| Row date | Code | Expected group | Why |
|---|---|---|---|
| 2026-10-05 | E54 | copy of E2.g3 (base 2) | unknown to B, first classified by E2 |
| 2026-11-20 | E54 | copy of E2.g3 | unknown to B and E1 |
| 2026-12-20 | E54 | E2.g3 | own rule |
| 2026-10-05 | B13 | copy of E1.g2 | first later version wins (E1, not E2) |
| 2026-11-20 | Z99 | none | no version has it |

Removal case: B {g1: [A11, C22]}, E1 from 2026-11-01 {g1: [A11]}, E2 from 2026-12-01
{g1: [A11, C22]}: row 2026-11-10 code C22 → none (B knew it, E1 removed it).

## 3. Listing (`listUnclassifiedTypeCodes`, R2)

```
listUnclassifiedTypeCodes(items, { timeline, fallbackRules }) ->
  [{ code, count, firstDate, lastDate }]
```

`items`: `{ code, date, count? }` (count defaults to 1). For each item with a non-empty normalized
code: rules = `resolveRuleForDate(timeline, date, fallbackRules)`; unclassified when
`detectGroup(code, rules).group === null`. Grouped by code; sort count desc, then code asc. Dates are
`YYYY-MM-DD` text; an invalid date counts but does not move first/last.

- Report (R2.2): `buildReportingReadModels` passes the period rows (`filterRowsByRange`, not deleted)
  as items (`code = loai_hinh`, `date = date`) → `summary.unknownTypeCodes`. Client
  `toUnknownTypeCodes` keeps `{ code, count }` with numbers, drops bad entries.
- Server list (R2.1): one SQL over `declarations` grouped by code and Vietnam day
  (`deleted_at IS NULL`, non-empty code), then the pure function with the active timeline and rule
  set read the way `ReportingRepository` reads them. SQLite mode: `{ items: [] }`.
- Import (R2.3): items from the committed entries' rows with the rules the import already resolves;
  any error → `[]` (logged once with prefix `[unknown-type-codes]`), never fails the commit.

## 4. HTTP

`GET /api/v4/kpi-rules/unknown-type-codes` → `{ ok: true, items: [...], total }` where `total` is
the sum of counts. 401 without a session; 403 unless `rulesEdit` or `accountManage`.

## 5. UI

Copy (Vietnamese, plain; no emoji, no middle dot):

| Place | Text |
|---|---|
| todo row | "{n} tờ khai có loại hình chưa có trong quy tắc KPI: {codes}", link "Thêm vào quy tắc" → `rulesHref()` |
| import result | "Có loại hình chưa có trong quy tắc KPI: {codes}. Các tờ khai này đang được 0 điểm phần loại hình cho tới khi được thêm vào quy tắc." + link |
| bell | block title "Quy tắc KPI", line "{n} tờ khai có loại hình chưa có trong quy tắc KPI: {codes}", link "Thêm vào quy tắc" |
| Rules page block | title "Loại hình chưa có trong quy tắc KPI"; per line "{code}: {n} tờ khai, từ {first} đến {last}" (dd/mm/yyyy), select "Chọn nhóm", button "Thêm vào nhóm"; after adding, the line reads "Đã thêm vào {group}, bấm Lưu để áp dụng." |
| declaration KPI tab | "Chờ phân loại: loại hình {code} chưa có trong quy tắc KPI nên phần điểm loại hình đang là 0." |

`{codes}` = codes joined with ", " (at most 5, then "và {k} mã khác"), each with its count in
brackets when more than one code: "E54 (1), X99 (3)".

- Todo row tone amber, id `unknown-type-codes`, only when `can.editRules`.
- Rules page block uses the warning tokens of the existing warnings block
  (`border-ds-warning-soft bg-ds-warning-soft text-ds-warning-text`), `AlertTriangle` icon, sits
  above the groups; hidden when the list is empty; read-only accounts see the list without the
  picker and button. The old client-side `code_without_group` warning is removed (the block
  replaces it).
- Bell: `useUnknownTypeCodes({ enabled })` loads on mount, on window event
  `kpi:rules-saved` and every 60 s while visible (same rhythm as `useSyncInbox`); errors → empty.
  Counted in the badge. Enabled only for quản trị viên.

## 6. Risks

- R3 changes points of old declarations as soon as a code is added: this is D3. Stated in the
  Rules page line after adding ("bấm Lưu để áp dụng").
- Per-row cost: `rulesWithLaterCodes` is cached per entry; report timing must stay within 10% of
  the current probe on the test stack.
