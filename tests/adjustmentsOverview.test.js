import { describe, expect, it } from "vitest";
import { buildAdjustmentsOverview } from "../src/components/reporting/adjustments/adjustmentsOverview.js";

// Bảng test design mục 3 (spec adjustments-tab-redo).
const DEC = { from: "2026-12-01", to: "2026-12-31" };
const NOW = Date.parse("2026-12-20T09:00:00+07:00");

let seq = 0;
const slip = (overrides = {}) => ({
  id: `s${(seq += 1)}`,
  month: "2026-12",
  category: "support_misc",
  label: "Hỗ trợ · Hỗ trợ khác",
  groupKey: "support",
  groupLabel: "Hỗ trợ",
  staffName: "Lê Thị Mai",
  teamName: "Tổ 2",
  quantity: 1,
  totalPoints: 1,
  status: "approved",
  createdAt: "2026-12-05T03:00:00.000Z",
  ...overrides,
});

const staffRow = (key, name, decls, kpi, adj = 0, extra = {}) => ({
  key,
  name,
  teamLabel: extra.teamLabel || "Tổ 1",
  stats: { decls, kpi },
  adjustmentMetrics: { totalPoints: adj },
  ...extra,
});

const build = (list, staffList, extra = {}) =>
  buildAdjustmentsOverview({ list, staffList, range: DEC, summaryKpi: 200, now: NOW, ...extra });

describe("buildAdjustmentsOverview", () => {
  it("T1: chỉ phiếu trong kỳ; điểm chỉ tính phiếu đã duyệt", () => {
    const list = [
      slip({ totalPoints: 3 }),
      slip({ category: "correction_staff", fault: "staff", label: "Sửa tờ khai · Do lỗi nhân viên", totalPoints: -1.5 }),
      slip({ totalPoints: 1, status: "pending" }),
      slip({ month: "2026-11", totalPoints: 9 }),
    ];
    const { strip, people } = build(list, [staffRow("mai", "Lê Thị Mai", 100, 50, 1.5)]);
    expect(strip.positive).toBe(3);
    expect(strip.negative).toBe(1.5);
    expect(strip.net).toBe(1.5);
    expect(strip.pendingCount).toBe(1);
    expect(strip.approvedCount).toBe(2);
    expect(strip.positiveCount).toBe(1);
    expect(strip.negativeCount).toBe(1);
    expect(people[0]).toMatchObject({ key: "mai", plus: 3, minus: 1.5, net: 1.5, approvedCount: 2, pendingCount: 1 });
    expect(people[0].slips).toHaveLength(3);
  });

  it("T2: lỗi/100 tờ theo người và mức chung; worstRate là người cao nhất", () => {
    const list = [slip({ category: "correction_staff", fault: "staff", quantity: 2, totalPoints: -3 })];
    const staff = [staffRow("mai", "Lê Thị Mai", 100, 50), staffRow("lan", "Đỗ Thị Lan", 100, 40)];
    const { people, avgErrRate, insights } = build(list, staff);
    expect(avgErrRate).toBe(1);
    expect(people.find((p) => p.key === "mai")).toMatchObject({ staffErrors: 2, errRate: 2 });
    expect(people.find((p) => p.key === "lan")).toMatchObject({ staffErrors: 0, errRate: 0 });
    const worst = insights.find((item) => item.kind === "worstRate");
    expect(worst).toMatchObject({ staffKey: "mai" });
    expect(worst.text).toContain("Lê Thị Mai");
    expect(worst.text).toContain("2,0 / 100 tờ");
  });

  it("T3: dưới 20 tờ khai thì không thành người lỗi cao nhất", () => {
    const list = [slip({ category: "correction_staff", fault: "staff", totalPoints: -1.5 })];
    const staff = [staffRow("mai", "Lê Thị Mai", 10, 50), staffRow("lan", "Đỗ Thị Lan", 100, 40)];
    const { insights } = build(list, staff);
    expect(insights.find((item) => item.kind === "worstRate")).toBeUndefined();
  });

  it("T4: hạng sau phiếu so với KPI thuần, rankMoves đếm người đổi hạng", () => {
    // KPI thuần: A 100, B 99; B có +3 phiếu (stats.kpi đã gồm phiếu = 102).
    const list = [slip({ staffName: "B", totalPoints: 3 })];
    const staff = [staffRow("a", "A", 50, 100, 0), staffRow("b", "B", 50, 102, 3)];
    const { people, insights } = build(list, staff);
    expect(people.find((p) => p.key === "b")).toMatchObject({ rank: 1, move: 1 });
    expect(people.find((p) => p.key === "a")).toMatchObject({ rank: 2, move: -1 });
    expect(insights.find((item) => item.kind === "rankMoves").text).toContain("2 người đổi hạng");
  });

  it("T5: timeline theo ngày ghi phiếu khi kỳ ngắn", () => {
    const { timelineUnit, people } = build([slip({ totalPoints: 2 })], [staffRow("mai", "Lê Thị Mai", 10, 5)]);
    expect(timelineUnit).toBe("day");
    expect(people[0].timeline).toEqual([{ key: "2026-12-05", points: 2 }]);
  });

  it("T6: phiếu ghi ngoài kỳ không vào timeline, đếm outsideCount", () => {
    const list = [slip({ createdAt: "2027-01-02T03:00:00.000Z" })];
    const { people, outsideCount } = build(list, [staffRow("mai", "Lê Thị Mai", 10, 5)]);
    expect(people[0].timeline).toEqual([]);
    expect(people[0].outsideCount).toBe(1);
    expect(outsideCount).toBe(1);
  });

  it("kỳ dài hơn 62 ngày thì timeline theo tháng của phiếu", () => {
    const list = [slip({ month: "2026-11", totalPoints: 2 }), slip({ totalPoints: 1 })];
    const { timelineUnit, people } = build(list, [staffRow("mai", "Lê Thị Mai", 10, 5)], {
      range: { from: "2026-01-01", to: "2026-12-31" },
    });
    expect(timelineUnit).toBe("month");
    expect(people[0].timeline).toEqual([
      { key: "2026-11", points: 2 },
      { key: "2026-12", points: 1 },
    ]);
  });

  it("T7: phiếu chờ duyệt lâu nhất tính theo ngày", () => {
    const list = [slip({ status: "pending", createdAt: "2026-12-10T02:00:00.000Z" })];
    const pending = build(list, [staffRow("mai", "Lê Thị Mai", 10, 5)]).insights.find((item) => item.kind === "pending");
    expect(pending.text).toContain("1 phiếu chờ duyệt");
    expect(pending.text).toContain("10 ngày");
  });

  it("T8: phiếu của người không có trong danh sách vẫn có mục riêng", () => {
    const { people } = build([slip({ staffName: "Người Mới", teamName: "Tổ 9" })], [staffRow("mai", "Lê Thị Mai", 10, 5)]);
    const extra = people.find((p) => p.name === "Người Mới");
    expect(extra).toMatchObject({ decls: 0, errRate: null, team: "Tổ 9", net: 1 });
  });

  it("T9: không có phiếu thì không có nhận định, danh sách chỉ người có tờ khai", () => {
    const staff = [staffRow("mai", "Lê Thị Mai", 10, 5), staffRow("x", "Không tờ", 0, 0)];
    const { insights, people } = build([], staff);
    expect(insights).toEqual([]);
    expect(people.map((p) => p.key)).toEqual(["mai"]);
  });

  it("nhận định: loại phiếu nhiều điểm cộng nhất, lỗi nhân viên, doanh nghiệp lỗi khách hàng", () => {
    const list = [
      slip({ category: "support_fixed", label: "Hỗ trợ · Thông quan luồng xanh", totalPoints: 7.25 }),
      slip({ totalPoints: 1 }),
      slip({ category: "correction_staff", fault: "staff", label: "Sửa tờ khai · Do lỗi nhân viên", totalPoints: -1.5 }),
      slip({ category: "cancel_customer", fault: "customer", label: "Huỷ tờ khai · Do lỗi khách hàng", quantity: 2, totalPoints: 3, taxCode: "0101", companyName: "Công ty A" }),
    ];
    const { insights } = build(list, [staffRow("mai", "Lê Thị Mai", 100, 50)]);
    const kinds = insights.map((item) => item.kind);
    // Một nhân viên thì không ai "cao hơn mức chung": không có worstRate.
    expect(kinds).toEqual(["topPlus", "staffFault", "faultCompany"]);
    expect(insights[0].text).toContain("Thông quan luồng xanh");
    expect(insights[0].text).toContain("+7,25");
    expect(insights[1].text).toContain("1 tờ khai");
    expect(insights[2]).toMatchObject({ taxCode: "0101" });
    expect(insights[2].text).toContain("Công ty A");
  });

  it("people sắp theo điểm ròng giảm dần; types sắp theo |điểm|", () => {
    const list = [
      slip({ staffName: "Đỗ Thị Lan", totalPoints: 5 }),
      slip({ totalPoints: 1 }),
      slip({ category: "correction_staff", fault: "staff", label: "Sửa tờ khai · Do lỗi nhân viên", totalPoints: -3 }),
    ];
    const staff = [staffRow("mai", "Lê Thị Mai", 10, 5), staffRow("lan", "Đỗ Thị Lan", 10, 5)];
    const { people } = build(list, staff);
    expect(people.map((p) => p.key)).toEqual(["lan", "mai"]);
    expect(people[1].types.map((t) => [t.label, t.points, t.count])).toEqual([
      ["Sửa tờ khai · Do lỗi nhân viên", -3, 1],
      ["Hỗ trợ · Hỗ trợ khác", 1, 1],
    ]);
  });
});
