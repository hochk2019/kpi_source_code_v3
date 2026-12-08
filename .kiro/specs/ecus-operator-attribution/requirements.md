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
| E15 | An MST worked by two people is separable declaration by declaration. MST 2300861878 (KCC), 180 days, 184 declarations: official, provisional and draft machine are all `MSHANH` on 84 and all `HABE` on 75; 14 have only a draft machine (`HABE` 8, `MSHANH` 6); 7 have provisional `MRONE` with official and draft `HABE`; 2 have only a provisional entry (`HABE`); 1 has official and draft `MSHANH` with provisional `HABE`; 1 other is all `HABE`. | grouped query on `DTOKHAIMD`, `DLogInfo`, `SYSUSER_EDITLOG` (2026-12-06, read only) |
| E16 | The MST of declaration 108884673110, 180 days, about 170 declarations, machines `MSHUYEN`, `MRLINH`, `MRONE`, `SERVER`, `MSMY`, `QUOCBAO`, `HUYDH`, `VNPC060`: official and draft `MSHUYEN` on 125 (provisional through `MRONE` 108, `SERVER` 10, `MSMY` 7); official and draft `MRLINH` on 12; official `SERVER` or `MRONE` with draft `MRLINH` on 7 and draft `MSHUYEN` on 4; official `MSHUYEN` with draft `MRLINH` on 3; official `MSHUYEN` without a staff draft on 7; `VNPC060` (outside) on 5; `SERVER` only on 1; nothing on 2. | same query for that MST |
| E17 | `MRONE` and `SERVER` are shared machines: they transmit for MSTs that have no licence on a personal machine. 21 days, 1,884 declarations: provisional entry from `MRONE` on 134 (7%), official on 12, draft on 7; all three `MRONE` on 7 (0.4%). | aggregate query |
| E18 | Official and draft machine differ on 45 of 1,393 local declarations that have both (3.2%); 10 of the 45 involve `MRONE`. | same |
| E19 | Declaration 108884673110: 17 fields edited on `MRLINH`, IDA and IDC from `MRLINH`, one reply entry ("Thông tin phản hồi") from `MSTHU`. Reply entries say who received an answer, not who made the declaration: they stay unused. | log of that declaration |
| E20 | Told by Lan: `HABE` is Đặng Thu Hà (also called "Hà bé"); `MSHANH` is Lê Thị Hồng Hạnh ("Hồng Hạnh", "Hạnh"); `MRLINH` is Nguyễn Thế Linh ("Thế Linh"); `MSHUYEN` is Nguyễn Vũ Phương Huyền ("Phương Huyền"); `MRONE` is a shared machine with a full licence. | Lan, 2026-12-06 |
| E21 | Roster members have other names (`team_members.aliases`, spec `team-roster-upgrade`). | migration 020 |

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
| L9 | An MST can be worked by several people at the same time (import and export mixed). For such an MST each declaration is credited automatically to the person who really made it; nobody settles them by hand. |
| L10 | A shared machine never identifies a person. When it appears, the other machines of the declaration decide. |
| L11 | The upgrade is delivered in two runs; this spec is the second. |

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
| T11 | The actual operator is found by walking official, then draft, then provisional machine, skipping empty names and shared machines; the first machine left decides (design 3.2). L1 stays true: the official machine wins whenever it is a personal machine. |
| T12 | Machines get a fourth kind `shared` ("Máy chung"). |
| T13 | An MST is in split mode ("Chia theo người truyền") when it has a row in `mst_operator_modes`. Nothing else changes in "Gán MST": the periods stay and name the person credited when the operator is unknown. |
| T14 | In split mode the stored assignee of a declaration is rewritten to the actual operator by the system (decision `auto`, event `operator_auto`), because reports read the stored assignee. It runs at the end of every synchronisation for the declarations whose facts were stored, and on demand for an MST and a date range with a preview. Reviewed declarations and declarations settled `keep` are never changed. A declaration whose staff no longer equals what the automatic decision wrote is left alone (somebody edited it by hand). |
| T15 | The state of a declaration is computed in SQL by the view `declaration_operator_view` (design 2) so the page request of run 1 can filter and count it. The pure function `operatorState` stays the rule and the oracle: a parity test compares both on a fixture. SQL and the pure function both fold Vietnamese accents: migration 023 adds the immutable `vn_fold(text)` and the view compares `vn_fold(assignee) = vn_fold(owner)`, mirroring `fold()` (precomposed letters mapped, NFD combining marks stripped, đ→d, whitespace collapsed). |
| T16 | Migration number 022 (019, 020 and 021 are taken); accent folding landed in 023 (vn_fold). |
| T17 | `suggestOwner` also matches the other names of a roster member (E21). |
| T18 | Facts are recorded by `recordRange` after every commit that fetched from ECUS: the job of the wizard and each window and backfill commit of the automatic run of run 1 (`ecusAutoSyncService.ts`). A commit with `rawRows` still records nothing. |
| T19 | The list integration targets the list of run 1 (`src/components/declarations/`, `GET /api/v4/declarations/page`), not `src/components/dataImporter/` (deleted by run 1). No new table column: the transmit machine and the state show as a badge in "Trạng thái" and in the tab "Thông tin" of the detail panel. |
| T20 | The split suggestion appears for an MST when, over the last 90 days, at least 10 declarations resolved to a person and two or more people each have at least 20% of them. |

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
2. A machine has one kind: `staff`, `external`, `shared` or `pending` (T12). A `shared` machine
   ("Máy chung", like `MRONE` and `SERVER` of E17) never identifies a person and never has owner
   periods. A `staff` machine has one or more owner periods (staff name, from, to); two periods
   of one machine SHALL NOT overlap; the server refuses with 409 `machine_owner_overlap` and a
   sentence naming the machine and both ranges.
3. One staff member may own several machines.
4. The owner of a machine on a day is the period that contains the day; a day outside every
   period has no owner (the machine counts as `pending` for that declaration).
5. The tab SHALL list machines with: name, kind, current owner, number of declarations in the
   last 90 days, last transmission, and a suggestion: the roster member whose name matches the
   machine name (design 3.4), or "Máy ngoài" when every declaration of the machine is an XML
   import and they belong to one MST.
6. Actions save at once, after the server confirms: set owner (with a start date), change owner
   from a date (the running period ends the day before), mark external, mark shared, back to
   pending. Success text only after the server answered; errors in Vietnamese.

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
| `auto_split` | split MST: credited automatically to the actual operator (T14) | "Tự chia" (muted) |
| `shared_only` | only shared machines seen on the declaration; stays with the assignee, not a mismatch | "Chỉ có máy chung" (muted) |

Names are compared with the folding of design 3.4 (`samePerson`).

### R4 Mismatch list and bulk settlement (L6)

1. The declarations list of run 1 SHALL show the strip numbers "{n} lệch người làm" and "{n}
   máy chờ quy đổi" beside the round-1 numbers; they toggle the flags `mismatch` and
   `pendingMachine` of the page request (T19), which survive reloads like the other flags.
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

### R4A Split mode: several people on one MST (L9, L10, T13, T14, T20)

1. The MST panel of "Gán MST" SHALL offer the switch "Nhiều người cùng làm: tính theo người
   truyền". Switching it on or off needs the permission of "Gán MST" and writes or deletes the
   row of `mst_operator_modes`; the assignment periods of the MST stay as they are (T13).
2. When the facts of the last 90 days pass the bar of T20 and the mode is off, the panel SHALL
   show the suggestion "MST này có {n} người cùng làm trong 90 ngày qua: {tên}. Bật chia theo
   người truyền?".
3. In split mode the system SHALL rewrite the stored assignee of each declaration of the MST to
   the resolved operator (decision `auto`, event `operator_auto`) at the end of every
   synchronisation for the declarations whose facts were stored (T14). A declaration is left
   alone when it is reviewed, when a person settled it (`keep` or `actual`), when its staff was
   edited by hand after the automatic split, or when no operator is resolved
   (`skippedUnresolved` of design 5.2); nothing is written when the stored assignee already is
   the resolved operator.
4. The panel of a split MST SHALL offer "Áp dụng cho tờ khai đã có…": a date range, a preview
   ("{n} tờ sẽ đổi người phụ trách · giữ nguyên: {a} đã rà soát, {b} đã chốt tay, {c} chưa xác
   định được người truyền"), apply on the primary button only, 409 `preview_stale` when the
   number changed since the preview.
5. In the list of "Gán MST" a split MST SHALL show the badge "Chia theo người truyền".
6. Switching the mode off stops further automatic changes; declarations already split keep their
   stored assignees and their `auto` decisions (a hand settlement can still clear them, design
   5.2).

### R5 Where it shows

1. Declarations list of run 1: the state badge of R3 inside the "Trạng thái" column (no new
   column, T19); in the tab "Thông tin" of the detail panel: the block "Người truyền" with the
   resolved person or machine, the source in words, the official, provisional and draft machines
   with their times, and "Tờ nhập từ XML" when so.
2. "Chưa gán nhân viên": for a declaration in state `unassigned`, the text "Gợi ý: <người> (máy
   <tên máy>)" with the button "Gán cho <người>" in the detail panel; and, in the MST panel of
   "Gán MST", a line "90 ngày qua: 12/15 tờ do Học (máy MRHOC) truyền" built from the facts (L5).
3. The result of a synchronisation (wizard result and history) SHALL show one line: "Người
   truyền: đã ghi nhận N tờ khai, M máy mới chờ quy đổi, tự chia K tờ theo người truyền." — the
   last clause only when a split ran — or the failure sentence.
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
3. No dependency is added; no existing migration is edited (the new one is 022, T16); files stay
   under 800 lines; no secret is printed or stored (the ECUS password stays in the existing ECUS
   configuration).

## 4. Out of scope

- Finding which local machine imported an XML file (ECUS does not record it, E9).
- Changing how KPI points are computed or split.
- Automatic settlement rules ("always credit machine X") — the split mode of R4A is not such a
  rule: it resolves each declaration on its own facts, stays opt-in per MST, and never touches
  reviewed or hand-settled declarations.
- Removing the legacy writes of the bridge to ECUS (E14); open a bead in task E3.
- A read-only ECUS account: recommended to Lan and IT; not a code change.
