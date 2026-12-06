# Design: declarations page upgrade, run 1

Read `requirements.md` first. Section numbers here are referenced by `tasks.md`. Open
`mockup.html` in a browser for the look and the flows; this file decides behaviour and text.

## 1. Shape of the change

```
Browser list ── GET /declarations/page ──> declarationPageService ──> PostgreSQL (SQL) | in-memory twin
Detail panel ── GET /declarations/detail, POST /declarations/bulk, existing PATCH, review, delete, reconcile
Ticker (60 s) ─> ecusAutoSyncPlan.dueRun ─> EcusAutoSyncService.run
                   1 window commit (existing import job)      3 backfill commits (existing fetch)
                   2 inventory (new fixed SELECT) + diff      4 late marking (SQL)
Status line ── GET /declarations/sync/status, POST /sync/run;  bell ── GET /sync/inbox
```

| Layer | New files | Changed files |
|---|---|---|
| Database | `server-v4/src/migration/files/021_declarations_page.ts` | `server-v4/src/migration/files/index.ts` |
| Server, read (`server-v4/src/modules/declarations/`) | `declarationPageQuery.ts`, `postgresDeclarationPageStore.ts`, `declarationPageService.ts`, `declarationPageRoutes.ts` | `declarationsRoutes.ts`, `postgresDeclarationAsyncReader.ts` (export the row SQL and the row builder), `server-v4/src/app/build-v4-app.ts` |
| Server, import rules | `declarationsImportQuiet.ts` | `declarationsImportService.ts` (`mergeDeclarationRows` only), `declarationsImportPlan.ts`, `declarationsController.ts` (range check) |
| Server, synchronisation | `ecusAutoSyncPlan.ts`, `ecusAutoSyncState.ts`, `postgresEcusAutoSyncStore.ts`, `ecusAutoSyncService.ts`, `ecusAutoSyncRoutes.ts` | `ecusSyncConfig.ts`, `declarationsImportJobService.ts`, `ecusCoDiscrepancyRunner.ts`, `declarationsRoutes.ts`, `build-v4-app.ts` |
| ECUS access (`packages/backend-shared/src/ecus/`) | `inventoryQuery.js`, `inventoryQuery.d.ts` | `bridgeService.js`, `bridgeService.d.ts`, `index.js`, `index.d.ts` |
| Pure rules (`packages/domain/src/`) | `kpiExplain.js`, `kpiExplain.d.ts` | `index.js`, `index.d.ts` only if sibling modules are exported there |
| Browser list (`src/components/declarations/`) | `DeclarationsListTab.jsx`, `useDeclarationsPage.js`, `declarationsApi.js`, `declarationsCopy.js`, `model/urlState.js`, `model/rowView.js`, `DeclNumbersStrip.jsx`, `DeclToolbar.jsx`, `DeclTable.jsx`, `DeclDetailPanel.jsx`, `DeclEditForm.jsx`, `DeclKpiTab.jsx`, `DeclHistoryTab.jsx`, `DeclBulkBar.jsx`, `dialogs/AssignDialog.jsx`, `dialogs/ConfirmDeleteDialog.jsx`, `dialogs/ReconcileDialog.jsx`, `SyncStatusLine.jsx`, `useSyncStatus.js`, `useSyncInbox.js`, `exportDeclarations.js` | `src/components/importWorkspace/ImportWorkspacePage.tsx`, `settings/EcusFilterScheduleForm.tsx`, `importWorkspaceCopy.settings.ts`, `importWorkspaceTypes.ts`, `src/components/NotificationCenter.tsx` |
| Removed in C9 | | `src/components/importWorkspace/ImportListTab.tsx` and every file of `src/components/dataImporter/` that nothing outside the deleted set imports |

Patterns to copy: page endpoint and its tests `server-v4/src/modules/kpi-adjustments/`
(`slipViews.ts`, `readPage`); route registration from a helper
`declarations/licenseReconcileRoutes.ts`; plan with preview `mst-assignments/mstReapplyPlan.ts`;
store with fake-pool tests `mst-assignments/postgresMstReapplyStore.ts`; browser page, API client,
URL state, strip, panel, copy file `src/components/point-slips/*`; bell inbox
`src/components/point-slips/usePointSlipInbox.js` and its block in `NotificationCenter.tsx`;
team of a person on a date `declarations/importAssigneeLookup.ts` (`buildTeamTimeline`,
`resolveTeamMember`).

## 2. Migration 021

File `021_declarations_page.ts`, version 21, name `declarations_page`. Every statement can run
again.

```sql
-- up
ALTER TABLE declarations ADD COLUMN IF NOT EXISTS late_arrival_at TIMESTAMPTZ NULL;
CREATE INDEX IF NOT EXISTS idx_declarations_live_order
  ON declarations (declared_at DESC, declaration_no DESC, branch_code DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_declarations_created_at ON declarations (created_at);
CREATE INDEX IF NOT EXISTS idx_declarations_late
  ON declarations (late_arrival_at) WHERE late_arrival_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_declarations_staff_live
  ON declarations (staff_name_snapshot) WHERE deleted_at IS NULL;
-- down
DROP INDEX IF EXISTS idx_declarations_staff_live;
DROP INDEX IF EXISTS idx_declarations_late;
DROP INDEX IF EXISTS idx_declarations_created_at;
DROP INDEX IF EXISTS idx_declarations_live_order;
ALTER TABLE declarations DROP COLUMN IF EXISTS late_arrival_at;
```

No `CREATE EXTENSION`. Text search uses `ILIKE`; at 100,000 rows a sequential scan is fast enough.

## 3. Page request: `GET /api/v4/declarations/page` (guests allowed)

### 3.1 Query (`declarationPageQuery.ts`, pure)

`parsePageQuery(raw, today)` returns a normalised query or throws `DeclarationsHttpError(400,
'invalid_request', <sentence>)`. `today` is `yyyy-mm-dd` in `Asia/Ho_Chi_Minh`, passed in.

| Param | Values | Default | Rule |
|---|---|---|---|
| `range` | `month`, `custom`, `all` | `month` | |
| `month` | `yyyy-mm` | month of `today` | used when `range=month`; period = first to last day |
| `from`, `to` | `yyyy-mm-dd` | | required when `range=custom`; `to >= from`; at most 366 days |
| `q` | text, trimmed, at most 100 chars | `''` | when it is 6 or more digits (after removing spaces) the period is ignored: `periodIgnored = true` |
| `staff`, `team` | text or `__none__` | `''` | exact match on the stored name; `__none__` = empty |
| `type` | text | `''` | exact match, upper case, on the customs type code |
| `kind` | `import`, `export` | `''` | `is_export` false or true |
| `flags` | comma list of `noStaff`, `noTeam`, `stale`, `late`, `reviewed`, `unreviewed`, `co`, `duplicate` | none | all must hold; unknown names are ignored; `reviewed` and `unreviewed` together cancel each other |
| `deleted` | `1` | off | on: only soft-deleted rows; off: only live rows |
| `sort` | `date_desc`, `date_asc`, `soTk_desc`, `soTk_asc`, `company_asc`, `company_desc`, `staff_asc`, `staff_desc`, `items_desc`, `items_asc` | `date_desc` | ties always end with date desc, number desc, branch desc |
| `page` | integer from 1 | 1 | above the last page: the last page |
| `pageSize` | 25, 50, 100, 200 | 50 | anything else: 50 |
| `keysOnly` | `1` | off | answer `{ ok, total, keys }` with at most 500 keys in sort order, no rows |

Sentences: "Tháng không hợp lệ.", "Khoảng ngày không hợp lệ.", "Ngày kết thúc phải sau hoặc bằng
ngày bắt đầu.", "Khoảng ngày tối đa 366 ngày."

Test table for `parsePageQuery` (today `2026-12-06`):

| Input | Expected |
|---|---|
| `{}` | range `month`, period `2026-12-01`..`2026-12-31`, page 1, pageSize 50, sort `date_desc` |
| `{ month: '2026-02' }` | period `2026-02-01`..`2026-02-28` |
| `{ month: '2026-13' }` | throws "Tháng không hợp lệ." |
| `{ range: 'custom', from: '2026-11-10', to: '2026-11-01' }` | throws "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu." |
| `{ range: 'custom', from: '2025-01-01', to: '2026-12-01' }` | throws "Khoảng ngày tối đa 366 ngày." |
| `{ q: ' 3092 1364 ' }` | q `30921364`, `periodIgnored` true |
| `{ q: '12345' }` | `periodIgnored` false |
| `{ flags: 'noStaff,xyz,late' }` | flags `['noStaff', 'late']` |
| `{ flags: 'reviewed,unreviewed' }` | flags `[]` |
| `{ pageSize: '30', page: '0' }` | pageSize 50, page 1 |
| `{ range: 'all', month: '2026-01' }` | no period |

### 3.2 Meaning of each filter (both implementations)

| Filter | Row matches when |
|---|---|
| period | `from <= declared_at <= to` (rows without a date match only `range=all` or an ignored period) |
| `q` digits only | declaration number (11 digits), full number or MST starts with `q` |
| `q` other | declaration number, full number, MST, company name or staff name contains `q`, case-insensitive |
| `noStaff` / `noTeam` | staff / team is empty |
| `stale` | `licenseReconcileState(...) === 'stale'` (`packages/domain/src/licenseReconcile.js`) with the active rule stamp and its apply-from date |
| `late` | `late_arrival_at` is set |
| `reviewed` / `unreviewed` | `reviewed` true / false |
| `co` | `co_line_count > 0` |
| `duplicate` | another live declaration has the same 11-digit number |

SQL for `stale` (`$s` = active stamp, `$f` = active apply-from or `''`):

```sql
EXISTS (SELECT 1 FROM declaration_license_codes c WHERE c.declaration_id = d.id AND c.code <> '')
AND COALESCE(d.license_rule_stamp, '') <> 'manual'
AND COALESCE(d.license_rule_stamp, '') <> $s
AND NOT (COALESCE(d.license_rule_stamp, '') <> ''
         AND (d.reviewed OR ($f <> '' AND d.declared_at < NULLIF($f, '')::date)))
```

The active stamp comes from the same loader `DeclarationsRepository` uses
(`createImportLicenseRules(...).load()`; unreadable rules: stamp `''`). `q` is passed as a
parameter with `%`, `_` and `\` escaped; never concatenated.

### 3.3 Implementations

`postgresDeclarationPageStore.ts` (PostgreSQL), all statements parameterised:

1. `readPageIds(query, ctx)`: `SELECT d.id FROM declarations d WHERE <filters> ORDER BY <sort>
   LIMIT $n OFFSET $m` and `SELECT count(*)` with the same WHERE.
2. `readRowsByIds(ids)`: the canonical row SQL of `postgresDeclarationAsyncReader.ts` with
   `WHERE d.id = ANY($1::text[])` (deleted rows included when asked), plus
   `d.late_arrival_at::text`, `d.created_at::text`, `d.deleted_at::text`; rows are put back in
   the order of `ids` and built with the exported `buildCanonicalDeclaration`.
3. `readStrip(period, ctx)`: one SELECT with `count(*) FILTER (WHERE ...)` for `total`,
   `noStaff`, `noTeam`, `stale`, `late`, `unreviewed` over live rows of the period (an ignored
   period counts every date). The strip ignores `q` and the other filters.
4. `readOptions(period)`: distinct non-empty staff names, team names and customs type codes of
   live rows of the period, each sorted with `ORDER BY 1`.
5. `readDuplicateNumbers(numbers)`: the 11-digit numbers among `numbers` held by more than one
   live row.
6. `readKeys(query, ctx)`: number and branch of at most 500 matching rows in sort order.

`selectPageInMemory(records, query, ctx)` in `declarationPageQuery.ts` gives the same answer from
the records of `DeclarationsRepository` (other persistence modes): filter with the table of 3.2,
sort, slice, count, strip, options. `late_arrival_at` is absent there, so `late` matches nothing.

`declarationPageService.ts`: `readPage(rawQuery)` parses, loads the context (active stamp), calls
the PostgreSQL store when a pool is available, else the twin; attaches `licenseReconcileState`
to each row the way `DeclarationsRepository.attachLicenseReconcileState` does, and
`duplicate`, `late`, `operator: null`.

Response:

```json
{ "ok": true, "period": { "from": "2026-12-01", "to": "2026-12-31", "ignored": false },
  "total": 2761, "page": 1, "pageSize": 50,
  "rows": [ { "...every field of a /imports/search row...": "",
              "key": "30921364824_", "late_arrival_at": "", "created_at": "2026-12-05 03:00:11+07",
              "deleted_at": "", "late": false, "duplicate": false, "operator": null } ],
  "strip": { "total": 2761, "noStaff": 24, "noTeam": 29, "stale": 12, "late": 14, "unreviewed": 310 },
  "options": { "staff": ["Đặng Thu Hà"], "teams": ["Tổ 1"], "types": ["A11"] } }
```

`key` is `<so_tk>_<nhanh>`, the identifier `PATCH /api/v4/declarations/:id` already accepts.

Test table for the filters (run against both implementations: the twin with records, the store
with a fake pool that checks the SQL text and parameters): one row per line of 3.2, plus: default
sort order; `staff=__none__`; `kind=export`; `deleted=1` returns only deleted rows; page 3 of 5
rows with pageSize 25 returns the last page; `keysOnly` caps at 500.

## 4. Detail and bulk

### 4.1 `GET /api/v4/declarations/detail?key=` (guests allowed)

```json
{ "ok": true, "row": { "...same shape as a page row...": "" },
  "events": [ { "at": "2026-12-05T03:00:11.000Z", "actor": "admin", "type": "patch",
                "changes": [ { "field": "nhan_vien", "before": "", "after": "Lê Thị Mai" } ] } ],
  "eventsHidden": false,
  "slips": [ { "id": "…", "month": "2026-11", "staffName": "Lê Thị Mai", "label": "Hỗ trợ",
               "points": 14.5, "status": "approved" } ] }
```

- `row`: `readRowsByIds` or the repository (deleted rows included). Unknown key: 404 `not_found`
  "Không tìm thấy tờ khai."
- `events`: the last 50 events through the existing service behind
  `GET /:declarationId/events`, mapped to this shape (`changes` from the payload when it has
  `changes`; otherwise `[]`). For a guest: `[]` and `eventsHidden: true`.
- `slips`: slips not deleted whose `references` contain the full number or the 11-digit number
  of the declaration. New optional port on the router options
  `slipsByDeclaration?: (numbers: string[]) => Promise<SlipRef[]>`, implemented in
  `build-v4-app.ts` with one SELECT on `kpi_adjustments`
  (`WHERE deleted_at IS NULL AND "references" && $1::text[]`, newest first, at most 20). Take
  the column names, the month, the label of the slip type and the points from
  `kpi-adjustments/postgresAdjustmentAsyncReader.ts` and `slipViews.ts`; do not invent columns.
  Port absent (other modes): `[]`.

### 4.2 `POST /api/v4/declarations/bulk`

Body `{ keys: string[] (1 to 500), patch: { nhan_vien?: string, team?: string, agency?: string } }`;
at least one field. Permission: the actor rules of `PATCH /:declarationId` (401 without session,
403 without the edit permission).

For each key, in order: when `patch.nhan_vien` is given and `patch.team` is not, the team is
`teamOn(staff, declaredAt)`: the team of that person on the registration date from the roster
timeline (pattern `importAssigneeLookup.ts`); unknown person or date: the team is left as it is.
Then `declarationsService.patchDeclaration(actor, key, patchForRow)`.

| Outcome of one key | Counted as |
|---|---|
| saved | `changed` |
| `DeclarationsHttpError` code `no_change` | `unchanged` |
| code `review_locked` | `skippedReviewed` |
| code `not_found` or any other error | `failed` with `{ key, message }` (at most 20 listed) |

Response `{ ok: true, changed, unchanged, skippedReviewed, failed: [...] }`. Errors: 400
`invalid_request` "Thiếu danh sách tờ khai hoặc nội dung thay đổi."; more than 500 keys: 400
"Mỗi lần xử lý tối đa 500 tờ khai."

### 4.3 Existing routes the browser keeps using (do not change them)

`PATCH /api/v4/declarations/:key` (licence count), `POST /imports/alerts/review` and
`/imports/alerts/unreview` (`{ keys }`), `POST /imports/delete` (`{ keys, mode: 'soft', reason }`),
`POST /imports/restore` (`{ keys }`), `POST /reconcile/preview` and `POST /reconcile`
(`licenseReconcileRoutes.ts`: read the schemas there). Paths are relative to
`/api/v4/declarations`.

## 5. Quiet import (R8)

### 5.1 Rules: `declarationsImportQuiet.ts` (pure) used by `mergeDeclarationRows` and the plan

```ts
export function licenceSettled(existing: Record<string, unknown>): boolean
export function suffixOf(value: unknown): number            // digits after the 11th, 0 when none
export function supersededInBatch(rows: Array<{ key: string; so_tk_full?: unknown; so_tk?: unknown }>): Set<number>
export function validateImportRange(range: { from?: string; to?: string }): void   // throws 400
```

| Id | Rule | Where |
|---|---|---|
| Q1 | `licenceSettled(existing)` is true when `existing.licenseSourceCodes` has at least one code or `existing.licenseRuleStamp` is a non-empty string. When true, `mergeDeclarationRows` skips the three `fillNumericIfPresent` calls and the three `fillListIfBlank` calls of the licence fields. | `declarationsImportService.ts` |
| Q2 | The field `co` never marks a change: when the incoming value is not blank it is copied to the merged row without adding to `changedFields` and without setting `changed`. | `mergeDeclarationRows`, before the generic `assign` |
| Q3 | `supersededInBatch(rows)` returns the indexes of rows for which another row of the same key in the batch has a higher `suffixOf(so_tk_full ?? so_tk)`. The plan counts them as `unchanged` and does not merge them. | `declarationsImportPlan.ts`, before the loop |
| Q4 | When `suffixOf(incoming) < suffixOf(existing)`, the merge returns the existing row unchanged. | `mergeDeclarationRows`, first statement after the `!existing` branch |
| Q5 | `validateImportRange`: both dates present and `to < from` throws 400 `invalid_range` "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu."; more than 366 days throws 400 `invalid_range` "Khoảng ngày tối đa 366 ngày."; a missing date is allowed (the existing default applies). Called in `previewEcusImport` and `commitEcusImport` of the controller before any work. | `declarationsController.ts` |

`declarationsImportService.ts` is 882 lines (over the limit of the repo): this spec edits only
`mergeDeclarationRows` there and adds no other code to the file.

Test table (new `tests/server-v4/declarationsImportQuiet.test.js` and the existing merge and plan
tests):

| Case | Expected |
|---|---|
| existing `licenses 0`, `licenseCodes []`, `licenseSourceCodes ['HDGC']`; incoming `licenses 1`, `licenseCodes ['HDGC']` | `changed` false, no licence field in `changedFields` |
| existing `licenseRuleStamp 'manual'`, no source codes; incoming `licenses 2` | `changed` false |
| existing `licenses 0`, no source codes, no stamp; incoming `licenses 1`, `licenseSourceCodes ['ZN02']` | licence fields filled (as today) |
| existing without `co`; incoming `co 'Có'`, everything else equal | `changed` false; merged row has `co 'Có'` |
| existing `co_line_count 11`, `so_tk_full '309241154041'`; incoming `co_line_count 10`, `so_tk_full '309241154040'` | `changed` false (Q4) |
| batch of two rows of one key, suffix 0 with `co_line_count 10` then suffix 1 with `co_line_count 11` | row 0 superseded; one merge; result 11 |
| the same batch planned twice against its own result | second plan: `toInsert` 0, `toUpdate` 0 |
| `validateImportRange({ from: '2026-12-04', to: '2026-12-01' })` | throws `invalid_range` |
| `validateImportRange({ from: '2026-12-04' })` | no error |
| route `POST /imports/ecus-commit` with that reversed range | 400, no job created |

## 6. Automatic synchronisation

### 6.1 Configuration (`ecusSyncConfig.ts`)

The ECUS configuration document gets one object `auto`; `normalizeEcusSyncConfig`,
`mergeEcusSyncConfig` and `formatEcusSyncConfigForClient` read, merge and return it. `enabled`
(existing) stays the master switch. `schedule`, `schedulePreset` and `rangeDays` stay in the
document and are not used by the runner.

| Field | Values | Default |
|---|---|---|
| `auto.everyMinutes` | 15, 30, 60, 120 | 30 |
| `auto.workStart`, `auto.workEnd` | `HH:mm`, start before end | `07:00`, `19:00` |
| `auto.workDays` | subset of 1..7 (1 = Monday) | `[1, 2, 3, 4, 5, 6]` |
| `auto.nightlyTime` | `HH:mm` or `''` (off) | `03:00` |
| `auto.dayWindowDays` | 1..7 | 2 |
| `auto.nightWindowDays` | 1..31 | 7 |
| `auto.inventoryMonths` | 1..24 | 13 |
| `auto.lateGraceDays` | 0..15 | 3 |
| `auto.lateTrackingSince` | `yyyy-mm-dd` or `''` | `''` (set by the first run to the first day of its month) |

Invalid values fall back to the default, field by field.

### 6.2 Planning (`ecusAutoSyncPlan.ts`, pure, no clock)

```ts
export const KPI_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export function localParts(nowIso: string): { date: string; time: string; weekday: number; minutes: number }
export function dueRun(config, state, nowIso): { kind: 'nightly' | 'frequent' | 'none'; slot: string; window: { from: string; to: string } }
export function nextRunAt(config, state, nowIso): string | null     // ISO; scans minute by minute, at most 8 days
export function inventoryRange(config, nowIso): { from: string; to: string }
export function diffInventory(inventory, known: Set<string>, filters): Array<{ soTk: string; date: string }>
export function planBackfillRanges(dates: string[], maxSpanDays?: number, maxRanges?: number): { ranges: Array<{ from: string; to: string }>; deferred: number }
export function isLate(declaredAt: string, storedLocalDate: string, graceDays: number): boolean
```

`dueRun`, first matching row wins:

| # | Condition | Result |
|---|---|---|
| 1 | `config.enabled` is not true | `none` |
| 2 | `nightlyTime` set, local time `>= nightlyTime`, `state.lastNightlyDate !== date` | `nightly`, slot = `date`, window = `date - (nightWindowDays - 1)` .. `date` |
| 3 | weekday in `workDays`, `workStart <= time <= workEnd`, slot = `date + '#' + floor(minutes / everyMinutes)` differs from `state.lastFrequentSlot` | `frequent`, that slot, window = `date - (dayWindowDays - 1)` .. `date` |
| 4 | otherwise | `none` |

Test table (config defaults, enabled; times are local, written as ISO with `+07:00`):

| State | Now | Expected |
|---|---|---|
| empty | Mon 2026-12-07 08:10 | `nightly`, slot `2026-12-07`, window `2026-12-01`..`2026-12-07` (the night run was missed: it runs first) |
| `lastNightlyDate 2026-12-07` | Mon 08:10 | `frequent`, slot `2026-12-07#16`, window `2026-12-06`..`2026-12-07` |
| + `lastFrequentSlot 2026-12-07#16` | Mon 08:29 | `none` |
| same | Mon 08:30 | `frequent`, slot `2026-12-07#17` |
| `lastNightlyDate 2026-12-06` | Mon 02:59 | `none` |
| same | Mon 03:00 | `nightly` |
| `lastNightlyDate 2026-12-07`, no frequent slot | Mon 19:01 | `none` |
| `lastNightlyDate 2026-12-06` | Sun 2026-12-06 10:00 | `none` (Sunday is not a work day, night run done) |
| any, `enabled` false | any | `none` |
| `nightlyTime ''`, empty state | Mon 08:10 | `frequent` |

`nextRunAt`: the first minute after `nowIso` for which `dueRun` (with the state as if the current
slot had run) is not `none`; `null` when disabled. Table: Mon 08:10 with slot 16 done →
`2026-12-07T08:30+07:00`; Sat 19:05 with the night run of Saturday done → Sunday 03:00;
disabled → `null`.

`inventoryRange`: from the first day of the month `inventoryMonths` months before the month of
today, to today. Example: today 2026-12-06, 13 → `2025-11-01`..`2026-12-06`.

`diffInventory(inventory, known, { include, exclude })`: each inventory row `{ so_tk,
ngay_dang_ky, mst }`; number = `normalizeDeclarationNumber(so_tk)` (11 digits,
`packages/domain/src/declSearch.js`); skipped when empty, when the MST is in `exclude`, when
`include` is not empty and does not hold the MST, or when `known` has the number; the result has
one entry per number (first date seen), sorted by date then number.

`planBackfillRanges(dates, 31, 6)`: unique dates ascending; a range starts at the first date not
covered and ends at the last date less than 31 days after its start; at most 6 ranges;
`deferred` = number of dates left out. Table: `[]` → no range; `['2026-10-08', '2026-10-22']` →
one range `2026-10-08`..`2026-10-22`; `['2026-08-01', '2026-10-08']` → two ranges of one day
each; 8 dates each 40 days apart → 6 ranges, `deferred` 2.

`isLate(declaredAt, storedLocalDate, graceDays)`: `storedLocalDate` is later than the last day of
the month of `declaredAt` plus `graceDays`. Table (grace 3): `2026-11-30` stored `2026-12-03` →
false; stored `2026-12-04` → true; `2026-12-01` stored `2026-12-31` → false; empty date → false.

### 6.3 Inventory query (`packages/backend-shared/src/ecus/inventoryQuery.js`)

`ECUS_INVENTORY_QUERY`, verified on the real database on 2026-12-06 (13 months, 36,463 rows,
0.16 s). Copy it character for character; do not change it.

```sql
SELECT CAST(md.SOTK AS nvarchar(50)) AS so_tk,
       CONVERT(varchar(10), md.NGAY_DK, 120) AS ngay_dang_ky,
       LTRIM(RTRIM(md.MA_DV)) AS mst
FROM dbo.DTOKHAIMD AS md WITH (NOLOCK)
WHERE md.NGAY_DK >= @from AND md.NGAY_DK <= @to AND md.SOTK IS NOT NULL
ORDER BY md.NGAY_DK, md.SOTK
```

`bridgeService.js`: `fetchDeclarationInventory(range, config)` beside `fetchDeclarations`: same
connection, pool and timeout code, inputs `from` and `to` built the same way, one
`request.query(ECUS_INVENTORY_QUERY)`, returns `result.recordset`. `ecusCoDiscrepancyRunner.ts`:
the runner object gets `fetchInventory(range): Promise<unknown[]>`, which loads the ECUS
configuration like `fetch` does. Nothing here writes to ECUS.

### 6.4 State and store

`ecusAutoSyncState.ts`: type and `normalizeAutoSyncState(raw)` (unknown input gives the empty
state). Stored as the document `ecus_auto_sync_state_v1` in `config_documents`.

```ts
type AutoSyncState = {
  lastAttemptAt: string; lastSuccessAt: string; lastRunKind: string;
  lastError: string;                 // Vietnamese sentence, '' when the last run succeeded
  consecutiveFailures: number;
  lastNightlyDate: string; lastFrequentSlot: string;
  lastInventory: { at: string; checked: number; missing: number; backfilled: number; deferred: number };
  unresolved: Record<string, number>;       // declaration number -> attempts (at most 200 kept)
  lateArrivals: Array<{ at: string; months: Array<{ month: string; count: number }> }>;  // newest first, at most 20
  lastLateScanAt: string; ackFailureAt: string; ackLateAt: string;
};
```

`postgresEcusAutoSyncStore.ts`:

```ts
readState(): Promise<AutoSyncState>
writeState(state): Promise<void>                       // upsert of the document
withRunLock<T>(fn: () => Promise<T>): Promise<{ ran: true; value: T } | { ran: false }>
   // one pooled client: SELECT pg_try_advisory_lock(hashtext('kpi_ecus_auto_sync'));
   // false -> { ran: false }; else run fn, then pg_advisory_unlock in finally, release the client
readKnownNumbers(fromIsoDate): Promise<Set<string>>
   // declaration_no of every row of declarations (deleted ones too) with declared_at >= from - 31 days
   // or declared_at IS NULL, plus the numbers of hard-deleted declarations: declaration_id of
   // declaration_events with event_type 'delete.hard', the digits after the prefix 'decl-'
markLateArrivals(input: { since: string; graceDays: number; trackingSince: string }): Promise<Array<{ month: string; count: number }>>
```

`markLateArrivals` is one statement:

```sql
WITH marked AS (
  UPDATE declarations SET late_arrival_at = NOW()
  WHERE late_arrival_at IS NULL AND deleted_at IS NULL AND declared_at IS NOT NULL
    AND created_at >= $1::timestamptz AND declared_at >= $3::date
    AND (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
        > ((date_trunc('month', declared_at) + INTERVAL '1 month - 1 day')::date + $2::int)
  RETURNING to_char(declared_at, 'YYYY-MM') AS month)
SELECT month, count(*)::int AS count FROM marked GROUP BY month ORDER BY month DESC
```

Stop if: declaration ids in `postgresDeclarationsStore.ts` are not built as `decl-` plus the key.
Report it instead of guessing another way to recognise hard-deleted numbers.

### 6.5 Service and ticker (`ecusAutoSyncService.ts`)

`declarationsImportJobService.ts` gets `createCommitJobAndWait(actor, payload)`: the body of
`createCommitJob`, but it awaits `runCommitJob` and returns the stored job read again.

`EcusAutoSyncService` (dependencies injected: store, job service, runner, config reader and
writer, `now()`):

`run(kind: 'nightly' | 'frequent' | 'manual', slot, window)` inside `withRunLock`; lock not
obtained: returns `{ status: 'busy' }`. Steps:

1. Read state and configuration. Empty `lateTrackingSince`: write the first day of the current
   local month into the configuration.
2. `lastAttemptAt = now`; set `lastNightlyDate` or `lastFrequentSlot` from the slot (also when
   the run fails later, so a failing run is tried again at the next slot, not every minute).
3. Window: `createCommitJobAndWait(systemActor, { rangeInput: window, reason: 'auto:' + kind })`.
   Job `failed`: the run fails with the job's error message.
4. Inventory: `runner.fetchInventory(inventoryRange(...))`; `known = readKnownNumbers(range.from)`;
   `missing = diffInventory(...)` without the numbers whose `unresolved` count is 2 or more;
   `planBackfillRanges(dates of missing)`; one `createCommitJobAndWait` per range with reason
   `auto:backfill`. Then `readKnownNumbers` again: numbers of `missing` inside the fetched ranges
   that are still unknown get `unresolved[number] += 1`; found ones are removed from
   `unresolved`. `lastInventory = { at, checked: inventory.length, missing: missing.length,
   backfilled: number now known, deferred }`.
5. Late marking: `markLateArrivals({ since: lastLateScanAt or the start of this run, graceDays,
   trackingSince })`; not empty: put `{ at: now, months }` first in `lateArrivals`;
   `lastLateScanAt = start of this run`.
6. Success: `lastSuccessAt = now`, `consecutiveFailures = 0`, `lastError = ''`. Any thrown error:
   `consecutiveFailures += 1`, `lastError = 'Đồng bộ ECUS không chạy được: ' + reason`. The state
   is written in both cases. `run` never throws.

`systemActor`: username `auto-sync`, the role and permissions the service checks of
`commitEcusImport` need (read `ecusBridgeAccess.ts` and the import service; give exactly what
the bridge-token actor has).

Ticker: `startAutoSyncTicker(service, { intervalMs = 60000 })` returns `{ stop() }`; each tick:
`dueRun(config, state, now)`; not `none`: `service.run(...)`; `none` and 30 minutes since
`lastLateScanAt`: `service.scanLate()` (steps 1 and 5 only, inside the lock). A tick that starts
while the previous one is still working returns at once. The timer is `unref`-ed. It is started
in `build-v4-app.ts` only in PostgreSQL mode and stopped in the dispose function there (beside
`alertsRuntime.dispose`). `KPI_ECUS_AUTO_SYNC=off` in the environment keeps the ticker from
starting (used by tests and by the scratch API of the acceptance scripts).

Test table for the service (fake store, fake job service, fake runner, fixed clock):

| Case | Expected |
|---|---|
| lock not obtained | `{ status: 'busy' }`, state not written |
| window job completes, inventory has nothing missing | one job with reason `auto:frequent`; `consecutiveFailures` 0; `lastSuccessAt` set |
| inventory: two missing numbers dated `2026-10-08` and `2026-10-22` | one backfill job for `2026-10-08`..`2026-10-22` with reason `auto:backfill` |
| after the backfill one number is still unknown | `unresolved[number]` 1; second run: 2; third run: no backfill job for it |
| `markLateArrivals` returns `[{ month: '2026-10', count: 12 }]` | `lateArrivals[0].months` equals it |
| window job fails with "timeout" | `consecutiveFailures` 1, `lastError` starts with "Đồng bộ ECUS không chạy được:", slot marker written, no inventory call |
| runner `fetchInventory` throws | failure recorded; the window job result stays in the history |
| `lateTrackingSince` empty | configuration written with the first day of the month |

### 6.6 Routes (`ecusAutoSyncRoutes.ts`, base `/api/v4/declarations/sync`)

| Route | Who | Answer |
|---|---|---|
| `GET /status` | everyone, guests too | `{ ok, supported, enabled, running, health, lastSuccessAt, lastAttemptAt, nextRunAt }`; with the ECUS permission also `lastError`, `consecutiveFailures`, `lastInventory`, `unresolved` (numbers, at most 50), `lateArrivals` |
| `POST /run` | the actor rule of `POST /imports/ecus-commit` | 202 `{ ok, started: true }`: starts `run('manual', '', window of dayWindowDays)` without waiting; 409 `sync_busy` "Đang có một lượt đồng bộ chạy. Chờ lượt này xong rồi thử lại." |
| `GET /inbox` | signed-in users | `{ ok, items, count }`; without the ECUS permission: `items: []`, `count: 0` |
| `POST /inbox/ack` | the ECUS permission | body `{ kind: 'sync_failed' | 'late_arrivals' }`; sets `ackFailureAt` or `ackLateAt` to now |

`health`: `unsupported` (not PostgreSQL), `off` (not enabled), `never` (enabled, no attempt
yet), `failing` (`consecutiveFailures >= 1`), `ok`. `running`: a run of this process is in
progress.

Inbox items:

| Kind | Present when | Text |
|---|---|---|
| `sync_failed` | `consecutiveFailures >= 2` and `lastAttemptAt > ackFailureAt` | "Đồng bộ ECUS lỗi {n} lần liên tiếp. {lastError}" |
| `late_arrivals` | entries of `lateArrivals` with `at > ackLateAt` | "Đã bổ sung {n} tờ khai về muộn: tháng 10/2026 (12 tờ), tháng 9/2026 (2 tờ)." (months merged over the entries, newest month first) |

Route tests: status as guest 200 without `lastError`; status with permission has it; `POST /run`
401 without session, 403 without permission, 202, 409 when busy; inbox empty for a user without
the permission; `ack` hides the item until a newer attempt or entry.

## 7. Browser

### 7.1 Page

`ImportWorkspacePage.tsx` renders `DeclarationsListTab` in the tab `list` (props: `access`,
`refreshToken`, `canOpenImport`, `onOpenImport`). The tabs, their order, their names and
`importTab` stay.

```
[Danh sách tờ khai] [Nhập dữ liệu] [Lịch sử nhập] [Cấu hình nguồn]
‹ Tháng 12/2026 ›  2.761 tờ khai │ 24 chưa gán nhân viên │ 29 chưa gán tổ │ 12 cần đối chiếu │ 14 về muộn │ 310 chưa rà soát
● Đồng bộ ECUS: lần gần nhất 10:30 · kế tiếp 11:00                                        [Đồng bộ ngay]
[Tìm số tờ khai, MST, công ty…] [Nhân viên ▾] [Tổ ▾] [Loại hình ▾] [Nhập và xuất ▾] [Bộ lọc đã lưu ▾]   [Công cụ ▾] [Xuất Excel]
☐ Ngày        Số tờ khai     Công ty                  Loại hình  Mục hàng  Giấy phép  C/O  Nhân viên      Đại lý   Điểm   Trạng thái
☐ 04/12/2026  309247361200   CÔNG TY TNHH SJG…        E42        50        1          —    Đỗ Thị Lan     —        12,5   Đã rà soát
                             2601016417                                                    Tổ 3
1–50 trong 2.761 tờ khai                                              50 mỗi trang ▾   ‹ Trang 1/56 ›
```

The period control and the strip share the first line; the status line is the second; the
toolbar the third. First data row within 220 px (R2.3).

### 7.2 State and URL (`model/urlState.js`, pattern of `point-slips/model/urlState.js`)

Managed parameters: `range`, `month`, `from`, `to`, `q`, `staff`, `team`, `type`, `kind`,
`flags`, `deleted`, `sort`, `page`, `size`, `decl` (key of the open declaration), `dtab`
(`info`, `kpi`, `history`). Defaults are not written. Written with `history.replaceState`; every
other parameter is kept. Read once at mount: the legacy parameters `noStaff=1`, `noTeam=1`,
`needsReconcile=1` become the flags `noStaff`, `noTeam`, `stale` and are removed from the URL.
Changing period, search or a filter resets `page` to 1.

`useDeclarationsPage.js`: holds the URL state; one request per state change, debounced 300 ms
for `q` only; aborts the request it replaces; keeps the previous rows visible (dimmed) while the
next page loads; exposes `reload()`. It reloads on `refreshToken` change, after every write of
the panel or the bulk bar, and when the status line reports that a run finished
(`lastSuccessAt` changed).

### 7.3 Table (`DeclTable.jsx`)

Semantic `<table>` inside its own scroll container; header cells with sort buttons and
`aria-sort`; row click or Enter opens the panel; the checkbox cell does not open it. Styles:
the frame, header band, row hairlines and hover of `src/components/point-slips/SlipTable.jsx`.

| Width | Columns shown |
|---|---|
| 1280 and up | all |
| 1024 to 1279 | without "Đại lý" |
| 768 to 1023 | also without "Mục hàng", "Giấy phép", "C/O" |
| below 768 | "Ngày", "Số tờ khai", "Nhân viên", "Điểm", "Trạng thái"; the company name moves under the number |

Cells: date `dd/mm/yyyy`; number in tabular figures, full number in the `title`; company
truncated with `title`; "C/O" shows the line count or "—"; "Điểm" from `computeKPI` with the
rules of the row date (`rulesForRow` of `src/lib/rules.js`, timeline loaded once per mount as
the old list did in `useDataImporterRowPresentation.js`); empty values show "—". Loading: 10
skeleton rows of 40 px. Empty: design 7.8.

### 7.4 Detail panel (`DeclDetailPanel.jsx`)

Right drawer, 480 px (full width below 768), focus trapped, Escape closes, focus returns to the
row; the pattern of `point-slips/SlipDetailPanel.jsx`. It loads `GET /detail?key=` when opened
and after each of its writes.

- Header: number, date, badges, close button.
- Tab "Thông tin": company, MST, customs type, import or export, items, licences (codes as
  small chips, excluded ones struck through with the title "Bị loại theo quy tắc"), C/O lines,
  staff, team, agency, reconcile state in words, "Về muộn: thêm vào hệ thống ngày dd/mm/yyyy",
  reviewed by and when. Below, for editors: `DeclEditForm` (staff select from the active roster,
  team select prefilled with the team the server will use and editable, agency select, licences
  number) with "Lưu thay đổi" and "Hoàn tác". Staff, team and agency go to `POST /bulk` with the
  one key; a changed licence count goes to `PATCH`. Review-locked declaration and a user who is
  not an administrator: the form is replaced by the sentence of 7.8.
  Actions under the form: "Đánh dấu đã rà soát" or "Bỏ rà soát", "Đối chiếu giấy phép" (when
  the state is stale), "Xoá tờ khai" or "Khôi phục".
- Tab "Điểm KPI" (`DeclKpiTab.jsx`): total, the lines of `explainKPI`, the name of the rule set
  used; then "Phiếu điểm liên quan" (list from `slips`: month, type, person, signed points,
  status; a click opens `?tab=adjustments&month=<month>&slip=<id>`) and the button "Thêm phiếu
  điểm" that navigates to `?tab=adjustments&new=1&ref=<full number>` (hidden for guests).
- Tab "Lịch sử" (`DeclHistoryTab.jsx`): events newest first: time, person, what changed
  ("Nhân viên: — → Lê Thị Mai"); guests see the sentence of 7.8.

Roster and agencies for the selects: the API clients the pages "Tổ đội" and "Đại lý HQ" already
use (`src/components/team-roster/`, `src/components/hq-agency-catalog/`); loaded when the form
first opens, not with the list.

### 7.5 `explainKPI` (`packages/domain/src/kpiExplain.js`, pure)

`explainKPI(row, rules)` returns `{ total, parts: [{ key, label, points, detail }] }` with the
keys `base`, `items`, `licenses`, `co` in that order, parts of 0 points left out, labels: "Điểm
gốc nhóm {tên nhóm}", "Mục hàng", "Giấy phép", "C/O". It repeats the steps of `computeKPI`
(`reportingKpiComputation.js`) using the helpers that file exports; export a helper from that
file only when it is needed and without changing what it does. `total` is `computeKPI(row,
rules)` itself, never a sum computed again.

Tests: for at least 8 rows covering each part (group with and without item steps, licence codes
with one excluded, a reconciled row, direct licence count, C/O flag only, C/O per line, no
matching group, everything together): the sum of `parts.points` rounded to one decimal equals
`computeKPI(row, rules)`; a row with no points gives `parts: []` and `total 0`.

### 7.6 Bulk bar (`DeclBulkBar.jsx`)

Appears above the table when at least one row is selected (editors only): "Đã chọn {n} tờ
khai", "Chọn tất cả {total} tờ khớp bộ lọc" (calls `keysOnly=1`; above 500: the sentence of
7.8), then the actions of R6.1.

- "Gán nhân viên": `AssignDialog` with a staff select ("Bỏ gán" = empty) and the note "Tổ được
  lấy theo ngày của từng tờ khai."; `POST /bulk` `{ keys, patch: { nhan_vien } }`.
- "Gán đại lý": the same dialog with the agency select; `patch: { agency }`.
- "Đánh dấu đã rà soát", "Bỏ rà soát": the review routes with the keys.
- "Đối chiếu giấy phép": `ReconcileDialog`: preview, counts, apply with `expectedWillChange`
  (the flow of the old list's reconcile dialog in `src/components/dataImporter/reconcile/`; move
  what is reused into `dialogs/ReconcileDialog.jsx`).
- "Xoá": `ConfirmDeleteDialog` "Xoá {n} tờ khai?" with a reason field; `POST /imports/delete`
  mode `soft`.

After each action: result toast, selection cleared, list reloaded.

### 7.7 Status line, settings, bell, export, saved filters

- `SyncStatusLine.jsx` with `useSyncStatus.js` (`GET /sync/status` at mount, every 60 s while
  the document is visible, and 5 s after "Đồng bộ ngay" until `running` is false): the
  sentences of 7.8; "Đồng bộ ngay" only with the permission, disabled while running.
- `EcusFilterScheduleForm.tsx`: the old schedule fields (mode, value, time, cron, default range
  days) are replaced by: switch "Tự động đồng bộ", "Chạy mỗi" (15, 30, 60, 120 phút), "Giờ làm
  việc từ … đến …", weekdays, "Lượt ban đêm lúc" (empty = off), "Mỗi lượt ban ngày lấy lại … ngày",
  "Lượt ban đêm lấy lại … ngày", "Kiểm kê … tháng gần nhất", "Coi là về muộn sau … ngày kể từ cuối
  tháng". MST include and exclude and "Ngày trong ECUS dạng MM/DD/YYYY" stay. Validation follows
  the table of 6.1; the save sends `enabled` and `auto` with `preservePassword: true`.
- `useSyncInbox.js` (pattern `usePointSlipInbox.js`: only when someone is signed in; at mount,
  every 60 s, and on the window event `kpi:declarations-sync-changed`); `NotificationCenter.tsx`
  adds its items to the bell count and shows a block "Đồng bộ tờ khai" with each item, a link
  ("Xem tờ khai về muộn" → `?tab=import&importTab=list&range=all&flags=late`; "Mở Cấu hình
  nguồn" → `?tab=import&importTab=settings`) and "Đã xem" (`POST /sync/inbox/ack`).
- `exportDeclarations.js`: asks `keysOnly`-free pages of 200 with the current query until every
  row is read (stops above 20,000 with the sentence of 7.8), shows "Đang xuất {done}/{total}…",
  writes `to-khai-<from>-<to>.xlsx` with the `xlsx` package (pattern `PointSlipsPage.jsx`).
  Columns: Ngày, Số tờ khai, MST, Công ty, Loại hình, Nhập/Xuất, Mục hàng, Giấy phép, Mã giấy
  phép, C/O, Nhân viên, Tổ, Đại lý, Điểm, Đã rà soát, Về muộn, Đối chiếu.
- "Bộ lọc đã lưu": the existing hook `src/hooks/useFilterPresets.js` with the scope
  `declarations-list`; a preset stores the URL query of the managed parameters except `page`,
  `decl`, `dtab`.
- "Công cụ" menu: "Hiện tờ khai đã xoá" (toggle `deleted=1`), "Tải lại danh sách".

### 7.8 Text (`declarationsCopy.js`; use these sentences as written)

| Key | Text |
|---|---|
| period | "Tháng {m}/{yyyy}", "Tháng trước", "Tháng sau", "Khoảng ngày…", "Mọi thời gian" |
| searchPlaceholder | "Tìm số tờ khai, MST, công ty…" |
| searchAllDates | "Đang tìm trong mọi thời gian." |
| strip | "{n} tờ khai", "{n} chưa gán nhân viên", "{n} chưa gán tổ", "{n} cần đối chiếu", "{n} về muộn", "{n} chưa rà soát"; accessible name "Lọc: {nhãn}" |
| filters | "Nhân viên", "Tổ", "Loại hình", "Nhập và xuất", "Nhập khẩu", "Xuất khẩu", "Tất cả", "Chưa gán", "Có C/O", "Trùng số", "Đã rà soát", "Xoá bộ lọc" |
| columns | "Ngày", "Số tờ khai", "Công ty", "Loại hình", "Mục hàng", "Giấy phép", "C/O", "Nhân viên", "Đại lý", "Điểm", "Trạng thái" |
| badges | "Đã rà soát", "Về muộn", "Cần đối chiếu", "Trùng số", "Đã xoá" |
| footer | "{a}–{b} trong {total} tờ khai", "{n} mỗi trang", "Trang {p}/{pages}", "Trang trước", "Trang sau" |
| emptyMonth | "Tháng {m}/{yyyy} chưa có tờ khai." with the button "Xem tháng trước" (and "Nhập dữ liệu" when allowed) |
| emptyFiltered | "Không có tờ khai nào khớp bộ lọc." with the button "Xoá bộ lọc" |
| loadError | "Không tải được danh sách tờ khai. Kiểm tra kết nối rồi bấm Tải lại." with "Tải lại" |
| panelTabs | "Thông tin", "Điểm KPI", "Lịch sử" |
| save | "Lưu thay đổi", "Đang lưu…", "Đã lưu thay đổi.", "Hoàn tác" |
| saveError | "Không lưu được: {lý do}." |
| locked | "Tờ khai đã rà soát. Chỉ quản trị viên mới sửa được." |
| lateNote | "Về muộn: thêm vào hệ thống ngày {dd/mm/yyyy}, sau khi tháng {m}/{yyyy} đã chốt." |
| reconcileStates | none "Không có giấy phép", current "Đã đối chiếu theo quy tắc hiện hành", stale "Cần đối chiếu lại", manual "Đã chỉnh tay", frozen "Giữ theo quy tắc cũ" |
| kpi | "Điểm KPI của tờ khai", "Theo bộ quy tắc: {tên}", "Tờ khai này chưa được tính điểm vì loại hình {mã} không thuộc nhóm nào." |
| slips | "Phiếu điểm liên quan", "Chưa có phiếu điểm nào gắn với tờ khai này.", "Thêm phiếu điểm" |
| history | "Chưa có thay đổi nào được ghi lại.", "Đăng nhập để xem lịch sử thay đổi." |
| bulk | "Đã chọn {n} tờ khai", "Chọn tất cả {total} tờ khớp bộ lọc", "Bỏ chọn", "Gán nhân viên", "Gán đại lý", "Đánh dấu đã rà soát", "Bỏ rà soát", "Đối chiếu giấy phép", "Xoá" |
| bulkLimit | "Mỗi lần xử lý tối đa 500 tờ khai. Hãy lọc hẹp hơn." |
| assign | "Gán nhân viên cho {n} tờ khai", "Bỏ gán", "Tổ được lấy theo ngày của từng tờ khai.", "Gán cho {n} tờ khai" |
| bulkResult | "Đã gán {changed} tờ khai." plus, when not 0, " Giữ nguyên {unchanged} tờ không đổi, {locked} tờ đã rà soát.", and for failures " Không gán được {failed} tờ." |
| review | "Đã đánh dấu rà soát {n} tờ khai.", "Đã bỏ rà soát {n} tờ khai." |
| delete | "Xoá {n} tờ khai?", "Tờ khai đã xoá vẫn khôi phục được trong Công cụ › Hiện tờ khai đã xoá.", "Lý do (không bắt buộc)", "Xoá {n} tờ khai", "Đã xoá {n} tờ khai.", "Khôi phục", "Đã khôi phục tờ khai." |
| tools | "Công cụ", "Hiện tờ khai đã xoá", "Tải lại danh sách", "Xuất Excel", "Đang xuất {done}/{total}…", "Danh sách có {total} tờ khai, vượt giới hạn 20.000 tờ mỗi lần xuất. Hãy chọn kỳ ngắn hơn." |
| presets | "Bộ lọc đã lưu", "Lưu bộ lọc hiện tại…", "Tên bộ lọc", "Lưu bộ lọc", "Xoá bộ lọc đã lưu", "Chưa có bộ lọc nào." |
| sync.ok | "Đồng bộ ECUS: lần gần nhất {hh:mm dd/mm} · kế tiếp {hh:mm}" |
| sync.running | "Đang đồng bộ ECUS…" |
| sync.failing | "Đồng bộ ECUS đang lỗi ({n} lần). Lần thành công gần nhất {hh:mm dd/mm}." plus, with the permission, the error sentence |
| sync.off | "Đồng bộ tự động đang tắt." plus, with the permission, the link "Bật trong Cấu hình nguồn" |
| sync.never | "Đồng bộ tự động đã bật, chưa chạy lần nào." |
| sync.unsupported | "Đồng bộ tự động cần máy chủ chạy PostgreSQL." |
| sync.run | "Đồng bộ ngay", "Đã bắt đầu đồng bộ.", "Đang có một lượt đồng bộ chạy. Chờ lượt này xong rồi thử lại." |
| sync.unresolved | "{n} tờ khai có trong ECUS nhưng không lấy được: {danh sách số}." |

Toasts come from `@/shared/toast` with `{ prefix: false }`.

## 8. Tests and acceptance

### 8.1 Levels

| Level | What |
|---|---|
| Pure | every table of sections 3.1, 5.1, 6.2, 7.5 |
| Query text | `ECUS_INVENTORY_QUERY` (requirements R14.1); `fetchDeclarationInventory` with a fake pool: one query, inputs `from` and `to` |
| Server | page store with a fake pool (SQL text and parameters per filter); page service through the twin; routes 200/400/401/403/404/409; auto-sync service table 6.5; state normaliser; config normaliser for `auto` |
| Frontend | Testing Library on the tab, strip, table, panel, forms, bulk bar, dialogs, status line, settings form, inbox hook, URL state (legacy links), export model |
| Real database | `.cutover/accept-declarations-api.mjs` (8.2) |
| Volume | `.cutover/measure-declarations.mjs` (8.3) |
| Browser | `.cutover/accept-declarations-ui.mjs` (task D2) |

Test data written to the test stack: declaration numbers `99900000101` to `99900000140`, MST
`0999000051`, company "ACCEPT CÔNG TY THỬ". Delete what you create; print row counts before and
after.

### 8.2 API acceptance script

Structure of `.cutover/accept-point-slips-api.mjs`. Phases, PASS or FAIL per check, exit 1 on any
FAIL:

- `a` setup: row counts of `declarations`, `declaration_events`, `declaration_license_codes`,
  `import_jobs`, `kpi_adjustments`. Commit 12 test declarations with
  `POST /imports/ecus-commit` and `rawRows` (dates in two months, three customs types, one with
  an excluded licence code, one with C/O lines, two versions of one number, two without an
  assigned MST).
- `b` quiet: commit the same `rawRows` again → `imported 0`, `updated 0`, event count unchanged.
- `c` page: default month; each filter and flag of 3.2 returns the expected numbers; `q` of 6
  digits finds a row of another month with `period.ignored`; sort orders; paging; `keysOnly`;
  the twin fed with the same rows (import `selectPageInMemory` from `dist/server-v4`) returns
  the same keys in the same order for 12 queries.
- `d` detail and bulk: detail of a test declaration; bulk assign 3 keys to a roster member →
  staff and team by date in the database; a reviewed one is `skippedReviewed` for a non-admin
  temp account; guest: `/page` and `/detail` 200, `/bulk` 401.
- `e` synchronisation routes: status as guest and as admin; `POST /sync/run` as guest 401. (No
  run against ECUS here.)
- `f` late marking with SQL: set `created_at` of two test rows to dates before and after the
  close date, call the store through a small exported helper or run the statement of 6.4 →
  only the late one gets `late_arrival_at`; the page flag `late` returns it.
- `cleanup`: hard delete of the test declarations and their events, counts equal to phase `a`.

### 8.3 Speed and size script

`.cutover/measure-declarations.mjs`: creates the scratch database `kpi_declperf` as a copy of
the test database (the way `.cutover/loadtest-ecus.mjs` does `setup`), inserts synthetic
declarations with SQL until 100,000 rows (ids prefixed `LT`, numbers from `90000000001`, dates
spread over 36 months, 50 MSTs, 12 staff names), starts a second API on port 5002 with
`KPI_ECUS_AUTO_SYNC=off` and a preview UI on port 4181 pointing at it, and measures 5 runs:
click "Tờ khai" → first data row. FAIL when: median above 1,000 ms; the page response is 150 KiB
or more; any request to `decl_rows_v1`; more than one `/declarations/page` request per opening.
It also prints the time of: a search of 8 digits, a company-name search, the next page, each
strip flag. It stops the two servers and drops the scratch database at the end.

## 9. Risks

| Risk | Guard |
|---|---|
| SQL and twin disagree | shared test table (3.3) and phase `c` of 8.2 |
| A filter is injected through `q` | parameters only; a test passes `q = "%' OR 1=1 --"` and expects 0 rows and no error |
| Two API processes run the schedule twice | advisory lock (6.4) |
| A failing ECUS blocks the list | the list never calls ECUS; the status line shows the failure |
| Backfill loops on a number ECUS cannot return | `unresolved` after two attempts (6.5) |
| The first run marks history as late | `lateTrackingSince` (6.1) |
| Load on the production ECUS | inventory 0.16 s; one window fetch per run (8 to 9 s on ECUS, measured); backfill only when something is missing, at most 6 ranges a run |
| Users lose a feature they used | table R13; Lan saw the mockup |
| Old deep links break | legacy parameters converted (7.2) with tests |

Go-live notes for Lan (written into `progress.md` by task D3): apply migration 021; set the
schedule in "Cấu hình nguồn" and switch it on; the first night run finds every declaration
missing in the last 13 months (expect several thousand on the first day: XML imports that were
never fetched); `lateTrackingSince` starts at the month of go-live; stop the v3 scheduler when
v4 goes live so ECUS is not read twice.
