# perf-read-speedup — tasks

Thứ tự đọc: AGENTS.md → requirements.md → design.md → file này.
Spec này được điều phối bởi lead session (Devin) qua hai agent brief; cột "lot" nói ai làm.

## Rules cho mọi task

- Không commit/push; không sửa task.md/backlog/beads (lead session sở hữu sổ sách).
- Không chạy full suite, không build — chỉ vitest từng file (`--maxWorkers=2`, server thêm `--environment node`).
- Shell ăn `$`/backtick: nội dung file không bao giờ đi qua shell.
- TDD: test golden/behaviour trước, xanh trên code cũ khi kỳ vọng là "không đổi", rồi mới sửa.
- Mâu thuẫn với code thật: dừng, ghi vào report, không ứng biến.

## Bảng task

| # | Task | Lot | Files chính | Done when | Trạng thái |
|---|---|---|---|---|---|
| A1 | Đẩy ANY id vào join operator-view (rows + strip) | server (Cursor) | postgresDeclarationPageStore.ts | test SQL-level xanh; grep thấy điều kiện mới trong 2 câu | ✅ xong |
| A2 | readDeclarationByIdentifier đọc có đích | server (Cursor) | DeclarationsRepository.ts | test fake-reader: 0 lần readDeclarationRows với key hợp lệ | ✅ xong |
| B1 | memo normalizeKey | server (Cursor) | co.js | test co xanh + test memo | ✅ xong |
| B2 | lọc [prevStart,end] trước khi tính | server (Cursor) | reportingLegacyMath.js | golden test xanh nguyên hash; test reporting hiện có xanh | ✅ xong (hash đổi do fix vỏ-zero — đã chứng minh đúng, xem progress.md mục 4) |
| D | write-version + cache read-model + detail dùng chung | server (Cursor) | pgWriteVersion.ts (mới), reportingService.ts, build-v4-app.ts | test 5.3 design xanh; cache chỉ postgres | ✅ xong |
| C1 | một request /view mỗi lần mở trang | client (Antigravity) | useReportViewerReadModel.js (+test) | test hook: 1 lần fetch khi rules resolve chậm | ✅ xong |
| C2 | không fetch declarations/page khi mở thẳng tab Báo cáo | client (Antigravity) | KPICalculator.tsx hoặc tầng hook | test/probe: landing ?tab=reports không phát sinh /declarations/page | ✅ xong |
| V1 | nghiệm thu lead: golden master thật + đo lại + test:safe:all | lead (Devin) | — | hash golden trùng; probe trước/sau; R1-R9 | ✅ xong — A/B thay golden (trôi dữ liệu); test:safe:all 719/719 PASS, lint 0 lỗi, typecheck 2 phía exit 0 (18/12) |

## Task phát sinh trong nghiệm thu (lead tự làm, TDD)

| # | Task | Trạng thái |
|---|---|---|
| V2 | Fix registry pollution — chỉ gieo nhóm tĩnh vào adjustment totals | ✅ xong (tests/adjustmentRegistryPollution.test.js) |
| V3 | Fix dynamic group ordering — order hằng số + tiebreak theo key | ✅ xong (tests/adjustmentDynamicOrdering.test.js) |
| V4 | Nối cache D cho PostgreSQL trong build-v4-app | ✅ xong |

## Order

A1/A2/B1/B2/D trong một lot server tuần tự (cùng agent). C1/C2 lot client song song.
V1 sau khi cả hai lot xong. B2 phải xong trước D trong cùng lot (cache bao ngoài đường tính mới).
