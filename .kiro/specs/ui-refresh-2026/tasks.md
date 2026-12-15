# Tasks: UI refresh 2026

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`.devin/skills/kpi-ui-craft/SKILL.md`, `requirements.md`, `design.md`, `progress.md`, then the
task. Direction is fixed: **C "Bến cảng"**. All of Lan's decisions are in `requirements.md`;
none is open.

## Rules for every task

1. One task = one bead = one local commit. Follow the dependency graph at the end. Finish a task
   completely (rule 6) before starting the next. Then continue with the next task without
   waiting, until every task is ticked or a stop condition is hit.
2. Before editing: list every caller and every test of what you change. Prefer
   `pnpm exec codegraph callers <symbol>` (run `pnpm codegraph:sync` first; it is fast when
   nothing changed) and cross-check with `git grep -n` when the answer looks wrong.
3. Test first, one slice at a time (workflow skill section 3). Where a task has a test table,
   each row is one red-then-green cycle.
4. Never: push; `--no-verify`; `--amend` after a failed hook; `git stash`, `git worktree`,
   `git reset --hard`, `git clean`; edit or delete a file under `server-v4/src/migration/files/`;
   touch `data/storage.sqlite`, `.gitignore` or `.devin/config.local.json`; add a dependency;
   skip or delete a test to get green (the tests of a deleted feature, named in the task, are the
   only exception); change behaviour the task does not name; print secrets.
5. Stop and ask Lan (in Vietnamese, with 2-3 options and a recommendation) only when: a "Stop
   if" condition is hit; a file named in the task does not exist or differs so much that the
   steps cannot work; a test outside the task fails and the cause is not your change and is not
   small; three fix attempts on one problem have failed; a visible product choice is not covered
   by the spec. Everything else: decide, note the decision in `progress.md`, continue.
6. A task is finished only when: steps done; its tests green; every "Verify" command run now and
   its last lines pasted into `progress.md`; the review protocol of the UI skill (section 11) run
   on touched UI files; the task ticked here; the bead closed (`bd close <id> --reason "..."`,
   create the bead first if the task has none: `bd create "ui-refresh <task id> <short title>" -t task -p 2 --parent cng-7ft6`,
   no parentheses in titles); `task.md` updated (5 lines Done / Verify / Risk / Decision / Next)
   and `docs/open-backlog.md` reconciled; `pnpm bd:check` OK; then one local commit (rule 7).
7. Commit (Lan allowed local commits in advance, L11): stage only the files of the task with
   `git add -- <paths>`; never `git add -A` at the repo root; never stage `.gitignore`,
   `data/storage.sqlite`, `.devin/config.local.json`, `.tmp/`. Message in the style of
   `git log --oneline -8`, why not what, ending with the two trailer lines from the existing
   commits (`Generated with [Devin](https://devin.ai)` and the `Co-Authored-By` line) only if
   you are Devin; otherwise no trailer. The post-commit hook runs `pnpm codegraph:sync` and may
   print a few lines of sync output: that is normal and does not mean the commit failed; check
   with `git log --oneline -1`.
8. Heavy runs: one at a time; `pnpm run build:safe`; `pnpm test:safe:all` only at checkpoints and
   where a task says so. Playwright 1 worker. Windows + pwsh; `rg` is not installed, use
   `git grep`. In PowerShell, text with backticks or `$` inside double quotes gets mangled: put
   such text in a file and pass the file.
9. Test stack: API `pwsh -NoProfile -File .cutover/start-api.ps1` (port 5001, runs
   `dist/server-v4`, so `pnpm run build:server-v4` first; the script sets
   `KPI_V4_PUBLIC_VIEWER=true`), UI `pwsh -NoProfile -File .cutover/run-ui-preview.ps1` (port
   4180, serves `dist/`, so `pnpm run build:safe` after frontend edits). Start servers in the
   background from the script files; stop the old process on the port first. Check
   `http://127.0.0.1:5001/api/v4/health` answers 200.
10. Measurement for guests: `node .cutover/measure-shell.mjs [--phase 0|1] [--tabs a,b,c]`.
    Baseline on 2026-11-26: `48 PASS, 12 FAIL`. Keep the class `ds-app-shell__content` on the
    content container and exactly one `h1` so the script keeps working. Screenshots go to
    `.tmp/ui-refresh/<task id>/`; open and look at each one.
11. Ledger: append to `.kiro/specs/ui-refresh-2026/progress.md` after every task (task id,
    commit hash, verify lines, decisions, anything left open). After a context reset read it
    first and continue from the first unticked task.
12. Found something outside the task: a small, safe bug gets fixed with a regression test and a
    ledger note; anything else gets a bead and a ledger note. Never drop it silently.

Difficulty: LOW = mechanical; MEDIUM = several files, follow the steps; HIGH = slow down, read
every caller, smaller commits inside the task are fine, review the diff line by line.

---

## Phase 0. Clean up (no design decision needed)

- [x] **0.1 Hide the notification bell when it cannot work** (R1, M1, M2). Difficulty LOW.

  Files: new `src/lib/notificationAccess.js`; `src/App.tsx`; new
  `tests/notificationAccess.test.js`.

  Steps:
  1. Create `src/lib/notificationAccess.js` exporting
     `canShowNotifications(auth)`: returns `false` when `auth` is null or undefined or has no
     `username`; returns `false` when `auth.permissions?.notificationView === false`; otherwise
     `true`.
  2. In `src/App.tsx` find `<NotificationCenter />` in the header. Render it only when
     `canShowNotifications(auth)` is true. Use `auth` (the real session), not `effectiveAuth`
     (which is a fake guest account when logged out).
  3. Do not change `src/components/NotificationCenter.tsx`, `src/lib/notificationClient.js` or
     any server file.

  Test table (`tests/notificationAccess.test.js`):

  | Input | Expected |
  |---|---|
  | `null` | `false` |
  | `undefined` | `false` |
  | `{}` | `false` |
  | `{ username: 'an', permissions: {} }` | `true` |
  | `{ username: 'an' }` | `true` |
  | `{ username: 'an', permissions: { notificationView: false } }` | `false` |
  | `{ username: 'an', permissions: { notificationView: true } }` | `true` |

  Done when: the test passes; logged out, the bell is not in the page and
  `node .cutover/measure-shell.mjs` no longer lists `/api/v4/alerts/notifications` or its
  `/stream`; logged in, the bell still opens and lists notifications.
  Verify: `pnpm exec vitest run tests/notificationAccess.test.js tests/notificationCenter.test.jsx tests/app.skipLink.test.jsx --maxWorkers=2`,
  `pnpm run typecheck:frontend`, `pnpm lint`.

- [x] **0.2 Remove "Hỗ trợ & Đào tạo" from the frontend** (R2.1, R2.2, M3, M4). Difficulty MEDIUM.

  Delete: `src/components/SupportCenter.tsx`, the folder `src/components/support/`,
  `src/lib/feedbackClient.js`, `tests/supportCenter.context.test.jsx`,
  `tests/supportContextCatalog.test.js`.

  Edit:
  1. `src/App.tsx`: remove the `React.lazy(() => import('./components/SupportCenter'))` line; remove
     the whole `useEffect` that calls `import('./components/SupportCenter')` and
     `prefetchEngagementData` (the one using `requestIdleCallback`); remove the
     `<Suspense fallback={null}><SupportCenter currentTabId={activeTab} /></Suspense>` block. Remove
     imports that become unused (`Suspense` only if nothing else uses it).
  2. `src/lib/apiRoutes.js`: remove the `feedbackTraining` block. `tests/apiRoutes.test.js`: remove
     the three `feedbackTraining` expectations.
  3. `src/demo/demoMode.js`: remove the three branches that match `feedback-training`,
     `/api/training-resources`, `/api/feedback`, and the sample data only they use.
  4. `tests/accessibility.test.jsx`: remove the `SupportCenter accessibility` block, its import and
     its `vi.mock('@/lib/feedbackClient.js', ...)`. If the file then has no test left, delete it.
  5. `tests/app.skipLink.test.jsx`, `tests/appShellUrlState.test.jsx`: remove the
     `vi.mock('@/components/SupportCenter.jsx', ...)` stubs.
  6. Run `git grep -n -i -E "SupportCenter|feedbackClient|feedbackTraining|feedback-training|supportContext|prefetchEngagementData" -- src tests scripts`
     and remove every remaining hit (command palette entries, `src/build/chunkStrategy.js`,
     `src/lib/contractGapDetector.js`, i18n keys in `src/lib/i18n.js` that only the deleted files
     used). List what you removed in the report.

  Not allowed: touching `server-v4/` (task 0.3); removing i18n keys still used elsewhere.
  Done when: the grep in step 6 prints nothing; the header has no "Hỗ trợ & Đào tạo" button;
  `node .cutover/measure-shell.mjs` no longer lists `/api/v4/feedback-training/`.
  Verify: `pnpm run typecheck:frontend`, `pnpm lint`,
  `pnpm exec vitest run tests/apiRoutes.test.js tests/app.skipLink.test.jsx tests/appShellUrlState.test.jsx --maxWorkers=2`,
  then `pnpm test:safe` (frontend group).

- [x] **0.3 Remove the `feedback-training` module from the server** (R2.3, R2.4). Difficulty MEDIUM.

  Delete: the folder `server-v4/src/modules/feedback-training/`,
  `tests/server-v4/feedbackTrainingRoutes.test.js`.

  Edit:
  1. `server-v4/src/app/build-v4-app.ts`: remove the import of `buildFeedbackTrainingRouter` and
     `FeedbackTrainingRuntime`, the `feedbackTraining?:` option, the `'feedback-training'` entry in
     the module id list, and the `if (domainModule.id === 'feedback-training') { ... }` block.
  2. `server-v4/src/app/module-catalog.ts`: remove the import and the `feedbackTrainingModule`
     entry.
  3. `packages/backend-shared/src/runtime/v4RolloutMount.js`: remove `'feedback-training'`.
  4. `tests/server-v4/moduleCatalog.test.js`, `tests/server-v4/v4RolloutStatus.test.js`,
     `tests/v4RolloutMount.test.js`: remove `'feedback-training'` from the expected lists and
     adjust counts.
  5. `git grep -n -i -E "feedback-training|feedbackTraining|training-resources\.json|feedback\.json" -- server-v4 packages apps tests scripts docs`
     and remove remaining code and contract hits. Leave history notes in `task.md` and
     `docs/open-backlog.md` alone.

  Not allowed: editing migrations or dropping tables.
  Test table (add to `tests/server-v4/moduleCatalog.test.js`):

  | Check | Expected |
  |---|---|
  | module catalog ids | does not contain `'feedback-training'` |

  Done when: after `pnpm run build:server-v4` and an API restart,
  `curl -s -o NUL -w "%{http_code}" http://127.0.0.1:5001/api/v4/feedback-training/training-resources`
  prints `404`, and `/api/v4/health` prints `200`.
  Verify: `pnpm run typecheck:server-v4`, `pnpm run lint:server-v4`, `pnpm test:safe:server`,
  `node .cutover/accept-public-viewer-api.mjs` (must end with `0 FAIL`).

- [x] **0.4 Give the content the full width** (R3, L5). Difficulty LOW.

  Edit exactly these:
  1. `src/components/KPICalculator.tsx`: the root `div` class
     `mx-auto w-full px-4 sm:px-6 lg:px-8 xl:max-w-screen-2xl` becomes `w-full px-4 sm:px-6 lg:px-8`.
  2. `src/App.tsx`: in the header, `mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3 ...`
     becomes `flex w-full flex-col gap-3 px-4 py-3 sm:px-6 lg:px-8 ...` (same left and right edge
     as the content).
  3. `src/components/MSTAssignment.tsx`: the root `div` class `p-6 max-w-6xl mx-auto` becomes
     `w-full`.
  4. `src/App.css`, inside `@media (min-width: 1024px)`: `.ds-app-shell__layout`
     `grid-template-columns: minmax(18rem, 20rem) minmax(0, 1fr)` becomes
     `grid-template-columns: 15rem minmax(0, 1fr)`.
  5. `git grep -n -E "max-w-(7xl|6xl|5xl|screen-[a-z0-9]+)" -- src/components src/App.tsx`: every
     hit on a page container is removed; hits on dialogs (`DialogContent`) stay.

  Not allowed: restyling anything else; changing the sidebar content.
  Done when: `node .cutover/measure-shell.mjs` passes every width line (1920: at least 1560px;
  1440: at least 1100px) and every "không cuộn ngang" line. Sidebar labels are not cut at 1440.
  Verify: `pnpm run build:safe`, restart the UI preview, `node .cutover/measure-shell.mjs`,
  `pnpm lint`, `pnpm exec vitest run tests/appShellUrlState.test.jsx --maxWorkers=2`. Save one
  screenshot of "Gán MST & HQ" at 1920x1080 to `.tmp/ui-refresh/0.4-mst-1920.png` and look at it.

- [x] **0.5 Guests can read every page, and ask for nothing they may not read** (R11, R1.4, M10,
  M11, L6). Difficulty MEDIUM. Security-relevant: follow `design.md` section 5 exactly.

  Files (server): `server-v4/src/modules/auth/publicViewer.ts`,
  `server-v4/src/app/shared-sync/sharedSyncRoutes.ts` (read only to understand; it already uses
  the whitelist), the route and controller that answer `GET /api/v4/rules/history` (find with
  `git grep -n "rules/history\|'/history'" -- server-v4/src`; the alias is near
  `server-v4/src/app/build-v4-app.ts` line 282), `tests/server-v4/publicViewerMode.test.js`,
  `.cutover/accept-public-viewer-api.mjs`.
  Files (frontend): the callers found in step 4, plus page modules that still show an enabled
  write control to a guest.

  Steps:
  1. Tests first, in `tests/server-v4/publicViewerMode.test.js` (extend the existing
     `it.each` lists and the fake persistence if a reader is missing):

     | Request without a session, switch on | Expected |
     |---|---|
     | `GET /shared-sync/storage/mst_rows_v2` | 200 |
     | `GET /shared-sync/storage/mst_history_v1` | 200 |
     | `GET /shared-sync/storage/kpi_adjustments_v1` | 200 |
     | `GET /shared-sync/storage/kpi_adjustment_settings_v1` | 200 |
     | `GET /shared-sync/storage/kpi_users_v1`, `ui_layout_config_v1`, `audit_logs_v1`, `decl_history_v1` | 401 (already tested; keep) |
     | `PUT /shared-sync/storage/mst_rows_v2` | 401 |
     | `PUT /shared-sync/storage/kpi_adjustments_v1` | 401 |
     | switch off: `GET /shared-sync/storage/mst_rows_v2` | 401 |

  2. Add the four keys to `PUBLIC_VIEWER_SHARED_SYNC_KEYS`. Change nothing else in that file.
  3. `GET /api/v4/rules/history`: add `allowPublicViewer` to that one GET route and the guest
     actor fallback in its handler, copying the pattern of `reportingRoutes.ts` and
     `ReportingController.ts`. Add tests: guest GET 200 with the switch on, 401 with it off,
     and the rules write routes still 401 for a guest. **Stop if** the handler requires a
     permission and cannot serve a permission-less actor without weakening a check that also
     protects logged-in users; report instead.
  4. Frontend: find who requests `audit_logs_v1` and `/api/v4/reporting/schedules` on page load
     (`git grep -n "audit_logs_v1\|AUDIT_KEY" -- src` and
     `git grep -n "fetchReportingSchedules\|subscribeReportingSchedules" -- src packages`). When the
     user is a guest (`currentUser?.role === 'viewer'` or no session) do not send them. For the
     schedules read in `useReportViewerReadModel.js`, add an option `schedulesEnabled`
     (default true) passed as false for guests; with it false the hook returns the empty
     schedules model and calls nothing. Hide the schedule panel for guests.
  5. Build the server and the frontend, restart both, then open as a guest each of: Tờ khai,
     Gán MST & HQ, Tổ đội, Quy tắc KPI, Điểm cộng trừ, Báo cáo KPI. For each page take a
     screenshot and check: data is shown (the MST page no longer says "0 bản ghi"); one read-only
     banner; no enabled control that creates, edits, imports, approves or deletes. Fix what is
     still enabled by passing the existing `canEdit`-style prop as false or hiding the control
     for guests, with a test per fixed control.
  6. Update `.cutover/accept-public-viewer-api.mjs`: the four new keys expect 200; add PUT 401
     checks for `mst_rows_v2` and `kpi_adjustments_v1`; add `GET /api/v4/rules/history` 200 and
     `GET /api/v4/reporting/schedules` 401.

  Not allowed: opening any other key or route; touching the switch default; changing what a
  logged-in user may do.
  Done when: `node .cutover/measure-shell.mjs --tabs dashboard,mst-hq,import,teams,rules,adjustments,reports`
  ends with `0 FAIL`; the acceptance script ends with `0 FAIL`; six guest screenshots reviewed.
  Verify: `pnpm exec vitest run tests/server-v4/publicViewerMode.test.js --environment node --maxWorkers=2`,
  the frontend tests you touched, `pnpm run typecheck:server-v4`, `pnpm run typecheck:frontend`,
  `pnpm lint`, `pnpm run build:safe`, restart API and UI,
  `node .cutover/accept-public-viewer-api.mjs`, the measure command above.

- [x] **0.6 Phase 0 checkpoint.** `pnpm test:safe:all`; the measure command of 0.5 prints
  `0 FAIL`. Record in `progress.md` the before and after content widths and the size of
  `dist/assets` (total bytes of `.js` files) as the baseline for R10.4. Continue with Phase 1.

---

## Phase 1. Foundation (direction C)

- [x] **1.1 Tokens and font of direction C** (R6, R4.5, M7). Difficulty MEDIUM.

  Files: `src/App.css`; `index.html`; `src/components/ThemeToggle.tsx` and whatever sets the
  `dark` class at startup; `public/fonts/` (files already there, do not download anything).

  Steps:
  1. Set every token of the table in `design.md` section 3 in `:root` (light) and `.dark`
     (dark). Keep existing token names; add the new ones; register new colour tokens in the
     `@theme inline` block the same way the existing `--color-ds-*` lines do (so `bg-ds-nav-bg`
     and `text-ds-on-accent` exist as utilities).
  2. Add the "same in both themes" block and `color-scheme`.
  3. Add the three `@font-face` rules and the preload link from `design.md` section 3. `body`
     uses `--ds-font-sans` and `--ds-font-size-body`.
  4. Theme (L9): on first visit with no stored choice the theme follows
     `window.matchMedia('(prefers-color-scheme: dark)')`; once the user uses the switch, the
     stored choice wins. Read how `ThemeToggle.tsx` stores the choice and keep that key. Set the
     class before first paint if the app already does so; otherwise leave the timing as is.
  5. Remove tokens nothing uses any more (check each with `git grep`).

  Test table (theme resolution; extract a pure function `resolveInitialTheme(stored, prefersDark)`
  if none exists and test it):

  | stored | prefersDark | Result |
  |---|---|---|
  | none | true | dark |
  | none | false | light |
  | `'light'` | true | light |
  | `'dark'` | false | dark |

  Not allowed: editing other component files in this task.
  Done when: light and dark render with direction C colours; contrast of `--ds-text-primary`,
  `--ds-text-secondary`, `--ds-text-muted` on `--ds-surface-card` and `--ds-surface-base`, and of
  `--ds-on-accent` on `--ds-accent`, is at least 4.5:1 in both themes (compute and write the
  ratios in the ledger; if one is below, darken or lighten that one token by the smallest step
  that passes and note it); in the browser `document.fonts.check('15px "Source Sans 3"')` is
  true and no font request leaves the machine.
  Verify: the theme test, `pnpm run build:safe`, screenshots of the declarations list in light
  and dark at 1440x900, `pnpm lint`, `pnpm run typecheck:frontend`.

- [x] **1.2a One top bar** (R4.1, R4.4, M9). Difficulty HIGH.

  Files: `src/components/appShell/AppShellFrame.tsx`, `src/App.tsx`,
  `src/components/KPICalculator.tsx`, `src/App.css`, `src/lib/i18n.js`, new
  `src/components/appShell/AccountMenu.tsx`, tests for both.

  Steps:
  1. New `AccountMenu` (Radix `DropdownMenu` from `src/components/ui/dropdown-menu.tsx`). Trigger
     shows the user's name, or "Đăng nhập" for a guest (then it is a plain button that opens the
     login dialog). Items when logged in: name and role as a disabled header row, "Đổi mật khẩu",
     "Đăng xuất". Props: `auth`, `onLogin`, `onLogout`, `onChangePassword`.
  2. `AppShellFrame` renders the only top bar: `h1` with the tab label; on the right the command
     search button (keep `onOpenCommandCenter`), a slot `topBarEnd` (React node), then
     `AccountMenu`. Remove the eyebrow, the info tooltip button, the user pill and the role pill.
  3. `App.tsx`: delete the whole `<header>` element. Pass the bell (task 0.1 rule), `ThemeToggle`
     and the account handlers down through `KPICalculator` to `AppShellFrame`
     (`topBarEnd` and `AccountMenu` props). `CommandCenter` stays mounted in `App.tsx` (it is a
     dialog) but its visible trigger in the header goes away; the search button in the top bar
     opens it.
  4. Keep: the skip link, the login and change-password dialogs, the guest notice text (move it
     into the account menu area as plain muted text only when logged out).
  5. Copy: remove "Golden Logistics" / "Ops shell" pills; the brand becomes the gold "GL" mark (it moves onto the rail in task 1.2b).

  Test table (`tests/accountMenu.test.jsx`):

  | State | Expected |
  |---|---|
  | `auth = null` | a button "Đăng nhập"; click calls `onLogin` |
  | logged in | trigger shows the name; menu has "Đổi mật khẩu" and "Đăng xuất"; clicks call the handlers |

  Stop if: an existing test of URL state or the skip link fails and you cannot see why.
  Done when: one header in the page; exactly one `h1`; every action of the old header still
  reachable (list them before and after in the report); Tab order is skip link, navigation, top
  bar, content.
  Verify: `pnpm exec vitest run tests/accountMenu.test.jsx tests/app.skipLink.test.jsx tests/appShellUrlState.test.jsx tests/appShell*.test.* --maxWorkers=2`,
  `pnpm run typecheck:frontend`, `pnpm lint`, `pnpm run build:safe`,
  `node .cutover/measure-shell.mjs --phase 1`.

- [x] **1.2b Navigation rail** (R4.2). Difficulty HIGH.

  Files: `src/components/appShell/AppShellFrame.tsx`, `src/lib/appShellNavigation.ts`,
  `src/App.css`, `src/lib/i18n.js`, shell tests.

  Steps:
  1. Give every tab an icon and a short label: add `icon` (a Lucide component) and `railLabel`
     to the tab definitions in `src/lib/appShellNavigation.ts` (BarChart3 reports, FileText
     import, Link2 mst-hq, Users teams, SlidersHorizontal rules, Diff adjustments, Activity
     health, UserCog accounts, ScrollText audit, History export-audit, Sparkles ai; if a named
     icon does not exist in the installed `lucide-react`, pick the closest existing one and note
     it). Icons are `aria-hidden`.
  2. Render the rail as in `design.md` section 2: 76px wide (`--ds-sidebar-width`), background
     `--ds-nav-bg`, the gold "GL" mark at the top, items 56px tall with the icon above the
     `railLabel`, groups divided by a 1px separator (`--ds-nav-border`), the third group pushed
     to the bottom. Each item keeps its full label as accessible name and in a tooltip on the
     right (`delayDuration={300}`). Remove group toggle buttons, group titles and the
     "n module" text.
  3. Active item: `--ds-nav-active-bg` and `--ds-nav-active-text`; press feedback
     `transform: scale(0.97)` in `--ds-duration-press`; hover inside
     `@media (hover: hover) and (pointer: fine)`. Switching tabs is not animated.
  4. The layout grid becomes `grid-template-columns: var(--ds-sidebar-width) minmax(0, 1fr)` with
     no gap; the rail is full height and sticky; the content area scrolls.
  5. Keep `Tabs`, `TabsList`, `TabsTrigger` as the mechanism (decision T1).

  Test table (extend the shell tests):

  | Action | Expected |
  |---|---|
  | render with 3 sections | every tab is a trigger with its full label as accessible name |
  | click a rail item | `onValueChange` called with its id |
  | active tab | has `data-state="active"` and the active styling hook |

  Done when: `node .cutover/measure-shell.mjs --phase 1` passes (1440: at least 1300px).
  Verify: shell tests, `pnpm run typecheck:frontend`, `pnpm lint`, `pnpm run build:safe`, the
  measure command, screenshots at 1440 and 1920 compared by eye with `mockups/c-list.png`.

- [x] **1.2c Drawer navigation below 1024px** (R4.3). Difficulty MEDIUM.

  Steps: a menu button (`aria-label="Mở menu"`, `aria-expanded`) at the left of the top bar opens
  the navigation in a side sheet built on `src/components/ui/dialog.tsx`; it traps focus, closes
  on Escape, on overlay click and after choosing an item, returns focus to the button, uses
  `overscroll-behavior: contain`, enters with `transform: translateX(-100%)` to `0` in
  `--ds-duration-slow` `--ds-ease-drawer` and leaves faster; no movement under
  `prefers-reduced-motion`. Remove the old compact accordion code
  (`useCompactShellLayout` stays as the switch).
  Done when: at 390 and 768 wide the page has no sideways scroll, the drawer works with keyboard
  only, every nav target is at least 44px tall.
  Verify: shell tests, `node .cutover/measure-shell.mjs --phase 1`, screenshots at 390 and 768.

- [x] **1.3 Flat page frame and one name per page** (R5, M6). Difficulty HIGH.

  Files: `src/App.css` (`.ds-panel`, `.ds-panel__inner`, `.ds-app-shell__content`),
  `src/components/layout/PageLayout.tsx`, and every page module that renders `<PageLayout` or
  the design-system `PageHeader` (list with
  `git grep -l -E "<PageLayout|designSystem/PageHeader" -- src`).

  Steps:
  1. `.ds-panel`: no border, radius, shadow or background. `.ds-app-shell__content` gets
     `padding-inline: var(--ds-page-gutter)`.
  2. `PageLayout` inside the shell (`useShellOwnsPageTitle()` is true): renders no `<header>`, no
     `<main>` padding. `actions` render in a single row `page-layout__subhead` (flex, actions at
     the right) only when given. The `sidebar` prop keeps working.
  3. In each page module remove the inner `PageHeader` that repeats the page name; move its
     `actions` to `PageLayout actions`; turn its `meta` into nothing or into plain text in the
     sub-header if it carries real information (for example the period). Remove outer `p-6`
     wrappers and `backdrop-blur` on page surfaces.
  4. Names: the tab label in `src/lib/appShellNavigation.ts` is the single name. Fix
     "Gán MST & Đại lý HQ" to the menu label; the health tab label "Health & sync" and its
     section title become "Sức khoẻ dữ liệu".
  5. Keep every button and every piece of data. Make a before and after list of the actions of
     each page in the report.

  Stop if: removing a header would drop an action you cannot place.
  Done when: on the declarations list at 1440x900 the table header starts within 190px of the top
  of the content area; no page shows its name twice; at most two bordered levels (check 4 pages
  by screenshot).
  Verify: tests of every touched module (`git grep -l "<ModuleName" -- tests`),
  `pnpm run typecheck:frontend`, `pnpm lint`, `pnpm test:safe`, `pnpm run build:safe`,
  `node .cutover/measure-shell.mjs --phase 1`, screenshots of 4 pages at 1440.

- [x] **1.4 Primitives and motion** (R7). Difficulty MEDIUM.

  Files: `src/components/ui/button-variants.js`, `button.tsx`, `popover.tsx`,
  `dropdown-menu.tsx`, `tooltip.tsx`, `select.tsx`, `dialog.tsx`, `tabs.tsx`, `src/App.css`.

  Steps (skill section 7 is the rulebook):
  1. Button: `transition` lists `background-color, border-color, color, transform` with
     `--ds-duration-press`; `active:scale-[0.97]`; focus ring via `focus-visible`.
  2. Popover, dropdown, select content: `transform-origin` set to the Radix variable of each
     primitive (`--radix-popover-content-transform-origin`, `--radix-dropdown-menu-content-transform-origin`,
     `--radix-select-content-transform-origin`); enter from `scale(0.96)` + `opacity: 0` in
     `--ds-duration-md` `--ds-ease-out`; exit in `--ds-duration-fast`.
  3. Tooltip: same origin rule (`--radix-tooltip-content-transform-origin`), 150ms; the provider
     uses `delayDuration={300}` and `skipDelayDuration={300}`.
  4. Dialog: stays centred; enter 200ms, exit 150ms.
  5. Replace every `transition-all` in `src/` (40 hits on 2026-11-26) with the exact properties.
  6. One global rule: `@media (prefers-reduced-motion: reduce)` removes transforms from enter and
     exit animations and keeps opacity.

  Done when: `git grep -n -E "transition-all|transition:\s*all" -- src` prints nothing; the motion
  review table (skill section 11 step 2) for the touched files has no open row.
  Verify: tests of `src/components/ui` users you touched, typecheck, lint, `pnpm test:safe`.

- [x] **1.5 Phase 1 checkpoint.** `pnpm test:safe:all`; `node .cutover/measure-shell.mjs --phase 1`
  `0 FAIL`; screenshots of 4 pages, light and dark, at 1440 and 390 in `.tmp/ui-refresh/1.5/`.
  Record in the ledger. Continue with Phase 2.

---

## Phase 2. The report area (needs Phase 1)

Read `design.md` section 4 before any task here. Pictures: `mockups/c-report.png`,
`mockups/c-report-hover.png` (open `mockups/index.html?dir=c&screen=report` and try the
controls and the hover).

- [x] **2.1 Menu order and names** (R8.1, L7, L8, M6). Difficulty MEDIUM.

  Files: `src/lib/appShellNavigation.ts`, its tests,
  `src/components/command-center/commandCenterCommands.js`, `src/components/MstHqContainer.tsx`,
  `src/lib/i18n.js`.

  Steps: order and groups as in `design.md` section 2; `APP_SHELL_FALLBACK_TAB = 'reports'`; the
  id `dashboard` is no longer a tab: a request for `tab=dashboard` resolves to `reports` (alias
  map plus test); labels: `import` "Tờ khai", `mst-hq` "Gán MST và Đại lý", `teams` "Tổ đội",
  `adjustments` "Điểm cộng trừ", `health` "Sức khoẻ dữ liệu"; update tooltips, command labels and
  every other place that shows the old names
  (`git grep -n "Gán MST & HQ\|Gán MST & Đại lý HQ\|Nhập liệu tờ khai\|Quản lý Tổ đội\|Điểm KPI +/- Thêm" -- src tests`),
  including tests that assert the old text.

  Test table:

  | URL | Resolved tab |
  |---|---|
  | no `tab` | `reports` |
  | `tab=dashboard` | `reports` |
  | `tab=import` | `import` |
  | `tab=unknown` | `reports` |

  Verify: navigation and URL-state tests, `pnpm test:safe`, typecheck, lint.

- [x] **2.2 One report page with five views** (R8.2 to R8.4, M5, M9). Difficulty HIGH.

  Files: `src/components/ReportViewer.tsx`, `src/components/workflows/ReportCenterPanel.jsx`,
  `src/components/reporting/*`, `src/components/KPICalculator.tsx`; new
  `src/components/reporting/reportViews.js` (view ids, labels, URL helpers) and
  `tests/reportViews.test.js`, `tests/reportViewer.views.test.jsx`.

  Steps:
  1. First, compare. For the current month note the four dashboard numbers (tờ khai, điểm KPI,
     điểm cộng trừ, doanh nghiệp) on the old dashboard and on the report page with the same
     period (use the running stack, logged in or as guest). **Stop if any number differs** and
     report both values and the period; do not hide it.
  2. `reportViews.js`: `REPORT_VIEWS = ['overview','teams','staff','adjustments','schedule']`,
     labels, `resolveReportView(param, { isGuest })` (unknown or missing gives `overview`;
     `schedule` for a guest gives `overview`), and helpers to read and write `view` in the URL
     without dropping other params.
  3. Sub-header: view tabs (`role="tablist"`, arrow-key navigation, not animated), the shared
     period and team controls in one row (reduce `ReportingControlsPanel` to that row; anything
     else it offers moves into a "Tuỳ chọn" popover, nothing is dropped), and the existing
     export menu as the one primary action "Xuất báo cáo". Guests do not see the `schedule` tab.
  4. In this task each view renders the existing panels unchanged (teams:
     `ReportingTeamSection`; staff: `ReportingStaffSection` + `ReportingScopeExplorerPanel`;
     adjustments: `ReportingAdjustmentsPanel`; schedule: `ReportingSchedulePanel`, templates,
     embedded `ExportAuditReport`; overview: the widgets `AppDashboardLanding.tsx` shows, fed by
     `useReportViewerReadModel`). The redesign of each view comes in 2.3 to 2.9.
  5. Remove the dashboard tab content and its lazy import from `KPICalculator.tsx`. Delete
     `src/components/appShell/AppDashboardLanding.tsx`, `appDashboardSummary.js`,
     `src/hooks/useDashboardKpiOverview.js` and their tests
     (`tests/appDashboardLanding.test.jsx`, `tests/appDashboardSummary.test.js`) once nothing
     imports them; clean `src/build/chunkStrategy.js` and `src/lib/contractGapDetector.js`.
  6. Copy: no "Dashboard", "Operator", "Mở Import →", "Top".

  Test table (`tests/reportViews.test.js`):

  | `resolveReportView(param, { isGuest })` | Result |
  |---|---|
  | `(undefined, false)` | `overview` |
  | `('teams', false)` | `teams` |
  | `('xyz', false)` | `overview` |
  | `('schedule', false)` | `schedule` |
  | `('schedule', true)` | `overview` |

  And in `tests/reportViewer.views.test.jsx` (read model mocked): each view id renders its
  section; changing the period in `overview` then switching to `teams` keeps the period.

  Done when: R8.4 holds. Write in the ledger a table "old feature, where it lives now" covering
  every control of the two old pages.
  Verify: report tests, `pnpm test:safe`, typecheck, lint, build, screenshots of all 5 views.

- [x] **2.3 Tổng quan: key numbers, trend chart, shared tooltip** (R8.5, R8.9, M12).
  Difficulty MEDIUM.

  Files: `src/components/reporting/ReportingOverviewWidgets.jsx` (split if it would pass 800
  lines: new files under `src/components/reporting/overview/`), new
  `src/components/reporting/overview/ChartTooltip.jsx`, `overviewMath.js`, tests.

  Steps:
  1. `overviewMath.js`: `percentChange(current, previous)` returns `null` when `previous` is
     missing or 0, otherwise the percent rounded to one decimal; `formatChange(value)` gives
     "+4,1%" / "−2,0%" / "" using `Intl.NumberFormat('vi-VN')`.
  2. Strip of 5 cells exactly as `design.md` 4.1 (one bordered strip with dividers, not cards):
     Tổng tờ khai, Điểm KPI, Điểm cộng trừ, Doanh nghiệp, Tờ khai có C/O (Lan đổi từ "đã gán đủ" sang C/O ngày 03/02/2026 vì ít hữu ích thực tế). Change text uses
     `--ds-success-text` for up and `--ds-destructive` for down, with a sign, never colour alone.
     "Tờ khai có C/O" = share of declarations in the period that have a certificate of origin (summary.co over summary.decls), already in the read model.
  3. Trend chart with Recharts: current series solid 2.5px `--ds-chart-1`, comparison series
     dashed `--ds-text-muted`, soft area under the current line, `activeDot`. Toggle
     "Điểm KPI / Tờ khai" (two buttons, `aria-pressed`). Shared `ChartTooltip` (tokens, 13px,
     radius 8px, `--ds-shadow-lg`): month, value, comparison value, change against the previous
     month. Animate once on first paint (300ms); `isAnimationActive={false}` after that and
     always under `prefers-reduced-motion`.
  4. "Xem dạng bảng" toggle swaps the chart for a `<table>` of the same numbers.
  5. `role="img"` and a text summary in `aria-label` on each chart; hover details also reachable
     by keyboard (Recharts `accessibilityLayer` or focusable points).

  Test table (`tests/overviewMath.test.js`):

  | `percentChange(current, previous)` | Result |
  |---|---|
  | `(370, 355)` | `4.2` |
  | `(100, 125)` | `-20` |
  | `(50, 0)` | `null` |
  | `(50, undefined)` | `null` |
  | `(0, 40)` | `-100` |

  Verify: tests, typecheck, lint, build, screenshot of Tổng quan with a tooltip open
  (Playwright hover), compared by eye with `mockups/c-report-hover.png`.

- [x] **2.4 Tổng quan: "Nhân viên dẫn đầu" and "Điểm KPI theo tổ đội"** (R8.6, R8.9, R8.10).
  Difficulty MEDIUM.

  Steps:
  1. New component `RankedList` (`src/components/reporting/overview/RankedList.jsx`): rows with
     rank number, name, optional secondary text, value (tabular numbers), a 4px bar relative to
     the top value; each row is a button when `onSelect` is given; tooltip content via a render
     prop, shown on hover and on focus through the shared tooltip.
  2. New pure function `rankStaff(staffRows, { metric, count })` in `overviewMath.js`: sorts by
     `kpi` or `decls` descending, ties by name ascending (`localeCompare` with `'vi'`), returns
     the first `count` rows (`'all'` returns all).
  3. "Nhân viên dẫn đầu": controls "Điểm KPI / Tờ khai" and a select "5 người / 10 người /
     20 người / Tất cả"; default KPI and 5. Store both in the existing report preferences
     (`useReportViewerPreferences.js`; read how the old widget's `metric` and
     `visibleCountPreference` were stored and reuse those fields). Tooltip: name, team, tờ khai,
     điểm KPI, số doanh nghiệp. Click: view `staff` with that person in the search param.
  4. "Điểm KPI theo tổ đội": `RankedList` of teams; tooltip điểm KPI, share, tờ khai, số nhân
     viên; click opens view `teams` with that team selected.
  5. Remove the old `TopStaffWidget` and `TeamPieWidget` code once unused.

  Test table (`rankStaff`, input rows A(kpi 10, decls 5), B(kpi 30, decls 2), C(kpi 30, decls 9)):

  | Options | Result order |
  |---|---|
  | `{ metric: 'kpi', count: 2 }` | B, C |
  | `{ metric: 'decls', count: 2 }` | C, A |
  | `{ metric: 'kpi', count: 'all' }` | B, C, A |
  | `{ metric: 'decls', count: 5 }` | C, A, B |

  Component tests: switching the metric reorders the list; changing the count changes the number
  of rows; clicking a row calls `onSelect` with that person.
  Verify: tests, typecheck, lint, build, screenshot.

- [x] **2.5 Tổng quan: companies** (xong 2026-02-03, xem progress.md) (R8.7, R8.8, R8.10; `design.md` 4.6). Difficulty MEDIUM.

  Files: new `src/components/reporting/companyInsights.js`, `tests/companyInsights.test.js`,
  the overview components.

  Steps:
  1. Find the real field names first (MST, company name, registration date, loại hình, KPI
     points) in `src/components/dataImporter/dataImporterConfig.js` and the reporting utilities;
     write them in the ledger. The function takes the rows plus an optional `fields` map so the
     test can use short names.
  2. Implement `buildCompanyInsights(rows, { from, to })` exactly as `design.md` 4.6.
  3. "Doanh nghiệp nhiều tờ khai nhất": `RankedList`, select "5 công ty / 10 công ty / 20 công
     ty" (default 5, stored with the report preferences), badge "mới" for new companies,
     tooltip: MST, share of the period, điểm KPI when available. Click: view `staff`, section
     "Theo doanh nghiệp", filtered to that MST.
  4. Strip cell "Doanh nghiệp": the count, with "n mới trong kỳ"; it is a button that opens a
     popover listing the new companies (name, MST, first date, declarations).
  5. "Cơ cấu tờ khai": stacked bar nhập / xuất and the 5 most used loại hình as small ranked
     rows, with tooltips (count and share).

  Test table (`from 01/11/2026`, `to 30/11/2026`; rows as MST, name, date):

  | Rows | Expected |
  |---|---|
  | (`111`, A, 05/11/2026), (`111`, A, 10/11/2026), (`222`, B, 07/11/2026), (`222`, B, 20/09/2026) | companies: A 2 decls `isNew` true, B 1 decl `isNew` false; `companyCount` 2; `newCompanyCount` 1 |
  | (`333`, C, 30/11/2026) | C counted (end date inclusive), `isNew` true |
  | (`333`, C, 01/12/2026) | no companies |
  | (no MST, D, 05/11/2026) | ignored |
  | (`444`, E, unreadable date) | ignored |
  | two companies with equal counts | ordered by name ascending |

  Stop if: declaration rows are not available to the report page without a new server endpoint;
  report what is available instead.
  Verify: tests, typecheck, lint, build, screenshot.

- [x] **2.6 Tổng quan: "Việc cần xử lý"** (R8.11). Difficulty MEDIUM.

  Steps: new pure function `buildTodoRows({ unassignedStaff, unassignedTeam, unreviewedAlerts, pendingAdjustments, can })`
  in `src/components/reporting/overview/todoRows.js` returning rows
  `{ id, count, tone, text, linkLabel, target }` for counts above 0, in that order; `can` flags
  drop rows the user may not act on (guests see the first two as information without a link).
  Counts: unassigned staff and team from the same source the declarations list strip uses
  (`git grep -n "Chưa gán nhân viên" -- src/components/dataImporter`), unreviewed alerts from the
  summary of `GET /api/v4/declarations/imports/alerts`, pending adjustments from the report read
  model. Links go to the page with the filter applied through URL params. All zero: the panel
  says "Không có việc tồn". Never send a request the user's permissions will fail.

  Test table:

  | Input | Rows |
  |---|---|
  | all 0 | none |
  | staff 12, team 5, alerts 3, pending 2, all allowed | 4 rows in that order with those counts |
  | staff 12, others 0 | 1 row |
  | alerts 3 but `can.reviewAlerts` false | no alerts row |

  Stop if: a count needs a new server endpoint.
  Verify: tests, typecheck, lint, build, screenshot. Then compare the whole Tổng quan with
  `mockups/c-report.png` at 1440 and fix spacing, order and density differences.

- [x] **2.7 View "Theo tổ đội"** (R8.12; `design.md` 4.2). Difficulty MEDIUM.

  Steps: one toolbar (search, "Bảng / Biểu đồ"), one sortable table with the columns of 4.2
  (`aria-sort`, sort in URL `sort=<column>:<asc|desc>`, default `kpi:desc`), "Tỷ trọng" as bar
  plus percent, change against the previous period with sign and colour; a row opens the team
  detail (members table, mini trend) using the data of `TeamDetailCard.jsx`; a member links to
  view `staff`. New pure function `sortRows(rows, sort)` with a test table (numbers numeric,
  text with `localeCompare('vi')`, stable). Keep every feature of `ReportingTeamSection.jsx`;
  list them before and after in the ledger. No nested cards.
  Verify: tests of the section, typecheck, lint, build, screenshots (table, detail open).

- [x] **2.8 View "Theo nhân viên"** (R8.12; `design.md` 4.3). Difficulty MEDIUM.

  Steps: toolbar (search, team filter, switch "Theo nhân viên / Theo doanh nghiệp"), sortable
  tables with the columns of 4.3 (reuse `sortRows`), totals in the footer, pagination or
  virtualisation above 50 rows, a row opens a side panel with the breakdown from
  `StaffDetailCard.jsx` and `CompanySummaryTable.jsx`; URL params `q`, `team`, `by`, `sort`
  restore the view (this is what the click-through of 2.4 and 2.5 opens). The scope explorer's
  functions become these filters; nothing is dropped (before and after list in the ledger).
  Verify: tests, typecheck, lint, build, screenshots (both tables, panel open).

- [x] **2.9 Views "Điểm cộng trừ" and "Lịch gửi báo cáo"** (R8.12; `design.md` 4.4, 4.5).
  Difficulty MEDIUM. Two commits are fine (one per view).
  Status 28/11/2026: DONE — step 1 view `adjustments` committed `f419a78` (browser acceptance 26/26), step 2 view `schedule` committed in the follow-up commit (browser acceptance 18/18). Ledgers in `progress.md`. Full-suite (`pnpm test:safe:all`) deferred to checkpoint 2.10 as designed; targeted suites (91 tests), typecheck, lint, build 3/3 all green. Known pre-existing bug found during acceptance (not caused by this task): export-audit + notifications-stream 401 when logged in — bead `cng-khhb` P1.

  Steps:
  1. Điểm cộng trừ: strip (Tổng cộng, Tổng trừ, Đã duyệt, Chờ duyệt), toolbar (search, status,
     team) and the link "Mở trang Điểm cộng trừ", one sortable table. Read only. Data and
     behaviour of `ReportingAdjustmentsPanel.jsx` stay.
  2. Lịch gửi báo cáo (not for guests): three sub-tabs "Lịch gửi", "Mẫu báo cáo", "Lịch sử xuất";
     schedules as a table with a primary action "Tạo lịch gửi" that opens one dialog holding the
     existing form fields (create and edit); templates as a table with Dùng / Đổi tên / Xoá;
     export history embeds `ExportAuditReport` with one toolbar row. Destructive actions
     confirm. Saving shows "Đang lưu…" then "Đã lưu lịch gửi"; errors say what to do next.
     `ReportingPanels.tsx` is 857 lines: split the schedule parts into files under
     `src/components/reporting/schedule/` while you are there.
  3. Before and after list of every control of both old panels in the ledger.

  Verify: tests of both panels, `pnpm test:safe`, typecheck, lint, build, screenshots.

- [x] **2.10 Phase 2 checkpoint.** `pnpm test:safe:all`; measure script `0 FAIL`; screenshots of
  the five views in light and dark at 1440 and of Tổng quan at 390 in `.tmp/ui-refresh/2.10/`;
  run the UI skill review protocol over `src/components/reporting`. Record in the ledger.
  Continue with Phase 3.

  Status 28/11/2026: DONE — full suite 4021/4040 pass (9 fail đều disposition bằng bead: 5 pre-existing `cng-flxh`/`cng-zoxx`, 2 stale theo spec 2.9b `cng-9gs4`, 2 e2e chưa phân loại `cng-3y71`); measure script **88 PASS 0 FAIL** trên 6 tab guest-visible; 12/12 ảnh bắt buộc + 1 ảnh modal dark trong `.tmp/ui-refresh/2.10/` đã xem bằng mắt — 5 view redesign thích nghi dark đúng, một khuyếm khuyết nhất quán duy nhất là wrapper `ReportCenterPanel.jsx` thời Lumina Ivory (bead `cng-s0fn` P2, đúng phạm vi Phase 3); review protocol trên `src/components/reporting` pass với nợ token live trong `StaffDetailCard`/`TeamDetailCard` (bead `cng-k5xz` P3) và raw palette legacy defer `cng-mtl8`. Ledger đầy đủ đầu `progress.md`. Khuyến nghị Phase 3 mở đầu bằng `cng-9gs4` + `cng-3y71` + `cng-khhb` để suite xanh trở lại.

---

## Phase 3. One pass per remaining screen (needs Phase 2; the report views were done in Phase 2)

Same recipe for each task, Difficulty MEDIUM, one screen per commit:

1. Open the screen at 1440 and 390, light and dark; save "before" screenshots.
2. Apply the skill: layout order (section 3), two boxes deep, one primary action, tokens instead
   of raw palette classes and hex (section 4), copy (section 6), press and focus states,
   accessibility (section 8). Keep every feature and every `data-testid`.
3. Run the review protocol (skill section 11) on the touched files and paste the result.
4. Verify: the screen's tests, typecheck, lint, build, "after" screenshots,
   `node .cutover/measure-shell.mjs --phase 1`.
5. Grep gate on the touched files: no raw palette class, no `transition-all`, no `backdrop-blur`.
6. Guest check: open the screen logged out; data shows, the read-only line shows, no enabled write control, no failed request.

- [x] 3.1 Tờ khai: Danh sách (`src/components/importWorkspace/ImportListTab.tsx`, `src/components/dataImporter/*`)
- [x] 3.2 Tờ khai: Nhập dữ liệu and Cài đặt (`src/components/importWorkspace/importWizard/*`, `settings/*`)
- [x] 3.3 Gán MST và Đại lý (`MstHqContainer.tsx`, `MSTAssignment.tsx`, `HQAgencyManager.tsx`, `mst-assignment/*`, `hq-agency-manager/*`) — **MỞ RỘNG thành spec riêng `.kiro/specs/mst-assignment-periods/` (29/11/2026)**: Lan yêu cầu không chỉ refresh UI mà làm lại cả backend — giai đoạn gán MST, MST mới tự đăng ký từ import, resolver server dùng chung cho ECUS+Excel, áp dụng lại cho tờ khai cũ. Task này được thực hiện qua spec đó (23 task A1–E2); phần UI thuần túy là task D1–D5 trong spec mới, phần HQ agency token-refresh là D6. Tick ở đây khi spec mới xong E2.
- [x] 3.4 Tổ đội (`TeamManager.tsx`, `team-manager/*`) — **MỞ RỘNG thành spec riêng `.kiro/specs/team-roster-upgrade/` (03/12/2026, epic `cng-2kqj`)**: Lan yêu cầu nâng cấp cả giao diện lẫn tính năng — chuyển tổ theo ngày, cho nghỉ thay vì xóa, trưởng tổ, tên gọi khác, số liệu tháng, mục "Cần xử lý". Task này được thực hiện qua spec đó (23 task A1–D3). Tick ở đây khi spec đó xong D3. **Đã xong 04/12/2026 (D3 xanh, epic `cng-2kqj` đóng).**
- [x] 3.5 Quy tắc KPI (`RulesEditor.tsx`, `rules-editor/*`) — **MỞ RỘNG thành spec riêng `.kiro/specs/kpi-reconcile-and-rules/` (01/12/2026, epic `cng-6y3v`)**: Lan yêu cầu không chỉ refresh UI mà làm cả đối chiếu giấy phép trên máy chủ và màn Quy tắc KPI mới (xem trước tác động, so sánh thay đổi, cảnh báo cấu hình). Phần màn hình là nhóm D (D1–D5) của spec đó. Tick ở đây khi spec đó xong E3.
- [x] 3.6 Điểm cộng trừ (`KPIAdjustments.tsx`, `kpi-adjustments/*`) — **MỞ RỘNG thành spec riêng `.kiro/specs/kpi-adjustments-upgrade/` (04/12/2026, epic `cng-ojm6`)**: Lan yêu cầu nâng cấp cả giao diện lẫn tính năng — một màn hình theo tháng, người duyệt nhập có hiệu lực ngay, nhân viên chỉ đề xuất cho chính mình, giữ duyệt tự động, chọn tờ khai tự điền, chấm điểm cả tổ, nhập từ Excel, thông báo chuông, tải nhanh. Task này được thực hiện qua spec đó (18 task A1–D1, nghiệm thu D2–D3). Tick ở đây khi spec đó xong D3. **Đã xong 05/12/2026 (D2 127/128 + 1 finding P3 `cng-1v67`, D3 xanh, epic `cng-ojm6` đóng).**
- [x] 3.7 Sức khoẻ dữ liệu and Quản trị (`DataHealthDashboard.tsx`, `AccountManager.tsx`, `AuditLog.tsx`, `ExportAuditReport.tsx`)
- [x] 3.8 Shell leftovers: `NotificationCenter.tsx` (M8), `CommandCenter.tsx`, `Login.tsx`, `ChangePasswordDialog.tsx`, `ThemeToggle.tsx`, toasts, empty and error states
  > 2026-12-14: tasks 3.7 and 3.8 are replaced by the spec `.kiro/specs/admin-area-upgrade/` (epic `cng-gtdy`), which Lan asked for to upgrade features as well as looks. Do not execute 3.7 or 3.8 from this file; tick both when task G3 of that spec is done.
  > 2026-12-16: G3 of `admin-area-upgrade` done (acceptance G1–G3 in its `progress.md`); 3.7 and 3.8 ticked.

---

## Phase 4. Finish and accept

- [ ] **4.1 Whole-app review.** Run the UI skill's review protocol over `src/components`; fix or
  open beads. Gates over all of `src/`: `git grep -n -E "transition-all|transition:\s*all" -- src`
  prints nothing; raw palette classes remain only in files listed in one follow-up bead with
  the file list; no "Hỗ trợ", "Dashboard", "Operator", "Top " in user-facing strings.

- [ ] **4.2 Proof.** Run now and paste the last lines of each into the ledger:
  `pnpm test:safe:all`; `pnpm lint`; `pnpm run typecheck:frontend`;
  `pnpm run typecheck:server-v4`; `pnpm run build:safe`; restart API and UI;
  `node .cutover/measure-shell.mjs --phase 1 --tabs reports,import,mst-hq,teams,rules,adjustments`;
  `node .cutover/accept-public-viewer-api.mjs`. Compare the total size of `dist/assets/*.js` with
  the Phase 0 baseline (R10.4).

- [ ] **4.3 Acceptance against the requirements.** Write
  `.kiro/specs/ui-refresh-2026/acceptance.md`: one row per requirement id R1.1 to R11.4 and per
  decision L1 to L11 with columns `Requirement | Evidence (command output line or screenshot path) | Đạt / Chưa đạt`.
  Evidence must come from this task's fresh runs or from screenshots you open now. Walk these
  flows in the browser and record each (screenshots in `.tmp/ui-refresh/4.3/`):
  1. Guest: open the app, land on Báo cáo KPI; switch the four guest views; change the ranking
     and the number of people; hover a chart point; click a company and land on the filtered
     view; open Tờ khai, Gán MST và Đại lý, Tổ đội, Quy tắc KPI, Điểm cộng trừ and see data with
     the read-only line; no bell; no "Hỗ trợ & Đào tạo".
  2. Logged in (ask Lan for an account if `.env.cutover.local` has none you can read inside a
     script; never print it): bell works; account menu works; Lịch gửi báo cáo opens; one edit
     on the declarations list saves and shows "Đã lưu…"; delete any test data you created.
  3. 390px wide: drawer navigation, no sideways scroll on Báo cáo KPI and Tờ khai.
  4. Dark theme: Báo cáo KPI and Tờ khai readable, charts use the dark chart colours.
  Any "Chưa đạt": fix it (it is part of this spec) and rerun, or, if it needs Lan, list it.
  Then update `task.md`, `docs/open-backlog.md`, close the beads and the epic if everything
  passed, `pnpm bd:check`, commit. Open follow-up beads for the ideas in `design.md` 4.7 "not in
  scope".

- [ ] **4.4 Final report to Lan** (Vietnamese, plain words): what changed for users, page by
  page; how to try it (address `http://127.0.0.1:4180`, steps); the acceptance table summary
  (how many Đạt, which Chưa đạt and why); list of local commits (`git log --oneline` since
  `3 commits before task 0.1`); what is left as beads; decisions made on Lan's behalf; reminder
  that nothing was pushed. Stop the servers you started unless Lan is using them.

## Dependency graph

```
0.1 -> 0.2 -> 0.3 -> 0.4 -> 0.5 -> 0.6
0.6 -> 1.1 -> 1.2a -> 1.2b -> 1.2c -> 1.3 -> 1.4 -> 1.5
1.5 -> 2.1 -> 2.2 -> 2.3 -> 2.4 -> 2.5 -> 2.6 -> 2.7 -> 2.8 -> 2.9 -> 2.10
2.10 -> 3.1 -> 3.2 -> 3.3 -> 3.4 -> 3.5 -> 3.6 -> 3.7 -> 3.8
3.8 -> 4.1 -> 4.2 -> 4.3 -> 4.4
```

