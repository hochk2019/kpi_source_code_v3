# Thiết kế

- Phần Quan hệ với Golden nằm trong hồ sơ MST. Khách chỉ làm dịch vụ cũng mở được phần này từ danh mục Khách dịch vụ. Dùng ngày hiệu lực theo giờ Việt Nam, từ hôm nay trở đi. Giữ lịch sử đầy đủ khi sửa cùng một ngày và bảo vệ khỏi hai người ghi đè.
- Bảng lịch sử riêng theo MST lưu vai trò, phạm vi, đại lý, ngày hiệu lực và người lưu. Giai đoạn phân công, liên kết đại lý HQ, dữ liệu tính KPI và phiếu cũ giữ đường ghi hiện hành.
- Vai trò hiện tại lấy từ bản lưu gần nhất có hiệu lực vào ngày xem. Hồ sơ chưa nhập vai trò hiện Chưa phân loại. Đại lý có MST trong danh mục HQ được dùng làm bên thuê nếu chưa có vai trò thương mại phủ định. Khi chuyển vai trò đại lý, yêu cầu xử lý các khách liên kết bị ảnh hưởng trước.
- GET và PUT /api/v4/mst-roles/:mst trong phiên đăng nhập. Quyền ghi dùng mstEdit hoặc accountManage. GET /api/v4/mst-roles/:mst/payer nhận ngày dịch vụ và trả về đúng định danh bên thuê dùng trong phiếu hiện hành. Dùng gợi ý bằng thao tác chủ động. Đường tính điểm giữ nguyên.

- Mở hồ sơ chung và khách theo ngày từ tab Đại lý HQ. Hồ sơ đọc cả liên kết Đại lý HQ của hệ thống tính điểm và quan hệ thương mại. GET /api/v4/mst-roles/:mst/clients dùng phiên đăng nhập và ngày xem.
- Đổi MST hoặc xóa đại lý kiểm tra giai đoạn hiện tại và đã hẹn trong cùng giao dịch với thao tác ghi. Việc sửa tên hoặc nhãn khi giữ MST dùng các kiểm tra cũ.
- Phiếu dịch vụ lưu MST và tên doanh nghiệp được phục vụ theo danh mục ở thời điểm lưu. Phiếu cũ để trống hai trường. Giữ nguồn người nhận điểm, mức điểm và ngày làm. Chống nhập lặp vẫn xét các phiếu cũ, hai doanh nghiệp được phục vụ xác định khác nhau có thể có hai phiếu cùng bên thuê cho hai công việc. Giao diện, Excel và Báo cáo điểm cộng trừ đọc các trường đã lưu.
