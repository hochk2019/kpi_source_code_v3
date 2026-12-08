import { describe, expect, it } from "vitest";

import { buildDonutSegments, buildTeamShares } from "../src/components/reporting/overview/teamShareModel.js";

const team = (name, kpi, decls, countOnly = false) => ({ key: name.toLowerCase(), name, countOnly, stats: { kpi, decls } });

describe("buildTeamShares — design 6.2", () => {
  it("dòng 1: tổng, tỷ trọng một chữ số thập phân, thứ tự và chỉ số màu", () => {
    const result = buildTeamShares([
      team("T2", 178.6, 80),
      team("QL", 0, 12, true),
      team("T3", 296.4, 139),
      team("T4", 98, 40),
      team("T1", 214, 98),
    ]);
    expect(result.kpiTotal).toBeCloseTo(787, 5);
    expect(result.declTotal).toBe(369);
    expect(result.rows.map((row) => row.name)).toEqual(["T3", "T1", "T2", "T4", "QL"]);
    expect(result.rows.map((row) => row.kpiShare)).toEqual([37.7, 27.2, 22.7, 12.5, null]);
    expect(result.rows.map((row) => row.declShare)).toEqual([37.7, 26.6, 21.7, 10.8, 3.3]);
    expect(result.rows.map((row) => row.colorIndex)).toEqual([0, 1, 2, 3, null]);
    expect(result.rows[4]).toMatchObject({ countOnly: true, kpi: null, decls: 12 });
  });

  it("dòng 2: tổ chỉ đếm số tờ mà không có tờ khai nào thì không có dòng", () => {
    const result = buildTeamShares([team("A", 10, 5), team("QL", 0, 0, true)]);
    expect(result.rows.map((row) => row.name)).toEqual(["A"]);
  });

  it("dòng 3: không có tổ thì tổng 0 và không có dòng", () => {
    expect(buildTeamShares([])).toEqual({ kpiTotal: 0, declTotal: 0, rows: [] });
    expect(buildTeamShares(null)).toEqual({ kpiTotal: 0, declTotal: 0, rows: [] });
  });

  it("dòng 4: hai tổ 0 điểm 0 tờ thì tỷ trọng đều 0 và xếp theo tên", () => {
    const result = buildTeamShares([team("B", 0, 0), team("A", 0, 0)]);
    expect(result.rows.map((row) => [row.name, row.kpiShare, row.declShare, row.colorIndex])).toEqual([
      ["A", 0, 0, 0],
      ["B", 0, 0, 1],
    ]);
  });

  it("hòa điểm thì xếp theo tên (vi)", () => {
    const result = buildTeamShares([team("Tổ Hai", 10, 1), team("Tổ Ba", 10, 1)]);
    expect(result.rows.map((row) => row.name)).toEqual(["Tổ Ba", "Tổ Hai"]);
  });
});

describe("buildDonutSegments", () => {
  it("chia vòng tròn theo giá trị: độ dài và điểm bắt đầu là phân số của một vòng", () => {
    expect(buildDonutSegments([1, 1, 2])).toEqual([
      { start: 0, length: 0.25 },
      { start: 0.25, length: 0.25 },
      { start: 0.5, length: 0.5 },
    ]);
  });

  it("tổng bằng 0 hoặc rỗng thì không vẽ đoạn nào", () => {
    expect(buildDonutSegments([0, 0])).toEqual([]);
    expect(buildDonutSegments([])).toEqual([]);
  });

  it("đoạn 0 vẫn giữ chỗ nhưng dài 0", () => {
    expect(buildDonutSegments([0, 4])).toEqual([
      { start: 0, length: 0 },
      { start: 0, length: 1 },
    ]);
  });
});

import { buildTeamPrevRows, buildTeamPrevTooltip } from "../src/components/reporting/overview/teamShareModel.js";

describe("buildTeamPrevRows / buildTeamPrevTooltip — chế độ So kỳ trước (design 6.2)", () => {
  const teams = [team("T1", 214, 98), team("QL", 0, 12, true), team("T2", 178.6, 80), team("T3", 296.4, 139)];
  const previousTeams = [
    { key: "t3", name: "T3", kpi: 251.2, decls: 120 },
    { key: "t1", name: "T1", kpi: 0, decls: 0 },
  ];

  it("chỉ tổ tính điểm, điểm giảm dần; tổ vắng ở kỳ trước có 0", () => {
    const rows = buildTeamPrevRows(teams, previousTeams);
    expect(rows.map((row) => [row.name, row.kpi, row.prev])).toEqual([
      ["T3", 296.4, 251.2],
      ["T1", 214, 0],
      ["T2", 178.6, 0],
    ]);
  });

  it("kỳ trước không phải mảng thì mọi tổ có prev 0", () => {
    expect(buildTeamPrevRows(teams, null).every((row) => row.prev === 0)).toBe(true);
  });

  it("tooltip đủ ba dòng khi kỳ trước lớn hơn 0", () => {
    const tip = buildTeamPrevTooltip({ name: "T3", kpi: 296.4, prev: 251.2 });
    expect(tip.title).toBe("T3");
    expect(tip.lines.map((line) => line.text)).toEqual(["Kỳ này: 296,4", "Kỳ trước: 251,2", "Thay đổi: +18,0%"]);
  });

  it("tooltip bỏ dòng thay đổi khi kỳ trước bằng 0", () => {
    const tip = buildTeamPrevTooltip({ name: "T1", kpi: 214, prev: 0 });
    expect(tip.lines.map((line) => line.text)).toEqual(["Kỳ này: 214,0", "Kỳ trước: 0,0"]);
  });
});
