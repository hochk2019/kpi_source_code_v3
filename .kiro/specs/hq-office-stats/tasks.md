# Tasks: hq office stats ("Thống kê theo cơ quan hải quan")

> Written 2026-12-11 from Lan's decisions D1-D5 (mockup approved: `mockup.html`, ideas 1+4,
> no error stats, top-5 + other). Epic bead: created when Lan approves the spec (title:
> "hq office stats epic", `-t epic -p 2`).
> Tasks D1-D5 are run by the executing model in order. Tasks marked [STRONG] are run by a
> stronger model or verified with extra care.

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`requirements.md`, `design.md`, then the task. For tasks D3, D4, D5 also read
`.devin/skills/kpi-ui-craft/SKILL.md` and open `mockup.html` in a browser (hover the rows,
expand one office row in the tab mockup).

## Rules for every task

1. One task = one bead = one local commit (commit only when Lan asks; when she has not, leave
   the tree for review and say so). Follow the order at the end. Finish a task completely
   before the next one.
2. Test first. Each row of a test table is one red-then-green cycle. Expected values come from
   `design.md` section 7, never from the code under test.
3. Never: push; `--no-verify`; `--amend` after a failed hook; `git stash`, `git worktree`,
   `git reset --hard`, `git clean`; edit an applied migration (new numbered file only);
   touch `data/storage.sqlite`, production or `congno-*`; add a dependency without asking Lan;
   skip or delete a test to go green; print or store a secret; change what `computeKPI`
   returns; call `POST /sync/run`, `POST /imports/ecus-preview` or `POST /imports/ecus-commit`
   on the test stack (its ECUS connection is the real one).
4. Before editing an existing function: `pnpm exec codegraph callers <symbol>` for the blast
   radius (or the `codegraph_explore` MCP tool). A changed signature changes every caller and
   every mock in the same task.
5. A task is finished only when: steps done; its tests green; lint + the typecheck of the
   touched side green; the task ticked here; the bead closed; `task.md` updated (5 lines
   Done / Verify / Risk / Decision / Next); `docs/open-backlog.md` reconciled if needed;
   `pnpm bd:check` OK.
6. File content NEVER travels inside a shell command (AGENTS.md §13): write/edit tools, or a
   script written with the write tool into `.tmp/` then executed. Re-read files after editing.

## Task D1 — Verify storage + ECUS columns, narrow the migration [STRONG, no production writes]

**Goal:** replace the two open technical points of `design.md` section 9 with facts before
any code is written.

Files: none edited — investigation only, outcome written into `progress.md` (create the file).

Steps:
1. Find where declarations are physically stored server-side: trace
   `server-v4/src/modules/declarations/declarationAsyncReader.ts` and the legacy-compat shared
   sync layer to the actual table/blob. Write down the exact table/collection name, the row
   shape, and whether rows are JSON blobs or columns. This decides the migration shape.
2. Trace the Excel import commit path end-to-end: from the parsed row of `src/lib/importer.js`
   to the server write. List every choke point where the row shape is whitelisted/normalised
   (this is where `ma_hq` is dropped). Write the file:line list into `progress.md`.
3. Check ECUS documentation in the repo (`docs/ECUS_XML_MAPPING.md`, `docs/samples/`, spec
   `.kiro/specs/ecus-sync-redesign/`) for evidence whether `DTOKHAIMD` and `DTBLP` carry
   `MA_HQ`/`TEN_HQ` columns. If inconclusive, write into `progress.md` exactly what a safe
   metadata probe would be (`SELECT TOP 0` / `INFORMATION_SCHEMA.COLUMNS` on the test ECUS
   connection) — the probe itself runs ONLY if a test-ECUS read-only path already exists in
   the repo; never invent a new connection, never use production credentials.
4. Decide the migration shape (column add vs blob-shape extension) and write the decision with
   reasons into `progress.md`.

Not allowed: editing any source file; running any sync endpoint; touching the live query config.

Done when: `progress.md` answers (a) where declarations live, (b) the exact drop points of
`ma_hq` in the Excel path, (c) ECUS column evidence or its absence, (d) the chosen migration
shape — all with file:line evidence.

Difficulty: medium. Pure reading, but the reader chain is layered — follow it patiently,
do not guess.

## Task D2 — Data pipeline: migration + Excel path + catalog table + auto-enrol

**Goal:** new declarations carry `ma_hq` (and `ten_hq` when present); the office catalog
exists with seed rows; unknown codes auto-enrol.

Files (expected; adjust per task D1 findings — the adjustment itself goes into `progress.md`):
- `server-v4/src/migration/files/025_hq_offices.ts` (new migration, next free number)
- the declarations storage layer found in D1
- the Excel import commit choke points found in D1
- tests next to each touched module

Steps:
1. Red test: seed catalog rows exist after migration; table shape matches design 2.2.
2. Write migration 025: `hq_office_catalog` table + seed rows (design 2.2 — seed list below)
   + the declaration storage extension chosen in D1. Green.
3. Red test: importing an Excel fixture row with `Mã HQ = 18A3` stores `ma_hq === "18A3"`;
   a row without the column stores `""` (design table 7, Excel rows).
4. Fix the drop points found in D1 (expected: 1-3 small whitelists/normalisers). Green.
5. Red test: catalog auto-enrol — a write carrying an unknown `ma_hq`/`ten_hq` pair inserts a
   catalog row with source `ecus`, never overwrites a `seed` row's display_name, refreshes
   `raw_name` only. Green.

Seed list for the migration (provinces Golden Logistics operates in; Lan confirms in D6):
`18A3` HQ Bắc Ninh. Add the standard Tổng cục Hải quan codes for: Chi cục HQ Hà Nội,
Hải Phòng, TP.HCM, Hưng Yên, Bắc Giang, Hải Dương, Quảng Ninh, Đà Nẵng — look up the real
4-character codes from the public Tổng cục Hải quan office directory; never invent codes.
If a code cannot be verified from a public source in the repo session, seed only `18A3` and
note the rest as catalog gaps (they auto-enrol on first sight anyway — that is the design).

Not allowed: backfilling existing rows; editing migrations 001-024; changing the ECUS sync
query (that is D3 with evidence).

Done when: migration applies cleanly on a fresh test database AND on the existing test-stack
database (idempotent re-run); the three test groups above pass; nothing else changed.

Verify: `pnpm exec vitest run <touched test files> --environment node --maxWorkers=2` plus
`pnpm run typecheck:server-v4` and `pnpm run lint:server-v4`.

Difficulty: medium. The migration is small; the discipline is in not widening scope.

## Task D3 — ECUS sync path: columns + mapping (evidence-gated)

**Goal:** synced declarations carry office data when ECUS provides it.

Files: `server-v4/src/modules/declarations/ecusSyncConfig.ts` (default query), the sync row
mapping/upsert module, their tests.

Steps:
1. Gate: use task D1's evidence. If evidence says the columns do not exist or cannot be
   verified: implement tolerance only (steps 4-5, mapping defaults to empty) and stop — write
   the outcome into `progress.md` and the release note for Lan.
2. Red test: a sample sync row with `MA_HQ`/`TEN_HQ` maps to stored `ma_hq`/`ten_hq` and
   auto-enrols the catalog.
3. Extend the DEFAULT query and mapping with the two columns. Green.
4. Red test: a sample row WITHOUT the fields (old shape) still syncs exactly as before —
   no hard failure, fields default to empty.
5. Green. Write the release note into `progress.md`: the live environment's customised query
   needs the same two columns added at deploy time.

Not allowed: calling any sync endpoint on the test stack (its ECUS connection is the real one);
inventing column names not supported by evidence.

Done when: both tests pass; the tolerance path is proven by the negative test.

Verify: same as D2.

Difficulty: low-medium. Small surface, but the gate discipline matters most.

## Task D4 — Read model: per-office aggregation

**Goal:** `buildReportingReadModels` returns the `offices` array of design section 3.

Files: the aggregation module in `packages/backend-shared` (find the `loaiHinh` aggregation
first — the new one is its sibling), `server-v4/src/modules/reporting/reportingService.ts`
(the catalog lookup join), their tests.

Steps:
1. Red tests from design table 7, one row per cycle: counts, loại hình breakdown per office,
   pseudo-office `""` sorting LAST among ties, `topStaff` attribution and stable tiebreak,
   display-name resolution through the catalog with code fallback.
2. Implement the aggregation in the same pass that already computes `loaiHinh` (reuse the
   period rows — do not add a second pass over the data).
3. Wire the catalog lookup server-side: the read model carries `displayName` resolved —
   the UI never resolves names itself.
4. Check payload size impact with the test-stack data volume and write the numbers into
   `progress.md` (compare with S7 of the report-upgrade spec: bytes before/after).

Not allowed: grouping into top-5 here (that is the views' job); counting adjustments; adding
error rates (decision D2 — forbidden).

Done when: every row of the design test table passes; adjustments never counted; the payload
measurement is in `progress.md`.

Verify: `pnpm exec vitest run <touched files> --maxWorkers=2` (+ `--environment node` for the
server side), `pnpm lint`, both typechecks if both sides were touched.

Difficulty: medium. The aggregation itself is simple; the staff-attribution reuse needs the
same source the staff view uses — find it first, do not reimplement.

## Task D5 — UI: fingerprint rows in DeclCompositionPanel

**Goal:** requirement R3, pixel-consistent with the approved mockup inside the real panel.

Files: `src/components/reporting/overview/DeclCompositionPanel.jsx` (+ a small sibling module
for `assignLoaiHinhColors` if the panel grows), the overview wiring that passes read-model data
into the panel, their tests.

Steps:
1. Red tests: colour assignment helper (stable, top loại hình first colour, cyclical);
   top-5 + "Chi cục khác" grouping math (segments recomputed from sums — design 4);
   hidden entirely when `offices` is empty; pseudo-office row rendering.
2. Implement per design section 4. Tokens only, `ReportTooltipBox`, keyboard parity with the
   loại hình rows.
3. Browser pass on the test stack or story fixture: 1440/768/390 widths, light + dark +
   high-contrast, hover + keyboard focus tooltips, no horizontal scroll at 390.

Not allowed: changing the existing nhập/xuất bar or top-5 loại hình rows; new colours outside
`--ds-chart-*`; emoji; cards.

Done when: tests green; the panel with fixture data matches the mockup's idea-1 section
visually; empty-data periods render exactly as before.

Verify: `pnpm exec vitest run <touched files> --maxWorkers=2`, `pnpm lint`,
`pnpm run typecheck:frontend`.

Difficulty: medium. Grouping math and tooltip density are the fiddly parts.

## Task D6 — UI: tab "Theo hải quan" [STRONG]

**Goal:** requirement R4, the full new view.

Files: the report viewer wiring (URL state, lazy loading, registration of views — follow the
teams view exactly), a new `components/reporting/hq/` folder (view component + row/expansion
components, modules under ~800 lines), their tests.

Steps:
1. Red tests: view registration (`view=hq` opens the tab; unknown views still fall back as
   today); strip numbers from fixture; table ordering and expansion state; deep-link URL
   composition for the office (`hq` param + period) and for the staff link (reuse the staff
   view's existing focus mechanism — find it first).
2. Implement per design section 5: strip, table, expansion, links, states, footnote (R6 —
   only when the pseudo-office exists).
3. Wire the read model the way the other views consume it; verify ONE `/reporting/view` call
   pattern, no extra calls (compare S8 of the report-upgrade spec — do not regress it).
4. Browser pass: the six acceptance checks of requirements section 5.4-5.6; expansion with
   keyboard only; guest session read.

Not allowed: error-rate or KPI-deduction columns anywhere (D2); inventing a new deep-link
mechanism when the staff view already has one; cards instead of the strip.

Done when: every element of the approved mockup minus error stats is present; every link lands
on the correctly filtered target; the strip, table and expansion behave per mockup in all
three themes at 1440/768/390.

Verify: `pnpm exec vitest run <touched files> --maxWorkers=2`, `pnpm lint`,
`pnpm run typecheck:frontend`.

Difficulty: high. Largest UI surface of the spec — budget a full slice; split internally
(strip+table first, expansion+links second) if the session runs long.

## Task D7 — Office filter on the declarations page (R5)

**Goal:** the deep link target exists.

Files: the declarations page URL-state module, the toolbar filters, `declarationPageService.ts`
/ `declarationPageQuery.ts` server-side, their tests.

Steps:
1. Red tests: URL param `hq` read/write parity with `staff`; server filters rows by `ma_hq`
   case-insensitively; the deep link from D6 produces exactly the office's rows of the period.
2. Implement server filter first, then the popover control (consistent with existing filter
   popovers; search box only when over ~8 offices).
3. Browser pass: apply/remove the filter, combine with existing filters, 390px width.

Not allowed: changing the behaviour of existing filters; the `__none__` sentinel unless
trivial (design 5 — drop and note otherwise).

Done when: the deep link lands on exactly the right rows with the filter visibly applied;
existing filter tests still green.

Verify: `pnpm exec vitest run <touched files> --maxWorkers=2` (+ node environment for server
files), `pnpm lint`, typechecks of touched sides.

Difficulty: medium-low. Mostly copying an existing pattern faithfully.

## Task D8 — Acceptance + release note [STRONG, with Lan]

1. Full suite `pnpm test:safe:all` green; `pnpm lint`; both typechecks.
2. Test-stack walkthrough of the six acceptance checks of requirements section 5 with Lan's
   eyes; count records before/after; delete created test data.
3. Measure the `/reporting/view` payload before/after and write numbers into `progress.md`.
4. Show Lan the seed office list for confirmation; adjust seed display names if Lan prefers
   other wordings (migration amendment is FORBIDDEN once applied — seed corrections ship as
   the next numbered migration if the first one already ran anywhere).
5. Write the release note for Lan in plain Vietnamese: what is new, since when data exists,
   the deploy-time action for the live ECUS query (D3 step 5), how re-importing old Excel
   files fills in history.

Done when: Lan has seen the feature running on the test stack and approved, or her change
requests are captured as beads.

## Order

D1 → D2 → D3 → D4 → D5 → D7 → D6 → D8

(D7 before D6 because D6's deep links need a real target to verify; D6 is the largest task and
benefits from everything downstream already existing.)

## Progress

- [x] D1
- [x] D2
- [x] D3
- [x] D4
- [x] D5
- [x] D6
- [x] D7
- [x] D8
