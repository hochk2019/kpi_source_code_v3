# Ngoại lệ giấy phép theo khách hàng

## Cách thử trên kho kiểm thử

1. Đăng nhập bằng tài khoản quản trị có quyền sửa tại [Quy tắc KPI](http://127.0.0.1:4180/?section=performance&tab=rules). Chọn **Bộ quy tắc**, chọn đúng bộ cần thử rồi bấm **Chỉnh sửa**.
2. Vào **Giấy phép → Ngoại lệ giấy phép → Thêm ngoại lệ**. Nhập MST khách, chọn phạm vi, mã, thời gian và lý do. Nếu chỉ một tờ có cách tính khác thì chọn **Riêng một tờ khai** và dùng số tờ đầy đủ.
3. Bấm **Áp dụng vào bản nháp**. Dùng nút **Thử** để kiểm tra các mã. Trong mẫu này, tờ của AK qua G&B có CZ02, CZ05 và HDGC được tính 7 điểm giấy phép. Một khách G&B thông thường có đúng ba mã này được 0. Nếu riêng tờ AK có ngoại lệ loại CZ02 thì còn 2 điểm.
4. Bấm **Lưu** để xem tác động. Kiểm tra ngày áp dụng của bộ quy tắc, số tờ thay đổi, điểm trước và sau, mã chờ và người phụ trách. Quay lại nếu chỉ muốn xem thử. Nếu cần tính lại kỳ cũ, chỉ xác nhận sau khi kiểm tra đúng thời gian và phạm vi. Khi dữ liệu thay đổi, hãy xem trước lại.
5. Với tờ chờ vì chưa rõ bên thuê, mở **Tờ khai → Sửa đại lý**. Nếu có căn cứ khách thuê trực tiếp thì chọn **Khách trực tiếp thuê Golden**. Nếu qua đại lý thì chọn đúng đại lý. Bấm **Xem trước KPI**, kiểm tra từng mã rồi mới **Lưu đại lý**. Để trống đại lý chưa đủ để xác nhận khách trực tiếp.

## Tìm doanh nghiệp và mã giấy phép trong hộp thoại

- Gõ tên công ty có dấu hoặc không dấu, tên viết tắt hoặc MST. Kết quả hiện ngay dưới ô nhập, kể cả khi gõ đủ MST hoặc rời ô tìm kiếm. MST chi nhánh tìm được cả khi gõ dấu gạch ngang. Vẫn có thể nhập đủ MST nếu hồ sơ chưa có trong danh mục.
- Mỗi lần mở hộp thoại thêm hoặc sửa ngoại lệ, danh mục nạp lại mã nguồn đã lưu trên tờ khai ECUS hoặc Excel, kể cả mã đã loại khỏi KPI. Mã đã cấu hình trong bộ quy tắc cũng có thể tìm lại. Có thể nhập mã mới trước khi phát sinh tờ khai.
- Đối chiếu trên kho thử có 558 MST, gồm 11 chi nhánh có tên, và 31 mã giấy phép ghi nhận trên tờ khai. Kiểm thử giao diện xác nhận có thể chọn đúng MST và tìm được mã mới sau khi mở hộp thoại.
- Kiểm tra phản hồi của Lan với đúng hai giá trị. MST 2300646077 trả ENSHU SANKO. Tên sanchine trả SANCHINE, MST 2300782217. Đã thêm ca kiểm thử gõ đủ MST và chọn theo tên sau khi rời ô nhập.
- Sau phản hồi tiếp theo, đăng nhập quản trị trực tiếp trong Chrome trên 4180. Tái hiện được lỗi giao diện báo không tìm thấy dù phản hồi HTTP 200 có 558 doanh nghiệp. Giao diện đã lấy đối tượng phản hồi mà chưa đọc nội dung JSON. Sau khi sửa, gõ sa thấy 7 gợi ý, gõ sanchine và MST 2300646077 chọn đúng hai công ty, mã ZK02 chọn được từ danh mục. Đã xem trước KPI, tải 50 tờ khai thử và đóng bản nháp trước khi lưu.

## Tra cứu tờ khai trong Thử tính điểm

Máy chủ lọc trên toàn bộ tờ khai đang lưu trước khi giới hạn 50 kết quả mỗi lượt. Có thể nhập số tờ đủ, số gốc 11 chữ số, MST hoặc tên công ty có dấu hay không dấu. Khi chưa nhập, danh sách gợi ý 50 tờ gần nhất. Một MST có nhiều tờ thì nhập số tờ để chọn bản cần thử.

Nghiệm thu Chrome bằng tài khoản quản trị trên 4180. Số 10894717633 và 108947176330 đều hiện tờ của AK SPECIALTY VINA, MST 0104498189, ngày 25/12/2026. Điểm hiện tại 2,9 khớp ảnh trang Tờ khai. Tìm cả theo MST, tên không dấu và từ khóa không tồn tại. Phiên kiểm thử chỉ đọc.

## Bố cục Giấy phép

Chế độ xem và chỉnh sửa dùng cùng một khối **Giấy phép**. Điểm mặc định và mã loại trừ chung ở đầu. Điểm theo mã và loại trừ theo đại lý nằm kế tiếp, với mã hiện trực tiếp ở từng đại lý. Ngoại lệ ở cuối khối với chú thích về thứ tự xét, nút thêm và thao tác trên từng dòng. Trên màn hình hẹp, nội dung ngoại lệ xếp theo từng dòng để giữ đủ nút thao tác.

Đã xem bằng Chrome trên 4180 với khách và tài khoản quản trị. Thử thêm một ngoại lệ SANCHINE với mã ZK02 vào bản nháp và mở lại hộp thoại sửa. Kiểm tra khối ở bốn độ rộng từ 390 đến 1440 px, cả giao diện sáng và tối. Phiên kiểm thử không lưu bản nháp.

## Bốn ngoại lệ đã thử

Ngày 01/01/2026 là mốc mô phỏng cho cả bộ quy tắc và từng dòng, chưa được chọn để áp dụng trên hệ thống vận hành. Thời gian xét theo ngày khai, gồm cả ngày kết thúc nếu nhập. Chỉ chọn **Mọi tờ của MST** khi cách tính thực sự giống nhau cho mọi bên thuê.

| Khách | MST | Phạm vi | Nhãn cũ | Mã | Cách tính và lý do |
|---|---|---|---|---|---|
| Ô tô SOOSAN Việt Nam | 2300284356 | Khách trực tiếp | Soosan | XJ02 | Loại trừ vì khách tự xin |
| Hanoi You Steel | 2300664446 | Khách trực tiếp | YOUSTELL | ZK02 | Loại trừ vì khách tự xin |
| Hanoi BS Steel | 2301383984 | Khách trực tiếp | BSSTELL | ZK02 | Loại trừ vì khách tự xin |
| AK Specialty Vina | 0104498189 | Qua một đại lý G&B, MST 0103440965 | AK-G&B | CZ02, CZ05, HY02, ZB02, ZB03 | Tính điểm vì Golden xin |

Trong cùng bản nháp thử, bỏ ba dòng loại trừ theo đại lý giả Soosan, YOUSTELL và BSSTELL. Giữ quy tắc G&B cho khách khác, giữ JNB và IUM. **Nhãn đại lý cũ** chỉ giúp đọc lịch sử của đúng MST trong kỳ khi chưa có định danh bên thuê. Không đổi tên đại lý trên các tờ cũ hàng loạt. Khi đưa vào sử dụng, chọn quan hệ thực tế cho hồ sơ khách và tờ mới.

Thứ tự xét từng mã từ cao xuống thấp là loại trừ chung, ngoại lệ riêng tờ, ngoại lệ theo khách trực tiếp hoặc cặp khách và đại lý, mọi tờ của MST, quy tắc đại lý, sau cùng là mức điểm thông thường. CZ04, HDGC và ZN02 vẫn bị loại theo bộ thử. Không tự tính lại tờ đã rà soát hoặc đã sửa tay trong đợt áp dụng quy tắc.

## Kết quả đối chiếu ngày 30/12/2026

Dùng kho thử PostgreSQL và Rule v2 phiên bản 8. Mở trang thử được HTTP 200. Kiểm tra giao diện bằng kiểm thử thành phần. Hai yêu cầu xem trước qua API thử đều thành công. Thử ghi bằng dịch vụ ứng dụng với các bảng tạm trên một kết nối riêng, tự hủy khi ngắt kết nối. Bốn ngoại lệ không được lưu thường trực.

| Phạm vi chưa đổi cấu hình | Số tờ | Số giấy phép | KPI trước | KPI sau |
|---|---:|---:|---:|---:|
| Năm 2026 | 31.694 | 572 | 76.221,6 | 76.221,6 |
| Tháng 12/2026 | 2.625 | 51 | 6.225 | 6.225 |

Báo cáo theo nhân viên và tổ cũng khớp. Khi áp dụng thử bốn ngoại lệ trên bản sao 532 tờ trong năm 2026, có 67 tờ chứa mã giấy phép nguồn.

| Khách | Tờ có mã | Điểm giấy phép trước | Điểm giấy phép sau | Tờ chờ |
|---|---:|---:|---:|---:|
| SOOSAN | 6 | 12 | 12 | 0 |
| Hanoi You Steel | 36 | 4 | 0 | 2 |
| Hanoi BS Steel | 14 | 6 | 4 | 1 |
| AK Specialty | 11 | 25 | 25 | 0 |
| Tổng | 67 | 47 | 41 | 3 |

Hệ thống từ chối lưu hồi tố khi thiếu xác nhận hợp lệ. Sau khi xác nhận trên bản sao tạm, dự báo đổi 3 tờ và thực tế đổi đúng 3 tờ. Lưu được 4 ngoại lệ, 1 phiên bản và 3 sự kiện. Đối chiếu lần hai không có tờ cần sửa.

Ba mã ZK02 đang trống bên thuê, mỗi mã tạm giữ 2 điểm trong kịch bản thử.

| Ngày khai | Số tờ | Khách |
|---|---|---|
| 24/03/2026 | 108081093520 | Hanoi BS Steel |
| 22/05/2026 | 108267310760 | Hanoi You Steel |
| 27/05/2026 | 108282515240 | Hanoi You Steel |

Thử tiếp trên cùng bản sao với giả định ba tờ này do khách trực tiếp thuê và tự xin ZK02. Lưu xong hết mã chờ, tổng KPI ba tờ vẫn là 9 điểm như dự báo sau khi tạm giữ. Thử gán G&B thật cho 11 tờ AK có mã, tổng KPI 11 tờ vẫn là 57, trong đó có 25 điểm giấy phép. Hai lần ghi đều khớp xem trước và không phát sinh việc cần ghi lại. Cần xác nhận căn cứ thực tế trước khi điều chỉnh kỳ cũ trên hệ thống vận hành.
