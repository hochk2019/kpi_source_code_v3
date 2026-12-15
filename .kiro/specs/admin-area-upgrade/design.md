# Design: admin area upgrade ("Quản trị") and shell leftovers

The contract for `requirements.md`. The reader is a cheaper executing model with no conversation
context. Everything marked **Fixed** must be built exactly as written. Every sentence a user sees
is in section 10 or in the message tables; never invent or reword one. Where this file says
"read X first", read it before writing code and keep the conventions you find there. If the real
code contradicts a statement here, stop and report (tasks.md rule 5); do not improvise.

Evidence numbers (F…) and decisions (L…, T…) refer to `requirements.md`.

## 1. Scope map

| Today | After |
|---|---|
| Rail entries `health`, `accounts`, `audit`, `export-audit`, `ai` | one entry `admin` "Quản trị" with views `status`, `log`, `access`, `accounts`, `backup` |
| `src/components/DataHealthDashboard.tsx`, `data-health-dashboard/*` | deleted; replaced by `admin/status/*` |
| `src/components/AuditLog.tsx`, `ExportAuditReport.tsx`, `src/lib/auditLog.js`, `pushAuditLog` | deleted; replaced by `admin/log/*` reading the server |
| `src/components/AccountManager.tsx`, `account-manager/*` | deleted; replaced by `admin/accounts/*` |
| `src/components/AiAssistant.tsx`, `ai-assistant/*`, `src/lib/aiClient.js` | deleted (T1) |
| server modules `ai`, `data-health`, `duplicate-policy`, `backup` | deleted (T14); new module `admin` |
| bell: `alerts/notifications` + stream + 3 inboxes | 3 inboxes + `admin/inbox`; no stream |
| Ctrl K: page jumps and stale commands | page and view jumps + server search |
| `Login.tsx` without a form | a real form, lockout messages, forced password change |

Not in scope: the server `alerts` module, e-mail or Zalo, the popup AI bot (`cng-1clf`), any
change to how KPI is computed, any existing migration file.

## 2. Navigation and page frame

### 2.1 Tab definition (**Fixed**)
In `src/lib/appShellNavigation.ts`:
- remove the tab definitions `health`, `ai`, `accounts`, `audit`, `export-audit`;
- add `{ id: 'admin', sectionId: 'governance', label: 'Quản trị', icon: ShieldCheck, railLabel: 'Quản trị', tooltip: 'Tình trạng hệ thống, nhật ký, truy cập, tài khoản và sao lưu', commandLabel: 'Đi tới Quản trị', commandDescription: 'Tình trạng hệ thống, nhật ký, truy cập, tài khoản, sao lưu', commandKeywords: ['quan tri', 'tai khoan', 'nhat ky', 'sao luu', 'truy cap', 'he thong'], isVisible: (access) => access.adminViews.length > 0 }`;
- `APP_RAIL_GROUPS` third group becomes `['admin']`;
- `AppShellAccess` becomes `{ adminViews: AdminViewId[] }` (remove `canManageAccounts`, `canUseAi`, `canViewAudit`, `canViewDataHealth`; update every reader, list them with `git grep -n "canViewAudit\|canManageAccounts\|canUseAi\|canViewDataHealth" -- src tests`);
- `getAppShellAccess(user)` returns `{ adminViews: resolveAdminViews(user?.permissions) }`.

`src/components/admin/adminAccess.js` (**Fixed**):

```js
export const ADMIN_VIEW_IDS = ['status', 'log', 'access', 'accounts', 'backup'];
export function resolveAdminViews(permissions) {
  const p = permissions || {};
  const on = (key) => p[key] === true;
  const views = [];
  if (on('dataHealthView') || on('dataHealthManage') || on('accountManage')) views.push('status');
  if (on('auditView') || on('accountManage')) views.push('log');
  if (on('accountManage')) views.push('access', 'accounts');
  if (on('dataHealthManage') || on('accountManage')) views.push('backup');
  return views;
}
```

### 2.2 Old links (**Fixed**)
`APP_SHELL_TAB_ALIASES` gains `health → admin`, `accounts → admin`, `audit → admin`,
`export-audit → admin`, `ai → reports`. When an alias to `admin` is applied and the URL has no
`view`, set `view`: `health → status`, `accounts → accounts`, `audit → log`,
`export-audit → log` plus `area=export`. The button "Lịch sử xuất" of Báo cáo KPI links to
`?tab=admin&view=log&area=export` and is shown only when `resolveAdminViews` includes `log`.

### 2.3 Cold-load deep link (F9) (**Fixed**)
While the session request of the app start has not finished, the shell must not replace the
requested tab. Read `src/components/appShell/useKpiShellState.js`, `src/App.tsx` and
`resolveVisibleAppTab` first. Rule: `resolveVisibleAppTab` (or its caller) receives an
`authResolved` flag; while it is false and the requested tab exists in `APP_TAB_DEFINITIONS`
(after aliasing), keep the requested tab in the URL and render the page skeleton; when the
session is known, resolve once. A guest then falls back to `reports` as today.

### 2.4 URL params of the page (**Fixed**)
`?tab=admin&view=<id>`. An unknown or forbidden `view` becomes the first allowed view.

| View | Params |
|---|---|
| `log` | `q`, `area`, `actor`, `range` (`today`, `7d` default, `30d`, `custom`), `from`, `to` (yyyy-mm-dd, only with `custom`), `event` (id of the open detail panel) |
| `access` | `mode` (`sessions` default, `machines`, `logins`) |
| `accounts` | `q`, `role`, `status` (`active` default, `locked`, `deleted`), `mode` (`account` default, `perm`), `account` (username of the open panel), `create` (`1` opens the create dialog) |

Paging of `log` and `logins` is "Tải thêm" with a cursor kept in component state (not in the URL).

### 2.5 Files (**Fixed** names)
```
src/components/admin/AdminPage.tsx            page frame, tabs, URL state; lazy-loads each view
src/components/admin/adminAccess.js           2.1
src/components/admin/adminApi.js              all requests of the page (fetchWithAuth)
src/components/admin/adminCopy.js             every string of section 10
src/components/admin/adminFormat.js           dates, sizes, relative time
src/components/admin/adminPermissions.js      labels, descriptions, groups of section 3.1
src/components/admin/status/AdminStatusView.jsx
src/components/admin/log/AdminLogView.jsx, LogDetailPanel.jsx
src/components/admin/access/AdminAccessView.jsx
src/components/admin/accounts/AdminAccountsView.jsx, AccountPanel.jsx, AccountCreateDialog.jsx, ResetPasswordDialog.jsx, PermissionTable.jsx
src/components/admin/backup/AdminBackupView.jsx, RestoreDialog.jsx
src/components/appShell/ViewAsBanner.jsx, MachineBlockedScreen.jsx
```
No file over 400 lines. Reuse the primitives of the newest page: read
`src/components/point-slips/PointSlipsPage.jsx` and its children first and reuse their number
strip, toolbar, table, side panel, dialog and status badge components; do not create parallel
ones. `AdminPage` is rendered by `KPICalculator.tsx` through one `React.lazy` entry replacing the
five old ones; each view is its own `React.lazy` chunk.

## 3. Permissions and roles

### 3.1 Keys, groups, labels, descriptions (**Fixed**; `adminPermissions.js` and the labels the server returns)

| Group | Key | Label | Description |
|---|---|---|---|
| Tờ khai | `importUpload` | Tải file Excel tờ khai | Tải file lên, xem trước và nhập vào hệ thống. |
| Tờ khai | `importEdit` | Sửa và gán tờ khai | Sửa tay từng tờ khai, kể cả tờ đã rà soát; gán nhân viên hàng loạt cho tờ chưa rà soát. |
| Tờ khai | `syncManage` | Đồng bộ ECUS | Chạy đồng bộ ECUS và đổi cài đặt đồng bộ. |
| Tờ khai | `alertsManage` | Rà soát tờ khai và xử lý cảnh báo | Đánh dấu đã rà soát, xử lý tờ khai thiếu dữ liệu. |
| Tổ chức | `mstEdit` | Sửa gán MST và đại lý | Gán doanh nghiệp, đại lý hải quan cho nhân viên. |
| Tổ chức | `teamsEdit` | Sửa tổ đội | Thêm, chuyển tổ, cho nghỉ nhân viên. |
| KPI | `rulesEdit` | Sửa quy tắc KPI | Đổi cách tính điểm và mốc áp dụng. |
| KPI | `adjustSubmit` | Gửi phiếu điểm | Tạo phiếu điểm cộng trừ. |
| KPI | `adjustApprove` | Duyệt phiếu điểm | Duyệt hoặc từ chối phiếu điểm. |
| KPI | `adjustOverridePoints` | Ghi đè điểm chuẩn | Nhập điểm khác mức chuẩn của loại phiếu. |
| Báo cáo | `reportsExport` | Xuất báo cáo | Tải báo cáo KPI ra Excel. |
| Báo cáo | `reportsSchedule` | Đặt lịch gửi báo cáo | Tạo, sửa và xóa lịch gửi báo cáo. |
| Quản trị | `dataHealthView` | Xem tình trạng hệ thống | Xem mục Tình trạng hệ thống. |
| Quản trị | `auditView` | Xem nhật ký | Xem ai đã làm gì, lúc nào. |
| Quản trị | `dataOverride` | Thao tác dữ liệu nâng cao | Xóa vĩnh viễn tờ khai, sửa hàng loạt tờ đã rà soát, sửa ngày vào tổ và ngày nghỉ, đối chiếu lại toàn bộ giấy phép. |
| Quản trị | `dataHealthManage` | Sao lưu và khôi phục dữ liệu | Chạy sao lưu, tải bản sao lưu, đổi lịch, khôi phục dữ liệu. |
| Quản trị | `accountManage` | Quản lý tài khoản và phân quyền | Tạo, khóa, đặt lại mật khẩu, phân quyền, đăng xuất máy từ xa. Người có quyền này tự cấp được mọi quyền khác. |

Key order of `ACCOUNT_PERMISSION_KEYS` = the order of this table.

### 3.2 Role templates (**Fixed**)
In `packages/domain/src/accountRoles.js` (and `.d.ts`, `src/types/index.ts`): remove
`aiAssistUse`, `aiAssistManage`; add `dataOverride` and `reportsSchedule`. Keep the current value
of every other key in every template, then set: `dataOverride` and `reportsSchedule` true for
`admin` only; `dataHealthManage` false for `manager` (it is true today), so it is true for `admin`
only. Resulting counts of true keys: admin 17, manager 13, lead 9, staff 2. `ROLE_LABELS` stay.

P0. `mergePermissions` ends today with `merged.accountManage = isAdminRole(baseRole)`. Delete
that block: `accountManage` is merged like every other key (role template, then the stored
override).

Nobody gains or loses a power on deploy day (T10). Migration 028 therefore removes from every
stored override the keys whose meaning changes or that are gone:

```sql
UPDATE auth_accounts
SET permissions_override = permissions_override
  - 'accountManage' - 'dataHealthManage' - 'aiAssistUse' - 'aiAssistManage' - 'notificationView'
WHERE permissions_override ?| ARRAY['accountManage','dataHealthManage','aiAssistUse','aiAssistManage','notificationView'];
```

After it, `accountManage`, `dataHealthManage`, `dataOverride` and `reportsSchedule` are true
exactly for the accounts with role `admin`: the same people who can do these things today.
From then on an administrator grants or removes each key per account. The SQLite fallback mode
gets no such clean-up; it is a development mode only, and task A2 notes this in `progress.md`.

### 3.3 Rule changes (**Fixed**; server first, client mirrors)

| # | Place today | New rule |
|---|---|---|
| P0 | `accountRoles.js` `mergePermissions` forces `accountManage` from the role | section 3.2, P0 (done in task A2) |
| P1 | `authService.ts` `requireAccountManager`: admin role and `accountManage` | `accountManage` only; message `Tài khoản hiện chưa được cấp quyền quản lý tài khoản.` |
| P2 | `teamsService.ts:62` `canEditDates`, `:96`, `:111` admin role | `dataOverride || accountManage`; message `Bạn cần quyền "Thao tác dữ liệu nâng cao" để sửa ngày.` (error code stays `admin_required`) |
| P3 | `declarationsLifecycleService.ts:55` (`isAdmin`) and `:116` hard delete | `dataOverride || accountManage` |
| P4 | `declarationsService.ts:120` bulk edit of reviewed rows | `dataOverride || accountManage`; message `Sửa hàng loạt bỏ qua tờ khai đã rà soát; cần quyền "Thao tác dữ liệu nâng cao" để ghi đè.` |
| P5 | `licenseReconcileRoutes.ts:85` backfill | `dataOverride || accountManage` |
| P6 | `ecusOperatorsRoutes.ts:130` refetch | `dataOverride || accountManage` |
| P7 | `ReportViewer.tsx:166,172,408,463` admin role shows the view "Lịch gửi báo cáo" | `reportsSchedule || accountManage`. Server: `ReportingController.ts` `saveSchedule` (`:224`) and `deleteSchedule` (`:238`) change from `reportsExport` to `reportsSchedule || accountManage`, message `Bạn không có quyền quản lý lịch báo cáo.` unchanged; reading schedules is unchanged |
| P8 | `importWorkspaceAccess.ts` `canHardDelete: has('accountManage')` | `has('dataOverride') || has('accountManage')` |
| P9 | `alertsRoutes.ts:185`, `src/lib/notificationAccess.js` `notificationView` | client only, in task E2: delete the `notificationView` line of `canShowNotifications`, so the bell is shown to every logged-in user; `alertsRoutes.ts` is not edited (T14) |
| P10 | `uiPreferencesService.ts:90,104`, `sharedSyncStorage.ts:158` admin role for sensitive columns | unchanged (T10 exception) |

Before editing each line, list the tests that pin the old rule
(`git grep -n "admin_required\|Chỉ quản trị viên" -- tests`) and rewrite them to the new rule.

### 3.4 Guards on accounts (**Fixed**; in `authService.ts`)
"Holder" = an account with status `active` and `accountManage === true`.
- G1 The last holder cannot be locked, deleted, or lose `accountManage` (by a permission edit or
  by a role change): 409 `last_admin`, `Phải còn ít nhất một tài khoản đang dùng có quyền quản lý tài khoản.`
  Replace `countAdmins` (role based) with a count of holders.
- G2 Nobody locks or deletes his own account: 409 `self_forbidden`, `Bạn không tự khóa hay xóa tài khoản của chính mình được.`
- G3 Changing a role sets the permissions to the template of the new role (then G1 applies).

### 3.5 Role (T10)
Nothing else reads the role for access. The account panel shows the sentence 10.4 `roleHint`.

## 4. Accounts, sessions, login

Read first: `server-v4/src/modules/auth/*` (all files), `migration/files/003_auth_schema.ts`,
`src/auth/localAuth.js`, `src/components/Login.tsx`, `ChangePasswordDialog.tsx`.

### 4.1 Schema (migration `028_admin_area`, also section 6.1, 7.2)
```sql
ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ NULL;
ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS failed_login_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ NULL;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS last_seen_at BIGINT NULL;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS ip TEXT NULL;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS machine_name TEXT NULL;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS user_agent TEXT NULL;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS view_as_by TEXT NULL;
-- plus the UPDATE of section 3.2
```
`auth_accounts.status` takes `active`, `locked`, `deleted` (text, no constraint today; add none).
Add the same columns to the `CREATE TABLE IF NOT EXISTS` statements of `postgresAuthStore.ts`.
The down migration drops the added columns and tables.

### 4.2 Store (**Fixed**; all new members optional on `AuthStore`, T17; implement in `PostgresAuthStore` only)
```ts
listAllAccounts?(): Promise<AccountAdminRecord[]>;   // every status; adds status, mustChangePassword, lastLoginAt, lockedUntil, createdAt
setAccountStatus?(username: string, status: 'active' | 'locked' | 'deleted'): Promise<void>;
setMustChangePassword?(username: string, value: boolean): Promise<void>;
recordLoginSuccess?(username: string, at: Date): Promise<void>;          // last_login_at = at, failed_login_count = 0, locked_until = null
recordLoginFailure?(username: string, at: Date): Promise<{ failedCount: number; lockedUntil: Date | null }>;
listSessions?(): Promise<SessionAdminRecord[]>;      // not expired
touchSessions?(seen: Array<{ token: string; at: number }>): Promise<void>;
createSession(username: string, meta?: { ip?: string | null; machineName?: string | null; userAgent?: string | null; viewAsBy?: string | null; ttlMs?: number }): Promise<AuthSessionRecord>;
```
`listAccounts()` keeps returning only `active` accounts, so a locked or deleted account has no
valid session and cannot log in. `saveAccounts` must not turn a `locked` row into `deleted`
(`DEACTIVATE_MISSING_AUTH_ACCOUNTS_SQL` already touches only `active` rows) and must not
overwrite the four new account columns. Every lookup that must also find a locked or deleted
account (the admin list, the account panel, PATCH of `status`, restore, the login checks 1 and 2
of section 4.3) goes through `listAllAccounts`. Role, name and permissions of a locked account
can be edited; a deleted account answers 404 to everything except restore. When the store has
no implementation of an optional member (SQLite mode), the feature that needs it is skipped:
no lockout, no last login, no forced password change.

### 4.3 Login (**Fixed**)
`LOCK_AFTER = 10`, `LOCK_MINUTES = 5`. Order of checks in `authService.login`:

| # | Condition | Answer | Event (`system_events`, 6.1) |
|---|---|---|---|
| 1 | username unknown or account `deleted` | 401 `invalid_credentials`, `Sai tên đăng nhập hoặc mật khẩu.` | `auth` / `login.failed`, actor null, payload `{ username }` |
| 2 | account `locked` | 403 `account_locked`, `Tài khoản đã bị khóa. Liên hệ quản trị viên.` | `login.failed` |
| 3 | `locked_until` in the future | 429 `login_locked`, `Tài khoản tạm khóa vì nhập sai mật khẩu 10 lần. Thử lại sau {m} phút.` ({m} = minutes left, rounded up, at least 1); body also carries `retryAfterSeconds` | none |
| 4 | wrong password, count after this try < 10 | 401 `invalid_credentials`, `Sai tên đăng nhập hoặc mật khẩu. Còn {n} lần thử, sau đó tài khoản tạm khóa 5 phút.` ({n} = 10 − count) | `login.failed` |
| 5 | wrong password, count after this try = 10 | 429 `login_locked`, sentence of row 3 with {m} = 5; `locked_until = now + 5 min`, count reset to 0 | `login.locked` |
| 6 | correct password | 200; `recordLoginSuccess`; session created with network meta (7.1); response and `GET /auth/session` gain `mustChangePassword` | `login.ok` |

A login no longer calls `deleteSessionsForUser` (L5). Logout records `auth` / `logout`.
`SESSION_TTL_MS` stays 7 days.

### 4.4 Temporary passwords and forced change (**Fixed**)
- `generateTemporaryPassword()`: `Kpi-xxxx-xxxx`, x from `abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789`
  drawn with `crypto.randomInt`; regenerate until the 8 drawn characters hold a lower-case
  letter, an upper-case letter and a digit.
- `POST /auth/accounts`: `password` becomes optional. Absent: generate; the response adds
  `temporaryPassword`. Either way `must_change_password = true`.
- `POST /auth/accounts/:username/password`: same optional `password`, `must_change_password =
  true`, all sessions of the account are deleted, event `account` / `password.reset`.
- `POST /auth/password/change` clears the flag, event `auth` / `password.changed`.
- Client: when the session says `mustChangePassword`, `ChangePasswordDialog` opens in forced mode:
  no close button, Escape and outside click do nothing, a secondary button "Đăng xuất". Text 10.8.

### 4.5 Account API changes (**Fixed**; keep the response envelope the controller uses today)
| Route | Change |
|---|---|
| `PATCH /auth/accounts/:username` | accepts `status: 'active' | 'locked'`; locking deletes the account's sessions; guards 3.4; events `account` / `locked`, `unlocked`, `role`, `permissions` (payload `{ added: string[], removed: string[] }`), `profile` |
| `DELETE /auth/accounts/:username` | soft delete as today + guards + event `deleted` |
| `POST /auth/accounts/:username/restore` | new; status `deleted → active`; 404 when the account is not deleted; event `restored` |
| `GET /auth/accounts` | unchanged (active accounts) |

### 4.6 View-as (Đ7, T11) (**Fixed**)
- Cookie `kpi_view_as` (httpOnly, same flags as `kpi_session`, 30 minutes).
- `getSessionTokenFromRequest(req)` returns the `kpi_view_as` value when the cookie is present
  and not empty, else `kpi_session`. This is the only change to session resolution.
- `POST /api/v4/admin/view-as { username }`: needs `accountManage` on the real session (read
  `kpi_session` directly); refuses when a view-as cookie is already present (409
  `view_as_active`), when the target is the actor (409 `self_forbidden`) or is not `active` (404
  `not_found`); creates a session for the target with `viewAsBy = actor`, `ttlMs = 30 min`; sets
  the cookie; event `account` / `view_as.start`.
- `POST /api/v4/admin/view-as/stop`: deletes that session, clears the cookie, event
  `view_as.stop` with actor = the session's `view_as_by`. Always 200.
- Guard `viewAsWriteGuard` (global, 7.3 order): a request that carries a non-empty `kpi_view_as`
  cookie and whose method is not GET, HEAD or OPTIONS is refused with 403 `view_as_read_only`,
  `Đang xem thử với quyền của tài khoản khác nên không lưu được. Bấm "Thoát xem thử" để làm việc bình thường.`
  The only exception is `POST /api/v4/admin/view-as/stop`.
- Stale cookie: when `GET /auth/session` receives a non-empty `kpi_view_as` cookie whose session
  is missing or expired, it clears that cookie in the response and answers for the real
  `kpi_session`. The client reloads the session once after any 403 `view_as_read_only`, so a
  view-as that ended on the server (30 minutes passed, the target was locked) ends on screen too.
- `GET /auth/session` adds `viewAs: { username, name } | null` (from the session's
  `view_as_by`: the account being viewed is the session user; `viewAs` names that user, and the
  response field `viewAsBy` names the administrator).
- Client: `ViewAsBanner` above the page frame while `viewAs` is set (text 10.9); a 403
  `view_as_read_only` shows its message as an error toast.

## 5. Status view

### 5.1 `GET /api/v4/admin/overview` (**Fixed** shape; one request renders the whole view)
Permission: `status` rule of 2.1. Every sub-read runs in parallel; a sub-read that throws puts
`null` in its field and the field name in `degraded: string[]` (the view shows 10.2 `partRow`).
```ts
{ ok: true, generatedAt: string, degraded: string[],
  headline: { level: 'ok' | 'incident', incidents: number, todos: number },
  sync: { supported: boolean, enabled: boolean, health: 'ok' | 'failing' | 'never' | 'off' | 'unsupported',
          lastSuccessAt: string, lastAttemptAt: string, nextRunAt: string | null,
          consecutiveFailures: number, lastError: string } | null,
  backup: { enabled: boolean, lastSuccessAt: string | null, lastFailureAt: string | null,
            lastError: string | null, nextRunAt: string | null } | null,
  counts: { declarations: number, slips: number, mstAssignments: number, staff: number,
            accountsActive: number, accountsLocked: number } | null,
  activityToday: { events: number, actors: number } | null,
  todos: Array<{ id: string, level: 'incident' | 'todo', text: string,
                 action: { label: string, href: string, requires: string[] } | null }>,
  recentImports: Array<{ at: string, source: 'file' | 'ecus', actor: string, summary: string, failed: boolean }>,
  recentActivity: LogItem[],            // 6 newest items of section 6.3
  database: { ok: boolean, latencyMs: number, sizeBytes: number, schemaVersion: number } | null,
  server: { startedAt: string, response: { avgMs: number, maxMs: number, samples: number } },
  publicViewer: { enabled: boolean } }
```
The client hides `action` when the viewer holds none of `action.requires` (`accountManage`
always counts). For a viewer without `accountManage` (L10) the server leaves out the todo
`new-machine-login`, and `recentActivity` follows the visibility rule of section 6.3. `sync` reuses the state behind `GET /api/v4/declarations/sync/status`
(`ecusAutoSyncRoutes.ts`): build-v4-app passes the same `EcusAutoSyncService` instance to the
admin router as a port `readSyncStatus()`; do not copy its logic. `publicViewer.enabled` reads
the same switch as `server-v4/src/modules/auth/publicViewer.ts`.

### 5.2 Todo rules (**Fixed** ids, order, texts; a rule with count 0 is omitted)
`{n}` formatted with `vi-VN` grouping. Lists of names show at most 3, then `và {k} khác`.

| Order | id | level | Count | Text | Action label, href, requires |
|---|---|---|---|---|---|
| 1 | `sync-failing` | incident | `sync.consecutiveFailures >= 3` | `Đồng bộ ECUS lỗi {n} lần liên tiếp. Lần cuối {HH:mm dd/mm/yyyy}: {lastError}` | `Mở cài đặt đồng bộ`, `?tab=import&importTab=settings`, `syncManage` |
| 2 | `backup-stale` | incident | backups enabled and (never succeeded and settings older than 24 h, or last success older than 48 h) | `{d} ngày chưa sao lưu được dữ liệu` + (`: {lastError}` when set); {d} = full days since the last success, at least 1 | `Mở mục Sao lưu`, `?tab=admin&view=backup`, `dataHealthManage` |
| 3 | `decl-no-staff` | todo | declarations not deleted with empty `staff_name_snapshot` | `{n} tờ khai chưa gán nhân viên` | `Mở danh sách tờ khai`, `?tab=import&importTab=list&range=all&flags=noStaff`, `importEdit` |
| 4 | `mst-unassigned` | todo | MST rows with neither import nor export assignee (read `postgresMstAssignmentsStore.ts` for the columns) | `{n} MST chưa có người phụ trách` | `Gán MST`, `?tab=mst-hq`, `mstEdit` |
| 5 | `slips-pending` | todo | `kpi_adjustments` with `status = 'pending'` and `deleted_at IS NULL` | `{n} phiếu điểm chờ duyệt` | `Duyệt phiếu`, `?tab=adjustments&status=pending`, `adjustApprove` |
| 6 | `decl-duplicate` | todo | number of `declaration_no` values held by more than one non-deleted row | `{n} nhóm tờ khai trùng số` | `Xem tờ khai trùng`, `?tab=import&importTab=list&range=all&flags=duplicate`, `importEdit` |
| 7 | `unknown-type-codes` | todo | codes returned by the service behind `GET /api/v4/kpi-rules/unknown-type-codes` (port `readUnknownTypeCodes()`) | `{n} loại hình chưa có trong quy tắc KPI: {codes}` | `Thêm vào quy tắc`, `?tab=rules`, `rulesEdit` |
| 8 | `staff-no-account` (Đ1) | todo | staff currently in a team (read `postgresTeamsStore.ts`) with no `active` or `locked` account whose `member_id` is theirs | `{n} nhân viên trong Tổ đội chưa có tài khoản: {names}` | `Tạo tài khoản`, `?tab=admin&view=accounts&create=1`, `accountManage` |
| 9 | `account-departed` (Đ2) | todo | `active` accounts whose linked staff member has left | `{n} tài khoản gắn với nhân viên đã nghỉ: {usernames}` | `Xem tài khoản`, `?tab=admin&view=accounts`, `accountManage` |
| 10 | `account-stale` (Đ2) | todo | `active` accounts with `last_login_at` older than 90 days, or never logged in and `created_at` older than 90 days | `{n} tài khoản 90 ngày chưa đăng nhập: {usernames}` | `Xem tài khoản`, `?tab=admin&view=accounts`, `accountManage` |
| 11 | `new-machine-login` (Đ3) | todo | `login.ok` events of the last 24 h whose (actor, ip) pair has no earlier `login.ok` event, when the account has at least one earlier `login.ok` | `{n} máy lạ đăng nhập lần đầu: {ip hoặc tên máy}, tài khoản {username}` (first pair; more than one: append ` và {k} lần khác`) | `Xem truy cập`, `?tab=admin&view=access&mode=logins`, `accountManage` |
| 12+ | `check-…` (5.4) | todo | findings of the nightly check | texts of 5.4 | as 5.4 |

`headline.level` is `incident` when a row has level `incident`. Each rule is one small function
`(deps) => Promise<Todo | null>` in `server-v4/src/modules/admin/todos/`; a rule that throws is
skipped and its id is added to `degraded`.

### 5.3 Server metrics (Đ4) (**Fixed**)
`responseTimer` middleware: for every request under `/api/` except paths ending in `/stream`,
measure the time until `finish`; keep 60 one-minute buckets `{ count, sumMs, maxMs }` in memory.
`server.response` = totals of the buckets of the last 60 minutes (`avgMs` rounded, 0 when no
sample). `database.latencyMs` = duration of `SELECT 1`; `sizeBytes` =
`pg_database_size(current_database())`; `schemaVersion` = highest applied migration.

### 5.4 Nightly data check (Đ6) (**Fixed**)
Runs every day at 02:30 (node-cron, already used by the server) and on
`POST /api/v4/admin/check/run` (`status` permission). The result is stored in
`config_documents` under `admin_data_check_v1`: `{ ranAt, findings: [{ id, count, sample: string[] }] }`.
The overview reads the stored result only.

| id | Count | Text | Action |
|---|---|---|---|
| `check-mst-departed` | MST rows whose current assignee has left the company | `{n} MST đang gán cho nhân viên đã nghỉ` | `Gán MST`, `?tab=mst-hq`, `mstEdit` |
| `check-decl-unknown-staff` | non-deleted declarations of the last 90 days whose `staff_name_snapshot` is not empty and equals no staff name or alias in Tổ đội | `{n} tờ khai gán cho người không có trong Tổ đội: {names}` | `Mở danh sách tờ khai`, `?tab=import&importTab=list&range=all`, `importEdit` |
| `check-slips-departed` | pending point slips of a staff member who has left | `{n} phiếu điểm chờ duyệt của nhân viên đã nghỉ` | `Duyệt phiếu`, `?tab=adjustments&status=pending`, `adjustApprove` |

"Has left" = `team_members.left_on` is set and not after today (Asia/Ho_Chi_Minh); names and
aliases are `team_members.full_name` and `team_members.aliases`; "currently in a team" = a
`team_memberships` row whose `valid_during` contains today. Read the teams schema
(`postgresTeamsStore.ts`, `postgresTeamCommandsStore.ts`) for the details
and aliases; reuse an existing helper when one exists.

### 5.5 `GET /api/v4/admin/inbox` (bell, T15) (**Fixed**)
Any logged-in user; a guest gets 401 and the client never calls it for a guest.
`{ ok: true, items: Array<{ id, level, text, action }>, count }`. Items: the incidents of 5.2
when the user may open `status`; `new-machine-login` and `account-departed` when the user holds
`accountManage`. Other users get `items: []`. The client calls it only when
`resolveAdminViews(permissions).length > 0`.

## 6. Log

### 6.1 `system_events` (migration 028) (**Fixed**)
```sql
CREATE TABLE IF NOT EXISTS system_events (
  id BIGSERIAL PRIMARY KEY,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  area TEXT NOT NULL,            -- auth | account | backup | access
  action TEXT NOT NULL,
  actor_username TEXT NULL,      -- null = system or unknown user
  subject TEXT NULL,             -- username, machine ip or backup id the event is about
  summary TEXT NOT NULL,         -- Vietnamese sentence of the table below
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip TEXT NULL, machine_name TEXT NULL, user_agent TEXT NULL
);
CREATE INDEX IF NOT EXISTS idx_system_events_occurred_at ON system_events (occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_system_events_area ON system_events (area, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_events_actor ON system_events (actor_username, occurred_at DESC);
```
`SystemEventWriter.record(event)` (`server-v4/src/modules/admin/systemEvents.ts`) never throws:
on failure it logs with `console.error` and returns. Routers receive it as an optional port.

| area / action | summary |
|---|---|
| auth / login.ok | `Đăng nhập` |
| auth / login.failed | `Đăng nhập sai mật khẩu` |
| auth / login.locked | `Tài khoản tạm khóa 5 phút vì nhập sai mật khẩu 10 lần` |
| auth / logout | `Đăng xuất` |
| auth / password.changed | `Tự đổi mật khẩu` |
| account / created | `Tạo tài khoản {u}, vai trò {vai trò}` |
| account / role | `Đổi vai trò của {u}: {cũ} thành {mới}` |
| account / permissions | `Đổi quyền của {u}: thêm {a}, bớt {b}` |
| account / profile | `Sửa thông tin tài khoản {u}` |
| account / locked, unlocked, deleted, restored | `Khóa tài khoản {u}`, `Mở khóa tài khoản {u}`, `Xóa tài khoản {u}`, `Khôi phục tài khoản {u}` |
| account / password.reset | `Đặt lại mật khẩu cho {u}` |
| account / session.revoked | `Đăng xuất {u} khỏi máy {máy}` |
| account / view_as.start, view_as.stop | `Xem thử với quyền của {u}`, `Thoát xem thử quyền của {u}` |
| backup / created | `Sao lưu {kiểu} xong, {dung lượng}` |
| backup / failed | `Sao lưu {kiểu} lỗi: {lý do}` |
| backup / restored | `Khôi phục dữ liệu về bản {HH:mm dd/mm/yyyy}` |
| backup / restore.failed | `Khôi phục dữ liệu lỗi, dữ liệu giữ nguyên: {lý do}` |
| backup / restore.undone | `Hoàn tác khôi phục` |
| backup / downloaded | `Tải bản sao lưu {HH:mm dd/mm/yyyy}` |
| backup / settings | `Đổi lịch sao lưu` |
| access / machine.named | `Đặt tên máy {ip}: {tên}` |
| access / machine.blocked, machine.unblocked | `Chặn máy {máy}`, `Bỏ chặn máy {máy}` |

`{kiểu}`: `tự động`, `thủ công`, `trước khi khôi phục`, `sau nâng cấp`, `tải lên`. `{máy}` = label,
else network name, else IP.

### 6.2 Log sources (**Fixed** mapping; one file per source in `server-v4/src/modules/admin/logSources/`)
Each source exports `fetchPage({ before, limit, filters }): Promise<LogItem[]>`: its own rows,
already filtered, newest first, at most `limit`. Before writing a source read the code that
writes its table (named in the last column) and take the payload keys from there; the keys
below were seen on the test stack on 2026-12-14.

| Source id | Table | Area id, label | Summary by type | Subject (label, href) | Writer to read |
|---|---|---|---|---|---|
| `decl` | `declaration_events` | `declarations`, Tờ khai | `manual_patch`: `Sửa tay tờ khai {số}`; `delete.soft`: `Xóa tờ khai {số}`; `delete.hard`: `Xóa vĩnh viễn tờ khai {số}`; `restore`: `Khôi phục tờ khai {số}`; `mst_reapply`: `Áp dụng lại gán MST cho tờ khai {số}`; `operator_auto`: `Tự chuyển tờ khai cho {afterStaff} theo người khai ECUS`; `operator_decision`: `Chốt người phụ trách tờ khai: {afterStaff}`; other: `Thay đổi tờ khai` | `Tờ khai {số}`, `?tab=import&importTab=list&range=all&q={số}`; no href for `delete.hard` | `postgresDeclarationsStore.ts`, `postgresDeclarationLifecycleStore.ts`, `postgresEcusOperatorsStore.ts` |
| `mst` | `mst_assignment_events` | `mst`, Gán MST | `create` with `field = origin` and `to` starting `import:`: `Tự thêm MST {mst} từ dữ liệu nhập`; other `create`: `Thêm MST {mst}`; `update`: `Đổi {mục} của MST {mst}`; `delete`: `Bỏ {mục} của MST {mst}` | `MST {mst}`, `?tab=mst-hq&q={mst}` | `postgresMstAssignmentsStore.ts` |
| `agency` | `tax_code_agency_binding_events` | `mst` | `Đổi đại lý hải quan của MST {tax_code}` | as `mst` | `postgresHqAgenciesStore.ts` |
| `team` | `team_events` | `teams`, Tổ đội | `member_added`: `Thêm {name} vào {teamName}`; `member_moved`: `Chuyển {name} từ {fromTeam} sang {toTeam}`; `member_left`: `Cho {name} nghỉ`; `member_removed`: `Xóa {name} khỏi {teamName}`; `member_updated`: `Sửa thông tin {name}`; `lead_changed`: `Đổi trưởng tổ {teamName}`; `team_created`: `Tạo tổ {name}`; `team_removed`: `Xóa tổ {name}`; other: `Thay đổi tổ đội` | name of the person or team, `?tab=teams` | `postgresTeamCommandsStore.ts` |
| `rule` | `kpi_rule_set_history` | `rules`, Quy tắc KPI | `save`: `Lưu bộ quy tắc {name}, phiên bản {rule_version}`; `restore`: `Khôi phục bộ quy tắc {name} về phiên bản {rule_version}`; `restore_collection`: `Khôi phục toàn bộ bộ quy tắc` | `Bộ quy tắc {name}`, `?tab=rules` | `postgresKpiRulesStore.ts` |
| `slip` | elements of `kpi_adjustments.history_jsonb` | `adjustments`, Điểm cộng trừ | `create`: `Tạo phiếu điểm cho {nhân viên}`; `update`: `Sửa phiếu điểm của {nhân viên}`; `delete`: `Xóa phiếu điểm của {nhân viên}`; `status.approved`: `Duyệt phiếu điểm của {nhân viên}`; `status.rejected`: `Từ chối phiếu điểm của {nhân viên}`; `status.pending`: `Chuyển phiếu điểm của {nhân viên} về chờ duyệt` | `Phiếu điểm tháng {mm/yyyy}`, `?tab=adjustments&month={yyyy-mm}` | `postgresKpiAdjustmentsStore.ts` |
| `job` | `import_jobs` with status `completed` or `failed` | `import`, Nhập dữ liệu | file, completed: `Nhập file {file_name}: thêm {imported}, cập nhật {updated}`; ECUS, completed: `Đồng bộ ECUS: thêm {imported}, cập nhật {updated}`; failed: `Nhập file {file_name} lỗi` or `Đồng bộ ECUS lỗi` | `Lịch sử nhập`, `?tab=import&importTab=history` | `postgresDeclarationsImportJobStore.ts` |
| `export` | `reporting_projections` row `kpi_reporting_export_audit_v1`, array `payload.entries` | `export`, Xuất báo cáo | `Xuất Excel {filename}` | `Báo cáo KPI`, `?tab=reports` | `reportingRuntime.ts` |
| `sys` | `system_events` | `auth` and `account`: `accounts`, Tài khoản; `backup`: `backup`, Sao lưu; `access`: `access`, Truy cập | stored `summary` | `Tài khoản {subject}`, `?tab=admin&view=accounts&account={subject}` for area `account`; none otherwise | 6.1 |

`{mục}` for `mst`: `person_import` → `người phụ trách nhập`, `person_export` → `người phụ trách
xuất`, `team` → `tổ`, `company` → `tên doanh nghiệp`, anything else → `thông tin`. `{số}` = the
part of `payload.key` before the last `_`, or `payload.so_tk`. The time of a row: `occurred_at`
(`decl`, `mst`, `agency`, `team`, `sys`), `saved_at` (`rule`), `ts` (`slip`), `finished_at` else
`updated_at` (`job`), `createdAt` (`export`). The actor: the table's actor column
(`actor_username`, `actor`, `username`); `ecus-bridge-service`, `system`, empty → `Hệ thống`.

### 6.3 Merge and API (**Fixed**)
```ts
type LogItem = { id: string,            // '<source>:<row id>' ; slip: 'slip:<adjustment id>:<history id>'
  at: string, actor: string | null, actorName: string,   // display name of the account, else the username, else 'Hệ thống'
  area: string, areaLabel: string, summary: string,
  subject: { label: string, href: string | null } | null };
```
Visibility (L10), applied on the server in the list, the detail, the CSV and `recentActivity`:
for a caller without `accountManage`, items of the `sys` source with area `auth` or `access` are
not returned (the detail answers 404 for them), and no detail carries the facts `Máy` and
`Trình duyệt` (also not for an export). Everything else is the same for every caller.

`mergeLogPages(pages: LogItem[][], limit)`: pure function; sort by `at` descending then `id`
descending, return the first `limit` items. `GET /api/v4/admin/log`:
query `q`, `area`, `actor`, `from`, `to` (yyyy-mm-dd, inclusive, Asia/Ho_Chi_Minh days),
`before` (cursor `<at>|<id>` of the last item of the previous page), `limit` (default 50, max 100).
The service asks every source that can match `area` for `limit + 1` rows older than `before`,
merges, returns `{ ok, items, nextBefore }` (`nextBefore` null when fewer than `limit + 1` rows
came back). `q` is applied by each source in SQL with `ILIKE '%q%'` on its actor column and
`payload::text` (or its own text columns); `q` shorter than 2 characters is ignored. `actor` is
an exact username match (`Hệ thống` is sent as `system`). Permission: `log` rule of 2.1.

`GET /api/v4/admin/log/detail?id=`: `{ ok, item: LogItem & { changes: Array<{ label, before, after }>, facts: Array<{ label, value }> } }`.
`changes` come from `payload.changes` (`decl`, `team`), from `from`/`to` (`mst`, `agency`,
`team lead_changed`, `member_moved`), from `payload.added`/`removed` (`sys account/permissions`,
labels of 3.1, before `Không` / after `Có` and the reverse). `facts`: reason of a delete, range
and counters of a job, period, rule set, `shortSignature` (label `Mã xác thực file`) and machine
of an export, machine and browser of a `sys` event. Field names shown to the user: translate the
known declaration fields (`nhan_vien` Nhân viên, `team` Tổ đội, `agency` Đại lý, `mst` MST,
`cong_ty` Doanh nghiệp, `loai_hinh` Loại hình, `date` Ngày tờ khai, `licenses` Số giấy phép);
unknown fields show their raw name. 404 `not_found` when the id does not exist.

`GET /api/v4/admin/log/export`: same filters, no cursor, at most 5,000 rows, CSV with UTF-8 BOM,
columns `Thời gian;Người thực hiện;Khu vực;Việc đã làm;Đối tượng`, file name
`nhat-ky-{yyyymmdd-HHmm}.csv`.

## 7. Access monitoring

### 7.1 Client network identity (T13) (**Fixed**; `server-v4/src/http/clientNetwork.ts`)
```ts
readClientNetwork(req): { ip: string, userAgent: string }
describeUserAgent(ua: string): string        // 'Chrome trên Windows'
normalizeIp(value): string                    // '::ffff:10.0.0.5' → '10.0.0.5'; '::1' → '127.0.0.1'
isLoopback(ip): boolean
```
`ip`: when the socket peer is loopback or listed in the env `KPI_TRUSTED_PROXIES` (comma
separated), the first address of `X-Forwarded-For`, else `X-Real-IP`, else the peer; otherwise
the peer. `describeUserAgent`: browser = first match of `Edg/` Edge, `OPR/` Opera, `Firefox/`
Firefox, `Chrome/` Chrome, `Safari/` Safari, else `Trình duyệt khác`; system = first match of
`Windows` Windows, `Android` Android, `iPhone|iPad` iOS, `Mac OS X` macOS, `Linux` Linux, else
`hệ điều hành khác`; result `{browser} trên {system}`; empty input → `Không rõ`.
`reportingRuntime.ts` (`:680-690`) switches to `readClientNetwork`. In `vite.config.js` add
`xfwd: true` to the `/api` proxy entry (and to the `preview.proxy` entry when one exists).

Machine name: `resolveMachineName(ip)` = `dns.promises.reverse(ip)` with a 1,500 ms timeout,
first name, part before the first dot, upper case; any failure → null. Results are cached in
memory for 24 h (also the failures). Never awaited on a request path.

### 7.2 Tables (migration 028) (**Fixed**)
```sql
CREATE TABLE IF NOT EXISTS access_machines (
  ip TEXT PRIMARY KEY, machine_name TEXT NULL, label TEXT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_username TEXT NULL, user_agent TEXT NULL,
  blocked BOOLEAN NOT NULL DEFAULT FALSE, blocked_at TIMESTAMPTZ NULL, blocked_by TEXT NULL );
CREATE TABLE IF NOT EXISTS access_daily (
  day DATE NOT NULL, ip TEXT NOT NULL, hits INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ip) );
```

### 7.3 Global middlewares (**Fixed** order in `build-v4-app.ts`; none of them queries the database on a request)
`helmet`, `cors`, **`machineBlockGuard`**, `gzipJsonResponses`, body parsers, `createCsrfProtection`,
**`viewAsWriteGuard`** (4.6), **`maintenanceWriteGuard`** (8.5), **`accessTracker`**,
**`responseTimer`** (5.3), `apiVersionHeaders`, then the routers as today.
- `machineBlockGuard`: an in-memory `Set` of blocked IPs, loaded at start, reloaded after every
  block or unblock and every 60 s. A request from a blocked IP gets 403 `machine_blocked`,
  `Máy này đã bị chặn truy cập hệ thống KPI. Liên hệ quản trị viên.`
- `accessTracker`: for every request under `/api/` except `/api/v4/health`, add to an in-memory
  map by IP `{ hits, lastSeenAt, userAgent, token }` (`token` = the `kpi_session` cookie value,
  may be empty). Every 30 s and on dispose, one flush: upsert `access_machines` (insert sets
  `first_seen_at`; `last_username` from `auth_sessions` joined by token, unchanged when there is
  no token), add to `access_daily` (day in Asia/Ho_Chi_Minh), `touchSessions`, and start
  `resolveMachineName` for IPs whose `machine_name` is null. A failed flush keeps the data for
  the next one (cap the map at 5,000 IPs).

In SQLite mode none of the four new middlewares is installed.

### 7.4 API (**Fixed**)
Read rule and write rule: `accountManage` (L10).

| Route | Answer |
|---|---|
| `GET /api/v4/admin/access` | `{ ok, summary: { sessions, machinesToday, failedLoginsToday, newMachines }, forwarding: { ok: boolean }, sessions: Session[], machines: Machine[] }` |
| `GET /api/v4/admin/access/logins?before=&limit=` | `{ ok, items: Array<{ id, at, username, result: 'ok' | 'failed' | 'locked' | 'logout', ip, machineName, machineLabel, userAgentLabel }>, nextBefore }` from `system_events` area `auth` |
| `DELETE /api/v4/admin/sessions/:id` | ends the session; 409 `self_forbidden` for the caller's own current session (`Không tự đăng xuất phiên đang dùng ở đây. Dùng "Đăng xuất" trong menu tài khoản.`); event `session.revoked` |
| `PATCH /api/v4/admin/machines/:ip` `{ label?: string, blocked?: boolean }` | label at most 60 characters, empty string clears it; block rules below; events `machine.named`, `machine.blocked`, `machine.unblocked` |

`Session`: `{ id, username, name, ip, machineName, machineLabel, userAgentLabel, createdAt, lastSeenAt, current: boolean, viewAsBy: string | null }`; `id` = first 16 hex characters of
sha256(token); the token itself never leaves the server. `Machine`: `{ ip, machineName, label, firstSeenAt, lastSeenAt, lastUsername, lastUserName, userAgentLabel, hitsToday, isNew, blocked }`;
`isNew` = `first_seen_at` within 24 h; `lastUserName` = display name, `Khách (không đăng nhập)`
when `last_username` is null. Machines are sorted by `lastSeenAt` descending, at most 500.

Block rules (T12): 409 `block_forbidden` with the sentence, in this order: the IP is loopback
(`Không chặn được chính máy chủ.`); the IP equals the caller's (`Không chặn được máy bạn đang dùng.`);
`forwarding.ok` is false (`Chưa chặn được vì hệ thống chưa nhận được địa chỉ máy thật.`).

### 7.5 Forwarding check (F19) (**Fixed**)
`forwarding.ok` is false when today's `access_daily` holds exactly one IP, that IP is loopback,
and at least two different usernames have a session with `last_seen_at` today. The view then
shows 10.5 `forwardingWarning` and disables "Chặn máy".

### 7.6 Blocked machine on the client
`fetchWithAuth` (read `src/auth/localAuth.js` first): a 403 whose error code is `machine_blocked`
sets an app-level state that renders `MachineBlockedScreen` (text 10.9) instead of the shell.

## 8. Backup and restore

All files in `server-v4/src/modules/admin/backup/`. PostgreSQL only.

### 8.1 Settings and files (**Fixed**)
Settings document in `config_documents`, key `backup_settings_v1`:
`{ enabled: true, time: '03:00', keep: 14, directory: null, lastSchemaVersion: number | null, lastRestore: { at, backupId, undoId, actor } | null }`.
Directory: `directory`, else env `KPI_BACKUP_DIR`, else `<cwd>/data/backups-v4`; created when
missing. File name `kpi-{yyyyMMdd}-{HHmmss}-{kind}.kpibak` (server local time); `kind` is one of
`auto`, `manual`, `prerestore`, `upgrade`, `upload`. A backup id is its file name and must match
`^kpi-\d{8}-\d{6}-(auto|manual|prerestore|upgrade|upload)\.kpibak$` (anything else: 400
`invalid_request`; never join an unchecked name to a path).

File content = gzip of UTF-8 text lines:
- line 1 header: `{"format":"kpibak","version":1,"createdAt":"<ISO>","kind":"…","actor":"…","schemaVersion":<n>,"sha256":"<hex of everything after line 1>","tables":[{"name":"…","rows":<n>}]}`
- one line per table: `{"table":"<name>","rows":<raw text>}` where `<raw text>` is the text
  PostgreSQL returned for `SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb)::text FROM "<name>" t`.
  The raw text is written and later sent back as a string; it is never `JSON.parse`d (numbers
  must not pass through JavaScript numbers).

Tables in a backup: every base table of schema `public` except `_migrations`,
`_cutover_backfill_checkpoint`, `auth_sessions`. All SELECTs run in one
`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY` transaction.

### 8.2 When backups run (**Fixed**)
- Schedule: node-cron, every day at `time`, kind `auto`. After each successful `auto` backup
  prune: keep the `keep` newest `auto` files, the 5 newest `prerestore`, the 3 newest `upgrade`;
  never delete `manual` or `upload`.
- At server start, 10 s after listen: when `lastSchemaVersion` differs from the current schema
  version, write a backup of kind `upgrade` and store the version (T6).
- Every backup records `backup` / `created` or `failed`. Only one backup or restore runs at a
  time; a second request gets 409 `backup_busy`, `Đang có một lượt sao lưu hoặc khôi phục chạy. Đợi xong rồi thử lại.`

### 8.3 API (**Fixed**; permission `backup` rule of 2.1)
| Route | Answer |
|---|---|
| `GET /api/v4/admin/backups` | `{ ok, settings: { enabled, time, keep, directory }, nextRunAt, lastRestore, schemaVersion, items: Array<{ id, createdAt, kind, actor, sizeBytes, rows, schemaVersion, restorable: boolean }> }`, newest first; `restorable` = same schema version |
| `POST /api/v4/admin/backups` | runs a `manual` backup, answers the new item |
| `PUT /api/v4/admin/backups/settings` `{ enabled, time, keep, directory }` | `time` `HH:mm`; `keep` one of 7, 14, 30, 60; `directory` must be writable (write and delete a probe file), else 400 `directory_not_writable`, `Thư mục này không ghi được. Chọn thư mục khác.` |
| `GET /api/v4/admin/backups/:id/download` | the file, `Content-Disposition: attachment`; event `downloaded` |
| `POST /api/v4/admin/backups/upload` | body `application/octet-stream`, at most 64 MB (route-level `express.raw`); validates 8.4 steps 1–2; stores it as kind `upload`; answers the item |
| `POST /api/v4/admin/backups/:id/restore-preview` | `{ ok, valid: boolean, reason: string | null, createdAt, rows: Array<{ label, current, after }>, otherTablesDiffer: number }` |
| `POST /api/v4/admin/backups/:id/restore` `{ confirm, password }` | runs 8.4; `{ ok, restoredFrom, undoId }` |
| `POST /api/v4/admin/backups/undo-restore` | restores `lastRestore.undoId` through 8.4 without step 3, then clears `lastRestore`; 409 `nothing_to_undo` when unset |

`rows` of the preview, in this order with these labels: `declarations` Tờ khai,
`kpi_adjustments` Phiếu điểm, `mst_assignments` MST đã gán, `auth_accounts` Tài khoản,
`team_members` Nhân viên, `teams` Tổ, `kpi_rule_sets` Bộ quy tắc KPI. `after` comes from the
header, `current` from `count(*)`. `otherTablesDiffer` = number of other tables whose counts differ.

### 8.4 Restore algorithm (T4, T5, T6) (**Fixed**; refuse at the first failing step)
1. Read and gunzip the file; line 1 must parse and have `format: 'kpibak'`, `version: 1`; the
   sha256 of the rest must equal `sha256`: else 400 `backup_invalid`, `File này không phải bản sao lưu của hệ thống hoặc đã hỏng.`
2. `schemaVersion` must equal the running schema version: else 409 `backup_version`,
   `Bản sao lưu này thuộc phiên bản cấu trúc dữ liệu khác nên không khôi phục trong ứng dụng được.`
3. `confirm` must be `KHOI PHUC` after trim and upper-casing (400 `confirm_required`,
   `Gõ KHOI PHUC để xác nhận.`), and `password` must be the caller's own password (403
   `wrong_password`, `Mật khẩu không đúng.`).
4. No import may be running: `import_jobs` with status `queued` or `running` updated in the last
   15 minutes → 409 `import_running`, `Đang có lượt nhập dữ liệu chạy. Đợi xong rồi khôi phục.`
5. Turn maintenance on (8.5). From here always turn it off in `finally`.
6. Write a backup of kind `prerestore`. If it fails: 500 `prerestore_failed`,
   `Không sao lưu được dữ liệu hiện tại nên chưa khôi phục gì cả.` and stop.
7. In one transaction on one client:
   a. read the base tables of `public`, the foreign keys, the insertable columns of each table
      (`is_generated = 'NEVER'` and `identity_generation IS DISTINCT FROM 'ALWAYS'`) and the
      serial columns (`column_default LIKE 'nextval(%'`);
   b. restore set = tables of the file that exist now, minus the T5 tables; exception:
      `system_events`, `access_machines`, `access_daily` are in the set when they are empty now
      and present in the file (restore onto a new server);
   c. keep in memory the current rows of `auth_sessions` and the current `config_documents` row
      `backup_settings_v1` (backup settings are never restored: the folder and the list of
      backups must stay those of the running system);
   d. empty the tables with `DELETE FROM "<t>"`: first `auth_sessions`, then the restore set
      in reverse dependency order (children before parents). Never TRUNCATE: the runtime role
      has no TRUNCATE privilege on 11 tables (F20);
   e. insert tables in foreign-key order (`sortTablesByDependency`, pure function, parents
      first; a cycle → abort with `restore_unsupported`):
      `INSERT INTO "<t>" (<cols>) SELECT <cols> FROM jsonb_populate_recordset(NULL::"<t>", $1::jsonb)`
      with `$1` = the raw text of the table's line;
   f. sequences, without `setval` (no privilege, F20): for every serial column read
      `max("<col>")` of the table and `last_value`, `is_called` of its sequence
      (`pg_get_serial_sequence`); `needed` = max − last_value + 1 when `is_called`, else
      max − last_value + 2, and 0 when the table is empty or the result is negative. When
      `needed` > 0 run `SELECT count(*) FROM (SELECT nextval('<seq>') FROM generate_series(1, <needed>)) s`.
      `needed` above 5,000,000 → abort with `restore_unsupported`. (Restoring a backup of the
      same database never needs this; it matters when a file is restored on another server.)
   g. put back the kept `backup_settings_v1` row (upsert), then insert the kept sessions whose
      `username` is an `active` account after the load;
   h. commit. Any error → rollback, event `restore.failed`, 500 `restore_failed`,
      `Khôi phục lỗi nên dữ liệu được giữ nguyên như trước. Lý do: {lý do}`.
8. After commit: store `lastRestore = { at, backupId, undoId: <prerestore id>, actor }` in the
   settings document, reload the blocked-IP set,
   record `backup` / `restored` (or `restore.undone` for the undo route).

Background jobs (ECUS auto sync, the backup schedule) are not paused: the busy lock of 8.2 stops
a second backup, and the row locks of the transaction make any other writer wait until the
commit. The runtime role needs nothing beyond SELECT, INSERT, UPDATE, DELETE on tables and
USAGE, SELECT on sequences.

### 8.5 Maintenance (**Fixed**)
An in-memory flag. While it is on, `maintenanceWriteGuard` refuses every request that is not
GET, HEAD or OPTIONS, except the two restore routes, with 503 `maintenance`,
`Hệ thống đang khôi phục dữ liệu, tạm thời chưa lưu được. Thử lại sau ít phút.`

## 9. Module wiring (**Fixed**)
`server-v4/src/modules/admin/admin.module.ts` (`id: 'admin'`, `basePath: '/api/v4/admin'`, route
groups listing every route of this file) added to `module-catalog.ts`; the modules `ai`,
`data-health`, `duplicate-policy`, `backup` are removed from the catalog, from `build-v4-app.ts`
(imports, options, branches), from `server-v4/src/index.ts` exports and from disk, with their
tests. Read `runtimeRouteCoverage.ts` and `tests/server-v4/moduleCatalog.test.js` and update what
they pin. `buildAdminRouter(domainModule, { pool, authStore, events, ports })`; `pool` is the
existing `declarationsPagePool` of `build-v4-app.ts` (do not create another pool); without a
pool every route answers 501 `postgres_only`, `Tính năng này chỉ có trên hệ thống PostgreSQL.`
`ports`: `readSyncStatus`, `readUnknownTypeCodes`, `isPublicViewerEnabled`, `schemaVersion`.
`buildAuthRouter` gains an optional third argument `{ events, readNetwork }`.
Route files stay under 300 lines: `adminRoutes.ts` (overview, inbox, check, search),
`adminLogRoutes.ts`, `adminAccessRoutes.ts`, `adminAccountsRoutes.ts`, `adminViewAsRoutes.ts`,
`backup/backupRoutes.ts`. Errors use one helper answering `{ ok: false, error: { code, message } }`.

`GET /api/v4/admin/accounts` (`accountManage`):
`{ ok, accounts: Array<{ username, name, role, roleLabel, status, memberId, memberName, teamName, permissions, permissionCount, extra: string[], missing: string[], lastLoginAt, mustChangePassword, lockedUntil, sessionCount }>, staffWithoutAccount: Array<{ memberId, name, teamName }>, holders: number }`;
`extra` / `missing` = keys granted beyond / missing from the role template.
`GET /api/v4/admin/accounts/:username`: the same account plus `sessions: Session[]` and
`recentActivity: LogItem[]` (10 newest log items with `actor` = the username).

## 10. Copy (**Fixed**, word for word; `adminCopy.js`)

Dates: `HH:mm dd/mm/yyyy`; today may read `HH:mm hôm nay`. Sizes: `4,2 MB`, `812 KB`. Relative
time for `lastSeenAt`: `Vừa xong` (< 1 min), `{n} phút trước`, `{n} giờ trước`, else the date.
`Không có` for an empty cell that needs a word.

### 10.1 Frame
Tabs: `Tình trạng hệ thống`, `Nhật ký`, `Truy cập`, `Tài khoản`, `Sao lưu`. Loading: `Đang tải…`.
Load error: `Không tải được dữ liệu. Kiểm tra mạng rồi bấm Tải lại.` with a button `Tải lại`.

### 10.2 Tình trạng hệ thống
`headlineOk`: `Hệ thống đang chạy bình thường.` · `headlineIncident`: `Có {n} sự cố cần xử lý ngay.`
· then `{n} việc cần xử lý.` · `updatedAt`: `Cập nhật lúc {giờ}` · button `Tải lại`.
Strip: `Đồng bộ ECUS` with value `Bình thường`, `Lỗi {n} lần`, `Chưa chạy lần nào`, `Đang tắt`,
`Không hỗ trợ`, and sub-line `lần cuối {giờ}`; `Việc cần xử lý`; `Bản sao lưu gần nhất` (value the
time, or `Chưa có`); `Thao tác hôm nay của {n} người`; `Tờ khai đang lưu`.
Sections: `Việc cần xử lý` (hint `Bấm nút để mở đúng trang, đúng bộ lọc`; badge `Sự cố`; empty
`Không có việc nào cần xử lý.`); `Hoạt động gần đây` (link `Xem tất cả trong Nhật ký`);
`Nguồn dữ liệu` (link `Xem lịch sử nhập`; rows `Đồng bộ ECUS`, `Lần thành công cuối`,
`Lần chạy kế tiếp`; table head `Lần nhập gần đây`, `Nguồn`, `Người chạy`, `Kết quả`; sources
`File Excel`, `ECUS`; badge `Lỗi`); `Kho dữ liệu` (rows `Kết nối` with `Bình thường, trả lời trong {n} mili giây`
or `Không kết nối được`; `Dung lượng`; `Đang lưu` with `{a} tờ khai, {b} phiếu điểm, {c} MST, {d} nhân viên`;
`Tài khoản` with `{a} đang dùng, {b} bị khóa`; `Tốc độ phản hồi` with
`Trung bình {a} mili giây, chậm nhất {b} mili giây trong 1 giờ qua` or `Chưa có số liệu`;
`Xem không cần đăng nhập` with `Đang bật, khách xem được báo cáo và danh sách, không sửa được gì`
or `Đang tắt`). Disclosure (only with `accountManage`): `Thông tin kỹ thuật (cho người cài đặt)`
with `Phiên bản cấu trúc dữ liệu`, `Máy chủ chạy từ`. `partRow`: `Không đọc được phần này. Bấm Tải lại.`
Button of the data check: `Kiểm tra lại dữ liệu`, running `Đang kiểm tra…`, done toast
`Đã kiểm tra xong dữ liệu.`

### 10.3 Nhật ký
Search placeholder `Tìm số tờ khai, MST, tên người, việc đã làm…`; selects `Mọi khu vực`,
`Mọi người`, `Hôm nay`, `7 ngày qua`, `30 ngày qua`, `Chọn khoảng ngày…`; buttons `Xóa bộ lọc`,
`Tải CSV`, `Tải thêm`. Table head `Thời gian`, `Người thực hiện`, `Khu vực`, `Việc đã làm`,
`Đối tượng`. Empty `Không có dòng nào khớp bộ lọc.` Footer
`Đang hiện {n} dòng mới nhất khớp bộ lọc. Nhật ký do máy chủ ghi, không ai sửa hay xóa được.`
Panel: title = area label; headings `Việc đã làm`, `Chi tiết thay đổi`; facts `Thời gian`,
`Người thực hiện`, `Đối tượng`; table head `Mục`, `Trước`, `Sau`; no changes:
`Không có chi tiết thay đổi.`; buttons `Mở {đối tượng}` and `Xem mọi việc của {người}`.

### 10.4 Tài khoản
Strip: `Đang dùng`, `Bị khóa`, `Đã xóa, khôi phục được`, `Người có quyền quản lý tài khoản`,
`Nhân viên chưa có tài khoản, bấm để tạo`. Toolbar: placeholder `Tìm tên đăng nhập, họ tên…`,
select `Mọi vai trò`, toggle `Theo tài khoản` / `Theo quyền`, primary `Thêm tài khoản`.
Table head: `Tên đăng nhập`, `Họ tên`, `Vai trò`, `Nhân viên KPI`, `Quyền`, `Đăng nhập gần nhất`,
`Trạng thái`. Cells: `{n}/17 quyền`; badge `thêm {a}, bớt {b} so với vai trò` (only the parts
above zero); `Chưa gắn`; `Không cần` (accounts holding `accountManage` without staff link);
`Chưa đăng nhập`; states `Đang dùng`, `Bị khóa`, `Đã xóa`; badge `Phải đổi mật khẩu`.
Footer `Bấm vào một dòng để xem quyền, hoạt động và các thao tác với tài khoản đó.` Empty
`Không có tài khoản nào khớp.` By permission: head `Nhóm`, `Quyền`, `Ai đang có quyền này`,
`Số người`; `Chưa ai có`; footer `Chỉ tính tài khoản đang dùng. Bấm vào tên để mở tài khoản đó.`
Panel: rows `Trạng thái`, `Đăng nhập gần nhất`, `Vai trò`, `Nhân viên KPI` (link `Đổi`);
`roleHint`: `Vai trò là chức danh và bộ quyền mẫu. Quyền thật của tài khoản là các ô đánh dấu bên dưới.`;
heading `Quyền ({n}/17)`; link `Đặt lại theo vai trò {vai trò}`; badges `Thêm so với vai trò`,
`Bớt so với vai trò`; heading `Đang đăng nhập trên` (row `{máy}, {trình duyệt} từ {giờ}`, button
`Đăng xuất máy này`, empty `Không đăng nhập ở máy nào.`); heading `Hoạt động gần đây` (empty
`Chưa có hoạt động nào.`, link `Xem tất cả trong Nhật ký`); buttons `Xem thử với quyền này`,
`Đặt lại mật khẩu`, `Khóa tài khoản`, `Mở khóa`, `Xóa`, `Khôi phục tài khoản`.
Toasts: `Đã cấp quyền "{quyền}" cho {u}.`, `Đã gỡ quyền "{quyền}" của {u}.`,
`Đã đổi vai trò của {u} thành {vai trò} và đặt quyền theo vai trò mới.`,
`Đã đặt quyền của {u} về đúng vai trò {vai trò}.`, `Đã khóa {u}. Tài khoản bị đăng xuất khỏi mọi máy.`,
`Đã mở lại {u}.`, `Đã xóa {u}. Khôi phục được trong mục "Đã xóa".`, `Đã khôi phục {u}.`,
`Đã đăng xuất {u} khỏi máy đó.` Confirm before delete: title `Xóa tài khoản {u}?`, body
`Tài khoản bị đăng xuất khỏi mọi máy và không đăng nhập được nữa. Khôi phục được trong mục "Đã xóa".`,
buttons `Hủy`, `Xóa tài khoản`.
Create dialog: title `Thêm tài khoản`; `Tên đăng nhập` (placeholder `Ví dụ: huong.nt…`);
`Nhân viên KPI` (first option `Không gắn (tài khoản quản trị, kế toán…)`; hint
`Chọn nhân viên thì họ tên tự điền và báo cáo của người này gắn với tài khoản.`); `Họ tên`;
`Vai trò` (hint `Vai trò {vai trò} có sẵn {n}/17 quyền. Thêm bớt quyền sau khi tạo.`); note
`Hệ thống tự tạo mật khẩu tạm và hiện một lần sau khi tạo. Người dùng phải đổi mật khẩu ngay lần đăng nhập đầu tiên.`;
buttons `Hủy`, `Tạo tài khoản`; errors `Nhập tên đăng nhập.`, `Tên đăng nhập này đã có.`
After create and after reset, one dialog: title `Mật khẩu tạm của {u}`, body
`Gửi mật khẩu này cho người dùng. Họ phải đổi mật khẩu ngay lần đăng nhập đầu tiên. Mật khẩu chỉ hiện một lần.`,
field `Mật khẩu tạm`, button `Chép` (toast `Đã chép mật khẩu tạm.`), button `Đã gửi xong`.
Reset confirm: title `Đặt lại mật khẩu cho {u}?`, body
`Mật khẩu cũ hết hiệu lực và tài khoản bị đăng xuất khỏi mọi máy đang dùng.`, buttons `Hủy`,
`Đặt lại mật khẩu`.

### 10.5 Truy cập
Strip: `Phiên đang đăng nhập, trên {n} máy`, `Máy đã truy cập hôm nay`, `Lần đăng nhập sai hôm nay`,
`Máy lạ, lần đầu thấy hôm nay`. Toggle `Đang đăng nhập`, `Máy đã truy cập`, `Lịch sử đăng nhập`.
Sessions head `Người dùng`, `Máy`, `Trình duyệt`, `Đăng nhập lúc`, `Hoạt động gần nhất`; button
`Đăng xuất máy này`; `Máy bạn đang dùng`; badge `Đang xem thử`; footer
`Một tài khoản đăng nhập được trên nhiều máy cùng lúc. Mỗi phiên tự hết hạn sau 7 ngày.`
Machines head `Máy`, `Người dùng gần nhất`, `Thấy lần đầu`, `Truy cập gần nhất`, `Lượt hôm nay`;
machine cell: first line label, else network name, else `Chưa có tên`; second line the other
known names and the IP; badges `Máy lạ`, `Đã chặn`; buttons `Đặt tên máy`, `Đổi tên`, `Chặn máy`,
`Bỏ chặn`; footer
`Tên máy lấy tự động từ mạng nội bộ khi tra được, không tra được thì hiện địa chỉ IP. Tính cả máy xem không đăng nhập. Máy lạ là máy lần đầu truy cập trong 24 giờ qua. Máy bị chặn không mở được hệ thống, kể cả xem không đăng nhập; không chặn được máy bạn đang dùng.`
Name dialog: title `Đặt tên cho máy {ip}`, field `Tên máy` (placeholder `Ví dụ: Máy của Lan…`),
buttons `Hủy`, `Lưu tên máy`, toast `Đã lưu tên máy.` Block confirm: title `Chặn máy {máy}?`, body
`Máy này sẽ không mở được hệ thống KPI, kể cả xem không đăng nhập, cho tới khi bạn bỏ chặn.`,
buttons `Hủy`, `Chặn máy`; toasts `Đã chặn máy {máy}.`, `Đã bỏ chặn máy {máy}.`
Logins head `Thời gian`, `Tài khoản`, `Kết quả`, `Máy`, `Trình duyệt`; results `Thành công`,
`Sai mật khẩu`, `Bị tạm khóa`, `Đăng xuất`; footer
`Sai mật khẩu 10 lần liên tiếp thì tài khoản tạm khóa 5 phút. Lịch sử đăng nhập được giữ mãi.`
`forwardingWarning`:
`Hệ thống chưa nhận được địa chỉ máy thật: mọi truy cập đều đi qua máy chủ trung gian. Báo người cài đặt bật chuyển tiếp địa chỉ máy (X-Forwarded-For). Trong lúc này chưa chặn được máy.`

### 10.6 Sao lưu
Headline ok: `Dữ liệu đã được sao lưu lúc {giờ}.` + ` Lần kế tiếp: {giờ}.` · never:
`Chưa có bản sao lưu nào. Bấm Sao lưu ngay.` · stale: `{d} ngày chưa sao lưu được.` + ` {lastError}` ·
off: `Sao lưu tự động đang tắt.` Restored banner:
`Đã khôi phục dữ liệu về bản {giờ} lúc {giờ}. Dữ liệu trước khi khôi phục vẫn được giữ.` with
button `Hoàn tác khôi phục`. Toolbar: `Tự động mỗi ngày lúc`, `Giữ lại` (`7 bản`, `14 bản`,
`30 bản`, `60 bản`), `Lưu tại {thư mục}`, link `Đổi thư mục`, buttons `Khôi phục từ file`,
`Sao lưu ngay` (running `Đang sao lưu…`). Table head `Thời gian`, `Kiểu`, `Người chạy`,
`Dung lượng`, `Số dòng`, `Kết quả`; kinds `Tự động`, `Thủ công`, `Trước khi khôi phục`,
`Sau nâng cấp`, `Tải lên`; result `Xong`; row buttons `Tải về`, `Khôi phục…`; a row that is not
restorable shows `Khác phiên bản cấu trúc` in place of `Khôi phục…`. Footer
`Mỗi bản sao lưu chứa toàn bộ dữ liệu: tờ khai, gán MST, tổ đội, quy tắc, phiếu điểm, tài khoản, nhật ký.`
Toasts `Đã sao lưu xong.`, `Đã lưu lịch sao lưu.`, `Đã hoàn tác: dữ liệu trở lại đúng như trước khi khôi phục.`
Restore dialog: title `Khôi phục dữ liệu về {giờ}?`; alert
`Mọi thay đổi sau {giờ} sẽ mất. So sánh bên dưới cho biết chính xác mất gì.`; table head
`Dữ liệu`, `Hiện tại`, `Sau khôi phục`, `Chênh` (cells `bớt {n}`, `thêm {n}`, `Giống nhau`);
when `otherTablesDiffer > 0`: `Còn {n} bảng dữ liệu khác cũng thay đổi.`; paragraph
`Ba lớp an toàn: hệ thống tự sao lưu dữ liệu hiện tại trước khi khôi phục; nếu khôi phục lỗi giữa chừng thì dữ liệu giữ nguyên như chưa làm gì; sau khi xong có nút "Hoàn tác khôi phục" để quay lại đúng như bây giờ.`;
paragraph
`Trong lúc khôi phục (dưới 1 phút) mọi người chỉ xem được, không lưu được. Nhật ký truy cập và lịch sử đăng nhập không bị khôi phục đè.`;
fields `Gõ KHOI PHUC để xác nhận`, `Mật khẩu của bạn`; buttons `Hủy`, `Khôi phục dữ liệu`
(running `Đang khôi phục…`); success toast `Đã khôi phục dữ liệu về bản {giờ}.` Undo confirm:
title `Hoàn tác khôi phục?`, body `Dữ liệu trở lại đúng như trước lần khôi phục vừa rồi.`, buttons
`Hủy`, `Hoàn tác khôi phục`. Folder dialog: title `Đổi thư mục lưu bản sao lưu`, field
`Thư mục trên máy chủ` (placeholder `Ví dụ: D:\KPI\saoluu…`), hint
`Nên chọn ổ đĩa khác với ổ chứa dữ liệu, hoặc ổ mạng.`, buttons `Hủy`, `Lưu thư mục`.

### 10.7 Bell and Ctrl K
Bell: `aria-label` `Việc cần bạn xử lý, {n} mục`; title `Việc cần bạn xử lý`; empty
`Không có việc nào đang chờ bạn.`; footer link `Xem tình trạng hệ thống` (users who may open
`status`), otherwise the line `Chuông chỉ hiện việc thuộc quyền của bạn.` Keep the texts the three
inboxes produce today.
Ctrl K: trigger `Tìm tờ khai, doanh nghiệp, nhân viên…`; input placeholder
`Gõ số tờ khai, MST, tên doanh nghiệp, tên nhân viên, tên trang…`; groups `Tờ khai`,
`Doanh nghiệp`, `Nhân viên`, `Tài khoản`, `Đi tới`, `Thao tác`; hints `Mở chi tiết tờ khai`,
`Mở trong Gán MST`, `Mở báo cáo nhân viên`, `Mở tài khoản`, `Mở trang`; searching `Đang tìm…`;
empty `Không tìm thấy "{q}". Thử gõ số tờ khai, MST hoặc tên.`; footer
`Enter để mở, Esc để đóng. Kết quả theo quyền của bạn.`

### 10.8 Login and change password
Login: title `Đăng nhập hệ thống KPI`; sub `Golden Logistics. Chưa có tài khoản thì báo quản trị viên cấp.`;
fields `Tên đăng nhập` (placeholder `Ví dụ: lan.dt…`), `Mật khẩu`; toggle `Hiện` / `Ẩn`; submit
`Đăng nhập` (running `Đang đăng nhập…`); guest link `Xem không cần đăng nhập` (only when guests may
read; in the modal variant the secondary button is `Hủy`); client error `Nhập tên đăng nhập và mật khẩu.`;
network error `Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.`; server sentences of 4.3.
Change password: title `Đổi mật khẩu`; forced title `Đổi mật khẩu trước khi tiếp tục`; forced
body `Mật khẩu hiện tại do quản trị viên cấp. Đặt mật khẩu của riêng bạn để dùng tiếp.`; fields
`Mật khẩu hiện tại`, `Mật khẩu mới` (hint `Ít nhất 8 ký tự, khác mật khẩu hiện tại.`),
`Nhập lại mật khẩu mới`; errors `Hai lần nhập mật khẩu mới không giống nhau.`,
`Mật khẩu mới phải khác mật khẩu hiện tại.`; buttons `Hủy`, `Đổi mật khẩu`, forced secondary
`Đăng xuất`; toast `Đã đổi mật khẩu.`

### 10.9 Shell states
View-as banner: `Đang xem thử với quyền của {họ tên}. Bạn thấy đúng những gì tài khoản này thấy. Chỉ xem, không lưu được gì.`
button `Thoát xem thử`; toast `Đã thoát xem thử, trở lại tài khoản của bạn.`
Blocked screen: title `Máy này đã bị chặn`, body
`Máy này đã bị chặn truy cập hệ thống KPI. Liên hệ quản trị viên.`
Error boundary: title `Trang này gặp lỗi`, body `Tải lại trang. Nếu vẫn lỗi, báo quản trị viên kèm thời điểm xảy ra.`,
button `Tải lại trang`. Theme switch `aria-label`: `Đổi giao diện`; options `Sáng`, `Tối`,
`Theo máy`, `Tương phản cao`.

## 11. Shell leftovers

### 11.1 Bell (**Fixed**)
`NotificationCenter.tsx`: remove `fetchNotificationHistory`, `subscribeNotificationStream`, the
live-event list and toasts that depend on them, and every raw palette class; keep
`usePointSlipInbox`, `useSyncInbox`, `useUnknownTypeCodes` unchanged; add `useAdminInbox`
(`admin/useAdminInbox.js`: one request on mount when allowed, refetch when the bell opens, no
interval). The component is mounted once in the shell and must not remount on a tab switch.
`src/lib/notificationClient.js` is deleted when nothing else imports it (check
`DataHealthDashboard` is already gone). Count = sum of the four inbox counts.

### 11.2 Ctrl K (**Fixed**)
`GET /api/v4/admin/search?q=` (route in `adminRoutes.ts`): allowed for a logged-in user, and for
a guest when the public viewer switch is on (follow how `declarationPageRoutes.ts` lets guests
read). `q` trimmed, 2 to 60 characters, else `{ ok, groups: [] }`. Answer
`{ ok, groups: Array<{ kind: 'declaration' | 'company' | 'staff' | 'account', items: Array<{ title, subtitle, href }> }> }`,
at most 5 items per group, groups without items omitted.
- `declaration` (q has 4 or more digits and only digits): non-deleted rows whose
  `declaration_no` or `declaration_no_raw` starts with q, newest `declared_at` first; title the
  full number; subtitle `{doanh nghiệp}, {dd/mm/yyyy}, {nhân viên hoặc "chưa gán nhân viên"}`;
  href `?tab=import&importTab=list&range=all&q={số 11}`.
- `company`: MST rows whose tax code starts with q or whose company name contains q (case and
  accent insensitive when the table has a folded column, see `migration/files/023_vn_fold.ts`;
  else `ILIKE`); title the company name; subtitle `MST {mst}`; href `?tab=mst-hq&q={mst}`.
- `staff`: staff of Tổ đội whose name contains q; subtitle the team; href
  `?tab=reports&view=staff&staff={key họ tên}` (the params `ReportViewer.tsx` reads, lines 418 to
  436; add a `staffReportHref({ staff })` to `src/components/reporting/shared/reportLinks.js`
  with a test and use it on the client; open the link once in the browser to confirm it lands on
  that person). `{key họ tên}` is the staff row key the report builds with `normalizeName`
  (`src/lib/storeCoreHelpers.js`): NFD, no combining marks, lower case, `đ` kept — browser check
  in E3 proved an accented name does not match the row key and the param gets stripped.
- `account` (only with `accountManage`): username or name contains q; subtitle the role label;
  href `?tab=admin&view=accounts&account={username}`.
Client: `commandCenterCommands.js` keeps navigation (tabs, the admin views the user may open,
report views), theme, change password, login, logout; removes `reports:scope`,
`reports:dashboard`, `reports:export`, `data:favorites`, `data:sync-status`,
`automation:export-dashboard` and the account list built from `GET /auth/accounts`. Typing sends
the search after a 250 ms pause; an older answer never replaces a newer one. No animation.

### 11.3 Login, change password, theme, skeleton, error boundary
- `Login.tsx`: a `<form onSubmit>`; `<label htmlFor>`; `name` and `autoComplete`
  (`username`, `current-password`); show/hide button (`type="button"`); `role="alert"` on the
  error; focus on the first empty field after a failed submit; texts 10.8.
- After a successful login the URL the user asked for is kept (2.3).
- `ChangePasswordDialog.tsx`: `autoComplete` values, the two client errors, forced mode (4.4).
- `ThemeToggle.tsx`, `PageSkeleton.tsx`, `errorBoundaries/*`, `command-center/*`,
  `CommandCenter.tsx`: tokens only; no `backdrop-blur`; behaviour unchanged.
- The 9 stray palette classes of F15 in `mst-assignment`, `reporting`, `App.tsx`, `appShell`.

## 12. Performance (R12)

- `src/build/chunkStrategy.js`: the package `xlsx` gets its own chunk `vendor-xlsx` that is not
  in the preload list of `dist/index.html`; check with the measure script, and keep the rule of
  the file header (the React chunk stays a leaf, no circular vendor chunks). If `vendor-misc`
  still holds another package over 60 KB that is only used behind a dynamic import, split it the
  same way and note it in `progress.md`.
- `.cutover/measure-admin.mjs` (task A0; gitignored folder): builds nothing; reads
  `dist/index.html` and `dist/assets` and prints `preloadJsKB`, `preloadCssKB`, `adminChunksKB`
  (chunks whose file name starts with `Admin`, `DataHealthDashboard`, `AccountManager`,
  `AuditLog`, `ExportAuditReport`, `AiAssistant`); with `--api` it logs in as admin, calls
  `GET /api/v4/admin/overview` 20 times and prints the 95th percentile in ms; with `--page` it
  opens each view through Playwright (1 worker, port 4180) and prints the number of API requests
  until the first content and any 4xx or 5xx.
- Each view fetches exactly one endpoint for its first content: `status` → `overview`; `log` →
  `log`; `access` → `access`; `accounts` → `accounts`; `backup` → `backups`. The panel of an
  account and the detail of a log row fetch on open.

## 13. Invariants the reviewer checks

1. No access rule reads `role` (allowed: role templates, labels, P10).
2. No `system_events`, `declaration_events` or other event row is ever updated or deleted by
   this spec's code, except the DELETE of a restore (which never touches `system_events`).
3. A restore never leaves a half-loaded database: every failure path rolls back.
4. A session token, a password hash or a temporary password is never logged, never stored in
   `system_events`, never returned by a list endpoint.
5. Under view-as nothing can be written.
6. The four global middlewares do no database work on the request path.
7. Every sentence on screen is in section 10 or a message table of this file.
8. No raw Tailwind palette class, hex colour, `transition-all`, `backdrop-blur`, `window.prompt`,
   `window.confirm` or emoji in the files this spec creates or touches.
9. A guest sends no request to `/api/v4/admin/*` except `search`, and sees no "Quản trị".
10. Login events, machine events, IP addresses, machine names and browser names never reach a
    caller without `accountManage` (L10): not in the log, its detail, its CSV, the overview or
    the bell.
11. The restore and the backup use no statement that needs more than SELECT, INSERT, UPDATE,
    DELETE on tables and USAGE, SELECT on sequences.
