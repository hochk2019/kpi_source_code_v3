import { describe, expect, it } from "vitest";
import { comparisonWindow } from "../packages/domain/src/reportPeriods.js";

// spec company-view-redo T1/L2: kỳ so sánh — cùng số ngày đã qua khi kỳ đang xem chưa hết.
describe("comparisonWindow", () => {
  const cases = [
    ["tháng đã hết: cả tháng trước", "2026-11-01", "2026-11-30", "2026-12-21", { from: "2026-10-01", to: "2026-10-31", sameDays: false }],
    ["tháng đang chạy: cùng 21 ngày tháng trước", "2026-12-01", "2026-12-31", "2026-12-21", { from: "2026-11-01", to: "2026-11-21", sameDays: true }],
    ["ngày đầu kỳ: 1 ngày", "2026-12-01", "2026-12-31", "2026-12-01", { from: "2026-11-01", to: "2026-11-01", sameDays: true }],
    ["hôm nay là ngày cuối kỳ: cả kỳ trước", "2026-12-01", "2026-12-31", "2026-12-31", { from: "2026-11-01", to: "2026-11-30", sameDays: false }],
    ["kỳ ở tương lai: cả kỳ trước", "2027-01-01", "2027-01-31", "2026-12-21", { from: "2026-12-01", to: "2026-12-31", sameDays: false }],
    ["khoảng ngày tự chọn đang chạy: 6 ngày", "2026-12-10", "2026-12-19", "2026-12-15", { from: "2026-11-30", to: "2026-12-05", sameDays: true }],
    ["tháng 3 so tháng 2 ngắn hơn: không vượt quá cuối tháng 2", "2027-03-01", "2027-03-31", "2027-03-30", { from: "2027-02-01", to: "2027-02-28", sameDays: false }],
    ["quý đang chạy: 82 ngày (01/10–21/12) so với 82 ngày (01/07–20/09)", "2026-10-01", "2026-12-31", "2026-12-21", { from: "2026-07-01", to: "2026-09-20", sameDays: true }],
  ];
  for (const [name, from, to, today, expected] of cases) {
    it(name, () => {
      expect(comparisonWindow(from, to, today)).toEqual(expected);
    });
  }

  it("không có hôm nay: như previousWindow; dữ liệu sai: null", () => {
    expect(comparisonWindow("2026-12-01", "2026-12-31")).toEqual({ from: "2026-11-01", to: "2026-11-30", sameDays: false });
    expect(comparisonWindow("2026-12-31", "2026-12-01", "2026-12-21")).toBeNull();
    expect(comparisonWindow("", "2026-12-01", "2026-12-21")).toBeNull();
  });
});
