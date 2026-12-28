# Nghiệm thu Trợ lý trên kho thử

## Đợt 3 và 4 ngày 27/12/2026

Đợt 1 và 2 đã được commit cục bộ ở `a84ba2f4`. Đợt 3 và 4 đang ở thư mục làm việc. Không triển khai Docker.

### Cách dùng

1. Đăng nhập tài khoản quản trị có quyền dùng Trợ lý trên [máy thử](http://127.0.0.1:4180/). Bấm **Trợ lý → Bản tin vận hành** hoặc hỏi “ECUS đã đồng bộ chưa?”. Chọn **Tải lại** để lấy dữ liệu hiện tại. Thời điểm kiểm tra khác với lần đồng bộ thành công gần nhất.
2. Chọn **Xem tờ lệch** để xem tất cả kỳ hoặc **Xem tờ chờ xác nhận** để mở hộp xác nhận bên thuê. Chọn **Mở cài đặt đồng bộ** để xem lịch. **Xem lịch gửi** và **Xem sao lưu** mở đúng tab quản trị. Đường dẫn chỉ mở màn hình, người dùng vẫn quyết định mọi thay đổi.
3. Bấm chuông trên thanh đầu trang để xem nhóm việc cần xử lý. Mỗi nhóm cảnh báo thêm một mục trên chuông dù có nhiều tờ. Chuông làm mới lúc mở, sau sự kiện thay đổi đồng bộ, khi quay lại trang và mỗi 5 phút trong lúc trang hiện. ECUS giữ ngưỡng cảnh báo từ hai lần lỗi liên tiếp và cơ chế Đã xem hiện hành. Không gửi thư cảnh báo ra ngoài.

Chỉ hiển thị nguồn được cấp quyền. Bản tin không cần khóa AI và không lưu vào hội thoại. Lịch báo cáo hiển thị riêng lần gửi thử gần nhất và tình trạng gửi theo lịch đang bật. Nếu có nhiều lịch lỗi, nêu tối đa ba lịch lỗi gần đây. Khi một nguồn không đọc được, trạng thái là chưa xác định. Không đồng nhất với số 0.

### Đã kiểm tra

Chạy toàn bộ dự án sau hai đợt mới. 791 tệp đạt, 8.715 ca thành công, 0 lỗi. Hai ca cần PostgreSQL riêng chưa chạy theo điều kiện có sẵn.

- Trên kho thử, đồng bộ tự động gần nhất lúc 21:25 và nhập thủ công gần nhất lúc 20:35 ngày 27/12/2026. Đã đối chiếu loại tác vụ trong lịch sử nhập. Có thư gửi thử thành công trong khi gửi theo lịch đang tắt.
- Đếm được 16.743 tờ lệch trên tất cả các kỳ, khớp kết quả trang Tờ khai sau khi bấm chuông. Đây là trạng thái lệch theo bộ lọc hiện có, không phải số tờ vừa phát sinh hay kết luận cần sửa toàn bộ. Có 0 tờ đủ điều kiện chờ xác nhận bên thuê.
- Trong số đó có 15.340 tờ trước tháng 12 và [1.403 tờ trong tháng 12/2026](http://127.0.0.1:4180/?section=operations&tab=import&importTab=list&range=custom&from=2026-12-01&to=2026-12-31&flags=mismatch). Số liệu này thuộc kho thử tại thời điểm kiểm tra. Đợt này không chạy phân loại lại hay cập nhật lịch sử.
- Kiểm tra cửa sổ 390, 768 và 1440 px, giao diện sáng và tối. Đã mở đủ 5 đích, đóng hộp bên thuê, làm mới bản tin, mở lại chuông, xác minh khách không vào được. Không có lỗi trình duyệt hoặc yêu cầu ghi của trợ lý. Kiểm thử tự động mô phỏng lỗi từng nguồn, lỗi theo lịch, mất quyền, trùng giữa hộp thư, đồng bộ xong trong khi chuông đang tải.
- Trước và sau lượt nghiệm thu, 37.604 tờ, 292 phiếu, 5 dòng vai trò, 1 lượt trợ lý và 2 tin nhắn có sẵn đều giữ nguyên. Bảng nhân viên, tổ, tổng tờ và điểm của ba kỳ bên dưới không đổi. Không chạy đồng bộ, sao lưu hay gửi thư thật để tạo lỗi.

## Đợt 1 và 2

## Cách thử

1. Mở [báo cáo tháng 12](http://127.0.0.1:4180/?tab=reports&view=overview&range=custom&from=2026-12-01&to=2026-12-31). Mở Trợ lý và hỏi “Tổng quan KPI kỳ này”. Kiểm tra nguồn báo cáo. Chọn Sổ tay để lưu riêng hoặc đề nghị dùng chung. Chỉ mục dùng chung đã duyệt mới xuất hiện với người khác.
2. Mở chi tiết tờ khai, chọn Hỏi trợ lý. Xem giai đoạn phân công, bên thuê, căn cứ tính điểm và mã giấy phép loại trừ. Người có quyền sửa tờ xem được thêm dấu vết ECUS. Dữ liệu XML không đủ để kết luận ai làm nháp.
3. Trong Gán MST và Đại lý, mở MST 2300944637, chọn Hỏi trợ lý và ngày xem. Quản trị có thể chọn Nếu chọn FCL hoặc Xem các MST cần rà soát. Nhiều người truyền là dấu hiệu để kiểm tra thêm, không tự sửa phân công.
4. Mở phiếu điểm để kiểm tra trạng thái duyệt, số lượng, đơn điểm và bên thuê. Mở Quy tắc KPI để so bộ đã lưu với bộ có hiệu lực tại ngày chọn. Bản nháp chưa lưu không được tính.

## Đối chiếu ngày 27/12/2026

| Kỳ | Tờ khai | Điểm | Dòng nhân viên | Bộ lọc phiếu |
|---|---:|---:|---:|---:|
| Tháng 11/2026 | 2.534 | 5.262,8 | 24 | 6 |
| Tháng 12/2026 | 2.189 | 4.450,8 | 22 | 7 |
| 14–20/12/2026 | 555 | 1.203,3 | 22 | 6 |

Đợt 1 (cng-9ktz) dùng cùng nguồn báo cáo. Cả ba kỳ khớp tổng, điểm, thứ hạng và kết quả lọc phiếu. Dữ liệu báo cáo theo nhân viên và tổ trước và sau trùng nhau. Đã hỏi trực tiếp tổng tháng 12, kiểm tra lưu và xóa ghi nhớ riêng trên giao diện và trong kho thử. Đã đối chiếu thêm với trang Tờ khai tháng 12 qua API. Tổng 2.189, loại A11 có 47, xuất có 1.029, chưa gán có 572 và bộ lọc kết hợp không có tờ đều khớp.

Đợt 2 (cng-4amg) đã mở cả bốn loại hồ sơ, xem trước FCL và danh sách rà soát. Đã kiểm tra cửa sổ rộng 390, 768, 1024 và 1440 px ở chế độ sáng và tối. Khách chưa đăng nhập không thấy nút hỏi. Sau khi dọn dữ liệu thử còn 37.604 tờ, 292 phiếu, 5 dòng vai trò như trước. Không có ghi nhớ, tin nhắn, lượt sử dụng hoặc hành động thử còn lại.

Kiểm tra trên PostgreSQL thử ở 4180/5001. Kết nối AI bên ngoài được mô phỏng trong kiểm thử tự động. Chưa đánh giá chất lượng diễn đạt của nhà cung cấp thật.

Toàn bộ 790 tệp kiểm thử đạt với 8.699 ca thành công, 0 lỗi. Hai ca yêu cầu cơ sở PostgreSQL riêng trong cutoverIntegrationSmoke và pgWriteVersion không chạy theo điều kiện có sẵn. Kiểm tra kiểu hai phía và biên dịch máy chủ thành công. Kiểm tra mã còn 8 cảnh báo có sẵn.
