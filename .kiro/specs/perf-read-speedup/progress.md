# perf-read-speedup — progress + biên bản nghiệm thu (lead session)

## Trạng thái: NGHIỆM THU XONG — chờ Lan duyệt commit (18/12/2026)

## Kết quả hiệu năng (đo trên kho thử PostgreSQL, 36.7–36.8k tờ khai)

| Kịch bản | Trước (baseline) | Sau | Ghi chú |
|---|---|---|---|
| reporting/view rows=0 1 tháng | 8.489–12.400ms | cold 3.532ms, **warm 91ms** | warm = cache hit |
| reporting/view rows=1 | ~12.400ms | cold 3.895ms, warm 146ms | |
| reporting/view 3 tháng | ~8.500ms | cold 4.704ms, warm 169ms | |
| reporting/view 12 tháng | ~8.500ms | cold 6.247ms, warm 388ms | |
| Chi tiết 1 tờ khai | ~1.800ms | **92ms / 77ms** | đọc có đích thay vì toàn bảng |
| Trang tờ khai (list+count) | ~700ms | **130ms** (strip endpoint 2ms) | filter trước khi join đã chứng minh 440→24ms, 180→43ms trên SQL thật |

Cache hit nhanh gấp ~37 lần cold (3.678ms → 98ms trong kịch bản nhất quán).

## Bằng chứng đúng số liệu (quan trọng nhất)

### 1. Thử nghiệm A/B quyết định trên dữ liệu thật — PASS

Domain cũ (git HEAD, trích xuất vào thư mục tạm) và domain mới chạy trên CÙNG MỘT snapshot
dữ liệu thật (36.795 tờ khai, 13 phiếu điểm), mutation-check bật:

- view-1month-rows0: old 7.114ms | new 3.329ms | old-rerun 6.755ms | **0 vi phạm, byte-identical**
- view-3month-rows0: old 7.232ms | new 3.783ms | **0 vi phạm, byte-identical**
- view-12month-rows0: old 7.896ms | new 5.069ms | **0 vi phạm, byte-identical**

Kết luận: khác biệt duy nhất cũ/mới là bỏ vỏ-zero của nhóm động — và dữ liệu thật không hề
có nhóm động nào nên output giống hệt tuyệt đối. Mismatch golden ban đầu là TRÔI DỮ LIỆU:
4 tờ khai tự đồng bộ lúc 07:00:30Z (sau khi chụp golden 06:06Z), độ lớn diff khớp chính xác
+1/+3, +2/+20, +1/+3 decls/items của 4 tờ đó. Golden cũ không còn hợp lệ để đối chiếu — đã
thay bằng bằng chứng A/B trên.

### 2. Nhất quán cache (D) — 7/7 PASS

Gọi lặp hash ổn định; tạo phiếu `support_misc` → hash đổi (vô hiệu đúng); xoá phiếu → hash
về NGUYÊN Gốc (khôi phục đúng); dữ liệu thử đã dọn sạch khỏi kho thử.

### 3. Dynamic adjustment ordering — PASS + fix triệt để

- Thực nghiệm: hash 3 cửa sổ (1d22d0a9…, 6ec70b5a…, a8d2d60d…) GIỐNG HỆT sau khi restart
  API và gọi theo thứ tự ngược (12 tháng → 3 → 1).
- Root cause tiềm ẩn: dynamic group `order = GROUP_REGISTRY.size` lúc đăng ký → phụ thuộc
  thứ tự request đầu tiên trong tiến trình. Fix (TDD, test đỏ trước): nhóm động nhận order
  HẰNG SỐ = số nhóm tĩnh; tiebreak sort theo key khi label trùng.
  `tests/adjustmentDynamicOrdering.test.js` (2 test) + regression cũ xanh; golden test
  (fixture có nhóm động `error`) KHÔNG đổi hash vì nhóm động đầu tiên pre-fix đã có order
  bằng đúng hằng số mới.
- Không ai truyền order có chủ đích cho nhóm động (kiểm chứng toàn bộ caller); slip catalog
  chỉ bổ sung label, không dùng order của adjustment totals.

### 4. Fix ô nhiễm registry (trong phiên, trước đó)

`createAdjustmentTotals()` từng gieo cả nhóm động đã đăng ký → lần tính thứ hai dính vỏ-zero
của loại phiếu không hề có trong dữ liệu. Fix: chỉ gieo nhóm tĩnh. Đã chứng minh bằng diff
cấu trúc: mất đúng 88 vỏ-zero nhóm `error`, mọi số liệu khác nguyên vẹn, 0 vi phạm
(tests/adjustmentRegistryPollution.test.js).

## Việc đã làm theo lô

- PERF-SERVER A1/A2/B1/B2/D: Cursor composer-2.5 — filter-trước-khi-tính, đọc có đích,
  trend/previous-window giới hạn dữ liệu, cache version theo pg write choke-point.
- PERF-CLIENT C1/C2: Antigravity gemini-4-hydrogen-high — gỡ gọi kép, stripOnly.
- C2 stripOnly endpoint + useTodoCounts: lead tự làm (test xanh 2 phía).
- Nối cache D cho PostgreSQL (reportingRoutes + build-v4-app): lead.
- Fix registry pollution + dynamic ordering: lead (TDD).

## Rủi ro còn lại / giới hạn đã chấp nhận

- **Cache invalidation chỉ nhìn thấy ghi qua `pg` trong cùng tiến trình API.** Ghi tay bằng
  psql, migration chạy lúc API đang mở, hoặc tiến trình API thứ hai có thể phục vụ dữ liệu
  cũ tới khi có một ghi qua API hoặc restart. Hệ thống vận hành một tiến trình API duy nhất
  nên chấp nhận được — cần nhắc lại khi triển khai.
- C1 (gọi kép): client lot đã xử lý; landing tab=reports không còn phát sinh /declarations/page.
- Trend/previous summary chưa nhận slipCatalog mới (không ảnh hưởng hiện tại vì những phần
  đó không hiển thị nhãn loại phiếu) — đã ghi sổ từ spec slip-type-catalog.

## Cổng kiểm cuối — PASS (18/12/2026, sau fix ordering)

- `pnpm test:safe:all`: **PASS 719/719 file, 8093 test pass, 0 fail, 2 skip** (skip = test
  tích hợp PG cần biến môi trường, có sẵn từ trước) — log `.tmp/test-runs/20261218-145533-all`, 453s.
- `pnpm lint`: **0 lỗi**, 8 cảnh báo — tất cả pre-existing (đợt này thêm 0 cảnh báo; đã đối
  chiếu `git show HEAD` từng file).
- typecheck frontend + server-v4: exit 0 cả hai. `build:server-v4` xong, API đã restart bản final.
- Smoke cuối trên bản final, đúng tham số giao diện thật (`from`/`to` + `rows=0`):
  báo cáo tháng 12 cold 3.834ms, **warm cache 21ms (nhanh gấp 182 lần)**, payload 874KB;
  trang tờ khai 70ms; chi tiết 1 tờ khai 18ms.
- BÀI HỌC ĐO LƯỜNG: endpoint `/reporting/view` nhận `from`/`to`, KHÔNG nhận `month` — probe
  truyền `month` bị bỏ quên → cửa sổ mặc định toàn bộ dữ liệu, payload 44MB và tưởng nhầm
  cache hỏng. Giao diện thật luôn gửi `from`/`to` + `rows:false` (lazy-load rows qua
  useReportDetailRows), xác nhận tại useReportViewerReadModel.js:125.
- CHỈ commit khi Lan bảo; không push.
