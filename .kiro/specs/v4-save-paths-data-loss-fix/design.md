# Thiết kế sửa lỗi — Đường lưu v4 làm mất dữ liệu (v4-save-paths-data-loss-fix)

## Overview

Trên API v4, bốn nhóm thao tác lưu (Điểm KPI +/-, Quy tắc KPI, Gán MST & HQ, Cấu hình cột tab Danh sách) vẫn gửi `PUT /api/v4/shared-sync/storage/<khóa>`. Máy chủ chỉ nhận hai khóa `team_roster_v1` và `kpi_command_center_pins_v1`, nên năm khóa `kpi_adjustments_v1`, `kpi_rules_v2`, `mst_rows_v2`, `mst_history_v1`, `ui_layout_config_v1` bị trả 404. Giao diện không chờ kết quả, ghi bộ nhớ đệm (cache: bản sao dữ liệu trong trình duyệt) trước khi gửi và không hoàn lại, nên người dùng thấy "đã lưu" rồi mất dữ liệu khi tải lại trang.

Hướng sửa:

1. Mỗi nhóm có API ghi riêng theo miền nghiệp vụ (ví dụ `/api/v4/kpi-adjustments`), có kiểm quyền ở máy chủ, ghi vào đúng bảng mà GET hiện đang đọc, trong một giao dịch PostgreSQL (transaction: ghi trọn vẹn hoặc không ghi gì).
2. Giao diện gọi API, chờ máy chủ xác nhận, chỉ cập nhật cache bằng dữ liệu máy chủ trả về, rồi mới báo thành công. Lỗi hiện bằng tiếng Việt, nội dung đang nhập giữ nguyên.
3. Đường đọc (GET và bootstrap, tức dữ liệu tải lúc mở trang) giữ nguyên tên khóa và định dạng, chỉ thêm trường mới.
4. Hai lỗi phát hiện thêm được sửa trước khi đường ghi MST bật: 1.19 (lưu Tổ đội tạo lại mã dòng làm đứt liên kết gán MST) và 1.20 (lưu gán MST thay cả danh mục Đại lý HQ).
5. Một test chặn (guard) làm hỏng build nếu `src/` gọi lại `setItem` với năm khóa trên.

Mục tiêu và điều kiện hoàn thành giữ đúng mục "Mục tiêu và điều kiện hoàn thành" của `bugfix.md`.

### Cách đọc tài liệu

- Người đọc là model lập trình mức thấp. Chỗ ghi **Đã chốt** phải làm đúng như mô tả.
- Mã yêu cầu theo `bugfix.md`: 1.x là lỗi hiện tại, 2.x là hành vi đúng, 3.x là hành vi phải giữ.
- Số dòng file trích ở đây đọc từ mã nguồn ngày viết tài liệu; trước khi sửa phải đọc lại.
- GitNexus đang lỗi trên máy này (`ERR_DLOPEN_FAILED`). Danh sách nơi gọi ở mục "Nơi gọi bị ảnh hưởng" lấy bằng công cụ grep (ghi trong báo cáo: "GitNexus offline, static inventory").

### Quyết định nghiệp vụ đã chốt

Lan đồng ý làm cả bốn bead ngay và giao phần kỹ thuật. Mọi quyết định lấy phương án khuyến nghị trong `bugfix.md`.

| Mã | Nội dung | Chốt | Ghi chú |
|---|---|---|---|
| QĐ-01 | Xóa phiếu điểm KPI | (A) Xóa mềm: phiếu ẩn khỏi danh sách, không tính KPI, máy chủ giữ bản ghi kèm người xóa và thời điểm | theo khuyến nghị |
| QĐ-02 | Ai được xóa phiếu | (A) Người tạo xóa phiếu của mình khi còn "Chờ duyệt"; người có `adjustApprove` xóa mọi phiếu | theo khuyến nghị |
| QĐ-03 | Tự duyệt hoặc tự từ chối phiếu của mình | (A) Chặn | theo khuyến nghị |
| QĐ-04 | Lý do từ chối | (A) Lưu trong lịch sử của phiếu, ghi chú gốc giữ nguyên | theo khuyến nghị |
| QĐ-05 | Quyền cho đồng bộ gán MST khi lưu Tổ đội | (A) Chỉ cần `teamsEdit` hoặc `accountManage`; máy chủ đồng bộ trong cùng thao tác | theo khuyến nghị |
| QĐ-06 | Tên người phụ trách chưa có trong Tổ đội | (A) Vẫn lưu đúng tên đã nhập | theo khuyến nghị |
| QĐ-07 | Nơi lưu cấu hình cột | (A) Máy chủ, riêng từng tài khoản | theo khuyến nghị |
| QĐ-08 | Cột Trạng thái, Lịch sử, Cập nhật với người không phải admin | (A) Theo mặc định (ẩn) | theo khuyến nghị |
| QĐ-09 | Số phiên bản lịch sử quy tắc giữ ở máy chủ | (A) Giữ toàn bộ, màn hình hiện 20 bản gần nhất | theo khuyến nghị |

### Quyết định kỹ thuật (do kỹ thuật tự quyết, liệt kê để báo cáo)

| Mã | Quyết định | Lý do |
|---|---|---|
| KT-01 | Duyệt/từ chối dùng endpoint riêng `POST /api/v4/kpi-adjustments/:id/status`, có trường `reason` riêng | PATCH hiện ghi lý do từ chối đè lên `note` (1.5) |
| KT-02 | Xóa mềm bằng hai cột mới `deleted_at`, `deleted_by_account_id` (migration 013) | QĐ-01; các đường đọc lọc `deleted_at IS NULL` |
| KT-03 | Bộ quy tắc lưu nguyên văn (verbatim) vào `rules_jsonb`; máy chủ chỉ kiểm khung ngoài, không chuẩn hóa lại nội dung | Bộ chuẩn hóa phía máy chủ đổi bậc điểm `{from,to,add}` thành `{minItems,points}` và bỏ trường `version`, làm hỏng dữ liệu |
| KT-04 | Số phiên bản quy tắc do máy chủ tăng (`version` cũ + 1); client gửi `expectedVersion` để phát hiện người khác sửa trước (trả 409) | 3.9, 2.26 |
| KT-05 | Mỗi thao tác ghi quy tắc, gán MST, Tổ đội lấy khóa giao dịch `pg_advisory_xact_lock` (khóa tự nhả khi giao dịch kết thúc) | Tránh hai lệnh ghi cùng lúc chen nhau; khối lượng ghi nhỏ |
| KT-06 | Gán MST ghi theo lô thay đổi (tạo/sửa/xóa từng dòng), mỗi lệnh sửa/xóa kèm `expected` (giá trị lúc client tải) | 2.13: dòng không đụng tới, kể cả dòng người khác vừa lưu, không bị ghi đè |
| KT-07 | `valid_during` lưu theo quy ước đóng hai đầu `daterange(from, to, '[]')`; đọc ra `effective_to = upper - 1 ngày` | Bộ đọc hiện trả `upper` (mở bên phải) nên lệch +1 ngày khi có dữ liệu |
| KT-08 | `mst_assignments` thêm cột tên chụp lại (`person_import_name`, `person_export_name`, `team_name`) bên cạnh khóa ngoại tới Tổ đội | QĐ-06: giữ tên chưa có trong Tổ đội; tên khớp Tổ đội vẫn theo khi Tổ đội đổi tên |
| KT-09 | Lưu Tổ đội giữ mã dòng ổn định theo mã cũ (`legacy_team_id`, `legacy_member_id`) và đồng bộ gán MST ngay trong cùng giao dịch | Sửa 1.19; QĐ-05 |
| KT-10 | Lưu gán MST chỉ gọi `POST /api/v4/hq-agencies` cho MST có giá trị Đại lý HQ đổi; không bao giờ xóa Đại lý HQ từ trang Gán MST; luồng Đại lý HQ đồng bộ tên công ty qua endpoint riêng, không gọi lại luồng lưu MST | Sửa 1.20 |
| KT-11 | Chế độ SQLite dự phòng: thao tác đã có store SQLite tiếp tục chạy; thao tác mới chưa có store trả 501 `persistence_unsupported` kèm câu tiếng Việt | 2.25, không báo thành công giả |
| KT-12 | Cấu hình cột lưu ở bảng `config_documents`, khóa `ui_layout_config_v1:account:<username>`; không cần migration | QĐ-07; bảng đã có |
| KT-13 | Import JSON vào bộ quy tắc hiện tại cũng ghi một phiên bản lịch sử | 2.12 (lưu hoặc khôi phục đều ghi lịch sử); có thêm dấu vết, không mất gì |
| KT-14 | `PUT /api/v4/shared-sync/storage/team_roster_v1` thêm kiểm quyền `teamsEdit` hoặc `accountManage` | 2.31; trước đây mọi tài khoản đăng nhập đều ghi được |
| KT-15 | Đường đọc không bao giờ ghi (bỏ ghi nền trong `loadRuleCollection`, bỏ chuyển khóa cũ `mst_rows_v1`) | Ghi nền chạy ngầm sinh unhandled rejection và ghi đè dữ liệu |

### Nhóm, bead, migration, thứ tự

| Nhóm | Bead | Migration (số giữ chỗ) | Thứ tự ship khuyến nghị |
|---|---|---|---|
| Bước 0 — nền chung | đi cùng nhóm ship đầu tiên | không | 0 |
| D — Cấu hình cột | `cng-b19` | không | 1 |
| A — Điểm KPI +/- | `cng-g72` | `013_kpi_adjustments_soft_delete` | 2 |
| B — Quy tắc KPI | `cng-stx` | `014_kpi_rule_sets_history` | 3 |
| C — Gán MST & HQ (gồm 1.19, 1.20) | `cng-il0` | `015_mst_assignments_write_path` | 4 |

Số migration giữ chỗ cố định theo nhóm. Bộ chạy migration (`server-v4/src/migration/migrationEngine.ts`, `getPending`) áp mọi file chưa chạy theo số tăng dần và không đòi số liền nhau, nên nhóm nào ship trước cũng không vỡ thứ tự. Nếu đổi thứ tự ship (ví dụ C trước A), sau khi chạy `.cutover/run-migration.mjs` phải xem dòng `MIGRATION_RESULT` báo `compatible: true`; nếu cổng kiểm phiên bản lược đồ (`schemaMigrationGate.ts`) báo lệch vì thiếu số nhỏ hơn, ship theo đúng thứ tự khuyến nghị.

## Glossary

- **Bug_Condition (C)**: điều kiện gây lỗi — một thao tác ghi của bốn nhóm đã qua kiểm tra ở giao diện (đủ quyền, dữ liệu hợp lệ, người dùng không hủy).
- **Property (P)**: hành vi đúng khi C xảy ra — máy chủ lưu bền vững, giao diện chỉ báo thành công sau khi máy chủ xác nhận, lỗi hiện tiếng Việt.
- **Preservation**: các hành vi ngoài C (đọc dữ liệu, ghi các khóa khác, thao tác bị giao diện chặn) phải giữ nguyên.
- **F / F'**: luồng hiện tại / luồng đã sửa.
- **shared-sync**: lớp API cũ dạng "khóa → khối dữ liệu" tại `/api/v4/shared-sync`. GET vẫn dùng; PUT chỉ còn cho `team_roster_v1`, `kpi_command_center_pins_v1`.
- **Cache (bộ nhớ đệm)**: `Map` trong `src/lib/storageClient.js`; `getItem` đọc, `updateCachedItem` ghi và báo cho các màn đang theo dõi khóa đó.
- **Bootstrap**: `GET /api/v4/shared-sync/bootstrap`, tải các khóa nhẹ lúc mở trang; các khóa nặng tải sau (`DEFERRED_BOOTSTRAP_STORAGE_KEYS`).
- **Xóa mềm (soft delete)**: đánh dấu đã xóa, không xóa dòng khỏi bảng.
- **Giao dịch (transaction)**: nhóm câu SQL chạy bằng `withPgTransaction` (`server-v4/src/persistence/postgresTransaction.ts`), lỗi giữa chừng thì hoàn tác toàn bộ.
- **Khóa giao dịch (advisory lock)**: `SELECT pg_advisory_xact_lock(hashtext('<tên>'))`, xếp hàng các giao dịch cùng tên, tự nhả khi giao dịch kết thúc.
- **expectedVersion / expected**: giá trị client đã tải về; máy chủ so với giá trị đang lưu, khác thì trả 409 (người khác đã sửa trước).
- **rowKey (khóa dòng MST)**: `"<mst>__<effective_from>__<effective_to>"`, giống `makeMSTRowKey` ở `src/lib/mstAssignments.js`.
- **Tên chụp lại (snapshot)**: tên người phụ trách hoặc tổ được lưu ngay trên dòng gán MST, dùng khi không có liên kết tới Tổ đội.
- **Mã cũ (legacy id)**: mã tổ và mã nhân viên do giao diện đặt (ví dụ `team-1`, `team-1-phuong`), lưu ở `teams.legacy_team_id`, `team_members.legacy_member_id`.
- **501 `persistence_unsupported`**: máy chủ báo chế độ lưu đang chạy (SQLite dự phòng) chưa hỗ trợ thao tác.

## Bug Details

### Bug Condition

Lỗi xảy ra với mọi thao tác ghi của bốn nhóm, ở cả hai chế độ lưu của API v4. Hàm ghi chung `setItem` (`src/lib/storageClient.js:60-78`) ghi cache trước, rồi gửi PUT shared-sync; máy chủ (`writeSharedSyncValue`, `server-v4/src/app/shared-sync/sharedSyncStorage.ts:129-150`) không có nhánh cho năm khóa nên trả 404; nơi gọi không chờ hoặc không bắt lỗi nên báo thành công.

**Formal Specification:**
```
TYPE SaveAction = RECORD
  group   : {ADJUSTMENT, RULES, MST, COLUMN_LAYOUT}
  op      : thao tác ghi của nhóm
  actor   : tài khoản đang đăng nhập
  payload : dữ liệu người dùng nhập
  runtime : {V4_POSTGRES, V4_SQLITE}
END RECORD

FUNCTION isBugCondition(X)
  INPUT: X of type SaveAction
  OUTPUT: boolean

  RETURN X.group IN {ADJUSTMENT, RULES, MST, COLUMN_LAYOUT}
     AND X.op IN WRITE_OPS(X.group)
     AND uiAllows(X.actor, X.op)
     AND passesClientValidation(X.payload)
     AND X.runtime IN {V4_POSTGRES, V4_SQLITE}
END FUNCTION

WRITE_OPS(ADJUSTMENT)    = {create, edit, approve, reject, bulkApprove, bulkReject, delete}
WRITE_OPS(RULES)         = {save, addRuleSet, setDefault, delete, restoreVersion, importJson, restoreCollection}
WRITE_OPS(MST)           = {saveTable, saveRow, saveAfterImport, syncFromTeamRoster, syncCompanyFromHq}
WRITE_OPS(COLUMN_LAYOUT) = {applyColumns, resetColumns, resizeColumn}
```

Hai lỗi kèm theo dùng điều kiện riêng, kiểm bằng Property 5 và 6:

```
FUNCTION isRosterLinkBug(R)          // 1.19
  INPUT: R = lần lưu Tổ đội (roster cũ, roster mới)
  RETURN EXISTS dòng mst_assignments m, nhân viên e:
           m.import_member_id = e.row_id (hoặc export_member_id)
           AND e.legacy_member_id CÒN trong roster mới
END FUNCTION

FUNCTION isHqReplaceBug(S)           // 1.20
  INPUT: S = lần lưu gán MST (bảng, từng dòng, đồng bộ Tổ đội, đồng bộ Đại lý HQ)
  RETURN EXISTS binding b IN tax_code_agency_bindings:
           b.tax_code KHÔNG có giá trị Đại lý HQ đổi trong S
END FUNCTION
```

### Examples

- Quy tắc KPI (đã tái hiện trên stack test): đổi "Áp dụng từ ngày" sang `2099-12-31`, bấm Lưu. Hiện tại: hộp thoại "Đã lưu bộ quy tắc Rule v2.", PUT 404, tải lại thì ô ngày rỗng. Mong đợi: `PUT /api/v4/kpi-rules/sets/rule-v2` trả 200, tải lại và khởi động lại API vẫn thấy `2099-12-31`.
- Điểm KPI +/-: tạo phiếu "Hỗ trợ khác" tháng 2026-11. Hiện tại: biểu mẫu xóa trắng, phiếu hiện ngay, PUT 404 thành unhandled rejection, tải lại mất phiếu. Mong đợi: `POST /api/v4/kpi-adjustments` trả 201, phiếu hiện theo dữ liệu máy chủ, có `createdBy`.
- Từ chối phiếu với lý do "Thiếu chứng từ". Hiện tại: lý do chỉ ở cache; nếu đi qua PATCH thì lý do đè lên ghi chú. Mong đợi: lịch sử phiếu có dòng `status.rejected` kèm lý do; `note` giữ nguyên.
- Lưu một dòng Gán MST: luôn hiện "Không thể lưu dòng này. Vui lòng thử lại sau." vì `saveMSTRow` trả Promise mà nơi gọi đọc như kết quả đồng bộ. Mong đợi: "Đã lưu thay đổi cho dòng này." hoặc đúng thông báo lý do.
- Cấu hình cột: ẩn cột "Đại lý", bấm Áp dụng. Hiện tại: "Đã cập nhật cấu hình cột Import Data.", PUT 404, tải lại cột hiện lại. Mong đợi: còn ẩn sau tải lại, trên máy khác cùng tài khoản; tài khoản khác không đổi.
- Trường hợp biên 1.19: lưu Tổ đội không đổi gì. Hiện tại: mọi dòng `teams`, `team_members` bị xóa rồi tạo lại với mã mới (`server-v4/src/modules/teams/postgresTeamsStore.ts:63-110`), khóa ngoại `ON DELETE SET NULL` làm rỗng người phụ trách của mọi gán MST. Mong đợi: mã dòng giữ nguyên, gán MST giữ nguyên.
- Trường hợp biên 1.20: bảng Gán MST có 2 MST, danh mục Đại lý HQ có 5 MST. Hiện tại: lưu MST gọi `upsertHQAgencies` với 2 dòng, 3 Đại lý HQ còn lại bị `DELETE` (`src/lib/hqAgencies.js:229-232`), rồi lại gọi lưu MST (`src/lib/hqAgencies.js:266-270`). Mong đợi: 5 Đại lý HQ còn nguyên; chỉ MST có giá trị Đại lý HQ đổi mới được ghi; không lặp.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- 3.1 Đọc qua bootstrap và `GET /api/v4/shared-sync/storage/<khóa>` cùng tên khóa và định dạng. Chỉ thêm trường mới (ví dụ `createdBy`, `version` trên phiếu KPI), không đổi hay bỏ trường cũ.
- 3.2 Tổ đội và ghim Command Center vẫn ghi qua `PUT /api/v4/shared-sync/storage/team_roster_v1` và `kpi_command_center_pins_v1`. Nội dung roster trả về không đổi; chỉ thêm `meta.mstSync` trong phản hồi.
- 3.3 Máy chủ vẫn từ chối ghi `decl_rows_v1`, `import_logs_v1` qua shared-sync.
- 3.4, 3.5 Cài đặt Điểm KPI +/- vẫn qua `PUT /api/v4/kpi-adjustments/settings`; duyệt tự động vẫn ghi người duyệt là người bật và thêm lịch sử "Duyệt tự động…".
- 3.6, 3.7 Công thức tổng điểm, quyền ghi đè, giới hạn -10000..10000; KPI và báo cáo chỉ cộng phiếu "Đã duyệt" (và chưa xóa).
- 3.8 Thao tác bị chặn ở giao diện (thiếu quyền, dữ liệu sai, không thay đổi, bấm Hủy) chặn trước khi gửi, cùng thông báo cũ, không gửi lệnh nào.
- 3.9, 3.10 Quy tắc: không xóa bộ cuối cùng, phiên bản tăng 1 mỗi lần lưu, xuất JSON, xuất sao lưu, chạy thử; "Tính lại KPI từ ngày" chỉ cập nhật cache (QĐ-04 của `import-area-redesign`).
- 3.11, 3.12 Gán MST: khóa dòng = MST + hiệu lực từ + đến; chặn trùng khóa; tự đặt trạng thái; chuẩn hóa MST; hỏi xác nhận MST nghi sai; đọc Excel và đánh dấu dòng mới; tra người phụ trách theo ngày như cũ.
- 3.13 Trang Đại lý HQ vẫn ghi qua `POST`/`DELETE /api/v4/hq-agencies`, đọc lịch sử qua `/api/v4/hq-agencies/history`, cập nhật tờ khai qua `PATCH /api/v4/shared-sync/declarations` theo lô 200.
- 3.14 Cấu hình cột: giữ ít nhất một cột dữ liệu; chỉ admin đổi cột Trạng thái, Lịch sử, Cập nhật; khôi phục mặc định ẩn ba cột đó và xóa độ rộng; độ rộng tối thiểu 80.
- 3.15 Chế độ SQLite: thao tác chỉ đọc chạy như cũ.

**Scope:**
Mọi đầu vào không thỏa `isBugCondition` không bị ảnh hưởng, gồm:
- Mọi thao tác chỉ đọc (mở trang, lọc, xuất file, chạy thử quy tắc).
- Ghi các khóa khác: Tổ đội, ghim, cài đặt Điểm KPI +/-, Đại lý HQ trên trang Đại lý HQ, tờ khai.
- Thao tác bị giao diện chặn trước khi gửi.

## Hypothesized Root Cause

1. **Nơi ghi phía client vẫn dùng shared-sync**: `createKpiAdjustmentStore`, `createRulesPersistenceStore`, `createMSTAssignmentStore`, `configureImportColumnConfigRuntime` nhận `setItem` (`src/lib/storeRuntime.js:1434-1519`, `:147-163`); máy chủ chỉ có nhánh ghi cho hai khóa (`sharedSyncStorage.ts:129-150`) nên trả 404.
2. **Không chờ, không bắt lỗi**: `useKpiAdjustmentForm.js:293`, `KPIAdjustments.tsx:459`, `:483`, `:527`, `useRulesEditorWorkflow.js:191`, `:242`, `:266`, `:276`, `:297`, `:336`, `:384`, `:416`, `useMSTAssignmentImportSaveWorkspace.js` (`onSave` gọi `persistRows` không `await`), `useMSTAssignmentRowCommitWorkspace.js:142`, `TeamManager.tsx:558`, `useDataImporterColumnConfig.jsx:152`, `:241`, `:265`. Hàm async trả Promise nên thông báo thành công hiện ngay; Promise bị từ chối không ai bắt.
3. **Cache ghi trước, không hoàn lại**: `setItem` gọi `updateCachedItem` trước `fetch` (`storageClient.js:65`) và không khôi phục khi lỗi (1.24).
4. **Đường đọc tự ghi nền**: `loadRuleCollection` gọi `persistCollectionSync` (`src/lib/rules.js:514-521`) khi dữ liệu thiếu; `setDefaultRule`, `deleteRule`, `restoreRuleCollection` cũng dùng hàm này và chỉ `console.error` khi lỗi (1.8). `migrateLegacyMSTRows` ghi `mst_rows_v2` từ khóa cũ (`src/lib/mstAssignments.js:279-378`).
5. **API miền chưa đủ hoặc làm hỏng dữ liệu**:
   - Điểm KPI: store Postgres ghi `created_by_account_id`, `updated_by_account_id` luôn `null` (`toUpsertParams`, `postgresKpiAdjustmentsStore.ts:250-282`); câu đọc theo mã (`READ_ADJUSTMENT_BY_ID_SQL`, `:94-125`) chọn cột `approved_by_account_id` nhưng hàm chuẩn hóa đọc `row.approved_by` (`:318-321`) nên mất người duyệt mỗi lần sửa; lịch sử máy chủ dùng trường `timestamp` còn giao diện đọc `ts` (`src/lib/kpiAdjustments/entries.js:86-104`); chưa có xóa; lý do từ chối lấy từ `note` (`resolveNextStatus`); chặn tự duyệt cả khi trạng thái không đổi.
   - Quy tắc KPI: `PostgresKpiRulesStore.writeRuleCollection` xóa toàn bộ bảng rồi chèn lại, không giao dịch, mã dòng ngẫu nhiên (`postgresKpiRulesStore.ts:37-46`); schema zod của `POST /api/v4/kpi-rules` đòi bậc `{minItems, points}` khác định dạng giao diện `{from, to, add}`; `KpiRulesService` giữ bản sao trong bộ nhớ `lastWrittenCollection` (lệch với GET); bộ đọc đổi `applyFrom` thành dấu thời gian ISO; `GET /history` trả 503 vì chưa nối.
   - Gán MST: router chỉ có GET (`mstAssignmentsRoutes.ts:20-21`); bảng không có cột tên chụp lại (migration 009); bộ đọc trả `upper(valid_during)` nên lệch +1 ngày; `mst_assignment_events` có khóa ngoại `ON DELETE CASCADE` nên xóa dòng là mất lịch sử của dòng đó.
   - Cấu hình cột: không có nơi lưu; GET luôn `{}` (`sharedSyncStorage.ts`, nhánh `UI_LAYOUT_STORAGE_KEY`).
6. **Tổ đội tạo lại mã dòng (1.19)**: `PostgresTeamsStore.writeRoster` xóa hết rồi chèn với `randomUUID()` mới.
7. **Gán MST thay cả danh mục Đại lý HQ (1.20)**: `upsertMSTRows` trong `storeRuntime.js:948-959` dựng danh sách Đại lý HQ chỉ từ dòng MST rồi gọi `upsertHQAgencies`, hàm này coi đầu vào là danh mục đầy đủ (xóa MST không có trong đầu vào) và lại gọi `upsertMSTRows` để đồng bộ tên công ty.

## Correctness Properties

Property 1: Bug Condition - Lưu bền vững, chỉ báo thành công khi máy chủ xác nhận

_For any_ thao tác lưu X mà isBugCondition(X) đúng và máy chủ chấp nhận, luồng đã sửa F' SHALL gửi tới API miền của nhóm, chỉ hiện thông báo thành công sau phản hồi 2xx, và dữ liệu đọc lại qua GET sau khi tải lại trang và sau khi khởi động lại API SHALL bằng trạng thái mong đợi (trước đó cộng thay đổi của X), kèm lịch sử tương ứng (lịch sử phiếu KPI, phiên bản quy tắc, lịch sử gán MST); khi máy chủ từ chối hoặc lỗi, F' SHALL hiện thông báo tiếng Việt, không hiện thông báo thành công, giữ nguyên nội dung đang nhập và không đổi dữ liệu đã lưu.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.13, 2.14, 2.18, 2.21, 2.22, 2.23, 2.24, 2.26, 2.28**

Property 2: Preservation - Hành vi ngoài điều kiện lỗi giữ nguyên

_For any_ đầu vào X mà isBugCondition(X) sai (chỉ đọc, ghi khóa khác, thao tác bị giao diện chặn), luồng đã sửa F' SHALL cho cùng kết quả như F: cùng tên khóa và các trường cũ khi đọc, cùng thông báo chặn, cùng lệnh ghi cho Tổ đội, ghim, cài đặt Điểm KPI +/-, Đại lý HQ và tờ khai.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12, 3.13, 3.14, 3.15**

Property 3: Bug Condition - Ghi trọn vẹn hoặc không ghi gì

_For any_ lệnh ghi của bốn nhóm mà máy chủ gặp lỗi ở bất kỳ câu SQL nào trong giao dịch, dữ liệu đã lưu sau lệnh SHALL bằng dữ liệu trước lệnh (không mất bộ quy tắc, không mất dòng MST, không mất phiếu), và cache phía client SHALL không chứa giá trị chưa được máy chủ xác nhận.

**Validates: Requirements 2.24, 2.29**

Property 4: Bug Condition - Không còn PUT shared-sync cho năm khóa, không unhandled rejection

_For any_ chuỗi thao tác lưu ngẫu nhiên ở bốn nhóm (thành công hoặc thất bại), trình duyệt SHALL không gửi `PUT /api/v4/shared-sync/storage/<k>` với k thuộc {`kpi_adjustments_v1`, `kpi_rules_v2`, `mst_rows_v2`, `mst_history_v1`, `ui_layout_config_v1`}, và SHALL không phát sinh sự kiện `unhandledrejection`.

**Validates: Requirements 2.27**

Property 5: Bug Condition - Lưu Tổ đội giữ liên kết gán MST

_For any_ roster cũ R0, roster mới R1 và tập gán MST M, sau khi lưu R1, mọi dòng trong M có người phụ trách là nhân viên còn mã cũ trong R1 SHALL vẫn trả đúng người phụ trách (tên theo R1) và tổ (tổ của nhân viên trong R1); mã dòng `teams`, `team_members` của tổ và nhân viên còn trong R1 SHALL giữ nguyên; lưu R1 = R0 SHALL không đổi bất kỳ dòng gán MST nào.

**Validates: Requirements 2.16, 2.19**

Property 6: Bug Condition - Lưu gán MST chỉ đụng Đại lý HQ của MST đổi

_For any_ danh mục Đại lý HQ H và lần lưu gán MST S (bảng, từng dòng, đồng bộ Tổ đội, đồng bộ Đại lý HQ), sau S, mọi Đại lý HQ có MST không có giá trị Đại lý HQ đổi trong S SHALL giữ nguyên; S SHALL không gửi `DELETE /api/v4/hq-agencies/...`; S SHALL kết thúc sau một vòng (không gọi lại lưu MST từ luồng Đại lý HQ).

**Validates: Requirements 2.15, 2.17, 2.20**

Property 7: Preservation - Dữ liệu đang có còn nguyên sau triển khai

_For any_ khóa k thuộc {`kpi_adjustments_v1`, `kpi_rules_v2`, `mst_rows_v2`}, sau khi chạy migration và khởi động API mới, GET k SHALL trả cùng số phần tử và mọi trường đã có trước triển khai SHALL bằng giá trị cũ (so `applyFrom` theo phần ngày `yyyy-mm-dd`); số dòng các bảng `kpi_adjustments`, `kpi_rule_sets`, `mst_assignments`, `mst_assignment_events`, `teams`, `team_members` SHALL không đổi trừ dòng người dùng chủ động thêm hoặc xóa.

**Validates: Requirements 2.30**

Property 8: Bug Condition - Máy chủ tự kiểm quyền

_For any_ tài khoản a và thao tác ghi o của bốn nhóm, nếu a không có quyền theo bảng "Quyền dùng cho từng màn" thì máy chủ SHALL trả 403 kèm câu tiếng Việt và không ghi gì, kể cả khi lệnh được gửi thẳng không qua giao diện; máy chủ SHALL chặn duyệt hoặc từ chối phiếu có `createdBy` trùng người gửi, và chỉ cho người tạo xóa phiếu của mình khi phiếu còn "Chờ duyệt".

**Validates: Requirements 2.2, 2.4, 2.6, 2.31**

Property 9: Bug Condition - SQLite dự phòng không báo thành công giả

_For any_ thao tác ghi của bốn nhóm khi API chạy chế độ SQLite, máy chủ SHALL hoặc ghi bền vững, hoặc trả 501 `persistence_unsupported` với câu tiếng Việt; giao diện SHALL hiện câu đó và không báo thành công.

**Validates: Requirements 2.25**

## Fix Implementation

### Nguyên tắc chung cho cả bốn nhóm (Đã chốt)

| Mã | Nguyên tắc |
|---|---|
| N1 | Hàm ghi ở `src/lib/*` là `async`, gọi API miền, **không** gọi `setItem`/`removeItem` của `storageClient`. Cache chỉ đổi bằng `updateCachedItem(<khóa>, <dữ liệu máy chủ trả về>)` **sau** phản hồi 2xx. Lỗi thì ném `V4WriteError` (Bước 0), cache giữ nguyên. |
| N2 | Nơi gọi trong component luôn `await` trong `try/catch`; thông báo thành công đặt **sau** `await`; `catch` hiện `error.message` (đã là tiếng Việt) và không xóa nội dung đang nhập. Nút lưu bị khóa (`disabled`) trong lúc chờ để không gửi trùng. Toast mới dùng `toast.*(msg, { prefix: false })` từ `@/shared/toast`. |
| N3 | Đường đọc không ghi. Không còn ghi nền kiểu `promise.catch(console.error)` ở bốn nhóm. |
| N4 | Máy chủ kiểm quyền trong service của module, không tin giao diện. Thiếu đăng nhập 401, thiếu quyền 403, dữ liệu sai 400 `invalid_request` với câu tiếng Việt (lấy câu đầu tiên của lỗi zod qua `firstZodIssueMessage`), không tìm thấy 404, bị người khác sửa trước 409, chế độ SQLite chưa hỗ trợ 501 `persistence_unsupported`. |
| N5 | Mọi lệnh ghi nhiều câu SQL chạy trong `withPgTransaction`. Store Postgres khai báo `type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>` như `postgresTeamsStore.ts`. |
| N6 | Thay đổi cấu trúc bảng chỉ làm bằng migration đánh số (chạy bởi tài khoản migration qua `.cutover/run-migration.mjs`). Store mới **không** thêm câu `ALTER TABLE` hay `CREATE INDEX` chạy lúc khởi động (tài khoản chạy API trên stack test không sở hữu bảng). Phải chạy migration **trước** khi khởi động API mới: các bộ đọc Postgres hiện nuốt lỗi SQL và trả danh sách rỗng, thiếu cột sẽ làm màn hình trống. Bộ đọc nào bị sửa trong spec này thêm `console.error` trong nhánh `catch` để lỗi không bị giấu. |
| N7 | Phản hồi ghi trả dữ liệu đúng định dạng GET shared-sync của khóa đó, để client đặt thẳng vào cache. |
| N8 | Không thêm dependency. Test Postgres dùng pool giả (fake pool ghi lại câu SQL) như `tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js`; SQL thật được kiểm trên stack test. |

### Bước 0 — Nền chung (đi cùng nhóm ship đầu tiên)

Files:

| File | Việc |
|---|---|
| `src/lib/v4WriteRequest.js` (mới, khoảng 90 dòng) | `requestV4Json(method, url, body, { fetchFn = fetchWithAuth })` và lớp `V4WriteError` (`status`, `code`, `details`, `message`). |
| `server-v4/src/http/zodErrorMessage.ts` (mới, khoảng 25 dòng) | `firstZodIssueMessage(error, fallback)`: trả `issue.message` đầu tiên nếu là câu do schema đặt (tiếng Việt), ngược lại trả `fallback`. |
| `tests/v4WriteRequest.test.js` (mới) | Bảng đầu vào → thông báo bên dưới. |
| `tests/v4SavePathsWriteGuard.test.js` (mới) | Khung test chặn (mục "Chặn tái phát"); `GUARDED_KEYS` ban đầu rỗng, mỗi nhóm thêm khóa của mình khi ship. |

`requestV4Json`:
1. Gửi `fetchFn(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })` (bỏ `body`/header khi `body === undefined`).
2. `fetch` ném lỗi (mất mạng, API tắt) → ném `V4WriteError(0, 'network_error', 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.')`.
3. Đọc JSON an toàn (lỗi parse → `null`).
4. `!response.ok || json?.ok === false` → ném `V4WriteError(status, code, message, details)`, với `message`:
   - `json.error` là chuỗi → dùng chuỗi đó (route lịch sử quy tắc trả dạng này).
   - `json.error.message` có và `code` không thuộc {`validation_error`, `VALIDATION_FAILED`, `internal_error`} và `status < 500` → dùng câu của máy chủ.
   - Ngược lại dùng bảng dự phòng dưới.
5. Thành công → trả `json?.data !== undefined ? json.data : json`.

| Trạng thái | Câu dự phòng |
|---|---|
| 0 | Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại. |
| 400 | Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại. |
| 401 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| 403 | Bạn không có quyền thực hiện thao tác này. |
| 404 | Không tìm thấy dữ liệu cần lưu. Vui lòng tải lại trang. |
| 409 | Dữ liệu đã được người khác chỉnh sửa. Vui lòng tải lại và thử lại. |
| 413 | Dữ liệu gửi lên quá lớn. |
| 501 | Chế độ lưu dự phòng (SQLite) chưa hỗ trợ thao tác này. |
| ≥500 khác | Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau. |

### Nhóm A — Điểm KPI +/- (`cng-g72`)

#### A.1 API máy chủ

Base `/api/v4/kpi-adjustments`. Quyền kiểm trong `KpiAdjustmentsService`.

| Method | Path | Quyền | Việc |
|---|---|---|---|
| POST | `/` | `adjustSubmit` hoặc `adjustApprove` | Tạo phiếu (có sẵn; sửa để lưu người tạo) |
| PATCH | `/:adjustmentId` | `adjustSubmit` hoặc `adjustApprove`; đổi trạng thái qua PATCH cần `adjustApprove` | Sửa phiếu (có sẵn; thêm `expectedVersion`) |
| POST | `/:adjustmentId/status` (mới) | `adjustApprove`; chặn khi `createdBy` = người gửi (QĐ-03) | Duyệt hoặc từ chối, kèm lý do (QĐ-04) |
| DELETE | `/:adjustmentId?expectedVersion=<n>` (mới) | `adjustApprove`: mọi phiếu; còn lại: `adjustSubmit` + `createdBy` = người gửi + `status = 'pending'` (QĐ-02) | Xóa mềm (QĐ-01) |

Schema zod (đặt trong `KpiAdjustmentsController.ts`):

```ts
// PATCH: thêm vào adjustmentBodySchema hiện có
expectedVersion: z.coerce.number().int().positive().optional(),

const adjustmentStatusBodySchema = z.object({
  status: z.enum(['approved', 'rejected'], { message: 'Trạng thái điểm KPI bổ sung không hợp lệ.' }),
  reason: z.string().trim().max(1000, 'Lý do tối đa 1000 ký tự.').optional().default(''),
  expectedVersion: z.coerce.number().int().positive().optional(),
});

const adjustmentDeleteQuerySchema = z.object({
  expectedVersion: z.coerce.number().int().positive().optional(),
});
```

Phản hồi thành công (POST 201, PATCH/status/DELETE 200), `data` là bản ghi theo `sanitizeAdjustment` cộng các trường người tạo:

```json
{
  "ok": true,
  "data": {
    "id": "adj-202611-1732417800000-ab12",
    "category": "support_misc",
    "categoryLabel": "Support Misc",
    "month": "2026-11",
    "status": "rejected",
    "staffName": "Lan",
    "teamName": "Team 1",
    "quantity": 1,
    "unitPoints": 2,
    "totalPoints": 2,
    "note": "Hỗ trợ khách A",
    "references": ["10012345678"],
    "createdAt": "2026-11-24T02:00:00.000Z",
    "createdBy": "nv.lan",
    "updatedAt": "2026-11-24T03:10:00.000Z",
    "updatedBy": "tp.minh",
    "rejectedAt": "2026-11-24T03:10:00.000Z",
    "rejectedBy": "tp.minh",
    "version": 3,
    "history": [
      { "id": "adj-hist-6f1c", "ts": "2026-11-24T02:00:00.000Z", "timestamp": "2026-11-24T02:00:00.000Z", "actor": "nv.lan", "action": "create", "detail": "Hỗ trợ khách A" },
      { "id": "adj-hist-9a2d", "ts": "2026-11-24T03:10:00.000Z", "timestamp": "2026-11-24T03:10:00.000Z", "actor": "tp.minh", "action": "status.rejected", "detail": "Thiếu chứng từ" }
    ]
  }
}
```

DELETE trả `{ "ok": true, "data": { "deleted": true, "id": "...", "deletedAt": "...", "deletedBy": "tp.minh" } }`.

Lỗi:

| HTTP | code | Câu tiếng Việt |
|---|---|---|
| 401 | `auth_required` | Bạn cần đăng nhập để thao tác KPI bổ sung. (có sẵn) |
| 403 | `forbidden` | Bạn không có quyền thao tác điểm KPI bổ sung. (có sẵn) |
| 403 | `forbidden` | Bạn không có quyền duyệt điểm KPI bổ sung. (có sẵn) |
| 403 | `self_approval_forbidden` | Bạn không thể tự duyệt điểm KPI do mình tạo. |
| 403 | `delete_forbidden` | Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt. |
| 400 | `invalid_request` | Câu có sẵn trong `buildStoredRecord` (thiếu loại, tháng sai, tổng điểm ngoài khoảng) hoặc câu zod ở trên |
| 404 | `not_found` | Không tìm thấy điểm KPI bổ sung. (có sẵn; cũng trả khi phiếu đã xóa mềm) |
| 409 | `version_conflict` | Điểm KPI bổ sung đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại. (có sẵn) |
| 501 | `persistence_unsupported` | Chế độ lưu dự phòng (SQLite) chưa hỗ trợ xóa điểm KPI bổ sung. |

Quy tắc service (`server-v4/src/modules/kpi-adjustments/kpiAdjustmentsService.ts`):
1. `updateAdjustment`: nếu `payload.expectedVersion` có và khác `current.version` → 409. Chặn tự duyệt **chỉ khi trạng thái đổi** sang `approved`/`rejected` (hiện chặn cả khi người duyệt sửa phiếu đã duyệt của chính mình). So người bằng `toUsernameKey` (`server-v4/src/modules/auth/authShared.ts:305`). Lý do từ chối không còn lấy từ `note` ở đường này (PATCH giữ `note` là ghi chú).
2. `changeStatus(actor, id, { status, reason, expectedVersion })` (mới): `requireApprover`; đọc `current` (404 nếu không có hoặc đã xóa); `expectedVersion` khác → 409; `toUsernameKey(current.createdBy) === toUsernameKey(actor.username)` → 403 `self_approval_forbidden`; trạng thái không đổi → trả bản ghi hiện tại, không ghi. Ngược lại dựng bản ghi mới bằng `buildStatusChangeRecord` rồi `store.updateAdjustment`.
3. `deleteAdjustment(actor, id, { expectedVersion })` (mới): đọc `current`; quyền theo QĐ-02; `expectedVersion` khác → 409; gọi `store.softDeleteAdjustment({ id, actor: actor.username, deletedAt, expectedVersion: current.version, historyEntry })`.
4. Lịch sử: mọi mục mới dựng bằng `createAdjustmentHistoryEntry({ action, actor, detail, changes })` → `{ id: 'adj-hist-<uuid>', ts, timestamp: ts, actor, action, detail, changes? }`. Giữ `timestamp` để không đổi dữ liệu cũ.
5. `buildStoredRecord`: `createdBy: current?.createdBy ?? actor.username`, `updatedBy: actor.username` (đã có), nay được ghi xuống bảng.

File mới `server-v4/src/modules/kpi-adjustments/kpiAdjustmentStatusChange.ts` (hàm thuần, khoảng 120 dòng): `createAdjustmentHistoryEntry`, `buildStatusChangeRecord(current, { status, reason, actor, now })` (đặt `approvedAt/By` hoặc `rejectedAt/By`, xóa cặp còn lại, `note` giữ nguyên, thêm mục `status.approved` hoặc `status.rejected` với `detail = reason`, `version = current.version + 1`, `updatedAt/By`), `buildDeleteHistoryEntry(actor, now)` (`action: 'delete'`).

#### A.2 Store và repository

Interface (`kpiAdjustmentsStore.ts`): thêm vào `KpiAdjustmentStoredRecord` các trường `deletedAt?`, `deletedBy?`; thêm vào `KpiAdjustmentsStore`:

```ts
softDeleteAdjustment(input: {
  id: string; actor: string; deletedAt: string; expectedVersion: number; historyEntry: unknown;
}): Promise<{ id: string; deletedAt: string; deletedBy: string; version: number }>;
```

PostgreSQL (`postgresKpiAdjustmentsStore.ts`):

| Việc | SQL / thay đổi |
|---|---|
| Ghi người tạo/cập nhật | `toUpsertParams`: tham số 21 = `record.createdBy ?? null`, tham số 23 = `record.updatedBy ?? null`. `ON CONFLICT ... DO UPDATE` đặt `created_by_account_id = COALESCE(kpi_adjustments.created_by_account_id, EXCLUDED.created_by_account_id)` (không ghi đè người tạo). |
| Chặn sửa phiếu đã xóa | Điều kiện cuối câu upsert: `WHERE kpi_adjustments.version = $29 - 1 AND kpi_adjustments.deleted_at IS NULL` (0 dòng → `version_conflict` → 409). |
| Đọc theo mã | `READ_ADJUSTMENT_BY_ID_SQL` thêm `COALESCE(created_by_account_id,'') AS created_by, COALESCE(updated_by_account_id,'') AS updated_by, COALESCE(approved_by_account_id,'') AS approved_by, COALESCE(rejected_by_account_id,'') AS rejected_by` và `AND deleted_at IS NULL`; `normalizeCanonicalAdjustment` đọc `createdBy`, `updatedBy`, `approvedBy`, `rejectedBy` từ các alias này. |
| Xóa mềm | Trong `withPgTransaction`: `UPDATE kpi_adjustments SET deleted_at = $2::timestamptz, deleted_by_account_id = $3, updated_at = $2::timestamptz, updated_by_account_id = $3, history_jsonb = COALESCE(history_jsonb,'[]'::jsonb) \|\| $4::jsonb, version = version + 1 WHERE id = $1 AND deleted_at IS NULL AND version = $5 RETURNING id, version`. 0 dòng → ném `version_conflict`. |

Cột `*_account_id` lưu **tên đăng nhập** (giống `approved_by_account_id` đang làm). Không đổi tên cột.

Bộ đọc `postgresAdjustmentAsyncReader.ts` (GET `kpi_adjustments_v1`, báo cáo, tính KPI máy chủ):
- `SELECT` thêm `created_by`, `updated_by`, `approved_by`, `rejected_by` (alias như trên), `COALESCE(version,1) AS version`.
- `WHERE deleted_at IS NULL` trước `ORDER BY`.
- `buildCanonicalAdjustment` thêm `createdBy`, `updatedBy`, `approvedBy`, `rejectedBy`, `version`.
- Nhánh `catch` thêm `console.error('[kpi-adjustments] read failed', error.message)`.

SQLite (`sqliteKpiAdjustmentsStore.ts`): tạo, sửa, duyệt, từ chối chạy như hiện nay (đã giữ `createdBy`). `softDeleteAdjustment` ném `KpiAdjustmentsHttpError(501, 'persistence_unsupported', 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ xóa điểm KPI bổ sung.')`. `noopKpiAdjustmentsStore.ts`: thêm hàm ném lỗi giống các hàm khác.

#### A.3 Migration `013_kpi_adjustments_soft_delete.ts`

Quy ước cho cả ba migration của spec: viết theo mẫu `012_declaration_events_audit_no_fk.ts` (hằng `up`, `down`, `checksum: computeChecksum(up.trim())`). Nhãn `-- up` / `-- down` trong các khối SQL của tài liệu này chỉ để đọc, không đưa vào chuỗi.

```sql
-- up
ALTER TABLE kpi_adjustments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;
ALTER TABLE kpi_adjustments ADD COLUMN IF NOT EXISTS deleted_by_account_id TEXT NULL;
CREATE INDEX IF NOT EXISTS idx_kpi_adjustments_active_month_status
  ON kpi_adjustments(month_start, status) WHERE deleted_at IS NULL;

-- down
DROP INDEX IF EXISTS idx_kpi_adjustments_active_month_status;
```

`down` cố ý **giữ** hai cột: bỏ cột sẽ làm phiếu đã xóa hiện lại và được cộng vào KPI. Khi hoàn tác mã nguồn (spec `v4-production-write-cutover`, Yêu cầu 8), chạy trước `SELECT id, deleted_by_account_id, deleted_at FROM kpi_adjustments WHERE deleted_at IS NOT NULL` để có danh sách xử lý tay. Đăng ký `migration013` trong `server-v4/src/migration/files/index.ts`.

#### A.4 Client

File mới `src/lib/kpiAdjustments/adjustmentsApi.js` (khoảng 60 dòng):

```js
export function createKpiAdjustmentsApi(fetchFn) → {
  create(payload)                                → requestV4Json('POST',   '/api/v4/kpi-adjustments', payload)
  update(id, payload)                            → requestV4Json('PATCH',  `/api/v4/kpi-adjustments/${enc(id)}`, payload)
  changeStatus(id, { status, reason, expectedVersion }) → requestV4Json('POST', `/api/v4/kpi-adjustments/${enc(id)}/status`, {...})
  remove(id, { expectedVersion })                → requestV4Json('DELETE', `/api/v4/kpi-adjustments/${enc(id)}?expectedVersion=<n>`)
}
```

`src/lib/kpiAdjustments/createStore.js`:
- Tham số: bỏ `setItem`; thêm `adjustmentsApi`. `updateCachedItem` bắt buộc. Thiếu `adjustmentsApi` → các hàm ghi ném `Error('adjustmentsApi chưa được cấu hình.')`.
- Bỏ `persistAdjustments`. Thêm `replaceInCache(record)` (thay hoặc chèn đầu theo `id` vào danh sách đọc từ `getItem(KPI_ADJUSTMENTS_KEY)`, rồi `updateCachedItem`) và `removeFromCache(id)`.
- `saveKpiAdjustment(entry, { actor, permissions })`: giữ kiểm quyền và `normalizeAdjustmentInput` phía client (3.8). Gửi các trường nghiệp vụ: `category, month, staffName, teamName, quantity, unitPoints, extraQuantity, extraUnitPoints, totalPoints` (chỉ khi `permissions.adjustOverridePoints`), `note, mode, licenseCode, companyName, taxCode, references`. Có `current` → `update(id, { ...fields, expectedVersion: current.version })`; không có → `create(fields)`. Không gửi `status` khi tạo (máy chủ đặt `pending` hoặc tự duyệt, 3.5). Khi sửa gửi `status` đúng như biểu mẫu đang làm (`useKpiAdjustmentForm.js:247`: người không có quyền duyệt gửi `pending`, nên sửa phiếu đã duyệt sẽ đưa phiếu về chờ duyệt như hiện nay; máy chủ cho phép đổi về `pending` không cần `adjustApprove`, theo `resolveNextStatus`). Bỏ logic duyệt tự động và dựng lịch sử phía client (máy chủ làm). Thành công → `replaceInCache(record)` rồi trả `record`.
- `updateKpiAdjustmentStatus(id, status, { note, permissions })`: giữ kiểm `adjustApprove` và trạng thái hợp lệ; gọi `changeStatus(id, { status, reason: note, expectedVersion: current.version })`; thành công → `replaceInCache`.
- `removeKpiAdjustment(id, { permissions, actor })`: kiểm sơ bộ theo QĐ-02 bằng `canDeleteAdjustment` (dưới); gọi `remove(id, { expectedVersion })`; thành công → `removeFromCache(id)`, trả `true`.
- `pushAuditLog` giữ nguyên chỗ gọi, đặt **sau** khi API thành công.

`src/lib/kpiAdjustments/settings.js`: bỏ nhánh dự phòng `setItem(KPI_ADJUSTMENT_SETTINGS_KEY, …)` khi thiếu `saveSettingsRemote` (dòng 143-147); thay bằng ném lỗi. Runtime luôn truyền `saveSettingsRemote` (`storeRuntime.js:1501`), nên hành vi thật không đổi; việc này để `createKpiAdjustmentStore` không còn cần `setItem`.

`src/lib/kpiAdjustments/entries.js`:
- `normalizeAdjustmentInput` giữ thêm `version`, `updatedAt`, `updatedBy` từ `input`/`current` vào `payload` (hiện bị bỏ nên client không gửi được `expectedVersion`).
- `normalizeAdjustmentHistoryEntry`: `ts` lấy `entry.ts ?? entry.timestamp` (lịch sử cũ của máy chủ chỉ có `timestamp`, hiện bị thay bằng "bây giờ" mỗi lần đọc).

`src/lib/storeRuntime.js` (chỉ nối dây, khoảng 5 dòng): `createKpiAdjustmentStore({ getItem, refreshSharedKeys, pushAuditLog, normalizeStr, normalizeMST, roundAdjustmentPoint, saveSettingsRemote: putKpiAdjustmentSettings, updateCachedItem, adjustmentsApi: createKpiAdjustmentsApi((...a) => fetchWithAuth(...a)) })` — không còn `setItem`.

File mới `src/components/kpi-adjustments/model/adjustmentPermissions.js`:

```js
export function isOwnAdjustment(item, username)            // so tên đăng nhập không phân biệt hoa thường
export function canDecideAdjustment(item, { username, permissions }) // adjustApprove && !isOwn
export function canDeleteAdjustment(item, { username, permissions }) // adjustApprove || (adjustSubmit && isOwn && status === 'pending')
```

#### A.5 Nơi gọi: chờ và hiện lỗi

| Nơi gọi | Thay đổi |
|---|---|
| `src/components/kpi-adjustments/hooks/useKpiAdjustmentForm.js:293-301` | `await saveKpiAdjustment(...)`; thành công → `setAdjustments(getKpiAdjustments())`, `resetForm()`; lỗi → `setFormError(err.message)`, biểu mẫu giữ nguyên. Thêm state `formSaving` khóa nút Lưu. |
| `src/components/KPIAdjustments.tsx:451-540` | Chuyển `handleDelete`, `handleStatusChange`, `handleBulkStatusChange` sang hook mới `src/components/kpi-adjustments/hooks/useKpiAdjustmentStatusActions.js` (file này giảm khoảng 90 dòng, về dưới 800). |
| Hook mới `useKpiAdjustmentStatusActions` | Đơn lẻ: `await updateKpiAdjustmentStatus` / `await removeKpiAdjustment`; thành công → `setAdjustments(getKpiAdjustments())`; lỗi → `alert(error.message)`. Hàng loạt: bỏ qua phiếu của chính mình (ghi lý do "Bạn không thể tự duyệt điểm KPI do mình tạo."), gửi **tuần tự** từng phiếu, thu `ok`/`failed`; xong gọi `setAdjustments(getKpiAdjustments())`, bỏ chọn phiếu thành công bằng `toggleSelection(id, false)`, phiếu lỗi vẫn chọn; báo `Đã duyệt X/Y phiếu.` (hoặc `Đã từ chối X/Y phiếu.`) và nếu có lỗi thêm từng dòng `• <nhân viên> – <tháng>: <lý do>`. Hộp thoại chi tiết (`handleDetailConfirm`) chỉ đóng khi thành công. |
| `src/components/kpi-adjustments/panels/KpiAdjustmentListPanel.jsx:379-405` | Nhận `currentUsername`; nút Duyệt/Từ chối hiện khi `canDecideAdjustment`; phiếu của chính mình hiện nút bị khóa với `title="Bạn không thể tự duyệt điểm KPI do mình tạo."`; nút Xóa hiện khi `canDeleteAdjustment`. |

#### A.6 File nhóm A chạm

Máy chủ: `013_kpi_adjustments_soft_delete.ts` (mới), `migration/files/index.ts`, `kpiAdjustmentsStore.ts`, `postgresKpiAdjustmentsStore.ts`, `sqliteKpiAdjustmentsStore.ts`, `noopKpiAdjustmentsStore.ts`, `postgresAdjustmentAsyncReader.ts`, `kpiAdjustmentStatusChange.ts` (mới), `kpiAdjustmentsService.ts`, `KpiAdjustmentsController.ts`, `kpiAdjustmentsRoutes.ts`, `kpi-adjustments.module.ts` (thêm 2 route vào `routeGroups`).
Client: `src/lib/kpiAdjustments/{adjustmentsApi.js (mới), createStore.js, entries.js, settings.js}`, `src/lib/storeRuntime.js` (khối `createKpiAdjustmentStore`), `src/components/KPIAdjustments.tsx`, `src/components/kpi-adjustments/hooks/{useKpiAdjustmentForm.js, useKpiAdjustmentStatusActions.js (mới)}`, `src/components/kpi-adjustments/model/adjustmentPermissions.js` (mới), `src/components/kpi-adjustments/panels/KpiAdjustmentListPanel.jsx`.

### Nhóm B — Quy tắc KPI (`cng-stx`)

#### B.1 Định dạng dữ liệu (Đã chốt)

- Một **bộ quy tắc** là object do giao diện dựng (`normalizeRule` ở `src/lib/rules.js:363-430`): `id`, `name`, `description`, `applyFrom` (chuỗi `yyyy-mm-dd` hoặc rỗng), `updatedAt`, `version`, `groups` (bậc điểm dạng `{from, to, add}`), `license`, `bonuses`, có thể thêm trường khác. Máy chủ lưu **nguyên văn** vào `kpi_rule_sets.rules_jsonb`, chỉ ghi đè `version` và `updatedAt`.
- Mã bộ quy tắc (`id` trong JSON, ví dụ `rule-v2`) lưu thêm ở cột mới `kpi_rule_sets.rule_key` (duy nhất). Cột `id` (UUID) là mã dòng nội bộ.
- Bộ mặc định = dòng có `is_active = true`. Thứ tự hiển thị = `version_no` tăng dần; bộ mới lấy `MAX(version_no) + 1`; xóa để lại khoảng trống, không đánh số lại (cột `version_no` có ràng buộc `UNIQUE` không hoãn được).
- Bảng rỗng: GET vẫn trả bộ mặc định của máy chủ (`createDefaultKpiRuleCollection`, `server-v4/src/modules/kpi-rules/kpiRuleDefaults.ts`). Lệnh ghi đầu tiên chèn bộ mặc định này (đúng thứ người dùng đang thấy) rồi mới áp thay đổi, trong cùng giao dịch (2.30).
- Dạng tập quy tắc trả về mọi lệnh ghi = dạng GET `kpi_rules_v2`: `{ "version": 2, "activeId": "<rule_key>", "sets": [<bộ quy tắc nguyên văn>] }`.

#### B.2 API máy chủ

Base `/api/v4/kpi-rules`, bí danh `/api/v4/rules` (đã mount, `build-v4-app.ts`). Quyền ghi: `rulesEdit` hoặc `accountManage` (`requireRulesManage` có sẵn). Đọc lịch sử: đã đăng nhập.

| Method | Path | Việc |
|---|---|---|
| GET | `/history?limit=20&ruleId=<id>` | Lịch sử phiên bản (mặc định đọc từ store khi không có `runtime.getRulesHistory`) |
| POST | `/sets` (mới) | Thêm bộ quy tắc mới (nút "Thêm bộ mới") |
| PUT | `/sets/:ruleId` (mới) | Lưu, import JSON vào bộ hiện tại, khôi phục phiên bản |
| DELETE | `/sets/:ruleId?expectedVersion=<n>` (mới) | Xóa bộ quy tắc |
| POST | `/:ruleSetId/activate` (có sẵn, viết lại) | Đặt mặc định; `ruleSetId` là `rule_key` |
| POST | `/collection/restore` (mới) | Khôi phục toàn bộ từ file sao lưu |
| POST | `/` (có sẵn) | Tạo bản nháp từ bộ đang dùng; giữ hợp đồng, viết lại để chỉ chèn một dòng (không ghi lại các bộ khác) |
| GET | `/` (có sẵn) | Không đổi |

Schema zod (file mới `server-v4/src/modules/kpi-rules/kpiRuleSetSchemas.ts`):

```ts
export const ruleSetPayloadSchema = z.object({
  id: z.string().trim().min(1, 'Thiếu mã bộ quy tắc.').max(120),
  name: z.string().trim().min(1, 'Tên bộ quy tắc KPI không được để trống.').max(200),
  description: z.string().max(2000).optional(),
  applyFrom: z.string().trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Ngày áp dụng phải theo dạng yyyy-mm-dd.').optional(),
  updatedAt: z.string().optional(),
  version: z.coerce.number().int().min(0).optional(),
  groups: z.record(z.string(), z.object({}).passthrough()),
  license: z.object({}).passthrough(),
  bonuses: z.object({}).passthrough(),
}).passthrough();

export const createRuleSetBodySchema = z.object({
  ruleSet: ruleSetPayloadSchema,
  setAsDefault: z.boolean().optional(),
});

export const saveRuleSetBodySchema = z.object({
  ruleSet: ruleSetPayloadSchema,
  expectedVersion: z.coerce.number().int().min(0).optional(),
  setAsDefault: z.boolean().optional(),
  action: z.enum(['save', 'import', 'restore']).default('save'),
  restoredFromVersion: z.coerce.number().int().min(0).optional(),
});

export const restoreCollectionBodySchema = z.object({
  collection: z.object({
    version: z.coerce.number().optional(),
    activeId: z.string().trim().min(1, 'File sao lưu thiếu bộ quy tắc mặc định.'),
    sets: z.array(ruleSetPayloadSchema).min(1, 'File sao lưu không có bộ quy tắc nào.').max(50),
  }),
});

export const ruleHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(20),
  ruleId: z.string().trim().max(120).optional(),
});
```

Quy tắc service (`kpiRulesService.ts`, các hàm thuần đặt ở file mới `kpiRuleSetMutations.ts`):

| Hàm | Quy tắc |
|---|---|
| `createRuleSet(actor, { ruleSet, setAsDefault })` | `ruleSet.id` đã có → 409 `rule_set_exists`. `version = (ruleSet.version ?? 0) + 1` (giống `saveRules` cũ: bản sao kế thừa số của bộ gốc rồi +1). `updatedAt = now`. Chèn; `setAsDefault` → đặt mặc định. Không ghi lịch sử (như `appendHistory: false` cũ). |
| `saveRuleSet(actor, ruleId, body)` | `ruleSet.id !== ruleId` → 400 "Mã bộ quy tắc không khớp đường dẫn.". Không có `ruleId` → 404. `expectedVersion` có và khác `stored.version ?? 0` → 409 `version_conflict`. `version = (stored.version ?? 0) + 1`, `updatedAt = now`. Cập nhật; `setAsDefault` → đặt mặc định. Ghi lịch sử `action` (`save`/`import`/`restore`; KT-13). |
| `deleteRuleSet(actor, ruleId, { expectedVersion })` | Không có → 404. Chỉ còn 1 bộ → 409 `last_rule_set`. `expectedVersion` khác → 409. Xóa; nếu là bộ mặc định → đặt mặc định bộ có `version_no` nhỏ nhất còn lại. Không xóa lịch sử. |
| `activateRuleSet(actor, ruleId)` | Không có → 404. Đã mặc định → trả tập hiện tại, không ghi. |
| `restoreCollection(actor, { collection })` | Mã trùng trong file → 400 `duplicate_rule_id` "File sao lưu có hai bộ quy tắc trùng mã "<id>".". `activeId` không có trong `sets` → dùng bộ đầu tiên (như `normalizeCollection` của client). Thay toàn bộ bảng; giữ `version` theo file; ghi lịch sử `restore_collection` cho từng bộ. |
| `listHistory(query)` | Đọc từ `store.listHistory`; store không hỗ trợ → 501 `persistence_unsupported`. |

Bỏ `lastWrittenCollection` trong `KpiRulesService` (bản sao trong bộ nhớ làm `GET /api/v4/kpi-rules` lệch với GET shared-sync và sai khi chạy nhiều tiến trình). Mọi thao tác đọc tập hiện tại trong giao dịch qua store.

Phản hồi lệnh ghi (POST `/sets` 201, còn lại 200):

```json
{
  "ok": true,
  "data": {
    "collection": {
      "version": 2,
      "activeId": "rule-v2",
      "sets": [
        { "id": "rule-v2", "name": "Rule v2", "applyFrom": "2099-12-31", "version": 4, "updatedAt": "2026-11-24T03:10:00.000Z", "groups": { "group1": { "key": "group1", "tiers": [] } }, "license": {}, "bonuses": {} }
      ]
    },
    "ruleSet": { "id": "rule-v2", "name": "Rule v2", "applyFrom": "2099-12-31", "version": 4 }
  }
}
```

(Ví dụ rút gọn trường; máy chủ trả bộ quy tắc đầy đủ.) DELETE và activate trả `data.collection`, không có `ruleSet`.

Phản hồi lịch sử (giữ dạng `fetchRulesHistoryFromServer` đang đọc ở `src/lib/rules.js:732-790`):

```json
{
  "ok": true,
  "history": [
    { "id": "42", "ruleId": "rule-v2", "version": 4, "name": "Rule v2", "action": "save", "actor": "admin", "savedAt": "2026-11-24T03:10:00.000Z", "rules": { "id": "rule-v2", "name": "Rule v2", "version": 4, "applyFrom": "2099-12-31", "groups": {}, "license": {}, "bonuses": {} } }
  ]
}
```

Lỗi:

| HTTP | code | Câu tiếng Việt |
|---|---|---|
| 400 | `invalid_request` | Câu zod ở trên, hoặc "Mã bộ quy tắc không khớp đường dẫn." |
| 400 | `duplicate_rule_id` | File sao lưu có hai bộ quy tắc trùng mã "<id>". |
| 401 | `auth_required` | Bạn cần đăng nhập để thao tác bộ quy tắc KPI. (có sẵn) |
| 403 | `forbidden` | Bạn không có quyền quản lý bộ quy tắc KPI. (có sẵn) |
| 404 | `not_found` | Không tìm thấy bộ quy tắc KPI. (có sẵn) |
| 409 | `rule_set_exists` | Mã bộ quy tắc đã tồn tại. Vui lòng tải lại trang. |
| 409 | `version_conflict` | Bộ quy tắc "<tên>" đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại. |
| 409 | `last_rule_set` | Không thể xóa bộ quy tắc cuối cùng. |
| 413 | `payload_too_large` | Câu có sẵn trong `largeBodyParser.ts` |
| 501 | `persistence_unsupported` | Chế độ lưu dự phòng (SQLite) chưa lưu lịch sử quy tắc. (chỉ route lịch sử; trả dạng `{ ok:false, error: '<câu>' }` như route lịch sử cũ) |

`server-v4/src/app/largeBodyParser.ts`: thêm `'/api/v4/kpi-rules/collection/restore'` và `'/api/v4/rules/collection/restore'` vào `FILE_IMPORT_BODY_PATHS` (giới hạn 8 MB thay cho 100 KB mặc định; cổng `requireSessionCookie` chỉ chặn POST nên đường này là POST).

#### B.3 Store

Interface (`kpiRulesStore.ts`):

```ts
export type StoredRuleSet = Record<string, unknown> & { id: string; name: string; version?: number };
export type StoredRuleCollection = { version: 2; activeId: string; sets: StoredRuleSet[] };
export type RuleHistoryEntry = {
  id: string; ruleId: string; version: number; name: string;
  action: 'save' | 'import' | 'restore' | 'restore_collection';
  actor: string; savedAt: string; rules: StoredRuleSet;
};

export interface KpiRulesUnitOfWork {
  readonly collection: StoredRuleCollection;          // đã chèn bộ mặc định nếu bảng rỗng
  insertRuleSet(ruleSet: StoredRuleSet): Promise<void>;
  updateRuleSet(ruleSet: StoredRuleSet): Promise<void>;
  deleteRuleSet(ruleId: string): Promise<void>;
  setActive(ruleId: string): Promise<void>;
  replaceAll(collection: StoredRuleCollection): Promise<void>;
  appendHistory(entry: Omit<RuleHistoryEntry, 'id' | 'savedAt'>): Promise<void>;
  readCollection(): Promise<StoredRuleCollection>;    // đọc lại sau khi áp, trong cùng giao dịch
}

export interface KpiRulesStore {
  writeRuleCollection(collection: KpiRuleCollection): Promise<KpiRuleCollection>; // giữ cho tương thích
  runInTransaction<T>(work: (uow: KpiRulesUnitOfWork) => Promise<T>): Promise<T>;
  listHistory?(query: { limit: number; ruleId?: string }): Promise<RuleHistoryEntry[]>;
}
```

PostgreSQL (`postgresKpiRulesStore.ts`, viết lại, khoảng 260 dòng). `runInTransaction` = `withPgTransaction` + các câu:

| Bước | SQL |
|---|---|
| Khóa | `SELECT pg_advisory_xact_lock(hashtext('kpi_rule_sets'))` |
| Đọc | `SELECT id::text AS row_id, version_no, rule_key, rules_jsonb, is_active FROM kpi_rule_sets ORDER BY version_no ASC` |
| Bảng rỗng | `INSERT` bộ mặc định với `rule_key = 'rule-v2'`, `version_no = 1`, `is_active = true` |
| Chèn | `INSERT INTO kpi_rule_sets (id, version_no, rule_key, name, rules_jsonb, is_active, created_at) VALUES ($1::uuid, (SELECT COALESCE(MAX(version_no),0)+1 FROM kpi_rule_sets), $2, $3, $4::jsonb, FALSE, NOW())` (`$1 = randomUUID()`) |
| Sửa | `UPDATE kpi_rule_sets SET name = $2, rules_jsonb = $3::jsonb WHERE rule_key = $1` |
| Xóa | `DELETE FROM kpi_rule_sets WHERE rule_key = $1` |
| Đặt mặc định | `UPDATE kpi_rule_sets SET is_active = (rule_key = $1), activated_at = CASE WHEN rule_key = $1 THEN NOW() ELSE activated_at END WHERE is_active OR rule_key = $1` |
| Thay toàn bộ | `DELETE FROM kpi_rule_sets` rồi chèn lần lượt với `version_no = 1..n` |
| Lịch sử | `INSERT INTO kpi_rule_set_history (rule_key, rule_version, name, action, snapshot, actor_username) VALUES ($1, $2, $3, $4, $5::jsonb, $6)` |
| Đọc lịch sử | `SELECT id::text, rule_key, rule_version, name, action, snapshot, actor_username, saved_at FROM kpi_rule_set_history WHERE ($1::text IS NULL OR rule_key = $1) ORDER BY saved_at DESC, id DESC LIMIT $2` |

`writeRuleCollection` cũ chuyển thành `runInTransaction(uow => uow.replaceAll(...))` (bỏ xóa-rồi-chèn ngoài giao dịch). Lỗi `23505` (trùng `rule_key`) → 409 `rule_set_exists`.

Tập trả về dựng bằng cùng hàm của bộ đọc: xuất `buildRuleCollection` từ `postgresKpiRulesAsyncReader.ts` và dùng lại trong `uow.readCollection()`.

Bộ đọc `postgresKpiRulesAsyncReader.ts`: `applyFrom` trả **phần ngày** — nếu chuỗi khớp `^\d{4}-\d{2}-\d{2}` thì lấy 10 ký tự đầu, ngược lại `''`; không đổi sang dấu thời gian ISO nữa (sửa lệch hiển thị ở 2.7; dữ liệu cũ dạng `2099-12-31T00:00:00.000Z` vẫn ra đúng ngày). Fallback `activated_at` cho `applyFrom` bỏ (ngày kích hoạt không phải ngày áp dụng). Nhánh `catch` thêm `console.error`.

SQLite (`sqliteKpiRulesStore.ts`): `runInTransaction` đọc tập hiện tại từ `kv_store` khóa `kpi_rules_v2` (rỗng → bộ mặc định), áp các thao tác trên bản sao trong bộ nhớ, cuối cùng gọi `writeRuleCollection` có sẵn; `appendHistory` không làm gì; không cài `listHistory` (route trả 501). `noopKpiRulesStore.ts`: `runInTransaction` ném lỗi "chưa cấu hình" như hiện tại.

#### B.4 Migration `014_kpi_rule_sets_history.ts`

```sql
-- up
ALTER TABLE kpi_rule_sets ADD COLUMN IF NOT EXISTS rule_key TEXT NULL;
UPDATE kpi_rule_sets
   SET rule_key = COALESCE(NULLIF(rules_jsonb->>'id', ''), id::text)
 WHERE rule_key IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_kpi_rule_sets_rule_key ON kpi_rule_sets(rule_key);
CREATE TABLE IF NOT EXISTS kpi_rule_set_history (
  id BIGSERIAL PRIMARY KEY,
  rule_key TEXT NOT NULL,
  rule_version INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  snapshot JSONB NOT NULL,
  actor_username TEXT NOT NULL,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kpi_rule_set_history_saved_at
  ON kpi_rule_set_history(saved_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_kpi_rule_set_history_rule_key
  ON kpi_rule_set_history(rule_key, saved_at DESC);

-- down
DROP TABLE IF EXISTS kpi_rule_set_history;
DROP INDEX IF EXISTS uq_kpi_rule_sets_rule_key;
ALTER TABLE kpi_rule_sets DROP COLUMN IF EXISTS rule_key;
```

Không có khóa ngoại từ lịch sử sang `kpi_rule_sets`: xóa bộ quy tắc không xóa lịch sử. QĐ-09: không có bước dọn lịch sử. Nếu bảng đang có hai dòng cùng `rules_jsonb->>'id'`, câu `CREATE UNIQUE INDEX` lỗi và cả migration hoàn tác (không mất dữ liệu); người vận hành sửa trùng rồi chạy lại. Stack test đang có 0 dòng.

#### B.5 Client

File mới `src/lib/rulesApi.js` (khoảng 70 dòng), dùng `requestV4Json`:

```js
createRuleSet({ ruleSet, setAsDefault })                                  → POST   /api/v4/kpi-rules/sets
saveRuleSet(ruleId, { ruleSet, expectedVersion, setAsDefault, action, restoredFromVersion }) → PUT /api/v4/kpi-rules/sets/:ruleId
deleteRuleSet(ruleId, { expectedVersion })                                → DELETE /api/v4/kpi-rules/sets/:ruleId?expectedVersion=n
activateRuleSet(ruleId)                                                   → POST   /api/v4/kpi-rules/:ruleId/activate
restoreRuleCollection(collection)                                         → POST   /api/v4/kpi-rules/collection/restore
```

`API_V4_ROUTES.rules` (`src/lib/apiRoutes.js`) thêm `sets`, `collectionRestore`, `activate(id)`.

Tách file (rules.js hiện 1681 dòng): chuyển các hàm ghi sang file mới `src/lib/rulesMutations.js`; `src/lib/rules.js` `export { saveRules, restoreRuleVersion, setDefaultRule, deleteRule, restoreRuleCollection, addRuleSet } from './rulesMutations.js'` để nơi gọi và test không đổi import.

| Hàm (`src/lib/rulesMutations.js`) | Hành vi mới |
|---|---|
| `saveRules(rule, { actor, recalcFrom, setAsDefault, action = 'save' })` | Chuẩn hóa bằng `normalizeRule`; bộ chưa có trong tập → `createRuleSet`, có rồi → `saveRuleSet(id, { ruleSet, expectedVersion: <version đã tải>, setAsDefault, action })`. Thành công → `updateCachedItem(RULES_KEY, data.collection)` và cập nhật khóa phụ `kpi_rules` (bộ đang dùng, chỉ cache, như `persistCollectionAsync` cũ); `recalcKPIFrom` chạy **sau** khi lưu thành công (3.10); `pushAuditLog`; trả `data.ruleSet`. Lỗi → ném, cache không đổi. Bỏ tham số `appendHistory` (máy chủ ghi lịch sử). |
| `addRuleSet(template, { actor })` | `createRuleSet`; trả bộ máy chủ đã lưu (có `id`). |
| `restoreRuleVersion(snapshot, { actor, setAsDefault })` | `saveRuleSet(snapshot.id, { ruleSet: snapshot, action: 'restore', restoredFromVersion: snapshot.version, setAsDefault })` (không gửi `expectedVersion`: khôi phục là ghi đè có chủ đích sau khi người dùng xác nhận). Trả bộ có `version` mới (sửa chữ "undefined" ở 1.10). |
| `setDefaultRule(ruleId, { actor })` | async; `activateRuleSet`; cập nhật cache; trả tập. |
| `deleteRule(ruleId, { actor })` | async; giữ chặn phía client "Không thể xóa bộ quy tắc cuối cùng" (3.9); `deleteRuleSet(id, { expectedVersion })`; cập nhật cache; trả tập. |
| `restoreRuleCollection(input, { actor })` | async; `normalizeCollection(input)` phía client như cũ; `restoreRuleCollection`; cập nhật cache; trả tập. |

`src/lib/rules.js`:
- `loadRuleCollection` chỉ đọc và chuẩn hóa trong bộ nhớ; xóa các lệnh gọi `persistCollectionSync` ở dòng 575, 611, 627 (đọc), 645 (`rollbackLegacyRules`), 1042 (`setDefaultRule`), 1100 (`restoreRuleCollection`), 1586 (`deleteRule`). Xóa `persistCollectionSync` (dòng 513) và `persistCollectionAsync` (dòng 504).
- `rollbackLegacyRules` (không còn nơi gọi): chỉ dựng tập trong bộ nhớ và trả `{ success, data }`, không ghi.
- `appendHistory` cục bộ bỏ; sau khi ghi thành công, hook tải lại lịch sử từ máy chủ (effect hiện có chạy lại khi `version` đổi).
- Sửa nhỏ kèm test (lỗi phát hiện khi đọc mã): `normalizeGroup` đọc `tier.to == null` là `Number.POSITIVE_INFINITY`. Hiện `JSON.stringify(Infinity)` ra `null`, đọc lại thành `0` nên bậc "từ X trở lên" mất tác dụng sau mỗi lần lưu.

`src/lib/rulesPersistence.js`: thay `setItem` bằng `updateCachedItem`; `setRules(value)` chỉ ghi cache (đổi tên nội bộ thành `setRulesCache`, `storeRuntime.setRules` gọi hàm này và có chú thích "chỉ cache"). `storeRuntime.js:1434-1440` truyền `updateCachedItem` thay `setItem`.

#### B.6 Nơi gọi: chờ và hiện lỗi (`src/components/rules-editor/hooks/useRulesEditorWorkflow.js`)

Thêm state `saving` (khóa các nút ghi khi đang gửi).

| Hàm | Thay đổi |
|---|---|
| `handleSave` (`:234-256`) | `await saveRules(...)` trong `try`; thành công → `setVersion(+1)`, `setDirty(false)`, alert "Đã lưu bộ quy tắc <tên>…" như cũ; lỗi → `alert(error.message)`, giữ `rule` và `dirty` (bản nháp còn nguyên). |
| `handleSetDefault`, `handleSetDefaultButton` (`:264-280`) | `await setDefaultRule`; chỉ `setCollection`/`setActiveTab`/alert "Đã đặt … làm bộ quy tắc mặc định." sau khi thành công; lỗi → alert lỗi, ô chọn trở lại `collection.activeId` cũ. |
| `handleDeleteRule` (`:281-317`) | `await deleteRule`; alert "Đã xóa bộ quy tắc <tên>." sau thành công. |
| `handleRestoreEntry` (`:168-209`) | `const restored = await restoreRuleVersion(...)`; toast "Đã khôi phục phiên bản <restored.version> của <restored.name>." |
| `importCurrentRule` (`:322-354`) | `reader.onload` async; `await saveRules({ ...parsed, id: rule.id }, { actor, action: 'import' })`; JSON hỏng → "File JSON không hợp lệ."; lỗi máy chủ → `toast.error(error.message, { prefix: false })`. |
| `importAllRules` (`:361-409`) | `await restoreRuleCollection(...)`; JSON hỏng → "File sao lưu không hợp lệ."; lỗi máy chủ → `toast.error(error.message, { prefix: false })`. |
| `handleAddRule` (`:410-420`) | async; `const saved = await addRuleSet(template, { actor })`; rồi mới `setActiveTab(saved.id)`, `setVersion(+1)` (sửa 1.11). |

#### B.7 File nhóm B chạm

Máy chủ: `014_kpi_rule_sets_history.ts` (mới), `migration/files/index.ts`, `kpiRulesStore.ts`, `postgresKpiRulesStore.ts`, `sqliteKpiRulesStore.ts`, `noopKpiRulesStore.ts`, `postgresKpiRulesAsyncReader.ts`, `kpiRuleSetSchemas.ts` (mới), `kpiRuleSetMutations.ts` (mới), `kpiRulesService.ts`, `KpiRulesController.ts`, `kpiRulesRoutes.ts`, `kpi-rules.module.ts`, `app/largeBodyParser.ts` (2 dòng).
Client: `src/lib/{rulesApi.js (mới), rulesMutations.js (mới), rules.js, rulesPersistence.js, apiRoutes.js}`, `src/lib/storeRuntime.js` (khối `createRulesPersistenceStore`, `setRules`), `src/components/rules-editor/hooks/useRulesEditorWorkflow.js`.

### Nhóm C — Gán MST & HQ (`cng-il0`, gồm sửa 1.19 và 1.20)

Nhóm C ship theo hai bước trong cùng bead: **C1** sửa 1.19 (Tổ đội giữ mã dòng) và **C2** đường ghi MST, lịch sử, đồng bộ, sửa 1.20. C1 phải lên trước C2 (C1 vô hại khi đứng một mình vì hiện `mst_assignments` đang rỗng).

#### C.1 Quy ước dữ liệu gán MST (Đã chốt)

| Trường giao diện (`mst_rows_v2`) | Cột lưu | Ghi chú |
|---|---|---|
| `mst` | `tax_code` | Chỉ chữ số (như `normalizeMST`) |
| `company` | `company_name` | |
| `person_import` | `import_member_id` + `person_import_name` | Khớp tên với nhân viên Tổ đội → lưu khóa ngoại; luôn lưu tên đã nhập vào cột tên (QĐ-06) |
| `person_export` | `export_member_id` + `person_export_name` | như trên |
| `team` | `team_id` + `team_name` | Khớp tên tổ → lưu khóa ngoại; luôn lưu tên |
| `effective_from`, `effective_to` | `valid_during = daterange(from, to, '[]')` | Rỗng = không giới hạn (`NULL`). PostgreSQL lưu chuẩn dạng `[from, to+1)` |
| `status` | `status` | Lưu nhãn giao diện ("Đã gán nhân viên"/"Chưa gán nhân viên"); rỗng → máy chủ tự đặt theo luật 3.11 |

So khớp tên: bỏ dấu, chữ thường, gộp khoảng trắng (giống `normalizeName` của `src/lib/teamRoster.js`); nhân viên đầu tiên theo thứ tự tổ rồi thứ tự thành viên thắng (giống `mapMemberNamesToTeams`).

Đọc ra (bộ đọc `postgresMstAssignmentAsyncReader.ts`, viết lại SQL):

```sql
SELECT ma.tax_code AS mst,
       ma.company_name AS company,
       COALESCE(NULLIF(im.full_name, ''), ma.person_import_name, '') AS person_import,
       COALESCE(NULLIF(em.full_name, ''), ma.person_export_name, '') AS person_export,
       COALESCE(NULLIF(t.name, ''), ma.team_name, '') AS team,
       COALESCE(lower(ma.valid_during)::text, '') AS effective_from,
       CASE WHEN upper_inf(ma.valid_during) THEN ''
            ELSE COALESCE((upper(ma.valid_during) - 1)::text, '') END AS effective_to,
       COALESCE(ma.status, '') AS status
FROM mst_assignments ma
LEFT JOIN team_members im ON im.id = ma.import_member_id
LEFT JOIN team_members em ON em.id = ma.export_member_id
LEFT JOIN teams t ON t.id = ma.team_id
ORDER BY ma.tax_code ASC, lower(ma.valid_during) ASC NULLS FIRST, upper(ma.valid_during) ASC NULLS LAST
```

`upper - 1` sửa lệch +1 ngày (KT-07). Nhánh `catch` thêm `console.error`. Bộ đọc thêm hàm `readHistoryEntries(limit = 500)` (interface `MstAssignmentAsyncReader` thêm hàm này; bộ đọc snapshot SQLite và noop trả `[]`):

```sql
SELECT id, tax_code, event_type, payload, actor_username, occurred_at
FROM mst_assignment_events
ORDER BY occurred_at DESC, id DESC
LIMIT $1
```

ánh xạ sang dạng `mst_history_v1` mà `getMSTHistoryEntries` đang đọc: `{ id: 'mst-evt-<id>', mst: tax_code, field: payload.field, from: payload.from, to: payload.to, actor: actor_username, timestamp: occurred_at ISO, rowKey: payload.rowKey, type: event_type }`.

#### C.2 Migration `015_mst_assignments_write_path.ts`

```sql
-- up
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS person_import_name TEXT NOT NULL DEFAULT '';
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS person_export_name TEXT NOT NULL DEFAULT '';
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS team_name TEXT NOT NULL DEFAULT '';
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS created_by_username TEXT NULL;
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS updated_by_username TEXT NULL;
UPDATE mst_assignments ma SET person_import_name = tm.full_name
  FROM team_members tm WHERE tm.id = ma.import_member_id AND ma.person_import_name = '';
UPDATE mst_assignments ma SET person_export_name = tm.full_name
  FROM team_members tm WHERE tm.id = ma.export_member_id AND ma.person_export_name = '';
UPDATE mst_assignments ma SET team_name = t.name
  FROM teams t WHERE t.id = ma.team_id AND ma.team_name = '';
CREATE UNIQUE INDEX IF NOT EXISTS uq_mst_assignments_tax_code_valid_during
  ON mst_assignments(tax_code, valid_during);
ALTER TABLE mst_assignment_events DROP CONSTRAINT IF EXISTS mst_assignment_events_assignment_id_fkey;
ALTER TABLE mst_assignment_events ADD COLUMN IF NOT EXISTS tax_code TEXT NOT NULL DEFAULT '';
UPDATE mst_assignment_events e SET tax_code = ma.tax_code
  FROM mst_assignments ma WHERE ma.id = e.assignment_id AND e.tax_code = '';
CREATE INDEX IF NOT EXISTS idx_mst_assignment_events_occurred_at
  ON mst_assignment_events(occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_mst_assignment_events_tax_code
  ON mst_assignment_events(tax_code, occurred_at DESC);

-- down
DROP INDEX IF EXISTS idx_mst_assignment_events_tax_code;
DROP INDEX IF EXISTS idx_mst_assignment_events_occurred_at;
DROP INDEX IF EXISTS uq_mst_assignments_tax_code_valid_during;
```

- Các câu `UPDATE` sao tên đang hiện (qua join) sang cột tên, nên GET trả đúng như trước.
- Bỏ khóa ngoại `ON DELETE CASCADE` của sự kiện để xóa dòng MST không xóa lịch sử của dòng đó (cùng cách migration 012 làm với `declaration_events`).
- `down` giữ cột (bỏ cột làm mất tên đã nhập chưa có trong Tổ đội) và không khôi phục khóa ngoại (sự kiện của dòng đã xóa sẽ chặn việc thêm lại).
- Khóa duy nhất `(tax_code, valid_during)` là luật 3.11 "chặn hai dòng trùng MST + hiệu lực". Có dòng trùng thì migration lỗi và hoàn tác; stack test đang 0 dòng.
- Mọi câu chạy lại được nhiều lần (idempotent) nhờ `IF EXISTS`/`IF NOT EXISTS` và điều kiện `WHERE … = ''`; không cần khối `DO $$ … $$`.

#### C.3 Sửa 1.19 — lưu Tổ đội giữ mã dòng (C1)

Viết lại `PostgresTeamsStore.writeRoster` (`server-v4/src/modules/teams/postgresTeamsStore.ts:63-110`) và thêm hàm mới trong interface `TeamsStore` (`teamsStore.ts`):

```ts
writeRosterWithSync(roster: TeamRoster, options?: { actor?: string }):
  Promise<{ roster: TeamRoster; mstSync: { status: 'synced' | 'unsupported'; updatedRows: number; historyCount: number } }>;
// writeRoster(roster) giữ chữ ký cũ: gọi writeRosterWithSync(roster, { actor: 'system' }) và trả .roster
```

Trong một `withPgTransaction`:

| Bước | Việc |
|---|---|
| 1 | `SELECT pg_advisory_xact_lock(hashtext('team_roster'))` |
| 2 | Đọc `SELECT id, legacy_team_id FROM teams WHERE snapshot_key = 'active'` và `SELECT id, team_id, legacy_member_id, full_name FROM team_members WHERE snapshot_key = 'active'` |
| 3 | Ghép mã: tổ có `legacy_team_id` trùng → dùng lại `id` cũ, không có → `randomUUID()`. Nhân viên: dùng lại `id` cũ đầu tiên chưa dùng có cùng `legacy_member_id`; nếu `legacy_member_id` rỗng thì ghép theo (tổ cũ của dòng, tên đã chuẩn hóa); không ghép được → `randomUUID()` |
| 4 | `INSERT INTO teams (...) VALUES (...) ON CONFLICT (id) DO UPDATE SET legacy_team_id = EXCLUDED.legacy_team_id, name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, active = 1, updated_at = EXCLUDED.updated_at` cho từng tổ |
| 5 | Tương tự cho `team_members`, cập nhật cả `team_id` (nhân viên chuyển tổ giữ nguyên `id`) |
| 6 | `DELETE FROM team_members WHERE snapshot_key = 'active' AND NOT (id = ANY($1::text[]))` (danh sách id còn giữ) |
| 7 | `DELETE FROM teams WHERE snapshot_key = 'active' AND NOT (id = ANY($1::text[]))`. Thứ tự 5 trước 7 bắt buộc: nhân viên chuyển khỏi tổ bị xóa phải đổi `team_id` trước, nếu không khóa ngoại `ON DELETE CASCADE` xóa luôn nhân viên |
| 8 | Đồng bộ gán MST (C.6) trong cùng giao dịch, trả `mstSync` |

Nhân viên bị xóa khỏi Tổ đội: khóa ngoại trên `mst_assignments` thành `NULL` (`ON DELETE SET NULL`), nhưng cột tên chụp lại vẫn giữ tên, nên gán MST vẫn hiện tên cũ (QĐ-06), không mất dữ liệu.

SQLite (`sqliteTeamsStore.ts`): `writeRosterWithSync` gọi ghi roster như cũ, trả `mstSync: { status: 'unsupported', updatedRows: 0, historyCount: 0 }`. `noopTeamsStore.ts`: thêm hàm ném lỗi. `TeamsService.replaceRoster` (`/api/v4/teams`) gọi `writeRosterWithSync(roster, { actor: actor.username })`, phản hồi giữ nguyên.

#### C.4 API máy chủ (C2)

Base `/api/v4/mst-assignments`. Router đổi chữ ký `buildMstAssignmentsRouter(domainModule, reader, store?, authStore?)`; `build-v4-app.ts` truyền `persistence.mstAssignmentsStore`, `persistence.authStore`. Quyền ghi: `mstEdit` hoặc `accountManage` (giống `HqAgenciesService.requireManage`).

| Method | Path | Quyền | Việc |
|---|---|---|---|
| GET | `/` , `/resolve` | không đổi | không đổi |
| GET | `/history?mst=<mst>&limit=500` | đã đăng nhập | Lịch sử gán MST, dạng `mst_history_v1` |
| POST | `/batch` (mới) | `mstEdit` hoặc `accountManage` | Ghi một lô thay đổi (bảng, từng dòng, sau import) |
| POST | `/company-sync` (mới) | `mstEdit` hoặc `accountManage` | Đổi `company_name` của mọi dòng theo MST (từ trang Đại lý HQ) |
| PUT | `/api/v4/shared-sync/storage/team_roster_v1` (giữ) | `teamsEdit` hoặc `accountManage` (KT-14) | Lưu Tổ đội + đồng bộ gán MST (QĐ-05) |

Cập nhật `mst-assignments.module.ts`: thay hai route giữ chỗ `POST /` và `PATCH /:assignmentId` bằng `POST /batch`, `POST /company-sync`; giữ `GET /history`.

`server-v4/src/app/largeBodyParser.ts`: thêm `'/api/v4/mst-assignments/batch'` vào `FILE_IMPORT_BODY_PATHS` (bảng MST sau import có thể vượt 100 KB).

Schema zod (file mới `server-v4/src/modules/mst-assignments/mstAssignmentSchemas.ts`):

```ts
const isoDateOrEmpty = z.string().trim()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Ngày phải theo dạng yyyy-mm-dd.').default('');

export const mstRowSchema = z.object({
  mst: z.string().trim().transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length >= 1 && v.length <= 20, 'MST không hợp lệ.'),
  company: z.string().trim().max(500).default(''),
  person_import: z.string().trim().max(200).default(''),
  person_export: z.string().trim().max(200).default(''),
  team: z.string().trim().max(200).default(''),
  effective_from: isoDateOrEmpty,
  effective_to: isoDateOrEmpty,
  status: z.string().trim().max(100).default(''),
});

export const mstRowKeySchema = mstRowSchema.pick({ mst: true, effective_from: true, effective_to: true });

export const mstChangeSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('create'), row: mstRowSchema }),
  z.object({ op: z.literal('update'), key: mstRowKeySchema, expected: mstRowSchema, row: mstRowSchema }),
  z.object({ op: z.literal('delete'), key: mstRowKeySchema, expected: mstRowSchema }),
]);

export const mstBatchBodySchema = z.object({
  changes: z.array(mstChangeSchema).min(1, 'Không có thay đổi để lưu.').max(10000, 'Mỗi lần lưu tối đa 10000 dòng thay đổi.'),
  source: z.enum(['table', 'row', 'import']).default('table'),
  detail: z.string().trim().max(300).optional(),
});

export const mstCompanySyncBodySchema = z.object({
  items: z.array(z.object({
    mst: mstRowSchema.shape.mst,
    company: z.string().trim().min(1).max(500),
  })).min(1).max(10000),
});

export const mstHistoryQuerySchema = z.object({
  mst: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(500),
});
```

Quy tắc `POST /batch` (service `mstAssignmentsService.ts` thêm `applyChanges`; hàm thuần ở file mới `mstAssignmentChanges.ts`):
1. Kiểm từng thay đổi: `effective_to` có và nhỏ hơn `effective_from` → 400 "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu (MST <mst>)." Hai thay đổi trong lô cùng khóa đích → 409 `mst_row_conflict`.
2. Trong giao dịch, khóa `pg_advisory_xact_lock(hashtext('mst_assignments'))`; đọc **một lần** các dòng của mọi MST trong lô (`WHERE tax_code = ANY($1)`) bằng phép chiếu giống bộ đọc (tên qua join, rơi về cột tên), cùng `id` dòng.
3. `create`: khóa đã có → 409 `mst_row_conflict`.
4. `update`/`delete`: khóa không có → 404 `mst_row_not_found`; giá trị hiện tại (sau trim) khác `expected` ở bất kỳ trường nào → 409 `mst_row_stale`. `update` đổi khóa sang khóa đã có của dòng khác → 409 `mst_row_conflict`.
5. Giải tên → khóa ngoại theo C.1; `status` rỗng → "Đã gán nhân viên" nếu có đủ hai người, ngược lại "Chưa gán nhân viên".
6. Ghi theo lô (tối đa 4 câu): `INSERT … SELECT FROM unnest(...)`, `UPDATE mst_assignments ma SET … FROM unnest(...) u WHERE ma.id = u.id`, `DELETE FROM mst_assignments WHERE id = ANY($1)`, `INSERT INTO mst_assignment_events (assignment_id, tax_code, event_type, payload, actor_username, occurred_at) SELECT … FROM unnest(...)`. Lỗi `23505` ở khóa duy nhất → 409 `mst_row_conflict`.
7. Lịch sử: tính đúng như `diffMSTRows` hiện tại (`src/lib/mstAssignments.js`): trường theo dõi `person_import`, `person_export`, `effective_from`, `effective_to`; dòng mới → một sự kiện `create` cho mỗi trường có giá trị; dòng sửa cùng khóa → `update` cho mỗi trường đổi; dòng xóa → `delete` cho mỗi trường có giá trị; sửa **đổi khóa** → `delete` theo khóa cũ + `create` theo khóa mới (vì `diffMSTRows` so theo khóa). `payload = { field, from, to, rowKey, mst }`.
8. Phản hồi gửi kèm toàn bộ danh sách dòng sau khi ghi (phép chiếu của bộ đọc), để client đặt vào cache.

```json
{
  "ok": true,
  "data": {
    "created": 1, "updated": 2, "deleted": 0, "historyCount": 5,
    "rows": [
      { "mst": "0101234567", "company": "Công ty A", "person_import": "Phương", "person_export": "Hạnh",
        "team": "Team 1", "effective_from": "2026-01-01", "effective_to": "", "status": "Đã gán nhân viên" }
    ]
  }
}
```

Lỗi theo dòng có `details`: `{ "ok": false, "error": { "code": "mst_row_stale", "message": "…", "details": { "index": 3, "mst": "0101234567", "effective_from": "2026-01-01", "effective_to": "" } } }`.

`POST /company-sync`: trong giao dịch có khóa `mst_assignments`, `UPDATE mst_assignments ma SET company_name = u.company, updated_by_username = $3 FROM unnest($1::text[], $2::text[]) AS u(tax_code, company) WHERE ma.tax_code = u.tax_code AND ma.company_name <> u.company`. Không ghi lịch sử (tên công ty không phải trường theo dõi, như hiện nay). Phản hồi `{ "ok": true, "data": { "updated": 4, "rows": [ ... ] } }`.

Lỗi nhóm C:

| HTTP | code | Câu tiếng Việt |
|---|---|---|
| 400 | `invalid_request` | Câu zod ở trên; "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu (MST <mst>)." |
| 401 | `auth_required` | Bạn cần đăng nhập để thao tác gán MST. |
| 403 | `forbidden` | Bạn không có quyền cập nhật gán MST. |
| 403 | `forbidden` | Bạn không có quyền quản lý tổ đội. (lưu Tổ đội qua shared-sync; câu có sẵn trong `teamsService.ts`) |
| 404 | `mst_row_not_found` | Không tìm thấy bản ghi gốc của MST <mst> (<từ>–<đến>). Hãy tải lại trang trước khi cập nhật. |
| 409 | `mst_row_conflict` | MST <mst> với ngày áp dụng <từ>–<đến> trùng với dòng khác. |
| 409 | `mst_row_stale` | Dòng MST <mst> đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại. |
| 413 | `payload_too_large` | Câu có sẵn trong `largeBodyParser.ts` |
| 501 | `persistence_unsupported` | Chế độ lưu dự phòng (SQLite) chưa hỗ trợ lưu gán MST. |

Ngày trong câu hiện `dd/mm/yyyy`; ngày rỗng hiện "không giới hạn".

#### C.5 Store

File mới `server-v4/src/modules/mst-assignments/mstAssignmentsStore.ts`:

```ts
export interface MstAssignmentsStore {
  applyChanges(input: { changes: MstChange[]; actor: string; now: string }): Promise<MstBatchResult>;
  syncCompanyNames(input: { items: Array<{ mst: string; company: string }>; actor: string }): Promise<{ updated: number; rows: MstRow[] }>;
}
export function createUnsupportedMstAssignmentsStore(): MstAssignmentsStore; // ném 501 persistence_unsupported
```

`postgresMstAssignmentsStore.ts` (mới, khoảng 300 dòng) cài theo C.4. File mới `mstRosterSync.ts` chứa `syncMstAssignmentsWithRoster(client, { actor, now })` dùng chung cho C.6.

`runtimePersistence.ts`: thêm trường `mstAssignmentsStore: MstAssignmentsStore`; chế độ Postgres `new PostgresMstAssignmentsStore(pool)`, chế độ SQLite `createUnsupportedMstAssignmentsStore()`. Các test truyền `persistence` thiếu trường này: router dùng `createUnsupportedMstAssignmentsStore()` khi `store` không có.

#### C.6 Đồng bộ Tổ đội → gán MST trong cùng giao dịch (QĐ-05)

`syncMstAssignmentsWithRoster(client, { actor, now })`, gọi ở bước 8 của C.3 sau khi đã có khóa `team_roster`:
1. Lấy khóa `pg_advisory_xact_lock(hashtext('mst_assignments'))` (luôn theo thứ tự `team_roster` rồi `mst_assignments` để không kẹt chéo; `POST /batch` chỉ lấy khóa `mst_assignments`).
2. Đọc nhân viên đang hoạt động kèm tổ: `SELECT tm.id, tm.full_name, tm.team_id, t.name AS team_name FROM team_members tm JOIN teams t ON t.id = tm.team_id WHERE tm.snapshot_key = 'active' AND tm.active = 1 ORDER BY t.sort_order, tm.sort_order`.
3. Đọc mọi dòng `mst_assignments` (id, tax_code, valid_during, hai khóa ngoại nhân viên, hai cột tên, team_id, team_name).
4. Với mỗi dòng: nhân viên nhập = theo khóa ngoại nếu còn, không thì theo tên chụp lại (so khớp C.1); tương tự nhân viên xuất. Tên mới = `full_name` của nhân viên tìm được, không có thì giữ tên cũ. Tổ mới = tổ của nhân viên nhập (không có thì của nhân viên xuất); không có cả hai thì giữ tổ cũ. Đây là cùng luật của `applyTeamRosterToMST` (`src/lib/teamRoster.js:248-330`), khác ở chỗ đổi tên được nhận ra qua khóa ngoại thay cho bảng "roster trước".
5. Dòng có thay đổi → `UPDATE` theo lô (khóa ngoại, cột tên, `team_id`, `team_name`, `updated_by_username`); sự kiện lịch sử `update` cho `person_import`/`person_export` đổi.
6. Trả `{ status: 'synced', updatedRows, historyCount }`.

Đường shared-sync:
- `server-v4/src/app/shared-sync/sharedSyncStorage.ts`: thêm `writeSharedSyncEntry(persistence, key, value, actor?) → Promise<{ value: unknown; meta?: Record<string, unknown> } | undefined>`. Nhánh `team_roster_v1` gọi `persistence.teamsStore.writeRosterWithSync(roster, { actor: actor?.username ?? 'system' })`, trả `{ value: roster, meta: { mstSync } }`. `writeSharedSyncValue` giữ chữ ký, gọi `writeSharedSyncEntry` và trả `.value` (test `sharedSyncStorageWriteGuard` không đổi cách gọi).
- Nhánh đọc `mst_history_v1` đổi từ `[]` sang `persistence.mstAssignmentsReader.readHistoryEntries(500)`.
- `sharedSyncRoutes.ts` PUT `/storage/:key`: dùng `user` từ `requireSharedSyncUser`; khóa `team_roster_v1` mà user thiếu `teamsEdit` và `accountManage` → 403 `forbidden` "Bạn không có quyền quản lý tổ đội."; phản hồi gộp `meta.mstSync`.
- `legacyCompatShared.ts` (`/api/storage/team_roster_v1`, đường tương thích cũ) gọi `writeRoster` như cũ (actor `system`); thiếu kiểm quyền ở đường này ghi thành bead riêng, không sửa trong spec.

#### C.7 Client và sửa 1.20

File mới `src/lib/mstAssignmentsApi.js` (khoảng 50 dòng): `saveMstChanges({ changes, source, detail })` → `POST /api/v4/mst-assignments/batch`; `syncMstCompanyNames(items)` → `POST /api/v4/mst-assignments/company-sync`.

`src/lib/mstAssignments.js` (`createMSTAssignmentStore`):
- Tham số: bỏ `setItem`, `removeItem`, `legacyMstKey`; thêm `mstApi`, `updateCachedItem`, `refreshSharedKeys`.
- Xóa `migrateLegacyMSTRows`, `ensureLegacyMSTMigrated` (v4 không bao giờ trả `mst_rows_v1`, nhánh này chỉ ghi được khi có dữ liệu cũ trong cache — mã chết, và vi phạm test chặn), `appendMSTHistoryEntries`, `diffMSTRows` (máy chủ tính lịch sử; giữ bản sao của `diffMSTRows` lấy từ `git show HEAD:src/lib/mstAssignments.js` làm "đáp án" trong test tương đương, xem Testing Strategy).
- Hàm thuần mới `buildMstChanges(baselineRows, nextRows)`: so theo `makeMSTRowKey`; khóa chỉ có ở `next` → `create`; chỉ có ở `baseline` → `delete` (kèm `expected` = dòng baseline); có ở cả hai và khác ít nhất một trường → `update` (kèm `expected`). Trả `[]` nếu không đổi.
- `upsertMSTRows(rows, { actor, detail, baseline, source = 'table' })`: `baseline` mặc định `getMSTMap()`; trang Gán MST truyền `originalRows` (dữ liệu lúc người dùng tải trang), để dòng người khác vừa thêm không bị coi là "đã xóa". Không có thay đổi → trả `{ ok: true, changed: 0 }` không gọi API. Có → `saveMstChanges`; thành công → `updateCachedItem(MST_KEY, data.rows)`, rồi `await refreshSharedKeys([MST_HISTORY_KEY])` (lỗi tải lịch sử chỉ `console.warn`, dữ liệu đã lưu); trả `{ ok: true, changed, rows: data.rows }`.
- `saveMSTRow(row, { originalKey, actor, detail })`: giữ các kiểm tra phía client hiện có (`invalid`, `not-found`, `conflict`, `no-change`, 3.8). Gửi một thay đổi: có `originalKey` → `update` với `key` = khóa gốc, `expected` = dòng gốc trong cache; không → `create`. Ánh xạ lỗi máy chủ: `mst_row_conflict` → `{ ok:false, reason:'conflict' }`; `mst_row_not_found` → `'not-found'`; `mst_row_stale` → `'stale'`; `invalid_request` → `'invalid'`; lỗi khác → ném `V4WriteError`. Thành công → cập nhật cache như trên, trả `{ ok:true, row, key, previousKey }` như cũ.

File mới `src/lib/mstSaveFlow.js` (khoảng 150 dòng) thay hai wrapper `upsertMSTRows`, `saveMSTRow` trong `storeRuntime.js:948-973`:

```js
export function createMstSaveFlow({ mstStore, hqStore, declarationsWriteApi, getHQAgencies, parseAgencyList, formatAgencyList, updateCachedItem, hqKey })
  saveMstTable(rows, { actor, detail, baseline }) → { mst: { changed }, hq: { saved: string[], failed: Array<{ mst, message }> } }
  saveMstRowWithAgency(row, { originalKey, actor, detail }) → kết quả saveMSTRow + { hq }
```

Luồng `saveMstTable` (sửa 1.15, 1.20):
1. `await mstStore.upsertMSTRows(rows, { actor, detail, baseline })`. Lỗi → ném luôn, không chạy bước sau.
2. Tính thay đổi Đại lý HQ: với mỗi dòng có cột Đại lý HQ, `nextAgents = parseAgencyList(row.agents ?? row.agency ?? row.agent ?? row['Đại lý HQ'])`; so `formatAgencyList(nextAgents)` với giá trị hiện có trong `getHQAgencies()` cho MST đó; chỉ MST **khác** mới vào danh sách. Gộp theo MST (dòng cuối thắng).
3. Với từng MST đổi: `await declarationsWriteApi.upsertHqAgency({ mst, company: <tên công ty của Đại lý HQ hiện có, không có thì của dòng MST>, agents: nextAgents })`. Không bao giờ gọi `deleteHqAgency`. Lưu kết quả từng MST vào `saved`/`failed`.
4. Cập nhật cache `hq_agencies_v1` chỉ cho MST lưu thành công; chạy bước cập nhật Đại lý HQ trên tờ khai cho các MST đó bằng hàm tách từ `upsertHQAgencies` (`hqStore.syncDeclarationsWithAgencies(changedByMst)`, PATCH theo lô 200 như 3.13).
5. Không gọi `upsertHQAgencies` (danh mục đầy đủ) và không gọi lại lưu MST.

`src/lib/hqAgencies.js` (`createHQAgencyStore`):
- Tham số `upsertMSTRows` đổi thành `syncMstCompanyNames(items) → Promise<{ updated, rows }>` (runtime nối tới `mstAssignmentsApi.syncMstCompanyNames` rồi `updateCachedItem(MST_KEY, rows)`).
- Tách phần "cập nhật Đại lý HQ trên tờ khai" (`hqAgencies.js:272-301` hiện tại) thành `syncDeclarationsWithAgencies(finalByMst)` để dùng chung.
- `upsertHQAgencies` (chỉ trang Đại lý HQ gọi): sau khi lưu Đại lý HQ (giữ nguyên, 3.13), chạy hai bước kéo theo **lần lượt và đều chạy dù bước trước lỗi**: (a) `syncMstCompanyNames` cho MST có tên công ty khác với gán MST; (b) `syncDeclarationsWithAgencies`. Có bước lỗi → ném `HqSaveStepError` (mới, `{ agenciesSaved: true, failedSteps: [{ step: 'mst-company' | 'declarations', message }] }`).
- `HQAgencyManager.tsx` (khối `catch` quanh `:785` và `:829`): `HqSaveStepError` → alert "Đã lưu Đại lý HQ. Chưa cập nhật được: <tên công ty ở Gán MST | Đại lý HQ trên tờ khai> (<lý do>). Vui lòng thử lại." thay cho "Không thể lưu cấu hình Đại lý HQ…" (sửa 1.17). Câu được dựng bằng hàm `formatHqSaveStepError` đặt trong `src/lib/hqAgencies.js` để không làm file component (942 dòng) dài thêm.

`src/lib/storageClient.js`: thêm `putSharedStorageItem(key, value) → Promise<{ value, meta }>` (cùng URL và cách gửi với `setItem` nhưng **không** ghi cache trước; đọc JSON phản hồi; lỗi ném `V4WriteError`). Chỉ dùng cho `team_roster_v1`. `setItem` không đổi.

`src/lib/teamRoster.js`: thêm `saveTeamRoster(next, { actor, detail }) → { roster, mstSync }` dùng `putSharedStorageItem` (nhận qua tham số `writeRemote`), thành công mới `updateCachedItem(TEAM_KEY, roster)`; `setTeamRoster` gọi `saveTeamRoster` và trả `.roster` (giữ chữ ký).

`src/lib/storeRuntime.js`: `createMSTAssignmentStore({ getItem, updateCachedItem, refreshSharedKeys, mstApi, ... })` không còn `setItem`/`removeItem`; `createHQAgencyStore({ ..., syncMstCompanyNames })`; `createTeamRosterStore({ ..., writeRemote: putSharedStorageItem, updateCachedItem })`; hai hàm export `upsertMSTRows`, `saveMSTRow` gọi `mstSaveFlow.saveMstTable` / `saveMstRowWithAgency` (giữ tên export cho nơi gọi và test). Xóa hằng `LEGACY_MST_KEY`.

#### C.8 Nơi gọi: chờ và hiện lỗi

| Nơi gọi | Thay đổi |
|---|---|
| `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js` (`onSave`) | Nhận thêm `originalRows`. `const result = await persistRows(rows, { actor, detail, baseline: originalRows })`. Lỗi MST → `alertFn("Lưu thất bại: " + error.message)`, bảng giữ nguyên. MST lưu được, Đại lý HQ lỗi một phần → nạp lại bảng từ cache và `alertFn("Đã lưu gán MST. Chưa lưu được Đại lý HQ cho " + n + " MST: <danh sách mst – lý do>. Vui lòng thử lại.")`, không hiện "Lưu thành công!" (2.15). Cả hai thành công → nạp lại, "Lưu thành công!". `refreshHistory()` gọi sau khi lưu xong. |
| `src/components/MSTAssignment.tsx` (`useMSTAssignmentImportSaveWorkspace({...})` quanh `:253`) | Truyền `originalRows`. |
| `src/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js:124-215` | `commitRow` thành `async`; `const result = await saveMSTRow(...)`; thêm nhánh `reason === 'stale'` → "Dòng này đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại."; lỗi ném → `alertFn(error.message)`; `result.hq.failed` có phần tử → thêm câu "Chưa lưu được Đại lý HQ: <lý do>." sau câu thành công. |
| `src/components/TeamManager.tsx:539-575` (`handleSave`) | `const { roster: saved, mstSync } = await saveTeamRoster(roster, {...})`; bỏ `applyTeamRosterToMST` + `upsertMSTRows` (máy chủ đã đồng bộ). Rồi `await refreshSharedKeys([MST_KEY, MST_HISTORY_KEY])`, `setMstRows(getMSTMap())`. Thông báo: `mstSync.updatedRows > 0` → `t('team.saveSyncSuccess')`; `mstSync.status === 'unsupported'` → "Đã lưu Tổ đội. Chế độ lưu dự phòng chưa đồng bộ gán MST."; còn lại → `t('team.saveSuccess')`. Tải lại gán MST lỗi → "Đã lưu Tổ đội và gán MST nhưng chưa tải lại được danh sách gán MST. Vui lòng tải lại trang." Lưu lỗi → `alert(error.message)` (403 hiện "Bạn không có quyền quản lý tổ đội."), roster đang sửa giữ nguyên. |
| `src/components/HQAgencyManager.tsx` | Như C.7. |

#### C.9 File nhóm C chạm

Máy chủ: `015_mst_assignments_write_path.ts` (mới), `migration/files/index.ts`, `mst-assignments/{mstAssignmentsStore.ts, postgresMstAssignmentsStore.ts, mstAssignmentChanges.ts, mstAssignmentSchemas.ts, mstRosterSync.ts}` (mới), `mst-assignments/{mstAssignmentAsyncReader.ts, postgresMstAssignmentAsyncReader.ts, MstAssignmentsController.ts, mstAssignmentsService.ts, mstAssignmentsRoutes.ts, mst-assignments.module.ts}`, `teams/{teamsStore.ts, postgresTeamsStore.ts, sqliteTeamsStore.ts, noopTeamsStore.ts, teamsService.ts}`, `persistence/runtimePersistence.ts`, `persistence/noopBusinessSnapshotReader.ts` (nếu bộ đọc snapshot cần hàm lịch sử), `app/build-v4-app.ts` (1 lệnh gọi router), `app/largeBodyParser.ts` (1 dòng), `app/shared-sync/{sharedSyncStorage.ts, sharedSyncRoutes.ts}`.
Client: `src/lib/{mstAssignmentsApi.js (mới), mstSaveFlow.js (mới), mstAssignments.js, hqAgencies.js, teamRoster.js, storageClient.js, storeRuntime.js}`, `src/components/{MSTAssignment.tsx, TeamManager.tsx, HQAgencyManager.tsx}`, `src/components/mst-assignment/hooks/{useMSTAssignmentImportSaveWorkspace.js, useMSTAssignmentRowCommitWorkspace.js}`.

### Nhóm D — Cấu hình cột tab Danh sách (`cng-b19`)

#### D.1 Nơi lưu và định dạng (Đã chốt)

- Bảng `config_documents` (migration 011, đã có), khóa `ui_layout_config_v1:account:<toUsernameKey(username)>` (KT-12). Không cần migration.
- Tài liệu lưu giữ đúng dạng giao diện đang đọc: `{ "importData": { "columns": { "hidden": [...], "version": 2, "widths": { "<cột>": <số> } } } }`. Các phần khác của tài liệu (nếu sau này có) được giữ nguyên khi ghi.
- GET `ui_layout_config_v1` (storage và bootstrap) trả tài liệu của **tài khoản đang đăng nhập**; chưa lưu lần nào → `{}` (giao diện tự dùng mặc định, 2.23).
- Danh sách cột dùng chung client và máy chủ: chuyển hằng `IMPORT_COLUMN_IDS`, `IMPORT_AUX_COLUMN_IDS`, `IMPORT_SENSITIVE_COLUMNS`, danh sách ẩn mặc định và `MIN_IMPORT_COLUMN_WIDTH = 80` sang file mới `packages/domain/src/importColumnIds.js` (kèm `importColumnIds.d.ts` như các file khác trong `packages/domain/src`). `src/lib/importColumnConfig.js` import lại và vẫn export các hằng cũ (nơi gọi không đổi).

#### D.2 API máy chủ

Module mới `server-v4/src/modules/ui-preferences/`, mount trực tiếp trong `build-v4-app.ts` tại `/api/v4/ui-preferences` (giống cách mount `/api/v4/shared-sync`; không thêm vào `moduleCatalog`, nên các test đếm module không đổi).

| Method | Path | Quyền | Việc |
|---|---|---|---|
| GET | `/import-columns` | đã đăng nhập | Đọc cấu hình cột của chính mình |
| PUT | `/import-columns` | đã đăng nhập; chỉ admin (`isAdminRole(role)`, `packages/domain/src/accountRoles.js:289`) được bỏ ẩn cột Trạng thái, Lịch sử, Cập nhật | Lưu cấu hình cột của chính mình |

```ts
const importColumnsBodySchema = z.object({
  hidden: z.array(z.string().trim()).max(32, 'Danh sách cột ẩn không hợp lệ.'),
  widths: z.record(z.string(), z.coerce.number().finite()).default({}),
});
```

Service `uiPreferencesService.ts` (`saveImportColumns(actor, body)`):
1. Chuẩn hóa giống `normalizeImportColumnConfig` của client: bỏ mã cột lạ, bỏ trùng, `version = 2`, độ rộng làm tròn và kẹp trong `[80, 4000]` (client chỉ có cận dưới 80; cận trên chỉ để chặn số vô lý).
2. Ẩn hết cột dữ liệu chính → 400 `at_least_one_column` "Cần giữ lại ít nhất một cột dữ liệu hiển thị."
3. Người không phải admin mà `hidden` thiếu một trong `status`, `history`, `update` → 403 `forbidden` "Chỉ tài khoản admin mới được thay đổi hiển thị của mục này." (QĐ-08: ba cột này luôn theo mặc định là ẩn).
4. Ghi một câu (nguyên tử, không cần giao dịch):

```sql
INSERT INTO config_documents (config_key, document, updated_at, updated_by_account_id)
VALUES ($1, jsonb_build_object('importData', jsonb_build_object('columns', $2::jsonb)), NOW(), $3)
ON CONFLICT (config_key) DO UPDATE SET
  document = COALESCE(config_documents.document, '{}'::jsonb)
    || jsonb_build_object('importData',
         COALESCE(config_documents.document->'importData', '{}'::jsonb)
         || jsonb_build_object('columns', $2::jsonb)),
  updated_at = NOW(),
  updated_by_account_id = EXCLUDED.updated_by_account_id
RETURNING document, updated_at
```

Phản hồi:

```json
{
  "ok": true,
  "data": {
    "layout": { "importData": { "columns": { "hidden": ["history", "update", "status", "agency"], "version": 2, "widths": { "mst": 140 } } } },
    "updatedAt": "2026-11-24T03:10:00.000Z"
  }
}
```

Lỗi:

| HTTP | code | Câu tiếng Việt |
|---|---|---|
| 400 | `invalid_request` | Danh sách cột ẩn không hợp lệ. |
| 400 | `at_least_one_column` | Cần giữ lại ít nhất một cột dữ liệu hiển thị. |
| 401 | `auth_required` | Bạn cần đăng nhập để lưu cấu hình cột. |
| 403 | `forbidden` | Chỉ tài khoản admin mới được thay đổi hiển thị của mục này. |
| 500 | `internal_error` | (client hiện câu dự phòng) |

Đọc qua shared-sync: `readSharedSyncValue(persistence, key, viewer?)` và `buildSharedSyncBootstrapResponse(persistence, mode, viewer?)` thêm tham số `viewer` (tài khoản từ `requireSharedSyncUser`; `sharedSyncRoutes.ts` truyền vào). Nhánh `ui_layout_config_v1`: có `viewer` → `persistence.uiPreferencesStore.readLayout(toUsernameKey(viewer.username)) ?? {}`, đồng thời áp lại luật QĐ-08 khi `viewer` không phải admin; không có → `{}`. `legacyCompatShared.ts` giữ `{}` (đường cũ, ngoài phạm vi).

#### D.3 Store

```ts
export interface UiPreferencesStore {
  readLayout(usernameKey: string): Promise<Record<string, unknown> | null>;
  writeImportColumns(usernameKey: string, columns: ImportColumnsConfig, actor: string):
    Promise<{ layout: Record<string, unknown>; updatedAt: string }>;
}
```

| Chế độ | Cài đặt |
|---|---|
| PostgreSQL | `postgresUiPreferencesStore.ts`: câu UPSERT ở trên; đọc `SELECT document FROM config_documents WHERE config_key = $1` |
| SQLite | `sqliteUiPreferencesStore.ts`: bảng `kv_store` (qua `ensureSqliteKvStore` của `@kpi/backend-shared/persistence`), cùng khóa; đọc-gộp-ghi trong `database.transaction` |
| Không cấu hình | router dùng store ném 501 `persistence_unsupported` |

`runtimePersistence.ts`: thêm trường `uiPreferencesStore`.

#### D.4 Client

File mới `src/lib/uiPreferencesApi.js`: `saveImportColumnsRemote({ hidden, widths })` → `PUT /api/v4/ui-preferences/import-columns`, trả `data`.

`src/lib/importColumnConfig.js` (`createImportColumnConfigStore`):
- Tham số `writeUILayoutConfig` đổi thành `saveImportColumnsRemote` và `updateCachedLayout(layout)`.
- `saveImportColumnConfig`: giữ các bước chuẩn hóa và chặn hiện có (3.14); không đổi → trả cấu hình hiện tại, không gọi API. Đổi → `await saveImportColumnsRemote(next)`; thành công → `updateCachedLayout(data.layout)` (gọi `updateCachedItem(UI_LAYOUT_KEY, data.layout)`, các màn đang theo dõi tự cập nhật qua `subscribeImportColumnConfig`), `pushAuditLog`, trả `data.layout.importData.columns`. Lỗi → ném, cache giữ nguyên.
- Các lần lưu nối tiếp nhau qua một hàng đợi Promise trong store (`queue = queue.then(...)`), để phản hồi cũ không ghi đè phản hồi mới khi người dùng kéo độ rộng liên tục.

`src/lib/storeRuntime.js`: xóa `writeUILayoutConfig` (`:156-163`, chỗ gọi `setItem(UI_LAYOUT_KEY, …)`); `configureImportColumnConfigRuntime({ readUILayoutConfig, saveImportColumnsRemote, updateCachedLayout: (layout) => updateCachedItem(UI_LAYOUT_KEY, layout), subscribeKey: subscribe, pushAuditLog, uiLayoutKey: UI_LAYOUT_KEY })`.

Nơi gọi `src/components/dataImporter/useDataImporterColumnConfig.jsx`:

| Hàm | Thay đổi |
|---|---|
| `handleUp` khi thả chuột (`:141-158`) | `saveImportColumnConfig({ widths }, { actor }).catch((error) => { console.error(...); toast.error("Không thể lưu chiều rộng cột. Vui lòng thử lại.", { prefix: false }); })`. Độ rộng trên màn hình giữ nguyên trong phiên (2.22). |
| `handleApplyColumnConfig` (`:222-261`) | `async`; `await saveImportColumnConfig(...)`; thành công → đóng hộp thoại, toast "Đã cập nhật cấu hình cột Import Data."; lỗi → `setColumnDraftError(error.message)`, hộp thoại mở, bản nháp giữ nguyên. Khóa nút Áp dụng khi đang gửi. |
| `handleResetColumnConfig` (`:262-276`) | `async`; toast "Đã khôi phục cấu hình cột Import Data mặc định." chỉ sau khi thành công; lỗi → `toast.error("Không thể khôi phục cấu hình cột. Vui lòng thử lại.", { prefix: false })`, cấu hình đang hiện giữ nguyên. |

#### D.5 File nhóm D chạm

Máy chủ: `server-v4/src/modules/ui-preferences/{uiPreferencesStore.ts, postgresUiPreferencesStore.ts, sqliteUiPreferencesStore.ts, uiPreferencesService.ts, uiPreferencesRoutes.ts}` (mới), `persistence/runtimePersistence.ts`, `app/build-v4-app.ts` (1 dòng mount), `app/shared-sync/{sharedSyncStorage.ts, sharedSyncRoutes.ts}`, `packages/domain/src/importColumnIds.{js,d.ts}` (mới).
Client: `src/lib/{uiPreferencesApi.js (mới), importColumnConfig.js, storeRuntime.js}`, `src/components/dataImporter/useDataImporterColumnConfig.jsx`.

### Dữ liệu đang có (2.30)

Nơi ghi mới chính là nơi GET đang đọc, nên không có bước chuyển dữ liệu riêng. Migration chỉ thêm cột, chỉ mục, bảng mới và sao giá trị đang hiện sang cột mới.

| Dữ liệu | GET hiện đọc từ | Sau triển khai | Dòng cũ có bị đổi không |
|---|---|---|---|
| Phiếu điểm KPI | `kpi_adjustments` | Cùng bảng; `deleted_at` của mọi dòng cũ là `NULL` nên vẫn hiện; GET thêm `createdBy`, `updatedBy`, `approvedBy`, `rejectedBy`, `version` | Không. Dòng cũ có người tạo rỗng: không bị chặn tự duyệt, chỉ người có `adjustApprove` xóa được |
| Bộ quy tắc | `kpi_rule_sets`; rỗng → mặc định "Rule v2" | Cùng bảng; cột `rule_key` sao từ `rules_jsonb->>'id'`; bảng rỗng thì lần ghi đầu chèn bộ mặc định + thay đổi | Không. `applyFrom` đọc ra phần ngày thay cho dấu thời gian (cùng ngày) |
| Lịch sử quy tắc | chỉ cache trình duyệt | Bảng mới `kpi_rule_set_history` | Không có dữ liệu bền vững để chuyển; bản trong cache vẫn mất khi tải lại như trước |
| Gán MST | `mst_assignments` + join Tổ đội | Cùng bảng; cột tên sao từ join; bộ đọc ưu tiên join nên giống hệt; `effective_to` đọc `upper - 1` | Có thể lệch 1 ngày nếu bảng đã có dòng ghi theo quy ước khác. Stack test: 0 dòng; v4 chưa có nơi ghi bảng này. Kiểm trước khi triển khai (dưới) |
| Lịch sử gán MST | không đọc (`[]`) | `mst_assignment_events` (cột `tax_code` sao từ dòng gán) | Không |
| Tổ đội | `teams`, `team_members` (3 / 16 dòng) | Lần lưu đầu sau triển khai giữ nguyên `id` mọi dòng còn trong roster | Không |
| Cấu hình cột | không có (`{}`) | `config_documents`, một dòng mỗi tài khoản khi lưu lần đầu | Không |

Phối hợp với spec `v4-production-write-cutover` (Yêu cầu 4, chuyển dữ liệu SQLite cũ): bước chuyển phải ghi theo quy ước mới — `valid_during = daterange(from, to, '[]')` và cột tên chụp lại cho gán MST; `rule_key` cho bộ quy tắc; `created_by_account_id` cho phiếu KPI nếu nguồn có người tạo.

Kiểm tra trước và sau triển khai (script mới, tạo trong task; đọc bí mật trong `.env.cutover.local` bên trong script, không in ra):

1. `.cutover/save-paths-counts.mjs`: in số dòng `kpi_adjustments` (tổng, đã xóa mềm), `kpi_rule_sets`, `kpi_rule_set_history`, `mst_assignments`, `mst_assignment_events`, `teams`, `team_members`, `tax_code_agency_bindings`, `config_documents` có khóa `ui_layout_config_v1:%`.
2. `.cutover/probe-save-paths-parity.mjs --snapshot before|after`: lưu `GET /api/v4/shared-sync/storage/<k>` cho `kpi_adjustments_v1`, `kpi_rules_v2`, `mst_rows_v2` vào `.tmp/save-paths-parity-<phase>.json`; `--compare` so theo Property 7 (cùng số phần tử, mọi trường của bản `before` bằng bản `after`, `applyFrom` so theo 10 ký tự đầu).
3. Chặn triển khai C2 nếu `SELECT count(*) FROM mst_assignments WHERE NOT upper_inf(valid_during)` > 0 mà chưa so tay từng dòng (quy ước ngày cuối).

### Chặn tái phát (2.27)

`tests/v4SavePathsWriteGuard.test.js` (Bước 0 tạo; mỗi nhóm thêm khóa và hàm của mình), cùng kiểu `tests/declWritePathGuard.test.js`:

```js
const GUARDED_KEYS = ['kpi_adjustments_v1', 'kpi_rules_v2', 'mst_rows_v2', 'mst_history_v1', 'ui_layout_config_v1'];
const GUARDED_IDENTIFIERS = ['KPI_ADJUSTMENTS_KEY', 'RULES_KEY', 'MST_KEY', 'MST_HISTORY_KEY', 'UI_LAYOUT_KEY',
                             'rulesKey', 'mstKey', 'mstHistoryKey', 'uiLayoutKey'];
// \b(setItem|removeItem)\(\s*(<IDENT>|'<key>'|"<key>"|`<key>`)\s*[,)]
// và mọi chuỗi chứa "shared-sync/storage/<key>"
```

| Test | Kiểm |
|---|---|
| static: không có `setItem`/`removeItem` với khóa bị chặn | Duyệt mọi `.js/.jsx/.ts/.tsx` trong `src/`, báo `file:dòng` |
| static: không có URL `shared-sync/storage/<khóa bị chặn>` dạng chuỗi trong `src/` | Như trên |
| static: nối dây | Trong `src/lib/storeRuntime.js`, khối lệnh `createKpiAdjustmentStore({…})`, `createRulesPersistenceStore({…})`, `createMSTAssignmentStore({…})`, `configureImportColumnConfigRuntime({…})` không chứa `setItem` hoặc `removeItem` (bắt trường hợp truyền hàm ghi qua tham số, regex tĩnh không thấy) |
| static: bộ dò tự kiểm | Ghi file mẫu tạm chứa từng mẫu cấm, kỳ vọng đủ số lần bắt, rồi xóa file |
| property (fast-check, `numRuns: 100`) | Giả `fetch` trả 200 `{ ok: true, data: … }` hoặc lỗi ngẫu nhiên 403/409/500/mất mạng; gọi ngẫu nhiên `saveKpiAdjustment`, `updateKpiAdjustmentStatus`, `removeKpiAdjustment`, `saveRules`, `setDefaultRule`, `deleteRule`, `restoreRuleCollection`, `upsertMSTRows`, `saveMSTRow`, `saveImportColumnConfig`, `setTeamRoster`; mỗi lời gọi bọc `await` + bắt lỗi; kỳ vọng 0 lệnh PUT tới `/shared-sync/storage/<khóa bị chặn>` và 0 sự kiện `unhandledRejection` (`process.on('unhandledRejection', spy)`) |

Phía máy chủ: `tests/server-v4/sharedSyncStorageWriteGuard.test.js` thêm năm khóa vào `it.each`: `writeSharedSyncValue` trả `undefined` (route trả 404), không chạm store. Như vậy không ai thêm lại nhánh ghi shared-sync cho các khóa này.

### Thứ tự triển khai và file dùng chung

Mỗi nhóm ship độc lập theo thứ tự khuyến nghị 0 → D → A → B → C1 → C2. Mỗi nhóm khi ship: build server, chạy migration của nhóm (nếu có), khởi động lại API, chạy acceptance của nhóm. Nhóm sau không phụ thuộc mã của nhóm trước, trừ Bước 0 (nhóm nào ship đầu tiên mang Bước 0 theo).

File nhiều nhóm cùng sửa (sửa nhỏ, cộng thêm, mỗi nhóm ở khối riêng; nhóm sau đọc lại file trước khi sửa):

| File | Nhóm | Phần mỗi nhóm sửa |
|---|---|---|
| `src/lib/storeRuntime.js` | A, B, C, D | A: khối `createKpiAdjustmentStore`; B: khối `createRulesPersistenceStore`, `setRules`; C: khối `createMSTAssignmentStore`, `createHQAgencyStore`, `createTeamRosterStore`, hai hàm `upsertMSTRows`/`saveMSTRow`, hằng `LEGACY_MST_KEY`; D: `writeUILayoutConfig`, khối `configureImportColumnConfigRuntime` |
| `server-v4/src/migration/files/index.ts` | A, B, C | Một dòng import + một phần tử mảng mỗi nhóm |
| `server-v4/src/persistence/runtimePersistence.ts` | C, D | C: `mstAssignmentsStore`; D: `uiPreferencesStore` |
| `server-v4/src/app/build-v4-app.ts` | C, D | C: tham số router MST; D: một dòng mount |
| `server-v4/src/app/shared-sync/sharedSyncStorage.ts` | C, D | C: nhánh `mst_history_v1`, `writeSharedSyncEntry`; D: tham số `viewer`, nhánh `ui_layout_config_v1` |
| `server-v4/src/app/shared-sync/sharedSyncRoutes.ts` | C, D | C: PUT dùng user, kiểm quyền Tổ đội, `meta.mstSync`; D: truyền `viewer` cho GET và bootstrap |
| `server-v4/src/app/largeBodyParser.ts` | B, C | Mỗi nhóm thêm đường dẫn vào `FILE_IMPORT_BODY_PATHS` |
| `tests/v4SavePathsWriteGuard.test.js` | 0, A, B, C, D | Mỗi nhóm thêm khóa và hàm vào danh sách |
| `tests/server-v4/sharedSyncStorageWriteGuard.test.js` | A, B, C, D | Mỗi nhóm thêm khóa vào `it.each` |

Theo AGENTS.md §10: hai sub-agent chạy song song không được giao hai nhóm có chung file ở bảng trên, và không được cùng chạy bộ test đầy đủ hay build.

### Kích thước module

| File | Dòng (tổng / có chữ) | Xử lý |
|---|---|---|
| `src/lib/storeRuntime.js` | 1771 / 1017 | Đã vượt. Spec này chỉ nối dây và làm file **ngắn đi** (C chuyển hai wrapper MST sang `mstSaveFlow.js`, D xóa `writeUILayoutConfig`). Mở bead tách phần còn lại |
| `src/lib/rules.js` | 1681 / 771 | B chuyển hàm ghi sang `src/lib/rulesMutations.js` và re-export |
| `src/components/HQAgencyManager.tsx` | 942 / 703 | C chỉ sửa khối `catch`, câu thông báo dựng trong `hqAgencies.js`. Mở bead tách |
| `src/components/KPIAdjustments.tsx` | 813 / 756 | A chuyển xử lý duyệt/từ chối/xóa sang `useKpiAdjustmentStatusActions.js`, về dưới 800 |
| `src/components/TeamManager.tsx` | 768 / 653 | C thay `handleSave`, không dài thêm |
| `src/lib/mstAssignments.js` | 565 / 500 | C xóa chuyển khóa cũ và lịch sử phía client, ngắn đi |
| `server-v4/src/modules/kpi-adjustments/kpiAdjustmentsService.ts` | 499 / 445 | A thêm khoảng 90 dòng; hàm thuần đặt ở `kpiAdjustmentStatusChange.ts` |
| `server-v4/src/modules/kpi-rules/kpiRulesService.ts` | 362 / 307 | B thêm khoảng 120 dòng; hàm thuần ở `kpiRuleSetMutations.ts` |

Mọi file mới dự kiến dưới 350 dòng.

### Nơi gọi bị ảnh hưởng (GitNexus offline, static inventory)

| Hàm đổi hành vi hoặc chữ ký | Nơi gọi trong `src/` / `server-v4/src/` | Test gọi hoặc giả lập (phải cập nhật cùng thay đổi) |
|---|---|---|
| `saveKpiAdjustment`, `updateKpiAdjustmentStatus`, `removeKpiAdjustment` (thành chờ API) | `useKpiAdjustmentForm.js:293`; `KPIAdjustments.tsx:459`, `:483`, `:527` | `tests/kpiAdjustmentsStore.test.js`, `tests/kpiAdjustments.test.jsx`, `tests/kpiAdjustments.hooks.test.jsx`, `tests/automation.flows.test.js` |
| `createKpiAdjustmentStore` (bỏ `setItem`, thêm `adjustmentsApi`) | `storeRuntime.js:1493` | `tests/kpiAdjustmentsStore.test.js`, `tests/kpiAdjustments.settings.test.js` |
| `saveRules`, `setDefaultRule`, `deleteRule`, `restoreRuleVersion`, `restoreRuleCollection` (async, gọi API) | `useRulesEditorWorkflow.js:191`, `:242`, `:266`, `:276`, `:297`, `:336`, `:384`, `:416` | `tests/rules.test.js`, `tests/useRulesEditorWorkflow.test.jsx`, `tests/automation.flows.test.js`, `tests/rulesEditor.test.jsx` |
| `createRulesPersistenceStore`, `setRules` (chỉ cache) | `storeRuntime.js:1434`, `:1453`; `rules.js:25` | `tests/rulesPersistenceStore.test.js`, `tests/store.test.js` |
| `upsertMSTRows`, `saveMSTRow` (qua `mstSaveFlow`) | `useMSTAssignmentImportSaveWorkspace.js:133`; `useMSTAssignmentRowCommitWorkspace.js:142`; `TeamManager.tsx:558` (bỏ); `hqAgencies.js:266` (đổi sang `syncMstCompanyNames`) | `tests/mstAssignmentsStore.test.js`, `tests/hqAgenciesStore.test.js`, `tests/hqIntegration.test.js`, `tests/automation.flows.test.js`, `tests/useMSTAssignmentImportSaveWorkspace.test.jsx`, `tests/useMSTAssignmentRowCommitWorkspace.test.jsx` |
| `createHQAgencyStore` (`upsertMSTRows` → `syncMstCompanyNames`) | `storeRuntime.js:1531` | `tests/hqAgenciesStore.test.js`, `tests/hqIntegration.test.js` |
| `setTeamRoster` / `saveTeamRoster` | `TeamManager.tsx:547` | `tests/teamRosterStore.test.js` |
| `TeamsStore.writeRoster` (+ `writeRosterWithSync`) | `sharedSyncStorage.ts:137`, `legacyCompatShared.ts:123`, `teamsService.ts:44` | `tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js` (chuỗi SQL kỳ vọng đổi), `tests/server-v4/sqliteTeamsStore.test.js`, `tests/server-v4/postgresTeamsRoute.test.js`, `tests/server-v4/sharedSyncRoutes.test.js` |
| `writeSharedSyncValue` / `writeSharedSyncEntry`, `readSharedSyncValue(…, viewer)`, `buildSharedSyncBootstrapResponse(…, viewer)` | `sharedSyncRoutes.ts` | `tests/server-v4/sharedSyncRoutes.test.js`, `tests/server-v4/sharedSyncStorageWriteGuard.test.js` |
| `buildMstAssignmentsRouter` (thêm tham số) | `build-v4-app.ts` | `tests/server-v4/postgresMstAssignmentsRoute.test.js` |
| `saveImportColumnConfig` (chờ API) | `useDataImporterColumnConfig.jsx:152`, `:241`, `:265` | `tests/importColumnConfig.test.js`, `tests/useDataImporterColumnConfig.test.jsx`, `tests/dataImporterColumnConfigDialog.test.jsx` |
| `buildKpiRulesRouter` (lịch sử mặc định từ store) | `build-v4-app.ts` | `tests/server-v4/kpiRulesHistoryRoutes.test.js` (ca 503 giữ đúng khi không có store), `tests/server-v4/postgresKpiRulesRoute.test.js` |

Ít hơn 10 file nguồn mỗi nhóm cho phần đổi chữ ký; không đổi dữ liệu đang lưu; hợp đồng API cũ giữ nguyên (chỉ thêm). Không cần hỏi Lan thêm theo AGENTS.md §6.

### Rủi ro và việc mở bead

| Rủi ro / việc | Xử lý |
|---|---|
| Các store hiện chạy `CREATE TABLE/INDEX IF NOT EXISTS`, `ALTER TABLE … ADD COLUMN IF NOT EXISTS` lúc khởi động; tài khoản API trên stack test không sở hữu bảng | Không thêm DDL lúc chạy (N6). Acceptance xác nhận các đường ghi hiện có vẫn chạy với tài khoản API; nếu lỗi quyền là lỗi có sẵn → mở bead |
| Bộ đọc Postgres nuốt lỗi và trả rỗng | Chạy migration trước khi khởi động API; thêm `console.error` vào bộ đọc bị sửa |
| Hai người cùng sửa | 409 với câu tiếng Việt; client không tự ghi đè |
| Gửi bảng MST rất lớn | Giới hạn 10000 thay đổi, 8 MB; vượt → 400/413 tiếng Việt |
| Báo cáo phía máy chủ có bản tổng hợp đã lưu (projection) | Acceptance nhóm A và B kiểm báo cáo tháng thấy điểm mới; nếu báo cáo đọc bản cũ → mở bead làm mới projection |
| Bead mới cần mở khi bắt đầu thực hiện | (1) tách `storeRuntime.js`; (2) tách `HQAgencyManager.tsx`; (3) đường tương thích `PUT /api/storage/team_roster_v1` thiếu kiểm quyền; (4) màn xem và khôi phục phiếu KPI đã xóa (QĐ-01 để bead sau) |

## Testing Strategy

### Validation Approach

Hai pha. Pha 1: viết test tái hiện lỗi trên mã **chưa sửa** và thấy chúng đỏ, để xác nhận nguyên nhân ở mục Hypothesized Root Cause. Pha 2: sửa từng nhóm, chạy lại test tái hiện (phải xanh), test giữ nguyên hành vi (phải xanh trước và sau), rồi chạy acceptance thật trên stack test.

Lệnh (AGENTS.md §2, §3; chạy từng file, không chạy song song hai lượt nặng):

| Việc | Lệnh |
|---|---|
| Một file test client | `pnpm exec vitest run <file> --maxWorkers=2` |
| Một file test máy chủ | `pnpm exec vitest run <file> --environment node --maxWorkers=2` |
| Kiểm kiểu | `pnpm run typecheck:frontend`, `pnpm run typecheck:server-v4` |
| Lint | `pnpm lint` |
| Trước khi báo "xong" một nhóm | `pnpm test:safe:all` (mã thoát 2 = đang có lượt nặng khác, chờ) |
| Build server cho stack test | `pnpm run build:server-v4` |
| Playwright | `pnpm exec playwright test <spec>` (1 worker, cổng UI 4180) |

### Exploratory Bug Condition Checking

**Goal**: Thấy lỗi trên mã chưa sửa, xác nhận hoặc bác giả thuyết nguyên nhân. Bị bác thì đặt lại giả thuyết trước khi sửa.

**Test Plan**: Giả `fetch` trả đúng như máy chủ hiện tại (PUT shared-sync 404) và chạy luồng lưu qua hook/component; với máy chủ, chạy store bằng pool giả và kiểm câu SQL.

**Test Cases**:
1. **Quy tắc: thông báo lưu giả** (`tests/useRulesEditorWorkflow.test.jsx`): `handleSave` với PUT 404 → kỳ vọng không có alert "Đã lưu bộ quy tắc…" và có câu lỗi (sẽ đỏ trên mã chưa sửa).
2. **Điểm KPI: biểu mẫu bị xóa dù lỗi** (`tests/kpiAdjustments.hooks.test.jsx`): `saveKpiAdjustment` từ chối → kỳ vọng `resetForm` không được gọi và `formError` có câu lỗi (sẽ đỏ).
3. **Gán MST: lưu dòng luôn báo lỗi** (`tests/useMSTAssignmentRowCommitWorkspace.test.jsx`): `saveMSTRow` trả Promise `{ ok: true }` → kỳ vọng "Đã lưu thay đổi cho dòng này." (sẽ đỏ, hiện ra "Không thể lưu dòng này…").
4. **Cấu hình cột: toast thành công dù lỗi** (`tests/useDataImporterColumnConfig.test.jsx`): PUT lỗi → kỳ vọng không có toast thành công (sẽ đỏ).
5. **Cache không hoàn lại** (`tests/kpiAdjustmentsStore.test.js`): `saveKpiAdjustment` với PUT 404 → kỳ vọng `getKpiAdjustments()` không chứa phiếu mới (sẽ đỏ).
6. **1.19 mã dòng đổi** (`tests/server-v4/postgresTeamsStoreStableIds.test.js`, mới): pool giả có bảng trong bộ nhớ; `writeRoster` cùng roster hai lần → kỳ vọng `id` dòng giữ nguyên (sẽ đỏ).
7. **1.20 xóa Đại lý HQ** (`tests/hqAgenciesStore.test.js`): HQ có 5 MST, gọi luồng lưu MST với 2 MST → kỳ vọng không có `deleteHqAgency` (sẽ đỏ, có 3 lần gọi).
8. **Đọc MST lệch ngày** (`tests/server-v4/postgresMstAssignmentAsyncReader.test.js`): kiểm SQL chứa `upper(ma.valid_during) - 1` (sẽ đỏ).
9. **Quy tắc ghi không giao dịch** (`tests/server-v4/postgresKpiRulesStore.test.js`, mới): pool giả lỗi ở câu INSERT thứ hai → kỳ vọng không có `DELETE` nào được commit (sẽ đỏ: mã cũ đã chạy `DELETE FROM kpi_rule_sets` ngoài giao dịch).
10. **Người tạo không lưu** (`tests/server-v4/postgresKpiAdjustmentsStore.test.js`): kiểm tham số 21, 23 của câu upsert bằng `createdBy`/`updatedBy` (sẽ đỏ: đang là `null`).

**Expected Counterexamples**:
- Thông báo thành công xuất hiện trước khi lời hứa (Promise) của lệnh ghi kết thúc; lỗi không bị bắt.
- Cache chứa giá trị mới sau lỗi 404.
- `id` dòng `teams`/`team_members` đổi sau mỗi lần lưu; `deleteHqAgency` được gọi cho MST không có trong bảng MST.
- Nguyên nhân có thể: nơi ghi dùng shared-sync, nơi gọi không `await`, cache ghi trước, store máy chủ xóa-rồi-chèn.

### Fix Checking

**Goal**: Với mọi đầu vào thỏa điều kiện lỗi, luồng đã sửa cho hành vi mong đợi (Property 1, 3, 4, 5, 6, 8, 9).

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  before ← persistedState(X.group)
  ui     ← F'(X)
  IF serverAccepted(X) THEN
    ASSERT ui.successShownAfter(serverConfirmation)
    ASSERT readAfterReload(X.group)     = expectedState(before, X)
    ASSERT readAfterApiRestart(X.group) = expectedState(before, X)
    ASSERT historyRecorded(X)
    ASSERT untouchedRowsUnchanged(before, X)
  ELSE
    ASSERT NOT ui.successShown AND ui.errorMessageVi <> ""
    ASSERT userDraftKept(X)
    ASSERT persistedState(X.group) = before
  END IF
  ASSERT NOT sentRequest(PUT, "/api/v4/shared-sync/storage/" + k) FOR k IN GUARDED_KEYS
  ASSERT noUnhandledRejection()
END FOR

FOR ALL (R0, R1, M) DO                                  // Property 5
  saveRoster(R1) after R0
  ASSERT rowIds(teams ∪ team_members ∩ legacyIds(R1)) unchanged
  ASSERT assigneeOf(m) = nameIn(R1, memberOf(m)) FOR m IN M WHERE memberOf(m) IN R1
END FOR

FOR ALL (H, S) DO                                       // Property 6
  hqCalls ← saveMst(S) with HQ map H
  ASSERT hqCalls.deletes = ∅
  ASSERT hqCalls.upserts.msts = { mst | agencyChanged(S, H, mst) }
END FOR
```

### Preservation Checking

**Goal**: Với mọi đầu vào ngoài điều kiện lỗi, luồng đã sửa cho cùng kết quả như luồng cũ (Property 2, 7).

**Pseudocode:**
```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)
END FOR

FOR ALL k IN {kpi_adjustments_v1, kpi_rules_v2, mst_rows_v2} DO
  ASSERT sameRowsAndOldFields(GET_before_deploy(k), GET_after_deploy(k))
END FOR
```

**Testing Approach**: Dùng property-based test (sinh nhiều đầu vào ngẫu nhiên bằng `fast-check`, đã có trong repo) cho phần giữ nguyên, vì nó bao phủ được nhiều tổ hợp hơn test viết tay và bắt được trường hợp biên. "Đáp án" lấy từ mã chưa sửa: chạy và ghi lại hành vi trước, hoặc chép hàm cũ từ `git show HEAD:<file>` vào test làm hàm so sánh.

**Test Plan**: Quan sát hành vi trên mã chưa sửa trước, rồi viết test ghi lại hành vi đó.

**Test Cases**:
1. **Chặn ở giao diện** (3.8): với dữ liệu sai, thiếu quyền, bấm Hủy → không có `fetch` nào, cùng câu thông báo (các test hook hiện có của bốn nhóm; thêm khẳng định `fetch` không được gọi).
2. **Đọc giữ định dạng** (3.1, Property 7): ảnh chụp GET trên mã cũ (fixture từ bộ đọc với pool giả) so với mã mới: cùng trường cũ, chỉ thêm trường.
3. **Lịch sử MST tương đương** (3.11): property so sự kiện lịch sử máy chủ (`mstAssignmentChanges.ts`) với `diffMSTRows` cũ (chép từ `git show HEAD:src/lib/mstAssignments.js`) cho cùng cặp bảng trước/sau ngẫu nhiên — bỏ qua `id` và `timestamp`.
4. **Chuẩn hóa cấu hình cột tương đương** (3.14): property so chuẩn hóa máy chủ (`uiPreferencesService`) với `normalizeImportColumnConfig` của client cho `hidden`/`widths` ngẫu nhiên (với tài khoản admin).
5. **Tổ đội, ghim, cài đặt KPI, Đại lý HQ, tờ khai** (3.2, 3.4, 3.13, 3.3): test route và store hiện có phải xanh không sửa kỳ vọng, trừ chuỗi SQL của `writeRoster` (đổi có chủ đích, ghi rõ trong test).

### Unit Tests

| Nhóm | File test | Nội dung chính |
|---|---|---|
| 0 | `tests/v4WriteRequest.test.js` (mới) | Bảng trạng thái → câu tiếng Việt; mất mạng; `json.error` dạng chuỗi; trả `data` |
| A | `tests/server-v4/postgresKpiAdjustmentsStore.test.js` | Tham số người tạo/cập nhật; câu đọc có alias và `deleted_at IS NULL`; xóa mềm trong giao dịch (`BEGIN`, `UPDATE`, `COMMIT`; lỗi → `ROLLBACK`); 0 dòng → `version_conflict` |
| A | `tests/server-v4/kpiAdjustmentStatusChange.test.js` (mới) | Từ chối giữ `note`, thêm lịch sử có lý do; duyệt xóa cặp từ chối; `version + 1`; mục lịch sử có `ts` và `timestamp` |
| A | `tests/server-v4/postgresAdjustmentAsyncReader.test.js` | Trả `createdBy`, `approvedBy`, `version`; lọc phiếu đã xóa |
| A | `tests/kpiAdjustmentsStore.test.js`, `tests/kpiAdjustments.entries.test.js` | API giả: thành công mới đổi cache; lỗi giữ cache; gửi `expectedVersion`; `ts` lấy từ `timestamp` khi thiếu |
| A | `tests/kpiAdjustmentStatusActions.test.jsx` (mới), `tests/kpiAdjustmentListPanel.test.jsx` | Hàng loạt: "Đã duyệt X/Y phiếu", phiếu lỗi còn chọn, phiếu của mình bị bỏ qua kèm lý do; nút theo `canDecideAdjustment`/`canDeleteAdjustment` |
| B | `tests/server-v4/postgresKpiRulesStore.test.js` (mới) | Chuỗi câu trong giao dịch cho chèn/sửa/xóa/đặt mặc định/thay toàn bộ; bảng rỗng → chèn bộ mặc định trước; lỗi giữa chừng → `ROLLBACK`; `23505` → 409 |
| B | `tests/server-v4/kpiRuleSetMutations.test.js` (mới) | Tăng phiên bản; `expectedVersion` lệch → 409; xóa bộ cuối → 409; xóa bộ mặc định → bộ đầu còn lại thành mặc định; trùng mã khi khôi phục → 400 |
| B | `tests/server-v4/postgresKpiRulesAsyncReader.test.js` | `applyFrom` trả `yyyy-mm-dd` cho cả `2099-12-31` và `2099-12-31T00:00:00.000Z` |
| B | `tests/rules.test.js`, `tests/rulesPersistenceStore.test.js`, `tests/store.test.js` | `loadRuleCollection` không gọi `fetch`; ghi gọi đúng API và chỉ cập nhật cache sau thành công; `setRules` chỉ cache; bậc `to: null` đọc ra `Infinity` |
| B | `tests/useRulesEditorWorkflow.test.jsx` | Mọi nhánh ở bảng B.6: thông báo sau `await`, lỗi giữ bản nháp, thêm bộ mới chờ rồi chuyển tab, khôi phục hiện đúng số phiên bản |
| C | `tests/server-v4/postgresTeamsHqAgenciesStoreTransaction.test.js` | Chuỗi mới: `BEGIN`, khóa, `SELECT`×2, upsert tổ, upsert nhân viên, `DELETE`×2, đồng bộ MST, `COMMIT`; lỗi → `ROLLBACK` |
| C | `tests/server-v4/mstAssignmentChanges.test.js` (mới) | Chuẩn hóa dòng, khóa dòng, kiểm ngày, giải tên → khóa ngoại, trạng thái mặc định, sự kiện lịch sử (gồm sửa đổi khóa = xóa + tạo) |
| C | `tests/server-v4/postgresMstAssignmentsStore.test.js` (mới) | Một giao dịch, khóa `mst_assignments`, đọc một lần, ghi theo lô bằng `unnest`; `expected` lệch → `mst_row_stale`; trùng → `mst_row_conflict`; không thấy → `mst_row_not_found` |
| C | `tests/server-v4/mstRosterSync.test.js` (mới) | Đổi tên nhân viên → tên trên gán MST đổi theo khóa ngoại; chuyển tổ → tổ đổi; xóa nhân viên → giữ tên chụp lại; có sự kiện lịch sử |
| C | `tests/server-v4/postgresMstAssignmentAsyncReader.test.js` | SQL `upper - 1`, rơi về cột tên; `readHistoryEntries` ánh xạ đúng dạng `mst_history_v1` |
| C | `tests/mstAssignmentsStore.test.js`, `tests/mstSaveFlow.test.js` (mới), `tests/hqAgenciesStore.test.js`, `tests/hqIntegration.test.js`, `tests/teamRosterStore.test.js` | `buildMstChanges`; ánh xạ mã lỗi → `reason`; luồng MST + HQ chỉ upsert MST đổi, không xóa, không lặp; `HqSaveStepError` khi bước kéo theo lỗi; `saveTeamRoster` trả `mstSync`, cache chỉ đổi sau thành công |
| C | `tests/useMSTAssignmentImportSaveWorkspace.test.jsx`, `tests/useMSTAssignmentRowCommitWorkspace.test.jsx` | Câu thông báo từng nhánh ở bảng C.8; gửi `baseline = originalRows` |
| D | `tests/server-v4/uiPreferencesService.test.js` (mới) | Chuẩn hóa; ẩn hết → 400; không phải admin bỏ ẩn cột nhạy cảm → 403; gộp phần khác của tài liệu |
| D | `tests/importColumnConfig.test.js`, `tests/useDataImporterColumnConfig.test.jsx` | Cache đổi sau thành công; lỗi giữ cache; hàng đợi giữ thứ tự; toast lỗi độ rộng có `{ prefix: false }`; hộp thoại giữ bản nháp khi lỗi |
| Chung | `tests/v4SavePathsWriteGuard.test.js`, `tests/server-v4/sharedSyncStorageWriteGuard.test.js` | Mục "Chặn tái phát" |

### Property-Based Tests

| File | Thuộc tính | Bộ sinh |
|---|---|---|
| `tests/server-v4/kpiAdjustmentsLifecycle.property.test.js` (mới) | Chuỗi ngẫu nhiên tạo/sửa/duyệt/từ chối/xóa trên store giả trong bộ nhớ có cùng luật với store Postgres: danh sách không có phiếu đã xóa; `version` tăng đúng 1 mỗi lần ghi; `note` không đổi khi từ chối; `createdBy` không đổi; tự duyệt luôn 403 (Property 1, 8) | người tạo ∈ 3 tài khoản, quyền ngẫu nhiên, lý do chuỗi bất kỳ |
| `tests/server-v4/kpiRuleSetRoundTrip.property.test.js` (mới) | Bộ quy tắc bất kỳ (thêm trường lạ, bậc `{from,to,add}`, `applyFrom` rỗng hoặc ngày hợp lệ) → lưu → đọc qua `buildRuleCollection` bằng nguyên văn, trừ `version` (= cũ + 1) và `updatedAt` (Property 1, 3) | `fc.record` lồng nhau, `fc.date` cắt `yyyy-mm-dd` |
| `tests/server-v4/postgresTeamsStoreStableIds.property.test.js` (mới) | Roster R0, R1 ngẫu nhiên (đổi tên, chuyển tổ, thêm, xóa): mã dòng của mã cũ còn trong R1 giữ nguyên; lưu R1 = R0 không đổi gán MST (Property 5) | tên tiếng Việt có dấu, mã trùng giữa các tổ |
| `tests/mstAssignmentChanges.property.test.js` (mới) | Áp `buildMstChanges(baseline, next)` lên `baseline` ra đúng `next`; dòng không đổi không có trong thay đổi; sự kiện máy chủ = `diffMSTRows` cũ (Property 1, 2) | bảng 0..50 dòng, ngày rỗng hoặc hợp lệ |
| `tests/mstSaveFlow.hq.property.test.js` (mới) | Danh mục HQ H và bảng MST bất kỳ: 0 lệnh xóa HQ; tập MST được upsert = tập MST có Đại lý HQ đổi; một vòng (Property 6) | H 0..30 MST, bảng MST là tập con hoặc chồng lấn H |
| `tests/server-v4/uiPreferencesNormalization.property.test.js` (mới) | Chuẩn hóa máy chủ = chuẩn hóa client; không phải admin thì `status`, `history`, `update` luôn ẩn (Property 2, 8) | `hidden` là tập con ngẫu nhiên của mọi mã cột cộng mã lạ, `widths` số bất kỳ |
| `tests/v4SavePathsWriteGuard.test.js` | Không PUT khóa bị chặn, không unhandled rejection (Property 4) | xem mục "Chặn tái phát" |

Mỗi property test cố định `seed` khi báo lỗi để chạy lại được; `numRuns` 100 (200 cho guard nếu thời gian cho phép).

### Integration Tests

**Route test** (supertest, `buildV4App` với `persistence` giả; cùng kiểu `tests/server-v4/postgresKpiAdjustmentsRoute.test.js`):

| File | Ca chính |
|---|---|
| `tests/server-v4/postgresKpiAdjustmentsRoute.test.js` | 401/403 từng route; `POST /:id/status` từ chối có lý do; tự duyệt 403; `DELETE` theo QĐ-02 (người tạo + chờ duyệt: 200; người tạo + đã duyệt: 403; người duyệt: 200); `expectedVersion` lệch 409; chế độ SQLite giả: `DELETE` 501 |
| `tests/server-v4/postgresKpiRulesRoute.test.js`, `tests/server-v4/kpiRulesHistoryRoutes.test.js` | Mọi route ở B.2 dưới cả `/api/v4/kpi-rules` và `/api/v4/rules`; 403 thiếu quyền; `GET /history` từ store; 503 khi không có store (ca cũ giữ); 501 với store SQLite |
| `tests/server-v4/postgresMstAssignmentsRoute.test.js` | `POST /batch` 200/400/403/404/409; `POST /company-sync`; `GET /history`; 501 khi không có store |
| `tests/server-v4/sharedSyncRoutes.test.js` | PUT `team_roster_v1`: admin 200 có `meta.mstSync`, tài khoản thiếu quyền 403; GET `mst_history_v1` đọc sự kiện; GET `ui_layout_config_v1` và bootstrap trả cấu hình đúng tài khoản; PUT năm khóa bị chặn vẫn 404 |
| `tests/server-v4/uiPreferencesRoutes.test.js` (mới) | GET/PUT, 401, 400, 403 không phải admin, hai tài khoản không ảnh hưởng nhau |

**Acceptance trên stack test (AGENTS.md §8)** — chạy một nhóm một lần, sau khi nhóm đó xong:

Chuẩn bị:
1. Khi API trên stack vẫn chạy bản `dist/server-v4` cũ: `node .cutover/save-paths-counts.mjs` (ghi `.tmp/save-paths-counts-before.json`) và `node .cutover/probe-save-paths-parity.mjs --snapshot before`.
2. Dừng API.
3. `pnpm run build:server-v4`.
4. `node .cutover/run-migration.mjs` (áp migration của nhóm; phải chạy trước bước 5, xem N6).
5. Khởi động API mới bằng `pwsh -NoProfile -File .cutover/start-api.ps1` và UI bằng `.cutover/run-ui.ps1` (chạy nền từ file script, cổng 5001 và 4180).
6. `node .cutover/probe-save-paths-parity.mjs --snapshot after --compare` phải báo khớp; `node .cutover/save-paths-counts.mjs` phải bằng bản trước.

Script acceptance (mới, cùng kiểu `.cutover/probe-shared-sync-ui.mjs`; dùng `accept-lib.mjs` để đăng nhập; chung thư viện `.cutover/accept-save-paths-lib.mjs` cho đếm dòng, tài khoản tạm, theo dõi request, dọn dữ liệu): `.cutover/accept-save-paths-<nhóm>.mjs --phase save|verify|offline|cleanup`. Mỗi lần chạy ghi `.tmp/accept-save-paths-<nhóm>.json`. Trong mọi pha, trang lắng nghe `response` và đếm PUT `/shared-sync/storage/<khóa bị chặn>` (phải 0), và gắn `addInitScript` đếm sự kiện `unhandledrejection` cùng `pageerror` (phải 0).

Quy trình cho từng nhóm:
1. `--phase save`: làm thao tác bằng tài khoản `admin`, kiểm thông báo thành công hiện **sau** phản hồi 2xx; ghi lại giá trị mong đợi.
2. `--phase verify`: tải lại trang, kiểm giá trị còn.
3. Khởi động lại API (dừng tiến trình nền, chạy lại `.cutover/start-api.ps1`), rồi `--phase verify` lần nữa.
4. Lỗi quyền: script tạo tài khoản tạm vai trò mặc định qua `/api/v4/auth/accounts`, gửi lệnh ghi thẳng tới API (không qua nút đã ẩn) và kiểm 403 + câu tiếng Việt; với thao tác giao diện cho phép (ví dụ nhân viên duyệt phiếu của mình bị chặn), kiểm câu trên màn hình.
5. Mất kết nối: dừng API, `--phase offline` bấm lưu, kiểm câu "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.", không có thông báo thành công, nội dung đang nhập còn. Khởi động lại API.
6. `--phase cleanup`: xóa dữ liệu thử (dòng có dấu `ACCEPT-SAVE-PATHS` trong ghi chú/tên, MST thử `0999000001`–`0999000009`, tài khoản tạm, dòng `config_documents` của tài khoản tạm và khôi phục cấu hình cột của `admin` về như trước), rồi `node .cutover/save-paths-counts.mjs` so với bản trước: khớp. Phiếu KPI thử bị xóa mềm phải xóa hẳn bằng SQL trong script (tài khoản migration). Không đụng các dòng demo "LIST COMMIT 14.2".

Thao tác theo nhóm:

| Nhóm | `save` | `verify` kiểm | Lỗi kiểm thêm |
|---|---|---|---|
| D | Ẩn cột "Đại lý", Áp dụng; kéo cột MST rộng 160; khôi phục mặc định rồi ẩn lại "Đại lý" | Cột còn ẩn, độ rộng còn; đăng nhập tài khoản tạm thấy cấu hình mặc định | Tài khoản tạm gửi PUT bỏ ẩn `status` → 403 "Chỉ tài khoản admin…" |
| A | Tạo phiếu (ghi chú `ACCEPT-SAVE-PATHS`) bằng tài khoản tạm; `admin` từ chối có lý do; tạo phiếu thứ hai, duyệt hàng loạt 2 phiếu trong đó 1 phiếu do `admin` tạo; xóa một phiếu | Phiếu còn, `createdBy` đúng; lịch sử có dòng từ chối kèm lý do, ghi chú gốc còn; hàng loạt báo "Đã duyệt 1/2 phiếu." kèm lý do; phiếu đã xóa không hiện và không vào báo cáo tháng | Tài khoản tạm duyệt qua API → 403; tài khoản tạm xóa phiếu đã duyệt → 403 |
| B | Đổi "Áp dụng từ ngày" `2099-12-31`, Lưu; thêm bộ mới; đặt bộ mới làm mặc định; khôi phục phiên bản đầu từ lịch sử; xóa bộ mới | Ngày còn `2099-12-31`; lịch sử có các phiên bản sau tải lại; bộ mặc định đúng; báo cáo phía máy chủ dùng bộ mặc định mới | Tài khoản tạm lưu qua API → 403; hai lần lưu với cùng `expectedVersion` → lần hai 409 câu tiếng Việt |
| C | Thêm 2 dòng MST thử (một tên có trong Tổ đội, một tên không có), đặt Đại lý HQ cho 1 dòng; lưu bảng; sửa một dòng; đổi tên một nhân viên trong Tổ đội rồi lưu Tổ đội; trên trang Đại lý HQ đổi tên công ty của MST thử | Dòng MST còn đúng (tên ngoài Tổ đội còn nguyên); số dòng `tax_code_agency_bindings` chỉ tăng đúng số MST thử có Đại lý HQ; lịch sử MST hiện ở tab Gán MST và trang Tổ đội; tên nhân viên mới hiện trên dòng MST; tên công ty mới hiện ở Gán MST; lưu Tổ đội không đổi gì → `mst_assignments` không đổi (đếm và so dòng) | Tài khoản tạm lưu bảng qua API → 403; sửa dòng với `expected` cũ → 409 "đã được người khác chỉnh sửa" |

Sau mỗi nhóm: chạy `pnpm test:safe:all`, `pnpm lint`, kiểm kiểu hai phía; ghi kết quả vào `task.md` (`Done` / `Verify` / `Risk` / `Decision` / `Next`) và bead tương ứng; dọn tiến trình nền đã khởi động.
