# Requirements: KPI reconcile on the server and the "Quy tắc KPI" screen

Spec for two things that belong together: (1) the server applies the licence-exclusion rules of
"Quy tắc KPI" to every declaration and stores the result, and (2) the "Quy tắc KPI" screen is
rebuilt. It replaces task 3.5 of `.kiro/specs/ui-refresh-2026` (a colour-token refresh only).
Epic bead: `cng-6y3v`.

Words used here are the shared language of `.devin/skills/kpi-delivery-workflow/SKILL.md`
section 1, plus:

| Term | Meaning |
|---|---|
| mã giấy phép gốc (source codes) | every licence code of a declaration as it came from ECUS or Excel (`declaration_license_codes`, all rows) |
| loại trừ (excluded) | a source code that earns no KPI point: `declaration_license_codes.is_excluded = true` |
| đối chiếu (reconcile) | applying the exclusion rules of the active rule set (`license.exclude.codes`, `license.exclude.agencies`) to the source codes of a declaration and storing: the excluded flags, `license_count`, and a stamp |
| dấu đối chiếu (stamp) | text stored on the declaration saying which rule version produced the stored exclusion: `<ruleSetId>@<updatedAt>`, or the literal `manual` |
| bộ quy tắc đang áp dụng (active rule set) | the set whose id is `activeId` of the rule collection |
| đã rà soát (reviewed) | `declarations.reviewed = true`; such a row is never changed by a reconcile |

## 1. What the review found (2026-12-01, test stack `kpi_cutover`, and code)

| Id | Finding | Evidence |
|---|---|---|
| F1 | Reconcile exists only in the browser and only for rows loaded in the page. On the test stack the menu said 375 declarations and it processed 104. | `src/components/dataImporter/useDataImporterLicenseExclusions.js`; `filteredKeys` in `useDataImporterResultRows.js:235-240`; probe `.cutover/probe-reconcile-save.mjs` |
| F2 | The server never applies the exclusion rules. A declaration pulled from ECUS is stored with every code counted. Excel rows are reconciled by the wizard in the browser (`src/lib/importer.js:341-579`), ECUS rows are not. | `mapImportedDeclaration` in `server-v4/src/modules/declarations/declarationsImportService.ts:312-399` only reads `license_excluded_codes` from the incoming row |
| F3 | **FIXED 2026-12-01 (bead `cng-elb1` follow-up, see `progress.md`).** The report over-counted the *number of licences* (column "Giấy phép" and its totals) of a declaration whose licence codes are all excluded and that was never reconciled: `computeLicenseSnapshot` found no included code and fell back to the stored raw count. Checked through the real `buildReportData`: such a row showed `licenses: 1` (expected 0). **Its KPI points were already right** (`kpi` is computed by `computeKPI` on the stored row and skips excluded codes); an earlier note that said the points were too high was wrong. The fix: when a row has source codes, the count is the number of included codes. Regression tests: `tests/licenseSnapshotAllExcluded.test.js`. | `packages/domain/src/licenseSummary.js` (end of `computeLicenseSnapshot`); `packages/domain/src/reportingLegacyMath.js:991-1009` |
| F4 | Until 2026-12-01 a reconcile could not be saved: "Lưu chỉnh sửa" sent one 105 KB request and the server answered 413. In the first 200 rows of the test stack, 51 had licence codes and none had a stored exclusion. Fixed in bead `cng-elb1` (batches of at most 60 KB, changes only). | `src/lib/declMutationStore.js` (`splitDeclPatchBatches`); probe above: PATCH 200, 12,965 bytes, 94 rows |
| F5 | Saving a rule set says "và tính lại KPI từ <ngày>" but nothing is recalculated: the date only goes into the audit entry. | `src/lib/rulesMutations.js:64-73`; `useRulesEditorWorkflow.js:295-315` |
| F6 | Reports use one rule set for the whole report (the active one, or the one asked for with `ruleId`). `applyFrom` does not select rules by declaration date. | `server-v4/src/modules/reporting/reportingService.ts:215`, `580-589` |
| F7 | KPI points are computed in three places with separate code: `packages/domain/src/reportingKpiComputation.js` (reports), `src/lib/rules.js` (list, simulation, test tab), `src/lib/importer.js` (Excel wizard). | `git grep -n "export function computeKPI"` |
| F8 | "Quy tắc KPI" screen: four panels stacked in one card; the three editors are cards that open one at a time; the simulation shows two totals and a difference; 94 raw palette classes and `backdrop-blur` in `rules-editor/*`; an "Áp dụng từ ngày" text input typed as yyyy-mm-dd. | `src/components/RulesEditor.tsx`, `src/components/rules-editor/*` |
| F9 | The "Lưu chỉnh sửa" button of the declarations list is enabled when nothing changed and then says "Không có thay đổi nào cần lưu." | probe above, second run |

## 2. Decisions

Decided by Lan (2026-12-01):

| Id | Decision |
|---|---|
| L1 | The server reconciles automatically: when declarations are imported from Excel, when they are synchronised from ECUS, and when the active rule set is saved. Nobody has to press a button for normal work. |
| L2 | A declaration shows one of three states: "Đã đối chiếu", "Cần đối chiếu lại", "Không có giấy phép". Only "Cần đối chiếu lại" is made prominent. |
| L3 | When the active rule set changes, only declarations dated on or after its "Áp dụng từ ngày" are reconciled again, and reviewed declarations are never changed. An empty date means every declaration that is not reviewed. |
| L4 | The manual tool stays as "Đối chiếu lại kỳ này" (preview first, then apply) for the period shown in the list. |
| L5 | This spec also delivers the new "Quy tắc KPI" screen; finishing it ticks task 3.5 of `ui-refresh-2026`. |

Decided by the spec author (technical; change them only with a reason written in `progress.md`):

| Id | Decision |
|---|---|
| T1 | One pure module decides exclusion for every caller: `packages/domain/src/licenseReconcile.js`. It delegates the matching of codes and agencies to `computeLicenseSnapshot`, so the stored result and the report can never disagree. |
| T2 | A stamped declaration is trusted: reports and the list use its stored included and excluded codes and do not apply the rules of today to it. An unstamped declaration is computed live with the rules, as today (with F3 fixed). This is what freezes reviewed rows and rows before "Áp dụng từ ngày" (L3). |
| T3 | Only exclusion is frozen. Points per licence code, base points and item points are still taken from the rule set of the report for every row (F6). Date-effective scoring is out of scope (section 4). |
| T4 | A licence field edited by hand (`PATCH /api/v4/declarations/:id` or the bulk patch) stamps the row `manual`. A reconcile skips `manual` rows unless the user ticks "Đối chiếu lại cả N tờ đã sửa tay giấy phép" (same pattern as "Áp dụng lại cho tờ khai" in "Gán MST"). |
| T5 | PostgreSQL only. In SQLite fallback mode the new routes answer 501 `not_supported` with "Đối chiếu trên máy chủ chỉ dùng được khi máy chủ chạy PostgreSQL." and imports work as before. |
| T6 | A declaration without source codes is never touched by a reconcile (its `license_count` typed by hand stays). |
| T7 | The three KPI implementations (F7) stay three; each gets the same test table. Merging them is out of scope. |
| T8 | The browser reconcile (`useDataImporterLicenseExclusions.js`) is deleted once the server tool is in the list (task C2). |

Closed decision:

| Id | Question | Outcome |
|---|---|---|
| O1 | Fixing F3 lowers the licence *count* shown in reports of past months for the affected declarations (KPI points do not change). | Lan asked for the fix on 2026-12-01; it is done. On the test stack `.cutover/measure-license-fallback.mjs` reports 0 affected rows (the 94 rows that were affected had been reconciled by the acceptance of bead `cng-elb1` earlier that day). |

## 3. Requirements

Each requirement has an id used by `tasks.md`. "SHALL" is mandatory.

### R1 One rule decides exclusion

1. The module `licenseReconcile.js` SHALL export pure functions (no clock, no network, no storage)
   for: reconciling a list of source codes against a rule set, building the stamp of a rule set,
   and deciding the state of a declaration (design section 3).
2. For the same source codes, agency text and rule set, the excluded codes SHALL equal
   `computeLicenseSnapshot(...).excludedCodes`.
3. `computeLicenseSnapshot` SHALL return `includedCount = 0` when the row has source codes and
   all of them are excluded and no manual count is set (F3; already true since 2026-12-01, keep
   it so).
4. For a stamped row (`licenseReconciled === true`), `computeLicenseSnapshot` and every `computeKPI`
   (F7) SHALL use the stored included and excluded codes and SHALL NOT exclude or re-include a
   code because of the rule set passed in (T2).
5. For an unstamped row the three `computeKPI` implementations SHALL return what they return today,
   except rows of F3.

### R2 The server stores the result

1. Migration `018` SHALL add `license_reconciled_at` and `license_rule_stamp` to `declarations`.
2. Every read of declarations by the API SHALL return `licenseRuleStamp`, `licenseReconciledAt`,
   `licenseReconciled` (true when the stamp is not empty) and `licenseReconcileState`
   (`none`, `current`, `frozen`, `manual`, `stale`; design 3.3).
3. A reconcile SHALL, in one transaction per batch: rewrite the excluded flags of the declaration,
   set `license_count` to the number of included codes, set the stamp and the time, and write one
   event `license_reconcile` per changed declaration with the codes before and after.
4. A reconcile SHALL never change a reviewed declaration, a deleted declaration, a declaration
   without source codes, or (unless asked, T4) a declaration stamped `manual`.

### R3 Reconcile happens by itself (L1)

1. Excel import and ECUS synchronisation SHALL reconcile every declaration they insert or update,
   before the response is sent. New rows SHALL already carry the right excluded codes in the
   preview of the wizard.
2. The import result SHALL carry `licenseReconcile: { checked, changed, skippedReviewed,
   skippedManual, failed }`; a failure of the reconcile step SHALL NOT fail the import: the rows
   stay "Cần đối chiếu lại" and `failed` holds a Vietnamese sentence.
3. Saving, activating or restoring the active rule set SHALL reconcile again the declarations of
   L3 and return the same summary. Saving a set that is not active SHALL NOT reconcile.
4. Editing a licence field of a declaration by hand SHALL stamp it `manual` (T4).
5. If no rule set can be read, imports SHALL work as today and report
   `failed: "Chưa đọc được bộ quy tắc KPI nên chưa đối chiếu giấy phép."`.

### R4 Manual tool (L4)

1. `POST /api/v4/declarations/reconcile/preview` SHALL return counts and up to 200 sample rows for
   a date range or a list of keys, without writing.
2. `POST /api/v4/declarations/reconcile` SHALL apply the same plan and SHALL refuse with 409
   `preview_stale` when the number of rows to change differs from `expectedWillChange`.
3. Both need the permission to edit declarations (`importEdit` or `accountManage`); a guest gets
   401, a user without the permission 403, with Vietnamese messages.
4. Ranges are processed in batches of 500 declarations; a range of 10,000 declarations SHALL
   finish without a request above 100 KB and without loading every declaration in the browser.

### R5 The declarations list

1. A column "Đối chiếu" SHALL show the state (design 6.1); the filter "Cần đối chiếu lại" and a
   summary card with its count SHALL exist beside "Chưa gán nhân viên"; the URL parameter
   `needsReconcile=1` SHALL restore the filter and SHALL survive the automatic reloads of the
   list (same mechanism as `noStaff=1`, bead `cng-bsed`).
2. The menu "Công cụ" SHALL offer "Đối chiếu lại kỳ này" instead of "Đối chiếu KPI tự động": a
   dialog shows the preview (counts, a table of changes, the reasons for rows left alone), the
   checkbox of T4 (off by default) and one primary button "Đối chiếu lại N tờ khai". The success
   message appears only after the server confirmed and states the real numbers.
3. The wizard result (Excel and ECUS) SHALL show one line with the reconcile summary of R3.2.
4. "Lưu chỉnh sửa" SHALL be disabled when there is no pending change (F9).
5. Guests and read-only users see the column and the filter, not the tool.

### R6 The "Quy tắc KPI" screen (L5)

1. Layout: one page, no stacked cards. Left: the list of rule sets with the badges "Đang áp dụng"
   and "Chưa lưu". Right: the editor of the selected set in three sections that are all visible
   and editable in place ("Nhóm loại hình", "Giấy phép", "Thưởng C/O"), then "Áp dụng". At 390px
   the list becomes a select above the editor. First editable control within 220px of the top at
   1440x900.
2. Every feature of today stays (design 7.1 lists them); every existing `data-testid` stays.
3. A bar fixed to the bottom of the editor SHALL show the number of unsaved changes, "Xem thay
   đổi", "Hoàn tác" and the primary button "Lưu". "Xem thay đổi" lists each changed field with the
   value before and after.
4. Before saving the active set, a dialog SHALL show the impact: per staff member and per team,
   KPI before, after and the difference, for the declarations in the browser cache, sorted by
   the size of the difference; and, from the server, how many declarations will be reconciled
   again from "Áp dụng từ ngày" and how many are kept (reviewed, edited by hand, before the date).
5. After the save the message SHALL state what the server did ("Đã lưu bộ quy tắc X. Đã đối chiếu
   lại N tờ khai từ dd/mm/yyyy, M tờ đổi số giấy phép.") and never claim a recalculation that did
   not happen (F5). If the reconcile step failed the message says so and names the tool of R5.2.
6. "Áp dụng từ ngày" is a date field shown as dd/mm/yyyy.
7. The section "Giấy phép" SHALL show, for the saved active set, how many declarations in the
   cache have at least one excluded code, with a link to the list filtered by that state.
8. Warnings (not blocking) SHALL be listed above the save bar: a type code in two groups; a type
   code that appears in declarations and belongs to no group; a licence code both excluded and
   given points; an agency exclusion without codes.
9. The tab "Lịch sử phiên bản" SHALL let the user compare a stored version with the one before it
   (same change list as 3). The tab "Kiểm thử" keeps its behaviour.
10. Tokens, copy, focus and accessibility follow `.devin/skills/kpi-ui-craft/SKILL.md`; no raw
    palette class, `transition-all` or `backdrop-blur` remains in `RulesEditor.tsx` and
    `rules-editor/*`.
11. Read-only users and guests see everything and can run the test tab; no write control is
    enabled; no request fails.

### R7 Quality

1. Every new pure function has a test table; every new route has route tests (200, 401, 403, 409,
   501 in SQLite mode); the PostgreSQL store is tested with a fake pool.
2. Errors shown to users are Vietnamese sentences that say what to do next.
3. No dependency is added. No migration before 018 is edited. Files stay under 800 lines.
4. Real acceptance (group E) runs against the test stack and in a real browser, prints the row
   counts before and after, deletes what it created, and its output is pasted into `progress.md`.

## 4. Out of scope

- Date-effective scoring (choosing base, item and licence points by the declaration date).
  Follow-up bead to open in task E3.
- Merging the three `computeKPI` implementations (F7).
- The client writes of `decl_history_v1` and `audit_logs_v1` that answer 404 (bead `cng-3tx`).
- Who made a declaration (spec `.kiro/specs/ecus-operator-attribution/`).
- Changing how C/O bonus or item tiers are computed.
