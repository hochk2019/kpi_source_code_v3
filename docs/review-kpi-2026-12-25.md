# Rà soát KPI Golden Logistics ngày 25/12/2026

Đợt rà soát ban đầu ghi nhận 32 mục sau khi sửa G01–G03. Các đợt trước đã xử lý N01, N04, K01–K02 và N02–N03. Cursor đã làm tiếp 26 mục còn lại theo nhóm bên dưới. Các ví dụ và số dòng trong bảng rà soát mô tả bản cũ.

Lượt `pnpm test:safe:all --forks 3` sau nghiệm thu trực tiếp đạt 768/768 tệp, 8.462 ca đạt và 2 ca bỏ qua theo cấu hình. Bản build máy chủ và giao diện đạt qua `pnpm run build:safe`. Kiểm tra kiểu giao diện cũng đạt. Nhật ký nằm ở `.tmp/test-runs/20261226-143205-all/` và `.tmp/test-runs/20261226-142201-build/`.

### Nghiệm thu trực tiếp trên môi trường thử ngày 26/12/2026

| Luồng | Kết quả trên bản sao PostgreSQL của kho thử |
|---|---|
| Tờ khai | Đánh dấu trong chi tiết và từ danh sách, bỏ rà soát và tải lại trang đều khớp PostgreSQL. Thử bằng tờ không có mã nhánh. |
| ECUS | Nhập thủ công mặc định bỏ qua tờ đã xóa. Tích chọn khôi phục giữ dữ liệu đã rà soát và nhập lại tờ đã xóa vĩnh viễn từ nguồn. Nút Đồng bộ ngay và lịch tự động đều bỏ qua hai loại xóa. Lịch tự động cũng nhập bù tờ thiếu ở ngoài kỳ đồng bộ chính. |
| Báo cáo KPI | 14/14 kiểm tra API đạt, gồm tổng ngày và tháng, xu hướng và tệp xuất. Nút Tải lại trên trình duyệt gọi dữ liệu báo cáo của kỳ hiện tại và không tải lại toàn bộ danh sách tờ khai. |
| Tổ đội, MST và phiếu hủy | 29/29 ca Tổ đội, 36/36 ca MST và 10/10 ca phiếu hủy đạt qua API và đối chiếu dữ liệu lưu. |
| Sao lưu và lịch gửi | Tạo bản sao, xem trước, khôi phục và hoàn tác khớp dữ liệu. Cập nhật cơ sở dữ liệu cho nhật ký gửi chạy được. Lịch mặc định tắt. Gửi thử qua máy chủ SMTP cục bộ và lưu nhật ký thành công. |

ECUS dùng dữ liệu giả cố định. Thư được nhận trong máy thử. Kết nối ECUS và SMTP nội bộ thực tế vẫn cần kiểm tra trước khi triển khai. Hai bản sao nghiệm thu đã được xóa sau khi thử. Một lượt chạy cũ của bài Tổ đội đưa lệnh dọn mẫu về kho thử gốc. Đối chiếu bản sao trước đó xác nhận cả 10 bảng liên quan đều không có bản ghi khớp điều kiện dọn. Kho thử gốc vẫn có 36.970 tờ khai.

### Kết quả đợt Cursor ngày 26/12/2026

| Mã | Thay đổi đã kiểm tra |
|---|---|
| K03–K06 | Lưu cả lô điểm trong một giao dịch và đối chiếu phiên bản từng ô. Kích hoạt quy tắc phải khớp phiên bản đã xem trước. Tổng hợp cả tháng chỉ có phiếu duyệt. Phiếu tra tổ theo tháng đang nhập. |
| N05–N07 | Báo số tờ khai xóa thực tế và giữ lựa chọn chưa xử lý. Xuất theo tổng của bộ lọc hiện tại. Giữ số dòng thật và tên cột Excel khi có hàng trống, tiêu đề lệch dòng hoặc trùng tên cột. |
| M01–M06 | Nhập MST theo ngày kết thúc, giữ tên đã sửa và hợp nhất liên kết đại lý. Chặn đổi tên tổ khi lịch sử chưa xác định được đúng tổ. Kiểm tra danh sách thực tế trước khi áp dụng lại và ghi nhật ký đúng các tờ đã đổi. Màn phân công đọc tên nhân viên hiện hành. |
| A01–A05 | Chỉ chấp nhận một yêu cầu xác nhận hoặc hủy cùng việc. Ghi nhận phản hồi sau khi máy chủ xác nhận, bỏ kết quả hội thoại đã cũ, kiểm tra ngân sách trước khi gọi AI, lấy đúng kỳ màn hình. |
| V01–V06 | Chống ghi đè bản sao, lưu dấu hoàn tác cùng giao dịch, xác nhận kho thử trước khi chạy. Thêm lịch gửi email và nhật ký, giữ lịch mặc định tắt. Giới hạn vùng lưu trong Docker và công bố giới hạn nhập bản sao. |
| G04–G05 | Dùng cùng kiểm tra ngày cho gõ, dán và lịch. Hộp đổi mật khẩu giữ tiêu điểm và trả về nút mở. |

Cursor dùng Grok 4.7 High cho phần lưu điểm, phân công, Trợ lý, sao lưu và gửi báo cáo. Composer 2.5 xử lý các ca Tờ khai và Quản trị. Codex sửa các chỗ còn thiếu ở giao dịch điểm, trình đọc Excel và kiểm tra kho thử. Cổng truy cập kho thử đã được xác nhận là 25433, cổng bên trong PostgreSQL là 5432. Mã kiểm tra này nằm trong `scripts/` để chạy được ở bản sao mới của dự án.

Lịch gửi đã thử với bộ gửi thư giả. Chưa có kết quả gửi SMTP thật, diễn tập khôi phục bằng dữ liệu vận hành, tạo lại container hay nghiệm thu bằng trình duyệt thật. Chưa triển khai hoặc cập nhật dữ liệu đang sử dụng. Với M04, bản sửa chặn đổi tên khi có hai tổ cùng tên trong lịch sử cho tới khi xác định được đúng tổ.

### Cập nhật phiếu điểm, quy tắc và nhập tờ khai

- **K01–K02.** Phiếu hủy tính một lần cho mỗi tờ khai cùng 11 số đầu. Xem trước Excel báo giá trị lặp và dòng trong tệp. Đổi lý do hủy áp dụng số điểm của loại mới ngay lần lưu đầu. Phiếu đã lưu và kỳ đã khóa không được tự tính lại.
- **K04.** Xem trước dùng bộ quy tắc đã lưu được chọn. Phiên bản cũ và mã bộ không tồn tại hiện có thông báo phù hợp. Khi xác nhận, máy chủ đối chiếu phiên bản trước khi thay bộ mặc định hoặc ghi lịch.
- **N02–N03.** Nhập lại lưu chính xác đại lý khi trước đó còn trống. Excel giữ tổ người dùng đã nhập. Khi chỉ có nhân viên, máy chủ tra tổ theo ngày tờ khai, kể cả khi tắt gán nhân viên theo MST. Cột nhân viên trống vẫn tuân theo tùy chọn này.
- **N05–N07.** Thông báo xóa lấy số thực và giữ lựa chọn ở tờ chưa xử lý. Xuất Excel đọc tổng của bộ lọc hiện tại, kiểm tổng và khóa trùng. Luồng đọc Excel giữ số dòng gốc qua hàng trống. Đã chạy độc lập 86 ca kiểm thử trọng tâm.

### Cập nhật trang Tờ khai ngày 25/12/2026

| Thao tác | Kết quả cần thấy trên bản sửa |
|---|---|
| Để lịch chạy hoặc bấm **Đồng bộ ngay** | Cả lượt chính và nhập bù đều bỏ qua tờ còn trong thùng rác và tờ có nhật ký xóa vĩnh viễn. Lỗi nhập bù làm lượt đồng bộ báo lỗi và tờ còn thiếu vẫn được thử lại. |
| Nhập thủ công từ ECUS | Bước xác nhận để trống ô khôi phục. Nếu bỏ qua hết, nút nhập bị khóa. Nếu tích chọn, hệ thống khôi phục tờ xóa mềm và nhập lại tờ xóa vĩnh viễn từ dữ liệu ECUS. Lựa chọn áp dụng cho cả lô. Dữ liệu gốc đã xóa vĩnh viễn không thể khôi phục. |
| Chọn khôi phục tờ đã rà soát | Giữ dữ liệu người dùng đã kiểm tra, nhân viên, tổ, đại lý và giấy phép. Áp dụng quy tắc cũ để bổ sung các trường nguồn còn trống. Nếu danh sách cần khôi phục thay đổi sau khi xem trước, phải kiểm tra lại. |
| Đánh dấu hoặc bỏ rà soát | Thử trong chi tiết và trên danh sách, tải lại để kiểm tra. Chỉ tài khoản có quyền rà soát được dùng. Chuyển trang giữ lựa chọn, đổi kỳ hoặc bộ lọc bỏ lựa chọn. Nếu không có tờ nào thay đổi, giao diện thông báo rõ. |

**Giới hạn nhận diện** Hệ thống dùng số tờ và nhánh, đối chiếu thêm khi một phía thiếu nhánh. Nếu nguồn thiếu nhánh và nhiều nhánh đã xóa cùng khớp, hệ thống không tự chọn nhánh để khôi phục. Khi chủ động nhập lại, tờ được tạo theo nhánh của nguồn. Nếu cả bản ghi lẫn nhật ký xóa đều mất, ECUS có thể gửi lại như tờ mới. Excel giữ mặc định cũ.

**Kiểm tra lưu dữ liệu** Trong kho thử có 36.969/36.970 tờ không có mã nhánh. Trước đây máy chủ loại khóa này khi rà soát. Đã thử ghi và đọc lại bằng mã máy chủ trên bảng PostgreSQL tạm, gồm hai nhánh cùng số, xóa mềm, nhật ký xóa vĩnh viễn, giữ dữ liệu đã rà soát và nhập lại. Đã hoàn tác giao dịch, bảng chính giữ 36.970 dòng. Không kết nối ECUS thật.

**Kiểm thử sau sửa** Đợt `20261225-170929-all` đạt 4.881 ca giao diện và 303 ca khác. Bốn ca máy chủ về mã hải quan dùng mẫu thiếu loại lệnh thêm mới. Sau khi sửa mẫu, chạy lại toàn bộ máy chủ tại `20261225-171531-server` đạt 3.137 ca, bỏ qua 2 ca cần kho riêng. Tổng hợp 753 tệp, 8.321 ca đạt. Nhật ký nằm trong `.tmp/test-runs/`.

### Các rủi ro của bản được rà soát ban đầu

| Việc cần quyết định trước | Dấu hiệu cần kiểm tra | Tạm thời nên làm |
|---|---|---|
| Duyệt điểm | Một tờ 0,8 điểm có thể khiến phiếu −2,3 thành −4,6. Đổi lý do hủy cũng có thể thiếu điểm trừ. | Đối chiếu danh sách tờ trong phiếu và số sau duyệt. Không dùng thao tác lưu lần hai làm cách sửa. |
| Nhập và phân công | Tờ đã xóa có thể xuất hiện lại. Ngày hết hạn bị bỏ, thêm đại lý có thể mất liên kết cũ. | Tách dòng trùng trước nhập. Kiểm tra lại mục đã xóa, ngày cuối và danh sách đại lý sau lưu. |
| Chốt kỳ | Xem trước quy tắc có thể giữ điểm cũ dù xác nhận dùng bộ mới. | Lấy vài tờ mẫu ở hai phía mốc hiệu lực và tính tay trước khi đổi mặc định. |
| Tin vào lịch chạy | Lỗi nhập bù vẫn có thể báo thành công. Lưu lịch gửi chưa đồng nghĩa thư đã tới. | Đối chiếu danh sách thiếu, kiểm tra nơi nhận báo cáo và giữ cách gửi hiện tại cho tới khi gửi thử thành công. |

**Khuyến nghị cho Lan** Ưu tiên đối chiếu điểm trước khi khóa kỳ, ngăn thay đổi dữ liệu ngoài ý muốn khi nhập và gán, sau đó xử lý các thông báo thành công sai. Chưa có bằng chứng các lỗi đã xảy ra trên dữ liệu thật. Không tự tính lại điểm đã duyệt.

**Cách dùng** Mở từng mục theo mã ở bảng dưới. Dùng ví dụ trong cột giữa làm ca thử trên bản cách ly. Cột cuối là điều kiện để nghiệm thu. Đường dẫn ngắn trong bảng lấy theo tên tệp duy nhất trong [bảng kiểm kê](review-kpi-2026-12-25.csv). Vị trí dòng theo bản gốc `cc61254` trên nhánh `feat/system-redesign-2026`. Hai thay đổi Docker đã được đưa vào vùng chờ commit từ trước.

- **P1** Có thể làm sai điểm, mất hoặc ghi sai dữ liệu, hay khiến người vận hành tưởng việc quan trọng đã thành công. Ưu tiên trước kỳ chốt tiếp theo.
- **P2** Lỗi hiển thị, đối chiếu, phục hồi sau lỗi hoặc tình huống ít gặp. Xử lý sau khi đã chặn rủi ro P1.
- **Thử hàm** Đã gọi hàm thật với đầu vào giả. Máy chủ, kho lưu hoặc nguồn ngoài có thể được giả lập. **Đọc mã** Đã lần theo nhánh xử lý liên quan, cần xác nhận trên môi trường cách ly. **SQL** Đếm trực tiếp trên PostgreSQL thử, chỉ đọc. **Test** Đã chạy kiểm thử tự động.

## 1. Điểm và báo cáo

| Mã, mức và bằng chứng | Tình huống, hậu quả và nơi kiểm tra | Cách sửa và tiêu chí nghiệm thu |
|---|---|---|
| K01 P1 · Thử hàm · cng-a3vu | Phiếu huỷ do lỗi nhân viên, mức −1,5 và tờ 0,8. Một lần nhập được −2,3. Lặp cùng số trong ô Excel cho số lượng 1 nhưng −3,1. Nhập cùng tờ ở dạng 11 và 12 số cho −4,6. `slipImport.ts:146–147,218–223`, `slipDeclarationPoints.ts:41–45`, `slipRules.ts:141–156,187–192,301–307`. | Chuẩn hóa theo cùng khóa 11 chữ số trước cả đếm lẫn tính điểm. Báo số dòng và các số trùng để sửa. Khi đã loại trùng chỉ còn 1 tờ và −2,3. |
| K02 P1 · Thử hàm · cng-a3vu | Sửa lý do huỷ từ lỗi khách hàng sang lỗi nhân viên. +1,5 thành −1,5 lần đầu, gửi lại cùng nội dung mới ra −2,3. Máy chủ dùng loại cũ để tính điểm tờ, loại mới để lưu. `SlipFormPanel.jsx:266–271`, `kpiAdjustmentsService.ts:515–525,740–763`, `slipRules.ts:90–93`. | Giải quyết loại phiếu một lần trước mọi phép tính. Kiểm tra cả hai chiều đổi, lần đầu phải ra đúng điểm và lưu lại không đổi. |
| K03 P1 · Thử hàm + đọc mã · cng-val2 | Hai người cùng mở ô 5 điểm. B sửa 10, A lưu 0 từ bảng cũ vẫn được ghi thành bản thứ 3. Vòng lưu từng ô còn có thể lưu dở nếu lỗi giữa chừng. `GradeTeamDialog.jsx:181–184`, `kpiAdjustmentsService.ts:162–165,211–243`, `postgresKpiAdjustmentsStore.ts:219–236`. | Gửi phiên bản từng ô lúc mở. Lưu cả đợt trong một giao dịch. Nếu ô đã đổi, không ghi đợt đó, chỉ đúng ô có xung đột, cho so sánh và giữ bản nhập của A. |
| K04 P1 · Thử hàm · cng-cuex | Đặt bộ B làm mặc định từ 01/12. Tờ A11 ngày 15/12 được 1 theo A, 5 theo B. Xem trước báo 1 → 1 vì cả hai vế dùng A, thao tác xác nhận lại kích hoạt B. `ruleTimelineImpactService.ts:141–145`, `kpiRulesService.ts:203–208`, `useRulesEditorWorkflow.js:226–230,521`. | Lấy đúng phiên bản B đã lưu theo mã được chọn. Dự báo 1 → 5. Nếu B thay đổi sau xem trước thì yêu cầu xem lại. Kiểm thử bằng dịch vụ thật vì `tests/helpers/ruleEditorApiTestDouble.js:26` cũng giả lập sai. |
| K05 P2 · Thử hàm · cng-8zlw | Tháng chỉ có phiếu duyệt +5. Hàm báo cáo chi tiết trả 5, hàm tổng hợp tháng mặc định trả 0 và danh sách rỗng. Phạm vi xác nhận là đường lấy tổng hợp tháng, chưa kết luận màn Tổng quan sai. `reportingAggregateBuilder.ts:61–62,125–126`, `reportingRoutes.ts:42`. | Lấy hợp các tháng có tờ và tháng có phiếu hợp lệ. Thử có và không truyền khoảng ngày, so với chi tiết sau khi duyệt và thu hồi. |
| K06 P2 · Đọc mã · cng-8zlw | Nhân viên chuyển tổ. Khi đổi tháng ngay trong phiếu, tổ hiển thị vẫn lấy theo tháng của trang, máy chủ tra theo tháng của phiếu. `PointSlipsPage.jsx:266–269`, `SlipFormPanel.jsx:232,310–311,440,453`, `slipViews.ts:130,179`, `slipRules.ts:109,133`. | Tra tổ theo tháng đang nhập. Chuyển qua lại hai tháng và mở lại sau lưu phải thấy cùng kết quả. |

## 2. Tờ khai, Excel và ECUS

| Mã, mức và bằng chứng | Tình huống, hậu quả và nơi kiểm tra | Cách sửa và tiêu chí nghiệm thu |
|---|---|---|
| N01 P1 · Thử hàm · cng-55ng | Tờ đã xóa, tệp có hai dòng cùng số và hậu tố nhưng khác tên công ty. Bỏ chọn khôi phục vẫn sinh một lệnh cập nhật đặt ngày xóa thành rỗng. Thống kê lại báo bỏ qua 1, khôi phục 0. `declarationsImportPlan.ts:352–360,385–394,453–461`, `postgresDeclarationsStore.ts:121–140,265`. | Lọc theo khóa đã xóa trước khi tạo mọi lệnh thêm hoặc sửa. Khi tắt khôi phục, không có lệnh ghi khóa đó. Thử cả hai thứ tự dòng và khi bật khôi phục. |
| N02 P1 · Thử hàm · cng-55ng | Tờ có sẵn, đại lý trống. Nhập ABC báo cập nhật 1 nhưng tham số ghi `agency_text` vẫn rỗng vì các tên trường không đồng bộ. `declarationsImportService.ts:727–728,907–913`, `postgresDeclarationsStore.ts:279`. | Dùng giá trị chuẩn duy nhất khi tạo dữ liệu ghi. Mở lại phải có ABC. Nhập lần hai không phát sinh thay đổi giả. |
| N03 P1 · Đọc mã · cng-55ng | Nhập Excel tờ trước ngày chuyển tổ, tệp có nhân viên nhưng trống tổ. Bước đọc có thể điền tổ hiện tại và chặn bước tra lịch sử. `excelImportParsing.ts:119–132`, `src/lib/importer.js:451–459`, `declarationsImportPlan.ts:313–322`. | Phân biệt giá trị do người dùng nhập với giá trị tự điền. Thử trước, đúng và sau ngày chuyển. Kiểm tra riêng tổ lưu trên tờ và kết quả báo cáo. |
| N04 P1 · Thử hàm · cng-5mny | Ngày 26/10 đồng bộ chính thành công, nhập bù tờ 08/10 báo lỗi hai lần. Cả hai lần lịch vẫn báo thành công, lần ba không gọi bù nữa và hiện thiếu 0. `ecusAutoSyncService.ts:216–222,233–274`, `declarationsImportJobService.ts:153–155,331–338`. | Phân biệt mất kết nối, tác vụ lỗi và truy vấn thành công nhưng không tìm thấy tờ. Giữ tờ lỗi để thử lại. Lần ba vẫn thấy 1 tờ chờ, có lý do và giờ thử lại. |
| N05 P1 · Đọc mã · cng-217c | Chọn hai tờ, một đã khóa rà soát. Máy chủ trả đã xử lý 1, khóa 1, giao diện dùng số đã chọn và có thể báo xóa 2. `declarationsLifecycleService.ts:33–42,79–94`, `DeclBulkBar.jsx:102–105`, `DeclDetailPanel.jsx:229–234`. | Đọc số thực hiện từ phản hồi ở cả thao tác đơn và hàng loạt. Hiện “Đã xóa 1 tờ. Còn 1 tờ đã khóa.” Giữ lại các tờ chưa xử lý. |
| N06 P2 · Đọc mã · cng-217c | Đổi lọc từ 10 lên 501 tờ rồi xuất khi đang tải. Nếu lấy tổng cũ với bộ lọc mới có thể dừng ngay ở lô 200 tờ. `useDeclarationsPage.js:59–72`, `DeclarationsListTab.jsx:68–87`, `DeclToolbar.jsx:276`, `exportDeclarations.js:105–121`. | Gắn tổng với đúng bộ lọc. Khóa xuất khi tải hoặc lỗi. Đối chiếu đủ 501 tờ và không trùng trước khi báo thành công. |
| N07 P2 · Thử hàm + đọc mã · cng-217c | Excel có dữ liệu dòng 2, trống 3, lỗi 4. Thư viện giữ số hàng 2 và 4, giao diện có thể chỉ dòng 3 do tính theo thứ tự sau lọc. `dataImporterWorkbookParser.js:21`, `excelImportParsing.ts:139`. | Giữ số hàng gốc qua bước đọc nền. Lỗi phải chỉ đúng trang tính và dòng 4, kể cả khi có nhiều hàng trống. |

## 3. Phân công, tổ đội và đại lý

| Mã, mức và bằng chứng | Tình huống, hậu quả và nơi kiểm tra | Cách sửa và tiêu chí nghiệm thu |
|---|---|---|
| M01 P1 · Thử hàm · cng-ypmk | Mẫu Excel có “Đến hết ngày”. Nhập MST mới từ 01 đến 31/01/2026, dữ liệu gửi đi để trống ngày kết thúc. Tờ tháng 2 vẫn có thể bị gán. `importTemplate.js:40–43`, `ImportListDialog.jsx:145–158,174–189`, `mst-periods/model/periodChanges.js:33–42`. | Tôn trọng ngày cuối đã nhập và kiểm tra chồng kỳ. Hết ngày 31/01 còn hiệu lực, 01/02 hết hiệu lực. Trong lúc chờ, chặn nhập dòng có ngày cuối nếu chưa lưu được. |
| M02 P2 · Thử hàm · cng-ypmk | Chọn “Từ đầu” cho MST chờ, sửa tên doanh nghiệp rồi gán An. Kết quả dựng lệnh giữ người mới nhưng vẫn là tên cũ. `mst-periods/dialogs/AssignDialog.jsx:234–237,424–431`, `periodChanges.js:56–60,81–83,89–91`. | Lưu cả tên được sửa hoặc khóa trường nếu tên thuộc danh mục riêng. Mở lại thấy tên đúng, không đổi tên khi chỉ sửa nhân viên. |
| M03 P1 · Thử hàm + đọc mã · cng-6wt5 | MST thuộc A. Từ B thêm cùng MST, để tên trống. Giao diện hứa giữ A nhưng chỉ tìm trong B, gửi [B] và tên rỗng, kho lưu thay toàn bộ. `hqAgencyCatalogCopy.js:158`, `AgencyCompanyDialogs.jsx:34–41`, `hqAgencyCatalogApi.js:28–33`, `postgresHqAgenciesStore.ts:62–69,106–118`. | Tách “Thêm” khỏi “Thay danh sách”. Máy chủ hợp nhất theo MST trong một giao dịch. Kết quả A+B, tên cũ còn nguyên kể cả khi bấm lại hoặc hai người cùng thêm. |
| M04 P1 · Đọc mã + SQL · cng-u494 | Tổ X cũ đã ngừng, tạo X mới rồi đổi tên thành Y. Kiểm tra trùng chỉ xét tổ hoạt động nhưng cập nhật lịch sử theo tên X có thể đổi cả tờ và phiếu của X cũ. `teamRosterPlan.ts:131–134,175–178,216–222`, `postgresTeamCommandsStore.ts:108–109,405–410`. Có một cặp trùng tên trong dữ liệu thử. | Rà theo mã tổ và ngày hiệu lực. Tạm chặn đổi khi không xác định được chủ sở hữu bản ghi cũ. Chỉ lịch sử đúng tổ được đổi. |
| M05 P1 · Đọc mã · cng-u494 | Xem trước 1 tờ chuyển cho Lan. Người khác sửa phân công sang An, vẫn có 1 tờ nên kiểm tra số lượng không phát hiện thay đổi. Nhật ký còn có thể ghi cả tờ vừa bị khóa. `postgresMstReapplyStore.ts:114–137`, `postgresTeamCommandsStore.ts:332–338,415–433`. | So danh sách mã tờ và giá trị trước/sau, yêu cầu xem lại khi khác. Chỉ ghi nhật ký các dòng cơ sở dữ liệu xác nhận đã sửa. Thử hai phiên, số lượng bằng nhau nhưng đích khác. |
| M06 P2 · Đọc mã · cng-u494 | Đổi tên nhân viên. MST tra theo mã người, Đại lý đọc tên lưu trước đây. Cùng doanh nghiệp có thể hiện hai tên. `postgresMstPeriodsReader.ts:22–23`, `postgresAgencyCatalogStore.ts:61–65`, `AgencyOverviewPanel.jsx:366–367`, `postgresTeamCommandsStore.ts:412–414`. | Cùng dùng tên hiện hành cho màn phân công hiện tại. Lịch sử ghi nhận tên tại thời điểm nghiệp vụ. Thử cả đổi tên lẫn nghỉ việc. |

## 4. Quản trị, trợ lý và vận hành

| Mã, mức và bằng chứng | Tình huống, hậu quả và nơi kiểm tra | Cách sửa và tiêu chí nghiệm thu |
|---|---|---|
| V01 P1 · Thử hàm + đọc mã · cng-6bvy | Tải lên hai bản sao lưu khác nhau trong cùng giây. Mã tệp chỉ đến giây và cùng loại upload. Lệnh ghi không chặn tệp đã tồn tại. Bản sau có thể đè bản trước. `backupFormat.ts:64–67`, `restoreRunner.ts:491–494`, `backupStore.ts:268–274`. | Tạo tệp độc quyền và trả lỗi trùng rõ ràng hoặc sinh mã duy nhất tương thích cả tải xuống, khôi phục và dọn dẹp. Thử hai yêu cầu đồng thời, không được mất bản đầu. |
| V02 P1 · Đọc mã · cng-6bvy | Sau khi giao dịch khôi phục đã ghi xong, hệ thống mới lưu thông tin Hoàn tác. Nếu hỏng ở bước này, thao tác đã đổi dữ liệu nhưng có thể báo lỗi và trỏ về lần hoàn tác cũ. `restoreRunner.ts:212–239,288–294,390–415`. | Lưu dấu hoàn tác cùng giao dịch thay dữ liệu. Thử gây lỗi lúc ghi dấu trên bản sao độc lập. Dữ liệu và nút Hoàn tác phải cùng thuộc một lần khôi phục. Không thử trên môi trường dùng chung. |
| V03 P2 · SQL · cng-6alo | Hướng dẫn môi trường thử trong AGENTS mục 8 ghi 5433. Docker đang công bố 25433, trùng ghi chú mới hơn ở `task.md`. Hai cổng giao diện 4180 và dịch vụ 5001 không trả lời lúc kiểm kê. | Bổ sung bước kiểm tra trước khi bật môi trường, hiển thị đúng tên kho dữ liệu và cổng. Chỉ tiếp tục khi nhận diện đúng kho thử, không tự chuyển sang kho khác. |
| V04 P1 về kỳ vọng · Đọc mã · cng-7ft6.8 | Lịch gửi mời thêm mới để tự động gửi KPI. Có lưu cấu hình và dự kiến lần chạy, chưa thấy tiến trình gửi báo cáo. Thành phần gửi thư cảnh báo có sẵn. `ScheduleTable.jsx:45`, `AdminScheduleView.jsx:7–31`, `reportingRoutes.ts:67–69`, `.kiro/specs/report-email-delivery/progress.md`. | Ghi rõ trạng thái “Mới lưu lịch, chưa tự gửi”. Theo lựa chọn email nội bộ đã chốt, thêm gửi thử, kiểm tra tệp đính kèm, nhật ký từng lần và chống gửi lặp. Chưa gửi thư trong đợt rà soát. |
| A01 P1 · Thử hàm + đọc mã · cng-xufx | Mở cùng thẻ gán MST ở hai cửa sổ. Hai yêu cầu xác nhận hoặc hủy có thể cùng thấy “chờ”, thực hiện rồi ghi đè trạng thái. Chưa chứng minh có hai bản ghi MST. `aiService.ts:297–328`, `postgresAiStore.ts:140–147`. | Chỉ một yêu cầu được chuyển từ chờ sang đang xử lý. Khi gửi lại trả kết quả đã có. Thử xác nhận–xác nhận và xác nhận–hủy, đối chiếu gán và nhật ký. |
| A02 P2 · Thử hàm + đọc mã · cng-xufx | Chọn Hữu ích khi mất mạng, giao diện vẫn ghi “Đã ghi nhận”. Nếu gửi lại cùng phiếu đánh giá thành công nhiều lần, bộ đếm có thể cộng lặp. `AssistantWidget.jsx:205–208,332`, `aiService.ts:286–293`, `postgresAiStore.ts:102–103,133–135`. | Chờ máy chủ xác nhận, có nút thử lại khi lỗi. Một tin nhắn chỉ đóng góp một đánh giá hiện hành, đổi đánh giá phải bù lại đúng. |
| A03 P2 · Đọc mã · cng-xufx | Bấm “Cuộc mới” khi câu hỏi cũ chưa được trả lời hoặc khi đang tải lại hội thoại. Phản hồi muộn có thể đặt lại mã cuộc cũ và chèn tin cũ vào cuộc mới. `AssistantWidget.jsx:127–150,186–202,243–246,276`. | Gắn yêu cầu với đúng tài khoản và phiên hội thoại. Bỏ phản hồi cũ sau khi mở cuộc mới, đổi tài khoản hoặc tải lại. Thử mạng chậm, đóng mở và chuyển trang. |
| G04 P2 · Đọc mã · cng-6alo | Lịch khóa ngày vượt giới hạn nhưng gõ tay ngày hợp lệ ngoài giới hạn vẫn phát giá trị. Ngày sai định dạng bị trả về giá trị cũ khi rời ô mà thiếu giải thích. `date-input.tsx:138–162,193–221`, `EcusSourcePanel.tsx:154`, `EditPeriodDateDialog.jsx:120`. Chưa kết luận máy chủ nhận ngày sai. | Thống nhất kiểm tra khi gõ, dán và chọn lịch. Báo lý do tại ô, giữ nội dung để sửa và chặn gửi khi sai. Thử ngày biên, ngày nhuận, đầu kỳ sau cuối kỳ. |
| G05 P2 · Đọc mã · cng-6alo | Hộp đổi mật khẩu dùng lớp phủ và khai báo hộp thoại nhưng thiếu xử lý giữ tiêu điểm trong hộp ở chính thành phần. `ChangePasswordDialog.tsx:70–89`. | Kiểm tra bằng Tab và Shift+Tab, mở vào đúng ô và trở lại đúng nút khi đóng. Giữ quy định không cho thoát bằng Escape khi bắt buộc đổi mật khẩu. |
| A04 P1 · Thử hàm · cng-a5st | Đặt ngân sách tháng 100, kho giả báo đã dùng 100. Tạo lại bản tin rồi chạy lịch với kho chưa có bản tin. Cổng AI giả được gọi 2 lần, số lần hỏi ngân sách là 0. Hỏi đáp có kiểm tra riêng. `aiService.ts:207–209,332–371,375–410`, yêu cầu T5. | Kiểm tra ngân sách dùng chung trước mỗi lần gọi có chi phí, kể cả tạo lại và bản tin tự động. Hết ngân sách thì chỉ dùng tóm tắt nội bộ. Thử chạm mức giữa lúc chạy nhiều tài khoản. |
| A05 P1 · Thử hàm + đọc mã · cng-a5st | Đang xem phiếu tháng 01/2026 trên đường dẫn `?tab=adjustments&month=2026-01`. Hàm gửi ngữ cảnh chỉ trả tên trang, dịch vụ tự dùng tháng hiện tại. Khi xem tất cả kỳ cũng mất thông tin phạm vi. `point-slips/model/urlState.js:35,51`, `assistantModel.js:24–32`, `aiService.ts:227–229`. | Gửi kỳ thực tế của màn hình, hiện ngày nguồn cạnh câu trả lời. Hỏi “Kỳ này có bao nhiêu phiếu?” phải đối chiếu được với tháng 01. Nếu không hỗ trợ tất cả kỳ thì yêu cầu chọn kỳ cụ thể. |
| V05 P1 · Đọc mã · cng-w4tc | Docker lưu bền vững ở `/app/backups`, hộp đổi thư mục lại gợi ý đường dẫn Windows. Thiết lập mới được ưu tiên nếu ghi được. Chọn thư mục tạm có thể mất bản sao khi tạo lại máy chủ ứng dụng. `docker-compose.yml:61–64`, `backupCopy.js:82–88`, `backupRoutes.ts:140–157`, `backupStore.ts:93–125`. | Khi chạy Docker chỉ cho chọn vùng đã gắn với ổ lưu trữ. Diễn tập tạo lại máy chủ thử, phải còn danh sách và khôi phục được từ một bản đã kiểm tra. |
| V06 P2 · Đọc mã · cng-w4tc | Bản sao lưu tạo được có thể lớn hơn 64 MiB. Cổng web cho 200 MiB nhưng máy chủ nhận tối đa 64 MiB, giao diện gửi thẳng tệp. Ảnh hưởng đường tải bản ngoài lên, không suy rộng sang bản còn tại máy chủ. `backupFormat.ts:119–132`, `backupRoutes.ts:255–260`, `deploy/nginx/kpi.conf:14`, `AdminBackupView.jsx:103–119`. | Công bố giới hạn trước khi chọn tệp, cảnh báo khi bản tạo ra vượt giới hạn, bổ sung kênh nhập bản lớn có kiểm tra dung lượng và tính toàn vẹn. Thử 63, 64, 65 MiB. |

**Bằng chứng bổ sung** Đã gọi hàm thật cho V01 với hai thời điểm cách nhau 700 mili giây trong cùng giây. Kho tệp giả chỉ còn một khóa. Ở A01, hai xác nhận song song đã gọi hàm gán giả 2 lần. Ở A02, hai lượt “Hữu ích” cho một tin đã tăng bộ đếm giả 2 lần. Đây là kiểm tra hành vi của dịch vụ, không có thao tác khôi phục, ghi dữ liệu hay gọi AI thật.

## 5. Các thay đổi giao diện trong đợt rà soát

| Mã · Test | Trước khi sửa | Cách thử lại |
|---|---|---|
| G01 · cng-osy1 | Nhãn “Từ”, “Đến” chứa cả ô nhập và nút lịch. Kiểm thử mô phỏng lịch hiển thị ngay trong nhãn nên không tìm thấy “Từ”. Chưa có bằng chứng thao tác đổi kỳ thực tế bị hỏng. | Báo cáo KPI → Tháng này → Tất cả. Hai nhãn gắn riêng với ô đúng, ngày hiện rồi xóa theo kỳ. Mở tiếp chi tiết nhân viên và bật tắt cột Số giấy phép. |
| G02 · cng-osy1 | Trang Tài khoản, chi tiết và hộp tạo cố định mẫu số 17 dù danh mục chuẩn đã có 19 quyền. | Tài khoản → người có đầy đủ quyền xem 19/19. Số quyền có sẵn lấy từ danh mục chung. Không cấp thêm quyền cho ai. |
| G03 · cng-osy1 | Đổi lọc Nhật ký có thể để lại dòng và nút “Tải thêm” của lượt trước. Hai bảng Tài khoản và Nhật ký chủ yếu dựa vào bấm dòng. | Đổi khu vực khi có “Tải thêm”, kể cả trường hợp mất kết nối. Dữ liệu cũ phải biến mất. Dùng Tab đến tên đăng nhập hoặc nội dung sự kiện rồi Enter để mở. Vẫn bấm được phần khác trên dòng. |

## 6. Dữ liệu thử và giới hạn kết luận

Chỉ đọc `kpi_cutover` trên `kpi-cutover-db`, cổng 25433, kiểm tra `transaction_read_only=on`. Đếm lại sau rà soát vẫn có 36.970 tờ, 480 phân công, 291 phiếu kể cả đã xóa. Không truy cập dữ liệu vận hành thật.

| Đối chiếu | Số liệu và cách hiểu |
|---|---|
| Cấu trúc | 33 lần nâng cấp, 45 bảng cơ sở, 45 khóa chính, 16 khóa ngoại, 122 chỉ mục. Truy vấn kiểm tra không thấy chỉ mục vô hiệu hoặc ràng buộc chưa xác nhận. Điều này không chứng minh mọi quy tắc nghiệp vụ đều được bảo vệ. |
| Tờ khai | Không trùng cặp số tờ và mã chi nhánh trong các tờ chưa xóa. 13.736 tờ trống nhân viên, 13.741 trống tổ, trong đó 5 đã có nhân viên. Cần phân loại chưa phân công, thiếu lịch sử và ngoại lệ được phép. Không tự điền bằng tổ hiện tại. |
| Mẫu thử còn thiếu | Cả 36.970 tờ chưa rà soát, không có tờ đang xóa mềm, tất cả trống trường đại lý trên tờ. Chỉ 1 liên kết doanh nghiệp trong danh mục, không có trường hợp nhiều đại lý. Vì vậy cần dựng riêng mẫu cho N01, N02, N05 và M03. |
| Phân công | Không thấy hai khoảng hiệu lực chồng nhau cùng MST hay cùng mã nhân viên. 7 phân công có ngày kết thúc hữu hạn. Có hai tổ cùng tên sau chuẩn hóa, một đang hoạt động. Không có tờ hoặc phiếu trùng tên hai tổ theo điều kiện cập nhật M04. |
| Điểm | Chỉ 13 trong 291 phiếu chưa xóa, 9 đã duyệt. Không thấy lặp 11 số đầu trong một phiếu còn hiệu lực đối với số thuần 11–12 chữ số. Hai mốc quy tắc hiện hành cùng mã bộ, không trùng ngày. Bộ mẫu này chưa đủ để loại trừ K01–K04. |
| Theo dõi | 115 lượt nhập gồm 112 hoàn thành và 3 lỗi. 17 trong 2.013 sự kiện tờ khai không nối được tờ hiện tại. Bản nâng cấp 012 chủ đích giữ nhật ký khi tờ bị xóa. Cần đối chiếu sự kiện trước khi xử lý, không xóa các dòng này. |

## 7. Bảng bao phủ các trang và thành phần

Đã quét cấu trúc mã JavaScript/TypeScript của 977 tệp ứng dụng được Git theo dõi, gồm 508 tệp phía web (418 dưới `src/components`), 352 tệp máy chủ, 18 tệp trong apps và 99 tệp gói chung. Đối chiếu các tệp kiểm thử và lần theo những đường xử lý có rủi ro. Chưa bấm thử mọi tổ hợp trên trình duyệt. Các bước ở cột cuối là kịch bản nghiệm thu tiếp theo trên bản cách ly.

| Khu vực | Đã rà | Nên thử thêm như người dùng hằng ngày |
|---|---|---|
| Đăng nhập và khung chung | Đổi mật khẩu, khách, trạng thái phiên, chuyển trang, bộ lọc nhớ lần trước, thông báo, tìm nhanh, sáng tối, ô ngày. G04–G05. | Đăng xuất rồi đổi người dùng trên cùng máy. Dùng bàn phím, kiểm tra màn nhỏ, thu phóng và trạng thái mất mạng. |
| Tờ khai | Danh sách, chi tiết, lọc và xuất, nhập và xem trước Excel/ECUS, lịch sử, cài đặt nguồn và lịch chạy. N01–N07. | Tệp có cùng số khác hậu tố, đã xóa và đã rà soát. Chạy lại hai lần, đối chiếu tổng trước, sau và nhật ký. |
| Gán MST và Đại lý | Giai đoạn, nhập danh sách, chuyển giao, đại lý HQ, máy tính ECUS, nhân viên vận hành. M01–M06. | Ngày giao ca, nhân viên nghỉ, máy nhiều người dùng, khách có nhiều đại lý, hai người cập nhật cùng MST. |
| Tổ đội | Danh sách, lịch sử, chuyển tổ, nghỉ, quay lại, đổi tên và cập nhật tờ. M04–M06, N03. | Mở lại lịch sử trước/sau chuyển, đối chiếu tổ trên tờ cũ, phiếu và báo cáo. |
| Quy tắc KPI | Chọn bộ, thời điểm hiệu lực, so sánh tác động, lưu và kích hoạt. K04. | Chọn kỳ cắt qua hai mốc. Kiểm tra từng tờ trước ngày, đúng ngày và sau ngày hiệu lực. |
| Điểm cộng trừ | Phiếu cá nhân, chấm theo tổ, nhập và xuất, duyệt, loại phiếu và đổi tháng. K01–K03, K06. | Người lập và duyệt khác nhau, sửa lúc có người khác đang mở, kiểm tra sau duyệt và khi trả lại. |
| Báo cáo KPI | 6 mục Tổng quan, Theo tổ đội, Theo nhân viên, Theo doanh nghiệp, Theo hải quan, Điểm cộng trừ. Truy vấn, lịch sử quy tắc, cột chi tiết và xuất. K04–K06, G01. | Cùng kỳ và bộ lọc, cộng từ từng tờ lên nhân viên, so với tổ, Excel và bảng tổng hợp. Phân biệt tờ chưa gán với điểm điều chỉnh. |
| Quản trị | 7 mục Tình trạng, Nhật ký, Tài khoản, Truy cập, Sao lưu, Lịch gửi và Trợ lý AI. V01–V06, G02–G03. | Thử quyền từng vai trò, theo dõi sự kiện sau thao tác, đóng mở phiên. Dùng kho riêng bỏ được để diễn tập khôi phục. |
| Trợ lý AI | Ngữ cảnh, hội thoại, xác nhận, đánh giá, bản tin và hạn mức. A01–A05. | Kiểm thử với kết nối giả, hai cửa sổ, đổi tháng, đổi người, hết ngân sách. Không đưa dữ liệu thật vào ca thử. |
| Nền tảng | PostgreSQL, mã chuyển đổi dữ liệu, cầu nối ECUS, API, bộ gọi API, thành phần dùng chung, cấu hình Docker và Nginx. | Thử khởi động mới, ngắt kết nối rồi chạy lại, kiểm tra khôi phục chéo phiên bản trên bản sao. Chưa kết nối ECUS thật hoặc thử gửi email. |

**Cách đọc bảng CSV** Có 343 tệp không tìm thấy đường dẫn tham chiếu trực tiếp trong mã kiểm thử. Chúng vẫn có thể được kiểm tra qua màn hình cha hoặc tên đường dẫn khác. 35 tệp có dấu hiệu cần xem thủ công về nhãn, tiêu đề hay thao tác chuột. Ví dụ dòng nhật ký vẫn nhận bấm chuột nhưng đã có nút riêng cho bàn phím. Không cộng các dấu hiệu này vào số lỗi. 17 tệp dài hơn 800 dòng. Ưu tiên tách theo hành vi khi sửa phần tính báo cáo, xuất và nhập tờ khai, kèm kiểm thử đối chiếu trước và sau. Không tách hàng loạt trong đợt rà soát.

## 8. Đề xuất triển khai và quyết định

1. **Trước kỳ chốt gần nhất** Giữ bản đối chiếu điểm đã duyệt, tạm giao mỗi tổ một người chấm tại một thời điểm. Ưu tiên K01–K04, M01 và M03. Ghi rõ số tờ, công thức, bộ quy tắc, phiếu liên quan và lý do chênh cho từng nhân viên.
2. **Trước khi mở rộng tự động hóa** Sửa N02–N03, N05, M04–M05, V01–V02, V05, A01, A04–A05. Màn Tình trạng nên phân biệt thành công một phần với hoàn tất, có danh sách còn thiếu và thời điểm thử lại. Chỉ cho xác nhận sau khi xem bản so sánh còn hiệu lực.
3. **Giảm thao tác hằng ngày** Cho tải bảng lỗi đúng số hàng Excel, nhảy từ từng khoản điểm về phiếu và tờ, giữ bộ lọc khi quay lại. Hiển thị kỳ đang dùng ngay trong Trợ lý. Ưu tiên các mục P2 theo số lần phát sinh và số người bị ảnh hưởng.
4. **Vận hành** Diễn tập khôi phục định kỳ trên kho độc lập, so số tờ, phiếu và tổng điểm trước/sau. Hiển thị lần sao lưu gần nhất đã kiểm chứng, dung lượng còn lại, lần gửi báo cáo thành công và lý do lỗi. Tách “đã lưu lịch” với “đã giao thư”.

**Mẫu tham khảo cho thiết kế** Dùng nút gửi thử tương tự [Power BI](https://learn.microsoft.com/en-us/power-bi/service-report-subscribe), hiển thị bước lỗi và trạng thái chờ thử lại theo [Atlassian Automation](https://support.atlassian.com/cloud-automation/docs/retry-failed-rules-in-atlassian-automation/). Với nhập ngày, áp dụng hướng dẫn [W3C về xác thực biểu mẫu](https://www.w3.org/WAI/tutorials/forms/validation/). Khi hai người sửa cùng dữ liệu, tham khảo [cơ chế phát hiện xung đột của Microsoft](https://learn.microsoft.com/en-us/ef/core/modeling/concurrency) để so phiên bản ngay tại thời điểm ghi. Các đề xuất này nằm trong phạm vi xử lý các phiếu tương ứng.

**Lan chỉ cần chốt nếu đối chiếu phát hiện lệch ở kỳ đã khóa.** Khuyên giữ nguyên kỳ, xuất danh sách chênh và duyệt điều chỉnh từng trường hợp. Phương án khác là mở lại cả kỳ để tính lại nếu sai lệch trên diện rộng và có người chịu trách nhiệm duyệt lại. Chưa có căn cứ để mở kỳ hay sửa hàng loạt.

## 9. Cách kiểm tra và những gì chưa xác minh

**Kết quả trước đợt sửa Tờ khai** `pnpm test:safe:all` chạy 8 lô, 752/752 tệp đạt. Tổng cộng 8.293 ca đạt, 0 lỗi và 2 bỏ qua. Nhật ký cục bộ tại `.tmp/test-runs/20261225-081415-all/summary.json`. Kết quả sau đợt sửa Tờ khai nằm ở đầu báo cáo.

- Dùng `kpi-ui-craft`, `kpi-delivery-workflow`, `kpi-feature-pipeline` và `ui-ux-pro-max`. Đã kiểm tra và cập nhật skill giao diện ngoài dự án lên bản 26c1ca9, có sao lưu, đã thử chức năng tra cứu. Không thêm thư viện ứng dụng.
- Đồng bộ CodeGraph. Đã lập chỉ mục GitNexus tại thư mục v4 dưới tên kho gốc `kpi_source_code_v3`. Chức năng tìm toàn văn của GitNexus không khả dụng. Phân tích trước khi sửa báo thấp cho bảng điều khiển báo cáo, chưa xác định ở tài khoản và không tìm được thành phần Nhật ký. Đã kiểm tra chéo nơi gọi trong mã, gồm các trang nạp theo yêu cầu.
- Sau sửa, GitNexus đánh giá tổng thể cao do có 6 đường xử lý qua các thành phần dùng chung ở Báo cáo và Tài khoản. Đã đối chiếu thay đổi và kiểm tra riêng cả Nhật ký. Không đổi hợp đồng API, logic cấp quyền, công thức tính, phiên bản cơ sở dữ liệu hay cấu hình triển khai.
- Trước sửa, bộ kiểm thử an toàn ghi 8.288 đạt, 1 lỗi tại `tests/e2e.admin-flows.test.jsx:528` và 2 bỏ qua theo cấu hình. Sau bổ sung kiểm thử, 6 ca liên quan tái hiện lỗi. Sau sửa, 81/81 ca trong 7 tệp đạt. Kiểm tra kiểu dữ liệu giao diện và máy chủ cùng trả mã 0. Lint toàn dự án có 0 lỗi và 8 cảnh báo.
- Hai kiểm thử riêng cần kho PostgreSQL tạm độc lập trong `cutoverIntegrationSmoke.test.js` và `pgWriteVersion.test.js`. Không trỏ chúng vào kho thử đang dùng chung. Chưa chạy Playwright, chưa xác minh hiển thị ở từng độ rộng và chế độ màu. Kiểm thử giao diện tự động sử dụng môi trường mô phỏng. Không khẳng định mọi trang không còn lỗi.
- Để nghiệm thu tiếp, dùng môi trường PostgreSQL thử với giao diện cổng 4180 và API cổng 5001 sau khi bật. Dùng tài khoản thử theo vai trò khách, nhân viên, trưởng tổ và quản trị. Không khởi động dịch vụ nền hay triển khai trong đợt rà soát này.
