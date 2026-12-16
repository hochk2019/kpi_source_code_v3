# Acceptance — ui-refresh-2026 (task 4.3, 2026-12-16)

Fresh runs on build `build:safe` 2026-12-16 (after commit `844da42` plus the 4.3 fix below), test stack
API 5001 + `vite preview` 4180, PostgreSQL 25433. Screenshots: `.tmp/ui-refresh/4.3/` (opened and
looked at), plus `.tmp/g1-shots/` from the admin-area acceptance the same day (4 roles × 1440/1024/768/390
× light/dark/high contrast).

Commands of this task:
- `node .cutover/measure-shell.mjs --phase 1 --tabs reports,import,mst-hq,teams,rules,adjustments` →
  first run `84 PASS, 4 FAIL` (guest 401 on `/api/v4/kpi-rules/unknown-type-codes` from the Quy tắc KPI
  page); after the fix below `88 PASS, 0 FAIL`.
- `node .cutover/accept-public-viewer-api.mjs` → `39 PASS, 0 FAIL`.
- Flow walk `.cutover/ur-walk.tmp.mjs` (deleted after the run) → `23 pass, 3 fail`; the 3 fails were
  wrong assumptions of the script (see rows R8.2, R8.7, R8.9), checked again by hand and by probe.
- `dist/assets/*.js`: 49 files, 2.697.609 byte vs baseline 2.742.875 byte before Phase 0 (−1,7%).
  JavaScript preloaded by `dist/index.html`: 698 KB (admin-area A0 measured 1.286 KB).
- Lint, typecheck, `test:safe:all`, `build:safe`: see `progress.md` entry 4.1–4.4.

Fix made in this task (R1.4, R9.2): the Quy tắc KPI page asked every visitor, guests included, for the
unknown type codes, an endpoint only for `rulesEdit`/`accountManage` → 401 for guests, 403 for read-only
accounts, swallowed. `RulesEditor.tsx` now calls it only with one of those permissions. Regression test
in `tests/rulesEditor.test.jsx` (red first).

| Requirement | Evidence | Kết quả |
|---|---|---|
| R1.1 Guest: no bell, no alerts request | measure-shell 88/0; walk "khach khong co chuong"; admin G1 guest pass | Đạt |
| R1.2 `notificationView === false` hides the bell | replaced by admin-area-upgrade P9: the key no longer exists, the bell shows for every logged-in user | Thay bằng spec sau |
| R1.3 Logged in: bell works | walk L2 "chuong mo duoc"; admin G1 p5 Escape/aria-expanded | Đạt |
| R1.4 Guest pages: no 401/403/503 | measure-shell `88 PASS, 0 FAIL` after the fix; walk L1 no 401/403/503 | Đạt (sau sửa) |
| R2.1–2.3 Hỗ trợ & Đào tạo gone | walk "khong con Hỗ trợ & Đào tạo"; no `feedback-training` module in `server-v4/src/modules` | Đạt |
| R2.4 No migration edited | `git diff --name-status 207ca9f HEAD -- server-v4/src/migration/files` only adds 028 | Đạt |
| R3.1 1920: content ≥ 1560px | measure-shell "bề rộng nội dung 1780px >= 1560px" on all 6 pages | Đạt |
| R3.2 1440: content ≥ 1300px | measure-shell 1440x900 block, 6 pages PASS | Đạt |
| R3.3 No sideways scroll 1440/1024/768/390 | measure-shell 4 sizes; walk L3 390 reports/import scroll 0; admin G1 240 checks | Đạt |
| R3.4 No `max-w-*` on table pages | measure-shell content width at 1920 = 1780px | Đạt |
| R4.1 One top bar | screenshots `guest-overview.png`, `login-account-menu.png`; walk L2 account menu | Đạt |
| R4.2 76px navy rail | screenshots 1440 (all) | Đạt |
| R4.3 Drawer below 1024px | `390-drawer.png`; walk L3 | Đạt |
| R4.4 Page name once | measure-shell "đúng 1 thẻ h1" all pages | Đạt |
| R4.5 Theme follows system, choice remembered | `resolveInitialTheme` tests in suite; walk L4 dark class from stored choice | Đạt |
| R5.1 Two bordered levels | screenshots reports/import/rules | Đạt |
| R5.2 One gutter | screenshots | Đạt |
| R5.3 Declarations header ≤ 190px from content top (1440x900) | probe `.cutover/measure-r53.mjs` on the test stack, logged in: 186px (before the fix 224px); sync line moved to the workspace tab row | Đạt (2026-12-16, cng-7ft6.11) |
| R6.1 `--ds-*` tokens, direction C | screenshots light/dark; admin G1 grep gates | Đạt |
| R6.2 No raw palette/hex in touched files | `git grep` palette classes in `src/`: only `src/App.css` legacy dark overrides | Đạt |
| R6.3 Source Sans 3 local | `public/fonts/` + preload in `index.html` (Phase 1 check); screenshots render it | Đạt |
| R7.1 No `transition-all` | `git grep -n -E "transition-all|transition:\s*all" -- src` → nothing | Đạt |
| R7.2–7.4 Motion rules | admin G1 motion pass; Phase 1.4 primitives | Đạt |
| R8.1 One entry Báo cáo KPI, opened first; `tab=dashboard` | walk L1 lands on Báo cáo KPI | Đạt |
| R8.2 Views by `view`; schedule not for guests | walk L1 teams/staff/adjustments; guest `view=schedule` shows Tổng quan, no schedule tab (probe) | Đạt |
| R8.3 Shared period/team filters | screenshots: one toolbar above all views | Đạt |
| R8.4 Old numbers still reachable and equal | Phase 2 checkpoint 2.10 (old pages are gone, cannot re-compare) | Đạt (theo 2.10) |
| R8.5 Tổng quan content | `guest-overview.png`: key numbers with change, trend chart, Nhân viên dẫn đầu, KPI theo tổ đội | Đạt |
| R8.6 Ranking + number of people | walk "xep hang theo to khai"; probe shows 5/10/20/Tất cả | Đạt |
| R8.7 Doanh nghiệp nhiều tờ khai nhất | moved to the view "Theo doanh nghiệp" by a later spec | Đạt (vị trí mới) |
| R8.8 Doanh nghiệp mới | card "Doanh nghiệp 131, 63 mới trong kỳ" | Đạt |
| R8.9 Tooltip + Xem dạng bảng | probe tooltip "Lê Thị Mai, Tổ đội: Tổ 2, Tờ khai: 176, Điểm KPI: 339,0"; button "Xem dạng bảng" | Đạt |
| R8.10 Click opens filtered view | admin E3 browser check (staff dialog), Phase 2 | Đạt |
| R8.11 Việc cần xử lý links | admin G1 status todos with buttons | Đạt |
| R8.12 Other views follow design 4 | screenshots `guest-teams/staff/adjustments.png`, `login-schedule.png` | Đạt |
| R9.1 Design 7 items fixed or beaded | Phase 2/3 ledgers | Đạt |
| R9.2 No request that must fail | fix above (unknown type codes); admin G1 staff/guest no admin calls | Đạt (sau sửa) |
| R10.1 Lint, typecheck | `progress.md` 4.2 | Đạt |
| R10.2 `test:safe:all` | `progress.md` 4.2 | Đạt |
| R10.3 Viewer acceptance | `39 PASS, 0 FAIL` | Đạt |
| R10.4 JS not +5% | −1,7% total, preload 698 KB | Đạt |
| R11.1 Guest reads the same data | walk L1 six pages with data | Đạt |
| R11.2 One read-only line, no enabled write control | walk L1 read-only line on 5 pages; probe Quy tắc KPI: 16 controls, 0 editable | Đạt |
| R11.3 Writes without session → 401 | viewer acceptance 39/0 | Đạt |
| R11.4 Switch off → reads 401 | viewer acceptance (switch-off cases) | Đạt |
| L1 bell hidden for guests | R1.1 | Đạt |
| L2 Hỗ trợ & Đào tạo removed | R2 | Đạt |
| L3 one report area, five views | R8.1–8.2 | Đạt |
| L4 direction C | screenshots | Đạt |
| L5 full width | R3 | Đạt |
| L6 guests read 4 pages, switch stays | R11; switch on only on the test stack | Đạt |
| L7 "Gán MST và Đại lý" | rail + drawer screenshots | Đạt |
| L8 "Tờ khai" | rail + drawer screenshots | Đạt |
| L9 theme first visit | R4.5 | Đạt |
| L10 interactive Tổng quan | R8.6–8.9 | Đạt |
| L11 commit after each task, never push | until 2026-12-16; Lan asked for the push on 2026-12-16 | Đạt (Lan đổi) |

Summary: 56 rows — 55 Đạt (R1.4 and R9.2 after the fix of this task; L11 changed by Lan, who asked
for the push; R5.3 đạt 2026-12-16 qua bead cng-7ft6.11), 1 replaced by a later spec (R1.2).

Not blocking, noted: read-only inputs of Quy tắc KPI look editable for guests (white background) though
all 16 are locked.
