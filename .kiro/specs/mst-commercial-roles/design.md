# Thiết kế

## cng-1idv

Tách phần tra cứu dùng chung cho nhập, xem trước và ghi. Nhận diện bằng MST hoặc khóa liên kết riêng nếu thiếu MST. Tờ có quyết định đã xác nhận được giữ nguyên. Trong Công cụ, Xác nhận bên thuê giữ danh sách chờ và bổ sung Rà soát đại lý, tìm theo MST, chọn tối đa 50 dòng, xem điểm trước và sau. Kiểm tra lại người dùng, phiên bản dữ liệu, vai trò, mã giấy phép và điểm trong giao dịch trước khi ghi cả lô. Không thay công thức hay sửa giai đoạn phân công.

## cng-0yvx — Nhận diện theo MST

Cấu trúc 040 thêm lịch sử tên và xác nhận theo MST. Bản tên mới nhất áp dụng cho hồ sơ, phiếu mới và danh sách. Giữ khóa và nhãn HQ gốc, không viết lại dữ liệu lịch sử. Mỗi xác nhận gắn với phiên bản vai trò và bộ nhãn HQ kèm MST, thay đổi nguồn sẽ yêu cầu xem lại khi vẫn lệch. Tính số khách riêng theo từng đại lý, phân biệt số tờ đứng tên khách với số tờ đã xác định đại lý. Thống kê chi tiết chỉ tải khi mở. Công cụ HQ cũ dành cho tên khai báo và bổ sung MST.

## cng-easi — Phương án B

Gán MST | Đối tác dịch vụ | Máy tính | Cần xem phân công

Danh mục đối tác đọc theo MST từ phân công, khách dịch vụ và đại lý cũ. Giữ riêng các tên chưa có MST. Ưu tiên vai trò có hiệu lực gần nhất, cùng ngày thì lấy lần lưu cuối. Không có vai trò thì dùng thông tin danh mục cũ. Giữ mã đại lý cũ khi còn là đại lý, cho phép nhập mã cũ nếu xác định đúng MST. Tạo đối tác và lưu vai trò trong cùng giao dịch, không thêm giai đoạn phân công. Các công cụ liên kết HQ giữ nguyên nguồn dữ liệu.

## cng-tcxa — Trạng thái của MST chỉ làm dịch vụ

Danh sách và hồ sơ đọc vai trò mới nhất đã đến ngày hiệu lực tại Việt Nam. Nếu chỉ làm dịch vụ thì số tờ chưa xóa quyết định nhãn. Tính cả tờ đã có trước ngày hiệu lực để quản trị viên có thể kiểm tra. Không tự đổi trạng thái lưu trong từng giai đoạn. Khi phạm vi có mở tờ khai, trạng thái phân công cũ được tính lại từ các giai đoạn.

Hồ sơ có vai trò đã lưu trong danh mục khách dịch vụ hoặc đại lý có thể chưa có giai đoạn. Khi đó chỉ đưa hồ sơ vào kết quả đọc. Không cho gán nhanh, gán hàng loạt, sửa giai đoạn hay áp dụng lại trong lúc chỉ làm dịch vụ. Xuất danh sách có một dòng cho hồ sơ chưa từng phân công, để trống ngày, nhân viên và người gán. Với hồ sơ đã có giai đoạn, giữ các dòng lịch sử và hiển thị trạng thái theo phạm vi hiện tại.

Chuông tải lại khi mở và gộp các MST chỉ làm dịch vụ có tờ khai vào một mục. Người có quyền sửa MST hoặc quản lý tài khoản mở danh sách theo trạng thái review. Hồ sơ có liên kết tìm tờ khai theo MST trên mọi kỳ. Khi không còn tờ nào chưa xóa, cảnh báo tự mất ở lần đọc tiếp theo.

## Bổ sung nhiều bên thuê

Migration 039 bổ sung danh sách đại lý khác và quyền làm trực tiếp theo từng phiên bản vai trò. Vai trò hiệu lực gần nhất tại ngày khai quyết định các lựa chọn, cùng ngày ưu tiên lần lưu sau. Gợi ý phiếu dịch vụ tra theo ngày làm. Danh sách Gán MST hiện bên thuê riêng với liên kết HQ cũ.

Tờ mới từ 01/12/2026 thuộc hồ sơ mở tờ khai lưu các lựa chọn lúc nhập. Một đại lý duy nhất khi nguồn trống hoặc một tên khớp duy nhất trong nguồn được nhận tự động. Thiếu căn cứ thì lưu trạng thái chờ, đại lý để trống, chỉ tính điểm tạm theo quy tắc chung. Mỗi tờ chọn đúng một đại lý hoặc trực tiếp. Không hồi tố. Hàng chờ trong Tờ khai → Công cụ → Xác nhận bên thuê chỉ hiển thị tờ chưa xóa và chưa rà soát.

Hai đường dẫn pending-payers và confirm-payers trong /api/v4/mst-roles yêu cầu quyền sửa tờ khai hoặc quản trị tài khoản. Tối đa 50 tờ một lần. Khi xác nhận, khóa theo thứ tự id và kiểm tra mọi lựa chọn trong cùng giao dịch. Đối chiếu mã gốc theo ngày khai, giữ số lượng giấy phép nhập tay, lưu lịch sử. Dừng toàn bộ lượt nếu một tờ đã đổi trạng thái. Không ghi ngược đại lý vào liên kết HQ cũ.

- Phần Quan hệ với Golden nằm trong hồ sơ MST. Khách chỉ làm dịch vụ cũng mở được phần này từ danh mục Khách dịch vụ. Dùng ngày hiệu lực theo giờ Việt Nam, từ hôm nay trở đi. Giữ lịch sử đầy đủ khi sửa cùng một ngày và bảo vệ khỏi hai người ghi đè.
- Bảng lịch sử riêng theo MST lưu vai trò, phạm vi, đại lý, ngày hiệu lực và người lưu. Giai đoạn phân công, liên kết đại lý HQ, dữ liệu tính KPI và phiếu cũ giữ đường ghi hiện hành.
- Vai trò hiện tại lấy từ bản lưu gần nhất có hiệu lực vào ngày xem. Hồ sơ chưa nhập vai trò hiện Chưa phân loại. Đại lý có MST trong danh mục HQ được dùng làm bên thuê nếu chưa có vai trò thương mại phủ định. Khi chuyển vai trò đại lý, yêu cầu xử lý các khách liên kết bị ảnh hưởng trước.
- GET và PUT /api/v4/mst-roles/:mst trong phiên đăng nhập. Quyền ghi dùng mstEdit hoặc accountManage. GET /api/v4/mst-roles/:mst/payer nhận ngày dịch vụ và trả về đúng định danh bên thuê dùng trong phiếu hiện hành. Dùng gợi ý bằng thao tác chủ động. Đường tính điểm giữ nguyên.

- Mở hồ sơ chung và khách theo ngày từ tab Đại lý HQ. Hồ sơ đọc cả liên kết Đại lý HQ của hệ thống tính điểm và quan hệ thương mại. GET /api/v4/mst-roles/:mst/clients dùng phiên đăng nhập và ngày xem.
- Đổi MST hoặc xóa đại lý kiểm tra giai đoạn hiện tại và đã hẹn trong cùng giao dịch với thao tác ghi. Việc sửa tên hoặc nhãn khi giữ MST dùng các kiểm tra cũ.
- Phiếu dịch vụ lưu MST và tên doanh nghiệp được phục vụ theo danh mục ở thời điểm lưu. Phiếu cũ để trống hai trường. Giữ nguồn người nhận điểm, mức điểm và ngày làm. Chống nhập lặp vẫn xét các phiếu cũ, hai doanh nghiệp được phục vụ xác định khác nhau có thể có hai phiếu cùng bên thuê cho hai công việc. Giao diện, Excel và Báo cáo điểm cộng trừ đọc các trường đã lưu.
