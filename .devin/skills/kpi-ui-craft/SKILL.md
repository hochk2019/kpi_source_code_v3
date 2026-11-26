---
name: kpi-ui-craft
description: Design, build and review UI for the Golden Logistics KPI app (React 19, Tailwind 4, ds-* tokens, Vietnamese). One merged rulebook distilled from emil-design-eng (motion and polish), Vercel web-design-guidelines (accessibility and web standards), taste-skill (one system, no AI slop, plain copy) and Anthropic frontend-design (deliberate direction, plan then critique), adapted to a data-dense internal tool. Use for any UI design, UI code, UI review, layout, animation, copy or accessibility work in this repo.
---

# kpi-ui-craft

The single UI rulebook for this repo. Read all of it before touching UI code. It replaces reading
the four source skills one by one; section 12 lists them and what was dropped on purpose.

## 0. Order of authority

When two rules disagree, the higher one wins:

1. `AGENTS.md` of this repo (commands, boundaries, heavy-run limits).
2. The approved spec in `.kiro/specs/ui-refresh-2026/` (direction, tokens, layout decisions).
3. Accessibility and correctness (section 8).
4. One system and anti-slop (sections 3, 4, 10).
5. Motion and delight (section 7). Motion never outranks speed or clarity.

Never invent a requirement. If the spec does not cover a visible decision, stop and ask Lan with
2-3 options and a recommended default.

## 1. Know the product before you design

- Product: internal KPI system for customs staff at Golden Logistics. People import customs
  declarations (tờ khai), assign companies (MST) and agencies (HQ) to staff, manage teams and
  rules, and read KPI reports.
- Users: operations staff and team leads who sit in it all day on a desktop (1366 to 1920 wide),
  plus managers who open the report. A guest (not logged in) can read the list and the report.
- The job of every screen is one of: find rows, fix rows, compare numbers. The table is the
  product. Chrome (headers, cards, banners) is overhead and must earn its pixels.
- This is not a marketing site. Rules about heroes, photographs, scenes, scroll effects and
  section-per-screen from the source skills do not apply and must not be imported.

## 2. Process: plan, check against defaults, build, look, critique

1. Write `Goal`, `Done when` (checks a user can see) and `Open decisions` before code.
2. Plan in tokens, not in ad-hoc values: which `--ds-*` tokens, which existing primitives
   (`src/components/designSystem`, `src/components/ui`), which layout pattern from section 3.
3. Check the plan against section 10. If any part is what you would produce for any dashboard,
   change that part and note what you changed.
4. Build the smallest change. Reuse before creating. No new dependency without Lan's approval.
5. Look at it in a real browser at 1440, 1024, 768 and 390 wide, light and dark. A screenshot is
   evidence; your belief is not. Use port 4180 and 1 Playwright worker (`AGENTS.md` section 3).
6. Critique with section 11, fix, and look again. Before finishing, remove one thing that does
   not serve the task.

## 3. Layout rules for this app

- Full width. Page content uses the whole viewport minus the navigation and one gutter
  (`--ds-page-gutter`). No `max-w-*` cap on a page that holds a table. Caps are allowed only on
  prose and forms (60 to 75 characters per line; forms up to 720px).
- Two boxes deep at most. Page surface, then one level of grouping. Never a bordered card inside
  a bordered card inside a panel. Separate with space and a hairline before reaching for a box.
- One title per page. The shell renders the only `h1`. A page never repeats its own name in an
  eyebrow, a second header or a card title.
- Equal left and right edges. Toolbar, table and footer of a page share the same two edges.
- One gutter. Padding is set once by the page frame. Components inside do not add `p-6` again.
- Order of a data page, top to bottom: page tabs (if any), one line of key numbers, one toolbar
  row, the table, the footer with pagination. Target: the first table row starts within 220px of
  the top of the content area at 1440x900.
- Toolbar: search first, filters in popovers, view options, then tools; the primary action sits
  at the right end. Bulk actions appear only when rows are selected.
- Numbers line is not a row of cards. Use one strip with dividers. A number that filters the
  table is a button and says so in its accessible name.
- Density: table rows 36 to 40px on desktop, text 13 to 14px, numbers right-aligned with
  `font-variant-numeric: tabular-nums`.
- Responsive: at 1023px and below the navigation collapses to a drawer; tables scroll inside
  their own container, the page never scrolls sideways; every control outside running text is at
  least 44px tall on touch widths (36px is fine with a fine pointer).
- State lives in the URL. Tabs, filters, pagination and the selected period are query params so
  a link reopens the same view.

## 4. One system

- Colours, radii, shadows, spacing and motion come from `--ds-*` tokens in `src/App.css`. No raw
  hex, no raw Tailwind palette classes (`bg-sky-50`, `text-amber-700`) in components. Text on a
  tinted surface uses the matching `--ds-*-text` token (contrast at least 4.5:1).
- One radius scale, one shadow scale, one focus ring. One primary button style and one secondary
  per screen. One card style. One link style.
- Accent is rare: at most two visible uses per screen (the primary action and the active
  navigation item). Status colours (success, warning, destructive, info) are for status only.
- Icons: Lucide only, 16px in controls and 14px in dense rows, `aria-hidden` when decorative. No
  emoji anywhere, including toasts (`@/shared/toast` with `{ prefix: false }`).
- Shadows are for things that float (popover, dialog, toast). Things that sit on the page use a
  hairline border or nothing.
- Dark mode is a token swap, never a second set of component styles. Set `color-scheme` on
  `<html>` and give native `<select>` explicit background and text colours.

## 5. Typography and numbers

- One family for interface text (set by the chosen direction in the spec). No second display
  family inside the app.
- Type scale (px): 12 meta, 13 dense table, 14 body, 16 section title, 20 page title, 28 key
  number. Weights: 400 body, 500 labels and table headers, 600 titles and key numbers.
- Sentence case everywhere. No ALL CAPS labels, no letter-spaced eyebrows, no "WORD — fragment"
  labels, no middle-dot chains of metadata, no arrow appended to link or button text.
- Use `…` (one character), curly quotes, a non-breaking space between a number and its unit.
- Dates `dd/mm/yyyy`, numbers with Vietnamese grouping, both through `Intl` with locale `vi-VN`.
- Long text: `truncate` or `line-clamp` plus the full value in a `title` or tooltip; flex children
  that hold text need `min-w-0`. Headings use `text-wrap: balance`.

## 6. Copy (Vietnamese)

- Plain words a customs clerk uses. Name things by what the user sees, not by how the system is
  built: "Bộ lọc đã lưu", not "preset"; "Tải lại", not "refresh"; "Nhập dữ liệu", not "import".
- Buttons are a verb and an object and say exactly what happens: "Lưu chỉnh sửa", "Xuất Excel",
  "Gán nhân viên". Never "OK", "Gửi", "Tiếp tục" alone.
- The same action keeps the same name through the flow: button "Lưu chỉnh sửa", toast
  "Đã lưu chỉnh sửa".
- Headings name a thing (a noun). No heading that is a slogan or a feeling.
- Errors say what happened and what to do next, in the interface's voice: "Không lưu được vì mất
  kết nối. Kiểm tra mạng rồi bấm Lưu lại." They do not apologise and are never vague.
- Empty states invite the next action and offer it as a button.
- Loading text ends with `…`: "Đang tải…", "Đang lưu…".
- Counts are numerals: "8 tờ khai". One fact, one wording, everywhere.
- Banned filler: "mạnh mẽ", "toàn diện", "liền mạch", "tối ưu hoá trải nghiệm", "giải pháp",
  "nâng tầm", "chào mừng bạn đến với", English leftovers ("Dashboard", "Operator", "Health & sync",
  "Export") and invented numbers.

## 7. Motion

Decide in this order before writing any animation.

1. Should it animate at all? By how often a person sees it:
   - 100+ times a day (keyboard shortcuts, command palette, switching page tabs, sorting, paging,
     typing in a filter): no animation.
   - Tens of times a day (hover, row highlight): colour change only, 100 to 150ms.
   - Occasional (popover, dropdown, dialog, drawer, toast): standard animation.
   - Rare (first login, finished import): one small moment is allowed.
2. What is it for? Valid: show where something came from, confirm a press, show a state change,
   avoid a jarring jump. "It looks nice" is not valid on anything seen often.
3. Easing:
   - entering or leaving: `--ds-ease-out` `cubic-bezier(0.23, 1, 0.32, 1)`
   - moving or morphing on screen: `--ds-ease-in-out` `cubic-bezier(0.77, 0, 0.175, 1)`
   - drawer: `--ds-ease-drawer` `cubic-bezier(0.32, 0.72, 0, 1)`
   - hover and colour: `ease`; constant motion (progress): `linear`
   - never `ease-in` on interface elements.
4. Duration: press feedback 100 to 160ms; tooltip and small popover 125 to 200ms; dropdown and
   select 150 to 250ms; dialog and drawer 200 to 350ms. Everything else stays under 300ms. Exit
   is faster than enter (enter 200ms, exit 150ms).

Rules that always hold:

- Animate `transform` and `opacity` only. Never `height`, `width`, `margin`, `padding`, `top`.
- Never `transition: all`. List the properties.
- Never start from `scale(0)`. Enter from `scale(0.96)` plus `opacity: 0`.
- Popovers, dropdowns and tooltips scale from their trigger:
  `transform-origin: var(--radix-popover-content-transform-origin)` (the matching Radix variable
  for each primitive). Dialogs stay centred.
- Every pressable element answers a press: `transform: scale(0.97)` on `:active`, 120ms.
- Tooltips wait about 300ms the first time; while one is open, neighbours open at once with no
  animation.
- Use CSS transitions for anything that can be triggered again quickly (toasts, toggles, rows);
  keyframes only for one-shot effects. Prefer `@starting-style` for enter states.
- Hover effects sit inside `@media (hover: hover) and (pointer: fine)`.
- `prefers-reduced-motion: reduce`: keep opacity and colour, remove movement and scale.
- Stagger only on first paint of a short list (at most 6 items, 30 to 60ms apart) and never
  block input while it plays. Table rows never stagger.
- A spinner that turns faster feels faster; skeletons match the final layout so nothing jumps.
- CSS for fixed animations; `framer-motion` (already installed) only for gestures and
  interruptible layout changes, and with the full `transform` string, not `x`/`y` shorthand.

## 8. Accessibility and web standards

- Semantic HTML first: `<button>` for actions, `<a>` for navigation, `<table>` for tabular data,
  `<label>` for every control. No `<div onClick>`.
- Icon-only buttons have `aria-label`; decorative icons have `aria-hidden="true"`.
- Visible focus on everything interactive with `:focus-visible`; never remove an outline without
  a replacement. Sticky bars must not cover the focused element.
- One `h1` (the shell), headings in order, a skip link that lands on the main content.
- Async results (toasts, validation, "Đã lưu") are announced with `aria-live="polite"`.
- Forms: meaningful `name`, correct `type` and `inputmode`, `autocomplete` set, never block
  paste, errors next to the field, first error focused on submit, submit stays enabled until the
  request starts and shows progress while it runs. Placeholders show an example and end with `…`.
- Checkbox and radio: label and control are one hit target.
- Destructive actions need a confirm dialog or an undo. Warn before leaving unsaved edits.
- Dialogs and drawers trap focus, close on Escape, return focus to the trigger and use
  `overscroll-behavior: contain`.
- Colour is never the only signal: pair status colour with text or an icon.
- Do not disable zoom. Use `touch-action: manipulation` on controls.

## 9. Performance

- Lists over 50 rows are virtualised (`@tanstack/react-virtual` is installed) or paginated.
- No layout reads during render. Use CSS (flex, grid, container queries) instead of measuring.
- Lazy-load page modules and heavy widgets (charts) as the app already does; do not prefetch a
  module the user may never open.
- A component never fires a request it knows will fail: gate by login state and permission.
- Images and logos have explicit `width` and `height`. Fonts are self-hosted with
  `font-display: swap` and the main weight is preloaded.
- Controlled inputs must be cheap per keystroke; debounce filter requests (250 to 300ms).
- Prove gains with numbers: bundle size before and after, time to first table row.

## 10. Looks generated: do not ship

- A row of identical rounded cards with the same soft grey shadow; gradient washes as decoration.
- Card inside card inside panel; a border on every level.
- The page name three times (shell title, page header, card title).
- A tracked-out ALL CAPS eyebrow above every heading; pills for plain facts (user name, role).
- Default Tailwind indigo or violet accent; purple-to-blue gradient; neon accent on near-black;
  cream background with a terracotta accent.
- Glass blur (`backdrop-blur`) on ordinary page surfaces.
- Emoji as icons; an arrow appended to links; middle-dot metadata chains.
- Fade-and-slide-up on every section; a hover lift on every card; anything that tilts.
- A big number with a small label and a tiny trend arrow where a plain table would say more.
- Filler copy, invented metrics, English leftovers in a Vietnamese interface.
- Decorative monospace for labels (monospace is for codes the user copies, such as số tờ khai).

## 11. Review protocol

Run it on every UI change before saying "done".

1. Static pass on the files you touched. Report findings grouped by file as `path:line - issue`,
   terse, no preamble; write `✓ pass` for a clean file. Check sections 3 to 10.
2. Motion pass. Report as one markdown table with columns `Before | After | Why`, one row per
   issue. Check: `transition: all`, `scale(0)`, `ease-in`, wrong `transform-origin`, animation on
   a keyboard action or on something seen 100+ times a day, duration over 300ms outside dialogs
   and drawers, hover without the pointer media query, same enter and exit speed, missing
   reduced-motion handling.
3. Browser pass at 1440, 1024, 768 and 390, light and dark: no horizontal page scroll, equal
   edges, nothing overlapping, first table row within 220px of the content top (1440x900), focus
   ring visible on Tab, no console errors, no failed network request.
4. Guest pass: open the screen logged out. No request returns 401 or 403; nothing a guest cannot
   use is shown as usable.
5. Quick grep gates (each must print nothing for the files you touched):
   - `git grep -n "transition-all\|transition: all" -- <files>`
   - `git grep -n -E "(bg|text|border)-(sky|amber|red|emerald|indigo|violet|purple|blue|green|yellow|slate|gray|zinc)-[0-9]" -- <files>`
   - `git grep -n "outline-none" -- <files>` (allowed only next to a `focus-visible:` ring)
   - `git grep -n "\.\.\." -- <files>` inside user-facing strings
6. Then the repo checks: the test files you touched, `pnpm lint`, `pnpm run typecheck:frontend`.

## 12. Sources and what was left out

Merged on 2026-11-26 from:

- `emilkowalski/skills` (`emil-design-eng`): section 7 and the press, popover and tooltip details.
  Left out: gesture and drag physics, clip-path showpieces, marketing animation.
- `vercel-labs/web-interface-guidelines` (`command.md`, used by `web-design-guidelines`):
  sections 8 and 9 and the `file:line` report format. Changed: "Title Case for headings" becomes
  sentence case because Vietnamese has no title case.
- `leonxlnx/taste-skill`: one system, two boxes deep, equal edges, copy rules, checking in a real
  browser at several widths. Left out: everything about landing pages (heroes, photographs,
  scenes, shaders, section-per-screen, its gate scripts).
- `anthropics/skills` (`frontend-design`): the plan, check-against-defaults, build, critique loop,
  the list of generated-looking defaults, restraint, and writing for the user.

To refresh: re-read the four sources, update the affected section, change the date above. Do not
paste a source skill into this file.
