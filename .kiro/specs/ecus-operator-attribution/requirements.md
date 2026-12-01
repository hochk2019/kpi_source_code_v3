# Requirements: who really made a declaration (người làm thực tế từ ECUS)

The KPI system credits a declaration to the person the MST is assigned to. ECUS records which
computer transmitted each declaration. This spec reads that record, maps computers to staff, and
lets a manager settle the declarations where the two disagree. Epic bead: `cng-ubvz`.

Words used here are the shared language of `.devin/skills/kpi-delivery-workflow/SKILL.md`
section 1, plus:

| Term | Meaning |
|---|---|
| máy (machine) | a computer name written by ECUS (`PCName`), upper case, trimmed: `MRHOC` |
| máy khai chính thức (official machine) | the machine of the last ECUS log entry of type IDC or EDC of a declaration |
| máy khai tạm (provisional machine) | the machine of the first log entry of type IDA or EDA |
| máy truyền (transmit machine) | the official machine; when there is none, the provisional machine |
| máy nhập nháp (draft machine) | the machine that changed the most fields in the ECUS edit log of the declaration; shown for reference only |
| tờ nhập XML (XML import) | a declaration that ECUS marks `IsImportXML = 1`: made on another ECUS and imported as a file |
| chủ máy (owner) | the staff member a machine belongs to during a date range |
| máy ngoài (external machine) | a machine that belongs to a customer, not to staff |
| người làm thực tế (actual operator) | the owner of the transmit machine on the day of the declaration |
| người được gán (assignee) | the staff stored on the declaration (`staff_name_snapshot`), normally from "Gán MST" |
| lệch (mismatch) | actual operator and assignee are both known and are different people |
| làm hộ (cover) | a mismatch settled by crediting the declaration to the actual operator |

## 1. What was verified on the real ECUS database (2026-12-01, read only)

Numbers come from `ECUS5VNACCS` with SELECT statements only; they are also in `task.md`.

| Id | Finding | Evidence |
|---|---|---|
| E1 | ECUS keeps a per-field edit log: table `SYSUSER_EDITLOG` (16.7 million rows; index `ChungTuID, FormName, LanSua`). `ChungTuID` is `DTOKHAIMD._DToKhaiMDID`; `FormName` is `frmVNACCS_IDA` or `frmVNACCS_EDA`; `PCName` is the machine. This is the "lịch sử sửa" screen of ECUS. | declaration 108875275500: round 1, 31 fields, 15:23:57, machine MRHOC |
| E2 | ECUS keeps a transmission log: table `DLogInfo` (3.7 million rows; index `ToKhaiID, Loai, LogDate`), rows with `Loai = 'TK'`, `MsgType` IDA/EDA (provisional), IDC/EDC (official), IDB/EDB, "Thông tin phản hồi". | same declaration: IDA 15:24:01, IDC 17:12:51, both MRHOC |
| E3 | `UserName` is always "Root" in both tables. Only the machine name tells people apart. | 106 machine names in 90 days; one user name |
| E4 | The transmission log agrees with the table of messages really sent (`DMsg_Out_REP`) on 5,098 of 5,121 declarations (99.6%); 21 are missing from the log, 2 differ. `DMsg_Out_REP` has no index by declaration, so it is not used. | cross-check of the latest 30,000 messages |
| E5 | The VNACCS terminal id and user code belong to the declaring company, not to the staff member: one machine used up to 25 terminals. They are not used. | same cross-check |
| E6 | 96% of declarations have an official entry; the others are mostly still provisional. | 90 days: 7,878 of 8,174 |
| E7 | The draft machine differs from the official machine on 3.5% of the declarations that have both. | 14 days: 35 of 995 |
| E8 | An XML import is marked `IsImportXML = 1` (NULL otherwise). Its log entries travel inside the file: they carry the machine of the other ECUS and a time of 00:00:00. It has no edit log. | declaration 108863684750: `IsImportXML = 1`, 10 log rows from machine PG3-PC at 00:00:00, 0 edit rows |
| E9 | ECUS does **not** record which local machine imported an XML file: no such action code among the 36 codes of `SYSACTIONLOG`, no usable column on the declaration. | search of `SYSACTIONLOG` and the columns of `DTOKHAIMD` |
| E10 | 17.6% of declarations are XML imports; only 4% of those were touched locally afterwards (one machine transmitted 8 of them itself). | 30 days: 473 of 2,690; 19 with local log rows |
| E11 | Most MSTs are served by one machine, but not all. | 30 days, MSTs with at least 3 declarations: 77 of 118 one machine; 23 one machine above 80%; 18 shared |
| E12 | Cover work looks like a short burst. | MST 2300944637, 180 days: MRHOC 864 of 892; machine MAY001 made 8 on 23 and 24 July |
| E13 | A query with four correlated sub-queries over 90 days ran longer than 60 seconds. The query of design section 4 over 7 days returned 852 rows in 11.6 seconds. | measured |
| E14 | The legacy bridge creates and writes a table `KPI_MST_HISTORY` in the ECUS database. Nothing in this spec may add a write to ECUS. | `packages/backend-shared/src/ecus/bridgeService.js` |

## 2. Decisions

Decided by Lan (2026-12-01):

| Id | Decision |
|---|---|
| L1 | The actual operator is decided by the official machine (IDC/EDC); when a declaration has none yet, by the provisional machine (IDA/EDA). The draft machine is shown for reference. |
| L2 | The actual operator is compared with two tables: the machine table (machine → staff) and "Gán MST" (MST → staff). Example: MST 2300944637 is assigned to Nguyễn Văn Học and machine MRHOC belongs to him: no mismatch. |
| L3 | A machine that is not mapped yet goes to a list "chờ quy đổi". Its declarations stay credited to the assignee, with a warning, and are not a mismatch until the machine is mapped. |
| L4 | A declaration transmitted by an external machine stays credited to the assignee and is labelled "XML từ máy ngoài". It is not a mismatch. |
| L5 | A declaration of an MST nobody is assigned to stays under "Chưa gán nhân viên"; the system suggests the person from the transmit machine. |
| L6 | Mismatches are shown as a list. The administrator settles them in bulk with a few choices (design 6.3). Points go to the actual operator when that choice is made. Nothing is changed automatically. |
| L7 | A machine can change owner from a date; older declarations keep the earlier owner. |
| L8 | The machine table is managed on the page "Gán MST và Đại lý", in a third tab "Máy tính". |

Decided by the spec author (technical; change them only with a reason written in `progress.md`):

| Id | Decision |
|---|---|
| T1 | ECUS is read only: SELECT statements with `WITH (NOLOCK)`, at most 7 days of declarations per statement (E13). |
| T2 | The facts are fetched by a second, fixed query (design 4), not by the configurable import query, so existing configurations keep working. |
| T3 | One pure module decides the actual operator and the state of a declaration, shared by the server and the browser: `packages/domain/src/operatorRules.js`. |
| T10 | Handing an MST over is not done in bulk from the mismatch dialog: the dialog links each MST to the existing handover dialog of "Gán MST", prefilled. The bulk choices are "làm hộ", "giữ" and "bỏ quyết định". |
| T4 | Facts are stored once per declaration number in `declaration_operators`; machines in `ecus_machines`; owners in `ecus_machine_owners` with a constraint that forbids two owners of one machine on the same day (like migration 016 for MST periods). |
| T5 | The state of a declaration is computed when it is read, from the stored facts, the machine table and the stored assignee. Only a decision of the administrator is stored. |
| T6 | A declaration settled as "làm hộ" is never rewritten by "Áp dụng lại cho tờ khai" of "Gán MST"; undoing it is done from the mismatch list. |
| T7 | PostgreSQL only. In SQLite mode the new routes answer 501 `not_supported` "Tính năng người làm thực tế chỉ dùng được khi máy chủ chạy PostgreSQL." |
| T8 | ECUS times are local times without a zone; they are stored and shown as text `yyyy-mm-dd hh:mm:ss`, never converted. |
| T9 | Team of a "làm hộ" declaration: the team of the actual operator in the active roster; when the person is not in the roster the team is left as it is. |

## 3. Requirements

"SHALL" is mandatory. Ids are used by `tasks.md`.

### R1 Facts from ECUS

1. For every declaration it synchronises from ECUS the server SHALL store: whether it is an XML
   import; the official machine and time; whether that entry was written locally (time of day not
   00:00:00); the provisional machine and time; the draft machine, its number of changed fields
   and its last edit time.
2. The facts SHALL be refreshed each time the declaration is synchronised again (a provisional
   declaration becomes official later).
3. Fetching the facts SHALL never fail a synchronisation: on error the declarations are stored as
   today and the result carries `operators: { fetched, stored, machinesAdded, failed }` with a
   Vietnamese sentence in `failed`.
4. No statement of this feature SHALL write to ECUS (E14, T1).
5. An administrator SHALL be able to fetch the facts again for a date range ("Lấy lại thông tin
   máy"), processed in steps of at most 7 days with visible progress.
6. A declaration imported from Excel has no facts; its state is `no_data`.

### R2 Machines and owners (L3, L7, L8)

1. Every machine name met in the facts SHALL exist in the machine table; a new one is added with
   the kind `pending`.
2. A machine has one kind: `staff`, `external` or `pending`. A `staff` machine has one or more
   owner periods (staff name, from, to); two periods of one machine SHALL NOT overlap; the server
   refuses with 409 `machine_owner_overlap` and a sentence naming the machine and both ranges.
3. One staff member may own several machines.
4. The owner of a machine on a day is the period that contains the day; a day outside every
   period has no owner (the machine counts as `pending` for that declaration).
5. The tab SHALL list machines with: name, kind, current owner, number of declarations in the
   last 90 days, last transmission, and a suggestion: the roster member whose name matches the
   machine name (design 3.4), or "Máy ngoài" when every declaration of the machine is an XML
   import and they belong to one MST.
6. Actions save at once, after the server confirms: set owner (with a start date), change owner
   from a date (the running period ends the day before), mark external, back to pending. Success
   text only after the server answered; errors in Vietnamese.

### R3 State of a declaration (L1 to L5)

Exactly one state, decided by design 3.2:

| State | Meaning | Shown as |
|---|---|---|
| `no_data` | no facts (Excel, or not fetched yet) | nothing |
| `external` | transmit machine is external, or the declaration is an XML import whose official entry was not written locally and whose machine is not a staff machine | "XML từ máy ngoài" |
| `pending_machine` | transmit machine not mapped for that day | "Máy chờ quy đổi" (warning) |
| `unassigned` | actual operator known, declaration has no assignee | suggestion in "Chưa gán nhân viên" |
| `match` | actual operator is the assignee | nothing |
| `mismatch` | actual operator differs from the assignee, not settled | "Lệch người làm" (warning) |
| `settled_actual` | settled: credited to the actual operator | "Làm hộ" |
| `settled_keep` | settled: assignee kept | nothing in the list, visible in the detail |

Names are compared with `normalizePersonName` (the function "Gán MST" uses).

### R4 Mismatch list and bulk settlement (L6)

1. The declarations list SHALL show a summary card "Lệch người làm (N)" beside "Chưa gán nhân
   viên" and a card "Máy chờ quy đổi (N)"; the URL parameters `operatorState=mismatch` and
   `operatorState=pending_machine` restore the filters and survive the automatic reloads.
2. With the mismatch filter on, the list SHALL offer for the selected rows (or all filtered
   rows) one dialog with four choices:
   - "Tính cho người làm thực tế" (làm hộ): the stored assignee and team of each declaration
     become the actual operator (T9); state `settled_actual`.
   - "Giữ người được gán": nothing changes on the declaration; state `settled_keep`.
   - "Chuyển giao hẳn MST": the dialog lists each MST of the selection with the actual operators
     and their counts, and a link that opens that MST in "Gán MST" with the existing handover
     dialog prefilled (person, and the date of the earliest mismatched declaration). The handover
     and its re-apply stay the existing flows (T10).
   - "Bỏ quyết định": a settled declaration goes back to `mismatch`; when it was
     `settled_actual` the assignee stored before the decision is restored.
3. The dialog SHALL show a preview first (how many declarations per choice will change, which are
   left alone and why: reviewed, already settled, state changed since the list was loaded) and
   apply only on the primary button; the server refuses with 409 `preview_stale` when the number
   differs.
4. A reviewed declaration is never changed by a settlement.
5. Every settlement writes an event on the declaration (`operator_decision`) with the decision,
   the names before and after, and the actor; it appears in the history of the declaration.
6. Needs the permission to edit declarations; guests and read-only users see states and cards,
   not the actions.

### R5 Where it shows

1. Declarations list: a column "Người truyền" (staff name when mapped, else the machine name in
   a muted style) with the state badge of R3; in the row detail: official, provisional and draft
   machine with their times, and "Tờ nhập từ XML" when so.
2. "Chưa gán nhân viên": for a declaration in state `unassigned`, the text "Gợi ý: <người> (máy
   <tên máy>)" and, in the MST panel of "Gán MST", a line "90 ngày qua: 12/15 tờ do Học (máy
   MRHOC) truyền" built from the facts (L5).
3. The wizard result of an ECUS synchronisation SHALL show one line: "Người truyền: đã ghi nhận N
   tờ khai, M máy mới chờ quy đổi." or the failure sentence.
4. Reports are not changed by this spec: they already use the stored assignee, which a
   settlement updates.

### R6 Re-apply of "Gán MST" (T6)

1. `classifyReapply` SHALL get a new class `skippedOperatorDecision` that wins over `willChange`
   and is not affected by "ghi đè tờ đã sửa tay"; the dialog shows its count.

### R7 Quality

1. Pure rules have test tables; routes have tests for 200, 400, 401, 403, 409, 501; stores are
   tested with a fake pool; the ECUS query text is tested for: no word of the list INSERT,
   UPDATE, DELETE, MERGE, DROP, ALTER, CREATE, TRUNCATE, EXEC, INTO; `WITH (NOLOCK)` on every
   table; parameters `@from` and `@to`.
2. Real acceptance (group E) runs against the test stack and a real browser, with facts loaded
   from a fixture that copies the two verified declarations of E1/E2/E8; one optional step,
   run only when Lan asks, reads the real ECUS for one day (read only) and compares two known
   declarations.
3. No dependency is added; no migration before 019 is edited; files stay under 800 lines; no
   secret is printed or stored (the ECUS password stays in the existing ECUS configuration).

## 4. Out of scope

- Finding which local machine imported an XML file (ECUS does not record it, E9).
- Changing how KPI points are computed or split.
- Automatic settlement rules ("always credit machine X").
- Removing the legacy writes of the bridge to ECUS (E14); open a bead in task E3.
- A read-only ECUS account: recommended to Lan and IT; not a code change.
