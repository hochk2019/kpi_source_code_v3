import { describe, expect, it } from "vitest";
import { buildReportingReadModels } from "../packages/backend-shared/src/reporting/reportingReadModels.js";
import {
  attachViewExtras,
  buildPreviousSummary,
  pickDetailRows,
  stripDetailRows,
} from "../packages/backend-shared/src/reporting/reportingViewExtras.js";
import { M, T } from "./helpers/reportFixtures.js";

const NOV = { from: "2026-11-01", to: "2026-11-30" };
const models = () => buildReportingReadModels(T, { roster: M, ...NOV });

describe("attachViewExtras — design 3.4", () => {
  it("dòng 1: daily, licensedDecls, rowCount theo kỳ", () => {
    const out = attachViewExtras(models(), NOV);
    expect(out.summary.daily).toHaveLength(30);
    expect(out.summary.daily.find((d) => d.date === "2026-11-15")).toEqual({ date: "2026-11-15", decls: 1, kpi: 0.4 });
    expect(out.summary.daily.find((d) => d.date === "2026-11-17")).toEqual({ date: "2026-11-17", decls: 0, kpi: 0 });
    expect(out.summary.summary.licensedDecls).toBe(0);
    const ha = out.staff.items.find((item) => item.name === "Đặng Thu Hà");
    expect(ha.rowCount).toBe(1);
    expect(ha.daily).toHaveLength(30);
    expect(ha.licensedDecls).toBe(0);
    expect(ha.adjustmentMetrics).toEqual({ totalPoints: 0, entryCount: 0, positive: 0, negative: 0, neutral: 0 });
    const team = out.teams.items.find((item) => item.name === "Tổ 1");
    expect(team.rowCount).toBe(2);
    expect(team.daily).toHaveLength(30);
  });

  it("dòng 2: không sửa đối tượng đầu vào", () => {
    const input = models();
    const before = JSON.parse(JSON.stringify(input));
    attachViewExtras(input, NOV);
    expect(JSON.parse(JSON.stringify(input))).toEqual(before);
  });
});

describe("buildPreviousSummary — design 3.4", () => {
  it("dòng 3: kỳ trước của tháng 12 là tháng 11", () => {
    const prev = buildPreviousSummary(T, { roster: M, from: "2026-12-01", to: "2026-12-31" });
    expect(prev.range).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(prev.summary.decls).toBe(2);
    expect(prev.summary.kpi).toBeCloseTo(0.8, 5);
    expect(prev.teams.map((t) => [t.name, t.decls])).toEqual([["Tổ 1", 2]]);
    expect(prev.teams[0].kpi).toBeCloseTo(0.8, 5);
    expect(prev.staff.map((s) => [s.name, s.rank])).toEqual([["Đặng Thu Hà", 1], ["Phạm Văn Sơn", 2]]);
    expect(prev.staff.every((s) => Math.abs(s.kpi - 0.4) < 1e-9)).toBe(true);
  });

  it("dòng 4: kỳ trống trả null", () => {
    expect(buildPreviousSummary(T, { roster: M, from: "", to: "" })).toBeNull();
  });

  it("dòng 4b: adjustments của kỳ trước chỉ gồm phiếu trong kỳ đó (spec report-adjustments-stats A1)", () => {
    const slip = (month, status, totalPoints) => ({
      id: `${month}-${status}-${totalPoints}`,
      month,
      status,
      totalPoints,
      quantity: 1,
      category: "support_misc",
      staffName: "Đặng Thu Hà",
    });
    const adjustments = [
      slip("2026-11", "approved", 3),
      slip("2026-11", "approved", -1),
      slip("2026-11", "pending", 1),
      slip("2026-12", "approved", 9),
      slip("2026-10", "approved", 7),
    ];
    const prev = buildPreviousSummary(T, { roster: M, from: "2026-12-01", to: "2026-12-31", adjustments });
    expect(prev.adjustments).toEqual({
      positive: 3,
      negative: 1,
      net: 2,
      approvedCount: 2,
      pendingCount: 1,
      rejectedCount: 0,
    });
  });

  it("dòng 4c: không có phiếu nào thì adjustments vẫn có đủ số 0", () => {
    const prev = buildPreviousSummary(T, { roster: M, from: "2026-12-01", to: "2026-12-31" });
    expect(prev.adjustments).toEqual({
      positive: 0,
      negative: 0,
      net: 0,
      approvedCount: 0,
      pendingCount: 0,
      rejectedCount: 0,
    });
  });
});

describe("stripDetailRows / pickDetailRows — design 3.4", () => {
  it("dòng 5: bỏ rows nhưng giữ companies, daily, stats", () => {
    const out = stripDetailRows(attachViewExtras(models(), NOV));
    for (const item of [...out.staff.items, ...out.teams.items]) {
      expect(item).not.toHaveProperty("rows");
      expect(item).toHaveProperty("companies");
      expect(item).toHaveProperty("daily");
      expect(item).toHaveProperty("stats");
    }
  });

  it("dòng 6: key lạ trả mảng rỗng, key đúng trả đúng dòng", () => {
    const input = models();
    expect(pickDetailRows(input, "team", "unknown")).toEqual([]);
    const ha = input.staff.items.find((item) => item.name === "Đặng Thu Hà");
    expect(pickDetailRows(input, "staff", ha.key)).toEqual(ha.rows);
  });
});
