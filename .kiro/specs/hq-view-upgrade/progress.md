# Progress: hq-view-upgrade (bead cng-5ajv)

## 20/12/2026 — Lan chọn ý tưởng B

Mockup 3 hướng trên dữ liệu thật 01–19/12 so với 01–19/11. Lan chọn B; L2 (5 loại nhận định, ngưỡng 80%) giữ mặc định.

## 20/12/2026 — V1–V4 xong

- V1: domain gom thêm cho mỗi chi cục imports/exports/kpi/unassigned/staff/companyCount/topCompanies/
  timeline/prevDecls; báo cáo thêm officesPreviousOnly + officesTimelineUnit; read model resolve tên;
  api-client danh sách trắng + d.ts. Test đỏ trước: tests/reportOfficeStats.test.js (6 ca đỏ → 17/17),
  tests/reportingClient.test.js (2 ca đỏ → 27/27). Golden: 8 hash đổi, ĐÃ CHỨNG MINH chỉ do khoá mới
  (bỏ đúng các khoá đó thì 9/9 khớp giá trị cũ).
- V2: buildHqOverview trong hqViewModel.js; tests/hqOverviewModel.test.js đỏ trước → 8/8. Gỡ
  buildHqStrip/buildHqRows (không còn dùng) cùng test của chúng.
- V3: ReportHqView.jsx viết lại theo B; ReportViewer truyền officesPreviousOnly/officesTimelineUnit;
  tests/reportHqView.test.jsx viết lại 16 ca; tests/reportViewer.views.test.jsx cập nhật mẫu theo hợp đồng mới.
- Lệch so với mockup (quyết định kỹ thuật, ghi lại): mockup so 01–19/12 với 01–19/11; sản phẩm dùng
  ĐÚNG cửa sổ "kỳ trước" sẵn có của báo cáo (previousPeriodRange: khoảng liền trước cùng số ngày, vd
  01–19/12 so với 12/11–30/11) để mọi con số "so với kỳ trước" trong báo cáo khớp nhau. Vì vậy câu chữ
  đổi "cùng kỳ" → "kỳ trước" và nhãn ô ghi rõ cửa sổ, vd "So với kỳ trước (12/11–30/11)"; khác năm thì
  ghi đủ năm. Câu "Chưa ai được gán" giới hạn 4 tên như câu "phụ thuộc".
- V4: lint file chạm 0 lỗi; typecheck 2 phía exit 0; build:server-v4 + restart API; dữ liệu thật:
  phần offices 23 KB (tháng) / 47 KB (12 tháng); ảnh 4180 tháng sáng/tối, 12 tháng, 390px: không tràn
  ngang, 0 lỗi console/request; nút "Xem chi cục" chọn đúng chi cục.
- Cổng cuối: test:safe:all 729/730 — file lỗi duy nhất tests/server-v4/runtimeRoutes.test.js so khớp tuyệt đối read model, thiếu 2 khoá mới (thay đổi hợp đồng có chủ đích) → thêm kỳ vọng, chạy lại 24/24; test:safe:server 247/247 PASS. Chưa commit — chờ Lan xem.

## 20/12/2026 — commit

Lan bảo commit. Commit cục bộ 21380e3; bead cng-5ajv đóng. Không push.
