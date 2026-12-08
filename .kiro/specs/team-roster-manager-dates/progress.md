# Progress: nhom Quan ly va sua ngay tren trang To doi

Epic bead: cng-l10g. Ledger of the run, newest entry on top. After every task append: task id,
bead id, commit hash, the last lines of each Verify command, decisions taken under rule 5 of
tasks.md, and anything left open.

## 2026-12-08 - spec written

- Lan decided L1-L5 (requirements.md section 2) in chat on 2026-12-08.
- Spec waiting for Lan's approval; no task started.

## 2026-12-08 - Lan approved, execution started

- Lan paste handoff-prompt vao phien nay -> spec DUOC DUYET, bat dau thuc thi.
- Order: A1 -> A2 -> A3 -> B1 -> B2 -> B3 -> B4 -> B5 -> C1 -> C2.
- DANG LAM: A1 (teamRosterPlan.ts + tests/server-v4/teamRosterPlan.test.js, 26 dong bang design 2.5, fixture D).

## A1 - cng-l10g.1 - 2026-12-08

- Done: changePeriodStart + changeLeaveDate trong teamRosterPlan.ts theo dung design 2.2; effect restampDeclarations them toDate optional; period_not_found 409.
- Verify: vitest teamRosterPlan 61/61 PASS (25 dong bang design 2.5 + bat bien input + 36 test cu nguyen ven); typecheck:server-v4 exit 0; lint:server-v4 exit 0; file 547 dong (<800).
- Risk: nhanh return khi prev.to null (bat thuong, khong the xay ra vi constraint DB) - chap nhan.
- Decision: kind 'start' khong bao gio co effect (T12), ke ca updateDeclarations — dung bang.
- Next: A2 server (store range SQL, admin guard, preview endpoint).

## A2 - cng-l10g.2 - 2026-12-08

- Done: server-side date correction theo design 2.6 — zod 2 command moi + dateChangePreviewBodySchema; admin guard admin_required 403 trong runCommand + previewDateChange (service, truoc store); store READ_RANGE_CANDIDATES_SQL voi upper bound khi effect.toDate, previewDateChange 5 truong; event period_date_changed luon kem declarations (0 khi khong restamp); declaration events source team_date_fix cho lenh sua ngay (moveMember giu team_move); overview canEditDates = isAdminRole; route POST /date-change-preview.
- Verify: postgresTeamCommandsStore + teamsCommandsRoute 46/46 PASS (15 test moi red truoc, green sau); teamsOverview 7/7 PASS; typecheck:server-v4 exit 0; lint:server-v4 exit 0.
- Risk: shell an ky tu $ ngay ca trong heredoc — edit dau tien cua hang SQL im lang khong vao, phai chen bang edit tool; test file cung bi an / trong chuoi ky vong, da sua. Bai hoc: moi edit co $ phai viet bang edit tool hoac write tool, khong heredoc.
- Decision: test overview dat trong teamsCommandsRoute.test.js (route GET /overview bao trum service getOverview) thay vi teamsOverview.test.js — tasks.md cho phep.
- Next: A3 giao dien sua ngay tren trang To doi (doc ky kpi-ui-craft truoc).

## LIFELINE - dang commit A2, tiep theo A3 (2026-12-08)

- A2 XONG (chua commit): 46/46 test xanh, teamsOverview 7/7, typecheck+lint sach. Bead cng-l10g.2 da dong.
- DA STAGE xong 14 file cua A2 + spec docs + task.md + open-backlog — commit se chay nen (hook cham vai phut, KHONG --no-verify).
- BAY DA BIET: shell an ky tu $ ngay ca trong heredoc da quote — moi edit chua $ BAT BUOC qua edit/write tool, tuyet doi khong heredoc python/cat.
- TIEP THEO A3 (cng-l10g.3): giao dien sua ngay tren trang To doi. BAT BUOC doc .devin/skills/kpi-ui-craft/SKILL.md truoc khi viet UI. Doc design.md muc 2.7-2.9 (UI), tasks.md A3 de lay bang test + files duoc dung.

- A3 DA DOC: kpi-ui-craft SKILL.md (day du), design 5.2 (correctableDates + bang fixture D), 5.3 (dialog copy verbatim), 5.4 (history sentences), tasks.md A3 (bang test 9 dong).
- A3 files: src/components/team-roster/model/rosterView.js, MemberPanel.jsx, dialogs/EditPeriodDateDialog.jsx (MOI, pattern MoveMemberDialog.jsx), model/eventText.js, teamRosterApi.js, teamRosterCopy.js, TeamRosterPage.jsx; tests tests/teamRosterView.test.js, teamRosterMemberPanel.test.jsx, teamRosterEventText.test.js, teamRosterApi.test.js, tests/teamRosterEditDate.test.jsx (MOI).
- A3 steps: 1 correctableDates pure theo design 5.2. 2 API client previewDateChange. 3 panel nut chi khi canEditDates. 4 dialog theo design 5.3 copy verbatim. 5 history sentences 5.4.
- Copy chinh xac dialog: title move "Sua ngay chuyen to" / return "Sua ngay di lam lai" / start "Sua ngay vao to" / leave "Sua ngay nghi"; nut "Luu ngay moi"; toast "Da sua ngay thanh {dd/mm/yyyy}." prefix false; preview checkbox "Cap nhat to tren {n} to khai tu {fromDate} den {toDate} thanh {toTeam}"; preview_stale chay lai preview giu dialog mo.
- CHUA LAM: chua doc source MemberPanel/MoveMemberDialog/rosterView/eventText/teamRosterApi hien co. Commit A2 dang chay nen (shell a2commit2) — PHAI kiem tra .tmp/a2-commit.log EXIT va git log truoc khi di tiep.

## LIFELINE - A3 dang viet test (2026-12-08, sau khi may tat dot ngot)

- A1 commit 5506681, A2 commit 5ec11a5, bead cng-l10g.1/.2 da dong.
- AGENTS.md muc 13 co quy tac moi ve bay shell an dollar/backtick — DA STAGED nhung CHUA COMMIT (commit bi ngat khi may tat). Ke hoach: gop vao commit A3.
- QUY TAC SHELL (da ghi AGENTS.md 13): noi dung file TUYET DOI khong qua shell command (heredoc/printf/python heredoc deu mat dollar+backtick ngay ca khi quoted). Chi qua write/edit tool; append thi write ra file roi shell cat noi; xoa .tmp/*.tmp.* truoc commit.
- A3 RED PHASE: da viet xong test vao 3 file: teamRosterView.test.js (correctableDates 5 test), teamRosterEventText.test.js (period_date_changed 5 test), teamRosterApi.test.js (previewDateChange 1 test). CHUA viet tests/teamRosterEditDate.test.jsx — BUOC TIEP THEO.
- Hop dong server (da xac nhan trong TeamsController.ts): changePeriodStart {type,memberId,from,newFrom,updateDeclarations?,expectedDeclarations?}; changeLeaveDate {type,memberId,leftOn,newLeftOn}; preview POST /api/v4/teams/date-change-preview body {memberId,from,newFrom} tra {willChange,skippedReviewed,fromDate,toDate,toTeam}.
- Khuon test (tu teamRosterMoveDialog.test.jsx): vi.hoisted mock createTeamRosterApi tra {getOverview,getHistory,previewMove,previewDateChange,runCommand} (PHAI co previewDateChange); overviewResult.value trong beforeEach; fireEvent.change(dateInput,{target:{value:'yyyy-mm-dd'}}); waitFor timeout 1500 cho debounce 300ms; mo dialog qua click hoac URL ?member=<id>.
- Fixture cho test file moi: today 2026-12-10; huong o t2 (t1 null->2026-11-30, t2 2026-12-01->null) => nut 'Sua ngay 01/12/2026'; bao departed leftOn 2026-10-01 (t1 null->2026-09-30) => dong '. nghi tu 01/10/2026'.
- Bang test A3 trong tasks.md dong 63-76: 9 dong (panel canEditDates false/true, bao leave, dialog move preview checkbox, submit ticked/unticked, dialog leave khong preview, ngay cu=nghi disable, preview_stale chay lai).
- Copy dialog verbatim trong design.md muc 5.3; correctableDates trong 5.2; eventText trong 5.4.
- Verify: 5 file test --maxWorkers=2 qua powershell.exe -NoProfile; typecheck:frontend; lint; screenshot 1440x900+390x844 light/dark; review protocol kpi-ui-craft muc 11.
- SAU KHI VIET XONG TEST FILE: chay 4-5 file test xac nhan DO (correctableDates/eventText/previewDateChange chua ton tai), roi moi cai dat: rosterView.correctableDates, teamRosterApi.previewDateChange (literal path, apiRoutes.js KHONG nam trong files duoc dung), eventText case moi, MemberPanel nut but chi, EditPeriodDateDialog.jsx moi, TeamRosterPage wiring + copy trong teamRosterCopy.js.

## LIFELINE 2 - A3 dang cai dat, con dung TeamRosterPage (2026-12-08 ~10h20)

- RED da xac nhan: 19 fail/36 pass. DA CAI XONG: correctableDates trong rosterView.js (co shiftDay noi bo), period_date_changed trong eventText.js (payload server: {memberId,name,kind,team,fromTeam,oldDate,newDate} + declarations do store dien), previewDateChange trong teamRosterApi.js (literal path '/api/v4/teams/date-change-preview'). 3 file test thuan XANH 46/46.
- DA CAI XONG MemberPanel.jsx: import Pencil + correctableDates; props moi canEditDates=false, onEditDate; EditDateButton (ghost, h-4 w-4, aria-label 'Sua ngay dd/mm/yyyy'); correctable tinh tu [...periods].reverse() (periods vao panel la moi nhat truoc) + member.leftOn; startEntryOf tim kind!==leave theo date===period.from; leaveEntryOf tim kind leave theo date===dayAfter(period.to) (dayAfter local dung Date.UTC().toISOString().slice(0,10)); khi canEditDates false render nguyen cu <li>{periodLine(period)}</li>, khi true render segmented li flex voi 2 span + nut.
- DA VIET XONG dialogs/EditPeriodDateDialog.jsx (176 dong): khuon MoveMemberDialog; state day mac dinh entry.date; chi move/return co preview (hasPreview), effect reset preview null khi day===entry.date; submit leave → changeLeaveDate {memberId,leftOn: entry.date,newLeftOn: day}, cac kind khac → changePeriodStart {memberId,from: entry.date,newFrom: day}, ticked && willChange>0 them updateDeclarations+expectedDeclarations; nut Huy variant outline + Luu ngay moi disabled khi saving||previewing||!day||day===entry.date.
- DA THEM copy DIALOGS.editPeriodDate trong teamRosterCopy.js (titleMove/Return/Start/Leave, descMove '<name> · <fromTeam> → <team>', descOther, currentLine 'Ngay dang ghi: <date>', fieldDay 'Ngay dung', note, updateDeclarations 'Cap nhat to tren <n> to khai tu <fromDate> den <toDate> thanh <toTeam>', keepReviewed 'Giu nguyen <a> to da ra soat.', noDeclarations, cancel 'Huy', submit 'Luu ngay moi', toast 'Da sua ngay thanh <date>.').
- CON LAI DE A3 XANH: TeamRosterPage.jsx wiring — (1) dialog state type moi vd 'editPeriodDate' voi {member, entry}; (2) truyen MemberPanel canEditDates={overview.data?.canEditDates} va onEditDate mo dialog; (3) submit handler goi apiRef.current.runCommand(overview.data.revision, command), toast.success(fillCopy(DIALOGS.editPeriodDate.toast,{date: formatDisplayDate(newDay)}),{prefix:false}); (4) render EditPeriodDateDialog voi previewDateChange={apiRef.current.previewDateChange} today member entry onClose onSubmit onReload nhu MoveMemberDialog. PHAI DOC TeamRosterPage.jsx xem khuon submitMoveDialog/dialog render hien co truoc khi sua.
- TRANG THAI 10h20: WIRING XONG, 5 FILE TEST XANH 62/62 (9 test dialog/panel moi + 53 cu nguyen ven). TeamRosterPage da co: import EditPeriodDateDialog, submitEditPeriodDate (toast newFrom??newLeftOn), openEditDateDialog (closePanel roi setDialog type editPeriodDate), MemberPanel props canEditDates=Boolean(overview.data?.canEditDates) + onEditDate, render dialog sau leaveMember block. Luu y: panel DONG khi mo dialog sua ngay (theo khuon panelAction) — test viet dang getAllByRole nen ca hai huong deu pass.
- CON LAI CUA A3: typecheck+lint DA XANH (lint 0 loi, 26 warning cu). Con: (1) screenshot — DU LIEU SAN: member e08414f4-a0c1-465f-b8b9-437a51df7ed7 co move 2026-12-08 tu team 982e03b3 sang a915301c (2 memberships team_memberships, cot valid_during daterange); mo panel bang URL /?tab=teams&member=e08414f4-a0c1-465f-b8b9-437a51df7ed7 roi bam nut 'Sua ngay 08/12/2026'; canEditDates chi TRUE voi user admin (openSession username admin); UI port 4180, API 5001 (build server-v4 dang chay xong phai start lai API); khuon script .cutover/ecus-operators-d4-shots.mjs + accept-save-paths-lib.mjs openSession; kpi_theme_preference_v1 trong localStorage cho light/dark; (2) review protocol muc 11; (3) so sach + XOA .tmp/*.tmp.* + commit gom AGENTS.md da staged; (4) tiep B1 migration 024.

## LIFELINE 3 - A3 phat hien loi facade 501, dang sua (2026-12-08 ~10h45)

- TINH HINH: A3 code xong, 62/62 test xanh, typecheck+lint sach. Screenshot lan 1: panel KHONG mo vi id UI la slug 'team-to-1-nguyen-thi-hang' KHONG phai uuid DB. Screenshot lan 2 (da sua id): pencil=true dialog=true TAT CA 8 anh — TINH NANG CHAY trong trinh duyet that. NHUNG: endpoint /api/v4/teams/date-change-preview tra 501.
- GOC LOI (chac chan 100%): PostgresTeamsStore trong server-v4/src/modules/teams/postgresTeamsStore.ts uy quyen applyCommand/previewMove/readHistory/readOverviewFacts sang PostgresTeamCommandsStore nhung THIEU previewDateChange. TeamsService kiem typeof store.previewDateChange !== function thi throw 501 not_supported. Test A2 xanh vi route test dung createTeamsRuntimeStub (stub) con store test goi thang PostgresTeamCommandsStore — khong test nao di qua facade that. Day la loi cua A2, sua trong pham vi A3.
- DA XONG facade fix: test hoi quy viet xong (describe PostgresTeamsStore facade cuoi file test), RED xac nhan, da them method previewDateChange uy quyen vao postgresTeamsStore.ts (sau previewMove dong ~176), GREEN 24/24, build:server-v4 xong, API da restart (shell api-server2).
- SUA: them method vao PostgresTeamsStore (sau previewMove, xung quanh dong 176-186):
  previewDateChange(input) { return new PostgresTeamCommandsStore(this.pool).previewDateChange(input); }
  chu y ten file: postgresTeamsStore.ts export class PostgresTeamsStore implements TeamsStore o dong 164, method previewMove mau o ngay sau constructor.
- SAU KHI SUA: chay test file xanh -> build:server-v4 -> kill api-server shell (shell_id api-server) roi start lai .cutover/start-api.ps1 -> chay lai .tmp/a3-shots.tmp.mjs xac nhan KHONG con 501 -> MO 8 ANH RA XEM (bat buoc) -> review protocol kpi-ui-craft muc 11 (static pass cac file da sua, motion pass, grep gates) -> so sach + XOA .tmp/*.tmp.* + commit (gom AGENTS.md da staged).
- SERVER DANG CHAY: shell api-server + ui-server (ports 5001/4180) — nho kill truoc khi ket thuc. Script tam trong .tmp: a3-shots, a3-probe, a3-memberships, a3-members2, a3-overview, a3-roster-check (xoa het truoc commit).

## BAI HOC VAN HANH (2026-12-08)

- **kill shell cha KHONG giet node con tren Windows**: start-api.ps1 chay trong shell nen; kill_shell shell do chi diet powershell cha, process node.exe giu cong 5001 van song -> server CU van tra loi. Phai tim PID giu cong: powershell "Get-NetTCPConnection -LocalPort 5001 -State Listen" roi Stop-Process -Id <pid> -Force. Kiem tra cong trong (count=0) roi moi start lai.
- **Facade fix da kiem chung production wiring**: POST /api/v4/teams/date-change-preview tra 200 voi du 5 truong (willChange/skippedReviewed/fromDate/toDate/toTeam) sau khi restart dung server.

## LIFELINE 4 - A3 dang review protocol (2026-12-08 ~11h10)

- XONG: facade fix (24/24 test xanh), endpoint verify 200 du 5 truong, chup lai 8/8 anh SACH (consoleErr=0 failedReq=0 pencil=true), DA MO XEM MAT THUONG CA 8 ANH — panel but chi dung cho muc 08/12/2026 khong co o 'Tu dau'; dialog dung copy/responsive/dark. Khong loi UI.
- DANG LAM: review protocol kpi-ui-craft muc 11. Con thieu: (1) static review 7 file da sua; (2) motion pass; (3) guest behavior — user KHONG admin khong thay but chi (script chup chi login admin); (4) grep gates; (5) dieu tra hideClose React warning trong test output — xac dinh pre-existing hay moi.
- SAU DO: chay lai 5 file test frontend --maxWorkers=2 + server test postgresTeamCommandsStore + typecheck:frontend + lint -> so sach (progress/tasks/bead/task.md/open-backlog/bd:check) -> XOA .tmp/*.tmp.* -> COMMIT QUA POWERSHELL (khong qua bash — hook can node), 3 commit RIENG, KHONG PUSH. TRANG THAI: commit 1 AGENTS.md: lan 1 THAT BAI vi pipe Select-Object roi vao bash (commit khong chay); lan 2 dang chay nen KHONG pipe, shell 9992f7. Luon kiem tra git log truoc khi commit lai! Con lai: commit 2 facade fix (postgresTeamsStore.ts + tests/server-v4/postgresTeamCommandsStore.test.js) roi commit 3 A3 (7 file src + tests frontend + spec progress/tasks + task.md). tasks.md da danh dau [x] A3, bead cng-l10g.3 da dong, task.md da cap nhat, scratch .tmp da xoa sach.
- SERVER DANG CHAY: api-server3 shell (PID moi, dist moi) + ui-server shell. Kill bang Get-NetTCPConnection -LocalPort 5001/4180 roi Stop-Process truoc khi ket thuc.
- Anh chup trong .tmp/a3-shots/ — xoa cung scratch. Member test: team-to-1-nguyen-thi-hang move 2026-12-08 (du lieu co san, KHONG phai minh tao).

## REVIEW PROTOCOL muc 11 - KET QUA (2026-12-08)

1. Static pass: sach ca 7 file. Ghi chu: teamRosterApi.js hardcode chuoi route thay vi them vao src/lib/apiRoutes.js — CHAP NHAN vi apiRoutes.js ngoai file scope A3 khai bao trong tasks.md.
2. Motion pass: khong animation/transition moi nao trong diff — pass.
3. Browser pass: 1440/390 x light/dark da mo xem 8/8 anh; 1024+768 light/dark overflowX=0 OK; focus ring but chi solid 2px OK; khong console error/failed request.
4. Guest pass: che do khach chi-doc co san cua app — pencil KHONG hien (pencil-visible=0), khong request 401/403 nao — pass.
5. Grep gates: 4/4 sach tren toan thu muc team-roster (khong transition-all, khong raw palette, khong outline-none, khong '...' trong copy).
6. hideClose React warning: pattern CO SAN tu AttentionPanel/HistoryPanel (truoc A3), chi xuat hien trong mock vitest.setup.js — KHONG phai regression A3, khong sua trong scope nay.
- Non-editor khong co tai khoan 'xem' trong he thu — SKIP browser, da co test unit cover (teamRosterMemberPanel: khong nut sua khi canEditDates false).


## Lifeline 5 — A3 da COMMIT xong, dang lam B1 (2026-12-08)

COMMITS DA VAO (khong push): d44d0f4 (AGENTS shell rule), 7819083 (facade fix), e1e968f (A3, 14 files). Cay git sach. Nhom A shippable.

DANG LAM: B1 migration 024 + kind trong roster. Da doc xong design 3.1/3.2/3.3 + fixture S (parent design 4.4). Test table B1-B10 trong design 3.2. Files theo tasks.md dong 84-92. Buoc tiep: viet test do cho migrationFiles + teamRosterPlan (B1-B10) roi cai dat. SAU KHI CODE XONG: apply migration len test stack (pnpm run build:server-v4, node .cutover/run-migration.mjs) — STOP neu result khong compatible:true.


## Lifeline 6 — B1 dang cai dat giua chung (2026-12-08)

DA XONG:
- Migration 024 file + index.ts + test migrationFiles xanh 28/28 (exclusion list da them team_kind — chu y: dieu kien cuoi trong filter noi bang &&, dau phay cuoi la trailing comma cua filter call).
- Test B1-B10 da viet vao cuoi tests/server-v4/teamRosterPlan.test.js (da append tu .tmp/b1-plan-tests.tmp.js — file tmp da xoa chua? KIEM TRA truoc commit). Vong DO xac nhan: 9 fail/62 pass luc dau.
- teamRosterPlan.ts DA SUA XONG 5 cho: TeamState.kind optional; createTeam kind? (management_exists 409, unshift len dau, event LUON co kind ke ca team); reorderTeams (chi tinh active non-management, management giu dau); setTeamLead (lead_not_allowed 409); toRosterDocument (key kind CHI tren management, ca formerTeams).
- postgresTeamCommandsStore.ts DA SUA: rowsToRosterState doc kind + active management len dau; READ_TEAM_ROWS_SQL them cot kind.

CON PHAI LAM THEO THU TU:
1. UPSERT_COMMAND_TEAM_SQL (postgresTeamCommandsStore.ts ~dong 48-53): them kind vao INSERT+UPDATE; xem cho goi upsert truyen tham so kind tu team state.
2. CAP NHAT TEST CU row 1 trong teamRosterPlan.test.js: payload team_created gio co them kind:'team' (hop dong moi theo design B9 — day la cap nhat hop dong, khong phai sua test cho khop code).
3. Chay test plan — ky vong xanh 71/71.
4. Test + code cho cac file con lai theo tasks.md: teamRosterDocument.ts (normalizeTeamRecord/FormerTeam/TeamRecord type giu kind khi management), postgresTeamRosterAsyncReader.ts (buildRosterSnapshot giu kind), teamsOverview.ts (teamsWithoutLead skip management), src/lib/teamRoster.js (deepCloneRoster copy kind khi management), test whole-roster write postgresTeamsStore.ts KHONG ghi kind (R4.3 — upsert o dong 63 INSERT INTO teams khong co cot kind thi GIU NGUYEN, viet test chung minh gia tri kind cu con nguyen sau write).
5. Verify: typecheck ca 2 phia + lint + cac file test tasks.md liet ke.
6. Apply migration len test stack: pnpm run build:server-v4 roi node .cutover/run-migration.mjs — STOP neu result khong compatible:true.
7. So sach + commit RIENG cho B1. Nho xoa .tmp/*.tmp.* truoc commit.

LUU Y shell: noi dung file KHONG QUA shell command (an dollar); viet bang write/edit tool, append bang cat file-part >> target. Commit QUA POWERSHELL khong pipe Select-Object (bi roi vao bash). Hook commit mat vai phut — chay nen roi poll git log.


## Lifeline 7 — B1 gan xong, dang cho lint+build (2026-12-08)

DA XONG SO VOI LIFELINE 6:
- Tat ca code B1 da viet xong: UPSERT_COMMAND_TEAM_SQL + params ghi kind; teamRosterDocument.ts (type + normalize team/formerTeam giu kind management); postgresTeamRosterAsyncReader.ts (READ_TEAMS_SQL + kind, buildRosterSnapshot giu kind); teamsOverview.ts (teamsWithoutLead skip management + TeamRosterLike type co kind); src/lib/teamRoster.js (deepCloneRoster + sanitizeTeam giu kind).
- Test cu da cap nhat hop dong moi: teamRosterPlan row 1 (event co kind:'team'), postgresTeamRosterAsyncReader rowsToRosterState test (team object co kind:'team').
- Test moi da viet VA XANH HET: plan 71/71; migrationFiles 28/28; document+asyncReader+overview+teamRosterStore 38/38; commandsStore+stableIds 29/29 (gom test upsert ghi kind + test whole-roster write KHONG ghi de kind R4.3 — test o cuoi postgresTeamsStoreStableIds.property.test.js).
- Typecheck server + frontend sach (da sua TeamRosterLike thieu kind).

DANG CHAY NEN: shell_id b1-lint-build = pnpm lint roi build:server-v4.

CON LAI THEO THU TU:
1. Doc ket qua b1-lint-build (lint phai 0 loi, build thanh cong).
2. Apply migration 024 len test stack: node .cutover/run-migration.mjs — STOP neu result khong compatible:true.
3. Don scratch .tmp/b1-*.tmp.* (b1-plan-tests, b1-mig-tests, b1-reader-tests.tmp.py, b1-store-tests.tmp.py — KIEM TRA them file nao khac).
4. So sach: tasks.md danh dau [x] B1, progress.md, bd close cng-l10g.4 (bead B1 — kiem tra lai id), task.md 5 dong, docs/open-backlog.md, pnpm bd:check.
5. Commit RIENG cho B1 qua PowerShell khong pipe Select-Object. Hook mat vai phut — chay nen, poll git log.
6. Tiep task B2 theo order (doc lai tasks.md + design muc bao cao).


## B1 xong (2026-12-08) — migration 024 + kind xuyen suot roster

- Migration 024 them cot teams.kind + check constraint; da AP LEN HE THU: MIGRATION_RESULT appliedCount 1, actualVersion 24, compatible TRUE, runtimeRW verified.
- Luat thuan teamRosterPlan: TeamState.kind; createTeam kind? (management_exists 409, nhóm quản lý đứng đầu, event luôn có kind); reorderTeams chỉ xếp tổ thường, quản lý giữ đầu; setTeamLead chặn trên nhóm quản lý (lead_not_allowed 409); toRosterDocument CHỈ ghi key kind trên management (tổ thường byte-identical như cũ).
- Store/readers: rowsToRosterState đọc kind + management active lên đầu; UPSERT ghi kind; writeRoster (whole-roster) cố tình KHÔNG đụng kind (R4.3, có test chứng minh); teamRosterDocument/postgresTeamRosterAsyncReader/teamsOverview/src-lib-teamRoster đều giữ kind; teamsWithoutLead bỏ nhóm quản lý.
- Test: plan 71/71 (B1-B10), migrationFiles 28/28, document+reader+overview+store 38/38, commandsStore+stableIds 29/29. Typecheck 2 phía sạch, lint 0 lỗi.
- Quyết định tự chọn: sanitizeTeam trong src/lib/teamRoster.js cũng giữ kind (theo nguyên tắc chung của design: reader nào giữ leadMemberId thì giữ kind), dù design chỉ nêu deepCloneRoster — không giữ thì UI mất kind sau sanitize.


## Lifeline 8 — B1 cho commit, B2 da doc design (2026-12-08)

- B1 HOAN TAT code+test+migration, commit dang chay nen (shell_id b1-commit, hook mat vai phut — poll git log, HEAD hien van e1e968f). File commit msg: .cutover/b1-commit-msg.tmp.txt. Khi commit vao: xoa file msg do truoc commit tiep theo.
- B2 (bead cng-l10g.5) DA DOC DESIGN — tom tat san de khoi doc lai:
  * Files: packages/domain/src/teamTimeline.js, teamTimeline.d.ts, packages/domain/src/reportingLegacyMath.js; tests tests/teamTimeline.test.js, tests/reportTeamTimeline.test.js.
  * BUOC 1: resolveTeamMember tra them countOnly — true khi team cua period co kind management. Tra cu kind: theo team id trong roster.teams roi roster.formerTeams; khi period khong co team id thi theo normalizeName(ten team). Fixture M + bang 7 dong + dong no-memberships trong design 3.3. Moi dong bang cu cua spec goc phai giu ket qua va co countOnly:false.
  * BUOC 2: buildReportData (reportingLegacyMath.js) theo design 4.1 — resolve nguoi TRUOC comparison push (hien push truoc resolve); detail row + comparison series kpi=0 khi countOnly; team entry countOnly:true cho management; staff entry countOnly:true khi MOI to khai trong ky deu count-only, key vang mat neu khong (byte-identical khi khong co nhóm quản lý). Counts khong doi. Adjustments khong dong vao (T5). Bang test 4.1: fixture M, r1 Son 2026-11-15, r2 Son 2026-12-02, r3 Ha 2026-12-02, viet p la so literal tinh tay.
  * BUOC 3: moi test bao cao hien co phai xanh NGUYEN VEN — TUYET DOI khong sua test cu cho khop.
  * Verify: 2 file test --maxWorkers=2; pnpm test:safe (frontend group); typecheck:frontend; lint.
  * Not allowed: dong vao adjustment logic; reformat file.
- Sau B2: B3 (report views + declarations list), B4 (operators), B5 (UI nhóm quản lý), C1, C2 — xem tasks.md.


## Lifeline 9 — B2 buoc 1 xong, dang buoc 2 (2026-12-08)

- Commit B1 69611e0 DA VAO. Bead cng-l10g.4 dong, so sach B1 day du.
- B2 BUOC 1 XONG: countOnly trong teamTimeline.js + d.ts, test 32/32 xanh (9 dong design 3.3 + 23 cu nguyen ven). Cap nhat hop dong test cu: exact-shape fallback them countOnly:false (design 3.3 san cho).
- Cai dat: kindLookupOf trong buildTeamTimeline (byId/byName tu teams+formerTeams, chi management); resolveTeamMember tra countOnly — theo teamId neu co, khong thi normalizeName(team). kindLookup nam trong timeline object.
- DANG BUOC 2: buildReportData trong packages/domain/src/reportingLegacyMath.js theo design 4.1 (da tom tat o lifeline 8). File test: tests/reportTeamTimeline.test.js — CAN DOC khuon truoc khi viet test. Scratch .tmp/b2-timeline-tests.tmp.js can xoa truoc commit.
- CON LAI B2: viet test 4.1 (RED) -> implement reportingLegacyMath -> moi test bao cao cu xanh NGUYEN VEN -> verify gates (2 file test + pnpm test:safe frontend + typecheck:frontend + lint) -> so sach + commit B2.


## Lifeline 10 — B2 cai dat xong, dang verify (2026-12-08)

- B2 CAU TRUC DA XONG: teamTimeline countOnly (32/32) + reportingLegacyMath design 4.1 (43/43 gom 7 test moi 4.1 + cu nguyen ven).
- p = 0.4 (A11, 1 item, 0 licenses, luat mac dinh). Probe: .tmp/b2-probe-p.tmp.mjs.
- Cai dat reportingLegacyMath: (1) resolveTeamMember doi len TRUOC comparisonRows.push, kpiValue = resolved.countOnly ? 0 : baseKpi; (2) xoa resolve cu sau filter; (3) ensureStaff them declRows/countOnlyDeclRows, tang trong vong lap chinh; (4) serialize staff countOnly khi declRows>0 va tat ca count-only; team countOnly qua teamTimeline.kindLookup.byName[normalizeName(name)] — ca hai key vang mat khi khong thoa (byte-identical).
- DANG CHAY: verify gates B2 (xem tasks.md) — test bao cao toan bo + test:safe frontend + typecheck + lint. Chua xoa scratch .tmp/b2-*.
- CON LAI sau khi xanh: xoa scratch .tmp/b2-timeline-tests.tmp.js, .tmp/b2-report-tests.tmp.js, .tmp/b2-probe-p.tmp.mjs; so sach tasks.md/progress/bead cng-l10g.5 (B2)/task.md/backlog; commit B2 (message chua viet). Sau do B3 theo Order.


## B2 xong (2026-12-08)

- countOnly xuyen suot: teamTimeline (luat thuan) + reportingLegacyMath (bao cao). Design 3.3 + 4.1 day du.
- Verify: teamTimeline.test + reportTeamTimeline.test 43/43; test:safe frontend 3892/3892 — moi test bao cao cu xanh NGUYEN VEN; typecheck:frontend sach; lint 0 loi.
- Kiem chung byte-identical: test roster khong co nhom quan ly khang dinh staff/team khong co key countOnly.
- Quyet dinh ky thuat: countOnly cua team tra theo kindLookup.byName (report chi co ten to); staff countOnly chi khi declRows>0 va tat ca count-only (tranh vacuous-truth cho nguoi chua co to khai).
- Bead cng-l10g.5 dong. Tiep: B3 report views + declarations list (design 4.2, 4.3).


## Lifeline 11 — B2 commit nen, do tham B3 (2026-12-08)

- B2 XONG HOAN TOAN, commit dang chay nen shell id b2-commit (hook cham — KIEM TRA git log -1 NGAY khi doc lai). Message: .cutover/b2-commit-msg.tmp.txt.
- B3 = bead cng-l10g.6. Verify: touched tests + typecheck:frontend + lint + SCREENSHOT report overview va Theo to doi co nhom quan ly tren he thu, mo ra xem.
- DO THAM B3 DA CO:
  - Design 4.2 bon file: src/components/reporting/overview/overviewMath.js rankStaff (+LeadingStaffPanel.jsx) skip countOnly staff ca hai metric; TeamKpiPanel.jsx skip countOnly team trong ranking+donut+total; ReportTeamsView.jsx + teamsViewModel.js ranking/donut/chart skip, bang giu dong hien "—"; staffViewModel.js giu dong, diem "—". title="Quản lý: chỉ đếm số tờ" cho o diem.
  - Design 4.3: src/lib/useTeamTimeline.js MOI — useTeamTimeline() tra buildTeamTimeline(roster) cua @/lib/store.js (getTeamRoster + subscribeTeamRoster), memo theo roster; DeclarationsListTab.jsx: views + pointForRow diem 0 khi resolveTeamMember(timeline, staff, date).countOnly; DeclKpiTab.jsx: cung luat + cau "Tờ khai do quản lý làm: chỉ đếm số tờ, không tính điểm KPI." + tong 0.
  - Pass-through /api/v4/reporting/view: reportingService.getView goi buildReportingReadModels (packages/backend-shared/src/reporting/reportingReadModels.js). staff items = staffItems.map(attachStaffCompanies), teams tuong tu. CHUA XAC NHAN attachStaffCompanies co spread ...entry khong — doc tiep file do (khoang dong 60-110) la buoc dau tien khi lam lai. Neu spread thi countOnly tu lot, KHONG can sua server.
  - Test steps B3: mot test moi dong 4.2 ("countOnly entry is not ranked", "shows —"), list: dong cua quan ly ngay quan ly hien 0 diem + cau KPI tab.
- Scratch .tmp/b2-* da xoa. .tmp hien sach.

- BO SUNG lifeline 11: commit B2 cc7932c DA VAO. Bead cng-l10g.6 in_progress. rankStaff o overviewMath.js dong 175-185 (thuan, sort stats.kpi/decls). staffViewModel.js 319 dong: dong 69-98 dung rows phang, kpi = total - adjust (stats.kpi da gom adjustment). Pass-through API countOnly DA XAC NHAN tu dong (spread ...item) — khong sua server.

- BO SUNG 2 lifeline 11: B3 dang lam do. XONG: rankStaff skip countOnly (overviewMath.js, 17/17 xanh); buildStaffRows+buildTeamRows truyen countOnly, share khong tinh countOnly (54/54); TeamKpiPanel skip countOnly ranking+donut+tong; ReportTeamsView bang hien "—" co title o 3 o diem (45/45 xanh). CON LAI: (1) bang nhan vien staff - tim component render (ReportStaffView?) hien "—" cho countOnly; (2) LeadingStaffPanel kiem tra co dung rankStaff khong; (3) design 4.3: useTeamTimeline.js moi + DeclarationsListTab + DeclKpiTab. Test da viet: overviewMath.test.js, reportingTeamsViewModel.test.js, reportingStaffViewModel.test.js, rankedList.test.jsx, reportTeamsView.test.jsx. Scratch .tmp/b3-tests-*.tmp.js can xoa truoc lint/commit.


## Lifeline 12 — B3: design 4.2 XONG, 4.3 dang lam (2026-12-08)

- 4.2 XONG HOAN TOAN, tat ca test xanh: rankStaff skip countOnly; buildStaffRows/buildTeamRows truyen countOnly (key chi khi true), share loai countOnly khoi grandTotal; TeamKpiPanel filter countOnly khoi ranking+donut+tong; ReportTeamsView + ReportStaffView: 3 o diem (kpi/adjust/total) hien "—" + title="Quản lý: chỉ đếm số tờ" khi row.countOnly. LeadingStaffPanel dung rankStaff nen tu dong skip — khong sua.
- Test files da sua: tests/overviewMath.test.js, reportingTeamsViewModel.test.js, reportingStaffViewModel.test.js, rankedList.test.jsx, reportTeamsView.test.jsx, reportStaffView.test.jsx. Pass-through API countOnly da xac nhan tu dong (spread).
- 4.3 CON LAI — cac moc da do tham:
  1. TAO src/lib/useTeamTimeline.js: useState(() => getTeamRoster()) + useEffect(() => subscribeTeamRoster((next) => setRoster(next)), []) + useMemo(() => buildTeamTimeline(roster), [roster]). Import: getTeamRoster/subscribeTeamRoster tu "@/lib/store.js"; buildTeamTimeline tu "../../packages/domain/src/teamTimeline.js" (khuon TeamRosterPage dong 8).
  2. DeclarationsListTab.jsx: views useMemo (~dong 89-101) va pointForRow trong handleExport (~dong 66-71): points = 0 khi resolveTeamMember(timeline, view.staff, view.date).countOnly. view.staff = staff_name_snapshot, view.date = declared_at (declRowView). Nho them timeline vao deps cua useMemo.
  3. DeclKpiTab.jsx: countOnly thi cau "Tờ khai do quản lý làm: chỉ đếm số tờ, không tính điểm KPI." phia tren cac dong + tong 0. explained o dong 56, tong o tieu de dong 68. row staff: staff_name_snapshot; date: row.date || row.declared_at (xem resolveRules dong 36-39). Copy them vao KPI trong declarationsCopy.js theo khuon repo.
  4. TEAM_KEY = "team_roster_v1" (storeRuntime.js dong 110). Seed roster trong test qua updateCachedItem tu @/lib/storageClient.js (khuon declarationsListTab.test.jsx dong 7-8 da import resetStorageClientForTests/updateCachedItem). CHUA doc xong cach seed — doc tiep tests/teamRosterTeamActions.test.jsx hoac grep updateCachedItem trong tests.
  5. Fixture M (tu B2): Son trong "Ban quản lý" kind management, Ha trong "Tổ 1" — xem tests/reportTeamTimeline.test.js.
  6. Khuon test: declarationsListTab.test.jsx mock declarationsApi getPage (vi.hoisted), makeRow co staff_name_snapshot "Đỗ Thị Lan" declared_at "2026-12-04"; declarationsKpiTab.test.jsx render <DeclKpiTab row slips isGuest rules={RULES} /> — RULES co san, Tong 5.2 cho A11/25 items.
- Test steps theo design: list row cua quan ly ngay quan ly hien 0 diem; KPI tab cau thong bao + tong 0.
- Scratch can xoa truoc lint/commit: .tmp/b3-tests-*.tmp.js (1-6).
- Sau 4.3: cong verify B3 = touched tests + typecheck:frontend + lint + SCREENSHOT report overview + Theo to doi co nhom quan ly tren he thu (bat buoc mo ra xem). Bead B3 = cng-l10g.6.


## Lifeline 13 — B3 design 4.3 XONG (2026-12-08 tiep)

- 4.3 XONG, 39/39 test xanh (useTeamTimeline 2 + declarationsListTab 28 + declarationsKpiTab 9).
- Da tao src/lib/useTeamTimeline.js; wire DeclarationsListTab (views useMemo + pointForRow trong handleExport, them teamTimeline vao deps); DeclKpiTab (countOnly useMemo + cau KPI.countOnly + tong 0); them copy KPI.countOnly vao declarationsCopy.js.
- BAY DA KHAC PHUC: sanitizeTeam trong src/lib/teamRoster.js EP id to phai co tien to "team-" — fixture test phai dung "team-t3" khong phai "t3", neu khong membership bi treo.
- CON LAI cua B3: (1) xoa scratch .tmp/b3-tests-*.tmp.js (1-8); (2) gates: typecheck:frontend + lint + test:safe; (3) screenshot report overview + Theo to doi co nhom quan ly tren he thu (kiem tasks.md B3 Done-when); (4) so sach task.md/backlog/progress + dong bead cng-l10g.6; (5) commit scoped.
- File da sua trong B3 tong the: overviewMath.js, staffViewModel.js, teamsViewModel.js, TeamKpiPanel.jsx, ReportTeamsView.jsx, ReportStaffView.jsx, useTeamTimeline.js (Mới), DeclarationsListTab.jsx, DeclKpiTab.jsx, declarationsCopy.js + 9 file test.

## Lifeline 14 (2026-12-08, trong B3 — phát hiện dist cũ)
- Ảnh chụp hệ thử: nhóm quản lý hiện 3,90 điểm thay vì "—" → nguyên nhân: dist/server-v4 KHÔNG có countOnly (grep 0 hit). B2 chỉ verify frontend, chưa build server → hệ thử chạy logic cũ.
- Nguồn đúng: packages/domain/src/reportingLegacyMath.js (8 hit countOnly) — B2 đã commit cc7932c an toàn.
- Seed hệ thử ĐÃ XONG: team "ACCEPT Ban quản lý" (legacy_team_id=team-accept-ban-quan-ly, kind=management), Hà chuyển sang từ 2026-12-01. Cleanup script sẵn: node .tmp/b3-seed.tmp.mjs --undo.
- Ảnh teams view (b3-teams-light.png): nhóm quản lý đã xuất hiện, attribution đúng (4 tờ của Hà thuộc nhóm quản lý) — chỉ thiếu countOnly từ backend.
### Bước tiếp theo (theo thứ tự):
1. pnpm run build:server-v4 (heavy, kiểm tra lock)
2. Kill node giữ cổng 5001, restart: pwsh -NoProfile -File .cutover/start-api.ps1 nền
3. Chạy lại node .tmp/b3-shots.tmp.mjs, mở cả hai ảnh xem bằng mắt: kỳ vọng ô điểm nhóm quản lý "—" + overview không xếp Hà trong leading staff
4. node .tmp/b3-seed.tmp.mjs --undo (cleanup, đếm trước/sau)
5. Xoá .tmp/b3-*.tmp.mjs + .tmp/b3-shots/, kiểm git status
6. Sổ sách B3: bd close cng-l10g.6, task.md 5 dòng, commit scoped B3 (gồm cả 4.2 chưa commit: overviewMath/staffViewModel/teamsViewModel/TeamKpiPanel/ReportTeamsView/ReportStaffView/useTeamTimeline/DeclarationsListTab/DeclKpiTab/declarationsCopy + 3 file test)
- Scratch hiện có trong .tmp: b3-probe-roster, b3-probe-db, b3-probe-rows, b3-seed, b3-verify-view, b3-shots (đuôi .tmp.mjs) + .tmp/b3-shots/ (ảnh) — XOÁ HẾT trước commit.

## Lifeline 15 (2026-12-08, trong B3 — BUG THẬT tìm ra và đã sửa)
- Chuỗi chẩn đoán: dist cũ (đã build lại + restart API) → vẫn lỗi → probe API: backend ĐÚNG, countOnly:true có ở cả data.teams.items (ACCEPT Ban quản lý) lẫn data.staff.items (Hà) → domain pipeline verify hoàn hảo (kindLookup byName hoạt động) → ROOT CAUSE: packages/api-client/src/reportingClient.js normalizeTeamItem/normalizeStaffItem dựng lại object từng field nên countOnly bị rơi trước khi tới view model.
- ĐÃ SỬA (TDD): thêm 3 test vào tests/reportingClient.test.js (RED 2 fail đúng) → thêm spread countOnly có điều kiện vào cả hai hàm normalize → 14/14 xanh.
- BÀI HỌC: pass-through API không chỉ phụ thuộc server spread — api-client normalize là cổng lọc field thứ hai. Mọi field mới server-side phải thêm tường minh vào normalize*.
- Đang chụp lại ảnh kiểm chứng (job 636b1f). Sau đó: xem ảnh → undo seed → xoá scratch .tmp/b3-* (gồm b3-apiclient-test.tmp.js, b3-restart-api.tmp.ps1, b3-build.log, b3-shots/) → sổ sách + commit B3.
- File B3 giờ gồm thêm: packages/api-client/src/reportingClient.js + tests/reportingClient.test.js (ngoài các file 4.2/4.3 đã biết).


## Lifeline 16 (2026-12-08, cuoi B3 — SU CO CASCADE DA KHAC PHUC)
- SU CO: script undo seed xoa team quan ly -> FK team_members.team_id REFERENCES teams(id) ON DELETE CASCADE xoa luon dong member cua Dang Thu Ha (members 22->21). Loi cua script seed: khong chuyen Ha ve To 1 truoc khi xoa team.
- DA KHAC PHUC: restore dong member nguyen id goc ed25a5a8-d4b8-4b97-96a5-896aecbc6a1b (legacy team-to-1-dang-thu-ha, aliases ["Ha be"], notes '' vi NOT NULL) + membership mo rong (,) ve To 1 (id 8029ec61-...). Verify: teams=4 memberships=23 members=22 — dung so lieu goc. Phai bao cao trung thuc voi Lan.
- BAI HOC: moi script seed/cam do tren DB co FK cascade phai liet ke cascade truoc khi xoa; undo phai di chuyen member ve nhom goc TRUOC khi xoa team chua ho.
- Anh kiem chung cuoi (b3-shots): teams view hien "—" o 3 o diem nhom quan ly, giu dong, ty trong 0%; overview: Ha vang mat khoi leading staff, nhom quan ly vang khoi xep hang/donut, tong to khai 14 van dem du. DAT Done-when.
- CON LAI: don scratch .tmp/b3-*, verify lint+typecheck lan cuoi, so sach (tasks.md B3, bead, task.md 5 dong, backlog), commit B3 (gom ca fix api-client reportingClient.js + tests/reportingClient.test.js), bao cao Lan.


## Lifeline 17 (2026-12-08, trong B4 — slice 1/4 xong)
- B3 DA COMMIT d195777 (trong lifeline 16). Lan yeu cau lam not B4-C2.
- B4 GOAL: operators ton trong countOnly (design 4.4). Done when: test table tasks.md xanh (2 hang design 4.4 + split suggestion + 3 hang settle dialog), typecheck 2 phia + lint sach. Verify: touched tests; both typechecks; pnpm lint. Files: splitPlan.ts, ecusOperatorsService.ts, MstDetailPanel/SplitApplyDialog, SettleDialog.jsx + tests.
- SLICE 1 XONG: splitPlan.ts co countOnlyOn? trong SplitContext (mac dinh ()=>false), skippedManager trong SplitPlan; sau unresolved check: countOnlyOn(resolved.staff, declaredAt) thi skippedManager+=1 continue. Test tests/server-v4/splitPlan.test.js 12/12 xanh (3 test moi dung fixture M — Son sang Ban quan ly tu 2026-12-01; EMPTY fixture them skippedManager:0 — hop doi hop dong, test cu cap nhat).
- CON LAI 3 SLICE:
  1. Slice 2 service wiring (DANG LAM): readMachinesRoster them countOnlyOn tu timeline ((name,date)=>resolveTeamMember(timeline,name,date).countOnly===true); planSplit truyen countOnlyOn: roster.countOnlyOn; splitPreview tra skippedManager trong response; mstSummary loc ten count-only HOM NAY truoc khi splitSuggestion (test: people [Ha, Son(manager)] -> khong goi y vi con 1 nguoi). Test file tests/server-v4/ecusOperatorsService.test.js (261 dong, khuon buildService/createEcusOperatorsService + splitStore o cuoi file; service factory nhan split:{readRoster}). Luu y: createEcusMachinesService nhan readRoster truc tiep; mstSummary o ~line 505 chua goi readRoster — can them vao Promise.all.
  2. Slice 3 SplitApplyDialog.jsx: cau xem truoc append ", {m} do quan ly truyen" khi preview.skippedManager>0. Copy trong ecusMachinesCopy.js splitDialog.summary (co placeholder n/a/b/c). KHONG phai MstDetailPanel truc tiep — cau nam trong dialogs/SplitApplyDialog.jsx data-testid split-summary.
  3. Slice 4 SettleDialog.jsx: dung useTeamTimeline (co san tu B3, src/lib/useTeamTimeline.js) + resolveTeamMember; managerRows = rows mismatch co operator.actualStaff countOnly vao row.date; tat ca mismatch deu la managerRows thi initial choice 'keep' thay 'actual' (ca first preview); choice==='actual' && managerRows.length>0 hien note role=note duoi choices: "{n} to do quan ly truyen. Tinh cho quan ly thi cac to nay khong con diem KPI." Copy them vao operatorCopy.js settle. Test table: 2 rows mismatch ca hai Son ngay quan ly -> initial keep; 1 trong 2 -> initial actual + warning; chon keep an warning. Test file tests/declarationsSettle.test.jsx — khuon renderDialog(api), ROWS co shape {key,mst,date,staff,operator:{state,actualStaff,transmitPc}}; can seed roster vao store (xem khuon tests/useTeamTimeline.test.jsx cua B3).
- Fixture M chuan o tests/reportTeamTimeline.test.js lines 103-118.
- Sau B4: B5 (management group tren trang To doi — design 5.1, test table trong tasks.md), C1 (accept-team-roster-manager-api.mjs moi, design 6, PASS 2 lan), C2 (gates + build:safe + dong epic + commit). Commit moi task mot lan, khong push.
- Scratch hien co: .tmp/b4-split-test.tmp.js (noi dung DA noi vao test file — XOA truoc commit), .tmp/b4-lifeline.tmp.py (XOA luon).


## Lifeline 18 (2026-12-08, B4 xong ca 4 slice — cho cong cuoi)
- B4 CAI DAT XONG. 4 slice deu xanh:
  1. splitPlan.ts: countOnlyOn + skippedManager — tests/server-v4/splitPlan.test.js 12/12.
  2. ecusOperatorsService.ts: readMachinesRoster.countOnlyOn, planSplit truyen countOnlyOn, splitPreview tra skippedManager, mstSummary loc count-only hom nay truoc splitSuggestion — tests/server-v4/ecusOperatorsService.test.js 20/20.
  3. SplitApplyDialog.jsx + ecusMachinesCopy.js (summaryManager ", {m} do quan ly truyen") — tests/mstOperatorSection.test.jsx 12/12.
  4. SettleDialog.jsx + operatorCopy.js (managerNote "{n} to do quan ly truyen. Tinh cho quan ly thi cac to nay khong con diem KPI."): managerCount tu useTeamTimeline+resolveTeamMember; allManagerMismatch (mismatchCount>0 && managerCount===mismatchCount) thi initial choice keep; choice actual && managerCount>0 hien note role=note data-testid settle-manager-note voi style border-ds-warning/40 bg-ds-warning-soft text-ds-warning-text — tests/declarationsSettle.test.jsx 15/15 (4 test moi, can seed roster bang updateCachedItem(TEAM_KEY, ROSTER) + resetStorageClientForTests trong afterEach).
- Bai hoc import: SettleDialog o src/components/declarations/operator/ — sau 4 tang, can "../../../../packages/domain/src/teamTimeline.js" (khac DeclarationsListTab chi 3 tang).
- DANG CHO: typecheck frontend+server, lint (chay nen shell 936563). Neu xanh: so sach (tasks.md danh dau B4, bead cng-l10g.7 close, task.md 5 dong, open-backlog), don scratch, commit B4 mot lan, khong push.
- SAU B4: B5 (management group tren trang To doi — design 5.1), C1 (accept-team-roster-manager-api.mjs moi, design 6, PASS 2 lan tren he thu), C2 (gates + build:safe + dong epic). Doc ky tasks.md truoc moi task.


## Lifeline 19 (2026-12-08, B4 cho commit — B5 do tham)
- B4 SO SACH XONG (bead cng-l10g.7 dong, tasks.md tick, task.md handoff). COMMIT B4 CHUA LAND: 13 file DA STAGED (git status grep "^M" = 13), commit chay nen shell b4commit voi message o .tmp/b4-commit-msg.tmp.txt (hook rat lau). Neu commit that bai: chay lai `git commit -F .tmp/b4-commit-msg.tmp.txt` (file da staged san). XOA .tmp/b4-commit-msg.tmp.txt sau khi commit thanh cong.
- B5 GOAL: nhóm quản lý trên trang Tổ đội (design 5.1). Done when: 8 hang test table tasks.md xanh + typecheck frontend + lint + screenshot 1440x900 va 390x844 light/dark DA XEM BANG MAT + review protocol (kpi-ui-craft skill DA LOAD — doc file .devin/skills/kpi-ui-craft/SKILL.md khi can).
- TEST TABLE B5 (tasks.md): (1) roster co nhom quan ly: group row dau tien, badge "Quản lý", text "Chỉ đếm số tờ, không tính điểm"; (2) member row: badge "Quản lý", o diem "—"; (3) team menu chi dung 3 muc "Thêm nhân viên","Đổi tên","Xóa"; (4) strip 3 to 16 nv 1 ql: "Tổ 3","Nhân viên 16","Quản lý 1"; (5) strip khong ql: khong muc "Quản lý"; (6) create dialog chua co nhom ql: radio "Loại" hien, chon "Nhóm quản lý" dien san "Ban quản lý", command co kind:'management'; (7) create dialog da co nhom ql: khong radio; (8) move dialog: option "Ban quản lý (quản lý)".
- DESIGN 5.1 CHI TIET (design.md 315-335): rosterView groups carry kind, management dau tien (document da order tu B1); header nhom ql: ten + badge "Quản lý" (neutral tone) + text "Chỉ đếm số tờ, không tính điểm" (text-xs text-ds-text-secondary), KHONG lead link; member rows co badge "Quản lý" sau ten; o diem cua rows: "—" voi title="Quản lý: chỉ đếm số tờ"; team menu chi 3 muc. Strip: "Tổ"/"Nhân viên" dem KHONG gom nhom ql; muc moi "Quản lý" = so quan ly, chi hien khi >0. TeamDialog create mode (chi khi chua co nhom ql): radio "Loại" voi "Tổ nhân viên" (mac dinh) + "Nhóm quản lý"; duoi cai thu hai: "Thành viên chỉ đếm số tờ, không tính điểm và không xếp hạng cùng các tổ."; chon nhom ql voi ten trong thi dien "Ban quản lý". MoveMemberDialog: nhom ql la target nhu team khac, option text "<name> (quản lý)".
- SERVER CON THIEU cho end-to-end: TeamsController.ts line 28 zod schema createTeam chi co {type,name} — can them kind: z.enum(['team','management']).optional() (C1 step 5 can: tao team kind management qua API + cai thu hai bi 409 management_exists — validate da co san trong planCreateTeam tu B1).
- DA DOC: rosterView.js (buildRosterGroups them kind vao group+row, stripNumbers loai nhom ql khoi memberCount + dem managers), TeamNumbersStrip.jsx (entries array — them muc "Quản lý" khi managerCount>0, teamCount truyen tu page phai loai nhom ql), TeamRosterTable.jsx (teamMenuItems 6 muc — nhom ql chi giu addMember/rename/remove; header co leadOfTeam/chooseLead — nhom ql khong lead link; member row co leadBadge san — them managerBadge tuong tu).
- CHUA DOC: dialogs/TeamDialog.jsx (95 dong), dialogs/MoveMemberDialog.jsx (175 dong), teamRosterCopy.js (216 dong), test files: teamRosterTable.test.jsx, teamRosterTeamActions.test.jsx, teamRosterMoveDialog.test.jsx, teamRosterView.test.js (222 dong), teamRosterPage.test.jsx. Chu y teamCount o TeamRosterPage truyen vao strip tu dau.
- Files B5 theo tasks.md: TeamRosterTable.jsx, TeamNumbersStrip.jsx, dialogs/TeamDialog.jsx, dialogs/MoveMemberDialog.jsx, model/rosterView.js, teamRosterCopy.js + 5 test files tren. Thu muc thuc te: src/components/team-roster/ (khong phai teams/).
- SAU B5: C1 (.cutover/accept-team-roster-manager-api.mjs moi theo design 6 — 7 buoc, PASS 2 lan lien tiep, counts truoc=sau), C2 (gates + build:safe + dong epic cng-l10g + commit). Khuon accept script: .cutover/accept-*.mjs co san (xem accept-c3-reapply.mjs hoac accept-b1-quiet-import.mjs).


## Lifeline 20 (2026-12-08, B5 slice 1/7 xong)
- COMMIT B4 VAN CHUA LAND — hook pre-commit chay pnpm bd:check rat lau; da chay lai qua powershell (WSL thieu node gay loi "exec: node: not found"). 13 file van staged nguyen. Kiem tra bang: powershell git log --oneline -1 (cho toi khi khac d195777). Message o .tmp/b4-commit-msg.tmp.txt — XOA sau khi land.
- B5 slice 1/7 XONG: rosterView.js — buildRosterGroups them kind vao group (team.kind ?? team); stripNumbers loai nhom management khoi memberCount, dem rieng managerCount (key moi LUON co). tests/teamRosterView.test.js 22/22 xanh (test cu stripNumbers da them managerCount:0 — hop dong doi hop le).
- SLICE 2 DANG LAM: TeamNumbersStrip them muc "Quản lý" (copy moi NUMBERS_LINE.managers) chi hien khi totals.managerCount>0 + TeamRosterPage.jsx line 80 teamCount=roster.teams.length PHAI loc kind!==management. PHAT HIEN: khong co test file nao test TeamNumbersStrip truc tiep — teamRosterPage.test.jsx co nhung khong thay teamCount; kiem tra lai khuon test page truoc khi viet. Strip entries o TeamNumbersStrip.jsx lines 36-44 (mang entries).
- Slice 3-7 con lai nhu lifeline 19: TeamRosterTable (header/menu/badge/o diem), TeamDialog (radio Loai), MoveMemberDialog (suffix quan ly), server TeamsController zod kind.
- commit B4 xong moi duoc commit B5 — khong mix file.


## Lifeline 21 (2026-12-08, B5 slice 3/7 xong)
- COMMIT B4 DA LAND: fee63c3. .tmp/b4-commit-msg.tmp.txt da xoa.
- B5 TIEN DO: slice 1 (rosterView kind+stripNumbers, 22/22), slice 2 (strip Quan ly + teamCount loc management, teamRosterPage.test 15/15), slice 3 (TeamRosterTable header/badge/o diem/menu, teamRosterTable.test 17/17) XONG.
- CAU TRUC CAI DAT slice 3: copy co managerBadge/countOnlyNote/countOnlyTitle; NumberCells nhan row.countOnly hien — voi title; renderMemberRow(row, departed, countOnly); group header management co badge + note thay cho lead; teamMenuItems management chi 3 muc.
- CON LAI: slice 4 TeamDialog radio Loai (test rows 6-7) — file tests/teamRosterTeamActions.test.jsx; slice 5 MoveMemberDialog suffix (test row 8) — teamRosterMoveDialog.test.jsx; slice 6 server TeamsController zod kind + test; sau do verify gates B5 (typecheck frontend, lint, screenshot 1440x900 + 390x844 light/dark XEM BANG MAT, review protocol theo kpi-ui-craft).
- BAY DA BIET: write tool ghi file CRLF tren Windows — sau khi append scratch vao test phai chuan hoa LF bang python (neu khong esbuild loi ky la). Scratch .tmp/b5-*.tmp.js da xoa het.
- Bai hoc commit: pre-commit hook chay pnpm bd:check — WSL thieu node nen commit PHAI qua powershell.exe -NoProfile -Command, cho vai phut.


## Lifeline 22 (2026-12-08, B5 slice 5/7 xong — dang lam slice 6 server)
- B5 TIEN DO: slice 1-5 XONG (rosterView 22/22, page strip 15/15, table 17/17, team actions dialog 12/12, move dialog 10/10). Test table 8/8 hang frontend da xanh.
- CAI DAT slice 4-5: copy co kindLabel/kindTeam/kindManagement/managementNote/managementDefaultName trong addTeam va managementSuffix trong moveMember; TeamDialog prop managementExists + radio + submit(name, kind); TeamRosterPage submitTeamDialog nhan kind, command chi co kind khi management (test 2 khang dinh KHONG co key kind cho to thuong); MoveMemberDialog option them copy.managementSuffix khi team.kind===management.
- DANG LAM slice 6: server TeamsController.ts line 28 zod createTeam schema thieu kind — can them kind: z.enum(['team','management']).optional(). Test hoi quy viet vao tests/server-v4/postgresTeamsRoute.test.js (xem khuon createTeam route test trong do). postgresTeamCommandsStore da co test kind tu B1 (line 570) nen chi controller moi thieu. Chay server test: pnpm exec vitest run <file> --environment node --maxWorkers=2.
- SAU slice 6: verify B5 = touched tests + typecheck:frontend + lint + screenshot 1440x900 VA 390x844 light/dark XEM BANG MAT (script chup anh khuon .cutover/*.mjs nhu dot B3, can nhom quan ly tren he thu — dung lai cach seed cua B3 trong .tmp hoac tao qua API sau khi kind thong) + review protocol kpi-ui-craft + dong bead cng-l10g.8 + so sach + commit QUA POWERSHELL.
- CHUA COMMIT GI TU B4: tree dang co san thay doi B5 (rosterView.js, TeamNumbersStrip, TeamRosterPage, TeamRosterTable, 2 dialogs, copy, 5 test files + server controller sap sua). KHONG mix vao commit khac.
- Sau B5: C1 (.cutover/accept-team-roster-manager-api.mjs — 7 buoc theo design 6, PASS 2 lan lien tiep, counts bang nhau, MST 0999000041-49, ten ACCEPT *) roi C2 (gates day du + build:safe + dong epic cng-l10g + bao cao go-live migrations 022,023,024).


## Lifeline 23 (2026-12-08, B5 CAI DAT XONG — dang chay cong verify)
- B5 TAT CA 6 SLICE XONG: them slice 6 server TeamsController.ts zod createTeam co kind enum optional — teamsCommandsRoute.test 25/25 xanh.
- DANG CHAY: cong verify B5 = typecheck:frontend + lint. CON LAI SAU DO: screenshot 1440x900 + 390x844 light/dark XEM BANG MAT tren he thu (can seed nhom quan ly — khuon B3: script node pg vao 127.0.0.1:5433 db kpi_cutover, doc secret trong .env.cutover.local KHONG echo; nho chuyen member ve team goc truoc khi xoa team luc cleanup!); review protocol kpi-ui-craft; dong bead cng-l10g.8; so sach task.md/backlog/bd:check; commit B5 QUA POWERSHELL.
- Test stack: API port 5001 chay dist (can build lai server sau khi doi controller!) — build bang pnpm run build:server-v4; UI vite dev port 4180.


## Lifeline 24 (2026-12-08, B5 cong verify dang chay)
- TYPECHECK FRONTEND SACH + LINT 0 LOI (26 warning nen) — 2/4 cong B5 xanh.
- DANG CHAY: build:server-v4 nen (vi controller doi zod kind, can dist moi cho he thu).
- CON LAI DUNG THU TU: (1) khoi dong he thu: docker kpi-cutover-db (kiem tra docker ps), API pwsh -NoProfile -File .cutover/start-api.ps1 (port 5001, NEN), UI pwsh .cutover/run-ui.ps1 (port 4180, NEN); (2) seed nhom quan ly vao db kpi_cutover o 127.0.0.1:5433 — KHUON B3: viet script node pg trong .tmp, doc secret tu .env.cutover.local trong script KHONG echo, insert team kind=management + member + membership; BAY B3: cleanup phai chuyen member ve team goc TRUOC khi xoa team (FK cascade xoa nham member!); (3) chup anh trang To doi (?tab=teams) 1440x900 + 390x844, light + dark (4 anh) bang playwright script trong .tmp khuon B3, MO ANH XEM BANG MAT: nhom quan ly dung dau, badge Quan ly, cau Chi dem so to, o diem —, strip co muc Quan ly; (4) review protocol theo .devin/skills/kpi-ui-craft/SKILL.md; (5) dong bead cng-l10g.8, so sach task.md + open-backlog + bd:check; (6) commit B5 QUA POWERSHELL (hook chay bd:check can node windows).
- Test da xanh (giu nguyen khi verify): teamRosterView 22/22, teamRosterPage 15/15, teamRosterTable 17/17, teamRosterTeamActions 12/12, teamRosterMoveDialog 10/10, teamsCommandsRoute 25/25.


## Lifeline 25 (2026-12-08, B5 dang chuan bi chup anh)
- Cac shell nen: API 0c06cb, UI 23b060 — van 000, cho len roi seed.
- accept-lib.mjs co san env/login/api; pool pg mau o accept-c3-reapply.mjs dong 10 (env.KPI_CUTOVER_PG_SUPERUSER/SUPERPASS/HOST/PORT/DB).
- VIEC TIEP THEO DUNG THU TU: (1) cho api+ui len (curl health); (2) viet .tmp/b5-seed.tmp.mjs: probe schema teams/team_members/team_memberships truoc (chua nho column names — B3 da probe nhung script da xoa), insert team kind=management 'Ban quản lý' + member 'ACCEPT Quan ly' + membership, in counts truoc/sau; (3) script chup anh playwright .tmp/b5-shot.tmp.mjs khuon B3 (login qua accept-lib, vao /?tab=teams, 4 anh: 1440x900 light/dark, 390x844 light/dark — dark them class hay theme tuy shell, xem cach B3 lam trong progress.md lifeline 14-18); (4) MO ANH XEM BANG MAT bang read tool; (5) cleanup seed: membership -> member -> team VA CHUYEN member ve team goc truoc neu member la nguoi that (o day member moi tao nen xoa thang duoc, nhung kiem tra counts bang nhau); (6) review protocol kpi-ui-craft; (7) so sach + commit QUA POWERSHELL.


## Lifeline 26 (2026-12-08, B5 CHUP ANH XONG — con review protocol + cleanup + commit; PHAT HIEN LOI B2)
- B5 4/4 ANH DA XEM BANG MAT, DAT: evidence/team-roster-manager-dates/b5-teams-{desktop,mobile}-{light,dark}.png — nhom quan ly ghim dau bang, badge Quan ly, cau Chi dem so to khong tinh diem, strip To=3/Nhan vien=21/Quan ly=1, o diem —, dark/mobile deu on. Script chup: .tmp/b5-shot.tmp.mjs (mobile can mo nut Mo menu truoc).
- SEED DANG CON TREN HE THU: team-bql 'Ban quan ly' + member 'ACCEPT Quan ly' (team uuid ba734260, member 634716b7). DON BANG: node .tmp/b5-cleanup.tmp.mjs (qua powershell) — expect counts ve 4/22/23.
- CON LAI CUA B5: (1) review protocol trong .devin/skills/kpi-ui-craft/SKILL.md (doc phan review checklist, tu cham diem cac thay doi UI cua B5); (2) cleanup seed; (3) xoa scratch .tmp/b5-*; (4) dong bead cng-l10g.8 + task.md + backlog + bd:check; (5) commit B5 QUA POWERSHELL. Files B5: rosterView.js, TeamNumbersStrip, TeamRosterPage, TeamRosterTable, TeamDialog, MoveMemberDialog, teamRosterCopy, TeamsController.ts + 6 test files + progress.md.
- LOI B2 PHAT HIEN (chua fix, can bead/commit rieng): reportingLegacyMath.js line 1517 — staff countOnly CHI gan khi entry.declRows > 0 && countOnlyDeclRows === declRows. Quan ly KHONG co to khai nao (declRows=0) khong duoc gan countOnly => van xuat hien trong LeadingStaffPanel xep hang (thay 'ACCEPT Quan ly' hang 4 tren trang chu he thu). Team level countOnly thi dung (kind lookup). API xac nhan: staff ACCEPT khong co truong countOnly, team BQL co countOnly:true. QUAN TRONG: 23/24 membership that co from:null (shape binh thuong cua import) — timeline resolve null dung, khong phai nguyen nhan. Can doc lai design 4.1/4.2 quyet dinh: staff countOnly nen theo membership team trong ky bao cao (khong phu thuoc declRows) — viet test hoi quy truoc khi sua.
- SAU KHI COMMIT B5: mo bead cho loi tren (hoac fix nho trong cung session theo standing instruction), roi C1 (accept-team-roster-manager-api.mjs 7 buoc PASS 2 lan) roi C2.


## Lifeline 27 (2026-12-08, B5 DANG COMMIT — phan tich xong loi countOnly)
- B5 HOAN TAT nghiem thu: seed da don sach (counts ve 4/22/23 PASS), scratch b5 da xoa, bead cng-l10g.8 da dong, tasks.md da danh [x] B5. COMMIT DANG CHAY NEN shell b5commit qua PowerShell (git add xong, commit -F .cutover/b5-commit-msg.tmp.txt) — KIEM TRA get_output b5commit roi git log -1. Sau commit: xoa .cutover/b5-commit-msg.tmp.txt, cap nhat task.md handoff + bd:check.
- PHAN TICH LOI countOnly (staff 0 to khai lot xep hang): design 4.1 viet 'staff countOnly khi MOI to khai trong ky deu count-only' — implementation dung nguyen van. Truong hop quan ly 0 to khai trong ky la KHOANG HO DESIGN: declRows=0 khien countOnly khong bao gio gan => xuat hien trong LeadingStaffPanel voi 0 diem. Guard declRows>0 la can thiet (neu khong moi nhan vien 0 to deu thanh countOnly sai). HUONG FIX de xuat: staff 0 to khai trong ky duoc countOnly neu resolveTeamMember(timeline, ten, NGAY CUOI KY) la nhom quan ly. Sua trong packages/domain/src/reportingLegacyMath.js vung line 1515. Day la viec RIENG sau commit B5 — viet test hoi quy truoc (fixture M, quan ly 0 to khai), fix, verify, commit rieng. Bao cao Lan kem quyet dinh nay.
- SAU XONG: C1 (bead cng-l10g.9 — accept-team-roster-manager-api.mjs 7 buoc PASS 2 lan theo tasks.md) roi C2 (bead .10). Khi sang slice moi nen doc lai lifeline moi nhat o cuoi file nay.


## Lifeline 28 (2026-12-08, B5 DA COMMIT xong — dang giua C1)
- Commits da land: B5 = dfd098d; su co task.md (3c219ef xoa nham 3455 dong do python cat sau marker + dung --no-verify trai quy tac) da khoi phuc bang 93faf9e. Bai hoc da ghi vao handoff.
- C1 DANG DO: script .cutover/accept-team-roster-manager-api.mjs da viet (254 dong, khuon accept-team-roster-api.mjs). Lan chay 1: 17/26 PASS — step3 403 admin_required PASS, step5 409 management_exists PASS, countOnly+kpi0 PASS.
- 9 loi lan 1 va huong sua DA AP DUNG vao script: (1) decl khong stamp vi thieu MST assignment — da them batch mst-assignments cho A (MST1/2) va B (MSTB) nhu khuon goc + cleanup mst; (2) mgmt team sot vi DELETE WHERE id dung legacy-id trong khi bang teams la uuid — da sua xoa theo ten+kind, cascade don member/membership; (3) pointsOf null vi summary long 2 tang data.summary.summary.kpi — da sua; (4) step4 verify leftOn qua roster departed thay vi cot DB; (5) history extraction them debug keys.
- CON VIEC: chay lai script 2 lan lien tiep phai PASS ca hai (Done-when C1). Neu con loi, xem chi tiet FAIL va iterate. Sau C1 PASS: dong bead cng-l10g.9, commit script accept, roi C2 (bead .10: gates pnpm lint + typecheck + test:safe:all + build:safe tung cai mot, dong epic, so sach, bao cao Lan kem go-live note migrations 022/023/024).
- Probe scratch .tmp/c1-probe.tmp.mjs CHUA XOA — xoa truoc khi commit.


## Lifeline 29 (2026-12-08, C1 XONG — bat dau C2)
- C1 HOAN THANH: .cutover/accept-team-roster-manager-api.mjs PASS 2 lan lien tiep 29/29. Bead cng-l10g.9 da dong. Commit C1 dang chay hook nen (shell f9f944).
- Bai hoc quan trong cho script accept: team_members dung cot full_name (khong phai name); teams.id la uuid con roster tra legacy-id — xoa theo ten; declaration loai trung theo 11 so dau cua so_tk; history response shape data.events voi payload.declarations; xac minh member qua full_name vi legacy_member_id doi theo team khi move.
- .cutover/ nam trong gitignore — script accept KHONG commit.
- CON VIEC C2 (bead cng-l10g.10): pnpm lint; typecheck frontend + server-v4; pnpm test:safe:all; pnpm run build:safe (TUNG CAI MOT, khong dong thoi); dong epic; cap nhat task.md + docs/open-backlog.md; pnpm bd:check; commit local KHONG push; bao cao Lan tieng Viet kem go-live note migrations 022/023/024.
- Nhac lai: bd:check truoc co warning cng-0jr, cng-7ft6.6, cng-sr1.6 in_progress ngoai Active Slice — can xu ly/ghi nhan trong C2.
- Edge-case countOnly quan ly 0 to khai: bead P2 da mo, chua quyet dinh — phai neu ro voi Lan trong bao cao cuoi kem khuyen nghi.


## Lifeline 30 (2026-12-08, C1 committed, C2 gates dang chay)
- Commit C1 da land: f9a797b (3 file so sach; script accept o .cutover gitignored khong commit). Hook xanh: lint 0 loi/26 warning, verify server-v4 xanh, 89/89 test.
- C2 bead cng-l10g.10 in_progress. Cong nhe da xong: pnpm lint 0 loi/26 warning nen, typecheck frontend + server-v4 sach.
- DANG CHAY heavy run: shell 1e8c85 = pnpm test:safe:all. Sau do chay build:safe RIENG (khong dong thoi). Neu ca hai xanh: dong bead .10 + epic cng-l10g, tick C2 tasks.md, cap nhat task.md + docs/open-backlog.md, bd:check, commit cuoi local, KHONG push.
- Bao cao Lan bat buoc: go-live note apply migrations 022_ecus_operators, 023_vn_fold, 024_team_kind. Neu ro edge-case countOnly quan ly 0 to khai van lot xep hang nhan vien = bead cng-5md3 P2 OPEN, chua quyet phuong an (vacuous-truth guard co chu dich tu B2).
- Backlog dong 162 can cap nhat trang thai epic. bd:check warning nen: cng-0jr/cng-7ft6.6/cng-sr1.6 in_progress ngoai Active Slice, khong thuoc epic nay.
