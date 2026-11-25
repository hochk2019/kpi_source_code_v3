# Requirements Document

## Introduction

Tính năng **import-dates-and-dedup** sửa các lỗi đã xác minh trong `review.md` của cùng thư mục: tờ khai bị đếm KPI 2 lần khi ECUS và Excel lệch nhánh, dữ liệu có sẵn bị ghi đè bằng giá trị rỗng khi file Excel thiếu cột, ô ngày Excel định dạng mặc định bị đọc đảo ngày/tháng, số tờ khai dạng số bị đọc thành số mũ, và các lỗi đọc file ở luồng Gán MST và Đại lý HQ. Phương án nghiệp vụ theo mục "Quyết định đã chốt" của `review.md`: QĐ-1 A, QĐ-2 A (đã chốt), QĐ-3 A, QĐ-4 (vẫn nhập MST nghi sai và cảnh báo, không bỏ dòng), QĐ-5 A mở rộng (tự chuẩn hóa số tờ khai kèm cảnh báo, không chuẩn hóa được thì báo lỗi).

Ngoài phạm vi: đổi định dạng khóa tờ khai `${so_tk}_${nhanh}` trên toàn hệ thống, dọn dữ liệu trùng đã có trong DB (dùng công cụ trùng 11 số có sẵn), quy tắc "ECUS thắng" (QĐ-2 B, không làm), kiểm MST khi import tờ khai, kiểm tiền tố `10`/`30` của số tờ khai, hỏi xác nhận MST khi lưu từng dòng ở Gán MST và Đại lý HQ, cảnh báo trùng trong cùng file (F-13), thông điệp lỗi ngày kèm giá trị gốc (F-14), `resolveIsExport` phía server (F-15), cấu hình `useUTC` của ECUS (F-18).

## Glossary

- **Import_Pipeline**: Chuỗi xử lý server `buildDeclarationImportPlan` (`server-v4/src/modules/declarations/declarationsImportPlan.ts`) và `mergeDeclarationRows` (`declarationsImportService.ts`) dùng chung cho Nguồn ECUS và Nguồn Excel.
- **Khóa tờ khai**: Chuỗi `${so_tk}_${nhanh}`, trong đó `so_tk` là 11 chữ số đầu của số tờ khai và `nhanh` là mã nhánh (có thể rỗng).
- **Số 11**: 11 chữ số đầu của số tờ khai (`so_tk`).
- **Số tờ khai chuẩn**: Chuỗi chỉ gồm 11 hoặc 12 chữ số. Số tờ khai thật bắt đầu bằng `10` (nhập) hoặc `30` (xuất) theo quy tắc trong code, không bắt đầu bằng 0.
- **Ứng viên lệch nhánh**: Bản ghi có cùng Số 11 với hàng đang nhập, khác Khóa tờ khai, và một trong hai bên có nhánh rỗng.
- **Workbook_Parser**: Hàm `parseDataImporterWorkbookSync` (`src/components/dataImporter/dataImporterWorkbookParser.js`) đọc sheet đầu tiên của file Excel thành mảng dòng; chạy trong worker hoặc trực tiếp.
- **Ô ngày Excel**: Ô kiểu số có định dạng ngày (ví dụ numFmt 14, `dd/mm/yyyy`) hoặc ô kiểu `d` của thư viện `xlsx`.
- **Import_Wizard**: Luồng nhập trong tab "Nhập dữ liệu" của trang "Nhập liệu tờ khai".
- **Bước Kiểm tra**: Bước thứ 2 của Import_Wizard (`ImportReviewStep.tsx`), hiển thị kết quả xem trước trước khi xác nhận nhập.
- **Lỗi dòng**: Issue xem trước có `severity = 'error'`; dòng bị bỏ, không được nhập.
- **Cảnh báo nhập**: Issue xem trước có `severity = 'warning'`; dòng vẫn được nhập.
- **MST_Classifier**: Hàm `classifyMst(raw)` (`src/lib/mstValidation.js`) trả `{ normalized, kind, leadingZeroLost }` với `kind` thuộc `'empty' | 'mst10' | 'branch13' | 'no_tax_code' | 'invalid'`.
- **MST hợp lệ**: Giá trị mà MST_Classifier trả `kind` là `'mst10'` (10 chữ số), `'branch13'` (13 chữ số, MST chi nhánh) hoặc `'no_tax_code'` (`9999999999998`).
- **MST nghi sai**: Giá trị mà MST_Classifier trả `kind = 'invalid'`, hoặc giá trị 9 chữ số (`leadingZeroLost = true`).
- **Import_Gán_MST**: Chức năng nhập file Excel ở trang Gán MST (`useMSTAssignmentImportSaveWorkspace.js`).
- **Import_Đại_lý_HQ**: Chức năng nhập file Excel ở trang Đại lý HQ (`HQAgencyManager.tsx`).
- **Danh_sách_MST_ECUS**: Hàm `parseMstList` (`src/components/importWorkspace/settings/mstListCodec.ts`) tách danh sách MST nhập tay ở cấu hình ECUS và Nguồn ECUS.

## Requirements

### Requirement 1: Gộp tờ khai lệch nhánh giữa hai nguồn

**User Story:** Là người theo dõi KPI, tôi muốn một tờ khai nhập từ ECUS và từ Excel chỉ tạo một bản ghi dù một nguồn không có nhánh, để KPI không bị đếm 2 lần.

#### Acceptance Criteria

1. WHEN Import_Pipeline xử lý một hàng có Khóa tờ khai chưa tồn tại và có đúng một Ứng viên lệch nhánh (trong dữ liệu đã lưu hoặc trong các hàng trước của cùng lượt nhập), THE Import_Pipeline SHALL gộp hàng đó vào Ứng viên lệch nhánh theo quy tắc gộp hiện hành, giữ nguyên Khóa tờ khai, `nhanh`, `id` và `declaration_id` của ứng viên.
2. IF có từ hai Ứng viên lệch nhánh trở lên, THEN THE Import_Pipeline SHALL tạo bản ghi mới như hành vi hiện tại.
3. WHILE cả hàng đang nhập và bản ghi cùng Số 11 đều có nhánh khác rỗng và khác nhau, THE Import_Pipeline SHALL coi chúng là hai tờ khai khác nhau.
4. WHEN hàng được gộp vào Ứng viên lệch nhánh, THE Import_Pipeline SHALL trả hàng đó trong bản xem trước với `status = 'existing'` và đếm vào `updated`, `unchanged` hoặc `reviewLocked` như hàng cùng khóa.
5. THE Import_Pipeline SHALL áp dụng tiêu chí 1 đến 4 như nhau cho Nguồn ECUS và Nguồn Excel.

### Requirement 2: Giá trị rỗng không ghi đè dữ liệu có sẵn

**User Story:** Là nhân viên nhập liệu, tôi muốn file Excel thiếu cột không xóa dữ liệu ECUS đã có, để điểm KPI mục hàng và thông tin doanh nghiệp không bị mất.

#### Acceptance Criteria

1. WHEN Import_Pipeline gộp hàng nhập vào bản ghi có sẵn và giá trị nhập của một trường trong nhóm `mst`, `tax_code`, `cong_ty`, `company_name`, `loai_hinh`, `customs_type_code`, `ma_loai_hinh` là chuỗi rỗng sau khi bỏ khoảng trắng, THE Import_Pipeline SHALL giữ giá trị khác rỗng đang có của trường đó.
2. WHEN Import_Pipeline gộp hàng nhập vào bản ghi có sẵn và giá trị nhập của một trường trong nhóm `num_items`, `item_count`, `muc_hang` không phải số nguyên dương, THE Import_Pipeline SHALL giữ giá trị số nguyên dương đang có của trường đó.
3. THE Import_Pipeline SHALL giữ nguyên các quy tắc gộp khác: nguồn sau thắng với giá trị khác rỗng, nâng hậu tố lớn nhất, Khóa rà soát, điền nhân viên/tổ/đại lý khi trống, giữ số giấy phép dương đầu tiên.
4. THE Import_Pipeline SHALL áp dụng tiêu chí 1 đến 3 như nhau cho mọi thứ tự nhập ECUS và Excel theo QĐ-2 A (đã chốt): giá trị khác rỗng của nguồn nhập sau thắng; với các trường thuộc tiêu chí 1 và 2, giá trị rỗng hoặc 0 của nguồn nhập sau chỉ được ghi khi trường đang rỗng hoặc 0.

### Requirement 3: Đọc ô Excel theo giá trị

**User Story:** Là nhân viên nhập liệu, tôi muốn ô ngày và ô số trong file Excel được đọc đúng giá trị, để ngày tờ khai và số tờ khai không bị đảo hoặc biến thành số mũ.

#### Acceptance Criteria

1. WHEN Workbook_Parser đọc một ô kiểu số có định dạng ngày, THE Workbook_Parser SHALL trả chuỗi `yyyy-mm-dd` tính từ phần ngày của giá trị serial, không phụ thuộc múi giờ máy (ví dụ ô 2026-07-05 định dạng numFmt 14 → `2026-07-05`).
2. THE Workbook_Parser SHALL tính ngày của Ô ngày Excel từ giá trị serial và mã định dạng ô (`xlsx.read` với `cellNF: true`), không qua đối tượng `Date` do tùy chọn `cellDates` tạo ra (tùy chọn này lệch về ngày hôm trước trên máy UTC+7, xem `review.md` câu 2).
3. WHEN Workbook_Parser đọc một ô kiểu số nguyên có định dạng General hoặc không có định dạng, THE Workbook_Parser SHALL trả đủ các chữ số của giá trị (ví dụ `105123456780` → `"105123456780"`).
4. THE Workbook_Parser SHALL giữ nguyên chuỗi hiển thị của ô văn bản và của ô số không thuộc tiêu chí 1 đến 3.
5. WHEN `detectDateOrder` trả `'mdy'` cho các dòng của file đang chọn, THE Import_Wizard SHALL hiển thị cảnh báo tiếng Việt ở khối thông tin file của Nguồn Excel cho biết hệ thống hiểu ngày dạng tháng/ngày/năm.
6. THE Workbook_Parser SHALL cho cùng kết quả ở đường chạy worker và đường chạy trực tiếp.

### Requirement 4: Server kiểm chặt ngày và số tờ khai khi nhập

**User Story:** Là người quản lý dữ liệu, tôi muốn server từ chối ngày và số tờ khai không hợp lệ khi nhập, tự sửa số tờ khai khi sửa được và báo cho tôi biết, để không lưu bản ghi rác và không mất dòng chỉ vì sai định dạng nhỏ.

#### Acceptance Criteria

1. WHEN Import_Pipeline chuẩn hóa ngày của hàng nhập, THE Import_Pipeline SHALL trả chuỗi rỗng cho giá trị kiểu số, chuỗi chỉ gồm chữ số, và ngày không tồn tại (tháng ngoài 1–12 hoặc ngày vượt số ngày của tháng), và SHALL dùng phần ngày theo giờ địa phương thay cho `toISOString` ở nhánh parse dự phòng.
2. IF số tờ khai của hàng Nguồn Excel không chuyển được về Số tờ khai chuẩn theo tiêu chí 5 (chứa chữ hoặc ký hiệu số mũ, chứa ký tự khác chữ số/khoảng trắng/dấu chấm/dấu gạch, hoặc số chữ số khác 11 và 12), THEN THE Import_Pipeline SHALL bỏ hàng đó và ghi issue `code = 'invalid_so_tk'` với thông điệp kèm giá trị gốc, ví dụ `Số tờ khai "1.05123E+11" không hợp lệ (cần 11 hoặc 12 chữ số, không có chữ hoặc dạng số mũ).`; THE Import_Pipeline SHALL giữ hành vi hiện tại cho Nguồn ECUS.
3. THE Import_Wizard SHALL nhận `invalid_so_tk` là một mã issue hợp lệ trong kiểu dữ liệu xem trước.
4. THE API v4 SHALL giữ nguyên hành vi của `toIsoDate` dùng khi đọc dữ liệu đã lưu và quy tắc KPI.
5. WHEN số tờ khai của hàng Nguồn Excel chỉ gồm chữ số, khoảng trắng, dấu chấm, dấu gạch, còn đúng 11 hoặc 12 chữ số sau khi bỏ các ký tự đó, và chuỗi chữ số khác chuỗi gốc đã bỏ khoảng trắng hai đầu, THE Import_Pipeline SHALL dùng chuỗi chữ số làm số tờ khai, vẫn nhập hàng, và ghi issue `code = 'so_tk_normalized'` với thông điệp `Số tờ khai "<giá trị gốc>" đã được chuyển thành <giá trị chuẩn>.` (ví dụ `"105 123 456 780"` → `105123456780`).
6. THE Import_Pipeline SHALL không tự thêm số 0 đầu cho số tờ khai Nguồn Excel, vì Số tờ khai chuẩn không bắt đầu bằng 0; số tờ khai 11 chữ số được nhận như hiện tại.
7. THE Import_Wizard SHALL nhận `so_tk_normalized` là một mã issue hợp lệ trong kiểu dữ liệu xem trước.

### Requirement 5: Map dòng Excel tờ khai ở frontend

**User Story:** Là nhân viên nhập liệu, tôi muốn cột Nhân viên, Tổ đội trong file được đọc và tờ khai xuất được nhận đúng, để KPI tính đúng người.

#### Acceptance Criteria

1. WHEN `mapRow` đọc một dòng có cột "Nhân viên", "Nhan vien" hoặc `nhan_vien`, THE Import_Wizard SHALL dùng giá trị đó làm `nhan_vien`; WHEN dòng có cột "Tổ đội", "To doi" hoặc `team`, THE Import_Wizard SHALL dùng giá trị đó làm `team`.
2. WHEN `isExportDecl` nhận số tờ khai bắt đầu bằng `30` theo sau 9 hoặc 10 chữ số, THE Import_Wizard SHALL coi tờ khai là tờ khai xuất; WHEN số tờ khai bắt đầu bằng `10` theo sau 9 hoặc 10 chữ số, THE Import_Wizard SHALL coi là tờ khai nhập.

### Requirement 6: File mẫu nhập tờ khai

**User Story:** Là nhân viên nhập liệu, tôi muốn file mẫu chỉ rõ định dạng, để tạo file không gây trùng và không đảo ngày.

#### Acceptance Criteria

1. THE Import_Wizard SHALL tạo file mẫu có dòng ví dụ với số tờ khai đủ 12 chữ số, Nhánh rỗng và ngày `15/07/2026`.
2. THE Import_Wizard SHALL thêm vào file mẫu sheet "Huong dan" ghi: ngày nhập dạng văn bản dd/mm/yyyy hoặc ô ngày Excel; số tờ khai nhập đủ 12 chữ số dạng văn bản; để trống Nhánh khi không có nhánh.
3. THE Import_Wizard SHALL giữ nguyên danh sách và thứ tự header của sheet dữ liệu.

### Requirement 7: Import Gán MST và Đại lý HQ

**User Story:** Là người quản lý phân công, tôi muốn file Gán MST và Đại lý HQ được đọc đúng ngày và MST, và được báo khi MST nghi sai, để tự gán nhân viên theo MST chạy đúng mà không mất dòng.

#### Acceptance Criteria

1. WHEN Import_Gán_MST chuẩn hóa ngày bằng `toISO`, THE Import_Gán_MST SHALL nhận thêm dạng `dd.mm.yyyy` và năm 2 chữ số (`dd/mm/yy`, năm < 70 → 20yy, năm ≥ 70 → 19yy).
2. WHEN Import_Gán_MST đọc file, THE Import_Gán_MST SHALL đọc ô theo Requirement 3, chuẩn hóa MST bằng MST_Classifier, giữ mọi dòng có MST khác `'empty'` trong bảng chưa lưu, và cảnh báo MST theo Requirement 8.
3. WHEN Import_Đại_lý_HQ đọc file, THE Import_Đại_lý_HQ SHALL đọc ô theo Requirement 3, chuẩn hóa MST bằng MST_Classifier, giữ mọi dòng có MST khác `'empty'` trong bảng chưa lưu, và cảnh báo MST theo Requirement 8.
4. WHEN Gán MST xuất file Excel, THE Import_Gán_MST SHALL ghi cột "Áp dụng từ ngày" và "Đến hết ngày" dạng `dd/mm/yyyy`.

### Requirement 8: Phân loại và cảnh báo MST

**User Story:** Là người quản lý phân công, tôi muốn hệ thống nhận đúng 3 dạng MST hợp lệ, tự sửa MST bị mất số 0 đầu và báo các MST nghi sai trước khi lưu, để tôi quyết định giữ hay sửa thay vì bị mất dòng.

#### Acceptance Criteria

1. WHEN MST_Classifier nhận một giá trị chỉ gồm chữ số, khoảng trắng, dấu chấm và dấu gạch, THE MST_Classifier SHALL bỏ các ký tự khác chữ số và trả `kind = 'no_tax_code'` cho `9999999999998`, `kind = 'mst10'` cho 10 chữ số, `kind = 'branch13'` cho các giá trị 13 chữ số còn lại, với `normalized` là chuỗi chữ số (ví dụ `0105817335-001` → `normalized = '0105817335001'`, `kind = 'branch13'`).
2. WHEN giá trị sau khi bỏ ký tự khác chữ số còn đúng 9 chữ số, THE MST_Classifier SHALL thêm một số 0 đầu và trả `kind = 'mst10'`, `leadingZeroLost = true` (ví dụ `700798384` → `0700798384`).
3. IF giá trị có chữ số và chứa ký tự khác chữ số/khoảng trắng/dấu chấm/dấu gạch, hoặc có số chữ số khác 9, 10 và 13, THEN THE MST_Classifier SHALL trả `kind = 'invalid'`, `leadingZeroLost = false`, với `normalized` là các chữ số của giá trị.
4. WHEN giá trị không có chữ số nào, THE MST_Classifier SHALL trả `kind = 'empty'`, `normalized = ''` và `leadingZeroLost = false`.
5. THE MST_Classifier SHALL coi MST chi nhánh 13 chữ số là một MST riêng và không rút về 10 chữ số MST gốc.
6. WHEN Import_Gán_MST hoặc Import_Đại_lý_HQ đọc file có MST nghi sai, THE Import_Gán_MST hoặc Import_Đại_lý_HQ SHALL giữ dòng với MST `normalized` và hiển thị thông báo "Cảnh báo MST" liệt kê số dòng trong file, giá trị gốc và lý do ("nghi sai định dạng" hoặc "→ <MST chuẩn> (đã thêm số 0 đầu)"), tối đa 10 dòng kèm số dòng còn lại.
7. WHEN người dùng bấm lưu toàn bảng ở Gán MST hoặc Đại lý HQ và có dòng mới hoặc dòng đã đổi MST mang MST nghi sai, THE Gán MST hoặc Đại lý HQ SHALL hiển thị hộp xác nhận tiêu đề "MST nghi sai định dạng" liệt kê các MST đó với nút "Vẫn lưu" và "Hủy".
8. IF người dùng chọn "Hủy" ở hộp xác nhận của tiêu chí 7, THEN THE Gán MST hoặc Đại lý HQ SHALL không lưu và giữ nguyên bảng đang sửa; WHEN người dùng chọn "Vẫn lưu", THE Gán MST hoặc Đại lý HQ SHALL lưu như khi không có cảnh báo.
9. WHERE MST của một dòng là `9999999999998`, THE bảng Gán MST và bảng Đại lý HQ SHALL hiển thị nhãn "Không có MST" cạnh giá trị MST.
10. THE Danh_sách_MST_ECUS SHALL phân loại từng giá trị bằng MST_Classifier, nhận giá trị `'mst10'` không có `leadingZeroLost`, `'branch13'` và `'no_tax_code'`, và tiếp tục báo lỗi chặn lưu cho mọi giá trị khác (gồm 9 chữ số, vì đây là ô nhập tay).

### Requirement 9: Bước Kiểm tra tách cảnh báo khỏi lỗi

**User Story:** Là người vận hành nhập liệu, tôi muốn bước Kiểm tra cho thấy riêng các dòng sẽ bị bỏ và các dòng vẫn được nhập nhưng đã bị hệ thống sửa, để tôi biết dữ liệu nào cần xem lại mà không bị chặn nhập.

#### Acceptance Criteria

1. THE Import_Pipeline SHALL gắn `severity = 'error'` cho mọi issue của dòng bị bỏ (`missing_so_tk`, `invalid_date`, `invalid_row`, `invalid_so_tk`) và `severity = 'warning'` cho issue `so_tk_normalized`.
2. THE Import_Pipeline SHALL trả `summary.warnings` bằng số dòng có Cảnh báo nhập; `summary.invalid` chỉ đếm Lỗi dòng; tổng `received = toInsert + toUpdate + unchanged + reviewLocked + invalid + filteredByTaxCode` giữ nguyên.
3. THE Import_Pipeline SHALL xếp Lỗi dòng trước Cảnh báo nhập (giữ thứ tự dòng trong mỗi nhóm) trước khi cắt danh sách issue theo giới hạn 1000.
4. WHEN bản xem trước có Cảnh báo nhập, THE Import_Wizard SHALL hiển thị ở Bước Kiểm tra mục "Cảnh báo" tách khỏi mục "Dòng lỗi", liệt kê tối đa 5 cảnh báo dạng `Dòng <số>: <thông điệp>` và có nút "Tải danh sách cảnh báo".
5. THE Import_Wizard SHALL không dùng Cảnh báo nhập để chặn nút sang bước tiếp theo; trạng thái nút chỉ phụ thuộc số dòng thêm mới và cập nhật như hiện tại.
6. WHEN `summary.warnings` lớn hơn 0, THE Import_Wizard SHALL hiển thị thêm thẻ số liệu "Cảnh báo" ở Bước Kiểm tra.
7. IF một issue xem trước không có trường `severity`, THEN THE Import_Wizard SHALL coi issue đó là Lỗi dòng.
