# perf-read-speedup — requirements

Bead: `cng-5vp7` (P1). Gộp xử lý `cng-j9pl` trong task B/D.

Lan duyệt làm cả bốn hạng mục A+B+C+D (2026-12-18): "Hãy làm cả A+B+C+D giúp mình",
kèm yêu cầu "nhớ làm đồng bộ chặt chẽ trên toàn bộ hệ thống" — nghĩa là số liệu báo cáo
sau tối ưu phải GIỮ NGUYÊN từng con số so với trước tối ưu, và bộ nhớ đệm không bao giờ
được trả số liệu cũ sau khi dữ liệu thay đổi.

## 1. Phát hiện (F1…F8) — đã đo trên stack thử 36.757 tờ khai (~12 tháng), PostgreSQL

- F1. `GET /api/v4/reporting/view?from=…&to=…&rows=0` mất ~7,7s cho kỳ 1 tháng, payload
  ~850-870KB, và trang Báo cáo gọi nó HAI lần mỗi lần mở trang → Lan chờ ~18s.
- F2. Trong `buildReportData` (packages/domain/src/reportingLegacyMath.js ~dòng 980-1060):
  mọi tờ khai đều được tính `computeKPI` + `computeLicenseSnapshot` + đếm dòng C/O rồi
  `comparisonRows.push`, TRƯỚC khi lọc ngày (`if (start && date < start) continue`).
  `comparisonRows` chỉ được đọc bởi `computeStatsInRange` đúng MỘT lần với khoảng
  [prevFromISO, prevToISO] (kỳ liền trước, cùng độ dài kỳ xem). Chứng minh được: các dòng
  ngoài [đầu kỳ trước → cuối kỳ xem] không ảnh hưởng kết quả. `typeCodeItems` và `officeAcc`
  chỉ thu thập sau khi lọc ngày — không bị ảnh hưởng.
- F3. CPU profile: `normalizeKey` (packages/domain/src/co.js:151) ~1,7s self +
  `readCoLineCount` (co.js:225) ~1,1s self mỗi request — bỏ dấu tên cột lặp lại cho mọi dòng
  dù các dòng dùng chung tên cột. `extractCodesFromStructuredRow` (licenseSummary.js:395) ~0,4s.
  Tổng `buildReportData` ~6,3s, trong khi `listDeclarations` chỉ ~0,2s.
- F4. `buildReportingTrend` (~3,1s) tính 12 tháng + tháng cùng kỳ năm trước;
  `buildPreviousSummary` (~1,7s) tính lại toàn bộ cho kỳ trước — cả hai đều chạy mỗi request,
  không có bộ nhớ đệm nào.
- F5. Chi tiết 1 tờ khai (~1,8s cho payload 2KB): `DeclarationsRepository.readDeclarationByIdentifier`
  đọc toàn bộ 36.757 tờ rồi tìm — và bị gọi HAI lần mỗi lần mở chi tiết (thông tin + lịch sử).
  SQL đo được: 1 câu 399ms + 2 câu 338-348ms full-scan cho 1 lần mở.
- F6. Trang danh sách tờ khai: câu lấy 25 dòng ~440ms và câu đếm strip ~180ms vì
  `declaration_operator_view` được tính cho TOÀN bảng trước khi lọc. ĐÃ CHỨNG MINH trên dữ
  liệu thật: đẩy `ANY($1)` id vào subselect của view → 24ms / 43ms, kết quả giống hệt
  (probe-perf-fix.tmp.mjs).
- F7. Trong lúc báo cáo tính, mọi request khác (kể cả nhỏ 70ms) xếp hàng 8-9s vì Node một luồng.
- F8. Đồng bộ tự động không phải nguyên nhân trực tiếp — nó chỉ làm kho lớn dần.

## 2. Quyết định của Lan (L)

- L1: làm cả A+B+C+D trong một đợt.
- L2: đồng bộ chặt chẽ toàn hệ thống — không con số nào được lệch, không phản hồi cũ sau khi
  dữ liệu đổi.

## 3. Quyết định kỹ thuật (T) — chi tiết trong design.md

- T1 (A): đẩy danh sách id vào subselect của `declaration_operator_view` trong hai câu
  của `postgresDeclarationPageStore.ts` (đã chứng minh giống hệt).
- T2 (A): `readDeclarationByIdentifier` đọc có đích theo key/so_tk thay vì quét toàn bảng.
- T3 (B): ghi nhớ `normalizeKey` theo chuỗi đầu vào (tên cột lặp lại hàng chục nghìn lần).
- T4 (B): `buildReportData` lọc dòng theo khoảng [đầu kỳ trước → cuối kỳ] TRƯỚC khi tính
  KPI/giấy phép/C-O — khi có đủ start/end; thiếu một trong hai thì giữ nguyên toàn bộ.
- T5 (D): cache read-model báo cáo trong tiến trình, khoá theo (from,to,ruleId); vô hiệu
  bằng bộ đếm phiên bản dữ liệu tăng mỗi khi có GHI thành công qua pg (điểm nghẽn chung).
  Endpoint detail dùng chung cache — hết cng-j9pl.
- T6 (C): sửa nguyên nhân gọi kép phía giao diện theo bằng chứng probe (E2 trong design).

## 4. Yêu cầu (R) — mỗi cái kiểm được

- R1. Mở trang Tờ khai 1 tháng: request page API < 300ms phía server (hiện ~660ms); câu rows
  < 60ms (hiện ~440ms), câu strip < 80ms (hiện ~180ms).
- R2. Mở chi tiết 1 tờ khai: < 300ms phía server (hiện ~1,8s); không còn câu SQL nào quét
  toàn bảng trong lượt mở.
- R3. Báo cáo 1 tháng lần đầu (cache rỗng): < 3s phía server (hiện 7,7s ×2).
- R4. Báo cáo 1 tháng lần thứ hai trở đi (cùng tham số, dữ liệu không đổi): < 150ms.
- R5. Trang Báo cáo chỉ phát sinh MỘT request `/reporting/view` cho một (from,to,ruleId) mỗi lần mở.
- R6. KHÔNG con số nào lệch: payload chuẩn hoá của 4 kịch bản golden (1/3/12 tháng, rows 0/1)
  byte-identical (cùng sha256) trước/sau; mọi test reporting hiện có vẫn xanh.
- R7. Sau khi GHI bất kỳ (phiếu điểm, quy tắc, đồng bộ tờ khai, phân công, danh mục phiếu,
  khôi phục sao lưu): lần xem báo cáo tiếp theo phản ánh dữ liệu mới — kiểm chứng bằng
  kịch bản tạo phiếu → số đổi → xoá phiếu → số về đúng hash gốc.
- R8. `pnpm test:safe:all` xanh; lint 0 lỗi; typecheck hai phía xanh.
- R9. Chế độ SQLite (dev/test) vẫn hoạt động đúng — cache chỉ áp cho PostgreSQL.
