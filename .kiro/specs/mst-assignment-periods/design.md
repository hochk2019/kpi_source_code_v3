# Design: MST assignment periods

Read `requirements.md` first. Ids such as R2.1, L3, T5 refer to it. File paths are from the repo
root. Line numbers were read on 2026-11-28 at commit `72b4f77`; if a line moved, find the symbol.

## 1. Shape of the change

```
ECUS sync / Excel wizard
        |  raw rows
        v
buildDeclarationImportPlan  --(new)-->  assignee lookup (periods + team roster)   [R1, R2]
        |  plan (rows now carry staff/team when a period matches)
        v
store.commitImportedDeclarations
        |  after success
        v
(new) register MSTs that have no period  -> mst_assignments, origin = 'import'    [R3]

Tab "Gán MST" (new components)
   GET  /api/v4/mst-assignments/overview      one row per MST + counts            [R7]
   GET  /api/v4/mst-assignments/detail?mst=   periods, gaps, history              [R6, R8]
   POST /api/v4/mst-assignments/batch         existing; now refuses overlaps      [R4, R9]
   POST /api/v4/mst-assignments/discover      register MSTs found in declarations [R3.6]
   POST /api/v4/mst-assignments/reapply/preview , /reapply                        [R5]
```

One pure module holds the rules (section 3). Import, `/resolve`, re-apply, overview and detail
all call it. Nothing else decides who the assignee is.

What does not change: the `mst_rows_v2` shape and the shared-sync read of it; the `/batch`
request and response; team-roster sync (`mstRosterSync.ts`); company-name sync; the declaration
write path except the two places named in section 5.

## 2. Data model: migration 016

New file `server-v4/src/migration/files/016_mst_assignment_periods.ts`, same layout as
`015_mst_assignments_write_path.ts`, registered in `index.ts`. Never edit migrations 001-015.

```sql
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'manual';

CREATE OR REPLACE FUNCTION mst_assignments_reject_overlap()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.tax_code = OLD.tax_code AND NEW.valid_during = OLD.valid_during THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM mst_assignments s WHERE s.id = NEW.id AND s.valid_during = NEW.valid_during
  ) THEN
    RETURN NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM mst_assignments o
    WHERE o.tax_code = NEW.tax_code AND o.id <> NEW.id AND o.valid_during && NEW.valid_during
  ) THEN
    RAISE EXCEPTION 'mst_period_overlap %', NEW.tax_code USING ERRCODE = '23P01';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_mst_assignments_no_overlap ON mst_assignments;
CREATE CONSTRAINT TRIGGER trg_mst_assignments_no_overlap
  AFTER INSERT OR UPDATE OF tax_code, valid_during ON mst_assignments
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION mst_assignments_reject_overlap();
```

`down`:

```sql
DROP TRIGGER IF EXISTS trg_mst_assignments_no_overlap ON mst_assignments;
DROP FUNCTION IF EXISTS mst_assignments_reject_overlap();
```

(`down` keeps the column, like 015.)

Why this form:

- No extension is needed (`btree_gist` is not installed on the test stack and the runtime user
  may not create extensions).
- Deferred to commit: a handover updates the old period and inserts the new one in one
  transaction; the check runs once both are written.
- The first `IF` lets an update that does not move the period through, so persons of a period
  inside an old overlap can still be edited (R4.4), and `UPDATE_ROWS_SQL` (which always lists
  `valid_during`) does not trip on unchanged dates.
- The second `IF` ignores a row version that was replaced or deleted later in the same
  transaction.
- Every writer already takes `pg_advisory_xact_lock(hashtext('mst_assignments'))`
  (`LOCK_MST_ASSIGNMENTS_SQL`), so two saves cannot interleave.
- Existing rows are not checked by the migration (R4.4).

`origin` values: `manual` (default, every existing row), `import` (created by R3).

## 3. Rules (pure functions)

New file `server-v4/src/modules/mst-assignments/mstPeriodRules.ts`. No database, no clock: `today`
is a parameter. It imports `normalizePersonName` from `mstAssignmentChanges.ts`.

```ts
export type Period = {
  mst: string;
  effective_from: string;   // 'yyyy-mm-dd' or '' (from the beginning)
  effective_to: string;     // 'yyyy-mm-dd' or '' (still running)
  person_import: string;
  person_export: string;
  team: string;
};
export type RosterMember = { full_name: string; team_name: string };
export type AssigneeReason = 'ok' | 'unknown_mst' | 'no_date' | 'no_period' | 'no_person';
export type Assignee = { staff: string; team: string; reason: AssigneeReason };
export type MstState = 'conflict' | 'pending' | 'expired' | 'partial' | 'assigned';

export function containsDate(period: Period, isoDate: string): boolean;
export function periodsOverlap(a: Period, b: Period): boolean;
export function findOverlappingPairs(periods: readonly Period[]): Array<[Period, Period]>;
/** `periods` are the periods of ONE MST. */
export function resolveAssignee(
  periods: readonly Period[],
  roster: readonly RosterMember[],
  input: { declaredAt: string; isExport: boolean },
): Assignee;
export function summarizeTaxCode(
  periods: readonly Period[],
  today: string,
): { state: MstState; missing: 'import' | 'export' | null; current: Period | null; latest: Period | null };
export function dayBefore(isoDate: string): string;
export function dayAfter(isoDate: string): string;
```

Dates are compared as strings. Lower bound of a period: `effective_from || '0000-00-00'`; upper
bound: `effective_to || '9999-12-31'`. `containsDate`: `lower <= d && d <= upper`.
`periodsOverlap`: `a.lower <= b.upper && b.lower <= a.upper`. `declaredAt` is cut to its first 10
characters; if that is not `yyyy-mm-dd` the reason is `no_date`. `dayBefore` and `dayAfter` use
`Date.UTC` (never local time): `dayBefore('2026-03-01') === '2026-02-28'`.

### 3.1 `resolveAssignee` cases (R1)

Fixture: P1 = `2026-01-01 .. 2026-06-30`, import "Nguyễn Thị Hương", export "Trần Văn Minh",
team "Tổ 1". P2 = `2026-07-15 .. ''`, import "Lê Thị Mai", export `''`, team "Tổ 2". Roster:
Hương in "Tổ 1", Minh in "Tổ 3", Mai in "Tổ 2".

| # | Periods | declaredAt | isExport | staff | team | reason |
|---|---|---|---|---|---|---|
| 1 | P1, P2 | 2026-01-01 | false | Nguyễn Thị Hương | Tổ 1 | ok |
| 2 | P1, P2 | 2026-06-30 | false | Nguyễn Thị Hương | Tổ 1 | ok |
| 3 | P1, P2 | 2026-03-10 | true | Trần Văn Minh | Tổ 3 | ok (team from the roster, not from the period) |
| 4 | P1, P2 | 2026-07-01 | false | `''` | `''` | no_period (gap) |
| 5 | P1, P2 | 2025-12-31 | false | `''` | `''` | no_period (before the first) |
| 6 | P1, P2 | 2026-07-15 | false | Lê Thị Mai | Tổ 2 | ok |
| 7 | P1, P2 | 2031-01-01 | false | Lê Thị Mai | Tổ 2 | ok (open end) |
| 8 | P1, P2 | 2026-08-01 | true | `''` | `''` | no_person |
| 9 | P1, P2 | `''` | false | `''` | `''` | no_date |
| 10 | P1, P2 | 2026-03-10T08:00:00.000Z | false | Nguyễn Thị Hương | Tổ 1 | ok |
| 11 | none | 2026-03-10 | false | `''` | `''` | unknown_mst |
| 12 | `'' .. ''`, import "Đỗ Thị Lan", export "Vũ Đức Thắng", team "Tổ 3" | 2019-05-05 | true | Vũ Đức Thắng | Tổ 3 (not in roster: period team) | ok |
| 13 | P1 and P3 = `2026-05-01 .. ''` import "Phạm Quốc Bảo" team "Tổ 2" | 2026-06-01 | false | Phạm Quốc Bảo | Tổ 2 | ok (latest start wins, R1.4) |
| 14 | P1, roster holds "nguyen thi huong" in "Tổ 9" | 2026-02-02 | false | Nguyễn Thị Hương | Tổ 9 | ok (names matched with `normalizePersonName`) |

The staff name returned is the name stored on the period, never the roster spelling.

### 3.2 `summarizeTaxCode` cases (R7.3), today = 2026-11-28

First matching rule wins: conflict, pending, expired, partial, assigned.

| # | Periods | state | missing | current |
|---|---|---|---|---|
| 1 | P1 and P3 of case 13 | conflict | null | P3 |
| 2 | `'' .. ''` no persons | pending | null | that period |
| 3 | none | pending | null | null |
| 4 | P1 only | expired | null | null (`latest` = P1) |
| 5 | P1, P2 | partial | export | P2 |
| 6 | `2026-01-01 .. ''` import and export set | assigned | null | that period |
| 7 | `2026-12-01 .. ''` both persons (starts in the future) and nothing before | expired | null | null |

`latest` is the period with the greatest lower bound, or null when there is none.

### 3.3 Composing changes in the browser (R4.3, R9)

New file `src/components/mst-periods/model/periodChanges.js` (pure). It builds the `changes`
array of `POST /batch`. A change that touches a stored period carries `key` and `expected` taken
from the row exactly as the server returned it (all 8 fields), so the server's stale check works.

```js
export function dayBefore(isoDate) {}
export function buildHandoverChanges(periods, input) {}  // input: { mst, company, from, person_import, person_export, team }
export function buildEditChange(period, next) {}         // next: the 8 fields after the edit
export function buildEndChange(period, endDate) {}
export function buildDeleteChange(period) {}
```

Each returns `{ ok: true, changes }` or `{ ok: false, reason, message }` (Vietnamese message).
`status` of a written row is always `''` (the server fills it, `defaultStatus`).

`buildHandoverChanges`, with F = `input.from` ('' means "từ đầu"):

| # | Stored periods of the MST | F | Result |
|---|---|---|---|
| H1 | none | any | create `F .. ''` |
| H2 | running period P, `P.from < F` (or `P.from` empty), F not empty | F | update P: `effective_to = dayBefore(F)`; create `F .. ''` |
| H3 | P with `P.from === F` and no persons (pending) | F (also `''`) | update P in place: persons, team |
| H4 | P with `P.from === F` and a person | F | refuse `same_start`: "Giai đoạn hiện tại cũng bắt đầu ngày {F}. Muốn đổi người của cả giai đoạn, dùng Sửa giai đoạn." |
| H5 | any period with `from > F` | F | refuse `later_period_exists`: "Đã có giai đoạn bắt đầu ngày {from}, sau ngày chuyển giao. Sửa hoặc xóa giai đoạn đó trước." |
| H6 | only ended periods, all end before F | F | create `F .. ''` |
| H7 | ended period P with `P.from < F <= P.to`, nothing later | F | update P: `effective_to = dayBefore(F)`; create `F .. ''` |
| H8 | at least one period, none matching H3 | `''` | refuse `from_required`: "Chọn ngày bắt đầu áp dụng." |
| H9 | any | any, both persons empty | refuse `no_person`: "Chọn ít nhất một người phụ trách." |

`buildEndChange`: refuse when `endDate < period.effective_from` ("Ngày kết thúc phải từ ngày bắt
đầu trở đi."). `buildEditChange`: refuse when `next.effective_to` is set and earlier than
`next.effective_from`. Overlap with neighbours is checked by the server (section 4.1); the dialog
shows the server message.

## 4. Server API

All under `/api/v4/mst-assignments`, module `server-v4/src/modules/mst-assignments/`. Errors use
the existing envelope `{ ok: false, error: { code, message, details? } }` through
`MstAssignmentsHttpError`. Success responses go through `handleSuccess` like the existing routes.

Read access for the new GET routes (R12, T1): a session, or a public-viewer request. Register
them as `router.get(path, allowPublicViewer, handler)` (import from `../auth/publicViewer.js`) and
in the service accept `actor !== null || isPublicViewerRequest(req)`; otherwise 401
`auth_required`. Follow `declarationsRoutes.ts:199-214` and the controller methods they call.
Write routes use the existing `requireManage`.

### 4.1 `POST /batch` refuses overlaps (R4.1)

In `planChanges` (`mstAssignmentChanges.ts`), after the plan is built:

1. Result set per MST = stored rows that are neither deleted nor updated, plus the new rows of
   updates, plus inserts.
2. Touched rows = inserts, plus updates where `makeRowKey(before) !== makeRowKey(row)`.
3. If a touched row overlaps (`periodsOverlap`) any other row of the result set with the same
   MST: throw 409 `mst_period_overlap`, message
   `MST {mst}: giai đoạn {a} chồng ngày với giai đoạn {b}. Sửa ngày hoặc kết thúc giai đoạn kia trước.`
   where a range is written `dd/mm/yyyy–dd/mm/yyyy`, with `từ đầu` and `nay` for empty ends;
   `details` like the other row errors.

In `PostgresMstAssignmentsStore.applyChanges`, next to the existing `23505` mapping, map
`23P01` to 409 `mst_period_overlap` with the message "Giai đoạn chồng ngày với giai đoạn khác
của cùng MST. Tải lại trang và thử lại."

Existing behaviour that must stay: 404 `mst_row_not_found`, 409 `mst_row_stale`, 409
`mst_row_conflict`, the order delete, insert, update, history events.

### 4.2 `GET /resolve?mst=&date=&direction=`

`direction` is `import` (default) or `export`. Response keeps `assignment` (the period containing
the date, or null) and adds `assignee: { staff, team, reason }`. Implemented with
`resolveAssignee`; the ranking code in `MstAssignmentsRepository.resolveAssignment` is deleted.

### 4.3 `GET /history?mst=`

With `mst`: read with `WHERE tax_code = $1 ORDER BY occurred_at DESC, id DESC LIMIT $2` (index
`idx_mst_assignment_events_tax_code` exists). New optional reader method
`readHistoryEntriesForTaxCode(taxCode, limit)` in `MstAssignmentAsyncReader`, implemented in
`postgresMstAssignmentAsyncReader.ts` with the same row mapping as `readHistoryEntries`. Without
`mst`: unchanged.

### 4.4 `GET /overview` (R7)

```json
{
  "items": [
    {
      "mst": "0101234567",
      "company": "Công ty Playwright",
      "state": "assigned",
      "missing": null,
      "current": { "effective_from": "2026-01-01", "effective_to": "", "person_import": "Nguyễn Thị Hương", "person_export": "Trần Văn Minh", "team": "Tổ 1" },
      "latest":  { "effective_from": "2026-01-01", "effective_to": "", "person_import": "Nguyễn Thị Hương", "person_export": "Trần Văn Minh", "team": "Tổ 1" },
      "periodCount": 1,
      "origin": "manual",
      "lastChangedAt": "2026-11-20T08:00:00.000Z",
      "lastChangedBy": "admin",
      "agency": { "agents": ["Đại lý A"], "company": "Công ty Playwright" },
      "declarations": { "total": 12, "unassigned": 0, "firstDate": "2026-01-05", "lastDate": "2026-11-20" }
    }
  ],
  "counts": { "total": 69, "assigned": 69, "partial": 0, "pending": 0, "expired": 0, "conflict": 0 },
  "unassignedDeclarations": 24,
  "unknownTaxCodes": 24,
  "today": "2026-11-28"
}
```

- `company`: the company of `latest`. `origin`: the origin of the period created first.
- `agency` (R7.8, L5): null when the MST has no row in `tax_code_agency_bindings`; otherwise
  `agents` in binding order and the binding `company`. One `LEFT JOIN` added to the periods
  query below plus one grouped read of `tax_code_agency_binding_agents` for the page's MSTs —
  never a query per MST. The company of the binding does not override `company` of the period;
  the list shows the period's company.
- `current` and `latest` are null as in `summarizeTaxCode`. Items sorted by `mst`.
- `lastChangedAt`, `lastChangedBy`: the newest event of the MST, or null.
- `unassignedDeclarations`: declarations (not deleted) with an empty staff, whole table.
- `unknownTaxCodes`: distinct non-empty MSTs of declarations (not deleted) that have no period.
- `today`: server local date, `yyyy-mm-dd`; the service takes a `now` function so tests fix it.

Three queries, no query per MST:

```sql
-- periods (existing MST_ROW_PROJECTION_SQL plus two columns)
SELECT ..., ma.origin AS origin, ma.created_at::text AS created_at FROM mst_assignments ma ...

-- declaration numbers per MST
SELECT d.tax_code AS mst, count(*)::int AS total,
       count(*) FILTER (WHERE COALESCE(d.staff_name_snapshot, '') = '')::int AS unassigned,
       min(d.declared_at)::text AS first_date, max(d.declared_at)::text AS last_date
FROM declarations d
WHERE d.deleted_at IS NULL AND d.tax_code <> ''
GROUP BY d.tax_code;

-- newest event per MST
SELECT DISTINCT ON (tax_code) tax_code AS mst, occurred_at::text AS occurred_at, actor_username
FROM mst_assignment_events
ORDER BY tax_code, occurred_at DESC, id DESC;
```

New file `postgresMstPeriodsReader.ts` (class `PostgresMstPeriodsReader`, constructor takes the
pool) holds these and the queries of 4.5. It is created in
`server-v4/src/persistence/runtimePersistence.ts` in the PostgreSQL branch only (next to
`new PostgresMstAssignmentsStore(pool)`), exposed as `persistence.mstPeriodsReader`, and passed to
`buildMstAssignmentsRouter` as a new last optional parameter. Absent (SQLite mode): the new routes
answer 501 `not_supported`, "Chức năng này cần cơ sở dữ liệu PostgreSQL." (T8).

### 4.5 `GET /detail?mst=` (R6, R8)

```json
{
  "mst": "0101234567",
  "company": "…",
  "state": "partial",
  "missing": "export",
  "periods": [
    { "mst": "0101234567", "company": "…", "person_import": "…", "person_export": "", "team": "…",
      "effective_from": "2026-07-15", "effective_to": "", "status": "…", "origin": "manual",
      "declarations": { "total": 4, "unassigned": 1, "mismatch": 0 } }
  ],
  "gaps": [ { "from": "2026-07-01", "to": "2026-07-14", "declarations": 3 } ],
  "agency": { "agents": ["Đại lý A"], "company": "…" },
  "suggested": { "agency": "ĐẠI LÝ A ", "company": "Công ty Playwright" },
  "history": [ { "id": "…", "mst": "…", "field": "person_import", "from": "", "to": "…", "actor": "admin", "timestamp": "…", "type": "update", "rowKey": "…" } ]
}
```

- `agency` (R8.6, L5): null without a binding; same shape as in `/overview`.
- `suggested` (T11): the most frequent non-empty agency name and company name across the MST's
  declarations (not deleted), trimmed; null fields when none. Suggestions only — the user
  confirms or edits them in the dialog; nothing is written automatically.

- `periods`: newest start first. The 8 row fields are exactly what `MST_ROW_PROJECTION_SQL`
  returns (the browser sends them back as `expected`). 404 `mst_not_found` when the MST has no
  period.
- Declarations of the MST are read once
  (`SELECT declared_at::text, is_export, COALESCE(staff_name_snapshot,'') AS staff FROM declarations WHERE deleted_at IS NULL AND tax_code = $1`)
  and counted in JavaScript. `total`: date inside the period. `unassigned`: of those, empty staff.
  `mismatch`: of those, staff not empty, `resolveAssignee` gives a non-empty staff, and the two
  differ under `normalizePersonName`.
- `gaps`: ranges not covered by any period that hold at least one declaration: before the first
  period (`from` = `''`), between two periods, after the last ended period (`to` = `''`).
  `declarations` = count inside the range.
- `history`: section 4.3, limit 200. Entries have the shape of `mst_history_v1`.

### 4.6 `POST /discover` (R3.6)

Body `{ "dryRun": true | false }` (default false). Needs `requireManage`.
Response `{ "found": 24, "added": 24, "skippedInvalid": 1, "dryRun": false, "rows": [...] }`.

- `found`: distinct MSTs of declarations (not deleted) without any period and valid by T4.
- `skippedInvalid`: distinct MSTs without any period that are not valid by T4.
- Dry run: `added` is 0 and `rows` is absent. Otherwise the MSTs are registered (section 5.2,
  source `scan`) and `rows` is the full list after the write (the browser replaces its cache).
- Company name: the name on the newest declaration of that MST.

### 4.7 Re-apply (R5)

`POST /reapply/preview`, body `{ "msts": ["…"], "from": "yyyy-mm-dd"?, "to": "yyyy-mm-dd"? }`,
1 to 500 MSTs. Any reader (section 4 access rule).
`POST /reapply`, same body plus `"expectedWillChange": number`. Needs `requireManage`.

```json
{ "total": 40, "willChange": 6, "unchanged": 30, "skippedNoAssignee": 2, "skippedReviewed": 1, "skippedManual": 1,
  "samples": [ { "so_tk": "10512345678", "date": "2026-07-20", "isExport": false,
                 "currentStaff": "Nguyễn Thị Hương", "nextStaff": "Lê Thị Mai",
                 "currentTeam": "Tổ 1", "nextTeam": "Tổ 2" } ] }
```

Candidates:

```sql
SELECT d.id::text AS id, d.declaration_no, d.branch_code, d.tax_code, d.declared_at::text AS declared_at,
       d.is_export, COALESCE(d.staff_name_snapshot, '') AS staff, COALESCE(d.team_name_snapshot, '') AS team,
       d.reviewed,
       EXISTS (
         SELECT 1 FROM declaration_events e
         WHERE e.declaration_id = d.id::text AND e.event_type = 'manual_patch'
           AND e.payload -> 'changes' @> '[{"field":"nhan_vien"}]'::jsonb
       ) AS staff_edited_by_hand
FROM declarations d
WHERE d.deleted_at IS NULL AND d.tax_code = ANY($1::text[])
  AND ($2::date IS NULL OR d.declared_at >= $2::date)
  AND ($3::date IS NULL OR d.declared_at <= $3::date)
ORDER BY d.tax_code, d.declared_at, d.declaration_no;
```

(The single-row edit writes `manual_patch` with `payload.changes[].field = 'nhan_vien'`:
`postgresDeclarationsStore.ts:178-222`, `declarationsStore.ts` `resolveHistoryField`.)

Each candidate falls in the first class that matches (pure function `classifyReapply`, new file
`mstReapplyPlan.ts`):

1. `unchanged`: `resolveAssignee` staff equals the stored staff under `normalizePersonName`
   (both empty counts as equal).
2. `skippedNoAssignee`: `resolveAssignee` staff is empty (T2).
3. `skippedReviewed`: `reviewed` is true.
4. `skippedManual`: `staff_edited_by_hand` is true.
5. `willChange`.

`samples`: the first 50 of `willChange`.

`POST /reapply` runs in one transaction (`withPgTransaction`), takes `LOCK_MST_ASSIGNMENTS_SQL`,
reads periods, roster and candidates inside it, classifies again, and:

- if the number of `willChange` differs from `expectedWillChange`: 409 `reapply_stale`, "Dữ liệu
  đã thay đổi từ lúc xem trước. Xem lại rồi áp dụng."
- else updates and writes one event per declaration:

```sql
UPDATE declarations d SET staff_name_snapshot = u.staff, team_name_snapshot = u.team
FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, staff, team)
WHERE d.id::text = u.id AND d.deleted_at IS NULL AND d.reviewed = FALSE;

INSERT INTO declaration_events (declaration_id, event_type, payload, actor_username, occurred_at)
SELECT u.id, 'mst_reapply', u.payload::jsonb, $3, $4::timestamptz
FROM unnest($1::text[], $2::text[]) AS u(id, payload);
```

Event payload: `{ "key": "<declaration_no>_<branch_code>", "source": "mst_reapply", "mst": "…",
"changes": [ { "field": "nhan_vien", "before": "…", "after": "…" }, { "field": "team", "before":
"…", "after": "…" } ] }` (the `team` change only when it differs). The key format is the one of
`mapImportedDeclaration` (`declarationsImportService.ts`, `const key = ...`). An event that is not
a deletion is shown in the declaration history as an update (`normalizeEventRow`,
`postgresDeclarationsStore.ts`), so R5.4 needs no interface work.

Response of `/reapply`: `{ "changed": 6 }`. New file `postgresMstReapplyStore.ts` holds the SQL;
it is created in `runtimePersistence.ts` like the reader of 4.4.

## 5. Import integration

### 5.1 Assignee lookup in the plan (R2)

`server-v4/src/modules/declarations/declarationsImportPlan.ts`:

```ts
export type ImportAssigneeLookup = {
  load(): Promise<{
    resolve(input: { mst: string; declaredAt: string; isExport: boolean }): Assignee;
    isKnown(mst: string): boolean;
  }>;
};
```

- `DeclarationImportPlanDeps` gets `assignees?: ImportAssigneeLookup`.
- `ImportPayload` (in `declarationsImportService.ts`) gets `autoAssignStaff?: boolean`.
- In `buildDeclarationImportPlan`: when `deps.assignees` exists and
  `payload.autoAssignStaff !== false`, call `load()` once before the loop. In the loop, right
  after the block that collects `rowWarnings` and before `workingByKey.get(mapped.key)`:

```ts
if (lookup && !normalizeStr(mapped.nhan_vien)) {
  const hit = lookup.resolve({ mst: String(mapped.mst ?? ''), declaredAt: String(mapped.date ?? ''), isExport: mapped.is_export === true });
  if (hit.staff) {
    mapped.nhan_vien = hit.staff;
    mapped.staff_name_snapshot = hit.staff;
    if (!normalizeStr(mapped.team)) {
      mapped.team = hit.team;
      mapped.team_name_snapshot = hit.team;
    }
  }
}
```

  The existing merge (`mergeDeclarationRows`, `fillIfBlank` on `nhan_vien` and `team`) then gives
  R2.3 for free: a stored declaration only gets the staff when its own is empty.
- `ImportPlan` gets `assignment: { unassigned: number; newTaxCodes: string[] }`:
  `unassigned` = preview rows whose final `nhan_vien` is empty; `newTaxCodes` = distinct MSTs of
  mapped rows (not invalid, not filtered) that are valid by T4 and for which `isKnown` is false.
  Without a lookup: `{ unassigned: <same count>, newTaxCodes: [] }`.
- The lookup is built in `declarationsRoutes.ts` from two new optional entries of the `options`
  parameter of `buildDeclarationsRouter`: `mstAssignmentsReader` and `teamsReader`.
  `build-v4-app.ts:302-311` passes `persistence.mstAssignmentsReader` and
  `persistence.teamsReader`. `load()` reads `readMstAssignmentRows()` (sanitised with the existing
  `MstAssignmentsRepository.listAssignments`), groups by MST, reads the roster (see how
  `TeamsRepository.listRoster()` is built from `teamsReader`), flattens it to `RosterMember[]`
  (active members only), and returns closures over `resolveAssignee`. A failure of `load()`
  is not swallowed: the preview or commit fails with the normal 500 (assigning silently wrong is
  worse than failing).
- `toImportPreviewPayload` (`declarationsImportPreviewPayload.ts`) adds to `summary`:
  `unassigned` and `newTaxCodes` (a count), and to the payload `newTaxCodeSamples` (first 50).
- File import: `fileImportPreviewBodySchema` and `fileImportCommitBodySchema` in `declarationsFileImportService.ts`
  accept `autoAssignStaff: z.boolean().optional()`; both calls of `buildImportPlan` pass it.
  The preview hash is computed from the raw rows and does not change.

Validity by T4 lives in one exported function `isRegistrableTaxCode(mst)` in `mstPeriodRules.ts`:
digits only, length 10 or 13, not `9999999999998`.

### 5.2 Registering new MSTs after commit (R3)

`MstAssignmentsStore` (`mstAssignmentsStore.ts`) gets:

```ts
registerDiscoveredTaxCodes(input: {
  items: Array<{ mst: string; company: string }>;
  actor: string;
  source: 'ecus' | 'file' | 'scan';
  now: string;
}): Promise<{ added: string[]; rows: MstRow[] }>;
```

`createUnsupportedMstAssignmentsStore` throws the same 501 as its other methods.
`PostgresMstAssignmentsStore`, one transaction, lock first:

```sql
INSERT INTO mst_assignments (id, tax_code, company_name, person_import_name, person_export_name, team_name,
                             valid_during, status, origin, created_by_username, updated_by_username)
SELECT u.id, u.tax_code, u.company, '', '', '', daterange(NULL, NULL), 'Chưa gán nhân viên', 'import', $4, $4
FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, tax_code, company)
WHERE NOT EXISTS (SELECT 1 FROM mst_assignments m WHERE m.tax_code = u.tax_code)
RETURNING id, tax_code;
```

Items are de-duplicated by MST and filtered with `isRegistrableTaxCode` before the query. One
history event per returned row through `insertMstEvents`: `eventType: 'create'`, payload
`{ field: 'origin', from: '', to: 'import:ecus' | 'import:file' | 'scan', rowKey, mst }`.
`rows` = `readAllMstRows(client)`.

Callers:

- `DeclarationsImportService.commitEcusImport` and `DeclarationsFileImportService.commitFileImport`,
  right after `store.commitImportedDeclarations(...)` resolves. Items = distinct `(mst, company)`
  of `plan.commitEntries[].nextRecord` (`mst`, `cong_ty`). Wrapped in `try/catch`: on error log
  with `console.warn('[mst-register]', error)` and continue (R3.3).
- The dependency is a small port, passed like the lookup of 5.1:

```ts
export type MstDiscoveryPort = {
  register(items: Array<{ mst: string; company: string }>, actor: string, source: 'ecus' | 'file'): Promise<number>;
};
```

  Built in `declarationsRoutes.ts` from a new optional `options.mstAssignmentsStore`
  (`persistence.mstAssignmentsStore`). Absent: nothing is registered.
- The commit responses (`DeclarationsImportCommitResponse` and the file commit result) get
  `mstRegistration: { added: number; failed: boolean }`. A scheduled ECUS sync goes through
  `commitEcusImport`, so it registers too; its actor is the one already used there.

### 5.3 Wizard (R2.4, R2.5, R3.5)

- `src/components/importWorkspace/importWizard/useImportWizardEffects.ts` lines 59 and 93 call
  `mapSheetRows(..., { autoAssignStaff: ... })`: pass `false` always. The option value goes in the
  body of the file preview and file commit requests instead (`previewFile` and `commitFile` in
  `src/components/importWorkspace/importWorkspaceApi.ts`).
- `importWizardReducer.ts:124` re-maps the sheet when the checkbox changes; it must now ask for a
  new server preview instead (the preview depends on the option). Keep the state machine: reuse
  the transition that already re-runs the preview after a re-map.
- `ImportPreviewSummary.tsx`: two more numbers, shown only when greater than 0: "Chưa có người
  phụ trách" (`summary.unassigned`) and "MST mới" (`summary.newTaxCodes`). Copy goes in
  `importWorkspaceCopy.review.ts`.
- `ImportResultPanel.tsx`: when `mstRegistration.added > 0`, the line "Đã thêm {n} MST mới vào
  danh sách chờ gán" and a link "Mở danh sách chờ gán" to `?tab=mst-hq&mstTab=mst&state=pending`.
  When `mstRegistration.failed`: "Chưa thêm được MST mới vào danh sách gán. Vào Gán MST, mở Công
  cụ, chọn Quét MST từ tờ khai."
- `getMSTFor` in `src/lib/mstAssignments.js` follows R1: the period containing the date, latest
  start when several, else null; no date gives null. Its only caller is `src/lib/importer.js:431`.

## 6. Interface

Before any interface code: read `.devin/skills/kpi-ui-craft/SKILL.md` and open `mockup.html` of
this folder in a browser (it is the picture of R7 to R9; the code is not to be copied).

### 6.1 Files

New folder `src/components/mst-periods/`:

| File | Role |
|---|---|
| `model/periodChanges.js` | section 3.3 |
| `model/periodDisplay.js` | state label and tone, range text ("01/01/2026 → nay", "Từ đầu → 30/06/2026"), filters, sort |
| `model/urlState.js` | read and write of the query params of 6.3 |
| `mstPeriodsApi.js` | `getOverview`, `getDetail`, `discover`, `previewReapply`, `applyReapply` on `requestV4Json` |
| `useMstOverview.js` | loads the overview, exposes `reload`, loading and error |
| `MstPeriodsTab.jsx` | the tab: strip, toolbar, table, footer, panel, dialogs |
| `MstNumbersStrip.jsx`, `MstToolbar.jsx`, `MstTable.jsx` | R7 |
| `MstDetailPanel.jsx`, `PeriodTimeline.jsx`, `MstHistoryList.jsx` | R8 |
| `dialogs/AssignDialog.jsx` | unified dialog (L5): "Thêm MST", "Gán cho MST", "Chuyển giao" (one form, three modes); the first two modes carry the agency + company part (T10, T11), handover mode is persons-only |
| `dialogs/assignSave.js` | sequential write of the unified dialog (T10): agency binding first, then periods; collects both outcomes for the dialog |
| `dialogs/EditPeriodDialog.jsx`, `dialogs/EndPeriodDialog.jsx` | R9.4 |
| `dialogs/ReapplyDialog.jsx` | R5 |
| `dialogs/ImportListDialog.jsx` | R10.1 |
| `mstPeriodsCopy.js` | every Vietnamese string of the tab |

Reused as they are: `@/components/shared/StaffCombobox.tsx` (person picker, roster only; the
12-line wrapper `mst-assignment/shared/MstAssignmentStaffCombobox.jsx` shows how it is called),
`getTeamRoster` (see `useMSTAssignmentBootstrapWorkspace.js`), `model/importSheet.js`,
`model/exportDataset.js` and `table/PageSizeControl.jsx` of `src/components/mst-assignment/`,
`@/components/ui/dialog.tsx`,
`popover.tsx`, `dropdown-menu.tsx`, `checkbox.tsx`, `@/shared/toast` with `{ prefix: false }`,
`useAppDialog` for confirmations, `SearchField` of `shellPrimitives.tsx`.

The panel is a Radix dialog from `@/components/ui/dialog.tsx` positioned on the right (width
480px, full height, full width below 1024px), entering with `transform` and `opacity` only
(UI skill section 7). No new primitive, no new dependency.

### 6.2 Saving (R9.5)

`src/lib/mstAssignments.js`: export the existing inner function `sendChanges` from the store
object as `applyMstChanges(changes, { source, detail })`, and from `src/lib/storeRuntime.js` and
`src/lib/store.js` like `upsertMSTRows`. It already posts to `/batch`, replaces the `mst_rows_v2`
cache with the returned rows after a 2xx, and reloads the history key. Every dialog calls it, then
`reload()` of the overview and, when the panel is open, of the detail. Server row errors
(`mst_row_stale`, `mst_row_conflict`, `mst_row_not_found`, `mst_period_overlap`) are shown inside
the dialog with the server message; the dialog stays open with the typed values and the data
behind it is reloaded. Other errors: toast with the message of `V4WriteError`.

After a successful save that changed persons or dates, the tab calls `previewReapply` for the
MSTs of the save; when `willChange > 0` it opens `ReapplyDialog` (R5.1).

Unified assign dialog saving (T10, in `dialogs/assignSave.js`): when the agency field is filled,
save the agency binding first through the existing hq-agencies write path (find it in
`src/components/hq-agency-manager/hqAgencyManagerModel.js` and reuse the same API function — do
not write a second client). Then compose and send the period changes through `applyMstChanges`.
The dialog reports each part: both saved → success toast and close; persons saved but agency
failed → persons stay saved, the agency error shows inline with a "Thử lại phần đại lý" button;
agency saved but periods refused (overlap, stale) → the periods error shows inline, the dialog
reloads the detail and recomposes, no duplicate agency write happens because the save is
idempotent. An empty agency field skips the agency write entirely.

### 6.3 URL (R7.5)

| Param | Values | Default (omitted from the URL) |
|---|---|---|
| `mstTab` | `mst`, `hq` | `mst` |
| `q` | search text | empty |
| `state` | `pending`, `partial`, `expired`, `conflict`, `assigned` | all |
| `staff` | person name | all |
| `team` | team name | all |
| `origin` | `import`, `manual` | all |
| `changed` | `7`, `30` | all |
| `page` | number from 1 | 1 |
| `mst` | an MST: the panel is open | closed |

Written with `history.replaceState` (same technique as
`src/components/importWorkspace/useImportWorkspaceTab.ts`); a valid value is never rewritten
while permissions load (the lesson of commit `fa63b2f`). `MstHqContainer.tsx` reads `mstTab`,
drops the "Lịch sử" tab, and labels the tabs "Gán MST" and "Đại lý HQ".

### 6.4 Copy (all in `mstPeriodsCopy.js`)

| Place | Text |
|---|---|
| Strip | "Tất cả", "Chờ gán", "Thiếu người", "Hết giai đoạn", "Xung đột", "Tờ khai chưa có người phụ trách" |
| Strip button name | "Lọc: {label}, {n} MST" |
| Search | placeholder "Tìm MST, công ty, nhân viên" |
| Toolbar | "Bộ lọc", "Hiển thị", "Công cụ", "Thêm MST" |
| Filters | "Nhân viên", "Tổ", "Nguồn" ("Tự thêm từ import", "Thêm tay"), "Thay đổi trong" ("7 ngày", "30 ngày") |
| Bulk bar | "Đã chọn {n} MST", "Gán nhân viên", "Bỏ chọn" |
| Columns | "MST", "Công ty", "Phụ trách nhập", "Phụ trách xuất", "Tổ", "Trạng thái", "Áp dụng từ", "Giai đoạn", "Tờ khai", "Đại lý HQ" |
| Declarations cell | "{total}" and, when some are unassigned, "{n} chưa gán" |
| States | "Đã gán", "Chờ gán", "Thiếu người nhập", "Thiếu người xuất", "Hết giai đoạn", "Xung đột" |
| Notice (R7.7) | "{n} MST trong tờ khai chưa có trong danh sách." + button "Quét MST từ tờ khai" |
| Empty list | "Chưa có MST nào." + "Thêm MST"; with filters: "Không có MST khớp bộ lọc." + "Xóa bộ lọc" |
| Loading, error | "Đang tải…"; "Không tải được danh sách gán MST. Kiểm tra mạng rồi bấm Tải lại." + "Tải lại" |
| Panel sections | "Giai đoạn", "Lịch sử thay đổi" |
| Range | "{from} → {to}", with "Từ đầu" and "nay" |
| Gap | "Không có người phụ trách: {range}, {n} tờ khai" |
| Period lines | "Nhập: {name}", "Xuất: {name}", "Tổ: {team}", "{n} tờ khai", "{n} chưa gán", "—" when empty |
| Panel actions | "Chuyển giao", "Sửa giai đoạn", "Kết thúc giai đoạn", "Xóa giai đoạn", "Áp dụng lại cho tờ khai" |
| Assign dialog titles | "Thêm MST", "Gán nhân viên cho {n} MST", "Chuyển giao MST {mst}" |
| Assign dialog fields | "MST", "Tên công ty", "Phụ trách nhập", "Phụ trách xuất", "Áp dụng từ" ("Từ đầu", "Từ tờ khai đầu tiên {date}", "Chọn ngày") |
| Handover note | "Giai đoạn hiện tại ({names}) kết thúc ngày {date}. Giai đoạn mới bắt đầu ngày {date}." |
| Save buttons | "Thêm MST", "Gán nhân viên", "Chuyển giao", "Lưu giai đoạn", "Kết thúc giai đoạn" |
| Toasts | "Đã thêm MST {mst}", "Đã gán nhân viên cho {n} MST", "Đã chuyển giao MST {mst}", "Đã lưu giai đoạn", "Đã kết thúc giai đoạn", "Đã xóa giai đoạn" |
| Delete confirmation | "Xóa giai đoạn {range} của MST {mst}? Lịch sử thay đổi vẫn được giữ." + "Xóa giai đoạn" |
| Re-apply dialog | title "Áp dụng lại cho tờ khai"; "{n} tờ khai đang ghi người phụ trách khác với giai đoạn."; "Không đổi: {a} đã duyệt, {b} đã sửa tay, {c} ngoài giai đoạn."; columns "Số tờ khai", "Ngày", "Đang ghi", "Sẽ đổi thành"; buttons "Áp dụng lại cho {n} tờ khai", "Để nguyên"; toast "Đã áp dụng lại cho {n} tờ khai"; nothing to do: "Tờ khai đã khớp với giai đoạn." |
| Tools | "Nhập danh sách từ Excel", "Xuất Excel (đang lọc)", "Xuất Excel (tất cả)", "Xuất CSV (đang lọc)", "Xuất CSV (tất cả)", "Quét MST từ tờ khai" |
| Scan | confirm "Thêm {n} MST có trong tờ khai vào danh sách chờ gán?" + "Thêm {n} MST"; toast "Đã thêm {n} MST vào danh sách chờ gán"; none: "Mọi MST trong tờ khai đã có trong danh sách." |
| Import row errors (R10.4) | "Dòng {line}: không đọc được ngày \"{text}\"", "Dòng {line}: ngày kết thúc trước ngày bắt đầu", "Dòng {line}: thiếu MST"; heading "{n} dòng không nhập được"; save button "Tiếp tục với {n} dòng hợp lệ" ("Nhập {n} dòng" when there is no error); all-invalid: "Không có dòng nào hợp lệ — chưa ghi gì." |
| History fields | `person_import` "Phụ trách nhập", `person_export` "Phụ trách xuất", `effective_from` "Áp dụng từ", `effective_to` "Đến hết ngày", `origin` "Nguồn"; origin values "Tự thêm từ import ECUS", "Tự thêm từ import Excel", "Tự thêm khi quét tờ khai" |

### 6.5 Layout notes

- Order (UI skill section 3): page tabs, numbers strip, optional notice line, toolbar, table,
  footer. No card around the toolbar, no `backdrop-blur`. The strip is one row with hairline
  dividers, not cards.
- Table: 40px rows, 13 to 14px text, numbers right-aligned with tabular figures. The row is a
  button for the panel (Enter opens it); the checkbox does not open the panel. Pending and
  conflict rows carry the status badge only, no coloured row.
- Accent appears twice at most: "Thêm MST" and the active navigation item. State badges use the
  status tokens: assigned `success`, pending and partial `warning`, conflict `destructive`,
  expired neutral (`--ds-surface-muted` with `--ds-text-secondary`).
- Pagination in the browser, 25 rows by default (10, 25, 50, 100).
- A reader without write permission gets the same screen without write controls (R12.1); the
  check is the `canEdit` prop already passed by `MstHqContainer`.

### 6.6 What is deleted at the end

After the new tab is live: `src/components/MSTAssignment.tsx`, `src/hooks/useMSTQuickFilters.js`
and everything under `src/components/mst-assignment/` except `table/PageSizeControl.jsx` (used
by `src/components/KPIAdjustments.tsx`), `model/importSheet.js`, `model/exportDataset.js` and
`model/rowIdentity.js`. Their tests go with them; the task lists them by name.
`src/lib/mstAssignments.js` and its tests stay. The safety tests
`tests/v4SavePaths.bugCondition.hooks.test.jsx` and `tests/v4SavePaths.preservation.hooks.test.jsx`
have a "Gán MST" block built on two deleted hooks: that block is rewritten against the new tab
(same guarantees: the cache changes only after a 2xx, a failed save keeps the typed values, a
read-only user sends nothing), never deleted.

### 6.7 Import validation (R10.4)

`ImportListDialog` parses with `model/importSheet.js` but does not inherit the silent fallbacks
of the old hook: `toISO` returning empty for a non-empty cell is a row error, never a reason to
use the chosen "Áp dụng từ" date or an empty end. After parsing, and before any write, the
dialog shows two groups: rows that will be applied (new, handover, unchanged) and rows that
cannot be (unparseable date, end before start, missing MST) with the line number, the original
text and the reason of the copy table. The save button applies only the valid rows; cancelling
closes the dialog so the user can fix the file. A file whose every row is invalid writes
nothing and says so. Date cells formatted as real Excel dates are read by their value through
`normalizeWorkbookCellText` (already locale-proof), so this validation only concerns text
cells. Text dates are day-first (`dd/mm/yyyy`, also `-` and `.`); `dd/mm/yy` maps years below
70 to 20xx, otherwise 19xx; `yyyy/mm/dd` is recognised because the four-digit year cannot be a
day. A day-first/month-first ambiguity (`05/06/2026` in a file written month-first) cannot be
detected by machine; the mitigation is the pre-save summary showing the parsed dates for the
user to eyeball before saving.

## 7. Tab "Đại lý HQ" (R11)

Relationship with the unified flow (L5): assigning an agency to one MST happens in the unified
dialog of the Gán MST workspace (R9.1, R9.2, R8.6). This tab stays the bulk surface: importing
the agency list from Excel, exporting, and reviewing agencies across all MSTs. Its table gains
no new write feature in this spec; a hint line at its top points to the Gán MST tab for
per-MST assignment ("Gán đại lý cho từng MST: dùng tab Gán MST").

Files: `src/components/HQAgencyManager.tsx` (1 hit),
`src/components/hq-agency-manager/HQAgencyManagerControls.jsx` (105),
`HQAgencyTable.jsx` (74). Same mapping as commit `47bf988` (read its diff of
`src/components/dataImporter/`): delete every `dark:` class; neutral greys to
`ds-surface-*`, `ds-border-*`, `ds-text-*`; green to `ds-success-soft` with `ds-success-text`;
amber and yellow to `ds-warning-soft` with `ds-warning-text`; red and rose to
`ds-destructive-soft` with `ds-destructive`; blue, sky and indigo to `ds-info-soft` with
`ds-accent-strong`; `bg-white` to `bg-ds-surface-card`; `text-white` on a filled button stays.
A guard test like `tests/dataImporter.surface.test.js` covers the three files.

## 7A. Agency catalog (R14, group F)

Added 2026-11-30 after D8 (decisions L6 to L11, T12 to T16). It replaces the first paragraph of
section 7: the tab "Đại lý HQ" becomes the catalog; the agencies of an MST are edited only in
"Gán MST". The hint line of section 7 is no longer needed.

What exists today (checked in the code, 2026-11-30):

- `tax_code_agency_bindings` (one row per customer MST) and `tax_code_agency_binding_agents`
  (its agency names, free text, `agent_name_normalized` = `stripDiacritics(trim).toLowerCase()`,
  function `normalizeAgentName` in `postgresHqAgenciesStore.ts`). Writes go through
  `POST /api/v4/hq-agencies` (`HqAgenciesService.upsertBinding`); SQLite mode keeps a JSON
  document in `kv_store`.
- Browser: `upsertHQAgencies` / `saveHQAgencyRow` / `deleteHQAgencyRow` in `src/lib/hqAgencies.js`
  (exported by `@/lib/store.js`) post only the changed bindings, update the cache `hq_agencies_v1`
  after every call succeeded, then relabel stored declarations of those MSTs
  (`syncDeclarationsWithAgencies`). A declaration with several agencies carries the joined text
  `"A, B"`.
- `AGENCY_SPLIT_REGEX` in `src/lib/hqAgencies.js` is `/[\s,;|\n]+/`: it splits on spaces, the
  server (`hqAgenciesStore.ts`) does not. With labels like "FC LOGISTICS" this must be fixed
  first (R14.9).
- KPI rules (`src/lib/rules.js`, `src/lib/importer.js`) look up the exclusion list by the whole
  normalized agency text of the declaration.

### 7A.1 Label rule (one pure module, used by server and browser)

`packages/domain/src/agencyLabel.js` with `agencyLabel.d.ts`, imported by relative path the way
`excelSerialDate.js` is (`src/lib/importer.js` line 23,
`server-v4/src/modules/declarations/declarationsImportFieldParsing.ts` line 1).

```
normalizeAgencyLabel(text)        -> strip diacritics (đ -> d), trim, lower case
shortenAgencyName(fullName)       -> full name without legal form and country suffix
computeAgencyLabel({ shortName, fullName }) -> trim(shortName) || shortenAgencyName(fullName)
agencyLabelProblem(label)         -> null | "empty" | "separator"
splitAgencyList(text)             -> split on , ; | and line breaks; trim; drop empty; dedupe
```

`shortenAgencyName`: compare ignoring case and diacritics, keep the original spelling of what
stays. Remove at the start, longest first: "công ty trách nhiệm hữu hạn một thành viên", "công
ty trách nhiệm hữu hạn", "công ty tnhh một thành viên", "công ty tnhh mtv", "công ty tnhh",
"công ty cổ phần", "công ty cp", "cty tnhh", "cty cp", "công ty", "cty", "chi nhánh". Remove at
the end, with or without brackets: "việt nam", "viet nam", "vietnam", "vn". Collapse spaces. If
nothing is left, return the trimmed full name.

| Full name | Short name | Label |
|---|---|---|
| Công ty TNHH FC LOGISTICS Việt Nam | (empty) | FC LOGISTICS |
| CÔNG TY TNHH FC LOGISTICS (VIETNAM) | (empty) | FC LOGISTICS |
| Công ty TNHH FC LOGISTICS Việt Nam | FCL | FCL |
| Công ty Cổ phần Giao nhận G&B | (empty) | Giao nhận G&B |
| CTY CP ABC | (empty) | ABC |
| Công ty TNHH Việt Nam | (empty) | Công ty TNHH Việt Nam |
| (empty) | FCL | FCL |
| (empty) | (empty) | problem "empty" |
| any | A, B | problem "separator" |

`normalizeAgencyLabel` must give the same result as the server's `normalizeAgentName` for the
samples "FCL", " G&B ", "Đại Lý Á Châu", "FC LOGISTICS" (one server test compares the two).

### 7A.2 Table (migration `017_customs_agencies.ts`)

```sql
CREATE TABLE IF NOT EXISTS customs_agencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_code TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL DEFAULT '',
  short_name TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL,
  label_normalized TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT 'system'
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customs_agencies_label
  ON customs_agencies(label_normalized);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customs_agencies_tax_code
  ON customs_agencies(tax_code) WHERE tax_code <> '';
-- updated_at trigger the way migration 002 does it

INSERT INTO customs_agencies (short_name, label, label_normalized)
SELECT MIN(agent_name), MIN(agent_name), agent_name_normalized
FROM tax_code_agency_binding_agents
WHERE agent_name_normalized <> ''
GROUP BY agent_name_normalized
ON CONFLICT (label_normalized) DO NOTHING;
```

The seed keeps every existing name usable (R14.4); such rows have no tax code and no full name,
so they show "Cần bổ sung". `down` drops the table. Bindings are not touched.

### 7A.3 API (module hq-agencies, base `/api/v4/hq-agencies`)

Item: `{ id, taxCode, fullName, shortName, label, usageCount, needsReview, updatedAt }`.
`usageCount` = number of bindings having an agent whose `agent_name_normalized` equals
`label_normalized` (one grouped sub-query, no query per row). `needsReview` = tax code or full
name empty.

| Route | Who | Answer |
|---|---|---|
| `GET /catalog` | same readers as `GET /` (guest when the public viewer is on) | 200 `{ items }` sorted by label |
| `POST /catalog` body `{ taxCode, fullName, shortName }` | `mstEdit` or `accountManage` | 201 `{ item }` |
| `PUT /catalog/:id` same body | same | 200 `{ item }` |
| `DELETE /catalog/:id` | same | 200 `{ ok: true }` |

Rules of the writes (pure function `planAgencyWrite` in `agencyCatalog.ts`, table-tested):

| Case | Result |
|---|---|
| create, tax code not 10 or 13 digits (spaces and dashes removed first) | 400 `invalid_request` "MST đại lý phải có 10 hoặc 13 chữ số." |
| create, full name empty | 400 `invalid_request` "Nhập tên đại lý." |
| label problem "separator" | 400 `invalid_request` "Tên trên tờ khai không được chứa dấu phẩy, chấm phẩy hoặc gạch đứng." |
| label equals another agency's label (normalized) | 409 `hq_agency_duplicate_label` "Đã có đại lý dùng tên \"{label}\" trên tờ khai." |
| tax code equals another agency's | 409 `hq_agency_duplicate_tax_code` "MST {taxCode} đã thuộc đại lý {label}." |
| update, agency unassigned | label recomputed with 7A.1; the checks above |
| update, agency assigned, short name sent differs from the stored one | 409 `hq_agency_label_locked` "Đại lý đang gán cho {n} MST nên không đổi được tên trên tờ khai." |
| update, agency assigned, short name unchanged | label kept as stored (not recomputed, even when the full name changes) |
| update, stored tax code empty (old entry) | tax code may stay empty; when given it must be valid |
| update, stored tax code not empty | tax code required and valid |
| update, full name: required when the stored full name is not empty | same message as create |
| delete, `usageCount > 0` | 409 `hq_agency_in_use` "Đại lý đang gán cho {n} MST. Gỡ đại lý khỏi các MST đó rồi mới xóa được." with `details.usageCount` |
| unknown id | 404 `not_found` |
| SQLite fallback mode | 501 `not_supported` "Danh mục đại lý chỉ dùng được khi máy chủ chạy PostgreSQL." |

Error envelope and 401/403 exactly as the existing routes of the module. The unique indexes are
the last guard: a unique violation maps to the matching 409.

Binding write (T14): `HqAgenciesService.upsertBinding`, PostgreSQL mode only, resolves every
agent of the body against the catalog by normalized label. Unknown names: 409
`hq_agency_unknown`, message "Đại lý \"{names}\" chưa có trong danh mục Đại lý HQ.",
`details.unknown: string[]`, nothing written. Known names are stored with the catalog's
spelling. An empty agent list is still allowed (it clears the agencies of that MST).

### 7A.4 Tab "Đại lý HQ" (files under `src/components/hq-agency-catalog/`)

| File | Purpose |
|---|---|
| `src/lib/hqAgencyCatalogApi.js` | `createHqAgencyCatalogApi({ request })` with `list`, `create`, `update`, `remove`; model `src/components/mst-periods/mstPeriodsApi.js` |
| `useAgencyCatalog.js` | loads the list, `reload()`, loading and error state, reload when the window gets focus again |
| `model/agencyCatalogModel.js` | pure: filter by text and by "needs review", sort, `resolveAgencyToken(token, items)`, `resolveAgencyCell(text, items)` |
| `HqAgencyCatalogTab.jsx` | toolbar, notice, table, dialogs |
| `AgencyTable.jsx` | the table |
| `AgencyFormDialog.jsx` | add and edit |
| `DeleteAgencyDialog.jsx` | confirm or "blocked" message |
| `ImportAgenciesDialog.jsx` | Excel import of the catalog (task F3) |
| `hqAgencyCatalogCopy.js` | all copy |

`resolveAgencyToken`: token without spaces and dashes is 10 or 13 digits: match `taxCode`;
otherwise match `normalizeAgencyLabel(token)` against the label, then against the short name.
Returns the item or null. `resolveAgencyCell` splits with `splitAgencyList` and returns
`{ labels: string[], unknown: string[] }`.

Layout (UI skill: data-dense, tokens only, Lucide icons, one primary action): toolbar with the
search field, the primary button "Thêm đại lý" and a menu "Công cụ" ("Nhập danh sách từ Excel",
"Xuất Excel"); a notice line when some entries need review; the table; pagination with the kept
`PageSizeControl`. Table header uses `bg-ds-surface-muted` like `MstTable.jsx`. Columns: "Tên
trên tờ khai" (label, with the badge "Cần bổ sung"), "Tên đại lý", "MST đại lý", "Đang gán"
("{n} MST" or "Chưa gán"), actions "Sửa" and "Xóa" (write permission only).

`MstHqContainer.tsx` renders `HqAgencyCatalogTab` for `mstTab=hq`. URL: `agency=new` opens the
add dialog (param added to `urlState.js`, removed from the URL when the dialog closes). Link
target used by "Gán MST": `?tab=mst-hq&mstTab=hq&agency=new`.

Copy:

| Key | Text |
|---|---|
| search | Tìm theo tên, tên viết tắt hoặc MST |
| add | Thêm đại lý |
| tools | Công cụ / Nhập danh sách từ Excel / Xuất Excel |
| notice | {n} đại lý cần bổ sung MST hoặc tên đầy đủ. — actions "Chỉ xem các đại lý này" / "Xem tất cả" |
| columns | Tên trên tờ khai / Tên đại lý / MST đại lý / Đang gán |
| usage | {n} MST / Chưa gán |
| badge | Cần bổ sung |
| empty | Chưa có đại lý nào. Thêm đại lý hoặc nhập danh sách từ Excel. |
| noMatch | Không có đại lý phù hợp. |
| dialog titles | Thêm đại lý / Sửa đại lý {label} |
| fields | MST đại lý / Tên đại lý / Tên viết tắt |
| shortNameHint | Để trống thì dùng tên rút gọn của tên đại lý. |
| labelPreview | Tên trên tờ khai: {label} |
| lockedNote | Đại lý đang gán cho {n} MST nên không đổi được tên trên tờ khai. |
| buttons | Thêm đại lý / Lưu / Hủy / Đang lưu… |
| toasts | Đã thêm đại lý {label} / Đã lưu đại lý {label} / Đã xóa đại lý {label} |
| delete | title "Xóa đại lý {label}?", body "Đại lý này chưa gán cho MST nào.", buttons "Xóa đại lý" / "Hủy" |
| deleteBlocked | Đại lý đang gán cho {n} MST. Gỡ đại lý khỏi các MST đó trong tab Gán MST rồi mới xóa được. — button "Đóng" |
| loadError | Không tải được danh mục đại lý. — button "Thử lại" |

Field errors of the form use the server messages of 7A.3 word for word (checked in the browser
first, then again by the server). The form shows `labelPreview` live from `computeAgencyLabel`.
When `usageCount > 0` the short-name field is disabled and `lockedNote` shows.

Saving follows section 6.2: the dialog stays open and keeps its values on an error; the toast and
the reload happen only after the server answered 2xx; toasts from `@/shared/toast` with
`{ prefix: false }`.

Catalog import (F3): columns "MST", "Tên đại lý", "Tên viết tắt" (aliases without diacritics
accepted). Each row is checked in the browser with the same rules as 7A.3 against the catalog
and against earlier rows of the file: "mới", "cập nhật" (matched by tax code, else by label),
"không đổi", or an error row with line number and reason. Preview table, summary line
"{a} mới, {b} cập nhật, {c} không đổi", button "Tiếp tục với {n} dòng hợp lệ"; with no valid row:
"Không có dòng nào hợp lệ — chưa ghi gì." Writes go one by one through `create` / `update`;
a row refused by the server is listed with its line and the server message; the rest continues.
End toast "Đã nhập {n} đại lý". Export: the filtered list with the three columns plus "Tên trên
tờ khai" and "Đang gán", through the kept `exportDataset.js`.

### 7A.5 "Gán MST": picking agencies (F4)

`src/components/mst-periods/dialogs/AgencyMultiSelect.jsx`: the selected labels as removable
chips; a popover with a search field over the catalog (label, then full name and tax code as
secondary text); the empty result text "Không có đại lý phù hợp."; at the bottom of the popover,
always, the link "Thêm đại lý trong tab Đại lý HQ" (`target="_blank"`, `rel="noreferrer"`, icon
`ExternalLink`, href of 7A.4). Built from the same `Popover` + `Command` primitives as
`src/components/shared/StaffCombobox.tsx`. Disabled while saving.

`AssignDialog.jsx`: state `agencies: string[]` instead of the free text. Initial value: the
agencies of the MST (`detail.agency.agents`) in "Gán đại lý" mode; in add and assign mode the
suggestion `detail.suggested.agency` only when `resolveAgencyToken` finds it. A suggestion that
is not in the catalog shows the line "Tờ khai ghi đại lý \"{name}\" — chưa có trong danh mục."
above the link. The `<datalist>` goes away. `MstPeriodsTab.jsx` gets the catalog from
`useAgencyCatalog` (it reloads on window focus) and passes it down; the agency filter of the
list keeps its options from the overview items.

`assignSave.js`: `saveAgencyBinding` and `saveUnifiedAssignment` take `agencies: string[]`
(`agency` text stays accepted for the retry path of old callers and is split with
`splitAgencyList`). New `removeAgencyBinding({ mst, actor })` calling `deleteHQAgencyRow`.
"Gán đại lý" mode with nothing selected: when the MST has agencies, the save button reads "Gỡ đại
lý", calls `removeAgencyBinding`, toast "Đã gỡ đại lý của MST {mst}"; when it has none, the
existing error text changes to "Chọn đại lý hoặc bấm Hủy.". A 409 `hq_agency_unknown` shows the
server message inline and reloads the catalog.

### 7A.6 "Gán MST": Excel import and export with agencies (F5)

`importSheet.js` (kept file): alias key `agency` = "đại lý", "đại lý hq", "đại lý hải quan",
"dai ly", "dai ly hq", "agency". `ImportListDialog.jsx`:

1. parse adds `agencyText`; `resolveAgencyCell(agencyText, catalog)`;
2. any unknown token: error row "Dòng {line}: không tìm thấy đại lý \"{text}\" trong danh mục"
   (R10.4 rules: never written, listed, user cancels or continues with the valid rows);
3. empty cell: `agencyChange = false`; otherwise `agencyChange` = the resolved label set differs
   from the current agencies of that MST (compared normalized, order ignored);
4. a row whose period part is "không đổi" but with `agencyChange` is still a valid row; the
   preview gets a column "Đại lý" and the summary line gets ", {k} cập nhật đại lý" when k > 0;
5. save (T16): `applyMstChanges` for the period changes exactly as today (skipped when there is
   none); when it succeeded and some rows have `agencyChange`, one `upsertHQAgencies(nextRows)`
   where `nextRows` = the current bindings (`getHQAgencies()`) with those MSTs replaced
   (`company` = sheet value, else the binding's, else the MST row's);
6. agency part failed: the dialog stays open with "Đã nhập giai đoạn. Chưa lưu được đại lý:
   {message}" and the button "Lưu lại đại lý" that first calls
   `refreshSharedKeys(["hq_agencies_v1"])` and then repeats step 5's agency call only.

The dialog needs the bindings cache: `refreshSharedKeys` at open already loads `MST_KEY`; add
`hq_agencies_v1`. Export (menu "Công cụ"): add the column "Đại lý" (labels joined with ", ") to
both exports, so an exported file can be imported back.

### 7A.7 Downstream and removal (F6)

- `src/lib/hqAgencies.js`: `AGENCY_SPLIT_REGEX` becomes `/[,;|\n]+/` (done first, in F2, before
  any label with a space can exist).
- Rules editor (`useRulesConfigState.js`): the agency options also contain every catalog label.
- O1 (R14.10), only after Lan answered: `src/lib/rules.js` (license points) and
  `src/lib/importer.js` (`agencyExcludeMap` lookup) split the declaration's agency text with
  `splitAgencyList` and union the exclusion sets of its agencies.
- Deleted: `src/components/HQAgencyManager.tsx`, `src/components/hq-agency-manager/`, their tests
  (`tests/hqAgencyManager*.test.*`, `tests/hqAgencyTable.test.jsx`,
  `tests/hqAgencyManagerControls.test.jsx`, `tests/hqAgencyManagerModel.test.js`,
  `tests/hqAgencyManager.surface.test.js`); the guard moves to
  `tests/hqAgencyCatalog.surface.test.js` over `src/components/hq-agency-catalog/`. Kept:
  `src/lib/hqAgencies.js`, `src/lib/hqHistoryClient.js` and the server history route (the events
  are still written; a screen for them is out of scope).

### 7A.8 Risks of group F

| Risk | Guard |
|---|---|
| An existing agency name is refused after T14 | migration 017 seeds every existing name; the acceptance script saves an existing binding unchanged and expects 2xx |
| A label with a space is split into two agencies in the browser | R14.9 fix lands in F2 with a test before the catalog can create such a label |
| Renaming a label breaks old declarations and KPI rules | L9: the server refuses the change while assigned (table 7A.3) |
| Import writes periods but not agencies | T16: reported in the dialog, retried alone; nothing is silently dropped |
| Another server path writes bindings without the catalog check | F1 step 1 lists every writer of `tax_code_agency_bindings`; stop if one bypasses `HqAgenciesService` |

## 8. Tests and acceptance

| Level | What |
|---|---|
| Pure rules | tables of sections 3.1, 3.2, 3.3 and the classes of 4.7, one test per row |
| Server units | `tests/server-v4/*.test.js|ts`, run with `--environment node`; the PostgreSQL stores are tested with a fake pool the way `tests/server-v4/postgresMstAssignmentsStore.test.js` does |
| Routes | supertest-style tests the way `tests/server-v4/postgresMstAssignmentsRoute.test.js` does: status codes, envelopes, 401, 403, guest read |
| Migration | `tests/server-v4/migrationFiles.test.ts` extended for 016 |
| Frontend | Vitest + Testing Library on the seams: model functions, `MstPeriodsTab` rendered with a fake API |
| Real database | `.cutover/accept-mst-periods-api.mjs` against the test stack: overlap refused by API and by trigger, import assigns and registers, re-apply skips reviewed and hand-edited rows, cleanup of everything it creates |
| Browser | a Playwright probe (1 worker, port 4180): first row within 220px, handover flow, guest read-only, screenshots light and dark at 1440 and 390; `node .cutover/measure-shell.mjs --tabs mst-hq` with 0 FAIL |

Test MSTs of the acceptance script: `0999000011` to `0999000019` (10 digits, not used by the
demo data). The script deletes its periods, events and declarations at the end and prints counts
before and after.

## 9. Risks

| Risk | Guard |
|---|---|
| Import assigns wrongly or stops assigning | section 5.1 fails loudly when the lookup cannot load; the plan tests cover staff kept from the file, existing staff kept, reviewed rows untouched; the acceptance script imports real rows |
| Re-apply rewrites declarations it should not | classification is a pure function with a table; reviewed and hand-edited rows are excluded twice (classification and `WHERE d.reviewed = FALSE`); nothing is ever cleared (T2); the count is checked against the preview |
| Old overlapping data in production | migration does not validate old rows; state "Xung đột" shows them; persons stay editable |
| The executor changes the `mst_rows_v2` shape | R13.7; `origin` is only in the new endpoints; `tests/mstAssignmentsStore.test.js` and the roster-sync tests must stay green untouched |
| Large lists | overview is three grouped queries; pagination in the browser; tested with 5,000 generated items in the model test |
| Deleting the old screen removes something still used | section 6.6 keeps the reused files; the deletion task greps importers first and stops if an importer is outside the list |
