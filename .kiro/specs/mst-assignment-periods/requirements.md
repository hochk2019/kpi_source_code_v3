# Requirements: MST assignment periods (Gán MST theo giai đoạn)

Spec for the "Gán MST" tab of the page "Gán MST và Đại lý": backend and interface. It replaces
task 3.3 of `.kiro/specs/ui-refresh-2026` (which was a colour-token refresh only). The "Đại lý HQ"
tab keeps its behaviour and only gets the token refresh (R11).

Words used here are the shared language of `.devin/skills/kpi-delivery-workflow/SKILL.md`
section 1, plus:

| Term | Meaning |
|---|---|
| giai đoạn (period) | one row of `mst_assignments`: an MST, a date range, a person for import declarations, a person for export declarations, a team |
| chờ gán (pending) | an MST whose periods never had a person |
| chuyển giao (handover) | giving an MST to other people from a date: the running period ends the day before, a new period starts |
| áp dụng lại (re-apply) | rewriting the assignee stored on declarations so it matches the periods |
| người phụ trách (assignee) | the staff name stored on a declaration (`staff_name_snapshot`) |

## 1. What the review found (2026-11-28, test stack `kpi_cutover`)

| Id | Finding | Evidence |
|---|---|---|
| F1 | The assignee of a declaration is computed in the browser only. The server import pipeline never reads `mst_assignments`. Excel rows get an assignee because the wizard calls `getMSTFor`; rows pulled by the server from ECUS do not. | `src/lib/importer.js:431`; no reference to mst assignments in `server-v4/src/modules/declarations/declarationsImportService.ts`, `declarationsImportPlan.ts`, `declarationsEcusSyncService.ts`. Read from code; no live ECUS sync was run to confirm. |
| F2 | New MSTs met during an import are not added to the list. The old code (`ensureMSTEntriesForDeclRows`) was deleted as dead code (bead `cng-ebm`); only a preview helper is left. | `src/lib/declWriteStore.js:31-80`; DB: 24 MSTs appear in declarations and not in `mst_assignments`, and exactly those 24 declarations have no assignee |
| F3 | Periods may overlap. The only guard is a unique index on `(tax_code, valid_during)` (identical ranges). | migration 015; `planChanges` in `mstAssignmentChanges.ts` |
| F4 | Two different rules decide which period a date belongs to. The browser falls back to the nearest earlier period, even an ended one. The server `GET /resolve` ignores the end date. | `getMSTFor` in `src/lib/mstAssignments.js:343-398`; `resolveAssignment` in `MstAssignmentsRepository.ts:36-61` |
| F5 | Changing a period never touches stored declarations (the assignee is a snapshot taken at import). | DB: 2 declarations record a different person than the period that contains their date |
| F6 | Per-MST history can lose entries: the server reads the newest 500 events of the whole table, then filters by MST in memory. | `listHistory` in `mstAssignmentsService.ts`; DB already holds 414 events |
| F7 | Interface: at 1440x900 the first table row starts at 926px (target 220px, UI skill section 3). Three stacked filter panels, four export buttons, a "Lưu" for the whole table, the status column is cut off, English labels ("Import XLSX", "Lead-view"), 148 raw palette classes, a "Lịch sử" tab that only says the feature is coming. | screenshot taken during the review; `MstHqContainer.tsx` |

## 2. Decisions

Decided by Lan on 2026-11-28:

| Id | Decision |
|---|---|
| L1 | An MST met during an import (ECUS or Excel) that is not in the list is added automatically as "Chờ gán". Its declarations have no assignee until someone assigns the MST. |
| L2 | A declaration whose date is outside every period of its MST has no assignee and waits. No fallback to another period. |
| L3 | After a period changes, stored declarations change only when the user confirms, after seeing how many are affected. Declarations edited by hand or already reviewed are never changed. |
| L4 | Periods of one MST never overlap. A handover from day X ends the running period on day X-1. |
| L5 | Adding or assigning an MST is one dialog that assigns the person(s) and the agency together (2026-11-29). The person is required — an MST leaves "Chờ gán" only when it has a person. The agency is optional; a missing one shows the light label "Chưa có đại lý" so it can be filled in later. |
| L6 | (2026-11-30, after D8) The tab "Đại lý HQ" is the catalog of customs agencies: add, edit, delete, import. An agency has a tax code, a full name and a short name. Assigning agencies to customer MSTs happens only in the tab "Gán MST". This replaces the "behaviour does not change" part of R11. |
| L7 | (2026-11-30) A customer MST may have several agencies. |
| L8 | (2026-11-30) The text shown on declarations, in reports and in KPI rules is the short name; without one, the shortened full name ("Công ty TNHH FC LOGISTICS Việt Nam" gives "FC LOGISTICS"). |
| L9 | (2026-11-30) While an agency is assigned to an MST its short name is locked; full name and tax code stay editable. Deleting an assigned agency is refused, with the number of MSTs. |
| L10 | (2026-11-30) The tax code is required for a new agency. Old names moved into the catalog are marked for review until completed. |
| L11 | (2026-11-30) The Excel import of "Gán MST" also imports agencies, given by agency tax code or by short name. In the dialog the agency is picked from a list; a link leads to "Đại lý HQ" to add a missing one first. |

Decided by the spec author (technical or low-risk defaults; Lan may overrule any of them):

| Id | Decision |
|---|---|
| T1 | Permissions do not change: `mstEdit` or `accountManage` to write; any logged-in user reads; guests read when `KPI_V4_PUBLIC_VIEWER=true`. |
| T2 | Re-apply never clears an assignee. A declaration that would end up with no assignee is counted and left as it is. |
| T3 | A pending MST created by an import is one period with no persons, no start date ("từ đầu") and no end date. Assigning it fills that period or splits it at the chosen date. |
| T4 | Only MSTs of 10 or 13 digits are registered automatically; `9999999999998` ("Không có MST") never is. |
| T5 | No new table. `mst_assignments` gets one column (`origin`) and one overlap guard. Declarations get no new column: "edited by hand" is read from `declaration_events`. |
| T6 | The existing write endpoint `POST /api/v4/mst-assignments/batch` stays the only way to write periods. The browser composes the changes of a handover; the server and the database refuse overlaps. |
| T7 | Suggesting a person for a new MST (by agency, by workload) is not in this spec. |
| T8 | New endpoints work in PostgreSQL mode only. In SQLite fallback mode writes answer 501 as today and the new reads answer 501 with a Vietnamese message. |
| T9 | Agencies have no periods in this spec: one current value per MST through the existing hq-agencies mechanism (`tax_code_agency_bindings`). Period-based agency history is future work if practice demands it. |
| T10 | The unified assign dialog writes sequentially: the agency binding first (idempotent save through the existing hq-agencies write path), then the person periods through `/batch`. Both outcomes are reported inside the dialog; a failed part is retried without re-entering the other. Retries are safe because the agency save is idempotent and period changes are recomposed from fresh data. |
| T11 | The agency field of the dialog is pre-filled from the agency names seen in the MST's declarations as a suggestion only — never registered automatically, because declaration agency names are free text. The company field is pre-filled the same way. Since L6 the suggestion is pre-selected only when it is a label of the catalog. |
| T12 | The catalog is one new table, `customs_agencies`. The link to the agencies of an MST stays text: `tax_code_agency_binding_agents.agent_name_normalized` equals `customs_agencies.label_normalized`. No id column is added to the bindings: declarations (`agency_text`) and KPI rules already key on the text, and L9 keeps that text stable while it is used. |
| T13 | The server computes the label when an agency is created or, while unassigned, edited. The browser shows the same computation as a preview (one shared pure function). |
| T14 | The server refuses an agency name on an MST that is not a label of the catalog (`hq_agency_unknown`) and stores the catalog's spelling. |
| T15 | Catalog endpoints follow T8 (PostgreSQL only; 501 with a Vietnamese message in SQLite fallback mode, where T14 is not enforced). |
| T16 | Import in "Gán MST" writes periods first (one atomic batch, as before), then the changed agencies in one `upsertHQAgencies` call; a failed agency part is reported and retried without re-importing periods. |

Interface features removed on purpose (Lan may ask to keep any of them):

| Removed | Replaced by |
|---|---|
| "Lead-view rút gọn" panel | the numbers strip (R7.2) and the team filter |
| "Bộ lọc lịch sử thay đổi" panel and its saved favourites | history inside the MST panel (R8.4) and the filter "Thay đổi trong 7 / 30 ngày" |
| "Lưu bộ lọc nhân viên" favourites | filters live in the URL; a bookmark reopens the same view |
| Checkbox "Gom theo MST" | the table is always one row per MST |
| Editing cells in the table and one "Lưu" for the whole table | each action is a dialog that saves at once (R9) |
| Dragging column widths | fixed widths; showing and hiding columns stays |
| Button "Xem toàn màn hình" in each company cell | truncated text with the full name in a tooltip |
| The "Lịch sử" page tab (placeholder) | history inside the MST panel |

## 3. Requirements

Every acceptance criterion is checked by a test or by the acceptance script named in `tasks.md`.

### R1 One rule decides the assignee

1.1 Input: MST, declaration date, direction (import or export). The assignee is the import
person (export person for an export declaration) of the period whose range contains the date.
Both ends are inclusive. An empty start means "from the beginning"; an empty end means "still
running".

1.2 No assignee (staff and team stay empty) when: no period contains the date; the date is
missing; the MST is unknown; the person for that direction is empty. No fallback (L2).

1.3 The team is the team of that person in the active team roster. If the person is not in the
roster, the team stored on the period.

1.4 If old data has several periods containing the date, the one with the latest start wins.

1.5 The server (import, `GET /resolve`, re-apply) and the browser (`getMSTFor`) follow this rule
and the same table of cases (design section 3.1).

### R2 The server assigns at import, for both sources

2.1 ECUS (manual and scheduled) and Excel: while the import plan is built, a row with an empty
staff name gets staff and team by R1. Preview and commit show the same result.

2.2 A row whose file already carries a staff name keeps it.

2.3 An existing declaration with an assignee is never changed by an import; a reviewed
declaration is never changed (both are today's behaviour and must stay).

2.4 The Excel wizard checkbox "Tự gán nhân viên theo bảng gán MST" is sent to the server. Off:
no resolution. ECUS always resolves. The wizard no longer assigns in the browser.

2.5 The preview summary carries: rows left without an assignee, and the new MSTs (count and up
to 50 codes). The review step shows both in Vietnamese.

### R3 New MSTs are registered automatically (L1)

3.1 After a successful commit (ECUS or Excel), every MST of the committed rows that has no period
at all gets one pending period (T3) with `origin = 'import'` and the company name of the
declaration.

3.2 Only valid MSTs (T4). Skipped ones are counted in the result.

3.3 A failure of the registration never fails or undoes the import. The result says the
registration failed; the next import or the tool of 3.6 retries. Registration is idempotent.

3.4 Each registered MST gets one history entry ("Tự thêm từ import ECUS", "Tự thêm từ import
Excel", "Tự thêm khi quét tờ khai").

3.5 The commit result and the wizard result panel show "Đã thêm N MST mới vào danh sách chờ gán"
with a link to the Gán MST tab filtered on "Chờ gán".

3.6 A tool "Quét MST từ tờ khai" registers the MSTs of stored declarations that are missing
from the list (this fixes the 24 of F2 and any production backlog).

### R4 Periods never overlap (L4)

4.1 A save is refused with 409 `mst_period_overlap` when a new period, or a period whose dates
change, overlaps another period of the same MST. The message is Vietnamese and names the MST and
both ranges.

4.2 The database refuses the same thing (a trigger), whatever code wrote the row.

4.3 A handover from day X is one save: the period containing X ends on X-1 and a new running
period starts on X (cases in design section 3.3).

4.4 The migration does not change existing rows. Old overlaps are shown as "Xung đột" and can
be fixed from the interface (changing only the persons of such a period is still allowed).

4.5 Saving the team roster and syncing company names keep working, also on MSTs with old
overlaps.

### R5 Re-apply to stored declarations (L3)

5.1 After a save that changes the persons or the dates of periods, the interface shows how many
stored declarations of those MSTs record another assignee than R1 gives, with up to 50 examples.
Nothing changes before the user confirms.

5.2 Confirming changes staff and team only for declarations that are: not deleted; not reviewed;
never had their staff edited by hand (no `manual_patch` event on field `nhan_vien`); and for
which R1 gives a non-empty assignee different from the stored one.

5.3 A declaration for which R1 gives no assignee is never changed (T2); the preview counts them.

5.4 Every changed declaration gets a history event (`mst_reapply`, before and after, actor), so
the change shows in the declaration's own history.

5.5 The same preview and confirm is available at any time from the MST panel.

5.6 Writing needs the permission of T1. If the data changed between preview and confirm, the
server answers 409 `reapply_stale` and nothing changes.

### R6 History is complete per MST

6.1 The history of one MST is read with a filter in SQL; an MST with few changes shows all its
entries whatever the size of the table (F6).

### R7 The list (tab "Gán MST")

7.1 One row per MST. Columns: MST, Công ty, Phụ trách nhập, Phụ trách xuất, Tổ, Trạng thái,
Áp dụng từ, Giai đoạn (count), Tờ khai (total and how many without assignee), Đại lý HQ.

7.2 A numbers strip above the toolbar: Tất cả, Chờ gán, Thiếu người, Hết giai đoạn, Xung đột.
Each number is a button that filters the table, and says so in its accessible name. A further
number "Tờ khai chưa có người phụ trách" is a link to the Tờ khai list filtered on rows without
staff.

7.3 States (one per MST, computed, never typed; the first rule that matches wins):

| State | Label | Rule |
|---|---|---|
| conflict | Xung đột | two periods overlap |
| pending | Chờ gán | no period has a person |
| expired | Hết giai đoạn | some period has a person, none contains today |
| partial | Thiếu người nhập / Thiếu người xuất | the period containing today has exactly one of the two persons |
| assigned | Đã gán | the period containing today has both persons |

7.4 One toolbar row: search (MST, company, person), "Bộ lọc" popover (Nhân viên, Tổ, Nguồn,
Thay đổi trong), "Hiển thị" popover (columns, rows per page), "Công cụ" menu (R10), primary
button "Thêm MST". Selecting rows shows a bulk bar with "Gán nhân viên".

7.5 Search, filters, state, page, the open MST and the page tab live in the URL.

7.6 At 1440x900 the first table row starts within 220px of the top of the content area.

7.7 When declarations contain MSTs that are not in the list, a one-line notice says how many and
offers "Quét MST từ tờ khai" (R3.6).

7.8 The Đại lý HQ column shows the current agency of the MST (L5). An MST without one shows the
light label "Chưa có đại lý" — it is not a state of 7.3, never blocks anything, and is not part
of the numbers strip.

### R8 The MST panel

8.1 Clicking a row opens a panel on the right with the MST, the company and the state. The list
stays visible behind it at 1440 wide; below 1024 the panel takes the full width.

8.2 Periods as a vertical timeline, newest first. Each period: range ("01/01/2026 → nay"),
Nhập, Xuất, Tổ, number of declarations in the range and how many have no assignee.

8.3 Gaps between periods and the time after the last ended period are shown as "Không có người
phụ trách" with their range and declaration count.

8.4 Below the timeline: the history of this MST (time, actor, what changed), newest first.

8.5 Actions in the panel: Chuyển giao, Sửa giai đoạn, Kết thúc giai đoạn, Xóa giai đoạn, Áp dụng
lại cho tờ khai.

8.6 Below the state header, an agency section shows the current agency and the company of the
binding, or the light label "Chưa có đại lý" (L5). Its action opens the unified dialog of 9.2 in
agency mode (persons untouched).

### R9 Actions save at once, after the server confirms

9.1 "Thêm MST": one unified dialog (L5) — MST, company, persons, start date, and agency
(optional). Typing an existing MST opens its panel instead.

9.2 "Gán cho MST" (a pending MST, from its row or its panel): the same unified dialog — persons
and "Áp dụng từ" (choices: "Từ đầu", "Từ tờ khai đầu tiên dd/mm/yyyy", or a date), plus agency
(optional) and company, both pre-filled as suggestions (T11). Saving writes both parts (T10);
the MST leaves "Chờ gán" only when the persons part is saved. The bulk bar action "Gán nhân
viên" on many selected rows stays persons-only (no agency suggestion is possible across MSTs).

9.3 "Chuyển giao": new persons and the date; the dialog states what will happen ("Giai đoạn hiện
tại của A kết thúc ngày …").

9.4 "Sửa giai đoạn", "Kết thúc giai đoạn" (end date), "Xóa giai đoạn" (confirmation that names
the period; history stays).

9.5 The local cache (`mst_rows_v2`) is replaced by the rows the server returns, only after a 2xx
answer. Success toasts appear only then. Errors are Vietnamese and say what to do. A stale or
conflicting save reloads the data and keeps what the user typed.

9.6 Persons are picked from the active team roster; a name outside the roster cannot be typed in
these dialogs (old rows that hold such a name keep displaying it).

### R10 Tools

10.1 "Nhập danh sách từ Excel": same file format as today. Each MST of the file is applied as a
handover from the chosen "Áp dụng từ" date (a row equal to the running period is skipped). A
summary (new, handed over, unchanged, refused with reasons) is shown before saving.

10.2 "Xuất Excel" and "Xuất CSV" of the filtered list or of everything (one menu, not four
buttons). The export lists periods, one line per period, with the columns of today's export.

10.3 "Quét MST từ tờ khai" (R3.6), with the count before confirming.

10.4 Dates in the import file (the lesson of bead `cng-bud4`). A real Excel date cell always
reads correctly. Text reads as `dd/mm/yyyy` (also `-` and `.` separators), `dd/mm/yy` (a year
below 70 means 20xx, otherwise 19xx) and `yyyy/mm/dd`. A date cell that does not parse is never
silently replaced by the chosen date or by an empty value, and a row whose end is before its
start is never silently dropped: the pre-save summary lists every such row with its line
number, the original text and the reason, those rows are never written, and the user either
cancels to fix the file or explicitly continues with the valid rows only.

### R11 Tab "Đại lý HQ"

11.1 Behaviour and `data-testid` values do not change. Raw palette classes, `dark:` variants,
`transition-all` and `backdrop-blur` are replaced by `--ds-*` tokens (the method of task 3.1 of
ui-refresh-2026, commit `47bf988`). Done in task D8 (commit `bdd7fa8`).

11.2 Since L6 (2026-11-30) the behaviour of this tab is defined by R14; 11.1 keeps applying to
its styling only.

### R12 Read-only users and guests

12.1 A user without the write permission, and a guest, see the list, the panel and the history,
and no write control (no "Thêm MST", no bulk bar, no action in the panel, no "Công cụ" entry that
writes). Exports stay.

12.2 A guest causes no request answered 401 or 403 on this page
(`node .cutover/measure-shell.mjs --tabs mst-hq` reports none).

### R13 Quality

13.1 Copy is Vietnamese, sentence case, per UI skill section 6. No English label remains on the
tab.

13.2 Only `--ds-*` tokens; no raw palette class, no `dark:` variant, no `transition-all`, no
`backdrop-blur`, no hex colour in the new components.

13.3 Keyboard: every action reachable; dialogs and the panel trap focus and return it; the panel
closes with Esc. Controls have accessible names.

13.4 Dates display as dd/mm/yyyy; counts use `vi-VN` grouping.

13.5 The list stays usable with 5,000 MSTs (pagination in the browser, no request per row).

13.6 No new dependency. Every new module has tests. `pnpm lint` reports 0 errors; both
typechecks pass; `pnpm test:safe:all` passes.

13.7 Other screens that read MST rows (Tổ đội, Điểm cộng trừ, Đại lý HQ, the declaration list)
keep working without change: the `mst_rows_v2` shape does not change.

### R14 Agency catalog (L6 to L11)

14.1 The tab "Đại lý HQ" lists the agencies of the catalog: the label used on declarations, the
full name, the tax code, and how many MSTs the agency is assigned to. A user with the write
permission adds, edits, deletes and imports agencies there. The tab no longer edits the agencies
of a customer MST.

14.2 An agency has a tax code (10 or 13 digits; required for a new agency; unique when present),
a full name (required for a new agency), a short name (optional) and a label. The label is the
short name when there is one, otherwise the full name without its legal form and country suffix
(table in `design.md` 7A.1). Labels are unique ignoring case and diacritics and contain no
`,` `;` `|` and no line break.

14.3 The label is the text written to declarations and matched by KPI rules. While an agency is
assigned to at least one MST the short name and the label cannot change; full name and tax code
stay editable. Deleting an assigned agency is refused and the message gives the number of MSTs.

14.4 Every agency name that exists on an MST today becomes a catalog entry (label = that name)
with no data loss. An entry without tax code or without full name is marked "Cần bổ sung"; a
notice counts them and filters to them.

14.5 An MST may have several agencies. Each one is a label of the catalog; the server refuses
any other name and names the unknown ones.

14.6 In the dialogs of "Gán MST" the agency field is a searchable multi-select over the catalog.
A link "Thêm đại lý trong tab Đại lý HQ" opens the catalog in a new browser tab with the add
dialog open, so the half-filled dialog is kept; back in the first tab the list is reloaded. In
"Gán đại lý" mode, saving with nothing selected removes the agencies of the MST (needed by 14.3).

14.7 The Excel import of "Gán MST" reads a column "Đại lý": per cell one or several agencies
separated by `,` `;` `|`, each written as agency tax code or as label or short name (case and
diacritics ignored). An agency that is not in the catalog makes the row an error row of R10.4
(line number, the text, the reason) and nothing of that row is written. An empty cell leaves the
agencies of the MST as they are. The export of the list has the same column.

14.8 Read-only users and guests see the catalog, no write control, and cause no 401 or 403.

14.9 A label with spaces is one agency everywhere: the browser splits agency lists on `,` `;`
`|` and line breaks only, like the server.

14.10 Decided by Lan on 2026-12-01 (O1, option 1): a code is excluded when ANY agency of the
declaration excludes it. Implemented in commit 0820216 (src/lib/rules.js, src/lib/importer.js,
packages/domain/src/reportingKpiComputation.js; licenseSummary.js already behaved this way).
Original question, kept for the record: a declaration with several agencies and the KPI rule
"loại trừ giấy phép theo đại lý". Today the joined text "A, B" matches no rule, so nothing is
excluded. Proposed: a code is excluded when any agency of the declaration excludes it. The step
of task F6 that changes this waits for Lan's answer; no other task depends on it.

## 4. Out of scope

A screen for the history of agency changes of an MST (the events are still recorded; bead to be
opened in F6); a history of catalog edits; moving declarations to another label when a label is
renamed (L9 forbids the rename instead); registering agencies automatically from declarations.

Suggesting assignees (T7); period-based agency history (T9); a company registry table;
notifications for new MSTs; changes to KPI formulas or reports; fixing old overlaps
automatically; bead `cng-dezs` (lower-case status from `GET /api/v4/mst-assignments`, no
consumer uses it).
