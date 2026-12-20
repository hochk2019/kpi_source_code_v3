# Requirements: nâng cấp tab "Theo hải quan" (hq-view-upgrade)

Trang Báo cáo KPI → tab "Theo hải quan". Lan duyệt mockup và chọn **ý tưởng B** (20/12/2026):
danh sách chi cục bên trái, chi tiết chi cục đang chọn bên phải; phía trên là dải 4 số và khung
"Nhận định trong kỳ". Mockup: `mockup.html` (chọn B).

| Từ | Nghĩa |
|---|---|
| kỳ | `from`..`to` báo cáo đang xem |
| cùng kỳ trước | khoảng liền trước, cùng số ngày (`previousPeriodRange` trong domain — một nguồn duy nhất với "So với kỳ trước" của báo cáo) |
| chưa gán | tờ khai không thuộc nhân viên nào (staffKey rỗng) |
| phụ thuộc 1 người | chi cục ≥ 5 tờ đã gán, có đúng 1 nhân viên, hoặc người đứng đầu khai ≥ 80% số tờ đã gán |

## 1. Đã kiểm chứng

| Id | Sự thật |
|---|---|
| F1 | Tổng hợp chi cục ở `packages/domain/src/reportingLegacyMath.js` (officeAcc ~dòng 1130): chỉ có decls, loaiHinh, map staff (chỉ trả topStaff). |
| F2 | Dòng nguồn đã có sẵn kpi, isExport, mst/cong_ty, ngày; vòng lặp đã duyệt cả cửa sổ kỳ trước (prefilter perf-read-speedup B2). |
| F3 | Read model `resolveOfficeDisplayNames` spread nguyên office; api-client `toOffices` là danh sách trắng — PHẢI thêm trường mới ở đó. |
| F4 | Trang Tờ khai nhận `hq` và `flags=noStaff` trên URL; `declarationsHref` đã hỗ trợ cả hai. |
| F5 | Tab hiện tại (`ReportHqView.jsx`) là bảng xếp hạng có mở dòng; tests `reportHqView.test.jsx`, `hqViewModel.test.js`. |

## 2. Quyết định

| Id | Quyết định |
|---|---|
| L1 | Ý tưởng B (Lan, 20/12). |
| L2 | Giữ đủ 5 loại nhận định: tăng mạnh, giảm mạnh, phụ thuộc 1 người, chi cục chưa ai được gán / chi cục nhiều tờ chưa gán, chi cục kỳ trước có mà kỳ này không. Ngưỡng phụ thuộc 80% (mặc định đề xuất, Lan không đổi). |
| T1 | Máy chủ thêm cho mỗi chi cục: imports, exports, kpi, unassigned, staff (đủ danh sách), companyCount, topCompanies (5), timeline, prevDecls; báo cáo thêm `officesPreviousOnly`. |
| T2 | timeline theo ngày khi kỳ ≤ 62 ngày, theo tháng khi dài hơn (giữ payload nhỏ khi xem 12 tháng). |
| T3 | Nhận định tính ở trình duyệt từ dữ liệu trên (model thuần, có test bảng). |
| T4 | Chi cục đang chọn là state cục bộ; mặc định chi cục nhiều tờ nhất. |

## 3. Yêu cầu

- R1 domain + read model + api-client mang đủ trường T1 (test domain bảng tính tay; golden đổi hash chỉ vì khoá mới — chứng minh bằng bỏ khoá mới).
- R2 model nhận định + dải số (test bảng).
- R3 giao diện B đúng design mục 4; nhân viên bấm được mở chi tiết nhân viên; liên kết Tờ khai lọc sẵn.
- R4 sáng/tối, 1440/390 không tràn, 0 lỗi console; test:safe:all xanh.
