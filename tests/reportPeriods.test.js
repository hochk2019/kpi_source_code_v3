import { describe, expect, it } from "vitest";
import {
  monthRange,
  previousWindow,
  sameMonthLastYear,
  trendMonths,
} from "../packages/domain/src/reportPeriods.js";

describe("previousWindow", () => {
  const cases = [
    ["2026-11-01", "2026-11-30", { from: "2026-10-01", to: "2026-10-31" }],
    ["2026-10-01", "2026-12-31", { from: "2026-07-01", to: "2026-09-30" }],
    ["2026-03-01", "2026-03-31", { from: "2026-02-01", to: "2026-02-28" }],
    ["2024-03-01", "2024-03-31", { from: "2024-02-01", to: "2024-02-29" }],
    ["2026-01-01", "2026-01-31", { from: "2025-12-01", to: "2025-12-31" }],
    ["2026-11-10", "2026-11-19", { from: "2026-10-31", to: "2026-11-09" }],
    ["2026-11-01", "2026-11-15", { from: "2026-10-17", to: "2026-10-31" }],
    ["2026-03-01", "2026-03-01", { from: "2026-02-28", to: "2026-02-28" }],
    ["2026-11-30", "2026-11-01", null],
    ["", "2026-11-30", null],
    ["2026-02-30", "2026-03-01", null],
  ];
  cases.forEach(([from, to, expected], index) => {
    it(`dòng ${index + 1}: ${from || "(trống)"} .. ${to}`, () => {
      expect(previousWindow(from, to)).toEqual(expected);
    });
  });
});

describe("trendMonths", () => {
  it("dòng 12: sáu tháng kết thúc ở tháng của `to`", () => {
    expect(trendMonths("2026-11-30")).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
  });
  it("dòng 13: vắt qua năm", () => {
    expect(trendMonths("2026-02-10")).toEqual(["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02"]);
  });
  it("dòng 14: count = 3", () => {
    expect(trendMonths("2026-01-15", 3)).toEqual(["2025-11", "2025-12", "2026-01"]);
  });
  it("dòng 15: to trống", () => {
    expect(trendMonths("")).toEqual([]);
  });
});

describe("monthRange / sameMonthLastYear", () => {
  it("dòng 16: tháng 2 năm nhuận", () => {
    expect(monthRange("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
  });
  it("dòng 17: tháng sai", () => {
    expect(monthRange("2026-13")).toEqual({ from: "", to: "" });
  });
  it("dòng 18: cùng tháng năm trước", () => {
    expect(sameMonthLastYear("2026-11")).toBe("2025-11");
  });
});
