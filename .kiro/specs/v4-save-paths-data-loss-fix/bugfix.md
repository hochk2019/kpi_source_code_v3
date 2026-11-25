# Bugfix Requirements Document

## Introduction

Trên runtime v4 (máy chủ API mới, lưu bằng PostgreSQL), bốn nhóm thao tác lưu của người dùng vẫn chỉ gửi dữ liệu bằng lệnh `PUT /api/v4/shared-sync/storage/<key>` (ghi đè cả một khối dữ liệu theo tên khóa). Máy chủ chỉ nhận hai khóa qua đường này là `team_roster_v1` và `kpi_command_center_pins_v1`, nên mọi khóa khác bị trả lỗi **404** (máy chủ báo "không có chỗ nhận").

Giao diện vẫn báo đã lưu vì nhiều nơi gọi lưu mà không chờ kết quả và không bắt lỗi. Trình duyệt ghi lỗi *unhandled rejection* (lỗi xảy ra sau khi giao diện đã đi tiếp, không ai xử lý). Bộ nhớ đệm (cache) trên trình duyệt được ghi giá trị mới trước khi gửi và không được hoàn lại khi lỗi, nên màn hình trông như đã lưu cho tới khi tải lại trang. Tải lại trang thì thay đổi biến mất.

Người bị ảnh hưởng: nhân viên và trưởng nhóm gửi hoặc duyệt điểm KPI cộng trừ, quản lý chỉnh quy tắc KPI, người gán MST và Đại lý HQ, người cấu hình cột ở Nhập liệu tờ khai. Hậu quả: mất công nhập, báo cáo KPI thiếu điểm cộng trừ đã duyệt, quy tắc và gán MST mới không được dùng để tính KPI.

| Bead | Trang và thao tác | Khóa shared-sync bị 404 |
|---|---|---|
| `cng-g72` | Điểm KPI +/-: tạo, sửa, duyệt, từ chối, duyệt hoặc từ chối hàng loạt, xóa | `kpi_adjustments_v1` |
| `cng-stx` | Quy tắc KPI: lưu, thêm bộ mới, đặt mặc định, xóa, khôi phục phiên bản, import JSON, khôi phục toàn bộ từ file sao lưu | `kpi_rules_v2` |
| `cng-il0` | Gán MST & HQ: lưu bảng, lưu từng dòng, lưu sau import Excel; đồng bộ MST khi lưu Tổ đội; đồng bộ tên công ty khi lưu Đại lý HQ | `mst_rows_v2`, `mst_history_v1` |
| `cng-b19` | Nhập liệu tờ khai, tab Danh sách: ẩn hoặc hiện cột, khôi phục mặc định, đổi độ rộng cột | `ui_layout_config_v1` |

Lỗi có ở cả hai chế độ lưu của API v4 (PostgreSQL và SQLite dự phòng) vì cùng dùng một hàm ghi shared-sync. Spec này ưu tiên PostgreSQL.

### Bằng chứng

- `evidence/import-dates-and-dedup/shared-sync-audit.json` (2026-11-23, stack test: DB `kpi-cutover-db` cổng 5433, API cổng 5001, UI cổng 4180).
- Thăm dò API bằng `.cutover/probe-shared-sync-keys.mjs` (PUT lại đúng giá trị đang có rồi so GET trước và sau): cả năm khóa trong bảng trên đều GET 200, PUT 404, dữ liệu máy chủ không đổi.
- Thăm dò giao diện bằng `.cutover/probe-shared-sync-ui.mjs` trên trang Quy tắc KPI: đổi "Áp dụng từ ngày" từ rỗng sang `2099-12-31`, bấm Lưu. Hộp thoại hiện "Đã lưu bộ quy tắc Rule v2.", `PUT /api/v4/shared-sync/storage/kpi_rules_v2` trả 404, trang ghi lỗi "Failed to save kpi_rules_v2: HTTP 404". Tải lại trang thì "Áp dụng từ ngày" trở về rỗng.

### Dữ liệu đang có: GET hiện tại đọc từ đâu (chế độ PostgreSQL)

Nơi ghi mới phải là đúng nơi GET đang đọc, để không phải chuyển dữ liệu và không mất dữ liệu đang có. Ở chế độ PostgreSQL, nguồn dự phòng của các bộ đọc này là bộ đọc rỗng, nên không có dữ liệu SQLite nào đang được đọc qua các khóa này.

| Khóa | GET hiện tại đọc từ | Số dòng trên stack test khi viết spec |
|---|---|---|
| `kpi_adjustments_v1` | bảng `kpi_adjustments` (cài đặt Điểm KPI +/- ở bảng `config_documents`) | 0 |
| `kpi_rules_v2` | bảng `kpi_rule_sets`; bảng trống thì trả bộ quy tắc mặc định của máy chủ ("Rule v2") | 0 |
| `mst_rows_v2` | bảng `mst_assignments`; tên người phụ trách lấy từ bảng `team_members`, tên tổ lấy từ bảng `teams` | 0 (`teams` 3 dòng, `team_members` 16 dòng) |
| `mst_history_v1` | không đọc nơi nào, luôn trả `[]`; bảng `mst_assignment_events` có sẵn nhưng không được đọc | 0 |
| `ui_layout_config_v1` | không đọc nơi nào, luôn trả `{}`; chưa có nơi lưu | không có |
| Lịch sử phiên bản quy tắc (`kpi_rules_history`) | chỉ bộ nhớ đệm trình duyệt; theo mã nguồn, `GET /api/v4/rules/history` chưa được nối nên trả 503 | không có |

Dữ liệu cũ trong SQLite chưa được chuyển sang PostgreSQL (stack test mới chuyển `teams` và `team_members`) thuộc spec `v4-production-write-cutover` (Yêu cầu 4). Nơi ghi mới phải nhận được dữ liệu do bước chuyển đó tạo ra.

### Mục tiêu và điều kiện hoàn thành

- Mục tiêu: mọi thao tác lưu ở bốn nhóm ghi bền vững vào PostgreSQL qua API v4 có kiểm quyền; giao diện chỉ báo thành công khi máy chủ đã xác nhận.
- Xong khi (người dùng tự kiểm được), với từng thao tác trong bảng đầu:
  - Lưu, tải lại trang: vẫn thấy thay đổi. Khởi động lại API (`.cutover/start-api.ps1`), tải lại: vẫn thấy.
  - Cố ý gây lỗi (tài khoản thiếu quyền, tắt API): thấy thông báo lỗi tiếng Việt, không thấy thông báo đã lưu, nội dung đang nhập còn nguyên.
  - Tab Network không còn `PUT /api/v4/shared-sync/storage/` cho năm khóa `kpi_adjustments_v1`, `kpi_rules_v2`, `mst_rows_v2`, `mst_history_v1`, `ui_layout_config_v1`. Console không còn unhandled rejection.
  - Số dòng các bảng ở mục trên trước và sau triển khai khớp nhau, trừ dòng người dùng chủ động thêm hoặc xóa.

### Phạm vi

- Trong phạm vi: bốn nhóm trên, kể cả các luồng kéo theo (cột Đại lý HQ trên bảng Gán MST, đồng bộ MST khi lưu Tổ đội, đồng bộ tên công ty từ Đại lý HQ sang MST), lịch sử gán MST, lịch sử phiên bản quy tắc, người tạo và lý do từ chối của phiếu điểm KPI.
- Ngoài phạm vi:
  - Nhật ký quản trị `audit_logs_v1` (bead `cng-3tx`).
  - Chuyển dữ liệu SQLite cũ sang PostgreSQL (spec `v4-production-write-cutover`).
  - "Tính lại KPI từ ngày" của trang Quy tắc KPI: giữ QĐ-04 của spec `import-area-redesign` (chỉ cập nhật bộ nhớ đệm).
  - Các khóa `decl_history_v1`, `decl_deleted_log_v1`, `hq_history_v1`, `kpi_adjustment_settings_v1`, `kpi_report_schedule_v1`: đã có đường ghi riêng hoặc chỉ là cache phụ (`docs/open-backlog.md`).

### Tài liệu liên quan

- `.kiro/specs/import-area-redesign/`: mẫu đã chuyển đường ghi `decl_rows_v1` sang API v4. Xem `requirements.md` Yêu cầu 7 (7.1 đến 7.6); `design.md` mục "Kế hoạch chuyển đường ghi decl_rows_v1" (W1 đến W13: cache chỉ cập nhật sau khi API thành công; test chặn `tests/declWritePathGuard.test.js` và `tests/server-v4/sharedSyncStorageWriteGuard.test.js`; Property 6 "Không còn ghi decl_rows_v1 / import_logs_v1"); QĐ-04.
- `.kiro/specs/v4-production-write-cutover/`: Yêu cầu 4 (backfill và đối soát dữ liệu), Yêu cầu 6 (chuyển tuyến ghi theo nhóm rollout), Yêu cầu 8 (hoàn nguyên).
- Beads: `cng-g72`, `cng-stx`, `cng-il0`, `cng-b19`; liên quan `cng-3tx` (audit log) và `cng-2bc` (đã đóng: lịch sử quy tắc chuyển về chỉ bộ nhớ đệm, bộ lọc Điểm KPI lưu ở `localStorage`).

### Quyền dùng cho từng màn

Chỉ dùng quyền đã có (`packages/domain/src/accountRoles.js`; máy chủ v4 kiểm trong service của từng module ở `server-v4/src/modules/`). Không thêm quyền mới.

| Màn | Thao tác | Quyền máy chủ kiểm |
|---|---|---|
| Điểm KPI +/- | tạo, sửa phiếu | `adjustSubmit` hoặc `adjustApprove` |
| Điểm KPI +/- | duyệt, từ chối, cài đặt | `adjustApprove` |
| Điểm KPI +/- | ghi đè tổng điểm | `adjustOverridePoints` |
| Điểm KPI +/- | xóa phiếu | theo QĐ-02 |
| Quy tắc KPI | mọi thao tác ghi | `rulesEdit` hoặc `accountManage` |
| Gán MST & HQ | mọi thao tác ghi (giống `/api/v4/hq-agencies`) | `mstEdit` hoặc `accountManage` |
| Tổ đội | lưu Tổ đội và đồng bộ MST kéo theo | `teamsEdit` hoặc `accountManage`; phần MST theo QĐ-05 |
| Nhập liệu, tab Danh sách | cấu hình cột của chính mình | mọi tài khoản đã đăng nhập; chỉ admin đổi được hiển thị cột Trạng thái, Lịch sử, Cập nhật |

## Bug Analysis

### Current Behavior (Defect)

#### A. Điểm KPI +/- (`cng-g72`, khóa `kpi_adjustments_v1`)

1.1 WHEN người có quyền tạo hoặc sửa một phiếu điểm KPI bổ sung bấm Lưu THEN hệ thống xóa trắng biểu mẫu và hiện phiếu trong danh sách ngay mà không chờ máy chủ, `PUT /api/v4/shared-sync/storage/kpi_adjustments_v1` trả 404 thành unhandled rejection, và tải lại trang thì phiếu mất.

1.2 WHEN người có quyền duyệt bấm Duyệt hoặc Từ chối một phiếu (trên danh sách hoặc trong hộp thoại chi tiết) THEN hệ thống đổi trạng thái trên màn hình mà không chờ máy chủ, lệnh ghi trả 404 không được báo, và tải lại trang thì trạng thái trở về như cũ.

1.3 WHEN người có quyền duyệt duyệt hoặc từ chối hàng loạt các phiếu đã chọn THEN hệ thống cập nhật danh sách và bỏ chọn ngay, mỗi phiếu gửi một lệnh ghi cả danh sách và đều trả 404, và tải lại trang thì không phiếu nào đổi trạng thái.

1.4 WHEN người dùng xác nhận Xóa một phiếu THEN hệ thống ẩn phiếu khỏi danh sách, lệnh ghi trả 404 không được báo, và tải lại trang thì phiếu quay lại; máy chủ chưa có thao tác xóa phiếu.

1.5 WHEN người duyệt nhập lý do từ chối THEN lý do chỉ nằm trong lịch sử của phiếu trên bộ nhớ đệm và mất khi tải lại; nếu gửi qua API hiện có (`PATCH /api/v4/kpi-adjustments/:id` với trường `note`) thì lý do từ chối ghi đè lên ghi chú gốc của người tạo.

1.6 WHEN một phiếu được ghi qua API hiện có rồi đọc lại THEN máy chủ không lưu người tạo và người cập nhật (cột `created_by_account_id`, `updated_by_account_id` luôn rỗng), nên quy tắc "Bạn không thể tự duyệt điểm KPI do mình tạo." mất tác dụng với phiếu đã đọc lại từ cơ sở dữ liệu.

#### B. Quy tắc KPI (`cng-stx`, khóa `kpi_rules_v2`)

1.7 WHEN người có quyền sửa quy tắc đổi nội dung một bộ quy tắc (ví dụ "Áp dụng từ ngày") và bấm Lưu THEN hệ thống hiện "Đã lưu bộ quy tắc <tên>." ngay, `PUT /api/v4/shared-sync/storage/kpi_rules_v2` trả 404 thành unhandled rejection, và tải lại trang thì mất thay đổi (đã kiểm trên stack test).

1.8 WHEN người dùng đặt một bộ quy tắc làm mặc định (bằng ô chọn hoặc bằng nút) THEN hệ thống đổi bộ mặc định trên màn hình, nút còn báo "Đã đặt "<tên>" làm bộ quy tắc mặc định.", dù lệnh ghi chạy nền đã thất bại (chỉ ghi console), và tải lại trang thì bộ mặc định cũ quay lại.

1.9 WHEN người dùng xóa một bộ quy tắc THEN hệ thống báo "Đã xóa bộ quy tắc <tên>." dù lệnh ghi thất bại, và tải lại trang thì bộ quy tắc quay lại; máy chủ chỉ có thao tác tạo bản nháp và kích hoạt, chưa có cập nhật hay xóa bộ quy tắc.

1.10 WHEN người dùng khôi phục một phiên bản từ lịch sử, import JSON vào bộ hiện tại, hoặc khôi phục toàn bộ từ file sao lưu THEN hệ thống báo thành công dù lệnh ghi thất bại (theo mã nguồn, thông báo khôi phục phiên bản còn hiện chữ "undefined" thay cho số phiên bản và tên vì không chờ kết quả), và tải lại trang thì mất.

1.11 WHEN người dùng thêm bộ quy tắc mới THEN hệ thống không chờ lưu nên không chuyển được sang tab của bộ mới (mã bộ mới chưa có lúc chuyển tab), và bộ mới mất khi tải lại trang.

1.12 WHEN người dùng xem hoặc làm mới lịch sử phiên bản quy tắc THEN lịch sử chỉ nằm trong bộ nhớ đệm trình duyệt và mất khi tải lại trang, còn lệnh tải lịch sử từ máy chủ (`GET /api/v4/rules/history`) thất bại vì chưa được nối, nên không còn phiên bản nào để khôi phục sau khi tải lại.

#### C. Gán MST & HQ (`cng-il0`, khóa `mst_rows_v2` và `mst_history_v1`)

1.13 WHEN người có quyền Gán MST bấm Lưu bảng (kể cả sau khi import file Excel) THEN hệ thống báo "Lưu thành công!" trước khi lưu xong, `PUT /api/v4/shared-sync/storage/mst_rows_v2` trả 404 thành unhandled rejection, và tải lại trang thì mất; máy chủ `/api/v4/mst-assignments` chỉ có thao tác đọc.

1.14 WHEN người dùng lưu một dòng trong tab Gán MST THEN hệ thống không chờ kết quả nên luôn hiện "Không thể lưu dòng này. Vui lòng thử lại sau." (kể cả khi lẽ ra phải báo "MST và ngày áp dụng trùng với dòng khác…" hoặc "Không có thay đổi mới để lưu."), trong khi bộ nhớ đệm vẫn bị ghi và lệnh ghi 404 thành unhandled rejection.

1.15 WHEN bảng Gán MST có cột Đại lý HQ và người dùng lưu THEN lỗi ghi MST xảy ra trước bước lưu Đại lý HQ, nên phần Đại lý HQ đi kèm cũng không được lưu.

1.16 WHEN người dùng lưu Tổ đội có thay đổi làm đổi gán MST (đổi tên nhân viên, chuyển nhân viên sang tổ khác) THEN Tổ đội được lưu nhưng phần đồng bộ MST không được chờ, trả 404 thành unhandled rejection, và hệ thống vẫn báo đã lưu và đồng bộ.

1.17 WHEN người dùng lưu Đại lý HQ làm đổi tên công ty của một MST đã gán THEN Đại lý HQ được lưu nhưng bước đồng bộ tên công ty sang gán MST thất bại (404), thao tác dừng giữa chừng nên bước cập nhật Đại lý HQ trên tờ khai phía sau không chạy, và người dùng thấy "Không thể lưu cấu hình Đại lý HQ. Vui lòng thử lại." dù phần Đại lý HQ đã lưu.

1.18 WHEN người dùng xem lịch sử gán MST (tab Gán MST hoặc trang Tổ đội) sau khi tải lại trang THEN lịch sử trống, vì `GET mst_history_v1` luôn trả danh sách rỗng và lịch sử mới chỉ được ghi vào bộ nhớ đệm (lệnh ghi 404).

1.19 WHEN người dùng lưu Tổ đội THEN máy chủ xóa rồi tạo lại toàn bộ dòng ở bảng `teams` và `team_members` với mã mới, nên mọi tham chiếu từ `mst_assignments` tới nhân viên và tổ bị đặt về rỗng (khóa ngoại `ON DELETE SET NULL`); lỗi này đang bị che vì chưa ghi được gán MST, và sẽ xóa người phụ trách của mọi MST ngay khi đường ghi MST hoạt động.

1.20 WHEN lưu gán MST thành công (bảng, từng dòng, đồng bộ từ Tổ đội hoặc từ Đại lý HQ) THEN bước lưu Đại lý HQ đi kèm thay toàn bộ danh mục Đại lý HQ bằng danh sách lấy từ bảng Gán MST, nên Đại lý HQ của các MST không có trong bảng Gán MST bị xóa, và luồng lưu Đại lý HQ gọi lại lưu MST rồi lại lưu Đại lý HQ; lỗi này đang bị che vì lệnh ghi MST trả 404 trước.

#### D. Cấu hình cột tab Danh sách (`cng-b19`, khóa `ui_layout_config_v1`)

1.21 WHEN người dùng ẩn hoặc hiện cột rồi bấm Áp dụng, hoặc bấm khôi phục mặc định, trong hộp thoại cấu hình cột THEN hệ thống báo "Đã cập nhật cấu hình cột Import Data." hoặc "Đã khôi phục cấu hình cột Import Data mặc định." ngay, `PUT /api/v4/shared-sync/storage/ui_layout_config_v1` trả 404 thành unhandled rejection, và tải lại trang thì cấu hình về mặc định.

1.22 WHEN người dùng kéo đổi độ rộng cột THEN độ rộng chỉ còn trong bộ nhớ đệm, lệnh ghi 404 thành unhandled rejection mà thông báo lỗi "Không thể lưu chiều rộng cột. Vui lòng thử lại." không hiện, và tải lại trang thì mất.

1.23 WHEN tải lại trang THEN `GET ui_layout_config_v1` luôn trả `{}` vì máy chủ không có nơi lưu cấu hình cột.

#### E. Chung cho bốn nhóm

1.24 WHEN một thao tác lưu ở bốn nhóm thất bại ở máy chủ THEN bộ nhớ đệm trình duyệt vẫn giữ giá trị mới (ghi trước khi gửi, không hoàn lại), nên các màn khác trong cùng phiên (Báo cáo, Tính KPI, Nhập liệu) đọc giá trị chưa lưu như đã lưu.

1.25 WHEN API v4 chạy chế độ SQLite dự phòng THEN các thao tác lưu ở bốn nhóm cũng trả 404 và cũng bị báo thành công giả, vì cùng một hàm ghi shared-sync.

### Expected Behavior (Correct)

Quy ước cho mọi mục dưới đây: "đã lưu" nghĩa là API v4 trả thành công, dữ liệu nằm trong PostgreSQL, còn nguyên sau khi tải lại trang và sau khi khởi động lại API.

#### A. Điểm KPI +/-

2.1 WHEN người có quyền (`adjustSubmit` hoặc `adjustApprove`) tạo hoặc sửa một phiếu và bấm Lưu THEN hệ thống SHALL gửi phiếu tới API v4 (`POST /api/v4/kpi-adjustments` khi tạo, `PATCH /api/v4/kpi-adjustments/:id` khi sửa), chờ máy chủ xác nhận, rồi mới xóa biểu mẫu và hiện phiếu trong danh sách theo dữ liệu máy chủ trả về.

2.2 WHEN người có quyền duyệt (`adjustApprove`) bấm Duyệt hoặc Từ chối một phiếu THEN hệ thống SHALL gửi thay đổi trạng thái tới API v4, chỉ đổi trạng thái trên màn hình sau khi máy chủ xác nhận, và SHALL chặn duyệt hoặc từ chối phiếu do chính mình tạo theo QĐ-03 (máy chủ trả "Bạn không thể tự duyệt điểm KPI do mình tạo.").

2.3 WHEN người có quyền duyệt duyệt hoặc từ chối hàng loạt THEN hệ thống SHALL gửi từng phiếu, chờ kết quả từng phiếu, rồi báo tổng kết dạng "Đã duyệt X/Y phiếu"; phiếu bị lỗi SHALL giữ trạng thái cũ, vẫn được chọn, và được liệt kê kèm lý do bằng tiếng Việt.

2.4 WHEN người được phép xóa (QĐ-02) xác nhận Xóa một phiếu THEN hệ thống SHALL gọi thao tác xóa mới của API v4 theo cách xóa ở QĐ-01, chỉ ẩn phiếu khỏi danh sách sau khi máy chủ xác nhận; phiếu đã xóa SHALL không quay lại sau khi tải lại trang và SHALL không được tính vào KPI và báo cáo.

2.5 WHEN người duyệt từ chối một phiếu và nhập lý do THEN hệ thống SHALL lưu lý do riêng theo QĐ-04, giữ nguyên ghi chú gốc của người tạo, và hiện lý do trong lịch sử của phiếu (hành động từ chối, người từ chối, thời điểm, lý do) sau khi tải lại trang.

2.6 WHEN một phiếu được tạo hoặc sửa qua API v4 THEN máy chủ SHALL lưu người tạo và người cập nhật, và quy tắc chặn tự duyệt (QĐ-03) cùng quyền xóa phiếu của chính mình (QĐ-02) SHALL dựa trên người tạo đã lưu, đúng cả sau khi tải lại trang và sau khi khởi động lại API.

#### B. Quy tắc KPI

2.7 WHEN người có quyền (`rulesEdit` hoặc `accountManage`) lưu một bộ quy tắc THEN hệ thống SHALL ghi qua API v4 (`/api/v4/kpi-rules`, bí danh `/api/v4/rules`), chỉ hiện "Đã lưu bộ quy tắc <tên>." sau khi máy chủ xác nhận, và khi đọc lại SHALL trả đúng toàn bộ nội dung đã lưu (tên, mô tả, ngày áp dụng, các nhóm và bậc điểm, điểm giấy phép theo mã, loại trừ theo mã và theo Đại lý HQ, thưởng C/O, số phiên bản); "Áp dụng từ ngày" SHALL hiện đúng ngày đã chọn, không lệch ngày vì múi giờ.

2.8 WHEN người dùng đặt một bộ quy tắc làm mặc định THEN hệ thống SHALL dùng thao tác kích hoạt của API v4 (`POST /api/v4/rules/:id/activate`), chỉ báo thành công sau khi máy chủ xác nhận, và bộ mặc định mới SHALL còn sau khi tải lại trang và được báo cáo phía máy chủ dùng để tính KPI.

2.9 WHEN người dùng xóa một bộ quy tắc THEN hệ thống SHALL gọi thao tác xóa mới của API v4 và chỉ báo "Đã xóa bộ quy tắc <tên>." sau khi máy chủ xác nhận; máy chủ SHALL từ chối xóa bộ cuối cùng; khi xóa bộ đang mặc định, máy chủ SHALL chọn bộ đầu tiên còn lại làm mặc định như hiện tại; bộ đã xóa SHALL không quay lại sau khi tải lại trang.

2.10 WHEN người dùng khôi phục một phiên bản, import JSON vào bộ hiện tại, hoặc khôi phục toàn bộ từ file sao lưu THEN hệ thống SHALL ghi qua API v4 và chỉ báo thành công sau khi máy chủ xác nhận; khôi phục toàn bộ SHALL thay danh sách bộ quy tắc và bộ mặc định đúng như nội dung file.

2.11 WHEN người dùng thêm bộ quy tắc mới THEN hệ thống SHALL chờ máy chủ tạo xong rồi mới chuyển sang tab của bộ mới, và bộ mới SHALL còn sau khi tải lại trang.

2.12 WHEN một bộ quy tắc được lưu hoặc khôi phục THEN máy chủ SHALL ghi một phiên bản vào lịch sử (người lưu, thời điểm, số phiên bản, toàn bộ nội dung bộ quy tắc), `GET /api/v4/rules/history` SHALL trả lịch sử này thay cho lỗi 503, và nút Khôi phục SHALL dùng được trên các phiên bản này sau khi tải lại trang và sau khi khởi động lại API; số phiên bản giữ lại theo QĐ-09.

#### C. Gán MST & HQ

2.13 WHEN người có quyền (`mstEdit` hoặc `accountManage`) lưu bảng Gán MST (kể cả sau khi import Excel) THEN hệ thống SHALL ghi qua thao tác ghi mới của API v4 `/api/v4/mst-assignments`, chỉ báo "Lưu thành công!" sau khi máy chủ xác nhận, và khi đọc lại SHALL trả đúng từng dòng đã lưu (MST, công ty, người phụ trách nhập, người phụ trách xuất, tổ, hiệu lực từ ngày, hiệu lực đến ngày, trạng thái); chỉ các dòng người dùng thêm, sửa hoặc xóa SHALL bị thay đổi, dòng không đụng tới (kể cả dòng người khác vừa lưu) SHALL không bị ghi đè bằng bản cũ; tên người phụ trách chưa có trong Tổ đội xử lý theo QĐ-06.

2.14 WHEN người dùng lưu một dòng trong tab Gán MST THEN hệ thống SHALL chờ kết quả máy chủ và hiện đúng thông báo hiện có cho từng trường hợp (thành công; "MST và ngày áp dụng trùng với dòng khác…"; "Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại."; "Không tìm thấy bản ghi gốc…"; "Không có thay đổi mới để lưu."), và dòng chỉ chuyển sang trạng thái đã lưu khi máy chủ xác nhận.

2.15 WHEN bảng Gán MST có cột Đại lý HQ và người dùng lưu THEN hệ thống SHALL lưu cả gán MST và Đại lý HQ (Đại lý HQ qua `/api/v4/hq-agencies` hiện có); nếu một phần lỗi, hệ thống SHALL báo rõ phần nào đã lưu và phần nào chưa, và SHALL không báo "Lưu thành công!".

2.16 WHEN người dùng lưu Tổ đội có thay đổi làm đổi gán MST THEN hệ thống SHALL lưu phần đồng bộ MST và chờ máy chủ xác nhận trước khi báo đã lưu và đồng bộ; nếu Tổ đội lưu được mà đồng bộ MST lỗi, hệ thống SHALL báo rõ "Tổ đội đã lưu nhưng chưa đồng bộ được gán MST" kèm lý do; quyền cho phần đồng bộ theo QĐ-05.

2.17 WHEN người dùng lưu Đại lý HQ làm đổi tên công ty của một MST đã gán THEN hệ thống SHALL lưu tên công ty mới vào gán MST qua API v4, rồi chạy tiếp bước cập nhật Đại lý HQ trên tờ khai, và SHALL báo rõ bước nào lỗi nếu có.

2.18 WHEN một thay đổi gán MST được lưu THEN máy chủ SHALL ghi lịch sử cho từng trường đang theo dõi (người phụ trách nhập, người phụ trách xuất, hiệu lực từ ngày, hiệu lực đến ngày) với loại tạo, sửa hoặc xóa, giá trị cũ, giá trị mới, người thực hiện, thời điểm, và lịch sử này SHALL đọc lại được qua GET sau khi tải lại trang và sau khi khởi động lại API, hiện ở tab Gán MST và trang Tổ đội như hiện tại (tối đa 500 dòng gần nhất).

2.19 WHEN người dùng lưu Tổ đội mà không đổi tên hay tổ của ai THEN gán MST SHALL vẫn trả đúng người phụ trách và tổ như trước khi lưu, và phiếu điểm KPI SHALL giữ nguyên tên nhân viên và tên tổ; lưu Tổ đội SHALL không làm rỗng tham chiếu nào từ gán MST.

2.20 WHEN lưu gán MST thành công (bảng, từng dòng, đồng bộ từ Tổ đội hoặc từ Đại lý HQ) THEN hệ thống SHALL chỉ thêm hoặc sửa Đại lý HQ của đúng các MST có giá trị Đại lý HQ thay đổi; Đại lý HQ của mọi MST khác (kể cả MST chưa có trong bảng Gán MST) SHALL giữ nguyên; một lần bấm lưu SHALL không kích hoạt lưu lặp giữa gán MST và Đại lý HQ.

#### D. Cấu hình cột tab Danh sách

2.21 WHEN người dùng áp dụng cấu hình ẩn hoặc hiện cột, hoặc khôi phục mặc định THEN hệ thống SHALL lưu cấu hình cột vào nơi lưu theo QĐ-07 (khuyến nghị: máy chủ, theo từng tài khoản) qua API v4, chỉ báo thành công sau khi lưu được xác nhận; cấu hình SHALL còn sau khi tải lại trang, sau khi khởi động lại API và khi cùng tài khoản đăng nhập trên máy khác; tài khoản khác SHALL không bị ảnh hưởng.

2.22 WHEN người dùng thả chuột sau khi kéo đổi độ rộng cột THEN hệ thống SHALL lưu độ rộng và chờ kết quả; nếu lỗi, hệ thống SHALL hiện thông báo "Không thể lưu chiều rộng cột. Vui lòng thử lại." và giữ độ rộng trên màn hình trong phiên, không sinh unhandled rejection.

2.23 WHEN tải lại trang THEN hệ thống SHALL trả cấu hình cột đã lưu của tài khoản đang đăng nhập; tài khoản chưa lưu lần nào SHALL thấy cấu hình mặc định hiện tại.

#### E. Chung cho bốn nhóm

2.24 WHEN một thao tác lưu ở bốn nhóm thất bại THEN bộ nhớ đệm SHALL không giữ giá trị chưa lưu như đã lưu: danh sách và trạng thái hiển thị theo dữ liệu máy chủ đã xác nhận, còn nội dung người dùng đang nhập (biểu mẫu phiếu KPI, bản nháp quy tắc, dòng MST đang sửa, bản nháp cấu hình cột) SHALL được giữ nguyên để sửa và lưu lại.

2.25 WHEN API v4 chạy chế độ SQLite dự phòng THEN mỗi thao tác lưu ở bốn nhóm SHALL hoặc ghi bền vững như ở PostgreSQL, hoặc trả lỗi tiếng Việt rõ ràng rằng chế độ này chưa hỗ trợ; SHALL không báo thành công giả.

2.26 WHEN máy chủ từ chối hoặc gặp lỗi (403 thiếu quyền, 400 dữ liệu sai, 404 không tìm thấy, 409 bị người khác sửa trước, lỗi 5xx, mất mạng) THEN giao diện SHALL hiện thông báo tiếng Việt cụ thể (ví dụ "Bạn không có quyền …", "… đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.") và SHALL không hiện thông báo thành công.

2.27 WHEN người dùng chạy bất kỳ thao tác lưu nào ở bốn nhóm THEN trình duyệt SHALL không gửi `PUT /api/v4/shared-sync/storage/` cho các khóa `kpi_adjustments_v1`, `kpi_rules_v2`, `mst_rows_v2`, `mst_history_v1`, `ui_layout_config_v1`, và SHALL không sinh unhandled rejection.

2.28 WHEN API v4 xác nhận một thao tác lưu THEN `GET /api/v4/shared-sync/storage/<khóa>` và dữ liệu bootstrap (dữ liệu tải lúc mở trang) SHALL trả ngay giá trị mới, để các màn khác (Báo cáo, Tính KPI, Nhập liệu) dùng dữ liệu mới.

2.29 WHEN một lệnh ghi thất bại giữa chừng ở máy chủ THEN dữ liệu đang có SHALL còn nguyên (ghi trọn vẹn hoặc không ghi gì), ví dụ không mất bộ quy tắc nào khi lỗi xảy ra lúc đang ghi danh sách bộ quy tắc.

2.30 WHEN triển khai nơi ghi mới THEN dữ liệu đang đọc được qua GET hiện tại SHALL giữ nguyên: phiếu trong `kpi_adjustments`, bộ quy tắc trong `kpi_rule_sets`, gán MST trong `mst_assignments`, sự kiện trong `mst_assignment_events`; khi `kpi_rule_sets` còn trống, lần lưu đầu SHALL lưu cả bộ quy tắc mặc định mà người dùng đang thấy cùng thay đổi của họ; số dòng trước và sau triển khai SHALL khớp, trừ dòng người dùng chủ động thêm hoặc xóa.

2.31 WHEN máy chủ nhận một thao tác ghi ở bốn nhóm THEN máy chủ SHALL kiểm quyền theo bảng "Quyền dùng cho từng màn", thiếu quyền trả 403 kèm thông báo tiếng Việt, và SHALL không dựa vào việc giao diện đã ẩn nút.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN người dùng mở các trang Điểm KPI +/-, Quy tắc KPI, Gán MST & HQ, Tổ đội, Nhập liệu tờ khai, Báo cáo THEN hệ thống SHALL CONTINUE TO đọc dữ liệu qua bootstrap và `GET /api/v4/shared-sync/storage/<khóa>` với cùng tên khóa và cùng định dạng dữ liệu như hiện tại.

3.2 WHEN người dùng lưu Tổ đội hoặc ghim mục ở Command Center THEN hệ thống SHALL CONTINUE TO ghi qua `PUT /api/v4/shared-sync/storage/team_roster_v1` và `kpi_command_center_pins_v1` như hiện tại.

3.3 WHEN có lệnh ghi `decl_rows_v1` hoặc `import_logs_v1` qua shared-sync THEN máy chủ SHALL CONTINUE TO từ chối (các test chặn của spec `import-area-redesign` vẫn qua).

3.4 WHEN người có quyền duyệt đổi cài đặt Điểm KPI +/- (duyệt tự động, giá trị mặc định theo loại) THEN hệ thống SHALL CONTINUE TO lưu qua `PUT /api/v4/kpi-adjustments/settings`.

3.5 WHEN duyệt tự động đang bật và người tạo phiếu không có quyền duyệt THEN hệ thống SHALL CONTINUE TO tự duyệt phiếu mới, ghi người duyệt là người đã bật duyệt tự động, và thêm lịch sử "Duyệt tự động…".

3.6 WHEN tạo hoặc sửa phiếu điểm KPI THEN hệ thống SHALL CONTINUE TO tính tổng điểm bằng số lượng nhân điểm đơn vị cộng số lượng thêm nhân điểm thêm, chỉ cho người có `adjustOverridePoints` ghi đè tổng điểm, và giới hạn tổng điểm trong khoảng -10000 đến 10000.

3.7 WHEN tính KPI theo tháng và lập báo cáo THEN hệ thống SHALL CONTINUE TO chỉ cộng các phiếu ở trạng thái "Đã duyệt".

3.8 WHEN thao tác bị chặn ngay ở giao diện (thiếu quyền, dữ liệu chưa hợp lệ, không có thay đổi, người dùng bấm Hủy ở hộp xác nhận xóa hoặc khôi phục) THEN hệ thống SHALL CONTINUE TO chặn trước khi gửi, với cùng thông báo như hiện tại, và không gửi lệnh nào tới máy chủ.

3.9 WHEN làm việc với Quy tắc KPI THEN hệ thống SHALL CONTINUE TO không cho xóa bộ cuối cùng ("Không thể xóa bộ quy tắc cuối cùng."), tăng số phiên bản thêm 1 mỗi lần lưu, giữ nguyên xuất JSON bộ hiện tại, xuất toàn bộ ra file sao lưu, và chạy thử quy tắc trên dữ liệu.

3.10 WHEN người dùng chọn "Tính lại KPI từ ngày" khi lưu quy tắc THEN hệ thống SHALL CONTINUE TO làm theo QĐ-04 của spec `import-area-redesign` (chỉ cập nhật bộ nhớ đệm, không ghi tờ khai lên máy chủ).

3.11 WHEN làm việc với bảng Gán MST THEN hệ thống SHALL CONTINUE TO: nhận diện một dòng bằng MST cùng hiệu lực từ ngày và đến ngày; chặn hai dòng trùng khóa đó; tự đặt trạng thái "Đã gán nhân viên" khi có đủ hai người phụ trách và "Chưa gán nhân viên" khi thiếu; chuẩn hóa MST chỉ giữ chữ số; hỏi xác nhận khi có MST nghi sai trước khi lưu; đọc file Excel, xem trước và đánh dấu dòng mới import như hiện tại.

3.12 WHEN hệ thống tra người phụ trách của một MST tại một ngày (cho tờ khai và KPI) THEN hệ thống SHALL CONTINUE TO chọn đúng dòng có hiệu lực tại ngày đó như hiện tại.

3.13 WHEN người dùng lưu trên trang Đại lý HQ THEN hệ thống SHALL CONTINUE TO thêm, sửa, xóa Đại lý HQ qua `POST` và `DELETE /api/v4/hq-agencies`, đọc lịch sử qua `/api/v4/hq-agencies/history`, và cập nhật Đại lý HQ trên tờ khai qua `PATCH /api/v4/shared-sync/declarations` theo lô.

3.14 WHEN người dùng cấu hình cột tab Danh sách THEN hệ thống SHALL CONTINUE TO giữ ít nhất một cột dữ liệu ("Cần giữ lại ít nhất một cột dữ liệu hiển thị."), chỉ cho admin đổi hiển thị cột Trạng thái, Lịch sử, Cập nhật ("Chỉ tài khoản admin mới được thay đổi hiển thị của mục này."), khi khôi phục mặc định thì ẩn cột Lịch sử, Cập nhật, Trạng thái và xóa độ rộng đã chỉnh, và giới hạn độ rộng cột như hiện tại.

3.15 WHEN API v4 chạy chế độ SQLite dự phòng và người dùng chỉ đọc dữ liệu THEN hệ thống SHALL CONTINUE TO đọc như hiện tại.

### Bug Condition và thuộc tính kiểm tra

Kiểu dữ liệu đầu vào: một thao tác lưu do người dùng bấm.

```pascal
TYPE SaveAction = RECORD
  group      : {ADJUSTMENT, RULES, MST, COLUMN_LAYOUT}
  op         : thao tác ghi của nhóm (tạo, sửa, duyệt, từ chối, xóa, đặt mặc định,
               khôi phục, import, đồng bộ từ Tổ đội, đồng bộ từ Đại lý HQ, đổi cột, đổi độ rộng)
  actor      : tài khoản đang đăng nhập
  payload    : dữ liệu người dùng nhập
  runtime    : {V4_POSTGRES, V4_SQLITE}
END RECORD

FUNCTION isBugCondition(X)
  INPUT: X of type SaveAction
  OUTPUT: boolean

  // Lỗi xảy ra với mọi thao tác ghi của bốn nhóm đã qua kiểm tra ở giao diện
  RETURN X.group IN {ADJUSTMENT, RULES, MST, COLUMN_LAYOUT}
     AND X.op IN WRITE_OPS(X.group)
     AND uiAllows(X.actor, X.op)            // giao diện không chặn vì thiếu quyền
     AND passesClientValidation(X.payload)  // giao diện không chặn vì dữ liệu sai
     AND X.runtime IN {V4_POSTGRES, V4_SQLITE}
END FUNCTION
```

```pascal
// Property: Fix Checking - lưu bền vững, chỉ báo thành công khi máy chủ xác nhận
FOR ALL X WHERE isBugCondition(X) DO
  before ← persistedState(X.group)
  ui     ← F'(X)
  IF serverAccepted(X) THEN
    ASSERT ui.successShownAfter(serverConfirmation)
    ASSERT readAfterReload(X.group)     = expectedState(before, X)
    ASSERT readAfterApiRestart(X.group) = expectedState(before, X)
    ASSERT historyRecorded(X)           // lịch sử MST, phiên bản quy tắc, lịch sử phiếu KPI
    ASSERT untouchedRowsUnchanged(before, X)  // dòng MST, Đại lý HQ, tham chiếu Tổ đội không liên quan
  ELSE
    ASSERT NOT ui.successShown AND ui.errorMessageVi <> ""
    ASSERT userDraftKept(X)
    ASSERT persistedState(X.group) = before
  END IF
  ASSERT NOT sentRequest(PUT, "/api/v4/shared-sync/storage/" + k)
         FOR k IN {kpi_adjustments_v1, kpi_rules_v2, mst_rows_v2, mst_history_v1, ui_layout_config_v1}
  ASSERT noUnhandledRejection()
END FOR
```

```pascal
// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)
END FOR
```

`NOT isBugCondition(X)` gồm: mọi thao tác chỉ đọc; thao tác ghi các khóa khác (`team_roster_v1`, `kpi_command_center_pins_v1`, cài đặt Điểm KPI +/-, Đại lý HQ trên trang Đại lý HQ, tờ khai); thao tác bị giao diện chặn vì thiếu quyền, dữ liệu sai hoặc người dùng hủy.

```pascal
// Property: Giữ dữ liệu đang có khi triển khai
FOR ALL k IN {kpi_adjustments_v1, kpi_rules_v2, mst_rows_v2} DO
  ASSERT GET_after_deploy(k) = GET_before_deploy(k)
END FOR
```

- **F**: luồng hiện tại (ghi bằng `PUT /api/v4/shared-sync/storage/<khóa>`, không chờ kết quả, cache ghi trước và không hoàn lại).
- **F'**: luồng đã sửa (ghi qua API v4 theo miền, chờ xác nhận, cache chỉ cập nhật sau khi máy chủ xác nhận).

### Counterexample (bằng chứng tái hiện)

- Quy tắc KPI (đã kiểm trên stack test): đổi "Áp dụng từ ngày" sang `2099-12-31`, Lưu, thấy "Đã lưu bộ quy tắc Rule v2.", PUT 404, tải lại thì ngày áp dụng rỗng. Kỳ vọng: tải lại vẫn là 31/12/2099.
- Năm khóa `kpi_adjustments_v1`, `kpi_rules_v2`, `mst_rows_v2`, `mst_history_v1`, `ui_layout_config_v1`: PUT lại đúng giá trị đang có đều trả 404 (`.cutover/probe-shared-sync-keys.mjs`). Kỳ vọng: không còn lệnh PUT này; thao tác lưu tương ứng đi qua API v4 và trả thành công.
- Lưu một dòng Gán MST (theo mã nguồn): luôn hiện "Không thể lưu dòng này. Vui lòng thử lại sau." vì không chờ kết quả. Kỳ vọng: hiện đúng kết quả của máy chủ.

## Quyết định cần chốt

Lan chỉ cần chọn các điểm nghiệp vụ dưới đây. Nếu Lan không chỉ đạo khác, design và tasks làm theo phương án **khuyến nghị**.

| Mã | Câu hỏi | Phương án | Khuyến nghị |
|---|---|---|---|
| QĐ-01 | Xóa phiếu điểm KPI là xóa hẳn hay xóa mềm? | (A) Xóa mềm: phiếu biến mất khỏi danh sách và không tính vào KPI, nhưng máy chủ giữ lại bản ghi cùng người xóa và thời điểm xóa. (B) Xóa hẳn như giao diện cũ. (C) Không cho xóa phiếu đã duyệt; chỉ xóa hẳn phiếu đang chờ duyệt hoặc đã từ chối. | **(A)**: phiếu đã duyệt từng làm đổi KPI, cần giữ dấu vết khi có thắc mắc. Màn xem và khôi phục phiếu đã xóa để bead sau. |
| QĐ-02 | Ai được xóa phiếu? | (A) Người tạo xóa được phiếu của mình khi còn "Chờ duyệt"; người có quyền duyệt (`adjustApprove`) xóa được mọi phiếu. (B) Giữ như cũ: ai có quyền gửi (`adjustSubmit`) hoặc duyệt đều xóa được mọi phiếu. (C) Chỉ người có quyền duyệt. | **(A)**: nhân viên sửa được sai sót của mình, nhưng không xóa được phiếu của người khác hoặc phiếu đã duyệt. |
| QĐ-03 | Có cho tự duyệt hoặc tự từ chối phiếu do chính mình tạo? Máy chủ đã chặn, giao diện cũ thì cho phép. | (A) Chặn: cần người khác duyệt, hoặc dùng duyệt tự động. (B) Cho phép như giao diện cũ. | **(A)**: người tạo khác người duyệt là nguyên tắc kiểm soát thông thường; máy chủ đã làm sẵn. |
| QĐ-04 | Lưu lý do từ chối ở đâu? | (A) Lưu trong lịch sử của phiếu (hành động từ chối kèm lý do), ghi chú gốc của người tạo giữ nguyên, giống giao diện cũ. (B) Thêm trường "Lý do từ chối" riêng, hiện cả ở danh sách. (C) Ghi đè vào ghi chú như API hiện tại. | **(A)**: giữ đúng cách hiển thị cũ, không mất ghi chú của người tạo. |
| QĐ-05 | Khi lưu Tổ đội kéo theo đồng bộ gán MST, người lưu cần quyền nào? | (A) Chỉ cần quyền Tổ đội (`teamsEdit` hoặc `accountManage`); máy chủ tự đồng bộ gán MST trong cùng thao tác. (B) Cần thêm quyền Gán MST (`mstEdit`); thiếu thì Tổ đội vẫn lưu nhưng báo chưa đồng bộ MST. | **(A)**: đồng bộ là hệ quả tự động của việc đổi Tổ đội; các vai trò có quyền Tổ đội hiện đều có quyền Gán MST. |
| QĐ-06 | Tên người phụ trách trên dòng MST (nhập tay hoặc từ file Excel) chưa có trong Tổ đội thì sao? | (A) Vẫn lưu đúng tên đã nhập, như hiện tại. (B) Chặn lưu dòng đó và liệt kê các tên chưa có trong Tổ đội. | **(A)**: không mất dữ liệu import; tên khớp Tổ đội vẫn đi theo khi Tổ đội đổi tên. |
| QĐ-07 | Lưu cấu hình cột tab Danh sách ở đâu? | (A) Máy chủ, riêng cho từng tài khoản: theo người, giống nhau trên mọi máy, còn khi xóa dữ liệu trình duyệt. (B) `localStorage` của trình duyệt, riêng cho từng tài khoản (như bộ lọc Điểm KPI ở `cng-2bc`): làm nhanh, không cần API mới, nhưng mỗi máy một cấu hình và mất khi xóa dữ liệu trình duyệt. (C) Máy chủ, dùng chung cho mọi người: một người đổi thì mọi người đổi theo. | **(A)** |
| QĐ-08 | Với QĐ-07 (A), cột Trạng thái, Lịch sử, Cập nhật (chỉ admin được đổi hiển thị) hiện thế nào cho người không phải admin? | (A) Theo mặc định (đang ẩn), như trên v4 hiện nay. (B) Admin đặt một cấu hình chung cho ba cột này, áp cho mọi người. | **(A)**: đơn giản, không đổi điều người dùng đang thấy. Chọn (B) nếu Lan muốn nhân viên thấy cột Lịch sử. |
| QĐ-09 | Giữ bao nhiêu phiên bản lịch sử quy tắc KPI ở máy chủ? | (A) Giữ toàn bộ; màn hình hiện 20 bản gần nhất như hiện tại. (B) Chỉ giữ 20 bản gần nhất. | **(A)**: dữ liệu nhỏ, giữ đủ để tra lại KPI tháng cũ. |
