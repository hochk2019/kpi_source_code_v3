# Tasks: admin area upgrade ("Quản trị") and shell leftovers

> Written 2026-12-14 from Lan's decisions L1 to L12. Lan approved the spec and mockup version 3
> on 2026-12-14. Epic bead: `cng-gtdy` (see
> `progress.md`). Not started. Prompt for the executing model:
> `handoff-prompt.md`. This spec replaces tasks 3.7 and 3.8 of `.kiro/specs/ui-refresh-2026`;
> tick both there when G3 is done.
> Tasks A0 to F2 are run by the executing model in one go. Tasks G1 to G3 are run by a stronger
> model when Lan asks for the acceptance (decision T18).

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`requirements.md`, `design.md`, `progress.md`, then the task. For tasks of groups D and E also
read `.devin/skills/kpi-ui-craft/SKILL.md` and open `mockup.html` in a browser and click through
it (every tab, the bell, Ctrl K, an account row, a log row, "Khôi phục…", the role switch).

## Rules for every task

1. One task = one bead = one local commit. Follow the order at the end. Finish a task completely
   (rule 6) before the next one.
2. Before editing an existing function: list its callers and the tests that call or mock it
   (`pnpm codegraph:sync`, then `pnpm exec codegraph callers <symbol>`; cross-check with
   `git grep -n`). A changed signature changes every caller and every mock in the same task.
3. Test first. Each row of a test table is one red-then-green cycle: write the test, see it fail
   for the right reason, then write the code. Expected values come from the tables of this file
   and of `design.md`, never from the code under test.
4. Never: push; `--no-verify`; `--amend` after a failed hook; `git stash`, `git worktree`,
   `git reset --hard`, `git clean`; edit an existing file under `server-v4/src/migration/files/`
   (this spec adds exactly one new file, `028_admin_area.ts`, in task A4); touch
   `data/storage.sqlite`, production, the real ECUS database or the Docker stack `congno-*`;
   trigger an ECUS sync on the test stack (it talks to the real ECUS); add a dependency; skip or
   delete a test to get green (the only exceptions: tests of files this spec deletes, and tests
   that pin a rule this spec changes on purpose, which are rewritten); print secrets, session
   tokens, password hashes or temporary passwords.
5. Stop and ask Lan (in Vietnamese, 2-3 options, a recommendation) only when: a "Stop if" is hit;
   a file or symbol named in the task does not exist; the real code contradicts `design.md`; a
   test outside the task fails and the cause is not your change and is not small; three fix
   attempts on one problem have failed; a visible product choice is not covered by the spec.
   Everything else: decide, note it in `progress.md`, continue.
6. A task is finished only when: steps done; its tests green; every "Verify" command run now and
   its last lines pasted into `progress.md`; the task ticked here; the bead closed (create it
   first: `bd create "admin <task id> <short title>" -t task -p 2 --parent cng-gtdy`, no
   parentheses in titles); `task.md` updated (5 lines Done / Verify / Risk / Decision / Next);
   `docs/open-backlog.md` reconciled; `pnpm bd:check` OK; then the commit of rule 1.
7. Commit: stage only the files of the task with `git add -- <paths>`; never `git add -A`; never
   stage `.gitignore`, `data/storage.sqlite`, `.devin/config.local.json`, `.tmp/`, `.cutover/`.
   Message in the style of `git log --oneline -8`, saying why; write it to a file and use
   `git commit -F <file>`. The pre-commit hook runs the server tests and takes minutes: wait.
8. Heavy runs (AGENTS.md section 3): one at a time; full suites only through `pnpm test:safe:all`;
   builds only through `pnpm run build:safe`. Single test files:
   `pnpm exec vitest run <file> --maxWorkers=2` (frontend and domain) and the same with
   `--environment node` (files under `tests/server-v4/`).
9. Test stack (AGENTS.md section 8): API port 5001, UI port 4180, PostgreSQL on host port
   **25433** (read it from `.env.cutover.local`, never hard-code). The API runs
   `dist/server-v4`: after a server change run `pnpm run build:server-v4`, then restart
   `pwsh -NoProfile -File .cutover/start-api.ps1` in the background (the running process keeps
   the old build in memory). UI for a browser check: `pwsh -NoProfile -File .cutover/run-ui.ps1`.
   Stop the servers you started when the run ends, unless Lan is using them.
10. Shell: commands that need `node` or `pnpm` run in PowerShell (WSL has no node). In WSL bash,
    text between backticks and `$(...)` is executed even inside single quotes or a quoted
    heredoc, and `$name` in one-line loops gets lost: write and edit files that contain
    backticks, `$(` or `$name` with the file tools; put longer shell logic in a script file
    written with the file tools.
11. Vietnamese text: files are UTF-8 without BOM, LF line ends for new files; read the file again
    after editing. Every sentence a user sees comes from `design.md` (section 10 and the message
    tables); do not reword it.
12. No source file of this spec over 400 lines; no route file over 300 lines; no function over
    60 lines.
13. Server tests use fakes like the existing ones (a fake pool `{ query: vi.fn() }`, a fake auth
    store, `supertest`); read a neighbouring test file first and copy its helpers' style. Do not
    connect to a real database from vitest.

Anything written to the test stack carries a name that starts with `ACCEPT` (accounts:
username `accept-…`). Delete what you create; print row counts before and after. Keep the demo
rows "LIST COMMIT 14.2".

---

## Group A. Foundations

- [x] **A0 Baseline numbers** (R12). Difficulty LOW.
  - Files: `.cutover/measure-admin.mjs` (new; the folder is gitignored), `progress.md`.
  - Steps: 1. `pnpm run build:safe`. 2. Write the script, dist mode only (design 12: read
    `dist/index.html` and `dist/assets`, print `preloadJsKB`, `preloadCssKB`, `adminChunksKB`,
    and the size of every `vendor-*` chunk). 3. Run it and paste the output into `progress.md`
    under "A0 baseline". 4. Copy the request counts of finding F14 next to it.
  - Not allowed: changing product code.
  - Done when: `progress.md` holds the four numbers with the date.
  - Verify: `node .cutover/measure-admin.mjs`.

- [x] **A1 Remove the old AI assistant** (T1, R11.1). Difficulty MEDIUM.
  - Delete: `src/components/AiAssistant.tsx`, `src/components/ai-assistant/`, `src/lib/aiClient.js`,
    `server-v4/src/modules/ai/`, `tests/aiAssistant.*`, `tests/useAiAssistantConfig.test.jsx`,
    `tests/useAiAssistantInsightWorkspace.test.jsx`, `tests/useAiConversation.test.jsx`,
    `tests/server-v4/aiRoutes.test.js`.
  - Edit (remove every AI reference; list them first with
    `git grep -n -i "aiassist\|ai-assistant\|aiClient\|API_V4_ROUTES.ai\|buildAiRouter\|aiModule\|canUseAi" -- src server-v4/src tests packages`):
    `src/components/KPICalculator.tsx`, `src/lib/appShellNavigation.ts` (tab `ai`, `canUseAi`;
    add alias `ai → reports`), `src/hooks/useKpiPermissions.js`, `src/lib/apiRoutes.js`,
    `src/build/chunkStrategy.js`, `src/lib/contractGapDetector.js`,
    `server-v4/src/app/module-catalog.ts`, `server-v4/src/app/build-v4-app.ts`,
    `server-v4/src/app/runtimeRouteCoverage.ts`, and the tests that pin the tab or the module
    (`tests/apiRoutes.test.js`, `tests/appShellNavigation.test.js`, `tests/commandCenter.test.jsx`,
    `tests/kpiCalculator.lazyTabs.test.jsx`, `tests/useCommandCenterState.test.jsx`,
    `tests/useKpiPermissions.test.jsx`, `tests/server-v4/moduleCatalog.test.js`).
  - Not allowed: touching the permission keys `aiAssistUse` / `aiAssistManage` (task A2).
  - Tests: `?tab=ai` resolves to `reports` for an admin and for a guest;
    `GET /api/v4/ai/profile` answers 404; the rail of an admin has no "Trợ lý AI".
  - Done when: the grep above prints only lines of `packages/domain/src/accountRoles.*`,
    `src/types/index.ts`, `src/auth/localAuth.js`, `src/App.tsx`,
    `src/components/account-manager/accountManagerPermissions.js` and `tests/accountRoles.test.js`.
  - Verify: the grep; the touched test files; `pnpm lint`; `pnpm run typecheck:frontend`;
    `pnpm run typecheck:server-v4`.

- [x] **A2 Permission keys, templates and labels** (R9.1; design 3.1, 3.2). Difficulty MEDIUM.
  - Files: `packages/domain/src/accountRoles.js`, `accountRoles.d.ts`, `src/types/index.ts`,
    `src/auth/localAuth.js`, `src/App.tsx` (guest default), `src/hooks/useKpiPermissions.js`,
    `src/components/admin/adminPermissions.js` (new: `PERMISSION_GROUPS`, `PERMISSION_DETAILS`
    with `{ label, description, category }` exactly as design 3.1),
    `src/components/account-manager/accountManagerPermissions.js` (re-export from the new file so
    the old page keeps working until D6), `tests/accountRoles.test.js`,
    `tests/adminPermissions.test.js` (new).
  - Steps: design 3.2 including P0 (`mergePermissions`). `useKpiPermissions`: drop `canUseAi`; add
    `canDataOverride` and `canScheduleReports`. List every reader of `accountManage` that assumes
    "admin role" on the client (`git grep -n "isAdminRole\|accountManage" -- src`) and note them
    in `progress.md` for task A3. Do not rebuild or restart the test-stack API before task A4 has
    applied migration 028 (stored overrides would otherwise take effect without the clean-up).
  - Tests:

    | Input | Expected |
    |---|---|
    | `ACCOUNT_PERMISSION_KEYS` | exactly the 17 keys of design 3.1, in that order |
    | `getPermissionTemplate('admin')` | all 17 true |
    | `getPermissionTemplate('manager')` | 13 true; false: `accountManage`, `dataOverride`, `dataHealthManage`, `reportsSchedule` |
    | `getPermissionTemplate('lead')` | 9 true: `importEdit`, `mstEdit`, `teamsEdit`, `reportsExport`, `alertsManage`, `auditView`, `adjustSubmit`, `adjustApprove`, `dataHealthView` |
    | `getPermissionTemplate('staff')` | 2 true: `reportsExport`, `adjustSubmit` |
    | `mergePermissions('staff', { accountManage: true }).accountManage` | `true` |
    | `mergePermissions('admin', { accountManage: false }).accountManage` | `false` |
    | `mergePermissions('admin', {}).accountManage` | `true` |
    | `mergePermissions('staff', { aiAssistUse: true, dataOverride: true })` | has `dataOverride: true`, has no key `aiAssistUse` |
    | `PERMISSION_DETAILS.importEdit.label` | `Sửa và gán tờ khai` |
    | every key of `ACCOUNT_PERMISSION_KEYS` | has a label, a description and a category in `PERMISSION_DETAILS`; no label contains `Import Data` |

  - Not allowed: changing any other template value.
  - Verify: the two test files; `git grep -n "aiAssist" -- src server-v4/src packages tests`
    prints nothing; lint; both typechecks.

- [x] **A3 Permission rules P1 to P8 and guards** (R9.2, R9.3; design 3.3, 3.4). Difficulty HIGH.
  - Files: the files named in design 3.3 (P1 to P8; P0 was task A2, P9 is task E2), `server-v4/src/modules/auth/authService.ts`
    (guards G1, G3; G2 for delete), and the tests that pin the old rules.
  - Steps: for each of P1 to P8: find the pinning tests, rewrite them to the new rule (red),
    change the rule (green). Then G1 (count of holders replaces `countAdmins`), G2 for delete, G3.
  - Tests:

    | Case | Expected |
    |---|---|
    | role `staff`, `accountManage: true` → `GET /api/v4/auth/accounts` | 200 |
    | role `admin`, `accountManage: false` → same | 403, message of P1 |
    | role `manager`, `teamsEdit` + `dataOverride` → team command `changePeriodStart` | passes the permission check |
    | role `admin`, `teamsEdit` only (no `dataOverride`, no `accountManage`) → same | 403 `admin_required`, message of P2 |
    | hard delete with `importEdit` + `dataOverride` | allowed |
    | hard delete with `importEdit` only | 403 as today |
    | bulk patch of 2 keys, one reviewed, actor `importEdit` + `dataOverride` | both changed |
    | same, actor `importEdit` only | `changed 1`, `skippedReviewed 1` |
    | delete the only holder | 409 `last_admin`, sentence of G1 |
    | remove `accountManage` from the only holder (permission edit, and role change to `staff`) | 409 `last_admin` |
    | same with a second holder present | 200 |
    | delete own account | 409 `self_forbidden`, sentence of G2 |
    | role change `staff → manager` | permissions equal the manager template |
    | `ReportViewer` with a logged-in `staff` holding `reportsSchedule` | the view "Lịch gửi báo cáo" is offered |
    | `ReportViewer` with a logged-in `manager` holding `reportsExport` only | not offered |
    | `POST /api/v4/reporting/schedules` with `reportsExport` only | 403, `Bạn không có quyền quản lý lịch báo cáo.` |
    | same with `reportsSchedule` | passes the permission check |
    | `ReportViewer` as guest | not offered |
    | `resolveImportWorkspaceAccess` with `dataOverride` only | `canHardDelete` true |

  - Not allowed: touching P10; changing what `accountManage` implies (T9).
  - Stop if: a P rule's file no longer contains the role or `accountManage` check described.
  - Verify: the touched test files; `git grep -n "isAdminRole(" -- server-v4/src/modules src`
    prints only lines of `authShared.ts`, `uiPreferencesService.ts` and `sharedSyncStorage.ts`
    (plus imports); lint; both typechecks.

- [x] **A4 Migration 028, system events, client network identity** (design 4.1, 6.1, 7.1, 7.2). Difficulty MEDIUM.
  - Files: `server-v4/src/migration/files/028_admin_area.ts` (new), `migration/files/index.ts`,
    `tests/server-v4/migrationFiles.test.ts`, `server-v4/src/modules/admin/systemEvents.ts` (new),
    `server-v4/src/http/clientNetwork.ts` (new), `server-v4/src/modules/reporting/reportingRuntime.ts`
    (use `readClientNetwork`), `vite.config.js` (`xfwd: true`),
    `tests/server-v4/adminSystemEvents.test.js`, `tests/server-v4/clientNetwork.test.js` (new).
  - Steps: read `027_hq_office_ck_short_names.ts` and `index.ts` for the migration pattern. The
    `up` holds every statement of design 4.1, 6.1 and 7.2, all idempotent; `down` drops the three
    tables and the nine columns.
  - Tests:

    | Input | Expected |
    |---|---|
    | migration list | ends with 028; `up` contains `CREATE TABLE IF NOT EXISTS system_events`, `access_machines`, `access_daily` nine `ADD COLUMN IF NOT EXISTS` and the `UPDATE auth_accounts` of design 3.2 |
    | `normalizeIp('::ffff:192.168.1.15')` | `192.168.1.15` |
    | `normalizeIp('::1')` | `127.0.0.1` |
    | peer `127.0.0.1`, `X-Forwarded-For: 192.168.1.15, 10.0.0.1` | ip `192.168.1.15` |
    | peer `192.168.1.99`, `X-Forwarded-For: 1.2.3.4` | ip `192.168.1.99` |
    | peer `192.168.1.2`, env `KPI_TRUSTED_PROXIES=192.168.1.2`, `X-Forwarded-For: 192.168.1.40` | ip `192.168.1.40` |
    | UA `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36` | `Chrome trên Windows` |
    | same UA ending ` Edg/131.0.0.0` | `Edge trên Windows` |
    | UA `Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36` | `Chrome trên Android` |
    | UA `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15` | `Safari trên macOS` |
    | UA `` | `Không rõ` |
    | `record()` when the pool rejects | resolves, does not throw, one `console.error` |
    | `record({ area: 'auth', action: 'login.ok', actor: 'lan.dt', summary: 'Đăng nhập', ip, userAgent })` | one INSERT with those values; the SQL text holds no password or token column |

  - Then, on the test stack: print for every account `username`, role and the list of true
    permissions computed with the code of HEAD~ of task A2 (`git show <commit>:packages/domain/src/accountRoles.js`
    saved to `.tmp/`), apply the migration with the repo's runner (`.cutover/run-migration.mjs`;
    read it first), paste `actualVersion 28`, then print the same list with the new code. The two
    lists must be equal except for: the removed AI keys; and `dataOverride`, `reportsSchedule`
    and `dataHealthManage`, which after the migration are true exactly for the accounts that had
    `accountManage` (R9.4; on 2026-12-14 every active account stored a full map of the 17 old
    keys). Any other difference: stop.
  - Not allowed: editing migration 003 or any other existing migration.
  - Verify: the three test files; `tests/server-v4/reporting*` files that cover the export audit;
    lint:server-v4; typecheck:server-v4.

- [x] **A5 Accounts, sessions, lockout, temporary passwords** (R5.5, R5.6, R7.2, R7.3; design 4.2 to 4.5). Difficulty HIGH.
  - Files: `server-v4/src/modules/auth/` (`authStore.ts`, `authTypes.ts`, `postgresAuthStore.ts`,
    `authService.ts`, `AuthController.ts`, `authRoutes.ts`, `authShared.ts`),
    `server-v4/src/app/build-v4-app.ts` (pass `{ events, readNetwork }` to `buildAuthRouter`),
    tests under `tests/server-v4/` for auth (read the existing ones first; new
    `tests/server-v4/authLogin.test.js`, `authAccountsAdmin.test.js`).
  - Steps: design 4.2 (store, optional members), 4.3 (login table), 4.4, 4.5; events of 6.1 for
    every auth and account action; lock guard of G1 and G2.
  - Tests (fake store that implements the new optional members):

    | Case | Expected |
    |---|---|
    | unknown username | 401 `invalid_credentials`, `Sai tên đăng nhập hoặc mật khẩu.` |
    | 1st wrong password | 401, `Sai tên đăng nhập hoặc mật khẩu. Còn 9 lần thử, sau đó tài khoản tạm khóa 5 phút.` |
    | 9th wrong password | 401, `… Còn 1 lần thử, …` |
    | 10th wrong password | 429 `login_locked`, `Tài khoản tạm khóa vì nhập sai mật khẩu 10 lần. Thử lại sau 5 phút.`; event `login.locked` |
    | correct password 2 minutes later | 429 `login_locked`, `… Thử lại sau 3 phút.` |
    | correct password 5 minutes 1 second later | 200; failed count 0 |
    | 3 wrong, then correct, then 1 wrong | the last message says `Còn 9 lần thử` |
    | account `locked` | 403 `account_locked`, `Tài khoản đã bị khóa. Liên hệ quản trị viên.` |
    | login twice with the same account | two different tokens, both valid afterwards |
    | `POST /auth/accounts` without `password` | 201; `temporaryPassword` matches `^Kpi-[a-km-zA-HJ-NP-Z2-9]{4}-[a-km-zA-HJ-NP-Z2-9]{4}$`; `mustChangePassword` true on the next login |
    | `POST /auth/accounts` with `password` | no `temporaryPassword` in the answer |
    | `POST /auth/accounts/:u/password` without body password | `temporaryPassword` returned; the account's sessions are gone |
    | `POST /auth/password/change` | next `GET /auth/session` has `mustChangePassword: false` |
    | `PATCH … { status: 'locked' }` | sessions of the account gone; event `locked` |
    | lock the only holder | 409 `last_admin` |
    | lock own account | 409 `self_forbidden` |
    | `PATCH … { status: 'active' }` on a locked account | 200; the account can log in again |
    | `PATCH … { role: 'lead' }` on a locked account | 200, still locked |
    | `PATCH` or password reset on a deleted account | 404 |
    | login when the store has no `recordLoginFailure` | wrong password answers 401 `Sai tên đăng nhập hoặc mật khẩu.` every time, no lockout |
    | `POST /auth/accounts/:u/restore` on a deleted account | 200, status `active`; on an active account 404 |
    | every event row written in these tests | no field holds the password, the hash, the token or the temporary password |

  - Not allowed: making the new store members required; changing `SESSION_TTL_MS`; changing the
    response envelope; removing `GET /auth/accounts`.
  - Stop if: `saveAccounts` would reset the new columns and you cannot avoid it without a schema
    change beyond design 4.1.
  - **Checkpoint**: `pnpm test:safe:all`; paste the summary line.
  - Verify: the auth test files; `node .cutover/accept-public-viewer-api.mjs` (after rebuild and
    restart of the API) prints `0 FAIL`; lint:server-v4; typecheck:server-v4.

## Group B. Server module `admin`

- [x] **B1 Module skeleton and account endpoints** (design 9). Difficulty MEDIUM.
  - Files: `server-v4/src/modules/admin/admin.module.ts`, `adminRoutes.ts`, `adminAccountsRoutes.ts`,
    `adminHttp.ts` (error helper, permission helpers `requireView(view)`, `requireAccountManage`),
    `adminAccess.ts` (server copy of `resolveAdminViews`, same table as design 2.1),
    `server-v4/src/app/module-catalog.ts`, `build-v4-app.ts`, `runtimeRouteCoverage.ts`,
    `tests/server-v4/adminModule.test.js`, `adminAccountsRoutes.test.js`, `moduleCatalog.test.js`.
  - Steps: design 9. Routes of this task: `GET /api/v4/admin/accounts`,
    `GET /api/v4/admin/accounts/:username` (`recentActivity` is `[]` until B2 wires it).
  - Tests:

    | Case | Expected |
    |---|---|
    | no pool | every admin route 501 `postgres_only` with the sentence of design 9 |
    | guest | 401 |
    | logged in without `accountManage` → `GET /admin/accounts` | 403 |
    | holder | accounts of every status; an account with role `staff` and permissions = staff template + `importEdit` has `extra: ['importEdit']`, `missing: []`, `permissionCount` = template count + 1 |
    | staff member in a team without account | listed in `staffWithoutAccount` |
    | any account object in the answer | has no `passwordHash` |
    | `resolveAdminViews({ auditView: true })` | `['log']` |
    | `resolveAdminViews({ accountManage: true })` | `['status', 'log', 'access', 'accounts', 'backup']` |
    | `resolveAdminViews({ dataHealthView: true })` | `['status']` |
    | `resolveAdminViews({ dataHealthManage: true })` | `['status', 'backup']` |
    | `resolveAdminViews({ accountManage: 'true' })` | `[]` |

  - Not allowed: deleting the old modules `data-health`, `duplicate-policy`, `backup` (task D6).
  - Verify: the test files; lint:server-v4; typecheck:server-v4.

- [ ] **B2 Log sources, merge, routes** (R3; design 6.2, 6.3). Difficulty HIGH.
  - Files: `server-v4/src/modules/admin/logSources/` (`declSource.ts`, `mstSource.ts`,
    `agencySource.ts`, `teamSource.ts`, `ruleSource.ts`, `slipSource.ts`, `jobSource.ts`,
    `exportSource.ts`, `sysSource.ts`, `index.ts`), `logMerge.ts`, `logDetail.ts`, `logCsv.ts`,
    `adminLogRoutes.ts`, tests `tests/server-v4/adminLogMerge.test.js`, `adminLogSources.test.js`,
    `adminLogRoutes.test.js`.
  - Steps: 1. `mergeLogPages` and the cursor (pure). 2. One source at a time: read the writer
    named in design 6.2, write the mapper test with a row shaped like the writer's, then the
    source. 3. Routes `log`, `log/detail`, `log/export`. 4. Wire `recentActivity` of B1.
  - Tests:

    | Input | Expected |
    |---|---|
    | merge of `[a 10:00, c 08:00]` and `[b 09:00]`, limit 2 | `[a, b]` |
    | two items with the same `at` | the higher `id` string first |
    | `decl` row `manual_patch`, payload `{ key: '10883473161_', changes: [...] }` | summary `Sửa tay tờ khai 10883473161`; subject label `Tờ khai 10883473161`, href `?tab=import&importTab=list&range=all&q=10883473161` |
    | `decl` row `delete.hard`, payload `{ so_tk: '99900000001' }` | summary `Xóa vĩnh viễn tờ khai 99900000001`; subject href null |
    | `mst` row `create`, payload `{ field: 'origin', to: 'import:ecus', mst: '0107773186' }` | `Tự thêm MST 0107773186 từ dữ liệu nhập` |
    | `mst` row `update`, payload `{ field: 'person_import', mst: '0700828007', from: '', to: 'Nguyễn Vũ Phương Huyền' }` | summary `Đổi người phụ trách nhập của MST 0700828007`; detail change `{ label: 'Người phụ trách nhập', before: '', after: 'Nguyễn Vũ Phương Huyền' }` |
    | `team` row `member_moved`, payload `{ name: 'Nguyễn Thị Hằng', fromTeam: 'Tổ 1', toTeam: 'Tổ 2' }` | `Chuyển Nguyễn Thị Hằng từ Tổ 1 sang Tổ 2` |
    | `rule` row `save`, name `Rule v2`, version 80 | `Lưu bộ quy tắc Rule v2, phiên bản 80` |
    | `slip` history element `status.approved`, staff `Ngô Thùy Hương` | `Duyệt phiếu điểm của Ngô Thùy Hương`; id `slip:<adjustment id>:<history id>` |
    | `job` row, source `file`, completed, `file_name` `tk-12.xlsx`, result `{ imported: 42, updated: 6 }` | `Nhập file tk-12.xlsx: thêm 42, cập nhật 6` |
    | `job` row, source `ecus`, failed | `Đồng bộ ECUS lỗi` |
    | `export` entry with `filename` `bao-cao.xlsx`, `shortSignature` `5EC36BB9D7F37226` | summary `Xuất Excel bao-cao.xlsx`; detail fact `{ label: 'Mã xác thực file', value: '5EC36BB9D7F37226' }` |
    | actor `ecus-bridge-service` | `actorName` `Hệ thống` |
    | `GET /admin/log?area=teams` | only the `team` source is queried |
    | `GET /admin/log?q=a` | `q` ignored (1 character) |
    | 51 rows available, limit 50 | 50 items, `nextBefore` = `<at>|<id>` of the 50th |
    | user with `auditView` only | 200; user with `dataHealthView` only | 403 |
    | list as `auditView` only, data holding a `login.ok` event and a `machine.blocked` event | neither item is returned; an `account` / `permissions` event is returned |
    | same list as holder of `accountManage` | all three returned |
    | detail of the `login.ok` event as `auditView` only | 404 `not_found` |
    | detail of an export as `auditView` only | has `Mã xác thực file`, has no fact `Máy` |
    | CSV as `auditView` only | holds no `auth` or `access` row |
    | `GET /admin/log/detail?id=decl:999999` (missing) | 404 `not_found` |
    | `GET /admin/log/export` | starts with the UTF-8 BOM and the header line of design 6.3 |

  - Not allowed: one big SQL UNION; writing to any event table; reading `audit_logs_v1`.
  - Stop if: a writer's payload keys differ from design 6.2 in a way that changes a sentence.
  - Verify: the three test files; lint:server-v4; typecheck:server-v4.

- [ ] **B3 Access tracking, machines, sessions, block** (R4; design 7). Difficulty HIGH.
  - Files: `server-v4/src/modules/admin/access/` (`accessTracker.ts`, `machineBlockGuard.ts`,
    `machineNames.ts`, `accessStore.ts`), `adminAccessRoutes.ts`, `build-v4-app.ts` (middleware
    order of design 7.3, dispose), tests `tests/server-v4/adminAccessTracker.test.js`,
    `adminAccessRoutes.test.js`, `adminMachineBlockGuard.test.js`.
  - Tests:

    | Case | Expected |
    |---|---|
    | 3 requests from `192.168.1.15`, 1 from `192.168.1.21`, then a flush | one upsert batch with hits 3 and 1; `touchSessions` called with the tokens seen; no query before the flush |
    | request to `/api/v4/health` | not counted |
    | flush fails once | the next flush carries the same hits plus the new ones |
    | request from a blocked IP to any path | 403 `machine_blocked`, sentence of 7.3 |
    | block the loopback IP | 409 `block_forbidden`, `Không chặn được chính máy chủ.` |
    | block the caller's own IP | 409, `Không chặn được máy bạn đang dùng.` |
    | block when `forwarding.ok` is false | 409, `Chưa chặn được vì hệ thống chưa nhận được địa chỉ máy thật.` |
    | block another IP as holder | 200; the guard refuses that IP at once; event `machine.blocked` |
    | `PATCH … { label: 'Máy của Lan' }` | stored; event summary `Đặt tên máy 192.168.1.15: Máy của Lan` |
    | label of 61 characters | 400 `invalid_request` |
    | `GET /admin/access` | no session object contains the token; `id` is 16 hex characters |
    | `GET /admin/access` and `/admin/access/logins` as `auditView` only | 403 |
    | `DELETE /admin/sessions/<id of the caller's current session>` | 409 `self_forbidden` with the sentence of 7.4 |
    | `DELETE /admin/sessions/<other id>` by `auditView` only | 403 |
    | today: one IP `127.0.0.1` in `access_daily`, two usernames active | `forwarding.ok` false |
    | `resolveMachineName` when the lookup rejects or takes 2 s | null, and the failure is cached |
    | reverse name `KETOAN-02.congty.local` | `KETOAN-02` |

  - Not allowed: any database call inside the request path of the guards and the tracker;
    installing the middlewares in SQLite mode.
  - Verify: the three test files; lint:server-v4; typecheck:server-v4.

- [ ] **B4 Overview, todos, metrics, nightly check, inbox** (R2; design 5). Difficulty HIGH.
  - Files: `server-v4/src/modules/admin/todos/` (one file per rule of design 5.2 plus `index.ts`),
    `overview.ts`, `responseTimer.ts`, `dataCheck.ts`, `adminRoutes.ts`, `build-v4-app.ts` (ports
    `readSyncStatus`, `readUnknownTypeCodes`, `isPublicViewerEnabled`, `schemaVersion`; the
    02:30 schedule; dispose), tests `tests/server-v4/adminTodos.test.js`, `adminOverview.test.js`,
    `adminResponseTimer.test.js`, `adminDataCheck.test.js`.
  - Tests (rules get fake deps):

    | Input | Expected todo |
    |---|---|
    | `consecutiveFailures 3`, `lastAttemptAt 2026-12-14T07:00:00Z`, `lastError 'hết thời gian chờ'` | id `sync-failing`, level `incident`, text `Đồng bộ ECUS lỗi 3 lần liên tiếp. Lần cuối 14:00 14/12/2026: hết thời gian chờ` |
    | `consecutiveFailures 2` | none |
    | backups enabled, last success 49 h ago, `lastError 'Thư mục không ghi được'` | id `backup-stale`, text `2 ngày chưa sao lưu được dữ liệu: Thư mục không ghi được` |
    | last success 47 h ago | none |
    | 146 declarations without staff | text `146 tờ khai chưa gán nhân viên`, href `?tab=import&importTab=list&range=all&flags=noStaff`, requires `['importEdit']` |
    | 1,234 pending slips | text `1.234 phiếu điểm chờ duyệt` |
    | unknown codes `E42`, `B13` | text `2 loại hình chưa có trong quy tắc KPI: E42, B13` |
    | 5 staff without account: A, B, C, D, E | text `5 nhân viên trong Tổ đội chưa có tài khoản: A, B, C và 2 khác` |
    | account `thang.vd` never logged in, created 91 days ago | id `account-stale`, text `1 tài khoản 90 ngày chưa đăng nhập: thang.vd` |
    | `lan.dt` first `login.ok` from `192.168.1.57` 2 h ago, earlier logins from `192.168.1.15` | id `new-machine-login`, text `1 máy lạ đăng nhập lần đầu: 192.168.1.57, tài khoản lan.dt` |
    | the very first login of an account | none |
    | a rule throws | the overview still answers 200; the rule id is in `degraded` |
    | overview as `dataHealthView` only, with a `new-machine-login` finding and a `login.ok` among the newest events | no todo `new-machine-login`; `recentActivity` holds no `auth` item |
    | no incident row | `headline.level` `ok`; with one | `incident`, `incidents 1` |
    | timer: requests of 10, 30, 50 ms in the window | `avgMs 30`, `maxMs 50`, `samples 3` |
    | timer: a request whose path ends in `/stream` | not counted |
    | timer: a sample older than 60 minutes | not counted |
    | `GET /admin/inbox` as user with `dataHealthView`, one incident, one `new-machine-login` | only the incident |
    | same as holder of `accountManage` | both |
    | same as staff without admin views | `{ items: [], count: 0 }`, 200 |
    | stored check result with `check-mst-departed` count 3 | overview todo text `3 MST đang gán cho nhân viên đã nghỉ` |

  - Not allowed: copying the logic of the sync status route or of the unknown-type-codes route
    (use the ports); running the data check inside `GET /admin/overview`.
  - Verify: the four test files; then on the test stack (rebuild, restart)
    `GET /api/v4/admin/overview` as admin answers 200 with `degraded: []`; paste the todo ids;
    lint:server-v4; typecheck:server-v4.

- [ ] **B5 Search endpoint** (R8.2; design 11.2 server part). Difficulty MEDIUM.
  - Files: `server-v4/src/modules/admin/search.ts`, `adminRoutes.ts`,
    `tests/server-v4/adminSearch.test.js`.
  - Tests:

    | Input | Expected |
    |---|---|
    | `q=1` | `groups: []`, no query sent |
    | `q=10512` | the declaration query runs with `10512%`; the staff query runs too |
    | `q=sjg` | no declaration query; company and staff queries with `%sjg%` |
    | 7 matching companies | 5 items |
    | caller without `accountManage` | no `account` group, no account query |
    | guest, public viewer off | 401 |
    | guest, public viewer on | 200, no `account` group |
    | declaration item | href `?tab=import&importTab=list&range=all&q=<11 digits>` |
    | `q` of 61 characters | `groups: []` |

  - Verify: the test file; lint:server-v4; typecheck:server-v4.

- [ ] **B6 View-as on the server, API acceptance script** (Đ7; design 4.6). Difficulty HIGH.
  - Files: `server-v4/src/modules/auth/authShared.ts` (`getSessionTokenFromRequest`, cookie
    helpers), `server-v4/src/modules/admin/adminViewAsRoutes.ts`, `viewAsWriteGuard.ts`,
    `AuthController.ts` (`viewAs`, `viewAsBy` in the session answer), `build-v4-app.ts`,
    `tests/server-v4/adminViewAs.test.js`, `.cutover/accept-admin-api.mjs` (new, gitignored).
  - Tests:

    | Case | Expected |
    |---|---|
    | request with `kpi_session=A` only | token A |
    | request with `kpi_session=A; kpi_view_as=B` | token B |
    | `kpi_view_as=` (empty) | token A |
    | `POST /admin/view-as` by a non-holder | 403 |
    | target = self | 409 `self_forbidden` |
    | target locked or deleted | 404 `not_found` |
    | holder → target `ha.dt` | 200; a `kpi_view_as` cookie is set; a session for `ha.dt` exists with `viewAsBy` = the holder and a life of 30 minutes; event `view_as.start` with actor = the holder |
    | while active: `GET /auth/session` | user `ha.dt`; `viewAs: { username: 'ha.dt', … }`; `viewAsBy` the holder |
    | while active: `POST /api/v4/declarations/bulk` | 403 `view_as_read_only` with the sentence of 4.6; the handler is not reached |
    | while active: `GET /api/v4/declarations/page` | reaches the handler |
    | while active: `POST /admin/view-as` again | 409 `view_as_active` |
    | `POST /admin/view-as/stop` | 200; the cookie is cleared; the session is deleted; event `view_as.stop` with actor = the holder |
    | `GET /auth/session` with `kpi_session=A` and a `kpi_view_as` value whose session is gone | answers for the user of A, `viewAs: null`, and the response clears `kpi_view_as` |

  - Then write `.cutover/accept-admin-api.mjs` (style of `.cutover/accept-declarations-api.mjs`;
    reuse `accept-lib.mjs`): count the rows of `auth_accounts`, `auth_sessions`, `system_events`
    before; create `accept-admin-nv` without password (temporary password returned); log in with
    it; 10 wrong passwords → locked sentence; wait is not needed (reset the lock by
    `POST …/password`); two logins → two sessions listed by `GET /admin/access`; revoke one;
    `GET /admin/log?area=accounts` shows the events in order; `GET /admin/overview` 200 with
    `degraded: []`; `GET /admin/search?q=accept` finds the account; view-as start, a refused
    write, stop; delete the account; print counts after (accounts equal; sessions equal;
    `system_events` grew, which is expected and printed).
  - Not allowed: reading the view-as cookie anywhere except `getSessionTokenFromRequest`, the
    guard and the two routes.
  - **Checkpoint**: `pnpm test:safe:all`; paste the summary line.
  - Verify: the test file; rebuild, restart, `node .cutover/accept-admin-api.mjs` ends with
    `RESULT: PASS`; `node .cutover/accept-public-viewer-api.mjs` prints `0 FAIL`.

## Group C. Backup and restore

- [ ] **C1 Backup writer, list, settings, schedule, download** (R6.1, R6.2; design 8.1 to 8.3). Difficulty HIGH.
  - Files: `server-v4/src/modules/admin/backup/` (`backupFormat.ts` header, lines, sha256, gzip,
    id validation; `backupWriter.ts`; `backupStore.ts` directory, list, prune, settings;
    `backupSchedule.ts`; `backupRoutes.ts`), `build-v4-app.ts` (start, 10 s upgrade backup,
    dispose), tests `tests/server-v4/adminBackupFormat.test.js`, `adminBackupStore.test.js`,
    `adminBackupRoutes.test.js` (use a temp directory under `os.tmpdir()`; delete it in
    `afterEach`).
  - Tests:

    | Input | Expected |
    |---|---|
    | id `kpi-20261214-030000-auto.kpibak` | valid |
    | ids `../x.kpibak`, `kpi-20261214-030000-auto.kpibak/..`, `kpi-2026-auto.kpibak` | 400 `invalid_request` |
    | write with tables `a` (raw rows `[{"id":9007199254740993}]`) and `b` (`[]`), then read back | header `tables` = `[{name:'a',rows:1},{name:'b',rows:0}]`; the raw text of `a` is byte-identical (the big integer keeps all its digits) |
    | one byte of the body changed | `backup_invalid` |
    | file without gzip | `backup_invalid` |
    | directory with 16 `auto`, 2 `manual`, 7 `prerestore`, `keep 14` | after prune: 14 `auto` (the newest), 2 `manual`, 5 `prerestore` |
    | `PUT settings { time: '25:00' }` | 400 `invalid_request` |
    | `PUT settings { keep: 15 }` | 400 |
    | `PUT settings { directory }` not writable | 400 `directory_not_writable` with the sentence of 8.3 |
    | two `POST /admin/backups` at once | the second 409 `backup_busy` |
    | the table list query returns `_migrations`, `auth_sessions`, `declarations` | only `declarations` is read |
    | `GET /admin/backups` as `auditView` only | 403; as `dataHealthManage` | 200 |
    | successful backup | event `backup` / `created`, summary `Sao lưu thủ công xong, 812 KB` for a file of 831,488 bytes |

  - Not allowed: `JSON.parse` of the rows text; `pg_dump`; a path built from an unchecked id.
  - Verify: the three test files; on the test stack `POST /admin/backups` as admin, paste size,
    row count and duration; lint:server-v4; typecheck:server-v4.

- [ ] **C2 Restore, maintenance, undo, upload** (R6.2, R6.3; design 8.3 to 8.5). Difficulty VERY HIGH.
  - Files: `backup/restorePlan.ts` (pure: `sortTablesByDependency`, `chooseRestoreSet`,
    `insertableColumns`), `backup/restoreRunner.ts`, `backup/maintenance.ts` (flag + guard),
    `backup/backupRoutes.ts`, `build-v4-app.ts`, tests `tests/server-v4/adminRestorePlan.test.js`,
    `adminRestoreRunner.test.js`, `adminMaintenance.test.js`.
  - Tests:

    | Input | Expected |
    |---|---|
    | tables `declarations`, `import_jobs`, `declaration_license_codes`; FKs `declarations→import_jobs`, `declaration_license_codes→declarations` | order `import_jobs`, `declarations`, `declaration_license_codes` |
    | FKs `a→b`, `b→a` | throws `restore_unsupported` |
    | a table with an FK to itself | no error |
    | file tables `declarations`, `system_events`, `auth_sessions`, `ghost`; current tables `declarations`, `system_events` (120 rows), `auth_sessions` | restore set `declarations` |
    | same with `system_events` empty now | restore set `declarations`, `system_events` |
    | columns `id` (never generated), `name_fold` (`is_generated ALWAYS`), `seq` (`identity ALWAYS`) | insertable `id` |
    | header `schemaVersion 27`, running 28 | 409 `backup_version` with the sentence of 8.4 step 2; nothing else happens |
    | `confirm: 'khoi phuc '` and the right password | accepted |
    | `confirm: 'KHOI PHUC'`, wrong password | 403 `wrong_password`; no backup written |
    | an import job `running` updated 2 minutes ago | 409 `import_running` |
    | the `prerestore` backup fails | 500 `prerestore_failed`; no DELETE sent; maintenance off |
    | the 2nd INSERT fails | `ROLLBACK` sent; event `restore.failed`; 500 `restore_failed`; maintenance off |
    | success | statement order: `BEGIN`, metadata reads, `DELETE FROM auth_sessions`, DELETEs children before parents, INSERTs parents before children, sequence step, settings row put back, session re-insert, `COMMIT`; then `lastRestore` stored; event `restored`; no statement contains `TRUNCATE` or `setval` |
    | sequence `last_value 10`, `is_called true`, table max id 10 | no `nextval` |
    | same, table max id 25 | one statement calling `nextval` 16 times |
    | `last_value 1`, `is_called false`, table max id 3 | `nextval` 4 times |
    | table empty after the load | no `nextval` |
    | needed 5,000,001 | `restore_unsupported`, rollback |
    | settings now `{ directory: 'D:/a' }`, the file holds `backup_settings_v1` with `directory: 'C:/old'` | after the restore the document has `directory: 'D:/a'` and the new `lastRestore` |
    | undo-restore while an import job is running | 409 `import_running` |
    | kept sessions of users `admin` (active after load) and `ghost` (absent after load) | only the `admin` session is re-inserted |
    | maintenance on: `POST /api/v4/declarations/bulk` | 503 `maintenance` with the sentence of 8.5 |
    | maintenance on: `GET /api/v4/declarations/page` | reaches the handler |
    | `POST /admin/backups/undo-restore` without `lastRestore` | 409 `nothing_to_undo` |
    | upload of 10 bytes of garbage | 400 `backup_invalid`; no file left in the directory |

  - Not allowed: more than one transaction for the load; `TRUNCATE`, `setval`, `ALTER SEQUENCE`
    or any GRANT (the runtime role is least-privilege on purpose, F20); skipping step 6; touching
    the T5 tables except as steps 7b to 7g say.
  - Stop if: a table of the restore set cannot be emptied with DELETE in reverse dependency
    order on the test stack (for example a foreign key from a table outside the set).
  - Verify: the three test files; lint:server-v4; typecheck:server-v4. Do not run a real
    restore in this task.

- [ ] **C3 Backup and restore acceptance on the test stack** (R6). Difficulty HIGH.
  - Files: `.cutover/accept-admin-backup-api.mjs` (new, gitignored), `progress.md`.
  - Steps: 1. Safety copy first, outside the app: read `docker-compose.cutover.yml` and
    `.env.cutover.local` for the names, then dump the test database with `pg_dump` inside the
    container `kpi-cutover-db` into `.tmp/cutover-before-c3.sql` (keep the file until G1 has
    passed; if the dump cannot be made, stop). 2. Rebuild, restart. 3. Script: count every table
    (`before`); `POST /admin/backups` (B1); create account `accept-admin-bk` and name machine
    `127.0.0.1` `ACCEPT máy`; restore-preview of B1 shows `Tài khoản` `current = after + 1`;
    restore B1 with the right confirm and password; counts equal `before` for every table of the
    restore set; the account is gone; the admin session of the script still works;
    `GET /admin/log?area=backup` has `Khôi phục dữ liệu về bản …`; `system_events` was not
    emptied; undo-restore; the account is back; delete the account, clear the label; a wrong
    confirm, a wrong password and a tampered upload are refused; counts at the end equal `before`
    for the business tables; print the durations of backup and restore.
  - Not allowed: running this against anything but the test stack (the script must refuse when
    `KPI_CUTOVER_PG_DB` is not the cutover database or the API is not on 127.0.0.1:5001).
  - **Checkpoint**: `pnpm test:safe:all`; paste the summary line.
  - Verify: `node .cutover/accept-admin-backup-api.mjs` ends with `RESULT: PASS`; the demo rows
    "LIST COMMIT 14.2" still exist (print their count before and after).

## Group D. The page "Quản trị"

Common to D1 to D5: use `adminCopy.js` for every string; tokens only; no raw palette class;
dates and numbers through `adminFormat.js`; each view fetches exactly one endpoint for its first
content; loading, error (with "Tải lại") and empty states for every table; one test file per
view under `tests/` (`admin<View>.test.jsx`), mocking `adminApi.js`.

- [ ] **D1 Page frame and the status view** (R1, R2; design 2, 5, 10.1, 10.2). Difficulty HIGH.
  - Files: `src/components/admin/AdminPage.tsx`, `adminAccess.js`, `adminApi.js`, `adminCopy.js`,
    `adminFormat.js`, `status/AdminStatusView.jsx`, `src/lib/appShellNavigation.ts` (add the tab
    `admin` and `adminViews`; the old tabs stay until D6), `src/components/KPICalculator.tsx`
    (lazy `AdminPage`), `src/components/appShell/useKpiShellState.js`, `src/App.tsx` (cold-load
    fix 2.3), tests `tests/adminAccess.test.js`, `adminFormat.test.js`, `adminPage.test.jsx`,
    `adminStatusView.test.jsx`, `tests/appShellNavigation.test.js`.
  - Tests:

    | Case | Expected |
    |---|---|
    | the `resolveAdminViews` rows of task B1 | same results on the client |
    | `formatBytes(831488)` | `812 KB`; `formatBytes(4404019)` | `4,2 MB` |
    | `formatDateTime('2026-12-14T07:00:00Z')` | `14:00 14/12/2026` |
    | `formatRelative` 30 s, 5 min, 3 h ago | `Vừa xong`, `5 phút trước`, `3 giờ trước` |
    | user with `auditView` only opens `?tab=admin` | no tab bar (one view), the log is shown; `view=log` in the URL |
    | user with `auditView` and `dataHealthView` | tabs `Tình trạng hệ thống`, `Nhật ký` |
    | `?tab=admin&view=access` with `auditView` only | first allowed view |
    | `?tab=admin&view=accounts` without `accountManage` | first allowed view |
    | cold load of `?tab=admin&view=accounts`, session resolves to a holder | the accounts view renders; the URL was never rewritten to `reports` |
    | same, session resolves to a guest | `reports` |
    | overview with `headline.level 'incident'`, `incidents 2`, `todos 5` | `Có 2 sự cố cần xử lý ngay.` and `5 việc cần xử lý.` |
    | todo with `requires ['importEdit']`, viewer without it and without `accountManage` | row text shown, no button |
    | overview with `degraded: ['counts']` | the "Kho dữ liệu" rows show `Không đọc được phần này. Bấm Tải lại.` |
    | overview request fails | the load error of 10.1 and a button `Tải lại` that refetches |
    | viewer without `accountManage` | no "Thông tin kỹ thuật" disclosure |
    | mount | exactly one call to `adminApi.getOverview` |

  - Verify: the test files; lint; typecheck:frontend; in a browser (UI 4180) the view at 1440
    and 390, light and dark, with screenshots looked at.

- [ ] **D2 Log view** (R3; design 10.3). Difficulty MEDIUM.
  - Files: `log/AdminLogView.jsx`, `log/LogDetailPanel.jsx`, `tests/adminLogView.test.jsx`.
  - Tests: filters write `q`, `area`, `actor`, `range` to the URL and one refetch follows (the
    text filter after a 300 ms pause); `Tải thêm` sends `before` = `nextBefore` and appends;
    `Xóa bộ lọc` appears only when a filter is set; a row click sets `event=<id>` and opens the
    panel with the detail request; a detail without changes shows `Không có chi tiết thay đổi.`;
    `Xem mọi việc của {người}` sets `actor` and closes the panel; the subject link is a real
    `<a href>`; `?tab=admin&view=log&area=export` preselects "Xuất báo cáo"; empty result shows
    the empty sentence; the first table row is within 220px of the content top at 1440x900
    (measure in the browser, paste the number).
  - Verify: the test file; lint; typecheck:frontend; browser check as D1.

- [ ] **D3 Accounts view** (R5; design 10.4). Difficulty HIGH.
  - Files: `accounts/AdminAccountsView.jsx`, `AccountPanel.jsx`, `AccountCreateDialog.jsx`,
    `ResetPasswordDialog.jsx`, `PermissionTable.jsx`, `tests/adminAccountsView.test.jsx`,
    `adminAccountPanel.test.jsx`.
  - Tests: strip buttons set `status`; a row click sets `account=<username>` and opens the panel;
    ticking a permission sends `PATCH /auth/accounts/:u` with the full permission map and shows
    the toast `Đã cấp quyền "Đồng bộ ECUS" cho thang.vd.`; a 409 `last_admin` answer shows the
    server sentence and reverts the checkbox; changing the role shows the role toast; "Đặt lại
    theo vai trò" sends the template; create dialog: empty username → `Nhập tên đăng nhập.` and
    focus on the field; choosing a staff member fills the name; success opens the
    temporary-password dialog once with the value of the answer and "Chép" copies it; the
    temporary password is not kept in component state after the dialog closes; reset password
    asks the confirm first; delete asks the confirm; a deleted account shows only
    `Khôi phục tài khoản`; "Theo quyền" lists only `active` accounts per permission and a name
    opens the panel; `?…&create=1` opens the create dialog; the badge reads `thêm 2 so với vai trò`
    for `extra` of 2 and `missing` of 0; `{n}/17 quyền`.
  - Not allowed: a password input typed by the administrator; `window.prompt`, `window.confirm`.
  - Verify: the test files; lint; typecheck:frontend; browser check as D1.

- [ ] **D4 Access view, view-as banner, blocked screen** (R4, Đ7, Đ8; design 10.5, 10.9, 4.6, 7.6). Difficulty MEDIUM.
  - Files: `access/AdminAccessView.jsx`, `src/components/appShell/ViewAsBanner.jsx`,
    `MachineBlockedScreen.jsx`, `src/auth/localAuth.js` (session fields `viewAs`,
    `mustChangePassword`; 403 `machine_blocked` state; 403 `view_as_read_only` toast),
    `src/App.tsx`, `AccountPanel.jsx` (button `Xem thử với quyền này`), tests
    `tests/adminAccessView.test.jsx`, `viewAsBanner.test.jsx`.
  - Tests: `mode` in the URL; the caller's own session row shows `Máy bạn đang dùng` and no
    button; `forwarding.ok false` shows the
    warning and disables `Chặn máy`; the machine cell follows the label / network name / IP rule
    (`Chưa có tên` when both are missing); block and name go through their dialogs and refetch;
    a 409 shows the server sentence; with `viewAs` set the banner shows the name and
    `Thoát xem thử` calls stop then reloads the session; a `machine_blocked` answer replaces the
    shell with the blocked screen.
  - Verify: the test files; lint; typecheck:frontend; browser check as D1.

- [ ] **D5 Backup view** (R6; design 10.6). Difficulty MEDIUM.
  - Files: `backup/AdminBackupView.jsx`, `RestoreDialog.jsx`, `tests/adminBackupView.test.jsx`.
  - Tests: headline variants (ok, never, stale, off); `lastRestore` shows the banner and
    `Hoàn tác khôi phục` asks the confirm; `Sao lưu ngay` disables itself while running and
    refetches; a row with `restorable false` shows `Khác phiên bản cấu trúc`; the restore dialog
    requests the preview on open, shows `bớt 158` for `current 1237`, `after 1079`, `Giống nhau`
    for equal counts, the extra line when `otherTablesDiffer > 0`; the submit button is disabled
    until the phrase equals `KHOI PHUC` (case-insensitive, trimmed) and a password is typed; a
    403 `wrong_password` keeps the dialog open with the server sentence; the password field is
    cleared after any answer; upload sends the chosen file as `application/octet-stream` and
    then opens the same dialog for the returned id.
  - Verify: the test file; lint; typecheck:frontend; browser check as D1.

- [ ] **D6 Switch over and delete the old pages** (R1.1, R1.4, R11.2, R11.3; design 1, 2.1, 2.2). Difficulty HIGH.
  - Delete: `src/components/DataHealthDashboard.tsx`, `data-health-dashboard/`,
    `AccountManager.tsx`, `account-manager/` (move what the new code still imports first),
    `AuditLog.tsx`, `ExportAuditReport.tsx`, `src/lib/auditLog.js`,
    `src/lib/frontendPerformanceTelemetry.js` when nothing else imports it, their tests; the
    server modules `data-health`, `duplicate-policy`, `backup` with their tests and their
    entries in `module-catalog.ts`, `build-v4-app.ts`, `server-v4/src/index.ts`,
    `runtimeRouteCoverage.ts`.
  - Edit: `appShellNavigation.ts` (remove the old tabs, `APP_RAIL_GROUPS`, aliases of 2.2),
    `KPICalculator.tsx` (remove the old panels), `src/lib/apiRoutes.js` (remove `dataHealth`,
    `duplicatePolicy`, `backups`, `meta.rollout` when unused), the "Lịch sử xuất" button of the
    report page (2.2), every caller of `pushAuditLog`, `getAuditLogs`, `clearAuditLogs` (remove
    the calls; the server already records these actions), `storeRuntime.js`, `store.js`.
  - Tests: `?tab=health` → `admin` with `view=status`; `?tab=accounts` → `view=accounts`;
    `?tab=audit` → `view=log`; `?tab=export-audit` → `view=log&area=export`; the rail of a holder
    has exactly the seven entries Báo cáo KPI, Tờ khai, Gán MST và Đại lý, Tổ đội, Quy tắc KPI,
    Điểm cộng trừ, Quản trị; a guest's rail has six; `GET /api/v4/data-health/summary`,
    `/api/v4/duplicate-policy`, `/api/v4/backups/summary` answer 404.
  - Done when: `git grep -n "pushAuditLog\|getAuditLogs\|clearAuditLogs\|audit_logs_v1" -- src`
    prints nothing; `git grep -n "DataHealthDashboard\|AccountManager\|ExportAuditReport\|AuditLog\b" -- src tests`
    prints nothing.
  - Stop if: a store that still runs depends on the return value of `pushAuditLog`.
  - **Checkpoint**: `pnpm test:safe:all`; `pnpm run build:safe`; paste both summaries.
  - Verify: the greps; `node .cutover/accept-admin-api.mjs` `RESULT: PASS`;
    `node .cutover/accept-public-viewer-api.mjs` `0 FAIL`; lint; both typechecks.

## Group E. Shell

- [ ] **E1 Login and change password** (R7; design 11.3, 10.8, 4.4). Difficulty MEDIUM.
  - Files: `src/components/Login.tsx`, `ChangePasswordDialog.tsx`, `src/App.tsx`,
    `src/lib/i18n.js` (login and password keys), tests `tests/login.test.jsx`,
    `changePasswordDialog.test.jsx`.
  - Tests: Enter in the password field submits once; both fields empty → `Nhập tên đăng nhập và mật khẩu.`
    with `role="alert"` and focus on the username; the server sentence of a 401 or 429 is shown
    as is; the show button toggles `type` and its text `Hiện` / `Ẩn` and does not submit; inputs
    have `name`, `autocomplete` and a bound label; no placeholder `admin`; after login with
    `?tab=import&importTab=history` in the URL the same URL is active; with `mustChangePassword`
    the dialog opens forced: Escape and outside click do not close it, the title is
    `Đổi mật khẩu trước khi tiếp tục`, `Đăng xuất` logs out; different new passwords →
    `Hai lần nhập mật khẩu mới không giống nhau.`; success closes it and shows `Đã đổi mật khẩu.`
  - Verify: the test files; lint; typecheck:frontend; browser check at 1440 and 390, light and dark.

- [ ] **E2 Bell** (R8.1; design 11.1, 10.7, 5.5). Difficulty MEDIUM.
  - Files: `src/components/NotificationCenter.tsx`, `src/components/admin/useAdminInbox.js`,
    `src/lib/notificationClient.js` (delete when unused), `src/lib/notificationAccess.js`,
    `src/lib/apiRoutes.js` (`alerts` entries), tests `tests/notificationCenter.test.jsx` (read
    the existing bell tests first).
  - Tests: no request to `/api/v4/alerts/notifications` or `/stream` on mount, on open, on a tab
    switch; a user without admin views never calls `/api/v4/admin/inbox`; a holder calls it once
    on mount and once per open; count = slips + sync + unknown codes + admin items; an admin
    incident row shows its text and its action as a link; the footer link `Xem tình trạng hệ thống`
    only for users who may open `status`; a guest renders no bell; the existing behaviour of the
    three inboxes (texts, ack) is unchanged; `canShowNotifications` no longer reads
    `notificationView` (design 3.3 P9; update `tests/notificationAccess.test.js`).
  - Also: open a follow-up bead under the epic for the server routes `GET /api/v4/alerts/notifications`
    and `/notifications/stream`, which have no client left (T14); do not delete them here.
  - Not allowed: changing `usePointSlipInbox`, `useSyncInbox`, `useUnknownTypeCodes` or their endpoints.
  - Verify: the test file; lint; typecheck:frontend; in the browser the network panel shows no
    `alerts` request after login and after three tab switches (paste the request list).

- [ ] **E3 Ctrl K** (R8.2; design 11.2, 10.7). Difficulty MEDIUM.
  - Files: `src/components/CommandCenter.tsx`, `src/components/command-center/*`,
    `src/components/admin/adminApi.js` (`search`), tests `tests/commandCenter.test.jsx`,
    `useCommandCenterState.test.jsx`.
  - Tests: typing `sjg` sends one request 250 ms after the last key; two quick queries, the first
    answer arriving last, leave the second answer on screen; a result opens its `href`; the
    removed command ids are gone; the admin views appear under `Đi tới` only when allowed; one
    character sends nothing; the empty sentence carries the query; no account request to
    `GET /auth/accounts`; no animation class on the list.
  - Verify: the test files; lint; typecheck:frontend.

- [ ] **E4 Token sweep of the remaining shell files** (R8.3; design 11.3 last two bullets). Difficulty LOW.
  - Files: `src/components/ThemeToggle.tsx`, `PageSkeleton.tsx`, `errorBoundaries/*`,
    `CommandCenter.tsx`, `command-center/*`, and the files holding the 9 stray classes of F15.
  - Steps: replace raw palette classes with `--ds-*` tokens (read `src/App.css` for the token
    names; never add a token); error boundary texts of 10.9; behaviour unchanged.
  - Done when: the grep gate of the UI skill section 11.5 prints nothing for these files.
  - Verify: the grep gates; the tests of the touched files; lint; typecheck:frontend; screenshots
    of the skeleton and the error boundary, light and dark.

## Group F. Finish

- [ ] **F1 Lighter first load** (R12.1; design 12). Difficulty MEDIUM.
  - Files: `src/build/chunkStrategy.js`, its test (read `tests/` for `chunkStrategy`),
    `.cutover/measure-admin.mjs` (add `--api` and `--page`).
  - Tests: a module id inside `node_modules/xlsx/` maps to `vendor-xlsx`; a pnpm store path of
    `xlsx` maps the same; React packages still map to the React chunk.
  - Verify: `pnpm run build:safe`; `node .cutover/measure-admin.mjs`: `preloadJsKB` at least 30%
    under the A0 number, `vendor-xlsx` absent from the preload list, `adminChunksKB` at most 110;
    the production preview opens and an Excel export of the report still downloads a file
    (paste the file size); `--api` 95th percentile under 300 ms; `--page` one request per view
    and no 4xx or 5xx.
  - Stop if: the split creates a circular vendor chunk or a blank page.

- [ ] **F2 Final checks and release note** (R13). Difficulty LOW.
  - Files: `release-note.md` (new, Vietnamese, plain words: what changed for users, how to try
    each view, what the administrator must do after deploy: apply migration 028, choose the
    backup folder, make the proxy forward the client address, note that roles no longer grant
    anything by themselves), `progress.md`.
  - Verify (run now, paste the last lines): `pnpm test:safe:all`; `pnpm lint`;
    `pnpm run typecheck:frontend`; `pnpm run typecheck:server-v4`; `pnpm run build:safe`;
    `node .cutover/accept-admin-api.mjs`; `node .cutover/accept-admin-backup-api.mjs`;
    `node .cutover/accept-public-viewer-api.mjs`; `node .cutover/measure-admin.mjs --api --page`.
    Then stop and report to Lan in Vietnamese. Do not start G1.

## Group G. Acceptance (stronger model, only when Lan asks)

- [ ] **G1 Scripted acceptance.** Re-run every Verify command of F2 on a fresh build. Walk the
  page in a browser as admin, as a manager with `auditView` and `dataHealthView`, as staff and
  as a guest: every view at 1440, 1024, 768 and 390, light, dark and high contrast; look at the
  screenshots. Check requirement by requirement (R1 to R13) and write the result table into
  `progress.md`. Count rows before and after; delete test data.
- [ ] **G2 Review.** Read every commit of this spec against `design.md` section 13 and the
  requirements; verdict per commit; findings ranked blocker, major, minor with file:line. Fix
  each finding with a failing test first.
- [ ] **G3 Close.** Tick 3.7 and 3.8 in `.kiro/specs/ui-refresh-2026/tasks.md`; close the epic
  `cng-gtdy` with the evidence; reconcile `task.md`, `docs/open-backlog.md`, `pnpm bd:check`;
  delete `.tmp/cutover-before-c3.sql` and other scratch; final report to Lan in Vietnamese.

---

## Order

```
A0 → A1 → A2 → A3 → A4 → A5 (checkpoint)
   → B1 → B2 → B3 → B4 → B5 → B6 (checkpoint)
   → C1 → C2 → C3 (checkpoint)
   → D1 → D2 → D3 → D4 → D5 → D6 (checkpoint)
   → E1 → E2 → E3 → E4
   → F1 → F2 (stop, report to Lan)
   → G1 → G2 → G3 (stronger model)
```
No task may start while an earlier one has a red check. The hardest tasks are C2 (restore), A5
(login and sessions), B6 (view-as) and D6 (switch over): read their tables twice, and for C2
write the pure functions and their tests before the runner.
