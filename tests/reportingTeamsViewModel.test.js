import { describe, expect, it } from "vitest";

import {
  buildTeamMiniTrend,
  buildTeamRows,
  computePreviousWindow,
  parseTeamsDisplayParam,
  parseTeamsSortParam,
  serializeTeamsDisplay,
  serializeTeamsSort,
} from "@/components/reporting/teamsViewModel.js";

function makeTeam(overrides = {}) {
  return {
    key: "team-1",
    name: "Tổ 1",
    stats: { decls: 100, kpi: 500, licenses: 4, items: 120, co: 2, coLines: 3 },
    adjustmentMetrics: { totalPoints: 20, entryCount: 2, positive: 1, negative: 1, neutral: 0 },
    members: [{ key: "m1", name: "An" }, { key: "m2", name: "Bình" }],
    rows: [],
    ...overrides,
  };
}

describe("buildTeamRows", () => {
  it("tách Điểm KPI (chưa cộng trừ), Cộng trừ, Tổng = KPI + cộng trừ", () => {
    // stats.kpi trong domain đã cộng adjustment vào — bảng tách lại cho rõ nghĩa.
    const rows = buildTeamRows([makeTeam()], new Map());
    expect(rows[0].kpi).toBe(480);
    expect(rows[0].adjust).toBe(20);
    expect(rows[0].total).toBe(500);
  });

  it("đếm nhân viên và lấy số tờ khai", () => {
    const rows = buildTeamRows([makeTeam()], new Map());
    expect(rows[0].members).toBe(2);
    expect(rows[0].decls).toBe(100);
  });

  it("tỷ trọng = tổng điểm tổ / tổng điểm mọi tổ, phần trăm 1 chữ số thập phân", () => {
    const teams = [
      makeTeam({ key: "t1", name: "Tổ 1", stats: { kpi: 300, decls: 1 }, adjustmentMetrics: { totalPoints: 0 } }),
      makeTeam({ key: "t2", name: "Tổ 2", stats: { kpi: 100, decls: 1 }, adjustmentMetrics: { totalPoints: 0 } }),
    ];
    const rows = buildTeamRows(teams, new Map());
    expect(rows[0].share).toBe(75);
    expect(rows[1].share).toBe(25);
  });

  it("tỷ trọng 0 khi tổng toàn hệ thống bằng 0", () => {
    const rows = buildTeamRows([makeTeam({ stats: { kpi: 0, decls: 0 }, adjustmentMetrics: { totalPoints: 0 } })], new Map());
    expect(rows[0].share).toBe(0);
  });

  it("so với kỳ trước: % thay đổi tổng điểm, null khi thiếu baseline", () => {
    const prev = new Map([["team-1", 400]]);
    const rows = buildTeamRows([makeTeam()], prev);
    expect(rows[0].change).toBe(25);
    const rowsMissing = buildTeamRows([makeTeam()], new Map());
    expect(rowsMissing[0].change).toBeNull();
  });

  it("chịu được team thiếu stats/members/adjustmentMetrics", () => {
    const rows = buildTeamRows([{ key: "x", name: "Tổ X" }], new Map());
    expect(rows[0]).toMatchObject({ key: "x", name: "Tổ X", members: 0, decls: 0, kpi: 0, adjust: 0, total: 0 });
  });

  it("không mutate input", () => {
    const teams = [makeTeam()];
    const snapshot = JSON.parse(JSON.stringify(teams));
    buildTeamRows(teams, new Map());
    expect(teams).toEqual(snapshot);
  });
});

describe("parseTeamsSortParam / serializeTeamsSort", () => {
  it("mặc định kpi:desc khi thiếu hoặc sai", () => {
    expect(parseTeamsSortParam(null)).toEqual({ key: "kpi", direction: "desc" });
    expect(parseTeamsSortParam("")).toEqual({ key: "kpi", direction: "desc" });
    expect(parseTeamsSortParam("bogus:desc")).toEqual({ key: "kpi", direction: "desc" });
    expect(parseTeamsSortParam("kpi:sideways")).toEqual({ key: "kpi", direction: "desc" });
  });

  it("parse đúng mọi cột hợp lệ", () => {
    for (const key of ["name", "members", "decls", "kpi", "adjust", "total", "share", "change"]) {
      expect(parseTeamsSortParam(`${key}:asc`)).toEqual({ key, direction: "asc" });
    }
  });

  it("serialize trả null khi là mặc định (URL sạch), chuỗi khi khác", () => {
    expect(serializeTeamsSort({ key: "kpi", direction: "desc" })).toBeNull();
    expect(serializeTeamsSort({ key: "total", direction: "asc" })).toBe("total:asc");
  });

  it("round-trip parse∘serialize", () => {
    const sort = parseTeamsSortParam("share:asc");
    expect(parseTeamsSortParam(serializeTeamsSort(sort))).toEqual(sort);
  });
});

describe("computePreviousWindow", () => {
  it("kỳ tròn tháng -> lùi đúng tháng trước (design 3.1 dòng 1)", () => {
    expect(computePreviousWindow("2026-11-01", "2026-11-30")).toEqual({ from: "2026-10-01", to: "2026-10-31" });
  });

  it("kỳ lẻ ngày -> lùi đúng số ngày (design 3.1 dòng 6 và 7)", () => {
    expect(computePreviousWindow("2026-11-10", "2026-11-19")).toEqual({ from: "2026-10-31", to: "2026-11-09" });
    expect(computePreviousWindow("2026-11-01", "2026-11-15")).toEqual({ from: "2026-10-17", to: "2026-10-31" });
  });

  it("kỳ 1 ngày -> kỳ trước là ngày liền trước", () => {
    expect(computePreviousWindow("2026-11-15", "2026-11-15")).toEqual({ from: "2026-11-14", to: "2026-11-14" });
  });

  it("input sai trả null", () => {
    expect(computePreviousWindow("", "2026-11-30")).toBeNull();
    expect(computePreviousWindow("2026-11-30", "2026-11-01")).toBeNull();
  });
});

describe("buildTeamMiniTrend", () => {
  const mkRow = (date, kpi) => ({ date, kpi, num_items: 1 });

  it("kỳ ngắn (<= 62 ngày): gom theo ngày, label dd/mm", () => {
    const rows = [mkRow("2026-11-03", 10), mkRow("2026-11-03", 5), mkRow("2026-11-10", 20)];
    const trend = buildTeamMiniTrend(rows, { from: "2026-11-01", to: "2026-11-30" });
    expect(trend.bucket).toBe("day");
    const day3 = trend.points.find((point) => point.label === "03/11");
    expect(day3.kpi).toBe(15);
    const day10 = trend.points.find((point) => point.label === "10/11");
    expect(day10.kpi).toBe(20);
  });

  it("điểm nào không có tờ khai vẫn xuất hiện với kpi 0 (đường trend liên tục)", () => {
    const rows = [mkRow("2026-11-02", 10)];
    const trend = buildTeamMiniTrend(rows, { from: "2026-11-01", to: "2026-11-05" });
    expect(trend.points).toHaveLength(5);
    expect(trend.points[0]).toMatchObject({ label: "01/11", kpi: 0 });
  });

  it("kỳ dài (> 62 ngày): gom theo tháng, label mm/yyyy", () => {
    const rows = [mkRow("2026-06-15", 10), mkRow("2026-09-01", 30)];
    const trend = buildTeamMiniTrend(rows, { from: "2026-06-01", to: "2026-11-30" });
    expect(trend.bucket).toBe("month");
    const june = trend.points.find((point) => point.label === "06/2026");
    expect(june.kpi).toBe(10);
    const sept = trend.points.find((point) => point.label === "09/2026");
    expect(sept.kpi).toBe(30);
  });

  it("đếm số tờ khai theo bucket", () => {
    const rows = [mkRow("2026-11-03", 10), mkRow("2026-11-03", 5)];
    const trend = buildTeamMiniTrend(rows, { from: "2026-11-01", to: "2026-11-05" });
    expect(trend.points.find((point) => point.label === "03/11").decls).toBe(2);
  });

  it("rows rỗng vẫn trả đủ bucket với 0", () => {
    const trend = buildTeamMiniTrend([], { from: "2026-11-01", to: "2026-11-03" });
    expect(trend.points).toHaveLength(3);
    expect(trend.points.every((point) => point.kpi === 0)).toBe(true);
  });

  it("bỏ qua row thiếu ngày hoặc ngoài kỳ", () => {
    const rows = [{ kpi: 99 }, mkRow("2026-10-31", 50), mkRow("2026-11-01", 10)];
    const trend = buildTeamMiniTrend(rows, { from: "2026-11-01", to: "2026-11-05" });
    const total = trend.points.reduce((sum, point) => sum + point.kpi, 0);
    expect(total).toBe(10);
  });

  // Kỳ "Tất cả" của computeQuickRange trả from/to rỗng — trend không được trống
  // khi dữ liệu tồn tại; fallback lấy min/max ngày của chính rows (gom theo tháng
  // nếu dải dài hơn 62 ngày).
  it("from/to rỗng (kỳ Tất cả): fallback min/max ngày của rows", () => {
    const rows = [mkRow("2026-09-15", 10), mkRow("2026-11-03", 20), mkRow("2026-11-20", 5)];
    const trend = buildTeamMiniTrend(rows, { from: "", to: "" });
    expect(trend.points.length).toBeGreaterThan(0);
    const total = trend.points.reduce((sum, point) => sum + point.kpi, 0);
    expect(total).toBe(35);
    expect(trend.bucket).toBe("month");
  });

  it("from/to rỗng + rows rỗng: trả points rỗng (không crash)", () => {
    const trend = buildTeamMiniTrend([], { from: "", to: "" });
    expect(trend.points).toHaveLength(0);
  });
});

describe("parseTeamsDisplayParam / serializeTeamsDisplay", () => {
  it("mặc định table khi thiếu hoặc sai", () => {
    expect(parseTeamsDisplayParam(null)).toBe("table");
    expect(parseTeamsDisplayParam(undefined)).toBe("table");
    expect(parseTeamsDisplayParam("xyz")).toBe("table");
    expect(parseTeamsDisplayParam("")).toBe("table");
  });

  it("parse đúng chart", () => {
    expect(parseTeamsDisplayParam("chart")).toBe("chart");
    expect(parseTeamsDisplayParam("table")).toBe("table");
  });

  it("serialize trả null khi table (URL sạch), chuỗi khi chart", () => {
    expect(serializeTeamsDisplay("table")).toBeNull();
    expect(serializeTeamsDisplay("chart")).toBe("chart");
  });
});

describe("buildTeamRows với countOnly (spec team-roster-manager-dates 4.2)", () => {
  it("truyền countOnly qua row để bảng hiển thị gạch ngang ở ô điểm", () => {
    const manager = makeTeam({ key: "tm", name: "Ban quản lý", countOnly: true });
    const rows = buildTeamRows([manager], new Map());
    expect(rows[0].countOnly).toBe(true);
  });

  it("team thường không có countOnly", () => {
    const rows = buildTeamRows([makeTeam()], new Map());
    expect(rows[0].countOnly).toBeUndefined();
  });

  it("team countOnly không tính vào tổng điểm mọi tổ khi chia tỷ trọng", () => {
    const teams = [
      makeTeam({ key: "t1", name: "Tổ 1", stats: { kpi: 300, decls: 1 }, adjustmentMetrics: { totalPoints: 0 } }),
      makeTeam({ key: "tm", name: "Ban quản lý", countOnly: true, stats: { kpi: 100, decls: 5 }, adjustmentMetrics: { totalPoints: 0 } }),
    ];
    const rows = buildTeamRows(teams, new Map());
    const normal = rows.find((row) => row.key === "t1");
    expect(normal.share).toBe(100);
  });
});
