# Rà soát hệ thống KPI ngày 31/12/2026

Đã kiểm tra bản `ed61f418` và nghiệm thu các bản sửa cục bộ trên kho thử. Tập trung vào các chỗ dữ liệu có thể lệch giữa giao diện, API, PostgreSQL và báo cáo KPI. Các mẫu ghi vào PostgreSQL thử đã được hoàn tác.

## Kết quả và việc còn mở

| Mức độ | Phát hiện | Trạng thái |
| --- | --- | --- |
| Cao | Khôi phục từ ECUS với cùng số và nhánh nhưng khác MST có thể ghi đè MST của tờ cũ. | Đã chặn trong giao dịch. Thông báo yêu cầu đối chiếu MST. PostgreSQL thử xác nhận bản cũ giữ nguyên. |
| Cao | Excel có nhánh `02` trong khi tờ cũ đã xóa có nhánh trống. Hệ thống xem là tờ mới và để lại bản cũ trong danh sách đã xóa. | Bản sửa `cng-t7rm` tra mọi nhánh theo số tờ gốc. Chỉ cho khôi phục bản cũ khi có một ứng viên và một phía thiếu nhánh. Nếu các mã nhánh mâu thuẫn hoặc có nhiều ứng viên, bản xem trước chỉ rõ dòng cần đối chiếu. |
| Trung bình | Nhập lại tờ xóa mềm thực sự đưa tờ về danh sách KPI nhưng không ghi sự kiện khôi phục. Danh sách tờ đã xóa vẫn còn tờ đó. | Đã ghi đúng một sự kiện khôi phục cùng giao dịch. Đã thử bản sửa chính thức chuyển từ kỳ 12/2026 sang kỳ 01/2027. Nhập lại hai lần vẫn chỉ có một bản ghi. |
| Trung bình | Hai người cùng nhập một tờ chờ từ Excel. Người gửi sau ghi đè tên người gửi trước trong hàng chờ. | `cng-5bos`. Tái hiện trên PostgreSQL thử. Cần lưu người gửi theo lượt nhập hoặc lưu nhiều người theo dõi cùng tờ. |
| Trung bình | Ba tờ thuộc tháng 12/2026 trên kho thử vừa nằm trong danh sách chờ khai chính thức vừa có bản đang hoạt động với cùng số, MST, nhánh và ngày. Cả ba bản đang lưu thiếu luồng. | `cng-f76k`. Cần hiển thị có bản đã tính KPI và xác minh bằng chứng theo từng tờ trước khi chỉnh lịch sử. |
| Trung bình | Dùng bàn phím chuyển tab giữa các trang không nhất quán. Gán MST và Đại lý, Quy tắc KPI và Quản trị thiếu điều hướng mũi tên và tên nội dung tương ứng. | Đã dùng lại thành phần tab chuẩn của dự án. Đã kiểm tra phím mũi tên và tiêu điểm trên trình duyệt. |
| Thấp | Công cụ đối chiếu đường dẫn API báo 29 chênh lệch mới. Một số đường dẫn bị báo thiếu thực tế trả 200, gồm danh mục trình sửa quy tắc, tìm tờ để thử điểm, liên kết đối tác, cấu hình cột và tài khoản gửi email. | `cng-wc1i`. Cần sửa bộ dò để nhận đường dẫn lắp động. Chưa xác nhận tất cả 29 cảnh báo đều sai. |
| Thấp | Quản trị báo cơ sở dữ liệu khỏe và đồng bộ hoạt động. Điểm kiểm tra kỹ thuật `/api/v4/health` cùng lúc báo cảnh báo chuyển đổi lớp tương thích cũ. | `cng-lbyz`. Cần tách cảnh báo chuyển đổi dữ liệu cũ khỏi tình trạng vận hành hiện tại. |

Kho thử có **5.715 tờ đang hoạt động thiếu luồng**, gồm 5.386 tờ năm 2025 và 329 tờ năm 2026. Ô luồng trống chưa đủ kết luận tờ khai tạm. Số liệu này chỉ mô tả kho thử. [Phiếu đối chiếu và kết quả lịch sử đã duyệt](../.kiro/specs/declaration-readiness/investigation.md).

## Phạm vi kiểm tra

| Khu vực | Bằng chứng đã kiểm tra |
| --- | --- |
| Báo cáo KPI | Mở Tổng quan, Theo tổ đội, Theo nhân viên, Theo doanh nghiệp, Theo hải quan và Điểm cộng trừ. 14 kiểm tra API đạt, gồm đối chiếu tổng ngày, tháng, giấy phép, chi tiết nhân viên và tệp Excel xuất. |
| Tờ khai | Mở Danh sách, Nhập dữ liệu, Lịch sử nhập, Cấu hình nguồn và bốn mục cấu hình con. Mở bảng chờ, chi tiết tờ, Điểm KPI và Lịch sử. Các ca ghi kiểm tra bằng bộ kiểm thử và giao dịch mẫu hoàn tác. |
| Gán MST và Đại lý | Mở cả bốn tab theo quyền. Thử mở từ MST đối tác và chuyển sang Tờ khai và dịch vụ, Lịch sử. API danh mục, liên kết, cảnh báo phân công và máy truyền đều phản hồi. |
| Tổ đội | Mở trang và biểu mẫu Thêm tổ trên UI. Đọc API tổng quan, lịch sử và chạy bộ kiểm thử gán, chuyển tổ, ngày hiệu lực. |
| Quy tắc KPI | Mở Bộ quy tắc, Lịch sử phiên bản, Thử tính điểm và hộp chọn bộ quy tắc để in Excel. API tìm tờ và danh mục trình sửa hoạt động. Bộ kiểm thử kiểm tra hiệu lực, ngoại lệ giấy phép và xuất một sheet. |
| Điểm cộng trừ | Mở danh sách và biểu mẫu Thêm phiếu. Bộ kiểm thử kiểm tra thêm, duyệt, tính phiếu hủy và báo cáo. |
| Quản trị | Mở 8 mục. Kiểm tra đọc thông tin hệ thống, nhật ký, truy cập, tài khoản, sao lưu, lịch và tài khoản gửi email. Phần ghi, gửi thư, khôi phục và cấu hình AI được kiểm qua bộ kiểm thử, không diễn tập trên dữ liệu đang vận hành. |
| Phân quyền | 39 kiểm tra API khách đạt, gồm đọc trang được phép và chặn sửa dữ liệu, đọc cấu hình riêng, lịch gửi và nhật ký nhạy cảm. Kiểm thử phân quyền các vai trò khác nằm trong bộ kiểm thử của dự án. |
| PostgreSQL | 41 bản cập nhật cấu trúc khớp mã nguồn. 16 khóa ngoại đã xác thực, không có chỉ mục lỗi, không trùng khóa số tờ và nhánh trong danh sách đang hoạt động. Các bản ghi giấy phép và quyết định người làm đều có tờ khai tương ứng. Một bộ quy tắc mặc định đang hiệu lực, không trùng ngày trong lịch áp dụng. |

## Nghiệm thu bản sửa

- Trình duyệt mở 7 trang và 25 tab con với quản trị viên, thử thêm chế độ khách. Kiểm tra lại các tab sửa ở 1440, 1024, 768 và 390 px. 11 kiểm tra dùng bàn phím và 11 kiểm tra thao tác trên trang hoặc hộp thoại đạt.
- 27 điểm đọc API trả HTTP 200. 39 kiểm tra quyền khách và 14 kiểm tra đối chiếu báo cáo đạt.
- Bộ kiểm thử an toàn chạy 812 tệp, 8.998 ca đạt. Hai ca phụ thuộc PostgreSQL đã chạy đạt trong kho riêng và kho này đã được dọn. Tổng cộng 9.000 ca riêng biệt đạt.
- Build và kiểm tra kiểu dữ liệu hai phía đạt. Kiểm tra mã nguồn không có lỗi, còn 8 cảnh báo đã có trước đợt rà soát.
- Bản sửa cục bộ đang chờ duyệt. Đợt rà soát không cập nhật dữ liệu hoặc phát hành bản mới lên Docker vận hành.

## Bổ sung cho lượt phát hành

- Excel giữ mã bản ghi của tờ đã xóa, dùng ngày khai của dòng được xác minh và chỉ lưu khi bật **Khôi phục tờ đã xóa**. Nếu danh sách khôi phục thay đổi sau khi xem trước, máy chủ yêu cầu xem lại. Cách xử lý cũ của ECUS và tờ xóa vĩnh viễn không thay đổi.
- Bộ kiểm thử sau sửa đạt 9.005 ca trên 812 tệp, hai ca yêu cầu kho PostgreSQL riêng nằm ngoài lượt chạy này. Build và kiểm tra định dạng đều đạt. Ca thử PostgreSQL xác nhận giữ đúng mã bản ghi, đúng kỳ KPI, chặn kế hoạch đã cũ và không nhân bản khi nhập lặp.
- Đã dọn 787 tệp tạm và nhật ký cũ sinh lại được, khoảng 12,8 MB, cùng ba ảnh logo cũ không còn được tham chiếu. Giữ logo đang dùng, bản thiết kế nền navy đã được lưu chủ đích, bản sao lưu PostgreSQL, cấu hình và tệp vận hành.
