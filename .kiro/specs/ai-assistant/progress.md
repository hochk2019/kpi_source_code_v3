# Nghiệm thu Trợ lý trên kho thử

## Tìm hướng dẫn theo nghĩa cng-rhb9

- Docker trả HTTP 200 trên trang chính và trạng thái trợ lý. Trong kpi-api, dùng kết nối đã cấu hình, truy cập cơ sở dữ liệu ở chế độ chỉ đọc và hỏi hai câu mẫu. Cloudflare BGE-M3 trả đúng hướng dẫn Chuyển giao và Xử lý lệch ECUS.

- Đã thử BGE-M3 qua kết nối Workers AI với 10 câu tiếng Việt. Hai câu ngoài phạm vi có điểm gần nhau giữa các chủ đề. Máy chủ yêu cầu làm rõ khi điểm dưới 0,60 hoặc hai chủ đề dẫn đầu chênh dưới 0,035.
- Sáu lượt trên API 5001 đều đúng nguồn. Câu “Chỉ mình ai dẫn đầu KPI hôm nay?” đọc báo cáo. BGE-M3 tìm được Chuyển giao, Xử lý lệch ECUS và hỏi lại khi người dùng muốn đổi ảnh đại diện. Tắt kết nối vẫn xem được hướng dẫn vai trò và xếp hạng. Đã dọn hội thoại thử và đối chiếu số bản ghi.
- Dùng 10 hướng dẫn kèm ứng dụng, không lập chỉ mục hồ sơ hay báo cáo. Khi Cloudflare không báo số token, dự trù theo số byte UTF-8. Lượt đầu của một phiên máy chủ cần thêm nội dung hướng dẫn. Khi gặp giới hạn 429, ngừng tra theo nghĩa trong 60 giây và không gọi bù mô hình chat cho câu đó.

## Hội thoại cng-8eb6

- Tài khoản quản trị trên API thử 5001 nhận mặc định bật. Thử ngày 25/12/2026 khi màn hình chọn cả tháng, kiểm tra tổng 130 tờ, người dẫn đầu và câu tiếp về hạng 5 đều đúng theo báo cáo ngày.
- Hỏi hướng dẫn xử lý lệch ECUS và tắt AI dùng nguồn nội bộ. Bật AI kiểm tra kết nối thật với câu hỏi phổ thông, nhận 60 cho phép nhân 12 × 5, hỏi tiếp cộng 4 nhận 64, email hẹn đúng 15h.
- Tải lại lịch sử đúng số lượt. Số liệu báo cáo trước và sau giống nhau. Đã xóa đúng dữ liệu thử, còn 14 tin nhắn, 4 hội thoại, 23 lượt sử dụng và 0 ghi nhớ như trước.
- Kiểm thử thành phần cho lựa chọn từng tài khoản, đặt lại mặc định và thao tác bàn phím. Kiểm tra bằng API mô phỏng cho phân quyền, ẩn tên báo cáo, giới hạn công cụ và cập nhật thứ hạng khi số liệu đổi.
- Hướng dẫn tích hợp cần cập nhật khi đổi quy trình giao diện. Ghi nhớ tìm theo từ khóa, chỉ đọc mục cá nhân và mục chung đã được duyệt.

## Kinh nghiệm vận hành ngày 28/12/2026

Đợt 5–7 chưa commit. Chỉ cập nhật ứng dụng thử tại 4180/5001. Không push hoặc cập nhật Docker.

### Kiểm tra cuối

- Chạy pnpm test:safe:all, 795 tệp đạt với 8.744 ca thành công và 2 ca cần PostgreSQL riêng không chạy (cutoverIntegrationSmoke, pgWriteVersion). Sau đó bổ sung kiểm thử và sửa hai liên kết khi tải trang. Chạy lại 6 tệp máy chủ và 5 tệp giao diện, 48 + 103 ca đạt. Typecheck hai phía và biên dịch máy chủ thành công. Lint 0 lỗi và 8 cảnh báo có sẵn.
- Chrome thật tại 4180. Duyệt mẫu, tải lại, xem thẻ gợi ý, mở đúng số tờ chờ bên thuê không tự chọn đại lý. Đi theo liên kết cảnh báo do API trả về mở đúng Gợi ý. Không tràn chiều ngang ở 390 và 1440 px. Đã khắc phục trường hợp tải trước khi có quyền và thiếu tham số tab ở đường dẫn chuông.
- So số dòng và dấu kiểm tra nội dung của 10 bảng trước và sau khi dọn mẫu. Khớp 37.604 tờ, 292 phiếu, 487 phân công, 5 vai trò, 347 quyết định và các bảng trợ lý. Truy vấn Kinh nghiệm lần cuối mất 516 ms. Đây là một lần đo riêng trên máy thử.
- Đối chiếu tổng hợp, nhân viên và tổ. Tháng 11/2026 có 2.534 tờ và 5.262,8 điểm. Tháng 12/2026 có 2.189 tờ và 4.450,8 điểm. Từ 14 đến 20/12/2026 có 555 tờ và 1.203,3 điểm. Khớp trước và sau.

### Cách sử dụng

Trong **Trợ lý → Kinh nghiệm**, chọn **Lịch sử**, **Xu hướng** hoặc **Gợi ý**. Cũng có thể hỏi “kinh nghiệm vận hành”, “xu hướng vận hành” hoặc “gợi ý đã duyệt”. Chỉ quản trị viên đủ quyền mới có mục này.

- Lịch sử lấy tối đa 30 ngày, sớm nhất 01/12/2026. Hai nhóm tờ theo ngày khai, phân công theo ngày thay đổi, phiếu theo ngày duyệt. Chỉ dùng quyết định xử lý lệch ECUS có đủ dấu vết và lựa chọn bên thuê được xác nhận thủ công. Những lần xử lý cũ thiếu bằng chứng ba công đoạn không tạo mẫu để duyệt.
- Mặc định từ 5 lần nhất trí, có thể nâng đến 100 lần. Tỷ lệ là số lần trùng trong lịch sử, không phải xác suất đúng trong tương lai. Gợi ý chỉ áp dụng cho tờ được tạo sau lúc duyệt và có ngày khai từ ngày duyệt. Nếu có quyết định khác trong cửa sổ hoặc bằng chứng không đủ, trợ lý không gợi ý. Để ngừng vô thời hạn, chọn Tạm dừng.
- Xu hướng so sánh 7 ngày trọn vẹn vừa qua với 7 ngày trước đó. Đánh dấu sản lượng biến động từ 30% và chênh ít nhất 10 tờ. Gợi ý xem lại người truyền khi mỗi tuần có một người khác chiếm ít nhất 80% với tối thiểu 5 tờ trong cùng MST và chiều. Nguồn chưa xác định vẫn tính vào mẫu số. Phiếu chờ duyệt lấy tháng hiện tại.
- Không cần API để học từ lịch sử. Nút Nhờ AI phân tích chỉ gửi số đếm theo hai tuần, số phiếu chờ và số nhóm đổi người. Kết nối được thử bằng mô phỏng, chưa đánh giá chất lượng từ nhà cung cấp thật.

Kho thử gốc có 63 nhóm lịch sử, chưa có nhóm đủ điều kiện. Mẫu bên thuê kiểm tra 4/4, 5/5, thay đổi ngưỡng, bỏ qua, xóa, dừng, kích hoạt lại, xử lý từ hai phiên và bằng chứng trái chiều. Kiểm tra xử lý lệch trong giao dịch hoàn tác trên kho thử, dùng 5 lần chốt làm hộ với dịch vụ ECUS, tờ thứ 6 vẫn giữ người cũ và xuất hiện trong gợi ý. Chốt giữ người cũ làm ngừng gợi ý.

Đợt 6 cng-ge4k. 15 ca máy chủ đạt, gồm 7 ca lịch sử, 4 ca API và 4 ca xu hướng, so sánh, ẩn danh và dự phòng khi hết ngân sách hoặc mất kết nối.

Đợt 5 cng-sgaz. 10 ca lịch sử và quyền API, 4 ca giao diện đạt. Dữ liệu ban đầu trên kho thử có 37.604 tờ, 292 phiếu, 487 phân công.

Đợt 3 và 4 đã commit cục bộ ở `892c7e89` ngày 28/12/2026. Kiểm tra trước commit thành công.

## Đợt 3 và 4 ngày 27/12/2026

Đợt 1 và 2 đã được commit cục bộ ở `a84ba2f4`. Đợt 3 và 4 đã lưu ở `892c7e89`. Không triển khai Docker.

### Cách dùng

1. Đăng nhập tài khoản quản trị có quyền dùng Trợ lý trên [máy thử](http://127.0.0.1:4180/). Bấm **Trợ lý → Bản tin vận hành** hoặc hỏi “ECUS đã đồng bộ chưa?”. Chọn **Tải lại** để lấy dữ liệu hiện tại. Thời điểm kiểm tra khác với lần đồng bộ thành công gần nhất.
2. Chọn **Xem tờ lệch** để xem tất cả kỳ hoặc **Xem tờ chờ xác nhận** để mở hộp xác nhận bên thuê. Chọn **Mở cài đặt đồng bộ** để xem lịch. **Xem lịch gửi** và **Xem sao lưu** mở đúng tab quản trị. Đường dẫn chỉ mở màn hình, người dùng vẫn quyết định mọi thay đổi.
3. Bấm chuông trên thanh đầu trang để xem nhóm việc cần xử lý. Mỗi nhóm cảnh báo thêm một mục trên chuông dù có nhiều tờ. Chuông làm mới lúc mở, sau sự kiện thay đổi đồng bộ, khi quay lại trang và mỗi 5 phút trong lúc trang hiện. ECUS giữ ngưỡng cảnh báo từ hai lần lỗi liên tiếp và cơ chế Đã xem hiện hành. Không gửi thư cảnh báo ra ngoài.

Chỉ hiển thị nguồn được cấp quyền. Bản tin không cần khóa AI và không lưu vào hội thoại. Lịch báo cáo hiển thị riêng lần gửi thử gần nhất và tình trạng gửi theo lịch đang bật. Nếu có nhiều lịch lỗi, nêu tối đa ba lịch lỗi gần đây. Khi một nguồn không đọc được, trạng thái là chưa xác định. Không đồng nhất với số 0.

### Đã kiểm tra

Chạy toàn bộ dự án sau hai đợt mới. 791 tệp đạt, 8.715 ca thành công, 0 lỗi. Hai ca cần PostgreSQL riêng chưa chạy theo điều kiện có sẵn.

- Trên kho thử, đồng bộ tự động gần nhất lúc 21:25 và nhập thủ công gần nhất lúc 20:35 ngày 27/12/2026. Đã đối chiếu loại tác vụ trong lịch sử nhập. Có thư gửi thử thành công trong khi gửi theo lịch đang tắt.
- Đếm được 16.743 tờ lệch trên tất cả các kỳ, khớp kết quả trang Tờ khai sau khi bấm chuông. Đây là trạng thái lệch theo bộ lọc hiện có, không phải số tờ vừa phát sinh hay kết luận cần sửa toàn bộ. Có 0 tờ đủ điều kiện chờ xác nhận bên thuê.
- Trong số đó có 15.340 tờ trước tháng 12 và [1.403 tờ trong tháng 12/2026](http://127.0.0.1:4180/?section=operations&tab=import&importTab=list&range=custom&from=2026-12-01&to=2026-12-31&flags=mismatch). Số liệu này thuộc kho thử tại thời điểm kiểm tra. Đợt này không chạy phân loại lại hay cập nhật lịch sử.
- Kiểm tra cửa sổ 390, 768 và 1440 px, giao diện sáng và tối. Đã mở đủ 5 đích, đóng hộp bên thuê, làm mới bản tin, mở lại chuông, xác minh khách không vào được. Không có lỗi trình duyệt hoặc yêu cầu ghi của trợ lý. Kiểm thử tự động mô phỏng lỗi từng nguồn, lỗi theo lịch, mất quyền, trùng giữa hộp thư, đồng bộ xong trong khi chuông đang tải.
- Trước và sau lượt nghiệm thu, 37.604 tờ, 292 phiếu, 5 dòng vai trò, 1 lượt trợ lý và 2 tin nhắn có sẵn đều giữ nguyên. Bảng nhân viên, tổ, tổng tờ và điểm của ba kỳ bên dưới không đổi. Không chạy đồng bộ, sao lưu hay gửi thư thật để tạo lỗi.

## Đợt 1 và 2

## Cách thử

1. Mở [báo cáo tháng 12](http://127.0.0.1:4180/?tab=reports&view=overview&range=custom&from=2026-12-01&to=2026-12-31). Mở Trợ lý và hỏi “Tổng quan KPI kỳ này”. Kiểm tra nguồn báo cáo. Chọn Sổ tay để lưu riêng hoặc đề nghị dùng chung. Chỉ mục dùng chung đã duyệt mới xuất hiện với người khác.
2. Mở chi tiết tờ khai, chọn Hỏi trợ lý. Xem giai đoạn phân công, bên thuê, căn cứ tính điểm và mã giấy phép loại trừ. Người có quyền sửa tờ xem được thêm dấu vết ECUS. Dữ liệu XML không đủ để kết luận ai làm nháp.
3. Trong Gán MST và Đại lý, mở MST 2300944637, chọn Hỏi trợ lý và ngày xem. Quản trị có thể chọn Nếu chọn FCL hoặc Xem các MST cần rà soát. Nhiều người truyền là dấu hiệu để kiểm tra thêm, không tự sửa phân công.
4. Mở phiếu điểm để kiểm tra trạng thái duyệt, số lượng, đơn điểm và bên thuê. Mở Quy tắc KPI để so bộ đã lưu với bộ có hiệu lực tại ngày chọn. Bản nháp chưa lưu không được tính.

## Đối chiếu ngày 27/12/2026

| Kỳ | Tờ khai | Điểm | Dòng nhân viên | Bộ lọc phiếu |
|---|---:|---:|---:|---:|
| Tháng 11/2026 | 2.534 | 5.262,8 | 24 | 6 |
| Tháng 12/2026 | 2.189 | 4.450,8 | 22 | 7 |
| 14–20/12/2026 | 555 | 1.203,3 | 22 | 6 |

Đợt 1 (cng-9ktz) dùng cùng nguồn báo cáo. Cả ba kỳ khớp tổng, điểm, thứ hạng và kết quả lọc phiếu. Dữ liệu báo cáo theo nhân viên và tổ trước và sau trùng nhau. Đã hỏi trực tiếp tổng tháng 12, kiểm tra lưu và xóa ghi nhớ riêng trên giao diện và trong kho thử. Đã đối chiếu thêm với trang Tờ khai tháng 12 qua API. Tổng 2.189, loại A11 có 47, xuất có 1.029, chưa gán có 572 và bộ lọc kết hợp không có tờ đều khớp.

Đợt 2 (cng-4amg) đã mở cả bốn loại hồ sơ, xem trước FCL và danh sách rà soát. Đã kiểm tra cửa sổ rộng 390, 768, 1024 và 1440 px ở chế độ sáng và tối. Khách chưa đăng nhập không thấy nút hỏi. Sau khi dọn dữ liệu thử còn 37.604 tờ, 292 phiếu, 5 dòng vai trò như trước. Không có ghi nhớ, tin nhắn, lượt sử dụng hoặc hành động thử còn lại.

Kiểm tra trên PostgreSQL thử ở 4180/5001. Kết nối AI bên ngoài được mô phỏng trong kiểm thử tự động. Chưa đánh giá chất lượng diễn đạt của nhà cung cấp thật.

Toàn bộ 790 tệp kiểm thử đạt với 8.699 ca thành công, 0 lỗi. Hai ca yêu cầu cơ sở PostgreSQL riêng trong cutoverIntegrationSmoke và pgWriteVersion không chạy theo điều kiện có sẵn. Kiểm tra kiểu hai phía và biên dịch máy chủ thành công. Kiểm tra mã còn 8 cảnh báo có sẵn.

## Kiểm tra API thật với dữ liệu giả

- Nút Thử trên API 5001 trả thành công cho Cloudflare GPT-OSS 120B trong 1,16 giây và Groq GPT-OSS 120B trong 0,63 giây. Gemini trả mã 402 với Flash-Lite 3.5 và 3.1. Cần kiểm tra hạn mức và trạng thái dự án tại AI Studio.
- Ca tra cứu dùng cùng số giả 37 tờ và 63,5 điểm. Groq trả đúng kèm nguồn trong 0,95 giây với 3.318 token. Cloudflare ban đầu trả 400 ở lượt nhận kết quả công cụ. Sau khi máy chủ gửi chuỗi rỗng ở trường nội dung cho tin nhắn gọi công cụ, Cloudflare trả đúng hai số kèm nguồn trong 5,58 giây với 3.415 token. Lượt này Cloudflare tự nêu ngày kỳ trước dù mẫu không cung cấp. Tốc độ và token là số đo từng lượt.
- Cả hai đọc đúng xu hướng chính trong số liệu giả, gồm lệch người tăng từ 7 lên 21 tờ. Trong bài thử đường dự phòng, Cloudflare trả mã 429 do mô phỏng, sau đó Groq trả lời qua API thật.
- Đã chạy lại 37 ca kiểm thử cổng kết nối, dịch vụ trợ lý, tuyến API và xu hướng. Đã kiểm tra kiểu, biên dịch và nạp lại API thử. Bài tra cứu thật dùng bản đã biên dịch và dữ liệu giả trong bộ nhớ. Ba kết nối đã lưu vẫn ở trạng thái tắt.

## Cấu hình ưu tiên trên môi trường thử

- Đặt Groq thứ tự 1, Cloudflare thứ tự 2 và giữ Gemini tắt theo yêu cầu. Tắt lịch tự tạo bản tin sáng trong kho thử. Kiểm tra lại qua API quản trị sau khi lưu.
- Nút Thử trả thành công cho Groq trong 585 ms và Cloudflare trong 1.216 ms. Với số liệu giả, Groq trả đúng 37 tờ và 63,5 điểm kèm nguồn trong 1,55 giây. Khi mô phỏng Groq trả mã 429, Cloudflare trả đúng kết quả trong 8,77 giây.
- Đọc được trạng thái, bản tin vận hành và Kinh nghiệm qua API thử. Câu hỏi tra cứu nội bộ tháng 12 trả đúng 2.189 tờ và 4.450,8 điểm theo báo cáo, kèm liên kết nguồn. Đọc lại được lịch sử hỏi đáp và đã dọn hội thoại kiểm thử.
- `pnpm test:safe:all` đạt 795 tệp và 8.747 ca. Hai ca yêu cầu cơ sở PostgreSQL riêng được bỏ qua theo điều kiện có sẵn.

## Kịch bản kiểm chứng trợ lý với AI đang bật

Groq đứng thứ nhất, Cloudflare đứng thứ hai. Các lượt gọi thật bên dưới dùng bộ số liệu hư cấu. Kho thử được dùng để đọc trạng thái và danh sách Kinh nghiệm.

| Kịch bản | Tiêu chí đạt và kết quả |
|---|---|
| Tổng quan KPI | Tra từ báo cáo, trả 37 tờ và 63,5 điểm kèm liên kết. |
| Dẫn đầu KPI và số tờ | Trả hai người khác nhau theo hai tiêu chí trong bộ mẫu. |
| Chi cục nhiều tờ nhất và chưa gán | Trả mã ZZ01, 27 tờ và 4 tờ chưa gán từ cùng dòng báo cáo. |
| Doanh nghiệp giảm tờ | Trả 16 tờ kỳ này, 24 tờ cùng kỳ trước, giảm 8 tờ. Lượt xác nhận cuối qua Groq tra lại nội bộ khi câu diễn giải chưa khớp. |
| Phiếu chờ duyệt và tổng điểm đã tính | Cloudflare trả 2 phiếu chờ, 7 điểm đã tính và liên kết nguồn. |
| Ưu tiên soát xu hướng | Groq chọn việc kiểm tra từ nguồn. Phần tờ lệch dùng 21 và 7 ở hai tuần tương ứng. Không dựng số tuần trước cho phiếu đang chờ. |
| Xu hướng qua Cloudflare | Chọn được việc kiểm tra từ đúng danh sách. Hệ thống tự điền số và lời giải thích từ nguồn nội bộ. |
| Groq báo hết lượt | Mô phỏng mã 429. Cloudflare tiếp nhận. Câu doanh nghiệp giảm vẫn trả đủ số hai kỳ sau bước tra lại nguồn. |

Đã thêm hồi quy cho câu hỏi chi cục, câu so sánh doanh nghiệp sau khi quay về tra cứu nội bộ, và việc từ chối mã ưu tiên không có trong nguồn hoặc lặp lại. Nhánh ECUS và Kinh nghiệm đã kiểm tra các trường hợp thiếu dấu vết XML, năm lần nhất trí, quyết định trái chiều, và gợi ý chỉ vào tờ mới. Kết quả gồm 80 ca máy chủ và 37 ca giao diện đạt.

Kho thử có 63 nhóm lịch sử, 0 nhóm đủ điều kiện và 0 quy tắc được duyệt. Dữ liệu mẫu không được đưa vào lịch sử học. Giữ quy trình quản trị viên duyệt quy tắc gợi ý và xác nhận từng tờ trước khi cập nhật nghiệp vụ.

## Nghiệm thu cuối trước cập nhật Docker

- Kiểm tra giao diện 4180 và API 5001. Hai kết nối Groq, Cloudflare trả lời nút Thử. Ba câu tra cứu Tổng quan, người dẫn đầu và chi cục dẫn đầu trả đúng dữ liệu báo cáo. Khách bị chặn hỏi trợ lý. Quản trị viên đọc được bản tin, Kinh nghiệm và lịch sử trao đổi. Đã dọn cuộc trò chuyện kiểm thử.
- Lan chọn phát hành cả bản gồm email, vai trò MST, bên thuê và trợ lý. PostgreSQL bản chính thức ở phiên bản 33. Migration 34–39 bổ sung bảng, cột và chỉ mục. Kiểm tra cổng LAN, giữ ổ dữ liệu và cấu hình kết nối của bản chính thức.
- Bộ kiểm thử cuối đạt 796 tệp và 8.768 ca. Hai ca yêu cầu PostgreSQL riêng không chạy theo điều kiện có sẵn.
