# Thông báo tính năng mới: Thống kê theo cơ quan hải quan

*Dành cho Lan và người dùng hệ thống KPI — 11/12/2026*

## Có gì mới

**1. Tab báo cáo mới "Theo hải quan"**

Trong trang Báo cáo có thêm tab "Theo hải quan". Tab này cho biết trong kỳ đang xem,
tờ khai của công ty được khai qua những chi cục hải quan nào, mỗi chi cục bao nhiêu tờ
và chuyên về loại hình nào (B11, A12, E21…). Bấm vào một chi cục sẽ xem chi tiết cơ cấu
loại hình và có thể đi thẳng đến danh sách tờ khai của chi cục đó.

**2. Mục "Cơ quan hải quan trong kỳ" ở tab Tổng quan**

Trong khung "Cơ cấu tờ khai" của tab Tổng quan, mỗi chi cục hiện một hàng với thanh màu
riêng — nhìn là biết ngay chi cục đó chuyên loại hình gì (ví dụ chi cục chuyên B11 sẽ
nghiêng hẳn về xanh dương).

**3. Bộ lọc "Cơ quan hải quan" ở trang Tờ khai**

Trang danh sách tờ khai có thêm bộ lọc chi cục, dùng kết hợp được với các bộ lọc sẵn có
(loại hình, nhân viên, nhập/xuất…). Xuất Excel cũng theo đúng dữ liệu đã lọc.

## Dữ liệu có từ khi nào

- **Tờ khai mới**: kể từ khi hệ thống cập nhật, mỗi tờ khai đồng bộ từ ECUS hoặc nhập từ
  Excel sẽ mang theo mã chi cục hải quan (cột "Mã HQ" / trường MA_HQ).
- **Tờ khai cũ đã nhập trước đây**: không có mã chi cục vì hồi đó hệ thống chưa lưu thông
  tin này. Chúng hiện ở nhóm "Chưa rõ chi cục" — nhóm này sẽ teo dần theo thời gian khi
  dữ liệu mới thay thế dữ liệu cũ trong các kỳ báo cáo.
- **Muốn bù lịch sử**: nhập lại các file Excel cũ (có cột "Mã HQ") — hệ thống sẽ cập nhật
  mã chi cục cho các tờ khai trùng số, và lịch sử sẽ hiện đầy đủ ngay.

## Một việc cần làm khi cập nhật lên hệ thống thật

Câu truy vấn ECUS tuỳ biến đang chạy trên môi trường thật cần bổ sung **hai cột MA_HQ và
TEN_HQ** thì tính năng mới có dữ liệu. Việc này làm một lần duy nhất lúc cập nhật.

Hai dòng cần thêm vào danh sách cột của SELECT ngoài (trước `FROM base AS src`):

```sql
  ISNULL(LTRIM(RTRIM(md.MA_HQ)), N'') AS ma_hq,
  ISNULL(LTRIM(RTRIM(md.TEN_HQ)), N'') AS ten_hq
```

**Lưu ý quan trọng — bài học từ sự cố thật ngày 11/12/2026:** dòng `ma_hq` PHẢI có dấu
phẩy cuối dòng (vì còn cột `ten_hq` theo sau), còn dòng `ten_hq` thì KHÔNG được có dấu
phẩy (vì đứng cuối danh sách, ngay trước FROM). Thiếu hoặc thừa một dấu phẩy là SQL
Server báo lỗi cú pháp ngay và toàn bộ đồng bộ/xem trước sẽ hỏng. Sau khi sửa xong, kiểm
chứng ngay bằng nút "Kiểm tra dữ liệu" với khoảng 1 ngày: thành công là xong.

**Lưu ý về khoảng ngày khi nhập tay:** máy chủ SQL của ECUS bản cũ không hỗ trợ phân
trang, nên xem trước/đồng bộ khoảng ngày rộng (trên ~3–4 ngày, tương đương vài trăm tờ)
có thể hết hạn chờ. Khi cần nhập bù một khoảng dài, hãy chia nhỏ 2–3 ngày một lần. Việc
đồng bộ tự động hằng ngày không bị ảnh hưởng vì cửa sổ đồng bộ chỉ 1–2 ngày.

## Danh mục chi cục

Hệ thống có sẵn danh mục 11 chi cục thường gặp với tên hiển thị tiếng Việt. Tờ khai qua
chi cục ngoài danh mục vẫn được thống kê bình thường (hiện theo mã chi cục), và có thể
bổ sung tên hiển thị cho chi cục mới bất cứ lúc nào.
