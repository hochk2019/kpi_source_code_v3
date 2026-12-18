# slip-type-catalog — Yêu cầu

Bead: `cng-uiyo`. Nhánh `feat/system-redesign-2026`. Chủ sản phẩm: Lan (không kỹ thuật). Mở 2026-12-17.

## 0. Từ vựng

| Từ | Nghĩa |
|---|---|
| loại phiếu | một dòng trong danh mục (ví dụ "Huỷ tờ khai · Do lỗi nhân viên"), khoá bền `key` |
| nhóm | nhóm loại phiếu (Huỷ tờ khai, Sửa tờ khai, Hỗ trợ, Hoàn thuế, Thái độ, hoặc nhóm tự tạo) |
| danh mục | toàn bộ nhóm + loại phiếu + mức điểm, có số phiên bản |
| loại hệ thống | 16 loại có sẵn (key cũ: `cancel_staff`…), có xử lý riêng trong mã |
| loại tự tạo | loại do người dùng thêm, key `custom-<uuid>` |
| ngừng dùng | `status = 'archived'`: không còn trong form thêm phiếu; phiếu cũ, báo cáo, lọc, Excel vẫn hiện |
| phiên bản | một lần lưu danh mục: số tăng dần, người lưu, giờ, ghi chú, danh sách thay đổi, ảnh chụp toàn bộ danh mục |

## 1. Phát hiện (2026-12-17)

- F1. 16 loại phiếu viết cứng trong `packages/domain/src/slipPoints.js` (`RAW_GROUPS`) + `packages/domain/src/kpiAdjustments.js` (`KPI_ADJUSTMENT_CATEGORY_CONFIG`, `ADJUSTMENT_FAULT_BY_CATEGORY`, `GROUP_REGISTRY`). Chỉ mức điểm lưu được (`config_documents.kpi_adjustment_settings_v1.categories`, sửa qua `PUT /api/v4/kpi-adjustments/settings`, hộp thoại `src/components/point-slips/dialogs/RatesDialog.jsx`).
- F2. Xử lý riêng theo loại: nhóm Huỷ/Sửa bắt buộc chọn tờ khai (`needsDeclaration`); `cancel_staff` trừ thêm điểm KPI của tờ (`declarationPoints`, spec ecus-import-overhaul §11.2); giấy phép ZB02/ZB03/ZB99 (`license_support` + `licenseCode`); `support_misc` bắt buộc ghi chú + chế độ fixed/dynamic; `tax_refund_customer` có điểm thêm mỗi tờ bổ sung; nhóm Thái độ chấm mức −10…+10 (`GRADE_CATEGORIES`, hộp thoại chấm cả tổ); báo cáo thống kê dùng phân loại lỗi (`ADJUSTMENT_FAULT_BY_CATEGORY`).
- F3. Nơi đọc danh mục (phải đi qua danh mục mới): máy chủ `slipRules.ts`, `slipViews.ts`, `slipImport.ts`, `kpiAdjustmentsService.ts`, `server-v4/src/app/build-v4-app.ts:187`; domain `reportingLegacyMath.js:1221,1295`, `kpiAdjustments.js` (`resolveAdjustmentGroup`); giao diện `SlipFormPanel.jsx`, `SlipToolbar.jsx`, `dialogs/GradeTeamDialog.jsx`, `model/slipView.js`, `model/urlState.js`, `src/components/reporting/adjustments/adjustmentsStats.js`, `src/lib/kpiAdjustments/{entries,settings}.js`.
- F4. Phiếu lưu `category` (+ `license_code`) chứ không lưu tên ⇒ đổi tên hiện ở mọi nơi tự nhiên. Nhập Excel nhận loại theo tên đầy đủ "Nhóm (tên)" hoặc key.
- F5. Quyền: `adjustSubmit`, `adjustApprove` (Trưởng nhóm, Quản lý, Quản trị viên), `adjustOverridePoints` (Quản lý, Quản trị viên) trong `packages/domain/src/accountRoles.js`; người duyệt hiện sửa được mức điểm.
- F6. Kho thử: 13 phiếu đang hiệu lực (Hỗ trợ khác 12, Sửa tờ khai do lỗi nhân viên 1).

## 2. Quyết định

Của Lan (2026-12-17):
- **L1.** Bố cục hướng A (khung trượt bên phải, theo nhóm) — nhưng phải gọn gàng, đều, đẹp, đơn giản, dễ dùng. Bản mẫu duyệt: `mockup.html` (hướng A); bố cục chốt ở `design.md` §5 thắng bản mẫu khi khác nhau.
- **L2.** Quyền mới "Quản lý danh mục phiếu điểm" (`adjustManageTypes`); mặc định Quản lý + Quản trị viên có; Trưởng nhóm (người duyệt) chỉ sửa mức điểm như nay; Nhân viên chỉ xem.
- **L3.** Đổi tên ⇒ tên mới hiện ở MỌI nơi (phiếu cũ, báo cáo, bộ lọc, Excel xuất); tên cũ còn trong lịch sử phiên bản.
- **L4.** Loại tự tạo chỉ kiểu "Theo số lần" + tuỳ chọn: bắt buộc chọn tờ khai, phân loại lỗi (không / lỗi nhân viên / lỗi khách hàng), bắt buộc ghi chú.
- **L5.** Loại đã có phiếu không xoá được, chỉ Ngừng dùng; loại chưa có phiếu (và không phải loại hệ thống) xoá hẳn được.
- **L6.** Lịch sử phiên bản có "Khôi phục phiên bản này" (tạo phiên bản mới, không xoá lịch sử).

Kỹ thuật (phiên chính chọn):
- **T1.** Loại hệ thống: đổi tên, đổi điểm, ngừng dùng/dùng lại; KHÔNG đổi nhóm, cách tính, đặc tính; KHÔNG xoá hẳn.
- **T2.** Danh mục lưu ở `config_documents.kpi_slip_catalog_v1`; phiên bản lưu ở bảng mới `kpi_slip_catalog_versions` (migration 031). Lần đầu đọc mà chưa có danh mục ⇒ tự tạo phiên bản 1 từ 16 loại hệ thống + mức điểm đang lưu trong `kpi_adjustment_settings_v1`, người lưu `Hệ thống`, ghi chú `Khởi tạo từ danh mục hiện có`.
- **T3.** Một lớp domain mới `packages/domain/src/slipCatalog.js` là nơi DUY NHẤT trả lời "loại này tên gì, nhóm gì, tính thế nào, đặc tính gì"; mọi nơi ở F3 đi qua nó; không truyền danh mục ⇒ dùng danh mục mặc định (16 loại hệ thống) để đường cũ không gãy.
- **T4.** Lưu danh mục có kiểm tra phiên bản gốc (`baseVersion`) — lệch ⇒ 409 `catalog_conflict` (hai người sửa cùng lúc).
- **T5.** Đổi tên tự thêm tên cũ vào `aliases` của loại đó để file Excel cũ vẫn nhập được.
- **T6.** Thay đổi mức điểm chỉ áp cho phiếu tạo/sửa sau khi lưu (như hiện nay).
- **T7.** Mặc định quyền mới cho tài khoản đã có: theo mẫu vai trò (Quản lý, Quản trị viên = có); tài khoản có quyền tuỳ chỉnh giữ nguyên các quyền khác.

## 3. Yêu cầu

- R1. Người có `adjustManageTypes` đổi tên loại/nhóm, thêm loại/nhóm, đổi thứ tự, sửa đặc tính loại tự tạo, ngừng dùng/dùng lại, xoá (theo L5/T1), đổi mức điểm.
- R2. Người chỉ có `adjustApprove` đổi được mức điểm, không thấy nút đổi tên/thêm/xoá; Nhân viên chỉ xem.
- R3. Tên mới hiện ở form thêm phiếu, bảng phiếu, bộ lọc, chi tiết phiếu, tab Điểm KPI của tờ khai, báo cáo, file Excel xuất.
- R4. Loại ngừng dùng không xuất hiện trong form thêm phiếu, vẫn lọc được và vẫn hiện đúng tên trên phiếu cũ/báo cáo.
- R5. Loại tự tạo tính điểm = mức × số lần; đặc tính hoạt động đúng như loại hệ thống tương ứng (bắt buộc tờ khai, bắt buộc ghi chú, phân loại lỗi trong thống kê báo cáo).
- R6. Mỗi lần lưu tạo một phiên bản có danh sách thay đổi bằng câu tiếng Việt; xem lại được; khôi phục được.
- R7. Không mất dữ liệu: phiếu cũ, điểm cũ, báo cáo cũ giữ nguyên số.
