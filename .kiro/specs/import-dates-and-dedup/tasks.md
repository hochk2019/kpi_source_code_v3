# Implementation Plan: Import Dates and Dedup (Ngày tờ khai và trùng tờ khai khi nhập)

## Overview

Kế hoạch sửa các phát hiện đã xác minh trong `review.md` (cùng thư mục), theo mục "Quyết định đã chốt" (task 16.5):

- QĐ-1 A: gộp lệch nhánh khi một bên nhánh rỗng và có đúng 1 ứng viên trùng 11 số.
- QĐ-2 A (đã chốt): nguồn nhập sau thắng; giá trị rỗng/0 không ghi đè giá trị đang có, trừ khi trường đang rỗng.
- QĐ-3 A: giữ tự đoán ngày theo cả file, ô ngày Excel đọc theo giá trị thật, cảnh báo khi hệ thống chọn tháng/ngày.
- QĐ-4 (thay đổi so với khuyến nghị): Gán MST và Đại lý HQ không bỏ dòng MST sai; chuẩn hóa (9 số → thêm 0 đầu, bỏ gạch MST chi nhánh), cảnh báo dòng nghi sai, hỏi "Vẫn lưu"/"Hủy" khi lưu; `9999999999998` hiển thị "Không có MST".
- QĐ-5 A mở rộng: Nguồn Excel tự chuẩn hóa số tờ khai (bỏ khoảng trắng, dấu chấm, dấu gạch) kèm cảnh báo `so_tk_normalized`; không chuẩn hóa được thì lỗi `invalid_so_tk`; không tự thêm số 0 đầu. Bước Kiểm tra tách "Cảnh báo" khỏi "Dòng lỗi"; cảnh báo không chặn nhập.

Mỗi sub-task viết cho model nhỏ làm một mình: 1–4 file, một mục tiêu, có bước làm, phạm vi cấm, tiêu chí nghiệm thu đo được và bảng test. Nhóm 1–2 và 4 là frontend, nhóm 3 là server, nhóm 5 là bước Kiểm tra của wizard (frontend), nhóm 6 kiểm chứng và cập nhật sổ tay.

## Tasks

- [x] 1. Đọc ô Excel theo giá trị (frontend, F-02, F-04, F-06)
  - [x] 1.1 Tạo helper chuẩn hóa chữ hiển thị của ô ngày và ô số nguyên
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

  - [x] 1.2 Gọi helper trong `parseDataImporterWorkbookSync`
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

  - [x] 1.3 Cảnh báo khi file được hiểu là tháng/ngày/năm
    - File: sửa `src/components/importWorkspace/importWizard/ExcelSourcePanel.tsx`; sửa `src/components/importWorkspace/importWorkspaceCopy.wizard.ts`; sửa `tests/importWizard.source.test.tsx`; sửa `tests/importWorkspace.copy.test.tsx`.
    - Bước làm:
      1. Trong `importWorkspaceCopy.wizard.ts`, khối `source.file` (cạnh `multipleDropped`, `:24`), thêm khóa `monthFirstWarning: 'Ngày trong file được hiểu theo dạng tháng/ngày/năm (có ngày như 07/15/2026). Kiểm tra lại cột ngày ở bước Kiểm tra.'`.
      2. Trong `tests/importWorkspace.copy.test.tsx`, thêm `'source.file.monthFirstWarning'` vào `EXPECTED_KEYS` ngay sau `'source.file.multipleDropped'` (test so khớp đủ và không thừa khóa).
      3. Trong `ExcelSourcePanel.tsx` import `useMemo` từ `react` và `detectDateOrder` từ `@/lib/importer.js`; tính `const monthFirst = useMemo(() => (file?.sheetRows?.length ? detectDateOrder(file.sheetRows) === 'mdy' : false), [file]);`.
      4. Trong khối thông tin file (`file && !parsing`, `:106-120`), ngay sau thẻ thông tin, render khi `monthFirst`: `<p role="status" className="text-sm text-ds-warning-text">{copy.monthFirstWarning}</p>`. Nếu token `text-ds-warning-text` không có, dùng class cảnh báo có sẵn trong cùng thư mục (tìm `text-ds-warning`).
    - Không được: sửa `excelImportParsing.ts`, `importer.js`, reducer hoặc máy trạng thái wizard; thêm prop mới cho `ExcelSourcePanel`; dùng từ cấm của copy deck (`Import`, `Upsert`, `Ghi đè`, `Preview`, `Sync`).
    - Nghiệm thu: `ExcelSourcePanel.tsx` tăng ≤ 10 dòng; test a11y của khu vực nhập liệu không đổi kết quả; `tests/importWorkspace.copy.test.tsx` pass.
    - Test: `tests/importWizard.source.test.tsx`, khối `describe('ExcelSourcePanel')`, thêm 2 test với `file = { fileName: 'a.xlsx', fileSize: 10, sheetName: 'S', sheetRows, rows: [] }`:

      | `sheetRows` (cột `Ngày đăng ký`) | Mong đợi |
      |---|---|
      | `['07/15/2026', '07/05/2026']` | hiện chuỗi `monthFirstWarning` |
      | `['15/07/2026', '05/07/2026']` | không hiện |
    - Lệnh verify: `pnpm exec vitest run tests/importWizard.source.test.tsx tests/importWorkspace.a11y.test.tsx tests/importWorkspace.copy.test.tsx`.
    - Độ khó cho Haiku: trung bình — component React, cần tìm đúng class token và cấu trúc test có sẵn.
    - _Requirements: 3.5_

  - [x] 1.4 Checkpoint nhóm 1
    - Chạy: `pnpm exec vitest run tests/workbookCellText.test.js tests/dataImporterWorkbookParser.test.js tests/importWizard.source.test.tsx tests/importWorkspace.excelParsing.test.tsx tests/importWizard.effects.test.tsx tests/importWizard.flow.test.tsx tests/dataImporter.test.js`.
    - Test fail: theo AGENTS.md xác định pre-existing hay regression. Không dùng `git stash`/worktree trong spec này; so với danh sách fail pre-existing ở `.kiro/specs/import-area-redesign/tasks.md` (Notes) hoặc hỏi người dùng. Pre-existing thì tạo bead, không sửa.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 3.1, 3.5_

- [x] 2. Map dòng Excel tờ khai và file mẫu (frontend, F-07, F-08, F-12)
  - [x] 2.1 Đọc cột "Nhân viên", "Tổ đội" bằng `pick`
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

  - [x] 2.2 Sửa regex phân loại tờ khai xuất/nhập theo số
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

  - [x] 2.3 Sửa file mẫu nhập tờ khai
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

  - [x] 2.4 Checkpoint nhóm 2
    - Chạy: `pnpm exec vitest run tests/dataImporter.test.js tests/hqIntegration.test.js tests/store.test.js tests/reportingLegacySupport.test.js tests/importWorkspace.excelParsing.test.tsx` và `pnpm lint`.
    - Test fail: xử lý như 1.4.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 5.1, 5.2, 6.1_

- [x] 3. Server: kiểm chặt dữ liệu import và gộp tờ khai (F-01, F-03, F-04, F-11)
  - [x] 3.1 Tạo module chuẩn hóa ngày và kiểm số tờ khai cho import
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
      2. Export hàm kiểm và chuẩn hóa số tờ khai Nguồn Excel (QĐ-5 đã chốt). Không tự thêm số 0 đầu: số tờ khai thật bắt đầu `10`/`30` (`packages/domain/src/reportingLegacySupport.js:133-141`), nên 10 chữ số trở xuống là lỗi. Mẫu:
         ```ts
         const SO_TK_ALLOWED_RE = /^[\d\s.-]+$/;
         const MESSAGE_RAW_LIMIT = 40;
         export type ImportDeclarationNumberCheck =
           | { ok: true; value: string; normalized: boolean }
           | { ok: false };
         export function checkImportDeclarationNumber(raw: unknown): ImportDeclarationNumberCheck {
           const text = String(raw ?? '').trim();
           if (!text || !SO_TK_ALLOWED_RE.test(text)) return { ok: false };
           const digits = text.replace(/\D/g, '');
           if (digits.length !== 11 && digits.length !== 12) return { ok: false };
           return { ok: true, value: digits, normalized: digits !== text };
         }
         const clip = (raw: string): string =>
           raw.length > MESSAGE_RAW_LIMIT ? `${raw.slice(0, MESSAGE_RAW_LIMIT)}…` : raw;
         export function formatInvalidSoTkMessage(raw: string): string {
           return `Số tờ khai "${clip(raw)}" không hợp lệ (cần 11 hoặc 12 chữ số, không có chữ hoặc dạng số mũ).`;
         }
         export function formatSoTkNormalizedMessage(raw: string, value: string): string {
           return `Số tờ khai "${clip(raw)}" đã được chuyển thành ${value}.`;
         }
         ```
    - Không được: sửa `server-v4/src/legacy/legacy-normalizers.ts` (hàm này còn dùng để đọc dữ liệu đã lưu và quy tắc KPI: `DeclarationsRepository.ts:169`, `:428`, `KpiRulesRepository.ts:99`, `kpiRulesService.ts:338`, `MstAssignmentsRepository.ts:118`); tự thêm số 0 đầu; kiểm tiền tố `10`/`30` (fixture test dùng `000000123452`).
    - Nghiệm thu: file ≤ 90 dòng; `pnpm run typecheck:server-v4` exit 0; `pnpm run lint:server-v4` không báo lỗi mới.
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
      | `checkImportDeclarationNumber('105123456780')` | `{ ok: true, value: '105123456780', normalized: false }` |
      | `checkImportDeclarationNumber('10512345678')` | `{ ok: true, value: '10512345678', normalized: false }` |
      | `checkImportDeclarationNumber(' 105123456780 ')` | `{ ok: true, value: '105123456780', normalized: false }` |
      | `checkImportDeclarationNumber(105123456780)` | `{ ok: true, value: '105123456780', normalized: false }` |
      | `checkImportDeclarationNumber('105 123 456 780')` | `{ ok: true, value: '105123456780', normalized: true }` |
      | `checkImportDeclarationNumber('105.123.456.780')` | `{ ok: true, value: '105123456780', normalized: true }` |
      | `checkImportDeclarationNumber('105-123456-780')` | `{ ok: true, value: '105123456780', normalized: true }` |
      | `checkImportDeclarationNumber('1.05123E+11')` | `{ ok: false }` (số mũ đã mất chữ số) |
      | `checkImportDeclarationNumber('3051234567')` | `{ ok: false }` (10 chữ số, không tự thêm 0) |
      | `checkImportDeclarationNumber('1051234567801')` | `{ ok: false }` (13 chữ số) |
      | `checkImportDeclarationNumber('TK105123456780')` | `{ ok: false }` (có chữ) |
      | `checkImportDeclarationNumber('')`, `checkImportDeclarationNumber(null)` | `{ ok: false }` |
      | `formatInvalidSoTkMessage('1.05123E+11')` | `'Số tờ khai "1.05123E+11" không hợp lệ (cần 11 hoặc 12 chữ số, không có chữ hoặc dạng số mũ).'` |
      | `formatSoTkNormalizedMessage('105 123 456 780', '105123456780')` | `'Số tờ khai "105 123 456 780" đã được chuyển thành 105123456780.'` |
      | `formatInvalidSoTkMessage('x'.repeat(50))` | chứa `'x'.repeat(40) + '…'`, không chứa `'x'.repeat(41)` |
    - Lệnh verify: `$env:TZ='Asia/Ho_Chi_Minh'; pnpm exec vitest run tests/server-v4/declarationsImportFieldParsing.test.ts --environment node` rồi chạy lại với `$env:TZ='UTC'`; cả 2 lần pass.
    - Độ khó cho Haiku: dễ — hàm thuần, có code mẫu và bảng case.
    - _Requirements: 4.1, 4.2, 4.4, 4.5, 4.6_

  - [x] 3.2 Dùng module mới trong pipeline; chuẩn hóa số tờ khai và thêm issue `invalid_so_tk` cho Nguồn Excel
    - File: sửa `server-v4/src/modules/declarations/declarationsImportService.ts`, `server-v4/src/modules/declarations/declarationsImportPlan.ts`, `server-v4/src/modules/declarations/declarationsFileImportService.ts`. Kèm sửa kiểu 1 dòng ở `src/components/importWorkspace/importWorkspaceTypes.ts:35` và test `tests/server-v4/declarationsImportPlan.test.ts`.
    - Bước làm:
      1. Kiểm kê caller tĩnh (GitNexus có thể offline) của `mapImportedDeclaration`, `describeInvalidImportRow`, `buildDeclarationImportPlan`, `buildImportPlan`, `ImportPayload`, `ImportPlanIssueCode`. Đã biết: `declarationsImportPlan.ts:115,118,251`; `declarationsImportService.ts:245`; `declarationsFileImportService.ts:90,136`; test `tests/server-v4/declarationsImportPlan.test.ts`, `declarationsImportUpdates.test.ts`, `declarationsFilePreviewRoute.test.js`, `declarationsFileImportRoute.test.js`. Đây là thay đổi chữ ký (thêm option tùy chọn): present bảng caller + test trước khi sửa (AGENTS.md); mọi caller cũ vẫn hợp lệ vì option tùy chọn.
      2. `declarationsImportService.ts`: `ImportPayload` (`:48-58`) thêm `strictDeclarationNumber?: boolean`. `mapImportedDeclaration(input, options?: { preferMonthFirst?: boolean; strictDeclarationNumber?: boolean })`: thay `toIsoDate` ở `:265` bằng `toImportIsoDate`; thay dòng `:262` bằng:
         ```ts
         const soTkInput = normalizeStr(getField('so_tk'));
         const soTkCheck = options?.strictDeclarationNumber && soTkInput ? checkImportDeclarationNumber(soTkInput) : null;
         if (soTkCheck && !soTkCheck.ok) return null;
         const soTkRaw = soTkCheck && soTkCheck.ok ? soTkCheck.value : soTkInput;
         ```
         (Nguồn Excel: `so_tk_full`, `declaration_no_raw`, `so_tk_suffix` lấy từ chuỗi chữ số đã chuẩn hóa; Nguồn ECUS giữ nguyên.)
      3. `declarationsImportPlan.ts`: `ImportPlanIssueCode` (`:23`) thêm `'invalid_so_tk'`; `ISSUE_MESSAGES` thêm `invalid_so_tk: 'Số tờ khai không hợp lệ (cần 11 hoặc 12 chữ số).'` (dự phòng); `describeInvalidImportRow` nhận cùng option và đổi thứ tự kiểm:
         ```ts
         const soTkInput = normalizeStr(getField('so_tk'));
         if (options?.strictDeclarationNumber && soTkInput && !checkImportDeclarationNumber(soTkInput).ok) return 'invalid_so_tk';
         if (!normalizeDeclarationNumber(soTkInput)) return 'missing_so_tk';
         ```
         đổi `toIsoDate` ở `:73` thành `toImportIsoDate`. Thêm hàm nội bộ `readRawSoTk(rawRow: unknown): string` (trả `''` nếu không phải object, ngược lại `normalizeStr(createFieldReader(rawRow)('so_tk'))`). Trong `buildDeclarationImportPlan` tạo `const mapOptions = { preferMonthFirst, strictDeclarationNumber: payload.strictDeclarationNumber === true };` và truyền vào `extractKeysFromRawRows`, `mapImportedDeclaration`, `describeInvalidImportRow`; thông điệp issue: `code === 'invalid_so_tk' ? formatInvalidSoTkMessage(readRawSoTk(rawRow)) : ISSUE_MESSAGES[code]`. Bỏ import `toIsoDate` nếu không còn dùng.
      4. `declarationsFileImportService.ts:90` và `:136`: đổi `buildImportPlan({ rawRows: rows })` thành `buildImportPlan({ rawRows: rows, strictDeclarationNumber: true })`.
      5. `src/components/importWorkspace/importWorkspaceTypes.ts:35`: thêm `'invalid_so_tk'` vào union `code`.
    - Không được: áp `strictDeclarationNumber` cho ECUS (`commitEcusImport`, `previewEcusImport`); đổi `normalizeDeclarationNumber`; thêm `severity`, `so_tk_normalized` hoặc `warnings` (task 3.6); để `declarationsImportService.ts` vượt 800 dòng (hiện 749).
    - Nghiệm thu: `pnpm run typecheck:server-v4` exit 0; `pnpm run typecheck:frontend` không thêm lỗi mới so với trước khi sửa (chạy trước để lấy baseline).
    - Test: thêm vào `tests/server-v4/declarationsImportPlan.test.ts` (dùng `makeDeps()` và `goodRow` có sẵn, `goodRow` có `nhanh: '1'`):

      | Payload | Mong đợi |
      |---|---|
      | `{ rawRows: [goodRow('1.05123E+11')], strictDeclarationNumber: true }` | `invalid = 1`, `issues[0].code = 'invalid_so_tk'`, `issues[0].message = 'Số tờ khai "1.05123E+11" không hợp lệ (cần 11 hoặc 12 chữ số, không có chữ hoặc dạng số mũ).'` |
      | `{ rawRows: [goodRow('3051234567')], strictDeclarationNumber: true }` | `issues[0].code = 'invalid_so_tk'` |
      | `{ rawRows: [goodRow('TK105123456780')], strictDeclarationNumber: true }` | `issues[0].code = 'invalid_so_tk'` |
      | `{ rawRows: [goodRow('abc')], strictDeclarationNumber: true }` | `issues[0].code = 'invalid_so_tk'` (không phải `missing_so_tk`) |
      | `{ rawRows: [goodRow('105 123 456 780')], strictDeclarationNumber: true }` | `imported = 1`, `previewRows[0].so_tk_full = '105123456780'`, `previewRows[0].key = '10512345678_1'` |
      | `{ rawRows: [goodRow('3051234567')] }` | `imported = 1` (ECUS giữ hành vi cũ) |
      | `{ rawRows: [goodRow('105123456780', { date: '31/02/2026' })] }` | `issues[0].code = 'invalid_date'` |
      | `{ rawRows: [goodRow('105123456780', { date: 45843 })] }` | `issues[0].code = 'invalid_date'` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/declarationsImportPlan.test.ts tests/server-v4/declarationsFileImportRoute.test.js tests/server-v4/declarationsFilePreviewRoute.test.js tests/server-v4/declarationsImportUpdates.test.ts --environment node` (2 file đầu và file preview có property test fast-check, chạy lâu hơn).
    - Độ khó cho Haiku: trung bình — 3 file server cùng một mục tiêu, có thêm option vào chữ ký; cần kiểm kê caller cẩn thận.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

  - [x] 3.3 Giá trị rỗng/0 không ghi đè khi gộp (QĐ-2 A, đã chốt)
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
    - Không được: đổi nhánh `existing.reviewed` (`:355-362`), `promoteSuffixFields`, `fillIfBlank`, `fillNumericIfPresent`; đổi field ngoài 2 tập trên (nhóm C/O và mã giấy phép để follow-up, xem Notes); vượt 800 dòng.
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
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 3.4 Thêm `listDeclarationsBySoTk` cho repository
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

  - [x] 3.5 Gộp tờ khai lệch nhánh trong `buildDeclarationImportPlan` (QĐ-1 A)
    - File: tạo mới `server-v4/src/modules/declarations/declarationsImportBranchAlias.ts`; sửa `server-v4/src/modules/declarations/declarationsImportPlan.ts`; tạo mới `tests/server-v4/declarationsImportBranchAlias.test.ts`.
    - Bước làm:
      1. Tạo hàm thuần `findBranchAliasCandidate(mapped: { key: string; so_tk: string; nhanh: string }, rows: Iterable<{ key: string; so_tk?: unknown; nhanh?: unknown }>)`: lọc các `row` có `String(row.so_tk) === mapped.so_tk`, `row.key !== mapped.key`, và (`String(row.nhanh ?? '') === ''` hoặc `mapped.nhanh === ''`); trả `row` nếu đúng 1 phần tử, ngược lại `null`.
      2. Tạo hàm `rebindToCandidate(mapped, candidate)` trả bản sao `mapped` với `key`, `id`, `declaration_id`, `nhanh`, `branch`, `branch_code` lấy từ `candidate`.
      3. `declarationsImportPlan.ts`: `DeclarationImportPlanDeps.repository` thêm `Partial<Pick<DeclarationsRepository, 'listDeclarationsBySoTk'>>` (tùy chọn để fake cũ trong test vẫn hợp lệ). Sau khi nạp `existingRows` (`:101-104`), nếu `listDeclarationsBySoTk` có: gọi với danh sách `so_tk` duy nhất của các hàng map được, thêm bản ghi chưa có vào `workingByKey`.
      4. Ở `:127`, khi `workingByKey.get(mapped.key)` rỗng: `const alias = findBranchAliasCandidate(mapped, workingByKey.values());` nếu có thì `mapped = rebindToCandidate(mapped, alias)` (đổi `const mapped` thành `let`) rồi đi tiếp nhánh gộp như hàng cùng khóa. Đặt sau đoạn ghi cảnh báo `so_tk_normalized` của task 3.6 (cảnh báo dùng `so_tk_full`, không phụ thuộc khóa).
      5. `server-v4/src/modules/declarations/declarationsImportService.ts:245` (`buildImportPlan`) không cần đổi vì truyền cả `this.repository`.
    - Không được: đổi định dạng khóa `${so_tk}_${nhanh}`; gộp khi cả 2 nhánh khác rỗng; đổi `mergeDeclarationRows`; sửa store; đổi cách đếm `invalid`/`warnings` của task 3.2, 3.6.
    - Nghiệm thu: `declarationsImportPlan.ts` ≤ 320 dòng; module mới ≤ 60 dòng; `pnpm run typecheck:server-v4` exit 0; toàn bộ `tests/server-v4` pass (xem 3.7).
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

  - [x] 3.6 Server: mức `severity` cho issue, cảnh báo `so_tk_normalized` và `summary.warnings`
    - File: sửa `server-v4/src/modules/declarations/declarationsImportPlan.ts`, `server-v4/src/modules/declarations/declarationsImportPreviewPayload.ts`, `src/components/importWorkspace/importWorkspaceTypes.ts`. Test: `tests/server-v4/declarationsImportPlan.test.ts`, `tests/server-v4/declarationsImportPreviewPayload.test.js`, `tests/server-v4/declarationsFilePreviewRoute.test.js`.
    - Bước làm:
      1. Kiểm kê caller tĩnh của `ImportPlanIssue`, `ImportPlan`, `ImportPreviewSummary` (server) và `ImportPreviewIssue`, `ImportPreviewSummary` (frontend). Đã biết: `declarationsImportPreviewPayload.ts:2,28`, `declarationsImportService.ts:13,73`; frontend `ImportIssuesList.tsx`, `ImportPreviewSummary.tsx`, `importWorkspaceFormat.ts` (`buildIssuesCsv`), fixture `tests/importWizard.*.test.tsx`, `tests/importWorkspace.a11y.test.tsx`, `tests/playwright/fixtures.js`. Đổi kiểu dữ liệu trả về: present bảng caller + test trước khi sửa (AGENTS.md).
      2. `declarationsImportPlan.ts`:
         ```ts
         export type ImportPlanIssueCode = 'missing_so_tk' | 'invalid_date' | 'invalid_row' | 'invalid_so_tk' | 'so_tk_normalized';
         export type ImportPlanIssueSeverity = 'error' | 'warning';
         export type ImportPlanIssue = { rowNumber: number | null; code: ImportPlanIssueCode; severity: ImportPlanIssueSeverity; message: string };
         ```
         `ImportPlan` thêm `warnings: number` (số dòng có cảnh báo). `ISSUE_MESSAGES` thêm `so_tk_normalized: 'Số tờ khai đã được chuẩn hóa.'` (dự phòng). Mọi `issues.push` của dòng lỗi thêm `severity: 'error'`. Ngay sau check `shouldSkipByTaxCode` (trước `workingByKey.get`), thêm:
         ```ts
         if (mapOptions.strictDeclarationNumber) {
           const rawSoTk = readRawSoTk(rawRow);
           const fullSoTk = String(mapped.so_tk_full ?? '');
           if (rawSoTk && rawSoTk !== fullSoTk) {
             warnings += 1;
             issues.push({ rowNumber: resolveRowNumber(rawRow, index), code: 'so_tk_normalized', severity: 'warning', message: formatSoTkNormalizedMessage(rawSoTk, fullSoTk) });
           }
         }
         ```
         Trả `warnings` trong kết quả. `skipped` giữ công thức cũ (`invalid + filteredByTaxCode + unchanged`).
      3. `declarationsImportPreviewPayload.ts`: `ImportPreviewSummary` thêm `warnings: number`; `summary.warnings = plan.warnings ?? 0`; xếp lỗi trước cảnh báo (sort ổn định) rồi mới cắt:
         ```ts
         const orderedIssues = [...plan.issues].sort((a, b) => Number(a.severity === 'warning') - Number(b.severity === 'warning'));
         // issues: orderedIssues.slice(0, PREVIEW_ISSUES_LIMIT), issuesTruncated: orderedIssues.length > PREVIEW_ISSUES_LIMIT
         ```
      4. `src/components/importWorkspace/importWorkspaceTypes.ts`: `ImportPreviewIssue.code` thêm `'so_tk_normalized'`; thêm `severity?: 'error' | 'warning'` (tùy chọn để fixture cũ hợp lệ; thiếu = lỗi); `ImportPreviewSummary` thêm `warnings?: number`.
      5. `tests/server-v4/declarationsFilePreviewRoute.test.js`: trong property test (khoảng `:178`) đổi `expect(issues.length).toBe(summary.invalid);` thành `expect(issues.filter((issue) => issue.severity === 'error').length).toBe(summary.invalid);`.
    - Không được: áp cảnh báo cho Nguồn ECUS; cộng `warnings` vào `received`/`skipped`; đổi `PREVIEW_ISSUES_LIMIT`; sửa UI (nhóm 5).
    - Nghiệm thu: `pnpm run typecheck:server-v4` exit 0; `pnpm run typecheck:frontend` không thêm lỗi mới; `declarationsImportPlan.ts` ≤ 300 dòng sau task này.
    - Test: `tests/server-v4/declarationsImportPlan.test.ts` (sửa test cũ ở `:35` và thêm case):

      | Payload | Mong đợi |
      |---|---|
      | `{ rawRows: [{ date: '2026-05-08', nhanh: '1' }] }` (test cũ) | `issues` toEqual `[{ rowNumber: 1, code: 'missing_so_tk', severity: 'error', message: 'Thiếu số tờ khai.' }]`, `warnings = 0` |
      | `{ rawRows: [goodRow('105 123 456 780')], strictDeclarationNumber: true }` | `imported = 1`, `invalid = 0`, `warnings = 1`, `issues` toEqual `[{ rowNumber: 1, code: 'so_tk_normalized', severity: 'warning', message: 'Số tờ khai "105 123 456 780" đã được chuyển thành 105123456780.' }]` |
      | `{ rawRows: [goodRow('105.123.456.780')], strictDeclarationNumber: true }` | `warnings = 1`, `previewRows[0].so_tk_full = '105123456780'` |
      | `{ rawRows: [goodRow('105123456780')], strictDeclarationNumber: true }` | `warnings = 0`, `issues = []` |
      | `{ rawRows: [goodRow('105 123 456 780')] }` (ECUS) | `warnings = 0`, `issues = []` |
      | `{ rawRows: [goodRow('105 123 456 780'), goodRow('1.05123E+11')], strictDeclarationNumber: true }` | `invalid = 1`, `warnings = 1`, `issues.map((i) => i.severity)` = `['warning', 'error']` (plan giữ thứ tự dòng) |

      `tests/server-v4/declarationsImportPreviewPayload.test.js`:

      | Plan | Mong đợi |
      |---|---|
      | test cũ ở `:52` (`makePlan` không có `warnings`) | `summary` toEqual thêm `warnings: 0` |
      | `makePlan([], { invalid: 1, warnings: 1, issues: [{ rowNumber: 2, code: 'so_tk_normalized', severity: 'warning', message: 'w' }, { rowNumber: 3, code: 'invalid_so_tk', severity: 'error', message: 'e' }] })` | `payload.issues.map((i) => i.rowNumber)` = `[3, 2]`, `summary.warnings = 1` |
      | 1001 cảnh báo rồi 1 lỗi | `issues.length = 1000`, `issues[0].severity = 'error'`, `issuesTruncated = true` |
    - Lệnh verify: `pnpm exec vitest run tests/server-v4/declarationsImportPlan.test.ts tests/server-v4/declarationsImportPreviewPayload.test.js tests/server-v4/declarationsFilePreviewRoute.test.js tests/server-v4/declarationsFileImportRoute.test.js tests/server-v4/declarationsEcusPreviewContract.test.js --environment node`, `pnpm run typecheck:server-v4`, `pnpm run typecheck:frontend`.
    - Độ khó cho Haiku: trung bình — 3 file nhỏ, logic ít dòng, nhưng phải giữ đúng bất biến đếm (`received`, `invalid`) và thứ tự issue.
    - _Requirements: 4.5, 4.7, 9.1, 9.2, 9.3_

  - [x] 3.7 Checkpoint server
    - Chạy: `pnpm run typecheck:server-v4`, `pnpm run build:server-v4`, `pnpm exec vitest run tests/server-v4 --environment node`.
    - Test fail: xử lý như 1.4. Đặc biệt kiểm test có hàng cùng 11 số khác nhánh (ví dụ `tests/server-v4/postgresDeclarationsRoute.test.js`), vì 3.5 đổi hành vi khi một bên nhánh rỗng; và test so `issues` bằng `toEqual` (3.6 thêm `severity`). Nếu test kiểm hành vi cũ thì báo người dùng trước khi sửa assertion.
    - Không khởi động server, không chạm Docker, không chạm `data/storage.sqlite`.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 1.1, 2.1, 4.1, 4.5, 9.1_

- [x] 4. Gán MST và Đại lý HQ: phân loại MST, cảnh báo, không bỏ dòng (F-09, F-10, F-17, QĐ-4)
  - [x] 4.1 Tạo `classifyMst` và helper cảnh báo MST
    - File: tạo mới `src/lib/mstValidation.js`; tạo mới `tests/mstValidation.test.js`.
    - Bước làm:
      1. Viết module theo mẫu (thay cho `isValidMst` của bản kế hoạch trước; không tạo `isValidMst`):
         ```js
         export const NO_TAX_CODE_MST = "9999999999998";
         export const NO_TAX_CODE_LABEL = "Không có MST";
         export const MST_SAVE_CONFIRM = { title: "MST nghi sai định dạng", confirmLabel: "Vẫn lưu" };
         const LIST_LIMIT = 10;
         const result = (normalized, kind, leadingZeroLost = false) => ({ normalized, kind, leadingZeroLost });

         /**
          * Phân loại MST (QĐ-4): bỏ khoảng trắng, dấu chấm, dấu gạch rồi xét số chữ số.
          * 9 chữ số = ô số Excel làm mất số 0 đầu → thêm 0, leadingZeroLost = true.
          * MST chi nhánh 13 số là MST riêng, không rút về 10 số.
          * @returns {{ normalized: string, kind: 'empty'|'mst10'|'branch13'|'no_tax_code'|'invalid', leadingZeroLost: boolean }}
          */
         export function classifyMst(raw) {
           const text = String(raw ?? "").trim();
           const digits = text.replace(/\D/g, "");
           if (!digits) return result("", "empty");
           if (!/^[\d\s.-]+$/.test(text)) return result(digits, "invalid");
           if (digits === NO_TAX_CODE_MST) return result(digits, "no_tax_code");
           if (digits.length === 10) return result(digits, "mst10");
           if (digits.length === 13) return result(digits, "branch13");
           if (digits.length === 9) return result(`0${digits}`, "mst10", true);
           return result(digits, "invalid");
         }

         export function getMstDisplayLabel(mst) {
           return classifyMst(mst).kind === "no_tax_code" ? NO_TAX_CODE_LABEL : "";
         }

         /** entries: [{ where: "Dòng 3", raw }] → các mục MST nghi sai (invalid hoặc 9 chữ số). */
         export function collectMstWarnings(entries) {
           const warnings = [];
           for (const entry of entries || []) {
             const raw = String(entry?.raw ?? "").trim();
             const info = classifyMst(raw);
             if (info.kind === "invalid" || info.leadingZeroLost) warnings.push({ where: entry.where, raw, ...info });
           }
           return warnings;
         }

         function joinLimited(items, limit) {
           const shown = items.slice(0, limit);
           const rest = items.length - shown.length;
           return `${shown.join("; ")}${rest > 0 ? `; và ${rest} dòng khác` : ""}`;
         }

         export function formatMstImportWarnings(warnings, limit = LIST_LIMIT) {
           return joinLimited(
             warnings.map((w) => (w.leadingZeroLost
               ? `${w.where}: ${w.raw} → ${w.normalized} (đã thêm số 0 đầu)`
               : `${w.where}: ${w.raw} (nghi sai định dạng)`)),
             limit,
           );
         }

         /** Trả "" nếu không có MST nghi sai; ngược lại trả nội dung hộp xác nhận "Vẫn lưu"/"Hủy". */
         export function buildMstSaveConfirmMessage(entries, limit = LIST_LIMIT) {
           const suspect = collectMstWarnings(entries);
           if (!suspect.length) return "";
           const list = joinLimited(suspect.map((w) => `${w.where}: ${w.raw}`), limit);
           return `Có ${suspect.length} MST nghi sai định dạng: ${list}. MST hợp lệ gồm 10 chữ số, 13 chữ số (MST chi nhánh) hoặc ${NO_TAX_CODE_MST} (không có MST). Chọn "Vẫn lưu" để lưu như đang hiển thị hoặc "Hủy" để sửa lại.`;
         }
         ```
    - Không được: sửa `mstListCodec.ts` (task 4.9), `normalizeMST`, `tidyMST`; chặn hoặc bỏ dòng dựa trên `kind`.
    - Nghiệm thu: file ≤ 100 dòng; mọi hàm không ném lỗi với `null`/`undefined`.
    - Test: `tests/mstValidation.test.js`. `classifyMst`:

      | Đầu vào | `normalized` | `kind` | `leadingZeroLost` |
      |---|---|---|---|
      | `"2400817632"` | `"2400817632"` | `mst10` | `false` |
      | `"0700798384"` | `"0700798384"` | `mst10` | `false` |
      | `"700798384"` (9 số, ô số mất 0 đầu) | `"0700798384"` | `mst10` | `true` |
      | `700798384` (kiểu number) | `"0700798384"` | `mst10` | `true` |
      | `" 0105 817 335 "` | `"0105817335"` | `mst10` | `false` |
      | `"0105817335001"` | `"0105817335001"` | `branch13` | `false` |
      | `"0105817335-001"` | `"0105817335001"` | `branch13` | `false` |
      | `"9999999999998"` | `"9999999999998"` | `no_tax_code` | `false` |
      | `"9999999999-998"` | `"9999999999998"` | `no_tax_code` | `false` |
      | `"01012345678"` (11 số) | `"01012345678"` | `invalid` | `false` |
      | `"105817335001"` (12 số) | `"105817335001"` | `invalid` | `false` |
      | `"12345678"` (8 số) | `"12345678"` | `invalid` | `false` |
      | `"01012345AB"` (có chữ) | `"01012345"` | `invalid` | `false` |
      | `"MST 0101234567"` (có chữ) | `"0101234567"` | `invalid` | `false` |
      | `""`, `null`, `undefined`, `"abc"`, `"-"` | `""` | `empty` | `false` |

      Các hàm khác:

      | Gọi | Mong đợi |
      |---|---|
      | `getMstDisplayLabel("9999999999998")` | `"Không có MST"` |
      | `getMstDisplayLabel("0101234567")`, `getMstDisplayLabel("")` | `""` |
      | `collectMstWarnings([{ where: "Dòng 2", raw: "0101234567" }, { where: "Dòng 3", raw: "700798384" }, { where: "Dòng 4", raw: "123" }, { where: "Dòng 5", raw: "" }])` | 2 mục: `Dòng 3` (`leadingZeroLost: true`, `normalized: "0700798384"`), `Dòng 4` (`kind: "invalid"`) |
      | `formatMstImportWarnings(<2 mục trên>)` | `"Dòng 3: 700798384 → 0700798384 (đã thêm số 0 đầu); Dòng 4: 123 (nghi sai định dạng)"` |
      | `formatMstImportWarnings(<12 mục invalid>)` | kết thúc bằng `"; và 2 dòng khác"` |
      | `buildMstSaveConfirmMessage([{ where: "Cty A", raw: "0101234567" }])` | `""` |
      | `buildMstSaveConfirmMessage([{ where: "Cty B", raw: "123" }])` | bắt đầu bằng `"Có 1 MST nghi sai định dạng: Cty B: 123."`, chứa `"\"Vẫn lưu\""` |
    - Lệnh verify: `pnpm exec vitest run tests/mstValidation.test.js`.
    - Độ khó cho Haiku: dễ — hàm thuần, có code mẫu và bảng case đầy đủ.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.9_

  - [x] 4.2 Mở rộng `toISO` của Gán MST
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

  - [x] 4.3 Import Gán MST: đọc ô theo giá trị, chuẩn hóa MST và cảnh báo (không bỏ dòng)
    - File: sửa `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js`; sửa `tests/useMSTAssignmentImportSaveWorkspace.test.jsx`.
    - Bước làm:
      1. Kiểm kê caller tĩnh của `useMSTAssignmentImportSaveWorkspace` (đã biết: `src/components/MSTAssignment.tsx:252`, test cùng tên). Chữ ký không đổi.
      2. Import `normalizeWorkbookCellText` từ `@/components/dataImporter/workbookCellText.js` và `classifyMst`, `collectMstWarnings`, `formatMstImportWarnings` từ `@/lib/mstValidation.js`.
      3. `onImportXLSX`: `activeXlsx.read(buffer, { type: "array", cellNF: true })`; ngay sau dòng lấy `sheet` gọi `normalizeWorkbookCellText(sheet, activeXlsx);` (ô số 13 chữ số không còn thành `1.05817E+12`).
      4. `mapSheetRows`: thay `const mst = tidyMST(findCell(row, "mst"));` bằng `const mst = classifyMst(findCell(row, "mst")).normalized;` (giữ `if (!mst) return null;`); bỏ `tidyMST` khỏi tham số destructure của `mapSheetRows` và khỏi object truyền vào ở `onImportXLSX` (không bỏ `helpers.tidyMST` ở nơi khác).
      5. Export hàm thuần mới trong cùng file:
         ```js
         /** Cảnh báo MST theo dòng file (QĐ-4): không bỏ dòng, chỉ báo. Số dòng = __rowNum__ + 1 của SheetJS, nếu thiếu thì index + 2 (dòng 1 là header). */
         export function collectSheetMstWarnings(jsonRows, findCell) {
           return collectMstWarnings(
             (jsonRows || []).map((row, index) => ({
               where: `Dòng ${Number.isInteger(row?.__rowNum__) ? row.__rowNum__ + 1 : index + 2}`,
               raw: findCell(row, "mst"),
             }))
           );
         }
         ```
      6. Trong `onImportXLSX`, sau `sheet_to_json` gọi `const mstWarnings = collectSheetMstWarnings(jsonRows, helpers.findCell);`. Thông báo thành công (`:183`) đổi thành `` alertFn(`Đọc file thành công: ${sanitizedRows.length} dòng. Bấm Lưu để ghi.${mstWarnings.length ? ` Cảnh báo MST (${mstWarnings.length} dòng, vẫn giữ trong bảng): ${formatMstImportWarnings(mstWarnings)}.` : ""}`); ``.
    - Không được: bỏ dòng vì MST nghi sai; đổi `mergeImportedRows`, `onSave` (task 4.6), `hasValidDateRange`; sửa `MSTAssignment.tsx` (task 4.6).
    - Nghiệm thu: file ≤ 285 dòng; thông báo thành công cũ giữ nguyên từng ký tự khi không có MST nghi sai (test cũ ở `:154` pass).
    - Test: thêm vào `tests/useMSTAssignmentImportSaveWorkspace.test.jsx` (mock `xlsx` có sẵn; `base` = các cột còn lại của dòng mẫu ở `:69-77`):

      | Dòng `sheet_to_json` | Mong đợi |
      |---|---|
      | `[{ ...base, mst: "0101234567" }, { ...base, mst: "700798384" }, { ...base, mst: "123" }]` | bảng có MST `"0101234567"`, `"0700798384"`, `"123"`; `alertFn` gọi với `"Đọc file thành công: 3 dòng. Bấm Lưu để ghi. Cảnh báo MST (2 dòng, vẫn giữ trong bảng): Dòng 3: 700798384 → 0700798384 (đã thêm số 0 đầu); Dòng 4: 123 (nghi sai định dạng)."` |
      | `[{ ...base, mst: "0105817335-001" }]` | bảng có MST `"0105817335001"`; `alertFn("Đọc file thành công: 1 dòng. Bấm Lưu để ghi.")` |
      | `[{ ...base, mst: "" }]` | `alertFn("Không thấy dữ liệu hợp lệ trong file.")` |
      | bất kỳ | `xlsx.read` được gọi với `(expect.anything(), { type: "array", cellNF: true })` |

      Test đơn vị `collectSheetMstWarnings([{ mst: "0101234567" }, { mst: "01012345678" }, { mst: "" }], (row, key) => row[key])` → 1 mục `{ where: "Dòng 3", raw: "01012345678", kind: "invalid" }`; dòng có `Object.defineProperty(row, "__rowNum__", { value: 9 })` → `where: "Dòng 10"`.
    - Lệnh verify: `pnpm exec vitest run tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/mstAssignment.import-sheet.test.js tests/mstValidation.test.js`.
    - Độ khó cho Haiku: trung bình — hook React có nhiều tham số; logic mới là hàm thuần nhưng phải nối đúng chỗ và giữ nguyên thông báo cũ.
    - _Requirements: 7.2, 3.1, 3.3, 8.6_

  - [x] 4.4 Import Đại lý HQ: đọc ô theo giá trị, chuẩn hóa MST và cảnh báo (không bỏ dòng)
    - File: sửa `src/components/hq-agency-manager/hqAgencyManagerModel.js`; sửa `src/components/HQAgencyManager.tsx`; sửa `tests/hqAgencyManagerModel.test.js`, `tests/hqAgencyManager.test.jsx`.
    - Bước làm:
      1. Kiểm kê: `pickCell` chỉ dùng trong khối `.map(...)` của `handleImport` ở `HQAgencyManager.tsx` (xác nhận lại bằng grep); `handleImport` là hàm nội bộ, không có caller ngoài component.
      2. `hqAgencyManagerModel.js`: import `classifyMst`, `collectMstWarnings` từ `@/lib/mstValidation.js`; thêm:
         ```js
         /** Map dòng file Đại lý HQ (QĐ-4): giữ mọi dòng có MST, trả cảnh báo MST nghi sai. */
         export function mapAgencyImportRows(json) {
           const mapped = [];
           const entries = [];
           (Array.isArray(json) ? json : []).forEach((row, index) => {
             const raw = String(pickCell(row, "mst") ?? "").trim();
             const mst = classifyMst(raw).normalized;
             if (!mst) return;
             const agents = parseAgencyList(pickCell(row, "agency"));
             mapped.push({ mst, company: normalizeStr(pickCell(row, "company")), agents, agent: formatAgencyList(agents) });
             entries.push({ where: `Dòng ${Number.isInteger(row?.__rowNum__) ? row.__rowNum__ + 1 : index + 2}`, raw });
           });
           return { mapped, warnings: collectMstWarnings(entries) };
         }
         ```
      3. `HQAgencyManager.tsx`, trong `handleImport`:
         - `xlsx.read(buffer, { type: "array" })` → `xlsx.read(buffer, { type: "array", cellNF: true })`; ngay sau dòng `const sheet = ...` thêm `normalizeWorkbookCellText(sheet, xlsx);`.
         - Thay cả khối `const mapped = json.map(...).filter(Boolean);` (khoảng `:706-728`) bằng `const { mapped, warnings } = mapAgencyImportRows(json);`.
         - Thông báo cuối (khoảng `:740`) đổi thành 1 dòng: `` await alert(`Đã đọc ${mapped.length} dòng từ file.${warnings.length ? ` Cảnh báo MST (${warnings.length} dòng, vẫn giữ trong bảng): ${formatMstImportWarnings(warnings)}.` : ""} Bấm Lưu để ghi vào hệ thống.`); ``.
         - Import: đổi dòng `  suggestCompanyByMST,` thành `  suggestCompanyByMST, mapAgencyImportRows,`; thêm `import { normalizeWorkbookCellText } from "@/components/dataImporter/workbookCellText.js";` và `import { formatMstImportWarnings } from "@/lib/mstValidation.js";`; bỏ `  pickCell,` khỏi khối import nếu không còn dùng.
    - Không được: sửa `src/lib/hqAgencies.js`, `sanitizeRowModel`, `mergeRows`, `handleSave`, `handleSaveRow` (task 4.7); bỏ dòng vì MST nghi sai.
    - Nghiệm thu: `HQAgencyManager.tsx` ≤ 940 dòng (đang 958, file đã vượt 800 nên phải giảm); `pnpm lint` không báo import thừa; test cũ ở `tests/hqAgencyManager.test.jsx:89-125` pass.
    - Test: `tests/hqAgencyManagerModel.test.js`:

      | `mapAgencyImportRows(json)` với `json` | `mapped.map((r) => r.mst)` | `warnings.map((w) => [w.where, w.raw, w.leadingZeroLost])` |
      |---|---|---|
      | `[{ MST: "0201234567", "Công ty": "Alpha", "Đại lý HQ": "AIR" }, { MST: "301234567", "Công ty": "Beta", "Đại lý HQ": "AIR" }, { MST: "123", "Công ty": "Gamma" }, { MST: "", "Công ty": "Delta" }]` | `["0201234567", "0301234567", "123"]` | `[["Dòng 3", "301234567", true], ["Dòng 4", "123", false]]` |
      | `[{ MST: "9999999999998", "Công ty": "Cá nhân" }, { MST: "0105817335-001", "Công ty": "CN Hà Nội" }]` | `["9999999999998", "0105817335001"]` | `[]` |
      | `null` | `[]` | `[]` |

      `tests/hqAgencyManager.test.jsx` thêm 1 test: `sheet_to_json` trả `[{ MST: "0201234567", "Công ty": "Alpha", "Đại lý HQ": "AIR" }, { MST: "123", "Công ty": "Beta", "Đại lý HQ": "AIR" }]` → bảng có cả `Alpha` và `Beta` (`getByDisplayValue`); hộp thông báo chứa `"Cảnh báo MST (1 dòng, vẫn giữ trong bảng): Dòng 3: 123 (nghi sai định dạng)."`; `xlsxModuleMock.read` được gọi với `(expect.anything(), { type: "array", cellNF: true })`.
    - Lệnh verify: `pnpm exec vitest run tests/hqAgencyManager.test.jsx tests/hqAgencyManagerModel.test.js tests/mstValidation.test.js` và `pnpm lint`.
    - Độ khó cho Haiku: trung bình — chuyển khối map sang model và giảm dòng ở file > 800; cần giữ đúng thứ tự import và không làm hỏng test cũ.
    - _Requirements: 7.3, 3.3, 8.6_

  - [x] 4.5 Export Gán MST ghi ngày dd/mm/yyyy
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

  - [x] 4.6 Gán MST: hỏi "Vẫn lưu"/"Hủy" khi lưu có MST nghi sai
    - File: sửa `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js`; sửa `src/components/MSTAssignment.tsx`; sửa `tests/useMSTAssignmentImportSaveWorkspace.test.jsx`.
    - Bước làm:
      1. Đổi chữ ký (sync → async): `onSave` trả `Promise<void>`; hook nhận thêm tham số tùy chọn `confirmFn`. Liệt kê 100% caller và test trước khi sửa (AGENTS.md, CQ-001). Đã biết: `src/components/MSTAssignment.tsx` (`onClick={onSave}` khoảng `:411`, gọi hook khoảng `:252-272`), `tests/useMSTAssignmentImportSaveWorkspace.test.jsx` (`result.current.onSave()` khoảng `:221`). Chạy lại grep `onSave` trong `src/components/mst-assignment` và `src/components/MSTAssignment.tsx`.
      2. Hook: thêm import `buildMstSaveConfirmMessage`, `MST_SAVE_CONFIRM` (cùng dòng import `@/lib/mstValidation.js` của task 4.3). Thêm tham số `confirmFn = typeof window !== "undefined" && typeof window.confirm === "function" ? (message) => Promise.resolve(window.confirm(message)) : () => Promise.resolve(true),`. Export hàm thuần:
         ```js
         /** Dòng mới hoặc đã đổi MST so với lúc tải: cần kiểm MST trước khi lưu. */
         export function collectRowsMstEntries(rows) {
           return (rows || [])
             .filter((row) => row?.__isNew || !String(row?.__originalKey ?? "").startsWith(`${row?.mst ?? ""}__`))
             .map((row) => ({ where: String(row?.company ?? "").trim() || "(chưa có tên công ty)", raw: row?.mst }));
         }
         ```
      3. `onSave`: đổi thành `useCallback(async () => { ... })`. Sau check `isReadOnly`, trước `try`:
         ```js
         const mstWarning = buildMstSaveConfirmMessage(collectRowsMstEntries(rows));
         if (mstWarning && !(await confirmFn(mstWarning, MST_SAVE_CONFIRM))) return;
         ```
         Thêm `confirmFn` vào mảng deps. Khi không có MST nghi sai, `persistRows` vẫn chạy đồng bộ ngay khi gọi `onSave()` (không có `await` trước nó), nên test cũ dùng `act(() => { result.current.onSave(); })` vẫn pass.
      4. `MSTAssignment.tsx`: `const { alert: appAlert } = useAppDialog();` (khoảng `:92`) → `const { alert: appAlert, confirm: appConfirm } = useAppDialog();`; trong lời gọi hook thêm `confirmFn: appConfirm,` ngay sau `alertFn: appAlert,`.
    - Không được: đổi logic lưu trong `try`; tự sửa MST khi lưu; thêm hỏi xác nhận cho lưu từng dòng (`useMSTAssignmentRowCommitWorkspace.commitRow`, để follow-up); sửa `useAppDialog.tsx`.
    - Nghiệm thu: hook ≤ 300 dòng; `MSTAssignment.tsx` tăng ≤ 2 dòng; `pnpm run typecheck:frontend` không thêm lỗi mới.
    - Test: thêm vào `tests/useMSTAssignmentImportSaveWorkspace.test.jsx` (gọi `await act(async () => { await result.current.onSave(); })`):

      | `rows` | `confirmFn` | Mong đợi |
      |---|---|---|
      | 1 dòng mới (`isNew: true`) `mst: "123"`, `company: "Cty B"` | `vi.fn(async () => false)` | `confirmFn` gọi 1 lần với chuỗi bắt đầu `"Có 1 MST nghi sai định dạng: Cty B: 123."` và `{ title: "MST nghi sai định dạng", confirmLabel: "Vẫn lưu" }`; `persistRows` không được gọi; không có `"Lưu thành công!"` |
      | như trên | `vi.fn(async () => true)` | `persistRows` gọi 1 lần; `alertFn("Lưu thành công!")` |
      | 1 dòng cũ `mst: "123"`, `originalKey: "123__2025-03-01__"`, `isNew: false` | `vi.fn()` | `confirmFn` không được gọi; `persistRows` gọi 1 lần |
      | 1 dòng mới `mst: "0101234567"` | `vi.fn()` | `confirmFn` không được gọi |

      Test đơn vị `collectRowsMstEntries([{ mst: "1", company: "", __isNew: true }])` → `[{ where: "(chưa có tên công ty)", raw: "1" }]`.
    - Lệnh verify: `pnpm exec vitest run tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/mstValidation.test.js` và `pnpm run typecheck:frontend`.
    - Độ khó cho Haiku: trung bình — đổi `onSave` sang async và thêm tham số; phải giữ test cũ chạy đồng bộ.
    - _Requirements: 8.7, 8.8_

  - [x] 4.7 Đại lý HQ: hỏi "Vẫn lưu"/"Hủy" khi lưu có MST nghi sai
    - File: sửa `src/components/hq-agency-manager/hqAgencyManagerModel.js`; sửa `src/components/HQAgencyManager.tsx`; sửa `tests/hqAgencyManager.test.jsx`, `tests/hqAgencyManagerModel.test.js`.
    - Bước làm:
      1. Kiểm kê: `handleSave` là hàm nội bộ của `HQAgencyManager.tsx` (gắn vào nút "Lưu cấu hình"); `confirm` đã có từ `useAppDialog()` (khoảng `:72`). Chữ ký không đổi.
      2. Model: thêm hàm thuần (đọc `mergeRows`, `:142-196`, để xác nhận dòng nhập mới có `_isNew: true`, `_originalMst: ""`):
         ```js
         /** Dòng mới hoặc đã đổi MST: cần kiểm MST trước khi lưu toàn bảng. */
         export function collectAgencyMstEntries(rows) {
           return (rows || [])
             .filter((row) => row?._isNew || normalizeMST(row?.mst) !== normalizeMST(row?._originalMst))
             .map((row) => ({ where: normalizeStr(row?.company) || "(chưa có tên công ty)", raw: row?.mst }));
         }
         ```
      3. `HQAgencyManager.tsx`, `handleSave`: ngay sau khối `if (!sanitized.length) { ... }`, trước `try`:
         ```ts
         const mstWarning = buildMstSaveConfirmMessage(collectAgencyMstEntries(rows));

         if (mstWarning && !(await confirm(mstWarning, MST_SAVE_CONFIRM))) return;
         ```
         Import: thêm `collectAgencyMstEntries` vào dòng `  suggestCompanyByMST, mapAgencyImportRows,` (task 4.4); thêm `buildMstSaveConfirmMessage, MST_SAVE_CONFIRM` vào dòng import `@/lib/mstValidation.js` đã có từ task 4.4.
    - Không được: sửa `handleSaveRow` (lưu từng dòng, để follow-up), `sanitizeRowModel`, `src/lib/hqAgencies.js`, `useAppDialog.tsx`.
    - Nghiệm thu: `HQAgencyManager.tsx` ≤ 958 dòng (không tăng ròng so với trước spec); test cũ ở `tests/hqAgencyManager.test.jsx:89-125` (MST hợp lệ) pass mà không hiện hộp xác nhận.
    - Test: `tests/hqAgencyManager.test.jsx` thêm 1 test: `sheet_to_json` trả `[{ MST: "0201234567", "Công ty": "Alpha", "Đại lý HQ": "AIR" }, { MST: "123", "Công ty": "Beta", "Đại lý HQ": "AIR" }]`; bấm Import, đóng thông báo (nút "OK"), bấm "Lưu cấu hình":

      | Bước | Mong đợi |
      |---|---|
      | Hộp xác nhận hiện | tiêu đề `"MST nghi sai định dạng"`, nội dung chứa `"Beta: 123"`, có nút `"Vẫn lưu"` và `"Hủy"` |
      | Bấm "Hủy" | `JSON.parse(sharedGetItem(HQ_KEY) \|\| "[]")` vẫn là `[]` |
      | Bấm lại "Lưu cấu hình", rồi "Vẫn lưu" | dữ liệu lưu có MST `"0201234567"` và `"123"` |

      `tests/hqAgencyManagerModel.test.js`: `collectAgencyMstEntries([{ mst: "123", company: "Beta", _isNew: true }, { mst: "0201234567", company: "Alpha", _originalMst: "0201234567", _isNew: false }])` → `[{ where: "Beta", raw: "123" }]`.
    - Lệnh verify: `pnpm exec vitest run tests/hqAgencyManager.test.jsx tests/hqAgencyManagerModel.test.js` và `pnpm lint`.
    - Độ khó cho Haiku: trung bình — test tương tác hộp thoại Radix trong jsdom; phần code chỉ vài dòng.
    - _Requirements: 8.7, 8.8_

  - [x] 4.8 Nhãn "Không có MST" cho `9999999999998` ở bảng Gán MST và Đại lý HQ
    - File: sửa `src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx`; sửa `src/components/hq-agency-manager/HQAgencyTable.jsx`; sửa `tests/mstAssignmentDataTablePanel.test.jsx`, `tests/hqAgencyTable.test.jsx`.
    - Bước làm:
      1. Import `getMstDisplayLabel` từ `@/lib/mstValidation.js` ở cả 2 file.
      2. `MstAssignmentDataTablePanel.jsx`, ô MST (`data-column-key="mst"`, khoảng `:344-358`): ngay sau khối `{rowIsReadOnly ? (...) : (<input .../>)}` thêm:
         ```jsx
         {getMstDisplayLabel(row.mst) ? (
           <span className="mt-1 block text-xs text-ds-text-secondary">{getMstDisplayLabel(row.mst)}</span>
         ) : null}
         ```
      3. `HQAgencyTable.jsx`, ô MST (khoảng `:136-145`): thêm cùng khối sau `{isReadOnly ? (...) : (<input .../>)}`; class chữ phụ theo kiểu sẵn có của file (ví dụ `mt-1 block text-xs text-slate-500 dark:text-slate-400`).
    - Không được: đổi giá trị MST, ô input, cột khác; thêm nhãn cho loại MST khác.
    - Nghiệm thu: mỗi file tăng ≤ 5 dòng; `MstAssignmentDataTablePanel.jsx` ≤ 645 dòng.
    - Test:

      | Component, dòng | Mong đợi |
      |---|---|
      | `renderPanel({ pageRows: [{ ...<dòng mẫu>, mst: "9999999999998" }], filteredCount: 1 })` | `getByText("Không có MST")` |
      | `renderPanel({ pageRows: [{ ...<dòng mẫu>, mst: "0101234567" }], filteredCount: 1 })` | `queryByText("Không có MST")` là `null` |
      | `renderTable({ row: createRow({ mst: "9999999999998" }) })` (`tests/hqAgencyTable.test.jsx`) | `getByText("Không có MST")` |
      | `renderTable()` (MST `0101234567`) | `queryByText("Không có MST")` là `null` |
    - Lệnh verify: `pnpm exec vitest run tests/mstAssignmentDataTablePanel.test.jsx tests/hqAgencyTable.test.jsx`.
    - Độ khó cho Haiku: dễ — thêm 1 khối JSX ở 2 file, có helper sẵn.
    - _Requirements: 8.9_

  - [x] 4.9 Danh sách MST cấu hình ECUS dùng chung `classifyMst`
    - File: sửa `src/components/importWorkspace/settings/mstListCodec.ts`; sửa `tests/importWorkspace.mstListCodec.test.tsx`.
    - Bước làm:
      1. Kiểm kê caller của `parseMstList`: `EcusFilterScheduleForm.tsx:71-72,90-91`, `EcusSourcePanel.tsx:108`, test `tests/importWorkspace.mstListCodec.test.tsx`, `tests/importWorkspace.settingsFilters.test.tsx`. Chữ ký không đổi.
      2. Kết quả so quy tắc (xem `review.md` mục 5): khớp ở 10 số, 13 số, `9999999999998`, dấu gạch; lệch ở 9 chữ số và dấu chấm. Ô này là ô nhập tay nên vẫn chặn 9 chữ số.
      3. Bỏ `MST_RE`; import `classifyMst` từ `@/lib/mstValidation.js`. Trong vòng lặp, sau `if (!token) continue;`:
         ```ts
         const info = classifyMst(token);
         const accepted = (info.kind === 'mst10' && !info.leadingZeroLost) || info.kind === 'branch13' || info.kind === 'no_tax_code';
         ```
         Nếu `accepted` thì đưa `info.normalized` vào `values` (bỏ trùng theo `normalized`); ngược lại đưa `token` vào `invalid` như cũ. Cập nhật JSDoc: nhận 10 số, 13 số (chi nhánh), `9999999999998`; 9 chữ số vẫn báo sai.
    - Không được: đổi `SPLIT_RE`, `formatMstList`, thông điệp lỗi `invalidMst`; chuyển sang chỉ cảnh báo (vẫn chặn lưu như hiện tại).
    - Nghiệm thu: test cũ của file và `tests/importWorkspace.settingsFilters.test.tsx` pass không sửa; file ≤ 45 dòng.
    - Test: thêm vào `tests/importWorkspace.mstListCodec.test.tsx`:

      | `parseMstList(...)` | `values` | `invalid` |
      |---|---|---|
      | `'9999999999998'` | `['9999999999998']` | `[]` |
      | `'0105817335-001 0105817335001'` | `['0105817335001']` | `[]` |
      | `'700798384'` | `[]` | `['700798384']` |
      | `'0105.817.335'` | `['0105817335']` | `[]` |
      | `'abc 12345'` (test cũ) | `[]` | `['abc', '12345']` |
    - Lệnh verify: `pnpm exec vitest run tests/importWorkspace.mstListCodec.test.tsx tests/importWorkspace.settingsFilters.test.tsx tests/importWizard.source.test.tsx`.
    - Độ khó cho Haiku: dễ — đổi 1 điều kiện trong vòng lặp, có bảng case.
    - _Requirements: 8.10_

  - [x] 4.10 Checkpoint nhóm 4
    - Chạy: `pnpm exec vitest run tests/mstValidation.test.js tests/mstAssignment.import-sheet.test.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/hqAgencyManager.test.jsx tests/hqAgencyManagerModel.test.js tests/hqAgencyTable.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignment.exportDataset.test.js tests/importWorkspace.mstListCodec.test.tsx tests/importWorkspace.settingsFilters.test.tsx`, `pnpm lint` và `pnpm run typecheck:frontend`.
    - Kiểm thêm số dòng: `HQAgencyManager.tsx` ≤ 958.
    - Test fail: xử lý như 1.4.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 8.1, 8.7, 8.9, 8.10_

- [x] 5. Bước Kiểm tra: tách "Cảnh báo" khỏi "Dòng lỗi" (frontend, QĐ-5)
  - [x] 5.1 Copy deck cho mục Cảnh báo
    - File: sửa `src/components/importWorkspace/importWorkspaceCopy.review.ts`; sửa `src/components/importWorkspace/importWorkspaceCopy.page.ts`; sửa `tests/importWorkspace.copy.test.tsx`.
    - Bước làm:
      1. `importWorkspaceCopy.review.ts`, khối `review`: trong `stats` thêm `warnings: 'Cảnh báo'` (sau `invalid`); sau `downloadIssues` thêm `warningsTitle: '{count} dòng có cảnh báo, vẫn được nhập'`, `warningsTruncated: 'Chỉ liệt kê {shown} cảnh báo đầu tiên.'`, `downloadWarnings: 'Tải danh sách cảnh báo'`.
      2. `importWorkspaceCopy.page.ts`, khối `toast`: sau `issuesDownloaded` thêm `warningsDownloaded: 'Đã tải danh sách cảnh báo.'`.
      3. `tests/importWorkspace.copy.test.tsx`: thêm vào `EXPECTED_KEYS` 5 khóa `'review.stats.warnings'`, `'review.warningsTitle'`, `'review.warningsTruncated'`, `'review.downloadWarnings'`, `'toast.warningsDownloaded'`.
    - Không được: đổi chuỗi có sẵn; dùng từ cấm (`Import`, `Upsert`, `Ghi đè`, `Preview`, `Sync`); sửa component (task 5.2, 5.3).
    - Nghiệm thu: `tests/importWorkspace.copy.test.tsx` pass (đủ khóa, không chuỗi rỗng, không từ cấm).
    - Test:

      | Khóa | Giá trị |
      |---|---|
      | `review.stats.warnings` | `'Cảnh báo'` |
      | `review.warningsTitle` | `'{count} dòng có cảnh báo, vẫn được nhập'` |
      | `review.warningsTruncated` | `'Chỉ liệt kê {shown} cảnh báo đầu tiên.'` |
      | `review.downloadWarnings` | `'Tải danh sách cảnh báo'` |
      | `toast.warningsDownloaded` | `'Đã tải danh sách cảnh báo.'` |
    - Lệnh verify: `pnpm exec vitest run tests/importWorkspace.copy.test.tsx`.
    - Độ khó cho Haiku: dễ — thêm 5 chuỗi và 5 khóa test.
    - _Requirements: 9.4, 9.6_

  - [x] 5.2 Danh sách issue tách theo mức: "Dòng lỗi" và "Cảnh báo"
    - File: sửa `src/components/importWorkspace/importWizard/ImportIssuesList.tsx`; sửa `src/components/importWorkspace/importWizard/ImportReviewStep.tsx`; sửa `tests/importWizard.review.test.tsx`.
    - Bước làm:
      1. Kiểm kê caller: `ImportIssuesList` chỉ dùng ở `ImportReviewStep.tsx:60`; `buildIssuesFileName` dùng trong cùng file và `tests/importWizard.review.test.tsx:6,165`. Thêm prop/tham số tùy chọn, caller cũ vẫn hợp lệ.
      2. `ImportIssuesList.tsx`:
         - `ImportIssuesListProps` thêm `severity?: 'error' | 'warning'` (mặc định `'error'`); với `'warning'`, `invalidCount` là `summary.warnings`.
         - `const severityOf = (issue: ImportPreviewIssue) => issue.severity ?? 'error';` (issue thiếu `severity` coi là lỗi).
         - `buildIssuesFileName(now: Date = new Date(), prefix = 'loi-nhap')` → `${prefix}-yyyyMMdd-HHmm.csv`.
         - `downloadCsv(issues, prefix, toastMessage)` dùng `buildIssuesFileName(new Date(), prefix)` và `toast.success(toastMessage, { prefix: false })`.
         - Trong component: `const isWarning = severity === 'warning'; const own = issues.filter((issue) => severityOf(issue) === severity);` dùng `own` thay `issues` khi liệt kê, khi xét cắt bớt (`truncated || own.length > MAX_LISTED`) và khi tải CSV. Tiêu đề: `isWarning ? review.warningsTitle : review.issuesTitle`; dòng cắt bớt: `isWarning ? review.warningsTruncated : review.issuesTruncated`; nút: `isWarning ? review.downloadWarnings : review.downloadIssues`; tiền tố file: `isWarning ? 'canh-bao-nhap' : 'loi-nhap'`; toast: `isWarning ? IMPORT_COPY.toast.warningsDownloaded : IMPORT_COPY.toast.issuesDownloaded`; `tone={isWarning ? 'warning' : 'destructive'}` (mục lỗi đổi sang tông đỏ để phân biệt với cảnh báo).
      3. `ImportReviewStep.tsx`: ngay sau `<ImportIssuesList ... />` hiện có thêm `<ImportIssuesList severity="warning" issues={preview.issues} invalidCount={summary.warnings ?? 0} truncated={preview.issuesTruncated} />`. Không đổi `hasWork` (cảnh báo không chặn nút "Tiếp tục").
    - Không được: đổi `buildIssuesCsv` hoặc header CSV `Dòng,Mã lỗi,Mô tả`; đổi `ImportErrorSummary`; sửa `ImportPreviewSummary.tsx` (task 5.3).
    - Nghiệm thu: `ImportIssuesList.tsx` ≤ 85 dòng; `ImportReviewStep.tsx` tăng ≤ 2 dòng; test cũ của `describe('ImportIssuesList')` pass không sửa (issue không có `severity`).
    - Test: thêm vào `tests/importWizard.review.test.tsx`. `errors` = 2 issue `{ rowNumber, code: 'invalid_so_tk', message }` không có `severity`; `warnings` = 3 issue `{ rowNumber: 4..6, code: 'so_tk_normalized', severity: 'warning', message: 'Số tờ khai "105 123 456 780" đã được chuyển thành 105123456780.' }`.

      | Preview | Mong đợi |
      |---|---|
      | `issues: [...errors, ...warnings]`, `summary.invalid = 2`, `summary.warnings = 3` | có `"2 dòng lỗi sẽ bị bỏ qua"` và `"3 dòng có cảnh báo, vẫn được nhập"`; `getAllByRole('alert')` dài 2; vùng cảnh báo có 3 `listitem`, chứa `"Dòng 4: Số tờ khai \"105 123 456 780\" đã được chuyển thành 105123456780."`; vùng lỗi không chứa `"đã được chuyển thành"` |
      | chỉ `warnings`, `summary.invalid = 0`, `summary.warnings = 3`, `toInsert = 1` | không có chữ `"dòng lỗi sẽ bị bỏ qua"`; nút "Tiếp tục" không `disabled` |
      | bấm `"Tải danh sách cảnh báo"` (spy `HTMLAnchorElement.prototype.click` ghi lại `this.download`) | tên file bắt đầu `"canh-bao-nhap-"`; `createObjectURL` gọi 1 lần |
      | `buildIssuesFileName(new Date(2026, 4, 9, 7, 5), 'canh-bao-nhap')` | `'canh-bao-nhap-20260509-0705.csv'` |
    - Lệnh verify: `pnpm exec vitest run tests/importWizard.review.test.tsx tests/importWorkspace.format.test.tsx tests/importWorkspace.a11y.test.tsx` và `pnpm run typecheck:frontend`.
    - Độ khó cho Haiku: trung bình — component có nhiều nhánh copy theo mức; cần giữ test cũ và phân biệt 2 vùng `role="alert"` trong test.
    - _Requirements: 9.4, 9.5, 9.7_

  - [x] 5.3 Thẻ số liệu "Cảnh báo" ở bước Kiểm tra
    - File: sửa `src/components/importWorkspace/importWizard/ImportPreviewSummary.tsx`; tạo mới `tests/importWizard.previewSummary.test.tsx`.
    - Bước làm:
      1. Kiểm kê caller: `ImportPreviewSummary` dùng ở `ImportReviewStep.tsx` (mode `preview`) và bước kết quả (mode `result`). Props không đổi.
      2. `buildCards`, nhánh `preview`: sau thẻ `stats.invalid` thêm thẻ `{ label: stats.warnings, value: summary.warnings ?? 0 }` chỉ khi `(summary.warnings ?? 0) > 0`.
      3. `gridClass` của mode `preview`: `cards.length > 6 ? 'grid-cols-2 md:grid-cols-4 lg:grid-cols-7' : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-6'`. Giữ nguyên chuỗi `grid-cols-2 md:grid-cols-3 lg:grid-cols-6` trong file vì `tests/importWorkspace.responsive.test.tsx:94` đọc chuỗi này.
    - Không được: đổi thẻ của mode `result`; đổi thứ tự các thẻ cũ; sửa `ImportIssuesList.tsx`, `ImportReviewStep.tsx`.
    - Nghiệm thu: file tăng ≤ 6 dòng; `tests/importWorkspace.responsive.test.tsx` pass.
    - Test: `tests/importWizard.previewSummary.test.tsx` render `<ImportPreviewSummary mode="preview" summary={...} />`:

      | `summary.warnings` | Mong đợi |
      |---|---|
      | `2` | có `dt` chữ `"Cảnh báo"` với `dd` `"2"`; `dl` có class `lg:grid-cols-7` |
      | `0` | không có chữ `"Cảnh báo"`; `dl` có class `lg:grid-cols-6` |
      | không có trường `warnings` | như `0` |
    - Lệnh verify: `pnpm exec vitest run tests/importWizard.previewSummary.test.tsx tests/importWorkspace.responsive.test.tsx tests/importWizard.review.test.tsx`.
    - Độ khó cho Haiku: dễ — thêm 1 thẻ có điều kiện và 1 nhánh class.
    - _Requirements: 9.6_

  - [x] 5.4 Checkpoint nhóm 5
    - Chạy: `pnpm exec vitest run tests/importWizard.review.test.tsx tests/importWizard.previewSummary.test.tsx tests/importWorkspace.copy.test.tsx tests/importWorkspace.responsive.test.tsx tests/importWorkspace.a11y.test.tsx tests/importWorkspace.format.test.tsx tests/importWizard.flow.test.tsx tests/importWizard.confirm.test.tsx`, `pnpm lint` và `pnpm run typecheck:frontend`.
    - Test fail: xử lý như 1.4.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 9.4, 9.5, 9.6_

- [x] 6. Kiểm chứng toàn bộ và cập nhật sổ tay
  - [x] 6.1 Kiểm chứng cuối
    - Chạy: `pnpm test`, `pnpm lint`, `pnpm run typecheck:server-v4`, `pnpm run typecheck:frontend`, `pnpm exec vitest run tests/server-v4 --environment node`.
    - Chạy lại probe của review để so trước/sau: `$env:TZ='Asia/Ho_Chi_Minh'; npx vitest run .tmp/review15/serverDedup --environment node` và `npx vitest run .tmp/review15/frontendDates --environment jsdom` (nếu `.tmp/review15` còn). Mong đợi: kịch bản (d) `rows=1`; (f) `cong_ty='Cty ECUS'`, `num_items=7`; ô ngày mặc định → `2026-07-05`; số tờ khai ô số → `105123456780`.
    - Báo `gitnexus_detect_changes()` nếu GitNexus chạy được; nếu offline, liệt kê file đã đổi bằng `rtk git status`.
    - Không commit/push nếu người dùng chưa yêu cầu.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 1.1, 2.1, 3.1, 4.1, 5.1, 6.1, 7.1, 8.1, 9.1_

  - [x] 6.2 Cập nhật `task.md`, `docs/open-backlog.md`, bead
    - Cập nhật `Active Slice` + `Handoff` trong `task.md`; thêm bead prefix `cng` qua `pnpm bd:safe -- create` cho các mục hoãn ở Notes; đánh dấu bead của task đã xong; chạy `pnpm bd:check`.
    - Độ khó cho Haiku: dễ.
    - _Requirements: 1.1_

- [x] 7. Sửa lỗi phát hiện khi triển khai nhóm 1–3

  - [x] 7.1 `detectDateOrder` không bỏ phiếu tháng/ngày cho chuỗi ISO `yyyy-mm-dd`
    - File: sửa `src/lib/importer.js` (`detectDateOrder`); sửa `tests/dataImporter.test.js`.
    - Lỗi: nhánh ISO vẫn cộng phiếu `mdy` khi ngày > 12, nên ô ngày Excel thật (đã thành ISO ở 1.1) làm cả file chuyển sang tháng/ngày và hiện cảnh báo sai.
    - Test: `['2026-07-15']` → `'dmy'`; `['05/07/2026', '2026-07-15']` → `'dmy'`; `['07/15/2026']` → `'mdy'`.
    - _Requirements: 3.5_

  - [x] 7.2 Đọc cột `co_count_num` của truy vấn ECUS vào `co_line_count`
    - File: sửa alias trường trong `server-v4/src/modules/declarations/declarationsImportService.ts` (hoặc nơi khai báo `FIELD_ALIASES`); test server.
    - _Requirements: 2.1_

  - [x] 7.3 `runCoDiscrepancy` so số C/O với giá trị ECUS gốc, không so với dòng đã gộp
    - File: sửa `server-v4/src/modules/declarations/declarationsCoMonitoringService.ts`; test server.
    - _Requirements: 2.1_

  - [x] 7.4 `listDeclarationsBySoTk` truy vấn theo số tờ khai thay vì đọc toàn bảng
    - File: repository/reader PostgreSQL và SQLite của declarations; test server.
    - _Requirements: 1.1_

  - [x] 7.5 Vitest bỏ qua thư mục `.tmp/**`
    - File: sửa `exclude` trong `vite.config.js`; thêm case vào `tests/viteConfig.watch.test.js`.
    - _Requirements: 3.1_
- [x] 8. Sửa lỗi phát hiện khi nghiệm thu

  - [x] 8.1 Sửa các lỗi của bead `cng-2bc`, `cng-uj0`, `cng-9d3`, `cng-i5p`
    - `cng-2bc`: trang Điểm KPI +/- ghi `kpi_adjustment_filter_preferences_v1` gây unhandled rejection (giống F4).
    - `cng-uj0`: bước Kiểm tra liệt kê "C/O, Mã C/O" dù giá trị không đổi; bảng Gán MST hiện ngày `yyyy-mm-dd`.
    - `cng-9d3`: property test `ecusTimeoutClamping` sinh NaN (`fc.double` thiếu `noNaN`).
    - `cng-i5p`: test `apps.ecusBridgeSyncScheduler` chập chờn khi chạy cả bộ.
    - _Requirements: 3.1, 7.1_
- [x] 9. Chạy test nặng an toàn, dọn dẹp và commit

  - [x] 9.1 Lệnh chạy test nặng ít tốn bộ nhớ và khóa chống chạy chồng
    - Chia vitest thành nhiều lô chạy lần lượt, giới hạn số tiến trình con và heap; Playwright mặc định 1 worker; khóa `.tmp/heavy-run.lock` để hai lượt nặng không chạy cùng lúc; log ra file, chỉ in tóm tắt.
    - _Requirements: 3.1_

  - [x] 9.2 Dọn file rác và file không còn được hệ thống sử dụng
    - _Requirements: 3.1_

  - [x] 9.3 Phân loại và commit cục bộ toàn bộ thay đổi (không push)
    - _Requirements: 3.1_
- [x] 10. Ô ngày dạng số serial của Excel (quyết định của người dùng, bead `cng-q2t`)

  - [x] 10.1 Tự hiểu ô số serial (ví dụ `46208`) ở cột ngày tờ khai là ngày, kèm cảnh báo quy đổi
    - Người dùng chốt: ô số ở cột ngày (ví dụ `46208`) được hiểu là ngày Excel và quy đổi đúng sang dd/mm/yyyy (`46208` → `05/07/2026`).
    - Chỉ nhận số nguyên trong khoảng hợp lý (01/01/2000 → 31/12/2099, serial 36526 → 73050), hệ ngày 1900 của Excel, không lệch múi giờ (UTC+7). Ngoài khoảng → vẫn lỗi `invalid_date` kèm giá trị gốc.
    - Bước Kiểm tra hiện cảnh báo (severity warning, không chặn) "Dòng N: ô ngày dạng số 46208 đã được hiểu là 05/07/2026" để người vận hành kiểm lại.
    - Áp dụng cho Nguồn Excel (frontend parse + server `toImportIsoDate`); kiểm Gán MST (`toISO` đã hỗ trợ) và ECUS không bị ảnh hưởng.
    - _Requirements: 3.3, 4.1, 9.1_
## Notes

- Không commit/push nếu người dùng chưa yêu cầu. Không dùng `git stash`, worktree, junction. Không chạm Docker và `data/storage.sqlite`.
- Trước khi sửa một hàm: kiểm kê caller tĩnh (GitNexus `gitnexus_impact` nếu chạy được; nếu offline dùng công cụ grep của agent hoặc `Select-String`, vì `rtk grep`/`rtk ls` báo không tìm thấy `grep`/`ls` trên máy này). Danh sách caller "đã biết" trong task là kết quả lúc viết tài liệu, phải chạy lại. Impact HIGH/CRITICAL hoặc đổi chữ ký: present bảng caller + test, đợi người dùng duyệt (AGENTS.md, CQ-001). Task đổi chữ ký trong spec: 3.2 (thêm option `strictDeclarationNumber`), 3.6 (thêm `severity`, `warnings` vào kiểu trả về), 4.6 (`onSave` sync → async, thêm `confirmFn`).
- Mỗi module mới có test đi kèm; sửa code thì sửa test tương ứng.
- Giới hạn dòng: file mới ≤ 250 dòng. Không tăng dòng ròng ở file đã vượt 800: `src/lib/storeRuntime.js` (1770), `src/components/HQAgencyManager.tsx` (958; sau 4.4 ≤ 940, sau 4.7 ≤ 958). `server-v4/src/modules/declarations/declarationsImportService.ts` đang 749 dòng, sau 3.2 và 3.3 phải ≤ 800. `useMSTAssignmentImportSaveWorkspace.js` đang 254 dòng, sau 4.3 và 4.6 ≤ 300.
- Quy tắc dùng chung: MST ở `src/lib/mstValidation.js` (frontend, task 4.1); số tờ khai Nguồn Excel ở `server-v4/src/modules/declarations/declarationsImportFieldParsing.ts` (task 3.1). Không viết lại quy tắc ở nơi khác.
- Copy deck: mọi khóa mới trong `importWorkspaceCopy.*.ts` phải thêm vào `EXPECTED_KEYS` của `tests/importWorkspace.copy.test.tsx` (task 1.3, 5.1); không dùng từ cấm `Import`, `Upsert`, `Ghi đè`, `Preview`, `Sync`.
- Task 5.2 đổi tông mục "Dòng lỗi" từ vàng (`warning`) sang đỏ (`destructive`) để phân biệt với mục "Cảnh báo". Nếu người dùng muốn giữ màu cũ, bỏ phần `tone` của bước 2 trong 5.2.
- Lệnh test frontend một file: `pnpm exec vitest run tests/<file>` (config `vite.config.js`, jsdom). Server: `pnpm exec vitest run tests/server-v4/<file> --environment node`. Test cần đọc file `.xlsx` trong jsdom phải truyền `Uint8Array` cho `xlsx.read(..., { type: "array" })`.
- Không dùng tùy chọn `cellDates` của `xlsx@0.18.5`: đã thử trên máy UTC+7, ô 2026-07-05 bị đọc thành `2026-07-04 23:59:30`.
- Dữ liệu đã trùng theo nhánh trong DB không được tự dọn; dùng công cụ trùng 11 số có sẵn (`useDataImporterDuplicateWorkflow.js`).
- Mục hoãn, cần bead ở 6.2: F-13 cảnh báo trùng trong cùng file; F-14 thông điệp lỗi ngày kèm giá trị gốc (frontend gửi thêm `raw_date`); F-15 `resolveIsExport` server so số 11 chữ số với `^30\d{10}$`; F-16 tách `preferMonthFirst` của file khỏi cấu hình ECUS; F-18 ghi chú vận hành `useUTC`; tối ưu `listDeclarationsBySoTk` bằng truy vấn theo `so_tk` thay vì đọc toàn bảng; kiểm MST khi import tờ khai; sửa toàn bộ chuỗi mojibake trong `src/lib/importer.js`; tên file export dùng ngày UTC (`TeamManager.tsx:375`, `useDataImporterSelectionBulkActions.js:76`); hỏi xác nhận MST nghi sai khi lưu từng dòng (`useMSTAssignmentRowCommitWorkspace.commitRow`, `HQAgencyManager.handleSaveRow`); MST 12 chữ số từ ô số (có thể là MST chi nhánh 13 số mất số 0 đầu) hiện chỉ cảnh báo, chưa tự sửa; QĐ-2 cho nhóm C/O và mã giấy phép (`co_codes`, `co_line_count`, `has_co`, `license_codes`) vẫn bị giá trị rỗng ghi đè; cảnh báo số tờ khai không bắt đầu `10`/`30`.
- QĐ-2 B (ECUS thắng) đã chốt không làm, không cần bead.
- Task cùng wave không sửa chung file.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "2.2", "2.3", "3.1", "3.4", "4.1", "4.2", "4.5"] },
    { "id": 1, "tasks": ["1.2", "1.3", "2.4", "3.2", "4.3", "4.4", "4.8", "4.9"] },
    { "id": 2, "tasks": ["1.4", "3.3", "3.6", "4.6", "4.7", "5.1"] },
    { "id": 3, "tasks": ["3.5", "4.10", "5.2", "5.3"] },
    { "id": 4, "tasks": ["3.7", "5.4"] },
    { "id": 5, "tasks": ["7.1", "7.2", "7.3", "7.4", "7.5"] },
    { "id": 6, "tasks": ["6.1"] },
    { "id": 7, "tasks": ["8.1"] },
    { "id": 8, "tasks": ["9.1"] },
    { "id": 9, "tasks": ["6.2"] },
    { "id": 10, "tasks": ["9.2"] },
    { "id": 11, "tasks": ["9.3"] },
    { "id": 12, "tasks": ["10.1"] }
  ]
}
```
