# Implementation Plan

> Trọng tâm DUY NHẤT: khi gộp các bản cùng tờ khai (cùng 11 số đầu + nhánh), luôn giữ `so_tk_full`/`so_tk_suffix` theo bản có **số đuôi (thứ 12) lớn nhất** (monotonic max), dedup xuyên nguồn Excel/ECUS bằng canonical `so_tk` = 11 số, giữ nguyên dữ liệu nghiệp vụ. Record đã `reviewed`: theo **P2** (khóa nghiệp vụ, vẫn cập nhật suffix theo đuôi lớn nhất).
>
> File sửa chính: `server-v4/src/modules/declarations/declarationsImportService.ts`. Test dưới `tests/server-v4/`. **KHÔNG** đụng `co_count` (cng-jan) và cột nhánh (cng-6um) — đã tách bead riêng. **KHÔNG** sửa 2 hàm `normalizeDeclarationNumber`.

- [x] 0. Pre-edit discipline gate (BẮT BUỘC trước khi sửa code — theo AGENTS.md trigger-based)
  - Chạy `gitnexus_impact({target: "mergeDeclarationRows", direction: "upstream"})` → xuất bảng blast radius (d=1/d=2/d=3 + files); nếu HIGH/CRITICAL thì STOP, báo user trước khi tiếp tục.
  - Chạy `gitnexus_impact({target: "mapImportedDeclaration", direction: "upstream"})` → xuất bảng blast radius tương tự.
  - Chạy `gitnexus_context({name: "buildImportPlan"})` để liệt kê 100% caller/callee trong luồng import và test files liên quan.
  - Chạy baseline build: `pnpm run build:server-v4` — xác nhận xanh trên code chưa sửa.
  - Ghi lại các file test hiện gọi/mock `mergeDeclarationRows`/`buildImportPlan`/`mapImportedDeclaration` để cập nhật cùng scope nếu đổi signature.
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 1. Viết exploratory reproduction test (TRƯỚC khi sửa) — Kịch bản A/B/C
  - **Property 1: Bug Condition** - Luôn giữ số đuôi lớn nhất khi gộp
  - **CRITICAL**: Test Kịch bản B và C PHẢI FAIL trên code CHƯA sửa — failure xác nhận bug tồn tại. **KHÔNG** cố fix test/code khi nó fail.
  - **NOTE**: Test này encode expected behavior — sẽ dùng lại để validate fix ở task 3.2.
  - **GOAL**: Surface counterexample chứng minh bug.
  - **Scoped PBT Approach**: bug mang tính deterministic → scope property vào các case cụ thể: base11 `10865541563`, đuôi `0` (`108655415630`) và đuôi `2` (`108655415632`), cùng nhánh.
  - Tạo file test mới: `tests/server-v4/declarationsImportSuffixMerge.test.ts`
  - Dữ liệu: chạy `commitEcusImport`/`buildImportPlan` trên **bản sao** `data/storage.sqlite` (copy sang temp/`:memory:`, KHÔNG đụng file gốc).
  - **Kịch bản B (sẽ FAIL)**: import đuôi `0` trước → import lại đuôi `2` → assert `so_tk_full === "108655415632"` (thực tế kẹt `...630`).
  - **Kịch bản C (sẽ FAIL)**: đuôi `0` và `2` trong cùng 1 batch → assert `so_tk_full === "108655415632"` (thực tế giữ `...630`; summary `{imported:0, updated:1, skipped:1}`).
  - **Kịch bản A (đối chứng, PASS)**: đuôi `2` trước rồi đuôi `0` → assert `so_tk_full === "108655415632"` (đã đúng nhờ thứ tự).
  - Verify: `pnpm exec vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node`
  - **EXPECTED OUTCOME**: Kịch bản B & C FAIL (xác nhận bug), Kịch bản A PASS. Document counterexample vào response + `task.md`.
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 2. Viết preservation property tests (TRƯỚC khi sửa) — observation-first
  - **Property 2: Preservation** - Input không dính bug giữ nguyên hành vi
  - **IMPORTANT**: Theo observation-first — chạy code CHƯA sửa cho input không-bug, ghi lại output thực tế rồi assert đúng output đó.
  - Thêm vào cùng file: `tests/server-v4/declarationsImportSuffixMerge.test.ts` (khối `describe("preservation", ...)`)
  - **Single-version**: mỗi `key` một bản → PBT sinh nhiều tờ khai, assert record + summary trùng F.
  - **Kịch bản A** (đuôi lớn đến trước): assert `F' === F` (giữ `...632`).
  - **Business fields lock**: record đã gán `nhan_vien`/`team`/`agency`/`licenses`/`reviewed` → gặp lại KHÔNG đổi các trường này.
  - **MST include/exclude**: lọc theo MST giữ nguyên.
  - **PBT (Property 3 preview)**: sinh số tờ khai + nhánh ngẫu nhiên → `base11(normalize(so_tk)) + "_" + nhanh` bằng nhau giữa path Excel và path ECUS.
  - Verify: `pnpm exec vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node`
  - **EXPECTED OUTCOME**: Tất cả preservation tests PASS trên code CHƯA sửa (xác nhận baseline cần bảo toàn).
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 2.4_

- [x] 3. Fix: giữ đuôi lớn nhất khi gộp (monotonic max) + canonical 11 số

  - [x] 3.1 Thêm helper suffix + nhánh monotonic-max trong `mergeDeclarationRows`
    - File: `server-v4/src/modules/declarations/declarationsImportService.ts`
    - Thêm helper `suffixDigit(x)`: `digits = String(x).replace(/\D/g,'')`; trả `digits.length > 11 ? Number(digits.slice(11)) : 0`.
    - Thêm helper `digitsSuffix(x)`: `digits(x).slice(11)` (chuỗi hiển thị suffix).
    - Giữ `so_tk`, `declaration_no` trong `skipFields`; **bỏ** `so_tk_full`/`so_tk_suffix`/`declaration_no_raw` khỏi `skipFields`.
    - Thêm tập nội bộ `deferSuffixFields = { so_tk_full, so_tk_suffix, declaration_no_raw }` để vòng `for` gộp field bỏ qua các trường này.
    - **Sau** vòng `for`, áp logic: nếu `suffixDigit(incoming.so_tk_full ?? incoming.so_tk) > suffixDigit(merged.so_tk_full ?? merged.so_tk)` thì `assign` `so_tk_full`, `so_tk_suffix = digitsSuffix(incoming.so_tk_full)`, `declaration_no_raw = incoming.declaration_no_raw ?? incoming.so_tk_full`; ngược lại không đổi.
    - _Bug_Condition: isBugCondition(batch) — ≥2 bản cùng key, đuôi lớn nhất không tới trước_
    - _Expected_Behavior: so_tk_full/so_tk_suffix = argmaxSuffix(versions); so_tk (11 số) & business fields giữ nguyên_
    - _Preservation: đuôi nhỏ đến sau KHÔNG ghi đè (Kịch bản A); so_tk canonical ổn định_
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.5_

  - [x] 3.2 Điều chỉnh nhánh `reviewed` theo P2
    - File: `server-v4/src/modules/declarations/declarationsImportService.ts`
    - Thay vì return sớm khi `existing.reviewed`: chỉ áp logic monotonic-max suffix (task 3.1), giữ nguyên toàn bộ dữ liệu nghiệp vụ + cờ `reviewed`.
    - Nếu suffix tăng → `changed=true`, `locked=true` (đi vào `updated`, `commitEntries` chỉ đổi `so_tk_full`/`so_tk_suffix`); nếu không → `changed=false`, đếm `reviewLocked` như cũ.
    - _Bug_Condition: record reviewed gặp lại bản đuôi lớn hơn_
    - _Expected_Behavior: cập nhật so_tk_full/so_tk_suffix; business fields + reviewed bất biến_
    - _Preservation: review-lock dữ liệu nghiệp vụ giữ nguyên_
    - _Requirements: 2.5, 3.3_

  - [x] 3.3 Sửa `mapImportedDeclaration` — suffix từ digits, canonical 11 số
    - File: `server-v4/src/modules/declarations/declarationsImportService.ts`
    - `so_tk`: giữ nguyên `normalizeDeclarationNumber` (server-v4, cắt 11) = canonical. **KHÔNG** sửa hàm normalize.
    - `so_tk_suffix = digits(soTkRaw).slice(11)` (thay cho slice raw theo `so_tk.length`).
    - `so_tk_full`: giữ `soTkRaw || soTk`.
    - _Bug_Condition: raw string chứa ký tự lạ → suffix lệch; nguồn khác nhau → lệch key_
    - _Expected_Behavior: so_tk canonical 11 số; suffix suy từ digits; key Excel = key ECUS_
    - _Preservation: input số thuần không đổi hành vi_
    - _Requirements: 2.4, 1.4_

- [ ] 4. Verify — chạy lại test sau fix (KHÔNG viết test mới ở 4.1/4.2)

  - [x] 4.1 Verify reproduction test giờ PASS
    - **Property 1: Expected Behavior** - Luôn giữ số đuôi lớn nhất khi gộp
    - **IMPORTANT**: Re-run CHÍNH test task 1 — KHÔNG viết test mới.
    - Verify: `pnpm exec vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node`
    - **EXPECTED OUTCOME**: Kịch bản B & C giờ PASS (`so_tk_full === "108655415632"`), Kịch bản A vẫn PASS.
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 4.2 Verify preservation tests vẫn PASS (no regression)
    - **Property 2: Preservation** - Input không dính bug giữ nguyên hành vi
    - **IMPORTANT**: Re-run CHÍNH tests task 2 — KHÔNG viết test mới.
    - Verify: `pnpm exec vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node`
    - **EXPECTED OUTCOME**: Tất cả preservation tests vẫn PASS (single-version, Kịch bản A, business-lock, MST, cross-source key).
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 4.3 Unit test — suffixDigit/digitsSuffix + monotonic compare + reviewed(P2)
    - **Property 1 + Property 2** - Unit-level
    - Thêm unit test (cùng file hoặc `tests/server-v4/declarationSuffixHelpers.test.ts`):
    - `suffixDigit`/`digitsSuffix`: chuỗi có/không ký tự lạ, độ dài < 11 / = 11 / > 11 (kể cả suffix nhiều chữ số → `10 > 2`).
    - So sánh monotonic: đuôi mới `>` / `=` / `<` → cập nhật / không cập nhật.
    - `mergeDeclarationRows` nhánh reviewed (P2): chỉ đổi `so_tk_full`/`so_tk_suffix`, business fields bất biến.
    - Verify: `pnpm exec vitest run tests/server-v4/declarationSuffixHelpers.test.ts --environment node`
    - _Requirements: 2.2, 2.3, 2.5_

  - [x] 4.4 Preservation PBT + cross-source key equality (Property 3)
    - **Property 2 + Property 3** - Property-based
    - PBT: sinh nhóm phiên bản cùng `key` thứ tự ngẫu nhiên → kết quả luôn `= argmaxSuffix` (Property 1).
    - PBT: sinh input không-bug ngẫu nhiên → `F' = F` (Property 2); bất biến business fields sau mọi lần gộp.
    - PBT: sinh số tờ khai + nhánh ngẫu nhiên → key Excel `=` key ECUS (Property 3).
    - Verify: `pnpm exec vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node`
    - _Requirements: 2.4, 3.1, 3.5_

  - [x] 4.5 Integration trên bản sao `data/storage.sqlite`
    - Copy `data/storage.sqlite` sang temp (KHÔNG đụng gốc); chạy Kịch bản A/B/C qua `commitEcusImport`.
    - Assert `so_tk_full`, đếm record theo `key` (= 1), summary `{imported, updated, skipped, reviewLocked}`.
    - Record đã reviewed gặp đuôi lớn hơn (P2): `so_tk_full`/`so_tk_suffix` cập nhật, business fields + `reviewed` giữ nguyên.
    - Cross-source: import cùng tờ khai qua Excel rồi ECUS (và ngược lại) → gộp về một record, không tạo bản trùng.
    - Verify: `pnpm exec vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts --environment node`
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 3.2, 3.3_

- [x] 5. Post-fix build + change scope check (BẮT BUỘC — theo AGENTS.md)
  - Chạy `pnpm run build:server-v4` — xác nhận xanh sau fix.
  - Chạy `gitnexus_detect_changes({scope: "all"})` — xác nhận chỉ `declarationsImportService.ts` + file test mới thay đổi, không lan ra ngoài scope.
  - Xác nhận d=1 (WILL BREAK) callers của `mergeDeclarationRows`/`mapImportedDeclaration` đã được xử lý (signature không đổi → không có breakage; ghi rõ trong response).
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 6. Checkpoint — toàn bộ test PASS
  - Chạy full suite liên quan declarations: `pnpm exec vitest run tests/server-v4/declarationsImportSuffixMerge.test.ts tests/server-v4/declarationsStore.test.js tests/server-v4/sqliteDeclarationsStore.test.js --environment node`
  - Đảm bảo tất cả PASS; nếu có test fail: `git stash` + chạy trên baseline để phân biệt pre-existing vs regression, log kết quả. Nếu pre-existing → tạo bead riêng, KHÔNG fix trong slice này.
  - Nếu có câu hỏi phát sinh, hỏi user.

- [x] 7. Cập nhật tracking khi hoàn thành (theo AGENTS.md — Backlog Hygiene)
  - Cập nhật `task.md`: `Active Slice` + `Handoff` + 5-line summary (`Done`/`Verify`/`Risk`/`Decision`/`Next`).
  - Cập nhật bead tương ứng (prefix `cng`): `pnpm bd:safe -- update <id> --status in_progress` khi bắt đầu, `pnpm bd:safe -- close <id>` khi xong.
  - Cập nhật `docs/open-backlog.md`: đánh dấu mục fix này done; xác nhận bead `co_count` (cng-jan) và cột nhánh (cng-6um) vẫn open, ngoài scope.
  - Reconcile `bd ready --json` ↔ `task.md` ↔ `docs/open-backlog.md`.
  - **Chỉ commit/push khi user yêu cầu.**
