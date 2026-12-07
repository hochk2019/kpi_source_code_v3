# Progress ledger: ecus-operator-attribution

Epic bead: cng-ubvz. Newest entry on top. After each task append: task id, commit hash, the last
lines of every Verify command, and anything left open.

## 2026-12-07 - Task E1: API acceptance on the test stack

- Script: `.cutover/accept-ecus-operators-api.mjs` (repeatable, self-cleaning; never calls ECUS/sync/refetch).
- Deviations from the letter of the task, both forced by reality and faithful to its intent:
  1. Test declaration numbers are 11-digit (`99900000021`..`99900000028`) instead of the written
     12-digit `999000000021`.. — the file-import pipeline truncates numbers to 11 digits, so the
     written numbers all collapse onto one declaration (`99900000002`). Same intent: distinct declarations.
  2. The flags checks assert filter correctness (every returned row has the filtered state and the
     test rows are present) instead of 'exactly one row' — the current month now holds real mismatch
     rows from actual usage, so a one-row total is impossible. The pendingMachine check did return
     exactly one row anyway.
  3. Phase e un-reviews `...022` before `clear` — `clear` is intentionally blocked on reviewed rows
     (settlePlan skips every choice), so the written order cannot run as literally written.
- Covered: setup counts/commit/auto-assign; machines GET/PUT/overlap-409/guest-200/guest-401;
  page states match/mismatch(+actualStaff)/external/pending_machine/shared_only + both flags;
  settlement preview/409/apply/event/settled_actual/re-apply skippedOperatorDecision/clear/keep/
  reviewed guard; owner-by-date pending_machine; split mode on/mst-modes/preview/apply/reviewed
  skip/auto_split states/operator_auto events/mode off; cleanup counts equal.
- Ran three times, all PASS, counts before == after each run. Output of the last run:

```
counts a: {"declarations":389,"declaration_operators":483,"declaration_operator_decisions":6,"ecus_machines":32,"ecus_machine_owners":10,"declaration_events":1637,"mst_assignments":120}
PASS a.counts doc duoc 7 bang
PASS a.roster co it nhat 3 nguoi ΓÇö n=21
PASS a.gan MST1+MST2 cho P1 ΓÇö 200/200
PASS a.preview 8 dong hop le ΓÇö {"received":8,"toInsert":8,"toUpdate":0,"unchanged":0,"reviewLocked":0,"invalid":0,"filteredByTaxCode":0,"warnings":0,"unassigned":0,"newTaxCodes":0}
PASS a.commit 8 to ΓÇö {"fetched":8,"imported":8,"updated":0,"skipped":0,"reviewLocked":0,"runAt":"2026-12-07T16:45:32.414Z","actor":"admin","reason":"file-import:
PASS a.auto-assign: 021 ve P1 ΓÇö ─Éß║╖ng Thu H├á vs ─Éß║╖ng Thu H├á
PASS a.facts + may da chen
PASS b.GET /machines 200 ΓÇö status=200
PASS b.bon may dau co declarations90 >= 1 ΓÇö ZZTEST-PC1:1 ZZTEST-PC2:1 ZZTEST-PC3:1 ZZTEST-PC4:1
PASS b.PUT PC1 staff P1 200 ΓÇö status=200
PASS b.PUT PC2 staff P2 200 ΓÇö status=200
PASS b.PUT chong khoang 409 ΓÇö status=409
PASS b.PUT PC5 shared 200 ΓÇö status=200
PASS b.PUT PC6=P3 PC7=P2 200 ΓÇö 200/200
PASS b.guest GET 200 ΓÇö status=200
PASS b.guest PUT 401 ΓÇö status=401
PASS c.021 match ΓÇö match
PASS c.022 mismatch + operatorActualStaff P2 ΓÇö mismatch/L├¬ Thß╗ï Hß╗ông Hß║ính
PASS c.023 external ΓÇö external
PASS c.024 pending_machine ΓÇö pending_machine
PASS c.025 shared_only ΓÇö shared_only
PASS c.flags mismatch: chi tra to mismatch, du 4 to thu lech ΓÇö rows=12 nonMismatch=0
PASS c.flags pendingMachine: chi tra to pending_machine, co to thu 024 ΓÇö rows=1
PASS d.preview actual willChange 1 ΓÇö {"ok":true,"willChange":1,"skippedReviewed":0,"skippedNotMismatch":0,"skippedNotSettled":0,"sample":[{"id":"decl-99900000022","key":"9990000
PASS d.apply sai so 409 ΓÇö status=409
PASS d.apply actual 200 ΓÇö {"ok":true,"changed":1}
PASS d.staff 022 = P2 trong DB ΓÇö L├¬ Thß╗ï Hß╗ông Hß║ính
PASS d.co su kien operator_decision ΓÇö n=1
PASS d.state settled_actual
PASS d.re-apply MST1: skippedOperatorDecision 1, willChange 0 ΓÇö skipped=1 willChange=0
PASS d.clear 200 ΓÇö status=200
PASS d.clear: staff ve lai P1, state mismatch ΓÇö ─Éß║╖ng Thu H├á
PASS d.keep 200 ΓÇö status=200
PASS d.keep: settled_keep, staff van P1 ΓÇö ─Éß║╖ng Thu H├á
PASS d.reviewed: skippedReviewed 1 ΓÇö {"ok":true,"willChange":0,"skippedReviewed":1,"skippedNotMismatch":0,"skippedNotSettled":0,"sample":[]}
PASS e.clear quyet dinh keep 200 ΓÇö status=200
PASS e.PUT PC2 chu ket thuc truoc ngay to khai 200 ΓÇö status=200
PASS e.022 sau clear: pending_machine (khong co chu tai ngay to khai) ΓÇö pending_machine
PASS split.PUT mst-mode split 200 ΓÇö status=200
PASS split.GET /mst-modes co MST2 ΓÇö ["0999000032"]
PASS split.preview willChange 2 (026,027) ΓÇö {"ok":true,"willChange":2,"skippedReviewed":1,"skippedKeep":0,"skippedManual":0,"skippedUnresolved":0,"alreadyOk":0}
PASS split.apply changed 2 ΓÇö {"ok":true,"changed":2}
PASS split.026 ve P2 (may PC7) ΓÇö L├¬ Thß╗ï Hß╗ông Hß║ính
PASS split.027 ve P3 (may PC6) ΓÇö Ng├┤ Th├║y H╞░╞íng
PASS split.028 reviewed khong doi (van P1) ΓÇö ─Éß║╖ng Thu H├á
PASS split.state auto_split cho 026
PASS split.2 su kien operator_auto ΓÇö n=2
PASS split.tat che do 200 ΓÇö status=200
PASS split.tat che do: khong con ung vien ΓÇö total=0
counts cleanup: {"declarations":389,"declaration_operators":483,"declaration_operator_decisions":6,"ecus_machines":32,"ecus_machine_owners":10,"declaration_events":1637,"mst_assignments":120}
PASS cleanup: so dong 7 bang nhu truoc phase a
PASS ecus-operators-api (tat ca)
```

## 2026-12-07 - Task D4: MST panel split mode, panel line, sync line, "Lấy lại thông tin máy"

- Done: `src/components/mst-periods/MstOperatorSection.jsx` (new, inserted in `MstDetailPanel.jsx`
  after the HQ agency section): the line "90 ngày qua: {n}/{total} tờ do {tên} (máy {pc}) truyền"
  (top machine, machine alone when unmapped) from `GET /mst-summary`, hidden at total 0 or on
  error; the switch "Nhiều người cùng làm: tính theo người truyền" (`PUT /mst-mode`, disabled
  without the "Gán MST" permission); the suggestion "MST này có {n} người cùng làm trong 90 ngày
  qua: {tên}. Bật chia theo người truyền?" when `suggestSplit.suggest` and the mode is off; when
  on, "Áp dụng cho tờ khai đã có…" opens `dialogs/SplitApplyDialog.jsx` (optional range, preview
  line of design 6.4, apply only on the primary button with the previewed count, 409 shows the
  sentence and previews again). Badge "Chia theo người truyền" in the MST list (`MstTable.jsx`,
  list loaded once by `MstPeriodsTab.jsx` from the new read route `GET /api/v4/ecus-operators/
  mst-modes`). Sync line: `ImportResultPanel.tsx` shows "Người truyền: đã ghi nhận N tờ khai, M
  máy mới chờ quy đổi[, tự chia K tờ theo người truyền]." from `result.operators` and the
  `failed` sentence under it (`operatorState.syncOperatorsLine`, copy in `operatorCopy.js`,
  type in `importWorkspaceTypes.ts`). Admin tool: `ecus-machines/RefetchDialog.jsx` behind the
  button "Lấy lại thông tin máy" in the machines tab for `accountManage` only — one `/refetch` per
  7-day step oldest first, "Đang lấy i/n…", stops at the first failure with the server sentence,
  summary at the end. Pure helpers `refetchSteps` and `summaryLine` live in
  `ecus-machines/model/machineModel.js`; all text in `ecusMachinesCopy.js`.
- Bug found by the tests and fixed: the split dialog cleared the 409 sentence when it previewed
  again; it now keeps it.
- Tests: `tests/mstOperatorSection.test.jsx` (10: panel line and machine-only line; hidden at 0
  and on error; switch writes `split` and is disabled without permission; suggestion text;
  dialog preview line, apply with `expectedWillChange`, toast; 409 + new preview; sync line with
  and without the split clause; 20 days -> 3 steps; refetch in order and stop at the first
  failure; MST list badge), server routes +2 (`GET /mst-modes` incl. guest; 501).
- Verify: the files above green (frontend 27/27 with the machines tests, server routes 43/43);
  `typecheck:frontend` and `typecheck:server-v4` exit 0; eslint on the touched files 0 problems;
  `pnpm test:safe:server` PASS 189 files / 2185; `pnpm run build:safe` PASS 3/3.
- Browser pass (`.cutover/ecus-operators-d4-shots.mjs`, read only, nothing clicked) at 1440/390,
  light/dark: the panel of MST 2300271050 reads "90 ngày qua: 7/10 tờ do Nguyễn Vũ Phương Huyền
  (máy MSHUYEN) truyền" from the real facts of the 22:51 import, the switch is shown; the
  machines tab shows "Lấy lại thông tin máy" for admin; no horizontal scroll, no console error,
  no failed request (`.tmp/ecus-operators/d4/`).

## 2026-12-07 - Task D3: "Xử lý lệch" dialog and the handover deep link

- Done: `src/components/declarations/operator/operatorApi.js` (settle preview/apply),
  `SettleDialog.jsx` (the wireframe of design 6.3: three choices, preview on open with `actual`
  and again on every change, "{n} tờ sẽ đổi · Giữ nguyên: …", sample table "Số tờ khai / Người được
  gán → Người làm thực tế / Máy", the handover section with one line per MST and actual operator
  and the link "Mở Gán MST" carrying `mst`, `handoverTo` and `handoverFrom` = earliest mismatched
  date; "Để nguyên" / "Áp dụng {n} tờ" disabled at 0; 409 `preview_stale` shows the server
  sentence and previews again; the three success toasts of design 6.3, then the list reloads with
  its filters). `operatorState.js` gains the pure `handoverLines`; `operatorCopy.js` the settle
  text. `DeclBulkBar.jsx` shows "Xử lý lệch" when the selection holds a row in state
  `mismatch`/`pending_machine` (it receives the page rows from `DeclarationsListTab.jsx`);
  read-only users never see the bar. Handover: `mst-periods/model/urlState.js` reads/writes
  `handoverTo`/`handoverFrom` (date must be yyyy-mm-dd), `AssignDialog.jsx` takes
  `prefillPerson`/`prefillFrom` (person with the roster team, custom date), `MstPeriodsTab.jsx`
  opens the existing handover dialog prefilled once the overview is ready (editors only) and then
  removes both parameters from the URL; the panel of the MST opens from `mst` as before.
- Tests: `tests/declarationsSettle.test.jsx` (10: preview with the 3 keys and `actual`; preview
  again on a new choice; primary -> `/settle` with `expectedWillChange`, toast after the answer,
  parent reloads; 409 sentence + new preview; `willChange` 0 disables the button and shows the
  reasons; handover line and link parameters; bulk bar button with/without mismatched rows;
  read-only: no button; `urlState` parse and serialise; bad date dropped and parameters removed),
  `tests/mstHandoverLink.test.jsx` (2: the link opens the handover dialog with "Trần Văn Minh" and
  2026-07-23 and removes the parameters; read-only: no dialog). `tests/mstPeriods.urlState.test.js`
  expectations gained the two new empty fields (intended).
- Verify: the files above green; `pnpm test:safe` frontend 400 files — the only red file was
  `mstPeriods.urlState.test.js` (fixed, 40/40 with the re-apply dialog test); typecheck frontend
  exit 0; eslint on the touched files 0 problems.
- Browser pass (`.cutover/ecus-operators-d3-shots.mjs`, preview only, nothing applied): two
  November declarations with temporary facts on `ZZTEST-PC2`; list with `flags=mismatch`, both rows
  selected, "Xử lý lệch" opens the dialog with "2 tờ sẽ đổi", the sample rows and two handover
  lines — `.tmp/ecus-operators/d3/settle-{1440,390}-{light,dark}.png`, no horizontal scroll, no
  console error, no failed request; temporary rows removed (counts before = after).
- Note for Lan: on 2026-12-07 at 22:51 an ECUS import from the wizard ran on the test stack under
  the account `admin` (declarations 375 -> 381); the B3 hook stored 483 operator facts and 32
  machines with it. None of the scripts of this run calls a sync; the rows were left as they are.

## 2026-12-07 - Task D2: strip numbers, badges, panel block

- Done: new `src/components/declarations/operator/` — `operatorCopy.js` (all text),
  `operatorState.js` (`rowOperatorState`: `row.operatorState` when present, else
  `row.operator.state`; the browser never recomputes), `OperatorStateBadge.jsx` (the six badges of
  design 6.2, warning tone for "Lệch người làm"/"Máy chờ quy đổi", muted for the rest, nothing for
  other states) and `OperatorBlock.jsx` (block "Người truyền" in tab "Thông tin": person + machine
  or the machine alone or "—", the source in words, the three machines with times — provisional
  shows only the time on the official day — "(N trường)" for drafts, "Tờ nhập từ XML", for
  `pending_machine` a link to `?tab=mst-hq&mstTab=machines`, for `unassigned` the suggestion with
  "Gán cho <người>" = one `POST /bulk` then `onChanged()`). Round-1 files: `DeclTable.jsx` badge
  inside "Trạng thái" after the round-1 badges (no new column); `DeclNumbersStrip.jsx` the two
  numbers "{n} lệch người làm"/"{n} máy chờ quy đổi", hidden at 0, toggles like the others;
  `declarationsCopy.js` STRIP reads them from `operatorCopy.js`; `model/urlState.js` keeps the flags
  `mismatch`/`pendingMachine` in the URL; `model/rowView.js` carries `operator`.
- Bugs found in the browser pass and fixed with regression tests: (1) `GET /detail` read the row
  through the repository, which has no operator facts, so the panel block never showed —
  `declarationPageService.readDetail` now takes `operator` from the PostgreSQL page store;
  (2) `postgresDeclarationPageStore.readIdByKey` refused keys with an empty branch
  ("10885325744_"), which real declarations have (and which also kept such soft-deleted rows
  from reopening) — it now accepts them and compares `COALESCE(branch_code, '')`. Tests in
  `tests/server-v4/declarationDetailDeleted.test.js` (+3).
- Tests: `tests/declarationsOperator.test.jsx` (22: `rowOperatorState`, `declRowView` keeps
  operator, each badge incl. "Tự chia" and muted "Chỉ có máy chung", no badge for other states,
  strip numbers toggle the flags and are hidden at 0, flags survive in the URL, panel block text,
  XML line and the machines-tab link, unassigned suggestion -> one `POST /bulk` + reload + toast,
  guest sees the block without the button, no block without facts).
- Verify: `vitest tests/declarations*` 18 files / 250 + the new file 22; `typecheck:frontend` and
  `typecheck:server-v4` exit 0; eslint on the touched files 0 errors (2 old warnings in
  `DeclToolbar.jsx`); `pnpm test:safe:server` PASS 189 files / 2183.
- Review protocol: static pass ✓ (tokens only, no new column, sentence case, dd/mm/yyyy, the
  button says verb + person); motion: nothing added; browser pass with temporary facts on three
  November declarations (`.cutover/ecus-operators-d2-shots.mjs`, removed after, facts 0 and
  machines 0 before and after): `.tmp/ecus-operators/d2/` list, list with `flags=mismatch` (1 row)
  and panel at 1440/390 light/dark plus guest — 3 badges on the list, the block in the panel, the
  strip shows "1 lệch người làm · 1 máy chờ quy đổi", no horizontal scroll, no console error, no
  failed request. Grep gates on the new files: nothing printed.

## 2026-12-07 - Task D1: tab "Máy tính"

- Before shots of "Gán MST và Đại lý" and the declarations list at 1440/390, light/dark:
  `.tmp/ecus-operators/before/` (script `.cutover/ecus-operators-shots.mjs <stage> [guest]`).
- Done: new `src/components/ecus-machines/` — `ecusMachinesCopy.js` (all text), `ecusMachinesApi.js`
  (client of `/api/v4/ecus-operators`, also the D4 calls), `model/machineModel.js` (`assignOwner`,
  `changeOwner`, `runningOwner`, `sortMachines` pending first then 90-day count, `countMachines`,
  `filterMachines`, `suggestedExternalNames`, display helpers), `useMachines.js`,
  `MachinesTable.jsx` (kind badge incl. "Máy chung"; owner with "từ đầu"/"từ dd/mm/yyyy";
  suggestion "Gợi ý: <tên>" with "Gán", or "Gợi ý: máy ngoài"; row menu with the six actions of
  design 6.1), `MachineOwnerDialog.jsx` (active roster combobox with the suggestion preselected,
  "Từ ngày" empty = from the beginning, required for a change of owner; one primary "Lưu"; the
  server sentence shown in the dialog which stays open), `MachinesTab.jsx` (counter line
  "{n} của nhân viên · {n} máy chung · {n} máy ngoài · {n} chờ quy đổi", kind filters and search
  in the URL as `machineKind`/`machineQ`, "Đánh dấu N máy gợi ý là máy ngoài" as one POST,
  confirm before a kind change drops owners, owner history dialog). `MstHqContainer.tsx` gains
  the third tab `{ id: "machines", label: "Máy tính", icon: Monitor }`; `urlState.js` accepts
  `mstTab=machines`. Read-only users and guests see the table without actions.
- Tests: `tests/machineModel.test.js` (9: the three table rows of assign/change incl. the error
  sentence, month-end, sort, count, filter, suggested external, time display),
  `tests/ecusMachinesApi.test.js` (5), `tests/machinesTab.test.jsx` (8: pending first + "Gán",
  counter line, "Máy chung" without owner, "Gán" 200 -> PUT kind staff with the owner, toast only
  after the response, row updated; 409 sentence in the open dialog, no toast; one mark-external
  POST; guest without actions; filter kept in the URL across a remount; URL
  `?tab=mst-hq&mstTab=machines` selects the tab).
- Verify: the three files 22/22; `pnpm run typecheck:frontend` exit 0; eslint on the touched
  files 0 problems.
- Review protocol (kpi-ui-craft 11): static pass ✓ for all new files (tokens only, Lucide icons
  with `aria-hidden`, labelled search, icon button with `aria-label`, sentence case, dates
  dd/mm/yyyy, numbers `vi-VN` + tabular). Motion: only colour transitions and the press scale of
  the filter buttons (existing token durations); no `transition-all`, no animation added — no
  rows to report. Browser pass with four seeded test machines (`ZZTEST-PC1..4`, removed after):
  `.tmp/ecus-operators/d1/` 1440 and 390, light and dark, admin and guest — no horizontal page
  scroll (scrollW = clientW), no console error, no failed request, guest sees no actions; the
  first table row starts at 254px at 1440 (the MST tab of the same page starts at 275px; same
  page-chrome cause as bead cng-lh7q). Touch widths: filter buttons and the row menu button grow
  to 44px on coarse pointers. Grep gates on the new files: nothing printed.

## 2026-12-07 - Task C4: split mode (several people on one MST)

- Done: new `server-v4/src/modules/ecus-operators/splitPlan.ts` — `classifySplit` per the 6-row
  table of design 5.2, first match wins: reviewed -> `skippedReviewed`; a person's `keep`/`actual`
  -> `skippedKeep`; no resolved staff (no facts, external, pending machine, shared only) ->
  `skippedUnresolved`; an `auto` decision whose `staff_after` no longer equals the stored staff
  (hand edit) -> `skippedManual`; stored staff already the transmitter (`samePerson`, case and
  accents ignored) -> `alreadyOk`, nothing written; otherwise `willChange` with staff -> the
  transmitter and team -> that person's team on the declaration date (roster timeline), else the
  current team. A re-split keeps the original `staff_before`/`team_before` of the first automatic
  split (`originStaff`/`originTeam`) so a later "clear" restores the person from before any split.
  Store: `readSplitCandidates({ mst?, from?, to? })` (only tax codes with a `mst_operator_modes`
  row, shared projection with `readSettleCandidates`), `readMstModes`, `putMstMode` (upsert),
  `deleteMstMode` (only the mode row — existing `auto` decisions stay), `readMstByStaff` (view
  `actual_staff` over 90 days); `applySettlement` writes `originStaff/Team` into the decision row
  when present. Service: `recordRange` gains an optional `split` port and, after the facts walk
  succeeded, classifies and applies the split of the synced range with event `operator_auto`,
  returning `operators.split.changed`; a split failure is reported in `operators.failed` as
  "Chưa tự chia được tờ khai theo người truyền: <lý do>" and never fails the sync. Machines
  service: `putMstMode`, `splitPreview`, `split` (stale count -> 409 `preview_stale`, nothing
  written), `GET /mst-summary` now also returns `mode`, `byStaff` and `suggestSplit`
  (`splitSuggestion`, `{ suggest: false, people: [] }` below the bar). Routes `PUT /mst-mode`
  ("Gán MST" permission), `POST /split/preview` and `POST /split` (permission to edit
  declarations; optional MST, optional range of at most 366 days). `declarationsRoutes.ts` wires
  the split port into the sync hook (`readMachinesRoster(options.teamsReader)`); the roster reader
  moved into the service file so both routers share it.
- Tests: `tests/server-v4/splitPlan.test.js` (9: every table row + case-only difference, unknown
  team, re-split keeps the origin), routes +7 (mode on/off, 403, 400, preview counts across all
  five classes, stale 409, apply with `operator_auto`, range > 366 -> 400, summary with split
  suggestion), service +4 (split after facts with `split.changed`, split failure keeps the sync
  ok with the sentence, no split port -> no split, facts failure -> no split), store +4 (split
  candidates only of split MSTs, mode upsert/delete without touching decisions, origin kept,
  modes/byStaff mapping).
- Verify: edited files 110/110; `tsc -p tsconfig.server-v4.json --noEmit` exit 0;
  `pnpm run lint:server-v4` exit 0; `pnpm test:safe:server` PASS 189 files / 2180 passed / 1 skipped.
- Acceptance on the test stack (`node .cutover/accept-c4-split.mjs`, all PASS, no ECUS call):
  MST 2300901552, two unreviewed declarations, machines `ZZTEST-PC1` (Đặng Thu Hà) and
  `ZZTEST-PC2` (Lê Thị Hồng Hạnh) with SQL facts; mode on via the API; summary `mode: split`;
  preview 2, stale 409, apply 2 — each declaration credited to its transmitter with an `auto`
  decision, one `operator_auto` event each and view state `auto_split`; an immediate re-preview
  found 0 to change and 2 already right; mode off -> the split of every split MST finds no
  candidate while the `auto` decisions stay. All test data removed (declarations 375, facts 0,
  decisions 0, events 1631, machines 0, modes 0 before and after). The automatic split inside a
  real synchronisation is covered by the service tests only: running a sync on the test stack
  would read the real ECUS.
- Decisions taken: the split classifies with `resolveOperator` on the stored facts instead of
  the view's `state` column — the view reports `auto_split` for already split rows and so hides
  whether a transmitter still resolves; the rules are the same pure functions the view was
  checked against (22/22 in A0). The split inside `recordRange` runs only when the facts walk
  succeeded. 400 sentences not in the design: "Thiếu mã số thuế hoặc chế độ không hợp lệ.",
  "Khoảng ngày tối đa 366 ngày."

## 2026-12-07 - Task C3: re-apply leaves settled declarations alone

- Done: `postgresMstReapplyStore.ts` candidate SQL reads `EXISTS (SELECT 1 FROM
  declaration_operator_decisions x WHERE x.declaration_id = d.id::text AND x.decision IN
  ('actual', 'auto')) AS operator_decided` (amendment: `auto` protects like `actual`) and maps it;
  `mstReapplyPlan.ts` gains the candidate field `operator_decided` and the counter
  `skippedOperatorDecision`, tested after `skippedReviewed` and before `skippedManual`, unaffected
  by `includeManual`. `mstAssignmentsService.ts` passes the counter through the preview response
  (needed so the dialog can show it). `ReapplyDialog.jsx` shows
  "Không đổi: {a} đã duyệt, {b} đã sửa tay, {c} ngoài giai đoạn, {d} làm hộ đã chốt." when the
  count is not 0 (new copy key `skippedWithOperator` in `mstPeriodsCopy.js`, where all the
  dialog's text lives); otherwise the old sentence stays.
- Tests (red first): `mstReapplyPlan.test.js` +5 (decided and changing -> skippedOperatorDecision
  1 / willChange 0; same with `includeManual: true`; reviewed and decided -> skippedReviewed;
  unchanged and decided -> unchanged; undecided -> counter 0), `postgresMstReapplyStore.test.js`
  +2 (SQL text, plan through the store), `tests/mstReapplyDialog.test.jsx` +1 ("1 làm hộ đã
  chốt"); `postgresMstAssignmentsRoute.test.js` expectation gained `skippedOperatorDecision: 0`.
- Verify: edited files green (server 80/80, dialog 19/19); typecheck server exit 0;
  `pnpm test:safe:server` PASS 188 files / 2156 passed / 1 skipped.
- Acceptance on the test stack (`node .cutover/accept-c3-reapply.mjs`, all PASS): MST
  2301106645, preview before: unchanged 15, skippedManual 8; after temporarily deciding `actual`
  on its 23 hand-edited declarations: skippedManual 0, skippedOperatorDecision 8, unchanged and
  total unchanged; with `includeManual` still willChange 0. Temporary decision rows removed
  (0 before, 0 after).
- Note: no browser screenshot for the one-sentence dialog change; the group D review takes the
  screenshots of these screens.

## 2026-12-07 - Task C2: settlement (settlePlan + routes)

- Done: new `server-v4/src/modules/ecus-operators/settlePlan.ts` — `classifySettlement` per the
  design 5.2 table, first matching row wins: reviewed -> `skippedReviewed`; `clear` without a
  decision -> `skippedNotSettled`, with one -> remove it and restore `staff_before`/`team_before`
  only when the decision was `actual` or `auto` and the current staff is still `staff_after`;
  `actual`/`keep` compute `operatorState` with decision `''` (so `auto` counts as undecided) and
  skip anything not `mismatch`; `keep` writes only the decision; `actual` writes the actual
  person and the team of that person in the roster, else the current team (T9). Store:
  `readSettleCandidates(keys)` (one SELECT by `declaration_no || '_' || branch_code`, facts and
  decision joined) and `applySettlement({ changes, actor, now, eventType? })` in one
  transaction: `UPDATE declarations ... WHERE ... reviewed = FALSE AND deleted_at IS NULL` for
  rows that write staff, one unnest upsert of decision rows, one DELETE for cleared rows, one
  event per change (`operator_decision`, or `operator_auto` for C4); every statement re-checks
  not reviewed / not deleted. Service: `settlePreview` (counts + sample <= 200) and `settle`
  (recomputes the plan; a different `expectedWillChange` is 409 `preview_stale` with the design
  sentence and writes nothing). Routes `POST /settle/preview` and `POST /settle` need the
  permission to edit declarations — `importEdit` or `accountManage`, the check of
  `POST /declarations/bulk`; keys 1..5,000, choice `actual`/`keep`/`clear`.
- Tests: `tests/server-v4/settlePlan.test.js` (13: every table row incl. the amendment `auto`
  rows, clear after a hand edit, already-settled `actual` again, T9 without a roster team),
  routes +8 (preview counts, 409 stale with nothing written, settle actual, clear restores, 403
  without edit permission, 401, 400, 501), store +4 (two `actual` changes: one transaction,
  UPDATE containing `reviewed = FALSE`, two decision rows, two `operator_decision` events;
  clear deletes the decision and keeps the event; `operator_auto`; candidate mapping).
- Verify: edited files 70/70; `tsc -p tsconfig.server-v4.json --noEmit` exit 0;
  `pnpm run lint:server-v4` exit 0; `pnpm test:safe:server` PASS 188 files / 2149 passed / 1 skipped.
- Acceptance on the test stack (`node .cutover/accept-c2-settle.mjs`, all PASS, no ECUS call):
  one real unreviewed declaration, facts + machine `ZZTEST-PC1` owned by another roster person
  inserted with SQL; preview actual 1; stale settle 409 with nothing written; settle actual
  moved the staff and team, wrote the `actual` decision and one `operator_decision` event, and
  the view read `settled_actual`; a second preview found 0; `clear` restored the original
  person and team and removed the decision. Everything test-made was removed: declarations 375,
  facts 0, decisions 0, events 1631, machines 0 before and after.
- Decisions taken: 400 sentences not given by the design — keys: "Cần chọn từ 1 đến 5.000 tờ
  khai.", choice: "Cách xử lý không hợp lệ.", missing expected count: "Thiếu số tờ đã xem
  trước."; the sample carries the declaration id like design 5.3 lists it (`SettleChange[]`).

## 2026-12-07 - Task C1: module ecus-operators + machines API

- Done: new `server-v4/src/modules/ecus-operators/machinePlan.ts` — `planMachineUpdate` per the
  design 5.2 table (empty name, unknown kind, staff without owners, owners dropped for every kind
  but `staff` including `shared`, `unknown_staff` via `samePerson` with the roster spelling stored,
  bad or reversed dates, 409 `machine_owner_overlap` naming the machine and both ranges as
  dd/mm/yyyy with `…` for an open end) and `EcusOperatorsHttpError`. Store gains `readMachines`,
  `readMachineStats(since)` (per transmitting machine = official, else provisional; declarations
  not deleted from `since`; last transmit; `xmlOnly`; distinct tax codes), `replaceMachine` (one
  transaction: upsert, delete owners, insert owners with unnest; the deferred trigger's 23P01 at
  COMMIT propagates and rolls back), `markExternal` (one transaction) and `readMstSummary`
  (`{ total, byMachine }`). Service: `recordRange` now shares a throwing `walkRange` with the new
  `createEcusMachinesService` (`listMachines` with `currentOwner`, `declarations90`,
  `lastTransmitAt`, suggestion per design 5.3 using the roster with aliases (T17);
  `updateMachine` maps a store 23P01 to 409; `markExternal` 1..500 names; `mstSummary` 90 days;
  `refetch` at most 7 days, runner failure -> 502 `ecus_unavailable` with the design sentence).
  New `ecusOperatorsRoutes.ts` (GET /machines and /mst-summary for signed-in users and guests,
  machine writes need `mstEdit` or `accountManage` — the check `POST /mst-assignments/batch`
  uses — `/refetch` needs `accountManage`, every route 501 `not_supported` without PostgreSQL)
  and `ecus-operators.module.ts`, registered in `module-catalog.ts` (where `hq-agencies` is
  registered) and wired in `build-v4-app.ts` with the declarations page pool and the same ECUS
  runner resolution the declarations router uses. `index.ts` needed no change: it re-exports the
  catalog. `GET /mst-summary` returns `{ ok, since, total, byMachine }`; the split fields
  (`mode`, `byStaff`, `suggestSplit`) belong to C4.
- Tests: `tests/server-v4/machinePlan.test.js` (12, every row incl. `shared`),
  `tests/server-v4/ecusOperatorsRoutes.test.js` (26: guest read, MRHOC and alias HABE
  suggestions, external suggestion, current owner, PUT shared, 403, 401, overlap 409 sentence,
  store 23P01 -> 409, unknown staff, mark-external of 2, 501 on every route, refetch 8 days 400,
  refetch 7 days 200, runner throws 502, refetch without accountManage 403), store tests +7.
  `moduleCatalog.test.js` and `v4RolloutStatus.test.js` keep literal module lists — both gained
  `ecus-operators` (intended).
- Verify: edited files green; `tsc -p tsconfig.server-v4.json --noEmit` exit 0;
  `pnpm run lint:server-v4` exit 0; `pnpm test:safe:server` PASS 187 files / 2124 passed / 1 skipped.
- Acceptance on the test stack, no ECUS call: `.cutover/accept-c1-machines-read.mjs` all PASS
  (GET /machines and /mst-summary 200 on real PostgreSQL, anonymous PUT 401) and
  `.cutover/accept-c1-machines-write.mjs` all PASS with machines `ZZTEST-PC1/2` (two adjoining
  owner periods stored with NULL open ends and `currentOwner` the later person; overlap 409 with
  the dd/mm/yyyy sentence and nothing changed; `shared` drops owners; mark-external of 2); test
  machines deleted, counts before = after (machines 0, owners 0, declarations 375).
- Decisions taken: names valid for `PUT` owners are the active members plus the departed list
  of the roster (a past owner period may name someone who left); suggestions use active members
  only. The store 23P01 race answers "Máy <máy> có hai người phụ trách trùng ngày." (no ranges
  known at that point). Mark-external error sentence: "Danh sách máy cần có từ 1 đến 500 máy.";
  refetch bad dates: "Khoảng ngày không hợp lệ.", over 7 days uses the bridge sentence
  "Khoảng ngày lấy thông tin máy tối đa 7 ngày." The ecus-operators router builds its own
  default ECUS runner (same factory as the declarations router) instead of sharing the instance,
  to keep `declarationsRoutes.ts` out of this task.

## 2026-12-07 - Task B3: synchronisation hooks + page-store reading

- Done: `declarationsImportService.ts` — optional eighth constructor port `operators`; inside
  `commitEcusImport` only, after the other after-commit steps and only when the payload did not
  carry `rawRows`, `operators.recordRange(source.range, commitActor)` runs and its result rides
  the commit response as `operators` (`null` otherwise). Because auto-sync window and backfill
  commits reach `commitEcusImport` through `jobService.createCommitJobAndWait` and never carry
  `rawRows`, the one hook covers wizard, window and backfill commits — no separate hook inside
  `ecusAutoSyncService.ts` was needed (T18 satisfied structurally; `recordRange` never throws, so
  the commit cannot fail from it). `declarationsRoutes.ts` wires the port in PostgreSQL mode
  only, with `createPostgresEcusOperatorsStore({ pool })` and the first runner that really has
  `fetchOperators`. `declarationPageQuery.ts` — `mismatch`/`pendingMachine` join `KNOWN_FLAGS`,
  match nothing in memory, strip gains both zeros. `declarationPageService.ts` — `decorateRow`
  keeps `row.operator` instead of overwriting it with `null`.
  `postgresDeclarationPageStore.ts` — page count/id/keys queries `LEFT JOIN
  declaration_operator_view` (direct `v.state = ...` filter, the shape A0 measured fastest) only
  when one of the two flags is active, via `pageFromClause(query)`; the rows-by-ids query always
  joins the view plus `declaration_operators` and maps `row.operator` (null without facts); the
  strip query joins the view and counts both flags. Tests: new
  `tests/server-v4/ecusOperatorsSyncHook.test.js` (5: ECUS commit records once with the source
  range and returns `operators`; `rawRows` commit neither calls nor returns; unwired port stays
  null; a failed recordRange cannot hurt the commit; a job-service commit in the auto-sync shape
  records — with a minimal in-memory job store because `runCommitJob` exits early when the store
  reads nothing). Extended `postgresDeclarationPageStore.test.js` (flag SQL shape, conditional
  join, operator mapping with/without facts, strip counts) and `declarationPageQuery.test.js`
  (parse + in-memory twin). Existing expectations in `declarationPageRoutes.test.js` and
  `postgresDeclarationsRoute.test.js` were updated for the two intentional shape additions the
  design mandates (strip keys, `operators` in the commit response).
- Verify: edited files — hook 5/5, page store 25/25, query 36/36, routes regression pair 23/23.
  `pnpm test:safe:server` PASS — 185 files / 2079 passed / 1 skipped.
  `tsc -p tsconfig.server-v4.json --noEmit` exit 0. `eslint server-v4` exit 0.
- Acceptance on the test stack (`node .cutover/accept-b3-operator-page.mjs`, all PASS):
  `GET /api/v4/declarations/page?month=2026-11&pageSize=1` rows carry the `operator` key; one
  SQL-inserted facts row (`PC-B3TEST`) surfaced end-to-end as
  `operator: { state: 'pending_machine', transmitPc: 'PC-B3TEST', ... }`; both flag filters
  answer 200 on real PostgreSQL; the strip counted `pendingMachine: 1` while the row existed;
  the facts row was deleted afterwards and declarations counted 375 before and after.
- Decisions taken: `ecusAutoSyncService.ts` needed no edit — verified the auto-sync payload
  never carries `rawRows` (`createCommitJobAndWait` normalises it away) so the single commit
  hook covers it. Acceptance script reads `month=2026-11` because the test data lives in
  November; the literal `pageSize=1` Done-when is checked on the same request. Facts table
  columns are `NOT NULL DEFAULT ''` — the acceptance INSERT mirrors that shape.

## 2026-12-07 - Task B2: store upsertFacts/ensureMachines + service recordRange

- Done: `server-v4/src/modules/ecus-operators/postgresEcusOperatorsStore.ts` new — `upsertFacts`
  one parameterised `INSERT ... unnest ... ON CONFLICT (declaration_no) DO UPDATE` returning the
  affected count, `ensureMachines` one `INSERT ... ON CONFLICT (pc_name) DO NOTHING RETURNING
  pc_name` returning the names actually added, both no-ops without a query on empty input.
  `ecusOperatorsService.ts` new — `mapOperatorRow`/`mapOperatorRows` per design 4 (declaration
  number via `normalizeDeclarationNumber`, machine names via `normalizePcName` from
  `packages/domain`, times as 19-char text, `is_import_xml === 1`, `official_local === 1`,
  non-negative `draft_fields`; duplicates keep the row with `official_pc` then the greater
  `official_at`), `splitRangeSteps` (consecutive inclusive steps of at most 7 days, oldest
  first) and `recordRange` which never throws: on error it stops, keeps the counts it has and
  reports `failed` starting with "Chưa lấy được thông tin máy từ ECUS:". Tests:
  `tests/server-v4/postgresEcusOperatorsStore.test.js` (4) and
  `tests/server-v4/ecusOperatorsService.test.js` (11), covering every row of the task table —
  both real example rows of design 4, machine-name normalisation, duplicate preference, empty
  `so_tk` skipped, 20 days = 3 steps oldest first with counts added, a failing step stops the
  walk with step 1 stored and step 3 never called, and machinesAdded counting only new names.
- Decisions taken: domain rules reach the server through a relative `createRequire` path
  (`../../../../packages/domain/src/operatorRules.js`) — the same pattern the runner already
  uses for `apps/ecus-bridge/src/sqlBridge.js`, which works because `server-v4/src/modules/x`
  and `dist/server-v4/modules/x` sit at the same depth; no package.json change was needed and
  `@kpi/domain` stays out of the dependency list. `upsertFacts` returns the driver `rowCount`.
  Test files import server TS modules with the explicit `.ts` extension like the neighbouring
  store tests.
- Verify (run now): the two test files → 15/15 passed; `pnpm run typecheck:server-v4` → exit 0;
  `pnpm run lint:server-v4` → exit 0, no warnings.
- Bead `cng-ubvz.5` closed.
- Next: task B3 (synchronisation hook + page-store reading of the view + the two filter flags).

## 2026-12-07 - Task B1: operator query constant + bridge fetchDeclarationOperators

- Done: `packages/backend-shared/src/ecus/operatorQuery.js` + `.d.ts` new — `ECUS_OPERATOR_QUERY`
  copied character for character from design section 4, `MAX_OPERATOR_RANGE_DAYS = 7`, exported
  from the ecus `index.js`/`index.d.ts`. `bridgeService.js` + `.d.ts`: new
  `fetchDeclarationOperators(range, config)` beside `fetchDeclarationInventory` — same
  connection/pool code, `from`/`to` inputs as `sql.DateTime`, request timeout from the
  connection config, one `request.query(ECUS_OPERATOR_QUERY)`, returns `result.recordset`;
  throws `Error('Khoảng ngày lấy thông tin máy tối đa 7 ngày.')` for ranges over 7 days before
  touching the pool. `ecusCoDiscrepancyRunner.ts`: new `fetchOperators(range, options?)` loading
  the ECUS config exactly like `fetchInventory` (per-request `requestTimeout` override in
  seconds, converted to ms). Tests: `tests/server-v4/ecusOperatorQuery.test.js` (query text —
  no mutation keywords, `@from`/`@to`, count of `dbo.` equals count of `WITH (NOLOCK)`, no
  semicolon, no ` AS off`, only the four expected tables) and
  `tests/server-v4/ecusOperatorFetch.test.js` (fake pool: one query call with the constant,
  inputs set, recordset returned; 8 days rejected without querying; exactly 7 days accepted;
  no server rejects with the same sentence as `fetchDeclarations`).
- Deviation noted honestly: implementation written before the test files (the design fixes the
  query text and the function shape character for character); tests were then written from the
  task table, not from the code — first run green 11/11.
- Decisions taken: the range guard compares `to - from > MAX_OPERATOR_RANGE_DAYS` in
  milliseconds with `to` at end-of-day, so an inclusive 7-day range passes and an 8-day range
  throws; the test harness implements the injected `normalizeRangeDate` faithfully (isEnd →
  23:59:59.999) so the boundary is exercised for real.
- Verify (run now):
  - `vitest ecusOperatorQuery.test.js + ecusOperatorFetch.test.js --environment node` →
    11/11 passed.
  - `pnpm run typecheck:server-v4` → exit 0.
  - `pnpm test:safe:server` → PASS, 182 files, 2050 passed / 1 skipped (pre-existing skip).
- Bead `cng-ubvz.4` closed.
- Next: task B2 (store upsertFacts/ensureMachines + recordRange).

## 2026-12-07 - Task A2: migration 022 applied on the test stack, all checks pass

- Done: `server-v4/src/migration/files/022_ecus_operators.ts` new, registered in `index.ts`.
  Five tables + trigger + `declaration_operator_view` written exactly like design section 2
  (the view carries the A0 corrections: join-based shape, actual_staff with assignee fallback).
  The overlap trigger of `ecus_machine_owners` adapts the pattern of migration 016 to the two
  nullable DATE columns (same error code 23P01, NULL = unbounded, both bounds inclusive).
  The migration also installs `update_updated_at` triggers for `ecus_machines` and
  `mst_operator_modes` (required by the migrationFiles registry test — caught red first, then
  added). Removed one unused import in `tests/operatorRules.test.js` (lint warning of A1).
- Verify (run now):
  - `vitest migrationFiles.test.ts + migrationEngine.test.js` → 48/48 passed (first red on the
    missing updated_at triggers, green after the fix).
  - `pnpm run build:server-v4` → exit 0.
  - `node .cutover/run-migration.mjs` → `{"appliedCount":1,"actualVersion":22,...,"runtimeRW":"verified"}`;
    second run → `appliedCount:0` (idempotent).
  - `.cutover/a2-verify-migration.tmp.mjs` → ALL PASS: five tables exist, view exists, view row
    count 375 = declarations 375, columns exactly
    `actual_staff,declaration_id,state,transmit_pc,transmit_source`, adjacent inclusive owner
    periods insert fine, overlapping period rejected with `23P01`, view states within the enum
    (real rows all `no_data` — no facts yet, expected).
- Decisions taken: the probe transaction uses `SET CONSTRAINTS ALL IMMEDIATE` because the
  overlap trigger is deferred (constraint triggers fire at commit otherwise); everything rolled
  back, no test rows left behind.
- Bead `cng-ubvz.3` closed.
- Next: task B1 (ECUS operator query constant + bridge fetchDeclarationOperators).

## 2026-12-07 - Task A1: pure rules operatorRules.js, 63/63 tests green

- Done: `packages/domain/src/operatorRules.js` + `.d.ts` (8 pure functions of design section 3:
  `normalizePcName`, `fold`/`samePerson`, `transmitOf`, `ownerOn`, `resolveOperator`,
  `operatorState`, `suggestOwner` with roster aliases, `splitSuggestion`), exported from
  `packages/domain/src/index.js` and `index.d.ts`; `tests/operatorRules.test.js` new. Every row
  of the design tables runs: the 15 amendment rows of 3.2 plus the boundary rows validated in A0
  (auto with unresolvable machine falls back to assignee; empty facts + decision actual stays
  no_data; inclusive owner bounds; pending the day after), the original 16 rows of the
  pre-amendment table with `draftPc: ''`, the 5 `transmitOf` rows of 3.3, the `suggestOwner`
  rows of 3.4 including alias and shared-machine rows, the 4 `splitSuggestion` rows, and the
  small extra table of the task (`normalizePcName`, `samePerson`, `ownerOn`).
- Deviation noted honestly: test file written before implementation, but the red run was not
  executed before writing the implementation (first run was already green). Expected values come
  from the spec tables, not from the code, so the tests remain independent evidence.
- Decisions taken: `splitSuggestion` returns `null` when the bar is not passed (the test table
  of design 3.4 expects `null`, the positive case returns `{ suggest: true, people }`).
  `ownerOn` accepts a datetime in `isoDate` and compares on its first 10 characters so callers
  can pass either a date or a timestamp. `suggestOwner` hard-blocks `MRONE`/`SERVER` before any
  matching (design 3.4: shared machines are never guessed).
- Verify (run now):
  - `pnpm exec vitest run tests/operatorRules.test.js --maxWorkers=2` → `Test Files 1 passed (1)`,
    `Tests 63 passed (63)`.
  - `pnpm run typecheck:frontend` → exit 0, no errors.
  - `pnpm run typecheck:server-v4` → exit 0, no errors.
- Bead `cng-ubvz.2` closed.
- Next: task A2 (migration 022).

## 2026-12-07 - Task A0: amendment merged, view validated 22/22, spec ready for execution

- Merged `amendment-2026-12-06.md` into requirements.md (facts E15-E21, decisions L9-L11 and
  T11-T20, machine kind `shared`, states `auto_split`/`shared_only`, new section R4A split mode,
  sync line with "tự chia K tờ"), design.md (migration 022 tables + corrected view, walk
  official/draft/provisional in 3.2, `resolveOperator`/`splitSuggestion` in 3.x, split mode in
  5.x, list of run 1 in 6.x, tests and risks) and tasks.md (A0 done entry, A1/A2/B3/C1/C2
  adjusted, new task C4 split mode, D1-D4 and E1-E3 adjusted, order A1..E3 with C4). Every
  reference to the deleted `src/components/dataImporter/`, `declSearch.js` filter,
  `postgresDeclarationAsyncReader.ts` change and migration 019 was replaced by the real round-1
  shape. The amendment file was deleted after the merge.
- View validation on the test stack in one rolled-back transaction (script
  `.cutover/a0-view-check.tmp.mjs`, fixtures r01-r16 of the amendment plus boundary rows
  x01-x06). The first run exposed one real bug of the original amendment view SQL: a decision
  `actual`/`auto` whose machine resolves to nobody returned an empty `actual_staff` where the
  pure rules fall back to the assignee. Corrected in design section 2 (state computed first in
  `stated`, `actual_staff` derived from the state with `COALESCE(owner, assignee, '')` for
  `settled_actual`/`auto_split`). After the correction:

| dong | bang spec | oracle (ham thuan) | view SQL | spec=oracle | oracle=view |
|---|---|---|---|---|---|
| r01 | official/match/Lê Thị Hồng Hạnh | official/match/Lê Thị Hồng Hạnh | official/match/Lê Thị Hồng Hạnh | OK | OK |
| r02 | official/mismatch/Đặng Thu Hà | official/mismatch/Đặng Thu Hà | official/mismatch/Đặng Thu Hà | OK | OK |
| r03 | draft/mismatch/Đặng Thu Hà | draft/mismatch/Đặng Thu Hà | draft/mismatch/Đặng Thu Hà | OK | OK |
| r04 | draft/mismatch/Nguyễn Thế Linh | draft/mismatch/Nguyễn Thế Linh | draft/mismatch/Nguyễn Thế Linh | OK | OK |
| r05 | draft/match/Nguyễn Vũ Phương Huyền | draft/match/Nguyễn Vũ Phương Huyền | draft/match/Nguyễn Vũ Phương Huyền | OK | OK |
| r06 | official/match/Nguyễn Vũ Phương Huyền | official/match/Nguyễn Vũ Phương Huyền | official/match/Nguyễn Vũ Phương Huyền | OK | OK |
| r07 | provisional/mismatch/Nguyễn Vũ Phương Huyền | provisional/mismatch/Nguyễn Vũ Phương Huyền | provisional/mismatch/Nguyễn Vũ Phương Huyền | OK | OK |
| r08 | none/shared_only/∅ | none/shared_only/∅ | none/shared_only/∅ | OK | OK |
| r09 | none/shared_only/∅ | none/shared_only/∅ | none/shared_only/∅ | OK | OK |
| r10 | official/pending_machine/∅ | official/pending_machine/∅ | official/pending_machine/∅ | OK | OK |
| r11 | official/external/∅ | official/external/∅ | official/external/∅ | OK | OK |
| r12 | official/external/∅ | official/external/∅ | official/external/∅ | OK | OK |
| r13 | official/auto_split/Đặng Thu Hà | official/auto_split/Đặng Thu Hà | official/auto_split/Đặng Thu Hà | OK | OK |
| r14 | official/settled_keep/Đặng Thu Hà | official/settled_keep/Đặng Thu Hà | official/settled_keep/Đặng Thu Hà | OK | OK |
| r15 | official/unassigned/Đặng Thu Hà | official/unassigned/Đặng Thu Hà | official/unassigned/Đặng Thu Hà | OK | OK |
| r16 | none/no_data/∅ | none/no_data/∅ | none/no_data/∅ | OK | OK |
| x01 | official/auto_split/Lê Thị Hồng Hạnh | official/auto_split/Lê Thị Hồng Hạnh | official/auto_split/Lê Thị Hồng Hạnh | OK | OK |
| x02 | none/no_data/∅ | none/no_data/∅ | none/no_data/∅ | OK | OK |
| x03 | official/mismatch/Nguyễn Thế Linh | official/mismatch/Nguyễn Thế Linh | official/mismatch/Nguyễn Thế Linh | OK | OK |
| x05 | official/mismatch/Nguyễn Thế Linh | official/mismatch/Nguyễn Thế Linh | official/mismatch/Nguyễn Thế Linh | OK | OK |
| x04 | official/pending_machine/∅ | official/pending_machine/∅ | official/pending_machine/∅ | OK | OK |
| x06 | official/pending_machine/∅ | official/pending_machine/∅ | official/pending_machine/∅ | OK | OK |

spec!=oracle: 0; oracle!=view: 0; tong 22 dong

- Boundary rows proven: decision `auto` with an unresolvable machine falls back to the assignee
  (x01); empty facts plus decision `actual` stays `no_data` — row 1 of the state table wins (x02);
  the owner period end date is inclusive (x03/x05); one day later the state is `pending_machine`
  (x04/x06).
- Performance guard (design 5.5 acceptance): measured on the 100,000-row scratch database
  `kpi_loadtest` with the migration-022 tables and view created and facts rows in place (script
  `.cutover/a0-flags-perf.tmp.mjs`). **The guard first FAILED badly and caught a real design
  flaw**: with the owner lookup as a correlated subquery the planner cannot flatten the view —
  the page request cost 3,187 ms with no flag, 54,006 ms with `mismatch` and 26,473 ms with
  `pendingMachine`. After rewriting the owner lookup as a plain `LEFT JOIN` on the period range
  (identical rows — the overlap trigger guarantees at most one matching period; re-validated
  22/22 against the pure rules), the medians of 3 runs were:

  | page request (rows + count) | no flag | mismatch | pendingMachine |
  |---|---|---|---|
  | EXISTS shape (first design) | 257 ms | 763 ms | 756 ms |
  | direct `v.state` filter (adopted) | 302 ms | **425 ms** | **283 ms** |

  KET LUAN A0 buoc 4 (view v2 flatten): PASS — every shape under the 1,000 ms guard; design 5.5
  adopts the direct filter because the view join is one-to-one and the EXISTS shape sat close to
  the threshold. Scratch database dropped afterwards; state distribution of the fixture:
  mismatch 67,216 / match 8,276 / external 7,451 / pending_machine 6,135 / unassigned 5,593 /
  shared_only 5,329 of 100,000 rows.
- The validation script `.cutover/a0-view-check.tmp.mjs` and the measurement script
  `.cutover/a0-flags-perf.tmp.mjs` are kept in `.cutover` as evidence (tmp names, not part of
  the product). `amendment-2026-12-06.md` was deleted — its content now lives only in the three
  spec files.
- Next: hand the spec to the execution model (prompt in `handoff-prompt.md`), order A1, A2, B1,
  B2, B3, C1, C2, C3, C4, D1, D2, D3, D4, E1, E2, E3.

## 2026-12-06 - Becomes run 2 of the "Tờ khai" upgrade; amendment written (not started)

- Lan asked for MSTs worked by several people to be split automatically from the ECUS history
  and described the shared machine `MRONE`. Second ECUS survey (read only): facts E15 to E21 in
  `amendment-2026-12-06.md`. Result: walking official, draft, provisional machine and skipping
  shared machines resolves MST 2300861878 completely to Đặng Thu Hà or Lê Thị Hồng Hạnh, and the
  MST of declaration 108884673110 except the declarations transmitted only by shared or outside
  machines.
- Written: `amendment-2026-12-06.md` (new rules with test tables, machine kind `shared`, split
  mode per MST, automatic decision `auto`, SQL view for filtering, migration 022, list of run 1
  as the host of the interface), `handoff-prompt.md` (prompt 0 merge, prompt 1 execute, prompt 2
  accept). `tasks.md` header points to the amendment.
- Not verified: the SQL view of amendment section 4 was not run. Task A0 creates it in a
  rolled-back transaction and compares it with `operatorState` before anything is built.
- Order: after task D3 of `.kiro/specs/declarations-page-upgrade/`.
- Next: task A0 (acceptance model of run 1), then A1.

## 2026-12-01 - Spec written (not started)

- Done: requirements.md, design.md, tasks.md written after reading the real ECUS database (SELECT
  only) for declarations 108875275500 (made and transmitted on machine MRHOC) and 108863684750
  (XML import transmitted by machine PG3-PC). The query of design section 4 was run on the real
  database: 7 days, 852 rows, 11.6 seconds; both declarations returned the expected facts.
- Numbers of the survey are in task.md (entry "Khao sat 2026-12-01").
- Decisions of Lan: L1 to L8 in requirements section 2.
- Order: start after spec kpi-reconcile-and-rules is finished (shared files).
- Recommendation to Lan and IT, not a code task: a read-only ECUS account for the KPI system
  instead of sa.
- Next: task A1.
