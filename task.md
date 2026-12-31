## Handoff

Goal — cng-rhb9. Dùng Cloudflare BGE-M3 tìm hướng dẫn theo nghĩa trên Docker sau khi phát hành trợ lý 1dc969f1.
Done when — Câu hỏi diễn đạt khác từ khóa trả đúng hướng dẫn có nguồn. Tắt AI thì không gọi Cloudflare. Khi bị giới hạn vẫn tra KPI nội bộ.
Open decisions — Dùng kết nối đã bật và tài liệu ứng dụng, không gửi sổ tay, bộ lọc hoặc báo cáo cho BGE-M3.
Done — Đã phát hành trợ lý và tìm theo nghĩa trên Docker. Hai câu mẫu từ kpi-api đều khớp qua Cloudflare thật. Web và API trả 200.
Verify — 9.043 ca đạt trong lượt toàn bộ, hai ca PostgreSQL chạy riêng trên kho tạm đạt. Sau khi sửa ưu tiên hỏi thứ hạng và tên nguồn, 61 ca trợ lý đạt và 6 câu qua API thử đúng, đã dọn dữ liệu. Kiểm tra kiểu và lint đạt, còn 8 cảnh báo cũ.
Risk — BGE-M3 dùng hạn mức Cloudflare hiện có, có thể bị giới hạn. Chỉ tra 10 hướng dẫn trong ứng dụng. Tệp aiService.ts có 803 dòng, nên tách phần điều phối khi mở rộng.
Decision — Ưu tiên tra số liệu và hướng dẫn có sẵn. Chỉ tìm theo nghĩa khi bật AI. Hỏi lại nếu chưa chắc. Không thêm gói trả phí.
Next — Theo dõi câu hỏi chưa có hướng dẫn để bổ sung tài liệu theo nhu cầu.

Goal — cng-8eb6. Trợ lý AI hiểu kỳ, hạng, hướng dẫn sử dụng và câu hỏi thông thường.
Done when — Hỏi người dẫn đầu hôm nay rồi hỏi người thứ năm dùng cùng ngày Việt Nam, tra lại báo cáo mới. Có thể bật, tắt và trở về mặc định chung.
Open decisions — Lan chọn gửi câu hỏi nguyên văn khi bật AI, ẩn danh báo cáo, ưu tiên miễn phí.
Done — Trợ lý đọc lại dữ liệu trong phạm vi được phép, hiểu kỳ và hạng khi hỏi tiếp, gợi ý cách dùng, tra sổ tay và hỗ trợ hội thoại thông thường. Mặc định bật và có lựa chọn theo tài khoản trên trình duyệt.
Verify — 9.033 ca đạt trên 814 tệp. Hai ca PostgreSQL chạy riêng trong kho tạm đạt. Build an toàn, kiểm tra kiểu hai phía và lint đạt, còn 8 cảnh báo cũ. API thật trả lời phép tính, câu tiếp và email. Hạng 1, hạng 5 và 130 tờ ngày 25/12/2026 khớp báo cáo thử.
Risk — Nội dung người dùng tự nhập có thể tới nhà cung cấp khi bật kết nối. Ghi nhớ tra theo từ khóa, hướng dẫn theo chức năng đã tích hợp. Không thay đổi công thức KPI.
Decision — Dùng báo cáo và sổ tay nội bộ, chưa thêm dịch vụ tìm kiếm tài liệu. Các câu hỏi phổ thông không được sử dụng công cụ nghiệp vụ.
Next — Đã phát hành 1dc969f1 lên main và Docker, xem cng-rhb9 phía trên.

Goal — Khép lỗi Excel khác nhánh `cng-t7rm`, dọn tệp thừa và phát hành theo yêu cầu của Lan.
Done — Tra tờ xóa mềm theo số gốc, giữ đúng bản ghi khi một bên thiếu nhánh và chỉ có một ứng viên. Bản xem trước báo dòng cần đối chiếu khi nhánh mâu thuẫn. Đã dọn 787 tệp tạm cục bộ và ba ảnh logo cũ khỏi mã nguồn.
Verify — 9.005 ca đạt trên 812 tệp, hai ca PostgreSQL riêng không nằm trong lượt chính. Build, kiểm tra kiểu và định dạng đạt. PostgreSQL thử xác nhận khôi phục đúng kỳ KPI, đúng một bản ghi và không sửa dữ liệu khi có xung đột. Hai image Docker dựng thành công trên Linux sau khi sửa cách viết hoa đường dẫn của bộ điều khiển báo cáo.
Risk — Tờ thiếu luồng lịch sử và danh sách chờ nhiều người gửi theo dõi riêng qua `cng-f76k`, `cng-5bos`. Công cụ đối chiếu đường dẫn API còn cảnh báo đã ghi ở `cng-wc1i`.
Decision — Dùng lại bản ghi đã lưu khi khôi phục. Giữ bản sao lưu, cấu hình, tài liệu vận hành và logo đang dùng.
Next — Bản sửa `862d5a0f` đã được hợp nhất lên `main`. Phát hành hai image Docker và đối chiếu chỉ đọc.

Goal — Rà soát cuối backend, frontend, PostgreSQL và giao diện theo các trang và luồng nghiệp vụ. [Kết quả](docs/ra-soat-he-thong-2026-12-31.md).
Done — Chặn khôi phục tờ xóa mềm khi khác MST, ghi nhật ký khôi phục, đồng bộ thao tác bàn phím ở Gán MST và Đại lý, Quy tắc KPI và Quản trị.
Verify — 812 tệp kiểm thử, 8.998 ca đạt ở lượt chính và 2 ca PostgreSQL đạt riêng. Build, hai kiểm tra kiểu, 27 API đọc, 39 kiểm tra quyền khách, 14 kiểm tra báo cáo và 11 thao tác UI đạt. Lint 0 lỗi và 8 cảnh báo cũ.
Risk — cng-t7rm còn trường hợp Excel khác nhánh. cng-5bos khắc phục mất người theo dõi trong hàng chờ. cng-f76k cần đối chiếu lịch sử. cng-wc1i và cng-lbyz là sai lệch công cụ kiểm tra.
Decision — Kiểm tra trên kho thử, hoàn tác mẫu ghi. Chưa commit, push hoặc phát hành bản sửa.
Next — Chốt cách hiển thị và xử lý ca khác nhánh, sau đó nghiệm thu lại hàng chờ và báo cáo kỳ.

Goal — cng-0452. Chặn tờ chưa khai chính thức hoặc thiếu luồng trước khi nhận từ ECUS, Excel và đối chiếu năm 2026.
Done when — Tờ chờ hiện lý do và không phát sinh KPI mới. Nhận lại tờ đủ bằng chứng, giữ bản chính thức trong lúc chờ bản sửa.
Open decisions — Không có cho lượt kiểm tra. Nhập lại từ ECUS cần xác nhận khôi phục tờ đã xóa.
Done — Xác minh từng bản trên máy chủ, lưu chờ cùng giao dịch, tự tra lại ECUS theo số, cho xem lý do khi nhập và ở lịch sử. [Quyết định và kết quả](.kiro/specs/declaration-readiness/investigation.md).
Verify — 31/12/2026, 11 giờ 40. Kho thử có 31.741 tờ năm 2026. Mô phỏng 24 tờ chỉ khai trước giảm 85,6 điểm, bổ sung luồng 301 tờ tăng 27,3 điểm. Riêng tháng 12 có 5 tờ chỉ khai trước, 15,2 điểm.
Risk — 55 tờ chưa đủ bằng chứng và 53 tờ hủy cần giữ riêng. Không dùng số liệu kho thử để tự trừ điểm trên hệ thống đang vận hành.
Decision — 1B và 2B. Tin XML do ECUS đánh dấu và file có luồng của người được phép khi thiếu riêng nhật ký. Không thay đổi nhận diện nhãn đại lý.
Next — cng-t7rm theo dõi trường hợp khác MST, khác nhánh và trạng thái danh sách tờ đã xóa sau khi nhập lại.

Done — Bản ed61f418 đã lên Docker. Đã lưu 24 tờ khai tạm ở trạng thái có thể khôi phục, bổ sung luồng 301 tờ và giữ nguyên 55 tờ. KPI năm 2026 giảm 58,3 điểm trên báo cáo Docker.
Verify — Đọc Docker xác nhận cả 24 tờ vẫn trong trạng thái đã xóa mềm, khóa duy nhất và nhánh trống. Mô phỏng trên PostgreSQL thử cho thấy ECUS cùng số gốc, nhánh và MST khôi phục đúng ID kể cả bản sửa chính thức, chuyển từ kỳ 12/2026 sang kỳ 01/2027 và nhập lặp không thêm tờ. 49 ca hồi quy đạt.
Risk — File Excel khác nhánh có thể tạo bản ghi mới. Cùng số và nhánh nhưng ECUS báo MST khác có thể ghi đè MST cũ. Danh sách đã xóa có thể còn hiển thị tờ đã nhập lại.
Decision — Kiểm tra chỉ đọc trên Docker và hoàn tác dữ liệu mô phỏng trên kho thử.

Goal — Xử lý cng-tjjz, gắn danh sách tờ Phoenix và hiển thị tên viết tắt đại lý theo MST.
Done when — Tờ Phoenix đúng số, ngày, MST và điểm. Bốn nhãn cũ nhận đúng vai trò từ 01/01/2027 và không còn trong danh sách Chưa phân loại. Trang Tờ khai hiện tên ngắn trong bảng và khung chi tiết.
Open decisions — Không có. Đối chiếu lịch sử theo nhãn đã lưu trên tờ.
Done — Đã gán Phoenix cho 184/185 tờ, lưu vai trò của ba khách và cập nhật API, giao diện trên Docker. Bốn nhãn tạm đã ra khỏi danh sách Chưa phân loại.
Verify — KPI 184 tờ là 384,9 điểm trước và sau. Đã rà 36 đại lý và xác minh tên ngắn cho 269 tờ đang lưu tên dài. API đang chạy trả đúng tên ngắn ở bảng và chi tiết. Mô phỏng nhập từ 01/01/2027 nhận đúng bốn nhãn theo MST và ngày khai. 180 ca trọng tâm đạt, hai kiểm tra kiểu dữ liệu đạt, lint 0 lỗi và 8 cảnh báo cũ. Lượt toàn bộ bị gián đoạn.
Risk — Chưa tìm thấy tờ 108220809760 ngày 11/05/2026 của SAMMOON. Sáu tờ SAMMOON ngoài danh sách chưa được gán trong đợt này.
Decision — Đọc tên ngắn theo MST bên thuê. Giữ tên dùng để tính KPI và tra lịch sử.
Next — Trên Docker, mở tờ 107906301420 để thấy PHOENIX ở cột Đại lý và trong khung chi tiết.

Goal — Phát hành phần ngoại lệ giấy phép và cải tiến Quy tắc KPI đã nghiệm thu.
Done when — Commit và push nhánh hiện tại. Cập nhật API và giao diện Docker. Đối chiếu KPI và mốc vai trò của bốn MST.
Open decisions — Mốc chuyển cho tờ khai từ 01/01/2027. Giữ lịch sử và các tờ cũ theo kỳ đã chốt.
Done — Đã đối chiếu bốn MST trên Docker và sao lưu cơ sở dữ liệu trước phát hành.
Verify — Docker có cấu trúc phiên bản 40. Rule v2 phiên bản 9 trước cập nhật. Kỳ 01–30/12/2026 có 2.629 tờ, 42 giấy phép và 6.201,1 điểm.
Risk — Ba tờ ZK02 cũ chưa có bên thuê nằm ngoài mốc chuyển. Nhãn cũ được giữ làm căn cứ lịch sử.
Decision — SOOSAN, YOUSTELL và BSSTELL là khách trực tiếp. AK SPECIALTY qua G&B và được tính các mã Golden xin.
Next — Hoàn tất kiểm thử, phát hành và xác nhận không lệch dữ liệu sau khi lưu phiên bản mới.

Goal — cng-fnr0. Gom Giấy phép và Ngoại lệ giấy phép trong Bộ quy tắc KPI.
Done when — Cùng một khối ở chế độ xem và sửa. Thấy mã của từng đại lý ngay trên dòng cấu hình. Thêm và sửa ngoại lệ tại chỗ.
Open decisions — Không có.
Done — Thống nhất bố cục, hiện điểm mặc định và loại trừ chung trên cùng, chia phần điểm theo mã và đại lý thành hai cột ở màn rộng. Đặt ngoại lệ phía dưới trong cùng khối. Màn hẹp trình bày ngoại lệ theo từng mục với các nút còn nhìn thấy.
Verify — 54 ca kiểm thử đạt. Chrome trên 4180 đã kiểm tra khách chỉ xem và quản trị thêm, mở lại ngoại lệ trong bản nháp. Đo khối ở 390, 768, 1024 và 1440 px trong giao diện sáng và tối, không tràn ngang. Không có yêu cầu ghi bộ quy tắc hay lỗi trang.
Risk — Ảnh chỉnh sửa có một ngoại lệ minh họa chưa lưu.
Decision — Thay đổi bố cục và tên hiển thị của trường, giữ các bộ điều khiển và quyền hiện có.
Next — Bản thử trên 4180. Ảnh xem và sửa ở .tmp/test-runs/license-layout-view.png và .tmp/test-runs/license-layout-edit.png.

Goal — cng-q3aa. Tra cứu tờ khai trên toàn bộ dữ liệu trong tab Thử tính điểm.
Done when — Tìm số 11 hoặc 12 chữ số, MST hoặc tên không dấu trên Chrome. Tờ đã chọn vẫn hiện khi đổi từ khóa.
Open decisions — Không có.
Done — Chuyển lọc sang máy chủ trước khi giới hạn 50 kết quả. Giữ gợi ý 50 tờ mới nhất khi chưa gõ. Phân biệt tờ theo định danh gốc và giữ đúng tờ đã chọn.
Verify — Chrome đăng nhập quản trị tìm được 10894717633, 108947176330 và MST 0104498189. Tên không dấu cũng tìm được. Điểm hiện tại của tờ mẫu là 2,9. 75 ca kiểm thử đạt, kiểm tra kiểu dữ liệu và biên dịch đạt.
Risk — Mỗi lượt trả tối đa 50 kết quả. Khi MST có nhiều tờ, nhập số tờ để đến đúng bản cần thử.
Decision — Dùng ngày khai của tờ đã lưu để xem điểm. Không ghi dữ liệu trong phiên kiểm thử.
Next — Bản mới trên kho thử 4180. Ảnh đối chiếu tại .tmp/test-runs/rule-declaration-search-ak.png.

Goal — cng-5sie. Tái hiện lỗi tra MST trên trình duyệt đăng nhập quản trị và sửa cách giao diện đọc danh mục.
Done when — Chrome trên 4180 gõ sa, sanchine và 2300646077 đều có kết quả. Có thể chọn doanh nghiệp và ZK02 vào bản nháp.
Open decisions — Không có.
Done — Giải mã phản hồi HTTP của danh mục bằng hàm đọc JSON chuẩn. Dùng cùng cách đọc cho tờ khai thử và xem trước KPI.
Verify — Chrome xác nhận lúc lỗi máy chủ trả 558 MST nhưng giao diện báo không tìm thấy. Sau sửa, sa hiện 7 gợi ý, chọn được SANCHINE 2300782217 và ENSHU SANKO 2300646077. Xem trước KPI và danh sách 50 tờ thử tải được. 73 ca kiểm thử đạt.
Risk — Kiểm thử chỉ mở bản nháp và xem trước. Các yêu cầu ghi quy tắc bị chặn trong phiên Chrome kiểm thử.
Decision — Giữ nguyên API phía máy chủ và cách tính KPI. Sửa phần đọc dữ liệu trên trang Quy tắc KPI.
Next — Bản sửa đã nạp trên 4180. Ảnh xác nhận tại .tmp/test-runs/license-company-sanchine.png.

Goal — cng-5sie. Làm rõ kết quả tìm doanh nghiệp trong hộp thoại ngoại lệ.
Done when — Gõ đủ 2300646077 hoặc tên sanchine thấy ngay tên và MST. Kết quả vẫn chọn được khi rời ô tìm kiếm.
Open decisions — Không có.
Done — Hiện kết quả ngay dưới ô tìm kiếm, kể cả MST trùng chính xác. Giữ kết quả cho đến khi chọn, sửa nội dung hoặc đóng danh sách bằng Escape.
Verify — API qua cổng 4180 trả ENSHU SANKO 2300646077 và SANCHINE 2300782217. Giao diện thử đã nạp bản sửa. 37 ca kiểm thử đạt.
Risk — Công cụ trình duyệt không khởi động được Chrome. Đã kiểm tra bằng API kho thử và kiểm thử hộp thoại với hai giá trị thực tế.
Decision — Chỉ sửa cách hiện và chọn kết quả trong hộp thoại.
Next — Thử lại trên 4180.

Goal — cng-5sie. Tìm doanh nghiệp và làm mới danh mục khi mở ngoại lệ giấy phép.
Done when — Gõ tên hoặc MST để chọn đúng doanh nghiệp, mở lại hộp thoại để tìm mã giấy phép mới đã lưu trên tờ khai.
Open decisions — Không có quyết định nghiệp vụ phát sinh.
Done — Ô tìm MST hỗ trợ tên không dấu, tên viết tắt và MST chi nhánh. Danh mục mã giấy phép nạp lại khi mở hộp thoại.
Verify — 44 ca kiểm thử trọng tâm đạt. API kho thử trả 558 MST và 31 mã giấy phép. Khách chỉ xem không nhận danh mục chọn doanh nghiệp của quản trị viên.
Risk — Khi kho chưa có tên hoặc mất kết nối, vẫn nhập tay MST và mã giấy phép như trước.
Decision — Giữ nguồn mã gốc từ tờ khai kể cả mã đã loại, cộng thêm mã đã khai báo trong bộ quy tắc.
Next — Bản thử sẵn trên cổng 4180. Chưa commit, push hay cập nhật Docker.

Goal — cng-xjbr. Ngoại lệ giấy phép theo MST, bên thuê và từng tờ.
Done when — Đối chiếu cùng kết quả giữa nhập, sửa, báo cáo và giải thích trên kho thử.
Open decisions — Đã duyệt 1B, 2A, 3A, 4B. Chưa duyệt hồi tố hệ thống vận hành.
Done — Đã nghiệm thu cng-xjbr trên kho thử. Dùng cùng cách xét từng mã khi nhập, đối chiếu, sửa bên thuê, báo cáo và giải thích. Quản trị viên thêm ngoại lệ và xem trước ở Bộ quy tắc.
Verify — 807 tệp đạt, 8.937 ca đạt và 2 ca bỏ qua theo cấu hình. Kiểm tra kiểu dữ liệu hai phía và biên dịch máy chủ đạt. Lint không lỗi, còn 8 cảnh báo cũ. Kho thử giữ 76.221,6 điểm năm 2026 và 6.225 điểm tháng 12.
Risk — Trên bản sao tạm 532 tờ, điểm giấy phép từ 47 còn 41 vì 3 mã ZK02 chờ xác nhận bên thuê. Những tờ này thuộc tháng 3 và tháng 5. Không ghi vào dữ liệu nghiệp vụ thật.
Decision — Giữ nguyên quy tắc và tờ trên kho thử sau khi kiểm tra. Dùng ngày 01/01/2026 chỉ để mô phỏng. Dự báo và ghi thử cùng đổi 3 tờ, chạy lại không đổi thêm.
Next — Xem .kiro/specs/license-exceptions/progress.md để thử. Chờ Lan quyết định mốc áp dụng thực tế và xác nhận ba tờ trước khi hồi tố. Chưa commit, push hay cập nhật Docker.

Goal — cng-hpcd. Triển khai tab Bộ quy tắc và mẫu Excel một sheet đã duyệt.
Done when — Xem được bản đã lưu, xuất đúng bộ được chọn và chỉ quản trị viên có quyền được sửa.
Open decisions — Không có. Lan đã chốt bố cục, quyền sửa và kho thử.
Done — Tách nội dung xem khỏi biểu mẫu sửa. Xuất một sheet A4 dọc từ phiên bản đã lưu. Kiểm tra quyền trên giao diện và ở mọi đường ghi quy tắc.
Verify — Toàn bộ 803 tệp kiểm thử đạt, gồm 8.890 ca đạt và 2 ca đã cấu hình bỏ qua. Trình duyệt kho thử mở và xuất Rule v2 phiên bản 8. Đối chiếu KPI tháng 12 cho cùng kết quả 2.509 tờ và 5.918,5 điểm.
Risk — Kho thử hiện có một bộ đã lưu. Chọn bộ thứ hai và giữ bản nháp được kiểm tra tự động.
Decision — Phân biệt bộ mặc định với phiên bản có hiệu lực theo lịch. Quản trị viên vẫn qua bước xem trước tác động khi lưu.
Next — Lan có thể xem lại ở cổng 4180. Chưa commit, push hoặc cập nhật Docker.

Goal — cng-0n3q. Làm gọn khung chi tiết ở Gán MST.
Done when — Nhìn ngay người phụ trách nhập và xuất. Vai trò, đại lý và lịch sử có chỗ xem riêng.
Open decisions — Lan xem bố cục trên kho thử trước khi phát hành.
Done — Cố định phần đầu và ba tab. Đánh dấu giai đoạn đang áp dụng theo ngày máy chủ. Giữ trạng thái thao tác khi chuyển tab và đọc lại tên bên thuê khi quay từ hồ sơ liên quan.
Verify — 621 ca kiểm thử liên quan đạt. Đã mở SAMHWA 2300575073 trên 4180 với hai giao diện và bốn cỡ màn hình. API 5001 trả hai giai đoạn, bảy dòng lịch sử và liên kết HQ G&B.
Risk — Kiểm tra trực tiếp trên trình duyệt ở quyền khách. Các thao tác sửa được kiểm tra tự động, không ghi hồ sơ SAMHWA.
Decision — Mở mặc định tab Phân công. Lịch sử vai trò thu gọn trong tab Vai trò và đại lý.
Next — Lan xem trên 4180. Chưa commit hay cập nhật Docker.

Goal — cng-kv8r. Thiết kế gọn khung chi tiết tờ khai trên kho thử.
Done when — Cố định phần đầu và ba tab, gom thông tin khai báo và phân công, cho mở biểu mẫu theo nhu cầu.
Open decisions — Lan đã duyệt bản thử và yêu cầu commit chung với phần chọn đại lý, cập nhật Docker, giữ commit cục bộ.
Done — Sửa đại lý cạnh giá trị hiện tại. Mở các bước ECUS khi cần. Chặn đóng nếu còn chỉnh sửa chưa lưu hoặc thao tác ghi báo lỗi từng tờ.
Verify — Mở tờ EM-TECH 30933642290 trên 4180 ở quyền khách. Hai giao diện, bốn cỡ màn hình, ba tab và trả tiêu điểm về đúng dòng. Đạt 82 ca kiểm thử, gồm quyền sửa, rà soát và luồng xem trước KPI.
Risk — Thao tác ghi được mô phỏng trong kiểm thử tự động, đối chiếu trực tiếp trên trình duyệt dùng quyền khách.
Decision — Đưa chỉnh sửa vào chế độ riêng và giữ bản nháp khi xem Điểm KPI hoặc Lịch sử.
Next — Đối chiếu KPI và khung chi tiết trên cổng 5000 sau khi cập nhật.

Goal — cng-3nrc. Danh mục đại lý dùng chung cho sửa một tờ và gán hàng loạt.
Done when — Gộp theo MST, hiện đại lý cũ/mới, hiển thị điểm dự kiến và bắt buộc xác nhận trước khi lưu.
Open decisions — Phạm vi môi trường thử.
Done — Hai luồng lưu đại lý và nhật ký chung. Giữ lựa chọn bỏ gán khi đồng bộ. Kết quả đối chiếu giấy phép theo đại lý cũ không ghi đè khi đại lý đã đổi.
Verify — Kho thử có 38 lựa chọn. JNB mẫu 6,4 → 1,4. Lô NNR mẫu 1,4 → 6,4. Tờ tổ quản lý vẫn 0 điểm. Hai tờ mẫu đã dọn, tổng trước và sau đều là 46.128. Toàn bộ máy chủ đạt 291 tệp, giao diện và kiểm thử liên quan đạt 70 ca.
Risk — Tên HQ chưa có MST cần giữ riêng để người dùng chọn đúng.
Decision — Tên hiển thị có thể khác nhãn dùng cho quy tắc giấy phép. Khi sửa từng tờ, lưu người, tổ và số giấy phép riêng với lưu đại lý.
Next — Đưa cùng bản khung chi tiết đã duyệt lên cổng 5000.

Goal — cng-7g64. Giữ đúng dữ liệu cột Đại lý từ file Excel và hiện kết quả bên thuê ở bước Kiểm tra.
Done when — Ô trống gửi giá trị trống, tên có trong file được giữ, máy chủ quyết định theo ngày khai. Bản xem trước phân biệt tên đại lý, trực tiếp và chờ xác nhận.
Open decisions — Bản sửa Excel ở môi trường thử. Lan đã yêu cầu xác nhận các đại lý còn lại trên Docker.
Done — Docker đã xác nhận 626 tờ của 15 đại lý, gồm 121 tờ Jaeyoung. Excel giữ nguyên ô Đại lý trống và hiển thị bên thuê ở bước Kiểm tra.
Verify — Xác minh 626 tờ sau khi ghi, chênh lệch KPI 0 và tổng kỳ 2.507. Hai kiểm thử hồi quy thất bại trước khi sửa, 167 ca đạt sau khi sửa. API kho thử kiểm tra đúng FCL, chờ xác nhận khi tên nguồn khác và để trống trước 01/12.
Risk — 18 tờ cần rà soát và 2 tờ đang chờ có nhiều khả năng về bên thuê. Giữ nguyên cho đến khi có xác nhận.
Decision — Giữ cách chuẩn hóa tên công ty đã có. Chỉ bỏ tự điền đại lý tại bước đọc Excel.
Next — Bản sửa Excel được giữ ở nhánh cục bộ. Lan có thể thử trên 4180.

Goal — cng-1idv. Gán đại lý theo vai trò đúng ngày khai, dự phòng liên kết HQ cũ, rà soát có xem trước KPI.
Done when — Tờ mới nhận đúng bên thuê, nhiều bên hoặc mâu thuẫn cần duyệt. Đổi vai trò phát hiện tờ đã nhập cần rà lại.
Open decisions — Đã chốt từ 01/12/2026. Chỉ nghiệm thu kho thử, không sửa dữ liệu thật.
Done — Ưu tiên vai trò theo ngày khai rồi tới HQ cũ. Cho xem trước và xác nhận lại tối đa 50 tờ, giữ quyết định thủ công.
Verify — 800 tệp qua bộ kiểm thử toàn dự án. Kiểm tra lại 148 ca sau chỉnh cuối. API 5001, trình duyệt 4180, kpi_cutover có 46.128 tờ trước và sau khi dọn mẫu.
Risk — Liên kết HQ cũ không có ngày hiệu lực. Tờ đã nhập cần duyệt riêng. Khi xác nhận, tạm giữ quyền ghi quan hệ trong giao dịch.
Decision — Không đổi quy tắc KPI. Khi vai trò đổi, mở rà soát đúng MST từ hồ sơ, không tự sửa điểm cũ.
Next — Lan thử trên 4180. Chưa commit, push, phát hành hoặc cập nhật tờ thật.

Goal — cng-q90s. Mở nhanh hồ sơ bằng tên hoặc MST, bỏ cột Thao tác. Commit hồ sơ mẫu A và cập nhật web KPI.
Done when — Bấm tên hoặc MST mở đúng hồ sơ, giữ lối vào tên HQ cũ. Kiểm tra cổng 5000 sau khi thay web.
Open decisions — Chưa push. Chỉ cập nhật giao diện, giữ nguyên API và dữ liệu.
Done — Bấm MST, tên hoặc tên viết tắt để mở hồ sơ mẫu A. Bỏ cột Thao tác, tên HQ cũ mở công cụ theo quyền.
Verify — Trình duyệt 4180 xác nhận ba điểm mở hồ sơ, phím Enter, chuyển nhanh, tên HQ cũ và bộ lọc được giữ khi quay lại.
Risk — Thay một container web có thể làm gián đoạn cổng 5000 trong lúc khởi động.
Decision — Phát hành giao diện với cng-gqhw. Giữ bản image web trước khi thay.
Next — Đối chiếu trang LAN, API và container sau khi phát hành.

Goal — cng-gqhw. Hồ sơ Đối tác dịch vụ theo mẫu A, chuyển nhanh trước và sau như mẫu B.
Done when — Chuyển theo nhóm và từ khóa, giữ quyền, quay lại từ hồ sơ khách, kiểm tra trên kho thử.
Open decisions — Lan đã chọn bố cục và vị trí nút. Chưa commit hoặc phát hành.
Done — Hồ sơ giữa màn hình, ba tab, chuyển nhanh theo bộ lọc, giữ kết quả khi quay lại từ khách.
Verify — 58 ca trên 4 tệp. Kiểm tra trình duyệt 4180 với 10 đại lý, 5 kích thước, không ghi dữ liệu đối tác.
Risk — Trình duyệt kiểm tra sửa rồi hủy. Thử lưu bằng dữ liệu mô phỏng. Xem .kiro/specs/mst-commercial-roles/progress.md.
Decision — Chỉ đếm hồ sơ mở được. Ẩn điều hướng khi sửa hoặc trong hồ sơ con. Không sửa cách tính KPI.
Next — Lan kiểm tra trên 4180. Chưa commit, push hay cập nhật Docker.

Goal — cng-8ru9. Chuyển Xử lý lệch ECUS vào Công cụ, commit cùng cng-9vu9 và cập nhật Docker KPI.
Done when — Mở lại được từ menu, không mất tờ đã chọn, giữ phân quyền. Bản LAN chạy được trên cổng 5000, đối chiếu dữ liệu và báo cáo sau cập nhật.
Open decisions — Lan yêu cầu cập nhật Docker. Không push. Không thay đổi nghiệp vụ cng-xrx3.
Done — Xử lý lệch ECUS nằm trong Công cụ, giữ nguyên xử lý hàng loạt và quyền sửa.
Verify — Trình duyệt 4180 mở hai lần, giữ cả hai tờ đã chọn, khách không thấy thao tác. Bộ kiểm thử 798 tệp đạt, hai bài cần PostgreSQL đã chạy riêng trên kho thử.
Risk — Khi thay hai dịch vụ web và API có thể ngắt kết nối ngắn. Giữ nguyên PostgreSQL, proxy và cấu trúc 40.
Decision — Phát hành cùng cng-9vu9. Không push và không ghi lại quyết định cũ.
Next — Lưu kết quả đối chiếu LAN và 12 tháng KPI tại .prod/release-backups/20261229-1609-ecus-review.

Goal — cng-9vu9. Tách tờ cần xử lý lệch ECUS khỏi lịch sử đã chốt và tờ chỉ xem.
Done when — Kiểm tra tờ giữ người, đổi người, sửa tay, tự động và xem trước. So sánh danh sách, dữ liệu người nhận và KPI trên kho thử.
Open decisions — Giữ nguyên quy tắc tính điểm, không đổi quyết định cũ, không triển khai.
Done — Tách Cần xử lý, Gợi ý thêm và lịch sử. Đọc quyết định cũ, cảnh báo khi người nhận đã đổi và chỉ dẫn riêng cho tổ chỉ đếm tờ.
Verify — Đạt 467 ca trong 26 tệp. Chromium 4180 kiểm tra 7 trang lịch sử, cảnh báo, mở lại, 4 kích thước, 2 giao diện và khách. Đối chiếu 193 quyết định cũ và 4 tờ lệch, dữ liệu và KPI hai tháng khớp. Xem .kiro/specs/service-and-operator-review/progress.md.
Risk — Việc áp dụng lại MST cho quyết định giữ người cũ cần xem riêng trong cng-xrx3. Kho thử là bản chụp ngày 28/12.
Decision — Chỉ sửa phân loại khi tra cứu. Theo yêu cầu Lan, đã gỡ kết nối GitNexus trong Codex dùng chung và kiểm tra bằng CodeGraph.
Next — Lan thử cửa sổ ECUS trên 4180. Chưa commit, push hoặc cập nhật Docker.

Goal — Commit cục bộ bản hồ sơ đối tác đã nghiệm thu và cập nhật KPI Docker trên cổng 5000.
Done when — Có commit cục bộ, bản sao lưu PostgreSQL, hình ảnh Docker cũ để phục hồi và kết quả đối chiếu KPI trước sau.
Open decisions — Lan đã yêu cầu cập nhật riêng Docker, không push. Phát hành phần đã nghiệm thu, giữ ba quan hệ cần đối chiếu để Lan xử lý theo nghiệp vụ.

Goal — Nạp bản sao dữ liệu nghiệp vụ từ KPI Docker vào kho thử và kiểm tra hai chế độ xem Đối tác dịch vụ.
Done when — Đối chiếu bản sao nguồn, đọc KPI qua hai API, xác nhận chế độ khách và đăng nhập trên 4180.
Open decisions — Lan có thể thử dữ liệu vừa nạp trên 4180.
Done — Sao chép 27 bảng và cấu hình nghiệp vụ chọn lọc từ ảnh chụp ngày 28/12/2026 lúc 22:07:31. Bản dự phòng kho thử cũ là kpi_cutover_before_clone_20261228150731.
Verify — 45.994 bản ghi tờ khai, 45.582 đang sử dụng. 39 đối tác, FCL có 4 khách HQ cũ, PANTOS là đại lý, 3 quan hệ cần đối chiếu. Chromium phiên khách và phiên quản trị đạt. KPI tháng 11 có 2.529 tờ, 5.836,3 điểm và tháng 12 có 2.372 tờ, 5.545,8 điểm, khớp Docker.
Risk — Dữ liệu thử là bản chụp theo thời điểm. Chế độ khách chỉ mở danh mục HQ, API hồ sơ mới yêu cầu đăng nhập.
Decision — Giữ tài khoản, cấu trúc 40 và cấu hình kết nối của kho thử. Tắt lịch gửi mail và đồng bộ ECUS tự động cho tiến trình thử hiện tại.
Next — Kiểm tra trên 4180 bằng tài khoản đang dùng cho kho thử.

Goal — cng-0yvx. Hồ sơ đối tác chung theo MST, sửa tên và viết tắt, xem khách HQ cũ, đối chiếu vai trò và cảnh báo khi hai nguồn lệch.
Done when — Kiểm tra tên trên Gán MST, Đối tác dịch vụ và phiếu. Tách biệt tên trên tờ, quy tắc giấy phép và phân công. Kiểm tra trên 4180, so sánh KPI kho thử.
Open decisions — Không phát hành, không tự sửa quan hệ cũ.
Done — Tên đầy đủ và viết tắt theo MST, mở hồ sơ, nguồn khách, đối chiếu và cảnh báo. Đã áp dụng 040 riêng trên kho thử.
Verify — Chromium 4180 và PostgreSQL thử, 9 bảng và KPI 11–12/2026 khớp. 798 tệp kiểm thử đạt, hai bài PostgreSQL đã chạy riêng.
Risk — Chỉ ghép bằng MST, tên HQ chưa có MST cần bổ sung. Giao diện không suy ngược quan hệ cũ sang các ngày khác.
Decision — Tên hiển thị tách khỏi tên trong quy tắc, phiếu, tờ và giai đoạn gốc. Giữ lịch sử tên và xác nhận.
Next — Lan xem bản thử. Chưa commit, push hay cập nhật bản thật.

Goal — cng-4l99. Nghiệm thu trực tiếp Đối tác dịch vụ trên trình duyệt và cập nhật KPI Docker sau khi đạt.
Done when — Luồng hồ sơ, khách qua đại lý và phiếu trên 4180 đạt, dọn sạch mẫu, commit cục bộ, sao lưu và đối chiếu bản LAN trước sau.
Open decisions — Lan yêu cầu cập nhật riêng Docker, không push.
Done — Đã nghiệm thu hồ sơ, phiếu, liên kết, Excel và quyền qua các đợt kiểm thử. Xem .kiro/specs/mst-commercial-roles/progress.md.
Verify — Chromium 141 trên 4180, đọc lại kết quả lưu và dọn mẫu, đối chiếu 9 bảng và KPI tháng 11, 12/2026 khớp.
Risk — Cập nhật hai dịch vụ web và API có thể làm gián đoạn ngắn. Giữ bản sao PostgreSQL và hai image trước cập nhật.
Decision — Commit cục bộ, chỉ cập nhật web và API của kpi-prod, giữ nguyên DB và proxy.
Next — Đối chiếu bản LAN và lưu kết quả phát hành bên cạnh bản sao lưu cục bộ, không push.

Goal — cng-easi. Hợp nhất Đối tác dịch vụ và liên thông bên thuê theo MST, theo ngày.
Done when — Một dòng cho mỗi MST, tìm thấy cả đại lý chỉ dịch vụ, phiếu và Excel khớp ngày, giữ nguyên lịch sử và KPI trên kho thử.
Open decisions — Lan đã chọn B, chỉ nghiệm thu, chưa commit, push hoặc cập nhật Docker.
Done — Danh mục Đối tác dịch vụ, hồ sơ theo MST và chọn hai bên trên phiếu, Excel và báo cáo. Đã dọn mẫu.
Verify — 797 tệp đạt, 8.807 ca đạt trong test:safe:all và 2 ca PostgreSQL đạt riêng. Kiểm tra kiểu hai phía và biên dịch máy chủ đạt. Lint 0 lỗi và 8 cảnh báo cũ. KPI 11 và 12/2026 khớp từng lượt thử.
Risk — Kiểm thử thành phần và API, chưa thao tác trình duyệt. Kho thử có đồng bộ ECUS tự động. Xem .kiro/specs/mst-commercial-roles/progress.md.
Decision — Phân biệt quan hệ đã xác nhận và tên HQ cũ. Chỉ phân loại, không chuyển đổi hàng loạt hoặc thay cách tính điểm.
Next — Lan kiểm tra trên 4180 rồi quyết định khi nào commit. Chưa push hoặc cập nhật Docker.

Goal — cng-tcxa. Phân biệt MST chỉ làm dịch vụ và cảnh báo khi có tờ khai.
Done — Danh sách, bộ lọc, hồ sơ, chuông và xuất Excel/CSV hiển thị Không cần gán hoặc Cần kiểm tra cho MST chỉ dịch vụ. Đã dọn dữ liệu mẫu.
Verify — 796 tệp, 8.785 ca đạt trong test:safe:all, 2 ca PostgreSQL đạt riêng. Kiểm tra kiểu máy chủ và giao diện đạt. Lint 0 lỗi, 8 cảnh báo cũ. API kho thử xác nhận KPI 11–12/2026, 488 giai đoạn, 1.006 sự kiện phân công khớp trước sau.
Risk — Thử luồng đăng ký MST dùng mẫu cho hai nguồn nhập, chưa kết nối ECUS thật. Giao diện kiểm bằng kiểm thử thành phần. Xem .kiro/specs/mst-commercial-roles/progress.md.
Decision — Chỉ áp dụng khi phạm vi Chỉ dịch vụ đã lưu và có hiệu lực. Tính mọi tờ chưa xóa của MST, không ghi lại phân công.
Next — Lan kiểm tra trên 4180. Chưa commit, push hay cập nhật Docker.

Goal — Nghiệm thu trợ lý AI, commit cục bộ, push nhánh và cập nhật bản chính thức `kpi-prod` theo yêu cầu của Lan.
Done — Quản trị kho thử dùng được Groq và Cloudflare. Tra đúng báo cáo Tổng quan, nhân viên và hải quan. Đã thử quyền khách, bản tin vận hành, Kinh nghiệm và lịch sử cuộc trò chuyện.
Verify — Toàn dự án đạt 8.768 ca, 2 ca yêu cầu PostgreSQL riêng không chạy. Docker trước cập nhật dùng cấu trúc 33. Đã ghi số liệu KPI tháng 11 và kỳ 01–27/12 để đối chiếu sau.
Risk — Nhánh gồm các thay đổi email, vai trò MST và bên thuê. Cần áp bổ sung cấu trúc 34–39, giữ ảnh cũ và sao lưu PostgreSQL trước khi thay ứng dụng.
Decision — Lan chọn cập nhật cả bản đã nghiệm thu. Giữ cổng LAN, ổ dữ liệu và cấu hình kết nối của bản chính thức.
Next — Hoàn tất bộ kiểm thử, push, build, sao lưu, áp migration và kiểm tra Docker sau cập nhật.

Goal — Kiểm tra nhiều tình huống vận hành khi bật Groq và Cloudflare trên môi trường thử.
Done — Chi cục nhiều tờ nhất hiển thị số chưa gán cùng dòng nguồn. Kết quả tra lại doanh nghiệp giảm có số của hai kỳ. AI chọn việc ưu tiên từ danh sách có số liệu kiểm chứng.
Verify — 80 ca máy chủ, 37 ca giao diện đạt. Tám tình huống trên dữ liệu giả gồm tổng quan, xếp hạng, chi cục, doanh nghiệp, phiếu điểm, hai lượt xu hướng và chuyển dự phòng.
Risk — Kho thử có 63 nhóm lịch sử và chưa có nhóm đủ điều kiện gợi ý. Kịch bản giả dùng để kiểm thử, không nhập vào lịch sử.
Decision — Groq vẫn ưu tiên, Cloudflare dự phòng. Trợ lý học qua quyết định thực tế đã xác nhận và các kiểm thử hồi quy.
Next — Thử Trợ lý → Kinh nghiệm → Xu hướng trên môi trường 4180.

Goal — Kiểm chứng câu trả lời KPI trước khi hiển thị số liệu.
Done — Câu hỏi tổng quan rõ ràng dùng báo cáo trực tiếp. Với câu trả lời qua AI đã đọc báo cáo, kiểm tra các số, ngày đầy đủ, kỳ chính và liên kết trong nguồn của lượt hỏi. Tra lại nội bộ nếu không khớp hoặc AI đưa số khi chưa đọc nguồn.
Verify — 52 ca kiểm thử đạt, gồm số bịa, sai kỳ, sai liên kết, định dạng số và trả lời thiếu nguồn. Tổng quan tháng 12 trên API thử khớp 2.195 tờ và 4.468,4 điểm.
Risk — Kiểm tra số xuất hiện trong nguồn chưa đủ để xác nhận mọi nhận định hoặc đúng đối tượng của một số. Phạm vi sửa là hỏi đáp KPI.
Decision — Hiện bước đối chiếu và nguồn trong cuộc trò chuyện. Lượt tra lại vẫn tính lượng token đã gọi với đúng nhà cung cấp.
Next — Hỏi lại trong một cuộc mới trên 4180 và mở Nguồn báo cáo KPI để so.

Goal — Trả đúng người dẫn đầu KPI và người có nhiều tờ khai từ báo cáo nhân viên.
Done — Hai câu hỏi trong ảnh dùng tra cứu nội bộ kể cả khi chọn kết nối AI. Tách hai tiêu chí và hiển thị đồng hạng hoặc kỳ chưa có dữ liệu. Giữ phạm vi quyền của báo cáo.
Verify — 43 ca kiểm thử đạt. Hai câu hỏi trên API thử khớp báo cáo tháng 12/2026, Lê Thị Mai dẫn đầu với 754,7 điểm và 401 tờ khai.
Risk — Các câu hỏi dẫn đầu chưa nói tiêu chí hoặc có phạm vi riêng vẫn dùng luồng tra cứu hiện có.
Decision — Giữ người chỉ đếm tờ đủ điều kiện dẫn đầu số tờ. Xếp hạng điểm dùng điểm tổng hợp đã có trong báo cáo.
Next — Mở Cuộc mới và hỏi lại hai câu trong ảnh trên 4180.

Goal — Hiện tên và mã hải quan khi trợ lý trả lời theo chi cục. Hướng câu hỏi tổng số tờ và điểm về báo cáo Tổng quan.
Done — Ghép tên và mã từ báo cáo trước khi ẩn danh. Khôi phục bí danh có khoảng trắng hẹp khi hiển thị kết quả.
Verify — 39 ca kiểm thử đạt. API thử trả HQ Bắc Ninh (mã 18A3) đúng nguồn. Hai câu hỏi với số liệu giả qua Groq dùng đúng báo cáo Tổng quan và Theo hải quan.
Risk — Tin nhắn đã lưu trước bản sửa có thể còn bí danh. Hỏi lại để nhận kết quả mới.
Decision — Giữ tên và mã ở phía máy chủ. Dữ liệu gửi nhà cung cấp vẫn dùng bí danh.
Next — Thử lại hai câu hỏi trên môi trường 4180.

Goal — Nghiệm thu Trợ lý AI đợt 5–7 và thứ tự nhà cung cấp trên môi trường thử.
Done — Groq ưu tiên 1, Cloudflare dự phòng 2, Gemini tắt. Bản sửa định dạng tin nhắn Cloudflare đã chạy ở API thử.
Verify — Hai kết nối vượt qua nút Thử. Hai mô hình trả 37 tờ, 63,5 điểm kèm nguồn khi thử Groq bình thường và khi mô phỏng Groq trả 429. Tra cứu nội bộ khớp báo cáo tháng 12 với 2.189 tờ và 4.450,8 điểm. Toàn dự án đạt 8.747 ca, 2 ca cần PostgreSQL riêng không chạy.
Risk — Gemini trả 402 với Flash-Lite 3.5 và 3.1. Trong bài thử trước Cloudflare tự nêu ngày kỳ trước dù mẫu không cung cấp.
Decision — Tắt tự tạo bản tin sáng trong kho thử để lượt gọi API phát sinh theo thao tác. Giữ thiết lập và khóa trong kho thử.
Next — Kiểm tra dự án Gemini trong AI Studio nếu cần thêm phương án dự phòng. Xem kết quả tại .kiro/specs/ai-assistant/progress.md.

Goal — 892c7e89 đã chốt đợt 3 và 4. cng-sgaz học từ quyết định, cng-ge4k phân tích xu hướng, cng-2k05 duyệt gợi ý.
Done when — Có nguồn kiểm chứng, dùng được khi mất API và khi có kết nối, kiểm tra tờ mới, bảo toàn dữ liệu nghiệp vụ và KPI tại 4180/5001.
Open decisions — Lan chọn chỉ tự gợi ý sau duyệt, người quản trị xác nhận ở trang nghiệp vụ. Không push, không cập nhật Docker.
Done — Đóng cng-sgaz, cng-ge4k và cng-2k05. Trợ lý → Kinh nghiệm trên 4180.
Verify — 8.744 ca toàn dự án đạt, 2 ca yêu cầu PostgreSQL riêng. Sau sửa liên kết chạy lại 151 ca đạt. Kiểm tra kiểu, lint và biên dịch đạt. Kho thử và KPI ba kỳ khớp. Xem .kiro/specs/ai-assistant/progress.md.
Risk — Nhà cung cấp được mô phỏng. 63 nhóm lịch sử trên kho thử chưa có nhóm đủ bằng chứng. Đã dọn mẫu kiểm thử.
Decision — 30 ngày, sớm nhất 01/12/2026. Tối thiểu 5 lần nhất trí. Chỉ gợi ý cho tờ mới, không tự sửa điểm hay nghiệp vụ.
Next — Lan có thể kiểm tra ở 4180. Không push hay triển khai.

Goal — cng-0tgf. Bản tin vận hành trong Trợ lý. Đợt 1 và 2 đã commit cục bộ ở a84ba2f4.
Done when — Người quản trị xem ECUS, tờ lệch, bên thuê, lịch gửi và sao lưu theo quyền. Mở đúng danh sách. Đối chiếu KPI trước và sau trên 4180/5001.
Open decisions — Lan đã chọn cảnh báo chủ động trên chuông, gộp sự việc trùng và mở nơi xử lý. Không push, không cập nhật Docker.
Done — cng-0tgf và cng-qpst đã đóng. Trợ lý có bản tin vận hành nội bộ và chuông gộp cảnh báo theo việc.
Verify — 8.715 ca đạt, 2 ca yêu cầu PostgreSQL riêng không chạy. Đã mở đúng 5 nơi xử lý, so ba kỳ KPI và kiểm tra dữ liệu trước và sau ở 4180/5001. Xem .kiro/specs/ai-assistant/progress.md.
Risk — Số tờ lệch phản ánh tất cả kỳ trên kho thử. Không suy ra số của môi trường thật. Mô phỏng các ca lỗi, không chủ động làm hỏng đồng bộ hoặc gửi thư.
Decision — Chỉ đọc, quản trị có quyền Trợ lý và quyền nguồn tương ứng. Chuông cập nhật mỗi 5 phút khi trang hiện và khi mở lại. ECUS giữ cơ chế Đã xem.
Next — Chờ Lan kiểm tra đợt 3 và 4. Chưa commit phần này, chưa push hoặc cập nhật Docker.

Done — Đã nghiệm thu cng-9ktz và cng-4amg trên kho thử. Trợ lý có nguồn, phân quyền, sổ tay và tra cứu trực tiếp trong bốn hồ sơ.
Verify — 8.699 ca đạt, 2 ca cần PostgreSQL riêng không chạy, 0 lỗi. Kiểm tra kiểu hai phía và biên dịch máy chủ đạt. Lint còn 8 cảnh báo cũ. Ba kỳ KPI khớp, 68 dòng nhân viên, 19 bộ lọc phiếu và 5 bộ lọc tờ khai. Xem .kiro/specs/ai-assistant/progress.md.
Risk — Nhà cung cấp AI chỉ được kiểm thử mô phỏng. Khi dùng kết nối ngoài, số liệu đã thay tên bằng bí danh vẫn đi qua nhà cung cấp.
Decision — Mặc định tra cứu nội bộ theo quyền. Hồ sơ chỉ đọc, không đổi công thức, không chuyển đổi dữ liệu.
Next — Đợt 1 và 2 đã được commit ở a84ba2f4. Xem kết quả đợt 3 và 4 ở trên.

Goal — cng-9ktz rồi cng-4amg. Tra cứu theo quyền, sổ tay riêng, dữ liệu nội bộ và giải thích tại hồ sơ.
Done when — Đối chiếu kỳ, phạm vi người xem, nguồn và hồ sơ tại 4180/5001. KPI không đổi.
Open decisions — Mặc định hạn chế theo người, tổ và quản trị. Không kết nối dịch vụ ngoài trong nghiệm thu.

Done — cng-tkoo. Đã lưu cục bộ 5a089d60 trước khi rà soát AI. Phần sửa riêng cho trợ lý gồm điểm, xếp hạng, lọc phiếu và nhận diện MST đã có phân công. Chưa commit phần AI.
Verify — Trước commit có 8.681 ca đạt, 2 bỏ qua. Sau sửa AI có 56 ca đạt, kiểm tra kiểu và biên dịch máy chủ đạt, lint 0 lỗi và 8 cảnh báo cũ. Dùng bản biên dịch đọc báo cáo từ 5001, khớp 68 dòng nhân viên và 19 lượt lọc trong ba kỳ.
Risk — Kho thử chưa có kết nối AI. Chưa đánh giá được nội dung trả lời của mô hình thật. Xem .kiro/specs/ai-assistant/review.md.
Decision — Không đổi công thức KPI, dữ liệu nghiệp vụ hay cấu hình kết nối. Không khởi động lại dịch vụ thử, push hay cập nhật Docker.
Next — cng-9ktz. Giới hạn dữ liệu trước khi mở rộng quyền dùng AI. Nạp lại máy chủ thử khi cần dùng bản sửa qua giao diện.

Done — cng-324k. Một MST có nhiều bên thuê và có thể làm trực tiếp. Tờ mới không rõ bên thuê chờ xác nhận riêng hoặc theo nhóm.
Verify — 4180 và 5001, nhập 4 tờ, xác nhận 3, nhập lại không đổi. Đã dọn mẫu và đối chiếu kho thử. Xem .kiro/specs/mst-commercial-roles/progress.md.
Risk — Điểm giấy phép của tờ chờ là tạm tính. Không tự suy đoán khi nhiều bên thuê. Tờ đã rà soát cần bỏ rà soát trước khi xác nhận.
Decision — Lan chọn 1A và 2B. Giữ liên kết HQ cũ, phân công theo giai đoạn và công thức điểm.
Next — Lan yêu cầu lưu cục bộ phần đã nghiệm thu rồi rà soát phạm vi trợ lý AI. Chưa push hay cập nhật Docker.

Done — cng-i2es. Rút gọn Đại lý HQ trong hồ sơ MST. Chỉ hiện tên liên quan khi khác tên hồ sơ. Khách chưa đăng nhập xem phần công khai không gặp lỗi tải vai trò.
Verify — Chrome 4180 với MST 0100283055, hai giao diện và bốn chiều rộng. 71 ca kiểm thử liên quan đạt. Kiểm tra kiểu đạt. Lint 0 lỗi, 8 cảnh báo cũ.
Risk — Chỉnh hiển thị trên giao diện.
Decision — Giữ nhãn KPI và nút gán cùng dòng với trạng thái khi đủ chỗ.
Next — Phần chỉnh giao diện này đi cùng thay đổi cng-324k trong lần lưu cục bộ.

Done — cng-qvmc. Liên thông ba tab theo hồ sơ vai trò. Đại lý HQ xem được khách theo ngày và chặn đổi hoặc xóa MST còn khách. Phiếu mới lưu doanh nghiệp được phục vụ cùng bên thuê.
Verify — Chrome 4180, PostgreSQL, luồng phiếu, báo cáo và Excel đã kiểm tra. Kỳ 14–20/12/2026 sau dọn mẫu có 531 tờ và 1.178 điểm. Bộ kiểm thử đạt 8.664 ca. Chi tiết trong .kiro/specs/mst-commercial-roles/progress.md.
Risk — Phiếu lịch sử chưa có doanh nghiệp được phục vụ để lọc. Hồ sơ chưa được khai báo vai trò vẫn hiện Chưa phân loại.
Decision — Giữ cách gán nhập/xuất, liên kết KPI và điểm cũ. Thông tin doanh nghiệp được phục vụ trên phiếu mới là tùy chọn.
Next — Lan kiểm tra ở 4180. Phần triển khai Docker chờ yêu cầu riêng.

Done — Thêm sửa vai trò MST và lịch sử theo ngày trong hồ sơ Gán MST, Khách dịch vụ. Phiếu điểm tra bên thuê theo MST và ngày làm.
Verify — PostgreSQL và Chrome trên 4180 đã kiểm tra lưu, đọc lại, quyền, gợi ý, giai đoạn nhập xuất và nội dung các bảng. Kỳ 14–20/12/2026 khớp 531 tờ, 1.178 điểm. Bộ kiểm thử an toàn đạt 785 tệp, 8.641 ca đạt. Chi tiết trong .kiro/specs/mst-commercial-roles/progress.md.
Risk — Danh mục đại lý HQ vẫn dùng quy trình cũ. Nếu đổi hoặc xóa MST đại lý đang tham chiếu, cần cập nhật quan hệ của khách. CLI Beads đang trỏ đến WSL Ubuntu-2204 chưa có trên máy.
Decision — Hồi tố dữ liệu cũ cần yêu cầu riêng. Hồ sơ cũ chờ phân loại, quyền sửa theo quyền MST hoặc quản lý tài khoản hiện có. Phiếu chỉ lấy gợi ý khi người lập xác nhận.
Next — Lan xem trực tiếp trên 4180. Mã cục bộ chờ yêu cầu riêng để commit hoặc triển khai.

Done — cng-ssp6, cng-4lyl và cng-c9u9 đã nghiệm thu và nạp vào môi trường thử 4180.
Verify — Giao diện thật, PostgreSQL thử và luồng đồng bộ ECUS mô phỏng đạt. Toàn bộ 8.620 ca, kiểm tra riêng cuối 28 ca, build và kiểm tra kiểu đạt. Kỳ 14–20/12 vẫn 531 tờ và 1.178 điểm. Chi tiết trong .kiro/specs/service-and-operator-review/progress.md.
Risk — Khách dịch vụ cần PostgreSQL. Đại lý chưa vào danh mục phải bổ sung trước khi gắn. Nghiệm thu đồng bộ dùng nguồn mô phỏng.
Decision — 1B, 2C, 3A. Mặc định Chỉ gợi ý. Tự xử lý chỉ xét tờ mới kể từ khi bật và ngày khai từ 01/12/2026. Giữ chế độ của MST đang chia.
Next — Bản thử tại http://127.0.0.1:4180/. Mã nằm cục bộ, chờ yêu cầu riêng khi commit hoặc triển khai.

Done: Nghiệm thu cuối cng-1zqu, cng-nrac và cng-mfip sau khi Lan xác nhận mẫu mới qua Gmail.
Verify: Kho thử xác nhận Gmail mặc định và lượt thủ công ghi đúng người nhận, tệp tuần W51. Phát lại bằng bộ gửi thư giả kiểm tra tài khoản SMTP công ty, xác nhận người nhận, nhật ký và chống gửi trùng. Kỳ 14–20/12/2026 khớp 531 tờ khai, 1.178 điểm KPI. Bộ kiểm thử toàn dự án đạt 772 tệp, 8.491 ca và 2 ca bỏ qua theo cấu hình.
Risk: Kết nối Gmail thật đã được Lan xác nhận. Nghiệm thu tài khoản công ty dùng bộ gửi giả.
Decision: Lan yêu cầu commit tất cả thay đổi trong dự án vào nhánh hiện tại và giữ ở máy cục bộ.
Next: Bản thử 4180 tiếp tục phục vụ lịch đã tạo.

Done: cng-mfip · Mẫu email và Excel có tổng quan, so sánh kỳ trước, bảng Nhân viên, Tổ đội, Theo ngày. Tên kỳ lấy từ ngày dữ liệu. Nhật ký ghi rõ kỳ chạy lịch.
Verify: 40 ca liên quan đạt. Kiểm tra kiểu hai phía và build đạt. Nghiệm thu bằng bộ gửi giả, so tệp đã nhận với số thử của API và mẫu mới. Cùng kỳ 14–20/12/2026 khớp 531 tờ khai, 1.178 điểm KPI và các bảng chi tiết. API thử 4180 trả lời sau khi nạp bản mới.
Risk: Mẫu được xem trên Excel xuất lại và trình duyệt. Kiểm tra nhận thư thật bằng lịch đã lưu chờ Lan bấm gửi thử.
Decision: Email chỉ hiện các số tổng hợp. Chi tiết nhân viên, tổ đội và theo ngày nằm trong Excel. Mã kỳ chạy dùng cho chống gửi trùng.
Next: Lan xem mẫu tuần 51 hoặc mở Lịch gửi báo cáo trên 4180 và gửi thử lại.

Done: cng-nrac · Thêm gửi thử trong hộp sửa lịch và bước xem trước từ danh sách. Sửa lỗi lưu lịch làm mất thông tin tài khoản gửi trên màn hình.
Verify: 59 ca liên quan đạt. Nghiệm thu trình duyệt và PostgreSQL cách ly với bộ gửi thư giả, xác nhận đúng địa chỉ gửi và nhận, tệp Excel mở được, có nhật ký và đóng hộp không gửi thêm. Kho mẫu đã dọn. API thử 5001 và giao diện 4180 đã nạp bản mới.
Risk: Lượt gửi bằng Gmail thật chờ Lan thao tác. Môi trường thử đang tắt bộ gửi thư theo lịch.
Decision: Gửi thử dùng lịch đã lưu, lấy số liệu kỳ trước theo chu kỳ và gắn nhãn gửi thử trên thư và nhật ký.
Next: Lan đặt Gmail làm mặc định rồi thử từ hộp sửa lịch tại 127.0.0.1:4180.

Done: cng-1zqu · Cursor triển khai mục Tài khoản gửi email trong Quản trị. Codex đã nghiệm thu thêm Gmail, xác thực SMTP công ty, chọn mặc định và dùng đúng tài khoản khi gửi thử trên kho PostgreSQL cách ly.
Verify: Mặc định còn đúng sau khi khởi động lại API, máy chủ SMTP giả nhận thư từ đúng từng hồ sơ, chế độ sáng và tối không tràn trang ở 1440, 1024, 768 và 390 px. Kho thử tạm đã dọn. Bộ kiểm thử đầy đủ đạt 772 tệp và 8.486 ca, bỏ qua 2 ca theo cấu hình. Build, kiểm tra kiểu hai phía và lint đều đạt.
Risk: Nghiệm thu bằng dữ liệu mẫu và SMTP giả. Kết nối các tài khoản thực chờ Lan nhập cấu hình trong Quản trị.
Decision: Quyền quản lý tài khoản điều khiển cấu hình gửi. Nút kiểm tra chỉ xác thực SMTP. Nếu đổi đích SMTP thì nhập lại mật khẩu. Lịch tự gửi vẫn tắt trên môi trường thử.
Next: Lan có thể mở mục mới trong Quản trị tại 127.0.0.1:4180. Kiểm tra kết nối thật trong giao diện sau khi lưu tài khoản gửi.

Done: Nghiệm thu trực tiếp đợt rà soát 25–26/12 trên hai bản sao PostgreSQL của kho thử. Rà soát từng tờ và hàng loạt, ECUS thủ công, Đồng bộ ngay, lịch tự chạy và nhập bù đều khớp dữ liệu lưu. Kiểm tra cả tải lại báo cáo, tổ đội, MST, phiếu hủy, sao lưu, khôi phục, hoàn tác và gửi báo cáo.
Verify: Báo cáo API 14/14, Tổ đội 29/29, MST 36/36 và phiếu hủy 10/10. Trình duyệt xác nhận rà soát qua tải lại trang và Báo cáo Tải lại chỉ gọi dữ liệu cần thiết. Cập nhật cơ sở dữ liệu cho nhật ký gửi đã chạy trên bản sao. Hai bản sao đã dọn, kho gốc giữ 36.970 tờ. Bộ kiểm thử cuối đạt 768 tệp, 8.462 ca đạt, 2 ca bỏ qua và 0 lỗi. Build, kiểm tra kiểu giao diện và xác thực Docker Compose với cấu hình mẫu đều đạt.
Risk: Nguồn ECUS dùng dữ liệu giả và thư đi qua SMTP cục bộ. Kết nối ECUS và SMTP nội bộ thực tế chờ kiểm tra trước triển khai. Lượt dọn mẫu Tổ đội trỏ kho thử gốc có 0 bản ghi khớp trên 10 bảng khi đối chiếu với bản sao trước đó.
Decision: Dùng bản sao riêng cho các kịch bản có ghi dữ liệu. Giữ lịch gửi mặc định tắt. Lan yêu cầu commit cục bộ khi nghiệm thu đạt.
Next: Kiểm tra kết nối ECUS và SMTP nội bộ trước khi lên lịch triển khai. Xem bảng nghiệm thu trong docs/review-kpi-2026-12-25.md.

Done: Cursor và Codex đã xử lý đủ 26 mục còn lại của đợt rà soát ngày 25/12. Xem bảng nghiệm thu trong docs/review-kpi-2026-12-25.md.
Verify: Bộ kiểm thử cuối đạt 768 tệp, 8.462 ca đạt, 2 ca bỏ qua và 0 lỗi. Build ba bước đạt. Lint 0 lỗi và 8 cảnh báo cũ. Kiểm tra PostgreSQL thử xác nhận kho kpi_cutover và cổng vào 25433.
Risk: Chưa thử thư SMTP thật, trình duyệt thật và diễn tập khôi phục hoặc tạo lại container trên kho cách ly. Có migration 034 cho lịch gửi, chưa chạy trên môi trường vận hành.
Decision: Lịch gửi mặc định tắt. Đổi tên tổ bị chặn nếu không xác định được đúng tổ trong lịch sử. Thay đổi mã cục bộ, hai tệp Docker đã stage từ trước được giữ nguyên.
Next: Kiểm tra vận hành trên môi trường cách ly trước khi bật lịch gửi hoặc triển khai. Danh sách các phiếu cũ giữ ở docs/open-backlog.md.

Done: Cursor đã sửa ba vấn đề P1 của Báo cáo KPI. cng-utkz đã đóng sau khi đo lại và đối chiếu KPI, dữ liệu chi tiết, dữ liệu dùng để xuất.
Verify: 109 ca hiệu năng và đối chiếu điểm đạt. Báo cáo tháng và năm giảm 42% và 76% dung lượng nén. Kỳ rỗng giảm trung vị 412 xuống 26 ms. Kho thử 36.970 tờ chỉ đọc. Sau đợt sửa tiếp, chạy lại toàn bộ máy chủ đạt 3.166 ca, 2 bỏ qua theo cấu hình. 71 ca giao diện liên quan đạt.
Risk: Lần tính mới báo cáo có dữ liệu vẫn đọc cả khoảng để tính xu hướng và so sánh. Chưa đo trình duyệt qua mạng văn phòng. Xem docs/report-performance-2026-12-25.md.
Decision: Giữ đường đọc dự phòng với kho cũ và lỗi SQL. Dùng CodeGraph mới và mã hiện tại theo chỉ định của Lan.
Next: Đợt Cursor tiếp theo đã xử lý K01–K02, N02–N03. K04 đã sửa bước xem trước. Còn 26 mục của danh sách cũ, gồm phần kiểm tra phiên bản tại bước xác nhận của K04. Xem docs/open-backlog.md.

Done: cng-utkz ngày 25/12/2026 · Cursor Composer 2.5 phân tích tải báo cáo. Codex đối chiếu mã và đo bằng dịch vụ báo cáo trên kho thử. Xem docs/report-performance-2026-12-25.md.
Verify: Kho thử 36.970 tờ chỉ đọc. Tháng 11/2026 có 2.534 tờ, đọc 35.415 tờ trong 4,57 giây tính cả xử lý báo cáo. 5 yêu cầu cùng kỳ dùng 1 lượt đọc tờ. Mẫu giả 2.500 và 3.000 tờ xác nhận có chi tiết lồng không dùng trên giao diện.
Risk: Tải lại gọi toàn bộ tờ khai. Kỳ rỗng cũng có thể đọc toàn bộ. Chưa đo từ máy thật. Hết hạn mức xét duyệt cho lần đo bổ sung kích thước trường lồng trên kho thử.
Decision: Chỉ đánh giá, chưa sửa chương trình hoặc triển khai. Lan cho phép Cursor đọc mã liên quan riêng lần đánh giá hiệu năng này. 30 phát hiện đợt trước còn mở.
Next: Giữ cng-utkz mở để theo dõi tối ưu, ưu tiên Tải lại và bỏ chi tiết lồng trong bản tổng hợp. Kiểm tra đúng số liệu và tệp xuất trước khi triển khai.

Done: Tờ khai 25/12/2026 · cng-tyap và cng-5mny đã đóng, cng-55ng đã xử lý N01. Sửa rà soát từng tờ và hàng loạt, quyền, lựa chọn theo bộ lọc, ECUS bỏ qua tờ đã xóa, khôi phục có xác nhận và nhập bù khi lỗi.
Verify: 180 ca máy chủ và 178 ca giao diện trọng tâm đạt. Tổng hợp test:safe:all và lần chạy lại test:safe:server sau khi sửa mẫu mã hải quan đạt 8.321 ca, 2 ca bỏ qua theo cấu hình. Kiểm tra kiểu cả hai phía và build máy chủ đạt, lint 0 lỗi và 8 cảnh báo có sẵn. Thử mã máy chủ trên bảng PostgreSQL tạm, hoàn tác, bảng chính giữ 36.970 dòng.
Risk: Tờ xóa vĩnh viễn cần nhật ký còn đủ thông tin nhận diện. Chưa thử ECUS thật và trình duyệt. declarationsImportService.ts đã trên 800 dòng từ trước, đề xuất tách riêng phần ánh xạ khi bảo trì tiếp.
Decision: Lịch tự động và Đồng bộ ngay bỏ qua cả hai loại xóa. Nhập ECUS qua bước xác nhận chỉ khôi phục hoặc nhập lại khi tích chọn. Tờ đã rà soát giữ dữ liệu, chỉ bổ sung chỗ trống theo quy tắc cũ. Excel giữ mặc định. Chưa commit, push hay triển khai.
Next: Xem docs/review-kpi-2026-12-25.md và docs/open-backlog.md. Còn 30 phát hiện trong báo cáo, gồm N02–N03 về đại lý và tổ theo ngày. Đối chiếu lại với nguồn ECUS thử trước khi triển khai.

Done: cng-osy1 ngày 25/12/2026 · Rà soát 7 trang KPI, lập báo cáo docs/review-kpi-2026-12-25.md và bảng kiểm kê 977 tệp. Sửa G01–G03 về nhãn ngày, tổng quyền, bộ lọc và bàn phím trong Quản trị.
Verify: 6 ca lỗi trước sửa, 81/81 ca trọng tâm đạt sau sửa. Lần cuối pnpm test:safe:all đạt 752 tệp, 8.293 ca đạt, 0 lỗi, 2 bỏ qua theo cấu hình. Kiểm tra kiểu hai phía đạt, lint 0 lỗi và 8 cảnh báo.
Risk: 32 phát hiện còn mở, 20 P1 và 12 P2, theo dõi tại docs/open-backlog.md. Chỉ đọc PostgreSQL thử cổng 25433. Chưa chạy Playwright, ECUS thật, gửi thư hay khôi phục.
Decision: Chưa thay nghiệp vụ hay dữ liệu. Chưa commit, push hay triển khai. Giữ nguyên hai tệp Docker đã stage từ trước.
Next: Ưu tiên cng-a3vu, cng-val2, cng-cuex, cng-55ng, cng-ypmk, cng-6wt5. Nếu có kỳ đã khóa bị lệch, trình Lan danh sách chênh trước khi điều chỉnh.

Done: chuẩn hoá ô chọn ngày `dd/mm/yyyy` toàn hệ thống (2026-12-21, Lan duyệt Phương án 1) — thay toàn bộ 16 màn hình/hộp thoại đang dùng `<input type="date">` mặc định của trình duyệt (bị hiện `mm/dd/yyyy` trên Windows/Chrome tiếng Anh Mỹ) sang thành phần dùng chung `DateInput` (`src/components/ui/date-input.tsx` + `src/components/ui/date-input.utils.ts`). Luôn hiển thị `dd/mm/yyyy`, cho gõ hoặc dán (`dd/mm/yyyy`, `dd-mm-yyyy`, `ddmmyyyy`, `YYYY-MM-DD`), kèm bảng lịch Popover tiếng Việt (T2→CN, chọn tháng/năm, nút Hôm nay/Xóa, tôn trọng min/max, giữ nguyên giá trị ISO gửi server). Phạm vi: Báo cáo KPI, Tờ khai (lọc kỳ + nhập ECUS), Gán MST & Đại lý (5 hộp thoại), Tổ đội (4 hộp thoại), Quy tắc KPI (2 hộp thoại), Quản trị (Nhật ký + 2 hộp thoại máy ECUS).
Verify: test mới `tests/dateInput.test.jsx` 13/13; 11 file test trọng tâm 101/101; quét `vitest --changed` 47 file (cập nhật 6 kỳ vọng hiển thị `YYYY-MM-DD` → `dd/mm/yyyy` ở `mstOperatorSection`, `ruleImpactDialogDate`, `teamRosterMoveDialog`, `teamRosterLeaveReturn`, `importWizard.flow`, `mstHandoverLink`) toàn bộ xanh; `typecheck:frontend` exit 0; `eslint` 0 lỗi; grep gate `kpi-ui-craft` sạch.
Risk: thấp — chỉ đổi lớp giao diện ô nhập ngày phía trình duyệt; giá trị ISO `YYYY-MM-DD` truyền trong state/URL/API giữ nguyên 100%, không đổi logic tính KPI hay CSDL. Ô chọn tháng ở Điểm cộng trừ (`type="month"`) và ô chọn giờ (`type="time"`) ở 2 lịch giữ nguyên như phạm vi đã báo.
Decision: Lan chọn Phương án 1 (tự xây `DateInput` dùng Radix Popover + token `--ds-*`, không thêm thư viện ngoài); khi cập nhật Docker chỉ build lại `kpi-app` (web tĩnh) để không đụng `kpi-api`, `kpi-prod-db` hay thay đổi `devin-proxy` đang stage sẵn.
Next: commit, push `origin/feat/system-redesign-2026`, rebuild `kpi-app` và kiểm tra trực tiếp `http://127.0.0.1:5000/` bằng Playwright locale `en-US` (sáng/tối, 1440/390).

Done: cng-k93g ai-assistant (2026-12-21) — Trợ lý AI dạng pop-up. Máy chủ `server-v4/src/modules/ai-assistant/`: cổng AI kiểu OpenAI nhiều kết nối tự chuyển (aiGateway), 10 công cụ (aiTools: tổng quan, nhân viên, doanh nghiệp, hải quan, điểm cộng trừ, tìm hội thoại, xem cách làm, đề nghị ghi nhớ/lưu cách làm/gán MST), dịch vụ (aiService: hỏi đáp có giới hạn ngày/tháng, tự học chờ duyệt hoặc tự duyệt, làm hộ gán MST có xác nhận, bản tin sáng + bộ hẹn giờ, quản trị kết nối/khoá mã hoá bằng secretBox), kho bộ nhớ + PostgreSQL, route `/api/v4/ai`, migration 033 (8 bảng ai_*), quyền mới `aiUse` (chỉ admin có sẵn). Giao diện: nút "Trợ lý" trên thanh đầu trang + pop-up (`src/components/ai-assistant/`), Quản trị → Trợ lý AI (`src/components/admin/assistant/`), ô quyền "Dùng trợ lý AI" trong Tài khoản. Mẫu kết nối: Gemini, OpenAI, OpenRouter, DeepSeek, GLM, Kimi, Qwen, MiniMax, 9router, tự nhập. docker-compose thêm host.docker.internal.
Verify: test mới: aiGateway 6, aiService 13, aiRoutes 2, postgresAiStore 3, assistantModel 6, assistantWidget 7, adminAssistantView 5, accountRoles 12; sửa kỳ vọng adminAccess/adminModule/appShellNavigation/migrationFiles (thêm view assistant, migration 033). Máy thử với AI giả (`.cutover/fake-llm.mjs`): `.cutover/accept-ai-assistant-api.mjs` 21/21 (số trong câu trả lời khớp báo cáo, tự chuyển kết nối, khoá mã hoá trong kho, hỏi không làm mất cache báo cáo 140 ms, dọn sạch). Ảnh thật 1440/390 sáng/tối 0 lỗi, không tràn. lint 0 lỗi; typecheck 2 phía sạch.
Risk: trung bình — tính năng mới, CHƯA thử với nhà cung cấp AI thật (chưa có khoá). Dữ liệu (tên DN, MST, tên NV, số tờ) sẽ gửi tới nhà cung cấp AI mà Lan chọn. Không đổi cách tính KPI; bảng ai_* không làm mất cache báo cáo.
Decision: Lan chốt L1 chỉ admin + phân quyền, L2 làm một đợt, L3 khoá chính thức chính + 9router dự phòng + hãng Trung Quốc, L4 chờ duyệt + có chế độ tự duyệt, L5 vị trí tự chọn (thanh đầu trang). Tự quyết: chuẩn OpenAI duy nhất không thêm thư viện; trả lời một lần không truyền từng chữ; làm hộ mới có 1 việc (gán MST cho DN chưa có dòng gán); bản tin nằm trong pop-up.
Next: Lan yêu cầu — đã commit 85077bb, push origin/feat/system-redesign-2026, cập nhật bản chính thức 21/12 (sao lưu `E:\GPT\kpi_prod_backups\kpi-20261221-predeploy-k93g.dump` 36 bảng; build 2 image; áp migration 033 → schema 33, 8 bảng ai_* thuộc tài khoản ứng dụng; up -d). Kiểm sau cập nhật (chế độ khách, chỉ đọc): health 200, /ai/status 200, chat chưa đăng nhập 401, khách không thấy nút Trợ lý, 4 trang ở 1440/390 không tràn, 0 lỗi console, 0 API lỗi, nhật ký API sạch, tệp khoá mã hoá đọc được trong container. CHƯA mở trang Quản trị → Trợ lý AI bằng tài khoản admin trên bản chính thức và CHƯA thử AI thật. Còn lại: Lan lấy khoá API, dán vào Quản trị → Trợ lý AI, dùng thử rồi báo; đóng bead cng-k93g khi Lan duyệt.

Done: cng-zmtz company-view-redo (2026-12-21) — tab "Theo doanh nghiệp" của Báo cáo KPI làm lại theo hướng B (dải 4 số: số DN so với cùng kỳ, mới/quay lại, kỳ trước có mà kỳ này chưa có, độ tập trung; Nhận định trong kỳ; danh sách lọc nhanh Tất cả/Tăng/Giảm/Mới-quay lại/Kỳ này chưa có tờ/Chưa gán + chi tiết DN: so với cùng kỳ, điểm/tờ, nhập/xuất, theo ngày, 12 tháng, nhân viên, luồng, loại hình, chi cục). Kỳ so sánh mới `comparisonWindow` (cùng số ngày khi kỳ chưa hết) dùng chung cho tab Theo hải quan (nhãn "So với cùng kỳ (01/11–21/11)"). Máy chủ: companyInsights thêm prevSame/prevFull/lastBefore/status/channels/agency/monthly/types/offices/imports/exports/days + previousOnly; summary.comparison; cache thêm ngày. Sửa lỗi: nút Xuất Excel của tab gọi loại báo cáo máy chủ không có; "Chưa gán nhân viên" luôn 0. Xuất Excel thêm cột cùng kỳ, chênh lệch, điểm/tờ, trạng thái, đại lý + dòng "Kỳ này chưa có tờ". Gỡ hàm cũ không còn dùng (buildCompanyRows/filterCompanyRows/buildCompanyStrip, exportCompanySummary, trạng thái trang của tab).
Verify: test mới/đổi: reportComparisonWindow 9, companyInsightsComparison 6, companyOverviewModel 6, reportCompaniesView 8, reportComparisonLabel 4, reportOfficeStats 18, reportingClient 28, reportViewerExportModel 18, reportHqView 17, reportingReadModelCache 11, reportingService, golden 9 (hash mới, đã so cấu trúc mã HEAD vs mới: chỉ thêm khoá). test:safe:all: frontend 445/445, rest 47/47, server 252/252 (sau khi cập nhật runtimeRoutes cho trường mới) = 744 file. Máy thử: số liệu API khớp SQL độc lập 0/171 lệch, 61 DN kỳ này chưa có tờ khớp, chi cục cùng kỳ 1.658 = SQL; ảnh 1440/390 sáng/tối 0 lỗi, không tràn; Xuất Excel tải được file. lint 0 lỗi; typecheck 2 phía sạch.
Risk: thấp-trung bình — cách tính KPI không đổi; tab Theo hải quan đổi kỳ so sánh (kỳ đã hết: cả kỳ trước theo lịch, vd 01–31/10 thay vì 02–31/10).
Decision: Lan chọn B, so cùng số ngày (áp cả tab Theo hải quan), giữ Xuất Excel + cột mới. Tự quyết: số liệu lịch sử tính ở companyInsights (máy chủ), số trong kỳ ở trình duyệt; xuất Excel ngay trên trình duyệt.
Next: Lan yêu cầu — đã commit 051f242, push origin/feat/system-redesign-2026, cập nhật bản chính thức 21/12 (sao lưu `E:\GPT\kpi_prod_backups\kpi-20261221-predeploy-zmtz.dump` 36 bảng; build 2 image; không có migration mới; up -d). Kiểm sau cập nhật: health 200, comparison 01–21/11 cùng số ngày, 171 DN đủ số cùng kỳ, 58 DN kỳ này chưa có tờ, ảnh 1440/390 tab Doanh nghiệp + Hải quan 0 lỗi, không tràn, nhật ký API 0 lỗi. Còn lại: Lan dùng thử thật rồi báo; đóng bead cng-zmtz khi Lan duyệt.

Done: cng-n46q agency-machine-triage (2026-12-21) — tab "Đại lý HQ" kiểu B (dải số, Cần chú ý: bổ sung nhanh đại lý thiếu + gán theo tờ khai, danh sách đại lý trái, chi tiết phải: doanh nghiệp + người phụ trách + tờ 90 ngày, nhận định, máy của đại lý, thêm/chuyển/gỡ doanh nghiệp). Tab "Máy tính" kiểu A: khối Phân loại máy (nối người phụ trách cho máy nhân viên, nhóm máy đại lý/doanh nghiệp xác nhận cả nhóm kèm ghi chú, máy cần xem có nút gán/máy ngoài/máy chung, công tắc tự phân loại máy mới khi đồng bộ). Sửa lỗi: tên công ty chữ hoa trộn (nhập + migration 032), công cụ chuyển v3 không tạo danh mục đại lý (F1), gợi ý tên máy thắng bằng chứng XML (F6), câu đọc WITH làm xoá cache báo cáo (T8), tràn ngang 390px do sr-only trong khung cuộn. Bỏ AgencyTable.jsx + nút "Đánh dấu N máy gợi ý" (thay bằng nút theo nhóm).
Verify: test mới/đổi: companyNameCase 10, declarationsImportCompanyCase 3, agencyOverview 4, machineTriage 11, ecusMachineTriageRoutes 6, postgresAgencyCatalogRoute 13, triageReadsDoNotBumpVersion 2, agencyOverviewModel 5, machineTriageModel 5, hqAgencyCatalogTab 22, machinesTab 19, hqAgencyCatalogApi xanh; migrationFiles cập nhật cho 032. test:safe:all: frontend 441/441, rest 47/47, server 252/252 (sau khi cập nhật migrationFiles; log .tmp/test-runs/20261221-103810-all) = 740 file, 8.215 test. lint 0 lỗi; typecheck 2 phía sạch. Máy thử: migration 032 (479 tên, còn 0 lỗi), `.cutover/accept-agency-machine-triage-api.mjs` 14/14 (dữ liệu thử trả lại y nguyên), ảnh 1440/390 sáng/tối 0 lỗi console, 0 API hỏng, không tràn. Bản chính thức CHỈ ĐỌC: 34 đại lý, 121 máy (23 đại lý/77 doanh nghiệp/1 tên/2 xem/18 trống), 16 khoảng trống (14 nối được).
Risk: trung bình-thấp — đường ghi dùng lại route có sẵn (gán đại lý, PUT máy); mới chỉ có seed-in-use, triage-settings, mark-external items. Quy tắc tự phân loại mặc định BẬT, chỉ đụng máy MỚI có bằng chứng 100% XML.
Decision: tự quyết — ngưỡng nối: cùng người ≥60%, người khác ≥80% (MRTUAN 72% trên máy thử minh hoạ rủi ro); câu đọc không dùng WITH; giao diện chỉ sửa giai đoạn người phụ trách sớm nhất; xoá file/nút cũ không còn ai dùng.
Next: Lan đồng ý — đã commit cục bộ 9ed565f và cập nhật bản chính thức (21/12 ~11h): sao lưu pg_dump `E:\GPT\kpi_prod_backups\kpi-20261221-predeploy-n46q.dump` (36 bảng, đọc lại được), build 2 image, migration 032 (32/32, 48 đối tượng giao lại cho tài khoản ứng dụng), up -d. Sau cập nhật: tờ khai 45.124 / phân công 617 / máy 212 / người phụ trách 17 không đổi; tên công ty lỗi chữ hoa 438 → 0; overview 34 đại lý, triage 121 máy, 16 khoảng trống (14 nối được); ảnh 1440/390 0 lỗi, không tràn. Còn lại: Lan đăng nhập bấm "Bổ sung nhanh cả 31", "Gán theo tờ khai" (2 DN), "Nối cả 14 máy rõ ràng", xác nhận các nhóm máy ngoài; xem MRLINH/THUYHA. KHÔNG PUSH.

Done: cng-uav4 deploy v4 lên Docker máy này + chuyển dữ liệu v3 (2026-12-21, Lan giao tự làm khi đi ngủ). Stack `kpi-prod` (docker-compose.yml mới, thay bản v3 cũ): kpi-prod-db PostgreSQL 16 (ổ kpi_prod_pg_data, 127.0.0.1:25434), kpi-api (máy chủ v4), kpi-app (nginx, cổng 5000 cho LAN, nối proxy_net). Dockerfile nhiều tầng (api/web). Bí mật .env.prod.local + .prod/secrets (gitignored, scripts/prod/init-secrets.mjs). Migration + giao bảng cho tài khoản ứng dụng: scripts/prod/run-schema-migrations.mjs. Chuyển dữ liệu: scripts/migrate-v3/{mapping,run,copy-ecus-machines,apply-ecus-password}.mjs. Sổ tay: deploy/README-docker.md. Sao lưu tự động 03:00 → E:\GPT\kpi_prod_backups. Xoá public/users.json (mật khẩu mẫu bị phục vụ công khai) + test chặn.
Verify: chạy thử rồi --apply: 42.196 tờ khai (42.139 còn hiệu lực, 8.123 đã rà soát, 57 đã xoá, 302 sự kiện sửa tay), 599 phân công MST (+500 sự kiện), 223 phiếu, 23 tài khoản (giữ mật khẩu bcrypt), 4 tổ/19 người, 172 MST–đại lý; đối soát 5/5 khớp. So bằng CHÍNH mã báo cáo v3: 23 tháng số tờ khai khớp 100% (42.139); KPI 98.119 → 98.138,4 (lệch 0,02%: −18,7 nhóm Quản lý tính 0 điểm theo thiết kế v4, +38,1 do v4 tính giấy phép theo mã). Mã tờ khai trùng với bản ghi ECUS trên máy thử cho 33.975 tờ (đồng bộ ECUS sau này cập nhật đúng dòng, không nhân đôi). ECUS từ trong Docker chạy; đã đồng bộ 01–21/12: 1.462 tờ mới. Nghiệm thu API 10/10, đi 7 trang giao diện 0 lỗi, sao lưu tay 1,9 MB khôi phục được, truy cập http://192.168.1.114:5000 được. vitest tests/scripts/migrateV3Mapping 12/12 + publicAssetsNoSecrets 1/1; eslint 0 lỗi.
Risk: trung bình — dữ liệu thật đã ở bản mới; v3 vẫn nguyên (chỉ đọc bản sao). Nếu ai còn dùng v3 sau 21/12 thì phải làm lại bước chuyển (sổ tay mục "Dựng lại"). Build image tốn RAM: một lần làm Docker tự khởi động lại (mọi container tự lên lại, máy thử vẫn ổn) — đã hạ heap build còn 3 GB.
Decision: tự quyết khi Lan ngủ — Tổ đội lấy theo danh sách thật trên máy thử (bỏ 5 người giả), tên tắt v3 đổi sang họ tên + giữ làm tên gọi khác, Hà My thêm như người đã nghỉ 01/06/2026, Hằng ở Tổ 2 suốt (máy thử ghi Tổ 1 tới 07/12 là lệch v3), quy tắc KPI dùng bộ v3 (bộ trên máy thử là thang điểm khác, nghi dữ liệu thử), cài đặt điểm cộng trừ v3, kết nối ECUS dạng v4 từ máy thử + mật khẩu từ v3, máy ECUS→nhân viên từ máy thử, cổng 5000, khách xem báo cáo không cần đăng nhập. Tài khoản kiểm tra tạm devin-verify-tmp đã xoá (còn tên trong lịch sử nhập ECUS và sao lưu tay).
Next: Lan kiểm http://192.168.1.114:5000 bằng tài khoản v3; cho người dùng chuyển sang; tắt v3. Việc nghiệp vụ: 20 MST v3 còn gán "Hà My" (2 tờ tháng 12), 14 tờ tháng 12 chưa có người (12 MST mới), 1.251 tờ "máy chờ quy đổi", tường lửa nếu máy khác không vào được. KHÔNG PUSH.

Done: cng-xke4 adjustments-tab-redo (2026-12-21) — tab "Điểm cộng trừ" của Báo cáo KPI làm lại theo ý tưởng B Lan chọn: dải 4 số (điểm cộng, điểm trừ, điểm ròng + % KPI, chờ duyệt + từ chối + "Duyệt phiếu"), "Nhận định trong kỳ" (loại phiếu nhiều điểm cộng nhất, lỗi nhân viên + mức chung lỗi/100 tờ, người tỉ lệ lỗi cao nhất ≥20 tờ kèm "Xem nhân viên", số người đổi hạng nhờ phiếu, doanh nghiệp gây sửa/huỷ nhiều nhất kèm "Xem tờ khai", phiếu chờ lâu nhất), danh sách nhân viên trái (điểm ròng, đổi hạng, thanh ròng hai phía) + chi tiết phải (điểm ròng, lỗi/100 tờ, hạng, phiếu, biểu đồ điểm theo ngày ghi phiếu, theo loại phiếu, 8 phiếu gần nhất, "Xem phiếu điểm"). Bỏ 5 khối cũ + bảng phiếu dài + URL q/status/team/sort/errBy. Sửa lỗi cũ: bảng phiếu hiện cả phiếu ngoài kỳ. Kèm: test nhanh hơn (dca0f50) và hq-view-upgrade (21380e3).
Verify: vitest adjustmentsOverview 12/12, reportAdjustmentsView 10/10, reportViewer(.views) xanh; typecheck:frontend exit 0; eslint file chạm 0 lỗi; ảnh thật kỳ 11/2026 sáng/tối 1440 + 390 không tràn, 0 lỗi console, bấm người đổi chi tiết đúng; test:safe:all PASS 730/730 file, 8128 test, 0 fail, 2 skip (log .tmp/full-adj.tmp.log đã xoá sau khi ghi).
Risk: thấp — chỉ giao diện + hàm thuần phía trình duyệt, máy chủ không đổi. Link cũ có q/status/team/sort của tab bị bỏ qua (vô hại).
Decision: tự quyết khi Lan ngủ — "Mình chọn B" = hướng B của tab; bỏ bảng phiếu dài (đề xuất của em, có "phiếu gần nhất" + link trang đầy đủ); giữ nguyên hook commit vì Lan chưa trả lời; ngày biểu đồ = ngày ghi phiếu.
Next: deploy Docker + chuyển dữ liệu v3 (bead mới). KHÔNG PUSH.

Done: cng-5ajv hq-view-upgrade (2026-12-20) — tab "Theo hải quan" của Báo cáo KPI làm lại theo ý tưởng B Lan chọn: dải 4 số (tờ khai, so với kỳ trước có ghi cửa sổ, 3 chi cục lớn nhất, chưa gán nhân viên), khung "Nhận định trong kỳ" (tăng/giảm mạnh, phụ thuộc 1 người ≥80%, chi cục chưa ai được gán / nhiều tờ chưa gán kèm liên kết Tờ khai lọc flags=noStaff, chi cục kỳ trước có mà kỳ này không), danh sách chi cục trái + chi tiết phải (tờ khai + so kỳ trước, nhập/xuất, điểm KPI, nhân viên, doanh nghiệp, biểu đồ theo ngày/tháng, loại hình có tên, nhân viên bấm mở chi tiết, doanh nghiệp nhiều tờ nhất). Máy chủ gom thêm dữ liệu chi cục trong cùng vòng duyệt tờ khai.
Verify: test đỏ trước rồi xanh (reportOfficeStats 17/17, reportingClient 27/27, hqOverviewModel 8/8, reportHqView 16/16, reportViewer.views 44/44); golden 8 hash cập nhật sau khi chứng minh bỏ khoá mới thì 9/9 khớp cũ; lint 0 lỗi; typecheck 2 phía exit 0; build + restart API; ảnh thật 4180 tháng sáng/tối, 12 tháng, 390px: 0 lỗi, không tràn. test:safe:all 729/730 (file lỗi duy nhất runtimeRoutes.test.js là kỳ vọng read model chưa có 2 khoá mới — cập nhật, chạy lại 24/24) rồi test:safe:server 247/247 PASS; frontend 438/438, rest 45/45 (log .tmp/test-runs/20261220-225752-all).
Risk: thấp — chỉ thêm trường; phần chi cục trong payload 23 KB (tháng) / 47 KB (năm). Lưu ý nghiệp vụ: "kỳ trước" là khoảng liền trước cùng số ngày (như ô So với kỳ trước sẵn có) — xem "Tháng này" giữa tháng sẽ so tháng đang dở với cả tháng trước, nên số giảm trông lớn; cần Lan quyết nếu muốn đổi cho toàn báo cáo.
Decision: Lan chọn B (20/12); 5 loại nhận định + ngưỡng 80% giữ mặc định; kỹ thuật: dùng chung cửa sổ kỳ trước của báo cáo thay vì "cùng ngày tháng trước" của mockup để số liệu khớp nhau.
Next: Lan bảo commit 20/12 — đã commit cục bộ 21380e3, KHÔNG PUSH. Bead cng-5ajv ĐÃ ĐÓNG. Còn hỏi Lan: có muốn so "cùng kỳ tính tới hôm nay" cho toàn báo cáo không. Việc tiếp: rút ngắn thời gian test, làm lại tab Điểm cộng trừ.

Done: cng-h0te (2026-12-20) — view "Theo doanh nghiệp" của Báo cáo KPI đồng bộ với các tab khác. Gốc lỗi: dùng token --ds-surface/--ds-text KHÔNG tồn tại nên bảng trong suốt, lộ nền trang. Sửa: thẻ trắng, tiêu đề cột nền nhạt không rớt dòng, dải số liền (StatStrip) thay 4 ô rời, "Xuất Excel" thành nút chính, hai liên kết cuối dòng tách rõ (bỏ dấu "·"); số liệu/hành vi giữ nguyên. Sửa cùng gốc ở chỗ khác: --ds-primary → --ds-accent (4 khối tab Điểm cộng trừ), --ds-text-disabled → --ds-text-muted-soft (3 nút), --ds-text-link/--ds-accent-text → --ds-accent (biểu đồ khối lượng theo ngày), ReportHqView + App.css. Test mới tests/dsTokensDefined.test.js chặn mọi var(--ds-x) chưa khai báo (trừ có dự phòng hoặc tên ghép động).
Verify: test chặn token đỏ trước (34 chỗ) → xanh; 12 file test liên quan 179/179; lint file chạm 0 lỗi; typecheck:frontend exit 0; ảnh thật 4180 trước/sau sáng-tối 1440 + 390 (không tràn ngang, 0 lỗi console/request). test:safe:all PASS 729/729 file 8145 test 0 fail (log .tmp/test-runs/20261220-220750-all).
Risk: thấp — chỉ đổi lớp CSS và khung; không đổi dữ liệu. Bài học: span sr-only trong ô tiêu đề của bảng cuộn ngang thoát khung cuộn làm trang tràn 668px ở 390 — đã bỏ.
Decision: Lan đồng ý đồng bộ theo kiểu tab Theo nhân viên, không cần mockup (20/12).
Next: Lan xem và duyệt 20/12, đã commit cục bộ 3749009, KHÔNG PUSH. Bead cng-h0te ĐÃ ĐÓNG. File public/brand/golden-logistics-logo-on-navy.png vẫn ngoài commit: giao diện dùng golden-logistics-logo.png (AppShellFrame.tsx:130, 247), file on-navy không được tham chiếu.

Done: cng-7ws1 staff-hq-tab (2026-12-20) — tab "Hải quan" trong dialog chi tiết nhân viên của Báo cáo KPI, sau tab Phiếu điểm. Lan duyệt mockup rồi chọn ý tưởng C: danh sách chi cục bên trái, chi tiết chi cục đang chọn bên phải (tờ khai nhập/xuất, điểm KPI, số loại hình, phần của công ty, thanh loại hình có tên VNACCS, liên kết "Xem N tờ khai tại …" mở trang Tờ khai lọc sẵn kỳ + nhân viên + chi cục); dải 4 số + ghi chú đầu mối / chuyên một loại hình. Máy chủ chỉ thêm `ma_hq` vào dòng chi tiết; mọi phép đếm ở trình duyệt. Lead session tự làm, TDD. Sửa kèm lỗi typecheck có sẵn appShellNavigation.ts:208 (chú thích kiểu AppRailSection[]).
Verify: test chạm tới xanh (staffHqModel 9/9, staffHqTab 8/8, dialog/view/viewer + reportOfficeStats 136/136, 20 file dòng chi tiết 277/277); golden 9 hash cập nhật sau khi chứng minh bỏ khoá ma_hq thì khớp giá trị cũ 9/9; typecheck 2 phía exit 0; lint file chạm 0 lỗi; build:server-v4 + restart API 5001; ảnh thật 4180 Mai/Thắng/Lan sáng-tối 1440/390: 0 lỗi console, 0 request lỗi, không tràn ngang. test:safe:all PASS 728/728 file 8143 test 0 fail; pnpm lint 0 lỗi.
Risk: thấp — thêm một trường vào dòng chi tiết (payload /detail tăng vài byte mỗi dòng), không đổi số liệu nào. Tên loại hình là danh mục tĩnh 23 mã; mã mới hiện "Chưa có tên trong danh mục" tới khi bổ sung.
Decision: Lan chọn C; màu theo loại hình (4 loại nhiều nhất), hiện tên loại hình, giữ ô Điểm KPI theo chi cục, chỉ một tab — theo đề xuất mặc định Lan duyệt "thấy ổn".
Next: Lan thử và duyệt 20/12, đã commit cục bộ (20bb08f sửa kiểu, 4b38519 tính năng, kèm commit sổ sách). KHÔNG PUSH. Bead cng-7ws1 ĐÃ ĐÓNG. Việc tiếp: làm lại giao diện view Theo doanh nghiệp cho đồng bộ.

Done: commit cục bộ 4df9ef5 (2026-12-20, Lan bảo commit, không push). Gồm mũi tên tờ khai trên Báo cáo, Tổ đội chỉ hiện tháng này, cột Tài khoản 144px, nét dọc mờ giữa các cột. Logo navy chưa dùng nên không đưa vào commit.
Verify: pnpm test:safe:all PASS 726 file, 8125 test, 0 fail, 2 skip (log .tmp/test-runs/20261220-202505-all); pnpm lint 0 lỗi; typecheck:frontend vẫn lỗi sẵn appShellNavigation.ts:208. Live 4180: Tài khoản 144px; nét 1px sau cột Nhân viên; 1440 sáng/tối; 1024/768/390 bảng cuộn trong khung; khách không thấy cột Tài khoản.
Risk: typecheck frontend vẫn đỏ ở dòng cũ. Màn hẹp vẫn phải kéo ngang trong khung bảng. Tháng 12 chưa hết nên hầu hết mũi tên giảm.
Decision: nét phân cách dùng cùng token mờ với nét tháng; cột Nhân viên không kẻ nét trái. Commit bằng Node 22 vì hook pre-commit cần better-sqlite3 đã biên dịch cho Node 22.
Next: Lan thử trên http://127.0.0.1:4180/?tab=teams. KHÔNG PUSH.

Done: trang Tổ đội — dải số nổi hơn, bỏ ô tháng 11, mũi tên compact trên tháng này; tooltip đủ tháng này / tháng trước / mức đổi; cột tên 288px, ghi chú nhận phần rộng còn lại (2026-12-20).
Verify: test đỏ rồi xanh; vitest teamNumbersStrip + teamRosterTable + teamRosterPage + countDelta PASS 40 sau chỉnh cột; pnpm lint 0 lỗi; typecheck:frontend vẫn lỗi sẵn appShellNavigation.ts:208. Live 4180: dải 1.174 giảm 761 tờ; Mai tooltip 3 dòng; 1440 sáng/tối, 1024 dải một hàng, 768/390, khách xem được.
Risk: tháng 12 chưa hết nên hầu hết mũi tên giảm. Màn 390 dải vẫn xuống dòng. Chưa commit.
Decision: mũi tên compact 11px chỉ trên trang Tổ đội; trang Báo cáo giữ cỡ cũ. Panel nhân viên vẫn hiện hai tháng.
Next: Lan thử trên http://127.0.0.1:4180/?tab=teams. Commit khi Lan bảo. KHÔNG PUSH.

Done: tab Theo nhân viên, cột Tờ khai hiện mũi tên tăng/giảm số tờ so với kỳ trước (2026-12-20). Cột Hạng vẫn lên/xuống hạng. Chưa gán không hiện mũi tên số tờ. Cùng quy tắc với khối Nhân viên dẫn đầu.
Verify: test đỏ trước rồi xanh; vitest reportStaffView + reportViewer + reportViewer.views PASS 101; pnpm lint 0 lỗi; typecheck:frontend vẫn lỗi sẵn appShellNavigation.ts:208. Live 4180: Mai giảm 180 tờ, hạng vẫn còn, chưa gán không mũi tên, 1440 sáng/tối, 1024/768/390 không tràn ngang trang, khách xem được.
Risk: tháng 12 chưa hết nên hầu hết người hiện giảm số tờ so với cả tháng 11. File Excel xuất vẫn chỉ có số tờ, chưa có mũi tên. Typecheck frontend vẫn đỏ ở dòng cũ. Chưa commit.
Decision: cùng kiểu mũi tên số tờ như tab Tờ khai của Nhân viên dẫn đầu.
Next: Lan thử trên http://127.0.0.1:4180/?tab=reports&view=staff. Commit khi Lan bảo. KHÔNG PUSH.

Done: tab Tờ khai của Nhân viên dẫn đầu hiện số tờ tăng/giảm so với kỳ trước (2026-12-20, Lan chọn phương án 1). Tab Điểm KPI vẫn lên/xuống hạng. Chưa gán không hiện mũi tên. Người mới tính như kỳ trước 0 tờ. Tooltip thêm dòng Tờ khai kỳ trước.
Verify: test đỏ trước rồi xanh; vitest rankedList + reportRankModel + reportRankMove + reportOverviewView PASS 73; pnpm lint 0 lỗi; typecheck:frontend vẫn lỗi sẵn appShellNavigation.ts:208. Live 4180 admin: Mai giảm 180 tờ, tooltip kỳ trước 464, KPI vẫn hạng, 1440 sáng/tối, 1024/768/390 không tràn ngang, khách xem được.
Risk: tháng 12 chưa hết nên hầu hết người hiện giảm số tờ so với cả tháng 11. Typecheck frontend vẫn đỏ ở dòng cũ. Chưa commit.
Decision: Lan chọn hiện số tờ tăng giảm, không hiện lên xuống hạng theo tờ.
Next: Lan thử trên http://127.0.0.1:4180/?tab=reports, bấm tab Tờ khai ở khối Nhân viên dẫn đầu. Commit khi Lan bảo. KHÔNG PUSH.

Done: commit cục bộ 9ec357b (2026-12-20, Lan bảo commit, không push). Gồm dọn theme, cột trái, bộ lọc tờ khai, dọn Báo cáo KPI, xu hướng theo tổ cách 2, bỏ tab Xu hướng trùng. Logo `public/brand/golden-logistics-logo-on-navy.png` chưa dùng nên không đưa vào commit.
Verify: pnpm test:safe:all PASS 724 file, 8108 test, 0 fail, 2 skip (log .tmp/test-runs/20261220-100510-all); pnpm lint 0 lỗi; typecheck:server-v4 exit 0; typecheck:frontend vẫn lỗi sẵn appShellNavigation.ts:208.
Risk: typecheck frontend vẫn đỏ ở dòng cũ. File logo navy chưa gắn vào giao diện.
Decision: Lan chọn cách 1 bỏ tab trùng; Lan bảo commit, không push.
Next: Lan thử trên http://127.0.0.1:4180/?tab=reports. KHÔNG PUSH.

Done: xu hướng theo tổ theo cách 2 (2026-12-19). Mỗi tổ một ô: cột = số tờ khai, đường = điểm KPI. Đã đồng bộ chế độ Theo tổ của Xu hướng, bảng Xem dạng bảng, khối Điểm KPI theo tổ đội chế độ Xu hướng, và sheet Excel Xu hướng. Tổ chỉ đếm số tờ vẫn không vào biểu đồ điểm; dòng chú thích cũ giữ nguyên. Team 2 hiện vì có tờ ở tháng 10–11.
Verify: 2026-12-20 chạy lại vitest 104 test PASS; pnpm lint 0 lỗi; typecheck:frontend vẫn lỗi sẵn ở appShellNavigation.ts:208 (label ''), dòng này có trên HEAD. Live 4180: 4 ô tổ, bảng đủ cột tờ khai/KPI, Excel sheet Xu hướng 12 tháng có cột tổ, nền tối, 390 không tràn ngang, khách xem được.
Risk: bảng Theo tổ nhiều cột nên trên điện thoại phải kéo ngang trong khung. Typecheck frontend vẫn đỏ ở dòng cũ. Các thay đổi theme/sidebar/bộ lọc tờ khai/dọn trang báo cáo vẫn chưa commit.
Decision: Lan chọn cách 2. Tổng tờ khai mỗi tổ, không tách nhập/xuất. Tổ chỉ đếm số tờ không vẽ trên biểu đồ điểm.
Next: Lan thử trên http://127.0.0.1:4180/?tab=reports rồi commit khi Lan bảo. KHÔNG PUSH.

Done: go khoang trong con sot tren Bao cao KPI (2026-12-19). Sau lan don truoc, trang van de hai hang trong: mot o neo trong phia tren + hang subhead rong vi nut Quay lai truyen vao du khong co. Tab bao cao cach thanh tren 44px; To khai cach 16px. Da bo hang trong, khong ve hang subhead khi khong co nut. Live 4180: Bao cao va To khai deu cach thanh tren 16px o 1440; da xem anh 1440/1024/768/390, sang/toi, khach, va 5 view con lai.
Verify: vitest 78 test cac file lien quan PASS; pnpm lint 0 loi; typecheck:frontend van loi san o appShellNavigation.ts:208 (label ''), khong phai do dot nay. Probe .tmp da do gap 44 -> 16 va chup anh, da xem bang mat.
Risk: typecheck frontend van do o dong cu. Cac thay doi theme/sidebar/bo loc to khai/don trang bao cao van chua commit.
Decision: khoang trong khong dung de chua gi; la phan chua bo het o lan don truoc. Tu nay viec UI xong phai do va xem trang that, khong chi kiem chu/nut.
Next: Lan thu tren http://127.0.0.1:4180/?tab=reports roi commit khi Lan bao. KHONG PUSH.

Done: don trang Bao cao KPI (2026-12-19) — bo dong mo ta va nut Xet duyet; Lich su xuat nam trong menu Xuat bao cao; bo cau "Ky dang xem"; chuyen Lich gui bao cao sang Quan tri (nguoi co reportsSchedule thay muc Quan tri); link cu ?tab=reports&view=schedule mo dung muc moi; cau trang thai lich gui doi sang tieng Viet. O ngay Tu/Den da hien dd/mm/yyyy tren 4180 nen khong doi.
Verify: vitest 211 test cac file da sua PASS; pnpm lint 0 loi; typecheck:server-v4 exit 0; typecheck:frontend loi san o appShellNavigation.ts:208 (label ''), khong phai do dot nay. Kiem 4180: khong con dong mo ta/nut xet duyet/tab lich gui; menu Xuat co Lich su xuat va mo Nhat ky xuat; link cu mo Quan tri > Lich gui bao cao.
Risk: nguoi chi co reportsSchedule thay Quan tri voi mot muc Lich gui. typecheck frontend van do o dong cu.
Decision: Lan chot 4 diem don trang; o ngay giu nguyen vi da dung kieu Viet.
Next: Lan thu tren http://127.0.0.1:4180/?tab=reports roi commit khi Lan bao. KHONG PUSH. Cac thay doi theme/sidebar/bo loc to khai van chua commit.

Done: 4 bead toc do doc (cng-2hho, cng-9qhj, cng-86k7, cng-628c) + 2 sua on dinh (cache/pg pool) — 2026-12-18 dem. (1) cng-2hho: /reporting/schedules chi doc aggregate status da luu, khong materialize snapshot mac dinh. (2) cng-86k7: bao cao doc tờ khai theo cua so buildReportingDeclarationReadRange + single-flight cache view. (3) cng-628c: Doi nhom dung cung kỳ Thang nay nhu Bao cao (01→cuoi thang). (4) cng-9qhj: trang Quy tac KPI khong tai decl_rows_v1 — catalog/test-declarations/rule-impact-simulate/rule-timeline-impact tren may chu; tab Thu tinh diem lazy 50 to.
Verify: pnpm test:safe:all PASS 721/722 file 8108 test 0 fail 2 skip (log .tmp/test-runs/20261218-222447-all sau sua postgresRuleEditorCatalog); typecheck 2 phia exit 0; pnpm lint 0 loi.
Risk: mo phong/mo hop thoai tac dong quy tac van doc toan bo tờ khai tren may chu khi nguoi dung bam (khong anh huong mo trang). SQLite/dev khong co editor-catalog (501).
Decision: Lan yeu lam ca 4 bead trong mot commit; giu man Thu tinh diem lazy thay vi tai het decl_rows.
Next: Lan thu tren 4180 (Bao cao, Quy tac KPI, Doi nhom); dong 4 bead; KHONG PUSH.

Done: cng-5vp7 perf-read-speedup A+B+C+D (2026-12-18) — toi uu toc do doc bao cao/trang to khai/chi tiet theo spec .kiro/specs/perf-read-speedup (Lan duyet lam ca 4 muc). Server lo Cursor composer-2.5 (A1 day bo loc vao join operator-view, A2 doc co dich theo key, B1 memo normalizeKey co.js, B2 loc [dau ky truoc→cuoi ky] truoc khi tinh, D write-version qua pg choke-point + cache read model); client lo Antigravity hydrogen (C1 goi /view 1 lan thay 2 lan, C2 landing tab=reports khong fetch /declarations/page, stripOnly endpoint); lead tu lam: noi cache D vao build-v4-app chi khi PostgreSQL, C2 stripOnly phia server + useTodoCounts, fix registry pollution (chi gieo nhom tinh vao adjustment totals), fix dynamic ordering (order hang so cho nhom dong + tiebreak theo key) — ca hai TDD test do truoc. Ket qua do tren kho thu 36,8k to: bao cao 1 thang cold 3834ms warm cache 21ms (nhanh gap 182 lan), trang to khai 70ms, chi tiet 1 to 18ms (truoc ~1800ms).
Verify: test:safe:all PASS 719/719 file 8093 test 0 fail 2 skip (log .tmp/test-runs/20261218-145533-all, 453s); lint 0 loi (8 canh bao pre-existing, dot nay them 0); typecheck 2 phia exit 0; build:server-v4 xong, API 5001 + UI 4180 dang chay ban final. Dung so lieu: A/B domain cu (git HEAD) vs moi tren CUNG snapshot that — byte-identical 0 vi pham 3 cua so; nhat quan cache 7/7 (hash on dinh, tao phieu hash doi, xoa phieu hash ve goc); ordering hash giong het sau restart + fix triet de. Bien ban day du .kiro/specs/perf-read-speedup/progress.md.
Risk: cache invalidation chi nhin thay ghi qua pg trong cung tien trinh API — ghi tay psql/migration luc API dang mo co the phuc vu du lieu cu toi khi co ghi qua API hoac restart (chap nhan duoc vi van hanh 1 tien trinh API; can nhac khi trien khai). BAI HOC DO LUONG: /reporting/view nhan from/to KHONG nhan month — truyen month bi bo quen khien cua so mac dinh toan bo du lieu (payload 44MB). Golden master cu khong con hop le vi troi du lieu (4 to tu dong bo sau khi chup) — da thay bang bang chung A/B.
Decision: Lan chot lam ca A+B+C+D (18/12). Giu nguyen bieu do xu huong 12 thang tai cung trang (khong tach lazy) vi sau B da nhe hon nhieu.
Next: CHO LAN thu tren http://127.0.0.1:4180 (mo Bao cao 1 thang — lan dau sau moi dot dong bo ~3,5s, cac lan sau gan nhu tuc thi; bam chi tiet to khai; trang To khai) roi commit theo nhom khi Lan bao, KHONG PUSH. Bead cng-5vp7 de mo cho Lan duyet; cng-j9pl co the dong vi D da giai quyet (detail dung chung read model cache).

Done: cng-uiyo slip-type-catalog (2026-12-18) — danh muc loai phieu diem co phien ban, quan tri duoc, thay muc diem hard-code. Khung truot huong A tu menu Cong cu trang Diem cong tru: sua ten/diem ngay tren dong, them/xoa loai + nhom tu tao, ngung dung thay vi xoa loai da co phieu, tim kiem, lich su phien ban + khoi phuc. Quyen moi adjustManageTypes (manager+admin co; lead chi sua muc diem, staff khong). 16 loai he thong giu xu ly rieng, khong xoa/duoi cau truc duoc. Migration 031 bang kpi_slip_catalog_versions. Bao cao KPI nhan nhan + nhom + fault tu danh muc (chi doc). Lo S Cursor composer ~31 phut, lo U Antigravity hydrogen, lo N noi bao cao Cursor composer 4,7 phut. Phien chinh nghiem thu va tu sua: hoist normalizeSlipCatalog ra khoi vong lap adjustment; readPage/readInbox doc settings→catalog tuan tu tranh SQLITE_BUSY; test pin accountRoles cap nhat theo spec S29 (17→18 quyen).
Verify: test:safe:all 711/712 file 8012/8016 test (log .tmp/test-runs/20261218-002723-all) — file loi duy nhat accountRoles la test pin dem cung da cap nhat, chay lai 11/11 xanh; typecheck 2 phia exit 0; build:server-v4; migration 031 ap vao kho thu (version 31); API accept-slip-catalog-api 28/28 (vong doi danh muc, quyen 3 vai tro, bao cao dung ten moi + groupKey/groupLabel/fault, khoi phuc phien ban goc — da don sach phieu thu/tai khoan tam/danh muc); anh khung truot 1440/390 sang/toi + tab Lich su da tu xem (0 console error).
Risk: trien khai that can ap migration 031 (sau 029/030 va cac ban dang cho). Residual da biet: slipCatalog chua forward vao buildReportingTrend/buildPreviousSummary — neu trend/tom tat ky truoc sau nay hien nhan phieu thi dung nhan legacy (lo N da khai bao). Lich su phien ban tren kho thu dang o v25 voi nhieu ghi chu ACCEPT — lich su that cua vong nghiem thu, khong phai loi. Khi Lan doi ten loai that: phieu cu hien ten moi o moi noi, ten cu tu nho trong aliases de nhap Excel van nhan.
Decision: Lan chot L1-L6 — bo cuc huong A gon/deu/don gian; quyen quan tri theo phuong an A (them adjustManageTypes, mac dinh manager+admin); phieu cu hien ten moi; loai tu tao chi kieu "theo so lan" + tuy chon can to khai/loi nhan vien-khach hang/bat buoc ghi chu; loai da co phieu chi ngung dung khong xoa; co nut khoi phuc phien ban.
Next: CHO LAN thu tren 4180 (trang Diem cong tru → Cong cu → Danh muc loai phieu) roi commit theo nhom khi Lan bao, KHONG PUSH (26 commit cuc bo + loi moi chua commit). D3 independent review sau commit.

Done: cng-em59 DONG — spec ecus-import-overhaul 5 dot (lo A-L) xong, Lan bao commit. Dot 5: luong o danh sach/chi tiet to khai + xuat Excel; khoi phan luong o Quy tac KPI sap mot hang nhu C/O; phieu "Huy to khai do loi nhan vien" tru ca diem KPI cua to (theo quy tac ngay to) + -1,5 (migration 030 declaration_points). Giao: L Cursor composer 13,5 phut, K Antigravity hydrogen 12,5 phut.
Verify: test:safe:all 706/707 (file loi duy nhat v4SavePaths.bugCondition lech chi so tham so vi them cot — da sua, chay lai 8/8); lint 0 loi; typecheck 2 phia; build; migration 030 ap vao kho thu; API accept-slip-cancel-points-api 10/10; anh Quy tac KPI 1440/390 + danh sach to khai da xem. Kho thu da dong bo lai 01-17/12 de lap luong.
Risk: trien khai that can ap migration 029 + 030 (cung 012/013-015/020/028 dang cho), dong bo lai to cu de co luong, sao luu file khoa ma hoa.
Decision: phieu huy loi nhan vien = diem cua to + muc loai phieu (Lan chot C); diem to la anh chup luc luu/sua phieu.
Next: Lan se gui viec tiep theo. KHONG PUSH. Bead moi P3: man ket qua nhap hien "Lo —".

Done: ecus-import-overhaul DOT 3 + 4 (bead cng-em59, 2026-12-17 dem). Dot 3: xem truoc chia deu 2.000 dong theo trang thai (het tab Khong doi trong), lua chon khong khoi phuc to da xoa (restoreDeleted, deletedSkipped). Dot 4: phan luong Xanh/Vang/Do (cot customs_channel migration 029, ECUS md.PLUONG, Excel cot Phan luong) + khoi "Cong diem theo phan luong" o Quy tac KPI (mac dinh 0, Lan tu sua). Giao bang trinh moi .cutover/agent-run.mjs (cho tien trinh ket thuc, khong ngu co dinh): G Cursor grok 18 phut, H Antigravity hydrogen 6 phut, I Cursor composer 12 phut, J Antigravity hydrogen 8 phut. Phien chinh tu sua: thong bao "Dang hien thi x/y" hien sai khi khong cat; toFileImportRow lam roi phan_luong; ky vong test reader them customs_channel. AGENTS.md them: quy tac bat server = bo may thu 5001+4180; cach giao viec agent + chon model.
Verify: test:safe:all 705/706 file 7927 test (file loi duy nhat postgresDeclarationAsyncReader da sua ky vong, chay lai 8/8); pnpm lint 0 loi; typecheck 2 phia; build:server-v4; migration 029 ap vao kho thu (version 29); API accept-ecus-restore-deleted-api 12/12, accept-ecus-channel-api 9/9 (luong khop ECUS, tong KPI thang 12 giu 2650,9).
Risk: trien khai that phai ap migration 029 va dong bo lai to cu de co luong; khoa ma hoa data/config-encryption.key phai sao luu cung CSDL.
Decision: phan luong = cong diem co dinh moi to (Lan chot, mac dinh 0); dong bo tu dong van khoi phuc to da xoa nhu cu.
Next: CHO LAN thu tren 4180 roi commit theo nhom khi Lan bao, KHONG PUSH (23 commit cuc bo). CHO LAN chot: tru diem to khai huy do loi nhan vien o trang Diem cong tru — tru bang muc co dinh -1,5 hien co (chi bat buoc nhap so to khai) hay tru dung so diem cua to do.

Done: ecus-import-overhaul DOT 2 (bead cng-em59, 2026-12-17 toi) — Lan duyet: man Ma C/O kieu moi + ma hoa mat khau ECUS ngay dot nay. Lo E may chu (secretBox AES-256-GCM enc:v1:, niem phong khi ghi o ca hai kho, mo o runner + health check, GET /imports/co-codes/catalog doc ma bieu thue that tu ECUS 12 thang, nho 10 phut) Cursor grok-4.7-high; Lo F giao dien man Ma C/O (bang ma that + so dong/so to + cong tac, giu che do loai tru/chi dinh, dong tong song) Antigravity gemini-4-hydrogen-high. Phien chinh nghiem thu + tu sua: dau ; thieu, .cutover/ecus-ro.mjs bo qua mat khau niem phong, 6 ca test settings sot pham vi. Them data/config-encryption.key vao .gitignore; them muc khoa ma hoa vao docs/operations/ecus-credentials.md. Kiem han muc that: Cursor chi con grok-4.7-high + composer-2.5; Antigravity con gemini carbon/neon/hydrogen, Claude het.
Verify: test:safe:all PASS 702/702 file 7864 test 0 fail 1 skip (log .tmp/test-runs/20261217-181009-all); pnpm lint 0 loi; typecheck frontend + server exit 0; build:server-v4; API: accept-ecus-secret-catalog-api 13/13, accept-ecus-profiles-api 28/28, accept-ecus-import-speed-api 10/10; UI: accept-ecus-cocodes-ui 9/9 (anh .tmp/ecus-cocodes-ui da xem).
Risk: khoa ma hoa tu tao o data/config-encryption.key tren may chu thu — khi trien khai that PHAI sao luu khoa cung CSDL (mat khoa = nhap lai mat khau, khong mat du lieu). Luu Ma C/O voi danh sach loai tru rong thi may chu tu dung lai mac dinh (hanh vi co san, hiem gap).
Decision: cong tac Ma C/O giu dung che do dang luu (loai tru: ma B moi tu tinh; chi dinh: ma moi khong tinh); khoa ma hoa uu tien bien moi truong KPI_CONFIG_ENCRYPTION_KEY, khong co thi file khoa.
Next: CHO LAN thu tren 4180 (Nhap du lieu, Cau hinh nguon: Ket noi ECUS + Ma C/O) roi commit theo nhom khi Lan bao, KHONG PUSH (23 commit cuc bo). Cho Lan quyet: to khai da huy (TTTK=H, 53 to nam 2026) dang duoc tinh KPI; co nen lay phan luong Xanh/Vang/Do (PLUONG); bat dong bo tu dong sau go-live cng-e8ot.

Done: spec ecus-import-overhaul (bead cng-em59, 2026-12-17) — Lan yeu cau danh gia lai quy trinh nhap ECUS; quyet dinh: L1 go Doi soat C/O, giu Ma C/O va lam no co tac dung; L2 ho so ket noi kieu A; L3 lam luon man tien trinh/that bai. 4 lo: A may chu (truy van theo tap hop + anh chup xem truoc 30 phut + tien trinh that) Cursor composer-2.5; B giao dien tien trinh/that bai Antigravity claude-sonnet-5-5-high; C may chu (runner doc cau hinh da luu Postgres — truoc day bo qua, ho so ket noi, Ma C/O sinh SQL, go Doi soat) Cursor grok-4.7-high + C3 composer-2.5; D giao dien ho so + go man Doi soat Cursor composer-2.5. Phien chinh nghiem thu doc lap moi lo va tu sua: 2 lo hong lo A (hook tien trinh lam hong commit; kho job lam roi error.stage), nhan tu dat lo D, 2 hoi quy full suite bat duoc (motion-safe; legacy-parity -> them loai phu retired co retiredReason), cau hop thoai xac nhan nhap ECUS sai su that (spec §2.5). Dong cng-beh6 (goc timeout khoang ngay rong cung chinh la truy van).
Verify: test:safe:all PASS 699/699 file 7832 test 0 fail 1 skip (log .tmp/test-runs/20261217-164555-all); pnpm lint 0 loi; typecheck frontend + server exit 0; build:server-v4; API .cutover/accept-ecus-import-speed-api.mjs 10/10, .cutover/accept-ecus-profiles-api.mjs 28/28; UI .cutover/accept-ecus-overhaul-ui.mjs 22/22 (anh .tmp/ecus-overhaul-ui da xem); ECUS that chi-doc: SQL moi cung dau van tay CHECKSUM_AGG voi HEAD (16/12: 30,5s -> 0,31s), Ma C/O them B05 vao loai tru doi C/O 32 -> 1.
Risk: trung binh-thap — doi cau truy van ECUS mac dinh (da chung minh cung ket qua tung cot o 1/3/16/12 ngay khac nhau), cau hinh ecus_sync_config_v1 tu boc thanh ho so 'Mac dinh' khi doc (khong migration); anh chup chi trong RAM, khoi dong lai may chu thi commit truy van lai nhu cu. Luot nghiem thu da dong bo that ngay 14/12 va 15/12/2026 vao kho thu.
Decision: Ma C/O ap theo dung luat co.js (co whitelist thi bo qua blacklist); doi Ma C/O chi ap cho lan lay sau, to dang co C/O khong bi dua ve 0 (luat gop QD-2) — man hinh noi ro; ho so luu trong tai lieu cau hinh hien co, mat khau giu cach luu cu (ma hoa la viec rieng).
Next: CHO LAN thu tren http://127.0.0.1:4180 (Nhap du lieu + Cau hinh nguon) roi commit theo nhom khi Lan bao, KHONG PUSH (23 commit cuc bo). Viec mo de hoi Lan: giao dien Ma C/O kieu moi (danh sach ma that trong ECUS + cong tac), ma hoa mat khau ECUS, man ket qua nhap hien "Lo —".



Done: cng-qiy9 muc (2) — spec hanh vi quan ly tai khoan (2026-12-17 chieu) — theo chi dao Lan "hay trien khai". Giao Cursor (composer-2.5) viet qua batch dispatch; main session nghiem thu doc lap toan bo: soi diff, chay lai tu dau, khong tin report. Mock mutation trong tests/helpers/mockApiState.js nay khop server that: POST create sinh mat khau tam khi khong co password (tra temporaryPassword trong data), trung username 409 conflict, DELETE xoa mem (status deleted, khong splice nhu mock cu), them POST restore, POST password khong bat buoc body; mutation viet xuyen hai kho state.accounts + adminSeed.accounts qua helper chung (toAdminAccountRow/updateAdminAccountRow/syncAuthMirrorFromAdminRow) nen GET /api/v4/admin/accounts phan anh dung sau mutation; them GET /api/v4/admin/accounts/:username (account + sessions + recentActivity toi da 10 theo username). Spec tests/playwright/account-management.spec.js moi: 5 test hanh vi assert copy tieng Viet that tu adminCopy — them tk -> dialog mat khau tam -> row xuat hien; trung ten -> cau loi errorUsernameTaken va dialog khong dong; xoa mem duc.hq -> row mat -> chip Da xoa -> khoi phuc -> row lai o Dang dung; dat lai mat khau mai.vt -> dialog mat khau tam; tick quyen adjustSubmit -> heading doi 2/17. Test pin adminMockState tang 27 -> 34 test.
Verify: test:safe:all PASS 692/692 file 7727 test 0 fail 1 skip (log .tmp/test-runs/20261217-110111-all, 404s); spec playwright moi 5/5 xanh doc lap (port 4180, 1 worker, 16.8s); visual-regression 8/8 xanh (mock moi khong vo anh); test tuong thich cu adminAccountPanel/adminAccountsView/automation.flows 3 file 34 test xanh; eslint 3 file sach. Khong chay build vi khong sua production code — thay doi chi trong tests/.
Risk: thap — khong cham src/. Gioi han mock da biet (da ghi trong cng-bpq8): syncAuthMirrorFromAdminRow khong mang status deleted sang state.accounts nen tai khoan xoa mem trong mock van login duoc — lech nho so voi server that; unseeded DELETE la no-op thay vi hard-delete nhu mock cu nhung khong spec nao phu thuoc vi freshState() mac dinh seeded.
Decision: muc (3) cua bead (spec hanh vi status/log/access/backup) KHONG lam trong pham vi nay — tach thanh cng-bpq8 P3 vi visual regression da pin hinh 5 man roi; dong cng-qiy9. Khong sua ngay gioi han xoa mem/login trong mock vi khong flow test nao can — nang mock khi cng-bpq8 hoac spec login can toi. Ghi nho van hanh: lenh close bd crash khi in output co ky tu ✓ tren console Windows nhung lenh da thuc thi xong — luon kiem chung bang bd show sau do thay vi chay lai.
Next: commit 2 nhom (test playwright + so sach), KHONG PUSH (21+ commit cuc bo). Viec mo tiep theo: cng-bpq8 (P3), cng-3oxr/cng-6um (cho Lan tu dot truoc). Deploy van cho: migration 012/013-015/020/028, thu muc sao luu, X-Forwarded-For.

Done: dot 3 ra soat bead (2026-12-17) — cng-649l + phan mock/anh cua cng-qiy9 theo chi dao Lan ("lai anh cho minh" roi "sau do giai quyet cng-649l"). Giao cng-649l cho Cursor (composer-2.5): scanner api-contract them inferHttpMethod (UNKNOWN thay vi mac dinh GET — khop voi moi method o detector, diem giua path params), normalize cat query string/tham so :param/dau cau cuoi tu noi chuoi; ket qua missing-backend 43->17, unused 118->90, phan con lai la ca that hoac gioi han ky thuat da biet (route-builder dong, prefix). Nghiem thu doc lap: 41/41 test xanh, scanner chay lai tai lap dung, soi logic doi chieu file that, test co ca chong false-negative. Phan qiy9: Antigravity (sonnet-5-5-high) viet lop mock admin nhung HET CREDITS giua chung (429 luc 09:13) — phan da viet hoan chinh va chat luong tot: createAdminHandlers trong tests/helpers/mockApiState.js (7 endpoint GET /api/v4/admin/* — overview/inbox/log/access/logins/backups/accounts, phan trang cursor <at>|<id> mo phong server that, doc state.adminSeed luc request nen spec khac khong doi hanh vi), seedVisualAdmin trong tests/playwright/screenMocks.js (4 may, 5 backup, 7 tai khoan, 25 nhan vien chua co tai khoan, nhat quan cheo: may la 192.168.1.87 xuat hien o ca overview/access/log), test pin tests/playwright-mock/adminMockState.test.js 27/27 xanh, shape khop dung 16 field toAccountView server. Main session viet spec chup 5 man admin vao visual-regression.spec.js, chup baseline, TU XEM BANG MAT ca 5 anh (chu Viet chuan, dd/mm/yyyy, khong emoji, nhat quan cheo; hieu nham "1 bi khoa" thieu trong bang — kiem chung la thiet ke co chu dich: view mac dinh loc status=active). Phat hien man import lech 2% pixel: dieu tra la baseline loi thoi sau khi thanh trang thai ECUS doi len hang tab (thay doi co y tu dot truoc, du lieu giong het) — tai lap baseline import. LAN DUYET CHOT 5 anh lam baseline ("chot"). DONG cng-649l. cng-qiy9 CON MO: phan con lai la viet lai account-management spec hanh vi (dialog Them tai khoan -> mat khau tam -> row -> xoa mem + khoi phuc — can mock them mutation auth/accounts) + spec hanh vi status/log/access/backup neu can.
Verify: test:safe:all PASS 692/692 file 7720 test 0 fail 1 skip (log .tmp/test-runs/20261217-093128-all, 401s — tang 1 file 34 test so voi dot 2); lint 0 loi (2 canh bao cu); visual spec 8/8 xanh khong can update (3 man cu + 5 man admin moi); scanner 41/41 xanh doc lap; adminMockState 27/27 xanh doc lap. KHONG chay build:safe lan nay — dot nay khong co thay doi production runtime nao (scanner la cong cu node khong nam trong bundle — da kiem chung; con lai toan test/mock/snapshot).
Risk: thap — khong cham production runtime; mock admin chi kich hoat khi spec seed adminSeed nen cac spec cu giu nguyen hanh vi; snapshot PNG da theo git (khong gitignore). Diem can nho: alias moi trong tuong lai phai them tay vao allowlist scanner (da ghi dot 2); Antigravity het credits — cac lan dispatch sau co the phai cho hoi.
Decision: giu 5 anh admin lam baseline visual — tu nay sua giao dien Quan tri lam vo hinh thi test bao ngay. Bao cao Cursor luu .tmp/agent-report-cursor-649l.md (gitignored). Khong mo bead cho 17 entry scanner con lai vi la ca that/gioi han da biet, khong phai noise.
Next: commit theo 3 nhom bang Windows git (scanner / mock+anh admin / so sach), KHONG PUSH (17+ commit cuc bo). Viec mo tiep theo: cng-qiy9 phan con lai (account-management spec hanh vi — co the giao agent), cng-3oxr/cng-6um (cho Lan tu dot truoc). Deploy van cho: migration 012/013-015/020/028, thu muc sao luu, X-Forwarded-For.

Done: dot 2 ra soat bead (2026-12-17) — xu ly 3 bead follow-up cua dot truoc theo chi dao Lan: giao cng-8shb cho Antigravity (model sonnet-5-5-medium qua cli_windows_x64.exe), cng-s2as cho Cursor (composer-2.5 qua cursor-agent), cng-vkt7 main session tu lam. Cach dispatch hoat dong: viet file batch .tmp/run-*.tmp.cmd roi chay nen (quoting qua cmd.exe vo hieu neu goi truc tiep; agy can --print-timeout co don vi s va --print doc prompt tu stdin). Nghiem thu doc lap ca hai agent: cng-8shb — 34 cho dung 19 file components doi sang ten lop kep chuan co token that trong @theme inline + them --shadow-ds-soft/strong, diff chi doi ten lop (26+/24-), grep toan src/ 0 cho sai, test moi tests/appCss.simpleDsClasses.test.js co nghia that (khong ten sai nao co token — da kiem chong tautology); cng-s2as — regex trich xuat cho phep template literal mot cap nen path ${...} chuan hoa dung :param, alias legacy /api/v4/rules duoc trich qua extractBuildV4AppExtraEndpoints (allowlist ghi nguon tu comment build-v4-app.ts), docs/gap-analysis.md khong con dong chua ${, /api/v4/rules/history khong con bi bao thieu ao, scanner tai lap dung (chi khac timestamp); cng-vkt7 — xoa toan bo module chet ecusBridgeMutations (khong chi pushNotification nhu mo ta bead; khong production caller nao, tan du commit 6cba4a1) + test + export. DONG 4 bead: cng-8shb, cng-s2as, cng-vkt7, cng-onyk (Lan quyet 2026-12-17: KHONG can mock demo man Quan tri). MO 1 bead: cng-649l (noise scanner con lai: suy method GET mac dinh + dau cau thua tu noi chuoi, vd /api/v4/declarations. — ngoai pham vi cng-s2as, uu tien thap).
Verify: test:safe:all PASS 691/691 file 7686 test 0 fail 1 skip (log .tmp/test-runs/20261217-080606-all, 390s); build:safe PASS 3/3 buoc (20261217-081248-build); lint 0 loi (2 canh bao cu pre-existing); bd:check OK. Trung gian doc lap: scanner 34/34 xanh, appCss 6/6 xanh, ECUS 21/21 xanh sau khi xoa module. typecheck chay trong precommit hook.
Risk: thap — moi thay doi deu phan tich tinh duoc (lop Tailwind truoc khong sinh CSS nen doi ten chi co the cai thien); scanner chi la cong cu noi bo khong anh huong runtime; module xoa co git history khoi phuc duoc. shadow-ds-accent o DeclNumbersStrip da kiem: colored shadow hop le Tailwind 4 vi --color-ds-accent ton tai — KHONG phai loi, khong mo bead.
Decision: giu nguyen cach dispatch agent bang batch file cho cac dot sau; scanner dung allowlist hardcode 1 muc cho alias vi thuc te chi co dung 1 alias — luu y alias moi trong tuong lai se khong tu duoc nhan dien, phai them tay vao allowlist.
Next: commit theo nhom bang Windows git, KHONG PUSH (13+4 commit cuc bo). Viec mo tiep theo: cng-qiy9 (playwright quan tri + anh baseline admin can Lan duyet), cng-649l (P3), cng-3oxr/cng-6um (cho Lan tu dot truoc). Deploy van cho: migration 012/013-015/020/028, thu muc sao luu, X-Forwarded-For.

Done: ra soat bead + giao viec agent (2026-12-17) — dot ra soat lon theo yeu cau Lan "việc nào còn đúng thì làm, không còn đúng thì đóng, giao cho Cursor/Antigravity rồi nghiệm thu". Lan truoc do da dong 6 bead loi thoi trong phien triage. Giao lo A (server nhap lieu, 8 bead) cho cursor-agent, lo B (frontend/demo/healthcheck/docs, 6 bead) cho Antigravity headless CLI; main session tu lam cng-kxqh (quyen tai khoan luu thua — khu nhay cam khong giao) va nghiem thu doc lap toan bo: soi tung diff, sua bo sung (cng-1osi bao ve them job queued khong chi running; cng-uiz thiet ke cuoi: KHONG ep preferMonthFirst trong buildImportPlan, chi 2 duong ECUS truyen co; canh bao trung so to khai chi phat sinh o nguon file vi ECUS hop le tra nhieu dong cung to khai; gom pickRawDate vao src/lib/importer.js tranh trung danh sach cot ngay). DONG 15 bead: cng-zpvg (khop dung nhanh <so>_<nhanh>), cng-uiz, cng-q2t (loi ngay kem raw_date), cng-310, cng-618, cng-gtdy.13 (overview chi dem snapshot active), cng-1osi (giu 500 import_jobs), cng-whxh (go route alerts notifications chet), cng-844i (token mau destructive ca 2 theme, WCAG >= 4.5:1), cng-fle (16 chuoi mojibake importer.js), cng-p9sw (xoa block backup-health chet — huong XOA, khong viet lai), cng-874 (docs/operations/excel-date-parsing.md), cng-0jr.11 (danh dau 2 docs lich su), cng-kxqh (computeSparsePermissionOverrides — chi ghi khoa khac mau vai tro), cng-hkb (go 21 dependency, lockfile -485 dong; giu @radix-ui/react-toggle-group vi toggle-group.tsx con dung). MO 3 bead follow-up: cng-8shb (~14 lop ds-* don gian khong co token @theme, cung loai loi destructive), cng-s2as (script api-contract nhieu false positive), cng-vkt7 (pushNotification chet backend-shared). cng-onyk CHUA DONG: mock endpoint chet da xoa xong nhung con cau hoi co mock /api/v4/admin/* cho demo khong — cho Lan quyet (demo dang nhap vai tro admin nen man Quan tri mo duoc va se goi endpoint that).
Verify: test:safe:all PASS 691/691 file 7681 test 0 fail 1 skip (log .tmp/test-runs/20261217-003311-all, 388s); build:safe PASS (20261217-003942-build); lint 0 loi (2 canh bao cu pre-existing zlib/fn, canh bao vi do dot nay da don); typecheck:frontend + typecheck:server-v4 exit 0 sau khi go dependency. Trung gian: lo A 183/183 xanh doc lap, lo B 69/69 xanh doc lap, auth 58+6 xanh. gap-analysis sinh lai: 0 gap moi.
Risk: thap-trung binh — nhieu file cham nhau nhung moi thay doi deu co test pin rieng + full suite xanh; sparse permission chi ap dung cho lan ghi moi (du lieu cu doc binh thuong); tie o bien 500 import_jobs chi anh huong lich su hien thi khong anh huong dung sai.
Decision: demo mode KHONG mock /api/v4/admin/* (Antigravity chon, giu nguyen) — cac call admin trong demo di qua fetch that; healthcheck chon huong XOA block chet thay vi viet lai cho PostgreSQL (neu can giam sat sao luu PG mo bead tinh nang moi); chunkStrategy giu nguyen regex vendor-radix/vendor-form/vendor-motion vi van khop cac goi con lai, khong can doi. Bao cao agent luu o .tmp/agent-report-cursor.md + .tmp/agent-report-antigravity.md (gitignored).
Next: commit theo nhom bang Windows git, KHONG PUSH. Epic cng-0jr van mo co chu dich (con cng-0jr.7 migration deploy + cng-0jr.10 QA tay 4 kho). Viec mo tiep theo: cng-onyk (cho Lan quyet demo admin), cng-8shb/cng-s2as/cng-vkt7 (P3), cng-qiy9 (playwright quan tri + anh baseline admin can Lan duyet), cng-3oxr/cng-6um (cho Lan tu dot truoc). Deploy van cho: migration 012/013-015/020/028, thu muc sao luu, X-Forwarded-For.

Done: cng-boef (2026-12-16) — viet lai Playwright cho man da lam lai. Ra soat: bead van khop (7 tab, khong con nhom Van hanh, Dashboard nam trong Bao cao KPI, anh Quan tri de cng-qiy9). Nhom 1: adjustments, import-flow, export-flow, hq-agency, team-management, ui-shell-sidebar. Mock moi tests/playwright/screenMocks.js (to khai, to doi, dai ly HQ, phieu diem, dong bo). Visual chi con 3 trang import/teams/reports, seed thang 11/2026 (Cong ty Playwright, Tran Van Minh, diem KPI 1,8). Xoa anh accounts, dashboard, va admin-win32 chua theo git. Runtime: skip neu GET /api/v4/health khong phai JSON {ok:true}.
Verify: pnpm exec playwright test --workers=1 PASS 27 FAIL 0 (66s). Hai spec runtime chay rieng: 2 skipped. Lang gieng page-heading, sync-flow, report-viewer, import-monitoring, accessibility-admin, lazy-tab-shell 16/16 xanh.
Risk: O "Khoi luong theo ngay" tren Bao cao van noi chua co du lieu theo ngay (mock bao cao khong tra chuoi daily); phan con lai co so. Khong sua nut Hien/An.
Decision: Lan da xem 3 anh (To khai, To doi, Bao cao KPI) va bao commit kem test. Bo anh accounts, dashboard, admin. Khong dong cng-0jr. KHONG PUSH.
Next: het cng-boef. KHONG PUSH. Deploy van cho: migration 028, thu muc sao luu, X-Forwarded-For. cng-7ft6.8 email/Zalo van hoan. cng-qiy9 (playwright quan tri) con mo.

Done: cng-gtdy.24 (2026-12-16) — don cau chu khong dung trong src/lib/i18n.js. Xoa 302 khoa khong con cho goi trong ma san xuat (ai 40, backup 27, audit 8, health 8; account da het tu D6 nen 0; export 41 gom ca export.metrics.total chi con test ghim man Lich su xuat da bo; import 37, hq 21, common 21, rules 19, form 18, permission 15, shell 8, error 7, table 6, report 6, destructive 6, validation 3, mst 3, mstHq 3, staff 2, app 2, login 1). Giu 103 khoa dang hien tren man hinh, nguyen tung chu. Hai nhom lap dong command.group.* va command.hint.* giu nguyen vi tim kiem Ctrl K ghep key luc chay. Test moi tests/i18n.unusedKeys.test.js bat moi khoa con lai phai duoc trich dan dung nguyen van trong ma san xuat hoac nam duoi tien to lap dong, va 5 tien to ai/backup/audit/health/account phai rong. Test cu bo ghim "Tong" (man da xoa), doi thanh ghim nut Dang nhap.
Verify: vitest tests/i18n.unusedKeys.test.js + tests/i18n.componentKeys.test.js PASS 4/4 (do truoc: 302 khoa thua + 83 khoa tien to chet). lint 0 loi (2 canh bao cu). typecheck:frontend exit 0. test:safe:all PASS 688/688 file, 7660 test, 0 fail, 1 skip (log .tmp/test-runs/20261216-140229-all). bd:check OK, 2 canh bao dung chu dich: khong con bead Active Slice, va cng-0jr van in_progress.
Risk: thap — chi xoa cau khong con man hinh nao doc. Cau dang hien giu nguyen. Neu sau nay co man goi lai khoa da xoa, test moi do va in dung ten khoa.
Decision: xoa ca khoa ngoai 5 tien to trong tieu de bead vi Lan noi "don cau chu khong dung", khong chi ai/backup/audit/health/account. login.errorNetwork xoa vi cau giong da viet thang trong localAuth, khong con t(). Khong dong epic cng-0jr. Khong bat dau cng-boef.
Canh bao cng-0jr: epic van de trang thai dang lam tu 2026-11-19 du viec nhap lieu muc 1-14 da xong. Khong phai viec bi ket, khong doi tieu de, khong dong. Con 3 viec mo: cng-0jr.7 (P1, ap migration 012 luc co moi truong that — cong deploy, khong lam trong phien nay), cng-0jr.10 (P3 QA tay responsive), cng-0jr.11 (P3 docs lich su). bd:check se canh bao epic nay nam ngoai Active Slice — dung chu dich.
Next: lo don da het. Viec lon ke tiep la cng-boef (13 test trinh duyet loi thoi + chup lai anh mau, can Lan duyet anh) — chua bat dau. KHONG PUSH. Deploy van cho: chay migration 028, chon thu muc sao luu, bat X-Forwarded-For o proxy. cng-7ft6.8 email/Zalo van hoan.

Done: cng-7ft6.11 ui-refresh R5.3 (2026-12-16) — dau bang To khai tu 224px xuong 186px tai 1440x900 (muc tieu <=190, DAT). Dong trang thai dong bo truoc chiem mot hang rieng giua dai so va thanh cong cu; thu nhet vao trailing cua dai so that bai (dai da chat, no xuong dong ben trong, tong chieu cao khong doi) nen chot nang len hang tab chung cua workspace: ImportWorkspacePage xep TabsList + SyncStatusLine trong mot hang flex-wrap (data-testid import-tabrow), man rong gon mot hang, man hep (1024/768/390) dong dong bo tu xuong dong trong khoi tieu de nen ca 4 tab van thay tron ven. DeclarationsListTab go SyncStatusLine khoi than tab; SyncStatusLine cat cau loi dai bang ellipsis kem title, api mac dinh null cho TS. onFinished noi vao onCommitted — dong bo xong tai lai CA danh sach lan dai so (day du hon cu, cu chi tai lai danh sach). Test moi: tab Danh sach KHONG tu render dong dong bo; workspace co dong dong bo o hang tab chung va thay ca khi xem tab khac.
Verify: probe .cutover/measure-r53.mjs tren may that sau dang nhap: 1440 224->186 (DAT), 1024 304->296, 768 336->328, 390 531->523 — khong khop nao xau di; anh truoc/sau .tmp/r53-before + .tmp/r53-after (anh truoc chup lai tu ma HEAD bang cach tam khoi phuc 3 file roi tra lai, diff xac nhan nguyen ven). Unit 9 file 131/131 pass; typecheck:frontend OK; lint 0 loi (2 canh bao cu); test:safe:all PASS 687/687 file 7658 test 0 fail 1 skip (log .tmp/test-runs/20261216-112908-all). Acceptance spec cap nhat: 55/56 Dat.
Risk: thap — 3 file src, thay doi bo cuc mot hang; khong mat nut/dulieu nao (kiem truc quan 4 kho man hinh).
Decision: tu quyet ky thuat — vi tri hang tab chung thay vi trong dai so (dai so chat); basis auto cho TabsList de man vua khong ep tab vao scroll khi vua du cho; visual-regression.spec.js thuc te khong co thay doi nao trong tree (nghi ngo trong phien truoc la nham — file khop HEAD, viec chup lai baseline van thuoc cng-boef).
Next: viec 4 — cng-gtdy.24 (don cau chu khong dung trong i18n.js). Moi viec commit rieng, KHONG PUSH.

Done: cng-gtdy.22 + cng-lpvv (2026-12-16) — copy tim kiem 10.7: nut shell "Tim to khai, doanh nghiep, nhan vien…" (key command.triggerPlaceholder, bo key trung shell.hero.searchPlaceholder), aria-label/title co "(Ctrl K)", tieu de sr-only hop "Tim kiem nhanh", duoi 1024px nut chi con icon (App.css); bo nhan tieng Anh "Command Center". Playwright: viet lai lazy-tab-shell (3 test), report-viewer (region→group, view Tong quan, lich gui la tab + dialog, deep-link Ctrl K, xuat bao cao theo design 18.1: 5 sheet + ten file CSV/PDF co slug view), page-heading (rail 7 tab, bo eyebrow); utils.js: revealTab khoanh vung menu (rail/ngan keo dang mo) + mo ngan keo kho hep + cho ngan keo cu go han (Radix aria-hidden luc dong che nut Mo menu), openTeamsTab/openHQTab/openReportsTab theo UI moi. LOI THAT tim duoc + sua: dong tieu de ban in PDF ("Bao cao KPI · view · Ky · Bo quy tac · In luc", 2e54870) nam trong thanh dieu khien da print:hidden tu 2b24fa9 nen KHONG BAO GIO in ra → chi an tab view khi in (ReportViewer.tsx), test playwright PDF do truoc/xanh sau.
Verify: test:safe:all PASS 687/687 file 7656 test 0 fail 1 skip (log .tmp/test-runs/20261216-103422-all); unit 25/25 copy + reportViewer* 76/76 + ExportMenu/appShellFrame/commandCenter 34/34; lint 0 loi (2 canh bao cu); typecheck:frontend OK; build:safe PASS; playwright lazy-tab-shell+report-viewer+page-heading 12/12 XANH; kiem copy tren may thu that 7/7 (anh .tmp/g22-shots); tai hien ngan keo menu 390px tren may thu that 4 trang deu mo dung. Full playwright con 13 do — tat ca loi thoi theo man da lam lai hoac can API that → bead cng-boef.
Risk: thap — thay doi app: copy + CSS media query + 1 wrapper print:hidden; con lai la test.
Decision: o tim trong hop Ctrl K dung <label> an (htmlFor) — dung chuan, khong them aria-label; khong viet lai 13 spec man khac trong slice nay (pham vi lon, visual baseline can Lan duyet anh) → cng-boef; cng-qiy9 da ghi chu lazy-tab-shell/report-viewer da validate.
Next: viec 3 — cng-7ft6.11 (dau bang To khai ≤ 190px, anh truoc/sau). Sau do cng-gtdy.24. Moi viec commit rieng, KHONG PUSH.

Done: cng-gtdy.23 ghi de tai khoan dong thoi (2026-12-16) — loi nang hon bao cao cu: saveAccounts upsert ca bang + "vang mat = da xoa" nen tai khoan TAO MOI dung luc quan tri khac dang sua co the bi danh dau da xoa ngay. Sua: them saveAccount (upsert dung mot dong, khong dong vao cot status) vao AuthStore/Postgres/Sqlite; bo DEACTIVATE_MISSING_AUTH_ACCOUNTS_SQL; xoa mem tuong minh qua setAccountStatus('deleted'); 5 mutation (createAccount/updateAccount/setAccountPassword/deleteAccount/changeOwnPassword) boc khoa loai tru trong tien trinh gan voi STORE (WeakMap — moi AuthService cung store cung tuan tu), legacy-compat delete sua theo huong tuong minh. Quyen merge van ap len ban ghi hien tai nho serialization.
Verify: test do truoc (4/5 concurrency fail + 3/3 postgres store fail dung ly do), sau sua: targeted auth 7 file 63/63 pass; test:safe:all PASS 687/687 file 7656 test 0 fail 1 skip (log .tmp/test-runs/20261216-084926-all — luu y suite bat dau truoc refactor khoa WeakMap nen da rerun targeted 63/63 tren ma cuoi); lint:server-v4 + typecheck:server-v4 sach tren ma cuoi; nghiem thu API that accept-gtdy23-api.mjs 6/6 PASS (KB1 hai PATCH dong thoi giu ca hai quyen, KB2 tai khoan tao xen ke van active, KB3 hai holder cung go quyen nhau — khong ca hai cung ok, he thong con it nhat 1 holder); smoke trinh duyet 7/7 PASS (tao tai khoan qua UI, tick quyen, reload con nguyen, xoa mem, anh .tmp/g23-smoke/). Du lieu thu accept-g23-* + g23smoke da xoa cung, con 4 tai khoan nhu truoc.
Risk: thap-trung binh — khoa la in-process/store-scoped: khong bao ve multi-process writer hoac ghi truc tiep DB (app chay 1 tien trinh); legacy-compat direct-store delete neu mount o moi truong khac khong nam trong mutex (hien khong mount trong v4); updateAccount status-change ghi 2 lenh (saveAccount + setAccountStatus) khong atomic — crash giua chung de trang thai cu, tu lanh khi admin thu lai.
Decision: fallback SQLite giu semantics blob (xoa = xoa cung khoi danh sach) — test 5 ghim dung hanh vi nay, khong phai bug; xoa file test postgresAuthStoreDeleteAccount.test.js cu vi ghim hanh vi deactivate-missing da bo co y; khoa gan vao store thay vi service instance vi co 3 cho construct AuthService (authRoutes/sharedSync/legacyCompat).
Next: viec 2 — cng-gtdy.22 + cng-lpvv (copy tim kiem + 3 test playwright loi thoi). Con lai sau do: cng-7ft6.11, cng-gtdy.24. Moi viec commit rieng, KHONG PUSH.

Done: ui-refresh-2026 Phase 4 (4.1-4.4, epic cng-7ft6, 2026-12-16) — ra soat toan app sach (khong transition-all, palette tho chi con App.css lop dark cu); sua loi R1.4/R9.2: trang Quy tac KPI goi /kpi-rules/unknown-type-codes cho moi nguoi (khach 401, chi doc 403) → chi goi khi co rulesEdit/accountManage, test hoi quy do truoc; viet acceptance.md 56 dong (54 Dat, R1.2 thay boi P9 admin-area, R5.3 chua dat → cng-7ft6.11).
Verify: lint 0 loi; typecheck x2 rc=0; test:safe:all PASS 686/686 file 7650 test (log .tmp/test-runs/20261216-075007-all); build:safe PASS; measure-shell phase 1 sau sua 88 PASS 0 FAIL (truoc 84/4); viewer 39/0; JS tong -1,7% so voi moc truoc Phase 0, preload 698 KB; di 4 luong (khach, dang nhap, 390, toi) anh .tmp/ui-refresh/4.3/.
Risk: thap — mot thay doi code (dieu kien goi hook) + tai lieu.
Decision: Lan cho push 2026-12-16 (doi L11); khong sua to khai that trong luong dang nhap (tranh dong du lieu thu); R5.3 de bead vi la mat do hien thi, cho Lan quyet trong dot chinh sua toi.
Next: Lan se gui danh sach loi/dieu chinh. Viec mo: cng-gtdy.22/.23/.24/.13, cng-7ft6.11, cng-7ft6.8 (hoan), cng-lpvv.

Done: admin G1-G3 nghiem thu + soat ma + dong spec admin-area-upgrade (epic cng-gtdy, 2026-12-16) — chay lai moi cong tren build moi; trinh duyet 4 vai (quan tri, quan ly chi auditView+dataHealthView, nhan vien, khach) x 1440/1024/768/390 x sang/toi/tuong phan cao + ca dung sai (sai mat khau 10 lan, go quyen nguoi giu cuoi, file khong phai ban sao luu, go sai KHOI PHUC, Sao luu ngay don dap, link cu, xem thu, chan may that qua X-Forwarded-For). Sua 2 loi chan go-live: B1 su kien account/session.revoked lo ten may/IP cho nguoi chi co Xem nhat ky (L10) — sysSource loai action session.revoked + detail 404; B2 port readBackupStatus chua noi → o Ban sao luu gan nhat luon "—" va su co backup-stale khong bao gio bat (R6.4) — them createBackupStatusReader. Sua 7 loi nen sua: M1 hai quan tri cung sua quyen mat quyen vua cap (panel gui o vua doi, server ap len quyen hien tai), M2 phien sau tu doi mat khau thieu IP/trinh duyet, M3 cau nhat ky doi quyen hien ma tieng Anh (PERMISSION_LABELS vao packages/domain), M4 chuong Escape + aria-expanded, M5 tieu de in hoa gian chu, M6 hai luat client doc vai tro, M7 bang Nhat ky xuong dong.
Verify: lint 0 loi (2 warning cu); typecheck frontend + server rc=0; test:safe:all PASS 686/686 file 7649 test 0 fail 1 skip (log .tmp/test-runs/20261216-014426-all, +19 ca hoi quy, moi ca do truoc); build:safe PASS (20261216-015140-build); tren ban cuoi: accept-admin-api 35/35 hai lan, accept-public-viewer-api 39 PASS 0 FAIL, measure --api --page p95=86ms page-mode PASS, accept-admin-backup-api 22/22 (dump an toan pg_dump truoc); trinh duyet sau sua p5 10/10, hai quan tri cung sua 3/3; R9.4 tinh lai doc lap 7 tai khoan truoc 028, 0 tai khoan doi quyen thuc te. Bang R1-R13 trong progress.md.
Risk: thap-trung binh — M1 doi ngu nghia PATCH quyen (phan gui len ap tren quyen hien tai; gui du 17 khoa van nhu cu) — full suite + trinh duyet xanh; saveAccounts van ghi ca bang nen sua HAI tai khoan khac nhau cung luc con ghi de duoc (cng-gtdy.23). Cac dong nhat ky cu da ghi ma quyen tieng Anh giu nguyen (nhat ky khong sua).
Decision: phan loai chan go-live / nen sua / gop y trong progress.md; M8 (chu nut Ctrl K + nhan Command Center) de bead cng-gtdy.22 vi dung nhieu helper Playwright; R7.4 khi bat xem khong dang nhap la dung thiet ke 2.3 (ghi gop y); don du lieu thu: xoa han 8 tai khoan accept-* (5 sot tu luot truoc), may gia 10.9.9.9, 6 ban sao luu thu cong cua G1; tai khoan d4viewas (D4) de nguyen cho Lan. Dong D1 cng-gtdy.19 (da commit 07f306a nhung bead sot), dong epic cng-gtdy. CHUA PUSH.
Next: Lan quyet viec push va dua len that (chay migration 028, chon thu muc sao luu, bat X-Forwarded-For o proxy). Viec tiep: cng-gtdy.23 (P2), cng-gtdy.22, cng-gtdy.24, cng-gtdy.13, cng-lpvv.

Done: admin F2 final checks + release note (bead cng-gtdy.21, 2026-12-16) — release-note.md moi (tieng Viet don gian, dung 3 phan spec: nguoi dung thay gi khac, cach xem thu tung view voi ten copy khop UI that — Tinh trang he thong/Nhat ky/Truy cap/Tai khoan/Sao luu, viec quan tri vien phai lam sau deploy: chay migration 028 qua run-migration.mjs, chon thu muc sao luu, proxy chuyen tiep dia chi khach X-Forwarded-For, vai tro khong con tu cap quyen); sua mot loi trong .cutover/measure-admin.mjs phat hien khi chay dung lenh spec — process.exit(0) cuoi mode --api khien --page khong bao gio chay khi goi chung `--api --page` mot lenh, gio ca hai mode chay tuan tu trong cung loi goi.
Verify: 9/9 lenh cua spec xanh, last lines da paste nguyen van trong progress.md — test:safe:all PASS 686/686 file 7630 test 0 fail 1 skip (381.6s, log .tmp/test-runs/20261215-235130-all); lint 0 errors 2 warnings pre-existing; typecheck frontend + server rc=0; build:safe PASS (log 20261215-234709-build); accept-admin-api RESULT PASS (35 checks); accept-admin-backup-api RESULT PASS (22 pass 0 fail — sao luu 830ms khoi phuc 1779ms, LIST COMMIT 14.2 giu nguyen 1-1, file sao luu test da xoa); accept-public-viewer-api 39 PASS 0 FAIL; measure --api --page: p95=88ms non200=0 + 5/5 view endpoints=1 requests=1 bad=0 page-mode PASS.
Risk: thap — F2 khong sua production code (chi release-note.md moi + measure script nam trong .cutover gitignored); moi verify chay tren dist moi nhat (build:safe 23:47) + Postgres test stack that.
Decision: probe endpoint dung /api/v4/auth/login (400 = song) thay vi /api/system/health (khong ton tai, 404); accept chain chay tuan tu trong mot batch file vi lockout test cua admin-api co sleep — tranh song song dung nhau tai khoan test; test stack da dung sau verify (ca 5001 va 4180 da connection-refused). Push van treo cho Lan yeu cau nhu thuong le.
Next: HET SPEC CHINH — A0 den F2 xong toan bo. Spec ghi ro G1-G3 acceptance chay boi stronger model khi Lan yeu cau: DUNG o day, bao cao Lan, KHONG bat dau G1. Bead mo con lai ngoai spec: cng-lpvv (2 playwright failures pre-existing tu E1), cng-1clf (y tuong popup AI). Commit F2 xong la ket thuc chuoi.

Done: admin F1 lighter first load (bead cng-79ep, 2026-12-16) — chunkStrategy.js them category vendor-xlsx (pattern /^xlsx$/ priority 4, disjoint nen chi can thang vendor-misc) tach xlsx ~420KB ra khoi vendor-misc bi preload; measure-admin.mjs viet lai 3 mode: dist (admin regex starts-with theo design 12 — regex cu bao adminChunksKB=0 sai), --api (login + overview x20 in p95), --page (playwright do tung view admin, PASS criterion distinct endpoint paths = 1 vi dev StrictMode double-fire la noise).
Verify: chunkStrategy tests 39/39 (3 rows DO truoc: node_modules/xlsx path, pnpm store path, khong roi vendor-misc/react-dom); build:safe PASS; measure dist preloadJsKB=698 (giam 46% so voi A0 1286, muc tieu <=900), vendor-xlsx vang khoi preload, adminChunksKB=83 <=110; --api p95=109ms <300ms tren stack that; --page tren production preview 5/5 view endpoints=1 requests=1 bad=0 PASS; preview mo duoc khong blank page + Excel export tai file bao-cao-kpi-01-12-2026-31-12-2026.xlsx 190559 bytes (~186KB) — bang chung vendor-xlsx lazy-load dung sau tach; lint 0 loi (2 warning pre-existing); typecheck:frontend exit 0; full suite test:safe:all PASS 686/686 file 7630 test 0 fail 1 skip (371.8s, log .tmp/test-runs/20261215-231346-all).
Risk: thap — tach chunk la build-time only, Excel export (nguoi dung xlsx nhieu nhat) da verify end-to-end tren production preview; vendor-misc con 176KB chi sonner/cmdk nho eager nen khong tach them (dung design 12); khong circular vendor chunk (React leaf tests xanh, preview khong blank).
Decision: --page do tren production preview (vite preview port 4180) thay vi vite dev — spec chi noi port 4180 ma dev StrictMode khien khong bao gio dat "one request per view"; vite preview proxy /api duoc trong vite version hien tai (xac nhan content-type json) nen khong sua vite.config; PASS criterion dem distinct endpoints thay vi raw requests cho robust tren ca dev (in ca hai so); playwright import qua @playwright/test vi repo khong co dependency playwright truc tiep. Chi tiet progress.md.
Next: task F2 — final checks + release-note.md (Vietnamese, plain words: what changed, how to try each view, post-deploy admin actions: migration 028, backup folder, proxy forward client address, roles no longer grant). Chay lai toan bo verify: test:safe:all, lint, typecheck x2, build:safe, 3 accept scripts, measure --api --page — roi STOP bao cao Lan, KHONG bat dau G1. Do kho LOW. Het F2 la xong spec chinh (con G acceptance khi Lan yeu cau).

Done: admin E4 token sweep shell files + error boundary copy 10.9 (bead cng-9n2r, 2026-12-16) — RuntimeErrorBoundary viet lai: copy 10.9 (Trang nay gap loi / Tai lai trang. Neu van loi, bao quan tri vien kem thoi diem xay ra. / nut Tai lai trang) o ca hai muc panel+page, nut goi window.location.reload() that thay vi reset state (Lan chot khi duoc hoi); bo copy overrides o AppRoot/AppShellFrame/KPICalculator, xoa dead i18n keys shell.error.*; token sweep raw palette -> --ds-* trong PageSkeleton, ThemeToggle (hover dung --ds-surface-muted vi surface-raised trung mau card trong light), CommandCenter + 3 file command-center (bo backdrop-blur theo convention overlay bg-black/50 cua repo), 4 file stray F15 (App.tsx, AppShellAsyncStates, PageSizeControl, CompanySummaryTable); fix blast radius E1 trong playwright utils loginAsAdmin (nut mo Dang nhap exact, fill theo label Ten dang nhap/Mat khau, dau hieu signed-in la trigger AccountMenu vi Dang xuat gio nam trong dropdown) + runtime-login-smoke copy.
Verify: grep gates UI skill 11.5 in ra khong gi tren moi file da dung (done-when cua spec); batch touched files 34/34 pass (boundary tests pin copy 10.9 + hanh vi reload); lint 0 loi (2 warning pre-existing); typecheck:frontend exit 0; full suite test:safe:all PASS 686/686 file 7627 test 0 fail 1 skip (log .tmp/test-runs/20261215-220535-all); browser check tren stack that PASS 12/12 — copy 10.9 verbatim ca light+dark, screenshots .tmp/e4-shots/ kiem truc quan (panel do semantic tren surface tokens, skeleton dung do tuong phan); playwright lazy-tab-shell test 2 (error boundary khi lazy chunk loi) PASS tren production build (vite preview, dist da rebuild vi dist cu tu truoc E1).
Risk: thap — token sweep la thay doi thuan tuy visual (grep gates + screenshots xac nhan); error boundary doi hanh vi nut tu reset sang reload that nhung do la muc dich copy moi; hai diem can theo doi: dist/ frontend phai rebuild truoc khi chay playwright (preview serve dist, khong phai dev server) va typecheck bi OOM neu chay song song heavy processes — chay tuan tu.
Decision: copy 10.9 + reload that ca hai muc la quyet dinh cua Lan; tu quyet ky thuat (quy tac 5): hover ThemeToggle surface-muted, bo backdrop-blur theo convention repo, xoa dead keys, fix playwright helpers trong cung slice vi nho + block verify. 2 test con lai cua lazy-tab-shell FAIL nhung pre-existing tu thoi E1 (test 1 focus admin root, test 3 trang ket Dang tai Bao cao KPI nen quick action khong render — khong lien quan E4) da mo bead cng-lpvv dieu tra rieng; runtime-login-smoke da va copy nhung chua chay lai duoc vi can backend that sau preview; cac spec khac dung loginAsAdmin chua re-run (grep copy cu da sach).
Next: task F1 — lighter first load (chunkStrategy.js + measure-admin.mjs --api --page; do kho MEDIUM; preloadJsKB it nhat 30% duoi so A0, vendor-xlsx tach chunk, adminChunksKB toi da 110; checkpoint: build:safe + accept scripts + measure). Roi F2 final checks + release note la het spec chinh (con G acceptance khi Lan yeu cau).


Done: admin E3 Ctrl K tim kiem server (bead cng-cyma, 2026-12-15) — server search.ts them staffReportKey (ban sao dung normalizeName client: collapse whitespace, NFD, bo combining marks, lowercase, giu nguyen chu đ) va href staff dung key do; client reportLinks staffReportHref normalize inline — hai phia cung mot key nen ReportViewer mo dialog chi tiet dung nguoi. SPEC BUG phat hien bang browser probe: design 11.2 viet staff={ho ten} nhung param trang bao cao la key khong dau — ten co dau khong match, dialog khong mo, param bi go sau ~4s; da amend design 11.2 cho khop. Client E3 (phien truoc): commandCenterCommands chi con navigation/theme/auth, useCommandCenterState debounce 250ms + race guard, adminApi.search, CommandCenter render server groups copy 10.7, xoa pinStorage/commandCenterUsage + test pin.
Verify: batch chinh 50/50 pass (du 9 hang test spec + key normalized + edge case chu đ %C4%91o+thi+lan); blast radius 58/58 (legacyReportingBridge, appShellUrlState, appShellWorkflowState, appShellNavigation); lint 0 loi (2 warning pre-existing); typecheck frontend+server exit 0; build:server-v4 xanh; browser check tren stack that PASS 8/8 ca hai case (Duong Hoang Huy dialog mo dung nguoi param stable; Do Thi Lan key đo thi lan dung); full checkpoint test:safe:all PASS 8 lo 686/686 file 7626 test 0 fail 1 skip (393.6s, log .tmp/test-runs/20261215-211527-all).
Risk: thap — thay doi tap trung command-center + 1 ham server search; full suite xanh toan bo; staffReportKey server la ban sao normalizeName client (da doi chieu tung buoc) nhung la hai diem code song sinh — neu sau nay mot ben doi, key lech nhau (chua co shared package cho ham nay).
Decision: key normalization la chi tiet ky thuat (design 11.2 tu chi dinh "the params ReportViewer.tsx reads" + yeu cau browser verify land dung nguoi) nen khong dung hoi Lan — da amend design cho khop implementation; server khong dung stripDiacritics co san (legacy-normalizers) vi ham do bien đ thanh d, sai voi key that cua report rows (probe xac nhan); test commandCenter pin href client xay bang key normalized, khong dung href server nguyen van. Bai hoc van hanh: typecheck/lint bi OOM khi chay cung luc voi stack test + vite — tat stack truoc khi gates.
Next: task E4 — token sweep shell files (ThemeToggle, PageSkeleton, errorBoundaries, CommandCenter + 9 stray classes cua F15; do kho LOW; chi con E4 roi F1/F2/G). Co the tiep tuc phien nay.


Done: admin E2 chuong thong bao 4 hop thu (bead cng-2mul, 2026-12-15) — useAdminInbox.js moi (goi /api/v4/admin/inbox dung 1 lan mount khi resolveAdminViews co muc + da dang nhap, refetch stable theo enabled, KHONG interval/stream, loi swallow ve rong, guest khong bao gio goi); NotificationCenter.tsx viet lai hoan toan: xoa live events/EventSource/history/unread/mark-all-read/group-theo-ngay + moi raw palette class, con dung 4 hop thu (quan tri -> phieu diem -> dong bo -> ma loai hinh), badge = slips + sync + (unknown codes ? 1 : 0) + admin count, mo chuong la mot lan refetch inbox quan tri, admin rows render text + a href cho action, van lang command open:notifications; i18n copy 10.7 (title Viec can ban xu ly, ariaLabel kem count, empty Khong co viec nao dang cho ban, footer link Xem tinh trang he thong chi khi mo duoc status nguoc lai cau Chuong chi hien viec thuoc quyen cua ban, cac key cu xoa theo component cu); notificationAccess.js P9 chi can auth.username khong doc notificationView; cleanup xoa notificationClient.js + test cua no (khong con importer) + xoa alerts.notifications/notificationsStream khoi apiRoutes.js kem test pin.
Verify: notificationCenter.test 23/23 (du moi hang test cua spec — zero alerts requests, khong admin views khong goi inbox, holder 1 lan mount + 1 lan mo, count 4 hop thu, incident row text+action link, footer theo quyen status, guest khong chuong, 3 hop thu cu giu nguyen hanh vi); notificationAccess 7/7; grep gates UI skill sach raw palette/transition-all; lint 0 loi (2 warning pre-existing); typecheck:frontend exit 0; browser check playwright tren stack that (Postgres test, API 5001, UI 4180) PASS 7/7 — sau login + 3 lan doi tab (To khai -> To doi -> Quan tri) KHONG MOT REQUEST NAO toi /api/v4/alerts/*, dung 1 request admin/inbox, bell copy moi hien, panel title dung, footer link hien cho admin (request list da paste trong progress.md); test:safe:all PASS 687/687 file, 7613 test 0 fail 1 skip (482.0s, log .tmp/test-runs/20261215-195046-all).
Risk: thap — additive + xoa file da chung minh khong con importer; server routes alerts giu nguyen theo spec (bead phu T14 cng-whxh da mo); component mount mot lan trong shell qua topBarEnd nen khong remount khi doi tab.
Decision: copy chuong dua vao i18n keys thay vi constant trong component (khop convention toan app — moi copy UI di qua t()); demoMode dong 789 con mock endpoint chet /api/v4/alerts/notifications — KHONG xoa o day vi ngoai Files list, da ghi chu vao bead cng-onyk xu ly gop; blocks admin inbox dat TRUOC phieu diem vi incident la viec khan nhat (design khong ep thu tu, test pin thu tu nay). Chi tiet progress.md.
Next: task E3 — Ctrl K rework (CommandCenter.tsx + command-center/* + adminApi search; do kho MEDIUM; debounce 250ms, race response, removed command ids, admin views duoi Di toi khi duoc phep, khong animation class). Roi E4 token sweep shell files, het nhom E la xong spec chinh (con F1/F2).



Done: admin E1 dang nhap + doi mat khau forced mustChangePassword (bead cng-xc6y, 2026-12-15) — Login.tsx viet lai: form onSubmit (Enter submit), label htmlFor + name/autoComplete, nut Hien/An type=button, loi role=alert, validate trong o client (cau chuan + focus o trong dau tien), cau server 401/429 hien nguyen van, bo placeholder admin; ChangePasswordDialog.tsx viet lai voi forced mode khi mustChangePassword (khong nut close/Huy, Escape + click ngoai khong dong, nut Dang xuat), client validation mismatch/same-as-current, toast Da doi mat khau.; App.tsx tu mo forced dialog theo session; i18n keys login.*/changePassword.* theo copy 10.8; localAuth.js: toUserFacingLoginError passthrough cau server (chi network error dung cau khong ket noi may chu), BUG THAT requestJson extract payload.error.message (server tra error la object — truoc day nguoi dung thay [object Object]), cau validate trong cap nhat copy chuan; types them mustChangePassword vao AuthAccountView; ui/input.tsx forward ref; tests moi login.test.jsx + changePasswordDialog.test.jsx, va auth.test/mockApiState (error shape object)/playwright smoke/e2e.login-import theo the gioi moi.
Verify: 3 file test E1 30/30 (du 10 hang test cua spec); batch blast radius 25 file 246/246 sau khi va e2e.login-import; lint 0 loi (2 warning pre-existing); typecheck:frontend exit 0; browser check playwright tren stack that PASS 32/32 tren 4 combo (1440/390 x sang/toi) — cau server nguyen van, forced dialog khong dong bang Escape/click ngoai/khong nut Huy, toggle Hien/An, focus username; screenshots 1440+390 da xem truc quan dung copy/layout/token dark; test:safe:all PASS 688/688 file, 7608 test 0 fail 1 skip (382.7s, log .tmp/test-runs/20261215-192003-all) — bat buoc vi requestJson doi semantics cho moi endpoint.
Risk: thap-trung binh — requestJson doi error extraction cho moi API call nhung full suite xanh toan bo; shape loi mock/test da chuan theo server that {error:{code,message}}.
Decision: giu requestJson extract error.message cho MOI endpoint vi shape server thong nhat toan API (blast radius cover bang full suite); nhanh validate trong trong login() cap nhat copy du unreachable tu UI (Login validate client truoc); securityHardening.test giu fixture cu — payload mock khong assert, ngoai scope; console noise 401 trong browser check la lan nhap sai co y (expected). Chi tiet progress.md.
Next: task E2 — chuong thong bao (NotificationCenter.tsx, useAdminInbox.js, xoa notificationClient khi unused, canShowNotifications khong doc notificationView; do kho MEDIUM; mo bead phu cho server routes alerts khong con client — KHONG xoa server routes; KHONG duoc doi usePointSlipInbox/useSyncInbox/useUnknownTypeCodes). Roi E3 Ctrl K, E4 token sweep.


Done: admin D6 chuyen mach + xoa trang quan tri cu (bead cng-cz7e, 2026-12-15) — xoa 3 module server SQLite-only (backup/data-health/duplicate-policy) khoi build-v4-app/module-catalog/index.ts + CLI run-backup; xoa DataHealthDashboard+data-health-dashboard/ (8 file), AccountManager+account-manager/ (6 file), AuditLog.tsx, ExportAuditReport.tsx, lib/auditLog.js + toan bo test cua chung; appShellNavigation xoa 4 shell tab cu, alias canonicalize idempotent trong planTabShellWrite (?tab=health->admin+view=status, accounts->view=accounts, audit->view=log, export-audit->view=log&area=export), injection view ca hai chieu (deep-link + lenh activeTab in-app), rail holder dung 7 muc/guest 6; access shape moi ADMIN_VIEW_IDS [status,log,access,accounts,backup]; readers commandCenter/appShellWorkflowState/useKpiShellState/ReportCenterPanel/useKpiPermissions cap nhat; ReportViewer/ScheduleView go khung sub-tab Lich su xuat; go pushAuditLog/getAuditLogs/clearAuditLogs khoi 9 store + storeRuntime + buffer audit write-only trong filterPresets server + key audit_logs_v1 trong demoMode; apiRoutes xoa dataHealth/duplicatePolicy/backups/exportsAudit/adminAuditExport/meta (meta unused — spec cho phep); xoa 53 i18n key account.* chet; runtime-v4-admin.mjs + runbook cap nhat lenh backup cu.
Verify: test:safe:all PASS 686/686 file, 7589 test 0 fail 1 skip (363.7s, log .tmp/test-runs/20261215-182816-all) — luu y lan chay nay con entry apiRoutes meta, sau do xoa meta theo spec (grep chung minh 0 consumer) + verify rieng apiRoutes.test 2/2; build:safe PASS 3/3 buoc (log 20261215-183451-build); accept-admin-api RESULT: PASS (35 checks) tren dist moi + Postgres that; accept-public-viewer-api 39 PASS 0 FAIL; 3 endpoint cu xac nhan 404 tren stack that (/api/v4/data-health/summary, /backups/summary, /duplicate-policy), /api/v4/admin/backups song (401); hai done-grep cua spec rong; lint 0 loi (2 warning pre-existing); typecheck frontend+server xanh. Bon regression do sweep sot da bat duoc nho checkpoint full-suite va sua (v4RolloutStatus pin module list, auth.test shell tabs, skipLink mock thieu fetchWithAuth, apiRoutes test pin routes cu).
Risk: trung binh — day la task xoa file hang loat nhung full suite + build + accept scripts deu xanh tren cay cuoi; playwright validation chua chay (bead cng-qiy9, visual-regression can baseline admin moi); lenh `pnpm backup:run` khong con — nguoi van hanh doc runbook moi (thao tac qua Quan tri > Sao luu).
Decision: xoa CLI backup:run cung module SQLite-only theo T14 (runbook da huong PostgreSQL); healthcheck-core giu nguyen vi block chet co guard unreachable (bead cng-p9sw); demoMode chi go audit_logs_v1, mock endpoint cu de bead cng-onyk; playwright migration sau tach bead cng-qiy9 vi mockApiState chua ho tro /api/v4/admin/*; canonicalize alias o planTabShellWrite la mot nguon truth duy nhat. Bai hoc van hanh lap lai: truoc khi nghiem thu LUON kiem process node cu tren port 5001 (lan nay server tu 10:54 sang phuc vu dist cu khien accept scripts chay nham — da kill va chay lai). Chi tiet progress.md.
Next: task E1 — dang nhap/doi mat khau forced mustChangePassword (Login.tsx, ChangePasswordDialog.tsx, App.tsx, i18n login keys; do kho MEDIUM). Roi E2 chuong thong bao, E3 Ctrl K, E4 token sweep.


Done: admin D5 muc Sao luu (bead cng-gtdy.20, 2026-12-15) — backup/AdminBackupView.jsx (350 dong) + BackupTable.jsx (88) + BackupDialogs.jsx (99: FolderDialog + UndoRestoreDialog) + RestoreDialog.jsx (229) + backupHeadline.js (34) + backupCopy.js (90, re-export qua adminCopy.js): banner lastRestore kem Hoan tac confirm dialog, headline 4 trang thai (ok/never/stale/off), thanh cai dat (bat/tat + gio + giu lai 7/14/30/60 + Luu tai + Doi thu muc giu mo khi 400 directory_not_writable), Khoi phuc tu file (upload octet-stream mo RestoreDialog), Sao luu ngay (disable khi dang chay + refetch), bang 6 cot (`Khác phiên bản cấu trúc` khi restorable false, Tai ve co auth), RestoreDialog (preview khi mo, bot/them/Giong nhau/otherTablesDiffer, KHOI PHUC trim case-insensitive + mat khau, 403 wrong_password giu dialog + xoa mat khau sau moi phan hoi). adminApi them 8 ham backup/restore; AdminPage dang ky lazy backup.
Verify: tests/adminBackupView.test.jsx 15/15; regression admin 9 file 108/108; lint 0 loi (2 warning pre-existing tests/server-v4); typecheck frontend exit 0; browser that UI 4180 (1440/1024/768/390 sang/toi) consoleErr=0 pageErr=0 failedReq=0 scrollW=clientW contentToFirstRow=185px, FolderDialog + RestoreDialog preview that + guest pass (adminTabs=0 authFailures=0) da kiem.
Risk: thap — additive trong admin/backup, chi dang ky lazy `backup` trong AdminPage.tsx va mo rong adminApi/adminCopy.
Decision: tinh stale >= 48h + noi lastError neu co (8.3 khong co lastError/settingsChangedAt); bat/tat bang checkbox kem select gio; actor null hien He thong, directory null hien Mac dinh (data/backups-v4); tach backupCopy.js + BackupTable.jsx giu moi file < 400 dong — chi tiet progress.md.
Next: task D6 — chuyen mach va xoa trang cu (HIGH, checkpoint: test:safe:all + build:safe + accept scripts). Khuyen nghi mo phien moi cho D6 vi la task HIGH co nhieu xoa file va checkpoint.


Done: admin D4 muc Truy cap + banner xem thu + man hinh may bi chan (bead cng-dubn, 2026-12-15) — access/AdminAccessView.jsx (302 dong) + access/AccessTables.jsx (3 bang phien/may/lich su tach rieng) + access/accessMachine.js (quy tac ten may label/ten mang/Chua co ten): strip 4 o nguyen van 10.5, segmented 3 mode ghi mode len URL, dong may dang dung hien "May ban dang dung" khong nut, canh bao forwarding + vo hieu Chan may, dialog dat ten/chan may qua AlertDialog, 409 hien nguyen cau server, lich su Tai them theo cursor trong component state. appShell/ViewAsBanner.jsx nguyen van 10.9 (nut Thoat xem thu goi stopViewAs roi loadSession, toast thanh cong); appShell/MachineBlockedScreen.jsx thay TOAN BO shell khi machineBlocked. localAuth.js: shell-state emitter (getShellState/subscribeShellState), inspectShellBlocking trong fetchWithAuth — 403 machine_blocked set state, 403 view_as_read_only toast cau server roi tai lai phien MOT LAN voi guard chong tai nhap, loadSession gan viewAs/viewAsBy tu payload goc, sanitizeUserForSession giu mustChangePassword. App.tsx subscribe + render blocked screen/banner, sessionVersion tang thi dong bo auth. adminCopy block ACCESS + SHELL_STATES nguyen van; adminApi getAccess/getAccessLogins/patchMachine/revokeSession/startViewAs/stopViewAs.
Verify: 2 file test D4 15/15 du 8 dong bang; regression admin 89/89 (8 file); regression shell/auth 16/16 sau khi bo sung export moi vao mock; lint 0 loi (2 warning pre-existing tests/server-v4); typecheck frontend exit 0; test:safe:all PASS 7636 test 0 fail 1 skip (712 file, 439.8s; log .tmp/test-runs/20261215-143820-all); browser that 1440/390 sang/toi khong loi console/request, scrollW=clientW moi man hinh (ke ca sau refactor); flow xem thu END-TO-END PASS marker VIEWAS-E2E-OK — banner dung copy, menu mat muc Quan tri theo quyen viewer, thoat xem thu dung toast.
Risk: trung binh — da sua localAuth + App.tsx (core shell) nhung heavy suite xanh toan bo; man hinh machine_blocked khong kiem end-to-end bang browser (chan may that se khoa luon trinh duyet kiem thu) — cover bang unit test emit + component + wire.
Decision: khong them nut Xuat Excel lich su dang nhap (copy Fixed 10.5 va API 7.4 deu khong co); shell-state qua emitter nho vi design 7.6 chi dinh fetchWithAuth; them copy ACCESS.actionError + SHELL_STATES.viewAsExitError vi design khong fix cau loi cac thao tac nay; hai bug that da sua kem regression test — vong lap vo han reload phien khi 403 view_as_read_only (guard mot lan) va inspectShellBlocking clone() khong defensive pha response chinh; bug cuon ngang mobile do span.sr-only trong th thieu containing block, fix bang relative tren th. Chi tiet progress.md.
Next: task D5 — backup view (sao luu/khoi phuc trong trang Quan tri; do kho MEDIUM). Luu y E1 ep doi mat khau tam (mustChangePassword forced mode) chua lam — thuoc slice E.


Done: admin D3 muc Tai khoan (bead cng-pijc, 2026-12-15) — accounts/AdminAccountsView.jsx (strip 5 o count+label chung element, status ghi explicit len URL; toolbar; bang 7 cot; deep-link create=1/account), AccountPanel.jsx + AccountPanelSections.jsx (PATCH full 17 keys + toast, 409 last_admin revert, doi vai tro, reset/xoa/khoa co confirm dialog, deleted chi Khoi phuc), AccountCreateDialog + ResetPasswordDialog/TemporaryPasswordDialog (mat khau tam mot lan, khong window.confirm/prompt), PermModeTable (chi active), adminApi endpoints /api/v4/auth, adminCopy block ACCOUNTS nguyen van 10.4.
Verify: 2 file test D3 28/28 du 17 dong bang; regression admin 88/88 (8 file); lint 0 loi; typecheck frontend exit 0; browser that 1440/390 sang/toi khong loi console/request/cuon ngang, panel va dialog tao mo dung.
Risk: thap — additive trong admin, chi dang ky view trong AdminPage.tsx.
Decision: conflict username map theo error code sang cau Fixed; mat khau tam la text that; admin role hien Khong can trong panel — chi tiet progress.md.
Next: task D4 — access view + view-as banner + blocked screen (access/AdminAccessView.jsx, ViewAsBanner.jsx, MachineBlockedScreen.jsx, localAuth session fields; do kho MEDIUM).

Done: admin D2 muc Nhat ky (bead cng-33wd, 2026-12-15) — log/AdminLogView.jsx (bo loc q/area/actor/range ghi URL + dung mot refetch, o chu debounce 300 ms; tai them theo cursor before=nextBefore; tai CSV qua blob co auth), log/LogDetailPanel.jsx (tieu de nhan khu vuc, facts may chu, bang Muc/Truoc/Sau, mo doi tuong la <a href> that, xem moi viec cua nguoi dat actor + dong panel), log/logFilters.js (range today/7d/30d/custom -> from/to gio VN), adminApi/adminCopy mo rong, AdminPage dang ky lazy log.
Verify: adminLogView 18/18; regression admin 38/38; lint 0 loi; typecheck frontend exit 0; browser 1440/390 sang/toi sach (khong loi console/request/cuon ngang), panel mo dung voi facts may chu; do that trong browser 86px (nguong 220px).
Risk: thap — additive trong admin, chi mot dong dang ky trong AdminPage.tsx.
Decision: select Moi nguoi gom nguoi tu du lieu da tai (design khong noi nguon; khong co endpoint nao cho auditView) — chi tiet progress.md.
Next: task D3 — muc Tai khoan (accounts/AdminAccountsView.jsx + AccountPanel + AccountCreateDialog + ResetPasswordDialog + PermissionTable; do kho HIGH). Khuyen nghi mo phien moi.

Done: admin D1 khung trang Quan tri + muc Tinh trang he thong (bead cng-gtdy.19, 2026-12-15) — AdminPage.tsx (muc theo quyen, ?view=, lazy tung muc), adminAccess/adminFormat/adminCopy/adminApi, status/AdminStatusView.jsx (mot getOverview, dai so, viec can xu ly theo quyen, kho du lieu partRow, thong tin ky thuat chi accountManage); tab admin + adminViews trong appShellNavigation; cold-load 2.3 bang co authResolved qua App/useKpiShellState/KPICalculator. Sua kem loi B4 activityToday dem 0 (moc nua dem VN sai).
Verify: 87/87 test task + shell; adminOverview server 33/33; lint 0 loi; typecheck frontend + server exit 0; anh 1440/390 sang/toi da xem, khong loi console/cuon ngang; link sau giu URL; test:safe:all xem progress.md.
Risk: thap-trung binh — App.tsx/useKpiShellState doi luong khoi dong (co mac dinh true nen noi goi cu khong doi).
Decision: muc D2-D5 de khung trong; nut Kiem tra lai du lieu o dong tinh trang; mau loi text-ds-destructive (bead cng-gtdy.18 cho token -text thieu).
Next: task D2 — muc Nhat ky (log/AdminLogView.jsx, LogDetailPanel.jsx).

Done: admin C3 nghiem thu sao luu/khoi phuc tren test stack (bead cng-gtdy.17, 2026-12-15) — pg_dump an toan .tmp/cutover-before-c3.sql (5.5 MB, 36 bang; GIU toi khi G1 qua); rebuild + restart API; .cutover/accept-admin-backup-api.mjs moi (gitignored, tu choi chay ngoai test stack) chay khoi phuc THAT lan dau.
Verify: accept-admin-backup-api RESULT: PASS (22 pass, 0 fail) — bang nghiep vu khop tuyet doi sau khoi phuc va luc cuoi, hoan tac dua tai khoan tro lai, phien admin song, system_events chi tang; sao luu 808 ms, khoi phuc 1,839 ms; LIST COMMIT 14.2 1→1; accept-public-viewer-api 39 PASS 0 FAIL; checkpoint test:safe:all xem progress.md.
Risk: thap — khoi phuc da chay that 1 lan + hoan tac tren 34,937 dong; ban dump ngoai ung dung van giu.
Decision: "counts equal before" ap cho bang ngoai T5; script xoa file sao luu cua no chi khi PASS.
Next: task D1 — khung trang Quan tri + muc Tinh trang he thong (giao dien; doc kpi-ui-craft + mockup truoc). Khuyen nghi mo phien moi (het nhom C).

Done: admin C2 restore, maintenance, undo, upload (bead cng-gtdy.16, 2026-12-15) — restorePlan.ts thuan (sortTablesByDependency cha truoc con + chu trinh restore_unsupported, chooseRestoreSet theo T5, insertableColumns, computeNextvalCount tran 5,000,000), maintenance.ts (co RAM + guard 503 maintenance tru hai route khoi phuc), restoreRunner.ts (8 buoc 8.4 dung thu tu; mot giao dich DELETE/INSERT jsonb_populate_recordset + nextval, KHONG TRUNCATE/setval; moi duong loi ROLLBACK + tat bao tri; preview + upload), backupRoutes.ts them upload/undo-restore/restore-preview/restore (292 dong), build-v4-app wiring PG-only: guard sau csrf, restore dung backupRunner.lock, prerestore qua runner rieng.
Verify: 3 file test cua task 57/57 (du 25 dong bang); regression admin+auth 406/406; test:safe:server PASS 2810 test 0 fail 1 skip (227 file); lint:server-v4 + typecheck:server-v4 exit 0. Chua chay khoi phuc that (dung chi thi; danh cho C3).
Risk: trung binh — code khoi phuc chi duoc kiem qua pool gia; C3 la lan dau chay that tren test stack (phai co pg_dump an toan truoc). Guard bao tri chi o PG mode.
Decision: cong thuc 7f doc la "0 khi nextval ke tiep da > max"; prerestore qua runner lock rieng; restore_unsupported 500 code rieng; cau nothing_to_undo tu dat; upload doi header kind upload; otherTablesDiffer bo qua bang T5; don bead trung cng-gtdy.7/.9.
Next: task C3 — nghiem thu sao luu/khoi phuc tren test stack (checkpoint): pg_dump trong kpi-cutover-db ra .tmp/cutover-before-c3.sql TRUOC, rebuild + restart (kill process cu port 5001), script .cutover/accept-admin-backup-api.mjs, test:safe:all. Khuyen nghi mo phien moi.

Done: admin C1 backup writer/list/settings/schedule/download (bead cng-gtdy.15, 2026-12-15) — module server-v4/src/modules/admin/backup/ gom 5 file: backupFormat.ts (gzip JSON-lines, header JSON thuong dong dau, rows la TEXT THO jsonb_agg — tuyet doi khong JSON.parse nen so lon 9007199254740993 giu nguyen chu so, sha256 cuoi file, BackupInvalidError cho moi sai khac; id pattern kpi-yyyymmdd-hhmmss-kind.kpibak; formatSizeVi '812 KB'/'4,2 MB'; formatHmDdMmYyyy cho event), backupStore.ts (settings config_documents key backup_settings_v1 mac dinh enabled/time 02:30/keep 14/directory null; validate time HH:mm + keep trong [7,14,30,60]; probeWritable cho directory_not_writable cau nguyen van; listBackupItems doc header newest-first bo qua file hong; prune giu keep auto + 5 prerestore + 3 upgrade khong bao gio xoa manual/upload; backupFilePath null cho id xau — khong bao gio join path tu id chua kiem), backupWriter.ts (query base tables public tru _migrations/_cutover_backfill_checkpoint/auth_sessions; settings doc TRUOC transaction; MOT transaction BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY doc tung bang bang mot SQL count + jsonb_agg(to_jsonb(t))::text; COMMIT roi moi ghi file; busy lock object injectable chia se cho restore o C2 — 2 backup dong thoi cai sau 409 backup_busy; loi ghi backup/failed roi rethrow, lock release finally; auto xong thi prune loi prune chi log), backupRoutes.ts (GET /admin/backups shape 8.3 restorable = schemaVersion khop; POST tao manual; PUT settings validate + probe + onSettingsChanged hook reload cron; GET /:id/download id xau 400 invalid_request, thieu 404 not_found, stream octet-stream attachment + event backup/downloaded 'Tai ban sao luu {HH:mm dd/mm/yyyy}'; requireView('backup') — auditView-only 403 dataHealthManage 200), backupSchedule.ts (factory SYNC vi buildV4App sync — handle co ready promise; cron node-cron injectable chay auto theo time khi enabled; computeNextRunAt null khi enabled=false; timer upgrade 10s backup kind upgrade CHI KHI schema version cao hon marker backup_upgrade_marker_v1 — restart cung version khong backup lai; reload thang race voi init; stop huy ca cron lan timer). Wiring build-v4-app: chi khi co declarationsPagePool (PG mode), dispose goi backupSchedule.stop(), runner chia se cho admin router. .cutover/accept-c1-backup.mjs moi (gitignored).
Verify: adminBackupFormat 14/14 + adminBackupStore 12/12 + routes/schedule gop 36/36 — du 13 dong bang test bat buoc cua task + wiring/race rows; regression admin+auth 225/225 xanh; lint:server-v4 + typecheck:server-v4 exit 0; checkpoint full suite sau moi sua doi: PASS 7474 test 0 fail 1 skip (700 file, 400.9s; log .tmp/test-runs/20261215-090751-all). Tren test stack that (rebuild + restart): node .cutover/accept-c1-backup.mjs ket thuc RESULT: PASS (23 pass, 0 fail); METRICS theo yeu cau task: size 1,013,647 bytes (~990 KB), rows 34,894, duration ~950ms cho toan bo database test; events DB that dung copy: backup/created 'Sao luu thu cong xong, 990 KB', backup/downloaded 'Tai ban sao luu 09:16 15/12/2026', backup/settings 'Doi lich sao luu'. File test da cleanup.
Risk: thap-trung binh. Moi la additive trong module admin; wiring build-v4-app chi them o postgres mode. Luu y van hanh lap lai: truoc khi nghiem thu luon kiem Get-NetTCPConnection -LocalPort 5001 va kill process node cu (bai hoc B4/B6 da xay ra lai o C1).
Decision: (a) settings doc truoc transaction — khong phai du lieu snapshot can nhat quan, test ghim BEGIN truoc moi table-read + COMMIT cuoi thay vi vi tri dau; (b) computeNextRunAt null khi enabled=false — UI lay trang thai tu settings.enabled; (c) upgrade backup chi khi schema CAO HON marker — restart cung version khong phai 'changed' nen khong backup lai; (d) writeFileSync mot lan tu buffer RAM — file hong do crash giua ghi bi sha256/gzip tu choi khi restore, design khong yeu cau atomic; (e) module backup cu server-v4/src/modules/backup/ (SQLite) KHONG DONG — T14 xoa o nhom D.
Next: task C2 — restore, maintenance, undo, upload (R6.2, R6.3; design 8.3-8.5; difficulty VERY HIGH, task lon nhat nhom C) — se tai dung runner.lock/createBackupLock cua backupWriter va readBackupBuffer cua backupFormat, KHONG tao lock rieng; restorePlan.ts thuan tuy (sortTablesByDependency/chooseRestoreSet/insertableColumns). Bead follow-up cng-nyzi (P3): wire readBackupStatus cua overview vao backup store that — gan vao C2/D. Khuyen nghi mo phien moi vi C1 dai va C2 rat lon.

Done: admin B6 view-as tren server + accept-admin-api.mjs (bead cng-gtdy.14, 2026-12-15) — design 4.6 day du: authShared.ts VIEW_AS_COOKIE_NAME 'kpi_view_as' + VIEW_AS_TTL_MS 30 phut + set/clearViewAsCookie cung co nhu kpi_session (httpOnly lax secure-theo-moi-truong) nhung KHONG kem csrf vi moi ghi bi chan; getSessionTokenFromRequest uu tien kpi_view_as khong rong (kpi_view_as rong thi fallback kpi_session) — thay doi DUY NHAT cua cach resolve phien nen moi noi tieu thu session tu dong thay. adminViewAsRoutes.ts: POST /admin/view-as bat accountManage tren phien THAT — doc kpi_session truc tiep tu cookie, khong qua resolved token; 409 view_as_active (cookie xem-thu da co), 409 self_forbidden, 404 not_found cho target khong active; tao phien target voi viewAsBy=actor ttlMs 30 phut, event account/view_as.start summary dung design. POST /admin/view-as/stop luon 200, xoa dung phien do, clear cookie, event view_as.stop actor = view_as_by cua phien. viewAsWriteGuard.ts: kpi_view_as khong rong + method khac GET/HEAD/OPTIONS thi 403 view_as_read_only voi cau nguyen van 'Dang xem thu voi quyen cua tai khoan khac nen khong luu duoc. Bam "Thoat xem thu" de lam viec binh thuong.' — ngoai le duy nhat POST /api/v4/admin/view-as/stop; wire toan cuc trong build-v4-app NGAY SAU createCsrfProtection TRUOC accessTracker (thu tu 7.3), chi khi co pool postgres. AuthController.session them viewAs { username, name } | null + viewAsBy; cookie xem-thu chet (phien khong con/het han) bi clear trong response va tra loi cho kpi_session that voi viewAs null — khong bao gio xoa kpi_session vi loi xem-thu. .cutover/accept-admin-api.mjs moi (gitignored) dung kich ban tasks.md: dem rows truoc/sau, mat khau tam, 10 lan sai, khoa, reset, hai phien, thu hoi mot, log theo thu tu, overview degraded [], search hit, view-as start/viet bi tu choi/dung, xoa tai khoan, in counts. THAY DOI HANH VI NGOAI FILE LIST (spec-driven, test-first): reset mat khau xoa khoa tam locked_until — kich ban nghiem thu bat buoc cua tasks.md ('wait is not needed — reset the lock by POST …/password') khong the dat duoc neu khong; chung minh thuc nghiem bang probe tren test stack (429 ngay sau reset truoc khi sua); optional method clearLoginLock theo dung mau T17 cua design 4.2 (sqlite khong implement vi khong co lockout; khong co lop boc nao quanh authStore nuot method). Ba file ngoai danh sach khac additive toi thieu theo mau T17 vi design khong the hien thuc neu thieu: authTypes.ts +viewAsBy optional, postgresAuthStore.ts them view_as_by vao SELECT san co cua READ_AUTH_SESSION_SQL (cung mot row, khong query them) + normalizeSessionRow tra ra, authService.ts thread qua restoreSession.
Verify: tests/server-v4/adminViewAs.test.js 23/23 xanh — du 13 dong bang test bat buoc + wiring rows (guard co o postgres mode, vang o sqlite, stop di qua guard); regression auth 58/58 xanh, admin 108/108 xanh; lint:server-v4 exit 0; typecheck:server-v4 exit 0; rebuild + restart test stack (process cu tren port 5001 bi kill truoc — bai hoc B4): node .cutover/accept-admin-api.mjs ket thuc RESULT: PASS (35 checks), counts accounts 8→8 sessions 9→9 system_events 27→48 (+21 dung ky vong); node .cutover/accept-public-viewer-api.mjs in 39 PASS, 0 FAIL. Checkpoint full suite sau moi sua doi (gom fix khoa tam): PASS 7412 test 0 fail 1 skip (696 file, 399.7s (log .tmp/test-runs/20261215-075545-all).
Risk: trung binh — precedence cookie la thay doi toan cuc nhung dung y design ('the only change to session resolution'); regression auth+admin+checkpoint full deu xanh. Luu y van hanh: khi nghiem thu tren test stack luon kiem Get-NetTCPConnection -LocalPort 5001 truoc — process api cu khong bao loi khi port da chiem ma lang lang phuc vu code cu (bai hoc B4 lap lai o B6).
Decision: (a) AuthController doc cookie xem-thu la cho doc thu 4 vuot chu 'not allowed' hep — nhung chinh design 4.6 bat buoc stale-cleanup o GET /auth/session va khong the lam neu khong doc cookie do; rang buoc nham vao business modules tu resolve cookie, khong phai session endpoint; (b) 'accounts equal' cua spec dat duoc vi script hard-delete dung row accept-admin-nv (+sessions) truoc khi dem va cuoi script — luat repo 'delete the test data you create' — van kiem chung xoa MEM qua API bang SQL (status='deleted') truoc khi hard-delete; (c) CSRF chi chay khi co kpi_session nen request probe chi mang kpi_view_as den duoc guard — ghim bang wiring test; (d) clearLoginLock tra ve void va khong nem loi khi username rong — nhat quan optional-method store.
Next: task C1 — backup writer, list, settings, schedule, download (R6.1, R6.2; design 8.1-8.3; difficulty HIGH) — B6 la checkpoint cua chuoi B (A/B xong, con C/D/E/F/G). Luu y C1 nen wire port readBackupStatus cua admin overview (bead follow-up cng-nyzi P3 da mo tu B4 — backup null hien tai vi design 8 chua ton tai khi lam B4). Khuyen nghi mo phien moi vi B6 da rat dai va co middleware cookie nhay cam.

Done: admin B5 search endpoint Ctrl K server (bead cng-gtdy.12, 2026-12-15) — admin/search.ts buildAdminSearchRouter: GET /api/v4/admin/search?q= mount o goc admin router; mo cho MOI tai khoan dang nhap + khach khi public viewer bat (allowPublicViewer + isPublicViewerRequest dung mau declarationPageRoutes, TUYET DOI khong requireView vi day khong phai trang quan tri); q trim 2-60 ky tu ngoai khoang tra { ok, groups: [] } khong query gi; 4 nhom query song song Promise.all, moi nhom cat toi da 5 muc ca SQL LIMIT lan JS slice (de contract giu duoc qua pool stub cua test), nhom rong bi luoc, thu tu declaration/company/staff/account. declaration chi khi q 4+ chu so thuan so: rows chua xoa mem, declaration_no hoac declaration_no_raw starts-with, moi nhat declared_at truoc, subtitle '{cong ty}, {dd/mm/yyyy gio VN}, {nhan vien hoac chua gan nhan vien}'; company: tax_code starts-with HOAC company_name ILIKE contains (bang khong co folded column — migration 023 chi co ham vn_fold — nen theo design dung ILIKE); staff: team_members snapshot active + active=1 full_name ILIKE, join teams lay ten to; account chi khi caller giu accountManage (dung phep kiem y het requireAccountManage): username hoac display_name ILIKE, subtitle role label qua ROLE_LABELS[normalizeRoleKey] y het adminAccountsRoutes. Escape wildcard LIKE (%, _, \) de q la literal; moi phan dong cua href qua encodeURIComponent.
Verify: tests/server-v4/adminSearch.test.js 13/13 xanh — du 9 dong bang test bat buoc + 4 dong bo sung ghim subtitle/href tung nhom; quet regression 16 file admin + apiContract 250/250 xanh; lint:server-v4 exit 0; typecheck:server-v4 exit 0; checkpoint full suite sau moi sua doi: PASS 7388 test 0 fail 1 skip (695 file, 359s; log .tmp/test-runs/20261215-065428-all).
Risk: thap. Additive thuan — route /search truoc day 404, adminRoutes chi them 1 dong mount + 1 import. Luu y: design khong ghim ORDER BY cho company/staff/account — da chon ascending theo ten cho deterministic (ghi so); account moi trang thai tru deleted deu tim duoc (phuc vu quan ly, tai khoan locked van phai tim thay).
Decision: (a) cau 401 cho khach khi public viewer tat: design 11.2 khong ghim — theo mau declarationPageRoutes (cau rieng theo tinh nang) dung 'Ban can dang nhap de tim kiem.' viet co dau trong code, KHONG dung cau quan tri vi search mo cho moi tai khoan; (b) encodeURIComponent moi phan dong cua href — design ghim shape voi placeholder tho nhung ten nhan vien co dau+cach, URLSearchParams decode trong suot nen shape khong doi voi gia tri ASCII; (c) ILIKE accent-sensitive dung fallback cua design, khong tu y dung vn_fold; (d) slice JS chong len LIMIT SQL de dong bang test '7 cong ty → 5 muc' kiem chung duoc qua pool stub khong thuc thi SQL.
Next: task B6 — view-as tren server + .cutover/accept-admin-api.mjs (D7; design 4.6; difficulty HIGH, checkpoint cua chuoi B). Luu y B6 dung GET /admin/search?q=accept trong script nghiem thu — endpoint da san sang. Khuyen nghi mo phien moi vi day la task HIGH co middleware cookie nhay cam.

Done: admin B4 overview, todos, metrics, nightly check, inbox (bead cng-bfj6, 2026-12-15) — responseTimer.ts (dem request /api/ tru /stream vao 60 bucket phut, snapshot avgMs/maxMs/samples cua 1h, mount ngay sau cors chi o che do PostgreSQL); todos/ 15 file — 12 rule co dinh design 5.2 dung thu tu voi copy nguyen van tieng Viet, nhom so vi-VN (1.234), incidents truoc, reader thieu = null khong degraded, rule nem loi = skip + id vao degraded nhung overview van 200; overview.ts buildOverview doc song song, L10 an new-machine-login khoi viewer khong accountManage; overviewReaders.ts SQL that (counts loai xoa mem, activityToday dem system_events tu nua dem gio VN — nhat ky tap trung duy nhat cua v4, recentImports shape 5.1 nguon file/ecus, trung lap to khai, nhan vien chua co tai khoan, tai khoan nguoi da nghi, tai khoan 90 ngay khong dang nhap, dang nhap may moi 24h — actor+ip lan dau thay trong 24h trong khi tai khoan da tung dang nhap truoc do, database stats latency/size/schema version doc thang _migrations); dataCheck.ts 3 check co dinh 5.4 (nguoi duoc gan MST da nghi, to khai 90 ngay ten snapshot khong khop ten/alias nao qua normalizeName co san, phieu pending cua nguoi da nghi) luu config_documents key admin_data_check_v1, createNightlyDataCheck node-cron 30 2 * * * gio local server nhu moi cron trong repo, stop qua dispose — TUYET DOI khong chay trong GET /overview (overview chi doc ket qua da luu); adminOverviewRoutes.ts GET /overview (view status), GET /inbox (moi tai khoan dang nhap, staff khong admin views nhan { items: [], count: 0 } 200, incidents chi cho status viewer, finding may/tai khoan chi cho accountManage), POST /check/run chay + luu ngay; ecusAutoSyncStatus.ts moi — readSyncStatusSnapshot + computeHealth trich ra khoi ecusAutoSyncRoutes.ts, route /sync/status tieu thu cung snapshot va xoa truong nhay cam cho caller khong manage — khong copy logic vao admin (not-allowed cua task), behavior route giu nguyen 20/20 test cu; build-v4-app wiring: responseTimer + nightlyDataCheck chi o che do postgres, dispose qua runtimePersistenceDispose, buildAdminRouter nhan responseTimer/startedAt/ports — readSyncStatus doc lazy qua ecusAutoSyncServiceOut.current, readUnknownTypeCodes uy quyen listUnknownTypeCodes service co san, isPublicViewerEnabled, schemaVersion max(version) _migrations.
Verify: 4 file test cua task 72/72 xanh (adminTodos 20/20, adminResponseTimer 9/9 gom test wiring, adminOverview 32/32, adminDataCheck 11/11) — du 21 dong bang test B4; regression wiring ecus/catalog/access 112/112 xanh; lint:server-v4 exit 0; typecheck:server-v4 exit 0; checkpoint full suite sau moi sua doi: PASS 7375 test 0 fail 1 skip (694 file, 366s; log .tmp/test-runs/20261215-061643-all). Tren test stack that (rebuild + restart): GET /api/v4/admin/overview as admin 200 degraded []; todo ids ["decl-no-staff","mst-unassigned","slips-pending","unknown-type-codes","staff-no-account"]; POST /check/run chay that — overview sau do hien check-decl-unknown-staff (73 to khai!) dung 1 todo moi finding duong; inbox 200; database schema v28 latency 17ms. Script: .cutover/accept-admin-overview.mjs 13 PASS.
Risk: thap-trung binh. Moi la additive; refactor ecusAutoSyncRoutes duoc ghim boi 20 test cu xanh nguyen. Luu y van hanh QUAN TRONG: khi restart test stack, process node api cu (pid tu hom truoc) van giu port 5001 — start-api.ps1 khong bao loi nhung instance moi khong chiem duoc port, API tra code cu. Truoc khi nghiem thu luon kiem Get-NetTCPConnection -LocalPort 5001 va kill node apps/api cu (xem .tmp probe pattern hoac handoff A5).
Decision: (a) readBackupStatus co tinh KHONG wire — backup design 8 la task C1 chua ton tai, design khong chi dinh nguon backup cho overview; truong backup tra null khong degraded (dung semantics reader thieu); bead follow-up cng-nyzi (P3) giao C1 wire port nay; (b) activityToday dem system_events vi do la nhat ky hoat dong tap trung duy nhat cua v4 — thao tac nghiep vu khong ghi event thi khong dem; (c) startedAt la thoi diem build app object; (d) nightly cron khong chi dinh timezone — gio local server dat tai VN, nhat quan moi cron khac trong repo; (e) responseTimer mount sau cors nen ca request bi chan may cung tinh vao thoi gian phan hoi quan sat.
Next: task B5 — search endpoint (R8.2; design 11.2 server part; difficulty MEDIUM). Khuyen nghi mo phien moi vi B4 rat dai.

Done: admin B3 access tracking, machines, sessions, block (bead cng-gtdy.11, 2026-12-15) — machineNames.ts (reverse-DNS timeout 2s, nhan dau cua ten reverse, loi/timeout thanh null va cache ket qua); accessTracker.ts (dem hit theo IP trong RAM, khong query DB trong request path, flush 30s va luc dispose, bo qua /api/v4/health va non-/api/, batch upsert access_machines + access_daily theo ngay VN, flush loi giu data cho lan sau, tran 5000 IP trong RAM, touchSessions auth store, resolve machine name cho IP chua co ten sau moi flush — ghi bang UPDATE tho, loi cache null khong retry); machineBlockGuard.ts (set IP chan trong RAM, reload 60s va qua reload(), 403 machine_blocked dung cau nguyen van design, load/reload loi giu set cu, khong bao gio nem loi vao request; expose { middleware, reload, ready, dispose, isBlocked }); accessStore.ts (listAccessMachines join hits ngay VN, upsertMachine, listLoginEvents keyset (occurred_at, id) cast ::bigint vi system_events.id BIGSERIAL, countFailedLoginsToday, listIpsSeenOn, fetchSystemActorNames); adminAccessRoutes.ts: GET /admin/access (strip summary sessions/machinesToday/failedLoginsToday/newMachines, forwarding.ok true khi co phien active thay trong ngay qua IP khong loopback, sessions shape 7.4 — id 16 hex sha256 khong token, current theo token caller, ten hien thi tu account list, Khach (khong dang nhap) cho username null, machines sort lastSeenAt desc toi da 500, isNew trong 24h), GET /admin/access/logins (machine label/name join access_machines, cursor nextBefore), ca hai bat accountManage — auditView-only 403; PATCH /admin/machines/:ip (label toi da 60 ky tu 400 invalid_request, rong la xoa; chan loopback 409 block_forbidden 'Khong chan duoc chinh may chu.', chan IP dang dung 'Khong chan duoc may ban dang dung.', forwarding khong tin cay 'Chua chan duoc vi he thong chua nhan duoc dia chi may that.'; chan thanh cong await machineBlockReload truoc khi tra loi nen guard chan ngay; events machine.named/blocked/unblocked dung summary design — 'Dat ten may 192.168.1.15: May cua Lan'), DELETE /admin/sessions/:id (409 self_forbidden phien dang dung, 404 not_found, event session.revoked). build-v4-app.ts: hai middleware chi tao o che do PostgreSQL (khong bao gio sqlite-dual-write), dung thu tu tuong doi design 7.3 (guard sau cors truoc gzip; tracker sau CSRF/write guards truoc version headers), dispose cung app, machineBlockReload truyen vao admin router (AdminRouterOptions additive).
Verify: 3 file test cua task 40/40 xanh (adminAccessTracker 14/14 gom 4 test wiring — mount, thu tu 7.3, dispose, vang mat o sqlite-dual-write; adminMachineBlockGuard 5/5; adminAccessRoutes 21/21) — du 17 dong bang test B3; quet regression wiring/catalog/log/accounts/contract 106/106 xanh + auth/shell 43/43; lint:server-v4 exit 0; typecheck:server-v4 exit 0. Checkpoint full suite sau moi sua doi: PASS 7303 test 0 fail 1 skip (690 file; log .tmp/test-runs/20261215-043551-all).
Risk: thap-trung binh. Moi la additive; wiring build-v4-app thay doi nhung thu tu middleware cu giu nguyen tuong doi (guard/tracker chen them). Luu y: touchSessions tren type auth store la optional — store Postgres production implement, store SQLite khong can. machineName khong nam trong ClientNetwork cua readClientNetwork nen event PATCH/DELETE ghi machine_name null giong auth events — dinh danh may trong event nam o fact strings.
Decision: (a) cursor logins dung tuple (occurred_at, id) voi cast ::bigint; (b) machinesToday dem distinct IP co trong access_daily ngay VN — may thuc su goi API hom nay; (c) guard san sang truoc khi lang nghe qua ready promise nhung khong chan request neu load loi — fail-open theo design.
Next: task B4 — overview, todos, metrics, nightly check, inbox (design 5.x/8; theo tasks.md). Khuyen nghi mo phien moi vi B3 da rat dai.

Done: admin B2 nguon nhat ky, tron, chi tiet, CSV, routes (bead cng-gtdy.10, 2026-12-15) — logMerge.ts (tron newest-first, tie break id chuoi cao hon, cursor mo '<iso at>|<id>'); logSources/ 10 file — moi nguon mot ho su kien: decl (declaration_events join declarations lay so to khai, manual_patch cat gach duoi cuoi key), mst (nhan truong design 6.2, tu them origin import), agency, team (member_moved tu/to to), rule (kpi_rule_set_history), slip (history_jsonb cua kpi_adjustments, id slip:<adjustment>:<history>), job (import_jobs completed/failed + bo dem result_jsonb), export (reporting_projections audit), sys (system_events + loc L10 — auth/access chi cho holder accountManage). resolveActorName: system/ecus-bridge-service/rong deu thanh 'He thong'. Khong SQL UNION, khong ghi vao bang su kien, khong doc audit_logs_v1. logDetail.ts doc lai row goc theo <source>:<id> va dung changes/facts: bang dich truong to khai 6.3 (truong la giu ten goc), team member_updated {field,from,to} chuan hoa, quyen added/removed theo nhan tieng Viet 3.1 voi Khong/Co, ly do xoa, job range+bo dem, thang phieu, bo quy tac+phien ban, export Ma xac thuc file. L10: caller khong accountManage bi 404 sys auth/access va khong bao gio thay fact May/Trinh duyet (ke ca export). logCsv.ts: BOM UTF-8, cot ; theo design, ten file nhat-ky-{yyyymmdd-HHmm}.csv gio VN. adminLogRoutes.ts: GET /log (q duoi 2 ky tu bo qua, area loc nguon, cursor nextBefore, limit toi da 100), GET /log/detail (404 not_found cau design), GET /log/export (cung filter, khong cursor, tran 5000 dong) — tat ca sau requireView('log'): auditView duoc, dataHealthView-only 403. adminAccountsRoutes.ts: recentActivity noi that — 10 muc moi nhat actor = username (endpoint bat accountManage nen includeAuthAccess luon true); fetchLogPage tu nap ten hien thi khi caller khong truyen. Import noi bo server dung duoi .js.
Verify: 4 file test cua task 83/83 xanh (adminLogMerge 8/8, adminLogSources, adminLogRoutes 25/25, adminAccountsRoutes) — du 24 dong bang test B2; quet regression 9 file wiring/auth 132/132 xanh + apiContract/postgresAuthStoreAdmin/v4RolloutStatus 32/32; lint:server-v4 exit 0 khong warning; typecheck:server-v4 exit 0. Checkpoint full suite: PASS 7263 test 0 fail 1 skip (687 file; log .tmp/test-runs/20261215-032737-all).
Risk: thap-trung binh. Moi la additive trong module admin; diem cham duy nhat vao code cu la recentActivity thay [] thanh du lieu that (test B1 cu da cap nhat). Luu y: sysSource SELECT goc khong co ip/machine_name/user_agent — chi query detail moi lay cac cot do.
Decision: (a) detail doc lai row nguon theo id thay vi mang payload qua list item — item list gon va dung contract design; (b) CSV tran 5000 dong khong cursor dung design 6.3; (c) export May dung ipAddress cua entry, sys May uu tien machine_name roi ip; (d) quyen la khong co trong bang 3.1 giu key goc.
Next: task B3 — access tracking, machines, sessions, block (R4; design 7; difficulty HIGH) — tracker flush, guard chan may, dat ten may, xoa phien tu xa. Khuyen nghi mo phien moi vi B2 da rat dai.

Done: admin B1 skeleton module + account endpoints (bead cng-gtdy.8, 2026-12-15) — module admin moi tai /api/v4/admin: adminAccess.ts (ban sao server cua resolveAdminViews theo design 2.1, strict === true nen chuoi 'true' khong co tac dung), adminHttp.ts (mot error helper duy nhat { ok:false, error:{ code, message } } + requireAccountManage + requireView(view)), admin.module.ts (catalog liet ke moi route cua design — runtime noi dan theo task), adminRoutes.ts (buildAdminRouter: /__meta mo, sau do cong pool — khong co pool thi moi route tinh nang 501 postgres_only voi cau nguyen van design 9). Hai endpoint that: GET /accounts tra moi trang thai voi shape design 9 (extra/missing diff theo getPermissionTemplate tren 17 khoa, sessionCount chi phien chua het han, khong bao gio passwordHash) + staffWithoutAccount theo rule 8 (team_memberships chua hom nay, member_id doc la legacy_member_id, chi tai khoan active/locked tinh la da co) + holders; GET /accounts/:username tra account + sessions shape 7.4 (id 16 hex dau cua sha256(token), current dung phien goi, userAgentLabel tieng Viet, machineLabel tu access_machines) + recentActivity [] cho B2, 404 not_found voi cau design. Mount trong build-v4-app dung declarationsPagePool hien co (khong tao pool moi); runtimeRouteCoverage tu derive tu catalog nen khong can sua.
Verify: 3 file test cua task 29/29 xanh (adminModule 10/10 gom 5 case resolveAdminViews + cong 501 + requireView, adminAccountsRoutes 15/15, moduleCatalog) — du 11 dong bang test B1; quet regression 9 file 91/91 xanh (gom appShell, v4RolloutStatus, 4 file auth); lint:server-v4 exit 0; typecheck:server-v4 exit 0.
Risk: thap. Chi additive — duong /api/v4/admin truoc day 404, khong test nao khac dung toi. Test v4RolloutStatus/moduleCatalog cap nhat mirror danh sach module (spec cho phep vi inventory thay doi). Luu y: khi store thieu listAllAccounts (SQLite) endpoint tra 501 postgres_only — to hop do khong xay ra trong wiring production.
Decision: (a) holders dem tai khoan active giu accountManage — nhat quan footer 'Chi tinh tai khoan dang dung' va ngu nghia guard G1 cua A5; (b) requireView(view) curried de route files pre-bind; (c) sort accounts theo thu tu store (username) vi design khong ghim; (d) staffWithoutAccount ORDER BY t.name, m.full_name cho deterministic.
Next: task B2 — log sources, merge, routes (R3; design 6.2, 6.3; difficulty HIGH) — noi recentActivity cua account detail vao log merge. Khuyen nghi mo phien moi vi B2 lon.

Done: admin A5 tai khoan, phien, khoa dang nhap, mat khau tam (bead cng-gtdy.6, 2026-12-15) — dang nhap theo bang design 4.3 (sai 1-9 lan dem nguoc tieng Viet, lan thu 10 khoa 5 phut 429 login_locked va reset bo dem ve 0, tai khoan locked 403 account_locked, username khong ton tai/xoa 401 cau tron); mat khau tam dang Kpi-xxxx-xxxx bat doi lan dau (mustChangePassword); vong doi PATCH status active/locked (khoa xoa phien), DELETE xoa mem, POST restore chi cho deleted; guard G1/G2 dem holder active+accountManage tren trang thai cuoi cung; moi hanh dong ghi system_events dung design 6.1, khong truong nao chua mat khau/hash/token. postgresAuthStore trien khai du cac thanh vien tuy chon design 4.2 + 9 cot CREATE TABLE (yeu cau bat buoc tu A4). BUG PRODUCTION PHAT HIEN khi nghiem thu tren stack that: normalizePermissionOverrides ep key vang trong override thanh false tuong minh lam mau vai tro vo hieu — admin mat accountManage sau khi migration 028 don override; da sua thanh sparse map kem regression test.
Verify: pnpm test:safe:all PASS 7170 test 0 fail 1 skip (log .tmp/test-runs/20261215-005858-all — lan chay cuoi sau moi sua doi production); 5 file auth 51/51 xanh; lint+typecheck server exit 0. Tren stack that: accept-a5-auth-api.mjs 16 PASS 0 FAIL (khoa dang nhap hoat dong tren Postgres that, system_events ghi login.ok/login.failed khong chua mat khau); accept-public-viewer-api.mjs 39 PASS 0 FAIL.
Risk: thap-trung binh. (1) Luu y van hanh: API thu port 5001 da bi mot instance cu tu hom truoc chiem — restart bang cach Stop-Process roi .cutover/start-api.ps1. (2) saveAccounts van ghi permissions da merge day du xuong override khi luu ho so (behavior cu truoc spec) — cac task UI quan tri sau quyet dinh co viet override thua theo design 3.1 khong.
Decision: (a) sua normalizePermissionOverrides ngay trong A5 vi nho, trung tam va chan nghiem thu — thay vi mo bead; (b) summary su kien quyen dung key ky thuat (dataOverride) vi nhan tieng Viet chi co o client; (c) restore tren store khong co listAllAccounts tra 404 (degrade nhat quan 4.2); (d) hai test frontend sua la loi test co san phat hien luc checkpoint: reportViewer fixture thieu permissions theo luat P7 (regression tu A3), ExportAuditReport dung UTC thay gio dia phuong.
Next: task B1 — skeleton module admin + account endpoints (design 9). Khuyen nghi mo phien moi sau A5 vi context da dai.

Done: admin A4 migration 028 + system events + client network (bead cng-gtdy.5, 2026-12-14) — migration 028 admin_area: 9 cot moi cho auth_accounts/auth_sessions (must_change_password, last_login_at, failed_login_count, locked_until; last_seen_at, ip, machine_name, user_agent, view_as_by), 3 bang moi system_events/access_machines/access_daily, va don override mot lan theo design 3.2. Module moi http/clientNetwork.ts (readClientNetwork — X-Forwarded-For chi tin khi peer loopback hoac trong KPI_TRUSTED_PROXIES) va modules/admin/systemEvents.ts (record khong bao gio nem loi, SQL khong chua cot mat khau/token). reportingRuntime chuyen sang readClientNetwork (clientHost van doc tu header ten mien). vite.config.js them xfwd: true cho proxy /api.
Verify: 8 file test (3 file moi + migrationFiles + 4 file reporting*) 88/88 xanh; lint:server-v4 exit 0; typecheck:server-v4 exit 0. Tren stack thu: MIGRATION_RESULT in actualVersion 28 (appliedCount 1, runtimeRW verified); so quyen truoc/sau migration cua 7 tai khoan COMPARE OK 0 van de — khac biet duy nhat la ngoai le task cho phep (mat khoa AI; admin them dataOverride/reportsSchedule; demo.creator mat dataHealthManage dung luat).
Risk: thap. Test trigger updated_at them admin_area vao danh sach loai tru (bang nhat ky khong co updated_at theo design). API thu chua restart sau migration — rebuild da xong cho runner nhung API 5001 van chay ban cu trong bo nho; task nao can API moi thi restart bang .cutover/start-api.ps1.
Decision: cot CREATE TABLE trong postgresAuthStore.ts (cau cuoi design 4.1) de cho A5 — file do khong nam trong danh sach file cua A4 nhung dung dau danh sach cua A5, va design 4.2 bat A5 lam cac ham store dung cac cot do. A5 BAT BUOC them 9 cot vao 2 lenh CREATE TABLE IF NOT EXISTS.
Next: task A5 — tai khoan, phien, khoa sau 10 lan sai, mat khau tam (task KHO, HIGH). Khuyen nghi mo phien moi sau A5.

Done: admin A3 luat quyen P1-P8 + guard G1-G3 (bead cng-gtdy.4, 2026-12-14) — moi luat trong design 3.3 gio kiem quyen thay vi vai tro: P1 quan ly tai khoan chi can accountManage; P2 sua ngay to chuc, P3 xoa cung/ghi de to da ra soat, P4 sua hang loat to ra soat, P5 backfill doi chieu giay phep, P6 refetch ECUS operators deu dung dataOverride || accountManage; P7 lich gui bao cao dung reportsSchedule || accountManage ca server (ReportingController) lan client (ReportViewer 9 diem dung); P8 canHardDelete cua import workspace = dataOverride || accountManage. Guard trong authService: countAccountManagers thay countAdmins theo vai tro — xoa/triet quyen/doi vai tro cua holder cuoi cung 409 last_admin, tu xoa chinh minh 409 self_forbidden, doi vai tro reset quyen ve mau moi roi G1 ap dung.
Verify: 9 file test server 156/156 xanh + 2 file frontend 59/59 xanh + authRoutes 10/10 sau khi them dong G1 doi vai tro; grep gate isAdminRole( trong server-v4/src/modules + src chi con authShared.ts va uiPreferencesService.ts (file duoc phep); lint exit 0; typecheck 2 phia exit 0.
Risk: thap. Luu y cho A5: countAccountManagers chua loc status vi tai khoan chua co truong status truoc migration 028 — khi A5 them khoa tai khoan phai loc active va ap G1 cho duong khoa (da ghi trong comment code, bang test A5 co dong "lock the only holder").
Decision: (a) hai module cu backup/duplicatePolicyRoutes cung xep kiem vai tro NGAY TREN kiem quyen san co (accountManage / syncManage) — bo phan vai tro, giu phan quyen, vi grep gate cua A3 bat sach isAdminRole; ca hai module nay bi xoa han o D6 nen khong viet lai luat quyen moi cho chung; (b) test authRoutes cu viet lai theo luat moi (spec cho phep).
Next: task A4 — migration 028 + system events + client network identity. CANH BAO GIUA A2 VA A4: khong rebuild/khoi dong lai API thu cho toi khi migration 028 da ap dung (constraint cua spec).

Done: admin A2 bang quyen 17 khoa moi (bead cng-gtdy.3, 2026-12-14) — ACCOUNT_PERMISSION_KEYS dung 17 khoa theo design 3.1 (bo aiAssistUse/aiAssistManage, them dataOverride + reportsSchedule); mau quyen admin 17/manager 13 (mat dataHealthManage)/lead 9/staff 2; P0 mergePermissions khong con ep accountManage theo vai tro. File moi src/components/admin/adminPermissions.js giu nhan+mo ta+nhom nguyen van design 3.1; accountManagerPermissions.js chi con re-export. useKpiPermissions them canDataOverride/canScheduleReports.
Verify: 4 file test (accountRoles, adminPermissions, accountManagerPermissions, useKpiPermissions) 25/25 xanh; grep aiAssist sach tuyet doi; lint+typecheck 2 phia exit 0; tap truoc commit: server 201 file/2369 test xanh, 4 file frontend hook 92/92 xanh.
Risk: LUONG COMMIT BI LOI MESSAGE mot lan do file .cutover/a1-commit-msg.tmp.txt cu cua spec ecus-operators con sot — da amend lai dung (noi dung commit khong doi, hook chay lai xanh). Bai hoc: kiem noi dung file message truoc khi commit -F.
Decision: canDataOverride/canScheduleReports cascade "|| accountManage" theo dung dinh nghia P2-P7 cua design. Test accountRoles cu (ghim quyen AI) va accountManagerPermissions (ten nhom cu) viet lai — spec xoa/doi luat do.
Next: task A3 — luat quyen P1-P8 + guard G1-G3 tren server.

Done: admin A1 go bo Tro ly AI cu (bead cng-gtdy.2, 2026-12-14) — xoa trang AI chet (server tra 503): 4 file/thu muc san pham + 10 file test, don sach moi tham chieu trong shell va server. ?tab=ai roi ve Bao cao KPI; /api/v4/ai/* tra 404. Quyen aiAssist* giu nguyen, don o task A2.
Verify: test da sửa 54/54 + 6/6 xanh (gom test moi: tab=ai ve reports, rail khong con Tro ly AI, ai/profile 404); grep gate sach; lint 0 loi; typecheck 2 phia sach.
Risk: khong.
Decision: bo ca khang dinh phu dinh canUseAi trong test de grep gate cua spec in rong dung nghia; fixture aiAssist* trong test bi loai vi khong con nghia.
Next: task A2 — bang quyen 17 khoa, nhan va template moi.

Done: admin A0 baseline (bead cng-gtdy.1, 2026-12-14) — do kich thuoc bundle nen cho spec admin-area-upgrade: preloadJs 1286 KB, preloadCss 194 KB, chunk khu quan tri cu 213 KB (muc tieu F1: <=900 KB, <=110 KB). Script .cutover/measure-admin.mjs (gitignored). Khong doi code san pham.
Verify: pnpm run build:safe PASS (3/3, RAM thap nhat 11.5 GB); node .cutover/measure-admin.mjs in dung 3 so tren.
Risk: khong.
Decision: khong co gi phai hoi.
Next: task A1 — go bo Tro ly AI cu.

Done: LAN DUYET SPEC admin-area-upgrade (epic cng-gtdy, 2026-12-14) + tu soat 3 phan rui ro truoc khi giao. Lan chot them: L10 muc Truy cap + su kien dang nhap + thong tin may (IP, ten may, trinh duyet) CHI nguoi co accountManage thay (quan tri vien mac dinh); L11 quyen Dat lich gui bao cao mac dinh chi quan tri vien; L12 duyet spec, viec khac nguoi viet spec tu quyet. Tu soat (khong dung subagent) tim ra va da sua trong spec: (1) NGHIEM TRONG — tai khoan runtime cua kho du lieu KHONG co quyen TRUNCATE tren 11/33 bang va khong setval duoc 5/10 sequence (vai tro it quyen theo .cutover/initdb/10-runtime-role.sql) -> thiet ke khoi phuc doi sang DELETE theo thu tu con truoc cha + day sequence bang nextval, cam TRUNCATE/setval/GRANT (design 8.4, bat bien 11, task C2); (2) khoi phuc de len cau hinh sao luu (thu muc, lich) lam mat ban "truoc khi khoi phuc" -> giu nguyen tai lieu backup_settings_v1 (T5); (3) cookie xem thu het han de lai trang thai "khong luu duoc" -> /auth/session tu xoa cookie hong; (4) tai khoan bi khoa khong tim thay qua listAccounts -> moi tra cuu quan tri dung listAllAccounts; (5) hoan tac khoi phuc van phai kiem "dang co luot nhap chay"; (6) moi tai khoan dang luu DU 17 khoa quyen cu -> xac nhan migration 028 can thiet, sua dieu kien so sanh o task A4 (dataHealthManage cung ve theo mau). Mockup: Quan ly chi con Tinh trang + Nhat ky, khong thay su kien dang nhap.
Verify: khong doi code san pham. Probe chi-doc quyen runtime tren stack test (33 bang, 10 sequence). Mockup tu kiem 45/45 PASS. 7 file spec LF. bd:check OK. Commit spec (xem git log).
Risk: spec CHUA duoc model khac review doc lap (Lan khong yeu cau subagent) — handoff-prompt.md de nghi goi model manh ra sau A5 va sau C3. Khoi phuc chi duoc chay that o task C3 sau khi co ban dump ngoai ung dung.
Decision: L10-L12 (Lan), doi TRUNCATE -> DELETE va setval -> nextval (nguoi viet spec).
Next: Lan dan "Prompt 1" trong .kiro/specs/admin-area-upgrade/handoff-prompt.md vao phien moi cho model thuc thi (bat dau task A0). Nghiem thu G1-G3 bang "Prompt 2" khi model bao xong F2. May chu mockup cong 4191 da tat.

Done: SPEC admin-area-upgrade DA VIET XONG (epic cng-gtdy, 2026-12-14) — Lan tra loi vong 2: bang quyen "lam the nao cho hop ly nhat" (giao nguoi viet spec quyet), tinh nang them lam D1-D8, hoan D9; hoi them "vai tro con can khong". Da viet du 6 file trong .kiro/specs/admin-area-upgrade/: requirements.md (F1-F20, L1-L9, T1-T20, R1-R13), design.md (13 muc: dieu huong, quyen, tai khoan+phien+dang nhap, tinh trang, nhat ky, truy cap, sao luu/khoi phuc, noi module, cau chu, vo, hieu nang, bat bien), tasks.md (27 task thuc thi A0-F2 + 3 task nghiem thu G1-G3, moi task co file/buoc/cam/bang test/verify/do kho), progress.md (so cai + du kien da kiem), handoff-prompt.md (2 prompt), mockup.html ban 3 (them Xem thu voi quyen nay + Chan may; 17 quyen). Quyet dinh moi: T10 vai tro = chuc danh + bo quyen mau, moi luat an theo vai tro chuyen thanh kiem quyen; T20 them quyen reportsSchedule; bang quyen chot 17 khoa (bo 2 AI; them dataOverride + reportsSchedule; doi nghia dataHealthView/dataHealthManage). PHAT HIEN QUAN TRONG khi kiem lai ma: mergePermissions EP accountManage theo vai tro (admin luon co, vai tro khac khong bao gio co) — sua o design 3.2 P0; migration 028 xoa gia tri luu cu cua accountManage/dataHealthManage/2 khoa AI/notificationView de NGAY TRIEN KHAI KHONG AI DOI QUYEN (R9.4, task A4 in danh sach quyen truoc/sau de so). Da doi chieu cot that tren stack test (ten bang/cot, trang thai import_jobs, khoa vai tro, tab import, id lenh Ctrl K) truoc khi ghi vao design. ui-refresh-2026/tasks.md: them ghi chu duoi 3.7/3.8 tro sang spec moi (chua tick).
Verify: khong doi code san pham. Mockup ban 3 tu kiem .cutover/check-admin-mockup.mjs 45/45 PASS, 0 loi console. 6 file spec LF, khong con "/16", "F4", "L10" sot. bd:check OK.
Risk: spec lon (27 task; server + client + 1 migration + khoi phuc du lieu). Task kho: A5, B6, C2, D6. CHUA co ai review doc lap ban spec nay — nen de model manh doc design muc 3, 4, 8 truoc khi giao. Mockup ban 3 va spec CHUA duoc Lan duyet.
Decision: cho Lan: (1) duyet spec + mockup ban 3; (2) xac nhan 2 diem ve quyen: Truong nhom/Quan ly dang co "Xem nhat ky" nen se thay ca muc Truy cap; lich gui bao cao thanh quyen rieng (mac dinh chi quan tri vien).
Next: Lan duyet -> dan Prompt 1 trong handoff-prompt.md vao phien moi cho model thuc thi (bat dau task A0). May chu mockup cong 4191 dang chay nen — tat khi Lan xem xong.

Done: SPEC admin-area-upgrade VONG 2 (epic cng-gtdy, 2026-12-14) — Lan tra loi 6 cau: L1 mot trang Quan tri; L2 Tro ly AI giao nguoi viet spec quyet (sau nay Lan muon bot popup tra loi theo du lieu he thong); L3 sao luu tu dong + tai ve + KHOI PHUC TRONG APP co chong nham va hoan tac; L4 khoa 5 phut sau 10 lan sai + mat khau tam phai doi lan dau; L5 nhieu may cung luc; L6 nhat ky giu mai. Lan them: L7 ra lai bang quyen (thieu/thua), L8 giam sat lich su truy cap theo IP/ten may, va hoi de xuat tinh nang quan tri con thieu. Da khao sat them va quyet: T1 GO HAN Tro ly AI cu (server chi la stub 503, client 3.250 dong thiet ke trang day man hinh, khong tan dung duoc; y tuong bot -> bead cng-1clf voi huong goi cong cu chi-doc thay vi RAG vector thuan); T2 sao luu do chinh app lam bang driver pg (do tren stack test: doc 33 bang 34.847 dong 11,5 MB trong 300 ms; runtime co quyen TRUNCATE; 15 khoa ngoai, 10 sequence, 1 view) — khoi phuc trong 1 transaction; T3 giam sat truy cap = muc con thu 5 "Truy cập"; T4 ba lop an toan khi khoi phuc; T6 chi khoi phuc ban cung phien ban cau truc. Bang quyen de xuat (muc P findings.md): 17 -> 16 quyen (bo 2 quyen AI + quyen ma notificationView; doi nghia dataHealthView/dataHealthManage; THEM dataOverride "Thao tác dữ liệu nâng cao" gom cac viec dang buoc vao accountManage/vai tro admin; bo dieu kien vai tro admin khi quan ly tai khoan). Phat hien moi: accountManage dang la sieu quyen o 18 noi tren may chu; sua ngay to doi dang doi VAI TRO admin (khong cap rieng duoc); chua co giam sat truy cap nao ngoai IP trong lich su xuat.
Verify: khong doi code san pham. Mockup ban 2 tu kiem .cutover/check-admin-mockup.mjs 41/41 PASS, 0 loi console; anh muc Truy cap + hop thoai khoi phuc da xem bang mat. bd:check OK.
Risk: pham vi spec lon them (truy cap, sao luu/khoi phuc that, bang quyen) — khi viet tasks phai chia nhom: A nen may chu (su kien he thong, phien, khoa dang nhap), B endpoint tong hop + nhat ky, C sao luu/khoi phuc, D giao dien Quan tri, E vo (chuong, Ctrl K, dang nhap), F go AI + don no giao dien + tach thu vien Excel, G nghiem thu. Khoi phuc la task kho nhat, de model manh nghiem thu ky.
Decision: T1-T9 trong findings.md (nguoi viet spec quyet, da bao Lan). Cho Lan: bang quyen muc P, tinh nang D1-D9.
Next: Lan xac nhan -> viet 6 file spec; tao bead con theo nhom; sua dong 3.7/3.8 trong ui-refresh-2026/tasks.md tro sang spec moi. May chu mockup cong 4191 dang chay nen — tat khi xong.

Done: KHOI DONG SPEC admin-area-upgrade (epic cng-gtdy, 2026-12-14) — Lan yeu cau tach task 3.7 + 3.8 cua ui-refresh-2026 thanh spec rieng, nang cap ca giao dien lan tinh nang, gom trang, tai nhanh hon, lam luon khu vuc chua refresh. Da xong S1 (khao sat) + S2 (mockup) + trinh S3 (cau hoi). Truoc do da commit slice quyen import: cb6a05d (35 file, hook pre-commit xanh). Phat hien chinh (chi tiet + bang chung trong findings.md): F1 trang Suc khoe du lieu chet tren v4 (data-health/summary + duplicate-policy 503, runtime khong duoc noi); F3 Nhat ky trong vi do trinh duyet ghi, trong khi may chu co san ~2.500 su kien that o cac bang *_events; F4 dang nhap/tai khoan khong ghi vet; F5 sao luu trong app chi chep file sqlite, khong chay tren Postgres; F6 Lich su xuat hien 3 noi; F8 Tro ly AI chet (503); F9 deep-link ?tab=accounts roi ve Bao cao KPI; F10 chuong 5 request + stream chet; F12 dang nhap khong co form (Enter khong gui), khong gioi han lan sai; F13 vendor-misc 627 KB preload chua ca thu vien Excel du da import luoi. De xuat: rail nhom 3 tu 5 muc con 1 muc "Quản trị" voi 4 muc con (Tình trạng hệ thống, Nhật ký, Tài khoản, Sao lưu), chuong = "Việc cần bạn xử lý" tu 1 endpoint, Ctrl K tim du lieu that, man dang nhap chuan.
Verify: khong doi code san pham. Mockup tu kiem bang .cutover/check-admin-mockup.mjs: 33/33 PASS, 0 loi console, khong cuon ngang o 1440/1024/390, dong dau bang Nhat ky cach dinh 199px; anh da xem bang mat (sang, toi, 390) o .tmp/test-runs/admin-mockup/. Hien trang do bang .cutover/measure-admin-before.mjs (anh o .tmp/test-runs/admin-before/). bd:check OK.
Risk: chua co. Luu y pham vi lon (frontend + may chu: endpoint tong hop tinh trang, feed nhat ky gop nhieu bang, su kien auth, sao luu Postgres, tim kiem) — phai chia nhom task ro va giu moi task nho cho model thap.
Decision: chua co quyet dinh nghiep vu nao — dang cho Lan: L1 gom 1 trang hay 2, L2 so phan Tro ly AI, L3 pham vi sao luu + Postgres that cai o dau, L4 khoa dang nhap sai + mat khau tam, L5 nhieu may cung luc, L6 giu nhat ky bao lau.
Next: khi Lan tra loi -> sua mockup theo gop y -> viet du 6 file spec (requirements, design, tasks, progress, mockup, handoff-prompt) trong .kiro/specs/admin-area-upgrade/, tao bead con theo nhom task, cap nhat dong 3.7/3.8 trong ui-refresh-2026/tasks.md tro sang spec moi. May chu mockup (python http.server cong 4191) dang chay nen — tat khi xong.

Done: SLICE 4 VIEC QUYEN IMPORT hoan thanh (2026-12-14), dong 4 bead cng-5kpd/cng-9ppf/cng-p1w3/cng-fgum. (1) cng-5kpd: cong ECUS (ecusBridgeAccess readSessionSyncManageActor + ecusAutoSyncRoutes sessionHasSyncManage) chi con kiem syncManage, bo dieu kien vai tro admin/manager — dung voi cac service phia duoi von chi kiem syncManage; frontend canSyncEcus = syncManage (tab Cai dat nguon cung mo theo). (2) cng-9ppf: patchDeclaration sua tay tung to khong con khoa ra soat (requireEditor: importEdit hoac accountManage); sua hang loat TU 2 TO tro len van giu khoa (option bulk, declarationPageService truyen bulk = keys.length > 1) vi form chi tiet goi /bulk voi 1 key. Frontend bo co canEditReviewedRows (trung canEditRows), nhanh khoa + copy SAVE.locked chet trong DeclDetailPanel; copy loi review_locked viet lai chung (con dung cho xoa trung). (3) cng-p1w3: mergeDeclarationRows to reviewed goi fillReviewedBlanks — bo sung truong nguon con trong: MST, cong ty, ma/ten chi cuc, so muc hang, loai hinh (kem co xuat khau), nhom C/O chi khi to chua co C/O nao; KHONG dong nhan vien/to/dai ly/giay phep; khong bao gio ghi de. MergeResult.filledReviewed -> plan.reviewedFilled (nam trong updated). (4) cng-fgum: plan.restored = dong them moi trung khoa to da xoa mem qua repository.listDeletedDeclarationKeys -> PostgresDeclarationAsyncReader.readDeletedDeclarationKeys (loi truy van tra rong; SQLite 0). Preview summary them reviewedFilled + restored; ImportPreviewSummary hien canh bao vang "N tờ khai đã xóa sẽ được khôi phục vì vẫn còn trong dữ liệu nguồn." va cau phu "N tờ khai đã rà soát sẽ được bổ sung trường còn trống; dữ liệu đã có được giữ nguyên."
Verify: RED truoc GREEN cho tung viec (staff+syncManage 403->202; manager PATCH reviewed 409->200; merge filledReviewed; plan reviewedFilled/restored undefined->1; payload; UI 2 cau). Test bulk-1-to va reader viet sau code nhung da chung minh bat duoc hanh vi cu (tam ep bulk:true -> do). typecheck server + frontend exit 0, eslint . exit 0. test:safe:all luot 20261214-142821-all: 686 file / 7.105 test PASS, 1 skip co san. Server dist da build lai + API 5001 khoi dong lai. Nghiem thu API that .cutover/accept-import-perms-api.mjs (gitignored) 8/8 PASS: preview toInsert1/restored1/toUpdate1/reviewedFilled1/unchanged1 va KHONG ghi DB; nhan vien importEdit PATCH to da ra soat 200; bulk 2 to changed1 skippedReviewed1; nhan vien syncManage doc sync/status rieng tu; dem 6 bang truoc/sau khop tuyet doi (du lieu thu + tai khoan tam + import_jobs moi da xoa). Khong goi ECUS that.
Risk: thap-trung binh. Nhan vien co quyen syncManage gio chay duoc dong bo ECUS that — Lan da chot; mau quyen nhan vien mac dinh syncManage=false nen chi ai duoc cap moi co. Bo sung truong trong cho to da ra soat co caveat da bao Lan (truong co y xoa trong se bi dien lai). 4 file co CRLF trong working tree (git chuan hoa LF khi commit, diff sach).
Decision: (a) "quan tri vien" khong duoc mien kiem quyen — quyen syncManage la co che duy nhat (admin mac dinh co; ai go quyen cua admin thi admin cung khong dong bo) — dong bo voi service phia duoi, tranh luat hai tang; (b) sua hang loat >= 2 to van giu khoa ra soat (dung tinh than "khoa chong thao tac hang loat"); (c) truong nhan vien/to/dai ly/giay phep khong bo sung cho to da ra soat vi do la phan nguoi ra soat quyet dinh va anh huong diem KPI.
Next: DA COMMIT cb6a05d (2026-12-14, Lan yeu cau; hook pre-commit xanh). PUSH van treo.

Done: CHOT TOAN BO QUYET DINH NGHIEP VU MO cua spec import-area-redesign (2026-12-13, Lan tra loi truc tiep) — da dong 2 bead quyet dinh (cng-lr2, cng-wmn) va tao 6 bead trien khai. Ket qua da ghi vao .kiro/specs/import-area-redesign/design.md muc "Kết quả chốt (Lan, 2026-12-13)". Tom tat: (1) QD-02 noi quyen dong bo ECUS — quan tri vien hoac bat ky tai khoan nao co syncManage, bo dieu kien vai tro manager -> bead cng-5kpd (P2); (2) QD-03 giu hoi sinh to khai da xoa + preview dem ro so to se duoc khoi phuc -> cng-fgum (P2); (3) QD-04 LOI THOI dong khong lam — server da tu tinh KPI khi import; (4) QD-05/QD-06 viec ky thuat agent tu lo -> cng-nxyj (do file-commit 5000 dong), cng-1osi (giu 500 import_jobs) ca hai P3; (5) ghi de to da ra soat: GIU KHOA cho moi vai tro (Lan dong y ly do rui ro khong doi xung), NHUNG Lan hoi va da chot them: import DUOC bo sung truong con trong/thieu cua to da ra soat (khong ghi de gi ca), preview dem so to bo sung -> cng-p1w3 (P2) — caveat da bao Lan: truong bi nguoi ra soat co y xoa trong se bi dien lai, hiem va sua tay lai duoc; (6) sua tay to da ra soat mo rong tu chi admin sang admin + tai khoan co quyen chinh sua (importEdit) -> cng-9ppf (P2) — luu y thong bao loi frontend hien ghi "Tờ khai đã rà soát chỉ quản trị viên mới được chỉnh sửa" se phai sua cung bead do. Lan cung xac nhan module gui email/Zalo (cng-7ft6.8) HOAN lai, lam sau khi xong cac phan khac.
Verify: khong thay doi code — thuan so sach: bd list xac nhan 6 bead moi mo dung, 2 bead cu dong kem ly do day du; design.md da re-read dau tieng Viet nguyen ven sau edit.
Risk: khong co — chi la ghi chep. Hanh vi he thong hien tai CHUA thay doi: import van khoa hoan toan to da ra soat (chi promote suffix, khong dien ca truong trong), dong bo ECUS van doi vai tro admin/manager + syncManage, sua tay to reviewed van chi accountManage — cac bead trien khai moi thay doi.
Decision: cach hieu quyet dinh cua Lan da ghi ro trong tung bead — dac biet QD-02 hieu la "vai tro admin HOAC bat ky ai co syncManage" (quyen tro thanh co che duy nhat, khong con dieu kien vai tro manager); sua tay dung quyen importEdit co san thay vi tao quyen moi.
Next: cho Lan chon viec tiep theo — cac ung vien: hoan thien epic import-area-redesign cng-0jr (con cng-0jr.7 migration 012 deploy + kiem tra tay + tai lieu), giao dien Ben cang cng-7ft6/cng-7ft6.6 dang in_progress, hoac nhom 4 bead quyen import vua tao (cng-5kpd/cng-fgum/cng-p1w3/cng-9ppf — hop lam chung mot slice vi cung cham declarationsImportService/declarationsService). PUSH VAN TREO: 104 commit chua day len origin — cho Lan yeu cau.

Done: TINH GON POPOVER TUY CHON hoan thanh (bead cng-3eqm) — 4 y Lan duyet: (1) XOA HOAN TOAN tinh nang Mau bao cao vi trang da tu nho moi lua chon, mau chi luu cuc bo trinh duyet (khong theo nguoi dung, khong chia se duoc) va khong co lien ket nghiep vu voi lich gui server. MO RONG PHAM VI co y thuc: xoa luon tab "Mẫu báo cáo" trong trang Lịch gửi báo cáo (ScheduleView) vi do la CUNG tinh nang browser-local — tab nay tu ghi "lưu cục bộ theo trình duyệt hiện tại" va khong noi gi toi lich gui; xoa nua chung (popover mat, tab con) la ket qua te nhat. File da xoa: ReportingTemplateControls.jsx, useReportViewerTemplates.js, ScheduleTemplatesTable.jsx + test cua chung. (2) Bo cau tautology "Đang xem đúng bộ quy tắc đang áp dụng" — logic moi: chi hien nhac "Bộ đang áp dụng: X" KHI dang xem lech bo that (canh bao co ich giu lai), xem dung bo thi khong hien gi. (3) Cach tinh diem viet lai DUNG 1 cau: "Điểm tự động tính theo bộ quy tắc hiện hành khi import, cộng dồn theo nhân viên và tổ đội." (i18n report.notes.kpiCalculation). (4) Gop Thong tin bao cao vao o Bo quy tac KPI thanh 1 dong "369 tờ khai • 01/11/2026 → 30/11/2026" + Lich gui tiep theo + Du lieu cap nhat; luoc cac dong trung/vo nghia: "Quy tắc đang áp dụng" (trung dropdown), "Khoảng" (trung 2 o ngay toolbar), "Tổng hợp tháng mặc định" (chi tiet van hanh, van con o trang Lich gui), "Cấu hình chuẩn hệ thống" (ruleApply — server khong bao gio tra truong nay, dead info). Don key i18n chet report.rule.systemDefault + report.rule.activeMessage; bo prop chet selectedRuleName (production khong bao gio truyen). Ngay trong popover dung dd/mm/yyyy qua formatDateVi moi (split ISO string, khong new Date — tranh troi timezone). Popover gio 3 phan: chia se + quy tac (gom metadata) + cach tinh diem, ngan di khoang mot nua.
Verify: test RED viet truoc (2 test shell fail vi van con mau + bo cuc cu) -> GREEN toan bo: reportingPanels 6/6, reportViewer 5/5, reportViewer.views 44/44, reportScheduleView 10/10, useReportViewerPreferences 11/11 (tong 76 test). lint exit 0 + typecheck:frontend exit 0. Probe trinh duyet that tren stack test 3/3 PASS: popover admin du 3 phan + dinh dang dd/mm/yyyy + khong sot phan tu cu (Mau bao cao/Luu mau/tautology/Tong hop thang mac dinh/Cau hinh chuan) + KHONG hien nhac lech khi xem dung bo that; trang Lich gui chi con 2 tab (Lich gui, Lich su xuat), khong con tab/text Mau bao cao, header sach; popover khach cung cau truc. Anh chup da xem bang mat: popover sang + toi + trang lich gui — nen dac sau animation, tuong phan dark chuan. Luu y probe: dong "Dữ liệu cập nhật" render co dieu kien (chi khi server tra trang thai tong hop) — khach khong duoc expose, hanh vi nay Y HET ban cu (da doi chieu git show HEAD), khong phai hoi quy.
Risk: thap — xoa tinh nang khong ai phu thuoc (mau la du lieu cuc bo trinh duyet, khong phai du lieu he thong; ai lo luu mau thi trang van tu nho trang thai hien tai nen khong gian doan). Ma nguon cu nam trong lich su git neu can hoi sinh. Ha tang test stack: docker-compose.cutover.yml (gitignored, file may local) template hoa port ${KPI_CUTOVER_PG_HOST_PORT:-5433} vi Windows khoa dai port 5433-5532 sau hibernate (Hyper-V excludedportrange, khong restart winnat duoc vi can admin) — may nay chuyen sang 25433 qua .env.cutover.local, du lieu test nguyen ven trong volume (33 bang, migration v27, 6 tai khoan).
Decision: (1) mo rong xoa tab mau trong ScheduleView la quyet dinh ky thuat cua agent — cung mot tinh nang da ket luan khong can thiet, bao Lan ro trong bao cao; (2) GIU lai nhac lech quy tac vi no cuu khoi nham lan khi so sanh bo quy tac (Lan chua thay trang thai nay); (3) bo luon ruleApply vi server khong tra truong nay — hien "Cấu hình chuẩn hệ thống" la thong tin chet; (4) prompt dialog cua useAppDialog khong con consumer nao sau khi xoa mau nhung duoc GIU lai nhu ha tang UI generic co test (co the tai dung cho 2 cho van dang window.prompt: AccountManager reset password, DataHealthDashboard khoa nguon — viec do ngoai pham vi slice).
Next: commit trong phien nay (Lan da cho phep) — GOM CA SLICE cng-y4hj chua commit truoc do vi hai slice dan xen cung file (ReportingPanels/ReportViewer/tests); minh bach trong message. Khong push.

Done: GOP 3 NUT TOOLBAR BAO CAO KPI hoan thanh (bead cng-y4hj) — 3 nut rieng "Tuy chon" / "Cach tinh diem" / "Sao chep lien ket" gop thanh DUNG 1 nut "Tùy chọn" (chinh ta chuan, cu la "Tuỳ"). Toolbar gio chi con 3 nut [Tải lại] [Tùy chọn] [Xuất báo cáo]. Thiet ke: gop vao popover Tuy chon co san (KHONG them menu/popover loi thu 2) — hang dau popover la action "Chia sẻ màn hình này, kèm kỳ báo cáo đang xem" + nut Sao chep lien ket, ke tiep la cac section Mẫu báo cáo / Bộ quy tắc KPI / Cách tính điểm (ma loai tru, giai thich, link Mở Quy tắc KPI) / Thông tin báo cáo. Component ScoringInfo.jsx da xoa (chet sau gop); ReportCopyLinkButton.jsx van song vi duoc TAI DUNG trong popover. Sua kem vi pham rulebook: nhan "Mẫu báo cáo" bo uppercase/tracking-wide (ReportingTemplateControls). Ket qua layout: controls luon xuong hang rieng TRON CUM canh phai o width <= ~1700px (khong bao gio nut le xe xuong dong), khach khong con canh dinh lien tabs nhu anh goc Lan gui.
Verify: test RED dung truoc khi code (3 test panel moi fail + viewer tests fail vi van con nut rieng) -> GREEN 62/62 tren 5 file (reportingPanels, reportViewer, reportViewer.views, reportFreshLine, reportCopyLink); sau fix uppercase chay lai reportingPanels 5/5 pass. Probe trinh duyet that .tmp/probe-merged-toolbar.mjs 10/10 PASS — admin 1440 chi con dung 3 nut tren toolbar, controls top 207 >= tabs bottom 199 (tach biet hoan toan, khong interleave), khach 1024/1280 chi con 2 nut (khong Xuat) va cung tach hang, popover mo du copy-link + cach tinh diem + mau bao cao o ca admin lan khach, bam Sao chep lien ket that: clipboard chua dung URL tab=reports + toast hien, 390px khong tran ngang (scroll=390=inner), dark render binh thuong. Anh da xem bang mat: toolbar-1440/1024 admin+guest, popover admin+guest, mobile, dark — so voi 2 anh goc Lan gui: anh khach goc tabs+6 nut chen mot hang khong khoang cach, gio tach thanh 2 hang ro rang. Probe reshoot sau fix uppercase: uppercase-con-sot []. lint exit 0 + typecheck:frontend exit 0 (sau moi sua doi).
Risk: thap — khong doi logic, chi sap xep lai UI; moi thao tac cu giu nguyen cho toi. Luu y thiet ke: controls xuong hang rieng TRON CUM la trang thai dep chu khong phai loi — tong width tabs+controls ~1800px khong the vua mot hang o moi man hinh thuong, va day la cach duy nhat het duoc ca hai trieu chung Lan neu (lech dong lan dinh tab). Popover hoi dai (5 section) nhung van cuon duoc o 768px.
Decision: khong dung dropdown-menu hay popover long nhau vi ux rac roi — gop thang vao popover co san. Khong rut gon them control ky/ngay thang (tranh scope creep) du tong width khien hang don la bat kha thi — co the can nhac sau neu Lan muon. "Tùy chọn" chuan hoa chinh ta tu "Tuỳ chọn".
Next: CHUA COMMIT — cho Lan yeu cau (7 file: ReportViewer, ReportingPanels, ReportingTemplateControls, xoa ScoringInfo, 3 file test). Neu Lan muon commit thi don scratch .tmp/*.tmp.* truoc. Y tuong mo rong da ghi: co the gom nhom quick-range + ngay vao popover de toolbar 1 hang neu Lan thich (chua lam, chua co bead).

Done: RUT GON TEN CUA KHAU hoan thanh + DA DONG bead cng-3g8a — migration moi 027_hq_office_ck_short_names viet lai display_name cua 130 chi cuc nhom cua khau theo dang LAN DA CHON: "HQ CK Thanh Hóa" thay "HQ Cửa khẩu cảng Thanh Hóa" (bo tu "cửa khẩu" va tu loai hinh cảng/sân bay/ga/duong). NGOAI LE quan trong: Da Nang (34AB/34CE) va Cam Ranh (41AB/41CC) GIU loai hinh ngan ("HQ CK sân bay Đà Nẵng" / "HQ CK cảng Đà Nẵng") vi moi noi co CA cua khau sân bay LAN cảng — bo het thi hai chi cuc khac nhau cung ten, mat phan biet. Sua luon loi lap tu cua file ECUS goc ("cửa khẩu cửa khẩu quốc tế Ma Lù Thàng" -> "HQ CK Quốc tế Ma Lù Thàng", ma 12H1/12H2). Migration 026 bat bien khong sua — 027 la UPDATE thuan display_name, idempotent, khong dong raw_name; down khoi phuc dung ten dai 026 da viet (da doi chieu tung tu voi file 026). Dang SQL: UPDATE gom ma theo ten (IN list), 100 ten rieng cho 130 ma.
Verify: test RED 6/6 fail dung ly do (migration chua ton tai) -> GREEN 41/41 migrationFiles.test.ts (ghim vi du Lan 27F1, ngoai le Da Nang/Cam Ranh, lap tu 12H1, phu dung 130 ma, khong dong ma ngoai nhom). Generator bao cao: 2 va cham that duy nhat = Da Nang/Cam Ranh, 0 va cham sot sau xu ly. Ap dung test stack that: run-migration.mjs actualVersion 27 appliedCount 1. Audit DB: 27F1="HQ CK Thanh Hóa", 0 ten dai sot, 0 dau cach kep, 28PL giu nguyen "HQ Hưng Yên". E2E probe qua API that 3/3 PASS: options.offices thang 2026-12 hien 01B1="HQ CK Nội Bài", khong con ten dai/tho nao, nhom ngoai cua khau giu nguyen. lint:server-v4 + typecheck:server-v4 sach.
Risk: thap — UPDATE thuan du lieu, chay lai an toan. Ngoai le Da Nang/Cam Ranh lan dau tien xuat hien loai hinh trong ten ngan — Lan can biet vi hoi lech khoi dang thuan "HQ CK X" (da ghi trong bao cao). Mot so ma khac nhau cung ten hien thi ngan la trung thuc voi file ECUS (cung mot chi cuc, nhieu ma — tien le da co tu 026).
Decision: giu loai hinh o Da Nang/Cam Ranh la quyet dinh ky thuat cua agent vi ly do phan biet duy nhat — Lan duyet lai khi xem bao cao; neu Lan muon bo luon thi migration 028 don gian. KHONG viet them migration cho nhom tinh (khong phai cua khau) vi ten nhom do von da ngan.
Next: COMMIT cung dot voi migration 026 (ca hai chua commit) — Lan da yeu cau commit trong loi nhac nay. Don scratch .tmp/*.tmp.* truoc khi commit. Bead cng-4cgk (026) va cng-3g8a (027) deu da dong.

Done: TEN CHI CUC CHUAN VIET hoan thanh + DA DONG bead cng-4cgk — migration moi 026_hq_office_catalog_names nap toan bo 286 ma chi cuc tu file "Danh muc hai quan.xls" Lan trich tu ECUS, ghi de display_name len cac muc tu hoc dang hien ten tho (28PL: HQHUNGYEN -> "HQ Hưng Yên" dung vi du Lan neu). Quy tac ten da chot: ten bat dau "Hải quan X" -> "HQ X" viet hoa chu cai dau phan con lai (vd "Hải quan cửa khẩu cảng Thanh Hóa" -> "HQ Cửa khẩu cảng Thanh Hóa"); ten san viet tat chuan trong file (Chi cuc HQ CK..., Doi...) giu nguyen; gom nhieu cach kep cua file goc. raw_name cua cac muc import KHONG bi dong vao (ON CONFLICT chi cap nhat display_name) nen ten that ECUS hoc duoc van con, con ten hien thi vinh vien khong bi dong bo ghi de lai (upsert import von khong viet display_name). Migration 025 khong sua (bat bien) — 026 la file moi theo dung ky luat migration.
Verify: test migration RED 5/5 fail dung ly do -> GREEN 35/35 migrationFiles.test.ts (gom test moi: dung 286 tuple, ma duy nhat, ten sach khong cach kep, vi du Lan 28PL/29PF/01B1/03YY, khong de raw_name trong ON CONFLICT). Ap dung test stack that: run-migration.mjs actualVersion 26 appliedCount 1. Audit DB sau migration: 286 muc, 20/20 ma co trong du lieu that deu co ten chuan. Probe dau-cuoi qua API that (login admin, GET declarations/page thang 2026-12) 3/3 PASS: options.offices cho 20 chi cuc toan ten Viet chuan, 28PL="HQ Hưng Yên", 18A3="HQ Bắc Ninh", 0 ten tho kieu HQHUNGYEN sot lai. lint:server-v4 + typecheck:server-v4 sach. Down-migration kiem chung: dung 275 ma (286 tru 11 seed goc 025), chi xoa dong source=seed.
Risk: thap — migration thuan du lieu, upsert idempotent chay lai an toan; danh muc chi lam tu dien tra ten, bo loc chi liet ke chi cuc co trong du lieu ky do nen nap 286 ma khong lam roi UI. Luu y: vai ma khac nhau cung ten hien thi (vd 01M1/01PL cung "HQ Hòa Lạc") la trung thuc voi file ECUS — cung mot doi, nhieu ma. File nguon cua Lan o Desktop, khong nam trong repo.
Decision: nap ca 286 ma (khong chi 20 ma dang dung) vi da kiem chung an toan — chi cuc moi xuat hien trong tuong lai tu co ten dep. Khong viet them UI chinh sua danh muc (da co bead cng-72i8 cho y tuong do). Chi tiet ten cu the nao Lan muon khac (vd thich "HQ CK" thay "HQ Cửa khẩu") thi sua bang migration tiep theo — de dang.
Next: CHUA COMMIT — cho Lan yeu cau (thay doi gom: file migration 026 moi + index.ts + test). Khi commit nho don scratch .tmp/*.tmp.*. Neu Lan muon ten hien thi khac cho nhom "cửa khẩu" (130 muc) thi bao mot cau, migration 027 se chinh lai.

Done: CAI TIEN UI SAU NGHIEM THU hoan thanh + DA DONG bead cng-mk58 — danh sach chi cuc trong panel "Co cau to khai" (tab Tong quan) tu gian lap day khung thay vi co dinh 6 muc, dung phuong an LAN DA CHON sau khi xem anh chup that (Cach 1: deu bang bieu do). Co che tai dung y het LeadingStaffPanel (design 6.2): wrapper RIGHT_FILL lg:relative lg:self-stretch, panel lg:absolute lg:inset-0, clip container data-testid=office-fill-clip, hang w-full + flex-none xep cot wrap — hang nao khong vua tran sang cot phu bi overflow an tron ven, khong bao gio cat nua hang. Moi chi cuc mot hang rieng cap MAX_OFFICE_ROWS=30, BO HANG hang gop "Chi cuc khac" (groupOfficesForDisplay da xoa khoi officeFingerprint.js); footer "Xem tat ca N chi cuc" deep-link onSwitchView("hq"). SAU KEM PHAT HIEN VA DA SUA: thanh dau van tay loai hinh bi co ve DUNG 0px o viewport 1024 (panel 239px — grid 16+minmax(72,180)+1fr+auto het cho) — con sau CO SAN tu D5, khong phai do dot nay; fix bang san minmax(48px,1fr) cho cot thanh, ten chi cuc truncate thay the (test hoi quy RED dung -> GREEN).
Verify: test 40/40 xanh (officeFingerprintRows 18 + reportOverviewView 22, gom test moi cho min-width cot thanh); probe trinh duyet that .tmp/probe-hq-fill.mjs 9/9 PASS — panel cao dung bang chart (364px=364px), 6 hang o 1440x900 / 7 hang o 1024x768 (tu thich ung chieu cao o ben canh), 0 hang cat nua, footer deep-link dung view=hq, dark + 390px khong tran ngang; probe do dac .tmp/probe-bars-1024.mjs chung minh thanh mau o 1024 tu 0px len 48px (segment 32+16 hien ro), 1440 giu nguyen 122px. Anh chup da xem bang mat: .tmp/test-runs/hq-fill-2026-12-11-12-09-37/ (row3 1440 light/dark + 1024). lint exit 0, typecheck ca hai phia exit 0. test:safe:all luot 20261211-191153-all chay tren cay cuoi sau moi sua doi: 687 file / 7.083 test PASS, 0 fail, 1 skip co san (server 2.350 + frontend 4.440 + rest 293).
Risk: thap — co che fill da co precedent trong repo, khong do JS, khong anh huong mobile (clip h-48 co dinh duoi lg). Luu y thiet ke Lan da duyet: so hang nhin thay van ~6-7 vi khung cao bang bieu do co dinh — diem moi la hang nao cung la chi cuc that (khong gop), footer dan sang tab day du, va khong bao gio co khoang trong duoi panel.
Decision: Lan chon Cach 1 (deu bang bieu do) sau khi xem anh chup that — 2 phuong an khac (hien tat ca / bieu do gian theo) bi loai vi pha can doi hoac phuc tap. Danh muc 11 chi cuc: Lan duyet nguyen trang tu truoc, khong doi gi.
Next: COMMIT TOAN BO theo yeu cau Lan — gom feature hq-office-stats (D1-D8), fix dau phay ECUS (cng-neps) va cai tien gian khung nay. Don scratch .tmp/*.tmp.* truoc khi commit (eslint quet .tmp).

Done: LOI SAU NGHIEM THU hq-office-stats DA SUA + DONG (bead cng-neps closed). Lan thu "Kiem tra du lieu" ECUS tren server test (tro ECUS that) gap loi do. Goc: dong cot ma_hq trong DEFAULT_ECUS_QUERY thieu dau phay BEN TRONG chuoi SQL (dau phay cuoi dong chi la phan tach mang JS) — SQL Server compat 100 bao "Incorrect syntax near the keyword 'AS'", moi preview/sync deu 500. Tro treu: D3 da viet test phong thu dau phay nhung chi kiem co_count_num, quen chinh cot moi ma_hq. Sua: test hoi quy TONG QUAT moi kiem moi dong cot SELECT ngoai (RED dung cho) + them 1 ky tu phay -> GREEN 6/6.
Verify: probe read-only len ECUS THAT sau build+restart API: preview 1 ngay 09/12/2026 HTTP 200, 7 to khai that tra ve TAT CA mang ma chi cuc dung ngu nghia 18A3/HQBACNINH, 18B1/HQTNGUYEN, 01PJ/HQVIETTRI — chung minh ca MA_HQ/TEN_HQ ton tai that trong DTOKHAIMD. 71 test xung quanh xanh (CoCount, PreviewContract, ImportMaHq, QueryHqColumns 6/6, ConfigRequestTimeout 44/44); typecheck server sach. API test stack 5001 dang chay dist MOI NHAT co fix.
Risk: thap cho fix (1 ky tu, da chung minh end-to-end). PHAT SINH TACH RIENG: preview/sync khoang ngay rong (~600 to / 11 ngay) timeout 120s vi SQL Server compat 100 khong phan trang duoc, hinh dang truy van CO SAN tu truoc tinh nang — bead cng-beh6 (P3) cho quyet dinh sau (tang timeout / tu chia nho khoang / toi uu truy van). Huong dan tam cho Lan: nhap tay khoang rong thi chia 2-3 ngay/lan; dong bo tu dong hang ngay (1-2 ngay) khong anh huong.
Decision: release-note.md DA CAP NHAT them: 2 dong SQL chinh xac can them vao query tuy bien luc deploy + canh bao ky luat dau phay + huong dan chia nho khoang ngay. Bai hoc quy trinh da ghi progress.md: test cho chuoi SQL ghep tay phai kiem TONG QUAT cau truc, va thay doi cham truy van ECUS nen probe read-only len ECUS that truoc khi chot.
Next: cho Lan thu lai "Kiem tra du lieu" tren server test (khoang 1-3 ngay). Van CHUA COMMIT/PUSH gi — cho Lan yeu cau. Don scratch .tmp/*.tmp.* truoc khi commit (gom ca verify-ecus-fix.tmp.mjs, find-ecus-days.tmp.mjs, check-query.tmp.mjs, d8-*.tmp.*); quyet dinh dung/xoa .tmp/seed-hq-demo.tmp.mjs.

Done: D8 hq-office-stats DA DONG — SPEC HOAN THANH TOAN BO, epic cng-qhvz da close. Lan nghiem thu walkthrough 6 tieu chi tren test stack va tra loi "ok roi"; Lan xac nhan danh muc 11 chi cuc seed trong migration 025 la dung, khong can sua. Release note tieng Viet tai .kiro/specs/hq-office-stats/release-note.md. Da don dep du lieu mau: xoa dung 120 dong seed trong transaction chi khop marker (declaration_no '99900%' / id 'decl-testhq-'), count truoc/sau 999 -> 879 chinh xac, 0 dong seed con lai, 0 to con ma HQ tren test stack; seed script chi tung INSERT vao bang declarations nen khong co dong mo coi o bang con; script .tmp/seed-hq-demo.tmp.mjs giu lai trong .tmp (gitignored) de tai tao demo neu can. Da tra loi cau hoi cua Lan ve sua danh muc: danh muc TU HOC ma chi cuc moi khi nhap to khai (upsert o postgresDeclarationsStore.ts ~line 304, ON CONFLICT chi cap nhat raw_name nen ten seed/custom khong bi ghi de), khong co UI editor — Lan dong y hoan, bead cng-72i8 (P3) ghi nho y tuong.
Verify: test:safe:all luot 20261211-124600-all chay tren cay cuoi sau moi sua doi: 687 file / 7.077 test PASS, 0 fail, 1 skip (server 2.349 + frontend 4.435 + rest 293). lint exit 0, typecheck:frontend exit 0, typecheck:server-v4 exit 0 — tat ca tren cay cuoi. Phi ton payload /reporting/view ky 12/2026 (8 chi cuc gom pseudo): +2.434 bytes (+0,25%) tren goi ~985 KB — da ghi progress.md kem caveat tham so ngay phai la dd/mm/yyyy (ISO yyyy-mm-dd im lang tra offices rong). Probe trinh duyet that D6 16/16 PASS, D7 13/13 PASS (xem entry duoi).
Risk: khong con rui ro mo trong spec. LECH SPEC TONG HOP da trinh Lan va Lan khong phan doi: (1) select native thay popover+search o bo loc chi cuc (D7); (2) tab hq import tinh thay lazy (D6); (3) nut "Thu lai" chi co o tab hq (D6). Ba lech nay da ghi progress.md.
Decision: khong con quyet dinh nghiep vu nao mo. Danh muc chi cuc: Lan duyet nguyen trang. UI editor danh muc: hoan (cng-72i8). VIEC CON LAI NGOAI SPEC: luc deploy len moi truong that phai them 2 cot MA_HQ + TEN_HQ vao cau truy van ECUS tuy bien — viec tay mot lan, da ghi trong release-note.md. CHUA COMMIT/PUSH bat ky thay doi nao cua toan bo feature — cho Lan yeu cau.
Next: spec hq-office-stats XONG — khong con task nao. Neu Lan yeu cau commit: don .tmp/*.tmp.* truoc, chay pnpm bd:check. Neu Lan muon xem lai demo hq tab tren test stack: chay lai .tmp/seed-hq-demo.tmp.mjs (idempotent) vi hien tab hq chi con "Chua ro chi cuc" — DUNG trang thai that sau don dep.

Done: D6 hq-office-stats DA DONG (bead cng-qhvz.7 closed). Tab "Theo hai quan" (R4) hoan chinh trong trang Bao cao: strip 3 o (tong to ky / chi cuc nhieu nhat / it nhat), bang xep hang TAT CA chi cuc (pseudo-office "Chua ro chi cuc" canh tranh binh thuong, khong ghim), mini-track co cau loai hinh 130px, expansion bang click + Enter/Space (chevron xoay, aria-expanded) hien chi tiet loai hinh cham mau khop segment + deep link `hq=<ma>` kem ky; pseudo-office link `hq=__none__`; click ten nhan vien chuyen view=staff qua co che focus chung handleSelectStaffFromOverview; skeleton loading khop layout + error co nut "Thu lai"; footnote R6 chi khi co pseudo-office. HAI CON SAU THAT da bat: (1) `staffKey` bi toOffices trong packages/api-client/src/reportingClient.js loc mat — server gui du nhung client whitelist roi, click-through se mang undefined tren he that (test D5 khong bat vi fixture viet thieu staffKey ngay tu dau — bai hoc fixture phai khop contract server that); (2) type ReportingViewModel thieu offices — D5 tieu thu trong JSX khong typed nen tsc khong bat, den ReportViewer.tsx moi lo; da bo sung ReportingOfficeItem vao reportingClient.d.ts lan src/types/index.ts.
Verify: test tung file 111/111 xanh (reportHqView 25, hqViewModel 13, reportViews 17, reportLinks 12, reportViewer.views 44); reportingClient 26/26 sau fix; lint exit 0; typecheck:frontend exit 0; full frontend suite 439 file / 4.435 test PASS luot 20261211-123142 (LUU Y: luot nay truoc fix staffKey 1 dong — bang chung cuoi cho ca cay la test:safe:all o D8). Probe `.cutover/accept-d6-hq-tab.mjs` tren stack that **16/16 PASS**: bang 8 hang du lieu that, hang dau Chua ro chi cuc 504 (80,8%), expansion 18A3 ra B11 27 to (77,1%), deep link dung query from/to/hq, click link den trang to khai dung 35 hang + footer, click nhan vien mang staff key that (`staff=le thi mai` — xac nhan dau-cuoi sau fix), khach doc duoc, 3 theme render, mobile 390 khong tran ke ca khi mo rong, doi ky thang 10 khong con 18A3. Anh chup da xem bang mat: `.tmp/test-runs/d6-hq-tab-2026-12-11-05-42-52/`. Khong request /reporting/view phu: 0 lenh fetch trong view (grep evidence), pattern 1 call giu nguyen.
Risk: thap. LECH SPEC da ghi trong progress.md, PHAI TRINH LAN O D8: (1) spec noi "lazy loading follow teams" nhung moi view deu import tinh — da theo kien truc that; (2) spec doi retry button con staff/teams khong co — da theo chu cai spec, tab hq la tab duy nhat co nut "Thu lai" (hon nhe tinh nang); (3) D7 da lech: select native thay popover+search.
Decision: khong con quyet dinh nghiep vu mo trong D6. Spec con dung 1 viec: D8 — nghiem thu tong voi Lan.
Next: BAT DAU D8 theo .kiro/specs/hq-office-stats/tasks.md: (1) test:safe:all + lint + ca hai typecheck xanh; (2) walkthrough 6 tieu chi acceptance muc 5 cung Lan; (3) do payload /reporting/view truoc/sau ghi vao progress.md; (4) trinh Lan danh sach chi cuc seed trong migration 025 de xac nhan; (5) viet release note tieng Viet don gian: co gi moi, du lieu co tu khi nao, viec can lam luc deploy (them 2 cot vao query ECUS tuy bien cua moi truong that — D3 buoc 5), cach import lai Excel cu de bu lich su. XOA SEED 99900x sau khi Lan nghiem thu xong. KHONG commit gi — chi commit khi Lan yeu cau.

TEST STACK DANG CHAY (2026-12-11): API 127.0.0.1:5001 + UI 127.0.0.1:4180, DB docker kpi-cutover-db. Migration 025 da ap. Seed 120 to khai mau thang 12/2026 con nguyen: declaration_no LIKE '99900%' hoac id LIKE 'decl-testhq-%'. Du lieu that khong ma HQ -> "Chua ro chi cuc" 504 to thang 12, DUNG THIET KE. Tab hq xem tai: ?section=performance&tab=reports&range=this_month&view=hq. SAU KHI LAN NGHIEM THU XONG toan bo spec (D8): xoa seed rows bang marker tren, kiem count truoc/sau.

Done: D7 hq-office-stats DA DONG (bead cng-qhvz.6 closed). Bo loc "Co quan hai quan" tren trang danh sach to khai (R5) thong suot URL -> API -> SQL ca in-memory lan postgres: parse viet hoa khong phan biet hoa thuong, sentinel `__none__` loc to trong-chi-cuc (dich den cho deep link "Chua ro chi cuc" cua D6), options.offices kem ten danh muc, select native trong DeclToolbar hien nhan `ma · ten`, xuat Excel ke thua hq tu dong, case normalization trong normalizeState phia client.
Verify: server 72/72 (query 43 + pg store 29); frontend regression 98/98; urlState+tab 60/60; lint exit 0; typecheck ca hai phia exit 0; FULL FRONTEND SUITE 437 file / 4.387 test PASS luot 20261211-113818. Probe `.cutover/accept-d7-office-filter.mjs` tren test stack that **13/13 PASS** voi bang chung chat: dung 35 hang `table tbody tr` + footer "trong 35 to khai" khi loc 18A3, day 50 hang sau khi go loc, lowercase hq=18a3 van ra 35, `__none__` tra 504 hang trong-chi-cuc, options.offices 7 chi cuc, deep link ap dung select nhan "18A3 · HQ Bac Ninh", combine kind=export, mobile 390 khong tran. Anh chup da xem bang mat: `.tmp/test-runs/d7-office-filter-2026-12-11-04-51-16/`.
Risk: thap. Bai hoc: (1) API cong 5001 KHONG hot-reload — phai restart sau moi lan build truoc khi probe (mau `.cutover/restart-api.tmp.ps1`); (2) assert chuoi so trong innerText de duong tinh gia ("35" khop nhum "355") — phai dem DOM rows/footer co bien ngat; (3) strip "N to khai" tren dau trang la chi so CA KY khong doi theo bo loc — DUNG THIET KE, khong phai loi.
Decision: LECH THIET KE DA GHI NHO, PHAI BAO LAN O D8 — control la `<select>` native thay vi "popover + search khi qua ~8 chi cuc" (design 5); ly do: so chi cuc trong mot ky thuc te chi vai cai, select native khop chuan toolbar, YAGNI. `hq` KHONG duoc F5-nho — dung quyet dinh bead cng-3oxr (chi nho tab/bo loc nhanh/ky).


Done: D5 hq-office-stats DA DONG (bead cng-qhvz.5 closed). UI fingerprint rows trong DeclCompositionPanel hoan chinh: muc "Co quan hai quan trong ky" trong khoi Co cau to khai — moi chi cuc 1 hang (rank, ma HQ mono + ten, thanh nhieu mau theo loai hinh, tong canh phai), tooltip ReportTooltipBox, keyboard parity, top 5 + hang gop "Chi cuc khac (n)", an hoan toan khi khong co du lieu. Helper thuan officeFingerprint.js (assignLoaiHinhColors/groupOfficesForDisplay/buildOfficeSegments) + wiring ReportOverviewView. HAI BUG THAT da bat va sua: (1) seam api-client — buildReportingViewModel whitelist key nen offices tu server bi roi truoc khi toi frontend; them toOffices + offices vao view model va empty fallback (test RED truoc). (2) React duplicate key — pseudo-office maHq "" va hang gop maHq null cung fallback ve cung key khi 7+ chi cuc co chi cuc trang; sua hang thuong key "chua-ro-chi-cuc", hang gop key "chi-cuc-khac" (test regression RED truoc).
Verify: FULL FRONTEND SUITE XANH SACH luot 20261211-080853 chay SAU moi fix: file 437 pass / 0 fail | test 4.367 pass / 0 fail / 0 skip | 4 shard ~80s/shard. Targeted 40/40 (officeFingerprintRows 14 + reportingClient 26). LINT_EXIT=0, TYPECHECK_EXIT=0. Browser pass harness fixture (spec cho phep): Playwright 12 to hop (1440/1024/768/390 x light/dark/high-contrast) khong scroll ngang, 15 segment dung fixture, hover + keyboard tooltip hien, case 7 chi cuc co hang "Chi cuc khac (2)" voi 6 hang; screenshot xac nhan khop mockup y tuong 1.
Risk: thap. Bai hoc quy trinh: KHONG sua code giua heavy run — shard 2 luot dau fail dung test duplicate-key vi test RED ton tai ma fix chua kip ap dung; phai chay lai suite sach. Bai hoc shell: pnpm la batch shim — goi tu trong .bat khong co "call" thi cac lenh sau khong bao gio chay (batch verify lan dau chet ngam sau vitest). Thu tu cot SQL canonical van la invariant quan trong cua D4.
Decision: khong con quyet dinh nghiep vu mo. D1-D5 xong. Theo thu tu spec: D7 truoc (office filter tren trang danh sach to khai) roi D6 (tab "Theo hai quan") vi deep link cua D6 can dich den that.
Next: BAT DAU D7 theo .kiro/specs/hq-office-stats/tasks.md muc "Task D7 — Office filter on the declarations page (R5)". KHONG commit gi — chi commit khi Lan yeu cau. Don .tmp/*.tmp.* truoc khi commit.

TEST STACK DANG CHAY cho Lan thu D5 (2026-12-11): API 127.0.0.1:5001 (.cutover/start-api.ps1) + UI 127.0.0.1:4180 (.cutover/run-ui.ps1), DB docker kpi-cutover-db. Migration 025 DA AP vao kpi_cutover (run-migration.mjs, actualVersion 25). Da seed 120 to khai mau thang 12/2026 trai tren 7 chi cuc (18A3 35, 01E1 25, 18BC 20, 01PR 15, 28NJ 12, 18BE 8, 18B1 5) — marker de xoa: declaration_no LIKE '99900%' hoac id LIKE 'decl-testhq-%' (script seed: .tmp/seed-hq-demo.tmp.mjs, idempotent). Du lieu that 879 to cu khong co ma HQ nen hang "Chua ro chi cuc" dung dau voi ~504 to thang 12 — DUNG THIET KE (design 2.x: pseudo-office canh tranh xep hang nhu chi cuc that, phan anh trung thuc do bao phu). Da kiem chung end-to-end truoc khi dua Lan: API tra summary.offices 8 muc dung, UI khach (khong can dang nhap) hien muc "Co quan hai quan trong ky" tai ?section=performance&tab=reports&range=this_month, tooltip hover dung dinh dang, khong scroll ngang. Neu server chet: chay lai 2 script ps1 tren (build server da moi nhat). Luu y cosmetic: seed dung chung tax_code 2300873111 + ten "CONG TY TNHH DEMO SEED HQ" nen bang doanh nghiep co ten demo dung dau — chi la du lieu test. SAU KHI LAN NGHIEM THU XONG: xoa seed rows bang marker tren, kiem count truoc/sau.


Done: D4 hq-office-stats DA DONG (bead cng-qhvz.4 closed). Read model per-office aggregation hoan chinh. Suite luot dau do 4 test -> dieu tra: 2 test la REGRESSION THAT (page store derive SQL bang anchor chuoi 'license_reconciled_at FROM declarations d' va 'd.license_reconciled_at ORDER BY' bi gay vi D4 them cot office vao cuoi select/group by) — da sua goc bang cach dao cot office dung TRUOC license_reconciled_at trong canonical SQL, khong cham page store; co comment canh bao invariant trong postgresDeclarationAsyncReader.ts. 2 test con lai la expectation cu can cap nhat theo thiet ke: shape canonical +4 key office, reporting view them offices (fixture 2 to khong ma HQ -> dung 1 pseudo-office Chua ro chi cuc decls 2).
Verify: FULL SERVER SUITE XANH luot 20261211-072707: file 202 pass / 0 fail | test 2.338 pass / 0 fail / 1 skip | 80s. typecheck + lint server sach. 4 test fail cu chay le lai 30/30.
Risk: thap. Bai hoc quan trong: canonical SQL cua declarations bi page store derive bang anchor chuoi — license_reconciled_at phai luon la cot cuoi SELECT truoc FROM va cuoi GROUP BY truoc ORDER BY; cot moi them vao canonical phat chen TRUOC no (da ghi trong progress.md).
Decision: khong con quyet dinh nghiep vu mo. D1-D4 xong. Tiep theo D5: UI fingerprint rows trong DeclCompositionPanel — can load skill kpi-ui-craft truoc khi lam.
Next: BAT DAU D5 theo .kiro/specs/hq-office-stats/tasks.md: doc spec D5 + design section ve DeclCompositionPanel, mockup.html la chuan hinh dang Lan da duyet. Thu tu con lai: D5 -> D7 -> D6 -> D8. KHONG commit gi — chi commit khi Lan yeu cau.

Done: spec hq-office-stats hoan chinh tai .kiro/specs/hq-office-stats/ (requirements.md, design.md, tasks.md, mockup.html = ban Lan da duyet). Epic bead cng-qhvz (P2, open). Quyet dinh Lan 2026-12-11: ket hop y tuong 1+4, khong ty le loi/diem tru, top 5 + nhom khac. 8 task D1-D8, thu tu D1 D2 D3 D4 D5 D7 D6 D8.
Verify: chua trien khai gi — cho Lan duyet spec. Phat hien ky thuat then chot da ghi trong requirements.md H1-H7 (ma_hq Excel bi drop; ECUS XML co MA_HQ+TEN_HQ; xung ten voi hq_agencies = dai ly khach hang).
Risk: du lieu qua khu khong backfill duoc (Excel); ECUS can xac minh cot MA_HQ/TEN_HQ trong D1; live env co query tuy bien can them 2 cot luc deploy.
Decision: Cho Lan duyet spec -> trien khai D1 truoc (xac minh noi luu declarations + cot ECUS).
Next: Lan duyet spec xong -> bat dau D1 theo tasks.md.

## XONG dot UI nho: 11 bead da sua/xac minh (10-11/12/2026) — cho full suite de commit
- Done: 11 BEAD DA DONG sau khi kiem chung tung cai voi code hien tai. (1) cng-agoy — deep-link tab can quyen (?tab=health) bi ha ve reports luc boot vi parse khi currentUser=null; them resolveHydratedDeepLink + khoi phuc trong App.tsx sau khi phien tai xong. (2) cng-nmdd — focus ban phim roi ve body khi module lazy tai xong: rail Radix tu kich hoat tab khi focus; chuyen activationMode=manual (Tab chi di focus, Enter/Space moi chuyen trang) + probe that xac nhan. (3) cng-f2o5 — nut X dong dialog dung chung tu icon 16px khong nhan thanh vung bam 32px/44px cam ung kem focus ro, nhan tieng Viet. (4) cng-2nc6 + cng-babv — scroll ngang 390px: SegmentedControl them max-w-full flex-wrap, khung tim kiem tab Nhan vien max-w-full; do Playwright 5 trang deu 390/390 (truoc staff la 444). (5) cng-45mu — DONG loi thoi: SlipTable da co khung overflow-x-auto rieng tu spec point-slips. (6) cng-k62d — /view?limit cat danh sach TRUOC khi attachViewExtras tinh tong ky; gio tinh extras tren du lieu day du roi moi cat. (7) cng-696w — cua so tuoi 1.5s gio chi ap cho lan tai thanh cong dau tien (boot echo), khong nuot version bump that hay loi fetch. (8) cng-cd7p — bo window.prompt khi dat ten mau bao cao: them prompt() vao useAppDialog dung AlertDialog design-system. (9) cng-deiw — DONG da het: tests/e2e.admin-flows.test.jsx xanh 4/4 tren code hien tai. (10) cng-cx71 — nhan vien dang nhap khong con goi /api/v4/auth/accounts (403) vi reloadAccounts chi chay khi co quyen accountManage.
- Verify: tung bead co test RED->GREEN rieng (appShellNavigation 33/33 + tich hop App, appShellFrame 15/15, uiDialogClose moi, reportSharedControls, server reportingService 7/7, useReportViewerReadModel 14/14, useAppDialogPrompt moi + xung quanh 43/43, auth 11/11). Gates tong: 138 test xanh; lint 0 loi 0 canh bao; typecheck:frontend sach. Browser that 390px: 5 trang reports/adjustments scrollWidth=390. Full test:safe:all DANG CHAY nen (suite-final).
- Risk: thap — cac sua deu nho, tai su dung pattern co san (TeamDetail, useAppDialog, ds tokens). Luu y: nut X cua AppDialog (confirm/alert) la ban rieng chua xu ly — neu Lan thay can thi mo bead moi.
- Decision: cng-ksb7 LAN DA DUYET mau chu toi tren nut brand (ghi nhan 10/12). HAI BEAD KHONG SUA, CAN LAN QUYET: (a) cng-3oxr — mat page-size sau F5 la THIET KE CO CHU DICH Lan duyet 2026-12-07 (F5 = ve trang thai neo, bo q/page/size; test appShellNavigation pin dung dieu nay) — bead xung dot thiet ke, can Lan chon: giu nguyen va dong bead, hoac them size vao nhom duoc nho nhu so thich hien thi. (b) cng-6um — query ECUS thieu cot nhanh co that nhung repo khong co thong tin cot nguon nao cua ECUS chua nhanh (co the la du lieu noi bo cong ty khong ton tai trong ECUS); doan ten cot vao query san xuat co the lam hong CA DONG BO — can Lan xac nhan voi dau moi ky thuat ECUS cot nguon that, hoac dong neu nhanh von chi co tu Excel.
- Next: cho suite-final xanh -> commit dot nay (11 bead). Sau do trinh Lan: de xuat thong ke ma HQ x loai hinh trong khoi Co cau to khai (Lan da chot huong gop chung, cho y tuong sang tao de duyet) + 2 quyet dinh 3oxr/6um o tren. Viec treo: khong con bead nhom 3/4/5 nao khac.

## XONG dot fix loi dot 3: h328 + 3tx DA COMMIT 0a72998 (10/12/2026 ~20h) — cng-i59 cung da dong theo quyet dinh Lan
- Done: THEM 2 BEAD XANH sau khi kiem chung con that voi he thong hien tai. (1) cng-h328 — export Excel lech khi quy tac nhieu giai doan: file bead nhac da chuyen vao packages/backend-shared/src/reporting/reportExportPayloads.js nhung van thieu truyen ruleTimeline vao buildReportingReadModels; timeline da co san trong sourceSnapshot.rules.timeline. Fix: them pickActiveRuleTimeline — chi truyen timeline khi bo quy tac duoc chon la bo active, khop ngu nghia pickRuleInputs cua /view. Test: 2 test moi trong tests/reportExportPayloads.test.js (active co timeline, bo cu KHONG co), RED 1 fail dung -> GREEN 4/4, xung quanh export 20/20. (2) cng-3tx — nhat ky audit khong ghi duoc: server shared-sync write chi ho tro 2 key nen audit_logs_v1 roi vao default (404), doc tra [] cung -> trang AuditLog.tsx LUON TRONG tren v4 (anh huong nguoi dung that: 7+ module frontend pushAuditLog deu bi roi im lang). Fix: them case audit_logs_v1 vao ca 2 duong doc/ghi qua projections store theo dung pattern command-center-pins. DIEM QUAN TRONG phat hien khi sua: client gui CHUOI JSON (writeAuditLogs goi JSON.stringify) nen case phai parse qua normalizeSharedSyncPayload nhu team roster — neu khong se luu rong. Test moi tests/server-v4/sharedSyncAuditLogs.test.js 3 test pin ca truong hop chuoi JSON, RED 2 fail dung -> GREEN, xung quanh shared-sync 21/21.
- Verify: h328 4/4 + export xung quanh 20/20; 3tx 3/3 + shared-sync xung quanh 21/21. lint sach (LINT_OK), typecheck:server-v4 sach (TC_OK). Ca 2 bead da dong trong bd. CHUA chay full suite — can chay truoc commit.
- Risk: thap. h328 chi them tham so co san trong read models; 3tx them case moi vao switch, khong doi case cu — test guard pin cac key cam ghi (decl_rows_v1...) khong he co audit_logs_v1 nen khong xung dot. Luu y: nhat ky audit chi tich luy TU KHI fix nay — cac thao tac truoc do khong khoi phuc duoc. Y tuong server tu ghi audit khi mutation (trong bead) la cai tien lon hon, can spec rieng neu Lan muon.
- Decision: Lan da uy quyen commit khi full suite xanh. PHUONG AN ma HQ: DA TRINH LAN 3 phuong an (A tab rieng Co quan hai quan — de xuat; B bo chon trong tab Tong quan; C toi thieu chi cot+filter) + 2 cau hoi nghiep vu (chi so nao quan trong; co can bao phu to khai ECUS khong) — DANG CHO LAN CHON. cng-i59 Lan da chot dong theo (a) nhung CHUA DONG BEAD — can dong phien toi. cng-ksb7 van cho Lan nhin truc tiep mau chu tren nut accent.
- Next: chay full test:safe:all -> commit (h328 + 3tx, 4 file: reportExportPayloads.js, sharedSyncStorage.ts, 2 file test + so sach). Sau do nhom UI nho con lai (2nc6+babv scroll ngang 390px, f2o5 nut dong dialog nho, nmdd focus ban phim, agoy deep-link, 45mu, 3oxr, k62d, 696w, cd7p, deiw, 6um, cx71) — luon kiem chung tinh phu hop truoc khi sua. Viec treo: dong bead cng-i59; Lan chon phuong an ma HQ thi viet spec.

## XONG dot fix loi nhom 3/4/5 dot 2: dezs + zba1 DA COMMIT 98fab5f (10/12/2026 ~18h30)
- Done: COMMIT 7d11e5c dot 1 (8 bead + regression fix, 23 file) da xong truoc do. Dot 2 THEM 2 BEAD XANH: (1) cng-dezs — server MstAssignmentsRepository.resolveStatus lowercase trang thai MST (Da gan nhan vien -> da gan nhan vien) va bia fallback tieng Anh assigned/pending khi rong, trong khi duong ghi giu nguyen tieng Viet canonical -> client GET roi ghi lai qua /batch an 409 mst_row_stale GIA vi planChanges.sameRow so nguyen van. Fix: resolveStatus chi trim, tra nguyen trang, bo lowercase + fallback; test moi tests/server-v4/mstAssignmentsStatusRoundtrip.test.js 5/5. (2) cng-zba1 — StaffDetailDialog truoc khong co trang thai dang tai/loi cho to khai lazy: loi mang mot lan la dialog trong toi khi doi ky. Fix theo pattern TeamDetail (spec 13): tab To khai va Phieu diem hien "Dang tai…" khi loading, "Khong tai duoc to khai. Bam Thu lai." + nut khi error; ReportStaffView truyen detailRows + onRetryRows. Sua kem harness test: describe countOnly thieu afterEach(cleanup) lam ro ri DOM. Test: 3 test moi, RED 2 fail dung -> GREEN 49/49, xung quanh teams+detailRows 31/31.
- Verify: zba1 49/49, dezs 5/5 (31/31 xung quanh). lint + typecheck sach. Full suite 20261210-173334-all xanh toan bo: server 2315pass/0fail-that (1 fail duy nhat la runtimeRoutes PIN HANH VI CU — seed dong legacy khong status, mong doi fallback bia 'assigned'; da sua test thanh pass-through '' o 3 cho, xanh 23/23 standalone truoc commit), frontend 4326pass/0fail, rest 293pass/0fail. Can cu sua test: client da co inferDefaultMSTStatus suy trang thai mac dinh TIENG VIET phia client — fallback tieng Anh server thua va chinh la nguon 409 gia. Hook pre-commit xanh, COMMIT 98fab5f xong, cay sach.
- Risk: thap. dezs thay doi ngon ngu doc status MST nhung client da co sanitizeMSTStatus canonicalize san (workaround phia client gio thua nhung vo hai); zba1 chi them nhanh UI khi status khac ready — rows san co (truong hop cu truoc E1) van hien bang nhu truoc.
- Decision: Lan da uy quyen commit khi full suite xanh. cng-i59 van cho Lan quyet: (a) lam spec pipeline day du, (b) dong theo YAGNI — de xuat (b) tru khi v3 hien thi van don. cng-ksb7 van cho Lan nhin truc tiep mau chu tren nut accent.
- Next: phien moi tiep tuc ngay tu h328 (export Excel lech khi quy tac nhieu giai doan — da xac nhan con that nhung NHO hon mo ta: buildReportingReadModels da ho tro ruleTimeline, chi thieu truyen vao), roi 3tx (nhat ky audit khong ghi duoc — write chi ho tro 2 key, audit_logs_v1 roi vao default), roi nhom UI nho (2nc6+babv scroll ngang 390px, f2o5 nut dong dialog nho, nmdd focus ban phim, agoy deep-link, 45mu, 3oxr, k62d, 696w, cd7p, deiw, 6um, cx71). Luon kiem chung bead con phu hop he thong hien tai khong truoc khi sua (theo chi dao Lan). Cay lam viec sach, khong con gi cho commit.

## XONG HOAN TOAN lint-fix + dieu tra ECUS — tat ca da commit (10/12/2026 ~14h30)
- Done: (1) Commit f619933 spec unknown-type-codes (60 file) + d6a560b can lai do rong cot — hook pre-commit xanh. (2) Dieu tra LAN 2 ECUS ve "may nao import XML": KET LUAN CHAC — ECUS khong ghi may import file XML vao CSDL. Bang chung: to XML (IsImportXML=1) 98% khong co dong SYSUSER_EDITLOG nao (55/56 to tuan dau th12); PCName trong DLogInfo cua to XML la may BEN GUI file, sao chep tu noi dung XML — chung minh bang gio luon la 00:00:00; UserName luon "Root". Phat hien moi tich cuc: to nhap tay qua form co may that trong editlog toi 97% (430/444), he thong da khai thac dung 3 nguon qua operatorQuery.js — khong bo sot nguon nao. (3) Xu ly xong 26 canh bao lint co san: xoa code chet memberTeamMap (reportingLegacyMath), bo export thua PAGE_MODULES (chi dung noi bo), tach 23 helper/hook/hang khoi 13 file component sang 13 file util moi (declToolbarPresets, importAnnouncer, importBadgeTones, importUpdatesFormat, ecusSourceMapping, importIssuesFileName, useElapsed, coCodeUtils, coMonitorValidation, declarationAlertValidation, ecusConnectionUtils, filterScheduleUtils, importSettingsSections) — khong doi eslint config, khong re-export value.
- Verify: lint 0 loi 0 CANH BAO (truoc 26); typecheck frontend sach; full suite test:safe:all — server 2295/2295, frontend 4312/4312, rest 288/293 + property test breadcrumb sau khi sua import xanh 5/5 (= 6900/6901 nhu truoc); quet 1196 file khong con import nao tu duong dan component cu. Mot loi tu bat duoc: tests/properties/breadcrumbGeneration.property.test.ts van import generateBreadcrumbs tu duong dan cu (grep truncatetran truoc do bo sot) — da sua. PHAN LINT-FIX CHUA COMMIT — cho Lan quyet dinh.
- Risk: thap — tach file co hoc, typecheck + eslint + targeted xanh. Diem can chu y: type-only re-export ImportBadgeTone/EcusConnectionState giu tu file component (hop le, khong vi pham rule). saveEcusConnection/saveFilterSchedule trong file util dung Pick<ImportWorkspaceApi,...> de tranh import vong — runtime khong doi.
- Decision: khong can quyet dinh nghiep vu. Ket luan ECUS nghia la: muon biet ai import to XML vao he KPI thi chi con cach bat nguoi dung chon may/ten luc import trong he KPI (phuong an de xuat tu phien truoc) — cho Lan quyet dinh co lam khong.
- Next: cho full suite xanh -> bao cao Lan + cho Lan quyet dinh commit phan lint-fix. Scratch .tmp/ecus-x*.tmp.sql/out can xoa truoc commit.


## XONG spec unknown-type-codes (cng-4wns DONG) — canh bao ma loai hinh chua co trong quy tac (10/12/2026 ~12h)
- Done: A1-A3 (domain: bo canh bao spam tung dong, chong crash khi nhom thieu codes, ham listUnclassifiedTypeCodes + ruleTimeline), B1-B3 (read model + endpoint GET /api/v4/kpi-rules/unknown-type-codes 401/403/200, ket qua nhap tra unknownTypeCodes), C1-C5 (dong canh bao trong Bao cao + Ket qua nhap, khoi UnknownTypeCodesPanel dau trang Quy tac kem bo chon nhom de them ma, chuong thong bao chi admin rulesEdit — 1 block = 1 badge, tab KPI to khai hien "Cho phan loai"), D1 nghiem thu tong. Sua 4 test exact-shape/copy khoa hanh vi cu (khong phai bug san pham). Ngoai spec: chinh do rong cot bang To khai (cong ty 266px o 1440, cuon trong khung o 1024, khong cuon ngang trang o 390).
- Verify: full suite 6900/6901 xanh 0 fail (run 20261210-115538-all); build:safe PASS 3 buoc; lint 0 loi (26 warning co san); typecheck 2 phia sach; API test restart ban moi (PID 8776) + probe c3-probe-api ALL PASS tren du lieu that (E54 count=1, 09/12/2026). Browser probes: c1 3/3, c3-ui 8/8, c4 5/5, c5 3/3 — anh 1440/390 da xem bang mat.
- Risk: thap. C2 (dong canh bao trong Ket qua nhap) chi moi verify bang test 19/19 — panel chi hien ngay sau import that; verify live hoan den lan import that tiep theo. Canh bao E54 van con trong du lieu that: Lan can them E54 vao quy tac qua trang Quy tac KPI (bay gio da co nut them ngay trong khoi canh bao).
- Decision: theo spec Lan duyet — ma la = 0 diem phan loai hinh, cac phan khac tinh binh thuong; canh bao o 4 noi; chuong chi admin co rulesEdit/accountManage; poll 60s + refetch khi luu quy tac.
- Next: cho Lan quyet dinh commit. Viec 2 cua Lan (may nao nhap nhap XML tu may ngoai) DA KHAO SAT: ECUS khong ghi may nhap nhap cho to khai XML — chi 1/56 to co dau vet; ket luan chi tiet trong phien truoc, can bao cao lai Lan truoc khi quyet dinh lam tiep hay khong.

## XONG spec report-adjustments-stats (cng-livg) — tab Diem cong tru theo huong thong ke (10/12/2026)
- Done: A1 (server previous.adjustments + toPrevious), A2 (ADJUSTMENT_FAULT_BY_CATEGORY + adjustmentsStats.js, 10 dong tinh tay khop ngay), B1-B3 (6 panel moi: strip so, can can nhom, loi/100 to khai, doi hang, doanh nghiep loi khach, ma tran nv x nhom), B4 (ghep view + errBy tren URL + click-through nhan vien). Sua 2 bug that phat hien qua browser: cuon ngang mobile 390 (min-w-0 o PageLayout — layout shell chung) va click-through khong mo dialog (handler moi theo pattern openStaffViewWithParams).
- Verify: full suite 6842 pass / 0 fail / 1 skip; lint 0 loi (26 warning baseline); typecheck 2 phia sach; C1.1 Diem rong khop tay + khop o Tong quan (+12.5==+12.5); C1.2 12 anh (1440/1024/768/390 x sang/toi/high-contrast) khong cuon ngang, 0 loi console; C1.3 grep gates sach. build:safe + restart API (buoc cuoi C1.4).
- Risk: thap. Luu y PageLayout min-w-0 la sua o shell chung (chi cho phep co, khong doi trang dang vua); suite + browser khong hoi quy. Du lieu phieu thu gan het "Ho tro khac" -> cac khoi theo loai se thua tren he that cho toi khi phieu duoc chon dung loai (M5, da bao Lan).
- Decision: da theo 4 quyet dinh Lan duyet (D1 dem theo so luong, D2 chi phieu da duyet, D3 danh sach o cuoi, D4 giu nguyen du lieu sai loai). Chuan hien thi so: dau phay vi-VN theo formatDecimal cua app.
- Next: dong epic cng-livg sau bao cao. Go-live: khong migration; build:safe + restart API.

## CHO LAN DUYET spec report-adjustments-stats (cng-livg) (10/12/2026)
- Done: Lan chon y tuong 1,2,3,4,5,7 cho tab Diem cong tru. Viet spec .kiro/specs/report-adjustments-stats/ (requirements, design, tasks, progress) + mockup.html (so lieu minh hoa tren danh sach nhan vien that, da chup 1440 sang/toi + 390).
- Verify: mockup khong cuon ngang, khong loi console; test table 10 dong tinh tay trong design muc 4.
- Risk: du lieu phieu thu gan het la "Ho tro khac" -> cac khoi theo loai se thua tren he thong that cho toi khi phieu duoc chon dung loai (M5/D4).
- Decision: CHO Lan D1 (to khai loi dem theo so luong), D2 (chi phieu da duyet), D3 (danh sach phieu o cuoi), D4 (giu du lieu thu) + duyet bo cuc.
- Next: Lan duyet -> tao bead con A1..C1 va thuc thi theo thu tu tasks.md.

## XONG EPIC report-page-upgrade (cng-uewx DONG) + xu huong 12 thang (10/12/2026 ~01h)
- Done: sua 6 loi F2 Lan duyet — cng-2dlu (goc: enterProps spread className ghi de luoi 2 cot moi lan mo dau ky -> ca 4 hang Tong quan vo luoi), cng-z8u4 + cng-d1z1 (copy link giu dialog nhan vien va to dang mo; team= doc/ghi URL), cng-182o (link phieu cho duyet mang month + status=pending), cng-kuij + cng-79j9 (dedupe detail/schedules o module + cache dong da tai theo doi tuong bao cao) va goc cuoi cua cng-vz4r (/view thu hai do ruleId rong luc bo quy tac chua tai + baseline thua). Them xu huong 12 thang: server tra 12 thang, nut chon 6/12 (nho lua chon, doi tuc thi khong goi server), Excel du 12 thang (sheet "Xu huong 12 thang").
- Verify: full suite server 2285 + frontend 4238 + rest 293 PASS (0 fail, 1 skip); typecheck 2 phia sach; lint 0 loi (26 warning co san); API accept 14/14 (median 241ms, wire 34.7KB); F2 luot toan bo 11/14 — FAIL con lai deu da co bead: buoc 1 (cng-2nc6, chi con tab To doi 390px), 10 (cng-nmdd), 14 (cng-3oxr).
- Risk: thap. Hop dong /view doi: bo dang xem = bo ap dung thi gui ruleId rong (server hieu rong = bo ap dung, du lieu y het). Script F2 buoc 5 hieu chinh: dem /view = 1, lich gui dem rieng <=1, co lap khoi tuy chon cua buoc truoc.
- Decision: xu huong — chon "them tuy chon 6/12, mac dinh 6" (du lieu moi tu 09/2026 nen 12 thang dang con trong nhieu); Excel luon du 12. Tab Diem cong tru: CHO Lan chon y tuong (de xuat trong bao cao) roi moi viet spec.
- Next: Lan chon huong tab Diem cong tru -> viet spec. Go-live epic: khong migration; build:safe + restart API.

## XONG F2 + F3-phan-1 — epic cng-uewx GIU MO vi 7 loi that tu F2 (09/12/2026 ~23h30)
- Done: F2 nghiem thu trinh duyet xong, on dinh 2 lan chay (script .cutover/accept-report-page-browser.mjs, ket qua .tmp/f2-shots/f2-results.json). F3: review doc lap xong, commit 332d920 sua 2 loi CAO export + 2 loi trivial. 15 bead mo (9 tu review + 6 tu F2; cng-g5x7 dong vi trung cng-nmdd). F2/F3 da danh dau trong tasks.md. Backlog day du.
- Verify: reportExportTemplates 14/14, exportModel 17/17, dialog 12/12, actions 7/7; typecheck sach; lint 0 loi; commit 332d920 hook xanh.
- Risk: cng-2dlu (P1) panel Nhan vien dan dau sap 26px — nguoi dung khong xem duoc xep hang; nen uu tien slice tiep theo. cng-z8u4 staff param bi xoa — hoi quy Lan tung bao.
- Decision: cng-vz4r GIU MO — F2 buoc 5 FAIL (schedules trung 2 lan + detail trung 2 lan, bead cng-79j9/cng-kuij). Epic cng-uewx GIU MO cho toi khi cac loi F2 xu ly xong.
- Next: Lan quyet dinh uu tien. De xuat slice tiep: cng-2dlu (P1, nhin thay ngay) + cng-z8u4 + cng-d1z1 (copy link) + cng-182o (link cho duyet sai thang). Sau do moi dong epic + bao go-live. Khi nghiem thu lai: node .cutover/accept-report-page-browser.mjs (co the chay le tung buoc bang tham so, vd ... 3,5).

## DANG F2/F3 — commit 332d920 da sua 2 loi CAO export; F2 lan 1: 7 PASS/7 FAIL, cho lan 2 (09/12/2026 ~23h)
- Done F3-phan-1: commit 332d920 sua 2 loi CAO export (double-count dieu chinh trong Excel server; sheet Phieu diem trong cot Thang/Diem do sai shape) + toast prefix + cot Ghi chu dialog. 8 bead mo cho cac phat hien con lai: cng-kf1r (detail thieu ruleId), cng-zba1 (dialog thieu loading), cng-d1z1 (team URL), cng-h328 (ruleTimeline export), cng-696w (staleness), cng-k62d (limit), cng-j9pl (detail perf), cng-sv90 (tach file).
- F2 lan 1 xong (.tmp/f2-shots/f2-results.json): PASS buoc 2/4/8/9/13; FAIL buoc 1 (scroll-x mobile + tooltip ngoai viewport), 3 (strip viec=3 nhung trang dich=0), 5 (3 request thay 1; detail team goi 2 lan), 6 (team khong ghi URL — da bead cng-d1z1), 7 (sheet to doi thieu "Tổ 3"), 10 (keyboard), 11 (panel rong 26px), 12 (Tổ sau khong doi), 14 (size=null sau reload). Can phan tich loi that vs loi script.
- Next: doc bao cao cuoi subagent F2 (cab1bb79), phan loai that/script, sua nho + bead lon, dong cng-vz4r CHI KHI buoc 5 pass, dong epic cng-uewx, bao cao Lan kem go-live note.
- Verify: reportExportTemplates 14/14, exportModel+payloads 17/17, dialog 12/12, actions 7/7 xanh; typecheck sach; lint 0 loi.
- Risk: F2 nhieu FAIL — kha nang epic chua dong duoc trong phien nay; uu tien chot loi CAO da commit.
- Decision: chua quyet gi them.

## XONG F1 + gzip (Lan chon phuong an A) — dang sang F2 trinh duyet (09/12/2026 ~22h30)
- Done: Lan chon phuong an A cho cng-jxnc. Gzip JSON bang zlib built-in (khong them dependency): server-v4/src/app/gzip-json-response.ts moi (72 dong, chan res.json, gzip JSON lon, ne SSE/xlsx/client khong nhan gzip), dang ky app.use o build-v4-app.ts:213. Test TDD tests/server-v4/gzipResponses.test.js 7/7 xanh. Nghiem thu accept-report-page-api 2 LAN LIEN TIEP 14/14 PASS: wireBytes 34.680 (encoding gzip, goc 428.921, ngan sach 153.600); median 233/240ms. Bead cng-jxnc DA DONG. E4+F1 da tick [x] trong tasks.md.
- Verify: full suite test:safe:all PASS 6801/6802 (1 skip, 0 fail, 8 lo 665 file, log .tmp/test-runs/20261209-213400-all). Lint 0 loi (26 warning co san). typecheck server sach. build:server-v4 xong, API test stack da restart ban moi tren cong 5001.
- Risk: thap — gzip la chuan web, trinh duyet tu giai nen; SSE alerts duoc ne ro bang test.
- Decision: middleware gzip chi ap cho res.json lon; check 14 van lech co chu dinh (sheet "Nhân viên" theo E5). UI test stack chay san cong 4180.
- Next: F2 — nghiem thu trinh duyet 14 buoc (spec tasks.md muc F2). Brief day du da viet san tai .cutover/f2-brief.md (moi truong, 14 buoc nguyen van, goi y ky thuat, bo sung: trang bao cao la TAB trong KPICalculator khong phai route rieng). Sau F2 la F3: danh gia nhom A-E nhu nguoi la, dong cng-vz4r neu F2 buoc 5 pass, tick follow-up ui-refresh-2026 2.x, dong epic cng-uewx, bao cao Lan kem ghi chu go-live (khong migration; rebuild + restart API). Bead P3 cng-54iw (ten file xuat mat chu đ) van mo, slice rieng.
- Gotcha moi: python3 -c inline voi chuoi chua backtick bi bash an; powershell -Command voi $_ cung bi an — luon viet script vao file .tmp/*.tmp.* roi chay. curl tu WSL khong thay API Windows (khac network) — kiem tra bang node Windows. supertest tu them Accept-Encoding: gzip (test no-gzip phai override header) va khong doc text/event-stream vao .text (test SSE phai doc raw stream).
## 2026-12-04 — Spec kpi-date-effective-scoring: task C2 xong (cng-3po9)

- Done: hop thoai luu/dat mac dinh hoi o "Ap dung tu ngay" (mac dinh hom nay gio Viet; bo trong khoa nut xac nhan; ngay qua khu hien canh bao); tom tat tac dong tinh lai theo bo quy tac co hieu luc o ngay da chon, ban xem truoc bat chuoc may chu (lich rong thi them moc goc); panel thong tin chung bo o nhap ngay, hien nhan chi doc "Dang ap dung tu...". DAY LA THAY DOI DAU TIEN LAN NHIN THAY TREN MAN HINH.
- Verify: test moi tests/ruleImpactDialogDate.test.jsx RED 8/8 -> GREEN 8/8; hoi quy 4 file xanh het; typecheck frontend 0 loi; lint 0 errors; UI review kpi-ui-craft muc 11 da ghi vao progress.md (static+motion sach; browser pass dung harness jsdom theo AGENTS.md muc 3).
- Risk: trung binh — handleSave gio dung ngay cua dialog (state effectiveFrom) thay vi rule.applyFrom; test bo qua dialog phai goi setEffectiveFrom truoc (da voi 4 test workflow).
- Decision: test read-only cua rulesEditor sua tu "input date bi khoa" thanh "khong con input date trong panel" — hoi quy co chu dinh vi o ngay chuyen vao dialog; bead trung cng-ot2n.7 tu phien B3 da dong.
- Next: task C3 — "Dat mac dinh", restore, import, "Khoi phuc toan bo", "Xoa" (cac lenh con lai tao moc lich).

## 2026-12-03 14:23 — C3 xong: moi lenh ghi quy tac deu qua ngay ap dung

- **Done**: Dat mac dinh / khoi phuc phien ban bo dang ap dung / import vao bo dang ap dung / Khoi phuc toan bo deu hoi 'Ap dung tu ngay' (hop thoai tac dong hoac hop thoai ngay moi RuleEffectiveDateDialog); nut Xoa khoa tren bo dang ap dung kem giai thich; mo phong + khong gian thu cham 'diem hien tai' theo ngay to khai. Sua loi that cua C2: effectiveFrom bay gio toi duoc may chu (truoc do bi roi giua duong trong rulesApi).
- **Verify**: test moi 7/7 xanh (viet truoc, do truoc); hoi quy useRulesEditorWorkflow 25/25 sau khi cap nhat 5 ky vong co chu dinh; typecheck frontend 0 loi; lint 0 loi (22 canh bao cu); static pass UI sach; wire shape restore-collection khop schema may chu.
- **Risk**: importCurrentRule/importAllRules gio cho them 1 buoc xac nhan ngay — nguoi dung cu quen luong cu co the bat ngo, nhung dung thiet ke Lan duyet.
- **Decision**: bo quy tac KHAC (khong phai bo dang ap dung) khi import/khoi phuc khong hoi ngay vi khong tao moc lich — dung design 6.3.
- **Next**: C4 — man 'Lich ap dung' cho Lan tra cuu toan bo lich su moc.

## 2026-12-04 — Spec kpi-date-effective-scoring: task C1 xong (cng-ot2n.9)

- Done: client collection giu lich ap dung; danh sach to khai tinh KPI moi dong bang bo quy tac cua ngay dong do (the hien qua getCardKpiDisplay va tinh lai khi sua dong); export JSON khong kem lich.
- Verify: test moi xanh trong tong 46/46 (do truoc khi cai); hoi quy hook + rules xanh; typecheck frontend 0 loi; lint 0 loi.
- Risk: thap — lich rong thi hook dung bo co dinh y nhu cu; resolver chi doc storage mot lan moi render.
- Decision: truyen ham rulesForRow xuong hook thay vi timeline (giu nguyen mau DI san co, hook khong import rules.js); khong memo vi doc storage dong bo re.
- Next: task C2 — hop thoai luu hoi "Ap dung tu ngay" (thay doi dau tien Lan nhin thay tren man hinh).

## 2026-12-04 — Spec kpi-date-effective-scoring: task B3 xong (cng-ot2n.8)

- Done: doi chieu giay phep dung bo quy tac cua ngay to khai cho import/keys/period/backfill va dong dau moi to bang dau cua snapshot da doi chieu to do (R4.1); loader dien timeline tu collection; rule_change co y khong dung lich; lich rong thi he thong y nhu truoc.
- Verify: test moi 10/10 xanh (do 10/10 truoc); hoi quy 7 file doi chieu xanh het; typecheck server 0 loi; lint server 0 loi.
- Risk: trung binh — day la lan ghi du lieu that vao cot rule_stamp theo nhieu gia tri; da kiem chung gom lo theo dau trong test.
- Decision: KHONG doi postgresLicenseReconcileStore — service gom lo theo dau trong cung mot trang nen moi lan ghi van mot dau; to khong co ngay du phong ve bo dang ap dung.
- Next: task C1 — o "Ap dung tu ngay" trong hop thoai luu quy tac (phan giao dien dau tien Lan nhin thay).

## 2026-12-04 — Spec kpi-date-effective-scoring: task B2 xong (cng-ot2n.6)

- Done: reporting service truyen lich ap dung vao buildReportData theo bang 5.3 (khong ruleId hoac ruleId=active thi kem lich; bo khac xem thu thi khong); snapshot ngay thang co khoa freshness theo ruleTimelineKey; repository chuan hoa rules trong tung moc thanh KpiRuleSet day du. TU DAY BAO CAO TINH THEO NGAY TO KHAI THAT.
- Verify: test moi 6/6 xanh (do 6/6 truoc); hoi quy reporting 20/20 + projection 5/5 + kpi-rules 85/85; typecheck server+frontend 0 loi; lint server 0 loi.
- Risk: trung binh — day la diem tinh nang co tac dung that tren bao cao; snapshot thang cu tu tao lai mot lan do khoa freshness moi.
- Decision: ruleId khong ton tai roi ve bo active (fallback san co) nen van kem lich; API GET kpi-rules tra kem timeline (bo sung, khong pha vo).
- Next: task B3 — doi chieu giay phep theo ngay to khai.

## 2026-12-04 — Spec kpi-date-effective-scoring: task B1 xong (cng-ot2n.5)

- Done: buildReportData tinh moi dong to khai theo bo quy tac co hieu luc o ngay dong do khi co lich ap dung; ban do giay phep dung lai theo moc (khong tao lai moi dong); output them ruleMode va rulePeriodsInRange. Chua co noi nao truyen timeline vao — B2 moi noi day.
- Verify: 5/5 test moi (RED truoc GREEN sau); hoi quy reporting 73/73 frontend + 22/22 server; lint + 2 typecheck exit 0.
- Risk: thap — timeline rong thi hanh vi y nhu cu (ruleMode single); chu ky computeKPI/computeLicenseSnapshot khong doi.
- Decision: test hieu nang dung cau hinh giay phep 2000 ma de duong khong cache cham ro ret, nguong 1.5x+50ms.
- Next: task B2 — reporting service truyen timeline, freshness key co ruleTimelineKey.

## 2026-12-04 — Spec kpi-date-effective-scoring: task A3 xong (cng-ot2n.3)

- Done: moi lenh thay bo quy tac dang ap dung (luu, dat mac dinh, xoa, khoi phuc) ghi mot moc vao lich ap dung trong cung transaction; ngay ap dung tu body hoac mac dinh hom nay gio Viet; ngay sai dinh dang bi 400; loi ghi lich thi huy toan bo. 11 test moi + cap nhat test hoi quy theo T8/T9.
- Verify: 66/66 + 16/16 route + 29/29 schemas/history/store xanh; typecheck + lint server exit 0.
- Risk: trung binh — day la lenh ghi nghiep vu that dau tien len bang timeline; hanh vi luu bo dang ap dung gio dong dau applyFrom theo ngay hieu luc (T8) va xoa bo dang ap dung day bo thay the len (T9) thay doi so voi truoc.
- Decision: giu nguyen thiet ke — moc bi thay chi dong dau, khong mat, tra cuu duoc trong lich su.
- Next: task B1 — doc quy tac theo ngay to khai trong bao cao/doi chieu.

## 2026-12-04 — Spec kpi-date-effective-scoring: task A2 xong (cng-ot2n.2)

- Done: migration 019 bang kpi_rule_timeline + store doc/ghi lich ap dung (postgres, sqlite tra rong); bo doc async tra kem timeline.
- Verify: 86/86 test 8 file kpi-rules+migration; typecheck+lint server exit 0; test stack ap 019 lan 1 (appliedCount 1), lan 2 khong con gi ap (luy dang).
- Risk: thap — chua dong ghi nao dung bang moi (A3 moi ghi); sqlite/noop khong co timeline theo thiet ke.
- Decision: tap mo dau giao dich khong doc timeline (tranh query thua); module chung postgresKpiRuleTimeline.ts tranh import vong.
- Next: task A3 — ghi moc cho moi lenh thay bo dang ap dung.

## 2026-12-04 — Spec kpi-date-effective-scoring: task A1 xong (cng-ot2n.1)

- Done: module thuần packages/domain/src/ruleTimeline.js (+ .d.ts): isYmd, vietnamYmd, normalizeRuleTimeline, resolveRuleEntry, resolveRuleForDate, planSupersede, applyPlannedEntry, ruleTimelineKey, timelinePeriods; tests/ruleTimeline.test.js theo bảng design mục 3.
- Verify: vitest tests/ruleTimeline.test.js 26/26 pass; import được từ Node (9 export); lint exit 0 (0 lỗi, 22 cảnh báo cũ); typecheck:frontend và typecheck:server-v4 exit 0.
- Risk: thấp — module mới, chưa nơi nào gọi; chưa đổi hành vi người dùng.
- Decision: resolveRuleEntry không phụ thuộc thứ tự đầu vào; mốc xem trước có ngày sai bị bỏ.
- Next: task A2 (migration 019 + store).

## 2026-12-04 — Viết spec date-effective scoring (cng-ot2n) theo quyết định 1A 2A 3A của Lan

- Done: spec .kiro/specs/kpi-date-effective-scoring/ (requirements, design, tasks, progress): 13 task A1-D3; lịch áp dụng quy tắc (bảng kpi_rule_timeline, migration 019), mốc gốc ghi ở lần lưu đầu sau go-live, báo cáo/đối chiếu/danh sách tờ khai chọn quy tắc theo ngày tờ khai, hộp thoại lưu hỏi "Áp dụng từ ngày".
- Verify: tài liệu, không có code; đối chiếu tên file/hàm trong spec với repo (ls/grep), probe chỉ đọc stack thử: 1 bộ quy tắc 1,3 KB, 79 snapshot lịch sử, 375 tờ khai đều có ngày.
- Risk: lưu lùi ngày làm đổi KPI tháng đã chốt — có cảnh báo số tờ khai; đề xuất ngày khóa sổ làm follow-up.
- Decision: T2 lưu từ ngày D thay mọi mốc bắt đầu từ D trở đi; T9 không cho xóa bộ đang áp dụng (báo Lan cùng spec).
- Next: thực thi spec từ task A1 khi Lan bảo.

## 2026-12-04 — Màn Quy tắc KPI mặc định chỉ xem, phải bấm "Chỉnh sửa" (commit 895a7a9)

- Done: editMode + enterEditMode/exitEditMode trong useRulesEditorWorkflow; thanh "Chỉnh sửa"/"Xong" trong RulesEditor; lưu xong tự về chế độ xem; thoát khi còn thay đổi thì hỏi bỏ; khách không thấy nút.
- Verify: rulesEditor + useRulesEditorWorkflow 33/33, rulesEditor.controls 8/8, v4SavePaths hooks 17/17; lint 0 lỗi; typecheck:frontend exit 0; hook pre-commit đạt.
- Risk: thấp — chỉ thêm tầng khóa giao diện; test ghi cũ cập nhật để bấm "Chỉnh sửa" trước.
- Decision: đổi tab bộ quy tắc cũng thoát chế độ chỉnh sửa.
- Next: spec date-effective scoring.

## 2026-12-04 — Nhóm loại hình động (Nhóm 4+), sửa tên/mô tả nhóm (commit 293d4d5)

- Done: normalizeRule giữ mọi nhóm (trước đây xóa lặng nhóm 4); nút "Thêm nhóm"; ô sửa tên và mô tả nhóm.
- Verify: 58/58 test các file liên quan; lint 0 lỗi; typecheck:frontend exit 0.
- Risk: chuyển mã sang nhóm mới đổi điểm KPI — Lan xem tác động trước khi lưu.
- Decision: nhóm mới mặc định rỗng, điểm 0.
- Next: Lan tự thêm Nhóm 4 trong màn Quy tắc KPI.

## 2026-12-04 — Spec kpi-reconcile-and-rules: task E3 xong — SPEC HOAN THANH TOAN BO (A1-E3)

- Done: backfill đối chiếu trên stack thử (preview + apply đều 200, 104 tờ được đóng dấu, 0 thay đổi nội dung vì dữ liệu đã đúng rule-v2); đo license-fallback TONG dong dem thua = 0 đạt ngưỡng bắt buộc; mở bead cng-ot2n (date-effective scoring); tick task 3.5 ui-refresh-2026.
- Verify: lint + typecheck:frontend + typecheck:server-v4 exit 0; test:safe:all PASS 5.949 test / 0 fail / 10 skip (639 file, 362s); build:safe PASS 3/3; E1 đủ 7 phase PASS; E2 ACCEPT_RESULT ok:true pass:22 fail:0.
- Risk: thấp — backfill là thao tác một lần trên stack thử, đã xem trước bằng preview; production cần chạy migration 018 rồi backfill một lần theo thứ tự go-live trong spec.
- Decision: không đổi gì thêm; ngưỡng chiều cao 1100px đã chốt ở E2.
- Next: triển khai production theo thứ tự go-live (migration 018 → deploy → backfill một lần bằng "Đối chiếu lại kỳ này"); spec ecus-operator-attribution (cng-ubvz) là epic lớn tiếp theo khi Lan muốn.

## 2026-12-04 — Spec kpi-reconcile-and-rules: task E2 xong

- Done: nghiệm thu trình duyệt xanh toàn bộ trên stack thử (22/22 PASS); sửa 3 lỗi thật — bộ lọc "Cần đối chiếu lại" ghi lên URL nên reload không mất lọc (lỗi C1), thẻ cảnh báo cập nhật ngay sau khi áp dụng đối chiếu trong cùng phiên (trước đây phải tự F5), padding kép màn Quy tắc KPI (1102→1054px). Mỗi lỗi có test hồi quy trước khi sửa.
- Verify: ACCEPT_RESULT ok:true pass:22 fail:0; measure-shell --tabs import,rules 32 PASS 0 FAIL; pre-commit hook (lint+typecheck+test) xanh ở commit 55e3412.
- Risk: thấp — cả 3 sửa đều nhỏ, có test khóa; chẩn đoán 401 trong các run giữa chừng hóa ra là script nghiệm thu tự mở phiên đăng nhập mới làm server thu hồi phiên đang chạy (không phải lỗi sản phẩm).
- Decision: Lan quyết nâng ngưỡng chiều cao vùng soạn 1000→1100px (khung card D8d thêm ~98px so với thiết kế gốc lúc viết spec) — đã cập nhật tasks.md và script nghiệm thu.
- Next: E3 — backfill, cổng cuối, bookkeeping.

## 2026-12-02 — Spec kpi-reconcile-and-rules: task E1 xong

- Done: script nghiệm thu API .cutover/accept-kpi-reconcile-api.mjs — đủ 7 phase (setup, import, manual+reviewed, công cụ đối chiếu, quyền, số báo cáo, cleanup) chạy xanh toàn bộ trên stack thử; số dòng 3 bảng trước/sau bằng nhau tuyệt đối.
- Verify: ACCEPT_RESULT PASS mọi phase (a 5/5, b 8/8, c 9/9, d 5/5, e 5/5, f 1/1, cleanup 4/4); output đã dán vào progress.md của spec.
- Risk: thấp — script tự dọn dữ liệu thử đầu phase a và đối chiếu số dòng khi cleanup; dữ liệu thật không bị đụng (kiểm chứng 0 dòng ngoài ở ngày thử).
- Decision: đổi số tờ khai thử sang 3 tiền tố 11 số khác nhau (spec gốc trùng nhau sau chuẩn hóa) — ghi rõ trong progress.md; nghi vấn lỗi khớp nhầm nhánh khi PATCH theo khóa đã mở bead riêng, chưa sửa vì chưa tái hiện được trong test unit.
- Next: E2 — nghiệm thu trình duyệt (.cutover/accept-kpi-reconcile-ui.mjs).

## 2026-12-02 — Spec kpi-reconcile-and-rules: task D9 xong

- Done: tab "Thử tính điểm" làm lại — chọn tờ khai bằng combobox gõ-lọc, bảng tách điểm 4 dòng (cơ bản+mục hàng / giấy phép / C/O / tổng) so 2 cột "Bản đã lưu" vs "Bản đang sửa"; sửa luôn lỗi có sẵn khiến ô chọn tờ khai luôn rỗng (cache decl_rows_v1 không bao giờ được nạp trong luồng quy tắc) bằng hook useDeclRowsData; không còn datalist.
- Verify: test:safe PASS 440 file / 4.153 test / 0 fail; typecheck + lint exit 0 (22 cảnh báo baseline); probe stack thử: combobox 50 mục, bảng đủ 2 cột, 0 lỗi console; ảnh .tmp/kpi-rules/d9/.
- Risk: thấp — tính điểm dùng phương pháp hiệu số qua chính computeKPI, không copy công thức; hook mới chỉ thêm nạp cache khi rỗng.
- Decision: ô giấy phép nhập tay là text thuần (bỏ datalist theo spec); vẫn chờ Lan quyết đổi tên/ghi chú nhóm hay thêm nhóm (hỏi từ phiên D8c).
- Next: E1 — nghiệm thu API trên stack thử (.cutover/accept-kpi-reconcile-api.mjs).

## 2026-12-02 — Polish sau feedback D7: khu vuc de phan biet hon (khong phai task spec)


## D8d — 2026-12-02

- Done: ô Bậc mở được cho mọi nhóm (nút "Thêm bậc"), ô chọn kiểu tính bậc, tự về 0 + toast khi xung đột, cảnh báo tiers_ignored, tab Bộ quy tắc có khung card.
- Verify: 47/47 test liên quan, typecheck+lint exit 0, probe stack thử đạt (ảnh .tmp/kpi-rules/d8d-*.png).
- Risk: thấp — chỉ UI quy tắc + model cảnh báo; công thức tính điểm không đổi.
- Decision: Lan chọn "Tự về 0 + cảnh báo" và "Có, thêm ô chọn" (kiểu tính bậc).
- Next: E1 theo spec.

- Done: D8c tooltip giai thich cong thuc tinh diem o cac tieu de cot (Cơ bản, Mỗi mục hàng, Bậc, Điểm mặc định, Điểm theo mã GP, Mỗi tờ khai C/O) - test 41/41, probe stack thu dung, commit local
- Verify: 5 file test 31/31 xanh; typecheck + lint exit 0; grep mau tho rong; anh 1440 sang + toi ro rang; chieu cao 976 px van <= 1.000.
- Risk: rat thap — chi doi class CSS o 3 file section.
- Decision: khong boc the card cho tung khu vuc vi rulebook bat tach bang space + hairline truoc; 16px la chuan "section title" cua kpi-ui-craft.
- Next: task D8 — Lich su phien ban hien ai luu, thao tac va so thay doi (design 7.6).
## 2026-12-02 — Spec kpi-reconcile-and-rules: task D7 xong (cng-6y3v.18)

- Done: màn Quy tắc KPI gọn lại — mỗi nhóm một dòng không bày thẻ mã, hai bảng giấy phép đặt cạnh nhau có tiêu đề và nút xóa rõ tên, bỏ ô chọn mặc định trùng (nút "Đặt làm mặc định" thay thế), tab đổi tên "Bộ quy tắc"/"Thử tính điểm", vùng soạn cao 964 px ở 1440x900 (mốc trước: 1.372).
- Verify: 17 file test 134/134 xanh (đỏ đúng trước); chiều cao đo thật 964 <= 1000; ảnh 4/4 không lỗi console, không cuộn ngang; typecheck + lint exit 0; grep token sạch; test:safe PASS - === Tổng frontend: PASS | 4 lô | file 437 pass, 0 fail, 0 skip (437) | test 4108 pass, 0 fail, 9 skip (4117) | 307.4 s | RAM trống thấp nhất 10.3 GB
- Risk: thấp — có sự cố script xóa nhầm 4 hàm trong hook khi gỡ handleSetDefault, đã khôi phục từ git HEAD và test lại toàn bộ; ghi bài học vào progress.md.
- Decision: giữ thẻ mã cho ô mã loại trừ của giấy phép (thấy rõ đang loại trừ gì), ẩn thẻ trong bảng nhóm và bảng đại lý (trigger đã tóm tắt). Chi tiết ở progress.md.
- Next: task D8 — Lịch sử phiên bản hiện ai lưu, thao tác và số thay đổi (design 7.6).

## 2026-12-02 — Spec kpi-reconcile-and-rules: task D6 xong (cng-6y3v.17)

- Done: ô mã giấy phép (Điểm theo mã) và ô đại lý (Loại trừ theo đại lý) thành ô tìm kiếm — gõ là lọc ngay, không cần dấu, tìm đại lý theo tên tắt/tên đầy đủ/MST, kèm số tờ khai; vẫn nhập được giá trị mới; sửa lỗi con trỏ nhảy khỏi ô khi gõ (key dòng theo chỉ số); thêm cảnh báo khi tên đại lý không khớp đại lý nào trong hệ thống.
- Verify: 17 file test 129/129 xanh (đỏ đúng trước, kể cả 2 test focus của bước 1); typecheck + lint exit 0; grep datalist chỉ còn file Kiểm thử (D9 xóa); nghiệm thu UI trên stack thử: gõ "z" chỉ còn ZN02, gõ "g" hiện 2 đại lý demo kèm tên đầy đủ — đã chụp ảnh và dọn dữ liệu demo.
- Risk: thấp — giao diện hai control giữ nguyên props nên không đụng caller; systemAgencyKeys cùng kiểu chuẩn hóa với luật khớp đại lý.
- Decision: combobox tự lọc vì mock test không lọc; dedupe gợi ý giữ hợp đồng cũ; mã đã có dòng riêng bị loại khỏi gợi ý (excludeValues). Chi tiết ở progress.md.
- Next: task D7 — bố cục gọn (design 7.6).

## 2026-12-02 — Spec kpi-reconcile-and-rules: bổ sung R8 (D6–D9) sau khi Lan thử màn Quy tắc KPI

- Done: chỉ viết spec, chưa sửa code — requirements R8 (F10–F14), design 7.6, tasks D6 (ô mã giấy phép/đại lý tìm được, sửa lỗi mất con trỏ), D7 (bố cục gọn), D8 (lịch sử: ai lưu, thao tác, số thay đổi), D9 (tab Thử tính điểm); thứ tự chạy mới chèn D6–D9 trước E1.
- Verify: probe tạm xác nhận lỗi mất focus ở cả hai ô (đã xóa probe); đo chiều cao vùng soạn 1.372 px ở 1440x900; đọc API lịch sử (12 bản, có actor/action, không có rules.points).
- Risk: D6–D9 chưa làm nên màn Quy tắc KPI vẫn như Lan thấy; E2 đã thêm kiểm tra cho R8 nên phải xong D6–D9 trước nhóm E.
- Decision: tab Kiểm thử mặc định giữ và nâng cấp (phương án A); Lan có thể đổi sang B (giữ nguyên) hoặc C (xóa) trước khi D9 bắt đầu.
- Next: task D6 — ô mã giấy phép và đại lý tìm được, con trỏ không nhảy (design 7.6).

## 2026-12-02 — Spec kpi-reconcile-and-rules: task D5 xong (cng-6y3v.16)

- Done: bốn cảnh báo cấu hình (mã trùng nhóm, mã chưa có nhóm, mã giấy phép vừa loại trừ vừa có điểm, đại lý chưa có mã) hiện trên thanh lưu; nút "So với bản trước" trong Lịch sử phiên bản mở hộp thoại khác biệt giữa hai bản (bản cũ nhất không có nút); xóa hẳn 3 panel cũ (Cấu hình thẻ / Mô phỏng / Áp dụng) và test của chúng — mọi chức năng đã có chỗ mới.
- Verify: rulesHistoryPanel 4/4 + rulesEditor 3/3 (đỏ đúng trước); test:safe PASS 435 file / 4.087 test / 0 fail; build:safe PASS 3 bước; typecheck + lint exit 0; grep token trên toàn màn quy tắc rỗng; 2 data-testid cũ vẫn còn; ảnh after 4/4 không lỗi console.
- Risk: thấp — code xóa đều đã có test thay thế theo bảng mapping trong progress.md; hook useRulesEditorWorkflow còn hàm mô phỏng không còn UI (test hook vẫn dùng).
- Decision: cảnh báo đại lý sinh từ bản nháp trên giao diện vì chuẩn hóa bỏ mục đại lý trống khi nạp — đúng cách người dùng gặp cảnh báo thật; mapping test cũ → mới ghi trong progress.md. Chi tiết ở progress.md.
- Next: nhóm E — E1 API acceptance trên stack thử (tasks.md).

## 2026-12-02 — Spec kpi-reconcile-and-rules: task D4 xong (cng-6y3v.15)

- Done: thanh lưu cố định (số thay đổi, Xem thay đổi, Hoàn tác, Lưu, menu ⋯ xuất/nhập/xóa); hộp thoại tác động trước khi lưu bộ đang áp dụng (theo nhân viên/tổ + xem trước đối chiếu của máy chủ); thông báo lưu nói đúng số tờ máy chủ đã đối chiếu; bỏ hẳn "Tính lại khi lưu"; hỏi "Bỏ N thay đổi chưa lưu?" khi đổi bộ, chặn tải lại trang.
- Verify: 13 file test 105/105 xanh (file mới đỏ đúng trước); grep recalcFrom/applyNow trong src+tests rỗng; typecheck exit 0; lint exit 0 (0 lỗi); test:safe PASS - 4 lo, file 437 pass 0 fail (437), test 4088 pass 0 fail 9 skip (4097), 257.5 s, EXIT=0.
- Risk: trung bình-thấp — chạm luồng lưu quy tắc; saveRules giữ hợp đồng cũ, chỉ thêm option returnResult; panel Mô phỏng và file ApplyActionsPanel còn đến D5.
- Decision: returnResult thay vì đổi kiểu trả về của saveRules; N xem trước cùng công thức với câu sau lưu; sửa luôn 4 lớp màu không có token của D2/D3. Chi tiết ở progress.md.
- Next: task D5 — cảnh báo cấu hình, so sánh lịch sử, xóa các panel cũ (design 7.5, MEDIUM).

## 2026-12-02 — Spec kpi-reconcile-and-rules: task D3 xong (cng-6y3v.14)

- Done: khu vực Giấy phép và Thưởng C/O luôn sửa được trực tiếp (không nút bút chì), gồm dòng đếm tờ khai đang có mã bị loại trừ kèm link sang màn Tờ khai; RulesEditor thôi dùng ConfigTabsPanel (chờ D5 xóa).
- Verify: 8 file test 32/32 xanh (đỏ đúng trước cài đặt); typecheck:frontend exit 0; lint exit 0 (0 lỗi, 22 cảnh báo có sẵn); grep màu thô/backdrop-blur trên 5 file của task rỗng.
- Risk: thấp — ConfigTabsPanel còn file và test cũ vẫn xanh nhưng không được render; dòng đếm hiện cho mọi bộ đang mở (đếm theo dữ liệu, không theo bộ quy tắc).
- Decision: giữ nguyên ConfigTabsPanel đến D5; đếm theo licenseExcludedCodes của dữ liệu đúng bảng test task; token refresh 3 control theo yêu cầu. Chi tiết ở progress.md.
- Next: task D4 — thanh lưu, hộp thoại thay đổi/tác động và thông báo lưu thật (design 7.4, HIGH).

## 2026-12-02 — Spec kpi-reconcile-and-rules: task D2 xong (cng-6y3v.13)

- Done: bố cục mới màn Quy tắc KPI — danh sách bộ quy tắc bên trái (màn hẹp thành ô chọn), thông tin chung gọn (tên, ghi chú, ngày áp dụng dạng chọn ngày, dòng phiên bản), bảng nhóm loại hình sửa trực tiếp với bảng chọn mã và hộp bậc; toàn bộ chữ mới trong rulesEditorCopy.js.
- Verify: 6 file test 24/24 xanh (đỏ đúng trước khi cài đặt); typecheck:frontend exit 0; lint exit 0 (0 lỗi, 22 cảnh báo có sẵn); grep màu thô/backdrop-blur trên 4 file của task trả rỗng.
- Risk: thấp — phần Giấy phép/Thưởng C/O/Áp dụng vẫn là panel cũ tạm thời (D3, D4 thay); tab nhóm của ConfigTabsPanel bị ẩn bằng prop mới, test cũ không đổi vì mặc định false.
- Decision: CodeMultiSelect nhúng trực tiếp trong ô (không popover lồng popover); huy hiệu Chưa lưu chỉ cho bộ đang mở; "Đang áp dụng" thay "Mặc định" theo R6.1. Chi tiết ở progress.md.
- Next: task D3 — mục Giấy phép và Thưởng C/O (design 7.2, MEDIUM).

## 2026-12-02 — Spec kpi-reconcile-and-rules: task D1 xong (cng-6y3v.12)

- Done: ba model thuần của màn Quy tắc KPI (ruleDiff/ruleImpact/ruleWarnings theo design 7.3) + ảnh "before" của màn hình ở 1440/390 px sáng/tối trong .tmp/kpi-rules/before/ và checklist 7.1 "before" đã tick trong progress.md.
- Verify: 3 file test 31/31 xanh (lúc đầu đỏ đúng "no tests" vì module chưa tồn tại); pnpm lint exit 0 (0 lỗi, 22 cảnh báo fast-refresh có sẵn); probe chụp đủ 4 ảnh, consoleErr=0, không cuộn ngang.
- Risk: rất thấp — code mới hoàn toàn, chưa ai gọi; shape byTeam và cách hiển thị nhóm thêm/xóa do mình ghim (design không nói), đã ghi trong progress.md.
- Decision: byTeam dùng khóa team với cùng trường như byStaff; nhóm thêm/xóa hiện chuỗi rỗng phía thiếu; mã lặp trong cùng một nhóm không cảnh báo code_in_two_groups. Chi tiết ở progress.md của spec.
- Next: task D2 — layout màn Quy tắc KPI: danh sách bộ quy tắc, thông tin chung, bảng nhóm (design 7.2, MEDIUM).

## 2026-12-02 — Spec 1 kpi-reconcile-and-rules: task C1 xong (cng-6y3v.9)

- Done: danh sách tờ khai có cột trạng thái đối chiếu (badge 5 trạng thái), chip lọc "Cần đối chiếu lại" với state khởi tạo từ URL needsReconcile=1, và thẻ tóm tắt đếm số tờ stale (ẩn khi không có, bấm để lọc); server search hiểu needsReconcile và gắn licenseReconcileState lên từng dòng kết quả; loadSavedRows không preserveFilters thì reset filter này cùng các filter khác.
- Verify: sessionController 6/6, savedSession 7/7, overview.reconcile 3/3, listTab 14/14, reconcileState+Badge 16/16, declSearch+server 10/10; regression batch 120 file/1531 test (3 fail exact-match contract mới đã cập nhật → xanh); typecheck:frontend exit 0; pnpm lint exit 0 (0 error).
- Risk: thấp — cột reconcile hiện mặc định mọi vai trò (đúng test row 8); filter preset chưa lưu needsReconcile nhưng preset vẫn hoạt động như cũ; chưa có công cụ "Đối chiếu lại kỳ này" (task C2).
- Decision: test wiring viết sau cài đặt trong cùng lượt (khác thứ tự red-first), bù bằng regression batch rộng 120 file; cột append sau licenses trong IMPORT_COLUMN_IDS không xếp lại vì cấu hình người dùng tham chiếu id; activeRule đi từ controller qua sync bundle (spread, không sửa bundle) xuống overview/resultRows. Chi tiết ở progress.md của spec.
- Next: task C2 — công cụ "Đối chiếu lại kỳ này" trên browser + gỡ reconcile cũ (xem tasks.md).
## 2026-12-02 — Spec 1 kpi-reconcile-and-rules: task B5 xong (cng-6y3v.8)

- Done: sửa tay giấy phép (số lượng hoặc mã) thì tờ khai được đóng dấu license_rule_stamp = 'manual' + license_reconciled_at trong cùng transaction của patch — đối chiếu tự động sau này không ghi đè chỉnh tay; đường batch của shared-sync tự được lo trọn vì không có patchDeclarationsBatch riêng nên rơi về patchDeclaration từng dòng.
- Verify: test store 9/9 (2 test dấu manual đỏ đúng trước khi cài đặt); route test + sharedSyncDeclarationPatch test 19/19; typecheck + lint:server-v4 exit 0.
- Risk: thấp — thêm đúng 1 lệnh UPDATE có điều kiện trong transaction hiện có; SQLite store không động vào (fallback, không có 2 cột mới) — nếu cần ở chế độ SQLite thì mở bead riêng.
- Decision: điều kiện ghi dấu mở rộng có chủ đích so với câu chữ design 5.4: shouldSyncLicenseCodes HOẶC requestedFields có 'licenses', vì patch sửa tay số giấy phép đánh dấu field 'licenses' không nằm trong shouldSyncLicenseCodes — đúng test của task và ý nghĩa R3.4; chọn lệnh UPDATE thứ hai thay vì extend UPDATE_DECLARATION_SQL. Chi tiết ở progress.md của spec.
- Next: task C1 — cột trạng thái đối chiếu, lọc và thẻ tóm tắt trên danh sách tờ khai (design 6.1, MEDIUM, chạm cả server lẫn browser).

## 2026-12-02 — Spec 1 kpi-reconcile-and-rules: task B4 xong (cng-6y3v.7)

- Done: lưu/kích hoạt/khôi phục bộ quy tắc đang áp dụng tự động đối chiếu giấy phép sau khi giao dịch commit (kết quả trong response qua trường licenseReconcile, null khi không gọi; lỗi đối chiếu không bao giờ làm hỏng việc lưu); thêm route chỉ-đọc POST /api/v4/kpi-rules/sets/:ruleId/reconcile-preview xem trước đối chiếu theo bản nháp (dấu 'draft', phạm vi từ applyFrom của nháp, quyền như sửa quy tắc, SQLite trả 501).
- Verify: test hai file 32/32 (6 test service + 2 test route đều đỏ trước rồi xanh); typecheck + lint:server-v4 exit 0; test:safe:server PASS 153 file / 1.486 test / 0 fail.
- Risk: thấp — createSet/deleteSet không đối chiếu đúng design; response các đường ghi quy tắc có thêm trường licenseReconcile; chưa có nút UI (việc của nhóm C/D).
- Decision: mọi nối dây tập trung ở build-v4-app (module kpi-rules không import code declarations); preview nháp dùng service tạm với loader tĩnh nên không phải sửa licenseReconcileService.ts; schema nháp lỏng (passthrough) — chi tiết ở progress.md của spec.
- Next: task B5 — các nút đối chiếu thủ công còn lại trên server (xem tasks.md).

## 2026-12-02 — Spec 1 kpi-reconcile-and-rules: task B3 xong (cng-6y3v.6)

- Done: nhập Excel và đồng bộ ECUS tự đối chiếu giấy phép — dòng mới trong preview đã có licenseCodes/licenseExcludedCodes/license_count đúng theo bộ quy tắc active (lỗi nạp quy tắc bị nuốt, import vẫn chạy); sau commit, các tờ thêm/cập nhật được LicenseReconcileService.reconcileKeys đối chiếu server-side với mode import, kết quả trả trong response qua trường licenseReconcile (null khi chưa nối); lỗi đối chiếu không bao giờ làm hỏng commit (helper bat lỗi, trả summary failed).
- Verify: test hai file chính 51/51 và hai file route 25/25; typecheck + lint:server-v4 + build:server-v4 exit 0; test:safe:server PASS 153 file / 1.478 test / 0 fail; nghiệm thu stack thử: commit 999000000011 mã ZZT1,ZZT2 → license_count 1, ZZT1 is_excluded true, ZZT2 false, stamp rule-v2@2026-12-01T03:41:44.164Z; đã xóa tờ thử + khôi phục quy tắc, số dòng 375 = 375.
- Risk: thấp — không đổi mergeDeclarationRows, không đối chiếu dòng cũ trong plan; response commit có thêm trường licenseReconcile (3 test exact-match cũ đã cập nhật theo hợp đồng mới của task).
- Decision: tham số constructor mới xếp (licenseRules, licenseReconcile) cuối cùng; legacyCompatRoutes.ts và build-v4-app.ts không cần sửa vì B2 đã truyền đủ qua buildDeclarationsRouter. Chi tiết ở progress.md của spec.
- Next: task B4 — lưu bộ quy tắc active thì tự đối chiếu (design 5.3).

## 2026-12-02 — Spec 1 kpi-reconcile-and-rules: task B2 xong (cng-6y3v.5)

- Done: máy chủ có đường đối chiếu giấy phép theo yêu cầu — store PostgreSQL (đọc ứng viên theo trang 500, ghi một lô trong một transaction, ghi sự kiện license_reconcile), service (preview / apply / reconcileKeys / reconcileForRuleChange / markManual) và hai route POST /api/v4/declarations/reconcile/preview, /reconcile; nối qua declarationsRoutes.ts, build-v4-app.ts, runtimePersistence.ts. Chưa có gì tự chạy (B3, B4 mới nối vào nhập liệu và lưu quy tắc) và chưa có giao diện (nhóm C).
- Verify: 3 file test mới 52/52; typecheck:server-v4 và lint:server-v4 exit 0; test:safe:server PASS 153 file / 1469 test / 0 fail; stack thử: preview {} trả 200, tổng các con số 375 = 375 tờ khai chưa xóa; chạy SQL ghi thật trên 2 tờ thử rồi dọn, số dòng trước = sau.
- Risk: thấp — hai route mới chỉ chạy khi người có quyền gọi; route và dữ liệu cũ không đổi. Chế độ SQLite trả 501.
- Decision: (1) sửa thêm runtimePersistence.ts ngoài danh sách file của task vì build-v4-app không có pool; (2) UPDATE tờ khai chạy trước và trả id, cờ loại trừ + sự kiện chỉ ghi cho id trả về để tờ vừa được rà soát không bị đổi nửa chừng; (3) mã giấy phép được chuẩn hóa viết hoa khi đọc và khi ghi để kết quả hội tụ; (4) /reconcile bắt buộc expectedWillChange, kiểm tra ngày có thật trên lịch. Chi tiết ở progress.md của spec.
- Next: task B3 (MEDIUM) — nhập Excel và đồng bộ ECUS tự đối chiếu (design 5.1, 5.2).

## 2026-12-03 — Spec 1 kpi-reconcile-and-rules: task B1 xong (cng-6y3v.4)

- Done: module phân lớp thuần licenseReconcilePlan.ts — classifyLicenseReconcile phân mỗi tờ khai ứng viên vào đúng 1 lớp (willChange / willStamp / skippedNoSource / skippedReviewed / skippedManual / skippedBeforeApplyFrom / alreadyCurrent) theo bảng 6 luật design 4.1; test 15 ca xanh (đủ 13 dòng bảng 4.1 + tổng các lớp = số ứng viên trong danh sách hỗn hợp 20 tờ + willChange giữ thứ tự đầu vào).
- Verify: vitest 15/15 (đỏ đúng trước khi implement); typecheck:server-v4 exit 0; lint:server-v4 exit 0. Không sửa file có sẵn nên không cần test:safe:all.
- Risk: không có — module mới hoàn toàn, chưa có ai gọi (B2 mới nối vào store/service/routes).
- Decision: không có quyết định mới; so mã loại trừ "như tập hợp" theo đúng chữ design (không chuẩn hóa lại mã đã lưu vì cả hai phía đều ra từ cùng đường chuẩn hóa).
- Next: task B2 (HIGH) — postgresLicenseReconcileStore + licenseReconcileService + licenseReconcileRoutes theo design 4.2/4.3/4.4; nên mở phiên mới vì đây là task nặng nhất nhóm B.

## 2026-12-03 — Spec 1 kpi-reconcile-and-rules: task A3 xong (cng-6y3v.3)

- Done: migration 018 thêm cột license_reconciled_at + license_rule_stamp (kèm index partial) vào bảng declarations; reader postgresDeclarationAsyncReader đọc 2 cột và map ra licenseRuleStamp / licenseReconciledAt / licenseReconciled (true khi stamp khác rỗng); test migration (45/45) và test reader (7/7) đều xanh; migration chạy 2 lần trên stack thử không lỗi (lần 2 appliedCount 0); API trả dòng có key licenseRuleStamp. Chuỗi đọc toàn spread nên không phải sửa thêm file nào khác.
- Verify: vitest migrationFiles+migrationEngine 45/45; reader 7/7; typecheck:server-v4 exit 0; lint:server-v4 exit 0; probe information_schema thấy đủ 2 cột + index; GET imports/search status 200, hasOwnProperty licenseRuleStamp = true. Chi tiết trong progress.md của spec.
- Risk: chưa có dòng nào mang dấu thật (B2 mới ghi dấu) nên giá trị API hiện toàn ""/false — đúng kỳ vọng; migration 018 PHẢI chạy ở từng môi trường thật trước khi triển khai bản mới.
- Decision: không có quyết định mới. Sự cố trong phiên: tasks.md bị hỏng định dạng do lệnh PowerShell Set-Content -NoNewline, đã khôi phục byte-perfect từ git show HEAD — bài học ghi vào progress.md.
- Next: task B1 — licenseReconcilePlan.ts + classifyLicenseReconcile theo design 4.1 (difficulty LOW). Sau đó B2 (HIGH) mới ghi dấu đối chiếu xuống DB.

## 2026-12-02 — Spec 1 kpi-reconcile-and-rules: task A1 + A2 xong (cng-6y3v.1, cng-6y3v.2)

- Done: A1 (commit c468631) module luật đối chiếu thuần túy packages/domain/src/licenseReconcile.js (+.d.ts, export, 25 test). A2 (commit 257b33f) dòng đã đóng dấu licenseReconciled === true được tin trong cả 3 đường KPI: computeLicenseSnapshot bỏ qua loại trừ theo quy tắc hiện tại cho dòng đóng dấu (loại trừ lưu sẵn vẫn áp dụng); resolveLicenseSource ở cả reportingKpiComputation.js và src/lib/rules.js không fallback về số thô cho dòng đóng dấu đã mất hết mã; vòng tính điểm bỏ qua loại trừ hiện tại với dòng đóng dấu. Sửa kèm lỗi thật phát hiện nhờ test đỏ: extractCodesFromStructuredRow biến boolean licenseReconciled thành mã giả "TRUE" — giờ chỉ chuỗi mới được tách thành mã. tests/licenseStampedRows.test.js 23 test.
- Verify: 84/84 test ở 5 file kiểm chứng; test:safe frontend PASS 423 file / 3.982 test; test:safe:server PASS 149 file / 1.400 test; đo thật measure-license-fallback trên stack thử: TONG dong dem thua: 0; lint 0 errors (22 warnings như nền); typecheck hai phía đã qua ở A1. Chi tiết trong progress.md của spec.
- Risk: dòng 6 bảng 3.4 (CC03 bị loại trừ từ cũ) xanh ngay trước khi implement vì logic hiện tại đã tôn trọng licenseExcludedCodes lưu sẵn — dự đoán của spec "dòng 6 phải đỏ" không chính xác ở điểm này, đã ghi nhận trong progress.md.
- Decision: không có quyết định mới; migration 018 (task A3) phải chạy ở từng môi trường thật trước khi triển khai.
- Next: task A3 — migration 018 + đọc dấu đối chiếu (cột license_reconciled và license_rule_stamp). Phiên sau nên bắt đầu context mới, đọc tasks.md theo thứ tự quy định rồi làm A3.

## 2026-12-01 (khuya) — Sửa lỗi báo cáo đếm thừa số giấy phép (cng-i2du) + đính chính

- Done: computeLicenseSnapshot (packages/domain/src/licenseSummary.js) — tờ khai có mã giấy phép gốc thì số giấy phép = số mã còn lại sau loại trừ (0 khi mọi mã bị loại trừ), không lấy lại con số gốc đã lưu. Sửa 1 dòng, test hồi quy tests/licenseSnapshotAllExcluded.test.js (6 test, có ca chạy qua buildReportData thật). Spec 1 cập nhật: F3 đã sửa, O1 đóng, task A2 chỉ còn phần "tờ đã có dấu đối chiếu".
- Verify: 2 test đỏ trước khi sửa, 6/6 xanh sau; 54/54 ở 6 file liên quan; test:safe:all PASS; đo thật .cutover/measure-license-fallback.mjs: 375 tờ, 104 tờ có mã, 0 dòng đếm thừa.
- Risk: không đo được quy mô trước/sau trên DB thử vì 94 tờ bị ảnh hưởng đã được đối chiếu lúc nghiệm thu cng-elb1; trên dữ liệu thật, cột "Giấy phép" của báo cáo các tháng cũ sẽ giảm ở những tờ chưa đối chiếu có mọi mã bị loại trừ.
- Decision: ĐÍNH CHÍNH — điểm KPI của các tờ này vốn đã đúng; chỉ SỐ GIẤY PHÉP hiển thị trong báo cáo bị đếm thừa (nhận định "tính thừa điểm" trước đó của mình là sai, do tự dựng dòng thử thay vì chạy hàm báo cáo thật).
- Next: commit; Lan chuyển model thấp hơn thực thi spec 1 từ task A1.

## 2026-12-01 (tối) — Bước 0 sửa lỗi lưu hàng loạt (cng-elb1) + viết 2 spec (cng-6y3v, cng-ubvz)

- Done: (1) cng-elb1: saveDeclRowDiffs chỉ gửi key+updates (bỏ cả dòng), chia lô <= 60 KB và <= 200 tờ, cache chỉ nhận tờ máy chủ xác nhận, bỏ qua khóa máy chủ không nhận (skippedKeys), lưu dở dang báo "Đã lưu X/Y" và ghi baseline cho tờ đã lưu; patchDeclRows báo câu tiếng Việt của máy chủ kèm status/code; bodyParseErrorHandler ghi đúng giới hạn 100 KB cho đường ghi thường (8 MB chỉ cho đường nhập file). (2) Spec .kiro/specs/kpi-reconcile-and-rules/ (19 task A1-E3) và .kiro/specs/ecus-operator-attribution/ (15 task A1-E3), mỗi spec có requirements, design, tasks, progress; task 3.5 ui-refresh-2026 trỏ sang spec 1.
- Verify: test:safe:all PASS 614 file, 5.620 test, 0 fail; lint 0 errors; typecheck 2 phía exit 0; lint:server-v4 exit 0; build:safe PASS 3/3; nghiệm thu trình duyệt thật .cutover/probe-reconcile-save.mjs: PATCH 200, 12.965 byte (trước 104.643 byte, 413), 94 tờ, tải lại trang đối chiếu lần 2 báo đã đầy đủ; gói 200 KB cố ý trả 413 với câu "vượt giới hạn 100 KB"; câu lệnh ECUS của spec 2 đã chạy thật (chỉ đọc): 7 ngày, 852 dòng, 11,6 giây, đúng 2 tờ mẫu.
- Risk: chưa commit (Lan chưa yêu cầu); 94 tờ khai ở DB thử đã mang kết quả đối chiếu ghi qua công cụ cũ (không có dấu đối chiếu, task E3 spec 1 xử lý); lỗi F3 (tính thừa điểm giấy phép khi mọi mã bị loại trừ) CHƯA sửa, nằm ở task A2 spec 1; client vẫn ghi decl_history_v1/audit_logs_v1 trả 404 (cng-3tx, 94 request mỗi lần lưu hàng loạt).
- Decision: Lan chốt L1-L5 (spec 1) và L1-L8 (spec 2); còn mở O1 spec 1 (báo cáo tháng cũ giảm điểm ở tờ bị tính thừa, mặc định chấp nhận); khuyến nghị IT tạo tài khoản ECUS chỉ đọc thay cho sa.
- Next: Lan duyệt 2 spec và cho phép commit; thực thi spec 1 từ task A1 (model rẻ làm được), xong mới làm spec 2.

## Khảo sát 2026-12-01 — ECUS thật: nguồn "người làm thực tế" (đã dùng cho spec ecus-operator-attribution cng-ubvz và kpi-reconcile-and-rules cng-6y3v)

- Nguồn 1 SYSUSER_EDITLOG (16,7 triệu dòng; index ChungTuID+FormName+LanSua): nhật ký sửa từng trường. Cột: ChungTuID (= DTOKHAIMD._DToKhaiMDID), FormName (frmVNACCS_IDA / frmVNACCS_EDA), FieldNameDes, Value1 (cũ), Value2 (mới), ThoiGian, UserName, PCName, LanSua. Đây là màn "lịch sử sửa" Lan chụp.
- Nguồn 2 DLogInfo (3,7 triệu dòng; index ToKhaiID+Loai+LogDate): nhật ký truyền. Cột: ToKhaiID, MsgType (IDA/EDA khai tạm, IDC/EDC khai chính thức, IDB/EDB lấy thông tin, "Thông tin phản hồi"), MsgDes, LogDate, UserName, PCName. Lọc Loai = 'TK'.
- UserName luôn là "Root" (1 dòng "root") => vô dụng; chỉ PCName phân biệt được người. Chuẩn hóa UPPER + TRIM.
- Tờ mẫu 108875275500 (md_id 420853, MST 2300944637, E13): EDITLOG lần sửa 1, 31 trường, 15:23:57, MRHOC; DLogInfo IDA 15:24, IDC 17:12, thông quan 17:13, đều MRHOC. Khớp ảnh Lan gửi.
- 90 ngày: 8.174 tờ; 7.878 có log IDC/EDC (96%); 6.150 có log sửa (75%); 32 tờ không có gì. 106 tên máy khác nhau; 17 máy mang tên người làm ~85% số tờ.
- 30 ngày: 2.690 tờ; 83 chưa có IDC/EDC (đa số mới ở bước IDA); 8 tờ IDC từ 2 máy; khoảng 225 tờ (8%) máy khai tạm khác máy khai chính thức; 2.084 tờ có log sửa, 87 tờ sửa từ nhiều máy, tối đa 20 lần sửa.
- Máy ngoài: 365 tờ/30 ngày (14%) có máy IDC không phải máy mang tên người, chỉ 4 tờ trong đó có log sửa nội bộ => DLogInfo đi theo file XML nhập từ máy khách; dấu hiệu "XML từ máy ngoài" = không có SYSUSER_EDITLOG + PCName lạ. Máy nội bộ: 2.020/2.242 tờ có log sửa.
- Theo MST (30 ngày, MST >= 3 tờ): 118 MST; 77 chỉ 1 máy; 23 nhiều máy nhưng 1 máy >= 80%; 18 MST chia đều nhiều máy; 195/2.512 tờ không do máy chính của MST khai.
- MST 2300944637 (180 ngày): 892 tờ; MRHOC 864; MAY001 8 tờ trong 2 ngày 23-24/07 (kiểu làm hộ); 15 tờ chưa có máy IDC; 5 tờ máy khác.
- Ràng buộc kỹ thuật: truy vấn tương quan 90 ngày trên ECUS thật bị quá 60 giây; đồng bộ phải lấy log theo lô ToKhaiID của đúng các tờ trong cửa sổ đồng bộ (dùng 2 index trên), không quét theo ngày trên SYSUSER_EDITLOG; luôn NOLOCK, chỉ SELECT.
- Lỗi đã tái hiện trên stack thử (probe .cutover/probe-reconcile-save.mjs): Lưu chỉnh sửa sau đối chiếu => PATCH /api/v4/shared-sync/declarations 413 (body 105 KB > giới hạn 100 KB mặc định của express.json; câu báo "8 MB" sai); Đối chiếu KPI tự động chạy trong trình duyệt, chỉ xử lý 104/375 tờ; 51/51 tờ có mã giấy phép chưa có mã loại trừ nào được lưu.
- Bằng chứng "máy truyền" (bổ sung 2026-12-01): 3 nguồn. (1) DLogInfo MsgType IDA/EDA/IDC/EDC + PCName (có index theo ToKhaiID, dùng làm nguồn chính). (2) DMsg_Out_REP (1,35 triệu dòng): bản tin gửi thật, SendOrRecv='S', MsgOutCode IDA/IDC/EDA/EDC, Terminal_ID, PCName; KHÔNG có index theo ChungTuID nên không dùng trong đồng bộ. (3) DLogKhaiBao: chỉ IDC/EDC, có User_Code + Terminal_ID, không có PCName. Tờ mẫu: gửi IDA 15:24:01 và IDC 17:12:51 đều từ MRHOC, terminal I3385K.
- Terminal_ID / User_Code là tài khoản VNACCS của doanh nghiệp khai, không phải của nhân viên: một máy dùng tới 25 terminal => không dùng để nhận người; chỉ PCName dùng được.
- Đối chứng 2 nguồn trên 5.121 tờ gần nhất: DMsg_Out_REP và DLogInfo khớp máy IDC/EDC 5.098 tờ (99,6%); 21 tờ DLogInfo thiếu; 2 tờ lệch. 0 bản tin gửi thiếu tên máy.
- Người nhập nháp (máy sửa nhiều trường nhất trong SYSUSER_EDITLOG) so với người truyền chính thức (máy IDC/EDC), 14 ngày: 995 tờ có cả hai; 960 trùng (96,5%); 35 khác (3,5%).
- Tờ nhập từ XML (bổ sung 2026-12-01, tờ mẫu 108863684750, md_id 420419, MST 2300646077, A12): DTOKHAIMD.IsImportXML = 1 (tờ khai trực tiếp là NULL); SYSUSER_EDITLOG 0 dòng; DLogKhaiBao 0 dòng; DLogInfo 10 dòng đều máy PG3-PC, giờ 00:00:00 (XML chỉ mang ngày), ID liên tiếp 3720117-3720126 (ghi một lượt lúc nhập, khoảng 16:17-16:18 ngày 27/11 theo các dòng lân cận); DMsg_Out_REP 6 bản tin máy PG3-PC, terminal G6137C, giờ 00:00:00.
- ECUS KHÔNG ghi máy nội bộ nào đã nhập file XML: SYSACTIONLOG không có mã hành động nhập XML (36 mã, chỉ có SUA_TK_*, KB_TK, COPY_TK, XOA_TK_*, THEM_TK_*...), không dòng nào nhắc tới tờ 420419; DTOKHAIMD không có cột máy/người nhập dùng được (USER_DK luôn Root).
- 30 ngày: 473/2.690 tờ có IsImportXML = 1 (17,6%; con số 365 tờ ước theo tên máy trước đó là thấp hơn thực tế); 464 tờ không có log sửa; chỉ 19 tờ (4%) có log ghi tại chỗ sau khi nhập (giờ khác 00:00:00), trong đó MRHOA tự truyền IDA+IDC 8 tờ (nhập nháp XML rồi truyền nội bộ), MRLINH nhận phản hồi 6 tờ.
- Phân biệt log đi theo XML với log ghi tại chỗ: CAST(LogDate AS time) = 00:00:00 là log theo XML.
- MST 2300646077 (180 ngày): 11 tờ, tất cả IsImportXML = 1, 10 tờ máy PG3-PC; PG3-PC chỉ khai cho đúng MST này => máy của khách. Gợi ý tự động: máy lạ chỉ phục vụ 1 MST và mọi tờ đều IsImportXML thì đề xuất phân loại "máy ngoài".
- Next: Lan đã chốt (máy khai chính thức IDC/EDC; XML máy ngoài tính cho người được gán); 2 spec đã viết.

## 2026-12-02 — 3 slice: sửa 3 test đỏ Quy tắc KPI + ngày Excel + link "chưa có nhân viên" (cng-flxh, cng-7ft6.7, cng-bud4, cng-bsed)

- Done: (1) refreshSharedKeys/loadSharedBootstrap trong storageClient không còn xóa cache cục bộ khi server trả raw null cho khóa chưa có dữ liệu — gốc chung của cả 3 test đỏ BC-B7/BC-B8/PR-H7, là lỗi production thật (mất quy tắc KPI đang hiển thị). (2) importSheet từ chối ngày không tồn tại trên lịch (29/02/2026, 31/04...) trong joinISO, thêm suggestUsDateSwap gợi ý khi nghi kiểu Mỹ; ImportListDialog báo lỗi từng dòng tiếng Việt, không thay thế im lặng. (3) trang Tờ khai đọc noStaff=1 từ URL khi khởi tạo filterNoStaff; deep-link thắng preset tự áp cho riêng lọc này; strip MST trỏ ?tab=import&importTab=list&noStaff=1, xóa TODO. (4) FIX TIEP sau khi Lan bao loi thuc te: loadSavedRows (useDataImporterSavedSession) reset moi filter ve mac dinh va ImportListTab tu goi load luc mount/refreshToken — them tuy chon preserveFilters: giu filter khi mode saved (deep-link, preset song), van reset khi quay lai tu preview import.
- Verify: test KPI rules 26/26 + lien quan 100/100; excel 6 file 366/366; noStaff+savedSession+listTab 6 file 41/41; lint 0 errors; typecheck frontend exit 0; build:safe PASS; NGHIEM THU TRINH DUyet THAT .cutover/probe-nostaff-link.mjs: chip 'Chua gan nhan vien' active=true ca 2 duong (click tu strip, mo URL truc tiep).
- Risk: auto-load va refreshToken trong ImportListTab gio giu filter — nguoi dung bam "lam moi" khong mat filter dang chon (thay doi UX co chu dich, cai thien).
- Decision: deep-link noStaff=1 thắng preset tự áp CHỈ cho riêng filterNoStaff (các lọc khác của preset vẫn áp); preset do người dùng chủ động chọn vẫn thắng deep-link như cũ; preserveFilters=false khi quay lai tu preview import (reset phien nhu cu).
- Next: Lan thu tren may chu that roi cho y kien; sau do chon man hinh ui-refresh tiep theo theo tu van (Quy tac KPI truoc).

## 2026-12-02 — cng-wa0z: Áp dụng lại cho tờ khai — ô ghi đè tờ đã sửa tay (Lan chọn phương án 1)

- Done: thêm `includeManual` (mặc định false) cho preview/apply reapply ở server (schema, service, store, classifyReapply) và ô chọn "Ghi đè cả N tờ khai đã sửa tay" trong ReapplyDialog; plan có `manualOverridden`, sample có `editedByHand`, event `mst_reapply` ghi `overrodeManual`; câu "đã khớp" chỉ hiện khi thật sự khớp, còn lại "Chưa có tờ khai nào được đổi."; tờ đã duyệt vẫn không bao giờ đổi.
- Verify: vitest 3 file server (57 pass) + 5 file frontend (105 pass); lint 0 errors; typecheck 2 phía exit 0; build:safe PASS; accept-mst-periods-api a/b/c/cleanup PASS (có check mới c.reapplyPreviewIncludeManual); preview thật MST 2301030548: mặc định willChange 0/skippedManual 20, includeManual willChange 20.
- Risk: tờ khai từng được màn hình Gán MST cũ gán hàng loạt đều mang cờ "đã sửa tay" (ghi qua manual_patch) — không phân biệt được với sửa tay thật; người dùng phải tự tích ô ghi đè. Chưa chạy lại full suite sau thay đổi này.
- Decision: Lan tự bấm áp dụng trên dữ liệu thử; có nên tự mở dialog sau khi lưu giai đoạn khi chỉ có tờ sửa tay bị bỏ qua hay không — chờ Lan.
- Next: Lan thử lại MST 2301030548 tại ?tab=mst-hq; sau đó chọn việc tiếp theo từ docs/open-backlog.md.

## 2026-12-02 — E2 chốt cuối spec mst-assignment-periods xong

- Done: toàn bộ cổng E2 pass (test 5571 pass/3 lỗi hydration cũ có bead, lint 0 errors, typecheck 2 phía exit 0, build PASS 3/3, nghiệm thu API a/b/c/cleanup PASS, count DB trước = sau); rà soát UI nhóm D xong; sổ sách cập nhật; đóng cng-wqrd; tick 3.3 ui-refresh. Spec mst-assignment-periods HOÀN THÀNH.
- Verify: pnpm test:safe:all; pnpm run build:safe; node .cutover/accept-mst-periods-api.mjs --phase cleanup.
- Risk: migration phải apply thủ công từng môi trường (cng-9tac, cng-0jr.7); 3 lỗi hydration BC-B7/BC-B8/PR-H7 còn mở (cng-flxh).
- Decision: Lan chọn thời điểm quét 24 MST lạ bằng "Quét MST từ tờ khai"; việc tiếp theo lấy từ docs/open-backlog.md.
- Next: backlog mở — 3 lỗi hydration, cng-nmdd (shell focus reset), cng-ksb7 (tương phản amber), báo cáo email/Zalo.

# Handoff 2026-12-01 — E1 xong (nghiem thu trinh duyet 16/16), O1 da lam, file mau nhap, reapply theo giai doan da test DB that — tiep theo: E2

**Active slice**: mst-assignment-periods E2 (cong cuoi): pnpm test:safe:all, lint, typecheck 2 phia, build:safe, accept-mst-periods-api a/b/c/cleanup, tick task 3.3 trong ui-refresh-2026, dong cng-wqrd, UI skill review section 11 cho file nhom D, bao cao Lan. Test stack can du 3 thu: API 5001, UI 4180, forwarder 5000 (pwsh .cutover/start-forward.ps1).

## 5 dong tom tat E1 + O1 + file mau

- Done: O1 loai tru giay phep theo bat ky dai ly nao (0820216); nut Tai file mau (e1f9b4f); banner khach "Che do xem" (fix); script E1 accept-mst-periods-ui.mjs; 4 check reapply theo giai doan trong accept-mst-periods-api phase c.
- Verify: E1 16/16 PASS, API a/b/c PASS, measure-shell 18/0, typecheck + lint exit 0, build:safe PASS, count DB truoc = sau.
- Risk: chua chay test:safe:all sau cac thay doi nay (viec cua E2).
- Decision: file mau khong co dong vi du o sheet nhap. Bead cng-itgs.13 dong.
- Next: E2.

## 5 dong tom tat F5 + F6

- Done: F5 import/export Excel cot Dai ly trong Gan MST (commit 480114b); F6 rules editor goi y tu danh muc + xoa man hinh HQAgencyManager cu (commit f146d34); fix nho import danh muc (commit 3b64717).
- Verify: nghiem thu stack that 4 script deu PASS (agency-catalog-api, mst-periods-api a/b/c, mst-import-agency-f5 11/11, hq-agency-catalog-ui 11/11); typecheck + lint exit 0; build:safe PASS; count DB truoc = sau.
- Risk: check b.discoverDryRun da doi thanh data-driven (khong hardcode 24 nua); forwarder 5000 phai chay cung stack; migration 017 chay tay tren moi moi truong.
- Decision: commit fix catalog tach rieng khoi F5/F6. Bead cng-itgs.11, cng-itgs.12 dong; cng-5tqo mo cho lich su gan dai ly trong panel.
- Next: E1. Sau E2 con cac viec khac ngoai spec (bao cao Lan).

## 5 dong tom tat F3 + F4

- Done: F3 nhap/xuat Excel danh muc (commit b7c5ae7); F4 o Dai ly trong Gan MST la multi-select tren danh muc, co link them moi va nut "Go dai ly" (commit 551e861).
- Verify: main session tu chay 408/408 test 9 file, doc diff, xem anh; browser tren DB that toan PASS, count truoc = sau.
- Risk: 2 diem review da giao sua cung F5: (1) o dai ly phai khoi dau tu dai ly hien co cua MST (tranh ghi de mat dai ly), (2) import danh muc phai khop duoc muc cu chua co MST theo nhan. DB thu co binding la 0100100512 -> FCL tao 14:55 UTC — dang hoi lai nguon goc, chua dung vao.
- Decision: link them moi mo cua so moi de giu du lieu dang nhap do. Bead cng-itgs.9, cng-itgs.10 dong.
- Next: F5 + F6 (dang lam), roi E1, E2. Test stack (API 5001, UI 4180, DB kpi-cutover-db) dang chay.

## 5 dong tom tat F1 + F2

- Done: F1 may chu (migration 017 customs_agencies + seed, API /catalog, binding chi nhan dai ly trong danh muc) commit 3db7494; F2 tab "Dai ly HQ" moi (xem/them/sua/xoa, xem truoc ten tren to khai, khoa ten viet tat + chan xoa khi dang gan) commit 38bcdc9.
- Verify: main session tu chay 71/71 test server va 99/99 test frontend, doc toan bo code; acceptance API + browser tren DB that toan PASS, count truoc = sau; da xem anh chup.
- Risk: migration 017 phai chay tay (`node .cutover/run-migration.mjs`) tren moi moi truong; GET /catalog doc cong khai nhu GET / cu; ten dai ly co dau cach trong du lieu that se hien thanh mot dai ly (dung theo may chu).
- Decision: luat ghi dung chung o packages/domain; lien ket binding-danh muc bang nhan (T12). Bead cng-itgs.7, cng-itgs.8 dong; cng-ksb7 van mo.
- Next: F3, F4 (dang lam), roi F5, F6, E1, E2. Test stack (API 5001, UI 4180, DB kpi-cutover-db) dang chay.

## 5 dong tom tat spec nhom F

- Done: Lan chot L6-L11 (tab Dai ly HQ = danh muc; mot MST nhieu dai ly; nhan = ten viet tat, khong co thi ten rut gon; khoa ten viet tat va chan xoa khi dang gan; MST bat buoc voi dai ly moi; Gan MST chon tu danh muc + import Excel theo MST dai ly/ten viet tat). Spec: requirements R14, design 7A, tasks F1-F6.
- Verify: doc code that truoc khi viet (bindings chu tu do, split regex client tach khoang trang, relabel to khai khi luu binding, quy tac KPI khop ca chuoi); DB thu 1 binding "FCL".
- Risk: 6 task, 3 cai HIGH; man hinh D8 se bi thay; du lieu that chua xem — migration seed moi ten cu, khong mat du lieu.
- Decision: lien ket bang label (T12), PostgreSQL only (T15), periods truoc roi dai ly khi import (T16). Bead cng-03yw dong; cng-ksb7 (tuong phan ds-on-accent) van mo.
- Next: F1. Test stack (API 5001, UI 4180, DB kpi-cutover-db) dang chay ban build D8.

## 5 dong tom tat D8

- Done: 3 file tab Dai ly HQ dung ds-* tokens thay raw palette/dark:/blur/gradient; guard test `tests/hqAgencyManager.surface.test.js` (24 case); commit bdd7fa8; bead cng-0ane da dong.
- Verify: main session doc lap 47/47 test 5 file exit 0, doc toan bo diff (chi className), xem 12 anh before/after 3 theme x 1440/390; lint 0 error, typecheck exit 0, build:safe PASS; tuong phan nut chinh 14.4-19.1, nut Xoa 5.6-6.3.
- Risk: nut chinh doi tu gradient teal sang primary (navy) — thay doi nhin thay duoc; 1 loi console 404 co san o ca before/after.
- Decision: nut filled dung bg-primary/text-primary-foreground, khong dung ds-accent + ds-on-accent (amber + chu trang 2.15:1) — bead cng-ksb7 cho loi token; dong huong dan design muc 7 hoan lai cho cng-03yw.
- Next: E1 roi E2. Test stack (API 5001, UI 4180, DB kpi-cutover-db) dang chay ban build D8.

## 5 dong tom tat D7

- Done: xoa man hinh Gan MST cu hoan toan (MSTAssignment.tsx + 33 file + 30 test), giu 5 keeper, test rewrite theo MstPeriodsTab, commit 3062292; fix nho test importWorkspace.copy (e853511).
- Verify: verify-command 251 pass / 3 fail la BC-B7/BC-B8/PR-H7 hydration co san (bead cng-7ft6.7/cng-flxh); typecheck+lint exit 0; grep sach reference cu. Main session tu kiem chung doc lap.
- Risk: 3 test hydration do san — can slice rieng; neu de lau che mat regression that.
- Decision: useMSTAssignmentPageSize la keeper thu 5 (dependency cua PageSizeControl); statusDate.js move sang mst-periods/model; spec tasks.md da amend cho khop.
- Next: D8 roi E1/E2 la xong spec mst-assignment-periods. Bead D7: tao+dong trong phien nay.

## 5 dong tom tat reapply-A + header

- Done: reapply gioi han theo giai doan (bo chon trong dialog + auto-preview theo giai doan vua tac dong; delete/bulk-hon-hop bo qua); header theme toi sang hon mot nac (--ds-surface-muted #24394e, tuong phan cao oklch 0.23) — Lan da duyet ca hai.
- Verify: 74/74 test exit 0 doc lap; browser that 2 bang deu tach header ro, zero write; build PASS.
- Risk: khong dang ke; zebra/badge/hover theme toi sang hon nhe la tac dong phu co chu dich.
- Decision: Lan da chot A cho reapply va tang tuong phan header — khong con treo.
- Next: D7 roi D8 (D8 la tokens cho tab Dai ly HQ — nho chup before/after 3 theme nhu spec).

---

# Handoff 2026-11-30 — D6 xong: Tools menu (import Excel, export, quet MST) + header bang 3 theme — NHÓM D xong 6/7

**Active slice**: mst-assignment-periods (spec `.kiro/specs/mst-assignment-periods/`). Phien toi: **task D7** — doc ky muc D7 trong tasks.md truoc khi lam. TRUOC/ trong D7 can quyet dinh cua Lan: pham vi reapply A (gioi han theo giai doan — khuyen nghi) hay B (giu nguyen tat ca); chi tiet trong progress.md entry D6. Neu Lan chon A: UI reapply can truyen from/to vao preview+apply, server da ho tro san.

## 5 dong tom tat D6 + header

- Done D6: menu "Cong cu" 6 muc; ImportListDialog voi bao cao loi ngay tung dong (khong silent fallback); export Excel/CSV dang loc/tat ca tu cache; scan dry-run -> confirm -> discover that + replace cache; nut notice strip D2 chay cung flow; canEdit=false chi thay export. Fix them: mount-time refreshSharedKeys cho cache memory-only, tu choi MST khong hop le trong file import, xu ly loi server atomic inline.
- Done header: thead bg-ds-surface-muted theo pattern DataImporterTableHeader; verify browser that 3 theme (sang/tok/tuong phan cao) do computed style + xem screenshot bang mat — tuong phan chu 7.4-7.8. Commit b57201a.
- Verify: main session doc lap 70/70 test 4 file exit 0; regression 176/176; typecheck+lint exit 0; build:safe PASS. bd:check OK (2 warnings cu cng-0jr, cng-sr1.6).
- Risk: parser toISO legacy khong validate ngay-theo-thang — han che co san, ngoai pham vi; chua verify browser that cho D6 (unit-level du theo spec).
- Decision: Lan chon A/B pham vi reapply. Next: task D7.

---

# Handoff 2026-11-30 — D5 xong: ReapplyDialog live (preview counts/sample, expectedWillChange, reapply_stale) — NHÓM D xong 5/7

**Active slice**: mst-assignment-periods (spec `.kiro/specs/mst-assignment-periods/`). Phiên tới: **task D6** — Tools: menu "Công cụ" (import Excel danh sách MST, export, quét MST từ tờ khai) theo tasks.md mục D6 + design 6.7/R10. Đọc kỹ mục D6 trước khi làm — có test table 9 case bắt buộc.

## 5 dòng tóm tắt D5

- Done: `dialogs/ReapplyDialog.jsx` mới — counts + bảng mẫu + nút "Áp dụng lại cho {n} tờ khai" (gửi expectedWillChange) + "Để nguyên"; auto-preview sau save đổi người/ngày (chỉ mở khi willChange>0); nút panel "Áp dụng lại cho tờ khai" đã sống (luôn mở dialog, kể cả zero-change); 409 reapply_stale → auto re-preview + câu cảnh báo bắt xác nhận lại; canEdit=false không thấy action. Server endpoints đã có sẵn từ C1 — client reuse D1 api.
- Verify: main session độc lập 61/61 test (4 file) exit 0; typecheck+lint exit 0 (0 errors); build:safe PASS; browser thật trên test stack: manual+auto dialog đúng câu copy, bảng mẫu dd/mm/yyyy, zero-write, cleanup count-verified, console 0 lỗi. Screenshots đã xem bằng mắt.
- Risk: không có. Bead cng-twq4 đã đóng.
- Decision: auto-preview im lặng khi lỗi/không có gì đổi (không làm phiền sau mỗi lưu); manual action luôn mở + toast lỗi; dialog unmount khi đóng để reset stale state.
- Next: D6 Tools (xem mục D6 trong tasks.md — cần importSheet/exportDataset từ mst-assignment cũ). Beads mở ngoài slice: cng-oeqt, cng-bsed, cng-0jr, cng-sr1.6, cng-lr2, cng-wmn, cng-7ft6.8.

## Nhắc lại cho phiên sau

- Test stack: API 5001 + UI 4180 đang chạy nền — cần rebuild + restart vite preview trước khi test browser bản D5 (vite preview cache dist trong RAM).
- Không push. Không --no-verify. Sub-agent không commit. Phiên chính tự verify.
- PowerShell: single-quoted here-string `@'...'@` cho văn bản có backtick. rg/grep không có trên PATH — dùng grep tool.
- progress.md entries newest-first — entry mới chèn lên ĐẦU file.

---

# Handoff 2026-11-30 — UX fixes truoc D5 xong: dialog Them MST lien mach + canh bao MST trung + an nut ra soat — cng-nef1 da dong

**Active slice**: mst-assignment-periods (spec `.kiro/specs/mst-assignment-periods/`). Phiên tới: **task D5** — `ReapplyDialog` theo design 6.2 đoạn cuối/copy 6.4: preview sau khi save đổi người/ngày, dialog counts/sample, apply với `expectedWillChange`, xử lý `reapply_stale`. Đọc `tasks.md` mục D5 trước. **`cng-nef1` đã xử lý xong (ẩn nút theo quyết định Lan) — không còn vật cản trước D5.**

## 5 dòng tóm tắt UX fixes

- Done: (1) ô "Tên công ty" nằm ngay dưới "MST" trong dialog Thêm/Gán; (2) combobox nhân viên có link "Thêm nhân viên trong Quản lý tổ đội" (`?tab=teams`, mở tab mới) khi tìm không khớp — StaffCombobox thêm props optional, backward compatible; (3) gõ MST đã tồn tại: cảnh báo vàng inline + nút "Xem MST hiện có" chủ động, không còn tự nhảy trang, nút lưu khóa trong lúc cảnh báo; (4) ẩn 2 nút "Đánh dấu/Bỏ đánh dấu đã rà soát" theo quyết định Lan — badge passive + bảo vệ server giữ nguyên, tính năng "cần rà soát" (duplicate review) là tính năng khác, không đụng vào.
- Verify: main session chạy độc lập 37/37 test (3 file trọng tâm) exit 0; sub-agent batch 6 file 62/62; typecheck+lint exit 0; `build:safe` PASS; browser thật 18/18 PASS (thứ tự DOM đúng, dialog không tự đóng, panel mở khi bấm chủ động, link đúng href/target, console 0 lỗi); screenshots `.tmp/mst-periods/ux-fixes/` đã xem bằng mắt. Không ghi gì vào DB.
- Risk: `vitest.setup.js` mock StaffCombobox cập nhật theo props mới (hạ tầng test); `tests/e2e.login-import.test.jsx` viết lại — seed reviewed trực tiếp thay vì qua nút đã xóa, vẫn xanh.
- Decision: link mở tab mới để không mất form state; không làm dropdown gợi ý MST vì cảnh báo đã giải quyết gốc vấn đề (theo lựa chọn của Lan); reviewed feature chỉ ẩn action, giữ passive display vì dữ liệu lịch sử còn flag.
- Next: D5 ReapplyDialog. Beads mở ngoài slice: `cng-oeqt`, `cng-bsed`, `cng-0jr`, `cng-sr1.6`, `cng-lr2`, `cng-wmn`, `cng-7ft6.8`.

## Nhắc lại cho phiên sau

- Test stack: API 5001 + UI 4180 đang chạy nền bản build mới nhất (có cả fix D4 + UX fixes). Lan test ngay `http://127.0.0.1:4180/?tab=mst-hq`.
- Không push. Không `--no-verify`. Sub-agent không commit. Phiên chính tự verify.
- PowerShell: single-quoted here-string `@'...'@` cho văn bản có backtick. `rg`/`grep` không có trên PATH — dùng grep tool.
- progress.md entries newest-first — entry mới phải chèn lên ĐẦU file, không append cuối.

---
# Handoff 2026-11-30 — FIX bug D4 user-reported: Them MST/Chuyen giao da ghi duoc that — contract test xuyen tang moi

**Active slice**: mst-assignment-periods (spec `.kiro/specs/mst-assignment-periods/`). Phiên tới: **task D5** — `ReapplyDialog` theo design 6.2 đoạn cuối/copy 6.4: preview sau khi save đổi người/ngày, dialog counts/sample, apply với `expectedWillChange`, xử lý `reapply_stale`. Đọc `tasks.md` mục D5 trước. **Trước D5 cần Lan trả lời câu nghiệp vụ `cng-nef1`: nhân viên có thực sự dùng nút "Đánh dấu đã rà soát" hàng ngày không — có thì fix, không thì ẩn nút.**

## 5 dòng tóm tắt FIX D4

- Done: bug Lan báo ("Dữ liệu gán MST không hợp lệ" khi Thêm MST/Chuyển giao) — root cause: client gửi `source: "mst-periods*"` nhưng schema server chỉ nhận `table|row|import`; server validate xong không dùng trường này. Fix tối thiểu phía client: hằng `MST_PERIODS_WRITE_SOURCE="row"` trong `src/components/mst-periods/model/writeSource.js` dùng chung 5 call sites. Regression test xuyên tầng `tests/mstPeriodsWriteContract.test.js` validate payload client thật bằng schema zod thật của server. Bead `cng-1zg0` đã đóng.
- Verify: contract 7/7; suite D4 92/92; typecheck+lint exit 0; `build:safe` PASS; API thật handover update+create → 200; **browser thật 12/12 PASS** (Thêm MST toast+DB, Chuyển giao batch `["update","create"]` source `row` → 200, DB 2 giai đoạn đúng, console 0 lỗi, dọn sạch). Bài học đã ghi progress.md: test mock không bắt được contract mismatch; vite preview phải restart sau build.
- Risk: không có. Nhân viên test phụ trong verify cho thấy H-rule client chặn handover trùng ngày bắt đầu hoạt động đúng.
- Decision: không mở rộng enum server; không sửa server. `cng-nef1` vẫn chờ quyết định nghiệp vụ của Lan.
- Next: D5 re-apply (xem mục D5 trong tasks.md). Nhắc: bead `cng-bsed` (link filter tờ khai) và `cng-nef1` vẫn mở.

## Nhắc lại cho phiên sau

- Test stack: API 5001 + UI 4180 **đang chạy nền** bản build mới nhất có fix D4 (vite preview đã restart). Lan có thể test ngay `http://127.0.0.1:4180/?tab=mst-hq`.
- Beads mở ngoài slice: `cng-nef1` (**mốc chậm nhất trước D5**), `cng-oeqt`, `cng-bsed`, `cng-0jr`, `cng-sr1.6`, `cng-lr2`, `cng-wmn`, `cng-7ft6.8`.
- Không push. Không `--no-verify`. Sub-agent không commit. Phiên chính tự verify.
- PowerShell: single-quoted here-string `@'...'@` cho văn bản có backtick. `rg`/`grep` không có trên PATH — dùng grep tool.

---
# Handoff 2026-11-30 — D4 xong: actions MST live (assign/handover/edit/end/delete + unified agency save) — NHÓM D xong 4/7

**Active slice**: mst-assignment-periods (spec `.kiro/specs/mst-assignment-periods/`). Phiên tới: **task D5** — `ReapplyDialog` theo design 6.2 đoạn cuối/copy 6.4: preview sau khi save đổi người/ngày, dialog counts/sample, apply với `expectedWillChange`, xử lý `reapply_stale`. Đọc `tasks.md` mục D5 trước. **Trước D5 cân nhắc xử lý bead `cng-nef1` theo nhắc đã ghi từ D1.**

## 5 dòng tóm tắt D4

- Done: `AssignDialog` unified Thêm/Gán/Chuyển giao + agency mode của panel; `assignSave.js` ghi agency trước qua `saveHQAgencyRow` rồi periods qua `applyMstChanges`, retry đúng phần và không duplicate; Edit/End/Delete period; bulk assign một `/batch`; không optimistic update; 409 inline + reload context; `Áp dụng lại` vẫn disabled đúng phạm vi D5. Re-verify đã sửa thêm: handover chỉ có persons + ngày; keyboard trong checkbox/row action không mở panel ngoài ý muốn; End period bắt buộc ngày; edit/end/delete stale đều reload context.
- Verify: phiên chính đã re-verify — **85/85 pass** trên 5 file (actions 25, tab 14, panel 9, assignSave 6, periodChanges 31), typecheck+lint exit 0 (22 warnings react-refresh pre-existing), `build:safe` PASS cả 3 bước sau cùng; browser `api:200 ui:200`, Playwright mở 2 dialog không lưu thật và smoke action từ panel, `consoleErrors=0`, screenshots `.tmp/mst-periods/after-d4/` đã xem bằng mắt sau build cuối.
- Risk: chưa commit. Copy/semantics agency mode được quyết trong implementation: prefill binding hiện tại trước, fallback `detail.suggested`; nhiều đại lý tách bằng dấu phẩy/chấm phẩy thành các agent riêng.
- Decision: không sửa server, không tạo hq-agencies write client thứ hai. Nếu agency và persons cùng fail thì không cho retry riêng agency vì persons chưa lưu; người dùng submit lại form sau khi sửa. MST đã tồn tại trong Thêm MST mở panel hiện có, không request.
- Next: D5 re-apply. `mstPeriodsApi.js` đã có `previewReapply`/`applyReapply` từ D1; nút panel hiện disabled trong `MstDetailPanel.jsx`. Kiểm tra bead `cng-nef1` trước vì mốc “chậm nhất trước D5”.

## Nhắc lại cho phiên sau

- Test stack: Docker `kpi-cutover-db` healthy; API 5001 + UI 4180 **đang chạy nền**. Evidence `.tmp/mst-periods/after-d4/` (2 screenshots, gitignored) + helper `shoot-d4-dialogs.mjs`.
- Beads mở ngoài slice: `cng-nef1` (**mốc chậm nhất trước D5**), `cng-oeqt`, `cng-bsed`, `cng-0jr`, `cng-sr1.6`, `cng-lr2`, `cng-wmn`, `cng-7ft6.8`.
- Không push. Không `--no-verify`. Sub-agent không commit. Phiên chính tự verify.
- PowerShell: single-quoted here-string `@'...'@` cho văn bản có backtick.

---

# Handoff 2026-11-30 — D3 xong: panel chi tiết MST live (timeline giai đoạn, lịch sử, focus restoration) — NHÓM D xong 3/7

**Active slice**: mst-assignment-periods (spec `.kiro/specs/mst-assignment-periods/`). Phiên tới: **task D4** — các hành động bắt đầu sống: `AssignDialog` unified 3 mode (Thêm MST / Gán cho MST / Chuyển giao, phần agency+company cho 2 mode đầu theo L5/T10/T11), `assignSave.js` ghi tuần tự agency→periods theo design 6.2, `EditPeriodDialog`, `EndPeriodDialog`, bulk bar "Gán nhân viên". Đọc `tasks.md` mục D4 + design 6.2/6.4 + mockup phần dialogs trước. **HIGH difficulty — UI nặng, load kpi-ui-craft trước khi viết UI code.**

## 5 dòng tóm tắt D3

- Done: panel chi tiết live — click/Enter row hoặc mở thẳng `?mst=` đều mở panel dock phải 480px (full width dưới 1024px); header MST+công ty+badge trạng thái; section Đại lý HQ; timeline giai đoạn giữ thứ tự server + gaps server tính sẵn; lịch sử mới nhất trước với copy tiếng Việt đúng ("Tự thêm từ import Excel"); Esc/nút Đóng xóa `mst` khỏi URL + trả focus về đúng row; error có nút Tải lại; action buttons D4/D5 render disabled khi canEdit, không render khi read-only.
- Verify: phiên chính chạy lại — 23/23 test pass (D3 9 + D2 14), readonly regression 3/3, typecheck+lint exit 0, build PASS. Browser thật: Esc/Đóng đều xóa param + focus về `<tr>` đúng MST; public read detail 200 không 401/403; screenshots light+dark 1440 + 390 đã xem bằng mắt.
- Risk: không có. Dữ liệu test chưa có MST nhiều giai đoạn/gap để chụp browser giống mockup — đã kiểm chứng bằng fixture unit test.
- Decision: không sửa shared `dialog.tsx` — override bằng className; nút close Radix mặc định bị ẩn vì sr-only tiếng Anh, render DialogClose riêng aria-label "Đóng"; gaps/periods/history không tính/sort lại client.
- Next: D4 actions. Test table + verify command trong tasks.md mục D4. `buildHandoverChanges` của D1 + `applyMstChanges` là điểm nối; hq-agencies write path tái dùng từ `hqAgencyManagerModel.js` (T10).

## Nhắc lại cho phiên sau

- Test stack: Docker `kpi-cutover-db` healthy; API 5001 + UI 4180 **đang chạy nền** bản build có D3. Evidence `.tmp/mst-periods/after-d3/` (screenshots + results.json, gitignored).
- Beads mở ngoài slice: `cng-nef1` (**mốc chậm nhất trước D5 — D4 xong là tới D5, cân nhắc xử lý xen giữa**), `cng-oeqt`, `cng-bsed`, `cng-0jr`, `cng-sr1.6`, `cng-lr2`, `cng-wmn`, `cng-7ft6.8`.
- Không push. Không `--no-verify`. Sub-agent không commit. Phiên chính tự verify.
- PowerShell: single-quoted here-string `@'...'@` cho văn bản có backtick.

---

# Handoff 2026-05-13 — D2 xong: danh sách MST read-only đã thay màn hình cũ trên tab "Gán MST" — NHÓM D xong 2/7

**Active slice**: mst-assignment-periods (spec `.kiro/specs/mst-assignment-periods/`). Phiên tới: **task D3** — panel chi tiết MST (`MstDetailPanel.jsx`, `PeriodTimeline.jsx`, `MstHistoryList.jsx`): row click/Enter đặt `mst=` (D2 đã làm sẵn), panel load `GET /detail`, Esc/close xóa param + trả focus về row. Đọc `tasks.md` mục D3 + design 6.1 panel + 4.5 trước.

## 5 dòng tóm tắt D2

- Done: màn hình list mới đã LIVE trên tab "Gán MST" — strip số liệu, notice 24 MST lạ, toolbar search+Bộ lọc+Hiển thị, bảng 10 cột dense, phân trang browser; container chỉ còn 2 tab (xóa Lịch sử); `MSTAssignment.tsx` không còn render (file còn cho D7). Lan có thể xem ngay tại test stack `http://127.0.0.1:4180/?tab=mst-hq` (UI+API đang chạy nền).
- Verify: phiên chính chạy lại — 17/17 test pass, typecheck+lint exit 0, build:safe PASS; đo browser first row **216px ≤ 220px ĐẠT**; screenshots before/after light+dark 1440+390 đã xem bằng mắt, console 0 lỗi.
- Risk: deviation nhỏ bead `cng-bsed` — link strip tới trang Tờ khai đúng route nhưng filter "chưa có nhân viên" chưa áp sẵn (filterNoStaff là state nội bộ); TODO trong `MstNumbersStrip.jsx`. Không chặn vận hành.
- Decision: state lấy từ server (`item.state`); nút Quét MST disabled đến D6; row click chỉ đặt `mst=` (panel D3); lần đo đầu 234px fail — đã cắt spacing đạt 216px.
- Next: D3 panel chi tiết. Test table + verify command trong tasks.md mục D3.

## Nhắc lại cho phiên sau

- Test stack: Docker `kpi-cutover-db` healthy; API 5001 + UI 4180 **đang chạy nền** (bản build mới nhất có D2 — sub-agent đã build:safe). Evidence `.tmp/mst-periods/` (before/after screenshots + shoot.mjs, gitignored).
- Beads mở ngoài slice: `cng-nef1` (review nhánh rỗng — mốc chậm nhất trước D5), `cng-oeqt`, `cng-bsed` (filter URL trang Tờ khai), `cng-0jr`, `cng-sr1.6`, `cng-lr2`, `cng-wmn`, `cng-7ft6.8`.
- Không push. Không `--no-verify`. Sub-agent không commit. Phiên chính tự verify.
- PowerShell: single-quoted here-string `@'...'@` cho văn bản có backtick.

---
# Handoff 2026-05-13 — D1 xong: nền móng frontend nhóm D (model/API client/save function) — NHÓM D bắt đầu 1/7

**Active slice**: mst-assignment-periods (spec `.kiro/specs/mst-assignment-periods/`). Phiên tới: **task D2** — danh sách MST read-only (bảng một dòng = một MST, strip số liệu, tìm kiếm, bộ lọc, phân trang). Đọc `tasks.md` mục D2 + design 6.1/7 trước. **UI nặng — load skill `kpi-ui-craft` trước khi viết UI code.**

## 5 dòng tóm tắt D1

- Done: tạo `src/components/mst-periods/` — `model/periodChanges.js` (pure, bảng H1-H9 design 3.3, key/expected 8 trường cho stale-check), `model/periodDisplay.js` (`filterItems` 6 chiều + `rangeText`), `model/urlState.js` (9 tham số URL qua replaceState), `mstPeriodsApi.js` (8 endpoint), `mstPeriodsCopy.js` (toàn bộ copy 6.4). Edit tối thiểu `apiRoutes.js`/`mstAssignments.js`/`storeRuntime.js` — expose `applyMstChanges` (= sendChanges sẵn có, đã đúng contract cache-chỉ-thay-sau-2xx); `store.js` không cần sửa vì đã là shim. Chưa có gì trên màn hình — đây là tầng dữ liệu cho D2+.
- Verify: phiên chính chạy lại — 5 file test 112/112 pass (30+25+20+11+26), typecheck exit 0, lint exit 0 (22 warnings react-refresh pre-existing không liên quan).
- Risk: không có. Ambiguity thứ tự H3/H4 trước H5 đã quyết + ghi doc-comment trong `buildHandoverChanges` (design không pin; dễ đảo ngược nếu Lan muốn).
- Decision: apply endpoint server là `/reapply` (không phải `/reapply/apply`). Bug `cng-nef1` Lan quyết định làm nhóm D trước — **mốc xử lý chậm nhất trước task D5**; câu hỏi mở cho Lan: nhân viên có dùng nút "Đánh dấu đã rà soát" hàng ngày không (nếu không, cân nhắc ẩn nút thay vì sửa).
- Next: D2 — read-only list. Tasks.md D2 có bảng test + verify command. URL state của D1 (`readMstPeriodsUrlState`/`writeMstPeriodsUrlState`) là điểm nối.

## Nhắc lại cho phiên sau

- Test stack: Docker `kpi-cutover-db` healthy; API port 5001 đang chạy bản build có C1 (D1 là frontend thuần — không cần rebuild server); UI 4180 có thể còn chạy.
- Beads mở ngoài slice: `cng-nef1`, `cng-oeqt` (2 bug production), `cng-0jr`, `cng-sr1.6`, `cng-lr2`, `cng-wmn`, `cng-7ft6.8`.
- Không push. Không `--no-verify`. Sub-agent không commit. Phiên chính tự verify trước khi tin sub-agent.
- PowerShell: dùng single-quoted here-string `@'...'@` cho văn bản có backtick.

---
# Handoff 2026-05-13 — C2 xong: NHÓM C HOÀN TẤT, re-apply chứng minh end-to-end trên PostgreSQL thật

**Active slice**: mst-assignment-periods (spec `.kiro/specs/mst-assignment-periods/`). Phiên tới: **task D1** — model/API client/save function cho màn hình giai đoạn MST mới (nhóm D, interface). Đọc `tasks.md` mục D1 + design 3.3, 6.2-6.4 trước. Nhóm D là frontend nặng — cân nhắc mở phiên mới.

## 5 dòng tóm tắt C2

- Done: phase `c` của accept script chứng minh end-to-end trên PostgreSQL thật — import 3 tờ (tự gán đúng người giai đoạn 2), đánh dấu 1 reviewed qua API màn hình, sửa tay 1 qua API màn hình (manual_patch đúng shape), edit giai đoạn 2 qua /batch; preview đúng `willChange=1/skippedReviewed=1/skippedManual=1`; apply sai số → 409 `reapply_stale` không ghi gì; apply đúng → chỉ tờ thứ 3 đổi người/team mới, event `mst_reapply` đầy đủ trong lịch sử. Cleanup khôi phục counts chính xác `91/474/375/1512`.
- Verify: phiên chính chạy lại độc lập — a 9/9, b 7/7, c 13/13, cleanup 2/2 PASS; `git status` sạch (không production code bị sửa để qua test).
- Risk: **bug mới phát hiện** — `normalizeDeclarationReviewTargets` bỏ qua key nhánh rỗng → tờ khai `branch_code=''` (đa số dữ liệu thật) không đánh dấu reviewed được qua API màn hình. Đã mở bead `cng-nef1`, chưa sửa (ngoài phạm vi C2, module declarations).
- Decision: 2 bug production đang chờ ngoài slice: `cng-nef1` (review nhánh rỗng), `cng-oeqt` (resolveIsExport fallback chết). Cân nhắc xử lý trước hoặc sau nhóm D — hỏi Lan nếu cần ưu tiên.
- Next: D1 model/API client/save function. Đây là task frontend đầu tiên của nhóm D — design 3.3 bảng H1-H9, 6.2-6.4. Verify command trong tasks.md.

## Nhắc lại cho phiên sau

- Test stack: Docker `kpi-cutover-db` healthy; API port 5001 đang chạy bản build mới nhất (có C1); UI 4180 có thể còn chạy từ phiên trước — Lan chưa bảo tắt.
- Beads mở ngoài slice: `cng-nef1`, `cng-oeqt` (2 bug production), `cng-0jr`, `cng-sr1.6`, `cng-lr2`, `cng-wmn`, `cng-7ft6.8`.
- Không push. Không `--no-verify`. Sub-agent không commit. Phiên chính tự verify trước khi tin sub-agent.
- Nhóm D là UI — load skill `kpi-ui-craft` trước khi code.

---
# Handoff 2026-05-13 — C1 xong: re-apply preview/apply server-v4, NHÓM C bắt đầu 1/4

**Active slice**: mst-assignment-periods (spec `.kiro/specs/mst-assignment-periods/`). Phiên tới: **task C2** — checkpoint nhóm C trên PostgreSQL thật (phase `c` của accept script). Đọc `tasks.md` mục C2 + design 4.7 trước.

## 5 dòng tóm tắt C1

- Done: re-apply preview/apply đúng design 4.7 — pure `classifyReapply` (first-match unchanged→noAssignee→reviewed→manual→willChange), store apply trong 1 transaction (lock → re-read → re-classify → 409 `reapply_stale` nếu lệch expectedWillChange → UPDATE chỉ willChange ids + 1 event `mst_reapply`/id). Routes: preview cho logged-in reader bất kỳ, apply requireManage. Commit implementation + bookkeeping.
- Verify: phiên chính chạy lại verify command của spec → 48/48 pass (3 file). Pre-commit hook xanh trên commit implementation.
- Risk: deviation nhỏ 1 — `mst-assignments.module.ts` +2 dòng catalog (theo pattern A5/A6). Deviation 2 — guest public-viewer KHÔNG preview được vì `isPublicViewerRequest` hard-code GET (spec test table chỉ đòi logged-in reader nên vẫn thỏa spec; nếu muốn guest preview thì là việc riêng).
- Decision: STOP IF của C1 không xảy ra — declaration reader PG mode không cache. Không đụng `server-v4/src/modules/declarations/`.
- Next: C2 (checkpoint). Lưu ý `Stop if` của C2: nếu hand edit không đếm vào skippedManual thì DỪNG, báo shape thật, không vá.

## Nhắc lại cho phiên sau

- Test stack đang chạy sẵn hoặc không — kiểm tra Docker `kpi-cutover-db` trước C2.
- Beads mở ngoài slice: `cng-oeqt` (nghi bug resolveIsExport fallback), `cng-0jr`, `cng-sr1.6`, `cng-lr2`, `cng-wmn`, `cng-7ft6.8`.
- Không push. Không `--no-verify`. Sub-agent không commit.
- Server test (API 5001, UI 4180) có thể vẫn đang chạy từ phiên B4 — Lan chưa bảo tắt.

---

## Handoff — kpi-reconcile-and-rules task C3 — 2026-12-02

- Done: wizard import (Excel + ECUS) hien mot dong tong ket doi chieu giay phep trong man ket qua — dem so to da doi chieu va so to doi so giay phep; khi doi chieu loi hien cau canh bao vang kem huong dan mo cong cu doi chieu tay.
- Verify: tests/importWizard.progress.test.tsx 16/16 (2 test moi do truoc roi xanh); updatesDialog 1 file pass; typecheck:frontend exit 0; lint exit 0 khong them canh bao.
- Risk: khong — chi them mot dong chi tiet trong man ket qua, job cu khong co truong thi khong hien gi.
- Decision: total = changed + stamped + alreadyCurrent theo dung so hoc bang test task; khong them nhanh an khi total = 0 (YAGNI, spec khong yeu cau).
- Next: task D1 pure models cua man Quy tac KPI (ruleDiff/ruleImpact/ruleWarnings). Nhom C da xong tron ven.

## Handoff — kpi-reconcile-and-rules task C2 — 2026-12-02

- Done: cong cu "Doi chieu lai ky nay" trong menu Cong cu (xem truoc tren may chu -> xac nhan -> reload giu bo loc); xoa toan bo duong doi chieu browser cu (hook + 4 mat xich + nut Doi chieu giay phep); fix F9 nut "Luu chinh sua" chi bat khi co thay doi dang cho.
- Verify: 6/6 test dialog + 4/4 api client + menu 6/6 + listProps 4/4; batch chuoi 58/58; pnpm test:safe PASS 428 file / 4008 test; typecheck + lint exit 0 (lint 0 loi, canh bao fast-refresh co san).
- Risk: test pinning importColumnIds va test uiPreferencesRoutes lo sot tu C1 (chi full suite moi bat) — da cap nhat snapshot co chu dich trong cung task.
- Decision: design 6.4 viet thieu 2 mat xich trung gian (resultsController, selectionBulkActions) — bat buoc go de grep Done-when sach; canAutoReconcile van giu vi no gate quyen manager; state licenseExcludeSet van giu vi phuc vu workflow trung-11 va hien thi, khong thuoc duong xoa.
- Next: task C3 dong ket qua wizard import (licenceReconcile trong commit result).

## Handoff — 13/5/2026 — mst-assignment-periods HẾT NHÓM B (B4 checkpoint xong) — tiếp task C1 nhóm C (re-apply)

- Done: B4 xong — .cutover/accept-mst-periods-api.mjs thêm phase `b`: import 4 dòng qua file-preview/file-commit thật trên PostgreSQL — `summary.unassigned=2`/`newTaxCodes=1` đúng spec; commit `mstRegistration={added:1,failed:false}`; 4 tờ khai đọc lại đúng người theo giai đoạn (ngày ngoài giai đoạn trống người — luật R1 chạy thật); MST lạ `0999000012` xuất hiện overview state `pending` origin `import` + detail 1 giai đoạn mở + history origin; `/discover` dryRun `found=24` không ghi gì. Lan đã kiểm thử thủ công wizard trước đó (checkbox ở bước Xác nhận; "Kiểm tra" = xem trước) và CHƯA bấm "Bắt đầu nhập" nên kho không dính tờ khai test thủ công. Bead `cng-wiet` đóng. NHÓM B HOÀN TẤT 4/4. `.cutover/` gitignored nên B4 không có implementation commit — chỉ commit bookkeeping.
- Verify: phiên chính tự chạy lại — `--phase a` 9/9 PASS, `--phase b` 7/7 PASS, `--phase cleanup` 2/2 PASS khôi phục chính xác counts `91/474/375/1512`, exit 0 cả ba. Chi tiết trong .kiro/specs/mst-assignment-periods/progress.md mục đầu tiên.
- Risk: **bead mới `cng-oeqt`** — nghi vấn bug production `declarationsImportService.ts` truyền soTk normalize 11 số vào `resolveIsExport` nhưng regex đòi 12 số (fallback prefix số tờ khai có vẻ chết); wizard thật luôn gửi `loai_hinh` nên chưa gây lỗi thực tế — cần phiên xác minh spec/bug, chưa sửa. Server test (API 5001 + UI 4180) vẫn đang chạy phục vụ Lan kiểm thử — nếu phiên mới không cần thì tắt.
- Decision: không sửa production trong task checkpoint (đúng quy tắc). Việc nghiệp vụ treo giữ nguyên: cng-lr2, cng-wmn, cng-7ft6.8; cng-bud4 xử lý ở D6 theo R10.4/6.7.
- Next: **task C1** — re-apply preview/apply (HIGH; tạo `mstReapplyPlan.ts` pure + `postgresMstReapplyStore.ts`, design 4.7; có `Stop if`: kiểm tra declaration reader có cache in-memory trong PostgreSQL mode không — search `server-v4/src/modules/declarations/`). Sau nhóm C → D (UI) → E (nghiệm thu); xong E2 mới tick task 3.3 ui-refresh và đi tiếp 3.4.
## Handoff — 30/11/2026 — mst-assignment-periods B3 XONG (wizard gửi autoAssignStaff; getMSTFor theo R1) — tiếp task B4 (checkpoint nhóm B)

- Done: B3 xong theo design 5.3 — `getMSTFor` viết lại theo luật giai đoạn R1 (so chuỗi ISO thuần, inclusive hai đầu, open end, latest start thắng overlap; không ngày/sai ngày/gap/trước mọi giai đoạn → null, XÓA fallback cũ theo decision L2); wizard file Excel không tự gán ở trình duyệt nữa (`mapSheetRows` luôn `autoAssignStaff: false`), checkbox giờ đi vào body `previewFile`/`commitFile` qua types `FilePreviewBody`/`FileCommitBody`; toggle checkbox sau preview gửi preview request mới qua transition `OPTIONS_CHANGED` có sẵn (reducer không cần sửa); preview summary hiện "Chưa có người phụ trách"/"MST mới" khi > 0; result panel hiện "Đã thêm {n} MST mới vào danh sách chờ gán" + link `?tab=mst-hq&mstTab=mst&state=pending` hoặc câu hướng dẫn quét thủ công khi registration fail. 9 file production + 8 file test wizard + 2 file test store. STOP condition KHÔNG xảy ra (dataImporter/hqIntegration 41/41 pass nguyên). Hook bắt đúng regression ở `tests/store.test.js` — test "fallback về dòng đầu tiên" expect hành vi cũ đã bị xóa theo decision L2: cập nhật expectation thành null + đổi tên test (file 70/70 xanh), giống pattern các task trước. Bead `cng-jtd2` đóng.
- Verify: phiên chính chạy lại 6 file targeted `Tests 94 passed (94)` exit 0; sub-agent chạy bộ wizard/workspace 13 file 205/205; `typecheck:frontend` + `pnpm lint` exit 0. Chi tiết trong `.kiro/specs/mst-assignment-periods/progress.md` mục đầu tiên.
- Risk: không có. Màn Gán MST cũ chưa đổi (thuộc nhóm D); `tests/store.test.js` test 2408 vẫn đúng vì ngày nằm trong giai đoạn. Lưu ý quy trình: lần commit đầu output rtk nhiễu hiển thị giả thành công — phải kiểm chứng bằng `git log`/`git reflog`, không tin output nén.
- Decision: commit theo quy trình một-task-một-commit. Việc nghiệp vụ treo giữ nguyên: cng-lr2, cng-wmn, cng-7ft6.8.
- Next: **task B4** — checkpoint nhóm B trên database thật (đọc tasks.md B4: script accept — import file có MST lạ → xuất hiện trong chờ gán; `/discover` dry run rồi thật; cleanup khôi phục counts; theo quy trình như A7). Sau B4 → nhóm C (reapply) → D (UI) → E (nghiệm thu); xong E2 mới tick task 3.3 ui-refresh và đi tiếp 3.4.

## Handoff — 30/11/2026 — mst-assignment-periods B2 XONG (đăng ký MST mới + POST /discover) — tiếp task B3 (wizard/frontend)

- Done: B2 xong (commit `b5998ca`) theo design 5.2/4.6 — MST mới phát hiện trong import (ECUS + file Excel) tự đăng ký vào danh sách "Chờ gán" SAU khi commit tờ khai thành công, ngoài transaction, lỗi registration không làm import fail (catch + log `[mst-register]`, response thêm `mstRegistration: { added, failed }`); validate `isRegistrableTaxCode` loại `9999999999998`, dedupe, idempotent qua `NOT EXISTS`, row mới status "Chưa gán nhân viên" unbounded, một history event/row, source mapping ecus/file/scan → `import:ecus`/`import:file`/`scan`; `POST /discover` mới (manage permission, dryRun mặc định false, reader đếm distinct MST chưa gán + tách valid/invalid T4 + company từ tờ khai mới nhất, dry run không ghi không rows). Unsupported store ném 501 đúng message. Cùng phiên: sửa 2 test stale `reportCenterPanel.test.jsx` (copy `Audit Trail`/`Đối chiếu Điều chỉnh` cũ → `Lịch sử xuất`/`Xét duyệt điểm cộng trừ` đúng Phase 2, pre-existing không liên quan B2) theo quy tắc §0, chạy lại 2/2 xanh. Bead `cng-wh8g` đóng.
- Verify: lệnh verify spec 4 file `Tests 41 passed (41)` exit 0 (phiên chính chạy lại); MST regression 12 file/162 test + declaration regression 8 file/68 test xanh; **full pre-commit hook xanh ở commit `b5998ca`**. Chi tiết trong `.kiro/specs/mst-assignment-periods/progress.md` mục đầu tiên.
- Risk: registration ngoài transaction tờ khai nên có thể tờ khai vào mà MST chưa đăng ký nếu registration lỗi — đúng design, UI B3/D hiển thị qua `mstRegistration.failed`. Còn 3 fail pre-existing save-paths hooks (bead `cng-flxh`, giữ nguyên theo quyết định trước).
- Decision: commit theo quy trình một-task-một-commit. Việc nghiệp vụ treo giữ nguyên: cng-lr2, cng-wmn, cng-7ft6.8. Bead `cng-bud4` xử lý ở D6 theo spec R10.4/6.7.
- Next: **task B3** — wizard gửi `autoAssignStaff` + hiển thị kết quả; `getMSTFor` theo R1 (FRONTEND — files trong tasks.md: `src/lib/mstAssignments.js`, importWizard hooks/reducer, ImportPreviewSummary, ImportResultPanel, importWorkspaceApi/types/copy; ĐỌC KỸ "Not allowed" và test table; STOP hỏi nếu test legacy importer đòi fallback cũ của getMSTFor). Đây là task đầu tiên Lan thấy được trên màn hình. Sau B3→B4 checkpoint nhóm B → nhóm C (reapply) → D (UI) → E (nghiệm thu); xong E2 mới tick task 3.3 ui-refresh và đi tiếp 3.4.

## Handoff — 30/11/2026 — mst-assignment-periods B1 XONG (import tự gán nhân viên) — tiếp task B2

- Done: B1 xong (commit `706090b`) — import plan tự gán nhân viên theo giai đoạn MST theo design 5.1: `importAssigneeLookup.ts` mới (load assignments + roster một lần, resolve/isKnown closures trên pure `resolveAssignee`, lỗi propagate); plan resolve theo MST + ngày tờ khai + hướng nhập/xuất cho row trống staff, merge chỉ fill blank, `assignment: { unassigned, newTaxCodes }` trong plan; preview payload thêm `summary.unassigned`/`summary.newTaxCodes` + `newTaxCodeSamples` ≤50; file schemas nhận `autoAssignStaff`; wiring build-v4-app truyền mstAssignmentsReader + teamsReader. KHÔNG động mapImportedDeclaration/mergeDeclarationRows/preview hash/commit SQL. Cùng phiên: yêu cầu cảnh báo ngày Excel đã ghi vào spec (R10.4 + design 6.7 + test table D6, commit `c0b1464`). Bead `cng-voqp` đóng.
- Verify: lệnh verify spec 7 file `Tests 78 passed (78)` exit 0 (phiên chính chạy lại); typecheck + lint exit 0; **full pre-commit hook xanh ở commit `706090b`**. Lần commit đầu hook bắt 2 test trong `postgresDeclarationsRoute.test.js` assert chặt shape preview — sửa bằng bổ sung `newTaxCodeSamples: []` vào expectation (thay đổi cố ý của spec), file test 17/17 xanh. Chi tiết trong `.kiro/specs/mst-assignment-periods/progress.md` mục đầu tiên.
- Risk: SQLite thiếu reader → không lookup, hành vi cũ + `newTaxCodes []` (đúng design); `load()` lỗi → import fail 500 thay vì im lặng (cố ý). `buildLegacyCompatRouter` là dead export (không caller) nên không wire lookup — nếu sau này mount lại phải wire bổ sung.
- Decision: commit theo quy trình một-task-một-commit. Việc nghiệp vụ treo giữ nguyên: cng-lr2, cng-wmn, cng-7ft6.8. Bead `cng-bud4` (ngày Excel im lặng) sẽ xử lý ở D6 theo spec R10.4/6.7.
- Next: **task B2** — đăng ký MST mới + `POST /discover` (design 5.2; MST mới phát hiện trong import xuất hiện ở "Chờ gán"). Sau B2→B4 là nhóm C (reapply) → D (UI) → E (nghiệm thu); xong E2 mới tick task 3.3 ui-refresh và đi tiếp 3.4.

## Handoff — 30/11/2026 — mst-assignment-periods HẾT NHÓM A (A7 checkpoint xong) — tiếp task B1 nhóm B (import thông minh)

- Done: A7 xong — `.cutover/accept-mst-periods-api.mjs` checkpoint nhóm A trên PostgreSQL thật: phase a 9/9 PASS (counts, tạo period 200, overlap 409 tiếng Việt, insert trực tiếp 23P01 đúng COMMIT, handover 200, detail 2 periods newest-first, overview state assigned, history 13 entries), cleanup khôi phục chính xác baseline 69/414/370/1512. **Phiên chính tự chạy lại cả hai phase kiểm chứng** — script PASS ngay lần đầu, không phải sửa production code nào: toàn bộ A1–A6 hoạt động đúng trên kho thật. `.cutover/` gitignored nên A7 chỉ commit bookkeeping. Bead `cng-kh3k` đóng. NHÓM A (nền móng dữ liệu) HOÀN TẤT 7/7 task.
- Verify: `node .cutover/accept-mst-periods-api.mjs --phase a` 9/9 PASS exit 0; `--phase cleanup` 2/2 PASS counts khôi phục chính xác exit 0 (cả hai do phiên chính chạy). Chi tiết paste trong `.kiro/specs/mst-assignment-periods/progress.md` mục đầu tiên.
- Risk: không có production code thay đổi trong A7. API test port 5001 đã dừng; Docker kpi-cutover-db nguyên trạng.
- Decision: `.cutover/` giữ untracked như hiện trạng repo. Việc nghiệp vụ treo giữ nguyên: cng-lr2, cng-wmn, cng-7ft6.8.
- Next: **task B1** — import plan resolves the assignee (HIGH difficulty, design mục 5.1; files trong tasks.md; tạo `importAssigneeLookup.ts`; ĐỌC KỸ "Not allowed": không sửa `mapImportedDeclaration`, `mergeDeclarationRows`, preview hash, commit SQL; STOP nếu `buildImportPlan` không phải caller duy nhất). Đây là task đầu tiên người dùng thấy hiệu quả: máy chủ tự gán nhân viên cho tờ khai khi import. Sau B1→B4 là nhóm C (reapply) → D (UI) → E (nghiệm thu); xong E2 mới tick task 3.3 ui-refresh và đi tiếp 3.4.

## Handoff — 30/11/2026 — mst-assignment-periods A6 XONG (GET /detail) — tiếp task A7 — còn A7 là hết nhóm A

- Done: A6 xong trên working tree — `GET /api/v4/mst-assignments/detail?mst=` theo design 4.5: pure builder `mstDetail.ts`, reader thêm `readPeriodsForTaxCode`/`readDeclarationsForTaxCode`, service nạp history limit 200 + roster từ `teamsReader`, route `allowPublicViewer`, auth trước 501, 404 `mst_not_found`, gaps/declarations/agency suggestions/history đầy đủ; module catalog có `/overview` + `/detail` và hai route tĩnh đăng ký trước `/`. Commit riêng implementation và bookkeeping theo yêu cầu Lan.
- Verify: vitest mục tiêu `Tests 26 passed (26)` exit 0 (2 file); regression `Tests 34 passed (34)` exit 0 (3 file); `pnpm run typecheck:server-v4` exit 0; `pnpm run lint:server-v4` exit 0. Chi tiết trong `.kiro/specs/mst-assignment-periods/progress.md` mục đầu tiên.
- Risk: chưa nghiệm thu PostgreSQL thật — đúng việc của A7; `resolveAssignee` chỉ khớp nguyên chuỗi đã normalize nên fixture test theo luật design, không phải first-name-only; fallback history của reader cũ vẫn qua ngưỡng 500 entry toàn bảng trước khi lọc.
- Decision: không sửa `mstPeriodRules.ts`; test catalog exact được bổ sung hai route mới vì spec yêu cầu catalog khớp thực tế, không xóa/nới assertion cũ; bead trùng `cng-sl63` đã đóng là duplicate, bead chính là `cng-itgs.6`.
- Next: task A7 — checkpoint nhóm A trên database thật: tạo `.cutover/accept-mst-periods-api.mjs`, build server, apply migrations, restart API, chạy phase `a` rồi `cleanup` với MST `0999000011`-`0999000019`; xong A7 là hết nhóm A → nhóm B import thông minh.

## Handoff — 30/11/2026 — mst-assignment-periods A5 XONG (GET /overview) — tiếp task A6 — còn A6+A7 là hết nhóm A

- Done: A5 xong (commit `eb1d6b5`) — `GET /api/v4/mst-assignments/overview` theo design 4.4: pure builder `mstOverview.ts` (buildOverview) + reader `postgresMstPeriodsReader.ts` (6 query cố định, KHÔNG query-per-MST — test 50 MST chứng minh) + wiring runtimePersistence/build-v4-app/routes. Auth: session hoặc public-viewer; không cả hai → 401; SQLite không reader → 501 "Chức năng này cần cơ sở dữ liệu PostgreSQL.". Items sort theo MST, state từ summarizeTaxCode, agency theo binding order, counts đủ 5 trạng thái. 10 file đúng phạm vi spec. Bead `cng-itgs.5` đóng sau commit.
- Verify: vitest 3 file spec `Tests 33 passed (33)` exit 0; `typecheck:server-v4` exit 0; `lint:server-v4` exit 0; **full pre-commit hook xanh ở commit `eb1d6b5`** — không test cũ nào phải sửa vì route mới hoàn toàn. Chi tiết trong `.kiro/specs/mst-assignment-periods/progress.md` mục đầu tiên.
- Risk: query events không cast `occurred_at::text` (driver trả Date, JS normalize ISO) — kiểm tra lại nếu đổi driver/timezone. **Route catalog module chưa liệt kê `/overview`** — catalog test pass vì assert 5 route cũ; CẦN cập nhật catalog ở A6 hoặc A7 khi thêm nốt routes. Vẫn chưa có gì trên UI.
- Decision: commit theo quy trình một-task-một-commit Lan đã chấp nhận. Việc nghiệp vụ treo giữ nguyên: cng-lr2, cng-wmn, cng-7ft6.8.
- Next: task A6 — `GET /detail` (pure `mstDetail.ts` + thêm reader methods vào postgresMstPeriodsReader + optional teams reader/roster; đọc tasks.md A6 + design mục 4.5; NHỚ cập nhật route catalog luôn). Xong A6+A7 là hết nhóm A → nhóm B (import thông minh) → C (reapply) → D (UI) → E (nghiệm thu); xong E2 mới tick task 3.3 trong ui-refresh và đi tiếp 3.4 Tổ đội.

## Handoff — 30/11/2026 — mst-assignment-periods A4 XONG (resolve/history theo luật giai đoạn) — tiếp task A5 — HẾT NHÓM A sau A5

- Done: A4 xong (commit `6705650`) — `/resolve` viết lại theo `resolveAssignee` (xóa ranking code cũ; response thêm `assignee: { staff, team, reason }`; direction import/export; ngày sau giai đoạn kết thúc → null + `no_period` thay vì trả giai đoạn cũ) + `/history?mst=` đọc theo MST ngay trong SQL qua optional reader method `readHistoryEntriesForTaxCode` (fallback in-memory khi reader thiếu method). 8 file: 5 production + 2 test spec + `runtimeRoutes.test.js` (cập nhật expectation thêm `assignee` — shape cố ý đổi theo spec 4.2, hook bắt được lần commit đầu). Bead `cng-itgs.4` đóng sau commit.
- Verify: vitest 3 file spec `Tests 29 passed (29)` exit 0; `typecheck:server-v4` exit 0; `lint:server-v4` exit 0; **full pre-commit hook xanh ở commit `6705650`**. Chi tiết trong `.kiro/specs/mst-assignment-periods/progress.md` mục đầu tiên.
- Risk: `pickContainingPeriod` replicate tie-break của `latestStartOf` — nếu sửa luật tie-break phải sửa cả hai chỗ; khi B1 cần roster thật chỉ thay mảng `[]` một chỗ. Vẫn chưa có gì trên UI.
- Decision: commit theo quy trình một-task-một-commit Lan đã chấp nhận. Việc nghiệp vụ treo giữ nguyên: cng-lr2, cng-wmn, cng-7ft6.8.
- Next: task A5 — `GET /overview` (HIGH difficulty: pure builder `mstOverview.ts` + reader `postgresMstPeriodsReader.ts` + wiring runtimePersistence/build-v4-app; đọc tasks.md A5 + design mục 4.4). A5 xong là hết nhóm A → nhóm B (import thông minh) → C (reapply) → D (UI) → E (nghiệm thu); xong E2 mới tick task 3.3 trong ui-refresh và đi tiếp 3.4 Tổ đội.

## Handoff — 30/11/2026 — Spec mst-assignment-periods v2 ĐÃ ĐƯỢC LAN DUYỆT — sẵn sàng implement task A1 (chưa implement gì)

**LAN ĐÃ DUYỆT spec ngày 30/11/2026** (sau khi cập nhật v2 gán kết hợp nhân viên + đại lý HQ). Phiên implement: đọc `.kiro/specs/mst-assignment-periods/tasks.md` từ đầu (phần rules bắt buộc), bắt đầu task A1 theo đúng thứ tự phụ thuộc A→B→C→D→E. Mỗi task một commit nếu Lan cho phép commit. Khi xong E2 thì tick task 3.3 trong `.kiro/specs/ui-refresh-2026/tasks.md` và đi tiếp Phase 3: 3.4 Tổ đội → 3.5 Quy tắc KPI → 3.6 Điểm cộng trừ → 3.7 Sức khoẻ dữ liệu và Quản trị → 3.8 Shell leftovers → Phase 4 nghiệm thu toàn app.

*Chi tiết phiên authoring v2 (đã ghi đầy đủ, giữ lại làm căn cứ):*

- Done: Lan yêu cầu khi thêm MST mới thì gán cả nhân viên và đại lý HQ cùng một chỗ/một lần lưu; Lan đồng ý khuyến nghị: nhân viên bắt buộc, đại lý không bắt buộc, thiếu đại lý chỉ hiện nhãn nhẹ "Chưa có đại lý"; đại lý không cần giai đoạn (giá trị hiện tại). Đã cập nhật nhất quán 4 file spec: requirements (quyết định L5, T9/T10/T11 + R7.8, R8.6, R9.1/R9.2 viết lại cho unified dialog), design (API overview/detail có `agency` join phía server, detail có `suggested` gợi ý từ tờ khai; section 6.2 sequential write T10: đại lý trước qua write path hq-agencies hiện có rồi periods qua /batch, retry an toàn từng phần), tasks (D2 step 4, D4 viết lại + 6 test case mới + file mới `dialogs/assignSave.js`/`tests/mstPeriodsAssignSave.test.js`), mockup.html (cột Đại lý HQ, mục đại lý trong panel, dialog mới ?dialog=assign hai phần).
- Verify: chụp bằng mắt `.tmp/mockup-list.png` + `.tmp/mockup-assign.png` — đạt; grep cross-check L5/T9/T10/T11 khớp bảng quyết định. Chi tiết: `.kiro/specs/mst-assignment-periods/progress.md` mục đầu tiên.
- Risk: như cũ (spec lớn 23 task); T10 chấp nhận "nửa thành công" có retry an toàn thay vì transaction xuyên hai module — đánh đổi có chủ đích vì đơn giản hơn nhiều.
- Decision: KHÔNG implement trong phiên authoring — spec chờ Lan duyệt. Đại lý không giai đoạn là default, Lan có thể đổi sau.
- Next: Lan duyệt spec (đọc requirements.md + xem mockup.html?dialog=assign trong trình duyệt). Nếu duyệt: mở phiên mới nói "bắt đầu mst-assignment-periods — task A1". Việc nghiệp vụ treo khác giữ nguyên: cng-lr2, cng-wmn, cng-7ft6.8.

## Handoff — 29/11/2026 — Spec mst-assignment-periods SẴN SÀNG chờ Lan duyệt (chưa implement gì)

- Done: hoàn tất spec `.kiro/specs/mst-assignment-periods/` (requirements R1–R13, design, tasks 23 task A1–E2, mockup.html 3 trạng thái, progress.md, .config.kiro) — tiếp nối phiên Fable bị cạn hạn mức. Kiểm tra chéo toàn bộ tham chiếu file/symbol với code thật: mọi ref khớp hoặc là file mới đúng dự kiến; đã sửa 3 điểm lệch nhỏ trong tasks.md (đường dẫn workspace hooks trong D6, nguồn import normalizePersonName trong A1, stop-if B3 trỏ đúng tests/dataImporter.test.js+hqIntegration.test.js). Mockup 3 ảnh đã xem bằng mắt — đạt. Lan đã chốt cả 4 phương án khuyến nghị: (1) resolver server duy nhất cho ECUS+Excel, (2) MST mới tự vào hàng chờ gán, (3) giai đoạn là thao tác chính có chuyển giao tự đóng giai đoạn cũ, (4) áp dụng lại cho tờ khai cũ có xem trước. Mặc định đã ghi trong spec: quyền giữ nguyên, không ghi đè tờ khai sửa tay/đã duyệt, gợi ý nhân viên cho MST mới giai đoạn sau.
- Verify: script scan ref `.tmp/check-spec-refs.mjs` — các ref "missing" đều là file mới sẽ tạo hoặc glob pattern (đúng); mockup tự chụp `.tmp/mst-review/mockup-{list,handover,reapply}.png` firstRowTop~263px, overflowX false, 0 error.
- Risk: spec lớn (23 task) — rủi ro chính là model thực thi trôi scope; tasks.md có rules chặt ở đầu (một task một commit, stop-if rõ ràng, không chạm file ngoài danh sách).
- Decision: KHÔNG implement trong phiên authoring — spec chờ Lan duyệt. Trigger chống overlap thay exclusion constraint (không cần btree_gist); đăng ký MST mới đồng bộ sau commit tờ khai nhưng lỗi đăng ký không rollback tờ khai; HQ đại lý chỉ refresh token. Task 3.3 trong ui-refresh-2026/tasks.md đã đánh dấu mở rộng sang spec này — tick khi spec mới xong E2.
- Next: Lan duyệt spec (đọc requirements.md + xem mockup.html trong trình duyệt). Nếu duyệt: mở phiên mới nói "bắt đầu mst-assignment-periods — task A1". Việc nghiệp vụ treo khác giữ nguyên: cng-lr2, cng-wmn, cng-7ft6.8.

## Handoff — 28/11/2026 — Hotfix combobox gán nhân viên không cập nhật (fix trong phiên, ngoài spec)

- Done: sửa root cause bug Lan báo — chọn nhân viên/tổ đội/đại lý trong Danh sách tờ khai không nhảy theo. sanitizeRowUpdates (useDataImporterEditAccess.js) là async nhưng applyEdit tiêu thụ đồng bộ trong React state updater -> Promise rỗng -> mọi inline edit im lặng no-op cho mọi vai trò. Fix: bỏ async, void alert. Cập nhật 1 test pin hợp đồng sai (.resolves) + thêm 2 test hợp đồng đồng bộ. Bug 1 Lan báo (card chọn nguồn trắng trong wizard dark): probe mọi trạng thái trên build hiện tại — luôn render tối đúng, kết luận bundle cũ trong tab trình duyệt Lan, hướng dẫn Ctrl+Shift+R; nếu vẫn trắng sau hard refresh thì mở lại điều tra trực tiếp.
- Verify: 17/17 test vùng (editAccess/rowEditing/assignments/comboboxes) + 51/51 regression controller/session/surface, typecheck xanh, build:safe PASS 3/3, nghiệm thu trình duyệt thật: chọn nhân viên "Trần Văn Minh"->"Bảo" và tổ "Team 1"->"Team 2" cập nhật ngay, nhãn Chưa lưu + nút Lưu chỉnh sửa hiện đúng (ảnh .tmp/bug2-verify.png đã xem bằng mắt). Probe không bấm Lưu nên không ghi dữ liệu thật.
- Risk: thấp — hàm sanitize 99% đồng bộ sẵn, chỉ nhánh alert hạn chế nhân viên là async vô nghĩa (không ai chờ kết quả hộp thoại). Lan thử: vào Danh sách tờ khai -> Dữ liệu đã lưu -> chọn nhân viên khác -> giá trị nhảy ngay + nút Lưu chỉnh sửa hiện; bấm Lưu để ghi xuống máy chủ.
- Decision: giữ nguyên luồng "sửa cục bộ rồi Lưu" (thiết kế hiện có). Việc nghiệp vụ treo: cng-lr2, cng-wmn, cng-7ft6.8 — để sau theo yêu cầu Lan.
- Next: task 3.3 — làm mới màn Gán MST và Đại lý (xem .kiro/specs/ui-refresh-2026/tasks.md).

## Handoff — 28/11/2026 — Task 3.2 Nhập dữ liệu + Cài đặt nguồn xong, commit cuối phiên

- Done: wizard/settings vốn đã đạt direction C nên không redesign — 3 fix nhắm đúng: (1) bug deep-link importTab bị rewrite mất trong lúc bootstrap quyền (F5/bookmark văng về Danh sách) — giờ tab id hợp lệ giữ nguyên trong URL; (2) trạng thái đối soát C/O hiển thị enum thô idle/ok/error -> Chưa chạy/Thành công/Có lỗi; (3) kênh gửi cảnh báo audit thô -> Nhật ký hệ thống. Ride-along: sửa 2 stale contrast test theo palette Bến cảng hiện tại. Chi tiết: .kiro/specs/ui-refresh-2026/progress.md (mục đầu tiên).
- Verify: hook 11/11, copy 6/6, regression vùng import 421/421 (gồm contrast 24/24), typecheck/lint xanh, build:safe PASS 3/3, gates 0 hits trên file đã chạm, browser verify 14/14 PASS light+dark, 4 ảnh after đã xem bằng mắt, measure-shell 60 PASS 0 FAIL.
- Risk: thấp — copy thuần hiển thị, hook chỉ nới điều kiện normalize. Lan thử: gõ localhost:4180/?tab=import&importTab=import rồi F5 — phải ở nguyên trình hướng dẫn nhập.
- Decision: không redesign wizard/settings (đã đạt chuẩn, nguyên tắc surgical). Việc nghiệp vụ treo theo yêu cầu Lan: cng-lr2, cng-wmn, cng-7ft6.8 — để sau.
- Next: task 3.3 — Gán MST và Đại lý. Mở phiên mới: "tiếp tục Phase 3 — task 3.3".

## Handoff — 28/11/2026 — Task 3.1 Tờ khai Danh sách xong, commit cuối phiên

- Done: làm mới toàn bộ surface Tờ khai Danh sách (ImportListTab + 14 file dataImporter) theo direction C — 142 lớp màu cứng -> token ds-*, xóa dark: overrides thủ công, badge semantic, shadow token hóa. Guard tĩnh mới chặn regression. Chi tiết: .kiro/specs/ui-refresh-2026/progress.md (mục đầu tiên).
- Verify: guard 821/821, suite dataImporter 972/972, typecheck/lint xanh, build:safe PASS 3/3, grep gates 0 hits/83 files, measure-shell 60 PASS 0 FAIL, 4 ảnh after đã xem bằng mắt (light+dark x 1440+390, không tràn ngang).
- Risk: thấp, chỉ lớp trình bày. Màu badge trong bảng dịu hơn trước — Lan xem thực tế khi dùng.
- Decision: công việc nghiệp vụ treo theo yêu cầu Lan: cng-lr2, cng-wmn, cng-7ft6.8 — để sau.
- Next: task 3.2 — Tờ khai Nhập dữ liệu + Cài đặt (importWizard/*, settings/*). Mở phiên mới: "tiếp tục Phase 3 — task 3.2".

## Handoff 28/11/2026 — Slice A4 (cng-s0fn) xong: khung ReportCenterPanel theo direction C

- Done: ReportCenterPanel het theme Lumina Ivory — subhead phang ds-* tokens, copy tieng Viet, mobile 390px khong vo; ride-along copy "Mở Báo cáo KPI" o panel dieu chinh. Da dong bead cng-s0fn. Ledger chi tiet: .kiro/specs/ui-refresh-2026/progress.md muc "Slice A4".
- Verify: tests 13/13 + regression 46/46 xanh; typecheck/lint 0 loi; build PASS 3/3; nghiem thu trinh duyet 9/9 (light+dark x 1440+390); 4 anh .tmp/ui-refresh/a4/.
- Risk: khong — chi lop trinh bay. Panel KPIAdjustmentsWorkflowPanel con raw palette nguyen trang — da co san trong task 3.6 cua spec, khong can bead moi.
- Decision: khung card long quanh ReportViewer bi loai bo (thua); nut loi tat trang dung vien phang, khong accent. Task 1.1 trong tasks.md da tick bo sung (xong 27/11 nhung chua tick).
- Next: Phase 3 tiep theo spec — task 3.1 To khai (ImportListTab + DataImporter), hoac uu tien nhom cho quyet dinh cua Lan: cng-lr2 (QD-02..06 import), cng-wmn (reviewLocked), cng-7ft6.8 (kenh email/Zalo).

# Handoff 28/11/2026 (moi nhat) — PHASE 3 phuong an A: slice A1-A3 XONG (test suite xanh lai + loi 401 da fix tai goc) — tiep slice A4 ReportCenterPanel

## Cap nhat cuoi phien 28/11 (uu tien doc truoc)

- Done: ca 3 slice dau cua Phase 3 theo phuong an A Lan chon. A1 (cng-9gs4): 2 test reportViewer.test.jsx stale viet lai theo thiet ke sub-tabs + dialog cua 2.9b — 4/4 pass. A2 (cng-3y71): 2 test e2e.admin-flows xac nhan STALE khong phai regression (commit 4c273c8 co y xoa tieu de; test assert text da bo by design) — viet lai theo flow hien tai: MST seed qua fake server (component refresh tu server luc mount) + mirror snapshot vao cache dong bo cho history hook; report test di qua dialog chi tiet nhan vien, toggle cot — 5/5 pass 4 lan chay doc lap. A3 (cng-khhb, P1): loi 401 da fix TAI GOC trong src/auth/localAuth.js.
- ROOT CAUSE cng-khhb (xac nhan 100% bang thi nghiem): build bake VITE_API_BASE=http://127.0.0.1:5000, nhung trinh duyet thuong mo o localhost:4180 — khac SITE nen trinh duyet tu choi luu cookie SameSite=Lax → login tra 200 nhung cookie khong bao gio ton tai → moi strict endpoint 401, con endpoint public-viewer "trong nhu chay" nen che mat hien tuong. Backend auth hoan toan dung — probe truc tiep 200 het. Fix: resolveApiBase fallback same-origin (qua proxy cua server phuc vu trang) khi baked base cross-site voi page origin — them isCrossSiteHost/shouldPreferSameOriginApi exported, so sanh 2 nhan cuoi xap xi eTLD+1 bao thu. Topology cross-site voi SameSite=Lax khong the hoat dong nen fallback khong the pha cau hinh nao dang chay dung.
- Verify: TDD dung quy trinh — tests/apiBaseCrossSite.test.js moi 15/15 pass (viet truoc, RED xac nhan 15 fail roi GREEN). Regression: apiBaseSingleSource + storageClient + v4SavePathsWriteGuard 19/19, e2e.admin-flows + reportViewer 9/9. typecheck PASS, lint 0 errors (22 warnings cu cng-i16w). build:safe PASS 3/3. BROWSER THAT sau khi build + restart preview: 7/7 PASS script .tmp/verify-401-fix.mjs — localhost:4180 strict endpoint tra 200 (truoc la 401), cookie kpi_session luu domain=localhost, app khong con goi API cross-site nao (0 request toi 127.0.0.1:5000), 127.0.0.1:4180 van hoat dong nhu cu. SSE notifications/stream tai localhost: xac thuc OPEN thanh cong.
- Bug moi phat hien (da co bead, CHUA fix): cng-wqrd P2 — MST cold-open: khi cache trong, bo loc lich su gan MST khong hoat dong vi useMSTAssignmentHistoryWorkspace khoi tao tu cache chi refresh 1 lan, khong co refreshHistory/cache subscription sau khi bootstrap xong. Fix goi y: goi refreshHistory sau refreshSharedKeys hoac subscribe cache change.
- BAY DA BIET cho phien sau: (1) script nghiem thu trinh duyet phai chay SAU build:safe + restart preview (port 4180 la vite preview serve dist tinh); (2) khi probe browser that, ca localhost LAN 127.0.0.1 deu phai duoc kiem vi cookie gan theo hostname; (3) PowerShell eval inline co backtick trong node -e se loi escape — viet script ra file roi chay.
- Risk: fix localAuth cham vung auth-adjacent nhung blast radius nho (chi them nhanh fallback, khong doi nhanh cu); dev mode khong doi vi shouldPreferDevProxy chay truoc. Test suite gio chi con 5 fail pre-existing da biet co bead (cng-flxh x3, cng-zoxx x2) — 4 fail con lai cua checkpoint 2.10 da xanh lai qua slice A1/A2.
- Decision: khong sua cookie security phia server (SameSite=None; Secure) vi local test stack la http va production nen same-origin reverse proxy — fix client la dung lop; khong doi VITE_API_BASE trong .env vi check-server-core bat buoc non-empty va dev proxy van can. Slice A4 (ReportCenterPanel) KHONG bat dau trong phien nay vi context con lai khong du cho mot slice UI lon dung quy trinh — de phien moi.
- Next cho phien moi: slice A4 — cng-s0fn: lam moi ReportCenterPanel.jsx (frame Lumina Ivory cu): bg-white/60 + bg-white/40 hardcode thanh ds-tokens, nut Audit Trail raw indigo, copy tieng Anh (Report Center/Drill-down Insights/Audit Trail) thanh tieng Viet, header vo layout o mobile 390. Day la man shell bao ngoai 5 view bao cao — noi dung ben trong da moi het, chi khung con cu. Nho chup screenshots light/dark + mobile truoc va sau. Sau do tiep cac man Phase 3 con lai theo tasks.md; can nhac cng-wqrd (MST cold-open) neu no user-visible.

# Handoff 28/11/2026 (moi nhat) — CHECKPOINT 2.10 XONG, PHASE 2 UI-REFRESH KHEP — tiep Phase 3

## Cap nhat cuoi phien 28/11 (uu tien doc truoc)

- Done: checkpoint 2.10 hoan tat, Phase 2 khép. Full suite `pnpm test:safe:all` chay xong: 604/609 files pass, 4021/4040 tests pass, 9 fail + 10 skip (~6,3 phut). Measure script `--phase 1 --tabs mst-hq,import,teams,rules,adjustments,reports` dat 88 PASS 0 FAIL. 12/12 anh bat buoc + 1 anh modal dark bo sung trong `.tmp/ui-refresh/2.10/`, da xem bang mat. UI skill review protocol tren `src/components/reporting` hoan tat. Ledger day du o dau `.kiro/specs/ui-refresh-2026/progress.md`. KHONG sua production code trong checkpoint; 4 bead mo moi: cng-s0fn, cng-9gs4, cng-3y71, cng-k5xz.
- Verify: measure 88/0; typecheck PASS; lint PASS; full suite da disposition 100% — khong fail nao chua giai thich: 5 fail pre-existing (cng-flxh x3, cng-zoxx x2), 2 fail reportViewer stale theo spec 2.9b (cng-9gs4 — quy trinh 2.9b sot vi khong chay rieng tests/reportViewer.test.jsx), 2 fail e2e.admin-flows chua phan loai (cng-3y71). Server shards sach 1186/1186.
- Finding hinh anh chinh: 5 view redesign deu thich nghi dark mode DUNG; khuyem khuyet nhat quan duy nhat la wrapper `src/components/workflows/ReportCenterPanel.jsx` thoi Lumina Ivory chua lam moi — bg-white/60 hardcode (2 dai xam sang trong dark mode), nut Audit Trail raw indigo, copy tieng Anh (Report Center/Drill-down Insights/Audit Trail), mobile 390 header vo layout → bead cng-s0fn P2, dung pham vi Phase 3. Modal chi tiet nhan vien dark render tot (anh chung minh), nhung StaffDetailCard/TeamDetailCard live con no token text-gray-900/bg-gray-50 → bead cng-k5xz P3.
- Risk: suite do 9 tests — neu de lau se che mat tin hieu regression that. cng-7ft6.7 va cng-flxh rat co the mo ta CUNG 3 test fail (BC-B7/BC-B8/PR-H7) — slice sau xac nhan roi dong mot trong hai. cng-khhb (P1, 401 khi da login) van user-visible trong view Lich su xuat.
- Decision: khong sửa production code trong checkpoint vi se lam evidence vua thu khong con dai dien; moi visual finding deu thuoc Phase 3 hoac bead rieng. Test stale KHONG viet lai voi trong checkpoint vi can xem xet ca accessibility landmarks cua thiet ke moi (co the phai khoi phuc landmark trong code, khong chi sua test) — la slice rieng dung quy trinh.
- Next cho phien moi: Phase 3 — ra tung man theo tasks.md. KHUYEN NGHI MANH mo dau bang bo ba: (1) cng-9gs4 + cng-3y71 de suite xanh lai, (2) cng-khhb P1 user-facing, (3) cng-s0fn la man dau tien cua Phase 3 (report center shell) vi no la mat tien cua toan bo khu vuc bao cao. Nen xac nhan trung lap cng-7ft6.7/cng-flxh. Bai hoc quy trinh cho slice sau: chay CA tests/reportViewer.test.jsx (khong chi .views) khi dong vao ReportViewer.

# Handoff 28/11/2026 (moi nhat) — task 2.9 XONG HOAN TOAN (2.9a=f419a78, 2.9b=commit cuoi) — tiep checkpoint 2.10

## Cap nhat cuoi phien 28/11 (uu tien doc truoc)

- Done: ca hai view cua task 2.9. 2.9a "Diem cong tru" read-only (commit f419a78): strip 4 chi so, bang 7 cot, search khong dau, URL state. 2.9b "Lich gui bao cao" admin-only: 3 sub-tab Lich gui/Mau bao cao/Lich su xuat, bang lich 6 cot dung spec, dialog tao/sua chi dong khi luu thanh cong (handleSaveSchedule tra boolean + scheduleSaving), template table day du Dung/Ghi de/Doi ten/Xoa, ExportAuditReport nhung nguyen trang vao Lich su xuat, ReportingPanels.tsx giam 957→237 dong. Ledger before/after day du o progress.md muc 2.9a/2.9b. Demo data diem cong tru da seed qua API that: 12 phieu (8 approved/3 pending/1 rejected) tao boi user demo.creator, duyet boi admin — script .cutover/seed-demo-adjustments.mjs.
- Verify: phien chinh kiem chung doc lap — 71/71 tests loi (50 schedule/view + 21 actions/templates/prefs/export), typecheck/lint/diff-check sach, build:safe PASS 3/3. NGHIEM THU TRINH DUYET THAT: 2.9a 26/26, 2.9b 18/18 (script .tmp/accept-task29b-schedule.mjs, anh .tmp/task29b-shots/). Da xem anh bang mat: dung design.
- BAY DIEU HUONG moi phat hien (quan trong cho nghiem thu sau): sau login app da o SAN trang bao cao (?section=performance&tab=reports) — KHONG goto deep-link lai vi race hydration auth lam mat view; click thang view tab nhu nguoi dung that. BAY SELECTOR: shell nav co muc "Lich su xuat" TRUNG TEN sub-tab trong view schedule — phai neo selector vao tablist cua view (qua tab "Mau bao cao" la ten duy nhat), neu khong click nham vao menu sidebar.
- Risk/bug tim thay: (1) BUG CO SAN P1 — GET /api/v4/reporting/exports/audit va /api/v4/alerts/notifications/stream tra 401 du da dang nhap admin; trang Lich su xuat doc lap cung hien banner "Ban can dang nhap" — hong tu truoc, KHONG phai do 2.9b (chi nhung component nguyen trang). Bead cng-khhb. Hinh anh: banner do hien trong view schedule sau khi mo tab Lich su xuat — Lan se thay. Server chi doc session tu cookie; can dieu tra tai sao rieng 2 endpoint nay 401 trong khi schedules/view hoat dong. (2) rename template dung window.prompt — ngoai pham vi, da ghi nhan.
- Decision: script nghiem thu whitelist dung 2 endpoint 401 cua ve cng-khhb (comment tham chieu bead) — moi 401/loi console khac van FAIL; console error resource-load khong mang URL nen tru mot-doi-mot theo so response 401 da whitelist. Full suite test:safe:all de danh checkpoint 2.10 dung thiet ke.
- Next cho phien moi: checkpoint 2.10 — pnpm test:safe:all, measure script 0 FAIL, screenshots 5 view light/dark 1440 + Tong quan 390 vao .tmp/ui-refresh/2.10/, UI skill review protocol tren src/components/reporting, ghi ledger. Sau do Phase 3. Nen can nhac xu ly bead cng-khhb (P1, user-facing) truoc hoac ngay trong 2.10.

# Handoff 28/11/2026 — slice 2.9a XONG TRONG WORKING TREE: view Bao cao "Diem cong tru" read-only — tiep 2.9b Lich gui bao cao

## Cap nhat cuoi phien 28/11 (uu tien doc truoc)

- Done: view `adjustments` trong Bao cao KPI da thay `ReportingAdjustmentsPanel` cu bang `ReportAdjustmentsView.jsx` + pure `adjustmentsViewModel.js`: strip 4 chi so, search khong dau, select trang thai/to doi, link mo tab chuyen dung, bang 7 cot sortable `aria-sort`, empty state, phan trang 50 dong. URL giu `q/status/team/sort`, restore `popstate`; `ReportCenterPanel` truyen `onNavigate`; panel/test cu da xoa; state pagination 5/10/20 cu da xoa khoi preferences/templates. Ledger before/after day du o `.kiro/specs/ui-refresh-2026/progress.md` muc 2.9a. KHONG commit, KHONG push.
- Verify: combined brief 54/54 (`reportAdjustmentsView` 8, `adjustmentsViewModel` 9, `reportViewer.views` 37); bo sung preferences/templates/reportViewer 12/12; reportCenterPanel 2/2; regression detail+todo bang file that `.js` 11/11; typecheck PASS; eslint targeted PASS; browser guest 5 scenario (1440 light/dark, 1024, 768, 375) khong console/page error, khong horizontal scroll toan trang, mobile table scroll noi bo. Luu y brief viet `tests/reportingTodoRows.test.jsx` nhung file that la `.js`; lenh nguyen van chi chay detailCards 3/3, da chay dung file `.js` 8/8.
- Risk: DB test ky hien tai co 0 phieu nen browser moi nghiem thu layout/empty state; rows/badge/point/approver cover bang fixtures. Nen xam-sang hardcode cua report center shell trong dark mode van la van de da biet cua pha 3, khong thuoc slice. Chua build/full suite theo dung gioi han Lan cho slice nay.
- Decision: khi chi co `month` thi hien `mm/yyyy` thay vi gia ngay 01; strip tinh tu toan bo rows ky khong theo filter; `totalNegative` la tri tuyet doi va UI them dau tru; neu `onNavigate` vang thi an link; bang mobile min-width 720px va cuon ngang noi bo. Nguon approver khong thieu: server/client co `approvedBy/rejectedBy`; fallback reviewer chi phong thu du lieu cu.
- Next: task 2.9b — redesign view `schedule` theo design 4.5 (chi user dang nhap; sub-tabs Lich gui/Mau bao cao/Lich su xuat; tai cau truc ReportingSchedulePanel + ReportingTemplateControls + ExportAuditReport; split schedule files khoi `ReportingPanels.tsx`; destructive confirm). Truoc khi nghiem thu browser bang preview port 4180 can build:safe + restart preview; slice 2.9a chua commit nen can cung commit cung khi Lan yeu cau.

# Handoff 28/11/2026 — slice 2.8c XONG: chi tiet nhan vien thanh MODAL giua man hinh — tiep task 2.9

## Cap nhat cuoi phien 28/11 (uu tien doc truoc)

- Done: slice 2.8c theo quyet dinh Lan ("Sua panel truoc, roi 2.9") — panel chi tiet nhan vien inline ben phai (rong ~400px, keo trang dai, bop noi dung, hong ca ban in PDF) da duoc thay bang modal dialog giua man hinh dung Radix primitives san co. Thay doi: them size xl=max-w-5xl vao dialogSizeClass trong packages/ui/src/primitives.tsx; ReportStaffDetailPanel refactor thanh noi dung dialog (AppDialogHeader/Title/Description, bo chrome panel tu xay, noi dung cuon trong dialog max-h 85vh); ReportStaffView bo flex-row split, bang render full-width, mount AppDialog controlled open=!!panelStaff o root view. Focus restoration thu cong qua ref vi trigger la tung dong tr khong phai DialogTrigger (fallback ve o tim kiem neu dong bi filter mat). GIU NGUYEN: contract props ReportStaffView, selection qua onSelectStaff("all"), aria-current, toggle click lai, tu dong khi filter mat nguoi, column visibility/export/pagination/empty states, quyen guest.
- Verify: main session kiem chung doc lap — tests 73/73 (reportStaffView 37 + reportViewer.views 33 + reportingDetailCards 3) chay lai doc lap khop bao cao sub-agent; typecheck PASS; review diff ky 3 file source (khong transition-all/hex tho, ds-tokens sach). build:safe PASS 3/3. NGHIEM THU TRINH DUYET THAT 25/25 PASS — script .tmp/accept-task28c-modal.mjs, anh .tmp/task28c-shots/: trang KHONG dai them khi mo dialog (delta 0px — dung loi Lan bao), dialog rong 1024px giua man hinh (center offset 0px), ESC/backdrop/nut X dong, focus tra ve dung dong TR sau ESC, Enter mo lai bang keyboard, mobile 390px fit viewport (x=16 w=358) khong tran ngang. Da xem anh bang mat ca desktop lan mobile: o chi so KPI nam mot hang thoang, bang cong ty du rong khong cuon ngang.
- BAY DA BIET (quan trong cho phien sau): port 4180 la `vite preview` serve DIST TINH — moi thay doi source chi len trinh duyet sau `pnpm run build:safe` + restart preview (kill PID cu roi chay pwsh .cutover/run-ui-preview.ps1). Lan dau nghiem thu 2.8c FAIL 3/6 vi quen build — dialog khong mo tren browser cu, day khong phai loi code. Chan doan dung quy trinh: bat console (khong loi) -> fetch module thay index.html fallback -> Get-NetTCPConnection thay lenh `vite preview`.
- Risk: khong con rui ro dang ke; print/PDF luc dialog mo chua duoc thiet ke rieng (ngoai pham vi slice, Lan chua yeu cau). ESLint config ignore packages/ui — caveat co san cua repo.
- Decision: khong lam prev/next nhan vien trong modal (YAGNI — so sanh von xay ra o bang chinh); khong redesign print; aria-modal=true them trong AppDialogContent cho ro rang du Radix tu co.
- Next cho phien moi: task 2.9 — "Diem cong tru" + "Lich gui bao cao" (design.md 4.4/4.5, tasks.md chi tiet). 4.4: read-only strip 4 chi so + search + loc trang thai/to doi + bang 7 cot Ngay|Nhan vien|To doi|Ly do|Diem|Trang thai|Nguoi duyet, data/behavior ReportingAdjustmentsPanel.jsx giu nguyen, tao/duyet van o trang rieng, link "Mo trang Diem cong tru". 4.5: chi user dang nhap, sub-tabs Lich gui|Mau bao cao|Lich su xuat — SAP XEP LAI ReportingSchedulePanel + ReportingTemplateControls + ExportAuditReport, khong mat tinh nang, destructive confirm, guest khong thay write controls. Dung codegraph cho impact analysis truoc khi sua ReportingPanels.tsx. NHO: build:safe + restart preview truoc nghiem thu browser.

# Handoff 28/11/2026 — task 2.8 XONG + header thua da bo (4c273c8) + DEMO DATA XONG — tiep task 2.9

## Cap nhat cuoi phien 28/11 (uu tien doc truoc)

- Done them: (1) Bo tieu de thua "Kham pha pham vi bao cao" khoi view teams/staff theo quyet dinh Lan — commit 4c273c8, xoa luon 2 i18n key chet, giu aria-label region; test vung anh huong 88/88 pass. (2) Phat hien e2e.admin-flows.test.jsx co 2 test hong TU TRUOC (chung minh bang cach chay tren HEAD — fail y het, file khong nam trong precommit subset) — da mo bead P3, KHONG phai regression. (3) DEMO DATA XONG: `.cutover/seed-demo-report-data.mjs` (gitignored theo quy uoc .cutover) tao 3 to doi + 6 nhan vien + 69 gan MST + PATCH snapshot staff/team len 346/370 to khai, tat ca qua API that port 5001. Script idempotent (chay lai tao 0 moi) va co che do `--cleanup` go sach tra DB nguyen trang — da test round-trip. 24 to khai thuoc 24 MST co tinh chua lai de con thay trang thai "Chua gan". Verify doc lap phien chinh: DB counts 3/6/69/346 qua probe .tmp/db-probe.mjs, API /api/v4/reporting/view (ky 2026-11-01..30) tra 7 staff rows dung 6 ten that + Chua gan. Phat hien quirk server: GET mst-assignments tra status lowercase gay 409 stale khi doc-roi-ghi (frontend song nho sanitizeMSTStatus) — bead cng-dezs P3.
- Cach xem demo: API 5001 + UI 4180 dang chay san trong test stack. Mo http://localhost:4180, vao Bao cao KPI, chon khoang ngay phu 18-26/11/2026 (hoac Tat ca) — tab Theo nhan vien se co 6 nguoi that chia 3 to, tab Theo to doi co 3 to + Chua gan. Khi muon go demo: `node .cutover/seed-demo-report-data.mjs --cleanup`.
- Next cho phien moi: task 2.9 — "Diem cong tru" + "Lich gui bao cao" (design.md 4.4/4.5, tasks.md chi tiet). 4.4: read-only strip 4 chi so + search + loc trang thai/to doi + bang 7 cot, data/behavior ReportingAdjustmentsPanel.jsx giu nguyen, tao/duyet van o trang rieng. 4.5: chi user dang nhap, sub-tabs Lich gui/Mau bao cao/Lich su xuat — SAP XEP LAI ReportingSchedulePanel + ReportingTemplateControls + ExportAuditReport, khong mat tinh nang, destructive confirm. Dung codegraph cho impact analysis truoc khi sua ReportingPanels.tsx.

# Handoff 28/11/2026 — task 2.8 XONG HOAN TOAN (2.8a=8b8af71, 2.8b=d1ea420)

- Done: slice 2.8a view "Theo nhan vien" — ReportStaffView.jsx moi (toolbar search nhan vien/MST/cong ty + dropdown to doi + switch Theo nhan vien/Theo doanh nghiep; bang staff 8 cot + bang company 6 cot dung design 4.3; sort bang sortRows + aria-sort; footer totals; phan trang mac dinh 50 dong; empty state giu toolbar; read-only), staffViewModel.js pure helpers (filter khong dau case-insensitive, buildCompanyRows dung companyInsights.isNew phia server cho cot Moi — an cot khi thieu insights thay vi suy dien sai, parse/serialize URL q/team/by/sort). ReportViewer: q/team/by/sort tren URL + popstate restore, canonical hoa param sort khi doi qua lai teams/staff vi key hop le khac nhau, click-through member/company gio mo dung filter q/by (MST nam trong o search thay cho chip rieng). Slice 2.8b implementation da xong: click row staff mo inline side panel tai dung StaffDetailCard + CompanySummaryTable; export all/detail, chon cot va phan trang rows chi tiet da wire lai; click-through member/overview mo panel neu staff con trong ket qua; company rows khong clickable. Ledger truoc/sau trong progress.md muc "2.8a ledger" va "2.8b ledger".
- Verify: main session kiem chung doc lap 2.8b — tests 70/70 + regression 45/45 xanh, typecheck PASS, review diff ky (panel moi ReportStaffDetailPanel.jsx 104 dong ds-tokens sach, row click keyboard accessible aria-current, panel tu dong khi staff bi loc mat, activeStaff export lay theo panel dang mo khong theo preference cu). build:safe PASS 3/3. NGHIEM THU TRINH DUYET THAT 28/28 PASS — script .tmp/accept-task28-staff.mjs, anh .tmp/task28-shots/: bang staff 8 cot dung thu tu, footer totals, sort len URL + aria-sort + reload persist, search len q=, panel mo/dong dung, bang company 6 cot co cot Moi, click row company khong mo panel (parity), khong tran ngang 1440px/390px. Da xem anh bang mat: company table data that day du, mobile nav thu gon dung.
- Risk: header section "Kham pha pham vi bao cao" van hien tren ca teams/staff — co san tu 2.7 da nghiem thu, khong phai regression; neu Lan muon doi ten/d bo thi task rieng. Du lieu demo chi co 1 staff "Chua gan" (to khai chua gan nhan vien) nen bang staff trong thua — do data test, khong phai loi UI. Company rows khong clickable (parity explorer cu). Selection panel la state local, khong vao URL.
- Decision: click-through member dung q=ten nguoi (search-based thay vi key-based) — edge case trung ten/co ten trung chuoi cong ty se lo them rows, chap nhan duoc o quy mo data nay; cot Moi chi hien khi server co companyInsights; cat slice 2.8a/2.8b vi task 2.8 qua lon cho mot lan implement. Trong 2.8b, activeStaff export header lay theo panel local dang mo thay vi selection cu trong preferences de tranh export nham nguoi sau reload; selectedStaff van duoc mirror theo contract legacy.
- Next: main session tu kiem chung diff 2.8b, nghiem thu trinh duyet port 4180 + screenshots, commit khi Lan yeu cau, cap nhat beads/progress neu can. Khi 2.8 xong hoan toan: task 2.9 — Diem cong tru + Lich gui bao cao (design.md 4.4/4.5).

# Handoff 28/11/2026 — ui-refresh-2026 task 2.7 NGHIEM THU XONG (commit bae48cf) — tiep task 2.8

- Nghiem thu doc lap 28/11 (session kiem chung sau khi session code bi dong dot ngot): tests 6/6 file 100/100 PASS (reportTeamsView, sortRows, teamsViewModel, reportViewer.views, reportViews, useReportViewerReadModel); typecheck PASS; lint 0 errors (22 warnings pre-existing baseline); da xem 3 anh chup .tmp/task27-shots/ — toolbar search + Bang/Bieu do, bang 8 cot co chi bao sort tren Diem KPI, ty trong bar+%, detail mo rong day du (mini trend + thanh vien + to khai phan trang), chart view Xep hang/Ty trong — dung spec 4.2. Cung session nay da go gitnexus cap USER: xoa mcpServers.gitnexus trong C:\Users\PC\.claude.json (backup .claude.json.bak-before-gitnexus-removal), npm uninstall -g gitnexus@1.6.1, xoa 7 skills gitnexus-* trong ~/.agents/skills/ (backup C:\Users\PC\gitnexus-skills-backup.tar). Ly do `devin mcp remove` khong phan hoi: lenh devin khong co tren PATH va gitnexus khong nam trong mcp_config.json cua devin ma nam trong .claude.json (devin doc tuong thich).
- Done: task 2.7 view "Theo to doi" — ReportTeamsView.jsx moi (toolbar search + Bang/Bieu do, bang 8 cot sortable dung 4.2, aria-sort, URL sort=<column>:<asc|desc> mac dinh kpi:desc an khi default, display=chart persist, ty trong bar+%, so voi ky truoc co dau+mau), chi tiet mo rong tai dung TeamDetailCard (thanh vien, to khai, phan trang, xuat Excel) + mini trend, member click-through sang view staff, pure helpers sortRows (numeric + localeCompare vi + stable) va teamsViewModel + parse/build URL params. ReportViewer tach teams/staff; read model fetch them ky truoc khi view teams. Da dong bead cng-7ft6.10; mo 2 bead follow-up: cng-9yzd (xuat Excel cho khach — Lan quyet) va cng-mtl8 (cleanup ReportingTeamSection.jsx dead code).
- Verify: tests focused GREEN (reportTeamsView 16/16, reportViewer.views 24/24, sortRows 12/12, teamsViewModel 23/23, useReportViewerReadModel); regression 7 file 73/73; lint 0 errors (22 warnings pre-existing); typecheck PASS; build:safe PASS 3/3; nghiem thu trinh duyet that admin 15/15 PASS — script .tmp/accept-task27-teams.mjs, anh .tmp/task27-shots/. Da commit bae48cf tren nhanh feat/system-redesign-2026 (local, KHONG push).
- Risk: port 4180 la vite preview serve dist — nghiem thu browser can build:safe truoc khi chay lai script; guest van xem bang read-only dung spec nhung nut Xuat Excel enabled cho guest la hanh vi xuyen suot (canExportReports mac dinh true) — cho Lan quyet o cng-9yzd.
- Decision: cột text click dau tien -> asc, cot so -> desc; ky "Tat ca" fallback ngay dau data vi khong co moc ky; previous-period chi fetch khi view teams; toolbar luon hien ke ca empty state.
- Next: commit task 2.7 (KHONG push). Sau do task 2.8 — Theo nhan vien (toolbar search + team filter + switch Theo nhan vien/Theo doanh nghiep, tai dung sortRows, tong footer, phan trang >50 dong, side panel tu StaffDetailCard + CompanySummaryTable, URL q/team/by/sort). Doc ky design.md 4.3 truoc khi viet.

# Handoff cu 27/11/2026 — migration GitNexus → CodeGraph xong — tiep task 2.7

- Done: go bo GitNexus 1.6.3 (index cu 5 thang, refresh chet vi ERR_DLOPEN_FAILED tren Windows) va chuyen sang CodeGraph 1.6.4. Da kiem chung tren Windows: init 1522 file / 21k nodes / 58k edges trong 19s; `callers buildTodoRows` chinh xac toi dong; sync incremental nhan 1 file sua trong 4s; MCP server smoke test PASS (codegraph_explore tra loi dung). Telemetry da tat. Thay doi: package.json (devDep + script codegraph:sync + hooks post-commit/post-merge), xoa scripts/gitnexus-refresh.mjs + tests/gitnexus-refresh.test.js + .claude/skills/gitnexus/ + cache .gitnexus/, .gitignore (.gitnexus → .codegraph/), vite.config.js watch-ignore, AGENTS.md (§intro/§2/§6/§12), 3 workflows .windsurf + .agents/workflows/codegraph.md, them .devin/mcp_config.json (MCP project-scope), tasks.md spec rules 2+7.
- Verify: MCP smoke PASS; `pnpm codegraph:sync` chay dung qua binary local; precommit hook chay that khi commit migration. Lan dau hook fail o declarationGuardRouting.property.test.js — da xac dinh FLAKY co san (pass 2/2 khi chay rieng, khong lien quan migration vi diff khong dung code server), mo bead cng-cwwn P3.
- Risk: muc gitnexus MCP user-scope trong IDE chua go duoc tu shell (khong truy cap duoc thu muc cau hinh) — Lan can chay `devin mcp remove gitnexus` mot lan; session moi trong project se tu co codegraph MCP tu .devin/mcp_config.json. Index .codegraph/ chi la cache local, gitignored, rebuild duoc trong 20s.
- Decision: giu hook post-commit/post-merge chay sync (4s khi co thay doi, gan nhu instant khi sach) thay vi daemon vi daemon khong ben tren Windows; MCP config dung npx pin version 1.6.4; khong nang cap auto — hoi Lan truoc nhu moi dependency.
- Next: task 2.7 — Theo to doi (toolbar search + Bang/Bieu do, sortable table aria-sort, URL sort=<column>:<asc|desc> mac dinh kpi:desc, team detail + mini trend tai dung TeamDetailCard, pure sortRows numeric + localeCompare vi + stable). Doc ky design.md truoc khi viet. Day la task dau tien dung duoc codegraph cho impact analysis that.

# Handoff cu 27/11/2026 — ui-refresh-2026 task 2.6 xong (da commit 9d12fea)

- Done: task 2.6 "Viec can xu ly" tren Tong quan bao cao — buildTodoRows pure (8/8 dung bang spec), TodoPanel.jsx, assignmentCounts tinh server-side trong read model (summary.assignmentCounts, semantics giong strip danh sach to khai), whitelist api-client, alerts chi fetch khi user dang nhap that. Panel nam canh Xu huong cung hang o 1440px. Khach: thay 2 rows gan NV/to nhu thong tin khong link, rows canh bao/dieu chinh an hoan toan. Mo bead moi: import tieu thu focus navigate:tab de ap filter san (missing-staff/missing-team/alerts).
- Verify: reportingTodoRows 8/8; reportOverviewView 13/13; reportViewer.views 15/15; reportingClient 24/24; reportingReadModels 5/5; runtimeRoutes 22/22; typecheck xanh ca hai phia; lint 0 loi; build:safe PASS 3/3; nghiem thu trinh duyet that 7/7 — anh .tmp/ui-refresh/2.6/. So sanh mockup c-report.png xong, 4 deviation da ghi nhan trong progress.md.
- Risk: focus missing-staff/missing-team/alerts truyen toi trang import nhung trang import chua tieu thu (da co bead P3); reviewAdjustments = user dang nhap that, chua siet role duyet phieu phia server (link read-only, khong hai).
- Decision: can = { assign, reviewAlerts, reviewAdjustments }; rows 1-2 khong bao gio an khi count>0 (khach xem duoc nhu thong tin); target navigation-agnostic { tab, focus } qua emitCommand hoac { reportView } cho view noi bo.
- Next: task 2.7 — Theo to doi (toolbar search + Bang/Bieu do, sortable table aria-sort, URL sort=<column>:<asc|desc> mac dinh kpi:desc, team detail + mini trend tai dung TeamDetailCard, pure sortRows numeric + localeCompare vi + stable). Doc ky design.md truoc khi viet.

# Task Tracker

## Canonical Open Backlog

- Source of truth cho tat ca viec chua xong hien tai la `docs/open-backlog.md`.
- Da reconcile ngay 2026-04-02 sau khi dong bead `cng-yn6.7`; lane sync latency/disconnect refactor khong con backlog mo.
- Da reconcile lai ngay 2026-04-02 sau khi mo epic frontend modernization `cng-1wj` voi child chain `cng-1wj.1..cng-1wj.11`.
- Da reconcile them ngay 2026-04-02 sau khi hoan tat phase-0 freeze/design (`cng-1wj.1`, `cng-1wj.2`) va chuyen active slice sang `cng-1wj.3`.
- Da reconcile tiep ngay 2026-04-02 sau khi ship shell/dashboard/command-center/workflow-guide/async primitives (`cng-1wj.3..cng-1wj.8`) va state extraction wave A (`cng-1wj.9`); next ready slice la `cng-1wj.10`.
- Da reconcile tiep ngay 2026-04-02 sau khi dong `cng-1wj.10`; wave B da tach them `reportSchedules`, `importColumnConfig`, va `kpiAdjustments` khoi `store.js`, va next ready slice la `cng-1wj.11`.
- Da reconcile tiep ngay 2026-04-02 sau khi dong `cng-1wj.11` va epic `cng-1wj`; frontend modernization hardening da xanh tren shell + state extraction matrix, va follow-up tach nho `src/lib/kpiAdjustments.js` duoc ghi ro la deferred cho mot slice KPI adjustments trong tuong lai.
- Da reconcile tiep ngay 2026-04-03 sau khi commit va dong `cng-1se`; `src/lib/kpiAdjustments.js` da duoc tach thanh submodule noi bo co test rieng va landed trong commit `a54be12`.
- Da reconcile tiep ngay 2026-04-03 sau khi mo epic `cng-ro9` cho chuong trinh triet de tach `src/lib/store.js`; active slice duoc doi sang `cng-ro9.1` de bootstrap execution board + anti-drop resume control, va `cng-bl9` duoc chuyen thanh child wave-1 cua epic nay.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-ro9.1`; execution board + anti-drop resume control da duoc khoa, va active slice duoc chuyen sang `cng-bl9` de bat dau wave-1 audit extraction.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-bl9`; audit log helpers da duoc tach thanh `src/lib/auditLog.js` co test rieng, va next slice duoc chuyen sang `cng-ro9.2` cho rules persistence.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-ro9.2`; rules persistence da duoc tach thanh `src/lib/rulesPersistence.js` co test rieng, facade `store.js` giu nguyen API, va next slice duoc chuyen sang `cng-ro9.3` cho team roster domain.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-ro9.3`; team roster domain da duoc tach thanh `src/lib/teamRoster.js` co test rieng, facade `store.js` giu nguyen API roster, va next slice duoc chuyen sang `cng-ro9.4` cho declaration read/query extraction.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-ro9.4`; declaration read/query helpers da duoc tach thanh `src/lib/declReadStore.js` co test rieng, facade `store.js` giu nguyen `getDeclRows`/`getRecentDeclRows`/`getData`, va next slice duoc chuyen sang `cng-ro9.5` cho declaration save pipeline extraction.
- Da reconcile tiep ngay 2026-04-03 sau khi dong `cng-ro9.5`; declaration save/import pipeline da duoc tach thanh `src/lib/declWriteStore.js` co test rieng, facade `store.js` giu nguyen `previewDeclRows`/`saveDeclRows`, va next slice duoc chuyen sang `cng-ro9.6` cho declaration lifecycle mutations.
- Da reconcile tiep ngay 2026-04-07 sau khi dong `cng-ro9.6`; declaration lifecycle mutations da duoc tach thanh `src/lib/declMutationStore.js` co test rieng, facade `store.js` giu nguyen `saveDeclRowDiffs`/`updateDeclRowFields`/`softDeleteDeclRows`/`hardDeleteDeclRows`/`restoreDeclRows`/`markDeclRowsReviewed`/`unmarkDeclRowsReviewed`, va next slice duoc chuyen sang `cng-ro9.7` cho shared core helper extraction.
- Da reconcile tiep ngay 2026-04-07 sau khi commit `cng-ro9.7` va land batch-1 cua `cng-ro9.8`; 8 caller low-risk da doi import `normalize*` sang `src/lib/storeCoreHelpers.js`, trong khi `dataImporterRowUtils` duoc giu lai trong bead hien tai vi `gitnexus_impact(buildRosterTeams)` = `HIGH`.
- Da reconcile tiep ngay 2026-04-07 sau khi land batch-2 cua `cng-ro9.8`; them 11 caller low-risk da doi sang `src/lib/storeCoreHelpers.js`, `src/lib/importColumnConfig.js`, `src/lib/mstAssignments.js`, va `shared/kpiAdjustments.js`, reducing direct `@/lib/store.js` consumers xuong 24 file trong `src`, va next active slice duoc doi sang `cng-ro9.9` de khoa `store.js` thanh shim mong.
- Da reconcile tiep ngay 2026-04-08 sau khi dong `cng-ro9.9` va epic `cng-ro9`; `src/lib/store.js` nay chi con shim deprecation re-export sang `src/lib/storeRuntime.js`, batch `cng-ro9.8` da duoc commit `2111f22`, va lane store decomposition da hoan tat end-to-end.
- Da reconcile tiep ngay 2026-04-08 sau khi mo epic `cng-sr1`; lane server retirement da co board canonical `docs/server-retirement-execution-board.md`, frozen inventory `docs/server-retirement-inventory.json`, verifier `pnpm verify:server-retirement`, va active slice duoc chuyen sang `cng-sr1.1`.
- Da reconcile tiep ngay 2026-04-08 sau khi dong `cng-sr1.1` va claim `cng-sr1.2`; active slice chuyen sang wave SQLite/snapshot/persistence extraction de repoint `server-v4` va tests sang `@kpi/backend-shared/persistence`.
- Da reconcile tiep ngay 2026-04-08 sau khi dong `cng-sr1.2`; wave-2 direct imports vao `server/businessSnapshotSqlite.js`, `server/declarationSnapshotSearch.js`, `server/reportingProjectionSqlite.js`, `server/reportingProjectionStore.js`, `server/sqliteMigrations.js`, va `server/teamRosterSqlite.js` da ve 0, va next ready slice la `cng-sr1.3`.
- Da reconcile tiep ngay 2026-04-08 sau khi land waves `cng-sr1.3..cng-sr1.5`; reporting/auth/runtime helpers da duoc repoint sang `@kpi/backend-shared/*`, direct-import gate `pnpm verify:server-retirement` da ve 0 runtime / 0 test / 0 mapped target, va active slice duoc chuyen sang `cng-sr1.6` de retire test harness dang quarantine qua `packages/backend-shared/src/testing/index.js` truoc khi xoa vat ly `server/`.
- Da reconcile tiep ngay 2026-05-06 sau khi mo epic `cng-0if` cho UX Review program; comprehensive frontend audit hoan tat voi 12 review docs `reviews/ui-ux-2026-05-06/00-index.md..11-component-templates.md` tong ~245KB; plan chia 8 slices uoc luong ~10 dev days, ke them `10-legacy-class-inventory.md` (1979 occurrences across 105 files, top 20 hot files, replacement table chi tiet) va `11-component-templates.md` (sample TSX code starter cho 6 components moi: PageHeader, InfoTooltip, EmptyState, PermissionBanner, ExportDropdown, BulkActionBar, FilterBar); chua start implementation, doc tach roi khoi `cng-sr1.6` lane; agent ke tiep co the claim `cng-0if` va lam theo `07-implementation-plan.md` slice 1 (foundation cleanup) hoac dung `11-component-templates.md` lam starter cho slice 4.
- Da reconcile tiep ngay 2026-11-27 sau khi xong task 0.5 cua spec ui-refresh-2026: khach doc duoc moi trang o che do chi-doc (MST/HQ, To doi, Quy tac, Diem cong tru), moi nut ghi da an, accept-public-viewer-api 39/39, measure-shell 60/60, probe-readonly 5/5; next la task 0.6 checkpoint pha 0.
- Da reconcile tiep ngay 2026-11-27 sau khi xong task 0.6 checkpoint pha 0 cua spec ui-refresh-2026: baseline R10.4 da ghi (1592px o 1920, 2.742.875 byte JS), test:safe:all con 3 fail co san thuoc bead hydration tu commit 7b77b35; next la pha 1 task 1.1 (tokens va font huong C), khuyen nghi mo phien moi.
- Da reconcile tiep ngay 2026-11-27: Lan xac nhan huong di - (1) regression hydration 7b77b35 da co bead cng-7ft6.7 de xu ly sau; (2) mo bead moi cho module gui bao cao qua email/Zalo vi server hien chi luu cau hinh lich, chua co bo gui that; (3) quy tac loi nho sua luon, loi lon mo bead.
- Da reconcile tiep ngay 2026-11-27 sau khi xong task 2.6 cua spec ui-refresh-2026: panel "Viec can xu ly" tren Tong quan bao cao voi assignmentCounts tinh server-side, quyen guest dung spec; mo bead P3 moi cho viec trang import tieu thu focus navigate:tab (missing-staff/missing-team/alerts); next la task 2.7 Theo to doi.
- Open epics hien tai:
  - `cng-sr1` (server retirement program; active slice la `cng-sr1.6`)
  - `cng-0if` (UX Review 2026-05-06; documentation hoan tat, awaiting implementation)
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.1` (Slice 1: Foundation cleanup); da them design tokens, sidebar diet, xoa AppShellWorkflowGuide, fix StatusBadge tokens; typecheck passed; test appShellFrame.test.jsx updated; 5 files changed, 3 files deleted.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.2` (Slice 2: Compact PageHeader); da tao PageHeader + InfoTooltip components, replace hero block trong AppShellFrame, tests pass; 6 files created, 2 files modified.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.3` (Slice 3: SectionHeader info migration); da update SectionHeader API (add info prop, InfoTooltip, console.warn cho description), migrate 11 files tu description sang info; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.4` (Slice 4: Component library batch) - PHAN 1; da tao 6 components moi: EmptyState, PermissionBanner, ExportDropdown, BulkActionBar, LoadingState, FilterBar; skeleton-presets; re-exports; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.4b` (Slice 4 PHAN 2: DataTable extension + tests); da extend DataTable voi selection, sort, editable, error props; tao tests cho 6 components; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.5.1` (Slice 5.1: Dashboard restructure); da refactor AppDashboardLanding.tsx voi PageHeader, compact quick actions, EmptyState; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.5.2` (Slice 5.2: Import Data restructure); da refactor DataImporterShell.jsx voi PageHeader, PermissionBanner, PageTabs (4 tabs); typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.5.3` (Slice 5.3: MST + HQ merge); da tao MstHqContainer.tsx, gop 2 tabs thanh 1, update appShellNavigation.ts va KPICalculator.tsx; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.5.4` (Slice 5.4: Adjustments restructure); da refactor KPIAdjustments.tsx voi PageHeader, PermissionBanner, FilterBar trong tab Danh sach, chuyen Settings thanh dialog; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.5.5` (Slice 5.5: Reports restructure); da refactor ReportViewer.tsx voi PageHeader compact, FilterBar, ExportDropdown; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.1` (Slice 6.1: Teams restructure); da refactor TeamManager.tsx voi PageHeader, PermissionBanner, 2-col layout, internal tabs (Members/Companies/History); typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.2` (Slice 6.2: Rules restructure); da refactor RulesEditor.tsx voi PageHeader, PermissionBanner, 3 main tabs (Active/History/Test); typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.3` (Slice 6.3: Health restructure); da refactor DataHealthDashboard.tsx voi PageHeader, PermissionBanner, 5 tabs (All/Duplicates/Missing/ECUS/Alerts); typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.4` (Slice 6.4: AI restructure); da refactor AIAssistant.tsx voi PageHeader, PermissionBanner; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.5` (Slice 6.5: Accounts restructure); da refactor AccountManager.tsx voi PageHeader; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.6.6` (Slice 6.6: Navigation IA); da update appShellNavigation.ts - health→operations, ai→governance; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.7.2` (Slice 7.2: AuditLog split); da tao cac modules: useAuditLogData.ts, AuditLogShell.tsx, AuditLogFilters.tsx, types.ts; AuditLog.tsx goc van giu lai, da them re-exports; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.7.3` (Slice 7.3: ExportAuditReport polish); da refactor ExportAuditReport.tsx voi PageHeader, meta stats summary; typecheck passed.
- Da reconcile tiep ngay 2026-05-06 sau khi hoan tat `cng-0if.7.4` (Slice 7.4: useEditPermission hook); da tao useEditPermission.ts voi 2 hooks: useEditPermission(tab) va useEditPermissions(tabs[]); typecheck passed.
- Slice 7 (IA reorganization + Audit pages) da HOAN TAT.
- Slice 8.1 (Fix existing failing tests) dang in_progress, da land batch test-stabilization ngay 2026-05-06:
  - Green verified batches: KPIAdjustments (36 pass), KPICalculator (5 pass), reporting* (76 pass), rules* (41 pass), useDataImporterActionGuards (3 pass).
  - Da sua nhom MSTAssignment, KPIAdjustments, KPICalculator, reporting panels, rules editor/persistence, va 1 hook useDataImporterActionGuards theo DOM moi/async flow moi.
  - useDataImporter* batch da xanh `117 pass / 0 fail / 0 unhandled errors` sau khi update async hook actions/AppDialog assertions.
  - 8.2 component tests, 8.3 visual regression, 8.4 a11y, 8.5 performance chua bat dau.
- Highest-priority ready items hien tai:
  - `cng-sr1.6` - server-entrypoint-retirement-and-delete
  - `cng-0if.8` - UX Review Slice 8: Test fixes + visual regression
- Da reconcile tiep ngay 2026-11-26 sau khi dong `cng-fxz` va `cng-40z3` (cung lane v4-save-paths): duong doc hydrate da khoi phuc theo kien truc v3 (bootstrap shared-sync luc dang nhap + refresh theo trang) va nghiem thu trinh duyet Playwright headless 24/24 dat; bon trang luu hien du lieu may chu thay vi mac dinh/rong.

## 2026-12-04 — Spec team-roster-upgrade: task D1 xong (cng-2kqj.14, 805954d)
- Done: nghiem thu API accept-team-roster-api.mjs 29 checks muc 8 design; sua bug that RENAME_TEAM_ACCOUNTS_SQL ($2/$3 -> $1/$2) kem test hoi quy; khoi phuc du lieu demo test sau su co PUT sai shape.
- Verify: accept-team-roster-api.mjs ok: true x2; vitest postgresTeamCommandsStore 14/14.
- Risk: khong con bug da biet; stack test nguyen trang.
- Decision: giu nguyen design - khong phat sinh quyet dinh moi.
- Next: D2 nghiem thu trinh duyet + UI review (can stack UI 4180 chay tren Windows, xem lai muc bao cao trinh duyet trong C2).

## Active Slice

-- cng-rhb9 đã nghiệm thu trên API thử và Docker. Xem Handoff đầu tệp.

-- cng-8eb6. Trợ lý KPI, nghiệm thu hội thoại trên API 5001. Xem Handoff đầu tệp và .kiro/specs/ai-assistant/progress.md.

-- cng-0452 đã đóng. Xem trước toàn tháng 12 trên API thử có 2.722 dòng nguồn, đúng 5 tờ chờ khai chính thức. Số bản ghi tờ khai trước và sau giữ ở 46.295.

-- cng-tjjz đã nghiệm thu trên Docker. Xem Handoff đầu tệp.

-- cng-kv8r đã nghiệm thu khung chi tiết tờ khai trên 4180. Xem Handoff.

-- cng-3nrc đã nghiệm thu chọn đại lý và xem trước KPI trên kpi_cutover. Xem Handoff.

-- cng-1idv đã nghiệm thu đại lý khi nhập, thay đổi vai trò và rà soát KPI trên kpi_cutover.

-- cng-q90s mở hồ sơ trực tiếp từ danh sách đối tác.

-- cng-gqhw đã nghiệm thu hồ sơ đối tác mẫu A và chuyển nhanh trên kpi_cutover.

-- cng-8ru9 nghiệm thu Công cụ và phát hành phần xử lý lệch ECUS.

-- cng-9vu9 đã nghiệm thu bộ lọc xử lý lệch ECUS trên kpi_cutover. Việc tiếp theo cng-xrx3 chờ chốt nghiệp vụ.

-- cng-0yvx đã nghiệm thu trên kpi_cutover. Xem .kiro/specs/mst-commercial-roles/progress.md. Chờ yêu cầu phát hành.

-- cng-4l99 đã nghiệm thu trình duyệt, bàn giao phát hành KPI. Biên bản sau phát hành ở thư mục sao lưu cục bộ.

-- cng-easi đã nghiệm thu trên kho thử. Xem Handoff.

-- cng-tcxa đã đóng sau nghiệm thu kho thử. Xem Handoff.

-- cng-sgaz, cng-ge4k và cng-2k05 đã đóng sau nghiệm thu. Xem Handoff.

-- cng-0tgf và cng-qpst đã đóng sau nghiệm thu trên kho thử. Xem Handoff.

-- cng-9ktz và cng-4amg đã đóng sau nghiệm thu. Xem Handoff đầu tệp.

-- cng-tkoo đã kiểm tra trên kho thử. Xem Handoff đầu tệp.

-- cng-324k đã nghiệm thu ở 4180. Xem Handoff đầu tệp.

-- Đã nghiệm thu cng-ssp6, cng-4lyl và cng-c9u9. Bản thử 4180 đang chạy. Xem Handoff đầu tệp.

-- cng-mfip · Đã nghiệm thu mẫu email và Excel, đã nạp vào môi trường thử. Xem Handoff đầu tệp.

-- cng-nrac · Đã nghiệm thu nút gửi thử báo cáo trên kho thử cách ly. Lan có thể thử với lịch đã lưu trên 4180. Xem Handoff đầu tệp.

-- Đã đóng cng-1zqu sau khi nghiệm thu mục Tài khoản gửi email trong Quản trị. Xem Handoff đầu tệp.

-- Đợt rà soát 25–26/12 đã nghiệm thu trên môi trường thử. Kết quả các phiếu cng-cuex, cng-val2, cng-utkz, cng-tyap, cng-5mny, cng-55ng và các phiếu cùng đợt nằm trong Handoff đầu tệp và docs/review-kpi-2026-12-25.md.

-- Rà soát cng-osy1 đã đóng ngày 25/12/2026. Xem Handoff đầu tệp và docs/review-kpi-2026-12-25.md. Giữ nguyên phiếu trước đó còn đang mở bên dưới.

-- Bead: cng-k93g Tro ly AI pop-up (spec .kiro/specs/ai-assistant)
-- Status: XONG ma, commit 85077bb + push + da cap nhat ban chinh thuc 2026-12-21 (migration 033); cho Lan dan khoa AI that va dung thu. Truoc do: cng-zmtz tab Theo doanh nghiep commit 051f242 + push + da deploy. Truoc do: cng-n46q Dai ly HQ + May tinh commit 9ed565f + da cap nhat ban chinh thuc, cho Lan bam ap dung. Truoc do: cng-uav4 deploy v4 Docker + chuyen du lieu v3 XONG phan ky thuat 2026-12-21. Truoc do: cng-xke4 tab Diem cong tru y tuong B XONG + commit cuc bo (2026-12-21), bead DONG. KHONG PUSH. Truoc do: cng-5ajv XONG + commit cuc bo 21380e3 (2026-12-20), bead DONG. KHONG PUSH. Truoc do: cng-h0te XONG + Lan duyet + commit cuc bo 3749009 (2026-12-20), bead DONG. KHONG PUSH. Truoc do: cng-7ws1 staff-hq-tab XONG + Lan duyet + commit cuc bo 2026-12-20, bead DONG. KHONG PUSH. Tiep: view Theo doanh nghiep. Truoc do: cng-f90v To doi (commit cuc bo 4df9ef5). cng-5vp7 van mo cho Lan thu toc do.
-- Last updated: 2026-12-20
-- Handoff: muc Handoff moi nhat o dau file. Stack test: API 5001, UI 4180, DB postgres host port 25433.

## Previous Active Slice (Task 7.4 v4-production-write-cutover)

-- Bead: spec v4-production-write-cutover / Task 7.4 [CODE — R6.4 completion record] production-cutover completion recorder + acceptance test
-- Title: cutover-completion-recorder
-- Status: done (`tests/server-v4/cutoverCompletionRecorder.test.js` PASS 14 FAIL 0; `pnpm run typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 7.4 [CODE] hoan tat, ADDITIVE hoan toan. Them module MOI `server-v4/src/cutover/completionRecorder.ts` (~420 dong < 800) — ham THUAN, deterministic, KHONG I/O, KHONG doi signature symbol cu. Export `recordCutoverCompletion(input) -> CompletionOutcome` ({recorded:true, record} | {recorded:false, unmet[]}), `reconcileGroupSets`, `isRecorded`, types `CutoverCompletionRecord`/`CompletionRejectReason`/`CompletionUnmetCondition`. Logic (R6.4 + Property 14):
   - Doi chieu DECLARED (plan.rolloutGroups) vs ACTUAL (machine.listGroups): reject `missing-group` (thieu) + `undeclared-group` (du); SHORT-CIRCUIT truoc health/gate vi projectEnvironmentHealth goi machine.stateOf tren moi declared group.
   - Moi declared group phai `postgres-primary` + route `postgres`; con sqlite/dual-write/rollback -> `group-not-postgres-primary`/`group-route-not-postgres`.
   - Env health phai `ready` (tai dung `projectEnvironmentHealth` 6.1) -> else `environment-not-ready`.
   - Final fresh gate phai pass (tai dung `evaluateFreshGate` 6.3) -> map missing/stale/cross-target/blocked/degraded thanh `fresh-gate-not-passed` (giu redacted detail).
   - Record freeze (immutable), lien ket planId/targetEnvironmentId/completedAt/releaseApprover/correlationId + groupRoutes(+transition evidence)/environmentHealth(+snapshotHash)/freshGate(+gateHash+satisfiedEvidenceIds). Empty plan -> `no-declared-groups`. Unmet audit redacted (assertRedactedPayload).
-- Verify: `pnpm run typecheck:server-v4` exit 0; `rtk vitest run tests/server-v4/cutoverCompletionRecorder.test.js` = PASS (14) FAIL (0). CHI code/test cuc bo — KHONG chay `pnpm lint`/`pnpm build` toan repo (tranh timeout), KHONG commit/push, KHONG operator/provisioning, KHONG DB/secret that.
-- Next ready slice: Checkpoint 8 (final release checkpoint) — chi chay sau khi CA 7.3 + 7.4 xong (nay du). Checkpoint 8 la operator/release-owner action (typecheck/lint/build full, PBT 1-13, integration suite, operator evidence, commit/push) — coding agent KHONG thuc hien operator action/commit/push.

### Static blast-radius inventory (Task 7.4 — additive, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/completionRecorder.ts` | new module (additive, pure) | 0 (chua ai import; wiring point cho checkpoint 8) | LOW |
| `tests/server-v4/cutoverCompletionRecorder.test.js` | new test file | 0 | LOW |

Additive -> 0 d=1 broken. Chi *import* contract co san (cutoverControlPlane 1.1, healthProjection 6.1, freshGateEvaluator 6.3, rolloutStateMachine 4.1); khong sua/rename symbol nao.
| `server-v4/src/cutover/freshGateEvaluator.ts` (`evaluateFreshGate`, types) | consumed read-only, khong sua signature | 0 broken | LOW |
| `server-v4/src/cutover/cutoverControlPlane.ts` (`CutoverPlan` type) | import TYPE-only, khong sua | 0 broken | LOW |

Ket luan: 100% additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL; tai dung fresh-gate evaluator 6.3 read-only.

## Previous Active Slice (Task 7.1)

-- Bead: spec v4-production-write-cutover / Task 7.1 [CODE] Wire runtime path (feature/config gates) + final no-fallback validator
-- Title: cutover-runtime-wiring-final-no-fallback-validator
-- Status: done (`tests/server-v4/cutoverRuntime.test.js` PASS 22 FAIL 0; `typecheck:server-v4` exit 0 truoc va sau)
-- Last updated: 2026-05-13
-- Handoff: Task 7.1 [CODE] hoan tat, ADDITIVE hoan toan. Them module MOI `server-v4/src/cutover/cutoverRuntime.ts` (~360 dong < 800) + test `tests/server-v4/cutoverRuntime.test.js`. KHONG sua signature `buildV4App`/`startApiServer`/`createRuntimePersistence`/`resolveServerV4Config` — chi import TYPE tu `config/server-v4-config.ts` va compose cac component thuan da build (RolloutStateMachine/WriteRouter/createRouteTable Task 4.1, projectEnvironmentHealth 6.1, createAlertAdapter 6.1, evaluateFreshGate 6.3, evaluateImporterWriteGuard 5.1). API chinh:
   - `composeCutoverRuntime(input)`: feature gate OFF mac dinh (`cutoverEnabled !== true`) => tra `{enabled:false, reason}` => hanh vi runtime hien tai KHONG doi. Khi ON => wire stateMachine/router/routeTable/alertAdapter + method `projectHealth`/`evaluateGate`/`guardImporterWrite`.
   - `isCutoverRuntimeEnabled` / `parseCutoverEnabledFlag` (parse '1'/'true' -> true, else false).
   - `validateFinalNoFallback(config)`: fail-closed, tra TAT CA violation. Reject MODE_NOT_POSTGRES / LEGACY_SQLITE_FALLBACK_ENABLED / MISSING_POSTGRES_URL / DBFILE_DEMANDED_FOR_PRIMARY.
   - `assertFinalNoFallback({config, groups})`: throw khi CO group `final-postgres-only` ma config con duong ve SQLite; no-op khi khong co group final.
   - `checkSqliteRetirementReady(...)`: REPORT-ONLY, chi phat `retirement-ready`/`not-ready`+unmet; KHONG xoa file/data.
-- Verify: `rtk vitest run tests/server-v4/cutoverRuntime.test.js` = PASS (22) FAIL (0); `pnpm exec vitest run ... --reporter=basic` = 22 passed; `pnpm run typecheck:server-v4` exit 0 (truoc + sau). Chi code/test cuc bo — KHONG commit/push, KHONG operator/provisioning action, KHONG DB/secret that.
-- Next ready slice: Task 7.2 [CODE — Integration] isolated PostgreSQL integration/smoke suite (dung target isolated, khong production target/secret). Optional wiring point: goi `assertFinalNoFallback`/`composeCutoverRuntime` tu `startApiServer`/`buildV4App` khi operator bat feature flag (chua lam — additive, ngoai scope 7.1).

### Static blast-radius inventory (Task 7.1 — additive, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/cutoverRuntime.ts` | new module (additive) | 0 (chua ai import; optional wiring point de mo) | LOW |
| `tests/server-v4/cutoverRuntime.test.js` | new test file | 0 | LOW |
| `config/server-v4-config.ts` (`ServerV4Config`/`ServerV4PersistenceMode`) | import TYPE-only, khong sua | 0 broken | LOW |
| cutover components (rolloutStateMachine/healthProjection/alertAdapter/freshGateEvaluator/declarationMigrationGuard) | consumed read-only, khong sua signature | 0 broken | LOW |

Ket luan: 100% additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL; KHONG doi signature runtime hien co.

## Previous Active Slice (Task 6.6)

-- Bead: spec v4-production-write-cutover / Task 6.6 [CODE — PBT] Property 9 (Fresh gate complete/fresh/fail-closed)
-- Title: cutover-fresh-gate-complete-fresh-fail-closed-pbt-property9
-- Status: done (PBT `freshGateCompleteFreshFailClosed.property.test.js` PASS 4 FAIL 0, numRuns=200 (>100) moi property; `typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 6.6 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/freshGateCompleteFreshFailClosed.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `evaluateFreshGate`/`evaluateGroupGate`/`classifyEntry`/`buildApprovalAudit` + hang `ENVIRONMENT_REQUIRED_KINDS`/`GROUP_REQUIRED_KINDS`/`DECLARATION_REQUIRED_KIND` (freshGateEvaluator.ts Task 6.3) + `createCutoverPlan`/`createRolloutGroup`/`createEvidenceEntry`/`createInMemoryAuditEvidenceStore` (cutoverControlPlane.ts Task 1.1). Fake plan + evidence store thuan, KHONG DB that; timestamp = fc.integer/const ms + new Date(ms).toISOString(); id an toan ([a-z][a-z0-9]{0,7}) de tranh redaction false-positive. Co ORACLE doc lap (`oracleClassify`/`oracleEvaluateKind`/`oracleGroupAuthorized`) tinh lai tu spec, KHONG tai su dung source.
   - 9a (gate ⟺ oracle): sinh 1..4 group unique + declaration flags/group + 0..24 entry spec (kind bat ky trong ca 3 nhom required, status pass/blocked/degraded, plan A/B, target prod/stage, collectedAt bucket fresh/at-start/before-start/future/too-old, group-scoped hoac plan-wide). Entry ngoai scope (plan!=A hoac target!=prod) KHONG append (store scope-keyed) => oracle cung bo qua. Assert: gate.pass ⟺ (co group ∧ moi group authorized theo oracle); moi group authorized + unmet reason set (kind:reason) khop oracle; unmet co groupId+detail redacted; authorizedGroups ⊆ declared; approvalAudit.planId/target/evaluatedAt/authorizedGroups dung; flattened unmet == union.
   - 9b (adverse invalidate): seed full fresh passing set cho 1 group (co/khong declaration) roi INJECT them 1 entry adverse (blocked/degraded) fresh in-scope cho 1 targetKind (env-kind => plan-wide, group-kind => group-scoped). Assert group KHONG authorized va unmet cua dung targetKind mang reason = adverse (adverse thang passing entry cung kind).
   - 9c (classifyEntry ⟺ oracle): entry don qua moi to hop plan/target/status/freshness bucket; `classifyEntry` == `oracleClassify` (precedence cross-plan -> cross-target -> stale (NaN/<=start/future/too-old) -> blocked/degraded -> undefined).
   - 9d (empty plan + redaction): plan 0 group => pass=false, authorizedGroups=[]; `buildApprovalAudit` voi approver chua `password=...` => throw (redaction guard).
   - PBT chay den cung KHONG tim counterexample that -> KHONG cham source `freshGateEvaluator.ts`/`cutoverControlPlane.ts`. Tranh redaction false-positive: chi dung id alnum + detail `note:'ok'`, khong nhet token/secret vao payload.
-- Verify: `rtk vitest run tests/server-v4/freshGateCompleteFreshFailClosed.property.test.js --environment node` = PASS (4) FAIL (0); `pnpm exec vitest run ... --reporter=basic` = 4 passed; `pnpm run typecheck:server-v4` exit 0. Chi code/test cuc bo — KHONG commit/push, KHONG operator/provisioning action, KHONG secret that, output redacted.
-- Next ready slice: Task 7.x wiring (final postgres-only validator, integration/smoke, release gates) — Task 6 wave PBT (6.4/6.5/6.6) da xong.

### Static blast-radius inventory (Task 6.6 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/freshGateCompleteFreshFailClosed.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `freshGateEvaluator.ts` (`evaluateFreshGate`/`evaluateGroupGate`/`classifyEntry`/`buildApprovalAudit` + required-kind consts) | consumed read-only (khong sua signature) | 0 broken |
| `cutoverControlPlane.ts` (`createCutoverPlan`/`createRolloutGroup`/`createEvidenceEntry`/`createInMemoryAuditEvidenceStore`) | consumed read-only | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL.

## Previous Active Slice (Task 6.4)

-- Bead: spec v4-production-write-cutover / Task 6.4 [CODE — PBT] Property 11 (Health projection khong bao ready sai)
-- Title: cutover-health-projection-no-false-ready
-- Status: done (PBT `healthProjectionNoFalseReady.property.test.js` PASS 2 FAIL 0, numRuns=200 (>100) moi property; `typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 6.4 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/healthProjectionNoFalseReady.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `projectGroupHealth`/`projectEnvironmentHealth`/`handleHealthDashboard` (healthProjection.ts Task 6.1) + `RolloutStateMachine`/`routeForState` (Task 4.1) + `createCutoverPlan`/`createRolloutGroup`/`createEvidenceEntry`/`createInMemoryAuditEvidenceStore` (Task 1.1). Fake plan/state machine/evidence store thuan, KHONG DB that; timestamp = fc.integer + new Date(ms).toISOString(); id an toan redaction (chi [a-zA-Z0-9]).
   - Generator: nhieu group (1..5, groupId unique) x moi RolloutState (8 state) x overlayHealth (ready/degraded/blocked) x evidence per kind provisioning/schema/reconciliation (pass/degraded/blocked/missing) x bake (pass/degraded/missing) x guard (missing/allow-ready/off/block).
   - Property 1 (fields + no-false-ready): moi GroupHealthSnapshot co du field bat buoc (persistenceSource, guard/provisioning/schema/reconciliation/freshGate status, bake summary khi co, reason); non-relational route (!= postgres) KHONG BAO GIO ready (chi blocked/degraded); ready ⟹ postgres route AND 3 gating evidence pass AND overlay ready AND bake khong degraded AND guard khong block; input xau (blocked/unknown evidence, overlay blocked, guard block) ⟹ blocked; bake degraded ⟹ khong ready.
   - Property 2 (worst-of + dashboard): env health = worst-of across groups (HEALTH_RANK max); dashboard status 503 ⟺ blocked, nguoc lai 200; body === projectEnvironmentHealth; env ready ⟹ moi group ready + postgres.
   - Triage counterexample: (a) import bug — `routeForState` export tu `rolloutStateMachine.ts` khong phai `cutoverControlPlane.ts` -> sua import test. (b) over-constraint — source cho phep group `ready` khi bake evidence VANG MAT (bake chi fold vao health khi ton tai; freshGateStatus='unknown' la display-only) => bo assert `ready ⟹ freshGateStatus==='pass'` (loi test-logic, KHONG phai counterexample source). Khong sua source.
-- Verify: `rtk vitest run tests/server-v4/healthProjectionNoFalseReady.property.test.js` = PASS 2 / FAIL 0 (exit 0); `pnpm run typecheck:server-v4` exit 0. Chi code/test cuc bo — KHONG commit/push, KHONG operator/provisioning action, KHONG secret that.
-- Next ready slice: Task 6.6 [CODE — PBT] Property 9 (Fresh gate complete/fresh/fail-closed) dung `evaluateFreshGate`/`classifyEntry`; Task 7.x wiring.

### Static blast-radius inventory (Task 6.4 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/healthProjectionNoFalseReady.property.test.js` | new test file (additive) | 0 | LOW |
| `healthProjection.ts` (`projectGroupHealth`/`projectEnvironmentHealth`/`handleHealthDashboard`) | consumed read-only (khong sua signature) | 0 broken |
| `rolloutStateMachine.ts` (`RolloutStateMachine`/`routeForState`) | consumed read-only | 0 broken |
| `cutoverControlPlane.ts` (`createCutoverPlan`/`createRolloutGroup`/`createEvidenceEntry`/`createInMemoryAuditEvidenceStore`) | consumed read-only | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL.

## Previous Active Slice (Task 6.3)

-- Bead: spec v4-production-write-cutover / Task 6.3 [CODE] FreshGateEvaluator kiem completeness/freshness/plan-target match/status cua provisioning/schema/backfill/reconciliation/bake/declaration-guard/V3-isolation/rollback evidence; ghi unmet-condition list / approval audit / authorized groups
-- Title: cutover-fresh-gate-evaluator
-- Status: done (`cutoverFreshGateEvaluator.test.js` PASS 17 FAIL 0; `typecheck:server-v4` exit 0; freshGateEvaluator.ts=427 dong < 800)
-- Last updated: 2026-05-13
-- Handoff: Task 6.3 [CODE] hoan tat, ADDITIVE — KHONG doi signature symbol cu. Them 1 module thuan + 1 test:
   - `server-v4/src/cutover/freshGateEvaluator.ts` (427 dong): tai su dung read-only contracts tu `cutoverControlPlane.ts` (Task 1.1): `CutoverPlan`, `AuditEvidenceStore`, `AuditScopeKey`, `EvidenceLedgerEntry`, `EvidenceKind`, `EvidenceStatus`, `assertRedactedPayload`. Thuan, khong I/O/DB, inject `now` + `maxAgeMs`.
     - `evaluateFreshGate(input)` -> `FreshGateResult` {pass, groups[], authorizedGroups[], unmet[], approvalAudit}. `pass` iff MOI declared group authorized (empty plan => fail-closed). Evidence lay tu `evidenceStore.list({planId,targetEnvironmentId})` (scope-keyed => cross-target set tra ve rong => missing).
     - `evaluateGroupGate(...)` per group: required kinds = ENVIRONMENT_REQUIRED_KINDS (`provisioning`,`schema-migration`,`v3-isolation`,`rollback-plan`) + GROUP_REQUIRED_KINDS (`backfill`,`reconciliation`,`dual-write-bake`) + `declaration-guard` neu group trong `declarationGroupIds`. Group-scoped match qua `payload.details.rolloutGroupId` (entry khong co group detail = environment/plan-wide; anti group-borrow: entry gan group khac bi loai).
     - `classifyEntry(...)` -> UnmetReason|undefined theo thu tu: `cross-plan` -> `cross-target` -> `stale` (collectedAt NaN, <= plan.startedAt, > now (future), hoac now-collectedAt > maxAge) -> `blocked`/`degraded`. Chi entry `pass` + fresh + in-scope moi acceptable.
     - Fail-closed precedence trong `evaluateKind`: (1) bat ky fresh in-scope adverse entry (`blocked`/`degraded`) INVALIDATE group du co passing entry; (2) else LATEST acceptable entry; (3) else reason cua latest applicable (stale/cross-*); (4) khong co entry => `missing`.
     - `buildApprovalAudit(...)` REDACTED: chay `assertRedactedPayload` tren approver/policyVersion/authorizedGroups (throw neu secret). authorizedGroups luon subset declared groups => approval khong cap group ngoai scope.
     - Validation: `maxAgeMs` positive finite; `now` ISO-8601 hop le (throw neu khong).
   Test moi `tests/server-v4/cutoverFreshGateEvaluator.test.js` (17 test, thuan, khong I/O/DB/secret): classifyEntry (4), all-pass (2: full authorize + declaration-guard required), fail-closed (6: missing/stale/cross-target/blocked/adverse-degraded-invalidates/empty-plan), partial+scope (2: partial authorize + anti group-borrow), validation+redaction (3).
-- Verify: `pnpm run typecheck:server-v4` exit 0; `rtk vitest run tests/server-v4/cutoverFreshGateEvaluator.test.js --environment node` = 17 PASS / 0 FAIL. Chi code/test cuc bo — KHONG commit/push, KHONG operator/provisioning action, KHONG secret that, output redacted.
-- Next ready slice: Task 6.6 [CODE — PBT] Property 9 (Fresh gate complete/fresh/fail-closed) dung `evaluateFreshGate`/`classifyEntry`; Task 7.x wiring. Follow-up (deferred): wiring `evaluateFreshGate` vao promotion command surface + invalidate approval cache khi co adverse evidence moi — can bead rieng.

### Static blast-radius inventory (Task 6.3 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/freshGateEvaluator.ts` | new module (additive) | 0 (grep `freshGateEvaluator` = no match truoc khi tao) | LOW |
| `tests/server-v4/cutoverFreshGateEvaluator.test.js` | new test file | 0 | LOW |
| `cutoverControlPlane.ts` (`CutoverPlan`/`AuditEvidenceStore`/`AuditScopeKey`/`EvidenceLedgerEntry`/`EvidenceKind`/`EvidenceStatus`/`assertRedactedPayload`) | consumed read-only (khong sua signature) | 0 broken |
| `healthProjection.ts` (Task 6.1) | KHONG cham (chi tham chieu pattern) | — | 0 broken |

Ket luan: 1 additive module + 1 test -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Evaluator chi doc evidence ledger + tra ket qua thuan; khong doi hanh vi symbol cu, khong route/promote.

## Previous Active Slice (Task 6.5)

-- Bead: spec v4-production-write-cutover / Task 6.5 [CODE — PBT] Property 12 (Rollback dung confirmed route va giu degraded)
-- Title: cutover-rollback-confirmed-route-degraded-pbt-property12
-- Status: done (PBT `rollbackConfirmedRouteDegraded.property.test.js` PASS 2 FAIL 0, numRuns=200 (>100) moi property; `typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 6.5 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/rollbackConfirmedRouteDegraded.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `executeRollback`/`selectConfirmedRoute`/`missingMetadataFields`/`REQUIRED_METADATA_FIELDS` (rollbackCommand.ts Task 6.2) + `RolloutStateMachine` (Task 4.1) + `createCutoverPlan`/`createRolloutGroup`/`createInMemoryAuditEvidenceStore` (cutoverControlPlane.ts Task 1.1). Fake state machine/store thuan, KHONG DB/secret; timestamp = `new Date(ms).toISOString()` tu `fc.integer`. 2 property cho Property 12:
   (12a) accept ⟺ ORACLE doc lap `(missing.length===0 ∧ known ∧ selectConfirmedRoute!==undefined ∧ state===postgres-primary)`. Scenario sinh: 1..3 group, moi group promote-or-not len postgres-primary (thu history), history include/interleave da group (mixed), target groupId known/unknown, metadata mask blank tung field. Assert `result.ok === shouldAccept`. Accept: confirmedRoute === expected (selectConfirmedRoute) === `sqlite` (previousRoute cua promotion cua DUNG group, khong cross-group), previousRoute === `postgres`, state === `rollback-active`, health === `degraded` (khong auto-recover), evidence kind `rollback-plan`/status `degraded` giu actor/approver/reason/incidentId/correlationId + previous/new route + heldHealth=degraded, store nhan dung 1 entry, moi group KHAC khong doi state. Reject: state moi group KHONG doi, code dung theo thu tu gate (missing-metadata -> unknown-group -> no-confirmed-route -> illegal-state), store 0 entry.
   (12b) selectConfirmedRoute khong bao gio cross-group: 2..3 group promote xen ke vao mot mixed history; moi group van resolve dung `sqlite` (chi transition cua group do), group khong khai bao => undefined.
   - PBT chay den cung KHONG tim counterexample that -> KHONG cham source `rollbackCommand.ts`/`rolloutStateMachine.ts`/`cutoverControlPlane.ts`.
-- Verify: `rtk vitest run tests/server-v4/rollbackConfirmedRouteDegraded.property.test.js --environment node` = PASS (2) FAIL (0); `pnpm exec vitest run ... --reporter=basic` xac nhan 2 passed; `pnpm run typecheck:server-v4` = exit 0. Chi code/test cuc bo — KHONG commit/push, KHONG operator/rehearsal action, output redacted. Tranh redaction false-positive: khong assert regex tren evidence, dung metadata co dinh khong chua token secret.
-- Next ready slice: Task 6.3 `FreshGateEvaluator` (in_progress `[-]`, phu thuoc 6.2 rollback evidence) + Task 6.6 [CODE — PBT] Property 9 (fresh gate) + Task 6.4 [CODE — PBT] Property 11 (health projection). Follow-up (deferred): wiring `executeRollback` vao operator command surface — can bead rieng.

### Static blast-radius inventory (Task 6.5 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/rollbackConfirmedRouteDegraded.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `executeRollback`/`selectConfirmedRoute`/`missingMetadataFields`/`REQUIRED_METADATA_FIELDS` (rollbackCommand.ts) | consumed read-only tu test | khong sua signature | 0 broken |
| `RolloutStateMachine` (rolloutStateMachine.ts) | consumed read/mutate qua API cong khai | khong sua signature | 0 broken |
| `createCutoverPlan`/`createRolloutGroup`/`createInMemoryAuditEvidenceStore` (cutoverControlPlane.ts) | consumed read-only | khong sua signature | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source Task 6.2/4.1/1.1 khong bi cham.

## Previous Active Slice (Task 6.2)

-- Bead: spec v4-production-write-cutover / Task 6.2 [CODE] Rollback command/audit chon confirmed route moi nhat cua dung group, yeu cau actor/approver/reason/incident/correlation, atomically chuyen route roi giu `degraded`
-- Title: cutover-rollback-command-and-audit
-- Status: done (`cutoverRollbackCommand.test.js` PASS 12 FAIL 0; `typecheck:server-v4` exit 0; rollbackCommand.ts=~340 dong < 800)
-- Last updated: 2026-05-13
-- Handoff: Task 6.2 [CODE] hoan tat, ADDITIVE — KHONG doi signature symbol cu. Them 1 module thuan + 1 test:
   - `server-v4/src/cutover/rollbackCommand.ts` (~340 dong): tai su dung `RolloutStateMachine.transition/getGroup/routeOf` (Task 4.1), `createRouteTransition`/`AuditEvidenceStore`/`EvidenceLedgerEntry`/`RolloutHealthStatus`/`assertRedactedPayload` (cutoverControlPlane.ts Task 1.1).
     - `executeRollback(machine, input)` -> `RollbackResult` (accepted|rejected). Fail-closed theo thu tu: (1) `missingMetadataFields` — thieu bat ky actor/approver/reason/incidentId/correlationId => reject `missing-metadata`, KHONG cham state machine; (2) group khong khai bao => `unknown-group`; (3) `selectConfirmedRoute` — chon `previousRoute` cua transition moi nhat CUA DUNG group promote len live route (chi duyet history cua group do, anti cross-group), khong co => `no-confirmed-route`; (4) `machine.transition(-> rollback-active)` nem => `illegal-state`. Thanh cong: route chuyen atomically qua state machine, health giu `degraded` (khong auto-recover ready), phat evidence `rollback-plan` REDACTED (group, previous/new route, actor/approver/reason/incident, correlation, timestamp, heldHealth=degraded) va append vao store neu co.
     - Helper phu: `missingMetadataFields`, `selectConfirmedRoute`, `buildRollbackEvidence` (chay `assertRedactedPayload` tren reason => reject secret), `buildConfirmedRouteTransition` (record thuan cho audit export, KHONG mutate machine).
     - Khong reverse-backfill, khong overwrite PostgreSQL, khong SQLite fallback global, khong tu re-promote.
   Test moi `tests/server-v4/cutoverRollbackCommand.test.js` (12 test, thuan, khong I/O/DB/secret): metadata validation (3), selectConfirmedRoute per-group/anti-cross-group (2), happy path atomic+degraded+audit + multi-group correct-group-only (2), fail-closed missing-metadata/unknown-group/no-confirmed-route/illegal-state (4), evidence redaction reject secret (1).
-- Verify: `pnpm run typecheck:server-v4` exit 0; `rtk vitest run tests/server-v4/cutoverRollbackCommand.test.js` = 12 PASS / 0 FAIL. RTK: test chay qua `rtk vitest`; typecheck chay `pnpm run typecheck:server-v4` truc tiep (rtk khong wrap script pnpm nay). Chi code/test cuc bo — KHONG commit/push, KHONG operator/rehearsal action, output redacted.
-- Next ready slice: Task 6.5 [CODE — PBT] Property 12 (Rollback dung confirmed route + giu degraded) dung `executeRollback`/`selectConfirmedRoute`; Task 6.3 `FreshGateEvaluator` (phu thuoc 6.2 rollback evidence). Follow-up (deferred): wiring `executeRollback` vao operator command surface — can bead rieng.

### Static blast-radius inventory (Task 6.2 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/rollbackCommand.ts` | new module (additive) | 0 (grep `rollbackCommand` = no match truoc khi tao) | LOW |
| `tests/server-v4/cutoverRollbackCommand.test.js` | new test file | 0 | LOW |
| `rolloutStateMachine.ts` (`RolloutStateMachine.transition/getGroup/routeOf`) | consumed read/mutate qua API cong khai (khong sua signature) | 0 broken |
| `cutoverControlPlane.ts` (`createRouteTransition`/`AuditEvidenceStore`/`EvidenceLedgerEntry`/`RolloutHealthStatus`/`WriteRoute`/`RouteTransition`/`assertRedactedPayload`) | consumed read-only (khong sua signature) | 0 broken |

Ket luan: 1 additive module + 1 test -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. State machine da enforce `postgres-primary -> rollback-active` + giu `degraded`; rollback command chi orchestrate + audit, khong doi hanh vi symbol cu.

## Previous Active Slice (Task 6.1)

-- Bead: spec v4-production-write-cutover / Task 6.1 [CODE] Health projection/dashboard API + alert adapter cho transition blocked/degraded
-- Title: cutover-health-projection-and-alert-adapter
-- Status: done (`cutoverHealthProjection.test.js` PASS 15 FAIL 0; `typecheck:server-v4` exit 0; healthProjection.ts=469 dong, alertAdapter.ts=203 dong, ca hai < 800)
-- Last updated: 2026-05-13
-- Handoff: Task 6.1 [CODE] hoan tat, ADDITIVE — KHONG cham symbol cu, KHONG doi `buildV4App` signature. Them 2 module thuan + 1 test:
   - `server-v4/src/cutover/healthProjection.ts` (~469 dong): projection READ-ONLY per group/environment.
     - `projectGroupHealth({planId,targetEnvironmentId,group,machine,entries,inputs})` -> `GroupHealthSnapshot`: persistenceSource(=route tu `machine.routeOf`), state, health, guardStatus, provisioning/schema/reconciliation/freshGate status, bake summary, lastEvidenceIds, lastTransition, rollbackAvailable, reason (redacted).
     - `projectEnvironmentHealth(input)` -> `EnvironmentHealthSnapshot`: rollup health = worst across groups; reason liet ke blocked/degraded groups.
     - `handleHealthDashboard(input)` -> `{status,body}` thuan (200 ready/degraded, 503 blocked). Wiring vao express se la module rieng, KHONG doi buildV4App.
     - HEALTH POLICY fail-closed: non-relational source (route !== `postgres`) KHONG BAO GIO `ready` (toi da `degraded`); unknown evidence coverage => blocked; blocked evidence/overlay => blocked. Latest-evidence lookup theo kind + `payload.details.rolloutGroupId` (plan-wide entry khong co group detail cung match).
     - Tai su dung read-only: `RolloutStateMachine`/`routeForState` (rolloutStateMachine.ts Task 4.1), `BakeEvaluation` (bakeEvaluator.ts Task 4.3), `GuardDecision` (declarationMigrationGuard.ts Task 5.1), `AuditEvidenceStore`/`EvidenceLedgerEntry`/`RolloutHealthStatus`/`RouteTransition` (cutoverControlPlane.ts Task 1.1).
   - `server-v4/src/cutover/alertAdapter.ts` (~203 dong): `createAlertAdapter(sink)` — inject `AlertSink` (co `createRecordingAlertSink()` cho test). `onGroupTransition({previous,next,context})` phat `AlertIntent` REDACTED khi transition VAO blocked/degraded (worse health) hoac van blocked/degraded nhung reason doi. Recovery -> ready KHONG alert. `buildAlertIntent` chay `assertRedactedPayload` tren reason (nem neu co secret), throw neu snapshot `ready`. Severity: blocked=critical, degraded=warning. Payload chi group/environment/plan/health/severity/reason/correlationId/evidenceIds/runbookUrl/owner — KHONG secret. Adapter CHI tao intent, KHONG gui ra ngoai.
   Test moi `tests/server-v4/cutoverHealthProjection.test.js` (15 test, thuan, khong I/O/DB/secret): 8 health (non-relational != ready, unknown => blocked, blocked/degraded evidence propagate, guard/rollback/lastTransition surface, env worst-of, dashboard 200/503) + 7 alert (critical/warning, no-alert on recovery, no re-alert khi khong doi, re-alert khi reason doi, reject ready, reject secret reason).
-- Verify: `rtk pnpm run typecheck:server-v4` exit 0; `rtk pnpm exec vitest run tests/server-v4/cutoverHealthProjection.test.js --environment node` = 15 PASS / 0 FAIL. RTK compliance: typecheck+test chay qua `rtk pnpm ...` (wrapper hoat dong tren may nay). Chi code/test cuc bo — KHONG commit/push, KHONG operator action, output redacted.
-- Next ready slice: Task 6.4 [CODE — PBT] Property 11 (Health projection khong bao ready sai) dung `projectGroupHealth`/`projectEnvironmentHealth`; va Task 6.2 rollback command/audit. Follow-up (deferred): wiring `handleHealthDashboard` vao express route module ADDITIVE (khong doi buildV4App) — can bead rieng.

### Static blast-radius inventory (Task 6.1 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/healthProjection.ts` | new module (additive) | 0 (grep `healthProjection` = no match truoc khi tao) | LOW |
| `server-v4/src/cutover/alertAdapter.ts` | new module (additive) | 0 (grep `alertAdapter` = no match) | LOW |
| `tests/server-v4/cutoverHealthProjection.test.js` | new test file | 0 | LOW |
| `rolloutStateMachine.ts` (`RolloutStateMachine`/`routeForState`) | consumed read-only (`.routeOf`/`.stateOf`/`.getGroup`) | khong sua signature | 0 broken |
| `bakeEvaluator.ts` (`BakeEvaluation`) | consumed read-only (import type) | khong sua signature | 0 broken |
| `declarationMigrationGuard.ts` (`GuardDecision`) | consumed read-only (import type) | khong sua signature | 0 broken |
| `cutoverControlPlane.ts` (`AuditEvidenceStore`/`EvidenceLedgerEntry`/`RolloutHealthStatus`/`RouteTransition`/`assertRedactedPayload`) | consumed read-only | khong sua signature | 0 broken |

Ket luan: 2 additive module + 1 test -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. `buildV4App` signature khong doi; wiring dashboard vao express la follow-up co bead rieng.

## Previous Active Slice (Task 4.5)

-- Bead: spec v4-production-write-cutover / Task 4.5 [CODE — PBT] Property 7 (Bake chi pass khi toan bo nguong dat)
-- Title: cutover-bake-pass-all-thresholds-pbt-property7
-- Status: done (PBT `bakeEvaluator.property.test.js` PASS 3 FAIL 0, numRuns=200 (>100) moi property; existing `bakeEvaluator.test.js` khong doi)
-- Last updated: 2026-05-13
-- Handoff: Task 4.5 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/bakeEvaluator.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `aggregateBakeMetrics`/`evaluateBake`/`hasCompleteTelemetry` (Task 4.3, `bakeEvaluator.ts`). Fake data thuan + so lam clock (now = BAKE_START_MS + elapsed), KHONG DB/secret. 3 property cho Property 7:
   (7a) pass ⟺ ORACLE doc lap: sinh events (latency/outcome/telemetry-complete-hay-thieu + occasional other-group), queue depth/age, elapsed duration, va full policy thresholds; oracle tinh lai 12 dieu kien (minDuration/minSampleSize/missingTelemetry==0/errorRatio 2 dich/p95 2 dich/p99 2 dich/mismatchRatio/queueDepth/queueAge) tu chinh `aggregateBakeMetrics`, assert `result.pass === oracle`. Fail-closed coupling: pass => ready+alert=false+0 breach; else degraded+alert=true+>=1 breach. Assert `result.metrics === metrics` (khong fabricate) + khong co field `route` (evaluator KHONG doi route).
   (7b) missing telemetry NEVER pass: policy cuc ky permissive (tat ca bound = MAX/1), nhung co it nhat 1 event broken (drop primary hoac shadow) => `fc.pre(!hasCompleteTelemetry)`, missingTelemetryCount>0, assert pass=false + degraded + breach 'missing-telemetry'.
   (7c) moi dieu kien load-bearing + boundary equality: dung healthy events -> policy khop CHINH XAC tung dieu kien (boundary) => assert PASS (== threshold PASS). Sau do knock out DUNG 1 dieu kien (duration+1 / sample+1 / errorRatio-eps / p95-1 / p99-1 / mismatch-eps / queueDepth-1 / queueAge-1); chi assert fail khi knockout that su tighten duoi observed (guard bang oracle) => pass=false + degraded + alert.
   - Timestamp luon dung `new Date(ms).toISOString()` tu `fc.integer` (tranh flake). Test PASS ngay lan chay dau, KHONG tim thay counterexample that => KHONG cham source `bakeEvaluator.ts`.
-- Verify: `rtk vitest run tests/server-v4/bakeEvaluator.property.test.js --environment node` = PASS (3) FAIL (0); `pnpm exec vitest ... --reporter=verbose` xac nhan 3 tests passed (numRuns=200 moi property). `pnpm run typecheck:server-v4` = FAIL 1 loi PRE-EXISTING trong `server-v4/src/cutover/healthProjection.ts:407` (thieu planId/targetEnvironmentId — thuoc Task 6.1 in-progress `[-]`, KHONG thuoc slice nay; file .property.test.js la JS khong bi tsconfig.server-v4.json compile va khong the gay loi .ts). Loi nay KHONG phai regression cua Task 4.5 -> can bead follow-up cho Task 6.1.
   RTK compliance: `rtk --version` OK (0.37.2); `rtk vitest run` + `rtk git status` chay OK. Verbose reporter + typecheck chay bang pnpm truc tiep (rtk khong wrap 2 lenh nay tren may nay).
-- Next ready slice: Task 6.x wave (health/alert/rollback/fresh-gate) va cac PBT wave 6; hoac fix pre-existing typecheck error o `healthProjection.ts` (Task 6.1).

### Static blast-radius inventory (Task 4.5 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/bakeEvaluator.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `aggregateBakeMetrics`/`evaluateBake`/`hasCompleteTelemetry` (bakeEvaluator.ts) | consumed read-only tu test | khong sua signature | 0 broken |
| `bakeEvaluator.ts` / `dualWriteCoordinator.ts` types | KHONG cham | — | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source `bakeEvaluator.ts` khong bi cham.

## Previous Active Slice (Task 5.2)

-- Bead: spec v4-production-write-cutover / Task 5.2 [CODE — PBT] Property 10 (Declaration chi route khi guard day du)
-- Title: cutover-declaration-guard-routing-pbt-property10
-- Status: done (PBT `declarationGuardRouting.property.test.js` PASS 2 FAIL 0, numRuns=200 (>100) moi property; `typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 5.2 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/declarationGuardRouting.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `evaluateImporterWriteGuard`/`assertImporterWriteAllowed`/`DeclarationMigrationGuardError` (declarationMigrationGuard.ts) + `createDeclarationCutoverPolicy`/`findMigratedMarker`/`policyCoversOperation`/`canonicalizeScopeKey` (declarationCutoverPolicy.ts) + `createInMemoryAuditEvidenceStore` (cutoverControlPlane.ts). Fake in-memory audit store + fake importer store thuan, KHONG DB/secret that. 2 property cho Property 10:
   (10a) readiness IFF (policy approved present) AND (guardMode === 'block-migrated'); policy null => not ready.
   (10b) Ma tran quyet dinh guard tren request da dang, sinh: guardMode off/block-migrated (hoac undefined = policy missing), effectiveOperations, migratedMarkers voi scopeKind da dang + scopeKey bien the hoa/thuong/space, request operation trong/ngoai scope, scopeCandidate trung marker (dung raw key da dang) hoac token la. Dung ORACLE doc lap (policyCoversOperation + findMigratedMarker) de tinh expected: policy missing => block/blocked-policy-missing/blocked; op ngoai scope => block/blocked-operation-out-of-scope/blocked; guard off => allow/allowed-guard-off/degraded (van ghi provenance); block-migrated + marker match => block/blocked-migrated-scope/blocked; else allow/allowed-not-migrated/ready. Assert outcome+reasonCode+health+matchedMarker; evidence kind=declaration-guard, redacted, correlationId/reasonCode/operation/rolloutGroupId/policyVersion/guardMode dung; audit store nhan dung 1 entry. Migrated resolve CHI tu policy (canonicalize) — bien the hoa/thuong/space van khop. `assertImporterWriteAllowed` THROW `DeclarationMigrationGuardError` khi block => fake `commitImportedDeclarations` writes==0 (fail-closed truoc SQLite write); allow => writes==1. Redaction: raw scopeKey (>=3 ky tu, tru RESERVED_TOKENS) khong xuat hien verbatim trong evidence.payload serialized (tranh false-positive khi giá tri generated trung field name/reason code/literal enum).
   - PBT chay den cung KHONG tim counterexample thuc su; khong sua source. Source `declarationMigrationGuard.ts`/`declarationCutoverPolicy.ts`/`cutoverControlPlane.ts` GIU NGUYEN.
-- Verify: `rtk vitest run tests/server-v4/declarationGuardRouting.property.test.js --environment node` = PASS (2) FAIL (0); `pnpm exec vitest run ...` xac nhan lai = 2 passed; `pnpm run typecheck:server-v4` = exit 0. RTK compliance: rtk 0.37.2 co tren PATH, `rtk vitest run` chay OK; fallback `pnpm exec` de doc counts ro rang.
-- Next ready slice: Task 6.x wave (health/alert/rollback/fresh-gate) va cac PBT wave 6 (6.4 Property 11, 6.5 Property 12, 6.6 Property 9). Follow-up deferred (co tu Task 5.1, chua co bead): wiring `assertImporterWriteAllowed` vao `DeclarationsImportService.commitEcusImport` truoc `store.commitImportedDeclarations(...)` — doi hanh vi importer, can bead rieng + cap nhat d=1 callers/tests.

### Static blast-radius inventory (Task 5.2 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/declarationGuardRouting.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `evaluateImporterWriteGuard`/`assertImporterWriteAllowed`/`DeclarationMigrationGuardError` (declarationMigrationGuard.ts) | consumed read-only tu test | khong sua symbol | 0 broken |
| `createDeclarationCutoverPolicy`/`findMigratedMarker`/`policyCoversOperation`/`canonicalizeScopeKey` (declarationCutoverPolicy.ts) | consumed read-only | khong sua symbol | 0 broken |
| `createInMemoryAuditEvidenceStore` (cutoverControlPlane.ts) | consumed read-only | khong sua symbol | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source Task 5.1/control-plane khong bi cham.

## Previous Active Slice (Task 5.1)

-- Bead: spec v4-production-write-cutover / Task 5.1 [CODE] DeclarationCutoverPolicy versioned/approved + DeclarationMigrationGuard truoc moi SQLite importer write
-- Title: declaration-cutover-policy-and-migration-guard
-- Status: done (`declarationsWriteCutover.test.js` PASS 20 FAIL 0 (3 cu + 17 moi); `typecheck:server-v4` exit 0; 2 module moi 254+293 dong < 800)
-- Last updated: 2026-05-13
-- Handoff: Task 5.1 [CODE] hoan tat, ADDITIVE — KHONG cham `declarationsImportService.ts`. Them 2 module thuan:
   - `server-v4/src/cutover/declarationCutoverPolicy.ts` (~254 dong): `createDeclarationCutoverPolicy(...)` validate + deep-freeze (policyVersion/planId/target/rolloutGroupId/approvedBy/approvedAt/guardMode/effectiveOperations/migratedMarkers); guardMode `off|block-migrated`; reject invalid guardMode/scopeKind, empty field, duplicate marker/operation. Lookup `findMigratedMarker(policy, candidates)` + `policyCoversOperation` — resolve migrated marker CHI tu policy da duyet, canonicalize scopeKey (trim+lowercase). KHONG tin scope client tu khai.
   - `server-v4/src/cutover/declarationMigrationGuard.ts` (~293 dong): `evaluateImporterWriteGuard(...)` + `assertImporterWriteAllowed(...)` (throw `DeclarationMigrationGuardError` khi block, chan truoc SQLite store call). Reason codes: allowed-not-migrated / allowed-guard-off / blocked-migrated-scope / blocked-policy-missing / blocked-operation-out-of-scope. block-migrated + marker match => block (fail-closed, health blocked) + evidence redacted; off => allow nhung van ghi provenance (health degraded); policy missing / op out-of-scope => blocked. Tai su dung `createEvidenceEntry`/`AuditEvidenceStore`/`EvidenceLedgerEntry`/`EvidenceStatus`/`RolloutHealthStatus` (cutoverControlPlane.ts, kind='declaration-guard'); audit chua group/operation/correlationId/migratedMarkerReference/policyVersion/guardMode/reasonCode.
   Test gop vao `tests/server-v4/declarationsWriteCutover.test.js` (theo yeu cau user, khong tao file moi): 17 test moi gom positive/negative importer fixtures chung minh migrated record bi tu choi TRUOC khi fake `commitImportedDeclarations` duoc goi.
-- Verify: `rtk pnpm run typecheck:server-v4` exit 0; `rtk pnpm exec vitest run tests/server-v4/declarationsWriteCutover.test.js` = 20 PASS / 0 FAIL. RTK compliance: typecheck+test chay qua `rtk pnpm ...`.
-- Next ready slice: Task 5.2 [CODE — PBT] Property 10 (Declaration chi route khi guard day du) dung `evaluateImporterWriteGuard`/`createDeclarationCutoverPolicy`. Follow-up (deferred, ngoai scope slice nay): wiring `assertImporterWriteAllowed` vao `DeclarationsImportService.commitEcusImport` truoc `store.commitImportedDeclarations(...)` — se doi hanh vi importer, can bead rieng + cap nhat d=1 callers/tests.

### Static blast-radius inventory (Task 5.1 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/declarationCutoverPolicy.ts` | new module (additive) | 0 (grep = no match truoc khi tao) | LOW |
| `server-v4/src/cutover/declarationMigrationGuard.ts` | new module (additive) | 0 | LOW |
| test gop vao `tests/server-v4/declarationsWriteCutover.test.js` | test append | 0 | LOW |
| `cutoverControlPlane.ts` symbols (createEvidenceEntry/AuditEvidenceStore/EvidenceLedgerEntry/EvidenceStatus/RolloutHealthStatus) | consumed read-only | khong sua signature | 0 broken |
| `declarationsImportService.commitEcusImport` | KHONG sua (guard la module goi truoc store, wiring deferred) | d=1: DeclarationsImportJobService, DeclarationsController + wiring declarationsRoutes/legacyCompatRoutes; tests declarationsImportSuffixMerge/declarationSuffixHelpers/ecusSyncActivityLog | 0 broken (khong doi signature) |

Ket luan: 2 additive module + test append -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Importer signature giu nguyen; wiring la follow-up co bead rieng.

## Previous Active Slice (Task 4.3)

-- Bead: spec v4-production-write-cutover / Task 4.3 [CODE] Journal/metric aggregation + bake evaluator theo group/environment
-- Title: cutover-bake-metric-aggregation-and-evaluator
-- Status: done (`bakeEvaluator.test.js` PASS 24 FAIL 0; `typecheck:server-v4` exit 0; module 508 dong < 800)
-- Last updated: 2026-05-13
-- Handoff: Task 4.3 [CODE] hoan tat, ADDITIVE. Them module `server-v4/src/cutover/bakeEvaluator.ts` (508 dong) + test `tests/server-v4/bakeEvaluator.test.js` (24 tests, thuan, fake clock = so, KHONG I/O/DB/secret). Tai su dung read-only: `DualWriteJournalEvent`/`DestinationProvenance`/`BoundedRepairQueue`/`WriteDestination` (dualWriteCoordinator.ts Task 4.2), `EvidenceLedgerEntry`/`RolloutHealthStatus`/`createEvidenceEntry`/`AuditEvidenceStore` (cutoverControlPlane.ts). KHONG doi signature symbol cu.
   Exports chinh:
   - `percentile(values,p)` nearest-rank deterministic; `latencyPercentiles` p50/p95/p99.
   - `hasCompleteTelemetry(event)`: telemetry day du iff ca 2 provenance co outcome hop le + latency finite>=0 + attempts>=1 + timestamp + queueState.
   - `aggregateBakeMetrics(input)` -> `BakeMetrics`: per-destination sampleCount/errorCount/errorRatio/retryExhaustion + p50/p95/p99; mismatchCount/ratio (chi so sanh khi CA HAI dich success); queueDepth + oldestAge (tu BoundedRepairQueue hoac explicit); missingTelemetryCount (loai khoi sample nhung dem rieng); elapsedMs = now - bakeStartedAt.
   - `evaluateBake(metrics,policy)` -> `BakeEvaluation`: FAIL-CLOSED. Pass=ready CHI khi du minDuration, du minSampleSize, missingTelemetry==0, error/latency(p95,p99)/mismatch <= threshold, queue depth/age <= bound. Threshold la INCLUSIVE upper bound (== threshold => PASS). Bat ky breach => `degraded` + alert=true. Missing telemetry KHONG bao gio pass. Evaluator KHONG doi route.
   - `runBakeEvaluation(config)`: aggregate+evaluate+phat `dual-write-bake` evidence (status pass|degraded), append vao AuditEvidenceStore neu co; van khong routing.
-- Verify: `pnpm run typecheck:server-v4` exit 0; `pnpm exec vitest run tests/server-v4/bakeEvaluator.test.js --environment node` = 24 PASS / 0 FAIL. Full `tests/server-v4` = 527 PASS / 2 FAIL — 2 fail o `reconciliationDiscrepancyDetection.property.test.js` (Task 3.3/3.5, KHONG import bakeEvaluator/dualWriteCoordinator), la PRE-EXISTING flake (fast-check sinh business field ten literal `name` cham voi negative-assert tren chuoi 'name'); KHONG phai regression cua slice nay -> can bead follow-up. (rtk 0.37.2 co tren PATH nhung wrappers grep/ls/read fallback rg khong co; typecheck/test chay bang pnpm truc tiep.)
-- Next ready slice: Task 4.5 [CODE — PBT] Property 7 (Bake chi pass khi toan bo nguong dat) dung `evaluateBake`/`aggregateBakeMetrics`; va Task 4.4 [CODE — PBT] Property 6 (dual-write journal) neu chua co.

### Static blast-radius inventory (Task 4.3 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/cutover/bakeEvaluator.ts` | new module (additive) | 0 (grep `bakeEvaluator` = no match truoc khi tao) | LOW |
| `tests/server-v4/bakeEvaluator.test.js` | new test file | 0 | LOW |
| `dualWriteCoordinator.ts` symbols (DualWriteJournalEvent/DestinationProvenance/BoundedRepairQueue/WriteDestination) | consumed read-only (import type + `.depth`/`.oldestAgeMs`) | khong sua signature | 0 broken |
| `cutoverControlPlane.ts` symbols (EvidenceLedgerEntry/RolloutHealthStatus/createEvidenceEntry/AuditEvidenceStore) | consumed read-only | khong sua signature | 0 broken |

Ket luan: additive module + test -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source Task 4.1/4.2 khong bi cham.

## Previous Active Slice (Task 4.6)

-- Bead: spec v4-production-write-cutover / Task 4.6 [CODE — PBT] Property 8 (Transition route có audit và PostgreSQL primary)
-- Title: cutover-transition-route-audit-postgres-primary-pbt-property8
-- Status: done (PBT `transitionRouteAuditPostgresPrimary.property.test.js` PASS 4 FAIL 0, numRuns=200 (>100) moi property; `typecheck:server-v4` exit 0)
-- Last updated: 2026-05-13
-- Handoff: Task 4.6 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/transitionRouteAuditPostgresPrimary.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `RolloutStateMachine` + `WriteRouter` + `createRouteTable` (Task 4.1, `rolloutStateMachine.ts`) + contracts (`createRouteTransition`/`createCutoverPlan`/`createRolloutGroup`, `cutoverControlPlane.ts`). Fake store spies thuan, KHONG DB/secret that. 4 property cho Property 8:
   (8a) Moi transition HOP LE (theo LEGAL_TRANSITIONS, path planned->target) tao `RouteTransition` audit DAY DU: planId/targetEnvironmentId/groupId/previousRoute/newRoute/approver/effectiveAt/correlationId; previousRoute==routeForState(before), newRoute==routeForState(step); state cap nhat dung.
   (8b) Transition TRAI PHEP (fc.pre(!isLegalTransition)) bi tu choi (throw), state KHONG doi, khong audit.
   (8c) Group o `postgres-primary` => `WriteRouter.resolve` route `postgres`; dispatch qua store spies chi goi postgres store, SQLite store call == 0 (KHONG fallback ngam). Route luon == routeForState(state). Anti-spoof cung: request kem `group` gia mao cho cung ket qua voi request khong kem group; groupId resolve chi tu route table.
   (8d) Coverage unknown (module ngoai route table) => `blocked`, khong goi store nao.
   - Trong luc chay gap 1 failure (seed dau): `fc.date(...).map(d=>d.toISOString())` nem `RangeError: Invalid time value` tai bien (hanh vi fast-check v4). Da xac dinh LOI GENERATOR/TEST (khong phai loi source): thay bang `fc.integer({min:Date.parse(...),max:Date.parse(...)}).map(ms=>new Date(ms).toISOString())`. Source `rolloutStateMachine.ts`/`cutoverControlPlane.ts` GIU NGUYEN.
-- Verify: `pnpm exec vitest run tests/server-v4/transitionRouteAuditPostgresPrimary.property.test.js --environment node` = PASS (4) FAIL (0); `pnpm run typecheck:server-v4` = exit 0. (Luu y: rtk wrappers grep/ls/read fallback rg/unix binaries khong co tren PATH may nay; da dung dedicated tools + pnpm truc tiep.)
-- Next ready slice: Task 4.2 [CODE] `DualWriteCoordinator` (state dual-write-baking) va cac PBT wave 4 con lai (4.4 Property 6, 4.5 Property 7) khi 4.2/4.3 ready.

### Static blast-radius inventory (Task 4.6 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/transitionRouteAuditPostgresPrimary.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `RolloutStateMachine`/`WriteRouter`/`createRouteTable`/`isLegalTransition`/`routeForState` (rolloutStateMachine.ts) | consumed read-only tu test | khong sua symbol | 0 broken |
| `createCutoverPlan`/`createRolloutGroup`/`createRouteTransition` (cutoverControlPlane.ts) | consumed read-only | khong sua symbol | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source `rolloutStateMachine.ts`/`cutoverControlPlane.ts` khong bi cham.

## Previous Active Slice (Task 3.5)

-- Bead: spec v4-production-write-cutover / Task 3.5 [CODE — PBT] Property 5 (Reconciliation phát hiện mọi sai khác trong scope)
-- Title: cutover-reconciliation-discrepancy-detection-pbt-property5
-- Status: done (PBT `reconciliationDiscrepancyDetection.property.test.js` PASS 2 FAIL 0, main property numRuns=200 (>100))
-- Last updated: 2026-05-13
-- Handoff: Task 3.5 [CODE — PBT] hoan tat, TEST-ONLY ADDITIVE. Them file `tests/server-v4/reconciliationDiscrepancyDetection.property.test.js` dung fast-check (^4.8.0), numRuns=200, tren `createReconciliationReporter` (Task 3.3) + `DataMigrationManifest` (Task 3.1). Fake in-memory `DatasetRowReader`, KHONG DB/secret that. Bat bien Property 5:
   - Sinh base rows (unique id) + mutation plan co kiem soat (missing/extra/duplicate-source/duplicate-dest/field-change) => tinh EXACT expected count moi loai discrepancy; assert reporter phat hien dung LOAI + dung SO LUONG (missing-key/extra-key/duplicate-key-source|destination/field-mismatch).
   - Clean IFF khong mutation nao ap dung => status `clean` + health `ready`; bat ky mismatch => status/health `blocked` + dataset.status `blocked`.
   - Traceability: moi discrepancy giu keyFingerprint; field-mismatch giu field name + source/dest value fingerprint khac nhau.
   - Redaction: raw id (>=3 ky tu) / raw name (>=4 ky tu) KHONG xuat hien verbatim trong discrepancies serialized.
   - Freshness: moi run tao runId + evidenceId moi; test thu 2 chung minh re-run cung scenario -> runId/evidenceId khac nhau (khong tai dung report cu).
   - Trong luc chay gap 1 counterexample (seed -455952388): expected.duplicateKeyCount dem theo SO ROW nhan doi thay vi SO KEY distinct — reporter dem 1 entry / duplicated KEY. Da xac dinh LOI GENERATOR/TEST (khong phai loi source): sua generator dupDest de moi key chi duplicate toi da 1 lan (Set `dupDestSeen`), giu dupSource distinct san. Source `reconciliationReporter.ts` GIU NGUYEN.
-- Verify: `rtk vitest run tests/server-v4/reconciliationDiscrepancyDetection.property.test.js --environment node` = PASS (2) FAIL (0). `rtk pnpm run typecheck:server-v4` = FAIL 1 loi PRE-EXISTING trong `server-v4/src/cutover/rolloutStateMachine.ts:40` (import `.ts` extension, thuoc Task 4.1 in-progress `[-]`, KHONG thuoc slice nay; file .test.js khong bi tsconfig.server-v4.json compile).
-- Next ready slice: Task 4.x wave (routing/dual-write/bake) sau khi Task 4.1 rolloutStateMachine on dinh; hoac tiep tuc cac PBT wave 4 (4.4–4.6).

### Static blast-radius inventory (Task 3.5 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/reconciliationDiscrepancyDetection.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `createReconciliationReporter`/types (reconciliationReporter.ts) | consumed read-only tu test | khong sua symbol | 0 broken |
| `createDataMigrationManifest`/`createManifestDataset`/`createSourceSnapshot` (dataMigrationManifest.ts) | consumed read-only | khong sua symbol | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source reporter/manifest khong bi cham.

## Previous Active Slice (Task 3.2)

-- Bead: spec v4-production-write-cutover / Task 3.2 [CODE] Production cutover backfill runner (WRAP dataMigrator)
-- Title: cutover-production-backfill-runner
-- Status: done (typecheck:server-v4 exit 0; `productionBackfillRunner.test.js` PASS 9 FAIL 0; regression `dataMigrator.test.js` PASS 19 FAIL 0)
-- Last updated: 2026-05-13
-- Handoff: Task 3.2 [CODE] hoan tat, ADDITIVE (WRAP). Them module moi `server-v4/src/migration/productionBackfillRunner.ts` (~560 dong) + test `tests/server-v4/productionBackfillRunner.test.js` (9 test). KHONG doi signature `createDataMigrator`/`DataMigrator` trong `dataMigrator.ts`.
   - `createProductionBackfillRunner(deps)`: chi migrate dataset trong allowlist cua `DataMigrationManifest` (Task 3.1); dung `assertManifestMatchesPlan` fail-closed cho plan/snapshot/schema binding. KHONG discovery, KHONG drop/recreate table.
   - Plan/dataset lock (`createInMemoryBackfillLock`, key = planId::snapshotId::destSchemaVersion) => concurrent backfill nem `BackfillLockError`.
   - Idempotent batch: upsert theo manifest keys (`INSERT ... ON CONFLICT (<dest keys>) DO UPDATE`); `batchId` deterministic tu keys; batch counters (source/dest/success/failure/retries/correlationId). Re-run khong nhan doi row.
   - Bounded retry (default 2) => het retry thi `blocked` + bao toan failure evidence; KHONG rollback destructive tren target.
   - Checkpoint table `_cutover_backfill_checkpoint` PRIMARY KEY (plan_id, snapshot_id, destination_schema_version); resume chi cung binding (`CheckpointBindingError` neu khong khop / thieu). Fresh run tren checkpoint da ton tai bi tu choi fail-closed (yeu cau resume:true).
   - Evidence counters qua `createEvidenceEntry` kind `backfill` (redacted; checksum -> fingerprint) append vao `AuditEvidenceStore`.
   - Blast radius (static): dataMigrator symbols chi co 4 TEST callers, 0 runtime d=1 => WRAP chon, 0 WILL-BREAK.
-- Verify: `rtk pnpm run typecheck:server-v4` = exit 0; `rtk pnpm exec vitest run tests/server-v4/productionBackfillRunner.test.js --environment node` = PASS (9) FAIL (0); `dataMigrator.test.js` PASS (19) FAIL (0).
-- Next ready slice: Task 3.3 [CODE] reconciliation reporter theo dataset/partition (dependency 3.1, 3.2 da xong).

## Previous Active Slice (Task 2.5)

-- Bead: spec v4-production-write-cutover / Task 2.5 [CODE — PBT] Property 3 (migration ordered + metadata + schema gate)
-- Title: cutover-schema-migration-gate-pbt-property3
-- Status: done (typecheck:server-v4 exit 0; PBT `schemaMigrationGate.property.test.js` PASS 5 FAIL 0, 5 property x numRuns>=200)
-- Last updated: 2026-05-13
-- Handoff: Task 2.5 [CODE — PBT] hoan tat, test-only additive. Them file `tests/server-v4/schemaMigrationGate.property.test.js` dung fast-check (^4.8.0), numRuns=200 (>100), tren API Task 2.2 (`schemaMigrationGate.ts`). 5 property cho Property 3:
   (3a) well-formed manifest + fully-applied metadata => `allowsDataMigration=true`, health `ready`, probe compatible, actual==required; moi migration co metadata day du (version/name/checksum/executor fingerprint/result/schemaVersionAfter); evidence redacted (khong lo raw SQL/executor/secret, chi fingerprint).
   (3b) knock-out tung migration: drop-one / checksum-mismatch / rolled-back / gap => probe incompatible + `blocked`, actualVersion != requiredVersion, gate dong (`allowsDataMigration=false`), evidence redacted.
   (3c) store minimum > applied version => `store-minimum-not-met` => blocked du migration hoan hao.
   (3d) migration evidence result=failure => gate dong du probe compatible.
   (3e) evidence records co version trung/non-ascending => not ordered => blocked (khong dung store de tranh duplicate evidenceId — hanh vi store-reject la dung).
   - Trong luc chay gap 1 counterexample o 3e: dung `store` voi 2 record cung version tao trung `evidenceId` -> store immutable reject (dung thiet ke). Da xac dinh la LOI TEST (khong phai loi source): bo `store` cho case ordering-violation; source `schemaMigrationGate.ts` GIU NGUYEN.
-- Verify: `rtk pnpm run typecheck:server-v4` = exit 0; `rtk vitest run tests/server-v4/schemaMigrationGate.property.test.js --environment node` = PASS (5) FAIL (0).
-- Next ready slice: Task 2.6 [CODE — PBT] Property 13 (da co API isolation) hoac wave 3 (3.1+).

### Static blast-radius inventory (Task 2.5 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/server-v4/schemaMigrationGate.property.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `buildRuntimeSchemaManifest`/`probeSchemaVersion`/`createMigrationEvidenceRecord`/`toMigrationEvidenceEntry`/`evaluateSchemaMigrationGate` | consumed read-only tu test | khong sua symbol | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Source `schemaMigrationGate.ts` khong bi cham.

## Previous Active Slice (Task 2.2)

-- Bead: spec v4-production-write-cutover / Task 2.2 (schema manifest + migration evidence adapter + read-only schema probe)
-- Title: cutover-schema-migration-gate
-- Status: done (typecheck:server-v4 exit 0; PBT/unit `schemaMigrationGate.test.js` PASS 18 FAIL 0)
-- Last updated: 2026-05-13
-- Handoff: Task 2.2 [CODE] hoan tat, ADDITIVE. Them module moi `server-v4/src/migration/schemaMigrationGate.ts` (~430 dong) + test `tests/server-v4/schemaMigrationGate.test.js` (18 test). KHONG doi signature symbol nao trong `migrationEngine.ts`.
   - `buildRuntimeSchemaManifest` / `RuntimeSchemaManifest`: ordered required migrations (version+name+checksum) + per-store minimumSchemaVersion; sort ascending; reject duplicate version.
   - `probeSchemaVersion` / `probeSchemaVersionFromEngine`: READ-ONLY. Chi doc `MigrationEngine.getApplied()` (khong applyPending/rollback). So sanh required vs actual; fail-closed cho: missing-required-migration, checksum-mismatch, version-gap (migration cao khong che duoc lo thap), rolled-back-required-migration, store-minimum-not-met. Mismatch => `blocked`.
   - Migration evidence adapter: `createMigrationEvidenceRecord` (fingerprint executor identity + log reference, khong luu raw), `toMigrationEvidenceEntry` / `toSchemaProbeEvidenceEntry` dung `createEvidenceEntry` kind `schema-migration` cua cutoverControlPlane.ts (tai su dung redaction/evidence contracts). Failure/mismatch => status `blocked`.
   - `evaluateSchemaMigrationGate`: fail-closed, cho `allowsDataMigration` chi khi ordered + moi migration success + probe compatible; append evidence vao AuditEvidenceStore neu co.
-- Verify: `rtk pnpm run typecheck:server-v4` = exit 0; `rtk pnpm exec vitest run tests/server-v4/schemaMigrationGate.test.js --environment node` = PASS 18 FAIL 0.
-- Next ready slice: Task 2.5 [CODE — PBT] Property 3 (migration ordered + metadata + schema gate) — nay da co API (`schemaMigrationGate.ts`) san sang de viet PBT >=100 iterations.

### Static blast-radius inventory (Task 2.2 — static, GitNexus offline)

| Thay doi | Loai | d=1 callers | Risk |
|---|---|---|---|
| `server-v4/src/migration/schemaMigrationGate.ts` | new module (additive) | 0 (chua ai import) | LOW |
| `MigrationEngine`/`MigrationMetadata`/`MigrationFile` (migrationEngine.ts) | consumed read-only (type import + `getApplied`) | khong sua symbol | 0 broken |
| `createEvidenceEntry`/`fingerprint`/contracts (cutoverControlPlane.ts) | consumed read-only | khong sua symbol | 0 broken |

Ket luan: additive-only, khong doi signature symbol cu -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. Probe read-only, khong mutate DB.

### Checkpoint: Task 2.4 (PBT Property 2)
-- Status: done (3 property xanh; PBT file PASS 3 FAIL 0; full readiness suite PASS 19 FAIL 0; eslint xanh)
-- Last updated: 2026-05-13
-- Handoff: Task 2.4 [CODE — PBT] hoan tat. Them file test-only `tests/appsApiPostgresReadinessProperty.test.js` dung fast-check (^4.8.0) tren API `evaluatePostgresReadiness` / `assertPostgresReady` (`apps/api/src/postgresReadiness.js`, Task 2.1). 3 property:
   (1) ready IFF moi chieu pass; bat ky chieu fail -> `blocked` + `assertPostgresReady` throw /fail-closed/ + evidence.status=blocked + `details.failedChecks` giu ten cac check fail (evidence duoc giu). numRuns=300.
   (2) evidence khong bao gio lo raw secret (`hunter2-super-secret`), raw URL, hay host `db.internal` voi MOI to hop chieu. numRuns=300.
   (3) knock-out tung chieu don le (mode/secret/connection/tls/connectivity/leastPrivilege) tu baseline all-pass -> luon blocked + throw, chung minh moi chieu deu load-bearing. numRuns=200.
   - Generator chi sinh config HOP LE o config-layer (resolveApiRuntimeConfig khong throw): fail mode = `sqlite-dual-write`; fail tls = insecure-but-valid (`disable`/`allow`/`prefer`); fail secret/connection = omit field; connectivity/leastPrivilege = constantFrom(verified|failed|not-verified). Bao phu TLS/secret/network(connectivity)/privilege/connectionTarget/mode failures theo yeu cau.
   - Khong tim thay counterexample; KHONG sua code nguon (`postgresReadiness.js` giu nguyen).
-- Verify: `rtk vitest run tests/appsApiPostgresReadinessProperty.test.js --environment node` = PASS (3) FAIL (0); chay kem `tests/appsApiPostgresReadiness.test.js` = PASS (19) FAIL (0); `pnpm exec eslint tests/appsApiPostgresReadinessProperty.test.js` = exit 0.
-- Next ready slice: Task 2.5 [CODE — PBT] Property 3 (migration ordered + metadata + schema gate) khi wave 2.2 ready.

### Static blast-radius inventory (GitNexus offline — static inventory theo cho phep user)

| Thay doi (Task 2.4) | Loai | d=1 callers | Risk |
|---|---|---|---|
| `tests/appsApiPostgresReadinessProperty.test.js` | new test file (test-only, additive) | 0 (khong ai import test) | LOW |
| `evaluatePostgresReadiness` / `assertPostgresReady` / `resolveApiRuntimeConfig` | consumed (read-only) tu test | khong sua symbol | 0 broken |

Ket luan: test-only additive -> 0 d=1 WILL-BREAK, khong HIGH/CRITICAL. `postgresReadiness.js` / `apiRuntimeConfig.js` khong bi cham.

### Previous Active Slice (paused)

-- Bead: cng-sr1.6
-- Title: server-entrypoint-retirement-and-delete
-- Status: in_progress
-- Last updated: 2026-09-25

## Sync Notebook

- Goal: khoa xong waves 3-5 cua server retirement, sau do hoan tat wave-6 bang cach thay test quarantine `@kpi/backend-shared/testing` de khong con noi bo nao phu thuoc `server/index.js`, roi moi xoa vat ly cay `server/`.
- Files In Scope: `packages/backend-shared/src/testing/**`; `tests/server.api.test.js`; `tests/server.backup.test.js`; `tests/server.monitor.test.js`; `tests/server.seed.test.js`; neu can thi `server-v4/src/app/**` va runtime/module harness lien quan; `docs/server-retirement-execution-board.md`; `docs/open-backlog.md`; `task.md`.
- Pending Verify: targeted legacy API/backups/seed/monitor test harness verify; `pnpm verify:server-retirement`; `pnpm bd:check`.
- Verify: `pnpm exec eslint tests/server.api.test.js tests/server.backup.test.js tests/server.monitor.test.js tests/server.seed.test.js packages/backend-shared/src/testing/index.js`; `pnpm exec vitest run tests/server.api.test.js tests/server.backup.test.js tests/server.monitor.test.js tests/server.seed.test.js --environment node`; `pnpm verify:server-retirement`; `pnpm bd:check`.
- Handoff: `cng-bk3` (ECUS declaration suffix version-dedup) is closed after its supplied validation evidence; active work remains `cng-sr1.6`. Direct imports da ve 0, nhung `packages/backend-shared/src/testing/index.js` van la quarantine layer re-export `server/index.js` de phuc vu legacy route suite (`/api/auth/*`, `/api/bootstrap`, `/api/notifications`, `/api/ai/*`, ...); muon dong that su `cng-sr1.6` can thay layer nay bang harness/modular runtime khong con import noi bo vao `server/`.

### Checkpoint: cng-0jr / spec import-area-redesign mục 1 + mục 2

- Done: sửa job ECUS kẹt `queued` (`toIsoTimestamp`, try/catch `runCommitJob`, `job_stale` 15 phút) và import Excel 404 (`POST /api/v4/declarations/imports/file-commit`); viết requirements/design/tasks; tạo epic `cng-0jr` + 5 bead con + 8 follow-up (danh sách ở Active Slice mục (g) và `docs/open-backlog.md` mục Import Area Redesign).
- Verify: typecheck/lint server-v4 sạch; server-v4 689 pass / 0 fail / 1 skip; frontend 1576 pass / 19 fail có sẵn (`cng-6va`); E2E DB test: `failed/job_stale`, file-commit 200, ECUS commit fetched 85 / imported 84 / updated 1. `pnpm bd:check` exit 1: `Active bead cng-0jr không tồn tại` vì script chỉ đọc `--type task` (baseline cũng exit 1 với `Active bead spec`), cảnh báo `cng-sr1.6` in_progress có sẵn.
- Risk: các đường ghi `decl_rows_v1` khác vẫn 404 (`cng-0jr.1`); transaction `pool.query('BEGIN')` không nguyên tử (`cng-0jr.2`); import Excel chia batch nên không nguyên tử (`cng-0jr.4`); `bd:check` đỏ sẽ chặn precommit.
- Decision: bead 2/3/5/6/14 là con của epic, làm trong spec; các follow-up khác gắn `discovered-from:cng-0jr`; tạo bead bằng `wsl ... --exec bd create` vì `pnpm bd:safe` qua `bash -c` lỗi cú pháp với tiêu đề có `(`; `bd sync` 0.49.1 chỉ export JSONL, `.beads/` nằm trong `.git/info/exclude`, không commit/push.
- Next: chốt `cng-lr2`, rồi làm tasks mục 3+ (ưu tiên `cng-0jr.1`, `cng-0jr.2`); quyết định cách làm `bd:check` xanh (claim một bead loại task làm Active Slice hoặc cho script nhận epic).

### Checkpoint: cng-bk3 / ECUS declaration suffix version-dedup complete

- Done: completed spec `ecus-sync-declaration-write-fix`; canonical 11-digit key deduplicates Excel and ECUS versions while retaining the largest suffix; bead `cng-bk3` is closed.
- Verify: supplied evidence confirms targeted integration 11/11, `build:server-v4` passed, and related declarations suite 14/14.
- Risk: `cng-jan` (`co_count_num`) and `cng-6um` (missing branch column) remain open, explicitly out of scope for this version-dedup fix.
- Decision: record the suffix/version-dedup scope as complete without changing production or test code in this tracking slice.
- Next: continue the unrelated active slice `cng-sr1.6`; handle `cng-jan` and `cng-6um` only in separate scoped work.

### Checkpoint: spec system-redesign-2026 task 7.4 / backend endpoint coverage audit

- Done: audited all 13 Page_Module `/api/v4/*` calls vs Server_V4 registered routes (enumerated the live router stack via `buildV4App`). 12/13 modules fully covered. Only gap = AiAssistant `/api/v4/ai/*` (13 endpoints) — unregistered because the legacy AI backend was deleted with `server/`. Added a thin AI domain module (`server-v4/src/modules/ai/ai.module.ts` + `aiRoutes.ts`) registering all 13 routes returning structured 503 `AI_NOT_CONFIGURED`; wired into `module-catalog.ts` + `build-v4-app.ts` (`implementedModuleIds` + mount branch). Added regression test `tests/server-v4/aiRoutes.test.js`; updated `moduleCatalog.test.js` + `v4RolloutStatus.test.js` for the new `ai` module id.
- Verify: `pnpm run typecheck:server-v4` (clean); `pnpm run test:server-v4` (47 files / 187 tests pass).
- Risk: AI endpoints return 503 until full backend reconstruction; AiAssistant page degrades gracefully (frontend `aiClient` reads `error` string) instead of hard 404.
- Decision: thin-stub now (user-approved) rather than reconstruct the full AI subsystem under a coverage task; full rebuild tracked as bead `cng-4gc`.
- Next: bead `cng-4gc` — reconstruct provider dispatch, config persistence, KPI snapshot, insights, cache and wire `registerAiRoutes` deps.

### Checkpoint: 2026-05-26 / repo-wide stabilization

- Done: fixed frontend/backend/test instability across import preview, KPI adjustment dialogs, lazy KPI dialogs, StaffCombobox mocks, ExportDropdown double-select handling, reviewed-row refresh, and server-v4 ESM cron locale import.
- Verify: `pnpm run typecheck:frontend`; `pnpm run typecheck:server-v4`; `pnpm lint`; `pnpm run build:server-v4`; `pnpm run build`; `NODE_OPTIONS=--max-old-space-size=8192 pnpm run test:all` => 398 files passed, 1501 tests passed, 9 skipped.
- Risk: lint still has 31 pre-existing warnings; axe/jsdom still logs pseudo-element `getComputedStyle` warnings during a11y tests, but all tests pass.
- Decision: keep changes scoped to stabilization and test harness compatibility; commit all existing uncommitted work per user request.
- Next: no new open follow-up from this stabilization slice.

### Checkpoint: cng-0if.8.1 / frontend test stabilization partial

- Done: stabilized KPIAdjustments, KPICalculator, reporting*, rules*, MSTAssignment-related tests, and `useDataImporterActionGuards` against the new DOM and async storage/dialog flows.
- Verify: JSON-redirected Vitest targeted commit verify reported `success=True`, `passed=56`, `failed=0`, `errors=0` for modified test files; prior batch evidence: KPIAdjustments 36 pass, KPICalculator 5 pass, reporting* 76 pass, rules* 41 pass, useDataImporterActionGuards 3 pass.
- Risk: Slice 8.2 component tests, 8.3 visual regression, 8.4 a11y, va 8.5 performance chua bat dau; Slice 8.1 test stabilization da xanh theo known failing clusters.
- Decision: close Slice 8.1 scope after final targeted 8.1 verify; continue Slice 8.2+ in a separate slice.
- Next: run/keep final JSON-redirected 8.1 verification evidence, then commit this final Slice 8.1 test-fix batch.

### Checkpoint: cng-sr1.5 / legacy-test-and-orphan-helper-migration complete

- Done: repoint toan bo direct imports con lai trong `tests/**` sang `@kpi/backend-shared/testing`, khoa eager import trong `tests/server.monitor.test.js`, va dua gate `pnpm verify:server-retirement` ve `0 runtime / 0 test / 0 mapped target`.
- Verify: `pnpm exec eslint tests/server.api.test.js tests/server.backup.test.js tests/server.monitor.test.js tests/server.seed.test.js packages/backend-shared/src/testing/index.js`; `pnpm exec vitest run tests/server.api.test.js tests/server.backup.test.js tests/server.monitor.test.js tests/server.seed.test.js --environment node`; `pnpm verify:server-retirement`; `pnpm bd:check`.
- Risk: `packages/backend-shared/src/testing/index.js` van re-export noi bo tu `server/index.js`; neu dong epic ngay bay gio thi chi la hide direct imports, chua retire vat ly legacy entrypoint.
- Decision: close waves `cng-sr1.3..cng-sr1.5`, giu `cng-sr1.6` mo va doi active slice sang test-harness/server-entrypoint retirement that su.
- Next: thiet ke harness thay the cho legacy API test suite de `server/index.js` co the bi bo hoan toan truoc khi xoa cay `server/`.

### Checkpoint: cng-sr1.2 / sqlite-snapshot-and-persistence-extraction complete

- Done: tao `packages/backend-shared/src/persistence/declarationSnapshotSearch.js` + `index.d.ts`, mo rong `@kpi/backend-shared/persistence` exports, repoint 9 runtime consumers trong `server-v4/src/**` va 14 wave-2 test files sang package moi, va them workspace dependency `@kpi/backend-shared` vao root package.
- Verify: `pnpm install`; `pnpm exec eslint server-v4/src/modules/auth/sqliteAuthStore.ts server-v4/src/modules/declarations/sqliteDeclarationRowsTable.ts server-v4/src/modules/declarations/sqliteDeclarationsStore.ts server-v4/src/modules/hq-agencies/sqliteHqAgenciesStore.ts server-v4/src/modules/kpi-adjustments/sqliteKpiAdjustmentsStore.ts server-v4/src/modules/kpi-rules/sqliteKpiRulesStore.ts server-v4/src/modules/teams/sqliteTeamsStore.ts server-v4/src/persistence/reportingProjectionPersistence.ts server-v4/src/persistence/sqliteBusinessSnapshotReader.ts packages/backend-shared/src/persistence/index.js packages/backend-shared/src/persistence/declarationSnapshotSearch.js packages/backend-shared/src/persistence/reportingProjectionStore.js tests/businessSnapshotSqlite.test.js tests/declarationSnapshotSearch.test.js tests/reportingProjectionSqlite.test.js tests/reportingProjectionStore.test.js tests/runtimeStorageLifecycle.test.js tests/server-v4/runtimeRoutes.test.js tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js tests/server-v4/sqliteTeamsStore.test.js tests/server.api.test.js tests/server.seed.test.js tests/sqliteMigrations.test.js tests/teamRosterSqlite.test.js tests/workspaceLayout.test.js`; `pnpm exec vitest run tests/businessSnapshotSqlite.test.js tests/declarationSnapshotSearch.test.js tests/reportingProjectionSqlite.test.js tests/reportingProjectionStore.test.js tests/runtimeStorageLifecycle.test.js tests/server-v4/runtimeRoutes.test.js tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js tests/server-v4/sqliteTeamsStore.test.js tests/server.api.test.js tests/server.seed.test.js tests/sqliteMigrations.test.js tests/teamRosterSqlite.test.js tests/workspaceLayout.test.js --environment node`; `pnpm run typecheck:server-v4`; `pnpm verify:server-retirement`; `pnpm bd:check`.
- Risk: `packages/backend-shared/src/persistence/reportingProjectionStore.js` van con phu thuoc vao `server/reportingReadModels.js` va `server/reportingObservability.js` bang relative import noi bo; do do wave-3 can move reporting helpers som de package khong con cross-import nguọc vao legacy tree.
- Decision: close `cng-sr1.2`; chot wave-2 la boundary migration thanh cong va giu logic runtime/test khong doi.
- Next: `cng-sr1.3` tap trung reporting/export/observability extraction, uu tien xoa nốt runtime imports con lai trong `server-v4/src/modules/reporting/*` va `server-v4/src/legacy/legacy-report-bridge.ts`.

### Checkpoint: cng-ro9.9 / store shim lockdown complete

- Done: doi `src/lib/store.js` thanh shim deprecation 6 dong chi `export *` sang `src/lib/storeRuntime.js`; move toan bo legacy runtime facade sang `src/lib/storeRuntime.js`; bo sung `tests/storeShim.test.js`; giu batch fix `.8` voi `src/lib/importColumnConfig.js` runtime wrapper va commit `2111f22`.
- Verify: `gitnexus_impact(createRulesPersistenceStore)` = `MEDIUM`; `gitnexus_impact(createAuditLogStore)` = `MEDIUM`; `gitnexus_impact(createReportScheduleStore)` = `MEDIUM`; `gitnexus_impact(createKpiAdjustmentStore)` = `MEDIUM`; targeted `eslint` + `vitest` shim regression xanh; `store.js` line count giam ve shim mong.
- Risk: caller import `@/lib/store.js` van con ton tai cho compat, nen lane tiep theo khong duoc them import moi vao shim; `dataImporterRowUtils` va `referenceParsing` van chua migrate direct vi da duoc xep `HIGH` impact o `.8`, nhung khong con can chan closeout epic.
- Decision: dong `cng-ro9.9` va dong luon epic `cng-ro9`; coi `storeRuntime.js` la legacy runtime surface, con `store.js` la compat facade tam thoi.
- Next: khong co child bead nao mo trong lane nay; chon lane moi tu canonical backlog khi user yeu cau tiep.

### Checkpoint: cng-ro9.8 / batch-2

- Done: doi them 14 source/test files low-risk sang direct modules (`DataImporterAssignmentComboboxes`, `dataImporterConfig`, `useDataImporterColumnConfig`, `useDataImporterFilterPresets`, `useKpiAdjustmentFilters`, `categoryOptions`, `guidanceGroups`, `settingsDraft`, `staffOptions`, `KpiAdjustmentDetailDialog`, `KpiAdjustmentSettingsDialog`, `useMSTAssignmentDerivedRowsWorkspace`, `statusDate`, `statusViewModel`) va cap nhat test lien quan.
- Verify: `gitnexus_impact(TeamCombobox)` = `LOW`; `gitnexus_impact(parseMstListInput)` = `LOW`; `gitnexus_impact(useDataImporterColumnConfig)` = `LOW`; `gitnexus_impact(useDataImporterFilterPresets)` = `LOW`; `gitnexus_impact(useKpiAdjustmentFilters)` = `LOW`; `gitnexus_impact(buildStaffOptions)` = `LOW`; `gitnexus_impact(resolveCategoryOptions)` = `LOW`; `gitnexus_impact(buildGuidanceGroups)` = `LOW`; `gitnexus_impact(buildSettingsDraft)` = `LOW`; `gitnexus_impact(KpiAdjustmentDetailDialog)` = `LOW`; `gitnexus_impact(KpiAdjustmentSettingsDialog)` = `LOW`; `gitnexus_impact(computeStatusDisplay)` = `LOW`; `gitnexus_impact(buildStatusViewModel)` = `LOW`; `gitnexus_impact(useMSTAssignmentDerivedRowsWorkspace)` = `LOW`; targeted `eslint` + `vitest` gates deu xanh.
- Risk: con 24 file `src` van import `@/lib/store.js`; nhom residual nay chu yeu dung wrapper singleton (`getTeamRoster`, `getHQAgencies`, `getKpiAdjustments`, `getAuditLogs`, `getMSTHistoryEntries`, `saveDeclRows`, ...) nen tiep tuc migrate le tung caller trong `.8` se cho loi ich thap va de mo rong scope.
- Decision: chot `cng-ro9.8` sau batch-2, giu `dataImporterRowUtils` va `referenceParsing` cho pha shim/runtime vi da co gate `HIGH`, va chuyen sang `.9` de dua runtime wiring ra khoi `store.js`.
- Next: dong `cng-ro9.8`, claim `cng-ro9.9`, chay impact cho runtime extraction symbols, va lam `store.js` thanh compat shim mong.

### Checkpoint: cng-ro9.8 / batch-1

- Done: doi 8 caller low-risk dang import `normalize*` tu `@/lib/store.js` sang `@/lib/storeCoreHelpers.js` (`AccountPermissionGroupsPanel`, `TeamManagerMemberPanel`, `StaffCombobox`, `staffComboboxOptions`, `dataImporterDeclarationStatus`, `dataImporterDuplicateReviewUtils`, `dataImporterLicenseUtils`, `useDataImporterSessionFilters`).
- Verify: `gitnexus_impact(buildStaffComboboxTeams)` = `LOW`; `gitnexus_impact(AccountPermissionGroupsPanel)` = `LOW`; `gitnexus_impact(TeamManagerMemberPanel)` = `LOW`; `gitnexus_impact(resolveDeclarationStatus)` = `LOW`; `gitnexus_impact(useDataImporterSessionFilters)` = `LOW`; `gitnexus_impact(formatDuplicateGroupLabel)` = `LOW`; `gitnexus_impact(ensureCOFields)` = `LOW`; `pnpm exec eslint src/components/account-manager/AccountPermissionGroupsPanel.jsx src/components/dataImporter/dataImporterDeclarationStatus.js src/components/dataImporter/dataImporterDuplicateReviewUtils.js src/components/dataImporter/dataImporterLicenseUtils.js src/components/dataImporter/useDataImporterSessionFilters.js src/components/shared/StaffCombobox.jsx src/components/shared/staffComboboxOptions.js src/components/team-manager/TeamManagerMemberPanel.jsx tests/accountPermissionGroupsPanel.test.jsx tests/dataImporterDeclarationStatus.test.jsx tests/dataImporterDuplicateReviewUtils.test.js tests/dataImporterLicenseUtils.test.js tests/staffComboboxOptions.test.js tests/teamManagerMemberPanel.test.jsx tests/useDataImporterSessionFilters.test.jsx`; `pnpm exec vitest run tests/accountPermissionGroupsPanel.test.jsx tests/dataImporterDeclarationStatus.test.jsx tests/dataImporterDuplicateReviewUtils.test.js tests/dataImporterLicenseUtils.test.js tests/staffComboboxOptions.test.js tests/teamManagerMemberPanel.test.jsx tests/useDataImporterSessionFilters.test.jsx --environment jsdom`.
- Risk: `gitnexus_impact(buildRosterTeams)` = `HIGH`, nen `src/components/dataImporter/dataImporterRowUtils.js` va nhung caller keo theo chua duoc migrate trong batch nay; tong caller `@/lib/store.js` van con cao.
- Decision: ship `.8` theo nhieu dot nho; uu tien batch normalize/helper `LOW` truoc, chua mo khoa shim `.9` cho den khi residual caller giam them.
- Next: chay `pnpm bd:check` + `gitnexus_detect_changes(scope=all)` cho batch-1, commit progress `.8`, roi danh gia dot tiep theo (helper/constants low-risk con lai) truoc khi quyet dinh co the mo `cng-ro9.9` hay chua.

### Checkpoint: cng-ro9.7

- Done: tao `src/lib/storeCoreHelpers.js` va `src/lib/declMutationHelpers.js`; doi `src/lib/store.js` sang import/re-export helper core thay vi giu implementation inline; cap nhat `declReadStore`/`declWriteStore`/`declMutationStore` de default helper den tu module moi thay vi phu thuoc implementation noi bo trong `store.js`.
- Verify: `gitnexus_impact` cho `sanitizePartialDeclUpdates` va `applyPartialUpdatesToRow` = `LOW`; cac helper generic (`normalizeStr`/`normalizeMST`/`normalizeName`/`normalizeDeclarationNumber`/`safeParse`) bi GitNexus disambiguate sang homonym server-side nen da bo sung `gitnexus_context(..., file_path: "src/lib/store.js")` de xac nhan caller frontend truoc khi giu facade export khong doi; `pnpm exec eslint src/lib/storeCoreHelpers.js src/lib/declMutationHelpers.js src/lib/declReadStore.js src/lib/declWriteStore.js src/lib/declMutationStore.js src/lib/store.js tests/storeCoreHelpers.test.js tests/declMutationHelpers.test.js tests/declReadStore.test.js tests/declWriteStore.test.js tests/declMutationStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/storeCoreHelpers.test.js tests/declMutationHelpers.test.js tests/declReadStore.test.js tests/declWriteStore.test.js tests/declMutationStore.test.js tests/store.test.js --environment jsdom`.
- Risk: `normalizeStr`/`normalizeMST`/`normalizeName`/`normalizeDeclarationNumber` van co caller frontend rong, nen `.7` chi doi ownership implementation va giu `store.js` la facade/re-export; caller migration de lai cho `cng-ro9.8`.
- Decision: move helper code ra module rieng, bo helper private khoi `store.js`, va de declaration stores tu co default helper noi bo; khong doi import cua caller ben ngoai trong slice nay.
- Next: close `cng-ro9.7`, chuyen `cng-ro9.8` sang `in_progress`, scan importers con dung `@/lib/store.js`, va migrate theo dot low-risk truoc khi danh gia co mo duoc `cng-ro9.9` hay khong.

### Checkpoint: cng-ro9.6

- Done: tao `src/lib/declMutationStore.js` voi `createDeclMutationStore`; doi `src/lib/store.js` sang declaration mutation facade mong cho `saveDeclRowDiffs`/`updateDeclRowFields`/`softDeleteDeclRows`/`hardDeleteDeclRows`/`restoreDeclRows`/`markDeclRowsReviewed`/`unmarkDeclRowsReviewed`; them `tests/declMutationStore.test.js`.
- Verify: `gitnexus_impact(saveDeclRowDiffs/updateDeclRowFields/softDeleteDeclRows/hardDeleteDeclRows/restoreDeclRows/markDeclRowsReviewed/unmarkDeclRowsReviewed)` = `LOW`; `pnpm exec eslint src/lib/declMutationStore.js src/lib/store.js tests/declMutationStore.test.js tests/store.test.js tests/useDataImporterSavedEdits.test.jsx tests/useDataImporterRowMutations.test.jsx tests/useDataImporterReviewActions.test.jsx tests/useDataImporterWorkflowSession.test.jsx tests/useDataImporterSessionSyncBundle.test.jsx tests/server.api.test.js`; `pnpm exec vitest run tests/declMutationStore.test.js tests/store.test.js tests/useDataImporterSavedEdits.test.jsx tests/useDataImporterRowMutations.test.jsx tests/useDataImporterReviewActions.test.jsx tests/useDataImporterWorkflowSession.test.jsx tests/useDataImporterSessionSyncBundle.test.jsx --environment jsdom`; `pnpm exec vitest run tests/server.api.test.js --environment node`.
- Risk: `saveDeclRowDiffs` va `restoreDeclRows` van co d=1 callers trong DataImporter hooks; can tiep tuc giu facade va contract return shape on dinh cho lane caller migration. `gitnexus_detect_changes()` du kien van coarse tren `store.js` vi hot file attribution.
- Decision: chi move implementation mutation lane sang module rieng, con `sanitizePartialDeclUpdates`/`applyPartialUpdatesToRow`/history + deleted-log helpers van o lai `store.js` va duoc inject vao module moi de danh scope cho `cng-ro9.7`.
- Next: chuyen active slice sang `cng-ro9.7`, chay impact cho shared helper symbols, va tach helper core dung chung cho declaration lanes truoc khi bat dau caller migration.

### Checkpoint: cng-ro9.5

- Done: tao `src/lib/declWriteStore.js` voi `createDeclWriteStore`; doi `src/lib/store.js` sang facade mong cho `previewDeclRows`/`saveDeclRows`; giu `persistAndAnnotateDeclRows` lai trong `store.js` va inject vao module moi de khong lan sang mutation lane; them `tests/declWriteStore.test.js`.
- Verify: `pnpm exec eslint src/lib/declWriteStore.js src/lib/store.js tests/declWriteStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/declWriteStore.test.js tests/store.test.js tests/automation.flows.test.js tests/hqIntegration.test.js tests/dataImporter.preview.test.jsx --environment jsdom`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)`.
- Risk: `gitnexus_impact(previewDeclRows)` = `LOW`; `saveDeclRows` can phai resolve bang `gitnexus_context(name=saveDeclRows,file_path=src/lib/store.js)` do target-name ambiguous, va `detect_changes()` van danh dau `critical` vi attribution coarse tren hot file `store.js`.
- Decision: chi move helper thuoc save/import pipeline (`buildImportLogEntry`, `normalizeImportErrorRow`, `computeDeclImportDiff`, MST dry-run/addition logic) sang module moi; helper chung cho mutation lane van de lai va inject de giu scope.
- Next: chuyen active slice sang `cng-ro9.6`, chay impact cho declaration lifecycle mutation facades, va tach update/delete/restore/review lane sang module rieng.

### Checkpoint: cng-ro9.4

- Done: tao `src/lib/declReadStore.js` voi `createDeclReadStore`; doi `src/lib/store.js` sang declaration read/query facade mong cho `getDeclRowsRaw`/`getDeclRows`/`refreshDeclRowsFromServer`/`sortDeclRows`/`getRecentDeclRows`/`getData`; them `tests/declReadStore.test.js`; bo sung regression facade `getData` trong `tests/store.test.js`.
- Verify: `pnpm exec eslint src/lib/declReadStore.js src/lib/store.js tests/declReadStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/declReadStore.test.js tests/store.test.js tests/dataImporter.preview.test.jsx tests/hqIntegration.test.js tests/useDataImporterSync.test.jsx tests/useKpiAdjustmentFormWorkspace.test.jsx --environment jsdom`; `gitnexus_detect_changes(scope=all)`.
- Risk: `gitnexus_impact(sortDeclRows)` = `HIGH` va `gitnexus_impact(getDeclRowsRaw)` = `CRITICAL`; can tiep tuc giu extraction o muc move-only/facade-only, va dien giai `detect_changes()` theo diff thuc te vi `src/lib/store.js` la hot file.
- Decision: giu nguyen behavior read/query byte-for-byte, dung closure injection hai chieu giua `declReadStore` va `hqAgencyStore` thay vi doi contract giua cac domain, va chua mo rong sang preview/save lane.
- Next: chuyen active slice sang `cng-ro9.5`, chay impact cho `previewDeclRows`/`saveDeclRows`, va tach declaration save pipeline sang module rieng.

### Checkpoint: cng-ro9.3

- Done: tach team roster thanh `src/lib/teamRoster.js`, wire facade `getTeamRoster`/`setTeamRoster`/`subscribeTeamRoster`/`mapMemberNamesToTeams`/`applyTeamRosterToMST` trong `src/lib/store.js`, va them test module rieng `tests/teamRosterStore.test.js`.
- Verify: `pnpm exec eslint src/lib/teamRoster.js src/lib/store.js tests/teamRosterStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/teamRosterStore.test.js tests/store.test.js tests/useDataImporterEditAccess.test.jsx tests/useDataImporterImportFlow.test.jsx tests/useDataImporterWorkflowSession.test.jsx --environment jsdom`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)`.
- Risk: `gitnexus_impact(getTeamRoster)` = `CRITICAL`; `gitnexus_detect_changes()` van danh dau `critical` vi file-level attribution tren `store.js`, can tiep tuc coi `store.js` la hot file khi danh gia scope.
- Decision: giu extraction o muc move-only/facade-only, inject `sanitizeMSTRow` vao module team roster thay vi cho module moi import nguoc `store.js`, va khong doi roster payload/audit contract hien tai.
- Next: claim `cng-ro9.4`, chay impact cho `getDeclRows`/`getData`, va tach declaration read/query helpers qua module rieng truoc khi dong vao save pipeline.

## Execution Matrix

| ID | Scope | Test Gate | Status | Evidence |
| --- | --- | --- | --- | --- |
| cng-0s2.4 | Auth payload normalization (v4 envelope + legacy fallback), auth mock update | `tests/auth.test.jsx` + auth/api related tests | done | `pnpm exec vitest run tests/auth.test.jsx tests/accountManager.staff.test.jsx --environment jsdom`; `pnpm exec eslint src/auth/localAuth.js tests/helpers/mockApiState.js tests/auth.test.jsx tests/accountManager.staff.test.jsx` |
| cng-0s2.2 | Import enable flow + disable reason UX | `tests/dataImporterShellProps.test.js`, `tests/dataImporterFileActions.test.jsx` (+ importer hooks) | done | `pnpm exec vitest run tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx tests/dataImporterImportGate.test.js --environment jsdom`; `pnpm exec eslint src/components/dataImporter/importGate.js src/components/dataImporter/dataImporterShellProps.js src/components/dataImporter/DataImporterFileActions.jsx src/components/dataImporter/useDataImporterImportFlow.js src/components/dataImporter/useDataImporterWorkflowSession.js tests/dataImporterImportGate.test.js tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx` |
| cng-0s2.3 | Reporting export visibility/permission consistency | `tests/reportingScopeSections.test.jsx`, `tests/reportViewer.test.jsx` (+ reporting actions/panels) | done | `pnpm exec vitest run tests/reportingScopeSections.test.jsx tests/reportViewer.test.jsx tests/reportingPanels.test.jsx tests/useReportViewerActions.test.jsx tests/reportingExportState.test.js --environment jsdom`; `pnpm exec eslint src/components/ReportViewer.jsx src/components/reporting/reportingExportState.js src/components/reporting/useReportViewerActions.js src/components/reporting/ReportingStaffSection.jsx src/components/reporting/ReportingTeamSection.jsx src/components/reporting/StaffDetailCard.jsx src/components/reporting/TeamDetailCard.jsx tests/reportingExportState.test.js tests/reportingScopeSections.test.jsx tests/useReportViewerActions.test.jsx` |
| cng-0s2.1 | Runtime smoke + closure/reconcile | `pnpm run test:playwright:runtime`, `pnpm bd:check` | done | `pnpm exec vitest run tests/auth.test.jsx tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/reportingScopeSections.test.jsx --environment jsdom`; `pnpm exec vitest run tests/server-v4/appShell.test.js tests/server.api.test.js --environment node`; `pnpm run test:playwright:runtime`; `pnpm exec eslint src/auth/localAuth.js src/components/ReportViewer.jsx src/components/dataImporter/importGate.js src/components/dataImporter/DataImporterFileActions.jsx src/components/dataImporter/dataImporterShellProps.js src/components/dataImporter/useDataImporterImportFlow.js src/components/dataImporter/useDataImporterWorkflowSession.js src/components/reporting/reportingExportState.js src/components/reporting/useReportViewerActions.js src/components/reporting/ReportingStaffSection.jsx src/components/reporting/ReportingTeamSection.jsx src/components/reporting/StaffDetailCard.jsx src/components/reporting/TeamDetailCard.jsx tests/helpers/mockApiState.js tests/auth.test.jsx tests/dataImporterImportGate.test.js tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx tests/reportingExportState.test.js tests/reportingScopeSections.test.jsx tests/useReportViewerActions.test.jsx`; `pnpm bd:check` |

## Checkpoint Log

- Checkpoint 38 (store decomposition bootstrap complete):
  - Done: mo epic `cng-ro9` + child chain `cng-ro9.1`, `cng-bl9`, `cng-ro9.2..cng-ro9.9`; tao board `docs/store-decomposition-execution-board.md`; reparent `cng-bl9`; khoa protocol anti-drop trong `task.md` + `docs/open-backlog.md`.
  - Verify: `pnpm bd:safe -- children cng-ro9 --json`; `pnpm bd:safe -- show cng-ro9.1 --json`; `pnpm bd:safe -- show cng-bl9 --json`; `pnpm bd:check`.
  - Risk: metadata/title trong BD van bi cat ngan o mot so issue cu, nen board/notebook van la source-of-truth cho resume lane nay.
  - Decision: dong `cng-ro9.1`, chuyen active slice sang `cng-bl9`, va giu quy tac `1 slice = 1 bead = 1 verify gate` cho toan bo decomposition program.
  - Next: tach audit log helpers ra `src/lib/auditLog.js`, giu facade trong `src/lib/store.js`, va bo sung test rieng cho module moi.

- Checkpoint 39 (cng-bl9 audit extraction complete):
  - Done: tao `src/lib/auditLog.js` voi `createAuditLogStore`; doi `src/lib/store.js` sang audit facade mong; them `tests/auditLogStore.test.js`; bo sung regression facade trong `tests/store.test.js`.
  - Verify: `pnpm exec vitest run tests/auditLogStore.test.js --environment node`; `pnpm exec vitest run tests/store.test.js --environment jsdom`; `pnpm exec vitest run tests/server.api.test.js --environment node`; `pnpm exec eslint src/lib/auditLog.js src/lib/store.js tests/auditLogStore.test.js tests/store.test.js`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_detect_changes(scope=all)` bao `critical` chu yeu vi `src/lib/store.js` la file hot path lon va graph hien tai attribute thay doi o muc file-level; pham vi sua thuc te cua slice nay chi la move-only quanh audit facade + notebook docs, da duoc regression test che phu.
  - Decision: dong `cng-bl9`, chuyen baton sang `cng-ro9.2`, va giu nguyen quy tac khong doi signature/behavior trong cac wave extraction risk cao.
  - Next: chay impact cho `getRules` va `setRules`, sau do tach rules persistence thanh module rieng co test.

- Checkpoint 40 (cng-ro9.3 team roster extraction complete):
  - Done: tao `src/lib/teamRoster.js` voi `createTeamRosterStore`; doi `src/lib/store.js` sang roster facade mong; them `tests/teamRosterStore.test.js`; giu regression roster/store trong `tests/store.test.js`.
  - Verify: `pnpm exec eslint src/lib/teamRoster.js src/lib/store.js tests/teamRosterStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/teamRosterStore.test.js tests/store.test.js tests/useDataImporterEditAccess.test.jsx tests/useDataImporterImportFlow.test.jsx tests/useDataImporterWorkflowSession.test.jsx --environment jsdom`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_impact(getTeamRoster)` da canh bao `CRITICAL`, va `gitnexus_detect_changes(scope=all)` van coarse-attribute nhieu symbol trong `src/lib/store.js`; can tiep tuc giam scope o cac wave declaration tiep theo va giai nghia detect-changes theo diff thuc te.
  - Decision: giu extraction team roster o muc facade-only, inject `sanitizeMSTRow` vao module team roster de khong tao cycle, va khong doi behavior roster seed/save/map/apply.
  - Next: chuyen active slice sang `cng-ro9.4`, chay impact cho declaration read facades, va tach read/query helpers sang module rieng truoc khi mo save pipeline.

- Checkpoint 41 (cng-ro9.4 declaration read extraction complete):
  - Done: tao `src/lib/declReadStore.js` voi `createDeclReadStore`; doi `src/lib/store.js` sang read/query facade mong cho `getDeclRowsRaw`/`getDeclRows`/`refreshDeclRowsFromServer`/`sortDeclRows`/`getRecentDeclRows`/`getData`; them `tests/declReadStore.test.js`; bo sung regression `getData` trong `tests/store.test.js`.
  - Verify: `pnpm exec eslint src/lib/declReadStore.js src/lib/store.js tests/declReadStore.test.js tests/store.test.js`; `pnpm exec vitest run tests/declReadStore.test.js tests/store.test.js tests/dataImporter.preview.test.jsx tests/hqIntegration.test.js tests/useDataImporterSync.test.jsx tests/useKpiAdjustmentFormWorkspace.test.jsx --environment jsdom`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_impact(sortDeclRows)` bao `HIGH`, `gitnexus_impact(getDeclRowsRaw)` bao `CRITICAL`, va `gitnexus_detect_changes(scope=all)` van coarse-attribute tren `src/lib/store.js`; can tiep tuc xu ly wave declaration theo huong move-only/facade-only.
  - Decision: giu nguyen logic read/query, khong doi public contract, va dung closure injection giua declaration read store voi HQ agency store de tranh cycle import.
  - Next: chuyen active slice sang `cng-ro9.5`, chay impact cho `previewDeclRows`/`saveDeclRows`, va tach save/import pipeline sang module rieng truoc khi mo mutations.

- Checkpoint 19 (frontend modernization track bootstrap):
  - Done: mo epic `cng-1wj` va child chain `cng-1wj.1..cng-1wj.11` trong BD, reconcile `docs/open-backlog.md` de phan shell/state modernization thanh phase ro rang, va claim `cng-1wj.1` lam active slice.
  - Verify: `wsl -d Ubuntu-2204 -u sam -- bash -lc "cd /mnt/e/GPT/kpi_source_code_v4 && bd list --json"`; `pnpm bd:check`.
  - Risk: `bd-safe` qua WSL lam noisy stdout khi tao bead hang loat, nen dependency graph duoc normalize bang WSL direct `bd`; labels trong DB tam thoi giu toi gian, backlog/notebook moi la nguon phase/task mo ta day du.
  - Decision: uu tien graph dung + source-of-truth docs ro rang thay vi co gang perfect labels trong database ngay turn nay.
  - Next: hoan tat `cng-1wj.1` bang implementation brief fact-check cho `Opus_review_v2.md`, sau do bat dau `cng-1wj.2` voi Stitch design foundation.

- Checkpoint 20 (frontend modernization phase 0 freeze complete):
  - Done: them brief `docs/opus-review-v2-modernization-brief-2026-04-02.md` de khoa verified/stale/deferred findings, boundary implementation, va design foundation tu Stitch project `projects/2389602522155416936`; close `cng-1wj.1`, close `cng-1wj.2`, va chuyen `cng-1wj.3` sang `in_progress`.
  - Verify: `wsl -d Ubuntu-2204 -u sam -- bash -lc "cd /mnt/e/GPT/kpi_source_code_v4 && bd close cng-1wj.1 && bd close cng-1wj.2 && bd update cng-1wj.3 --status in_progress && bd sync"`; Stitch artifacts `assets/ec04f12fca7146309a2f634e5bbe79e9`, screen ids `193b4bde927044268f33dd3178e05e97`, `f4c9e8d98e6845549793d5253d7dc1da`, `a740538e976e40b2bb3602ee62ff7cdf`, `91e753611e0747aca034c25862fe87c4`.
  - Risk: 2/4 Stitch screens tra ve mobile composition thay vi desktop shell; chung chi duoc dung lam visual reference, khong phai viewport contract cuoi cung.
  - Decision: giu source-of-truth design trong brief + project id, roi bat dau implement shell navigation/dashboard tren codebase thay vi tiep tuc lap lai planning.
  - Next: sua `src/lib/appShellNavigation.js`, `src/App.jsx`, `src/components/KPICalculator.jsx`, `src/components/appShell/AppShellFrame.jsx` va test de ship `cng-1wj.3 -> cng-1wj.5`.

- Checkpoint 21 (frontend modernization wave A complete):
  - Done: close `cng-1wj.3..cng-1wj.9`; ship URL shell contract, unified shell/header cleanup, dashboard landing, command center decomposition, workflow-guide collapse persistence, async state primitives, va wave A state extraction qua `useKpiShellState`, `useCommandCenterState`, `buildAppDashboardSummaryState`.
  - Verify: `wsl -d Ubuntu-2204 -u sam -- bash -lc "cd /mnt/e/GPT/kpi_source_code_v4 && bd close cng-1wj.3 && bd close cng-1wj.4 && bd close cng-1wj.5 && bd close cng-1wj.6 && bd close cng-1wj.7 && bd close cng-1wj.8 && bd close cng-1wj.9 && bd sync"`; `pnpm exec vitest run tests/useKpiShellState.test.jsx tests/useCommandCenterState.test.jsx tests/appDashboardSummary.test.js tests/commandCenter.test.jsx tests/appDashboardLanding.test.jsx tests/appShellWorkflowState.test.js tests/appShellWorkflowGuide.test.jsx tests/appShellFrame.test.jsx tests/kpiCalculator.navigation.test.jsx --environment jsdom`; `pnpm exec eslint src/components/KPICalculator.jsx src/components/CommandCenter.jsx src/components/appShell/AppDashboardLanding.jsx src/components/appShell/useKpiShellState.js src/components/appShell/appDashboardSummary.js src/components/command-center/useCommandCenterState.js tests/useKpiShellState.test.jsx tests/useCommandCenterState.test.jsx tests/appDashboardSummary.test.js tests/commandCenter.test.jsx tests/appDashboardLanding.test.jsx tests/kpiCalculator.navigation.test.jsx`.
  - Risk: `gitnexus_detect_changes()` van co the bao scope rong/critical vi index chua refresh va diff hien tai gom ca phase 0-2 + wave A; can dien giai ket qua nay nhu stale-index warning, khong phai regression xac nhan.
  - Decision: dung lai sau wave A thay vi mo rong sang wave B trong cung session, de giu scope nho va verify-on-green.
  - Next: mo `cng-1wj.10` cho reporting filters/presets, adjustments, import, health theo tung domain hook/store nho; chua dong `cng-1wj.11`.

- Checkpoint 22 (wave B started with reporting schedule extraction):
  - Done: tao `src/lib/reportSchedules.js` de dong goi normalize/persistence/audit wiring cho report schedules, doi `src/lib/store.js` sang facade wrappers giu nguyen public API, va them regression suite `tests/reportSchedules.test.js`.
  - Verify: `pnpm exec vitest run tests/reportSchedules.test.js tests/store.test.js --environment jsdom`; `pnpm exec eslint src/lib/reportSchedules.js src/lib/store.js tests/reportSchedules.test.js`; `pnpm bd:check`.
  - Risk: wave B moi chi tach xong report schedules; cac domain con lai trong `store.js` (KPI adjustments/import/health) van chua duoc cat nho nen blast radius cua turn sau van can impact gate rieng truoc khi sua.
  - Decision: bat dau wave B bang reporting schedule slice vi co blast radius thap va co contract test ro rang, thay vi nhay thang vao `KPIAdjustments`/import path lon hon.
  - Next: tiep tuc `cng-1wj.10` voi KPI adjustments state extraction, sau do den import va health state.

- Checkpoint 23 (wave B import column config extraction):
  - Done: tao `src/lib/importColumnConfig.js` de tach normalization/persistence/subscription cho import column config, doi `src/lib/store.js` sang facade wrappers giu nguyen `getImportColumnConfig`/`saveImportColumnConfig`/`subscribeImportColumnConfig`, va them regression suite `tests/importColumnConfig.test.js`.
  - Verify: `pnpm exec vitest run tests/importColumnConfig.test.js tests/reportSchedules.test.js tests/store.test.js tests/useDataImporterColumnConfig.test.jsx --environment jsdom`; `pnpm exec eslint src/lib/importColumnConfig.js src/lib/reportSchedules.js src/lib/store.js tests/importColumnConfig.test.js tests/reportSchedules.test.js`.
  - Risk: KPI adjustments helper graph van bao `HIGH/CRITICAL`, nen turn tiep theo khong nen tiep tuc theo huong tach settings/helpers cua adjustment trong cung buoc voi importer.
  - Decision: tiep tuc uu tien low-risk import slice de lam monolith nho dan ma khong mo them regression hot-path; defer KPI adjustments sang mot sub-slice rieng sau khi khoanh symbol an toan hon.
  - Next: trong `cng-1wj.10`, danh gia slice ke tiep giua health/import runtime state va KPI adjustments facade nho.

- Checkpoint 24 (wave B KPI adjustments extraction complete):
  - Done: tao `src/lib/kpiAdjustments.js` de tach toan bo settings/persistence/audit/grouping logic cho KPI adjustments, doi `src/lib/store.js` sang facade wrappers giu nguyen public API, va them regression suite `tests/kpiAdjustmentsStore.test.js`.
  - Verify: `pnpm exec vitest run tests/kpiAdjustmentsStore.test.js tests/store.test.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/automation.flows.test.js --environment jsdom`; `pnpm exec eslint src/lib/kpiAdjustments.js src/lib/store.js tests/kpiAdjustmentsStore.test.js`.
  - Risk: `getKpiAdjustments` van la symbol `HIGH` trong impact graph, nen phase tiep theo khong nen mo rong state rewrite; chi nen chay hardening gates + shell smoke tren public contract hien co.
  - Decision: xem `cng-1wj.10` da dat muc tieu wave B bang facade extraction tang dan, khong big-bang rewrite `store.js`.
  - Next: claim `cng-1wj.11`, chay full hardening gates (lint/test/playwright shell smoke), va cap nhat rollout/handoff notes cho frontend modernization track.

- Checkpoint 25 (frontend modernization hardening complete):
  - Done: harden Playwright runtime smoke theo contract runtime that (`/api/v4/health`, exact reporting scope button selectors, `loginAsAdmin` wait logic), rerun shell/state regression matrix, close `cng-1wj.11`, va dong epic `cng-1wj`.
  - Verify: `pnpm exec vitest run tests/kpiAdjustmentsStore.test.js tests/store.test.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/automation.flows.test.js --environment jsdom`; `pnpm exec vitest run tests/useKpiShellState.test.jsx tests/useCommandCenterState.test.jsx tests/appDashboardSummary.test.js tests/commandCenter.test.jsx tests/appDashboardLanding.test.jsx tests/appShellWorkflowState.test.js tests/appShellWorkflowGuide.test.jsx tests/appShellFrame.test.jsx tests/kpiCalculator.navigation.test.jsx --environment jsdom`; `pnpm exec playwright test --config playwright.runtime.config.mjs tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js`; `pnpm exec eslint tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js tests/playwright/utils.js`.
  - Risk: `src/lib/kpiAdjustments.js` van hon 800 LOC sau extraction; hien tai khong mo them refactor de tranh mo rong blast radius sau khi hardening da xanh.
  - Decision: ghi ro follow-up nay la deferred, chi quay lai tach nho `src/lib/kpiAdjustments.js` khi mot slice KPI adjustments/adjustments hardening trong tuong lai da can cham file do.
  - Next: khong con bead mo; neu mo lai lane KPI adjustments thi uu tien chia `src/lib/kpiAdjustments.js` thanh cac submodule nho hon (`settings`, `persistence`, `audit/history`) truoc khi them feature moi.

- Checkpoint 26 (kpi adjustments module decomposition bootstrap):
  - Done: commit closeout `cng-1wj.11` thanh `3810a91`, tao bead `cng-1se`, claim `in_progress`, va chot cutline refactor noi bo cho `src/lib/kpiAdjustments.js`.
  - Verify: `pnpm bd:check`; `pnpm exec eslint tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js tests/playwright/utils.js`; `pnpm exec playwright test --config playwright.runtime.config.mjs tests/playwright/runtime-login-smoke.spec.js tests/playwright/runtime-import-reporting-smoke.spec.js`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `createKpiAdjustmentStore` co blast radius `MEDIUM` qua facade `src/lib/store.js`; doi ten hoac doi contract se lan rong rat nhanh.
  - Decision: chi tach implementation noi bo, giu nguyen export names va object shape cua `createKpiAdjustmentStore()`.
  - Next: extract `constants`, `settings`, `entries`, `createStore`, them tests module-level, va rerun targeted regression suite.

- Checkpoint 27 (kpi adjustments module decomposition complete):
  - Done: tach `src/lib/kpiAdjustments.js` thanh facade mong + 4 module noi bo (`constants`, `settings`, `entries`, `createStore`), bo sung `tests/kpiAdjustments.settings.test.js` va `tests/kpiAdjustments.entries.test.js`, va reconcile notebook/backlog theo trang thai "code/test done, cho commit".
  - Verify: `pnpm exec eslint src/lib/kpiAdjustments.js src/lib/kpiAdjustments/*.js tests/kpiAdjustmentsStore.test.js tests/kpiAdjustments.settings.test.js tests/kpiAdjustments.entries.test.js`; `pnpm exec vitest run tests/kpiAdjustmentsStore.test.js tests/kpiAdjustments.settings.test.js tests/kpiAdjustments.entries.test.js tests/store.test.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/automation.flows.test.js --environment jsdom`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)` (risk `low`, chi gom `src/lib/kpiAdjustments.js`, `task.md`, `docs/open-backlog.md`; symbol list tren index chua refresh nen van gan vao file facade cu).
  - Risk: phan refactor nay moi duoc verify trong worktree local, chua co commit rieng; neu can chuyen tay session thi phai dua tren `task.md` + `git status` de tranh bo sot diff.
  - Decision: giu nguyen surface `@/lib/kpiAdjustments.js`/`store.js`, khong mo rong scope sang feature moi hay doi contract runtime.
  - Next: cho user quyet dinh co commit slice `cng-1se` hay tiep tuc turn moi.

- Checkpoint 18 (ad hoc GitNexus upgrade for repo usage):
  - Done: xac minh `npx gitnexus --version` dang dung cache cu `1.4.8`, trong khi `codex mcp list` da tro toi `cmd /c npx -y gitnexus@latest mcp`; cap nhat `package.json` (`gitnexus:analyze`, `gitnexus:serve`) va `scripts/gitnexus-refresh.mjs` de buoc repo dung `npx -y gitnexus@latest`, chinh test `tests/gitnexus-refresh.test.js` theo invocation moi, va dong bo huong dan trong `AGENTS.md`/`CLAUDE.md` sang `pnpm run gitnexus:analyze` + direct-call fallback `npx -y gitnexus@latest ...`.
  - Verify: `pnpm exec eslint scripts/gitnexus-refresh.mjs tests/gitnexus-refresh.test.js`; `pnpm exec vitest run tests/gitnexus-refresh.test.js --environment node`; `pnpm run gitnexus:analyze -- --help`; `npx -y gitnexus@latest --version`; `codex mcp list`; `Select-String -Path AGENTS.md,CLAUDE.md -Pattern 'pnpm run gitnexus:analyze|gitnexus@latest analyze --embeddings'`.
  - Risk: repo hien theo doi `gitnexus@latest` nen nhung thay doi lon o upstream co the anh huong hanh vi trong tuong lai; neu can reproducible build thi buoc tiep theo la pin sang mot version cu the.
  - Decision: uu tien latest de dong bo voi README/upstream va cau hinh MCP global hien co, thay vi pin tam thoi `1.5.3`.
  - Next: neu can khoa version on dinh, doi sang `gitnexus@1.5.3` (hoac version mong muon) cho package scripts + MCP config global trong mot slice rieng.

- Checkpoint 17 (ad hoc dev backend stale dist guard):
  - Done: xac dinh banner `HTTP 404 Not Found` o dev khong do route source bi mat ma do `pnpm server` dang nap `dist/server-v4` cu; them helper `scripts/server-v4-build-sync.mjs` de check canary compiled outputs (`index.js`, `app/build-v4-app.js`, `app/shared-sync/sharedSyncRoutes.js`) va auto-chay `pnpm build:server-v4` trong `scripts/start-backend.mjs` khi dist thieu/stale.
  - Verify: `pnpm exec vitest run tests/serverV4BuildSync.test.js tests/appsApiStartServer.test.js tests/appsApiStart.test.js --environment node`; `pnpm exec eslint scripts/start-backend.mjs scripts/server-v4-build-sync.mjs tests/serverV4BuildSync.test.js`.
  - Risk: startup dev lan dau sau khi source `server-v4` thay doi se ton them thoi gian build; production path van skip guard nay de tranh side effect ngoai y muon.
  - Decision: fix dung o startup workflow, khong mo rong sua client/shared-sync runtime vi source route da dung.
  - Next: user retest `pnpm server` + reload app dev; neu banner bien mat thi khong can mo bead moi.

- Checkpoint 16 (ad hoc broader sync regression repair):
  - Done: sua `src/lib/storageClient.js` de cho phep remote sync khi `baseUrl` rong trong node/test va giu uu tien internal proxy cho shared-sync bootstrap, dong thoi sua `src/auth/localAuth.js` de `fetchWithAuth` khong rebuild absolute dev base trong `MODE=test` cho nhung request da duoc route qua proxy noi bo.
  - Verify: `pnpm exec vitest run tests/storageClient.test.js --environment node`; `pnpm exec vitest run tests/storageClient.test.js tests/store.test.js tests/server-v4/sharedSyncRoutes.test.js tests/server-v4/sharedSyncDeclarationPatch.test.js tests/server-v4/declarationsStore.test.js tests/server-v4/postgresDeclarationsRoute.test.js tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js --environment node`; `pnpm exec vitest run tests/auth.test.jsx --environment jsdom`; `pnpm exec eslint src/lib/storageClient.js src/auth/localAuth.js tests/storageClient.test.js tests/auth.test.jsx`; `gitnexus_detect_changes(scope=all)`.
  - Risk: impact gate cho `fetchWithAuth` va `buildUrl` la `CRITICAL`; patch da gioi han o dev/test proxy heuristics, nhung worktree uncommitted van bao gom diff SQLite/docs cua slice truoc nen `detect_changes()` tiep tuc bao scope rong o muc file/process.
  - Decision: broader sync regression da xanh tro lai va du dieu kien de commit sau nay, nhung giu nguyen worktree local theo yeu cau user.
  - Next: neu user yeu cau, buoc tiep theo la gom diff thanh commit hoac tiep tuc chay them gate rong hon.

- Checkpoint 15 (SYNC-6 late closure bead `cng-yn6.7`):
  - Done: them canonical SQLite declaration live rows (`declaration_live_rows`), cho `SqliteDeclarationsStore` bootstrap tu typed snapshot roi ghi row-level vao live/projection tables, sua `SqliteBusinessSnapshotReader` uu tien live rows, va bo sung regression tests cho bootstrap + stale typed snapshot fallback.
  - Verify: `pnpm exec vitest run tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js --environment node`; `pnpm exec eslint server-v4/src/modules/declarations/sqliteDeclarationsStore.ts server-v4/src/modules/declarations/sqliteDeclarationRowsTable.ts server-v4/src/persistence/sqliteBusinessSnapshotReader.ts tests/server-v4/sqliteBusinessSnapshotReader.test.js tests/server-v4/sqliteDeclarationsStore.test.js`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_detect_changes()` van bao `CRITICAL` do `server/sqliteMigrations.js` nam tren helper dung chung va index quy nap file-level blast radius rong; pham vi diff thuc te chi la 4 file code/test cho declaration SQLite hot path.
  - Decision: xem day la phan con lai cuoi cung cua lane `cng-yn6`; sau khi reconcile tracker/docs, sync lane quay lai trang thai complete.
  - Next: none, tru khi user yeu cau commit/push hoac mo bead moi.

- Checkpoint 14 (SYNC-6 final verification + epic closure):
  - Done: chay verify bundle cuoi cho toan lane `cng-yn6`, close `cng-yn6.5`, close `cng-yn6.6`, va close epic `cng-yn6`; `bd ready` hien khong con issue mo.
  - Verify: `pnpm exec vitest run tests/storageClient.test.js tests/store.test.js`; `pnpm exec vitest run tests/apiContractScanner.test.js tests/server-v4/sharedSyncRoutes.test.js tests/server-v4/sharedSyncDeclarationPatch.test.js tests/server-v4/declarationsStore.test.js tests/server-v4/postgresDeclarationsRoute.test.js --environment node`; `pnpm exec eslint src/lib/storageClient.js server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts server-v4/src/modules/declarations/declarationsStore.ts server-v4/src/modules/declarations/sqliteDeclarationsStore.ts tests/storageClient.test.js tests/server-v4/sharedSyncDeclarationPatch.test.js tests/server-v4/sharedSyncRoutes.test.js`; `pnpm bd:check`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_detect_changes()` van bao `CRITICAL` vi diff chua commit gom `storageClient.js` hot path + declarations store/shared-sync helper + tracker docs; pham vi nay khop dung lane `cng-yn6` vua hoan tat.
  - Decision: xem `cng-yn6` da complete; buoc con lai chi la commit diff hien tai theo yeu cau nguoi dung.
  - Next: tao commit cho phan failure isolation + persistence hot path, sau do handoff rang repo khong con bead mo.

- Checkpoint 13 (SYNC-5 persistence hot path optimized):
  - Done: them batch-capable path optional cho `DeclarationsStore`, implement batch patch trong `SqliteDeclarationsStore`, va cho `patchSharedSyncDeclarations` uu tien batch mode de PATCH nhieu row khong con read/write full snapshot N lan.
  - Verify: `pnpm exec vitest run tests/server-v4/sharedSyncDeclarationPatch.test.js tests/server-v4/sharedSyncRoutes.test.js --environment node`; `pnpm exec vitest run tests/server-v4/declarationsStore.test.js tests/server-v4/postgresDeclarationsRoute.test.js --environment node`; `pnpm exec eslint server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts server-v4/src/modules/declarations/declarationsStore.ts server-v4/src/modules/declarations/sqliteDeclarationsStore.ts tests/server-v4/sharedSyncDeclarationPatch.test.js`.
  - Risk: batch optimization hien chi duoc bat tren SQLite compatibility store; Postgres van fallback per-row de tranh mo rong blast radius khi chua co nhu cau/perf harness rieng.
  - Decision: du scope cho `cng-yn6.5`; defer benchmark so lieu thuc te ve bead verify cuoi cung thay vi tao infra perf moi trong lane nay.
  - Next: chay verification bundle cuoi + close lane `cng-yn6`.

- Checkpoint 12 (SYNC-4 failure isolation closed):
  - Done: tach retry state read/write trong `src/lib/storageClient.js`, giu remote read path song song voi write backoff, khong hard-disable `remoteEnabled` cho write failure retryable, va bo sung regression test cho rollback + read-path survival.
  - Verify: `pnpm exec vitest run tests/storageClient.test.js tests/store.test.js`; `pnpm exec eslint src/lib/storageClient.js tests/storageClient.test.js`.
  - Risk: `tests/store.test.js` van in console error expected khi mock tra invalid sync response; day la noise hop le trong regression suite, khong phai test fail.
  - Decision: xem `cng-yn6.4` da dat muc tieu; chuyen active slice sang `cng-yn6.5` de toi uu hot path persistence phia server.
  - Next: impact analysis + toi uu `server-v4/src/app/shared-sync/sharedSyncDeclarationPatch.ts` va test regression/perf cho declaration patch path.

- Checkpoint 11 (sync baseline + canonical contract complete):
  - Done: mount `/api/v4/shared-sync` vao `buildV4App`, migrate `src/lib/storageClient.js` sang canonical bootstrap/storage/declarations endpoints, bo sung partial-refresh regression va test route canonical `tests/server-v4/sharedSyncRoutes.test.js`.
  - Verify: `pnpm exec vitest run tests/apiContractScanner.test.js tests/storageClient.test.js tests/server-v4/sharedSyncRoutes.test.js`; `pnpm exec eslint src/lib/apiContractScanner.js src/lib/storageClient.js tests/apiContractScanner.test.js tests/storageClient.test.js tests/server-v4/sharedSyncRoutes.test.js`; `gitnexus_detect_changes(scope=all)`.
  - Risk: `gitnexus_detect_changes()` bao HIGH vi `buildV4App` va `storageClient.js` nam tren hot path chung; symbol moi trong `server-v4/src/app/shared-sync/*` chua co trong index hien tai, va `flushPending()` van hard-disable remote khi write fail.
  - Decision: close `cng-yn6.1`, `cng-yn6.2`, `cng-yn6.3`; giu slice ke tiep tap trung vao failure isolation truoc khi toi uu persistence.
  - Next: thuc hien `cng-yn6.4` bang cach tach read/write failure policy trong `flushPending()` va bo sung regression cho write failure khong lam sap toan bo remote read path.

- Checkpoint 7 (Hard-gate cutover governance bootstrap):
  - Done: Tao epic `cng-m2r` + child beads `cng-m2r.1..cng-m2r.6`, tao board `docs/operations/v4-cutover-execution-board.md`, va them gate script `scripts/check-cutover-taskboard.mjs`.
  - Verify: `pnpm run cutover:check`; `pnpm exec vitest run tests/scripts/cutoverTaskboardCheck.test.js tests/scripts/v4CutoverPreflight.test.js --environment node`.
  - Risk: `bd` parser cat title/description khi tao issue co dau cach; tracker dung ID + board lam source-of-truth de tranh mat nghia.
  - Decision: enforce HARD_GATE o preflight command catalog (`cutover-governance-gate`) thay vi checklist thu cong.
  - Next: tiep tuc CUT-01/CUT-02 de xoa legacy auth fallback va legacy-compat routes theo phase dependencies.

- Checkpoint 8 (cng-m2r phased execution to CUT-04 complete):
  - Done: close `cng-m2r.1 -> cng-m2r.5`; hoan tat CUT-00..CUT-04 gates (contract gate, parity suite, `test:server-v4`, `healthcheck`, `test:backend`) va update board/open-backlog theo trang thai moi.
  - Verify: `pnpm run api:contract:report`; `pnpm run api:contract:gate`; `pnpm run verify:v4:parity`; `pnpm run build:server-v4`; `pnpm run healthcheck`; `pnpm run test:server-v4`; `pnpm run test:backend`; `pnpm run verify:v4:cutover-preflight -- --timeout-ms 120000`.
  - Risk: `pnpm run verify:v4:cutover-preflight -- --with-uat-smoke --timeout-ms 120000` dang fail o Playwright UAT (`account-management`, `team-management`, `import-flow`, va `report-viewer` navigation/schedule preview).
  - Decision: chuyen `cng-m2r.6` sang `in_progress`, giu phase hypercare mo de triage UAT smoke blocker.
  - Next: sua/triage Playwright UAT smoke cho CUT-05 va rerun preflight voi `--with-uat-smoke`.

- Checkpoint 9 (cng-m2r.6 UAT smoke closure complete):
  - Done: sua mock API auth/account payload compatibility (top-level + v4 envelope), harden Playwright route CORS mock, va close `cng-m2r.6` + epic `cng-m2r`.
  - Verify: `pnpm playwright test tests/playwright/account-management.spec.js tests/playwright/team-management.spec.js tests/playwright/import-flow.spec.js tests/playwright/report-viewer.spec.js --reporter=line`; `pnpm run verify:v4:cutover-preflight -- --with-uat-smoke --timeout-ms 120000`; `pnpm bd:safe -- ready`.
  - Risk: canh bao `node-cron` sourcemap va daemon timeout cua `bd` van ton tai nhung khong block gate.
  - Decision: chot CUT-05 UAT smoke blocker o trang thai resolved, chuyen tiep sang BAU theo `Next Suggested Slice`.
  - Next: giu nhip post-cutover monitoring Day0-Day7, mo bead moi neu co regression runtime.

- Checkpoint 10 (cutover documentation closure complete):
  - Done: xac nhan `docs/operations/v4-cutover-execution-board.md` da dong 100% o repo scope, archive/cap nhat cac tai lieu lien quan (`runbook`, `window-and-comms`, `owner matrix`, `checkpoint log`, `report template`, `release sign-off`, `big-bang status`) va them completion report thuc te `docs/operations/v4-hypercare-completion-report-2026-04-01.md`.
  - Verify: `pnpm bd:check`.
  - Risk: cac tai lieu archive van giu lane label lich su `cng-mbu.7`; future real cutover phai clone tu template/archive package thay vi xem day la runbook live.
  - Decision: coi cutover package da close hoan toan trong pham vi repository/manual engineering closeout; khong con open bead cho cutover.
  - Next: none, tru khi mo bead BAU/post-cutover moi do regression hoac runtime observation.

- Checkpoint 0 (session bootstrap):
  - Done: Tao parent bead `cng-0s2` + 4 child beads theo 4 slices; dat `Active Slice` sang `cng-0s2.4`.
  - Verify: `pnpm bd:safe -- children cng-0s2`.
  - Risk: `bd` CLI parse string co xu huong cat title/description theo token.
  - Decision: Dung ID + labels + Execution Matrix trong `task.md` lam nguon su that thay vi phu thuoc title bead.
  - Next: Chay Slice A theo no-skip gate (`impact -> code -> test -> lint -> update task/bead`).

- Checkpoint 1 (Slice A complete):
  - Done: Chuan hoa auth adapter trong `src/auth/localAuth.js` de doc ca v4 envelope (`data.user/data.account/data.accounts`) va legacy payload; update mock v4 auth trong `tests/helpers/mockApiState.js`.
  - Verify: `pnpm exec vitest run tests/auth.test.jsx tests/accountManager.staff.test.jsx --environment jsdom`; `pnpm exec eslint src/auth/localAuth.js tests/helpers/mockApiState.js tests/auth.test.jsx tests/accountManager.staff.test.jsx`.
  - Risk: `setSessionFromUser` co blast radius MEDIUM, da gioi han sua o tang parse payload, khong thay doi semantic session cache.
  - Decision: Dong `cng-0s2.4`, chuyen sang `cng-0s2.2`.
  - Next: Trien khai import disable reason UX va gate canImport nhat quan.

- Checkpoint 2 (Slice B complete):
  - Done: Them module `src/components/dataImporter/importGate.js` de chuan hoa gate `canImport`; dong bo shell + hook import flow; bo sung disabled reason tren `DataImporterFileActions`.
  - Verify: `pnpm exec vitest run tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx tests/dataImporterImportGate.test.js --environment jsdom`; `pnpm exec eslint src/components/dataImporter/importGate.js src/components/dataImporter/dataImporterShellProps.js src/components/dataImporter/DataImporterFileActions.jsx src/components/dataImporter/useDataImporterImportFlow.js src/components/dataImporter/useDataImporterWorkflowSession.js tests/dataImporterImportGate.test.js tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx`.
  - Risk: thay doi thong diep gate co the lam doi text assertion cua test UI khac; da them regression cho gate moi de giam hoi quy.
  - Decision: Dong `cng-0s2.2`, chuyen sang `cng-0s2.3`.
  - Next: Dong nhat export visibility/disable reason trong reporting scope sections + report viewer.

- Checkpoint 3 (Slice C complete):
  - Done: Them `reportingExportState` de thong nhat export gate theo permission/loading/error/summary/exporting; surfacing disabled reason cho staff/team section va detail cards; dong bo `useReportViewerActions` voi gate moi.
  - Verify: `pnpm exec vitest run tests/reportingScopeSections.test.jsx tests/reportViewer.test.jsx tests/reportingPanels.test.jsx tests/useReportViewerActions.test.jsx tests/reportingExportState.test.js --environment jsdom`; `pnpm exec eslint src/components/ReportViewer.jsx src/components/reporting/reportingExportState.js src/components/reporting/useReportViewerActions.js src/components/reporting/ReportingStaffSection.jsx src/components/reporting/ReportingTeamSection.jsx src/components/reporting/StaffDetailCard.jsx src/components/reporting/TeamDetailCard.jsx tests/reportingExportState.test.js tests/reportingScopeSections.test.jsx tests/useReportViewerActions.test.jsx`; `pnpm bd:check`.
  - Risk: helper gate moi disable export khi report co loi read-model de tranh xuat snapshot khong nhat quan; can giam sat UX neu van hanh muon cho phep xuat stale snapshot.
  - Decision: Dong `cng-0s2.3`, chuyen sang `cng-0s2.1`.
  - Next: Chay runtime smoke + full verification matrix va chot closure bead/package.

- Checkpoint 4 (Slice D complete + package closure):
  - Done: Chay full runtime closure matrix, dong `cng-0s2.1`, dong parent `cng-0s2`, va reconcile lai backlog/tracker.
  - Verify: `pnpm exec vitest run tests/auth.test.jsx tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/reportingScopeSections.test.jsx --environment jsdom`; `pnpm exec vitest run tests/server-v4/appShell.test.js tests/server.api.test.js --environment node`; `pnpm run test:playwright:runtime`; `pnpm exec eslint src/auth/localAuth.js src/components/ReportViewer.jsx src/components/dataImporter/importGate.js src/components/dataImporter/DataImporterFileActions.jsx src/components/dataImporter/dataImporterShellProps.js src/components/dataImporter/useDataImporterImportFlow.js src/components/dataImporter/useDataImporterWorkflowSession.js src/components/reporting/reportingExportState.js src/components/reporting/useReportViewerActions.js src/components/reporting/ReportingStaffSection.jsx src/components/reporting/ReportingTeamSection.jsx src/components/reporting/StaffDetailCard.jsx src/components/reporting/TeamDetailCard.jsx tests/helpers/mockApiState.js tests/auth.test.jsx tests/dataImporterImportGate.test.js tests/dataImporterShellProps.test.js tests/dataImporterFileActions.test.jsx tests/useDataImporterImportFlow.test.jsx tests/reportingExportState.test.js tests/reportingScopeSections.test.jsx tests/useReportViewerActions.test.jsx`; `pnpm bd:check`; `pnpm bd:safe -- ready`.
  - Risk: runtime smoke phu thuoc local seed credential (`admin/admin123`) va backend local (`:5000`) nen can giu bootstrap env nhat quan tren may khac.
  - Decision: Chot package `cng-0s2` o trang thai done, khong mo them refactor ngoai scope.
  - Next: none (cho user chi dao lane tiep theo).

- Checkpoint 5 (Hotfix report export audit runtime):
  - Done: Wire `createDefaultReportingRuntime()` vao `apps/api/src/startApiServer.js` de route `/api/v4/reporting/exports/audit` khong con tra `503` khi standalone backend chua inject reporting runtime.
  - Verify: `pnpm exec vitest run tests/appsApiStart.test.js --environment node`; `pnpm exec vitest run tests/server-v4/reportingExportRoutes.test.js --environment node`; `node -e "fetch('http://127.0.0.1:5000/api/v4/reporting/exports/audit?limit=5&page=1').then(async r=>{console.log(r.status);console.log(await r.text())})"`.
  - Risk: fallback runtime hien tra audit rong (`entries=[]`) va `exportReport` tra `501` (khong thay legacy export implementation day du trong standalone mode).
  - Decision: uu tien bo chan toast/runtime error tren frontend, giu API contract on dinh de UI khong bi fail.
  - Next: neu can du lieu audit/export that trong standalone, tiep tuc wire reporting domain implementation thay vi fallback runtime.

- Checkpoint 6 (Standalone reporting runtime complete):
  - Done: them `server-v4/src/modules/reporting/reportingRuntime.ts`, export qua `server-v4/src/index.ts`, va wire `apps/api/src/startApiServer.js` de standalone runtime dung reporting domain that (auth + audit list + CSV export + persistence) thay vi fallback rong.
  - Verify: `pnpm exec vitest run tests/server-v4/reportingRuntime.test.js tests/server-v4/reportingExportRoutes.test.js tests/appsApiStart.test.js tests/appsApiStartServer.test.js --environment node`; `pnpm exec eslint apps/api/src/startApiServer.js server-v4/src/index.ts server-v4/src/modules/reporting/reportingRuntime.ts tests/server-v4/reportingRuntime.test.js tests/appsApiStart.test.js tests/appsApiStartServer.test.js tests/server-v4/reportingExportRoutes.test.js`.
  - Risk: loader helper `loadCompiledRuntimeModule` khong duoc GitNexus index rieng nen impact gate chi xac nhan truc tiep cho `loadCompiledBuildV4App` (LOW, 0 upstream); pham vi sua da gioi han trong loader return contract.
  - Decision: giu fallback runtime lam duong lui cho custom `buildApp` injection/test harness, chi bat runtime that khi co `createRuntimePersistence + createStandaloneReportingRuntime`.
  - Next: cho user retest standalone `/api/v4/reporting/exports` va `/api/v4/reporting/exports/audit` tren moi truong local.

## Open Risks/Blockers

- [open] `bd` CLI parsing title/description nhieu tu khong on dinh; uu tien cap nhat status theo ID va ghi nghia chi tiet trong `task.md`.
- [open] Worktree dang co thay doi san tu truoc session (`.gitignore`, `docs/open-backlog.md`, `docs/operations/v4-cutover-evidence/*`); khong dong vao khi khong thuoc scope.
- [open] `cng-1se` da verify xanh nhung diff hien van nam local cho den khi user yeu cau commit; bead duoc giu `in_progress` de notebook/BD khop voi worktree, va neu tiep tuc o turn sau thi tranh tron lane khac vao cung commit.
- [closed] CUT-05 UAT smoke blocker da duoc resolve va verify xanh qua preflight `--with-uat-smoke` (manual evidence: `docs/operations/v4-cutover-evidence/2026-04-01T16-53-51-886Z-manual-cutover-preflight.{json,md}`).

- Last closed slice:
  - `cng-mbu` (Big-bang FE+BE redesign 6-8 week execution)
  - all child beads `cng-mbu.1 -> cng-mbu.8` da closed
  - `cng-mbu.7` (W8 Big-bang Cutover and Hypercare)
  - merged local completion gates: parity + preflight dry-run + backlog consistency

## Recent Completed Slices

- `cng-yn6.1` / `cng-yn6.2` / `cng-yn6.3` da hoan tat baseline sync lane:
  - notebook + backlog da reconcile theo epic `cng-yn6`
  - contract moi `/api/v4/shared-sync/*` da duoc mount va verify
  - `storageClient` da chuyen sang canonical API va co regression cho partial refresh

- `cng-mbu.7` da hoan tat W8 Big-bang Cutover and Hypercare lane o pham vi engineering package:
  - da co full runbook + owner/comms/hypercare templates
  - da co automation preflight command + test coverage
  - da xanh parity suite va bd consistency gate trong local verification

- `cng-mbu.6` da hoan tat Release Gates and Acceptance Closure:
  - `pnpm run api:contract:report` va `pnpm run api:contract:gate` deu xanh (`legacy routes: 0`)
  - `pnpm run verify:v4:parity` xanh (`passed=7/7 failed=0`)
  - UAT role-based checklist giu xanh (`19 passed`)
  - da chot artifact sign-off: `docs/operations/v4-release-gate-signoff-2026-04-01.md`

- `cng-mbu.5` da hoan tat W6-7 Hardening and UAT:
  - full regression lane xanh qua `pnpm run test:smoke:core`
  - parity baseline van xanh `pnpm run verify:v4:parity` (`passed=7/7 failed=0`)
  - hardening smoke xanh cho a11y/perf/security/auth route suites
  - UAT 2 nhom xanh qua Playwright batch 19 testcase (`19 passed`)
  - tiep tuc giu rehearsal evidence local-runtime tai `docs/operations/v4-rollout-evidence/2026-04-01T02-01-09-518Z-local-runtime.{json,md}`

- `cng-mbu.4` da hoan tat W5-6 Integration and Behavior Parity:
  - giu xanh parity gate `pnpm run verify:v4:parity` va rehearsal gate `pnpm run verify:v4:rehearsal`
  - bo sung regression `tests/appsApiStartServer.test.js` de khoa runtime loader behavior khi thieu `dist/server-v4/index.js` hoac thieu dependency transitive
  - bo sung error message ro nghia cho runtime transitive dependency missing trong `loadCompiledBuildV4App` de de triage tren moi truong rollout
  - capture evidence local runtime tai `docs/operations/v4-rollout-evidence/2026-04-01T00-18-51-947Z-local-runtime.{json,md}`

- `cng-7z0.30` da hoan tat storage sync error hardening:
  - them `src/lib/storageSyncErrors.js` de chuan hoa sync error (`code`, `message`, `hint`, `retryable`) cho network/offline/auth/http status
  - `src/lib/storageClient.js` bo sung sync error state (`lastErrorCode`, `lastErrorHint`, `lastErrorRetryable`, `lastRollback`) va rollback logic giu pending value moi nhat neu fail xay ra khi write cu dang in-flight
  - `scheduleRetry` nay chi retry khi loi retryable; loi non-retryable (vd `payload_too_large`, auth denied) khong lap retry timer
  - bo sung `tests/storageSyncErrors.test.js` va mo rong `tests/storageClient.test.js` de khoa cac contract moi
  - targeted verify da pass:
    - `pnpm exec eslint src/lib/storageClient.js src/lib/storageSyncErrors.js tests/storageClient.test.js tests/storageSyncErrors.test.js`
    - `pnpm exec vitest run tests/storageClient.test.js tests/storageSyncErrors.test.js`
    - `pnpm exec vitest run tests/store.test.js tests/useDataImporterSyncStatusToast.test.jsx tests/commandCenter.pinStorage.test.js`
- `cng-2k4.6` da hoan tat o muc tach alerts + notifications backend:
  - them `server-v4/src/modules/alerts/alertsLegacyDomain.js` de gom alert config/state persistence, review/unreview mutate flow, evaluate declaration alerts, va payload formatter/builders qua dependency injection
  - `server/index.js` nay chi con wiring domain (`createLegacyAlertsDomain`) va route registration (`registerLegacyNotificationRoutes`, `registerLegacyImportAlertRoutes`) thay vi giu khoi alert functions lon
  - bo sung regression `tests/server.alertLegacyDomain.test.js` va giu xanh `tests/server.alertLegacyRoutes.test.js`
  - targeted verify da pass:
    - `pnpm exec eslint server/index.js server-v4/src/modules/alerts/alertsLegacyDomain.js tests/server.alertLegacyDomain.test.js tests/server.alertLegacyRoutes.test.js tests/server.api.test.js`
    - `pnpm exec vitest run tests/server.alertLegacyDomain.test.js tests/server.alertLegacyRoutes.test.js --environment node`
    - `pnpm exec vitest run tests/server.api.test.js tests/server-v4/runtimeRoutes.test.js tests/server-v4/alertsRoutes.test.js --environment node`
- `cng-2k4.5` da xong o muc tach AI assistant backend module:
  - them `server-v4/src/modules/ai/ai.constants.js`, `server-v4/src/modules/ai/aiChatHistoryStore.js`, va `server-v4/src/modules/ai/aiLegacyRoutes.js` de gom constants + chat history + legacy `/api/ai/*` handlers
  - `server/index.js` nay chi con wiring dependency va `registerAiRoutes(app, deps)` thay vi giu mot khoi route lon, dong thoi giu nguyen route khong lien quan (`/api/rules/history`)
  - bo sung regression `tests/server.aiModules.test.js` (chat history store + route wiring) va cap nhat `tests/server.api.test.js` cho case tao tai khoan khong co quyen `aiAssistUse`
  - targeted verify da pass:
    - `pnpm exec eslint server/index.js server-v4/src/modules/ai/*.js tests/server.aiModules.test.js tests/server.api.test.js`
    - `pnpm exec vitest run tests/server.aiModules.test.js --environment node`
    - `pnpm exec vitest run tests/server.api.test.js --environment node -t "AI assistant API"`
- `cng-7z0.7` da xong o muc backend-detached ECUS sync queue:
  - them `server-v4/src/modules/declarations/declarationsImportJobService.ts` de tao/poll async ECUS commit jobs (`queued/running/completed/failed`) va gioi han memory retention cho job history trong runtime
  - `DeclarationsController` + `declarationsRoutes` them flow `POST /api/v4/declarations/imports/ecus-commit` voi payload `async: true` va endpoint poll `GET /api/v4/declarations/imports/ecus-jobs/:jobId`
  - `useDataImporterSync.js` + `dataImporterSyncQueue.js` luu `backendJobId/backendJobStatus`, poll job backend khi run/resume, va chi re-submit commit khi job cu khong con ton tai tren server
  - bo sung/refresh regression trong `tests/server-v4/postgresDeclarationsRoute.test.js` va `tests/useDataImporterSync.test.jsx`; cap nhat `server-v4/src/app/legacyCompatRoutes.ts` de inject day du `DeclarationsImportJobService` cho legacy importer aliases
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useDataImporterSync.test.jsx tests/server-v4/postgresDeclarationsRoute.test.js`
    - `pnpm exec eslint server-v4/src/modules/declarations/DeclarationsController.ts server-v4/src/modules/declarations/declarationsRoutes.ts server-v4/src/modules/declarations/declarations.module.ts server-v4/src/modules/declarations/declarationsImportJobService.ts server-v4/src/app/legacyCompatRoutes.ts src/components/dataImporter/dataImporterSyncQueue.js src/components/dataImporter/useDataImporterSync.js tests/server-v4/postgresDeclarationsRoute.test.js tests/useDataImporterSync.test.jsx`
- `cng-7z0.23` da hoan tat permission-aware global search lane:
  - `src/components/CommandCenter.jsx` nay them shortcut report workflow (`scope`, `dashboard`, `export`) va goi y `Người dùng: ...` khi tai khoan co quyen `accountManage`
  - module search tiep tuc dua tren `getVisibleAppTabs(currentUser)` nen khong can sua app-shell navigation definitions co blast radius MEDIUM
  - regression `tests/commandCenter.test.jsx` da khoa hai contract moi: report-focus navigation va user suggestion theo quyen
  - targeted verify da pass:
    - `pnpm exec vitest run tests/commandCenter.test.jsx tests/commandCenter.pinStorage.test.js tests/storageClient.test.js --environment jsdom`
    - `pnpm exec eslint src/components/CommandCenter.jsx tests/commandCenter.test.jsx tests/commandCenter.pinStorage.test.js tests/storageClient.test.js`
- `cng-7z0.25` da hoan tat contextual quick-help lane:
  - them `src/components/support/supportContextCatalog.js` va `src/components/support/SupportContextPanel.jsx` de map tab hien tai sang FAQ, tai lieu `docs/`, va tai nguyen dao tao de xuat
  - `src/components/SupportCenter.jsx` nay nhan `currentTabId`, ho tro `open:support` payload override context, va hien CTA sao chep duong dan tai lieu noi bo thay vi tao runtime link chet cho `docs/`
  - `src/App.jsx` truyen `activeTab` vao `SupportCenter`, bo sung regression `tests/supportCenter.context.test.jsx`, `tests/supportContextCatalog.test.js`, va giu xanh `tests/accessibility.test.jsx`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/accessibility.test.jsx tests/supportCenter.context.test.jsx tests/supportContextCatalog.test.js --environment jsdom`
    - `pnpm exec eslint src/components/SupportCenter.jsx src/components/support/SupportContextPanel.jsx src/components/support/supportContextCatalog.js src/App.jsx tests/accessibility.test.jsx tests/supportCenter.context.test.jsx tests/supportContextCatalog.test.js`
- `cng-2k4.22` da hoan tat text/lint hygiene lane:
  - them `* text=auto` vao `.gitattributes` de git xu ly line endings thay vi de lint/noise can thiep
  - full `pnpm lint` hien xanh sau cac backlog refactors, khong con can giu bead hygiene mo chi de theo doi warning cu
- `cng-7z0.22` da hoan tat backend-synced Command Center pin lane:
  - `server-v4/src/app/legacy-compat/legacyCompatShared.ts` + `legacyCompatStorageRoutes.ts` nay doc/ghi `kpi_command_center_pins_v1` qua `persistence.projections`, giu response shape tuong thich voi compat storage API
  - `src/lib/storageClient.js`, `src/components/command-center/pinStorage.js`, va `src/components/CommandCenter.jsx` nay hydrate/subscribe/write pin state qua shared storage va fallback local storage
  - bo sung regression `tests/server-v4/legacyCompatRoutes.test.js`, `tests/commandCenter.pinStorage.test.js`, `tests/commandCenter.test.jsx`, va `tests/storageClient.test.js`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/server-v4/legacyCompatRoutes.test.js --environment node`
    - `pnpm exec vitest run tests/commandCenter.pinStorage.test.js tests/commandCenter.test.jsx tests/storageClient.test.js --environment jsdom`
    - `pnpm exec eslint server-v4/src/app/legacy-compat/legacyCompatShared.ts server-v4/src/app/legacy-compat/legacyCompatStorageRoutes.ts src/components/CommandCenter.jsx src/components/command-center/pinStorage.js src/lib/storageClient.js tests/server-v4/legacyCompatRoutes.test.js tests/commandCenter.pinStorage.test.js tests/commandCenter.test.jsx tests/storageClient.test.js`
- `cng-7z0.24` da hoan tat unread notification lane:
  - `src/components/NotificationCenter.jsx` khong con auto-clear unread khi mo panel; unread badge chi ve 0 khi operator chu dong bam `Đánh dấu tất cả đã đọc`
  - them CTA bulk clear trong header panel va badge `Mới` tren event chua doc de phan biet ro muc vua den truoc khi triage
  - targeted verify da pass:
    - `pnpm exec eslint src/components/NotificationCenter.jsx tests/notificationCenter.test.jsx`
    - `pnpm exec vitest run tests/notificationCenter.test.jsx --environment jsdom`
- `cng-7z0.17` da hoan tat duplicate-detection lane cho MST assignment:
  - `src/components/mst-assignment/model/displaySelectors.js` nay sinh `conflictSummary` cho moi MST co nhieu giai doan dang cung hieu luc, gom active-stage count, assignee/team divergence, va goi y xu ly `giu / chuyen / tach vai tro`
  - `src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx` surfacing badge `Trung gan` tren bang, canh bao inline cho tung dong, va danh sach goi y xu ly nhanh tren group row de truong nhom chot thao tac ngay
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/mst-assignment/model/displaySelectors.js src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/filters/MstAssignmentHistoryFilterPanel.jsx tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx`
- `cng-7z0.18` da hoan tat filtered-history lane cho MST assignment:
  - `useMSTAssignmentHistoryWorkspace.js` nay loc `filteredHistoryEntries` theo su kien lich su thuc te cho create/update/delete va mốc chuyen trang thai `status:assigned/pending`, dong thoi `historyFilteredRowKeys` cung ap dung cho cac filter nay thay vi chi co action thuần
  - `MstAssignmentHistoryFilterPanel.jsx` doi copy thanh `Thao tac / Chuyen trang thai` de khop voi nghia moi cua timeline filter va quick favorite messaging cho status transition
  - cac lane current-state va export bao cao cho truong nhom sau do da duoc ship tiep trong `cng-7z0.19`, `cng-7z0.20`, va `cng-7z0.21`
- `cng-7z0.19` da hoan tat compact lead-view lane cho MST assignment:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentLeadViewWorkspace.js` de quan ly preset xem rut gon cho truong nhom, giu state `enabled/status/team` rieng voi history filter va reset page moi khi doi nhanh bo loc
  - `src/components/mst-assignment/filters/MstAssignmentStaffFilterPanel.jsx` nay co khu `Lead-view rút gọn` voi toggle, quick filters `Tất cả / Đã gán đủ / Chờ gán`, va combobox team; `src/components/MSTAssignment.jsx` tu dong khoa `Gom theo MST` khi lead-view bat
  - `src/components/mst-assignment/hooks/useMSTAssignmentDerivedRowsWorkspace.js` nay ap current-state filter theo assigned/pending + team ma khong dung chung `historyFilteredRowKeys`
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentLeadViewWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentDerivedRowsWorkspace.js src/components/mst-assignment/filters/MstAssignmentStaffFilterPanel.jsx tests/mstAssignmentStaffFilterPanel.test.jsx tests/useMSTAssignmentLeadViewWorkspace.test.jsx tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx`
    - `pnpm exec vitest run tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentStaffFilterPanel.test.jsx tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentLeadViewWorkspace.test.jsx --environment jsdom`
- `cng-7z0.20` da hoan tat company-name validation lane cho MST assignment:
  - `src/components/mst-assignment/model/companyName.js` bo sung warning builder cho ten cong ty qua dai va ky tu nghi ngo; `src/components/mst-assignment/table/CompanyNameCell.jsx` surfacing warning inline ngay ben duoi textarea va giu nguyen sanitize + auto-resize behavior
  - `tests/mstAssignment.company-name.test.jsx` nay khoa them contract warning model/UI de tranh hoi quy khi tiep tuc tach MST assignment ra cac module nho hon
  - targeted verify da pass:
    - `pnpm exec eslint src/components/mst-assignment/model/companyName.js src/components/mst-assignment/table/CompanyNameCell.jsx tests/mstAssignment.company-name.test.jsx`
    - `pnpm exec vitest run tests/mstAssignment.company-name.test.jsx --environment jsdom`
- `cng-7z0.21` da hoan tat export metadata lane cho MST assignment:
  - them `src/components/mst-assignment/model/exportDataset.js` de dung chung export dataset tu `rows + historyEntries`, suy ra `Người gán gần nhất` va `Cập nhật gần nhất` theo `rowKey` stage thay vi chi dua vao row hien tai
  - `useMSTAssignmentExportWorkspace.js` nay ho tro ca `xlsx` va `csv` tren cung mot pipeline lazy-load `xlsx`; `MSTAssignment.jsx` surfacing day du 4 quick actions `XLSX/CSV (lọc|tất cả)` de truong nhom export ngay tu working set hien tai
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/model/exportDataset.js tests/useMSTAssignmentExportWorkspace.test.jsx tests/mstAssignment.exportDataset.test.js`
    - `pnpm exec vitest run tests/useMSTAssignmentExportWorkspace.test.jsx tests/mstAssignment.exportDataset.test.js tests/useMSTAssignmentHistoryWorkspace.test.jsx --environment jsdom`
    - `pnpm exec vitest run tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentStaffFilterPanel.test.jsx tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentLeadViewWorkspace.test.jsx tests/mstAssignment.exportDataset.test.js --environment jsdom`
- `cng-7z0.6` da xong o muc surfacing tien trinh dong bo ECUS theo tung buoc:
  - them `syncProgressSteps` trong `useDataImporterSync.js` de track 4 phase thuc te: commit ECUS, refresh config/status/alerts, refresh declaration rows, va reload danh sach hien thi
  - day state moi qua `dataImporterSyncPanelProps.js` va `DataImporterSyncConfigPanel.jsx` de UI shell khong can tu tinh lai progress
  - cap nhat `DataImporterSyncPreviewPanel.jsx` thanh stepper co badge `dang chay` / `hoan tat` / `gap loi`, giu operator thay ro buoc nao dang active va chi tiet tung buoc
  - bo sung regression `tests/useDataImporterSync.test.jsx`, `tests/dataImporterSyncPreviewPanel.test.jsx`, `tests/dataImporterSyncPanelProps.test.js`, va re-verify seam `tests/useDataImporterContainerProps.test.jsx`
- `cng-7z0.9` va `cng-7z0.10` da xong o muc checklist + retry lane cho dong bo ECUS:
  - preflight checklist hien trang thai backend, SQL Server, thong tin ket noi, va khoang ngay truoc khi cho phep chay sync/resume
  - commit phase co retry/backoff tu dong, thong bao countdown than thien, va activity log de operator thay duoc lan thu/ly do thu lai
  - persisted job snapshot giu duoc tham so actor/range/include-exclude MST va cho phep resume tren lan mo lai tiep theo
  - bo sung `tests/dataImporterSyncQueue.test.js`, cap nhat `tests/useDataImporterSync.test.jsx`, `tests/dataImporterSyncPreviewPanel.test.jsx`, `tests/dataImporterSyncPanelProps.test.js`, `tests/useDataImporterWorkflowSession.test.jsx`, va `tests/useDataImporterContainerProps.test.jsx`
- `cng-7z0.8` da xong o muc canh bao conflict truoc overwrite:
  - `useDataImporterSync.js` gio tong hop preview conflict summary tu payload preview co san va chi bat confirm overwrite khi preview hien tai cho thay co declaration `existing` voi `changedFields`
  - `DataImporterSyncPreviewPanel.jsx` hien banner canh bao overwrite/locked/unchanged de operator thay ro tac dong truoc khi bam `Dong bo ngay`
  - cap nhat `dataImporterSyncPanelProps.js`, `useDataImporterWorkflowSession.js`, `useDataImporterSessionController.js`, `useDataImporterContainerProps.js`, `tests/useDataImporterSync.test.jsx`, `tests/dataImporterSyncPreviewPanel.test.jsx`, va `tests/dataImporterSyncPanelProps.test.js`
- `cng-7z0.11` da xong o muc lich su dong bo:
  - `dataImporterSyncQueue.js` gio luu `jobHistory` co gioi han cho cac job `completed/failed` va normalize `resultSummary` de ghi ro actor, thoi diem, khoang ngay, va so ban ghi bi tac dong
  - `useDataImporterSync.js` giu lich su nay xuyen session, cap nhat ngay sau moi lan sync xong, va expose `syncHistory` qua workflow/controller/container seam
  - `DataImporterSyncPreviewPanel.jsx` them block `Lich su dong bo gan day` de operator thay ngay lan chay, status, range, MST notice, va ket qua `imported/updated/skipped/locked`
  - bo sung regression `tests/dataImporterSyncQueue.test.js`, cap nhat `tests/useDataImporterSync.test.jsx`, `tests/useDataImporterWorkflowSession.test.jsx`, `tests/dataImporterSyncPanelProps.test.js`, va `tests/dataImporterSyncPreviewPanel.test.jsx`
- `cng-7z0.12` da xong o muc worker-backed XLSX parsing:
  - `dataImporterWorkbookParser.js` dung `dataImporterWorkbook.worker.js` de day `XLSX.read` sang worker module va chi fallback ve sync parser khi worker khong kha dung
  - `useDataImporterImportFlow.js` tiep tuc goi parser chung nen UI import flow nhan worker offload ma khong can doi contract caller
  - bo sung regression `tests/dataImporterWorkbookParser.test.js` cho worker-success, worker-error, va no-worker fallback
- `cng-7z0.13` da xong o muc lazy-load shell-level DataImporter:
  - `DataImporterShell.jsx` lazy-load cac dialog/panel nang cho `sync`, `preview`, `filters`, `results`, va `monitoring` theo tung workflow stage
  - shell workflow guide, summary cards, va banner van render ngay de giu nhan thuc ngu canh trong luc chunk con dang tai
  - cap nhat regression `tests/dataImporterShell.test.jsx` de khoa stage contract trong lazy boundary
- `cng-7z0.15` da duoc reconcile closed o muc wizard da ship san:
  - `DataImporterWorkflowGuide` da huong dan theo trang thai va goi y action theo tung buoc import/sync/save
  - `DataImporterShell.jsx` da chia workflow thanh 3 stage co heading, status badge, va target anchor rieng cho nguoi dung theo doi
  - bang chung regression nam o `tests/dataImporterWorkflowGuideState.test.js` va `tests/dataImporterShell.test.jsx`
- `cng-7z0.28` da xong o muc delivery channel + delivery status tracking:
  - them chon kenh giao (`email`, `report_center`, `download_bundle`) trong `ReportingSchedulePanel` va preview payload ngay trong form
  - hien delivery status chip, `lastDeliveryAt`, va `lastDeliveryError` tren schedule cards de nguoi van hanh thay nhanh lan giao gan nhat
  - dong bo contract luu/doc qua `packages/api-client/src/reportingClient.js`, `server-v4/src/modules/reporting/reportingScheduleNormalizer.ts`, `server-v4/src/modules/reporting/ReportingController.ts`, `server-v4/src/modules/reporting/reportingService.ts`, `server/reportingReadModels.js`, va `server/reportingScheduleMutations.js`
  - bo sung regression `tests/reportingPanels.test.jsx`, `tests/useReportViewerActions.test.jsx`, `tests/reportingClient.test.js`, `tests/server-v4/runtimeRoutes.test.js`, va `tests/server.api.test.js`
- `cng-7z0.29` da xong o muc local report templates:
  - them `ReportingTemplateControls.jsx` + `useReportViewerTemplates.js` de luu/ap dung/ghi de/xoa template report trong local storage trinh duyet
  - mo rong `useReportViewerPreferences.js` de sanitize/build/apply snapshot template cho report viewer state
  - cap nhat `ReportViewer.jsx` + `ReportingPanels.jsx` de template control song song voi bo loc/rule chon report
  - bo sung regression `tests/useReportViewerTemplates.test.jsx`, cap nhat `tests/useReportViewerPreferences.test.jsx`, `tests/reportingPanels.test.jsx`, va verify `tests/reportViewer.test.jsx`
- `cng-7z0.1` da xong o muc persist filter states cho KPI Adjustments:
  - them local-storage persistence theo user scope trong `useKpiAdjustmentFilters.js` cho `month`, `status`, `mine-only`, va `staff`
  - sanitize lai state restore de khong giu bo loc staff/mine-only sai khi auth scope thay doi
  - bo sung regression `tests/kpiAdjustments.hooks.test.jsx` va `tests/kpiAdjustments.test.jsx` de khoa remount restore flow
- `cng-7z0.2` da xong o muc paginate KPI Adjustments list:
  - them `useKpiAdjustmentPageSize.js` de persist `pageSize` rieng cho lane dieu chinh KPI
  - noi `usePagination` + `PageSizeControl` vao `KPIAdjustments.jsx` va `KpiAdjustmentListPanel.jsx` de hien page summary, prev/next controls, va hydrate page size sau remount
  - bo sung regression `tests/useKpiAdjustmentPageSize.test.jsx`, `tests/kpiAdjustmentListPanel.test.jsx`, va cap nhat `tests/kpiAdjustments.test.jsx`
- `cng-7z0.3` da xong o muc bulk approve/reject cho KPI Adjustments:
  - them `useKpiAdjustmentSelection.js` de quan ly selection state theo trang va select-all behavior
  - mo rong `KpiAdjustmentListPanel.jsx` voi checkbox cot dau, toolbar bulk action, va selection summary cho approver
  - cap nhat `KPIAdjustments.jsx` de bulk-loop `updateKpiAdjustmentStatus`, confirm/prompt note, va clear selection sau khi apply
  - bo sung regression `tests/useKpiAdjustmentSelection.test.jsx`, cap nhat `tests/kpiAdjustmentListPanel.test.jsx`, va them integration tests bulk approve/reject trong `tests/kpiAdjustments.test.jsx`
- `cng-7z0.4` da xong o muc quick link tra cuu lien quan trong KPI Adjustments:
  - them `Mở MST` ngay trong list/detail dialog va link theo tung tham chieu to khai de approver jump sang workspace dich nhanh hon
  - tan dung `emitCommand("navigate:tab")` de nhay den `mst/review` hoac `import/review` thay vi mo them prop drilling moi
  - copy lookup value (MST/so to khai) vao clipboard theo best-effort de nguoi dung paste ngay o workspace dich khi can
  - khoa regression command bus trong `tests/kpiAdjustmentListPanel.test.jsx` va `tests/kpiAdjustmentDialogs.test.jsx`
- `cng-7z0.5` da xong o muc quan ly cau hinh diem mac dinh truc tiep trong UI:
  - them summary `Cấu hình đang áp dụng` vao `KpiAdjustmentFormPanel.jsx` de approver thay ngay default unit/mode/license points cua hạng mục dang chon
  - them quick action `Chỉnh cấu hình hạng mục này` de mo `KpiAdjustmentSettingsDialog` theo dung category dang thao tac, kem focus banner va reorder card
  - cap nhat `useKpiAdjustmentForm.js` + `KPIAdjustments.jsx` de giu context `settingsFocusCategory` va khoa regression trong `tests/kpiAdjustmentDialogs.test.jsx` / `tests/kpiAdjustments.test.jsx`
- `cng-7z0.27` da xong o muc executive dashboard snapshot:
  - them `ReportingExecutiveSummaryPanel.jsx` + `reportingExecutiveSummaryModel.js` de tong hop KPI/decl, top staff, team concentration, pending adjustments, va deviation signals
  - cap nhat `ReportingDashboardOverview.jsx` de surfacing executive summary truoc summary cards/trend/top staff widgets
  - bo sung regression `tests/reportingExecutiveSummaryPanel.test.jsx` va cap nhat `tests/reportingDashboardOverview.test.jsx`
- `cng-7z0.26` da xong o muc schedule preview:
  - them preview next-run / outputs / recipients / data-source vao `ReportingSchedulePanel`
  - cap nhat `tests/reportingPanels.test.jsx` va `tests/playwright/report-viewer.spec.js` de khoa jsdom + browser runtime
- `cng-2k4.22 / slice I` da xong o muc report shell focus va loading fallback regression coverage:
  - mo rong `tests/playwright/lazy-tab-shell.spec.js` de khoa fallback focus khi workflow guide nhay sang `Báo cáo KPI` trong luc `ReportCenterPanel` chunk con dang treo
  - mo rong `tests/playwright/report-viewer.spec.js` de khoa handoff focus tu action `Tới khu export`
  - them `tests/kpiCalculator.navigation.test.jsx` de khoa loading status + fallback focus o jsdom contract level
- `cng-2k4.22 / slice F` da xong o muc pagination hook hygiene:
  - memoize `safeItems` trong `src/hooks/usePagination.js` de on dinh dependency cua `currentPageItems`
  - verify lai `tests/mstAssignment.pagination.test.jsx` vi day la harness call truc tiep theo GitNexus impact
- `cng-2k4.22 / slice E` da xong o muc design-system hook hygiene:
  - on dinh dependency cua `useChartPalette` trong `src/designSystem/hooks.js`
  - verify lai `tests/reportViewer.test.jsx` vi day la caller truc tiep theo GitNexus impact
- `cng-2k4.22 / slice D` da xong o muc config lint hygiene:
  - bo bien `isWindows` khong duoc dung trong `eslint.config.js`
  - giu nguyen lint contract, chi cat warning level config
- `cng-2k4.22 / slice C` da xong o muc runtime lint hygiene cho filter preset hook:
  - bo binding `err` khong duoc dung trong `parseJsonSafely` cua `src/hooks/useFilterPresets.js`
  - verify lai caller-side test `tests/useDataImporterSessionController.test.jsx` de khoa contract preset session
- `cng-2k4.22 / slice B` da xong o muc lint hygiene cho test-only files:
  - bo 4 warning unused-var ro rang trong `tests/auditLog.test.jsx`, `tests/reportViewer.test.jsx`, `tests/server.api.test.js`, va `tests/store.test.js`
  - giu nguyen hanh vi test, chi cleanup binding/tham so du thua
- `cng-2k4.22 / slice A` da xong o muc runtime text hygiene:
  - doi nhan fallback `Runtime error` thanh `Lỗi runtime` trong `RuntimeErrorBoundary`
  - cap nhat unit/browser regression de khoa visible copy moi tren shell error states
  - bead lon `cng-2k4.22` van con mo cho nhung phan lint hygiene va text cleanup khac
- `cng-7z0.34` da xong o muc artifact QA cuoi sprint cho giao dien:
  - them `docs/operations/ui-sprint-qa-checklist.md` de chot command matrix, manual smoke checks va cach ghi nhat ky verify
  - cap nhat `docs/operations/ui-verification-log.md` thanh log theo phien va noi truc tiep den checklist nay
  - cap nhat `docs/ux-improvement-backlog.md` + `docs/open-backlog.md` de dong slice tai lieu nay
- `cng-2k4.21` da xong voi browser runtime regression coverage cho lazy shell tabs:
  - them `tests/playwright/lazy-tab-shell.spec.js` de khoa flow `Mở audit trail` khi `AuditLog` chunk dang delay va khi chunk fail
  - bo duplicate `app-tab-root-reports` trong `src/components/workflows/ReportCenterPanel.jsx` de giu root target unique va helper E2E on dinh
  - harden `src/components/ExportAuditReport.jsx` cho payload summary/total thieu field so, tranh runtime error trong audit workspace
- `cng-2k4.20` da xong o muc accessibility/loading polish sau lazy admin tab split:
  - doi `TabPanel` trong `src/components/KPICalculator.jsx` thanh root wrapper focusable co `id` on dinh cho moi tab, khong con phu thuoc vao inner workflow panel moi co focus target
  - bo sung loading fallback semantics voi `role="status"` + `aria-live="polite"` de lazy tab loading duoc announce dung cho screen reader
  - them fallback focus tu workflow-step target ve `getAppTabRootId(tab)` khi lazy child anchor chua mount, giu handoff on dinh cho `navigationIntent`
  - mo rong `tests/kpiCalculator.lazyTabs.test.jsx` de khoa contract loading status + focus target trong luc tab `adjustments` con dang lazy resolve
- `cng-2k4.19` da xong o muc code splitting cho heavy admin tabs:
  - doi `DataImporter`, `HQAgencyManager`, `MSTWorkflowPanel`, `KPIAdjustmentsWorkflowPanel`, va `ReportCenterPanel` trong `src/components/KPICalculator.jsx` sang `React.lazy(...)`
  - them `loadedTabs` state de chi mount tab content sau lan truy cap dau tien, tranh keo cac module nang vao route bootstrap cua shell
  - bo sung regression test `tests/kpiCalculator.lazyTabs.test.jsx` va cap nhat `tests/kpiCalculator.errorBoundary.test.jsx` de dong bo voi lazy import timing
  - targeted verify da pass: eslint batch `KPICalculator + errorBoundary test + lazyTabs test`, vitest batch `auth + errorBoundary + lazyTabs`
- `cng-2k4.16` da xong o muc giam kich thuoc `HQAgencyManager.jsx`:
  - tach header/history/filter/import toolbar thanh `src/components/hq-agency-manager/HQAgencyManagerControls.jsx`
  - giu shell `HQAgencyManager.jsx` cho orchestration state/save/import va dua file goc xuong 674 dong, dat duoi target kich thuoc module
  - bo sung regression test `tests/hqAgencyManagerControls.test.jsx` va verify lai `tests/hqAgencyManager.test.jsx`
- `cng-2k4.17` da xong o muc giam kich thuoc `TeamManager.jsx`:
  - tach toolbar, member workspace, va company table thanh 3 panel rieng duoi `src/components/team-manager/`
  - giu shell `TeamManager.jsx` cho orchestration state/save flow va dua file goc xuong 790 dong, vuot target kich thuoc module
  - bo sung regression tests cho tung panel moi va verify lai cung `TeamManagerHistoryPanel`
- `cng-2k4.18` da xong o muc lazy-load `xlsx` cho cac luong Excel tren client:
  - them `src/lib/loadXlsx.js` de memoize dynamic import `xlsx` va cat static dependency khoi cac shell UI/hook
  - refactor `TeamManager`, `HQAgencyManager`, `dataImporter/*`, `useMSTAssignmentExportWorkspace`, va `useMSTAssignmentImportSaveWorkspace` sang runtime lazy-load / injected loader
  - bo static `xlsx` khoi `src/components/mst-assignment/model/importSheet.js` bang local Excel serial date parser, tranh model file nay tiep tuc keo `xlsx` vao main bundle
  - targeted verify da pass: vitest jsdom batch cho `mst-assignment + dataImporter + HQAgencyManager` va eslint batch tren toan bo file da doi
- `cng-2k4.6` da xong o muc alerts + notifications module extraction cho server-v4:
  - them module `server-v4/src/modules/alerts/*` de expose canonical alert surface duoi `/api/v4/alerts`
  - `buildV4App`/`moduleCatalog`/`server-v4` public exports da mount runtime moi va dua `alerts` vao rollout health metrics
  - `server/index.js` da adapter legacy alert helpers sang runtime v4, giu `server/index.js` la source of truth cho config/evaluation/notification stream trong giai doan parity
  - `server/v4RolloutMount.js` va `tests/v4RolloutMount.test.js` da dua `alerts` vao wave-2 legacy selector, phu hop voi thuc te modules dang mount
  - targeted verify da pass: eslint batch alerts/build wiring, `pnpm run typecheck:server-v4`, va vitest batch `alertsRoutes + appShell + v4RolloutMount`
- `cng-2k4.4` da xong o muc backup module extraction cho server-v4:
  - them `server-v4/src/modules/backup/backup.module.ts`, `backupRoutes.ts`, `backupRuntime.ts` de mount `GET /summary`, `GET /files`, `POST /run`, va `POST /schedule` duoi `/api/v4/backups`
  - `server-v4/src/app/build-v4-app.ts` va `server-v4/src/app/module-catalog.ts` da mount module moi; `server-v4/src/index.ts` export runtime adapter de legacy server co the reuse
  - `server/index.js` da truyen `backupDomain`/`saveBackupConfig`/audit helpers vao runtime v4, giu persisted backup config state khi mount qua legacy app
  - bo sung `tests/server-v4/backupRoutes.test.js`, cap nhat `tests/server-v4/appShell.test.js`; targeted eslint + vitest da pass
  - follow-up `restore` da duoc hoan tat ngay 2026-03-28:
    `POST /api/v4/backups/restore`, reset cached SQLite auth handle truoc khi thay file DB, va targeted typecheck/eslint/vitest deu da pass
- `cng-2k4.7` da xong o muc numbered SQLite schema migrations:
  - them `server/sqliteMigrations.js` de quan ly `schema_migrations` va chay migration co danh so cho kv/auth/export-audit/reporting/business-snapshot/team-roster
  - `server/index.js`, `server/reportingProjectionSqlite.js`, `server/businessSnapshotSqlite.js`, `server/teamRosterSqlite.js`, va cac `Sqlite*Store` ben `server-v4` da delegate sang migration runner thay vi tu bootstrap bang `CREATE TABLE IF NOT EXISTS`
  - bo sung regression `tests/sqliteMigrations.test.js` va cap nhat `tests/reportingProjectionSqlite.test.js`, `tests/server.seed.test.js` de khoa migration history + legacy backfill path
  - bead `cng-2k4.7` da duoc close ngay 2026-03-31 sau khi re-verify eslint + vitest cua lane migration
  - targeted verify da pass:
    - `pnpm exec eslint server/sqliteMigrations.js server/index.js server/businessSnapshotSqlite.js server/reportingProjectionSqlite.js server/teamRosterSqlite.js server-v4/src/modules/auth/sqliteAuthStore.ts server-v4/src/modules/declarations/sqliteDeclarationsStore.ts server-v4/src/modules/hq-agencies/sqliteHqAgenciesStore.ts server-v4/src/modules/kpi-adjustments/sqliteKpiAdjustmentsStore.ts server-v4/src/modules/kpi-rules/sqliteKpiRulesStore.ts server-v4/src/modules/teams/sqliteTeamsStore.ts tests/sqliteMigrations.test.js tests/server.seed.test.js tests/reportingProjectionSqlite.test.js`
    - `pnpm exec vitest run tests/sqliteMigrations.test.js tests/server.seed.test.js tests/reportingProjectionSqlite.test.js --environment node`
- `cng-2k4.1` da hoan tat canonical auth v4 cutover cho client account flows:
  - doi `src/auth/localAuth.js` sang `/api/v4/auth/*` cho login/session/logout + account/password mutations
  - cap nhat auth/account test assertions va Playwright login helper sang canonical route
  - chuan hoa `tests/helpers/mockApiState.js` theo v4 route, dong thoi giu `src/demo/demoMode.js` va `tests/helpers/mockApi.js` nhan ca legacy route de bao toan compat ngoai scope
  - targeted verify da pass: eslint batch auth files, `vitest.frontend` cho `tests/auth.test.jsx` + `tests/accountManager.staff.test.jsx`, `pnpm build`, va `pnpm exec playwright test tests/playwright/account-management.spec.js --config=playwright.config.mjs --workers=1`
- `cng-7z0.33` da hoan tat regression coverage cho filter va sync runtime:
  - mo rong `tests/playwright/sync-flow.spec.js` de cover payload propagation cua `from/to/includeTaxCodes/excludeTaxCodes` giua `Xem trước dữ liệu` va `Đồng bộ ngay`
  - them runtime assertion cho o `Tìm nhanh danh sách tờ khai` de bao ve filter behavior tren du lieu preview sau khi sync preview duoc promote sang bang review
  - targeted verify da pass: `pnpm exec eslint tests/playwright/sync-flow.spec.js` va `pnpm exec playwright test tests/playwright/sync-flow.spec.js --config=playwright.config.mjs --workers=1`
- `cng-2k4.13` da hoan tat pass xac minh runtime + refresh `Checklist.md`:
  - them `tests/playwright/import-monitoring.spec.js` de cover thao tac `Chạy kiểm tra` trong panel `Đối soát C/O` va assert khong con `HTTP 500`/`Lỗi đối soát` tren preview app
  - cap nhat `Checklist.md` de nang hang muc `Lỗi đối soát C/O` len `[x]` va bo sung references runtime cho `Export Excel` o `Import Data` cung shell `Điểm KPI +/- Thêm`
  - targeted verify da pass: `pnpm exec eslint tests/playwright/import-monitoring.spec.js` va `pnpm exec playwright test tests/playwright/import-monitoring.spec.js --config=playwright.config.mjs --workers=1`
- `cng-2k4.21` da hoan tat Playwright smoke coverage cho admin adjustments + health:
  - them `tests/playwright/adjustments-health.spec.js` de verify admin mo duoc workflow `Điểm KPI +/- Thêm` voi du 3 chang van hanh va health tab `Sức khỏe dữ liệu` voi heading/overview triage chinh
  - fix selector nut refresh trong health tab bang cach scope vao match dau tien, tranh strict-mode failure khi UI render hai nut `Đang tải…`
  - targeted verify da pass: `pnpm exec eslint tests/playwright/adjustments-health.spec.js` va `pnpm exec playwright test tests/playwright/adjustments-health.spec.js --config=playwright.config.mjs --workers=1`
- `cng-2k4.12` da hoan tat process-level logging + legacy compat error envelope:
  - `apps/api/src/startApiServer.js` dang ky logging hooks cho `unhandledRejection` va `uncaughtExceptionMonitor`, cleanup listener khi `runtime.close()` de tranh ro listener khi test/start lai runtime
  - `server-v4/src/app/legacy-compat/legacyCompatShared.ts` chuan hoa `handleLegacyAuthError(...)` ve nested error envelope cung format voi `BaseController`
  - `server-v4/src/app/legacy-compat/legacyCompatStorageRoutes.ts` chuan hoa 404 `unknown storage key` theo nested error envelope
  - bo sung regression `tests/appsApiStart.test.js` cho process hook lifecycle, cap nhat `tests/server-v4/legacyCompatRoutes.test.js` cho 401/404 legacy compat errors; targeted eslint + vitest da pass
- `cng-2k4.11` da hoan tat thay `bcrypt.hashSync` o auth request paths:
  - them `hashPassword` async trong `server-v4/src/modules/auth/authShared.ts`
  - doi `server-v4/src/modules/auth/authService.ts` sang async hashing cho create/reset/change password
  - don gian hoa `server-v4/src/app/legacy-compat/legacyCompatShared.ts` bang cach delegate password mutations ve `AuthService`, giu dong bo session invalidation giua canonical va legacy compat auth routes
  - bo sung regression `tests/server-v4/legacyCompatRoutes.test.js` cho legacy password reset + self-change flow; targeted eslint + vitest da pass
- `cng-2k4.10` da hoan tat CSRF protection cho mutation routes:
  - them `server-v4/src/app/csrfProtection.ts` de enforce CSRF cho cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` o build path trung tam `buildV4App`, dong thoi hydrate `kpi_csrf` cookie khi session da ton tai
  - cap nhat `server-v4/src/modules/auth/authShared.ts` de session helper set/clear dong bo `kpi_session` va `kpi_csrf`
  - cap nhat `src/auth/localAuth.js` de frontend tu doc `kpi_csrf` cookie va gan `X-CSRF-Token` cho unsafe requests, giu thay doi toi thieu tren `fetchWithAuth`
  - bo sung `tests/server-v4/csrfProtection.test.js`, cap nhat `tests/server-v4/authRoutes.test.js`, `tests/server-v4/legacyCompatRoutes.test.js`, va `tests/auth.test.jsx`; targeted eslint + vitest da pass
- `HQAgencyManager.jsx` da giam tu 1065 dong xuong 804 dong sau khi tach bang du lieu/history panel ra module rieng, giu shell tap trung vao orchestration/state.
- Da them `src/components/hq-agency-manager/HQAgencyTable.jsx` de rut toan bo bang agency, history details, datalist, va row actions khoi shell.
- Da tiep tuc dung `src/components/hq-agency-manager/hqAgencyManagerModel.js` cho cac pure helper/view-model de tranh de presentation module moi phai lap lai formatting logic.
- Bo sung regression test moi:
  - `tests/hqAgencyManagerModel.test.js`
  - `tests/hqAgencyTable.test.jsx`
- Cap nhat `tests/hqAgencyManager.test.jsx` de giu regression coverage khop voi wiring moi cua shell.
- Targeted verify da pass:
  - `pnpm exec eslint src/components/HQAgencyManager.jsx src/components/hq-agency-manager/HQAgencyTable.jsx src/components/hq-agency-manager/hqAgencyManagerModel.js tests/hqAgencyManager.test.jsx tests/hqAgencyManagerModel.test.js tests/hqAgencyTable.test.jsx`
  - `pnpm exec vitest run tests/hqAgencyManager.test.jsx tests/hqAgencyManagerModel.test.js tests/hqAgencyTable.test.jsx --environment jsdom`
- `AccountManager.jsx` da giam tu 1142 dong xuong 786 dong, dat duoi nguong module muc tieu cho slice nay.
- Da them `src/components/account-manager/accountManagerPermissions.js` de tach metadata quyen, permission grouping helpers, va shared class tokens khoi shell.
- Da them `src/components/account-manager/accountManagerFormState.js` de gom draft state mac dinh cho create-account flow, tranh lap object literal trong shell.
- Da them `src/components/account-manager/AccountCreateFormPanel.jsx` de rut toan bo phan tao tai khoan + permission create section khoi shell.
- Da them `src/components/account-manager/AccountPermissionsDialog.jsx` de rut toan bo presentation cua permission dialog khoi shell, trong khi `AccountManager` giu lai scroll state + auth callbacks.
- Bo sung regression test moi:
  - `tests/accountManagerPermissions.test.js`
  - `tests/accountManagerFormState.test.js`
  - `tests/accountCreateFormPanel.test.jsx`
  - `tests/accountPermissionsDialog.test.jsx`
- Targeted verify da pass:
  - `pnpm exec eslint src/components/AccountManager.jsx src/components/account-manager/accountManagerPermissions.js src/components/account-manager/accountManagerFormState.js src/components/account-manager/AccountCreateFormPanel.jsx src/components/account-manager/AccountPermissionsDialog.jsx tests/accountManager.staff.test.jsx tests/accountManagerPermissions.test.js tests/accountManagerFormState.test.js tests/accountCreateFormPanel.test.jsx tests/accountPermissionsDialog.test.jsx`
  - `pnpm exec vitest run tests/accountManager.staff.test.jsx tests/accountManagerPermissions.test.js tests/accountManagerFormState.test.js tests/accountCreateFormPanel.test.jsx tests/accountPermissionsDialog.test.jsx --environment jsdom`
- `DataHealthDashboard.jsx` da giam tu 1060 dong xuong 742 dong, dat duoi nguong module muc tieu cho slice nay.
- Da them `src/components/data-health-dashboard/DataHealthPolicyConfigSection.jsx` de tach toan bo section policy form/header/action bar khoi shell.
- Da them `src/components/data-health-dashboard/dataHealthDashboardViewModels.js` de gom phan build card/panel props thuần ra khoi shell, giu JSX chinh gon va de test hon.
- Da bo sung regression test moi:
  - `tests/dataHealthPolicyConfigSection.test.jsx`
  - `tests/dataHealthDashboardViewModels.test.js`
- Targeted verify da pass:
  - `pnpm exec eslint src/components/DataHealthDashboard.jsx src/components/data-health-dashboard/DataHealthPolicyConfigSection.jsx src/components/data-health-dashboard/dataHealthDashboardViewModels.js tests/dataHealthPolicyConfigSection.test.jsx tests/dataHealthDashboardViewModels.test.js`
  - `pnpm exec vitest run tests/dataHealthPolicySourcesPanel.test.jsx tests/dataHealthPolicyConfigSection.test.jsx tests/dataHealthDashboardViewModels.test.js tests/dataHealthActivityFeedsPanel.test.jsx tests/dataHealthInfrastructureStatusPanel.test.jsx tests/dataHealthMetricsAlertsPanel.test.jsx tests/dataHealthStorageOverviewPanel.test.jsx`
- `cng-svm` da hoan tat tach `buildStatusViewModel` khoi `MSTAssignment` sang `src/components/mst-assignment/model/statusViewModel.js`; shell hien import lai helper moi cho luong table/history status chip va giu nguyen contract cua cac panel/workspace da tach truoc do.
- `cng-hfy` da hoan tat tach `formatHistoryTime` va `HISTORY_FIELD_LABELS` khoi `MSTAssignment` sang `src/components/mst-assignment/model/historyFormatting.js`; shell hien import lai helper moi cho luong history/timeline formatting va giu nguyen contract cua cac workspace da tach truoc do.
- `cng-kun` da hoan tat tach `tidyMST` va `makeRowKey` khoi `MSTAssignment` sang `src/components/mst-assignment/model/rowIdentity.js`; shell hien import lai helper moi cho luong row identity va giu nguyen contract cua cac workspace da tach truoc do.
- `cng-w2c` da hoan tat tach `findCell`, `toISO`, va `headerAliases` khoi `MSTAssignment` sang `src/components/mst-assignment/model/importSheet.js`; shell hien import lai helper moi cho luong import Excel, con regression test parsing da duoc tach rieng.
- `cng-d5g` da hoan tat tach `formatISODate`, `normalizeStatusLabel`, `computeStoredStatus`, va `computeStatusDisplay` khoi `MSTAssignment` sang `src/components/mst-assignment/model/statusDate.js`; shell hien import lai helper moi va giu nguyen contract truyen vao add-form/import-save/row-mutations/export/table panel.
- `cng-jix` da hoan tat hop nhat `goToFirstPage` wiring khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentPageResetWorkspace.js`; shell hien dung mot callback reset-page on dinh de feed cho add-form/history/import/staff/view workspace thay vi lap lai 5 lambda `setPageRef.current(1)`.
- `cng-tai` da hoan tat tach company-name helpers khoi `MSTAssignment` sang `src/components/mst-assignment/model/companyName.js`; entry file hien chi giu `CompanyNameCell` component va import helper moi, con regression test company-name da tro helper import sang module rieng.
- `cng-eg4` da hoan tat tach derived-data workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentDerivedRowsWorkspace.js`; shell hien chi giu wiring `filtered`, `groupedStages`, `displayList`, con hook moi gom pipeline loc/uu tien row moi import va bridge sang grouped/aggregated selectors.
- `cng-6d3` da hoan tat tach search/view controls workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentViewControlsWorkspace.js`; shell hien chi giu wiring cho `search`, `applyFrom`, `groupByMST`, va header actions, con hook moi gom state dieu khien header + search reset page flow.
- `cng-7db` da hoan tat tach staff-filter workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentStaffFilterWorkspace.js`; shell hien chi giu wiring `staffFilter` + panel props, con hook moi gom state filter nhan vien, page-reset flow, va quick-favorite alerts.
- `cng-xkg` da hoan tat tach bootstrap workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js`; shell hien chi giu wiring `rosterTeams`, con hook moi gom roster subscription, initial `getMSTMap` hydrate, va bridge setRows/setOriginalRows.
- `cng-5dp` da hoan tat tach export workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js`; shell hien chi giu wiring `exportRowsToExcel(scope)`, con hook moi gom `filtered/all` scope selection, workbook build, timestamped filename, va empty-state alert.
- `cng-5r6` da hoan tat tach timeline dialog workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js`; shell hien chi giu wiring cho `timelineDialogState`, `handleOpenTimelineGroup`, `handleOpenAllTimelines`, va `handleTimelineDialogOpenChange`.
- `cng-cxh` da hoan tat tach history workspace khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js`; shell hien chi giu wiring cho `refreshHistory`, history filter state, derived counters, quick favorites, va filtered row-key mapping.
- `cng-bxf` da hoan tat tach row commit workflow khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js`; shell hien chi giu wiring props cho bang, con hook moi gom `originalMap`, row diff detection, `rowHasChanges`, va `commitRow` save side effects.
- `cng-7j8` da hoan tat tach add-form workflow/state khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentAddFormWorkspace.js`; shell hien chi giu wiring props cho button/panel/table, con hook moi gom `showAddForm`, `draft`, `addError`, open/close flow, prefill tu stage hien tai, draft field handlers, va submit orchestration.
- `cng-czt` da hoan tat tach row-mutation orchestration khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentRowMutations.js`; shell hien chi giu wiring props cho panel, con hook moi gom `updateRow`, assignee select handlers, va `removeRow`.
- `cng-elr` da hoan tat tach file-input/import/save orchestration khoi `MSTAssignment` sang `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js`; shell hien chi giu wiring props, con hook moi gom `fileRef`, `selectedFileName`, `handleFileChange`, `onImportXLSX`, `onSave`, va `markRecentlyImported`.
- `cng-a4y` da hoan tat tach pure helper `sortMSTRows`, grouped stages, aggregated-by-MST rows, display list, va timeline map sang `src/components/mst-assignment/model/displaySelectors.js`; `src/components/MSTAssignment.jsx` da bo duplicate `groupedStages2`/`groupedStages` va giam con 2969 dong sau khi verify bang test moi `tests/mstAssignment.displaySelectors.test.js`.

- `cng-oe3` da duoc dong nhu bead trung lap voi `cng-4zp`; task tach `KpiAdjustmentFormPanel` da hoan tat o slice truoc.
- `cng-pvx` da hoan tat tach block bang du lieu/paging khoi `src/components/MSTAssignment.jsx` thanh `src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx`, giu nguyen orchestration callback tren shell va bo sung regression test panel moi.
- `cng-sz6` da hoan tat tach form them MST khoi `src/components/MSTAssignment.jsx`; file goc gio chi giu orchestration/callback, con UI form da duoc rut thanh panel rieng va bo sung regression test moi.
- `cng-u40` da dong bead sau khi tach xong `MstAssignmentHistoryFilterPanel`; block bo loc lich su thay doi da duoc rut thanh panel rieng va verify bang regression test moi.
- `cng-c6v` da dong bead sau khi tach xong `MstAssignmentStaffFilterPanel`; `src/components/MSTAssignment.jsx` da rut duoc block bo loc nhan vien phu trach + quick favorites thanh panel rieng va khoa bang regression test moi.
- `cng-ejo` da dong bead sau khi tach xong `KpiAdjustmentOverviewPanel`; `src/components/KPIAdjustments.jsx` hien con 564 dong.
- `cng-b9t` da dong bead sau khi tach xong `MstAssignmentTimelinePanel`; `src/components/MSTAssignment.jsx` tiep tuc giam shell orchestration quanh timeline.
- `cng-xyq.9` da duoc verify lai bang targeted lint + vitest va dong bead de dong bo tracker.
- `cng-e4b` da tach xong 3 dialog (`detail`, `guidance`, `settings`) khoi `src/components/KPIAdjustments.jsx`, bo sung regression test rieng cho panel moi, va dong bead sau khi verify xanh.
- `cng-4hs` da tach xong card danh sach + bo loc thanh `KpiAdjustmentListPanel`, bo sung regression test panel, va giam `src/components/KPIAdjustments.jsx` xuong 1343 dong.

## Completed This Session

- `cng-2k4.8` da hoan tat integration test cho `buildV4App` va route matrix:
  - mo rong `tests/server-v4/appShell.test.js` de verify moi module trong `moduleCatalog` deu mount `__meta` route dung catalog contract
  - bo sung scenario subset mount (`auth` + `teams`) de khoa `/api/v4/meta/modules`, `/api/v4/health`, `/api/v4/meta/rollout`, va `404` cho route nam ngoai matrix da mount
  - targeted verify da pass:
    - `pnpm exec vitest run tests/server-v4/appShell.test.js tests/server-v4/v4RolloutStatus.test.js --environment node`
    - `pnpm exec eslint tests/server-v4/appShell.test.js tests/server-v4/v4RolloutStatus.test.js`

- `cng-2k4.9` da hoan tat rollout metadata dashboard cho operator:
  - them `src/components/data-health-dashboard/DataHealthRolloutStatusPanel.jsx` de render rollout stage, persistence source, declaration write path, va canh bao/doc readiness tu `/api/v4/meta/rollout`
  - cap nhat `src/components/DataHealthDashboard.jsx` de nap rollout metadata voi callback on dinh, tranh request loop khi mount dashboard
  - fix `src/hooks/useAsyncRequest.js` de khong reset `mountedRef` tren moi lan dependency change, dong thoi on dinh hoa `initialArgs`, `onSuccess`, va `onError` qua refs de async state settle dung cho `DataHealthDashboard` va `ExportAuditReport`
  - cap nhat `src/components/ExportAuditReport.jsx` de request task/onError dung `useCallback`, loai bo render loop khi effect phu thuoc `execute`
  - bo sung regression tests `tests/useAsyncRequest.test.jsx`, `tests/dataHealthRolloutStatusPanel.test.jsx`, va cap nhat `tests/dataHealthDashboard.test.jsx`, `tests/ExportAuditReport.test.jsx`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useAsyncRequest.test.jsx tests/dataHealthRolloutStatusPanel.test.jsx tests/dataHealthDashboard.test.jsx tests/ExportAuditReport.test.jsx --environment jsdom`
    - `pnpm exec eslint src/hooks/useAsyncRequest.js src/components/DataHealthDashboard.jsx src/components/ExportAuditReport.jsx src/components/data-health-dashboard/DataHealthRolloutStatusPanel.jsx tests/useAsyncRequest.test.jsx tests/dataHealthDashboard.test.jsx tests/dataHealthRolloutStatusPanel.test.jsx tests/ExportAuditReport.test.jsx`

- `cng-dps` da hoan tat tach DataHealthDashboard policy sources panel:
  - them `src/components/data-health-dashboard/DataHealthPolicySourcesPanel.jsx` de gom summary `policyStatusCounts` cung 2 card `Nguồn dữ liệu` va `Nguồn đang khóa`
  - `src/components/DataHealthDashboard.jsx` hien chi build props/view-model da format san cho source breakdown, action tone, locked metadata, va callback lock/unlock thay vi giu block JSX presentation dai
  - bo sung `tests/dataHealthPolicySourcesPanel.test.jsx` de khoa branch co du lieu day du, lock/unlock callback, va fallback branch khi khong co source / lock data

- `cng-daf` da hoan tat tach DataHealthDashboard activity feeds panel:
  - them `src/components/data-health-dashboard/DataHealthActivityFeedsPanel.jsx` de gom 2 card `Sự kiện SQL Server gần đây` va `Thông báo real-time`
  - `src/components/DataHealthDashboard.jsx` hien chi build props/view-model da format san cho SQL timeout events va notification entries thay vi giu inline block JSX + tone wiring
  - bo sung `tests/dataHealthActivityFeedsPanel.test.jsx` de khoa branch co du lieu day du va fallback branch khi khong co timeout / thong bao moi

- `cng-dsb` da hoan tat tach DataHealthDashboard infrastructure status panel:
  - them `src/components/data-health-dashboard/DataHealthInfrastructureStatusPanel.jsx` de gom grid `infrastructureAlerts` va banner `Trạng thái kết nối ECUS`
  - `src/components/DataHealthDashboard.jsx` hien chi build props/view-model cho alert severity tone, sync overview, va operator label thay vi giu JSX presentation o shell
  - bo sung `tests/dataHealthInfrastructureStatusPanel.test.jsx` de khoa branch co canh bao day du va fallback branch khi khong co alert ha tang / khong co nguoi truc

- `cng-dma` da hoan tat tach DataHealthDashboard metrics va alert summary panel:
  - them `src/components/data-health-dashboard/DataHealthMetricsAlertsPanel.jsx` de gom metrics grid cung 2 card `Nhóm trùng 11 số cần xử lý` va `Cảnh báo cần xử lý`
  - `src/components/DataHealthDashboard.jsx` hien chi build props/view-model da format san cho metrics, duplicate groups, va alert entries thay vi giu tiep block JSX presentation dai
  - bo sung `tests/dataHealthMetricsAlertsPanel.test.jsx` de khoa branch co du lieu day du va fallback branch khi khong co duplicate group / alert ton dong

- `cng-dsv` da hoan tat tach DataHealthDashboard storage overview panel:
  - them `src/components/data-health-dashboard/DataHealthStorageOverviewPanel.jsx` de gom 3 card `Trạng thái sao lưu CSDL`, `Dung lượng hệ thống`, va `Trạng thái SQL Server`
  - `src/components/DataHealthDashboard.jsx` hien chi build props/view-model cho cum storage overview thay vi giu nguyen block JSX presentation dai trong shell
  - bo sung `tests/dataHealthStorageOverviewPanel.test.jsx` de khoa branch co du lieu day du va fallback branch khi chua co nhat ky sao luu / SQLite stats

- `cng-aqp` da hoan tat tach AccountManager permission groups panel:
  - them `src/components/account-manager/AccountPermissionGroupsPanel.jsx` de gom permission checkbox rendering + per-group collapse logic dung chung cho create-form va dialog quan ly quyen
  - `src/components/AccountManager.jsx` hien chi import panel moi thay vi giu 2 block JSX permission list gan nhu trung nhau
  - bo sung `tests/accountPermissionGroupsPanel.test.jsx` de khoa count label, collapse/expand behavior, disabled predicate, va permission change callback

- `cng-dhd` da hoan tat tach KPI category options:
  - them `src/components/kpi-adjustments/model/categoryOptions.js` de gom `resolveCategoryOptions` va `CATEGORY_OPTIONS`
  - `src/components/KPIAdjustments.jsx` hien import constant moi thay vi giu mapping config inline trong shell
  - bo sung `tests/kpiAdjustments.categoryOptions.test.js` de khoa mapping category config -> option shape

- `cng-0jn` da hoan tat tach KPI staff option builder:
  - them `src/components/kpi-adjustments/model/staffOptions.js` de gom `buildStaffOptions`
  - `src/components/KPIAdjustments.jsx` hien chi import helper moi thay vi giu roster flatten logic inline trong shell
  - bo sung `tests/kpiAdjustments.staffOptions.test.js` de khoa flatten roster + trim member names

- `cng-u7h` da hoan tat tach KPI reference parsing helper:
  - them `src/components/kpi-adjustments/model/referenceParsing.js` de gom `parseReferences`
  - `src/components/KPIAdjustments.jsx` hien chi import helper moi thay vi giu parse logic inline trong shell
  - bo sung `tests/kpiAdjustments.referenceParsing.test.js` de khoa behavior split/normalize/dedupe

- `cng-pnz` da hoan tat tach KPI field-id helpers:
  - them `src/components/kpi-adjustments/model/fieldIds.js` de gom `normalizeFieldSegment`, `buildSettingsFieldId`, va `buildLicenseFieldId`
  - `src/components/KPIAdjustments.jsx` hien chi import helper moi thay vi giu sanitize/id builder inline trong component shell
  - bo sung `tests/kpiAdjustments.fieldIds.test.js` de khoa contract normalize segment va settings/license field-id generation

- `cng-lch` da hoan tat tach KPI formatting helpers:
  - them `src/components/kpi-adjustments/model/formatting.js` de gom `formatDateOnly`, `formatInt`, va `formatDecimal`
  - `src/components/KPIAdjustments.jsx` hien chi import helper moi thay vi giu formatter inline trong component shell
  - bo sung `tests/kpiAdjustments.formatting.test.js` de khoa defensive date parsing va `vi-VN` numeric formatting

- `cng-y03` da hoan tat tach assignee cell khoi `MSTAssignment`:
  - them `src/components/mst-assignment/table/AssigneeCell.jsx` de gom display clamp, team hint, `HistoryDetails`, va che do edit thong qua `MstAssignmentStaffCombobox`
  - `src/components/MSTAssignment.jsx` hien chi import/re-export module moi thay vi giu block presentation inline trong entry file
  - cap nhat `tests/mstAssignment.person-columns.test.jsx` de import truc tiep component moi va tiep tuc khoa read-only + edit state

- `cng-gpl` da hoan tat tach staff combobox wrapper khoi `MSTAssignment`:
  - them `src/components/mst-assignment/shared/MstAssignmentStaffCombobox.jsx` de gom preset `allowCustom`, `preserveTeamOnCustom`, va `preserveTeamOnClear` cho MST assignment flow
  - `src/components/MSTAssignment.jsx` hien import wrapper moi thay vi giu anonymous inline component; `AssigneeCell` va `MstAssignmentAddFormPanel` tiep tuc dung chung mot contract
  - bo sung `tests/mstAssignmentStaffCombobox.test.jsx` de khoa preset props cua wrapper moi ma khong phu thuoc vao hanh vi chi tiet cua shared combobox goc

- `cng-s7x` da hoan tat tach company-name cell khoi `MSTAssignment`:
  - them `src/components/mst-assignment/table/CompanyNameCell.jsx` de gom render/view-edit behavior cho cot cong ty
  - `src/components/MSTAssignment.jsx` hien chi import component moi thay vi giu sanitize/wrap/textarea sizing logic inline trong entry file
  - cap nhat `tests/mstAssignment.company-name.test.jsx` de import truc tiep module moi va tiep tuc khoa wrap threshold, sanitize, va auto-resize behavior
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.company-name.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/table/CompanyNameCell.jsx tests/mstAssignment.company-name.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - slice nay chi rut company cell presentation/editing logic sang table module rieng, khong doi contract render cua data-table panel

- `cng-y9o` da hoan tat tach person-column header khoi `MSTAssignment`:
  - them `src/components/mst-assignment/table/PersonColumnHeader.jsx` de gom presentation config + icon wiring cho `person_import` / `person_export`
  - `src/components/MSTAssignment.jsx` hien chi import header moi thay vi giu config + UI metadata inline trong entry file
  - cap nhat `tests/mstAssignment.person-columns.test.jsx` de import truc tiep module moi va tiep tuc khoa label 2 dong + tooltip behavior
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.person-columns.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/table/PersonColumnHeader.jsx tests/mstAssignment.person-columns.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - slice nay chi rut header presentation metadata sang table module rieng, khong doi contract render cua data-table panel

- `cng-8j3` da hoan tat tach page-size control khoi `MSTAssignment`:
  - them `src/components/mst-assignment/table/PageSizeControl.jsx` de gom toan bo UI/behavior cho predefined options + custom page-size
  - `src/components/MSTAssignment.jsx` hien chi import control moi thay vi giu block pagination control inline trong entry file
  - cap nhat `tests/mstAssignment.pagination.test.jsx` de import truc tiep module moi va tiep tuc khoa hanh vi dropdown/custom input
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.pagination.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/table/PageSizeControl.jsx tests/mstAssignment.pagination.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - slice nay chi rut UI pagination control sang table module rieng, khong doi contract footer pagination cua data-table panel

- `cng-crs` da hoan tat tach create-row-state helper khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/createRowState.js` de gom `createRowState`
  - `src/components/MSTAssignment.jsx` hien chi import helper moi thay vi giu block normalize row state/meta trong entry file
  - bo sung `tests/mstAssignment.create-row-state.test.js` de khoa normalization MST, trim field strings, auto-compute status, va meta behavior cua `__originalKey` / `__isNew`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.create-row-state.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/createRowState.js tests/mstAssignment.create-row-state.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx`
  - slice nay chi rut helper pure cho bootstrap/import/add-form/row-commit row normalization, khong doi contract cua cac workspace consumer

- `cng-svm` da hoan tat tach status view-model helper khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/statusViewModel.js` de gom `buildStatusViewModel`
  - `src/components/MSTAssignment.jsx` hien chi import helper moi thay vi giu block status-chip view model trong entry file
  - bo sung `tests/mstAssignment.status-view-model.test.js` de khoa 3 nhanh chinh: assigned, pending, va warning branches
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.status-view-model.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/statusViewModel.js tests/mstAssignment.status-view-model.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx`
  - slice nay chi rut helper pure cho status-chip/status-badge projection, khong doi contract cua data-table/history/timeline/row-mutations consumer

- `cng-hfy` da hoan tat tach history formatting helpers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/historyFormatting.js` de gom `formatHistoryTime` va `HISTORY_FIELD_LABELS`
  - `src/components/MSTAssignment.jsx` hien chi import helper moi thay vi giu block history label/time formatter trong entry file
  - bo sung `tests/mstAssignment.history-formatting.test.js` de khoa mapping history labels, format timestamp hop le, hanh vi `Invalid Date`, va catch path khi `Date` constructor nem loi
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.history-formatting.test.js tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/historyFormatting.js tests/mstAssignment.history-formatting.test.js tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx`
  - slice nay chi rut helper pure cho history/timeline formatting, khong doi contract cua history/timeline/add-form/row-mutations workspace

- `cng-kun` da hoan tat tach row-identity helpers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/rowIdentity.js` de gom `tidyMST` va `makeRowKey`
  - `src/components/MSTAssignment.jsx` hien chi import helper moi thay vi giu block normalize MST/key builder trong entry file
  - bo sung `tests/mstAssignment.row-identity.test.js` de khoa normalize MST digits-only, fallback rong, va row-key builder cho ca row day du lẫn row thieu field
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.row-identity.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/rowIdentity.js tests/mstAssignment.row-identity.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx`
  - slice nay chi rut helper pure cho identity/lookup key, khong doi contract cua add-form/bootstrap/derived/import-save/row-commit/row-mutations workspace

- `cng-w2c` da hoan tat tach import-sheet parsing helpers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/importSheet.js` de gom `headerAliases`, `findCell`, va `toISO`
  - `src/components/MSTAssignment.jsx` hien chi import helper parsing moi thay vi giu block alias/date parsing trong entry file; `XLSX` cung da duoc bo khoi shell vi khong con dung truc tiep
  - bo sung `tests/mstAssignment.import-sheet.test.js` de khoa alias tieng Viet/khong dau, parsing `Date`, serial Excel, va string date
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.import-sheet.test.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/importSheet.js tests/mstAssignment.import-sheet.test.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx`
  - slice nay chi rut helper pure cho luong import, khong doi contract `useMSTAssignmentImportSaveWorkspace`

- `cng-d5g` da hoan tat tach status/date helpers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/statusDate.js` de gom `formatISODate`, `normalizeStatusLabel`, `computeStoredStatus`, va `computeStatusDisplay`
  - `src/components/MSTAssignment.jsx` hien chi import helper moi thay vi giu 4 pure helper trong entry file, con `normalize`/`findCell` local van giu nguyen de tranh mo rong slice sang import parsing
  - bo sung `tests/mstAssignment.status-date.test.js` de khoa format date, canonical status label, stored status, va display status branches
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.status-date.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/statusDate.js tests/mstAssignment.status-date.test.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx`
  - slice nay giu nguyen wiring workspace hien co; chi rut 4 helper pure ra model rieng de don shell va co regression test rieng

- `cng-jix` da hoan tat hop nhat `goToFirstPage` wiring khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentPageResetWorkspace.js` de gom `bindPageSetter` va `goToFirstPage`
  - `src/components/MSTAssignment.jsx` hien bind `setPage` vao workspace moi sau `usePagination`, roi truyen chung mot `goToFirstPage` cho add-form/history/import-save/staff-filter/view-controls workspace
  - bo sung `tests/useMSTAssignmentPageResetWorkspace.test.jsx` de khoa 2 nhanh chinh: dispatch den current page setter va no-op an toan truoc khi bind
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentPageResetWorkspace.test.jsx tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentViewControlsWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentPageResetWorkspace.js tests/useMSTAssignmentPageResetWorkspace.test.jsx tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentViewControlsWorkspace.test.jsx`
  - slice nay chi giam lap wiring pagination callback, khong doi contract cac workspace con lai

- `cng-tai` da hoan tat tach company-name helpers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/companyName.js` de gom `COMPANY_NAME_WRAP_THRESHOLD`, `shouldWrapCompanyName`, va `sanitizeCompanyNameInput`
  - `src/components/MSTAssignment.jsx` hien chi con giu `CompanyNameCell` component va import helper moi thay vi export non-component helpers trong cung entry file
  - cap nhat `tests/mstAssignment.company-name.test.jsx` de giu `CompanyNameCell` import tu `MSTAssignment.jsx`, con helper assertions chuyen sang module moi
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.company-name.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/companyName.js tests/mstAssignment.company-name.test.jsx`
  - muc tieu cua slice nay la don 2 warning Fast Refresh con lai o `src/components/MSTAssignment.jsx`

- `cng-eg4` da hoan tat tach derived-data workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentDerivedRowsWorkspace.js` de gom `filterAndPrioritizeRows`, `filtered`, `groupedStages`, `aggregatedByMST`, va `displayList`
  - `src/components/MSTAssignment.jsx` hien khong con giu inline `useMemo` block cho filtering/sorting/grouping; shell chi con wiring outputs cua hook moi sang export, pagination, timeline, va table
  - bo sung `tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx` de khoa 3 nhanh chinh: history/status/staff/search filtering + imported priority, grouped/aggregated display path, va raw display path khi tat `groupByMST`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentViewControlsWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentDerivedRowsWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentViewControlsWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentStaffFilterWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js src/components/mst-assignment/model/displaySelectors.js tests/useMSTAssignmentDerivedRowsWorkspace.test.jsx tests/useMSTAssignmentViewControlsWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-6d3` da hoan tat tach search/view controls workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentViewControlsWorkspace.js` de gom `search`, `groupByMST`, `applyFrom`, va cac handler `handleSearchChange`, `handleClearSearch`, `handleGroupByMSTChange`, `handleApplyFromChange`
  - `src/components/MSTAssignment.jsx` hien khong con giu inline state header cho search/date/group toggle; shell chi con wiring gia tri/handler vao `SearchField`, checkbox gom MST, va input ngay ap dung
  - bo sung `tests/useMSTAssignmentViewControlsWorkspace.test.jsx` de khoa 3 nhanh chinh: search change + clear deu reset page, group toggle reset page, va apply-from change khong tu y reset page
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentViewControlsWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentViewControlsWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentStaffFilterWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentViewControlsWorkspace.test.jsx tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-7db` da hoan tat tach staff-filter workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentStaffFilterWorkspace.js` de gom `staffFilter` state, `handleStaffFilterSelect`, `clearStaffFilter`, `applyStaffFavorite`, va `handleSaveStaffFavorite`
  - `src/components/MSTAssignment.jsx` hien khong con giu inline staff-filter state/callback; shell chi con wiring voi `MstAssignmentStaffFilterPanel` va doc `staffFilter` cho pipeline filter hien co
  - bo sung `tests/useMSTAssignmentStaffFilterWorkspace.test.jsx` de khoa 3 nhanh chinh: select/clear/favorite deu reset page, empty-save alert, va duplicate/success messaging khi luu favorite
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentStaffFilterWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentStaffFilterWorkspace.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-xkg` da hoan tat tach bootstrap workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js` de gom `subscribeTeamRoster`, derive `rosterTeams`, initial `getMSTMap` hydrate, va error logging path
  - `src/components/MSTAssignment.jsx` hien khong con giu inline roster subscription hay initial hydrate effect; shell chi con wiring cho `rosterTeams` va cac hook phu thuoc vao rows/originalRows
  - bo sung `tests/useMSTAssignmentBootstrapWorkspace.test.jsx` de khoa 3 nhanh chinh: hydrate rows/originalRows, roster subscription + cleanup, va hydrate failure logging
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentBootstrapWorkspace.test.jsx tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-5dp` da hoan tat tach export workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js` de gom `filtered/all` scope selection, export row mapping, workbook build, timestamp formatting, va `writeFile`
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline block `exportRowsToExcel`; shell giu nguyen contract cho 2 nut `Export (lọc)` va `Export (tất cả)`
  - bo sung `tests/useMSTAssignmentExportWorkspace.test.jsx` de khoa 3 nhanh chinh: `empty-state alert`, export filtered rows mac dinh, va export full rows cho scope `all`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentExportWorkspace.test.jsx tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-5r6` da hoan tat tach timeline dialog workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js` de gom `timelineDialogState`, `handleOpenTimelineGroup`, `handleOpenAllTimelines`, va `handleTimelineDialogOpenChange`
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline timeline dialog state/open handlers, nen file goc tiep tuc giam orchestration quanh timeline aggregate/detail flow
  - bo sung `tests/useMSTAssignmentTimelineWorkspace.test.jsx` de khoa 3 nhanh chinh: mo group dialog, mo/close aggregate dialog, va bo qua empty/null payload
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-cxh` da hoan tat tach history workspace khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js` de gom history load, filter state, derived counters, filtered row-key mapping, va quick favorite handlers
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline history state/effect/selector block; shell chi con wiring va render panel
  - bo sung `tests/useMSTAssignmentHistoryWorkspace.test.jsx` de khoa 3 nhanh chinh: initial load/filter counts, quick favorite save/reset flow, va refresh/status-filter mapping
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentHistoryWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentTimelineWorkspace.js tests/useMSTAssignmentHistoryWorkspace.test.jsx tests/useMSTAssignmentTimelineWorkspace.test.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentRowCommitWorkspace.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-bxf` da hoan tat tach row commit workflow khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js` de gom `originalMap`, `getRowDiff`, `rowHasChanges`, va `commitRow` save side effects khoi shell
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline diff/save block, nen file goc tiep tuc giam orchestration quanh bang du lieu
  - bo sung `tests/useMSTAssignmentRowCommitWorkspace.test.jsx` de khoa 3 nhanh chinh: `no-change`, save thanh cong, va `conflict`
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentRowCommitWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js tests/useMSTAssignmentRowCommitWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-7j8` da hoan tat tach add-form workflow/state khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentAddFormWorkspace.js` de gom `showAddForm`, `draft`, `addError`, `toggleAddForm`, `startNewStageFromRow`, draft assignee handlers, close flow, va submit orchestration
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline block add-form state/handlers; `useTooltipTitles` da duoc doi xuong sau workspace setup de tranh TDZ runtime regression
  - bo sung `tests/useMSTAssignmentAddFormWorkspace.test.jsx` de khoa open/submit flow, stage prefill flow, va invalid date validation
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/mstAssignmentAddFormPanel.test.jsx tests/e2e.admin-flows.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentAddFormWorkspace.js tests/useMSTAssignmentAddFormWorkspace.test.jsx tests/mstAssignmentAddFormPanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`
  - local checkpoint cho hai slice truoc da duoc commit thanh `25cdeca` (`ref(frontend): Extract MST assignment import workspaces`)

- `cng-czt` da hoan tat tach row-mutation handlers khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentRowMutations.js` de gom `updateRow`, assignee patch builder, imported-key migration, va `removeRow`
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline block `updateRow` + assignee select handlers + remove-row confirm flow
  - bo sung `tests/useMSTAssignmentRowMutations.test.jsx` de khoa row update normalization/status, imported-key migration, assignee patching, va delete flow
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentRowMutations.test.jsx tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignment.displaySelectors.test.js --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js src/components/mst-assignment/hooks/useMSTAssignmentRowMutations.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/useMSTAssignmentRowMutations.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`
  - `detect_changes(scope: "all")` van bao `risk_level: high` vi GitNexus map diff theo file `MSTAssignment.jsx`, nhung impact truoc khi sua cho `handleRowImportSelect` la `LOW` va scope thuc te chi quanh row-mutation extraction

- `cng-elr` da hoan tat tach import/save orchestration khoi `MSTAssignment`:
  - them `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js` de gom file-input state, import workbook mapping/merge, save orchestration, va helper add imported keys
  - `src/components/MSTAssignment.jsx` hien dung hook moi thay vi giu inline block `onImportXLSX` + `onSave` + `selectedFileName`/`fileRef`
  - bo sung `tests/useMSTAssignmentImportSaveWorkspace.test.jsx` de khoa import flow local va save/reset imported highlights
  - targeted verify da pass:
    - `pnpm exec vitest run tests/useMSTAssignmentImportSaveWorkspace.test.jsx tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js tests/useMSTAssignmentImportSaveWorkspace.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`
  - `detect_changes(scope: "all")` van bao `risk_level: high` vi GitNexus map diff theo entry-point `MSTAssignment.jsx`; impact truoc khi sua cho symbol `MSTAssignment` van la `LOW` va scope thuc te cua slice chi quanh import/save extraction

- `cng-a4y` da hoan tat tach selector/grouping helper khoi `MSTAssignment`:
  - them `src/components/mst-assignment/model/displaySelectors.js` de gom `sortMSTRows`, `buildGroupedStages`, `buildAggregatedRowsByMST`, `buildDisplayList`, va `buildTimelineGroupsByMST`
  - `src/components/MSTAssignment.jsx` hien dung mot `groupedStages` selector duy nhat, khong con duplicate `groupedStages2`, va timeline/display list deu dung helper module moi
  - bo sung `tests/mstAssignment.displaySelectors.test.js` de khoa sorting, grouped stages, aggregated-by-MST rows, display-list switch, va timeline map
  - targeted verify da pass:
    - `pnpm exec vitest run tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx --environment jsdom`
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/model/displaySelectors.js tests/mstAssignment.displaySelectors.test.js tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignmentTimelinePanel.test.jsx`
  - `eslint` chi con 2 warning Fast Refresh cu o `src/components/MSTAssignment.jsx`

- `cng-pvx` da hoan tat tach bang du lieu/paging khoi `MSTAssignment`:
  - them `src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx` de gom summary bar, column visibility popover, data table, row action, va pagination shell
  - `src/components/MSTAssignment.jsx` hien chi giu orchestration callback/state va render panel moi + timeline panel nhu child thay vi block JSX inline >1000 dong
  - bo sung `tests/mstAssignmentDataTablePanel.test.jsx` de khoa column controls, badge row moi import, row actions, va paging/page-size callback
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignment.person-columns.test.jsx tests/mstAssignment.timeline.test.jsx tests/mstAssignment.pagination.test.jsx`
    - `pnpm exec vitest run tests/mstAssignmentDataTablePanel.test.jsx tests/mstAssignment.person-columns.test.jsx tests/mstAssignment.timeline.test.jsx tests/mstAssignment.pagination.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` van bao `risk_level: high` vi GitNexus gom diff theo file entry-point `MSTAssignment.jsx`, nhung impact truoc khi sua cho symbol `MSTAssignment` la `LOW` va scope thuc te chi tap trung quanh table-panel extraction

- `cng-sz6` da hoan tat tach form them MST khoi `MSTAssignment`:
  - them `src/components/mst-assignment/forms/MstAssignmentAddFormPanel.jsx` de rut block form them MST thanh panel presentational rieng
  - bo sung `tests/mstAssignmentAddFormPanel.test.jsx` de khoa wiring callback, assignee combobox labels, submit/cancel action, va error display
  - `src/components/MSTAssignment.jsx` hien chi giu callback orchestration (`handleDraftImportSelect`, `handleDraftExportSelect`, `handleCloseAddForm`) va render panel moi thay vi block JSX inline
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/forms/MstAssignmentAddFormPanel.jsx tests/mstAssignmentAddFormPanel.test.jsx tests/mstAssignment.person-columns.test.jsx tests/mstAssignment.timeline.test.jsx`
    - `pnpm exec vitest run tests/mstAssignmentAddFormPanel.test.jsx tests/mstAssignment.person-columns.test.jsx tests/mstAssignment.timeline.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` van bao `risk_level: high` vi GitNexus map diff theo file `MSTAssignment.jsx`, nhung scope thuc te chi la add-form extraction va regression tests lien quan da xanh

- `cng-u40` da hoan tat tach bo loc lich su thay doi khoi `MSTAssignment`:
  - them `src/components/mst-assignment/filters/MstAssignmentHistoryFilterPanel.jsx` de rut section history filter thanh panel presentational rieng
  - bo sung `tests/mstAssignmentHistoryFilterPanel.test.jsx` de khoa history summary, update filter callbacks, toolbar actions, va quick favorite action filter
  - `src/components/MSTAssignment.jsx` hien dung panel moi thay vi giu inline block UI cho history filter
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/filters/MstAssignmentHistoryFilterPanel.jsx tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignment.timeline.test.jsx`
    - `pnpm exec vitest run tests/mstAssignmentHistoryFilterPanel.test.jsx tests/mstAssignment.timeline.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` van bao `risk_level: critical` vi worktree dang gom ca refactor chua commit cua `KPIAdjustments` va nhieu slice `MSTAssignment`

- `cng-c6v` da hoan tat tach bo loc nhan vien khoi `MSTAssignment`:
  - them `src/components/mst-assignment/filters/MstAssignmentStaffFilterPanel.jsx` de rut section bo loc nhan vien phu trach + quick favorites khoi entry-point
  - bo sung `tests/mstAssignmentStaffFilterPanel.test.jsx` de khoa nut save filter, quick favorite apply/remove, va wiring callback
  - `src/components/MSTAssignment.jsx` hien dung panel moi thay vi giu inline block UI cho staff filter
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/filters/MstAssignmentStaffFilterPanel.jsx tests/mstAssignmentStaffFilterPanel.test.jsx tests/mstAssignment.timeline.test.jsx`
    - `pnpm exec vitest run tests/mstAssignmentStaffFilterPanel.test.jsx tests/mstAssignment.timeline.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` van bao `risk_level: critical` vi worktree dang gom ca refactor chua commit cua `KPIAdjustments` va `MSTAssignment`

- `cng-b9t` da hoan tat timeline shell extraction cho `MSTAssignment`:
  - them `src/components/mst-assignment/timeline/MstAssignmentTimelinePanel.jsx` de tach khung tong hop timeline va dialog shell khoi entry-point
  - bo sung `tests/mstAssignmentTimelinePanel.test.jsx` de khoa trang thai nut tong hop, dialog render, va grouping display co ban
  - `src/components/MSTAssignment.jsx` giam con 2537 dong sau khi rut summary/dialog shell cua timeline
  - targeted verify da pass:
    - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/timeline/MstAssignmentTimelinePanel.jsx tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignment.timeline.test.jsx`
    - `pnpm exec vitest run tests/mstAssignmentTimelinePanel.test.jsx tests/mstAssignment.timeline.test.jsx --environment jsdom`

- `cng-ejo` da hoan tat shell decomposition cuoi cho `KPIAdjustments`:
  - them `src/components/kpi-adjustments/panels/KpiAdjustmentOverviewPanel.jsx` de tach card tong quan KPI +/- khoi file goc
  - bo sung `tests/kpiAdjustmentOverviewPanel.test.jsx` de khoa 4 metric tong hop va formatter wiring
  - `src/components/KPIAdjustments.jsx` giam con 564 dong sau khi rut xong overview panel
  - targeted verify da pass:
    - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/panels/KpiAdjustmentOverviewPanel.jsx tests/kpiAdjustmentOverviewPanel.test.jsx tests/kpiAdjustments.test.jsx`
    - `pnpm exec vitest run tests/kpiAdjustmentOverviewPanel.test.jsx tests/kpiAdjustments.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` giam xuong `risk_level: medium`, pham vi van tap trung quanh `KPIAdjustments`

- `cng-cpg` da hoan tat form workspace extraction cho `KPIAdjustments`:
  - them `src/components/kpi-adjustments/hooks/useKpiAdjustmentFormWorkspace.js` de gom declaration search/reference workspace, business lookup MST/cong ty, team-filtered staff options, guidance groups, va derived total/license state khoi file chinh
  - bo sung `tests/useKpiAdjustmentFormWorkspace.test.jsx` de khoa lookup append-reference va computed totals/team filtering
  - `src/components/KPIAdjustments.jsx` giam xuong 1021 dong sau khi rut block orchestration lon nhat cua form
  - targeted verify da pass:
    - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/hooks/useKpiAdjustmentFormWorkspace.js tests/useKpiAdjustmentFormWorkspace.test.jsx tests/kpiAdjustmentFormPanel.test.jsx tests/kpiAdjustments.test.jsx`
    - `pnpm exec vitest run tests/useKpiAdjustmentFormWorkspace.test.jsx tests/kpiAdjustmentFormPanel.test.jsx tests/kpiAdjustments.test.jsx --environment jsdom`
  - `detect_changes(scope: "all")` van bao `risk_level: high` vi tiep tuc cham entry-point `KPIAdjustments`, nhung affected process van chi xoay quanh flow cua chinh component nay

1. `cng-4zp` da hoan tat form/declaration panel decomposition cho `KPIAdjustments`:
   - them `src/components/kpi-adjustments/panels/KpiAdjustmentFormPanel.jsx` de rut card "Them diem KPI +/-", declaration workspace UI, va khu vuc tong hop diem khoi file chinh
   - bo sung `tests/kpiAdjustmentFormPanel.test.jsx` de khoa header actions, declaration workspace callback, edit summary, va history/reset flow
   - targeted verify da pass:
     - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/panels/KpiAdjustmentFormPanel.jsx tests/kpiAdjustmentFormPanel.test.jsx tests/kpiAdjustments.test.jsx`
     - `pnpm exec vitest run tests/kpiAdjustmentFormPanel.test.jsx tests/kpiAdjustments.test.jsx --environment jsdom`
   - `detect_changes(scope: "all")` bao `risk_level: high` vi van cham entry-point `KPIAdjustments`, nhung pham vi thay doi khop muc tieu panel extraction cua slice nay

2. `cng-e4b` da hoan tat dialog decomposition cho `KPIAdjustments`:
   - them `src/components/kpi-adjustments/panels/KpiAdjustmentDetailDialog.jsx`, `KpiAdjustmentGuidanceDialog.jsx`, va `KpiAdjustmentSettingsDialog.jsx`
   - `src/components/KPIAdjustments.jsx` giam con 1536 dong sau khi rut 3 dialog lon ra panel rieng
   - bo sung `tests/kpiAdjustmentDialogs.test.jsx` de khoa detail reject actions, guidance accordion/actions, va settings submit/reset flow
   - targeted verify da pass:
     - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/panels/KpiAdjustmentDetailDialog.jsx src/components/kpi-adjustments/panels/KpiAdjustmentGuidanceDialog.jsx src/components/kpi-adjustments/panels/KpiAdjustmentSettingsDialog.jsx tests/kpiAdjustmentDialogs.test.jsx tests/kpiAdjustments.test.jsx`
     - `pnpm exec vitest run tests/kpiAdjustmentDialogs.test.jsx tests/kpiAdjustments.test.jsx tests/kpiAdjustments.hooks.test.jsx tests/kpiAdjustments.model.test.js --environment jsdom`
   - `detect_changes(scope: "all")` bao `risk_level: high` vi cham entry-point `KPIAdjustments`, nhung changed scope van dung ky vong cho slice nay (`KPIAdjustments.jsx` + `task.md`)

3. `cng-4hs` da hoan tat list/filter decomposition cho `KPIAdjustments`:
   - them `src/components/kpi-adjustments/panels/KpiAdjustmentListPanel.jsx` de rut card "Danh sách điểm KPI +/-", bo loc, bang danh sach, va action buttons khoi file chinh
   - bo sung `tests/kpiAdjustmentListPanel.test.jsx` de khoa filter interactions va row action callbacks
   - targeted verify da pass:
     - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/panels/KpiAdjustmentListPanel.jsx tests/kpiAdjustmentListPanel.test.jsx tests/kpiAdjustments.test.jsx`
     - `pnpm exec vitest run tests/kpiAdjustmentListPanel.test.jsx tests/kpiAdjustments.test.jsx --environment jsdom`
   - `detect_changes(scope: "all")` van bao `risk_level: high` vi chinh entry-point `KPIAdjustments`, nhung pham vi van khop muc tieu refactor UI shell

4. `cng-oo6` da duoc implementation o muc snapshot/insight orchestration extraction cho `AiAssistant`:
   - them `src/components/ai-assistant/hooks/useAiAssistantInsightWorkspace.js` de gom snapshot fetch/cache, KPI summary generation, insight refresh/run/feedback, notify toggle, va snapshot history/detail loading khoi `src/components/AiAssistant.jsx`
   - `src/components/AiAssistant.jsx` giam tu 832 dong xuong 310 dong, hien chu yeu con constants + composition/wiring voi `useAiAssistantConfig`, `useAiConversation`, va hook moi
   - bo sung `tests/useAiAssistantInsightWorkspace.test.jsx` de khoa 3 flow chinh: hydrate insights/settings/history, summary tu cached snapshot, va feedback/notify/history-entry orchestration
   - targeted verify da pass:
     - `pnpm exec eslint src/components/AiAssistant.jsx src/components/ai-assistant/hooks/useAiAssistantInsightWorkspace.js tests/useAiAssistantInsightWorkspace.test.jsx tests/aiAssistant.config.test.jsx tests/aiAssistant.panels.test.jsx tests/useAiAssistantConfig.test.jsx`
     - `pnpm exec vitest run tests/useAiAssistantInsightWorkspace.test.jsx tests/aiAssistant.config.test.jsx tests/aiAssistant.panels.test.jsx tests/useAiAssistantConfig.test.jsx --environment jsdom`
   - `detect_changes(scope: "all")` hien tra ve `risk_level: medium` vi cham entry-point `AiAssistant`, nhung scope dung ky vong cua slice nay

5. `cng-0pm` da duoc implementation o muc hoan tat shell decomposition cho `RulesEditor`:
   - them `src/components/rules-editor/RulesGeneralInfoPanel.jsx` de tach khoi chon bo quy tac, metadata version, va form `name/description` khoi file goc
   - them `src/components/rules-editor/RulesApplyActionsPanel.jsx` de tach khu vuc `applyFrom/applyNow`, save/reset, import/export, va delete action khoi `RulesEditor`
   - import JSON hien dung `ref` ngay trong panel moi, khong con DOM lookup `document.getElementById(...)`
   - bo sung regression tests `tests/rulesGeneralInfoPanel.test.jsx` va `tests/rulesApplyActionsPanel.test.jsx`
   - targeted verify da pass:
     - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/RulesGeneralInfoPanel.jsx src/components/rules-editor/RulesApplyActionsPanel.jsx tests/rulesGeneralInfoPanel.test.jsx tests/rulesApplyActionsPanel.test.jsx tests/rulesEditor.test.jsx`
     - `pnpm exec vitest run tests/rulesGeneralInfoPanel.test.jsx tests/rulesApplyActionsPanel.test.jsx tests/rulesEditor.test.jsx tests/rulesEditor.controls.test.jsx tests/useRulesEditorWorkflow.test.jsx tests/rulesEditorHistoryPanel.test.jsx tests/rulesEditorSimulationPanel.test.jsx tests/useRulesTestWorkspace.test.jsx tests/rulesTestWorkspacePanel.test.jsx --environment jsdom`

5. `cng-42t` da duoc implementation o muc test-workspace extraction cho `RulesEditor`:
   - them `src/components/rules-editor/hooks/useRulesTestWorkspace.js` de tach declaration search/pick state, manual KPI scenario state, va derived KPI preview khoi file goc
   - them `src/components/rules-editor/RulesTestWorkspacePanel.jsx` de render hai khu vuc "Test nhanh 1 tờ khai đã import" va "Test nhập tay" thanh panel rieng
   - `src/components/RulesEditor.jsx` hien chi wiring `useRulesTestWorkspace` + `RulesTestWorkspacePanel`, giam them local state va JSX trung lap trong file goc
   - them `tests/useRulesTestWorkspace.test.jsx` va `tests/rulesTestWorkspacePanel.test.jsx` de khoa ca hook state lẫn panel interaction
   - targeted verify da pass:
     - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/RulesTestWorkspacePanel.jsx src/components/rules-editor/hooks/useRulesTestWorkspace.js tests/useRulesTestWorkspace.test.jsx tests/rulesTestWorkspacePanel.test.jsx tests/rulesEditor.test.jsx`
     - `pnpm exec vitest run tests/useRulesTestWorkspace.test.jsx tests/rulesTestWorkspacePanel.test.jsx tests/rulesEditor.test.jsx tests/useRulesEditorWorkflow.test.jsx tests/rulesEditorHistoryPanel.test.jsx tests/rulesEditorSimulationPanel.test.jsx --environment jsdom`

6. `cng-lte` da duoc implementation o muc workflow/orchestration extraction cho `RulesEditor`:
   - them `src/components/rules-editor/hooks/useRulesEditorWorkflow.js` de tach save/reset/default/delete/import-export, history refresh/restore, va simulation khoi `src/components/RulesEditor.jsx`
   - `src/components/RulesEditor.jsx` hien giu vai tro compose UI + wiring voi `useRulesConfigState` va `useRulesEditorWorkflow`, khong con giu block handler workflow trung lap
   - them `tests/useRulesEditorWorkflow.test.jsx` de khoa truc tiep 2 flow quan trong: simulation summary va history refresh/restore
   - targeted verify da pass:
     - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/hooks/useRulesEditorWorkflow.js tests/useRulesEditorWorkflow.test.jsx tests/rulesEditor.test.jsx`
     - `pnpm exec vitest run tests/useRulesEditorWorkflow.test.jsx tests/rulesEditor.test.jsx tests/rulesEditorHistoryPanel.test.jsx tests/rulesEditorSimulationPanel.test.jsx --environment jsdom`

5. Fact-check review da duoc ghi lai tai:
   - `docs/gemini-review-v1-factcheck-2026-03-25.md`
6. Backlog bead da duoc seed:
   - `cng-xyq` epic
   - `cng-xyq.6` security hardening baseline
   - `cng-xyq.3` React Error Boundary app/tab level
   - `cng-xyq.2` shared StaffCombobox extraction
   - `cng-xyq.1` checklist verification + `Checklist.md`
   - `cng-xyq.5` server-v4 rollout planning beyond reporting
   - `cng-xyq.4` wave-1 frontend decomposition planning
7. `Checklist.md` da duoc cap nhat voi trang thai xac minh hien tai:
   - da danh dau cac muc co bang chung code/test
   - da ghi ro cac muc chua thay, chua khop day du, hoac can E2E/runtime verification
   - cac diem can theo doi them: C/O runtime 500, cot AMA, cleanup toan repo, muc "di lam muon", va mapping tai khoan mac dinh dung theo danh sach nghiep vu
8. Draft rollout plan cho `server-v4` beyond reporting da duoc ghi lai tai:
   - `docs/server-v4-rollout-plan-2026-03-25.md`
   - bao gom:
     - inventory route `legacy` va `v4` can doi chieu
     - cac parity gap hien tai, dac biet quanh `auth` va `declarations`
     - thu tu rollout theo wave thay vi mount dong loat 8 module
     - verify gate va test suite nen chay cho moi wave
9. `cng-xyq.7` dang implementation wave-1 mount:
   - them `server/v4RolloutMount.js` de co dinh danh sach module wave-1 va helper chon module tu compiled `moduleCatalog`
   - doi legacy mount tu `reporting` don le sang `reporting + teams + mst-assignments + hq-agencies`
   - them `tests/v4RolloutMount.test.js` de khoa logic selection va missing-module warning path
10. `cng-wh8` da duoc mo cho wave-2 mount:
   - muc tieu tiep theo la mount `kpi-rules` va `kpi-adjustments` qua legacy server sau khi wave-1 da on dinh
   - can chay impact analysis truoc khi cham vao startup mount helper va verify lai toan bo matrix `reporting + wave-1 + wave-2`
11. `cng-wh8` da duoc implementation o muc code/test:
   - mo rong `server/v4RolloutMount.js` bang `WAVE2_V4_MODULE_IDS`, `LEGACY_V4_MODULE_IDS`, `selectV4Modules`, va `selectLegacyV4Modules`
   - legacy server startup mount hien chon tong hop `reporting + teams + mst-assignments + hq-agencies + kpi-rules + kpi-adjustments`
   - bo sung regression tests cho selector legacy-v4 tong hop va missing-module path cua wave-2
12. `cng-d0a` da duoc mo cho auth parity:
   - muc tieu tiep theo la dua cac endpoint auth con thieu ve `server-v4` truoc khi xu ly declarations shadow/cutover
   - can doi chieu lai 3 parity gap da note trong rollout plan va verify lai auth route matrix
13. `cng-d0a` da duoc implementation o muc code/test:
   - canonical `/api/v4/auth` da bo sung `POST /accounts/:username/password`, `DELETE /accounts/:username`, va `POST /password/change`
   - `AuthService` va `AuthController` da co canonical home cho 3 flow con thieu, thay vi chi ton tai o compat layer
   - auth regression tests da cover password reset, self-change password, delete account, boundary permission, va last-admin guard
14. `cng-0fs` da duoc mo cho declarations shadow:
   - day la domain blast radius cao nhat, can shadow parity + compat telemetry truoc write cutover
   - verify gate se tap trung vao ECUS preview/commit, alerts config/review, C/O discrepancy, va declaration history/edit
15. `cng-0fs` da duoc implementation o muc rollout status + test gate:
   - them `server-v4/src/app/declarationsShadowRollout.ts` de tong hop 4 declaration shadow groups: ECUS preview/commit, alerts config/review, C/O discrepancy, va declaration history/edit parity
   - `/api/v4/meta/rollout` hien bo sung `compatibility.declarationShadow` va them declaration-specific migration checks, de operator biet ro nhom nao dang xanh, nhom nao van con legacy compat hits
   - rollout tests da khoa pass-path khi khong co legacy hits va warn-path khi route migrated van bi goi qua compat layer
   - app-shell/legacy-compat fixtures da duoc lam ben vung hon, khong con phu thuoc vao file sqlite mac dinh ton tai trong worktree
16. `cng-2wn` da duoc implementation o muc declarations cutover policy:
   - them `server-v4/src/app/declarationsWriteCutover.ts` de tong hop readiness rieng cho declarations write cutover, tach biet shadow parity voi cutover readiness thuc su
   - `/api/v4/meta/rollout` hien bo sung `compatibility.declarationCutover` va migration check `declarations-write-cutover-policy`, dua tren guard mode, migrated compat hits, va declaration shadow gate health
   - readiness/stage `cutover-ready` khong con len xanh chi vi runtime da relational-store; declarations phai co `block-migrated` + zero migrated compat hits + shadow gate xanh moi duoc xem la ready
   - them regression test moi `tests/server-v4/declarationsWriteCutover.test.js` va cap nhat `v4RolloutStatus`/`appShell` expectations cho hold/ready/blocked transitions
17. `cng-7wv` da duoc implementation o muc runtime config wiring:
   - `server-v4/src/config/server-v4-config.ts` hien co field chinh thuc `importerCompatGuardMode` va validate hai mode `off` / `block-migrated`
   - `buildV4App` fallback sang runtime config khi caller khong truyen `options.importerCompat.guardMode`, nen block mode co the bat qua config thay vi patch tracker thu cong
   - `apps/api/src/startApiServer.js` forward top-level `importerCompatGuardMode` xuong compiled `server-v4`, dong bo voi env `KPI_API_IMPORTER_COMPAT_GUARD_MODE`
   - regression tests da khoa ca config env/apps-api path va route behavior path cho `off` vs `block-migrated`
18. `cng-xyq.4` da duoc implementation o muc decomposition planning:
   - them artifact goc `frontend-wave1-decomposition.md` tai project root de chot wave-1 backlog cho `MSTAssignment`, `KPIAdjustments`, `AiAssistant`, va `RulesEditor`
   - chot thu tu tach nho an toan theo huong `pure/presentational truoc, hooks/panel stateful sau`
   - xac dinh ro gap test hien tai: `RulesEditor` chua co test truc tiep, can dat baseline test truoc khi rut component
   - seed them 4 bead follow-up de backlog khong dung o muc tai lieu:
     - `cng-xyq.8` MSTAssignment helper + layout decomposition
     - `cng-xyq.9` KPIAdjustments pure calculation + form hook decomposition
     - `cng-xyq.10` AiAssistant snapshot/provider/history helper decomposition
     - `cng-xyq.11` RulesEditor baseline test + panel decomposition
19. `cng-xyq.8` da duoc implementation o muc helper extraction:
   - tach `HistoryDetails`, `StageTimelinePreview`, `StageTimelineGroups`, va `ColumnResizeHandle` ra khoi `src/components/MSTAssignment.jsx` thanh module rieng duoi `src/components/mst-assignment/`
   - `MSTAssignment.jsx` giam tu moc backlog 3170 dong xuong 2973 dong sau helper extraction
   - targeted verify da pass:
     - `pnpm exec vitest run tests/mstAssignment.timeline.test.jsx tests/mstAssignment.column-widths.test.jsx tests/mstAssignment.column-visibility.test.jsx tests/mstAssignment.pagination.test.jsx --environment jsdom`
     - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/timeline/HistoryDetails.jsx src/components/mst-assignment/timeline/StageTimelinePreview.jsx src/components/mst-assignment/timeline/StageTimelineGroups.jsx src/components/mst-assignment/table/ColumnResizeHandle.jsx`
   - tach them bead `cng-xyq.12` de xu ly phan con lai cua MSTAssignment state/layout hook ma khong lam bead helper extraction bi qua to
20. `cng-xyq.12` da duoc implementation o muc state/layout hook extraction:
   - them `src/components/mst-assignment/hooks/useMSTAssignmentColumnLayout.js` de gom `COLUMN_OPTIONS`, width persistence, visibility persistence, resize handlers, va `columnMenuOpen`
   - them `src/components/mst-assignment/hooks/useMSTAssignmentPageSize.js` de tach `pageSize` read/write helpers khoi `MSTAssignment.jsx`
   - `src/components/MSTAssignment.jsx` da chuyen sang dung 2 hook moi thay vi giu localStorage + resize state trong component chinh
   - bo sung `tests/mstAssignment.layout-hooks.test.jsx` de khoa hook moi, va doi test width/visibility/pagination sang import helper truc tiep tu module moi
   - add-form MST bo sung `ariaLabel`/`searchAriaLabel` cho 2 combobox nhap/xuat de giu gate `tests/e2e.admin-flows.test.jsx` xanh
   - targeted verify da pass:
     - `pnpm exec vitest run tests/mstAssignment.column-widths.test.jsx tests/mstAssignment.column-visibility.test.jsx tests/mstAssignment.pagination.test.jsx tests/mstAssignment.layout-hooks.test.jsx --environment jsdom`
     - `pnpm exec vitest run tests/mstAssignment.person-columns.test.jsx tests/e2e.admin-flows.test.jsx --environment jsdom`
     - `pnpm exec eslint src/components/MSTAssignment.jsx src/components/mst-assignment/hooks/useMSTAssignmentColumnLayout.js src/components/mst-assignment/hooks/useMSTAssignmentPageSize.js tests/mstAssignment.column-widths.test.jsx tests/mstAssignment.column-visibility.test.jsx tests/mstAssignment.pagination.test.jsx tests/mstAssignment.layout-hooks.test.jsx`

## Next Suggested Slice

- Title: none
- Bead: none
- Status: queued-behind-active
- Follow-up backlog:
  - sau `cng-vtn`, tiep tuc chon 1 domain nho tiep theo trong `src/lib/store.js` truoc khi dong vao `storageClient.js`

## Verification

- Node tests:
  - `pnpm exec vitest run tests/passwordPolicy.test.js tests/securityHardening.test.js --environment node`
  - `pnpm exec vitest run tests/v4RolloutMount.test.js tests/server.monitor.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js tests/server-v4/postgresTeamsRoute.test.js tests/server-v4/postgresMstAssignmentsRoute.test.js tests/server-v4/postgresHqAgenciesRoute.test.js --environment node`
  - `pnpm exec vitest run tests/v4RolloutMount.test.js tests/server.monitor.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js tests/server-v4/postgresKpiRulesRoute.test.js tests/server-v4/postgresKpiAdjustmentsRoute.test.js --environment node`
  - `pnpm exec vitest run tests/server-v4/authRoutes.test.js tests/server-v4/legacyCompatRoutes.test.js tests/server-v4/appShell.test.js tests/server-v4/runtimeRoutes.test.js --environment node`
  - `pnpm exec vitest run tests/server-v4/v4RolloutStatus.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js tests/server-v4/postgresDeclarationsRoute.test.js --environment node`
  - `pnpm exec vitest run tests/server-v4/declarationsWriteCutover.test.js tests/server-v4/v4RolloutStatus.test.js tests/server-v4/appShell.test.js --environment node`
  - `pnpm exec vitest run tests/appsApiRuntimeConfig.test.js tests/apps/apiRuntimeConfig.test.js tests/appsApiStart.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js --environment node`
- Frontend/jsdom tests:
  - `pnpm exec vitest run tests/auth.test.jsx tests/accountManager.staff.test.jsx tests/automation.flows.test.js tests/e2e.admin-flows.test.jsx --environment jsdom`
  - `pnpm exec vitest run tests/runtimeErrorBoundary.test.jsx tests/appRoot.errorBoundary.test.jsx tests/kpiCalculator.errorBoundary.test.jsx tests/appShellFrame.test.jsx --environment jsdom`
  - `pnpm exec vitest run tests/staffCombobox.test.jsx tests/dataImporterAssignmentComboboxes.test.jsx tests/accountManager.staff.test.jsx tests/mstAssignment.person-columns.test.jsx`
- Targeted lint:
  - `pnpm exec eslint server/index.js server/v4RolloutMount.js tests/v4RolloutMount.test.js`
  - `pnpm exec eslint server/index.js server/securityHardening.js packages/domain/src/passwordPolicy.js src/auth/localAuth.js src/components/ChangePasswordDialog.jsx src/components/AccountManager.jsx tests/passwordPolicy.test.js tests/securityHardening.test.js tests/helpers/mockApi.js tests/helpers/mockApiState.js tests/automation.flows.test.js tests/e2e.admin-flows.test.jsx tests/playwright/account-management.spec.js`
  - `pnpm exec eslint src/main.jsx src/AppRoot.jsx src/components/errorBoundaries/RuntimeErrorBoundary.jsx src/components/KPICalculator.jsx tests/runtimeErrorBoundary.test.jsx tests/appRoot.errorBoundary.test.jsx tests/kpiCalculator.errorBoundary.test.jsx`
  - `pnpm exec eslint src/components/shared/StaffCombobox.jsx src/components/dataImporter/DataImporterAssignmentComboboxes.jsx src/components/AccountManager.jsx tests/accountManager.staff.test.jsx tests/staffCombobox.test.jsx`
  - `pnpm exec eslint server-v4/src/app/declarationsShadowRollout.ts server-v4/src/app/v4-rollout-status.ts tests/server-v4/v4RolloutStatus.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js`
  - `pnpm exec eslint server-v4/src/app/declarationsWriteCutover.ts server-v4/src/app/v4-rollout-status.ts tests/server-v4/declarationsWriteCutover.test.js tests/server-v4/v4RolloutStatus.test.js tests/server-v4/appShell.test.js`
  - `pnpm exec eslint apps/api/src/startApiServer.js server-v4/src/config/server-v4-config.ts server-v4/src/app/build-v4-app.ts tests/appsApiRuntimeConfig.test.js tests/appsApiStart.test.js tests/apps/apiRuntimeConfig.test.js tests/server-v4/appShell.test.js tests/server-v4/legacyCompatRoutes.test.js`
- GitNexus scope check:
  - `detect_changes(scope: "all")` -> `risk_level: low`
  - `detect_changes(scope: "all")` sau `cng-xyq.2` -> `risk_level: high` do diff cham 2 file lon (`AccountManager.jsx`, `MSTAssignment.jsx`), nhung 4 test muc tieu cua shared combobox/account/importer/mst deu pass
18. `cng-xyq.10` da xong o muc tach helper `AiAssistant`:
   - them `src/components/ai-assistant/snapshotCache.js`, `src/components/ai-assistant/providerConfig.js`, va `src/components/ai-assistant/historyStore.js`
   - `src/components/AiAssistant.jsx` gio chi con orchestration/state/render, khong con giu inline snapshot cache, provider draft/health helpers, va local history store
   - bo sung regression tests `tests/aiAssistant.snapshotCache.test.js`, `tests/aiAssistant.providerHelpers.test.js`, `tests/aiAssistant.historyStore.test.js`; `tests/aiAssistant.config.test.jsx` van pass nhu smoke test cho panel config
   - targeted verify da pass:
     - `pnpm exec vitest run tests/aiAssistant.config.test.jsx tests/aiAssistant.snapshotCache.test.js tests/aiAssistant.providerHelpers.test.js tests/aiAssistant.historyStore.test.js --environment jsdom`
     - `pnpm exec eslint src/components/AiAssistant.jsx src/components/ai-assistant/snapshotCache.js src/components/ai-assistant/providerConfig.js src/components/ai-assistant/historyStore.js tests/aiAssistant.config.test.jsx tests/aiAssistant.snapshotCache.test.js tests/aiAssistant.providerHelpers.test.js tests/aiAssistant.historyStore.test.js`
19. `cng-xyq.11` da xong o muc baseline test + tach panel `RulesEditor`:
   - them `src/components/rules-editor/RulesSimulationPanel.jsx` va `src/components/rules-editor/RulesHistoryPanel.jsx`, rut 2 block JSX lon khoi `src/components/RulesEditor.jsx`
   - bo sung regression tests `tests/rulesEditor.test.jsx`, `tests/rulesEditorSimulationPanel.test.jsx`, va `tests/rulesEditorHistoryPanel.test.jsx`
   - flow da duoc khoa bang test: mo phong KPI, refresh lich su, expand chi tiet, va khoi phuc phien ban lich su
   - targeted verify da pass:
     - `pnpm exec vitest run tests/rulesEditor.test.jsx tests/rulesEditorSimulationPanel.test.jsx tests/rulesEditorHistoryPanel.test.jsx --environment jsdom`
     - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/RulesSimulationPanel.jsx src/components/rules-editor/RulesHistoryPanel.jsx tests/rulesEditor.test.jsx tests/rulesEditorSimulationPanel.test.jsx tests/rulesEditorHistoryPanel.test.jsx`
20. `cng-xyq.13` da xong o muc tach control inline khoi `RulesEditor`:
    - them `src/components/rules-editor/controls/RuleNumberInput.jsx`, `TierEditor.jsx`, `CodeMultiSelect.jsx`, `LicenseCodeInput.jsx`, `AgencyInput.jsx`, `LicensePointTable.jsx`, va `AgencyExcludeEditor.jsx`
    - `src/components/RulesEditor.jsx` giam tiep tu 1625 dong xuong 1143 dong sau khi rut controls va input so dung chung
    - bo sung regression test moi `tests/rulesEditor.controls.test.jsx` de khoa chon/bo chon ma, uppercase code, them bac, them dong ma giay phep, va dai ly loai tru
    - targeted verify da pass:
      - `pnpm exec vitest run tests/rulesEditor.test.jsx tests/rulesEditorSimulationPanel.test.jsx tests/rulesEditorHistoryPanel.test.jsx tests/rulesEditor.controls.test.jsx --environment jsdom`
      - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/RulesSimulationPanel.jsx src/components/rules-editor/RulesHistoryPanel.jsx src/components/rules-editor/controls/RuleNumberInput.jsx src/components/rules-editor/controls/TierEditor.jsx src/components/rules-editor/controls/CodeMultiSelect.jsx src/components/rules-editor/controls/LicenseCodeInput.jsx src/components/rules-editor/controls/AgencyInput.jsx src/components/rules-editor/controls/LicensePointTable.jsx src/components/rules-editor/controls/AgencyExcludeEditor.jsx tests/rulesEditor.test.jsx tests/rulesEditorSimulationPanel.test.jsx tests/rulesEditorHistoryPanel.test.jsx tests/rulesEditor.controls.test.jsx`
21. `cng-jyz` da xong o muc tach config tab/orchestration khoi `RulesEditor`:
   - them `src/components/rules-editor/RulesConfigTabsPanel.jsx` de gom JSX cho 3 tab `groups/license/bonus`
   - them `src/components/rules-editor/hooks/useRulesConfigState.js` de tach derived state + handler `groups/license/agencies` khoi file chinh
   - `src/components/RulesEditor.jsx` hien chi wiring panel/hook moi, khong con giu inline block config tab va handler update lien quan
   - bo sung regression tests `tests/rulesEditorConfigTabsPanel.test.jsx` va `tests/useRulesConfigState.test.jsx`
   - targeted verify da pass:
     - `pnpm exec vitest run tests/useRulesConfigState.test.jsx tests/rulesEditorConfigTabsPanel.test.jsx tests/rulesEditor.test.jsx --environment jsdom`
     - `pnpm exec eslint src/components/RulesEditor.jsx src/components/rules-editor/RulesConfigTabsPanel.jsx src/components/rules-editor/hooks/useRulesConfigState.js tests/rulesEditorConfigTabsPanel.test.jsx tests/useRulesConfigState.test.jsx`

## Notes

- GitNexus impact/context dang bi lock file `.gitnexus/lbug` do session `gitnexus serve`; tam thoi da fallback sang caller grep de scope edit an toan.
- Working tree hien co thay doi chua commit cho `cng-xyq.7`; `cng-xyq.5` da duoc commit thanh rollout-plan artifact rieng.
- `package.json` da co script `gitnexus:serve` tu thay doi truoc do; phien nay bo sung them dependency `helmet` va `express-rate-limit`.
- `cng-9dx` chi dong bo tai lieu/notebook, khong thay doi runtime code.
- `cng-xyq.3` khong doi logic nghiep vu; chi tang guardrail de app shell va tung module co fallback ro rang khi render/runtime error xay ra.
- `cng-xyq.2` co working tree chua commit. Shared component moi da co test rieng; lint con 2 warning `react-refresh/only-export-components` do file export helper thuần.
- GitNexus `detect_changes(scope: "all" | "unstaged")` trong worktree nay dang tra `No changes detected` du `git status` van co diff local; can xem ket qua nay la khong du tin cay cho slice `cng-jyz`.
- `cng-xyq.5` draft plan hien de xuat thu tu rollout:
  - wave 0: rollout instrumentation
  - wave 1: `teams` + `mst-assignments` + `hq-agencies`
  - wave 2: `kpi-rules` + `kpi-adjustments`
  - wave 3: auth parity closure
  - wave 4-5: declarations shadow rollout va write cutover
- `cng-xyq.7` hien chi doi logic mount tren legacy server; khong doi `buildV4App` hay router internals ben trong `server-v4`.
- `cng-xyq.7` da hoan tat va dong bead; working tree hien chi chua commit thay doi wave-1 mount truoc khi bat dau wave-2.
- `cng-wh8` la bead tiep theo cho wave-2 mount `kpi-rules` + `kpi-adjustments`.
- `cng-wh8` da pass targeted lint + node verification cho startup mount helper, `server.monitor`, `appShell`, legacy compat, `postgresKpiRulesRoute`, va `postgresKpiAdjustmentsRoute`.
- `cng-wh8` da hoan tat va dong bead; wave-2 mount da duoc chot thanh commit rieng.
- `cng-d0a` la bead active tiep theo cho auth parity closure truoc declarations rollout.
- `cng-d0a` da hoan tat va dong bead; auth parity canonical da pass targeted lint + node verification.
- `cng-0fs` la bead tiep theo cho declarations shadow rollout va compat telemetry gate.
- `cng-0fs` da xong o muc code/test trong worktree hien tai va bead da duoc close qua WSL + `BEADS_DIR=/mnt/e/GPT/kpi_source_code_v4/.beads`.
- `compatibility.declarationShadow` hien group cac gate declarations theo 4 nhom nghiep vu; neu bat ky legacy compat route nao con co hit thi nhom lien quan se chuyen `warn`, giup operator triage truoc write cutover.
- `gitnexus_detect_changes(scope: "all")` tra ve `No changes detected` du `git status` van co diff; can kiem tra lai GitNexus/worktree awareness truoc luc dung no lam gate cho commit cua bead nay.
- Remaining write-cutover risk sau `cng-0fs`: legacy aliases declarations van con song va duoc mount trong compat layer; can co quyet dinh rieng cho block mode/cutover sequence truoc khi dong bead write-cutover.
- `cng-2wn` da xong o muc code/test va bead da duoc dong; rollout metadata gio tach rieng declaration shadow gate va declaration write-cutover policy, nen operator thay ro khi nao shadow xanh nhung cutover van phai hold vi guard mode/hit counter.
- `cng-7wv` da duoc hoan tat: env `KPI_API_IMPORTER_COMPAT_GUARD_MODE` trong `apps/api` gio di het duong xuong `server-v4` qua top-level runtime config, va `buildV4App` cung fallback ve config nay khi khong co override tracker rieng.
- bead ready tiep theo theo `bd ready` sau khi dong planning la `cng-xyq.8` cho MSTAssignment helper + layout decomposition; day la slice an toan nhat de mo dau wave-1 implementation.
- `frontend-wave1-decomposition.md` la artifact root-level chot danh sach module dich, thu tu tach nho, va test gate cho 4 frontend fat component lon nhat.
- `cng-xyq.4` da xong o muc planning/backlog; 4 child bead moi (`cng-xyq.8` -> `cng-xyq.11`) da duoc tao de chuyen ngay sang implementation slices nho.
- `cng-xyq.8` da xong o muc tach helper UI; phan state/layout hook cua MSTAssignment da duoc tach thanh bead rieng `cng-xyq.12` de giu moi bead gon va de verify.
- `cng-xyq.12` da xong o muc tach hook state/layout cho `MSTAssignment`.
- `cng-xyq.9` da xong o muc tach pure model + form/filter hooks cho `KPIAdjustments`: them `src/components/kpi-adjustments/model/*`, `src/components/kpi-adjustments/hooks/*`, rut logic trung lap khoi file chinh, va bo sung `tests/kpiAdjustments.model.test.js` + `tests/kpiAdjustments.hooks.test.jsx`.
- targeted verify cho `cng-xyq.9` da pass:
  - `pnpm exec vitest run tests/kpiAdjustments.test.jsx tests/kpiAdjustments.model.test.js tests/kpiAdjustments.hooks.test.jsx --environment jsdom`
  - `pnpm exec eslint src/components/KPIAdjustments.jsx src/components/kpi-adjustments/model/businessDirectory.js src/components/kpi-adjustments/model/calculationInfo.js src/components/kpi-adjustments/model/guidanceGroups.js src/components/kpi-adjustments/model/settingsDraft.js src/components/kpi-adjustments/hooks/useKpiAdjustmentForm.js src/components/kpi-adjustments/hooks/useKpiAdjustmentFilters.js tests/kpiAdjustments.test.jsx tests/kpiAdjustments.model.test.js tests/kpiAdjustments.hooks.test.jsx`
- `cng-xyq.10` la slice wave-1 hop ly nhat tiep theo de tach snapshot/provider/history helper khoi `AiAssistant`.
- `cng-xyq.10` da hoan tat o muc helper extraction cho `AiAssistant`; buoc tiep theo trong wave-1 la `cng-xyq.11` de dat baseline test va tach panel khoi `RulesEditor`.
- `cng-xyq.11` da hoan tat o muc panel decomposition cho `RulesEditor`; phan con lai hop ly nhat neu tiep tuc wave-1 la tach cac control/editor nho va co the seed them bead rieng cho RulesEditor slice tiep theo.
- `cng-xyq.13` da hoan tat; `RulesEditor` hien da tach xong panel + control co san, phan con lai neu muon giam them coupling se la config-tab/orchestration layer, nhung wave-1 backlog con bead pending hop ly hon la `AiAssistant` slice B.
- `cng-xyq.14` da hoan tat; `AiAssistant` hien da tach panel `config/history/chat`, `AiAssistantStatusSidebar`, va hook `useAiAssistantConfig` / `useAiConversation` ra khoi `src/components/AiAssistant.jsx`, trong khi file goc giu lai orchestration snapshot/insight/history flow.
- verify `cng-xyq.14`:
  - `pnpm exec vitest run tests/aiAssistant.config.test.jsx tests/aiAssistant.panels.test.jsx tests/useAiConversation.test.jsx tests/useAiAssistantConfig.test.jsx --environment jsdom`
  - `pnpm exec eslint src/components/AiAssistant.jsx src/components/ai-assistant/hooks/useAiConversation.js src/components/ai-assistant/hooks/useAiAssistantConfig.js src/components/ai-assistant/panels/AiAssistantChatPanel.jsx src/components/ai-assistant/panels/AiAssistantHistoryPanel.jsx src/components/ai-assistant/panels/AiAssistantStatusSidebar.jsx src/components/ai-assistant/panels/AiAssistantConfigPanel.jsx tests/aiAssistant.panels.test.jsx tests/useAiConversation.test.jsx tests/useAiAssistantConfig.test.jsx`
- epic `cng-xyq` da du dieu kien dong: tat ca child task rollout/server-v4, security hardening, checklist verification, va 4 slice refactor frontend wave-1 deu da closed.
- `cng-jyz` da duoc mo va claim cho wave-2 `RulesEditor`; slice config tabs da xong truoc do, va `cng-lte` vua hoan tat phan workflow save/restore/simulation orchestration tiep theo.
- `gitnexus_detect_changes(scope: "all")` van tra `No changes detected` ngay ca sau helper extraction, nen tiep tuc coi day la van de worktree-awareness cua GitNexus; gate thuc te van dua tren `git status`, lint, va test muc tieu.
- `tests/server.monitor.test.js` van in stderr khi `dist/server-v4/index.js` khong co trong vitest runtime, nhung suite van pass vi startup path fallback dung nhu hien trang.
- GitNexus `detect_changes` da hoat dong dung tro lai trong worktree nay sau khi xoa index cu trung ten cua repo goc `E:\GPT\kpi_source_code_v4`; root cause la registry co 2 entry cung ten `kpi_source_code_v4`.
- `cng-7z0.32` da hoan tat audit accessibility cho `Import Data`, `Gán MST`, va `Điểm KPI +/- Thêm`:
  - them smoke audit `tests/playwright/accessibility-admin.spec.js` dung `axe-core` de quet 3 tab admin runtime
  - fix accessible name cho date/select controls trong `DataImporter*`, bo sung keyboard focus cho vung bang cuon ngang cua `DataImporter` va `MSTAssignment`, va tang contrast cho toolbar/badge/button text trong workflow import
  - targeted verify da pass:
    - `pnpm exec eslint src/components/dataImporter/DataImporterMonitoringPanel.jsx src/components/dataImporter/DataImporterQueryFilterControls.jsx src/components/dataImporter/DataImporterTableResults.jsx src/components/dataImporter/DataImporterSyncPreviewPanel.jsx src/components/dataImporter/DataImporterCoCodeConfigPanel.jsx src/components/dataImporter/DataImporterGridToolbarControls.jsx src/components/dataImporter/DataImporterListControlsPanel.jsx src/components/mst-assignment/table/MstAssignmentDataTablePanel.jsx tests/playwright/accessibility-admin.spec.js`
    - `pnpm run build`
    - `pnpm exec playwright test tests/playwright/accessibility-admin.spec.js --config=playwright.config.mjs --workers=1`
- `cng-7z0.33` da hoan tat:
  - `tests/playwright/sync-flow.spec.js` gio co them regression runtime cho bo loc MST + khoang ngay va quick-search tren bang preview sau sync preview
  - targeted verify da pass:
    - `pnpm exec eslint tests/playwright/sync-flow.spec.js`
    - `pnpm exec playwright test tests/playwright/sync-flow.spec.js --config=playwright.config.mjs --workers=1`
- `cng-2k4.22 / slice G` da xong o muc cleanup production export hygiene:
  - xoa 4 helper adjustment summary da chet trong `server/reportExport.js` va bo import `createAdjustmentTotals` khong con dung den
  - GitNexus impact truoc khi sua cho 4 helper deu `LOW`, `impactedCount: 0`; `detect_changes` van over-report `critical` do file-level process mapping, nhung diff tay xac nhan chi cham dead-code cleanup + `task.md`
  - targeted verify da pass:
    - `pnpm exec eslint server/reportExport.js`
    - `pnpm exec vitest run tests/server.reportWatermark.test.js tests/reportExportPayloads.test.js --environment node`
- `cng-2k4.22 / slice H` da xong o muc react-refresh hygiene:
  - tach helper schedule draft sang `src/components/reporting/reportingScheduleDraft.js` va helper staff roster sang `src/components/shared/staffComboboxOptions.js`
  - cap nhat caller `useReportViewerActions`, `AccountManager`, `useMSTAssignmentBootstrapWorkspace`, va test imports de giu nguyen contract
  - targeted verify da pass:
    - `pnpm exec eslint src/components/reporting/ReportingPanels.jsx src/components/reporting/reportingScheduleDraft.js src/components/reporting/useReportViewerActions.js src/components/shared/StaffCombobox.jsx src/components/shared/staffComboboxOptions.js src/components/AccountManager.jsx src/components/mst-assignment/hooks/useMSTAssignmentBootstrapWorkspace.js tests/reportingPanels.test.jsx tests/reportingScheduleDraft.test.js tests/staffCombobox.test.jsx tests/staffComboboxOptions.test.js tests/accountManager.staff.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx`
    - `pnpm exec vitest run tests/reportingPanels.test.jsx tests/reportingScheduleDraft.test.js tests/staffCombobox.test.jsx tests/staffComboboxOptions.test.js tests/accountManager.staff.test.jsx tests/useMSTAssignmentBootstrapWorkspace.test.jsx --environment jsdom`
- `cng-2k4.22 / slice I` da xong o muc report shell regression hardening:
  - them browser regression trong `tests/playwright/lazy-tab-shell.spec.js` de khoa fallback focus khi workflow guide mo `Báo cáo KPI` luc `ReportCenterPanel` chunk con dang treo
  - them browser regression trong `tests/playwright/report-viewer.spec.js` de khoa handoff focus tu action `Tới khu export`
  - them `tests/kpiCalculator.navigation.test.jsx` de khoa loading status va fallback focus cua `KPICalculator` o jsdom contract level
  - targeted verify da pass:
    - `pnpm exec eslint tests/playwright/lazy-tab-shell.spec.js tests/playwright/report-viewer.spec.js`
    - `pnpm exec playwright test tests/playwright/lazy-tab-shell.spec.js tests/playwright/report-viewer.spec.js --config=playwright.config.mjs --workers=1`
    - `pnpm exec eslint tests/kpiCalculator.navigation.test.jsx tests/kpiCalculator.errorBoundary.test.jsx`
    - `pnpm exec vitest run tests/kpiCalculator.navigation.test.jsx tests/kpiCalculator.errorBoundary.test.jsx --environment jsdom`

## Previous Completed Slice

- `cng-4fo` — Fact-check Gemini review V1 va seed backlog follow-up
- `cng-bik` — Bo sung test cho canh bao disk error trong healthcheck
### Checkpoint: spec ecus-sync-declaration-write-fix / task 1 exploratory reproduction

- Done: added `tests/server-v4/declarationsImportSuffixMerge.test.ts`; each test uses a copied `data/storage.sqlite` in a unique temp directory and changes only that copy. Production code remains unchanged.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => A PASS; B and C FAIL as expected on the unfixed baseline.
- Risk: baseline preserves `so_tk_full = 108655415630` / `so_tk_suffix = 0` when suffix 2 arrives later; test intentionally remains red until the scoped fix.
- Decision: counterexample confirms `mergeDeclarationRows` skips suffix fields; do not alter the test or production code in this task.
- Next: task 2 may add observation-first preservation coverage; task 3 applies the monotonic-max suffix fix.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 2 preservation baseline

- Done: added observation-first preservation coverage in `tests/server-v4/declarationsImportSuffixMerge.test.ts`: scenario A, generated single-version imports, reviewed business-field lock, MST include/exclude filtering, and generated formatted-versus-digits canonical-key checks. Production code remains unchanged.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => 5 preservation tests PASS; the two task-1 reproduction assertions B/C FAIL as expected on the unfixed baseline. PBT task status recorded as passed.
- Risk: the suite is intentionally red until task 3 fixes monotonic suffix selection; observed MST baseline reports `fetched: 2` for two source rows even when one is filtered.
- Decision: retain expected B/C failures as bug evidence and preserve all observed non-bug outputs for post-fix regression verification.
- Next: task 3 only — apply the scoped monotonic-max/canonical-suffix production fix, then rerun this unchanged suite.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 3.1 suffix monotonic-max

- Done: changed only `server-v4/src/modules/declarations/declarationsImportService.ts` production logic: added digit-based `suffixDigit`/`digitsSuffix`, deferred `so_tk_full`/`so_tk_suffix`/`declaration_no_raw` in the normal merge loop, and conditionally promotes them only when the incoming suffix is greater. The reviewed P2 branch and `mapImportedDeclaration` remain untouched.
- Verify: fixed-code `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => 6 pass, 1 fail: scenario C has a now-stale expected summary (`updated: 1, skipped: 1`) after the correct suffix promotion adds an update. Preservation PBT cases passed; task-2 PBT status recorded passed. Baseline after temporarily stashing only the changed source => 5 pass, B/C fail as original counterexamples.
- Risk: the unchanged scenario-C summary expectation must be reconciled during the dedicated verification/test slice; no test was edited in task 3.1. Review-lock P2 and raw-digit mapping P3 are explicitly deferred.
- Decision: retain the production-only task-3.1 scope and the test evidence; do not mask the changed summary with an assertion update in this slice.
- Next: orchestrator should schedule the verification/test assertion reconciliation, then task 3.2 (reviewed P2) and task 3.3 (mapImportedDeclaration digits) as separate slices.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 3.2 reviewed P2

- Done: reviewed records now keep the business/review lock but promote identity-version fields through the task-3.1 monotonic suffix helper. `buildImportPlan` commits a locked merge only when that helper made a change; unchanged reviewed rows still increment `reviewLocked`. Added the minimal reviewed-suffix regression coverage.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node -t "reviewed"` => 2 pass. Full unchanged suite => 7 pass, 1 known failure: scenario C expects the pre-fix `{ updated: 1, skipped: 1 }` summary although the task-3.1 suffix promotion adds a second update; preservation PBT cases pass and status is recorded passed.
- Risk: no source or test changes address the known scenario-C summary assertion; that belongs to the dedicated verification/test reconciliation, not P2. Task-1 B/C counterexample and task-3.1 evidence remain intact.
- Decision: retain the review-lock for all business fields and review metadata, while permitting only identity-version promotion plus its existing raw identity metadata.
- Next: task 3.3 must adjust only `mapImportedDeclaration` suffix extraction; then the verification slice can reconcile the scenario-C assertion and run the full declaration suite.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 3.3 raw-digit suffix mapping

- Done: changed only `mapImportedDeclaration` in `server-v4/src/modules/declarations/declarationsImportService.ts` so `so_tk_suffix` comes from `digitsSuffix(soTkRaw)`. The existing server-v4 `normalizeDeclarationNumber` remains the canonical 11-digit `so_tk`; `so_tk_full` still preserves the original raw value. Added one focused formatted-first-import regression assertion in `tests/server-v4/declarationsImportSuffixMerge.test.ts`.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node -t "derives the suffix from digits"` => 1 pass, 0 fail.
- Risk: the task-3.1 scenario-C summary assertion remains intentionally stale (`updated: 1, skipped: 1`) and is preserved for task 4 reconciliation; it was not edited in this slice.
- Decision: reuse the existing digit helper rather than alter either normalization function or any merge behavior.
- Next: task 4 should reconcile the known scenario-C summary expectation and run the full declaration validation suite.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.1 reproduction verification

- Done: reconciled only Scenario C’s stale summary expectation in `tests/server-v4/declarationsImportSuffixMerge.test.ts`. In the second batch, suffix `0` updates `num_items`, then suffix `2` promotes `so_tk_full`/`so_tk_suffix`; both are intentional updates.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => PASS (9), FAIL (0). Scenario C summary is exactly `{ fetched: 2, imported: 0, updated: 2, skipped: 0, reviewLocked: 0 }`; Scenarios A/B/C all pass, and the stored record remains one row with `so_tk_full = 108655415632`, `so_tk_suffix = "2"`.
- Risk: GitNexus local CLI index is unavailable for this workspace (it only listed unrelated repositories); this slice edited no production symbol, only the already-scoped test expectation and notebook checkpoint.
- Decision: retain the post-fix two-update semantic rather than the pre-fix skipped-row summary.
- Next: task 4.2 verification of preservation tests; do not add unrelated tests in this verification lane.
### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.2 preservation verification

- Done: reran the unchanged declaration suffix-merge coverage; no production or test source was changed.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => PASS (9), FAIL (0). Preservation coverage remains green: scenario A, formatted first import, generated single-version records, reviewed business lock, reviewed identity promotion, MST include/exclude, and generated canonical-key equivalence.
- Risk: no regression observed against the task-2 baseline (five original preservation checks passed); reviewed identity promotion is an intentional P2 behavior added after that baseline.
- Decision: no test correction was needed; retain the established post-fix semantics and coverage unchanged. PBT status recorded as passed.
- Next: task 4.3 unit-level suffix/reviewed coverage, if scheduled.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.3 unit suffix and reviewed-P2 coverage

- Done: added `tests/server-v4/declarationSuffixHelpers.test.ts` with direct coverage for digit-only suffix extraction from formatted, short, canonical-11, and defensive multi-digit inputs; strictly-greater monotonic promotion; and reviewed-record P2 promotion with business/review fields preserved. Exported the already-implemented internal helper/merge symbols solely for this focused unit test; runtime behavior is unchanged.
- Verify: `rtk vitest run tests/server-v4/declarationSuffixHelpers.test.ts --environment node` => PASS (3), FAIL (0).
- Risk: PBT status: not run / not applicable — task 4.3 is the specified unit-test task; existing property coverage remains in `declarationsImportSuffixMerge.test.ts` and is not changed here.
- Decision: retain numeric comparison so the defensive multi-digit suffix `10` correctly outranks `2`, while equal/lower suffixes leave the stored identity unchanged.
- Next: task 4.4 property-based preservation/cross-source verification, if scheduled.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.4 preservation and cross-source PBT

- Done: added generated version-order assertions for argmax suffix plus business-field preservation; added generated greatest-suffix-first preservation coverage; expanded canonical-key coverage to explicit Excel-formatted versus ECUS-digit inputs in both source orders.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => PASS (9), FAIL (2). Cross-source key PBT passes. Both new version PBTs fail after one generated case and shrink to `base11="10000000000"`, `branch="HN"`, suffixes `[0,1]`.
- Risk: PBT status: FAILED. The failure is reproducible for both arbitrary-order argmax and greatest-suffix-first preservation properties; no production source was changed. `update_pbt_status` was attempted but rejects task 4.4 because it is not registered as a PBT task.
- Decision: retain the failing PBTs and exact counterexample for the next triage slice; do not weaken the assertions or modify production code in task 4.4.
- Next: triage the `[0,1]` failure to decide whether the PBT expectation or declaration merge behavior is incorrect, then rerun this focused suite.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.4 PBT triage

- Done: diagnosed the valid counterexample `base11="10000000000"`, `branch="HN"`, suffixes `[0,1]`. `mapImportedDeclaration` retains canonical `so_tk="10000000000"`, key `10000000000_HN`, and full versions `100000000000`/`100000000001`; `mergeDeclarationRows` correctly promotes suffix `0→1`. The defect was that its normal field loop then replaced existing `licenseCodes`/source arrays and `fillNumericIfPresent` replaced the existing `licenses` KPI count. `commitImportedDeclarations` applies the same-key insert then update correctly, and canonical read returns the merged record; persistence was not the cause. Updated the merge to fill license arrays/count only when blank, preserving assigned business fields, and strengthened the existing PBT assertions for source codes and numeric license count.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => PASS (11), FAIL (0). The generated argmax, greatest-suffix-first preservation, and cross-source PBTs are green. `update_pbt_status` was attempted for task 4.4 on both failure and pass but the tracker rejects it because task 4.4 is not registered as a PBT task.
- Risk: this intentionally prevents later ECUS versions from overwriting nonblank license/KPI assignments; blank legacy values may still be populated from incoming data. No `co_count` or branch-column files were touched.
- Decision: the generator is valid under the documented VNACCS 11-digit base plus one suffix rule; the failure exposed a production merge defect, so the generator remains unchanged.
- Next: continue only with the separately scheduled task 4.5 integration or post-fix scope validation; no commit or push was performed.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 4.5 copied-SQLite integration

- Done: executed only the focused declaration suffix integration suite. Each case copies `data/storage.sqlite` into a unique temporary directory, clears and writes only that copy; no production SQLite file, `co_count`, or branch-column source was modified.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node` => PASS (11), FAIL (0). Covered A (2→0 preserves suffix 2), B (0 then 2), C (same-batch 0/2), reviewed P2 identity promotion with business/review lock, and Excel-formatted ↔ ECUS-digit cross-source dedup in both orders; each asserted a single canonical-key record where applicable.
- Risk: the PBT status update API rejects task 4.4 as not registered as a PBT task, despite its generated assertions running green in this target suite; existing passing result is recorded here.
- Decision: task 4.5 integration is complete; retain the focused copied-DB harness and do not expand into post-fix build/scope tasks.
- Next: orchestrator may schedule task 5 scope/build validation or task 6 declarations regression checkpoint; no commit or push was performed.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 5 post-fix build and scope check

- Done: completed the approved static-inventory substitute for unavailable GitNexus. The scoped production diff is only `server-v4/src/modules/declarations/declarationsImportService.ts`; the scoped untracked tests are `tests/server-v4/declarationsImportSuffixMerge.test.ts` and `tests/server-v4/declarationSuffixHelpers.test.ts`. No `co_count` or branch-column source was changed.
- Verify: `rtk pnpm run build:server-v4` => PASS (TypeScript build plus 6 JS companions copied). `rtk git diff --check` => PASS. Static direct-reference inventory: `mergeDeclarationRows` is called only by `buildImportPlan` (plus the focused unit test); `mapImportedDeclaration` is used only by `buildImportPlan` and `getEcusTouchedKeys`. Both signatures are unchanged, so d=1 callers require no migration.
- Risk: the worktree contains pre-existing unrelated modified/untracked files (`.kiro/specs/ecus-sync-redesign/tasks.md`, `data/storage.sqlite`, `docs/open-backlog.md`, ECUS property tests, and log output); they were neither altered nor included in this task’s scope result.
- Decision: task 5 is complete using the approved static inventory; retain the existing suffix-fix production file and two focused test files as the declared scope. No commit, push, `co_count`, or branch changes were performed.
- Next: orchestrator may schedule task 6’s full declarations checkpoint; do not run it as part of this slice.

### Checkpoint: spec ecus-sync-declaration-write-fix / task 6 full declarations suite

- Done: ran only the required full related declarations regression checkpoint; no production or test source was changed.
- Verify: `rtk vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts tests/server-v4/declarationsStore.test.js tests/server-v4/sqliteDeclarationsStore.test.js --environment node` => PASS (14), FAIL (0).
- Risk: no regression was observed in the declarations store or SQLite declarations store coverage; the suite includes the suffix merge property coverage.
- Decision: task 6 checkpoint is green; no baseline/stash diagnostic was needed and no commit/push was performed.
- Next: task 7 tracking reconciliation remains outside this task’s scope.

### Checkpoint: runtime UI test handoff

- Done: verified existing backend v4 (`apps/api/src/cli.js`, PID 2212) listens on 5000 and existing Vite (`node_modules/vite/bin/vite.js`, PID 17356) listens on 5173; neither process was stopped or replaced.
- Verify: `GET http://127.0.0.1:5000/api/v4/health` = 200; `GET http://127.0.0.1:5173/` = 200; `GET http://127.0.0.1:5173/api/v4/health` = 200 and returns `version: v4-scaffold` via the configured proxy target `localhost:5000`.
- Risk: v4 health reports rollout readiness `degraded` (compatibility-verification state), but service and proxy are available for UI testing.
- Decision: retain the healthy existing processes and use `http://localhost:5173/` for browser UI testing; no source/config changes made.
- Next: user may test UI; leave the existing backend/frontend processes running until explicitly asked to stop them.
### Checkpoint: v4-production-write-cutover / Fast Task planning complete

- Done: Đã tạo đặc tả thực thi `.kiro/specs/v4-production-write-cutover/tasks.md`; kế hoạch phân biệt CODE với OPERATOR, bao phủ baseline worktree/commit scoped (cấm push), evidence audit, provisioning, data migration, staged routing, declaration guard, final no-fallback và retirement.
- Verify: Đã đối chiếu requirements/design; 13 Correctness Properties đều có PBT task riêng, mỗi leaf task có requirements, verification, risk, dependency/gate, và Task Dependency Graph JSON có wave liên tiếp.
- Risk: PostgreSQL target details, secret references, quyền operator, migration/backfill và promotion vẫn là external gates; không có giả định target production hoặc evidence lịch sử là đủ.
- Decision: Không triển khai code, không tạo commit và không push trong pha lập kế hoạch; giữ Active Slice hiện tại `cng-sr1.6` không đổi.
- Next: Mở `tasks.md`, chọn "Start task" từ wave 0 sau khi release owner xác nhận phạm vi và operator cung cấp target details đã redaction.

### Checkpoint: v4-production-write-cutover task 1.1 / blocked before implementation

- Done: read `.kiro/specs/v4-production-write-cutover/.config.kiro`, requirements, design, and task 1.1 definition; confirmed this is a feature spec.
- Verify: GitNexus MCP availability check found no GitNexus tool exposed in this session; installed Kiro Powers list is empty.
- Risk: the required upstream impact analysis and blast-radius table cannot be produced before introducing control-plane contracts.
- Decision: no source, test, operator, provisioning, commit, or push action was performed; no substitute analysis was used.
- Next: obtain explicit authorization to use an alternative impact-analysis method, or provide GitNexus MCP access, then rerun the pre-edit gate for task 1.1.

## Slice — v4-production-write-cutover Task 2.1 (PostgreSQL readiness + fail-closed provisioning evidence)

- Active Slice: `v4-production-write-cutover` Task 2.1 **[CODE]** — mo rong apps/api config + startup/readiness cho PostgreSQL config identity redaction + provisioning evidence fail-closed.
- Static blast-radius (GitNexus off; user-approved static inventory):
  - `resolveApiRuntimeConfig` (apiRuntimeConfig.js) — d=1: `startApiServer` (cung file), tests `appsApiRuntimeConfig.test.js`, `apps/apiRuntimeConfig.test.js`. Change additive (them field), khong doi chu ky.
  - `resolveApiProjectRoot` — d=1: `startApiServer.js`, tests. Khong cham.
  - `startApiServer` — d=1: `apps/api/src/cli.js`, tests `appsApiStart.test.js`. Return object them field `provisioningEvidence` (additive), `buildOptions` khong doi (giu nguyen assert exact cua test cu). Risk: LOW.
  - Module moi `apps/api/src/postgresReadiness.js` — 0 upstream (moi tao).
- Done: them `apps/api/src/postgresReadiness.js` (redaction contract mirror cua cutoverControlPlane.ts: fingerprint/redactSecret/redactEndpoint/assertRedactedPayload + evaluatePostgresReadiness/assertPostgresReady, fail-closed); mo rong `apiRuntimeConfig.js` parse `KPI_API_POSTGRES_SECRET_REF/SECRET_VERSION/RESOURCE_ID/TLS_MODE` (redacted config identity, khong giu raw URL); wire startup readiness gate opt-in vao `startApiServer.js` (`requirePostgresReadiness`/`KPI_API_POSTGRES_READINESS_REQUIRED`), expose `runtime.provisioningEvidence`, fail-closed khi postgres mode + probe chua `ready`; test `tests/appsApiPostgresReadiness.test.js`.
- Verify: `pnpm exec vitest run tests/appsApiPostgresReadiness.test.js tests/appsApiRuntimeConfig.test.js tests/appsApiStart.test.js tests/appsApiStartServer.test.js tests/apps/apiRuntimeConfig.test.js --environment node` → 5 files / 34 tests passed; `pnpm typecheck:server-v4` → 0 error; `eslint` tren 4 file cham → 0 error.
- Risk: readiness enforcement la opt-in nen default sqlite-dual-write path va harness cu khong bi anh huong; connectivity/least-privilege la injected probe (khong ket noi PostgreSQL that, khong doc secret plaintext). Real connectivity/least-privilege probe (dung `pg`) va evidence ledger persistence van thuoc pham vi operator/other tasks.
- Decision: tai su dung redaction contract bang cach re-state trong JS runtime (apps/api chi import compiled dist server-v4, khong import .ts luc runtime) de evidence byte-compatible voi ledger; khong sua contract TS.
- Next: Task 2.2 (schema manifest/migration evidence quanh migrationEngine.ts) va Task 2.3 (V3 isolation collector) van la CODE tasks tiep theo; connectivity/least-privilege probe that + ledger wiring cho startup evidence la follow-up.

- Da reconcile tiep ngay 2026-05-13 sau khi hoan tat Task 3.3 cua spec `v4-production-write-cutover` (reconciliation reporter). Da them module thuan `server-v4/src/migration/reconciliationReporter.ts` (539 dong) so sanh source (SQLite snapshot) vs destination (Postgres) theo dataset/partition: row count, missing/extra/duplicate keys, canonical business-field mismatch va checksum theo partition; discrepancy luu redacted (chi key fingerprint / field name / value fingerprint / counts), tao report moi moi lan chay (runId nonce) va health outcome (`ready` neu sach, `blocked` neu co mismatch); clean run phat `reconciliation` evidence moi qua AuditEvidenceStore. Test di kem `tests/server-v4/reconciliationReporter.test.js` (18 case: clean, missing, extra, duplicate src/dest, field mismatch canonical, redaction, partition checksum, dest-column mapping, fail-closed plan binding, fresh-report-per-run). Verify: `typecheck:server-v4` xanh + vitest 18/18 pass. Blast-radius static: module additive (0 d=1 broken); tai su dung `DataMigrationManifest`/`ManifestDataset` (3.1) va redaction/evidence contracts (`cutoverControlPlane.ts`); KHONG doi signature `productionBackfillRunner.ts` (3.2). Chua commit/push. Next: Task 3.4/3.5 (PBT manifest scope + reconciliation Property 5).

## Active Slice — v4-production-write-cutover Task 4.4 (PBT Property 6)

- Slice: 1 bead = Task 4.4 `[CODE — PBT]` Property 6 "Dual-write journal đầy đủ theo request" (spec `v4-production-write-cutover`).
- Done: Them test-only additive `tests/server-v4/dualWriteJournalCompleteness.property.test.js` (fast-check ^4.8.0, 200 iterations/property, 3 properties). Fake in-memory writers + injected clock, KHONG DB that. Kiem: journal day du truong + outcome dung theo (primary,shadow) + dedup replay khong goi lai writer/khong nhan doi queue + counters khop chuoi request + khong lo raw payload (whitelist field guard). Source `dualWriteCoordinator.ts` KHONG doi (surgical, 0 d=1 broken).
- Verify: `rtk vitest run tests/server-v4/dualWriteJournalCompleteness.property.test.js` => 3 passed; `pnpm exec vitest run ... --reporter verbose` => 3 passed (200 runs/property); `rtk run pnpm run typecheck:server-v4` => exit 0.
- Marked `[x] 4.4` trong `.kiro/specs/v4-production-write-cutover/tasks.md`.
- Handoff / Next: Task 4.3 (`[-]` journal/metric aggregation + bake evaluator) va Task 4.5 (Property 7 bake pass) van mo. Chua commit/push (theo yeu cau).

## Active Slice — v4-production-write-cutover Task 7.2 (2026-05-01)

- **Slice:** 7.2 [CODE — Integration] isolated PostgreSQL integration/smoke suite.
- **Done:** Them `tests/server-v4/cutoverIntegrationSmoke.test.js` (test-only, additive) phu provision/TLS/least-privilege readiness (fail-closed), ordered migrations + schema gate, representative manifest backfill + reconciliation, dual-write bake, alert delivery mock (recording sink), V3 four-dimensional isolation evidence, va rollback route-switch rehearsal. Tai su dung module da build, KHONG doi signature.
- **Isolation:** Moi test tao target isolated in-process (fake pg pool/adapter, in-memory evidence store, SQLite `:memory:`). Phan cham PostgreSQL that duoc guard bang `KPI_TEST_POSTGRES_URL` (describe.skip khi thieu, khong ket noi DB); khi co DB → schema rieng + `DROP SCHEMA ... CASCADE` teardown, `pg` import lazy.
- **Verify:** `pnpm run typecheck:server-v4` → exit 0. `rtk vitest run tests/server-v4/cutoverIntegrationSmoke.test.js` → 18 passed / 1 skipped (guarded ephemeral-DB test skip vi thieu `KPI_TEST_POSTGRES_URL`). Evidence redacted, `expectNoSecretLeak` guard cho moi evidence bundle/alert intent.
- **Blast radius:** test-only → 0 d=1 broken (khong sua source module nao). Chua cap nhat trang thai `[~]` cho 7.2 trong `tasks.md` vi orchestrator giu quyen chuyen trang thai task.
- **Handoff / Next:** 7.3 (release gates) va 7.4 (completion recorder) van la `[~]`; 7.3 co the include suite moi nay vao aggregate gate. Chi commit/push khi user yeu cau.

## Handoff — hoan thien che do khach (public viewer) 2026-11-26

- Done: khach (khong dang nhap, `KPI_V4_PUBLIC_VIEWER=true`) thay duoc danh sach to khai + bao cao. Fix goc: shared-sync storage GET bat buoc session → cache `decl_rows_v1` rong → bang rong. Mo whitelist doc 4 key toan cuc (`decl_rows_v1`,`hq_agencies_v1`,`team_roster_v1`,`kpi_rules_v2`) + GET `/imports/alerts` (duong `listAlertsPublic` rieng, chi ap khi actor la guest). Frontend: `useFilterPresets{enabled}` tat cho viewer; `canManageSync`/`syncConfigEnabled` luon qua syncBundle→workflowSession→listSnapshot+coMismatches; `dataImporterListProps` viewer → preset/column-config null; `ImportListTab` khong refresh `ui_layout_config_v1` cho guest.
- Verify: `publicViewerMode.test.js` 35/35; `accept-public-viewer-api.mjs` 28/28 stack song; browser guest probe: 10 dong/trang, tong 370, banner "Che do chi xem", khong con 401 ui_layout/alerts; lint 0 loi; typecheck server+frontend xanh; build:safe PASS 3 buoc.
- Risk: con sot biet truoc — `/alerts/notifications*` 401 (chuong ca nhan, co y khoa) va `/feedback-training/*` 503 (runtime chua noi, lane khac). Guest chi thay tab Danh sach; tat ca mutation van 401.
- Decision: mo alerts bang service method rieng + `isPublicViewerActor` de user that khong alertsManage KHONG bypass; khong mo `alerts/config`/`review`. Sync-config gate theo permission `canManageSync` thay vi role (sua luon noise 401 cua nhan vien quyen thap).
- Next: cho Lan nghiem thu tay → commit cuc bo. Bead `cng-0jr.13` da dong phien truoc; phien nay la phan hoan thien cung bead.

## Active Slice — ui-refresh-2026 (2026-11-26)

- Active Slice: epic `cng-7ft6`, spec `.kiro/specs/ui-refresh-2026` (requirements, design, tasks, mockups, handoff-prompt). Next ready task: 0.1 (`cng-7ft6.1`).
- Done: commit cuc bo 3 commit (`20a7337` filter-presets, `8bc2c32` guest backend, `289bb27` import-list UI + guest view); viet skill hop nhat `.devin/skills/kpi-ui-craft/SKILL.md` (emil-design-eng + Vercel web-interface-guidelines + taste-skill + frontend-design, chinh cho app nghiep vu); dung 3 ban mau `mockups/index.html` (A So cai, B Buong dieu hanh, C Ben cang; 2 man: To khai, Bao cao KPI da gop); viet spec + prompt giao viec; them `.cutover/measure-shell.mjs`; AGENTS.md muc 12 tro toi skill moi.
- Verify: mockup chup 6 anh 1440x900, 0 loi console, font tai duoc, khong cuon ngang; `node .cutover/measure-shell.mjs` baseline `48 PASS, 12 FAIL` (noi dung 1128px o 1920, 1000px o 1440; khach gap 7 request loi: notifications x2, feedback-training x2, mst_rows_v2, mst_history_v1, reporting/schedules).
- Risk: 1.2a/1.2b/1.3/2.2 la task kho (dung model manh, ra diff tay). Mockup chi la ban ve desktop, khong phai code that. `.gitignore` va `data/storage.sqlite` (staged delete) con nguyen tu phien truoc, chua commit.
- Decision: Lan da chot L1 an chuong voi khach, L2 go han Ho tro va Dao tao, L3 cho gop bao cao, L4 chon huong tu 3 ban mau. Con mo: D1 huong thiet ke, D2 font, D3 ten muc To khai, D4 theme mac dinh, D5 trang khach khong doc duoc.
- Next: giao task 0.1 → 0.4 cho model thuc thi bang `handoff-prompt.md`; Lan xem mockup va chot D1, D2, D5.

## Handoff — ui-refresh-2026 spec chot lai sau quyet dinh cua Lan (2026-11-26)

- Done: Lan chot huong C Ben cang, mo chi-doc cho khach o Gan MST / To doi / Quy tac / Diem cong tru (LAN noi bo), doi ten "Gan MST va Dai ly", muc menu "To khai", theme theo may, Tong quan tuong tac (xep hang nhan vien theo KPI hoac to khai, so nguoi tuy chon, tooltip bieu do, top cong ty, cong ty moi), lam moi ca 4 view con lai cua Bao cao KPI, cho phep commit cuc bo sau moi task. Da viet lai requirements/design/tasks (35 task, 0.1 den 4.4), them `progress.md` (so cai), `handoff-prompt.md` (mot prompt duy nhat), skill `.devin/skills/kpi-delivery-workflow` (duc ket obra/superpowers + mattpocock/skills), tai san font Source Sans 3 vao `public/fonts/`, cap nhat mockup C co tuong tac.
- Verify: mockup C chup lai 1440x900, doi tieu chi + doi so nguoi + hover tooltip chay dung, 0 loi console; `node .cutover/measure-shell.mjs --tabs mst-hq,teams,rules,adjustments,reports` liet ke du 11 request khach bi tu choi (da ghi vao progress.md); `pnpm bd:check` OK.
- Risk: 1.2a, 1.2b, 1.3, 2.2 la task kho voi model yeu; 0.5 lien quan bao mat (chi mo dung danh sach o design.md muc 5); 2.5 phu thuoc ten truong to khai (task bat buoc doc tu config, khong tu dat).
- Decision: font tu host khong them thu vien; khach khong co view Lich gui bao cao (chua email nguoi nhan); `KPI_V4_PUBLIC_VIEWER` van tat mac dinh; viet "Gan MST va Dai ly" kieu cau thuong.
- Next: Lan dan prompt trong `handoff-prompt.md` cho model thuc thi; no bat dau tu task 0.1.

## Handoff — ui-refresh-2026 task 0.1 (chuong thong bao) — 2026-11-27

- Done: them `src/lib/notificationAccess.js` (canShowNotifications), App.tsx chi render NotificationCenter khi co session that va quyen notificationView khong bi tat; test moi 7 case.
- Verify: vitest 3 file 11/11; typecheck xanh; lint 0 loi; build PASS; measure-shell khong con 401 `/alerts/notifications` va `/stream`.
- Risk: khong — nguoi dung binh thuong van thay chuong nhu cu.
- Decision: dung `auth` that thay `effectiveAuth`; quyen khong khai bao = duoc xem (khop template hien tai).
- Next: task 0.2 go Ho tro & Dao tao khoi frontend.
- Da reconcile tiep ngay 2026-11-27 sau khi xong task 1.2a cua spec ui-refresh-2026: mot top bar duy nhat gom tieu de trang, tim kiem Ctrl K, nut giao dien, chuong thong bao va menu tai khoan (AccountMenu moi, dang nhap/doi mat khau/dang xuat); test accountMenu 6/6, appShellFrame 4/4, e2e login-import 2/2, probe trinh duyet 8/8; next la task 1.2b navigation rail 76px.


### Hotfix HC trắng card (2026-11-28 14:33)
- Done: sửa brandTokens HC pha white → transparent; test mới 13/13; probe 4 theme + ảnh xác nhận.
- Verify: Lan Ctrl+Shift+R rồi vào wizard chọn Excel/ECUS ở mọi theme — card chọn là tối ấm, không trắng.
- Next: task 3.3 Gán MST và Đại lý theo spec.


### Khảo sát sẵn cho task 3.3 — Gán MST và Đại lý (chuẩn bị 28/11, chưa thực thi)
- Phạm vi theo spec: MstHqContainer.tsx, MSTAssignment.tsx, HQAgencyManager.tsx, mst-assignment/*, hq-agency-manager/*
- Quy mô đo thật: **47 file, 328 raw palette hits trong 16 file** — lớn hơn gấp đôi task 3.1 (142 hits/14 file).
- Điểm nóng: HQAgencyManagerControls.jsx (105), HQAgencyTable.jsx (74), MstAssignmentDataTablePanel.jsx (37),
  MstAssignmentStaffFilterPanel.jsx (26), StageTimelineGroups.jsx (17), MstAssignmentHistoryFilterPanel (13),
  HistoryDetails (12), MstAssignmentAddFormPanel (12).
- Đề xuất chia 2 slice vì quy mô: (a) HQ agency manager (105+74+1=180 hits), (b) MST assignment (148 hits còn lại).
- Quy trình y hệt 3.1: guard test RED -> codemod surgical (xóa dark: variants, thay light palette bằng tokens,
  giữ nguyên text-white trên nút màu) -> GREEN -> review diff thủ công -> build -> chụp before/after có dữ liệu thật
  (nhớ chờ dữ liệu nạp xong, tránh bẫy hàng "Không có dữ liệu") -> measure-shell 0 FAIL -> ledger + commit.
- Lưu ý phiên chụp: điều hướng URL trực tiếp sau login (đã chứng minh đáng tin cậy); tab Gán MST trong nav sidebar.

### D8 — Lịch sử phiên bản: ai lưu, thao tác gì, bao nhiêu thay đổi (xong 2026-12-02)
- Done: panel lịch sử viết lại theo design 7.6 (7 cột, lọc theo bộ đang mở, Xem thay đổi inline); mapping server giữ id/ruleId/version/actor/action; module ruleHistory.js mới; RuleChangesTable tách dùng chung; expandedHistoryId gỡ khỏi hook.
- Verify: 5 file test xanh (ruleHistory 6/6, rulesHistoryPanel 8/8, rules 31/31 +2 ca mới, rulesEditor +1 ca D8); typecheck+lint exit 0; grep done-when rỗng; probe stack thử: 13 rows lọc / 14 Tất cả, actor demo.creator hiện, mở rộng inline đúng, 0 lỗi console; ảnh .tmp/kpi-rules/d8/.
- Risk: xóa tests/rulesEditorHistoryPanel.test.jsx (props cũ) — hành vi đã cover ở file mới.
- Decision: bộ lọc là state cục bộ panel; chưa chạm thì theo bộ đang mở.
- Next: task D9 — tab Thử tính điểm tách điểm đã lưu / bản nháp.

### D8b — Một mã loại hình một nhóm + tooltip danh sách mã (xong 2026-12-02)
- Done: chọn mã đã thuộc nhóm khác thì tự chuyển + thông báo; bảng chọn ghi "Đang ở Nhóm X"; tooltip đủ danh sách mã ở nhóm, mã loại trừ, mã từng đại lý (khách vẫn xem được).
- Verify: 10 file test 70/70; typecheck + lint exit 0; test:safe; probe stack thử đúng toàn bộ (bản nháp, không lưu); ảnh .tmp/kpi-rules/d8b/.
- Risk: mã đã trùng từ file nhập không tự chuyển — vẫn chỉ cảnh báo (đúng thiết kế).
- Decision: Lan chọn phương án C sau kiểm thử G12 (10 mục hàng 2,2 -> 1,7 điểm nếu trùng).
- Next: task D9 — tab Thử tính điểm.


## D1 xong — nghiệm thu API date-effective scoring (session tiep)

- Done: D1 xanh 19/19 tren test stack (`.cutover/accept-rule-timeline-api.mjs`, ok:true, counts truoc=sau); tasks.md da tick; script tu don sach tuyet doi, chay lai duoc.
- Verify: node .cutover/accept-rule-timeline-api.mjs (can test stack 5001 + kpi-cutover-db dang chay).
- Risk: khong — khong sua code san pham, chi them script nghiem thu; DB sach nhu cu.
- Decision: dung ZB02 (0.4 san co) thay ZZT1 cua design — giu nguyen ngu nghia kich ban muc 7; so to khai tach o chu so 11 do import cat 11 so dau.
- Next: D2 — nghiem thu trinh duyet (walk flow tren man hinh, chup anh tung buoc); dung probe-c4-timeline-section.mjs lam harness mau.


## D2 xong — nghiem thu trinh duyet date-effective scoring

- Done: D2 xanh 17/17 (`.cutover/accept-rule-timeline-ui.mjs`, ok:true, counts truoc=sau); tasks.md da tick; anh chup trong .tmp/test-runs/d2-*.png da mo xem bang mat.
- Verify: node .cutover/accept-rule-timeline-ui.mjs (can test stack 4180/5001 + kpi-cutover-db).
- Risk: khong — khong sua code san pham; DB sach nhu cu. Ghi nhan nhe: danh sach to khai dung dau cham thap phan trong khi bao cao dung dau phay.
- Decision: "Dang ap dung tu dau" la hien thi DUNG khi moc ap dung nam trong tuong lai (dong ho test 03/12 < 10/12) — khong phai loi.
- Next: D3 — cong cuoi: lint + typecheck + test:safe:all + build:safe + chay lai D1 + mo bead lock date + dong cng-ot2n + viet thu tu go-live.


## D3 giua chung — 2/5 file test da xanh, 3 file con lai da phan tich xong

- Done: D2 hoan tat (commit 51250af). D3: lint+typecheck xanh; bead chot so cng-1bj5 da mo; va xanh ruleImpactDialog + rulesGeneralInfoPanel (9/9 PASS that).
- Verify: pnpm exec vitest run tests/ruleImpactDialog.test.jsx tests/rulesGeneralInfoPanel.test.jsx --maxWorkers=2 → 9/9 pass.
- Risk: khong co rui ro san pham — chi sua ky vong test cho thay doi co chu dinh C2/C3. 3 file test con do chua va.
- Decision: doc huong dan va chi tiet trong .kiro/specs/kpi-date-effective-scoring/progress.md muc 'D3 handoff giua chung' — co phan tich hanh vi hook + cach va tung file.
- Next: va 3 file hooks/rulesEditor theo handoff -> test:safe:all -> build:safe -> D1 lai -> dong cng-ot2n -> go-live order.


## A1 xong - slipPoints.js (spec kpi-adjustments-upgrade, epic cng-ojm6)

- Done: catalogue + cong thuc diem thuan trong packages/domain/src/slipPoints.js; 34/34 test xanh; typecheck 2 ben + lint sach.
- Verify: pnpm exec vitest run tests/slipPoints.test.js --maxWorkers=2 -> 34 passed (34).
- Risk: khong - file moi, chua noi vao server hay UI.
- Decision: license_zb99 khong ghi licenseCode trong catalogue, dung theo cot trong cua design 2.1.
- Next: task A2 - slipRules.ts (validation, staff/team, status, capabilities).
## A2 xong - slipRules.ts (spec kpi-adjustments-upgrade, epic cng-ojm6)

- Done: luat ghi phieu thuan trong server-v4 (validation 3.2, trang thai 3.3, quyen tren phieu 3.4, sameDeclaration/declarationFacts 4.3); 64/64 test xanh; typecheck 2 ben + lint sach.
- Verify: pnpm exec vitest run tests/server-v4/slipRules.test.js --environment node --maxWorkers=2 -> 64 passed (64).
- Risk: khong - module moi, chua noi vao service; A3 moi bat dau dung.
- Decision: fail phai la function declaration de TypeScript narrowing hoat dong; khong doi test de khop code.
- Next: task A3 - service ghi phieu qua luat (S1-S17).

## Lifeline 2026-12-08 (E2 xong + 2 bug đã sửa — chờ hỏi Lan rồi E3)
- E2 PASS 18/18 run 3 (): gán máy qua UI, strip +4 lệch, badge, panel, lọc mismatch click+reload (rows:4), settle-actual badge "Làm hộ", clear-decision, handover deep link điền sẵn đúng, MST panel 90 ngày đúng, 0 console error, khách chỉ-đọc, không cuộn ngang 1440 light/dark/high-contrast + 390px, counts DB trước=sau.
- Đã xem hết 11 ảnh chụp: machines-tab (gợi ý Gán + máy ngoài), decl-panel (khối Người truyền đúng), settle-dialog (khớp wireframe design 6.3), handover dialog điền sẵn, mst-panel (dòng 90 ngày + checkbox chia), mobile 390 xếp dọc ổn, khách không có nút ghi.
- BUG 1 đã sửa: DeclBulkBar thiếu nút "Xử lý lệch" cho tờ đã chốt (settled_actual/settled_keep) — SETTLE_STATES chỉ có mismatch/pending_machine. Fix + test hồi quy tests/declarationsSettle.test.jsx 11/11 xanh. CHƯA COMMIT.
- BUG 2 đã sửa: ThemeToggle nhãn nút thiếu nhánh high-contrast (hiện nhầm "Theo hệ thống"). Fix 1 dòng + test tests/themeToggle.rememberPageState.test.jsx 2/2 xanh + probe trình duyệt xác nhận label "Tương phản cao". CHƯA COMMIT.
- File tạm cần dọn trước commit: .cutover/probe-mismatch-filter.tmp.mjs, .cutover/probe-theme.tmp.mjs, .cutover/check-view-parity.tmp.mjs (nếu còn).
- Uncommitted: DeclBulkBar.jsx, tests/declarationsSettle.test.jsx, ThemeToggle.tsx, tests/themeToggle.rememberPageState.test.jsx, .cutover/accept-ecus-operators-ui.mjs (script E2 - giữ lại, đây là artefact nghiệm thu).
- measure-shell (.tmp/measure-shell-e2.txt): 32 PASS 0 FAIL.
- TIẾP THEO: hỏi Lan 1 câu xác nhận -> E3 ECUS thật trên DB nháp (.cutover/loadtest-ecus.mjs): sync 30 ngày, gán HABE=Đặng Thu Hà, MSHANH=Lê Thị Hồng Hạnh, MRLINH=Nguyễn Thế Linh, MSHUYEN=Nguyễn Vũ Phương Huyền, MRONE+SERVER=máy chung, bật chia cho MST 2300861878, mọi tờ MST đó về đúng Hà/Hạnh, đếm chờ quy đổi + chỉ máy chung toàn bộ dữ liệu, báo Lan, XOÁ DB nháp.
- SAU E3: lint + 2 typecheck + test:safe:all + build:safe; đóng epic cng-ubvz nếu không chặn; task.md/backlog/bd:check; commit cục bộ KHÔNG push; báo cáo tiếng Việt (điểm mạnh/yếu có dẫn chứng — kể cả T15 lệch dấu tiếng Việt SQL view vs JS, go-live migration 022, việc Lan cần quyết, nhắc chưa push).
- CẤM: push, --no-verify, stash/worktree/reset/clean, ghi ECUS, sync ECUS thật vào kpi_cutover, thêm thư viện, in mật khẩu.

## Nghiem thu doc lap E2/E3 spec ecus-operator-attribution — 2026-12-08 (nguoi nghiem thu doc lap, KHONG phai model viet code)
- Done: soat ma (parity luat JS vs view SQL 15/16 truc tiep tren stack that — T15 lech dau tieng Viet da biet trong spec, mo bead cng-ujs6); nghiem thu API chay lai 2 lan 51/51; E2 trinh duyet PASS 18/18 (3 vai, 1440 light/dark/high-contrast + 390px, xem het 11 anh); E3 ECUS THAT chi-doc tren DB nhap kpi_loadtest — sync 30 ngay (fetched 2514, imported 2076), 62 may that xuat hien, gan HABE/MSHANH/MRLINH/MSHUYEN + MRONE/SERVER may chung, chia MST 2300861878: 25 to ve dung Ha 14 (qua HABE) / Hanh 11 (qua MSHANH), 0 sai nguoi, 0 chua phan giai; dem toan bo du lieu: cho quy doi 644, chi may chung 8 (tren 2465 to trong view); DB nhap da xoa.
- Loi da sua kem test hoi quy: (1) DeclBulkBar thieu nut Xu ly lech cho to da chot settled_actual/settled_keep — SETTLE_STATES chi co mismatch/pending_machine; (2) ThemeToggle nhan nut thieu nhanh high-contrast (hien nham "Theo he thong").
- Verify: lint 0 loi; typecheck frontend + server sach; pnpm test:safe:all 636/636 file 6333 xanh 0 fail; build:safe PASS. Epic cng-ubvz da dong. Bead mo: cng-ujs6 (T15), cng-nzkl (test chap chon manifestBackfillScopePreservation).
- Risk: migration 022 CHUA ap o moi truong that — go-live can theo trinh tu trong bao cao. DB test kpi_cutover khong he bi dong bo ECUS that (dung cam); E3 chi chay tren DB nhap da xoa.
- Decision: Lan can quyet (1) ap migration 022 + go-live theo trinh tu, (2) huong thong nhat fold dau tieng Viet o cng-ujs6, (3) co bat dong bo tu dong lay thong tin may cho cac thang cu khong (chi can 1 luot "Lay lai thong tin may").
- Next: commit cuc bo (KHONG push). Bao cao Lan bang tieng Viet day du.

## LIFELINE phien tiep theo E2/E3 — 2026-12-08 (doc truoc khi lam bat cu viec gi)
- Da danh dau E2/E3 xong trong .kiro/specs/ecus-operator-attribution/tasks.md (chua commit).
- cng-nzkl DA SUA XONG, chua commit: test manifestBackfillScopePreservation.property.test.js — goc re: assertion (5) tim chuoi '"name"' trong SQL log bi false-positive khi bang ngoai pham vi trung ten voi COT cua bang trong pham vi (cot duoc dat trong ngoac kep y het bang trong INSERT). Probe thong ke: 0.01% moi scenario, ~2.2% moi lan chay 150 scenario — khop trieu chung "rat hiem khi do". Da chung minh bang test repro (pass = co che dung). Fix: trich xuat table-reference dung vi tri (INSERT INTO/FROM/CREATE TABLE/DELETE FROM) + sanity check extraction thay het bang allowlist. Verify: 0 loi / 40 lan chay lien tiep (6000 scenario). File da sua: tests/server-v4/manifestBackfillScopePreservation.property.test.js.
- cng-ujs6 DANG LAM (T15 — Lan da duyet phuong an bo dau trong SQL): view declaration_operator_view dong 149 migration 022 so 'lower(btrim(assignee)) = lower(btrim(owner))' trong khi JS fold dau T.Viet. Ke hoach: migration 023 moi (KHONG SUA 022 — da ap o DB test) tao ham vn_fold(text) IMMUTABLE: lower -> strip combining marks bang regexp_replace voi '[' || chr(768) || '-' || chr(879) || ']' -> translate 67 chu T.Viet soan san (a:17 e:11 i:5 o:17 u:11 y:5 d:1) -> collapse \s+ -> btrim; tao lai view dung vn_fold ca 2 ve. Dang ky trong server-v4/src/migration/files/index.ts. Sau do rebuild parity harness (.cutover/check-view-parity.tmp.mjs cu da xoa) — muc tieu 16/16. Can kiem tra cach ap migration vao DB test kpi_cutover (qua API startup hay script).
- Quyet dinh go-live cua Lan can ghi: hoi to thong tin may 12 thang tu 01/01/2026 (khong phai 3 thang); deploy docker may Lan sau do toi thuc hien; go-live SAU KHI xong cac chinh sua.
- Chua commit: spec tasks.md ticks + flaky fix. Tra loi Lan bang tieng Viet cuoi phien: E2/E3 da danh dau; 644 to cho quy doi la do moi gan 6/62 may trong test (Lan noi dung); flaky da sua; T15 dang lam; go-live theo y Lan.

## LIFELINE cap nhat — T15 xong, cho cong (2026-12-08, tiep)
- T15/cng-ujs6 HOAN THANH + dong bead: migration 023 vn_fold da ap vao DB test (actualVersion 23). Bang chung: vn_fold vs JS fold 49/49; view vs operatorState 389/389 dong that; fixture 15/15 trang thai (gom 3 ca dau tieng Viet match-fold). Regression test trong tests/server-v4/migrationFiles.test.ts (27/27 xanh, co 2 test moi + exclusion 'vn_fold' vao test trigger updated_at).
- Spec da cap nhat: requirements.md T15 + T16, design.md doan khac biet cu.
- cng-nzkl + cng-ujs6 da dong. DANG CHO: gate lint+typecheck chay nen (.tmp/gate-light.log). CON LAI: test:safe:all, build:safe, bd:check, cap nhat open-backlog, commit cuc bo, bao cao Lan tieng Viet.
- Quyet dinh go-live cua Lan can ghi vao bao cao/backlog: hoi to 12 thang tu 01/01/2026; deploy docker may Lan sau (do toi thuc hien); go-live sau khi xong chinh sua.
- Script scratch can don cuoi phien: .tmp/vnfold-*.tmp.mjs, .tmp/view-parity-*.tmp.mjs, .tmp/cleanup-parity.tmp.mjs, .tmp/vfcheck.tmp.mjs, cac .ps1 trong .tmp (build-server, run-mig023, vnfold-run, parity-run, fixture-run, cleanup-run, migtest-run, migtest-detail, gate-lint-types).
