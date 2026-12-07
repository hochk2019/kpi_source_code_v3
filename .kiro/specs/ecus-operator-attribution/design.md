# Design: who really made a declaration

Read `requirements.md` first. Section numbers here are referenced by `tasks.md`.

## 1. Shape of the change

```
ECUS (read only) ──fixed query §4──> fetchDeclarationOperators ──> EcusOperatorsService.recordRange
                                                                     │ upsert facts, add machines
commitEcusImport (after commit) ─────────────────────────────────────┘
declarations reader ── LEFT JOIN facts + decision ──> row.operator ──┐
GET /ecus-operators/machines (machines + owners) ────────────────────┼─> operatorRules.js (pure, §3)
"Máy tính" tab ── PUT /machines/:pc ─────────────────────────────────┘        │
List: column, cards, filter, "Xử lý lệch" ── POST /settle(/preview) ──────────┘
```

| Layer | New | Changed |
|---|---|---|
| Pure rules (shared by server and browser) | `packages/domain/src/operatorRules.js` + `.d.ts` | `packages/domain/src/index.js`, `index.d.ts` |
| ECUS access | `packages/backend-shared/src/ecus/operatorQuery.js` + `.d.ts` | `packages/backend-shared/src/ecus/bridgeService.js`, `bridgeService.d.ts`, `index.js`, `index.d.ts`; `server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts` |
| Database | migration `022_ecus_operators.ts` | `server-v4/src/migration/files/index.ts` |
| Server module `server-v4/src/modules/ecus-operators/` | `ecus-operators.module.ts`, `machinePlan.ts`, `settlePlan.ts`, `postgresEcusOperatorsStore.ts`, `ecusOperatorsService.ts`, `ecusOperatorsRoutes.ts` | `server-v4/src/app/build-v4-app.ts`, `server-v4/src/index.ts` (module list), `declarations/postgresDeclarationAsyncReader.ts`, `declarations/declarationsImportService.ts`, `declarations/declarationsRoutes.ts`, `declarations/declarationsController.ts`, `packages/domain/src/declSearch.js`, `mst-assignments/mstReapplyPlan.ts`, `mst-assignments/postgresMstReapplyStore.ts` |
| Browser, tab "Máy tính" | `src/components/ecus-machines/MachinesTab.jsx`, `MachinesTable.jsx`, `MachineOwnerDialog.jsx`, `ecusMachinesApi.js`, `ecusMachinesCopy.js`, `model/machineModel.js`, `useMachines.js` | `src/components/MstHqContainer.tsx` |
| Browser, list | `src/components/declarations/operator/OperatorStateBadge.jsx`, `SettleDialog.jsx`, `operatorCopy.js`, `operatorApi.js`, `rowOperatorState.js` | danh sach cua run 1: `src/components/declarations/DeclarationsListTab.jsx`, `DeclNumbersStrip.jsx`, `DeclTable.jsx`, `DeclDetailPanel.jsx`, `DeclBulkBar.jsx`, `declarationsApi.js`, `declarationsCopy.js`, `model/rowView.js`, `useDeclarationsPage.js`, `src/components/mst-periods/MstDetailPanel.jsx`, `mst-periods/dialogs/ReapplyDialog.jsx`, `mst-periods/model/urlState.js` (amendment T19: khong con `src/components/dataImporter/`) |

Patterns to copy: migration and overlap trigger `016_mst_assignment_periods.ts`; module
registration `hq-agencies` (`hq-agencies.module.ts`, `build-v4-app.ts` lines ~145 and ~320);
store with fake-pool tests `postgresMstReapplyStore.ts`; plan with preview and
`expectedWillChange` `mstReapplyPlan.ts`; tab, API client, copy file and dialogs
`src/components/mst-periods/*`; composing owner periods in the browser
`mst-periods/model/` (handover logic); URL filter that survives reloads: `noStaff` (bead
`cng-bsed`).

## 2. Data model: migration 019

File `server-v4/src/migration/files/022_ecus_operators.ts`, version 22, name `ecus_operators` (019-021 da co chu: amendment T16).

```sql
-- up
CREATE TABLE IF NOT EXISTS declaration_operators (
  declaration_no TEXT PRIMARY KEY,
  is_import_xml BOOLEAN NOT NULL DEFAULT FALSE,
  official_pc TEXT NOT NULL DEFAULT '',
  official_at TEXT NOT NULL DEFAULT '',
  official_local BOOLEAN NOT NULL DEFAULT FALSE,
  provisional_pc TEXT NOT NULL DEFAULT '',
  provisional_at TEXT NOT NULL DEFAULT '',
  draft_pc TEXT NOT NULL DEFAULT '',
  draft_fields INTEGER NOT NULL DEFAULT 0,
  draft_last_at TEXT NOT NULL DEFAULT '',
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_declaration_operators_official_pc ON declaration_operators (official_pc);

CREATE TABLE IF NOT EXISTS declaration_operator_decisions (
  declaration_id TEXT PRIMARY KEY REFERENCES declarations(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('actual', 'keep')),
  staff_before TEXT NOT NULL DEFAULT '',
  team_before TEXT NOT NULL DEFAULT '',
  staff_after TEXT NOT NULL DEFAULT '',
  team_after TEXT NOT NULL DEFAULT '',
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ecus_machines (
  pc_name TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'pending' CHECK (kind IN ('staff', 'external', 'pending')),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS ecus_machine_owners (
  id BIGSERIAL PRIMARY KEY,
  pc_name TEXT NOT NULL REFERENCES ecus_machines(pc_name) ON DELETE CASCADE,
  staff_name TEXT NOT NULL,
  effective_from DATE NULL,
  effective_to DATE NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ecus_machine_owners_pc ON ecus_machine_owners (pc_name);
-- plus a function and a trigger that refuse two rows of one pc_name whose ranges overlap,
-- written exactly like trg_mst_assignments_no_overlap of migration 016 (same error code 23P01,
-- NULL from = from the beginning, NULL to = still running, both bounds inclusive).

-- down: drop the trigger, the function and the four tables (IF EXISTS), children first.
```

`declaration_operators` is keyed by the declaration number (what `declarations.declaration_no`
holds) and has no foreign key: facts may arrive before or without the declaration.

Event type `operator_decision` on `declaration_events`, payload:

```json
{ "key": "108875275500_", "source": "operator_decision", "decision": "actual",
  "transmitPc": "MAY001", "changes": [
    { "field": "nhan_vien", "before": "Nguyễn Văn Học", "after": "Trần Thị B" },
    { "field": "team", "before": "Tổ 1", "after": "Tổ 2" } ] }
```

For `keep` and `clear` the `changes` array holds only what really changed (empty for `keep`).

## 3. Rules (pure functions): `packages/domain/src/operatorRules.js`

No clock, no network. May import nothing (copy the small name normaliser described in 3.4).

```js
export function normalizePcName(value)                 // trim, upper case; '' for null
export function transmitOf(facts)
// -> { pc, at, kind: 'official' | 'provisional' | 'none', local: boolean }
export function ownerOn(owners, pcName, isoDate)       // staff name or ''
export function operatorState({ facts, decision, machines, owners, assignee, declaredAt })
// -> { state, actualStaff, transmitPc, transmitKind, transmitAt }
export function suggestOwner(pcName, rosterNames)      // a roster name or ''
export function samePerson(a, b)                       // 3.4
```

`facts` is `null` or `{ isImportXml, officialPc, officialAt, officialLocal, provisionalPc,
provisionalAt, draftPc, draftFields, draftLastAt }`; `decision` is `''`, `'actual'` or `'keep'`;
`machines` is a `Map` pcName → kind; `owners` a list of
`{ pcName, staffName, effective_from, effective_to }` (dates `yyyy-mm-dd` or `''`).

### 3.1 `transmitOf` and `ownerOn`

`transmitOf`: `officialPc` not empty → `{ pc: officialPc, at: officialAt, kind: 'official', local:
officialLocal }`; else `provisionalPc` not empty → `{ pc: provisionalPc, at: provisionalAt, kind:
'provisional', local: provisionalAt.slice(11) !== '00:00:00' && provisionalAt !== '' }`; else
`{ pc: '', at: '', kind: 'none', local: false }`.

`ownerOn`: the owner row of that `pcName` whose range contains the date (empty `effective_from` =
from the beginning, empty `effective_to` = still running, bounds inclusive, string compare); `''`
when none or when `isoDate` is empty.

### 3.2 `operatorState`: first matching row wins

| # | Condition | State | `actualStaff` |
|---|---|---|---|
| 1 | `facts` is null, or `transmitOf(facts).kind === 'none'` | `no_data` | `''` |
| 2 | `decision === 'actual'` | `settled_actual` | owner on the day, or `assignee` when none |
| 3 | `decision === 'keep'` | `settled_keep` | owner on the day or `''` |
| 4 | machine kind is `external` | `external` | `''` |
| 5 | machine kind is not `staff` (pending or unknown) and `facts.isImportXml` and the transmit entry is not local | `external` | `''` |
| 6 | machine kind is not `staff` | `pending_machine` | `''` |
| 7 | machine is `staff` and `ownerOn(owners, pc, declaredAt)` is `''` | `pending_machine` | `''` |
| 8 | `assignee` is empty | `unassigned` | the owner |
| 9 | `samePerson(owner, assignee)` | `match` | the owner |
| 10 | otherwise | `mismatch` | the owner |

Test table (machines: `MRHOC` staff, `MAY001` staff, `PG3-PC` external, `NEWPC` pending; owners:
`MRHOC` → "Nguyễn Văn Học" always; `MAY001` → "Trần Thị B" from `2026-07-01` to `2026-07-31`;
declaredAt `2026-07-23` unless said):

| facts | decision | assignee | Expected state, actualStaff |
|---|---|---|---|
| null | `''` | "Nguyễn Văn Học" | `no_data`, `''` |
| all machine fields empty | `''` | any | `no_data`, `''` |
| official `MRHOC` local | `''` | "Nguyễn Văn Học" | `match`, "Nguyễn Văn Học" |
| official `MRHOC` local | `''` | "nguyễn văn học " | `match` |
| official `MAY001` local | `''` | "Nguyễn Văn Học" | `mismatch`, "Trần Thị B" |
| official `MAY001` local, declaredAt `2026-08-01` | `''` | "Nguyễn Văn Học" | `pending_machine`, `''` |
| official `MAY001` local | `actual` | "Trần Thị B" | `settled_actual`, "Trần Thị B" |
| official `MAY001` local | `keep` | "Nguyễn Văn Học" | `settled_keep`, "Trần Thị B" |
| official `MRHOC` local | `''` | `''` | `unassigned`, "Nguyễn Văn Học" |
| official `PG3-PC`, xml, not local | `''` | "Nguyễn Văn Học" | `external`, `''` |
| official `NEWPC`, xml, not local | `''` | "Nguyễn Văn Học" | `external`, `''` |
| official `NEWPC`, not xml, local | `''` | "Nguyễn Văn Học" | `pending_machine`, `''` |
| official `UNKNOWN9` (not in the map), not xml, local | `''` | "Nguyễn Văn Học" | `pending_machine`, `''` |
| official `MRHOC` local, xml (imported draft, transmitted here) | `''` | "Nguyễn Văn Học" | `match` |
| official empty, provisional `MAY001` at `2026-07-23 09:00:00` | `''` | "Nguyễn Văn Học" | `mismatch`, "Trần Thị B", transmitKind `provisional` |
| official `MRHOC`, provisional `MAY001` | `''` | "Nguyễn Văn Học" | `match` (official wins) |

### 3.3 `transmitOf` table

| facts | Expected |
|---|---|
| official `MRHOC` at `2026-12-01 17:13:12`, `officialLocal: true`, provisional `MRHOC` | kind `official`, local true, at `2026-12-01 17:13:12` |
| official `PG3-PC` at `2026-11-27 00:00:00`, `officialLocal: false` | kind `official`, local false |
| official `''`, provisional `MSPHUONG` at `2026-12-01 16:04:03` | kind `provisional`, local true |
| official `''`, provisional `X` at `2026-11-27 00:00:00` | kind `provisional`, local false |
| everything empty | kind `none`, pc `''` |

### 3.4 `samePerson` and `suggestOwner`

`fold(text)`: `String(text).normalize('NFD')`, remove combining marks (`/[\u0300-\u036f]/g`),
replace `đ`/`Đ` with `d`/`D`, upper case, collapse spaces, trim. `samePerson(a, b)`: both folded
are equal and not empty.

`suggestOwner(pcName, rosterNames)`: `token` = `normalizePcName(pcName)` without the leading
prefixes `MRS`, `MISS`, `MR`, `MS` (tested in that order, once) and without every character that
is not A-Z or 0-9. When `token` has fewer than 3 characters or starts with `DESKTOP`, `LAPTOP`,
`PC`, `MAY`, `ADMIN`, `SERVER` → `''`. A roster name matches when the last word of its folded
form equals `token`, or when its folded form without spaces ends with `token` and `token` has at
least 5 characters. Exactly one roster name matches → that name; otherwise `''`.

| pcName | roster | Expected |
|---|---|---|
| `MRHOC` | ["Nguyễn Văn Học", "Lê Thị Mai"] | "Nguyễn Văn Học" |
| `MS-THANH` | ["Lê Thị Thanh", "Nguyễn Văn Học"] | "Lê Thị Thanh" |
| `MSHUONG` | ["Nguyễn Thị Hương", "Trần Thu Hương"] | `''` (two match) |
| `QUOCBAO` | ["Trần Quốc Bảo"] | "Trần Quốc Bảo" |
| `DESKTOP-QT39OKH`, `MAY001`, `ADMIN-PC`, `PG3-PC` | any | `''` |
| `HUYDH` | ["Đỗ Hữu Huy"] | `''` (initials are not guessed) |
| `MSMY` | ["Phạm Trà My"] | `''` (token `MY` has 2 characters) |

## 4. Reading ECUS (T1, T2)

`packages/backend-shared/src/ecus/operatorQuery.js` exports `ECUS_OPERATOR_QUERY` (the text below,
verified on the real database on 2026-12-01: 7 days, 852 rows, 11.6 seconds) and
`MAX_OPERATOR_RANGE_DAYS = 7`.

```sql
WITH base AS (
  SELECT lp._DTokhaiMDID AS md_id, CAST(lp.So_TK AS nvarchar(50)) AS so_tk
  FROM dbo.DTBLP AS lp WITH (NOLOCK)
  WHERE lp.Ngay_DK >= @from AND lp.Ngay_DK <= @to
  UNION ALL
  SELECT md._DToKhaiMDID AS md_id, CAST(md.SOTK AS nvarchar(50)) AS so_tk
  FROM dbo.DTOKHAIMD AS md WITH (NOLOCK)
  WHERE md.NGAY_DK >= @from AND md.NGAY_DK <= @to
    AND NOT EXISTS (SELECT 1 FROM dbo.DTBLP AS lp WITH (NOLOCK) WHERE lp._DTokhaiMDID = md._DToKhaiMDID)
)
SELECT
  src.so_tk,
  CAST(ISNULL(md.IsImportXML, 0) AS int) AS is_import_xml,
  official.pc AS official_pc,
  CONVERT(varchar(19), official.logged_at, 120) AS official_at,
  CASE WHEN official.pc IS NULL THEN NULL
       WHEN CONVERT(varchar(8), official.logged_at, 108) = '00:00:00' THEN 0 ELSE 1 END AS official_local,
  prov.pc AS provisional_pc,
  CONVERT(varchar(19), prov.logged_at, 120) AS provisional_at,
  draft.pc AS draft_pc,
  draft.field_count AS draft_fields,
  CONVERT(varchar(19), draft.last_at, 120) AS draft_last_at
FROM base AS src
LEFT JOIN dbo.DTOKHAIMD AS md WITH (NOLOCK) ON md._DToKhaiMDID = src.md_id
OUTER APPLY (
  SELECT TOP 1 UPPER(LTRIM(RTRIM(l.PCName))) AS pc, l.LogDate AS logged_at
  FROM dbo.DLogInfo AS l WITH (NOLOCK)
  WHERE l.ToKhaiID = src.md_id AND l.Loai = 'TK' AND l.MsgType IN ('IDC', 'EDC') AND l.PCName <> ''
  ORDER BY l.ID DESC
) AS official
OUTER APPLY (
  SELECT TOP 1 UPPER(LTRIM(RTRIM(l.PCName))) AS pc, l.LogDate AS logged_at
  FROM dbo.DLogInfo AS l WITH (NOLOCK)
  WHERE l.ToKhaiID = src.md_id AND l.Loai = 'TK' AND l.MsgType IN ('IDA', 'EDA') AND l.PCName <> ''
  ORDER BY l.ID ASC
) AS prov
OUTER APPLY (
  SELECT TOP 1 UPPER(LTRIM(RTRIM(e.PCName))) AS pc, COUNT(*) AS field_count, MAX(e.ThoiGian) AS last_at
  FROM dbo.SYSUSER_EDITLOG AS e WITH (NOLOCK)
  WHERE e.ChungTuID = src.md_id AND e.FormName IN ('frmVNACCS_IDA', 'frmVNACCS_EDA') AND e.PCName <> ''
  GROUP BY UPPER(LTRIM(RTRIM(e.PCName)))
  ORDER BY COUNT(*) DESC, MAX(e.ThoiGian) DESC
) AS draft
ORDER BY src.so_tk
```

Do not use the word `off` as an alias (reserved in T-SQL). Do not change the query without Lan
asking for a new check on the real database.

`bridgeService.js`: new function `fetchDeclarationOperators(range, config)` beside
`fetchDeclarations`: same connection and pool code, `request.input('from', sql.DateTime, fromDate)`
and `'to'` built the way `fetchDeclarations` builds them, request timeout from the connection
configuration, one `request.query(ECUS_OPERATOR_QUERY)`, returns `result.recordset`. It throws
`Error('Khoảng ngày lấy thông tin máy tối đa 7 ngày.')` when the range is longer than
`MAX_OPERATOR_RANGE_DAYS`. Export it from the object `createEcusBridgeService` returns and add it
to the `.d.ts`.

`ecusCoDiscrepancyRunner.ts`: the runner object gets
`fetchOperators(range, options?: { requestTimeout?: number }): Promise<unknown[]>` which loads the
ECUS configuration like `fetch` does and calls `fetchDeclarationOperators`.

Mapping of a raw row (`mapOperatorRow` in `ecusOperatorsService.ts`): `declaration_no` =
`normalizeDeclarationNumber(so_tk)` from `server-v4/src/legacy/legacy-normalizers.js` (skip the
row when empty); machine names through `normalizePcName`; times as the 19-character text or `''`;
`is_import_xml === 1`; `official_local === 1`; `draft_fields` a non-negative integer. When a
number appears more than once keep the row that has an `official_pc`, then the greater
`official_at`.

## 5. Server module `ecus-operators` (base `/api/v4/ecus-operators`)

### 5.1 Store: `postgresEcusOperatorsStore.ts`

```ts
upsertFacts(rows: OperatorFactsRow[], now: string): Promise<number>          // ON CONFLICT (declaration_no) DO UPDATE
ensureMachines(pcNames: string[], actor: string, now: string): Promise<string[]>  // INSERT ... ON CONFLICT DO NOTHING RETURNING pc_name
readMachines(): Promise<{ machines: MachineRow[]; owners: OwnerRow[] }>
readMachineStats(sinceIsoDate: string): Promise<MachineStat[]>
   // per official_pc (or provisional when official is empty): declarations (joined to declarations
   // not deleted, declared_at >= since), last transmit text, xmlOnly (bool), distinct tax codes (int)
replaceMachine(input: { pcName; kind; note; owners: OwnerInput[]; actor; now }): Promise<void>
   // one transaction: upsert ecus_machines, delete owners of pc, insert owners; 23P01 -> 409 machine_owner_overlap
readSettleCandidates(keys: string[]): Promise<SettleCandidate[]>
   // declarations by key with: id, key, tax_code, declared_at, staff, team, reviewed, facts columns, decision row
applySettlement(input: { changes: SettleChange[]; actor; now }): Promise<number>
   // one transaction: UPDATE declarations (staff/team) WHERE reviewed = FALSE AND deleted_at IS NULL;
   // upsert or delete declaration_operator_decisions; insert declaration_events 'operator_decision'
readMstSummary(mst: string, sinceIsoDate: string): Promise<Array<{ pc: string; declarations: number }>>
```

All statements parameterised; ids and names travel as arrays with `unnest`, like the re-apply
store.

### 5.2 Plans (pure)

`machinePlan.ts`: `planMachineUpdate(input: { pcName, kind, note, owners }, rosterNames)` returns
the normalised input or throws an HTTP-style error:

| Case | Error (400 unless said) |
|---|---|
| `pcName` empty after `normalizePcName` | `invalid_request` "Thiếu tên máy." |
| `kind` not one of the three | `invalid_request` "Loại máy không hợp lệ." |
| `kind` `staff` without owners | `invalid_request` "Máy của nhân viên cần ít nhất một người phụ trách." |
| `kind` not `staff` with owners | owners are dropped (not an error) |
| owner name not in the roster (`samePerson`) | `unknown_staff` "Không tìm thấy nhân viên <tên> trong Tổ đội." |
| a date not `yyyy-mm-dd` or `effective_to < effective_from` | `invalid_request` "Ngày của người phụ trách máy <máy> không hợp lệ." |
| two owner ranges overlap | 409 `machine_owner_overlap` "Máy <máy> có hai người phụ trách trùng ngày: <dd/mm/yyyy–…> và <dd/mm/yyyy–…>." |

The stored `staff_name` is the roster spelling of the name.

`settlePlan.ts`: `classifySettlement(candidates, { choice, machines, owners, rosterTeams })` with
`choice` in `actual`, `keep`, `clear`; first matching row wins per candidate:

| # | Condition | Class |
|---|---|---|
| 1 | `reviewed` | `skippedReviewed` |
| 2 | choice `clear`: no decision row | `skippedNotSettled`; with a decision → `willChange` (restore `staff_before`/`team_before` when the decision was `actual` and the current staff still equals `staff_after`; otherwise only remove the decision) |
| 3 | choice `actual` or `keep`: `operatorState(...)` (computed with decision `''`) is not `mismatch` | `skippedNotMismatch` |
| 4 | choice `keep` | `willChange` (decision row only) |
| 5 | choice `actual` | `willChange`: staff → `actualStaff`; team → `rosterTeams.get(fold(actualStaff))` or the current team when absent (T9) |

Returns `{ willChange: SettleChange[], skippedReviewed, skippedNotMismatch, skippedNotSettled }`.
Test table: one row per line above, plus: already settled `actual` + choice `actual` →
`skippedNotMismatch`; choice `clear` on `actual` whose staff was edited afterwards → decision
removed, staff untouched.

### 5.3 Service and routes

| Route | Who | Body / query | 200 |
|---|---|---|---|
| `GET /machines` | any signed-in user and guests (read) | | `{ ok, machines: [{ pcName, kind, note, owners: [{ id, staffName, effectiveFrom, effectiveTo }], currentOwner, declarations90, lastTransmitAt, suggestion: { kind: 'staff' | 'external' | '', staffName } }] }` |
| `PUT /machines/:pcName` | permission of "Gán MST" (the one `POST /api/v4/mst-assignments/batch` checks) | `{ kind, note?, owners: [{ staffName, effectiveFrom, effectiveTo }] }` | `{ ok, machine }` |
| `POST /machines/mark-external` | same | `{ pcNames: string[] }` (at most 500) | `{ ok, updated }` |
| `POST /settle/preview` | permission to edit declarations | `{ keys: string[], choice }` (at most 5,000 keys) | `{ ok, willChange, skippedReviewed, skippedNotMismatch, skippedNotSettled, sample: SettleChange[] (≤ 200) }` |
| `POST /settle` | same | same + `expectedWillChange` | `{ ok, changed }`; 409 `preview_stale` "Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại." |
| `GET /mst-summary?mst=` | read | | `{ ok, since, total, byMachine: [{ pc, staffName, declarations }] }` (90 days back from today; `staffName` = current owner or `''`) |
| `POST /refetch` | `accountManage` | `{ from, to }` (at most 7 days) | `{ ok, operators: { fetched, stored, machinesAdded, failed } }` |

`suggestion` of a machine: `kind` not `pending` → empty; else `suggestOwner(pcName, roster)` not
empty → `{ kind: 'staff', staffName }`; else `xmlOnly && distinctTaxCodes === 1` →
`{ kind: 'external' }`; else empty.

Errors: 401 `auth_required` "Bạn cần đăng nhập."; 403 `forbidden` "Bạn không có quyền thực hiện
thao tác này."; 400 `invalid_request` with the sentence of the plan; 501 `not_supported` (T7); the
ECUS failure of `/refetch` → 502 `ecus_unavailable` "Không đọc được ECUS: <lý do>. Kiểm tra kết nối
ở Tờ khai › Cài đặt › ECUS."

`EcusOperatorsService.recordRange(range, actor)`: split the range into steps of at most 7 days
(inclusive bounds, oldest first); for each step `runner.fetchOperators`, map, `upsertFacts`,
`ensureMachines` for every non-empty machine name of the step; add up
`{ fetched, stored, machinesAdded }`. It never throws: on error it stops and returns what it has
with `failed` set to "Chưa lấy được thông tin máy từ ECUS: <lý do>".

### 5.4 Synchronisation hook (R1.1 to R1.3)

`declarationsImportService.ts`: new optional last constructor parameter
`operators?: { recordRange(range, actor): Promise<OperatorsSummary> }`. In `commitEcusImport` only
(not the Excel service), after the commit and the other after-commit steps, when
`Array.isArray(payload.rawRows)` is false (rows really came from ECUS):
`const operators = this.operators ? await this.operators.recordRange(source.range, commitActor) : null;`
and return it as `operators`. Wire it in `declarationsRoutes.ts` / `build-v4-app.ts` beside the
other optional ports, PostgreSQL mode only.

### 5.5 Reading declarations and filtering

`postgresDeclarationAsyncReader.ts`: `LEFT JOIN declaration_operators dop ON dop.declaration_no =
d.declaration_no` and `LEFT JOIN declaration_operator_decisions dod ON dod.declaration_id = d.id`;
select the facts columns and `COALESCE(dod.decision, '') AS operator_decision`; add them to the
GROUP BY; map to `row.operator = null` when `dop.declaration_no` is null, else the facts object of
section 3 plus `decision`. Follow the field through `coerceDeclarationRecord` and the list and
search routes like any new field.

Server search: the controller loads machines and owners once per request and adds
`operatorState`, `operatorActualStaff`, `operatorTransmitPc` to each row with `operatorState()`;
`declSearch.js` gets the filter `operatorState` (a string; empty = no filter) handled like
`noStaff`: keep rows whose `(context.operatorStateOf ? context.operatorStateOf(row) :
row.operatorState) === filters.operatorState`. Add `operatorState` to the zod query schema with
the eight values of R3.

### 5.6 Re-apply (R6)

`postgresMstReapplyStore.ts`: add to `READ_REAPPLY_CANDIDATES_SQL`
`EXISTS (SELECT 1 FROM declaration_operator_decisions x WHERE x.declaration_id = d.id::text AND
x.decision = 'actual') AS operator_decided`. `mstReapplyPlan.ts`: candidate field
`operator_decided: boolean`; new counter `skippedOperatorDecision`; the class is tested after
`skippedReviewed` and before `skippedManual`, and `includeManual` does not affect it.
`ReapplyDialog.jsx`: add "N làm hộ đã chốt" to the line of rows left alone when the count is not
0.

## 6. Browser

### 6.1 Tab "Máy tính" (R2.5, R2.6)

`MstHqContainer.tsx`: third tab `{ id: "machines", label: "Máy tính", icon: Monitor }` (URL
`mstTab=machines`).

```
┌ Gán MST và Đại lý ──────────────────────────────────────────────────────────┐
│ [Gán MST] [Đại lý HQ] [Máy tính]                                            │
│ 17 của nhân viên · 86 máy ngoài · 3 chờ quy đổi        [Tìm máy, nhân viên] │
│ [Tất cả] [Chờ quy đổi 3] [Nhân viên] [Máy ngoài]   [Đánh dấu 2 máy gợi ý là máy ngoài] │
│ Máy        Loại         Người phụ trách       Tờ khai 90 ngày  Truyền gần nhất  │
│ NEWPC      Chờ quy đổi  Gợi ý: Lê Thị Thanh [Gán]      12      01/12/2026 16:10 │
│ MRHOC      Nhân viên    Nguyễn Văn Học  từ đầu          628     01/12/2026 17:13 │
│ PG3-PC     Máy ngoài    —                               4       27/11/2026       │
└─────────────────────────────────────────────────────────────────────────────┘
```

Row actions (menu): "Gán cho nhân viên…", "Đổi người phụ trách từ ngày…", "Đánh dấu máy ngoài",
"Đưa về chờ quy đổi", "Xem lịch sử người phụ trách". `MachineOwnerDialog`: staff select (active
roster, the suggestion preselected), "Từ ngày" (empty = from the beginning; for a change of owner
it is required and the running period ends the day before: compose the new owner list in
`model/machineModel.js` with pure functions `assignOwner(owners, staffName, from)` and
`changeOwner(owners, staffName, from)`, tested), one primary button "Lưu". Saving calls
`PUT /machines/:pcName` and shows "Đã lưu người phụ trách máy <máy>." only after the response;
errors show the server sentence and keep the dialog open. Default sort: pending first, then by
declarations of 90 days descending. Read-only users and guests see the table without actions.

### 6.2 List: column, badge, cards, filter (R4.1, R5.1)

`rowOperatorState.js`: `rowOperatorState(row, machinesData)` returns `row.operatorState` and its
companions when present, otherwise calls `operatorState` with `row.operator`, the machines map and
owners from `useMachines()` (one `GET /machines` per page load, refreshed after a settlement),
`assignee = row.nhan_vien`, `declaredAt = row.date`.

`OperatorCell.jsx` (column "Người truyền", after the staff column): staff name of the transmit
machine when mapped, else the machine name in muted text, else "—"; title: "Khai chính thức: MRHOC
01/12/2026 17:13 · Khai tạm: MRHOC 15:24 · Nhập nháp: MRHOC (31 trường)". `OperatorStateBadge.jsx`:

| State | Badge |
|---|---|
| `mismatch` | "Lệch người làm" (warning token) |
| `pending_machine` | "Máy chờ quy đổi" (warning token) |
| `external` | "XML từ máy ngoài" (muted) |
| `settled_actual` | "Làm hộ" (muted) |
| others | none |

Flags `mismatch` va `pendingMachine` cua trang `/api/v4/declarations/page` (run 1), tu URL
parameter `operatorState`, kept when `preserveFilters` is true, sent to the server search, shown
nhu cac flag khac. So tren `DeclNumbersStrip.jsx`: "Lệch người làm (N)" and "Máy chờ quy đổi (N)", each
hidden at 0; the second links to `?tab=mst-hq&mstTab=machines`.

### 6.3 "Xử lý lệch" dialog (R4.2 to R4.5)

Shown in the selection bar when the mismatch filter is on ("Xử lý lệch cho N tờ đã chọn"; with
no selection it applies to every filtered row).

```
┌ Xử lý 38 tờ khai lệch người làm ─────────────────────────────┐
│ (•) Tính cho người làm thực tế (làm hộ)                      │
│ ( ) Giữ người được gán                                       │
│ ( ) Bỏ quyết định đã chốt                                    │
│                                                              │
│ 36 tờ sẽ đổi · Giữ nguyên: 2 đã rà soát                      │
│ Số tờ khai    Người được gán → Người làm thực tế   Máy       │
│ 108…          Nguyễn Văn Học → Trần Thị B          MAY001    │
│                                                              │
│ Chuyển giao hẳn MST cho người làm thực tế:                   │
│  2300944637 · 8 tờ do Trần Thị B truyền · Mở Gán MST ↗       │
│                                   [Để nguyên] [Áp dụng 36 tờ]│
└──────────────────────────────────────────────────────────────┘
```

Changing the choice runs the preview again. The handover of an MST (third choice of L6) is not a
bulk write: the dialog lists, per MST of the selection, the actual operators with counts and a
link `?tab=mst-hq&mstTab=mst&mst=<mst>&handoverTo=<tên>&handoverFrom=<yyyy-mm-dd>` (earliest
mismatched date of that MST and person). `mst-periods/model/urlState.js` and `MstPeriodsTab.jsx`
read the two new parameters, open the panel of the MST and the existing handover dialog
prefilled, and remove the parameters from the URL once the dialog is open. Saving the handover
and re-applying stay the existing flows.

After a successful settlement: toast "Đã tính 36 tờ khai cho người làm thực tế." / "Đã giữ người
được gán cho 36 tờ khai." / "Đã bỏ quyết định của 36 tờ khai."; reload the list with
`preserveFilters: true`; refresh the machines data.

### 6.4 Other places (R5.2, R5.3)

- `MstDetailPanel.jsx`: one line from `GET /mst-summary?mst=`: "90 ngày qua: 12/15 tờ do Học (máy
  MRHOC) truyền" (top machine; staff name when mapped, else only the machine); hidden when
  `total` is 0 or the request fails.
- Unassigned declarations: in the staff cell of a row whose state is `unassigned`, muted text
  "Gợi ý: <người> (máy <máy>)".
- `ImportResultPanel.tsx`: line of R5.3 from `operators`.
- Admin tool "Lấy lại thông tin máy" in the menu of the tab "Máy tính": date range, the browser
  calls `/refetch` once per 7-day step, shows "Đang lấy 3/9…", stops at the first failure and
  shows the sentence; summary at the end.

All text lives in `ecusMachinesCopy.js` and `operatorCopy.js`.

## 7. Tests and acceptance

| Level | What |
|---|---|
| Pure rules | tables 3.2, 3.3, 3.4, 5.2 and the owner composition of 6.1: one test per row |
| Query text | section R7.1 of the requirements, on `ECUS_OPERATOR_QUERY` |
| Bridge | `fetchDeclarationOperators` with a fake pool: one query, inputs `from` and `to`, range of 8 days rejected |
| Server | stores with a fake pool; service: 20-day range → 3 steps, error in step 2 → `failed` set and step 1 kept; routes 200/400/401/403/409/501/502 |
| Frontend | Testing Library on the tab, the dialogs, the cell, the badge, the cards; URL filter survives reload; handover deep link opens the dialog |
| Real database | `.cutover/accept-ecus-operators-api.mjs`: facts inserted with SQL from the fixture of the two verified declarations |
| Browser | `.cutover/accept-ecus-operators-ui.mjs` |
| Real ECUS (only when Lan asks) | `.cutover/check-ecus-operator-query.mjs`: one day, read only, password from the environment variable `ECUS_RO_PW`, prints the facts of two declaration numbers given on the command line |

Test data: declaration numbers `999000000021` to `999000000029`, MST `0999000031`, machines
`ZZTEST-PC1` to `ZZTEST-PC5`. The scripts delete their declarations, facts, decisions, machines,
owners and events and print row counts before and after.

## 8. Risks

| Risk | Guard |
|---|---|
| Load on the production ECUS | fixed query, 7-day limit enforced in code, NOLOCK, measured 11.6 s per 7 days; runs once per synchronisation |
| A write reaches ECUS | query text test (R7.1); the new bridge function only calls `request.query` with the constant |
| Wrong person credited | nothing is automatic; settlement previews first; reviewed rows untouched; "Bỏ quyết định" restores |
| Shared machines, people on leave | owner periods by date; state `pending_machine` when no owner on the day; Lan decides each mismatch |
| Many foreign machines flood the pending list | XML imports from unmapped machines are `external` at once; bulk "Đánh dấu máy ngoài" for suggestions |
| Synchronisation slower or failing | `recordRange` never throws; adds about 12 s per 7 days of range |
| Re-apply undoes a settlement | class `skippedOperatorDecision` (5.6) with a test |
