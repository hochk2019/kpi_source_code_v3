# Tra cứu có nguồn

## Kinh nghiệm vận hành

Đợt 5–7 dùng [bốn nguồn nội bộ](learning.md). Dữ liệu ví dụ, tỷ lệ và tờ cần xem được tính lại khi đọc. Chỉ lưu quyết định duyệt, bỏ qua hoặc dừng trong ai_actions loại pattern_rule đã hoàn tất, không đi vào hàng chờ thao tác nghiệp vụ. Kiểm tra phiên bản và cập nhật có điều kiện tránh ghi đè quyết định ở máy khác. Đổi ngưỡng giữ mốc duyệt, kích hoạt lại đặt mốc mới. Xóa quyết định giữ nguyên dữ liệu nguồn. Không cần thay đổi cấu trúc bảng.

Chuông chỉ đọc lịch sử khi có quy tắc đã duyệt và tài khoản đủ quyền. Mỗi lần kiểm tra chỉ hiện một mục gợi ý tổng hợp. Khi mở danh sách, liên kết đến đúng tờ, không điền sẵn đại lý. Dữ liệu có thể thay đổi sau khi mở. Bấm Tải lại để kiểm tra lại.

## Bản tin và chuông

Tham khảo [lịch sử làm mới của Power BI](https://learn.microsoft.com/en-us/power-bi/connect-data/refresh-data) để tách giờ kiểm tra với lần đồng bộ thành công. Theo nguyên tắc [nhóm và khử trùng cảnh báo của Alertmanager](https://prometheus.io/docs/alerting/latest/alertmanager/), chuông hiển thị theo nhóm việc hiện tại, không cộng dồn từng lần kiểm tra.

Quản trị viên có quyền dùng trợ lý mở Bản tin vận hành hoặc hỏi về ECUS, bên thuê, tờ lệch, lịch gửi hay sao lưu. Bản tin chỉ đọc dữ liệu tại chỗ, không gửi nội dung câu hỏi này đi và không lưu ảnh chụp trạng thái vào hội thoại. Phân quyền theo từng chức năng. Khi mở chuông, đọc lại cảnh báo và đối chiếu với hộp thư đồng bộ và quản trị. Khi màn hình đang hiển thị, định kỳ cập nhật. Không tạo thêm tiến trình nền trên máy chủ.

## Tìm hướng dẫn theo nghĩa (cng-rhb9)

Tái dùng kết nối Workers AI đã bật. Máy chủ gọi mô hình tìm kiếm BGE-M3 qua API embeddings, so độ tương đồng giữa câu hỏi và các mục trợ giúp ngay trong ứng dụng. Chỉ giữ kết quả mã hóa của hướng dẫn trong bộ nhớ, làm mới khi nội dung hoặc tài khoản Cloudflare đổi. Chỉ trả nguyên hướng dẫn khi đủ chắc chắn. Thiếu căn cứ thì hỏi lại. Không cho BGE-M3 gọi công cụ, ghi dữ liệu hay tính điểm.

## Hồ sơ và phân quyền
Giữ cửa sổ Trợ lý hiện có. Quản trị viên đặt mặc định dùng AI, từng người chọn riêng theo tài khoản trên trình duyệt. Mở cuộc mới giữ lựa chọn. Tại từng hồ sơ, nút “Hỏi trợ lý” mở lựa chọn ngay trong hồ sơ, không chuyển màn hình. Máy chủ đọc lại dữ liệu và xác định quyền từ phiên.
Dùng điểm trong báo cáo, không ghi lại tờ khai, phiếu hoặc quy tắc. Hiện nguồn, kỳ và điều kiện áp dụng. Tách ghi nhớ cá nhân qua định danh riêng trong kho hiện hành để không phải chuyển đổi dữ liệu cũ.

Tra cứu cần quyền dùng trợ lý. Quản trị xem toàn công ty. Trưởng tổ xem tổ liên kết. Các tài khoản còn lại chỉ xem cá nhân liên kết. Thiếu liên kết thì dừng, không dùng tên đăng nhập thay tên nhân viên. Người chỉ được xem tờ khai không thấy máy hoặc người truyền qua trợ lý. Khi đổi phạm vi, hội thoại cũ, thẻ đề nghị và bản tin khác phạm vi không được dùng lại.

Khi bật AI, máy chủ có thể gửi nguyên văn câu hỏi, ngữ cảnh các lượt đã dùng kết nối trong cùng hội thoại và kết quả công cụ đã ẩn tên. Hướng dẫn thao tác, sổ tay đã duyệt, thứ hạng và ngày hỏi cụ thể ưu tiên nguồn nội bộ. Kỳ viết trong câu ưu tiên hơn kỳ màn hình. Câu tiếp nối dùng lại tiêu chí và kỳ, đọc lại báo cáo trong quyền hiện tại. Bản tin có lịch riêng cũng áp dụng ẩn tên.

Hồ sơ MST đối chiếu người truyền chính thức trong 90 ngày. Xem trước đại lý chỉ dành cho quản trị, tính trên các tờ chờ xác nhận có bên thuê phù hợp, chưa rà soát, chưa có đại lý, từ 01/12/2026 đến ngày xem. Hiển thị tổng số tờ và tối đa 20 số tờ gần nhất. Quyết định của người dùng và điểm đã lưu được giữ nguyên.
