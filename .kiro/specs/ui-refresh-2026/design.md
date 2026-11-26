# Design: UI refresh 2026

Read `requirements.md` first. Rules for all UI work: `.devin/skills/kpi-ui-craft/SKILL.md`.
Direction chosen by Lan: **C "Bến cảng"**. Mockups: `mockups/index.html` (open in a browser; `?dir=c&screen=list|report`), screenshots
`mockups/<dir>-<screen>.png`. The mockup is a desktop picture of the target, not production code:
copy its tokens and proportions, not its markup.

## 1. What is wrong today (measured 2026-11-26, branch `feat/system-redesign-2026`)

Why the content looks narrow (Lan's screenshot, 1920 wide, tab "Gán MST & HQ"):

| Layer | File | What it costs |
|---|---|---|
| Page wrapper cap | `src/components/KPICalculator.tsx:199` `xl:max-w-screen-2xl` + `lg:px-8` | content never wider than 1536px, minus 64px |
| Sidebar column | `src/App.css:932` `minmax(18rem, 20rem)` + 1.5rem gap | 320px + 24px |
| Panel border | `.ds-panel` (`src/App.css:349`) | border + radius + shadow |
| `PageLayout` | `src/components/layout/PageLayout.tsx` header `px-6 py-4`, body `p-6` | 48px |
| Module cap | `src/components/MSTAssignment.tsx:341` `p-6 max-w-6xl mx-auto` | capped at 1152px, minus 48px |
| Inner cards | `bg-ds-surface-card/40 backdrop-blur-md rounded-xl p-4 border` | another box level |

Result: about 1030px of usable width on a 1920px screen, and five nested boxes.

Other findings:

- Two headers stack: the app header in `src/App.tsx` (brand pills, greeting, command search, bell,
  support, theme, login buttons; capped at `max-w-7xl`) and the shell hero in
  `src/components/appShell/AppShellFrame.tsx` (`PageHeader` with eyebrow, h1, user pill, role
  pill, a second command search). Many modules then render a third `PageHeader` of their own.
- The page name shows up to three times and not always with the same words ("Gán MST & HQ" in
  the menu, "Gán MST & Đại lý HQ" in the page).
- `src/components/appShell/AppDashboardLanding.tsx` ("Tổng quan KPI") and
  `src/components/ReportViewer.tsx` ("Báo cáo KPI") draw the same widgets
  (`src/components/reporting/ReportingOverviewWidgets.jsx`) from two different hooks
  (`useDashboardKpiOverview` and `useReportViewerReadModel`).
- Counts in `src/`: 40 uses of `transition-all`, 26 of `backdrop-blur`, 1027 raw Tailwind palette
  classes (`bg-sky-50`, `text-amber-700`, ...).
- `--ds-font-sans` names "Be Vietnam Pro" but nothing loads that font.

## 2. Target layout (direction C "Bến cảng")

Reference pictures: `mockups/c-list.png`, `mockups/c-report.png`, `mockups/c-report-hover.png`.

```
+------+---------------------------------------------------------------------+
| GL   | h1 page title              [Tìm lệnh… Ctrl K] [bell] [theme] [account] |  top bar 52px, white
+------+---------------------------------------------------------------------+
| rail | page tabs / report views ............... shared filters, 1 primary action |
| 76px | one strip of key numbers (divided cells, not cards)                    |
| navy | toolbar: search, filter popovers, view options ........ primary action |
|      | table (fills the rest, scrolls inside its own box)                     |
|      | footer: count, page size, pager                                        |
+------+---------------------------------------------------------------------+
```

- Rail: 76px wide, background `--ds-nav-bg`, each item 56px tall with a 20px Lucide icon above
  an 11px label (two lines allowed, centred). Active item: `--ds-nav-active-bg` and white text.
  Brand: a 26px gold square "GL" at the top of the rail (the only gold in the interface).
- Gutter: `--ds-page-gutter: 24px` on the content area. Rows 44px, body text 15px, table 14px.
- Below 1024px: no rail; a menu button in the top bar opens the same items in a drawer with
  full labels.
- Navigation order (separators between groups, no group titles):
  1. Báo cáo KPI (`reports`), Tờ khai (`import`), Gán MST và Đại lý (`mst-hq`)
  2. Tổ đội (`teams`), Quy tắc KPI (`rules`), Điểm cộng trừ (`adjustments`)
  3. bottom: Sức khoẻ dữ liệu (`health`), then the governance tabs (`accounts`, `audit`,
     `export-audit`, `ai`) exactly as their permission checks allow today
- Rail labels (short forms, full name in the tooltip and as accessible name): "Báo cáo KPI",
  "Tờ khai", "Gán MST và Đại lý", "Tổ đội", "Quy tắc KPI", "Điểm cộng trừ", "Sức khoẻ dữ liệu",
  "Tài khoản", "Nhật ký", "Lịch sử xuất", "Trợ lý AI".

## 3. Tokens (direction C)

Set in `:root` (light) and `.dark` (dark) of `src/App.css`. Keep existing token names; add the
ones marked new and register new colours in the `@theme inline` block like the existing
`--color-ds-*` lines.

| App token | Light | Dark |
|---|---|---|
| `--ds-surface-base` | `#eef2f6` | `#0e1822` |
| `--ds-surface-card`, `--ds-surface-overlay`, `--ds-surface-raised` | `#ffffff` | `#142230` |
| `--ds-surface-muted` | `#e8eef4` | `#1b2c3d` |
| `--ds-text-primary` | `#0f2233` | `#e6edf3` |
| `--ds-text-secondary` | `#3c4d5e` | `#b3c1cf` |
| `--ds-text-muted` | `#64748b` | `#8496a8` |
| `--ds-text-muted-soft` | `#8a99ab` | `#6b7f93` |
| `--ds-text-inverse` | `#ffffff` | `#06202e` |
| `--ds-border-subtle` | `#dbe3ec` | `#24384b` |
| `--ds-border-strong` | `#bccad8` | `#34506a` |
| `--ds-accent`, `--ds-accent-ring` | `#0b6591` | `#4aa8d8` |
| `--ds-accent-strong` (accent as text or icon) | `#0b6591` | `#7cc4e8` |
| `--ds-on-accent` (new; text on accent) | `#ffffff` | `#06202e` |
| `--ds-accent-soft`, `--ds-accent-muted` | `#e2f0f7` | `#12303f` |
| `--ds-success-text` / `--ds-success-soft` | `#17703b` / `#e6f4ea` | `#5fc48a` / `#16301f` |
| `--ds-warning-text` / `--ds-warning-soft` | `#9a5b00` / `#fdf1dc` | `#e9b35a` / `#33290f` |
| `--ds-destructive` / `--ds-destructive-soft` | `#b3261e` / `#fbe9e7` | `#f08a80` / `#3a1d1a` |
| `--ds-info` / `--ds-info-soft` | `#0b6591` / `#e2f0f7` | `#7cc4e8` / `#12303f` |
| `--ds-success`, `--ds-warning` (solid fills) | `#1f8a4c` / `#c27a00` | `#5fc48a` / `#e9b35a` |
| `--ds-nav-bg` (new) | `#0f2a43` | `#0a1420` |
| `--ds-nav-text` (new) | `#b9c9d9` | `#9fb3c6` |
| `--ds-nav-active-bg` (new) | `#1c4266` | `#1c4266` |
| `--ds-nav-active-text` (new) | `#ffffff` | `#ffffff` |
| `--ds-nav-border` (new) | `#24486b` | `#1a2c40` |
| `--ds-brand-gold` (new; brand mark only) | `#c9961a` | `#c9961a` |
| `--ds-chart-1` to `--ds-chart-5` | `#0b6591`, `#2f9e8f`, `#c27a00`, `#7a5ea8`, `#64748b` | `#4aa8d8`, `#5fc4b4`, `#e9b35a`, `#a892d6`, `#8496a8` |

Same in both themes:

```css
--ds-font-sans: "Source Sans 3", "Segoe UI", system-ui, sans-serif;
--ds-font-size-body: 15px;      /* new */
--ds-font-size-table: 14px;     /* new */
--ds-row-height: 44px;          /* new */
--ds-page-gutter: 24px;         /* new */
--ds-sidebar-width: 76px;
--ds-radius-xs: 6px; --ds-radius-sm: 8px; --ds-radius-md: 12px; --ds-radius-lg: 12px;
--radius: 8px;
--ds-ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--ds-ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
--ds-ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
--ds-duration-press: 120ms; --ds-duration-fast: 150ms; --ds-duration-md: 200ms; --ds-duration-slow: 300ms;
--ds-easing-default: var(--ds-ease-out);
--ds-shadow-soft: none;                 /* things on the page have no shadow */
--ds-shadow-strong: var(--ds-shadow-lg);
```

Add `color-scheme: light` on `:root` and `color-scheme: dark` on `.dark`.

Font faces (files exist in `public/fonts/`; one variable file per subset, weights 400 to 600):

```css
@font-face { font-family: "Source Sans 3"; font-style: normal; font-weight: 400 600; font-display: swap;
  src: url("/fonts/source-sans-3-vietnamese.woff2") format("woff2");
  unicode-range: U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB; }
@font-face { font-family: "Source Sans 3"; font-style: normal; font-weight: 400 600; font-display: swap;
  src: url("/fonts/source-sans-3-latin-ext.woff2") format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF; }
@font-face { font-family: "Source Sans 3"; font-style: normal; font-weight: 400 600; font-display: swap;
  src: url("/fonts/source-sans-3-latin.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
```

Preload in `index.html`:
`<link rel="preload" href="/fonts/source-sans-3-latin.woff2" as="font" type="font/woff2" crossorigin>`.

## 4. The report area "Báo cáo KPI"

One menu entry, the start page. URL: `?tab=reports&view=<id>` plus the shared filter params.

Sub-header (same on every view): view tabs on the left; on the right the period control, the
team control and the one primary action "Xuất báo cáo" (existing `ReportViewerExportMenu`).
One data source for all views: `useReportViewerReadModel` (report `meta`, `summary`, `staff`,
`teams`, and the baseline summary of the previous period).

### 4.1 `overview` Tổng quan (mockup `c-report.png`)

```
[ Tổng tờ khai | Điểm KPI | Điểm cộng trừ | Doanh nghiệp (n mới) | Tờ khai đã gán đủ ]   strip
[ Xu hướng 6 tháng  (Điểm KPI | Tờ khai)            ] [ Việc cần xử lý            ]
[ Nhân viên dẫn đầu ] [ Doanh nghiệp nhiều tờ khai nhất ] [ Điểm KPI theo tổ đội + Cơ cấu tờ khai ]
```

| Block | Behaviour | Data |
|---|---|---|
| Strip | 5 cells. Each number shows the change against the previous period ("+4,1% so với tháng 10"); green text for up, red for down, none when there is no baseline. "Doanh nghiệp" is a button that opens the list of new companies. | `summary`, baseline summary, 4.6 |
| Xu hướng | Line chart (Recharts), current series solid, previous-year series dashed, soft area under the line. Toggle "Điểm KPI / Tờ khai". Hover or focus on a month shows a tooltip: month, value, previous value, change against the previous month. Toggle "Xem dạng bảng" swaps the chart for a table of the same numbers. | existing trend series of `TrendLineChart` |
| Việc cần xử lý | Up to 4 rows: count badge, text, link. Rows with count 0 are hidden; all zero shows "Không có việc tồn". | see task 2.6 |
| Nhân viên dẫn đầu | Ranked list with a thin bar per row. Controls: "Điểm KPI / Tờ khai" and a select "5 / 10 / 20 / Tất cả". Hover or focus shows name, team, tờ khai, điểm KPI, số doanh nghiệp. Click opens view `staff` filtered to that person. Choice stored with the existing report preferences (`useReportViewerPreferences`). | `staff` |
| Doanh nghiệp nhiều tờ khai nhất | Ranked list, select "5 / 10 / 20". Each row: name, badge "mới" when new, number of declarations, bar. Tooltip: MST, share of the period, điểm KPI. Click opens view `staff` section "Theo doanh nghiệp" filtered to that MST. | 4.6 |
| Điểm KPI theo tổ đội | Ranked bars, tooltip with điểm KPI, share, tờ khai, số nhân viên. Click opens view `teams` with that team selected. | `teams` |
| Cơ cấu tờ khai | One stacked bar nhập / xuất with legend and counts; below it the 5 most used loại hình as small ranked rows. Tooltips with count and share. | `summary`, declaration rows |

Chart rules: colours from `--ds-chart-*`; tooltip is one shared component styled with tokens
(dark surface, 13px, 8px radius, shadow `--ds-shadow-lg`), appears in 120ms, no movement under
reduced motion; charts animate once on first paint (300ms, `--ds-ease-out`) and never again on
hover, filter or view changes; every chart has `role="img"` with a text summary in
`aria-label`; hover targets are at least 24px wide; the same details are reachable by keyboard.

### 4.2 `teams` Theo tổ đội

```
[ search tổ đội ] ............................................ [ Xem dạng: Bảng | Biểu đồ ]
table: Tổ đội | Nhân viên | Tờ khai | Điểm KPI | Điểm cộng trừ | Tổng điểm | Tỷ trọng | So với kỳ trước
(click a row: detail opens below the row or in a side panel)
detail: members table (Nhân viên | Tờ khai | Điểm KPI | Cộng trừ | Tổng) + mini trend of the team
```

Sortable columns (click header; `aria-sort`; sort kept in URL `sort=`). "Tỷ trọng" is a thin
bar plus percent. Detail reuses the data of `TeamDetailCard.jsx`. A member row links to view
`staff` filtered to that person. Everything `ReportingTeamSection.jsx` offers today stays.

### 4.3 `staff` Theo nhân viên

```
[ search nhân viên, MST, công ty ] [ Tổ đội ▾ ] ............ [ Theo nhân viên | Theo doanh nghiệp ]
table (nhân viên): Nhân viên | Tổ đội | Tờ khai | Mục hàng | Điểm KPI | Cộng trừ | Tổng điểm | Doanh nghiệp
table (doanh nghiệp): Doanh nghiệp | MST | Nhân viên phụ trách | Tờ khai | Điểm KPI | Mới
(click a row: side panel with the breakdown by loại hình and the companies of that person)
```

Sortable, virtualised or paginated above 50 rows, footer with totals. Detail reuses
`StaffDetailCard.jsx` and `CompanySummaryTable.jsx` data; the scope explorer
(`ReportingScopeExplorerPanel.jsx`) becomes the filters of this view. Nothing is dropped.

### 4.4 `adjustments` Điểm cộng trừ

```
[ Tổng cộng | Tổng trừ | Đã duyệt | Chờ duyệt ]                                   strip
[ search ] [ Trạng thái ▾ ] [ Tổ đội ▾ ] ................. [ Mở trang Điểm cộng trừ ] (link)
table: Ngày | Nhân viên | Tổ đội | Lý do | Điểm | Trạng thái | Người duyệt
```

Read only here; creating and approving stay on the page "Điểm cộng trừ". Data and behaviour of
`ReportingAdjustmentsPanel.jsx` stay.

### 4.5 `schedule` Lịch gửi báo cáo (logged-in users only)

```
sections as sub-tabs inside the view: Lịch gửi | Mẫu báo cáo | Lịch sử xuất
Lịch gửi: table Tên | Tần suất | Người nhận | Lần gửi kế tiếp | Trạng thái | (actions)   [ Tạo lịch gửi ]
          create and edit open one dialog holding the existing form fields
Mẫu báo cáo: existing template controls as a table with Dùng / Đổi tên / Xoá
Lịch sử xuất: existing ExportAuditReport embedded, its own filters in one toolbar row
```

Every feature of `ReportingSchedulePanel` (`ReportingPanels.tsx`), `ReportingTemplateControls.jsx`
and `ExportAuditReport.tsx` stays; only the arrangement changes. Destructive actions confirm.

### 4.6 Company insights (new, computed in the browser)

New pure module `src/components/reporting/companyInsights.js`:

```js
buildCompanyInsights(rows, { from, to }) => {
  companies: [{ mst, name, decls, kpi, isNew }],   // sorted by decls desc, then name
  companyCount, newCompanyCount, newCompanies: [{ mst, name, firstDate, decls }],
  loaiHinh: [{ code, decls }],                     // sorted by decls desc
}
```

- `rows` are the stored declaration rows (the same source the report already reads; guests can
  read it). Find the field names for MST, company name, registration date, loại hình and KPI
  points in `src/components/dataImporter/dataImporterConfig.js` and the reporting utilities; do
  not invent names.
- A company is in `companies` when it has at least one row with a date inside `[from, to]`
  (inclusive). `isNew` is true when the earliest date of that MST over **all** rows is inside
  `[from, to]`. Rows without an MST are ignored. Rows with an unreadable date count for nothing.
- If KPI per row is not available on the row, `kpi` comes from the report model's company data;
  if neither exists, omit `kpi` and say so in the report (do not compute a new KPI formula).

### 4.7 Ideas offered to Lan beyond the request (in scope unless Lan removes them)

1. Change against the previous period on every key number (strip).
2. "Tờ khai đã gán đủ" as a key number (share of declarations with both staff and team).
3. Cơ cấu tờ khai: nhập / xuất and the 5 most used loại hình.
4. Click-through from every person, team and company to the matching filtered view.

Not in scope, proposed as follow-up beads at the end: companies that had declarations last
period but none this period; declarations per day inside the period; saving a view as a
shareable link with a name.

## 5. Guest read-only access (L6)

Server (`server-v4`), following the existing pattern in
`server-v4/src/modules/auth/publicViewer.ts` and its users:

| What a guest page reads | Today | Change |
|---|---|---|
| `GET /shared-sync/storage/mst_rows_v2`, `mst_history_v1` | 401 | add both keys to `PUBLIC_VIEWER_SHARED_SYNC_KEYS` |
| `GET /shared-sync/storage/kpi_adjustments_v1`, `kpi_adjustment_settings_v1` | 401 | add both keys |
| `GET /api/v4/rules/history` | 401 | add `allowPublicViewer` and the guest-actor fallback, as in `reportingRoutes.ts` / `ReportingController.ts` |
| `GET /shared-sync/storage/audit_logs_v1` | 401 | stays closed; the frontend stops asking when logged out |
| `GET /api/v4/reporting/schedules` | 401 | stays closed; the frontend stops asking when logged out (A2) |

Unchanged and tested: `kpi_users_v1`, `ui_layout_config_v1`, `decl_history_v1`, the bootstrap
bundle and every non-GET request answer 401 for a guest; with the switch off everything answers
401.

Frontend: pages render in read-only mode for a guest (`currentUser.role === 'viewer'`): one
banner line "Chế độ chỉ xem. Đăng nhập để chỉnh sửa." and no enabled create, edit, import,
approve or delete control. Most pages already take `canEdit`-style props that are false for a
guest; the task verifies each page by screenshot and fixes what is still enabled.

## 6. Technical decisions (made by the author; report them, do not re-ask)

| # | Decision | Reason |
|---|---|---|
| T1 | Keep Radix `Tabs` as the routing mechanism of the shell (`value`, `onValueChange`, `TabsContent`) | changing it breaks URL state and about 20 tests for no user gain |
| T2 | The top bar lives in `AppShellFrame.tsx`; `App.tsx` keeps auth state, dialogs and the skip link | one header, one owner |
| T3 | Account actions go in one `DropdownMenu` (`src/components/ui/dropdown-menu.tsx`) | replaces three loose buttons and two pills |
| T4 | The drawer below 1024px uses `Dialog` from `src/components/ui/dialog.tsx` styled as a side sheet | no new dependency |
| T5 | The rail is fixed at 76px; no collapse control | it is already narrow |
| T6 | `.ds-panel` becomes a plain container (no border, radius, shadow, background) | removes one box level everywhere |
| T7 | `PageLayout` keeps its API but renders no header and no padding inside the shell; `actions` render in the page sub-header | callers keep working |
| T8 | Raw palette classes are fixed per screen in Phase 3, not in one sweep | 1027 hits; a blind sweep is unsafe |
| T9 | One task = one bead = one local commit | small reviewable steps |
| T10 | Database tables and migrations are never touched | R2.4, `AGENTS.md` section 5 |
| T11 | Charts stay on Recharts (installed) | no new dependency |
| T12 | Report view, sort and filters live in URL params; ranking and count preferences live in the existing report preferences store | links reopen the same view; preferences survive reloads |

## 7. Frontend and backend mismatches found

| # | Finding | Fix | Task |
|---|---|---|---|
| M1 | Guest calls `/alerts/notifications` and its stream; server needs a session (401) | hide bell, send nothing | 0.1 |
| M2 | Server refuses accounts with `notificationView === false` (403); frontend never checks it | same gate | 0.1 |
| M3 | Frontend prefetches `/feedback-training/*` on every load; server module has no runtime (503) | remove both sides | 0.2, 0.3 |
| M4 | `src/demo/demoMode.js` still fakes the feedback routes | remove | 0.2 |
| M5 | Dashboard and report compute the same numbers through two hooks | one read model | 2.2 |
| M6 | Page names differ between menu and page ("Gán MST & HQ" / "Gán MST & Đại lý HQ"; "Health & sync" / "Sức khoẻ dữ liệu") | one name per page; L7 | 1.3, 2.1 |
| M7 | CSS names a font that is never loaded | Source Sans 3 from `public/fonts/` | 1.1 |
| M8 | `NotificationCenter.tsx` tone colours are raw palette classes, wrong in dark mode | tokens | 3.8 |
| M9 | Copy leftovers: "Mở Import →", "Operator", "Dashboard", "Ops shell" | rewrite per skill section 6 | 1.2a, 2.2 |
| M10 | Guest pages read `mst_rows_v2`, `mst_history_v1`, `kpi_adjustments_v1`, `kpi_adjustment_settings_v1`, `rules/history` and get 401; "Gán MST" then shows "0 bản ghi" as if empty | open the reads for guests (section 5) | 0.5 |
| M11 | Guest pages read `audit_logs_v1` and `reporting/schedules` and get 401 | frontend stops asking when logged out | 0.5 |
| M12 | `TopStaffWidget` uses raw classes (`bg-black text-white`, `text-gray-700`) and English "Top" | rebuilt in 2.3 | 2.3 |

M10 and M11 measured with `node .cutover/measure-shell.mjs --tabs mst-hq,teams,rules,adjustments,reports`
on 2026-11-26. If a task uncovers a new mismatch: fix it in the same task when small and safe
(with a test), otherwise open a bead and say so in the report.

## 8. Phases

| Phase | Content |
|---|---|
| 0 | bell for guests, remove support and training (frontend, backend), full width, guest read-only |
| 1 | tokens and font, top bar, rail, drawer, flat page frame, primitives and motion |
| 2 | menu, merged report area, interactive Tổng quan, company insights, the four other views |
| 3 | one pass per remaining screen |
| 4 | whole-app review, full tests, acceptance against every requirement |

## 9. Risks

- Shell rebuild (1.2a to 1.2c) touches the file every page hangs from. Mitigation: three tasks,
  URL-state and skip-link tests stay green, screenshots before and after.
- Merging reports (2.2) can change numbers if the two hooks differ. Mitigation: compare first;
  stop and report if they differ.
- Company insights depend on declaration field names. Mitigation: read them from the existing
  config, pure function with a test table, no new formula.
- Opening guest reads is a security-relevant change. Mitigation: explicit key list, tests for
  the keys that must stay closed, switch off by default, acceptance script.
- Removing `PageHeader` copies may drop an action button. Mitigation: before and after list of
  actions per page in the task report.
