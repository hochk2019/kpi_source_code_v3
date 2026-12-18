# slip-type-catalog — Việc

Đọc theo thứ tự: `AGENTS.md` → `requirements.md` → `design.md` → file này → `progress.md` → mở `mockup.html` (hướng A) để thấy tinh thần, nhưng bố cục chốt là `design.md` §5.
Xung đột: `AGENTS.md` thắng, rồi tới spec này.

## Luật cho mọi lô

- Chỉ sửa file trong "Phạm vi" của lô mình. Hai lô chạy song song KHÔNG chung file.
- KHÔNG commit, push, `git stash`/`reset`/`worktree`/`clean`. So bản gốc bằng `git show HEAD:<file>`.
- KHÔNG kết nối PostgreSQL/ECUS thật, KHÔNG chạy `.cutover/*`, KHÔNG bật/tắt máy chủ, KHÔNG chạy full suite, KHÔNG build, KHÔNG Playwright.
- Chạy vitest từng file trong PowerShell/cmd: máy chủ `pnpm exec vitest run <file> --environment node --maxWorkers=2`; giao diện `pnpm exec vitest run <file> --maxWorkers=2`. Không bao giờ gọi `vitest run` không kèm file.
- TDD: mỗi dòng bảng test viết test trước, thấy ĐỎ đúng lý do, rồi mới viết mã. Kỳ vọng lấy từ spec, không tính bằng mã đang test.
- Không thêm dependency, không refactor ngoài việc. Trước khi sửa/xoá hàm: liệt kê 100% nơi gọi + test gọi/mock (grep), cập nhật hết.
- Câu chữ người dùng thấy chép nguyên văn từ `design.md`. Thiếu câu ⇒ dừng, ghi báo cáo.
- Mã nguồn mâu thuẫn spec ⇒ dừng mục đó, ghi báo cáo, không ứng biến.
- KHÔNG sửa `task.md`, `docs/`, `.beads/`, `.kiro/`, `AGENTS.md`.
- Báo cáo tiếng Việt vào file ghi trong lời nhắc: file đã đổi; quyết định kỹ thuật tự chọn; lệnh kiểm chứng + 3 dòng cuối output; lệch spec / việc dở / rủi ro.

## Lô S — máy chủ + domain (design §1–§4, §5.6 phần dữ liệu)

Phạm vi: `packages/domain/src/**` (kèm `.d.ts`), `packages/backend-shared/src/**` (chỉ khi một nơi đọc danh mục nằm ở đó), `server-v4/src/**`, `tests/server-v4/**`, test domain trong `tests/` (file mới `tests/slipCatalog.test.js` và test domain hiện có của `kpiAdjustments`/`slipPoints`/`reportingLegacyMath`). Không được: `src/**`.

Bước: (1) `packages/domain/src/slipCatalog.js` (+ `.d.ts`): `buildDefaultSlipCatalog(settings)`, `normalizeSlipCatalog(doc)`, `validateSlipCatalog(before, after, { usageByKey })` (ném lỗi có `code`/`field`/`message` của §1.1), `diffSlipCatalog(before, after)`, `restoreSlipCatalog(current, snapshot, { usageByKey })`, `slipTypeOf(catalog, key)`, `slipTypeByCategory(catalog, category, licenseCode)`, `slipFullLabel(catalog, type)`, `slipFaultOf(catalog, category)`, `formatSlipPoints(n)` (vi-VN có dấu, "−"). (2) quyền `adjustManageTypes`. (3) migration 031 + kho PostgreSQL/SQLite + giao dịch. (4) 5 route §3. (5) chuyển mọi nơi đọc ở `requirements.md` F3 phía máy chủ/domain sang danh mục (truyền danh mục vào; không truyền ⇒ danh mục mặc định). (6) `PUT /settings` categories ⇒ 410.

| # | Kịch bản | Kỳ vọng |
|---|---|---|
| S1 | `buildDefaultSlipCatalog({})` | 5 nhóm theo thứ tự `cancel, correction, support, tax, attitude`; 16 loại; `cancel_staff`: `unit −1.5`, `fault 'staff'`, `needsDeclaration true`, `deductDeclarationPoints true`, `system true`, `status 'active'`; `teamwork`: `kind 'grade'`, `unit null` |
| S2 | `buildDefaultSlipCatalog({ categories: { support_fixed: { defaultUnit: 7.25 }, license_support: { licensePoints: { ZB02: 3 } } } })` | `support_fixed.unit 7.25`, `license_zb02.unit 3` |
| S3 | `slipFullLabel` của `cancel_staff`; của `teamwork` | `Huỷ tờ khai (do lỗi nhân viên)`; `Tinh thần hoạt động nhóm` |
| S4 | diff: `support_misc` đổi tên `Hỗ trợ khác` → `Hỗ trợ việc khác` | `['Đổi tên: Hỗ trợ · Hỗ trợ khác → Hỗ trợ việc khác']` |
| S5 | diff: `cancel_staff` −1.5 → −2 | `['Mức: Huỷ tờ khai · Do lỗi nhân viên −1,5 → −2']` |
| S6 | diff: thêm loại tự tạo nhóm `support` tên `Đào tạo nhân viên mới` điểm 1 | `['Thêm: Hỗ trợ · Đào tạo nhân viên mới (+1 mỗi lần)']` |
| S7 | diff: `license_zb99` → archived | `['Ngừng dùng: Hỗ trợ · Xin giấy phép khác']` |
| S8 | diff: thêm nhóm `Đào tạo` + đổi mức `support_dynamic` 0.25 → 0.3 | `['Thêm nhóm: Đào tạo', 'Mức: Hỗ trợ · Thông quan luồng vàng, đỏ +0,25 → +0,3']` |
| S9 | validate: `cancel_staff.needsDeclaration = false` | lỗi `system_type_locked` |
| S10 | validate: thêm loại `do lỗi NHÂN viên ` vào nhóm `cancel` | lỗi `duplicate_type_name` |
| S11 | validate: bỏ loại tự tạo có `usage 3` | lỗi `type_in_use`; `usage 0` ⇒ hợp lệ |
| S12 | validate: bỏ nhóm còn loại | `group_not_empty`; bỏ nhóm tự tạo trống ⇒ hợp lệ |
| S13 | validate: `unit 1.234`; `unit −1000.5` | `invalid_unit` cả hai |
| S14 | restore: ảnh chụp thiếu `custom-x` (usage 1) | kết quả có `custom-x` `archived`; 16 loại hệ thống còn đủ |
| S15 | `GET /catalog` lần đầu (kho rỗng) | `version 1`, `savedBy 'Hệ thống'`; `GET /catalog/versions` có v1 ghi chú `Khởi tạo từ danh mục hiện có`; `usage` đúng theo phiếu chưa xoá |
| S16 | Quản lý `PUT` đổi tên `support_misc` | 200, `version 2`, `changes` như S4; `GET /page` `types` có tên mới |
| S17 | Trưởng nhóm (chỉ `adjustApprove`) `PUT` đổi mức; `PUT` đổi tên | 200; 403 `forbidden_manage` |
| S18 | Nhân viên `PUT` | 403 |
| S19 | `baseVersion` cũ | 409 `catalog_conflict` |
| S20 | `PUT` không đổi gì | 400 `no_changes` |
| S21 | tạo phiếu loại tự tạo điểm 1, số lượng 2 | `totalPoints 2`; đặc tính `needsDeclaration` không gắn tờ ⇒ 400 `reference_required`; `noteRequired` không ghi chú ⇒ 400 `note_required` |
| S22 | tạo phiếu loại `archived` | 400 `type_archived`; sửa ghi chú phiếu cũ của loại đó ⇒ 200 |
| S23 | đổi tên `Hỗ trợ khác` rồi nhập Excel dòng loại `Hỗ trợ (hỗ trợ khác)` | nhận đúng `support_misc` (qua `aliases`) |
| S24 | đổi mức `license_zb02` 2 → 3, tạo phiếu ZB02 số lượng 1 | `totalPoints 3` |
| S25 | khôi phục v1 sau khi thêm loại tự tạo đã có 1 phiếu | phiên bản mới; `changes[0] = 'Khôi phục phiên bản v1'`; loại tự tạo còn, `archived` |
| S26 | báo cáo: nhãn điều chỉnh sau khi đổi tên `support_misc`; thống kê lỗi với loại tự tạo `fault 'staff'` | dùng tên mới; tính vào nhóm lỗi nhân viên |
| S27 | `PUT /settings` có `categories` khi đã có danh mục | 410 `settings_categories_moved`; chỉ `autoApprove` ⇒ 200 |
| S28 | migration 031 chạy 2 lần; kho PG (pool giả) + SQLite ghi/đọc phiên bản | không lỗi; khứ hồi đúng |
| S29 | mẫu quyền | `manager`, `admin` có `adjustManageTypes`; `lead`, `staff` không; `PERMISSION_LABELS.adjustManageTypes = 'Quản lý danh mục phiếu điểm'` |
| S30 | `support_misc` chế độ fixed | điểm như trước thay đổi (10) |

Done when: test đã chạm xanh khi chạy riêng (gồm mọi test hiện có trong `tests/server-v4/` tên chứa `slip`, `djustment`, `migration`, `ccount`, `ermission` và test domain `kpiAdjustments`/`slipPoints`/`reportingLegacyMath`); `typecheck:server-v4`, `typecheck:frontend`, `lint:server-v4` exit 0.
Báo cáo: `.tmp/agent-report-lot-s.tmp.md`.

## Lô U — giao diện (design §4 phần trang Quản trị, §5)

Phạm vi: `src/components/point-slips/**`, `src/components/reporting/adjustments/**`, `src/components/admin/**` (chỉ phần bảng quyền), `src/lib/kpiAdjustments/**`, test giao diện tương ứng trong `tests/`, `tests/helpers/mockApiState.js`. Không được: `server-v4/**`, `packages/**`.
Viết theo hợp đồng API §3 với API giả trong test (lô S làm song song). Cần hàm domain của lô S (`slipFullLabel`, `formatSlipPoints`…) ⇒ KHÔNG chờ: viết hàm hiển thị cục bộ trong `src/components/point-slips/model/` theo đúng §1/§1.2; phiên chính sẽ gộp sau.

| # | Kịch bản (API giả) | Kỳ vọng |
|---|---|---|
| U1 | menu trang | mục `Danh mục loại phiếu`; bấm mở khung trượt tiêu đề `Danh mục loại phiếu`, dòng phụ `Phiên bản v5 · lưu 14/12/2026 09:30 · Quản trị viên` |
| U2 | danh mục 5 nhóm 16 loại | 5 khối nhóm theo thứ tự; dòng `Do lỗi nhân viên` nhóm Huỷ có nhãn `Cần tờ khai`, `Lỗi nhân viên`, `Trừ điểm tờ khai`, biểu tượng khoá, ô điểm `-1.5`, `mỗi lần`, `4 phiếu`; không có chữ `Theo số lần` |
| U3 | `Tinh thần hoạt động nhóm` | cột điểm `−10 … +10`, đơn vị `theo mức`, không có ô số |
| U4 | người quản lý bấm tên `Hỗ trợ khác`, gõ `Hỗ trợ việc khác`, Enter | thanh lưu `1 thay đổi chưa lưu`; dòng có vạch trái accent |
| U5 | Esc khi đang sửa tên | không đổi, 0 thay đổi |
| U6 | đổi tên trùng `Do lỗi khách hàng` trong nhóm Huỷ | lỗi tại chỗ `Tên loại phiếu đã có trong nhóm này.`, không vào nháp |
| U7 | Thêm loại phiếu nhóm Hỗ trợ: tên `Đào tạo nhân viên mới`, điểm 1 | xem trước `Ví dụ: 2 lần ⇒ +2 điểm`; `Thêm vào nháp` ⇒ dòng mới cuối nhóm |
| U8 | Lưu | hộp `Lưu danh mục?` liệt kê đúng câu §1.2 (`Đổi tên: Hỗ trợ · Hỗ trợ khác → Hỗ trợ việc khác`, `Thêm: Hỗ trợ · Đào tạo nhân viên mới (+1 mỗi lần)`); `Lưu phiên bản` gọi `PUT /catalog` với `baseVersion 5`, `note`; toast `Đã lưu phiên bản v6.` |
| U9 | máy chủ trả 409 | câu `Danh mục vừa được người khác lưu. Hãy tải lại để xem bản mới nhất.` + nút `Tải lại danh mục` |
| U10 | menu dòng loại hệ thống | có `Sửa chi tiết`, `Đưa lên`, `Đưa xuống`, `Ngừng dùng`; KHÔNG có `Xoá`; loại tự tạo 0 phiếu có `Xoá` |
| U11 | nhóm tự tạo trống | có nút `Xoá nhóm`; nhóm có loại/nhóm hệ thống ⇒ không có |
| U12 | vai trò chỉ `canEditPoints` | không có nút thêm/đổi tên/menu; ô điểm sửa được; dòng giải thích §5.1 thứ hai |
| U13 | vai trò chỉ xem | không ô nhập, không thanh lưu; dòng giải thích §5.1 thứ nhất |
| U14 | tab Lịch sử: 5 phiên bản | thẻ v5 có `Hiện hành`; bấm v3 mở danh sách thay đổi; nút `Khôi phục phiên bản này` trên v3 ⇒ hộp xác nhận đúng câu §5.5; xác nhận gọi `POST /catalog/versions/3/restore`, toast `Đã khôi phục, tạo phiên bản v6.` |
| U15 | đang có nháp | nút khôi phục vô hiệu, mô tả `Lưu hoặc hoàn tác thay đổi trước.` |
| U16 | đóng khung khi có nháp | hỏi `Bỏ các thay đổi chưa lưu?` |
| U17 | tìm `giay phep` | chỉ còn 3 loại giấy phép; tìm `zzz` ⇒ `Không có loại phiếu nào khớp.` |
| U18 | form thêm phiếu với danh mục có loại `archived` và loại tự tạo `needsDeclaration` | loại archived không có; loại tự tạo hiện trong nhóm, bắt buộc chọn tờ khai |
| U19 | bộ lọc loại phiếu | loại archived hiện `Xin giấy phép khác (ngừng dùng)` |
| U20 | thống kê báo cáo với loại tự tạo `fault 'staff'` | tính vào lỗi nhân viên (truyền danh mục) |
| U21 | trang Quản trị bảng quyền | có dòng `Quản lý danh mục phiếu điểm` + mô tả §4 |
| U22 | axe khung trượt (tab Danh mục, Lịch sử) + hộp Thêm loại | 0 vi phạm |

Done when: test đã chạm xanh khi chạy riêng (gồm mọi test hiện có `tests/pointSlips*`, `tests/*djustment*`, `tests/admin*ermission*`); eslint file đã sửa 0 lỗi; `typecheck:frontend` exit 0. Xoá `RatesDialog.jsx` + test riêng của nó nếu không còn nơi dùng (liệt kê trong báo cáo).
Báo cáo: `.tmp/agent-report-lot-u.tmp.md`.

## Nghiệm thu (phiên chính)

- N1. Gộp: thay hàm hiển thị cục bộ của lô U bằng hàm domain của lô S nếu trùng; soi diff; chạy lại test đã chạm; `pnpm lint`; 2 typecheck.
- N2. Build máy chủ, áp migration 031 vào kho thử, khởi động lại API; kịch bản API `.cutover/accept-slip-catalog-api.mjs` (đổi tên, thêm loại, phiếu loại mới, ngừng dùng, khôi phục, quyền Trưởng nhóm) — dọn dữ liệu thử (khôi phục danh mục về như cũ, xoá phiếu thử).
- N3. Ảnh khung trượt 1440/390 sáng/tối, tự xem.
- N4. `pnpm test:safe:all`; sổ sách; báo Lan; commit khi Lan bảo.
