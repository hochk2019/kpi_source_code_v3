# Requirements Document

## Introduction

Tính năng **import-dates-and-dedup** sửa các lỗi đã xác minh trong `review.md` của cùng thư mục: tờ khai bị đếm KPI 2 lần khi ECUS và Excel lệch nhánh, dữ liệu có sẵn bị ghi đè bằng giá trị rỗng khi file Excel thiếu cột, ô ngày Excel định dạng mặc định bị đọc đảo ngày/tháng, số tờ khai dạng số bị đọc thành số mũ, và các lỗi đọc file ở luồng Gán MST và Đại lý HQ. Phương án nghiệp vụ dùng mặc định theo mục "Quyết định cần người dùng chốt" của `review.md` (QĐ-1 A, QĐ-2 A, QĐ-3 A, QĐ-4 A, QĐ-5 A).

Ngoài phạm vi: đổi định dạng khóa tờ khai `${so_tk}_${nhanh}` trên toàn hệ thống, dọn dữ liệu trùng đã có trong DB (dùng công cụ trùng 11 số có sẵn), quy tắc "ECUS thắng" (QĐ-2 B), kiểm MST khi import tờ khai, cảnh báo trùng trong cùng file (F-13), thông điệp lỗi kèm giá trị gốc (F-14), `resolveIsExport` phía server (F-15), cấu hình `useUTC` của ECUS (F-18).

## Glossary

- **Import_Pipeline**: Chuỗi xử lý server `buildDeclarationImportPlan` (`server-v4/src/modules/declarations/declarationsImportPlan.ts`) và `mergeDeclarationRows` (`declarationsImportService.ts`) dùng chung cho Nguồn ECUS và Nguồn Excel.
- **Khóa tờ khai**: Chuỗi `${so_tk}_${nhanh}`, trong đó `so_tk` là 11 chữ số đầu của số tờ khai và `nhanh` là mã nhánh (có thể rỗng).
- **Số 11**: 11 chữ số đầu của số tờ khai (`so_tk`).
- **Ứng viên lệch nhánh**: Bản ghi có cùng Số 11 với hàng đang nhập, khác Khóa tờ khai, và một trong hai bên có nhánh rỗng.
- **Workbook_Parser**: Hàm `parseDataImporterWorkbookSync` (`src/components/dataImporter/dataImporterWorkbookParser.js`) đọc sheet đầu tiên của file Excel thành mảng dòng; chạy trong worker hoặc trực tiếp.
- **Ô ngày Excel**: Ô kiểu số có định dạng ngày (ví dụ numFmt 14, `dd/mm/yyyy`) hoặc ô kiểu `d` của thư viện `xlsx`.
- **Import_Wizard**: Luồng nhập trong tab "Nhập dữ liệu" của trang "Nhập liệu tờ khai".
- **MST hợp lệ**: Chuỗi chỉ gồm chữ số sau khi bỏ ký tự không phải số, dài đúng 10 hoặc 13 chữ số.
- **Import_Gán_MST**: Chức năng nhập file Excel ở trang Gán MST (`useMSTAssignmentImportSaveWorkspace.js`).
- **Import_Đại_lý_HQ**: Chức năng nhập file Excel ở trang Đại lý HQ (`HQAgencyManager.tsx`).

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

**User Story:** Là người quản lý dữ liệu, tôi muốn server từ chối ngày và số tờ khai không hợp lệ khi nhập, để không lưu bản ghi rác.

#### Acceptance Criteria

1. WHEN Import_Pipeline chuẩn hóa ngày của hàng nhập, THE Import_Pipeline SHALL trả chuỗi rỗng cho giá trị kiểu số, chuỗi chỉ gồm chữ số, và ngày không tồn tại (tháng ngoài 1–12 hoặc ngày vượt số ngày của tháng), và SHALL dùng phần ngày theo giờ địa phương thay cho `toISOString` ở nhánh parse dự phòng.
2. IF hàng của Nguồn Excel có số tờ khai ít hơn 11 chữ số hoặc chứa ký hiệu số mũ (một chữ số, tiếp theo `E` hoặc `e`, tiếp theo `+` hoặc `-`), THEN THE Import_Pipeline SHALL bỏ hàng đó và ghi issue `code = 'invalid_so_tk'` với thông điệp "Số tờ khai không hợp lệ (cần 11 hoặc 12 chữ số)."; THE Import_Pipeline SHALL giữ hành vi hiện tại cho Nguồn ECUS.
3. THE Import_Wizard SHALL nhận `invalid_so_tk` là một mã issue hợp lệ trong kiểu dữ liệu xem trước.
4. THE API v4 SHALL giữ nguyên hành vi của `toIsoDate` dùng khi đọc dữ liệu đã lưu và quy tắc KPI.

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

**User Story:** Là người quản lý phân công, tôi muốn file Gán MST và Đại lý HQ được đọc đúng ngày và chỉ nhận MST hợp lệ, để tự gán nhân viên theo MST chạy đúng.

#### Acceptance Criteria

1. WHEN Import_Gán_MST chuẩn hóa ngày bằng `toISO`, THE Import_Gán_MST SHALL nhận thêm dạng `dd.mm.yyyy` và năm 2 chữ số (`dd/mm/yy`, năm < 70 → 20yy, năm ≥ 70 → 19yy).
2. WHEN Import_Gán_MST đọc file, THE Import_Gán_MST SHALL đọc ô theo Requirement 3 và bỏ các dòng không có MST hợp lệ, rồi thông báo số dòng bị bỏ kèm tối đa 5 MST đầu tiên bị bỏ.
3. WHEN Import_Đại_lý_HQ đọc file, THE Import_Đại_lý_HQ SHALL bỏ các dòng không có MST hợp lệ và thông báo số dòng bị bỏ.
4. WHEN Gán MST xuất file Excel, THE Import_Gán_MST SHALL ghi cột "Áp dụng từ ngày" và "Đến hết ngày" dạng `dd/mm/yyyy`.
