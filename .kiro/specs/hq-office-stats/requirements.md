# Requirements: hq office stats ("Thống kê theo cơ quan hải quan")

The KPI report gains a new dimension: the customs office (chi cục hải quan) where each
declaration was registered. Two approved displays: a per-office "fingerprint" strip inside the
existing "Cơ cấu tờ khai" panel of the overview tab, and a full new report tab "Theo hải quan".
Epic bead: created at spec approval; child beads per task.

Words used here are the shared language of `.devin/skills/kpi-delivery-workflow/SKILL.md`
section 1, plus:

| Term | Meaning |
|---|---|
| chi cục / cơ quan hải quan | the customs office where a declaration is registered, coded `ma_hq` (4 chars, e.g. `18A3` = Bắc Ninh per Lan) |
| ma_hq | the office code as it arrives in Excel ("Mã HQ" column) and in ECUS (`MA_HQ` in the XML message) |
| ten_hq | the office display name, e.g. "HQ Bắc Ninh" |
| danh mục chi cục | the stored catalog mapping `ma_hq` → display name |
| dấu vân tay (fingerprint) | one row per office: rank, code + name, a multi-colour bar where each colour is one loại hình, total count |
| view hq | the new report tab, URL param `view=hq` |
| kỳ (period) | the date range `from`..`to` the report shows |

## 1. What was verified in the current system (2026-12-11)

| Id | Fact |
|---|---|
| H1 | `src/lib/importer.js` parses `ma_hq` from Excel (NAME_MAP line 71, row assembly line ~533: `ma_hq` is present in the row object) but the field is dropped before storage — nothing server-side stores it (confirmed by bead `cng-i59` investigation: no screen reads or displays it). |
| H2 | ECUS XML messages carry `<MA_HQ>28NJ</MA_HQ>` and `<TEN_HQ>CCHQHANAM</TEN_HQ>` (proof: `docs/samples/ECUS5VNACCS2018_ToKhai_105110557420_STT2131.xml`). The live sync query in `server-v4/src/modules/declarations/ecusSyncConfig.ts` (DTOKHAIMD/DTBLP) does not select either column. Whether the columns exist in those tables is NOT yet verified — task 1 must verify against ECUS documentation or the test query, with a fallback (H5). |
| H3 | The report read model is built server-side: `server-v4/src/modules/reporting/reportingService.ts` + `buildReportingReadModels` in `packages/backend-shared`. It already aggregates `loaiHinh` per period — the office breakdown is a sibling aggregation. |
| H4 | `DeclCompositionPanel.jsx` (overview tab) currently shows: stacked nhập/xuất bar + top 5 loại hình rows. Props: `importCount`, `exportCount`, `loaiHinh`. |
| H5 | Historical data can NOT be fully recovered: Excel imports before the pipeline fix never stored `ma_hq` (gone unless the file is re-imported). ECUS re-sync CAN backfill offices for the re-synced range if the columns exist in ECUS. The UI must state honestly since when office data exists. |
| H6 | `TEN_HQ` in ECUS is a raw concatenated name ("CCHQHANAM"), not display quality. A curated catalog is required. |
| H7 | The Tờ khai declarations page reads filters from URL (`q`, `range`, `from`, `to`, `flags`, `staff`, `team`). There is no `hq` filter yet. |

## 2. Decisions by Lan (2026-12-11)

| Id | Decision |
|---|---|
| D1 | Build BOTH displays: (a) fingerprint rows inside "Cơ cấu tờ khai" (overview), and (b) a full new tab "Theo hải quan". Mockup approved: `mockup.html` (ideas 1 and 4). |
| D2 | NO error-rate or KPI-deduction statistics per office. Only declaration counts × loại hình. The "Lỗi/100 tờ" column and error rows of the mockup are dropped. |
| D3 | Grouping: top 5 offices by volume + one "Chi cục khác" row in both displays. |
| D4 | Keep the staff linkage of the mockup idea 4: "nhân viên khai nhiều nhất" per office, clickable. |
| D5 | F5/page-state design stays as-is (bead `cng-3oxr` closed): the new tab follows the same URL-state rules as the existing tabs. |

## 3. Requirements

### R1 — Store the office code on every new declaration

- Excel import: the parsed `ma_hq` must survive the import pipeline into the stored declaration.
  Empty when the column is absent — never invented.
- ECUS sync: when the office columns exist in ECUS, sync stores `ma_hq` and the raw `ten_hq`.
  When they do not exist, sync must keep working exactly as today (no hard failure).
- **Done when:** importing the standard Excel fixture with column "Mã HQ" yields stored
  declarations whose `ma_hq` matches the file; a re-run of the ECUS sync mapping (unit test
  with a sample row) yields `ma_hq`/`ten_hq` populated.

### R2 — Office catalog (mã → tên hiển thị)

- A stored catalog maps `ma_hq` to a curated Vietnamese display name ("18A3" → "HQ Bắc Ninh").
- Seed data: the public Tổng cục Hải quan office list, focusing on offices the company actually
  uses; Lan reviews the seed list before go-live.
- ECUS sync auto-enrols unknown codes with the raw ECUS name so the catalog grows by itself.
- An office with no catalog entry displays as its raw code (e.g. "28NJ") — never blank, never
  guessed.
- **Done when:** a declaration with `ma_hq=18A3` displays "HQ Bắc Ninh" in both displays; a
  declaration with an unknown code displays the code itself.

### R3 — Fingerprint rows in "Cơ cấu tờ khai" (approved idea 1)

- Below the existing nhập/xuất bar: a section "Cơ quan hải quan trong kỳ" with a loại hình
  colour legend and one row per office (top 5 + "Chi cục khác").
- Row layout per approved mockup: rank, `ma_hq` + display name, multi-colour bar (segments
  proportional to each loại hình share, colours consistent across rows), right-aligned total.
- Hover/focus tooltip: office title + per-loại-hình counts and shares (same content pattern as
  the existing loại hình tooltips).
- Colour assignment is stable within the period: the office rows and the panel legend agree;
  the top loại hình of the whole period gets the first chart colour.
- Hidden entirely when the period has no office data at all (no empty shell); in that case the
  panel looks exactly as today.
- **Done when:** the acceptance fixture renders the rows of the mockup with correct counts,
  widths and tooltip numbers in light and dark themes.

### R4 — New report tab "Theo hải quan" (approved idea 4)

- New tab next to the existing views, URL `view=hq`, guest-readable like the other tabs.
- Layout per approved mockup minus the error statistics:
  - numbers strip: total declarations in period, number of offices, busiest office (name +
    count + share), least busy office — one strip with dividers, never cards;
  - ranking table: rank, `ma_hq` + name, declarations, share, mini fingerprint bar, staff member
    with most declarations at that office (name + count, clickable);
  - expanding a row shows the per-loại-hình breakdown (counts + shares) and deep links.
- Deep links that must work: office row → expand; "Xem N tờ khai tại <chi cục>" → the
  declarations page filtered to that office and period; staff name → the staff view focused on
  that person (same mechanism the staff tab already uses).
- The tab follows the same period, loading, error and empty-state behaviour as the other tabs.
- **Done when:** every element of the mockup (minus error stats) is present and every link
  lands on the correctly filtered target.

### R5 — Office filter on the declarations page

- The declarations page (Tờ khai) gains an office filter so the deep link of R4 has a real
  target: URL param, popover filter consistent with the existing staff/team filters, rows
  filtered server-side.
- **Done when:** the deep link "Xem 386 tờ khai tại HQ Bắc Ninh trong kỳ" opens the page with
  exactly those rows and the filter visibly applied.

### R6 — Honest data coverage

- Wherever office data is shown, a period that partially or fully predates the pipeline shows a
  quiet footnote: office statistics cover declarations stored since the feature launched;
  re-imported Excel files and re-synced ECUS ranges fill in.
- Never a banner, never blocking: one small line of muted text.

## 4. Non-goals

- No error rate, no KPI deduction per office (D2).
- No editing UI for the office catalog in v1 (catalog changes are a migration/seed update or a
  later bead if Lan asks).
- No grouping by region (Bắc/Trung/Nam) — Lan approved top-5 + other.
- No backfill of historical Excel imports (impossible without re-importing files).
- No vận đơn (bill of lading) anywhere — separate closed decision of bead `cng-i59`.
- No changes to KPI scoring, rules, or what `computeKPI` returns.

## 5. Acceptance (user-visible)

1. Import an Excel file with the "Mã HQ" column → open the report overview: the office rows
   appear inside "Cơ cấu tờ khai" with correct counts.
2. Open the report tab "Theo hải quan": the strip, the ranking table, the expansion and the
   links all work as in the approved mockup (minus error stats).
3. Click "Xem tờ khai tại …" in the hq tab → the declarations page opens filtered to that
   office and period.
4. Change the report period → both displays update consistently, like every other tab.
5. Light, dark and high-contrast themes: every colour pair passes the repo contrast rules.
6. 390px wide: no horizontal page scroll anywhere (tables scroll inside their own container).
