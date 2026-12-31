# Khi nào tờ khai được đưa vào KPI?

Phiếu cng-0452 · Điều tra ngày 31/12/2026 · Đã chốt 1B và 2B

**Mục tiêu** — Dùng cùng tiêu chí khi đồng bộ ECUS bằng tay, chạy tự động, nhập bù hoặc nhập Excel. Chỉ đưa tờ vào số lượng và điểm khi đã xác minh khai chính thức và có luồng hợp lệ. Giữ nguyên việc để trống đại lý trong Excel.

**Kết quả cần thấy** — Bản nháp nằm ở danh sách chờ. Khi đủ điều kiện, đúng một tờ vào đúng kỳ theo ngày đăng ký chính thức. Tờ chính thức không bị một lần lưu nháp sau đó ghi đè.

## 1. Những gì đã xác minh

### F1. Có số và ngày từ bước khai trước

Hướng dẫn ECUS5 tách bước khai trước, khai chính thức và nhận kết quả phân luồng. [Quy trình nhập khẩu của Thái Sơn, trang 12](https://thaison.vn/ECUS/HD_SUDUNG_ECUS5VNACCS.PDF#page=12) và [kịch bản xuất khẩu, trang 163](https://thaison.vn/ECUS/KICHBANCHAYTHU_ECUS5VNACCS.PDF#page=163).

Trong ECUS, đã gặp cả IDA → IDB và EDA → EDB với số, ngày nhưng chưa có IDC/EDC và chưa có luồng. Cùng một số tờ xuất lúc 10 giờ 28 có ngày đăng ký, đến 10 giờ 29 ngày đã trống, vẫn thiếu EDC và luồng. Vì thế cần tra lại theo định danh tờ, kể cả khi ngày thay đổi.

### F2. ECUS có nhiều bản cho cùng một tờ

Đọc trực tiếp ECUS, chỉ dùng SELECT. Mốc tổng hợp 10 giờ 29 ngày 31/12/2026 theo máy chủ ECUS. Lấy bản ghi DTOKHAIMD có ngày đăng ký trong năm và số dài 11 hoặc 12 ký tự. Gộp để khảo sát theo MST và 11 số đầu, đối chiếu DLogInfo theo đúng ID nội bộ của bản ghi, loại TK. Tính đủ hai dấu hiệu khi cùng một bản có IDC cho tờ nhập hoặc EDC cho tờ xuất và luồng Xanh, Vàng hoặc Đỏ. Đây là thống kê nguồn đang thay đổi, chưa áp dụng bộ lọc khách hoặc chính sách phân công của KPI.

| Dấu hiệu quan sát | Tháng 1–11 | Tháng 12 | Cả năm |
|---|---:|---:|---:|
| Có cả khai chính thức và luồng | 28.989 | 2.631 | 31.620 |
| Có luồng, chưa tìm thấy IDC/EDC | 280 | 16 | 296 |
| Có IDC/EDC, chưa có luồng | 0 | 0 | 0 |
| Thiếu cả hai | 21 | 4 | 25 |
| Tổng số nhóm | 29.290 | 2.651 | 31.941 |

- Trong 296 nhóm chỉ có luồng, 279 là tờ nhập XML từ hệ thống khác, gồm toàn bộ 16 nhóm tháng 12. Có 17 trường hợp ngoài XML cần đối chiếu. Thiếu nhật ký tại máy này chưa đủ kết luận tờ nháp.
- Trong 25 nhóm thiếu cả hai, 24 có nhật ký khai trước. Trong nhóm chỉ có luồng có cả bản ghi trạng thái N. Không dùng riêng một mã trạng thái để quyết định.
- Có 42 nhóm tháng 12 có nhiều bản. Ba bản trung gian chưa có luồng đã có bản kế tiếp cùng số đầy đủ có luồng. Kiểm tra liên kết phiên bản trước khi quyết định giữ bản nào.
- Tháng 12 có 463 nhóm có lần khai chính thức đầu tiên sau ngày khai trước đầu tiên, 16 nhóm qua tháng. Chênh lệch lớn nhất quan sát trong tháng là 10 ngày. Đây là khoảng cách giữa hai sự kiện, không phải thời gian đồng bộ.
- Có 53 nhóm đã có cả hai dấu hiệu và có dấu hủy trong năm. Giữ chính sách về [phiếu hủy do lỗi nhân viên](../ecus-import-overhaul/progress.md#L79). Không tự trừ thêm một lần.

### F3. Kho KPI thử nghiệm đã chứa tờ chỉ khai tạm

Kho thử độc lập có 2.649 tờ tháng 12 chưa bị xóa. Trong đó 2.628 tờ có luồng và giờ truyền chính thức, 16 tờ XML có luồng thiếu giờ truyền chính thức và 5 tờ thiếu luồng chỉ có khai tạm. Không suy ra số liệu Docker đang vận hành từ kho thử.

| Đuôi số tờ | Ngày trong kho thử | Loại | Điểm tờ theo phiên bản 8 | Đối chiếu nguồn |
|---|---|---|---:|---|
| …1716910 | 09/12 | B11 | 1,1 | EDA, EDB, chưa có EDC |
| …5776340 | 10/12 | A12 | 4,6 | IDA, IDB, chưa có IDC |
| …9135610 | 29/12 | A31 | 1,7 | Chưa tìm lại được số này trong hai bảng nguồn |
| …0802060 | 30/12 | E62 | 1,2 | Có EDA, EDB, hiện ngày đăng ký trống |
| …5108320 | 31/12 | A12 | 2,9 | IDA, IDB, chưa có IDC |

Tính lại từng tờ bằng hàm kpiPointsForDeclarationRow với lịch quy tắc thử, tổng 11,5 điểm tờ trước các điều chỉnh theo nhân viên. Đây là số cần kiểm tra, chưa phải số điểm cần trừ. Riêng tháng 1–11, kho thử có 323 tờ trống luồng, 256 tờ trong số đó đã có giờ truyền chính thức. Phải bổ sung bằng chứng trước khi kết luận về dữ liệu cũ.

### F4. Vì sao hệ thống nhận nhầm

- [Truy vấn ECUS](../../../server-v4/src/modules/declarations/ecusSyncConfig.ts#L209) kết hợp DTBLP và DTOKHAIMD, đọc PLUONG và chưa đưa bằng chứng khai chính thức vào dòng nhập.
- [Bước nhận dòng](../../../server-v4/src/modules/declarations/declarationsImportService.ts#L534) kiểm tra số, ngày. [Bước ghi và tra người truyền](../../../server-v4/src/modules/declarations/declarationsImportService.ts#L392) ghi tờ trước khi lấy nhật ký. [Truy vấn người truyền](../../../packages/backend-shared/src/ecus/operatorQuery.js#L34) yêu cầu tên máy. Tiêu chí nhận tờ cần độc lập với tên máy và lỗi tra nhân viên.
- [Excel](../../../server-v4/src/modules/declarations/declarationsFileImportService.ts#L120) dùng cùng bước lập danh sách nhập. [Mẫu hiện tại](../../../src/components/importWorkspace/importWizard/importTemplate.ts#L1) có cột luồng, chưa có bằng chứng truyền chính thức. [Bộ chuẩn hóa](../../../packages/domain/src/customsChannel.js#L8) nhận “Vàng” nhưng bỏ trống “Luồng vàng”. Mô phỏng cả hai chế độ lập danh sách với 5 dòng trống, Xanh, Luồng vàng, Đỏ, dấu hỏi đều dự kiến thêm 5 dòng, không báo lỗi. Chưa ghi các dòng mô phỏng.
- [Tính điểm](../../../packages/domain/src/reportingKpiComputation.js#L226) vẫn cộng điểm nhóm, mục hàng, giấy phép và C/O khi thiếu luồng. Chỉnh mức thưởng phân luồng không giải quyết việc đếm tờ nháp.
- [Đồng bộ tự động](../../../server-v4/src/modules/declarations/ecusAutoSyncService.ts#L225) tìm số còn thiếu và giới hạn số lần nhập bù không thành công. [Gộp phiên bản](../../../server-v4/src/modules/declarations/declarationsImportPlan.ts#L297) ưu tiên hậu tố cao hơn. Nếu chỉ bỏ qua dòng, có thể bỏ sót lần chính thức về muộn hoặc bỏ qua bản chính thức thấp hơn.

## 2. Quy tắc đề xuất

Tách danh sách chờ khỏi tờ đã nhập. Đây cũng là cách các hệ thống nhập liệu như Dynamics 365 cho phép kiểm tra dữ liệu trước khi ghi vào bảng đích. [Tài liệu Microsoft về nhập liệu qua bảng trung gian](https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/dev-itpro/data-entities/develop-entity-for-data-migration).

| Tình huống | Kết quả trước khi ghi |
|---|---|
| Số, ngày, MST và nhánh hợp lệ theo quy tắc hiện hành, đúng nghiệp vụ chính thức, luồng hợp lệ, không có phản hồi mâu thuẫn | Nhận một lần, dùng ngày đăng ký cuối cùng đã xác minh. Không đợi thông quan. |
| Chỉ khai trước hoặc lấy về, chưa có luồng | Chờ khai chính thức. |
| Có dấu vết gửi chính thức nhưng chưa có luồng | Chờ phân luồng. Nếu có phản hồi lỗi thì cần xác minh. |
| Bản sửa có phân luồng | Nhận IDE cho nhập và EDE cho xuất theo đúng bản sửa. IDA01 và EDA01 mới là khai trước. |
| Có luồng nhưng thiếu nhật ký khai chính thức | Tin XML do ECUS đánh dấu hoặc luồng trong file do người có quyền nhập. Các nguồn khác chờ xác minh. |
| Excel | Chuẩn hóa cả “Luồng Xanh”, “Luồng vàng”, “Luồng đỏ”, có và không dấu. Ưu tiên đối chiếu ECUS. Ô luồng trống có thể bổ sung từ đúng tờ chính thức. Mã không nhận diện, khác nguồn hoặc không khớp phải báo từng dòng. |
| Mất kết nối, thiếu cột trong truy vấn tùy chỉnh, không tìm lại được tờ | Báo thiếu dữ liệu xác minh, cho thử lại. Không kết luận nháp, không tự xóa tờ đã ghi. |
| Bản chính thức đã tồn tại, có bản sửa nháp mới hơn | Giữ nguyên bản đã tính. Đợi bản sửa hợp lệ, rồi cập nhật đúng một tờ theo quy định khóa kỳ, rà soát, chỉnh tay và xóa trước đó. |

### Cách vận hành

1. Trước khi gộp và ghi, xác minh từng bản theo ID nguồn, số đầy đủ, MST, nhánh, hướng nhập/xuất và liên kết bản sửa. Không lấy nhật ký của bản cũ ghép với luồng của bản nháp. Giữ khóa nghiệp vụ hiện hành. Nếu không xác định được quan hệ giữa hai bản thì báo đối chiếu.
2. Xem trước, lưu, đồng bộ ngay, tự động, nhập bù, nhập lại và nhập Excel dùng chung điều kiện trên máy chủ. Khi nội dung thay đổi giữa xem trước và lưu, yêu cầu xem lại. Tránh một truy vấn nhật ký cho mỗi tờ. Ghi nhận nguồn và thời điểm kiểm tra, không tin cờ tự khai từ trình duyệt.
3. Tại kết quả kiểm tra và lịch sử nhập, hiển thị **Chờ khai chính thức**, **Chờ phân luồng**, **Cần xác minh** cùng dòng Excel, số tờ và lý do. Nhập lại file đã sửa hoặc chờ ECUS gửi bản hợp lệ. Không cho vượt qua điều kiện có luồng.
4. Tờ chờ không phát sinh điểm, sản lượng, phân công, gắn đại lý, đối chiếu giấy phép, xử lý lệch người truyền hay cảnh báo thiếu nhân viên. Không được tính là lỗi nhập bù. Khi có đủ bằng chứng, thực hiện toàn bộ quy trình thường lệ đúng một lần kể cả khi hai nguồn cùng gửi.
5. Theo dõi riêng tờ chờ theo định danh nguồn, kiểm tra lại theo lô kể cả ngoài khoảng ngày đồng bộ, khi đổi ngày hoặc qua tháng. Không để tờ chờ bị ngừng kiểm tra sau hai lần nhập bù. Nếu chuyển kỳ đã khóa, báo người quản trị và không tự sửa kỳ đã chốt.
6. Đối chiếu lịch sử theo chế độ chỉ xem. Hiển thị chênh lệch sản lượng và KPI theo tờ, người, tổ, tháng, cùng các phiếu liên quan. Chỉ xử lý phạm vi được duyệt, có bản lưu trước thao tác và đối chiếu sau.

## 3. Quyết định của Lan

- **1B** — Tin XML trong ECUS và mọi file Excel do tài khoản có quyền nhập cung cấp khi có luồng hợp lệ và thiếu riêng nhật ký. Khi có bằng chứng mâu thuẫn phải chờ xác minh. Không lấy nhật ký và luồng của hai bản sửa khác nhau.
- **2B** — Áp dụng cho lượt nhập mới, rà cả năm 2026 và tách riêng tháng 12. Không thay đổi dữ liệu đã ghi khi lập báo cáo. Giữ chính sách tờ hủy và khóa rà soát. Tờ bị giữ không tự xóa tờ đã lưu.
- Theo [hướng dẫn ECUS về đăng ký bản sửa](https://www.thaison.vn/ECUS/ECUS5VNACCS_English.PDF#page=19) và đối chiếu nhật ký ECUS, phải xét thêm bản sửa chính thức. Số gốc 11 chữ số chỉ khớp với chính nó hoặc bản có đuôi 0.

## 4. Các ca nghiệm thu

- Tái hiện hai tờ chỉ có IDA/IDB và EDA/EDB. Nhập cùng tờ bằng tay, tự động và Excel đều chưa có điểm hoặc sản lượng.
- Thêm IDC/EDC nhưng chưa có luồng, sau đó trả luồng. Qua hai lần nhập bù, qua tháng và khi thay ngày vẫn nhận đúng một lần.
- XML có luồng thiếu nhật ký, nhật ký thiếu tên máy, kết nối lỗi, phản hồi từ chối, file không có cột luồng, chữ “Luồng vàng” và giá trị lạ phải cho đúng lý do.
- Tờ chính thức và bản sửa nháp có hậu tố cao hơn cùng lô hoặc khác lô. Bảo toàn bản tốt, kể cả khi đảo thứ tự. Không tự mở lại tờ đã xóa hay kỳ đã khóa.
- Đối chiếu điểm cơ bản, giấy phép, C/O, phân luồng, đại lý, người truyền, báo cáo và phiếu hủy trước và sau. Không thay quy tắc tính điểm của tờ đủ điều kiện.

## 5. Đối chiếu chỉ đọc ngày 31/12/2026 lúc 11 giờ 40 theo ECUS

Kho thử có 31.741 tờ chưa xóa trong năm, gồm 2.672 tờ tháng 12. Số tờ thay đổi theo lịch đồng bộ. Bảng sớm ở F3 chỉ mô tả lúc điều tra.

| Kết quả | Cả năm | Tháng 12 | Chênh lệch giả định cả năm |
|---|---:|---:|---:|
| Đủ căn cứ, bao gồm XML và bản có bản sao cùng luồng | 31.308 | 2.663 | 0 |
| Chỉ khai trước, thiếu luồng ở cả hai nơi | 24 | 5 | −85,6 |
| Có thể bổ sung luồng | 301 | 0 | +27,3 |
| Cần làm rõ | 55 | 3 | 0 |
| Tờ hủy giữ quy tắc riêng | 53 | 1 | 0 |

Tổng điểm tờ giả định thay đổi từ 74.365,6 xuống 74.307,3. Riêng tháng 12 giảm 15,2 điểm. Chưa xét phiếu điều chỉnh hoặc phân bổ. Không tự suy ra tờ cũ nhập từ Excel. Chưa thay đổi lịch sử.

Trong 55 tờ cần làm rõ có 37 tờ có luồng nhưng thiếu xác nhận, 8 tờ có nhiều bản, 8 tờ không tìm thấy trong nguồn kỳ này, 1 tờ ECUS trống ngày và 1 tờ ECUS thiếu luồng. Các trường hợp này chưa đủ căn cứ để trừ điểm.

ECUS có 330 dòng số đăng ký DTBLP đuôi 0 khác đuôi SOTK ở DTOKHAIMD dù chung mã nội bộ. Dùng số đăng ký khi trùng ID, MST, ngày, 11 số đầu và có IDC hoặc EDC. Bản sửa IDE hoặc EDE giữ đúng số của bản sửa. Không ghép bằng tên doanh nghiệp.
