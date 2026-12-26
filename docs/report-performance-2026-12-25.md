# Hiệu năng tải Báo cáo KPI ngày 25/12/2026

**Ưu tiên sửa nút Tải lại và giảm dữ liệu gửi kèm trước khi mua thêm máy chủ.** Khi mở báo cáo tháng bình thường, máy chủ tính cả phần so sánh và xu hướng. Khi bấm Tải lại trong báo cáo, ứng dụng còn yêu cầu toàn bộ tờ khai đang hoạt động. Hai thao tác này có chi phí khác nhau.

Cursor Composer 2.5 đã đánh giá và sửa ba điểm tải thừa đầu tiên theo phiếu `cng-utkz`. Codex đối chiếu số liệu và đo lại trên kho thử. Các phần mô tả luồng bên dưới ghi nhận hành vi tại thời điểm đánh giá trước khi sửa.

## Nghiệm thu ba bản sửa

| Kỳ | Tờ đọc trước → sau | Dung lượng nén trước → sau | Trung vị xử lý trước → sau |
|---|---:|---:|---:|
| Tháng 11/2026 | 35.415 → 35.415 | 118,0 → 68,5 KB | 3,67 → 3,82 giây |
| Năm 2026 | 36.970 → 36.970 | 687,4 → 162,9 KB | 5,91 → 6,13 giây |
| Tháng 01/1990, kỳ rỗng | 36.970 → 0 | 5,8 → 5,8 KB | 412 → 26 mili giây |

- Kiểm thử thao tác **Tải lại** xác nhận trình duyệt gọi lại báo cáo đúng kỳ và bỏ yêu cầu tải toàn bộ tờ khai. Các danh mục cần làm mới vẫn được tải.
- Báo cáo tháng giảm khoảng 42% dung lượng sau nén và báo cáo năm giảm 76%. Trường chi tiết trong thành viên không còn trong bản tổng hợp. Mã tính xu hướng và so sánh vẫn đọc lượng dữ liệu như trước. Ba lượt đo mỗi kỳ chưa cho thấy báo cáo tháng và năm tính nhanh hơn. Phần dung lượng nhỏ hơn giúp giảm công việc truyền và đọc trên trình duyệt.
- Ở PostgreSQL chính, kỳ rỗng thành công chỉ trả kết quả phạm vi. Kiểm thử giữ đường đọc dự phòng cho kho cũ và khi truy vấn lỗi.
- Dữ liệu đầy đủ dùng để xuất và 465 dòng chi tiết nhân viên tháng 11 khớp trước và sau. Kết quả chuẩn hóa giao diện được đối chiếu với cấu trúc phản hồi cũ, bỏ qua thời điểm máy chủ gửi. Kho thử 36.970 tờ chỉ đọc. Mỗi lần tính mới dùng một bộ nhớ báo cáo mới. Chưa đo thời gian hiển thị qua mạng văn phòng.
- 100 ca trọng tâm và 9 ca đối chiếu với mốc KPI đã đạt. Hai ca đối chiếu báo cáo rút gọn nay kiểm riêng dữ liệu đúng mốc cũ và đúng phần bị lược bỏ. Bản dữ liệu đầy đủ và kiểm thử xuất vẫn dùng mốc trước sửa. Kiểm tra kiểu dữ liệu ở cả hai phía đạt và lint có 0 lỗi, 8 cảnh báo có sẵn.

## Khi nhiều máy truy cập

| Thao tác | Máy người dùng và máy chủ |
|---|---|
| Mở báo cáo hoặc nhấn F5 | Trình duyệt yêu cầu báo cáo theo kỳ. Lúc khởi động, danh sách dữ liệu nạp sẵn không gồm toàn bộ tờ khai. Báo cáo còn có các yêu cầu phụ về công việc cần xử lý, lịch và trạng thái đồng bộ. |
| Máy thứ hai cùng xem | Mỗi máy nhận một bản trả lời. Cùng tiến trình máy chủ, kỳ, bộ quy tắc và phiên bản dữ liệu, kết quả tính có thể dùng lại. Nếu cùng lúc bắt đầu tính một yêu cầu giống nhau, máy chủ gộp việc tính. |
| Đổi tháng hoặc bộ quy tắc | Có thể phải tính mới. Khi so với bộ quy tắc đang áp dụng, giao diện có thể yêu cầu hai bản báo cáo. Lọc trong bảng đã tải không nhất thiết gọi lại máy chủ. |
| Quay lại kỳ vừa xem | Máy chủ PostgreSQL lưu tối đa 12 kết quả trong bộ nhớ của từng tiến trình. Đổi ngày, thay đổi phiên bản dữ liệu, khởi động lại hoặc loại kết quả ít dùng có thể buộc tính lại. Máy chủ khác không dùng chung bộ nhớ này. |
| Mở chi tiết hoặc xuất | Hộp chi tiết tải theo nhân viên hoặc tổ. Thử một nhân viên nhận 465 dòng mà không truy vấn thêm tờ khai khi đã có báo cáo. Xuất báo cáo yêu cầu bản đầy đủ theo kỳ. |
| Nhấn **Tải lại** hoặc **Thử lại** trong báo cáo | Ứng dụng yêu cầu lại 5 nhóm dữ liệu, gồm toàn bộ tờ khai đang hoạt động, rồi gọi báo cáo. Máy chủ trả danh sách tờ cả dạng đối tượng và dạng chuỗi. Điều này vẫn xảy ra dù đã có kết quả báo cáo trong bộ nhớ. |
| Trang **Tờ khai** | Trên PostgreSQL, danh sách lấy chi tiết theo trang. Máy chủ còn đếm và tổng hợp theo bộ lọc. Đây là luồng khác với báo cáo. |

## Số đo trên kho thử

Kho PostgreSQL thử có 36.970 tờ đang hoạt động từ 01/11/2025 đến 21/12/2026. Đo trực tiếp dịch vụ đã biên dịch, dùng bộ đọc PostgreSQL của dự án, các truy vấn chỉ đọc cho cấu hình và dữ liệu tổng hợp, cùng một tiến trình. Đếm số dòng truy vấn tờ khai trả về cho ứng dụng, không đếm số trang đĩa PostgreSQL quét. Thời gian đến khi dịch vụ trả kết quả chưa gồm đăng nhập, chuyển đổi sang JSON, nén, mạng hay hiển thị. Đây là các lần đo cục bộ, không phải cam kết thời gian trên máy thật.

| Lượt đo | Tờ trong kỳ | Tờ đọc từ PostgreSQL | Thời gian dịch vụ | Dung lượng sau nén mỗi phản hồi |
|---|---:|---:|---:|---:|
| Tháng 11/2026, chưa có kết quả lưu | 2.534 | 35.415 | 4,57 giây | 118 KB |
| Cùng tháng, 3 lần kế tiếp | 2.534 | 0 | 1,3–3,5 mili giây | 118 KB |
| Đổi sang tháng 10/2026 | 2.591 | 32.881 | 4,74 giây | 114 KB |
| Quay lại tháng 11/2026 | 2.534 | 0 | 2,1 mili giây | 118 KB |
| 5 yêu cầu giống nhau sau khi làm mới phiên bản trong bộ nhớ | 2.534 | 35.415 tổng cộng | 4,47 giây cho cả nhóm | 118 KB mỗi máy |
| Năm 2026 | 30.849 | 36.970 | 7,18 giây | 687 KB |
| Tháng 01/1990, toàn bộ khoảng tra cứu rỗng | 0 | 0 rồi 36.970 | 0,51 giây | 5,8 KB |

Dung lượng là kích thước kết quả dịch vụ nén bằng gzip, làm tròn theo 1 KB = 1.000 byte. Chưa tính các yêu cầu phụ và lượt tải riêng khi bấm Tải lại. Lần kiểm tra thứ hai cho kết quả khoảng 5,01 giây với tháng 11 và 6,75 giây với năm 2026. Truy vấn tờ khai tháng 11 cùng việc nhận dòng mất khoảng 0,49–0,50 giây. Phần lớn thời gian còn lại nằm ngoài truy vấn này, cần đo riêng các bước tính trước khi quyết định nâng máy hoặc thêm chỉ mục.

**Vì sao đọc nhiều?** Tháng 11/2026 kéo từ 01/06/2025 đến 30/11/2026 để so sánh, lập biểu đồ và tính kỳ trước. Cửa sổ đủ 18 tháng ở mức 2.500–3.000 tờ/tháng tương ứng 45.000–54.000 dòng. Báo cáo cả năm có thể cần khoảng 24 tháng, tức 60.000–72.000 dòng. Sau ba năm, tổng lịch sử có thể đạt 90.000–108.000 dòng nếu nhịp nhập đều. Việc tải mọi tờ bằng nút Tải lại sẽ tăng theo toàn bộ lịch sử.

**Vì sao máy người dùng vẫn nhận chi tiết?** Lệnh `rows=0` bỏ danh sách dòng trực tiếp của tổ và nhân viên, nhưng còn `teams.items[].members[].rows`. Riêng phần tổ chiếm 1,17 trong 1,70 MB trước nén ở báo cáo tháng và 13,27 trong 14,58 MB ở báo cáo năm. Chưa quy toàn bộ dung lượng này cho dòng lặp. Trên mẫu giả đơn giản gồm một nhân viên, 3.000 tờ đều còn trong trường lồng này. Thử bỏ trường trên bản sao làm dữ liệu trước nén giảm từ 1.174.864 xuống 19.845 byte và sau nén từ 14.881 xuống 2.105 byte. Kết quả sau hàm chuyển đổi của giao diện giống hệt ở cả hai mẫu 2.500 và 3.000 tờ. Không ngoại suy tỷ lệ tiết kiệm này sang kho thật.

## Thứ tự tối ưu đề xuất

1. **Bỏ yêu cầu tải toàn bộ tờ trên nút Tải lại.** Chỉ làm mới dữ liệu báo cáo, phiên bản và các danh mục cần dùng. Kiểm tra cả Thử lại, đổi quy tắc, đồng bộ ECUS và hai máy cùng xem. Tiêu chí là không có yêu cầu `/shared-sync/storage/decl_rows_v1` từ trang báo cáo và có thể xem ngay số mới sau khi nhập.
2. **Bỏ chi tiết lồng trong bản tổng hợp.** Chỉ bỏ trên bản trả về khi `rows=0`, giữ nguyên bản trong bộ nhớ, hộp chi tiết và xuất. Đối chiếu trước và sau ở cả sáu mục báo cáo, kiểm tra điểm, số tờ, tổng theo tổ, doanh nghiệp và tệp xuất.
3. **Tránh đọc toàn bộ khi kỳ rỗng.** Tách trường hợp truy vấn thành công trả về 0 dòng và trường hợp kho cũ cần đọc dự phòng. Khi nguồn PostgreSQL chính đã sẵn sàng và kỳ thực sự rỗng, chỉ truy vấn đúng khoảng đó.
4. **Giảm chi phí tính lần đầu.** Tổng hợp theo tháng cho biểu đồ và kỳ so sánh. Chỉ đọc chi tiết kỳ đang xem nếu đủ dữ liệu tổng hợp. Lọc phiếu cộng trừ theo các kỳ cần dùng. Dữ liệu nhập muộn, xóa, khôi phục, đổi tổ theo ngày, điều chỉnh hoặc thay quy tắc phải làm mới đúng kỳ liên quan. Không chỉ chuyển sang API tổng hợp tháng hiện có vì nó vẫn đọc toàn bộ nguồn trước khi kiểm tra kết quả lưu.
5. **Đo sau từng đợt.** Đối chiếu chỉ số cũ và mới với cùng mẫu, thử nhiều kỳ khác nhau và 5 máy thật. Mục tiêu đề xuất cho dịch vụ là dưới 2 giây khi tính mới báo cáo tháng và dưới 4 giây với năm, 95 trong 100 lần thử. Chỉ xem xét tăng tài nguyên nếu còn chậm sau khi giảm tải thừa.

## Đường dẫn kiểm chứng

- Luồng màn hình tại `src/components/ReportViewer.tsx:85,481–498,829,1019`, `src/components/reporting/useReportViewerReadModel.js:154–165,177–244`, `packages/api-client/src/reportingClient.js:749–761,986–989`.
- Luồng Tải lại tại `src/lib/storageClient.js:155–176`, `server-v4/src/app/shared-sync/sharedSyncStorage.ts:93–94,236–241`, `server-v4/src/app/shared-sync/sharedSyncRoutes.ts:68–89`.
- Khoảng đọc và phần chi tiết lồng tại `packages/domain/src/reportingLegacyMath.js:86–99,1692–1707` và `packages/backend-shared/src/reporting/reportingViewExtras.js:132–142`.
- Bộ nhớ dùng chung tại `server-v4/src/app/build-v4-app.ts:526–539`, `server-v4/src/modules/reporting/reportingService.ts:297–341,520–561,803–805` và `reportingReadModelCache.ts:6–42` cùng thư mục.
- Tờ khai tại `server-v4/src/modules/declarations/postgresDeclarationAsyncReader.ts:158–185` và `declarationPageService.ts:332–347` cùng thư mục.

Chưa đo trên trình duyệt, mạng văn phòng, nhiều máy vật lý hoặc hệ thống chính thức. Một lượt đo bổ sung để tách kích thước dòng lồng trên kho thử bị dừng ở khâu phê duyệt tự động hết hạn mức. Phép so sánh bỏ trường chỉ dùng dữ liệu giả. Không thay đổi dữ liệu nghiệp vụ.
