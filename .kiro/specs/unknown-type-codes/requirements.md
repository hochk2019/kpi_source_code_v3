# Requirements: loại hình chưa có trong quy tắc KPI

Lan, 2026-12-10: "E54 là loại hình có thật. Nên cảnh báo cho quản trị viên khi có mã loại hình
mới chưa có trong quy tắc KPI, đồng thời yêu cầu quản trị viên thêm vào bộ quy tắc KPI. Có cơ
chế bảo vệ hệ thống khi mã loại hình chưa có." Epic bead: see `tasks.md`.

Shared language: `.devin/skills/kpi-delivery-workflow/SKILL.md` section 1, plus:

| Term | Meaning |
|---|---|
| loại hình | `customs_type_code` of a declaration (row field `loai_hinh` / `loaiHinh`), e.g. `E54` |
| nhóm loại hình | one entry of `rules.groups`; its `codes` list decides base and item points |
| quy tắc của ngày | the rule set the timeline gives for the declaration date (`resolveRuleEntry`) |
| mã chưa phân loại | a non-empty loại hình that no group of the quy tắc của ngày contains, after rule R3 |
| quản trị viên | an account with `permissions.rulesEdit` or `permissions.accountManage` (same gate as saving rules) |

## 1. What was measured (2026-12-10, test stack)

| Id | Fact |
|---|---|
| M1 | Active rule set "Rule v2" has 26 codes; the data holds 23 codes; only `E54` is missing, on 1 declaration of 09/12/2026. |
| M2 | `detectGroup` (`packages/domain/src/reportingKpiComputation.js`) returns `{ key: '', group: null }` for an unknown code and calls `console.warn` once per row per computation: one report request wrote 30 identical lines. It never throws. |
| M3 | `computeKPI` then gives 0 base and 0 item points but still adds license and C/O points. Nobody is told. |
| M4 | The test API died because its launcher (`.cutover/start-api.ps1`) ran node under PowerShell, which turns stderr lines into errors. Fixed 2026-12-10 (node now runs through `cmd /c`). Production runs `pnpm start` in Docker with `restart: unless-stopped` and is not affected. The pure code path was never the cause. |
| M5 | The only existing warning is on the Rules page, computed from the rows that page has loaded (`findRuleWarnings`, kind `code_without_group`). |
| M6 | The declaration detail (`DeclKpiTab`) hides every part when the code is unknown and says "chưa được tính điểm", while the report does count the license and C/O points: the two screens disagree. |
| M7 | KPI points are never stored: the report recomputes every row with the quy tắc của ngày (`reportingLegacyMath.js`). |

## 2. Requirements

### R1 Protection
1. An unknown or empty loại hình never throws, never stops a report, an import or a sync.
2. The pure scoring code writes nothing to the console for an unknown code (no log flood).
3. Scoring stays as today for an unknown code (Lan D1): 0 base and item points; license and C/O
   points still count.

### R2 Detection
1. The server lists the mã chưa phân loại over all non-deleted declarations, each with the number
   of declarations and the first and last declaration date, largest count first.
2. The reporting view lists the mã chưa phân loại of the period (code and count).
3. An import commit (Excel or ECUS) returns the mã chưa phân loại among the rows it wrote.

### R3 Later classification applies to earlier declarations (Lan D3)
1. When a code was unknown to every rule version in force on or before a declaration's date and a
   later version puts it in a group, that declaration is scored with the group of the first later
   version that has the code.
2. A code that an earlier version knew and the quy tắc của ngày removed stays unscored (a
   deliberate removal is respected).
3. The report and the declaration detail agree on the result (both read `resolveRuleForDate`).

### R4 Warnings for quản trị viên (Lan D2: all four places)
1. Report, block "Việc cần xử lý": one row "n tờ khai có loại hình chưa có trong quy tắc KPI: E54"
   with link "Thêm vào quy tắc" to the Rules page; only for quản trị viên.
2. Import result (Excel and ECUS manual import): one warning line with the codes and counts and the
   same link.
3. Rules page: a block at the top listing every mã chưa phân loại with its count and dates; each
   line has a group picker and a button "Thêm vào nhóm" that adds the code to the chosen group of
   the draft (saved with the normal "Lưu" flow).
4. Notification bell: one item while at least one mã chưa phân loại exists, with link to the Rules
   page. It has no "Đã xem": it disappears only when every code is classified (the request is "yêu
   cầu quản trị viên thêm vào").
5. Accounts that are not quản trị viên and guests see none of R4.1, R4.3 block actions or R4.4.

### R5 Declaration detail (Lan D1 "đánh dấu chờ")
1. For a mã chưa phân loại the KPI tab shows the parts that do count (license, C/O) with the total,
   and a line "Chờ phân loại: loại hình E54 chưa có trong quy tắc KPI nên phần điểm loại hình đang
   là 0."

## 3. Decisions (Lan, 2026-12-10)

| Id | Question | Answer |
|---|---|---|
| D1 | Score while unknown | 0 base/item points, marked "chờ phân loại" |
| D2 | Where to warn | Việc cần xử lý, import result, top of Rules page, bell |
| D3 | Re-score old declarations when the code is added | Yes (R3) |

## 4. Out of scope

- Who imported an XML declaration (ECUS has no trace; reported separately on 2026-12-10).
- Blocking imports or exports while codes are unknown.
- E-mail or chat notifications.
