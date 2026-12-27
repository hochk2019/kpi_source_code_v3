# Trợ lý AI hỗ trợ được gì trong công việc hằng ngày?

Rà soát ngày 27/12/2026 trên môi trường thử. Phần MST đã lưu cục bộ ở `5a089d60`. Các sửa lỗi trợ lý bên dưới được thực hiện sau commit đó.

**Phạm vi bản rà soát** — Phần dưới ghi nhận tình trạng trước khi triển khai hai đợt. Hiện có thể tra cứu nội bộ cả khi chưa cấu hình nhà cung cấp AI. Xem [hướng dẫn và kết quả mới trên kho thử](progress.md).

## Nhìn từ công việc của người sử dụng

| Tình huống | Trợ lý có thể làm gì | Giới hạn cần biết |
|---|---|---|
| Hỏi “Tháng này ai dẫn đầu, khách nào giảm mạnh?” | Đọc cùng nguồn với báo cáo, so sánh theo kỳ, đưa liên kết mở báo cáo. Có số theo tổ, nhân viên, doanh nghiệp và chi cục. | Chỉ nhận tên trang và kỳ. Chưa nhận đầy đủ bộ lọc, bộ quy tắc đang chọn hay dòng đang mở. Danh sách công ty mặc định 15, tối đa 40. |
| Đang mở JAEYOUNG và hỏi “Tờ này qua FCL hay khách trực tiếp?” | Có thể tìm theo MST nếu người dùng gõ lại, xem đại lý xuất hiện trong số liệu tổng hợp. | Không tự biết MST đang mở. Chưa đọc lịch sử vai trò, nhiều bên thuê, trạng thái chờ xác nhận và lựa chọn trên từng tờ. Tên đại lý tổng hợp không đủ căn cứ để kết luận. |
| Hỏi “Ai đang phụ trách nhập, ai phụ trách xuất?” | Đọc số tờ theo người làm trong kỳ và kiểm tra MST đã có dòng gán hay chưa. | Người làm nhiều nhất có thể khác người được phân công. Chưa tra trực tiếp giai đoạn theo ngày đăng ký và chiều nhập/xuất. |
| Nhờ gán người phụ trách | Với quyền sửa MST, trợ lý lập thẻ cho MST trong báo cáo chưa có dòng gán. Phải xác nhận mới ghi qua chức năng gán, có nhật ký. | Một người cho cả nhập và xuất. Chưa hỗ trợ chuyển giao, chia hai chiều, gán đại lý hay xác nhận bên thuê. Không dùng để thay đổi giai đoạn hiện có. |
| Hỏi “Tại sao tờ này lệch hoặc bị loại điểm giấy phép?” | Có thể xem số tờ chưa gán ở mức tổng hợp. | Chưa có công cụ đọc các bước làm nháp, truyền nháp, truyền chính thức, nguồn XML, lịch sử rà soát hay điều khoản tính điểm từng tờ. |
| Tra phiếu cộng trừ | Lọc tên nhân viên, xem trạng thái và tổng điểm đã duyệt. | Tối đa 25 phiếu chi tiết. Chưa tách bên thuê và doanh nghiệp được phục vụ trong câu trả lời. Không lập hoặc duyệt phiếu. |
| Hỏi “ECUS đã đồng bộ chưa, thư báo cáo đã gửi chưa?” | Có bản tin theo giờ, tóm tắt KPI, biến động khách và phiếu chờ duyệt trong cửa sổ trợ lý. | Chưa đọc kết quả đồng bộ, nhật ký gửi thư hay sao lưu. Bản tin được kiểm tra mỗi 10 phút sau giờ đặt, không chờ ECUS thành công. |
| Hỏi “Trên màn hình này tôi bấm đâu?” | Có thể tìm hội thoại của người hỏi, dùng ghi nhớ và cách làm đã duyệt. | Chưa có tài liệu hướng dẫn gắn với từng nút, quyền và trạng thái của màn hình. Ghi nhớ đã duyệt đang dùng chung. |

## Kết quả đối chiếu

Đọc báo cáo qua máy chủ thử cổng 5001 rồi chạy công cụ trợ lý vừa biên dịch với cùng dữ liệu. Ba kỳ có giao nhau, không cộng dồn số tờ.

| Kỳ | Số tờ | Điểm tổng | Dòng nhân viên | Lượt lọc phiếu theo người | Dòng sai tổng điểm trước → sau |
|---|---:|---:|---:|---:|---:|
| Tháng 11/2026 | 2.534 | 5.262,8 | 24 | 6 | 6 → 0 |
| Tháng 12/2026 | 2.189 | 4.450,8 | 22 | 7 | 1 → 0 |
| 14–20/12/2026 | 555 | 1.203,3 | 22 | 6 | 0 → 0 |

Tổng của báo cáo đã gồm điểm cộng trừ được duyệt. Trợ lý trước đây cộng lại khi tính tổng nhân viên. Đã tách phần điểm tờ khai và giữ tổng gốc để xếp hạng. Mỗi kỳ có một người chỉ đếm tờ từng bị đưa vào xếp hạng. Nay vẫn tra được số tờ của người đó, không cấp hạng.

Đã sửa tổng phiếu theo tên và tình huống tra trực tiếp MST đã có phân công nhưng còn tờ chưa gán. Kiểm tra bằng dữ liệu mẫu, gồm cả điểm âm và trường hợp không có phiếu. 30 ca máy chủ và 26 ca giao diện đạt. Không đổi quy tắc KPI hoặc ghi dữ liệu nghiệp vụ.

Trên kho thử không có kết nối, lượt sử dụng hay bản tin nào được lưu. Kiểm thử hội thoại sử dụng phản hồi mô phỏng. Chưa kiểm chứng chất lượng diễn đạt của mô hình thật. Chưa khởi động lại máy chủ thử để nạp phần sửa mới.

## Thứ tự đề xuất

1. **Giới hạn dữ liệu trước khi dùng thật.** Tách ghi nhớ riêng và chung. Quy định theo tài khoản ai xem được số cá nhân, tổ hay toàn công ty. Ẩn thông tin nhận diện và loại ghi chú không cần thiết trước khi gửi câu hỏi hoặc bản tin cho nhà cung cấp. Hiện kết quả công cụ có thể chứa tên, MST và ghi chú. Đã mở phiếu `cng-9ktz`.
2. **Ưu tiên giải thích ngay tại hồ sơ.** Thêm “Hỏi về tờ này” và “Hỏi về MST này”. Dùng dữ liệu đúng ngày hiệu lực, cho xem nguồn và đường dẫn. Nếu nhiều đại lý chưa xác nhận, nêu rõ còn thiếu căn cứ. Giữ nguyên quyền quyết định của người quản trị.
3. **Theo dõi vận hành.** Bản tin nêu lần đồng bộ thành công gần nhất, số tờ lệch, số tờ chờ xác nhận bên thuê, lỗi gửi báo cáo và đường dẫn đến danh sách cần xử lý. Khi chưa đồng bộ xong phải nêu rõ thời điểm của dữ liệu.

## Điểm đối chiếu trong mã

- [Trang và kỳ đang xem](../../../src/components/ai-assistant/assistantModel.js) và [cửa sổ trợ lý](../../../src/components/ai-assistant/AssistantWidget.jsx).
- [Các công cụ nghiệp vụ](../../../server-v4/src/modules/ai-assistant/aiTools.ts), [quyền, xác nhận, bản tin và ghi nhớ](../../../server-v4/src/modules/ai-assistant/aiService.ts), [kết nối với báo cáo và gán MST](../../../server-v4/src/app/build-v4-app.ts).
- [Phép cộng điểm gốc](../../../packages/domain/src/reportingLegacyMath.js), [xếp hạng trên màn hình](../../../src/components/reporting/overview/overviewMath.js) và [các tình huống kiểm thử](../../../tests/server-v4/aiService.test.ts).
