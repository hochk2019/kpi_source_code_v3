import { describe, expect, it } from "vitest";

import { buildInsights } from "../src/components/reporting/overview/insights.js";

const team = (name, kpi, decls = 0, countOnly = false) => ({ key: name.toLowerCase(), name, countOnly, stats: { kpi, decls } });
const person = (name, decls, kpi, extra = {}) => ({ key: name.toLowerCase(), name, stats: { decls, kpi }, ...extra });

function fixture(overrides = {}) {
  return {
    summary: { decls: 369 },
    previous: {
      summary: { decls: 347 },
      teams: [
        { key: "t3", name: "T3", kpi: 251.2 },
        { key: "t1", name: "T1", kpi: 226.5 },
        { key: "t2", name: "T2", kpi: 162.1 },
      ],
    },
    teams: [team("T3", 296.4), team("T1", 214), team("T2", 178.6), team("QL", 0, 0, true)],
    staff: [person("Mai", 75, 142.5), person("Huy", 0, 0), person("QLx", 0, 0, { countOnly: true })],
    companyInsights: { companies: [{ name: "SAMSUNG", decls: 81 }], newCompanyCount: 5 },
    suffix: "so với tháng 10",
    ...overrides,
  };
}

const texts = (insights) => insights.map((item) => item.text);

describe("buildInsights — design 6.3 bảng test", () => {
  it("dòng 1: năm nhận định đúng chữ và đúng thứ tự", () => {
    expect(texts(buildInsights(fixture()))).toEqual([
      "Tờ khai tăng 6,3% so với tháng 10 (369 so với 347).",
      "T3 tăng 18,0% điểm KPI so với tháng 10, mạnh nhất trong các tổ.",
      "1 nhân viên chưa có tờ khai trong kỳ.",
      "SAMSUNG chiếm 22,0% số tờ khai của kỳ.",
      "5 doanh nghiệp mới trong kỳ.",
    ]);
  });

  it("dòng 1: sắc thái và đích bấm của từng nhận định", () => {
    const items = buildInsights(fixture());
    expect(items.map((item) => [item.id, item.tone, item.target ?? null])).toEqual([
      ["decls-change", "up", null],
      ["team-up", "up", { view: "teams" }],
      ["idle-staff", "warn", { view: "staff", sort: "decls:asc" }],
      ["top-company", "info", { view: "companies" }],
      ["new-companies", "info", { view: "companies", new: "1" }],
    ]);
  });

  it("dòng 2: không có kỳ trước thì bỏ hai nhận định so sánh và thêm người dẫn đầu", () => {
    expect(texts(buildInsights(fixture({ previous: null })))).toEqual([
      "1 nhân viên chưa có tờ khai trong kỳ.",
      "SAMSUNG chiếm 22,0% số tờ khai của kỳ.",
      "5 doanh nghiệp mới trong kỳ.",
      "Mai dẫn đầu với 75 tờ khai, 142,5 điểm KPI.",
    ]);
  });

  it("dòng 3: mọi thứ rỗng thì không có nhận định", () => {
    expect(buildInsights({ summary: {}, previous: null, teams: [], staff: [], companyInsights: null, suffix: "" })).toEqual([]);
    expect(buildInsights()).toEqual([]);
  });

  it("dòng 4: kỳ trước 360 tờ (đổi 2,5%) thì không có nhận định tờ khai", () => {
    const input = fixture({ previous: { ...fixture().previous, summary: { decls: 360 } } });
    expect(texts(buildInsights(input))[0]).toBe("T3 tăng 18,0% điểm KPI so với tháng 10, mạnh nhất trong các tổ.");
  });
});

describe("buildInsights — ngưỡng của từng luật", () => {
  const base = (over = {}) => ({ summary: { decls: 0 }, previous: null, teams: [], staff: [], companyInsights: null, suffix: "so với kỳ trước", ...over });
  const withDecls = (current, previous) =>
    buildInsights(base({ summary: { decls: current }, previous: { summary: { decls: previous }, teams: [] } }));

  it("decls-change: 4,9% không có, 5,0% có (tăng) và giảm 5,0% có 'giảm'", () => {
    expect(withDecls(1049, 1000)).toEqual([]);
    expect(texts(withDecls(1050, 1000))).toEqual(["Tờ khai tăng 5,0% so với kỳ trước (1.050 so với 1.000)."]);
    const down = withDecls(950, 1000);
    expect(texts(down)).toEqual(["Tờ khai giảm 5,0% so với kỳ trước (950 so với 1.000)."]);
    expect(down[0].tone).toBe("down");
  });

  const teamChange = (current, previous) =>
    buildInsights(
      base({ teams: [team("A", current)], previous: { summary: { decls: 0 }, teams: [{ key: "a", name: "A", kpi: previous }] } }),
    );

  it("team-up: 9,9% không có, 10,0% có", () => {
    expect(teamChange(109.9, 100)).toEqual([]);
    expect(texts(teamChange(110, 100))).toEqual(["A tăng 10,0% điểm KPI so với kỳ trước, mạnh nhất trong các tổ."]);
  });

  it("team-down: −9,9% không có, −10,0% có", () => {
    expect(teamChange(90.1, 100)).toEqual([]);
    const items = teamChange(90, 100);
    expect(texts(items)).toEqual(["A giảm 10,0% điểm KPI so với kỳ trước."]);
    expect(items[0]).toMatchObject({ tone: "down", target: { view: "teams" } });
  });

  it("team-up bỏ qua tổ có điểm kỳ trước bằng 0", () => {
    expect(teamChange(50, 0)).toEqual([]);
  });

  it("tổ chỉ đếm số tờ không bao giờ vào nhận định tổ", () => {
    const items = buildInsights(
      base({
        teams: [team("QL", 500, 10, true)],
        previous: { summary: { decls: 0 }, teams: [{ key: "ql", name: "QL", kpi: 100 }] },
      }),
    );
    expect(items).toEqual([]);
  });

  const company = (decls, total) =>
    buildInsights(base({ summary: { decls: total }, companyInsights: { companies: [{ name: "ABC", decls }], newCompanyCount: 0 } }));

  it("top-company: 14,9% không có, 15,0% có", () => {
    expect(company(149, 1000)).toEqual([]);
    expect(texts(company(150, 1000))).toEqual(["ABC chiếm 15,0% số tờ khai của kỳ."]);
  });

  it("idle-staff không đếm người chỉ đếm số tờ và nhóm chưa gán", () => {
    const items = buildInsights(
      base({
        staff: [
          person("A", 0, 0),
          person("B", 0, 0, { countOnly: true }),
          { key: "__unassigned_staff__", name: "Chưa gán", stats: { decls: 0, kpi: 0 } },
        ],
      }),
    );
    expect(texts(items)).toEqual(["1 nhân viên chưa có tờ khai trong kỳ."]);
  });

  it("leader: bỏ qua khi không ai có điểm lớn hơn 0; hòa điểm lấy người đầu danh sách", () => {
    expect(buildInsights(base({ staff: [person("A", 3, 0)] })).some((item) => item.id === "leader")).toBe(false);
    const items = buildInsights(base({ staff: [person("Ba", 2, 10), person("An", 5, 10)] }));
    expect(texts(items.filter((item) => item.id === "leader"))).toEqual(["Ba dẫn đầu với 2 tờ khai, 10,0 điểm KPI."]);
  });

  it("tối đa năm nhận định", () => {
    const full = buildInsights(fixture({ staff: [person("Mai", 75, 142.5), person("Huy", 0, 0)] }));
    expect(full).toHaveLength(5);
  });
});
