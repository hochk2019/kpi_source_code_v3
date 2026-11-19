# Requirements Document

## Introduction

Tính năng **import-area-redesign** thiết kế lại khu vực "Nhập liệu tờ khai" của frontend v4 và chốt các hợp đồng server liên quan. Requirement 1 và 2 ghi lại hành vi đã sửa ở task 1.1 và 1.2 (job đồng bộ ECUS luôn kết thúc, import file Excel ghi qua API v4) để làm hợp đồng hồi quy. Requirement 3 đến 9 mô tả phần thiết kế lại: một trang bốn tab, một wizard nhập dữ liệu dùng chung cho Nguồn Excel và Nguồn ECUS, lịch sử nhập lấy từ server, tab cấu hình nguồn ECUS, chuyển toàn bộ thao tác ghi trên danh sách sang API v4, yêu cầu giao diện và accessibility, và danh sách chức năng thừa cần gỡ bỏ.

Ngoài phạm vi: thay đổi quy tắc nghiệp vụ của pipeline nhập (`buildImportPlan`, `commitImportedDeclarations`, gộp Hậu tố tờ khai, Khóa rà soát), thay đổi ECUS bridge, và chuyển persistence production sang PostgreSQL (thuộc spec `v4-production-write-cutover`).

Quy ước đường dẫn: các đường dẫn bắt đầu bằng `/imports/...` trong tài liệu này là tương đối với `/api/v4/declarations`.

## Glossary

- **Import_Workspace**: Trang "Nhập liệu tờ khai" trên frontend, gồm đúng một tiêu đề h1 do `PageLayout` render và bốn tab "Danh sách tờ khai", "Nhập dữ liệu", "Lịch sử nhập", "Cấu hình nguồn".
- **Import_Wizard**: Luồng bốn bước trong tab "Nhập dữ liệu" (Chọn nguồn → Kiểm tra → Xác nhận → Kết quả), dùng chung cho Nguồn Excel và Nguồn ECUS.
- **Nguồn Excel**: File `.xlsx` hoặc `.xlsm` do người dùng tải lên; frontend đọc và chuẩn hóa hàng, kiểm tra qua `POST /api/v4/declarations/imports/file-preview` rồi ghi qua `POST /api/v4/declarations/imports/file-commit`.
- **Nguồn ECUS**: Cơ sở dữ liệu ECUS đọc theo cấu hình kết nối ECUS trên server; xem trước qua `POST /imports/ecus-preview` và ghi qua `POST /imports/ecus-commit` dưới dạng Import_Job chạy nền.
- **Dry-run (Kiểm tra)**: Lượt xử lý trên server chạy `buildImportPlan` để phân loại từng hàng (mới, cập nhật, không đổi, bị khóa rà soát, lỗi) mà không ghi dữ liệu.
- **Import_Job (Job nhập)**: Bản ghi mô tả một lần nhập, gồm `id`, `source` (`ecus` hoặc `file`), `status` (`queued`, `running`, `completed`, `failed`), `actor`, `fileName` và `rowCount` (Nguồn Excel), số liệu kết quả, các mốc thời gian và `error` (`code`, `message`) khi thất bại.
- **Job_Store**: Kho lưu Import_Job phía server (bản SQLite hoặc PostgreSQL tùy cấu hình runtime) do `declarationsImportJobService` đọc và ghi.
- **Khóa rà soát (reviewLocked)**: Trạng thái của tờ khai đã được đánh dấu rà soát; pipeline nhập không ghi đè các trường nghiệp vụ của tờ khai này và đếm hàng tương ứng vào số liệu `reviewLocked`.
- **Hậu tố tờ khai**: Phần chữ số sau 11 số đầu của số tờ khai. Server định danh tờ khai theo 11 số đầu; khi hàng nhập có hậu tố lớn hơn, server nâng `so_tk_full` và `so_tk_suffix` của bản ghi hiện có, kể cả khi bản ghi đang bị Khóa rà soát.
- **API v4**: Backend `server-v4` phục vụ dưới tiền tố `/api/v4`; module tờ khai nằm dưới `/api/v4/declarations`.
- **Quyền `importUpload`**: Quyền tài khoản cho phép nhập tờ khai từ Nguồn Excel và xem lịch sử các lô nhập file do chính mình thực hiện.
- **Quyền `syncManage`**: Quyền tài khoản cho phép quản lý đồng bộ ECUS, bao gồm mọi khả năng của quyền `importUpload` trong khu vực nhập liệu và xem lịch sử nhập của mọi người. Xem trước, ghi từ Nguồn ECUS và sửa cấu hình kết nối ECUS cần thêm vai trò `admin` hoặc `manager` (quy tắc server `ecusBridgeAccess.ts`); sửa mã C/O và đối soát C/O chỉ cần `syncManage` ở server nhưng giao diện gom chung vào quyền dùng Nguồn ECUS.
- **Quyền `alertsManage`**: Quyền tài khoản cho phép sửa cấu hình cảnh báo tờ khai và đánh dấu hoặc bỏ đánh dấu rà soát.
- **Token `--ds-*`**: Biến CSS có tiền tố `--ds-` của design system frontend, dùng cho màu, khoảng cách, bo góc, đổ bóng và thời lượng chuyển động.
- **PermissionBanner**: Primitive frontend có sẵn, hiển thị thông báo người dùng không đủ quyền cho một chức năng.

## Requirements

### Requirement 1: Job đồng bộ ECUS luôn kết thúc

**User Story:** Là người quản lý đồng bộ, tôi muốn mọi job đồng bộ ECUS kết thúc ở một trạng thái rõ ràng, để không có job treo mãi ở `queued` hoặc `running` và tôi biết khi nào cần chạy lại.

#### Acceptance Criteria

1. WHEN API v4 ghi hoặc đọc một Import_Job, THE API v4 SHALL biểu diễn mọi trường thời gian của job (ví dụ `createdAt`, `updatedAt`, `finishedAt`) dưới dạng chuỗi ISO 8601, chuyển giá trị `Date` do driver PostgreSQL trả về thành chuỗi ISO 8601 và chuyển chuỗi thời gian không hợp lệ thành `null`.
2. IF bất kỳ bước nào trong lượt chạy một Import_Job ném lỗi, kể cả lần ghi trạng thái `running` đầu tiên vào Job_Store, THEN THE API v4 SHALL chuyển job sang `failed` kèm `error.code` và `error.message`, và không để phát sinh unhandled promise rejection.
3. WHEN API v4 đọc một Import_Job ở trạng thái `queued` hoặc `running` có `updatedAt` cũ hơn 15 phút so với thời điểm đọc, THE API v4 SHALL trả job đó ở trạng thái `failed` với `error.code = 'job_stale'` và `error.message` bằng tiếng Việt, đồng thời lưu trạng thái `failed` đó vào Job_Store.
4. IF việc lưu trạng thái `job_stale` vào Job_Store thất bại, THEN THE API v4 SHALL vẫn trả job ở trạng thái `failed` với `error.code = 'job_stale'` và ghi log lỗi phía server.

### Requirement 2: Import file Excel ghi qua API v4

**User Story:** Là nhân viên nhập liệu có quyền `importUpload`, tôi muốn ghi dữ liệu từ file Excel lên API v4, để tờ khai được lưu trên server và tuân theo cùng quy tắc với đồng bộ ECUS.

#### Acceptance Criteria

1. WHEN client gửi yêu cầu hợp lệ tới `POST /api/v4/declarations/imports/file-commit`, THE API v4 SHALL xử lý các hàng qua cùng pipeline `buildImportPlan` + `commitImportedDeclarations` với Nguồn ECUS (giữ quy tắc Hậu tố tờ khai và Khóa rà soát) và trả `{ ok: true, result: { fetched, imported, updated, skipped, reviewLocked, runAt, actor, reason } }`.
2. IF người gọi không có quyền `importUpload` và cũng không có quyền `syncManage`, hoặc body không hợp lệ (bao gồm `rows` không phải mảng có từ 1 đến 5000 phần tử), THEN THE API v4 SHALL từ chối yêu cầu mà không ghi hàng nào, trả 403 kèm thông báo tiếng Việt khi thiếu quyền và trả 400 khi body không hợp lệ.
3. WHEN người dùng xác nhận ghi Nguồn Excel, THE Import_Workspace SHALL chuẩn hóa hàng trước khi gửi, gửi toàn bộ hàng của lượt nhập trong một yêu cầu `file-commit` nằm trong giới hạn body riêng 8 MB của `file-preview` và `file-commit` (server ghi trong một transaction), làm mới danh sách tờ khai sau khi ghi, hiển thị toast với số liệu do server trả về, và không gọi `saveDeclRows`.

### Requirement 3: Kiến trúc thông tin trang "Nhập liệu tờ khai"

**User Story:** Là người dùng khu vực nhập liệu, tôi muốn trang có một tiêu đề và bốn tab rõ ràng, để tìm đúng chức năng mà không gặp control trùng lặp.

#### Acceptance Criteria

1. THE Import_Workspace SHALL hiển thị đúng một tiêu đề trang là h1 "Nhập liệu tờ khai" do `PageLayout` render, và không render `PageHeader` hay tiêu đề cấp trang thứ hai bên trong trang.
2. THE Import_Workspace SHALL tổ chức nội dung thành bốn tab theo thứ tự "Danh sách tờ khai", "Nhập dữ liệu", "Lịch sử nhập", "Cấu hình nguồn".
3. WHEN người dùng chọn một tab con, THE Import_Workspace SHALL ghi tab vào query `importTab` (giá trị `list`, `import`, `history`, `settings`) và giữ nguyên `tab=import` cùng các query khác của app shell (ví dụ `?tab=import&importTab=history`), bằng một mục lịch sử trình duyệt mới; WHEN `importTab` thiếu, không thuộc bốn giá trị trên hoặc trỏ tới tab người dùng không được phép xem, THE Import_Workspace SHALL hiển thị tab `list` và thay URL bằng `history.replaceState` (không thêm mục lịch sử); WHEN người dùng dùng nút back hoặc forward của trình duyệt, THE Import_Workspace SHALL hiển thị đúng tab theo URL.
4. THE Import_Workspace SHALL suy quyền hiển thị qua một hàm duy nhất `resolveImportWorkspaceAccess` mô phỏng đúng quy tắc server, không component nào gọi `isAdminRole` hoặc đọc `role` trực tiếp: tab "Nhập dữ liệu" và tab "Lịch sử nhập" hiển thị khi người dùng có quyền `importUpload` hoặc `syncManage`; lựa chọn Nguồn ECUS hiển thị khi người dùng có quyền `syncManage` và vai trò `admin` hoặc `manager`; tab "Cấu hình nguồn" hiển thị khi người dùng được dùng Nguồn ECUS hoặc có quyền `alertsManage`; WHERE người dùng không có quyền nhập file, đồng bộ ECUS và sửa tờ khai, THE Import_Workspace SHALL hiển thị `PermissionBanner` chế độ chỉ xem; IF URL trỏ tới tab không được phép, THEN THE Import_Workspace SHALL hiển thị tab `list` theo tiêu chí 3.3.
5. THE Import_Workspace SHALL render mỗi control đúng một lần trên màn hình, bao gồm một nút chọn file duy nhất và một bảng tóm tắt duy nhất cho mỗi lượt nhập.

### Requirement 4: Wizard nhập dữ liệu (một luồng cho hai nguồn)

**User Story:** Là người nhập liệu, tôi muốn một luồng từng bước giống nhau cho cả Excel và ECUS, để biết trước dữ liệu nào sẽ được ghi và nhận kết quả đúng như server đã ghi.

#### Acceptance Criteria

1. THE Import_Wizard SHALL hiển thị stepper bốn bước kèm nhãn "Bước x/4" theo thứ tự "Chọn nguồn" → "Kiểm tra" → "Xác nhận" → "Kết quả", và đặt `aria-current="step"` trên bước hiện tại.
2. WHERE nguồn được chọn là Nguồn Excel, THE Import_Wizard SHALL cung cấp vùng kéo-thả và một nút chọn file, chỉ chấp nhận đuôi `.xlsx` và `.xlsm` lấy từ một hằng số dùng chung, từ chối file vượt giới hạn kích thước, cung cấp nút tải file mẫu, và hiển thị lỗi định dạng hoặc kích thước ngay tại vùng chọn file.
3. WHERE nguồn được chọn là Nguồn ECUS, THE Import_Wizard SHALL đặt khoảng thời gian mặc định là 7 ngày gần nhất tính cả hôm nay (từ hôm nay trừ 6 ngày đến hôm nay), chặn khoảng ngày dài hơn 31 ngày hoặc có ngày kết thúc sau hôm nay, luôn gửi khoảng thời gian đang chọn lên server ở cả bước xem trước và bước ghi, lấy mặc định danh sách MST bao gồm (`includeTaxCodes`) từ cấu hình ECUS và cho sửa tại bước "Chọn nguồn", áp dụng MST loại trừ (`excludeTaxCodes`) theo cấu hình ECUS, cung cấp nút "Kiểm tra dữ liệu" để chạy Dry-run, và hiển thị trạng thái kết nối ECUS.
4. WHEN server trả kết quả Dry-run, THE Import_Wizard SHALL hiển thị số liệu do server tính (đã đọc, mới, cập nhật, không đổi, bị khóa rà soát, lỗi, và số hàng bị lọc theo MST khi lớn hơn 0), bảng hàng lọc được theo nhóm, danh sách lỗi kèm số dòng nguồn (Nguồn Excel) hoặc số tờ khai (Nguồn ECUS), cảnh báo khi ECUS trả kết quả bị giới hạn (`limited`) và cảnh báo khi mảng hàng trả về bị cắt (`rowsTruncated`); hàng lỗi bị bỏ qua và không chặn các hàng hợp lệ còn lại của file; IF Dry-run không có hàng nào thuộc nhóm mới hoặc cập nhật, THEN THE Import_Wizard SHALL vô hiệu hóa việc chuyển sang bước "Xác nhận" và hiển thị lý do gắn với nút qua `aria-describedby`.
5. WHEN người dùng ở bước "Xác nhận", THE Import_Wizard SHALL hiển thị tóm tắt số hàng sẽ ghi theo từng nhóm, hiển thị tùy chọn "Tự gán nhân viên theo MST khi trống" tại bước này và chỉ cho Nguồn Excel, chạy lại Dry-run khi người dùng đổi tùy chọn đó, cho nhập ghi chú lô nhập không bắt buộc (tối đa 200 ký tự), và mở hộp thoại xác nhận trước khi gửi yêu cầu ghi.
6. WHILE yêu cầu ghi đang chạy, THE Import_Wizard SHALL hiển thị tiến độ (Nguồn Excel: trạng thái đang ghi của một yêu cầu `file-commit` và thời gian đã chạy; Nguồn ECUS: trạng thái, bước và tiến độ của Import_Job lấy bằng poll có giãn cách tăng dần), đăng ký cảnh báo `beforeunload` khi người dùng đóng hoặc tải lại tab, và với Nguồn ECUS cung cấp nút "Chạy nền" để rời wizard (gỡ cảnh báo `beforeunload`) trong khi Import_Job tiếp tục chạy trên server, được theo dõi ở tab "Lịch sử nhập" và được wizard tiếp tục theo dõi khi người dùng tải lại trang trong cùng phiên trình duyệt.
7. WHEN yêu cầu ghi hoàn tất, THE Import_Wizard SHALL hiển thị số liệu `imported`, `updated`, `skipped`, `reviewLocked` do server trả về, cung cấp nút "Xem trong danh sách" và "Nhập lô khác", và THE Import_Workspace SHALL làm mới tab "Danh sách tờ khai".
8. IF server trả lỗi ở bất kỳ bước nào, THEN THE Import_Wizard SHALL hiển thị thông báo tiếng Việt kèm mã lỗi server và không hiển thị trạng thái thành công khi server chưa xác nhận ghi; với Nguồn Excel THE Import_Wizard SHALL nêu rõ không có tờ khai nào được ghi (một yêu cầu một transaction) và cung cấp nút "Thử lại" gửi lại toàn bộ lượt nhập; IF lỗi là `preview_stale` (409), THEN THE Import_Wizard SHALL yêu cầu chạy lại bước "Kiểm tra" trước khi cho ghi.
9. WHEN người dùng thay đổi nguồn, file, khoảng thời gian hoặc bộ lọc sau khi đã có kết quả Dry-run, THE Import_Wizard SHALL hủy kết quả Dry-run cũ và yêu cầu chạy lại bước "Kiểm tra" trước khi cho chuyển sang bước "Xác nhận".
10. WHILE yêu cầu ghi đang chạy, THE Import_Wizard SHALL vô hiệu hóa nút ghi và nút xác nhận để chặn gửi trùng cùng một lô.

### Requirement 5: Lịch sử nhập

**User Story:** Là người nhập liệu hoặc người quản lý đồng bộ, tôi muốn xem lịch sử các lần nhập từ cả Excel và ECUS, để biết ai đã nhập gì, khi nào và kết quả ra sao.

#### Acceptance Criteria

1. WHEN client gọi `GET /api/v4/declarations/imports/jobs` với tham số tùy chọn `limit` (số nguyên 1–100, mặc định 50), `source` (`all`, `ecus`, `file`; mặc định `all`) và `status` (`all`, `active` nghĩa là `queued` hoặc `running`, `completed`, `failed`; mặc định `all`), THE API v4 SHALL trả `{ ok: true, scope, total, jobs }` gồm các Import_Job trong phạm vi quyền của người gọi theo tiêu chí 5.4, sắp xếp theo `createdAt` mới nhất trước, lọc theo `source` và `status`, số lượng không vượt quá `limit`, coi Import_Job không có trường `source` là `ecus`, và trả job `queued` hoặc `running` quá hạn ở trạng thái `failed` theo tiêu chí 1.3.
2. WHEN một yêu cầu `file-commit` được xử lý, THE API v4 SHALL ghi một Import_Job với `source = 'file'` gồm tên file, số hàng, actor, số liệu kết quả, các mốc thời gian và trạng thái (`completed`, hoặc `failed` kèm `error`), để lịch sử nhập bao gồm cả Nguồn Excel và Nguồn ECUS; IF việc ghi Import_Job thất bại, THEN THE API v4 SHALL vẫn hoàn tất lượt nhập và ghi log lỗi phía server.
3. THE Import_Workspace SHALL hiển thị tab "Lịch sử nhập" dạng bảng (dạng thẻ trên màn hình hẹp) với các cột thời gian bắt đầu, nguồn, người thực hiện, phạm vi ngày hoặc tên file, trạng thái (badge), số liệu, thời lượng và lỗi, cho phép lọc theo nguồn và trạng thái, tự cập nhật mỗi 5 giây WHILE còn Import_Job ở trạng thái `queued` hoặc `running` và trang đang hiển thị, và hiển thị trạng thái rỗng có hành động "Nhập dữ liệu" khi không có job nào.
4. THE API v4 SHALL trả mọi Import_Job (`scope = 'all'`) khi người gọi có quyền `syncManage`, chỉ trả các Import_Job có `source = 'file'` do chính người gọi tạo (`scope = 'own'`) khi người gọi chỉ có quyền `importUpload`, và trả 403 kèm thông báo tiếng Việt khi người gọi thiếu cả hai quyền; THE Import_Workspace SHALL chỉ hiển thị tab "Lịch sử nhập" cho người dùng có một trong hai quyền đó và ghi rõ "chỉ hiển thị lô do bạn nhập" khi `scope = 'own'`.
5. IF `limit` không phải số nguyên trong khoảng 1–100, hoặc `source` không thuộc `all`/`ecus`/`file`, hoặc `status` không thuộc `all`/`active`/`completed`/`failed`, THEN THE API v4 SHALL trả 400 với `error.code = 'invalid_request'` kèm thông báo tiếng Việt.

### Requirement 6: Cấu hình nguồn ECUS (cần `syncManage` hoặc `alertsManage`)

**User Story:** Là người quản lý đồng bộ có quyền `syncManage`, tôi muốn chỉnh cấu hình kết nối, bộ lọc MST, mã C/O và lịch giám sát trong tab "Cấu hình nguồn", để không phải phụ thuộc vào các panel cũ đã bị tắt.

#### Acceptance Criteria

1. WHERE người dùng được dùng Nguồn ECUS (quyền `syncManage` và vai trò `admin` hoặc `manager`), THE Import_Workspace SHALL cung cấp form kết nối ECUS chỉnh sửa được gồm server, database, user và mật khẩu kèm tùy chọn "Giữ mật khẩu hiện tại", lưu qua `PUT /imports/ecus-config`, và cung cấp nút "Kiểm tra kết nối" gọi `GET /imports/ecus-status` để kiểm tra cấu hình đã lưu rồi hiển thị kết quả; nút này bị vô hiệu hóa khi form còn thay đổi chưa lưu.
2. WHERE người dùng được dùng Nguồn ECUS (quyền `syncManage` và vai trò `admin` hoặc `manager`), THE Import_Workspace SHALL cho phép thêm, sửa và xóa danh sách MST bao gồm (`includeTaxCodes`) và MST loại trừ (`excludeTaxCodes`) của cấu hình ECUS, báo lỗi tại trường cho MST không đúng 10 hoặc 13 chữ số, cho sửa lịch đồng bộ (bật/tắt, kiểu lịch, số ngày lấy dữ liệu), và lưu qua `PUT /imports/ecus-config`.
3. WHERE người dùng được dùng Nguồn ECUS (quyền `syncManage` và vai trò `admin` hoặc `manager`), THE Import_Workspace SHALL hiển thị và cho phép sửa danh sách mã C/O qua `GET /imports/co-codes` và `PUT /imports/co-codes`.
4. WHERE người dùng được dùng Nguồn ECUS (quyền `syncManage` và vai trò `admin` hoặc `manager`), THE Import_Workspace SHALL hiển thị và cho phép sửa cấu hình đối soát C/O và lịch chạy qua `GET /imports/co-discrepancy`, `PUT /imports/co-discrepancy/config` và chạy đối soát ngay qua `POST /imports/co-discrepancy/run`; WHERE người dùng có quyền `alertsManage`, THE Import_Workspace SHALL hiển thị và cho phép sửa cấu hình cảnh báo tờ khai qua `GET /imports/alerts/config` và `PUT /imports/alerts/config`; hai form này khôi phục chức năng của các panel cũ đang bị comment.
5. WHEN người dùng đổi section, rời tab "Cấu hình nguồn" hoặc rời trang khi còn thay đổi chưa lưu, THE Import_Workspace SHALL hiển thị cảnh báo xác nhận trước khi rời; THE Import_Workspace SHALL không bao giờ hiển thị lại mật khẩu ECUS đã lưu (ô mật khẩu luôn trống khi tải form).

### Requirement 7: Thao tác trên danh sách ghi qua API v4

**User Story:** Là người dùng tab "Danh sách tờ khai", tôi muốn mọi thao tác sửa, xóa, khôi phục, rà soát và xử lý trùng lặp được ghi lên API v4, để dữ liệu không mất khi tải lại trang và không bị bản lưu cục bộ ghi đè.

#### Acceptance Criteria

1. WHEN người dùng sửa nhân viên, team, đại lý hoặc giấy phép của một tờ khai, THE Import_Workspace SHALL gửi thay đổi qua `PATCH /api/v4/declarations/:declarationId` (sửa nhiều tờ khai cùng lúc qua `PATCH /api/v4/shared-sync/declarations`), cập nhật giao diện theo dữ liệu server trả về, và hiển thị lỗi tiếng Việt khi server từ chối; THE API v4 SHALL trả 403 (không phải 500) khi người gọi `PATCH /api/v4/shared-sync/declarations` thiếu quyền sửa tờ khai.
2. WHEN người dùng xóa mềm, khôi phục hoặc xóa vĩnh viễn tờ khai, THE Import_Workspace SHALL gọi `POST /imports/delete` (`mode = 'soft'` hoặc `'hard'`) hoặc `POST /imports/restore` và báo kết quả theo từng tờ khai; THE API v4 SHALL cho phép xóa mềm và khôi phục khi người gọi có quyền `importEdit` hoặc `accountManage`, chỉ cho phép xóa vĩnh viễn và xóa tờ khai đã rà soát khi người gọi có quyền `accountManage`, và trả 403 kèm thông báo tiếng Việt khi người gọi thiếu quyền; IF thao tác là xóa vĩnh viễn, THEN THE Import_Workspace SHALL yêu cầu xác nhận qua hộp thoại.
3. WHEN người dùng đánh dấu hoặc bỏ đánh dấu rà soát, THE Import_Workspace SHALL chỉ gọi `POST /imports/alerts/review` hoặc `POST /imports/alerts/unreview` và không ghi `decl_rows_v1` trước lời gọi đó.
4. WHEN người dùng xử lý tờ khai trùng lặp, THE Import_Workspace SHALL gửi thao tác qua `POST /imports/duplicates/resolve` và đọc dấu "đã xem xét trùng" qua `GET /imports/duplicates/marks` thay vì sửa dữ liệu lưu cục bộ; THE API v4 SHALL xử lý mỗi yêu cầu trong một transaction và trả 409 `review_locked` khi nhóm trùng chứa tờ khai đã rà soát mà người gọi không có quyền `accountManage`.
5. WHEN người dùng cập nhật danh mục Đại lý HQ, THE Import_Workspace SHALL ghi liên kết MST–đại lý qua `POST /api/v4/hq-agencies` và `DELETE /api/v4/hq-agencies/:taxCode`, cập nhật trường đại lý trên tờ khai qua `PATCH /api/v4/shared-sync/declarations`, và không ghi đè toàn bộ `decl_rows_v1`; IF một phần của thao tác này chưa được chuyển sang API v4 trong phạm vi spec này, THEN THE Import_Workspace SHALL không thực hiện ghi cục bộ cho phần đó và việc chuyển SHALL được theo dõi bằng một bead prefix `cng` có trong `docs/open-backlog.md`.
6. THE Import_Workspace SHALL không còn đường ghi nào gọi `setItem('decl_rows_v1', ...)` hoặc `setItem('import_logs_v1', ...)` khi Requirement 7 hoàn tất, và bộ test frontend SHALL có một test chặn hồi quy thất bại khi một đường ghi như vậy xuất hiện lại.

### Requirement 8: Giao diện, accessibility, responsive

**User Story:** Là người dùng, kể cả người dùng bàn phím và trình đọc màn hình, tôi muốn khu vực nhập liệu nhất quán với design system, dễ đọc và dùng được trên mọi kích thước màn hình.

#### Acceptance Criteria

1. THE Import_Workspace SHALL dùng Token `--ds-*` (gồm các token chữ và nền trạng thái mới `--ds-success-text`, `--ds-success-soft`, `--ds-warning-text`, `--ds-warning-soft`, `--ds-info-soft`, `--ds-destructive-soft`) và các primitive có sẵn (`PageLayout`, `PermissionBanner`, `EmptyState`, `SectionSurface`, component shadcn `@/components/ui/*`), dùng icon Lucide, gọi toast với `{ prefix: false }` để không tự thêm emoji, và không dùng hiệu ứng glassmorphism, gradient, lớp `bg-black` hoặc emoji.
2. THE Import_Workspace SHALL đảm bảo tương phản chữ so với nền tối thiểu 4.5:1, focus ring nhìn thấy được trên mọi phần tử tương tác, mọi thao tác thực hiện được bằng bàn phím, và mọi input có nhãn gắn với input đó.
3. THE Import_Workspace SHALL có đúng một live region `aria-live="polite"` do trang tạo (không tính vùng thông báo của thư viện toast) để thông báo thay đổi trạng thái; WHEN form có lỗi kiểm tra dữ liệu, THE Import_Workspace SHALL hiển thị tóm tắt lỗi với `role="alert"` chứa liên kết tới từng trường lỗi.
4. WHERE người dùng bật `prefers-reduced-motion: reduce`, THE Import_Workspace SHALL tắt animation và transition không thiết yếu; THE Import_Workspace SHALL giữ thời lượng transition trong khoảng 150–250ms.
5. THE Import_Workspace SHALL hiển thị không vỡ bố cục ở chiều rộng 375px, 768px, 1024px và 1440px, đặt mọi bảng trong vùng chứa `overflow-x-auto`, và thu gọn stepper ở chiều rộng dưới breakpoint `sm` (640px) thành nhãn "Bước x/4 · tên bước hiện tại" kèm thanh tiến độ.
6. THE Import_Workspace SHALL hiển thị mọi văn bản giao diện bằng tiếng Việt có dấu và dùng thuật ngữ nhất quán theo bảng thuật ngữ trong `design.md`.

### Requirement 9: Gỡ bỏ chức năng thừa

**User Story:** Là người dùng khu vực nhập liệu, tôi muốn các tùy chọn không còn tác dụng và các phần trùng lặp được gỡ bỏ, để giao diện gọn và không gây hiểu sai về cách server ghi dữ liệu.

#### Acceptance Criteria

1. THE Import_Workspace SHALL không hiển thị checkbox "Upsert theo 11 số đầu của Số tờ khai", vì API v4 luôn định danh tờ khai theo 11 số đầu và gộp Hậu tố tờ khai.
2. THE Import_Workspace SHALL không hiển thị checkbox "Ghi đè toàn bộ dữ liệu hiện có", vì API v4 chỉ hợp nhất dữ liệu nhập với dữ liệu hiện có.
3. THE Import_Workspace SHALL không render tab "Xem trước" trùng lặp, tab placeholder "Lịch sử" cũ, `PageHeader` "Import dữ liệu" bên trong trang và header "Quản lý Nhập liệu" trùng lặp của `WorkflowGuide`; các file không còn được dùng (`DataImporterShell.jsx` chứa `WorkflowStageSection`, `DataImporterWorkflowGuide.jsx`) SHALL được gỡ khỏi mã nguồn.
4. THE Import_Workspace SHALL không hiển thị nút "Hiển thị dữ liệu đã lưu", vì tab "Danh sách tờ khai" luôn hiển thị dữ liệu đã lưu trên server.
5. THE Import_Workspace SHALL có test xác nhận các control nêu ở tiêu chí 1 đến 4 của Requirement 9 không còn được render.
