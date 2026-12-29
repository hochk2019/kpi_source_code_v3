# Vai trò MST theo ngày hiệu lực

## cng-1idv

- Hồ sơ đối tác tính cả liên kết HQ cũ nhưng đường nhập mới chỉ đọc vai trò theo ngày. Từ 01/12/2026, khi chưa có vai trò tại ngày khai, dùng liên kết HQ cũ. Một bên duy nhất phù hợp thì tự nhận, nhiều liên kết cũ hoặc tên nguồn mâu thuẫn phải chờ duyệt.
- Vai trò mới luôn ưu tiên theo ngày khai. Rà lại các tờ thiếu đại lý và tờ hệ thống đã tự gán khác khi đổi vai trò. Giữ tờ đã duyệt, sửa tay, bị xóa và lịch sử trước mốc. Cho xem chênh lệch điểm theo quy tắc ngày khai trước khi ghi.

## cng-0yvx — Hồ sơ chung

- Người có quyền Sửa MST hoặc quản trị tài khoản được sửa tên đầy đủ và viết tắt theo MST. Cho phép bỏ viết tắt. Lưu lịch sử và chặn ghi đè khi hai người cùng sửa.
- Quan hệ hiện hành ưu tiên vai trò theo ngày. Khi chưa khai vai trò và chỉ có liên kết HQ, hiện nguồn cũ cho hôm nay. Không suy ngược cho ngày khác. Nguồn khác nhau cần đối chiếu. Quản trị được xác nhận giữ vai trò hoặc sửa vai trò.
- Tên dùng tính giấy phép, phân công, phiếu đã lưu và tờ khai cũ được giữ nguyên. Không nhận diện MST theo tên gần giống.
- Hiển thị số tờ theo bên thuê, phiếu đã duyệt theo quyền, máy truyền, loại trừ giấy phép và danh sách khách. Nhắc các quan hệ cần xem trong bản tin và chuông quản trị.

## cng-easi — Đối tác dịch vụ

- Gộp hai tab đại lý và khách dịch vụ, giữ đường dẫn cũ và quyền xem, sửa. Một MST xuất hiện một lần kể cả khi có tên viết tắt trong danh mục HQ.
- Phân biệt đại lý thuê Golden, khách dịch vụ lẻ, tên chưa đủ hồ sơ. Doanh nghiệp qua đại lý tìm được từ đại lý. Khách trực tiếp có mở tờ khai vẫn ở Gán MST.
- Phiếu và nhập Excel dùng đúng vai trò ngày thực hiện. Giữ tên, mã đã lưu khi sửa ghi chú. Không thay liên kết HQ, lịch sử phân công hoặc quy tắc KPI.

## cng-tcxa — Chỉ dịch vụ

Với vai trò đã xác nhận đang hiệu lực theo ngày Việt Nam, chọn phiên bản mới nhất nếu cùng ngày. Bất kể quan hệ, nếu chỉ làm dịch vụ, hiển thị “Không cần gán” khi không có tờ khai còn tồn tại, “Cần kiểm tra” khi có ít nhất một tờ chưa xóa. Kiểm tra cả hồ sơ dịch vụ chưa có giai đoạn. Bảng, bộ đếm, liên kết lọc và hồ sơ dùng cùng kết quả. Chuông của người có quyền sửa MST gợi ý kiểm tra thay vì nhắc gán nhân viên. Không tự đổi vai trò, lịch sử, bên thuê hay KPI. Hồ sơ chưa phân loại và phạm vi có mở tờ khai giữ quy tắc cũ.

## Bổ sung 1A và 2B, cng-324k

- Lan chọn cho phép một MST làm trực tiếp và qua nhiều đại lý đồng thời. Mỗi giai đoạn có một đại lý mặc định để gợi ý, các đại lý khác và lựa chọn làm trực tiếp.
- Tờ mới chưa rõ bên thuê chỉ nhận gợi ý. Người có quyền sửa tờ khai xác nhận từng tờ hoặc nhiều tờ cùng bên thuê. Không dùng danh sách các bên thuê để loại trừ giấy phép cùng lúc.
- Không thay phân công nhập, xuất, công thức điểm, dữ liệu đã lưu hay tờ đã rà soát. Chỉ triển khai trên kho thử.

Lan đã duyệt bản xem trước và yêu cầu triển khai trên môi trường thử. Quản trị viên và người có quyền sửa MST được lưu vai trò và xem lịch sử. Tài khoản chỉ xem được tra cứu. Vai trò gồm Khách trực tiếp, Khách qua đại lý và Đại lý thuê Golden. Phạm vi mở tờ khai và dịch vụ khác được chọn độc lập.

Lưu vai trò giữ cách phân công nhập, xuất theo giai đoạn, trạng thái Chờ gán, đại lý dùng trong quy tắc KPI và phiếu đã lưu. Gợi ý bên thuê trên phiếu mới lấy theo ngày làm dịch vụ và để người lập xác nhận. Mọi hồ sơ cũ giữ nguyên cho đến khi có phân loại xác nhận. Môi trường thử dùng PostgreSQL. Không push, cập nhật Docker hay commit khi chưa được yêu cầu.

Lan duyệt thêm ba bước. Mở cùng hồ sơ từ Gán MST, Đại lý HQ và Khách dịch vụ. Kiểm tra khách liên kết hiện tại và đã hẹn trước khi đổi MST hoặc xóa đại lý. Lưu nơi được phục vụ cùng bên thuê trên phiếu dịch vụ mới, đưa cả hai vào tra cứu và xuất báo cáo.
