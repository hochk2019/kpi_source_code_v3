# Requirements: tab "Hải quan" trong chi tiết nhân viên (staff-hq-tab)

Trang Báo cáo KPI → view Theo nhân viên → bấm một nhân viên → dialog chi tiết. Thêm tab
"Hải quan" sau tab "Phiếu điểm": nhân viên này mở tờ khai ở những chi cục nào, mỗi chi cục
gồm những loại hình nào. Mockup đã duyệt: `mockup.html` (ý tưởng C).

| Từ | Nghĩa |
|---|---|
| chi cục | cơ quan hải quan nơi đăng ký tờ khai, mã `ma_hq` (vd `18A3`), tên hiển thị từ danh mục (vd "HQ Bắc Ninh") |
| loại hình | mã loại hình tờ khai VNACCS (vd `E31`) |
| kỳ | khoảng `from`..`to` báo cáo đang xem |
| phần của công ty | số tờ của nhân viên tại chi cục / tổng số tờ cả công ty tại chi cục đó trong kỳ |
| đầu mối | chi cục mà nhân viên khai ≥ 50% số tờ của công ty, và công ty có ≥ 5 tờ tại đó |

## 1. Đã kiểm chứng (20/12/2026)

| Id | Sự thật |
|---|---|
| F1 | Báo cáo đã có tổng hợp chi cục toàn kỳ `report.offices` (maHq, displayName, decls, loaiHinh) — spec hq-office-stats; `ReportViewer.tsx:1120` truyền cho tab Theo hải quan. |
| F2 | Dòng chi tiết nhân viên (`/reporting/detail`) KHÔNG mang mã chi cục: dòng dựng ở `packages/domain/src/reportingLegacyMath.js` (~dòng 1200) không có trường `ma_hq`, dù `officeCode` đã tính ngay trước đó (~dòng 1132). |
| F3 | Độ phủ dữ liệu trên kho thử: 12 tháng 30.759 tờ có mã chi cục, 2 tờ không có. |
| F4 | `StaffDetailDialog.jsx` có 3 tab trong (Doanh nghiệp, Tờ khai, Phiếu điểm), dòng tải lười qua `detailRows` với trạng thái loading/error (`rowsGate`). |
| F5 | `declarationsHref({ from, to, staff, hq })` (`shared/reportLinks.js`) đã hỗ trợ lọc chi cục; sentinel `__none__` cho tờ chưa có mã. |
| F6 | Không có danh mục tên loại hình trong mã nguồn. |

## 2. Quyết định

| Id | Quyết định |
|---|---|
| L1 | Lan chọn ý tưởng C: danh sách chi cục bên trái, chi tiết chi cục đang chọn bên phải (20/12/2026). |
| L2 | Tô màu theo loại hình: 4 loại hình nhiều nhất của nhân viên có màu `--ds-chart-1..4`, còn lại `--ds-chart-5` (mặc định em đề xuất, Lan duyệt "thấy ổn"). |
| L3 | Hiện tên loại hình theo danh mục VNACCS kèm mã. Mã không có trong danh mục: "Chưa có tên trong danh mục". |
| L4 | Giữ ô Điểm KPI theo chi cục (tổng điểm KPI của các tờ tại chi cục; không thống kê lỗi/trừ điểm). |
| L5 | Chỉ thêm một tab "Hải quan". |
| T1 | Máy chủ chỉ thêm trường `ma_hq` (mã chi cục, chữ hoa, rỗng khi không có) vào dòng chi tiết; mọi phép đếm làm ở trình duyệt từ dòng đã tải. Không thêm bảng, không đổi API khác. |
| T2 | Tên chi cục lấy từ `report.offices[].displayName`; không có thì hiện mã; mã rỗng hiện "Chưa rõ chi cục". |
| T3 | Chi cục đang chọn là state cục bộ của tab, về chi cục đầu tiên khi đổi nhân viên (không đưa lên URL — như các tab trong khác của dialog). |

## 3. Yêu cầu

- R1 — Dòng chi tiết có `ma_hq`. **Done when:** test domain: dòng có `ma_hq: "18A3"` khi nguồn có mã, `""` khi không.
- R2 — Model thuần gom dòng tờ khai theo chi cục (bỏ dòng phiếu điểm). **Done when:** bảng test design mục 3 xanh.
- R3 — Tab "Hải quan (N)" sau "Phiếu điểm", nội dung đúng design mục 4; loading/error dùng chung `rowsGate`; trống có câu báo.
- R4 — Liên kết "Xem N tờ khai tại …" mở trang Tờ khai lọc sẵn kỳ + nhân viên + chi cục.
- R5 — Sáng/tối, 1440 và 390 không tràn ngang, không lỗi console.
