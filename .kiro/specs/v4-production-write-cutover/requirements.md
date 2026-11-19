# Tài liệu Yêu cầu

## Giới thiệu

Tính năng **v4-production-write-cutover** xác lập các điều kiện và bằng chứng cần thiết để chuyển luồng ghi production của v4 từ SQLite sang PostgreSQL. Tính năng bao gồm chuẩn bị commit an toàn cho thay đổi có sẵn, đánh giá và hoàn tất di trú dữ liệu, chạy song song có kiểm soát, chuyển tuyến ghi theo giai đoạn, giám sát, hoàn nguyên và xác minh cô lập thử nghiệm V3. Tính năng không giả định PostgreSQL đã được cấu hình, đã nhận dữ liệu, hoặc đang phục vụ runtime production.

## Thuật ngữ

- **Hệ thống Cutover**: Tập hợp quy trình, cấu hình runtime, kiểm soát và bằng chứng dùng để chuyển luồng ghi production v4 sang PostgreSQL.
- **Thay đổi sẵn có**: Các thay đổi chưa commit có mặt trong worktree tại thời điểm bắt đầu chuẩn bị cutover.
- **Commit chức năng an toàn**: Commit có phạm vi chức năng rõ ràng, được stage theo đường dẫn hoặc hunk tường minh, và vượt qua kiểm tra khoảng trắng của diff.
- **Tệp loại trừ**: Tệp `data/storage.sqlite` và tệp `backend-v4-start.log` không được đưa vào Commit chức năng an toàn.
- **Môi trường đích**: Môi trường production cụ thể được chọn để PostgreSQL phục vụ runtime v4.
- **Kho dữ liệu quan hệ**: PostgreSQL của Môi trường đích sau khi hoàn thành kiểm tra provisioning, bảo mật và schema.
- **Phạm vi di trú**: Các tập dữ liệu SQLite và các bản ghi thuộc v4 được phê duyệt để sao chép sang Kho dữ liệu quan hệ.
- **Di trú dữ liệu**: Hoạt động backfill Phạm vi di trú từ SQLite sang Kho dữ liệu quan hệ.
- **Đối soát dữ liệu**: So sánh có lưu bằng chứng giữa SQLite và Kho dữ liệu quan hệ về số lượng, khóa định danh và giá trị nghiệp vụ thuộc Phạm vi di trú.
- **Ghi kép**: Chế độ runtime v4 ghi một yêu cầu hợp lệ vào SQLite và Kho dữ liệu quan hệ, đồng thời lưu kết quả của từng đích.
- **Cửa sổ bake**: Khoảng thời gian cấu hình trong Môi trường đích để quan sát Ghi kép trước khi mở rộng tuyến ghi.
- **Nhóm rollout**: Tập yêu cầu ghi v4 được xác định bằng chính sách triển khai để nhận cùng một tuyến ghi.
- **Tuyến ghi quan hệ**: Tuyến runtime v4 đưa ghi chính của một Nhóm rollout vào Kho dữ liệu quan hệ.
- **Chính sách cutover declaration**: Chính sách đã phê duyệt quy định điều kiện chuyển các thao tác ghi declaration sang Tuyến ghi quan hệ.
- **Chế độ chặn importer đã di trú**: Chế độ guard importer từ chối ghi SQLite cho dữ liệu đã được đánh dấu di trú.
- **Cổng chấp thuận mới**: Tập bằng chứng được thu thập trong Môi trường đích sau khi kế hoạch cutover hiện tại bắt đầu.
- **Tín hiệu sức khỏe rollout**: Trạng thái `blocked`, `degraded` hoặc `ready` biểu thị mức sẵn sàng của rollout ghi v4.
- **Hoàn nguyên**: Thao tác đưa Tuyến ghi quan hệ của một Nhóm rollout về tuyến ghi đã được xác nhận gần nhất và lưu dấu vết quyết định.
- **Thử nghiệm V3**: Môi trường, cấu hình, dữ liệu và runtime dùng riêng cho thử nghiệm V3, tách biệt với Môi trường đích.
- **Danh tính truy cập**: Principal hoặc service account đã được che giấu, tập role hoặc permission và phạm vi mạng dùng để truy cập tài nguyên persistence.

## Yêu cầu

### Yêu cầu 1 — Chuẩn bị commit thay đổi sẵn có

**User Story:** Là người phụ trách phát hành, tôi muốn commit các thay đổi sẵn có thành các commit chức năng an toàn trước khi thực hiện cutover, để baseline rollback và review được xác định rõ.

#### Tiêu chí chấp nhận

1. KHI bắt đầu chuẩn bị cutover, Hệ thống Cutover SHALL lập inventory cho từng Thay đổi sẵn có với đường dẫn, trạng thái Git, phạm vi chức năng và quyết định đưa vào hoặc loại khỏi commit.
2. KHI tạo một Commit chức năng an toàn, Hệ thống Cutover SHALL stage thay đổi bằng đường dẫn tường minh hoặc hunk tường minh và ghi phạm vi đã stage.
3. KHI tạo một Commit chức năng an toàn, Hệ thống Cutover SHALL loại trừ từng Tệp loại trừ khỏi tập tệp được stage.
4. KHI kiểm tra `git diff --check` phát hiện lỗi khoảng trắng trong tập thay đổi dự kiến commit, Hệ thống Cutover SHALL chặn tạo Commit chức năng an toàn cho đến khi inventory ghi nhận lỗi đã được xử lý hoặc thay đổi gây lỗi đã bị loại trừ.

### Yêu cầu 2 — Khảo sát và provisioning PostgreSQL đích

**User Story:** Là người vận hành production, tôi muốn xác nhận PostgreSQL đích trước khi di trú, để cutover không dựa trên giả định runtime chưa được kiểm chứng.

#### Tiêu chí chấp nhận

1. KHI chọn Môi trường đích, Hệ thống Cutover SHALL ghi nhận endpoint, phiên bản PostgreSQL, vùng triển khai, chủ sở hữu vận hành, dung lượng khả dụng, chính sách sao lưu và trạng thái kết nối của PostgreSQL đích.
2. KHI provisioning Kho dữ liệu quan hệ, Hệ thống Cutover SHALL xác minh kết nối runtime v4 dùng thông tin xác thực được quản lý bí mật, kết nối mã hóa và tài khoản có quyền tối thiểu cần cho schema và dữ liệu v4.
3. IF PostgreSQL đích không đạt bất kỳ kiểm tra provisioning hoặc bảo mật nào, THEN Hệ thống Cutover SHALL đặt Tín hiệu sức khỏe rollout thành `blocked` và lưu bằng chứng kiểm tra thất bại.
4. KHI cấu hình runtime v4 cho Môi trường đích, Hệ thống Cutover SHALL lưu giá trị nguồn persistence dự kiến, định danh cấu hình PostgreSQL và kết quả kiểm tra kết nối thành Cổng chấp thuận mới.

### Yêu cầu 3 — Schema và migration PostgreSQL

**User Story:** Là người vận hành production, tôi muốn áp dụng schema tương thích với runtime v4 trước khi sao chép dữ liệu, để Kho dữ liệu quan hệ có cấu trúc xác minh được.

#### Tiêu chí chấp nhận

1. KHI Kho dữ liệu quan hệ hoàn thành provisioning, Hệ thống Cutover SHALL áp dụng các migration PostgreSQL theo thứ tự phiên bản được xác định bởi runtime v4.
2. KHI hoàn tất một migration PostgreSQL, Hệ thống Cutover SHALL lưu định danh migration, thời điểm hoàn tất, phiên bản schema kết quả và trạng thái thành công hoặc thất bại.
3. IF phiên bản schema của Kho dữ liệu quan hệ khác phiên bản schema mà runtime v4 yêu cầu, THEN Hệ thống Cutover SHALL chặn Di trú dữ liệu và đặt Tín hiệu sức khỏe rollout thành `blocked`.

### Yêu cầu 4 — Backfill SQLite và đối soát dữ liệu

**User Story:** Là người phụ trách dữ liệu, tôi muốn backfill và đối soát dữ liệu SQLite với PostgreSQL, để quyết định cutover dựa trên bằng chứng dữ liệu hiện tại.

#### Tiêu chí chấp nhận

1. KHI bắt đầu Di trú dữ liệu, Hệ thống Cutover SHALL lưu snapshot thời điểm bắt đầu, định nghĩa Phạm vi di trú và phiên bản schema nguồn cùng đích.
2. KHI backfill một tập dữ liệu thuộc Phạm vi di trú, Hệ thống Cutover SHALL ghi số bản ghi nguồn, số bản ghi đích, số bản ghi thành công, số bản ghi lỗi và định danh lô backfill.
3. KHI hoàn tất backfill Phạm vi di trú, Hệ thống Cutover SHALL thực hiện Đối soát dữ liệu cho từng tập dữ liệu bằng số lượng bản ghi, khóa định danh và các giá trị nghiệp vụ được xác định trong Phạm vi di trú.
4. IF Đối soát dữ liệu phát hiện bản ghi thiếu, khóa định danh không khớp hoặc giá trị nghiệp vụ không khớp, THEN Hệ thống Cutover SHALL đặt Tín hiệu sức khỏe rollout thành `blocked` và lưu danh sách sai khác có thể truy vết.
5. KHI Đối soát dữ liệu không còn sai khác trong Phạm vi di trú, Hệ thống Cutover SHALL lưu báo cáo đối soát thành Cổng chấp thuận mới.

### Yêu cầu 5 — Ghi kép và cửa sổ bake

**User Story:** Là người phụ trách phát hành, tôi muốn vận hành Ghi kép trước khi chuyển ghi chính, để phát hiện sai lệch runtime trong Môi trường đích.

#### Tiêu chí chấp nhận

1. KHI bật Ghi kép cho một Nhóm rollout, Hệ thống Cutover SHALL ghi kết quả SQLite, kết quả Kho dữ liệu quan hệ, độ trễ từng đích và mã tương quan của mỗi yêu cầu ghi v4.
2. WHILE Ghi kép đang bật, Hệ thống Cutover SHALL tổng hợp tỷ lệ lỗi, độ trễ, sai khác kết quả và độ dài hàng đợi theo Nhóm rollout.
3. KHI Cửa sổ bake kết thúc, Hệ thống Cutover SHALL so sánh các chỉ số Ghi kép với thời lượng bake, ngưỡng tỷ lệ lỗi, ngưỡng độ trễ và ngưỡng sai khác đã cấu hình cho Môi trường đích.
4. IF bất kỳ chỉ số Ghi kép nào vượt ngưỡng đã cấu hình, THEN Hệ thống Cutover SHALL đặt Tín hiệu sức khỏe rollout thành `degraded` và chặn mở rộng Tuyến ghi quan hệ.
5. KHI tất cả chỉ số Ghi kép đạt ngưỡng đã cấu hình trong toàn bộ Cửa sổ bake, Hệ thống Cutover SHALL lưu kết quả bake thành Cổng chấp thuận mới.

### Yêu cầu 6 — Chuyển tuyến ghi v4 theo giai đoạn

**User Story:** Là người vận hành production, tôi muốn chuyển ghi v4 theo từng Nhóm rollout, để giới hạn blast radius khi chuyển sang PostgreSQL.

#### Tiêu chí chấp nhận

1. KHI mở Tuyến ghi quan hệ cho một Nhóm rollout, Hệ thống Cutover SHALL ghi định danh Nhóm rollout, thời điểm hiệu lực, tuyến ghi trước đó, tuyến ghi mới và người phê duyệt.
2. WHILE một Nhóm rollout đang dùng Tuyến ghi quan hệ, Hệ thống Cutover SHALL đưa ghi chính v4 của Nhóm rollout vào Kho dữ liệu quan hệ.
3. IF Cổng chấp thuận mới chưa có bằng chứng provisioning, schema, Đối soát dữ liệu và Cửa sổ bake đạt yêu cầu, THEN Hệ thống Cutover SHALL chặn mở Tuyến ghi quan hệ cho mọi Nhóm rollout.
4. KHI tất cả Nhóm rollout đã được chuyển tuyến và Tín hiệu sức khỏe rollout là `ready`, Hệ thống Cutover SHALL ghi nhận thời điểm hoàn tất cutover production v4.

### Yêu cầu 7 — Guard cho declaration và importer

**User Story:** Là người phụ trách dữ liệu declaration, tôi muốn chỉ chuyển declaration sau khi guard sẵn sàng, để importer không ghi ngược dữ liệu đã di trú vào SQLite.

#### Tiêu chí chấp nhận

1. KHI đánh giá sẵn sàng cutover declaration, Hệ thống Cutover SHALL xác minh Chính sách cutover declaration đã được phê duyệt và Chế độ chặn importer đã di trú đang hoạt động.
2. IF Chính sách cutover declaration chưa được phê duyệt hoặc Chế độ chặn importer đã di trú không hoạt động, THEN Hệ thống Cutover SHALL đặt Tín hiệu sức khỏe rollout thành `blocked` và chặn Tuyến ghi quan hệ cho thao tác declaration.
3. KHI một yêu cầu importer nhắm tới dữ liệu đã được đánh dấu di trú, Hệ thống Cutover SHALL áp dụng Chế độ chặn importer đã di trú và lưu lý do từ chối cùng mã tương quan của yêu cầu.
4. KHI mở Tuyến ghi quan hệ cho thao tác declaration, Hệ thống Cutover SHALL lưu bằng chứng guard, phiên bản Chính sách cutover declaration và Nhóm rollout được áp dụng.

### Yêu cầu 8 — Sức khỏe rollout, quan sát và hoàn nguyên

**User Story:** Là người vận hành production, tôi muốn quan sát và hoàn nguyên cutover theo Nhóm rollout, để xử lý sự cố có kiểm soát.

#### Tiêu chí chấp nhận

1. Hệ thống Cutover SHALL công bố Tín hiệu sức khỏe rollout cho từng Nhóm rollout và toàn bộ Môi trường đích với nguồn persistence hiện hành, trạng thái guard, tỷ lệ lỗi, độ trễ, trạng thái đối soát và trạng thái Cổng chấp thuận mới.
2. IF nguồn persistence hiện hành của một Nhóm rollout không phải Kho dữ liệu quan hệ, THEN Hệ thống Cutover SHALL đặt Tín hiệu sức khỏe rollout của Nhóm rollout thành `blocked` hoặc `degraded` theo chính sách triển khai đã cấu hình.
3. KHI một điều kiện `blocked` hoặc `degraded` phát sinh, Hệ thống Cutover SHALL phát cảnh báo có định danh Nhóm rollout, điều kiện kích hoạt và mã tương quan hoặc định danh bằng chứng liên quan.
4. KHI người vận hành kích hoạt Hoàn nguyên cho một Nhóm rollout, Hệ thống Cutover SHALL đưa Nhóm rollout về tuyến ghi đã được xác nhận gần nhất, ghi thời điểm, lý do, người thực hiện và tuyến trước-sau.
5. KHI Hoàn nguyên hoàn tất, Hệ thống Cutover SHALL đặt Tín hiệu sức khỏe rollout của Nhóm rollout thành `degraded` cho đến khi Cổng chấp thuận mới xác nhận điều kiện mở lại.

### Yêu cầu 9 — Xác minh cô lập thử nghiệm V3

**User Story:** Là người phụ trách hệ thống, tôi muốn xác minh thử nghiệm V3 tách biệt với cutover production v4, để hoạt động thử nghiệm không ảnh hưởng dữ liệu hay runtime đích.

#### Tiêu chí chấp nhận

1. KHI chuẩn bị Cổng chấp thuận mới, Hệ thống Cutover SHALL ghi nhận cấu hình runtime, endpoint persistence, định danh dữ liệu và quyền truy cập của Thử nghiệm V3 cùng Môi trường đích.
2. KHI xác minh cô lập Thử nghiệm V3, Hệ thống Cutover SHALL chứng minh endpoint hoặc tài nguyên persistence, tham chiếu thông tin xác thực hoặc bí mật, tập dữ liệu và Danh tính truy cập của Thử nghiệm V3 khác endpoint hoặc tài nguyên persistence, tham chiếu thông tin xác thực hoặc bí mật, tập dữ liệu và Danh tính truy cập tương ứng của Môi trường đích.
3. IF xác minh cô lập phát hiện endpoint hoặc tài nguyên persistence, tham chiếu thông tin xác thực hoặc bí mật, tập dữ liệu hoặc Danh tính truy cập dùng chung giữa Thử nghiệm V3 và Môi trường đích, THEN Hệ thống Cutover SHALL đặt Tín hiệu sức khỏe rollout thành `blocked` và lưu bằng chứng xung đột.

### Yêu cầu 10 — Cổng chấp thuận mới trước cutover

**User Story:** Là người phê duyệt phát hành, tôi muốn quyết định cutover bằng bằng chứng mới từ Môi trường đích, để tài liệu lịch sử không thay thế xác minh runtime hiện tại.

#### Tiêu chí chấp nhận

1. KHI yêu cầu phê duyệt cutover production v4, Hệ thống Cutover SHALL yêu cầu Cổng chấp thuận mới chứa bằng chứng provisioning PostgreSQL, schema, Di trú dữ liệu, Đối soát dữ liệu, Ghi kép, Cửa sổ bake, guard declaration, cô lập Thử nghiệm V3 và kế hoạch Hoàn nguyên.
2. KHI đánh giá Cổng chấp thuận mới, Hệ thống Cutover SHALL kiểm tra mỗi bằng chứng được thu thập trong Môi trường đích sau thời điểm bắt đầu kế hoạch cutover hiện tại.
3. IF Cổng chấp thuận mới thiếu bằng chứng bắt buộc hoặc có bằng chứng `blocked` hoặc `degraded`, THEN Hệ thống Cutover SHALL từ chối phê duyệt cutover production v4 và lưu danh sách điều kiện chưa đạt.
4. KHI Cổng chấp thuận mới đạt toàn bộ điều kiện bắt buộc, Hệ thống Cutover SHALL ghi nhận người phê duyệt, thời điểm phê duyệt, Môi trường đích và Nhóm rollout được phép chuyển tuyến.
