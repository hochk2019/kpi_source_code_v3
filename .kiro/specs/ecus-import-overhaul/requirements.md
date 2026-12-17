# ecus-import-overhaul — Yêu cầu

Bead: `cng-em59`. Nhánh `feat/system-redesign-2026`. Chủ sản phẩm: Lan (không kỹ thuật). Ngày mở: 2026-12-17.

## 0. Từ vựng (một sự việc, một từ)

| Từ | Nghĩa |
|---|---|
| xem trước | bước "Kiểm tra dữ liệu" của wizard nhập ECUS (`POST /imports/ecus-preview`) |
| commit | bước "Bắt đầu nhập" (`POST /imports/ecus-commit`, chạy thành job) |
| ảnh chụp | dữ liệu thô ECUS của lần xem trước, máy chủ giữ trong RAM 30 phút (`ImportSnapshotCache`) |
| runner | phần máy chủ chạy câu SQL trên ECUS (`createDefaultCoDiscrepancyRunner`) |
| hồ sơ kết nối | một bộ thông tin kết nối SQL Server ECUS có tên; tại một thời điểm chỉ MỘT hồ sơ "đang dùng" |
| Mã C/O | cấu hình whitelist/blacklist mã biểu thuế (3 ký tự đầu của `TS_XNK_MA_BT`) quyết định dòng hàng nào tính là có C/O |
| Đối soát C/O | tính năng so số dòng C/O đã lưu với ECUS — BỊ GỠ theo L1 |

## 1. Phát hiện (đã kiểm chứng 2026-12-17, không điều tra lại)

- F1. Commit truy vấn ECUS lần 2 rồi so băm toàn bộ dữ liệu thô với xem trước; lệch là 409 `preview_stale` (job thất bại thật 11/12 17:12 sau 157 giây). **ĐÃ SỬA ở lô A** (ảnh chụp).
- F2. Bảng ECUS `DHANGMDDK` 3.057.622 dòng không có chỉ mục trên `_DToKhaiMDID`; câu truy vấn cũ `OUTER APPLY` đếm theo cột đó cho từng tờ (~0,37 giây/tờ). **ĐÃ SỬA ở lô A**: 1 ngày 50 tờ 22,1 s → 0,64 s cùng dấu vân tay `CHECKSUM_AGG`; 31 ngày 2.694 tờ 0,5 s.
- F3. Tiến trình job là số giả (0 → 0,3 → 0,7 → 1). **ĐÃ SỬA phía máy chủ ở lô A**; giao diện chưa hiển thị (lô B).
- F4. Ghi cả lô trong một transaction: lỗi ở bước lấy dữ liệu/đối chiếu/ghi = không tờ nào được ghi. Màn kết quả nguồn ECUS không nói điều này.
- F5. Ở chế độ PostgreSQL, runner KHÔNG đọc cấu hình đã lưu từ màn "Cấu hình nguồn": `loadEcusSyncConfig(reader)` đọc file SQLite cũ (ở PostgreSQL là `null`) nên luôn dùng mặc định + biến môi trường `ECUS_SQL_*`; thời gian chờ cố định 120 giây dù màn hình lưu 360; bộ lọc MST trong cấu hình không tới runner. Tài liệu `ecus_sync_config_v1` trong `config_documents` còn giữ câu truy vấn mặc định đời cũ (2.792 ký tự, chưa có `ma_hq`) — `isLegacyDefaultEcusQuery` của lô A đã lo việc nâng cấp khi đọc.
- F6. Đối soát C/O không có lịch chạy trong v4 (trường `enabled`/`cron` chỉ được lưu); lần chạy tay cuối 30/11 kiểm 396 tờ, 0 lệch, mất 146 giây.
- F7. Cấu hình Mã C/O (whitelist/blacklist) chỉ được áp ở runtime cũ (`packages/backend-shared/src/runtime/storageRouteRuntime.js`); v4 đếm C/O bằng danh sách viết cứng `NOT IN ('B01','B02','B03','B30')` trong SQL. Dữ liệu ECUS năm 2026 theo mã (dòng hàng): rỗng 141.501; B01 74.644; B30 65.481; B05 11.374; B18 3.602; B04 3.266; B06 2.566; B10 1.212; B27 99; B03 35; B07 18; B25 1.
- F8. Chỉ có một bộ cấu hình kết nối; không lưu được nhiều máy chủ.

## 2. Quyết định (đã chốt — không thiết kế lại, không hỏi lại)

Của Lan (2026-12-17):
- **L1.** Gỡ hẳn "Đối soát C/O" (màn hình, API, lịch). Giữ "Mã C/O" và làm cho nó CÓ TÁC DỤNG THẬT khi lấy dữ liệu.
- **L2.** Hồ sơ kết nối kiểu A: nhiều hồ sơ, mỗi lúc chỉ một hồ sơ đang dùng; nhập tay và đồng bộ tự động đều chạy theo hồ sơ đang dùng.
- **L3.** Màn tiến trình hiện các bước thật + số tờ đã ghi; màn thất bại nói rõ "Không có tờ khai nào được ghi" và hỏng ở bước nào. Làm luôn, không cần bản mẫu.

Kỹ thuật (phiên chính chọn):
- **T1.** Hồ sơ lưu ngay trong tài liệu `ecus_sync_config_v1` (`profiles[]` + `activeProfileId`); `connection` ở gốc luôn là bản sao kết nối của hồ sơ đang dùng để mọi nơi đang đọc `config.connection` không phải đổi. Không thêm migration.
- **T2.** Mật khẩu giữ cách lưu hiện tại (trong tài liệu cấu hình, không bao giờ trả về client, client chỉ thấy `hasPassword`). Mã hóa lúc lưu là việc riêng, không thuộc spec này.
- **T3.** Runner nhận cấu hình qua hàm `loadConfig` đọc từ kho (`store.readEcusSyncConfig()`); kho trả `null` mới rơi về cách đọc file SQLite cũ.
- **T4.** Mã C/O áp bằng cách SINH câu SQL từ cấu hình (`buildDefaultEcusQuery(coCodes)`), mã được kiểm chặt theo mẫu trước khi chèn. Chỉ áp khi cấu hình đang dùng câu truy vấn mặc định.
- **T5.** Đổi hồ sơ đang dùng hoặc lưu Mã C/O ⇒ xóa mọi ảnh chụp (tránh commit dữ liệu của máy chủ/mã cũ).
- **T6.** Giới hạn 10 hồ sơ; tên bắt buộc, tối đa 60 ký tự, không trùng (không phân biệt hoa thường).
- **T7.** Thay đổi Mã C/O áp cho tờ khai lấy về từ lúc lưu. Tờ đã có: đồng bộ lại sẽ cập nhật số dòng C/O mới NHƯNG không đưa tờ đang có C/O về 0 (luật gộp QĐ-2 sẵn có: giá trị 0 của nguồn sau không ghi đè số > 0). Câu gợi ý trên màn hình phải nói đúng như vậy.

## 3. Yêu cầu

- **R1 (xong, lô A).** Xem trước rồi commit trong 30 phút với cùng khoảng ngày/bộ lọc ⇒ commit không truy vấn ECUS lần 2.
- **R2 (xong, lô A).** Câu truy vấn mặc định không còn đếm theo từng tờ; kết quả từng cột giống hệt bản cũ.
- **R3 (máy chủ xong ở lô A; giao diện ở lô B).** Người dùng thấy bước đang chạy và "x/y tờ" khi ghi; thanh phần trăm theo số thật.
- **R4 (lô B).** Thất bại ở bước lấy dữ liệu/đối chiếu/ghi: màn kết quả ghi "Không có tờ khai nào được ghi." và tên bước lỗi. Thất bại ở bước hoàn tất: ghi rõ tờ khai ĐÃ được ghi.
- **R5 (lô C).** Runner dùng đúng cấu hình đã lưu: kết nối của hồ sơ đang dùng, thời gian chờ, bộ lọc MST.
- **R6 (lô C + D).** Quản lý hồ sơ kết nối: thêm, sửa, xóa, kiểm tra kết nối từng hồ sơ, chọn hồ sơ đang dùng.
- **R7 (lô C).** Mã C/O đã lưu quyết định `co_count_num` của mọi lần lấy dữ liệu sau đó.
- **R8 (lô C + D).** Không còn route, mã, màn hình, test nào của Đối soát C/O.

## 4. Đợt 2 (Lan duyệt 2026-12-17 tối)

- **L4.** Màn Mã C/O kiểu mới: danh sách mã biểu thuế thật lấy từ ECUS kèm số dòng hàng / số tờ khai, mỗi mã một công tắc "Tính là C/O".
- **L5.** Mã hóa mật khẩu ECUS khi lưu — làm ngay đợt này.
- **T8.** Công tắc giữ đúng chế độ đang lưu: không có whitelist ⇒ chế độ "loại trừ" (tắt = thêm vào blacklist; mã B… mới xuất hiện sau này TỰ tính là C/O, đúng luật hiện hành); có whitelist ⇒ chế độ "chỉ định" (bật = thêm vào whitelist; mã mới KHÔNG tự tính). Không tự đổi chế độ khi lưu.
- **T9.** Mã hóa AES-256-GCM, tiền tố `enc:v1:`. Khóa: biến môi trường `KPI_CONFIG_ENCRYPTION_KEY` (≥ 32 ký tự) nếu có; không có thì đọc/tự tạo file khóa `KPI_CONFIG_ENCRYPTION_KEY_FILE` (mặc định `data/config-encryption.key`, 32 byte ngẫu nhiên base64). Mật khẩu cũ dạng thường vẫn đọc được và được mã hóa ở lần lưu kế tiếp. Chỉ giải mã ngay trước khi mở kết nối SQL.
- Phát hiện mới (F9, CHỜ Lan quyết, không thuộc đợt này): ECUS có cờ tờ khai đã hủy (`DTOKHAIMD.TTTK = 'H'`, có `NGAY_HUYTK`) — 53 tờ năm 2026; câu truy vấn nhập không lọc nên tờ đã hủy vẫn vào hệ thống và được tính KPI (kho thử: 2/4 tờ hủy tháng 11–12 đang có nhân viên phụ trách). Có cột phân luồng `PLUONG` (Xanh/Vang/Do) chưa được lấy.
- **R9 (lô E + F).** Màn Mã C/O hiển thị mã thật từ ECUS 12 tháng gần nhất kèm số liệu; bật/tắt rồi lưu; hiện tổng số dòng hàng đang tính C/O theo lựa chọn.
- **R10 (lô E).** Mật khẩu ECUS trong `config_documents` không còn ở dạng đọc được; kết nối, kiểm tra kết nối, đồng bộ tự động vẫn chạy.
