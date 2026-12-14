# Requirements: admin area upgrade ("Quản trị") and shell leftovers

Owner: Lan. Written 2026-12-14 from Lan's decisions L1 to L9, given on mockup versions 1 and 2.
Status: **approved by Lan on 2026-12-14** (spec and mockup version 3, with decisions L10 to L12
added the same day). Ready for the executing model.
Epic bead: `cng-gtdy`. This spec replaces tasks 3.7 and 3.8 of
`.kiro/specs/ui-refresh-2026/tasks.md`; tick both there when task G3 of this spec is done.

Skills to read first: `.devin/skills/kpi-delivery-workflow/SKILL.md` (how to work) and
`.devin/skills/kpi-ui-craft/SKILL.md` (how the UI must look and behave). `mockup.html` in this
folder is the visual contract: open it in a browser and click through every tab, the bell,
Ctrl K, an account row, a log row and "Khôi phục…". Never copy its CSS or JS into the product.
When the mockup and `design.md` disagree, `design.md` wins.

## Goal

Replace five navigation entries that are dead, empty or duplicated (Sức khoẻ dữ liệu, Tài khoản,
Nhật ký, Lịch sử xuất, Trợ lý AI) with one page "Quản trị" that tells the truth from server data:
system status, one activity log, access monitoring, accounts and permissions, and working backup
with restore. Finish the shell leftovers (bell, Ctrl K, login, change password, theme switch,
skeleton, error and empty states), remove the old AI assistant, and make the first load lighter.

## Vocabulary (one fact, one word; use these in code, tests and reports)

| Term | Meaning |
|---|---|
| Quản trị | the new page, tab id `admin`, five views chosen by the URL param `view` |
| view | `status` Tình trạng hệ thống, `log` Nhật ký, `access` Truy cập, `accounts` Tài khoản, `backup` Sao lưu |
| quyền | one of the 16 permission keys of `packages/domain/src/accountRoles.js` |
| vai trò | role: a job title plus a permission template. It grants nothing by itself (T10) |
| sự kiện hệ thống | a row of the new table `system_events` (login, account, backup, access events) |
| nguồn nhật ký | a log source: one existing event table read by the activity log (design 6) |
| phiên | a row of `auth_sessions`: one login on one machine |
| máy | a client machine, identified by IP, with an optional network name and an optional label |
| việc cần xử lý | a todo row of the status view: a count plus a link that opens the fixing page |
| sự cố | incident: a todo row with level `incident` (sync failing, backup stale) |
| bản sao lưu | one `.kpibak` file written by the app |
| xem thử | view-as: an admin sees the app exactly as another account, read only |

## 1. Findings (evidence gathered 2026-12-14 on the test stack, read only)

| # | Finding | Evidence |
|---|---|---|
| F1 | "Sức khoẻ dữ liệu" is dead on v4: `GET /api/v4/data-health/summary` and `/api/v4/duplicate-policy` answer 503; every card shows "—". | `apps/api/src/startApiServer.js` never passes `dataHealth` / `duplicatePolicy` to `buildV4App` (`server-v4/src/app/build-v4-app.ts:88-105`) |
| F2 | That page shows English developer jargon ("Tiến độ rollout server-v4", "Compat guard mode") and a frontend performance panel. | `src/components/data-health-dashboard/DataHealthRolloutStatusPanel.jsx`, `DataHealthFrontendPerformancePanel.jsx` |
| F3 | "Nhật ký" is empty: `audit_logs_v1` has 0 rows. The log is written by the browser (`pushAuditLog`, 26 call sites in `src/lib/*`), mostly from stores that no longer run. The server already keeps the real trail: `declaration_events` 1,677 rows, `mst_assignment_events` 693, `kpi_rule_set_history` 105, `team_events` 49, `import_jobs` 25, `kpi_adjustments.history_jsonb`, export audit 30. | DB probe; `src/lib/storeRuntime.js:1459` |
| F4 | Logins, account changes, permission changes and password resets are recorded nowhere. | `server-v4/src/modules/auth/authService.ts` |
| F5 | In-app backup cannot work on PostgreSQL: it copies `storage-*.sqlite`; schedule `active:false`; no backup exists; `GET /api/v4/backups/schedule` is 404. | `server-v4/src/modules/backup/backupDomain.js:80,193` |
| F6 | "Lịch sử xuất" appears in three places: its own rail entry, embedded in Nhật ký, a button in Báo cáo KPI. | `src/components/KPICalculator.tsx:402-437` |
| F7 | "Tài khoản": the create form with 17 checkboxes fills the first screen, the list starts 1,250px down; password reset uses `window.prompt`; no last login, no lock, deleted accounts (4 rows `status='deleted'`) cannot be seen or restored; permission labels still say "Import Data". | `src/components/AccountManager.tsx:807`, `src/components/account-manager/accountManagerPermissions.js` |
| F8 | "Trợ lý AI" is dead: four 503 answers and a red toast on every open. About 3,250 lines of client code, an 80 KB chunk, a stub server module. | `server-v4/src/modules/ai/aiRoutes.ts` |
| F9 | Opening `?tab=accounts` (or health, audit, export-audit, ai) on a cold load falls back to Báo cáo KPI: the session is not loaded yet, so the gated tab is "not visible". | `src/lib/appShellNavigation.ts` `resolveVisibleAppTab` |
| F10 | The bell sends 5 requests when the app opens; `alerts/notifications` on the server is an empty in-memory list nobody writes to; the stream is opened again on every tab switch. | `server-v4/src/modules/alerts/alertsRuntime.ts`; request capture |
| F11 | Ctrl K only jumps between pages and holds stale commands ("dashboard insight", "Mở hướng dẫn xuất dashboard PNG"). It cannot find a declaration, a company or a person. | `src/components/command-center/commandCenterCommands.js` |
| F12 | Login has no `<form>` (Enter does nothing), labels are not bound, no `autocomplete`, placeholder "admin"; the server has no limit on wrong passwords; a login deletes the user's other sessions. | `src/components/Login.tsx`; `server-v4/src/modules/auth/authService.ts:87` |
| F13 | First load preloads `vendor-misc` (627 KB), which contains the Excel library (SheetJS) although the code imports it lazily (`import("xlsx")`); preloaded JS is about 1,315 KB plus 199 KB CSS (build of 2026-12-10). | `dist/index.html`, `src/build/chunkStrategy.js`, `src/lib/loadXlsx.js` |
| F14 | Admin area chunks today: DataHealthDashboard 64 KB + AccountManager 32 + AuditLog 23 + ExportAuditReport 19 + AiAssistant 80 = 218 KB. Nhật ký costs 9 requests, Sức khoẻ 7 (2 failing). | `dist/assets`; request capture |
| F15 | Raw Tailwind palette classes left: data-health 580, ai-assistant 154, command-center 75, NotificationCenter 45, account-manager 31, PageSkeleton 22, errorBoundaries 22, ThemeToggle 5, 9 scattered in mst-assignment, reporting, App, appShell. `window.prompt` in AccountManager and DataHealthDashboard. | scan 2026-12-14 |
| F16 | Roles carry hidden powers that cannot be granted separately: `accountManage` is forced on for the admin role and off for every other role, whatever is stored (`mergePermissions` in `packages/domain/src/accountRoles.js`), and account management checks the admin role again (`authService.ts:363`); backup needs the admin role (`backupRoutes.ts:275`); editing team dates needs the admin role (`teamsService.ts:62,96,111`); the report view "Lịch gửi báo cáo" is shown to the admin role only (`ReportViewer.tsx:166,463`) although the server lets `reportsExport` manage schedules; sensitive list columns default to visible for the admin role only (`uiPreferencesService.ts:90,104`). | code |
| F17 | `accountManage` is a silent super permission: 18 server checks read `<edit permission> || accountManage`, and hard delete, bulk edit of reviewed declarations, licence backfill and ECUS operator refetch need `accountManage` itself. | `git grep -n accountManage -- server-v4/src/modules` |
| F18 | `aiAssistUse` and `aiAssistManage` are checked nowhere on the server. `notificationView` is checked (`alertsRoutes.ts:185`, `src/lib/notificationAccess.js`) but is not a permission key, so nobody can grant or remove it. `dataHealthView` and `dataHealthManage` only gate the dead route of F1. | code |
| F19 | There is no access monitoring. The only stored client address is in the export audit, and through the UI it is always `127.0.0.1`: the API sits behind the Vite proxy, which does not forward the client address, and the API has no `trust proxy` rule. | `server-v4/src/modules/reporting/reportingRuntime.ts:680-690`; `vite.config.js:56-67`; export audit sample |
| F20 | The app can back itself up through the `pg` driver: reading all 33 tables (34,847 rows, 11.5 MB as JSON) takes 300 ms; database size 21 MB; 15 foreign keys, 10 sequences, 1 view, no generated column. The runtime database role is least-privilege (`.cutover/initdb/10-runtime-role.sql`): SELECT, INSERT, UPDATE, DELETE on tables and USAGE, SELECT on sequences; it cannot TRUNCATE 11 of the 33 tables and cannot `setval` 5 of the 10 sequences. | probe 2026-12-14 |

## 2. Decisions (all closed; never re-ask)

### Made by Lan

| # | Decision |
|---|---|
| L1 | One page "Quản trị" on the rail; its views are chosen by the URL param `view`. |
| L2 | The old AI assistant: the spec author decides (see T1). Later Lan wants a popup assistant bot (bead `cng-1clf`, not part of this spec). |
| L3 | Backup: automatic, downloadable, and restore inside the app, with protection against mistakes and with rollback. |
| L4 | Ten wrong passwords in a row lock the account for 5 minutes. A password given by an administrator must be changed at the first login. |
| L5 | One account may be logged in on several machines at the same time. |
| L6 | The log is kept forever. |
| L7 | Review the permission list: add what is missing, remove what is unused; the spec author designs it (section 3, design 3). |
| L8 | Add access monitoring (IP or machine name on the LAN); place and design chosen by the spec author (T3). |
| L9 | Extra features Đ1 to Đ8 of section 4 are in scope. Đ9 (e-mail or Zalo on incidents) is not. |
| L10 | Who logged in from which machine is for administrators only: the view Truy cập, login events and machine details (IP, machine name, browser) are shown only to holders of `accountManage`. Other users with "Xem nhật ký" see the rest of the log. |
| L11 | "Đặt lịch gửi báo cáo" is granted to administrators only by default (confirms T20). |
| L12 | Lan approved the spec on 2026-12-14; remaining details are decided by the spec author. |

### Made by the spec author (technical; report them, do not ask)

| # | Decision | Reason |
|---|---|---|
| T1 | Remove the old AI assistant completely: client pages, client library, the stub server module, both permissions, their tests. | Nothing is reusable for a popup bot whose core must live on the server; the code stays in git history |
| T2 | The app writes backups itself through `pg`: per table `SELECT jsonb_agg(to_jsonb(t))::text`, one gzip file `.kpibak` with a header (design 8). Restore loads with `jsonb_populate_recordset` inside one transaction, using only DELETE and INSERT (no TRUNCATE, no `setval`). No `pg_dump`. | F20; works wherever PostgreSQL is installed; PostgreSQL converts every column type both ways, numbers never pass through JavaScript numbers |
| T3 | Access monitoring is the view `access` (sessions, machines, login history); it also shows in the account panel and in the log. | Three different questions need three tables |
| T4 | Restore has three safety layers: a "Trước khi khôi phục" backup is written first (no backup, no restore); the restore is one transaction; "Hoàn tác khôi phục" loads that backup again. Against mistakes: a before/after row comparison, typing `KHOI PHUC`, the actor's own password, only files with a valid header and checksum. Writes are refused while a restore runs. | L3 |
| T5 | A restore never overwrites `_migrations`, `_cutover_backfill_checkpoint`, `auth_sessions`, `system_events`, `access_machines`, `access_daily`, nor the backup settings document. | The restoring user stays logged in; the trace of the restore survives the restore |
| T6 | Only a backup with the same schema version as the running system can be restored in the app. After a schema upgrade the server writes a fresh backup at start. | Loading old rows into changed tables fails silently |
| T7 | Sessions: a login no longer deletes the user's other sessions; a session lives 7 days as today; locking, deleting or resetting the password of an account ends all its sessions; an administrator can end one session. | L5 |
| T8 | The log is a merge of existing event tables plus `system_events`, read at request time (design 6). No double writing, no copy of old data. The browser-side log (`pushAuditLog`, `audit_logs_v1`) is removed. | F3 |
| T9 | `accountManage` keeps implying every edit permission, and its label says so. | Whoever holds it can grant himself anything |
| T10 | Roles are a job title plus a permission template. Every hidden role power of F16 becomes a permission check (design 3.3). One exception stays: the default visibility of sensitive list columns (a display default, not an access rule). On the day of deployment nobody gains or loses a power: migration 028 clears the stored values of the keys whose meaning changes, so those keys follow the role template (design 3.2). | Lan's principle from QĐ-02: the permission is the only mechanism |
| T11 | View-as is a real server session of the target account marked `view_as_by`, carried by a second cookie, and every non-GET request is refused while it is active (design 4.6). | Full fidelity with one choke point; cannot write by construction |
| T12 | A machine is blocked by IP in a global guard. The own machine, the loopback address and, while the client address is not forwarded (F19), every machine cannot be blocked. | Avoid locking the administrator out |
| T13 | The client address is taken from `X-Forwarded-For` only when the direct peer is loopback or listed in `KPI_TRUSTED_PROXIES`; otherwise from the socket. The Vite proxy gets `xfwd: true`. | F19 without letting a LAN client forge its address |
| T14 | New server code lives in one module `admin` (`/api/v4/admin`, PostgreSQL only; SQLite mode answers 501). The dead server modules `ai`, `data-health`, `duplicate-policy` and the SQLite-only `backup` are deleted. The server `alerts` module stays untouched; its two notification routes lose their last client in task E2, where a follow-up bead is opened. | F1, F5, F8; `alerts` has other routes outside this spec |
| T15 | The bell keeps its three working inboxes (point slips, sync, unknown type codes) and their endpoints, drops `alerts/notifications` and its stream, and adds one admin inbox. Merging the three inboxes into one endpoint is not done. | It would rewrite three modules that work; not worth the risk |
| T16 | "Must change password" is enforced by the client (a dialog that cannot be dismissed). | A server gate would cost a query on every request |
| T17 | New `AuthStore` methods are optional members (`?`). | Dozens of test doubles implement the six existing methods |
| T18 | Tasks A0 to F2 are run by the executing model. Tasks G1 to G3 (acceptance) are run by a stronger model when Lan asks. | cost pattern of `kpi-feature-pipeline` section 9 |
| T19 | One local commit per verified task, as in the earlier specs (for example `kpi-adjustments-upgrade`, rule 1 of its tasks); Lan starts the run by handing over `handoff-prompt.md`. Never push. | AGENTS.md section 0 |
| T20 | Managing report schedules gets its own permission `reportsSchedule` (admin template only) on the server and in the report page. | Today the page shows schedules to the admin role only while the server accepts `reportsExport`, which every staff account has; one explicit key removes the role check without showing schedules to all staff |

## 3. Permissions after this spec (17 keys)

| Key | Label (Vietnamese, exact) | Change |
|---|---|---|
| `importUpload` | Tải file Excel tờ khai | relabel |
| `importEdit` | Sửa và gán tờ khai | relabel |
| `syncManage` | Đồng bộ ECUS | relabel |
| `alertsManage` | Rà soát tờ khai và xử lý cảnh báo | relabel |
| `mstEdit` | Sửa gán MST và đại lý | relabel |
| `teamsEdit` | Sửa tổ đội | relabel |
| `rulesEdit` | Sửa quy tắc KPI | relabel |
| `adjustSubmit` | Gửi phiếu điểm | relabel |
| `adjustApprove` | Duyệt phiếu điểm | relabel |
| `adjustOverridePoints` | Ghi đè điểm chuẩn | relabel |
| `reportsExport` | Xuất báo cáo | relabel |
| `reportsSchedule` | Đặt lịch gửi báo cáo | **new** (T20) |
| `dataHealthView` | Xem tình trạng hệ thống | new meaning |
| `auditView` | Xem nhật ký | relabel |
| `dataOverride` | Thao tác dữ liệu nâng cao | **new** |
| `dataHealthManage` | Sao lưu và khôi phục dữ liệu | new meaning |
| `accountManage` | Quản lý tài khoản và phân quyền | relabel |

Removed: `aiAssistUse`, `aiAssistManage`, and the phantom `notificationView`.

## 4. Requirements

### R1. One page "Quản trị"
1.1 The rail has one entry "Quản trị" in place of Sức khoẻ dữ liệu, Tài khoản, Nhật ký, Lịch sử xuất
    and Trợ lý AI. It is shown only to a user who may open at least one view.
1.2 Views and who may open them: `status` (`dataHealthView`, `dataHealthManage` or
    `accountManage`), `log` (`auditView` or `accountManage`), `access` and `accounts`
    (`accountManage`, L10), `backup` (`dataHealthManage` or `accountManage`). A user sees only the
    tabs of the views he may open.
1.3 The view, the filters, the open account and the page of the log are query params; a copied
    link reopens the same state.
1.4 Old links (`tab=health`, `accounts`, `audit`, `export-audit`) open the matching view;
    `tab=ai` opens Báo cáo KPI.
1.5 A link to a gated tab opened on a cold load lands on that tab once the session is known (F9).
1.6 Each view shows its first content after exactly one API request, and no request of the page
    answers 4xx or 5xx.

### R2. Tình trạng hệ thống
2.1 One sentence says whether the system is fine; incidents are counted separately from todos.
2.2 "Việc cần xử lý" lists every rule of design 5.2 that has a count above zero; a row has a
    button that opens the fixing page with the filter applied, only when the viewer may act.
2.3 The view shows the ECUS sync state, the last five imports, the database state, the response
    time of the server over the last hour, whether guests may read without login, and the six
    latest log lines.
2.4 A nightly data check (design 5.4) adds its findings to "Việc cần xử lý".

### R3. Nhật ký
3.1 One table merges every log source of design 6.2, newest first, 50 rows per page.
3.2 Filters: text, area, person, period. A row opens a detail panel with before and after values
    and a link to the object.
3.3 Logins, failed logins, account and permission changes, password resets, backups, restores,
    machine blocks and view-as sessions are recorded by the server and appear in the log.
    Login events, machine events and machine details are shown only to holders of
    `accountManage` (L10).
3.4 The filtered rows can be downloaded as CSV. Nobody can edit or delete log rows; they are
    kept forever.

### R4. Truy cập
4.1 "Đang đăng nhập" lists the open sessions with user, machine, browser, login time and last
    activity; a user with `accountManage` can end a session that is not his own current one.
4.2 "Máy đã truy cập" lists machines (label, network name, IP), including machines of guests,
    with first seen, last seen and hits today; a machine first seen in the last 24 hours is
    marked "Máy lạ".
4.3 "Lịch sử đăng nhập" lists logins, failed logins, lockouts and logouts with machine and browser.
4.4 A user with `accountManage` can name a machine and block or unblock it (T12). A blocked
    machine gets one sentence instead of the app, logged in or not.
4.5 When the server does not receive real client addresses the view says so (design 7.5).
4.6 Only holders of `accountManage` can open the view or read its endpoints (L10).

### R5. Tài khoản
5.1 The table comes first; creating an account happens in a dialog.
5.2 An account shows role, linked staff member, number of permissions and how it differs from
    its role template, last login and state (Đang dùng, Bị khóa, Đã xóa).
5.3 A panel per account: role, linked staff, permission checkboxes grouped by area, open
    sessions, recent activity; actions: reset password, lock or unlock, delete, restore, view-as.
5.4 "Theo quyền" lists each permission with the accounts that hold it.
5.5 A password is never typed by the administrator: the server generates a temporary password,
    shown once; the user must change it at the first login (L4).
5.6 Guards: the last active account holding `accountManage` cannot be locked, deleted or lose
    that permission; nobody can lock or delete his own account.
5.7 Staff of Tổ đội without an account are counted and can get an account in one dialog (Đ1).

### R6. Sao lưu
6.1 A backup runs every day at the configured time and on demand; old automatic backups are
    pruned to the configured number.
6.2 A backup can be downloaded, and a downloaded file can be uploaded for restore.
6.3 Restore follows T4, T5 and T6; after a restore one click undoes it.
6.4 A failed or stale backup is an incident on the status view and in the bell.

### R7. Login and sessions
7.1 Login is a form: Enter submits, labels are bound, `autocomplete` is set, the password can be
    shown, errors appear next to the form.
7.2 L4 lockout and forced password change work as in design 4.
7.3 L5: logging in on a second machine keeps the first machine logged in.
7.4 After login the user is back on the page he asked for.

### R8. Bell, Ctrl K and the rest of the shell
8.1 The bell is titled "Việc cần bạn xử lý", sends no request to `alerts/notifications` or its
    stream, repeats no request on a tab switch, and shows admin incidents to users who may open
    the status view.
8.2 Ctrl K finds declarations by number, companies by tax code or name, staff by name and
    (with `accountManage`) accounts, limited to what the user may read; stale commands are gone.
8.3 Login, change password, theme switch, page skeleton, error boundary, toasts, empty and error
    states use `--ds-*` tokens only and follow the UI skill.

### R9. Permissions and roles
9.1 The permission keys are exactly the 17 of section 3.
9.2 No server or client rule depends on the role, except the display default named in T10 and
    the role template applied when an account is created or reset to its role. `accountManage`
    can be granted to and removed from an account of any role.
9.4 Applying this spec changes no account's effective powers (T10); the acceptance compares the
    effective permissions of every account before and after migration 028.
9.3 Every rule of design 3.3 is enforced on the server and mirrored in the client.

### R10. Extra features (L9)
Đ1 staff without account (R5.7). Đ2 warnings for accounts linked to staff who left and accounts
unused for 90 days. Đ3 warning when an account logs in from a machine it never used. Đ4 server
response time. Đ5 guest access state. Đ6 nightly data check. Đ7 view-as (design 4.6): the
administrator sees exactly what the account sees, cannot save anything, and leaves with one
click. Đ8 block a machine (R4.4).

### R11. Removed
11.1 No file, route, chunk, permission or test of the old AI assistant remains.
11.2 `DataHealthDashboard`, `AccountManager`, `AuditLog`, `ExportAuditReport`, their folders and
     the server modules `ai`, `data-health`, `duplicate-policy`, `backup` are deleted.
11.3 `pushAuditLog`, `getAuditLogs`, `clearAuditLogs` and the key `audit_logs_v1` are gone from `src/`.

### R12. Performance (measured by task A0 before and task F1 after)
12.1 JavaScript preloaded by `dist/index.html` is at least 30% smaller than the A0 baseline.
12.2 The chunks of the admin page (all five views) total at most 110 KB (A0 baseline about 218 KB).
12.3 `GET /api/v4/admin/overview` answers in under 300 ms at the 95th percentile of 20 calls on
     the test stack.
12.4 On the log view the first table row starts within 220px of the top of the content area at
     1440x900.

### R13. Nothing regresses
13.1 `pnpm lint` 0 errors; `pnpm run typecheck:frontend` and `typecheck:server-v4` clean;
     `pnpm test:safe:all` passes at the checkpoints of tasks A5, B6, C3, D6 and F2.
13.2 Guests: `node .cutover/accept-public-viewer-api.mjs` prints `0 FAIL`; a guest sees no rail
     entry "Quản trị" and no bell.
13.3 No migration file that exists today is edited.
