# Tra cứu có nguồn

## Bản tin và chuông

Tham khảo [lịch sử làm mới của Power BI](https://learn.microsoft.com/en-us/power-bi/connect-data/refresh-data) để tách giờ kiểm tra với lần đồng bộ thành công. Theo nguyên tắc [nhóm và khử trùng cảnh báo của Alertmanager](https://prometheus.io/docs/alerting/latest/alertmanager/), chuông hiển thị theo nhóm việc hiện tại, không cộng dồn từng lần kiểm tra.

Quản trị viên có quyền dùng trợ lý mở Bản tin vận hành hoặc hỏi về ECUS, bên thuê, tờ lệch, lịch gửi hay sao lưu. Bản tin chỉ đọc dữ liệu tại chỗ, không gửi nội dung câu hỏi này đi và không lưu ảnh chụp trạng thái vào hội thoại. Phân quyền theo từng chức năng. Khi mở chuông, đọc lại cảnh báo và đối chiếu với hộp thư đồng bộ và quản trị. Khi màn hình đang hiển thị, định kỳ cập nhật. Không tạo thêm tiến trình nền trên máy chủ.

## Hồ sơ và phân quyền
Giữ cửa sổ Trợ lý hiện có. Mỗi cuộc mới mặc định tra cứu nội bộ. Tại từng hồ sơ, nút “Hỏi trợ lý” mở lựa chọn ngay trong hồ sơ, không chuyển màn hình. Trình duyệt gửi loại yêu cầu, định danh và tùy chọn như ngày xem hoặc đại lý về máy chủ. Máy chủ đọc lại dữ liệu và xác định quyền từ phiên.
Dùng điểm trong báo cáo, không ghi lại tờ khai, phiếu hoặc quy tắc. Hiện nguồn, kỳ và điều kiện áp dụng. Tách ghi nhớ cá nhân qua định danh riêng trong kho hiện hành để không phải chuyển đổi dữ liệu cũ.

Tra cứu cần quyền dùng trợ lý. Quản trị xem toàn công ty. Trưởng tổ xem tổ liên kết. Các tài khoản còn lại chỉ xem cá nhân liên kết. Thiếu liên kết thì dừng, không dùng tên đăng nhập thay tên nhân viên. Người chỉ được xem tờ khai không thấy máy hoặc người truyền qua trợ lý. Khi đổi phạm vi, hội thoại cũ, thẻ đề nghị và bản tin khác phạm vi không được dùng lại.

Khi người dùng chọn kết nối AI đã cấu hình, máy chủ gửi chủ đề đã lọc, tên trang, vai trò, kỳ và kết quả công cụ đã thay tên bằng bí danh. Số liệu vẫn đi qua bên cung cấp. Bản tin có lịch riêng cũng áp dụng ẩn tên. Các câu có bộ lọc và câu được nhận diện là tra cứu theo tên, MST hoặc số tờ được xử lý nội bộ. Tra cứu theo mẫu có giới hạn nên cần đối chiếu kỳ và nguồn. Ngày ghi trong câu hỏi có thể cần được chọn lại trên giao diện.

Hồ sơ MST đối chiếu người truyền chính thức trong 90 ngày. Xem trước đại lý chỉ dành cho quản trị, tính trên các tờ chờ xác nhận có bên thuê phù hợp, chưa rà soát, chưa có đại lý, từ 01/12/2026 đến ngày xem. Hiển thị tổng số tờ và tối đa 20 số tờ gần nhất. Quyết định của người dùng và điểm đã lưu được giữ nguyên.
