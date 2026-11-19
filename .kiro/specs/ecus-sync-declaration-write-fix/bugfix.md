# Bugfix Requirements Document

## Introduction

Số tờ khai VNACCS gồm **11 chữ số gốc** (định danh tờ khai) cộng thêm **1 chữ số cuối cùng (số thứ 12)** biểu thị **số lần sửa đổi/bổ sung** theo chỉ thị hải quan. Ví dụ `108655415630` (đuôi `0`) và `108655415632` (đuôi `2`) là **cùng một tờ khai**, chỉ khác **phiên bản**. Vì vậy việc gộp các bản theo **11 số đầu** là **đúng nghiệp vụ**, và cơ chế chống trùng lặp hiện tại đã hoạt động đúng: import lại bằng Excel hoặc đồng bộ lại từ ECUS với các đuôi khác nhau vẫn gộp về **một record duy nhất**, không tạo bản trùng (đã kiểm chứng).

Lỗi thật cần sửa là: **hệ thống không đảm bảo giữ bản có số đuôi (thứ 12) lớn nhất**. Trong `server-v4/src/modules/declarations/declarationsImportService.ts`, hàm `mergeDeclarationRows` để `so_tk`, `so_tk_full`, `so_tk_suffix` trong `skipFields`. Do đó khi `key` (11 số + nhánh) đã tồn tại, số tờ khai — kể cả phần đuôi — **không bao giờ được cập nhật**. Kết quả là **bản vào trước thắng** `so_tk_full`, bất kể nó là phiên bản cũ hơn.

Lỗi đã được tái hiện bằng dữ liệu thật trên bản sao `data/storage.sqlite`. Phạm vi spec này **chỉ tập trung** vào hai mục: (1) luôn giữ phiên bản có số đuôi lớn nhất khi gộp, và (2) chống trùng xuyên nguồn (Excel và ECUS dùng cùng chuẩn hóa số tờ khai). Hai lỗi phụ khác (co_count không đọc `co_count_num`; query mặc định thiếu cột nhánh) **không thuộc phạm vi** spec này và sẽ được tách bead/spec riêng.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN một tờ khai được import với `key` (11 số đầu + nhánh) đã tồn tại AND bản mới có số đuôi (thứ 12) lớn hơn bản đã lưu THEN hệ thống giữ nguyên `so_tk_full`/`so_tk_suffix` của bản cũ vì `so_tk`, `so_tk_full`, `so_tk_suffix` nằm trong `skipFields` của `mergeDeclarationRows` (bản vào trước thắng).

1.2 WHEN đồng bộ đuôi `0` trước rồi đồng bộ lại đuôi `2` (bản mới hơn) cho cùng một tờ khai (Kịch bản B) THEN `so_tk_full` bị kẹt ở `108655415630` thay vì cập nhật lên `108655415632`.

1.3 WHEN cả đuôi `0` và đuôi `2` của cùng một tờ khai nằm trong cùng một batch (Kịch bản C) THEN hệ thống giữ đuôi `0` vì nó được xử lý trước trong mảng, không theo số phiên bản; summary trả về `{imported: 0, updated: 1, skipped: 1}` với `so_tk_full` sai (`...630`).

1.4 WHEN Excel và ECUS chuẩn hóa số tờ khai khác nhau (`packages/domain/src/declSearch.js` giữ toàn bộ chữ số, còn `server-v4/src/legacy/legacy-normalizers.ts` cắt còn 11) THEN hai nguồn có thể sinh `so_tk` canonical không thống nhất, tạo nguy cơ lệch key giữa các nguồn.

### Expected Behavior (Correct)

2.1 WHEN nhiều bản của cùng một tờ khai (trùng 11 số đầu và cùng nhánh) được import THEN hệ thống SHALL gộp về **một record duy nhất** theo `key` 11-số-đầu + nhánh, không tạo bản trùng (giữ nguyên hành vi đúng hiện tại).

2.2 WHEN gộp nhiều bản cùng `key` THEN hệ thống SHALL đặt `so_tk_full` và `so_tk_suffix` theo bản có **số đuôi (thứ 12) lớn nhất** trong tập cùng 11-số-đầu — bất kể bản mới đến trước hay sau, bất kể trong cùng batch hay qua nhiều lần import/đồng bộ, và bất kể nguồn là Excel hay ECUS.

2.3 WHEN cập nhật số đuôi theo bản lớn nhất THEN hệ thống SHALL giữ nguyên dữ liệu nghiệp vụ đã gán trên record (`nhan_vien`/`staff_name_snapshot`, `team`/`team_name_snapshot`, `agency`/`dai_ly`/`agency_text`, `licenses`/KPI, `reviewed`/`reviewed_at`) — chỉ cập nhật `so_tk_full`/`so_tk_suffix`.

2.4 WHEN Excel và ECUS import cùng một tờ khai THEN hệ thống SHALL dùng **cùng chuẩn hóa số tờ khai canonical = 11 số** cho `so_tk` (để cùng `key`), đồng thời giữ đuôi ở `so_tk_full`/`so_tk_suffix`, nhằm chống trùng xuyên nguồn và không lệch key.

2.5 WHEN một record đã `reviewed` được gặp lại với bản có đuôi lớn hơn THEN hệ thống SHALL tôn trọng review-lock đối với dữ liệu nghiệp vụ (không đổi nhân viên/team/agency/licenses/reviewed), NHƯNG việc có cập nhật `so_tk_full`/`so_tk_suffix` cho bản reviewed hay không là **điểm cần quyết định ở design** (design.md phải nêu rõ và chốt phương án).

### Unchanged Behavior (Regression Prevention)

3.1 WHEN đuôi `2` được xử lý trước rồi đến đuôi `0` (Kịch bản A) THEN hệ thống SHALL CONTINUE TO giữ `so_tk_full = 108655415632` (đuôi lớn nhất) — bảo toàn hành vi hiện đang đúng.

3.2 WHEN import lại/đồng bộ lại cùng một tờ khai với các đuôi khác nhau THEN hệ thống SHALL CONTINUE TO gộp về một record theo `key` 11-số-đầu + nhánh, không tạo bản trùng.

3.3 WHEN một record đã `reviewed` được gặp lại THEN hệ thống SHALL CONTINUE TO áp dụng review-lock, giữ nguyên dữ liệu nghiệp vụ đã gán (nhân viên, team, agency, licenses/KPI, cờ reviewed).

3.4 WHEN import/đồng bộ với danh sách MST include/exclude THEN hệ thống SHALL CONTINUE TO lọc theo MST như hành vi hiện tại.

3.5 WHEN gộp các bản cùng `key` THEN hệ thống SHALL CONTINUE TO giữ nguyên toàn bộ dữ liệu nghiệp vụ đã gán trên record hiện có (chỉ số đuôi `so_tk_full`/`so_tk_suffix` là được phép thay đổi theo Expected Behavior 2.2).

## Bug Condition & Property

### Bug Condition

```pascal
FUNCTION isBugCondition(batch)
  INPUT: batch of type List<ImportedDeclarationRow>
  OUTPUT: boolean

  // Bug kích hoạt khi tập input chứa >= 2 bản của cùng một tờ khai
  // (trùng 11 số đầu + cùng nhánh) với số đuôi khác nhau,
  // và bản có đuôi lớn nhất KHÔNG phải bản được xử lý/lưu đầu tiên.
  FOR EACH key IN groupBy(batch, base11(row.so_tk) + "_" + row.nhanh) DO
    versions ← rowsFor(key)
    IF count(versions) >= 2
       AND suffix(argmaxSuffix(versions)) != suffix(firstProcessed(versions))
    THEN RETURN true
  END FOR
  RETURN false
END FUNCTION
```

Các định nghĩa:
- `base11(so_tk)` = 11 chữ số đầu (định danh tờ khai, canonical `so_tk`).
- `suffix(so_tk)` = chữ số thứ 12 (số lần sửa đổi/bổ sung).
- `argmaxSuffix(versions)` = bản có `suffix` lớn nhất trong nhóm cùng `key`.

### Property — Fix Checking (luôn giữ đuôi lớn nhất)

```pascal
// Property: kết quả cuối luôn giữ so_tk_full có số đuôi lớn nhất
FOR ALL batch WHERE isBugCondition(batch) DO
  commitEcusImport'(batch)
  FOR EACH key IN groupBy(batch) DO
    record ← storedRecordFor(key)
    winner ← argmaxSuffix(rowsFor(key))
    ASSERT record.so_tk_full   = winner.so_tk_full
    ASSERT record.so_tk_suffix = suffix(winner.so_tk)
    ASSERT countStored(key) = 1                 // không tạo bản trùng
    ASSERT businessFieldsUnchanged(record)      // dữ liệu nghiệp vụ giữ nguyên
  END FOR
END FOR
```

`businessFieldsUnchanged` bao gồm: `nhan_vien`/`staff_name_snapshot`, `team`/`team_name_snapshot`, `agency`/`dai_ly`/`agency_text`, `licenses`/KPI, `reviewed`/`reviewed_at`.

### Property — Cross-source dedup (chống trùng xuyên nguồn)

```pascal
// Property: Excel và ECUS cùng key cho cùng một tờ khai
FOR ALL declaration d DO
  keyExcel ← base11(normalizeExcel(d.so_tk)) + "_" + d.nhanh
  keyEcus  ← base11(normalizeEcus(d.so_tk))  + "_" + d.nhanh
  ASSERT keyExcel = keyEcus                    // so_tk canonical = 11 số, thống nhất
END FOR
```

### Preservation Checking (giữ nguyên hành vi cho input không dính bug)

```pascal
// Property: Preservation Checking
FOR ALL batch WHERE NOT isBugCondition(batch) DO
  ASSERT commitEcusImport(batch) = commitEcusImport'(batch)
END FOR
```

Cụ thể, với tờ khai **không có phiên bản trùng** (chỉ một bản trong nhóm `key`), hoặc khi bản có đuôi lớn nhất vốn đã được xử lý trước (Kịch bản A), hành vi của `F'` phải trùng khớp `F`.

- **F**: luồng import/merge hiện tại (`so_tk_full`/`so_tk_suffix` trong `skipFields`, bản vào trước thắng).
- **F'**: phiên bản đã sửa — khi gộp cùng `key`, `so_tk_full`/`so_tk_suffix` luôn theo bản có đuôi lớn nhất; đồng thời `so_tk` canonical = 11 số thống nhất giữa Excel và ECUS.

### Counterexample (bằng chứng tái hiện)

- **Kịch bản B** — import đuôi `0` trước, rồi đồng bộ lại đuôi `2` (bản mới hơn): kết quả `so_tk_full` kẹt ở `108655415630` (SAI). Kỳ vọng: `108655415632`.
- **Kịch bản C** — cả đuôi `0` và đuôi `2` trong cùng một batch: hệ thống giữ đuôi `0` vì xử lý trước trong mảng, không theo số phiên bản; summary `{imported: 0, updated: 1, skipped: 1}` với `so_tk_full = ...630` (SAI). Kỳ vọng: `108655415632`.
- **Kịch bản A** (đối chứng, hiện đang đúng nhờ thứ tự) — đuôi `2` trước rồi đuôi `0`: giữ `108655415632` (ĐÚNG). Cần bảo toàn hành vi này (Regression 3.1).
