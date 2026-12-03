# Requirements: KPI points by declaration date (date-effective scoring)

Today every declaration, old or new, is scored with the rule set of today. Changing a point today
changes the KPI of past months. This spec makes each declaration earn the points of the rules that
were in force on its date, like salary or tax rules that apply from an effective date.
Epic bead: `cng-ot2n`. Follow-up of `.kiro/specs/kpi-reconcile-and-rules/` (its section 4 put this
out of scope, its decision T3 is replaced here).

Words used here are the shared language of `.devin/skills/kpi-delivery-workflow/SKILL.md`
section 1, plus:

| Term | Meaning |
|---|---|
| ngày tờ khai | the registration date of a declaration: `declarations.declared_at`, `row.date` in the browser (yyyy-mm-dd) |
| lịch áp dụng (rule timeline) | the ordered list of rule snapshots that are in force, each with a start date; the server owns it |
| mốc (entry) | one item of the timeline: a start date ("Áp dụng từ ngày", or empty for "từ đầu"), the full snapshot of a rule set, who saved it and when |
| mốc gốc (baseline) | the entry without start date; it covers every date before the first dated entry |
| bị thay (superseded) | an entry that is no longer in force because a later save starts on or before its start date; it is kept for audit, never used for points |
| quy tắc của ngày D | the snapshot of the entry with the latest start date that is on or before D (the baseline when none) |

## 1. What the review found (2026-12-04, code and test stack `kpi_cutover`)

| Id | Finding | Evidence |
|---|---|---|
| F1 | Every report (screen, monthly aggregates, scheduled e-mail, guest view) is computed by one function with one rule set for all rows. | `buildReportData(rows, { rules })` in `packages/domain/src/reportingLegacyMath.js:783`; called through `packages/backend-shared/src/reporting/legacyReportingBridge.js`; rule chosen by `resolveRequestedRuleSet` in `server-v4/src/modules/reporting/reportingService.ts:580` |
| F2 | "Áp dụng từ ngày" (`ruleSet.applyFrom`) only limits the licence reconcile; it is a field of the rule set typed in the "Thông tin chung" panel, not a property of a save. | `licenseReconcilePlan.ts:129`; `RulesGeneralInfoPanel.jsx:44-55` |
| F3 | Every save already stores a full snapshot of the rule set (about 1.3 KB on the test stack; 79 snapshots in 3 days of testing). There is no record of which snapshot was in force on which date. | migration `014_kpi_rule_sets_history.ts`; probe 2026-12-04 |
| F4 | The browser computes points itself in two places: the declarations list (card and edit recalculation) and the tools of "Quy tắc KPI" (impact dialog, simulation, "Thử tính điểm"). Both use the active rule set for every row. | `useDataImporterRowPresentation.js:116`, `useDataImporterRowEditing.js:58`, `ruleImpact.js:22`, `useRulesEditorWorkflow.js:216`, `useRulesTestWorkspace.js:64` |
| F5 | The licence reconcile at import, in the tool "Đối chiếu lại kỳ này" and in the backfill uses the active rule set for every row, also for a declaration dated long ago. | `licenseReconcileService.ts:27` (`ActiveLicenseRules`, one rule set per run) |
| F6 | Deleting the active rule set silently makes the first other set active. | `planDelete` in `kpiRuleSetMutations.ts:51-63` |
| F7 | The stored monthly aggregates are invalidated when the active set id or `updatedAt` changes. | `buildStoredMonthlyAggregateFreshnessKey` in `reportingService.ts` |
| F8 | The report viewer can show the report with another rule set (`ruleId`) next to the active one. | `useReportViewerReadModel.js:85-100` |

## 2. Decisions

Decided by Lan (2026-12-04):

| Id | Decision |
|---|---|
| L1 (1A) | The **ngày tờ khai** decides which rules a declaration earns. Not the import date. |
| L2 (2A) | **Every** change of the rules in force asks "Áp dụng từ ngày nào?", default today. Declarations dated before that day keep the rules they had. |
| L3 (3A) | At go-live the past is frozen: every declaration dated before the first dated save keeps the rules in force on the day the feature goes live. The history of earlier saves is **not** replayed. |

Decided by the spec author (technical, or the direct reading of L1 to L3; change one only with a
reason written in `progress.md`):

| Id | Decision |
|---|---|
| T1 | One pure module decides which rules apply to a date, for the server and the browser: `packages/domain/src/ruleTimeline.js`. Nobody else compares dates of entries. |
| T2 | "Áp dụng từ ngày D trở đi" means **from D on, without end**: a save that starts on D supersedes every entry that starts on or after D. Entries that start before D are untouched. Same as SAP condition records, where a new validity period cuts or replaces overlapping ones (sources in design section 10). |
| T3 | Superseded entries are kept with `superseded_at` (soft) for audit; they are never used for points. |
| T4 | The baseline (L3) is written by the server inside the **first write** that changes the rules in force, from the content in force just before that write. Until then the timeline is empty and every row uses the active rule set, which is the same content. One mechanism covers production, the test stack and a fresh install. |
| T5 | The timeline lives in PostgreSQL (migration 019). In SQLite fallback mode it stays empty and the system works exactly as today. |
| T6 | The rule collection the server returns (shared-sync `kpi_rules_v2`, every write response) carries `timeline`: the entries in force, oldest first. The server ignores a `timeline` sent by a client. |
| T7 | Writes that change the rules in force take `effectiveFrom` (yyyy-mm-dd): save of the active set (also import into it and restore of one of its versions), "Đặt mặc định", "Thêm bộ mới" with set-as-default, "Khôi phục toàn bộ". Missing: today in Vietnam time (UTC+7). Not a valid date: 400. Writes to a set that is not in force add no entry. |
| T8 | The server also writes `effectiveFrom` into `applyFrom` of the set in force, so the licence reconcile of the previous spec (L3 there) keeps working unchanged. |
| T9 | Deleting the set in force is refused (409, "Hãy đặt bộ khác làm mặc định trước khi xóa bộ đang áp dụng."), because it would change the rules in force without a date (F6). |
| T10 | Reports: no `ruleId`, or `ruleId` of the active set, uses the timeline. Another `ruleId` keeps today's meaning: that set for every row ("xem thử theo bộ khác"). |
| T11 | Licence reconcile at import, in "Đối chiếu lại kỳ này" and in the backfill uses quy tắc của ngày tờ khai; the stamp is the stamp of that snapshot. The reconcile after a rule change keeps its scope (rows dated on or after D, never reviewed rows). `licenseReconcileState` does not change. |
| T12 | In "Quy tắc KPI", when the set being edited is in force, "điểm hiện tại" of a row is computed with quy tắc của ngày tờ khai; "bản đang sửa" is the draft. For a set that is not in force everything stays as today. |
| T13 | The date is chosen in the save dialog, not in "Thông tin chung" any more; that panel shows "Đang áp dụng từ dd/mm/yyyy" read-only. |
| T14 | A start date in the past is allowed, with a warning that names how many declarations change. A start date in the future is allowed (rules announced in advance). No lock date in this spec (see section 4). |
| T15 | The three `computeKPI` implementations keep their signatures: callers resolve the rule of the row first and pass it in. |
| T16 | A browser row without a valid date uses the rules of today (Vietnam time). Reports already skip such rows. |

## 3. Requirements

"SHALL" is mandatory. Ids are used by `tasks.md`.

### R1 One rule decides the rules of a date (T1)

1. `ruleTimeline.js` SHALL export pure functions (no clock, no network, no storage; `today` and
   `now` are parameters) to: normalise a timeline, find the entry of a date, plan which entries a
   new start date supersedes, apply a planned entry to a timeline (for previews), build a key that
   changes whenever the timeline changes, list periods for display, and compute today in Vietnam
   time from a `Date`.
2. For a date D the entry found SHALL be the entry with the latest start date on or before D; the
   baseline when no dated entry qualifies; the earliest entry when there is no baseline and D is
   before every start date; none when the timeline is empty or D is not a valid yyyy-mm-dd.
3. Planning a start date D SHALL supersede exactly the entries in force whose start date is on or
   after D (T2). The baseline is never superseded.
4. Results SHALL match the test tables of design section 3.

### R2 The server keeps the timeline (T3 to T9)

1. Migration 019 SHALL create the table of design section 2. The database SHALL refuse two entries
   in force with the same start date and two baselines in force.
2. Each write of T7 SHALL, in the same transaction as the rule write: create the baseline if the
   timeline has no entry in force (T4), supersede the entries planned by R1.3, add one entry with
   the snapshot now in force, the start date, the action, the user and the time.
3. A write with an `effectiveFrom` that is not a valid date SHALL fail with 400
   `invalid_effective_from` and "Ngày áp dụng không hợp lệ." and write nothing.
4. The collection returned by every read and every write SHALL carry `timeline` (T6).
5. Deleting the set in force SHALL fail with 409 `active_rule_set` (T9) and write nothing.
6. In SQLite mode every write SHALL behave as today and `timeline` SHALL be an empty list (T5).

### R3 Reports use the rules of the declaration date (L1, T10)

1. `buildReportData` SHALL accept `ruleTimeline`. When it is not empty, the points, the licence count
   and the licence snapshot of each row SHALL be computed with quy tắc của ngày tờ khai; otherwise
   with `rules` as today.
2. The reporting service SHALL pass the timeline for a report without `ruleId` or with the `ruleId`
   of the active set, and SHALL NOT pass it for another `ruleId`.
3. A stored monthly aggregate SHALL be stale when the timeline key differs from the one it was
   built with.
4. The report view response SHALL say which mode it used (`ruleMode: 'timeline' | 'single'`) and how
   many entries cover the period of the report (`rulePeriodsInRange`).

### R4 Licence reconcile uses the rules of the declaration date (T11)

1. Import, "Đối chiếu lại kỳ này" and backfill SHALL reconcile each row with quy tắc của ngày tờ
   khai and stamp it with the stamp of that snapshot.
2. With an empty timeline every reconcile SHALL behave exactly as today.

### R5 The browser uses the rules of the declaration date (T12, T15, T16)

1. The client collection SHALL keep `timeline` (normalised by R1) through `normalizeCollection`.
2. The KPI shown and recalculated in the declarations list SHALL use quy tắc của ngày tờ khai.
3. In "Quy tắc KPI", for the set in force: the impact dialog SHALL compare the timeline of today with
   the timeline after the planned save (rows dated before the chosen day do not change); the
   simulation and "Thử tính điểm" SHALL use quy tắc của ngày tờ khai for "điểm hiện tại".

### R6 Asking the date (L2, T7, T13, T14)

1. Saving the set in force SHALL go through the impact dialog, which SHALL have a required field
   "Áp dụng từ ngày", default today, and recompute the impact when the date changes.
2. When the date is before today the dialog SHALL say: "Điểm KPI của N tờ khai từ dd/mm/yyyy đến
   nay sẽ thay đổi." (N from the impact). When it supersedes entries it SHALL say: "Lần lưu này
   thay quy tắc đang áp dụng từ dd/mm/yyyy." (the earliest superseded start date).
3. "Đặt mặc định" SHALL open the same dialog (impact of making that set in force from the day).
4. Restoring a version of the set in force, importing a JSON file into it and "Khôi phục toàn bộ"
   SHALL ask the date in their confirmation (no impact table).
5. "Thông tin chung" SHALL show "Đang áp dụng từ dd/mm/yyyy" (or "Đang áp dụng từ đầu") for the set
   in force and SHALL NOT have an editable date any more.
6. The button "Xóa" SHALL be disabled for the set in force with the reason as its title.
7. The message after saving SHALL name the start date ("Đã lưu … Áp dụng từ dd/mm/yyyy.").

### R7 Seeing the timeline

1. The history panel SHALL show "Lịch áp dụng": one line per entry in force, newest first: "Từ
   dd/mm/yyyy" (or "Từ đầu") "đến dd/mm/yyyy" (or "nay"), set name, version, who, when.
2. The rule selector of the report viewer SHALL label the active set "… (theo ngày tờ khai)".

### R8 Quality

1. Every behaviour change ships with tests; expected values come from the tables of `design.md`.
2. `pnpm lint` 0 errors, both typechecks, `pnpm test:safe:all` and `pnpm run build:safe` green at the
   end (task D3).
3. The API acceptance script and the browser acceptance of tasks D1 and D2 pass on the test stack and
   leave its data as they found it.

## 4. Out of scope

- Replaying the history of saves before go-live (Lan chose 3A, not 3B).
- A lock date ("chốt sổ", like "No Retro Processing Prior To" in Workday payroll) that forbids start
  dates before a closed period. Proposed as a follow-up; open a bead in task D3.
- Different rules per team, per staff member or per company.
- Merging the three `computeKPI` implementations (F7 of the previous spec).
- Exporting or restoring the timeline in the JSON backup of the rule collection.
