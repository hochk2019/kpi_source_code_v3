import { describe, expect, it, vi } from "vitest";

import { buildRuleCollection, PostgresKpiRulesAsyncReader } from "../../server-v4/src/modules/kpi-rules/postgresKpiRulesAsyncReader.ts";
import { LEGACY_BUSINESS_HOT_PATH_KEYS } from "../../server-v4/src/persistence/businessSnapshotReader.ts";

describe("server-v4 postgres KPI rules async reader", () => {
  it("reads KPI rule sets from postgres before falling back to SQLite compatibility", async () => {
    const fallbackReader = createFallbackReader({
      version: 2,
      activeId: "blob-kpi",
      sets: [{ id: "blob-kpi", name: "Blob KPI", groups: {} }],
    });
    const setRows = [
      {
        id: "rule-1",
        name: "Rule 1",
        rules_jsonb: JSON.stringify({
          description: "First rule",
          groups: {
            group1: {
              key: "group1",
              title: "Nhom 1",
              codes: ["A11"],
            },
          },
        }),
        is_active: false,
        created_at: "2026-03-01T00:00:00.000Z",
        activated_at: null,
      },
      {
        id: "rule-2",
        name: "Rule 2",
        rules_jsonb: {
          description: "Second rule",
          groups: {
            group2: {
              key: "group2",
              title: "Nhom 2",
              codes: ["B11"],
            },
          },
        },
        is_active: true,
        created_at: "2026-03-05T00:00:00.000Z",
        activated_at: "2026-03-06T00:00:00.000Z",
      },
    ];
    // date-effective A2: bộ đọc trả kèm lịch áp dụng từ kpi_rule_timeline.
    const timelineRows = [
      {
        id: "7",
        effective_from: null,
        rule_key: "rule-2",
        rule_version: 4,
        rule_name: "Rule 2",
        snapshot: { id: "rule-2", name: "Rule 2" },
        action: "baseline",
        actor_username: "admin",
        saved_at: new Date("2026-12-01T02:00:00.000Z"),
      },
    ];
    const pool = {
      query: vi.fn(async (sql) => ({
        rows: /kpi_rule_timeline/.test(sql) ? timelineRows : setRows,
      })),
    };
    const reader = new PostgresKpiRulesAsyncReader(fallbackReader, pool, {
      sourceKind: "dual-write",
    });

    await expect(reader.readRuleCollection()).resolves.toEqual({
      version: 2,
      activeId: "rule-2",
      sets: [
        expect.objectContaining({
          id: "rule-1",
          name: "Rule 1",
          groups: expect.objectContaining({
            group1: expect.objectContaining({
              codes: ["A11"],
            }),
          }),
        }),
        expect.objectContaining({
          id: "rule-2",
          name: "Rule 2",
          // đổi có chủ đích: v4-save-paths 6.3 (ngày kích hoạt không phải ngày áp dụng; bộ không có applyFrom trả rỗng)
          applyFrom: "",
          groups: expect.objectContaining({
            group2: expect.objectContaining({
              codes: ["B11"],
            }),
          }),
        }),
      ],
      timeline: [
        expect.objectContaining({
          id: "7",
          effectiveFrom: null,
          ruleSetId: "rule-2",
          action: "baseline",
          actor: "admin",
        }),
      ],
    });
    expect(pool.query).toHaveBeenCalledTimes(2);
    expect(fallbackReader.readRuleCollection).not.toHaveBeenCalled();
  });

  it("falls back to the SQLite compatibility reader when the postgres query fails", async () => {
    const fallbackCollection = {
      version: 2,
      activeId: "fallback-kpi",
      sets: [{ id: "fallback-kpi", name: "Fallback KPI", groups: {} }],
    };
    const fallbackReader = createFallbackReader(fallbackCollection);
    const pool = {
      query: vi.fn(async () => {
        throw new Error("postgres unavailable");
      }),
    };
    const reader = new PostgresKpiRulesAsyncReader(fallbackReader, pool);

    await expect(reader.readRuleCollection()).resolves.toEqual(fallbackCollection);
    expect(fallbackReader.readRuleCollection).toHaveBeenCalledTimes(1);
  });
});

function createFallbackReader(collection) {
  return {
    getSourceKind: () => "dual-write",
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ":memory:",
    readRuleCollection: vi.fn(async () => collection),
  };
}

describe("server-v4 postgres KPI rules async reader (v4-save-paths 6.3)", () => {
  const row = (applyFrom, extra = {}) => ({
    id: "00000000-0000-0000-0000-000000000001", name: "Rule v2", is_active: true,
    created_at: "2026-11-01T00:00:00.000Z", activated_at: "2026-11-03T00:00:00.000Z",
    rules_jsonb: { id: "rule-v2", name: "Rule v2", version: 4, groups: {}, ...(applyFrom === undefined ? {} : { applyFrom }) },
    ...extra,
  });

  it.each([
    ["2099-12-31", "2099-12-31"],
    ["2099-12-31T00:00:00.000Z", "2099-12-31"],
    ["", ""],
    [undefined, ""],
    ["abc", ""],
  ])("applyFrom %o trả %o (phần ngày, không lệch múi giờ)", (stored, expected) => {
    expect(buildRuleCollection([row(stored)]).sets[0].applyFrom).toBe(expected);
  });

  it("mã bộ ưu tiên rule_key, giữ phiên bản và nội dung nguyên văn", () => {
    const collection = buildRuleCollection([
      row("2099-12-31", { rule_key: "rule-key", rules_jsonb: { name: "Rule v2", version: 4, groups: { g: { tiers: [{ from: 1, to: 5, add: 2 }] } } } }),
    ]);
    expect(collection).toMatchObject({ version: 2, activeId: "rule-key" });
    expect(collection.sets[0]).toMatchObject({ id: "rule-key", version: 4, groups: { g: { tiers: [{ from: 1, to: 5, add: 2 }] } } });
    expect(buildRuleCollection([])).toBeNull();
  });

  it("ghi log khi đọc PostgreSQL lỗi rồi mới dùng nguồn dự phòng", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const fallback = {
        getSourceKind: () => "sqlite-compat", getHotPathKeys: () => [], getLegacyDbFile: () => null,
        readRuleCollection: vi.fn(async () => ({ version: 2, activeId: "x", sets: [] })),
      };
      const pool = { query: vi.fn(async () => { throw new Error("pg down"); }) };
      await new PostgresKpiRulesAsyncReader(fallback, pool).readRuleCollection();
      expect(errorSpy).toHaveBeenCalledWith("[kpi-rules] read failed", "pg down");
    } finally {
      errorSpy.mockRestore();
    }
  });
});
