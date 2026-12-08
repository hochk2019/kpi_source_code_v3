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
