# Tiến độ

## cng-1idv · Đại lý khi nhập và thay vai trò

- Bộ kiểm thử đầy đủ 800 tệp, 8.854 ca đạt, 2 ca bỏ qua theo cấu hình sẵn. Chạy lại riêng 86 ca máy chủ và 62 ca giao diện sau chỉnh cuối. Xác nhận hồ sơ không lẫn MST chi nhánh, xem trước 50 tờ Jaeyoung trên trình duyệt, lưu FCL cho tờ mẫu và dọn dữ liệu. Số tờ trước và sau là 46.128.

- Kho kpi_cutover có 113 tờ tháng 12 của Jaeyoung thiếu đại lý. Sau lượt đồng bộ ECUS của kho thử, cả 8 tờ ngày 29/12/2026 tự nhận FCL từ liên kết HQ. Xem trước 3 trang của 113 tờ trước đó cho tổng 208,8 điểm ở cả hai phía. Chưa xác nhận thay đổi cho các tờ này.
- Dữ liệu mẫu kiểm tra vai trò trực tiếp, qua đại lý, đổi đại lý theo ngày, nhiều liên kết, tên mâu thuẫn và chặn xác nhận sau khi vai trò đổi. Đổi FCL sang JNB trên tờ E15 có CZ02 cho 6,1 xuống 1,1 điểm, khớp sau khi ghi. Không đưa tờ tháng 11, tờ đã rà soát, tờ đã xóa, tờ đã gỡ đại lý thủ công hoặc đã xác nhận vào lượt cập nhật.
- Danh sách rà soát tra lại vai trò tại ngày khai. Khi hồ sơ chỉ dịch vụ hoặc đã hết bên thuê hợp lệ, cần kiểm tra lại hồ sơ MST trước khi xác nhận. Hệ thống không đoán ngày hiệu lực của liên kết HQ cũ.

## cng-q90s · Mở hồ sơ từ danh sách đối tác

Bấm tên doanh nghiệp, MST hoặc tên viết tắt để mở hồ sơ mẫu A. Danh sách còn bảy cột. Với tên HQ chưa có MST, bấm tên mở đúng mục xem hoặc bổ sung tên khai báo theo quyền.

Đã kiểm tra trên kho thử bằng tên, MST và tên viết tắt COREANA, phím Enter, nút chuyển nhanh và tên HQ cũ. Xác nhận bộ lọc còn nguyên khi quay lại danh sách. Không phát sinh thao tác ghi dữ liệu đối tác. Đợt phát hành chỉ thay dịch vụ web.

## cng-gqhw · Hồ sơ đối tác

Lan chọn mẫu A với điều hướng trước và sau của mẫu B. Dùng danh sách đã tìm và lọc, bỏ qua dòng chỉ mở được công cụ tên HQ. Đến cuối thì trở lại đầu. Khi chỉ có một hồ sơ, đang sửa hoặc đang ở hồ sơ liên quan thì ẩn nút chuyển. Không thay đổi quy tắc KPI hay cách lưu vai trò.

Trên kho thử, mở COREANA ở nhóm 10 đại lý, chuyển từ 1 đến 10 và ngược lại. Bấm nhanh 3 lần đến 4, vị trí nút không đổi. Mở khách rồi quay lại giữ từ khóa. Kiểm tra thẻ hoạt động, lịch sử, hủy sửa tên và vai trò, lọc còn 1 hồ sơ. Kiểm tra 5 chiều rộng 360–1440 px. Không có yêu cầu ghi dữ liệu đối tác hay lỗi trang. Kiểm tra sao chép bằng bộ nhớ tạm mô phỏng. Kiểm thử tự động kiểm tra lưu tên ở hồ sơ con, làm mới hồ sơ cha, phân quyền và qua trang 25 dòng.

## Đánh giá dữ liệu Đối tác dịch vụ trên bản sao ngày 28/12/2026

Đã đọc qua API, PostgreSQL chỉ đọc và kiểm tra bộ lọc trên trình duyệt. Có 39 mục, gồm 10 đại lý có MST, 29 tên HQ cũ thiếu MST và 0 khách lẻ. Trong 10 đại lý, 5 hồ sơ có vai trò theo ngày và 5 hiện theo danh mục HQ. Có 188 MST khách được đối chiếu giữa hai nguồn, gồm 163 chỉ HQ, 7 khớp, 15 chỉ vai trò mới và 3 cần xác minh. Trong nhóm chỉ HQ, 104 khách chưa quy được về MST đại lý, 93 khách không có tờ trong 90 ngày và một liên kết G&B trỏ về chính MST G&B. Có 20 MST thiếu hồ sơ trong tập đối chiếu.

Từ ngày 30/09 đến 28/12 có 2.502 tờ đang sử dụng mang tên đại lý. Cột thống kê nhận được 1.432 tờ, còn 1.070 chưa ghép vì nhãn không khớp một mục có MST. Ưu tiên xác minh KORNET, TCLine và PSGLS, cùng ba hồ sơ Hankook Casting, Intops và Lee Commerce. PANTOS có 5 khách và 2 tờ khớp nhãn đơn, còn 70 tờ Sumika có nhãn ghép PANAKOR và PANTOS. Không thể suy ra bên thuê từ tên ghép. Toàn bộ 224 phiếu trong kho thử chưa có MST bên thuê. Phiên này chỉ đánh giá và ghi nhận, dữ liệu nghiệp vụ giữ nguyên.

## Kiểm tra trên bản sao Docker ngày 28/12/2026

Chụp dữ liệu nghiệp vụ lúc 22:07:31 giờ Việt Nam. Đọc nguồn bằng giao dịch chỉ đọc và đối chiếu toàn bộ nội dung của 27 bảng trước khi xác nhận ở kho thử. Có 45.994 bản ghi tờ khai, 45.582 đang sử dụng và 224 phiếu. Giữ cấu trúc 40, tài khoản thử và các kết nối riêng của kho thử. Lưu bản dự phòng của kho thử trước khi chép. Tắt lịch gửi báo cáo và đồng bộ ECUS tự động ở tiến trình thử hiện tại.

Chromium xác nhận phiên khách vào danh mục HQ, yêu cầu xem quan hệ mới trả về 401. Phiên quản trị vào Đối tác dịch vụ, mở hồ sơ và thấy quyền Sửa tên. API kho thử có 39 đối tác, FCL có 4 khách từ liên kết HQ cũ, PANTOS có vai trò đại lý và 3 quan hệ cần đối chiếu. KPI tháng 11 và tháng 12 khớp cả số tờ khai và điểm trên hai API.

## cng-0yvx ngày 28/12/2026

Kiểm kê chỉ đọc trước khi triển khai. 173 MST có liên kết HQ, gồm 163 chỉ có nguồn cũ, 7 trùng bộ MST đại lý, 3 khác vai trò. 15 khách chỉ có quan hệ mới. 29 nhãn thiếu MST cần gắn trước khi có thể ghép. Đây là ảnh chụp lúc kiểm tra, không phải số liệu cố định. Không cập nhật Docker.

Trên kpi_cutover đã áp dụng 040. So sánh dấu kiểm tra nội dung 9 bảng gồm tờ khai, phiếu, vai trò, khách, đại lý, phân công và liên kết trước và sau thay đổi. KPI 11/2026 có 2.534 tờ và 5.262,8 điểm, 12/2026 có 2.379 tờ và 5.094,5 điểm. Tổng và danh sách điểm từng người khớp sau khi dọn mẫu.

Kiểm tra Chromium trên 4180 với mẫu riêng. Một đại lý cũ có khách chỉ HQ, khách khớp vai trò và khách khai trực tiếp. Danh sách đếm 2, khách trực tiếp cần đối chiếu, bản tin báo đúng. Thử bỏ vai trò khi còn khách HQ bị chặn. Sửa tên đại lý, lưu biệt danh, kiểm tra lịch sử, từ chối bản sửa cũ, gợi ý bên thuê theo tên mới, giữ tên tính KPI cũ. Tạo khách lẻ có tên viết tắt và thử xóa viết tắt. Đổi tên khách trực tiếp, tra bằng viết tắt, đối chiếu tên gốc trong giai đoạn. Giữ vai trò hai bước, cảnh báo hết và xuất hiện lại khi thay nhãn nguồn. Mở lại công cụ HQ.

Giới hạn vận hành. Khi xem ngày khác hôm nay chỉ dùng quan hệ có ngày hiệu lực. Thiếu hồ sơ thì hiện hướng dẫn bổ sung ở Gán MST. Số tờ của khách có thể khác số tờ qua đại lý do tờ chưa xác định được bên thuê hoặc khách có nhiều đại lý. Thống kê theo đại lý ưu tiên quyết định bên thuê và chỉ dùng tên HQ khớp trọn vẹn khi chưa có quyết định. Số phiếu tính bên thuê, chỉ hiện cho quyền duyệt, không tính phiếu bị xóa. Không tự gắn đại lý vào bất kỳ tờ cũ nào.

## cng-4l99 ngày 28/12/2026

Đã nghiệm thu lại trên Chromium 141, giao diện 4180 và API 5001 dùng PostgreSQL thử. Mở tab mới và liên kết cũ, vào công cụ HQ rồi quay lại. Tạo đại lý và khách lẻ, nhập MST trùng mở đúng hồ sơ. Đổi khách lẻ sang khách qua đại lý có thể làm trực tiếp, tải lại trang, kiểm tra số khách và mở hồ sơ hai chiều. Mở tệp Excel đã tải xuống, kiểm tra đúng bộ lọc và MST. Kiểm tra trang không tràn ngang ở 390, 768 và 1440 px.

Kiểm tra Không cần gán tại Gán MST. Vào Điểm cộng trừ từ thanh điều hướng, tra bên thuê theo MST, dùng gợi ý, chọn khách của đại lý và lưu phiếu. Xác nhận mã bên thuê và bên được phục vụ trong kho. Thêm nhanh khách từ phiếu, tìm lại được tại danh mục. Không có lỗi thực thi trang. Dọn dữ liệu mẫu sau mỗi lượt, đối chiếu 9 bảng và KPI tháng 11, 12/2026 trước sau khớp.

## cng-easi ngày 28/12/2026

Phương án B trên kho thử 4180/5001. API danh mục chung có 484 MST khác nhau, trước đó có 485 dòng do một MST xuất hiện hai lần. Danh sách này còn cung cấp dữ liệu cho phiếu nên chứa cả khách trực tiếp mở tờ. Tab Đối tác dịch vụ chỉ lấy đối tác phù hợp. Kiểm thử thành phần với LX PANTOS, FCL và khách mẫu, giữ liên kết cũ, quyền riêng của công cụ HQ, tìm theo tên đầy đủ, tên ngắn hoặc MST, mở hồ sơ và tải lại sau khi lưu. Chưa chạy trình duyệt.

Qua API và PostgreSQL thử, thêm vai trò đại lý chỉ dịch vụ cho một MST mẫu đã có giai đoạn. Kiểm tra xuất hiện đúng một lần và không tạo tên HQ hoặc hồ sơ dịch vụ trùng. Thử thêm hai đại lý và một khách lẻ, từ chối tạo trùng, chuyển khách sang hai đại lý và cho phép làm trực tiếp. Cả hai đại lý tra được khách và không thể bỏ vai trò khi còn khách. Tạo phiếu, đọc lại, dùng dữ liệu phiếu mô phỏng đã duyệt trong bộ nhớ để xuất Excel nhân viên và kiểm tra hai tên, hai MST tách biệt. Xem trước nhập Excel qua API. Tờ mẫu làm trạng thái chuyển từ Không cần gán sang Cần kiểm tra. Tìm thấy tờ theo MST và khi dọn tờ thì trạng thái trở về Không cần gán.

Đã xóa dữ liệu mẫu. Trước và sau lượt cuối, nội dung 37.794 tờ, 489 giai đoạn, 1.007 sự kiện, 292 phiếu, 5 phiên bản vai trò, danh mục và liên kết HQ khớp. Tổng điểm và dữ liệu từng nhân viên tháng 11 và tháng 12/2026 khớp. Tháng 11 có 2.534 tờ, 5.262,8 điểm. Tháng 12 có 2.379 tờ, 5.094,5 điểm. Lượt đầu tháng 12 có 2.369 tờ, 5.026,5 điểm. Giữa hai lượt, nhật ký đồng bộ ECUS tự động 18 giờ 30 và 19 giờ mỗi lượt nhập 5 tờ, cập nhật 0. Kiểm tra riêng 37.784 tờ cũ khớp toàn bộ.

Không đổi cấu trúc kho, công thức KPI hoặc cách gán nhân viên. Danh mục HQ vẫn giữ tên khai báo, liên kết cũ và công cụ nhập riêng. Trên phiếu, ưu tiên khách đã xác nhận rồi tới liên kết HQ cũ. Nếu sửa ngày, tra lại bằng MST đã lưu để tránh chuyển nhầm bên thuê khi mã đại lý đổi chủ.

## cng-tcxa ngày 28/12/2026

Kho thử 4180/5001, PostgreSQL kpi_cutover. Thử 3 MST mẫu đại lý, trực tiếp và qua đại lý bằng API. Có cả hồ sơ chưa có giai đoạn, hai lần sửa cùng ngày và lịch đổi phạm vi trong tương lai. Bảng và hồ sơ trả cùng trạng thái. Khi cả ba có tờ khai, chuông trả một mục trỏ tới bộ lọc Cần kiểm tra. Thử xóa mềm, khôi phục và chuyển lại phạm vi có mở tờ khai. Bước quét và đăng ký MST từ nguồn file, ECUS không ghi giai đoạn trống. Dùng tờ mẫu trong kho thử, không kết nối ECUS thật.

Đã dọn dữ liệu thử. Đối chiếu nội dung 488 giai đoạn, 1.006 sự kiện phân công, 37.641 tờ khai, 292 phiếu và 5 phiên bản vai trò đều khớp. Tổng hợp và điểm theo nhân viên không đổi. Tháng 11/2026 có 2.534 tờ và 5.262,8 điểm. Tháng 12/2026 có 2.226 tờ và 4.607,6 điểm. Sau khi dọn, kho thử có 481 MST, 0 Không cần gán và 0 Cần kiểm tra tại thời điểm đo.

Kiểm thử thành phần giao diện với Vitest gồm bộ lọc, liên kết, cảnh báo, quyền, lưu vai trò, lỗi tải lại, xuất Excel và CSV. Không thao tác trên hồ sơ LX PANTOS của bản chính thức.

## cng-324k ngày 27/12/2026

Kho thử áp dụng 039. Tạo một hồ sơ mẫu qua FCL, JNB và trực tiếp. Hai đại lý đều tra thấy khách, phiếu trả về cả ba bên thuê. Nhập tệp mẫu qua API, ba tờ chờ và một tờ có FCL. Chrome 4180 kiểm tra mục Công cụ, hai giao diện, bốn chiều rộng và khách không có quyền. Xác nhận hai tờ qua JNB và một tờ trực tiếp. Cùng mã ZB02, lần lượt đạt 0,6 / 0,6 / 1 / 1 điểm. Ba sự kiện xác nhận. Nhập lại không thêm hoặc sửa tờ. Yêu cầu đã cũ trả 409.

Đã dọn hồ sơ, quan hệ, bốn tờ và hai lượt nhập thử. Đối chiếu 37.554 tờ ban đầu, 487 giai đoạn và 292 phiếu khớp. Trong lúc kiểm tra kho thử phát sinh thêm 50 tờ ngoài mẫu, giữ nguyên. Không kiểm thử bằng dữ liệu ECUS thật có nhiều bên thuê. Danh mục HQ cũ và các tờ trước ngày hiệu lực không được phân loại lại.

Toàn bộ 787 tệp đạt, 8.678 ca đạt, 2 ca bỏ qua theo cấu hình. Sau khi bổ sung hiển thị bên thuê tại danh sách MST và bảo vệ khi xác nhận trong lúc nhập, kiểm tra lại 165 ca máy chủ và 137 ca giao diện.

Lan duyệt mẫu sửa vai trò MST. Đã triển khai và nghiệm thu riêng trên PostgreSQL thử.

Đã áp cập nhật 037 riêng cho PostgreSQL thử. Kiểm tra quyền ghi của tài khoản máy chủ, danh sách đại lý theo ngày, khách qua đại lý, đổi sang chỉ dịch vụ khi đã có người phụ trách, hai lượt ghi đồng thời và giữ lịch sử. Nhân viên chỉ xem đọc được vai trò, yêu cầu ghi trả 403.

Chrome tại 4180 mở chi tiết JAEYOUNG, vẫn thấy Chuyển giao và hai ô phụ trách. Hồ sơ khách thử lưu vai trò từ giao diện và đọc lại từ PostgreSQL. Hộp vai trò kiểm tra ở 390, 768, 1024 và 1440 px trong hai giao diện. Phiếu thử lấy được bên thuê và ngày sau thao tác Dùng gợi ý.

Kỳ 14–20/12/2026 có 531 tờ khai và 1.178 điểm trước và sau. Dấu vân tay của bảng tờ khai, phân công MST, liên kết đại lý HQ, phiếu và bộ quy tắc khớp trước và sau thao tác đổi vai trò. Đã dọn hồ sơ, giai đoạn, vai trò và tài khoản phát sinh trong nghiệm thu. Bản thử 4180 trả lời. API 5001 chạy riêng. Mã nguồn cục bộ, chưa commit, push hay cập nhật Docker vận hành.

Nếu phải đổi hoặc xóa MST đại lý ở danh mục Đại lý HQ, cập nhật quan hệ của các khách trước. Trường hợp bên thuê có MST cũ không còn trong danh mục, phiếu vẫn chọn bên thuê được bằng tay. Lịch sử vai trò đã lưu còn để tra cứu. Phiếu theo dõi tự động chưa tạo được vì công cụ Beads trỏ đến WSL Ubuntu-2204 chưa có.

Bộ kiểm thử an toàn đạt 785 tệp, 8.641 ca đạt, 0 lỗi và 2 ca bỏ qua theo cấu hình. Kiểm tra kiểu dữ liệu cả hai phía và build ba bước đạt. Lint 0 lỗi với 8 cảnh báo đã có.

## Liên thông ba tab

Đã ghi và đóng phiếu cng-qvmc sau nghiệm thu nghiệp vụ.

Đã kiểm tra trên Chrome 4180. Hồ sơ dùng chung mở từ Gán MST, từ một đại lý và khách theo ngày ở Đại lý HQ, và từ Khách dịch vụ. Đọc được bên thuê Golden và Đại lý HQ dùng cho KPI. Hộp thoại vừa chiều rộng 390–1440 px.

API thử kiểm tra khách hiện tại, khách đã hẹn và lịch sử. Đổi hoặc xóa MST đại lý còn khách trả 409, có danh sách khách. Sửa tên khi giữ MST hợp lệ. Khi hết liên kết, vẫn áp dụng các điều kiện xóa của Đại lý HQ hiện có.

Kho thử đã lên cập nhật 038. So dấu vân tay toàn bộ phiếu cũ trước và sau cập nhật khớp. Phiếu thử lưu đủ hai bên, đọc lại sau sửa, từ chối tạo lặp, xem trước nhập Excel, lên báo cáo và xuất Excel nhân viên. Phiếu thử 7,25 điểm làm tổng kỳ hiển thị 1.185,3 điểm theo cách làm tròn hiện có. Sau khi dọn phiếu và hồ sơ thử, kỳ 14–20/12/2026 còn đúng 531 tờ và 1.178 điểm. Dữ liệu gán MST, đại lý HQ và bộ quy tắc khớp.

Bộ kiểm thử đạt 785 tệp, 8.664 ca đạt, 2 ca bỏ qua theo cấu hình. Build, kiểm tra kiểu hai phía và kiểm tra nhất quán sổ tay đạt. Lint 0 lỗi, 8 cảnh báo đã có.
