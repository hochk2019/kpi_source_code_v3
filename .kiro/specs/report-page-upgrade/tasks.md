# Tasks: report page upgrade ("Báo cáo KPI")

> Written 2026-12-08 from Lan's decisions L1 to L16 (third preview, approved). Epic bead: `cng-uewx`. Not started.
> Prompt for the executing model: `handoff-prompt.md`.
> Tasks A1 to F1 are run by the executing model in one go. Tasks F2 and F3 are run by a stronger
> model when Lan asks for the acceptance.

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`requirements.md`, `design.md`, `progress.md`, then the task. For tasks of groups B, C and D
also read `.devin/skills/kpi-ui-craft/SKILL.md` and open `mockup.html` in a browser and click
through it (three themes, six tabs, one team, one person).

## Rules for every task

1. One task = one bead = one local commit. Follow the order at the end. Finish a task completely
   (rule 6) before the next one.
2. Before editing an existing function: list its callers and the tests that call or mock it
   (`pnpm codegraph:sync`, then `pnpm exec codegraph callers <symbol>`; cross-check with
   `git grep -n`). A changed signature changes every caller and every mock in the same task.
3. Test first. Each row of a test table of `design.md` is one red-then-green cycle. Expected
   values come from the tables of `design.md`, never from the code under test.
4. Never: push; `--no-verify`; `--amend` after a failed hook; `git stash`, `git worktree`,
   `git reset --hard`, `git clean`; add or edit a migration; touch `data/storage.sqlite`,
   production or the Docker stack `congno-*`; add a dependency; skip or delete a test to get
   green (the only exceptions: the tests named in task E4 and the test rewrites a task names); print or store a secret; change
   `packages/domain/src/reportingLegacyMath.js`, `shared/reportingLegacyMath.js` or what
   `computeKPI` returns; call `POST /sync/run`, `POST /imports/ecus-preview` or
   `POST /imports/ecus-commit` on the test stack (its ECUS connection is the real one).
5. Scope: touch only the files a task names plus their tests. A problem outside the task: a
   small, safe bug gets a regression test and a note in `progress.md`; anything else gets a bead
   (`bd create "<title>" -t bug -p 3`, no parentheses in titles) and a line in
   `docs/open-backlog.md`, then you continue.
6. A task is finished only when: steps done; its tests green; every "Verify" command run now and
   its last lines pasted into `progress.md`; the task ticked here; the bead closed (create it
   first: `bd create "report <task id> <short title>" -t task -p 2 --parent cng-uewx`);
   `task.md` updated (5 lines Done / Verify / Risk / Decision / Next); `docs/open-backlog.md`
   reconciled; `pnpm bd:check` OK; then the commit of rule 1.
7. Commit: stage only the files of the task with `git add -- <paths>`; never `git add -A`; never
   stage `.gitignore`, `data/storage.sqlite`, `.devin/config.local.json`, `.tmp/`, `.cutover/`.
   Message in the style of `git log --oneline -8`, saying why; write it to a file with the file
   tool and use `git commit -F <file>`; delete the file after the commit.
8. Stop and ask Lan (in Vietnamese, 2-3 options, a recommendation) only when: a "Stop if" is hit;
   a file or symbol named in the task does not exist; a test outside the task fails and the cause
   is not your change and is not small; three fix attempts on one problem have failed; a visible
   product choice is not covered by `design.md` or the mockup. Everything else: decide, note it
   in `progress.md`, continue.
9. Heavy runs (AGENTS.md section 3): one at a time; full suites only through
   `pnpm test:safe:all`; builds only through `pnpm run build:safe`. Single test files:
   `pnpm exec vitest run <file> --maxWorkers=2` (frontend and domain) and the same with
   `--environment node` (files under `tests/server-v4/`).
10. Test stack (AGENTS.md section 8). The API runs `dist/server-v4`: after a server or
    `packages/` change run `pnpm run build:server-v4`, then restart
    `pwsh -NoProfile -File .cutover/start-api.ps1` in the background. The UI for a browser
    check: `pwsh -NoProfile -File .cutover/run-ui.ps1` (port 4180). Stop the servers you started
    when the run ends, unless Lan is using them.
11. Shell: commands that need `node` or `pnpm` run in PowerShell (WSL has no node). The shell
    transport loses `$name`, `$(...)` and text between backticks even inside quotes: never put
    file content in a shell command. Write and edit files with the file tools; for a scripted
    edit write the script to `.tmp/<name>.tmp.py` with the file tool and run it. Delete
    `.tmp/*.tmp.*` before each commit (eslint scans `.tmp`).
12. Vietnamese text: files are UTF-8 without BOM, LF line ends for new files; read the file again
    after editing. Every sentence a user sees comes from `design.md`; do not reword it.
13. No new or rewritten file over 400 lines. A pure function reads no clock.
14. Browser look (tasks B1 to D3): the script `.cutover/shot-report-page.mjs` of task B1 takes
    the screenshots; open every PNG it writes and look at it before saying a task is done.
    Playwright with 1 worker; never while a full test run or a build is running.

---

## Group A: data (server, domain, client)

### [x] A1 Period helpers

Files: new `packages/domain/src/reportPeriods.js`, new `shared/reportPeriods.js` (one line:
re-export, copy the form of `shared/companyInsights.js`), new `tests/reportPeriods.test.js`;
edit `src/components/reporting/teamsViewModel.js`, `tests/reportingTeamsViewModel.test.js`.

Steps:
1. Write `tests/reportPeriods.test.js` from `design.md` 3.1, rows 1 to 18. See it fail.
2. Implement the four functions with UTC date arithmetic.
3. `computePreviousWindow(from, to)` in `teamsViewModel.js` returns `previousWindow(from, to)`
   (import from `../../../packages/domain/src/reportPeriods.js`). Update its tests to rows 1, 6,
   7, 9 of the table.

Not allowed: a `Date` built from local time parts; reading the clock.
Done when: the two test files are green.
Verify: `pnpm exec vitest run tests/reportPeriods.test.js tests/reportingTeamsViewModel.test.js --maxWorkers=2`;
`pnpm lint`.
Difficulty: low. The whole-month rule is the only trap: test rows 2, 3, 4, 8.

### [x] A2 Daily series and licence count

Files: new `packages/domain/src/reportDaily.js`, new `shared/reportDaily.js`, new
`tests/reportDaily.test.js`.

Steps: tests from `design.md` 3.2 rows 1 to 6 first; then the three functions.
Stop if: after task A4, on the test stack for 2026-11-01..2026-11-30, the sum of `licenses` over
the declaration rows differs from `summary.licenses` (check it in F1; write the two numbers in
`progress.md`).
Done when: the test file is green.
Verify: `pnpm exec vitest run tests/reportDaily.test.js --maxWorkers=2`.
Difficulty: low.

### [x] A3 Trend of six months, extras, previous summary

Files: new `packages/backend-shared/src/reporting/reportingTrend.js` and `.d.ts`, new
`packages/backend-shared/src/reporting/reportingViewExtras.js` and `.d.ts`; edit
`packages/backend-shared/src/reporting/reportingReadModels.js` (only add `export` in front of
`function groupRowsByMonth` and `function createMonthlyRange`) and its `.d.ts`, `index.js`,
`index.d.ts` of the same folder; new `tests/reportingTrend.test.js`,
`tests/reportingViewExtras.test.js`.

Steps:
1. Copy the roster `M` and `plainRow` of `tests/reportTeamTimeline.test.js` into a shared test
   helper `tests/helpers/reportFixtures.js` (export `M`, `plainRow`, and the fixture `T` of
   `design.md` 3.3); do not change `tests/reportTeamTimeline.test.js`.
2. Tests of `design.md` 3.3 rows 1 to 9. See them fail. Implement `buildReportingTrend`.
3. Tests of `design.md` 3.4 rows 1 to 6. See them fail. Implement the four functions.
4. Write the `.d.ts` files in the style of `reportingReadModels.d.ts`.

Not allowed: changing what `buildReportingReadModels` returns; a cache.
Done when: both test files are green and `tests/reportingReadModels.test.js` is green unchanged.
Verify: `pnpm exec vitest run tests/reportingTrend.test.js tests/reportingViewExtras.test.js tests/reportingReadModels.test.js --maxWorkers=2`.
Difficulty: medium. If a team of row 1 to 6 comes out differently (for example an extra
"Chưa gán tổ đội"), print `report.teams.list` of that month, find why, and fix the filter of
`design.md` 3.3 step 3, not the expected values.

### [x] A4 Service, controller, route

Files: `server-v4/src/modules/reporting/reportingService.ts`, `reportingController.ts`,
`reportingRoutes.ts`; `tests/server-v4/reportingService.test.js`;
`tests/server-v4/runtimeRoutes.test.js` (route cases) and
`tests/server-v4/publicViewerMode.test.js` (guest case); both already call
`/api/v4/reporting/view`.

Steps (`design.md` 3.5):
1. Tests first: `getView` for a one-month period returns `summary.trend.series` with six
   entries, `summary.previous` with `range` equal to `previousWindow`, `summary.daily` with one
   entry per day, items with `daily`, `rowCount`, `licensedDecls`, `adjustmentMetrics`;
   `rows: false` returns items without `rows`; `rows` absent returns them; `getDetail` returns
   the rows of one staff key and `[]` for an unknown key; the route answers 400
   `invalid_scope` for `scope=x`; a guest (public viewer) can read `/detail`.
2. Implement. Read how `tests/server-v4/reportingService.test.js` mocks
   `@kpi/backend-shared/reporting`: the new functions must be real in those tests (extend the
   mock with `vi.importActual` as it already does).
3. `pnpm run typecheck:server-v4`.

Done when: tests green; typecheck clean.
Verify: `pnpm exec vitest run tests/server-v4/reportingService.test.js tests/server-v4/runtimeRoutes.test.js tests/server-v4/publicViewerMode.test.js --environment node --maxWorkers=2`;
`pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.
Difficulty: medium.

### [x] A5 API client

Files: `packages/api-client/src/reportingClient.js`, `reportingClient.d.ts`,
`tests/reportingClient.test.js`.

Steps: one failing test per field of `design.md` 3.6, then the code. Add
`fetchReportingDetailRows`. Keep every existing test green unchanged.
Done when: `tests/reportingClient.test.js` green; `pnpm run typecheck:frontend` clean.
Verify: `pnpm exec vitest run tests/reportingClient.test.js --maxWorkers=2`; `pnpm run typecheck:frontend`.
Difficulty: low, but easy to forget a field: tick each bullet of 3.6 in `progress.md`.

---

## Group B: shared controls, URL, links

### [x] B1 Tabs, segmented control, one tooltip (R1)

Files: new `src/components/reporting/shared/SegmentedControl.jsx`, `ReportTooltip.jsx`; edit
`ReportViewTabs.jsx`, `overview/TrendChart.jsx`, `overview/TeamKpiPanel.jsx`,
`overview/LeadingStaffPanel.jsx`, `overview/RankedList.jsx`, `overview/TopCompaniesPanel.jsx`,
`overview/DeclCompositionPanel.jsx`, `ReportTeamsView.jsx` (display toggle and the tooltip of
`TeamMiniTrend`); delete `overview/ChartTooltip.jsx`; tests `tests/reportViewTabs.test.jsx`, new
`tests/reportSharedControls.test.jsx`, the tests of the edited panels; new
`.cutover/shot-report-page.mjs`.

Steps:
1. Tests: the selected tab has the class with `--ds-nav-active-text`; `SegmentedControl` renders
   `role="group"`, `aria-pressed`, calls `onChange`; `ReportTooltipBox` has no `dark:` class and
   uses the three tokens of `design.md` section 4.
2. Implement the two components; replace every toggle group and every tooltip named above.
3. Compute the contrast table of `design.md` section 4 (a small node script in `.tmp/`, deleted
   after) and paste the nine ratios into `progress.md`.
4. Write `.cutover/shot-report-page.mjs`: log in as admin the way
   `.cutover/accept-declarations-ui.mjs` does (`openSession`), set the theme through the storage
   key of `src/designSystem/themeTokens.js`, open
   `?tab=reports&view=<view>&range=custom&from=2026-11-01&to=2026-11-30`, hover the first chart
   point, and save `.tmp/report-shots/<view>-<theme>.png` at 1440x900 for the views and themes
   given as arguments (default: `overview` in `light`, `dark`, `high-contrast`).
5. Run it, open the three PNGs: the selected tab and the tooltip are readable in each.

Stop if: a ratio of step 3 is under 4.5.
Done when: tests green; three screenshots looked at; gates of `kpi-ui-craft` section 11 step 5
print nothing for `src/components/reporting/shared` and the edited files.
Verify: `pnpm exec vitest run tests/reportViewTabs.test.jsx tests/reportSharedControls.test.jsx tests/trendChart.test.jsx tests/reportOverviewView.test.jsx tests/reportTeamsView.test.jsx --maxWorkers=2`;
`pnpm lint`; `pnpm run typecheck:frontend`.
Difficulty: medium (many small replacements). Do one panel, run its test, then the next.

### [x] B2 Period and open detail in the URL (R7.2)

Files: new `src/components/reporting/reportUrlState.js`, `tests/reportUrlState.test.js`; edit
`reportViews.js` (add `companies` to `REPORT_VIEWS` and its label; the view renders the text
"Đang xây dựng" until task D3), `tests/reportViews.test.js`, `useReportViewerPreferences.js`,
`ReportViewer.tsx`, `tests/reportViewer.views.test.jsx`.

Steps: tests of `design.md` section 5 rows 1 to 6; implement; on mount the URL wins over the
stored preference; a period change writes the URL (`replaceState`) and the preference; add the
button "Sao chép liên kết" (`design.md` section 11) with a test of the two toasts.
Done when: tests green; opening
`?tab=reports&view=teams&range=custom&from=2026-11-01&to=2026-11-30` in the browser shows that
period (screenshot `teams-light.png` shows the two dates).
Verify: `pnpm exec vitest run tests/reportUrlState.test.js tests/reportViews.test.js tests/reportViewer.views.test.jsx tests/reportViewer.test.jsx --maxWorkers=2`; `pnpm lint`; `pnpm run typecheck:frontend`.
Difficulty: medium. `sort` and `team` are shared param names between views: keep the existing
canonicalisation of `ReportViewer.tsx` when the view changes.

### [x] B3 Deep links, "Việc cần xử lý", fresh line, "Cách tính điểm" (R7, R2.5)

Files: new `shared/reportLinks.js` under `src/components/reporting/`, `ReportFreshLine.jsx`,
`ScoringInfo.jsx`, `tests/reportLinks.test.js`, `tests/reportFreshLine.test.jsx`; edit
`overview/todoRows.js`, `overview/TodoPanel.jsx`, `tests/reportingTodoRows.test.js`,
`ReportViewer.tsx`.

Steps:
1. Check the tab ids (`design.md` section 7, last paragraph) and write what you found in
   `progress.md`.
2. Tests of section 7 rows 1 to 5, then `reportLinks.js`.
3. Rewrite `buildTodoRows` and its tests from the table of 6.5. The report page fetches the
   strip of `GET /api/v4/declarations/page` once per period (read
   `src/components/declarations/declarationsApi.js` for the call form; build the query yourself,
   do not import the declarations page hook). Remove the call of `/declarations/imports/alerts`
   from `ReportViewer.tsx`. `TodoPanel` renders `<a href>`.
4. `ReportFreshLine` and `ScoringInfo` (`design.md` section 11); remove the note block from the
   overview.
5. Browser: click each link of "Việc cần xử lý" on the test stack; the declarations page opens
   with the matching chip active and the same count. Write the four counts in `progress.md`.

Stop if: the count of a row differs from the count the declarations page shows after the click.
Done when: tests green; step 5 done; a guest sees the rows without links and no request answers
401 or 403 (check the network log in the script of B1 run logged out, or with `curl`).
Verify: `pnpm exec vitest run tests/reportLinks.test.js tests/reportingTodoRows.test.js tests/reportFreshLine.test.jsx tests/reportOverviewView.test.jsx --maxWorkers=2`; `pnpm lint`; `pnpm run typecheck:frontend`.
Difficulty: medium.

---

## Group C: overview

### [x] C1 Strip, layout, one trend chart of six months (R2.1, R3.1 to R3.3)

Files: `overview/overviewMath.js`, `overview/KeyNumbersStrip.jsx`, `overview/TrendChart.jsx`,
`ReportOverviewView.jsx`, `ReportViewer.tsx`; tests `tests/overviewMath.test.js`,
`tests/keyNumbersStrip.test.jsx`, `tests/trendChart.test.jsx`,
`tests/reportOverviewView.test.jsx`.

Steps:
1. Tests of `design.md` 6.1 rows 1 to 4; the cell with `subvalue` and tooltip; strip cells as
   links or view switches.
2. The layout of section 6: four rows `2fr 1fr` in the order of the diagram (the blocks
   "Nhận định trong kỳ" and "Khối lượng theo ngày" render nothing until C3 and C4), and the
   captions of L8; test: the order of the block titles in the rendered overview and the caption
   of the trend.
3. `buildTrendChartRows(series)` and `buildTrendTooltipLines(row)` without `metric` (rows 1 to
   3 of 6.2; rewrite their old tests); `TrendChart` mode `all` (bar, line, dashed line, legend)
   and mode `team`; table mode columns of 6.2. Tests: six months for a one-month period; the
   three legend texts; mode `team` shows one column per team in the table.

Done when: tests green; screenshot `overview-light.png` shows six months, columns and a line in
one chart, and the new order.
Verify: the four test files; `pnpm lint`; `pnpm run typecheck:frontend`.
Difficulty: medium. Two Y axes in Recharts: `yAxisId="left"` on the bar, `yAxisId="right"` with
`orientation="right"` on both lines.

### [x] C2 Leading staff that fills its cell, team panel with two donuts (R3.4, R3.5)

Files: `overview/TeamKpiPanel.jsx` (split the modes into `overview/teamModes/*.jsx` if the file
would pass 400 lines), new `overview/teamShareModel.js`, `overview/rankModel.js`,
`shared/RankMove.jsx`, `overview/LeadingStaffPanel.jsx`, `overview/RankedList.jsx`,
`useReportViewerPreferences.js`, `src/App.css` (only if the list rules of 6.2 cannot be written
with utility classes); tests `tests/reportRankModel.test.js`, `tests/reportTeamShareModel.test.js`,
the tests of the two panels, the preference test that covers `sanitizeTeamPanelView` and the
sanitiser of `topStaffVisibleCount`.

Steps:
1. `buildRankMoves` rows 1 to 4; `RankMove`; rows of `LeadingStaffPanel` show it.
2. `LeadingStaffPanel`: the select with the five values, default `auto`; the list classes of
   6.2 for `auto` and for the fixed values; the link under the list. Tests: five options;
   default `auto` for an empty preference; a stored `10` is kept; `auto` renders at most 30 rows.
3. `buildTeamShares` rows 1 to 4; mode `share` with two donuts and the legend table; default
   mode `share`; four buttons; modes `trend` and `prev`; the count-only line; mode `prev`
   tooltip without the third line when the previous value is 0; hover dims the other teams in
   both donuts (CSS opacity, 150ms).
4. Browser: screenshots at 1440 of the overview with the select on "Tự động", then "Tất cả":
   the leading-staff panel is exactly as tall as the trend panel in both; in "Tự động" the last
   visible row is whole; in "Tất cả" the list scrolls inside the panel. Also at 390 wide.

Stop if: the last visible row of "Tự động" is cut at any of the four widths of `kpi-ui-craft`
section 2 step 5 after two attempts with the CSS of 6.2 (report with the screenshots).
Done when: tests green; step 4 looked at in `light` and `dark`; the four modes looked at.
Verify: the test files above; `pnpm lint`; `pnpm run typecheck:frontend`.
Difficulty: high. No `ResizeObserver`, no `getBoundingClientRect`: the height comes from CSS
only.

### [x] C3 "Nhận định trong kỳ" (R3.6)

Files: new `overview/insights.js`, `overview/InsightsPanel.jsx`, `tests/reportInsights.test.js`,
`tests/reportInsightsPanel.test.jsx`; edit `ReportOverviewView.jsx`.

Steps: tests of 6.3 rows 1 to 4 plus one test per rule at its threshold (4.9 and 5.0 for
`decls-change`; 9.9 and 10.0 for `team-up`; −9.9 and −10.0 for `team-down`; 14.9 and 15.0 for
`top-company`); implement; the panel renders a list, each remark with its tone dot and, when it
has a target, a link that switches the view.
Done when: tests green.
Verify: `pnpm exec vitest run tests/reportInsights.test.js tests/reportInsightsPanel.test.jsx --maxWorkers=2`; `pnpm lint`.
Difficulty: low. Texts must match the table character for character.

### [x] C4 "Khối lượng theo ngày" as a column chart (R3.7)

Files: new `overview/volumeModel.js`, `overview/DailyVolumeChart.jsx`,
`tests/reportVolumeModel.test.js`, `tests/reportDailyVolumeChart.test.jsx`; edit
`ReportOverviewView.jsx`.

Steps: tests of `design.md` 6.4 rows 1 to 7; implement the two functions; the component (two
toggles, average line with its label, weekend colour, value above the peak, legend texts, bar
click as a deep link, table alternative with a link per day) with tests for the legend text of
each mode, the table mode and the `truncated` note.
Done when: tests green; screenshots of "Theo ngày" and "Theo thứ" in the three themes: weekend
and working-day columns are distinguishable in each.
Verify: the two test files; `pnpm lint`; `pnpm run typecheck:frontend`.
Difficulty: medium. Weekday from a `YYYY-MM-DD` string: use `Date.UTC` and `getUTCDay()`
(0 is Sunday; the model wants 1 = Thứ Hai .. 7 = Chủ nhật). Test row 1 fixes it.

### [x] C5 Motion (R9)

Files: new `shared/motion.js`, `tests/reportMotion.test.jsx`; edit `src/App.css` (the class
`report-enter`, inside the reduced-motion media query), `overview/KeyNumbersStrip.jsx`,
`ReportOverviewView.jsx`, the charts of the overview, `overview/RankedList.jsx`.

Steps: tests of `design.md` section 12; implement; remove `useReducedMotion` from
`TrendChart.jsx` in favour of the shared hook.
Done when: tests green; the motion pass of `kpi-ui-craft` section 11 step 2 written into
`progress.md` as its table; with the browser's reduced-motion emulation on, the screenshot
taken 50 ms after load already shows the final numbers.
Verify: `pnpm exec vitest run tests/reportMotion.test.jsx tests/keyNumbersStrip.test.jsx tests/trendChart.test.jsx --maxWorkers=2`; `pnpm lint`;
`git grep -n "transition-all\|transition: all" -- src/components/reporting` prints nothing.
Difficulty: medium. Fake timers and a `requestAnimationFrame` stub in the tests.

---

## Group D: views

### [x] D1 Team detail under the table, with a switcher (R4)

Files: new `TeamDetail.jsx`, `TeamSwitcher.jsx`, `shared/StatStrip.jsx`,
`shared/DailyComboChart.jsx`, `useReportDetailRows.js`; edit `ReportTeamsView.jsx`,
`teamsViewModel.js` (remove `buildTeamMiniTrend`), `ReportViewer.tsx`; tests
`tests/reportTeamsView.test.jsx`, `tests/reportingTeamsViewModel.test.js`, new
`tests/reportTeamDetail.test.jsx`, `tests/reportTeamSwitcher.test.jsx`,
`tests/reportDailyComboChart.test.jsx`, `tests/useReportDetailRows.test.jsx`.

Steps (`design.md` section 8):
1. `StatStrip`, then `DailyComboChart` (columns declarations, line points; tooltip lines in
   that order), each with its test.
2. `useReportDetailRows` (returns `ready` at once when `rowsLoaded`, `loading` then `ready`
   when not, `error` with a working retry).
3. `TeamDetail` (no text "Thành viên:"; the seven strip items with a count-only team showing
   "—"; "Xem n tờ khai chi tiết" shows the table only after the click).
4. `TeamSwitcher` (hidden without a selection; the team buttons in table order; "Tổ sau" on the
   last team selects the first; "Đóng chi tiết" clears the selection; a `<select>` above eight
   teams).
5. `ReportTeamsView`: rows select instead of expanding (`aria-selected`), the detail renders
   under the table, the hint without a selection, "So với kỳ trước" from `report.previous.teams`.
6. Browser at 1440x900: select the first team, scroll to the bottom of the detail: the switcher
   is still visible and not covered by the shell; click another team name: the detail changes
   and the page does not jump. Screenshots in the three themes.

Done when: tests green; step 6 looked at.
Verify: the six test files; `pnpm lint`; `pnpm run typecheck:frontend`.
Difficulty: high (largest UI task). Keep the order of the steps. The sticky offset is the trap:
find which element scrolls (the window or a shell container) before choosing `top`.

### [x] D2 Staff table, quick filters and dialog (R5)

Files: new `StaffDetailDialog.jsx` (split the inner tabs into `staffDetail/*.jsx` if needed);
edit `ReportStaffView.jsx`, `staffViewModel.js`, `ReportViewer.tsx`; tests
`tests/reportStaffView.test.jsx`, `tests/reportingStaffViewModel.test.js`, new
`tests/reportStaffDetailDialog.test.jsx`.

Steps (`design.md` section 9):
1. `attachRanks`, `attachTeamAverage` (rows 1 to 4), `filterStaffByState` (rows 5 to 8).
2. The table columns; the state filter in the URL (`show`).
3. The search box with suggestions: typing filters; choosing a suggestion opens the dialog of
   that person and clears the box. Write in `progress.md` which picker pattern you reused.
4. The dialog: header with rank and movement; "Người trước" / "Người sau" walking the rows the
   table shows and wrapping round, hidden with one row; headers with diacritics; the three inner
   tabs; a count-only person; the URL param `staff` opens the dialog and closing removes it;
   focus returns to the row or to the search box.
5. `ReportStaffView.jsx` stops importing `ReportStaffDetailPanel`.

Done when: tests green; screenshots of the dialog in three themes; no raw palette class in the
files of this task.
Verify: the three test files; `pnpm lint`; `pnpm run typecheck:frontend`;
`git grep -n -E "(bg|text|border)-(gray|white|slate)" -- src/components/reporting/StaffDetailDialog.jsx src/components/reporting/staffDetail` prints nothing.
Difficulty: high.

### [x] D3 Companies view with adjustable page size (R6)

Files: new `ReportCompaniesView.jsx`, `companiesViewModel.js`, `pagination.js`,
`tests/reportCompaniesView.test.jsx`, `tests/reportCompaniesViewModel.test.js`,
`tests/reportPagination.test.js`; edit `staffViewModel.js`, `ReportStaffView.jsx` (remove the
company mode), `ReportViewer.tsx`, `tests/reportingStaffViewModel.test.js`,
`tests/reportStaffView.test.jsx`, `tests/overviewCompanies.test.jsx`.

Steps: move the company functions and their tests unchanged (run them green in the new place
before editing anything); tests of `design.md` section 10 (`buildCompanyStrip` rows 1 and 2;
`paginate` rows 1 to 6; the filter `new=1`; the two links; "Mở Gán MST" absent for a guest; the
footer text; a change of size goes back to page 1 and writes `size` in the URL); implement; D8
redirect test; "Doanh nghiệp nhiều tờ khai nhất" rows and the insight targets open this view.
Done when: tests green; screenshot `companies-light.png`.
Verify: the test files above; `pnpm lint`; `pnpm run typecheck:frontend`.
Difficulty: medium.

---

## Group E: speed and clean-up

### [x] E1 One request, no rows by default (R8)

Files: `useReportViewerReadModel.js`, `ReportViewer.tsx`, `src/components/team-roster/useMonthStats.js`;
tests: `tests/useReportViewerReadModel.test.jsx`, `tests/reportViewer.test.jsx`, the test of
`useMonthStats` (find it with `git grep -l useMonthStats tests`).

Steps (`design.md` section 13):
1. Before changing anything, count the requests: with the UI of the test stack running, a
   Playwright probe (`.cutover/probe-report-requests.mjs`, 1 worker) opens `?tab=reports`
   logged in, waits for the network to be idle, and prints the number of requests whose URL
   contains `/api/v4/reporting/view`. Paste the number into `progress.md`.
2. Tests: one call per `(from, to, ruleId, version)` with `rows: 0`; a re-render with a new
   `rules` object of equal content issues no call; no previous-period call; the baseline call
   only when the rule sets differ.
3. Implement. Everything that read `previousReport` reads `report.previous`.
4. Run the probe again: the number is 1. Paste it.

Stop if: the probe still counts more than 1 after step 3 and the extra calls do not come from
`useReportViewerReadModel` (name the caller in the question to Lan).
Done when: tests green; probe prints 1; changing the view tab adds no request.
Verify: the test files; `pnpm lint`; `pnpm run typecheck:frontend`.
Difficulty: high. The cause of the repeated calls is the effect's dependency list: log the
dependencies that changed between two runs (`[DEBUG-rpu]` prefix, removed before the commit).

### [x] E2 Header export that mirrors the report (R11.1 to R11.3)

Files: `reportViewerExportModel.js`, `src/lib/reportExport/clientFileExport.js`,
`ReportViewerExportMenu.tsx`, `src/print.css`, `ReportViewer.tsx`; tests (rewritten for the new
dataset shape) `tests/reportViewerExportModel.test.js`, `tests/reportClientFileExport.test.js`,
`tests/ReportViewerExportMenu.test.tsx`.

Steps (`design.md` 18.1):
1. Tests of the table of 18.1 rows 1 to 8, then `buildReportExportDataset` and the file names.
2. `buildSheet` with `preface`; `buildReportWorkbook` over `dataset.sheets`; `downloadReportCsv`
   uses `dataset.csv.table`. Tests: the workbook has the sheets of the dataset in order; the
   header row of "Tổng quan" is on the sixth row; the CSV starts with the BOM and the header of
   the view's table.
3. The menu: on a click fetch the model with `rows: 1` exactly once, show "Đang chuẩn bị…",
   build, download; a failed fetch shows the toast "Không xuất được vì không tải được dữ liệu.
   Thử lại sau."; the three descriptions of 18.1.
4. `print.css` and the head line (18.1 "Print").
5. On the test stack, logged in, period 01/11..30/11/2026: export the Excel file; open it with
   a small exceljs script in `.tmp/` (deleted after): print the sheet names and the cells
   "Tổng tờ khai" and "Điểm KPI" of "Tổng quan"; they equal the strip of the page. Print to PDF
   from the dark theme with the script of B1 (`page.pdf` after adding the print class as
   `printReport` does): the PDF page is white with dark text. Paste the results into
   `progress.md`.

Done when: tests green; step 5 done.
Verify: the three test files; `pnpm lint`; `pnpm run typecheck:frontend`.
Difficulty: medium. The dataset function is pure: the time of export is a parameter.

### [x] E3 Server Excel files in step with the page (R11.4, R11.5)

Files: `packages/backend-shared/src/reporting/reportExport.js`; tests `tests/reportExport.test.js`
and, only where they assert a sheet name or a section title, `tests/reportExportPayloads.test.js`,
`tests/server-v4/reportingExportRoutes.test.js`, `tests/reportingScheduleRuntime.test.js`,
`tests/server-v4/reportingRuntime.test.js`.

Steps (`design.md` 18.2, rows 1 to 6, one row at a time, test first):
1. List the callers of `buildSummaryRows` and of the four generators (rule 2) before editing.
2. Rows 1 and 2, run the tests; row 3; rows 4 and 5; row 6.
3. `pnpm run build:server-v4`, restart the API, then with a script in `.tmp/` (deleted after)
   `POST /api/v4/reporting/exports` for `allStaff` and for one staff key, period
   01/11..30/11/2026, read the two files back with exceljs and print: the sheet name, the row
   "Tờ khai có giấy phép", the section titles. Paste into `progress.md`.

Stop if: a schedule or runtime test fails for a reason other than a sheet name or a section
title; or the file would need a change of the grid of `configureSheet`.
Not allowed: changing file names, the cache key, the watermark, the signature, or the payload
contract of `POST /reporting/exports`.
Done when: tests green; step 3 done; `pnpm run typecheck:server-v4` clean.
Verify: `pnpm exec vitest run tests/reportExport.test.js tests/reportExportPayloads.test.js tests/reportingScheduleRuntime.test.js --maxWorkers=2`;
`pnpm exec vitest run tests/server-v4/reportingExportRoutes.test.js tests/server-v4/reportingRuntime.test.js --environment node --maxWorkers=2`;
`pnpm run lint:server-v4`.
Difficulty: high. The file is 2,295 lines with blank lines doubled: edit with the file tools in
small, exact replacements and read the function again after each edit.

### [x] E4 Remove the old screens (R10.3)

Files: `design.md` section 15.
Steps: `git grep -n` each name; delete; fix imports; run the tests that remain; close the beads
`cng-mtl8` and `cng-k5xz` (old detail cards) with the reason; reconcile `docs/open-backlog.md`.
Done when: the greps of section 15 print nothing; `pnpm lint` and `pnpm run typecheck:frontend`
clean; `pnpm test:safe:all` green (paste the summary line).
Verify: `pnpm lint`; `pnpm run typecheck:frontend`; `pnpm test:safe:all`.
Difficulty: low. Never delete a test that also covers a kept module.

---

## Group F: acceptance

### [x] F1 Gates and API acceptance (executing model)

Steps:
1. `pnpm lint`; `pnpm run typecheck:frontend`; `pnpm run typecheck:server-v4`;
   `pnpm test:safe:all`; then, alone, `pnpm run build:safe`. Paste the summary lines.
2. Build and restart the API of the test stack (rule 10). Write
   `.cutover/accept-report-page-api.mjs` in the form of
   `.cutover/accept-team-roster-manager-api.mjs` (helpers of `accept-save-paths-lib.mjs`), read
   only, with these checks for 2026-11-01..2026-11-30 and print PASS/FAIL per line:

| # | Check |
|---|---|
| 1 | `/view?rows=0`: HTTP 200; byte size under 153,600; no item of `staff` or `teams` has `rows` |
| 2 | `summary.trend.series` has 6 entries with keys 2026-06 to 2026-11 |
| 3 | the entry 2026-11 has `decls` equal to `summary.summary.decls` (369 on today's data; compare the two fields, not the literal) |
| 4 | `summary.daily` has 30 entries; the sum of `decls` equals `summary.summary.decls` |
| 5 | `summary.previous.range` is 2026-10-01..2026-10-31 |
| 6 | `summary.summary.licensedDecls` is an integer between 0 and `summary.summary.licenses` |
| 7 | the sum of `licenses` over the rows of `/view?rows=1` with `isAdjustment` not true equals `summary.summary.licenses` (the "Stop if" of A2) |
| 8 | for the first staff item with `rowCount > 0`: `/detail?scope=staff&key=…` returns `rowCount` declaration rows plus its adjustment rows; equal to that item's `rows` in `/view?rows=1` |
| 9 | `/detail?scope=x` answers 400 `invalid_scope` |
| 10 | without a session (guest): `/view?rows=0` and `/detail` answer 200 when `KPI_V4_PUBLIC_VIEWER=true` on the stack; otherwise write "khách tắt trên stack thử" and skip |
| 11 | `GET /api/v4/declarations/page?range=custom&from=2026-11-01&to=2026-11-30&size=25`: `strip.noStaff`, `noTeam`, `unreviewed`, `late` are integers; print them |
| 12 | answer time of `/view?rows=0`, median of 5 calls, printed; FAIL above 540 ms (1.5 × the 357 ms of S7) |
| 13 | row counts of `declarations`, `declaration_events`, `teams`, `team_members` before and after the script are equal |
| 14 | `POST /api/v4/reporting/exports` with kind `allStaff` for the period answers an xlsx whose sheet is named "Tổng hợp nhân viên" and holds the header "Hạng" (read it back with exceljs) |

3. Run it twice in a row; both runs all PASS. Paste both outputs.
4. Stop the servers you started. Delete scratch. Update `task.md`, `docs/open-backlog.md`,
   `pnpm bd:check`. Do not close the epic (F2 and F3 remain).
5. Report to Lan in Vietnamese (AGENTS.md section 11): what users see, how to try it, what is
   left (F2, F3), decisions needed, and the list of technical decisions you took.

Stop if: check 12 fails (report the times and the options of `design.md` section 17).
Difficulty: medium.

### [x] F2 Browser acceptance (stronger model, when Lan asks) — DONE 2026-12-09: script `.cutover/accept-report-page-browser.mjs`, 7 PASS / 7 FAIL ổn định qua 2 lần chạy liên tiếp; 7 lỗi thật đã mở bead: cng-2dlu (P1 panel dẫn đầu sập), cng-182o, cng-79j9, cng-z8u4, cng-2nc6, cng-3oxr, cng-nmdd (bàn phím, đã có từ trước). PASS: tương phản, deep link, xuất file, motion, khách, teams sticky, staff tìm kiếm.

Steps, on the test stack, Playwright 1 worker, report as a table PASS/FAIL with a screenshot
path per line:
1. Three themes × six views at 1440; overview, teams (one team open), staff (dialog open) at
   1024, 768 and 390: no horizontal page scroll, nothing overlapping, the selected tab and every
   tooltip readable, one `h1`.
2. Contrast of the three pairs of `design.md` section 4 measured from computed styles.
3. Each of the five "Việc cần xử lý" links: the target page shows the same count.
4. A day of "Khối lượng theo ngày" (click on a column and the link in the table mode), team,
   person, company, total: each deep link opens the declarations page with the period and the
   filter set.
5. Request count on open is 1; switching the six tabs adds 0; opening a team's declarations adds
   1 (`/detail`).
6. A copied link reopens the same view, period, expanded team or person dialog.
7. Exports: the Excel of the header menu has the nine sheets of R11.1 and its "Tổng quan",
   "Theo tổ đội" and "Theo nhân viên" numbers equal the page cell by cell for one team and one
   person; the CSV follows the view in front; the PDF from the dark theme is white with dark
   text, has the head line and splits no block; the Excel of one person has the per-day section
   and its declarations equal the person's "Tờ khai" tab.
8. Motion: plays once on open and on a period change, not on a tab switch; with reduced motion
   nothing moves.
9. Guest: no 401 or 403, no action link, no "Mở Gán MST".
10. Keyboard: Tab reaches the tabs, the toggles, a day link of the table mode, a table row;
    Enter opens; Escape closes the dialog and focus returns.
11. "Nhân viên dẫn đầu": as tall as the trend panel at 1440 and 1024; in "Tự động" no row is
    cut; in "Tất cả" the list scrolls inside the panel.
12. Teams: with a team open and the page scrolled to the end of its detail, the switcher is
    visible; "Tổ sau" changes the team without scrolling; the row of the team is highlighted.
13. Staff: choosing a name in the search box opens that person; "Người sau" follows the order
    of the table after a sort; the three state filters show the right people.
14. Companies: 25, 50, 100, 200 rows a page; the footer range and total are right; the size
    survives a reload through the URL.

### [x] F3 Evaluation and close (stronger model) — DONE 2026-12-10: Lan duyệt sửa 6 lỗi F2 (cng-2dlu, cng-z8u4, cng-d1z1, cng-182o, cng-kuij, cng-79j9) + thêm xu hướng 12 tháng; F2 chạy lại 11/14 (bước 5 PASS ổn định) → đóng cng-vz4r, cng-uewx.7 và epic cng-uewx. Ghi chú lần trước (2026-12-09): review độc lập xong; đã sửa + commit 332d920 (2 lỗi CAO export double-count điều chỉnh + sheet Phiếu điểm sai shape, kèm toast prefix + cột Ghi chú dialog); 15 bead mở cho phần còn lại; 2.x ui-refresh-2026 đã tick hết từ trước. CHƯA xong: cng-vz4r giữ mở (F2 bước 5 FAIL — schedules fetch trùng + detail fetch trùng, bead cng-79j9/cng-kuij); epic cng-uewx giữ mở vì còn 7 lỗi thật từ F2. Tiếp tục ở phiên sau.

Review the code of groups A to E as a stranger (`kpi-delivery-workflow` section 5); list
strengths, weaknesses and risks; fix small findings with regression tests; open beads for the
rest; tick 2.x follow-ups of `ui-refresh-2026` that this spec covers; close `cng-vz4r` when
F2 step 5 passes; close the epic `cng-uewx`; report to Lan in Vietnamese with a go-live note
(no migration; rebuild and restart the API).

---

## Order

```
A1 -> A2 -> A3 -> A4 -> A5 -> B1 -> B2 -> B3 -> C1 -> C2 -> C3 -> C4 -> C5 -> D1 -> D2 -> D3 -> E1 -> E2 -> E3 -> E4 -> F1
F1 -> F2 -> F3   (stronger model, on Lan's request)
```
