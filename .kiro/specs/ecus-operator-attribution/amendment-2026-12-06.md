# Amendment 2026-12-06: run 2 of the declarations upgrade

This spec is now **run 2** of the upgrade of "Tờ khai". Run 1 is
`.kiro/specs/declarations-page-upgrade/` (epic `cng-s4ca`); run 2 starts only after its task D3.
Where this file differs from `requirements.md`, `design.md` or `tasks.md` of this folder, **this
file wins**. Task A0 (below) merges it into those three files before the executing model starts.

## 1. New facts from the real ECUS database (2026-12-06, read only)

| Id | Finding | Evidence |
|---|---|---|
| E15 | An MST worked by two people is separable declaration by declaration. MST 2300861878 (KCC), 180 days, 184 declarations: official, provisional and draft machine are all `MSHANH` on 84 and all `HABE` on 75; 14 have only a draft machine (`HABE` 8, `MSHANH` 6); 7 have provisional `MRONE` with official and draft `HABE`; 2 have only a provisional entry (`HABE`); 1 has official and draft `MSHANH` with provisional `HABE`; 1 other is all `HABE`. | grouped query on `DTOKHAIMD`, `DLogInfo`, `SYSUSER_EDITLOG` |
| E16 | The MST of declaration 108884673110, 180 days, about 170 declarations, machines `MSHUYEN`, `MRLINH`, `MRONE`, `SERVER`, `MSMY`, `QUOCBAO`, `HUYDH`, `VNPC060`: official and draft `MSHUYEN` on 125 (provisional through `MRONE` 108, `SERVER` 10, `MSMY` 7); official and draft `MRLINH` on 12; official `SERVER` or `MRONE` with draft `MRLINH` on 7 and draft `MSHUYEN` on 4; official `MSHUYEN` with draft `MRLINH` on 3; official `MSHUYEN` without a staff draft on 7; `VNPC060` (outside) on 5; `SERVER` only on 1; nothing on 2. | same query for that MST |
| E17 | `MRONE` and `SERVER` are shared machines: they transmit for MSTs that have no licence on a personal machine. 21 days, 1,884 declarations: provisional entry from `MRONE` on 134 (7%), official on 12, draft on 7; all three `MRONE` on 7 (0.4%). | aggregate query |
| E18 | Official and draft machine differ on 45 of 1,393 local declarations that have both (3.2%); 10 of the 45 involve `MRONE`. | same |
| E19 | Declaration 108884673110: 17 fields edited on `MRLINH`, IDA and IDC from `MRLINH`, one reply entry ("Thông tin phản hồi") from `MSTHU`. Reply entries say who received an answer, not who made the declaration: they stay unused. | log of that declaration |
| E20 | Told by Lan: `HABE` is Đặng Thu Hà (also called "Hà bé"); `MSHANH` is Lê Thị Hồng Hạnh ("Hồng Hạnh", "Hạnh"); `MRLINH` is Nguyễn Thế Linh ("Thế Linh"); `MSHUYEN` is Nguyễn Vũ Phương Huyền ("Phương Huyền"); `MRONE` is a shared machine with a full licence. | Lan, 2026-12-06 |
| E21 | Roster members have other names (`team_members.aliases`, spec `team-roster-upgrade`). | migration 020 |

## 2. New and changed decisions

Decided by Lan (2026-12-06):

| Id | Decision |
|---|---|
| L9 | An MST can be worked by several people at the same time (import and export mixed). For such an MST each declaration is credited automatically to the person who really made it; nobody settles them by hand. |
| L10 | A shared machine never identifies a person. When it appears, the other machines of the declaration decide. |
| L11 | The upgrade is delivered in two runs; this spec is the second. |

Decided by the spec author:

| Id | Decision |
|---|---|
| T11 | The actual operator is found by walking official, then draft, then provisional machine, skipping empty names and shared machines; the first machine left decides (section 3). L1 stays true: the official machine wins whenever it is a personal machine. |
| T12 | Machines get a fourth kind `shared` ("Máy chung"). |
| T13 | An MST is in split mode ("Chia theo người truyền") when it has a row in `mst_operator_modes`. Nothing else changes in "Gán MST": the periods stay and name the person credited when the operator is unknown. |
| T14 | In split mode the stored assignee of a declaration is rewritten to the actual operator by the system (decision `auto`, event `operator_auto`), because reports read the stored assignee. It runs at the end of every synchronisation for the declarations whose facts were stored, and on demand for an MST and a date range with a preview. Reviewed declarations and declarations settled `keep` are never changed. A declaration whose staff no longer equals what the automatic decision wrote is left alone (somebody edited it by hand). |
| T15 | The state of a declaration is computed in SQL by the view `declaration_operator_view` (section 4) so the page request of run 1 can filter and count it. The pure function `operatorState` stays the rule and the oracle: a parity test compares both on a fixture. SQL compares names with `lower(btrim())`; the pure function folds accents too. |
| T16 | Migration number 022 (019, 020 and 021 are taken). |
| T17 | `suggestOwner` also matches the other names of a roster member (E21). |
| T18 | Facts are recorded by `recordRange` after every commit that fetched from ECUS: the job of the wizard and each window and backfill commit of the automatic run of run 1 (`ecusAutoSyncService.ts`). A commit with `rawRows` still records nothing. |
| T19 | The list integration targets the list of run 1 (`src/components/declarations/`, `GET /api/v4/declarations/page`), not `src/components/dataImporter/` (deleted by run 1). No new table column: the transmit machine and the state show as a badge in "Trạng thái" and in the tab "Thông tin" of the detail panel. |
| T20 | The split suggestion appears for an MST when, over the last 90 days, at least 10 declarations resolved to a person and two or more people each have at least 20% of them. |

## 3. Rules (replace design 3.1 and 3.2; 3.3 and 3.4 stay with the additions below)

```js
export function resolveOperator({ facts, machines, owners, declaredAt })
// -> { pc, source: 'official' | 'draft' | 'provisional' | 'none',
//      outcome: 'staff' | 'pending' | 'external' | 'shared_only' | 'none', staff }
export function operatorState({ facts, decision, machines, owners, assignee, declaredAt })
// -> { state, actualStaff, transmitPc, transmitSource }
export function splitSuggestion(byStaff, { minTotal = 10, minShare = 0.2 } = {})
// byStaff: [{ staffName, declarations }] -> { suggest: boolean, people: string[] }
```

`decision` is `''`, `'actual'`, `'keep'` or `'auto'`.

`resolveOperator`: candidates in the order official, draft, provisional. A candidate with an
empty name or whose machine kind is `shared` is skipped. The first candidate left decides:

| Kind of that machine | Outcome | `staff` |
|---|---|---|
| `staff` and `ownerOn(owners, pc, declaredAt)` not empty | `staff` | the owner |
| `staff` without an owner that day | `pending` | `''` |
| `pending` or not in the table, the declaration is an XML import and the entry is not local | `external` | `''` |
| `pending` or not in the table, otherwise | `pending` | `''` |
| `external` | `external` | `''` |

"The entry is local": official → `facts.officialLocal`; provisional → `provisionalAt` not empty
and its time not `00:00:00`; draft → always local. No candidate left: `shared_only` when at
least one machine name was not empty, else `none`.

`operatorState`, first matching row wins:

| # | Condition | State | `actualStaff` |
|---|---|---|---|
| 1 | `facts` null or outcome `none` | `no_data` | `''` |
| 2 | `decision === 'actual'` | `settled_actual` | the resolved staff, or `assignee` when none |
| 3 | `decision === 'keep'` | `settled_keep` | the resolved staff or `''` |
| 4 | `decision === 'auto'` | `auto_split` | the resolved staff, or `assignee` when none |
| 5 | outcome `external` | `external` | `''` |
| 6 | outcome `pending` | `pending_machine` | `''` |
| 7 | outcome `shared_only` | `shared_only` | `''` |
| 8 | `assignee` empty | `unassigned` | the staff |
| 9 | `samePerson(staff, assignee)` | `match` | the staff |
| 10 | otherwise | `mismatch` | the staff |

New state `shared_only` ("Chỉ có máy chung"): credited to the assignee, shown muted, not a
mismatch. New state `auto_split` ("Tự chia theo người truyền"): shown muted.

Test table (machines: `HABE`, `MSHANH`, `MRLINH`, `MSHUYEN` staff; `MRONE`, `SERVER` shared;
`VNPC060` external; `NEWPC` pending. Owners: `HABE` → "Đặng Thu Hà", `MSHANH` → "Lê Thị Hồng
Hạnh", `MRLINH` → "Nguyễn Thế Linh", `MSHUYEN` → "Nguyễn Vũ Phương Huyền", always. Date
`2026-11-20`, not XML, entries local, unless said):

| official / draft / provisional | decision | assignee | Expected: source, state, actualStaff |
|---|---|---|---|
| `MSHANH` / `MSHANH` / `MSHANH` | `''` | "Lê Thị Hồng Hạnh" | official, `match`, Hạnh |
| `HABE` / `HABE` / `MRONE` | `''` | "Lê Thị Hồng Hạnh" | official, `mismatch`, "Đặng Thu Hà" |
| `''` / `HABE` / `''` | `''` | "Lê Thị Hồng Hạnh" | draft, `mismatch`, "Đặng Thu Hà" |
| `SERVER` / `MRLINH` / `SERVER` | `''` | "Nguyễn Vũ Phương Huyền" | draft, `mismatch`, "Nguyễn Thế Linh" |
| `MRONE` / `MSHUYEN` / `MRONE` | `''` | "Nguyễn Vũ Phương Huyền" | draft, `match` |
| `MSHUYEN` / `MRLINH` / `MRONE` | `''` | "Nguyễn Vũ Phương Huyền" | official, `match` (official wins over draft) |
| `MRONE` / `''` / `MSHUYEN` | `''` | "Nguyễn Thế Linh" | provisional, `mismatch`, "Nguyễn Vũ Phương Huyền" |
| `SERVER` / `''` / `SERVER` | `''` | "Nguyễn Thế Linh" | none, `shared_only`, `''` |
| `MRONE` / `MRONE` / `MRONE` | `''` | `''` | none, `shared_only`, `''` |
| `NEWPC` / `MRLINH` / `''` | `''` | "Nguyễn Thế Linh" | official, `pending_machine` (a machine waiting to be mapped is not skipped) |
| `VNPC060` / `''` / `VNPC060`, XML, official not local | `''` | "Nguyễn Thế Linh" | official, `external` |
| `NEWPC` / `''` / `NEWPC`, XML, official not local | `''` | "Nguyễn Thế Linh" | official, `external` |
| `HABE` / `HABE` / `HABE` | `auto` | "Đặng Thu Hà" | official, `auto_split`, "Đặng Thu Hà" |
| `HABE` / `HABE` / `HABE` | `keep` | "Lê Thị Hồng Hạnh" | official, `settled_keep`, "Đặng Thu Hà" |
| `HABE` / `''` / `''` | `''` | `''` | official, `unassigned`, "Đặng Thu Hà" |
| all empty | `''` | any | none, `no_data` |

The 16 rows of the old table of design 3.2 stay valid when `MAY001` and `MRHOC` are staff
machines and no machine is shared: keep them as tests too (they use only the official and the
provisional machine; add `draftPc: ''`).

`suggestOwner(pcName, roster)` (replaces the signature of design 3.4): `roster` is a list of
`{ name, aliases: string[] }`. Candidates of a member: the name and each alias. A member matches
when, for one candidate, the last word of its folded form equals `token`, or its folded form
without spaces equals `token`, or (token of 5 or more characters) its folded form without spaces
ends with `token`. Exactly one member matches → that member's name; otherwise `''`. Added rows:

| pcName | roster | Expected |
|---|---|---|
| `HABE` | Đặng Thu Hà (aliases "Hà bé"), Trần Thu Hà | "Đặng Thu Hà" |
| `MSHANH` | Lê Thị Hồng Hạnh (aliases "Hồng Hạnh", "Hạnh") | "Lê Thị Hồng Hạnh" |
| `MRLINH` | Nguyễn Thế Linh, Lê Thị Mai | "Nguyễn Thế Linh" |
| `MSHUYEN` | Nguyễn Vũ Phương Huyền, Nguyễn Thị Huyền | `''` (two match) |
| `MRONE`, `SERVER` | any | `''` (add `SERVER` and `MRONE` to the names never guessed) |

`splitSuggestion`: total = sum of `declarations` of entries with a staff name; `suggest` is true
when total >= `minTotal` and at least two entries have `declarations / total >= minShare`;
`people` = those names by count descending. Table: Hạnh 84 and Hà 99 → true, both; Huyền 150 and
Linh 19 of 169 (11%) → false; Hà 6 and Hạnh 3 → false (total under 10); one person → false.

## 4. Database (replaces design section 2; migration `022_ecus_operators.ts`, version 22)

The four tables of design section 2, with these changes, plus one table and one view:

- `ecus_machines.kind` CHECK is `('staff', 'external', 'shared', 'pending')`.
- `declaration_operator_decisions.decision` CHECK is `('actual', 'keep', 'auto')`.

```sql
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
  SELECT r.*, (SELECT o.staff_name FROM ecus_machine_owners o
               WHERE o.pc_name = r.pc AND r.pc_kind = 'staff'
                 AND (o.effective_from IS NULL OR o.effective_from <= r.declared_at)
                 AND (o.effective_to IS NULL OR o.effective_to >= r.declared_at)
               LIMIT 1) AS owner
  FROM resolved r
)
SELECT id AS declaration_id, pc AS transmit_pc, source AS transmit_source, COALESCE(owner, '') AS actual_staff,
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
FROM owned;
```

Down: drop the view, `mst_operator_modes`, then the four tables. This SQL was written without a
database run: task A0 creates it on the test stack, inserts the fixture of the test table of
section 3 and compares the view with `operatorState` row by row before the executing model uses
it. When they disagree, the pure function is right and the view is corrected.

## 5. Server changes (on top of design section 5)

- `machinePlan`: kind `shared` is valid and, like `external`, drops owners. The machines route
  returns `kind: 'shared'`; a new action "Đánh dấu máy chung".
- Machine suggestion: `suggestOwner` gets the roster with aliases.
- Reading: the page request of run 1 (`postgresDeclarationPageStore.ts`) LEFT JOINs
  `declaration_operator_view` for the rows of the page and fills `operator` with `{ state,
  actualStaff, transmitPc, transmitSource, officialPc, officialAt, provisionalPc, provisionalAt,
  draftPc, draftFields, isImportXml }` (null without facts). New flags `mismatch` and
  `pendingMachine` filter with `EXISTS` on the view; the strip gets `mismatch` and
  `pendingMachine`. The in-memory twin returns `operator: null` and matches nothing for these
  flags. This replaces design 5.5 (the old search filter `operatorState` is not built).
- Split mode, base `/api/v4/ecus-operators`:

  | Route | Who | Body / query | 200 |
  |---|---|---|---|
  | `GET /mst-summary?mst=` | read | | the old answer plus `mode: 'split' | 'assignee'`, `byStaff: [{ staffName, declarations }]`, `suggestSplit: { suggest, people }` |
  | `PUT /mst-mode` | permission of "Gán MST" | `{ mst, mode: 'split' | 'assignee' }` | `{ ok, mode }` (`assignee` deletes the row) |
  | `POST /split/preview` | permission to edit declarations | `{ mst?: string, from?: string, to?: string }` (no MST = every split MST; range at most 366 days) | `{ ok, willChange, skippedReviewed, skippedKeep, skippedManual, skippedUnresolved, sample (at most 200) }` |
  | `POST /split` | same | same + `expectedWillChange` | `{ ok, changed }`; 409 `preview_stale` |

- `splitPlan.ts`: `classifySplit(candidates, { rosterTeams })`, first matching row wins per
  candidate (a declaration of a split MST with facts):

  | # | Condition | Class |
  |---|---|---|
  | 1 | `reviewed` | `skippedReviewed` |
  | 2 | decision `keep` or `actual` | `skippedKeep` |
  | 3 | view state `no_data`, `external`, `pending_machine`, `shared_only` (no resolved staff) | `skippedUnresolved` |
  | 4 | decision `auto` and the current staff differs from `staff_after` of the decision | `skippedManual` |
  | 5 | current staff equals the resolved staff (`samePerson`) | unchanged (not counted) |
  | 6 | otherwise | `willChange`: staff → resolved staff; team → the team of that person on the registration date, or the current team when unknown |

  Applying uses `applySettlement` with the decision `auto` and the event `operator_auto` (same
  payload shape as `operator_decision`).
- `EcusOperatorsService.recordRange` ends with `applySplitForRange(range)` (classify and apply
  for the declarations of split MSTs registered in the range); its numbers are returned as
  `operators.split: { changed }`. A failure there is reported in `operators.failed` and never
  fails the synchronisation.
- Re-apply of "Gán MST" (design 5.6): `operator_decided` is true for decisions `actual` and
  `auto`.
- Settlement (`settlePlan`): a candidate with decision `auto` is treated like one without a
  decision for the choices `actual` and `keep`; `clear` on `auto` restores `staff_before`.

## 6. Browser changes (replace design 6.2, 6.3 host files, 6.4)

- Tab "Máy tính": kind filter and badge "Máy chung"; row action "Đánh dấu máy chung"; the
  counter line reads "17 của nhân viên · 2 máy chung · 86 máy ngoài · 3 chờ quy đổi".
- List of run 1 (`src/components/declarations/`): strip numbers "{n} lệch người làm" and "{n} máy
  chờ quy đổi" (flags `mismatch`, `pendingMachine`; the second also links to
  `?tab=mst-hq&mstTab=machines` from the detail panel); badges in "Trạng thái": "Lệch người làm"
  (warning), "Máy chờ quy đổi" (warning), "XML từ máy ngoài" (muted), "Làm hộ" (muted), "Tự
  chia" (muted), "Chỉ có máy chung" (muted). Detail panel, tab "Thông tin": block "Người truyền"
  with the resolved person or machine, the source in words ("khai chính thức", "nhập nháp",
  "khai tạm"), the three machines with their times, "Tờ nhập từ XML", and for an unassigned
  declaration "Gợi ý: {người} (máy {máy})" with the button "Gán cho {người}" (one `POST /bulk`).
- "Xử lý lệch" (`SettleDialog`) is an action of the bulk bar of run 1, shown when the flag
  `mismatch` is on; its content is design 6.3 unchanged.
- MST panel of "Gán MST": the line of design 6.4, then the switch "Nhiều người cùng làm: tính
  theo người truyền" (`PUT /mst-mode`), the suggestion "MST này có {n} người cùng làm trong 90
  ngày qua: {tên}. Bật chia theo người truyền?" when `suggestSplit.suggest` and the mode is off,
  and, when the mode is on, the button "Áp dụng cho tờ khai đã có…" (date range, preview "{n} tờ
  sẽ đổi người phụ trách · giữ nguyên: {a} đã rà soát, {b} đã chốt tay, {c} chưa xác định được
  người truyền", apply). In the list of "Gán MST" a split MST shows the badge "Chia theo người
  truyền".
- Result of a synchronisation (wizard result and the history): "Người truyền: đã ghi nhận N tờ
  khai, M máy mới chờ quy đổi, tự chia K tờ theo người truyền."

## 7. Task changes

New first task, for the acceptance model of run 1 (it is step 5 of task D3 of run 1):

- **A0 Merge and check.** Merge this amendment into `requirements.md`, `design.md` and
  `tasks.md` of this folder so each reads as one consistent document (new facts E15 to E21,
  decisions L9 to L11 and T11 to T20, sections 3 to 6 above in place of the parts they replace).
  Replace every file name of the old list (`src/components/dataImporter/...`,
  `useDataImporter...`, `ImportListTab.tsx`) and every insertion point with what run 1 really
  built. Create the view of section 4 on the test stack inside a transaction that is rolled
  back, with the fixture of the test table of section 3, and compare it with `operatorState`;
  correct the view until all rows agree and paste the comparison into `progress.md`. Measure the
  page request with the two new flags on the 100,000-row scratch database of run 1: each under
  1,000 ms. Renumber the migration to 022 everywhere. Then delete this file and say so in
  `progress.md`.

Changes to the existing tasks (apply them in A0):

| Task | Change |
|---|---|
| A1 | functions `resolveOperator`, `operatorState`, `splitSuggestion`, `suggestOwner` with aliases; tests: the tables of section 3 here plus the old ones |
| A2 | migration 022 with section 4; "Done when" adds: the view exists and returns one row per declaration |
| B3 | hook also in `ecusAutoSyncService.ts` (T18); reader change replaced by the page store join (section 5) |
| C1 | kind `shared`; aliases in the suggestion |
| C2 | search filter replaced by the page flags; `settlePlan` handles `auto` |
| new C4 | split mode: `splitPlan.ts`, routes `PUT /mst-mode`, `POST /split/preview`, `POST /split`, `mst-summary` additions, `applySplitForRange`; tests: every row of the `classifySplit` table; preview and apply; 409 on a stale preview; `recordRange` calls it and survives its failure |
| D1 | kind "Máy chung" |
| D2 | strip, badges and panel block of section 6 in the list of run 1 |
| D3 | `SettleDialog` in the bulk bar of run 1 |
| D4 | MST panel: mode switch, suggestion, "Áp dụng cho tờ khai đã có…" |
| E1 | fixture adds: a shared machine, a split MST with two people (expected: after `recordRange` the declarations carry each person and state `auto_split`; a reviewed one unchanged; switching the mode off stops further changes) |
| E3 optional real ECUS step | compare MST 2300861878 over 30 days with E15: every declaration resolves to "Đặng Thu Hà" or "Lê Thị Hồng Hạnh" once `HABE` and `MSHANH` are mapped and `MRONE` is shared |

Order after A0: A1, A2, B1, B2, B3, C1, C2, C3, C4, D1, D2, D3, D4, E1, E2, E3.
