import { describe, expect, it, vi } from "vitest";

import { PostgresMstPeriodsReader } from "../../server-v4/src/modules/mst-assignments/postgresMstPeriodsReader.ts";

// mst-assignment-periods A5 (design 4.4): bộ đọc tổng quan chạy số câu query CỐ ĐỊNH (không query theo MST).
const BINDING_ID = "11111111-1111-1111-1111-111111111111";

const PERIOD_ROW = {
  id: "row-1",
  mst: "0101234567",
  company: " Công ty A ",
  person_import: " Hương ",
  person_export: " Minh ",
  team: " Tổ 1 ",
  effective_from: "2026-01-01",
  effective_to: "",
  status: "assigned",
  origin: "manual",
  created_at: "2026-01-01 08:00:00+00",
  agency_binding_id: BINDING_ID,
  agency_company: "Công ty binding",
};

function createPool(handlers = []) {
  const query = vi.fn(async (sql, params) => {
    for (const handler of handlers) {
      if (sql.includes(handler.match)) {
        return { rows: typeof handler.rows === "function" ? handler.rows(params) : handler.rows };
      }
    }
    return { rows: [] };
  });
  return { query };
}

function createFullPool(overrides = {}) {
  return createPool([
    { match: "ma.origin AS origin", rows: overrides.periods ?? [PERIOD_ROW] },
    {
      match: "GROUP BY d.tax_code",
      rows: overrides.declarationStats ?? [
        { mst: "0101234567", total: 12, unassigned: 3, first_date: "2026-01-05", last_date: "2026-11-20" },
      ],
    },
    {
      match: "DISTINCT ON (tax_code)",
      rows: overrides.lastEvents ?? [
        { mst: "0101234567", occurred_at: new Date("2026-11-20T08:00:00.000Z"), actor_username: "admin" },
      ],
    },
    {
      match: "tax_code_agency_binding_agents",
      rows: overrides.agents ?? [
        { binding_id: BINDING_ID, agent_name: "Đại lý A" },
        { binding_id: BINDING_ID, agent_name: "Đại lý B" },
      ],
    },
    { match: "count(DISTINCT d.tax_code)", rows: overrides.unknownTaxCodes ?? [{ count: 7 }] },
    { match: "SELECT count(*)::int AS count", rows: overrides.unassignedDeclarations ?? [{ count: 24 }] },
  ]);
}

describe("PostgresMstPeriodsReader.readOverviewInputs (mst-assignment-periods A5)", () => {
  it("ánh xạ đủ input cho buildOverview: giai đoạn, thống kê tờ khai, sự kiện mới nhất, hai con số đếm", async () => {
    const pool = createFullPool();
    const inputs = await new PostgresMstPeriodsReader(pool).readOverviewInputs();

    expect(inputs.periods).toEqual([
      {
        mst: "0101234567",
        company: "Công ty A",
        person_import: "Hương",
        person_export: "Minh",
        team: "Tổ 1",
        effective_from: "2026-01-01",
        effective_to: "",
        status: "assigned",
        origin: "manual",
        created_at: "2026-01-01 08:00:00+00",
        agency: { agents: ["Đại lý A", "Đại lý B"], company: "Công ty binding" },
      },
    ]);
    expect(inputs.declarationStats).toEqual([
      { mst: "0101234567", total: 12, unassigned: 3, first_date: "2026-01-05", last_date: "2026-11-20" },
    ]);
    expect(inputs.lastEvents).toEqual([
      { mst: "0101234567", occurred_at: "2026-11-20T08:00:00.000Z", actor_username: "admin" },
    ]);
    expect(inputs.unassignedDeclarations).toBe(24);
    expect(inputs.unknownTaxCodes).toBe(7);
  });

  it("câu giai đoạn: projection của MST_ROW kèm origin/created_at và LEFT JOIN binding, không query theo MST", async () => {
    const pool = createFullPool();
    await new PostgresMstPeriodsReader(pool).readOverviewInputs();

    const sql = pool.query.mock.calls[0][0];
    expect(sql).toContain("ma.tax_code AS mst");
    expect(sql).toContain("ma.person_import_name");
    expect(sql).toContain("upper(ma.valid_during) - 1");
    expect(sql).toContain("ma.origin AS origin");
    expect(sql).toContain("ma.created_at::text AS created_at");
    expect(sql).toContain("LEFT JOIN tax_code_agency_bindings");
    expect(sql).toContain("FROM mst_assignments ma");
  });

  it("câu thống kê tờ khai và câu sự kiện mới nhất đúng design 4.4", async () => {
    const pool = createFullPool();
    await new PostgresMstPeriodsReader(pool).readOverviewInputs();

    const statsSql = pool.query.mock.calls.map((call) => call[0]).find((sql) => sql.includes("GROUP BY d.tax_code"));
    expect(statsSql).toContain("FROM declarations d");
    expect(statsSql).toContain("d.deleted_at IS NULL");
    expect(statsSql).toContain("count(*) FILTER (WHERE COALESCE(d.staff_name_snapshot, '') = '')");
    expect(statsSql).toContain("min(d.declared_at)::text AS first_date");
    expect(statsSql).toContain("max(d.declared_at)::text AS last_date");

    const eventsSql = pool.query.mock.calls.map((call) => call[0]).find((sql) => sql.includes("DISTINCT ON (tax_code)"));
    expect(eventsSql).toContain("FROM mst_assignment_events");
    expect(eventsSql).toContain("ORDER BY tax_code, occurred_at DESC, id DESC");
  });

  it("đại lý HQ: MỘT câu đọc gom theo binding id (đã khử trùng), đúng thứ tự binding", async () => {
    const secondBinding = "22222222-2222-2222-2222-222222222222";
    const pool = createFullPool({
      periods: [
        PERIOD_ROW,
        { ...PERIOD_ROW, id: "row-2", effective_from: "2026-07-01" },
        { ...PERIOD_ROW, id: "row-3", mst: "0109999999", agency_binding_id: secondBinding, agency_company: "Công ty khác" },
      ],
      agents: [
        { binding_id: BINDING_ID, agent_name: "Đại lý A" },
        { binding_id: BINDING_ID, agent_name: "Đại lý B" },
        { binding_id: secondBinding, agent_name: "Đại lý C" },
      ],
    });
    const inputs = await new PostgresMstPeriodsReader(pool).readOverviewInputs();

    const agentsCalls = pool.query.mock.calls.filter((call) => call[0].includes("tax_code_agency_binding_agents"));
    expect(agentsCalls).toHaveLength(1);
    expect(agentsCalls[0][0]).toContain("agent_order");
    expect(agentsCalls[0][1]).toEqual([[BINDING_ID, secondBinding]]);

    const first = inputs.periods.find((row) => row.mst === "0101234567");
    expect(first.agency).toEqual({ agents: ["Đại lý A", "Đại lý B"], company: "Công ty binding" });
    const second = inputs.periods.find((row) => row.mst === "0109999999");
    expect(second.agency).toEqual({ agents: ["Đại lý C"], company: "Công ty khác" });
  });

  it("MST không có binding: agency null kể cả khi binding khác có agents", async () => {
    const pool = createFullPool({
      periods: [{ ...PERIOD_ROW, agency_binding_id: null, agency_company: "" }],
    });
    const inputs = await new PostgresMstPeriodsReader(pool).readOverviewInputs();

    expect(inputs.periods[0].agency).toBeNull();
  });

  it("binding không có đại lý nào: agency vẫn hiện với agents rỗng", async () => {
    const pool = createFullPool({ agents: [] });
    const inputs = await new PostgresMstPeriodsReader(pool).readOverviewInputs();

    expect(inputs.periods[0].agency).toEqual({ agents: [], company: "Công ty binding" });
  });

  it("occurred_at dạng Date chuẩn hóa ISO; dạng chuỗi giữ nguyên", async () => {
    const pool = createFullPool({
      lastEvents: [
        { mst: "0101234567", occurred_at: new Date("2026-11-20T08:00:00.000Z"), actor_username: "admin" },
        { mst: "0109999999", occurred_at: "2026-11-19 10:00:00+00", actor_username: "lead" },
      ],
    });
    const inputs = await new PostgresMstPeriodsReader(pool).readOverviewInputs();

    expect(inputs.lastEvents).toEqual([
      { mst: "0101234567", occurred_at: "2026-11-20T08:00:00.000Z", actor_username: "admin" },
      { mst: "0109999999", occurred_at: "2026-11-19 10:00:00+00", actor_username: "lead" },
    ]);
  });

  it("hai câu đếm đúng design: tờ khai chưa gán toàn bảng và MST lạ không có giai đoạn", async () => {
    const pool = createFullPool();
    await new PostgresMstPeriodsReader(pool).readOverviewInputs();

    const unassignedSql = pool.query.mock.calls.map((call) => call[0]).find((sql) => sql.includes("SELECT count(*)::int AS count"));
    expect(unassignedSql).toContain("FROM declarations d");
    expect(unassignedSql).toContain("d.deleted_at IS NULL");
    expect(unassignedSql).toContain("COALESCE(d.staff_name_snapshot, '') = ''");

    const unknownSql = pool.query.mock.calls.map((call) => call[0]).find((sql) => sql.includes("count(DISTINCT d.tax_code)"));
    expect(unknownSql).toContain("NOT EXISTS");
    expect(unknownSql).toContain("mst_assignments");
  });

  it("tổng số câu query cố định (6), không phụ thuộc số MST", async () => {
    const manyPeriods = Array.from({ length: 50 }, (_, index) => ({
      ...PERIOD_ROW,
      id: `row-${index}`,
      mst: `01000000${`${index}`.padStart(2, "0")}`,
    }));
    const pool = createFullPool({ periods: manyPeriods });
    await new PostgresMstPeriodsReader(pool).readOverviewInputs();

    expect(pool.query).toHaveBeenCalledTimes(6);
  });

  it("lỗi query: ghi log rồi ném lại (không trả dữ liệu giả)", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const pool = { query: vi.fn(async () => { throw new Error("connection refused"); }) };

    await expect(new PostgresMstPeriodsReader(pool).readOverviewInputs()).rejects.toThrow("connection refused");
    expect(errorSpy).toHaveBeenCalledWith("[mst-assignments] overview read failed", "connection refused");
    errorSpy.mockRestore();
  });
});
