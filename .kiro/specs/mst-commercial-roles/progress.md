# Tiến độ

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
