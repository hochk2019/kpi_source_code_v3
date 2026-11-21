# Review: trùng tờ khai giữa 2 nguồn và định dạng ngày khi nhập Excel (task 15.1)

Phạm vi: chỉ đọc code và chạy thử, không sửa `src/`, `server-v4/src`, `packages/`. Script chạy thử nằm ở `.tmp/review15/` (đã gitignore): `serverDedup.probe.test.ts` (store giả trong bộ nhớ, không chạm DB), `frontendDates.probe.test.js` (tạo file `.xlsx` thật bằng `xlsx@0.18.5`, gọi hàm thật). Kết quả thô: `.tmp/review15/server-out.txt`, `.tmp/review15/frontend-out.txt`. Máy chạy múi giờ UTC+7 (`TZ=Asia/Ho_Chi_Minh`).

Lệnh chạy lại:

```powershell
$env:TZ='Asia/Ho_Chi_Minh'; npx vitest run .tmp/review15/serverDedup --environment node
$env:TZ='Asia/Ho_Chi_Minh'; npx vitest run .tmp/review15/frontendDates --environment jsdom
```

Ghi chú môi trường chạy thử: trong jsdom, `ArrayBuffer` của Node khác realm nên `xlsx.read(..., {type:'array'})` đọc sai; probe truyền `Uint8Array` (cùng `type:'array'`). Trình duyệt thật không gặp vấn đề này.

## 1. Trả lời từng câu hỏi

### Câu 1: Trùng tờ khai giữa ECUS và Excel

- **Khóa tờ khai** là `${11 số đầu}_${nhánh}` (`server-v4/src/modules/declarations/declarationsImportService.ts:285`). 11 số đầu lấy bằng `normalizeDeclarationNumber` (cắt hoặc thêm số 0 cho đủ 11, `server-v4/src/legacy/legacy-normalizers.ts:35-55`). Cả 2 nguồn đi chung pipeline `buildDeclarationImportPlan` → `mergeDeclarationRows` (`declarationsImportPlan.ts:92-196`, `declarationsFileImportService.ts:71-90`).
- **Trùng đúng số, cùng nhánh rỗng**: gộp thành 1 bản ghi, không tính KPI 2 lần (chạy thử (a), (b): `rows=1`, `decls=1`).
- **Khác hậu tố số thứ 12**: gộp vào 1 bản ghi; giữ hậu tố lớn nhất (`promoteSuffixFields`, `declarationsImportService.ts:437-447`). Chạy thử (c): nhập `…0` (ECUS) → `…2` (Excel) → `…1` (ECUS) cho 1 bản ghi `so_tk_full=105123456782`. KPI không đếm 2 lần.
- **Lệch khóa vì nhánh**: có, đã xác minh. Truy vấn ECUS mặc định không có cột nhánh (`server-v4/src/modules/declarations/ecusSyncConfig.ts:85-118`), nên mọi tờ khai ECUS có khóa `X_`. File mẫu Excel điền `Nhánh = "1"` (`src/components/importWorkspace/importWizard/importTemplate.ts:15-17`), tạo khóa `X_1`. Chạy thử (d): 2 bản ghi, `decls=2`, KPI 3,0 thay vì 1,6. KPI đếm từng dòng, không gộp theo 11 số (`packages/domain/src/reportingLegacyMath.js:976-995`, server gọi qua `server-v4/src/modules/reporting/reportingAggregateBuilder.ts:70`). Công cụ "trùng 11 số" (`src/components/dataImporter/useDataImporterDuplicateWorkflow.js:36-46`, `server-v4/src/modules/declarations/duplicateResolution.ts`) chỉ chạy khi người dùng tự lọc và xử lý; import không tự cảnh báo.
- **Nguồn nào thắng**: nguồn nhập sau thắng với hầu hết trường (ngày, MST, công ty, loại hình, mục hàng, C/O), kể cả khi giá trị mới rỗng hoặc 0 (`declarationsImportService.ts:389-416`). Ngoại lệ: nhân viên, tổ, đại lý chỉ điền khi đang trống (`:419-423`); số giấy phép giữ giá trị > 0 đầu tiên, nguồn sau không sửa được (`:423-425`, `fillNumericIfPresent` `:555-580`). Tờ khai đã rà soát: không đổi trường nghiệp vụ, chỉ nâng hậu tố (chạy thử (e)).
- **Thứ tự nhập có đổi kết quả**: có. Chạy thử (a) ECUS→Excel: `num_items=3`, KPI 1,4; (b) Excel→ECUS: `num_items=7`, KPI 1,6. Chạy thử (f): Excel thiếu cột Công ty/Mục hàng/MST ghi đè dữ liệu ECUS thành `""`/`0`, KPI giảm từ 1,6 xuống 0,8. Chạy thử (g): Excel ghi `licenses=5` trước thì ECUS sau (`license_count=2`) không sửa được.

### Câu 2: Ngày tờ khai trong file Excel

- **Chuỗi ngày trong ô văn bản**: nhận đúng dd/mm/yyyy, d/m/yyyy, dd-mm-yyyy, dd.mm.yyyy, yyyy-mm-dd, có giờ, năm 2 chữ số (bảng mục 3). Frontend parse bằng `toISODate` (`src/lib/storeRuntime.js:741-840`), mặc định ngày trước tháng; tự đảo nếu số thứ 2 > 12.
- **Ô kiểu ngày của Excel**: frontend đọc bằng `sheet_to_json(sheet, { raw: false })` (`src/components/dataImporter/dataImporterWorkbookParser.js:18`), tức là lấy **chuỗi hiển thị theo định dạng ô**, không lấy giá trị ngày. Ô có định dạng `dd/mm/yyyy` → đúng. Ô có định dạng ngày mặc định của Excel (numFmt 14, thư viện xuất ra `m/d/yy`) hoặc ô Date không gán định dạng → chuỗi `"7/5/26"` → hiểu thành **2026-05-07** thay vì 2026-07-05 (đã xác minh với file do SheetJS tạo; file do Excel tiếng Việt tạo dùng cùng numFmt 14 nhưng **chưa xác minh** bằng file Excel thật). Ô số serial không định dạng → `"46208"` → dòng bị báo sai ngày.
- **Tùy chọn `cellDates` của thư viện xlsx**: app hiện không dùng. Đã thử đọc lại ô 2026-07-05 với `cellDates: true` trên máy UTC+7: `xlsx@0.18.5` trả `Date` = `Sat Jul 04 2026 23:59:30 GMT+0700` (`toISOString` = `2026-07-04T16:59:30Z`), tức là lệch về ngày hôm trước. Vì vậy cách sửa không được dựa vào `cellDates`; nên đọc với `cellNF: true` rồi dùng `XLSX.SSF.is_date(z)` và `XLSX.SSF.parse_date_code(v)` (trả `{y:2026,m:7,d:5}`, không phụ thuộc múi giờ). Đọc mặc định không có `z` (chỉ có `{t:'n', v:46208, w:'7/5/26'}`).
- **`detectDateOrder` đoán theo cả file** (`src/lib/importer.js:215-288`, gọi một lần ở `src/components/importWorkspace/importWizard/excelImportParsing.ts:118`). Nếu mọi ngày ≤ 12 thì giữ dd/mm; khi đó ô ngày mặc định `m/d/yy` bị hiểu sai (chạy thử A). Nếu file có 1 ô ngày > 12 ở vị trí thứ 2, cả file chuyển sang mm/dd; khi đó dòng văn bản `"05/07/2026"` trong cùng file bị hiểu thành 2026-05-07 (chạy thử C). Không có thông báo cho người dùng khi hệ thống chọn mm/dd.
- **Múi giờ**: đường Excel không lệch ngày vì frontend chuyển sang `yyyy-mm-dd` bằng xử lý chuỗi. Server `toIsoDate` (`server-v4/src/legacy/legacy-normalizers.ts:58-132`) nhận lại chuỗi ISO nên giữ nguyên. Nhánh dự phòng `new Date(raw).toISOString()` (`:125-130`) lệch −1 ngày với chuỗi không có múi giờ (`"Jul 5 2026"` → `2026-07-04`) và nhận số serial thành `"+045842-12"`.
- **Server và frontend có khớp không**: với dữ liệu wizard gửi lên thì khớp, vì frontend đã chuyển sang ISO (`src/components/dataImporter/dataImporterFileCommit.js:28`). Hai bên khác nhau ở các ca biên: server không tự đảo khi số thứ 2 > 12 (`"7/15/26"` → rỗng), nhận tháng 13 (`"2026-13-05"`), và lấy `preferMonthFirst` từ **cấu hình ECUS** cho cả file Excel (`declarationsImportPlan.ts:94`). Cả 2 bên nhận ngày không tồn tại `"31/02/2026"` → `2026-02-31`.
- **Ngày từ ECUS**: truy vấn mặc định `CAST(Ngay_DK AS date)` (`ecusSyncConfig.ts:91,101`) → driver `mssql` trả `Date` lúc 00:00 UTC (mặc định `useUTC: true`; `apps/ecus-bridge/src/sqlBridge.js:29-35` không ghi đè trừ khi cấu hình `connection.options`) → `toIsoDate` lấy phần UTC (`legacy-normalizers.ts:62-71`) → đúng ngày. Nếu quản trị đặt `useUTC: false` hoặc truy vấn tùy biến trả chuỗi kiểu `CAST(datetime AS nvarchar)` thì lệch −1 ngày (mô phỏng bằng `Date` local; **chưa xác minh** trên ECUS thật).

### Câu 3: Các luồng nhập Excel khác

| Luồng | File | Cột ngày | Parse ngày | MST | Kết luận |
|---|---|---|---|---|---|
| Tờ khai (wizard) | `excelImportParsing.ts`, `dataImporterWorkbookParser.js:15-18`, `importer.js:291+` | Ngày đăng ký | `raw:false` + `toISODate` | `normalizeMST` chỉ bỏ ký tự không phải số | Lỗi ô ngày mặc định (F-02), số TK dạng số (F-04), cột Nhân viên/Tổ đội bị bỏ (F-08) |
| Gán MST | `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js:144-160`, `model/importSheet.js:47-80` | Áp dụng từ ngày, Đến hết ngày | `raw:false` + `toISO` riêng: chỉ nhận `d/m/yyyy`, `d-m-yyyy`, `yyyy-m-d`, số serial | `tidyMST` (`model/rowIdentity.js:1-8`), không kiểm độ dài | Ô ngày mặc định, `dd.mm.yyyy`, năm 2 số → rỗng, lặng lẽ dùng ngày "Áp dụng từ" mặc định (F-09); MST 3/9/11 số vẫn nhận (F-10) |
| Đại lý HQ | `src/components/HQAgencyManager.tsx:697-725` | Không có | — | `normalizeMST`, không kiểm độ dài | F-10 |
| Tổ đội / nhân viên | `src/components/TeamManager.tsx:294-376` | — | Chỉ có export, không có import Excel | — | Không có vấn đề ngày |
| Điểm KPI +/- | `src/components/KPIAdjustments.tsx` | — | Không có import Excel (grep `xlsx`, `type="file"`) | — | Không áp dụng |
| Quy tắc KPI | `src/components/rules-editor/RulesApplyActionsPanel.jsx:62-87`, `hooks/useRulesEditorWorkflow.js:353,408` | — | Import file JSON, không phải Excel | — | Ngoài phạm vi |

Hiển thị ngày: danh sách và preview tờ khai dùng `formatDisplayDate` → `dd/mm/yyyy` (`packages/domain/src/format.js:5-30`, `ImportPreviewTable.tsx:84`, `DataImporterTableBody.jsx:114`); export tờ khai đã chọn dùng cùng hàm (`useDataImporterSelectionBulkActions.js:52`). Mọi `toLocaleDateString`/`toLocaleString` trong `src/` dùng `vi-VN`; không thấy `en-US`, `MM/dd`. Ngoại lệ: export Gán MST ghi `yyyy-mm-dd` (`src/components/mst-assignment/model/exportDataset.js:59-60`). File mẫu tờ khai không ghi định dạng ngày và dùng ví dụ mơ hồ `07/05/2026` (`importTemplate.ts:18`). Kiểm MST 10 hoặc 13 số chỉ có ở danh sách MST cấu hình ECUS (`src/components/importWorkspace/settings/mstListCodec.ts:2`).

## 2. Bảng phát hiện

Chỉ liệt kê vấn đề đã xác minh bằng chạy thử hoặc đọc code trực tiếp; mục chưa xác minh ghi rõ.

| # | Mức độ | Vấn đề | Bằng chứng path:line | Kết quả chạy thử | Ảnh hưởng KPI | Đề xuất |
|---|---|---|---|---|---|---|
| F-01 | cao | ECUS không có nhánh, Excel có nhánh → 2 khóa khác nhau cho cùng tờ khai | `ecusSyncConfig.ts:85-118`; `declarationsImportService.ts:285`; `importTemplate.ts:15-17` | (d): `rows=2`, `decls=2`, KPI 3,0 (đúng là 1,6) | Đếm 2 lần tờ khai và điểm | QĐ-1: gộp theo 11 số khi một bên nhánh rỗng (R1); sửa file mẫu (R6) |
| F-02 | cao | Ô ngày Excel định dạng mặc định (`m/d/yy`) hoặc ô Date không định dạng bị đọc thành ngày/tháng đảo | `dataImporterWorkbookParser.js:18` (`raw:false`); `storeRuntime.js:741-840` | Ô 2026-07-05 → `"7/5/26"` → `2026-05-07`; ô `m/d/yyyy` → `2026-05-07` | KPI vào sai tháng; gán nhân viên theo MST sai kỳ (`importer.js:433-436`) | Đọc giá trị ô ngày trực tiếp thành ISO trước `sheet_to_json` (R3) |
| F-03 | cao | Gộp bản ghi ghi đè giá trị có sẵn bằng `""`/`0` khi file thiếu cột | `declarationsImportService.ts:394-414`; `dataImporterFileCommit.js:25-41` | (f): `cong_ty=""`, `mst=""`, `num_items=0`; KPI 1,6 → 0,8 | Giảm điểm mục hàng, mất MST/công ty | QĐ-2: giá trị rỗng/0 không ghi đè (R2) |
| F-04 | cao | Số tờ khai là ô số 12 chữ số → chuỗi `1.05123E+11` → khóa rác vẫn được nhận | `dataImporterWorkbookParser.js:18`; `legacy-normalizers.ts:35-55`; `storeCoreHelpers.js:29-45` | `"1.05123E+11"` → `so_tk=00010512311`, khóa `00010512311_` | Thêm tờ khai rác, đếm KPI; tờ khai thật không gộp được | Ghi chuỗi số nguyên đầy đủ khi đọc ô (R3); từ chối số TK < 11 chữ số hoặc dạng mũ (R4) |
| F-05 | trung | Kết quả phụ thuộc thứ tự nhập; số giấy phép giữ giá trị > 0 đầu tiên | `declarationsImportService.ts:394-425`, `:555-580` | (a) KPI 1,4 vs (b) 1,6; (g) `licenses` giữ 5 sau khi ECUS báo 2; (i) MST nguồn sau thắng | KPI khác nhau tùy ai nhập trước | QĐ-2; mặc định chỉ sửa ghi đè rỗng (R2), ghi rõ quy tắc còn lại |
| F-06 | trung | `detectDateOrder` đoán 1 lần cho cả file; ô ngày Excel cũng được đếm; không báo người dùng | `importer.js:215-288`; `excelImportParsing.ts:118` | C: `["05/07/2026","7/15/26"]` → `mdy` → `2026-05-07`, `2026-07-15` | Dòng văn bản dd/mm vào sai tháng | Sau R3 ô ngày không còn bỏ phiếu; hiện cảnh báo khi chọn mm/dd (R3.4, QĐ-3) |
| F-07 | trung | `isExportByNumber`/`isImportByNumber` dùng `\\d` nên luôn sai → tự gán nhân viên coi tờ khai xuất là nhập nếu loại hình ngoài danh sách | `storeRuntime.js:869`, `:877`; dùng ở `importer.js:433` | `isExportDecl("30512345678","")` → `false`; với `"B11"` → `true` | Gán người phụ trách nhập thay vì xuất → KPI nhân viên sai | Sửa regex thành `\d` (R5.2) |
| F-08 | trung | Cột "Nhân viên", "Tổ đội" trong Excel bị bỏ qua do chuỗi khóa bị lỗi mã hóa (mojibake) trên đĩa | `importer.js:333`, `:335` (file chứa `"NhÃ¢n viÃªn"`, đã kiểm bằng `node`) | File có "Nhân viên"=Lan → `nhan_vien=""` | Nhân viên khai trong file bị mất; chỉ còn tự gán theo MST | Đọc 2 cột qua `pick` với tên đúng (R5.1) |
| F-09 | trung | Gán MST: ô ngày mặc định, `dd.mm.yyyy`, năm 2 số → rỗng, lặng lẽ dùng ngày áp dụng mặc định | `importSheet.js:47-80`; `useMSTAssignmentImportSaveWorkspace.js:73-74` | `"7/5/26"`, `"05.07.2026"`, `"05/07/26"` → `""` | Kỳ hiệu lực phân công sai → tự gán nhân viên sai | Dùng chung bước đọc ô ngày (R3) và mở rộng `toISO` (R7.1) |
| F-10 | trung | Không kiểm MST 10/13 số ở import Gán MST và Đại lý HQ; ô số làm mất số 0 đầu | `rowIdentity.js:1-8`; `HQAgencyManager.tsx:709`; đối chiếu `mstListCodec.ts:2` | `"123"`, `"101234567"` (9 số), `"01012345678"` (11 số) đều được nhận | MST sai không khớp tờ khai → không tự gán nhân viên | QĐ-4: bỏ dòng sai và báo số dòng (R7.2, R7.3) |
| F-11 | trung | Server `toIsoDate`: dự phòng `toISOString` lệch −1 ngày; nhận số serial và ngày không tồn tại | `legacy-normalizers.ts:77-80`, `:125-130` | `"Jul 5 2026"` → `2026-07-04`; `45843` → `"+045842-12"`; `"2026-13-05"`, `"31/02/2026"` được nhận | Chỉ khi truy vấn ECUS tùy biến trả chuỗi/số hoặc gọi API trực tiếp | Hàm ngày riêng cho import, chặt hơn (R4.1) |
| F-12 | trung | File mẫu: ví dụ ngày mơ hồ `07/05/2026`, không ghi định dạng; số TK 11 số; Nhánh `"1"` | `importTemplate.ts:15-27` | Đọc code | Dẫn người dùng tạo F-01 | Sửa ví dụ và thêm sheet hướng dẫn (R6) |
| F-13 | thấp | Trùng khóa trong cùng 1 file: dòng sau ghi đè lặng lẽ, đếm `imported=1, updated=1` | `declarationsImportPlan.ts:127-196` | (h) | Không đếm 2 lần; người dùng không biết dòng nào bị bỏ | Hoãn (Notes trong tasks.md) |
| F-14 | thấp | Ô serial không định dạng → báo lỗi "sai định dạng (dd/mm/yyyy)" không kèm giá trị gốc | `declarationsImportPlan.ts:57`; `dataImporterFileCommit.js:28` | `"46208"` → `date=""` → `invalid_date` | Dòng bị bỏ, khó sửa | Hoãn |
| F-15 | thấp | Server `resolveIsExport` so `^30\d{10}$` với số TK 11 số nên không bao giờ khớp | `declarationsImportService.ts:699-703` | `"305123456780"` + loại hình `XYZ` → `is_export=false` | KPI không dùng trường này (KPI dùng `packages/domain/src/reportingLegacySupport.js:132-160`) | Hoãn |
| F-16 | thấp | `preferMonthFirst` của cấu hình ECUS áp cho cả import file | `declarationsImportPlan.ts:94` | Hiện vô hại vì wizard gửi ISO | Không | Hoãn |
| F-17 | thấp | Export Gán MST ghi ngày `yyyy-mm-dd`; tên file export lấy ngày UTC | `exportDataset.js:59-60`; `TeamManager.tsx:375`; `useDataImporterSelectionBulkActions.js:76` | Đọc code; tên file trước 07:00 mang ngày hôm trước (suy luận, chưa chạy thử) | Không | Đổi export MST sang dd/mm/yyyy (R7.4) |
| F-18 | thấp | ECUS lệch −1 ngày nếu `connection.options.useUTC=false` | `legacy-normalizers.ts:62-71`; `sqlBridge.js:29-35` | Mô phỏng `new Date(2026,6,5)` → `2026-07-04`; chưa xác minh trên ECUS thật | Có nếu cấu hình như vậy | Hoãn, ghi chú vận hành |

Số phát hiện: cao 4, trung 8, thấp 6.

Hành vi đã kiểm và đúng: gộp hậu tố 12 số; tờ khai đã rà soát giữ dữ liệu; chuỗi ngày văn bản các dạng phổ biến; ô có định dạng `dd/mm/yyyy` (kể cả có giờ); ngày ECUS với cấu hình mặc định; hiển thị `dd/mm/yyyy` trên UI.

## 3. Bảng kết quả chạy thử ngày

Ngày mong đợi: 2026-07-05. File `.xlsx` thật, mỗi kiểu ô một file; "server" là `mapImportedDeclaration(toFileImportPayloadRow(...))`.

| Ô Excel | Chuỗi `sheet_to_json(raw:false)` | `detectDateOrder` | Frontend `date` | Server `date` |
|---|---|---|---|---|
| Văn bản `05/07/2026` | `05/07/2026` | dmy | 2026-07-05 | 2026-07-05 |
| Văn bản `5/7/2026` | `5/7/2026` | dmy | 2026-07-05 | 2026-07-05 |
| Văn bản `05-07-2026` | `05-07-2026` | dmy | 2026-07-05 | 2026-07-05 |
| Văn bản `05.07.2026` | `05.07.2026` | dmy | 2026-07-05 | 2026-07-05 |
| Văn bản `2026-07-05` | `2026-07-05` | dmy | 2026-07-05 | 2026-07-05 |
| Văn bản `05/07/2026 08:30` | `05/07/2026 08:30` | dmy | 2026-07-05 | 2026-07-05 |
| Văn bản `05/07/26` | `05/07/26` | dmy | 2026-07-05 | 2026-07-05 |
| Văn bản `15/07/2026` | `15/07/2026` | dmy | 2026-07-15 | 2026-07-15 |
| Ô ngày, định dạng `dd/mm/yyyy` | `05/07/2026` | dmy | 2026-07-05 | 2026-07-05 |
| Ô ngày, định dạng mặc định (numFmt 14) | `7/5/26` | dmy | **2026-05-07** | **2026-05-07** |
| Ô ngày, định dạng `m/d/yyyy` | `7/5/2026` | dmy | **2026-05-07** | **2026-05-07** |
| Ô số serial, General | `46208` | dmy | rỗng | dòng lỗi `invalid_date` |
| Ô ngày+giờ `dd/mm/yyyy hh:mm` | `05/07/2026 08:29` | dmy | 2026-07-05 | 2026-07-05 |
| Ô Date (`t:'d'`) có định dạng `dd/mm/yyyy` | `05/07/2026` | dmy | 2026-07-05 | 2026-07-05 |
| Ô Date (`t:'d'`) không định dạng | `7/5/26` | dmy | **2026-05-07** | **2026-05-07** |

Đoán theo cả file:

| File | Chuỗi đọc được | Kết quả đoán | Ngày ra |
|---|---|---|---|
| A: 2 ô ngày mặc định, ngày ≤ 12 (05/07, 06/03) | `7/5/26`, `6/3/26` | dmy | **2026-05-07, 2026-03-06** (sai cả 2) |
| B: 2 ô ngày mặc định, có ngày 15/07 | `7/5/26`, `7/15/26` | mdy | 2026-07-05, 2026-07-15 |
| C: văn bản `05/07/2026` + ô ngày mặc định 15/07 | `05/07/2026`, `7/15/26` | mdy | **2026-05-07**, 2026-07-15 |
| D: văn bản dd/mm, ngày ≤ 12 | `05/07/2026`, `03/06/2026` | dmy | 2026-07-05, 2026-06-03 |
| E: văn bản `13/07`, `07/14`, `05/07` | — | dmy | 2026-07-13, 2026-07-14, 2026-07-05 |

Server `toIsoDate` gọi trực tiếp (`preferMonthFirst=false` trừ khi ghi):

| Đầu vào | Kết quả |
|---|---|
| `05/07/2026`, `5/7/2026`, `05-07-2026`, `05.07.2026`, `2026/07/05`, `05/07/2026 08:30`, `05/07/26` | 2026-07-05 |
| `7/15/26` | rỗng (frontend: 2026-07-15) |
| `7/15/26`, `preferMonthFirst=true` | 2026-07-15 |
| `2026-13-05` | `2026-13-05` (frontend: 2026-05-13) |
| `31/02/2026` | `2026-02-31` (frontend giống) |
| `45843`, `"45843"` | `+045842-12` (frontend: rỗng) |
| `Jul 5 2026` | **2026-07-04** |
| `2026-07-05T00:00:00+07:00` | 2026-07-05 |
| `Date` 2026-07-05T00:00Z (ECUS mặc định) | 2026-07-05 |
| `Date` local 2026-07-05 00:00 (+07) | **2026-07-04** |

Gán MST (`toISO` của `importSheet.js` sau `sheet_to_json(raw:false)`):

| Ô | Chuỗi | `toISO` |
|---|---|---|
| Văn bản `05/07/2026`, `5/7/2026`, `2026-07-05`, `15/07/2026` | giữ nguyên | đúng |
| Ô ngày mặc định 05/07, 15/07 | `7/5/26`, `7/15/26` | rỗng |
| Ô ngày `dd/mm/yyyy` | `05/07/2026` | 2026-07-05 |
| Văn bản `05.07.2026`, `05/07/26` | giữ nguyên | rỗng |

## 4. Luồng khóa tờ khai qua 2 nguồn

```mermaid
flowchart LR
  E[ECUS SQL<br/>DEFAULT_ECUS_QUERY<br/>so_tk 12 số, KHÔNG có nhánh] --> M
  X[Excel .xlsx] --> P[parseDataImporterWorkbookSync<br/>sheet_to_json raw:false] --> R[mapRow<br/>detectDateOrder cả file] --> F[toFileImportRow<br/>so_tk = so_tk_full, nhanh, date ISO] --> M
  M[mapImportedDeclaration<br/>key = 11 số đầu + '_' + nhánh] --> L{workingByKey có key?}
  L -- không --> I[insert bản ghi mới]
  L -- có --> G[mergeDeclarationRows<br/>nguồn sau ghi đè; hậu tố lớn nhất thắng<br/>reviewed: chỉ nâng hậu tố]
  I --> K[KPI buildReportData<br/>đếm mỗi bản ghi 1 lần, không gộp theo 11 số]
  G --> K
```

Ví dụ: ECUS `105123456780` → khóa `10512345678_`. Excel cùng số với Nhánh `1` → khóa `10512345678_1` → nhánh "không" → bản ghi thứ 2 → KPI đếm 2 lần.

## 5. Quyết định cần người dùng chốt

| Mã | Câu hỏi | Phương án | Khuyến nghị (mặc định trong tasks.md) |
|---|---|---|---|
| QĐ-1 | Xử lý lệch nhánh giữa ECUS và Excel | A: khi không thấy khóa đúng, gộp vào bản ghi cùng 11 số nếu một bên nhánh rỗng và chỉ có đúng 1 ứng viên; B: chỉ cảnh báo ở bước Kiểm tra, người dùng tự xử lý bằng công cụ trùng 11 số; C: bỏ nhánh khỏi khóa (đổi khóa toàn hệ thống, cần migration) | **A**. Có nhiều hơn 1 ứng viên thì giữ hành vi cũ (tạo mới). Dữ liệu đã trùng trong DB xử lý bằng công cụ trùng 11 số có sẵn. |
| QĐ-2 | Nguồn nào thắng khi 2 nguồn khác dữ liệu | A: giữ "nguồn sau thắng" nhưng giá trị rỗng/0 không ghi đè giá trị có sẵn; B: ECUS thắng với trường nghiệp vụ (ngày, MST, công ty, loại hình, mục hàng, giấy phép), Excel chỉ điền chỗ trống và nhân viên/tổ/đại lý; C: giữ nguyên | **A** (thay đổi nhỏ, sửa ngay F-03). B làm kết quả không phụ thuộc thứ tự nhưng cần chốt nghiệp vụ, để spec sau. |
| QĐ-3 | Định dạng ngày văn bản khi import | A: giữ tự đoán theo file nhưng ô ngày Excel đọc theo giá trị (không bỏ phiếu); hiện cảnh báo khi hệ thống chọn mm/dd; B: luôn dd/mm/yyyy, bỏ mm/dd; C: cho người dùng chọn định dạng trong wizard | **A** |
| QĐ-4 | MST sai độ dài ở import Gán MST và Đại lý HQ | A: bỏ dòng và báo danh sách MST bị bỏ; B: vẫn nhận, chỉ cảnh báo; C: tự thêm số 0 cho MST 9 số | **A**. Import tờ khai không chặn theo MST (ngoài phạm vi). |
| QĐ-5 | Số tờ khai < 11 chữ số hoặc dạng số mũ (`E+`) | A: báo lỗi dòng `invalid_so_tk`, không nhập; B: giữ hành vi cũ (thêm số 0) | **A**, chỉ áp cho Nguồn Excel. ECUS luôn trả số 12 chữ số; nhiều test server hiện dùng số ngắn (`'12345'` ở `tests/server-v4/postgresDeclarationsRoute.test.js:190`, `'1234'` ở `declarationsImportJobStepProgress.test.js:30`) nên áp cho ECUS sẽ phải sửa nhiều fixture. |
