# Tasks: tab Điểm cộng trừ ý tưởng B (bead cng-xke4)

| # | Việc | Trạng thái |
|---|---|---|
| A1 | Model `adjustmentsOverview.js` + bảng test design mục 3 (TDD, `tests/adjustmentsOverview.test.js`) | xong |
| A2 | Giao diện B trong `ReportAdjustmentsView.jsx` (dải 4 số, nhận định, danh sách + chi tiết) + `tests/reportAdjustmentsView.test.jsx` | xong |
| A3 | ReportViewer bỏ state/URL `q/status/team/sort/errBy` của tab; xoá 6 khối cũ, `adjustmentsViewModel.js`, `buildGroupBalance/buildStaffGroupMatrix/buildRankShifts` và test của chúng | xong |
| A4 | Kiểm: lint, typecheck, ảnh thật sáng/tối 1440/390, test:safe:all | xong |

Verify: `pnpm exec vitest run tests/adjustmentsOverview.test.js tests/reportAdjustmentsView.test.jsx tests/reportViewer.views.test.jsx --maxWorkers=2`, rồi `pnpm test:safe:all`.
