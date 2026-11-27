import { describe, expect, it } from "vitest";

import { formatChange, percentChange } from "@/components/reporting/overview/overviewMath.js";

describe("percentChange", () => {
  it("tính phần trăm thay đổi làm tròn một chữ số thập phân", () => {
    expect(percentChange(370, 355)).toBe(4.2);
    expect(percentChange(100, 125)).toBe(-20);
    expect(percentChange(0, 40)).toBe(-100);
  });

  it("trả null khi kỳ trước thiếu hoặc bằng 0", () => {
    expect(percentChange(50, 0)).toBeNull();
    expect(percentChange(50, undefined)).toBeNull();
    expect(percentChange(50, null)).toBeNull();
  });
});

describe("formatChange", () => {
  it("luôn có dấu và dùng dấu phẩy thập phân kiểu Việt Nam", () => {
    expect(formatChange(4.2)).toBe("+4,2%");
    expect(formatChange(-2)).toBe("−2,0%");
  });

  it("rỗng khi không có baseline hoặc không đổi", () => {
    expect(formatChange(null)).toBe("");
    expect(formatChange(undefined)).toBe("");
    expect(formatChange(0)).toBe("");
  });
});

import { buildTrendChartRows, buildTrendTooltipLines } from "@/components/reporting/overview/overviewMath.js";

describe("buildTrendChartRows", () => {
  const series = [
    { period: "09/2026", kpi: 100, decls: 30, kpiPrev: 90, declsPrev: 28 },
    { period: "10/2026", kpi: 110, decls: 35, kpiPrev: 95, declsPrev: 30 },
    { period: "11/2026", kpi: 121, decls: 40, kpiPrev: null, declsPrev: null },
  ];

  it("chọn giá trị theo metric và gắn giá trị tháng trước", () => {
    const rows = buildTrendChartRows(series, "kpi");
    expect(rows[0]).toEqual({ period: "09/2026", value: 100, prevYear: 90, prevMonth: null });
    expect(rows[1]).toEqual({ period: "10/2026", value: 110, prevYear: 95, prevMonth: 100 });
    expect(rows[2].prevMonth).toBe(110);
  });

  it("metric decls dùng decls và declsPrev", () => {
    const rows = buildTrendChartRows(series, "decls");
    expect(rows[1]).toEqual({ period: "10/2026", value: 35, prevYear: 30, prevMonth: 30 });
  });
});

describe("buildTrendTooltipLines", () => {
  it("đủ 3 dòng: giá trị, cùng kỳ năm trước, so với tháng trước", () => {
    const tip = buildTrendTooltipLines(
      { period: "11/2026", value: 1284.5, prevYear: 1170, prevMonth: 1209 },
      "kpi",
    );
    expect(tip.title).toBe("Tháng 11/2026");
    expect(tip.lines.map((line) => line.text)).toEqual([
      "1.284,5 điểm KPI",
      "Cùng kỳ năm trước: 1.170,0",
      "So với tháng trước: +6,2%",
    ]);
  });

  it("tháng đầu series không có dòng so với tháng trước", () => {
    const tip = buildTrendTooltipLines({ period: "06/2026", value: 301, prevYear: 290, prevMonth: null }, "decls");
    expect(tip.lines).toHaveLength(2);
    expect(tip.lines[0].text).toBe("301 tờ khai");
  });

  it("không có data năm trước thì bỏ dòng cùng kỳ", () => {
    const tip = buildTrendTooltipLines({ period: "11/2026", value: 40, prevYear: null, prevMonth: 35 }, "decls");
    expect(tip.lines.map((line) => line.text)).toEqual(["40 tờ khai", "So với tháng trước: +14,3%"]);
  });
});
