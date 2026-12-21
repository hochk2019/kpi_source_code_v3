import { describe, expect, it } from "vitest";
import { comparisonLabel, comparisonRangeText } from "../src/components/reporting/shared/comparisonLabel.js";

// spec company-view-redo T1: nhãn kỳ so sánh lấy từ summary.comparison do máy chủ trả.
describe("comparisonLabel", () => {
  it("cùng số ngày: 'So với cùng kỳ (01/11–21/11)'", () => {
    expect(comparisonLabel({ from: "2026-11-01", to: "2026-11-21", sameDays: true }, "2026-12-31")).toBe("So với cùng kỳ (01/11–21/11)");
  });
  it("kỳ đã hết: 'So với kỳ trước (01/10–31/10)'", () => {
    expect(comparisonLabel({ from: "2026-10-01", to: "2026-10-31", sameDays: false }, "2026-11-30")).toBe("So với kỳ trước (01/10–31/10)");
  });
  it("khác năm với kỳ đang xem thì ghi năm", () => {
    expect(comparisonRangeText({ from: "2025-12-01", to: "2025-12-31" }, "2026-01-31")).toBe("01/12/2025–31/12/2025");
  });
  it("không có kỳ so sánh", () => {
    expect(comparisonLabel(null, "2026-11-30")).toBe("So với kỳ trước");
    expect(comparisonRangeText(null, "2026-11-30")).toBe("");
  });
});
