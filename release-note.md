# Ghi chú phát hành — Nâng cấp khu vực Quản trị

Bản cập nhật này làm mới toàn bộ khu vực **Quản trị** và một số phần khung ứng dụng (đăng nhập,
chuông thông báo, tìm kiếm Ctrl K, màn hình báo lỗi). Viết cho người dùng và người cài đặt,
không dùng thuật ngữ kỹ thuật.

---

## 1. Người dùng được gì

### Trang Quản trị mới — một cửa, năm mục

Trước đây các công cụ quản trị nằm rải rác ở nhiều trang (Sức khỏe dữ liệu, Tài khoản, Nhật ký,
Lịch sử xuất, Trợ lý AI). Nay gom về **một trang Quản trị** duy nhất với 5 mục:

| Mục | Bạn xem và làm được gì |
|---|---|
| **Tình trạng hệ thống** | Việc cần xử lý (tờ khai thiếu, phiếu chờ duyệt, lỗi đồng bộ), hoạt động gần đây, tình trạng nguồn dữ liệu và kho dữ liệu. |
| **Nhật ký** | Ai đã làm gì, lúc nào — do máy chủ ghi, không ai sửa hay xóa được. Có bộ lọc và tải về CSV. Lịch sử xuất báo cáo cũng nằm ở đây. |
| **Truy cập** | Ai đang đăng nhập, từ máy nào, trình duyệt nào. Đặt tên máy cho dễ nhận biết, chặn một máy lạ, đăng xuất một phiên từ xa, xem lịch sử đăng nhập. |
| **Tài khoản** | Tạo tài khoản, khóa/mở khóa, đặt lại mật khẩu, phân quyền từng quyền cho từng người. |
| **Sao lưu** | Bật sao lưu tự động hàng ngày, chọn thư mục giữ bản sao, sao lưu ngay khi cần, tải bản sao về, khôi phục dữ liệu (có xem trước khác biệt và nút hoàn tác). |

Mỗi người chỉ thấy những mục mình có quyền — ví dụ người chỉ có quyền "xem nhật ký" thì chỉ thấy
mục Nhật ký.

### Đăng nhập và mật khẩu chặt chẽ hơn

- Màn hình đăng nhập là một biểu mẫu thật: nhấn Enter là đăng nhập, có nút Hiện/Ẩn mật khẩu,
  thông báo lỗi rõ ràng bằng tiếng Việt (kể cả khi nhập sai nhiều lần bị tạm khóa).
- Khi quản trị viên cấp **mật khẩu tạm** (tài khoản mới hoặc đặt lại mật khẩu), người dùng
  **bắt buộc phải đổi mật khẩu ngay lần đăng nhập đầu tiên** — không bỏ qua được.

### Chuông thông báo gọn lại

Chuông chỉ hiện **việc thuộc quyền của bạn** và đang chờ xử lý: phiếu điểm chờ duyệt, tình trạng
đồng bộ, mã loại hình chưa biết, và (riêng quản trị viên) việc cần xử lý của hệ thống. Không còn
cập nhật liên tục gây nhiễu — chuông kiểm tra khi bạn mở.

### Tìm kiếm Ctrl K nhanh và đúng hơn

- Gõ từ 2 ký tự là tìm trên máy chủ: nhân viên, doanh nghiệp (MST), tờ khai — mở thẳng đến đúng
  người/đúng trang.
- Các lệnh điều hướng (đi tới trang nào đó), đổi giao diện sáng/tối, đăng xuất vẫn như cũ.
- Đã bỏ các lệnh lỗi thời không còn tác dụng.

### Màn hình báo lỗi rõ ràng

Khi một trang gặp lỗi, bạn thấy: **"Trang này gặp lỗi — Tải lại trang. Nếu vẫn lỗi, báo quản trị
viên kèm thời điểm xảy ra."** kèm nút **Tải lại trang** bấm là tải lại thật.

### Quản trị viên có thêm hai công cụ mới

- **Xem thử**: quản trị viên có thể xem hệ thống đúng như một tài khoản khác thấy (chỉ xem,
  không lưu được gì) — tiện khi cần kiểm tra quyền hoặc hỗ trợ người dùng. Có thanh thông báo
  rõ ràng và nút **Thoát xem thử**.
- **Chặn máy**: chặn một máy tính lạ truy cập hệ thống. Máy bị chặn thấy thông báo rõ ràng và
  không vào được nữa.

### Ứng dụng mở nhanh hơn

Phần mềm đọc/ghi file Excel (chỉ cần khi nhập hoặc xuất tờ khai, báo cáo) không còn được tải ngay
khi mở ứng dụng nữa. Dung lượng phải tải lúc mở trang giảm khoảng **46%** so với trước — trang
hiện ra nhanh hơn rõ rệt, nhất là máy yếu hoặc mạng chậm. Việc xuất Excel vẫn hoạt động bình
thường (đã kiểm chứng).

### Những thứ đã bỏ

- Trợ lý AI cũ (ít dùng, chi phí duy trì cao).
- Các trang quản trị cũ rời rạc — mọi chức năng đã chuyển vào trang Quản trị mới, liên kết cũ
  tự động chuyển hướng.
- Màu sắc hiển thị đồng nhất hơn trong cả hai chế độ sáng/tối.

---

## 2. Cách thử từng mục Quản trị

Đăng nhập bằng tài khoản quản trị, mở mục **Quản trị** trên thanh bên (biểu tượng lá chắn).

1. **Tình trạng hệ thống**: mở ra là thấy ngay "Việc cần xử lý" — thử bấm một dòng để đi thẳng
   tới nơi cần xử lý. Kéo xuống xem hoạt động gần đây và tình trạng nguồn dữ liệu.
2. **Nhật ký**: thử lọc theo người thực hiện hoặc loại việc; bấm "Tải về CSV" để tải file về
   máy. Chuyển sang phần "Xuất báo cáo" để xem lịch sử ai đã xuất báo cáo nào.
3. **Truy cập**: thấy máy bạn đang dùng được đánh dấu "Máy bạn đang dùng". Thử đặt tên cho máy
   (ví dụ "Máy Lan"). Xem danh sách phiên đang đăng nhập và lịch sử đăng nhập.
4. **Tài khoản**: thử tạo một tài khoản mới — hệ thống cấp mật khẩu tạm, và tài khoản đó phải
   đổi mật khẩu ngay lần đầu đăng nhập. Mở một tài khoản để xem và sửa từng quyền.
5. **Sao lưu**: xem trạng thái sao lưu tự động. Thử bấm "Sao lưu ngay" — vài giây sau có bản sao
   mới trong danh sách. Thử "Tải về" một bản về máy.

Người không có quyền quản trị sẽ không thấy mục Quản trị — không cần làm gì.

---

## 3. Việc người quản trị / người cài đặt phải làm sau khi cập nhật

Bốn việc sau **bắt buộc hoặc cần kiểm tra ngay sau khi cập nhật phần mềm lên máy chủ thật**:

1. **Chạy migration 028** (cập nhật cấu trúc cơ sở dữ liệu) — thêm các cột phục vụ theo dõi đăng
   nhập, bảng nhật ký hệ thống, bảng theo dõi truy cập, và dọn sạch một lần các giá trị quyền
   cũ không còn đúng nghĩa. Chạy một lần ngay sau khi cập nhật phần mềm, trước khi mở cho
   người dùng. Nếu chưa chạy, các mục Quản trị sẽ không có dữ liệu đúng.
2. **Chọn thư mục giữ bản sao lưu** — vào Quản trị → Sao lưu, bấm "Đổi thư mục" và chọn một thư
   mục trên máy chủ mà hệ thống ghi được (tốt nhất là ổ đĩa khác với ổ chứa dữ liệu chính), rồi
   bật sao lưu tự động và chọn giờ chạy (nên chọn giờ ít người dùng, ví dụ 3 giờ sáng). Kiểm
   tra thử bằng nút "Sao lưu ngay".
3. **Bật chuyển tiếp địa chỉ máy thật ở proxy** — nếu phần mềm chạy sau một proxy/ngược dòng
   (reverse proxy), người cài đặt phải cấu hình proxy chuyển tiếp địa chỉ IP thật của người
   dùng (header `X-Forwarded-For`). Nếu không, mọi truy cập đều trông như đến từ máy chủ, trang
   Truy cập sẽ hiện cảnh báo "Hệ thống chưa nhận được địa chỉ máy thật" và **không chặn máy
   được**. Mục Truy cập có cảnh báo rõ khi phát hiện tình trạng này — mở trang đó sau khi cài
   để kiểm chứng.
4. **Lưu ý quan trọng về quyền: vai trò không còn tự cấp quyền nữa.** Trước đây một số quyền
   (ví dụ quản lý tài khoản) tự động thuộc về bất kỳ ai mang vai trò "quản trị", kể cả khi hồ
   sơ quyền của họ không ghi. Nay quyền hạn của mỗi tài khoản là những gì hiển thị trong mục
   Tài khoản — không còn quyền ẩn theo vai trò. Migration 028 đã dọn dữ liệu cũ nên **ngay sau
   cập nhật không ai mất hay được thêm quyền gì** so với thực tế đang dùng; nhưng từ nay khi
   đổi quyền cho ai, kiểm tra trực tiếp trong hồ sơ tài khoản của người đó, đừng dựa vào tên
   vai trò. Việc đổi vai trò của một tài khoản sẽ đặt quyền của họ về mẫu của vai trò mới.

---

*Ghi chú phát hành này đi kèm đợt nâng cấp khu vực Quản trị (spec `admin-area-upgrade`). Thắc
mắc hoặc phát hiện lỗi: báo quản trị viên, kèm thời điểm xảy ra.*
