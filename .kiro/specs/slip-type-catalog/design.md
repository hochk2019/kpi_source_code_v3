# slip-type-catalog — Thiết kế (hợp đồng)

Câu chữ người dùng thấy ghi nguyên văn ở đây. Câu nào không có ở đây thì người thực thi KHÔNG tự đặt: dừng và báo.

## 1. Dữ liệu

```ts
type SlipCatalog = {
  version: number;                 // 1, 2, 3…
  savedAt: string | null;          // ISO
  savedBy: string | null;          // tên hiển thị người lưu; 'Hệ thống' cho phiên bản 1 tự tạo
  groups: SlipGroup[];
  types: SlipType[];
};
type SlipGroup = { key: string; name: string; order: number; system: boolean };
// key nhóm hệ thống: 'cancel' | 'correction' | 'support' | 'tax' | 'attitude'; nhóm tự tạo: 'group-<uuid>'
type SlipType = {
  key: string;                     // loại hệ thống = optionKey cũ ('cancel_staff', 'license_zb02', …); tự tạo = 'custom-<uuid>'
  category: string;                // loại hệ thống = category cũ ('license_support' cho 3 loại giấy phép); tự tạo = key
  group: string;                   // key nhóm
  name: string;                    // tên ngắn, ví dụ 'Do lỗi nhân viên'
  kind: 'quantity' | 'grade';
  unit: number | null;             // điểm mỗi lần (quantity); null với grade
  extraUnit: number | null;        // chỉ 'tax_refund_customer'
  licenseCode: string | null;      // 'ZB02' | 'ZB03' | 'ZB99' | null
  needsDeclaration: boolean;
  fault: 'staff' | 'customer' | null;
  noteRequired: boolean;           // bắt buộc ghi chú (ngoài luật sẵn có: phiếu trừ điểm luôn cần ghi chú)
  deductDeclarationPoints: boolean;// chỉ 'cancel_staff' = true; loại tự tạo luôn false
  system: boolean;
  status: 'active' | 'archived';
  order: number;                   // thứ tự trong nhóm
  aliases: string[];               // tên đầy đủ cũ "Nhóm (tên)" — để nhập Excel cũ
};
```

- Tên đầy đủ (`fullLabel`) = `${tên nhóm} (${tên chữ thường chữ đầu})` cho kind quantity (giữ đúng cách `slipPoints.js` đang làm); kind grade = tên loại.
- Danh mục mặc định (`buildDefaultSlipCatalog(settings)`) = đúng 16 loại + 5 nhóm hiện có, mức điểm lấy theo `resolveSlipUnits(optionKey, settings)` hiện có (gồm `licensePoints`, `modeUnits.dynamic` của `support_misc`, `extraUnitPoints`); `fault` từ `ADJUSTMENT_FAULT_BY_CATEGORY`; `noteRequired` = `support_misc`; `deductDeclarationPoints` = `cancel_staff`.
- Chế độ "fixed" của `support_misc` (10 điểm cố định) giữ nguyên như mã hiện có; danh mục chỉ quản lý mức "dynamic" (điểm mỗi lần) — đúng như hộp thoại mức điểm hiện nay.

### 1.1 Kiểm tra khi lưu (máy chủ, lỗi 400 trả `code` + `message` tiếng Việt, kèm `field` = key loại/nhóm)

| Luật | code | message |
|---|---|---|
| tên loại trim 1..80 ký tự | `invalid_type_name` | `Nhập tên loại phiếu (tối đa 80 ký tự).` |
| tên loại không trùng trong cùng nhóm (không phân biệt hoa thường, bỏ dấu cách thừa) | `duplicate_type_name` | `Tên loại phiếu đã có trong nhóm này.` |
| tên nhóm trim 1..60, không trùng | `invalid_group_name` / `duplicate_group_name` | `Nhập tên nhóm (tối đa 60 ký tự).` / `Tên nhóm đã tồn tại.` |
| `unit` số hữu hạn trong −1000..1000, tối đa 2 chữ số thập phân | `invalid_unit` | `Điểm phải là số từ −1000 đến 1000, tối đa 2 chữ số thập phân.` |
| loại hệ thống: không đổi `kind`, `group`, `category`, `licenseCode`, `needsDeclaration`, `fault`, `noteRequired`, `deductDeclarationPoints`, `system`; không được thiếu trong danh mục mới | `system_type_locked` | `Không đổi được đặc tính hoặc xoá loại phiếu hệ thống.` |
| loại tự tạo: `kind = 'quantity'`, `licenseCode = null`, `extraUnit = null`, `deductDeclarationPoints = false` | `invalid_custom_type` | `Loại phiếu tự tạo chỉ tính theo số lần.` |
| loại có phiếu (kể cả phiếu đã xoá mềm KHÔNG tính) mà bị bỏ khỏi danh mục | `type_in_use` | `Loại phiếu đã có phiếu, chỉ ngừng dùng được.` |
| nhóm bị bỏ mà còn loại trỏ tới; nhóm hệ thống bị bỏ | `group_not_empty` | `Chỉ xoá được nhóm trống.` |
| `group` của loại không tồn tại | `invalid_group` | `Nhóm không tồn tại.` |
| tối đa 20 nhóm, 100 loại | `catalog_too_large` | `Danh mục tối đa 20 nhóm và 100 loại phiếu.` |
| `baseVersion` khác phiên bản hiện hành | `catalog_conflict` (409) | `Danh mục vừa được người khác lưu. Hãy tải lại để xem bản mới nhất.` |

### 1.2 Câu thay đổi (lưu trong phiên bản, hiển thị nguyên văn; số theo vi-VN có dấu, dấu trừ thật "−", ví dụ `+0,25`, `−1,5`)

| Thay đổi | Câu |
|---|---|
| thêm nhóm | `Thêm nhóm: {nhóm}` |
| đổi tên nhóm | `Đổi tên nhóm: {cũ} → {mới}` |
| xoá nhóm | `Xoá nhóm: {nhóm}` |
| thêm loại | `Thêm: {nhóm} · {tên} ({điểm} mỗi lần)` |
| đổi tên loại | `Đổi tên: {nhóm} · {cũ} → {mới}` |
| đổi mức | `Mức: {nhóm} · {tên} {cũ} → {mới}` |
| đổi mức thêm | `Mức thêm mỗi tờ bổ sung: {nhóm} · {tên} {cũ} → {mới}` |
| đổi đặc tính loại tự tạo | `Đặc tính: {nhóm} · {tên}` |
| đổi nhóm loại tự tạo | `Chuyển nhóm: {tên} · {nhóm cũ} → {nhóm mới}` |
| ngừng dùng / dùng lại | `Ngừng dùng: {nhóm} · {tên}` / `Dùng lại: {nhóm} · {tên}` |
| xoá loại | `Xoá: {nhóm} · {tên}` |
| đổi thứ tự (một câu mỗi nhóm có thứ tự đổi) | `Đổi thứ tự trong nhóm {nhóm}` |
| khôi phục | dòng đầu: `Khôi phục phiên bản v{n}`, sau đó các câu thay đổi giữa bản hiện hành và bản được khôi phục |

`{nhóm}`, `{tên}` dùng tên SAU thay đổi, trừ câu đổi tên/xoá dùng tên trước. Hàm thuần `diffSlipCatalog(before, after) → string[]` ở `slipCatalog.js` sinh đúng các câu này theo thứ tự: nhóm (thêm, đổi tên, xoá) → loại theo thứ tự nhóm rồi thứ tự loại (thêm, đổi tên, mức, mức thêm, đặc tính, chuyển nhóm, ngừng dùng/dùng lại) → xoá loại → thứ tự.

## 2. Lưu trữ

- `config_documents` khoá `kpi_slip_catalog_v1` = `SlipCatalog` hiện hành.
- Migration MỚI `031_slip_catalog_versions.ts` (idempotent): bảng `kpi_slip_catalog_versions (version INTEGER PRIMARY KEY, saved_at TIMESTAMPTZ NOT NULL, saved_by TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', changes JSONB NOT NULL, snapshot JSONB NOT NULL)`; SQLite tương ứng theo cách module đang làm.
- Lưu danh mục + chèn phiên bản trong MỘT giao dịch.
- Không đụng `kpi_adjustment_settings_v1` ngoài việc đọc mức cũ để khởi tạo; `autoApprove` vẫn ở đó. `PUT /settings` với `categories` (đường cũ) trả 410 `settings_categories_moved` `Mức điểm nay sửa ở Danh mục loại phiếu.` khi đã có danh mục; `autoApprove` vẫn sửa được.

## 3. API (`/api/v4/kpi-adjustments`, phong bì `{ ok, data }` như module hiện có)

| Route | Quyền | Body | Trả `data` |
|---|---|---|---|
| `GET /catalog` | có quyền xem trang (như `/page`) | – | `{ catalog: SlipCatalog & { types: (SlipType & { usage: number })[] }, canManage, canEditPoints }` — `usage` = số phiếu chưa xoá mềm của loại (theo `category` + `license_code`) |
| `PUT /catalog` | `adjustManageTypes`; HOẶC `adjustApprove` khi diff chỉ gồm câu "Mức…" | `{ baseVersion, groups, types, note? }` (types không cần `usage`) | `{ catalog, version: { version, savedAt, savedBy, note, changes } }` |
| `GET /catalog/versions` | như GET /catalog | – | `{ versions: [{ version, savedAt, savedBy, note, changeCount }] }` mới nhất trước |
| `GET /catalog/versions/:version` | như GET /catalog | – | `{ version, savedAt, savedBy, note, changes }` |
| `POST /catalog/versions/:version/restore` | `adjustManageTypes` | `{ baseVersion, note? }` | như PUT |

- Không có thay đổi nào (diff rỗng) ⇒ 400 `no_changes` `Không có thay đổi để lưu.`
- Tạo/sửa phiếu với loại `archived` ⇒ 400 `type_archived` `Loại phiếu đã ngừng dùng.` (sửa phiếu cũ của loại ngừng dùng mà KHÔNG đổi loại thì vẫn được).
- 403 `forbidden_manage` `Bạn không có quyền quản lý danh mục phiếu điểm.`
- Khôi phục: danh mục mới = ảnh chụp phiên bản đó, NHƯNG: (a) loại có phiếu mà ảnh chụp không có ⇒ giữ lại ở trạng thái `archived`; (b) loại hệ thống luôn có mặt; (c) `aliases` = hợp của hai bên. Sau đó qua đúng kiểm tra §1.1 rồi lưu như PUT.
- `note` trim tối đa 200 ký tự.
- Trang (`GET /page`) và form dùng danh mục hiện hành: `types` của trang lấy từ danh mục (giữ các trường đang có + `status`, `group`, `name`, `fullLabel`); loại `archived` có mặt (để lọc/hiện phiếu cũ) với `status: 'archived'`.
- Nhật ký hệ thống: mỗi lần lưu/khôi phục ghi một dòng nhật ký theo cách module đang ghi khi lưu cài đặt (nếu có), chi tiết = ghi chú + số thay đổi.

## 4. Quyền

- `adjustManageTypes` thêm vào `ACCOUNT_PERMISSION_KEYS`, nhãn `Quản lý danh mục phiếu điểm` (PERMISSION_LABELS và bảng quyền ở trang Quản trị `src/components/admin/adminPermissions.js`, cùng nhóm với 3 quyền phiếu điểm, mô tả: `Đổi tên, thêm, ngừng dùng hoặc xoá loại phiếu và nhóm; khôi phục phiên bản danh mục.`).
- Mẫu vai trò: `staff` false, `lead` false, `manager` true, `admin` true.

## 5. Giao diện (thay `RatesDialog`)

Mục menu trang Điểm cộng trừ đổi chữ thành `Danh mục loại phiếu` (thay "Mức điểm từng loại phiếu"). Mở **khung trượt bên phải** (`Sheet` sẵn có của dự án; rộng `sm:max-w-[720px]`, toàn màn dưới 640px).

### 5.1 Khung

- Tiêu đề `Danh mục loại phiếu`; dòng phụ `text-sm text-ds-text-secondary`: `Phiên bản v{n} · lưu {dd/mm/yyyy HH:mm} · {người lưu}`.
- Hai tab: `Danh mục` · `Lịch sử phiên bản`.
- Không có quyền nào để sửa: một dòng `text-sm text-ds-text-muted` dưới tab: `Bạn đang xem. Chỉ người có quyền Quản lý danh mục phiếu điểm được đổi tên, thêm hoặc xoá loại phiếu.`; chỉ có `adjustApprove`: `Bạn sửa được mức điểm. Đổi tên, thêm hoặc xoá loại phiếu cần quyền Quản lý danh mục phiếu điểm.`

### 5.2 Tab Danh mục

- Hàng công cụ (một hàng, `gap-3`): ô tìm `Tìm loại phiếu…` (flex-1, Lucide `Search`) · ô chọn `Hiện loại đã ngừng dùng` · nút `Thêm nhóm` (outline, nhỏ, Lucide `Plus`; chỉ người quản lý).
- Mỗi nhóm là một khối viền `rounded-md border border-ds-border-subtle`; đầu khối nền `bg-ds-surface-muted`, cao 40px: tên nhóm (`text-sm font-semibold`) + số loại `text-xs text-ds-text-muted` (`{n} loại`); bên phải hai nút biểu tượng (ghost, 32px): `Đổi tên nhóm` (Lucide `Pencil`), `Xoá nhóm` (Lucide `Trash2`, chỉ hiện khi nhóm trống và không phải nhóm hệ thống). Không có nút xoá vô hiệu.
- Dòng loại phiếu: lưới cố định 5 cột, mọi dòng thẳng hàng: `[tên + nhãn — 1fr] [điểm — 112px] [đơn vị — 72px] [đã dùng — 72px] [menu — 32px]`, cao tối thiểu 48px, đường kẻ `border-t` giữa các dòng.
  - Tên: `text-sm font-medium`; với người quản lý bấm vào tên ⇒ ô nhập tại chỗ (Enter lưu vào nháp, Esc huỷ, rời ô = lưu nháp). Biểu tượng khoá nhỏ (Lucide `Lock`, 14px, `text-ds-text-muted`) sau tên loại hệ thống, `title` = `Loại hệ thống: đổi được tên và điểm, không đổi được cách tính.`
  - Nhãn (dòng dưới tên, `text-xs`, tối đa các nhãn sau, chỉ hiện khi đúng): `Cần tờ khai` · `Lỗi nhân viên` (destructive-soft) · `Lỗi khách hàng` (success-soft) · `Trừ điểm tờ khai` · `Bắt buộc ghi chú` · `Mã {ZB02}` · `Ngừng dùng` (muted). KHÔNG hiện nhãn "Theo số lần".
  - Điểm: kind quantity ⇒ ô số căn phải `h-8 w-24 tabular-nums` (chỉ người quản lý/người duyệt sửa; người xem thấy chữ); cột đơn vị `mỗi lần`. `tax_refund_customer` thêm dòng phụ trong cột điểm: ô nhỏ thứ hai + chữ `mỗi tờ bổ sung`. Kind grade ⇒ chữ `−10 … +10` và cột đơn vị `theo mức`.
  - Đã dùng: `{n} phiếu` `text-xs text-ds-text-muted` căn phải; 0 ⇒ `—`.
  - Menu (Lucide `MoreHorizontal`, nhãn truy cập `Thao tác: {tên}`) — chỉ người quản lý: `Sửa chi tiết` · `Đưa lên` · `Đưa xuống` · `Ngừng dùng` / `Dùng lại` · `Xoá` (chỉ hiện khi không phải loại hệ thống và đã dùng = 0).
  - Dòng đã sửa trong nháp: vạch trái 2px `border-l-ds-accent`; dòng ngừng dùng: chữ `text-ds-text-muted`.
- Cuối mỗi khối (người quản lý): nút ghost `Thêm loại phiếu` (Lucide `Plus`).
- Tìm kiếm lọc theo tên loại/nhóm, bỏ dấu, không phân biệt hoa thường; không thấy gì ⇒ `Không có loại phiếu nào khớp.`

### 5.3 Hộp thoại Thêm / Sửa chi tiết loại phiếu (Dialog, rộng 480px)

- Tiêu đề `Thêm loại phiếu` / `Sửa loại phiếu`.
- Trường: `Nhóm` (select; loại hệ thống: khoá) · `Tên loại phiếu` · `Điểm mỗi lần` (gợi ý dưới ô: `Số âm là trừ điểm.`) · `Bắt buộc chọn tờ khai` (checkbox) · `Phân loại lỗi` (radio: `Không` / `Lỗi nhân viên` / `Lỗi khách hàng`; mô tả: `Dùng cho thống kê lỗi trong báo cáo.`) · `Bắt buộc ghi chú` (checkbox; mô tả: `Phiếu trừ điểm luôn cần ghi chú.`). Loại hệ thống: 4 đặc tính hiển thị nhưng khoá, kèm dòng `Loại hệ thống: chỉ đổi được tên và điểm.`
- Xem trước: `Ví dụ: 2 lần ⇒ {±x} điểm` (`x` = 2 × điểm).
- Nút: `Thêm vào nháp` / `Cập nhật nháp` · `Huỷ`. Lỗi tên rỗng/trùng hiện ngay dưới ô (câu ở §1.1).

### 5.4 Thanh lưu (cố định đáy khung, chỉ khi có quyền sửa)

- Trái: câu `text-xs text-ds-text-muted`: `Thay đổi áp dụng cho phiếu tạo sau khi lưu. Phiếu đã có giữ điểm đã tính; tên mới hiện ở mọi nơi.`
- Phải: `{n} thay đổi chưa lưu` (ẩn khi 0) · nút `Hoàn tác` (outline) · nút `Lưu` (chính; vô hiệu khi 0 thay đổi).
- Bấm Lưu ⇒ hộp thoại `Lưu danh mục?`: danh sách câu thay đổi (§1.2, tối đa cao 280px cuộn), ô `Ghi chú phiên bản (không bắt buộc)`, nút `Lưu phiên bản` · `Quay lại sửa`. Thành công ⇒ toast `Đã lưu phiên bản v{n}.` (`@/shared/toast`, `{ prefix: false }`), làm mới danh mục, nháp rỗng.
- 409 ⇒ thông báo lỗi trong hộp thoại (câu §1.1) + nút `Tải lại danh mục` (bỏ nháp).
- Đóng khung khi còn nháp ⇒ hỏi xác nhận bằng cơ chế chặn rời đang dùng trong dự án: `Bỏ các thay đổi chưa lưu?`.
- Xoá loại / xoá nhóm ⇒ chỉ đưa vào nháp (không hỏi); Ngừng dùng ⇒ vào nháp.

### 5.5 Tab Lịch sử phiên bản

- Danh sách thẻ, mới nhất trước: `Phiên bản v{n}` (đậm) + nhãn `Hiện hành` (chỉ bản mới nhất) · dòng `{dd/mm/yyyy HH:mm} · {người lưu}` · ghi chú (nếu có) · bên phải `{k} thay đổi`.
- Bấm thẻ ⇒ mở rộng tại chỗ (accordion) danh sách câu thay đổi; thẻ khác thu lại.
- Thẻ không phải hiện hành, người quản lý: nút outline nhỏ `Khôi phục phiên bản này` ⇒ hộp xác nhận tiêu đề `Khôi phục phiên bản v{n}?`, nội dung `Danh mục sẽ trở về như phiên bản v{n} và lưu thành phiên bản mới. Loại phiếu đã có phiếu sẽ không bị xoá mà chuyển sang ngừng dùng.`, ô ghi chú, nút `Khôi phục` · `Huỷ`; xong ⇒ toast `Đã khôi phục, tạo phiên bản v{m}.`; nếu đang có nháp ⇒ nút khôi phục vô hiệu, mô tả `Lưu hoặc hoàn tác thay đổi trước.`

### 5.6 Nơi khác trong giao diện

- Form thêm phiếu: nhóm/loại lấy từ danh mục, bỏ loại `archived` và nhóm không còn loại hoạt động; loại tự tạo hoạt động như loại số lượng (bắt buộc tờ khai/ghi chú theo đặc tính).
- Bộ lọc loại phiếu: gồm cả loại ngừng dùng, thêm chữ ` (ngừng dùng)` sau tên.
- Bảng phiếu, chi tiết phiếu, tab Điểm KPI tờ khai, xuất Excel phiếu, thống kê báo cáo: tên và nhóm lấy từ danh mục; phân loại lỗi thống kê lấy `fault` của danh mục.
- Hộp thoại chấm Thái độ cả tổ: chỉ các loại grade `active`.

## 6. Luật chung giao diện

Theo `.devin/skills/kpi-ui-craft/SKILL.md`: token `ds-*`, chữ `--ds-*-text`, Lucide, không emoji, tiếng Việt, vùng bấm tối thiểu 32px trong khung (36px cho nút chính), nhãn truy cập cho nút biểu tượng, không tràn ngang ở 390px, sáng/tối đều đạt tương phản 4.5:1.
