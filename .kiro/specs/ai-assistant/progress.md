# Nghiệm thu hai đợt Trợ lý trên kho thử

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

Kiểm tra trên PostgreSQL thử ở 4180/5001. Kết nối AI bên ngoài được mô phỏng trong kiểm thử tự động. Chưa đánh giá chất lượng diễn đạt của nhà cung cấp thật. Bản tin tình trạng đồng bộ, gửi thư và sao lưu thuộc đợt 3, chưa triển khai.

Toàn bộ 790 tệp kiểm thử đạt với 8.699 ca thành công, 0 lỗi. Hai ca yêu cầu cơ sở PostgreSQL riêng trong cutoverIntegrationSmoke và pgWriteVersion không chạy theo điều kiện có sẵn. Kiểm tra kiểu hai phía và biên dịch máy chủ thành công. Kiểm tra mã còn 8 cảnh báo có sẵn.
