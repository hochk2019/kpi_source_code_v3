import { describe, expect, it } from "vitest";
import { buildReportingViewModel } from "../packages/api-client/src/reportingClient.js";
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
    for (const item of out.staff.items) {
      expect(item).not.toHaveProperty("rows");
      expect(item).toHaveProperty("companies");
      expect(item).toHaveProperty("daily");
      expect(item).toHaveProperty("stats");
    }
    for (const item of out.teams.items) {
      expect(item).not.toHaveProperty("rows");
      expect(item).toHaveProperty("companies");
      expect(item).toHaveProperty("daily");
      expect(item).toHaveProperty("stats");
      for (const member of item.members ?? []) {
        expect(member).not.toHaveProperty("rows");
        expect(member).toHaveProperty("stats");
        expect(member).toHaveProperty("name");
      }
    }
  });

  it("dòng 5b: Tổ 1 tháng 11 — bỏ chi tiết lồng, giao diện chuẩn hóa không đổi, cache gốc giữ rows", () => {
    const input = attachViewExtras(models(), NOV);
    const team = input.teams.items.find((item) => item.name === "Tổ 1");
    expect(team).toBeTruthy();
    expect(team.members?.some((member) => Array.isArray(member.rows) && member.rows.length > 0)).toBe(true);
    expect(team.stats?.decls).toBe(2);

    const snapshotBefore = JSON.parse(JSON.stringify(input));
    const stripped = stripDetailRows(input);
    expect(JSON.parse(JSON.stringify(input))).toEqual(snapshotBefore);

    // Trước fix, rows=0 vẫn còn members[].rows trên dây; client chuẩn hóa không đọc trường đó.
    const legacyWire = JSON.parse(JSON.stringify(stripped));
    for (const teamItem of legacyWire.teams.items) {
      const sourceTeam = input.teams.items.find((entry) => entry.key === teamItem.key);
      teamItem.members = sourceTeam?.members ?? teamItem.members;
    }
    const payload = (data) => ({
      summary: data.summary,
      staff: data.staff,
      teams: data.teams,
    });
    const uiAfterStrip = buildReportingViewModel(payload(stripped));
    const uiLegacyWire = buildReportingViewModel(payload(legacyWire));
    expect(uiAfterStrip).toEqual(uiLegacyWire);

    const ha = input.staff.items.find((item) => item.name === "Đặng Thu Hà");
    expect(pickDetailRows(input, "staff", ha.key).length).toBe(1);
    expect(pickDetailRows(input, "team", team.key).length).toBe(2);
  });

  it("dòng 5c: tổ không có thành viên và thành viên thiếu rows", () => {
    const input = {
      summary: { range: { from: "2026-11-01", to: "2026-11-30" }, summary: { decls: 2, kpi: 1 } },
      staff: { items: [] },
      teams: {
        items: [
          { key: "t-empty", name: "Tổ trống", stats: { decls: 0, kpi: 0 }, members: [] },
          {
            key: "t1",
            name: "Tổ 1",
            stats: { decls: 2, kpi: 1 },
            rows: [{ so_tk: "a" }, { so_tk: "b" }],
            members: [
              { key: "m1", name: "X", stats: { decls: 2, kpi: 1 }, rows: [{ so_tk: "a" }, { so_tk: "b" }] },
              { key: "m2", name: "Y", stats: { decls: 0, kpi: 0 } },
            ],
          },
        ],
      },
    };
    const out = stripDetailRows(input);
    expect(out.teams.items[0].members).toEqual([]);
    expect(out.teams.items[1]).not.toHaveProperty("rows");
    expect(out.teams.items[1].members.map((m) => m.name)).toEqual(["X", "Y"]);
    expect(out.teams.items[1].members.every((m) => !Object.prototype.hasOwnProperty.call(m, "rows"))).toBe(true);
    expect(out.teams.items[1].members[0].stats.decls).toBe(2);
  });

  it("dòng 6: key lạ trả mảng rỗng, key đúng trả đúng dòng", () => {
    const input = models();
    expect(pickDetailRows(input, "team", "unknown")).toEqual([]);
    const ha = input.staff.items.find((item) => item.name === "Đặng Thu Hà");
    expect(pickDetailRows(input, "staff", ha.key)).toEqual(ha.rows);
  });
});
