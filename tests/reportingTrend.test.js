import { describe, expect, it } from "vitest";
import { buildReportingTrend } from "../packages/backend-shared/src/reporting/reportingTrend.js";
import { M, T } from "./helpers/reportFixtures.js";

const build = (extra = {}) => buildReportingTrend(T, { roster: M, to: "2026-12-31", ...extra }).series;
const byKey = (series, key) => series.find((entry) => entry.key === key);

describe("buildReportingTrend — design 3.3", () => {
  it("dòng 1-6: sáu tháng 07..12/2026", () => {
    const series = build();
    expect(series.map((entry) => entry.key)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(series.map((entry) => entry.period)).toEqual(["07/2026", "08/2026", "09/2026", "10/2026", "11/2026", "12/2026"]);
  });

  it("dòng 1-2 và 4: tháng không có tờ khai ra 0, không có năm trước", () => {
    const series = build();
    for (const key of ["2026-07", "2026-08", "2026-10"]) {
      const entry = byKey(series, key);
      expect(entry.decls).toBe(0);
      expect(entry.kpi).toBe(0);
      expect(entry.declsPrev).toBeNull();
      expect(entry.kpiPrev).toBeNull();
      expect(entry.teams).toEqual([{ key: expect.any(String), name: "Tổ 1", kpi: 0, decls: 0 }]);
    }
  });

  it("dòng 3: tháng 9 có 2 tờ khai, 0,8 điểm", () => {
    const entry = byKey(build(), "2026-09");
    expect(entry.decls).toBe(2);
    expect(entry.kpi).toBeCloseTo(0.8, 5);
    expect(entry.declsPrev).toBeNull();
    expect(entry.teams.map((t) => [t.name, t.decls])).toEqual([["Tổ 1", 2]]);
    expect(entry.teams[0].kpi).toBeCloseTo(0.8, 5);
  });

  it("dòng 5: tháng 11 có số cùng kỳ năm trước", () => {
    const entry = byKey(build(), "2026-11");
    expect(entry.decls).toBe(2);
    expect(entry.kpi).toBeCloseTo(0.8, 5);
    expect(entry.declsPrev).toBe(1);
    expect(entry.kpiPrev).toBeCloseTo(0.4, 5);
    expect(entry.teams.map((t) => [t.name, t.decls])).toEqual([["Tổ 1", 2]]);
  });

  it("dòng 6: tháng 12 Sơn đã sang Ban quản lý — vẫn đếm tờ, 0 điểm, tổ quản lý vắng mặt", () => {
    const entry = byKey(build(), "2026-12");
    expect(entry.decls).toBe(2);
    expect(entry.kpi).toBeCloseTo(0.4, 5);
    expect(entry.teams.map((t) => [t.name, t.decls])).toEqual([["Tổ 1", 1]]);
    expect(entry.teams[0].kpi).toBeCloseTo(0.4, 5);
  });

  it("dòng 7: phiếu điểm đã duyệt không làm tăng số tờ khai của tháng", () => {
    const adjustments = [
      { month: "2026-11", staffName: "Đặng Thu Hà", totalPoints: 2, quantity: 1, status: "approved" },
    ];
    expect(byKey(build({ adjustments }), "2026-11").decls).toBe(2);
  });

  it("dòng 8: to trống trả series rỗng", () => {
    expect(buildReportingTrend(T, { roster: M, to: "" })).toEqual({ series: [] });
  });

  it("dòng 9: months = 2 chỉ trả hai tháng cuối", () => {
    const series = buildReportingTrend(T, { roster: M, to: "2026-11-30", months: 2 }).series;
    expect(series.map((entry) => entry.key)).toEqual(["2026-10", "2026-11"]);
  });
});
