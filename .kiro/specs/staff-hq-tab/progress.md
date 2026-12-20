# Progress: staff-hq-tab (bead cng-7ws1)

## 20/12/2026 — Lan duyệt

Mockup 3 hướng trên dữ liệu thật tháng 12; Lan nói "thấy ổn, triển khai" rồi chọn ý tưởng C.
Các mặc định đề xuất còn lại (L2–L5) giữ nguyên. Lead session tự làm H1–H4.

## 20/12/2026 — H1–H4 xong

- H1: `reportingLegacyMath.js` dòng chi tiết thêm `ma_hq: officeCode`; d.ts thêm `ma_hq: string`.
  Test đỏ trước (`tests/reportOfficeStats.test.js` — expected undefined to be '18A3') → xanh.
  Golden `reportingPerfGolden` đổi 9 hash; ĐÃ CHỨNG MINH chỉ do khoá mới: băm lại sau khi bỏ
  khoá `ma_hq` thì 9/9 hash khớp đúng giá trị cũ. 20 file test chạm dòng chi tiết: 277/277 xanh.
- H2: `staffHqModel.js` + `loaiHinhNames.js`; `tests/staffHqModel.test.js` 9/9 (đỏ trước: module chưa có).
- H3: `StaffHqTab.jsx`, tab "Hải quan (N)" sau "Phiếu điểm", `offices` truyền từ ReportViewer;
  `tests/staffHqTab.test.jsx` 8/8 (đỏ trước 8/8). Số thập phân theo `formatDecimal` của dialog
  (2 chữ số, khớp dải số sẵn có "1,94 điểm mỗi tờ").
- H4: typecheck 2 phía exit 0; lint các file chạm 0 lỗi; build:server-v4; API thử restart.
  Ảnh thật trên 4180 (Mai 6 chi cục, Thắng 9, Lan 4; sáng/tối; 1440/390): 0 lỗi console,
  0 request lỗi, không tràn ngang; liên kết mở trang Tờ khai lọc đúng kỳ + nhân viên + chi cục.
  Sửa sau khi xem ảnh: ở màn hẹp tên loại hình bị cắt cụt → dưới sm ẩn thanh, tên xuống dòng.
- Sửa kèm (lỗi có sẵn, không thuộc spec): `src/lib/appShellNavigation.ts` typecheck lỗi TS2322
  từ commit 9ec357b (mảng sections suy kiểu nhãn quá hẹp) — thêm chú thích `AppRailSection[]`;
  `tests/appShellNavigation.test.js` xanh.
- Cổng cuối: `pnpm test:safe:all` PASS 728/728 file, 8143 test, 0 fail, 2 skip (log
  .tmp/test-runs/20261220-211637-all); `pnpm lint` 0 lỗi (8 cảnh báo có sẵn, đợt này thêm 0).
  Chưa commit — chờ Lan thử.

## 20/12/2026 — Lan duyệt, commit

Lan thử và nói "thấy ổn". Commit cục bộ: 20bb08f (sửa kiểu có sẵn), 4b38519 (tính năng). Bead cng-7ws1 đóng. Không push.
