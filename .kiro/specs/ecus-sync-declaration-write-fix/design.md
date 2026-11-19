# ECUS Sync Declaration Write Fix — Bugfix Design

## Overview

Số tờ khai VNACCS = **11 chữ số gốc** (định danh tờ khai) + **1 chữ số thứ 12** (số lần sửa đổi/bổ sung). Các bản cùng 11 số đầu và cùng nhánh là **cùng một tờ khai, khác phiên bản**, và phải gộp về **một record** — cơ chế dedup hiện tại đã đúng.

Lỗi cần sửa: khi gộp, hệ thống **không đảm bảo giữ bản có số đuôi lớn nhất**. Trong `declarationsImportService.ts`, `mergeDeclarationRows` để `so_tk`, `so_tk_full`, `so_tk_suffix` trong `skipFields` → khi `key` đã tồn tại, số đuôi **không bao giờ cập nhật** (bản vào trước thắng). Đồng thời, vòng lặp `buildImportPlan` gộp theo **thứ tự xuất hiện trong batch**, không theo số phiên bản, nên cùng batch cũng sai (Kịch bản C).

Chiến lược fix (tối thiểu, đúng phạm vi):
1. Thêm logic **so sánh số đuôi** khi gộp cùng `key`: chỉ cập nhật `so_tk_full`/`so_tk_suffix` khi đuôi mới **> ** đuôi hiện tại (monotonic max), áp dụng cho cả luồng cùng-batch và nhiều-lần-import.
2. Bỏ `so_tk_full`/`so_tk_suffix` khỏi `skipFields` NHƯNG xử lý riêng bằng nhánh có điều kiện (không assign vô điều kiện) — xem đánh đổi ở mục Fix Implementation.
3. Bảo toàn `so_tk` canonical = **11 số** thống nhất giữa Excel và ECUS; suffix luôn suy ra từ **chuỗi chữ số** (digits), không từ raw string thô.
4. Không đụng `co_count`/cột nhánh (ngoài phạm vi).

## Glossary

- **Bug_Condition (C)**: Batch chứa ≥ 2 bản cùng `key` (11 số đầu + nhánh) với số đuôi khác nhau, và bản có đuôi lớn nhất **không** phải bản được xử lý/lưu đầu tiên.
- **Property (P)**: Sau khi gộp, record giữ `so_tk_full`/`so_tk_suffix` của bản có **đuôi lớn nhất**; giữ nguyên dữ liệu nghiệp vụ; không tạo bản trùng.
- **Preservation (¬C)**: Input không dính bug (chỉ một bản trong nhóm `key`, hoặc bản đuôi lớn nhất vốn đã đến trước — Kịch bản A) phải cho kết quả trùng khớp hành vi hiện tại.
- **base11(so_tk)**: 11 chữ số đầu = `so_tk` canonical (định danh tờ khai).
- **suffix(so_tk_full)**: chữ số thứ 12 (số lần sửa đổi/bổ sung). Suy ra từ `digits(so_tk_full).slice(11)`.
- **mergeDeclarationRows**: hàm trong `server-v4/src/modules/declarations/declarationsImportService.ts` gộp bản incoming vào record đang lưu.
- **buildImportPlan**: hàm lặp qua `rawRows`, dựng `workingByKey`, gọi `mergeDeclarationRows`, sinh `previewRows`/`commitEntries`.
- **normalizeDeclarationNumber**: chuẩn hóa số tờ khai. Bản server-v4 (`legacy-normalizers.ts`) **cắt còn 11 số** = canonical cho key. Bản domain (`packages/domain/src/declSearch.js`) **giữ toàn bộ chữ số** (dùng cho duplicate-prefix ở tầng đọc/search với tham số length=11 khi cần).

## Bug Details

### Bug Condition

Bug kích hoạt khi tập input chứa ≥ 2 bản của cùng một tờ khai (cùng 11 số đầu + cùng nhánh) với số đuôi khác nhau, và bản đuôi lớn nhất không được xử lý/lưu đầu tiên. Nguyên nhân: `so_tk_full`/`so_tk_suffix` nằm trong `skipFields`, và vòng lặp gộp theo thứ tự batch thay vì so sánh đuôi.

**Formal Specification:**
```
FUNCTION isBugCondition(batch)
  INPUT: batch of type List<ImportedDeclarationRow>
  OUTPUT: boolean

  FOR EACH key IN groupBy(batch, base11(row.so_tk) + "_" + row.nhanh) DO
    versions ← rowsFor(key)
    IF count(versions) >= 2
       AND suffix(argmaxSuffix(versions)) != suffix(firstProcessed(versions))
    THEN RETURN true
  END FOR
  RETURN false
END FUNCTION
```

Định nghĩa: `base11` = 11 chữ số đầu; `suffix` = chữ số thứ 12; `argmaxSuffix` = bản có `suffix` lớn nhất trong nhóm cùng `key`.

### Examples

- **Kịch bản B (SAI)**: import đuôi `0` (`108655415630`) trước, rồi đồng bộ lại đuôi `2` (`108655415632`). Kỳ vọng `so_tk_full = 108655415632`; thực tế kẹt ở `...630` vì skipFields chặn cập nhật.
- **Kịch bản C (SAI)**: cả đuôi `0` và đuôi `2` trong cùng một batch. Hệ thống giữ đuôi `0` vì xử lý trước trong mảng; summary `{imported: 0, updated: 1, skipped: 1}`, `so_tk_full = ...630`. Kỳ vọng `...632`.
- **Kịch bản A (ĐÚNG — đối chứng)**: đuôi `2` trước rồi đuôi `0`. Giữ `108655415632`. Cần bảo toàn.
- **Cross-source (nguy cơ)**: nếu Excel giữ toàn bộ chữ số còn ECUS cắt 11, hai nguồn có thể sinh `so_tk` khác nhau → lệch key. Cần thống nhất canonical = 11 số ở luồng import.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Dedup theo `key` (11 số đầu + nhánh) về một record duy nhất — giữ nguyên (2.1, 3.2).
- Dữ liệu nghiệp vụ đã gán trên record hiện có: `nhan_vien`/`staff_name_snapshot`, `team`/`team_name_snapshot`, `agency`/`dai_ly`/`agency_text`, `licenses`/KPI, `reviewed`/`reviewed_at` — không đổi (2.3, 3.3, 3.5).
- Review-lock cho dữ liệu nghiệp vụ của record đã reviewed — giữ nguyên (3.3).
- Lọc MST include/exclude — giữ nguyên (3.4).
- Toàn bộ luồng cho tờ khai không có phiên bản trùng — không thay đổi.

**Scope:**
Mọi input **không** dính Bug Condition (nhóm `key` chỉ một bản, hoặc bản đuôi lớn nhất vốn đã tới trước) phải cho kết quả trùng `F`. Chỉ `so_tk_full`/`so_tk_suffix` được phép thay đổi, và chỉ theo hướng "tăng lên đuôi lớn nhất".

## Hypothesized Root Cause

1. **skipFields chặn cập nhật số đuôi (nguyên nhân chính, đã xác minh)**: `so_tk`, `so_tk_full`, `so_tk_suffix` nằm trong `skipFields` của `mergeDeclarationRows` → khi `key` tồn tại, số đuôi không bao giờ cập nhật → bản vào trước thắng (1.1, 1.2).

2. **Vòng lặp gộp theo thứ tự batch, không theo phiên bản**: trong `buildImportPlan`, `workingByKey` cập nhật tuần tự theo `rawRows`; bản đầu tiên của mỗi `key` được `insert`, các bản sau `merge` — nhưng merge lại bị skipFields chặn số đuôi. Kết quả phụ thuộc thứ tự mảng thay vì `argmaxSuffix` (1.3, Kịch bản C).

3. **Chuẩn hóa số tờ khai không thống nhất giữa nguồn**: `declSearch.js` (domain) giữ toàn bộ chữ số; `legacy-normalizers.ts` (server-v4) cắt 11. Nếu luồng import không dùng nhất quán bản server-v4, có nguy cơ lệch key xuyên nguồn (1.4).

4. **suffix suy ra từ raw string thô**: `so_tk_suffix = (soTkRaw || soTk).slice(soTk.length)` cắt theo độ dài `so_tk` trên chuỗi raw có thể chứa ký tự không phải số → suffix có thể lệch. Nên suy ra suffix từ chuỗi **digits** đã chuẩn hóa.

## Correctness Properties

Property 1: Bug Condition — Luôn giữ số đuôi lớn nhất khi gộp

_For any_ batch thỏa Bug Condition (isBugCondition trả về true), sau khi commit import, mỗi record đã gộp SHALL có `so_tk_full` và `so_tk_suffix` bằng của bản có **số đuôi (thứ 12) lớn nhất** trong nhóm cùng `key`, đồng thời chỉ tồn tại **một** record cho mỗi `key` và toàn bộ dữ liệu nghiệp vụ (`nhan_vien`/`staff_name_snapshot`, `team`/`team_name_snapshot`, `agency`/`dai_ly`/`agency_text`, `licenses`/KPI, `reviewed`/`reviewed_at`) giữ nguyên.

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Preservation — Input không dính bug giữ nguyên hành vi

_For any_ input mà Bug Condition **không** đúng (isBugCondition trả về false) — nhóm `key` chỉ một bản, hoặc bản đuôi lớn nhất đã được xử lý trước (Kịch bản A) — luồng đã sửa (F') SHALL cho kết quả trùng khớp luồng hiện tại (F): cùng record, cùng `so_tk_full`/`so_tk_suffix`, cùng summary `{imported, updated, skipped, reviewLocked}`.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

Property 3: Cross-source — Excel và ECUS cùng canonical key

_For any_ tờ khai `d`, key tính từ Excel và từ ECUS SHALL bằng nhau: `base11(normalize(d.so_tk)) + "_" + d.nhanh` cho cùng kết quả bất kể nguồn, nhờ `so_tk` canonical = 11 số thống nhất tại luồng import.

**Validates: Requirements 2.4**

## Fix Implementation

### Changes Required

**File 1**: `server-v4/src/modules/declarations/declarationsImportService.ts`

**Hàm `mergeDeclarationRows`** — xử lý số đuôi có điều kiện:

Có hai cách khả dĩ để cho phép cập nhật `so_tk_full`/`so_tk_suffix`:

- **Cách A — bỏ hẳn khỏi `skipFields` và để `assign` vô điều kiện.**
  - Đánh đổi: đơn giản nhất về code, nhưng `assign` ghi đè theo **giá trị incoming**, nên bản đuôi nhỏ hơn đến sau vẫn ghi đè bản đuôi lớn → làm hỏng Kịch bản A (regression 3.1). Cũng khiến `so_tk` (11 số) có thể bị ghi đè không cần thiết. **Loại.**

- **Cách B (CHỌN) — giữ `so_tk`, `declaration_no` trong `skipFields`; bỏ `so_tk_full`/`so_tk_suffix`/`declaration_no_raw` ra và xử lý bằng một nhánh riêng "chỉ cập nhật khi đuôi mới > đuôi hiện tại" (monotonic max).**
  - Đánh đổi: thêm ~10 dòng logic so sánh suffix, nhưng bảo toàn Kịch bản A một cách tường minh (đuôi nhỏ đến sau **không** ghi đè), và giữ `so_tk` canonical ổn định. Đây là hành vi đúng theo 2.2 + 3.1.

  Logic (pseudocode):
  ```
  currentSuffix ← suffixDigit(merged.so_tk_full ?? merged.so_tk)   // số, mặc định 0 nếu rỗng
  incomingSuffix ← suffixDigit(incoming.so_tk_full ?? incoming.so_tk)
  IF incomingSuffix > currentSuffix THEN
    assign('so_tk_full', incoming.so_tk_full)
    assign('so_tk_suffix', digitsSuffix(incoming.so_tk_full))
    assign('declaration_no_raw', incoming.declaration_no_raw ?? incoming.so_tk_full)
  END IF
  // so_tk (11 số) và declaration_no vẫn ở skipFields → không đổi
  ```
  - `suffixDigit(x)`: lấy `digits(x)`, nếu length > 11 trả `Number(digits.slice(11))` else `0`. So sánh bằng số để `10 > 2` đúng nếu suffix nhiều chữ số (phòng thủ; thực tế 1 chữ số).
  - Đặt `so_tk_full`/`so_tk_suffix`/`declaration_no_raw` **ra khỏi** `skipFields`; giữ lại `so_tk`, `declaration_no` trong `skipFields`.
  - Nhánh này chạy **sau** vòng `for` gộp field thường (để không bị `assign` chung đụng tới, vì đã loại khỏi skipFields nghĩa là vòng for sẽ thử assign — do đó phải **vẫn giữ chúng trong một tập bỏ-qua-trong-vòng-for** rồi xử lý riêng). Cụ thể: giữ một tập nội bộ `deferSuffixFields = {so_tk_full, so_tk_suffix, declaration_no_raw}` để `for` bỏ qua, rồi áp logic monotonic max ở cuối.

**Hàm `buildImportPlan`** — bảo đảm đúng cả trong cùng batch (Kịch bản C):
  - Nhánh `insert` (lần đầu gặp `key`) giữ nguyên.
  - Vấn đề Kịch bản C: bản thứ hai cùng `key` đi vào nhánh `merge`; `existing` là bản đầu (đuôi 0), `incoming` là đuôi 2 → logic monotonic max ở `mergeDeclarationRows` sẽ nâng lên đuôi 2. Nếu thứ tự ngược (đuôi 2 trước, đuôi 0 sau — Kịch bản A), monotonic max giữ đuôi 2. → Chỉ cần logic ở `mergeDeclarationRows` là đủ cho cả B và C; **không cần sắp lại `rawRows`**. Điều này giữ thay đổi tối thiểu.
  - Lưu ý summary: khi bản đuôi lớn hơn thực sự nâng số đuôi, `merged.changed = true` → tính `updated`; khi đuôi nhỏ hơn đến sau và không đổi gì khác → `merged.changed = false` → `skipped`. Hành vi này nhất quán với ngữ nghĩa hiện tại.

**Hàm `mapImportedDeclaration`** — suffix từ digits, canonical 11 số:
  - `so_tk` đã dùng `normalizeDeclarationNumber` (server-v4, cắt 11) = canonical. Giữ nguyên.
  - Sửa `so_tk_suffix` để suy ra từ **digits** thay vì slice raw: `so_tk_suffix = digits(soTkRaw).slice(11)` (digits = `soTkRaw.replace(/\D/g,'')`). Tránh lệch khi raw chứa ký tự lạ.
  - `so_tk_full`: giữ `soTkRaw || soTk` (bản hiển thị đầy đủ). Không đổi hành vi cho input số thuần.

**File 2 (rà soát, KHÔNG sửa nếu không cần)**: `packages/domain/src/declSearch.js` và `server-v4/src/legacy/legacy-normalizers.ts`.
  - **Quyết định canonical**: dùng **bản server-v4 (`legacy-normalizers.ts`, cắt 11 số)** làm canonical cho `so_tk`/key ở toàn bộ luồng import (Excel + ECUS đều đi qua `mapImportedDeclaration`). Không sửa hai hàm `normalizeDeclarationNumber`.
  - Lý do không hợp nhất/không sửa `declSearch.js`: bản domain được dùng ở tầng đọc/search/duplicate-prefix (với tham số `length=11` khi cần cắt) và nhiều caller frontend (`storeCoreHelpers.js`, `importer.js`, `storeRuntime.js`, `dataImporterDuplicateReviewUtils.js`, `businessSnapshotSqlite.js`). Đổi hành vi mặc định của nó (ví dụ luôn cắt 11) sẽ ảnh hưởng hiển thị/so khớp `so_tk_full` ở frontend → nguy cơ regression ngoài phạm vi. Ta chỉ cần **luồng import** thống nhất canonical, việc này đã đạt qua `mapImportedDeclaration`.
  - Xác nhận: mọi nơi tính duplicate-prefix đã truyền `length = 11` (`declSearch.js` L151, `DeclarationsRepository.ts` L341/L435, `sqliteDeclarationRowsTable.ts` L296, `businessSnapshotSqlite.js` L50) → prefix key nhất quán 11 số ở tầng đọc.

### Điểm cần quyết định (Requirement 2.5) — record đã `reviewed`

**Vấn đề**: Hiện `mergeDeclarationRows` return sớm khi `existing.reviewed` (locked=true, changed=false), nên record reviewed **không** cập nhật cả số đuôi.

**Phương án**:
- (P1) Reviewed → khóa toàn bộ, **không** cập nhật số đuôi. Đơn giản, giữ nguyên hành vi hiện tại, nhưng để record reviewed kẹt ở đuôi cũ.
- (P2 — ĐỀ XUẤT CHỐT) Reviewed → khóa **dữ liệu nghiệp vụ** (nhân viên/team/agency/licenses/reviewed) nhưng **vẫn cập nhật `so_tk_full`/`so_tk_suffix`** lên đuôi lớn nhất, vì đây là **định danh phiên bản tờ khai**, không phải dữ liệu nghiệp vụ được duyệt. Việc duyệt là duyệt gán nhân sự/KPI, không phải "chốt phiên bản số tờ khai".

**Chốt**: chọn **P2**. Điều chỉnh nhánh reviewed trong `mergeDeclarationRows`: thay vì return thẳng, áp **chỉ** logic monotonic-max suffix rồi return với `locked=true`; nếu suffix có tăng thì `changed=true` (đi vào `updated` và ghi `commitEntries` chỉ đổi `so_tk_full`/`so_tk_suffix`), ngược lại `changed=false` (đếm `reviewLocked` như cũ). Dữ liệu nghiệp vụ tuyệt đối không đổi (thỏa 2.5, 3.3).

> Ghi chú traceability: P2 mở rộng nhẹ hành vi so với F (record reviewed trước đây bất biến hoàn toàn). Đây là thay đổi **có chủ đích** theo 2.2/2.5, được phản ánh trong Property 1 (áp cho cả bản reviewed) và **không** vi phạm Preservation vì các trường hợp reviewed nằm trong Bug Condition (có đuôi lớn hơn đến sau).

## Testing Strategy

### Validation Approach

Hai pha: (1) tái hiện counterexample trên code **chưa sửa** để xác nhận root cause; (2) sau khi sửa, kiểm chứng fix đúng và không phá hành vi cũ. Integration chạy trên **bản sao** `data/storage.sqlite` (không đụng dữ liệu gốc).

### Exploratory Bug Condition Checking

**Goal**: Surface counterexample trước khi sửa; xác nhận/bác bỏ root cause. Nếu bác bỏ → hypothesize lại.

**Test Plan**: Dựng batch nhiều bản cùng `key`, chạy `commitEcusImport`/`buildImportPlan` trên code chưa sửa, assert `so_tk_full` kết quả.

**Test Cases**:
1. **Kịch bản B**: import đuôi `0` rồi đồng bộ lại đuôi `2` → kỳ vọng `...632`, sẽ FAIL (`...630`) trên code chưa sửa.
2. **Kịch bản C**: đuôi `0` và `2` cùng một batch → kỳ vọng `...632`, sẽ FAIL (`...630`) trên code chưa sửa.
3. **Cross-source key**: cùng số tờ khai qua path Excel và path ECUS → kỳ vọng cùng `key`; kiểm tra suffix suy từ digits.

**Expected Counterexamples**: `so_tk_full` kẹt ở đuôi nhỏ vì `skipFields` chặn; thứ tự batch quyết định thay vì `argmaxSuffix`.

### Fix Checking

**Goal**: Với mọi input dính Bug Condition, kết quả giữ đuôi lớn nhất.

**Pseudocode:**
```
FOR ALL batch WHERE isBugCondition(batch) DO
  commitEcusImport'(batch)
  FOR EACH key IN groupBy(batch) DO
    record ← storedRecordFor(key)
    winner ← argmaxSuffix(rowsFor(key))
    ASSERT record.so_tk_full   = winner.so_tk_full
    ASSERT record.so_tk_suffix = suffix(winner.so_tk_full)
    ASSERT countStored(key) = 1
    ASSERT businessFieldsUnchanged(record)
  END FOR
END FOR
```

### Preservation Checking

**Goal**: Với input không dính bug, `F' = F`.

**Pseudocode:**
```
FOR ALL batch WHERE NOT isBugCondition(batch) DO
  ASSERT commitEcusImport(batch) = commitEcusImport'(batch)
END FOR
```

**Testing Approach**: PBT phù hợp cho preservation vì sinh nhiều input tự động, bắt edge case, và bảo đảm hành vi không đổi cho toàn miền input không-bug.

**Test Plan**: Quan sát hành vi trên code chưa sửa cho các nhóm `key` một-bản và Kịch bản A, rồi viết PBT giữ đúng hành vi đó sau khi sửa.

**Test Cases**:
1. **Kịch bản A**: đuôi `2` trước, đuôi `0` sau → giữ `...632` (không đổi so với F).
2. **Single-version**: mỗi `key` một bản → record và summary trùng F.
3. **Business fields lock**: record đã gán nhân viên/team/agency/licenses/reviewed → không đổi khi gặp lại.
4. **MST include/exclude**: lọc theo MST giữ nguyên.

### Unit Tests

- `suffixDigit`/`digitsSuffix`: trích đúng chữ số thứ 12 từ chuỗi có/không ký tự lạ, độ dài < 11, = 11, > 11.
- So sánh monotonic max: đuôi mới > / = / < đuôi hiện tại → cập nhật/không.
- `mapImportedDeclaration`: `so_tk` canonical = 11 số; `so_tk_suffix` suy từ digits.
- `mergeDeclarationRows`: nhánh reviewed (P2) chỉ đổi `so_tk_full`/`so_tk_suffix`, không đổi business fields.

### Property-Based Tests

- Sinh nhóm phiên bản ngẫu nhiên cùng `key`, thứ tự ngẫu nhiên → kết quả luôn = `argmaxSuffix` (Property 1).
- Sinh input không-bug ngẫu nhiên → `F' = F` (Property 2).
- Sinh số tờ khai + nhánh ngẫu nhiên → key Excel = key ECUS (Property 3).
- Bất biến: business fields unchanged sau mọi lần gộp.

### Integration Tests

- Trên bản sao `data/storage.sqlite`: chạy Kịch bản A (bảo toàn), B (đuôi 0 rồi 2), C (cả 2 trong 1 batch); assert `so_tk_full`, đếm record theo `key`, summary `{imported, updated, skipped, reviewLocked}`.
- Record đã reviewed gặp đuôi lớn hơn (P2): `so_tk_full`/`so_tk_suffix` cập nhật, business fields + `reviewed` giữ nguyên.
- Cross-source: import cùng tờ khai qua Excel rồi ECUS (và ngược lại) → gộp về một record, không tạo bản trùng.
