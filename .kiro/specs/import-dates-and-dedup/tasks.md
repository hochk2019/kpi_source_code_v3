# Implementation Plan: Import Dates and Dedup (Ngày tờ khai và trùng tờ khai khi nhập)

## Overview

Kế hoạch sửa các phát hiện đã xác minh trong `review.md` (cùng thư mục). Phương án nghiệp vụ dùng mặc định của mục "Quyết định cần người dùng chốt": QĐ-1 A (gộp lệch nhánh khi một bên nhánh rỗng và có đúng 1 ứng viên), QĐ-2 A (giá trị rỗng/0 không ghi đè), QĐ-3 A (giữ tự đoán ngày theo file, ô ngày Excel đọc theo giá trị, cảnh báo khi chọn mm/dd), QĐ-4 A (bỏ dòng MST sai ở Gán MST và Đại lý HQ), QĐ-5 A (số tờ khai sai chỉ chặn ở Nguồn Excel). Nếu người dùng chốt khác, sửa task tương ứng trước khi làm.

Mỗi sub-task viết cho model nhỏ làm một mình: 1–3 file, một mục tiêu, có bước làm, phạm vi cấm, tiêu chí nghiệm thu đo được và bảng test. Nhóm 1–2 và 4 là frontend, nhóm 3 là server, nhóm 5 kiểm chứng và cập nhật sổ tay.

## Tasks

- [ ] 1. Đọc ô Excel theo giá trị (frontend, F-02, F-04, F-06)
  - [ ] 1.1 Tạo helper chuẩn hóa chữ hiển thị của ô ngày và ô số nguyên
    - File: tạo mới `src/components/dataImporter/workbookCellText.js`; tạo mới `tests/workbookCellText.test.js`.
    - Bước làm:
      1. Export hàm `normalizeWorkbookCellText(sheet, xlsx)`; trả về chính `sheet` (sửa tại chỗ thuộc tính `w` của ô). Mẫu:
         ```js
         const pad = (n) => String(n).padStart(2, "0");
         export function normalizeWorkbookCellText(sheet, xlsx) {
           if (!sheet || typeof sheet !== "object") return sheet;
           const ssf = xlsx?.SSF;
           for (const address of Object.keys(sheet)) {
             if (address.startsWith("!")) continue;
             const cell = sheet[address];
             if (!cell || typeof cell !== "object" || cell.t !== "n" || !Number.isFinite(cell.v)) continue;
             const format = typeof cell.z === "string" ? cell.z : "";
             if (format && typeof ssf?.is_date === "function" && ssf.is_date(format)) {
               const parts = typeof ssf.parse_date_code === "function" ? ssf.parse_date_code(cell.v) : null;
               if (parts && parts.y && parts.m && parts.d) cell.w = `${parts.y}-${pad(parts.m)}-${pad(parts.d)}`;
               continue;
             }
             if ((!format || format === "General") && Number.isInteger(cell.v)) cell.w = String(cell.v);
           }
           return sheet;
         }
         ```
      2. Thêm JSDoc 2–3 dòng tiếng Việt: lý do (đọc `raw:false` lấy chữ hiển thị `m/d/yy` và `1.05123E+11`), yêu cầu đọc workbook với `cellNF: true`, không dùng `cellDates` (lệch ngày trên UTC+7, xem `review.md` câu 2).
    - Không được: sửa file khác; dùng `new Date`, `cellDates`, hoặc `toISOString`; đổi ô kiểu `s`.
    - Nghiệm thu: file ≤ 50 dòng; hàm không ném lỗi khi `sheet` là `{ name: "mock" }` hoặc `xlsx` không có `SSF`.
    - Test: `tests/workbookCellText.test.js` dùng thư viện thật `import * as XLSX from "xlsx"`. Tạo sheet bằng `XLSX.utils.aoa_to_sheet([["Ngày"]])`, gán ô `A2`, ghi file bằng `XLSX.write(wb, { type: "buffer", bookType: "xlsx" })`, đọc lại bằng `XLSX.read(buf, { type: "buffer", cellNF: true })`, gọi helper rồi `XLSX.utils.sheet_to_json(sheet, { raw: false, defval: "" })`. Serial của 2026-07-05 là `46208`.

      | Ô ghi vào | `w` sau helper |
      |---|---|
      | `{ t: "n", v: 46208, z: "m/d/yy" }` | `"2026-07-05"` |
      | `{ t: "n", v: 46208, z: "dd/mm/yyyy" }` | `"2026-07-05"` |
      | `{ t: "n", v: 46208.354, z: "dd/mm/yyyy hh:mm" }` | `"2026-07-05"` |
      | `{ t: "n", v: 46218, z: "m/d/yy" }` | `"2026-07-15"` |
      | `{ t: "n", v: 105123456780 }` | `"105123456780"` |
      | `{ t: "n", v: 3 }` | `"3"` |
      | `{ t: "n", v: 1.5, z: "0.00" }` | `"1.50"` (không đổi) |
      | `{ t: "s", v: "05/07/2026" }` | `"05/07/2026"` (không đổi) |

      Thêm 1 case: `normalizeWorkbookCellText({ name: "mock" }, {})` không ném lỗi và trả `{ name: "mock" }`.
    - Lệnh verify: `pnpm exec vitest run tests/workbookCellText.test.js`.
    - Độ khó cho Haiku: dễ — một hàm thuần, đã có code mẫu và bảng case.
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [ ] 1.2 Gọi helper trong `parseDataImporterWorkbookSync`
    - File: sửa `src/components/dataImporter/dataImporterWorkbookParser.js`; sửa `tests/dataImporterWorkbookParser.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh (GitNexus có thể offline): tìm `parseDataImporterWorkbookSync` và `createDataImporterWorkbookParser` trong `src/` và `tests/`. Caller đã biết: `src/components/dataImporter/dataImporterWorkbook.worker.js:4`, cùng file `:80-83`, `tests/dataImporterWorkbookParser.test.js`. Chữ ký không đổi.
      2. Ở `:15` đổi `xlsx.read(buffer, { type: "array" })` thành `xlsx.read(buffer, { type: "array", cellNF: true })`.
      3. Ngay trước `sheet_to_json` ở `:18` gọi `normalizeWorkbookCellText(sheet, xlsx)` (import từ `./workbookCellText.js`).
      4. Sửa 1 assertion `toHaveBeenCalledWith("array-buffer", { type: "array" })` trong test thành `{ type: "array", cellNF: true }`.
    - Không được: đổi `raw: false`, `defval: ""`; đổi luồng worker; sửa `excelImportParsing.ts`.
    - Nghiệm thu: test cũ của file pass sau khi sửa assertion ở bước 4; đường worker và đường sync cùng gọi `parseDataImporterWorkbookSync` nên cùng kết quả.
    - Test: thêm vào `tests/dataImporterWorkbookParser.test.js` 1 test dùng `xlsx` thật: tạo workbook header `["Số tờ khai","Ngày đăng ký"]`, dòng 2 có `A2 = { t: "n", v: 105123456780 }`, `B2 = { t: "n", v: 46208, z: "m/d/yy" }`, ghi ra `Uint8Array` bằng `XLSX.write(wb, { type: "array", bookType: "xlsx" })` rồi gọi `parseDataImporterWorkbookSync(new Uint8Array(buf), { xlsx: XLSX })`.

      | Ô | Giá trị mong đợi trong `rows[0]` |
      |---|---|
      | Số tờ khai | `"105123456780"` |
      | Ngày đăng ký | `"2026-07-05"` |

      Lưu ý: trong jsdom phải truyền `Uint8Array`, không truyền `ArrayBuffer` của Node (khác realm, `xlsx` đọc sai).
    - Lệnh verify: `pnpm exec vitest run tests/dataImporterWorkbookParser.test.js tests/workbookCellText.test.js`.
    - Độ khó cho Haiku: dễ — sửa 2 dòng và 1 assertion.
    - _Requirements: 3.1, 3.3, 3.6_

  - [ ] 1.3 Cảnh báo khi file được hiểu là tháng/ngày/năm
    - File: sửa `src/components/importWorkspace/importWizard/ExcelSourcePanel.tsx`; sửa `src/components/importWorkspace/importWorkspaceCopy.wizard.ts`; sửa `tests/importWizard.source.test.tsx`.
    - Bước làm:
      1. Trong `importWorkspaceCopy.wizard.ts`, khối `source.file` (cạnh `multipleDropped`, `:24`), thêm khóa `monthFirstWarning: 'Ngày trong file được hiểu theo dạng tháng/ngày/năm (có ngày như 07/15/2026). Kiểm tra lại cột ngày ở bước Kiểm tra.'`.
      2. Trong `ExcelSourcePanel.tsx` import `useMemo` từ `react` và `detectDateOrder` từ `@/lib/importer.js`; tính `const monthFirst = useMemo(() => (file?.sheetRows?.length ? detectDateOrder(file.sheetRows) === 'mdy' : false), [file]);`.
      3. Trong khối thông tin file (`file && !parsing`, `:106-120`), ngay sau thẻ thông tin, render khi `monthFirst`: `<p role="status" className="text-sm text-ds-warning-text">{copy.monthFirstWarning}</p>`. Nếu token `text-ds-warning-text` không có, dùng class cảnh báo có sẵn trong cùng thư mục (tìm `text-ds-warning`).
    - Không được: sửa `excelImportParsing.ts`, `importer.js`, reducer hoặc máy trạng thái wizard; thêm prop mới cho `ExcelSourcePanel`.
    - Nghiệm thu: `ExcelSourcePanel.tsx` tăng ≤ 10 dòng; test a11y của khu vực nhập liệu không đổi kết quả.
    - Test: `tests/importWizard.source.test.tsx`, khối `describe('ExcelSourcePanel')`, thêm 2 test với `file = { fileName: 'a.xlsx', fileSize: 10, sheetName: 'S', sheetRows, rows: [] }`:

      | `sheetRows` (cột `Ngày đăng ký`) | Mong đợi |
      |---|---|
      | `['07/15/2026', '07/05/2026']` | hiện chuỗi `monthFirstWarning` |
      | `['15/07/2026', '05/07/2026']` | không hiện |
    - Lệnh verify: `pnpm exec vitest run tests/importWizard.source.test.tsx tests/importWorkspace.a11y.test.tsx`.
    - Độ khó cho Haiku: trung bình — component React, cần tìm đúng class token và cấu trúc test có sẵn.
    - _Requirements: 3.5_

  - [ ] 1.4 Checkpoint nhóm 1
    - Chạy: `pnpm exec vitest run tests/workbookCellText.test.js tests/dataImporterWorkbookParser.test.js tests/importWizard.source.test.tsx tests/importWorkspace.excelParsing.test.tsx tests/importWizard.effects.test.tsx tests/importWizard.flow.test.tsx tests/dataImporter.test.js`.
    - Test fail: theo AGENTS.md xác định pre-existing hay regression. Không dùng `git stash`/worktree trong spec này; so với danh sách fail pre-existing ở `.kiro/specs/import-area-redesign/tasks.md` (Notes) hoặc hỏi người dùng. Pre-existing thì tạo bead, không sửa.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 3.1, 3.5_

- [ ] 2. Map dòng Excel tờ khai và file mẫu (frontend, F-07, F-08, F-12)
  - [ ] 2.1 Đọc cột "Nhân viên", "Tổ đội" bằng `pick`
    - File: sửa `src/lib/importer.js`; sửa `tests/dataImporter.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh của `mapRow` (đã biết: `excelImportParsing.ts:125`, `tests/dataImporter.test.js`, `tests/hqIntegration.test.js`, `tests/importWorkspace.excelParsing.test.tsx`). Chữ ký không đổi.
      2. Trong `NAME_MAP` (`:46+`) thêm 2 khóa: `nhan_vien: ["nhan_vien", "Nhân viên", "Nhan vien", "staff"]` và `team: ["team", "Tổ đội", "To doi"]`. Viết chuỗi tiếng Việt đúng Unicode (file đang chứa chuỗi lỗi mã hóa ở chỗ khác, không sửa chúng).
      3. Thay `:333` thành `let nhan_vien = normalizeStr(pick(row, NAME_MAP.nhan_vien));` và `:335` thành `let team = normalizeStr(pick(row, NAME_MAP.team));`.
      4. Giữ kiểu xuống dòng hiện có của file (mỗi dòng code cách 1 dòng trống).
    - Không được: sửa các chuỗi mojibake khác trong `NAME_MAP`; đổi logic tự gán nhân viên (`:432-437`); lưu file với encoding khác UTF-8.
    - Nghiệm thu: `rtk grep "NhÃ¢n viÃªn" src/lib/importer.js` (hoặc công cụ grep) không còn kết quả; tăng ≤ 4 dòng code.
    - Test: thêm vào `tests/dataImporter.test.js` (gọi `mapRow(row, { autoAssignStaff: false })`):

      | Dòng vào | `nhan_vien` | `team` |
      |---|---|---|
      | `{ "Số tờ khai": "105123456780", "Ngày đăng ký": "05/07/2026", "Nhân viên": "Lan", "Tổ đội": "Tổ 1" }` | `"Lan"` | `"Tổ 1"` |
      | `{ ..., "Nhan vien": "Minh", "To doi": "To 2" }` | `"Minh"` | `"To 2"` |
      | `{ ..., nhan_vien: "Hoa", team: "T3" }` | `"Hoa"` | `"T3"` |
    - Lệnh verify: `pnpm exec vitest run tests/dataImporter.test.js tests/hqIntegration.test.js`.
    - Độ khó cho Haiku: dễ — thêm 2 khóa và đổi 2 dòng; rủi ro duy nhất là encoding khi lưu file.
    - _Requirements: 5.1_

  - [ ] 2.2 Sửa regex phân loại tờ khai xuất/nhập theo số
    - File: sửa `src/lib/storeRuntime.js`; sửa `tests/store.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh của `isExportByNumber`, `isImportByNumber`, `isExportDecl` trong `src/` (đã biết: `src/lib/importer.js:433`, re-export qua `src/lib/store.js`, `tests/reportingLegacySupport.test.js:37-38`).
      2. `:869`: đổi `/^30\\d{9,10}$/` thành `/^30\d{9,10}$/`. `:877`: đổi `/^10\\d{9,10}$/` thành `/^10\d{9,10}$/`.
    - Không được: thêm hoặc bớt dòng (file 1770 dòng, đã vượt 800, không được tăng dòng ròng); sửa `EXPORT_TYPES`, `IMPORT_TYPES`.
    - Nghiệm thu: số dòng file không đổi; sau sửa kết quả trùng bản đúng ở `packages/domain/src/reportingLegacySupport.js:132-141`.
    - Test: thêm vào `tests/store.test.js` (import `isExportDecl` từ `@/lib/store.js`):

      | `isExportDecl(soTk, loaiHinh)` | Mong đợi |
      |---|---|
      | `("30512345678", "")` | `true` |
      | `("305123456780", "")` | `true` |
      | `("10512345678", "B11")` | `false` |
      | `("10512345678", "")` | `false` |
      | `("", "B11")` | `true` |
    - Lệnh verify: `pnpm exec vitest run tests/store.test.js tests/reportingLegacySupport.test.js tests/dataImporter.test.js`.
    - Độ khó cho Haiku: dễ — sửa 2 ký tự.
    - _Requirements: 5.2_

  - [ ] 2.3 Sửa file mẫu nhập tờ khai
    - File: sửa `src/components/importWorkspace/importWizard/importTemplate.ts`; sửa `tests/importWorkspace.excelParsing.test.tsx`.
    - Bước làm:
      1. `IMPORT_TEMPLATE_EXAMPLE_ROW` (`:15-27`): phần tử 0 → `'105123456780'`, phần tử 1 → `''`, phần tử 2 → `'15/07/2026'`. Giữ nguyên các phần tử khác và `IMPORT_TEMPLATE_HEADERS`.
      2. Export hằng `IMPORT_TEMPLATE_GUIDE_SHEET_NAME = 'Huong dan'` và `IMPORT_TEMPLATE_GUIDE_ROWS: readonly string[][]` gồm 4 dòng: `['Hướng dẫn nhập file tờ khai']`, `['Ngày đăng ký: nhập dạng văn bản dd/mm/yyyy (ví dụ 15/07/2026) hoặc dùng ô ngày của Excel.']`, `['Số tờ khai: nhập đủ 12 chữ số, định dạng ô là Văn bản (Text) để không mất chữ số.']`, `['Nhánh: để trống nếu tờ khai không có nhánh; tờ khai đồng bộ từ ECUS không có nhánh.']`.
      3. Trong `downloadImportTemplate` thêm sheet thứ 2: `XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(IMPORT_TEMPLATE_GUIDE_ROWS.map((r) => [...r])), IMPORT_TEMPLATE_GUIDE_SHEET_NAME);` sau sheet dữ liệu (sheet dữ liệu phải là sheet đầu tiên vì parser chỉ đọc sheet đầu).
    - Không được: đổi header, tên file, tên sheet dữ liệu; sửa `excelImportParsing.ts`.
    - Nghiệm thu: file ≤ 60 dòng.
    - Test: sửa test `importTemplate` ở `tests/importWorkspace.excelParsing.test.tsx:97-118`: `so_tk: '10512345678'`, `so_tk_full: '105123456780'`, `nhanh: ''`, `date: '2026-07-15'`; các field khác giữ nguyên. Thêm 1 assertion `IMPORT_TEMPLATE_GUIDE_ROWS.length === 4`.
    - Lệnh verify: `pnpm exec vitest run tests/importWorkspace.excelParsing.test.tsx`.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 6.1, 6.2, 6.3_

  - [ ] 2.4 Checkpoint nhóm 2
    - Chạy: `pnpm exec vitest run tests/dataImporter.test.js tests/hqIntegration.test.js tests/store.test.js tests/reportingLegacySupport.test.js tests/importWorkspace.excelParsing.test.tsx` và `pnpm lint`.
    - Test fail: xử lý như 1.4.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 5.1, 5.2, 6.1_

- [ ] 3. Server: kiểm chặt dữ liệu import và gộp tờ khai (F-01, F-03, F-04, F-11)
  - [ ] 3.1 Tạo module chuẩn hóa ngày và kiểm số tờ khai cho import
    - File: tạo mới `server-v4/src/modules/declarations/declarationsImportFieldParsing.ts`; tạo mới `tests/server-v4/declarationsImportFieldParsing.test.ts`.
    - Bước làm:
      1. Export `toImportIsoDate(value: unknown, options?: { preferMonthFirst?: boolean }): string`:
         ```ts
         import { toIsoDate } from '../../legacy/legacy-normalizers.js';
         const ISO_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/;
         const SLASH_RE = /^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:[ T].*)?$/;
         export function toImportIsoDate(value: unknown, options?: { preferMonthFirst?: boolean }): string {
           if (typeof value === 'number') return '';
           if (typeof value === 'string') {
             const raw = value.trim();
             if (!raw || /^\d+(?:\.\d+)?$/.test(raw)) return '';
             if (!ISO_RE.test(raw) && !SLASH_RE.test(raw)) {
               const parsed = new Date(raw);
               if (Number.isNaN(parsed.getTime())) return '';
               return toCalendarIso(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
             }
           }
           const iso = toIsoDate(value, options);
           return isRealCalendarIso(iso) ? iso : '';
         }
         ```
         Viết thêm 2 hàm nội bộ `toCalendarIso(y, m, d)` (pad 2 số, trả `''` nếu không hợp lệ) và `isRealCalendarIso(iso)` (khớp `^\d{4}-\d{2}-\d{2}$`, tháng 1–12, ngày ≤ `new Date(Date.UTC(y, m, 0)).getUTCDate()`).
      2. Export `isInvalidImportDeclarationNumber(raw: string): boolean` trả `true` khi `/\d[eE][+-]\d/.test(raw)` hoặc `raw.replace(/\D/g, '').length < 11`.
    - Không được: sửa `server-v4/src/legacy/legacy-normalizers.ts` (hàm này còn dùng để đọc dữ liệu đã lưu và quy tắc KPI: `DeclarationsRepository.ts:169`, `:428`, `KpiRulesRepository.ts:99`, `kpiRulesService.ts:338`, `MstAssignmentsRepository.ts:118`).
    - Nghiệm thu: file ≤ 70 dòng; `pnpm run typecheck:server-v4` exit 0.
    - Test: `tests/server-v4/declarationsImportFieldParsing.test.ts`:

      | Hàm, đầu vào | Mong đợi |
      |---|---|
      | `toImportIsoDate('05/07/2026')` | `'2026-07-05'` |
      | `toImportIsoDate('2026-07-05')` | `'2026-07-05'` |
      | `toImportIsoDate('05/07/2026 08:30')` | `'2026-07-05'` |
      | `toImportIsoDate('7/15/26', { preferMonthFirst: true })` | `'2026-07-15'` |
      | `toImportIsoDate('29/02/2028')` | `'2028-02-29'` |
      | `toImportIsoDate('31/02/2026')` | `''` |
      | `toImportIsoDate('2026-13-05')` | `''` |
      | `toImportIsoDate(45843)` | `''` |
      | `toImportIsoDate('45843')` | `''` |
      | `toImportIsoDate('Jul 5 2026')` | `'2026-07-05'` |
      | `toImportIsoDate(new Date(Date.UTC(2026, 6, 5)))` | `'2026-07-05'` |
      | `toImportIsoDate('')`, `toImportIsoDate(null)` | `''` |
      | `isInvalidImportDeclarationNumber('105123456780')` | `false` |
      | `isInvalidImportDeclarationNumber('10512345678')` | `false` |
      | `isInvalidImportDeclarationNumber('1.05123E+11')` | `true` |
      | `isInvalidImportDeclarationNumber('3051234567')` | `true` |
    - Lệnh verify: `$env:TZ='Asia/Ho_Chi_Minh'; pnpm exec vitest run tests/server-v4/declarationsImportFieldParsing.test.ts --environment node` rồi chạy lại với `$env:TZ='UTC'`; cả 2 lần pass.
    - Độ khó cho Haiku: dễ — hàm thuần, có code mẫu và bảng case.
    - _Requirements: 4.1, 4.2, 4.4_

  - [ ] 3.2 Dùng module mới trong pipeline; thêm issue `invalid_so_tk` cho Nguồn Excel
    - File: sửa `server-v4/src/modules/declarations/declarationsImportService.ts`, `server-v4/src/modules/declarations/declarationsImportPlan.ts`, `server-v4/src/modules/declarations/declarationsFileImportService.ts`. Kèm sửa kiểu 1 dòng ở `src/components/importWorkspace/importWorkspaceTypes.ts:35` và test `tests/server-v4/declarationsImportPlan.test.ts`.
    - Bước làm:
      1. Kiểm kê caller tĩnh (GitNexus có thể offline) của `mapImportedDeclaration`, `describeInvalidImportRow`, `buildDeclarationImportPlan`, `buildImportPlan`, `ImportPayload`, `ImportPlanIssueCode`. Đã biết: `declarationsImportPlan.ts:115,118,251`; `declarationsImportService.ts:245`; `declarationsFileImportService.ts:90,136`; test `tests/server-v4/declarationsImportPlan.test.ts`, `declarationsImportUpdates.test.ts`, `declarationsFilePreviewRoute.test.js`, `declarationsFileImportRoute.test.js`. Đây là thay đổi chữ ký (thêm option tùy chọn): present bảng caller + test trước khi sửa (AGENTS.md); mọi caller cũ vẫn hợp lệ vì option tùy chọn.
      2. `declarationsImportService.ts`: `ImportPayload` (`:48-58`) thêm `strictDeclarationNumber?: boolean`. `mapImportedDeclaration(input, options?: { preferMonthFirst?: boolean; strictDeclarationNumber?: boolean })`: thay `toIsoDate` ở `:265` bằng `toImportIsoDate`; sau `:262` thêm `if (options?.strictDeclarationNumber && soTkRaw && isInvalidImportDeclarationNumber(soTkRaw)) return null;`.
      3. `declarationsImportPlan.ts`: `ImportPlanIssueCode` (`:23`) thêm `'invalid_so_tk'`; `ISSUE_MESSAGES` thêm `invalid_so_tk: 'Số tờ khai không hợp lệ (cần 11 hoặc 12 chữ số).'`; `describeInvalidImportRow` nhận cùng option, sau check `missing_so_tk` thêm check `strictDeclarationNumber` trả `'invalid_so_tk'`, đổi `toIsoDate` ở `:73` thành `toImportIsoDate`; trong `buildDeclarationImportPlan` tạo `const mapOptions = { preferMonthFirst, strictDeclarationNumber: payload.strictDeclarationNumber === true };` và truyền vào `extractKeysFromRawRows`, `mapImportedDeclaration`, `describeInvalidImportRow`. Bỏ import `toIsoDate` nếu không còn dùng.
      4. `declarationsFileImportService.ts:90` và `:136`: đổi `buildImportPlan({ rawRows: rows })` thành `buildImportPlan({ rawRows: rows, strictDeclarationNumber: true })`.
      5. `src/components/importWorkspace/importWorkspaceTypes.ts:35`: thêm `'invalid_so_tk'` vào union `code`.
    - Không được: áp `strictDeclarationNumber` cho ECUS (`commitEcusImport`, `previewEcusImport`); đổi `normalizeDeclarationNumber`; để `declarationsImportService.ts` vượt 800 dòng (hiện 749).
    - Nghiệm thu: `pnpm run typecheck:server-v4` exit 0; `pnpm exec tsc --noEmit -p tsconfig.json` (hoặc lệnh typecheck frontend có sẵn trong `package.json`) không thêm lỗi mới.
    - Test: thêm vào `tests/server-v4/declarationsImportPlan.test.ts` (dùng `makeDeps()` có sẵn):

      | Payload | Mong đợi |
      |---|---|
      | `{ rawRows: [goodRow('1.05123E+11')], strictDeclarationNumber: true }` | `invalid = 1`, `issues[0].code = 'invalid_so_tk'`, message như trên |
      | `{ rawRows: [goodRow('3051234567')], strictDeclarationNumber: true }` | `invalid_so_tk` |
      | `{ rawRows: [goodRow('3051234567')] }` | `imported = 1` (ECUS giữ hành vi cũ) |
      | `{ rawRows: [goodRow('105123456780', { date: '31/02/2026' })] }` | `invalid_date` |
      | `{ rawRows: [goodRow('105123456780', { date: 45843 })] }` | `invalid_date` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/declarationsImportPlan.test.ts tests/server-v4/declarationsFileImportRoute.test.js tests/server-v4/declarationsFilePreviewRoute.test.js tests/server-v4/declarationsImportUpdates.test.ts --environment node`.
    - Độ khó cho Haiku: trung bình — 3 file server cùng một mục tiêu, có thêm option vào chữ ký; cần kiểm kê caller cẩn thận.
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [ ] 3.3 Giá trị rỗng/0 không ghi đè khi gộp (QĐ-2 A)
    - File: sửa `server-v4/src/modules/declarations/declarationsImportService.ts`; tạo mới `tests/server-v4/declarationsImportMergeBlank.test.ts`.
    - Bước làm:
      1. Kiểm kê caller tĩnh của `mergeDeclarationRows` (đã biết: `declarationsImportPlan.ts:148`, export ở `declarationsImportService.ts:460`, test `tests/server-v4/declarationsImportUpdates.test.ts`, `declarationsImportSuffixMerge.test.ts`). Chữ ký không đổi.
      2. Thêm 2 hằng cạnh `skipFields` (`:364`): `const keepIfBlankText = new Set(['mst','tax_code','cong_ty','company_name','loai_hinh','customs_type_code','ma_loai_hinh']);` và `const keepIfNonPositive = new Set(['num_items','item_count','muc_hang']);`.
      3. Trong vòng `for (const [field, value] of Object.entries(incoming))` (`:389-415`), trước `assign(field, value)` ở `:414` thêm:
         ```ts
         if (keepIfBlankText.has(field) && !normalizeStr(value) && normalizeStr(merged[field])) continue;
         if (keepIfNonPositive.has(field) && toFiniteInteger(value) <= 0 && toFiniteInteger(merged[field]) > 0) continue;
         ```
         (`normalizeStr`, `toFiniteInteger` đã có trong file; nếu `toFiniteInteger` tên khác, dùng hàm parse số nguyên đang dùng ở `fillNumericIfPresent`).
    - Không được: đổi nhánh `existing.reviewed` (`:355-362`), `promoteSuffixFields`, `fillIfBlank`, `fillNumericIfPresent`; đổi field ngoài 2 tập trên; vượt 800 dòng.
    - Nghiệm thu: tăng ≤ 6 dòng; test hậu tố và cập nhật cũ pass.
    - Test: `tests/server-v4/declarationsImportMergeBlank.test.ts` gọi `mergeDeclarationRows(existing, incoming)` với `existing = mapImportedDeclaration({ so_tk: '105123456780', date: '2026-07-05', mst: '0101234567', cong_ty: 'Cty ECUS', loai_hinh: 'A11', muc_hang: 7 })`:

      | `incoming` (qua `mapImportedDeclaration`) | Mong đợi ở `row` |
      |---|---|
      | cùng số, `mst: ''`, `cong_ty: ''`, `loai_hinh: ''`, `num_items: 0` | `mst='0101234567'`, `cong_ty='Cty ECUS'`, `loai_hinh='A11'`, `num_items=7`; `changed=false` |
      | cùng số, `cong_ty: 'Cty Excel'`, `num_items: 3` | `cong_ty='Cty Excel'`, `num_items=3` (nguồn sau thắng) |
      | cùng số, `date: '2026-07-06'` | `date='2026-07-06'` |
      | `existing.reviewed = true`, `incoming` có `cong_ty: 'X'` | `locked=true`, `cong_ty='Cty ECUS'` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/declarationsImportMergeBlank.test.ts tests/server-v4/declarationsImportUpdates.test.ts tests/server-v4/declarationsImportSuffixMerge.test.ts tests/server-v4/declarationsImportPlan.test.ts --environment node`.
    - Độ khó cho Haiku: trung bình — sửa trong hàm gộp lõi, ít dòng nhưng phải đọc kỹ vòng lặp.
    - _Requirements: 2.1, 2.2, 2.3_

  - [ ] 3.4 Thêm `listDeclarationsBySoTk` cho repository
    - File: sửa `server-v4/src/modules/declarations/DeclarationsRepository.ts`; tạo mới `tests/server-v4/declarationsRepositoryBySoTk.test.ts`.
    - Bước làm:
      1. Ngay sau `listDeclarationsByKeys` (`:58-74`) thêm:
         ```ts
         async listDeclarationsBySoTk(soTks: string[]): Promise<DeclarationRecord[]> {
           const wanted = new Set(soTks.filter(Boolean));
           if (wanted.size === 0) return [];
           const raw = await this.reader.readDeclarationRows();
           const sanitized = Array.isArray(raw)
             ? raw.map((row, index) => sanitizeDeclaration(row, index)).filter((row): row is DeclarationRecord => Boolean(row))
             : [];
           return sanitized.filter((row) => wanted.has(String(row.so_tk ?? '')));
         }
         ```
      2. Ghi chú 1 dòng: đọc toàn bảng, tối ưu truy vấn theo `so_tk` là follow-up (Notes).
    - Không được: sửa `DeclarationAsyncReader`, store PostgreSQL/SQLite; đổi method khác.
    - Nghiệm thu: `pnpm run typecheck:server-v4` exit 0.
    - Test: reader giả `{ readDeclarationRows: async () => rows }` với `rows` gồm 3 bản ghi có `so_tk`/`nhanh`: `('10512345678','')`, `('10512345678','1')`, `('10599999999','')`, mỗi bản ghi có `date: '2026-07-05'`.

      | Gọi | Mong đợi |
      |---|---|
      | `listDeclarationsBySoTk(['10512345678'])` | 2 bản ghi, khóa `10512345678_` và `10512345678_1` |
      | `listDeclarationsBySoTk([])` | `[]`, không gọi reader |
      | `listDeclarationsBySoTk(['00000000000'])` | `[]` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/declarationsRepositoryBySoTk.test.ts --environment node`.
    - Độ khó cho Haiku: trung bình — cần đọc `sanitizeDeclaration` để dựng fixture hợp lệ.
    - _Requirements: 1.1_

  - [ ] 3.5 Gộp tờ khai lệch nhánh trong `buildDeclarationImportPlan` (QĐ-1 A)
    - File: tạo mới `server-v4/src/modules/declarations/declarationsImportBranchAlias.ts`; sửa `server-v4/src/modules/declarations/declarationsImportPlan.ts`; tạo mới `tests/server-v4/declarationsImportBranchAlias.test.ts`.
    - Bước làm:
      1. Tạo hàm thuần `findBranchAliasCandidate(mapped: { key: string; so_tk: string; nhanh: string }, rows: Iterable<{ key: string; so_tk?: unknown; nhanh?: unknown }>)`: lọc các `row` có `String(row.so_tk) === mapped.so_tk`, `row.key !== mapped.key`, và (`String(row.nhanh ?? '') === ''` hoặc `mapped.nhanh === ''`); trả `row` nếu đúng 1 phần tử, ngược lại `null`.
      2. Tạo hàm `rebindToCandidate(mapped, candidate)` trả bản sao `mapped` với `key`, `id`, `declaration_id`, `nhanh`, `branch`, `branch_code` lấy từ `candidate`.
      3. `declarationsImportPlan.ts`: `DeclarationImportPlanDeps.repository` thêm `Partial<Pick<DeclarationsRepository, 'listDeclarationsBySoTk'>>` (tùy chọn để fake cũ trong test vẫn hợp lệ). Sau khi nạp `existingRows` (`:101-104`), nếu `listDeclarationsBySoTk` có: gọi với danh sách `so_tk` duy nhất của các hàng map được, thêm bản ghi chưa có vào `workingByKey`.
      4. Ở `:127`, khi `workingByKey.get(mapped.key)` rỗng: `const alias = findBranchAliasCandidate(mapped, workingByKey.values());` nếu có thì `mapped = rebindToCandidate(mapped, alias)` (đổi `const mapped` thành `let`) rồi đi tiếp nhánh gộp như hàng cùng khóa.
      5. `server-v4/src/modules/declarations/declarationsImportService.ts:245` (`buildImportPlan`) không cần đổi vì truyền cả `this.repository`.
    - Không được: đổi định dạng khóa `${so_tk}_${nhanh}`; gộp khi cả 2 nhánh khác rỗng; đổi `mergeDeclarationRows`; sửa store.
    - Nghiệm thu: `declarationsImportPlan.ts` ≤ 300 dòng; module mới ≤ 60 dòng; `pnpm run typecheck:server-v4` exit 0; toàn bộ `tests/server-v4` pass (xem 3.6).
    - Test: `tests/server-v4/declarationsImportBranchAlias.test.ts`. Dùng store giả như `.tmp/review15/serverDedup.probe.test.ts` (Map khóa → bản ghi; áp `commitEntries` sau mỗi plan; repository giả có thêm `listDeclarationsBySoTk`). Dòng ECUS: `{ so_tk: '105123456780', ngay_dang_ky: new Date(Date.UTC(2026,6,5)), mst: '0101234567', muc_hang: 7 }`. Dòng Excel: `{ so_tk: '105123456780', nhanh: '1', date: '2026-07-05', mst: '0101234567', num_items: 3, nhan_vien: 'Lan' }`.

      | Kịch bản | Mong đợi |
      |---|---|
      | ECUS rồi Excel nhánh `1` | 1 bản ghi khóa `10512345678_`, `nhan_vien='Lan'` |
      | Excel nhánh `1` rồi ECUS | 1 bản ghi khóa `10512345678_1` |
      | Có sẵn `X_1` và `X_2`, nhập ECUS `X_` | 3 bản ghi (2 ứng viên → tạo mới) |
      | Có sẵn `X_1`, nhập Excel nhánh `2` | 2 bản ghi (cả 2 nhánh khác rỗng) |
      | Cùng lô: ECUS `X_` rồi Excel `X_1` | 1 bản ghi, `imported=1`, `updated=1` |
      | Có sẵn `X_` đã rà soát, nhập Excel nhánh `1` | `reviewLocked=1`, 1 bản ghi |

      Thêm 1 test: KPI qua `buildReportData` (`packages/domain/src/reportingLegacyMath.js`) cho kịch bản 1 cho `summary.decls === 1`.
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/declarationsImportBranchAlias.test.ts tests/server-v4/declarationsImportPlan.test.ts tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node`.
    - Độ khó cho Haiku: khó — **nên dùng model mạnh hơn**: sửa luồng lõi của pipeline nhập (ảnh hưởng mọi lượt nhập ECUS/Excel), phải giữ đúng bộ đếm `imported/updated/unchanged/reviewLocked` và trạng thái `workingByKey` trong cùng lô. Nếu buộc dùng Haiku: làm bước 1–2 (hàm thuần + test riêng) trước, model mạnh hơn làm bước 3–4.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [ ] 3.6 Checkpoint server
    - Chạy: `pnpm run typecheck:server-v4`, `pnpm run build:server-v4`, `pnpm exec vitest run tests/server-v4 --environment node`.
    - Test fail: xử lý như 1.4. Đặc biệt kiểm test có hàng cùng 11 số khác nhánh (ví dụ `tests/server-v4/postgresDeclarationsRoute.test.js`), vì 3.5 đổi hành vi khi một bên nhánh rỗng; nếu test đó kiểm hành vi cũ thì báo người dùng trước khi sửa assertion.
    - Không khởi động server, không chạm Docker, không chạm `data/storage.sqlite`.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 1.1, 2.1, 4.1_

- [ ] 4. Import Gán MST và Đại lý HQ (F-09, F-10, F-17)
  - [ ] 4.1 Tạo `isValidMst`
    - File: tạo mới `src/lib/mstValidation.js`; tạo mới `tests/mstValidation.test.js`.
    - Bước làm:
      1. `export function isValidMst(value) { const digits = String(value ?? "").replace(/\D/g, ""); return /^\d{10}(\d{3})?$/.test(digits); }` (cùng quy tắc với `src/components/importWorkspace/settings/mstListCodec.ts:2`).
    - Không được: sửa `mstListCodec.ts`, `normalizeMST`, `tidyMST`.
    - Nghiệm thu: file ≤ 15 dòng.
    - Test:

      | Đầu vào | Mong đợi |
      |---|---|
      | `"0101234567"` | `true` |
      | `"0101234567-001"` | `true` |
      | `"0101234567001"` | `true` |
      | `"101234567"` | `false` |
      | `"01012345678"` | `false` |
      | `"123"`, `""`, `null` | `false` |
    - Lệnh verify: `pnpm exec vitest run tests/mstValidation.test.js`.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 7.2, 7.3_

  - [ ] 4.2 Mở rộng `toISO` của Gán MST
    - File: sửa `src/components/mst-assignment/model/importSheet.js`; sửa `tests/mstAssignment.import-sheet.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh của `toISO` (đã biết: `src/components/MSTAssignment.tsx:37,261`, `useMSTAssignmentImportSaveWorkspace.js:73-74` qua `helpers.toISO`, test `tests/mstAssignment.import-sheet.test.js`).
      2. Ở `:63` đổi regex thành `/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/`; nếu năm 2 chữ số: `< 70` → `20yy`, `≥ 70` → `19yy`.
      3. Ở `:72` đổi regex thành `/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/`.
      4. Trả `""` nếu tháng ngoài 1–12 hoặc ngày ngoài 1–31.
    - Không được: đổi nhánh `Date` và nhánh số serial; đổi `headerAliases`, `findCell`.
    - Nghiệm thu: file ≤ 110 dòng.
    - Test:

      | `toISO(...)` | Mong đợi |
      |---|---|
      | `"05/07/2026"` | `"2026-07-05"` |
      | `"5-7-2026"` | `"2026-07-05"` |
      | `"05.07.2026"` | `"2026-07-05"` |
      | `"05/07/26"` | `"2026-07-05"` |
      | `"05/07/75"` | `"1975-07-05"` |
      | `"2026-07-05"` | `"2026-07-05"` |
      | `"2026.07.05"` | `"2026-07-05"` |
      | `"13/13/2026"` | `""` |
      | `46208` | `"2026-07-05"` |
    - Lệnh verify: `pnpm exec vitest run tests/mstAssignment.import-sheet.test.js`.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 7.1_

  - [ ] 4.3 Import Gán MST: đọc ô theo giá trị và bỏ MST sai
    - File: sửa `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js`; sửa `tests/useMSTAssignmentImportSaveWorkspace.test.jsx`.
    - Bước làm:
      1. Kiểm kê caller tĩnh của `useMSTAssignmentImportSaveWorkspace` (đã biết: `src/components/MSTAssignment.tsx`, test cùng tên). Chữ ký không đổi.
      2. `:146`: `activeXlsx.read(buffer, { type: "array", cellNF: true })`; trước `sheet_to_json` (`:148`) gọi `normalizeWorkbookCellText(sheet, activeXlsx)` (import từ `@/components/dataImporter/workbookCellText.js`).
      3. Export hàm thuần mới trong cùng file `splitRowsByMstValidity(jsonRows, { findCell, tidyMST })` trả `{ validRows, invalidMsts }`: dòng có ô MST rỗng bỏ qua không đếm; dòng có MST mà `!isValidMst(tidyMST(raw))` đưa giá trị gốc vào `invalidMsts`.
      4. Trong `onImportXLSX` gọi `splitRowsByMstValidity` trước `mapSheetRows`, truyền `validRows` vào `mapSheetRows`.
      5. Thông báo: nếu `invalidMsts.length > 0`, nối vào thông báo thành công (`:183`) chuỗi ` Bỏ qua ${n} dòng MST không hợp lệ (cần 10 hoặc 13 chữ số): ${invalidMsts.slice(0, 5).join(", ")}${n > 5 ? "…" : ""}.`; nếu không còn dòng hợp lệ, dùng thông báo `"Không thấy dữ liệu hợp lệ trong file."` có sẵn.
    - Không được: đổi `mergeImportedRows`, `onSave`, `hasValidDateRange`; sửa `MSTAssignment.tsx`.
    - Nghiệm thu: file ≤ 290 dòng; thông báo thành công cũ giữ nguyên khi không có MST sai (test cũ ở `:154` pass).
    - Test: thêm vào `tests/useMSTAssignmentImportSaveWorkspace.test.jsx` (mock `xlsx` có sẵn trả `sheet_to_json`):

      | Dòng `sheet_to_json` | Mong đợi |
      |---|---|
      | `[{ mst: "0101234567", ... }, { mst: "123", ... }]` | `alertFn` gọi với `"Đọc file thành công: 1 dòng. Bấm Lưu để ghi. Bỏ qua 1 dòng MST không hợp lệ (cần 10 hoặc 13 chữ số): 123."` |
      | `[{ mst: "123" }]` | `alertFn("Không thấy dữ liệu hợp lệ trong file.")` |

      Và test đơn vị `splitRowsByMstValidity` với `[{mst:""},{mst:"0101234567"},{mst:"01012345678"}]` → `validRows.length = 1`, `invalidMsts = ["01012345678"]`.
    - Lệnh verify: `pnpm exec vitest run tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/mstAssignment.import-sheet.test.js`.
    - Độ khó cho Haiku: trung bình — hook React có nhiều tham số; logic mới là hàm thuần nhưng phải nối đúng chỗ.
    - _Requirements: 7.2, 3.1_

  - [ ] 4.4 Import Đại lý HQ: bỏ MST sai
    - File: sửa `src/components/HQAgencyManager.tsx`; sửa `src/components/hq-agency-manager/hqAgencyManagerModel.js`; sửa `tests/hqAgencyManager.test.jsx`.
    - Bước làm:
      1. `hqAgencyManagerModel.js`: thêm `export { isValidMst } from "@/lib/mstValidation.js";`.
      2. `HQAgencyManager.tsx:36`: đổi dòng `  suggestCompanyByMST,` thành `  suggestCompanyByMST, isValidMst,` (không thêm dòng mới).
      3. `:711`: đổi `if (!mst) return null;` thành `if (!isValidMst(mst)) return null;`.
      4. Thông báo ở `:740`: đổi thành `` await alert(`Đã đọc ${mapped.length} dòng từ file.${json.length - mapped.length > 0 ? ` Bỏ qua ${json.length - mapped.length} dòng thiếu MST hoặc MST không đủ 10/13 chữ số.` : ""} Bấm Lưu để ghi vào hệ thống.`); `` trên cùng 1 dòng.
    - Không được: tăng số dòng ròng của `HQAgencyManager.tsx` (958 dòng, đã vượt 800); sửa `src/lib/hqAgencies.js`.
    - Nghiệm thu: số dòng `HQAgencyManager.tsx` không tăng; test cũ ở `tests/hqAgencyManager.test.jsx:89-115` pass (MST `"0201234567"` hợp lệ).
    - Test: thêm vào `tests/hqAgencyManager.test.jsx` 1 test: `sheet_to_json` trả `[{ MST: "0201234567", "Công ty": "Alpha", "Đại lý HQ": "AIR" }, { MST: "123", "Công ty": "Beta", "Đại lý HQ": "AIR" }]` → bảng chỉ có `Alpha`; thông báo chứa `"Bỏ qua 1 dòng"`.
    - Lệnh verify: `pnpm exec vitest run tests/hqAgencyManager.test.jsx tests/hqAgencyManagerModel.test.js`.
    - Độ khó cho Haiku: dễ — 3 dòng sửa tại chỗ; chú ý không tăng dòng.
    - _Requirements: 7.3_

  - [ ] 4.5 Export Gán MST ghi ngày dd/mm/yyyy
    - File: sửa `src/components/mst-assignment/model/exportDataset.js`; sửa `tests/mstAssignment.exportDataset.test.js`.
    - Bước làm:
      1. Import `formatDisplayDate` từ `../../../../packages/domain/src/format.js` (hoặc alias đang dùng trong `src/` cho hàm này; tìm bằng grep `formatDisplayDate` trong `src/components`).
      2. `:59-60`: `"Áp dụng từ ngày": formatDisplayDate(item?.effective_from || "")`, `"Đến hết ngày": formatDisplayDate(item?.effective_to || "")`.
    - Không được: đổi tên cột, thứ tự cột, cột khác.
    - Nghiệm thu: file export mở lại bằng import Gán MST vẫn đọc đúng ngày (toISO nhận dd/mm/yyyy).
    - Test: sửa kỳ vọng hiện có ở `tests/mstAssignment.exportDataset.test.js`: `effective_from: "2025-03-01"` → `"01/03/2025"`; `""` → `""`.
    - Lệnh verify: `pnpm exec vitest run tests/mstAssignment.exportDataset.test.js`.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 7.4_

  - [ ] 4.6 Checkpoint nhóm 4
    - Chạy: `pnpm exec vitest run tests/mstValidation.test.js tests/mstAssignment.import-sheet.test.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/hqAgencyManager.test.jsx tests/hqAgencyManagerModel.test.js tests/mstAssignment.exportDataset.test.js` và `pnpm lint`.
    - Test fail: xử lý như 1.4.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

- [ ] 5. Kiểm chứng toàn bộ và cập nhật sổ tay
  - [ ] 5.1 Kiểm chứng cuối
    - Chạy: `pnpm test`, `pnpm lint`, `pnpm run typecheck:server-v4`, `pnpm exec vitest run tests/server-v4 --environment node`.
    - Chạy lại probe của review để so trước/sau: `$env:TZ='Asia/Ho_Chi_Minh'; npx vitest run .tmp/review15/serverDedup --environment node` và `npx vitest run .tmp/review15/frontendDates --environment jsdom` (nếu `.tmp/review15` còn). Mong đợi: kịch bản (d) `rows=1`; (f) `cong_ty='Cty ECUS'`, `num_items=7`; ô ngày mặc định → `2026-07-05`; số tờ khai ô số → `105123456780`.
    - Báo `gitnexus_detect_changes()` nếu GitNexus chạy được; nếu offline, liệt kê file đã đổi bằng `rtk git status`.
    - Không commit/push nếu người dùng chưa yêu cầu.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 1.1, 2.1, 3.1, 4.1, 5.1, 6.1, 7.1_

  - [ ] 5.2 Cập nhật `task.md`, `docs/open-backlog.md`, bead
    - Cập nhật `Active Slice` + `Handoff` trong `task.md`; thêm bead prefix `cng` qua `pnpm bd:safe -- create` cho các mục hoãn ở Notes; đánh dấu bead của task đã xong; chạy `pnpm bd:check`.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 1.1_

## Notes

- Không commit/push nếu người dùng chưa yêu cầu. Không dùng `git stash`, worktree, junction. Không chạm Docker và `data/storage.sqlite`.
- Trước khi sửa một hàm: kiểm kê caller tĩnh (GitNexus `gitnexus_impact` nếu chạy được; nếu offline dùng công cụ grep của agent hoặc `Select-String`, vì `rtk grep`/`rtk ls` báo không tìm thấy `grep`/`ls` trên máy này). Danh sách caller "đã biết" trong task là kết quả lúc viết tài liệu, phải chạy lại. Impact HIGH/CRITICAL hoặc đổi chữ ký: present bảng caller + test, đợi người dùng duyệt (AGENTS.md, CQ-001).
- Mỗi module mới có test đi kèm; sửa code thì sửa test tương ứng.
- Giới hạn dòng: file mới ≤ 250 dòng. Không tăng dòng ròng ở file đã vượt 800: `src/lib/storeRuntime.js` (1770), `src/components/HQAgencyManager.tsx` (958). `server-v4/src/modules/declarations/declarationsImportService.ts` đang 749 dòng, sau 3.2 và 3.3 phải ≤ 800.
- Lệnh test frontend một file: `pnpm exec vitest run tests/<file>` (config `vite.config.js`, jsdom). Server: `pnpm exec vitest run tests/server-v4/<file> --environment node`. Test cần đọc file `.xlsx` trong jsdom phải truyền `Uint8Array` cho `xlsx.read(..., { type: "array" })`.
- Không dùng tùy chọn `cellDates` của `xlsx@0.18.5`: đã thử trên máy UTC+7, ô 2026-07-05 bị đọc thành `2026-07-04 23:59:30`.
- Dữ liệu đã trùng theo nhánh trong DB không được tự dọn; dùng công cụ trùng 11 số có sẵn (`useDataImporterDuplicateWorkflow.js`).
- Mục hoãn, cần bead ở 5.2: F-13 cảnh báo trùng trong cùng file; F-14 thông điệp lỗi ngày kèm giá trị gốc (frontend gửi thêm `raw_date`); F-15 `resolveIsExport` server so số 11 chữ số với `^30\d{10}$`; F-16 tách `preferMonthFirst` của file khỏi cấu hình ECUS; F-18 ghi chú vận hành `useUTC`; tối ưu `listDeclarationsBySoTk` bằng truy vấn theo `so_tk` thay vì đọc toàn bảng; QĐ-2 B (ECUS thắng); kiểm MST khi import tờ khai; sửa toàn bộ chuỗi mojibake trong `src/lib/importer.js`; tên file export dùng ngày UTC (`TeamManager.tsx:375`, `useDataImporterSelectionBulkActions.js:76`).
- Task cùng wave không sửa chung file.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "2.2", "2.3", "3.1", "3.4", "4.1", "4.2", "4.5"] },
    { "id": 1, "tasks": ["1.2", "3.2", "4.4"] },
    { "id": 2, "tasks": ["1.3", "2.4", "3.3", "4.3"] },
    { "id": 3, "tasks": ["1.4", "3.5", "4.6"] },
    { "id": 4, "tasks": ["3.6"] },
    { "id": 5, "tasks": ["5.1"] },
    { "id": 6, "tasks": ["5.2"] }
  ]
}
```
