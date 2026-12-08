import { describe, expect, it } from "vitest";

import { formatChange, percentChange, rankStaff } from "@/components/reporting/overview/overviewMath.js";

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

describe("rankStaff", () => {
  // Bảng test của spec task 2.4: A(kpi 10, decls 5), B(kpi 30, decls 2), C(kpi 30, decls 9)
  const rows = [
    { name: "A", stats: { kpi: 10, decls: 5 } },
    { name: "B", stats: { kpi: 30, decls: 2 } },
    { name: "C", stats: { kpi: 30, decls: 9 } },
  ];
  const names = (list) => list.map((row) => row.name);

  it("metric kpi count 2 → B, C (hoà điểm xếp theo tên a-z)", () => {
    expect(names(rankStaff(rows, { metric: "kpi", count: 2 }))).toEqual(["B", "C"]);
  });

  it("metric decls count 2 → C, A", () => {
    expect(names(rankStaff(rows, { metric: "decls", count: 2 }))).toEqual(["C", "A"]);
  });

  it("metric kpi count 'all' → B, C, A", () => {
    expect(names(rankStaff(rows, { metric: "kpi", count: "all" }))).toEqual(["B", "C", "A"]);
  });

  it("metric decls count 5 → C, A, B (count lớn hơn số dòng thì trả hết)", () => {
    expect(names(rankStaff(rows, { metric: "decls", count: 5 }))).toEqual(["C", "A", "B"]);
  });

  it("không mutate mảng đầu vào, input rỗng → mảng rỗng", () => {
    const frozen = Object.freeze(rows.map((row) => Object.freeze(row)));
    expect(names(rankStaff(frozen, { metric: "kpi", count: 2 }))).toEqual(["B", "C"]);
    expect(rankStaff([], { metric: "kpi", count: 5 })).toEqual([]);
    expect(rows.map((row) => row.name)).toEqual(["A", "B", "C"]);
  });
});

describe("rankStaff với countOnly (spec team-roster-manager-dates 4.2)", () => {
  const rowsWithManager = [
    { name: "A", stats: { kpi: 10, decls: 5 } },
    { name: "Sơn", countOnly: true, stats: { kpi: 99, decls: 50 } },
    { name: "B", stats: { kpi: 30, decls: 2 } },
  ];
  const names = (list) => list.map((row) => row.name);

  it("metric kpi: nhân viên countOnly không được xếp hạng", () => {
    expect(names(rankStaff(rowsWithManager, { metric: "kpi", count: "all" }))).toEqual(["B", "A"]);
  });

  it("metric decls: nhân viên countOnly không được xếp hạng", () => {
    expect(names(rankStaff(rowsWithManager, { metric: "decls", count: "all" }))).toEqual(["A", "B"]);
  });

  it("không mutate input và giữ nguyên hành vi khi không có countOnly", () => {
    const plain = [
      { name: "A", stats: { kpi: 10, decls: 5 } },
      { name: "B", stats: { kpi: 30, decls: 2 } },
    ];
    expect(names(rankStaff(plain, { metric: "kpi", count: "all" }))).toEqual(["B", "A"]);
  });
});
