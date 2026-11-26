# Requirements: UI refresh 2026

Owner: Lan. Written 2026-11-26, revised the same day after Lan's decisions. Skills to read
first: `.devin/skills/kpi-delivery-workflow/SKILL.md` (how to work) and
`.devin/skills/kpi-ui-craft/SKILL.md` (how the UI must look and behave).

## Goal

Make the KPI app wider, calmer and faster to work in: remove dead features, stop requests that
are known to fail, let guests read every page, give the content the full screen, rebuild the
shell and page frame in direction C "Bến cảng", and merge the two KPI report areas into one
interactive report area.

## Decisions made by Lan (all closed; do not re-ask)

| # | Decision |
|---|---|
| L1 | The notification bell is hidden for guests. No request is sent. |
| L2 | "Hỗ trợ & Đào tạo" is removed completely, frontend and backend. |
| L3 | "Tổng quan KPI" is merged into "Báo cáo KPI". All five views of the report area are redesigned (Tổng quan, Theo tổ đội, Theo nhân viên, Điểm cộng trừ, Lịch gửi báo cáo). |
| L4 | Visual direction: **C "Bến cảng"** (`mockups/index.html?dir=c`). |
| L5 | The content area uses the full width of the screen. |
| L6 | Guests can read "Gán MST và Đại lý", "Tổ đội", "Quy tắc KPI" and "Điểm cộng trừ" (read only). The system runs only on the company LAN. The switch `KPI_V4_PUBLIC_VIEWER` stays and stays off by default. |
| L7 | The page "Gán MST & HQ" is renamed "Gán MST và Đại lý" everywhere (menu, title, command palette). |
| L8 | The menu entry of the declarations area is "Tờ khai". |
| L9 | First visit follows the computer's light or dark setting; the user's later choice is remembered. |
| L10 | Tổng quan is interactive: "Nhân viên dẫn đầu" can be ranked by tờ khai or by điểm KPI and the number of people shown can be changed; charts show details on hover; it shows the companies with the most declarations in the period and how many companies are new. |
| L11 | Commit locally after each verified task. Never push. |

## Decisions made by the author (technical; report them, do not ask)

| # | Decision | Reason |
|---|---|---|
| A1 | Font: Source Sans 3, self-hosted. The files are already in `public/fonts/` (`source-sans-3-vietnamese.woff2`, `-latin.woff2`, `-latin-ext.woff2`, variable weight 400 to 600, SIL Open Font License). No new library. | fastest load, works without internet on the LAN, no dependency |
| A2 | Guests do not get the "Lịch gửi báo cáo" view or its request: it holds recipients' e-mail addresses and is only useful to people who can edit it. | least exposure, no user loss |
| A3 | Guests never receive `kpi_users_v1`, `ui_layout_config_v1`, `audit_logs_v1`, `decl_history_v1`, the bootstrap bundle, or any write. | accounts and audit data |
| A4 | Capitalisation is sentence case: "Gán MST và Đại lý". | skill section 5 |

## Requirements

### R1. Nobody triggers a request that must fail
1.1 Logged out, the app sends no request to `/api/v4/alerts/notifications` or its `/stream`, and
    the bell is not rendered.
1.2 Logged in with `permissions.notificationView === false`, same as 1.1.
1.3 Logged in otherwise, the bell works exactly as before.
1.4 On every page a guest can open, no request answers 401, 403 or 503
    (`node .cutover/measure-shell.mjs` prints `0 FAIL`).

### R2. "Hỗ trợ & Đào tạo" is gone
2.1 No button, panel, lazy chunk or prefetch for support, training or feedback remains.
2.2 The app sends no request to `/api/v4/feedback-training/*`.
2.3 The server has no `feedback-training` module; its routes answer 404.
2.4 No database migration is edited or removed.

### R3. Content uses the full width
3.1 At 1920x1080 the content area is at least 1560px wide on every page.
3.2 At 1440x900 it is at least 1100px (Phase 0) and at least 1300px (after Phase 1, 76px rail).
3.3 No page scrolls sideways at 1440, 1024, 768 or 390 wide.
3.4 No page that holds a table has a `max-w-*` cap.

### R4. One shell, one top bar (direction C)
4.1 One top bar: page title (the only `h1`), command search, bell (R1), theme switch, one
    account menu (name, role, Đổi mật khẩu, Đăng xuất; for a guest a button Đăng nhập).
4.2 Navigation is a 76px navy rail: icon above a short label, groups divided by separators.
4.3 Below 1024px the navigation is a drawer opened by a menu button.
4.4 A page name appears once. No eyebrow, no user or role pills in the page header.
4.5 Theme: first visit follows `prefers-color-scheme`; the choice made with the switch is
    remembered.

### R5. Flat page frame
5.1 At most two bordered levels between the page background and any control.
5.2 Padding comes from one page gutter (24px); page modules add no outer padding.
5.3 On the declarations list at 1440x900 the table header starts within 190px of the top of the
    content area.

### R6. One visual system
6.1 Colours, radii, shadows and motion come from `--ds-*` tokens in `src/App.css` with the
    values of direction C for light and dark (`design.md` section 3).
6.2 No raw Tailwind palette class and no hex colour in component files touched by this spec.
6.3 Source Sans 3 is loaded from `public/fonts/` (`document.fonts.check` is true).

### R7. Motion follows the skill
7.1 No `transition-all` / `transition: all` in `src/`.
7.2 Pressable elements give press feedback; popovers and menus open from their trigger.
7.3 Switching page tabs or report views, sorting, paging and keyboard shortcuts are not animated.
7.4 `prefers-reduced-motion` removes movement.

### R8. One interactive KPI report area
8.1 The menu has one entry "Báo cáo KPI"; it is the page shown after opening the app. Old links
    with `tab=dashboard` open it.
8.2 Views, chosen by the URL param `view`: `overview` Tổng quan, `teams` Theo tổ đội, `staff`
    Theo nhân viên, `adjustments` Điểm cộng trừ, `schedule` Lịch gửi báo cáo (not for guests).
8.3 Period and team filters are shared by all views and kept when switching views.
8.4 Every number and feature of the old "Tổng quan KPI" and "Báo cáo KPI" pages is still
    reachable, and for the same period the numbers equal the old pages.
8.5 Tổng quan shows: the key numbers with the change against the previous period; a trend chart
    that can switch between điểm KPI and tờ khai; "Việc cần xử lý"; "Nhân viên dẫn đầu";
    "Doanh nghiệp nhiều tờ khai nhất"; điểm KPI theo tổ đội; cơ cấu tờ khai (nhập, xuất, loại hình).
8.6 "Nhân viên dẫn đầu": the user picks the ranking (điểm KPI or tờ khai) and how many people
    (5, 10, 20, all). The choice is remembered for that user on that browser.
8.7 "Doanh nghiệp nhiều tờ khai nhất": top 5, 10 or 20 companies of the period by number of
    declarations, with their share and điểm KPI; companies that are new are marked "mới".
8.8 "Doanh nghiệp mới": a company is new in a period when its earliest declaration in the stored
    data falls inside the period. The count is shown and opens the list of those companies.
8.9 Every chart and ranked row shows details on hover and on keyboard focus (tooltip with the
    exact numbers), and every chart has a "Xem dạng bảng" alternative.
8.10 Clicking a person, a team or a company opens the matching view filtered to it.
8.11 "Việc cần xử lý": counts that link to the page that fixes them, with the filter applied.
8.12 Theo tổ đội, Theo nhân viên, Điểm cộng trừ and Lịch gửi báo cáo follow `design.md` section 4
    and the skill: one toolbar, one sortable table, details on demand, no nested cards.

### R9. Frontend and backend agree
9.1 Every item in `design.md` section 7 is fixed or has a bead.
9.2 A component never sends a request its login state or permissions make sure to fail.

### R10. Nothing regresses
10.1 `pnpm lint` 0 errors; `pnpm run typecheck:frontend` and `typecheck:server-v4` clean.
10.2 `pnpm test:safe:all` passes at every phase checkpoint.
10.3 `node .cutover/accept-public-viewer-api.mjs` prints `0 FAIL`.
10.4 The JavaScript sent on first load does not grow by more than 5% (compare `dist/assets`
     before Phase 0 and after Phase 4).

### R11. Guests can read, never write
11.1 Logged out with the switch on, the pages Tờ khai, Gán MST và Đại lý, Tổ đội, Quy tắc KPI,
     Điểm cộng trừ and Báo cáo KPI (except the schedule view) show the same data a logged-in
     user sees.
11.2 On those pages a guest sees one line "Chế độ chỉ xem" and no enabled control that creates,
     edits, imports, approves or deletes.
11.3 Every write request sent without a session answers 401, including for the newly readable
     data.
11.4 With the switch off, every one of those reads answers 401 again.
