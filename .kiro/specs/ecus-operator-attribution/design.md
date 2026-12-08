# Design: who really made a declaration

Read `requirements.md` first. Section numbers here are referenced by `tasks.md`.

## 1. Shape of the change

```
ECUS (read only) ──fixed query §4──> fetchDeclarationOperators ──> EcusOperatorsService.recordRange
                                                                     │ upsert facts, add machines,
commitEcusImport / ecusAutoSyncService (after each ECUS commit) ───────┘ then applySplitForRange
declaration_operator_view (SQL, §2) ──> page store joins it ──> row.operator (state, staff, pc)
"Máy tính" tab ── PUT /machines/:pc (staff / external / shared / pending, owners by date)
Bulk bar "Xử lý lệch" ── POST /settle(/preview);  MST panel ── PUT /mst-mode, POST /split(/preview)
```

| Layer | New | Changed |
|---|---|---|
| Pure rules (shared by server and browser) | `packages/domain/src/operatorRules.js` + `.d.ts` | `packages/domain/src/index.js`, `index.d.ts` |
| ECUS access | `packages/backend-shared/src/ecus/operatorQuery.js` + `.d.ts` | `packages/backend-shared/src/ecus/bridgeService.js`, `bridgeService.d.ts`, `index.js`, `index.d.ts`; `server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts` |
| Database | migration `022_ecus_operators.ts` | `server-v4/src/migration/files/index.ts` |
| Server module `server-v4/src/modules/ecus-operators/` | `ecus-operators.module.ts`, `machinePlan.ts`, `settlePlan.ts`, `splitPlan.ts`, `postgresEcusOperatorsStore.ts`, `ecusOperatorsService.ts`, `ecusOperatorsRoutes.ts` | `server-v4/src/app/build-v4-app.ts`, `server-v4/src/index.ts` (module list), `declarations/postgresDeclarationPageStore.ts` (view join + flags of 5.5), `declarations/declarationsImportService.ts`, `declarations/declarationsRoutes.ts`, `declarations/ecusAutoSyncService.ts` (T18), `mst-assignments/mstReapplyPlan.ts`, `mst-assignments/postgresMstReapplyStore.ts` |
| Browser, tab "Máy tính" | `src/components/ecus-machines/MachinesTab.jsx`, `MachinesTable.jsx`, `MachineOwnerDialog.jsx`, `ecusMachinesApi.js`, `ecusMachinesCopy.js`, `model/machineModel.js`, `useMachines.js` | `src/components/MstHqContainer.tsx` |
| Browser, list of round 1 | `src/components/declarations/operator/OperatorStateBadge.jsx`, `SettleDialog.jsx`, `operatorCopy.js`, `operatorApi.js` | round-1 list: `src/components/declarations/DeclarationsListTab.jsx`, `DeclNumbersStrip.jsx`, `DeclTable.jsx`, `DeclDetailPanel.jsx`, `DeclBulkBar.jsx`, `declarationsApi.js`, `declarationsCopy.js`, `useDeclarationsPage.js` (strip flags), `src/components/mst-periods/MstDetailPanel.jsx` (mode switch, split dialog), `mst-periods/dialogs/ReapplyDialog.jsx`, `mst-periods/model/urlState.js` — amendment T19: nothing is added to the deleted `src/components/dataImporter/`, and the pre-amendment `rowOperatorState.js` is not built (states come from the server) |

Patterns to copy: migration and overlap trigger `016_mst_assignment_periods.ts`; module
registration `hq-agencies` (`hq-agencies.module.ts`, `build-v4-app.ts` lines ~145 and ~320);
store with fake-pool tests `postgresMstReapplyStore.ts`; plan with preview and
`expectedWillChange` `mstReapplyPlan.ts`; tab, API client, copy file and dialogs
`src/components/mst-periods/*`; composing owner periods in the browser
`mst-periods/model/` (handover logic); URL filter that survives reloads: `noStaff` (bead
`cng-bsed`).

## 2. Data model: migration 022

File `server-v4/src/migration/files/022_ecus_operators.ts`, version 22, name `ecus_operators`
(019-021 da co chu: amendment T16).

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
  decision TEXT NOT NULL CHECK (decision IN ('actual', 'keep', 'auto')),
  staff_before TEXT NOT NULL DEFAULT '',
  team_before TEXT NOT NULL DEFAULT '',
  staff_after TEXT NOT NULL DEFAULT '',
  team_after TEXT NOT NULL DEFAULT '',
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ecus_machines (
  pc_name TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'pending' CHECK (kind IN ('staff', 'external', 'shared', 'pending')),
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

CREATE TABLE IF NOT EXISTS mst_operator_modes (
  tax_code TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'split' CHECK (mode IN ('split')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT ''
);

CREATE OR REPLACE VIEW declaration_operator_view AS
WITH base AS (
  SELECT d.id, d.declared_at, d.staff_name_snapshot AS assignee,
         f.declaration_no AS facts_no, f.is_import_xml, f.official_pc, f.official_local,
         f.provisional_pc, f.provisional_at, f.draft_pc, x.decision,
         CASE WHEN COALESCE(f.official_pc, '') = '' THEN NULL ELSE COALESCE(mo.kind, 'pending') END AS official_kind,
         CASE WHEN COALESCE(f.draft_pc, '') = '' THEN NULL ELSE COALESCE(md.kind, 'pending') END AS draft_kind,
         CASE WHEN COALESCE(f.provisional_pc, '') = '' THEN NULL ELSE COALESCE(mp.kind, 'pending') END AS provisional_kind
  FROM declarations d
  LEFT JOIN declaration_operators f ON f.declaration_no = d.declaration_no
  LEFT JOIN ecus_machines mo ON mo.pc_name = f.official_pc
  LEFT JOIN ecus_machines md ON md.pc_name = f.draft_pc
  LEFT JOIN ecus_machines mp ON mp.pc_name = f.provisional_pc
  LEFT JOIN declaration_operator_decisions x ON x.declaration_id = d.id
), picked AS (
  SELECT b.*,
    CASE WHEN official_kind IS NOT NULL AND official_kind <> 'shared' THEN 'official'
         WHEN draft_kind IS NOT NULL AND draft_kind <> 'shared' THEN 'draft'
         WHEN provisional_kind IS NOT NULL AND provisional_kind <> 'shared' THEN 'provisional'
         ELSE 'none' END AS source
  FROM base b
), resolved AS (
  SELECT p.*,
    CASE source WHEN 'official' THEN official_pc WHEN 'draft' THEN draft_pc WHEN 'provisional' THEN provisional_pc ELSE '' END AS pc,
    CASE source WHEN 'official' THEN official_kind WHEN 'draft' THEN draft_kind WHEN 'provisional' THEN provisional_kind END AS pc_kind,
    CASE source WHEN 'official' THEN COALESCE(official_local, FALSE) WHEN 'draft' THEN TRUE
                WHEN 'provisional' THEN (COALESCE(provisional_at, '') <> '' AND right(provisional_at, 8) <> '00:00:00')
                ELSE FALSE END AS entry_local
  FROM picked p
), owned AS (
  SELECT r.*, o.staff_name AS owner
  FROM resolved r
  LEFT JOIN ecus_machine_owners o
    ON o.pc_name = r.pc AND r.pc_kind = 'staff'
   AND (o.effective_from IS NULL OR o.effective_from <= r.declared_at)
   AND (o.effective_to IS NULL OR o.effective_to >= r.declared_at)
), stated AS (
  SELECT o.*,
    CASE
      WHEN facts_no IS NULL OR (source = 'none' AND official_kind IS NULL AND draft_kind IS NULL AND provisional_kind IS NULL) THEN 'no_data'
      WHEN decision = 'actual' THEN 'settled_actual'
      WHEN decision = 'keep' THEN 'settled_keep'
      WHEN decision = 'auto' THEN 'auto_split'
      WHEN source = 'none' THEN 'shared_only'
      WHEN pc_kind = 'external' THEN 'external'
      WHEN pc_kind = 'pending' AND is_import_xml AND NOT entry_local THEN 'external'
      WHEN pc_kind = 'pending' OR owner IS NULL THEN 'pending_machine'
      WHEN btrim(COALESCE(assignee, '')) = '' THEN 'unassigned'
      WHEN lower(btrim(assignee)) = lower(btrim(owner)) THEN 'match'
      ELSE 'mismatch'
    END AS state
  FROM owned o
)
SELECT id AS declaration_id, pc AS transmit_pc, source AS transmit_source,
  CASE
    WHEN state IN ('settled_actual', 'auto_split') THEN COALESCE(owner, assignee, '')
    WHEN state IN ('settled_keep', 'unassigned', 'match', 'mismatch') THEN COALESCE(owner, '')
    ELSE ''
  END AS actual_staff,
  state
FROM stated;

-- down: drop the view, the trigger, the function and the five tables (IF EXISTS), children first.
```

`declaration_operators` is keyed by the declaration number (what `declarations.declaration_no`
holds) and has no foreign key: facts may arrive before or without the declaration.
Declaration numbers are stored in the same normalised form as `declarations.declaration_no`
(the 11-digit form of the round-1 normaliser), so the view join never misses on the
12-digit amendment digit.

The view was validated on the test stack before implementation (task A0, 2026-12-07): the
fixture of amendment section 3 plus boundary rows was loaded inside one transaction, every
row of the view was compared with the pure rules row by row, and the transaction was rolled
back. 22/22 rows agree; the comparison table is in `progress.md`. Three corrections came out
of that validation and are already in the SQL above: `actual_staff` is derived from the
computed state (the settled states fall back to `assignee` when the machine resolves to
nobody); the state itself is computed in a `stated` step first so the two derivations cannot
drift apart; and the owner lookup is a plain `LEFT JOIN` on the period range instead of a
correlated subquery — the A0 performance measurement showed the correlated form cannot be
flattened by the planner and cost 3 to 54 seconds per page request on 100,000 rows, while the
join form (identical rows, because the overlap trigger guarantees at most one matching period)
stays under half a second. Accent folding is the same on both sides: migration 023 adds the
immutable SQL function `vn_fold(text)` mirroring the pure `fold()` (precomposed Vietnamese
letters mapped with `translate`, NFD combining marks stripped, đ→d, whitespace collapsed), and
the view compares `vn_fold(assignee) = vn_fold(owner)` so a case-only or accent-only difference
yields `match` in SQL exactly like the pure rule.

`mst_operator_modes` marks an MST as split mode (Lan's decision L9): every declaration of
that MST is credited to the resolved operator instead of the period assignee. Its rows are
written through `PUT /api/v4/ecus-operators/mst-mode` only (5.3); an MST absent from the
table keeps the ordinary assignment periods as fallback when the operator is unknown
(amendment T13).

Event type `operator_decision` on `declaration_events`, payload:

```json
{ "key": "108875275500_", "source": "operator_decision", "decision": "actual",
  "transmitPc": "MAY001", "changes": [
    { "field": "nhan_vien", "before": "Nguyễn Văn Học", "after": "Trần Thị B" },
    { "field": "team", "before": "Tổ 1", "after": "Tổ 2" } ] }
```

For `keep` and `clear` the `changes` array holds only what really changed (empty for `keep`).
Decision `auto` is written by the split flow only, never by hand (5.3).

## 3. Rules (pure functions): `packages/domain/src/operatorRules.js`

No clock, no network. May import nothing (copy the small name normaliser described in 3.4).

```js
export function normalizePcName(value)                 // trim, upper case; '' for null
export function transmitOf(facts)
// -> { pc, at, kind: 'official' | 'provisional' | 'none', local: boolean }   (display helper, 3.1)
export function ownerOn(owners, pcName, isoDate)       // staff name or ''
export function resolveOperator({ facts, machines, owners, declaredAt })
// -> { pc, source: 'official' | 'draft' | 'provisional' | 'none',
//      outcome: 'staff' | 'pending' | 'external' | 'shared_only' | 'none', staff }
export function operatorState({ facts, decision, machines, owners, assignee, declaredAt })
// -> { state, actualStaff, transmitPc, transmitSource }
export function splitSuggestion(byStaff, { minTotal = 10, minShare = 0.2 } = {})
// byStaff: [{ staffName, declarations }] -> { suggest: boolean, people: string[] }
export function suggestOwner(pcName, roster)           // roster: [{ name, aliases }]; a roster name or ''
export function samePerson(a, b)                       // 3.4
```

`facts` is `null` or `{ isImportXml, officialPc, officialAt, officialLocal, provisionalPc,
provisionalAt, draftPc, draftFields, draftLastAt }`; `decision` is `''`, `'actual'`, `'keep'` or
`'auto'`; `machines` is a `Map` pcName → kind (`'staff'`, `'external'`, `'shared'`, `'pending'`);
`owners` a list of `{ pcName, staffName, effective_from, effective_to }` (dates `yyyy-mm-dd` or `''`).

### 3.1 `transmitOf` and `ownerOn`

`transmitOf`: `officialPc` not empty → `{ pc: officialPc, at: officialAt, kind: 'official', local:
officialLocal }`; else `provisionalPc` not empty → `{ pc: provisionalPc, at: provisionalAt, kind:
'provisional', local: provisionalAt.slice(11) !== '00:00:00' && provisionalAt !== '' }`; else
`{ pc: '', at: '', kind: 'none', local: false }`.

`ownerOn`: the owner row of that `pcName` whose range contains the date (empty `effective_from` =
from the beginning, empty `effective_to` = still running, bounds inclusive, string compare); `''`
when none or when `isoDate` is empty.

### 3.2 `resolveOperator` and `operatorState` (amendment T11: draft machine, shared machines)

`resolveOperator` walks the candidates in order **official, draft, provisional** and skips a
candidate whose machine name is empty or whose machine kind is `shared` (a shared machine never
identifies a person — decision L10). The first candidate left decides:

| machine kind | Outcome |
|---|---|
| `staff` with an owner on the declaration day | `staff` — the owner is the operator |
| `staff` without an owner that day | `pending` |
| `pending` or not in the machine table, and `facts.isImportXml` and the entry is not local | `external` |
| `pending` or not in the machine table otherwise | `pending` |
| `external` | `external` |

"Entry is local": official — `facts.officialLocal`; provisional — `provisionalAt` not empty and its
time is not `00:00:00`; draft — always local. A personal machine in the official position still wins
over the draft machine (the draft machine is only a fallback). No candidate left: `shared_only`
when at least one of the three machine names is not empty, `none` otherwise. The result carries the
deciding machine as `{ pc, source, outcome, staff }`.

`operatorState`: first matching row wins.

| # | Condition | State | `actualStaff` |
|---|---|---|---|
| 1 | `facts` is null, or the outcome is `none` | `no_data` | `''` |
| 2 | `decision === 'actual'` | `settled_actual` | the resolved staff, or `assignee` when none |
| 3 | `decision === 'keep'` | `settled_keep` | the resolved staff or `''` |
| 4 | `decision === 'auto'` | `auto_split` | the resolved staff, or `assignee` when none |
| 5 | outcome `external` | `external` | `''` |
| 6 | outcome `pending` | `pending_machine` | `''` |
| 7 | outcome `shared_only` | `shared_only` | `''` |
| 8 | `assignee` is empty | `unassigned` | the staff |
| 9 | `samePerson(staff, assignee)` | `match` | the staff |
| 10 | otherwise | `mismatch` | the staff |

Test table (machines `MSHUYEN`, `MRLINH`, `MSHANH`, `HABE` staff; `MRONE`, `SERVER` shared;
`VNPC060` external; `NEWPC` pending; owners by E20; declaredAt `2026-11-20`, not xml, entries
local unless said):

| official | draft | provisional | decision | assignee | Expected |
|---|---|---|---|---|---|
| `MSHANH` | `MSHANH` | `MSHANH` | `''` | Lê Thị Hồng Hạnh | official / `match` |
| `HABE` | `HABE` | `MRONE` | `''` | Lê Thị Hồng Hạnh | official / `mismatch`, Hà |
| `''` | `HABE` | `''` | `''` | Lê Thị Hồng Hạnh | draft / `mismatch`, Hà |
| `SERVER` | `MRLINH` | `SERVER` | `''` | Nguyễn Vũ Phương Huyền | draft / `mismatch`, Linh |
| `MRONE` | `MSHUYEN` | `MRONE` | `''` | Nguyễn Vũ Phương Huyền | draft / `match` |
| `MSHUYEN` | `MRLINH` | `MRONE` | `''` | Nguyễn Vũ Phương Huyền | official / `match` (official wins) |
| `MRONE` | `''` | `MSHUYEN` | `''` | Nguyễn Thế Linh | provisional / `mismatch`, Huyền |
| `SERVER` | `''` | `SERVER` | `''` | Nguyễn Thế Linh | `shared_only` |
| `MRONE` | `MRONE` | `MRONE` | `''` | `''` | `shared_only` |
| `NEWPC` | `MRLINH` | `''` | `''` | Nguyễn Thế Linh | `pending_machine` (pending is not skipped) |
| `VNPC060` | `''` | `VNPC060` | `''` | Nguyễn Thế Linh | `external` (xml, official not local) |
| `NEWPC` | `''` | `NEWPC` | `''` | Nguyễn Thế Linh | `external` (xml, not local) |
| `HABE` | `HABE` | `HABE` | `auto` | Hà | `auto_split`, Hà |
| `HABE` | `HABE` | `HABE` | `keep` | Hạnh | `settled_keep`, Hà |
| `HABE` | `''` | `''` | `''` | `''` | `unassigned`, Hà |
| `''` | `''` | `''` | `''` | Hạnh | `no_data` |

Plus the boundary rows validated in A0: decision `auto` with an unresolvable machine →
`auto_split` with `actualStaff` = `assignee`; empty facts with decision `actual` → `no_data`
(row 1 wins over the decision rows); an owner whose period ends on the declaration day still owns
the machine that day (bounds inclusive); one day later the machine is `pending_machine`.

The original 16-row table (written before the amendment) still holds when no shared machines are
involved and `draftPc: ''` is added to every fixture row; the two tables run side by side in the
same test file.

### 3.3 `transmitOf` table

| facts | Expected |
|---|---|
| official `MRHOC` at `2026-12-01 17:13:12`, `officialLocal: true`, provisional `MRHOC` | kind `official`, local true, at `2026-12-01 17:13:12` |
| official `PG3-PC` at `2026-11-27 00:00:00`, `officialLocal: false` | kind `official`, local false |
| official `''`, provisional `MSPHUONG` at `2026-12-01 16:04:03` | kind `provisional`, local true |
| official `''`, provisional `X` at `2026-11-27 00:00:00` | kind `provisional`, local false |
| everything empty | kind `none`, pc `''` |

### 3.4 `samePerson`, `suggestOwner` and `splitSuggestion`

`fold(text)`: `String(text).normalize('NFD')`, remove combining marks (`/[\u0300-\u036f]/g`),
replace `đ`/`Đ` with `d`/`D`, upper case, collapse spaces, trim. `samePerson(a, b)`: both folded
are equal and not empty.

`suggestOwner(pcName, roster)` — `roster` is a list of `{ name, aliases }` from
`team_members` (amendment: aliases come from migration 020). `token` = `normalizePcName(pcName)`
without the leading prefixes `MRS`, `MISS`, `MR`, `MS` (tested in that order, once) and without
every character that is not A-Z or 0-9. When `token` has fewer than 3 characters or starts with
`DESKTOP`, `LAPTOP`, `PC`, `MAY`, `ADMIN`, `SERVER` → `''`. Shared machines are never guessed:
a machine whose kind is `shared` yields `''` before any matching, and `MRONE`/`SERVER` in
particular can never produce a name. Candidates are the roster names **and every alias** of each
member. A candidate matches when the last word of its folded form equals `token`, or its folded
form without spaces equals `token`, or (`token` of 5 or more characters) its folded form without
spaces ends with `token`. Exactly one
roster member matches (counting the member once even if both its name and an alias match) →
that member's `name`; otherwise `''`.

| pcName | roster | Expected |
|---|---|---|
| `MRHOC` | [{name: "Nguyễn Văn Học", aliases: []}] | "Nguyễn Văn Học" |
| `HABE` | [{name: "Đặng Thu Hà", aliases: ["Hà bé"]}, {name: "Trần Thu Hà", aliases: []}] | "Đặng Thu Hà" (alias, still unique) |
| `MSHANH` | [{name: "Lê Thị Hồng Hạnh", aliases: ["Hồng Hạnh", "Hạnh"]}] | "Lê Thị Hồng Hạnh" |
| `MRLINH` | [{name: "Nguyễn Thế Linh", aliases: []}, {name: "Lê Thị Mai", aliases: []}] | "Nguyễn Thế Linh" |
| `MSHUYEN` | [{name: "Nguyễn Vũ Phương Huyền", aliases: []}, {name: "Nguyễn Thị Huyền", aliases: []}] | `''` (two match) |
| `MSHUONG` | two members both matching | `''` (two match) |
| `QUOCBAO` | [{name: "Trần Quốc Bảo", aliases: []}] | "Trần Quốc Bảo" |
| `DESKTOP-QT39OKH`, `MAY001`, `ADMIN-PC`, `PG3-PC` | any | `''` |
| `SERVER`, `MRONE` | any | `''` (shared machines are never guessed) |
| `HUYDH` | [{name: "Đỗ Hữu Huy", aliases: []}] | `''` (initials are not guessed) |
| `MSMY` | [{name: "Phạm Trà My", aliases: []}] | `''` (token `MY` has 2 characters) |

`splitSuggestion(byStaff, { minTotal = 10, minShare = 0.2 } = {})` (T20): `byStaff` is a list of
`{ staffName, declarations }` — the declarations of one MST resolved to each person over the last
90 days. `total` = sum of `declarations` of entries with a staff name; `suggest` is true when
`total >= minTotal` **and at least two entries** have `declarations / total >= minShare`;
`people` = those names by count descending.

| byStaff | Expected |
|---|---|
| Hạnh 84, Hà 99 (total 183) | suggest (both over 20%) |
| Huyền 150, Linh 19 (total 169, Linh 11%) | `null` |
| Hà 6, Hạnh 3 (total 9) | `null` (under minTotal) |
| one person only | `null` |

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
readMstModes(): Promise<string[]>                              // tax codes in split mode
putMstMode(taxCode: string, actor: string, now: string): Promise<void>   // INSERT ... ON CONFLICT (tax_code) DO UPDATE updated_at/updated_by
deleteMstMode(taxCode: string): Promise<void>
readSplitCandidates(input: { mst?: string; from?: string; to?: string }): Promise<SplitCandidate[]>
   // declarations of split MSTs (one MST, or every split MST when mst is empty) in the optional
   // declared_at range, each with: id, key, tax_code, declared_at, staff, team, reviewed, the
   // decision row, and state/actual_staff/transmit_pc read from declaration_operator_view
```

All statements parameterised; ids and names travel as arrays with `unnest`, like the re-apply
store.

### 5.2 Plans (pure)

`machinePlan.ts`: `planMachineUpdate(input: { pcName, kind, note, owners }, rosterNames)` returns
the normalised input or throws an HTTP-style error:

| Case | Error (400 unless said) |
|---|---|
| `pcName` empty after `normalizePcName` | `invalid_request` "Thiếu tên máy." |
| `kind` not one of the four (`staff`, `external`, `shared`, `pending`) | `invalid_request` "Loại máy không hợp lệ." |
| `kind` `staff` without owners | `invalid_request` "Máy của nhân viên cần ít nhất một người phụ trách." |
| `kind` not `staff` with owners (including `shared`) | owners are dropped (not an error) |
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

Decision `auto` in `settlePlan` (amendment): a candidate with decision `auto` is treated like one
without a decision for the choices `actual` and `keep` (it can still be `mismatch`); `clear` on
`auto` restores `staff_before`/`team_before` when the current staff still equals `staff_after`,
the same as for `actual`.

`splitPlan.ts` (amendment T14): `classifySplit(candidates, { rosterTeams })` — first matching row
wins per candidate (a declaration of a split MST, read with the view):

| # | Condition | Class |
|---|---|---|
| 1 | `reviewed` | `skippedReviewed` |
| 2 | decision `keep` or `actual` | `skippedKeep` |
| 3 | state `no_data`, `external`, `pending_machine`, `shared_only` (no resolved staff) | `skippedUnresolved` |
| 4 | decision `auto` and the current staff differs from `staff_after` of the decision | `skippedManual` |
| 5 | current staff equals the resolved staff (`samePerson`) | unchanged (not counted) |
| 6 | otherwise | `willChange`: staff → resolved staff; team → the team of that person on the declaration date, or the current team when unknown |

Returns `{ willChange, skippedReviewed, skippedKeep, skippedManual, skippedUnresolved }`. Applying
uses `applySettlement` with the decision `auto` and the event `operator_auto` (same payload shape
as `operator_decision`). Test table: one row per line above, plus: row 5 with only a case
difference in the names → unchanged; row 4 where the staff was edited after the automatic split →
`skippedManual` even when the machine still resolves to someone else.

### 5.3 Service and routes

| Route | Who | Body / query | 200 |
|---|---|---|---|
| `GET /machines` | any signed-in user and guests (read) | | `{ ok, machines: [{ pcName, kind, note, owners: [{ id, staffName, effectiveFrom, effectiveTo }], currentOwner, declarations90, lastTransmitAt, suggestion: { kind: 'staff' | 'external' | '', staffName } }] }` |
| `PUT /machines/:pcName` | permission of "Gán MST" (the one `POST /api/v4/mst-assignments/batch` checks) | `{ kind, note?, owners: [{ staffName, effectiveFrom, effectiveTo }] }` | `{ ok, machine }` |
| `POST /machines/mark-external` | same | `{ pcNames: string[] }` (at most 500) | `{ ok, updated }` |
| `POST /settle/preview` | permission to edit declarations | `{ keys: string[], choice }` (at most 5,000 keys) | `{ ok, willChange, skippedReviewed, skippedNotMismatch, skippedNotSettled, sample: SettleChange[] (≤ 200) }` |
| `POST /settle` | same | same + `expectedWillChange` | `{ ok, changed }`; 409 `preview_stale` "Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại." |
| `GET /mst-summary?mst=` | read | | `{ ok, since, total, byMachine: [{ pc, staffName, declarations }], mode: 'split' \| 'assignee', byStaff: [{ staffName, declarations }], suggestSplit: { suggest, people } }` (90 days back from today; `staffName` = current owner or `''`; `byStaff` counts declarations resolved to each person through the view; `suggestSplit` = `splitSuggestion(byStaff)`) |
| `PUT /mst-mode` | permission of "Gán MST" | `{ mst, mode: 'split' \| 'assignee' }` | `{ ok, mode }` (`split` upserts the `mst_operator_modes` row; `assignee` deletes it) |
| `POST /split/preview` | permission to edit declarations | `{ mst?: string, from?: string, to?: string }` (no MST = every split MST; range at most 366 days) | `{ ok, willChange, skippedReviewed, skippedKeep, skippedManual, skippedUnresolved, sample: SplitChange[] (≤ 200) }` |
| `POST /split` | same | same + `expectedWillChange` | `{ ok, changed }`; 409 `preview_stale` "Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại." |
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

`recordRange` ends with `applySplitForRange(range)` (amendment T14): classify and apply the split
for the declarations of split MSTs registered in the range, so the stored assignee follows the
resolved operator without anyone opening a dialog. Its count is returned as
`operators.split: { changed }`; a failure there is reported in `operators.failed` and never fails
the synchronisation.

### 5.4 Synchronisation hook (R1.1 to R1.3)

`declarationsImportService.ts`: new optional last constructor parameter
`operators?: { recordRange(range, actor): Promise<OperatorsSummary> }`. In `commitEcusImport` only
(not the Excel service), after the commit and the other after-commit steps, when
`Array.isArray(payload.rawRows)` is false (rows really came from ECUS):
`const operators = this.operators ? await this.operators.recordRange(source.range, commitActor) : null;`
and return it as `operators`. Wire it in `declarationsRoutes.ts` / `build-v4-app.ts` beside the
other optional ports, PostgreSQL mode only.

The same hook covers the automatic synchronisation of round 1 (amendment T18): every window and
backfill commit of `server-v4/src/modules/declarations/ecusAutoSyncService.ts` that fetched from
ECUS calls `recordRange` for the committed range. A commit whose rows came from `rawRows` (wizard
paste, Excel) records nothing, here as there.

### 5.5 Reading declarations and filtering (amendment T15, T19 — replaces the pre-amendment text)

The page request of round 1 does the work, not the old async reader: in
`server-v4/src/modules/declarations/postgresDeclarationPageStore.ts` the row query LEFT JOINs
`declaration_operator_view` on `declaration_id = d.id` and selects `state`, `actual_staff`,
`transmit_pc`, `transmit_source`; the row mapper fills `row.operator` with `{ state, actualStaff,
transmitPc, transmitSource, officialPc, officialAt, provisionalPc, provisionalAt, draftPc,
draftFields, isImportXml }` — the facts columns joined from `declaration_operators` the same way —
or `null` when the declaration has no facts row. The field travels through the page response like
any round-1 field; the browser never recomputes states.

Two new filter flags join the round-1 flags beside `noStaff` and `duplicate` (same URL parameter
style, same `preserveFilters` behaviour): `mismatch` keeps rows whose view state is `mismatch`,
`pendingMachine` keeps rows whose view state is `pending_machine`. Both filter on the joined
view inside the WHERE-builder (lines 41-126 of the store): `v.state = 'mismatch'` /
`v.state = 'pending_machine'` — the view join is one-to-one, so filtering the joined column is
identical to an `EXISTS` semi-join, and the count query joins the view the same way. The A0
measurement on the 100,000-row scratch database (progress.md, 2026-12-07) showed the `EXISTS`
shape close to the 1,000 ms guard (763/756 ms) and the direct filter at 425/283 ms, so the
direct filter is the design. Both flags get a count in the counts query (lines 281-286) so the
strip can show them. The in-memory twin of the store returns
`operator: null` for every row and matches nothing for the two flags (the tests of the pure rules
cover the logic; the parity of the view is proven in A0). The pre-amendment plan of a search
filter `operatorState` in `declSearch.js` is dropped: no such filter is built.

Performance guard (acceptance of A0): on the 100,000-row scratch database of round 1 the page
request with either new flag stays under 1,000 ms.

### 5.6 Re-apply (R6)

`postgresMstReapplyStore.ts`: add to `READ_REAPPLY_CANDIDATES_SQL`
`EXISTS (SELECT 1 FROM declaration_operator_decisions x WHERE x.declaration_id = d.id::text AND
x.decision IN ('actual', 'auto')) AS operator_decided` (amendment: `auto` protects like `actual`).
`mstReapplyPlan.ts`: candidate field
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
│ 17 của nhân viên · 2 máy chung · 86 máy ngoài · 3 chờ quy đổi        [Tìm máy, nhân viên] │
│ [Tất cả] [Chờ quy đổi 3] [Nhân viên] [Máy chung] [Máy ngoài]   [Đánh dấu 2 máy gợi ý là máy ngoài] │
│ Máy        Loại         Người phụ trách       Tờ khai 90 ngày  Truyền gần nhất  │
│ NEWPC      Chờ quy đổi  Gợi ý: Lê Thị Thanh [Gán]      12      01/12/2026 16:10 │
│ MRHOC      Nhân viên    Nguyễn Văn Học  từ đầu          628     01/12/2026 17:13 │
│ PG3-PC     Máy ngoài    —                               4       27/11/2026       │
└─────────────────────────────────────────────────────────────────────────────┘
```

Row actions (menu): "Gán cho nhân viên…", "Đổi người phụ trách từ ngày…", "Đánh dấu máy ngoài",
"Đánh dấu máy chung", "Đưa về chờ quy đổi", "Xem lịch sử người phụ trách". Kind `shared` shows the
badge "Máy chung" in the type column. `MachineOwnerDialog`: staff select (active
roster, the suggestion preselected), "Từ ngày" (empty = from the beginning; for a change of owner
it is required and the running period ends the day before: compose the new owner list in
`model/machineModel.js` with pure functions `assignOwner(owners, staffName, from)` and
`changeOwner(owners, staffName, from)`, tested), one primary button "Lưu". Saving calls
`PUT /machines/:pcName` and shows "Đã lưu người phụ trách máy <máy>." only after the response;
errors show the server sentence and keep the dialog open. Default sort: pending first, then by
declarations of 90 days descending. Read-only users and guests see the table without actions.

### 6.2 List of round 1: strip numbers, badges, panel block (R4.1, R5.1; amendment T19)

Everything lands in `src/components/declarations/` on the list round 1 built. **No new table
column**: the transmit machine and the state show as a badge in the existing "Trạng thái" column
and in the tab "Thông tin" of the detail panel. The browser never recomputes states — it reads
`row.operator` (5.5); a row with `operator: null` shows nothing new.

`DeclNumbersStrip.jsx`: two new numbers beside the round-1 ones, wired like the other flags
(`useDeclarationsPageState` keeps them in the URL and in `preserveFilters`): "{n} lệch người làm"
(flag `mismatch`) and "{n} máy chờ quy đổi" (flag `pendingMachine`), each hidden at 0, each a
toggle like the other strip numbers; the second also appears as a link to
`?tab=mst-hq&mstTab=machines` inside the detail panel.

`OperatorStateBadge.jsx` (new, used inside the "Trạng thái" cell of `DeclTable.jsx` after the
round-1 badges):

| State | Badge |
|---|---|
| `mismatch` | "Lệch người làm" (warning token) |
| `pending_machine` | "Máy chờ quy đổi" (warning token) |
| `external` | "XML từ máy ngoài" (muted) |
| `settled_actual` | "Làm hộ" (muted) |
| `auto_split` | "Tự chia" (muted) |
| `shared_only` | "Chỉ có máy chung" (muted) |
| others | none |

Detail panel (`DeclDetailPanel.jsx`), tab "Thông tin": block "Người truyền" under the round-1
fields — the resolved person or machine (`transmitPc` with the owner name when the machine is
mapped, else the machine name alone, else "—"), the source in words ("khai chính thức", "nhập
nháp", "khai tạm" for `official`/`draft`/`provisional`), then the three machines with their times
("Khai chính thức: MRHOC 01/12/2026 17:13 · Khai tạm: MRHOC 15:24 · Nhập nháp: MRHOC (31
trường)"), the line "Tờ nhập từ XML" when `isImportXml`, and for a declaration whose state is
`unassigned` the suggestion "Gợi ý: {người} (máy {máy})" with the button "Gán cho {người}" — one
`POST /bulk` of round 1 assigning that person, then a reload with `preserveFilters: true`.

### 6.3 "Xử lý lệch" dialog (R4.2 to R4.5)

`SettleDialog.jsx` is an action of the bulk bar of round 1 (`DeclBulkBar.jsx`), shown when the
flag `mismatch` is on — "Xử lý lệch cho N tờ đã chọn"; with no selection it applies to every
filtered row. Its content is the wireframe below unchanged.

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
  `total` is 0 or the request fails. Under it the switch "Nhiều người cùng làm: tính theo người
  truyền" (calls `PUT /mst-mode`, reflects `mode`); when `suggestSplit.suggest` and the mode is
  off, the suggestion "MST này có {n} người cùng làm trong 90 ngày qua: {tên}. Bật chia theo
  người truyền?" beside it; when the mode is on, the button "Áp dụng cho tờ khai đã có…" opens a
  small dialog (date range, preview "{n} tờ sẽ đổi người phụ trách · giữ nguyên: {a} đã rà soát,
  {b} đã chốt tay, {c} chưa xác định được người truyền" from `POST /split/preview`, apply through
  `POST /split` with `expectedWillChange`, 409 → xem trước lại). In the list of "Gán MST" a split
  MST shows the badge "Chia theo người truyền".
- Result of a synchronisation (wizard result and the history line of round 1), from `operators`:
  "Người truyền: đã ghi nhận N tờ khai, M máy mới chờ quy đổi, tự chia K tờ theo người truyền."
  (`K` from `operators.split.changed`; the clause is omitted when no split ran).
- Admin tool "Lấy lại thông tin máy" in the menu of the tab "Máy tính": date range, the browser
  calls `/refetch` once per 7-day step, shows "Đang lấy 3/9…", stops at the first failure and
  shows the sentence; summary at the end.

All text lives in `ecusMachinesCopy.js` and `operatorCopy.js`.

## 7. Tests and acceptance

| Level | What |
|---|---|
| Pure rules | tables 3.2 (both tables), 3.3, 3.4, `classifySettlement` and `classifySplit` of 5.2, the owner composition of 6.1: one test per row |
| View parity | `.cutover/check-operator-view-parity.mjs` re-runs the A0 fixture on the test stack inside a rolled-back transaction and compares the view with `operatorState` row by row (the A0 comparison of 2026-12-07, 22/22, is pasted in `progress.md`) |
| Query text | section R7.1 of the requirements, on `ECUS_OPERATOR_QUERY` |
| Bridge | `fetchDeclarationOperators` with a fake pool: one query, inputs `from` and `to`, range of 8 days rejected |
| Server | stores with a fake pool; service: 20-day range → 3 steps, error in step 2 → `failed` set and step 1 kept; `recordRange` calls `applySplitForRange` and survives its failure; routes 200/400/401/403/409/501/502 including `PUT /mst-mode`, `POST /split/preview`, `POST /split` (409 on a stale preview) |
| Frontend | Testing Library on the machines tab (badge and action "Máy chung"), the strip toggles, the badges in "Trạng thái", the panel block, `SettleDialog` in the bulk bar, the MST mode switch and split dialog; URL filter survives reload; handover deep link opens the dialog |
| Real database | `.cutover/accept-ecus-operators-api.mjs`: facts inserted with SQL from the fixture of the two verified declarations; a split MST with two people — after `recordRange` the declarations carry each person with state `auto_split`, a reviewed one unchanged, and switching the mode off stops further changes |
| Browser | `.cutover/accept-ecus-operators-ui.mjs` |
| Real ECUS (only when Lan asks) | `.cutover/check-ecus-operator-query.mjs`: one day, read only, password from the environment variable `ECUS_RO_PW`, prints the facts of two declaration numbers given on the command line; optional: compare MST 2300861878 over 30 days with fact E15 — every declaration resolves to "Đặng Thu Hà" or "Lê Thị Hồng Hạnh" once `HABE` and `MSHANH` are mapped and `MRONE` is shared |

Test data: declaration numbers `999000000021` to `999000000029`, MST `0999000031`, machines
`ZZTEST-PC1` to `ZZTEST-PC5`. The scripts delete their declarations, facts, decisions, machines,
owners and events and print row counts before and after.

## 8. Risks

| Risk | Guard |
|---|---|
| Load on the production ECUS | fixed query, 7-day limit enforced in code, NOLOCK, measured 11.6 s per 7 days; runs once per synchronisation |
| A write reaches ECUS | query text test (R7.1); the new bridge function only calls `request.query` with the constant |
| Wrong person credited | nothing is automatic; settlement previews first; reviewed rows untouched; "Bỏ quyết định" restores |
| Shared machines, people on leave | owner periods by date; state `pending_machine` when no owner on the day; kind `shared` never identifies a person; Lan decides each mismatch |
| Automatic split credits the wrong person | split mode is opt-in per MST and suggested only past the evidence bar (T20); the first apply goes through a preview; decision rows are audited events; `keep`/`actual`/reviewed/hand-edited rows are never touched; "Bỏ quyết định" restores |
| View and pure rules drift apart | parity script in section 7 re-runs the fixture on the test stack; the pure function is the oracle and the view is corrected, never the other way |
| Many foreign machines flood the pending list | XML imports from unmapped machines are `external` at once; bulk "Đánh dấu máy ngoài" for suggestions |
| Synchronisation slower or failing | `recordRange` never throws; adds about 12 s per 7 days of range |
| Re-apply undoes a settlement | class `skippedOperatorDecision` (5.6) with a test |
