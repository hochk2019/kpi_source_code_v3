# Design: hq office stats

> Read `requirements.md` first. Approved mockup: `mockup.html` (idea 1 = fingerprint rows,
> idea 4 = tab "Theo hải quan", minus error statistics per decision D2).

## 0. Naming — read carefully, there is a collision to avoid

The system already has **"đại lý HQ"** (`hq_agencies`, migration 002, UI tab
`HqAgencyCatalogTab`): those are customer companies (agencies) assigned to staff. This spec is
about a different thing: the **government customs office** (cơ quan hải quan / chi cục) where a
declaration is registered, coded `ma_hq` like `18A3`.

Rules for every identifier and copy in this spec:

- Storage fields: `ma_hq`, `ten_hq` (matches the Excel column and ECUS names).
- Code identifiers use `hqOffice` / `hq_office` — never bare `hq` or `agency`.
- UI copy says "cơ quan hải quan" or "chi cục", never "đại lý".
- The new catalog table is `hq_office_catalog` — deliberately different from `hq_agencies`.

## 1. Data pipeline overview

```
Excel file ──parse──> importer.js row { ma_hq } ──import pipeline──> stored declaration.ma_hq
ECUS DB ────sync query──> row { ma_hq, ten_hq } ──sync write───────> stored declaration.ma_hq/.ten_hq
                                                                        │
                                        hq_office_catalog (ma_hq → display name, auto-enrol)
                                                                        │
                                        reporting read model: per-office aggregation per period
                                                                        │
                              ┌─────────────────────────┴──────────────────────┐
                              ▼                                                ▼
                DeclCompositionPanel fingerprint rows            view=hq tab (strip, table,
                (overview, R3)                                   expansion, deep links, R4)
                                                                        │
                                        declarations page filter ?hq= (R5)
```

## 2. Storage changes

### 2.1 Declarations: new fields `ma_hq`, `ten_hq`

Task 1 verifies where declarations are physically stored today (the async reader / legacy
compat layer — candidates: a dedicated table or the kv/blob store) and picks the narrowest
migration. Rules:

- One new numbered migration (next after 024), idempotent, never editing an applied one.
- `ma_hq`: text, empty string when absent — never NULL-invented, never a fallback.
- `ten_hq`: text, raw ECUS office name when sync provides it; empty otherwise. Display NEVER
  uses this raw value directly — display name resolution goes through the catalog (2.2); the
  raw value only seeds auto-enrolment.
- Existing rows keep empty `ma_hq` — no backfill (requirement H5).
- Guest read paths must not break when the fields are absent in old rows: treat missing as "".

### 2.2 New table `hq_office_catalog`

| column | type | note |
|---|---|---|
| ma_hq | text pk | upper-cased, trimmed, 4 chars in practice |
| display_name | text not null | curated Vietnamese name, e.g. "HQ Bắc Ninh" |
| raw_name | text | last raw ECUS name seen, for reference |
| source | text | `seed` / `ecus` / `manual` |
| updated_at | text | ISO |

- Seed rows (source `seed`) ship in the same migration: the offices Golden Logistics actually
  uses, from the public Tổng cục Hải quan list. Initial seed proposal — Lan confirms in task 6:
  `18A3` HQ Bắc Ninh, plus the top offices of the company's provinces (Hà Nội, Hải Phòng,
  TP.HCM, Hưng Yên, Bắc Giang, Hải Dương, Quảng Ninh…). Unknown-at-seed offices are fine: they
  auto-enrol on first sight.
- Auto-enrol: when sync or import meets a `ma_hq` absent from the catalog, insert
  `{ ma_hq, display_name: raw or code, raw_name: raw, source: 'ecus' }`. When the raw name is
  empty, `display_name` = the code itself. Auto-enrol never overwrites a `seed`/`manual` row's
  `display_name`; it only refreshes `raw_name`.
- Display resolution everywhere: `catalog[ma_hq]?.display_name ?? ma_hq`.

### 2.3 Excel import path

`src/lib/importer.js` already puts `ma_hq` into the row object. Trace where rows are written
(the import commit path) and add `ma_hq` to the stored shape + the server-side
normalisation/whitelist that currently drops it. The fix is expected to be small: the field
exists end-to-end in the file format, it is filtered out at one or two choke points. Task 2
pinpoints them with a failing test first (import fixture with "Mã HQ" column → stored row keeps
`ma_hq`).

### 2.4 ECUS sync path

`DEFAULT_ECUS_QUERY` in `server-v4/src/modules/declarations/ecusSyncConfig.ts` is a DEFAULT —
the live query is configurable per environment. Design:

1. Task 1 verifies against ECUS documentation and/or a read-only probe on the test ECUS whether
   `DTOKHAIMD`/`DTBLP` carry `MA_HQ`/`TEN_HQ` columns. Evidence goes into `progress.md`.
2. If yes: extend the default query AND the row mapping to select
   `md.MA_HQ`/`lp` equivalent + `md.TEN_HQ` as `ma_hq`/`ten_hq`. Because the live environment's
   query is a customised copy, the release note for Lan must say the deployed query needs the
   same two columns added (this is a deploy-time action, not code magic).
3. If no or unverifiable: sync code must tolerate their absence (query unchanged, fields empty).
   The report features still ship — Excel-sourced declarations already carry offices.
4. The sync write path stores both fields; unknown codes auto-enrol into the catalog (2.2).

The probe is READ-ONLY metadata (`INFORMATION_SCHEMA.COLUMNS` or a `SELECT TOP 0`); never a
write, never the production-sync endpoints forbidden in the tasks rules.

## 3. Read model: per-office aggregation

`buildReportingReadModels` (packages/backend-shared) already aggregates `loaiHinh` for the
period. Add a sibling aggregation, computed over the same period rows:

```
offices: [
  {
    maHq,            // "" grouped under "" (unknown) — see below
    displayName,     // resolved through catalog; "" → "Chưa rõ chi cục"
    decls,           // declarations count in period
    share,           // decls / period total, 0..1
    loaiHinh: [{ code, decls }, ...] sorted desc,
    topStaff: { staffKey, staffName, decls } | null,  // most declarations at this office
  }, ...
] sorted by decls desc
```

Rules:

- Rows with empty `ma_hq` (historical data, missing column) aggregate into one pseudo-office
  with key `""` and display name "Chưa rõ chi cục". It competes in the ranking like any office —
  if it lands in top 5 it is shown like others; this makes the coverage honest without a
  banner.
- Top-5 + other happens in the UI layer, not the read model: the read model returns ALL offices
  (they are few — realistically under 15), the views group. Rationale: the hq tab table lists
  everything, the overview panel groups.
- `topStaff`: count declarations per (office, staff) over the period rows, using the same staff
  attribution the staff view uses; null when the office has no attributed declarations.
  Adjustments (`isAdjustment`) never count — same rule as declaration counts elsewhere.
- Payload size: offices × loại hình is small (tens of rows). No pagination needed.

## 4. UI: fingerprint rows in DeclCompositionPanel (R3)

Component changes in `src/components/reporting/overview/DeclCompositionPanel.jsx`:

- New optional prop `offices` (the read-model array). When absent/empty AND no pseudo-office
  rows exist → render exactly as today (requirement: hidden entirely).
- Section "Cơ quan hải quan trong kỳ" below the legend, separated by a hairline
  (`border-top` on `--ds-surface-muted`), title at 13px/600 (it's a sub-section, not a panel
  title).
- Legend of loại hình colours: top loại hình across all shown offices, at most 5 + implicit
  "khác". Colour assignment: sort loại hình codes by total share desc → `--ds-chart-1..5`
  cyclically; identical assignment shared by every row and the tooltip. Build one helper
  `assignLoaiHinhColors(offices)` in the same file or a small sibling module with unit tests.
- Row = mockup: rank (12px muted, tabular), `ma_hq` in mono + display name (truncated, full in
  `title`), flex-1 segmented track 8px rounded-full, right-aligned total (600, tabular).
  Segments in loại hình share order desc; segments under ~1.5% merge into a trailing "khác"
  segment coloured `--ds-chart-5` — keeps tiny slivers readable.
- Grouping: top 5 offices by `decls` + one "Chi cục khác (n)" row aggregating the rest
  (segments recomputed from the grouped sums, not by averaging widths).
- Tooltip on hover/focus-within, `ReportTooltipBox` like the existing rows: title
  "ma_hq · displayName — N tờ khai", lines per loại hình with count + share vi-VN 1 decimal.
- Keyboard: rows are `tabIndex={0}` list items exactly like the current loại hình rows.
- Dark/high-contrast: tokens only, verify with the browser pass.

## 5. UI: tab "Theo hải quan" (R4)

New view in the report viewer, `view=hq`, registered exactly the way the existing views are
(follow the teams view wiring: URL state, lazy loading, permission-free guest read).

Layout top-to-bottom (approved mockup minus error stats):

1. Numbers strip (one bordered strip, dividers, never cards): Tờ khai trong kỳ (big number +
   "tại N chi cục"), Chi cục nhiều nhất (name, count + share), Chi cục ít nhất. With the
   pseudo-office rule, "ít nhất" may be "Chưa rõ chi cục" — that is correct and honest.
2. Ranking table: columns per mockup — `#`, cơ quan hải quan (mono code + name), tờ khai,
   tỷ trọng (vi-VN 1 decimal), cơ cấu loại hình (mini segmented track 130px), nhân viên khai
   nhiều nhất (link-styled name + count).
   - Rows expand on click/Enter (chevron rotates 90deg, `transform` only): per-loại-hình rows
     (count + share) and the deep links line.
   - Sorted by decls desc; the pseudo-office competes normally; no artificial pin.
   - "Chi cục khác" does NOT exist here — the table lists every office (few rows).
3. Deep links:
   - "Xem N tờ khai tại {displayName} trong kỳ" → declarations page URL with `hq={ma_hq}` +
     period params (`from`/`to` or the page's range encoding — match what the existing report
     links use).
   - Staff name → the mechanism the staff tab already uses to focus a person (verify in task:
     either deep link with param or the dialog opener). Reuse, don't invent.
4. States: loading skeleton matching final layout; error with retry button (same copy pattern
   as staff/teams); empty period → "Chưa có tờ khai trong kỳ"; period where all rows lack
   offices → table shows the single "Chưa rõ chi cục" row (honest, plus the footnote of R6).
5. Footnote (R6): one muted 12px line under the table: "Thống kê cơ quan hải quan chỉ tính tờ
   khai lưu từ khi tính năng ra mắt; tờ khai cũ chưa có dữ liệu chi cục." — render only when
   the pseudo-office exists in the period.

Table density: rows 36-40px, 13-14px, tabular numbers right-aligned — the repo standard.

## 6. UI: office filter on the declarations page (R5)

- URL param `hq` (the raw `ma_hq`, upper-case). Page state reads/writes it like the existing
  `staff`/`team` params.
- Filter control: one popover in the toolbar consistent with existing filters, listing offices
  present in the period + search box when over ~8 offices. Label "Cơ quan hải quan".
- Server-side: `GET /api/v4/declarations/page` accepts `hq` and filters rows by `ma_hq`
  (exact match, case-insensitive; `hq=` empty sentinel `__none__` filters empty offices — only
  if trivial, otherwise drop this sentinel from v1 and note it).
- The filter chip/row shows the display name, not the raw code.
- F5 behaviour follows the standing design (cng-3oxr closed): whether `hq` survives reload is
  whatever the existing filter params do — copy that behaviour exactly, do not invent a new one.

## 7. Test tables (expected values are inputs to tests, never copied from impl)

Fixture period: 8 declarations.

| so_tk | ma_hq | loai_hinh | staff |
|---|---|---|---|
| 101 | 18A3 | B11 | hoa |
| 102 | 18A3 | B11 | hoa |
| 103 | 18A3 | A11 | duc |
| 104 | 01PR | B11 | duc |
| 105 | 01PR | E31 | hoa |
| 106 | 03DA | A11 | trang |
| 107 | (empty) | B11 | hoa |
| 108 | 99ZZ | B11 | (none) |

Catalog seed for tests: `18A3` → "HQ Bắc Ninh", `01PR` → "HQ Hà Nội". (`03DA`, `99ZZ` absent.)

Read model expectations:

| maHq | displayName | decls | loaiHinh top | topStaff |
|---|---|---|---|---|
| 18A3 | HQ Bắc Ninh | 3 | B11:2, A11:1 | hoa, 2 |
| 01PR | HQ Hà Nội | 2 | B11:1, E31:1 | duc/hoa tie → stable tiebreak by name, 1 |
| "" | Chưa rõ chi cục | 1 | B11:1 | hoa, 1 |
| 03DA | 03DA | 1 | A11:1 | trang, 1 |
| 99ZZ | 99ZZ | 1 | B11:1 | null |

Ordering: 18A3, 01PR, then the three singles — tie order stable (decls desc, then ma_hq asc
with "" LAST, never first).

Overview grouping with this fixture: rows 18A3, 01PR, then 03DA, 99ZZ, "" (all top-5) — no
"khác" row. A second fixture with 7 offices verifies the "Chi cục khác" grouping math:
segments recomputed from sums.

Excel import test: fixture row with `Mã HQ = "18A3"` → stored declaration `ma_hq === "18A3"`;
row without the column → `""`.

## 8. Test data hygiene

All fixture rows use so_tk in the test ranges already used by the repo's suites; acceptance on
the test stack counts records before/after and deletes what it creates (AGENTS.md §8). Never
touch production or `congno-*`.

## 9. Risks and open technical points (resolved in task 1, not at runtime)

| Risk | Handling |
|---|---|
| ECUS tables lack MA_HQ/TEN_HQ | Sync ships tolerant; Excel-only coverage; documented to Lan |
| Live env uses customised sync query | Release note: add the 2 columns there too; checklist in tasks |
| Declarations physical storage differs from expectation | Task 1 verifies and narrows the migration before any write |
| hq filter sentinel for empty office | Drop from v1 unless trivial (5. last bullet) |
| Payload growth | Bounded: offices are few; monitor in acceptance (S7-style measurement) |
