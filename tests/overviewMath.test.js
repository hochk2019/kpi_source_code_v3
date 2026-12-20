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

import {
  buildTrendChartRows,
  buildTrendTeamSeries,
  buildTrendTooltipLines,
} from "@/components/reporting/overview/overviewMath.js";

describe("buildTrendChartRows (design 6.2)", () => {
  const series = [
    { period: "10/2026", decls: 347, kpi: 731, declsPrev: null, kpiPrev: null, teams: [] },
    { period: "11/2026", decls: 369, kpi: 787, declsPrev: 331, kpiPrev: 702, teams: [] },
  ];

  it("không còn tham số metric: mỗi tháng đủ decls, kpi, năm trước và kpi tháng liền trước", () => {
    const rows = buildTrendChartRows(series);
    expect(rows[0]).toEqual({ period: "10/2026", decls: 347, kpi: 731, declsPrev: null, kpiPrev: null, prevMonthKpi: null });
    expect(rows[1]).toEqual({ period: "11/2026", decls: 369, kpi: 787, declsPrev: 331, kpiPrev: 702, prevMonthKpi: 731 });
  });

  it("đầu vào không phải mảng thì trả mảng rỗng", () => {
    expect(buildTrendChartRows(null)).toEqual([]);
  });
});

describe("buildTrendTooltipLines (design 6.2 dòng 1 đến 3)", () => {
  it("dòng 1: đủ ba dòng, có năm trước và so với tháng trước", () => {
    const tip = buildTrendTooltipLines({
      period: "11/2026", decls: 369, kpi: 787, declsPrev: 331, kpiPrev: 702, prevMonthKpi: 731,
    });
    expect(tip.title).toBe("Tháng 11/2026");
    expect(tip.lines.map((line) => line.text)).toEqual([
      "Tờ khai: 369 (năm trước 331)",
      "Điểm KPI: 787,0 (năm trước 702,0)",
      "So với tháng trước: +7,7% điểm KPI",
    ]);
  });

  it("dòng 2: không có năm trước và không có tháng liền trước thì chỉ hai dòng", () => {
    const tip = buildTrendTooltipLines({
      period: "11/2026", decls: 369, kpi: 787, declsPrev: null, kpiPrev: null, prevMonthKpi: null,
    });
    expect(tip.lines.map((line) => line.text)).toEqual(["Tờ khai: 369", "Điểm KPI: 787,0"]);
  });

  it("dòng 3: tháng liền trước bằng 0 thì không có dòng thay đổi", () => {
    const tip = buildTrendTooltipLines({
      period: "11/2026", decls: 0, kpi: 0, declsPrev: null, kpiPrev: null, prevMonthKpi: 0,
    });
    expect(tip.lines.map((line) => line.text)).toEqual(["Tờ khai: 0", "Điểm KPI: 0,0"]);
  });
});

describe("buildTrendTeamSeries (design 6.2, chế độ Theo tổ)", () => {
  const series = [
    { period: "09/2026", teams: [{ key: "a", name: "Tổ A", kpi: 10, decls: 4 }, { key: "b", name: "Tổ B", kpi: 30, decls: 9 }] },
    { period: "10/2026", teams: [{ key: "a", name: "Tổ A", kpi: 20, decls: 6 }, { key: "b", name: "Tổ B", kpi: 10, decls: 3 }, { key: "c", name: "Tổ C", kpi: 5, decls: 2 }] },
    { period: "11/2026", teams: [{ key: "a", name: "Tổ A", kpi: 50, decls: 12 }, { key: "b", name: "Tổ B", kpi: 40, decls: 10 }] },
  ];

  it("tổ xếp theo điểm của tháng cuối giảm dần, tổ không có ở tháng cuối xếp sau, màu theo thứ tự", () => {
    const { teams } = buildTrendTeamSeries(series);
    expect(teams.map((team) => [team.key, team.colorIndex])).toEqual([["a", 0], ["b", 1], ["c", 2]]);
  });

  it("mỗi tháng một dòng, tháng vắng tổ thì null (không vẽ đường qua tháng đó)", () => {
    const { rows } = buildTrendTeamSeries(series);
    expect(rows[0]).toEqual({
      period: "09/2026",
      a: { kpi: 10, decls: 4 },
      b: { kpi: 30, decls: 9 },
      c: null,
    });
    expect(rows[2]).toEqual({
      period: "11/2026",
      a: { kpi: 50, decls: 12 },
      b: { kpi: 40, decls: 10 },
      c: null,
    });
  });

  it("chuỗi rỗng thì không có tổ", () => {
    expect(buildTrendTeamSeries([])).toEqual({ teams: [], rows: [] });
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
