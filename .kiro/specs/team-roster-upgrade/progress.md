# Progress: team roster upgrade

Epic bead: `cng-2kqj`. Ledger of the run, newest entry on top. After every task append: task id,
bead id, commit hash, the last lines of each Verify command, decisions taken under rule 5 of
`tasks.md`, and anything left open.

## 2026-12-20 - commit cục bộ 4df9ef5

Lan bảo commit, không push. Gồm mũi tên tờ khai trên Báo cáo và các chỉnh trang Tổ đội từ 20/12.

## 2026-12-20 - cột Tài khoản rộng hơn, nét dọc giữa các cột

Lan yêu cầu tăng độ rộng cột Tài khoản và thêm nét phân cách mờ giữa các cột, giống nét sẵn
có giữa MST đang giữ và Tháng 12. Cột Tài khoản từ 96px lên 144px. Mọi cột sau Nhân viên có
`border-l border-ds-border-subtle`. Bảng tối thiểu 1050px khi hiện cột Tài khoản.

Verify: test đỏ rồi xanh; teamRosterTable + teamRosterPage 34 PASS; test:safe:all PASS 726
file, 8125 test, 0 fail, 2 skip; lint 0 lỗi. Live 4180: cột Tài khoản 144px; nét 1px giữa
các cột, cột Nhân viên không có nét trái; 1440 sáng/tối; 1024/768/390 bảng cuộn trong khung;
khách không thấy cột Tài khoản, không 401/403.

## 2026-12-20 - dải số, tooltip, mũi tên nhỏ, cột bảng

Lan yêu cầu dải đầu trang nổi hơn; bỏ ô tháng 11 riêng, gắn mũi tên; tooltip chi tiết hơn;
mũi tên nhỏ hơn; cột hợp lý hơn. Dải: số 20px, còn 6 mục, tháng này có mũi tên compact.
Tooltip: tháng này, tháng trước, mức tăng giảm. Cột tên 288px, phần rộng còn lại về Ghi chú.

Verify: test đỏ rồi xanh; 4 file 40 PASS sau chỉnh cột; lint 0 lỗi; live 4180 dải không còn
Tháng 11; Mai tooltip đủ 3 dòng; 1440 cột tên 288 / ghi chú 314; 1024 dải một hàng; 390 dải
xuống dòng; khách xem được.

## 2026-12-20 - bảng chỉ hiện tháng này, mũi tên so với tháng trước

Bead `cng-f90v`. Lan yêu cầu bỏ hai nhóm cột tháng, chỉ giữ tháng hiện tại, gắn mũi tên tăng
giảm. Bảng hiểu hai chỉ số là Tờ khai và Điểm. Dải số đầu trang và panel nhân viên vẫn hiện
hai tháng. Rê chuột vào ô thấy số tháng trước. min-w bảng 980px để cột tên không bị bóp ở 1024.

Verify: test đỏ rồi xanh; 6 file 132 PASS; lint 0 lỗi; typecheck:frontend vẫn lỗi sẵn
appShellNavigation.ts:208. Live 4180: không còn Tháng 11 trên bảng; Mai 284 giảm 180 tờ,
551,6 giảm 485,2 điểm; 1440 sáng/tối không cuộn ngang trang; 1024/768/390 bảng cuộn trong khung;
khách xem được, không 401/403.

## D1 - Nghiem thu API (805954d)

- Script: .cutover/accept-team-roster-api.mjs theo dung bang nghiem thu design muc 8 (29 checks).
- Ket qua: ok: true HAI LAN lien tiep; counts truoc = sau tren 7 bang (teams/team_members/team_memberships/team_events/declarations/declaration_events/kpi_adjustments).
- BUG THAT tim duoc nho nghiem thu: RENAME_TEAM_ACCOUNTS_SQL dung $2/$3 nhung chi truyen 2 tham so -> postgres loi "could not determine data type of parameter $1" -> rename team luon 500 tren stack that. Da sua thanh $1/$2 trong postgresTeamCommandsStore.ts va them kiem chung hoi quy vao tests/server-v4/postgresTeamCommandsStore.test.js (test cu dung pool gia nen khong bao gio thuc thi SQL that -> loi nay tron qua duoc B-nhom).
- Unit test store: 14/14 xanh sau khi sua.
- Luu y moi truong: PUT /api/v4/teams nhan truc tiep document (khong boc {document}); overview revision nam o data.roster.revision; bang declarations dung cot declaration_no/declaration_no_raw/declared_at/staff_name_snapshot/team_name_snapshot; team_events dung event_type.
- Su co va xu ly minh bach: lan chay dau script gui PUT sai shape (boc wrapper) lam xoa sach 3 to demo trong DB TEST. Da khoi phuc nguyen trang bang .cutover/seed-demo-report-data.mjs + don team_events (xac nhan counts ve dung 3/6/6/0/375 nhu ban dau) truoc khi tiep tuc. Khong du lieu that nao bi anh huong - chi stack test.
- Verify: node .cutover/accept-team-roster-api.mjs (can API test 5001 + kpi-cutover-db) -> ok: true x2.
## 2026-12-04 - task A3 xong (bead cng-i108, commit: ban commit task nay, xem git log)

- Done: migration 020 `team_roster_periods` - 3 cot mo rong (lead_member_key, aliases, left_on), bang
  team_memberships + trigger tu choi period chong lan (copy 016, so member_id), bang team_events, moc go-live
  "tu dau" cho nguoi dang lam. Dang ky vao index.ts.
- Verify: tests/server-v4/migrationFiles.test.ts + migrationEngine.test.js 47/47 xanh (test viet truoc, do dung
  ly do migration chua ton tai). Tren test stack: truoc migration team_memberships chua ton tai; sau lan 1
  (appliedCount 1, version 20): team_memberships = 6 = team_members_active = 6, distinct member = 6, khong dong
  nao legacy_member_id/legacy_team_id rong; lan 2 appliedCount 0 va moi so lieu nguyen ven - dung "khong doi gi".
  build:server-v4 PASS, lint 0 loi.
- Risk: khong co; du lieu that khi go-live se nhan moc "tu dau" cho moi nguoi dang lam - dung quyet dinh T21
  Lan da duyet. Mot loi cu phap minh tu tao khi viet test (dau phay thay cho && trong filter) - da sua ngay,
  khong anh huong.
- Decision: khong quyet them gi ngoai spec.
- Next: task A4 - teamRosterPlan.ts thuan (applyTeamCommand, 34 truong hop bang design muc 5) - TASK KHO NHAT,
  can than trong.

## 2026-12-04 - task A2 xong (bead cng-wipd, commit: ban commit task nay, xem git log)

- Done: `packages/domain/src/teamTimeline.js` thuan - lastDayOfMonth, buildTeamTimeline, resolveTeamMember,
  periodsOfMember dung design muc 3; export tu index.js; teamTimeline.d.ts theo mau ruleTimeline.d.ts.
- Verify: tests/teamTimeline.test.js 23/23 xanh (viet truoc, do dung ly do module chua ton tai; du 14 hang bang
  design + 2 truong hop phu + periodsOfMember + lastDayOfMonth); node import index.js liet ke du 4 ten;
  typecheck:frontend va typecheck:server-v4 sach; lint 0 loi (22 canh bao cu).
- Risk: khong co. Bai hoc cu tai hien mot lan: backtick trong heredoc python bi shell thuc thi - comment d.ts
  mat chu, da viet lai bang write tool. KHONG bao gio dung backtick trong heredoc.
- Decision: buildTeamTimeline tra ve { byKey: Map } la doi tuong mo (opaque) cho resolveTeamMember - design chi
  noi "an object for resolveTeamMember".
- Next: task A3 - migration 020 (bang team_roster_events + moc memberships tu roster hien co), theo design muc 4.

## 2026-12-04 - task A1 xong (bead cng-2ldw, commit: ban commit task nay, xem git log)

- Done: aliases, leadMemberId, revision/departed/formerTeams/memberships di qua duoc ca hai ban sanitize JS
  (`packages/domain/src/reportingLegacySupport.js`, `src/lib/teamRoster.js` - giu song song) va `normalizeTeamRoster`
  (TS). `mapMemberNamesToTeams` hai luot: ten chinh truoc, ten goi khac sau (ten chinh luon thang). Tai lieu cua
  hom nay (khong truong mo rong) ra y nhu cu - khong them khoa rong.
- Verify: 3 file test moi/sua 23/23 xanh (viet truoc, do dung ly do 'huong nt' chua co trong map); lenh verify cua
  spec (4 file gom teamManagerMemberPanel) 25/25 xanh; hoi quy reportingLegacyMath, adjustments, teamManager,
  teamRosterSaveFlow, postgres stores xanh het; typecheck:server-v4 sach; lint 0 loi (22 canh bao cu nguyen ven).
  Mot test JSX luc dau do do chay nham `--environment node` - loi harness, khong phai hoi quy; chay lai dung
  jsdom thi xanh.
- Risk: khong co. Test expectation ban dau cua minh sai mot cho (id cho san duoc giu nguyen, khong them tien to
  team) - da sua test, khong phai loi code.
- Decision: khong quyet them gi ngoai spec.
- Next: task A2 - teamTimeline.js thuan (buildTeamTimeline/resolveTeamMember/periodsOfMember/lastDayOfMonth),
  bang test design muc 3.

## 2026-12-03 - spec written (not started, waiting for Lan's approval)

- Files: `requirements.md`, `design.md`, `tasks.md`, `mockup.html` (open it in a browser; a
  screenshot of it is in `.tmp/team-before/mockup-1440.png`, not tracked).
- Lan's decisions (2026-12-03): L1 a move asks the day and past declarations stay with the old
  team; L2 a person who stops working is marked "Đã nghỉ từ ngày", not deleted; L3 a lead per team,
  display only; L4 numbers of the current month on the page; L5 the list "Cần xử lý"; L6 other
  spellings of a name ("tên gọi khác"). Lan did not choose the Excel import of the roster.
- Review facts (read only): code of `src/components/TeamManager.tsx`, `src/components/team-manager/*`,
  `server-v4/src/modules/teams/*`, `packages/domain/src/reportingLegacyMath.js`; test stack
  `kpi_cutover`: 3 teams, 6 members, no duplicate name, no notes; 119 MST rows, 71 linked to a
  member, 18 naming a person who is not a member; 375 declarations, 24 without staff, 29 without
  team; staff names in no team: "Linh" 5, "Hà Bé" 1; 0 of 4 accounts linked to a member;
  adjustments use team names "Tổ 1/2/3" (12 each). Screenshots of the page as it is:
  `.tmp/team-before/` (first member row at 312px; English labels "Active", "Staff", "Export Excel").
- Technical decisions T1 to T21 are in `requirements.md` section 2. The ones that change what
  users see, reported to Lan with the spec:
  - T4: the day of a move, a leave or a return cannot be in the future.
  - T13: renaming a member keeps the old name as "tên gọi khác".
  - T14: renaming a team rewrites the team name stored on declarations, adjustments and accounts.
  - T15: a move may rewrite the team stored on declarations from that day (checkbox, preview
    count, reviewed rows never changed).
  - T17: a team can be removed only when empty; a member can be deleted only when never used.
  - T21: one table grouped by team instead of the list of teams on the left.
- Things found and left out on purpose (requirements section 4): bead `cng-c25` (permission of the
  legacy storage path) stays open; the built-in roster "Team 1/2/3" on other pages; edit rights of
  the declarations list still match the account's display name, not the account link.
- Order of other work decided by Lan on 2026-12-03: this spec first, then "Điểm cộng trừ" (task
  3.6 of ui-refresh-2026); `ecus-operator-attribution` waits and its spec must be updated before it
  starts (it names migration 019, which is taken; this spec takes 020, so it becomes 021); the
  lock-date bead `cng-1bj5` is paused.
- 2026-12-03, later the same day: Lan read the clickable `mockup.html` and approved the spec, with
  one addition, L7: show the previous month next to the current month (the data of a month is
  often complete only after it ends). Requirements L7, T18, R8.10; design 6.1, 6.2, 6.3, 6.9;
  tasks C1, C2, C7 and the mockup were updated. Copy fix found while clicking the mockup: team
  names are never prefixed with the word "tổ" (design 4.3).
- Execution is handed to a lower model with `handoff-prompt.md`. Tasks A4 and B2 are the hard
  ones; if the run gets stuck there, Lan calls the spec author back.
- 2026-12-03, last change before the handoff: Lan chose a header of two levels for the month
  columns ("Tháng 11" / "Tháng 12" above "Tờ khai" / "Điểm") instead of four long labels.
  Requirements R8.10, design 6.2, task C2 and the mockup were updated.
- Next: task A1.

## A4 — teamRosterPlan.ts thuan (xong)

-  moi: applyTeamCommand + 11 lenh + toRosterDocument,
  thuan tuy (khong dong ho/database/randomUUID), khong bao gio sua state dau vao (structuredClone).
- Test viet truoc tu bang 34 hang cua design 4.4: do dung ly do (module chua co), sau do xanh 36/36
  (34 hang + toRosterDocument + bat bien deep-freeze). Loi kieu duy nhat: cmpPeriods qua hep — da nong.
- Verify: typecheck:server-v4 sach; lint:server-v4 0 loi.
- Quyet dinh ky thuat trong phan design de mo (ghi de model sau biet):
  updateMember cung chan ten trung nguoi da nghi (member_departed) nhat quan voi addMember;
  alias moi deu qua kiem tra member_name_taken; to lenh tham chieu to da xoa mem coi nhu khong ton tai;
  removeMember go lead khong kem event lead_changed (dung nguyen van design).
- Commit: 19225e4

## A5 — teamMembershipReconcile + teamsOverview (xong)

- teamMembershipReconcile.ts: planMembershipReconcile thuan theo bang 4.5; 10/10 test xanh
  (5 tinh huong + nguoi ngoai danh sach + nhieu nguoi + bat bien).
- teamsOverview.ts: buildTeamsOverview thuan theo bang 5.3; 7/7 test xanh. Quyet diem mo cua design:
  teamTimeline chi gan memberId khi co dong memberships, nen teamsOverview bu id theo ten chuan
  tu roster (memberIdsByName) — KHONG sua teamTimeline.js vi task cam.
- Verify: 17/17 test xanh; typecheck:server-v4 sach; lint:server-v4 0 loi.
- Commit: b07082c
## B1 — reader tra ve document mo rong (xong)

- postgresTeamCommandsStore.ts moi: 4 hang SQL doc cua design 5.1 + rowsToRosterState thuan.
  Quyet dinh ky thuat trong phan design de mo: id trong state la legacy id, row id chi de noi
  cac bang voi nhau va lam du phong khi legacy trong; dong membership/member khong noi duoc bi
  bo qua; aliases khong phai mang thi coi nhu []; input nhan object {teams, members, memberships}.
- postgresTeamRosterAsyncReader.ts: hai truy van cu va buildRosterSnapshot nguyen ven. Sau khi co
  base rows, chay 4 truy van phu trong try rieng: thanh cong thi tra toRosterDocument(state,
  revision); loi bat ky thi tra document khong extras (server truoc migration 020 van doc duoc,
  dung R2.2). Extras khong chay khi base rows trong (duong empty/fallback khong can).
- Test viet truoc, do dung ly do (module chua ton tai): 3 test reader (extras day du -> document
  co revision/leadMemberId/aliases/departed/formerTeams/memberships; mot truy van phu nem loi ->
  dung document hom nay; member inactive khong nam trong teams[].members) + 4 test rowsToRosterState.
- Verify: pnpm exec vitest run tests/server-v4/postgresTeamRosterAsyncReader.test.js tests/server-v4/postgresTeamsRoute.test.js --environment node --maxWorkers=2
  -> "Test Files 2 passed (2)", "Tests 14 passed (14)".
  pnpm run typecheck:server-v4 -> exit 0, khong dong loi.
  pnpm run lint:server-v4 -> exit 0, khong dong loi.
- Lech spec nho (luat 5 tasks.md, tu quyet vi khong phai lua chon nguoi dung): test cu cua file
  khang dinh pool.query duoc goi dung 2 lan — khong the giu nguyen vi design 5.1 bat buoc 4 truy
  van phu (tong 6 lan). Da doi dung mot con so 2 -> 6 o test dau tien kem chu thich; moi khang
  dinh khac cua cac test cu nguyen ven va xanh.
- Commit: 4db7454

## B2 — command store (xong)

- postgresTeamCommandsStore.ts mo rong: hang SQL ghi/doc cua design 5.2 + class
  PostgresTeamCommandsStore voi 4 phuong thuc (applyCommand, previewMove, readHistory,
  readOverviewFacts). File ~515 dong, duoi nguong 800 nen khong can tach teamCommandsSql.ts.
- applyCommand trong mot transaction: lock -> revision (khac thi 409 roster_stale tieng Viet
  dung design) -> doc 3 bo dong -> applyTeamCommand -> guardUnused dem MST/tokhai/auth (co tham
  chieu thi member_in_use) -> restampDeclarations dem lai ung vien, lech expected thi 409
  preview_stale -> upsert teams/members theo row id cu (khop legacy id, khong thi randomUUID),
  xoa dong member bi xoa, xoa+insert lai memberships (daterange nua mo, doi xung cau doc 5.1)
  -> effects ghi: renameTeam 3 bang + count vao payload team_renamed; renameMember cap nhat
  auth_accounts.member_name; restamp chi UPDATE tokhai chua xoa/chua ra soat + INSERT
  declaration_events team_move tung dong -> insert team_events -> syncMstAssignmentsWithRoster
  -> doc lai document voi revision moi.
- Xac minh rui ro lon nhat cua task (ghi trong so phien truoc): mst_assignments.import_member_id
  va auth_accounts.member_id/team_id deu luu LEGACY id (client chon tu roster document,
  mstRosterSync ghi member.id cua roster) — khop voi cau SQL cua implementation.
- teamsStore.ts: 4 phuong thuc optional moi tren interface (sqlite store khong phai doi).
  postgresTeamsStore.ts: export LOCK_TEAM_ROSTER_SQL + uy quyen 4 phuong thuc.
- Test viet truoc theo 7 buoc cua task, do dung ly do. 14 test: happy path createTeam (thu tu
  lock/revision/reads/upserts/memberships/events/sync tren mot client giua BEGIN-COMMIT), stale
  revision rollback khong ghi, renameTeam 3 UPDATE + count trong payload, moveMember restamp
  (preview_stale khi lech count; match thi UPDATE + declaration_events + count member_moved),
  removeMember guard member_in_use va xoa dong khi sach, loi plan thuan team_name_taken rollback,
  previewMove/readHistory (phan trang before/nextBefore)/readOverviewFacts (camelCase).
- Bay may tinh da gap VA SUA TRIET DE: viet hang SQL qua python heredoc trong WSL bash lam cac
  placeholder $1..$n bi shell nuot sach (SQL hong nhung van qua duoc 10 test vi fake pool khong
  kiem soat placeholder). Phat hien nho test readHistory/readOverviewFacts do. Da viet lai bang
  write tool + ghep bang python doc file. Bai hoc: KHONG BAO GIO dua noi dung chua $ hay backtick
  qua shell — dung write tool.
- Quyet dinh nho: test previewMove phai dung ngay qua khu co dinh 2020-01-01 vi previewMove lay
  ngay hom nay that cua may chu (fixture 2026-12-04 bi coi la tuong lai tren may that).
- Verify: pnpm exec vitest run tests/server-v4/postgresTeamCommandsStore.test.js tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js tests/server-v4/postgresTeamsStoreStableIds.property.test.js tests/server-v4/mstRosterSync.test.js --environment node --maxWorkers=2
  -> "Test Files 4 passed (4)", "Tests 37 passed (37)".
  Chay them cung luc 4 file gan nhat (gom postgresTeamRosterAsyncReader.test.js cua B1): 41/41 xanh.
  pnpm run typecheck:server-v4 -> exit 0, khong dong loi.
  pnpm run lint:server-v4 -> exit 0, khong dong loi.
- Dieu kien dung cua task da kiem: kpi_adjustments.team_name_snapshot (008), declaration_events
  (010/012), declarations.reviewed/staff_name_snapshot/team_name_snapshot (005) deu ton tai.
- Commit: 8d280f8

## B3 — duong ghi roster cu van an toan (xong)

- postgresTeamsStore.ts: hai cau DELETE_STALE them AND active = 1 (dong da bi xoa mem truoc do
  khong bao gio bi cuong ep xoa lai hay dinh vao dot xoa moi).
- Sau upsert/xoa dong thua va truoc syncMstAssignmentsWithRoster, chi khi team_memberships san sang:
  doc active members + toan bo periods -> planMembershipReconcile(members, periods, today) voi
  today = vietnamYmd(new Date(updatedAt)) -> ap dung close (daterange nua mo, upper = dayAfter(to)),
  remove, insert (daterange($3::date, NULL), from null nghia la vo han) -> doc teams co lead_member_key,
  xoa lead cua cac to ma lead khong con la nguoi dang lam cua to do (mot UPDATE teams ... ANY) ->
  insert dung mot team_events roster_replaced payload {teams, members} dem tu roster vua ghi.
- Quyet dinh ky thuat quan trong (tu quyet, da kiem chung bang test): tham do
  SELECT to_regclass('team_memberships') IS NOT NULL AS ready chay TREN POOL, TRUOC transaction.
  Ly do: test giao dich cu (khong duoc sua) assert chinh xac chuoi cau lenh tren client trong
  transaction; SELECT ngoai transaction khong xuat hien trong chuoi do va cung khong bi poolWrites
  bat (chi loc BEGIN/COMMIT/ROLLBACK/INSERT/UPDATE/DELETE). Tinh dung dan khong doi vi su ton tai
  cua bang khong dao giua mot transaction ghi.
- Quyet dinh ky thuat thu hai: probe loi hoac tra khong dong nao => tinh la CHUA san sang, bo qua
  toan bo phan moi (fail-safe ve hanh vi cu, dung tinh than R5). Bat buoc vi property test
  postgresTeamsStoreStableIds (file hoi quy khong duoc sua) co pool gia throw voi moi cau SQL la;
  khong catch thi writeRoster vo. Loi ket noi that khong bi che: cac cau trong transaction ngay sau
  do van that bai nhu cu.
- Test viet truoc, do dung: 5/7 test moi do truoc khi implement (2 test am tinh xanh vacuously nhu
  du kien). 7 test moi: insert vo han khi chua co period + mot event roster_replaced dung payload
  {teams:1, members:2} + thu tu sau DELETE teams truoc mst lock; close o hom qua khi khoang mo tu
  qua khu o to khac (upper = dayAfter); remove khi khoang mo bat dau dung hom nay; khong dong
  memberships khi khoang mo da dung to nhung van ghi event; xoa lead lac to (hai to cung bi xoa
  trong mot UPDATE) va giu lead hop le; guard khong dong (rows rong) thi khong cau moi nao chay
  nhung roster van luu va COMMIT.
- Ky vong cu duoc phep sua theo task: dung 2 dong assert text hai cau DELETE them 'active = 1'.
  Khong ky vong cu nao khac bi dung: 14/14 test cu trong file transaction van xanh nguyen ven,
  property test khong doi ket qua.
- Fake timers dong bang 2026-12-04T03:00:00Z (= 10h VN cung ngay) cho moi test moi vi
  vietnamYmd(new Date(updatedAt)) phu thuoc ngay that.
- Verify: pnpm exec vitest run tests/server-v4/postgresTeamCommandsStore.test.js tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js tests/server-v4/postgresTeamsStoreStableIds.property.test.js tests/server-v4/mstRosterSync.test.js --environment node --maxWorkers=2
  -> "Tests 44 passed (44)".
  pnpm run typecheck:server-v4 -> exit 0, khong dong loi.
  pnpm run lint:server-v4 -> exit 0, khong dong loi.
- Commit: 27a972e

## B4 — service, controller, routes (xong)

- teamsService.ts: them getOverview, getHistory, previewMove, runCommand; constructor them tham so
  tuy chon authStore (khong pha chu ky cu). today = vietnamYmd(new Date()) va now = new Date().toISOString()
  tinh trong service dung design 5.4. Store thieu phuong thuc lenh -> TeamsHttpError(501, not_supported,
  'Tinh nang To doi moi chi dung duoc khi may chu chay PostgreSQL.'); GET /overview o che do do van tra
  roster voi mstByMember rong va moi danh sach attention rong (dung nguyen van design).
- accounts chi lay tu authStore.listAccounts() khi caller co accountManage (map xuong {username, memberId});
  khach va tai khoan thuong nhan accountByMember null. canEdit = co phien + (teamsEdit hoac accountManage).
- TeamsController.ts: them getOverview/getHistory/postMovePreview/postCommands; readActorOrNull (tra null
  thay vi nem 401 — service quyet dinh, dung mau MST); handleTeamsError anh xa TeamPlanError giong
  TeamsHttpError (statusCode + {code, message}); zod parse trong controller (schema discriminated union
  dung 11 kieu lenh cua teamRosterPlan) nen loi zod ra {ok:false, error:{code:validation_error}} 400.
- teamsRoutes.ts: GET /overview va GET /history co allowPublicViewer; POST /move-preview va /commands;
  service nhan authStore. Khong dung validateBody cho hai POST moi vi middleware do tra shape khac
  (khong co truong ok) — zod chay trong controller de loi ra dung shape {ok:false} nhu phan con lai
  cua module. Quyet dinh ky thuat tu chon, da ghi.
- Test viet truoc, do dung 13/13 (teamsCommandsRoute.test.js moi) truoc khi implement; 5 test overview
  them vao postgresTeamsRoute.test.js. Mot lan sua ky vong test sau khi chay that: normalizeTeamRoster
  luon suy ra id to dang team-<slug> (hanh vi co san cua he thong, khong phai loi moi) nen fixture 't1'
  thanh 'team-t1' — cap nhat dung 2 assert hinh dang id trong test overview, khong dung logic.
- Mot lan sua fixture khac truoc khi chay lan dau: ApplyTeamCommandResult.declarations la NUMBER
  (so to khai doi) chu khong phai object — mock va ky vong ban dau viet sai hinh, da sua test cho khop
  kieu that truoc khi implement chay.
- Verify (chay dung lenh cua task):
  pnpm exec vitest run tests/server-v4/postgresTeamsRoute.test.js tests/server-v4/teamsCommandsRoute.test.js
    --environment node --maxWorkers=2  ->  Test Files 2 passed (2) / Tests 21 passed (21)
  pnpm run typecheck:server-v4  ->  exit 0, khong loi
  pnpm run lint:server-v4  ->  exit 0, khong loi
- Commit: 76e4ce4

## B5 — bao cao chon nguoi va to theo timeline (xong)

Commit: 7501a4b

- Test moi `tests/reportTeamTimeline.test.js` (4 test) qua `buildReportData` voi roster R cua design muc 3: to khai chia theo to cua ngay to khai (To 1 co 1, To 2 co 2); mot entry nhan vien duy nhat "Nguyen Thi Huong" gom ca alias "Huong NT" du 3 to khai; diem bo sung thang 11 roi vao To 1; diem bo sung thang 12 co team san "To 1" thi to da luu thang.
- Implement dung 2 khoi cua design 5.5 trong `packages/domain/src/reportingLegacyMath.js`: them `buildTeamTimeline` ngay sau `memberTeamMap`; khoi declarations resolve qua `resolveTeamMember(teamTimeline, sanitized.nhan_vien, date)`; khoi adjustments resolve voi `lastDayOfMonth(candidateMonth)`.
- Baseline truoc khi sua: 19/19 frontend (4 file) + 12/12 server (3 file) xanh.
- Verify sau khi sua: 23/23 xanh (19 test cu giu nguyen + 4 test moi) va 12/12 server xanh — baseline khong doi mot test nao.
- eslint 0 loi; 1 warning: `memberTeamMap` khong con ai doc (hai khoi vua sua la noi doc duy nhat). Design bao giu vi tuong code khac doc; giu nguyen theo dung chu task ("khong doi dong nao khac"), ghi nhan o day de task don dep sau quyet dinh.
- Fixture adjustment trong test can `status: "approved"` — dung hanh vi that cua bao cao (chi adjustment da duyet moi tinh).

## B6 — import dong dau to theo ngay to khai, resolve alias (xong)

Commit: ebfe90f

- 4 hang cua bang design 5.6 xanh: ngay 2026-11-20 Huong o To 1, ngay 2026-12-05 o To 2 (lookup test); staff "huong nt" khong team duoc chuan hoa thanh "Nguyen Thi Huong" + To 2, staff "Nguoi la" team "To X" giu nguyen (plan test voi lookup stub co canonicalStaff).
- `importAssigneeLookup.ts`: build timeline mot lan trong load(); resolve() sau resolveAssignee thay team bang team theo ngay khi resolveTeamMember biet nguoi do; them canonicalStaff(name, declaredAt) tra { name, team } (nguoi la tra rong).
- `declarationsImportPlan.ts`: type canonicalStaff optional; khoi moi canh khoi gan cu — dong co san nhan vien thi chuan hoa ten qua alias va dong dau to cua ngay, khong bao gio ghi de to dong da mang san.
- Bay da bat: normalizeTeamRoster doi team id thanh dang team-<slug> nhung giu nguyen teamId trong memberships — du lieu that luon nhat quan vi ca hai cung duoc ghi qua cung mot normalize; fixture test phai dung id da normalize (team-t1/team-t2). Ghi nhan day la cho de gay nham khi viet test moi.
- Verify: 54/54 test xanh (2 file), typecheck:server-v4 exit 0.

## C1 — API client, copy va cac model thuan (xong)

Commit: 4441649

- Test viet truoc tung file, do dung ly do truoc khi implement. 47/47 xanh tren 5 file:
  teamRosterApi 4/4, teamRosterView 13/13, teamRosterEventText 18/18, teamRosterUrlState 6/6,
  teamRosterExportWorkbook 6/6.
- `model/rosterView.js`: monthRanges (nam nhuan 2028-02-29), buildRosterGroups dung bang 6.9
  (fixture R + lead minh; stats/prevStats null lan truyen null; departed group; accountByMember
  null thi khong co khoa account). Mot loi bat duoc khi implement: statOf cua dong nhan vien chi
  duoc tra byStaff, khong rot xuong byTeam — da sua kem test.
- `model/eventText.js`: 18 test, moi dong bang 6.5 mot test. Payload that cua server da doi chieu
  truoc khi viet ky vong: team_renamed co declarations/adjustments dem tiem boi store;
  member_moved co declarations chi khi restamp; roster_replaced payload { teams, members }.
- `model/urlState.js`: q, left=1, panel, member; replaceState; mac dinh khong ghi; tham so ngoai giu nguyen.
- `model/exportWorkbook.js`: 4 builder thuan cho 4 sheet cua design 6.7. Cong_ty chuyen nguyen logic
  handleExportExcel hom nay (row.team truoc, roi ten/alias nguoi phu trach qua mapMemberNamesToTeams;
  xep theo cong ty roi MST; to khong co MST van mot dong giu cho).
- `teamRosterApi.js`: createTeamRosterApi({ request }) voi getOverview/getHistory({before})/previewMove/
  runCommand(expectedRevision, command); routes them vao API_V4_ROUTES.teams (overview, history,
  movePreview, commands).
- `teamRosterCopy.js`: toan bo cau chu cua 6.1-6.6 thanh hang so + fillCopy(template, values)
  thay <khoa>. Chu Viet doc lai sau khi ghi: nguyen ven.
- Chenh lech so voi ke hoach ban dau da ghi trong phien: danh sach file cua task C1 trong tasks.md
  KHONG gom useTeamOverview.js/useMonthStats.js — hai hook do thuoc task sau (C2); chi lam dung file task neu.
- Khong mo duoc mockup.html bang trinh duyet o buoc 0 (file:// khong mo duoc, server trong WSL khong
  voi toi trinh duyet Windows): da doc truc tiep ma nguon mockup thay vi bam thu — ghi nhan sai lech
  quy trinh o day theo dung luat.
- Verify (chay dung lenh cua task):
  pnpm exec vitest run tests/teamRosterApi.test.js tests/teamRosterView.test.js tests/teamRosterEventText.test.js tests/teamRosterUrlState.test.js tests/teamRosterExportWorkbook.test.js --maxWorkers=2
    ->  Test Files 5 passed (5) / Tests 47 passed (47)
  pnpm run typecheck:frontend  ->  exit 0, khong loi
  pnpm lint  ->  0 errors (23 warnings cu o file khong lien quan)

## C2 — Trang read-only: numbers, toolbar, table

**Done:** TeamManager.tsx thay bang thin wrapper (PageLayout + TeamRosterPage) dung design 6.9. Trang read-only hien ra that tren test stack: TeamNumbersStrip (7 muc + Can xu ly), TeamToolbar (tim kiem, hien nguoi da nghi, lich su, xuat Excel, them to/nhan vien), TeamRosterTable (hai tang header Thang truoc/Thang nay, dong to bao tron, dong thanh vien long ben duoi, link bao cao). Hooks useTeamOverview + useMonthStats; urlState q/left/panel/member. Test: tests/teamRosterTable.test.jsx (12) + tests/teamRosterPage.test.jsx (12) viet truoc, do dung ly do roi xanh.

**Verify:** vitest 2 file 24/24 pass (3.86s). typecheck:frontend sach. eslint 7 file cham: 0 loi 0 warning (lint ca repo: 0 errors, 23 warnings cu nguyen). Review protocol: 4 grep gates sach (transition-all, raw palette, outline-none, "..." trong copy). Test stack that (build server moi, migration v20, API 5001 + UI 4180): accept-team-roster-c2.mjs 7/7 PASS — bang hien dung hinh moi, hai header thang ["Thang 11","Thang 12"], dong dau cach dinh noi dung 164px (<=220), khong cuon ngang trang 1440/390, khong console error.

**Screenshot 1440 da mo xem** (.tmp/team-roster-c2/teams-1440.png): dai so dau trang mot dong co gach toc, toolbar mot hang, bang 6 cot so hai thang voi dong to dam bao tron, ten nhan vien cam, so MST trong o vien cam, cot thang 12 toan 0 vi chua co du lieu thang — dung mockup. Anh 390: strip xuong dong gon, toolbar wrap, bang cuon ngang trong khung rieng.

**Risk:** (1) Phat hien quirk Chromium: nested horizontal scroller lam document scrollWidth phinh ra va trang cuon ngang ao du noi dung bi clip dung; overflow hidden o moi cap ke ca html KHONG chan duoc — chi contain: layout inline-size chan duoc (da ap dung len khung cuon bang). Ghi nho cho moi bang cuon ngang sau nay. (2) Tien trinh API cu cua phien truoc con sot lai chiem cong 5001 chay dist truoc B4 → 404 teams/overview; da tat va chay lai. Bai hoc: truoc khi nghiem thu can kiem tra tien trinh dang chiem cong la ban moi.

**Decision:** (1) Thin wrapper giu nguyen lazy import + chunk hien co cua TeamManager.tsx, khong doi chien luoc code-split. (2) currentUser them vao props TeamRosterPage theo design 6.9 du C2 chua dung toi (C3+ se dung). (3) Khach xem trang read-only duoc vi overview endpoint cho phep guest — dung thiet ke, se kiem chung o D2.

**Next:** C3 Team actions (dialog them/doi ten/xoa to + chon truong to).

## C3 — Team actions — commit eacf273

**Done:** TeamDialog (them/doi ten to), LeadDialog (chon truong to, radio thanh vien + Khong co truong to), xoa to qua confirm destructive, Dua len/Dua xuong va Dat/Bo truong to luu ngay khong dialog. runCommand helper duy nhat trong trang: gui kem revision cua overview, thanh cong thi toast cau 6.6 + tai lai overview + refreshSharedKeys([TEAM_KEY, MST_KEY, MST_HISTORY_KEY]); loi server o lai trong dialog role="alert"; roster_stale hien nut "Tai lai" tai overview giu dialog mo. Dua len vo hieu o to dau, Dua xuong o to cuoi. Khong draft, khong optimistic.

**Verify:** vitest tests/teamRosterTeamActions.test.jsx tests/teamRosterPage.test.jsx — 21/21 pass (6.04s); 9 test C3 viet truoc, do dung 9/9 khi chua co code roi xanh ngay lan implement dau. typecheck:frontend sach. eslint src/components/team-roster + file test: 0 loi 0 warning.

**Risk:** chua nghiem thu trinh duyet cho luong ghi — se kiem chung tong o D2.

**Decision:** (1) Sua TeamRosterTable.jsx du task chi liet ke 3 file — bat buoc vi "Dua len o to dau bi vo hieu" la trang thai cua menu trong bang; ghi nhan day la thay doi toi thieu (them disabled vao RowMenu + tinh vi tri to). (2) Cau toast reorder: design 6.6 noi "show a toast" nhung khong cho cau chu; mockup cung khong co. Tu chon "Da sap lai thu tu to." theo mau chung "Da + dong tu" cua moi toast khac, dat trong TEAM_MENU.reorderedToast kem chu thich — Lan doi duoc mot cho duy nhat. (3) Trang tao instance api rieng cho lenh ghi (factory re) thay vi doi chu ky useTeamOverview — hook doc giu nguyen nhu C2. (4) Hanh dong tuc thi (reorder/setLead/removeTeam) loi thi toast.error vi khong co dialog de chua loi.

**Next:** C4 Them/sua/xoa nhan vien.

## C4 — Them/sua/xoa nhan vien — commit 045245d

**Done:** MemberDialog (them/sua) theo design 6.6: them co select To (menu to chon san), toi da 5 o ten goi khac, alias trim va bo rong; sua khong co truong To, doi ten hien cau luu y ten cu; chi gui truong thay doi trong updateMember. Xoa nhan vien qua confirm destructive roi removeMember; member_in_use hien dung cau server qua toast.error. Loi server o lai trong dialog role="alert", roster_stale co nut "Tai lai".

**Verify:** vitest 4 file — 40/40 pass; 7 test C4 viet truoc, do dung 7/7 roi xanh ngay lan implement dau. typecheck:frontend sach. eslint team-roster 0 loi.

**Risk:** luong ghi chua nghiem thu trinh duyet (de D2); select To dung native select thay vi Radix — deu don gian mot cot, test bang userEvent.selectOptions.

**Decision:** (1) Dialog gui day du gia tri form, trang diff de chi gui truong thay doi — tach trach nhiem sach, khong can truyen diff logic vao dialog. (2) Toast sua thong tin dung ten dang o trong form (ten moi neu vua doi). (3) Alias bat dau bang mot o trong (mode them) hoac alias hien co (mode sua); nut them bien mat khi du 5 o.

**Next:** C5 Chuyen to.

## C5 — Chuyen to — commit 141e912

**Done:** MoveMemberDialog theo design 6.6: select To moi loai tru to hien tai, ngay mac dinh today va max today; doi to/ngay goi previewMove mot lan sau debounce 300ms; checkbox chi hien khi willChange > 0 va tich san, bo tich thi lenh khong mang updateDeclarations/expectedDeclarations; skippedReviewed va lead warning hien dung cau; nut gui khoa khi preview dang chay; preview_stale tang nonce de chay lai preview va giu dialog mo.

**Verify:** vitest tests/teamRosterMoveDialog.test.jsx — 9/9 pass; 5 file (move+member+team+page+table) 49/49. typecheck:frontend sach. eslint team-roster 0 loi.

**Risk:** test dung real timers cho debounce 300ms (waitFor timeout 1500ms) thay vi fake timers vi userEvent mo menu Radix khong tuong thich fake timers; hanh vi debounce van duoc kiem chung xac dinh, chi cham hon vai giay. Luong ghi chua nghiem thu trinh duyet (de D2).

**Decision:** (1) previewMove truyen vao dialog nhu prop de test mock de dang va dialog khong phu thuoc api client. (2) preview_stale dung co che nonce kich lai effect thay vi goi truc tiep — mot duong preview duy nhat, khoi risk race. (3) import format bang relative path nhu moi file frontend khac (khong co alias @packages).

**Next:** C6 Cho nghi / di lam lai.

## C6 — Cho nghi / di lam lai — commit 191d343

**Done:** LeaveMemberDialog (ngay mac dinh today/max today; cau luu y luon hien; cau MST + link Chuyen giao dung href `?tab=mst-hq&mstTab=mst&staff=<ten>` chi khi mstByMember > 0; cau tai khoan chi khi accountByMember co nguoi; nut destructive) va ReturnMemberDialog (select To, ngay min = leftOn cua nguoi nghi, max today). Wiring memberLeave/memberReturn; return tra cuu leftOn tho tu roster.departed.

**Verify:** vitest tests/teamRosterLeaveReturn.test.jsx — 6/6 pass; hoi quy 5 file 55/55. typecheck:frontend sach. eslint team-roster 0 loi.

**Risk:** luong ghi chua nghiem thu trinh duyet (de D2). Bead c5 khong tao duoc do loi quoting shell — da ghi nhan, khong anh huong code.

**Decision:** (1) return dialog tra cuu leftOn tu roster.departed tai trang vi dong bang chi mang ban da format dd/mm/yyyy. (2) tieu de dialog dung copy.submit nhu cac dialog khac.

**Next:** C7 Member panel.

## C7 — Member panel — commit e539e5f

**Done:** MemberPanel (design 6.3, mau MstDetailPanel): drawer phai 480px; muc Thong tin (to + hau to truong to, ten goi khac, ghi chu, tai khoan khi nhin thay); Cac to da qua moi nhat truoc tu periodsOfMember dao; Hai thang gan nhat hai dong dung cau; MST dang giu + hai link dung href; footer chi cho editor. Mo bang click ten dat member vao URL, tai lai voi param mo lai; Escape dong va tra focus ve nut ten (data-member-button).

**Verify:** vitest tests/teamRosterMemberPanel.test.jsx — 6/6 pass; hoi quy 6 file 61/61. typecheck:frontend sach. eslint team-roster 0 loi.

**Risk:** luong panel chua nghiem thu trinh duyet (de D2). Chuyen to cho nguoi da nghi tu panel khong mo duoc dialog (khong con trong to) — han che nho, design khong noi.

**Decision:** (1) nhan muc Thong tin them vao copy (infoTeam/infoAliases/infoNotes/infoAccount/leadSuffix/noAliases/emptyNotes/departedInfo) lay nguyen van tu mockup vi design 6.3 khong cho cau chu chi tiet. (2) dong panel khi mo dialog footer (tranh chong dialog Radix). (3) dong period khong dung template teamPeriod ma ghep tu fromStart/toNow vi hai cach thay the khac nhau ve hinh thai.

**Next:** C8 Can xu ly + lich su.

## C8 — Can xu ly + lich su

**Done:** AttentionPanel (design 6.4): 5 muc an/hien theo dong, trong het thi cau trong; link dung href; viewer thay dong+link khong thay nut; Them vao to mo member dialog dien san ten; Gop vao nhan vien co dialog chon nhan vien dang lam (sap xep vi), gui updateMember aliases cu + ten; Chon truong to mo lead dialog. HistoryPanel (design 6.5): moi nhat truoc, cau eventText + dong meta gio:phut ngay/thang, Xem them noi trang voi before, het trang an nut. Ca hai mo qua panel= tren URL, tai lai mo lai.

**Verify:** vitest attention+history — 13/13 pass; hoi quy 9 file 74/74. typecheck:frontend sach. eslint team-roster 0 loi.

**Risk:** dialog gop long trong panel (hai lop Radix) chua nghiem thu tren trinh duyet that (de D2); chuoi thoi gian su kien hien theo gio may khach.

**Decision:** (1) copy dialog gop lay nguyen van tu mockup vi design 6.4 khong cho cau chu; tu don vi tham so hoa ("to khai"/"MST") vi mockup chi co nhanh to khai. (2) toast gop dung lai editMember.toast nhu mockup. (3) MemberDialog them prop initialName thay vi truyen member gia. (4) dong side panel khi mo dialog hanh dong, nhat quan voi C7.

**Next:** C9 lead trong bao cao, Excel, go trang cu.

## C9 — Lead trong bao cao, Excel, go trang cu

**Done:** ReportTeamsView hien "Truong to: <ten>" trong khoi chi tiet khi to co truong to (ReportViewer tinh leadNamesByTeam(getTeamRoster()) truyen xuong). Nut Xuat Excel tren trang To doi dung workbook 4 sheet Thanh_vien/Da_nghi/Lich_su_to/Cong_ty qua loadXlsx + builder C1, file to-doi_<yyyy-mm-dd>.xlsx. Xoa 6 file team-manager/ va 6 file test cu, go 71 key team.* chet khoi i18n.js (khong con noi nao doc).

**Verify:** vitest reportTeamsView+teamRosterPage 31/31 pass; typecheck:frontend sach; pnpm lint 0 loi (23 warning cu nguyen); 4 grep gates sach. Kiem chung truoc xoa: khong file nao ngoai tap xoa import 6 module (chi contractGapDetector dung chuoi regex suy luan duong dan, van dung vi TeamManager.tsx con lai).

**Risk:** key i18n team.* xoa theo quet chuoi tinh — neu co noi nao ghep key dong thi se roi vao fallback key (khong crash); hook pre-commit chay full suite se bat neu co.

**Decision:** giu nguyen regex TeamManager trong contractGapDetector vi wrapper TeamManager.tsx con ton tai; ngay ten file Excel dung hom nay theo gio may khach.

**Next:** D1 nghiem thu API.

## D2 — Nghiem thu trinh duyet + UI review (af6c12e)

**Done:** script `.cutover/accept-team-roster-ui.mjs` walk admin day du (them to, them nhan vien kem alias, chon truong to, chuyen to co preview, cho nghi, di lam lai, Can xu ly, Lich su, search, reload URL, nut Excel) + khach chi xem khong nut ghi, khong 401/403. Chup 18 anh 1440/1024/768/390 light+dark vao `.tmp/test-runs/d2-tr-*.png`, da mo xem tung anh. Review protocol skill UI section 11: 4 grep gates sach, focus-visible day du, khong duration>300ms ngoai dialog, Tailwind 4 tu boc hover trong media query.

**Verify:** `node .cutover/accept-team-roster-ui.mjs` — ok: true HAI LAN lien tiep (run10, run11), moi lan 36 PASS 0 FAIL, counts 7 bang deu bang nhau truoc/sau. Khong scroll ngang trang o moi viewport; hang nhan vien dau trong 220px o 1440x900; khong console/page error.

**Risk:** bang o 390px cu ngang ben trong vung chua (overflow-x-auto) — dung thiet ke C2, trang khong scroll ngang; da kiem bang mat ca light lan dark.

**Decision:** (1) dark mode trong script phai di qua co che that (localStorage kpi_theme_preference_v1 + reload) vi ThemeProvider set CSS variables inline — them class 'dark' thu cong khong co tac dung (loi script, khong phai loi app; app dark render dung). (2) ngay nghiep vu trong walk: chuyen 02/12, nghi 03/12, lam lai 04/12 vi server tu choi ngay tuong lai va ngay nghi phai sau ngay vao to. (3) cleanup xoa theo cot full_name (schema that), khong phai name.

**Next:** D3 cong cuoi + so sach — phien moi vi context phien nay gan het.

## D3 — Cong cuoi + so sach

**Done:** chay du cac cong cuoi tren cay sach (sau af6c12e/23643ab). Tick task 3.4 o `.kiro/specs/ui-refresh-2026/tasks.md`; dong epic `cng-2kqj` (moi bead con da dong); mo `cng-bi6i` cho go-live; cap nhat task.md + docs/open-backlog.md.

**Verify (output dan nguyen):**

- `pnpm lint` — `23 problems (0 errors, 23 warnings)`, exit 0 (23 warning cu, khong them).
- `pnpm run typecheck:frontend` — exit 0. `pnpm run typecheck:server-v4` — exit 0.
- `pnpm test:safe:all` lan 1 — `Tong tat ca: FAIL | 8 lo | file 664 pass, 1 fail (665) | test 6310 pass, 1 fail, 10 skip`. Test do: `tests/i18n.componentKeys.test.js > To doi: nhan tab chi tiet va tieu de danh sach hien thi tieng Viet` (expected 'team.tab.members' to be 'Thanh vien').
- `pnpm test:safe:all` lan 2 (sau khi go ca test loi thoi) — `Tong server: PASS file 164 (164) test 1642 pass 1 skip`; `Tong frontend: PASS file 456 (456) test 4376 pass 9 skip`; `Tong rest: PASS file 45 (45) test 292 pass`; `Tong tat ca: PASS | 8 lo | file 665 pass, 0 fail, 0 skip (665) | test 6310 pass, 0 fail, 10 skip (6320) | 368.9 s`, exit 0.
- `pnpm run build:safe` (tat API 5001 truoc, khong chay cung test) — `build 1/3 build:server-v4 PASS`, `build 2/3 vite build PASS`, `build 3/3 build:server-v4 (lai) PASS`, `=== Build: PASS`, exit 0.
- D1 tren build moi (API khoi dong lai tu dist moi, health 200) — `node .cutover/accept-team-roster-api.mjs`: `total 29 failed 0 []`, `ok: true`, counts 7 bang truoc = sau (teams 3, team_members 6, team_memberships 6, team_events 0, declarations 375, declaration_events 1631, kpi_adjustments 36).
- `pnpm bd:check` — `[bd-check] OK: task.md, open-backlog, và BD đang nhất quán.` (2 warning co san: `cng-0jr`, `cng-sr1.6` in_progress ngoai Active Slice).

**Risk:** test hong la hoi quy cua C9 ma hook pre-commit (chi chay mot phan) khong bat; chi full suite moi bat. Ca test khoa 4 key `team.tab.members/companies/history` + `team.listTitle` — nhan tab chi tiet cua trang `team-manager/` da go o C9 theo design; grep xac nhan khong con code nao dung 4 key. Phan bao ve that cua file (`collectMissing` quet moi `t('...')` trong `src/components`) van xanh. Da go dung ca do, khong khoi phuc key chet.

**Decision:** (1) go ca test loi thoi thay vi them lai key chet (cung loai voi 6 file test cu da go o C9). (2) khoi phuc nguyen van 2 muc lich su task.md (Active Slice v4-production Task 4.4 va ui-refresh-2026 2026-11-26) ma commit D1 805954d da ghi de nham bang khoi hong `## /$2)...` do PowerShell -replace an `$1`; sua khoi hong con lai thanh muc D1 dung. (3) Active Slice task.md tro ve `cng-7ft6.6` (ui-refresh, tiep theo 3.6) vi epic da dong.

### Thu tu go-live (bead `cng-bi6i`)

1. Ap migration 020 (`server-v4/src/migration/files/020_team_roster_periods.ts`) tren database that bang migration engine server-v4 (`createMigrationEngine(...).applyPending()` tu `dist/server-v4`, cung cach `.cutover/apply-pending.mjs` da dung tren DB test `kpi_cutover`, moi DB test da o version 20). Migration ghi giai doan o to go-live cho moi nhan vien hien co nen bao cao cac thang cu khong doi.
2. Deploy ban build moi (`pnpm run build:safe` da PASS o tren).
3. Khong lam gi khac: khong sua du lieu tay, khong chay seed, khong doi cau hinh.

Sau deploy, mo trang To doi bang tai khoan quan tri: so lieu thang cu phai giong truoc go-live; "Lich su" bat dau trong.

**Next:** spec xong. Lan chon go-live (`cng-bi6i`) hoac tiep ui-refresh-2026 task 3.6.
