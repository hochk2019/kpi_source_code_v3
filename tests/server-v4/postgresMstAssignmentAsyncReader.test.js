import { describe, expect, it, vi } from "vitest";

import { LEGACY_BUSINESS_HOT_PATH_KEYS } from "../../server-v4/src/persistence/businessSnapshotReader.ts";
import { PostgresMstAssignmentAsyncReader } from "../../server-v4/src/modules/mst-assignments/postgresMstAssignmentAsyncReader.ts";

describe("server-v4 postgres MST assignment async reader", () => {
  it("maps relational assignment rows onto the legacy-compatible snapshot shape", async () => {
    const fallbackReader = createFallbackReader([
      { mst: "0999999999", company: "Blob Co", person_import: "Blob User", team: "Blob Team" },
    ]);
    const pool = {
      query: vi.fn(async () => ({
        rows: [
          {
            mst: "0101234567",
            company: " Cong ty A ",
            person_import: " Minh ",
            person_export: " Bao ",
            team: " Blue Team ",
            effective_from: "2026-02-01",
            effective_to: "",
            status: " assigned ",
          },
        ],
      })),
    };
    const reader = new PostgresMstAssignmentAsyncReader(fallbackReader, pool, {
      sourceKind: "dual-write",
    });

    await expect(reader.readMstAssignmentRows()).resolves.toEqual([
      {
        mst: "0101234567",
        company: "Cong ty A",
        person_import: "Minh",
        person_export: "Bao",
        team: "Blue Team",
        effective_from: "2026-02-01",
        effective_to: "",
        status: "assigned",
      },
    ]);
    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(fallbackReader.readMstAssignmentRows).not.toHaveBeenCalled();
  });

  it("falls back to the SQLite compatibility reader when the relational query fails", async () => {
    const fallbackRows = [
      {
        mst: "0101234567",
        company: "Cong ty A",
        person_import: "Lan",
        person_export: "",
        team: "Blue Team",
        effective_from: "2026-01-01",
        effective_to: "",
        status: "assigned",
      },
    ];
    const fallbackReader = createFallbackReader(fallbackRows);
    const pool = {
      query: vi.fn(async () => {
        throw new Error("connection refused");
      }),
    };
    const reader = new PostgresMstAssignmentAsyncReader(fallbackReader, pool, {
      sourceKind: "dual-write",
    });

    await expect(reader.readMstAssignmentRows()).resolves.toEqual(fallbackRows);
    expect(fallbackReader.readMstAssignmentRows).toHaveBeenCalledTimes(1);
  });
});

function createFallbackReader(rows) {
  return {
    getSourceKind: () => "dual-write",
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ":memory:",
    readMstAssignmentRows: vi.fn(async () => rows),
  };
}

// v4-save-paths 8.10: ngày hết hiệu lực không lệch +1, tên rơi về cột tên đã lưu, đọc lịch sử từ bảng sự kiện.
describe("server-v4 postgres MST assignment async reader (v4-save-paths 8.10)", () => {
  const EVENT = {
    id: "7",
    tax_code: "0101234567",
    event_type: "update",
    payload: { field: "person_import", from: "A", to: "B", rowKey: "0101234567__2026-01-01__", mst: "0101234567" },
    actor_username: "admin",
    occurred_at: new Date("2026-11-24T03:10:00.000Z"),
  };

  it("câu đọc dùng ngày kết thúc đóng và tên đã lưu khi nhân viên không còn trong Tổ đội", async () => {
    const pool = { query: vi.fn(async () => ({ rows: [] })) };
    await new PostgresMstAssignmentAsyncReader(createFallbackReader([]), pool).readMstAssignmentRows();
    const sql = pool.query.mock.calls[0][0];
    expect(sql).toContain("upper(ma.valid_during) - 1");
    expect(sql).toContain("ma.person_import_name");
    expect(sql).toContain("ma.person_export_name");
    expect(sql).toContain("ma.team_name");
  });

  it("lỗi khi đọc dòng gán: ghi log rồi mới rơi về bộ đọc dự phòng", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const pool = { query: vi.fn(async () => { throw new Error("connection refused"); }) };
    await new PostgresMstAssignmentAsyncReader(createFallbackReader([]), pool).readMstAssignmentRows();
    expect(errorSpy).toHaveBeenCalledWith("[mst-assignments] relational read failed", "connection refused");
    errorSpy.mockRestore();
  });

  it("readHistoryEntries trả mục lịch sử dạng mst_history_v1, mặc định 500 mục mới nhất", async () => {
    const pool = { query: vi.fn(async () => ({ rows: [EVENT] })) };
    const reader = new PostgresMstAssignmentAsyncReader(createFallbackReader([]), pool);

    await expect(reader.readHistoryEntries()).resolves.toEqual([
      {
        id: "mst-evt-7", mst: "0101234567", field: "person_import", from: "A", to: "B", actor: "admin",
        timestamp: "2026-11-24T03:10:00.000Z", rowKey: "0101234567__2026-01-01__", type: "update",
      },
    ]);
    expect(pool.query.mock.calls[0][0]).toContain("FROM mst_assignment_events");
    expect(pool.query.mock.calls[0][0]).toContain("ORDER BY occurred_at DESC, id DESC");
    expect(pool.query.mock.calls[0][1]).toEqual([500]);
    await reader.readHistoryEntries(20);
    expect(pool.query.mock.calls[1][1]).toEqual([20]);
  });

  it("readHistoryEntries lỗi: trả danh sách rỗng và ghi log", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const pool = { query: vi.fn(async () => { throw new Error("boom"); }) };
    await expect(new PostgresMstAssignmentAsyncReader(createFallbackReader([]), pool).readHistoryEntries()).resolves.toEqual([]);
    expect(errorSpy).toHaveBeenCalledWith("[mst-assignments] history read failed", "boom");
    errorSpy.mockRestore();
  });

  // mst-assignment-periods A4 (design 4.3): lịch sử của một MST lọc ngay trong SQL, cùng phép chiếu mst_history_v1.
  it("readHistoryEntriesForTaxCode lọc theo MST trong SQL và chiếu giống readHistoryEntries", async () => {
    const pool = { query: vi.fn(async () => ({ rows: [EVENT] })) };
    const reader = new PostgresMstAssignmentAsyncReader(createFallbackReader([]), pool);

    await expect(reader.readHistoryEntriesForTaxCode("0999000011", 120)).resolves.toEqual([
      {
        id: "mst-evt-7", mst: "0101234567", field: "person_import", from: "A", to: "B", actor: "admin",
        timestamp: "2026-11-24T03:10:00.000Z", rowKey: "0101234567__2026-01-01__", type: "update",
      },
    ]);
    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain("WHERE tax_code = $1");
    expect(sql).toContain("ORDER BY occurred_at DESC, id DESC");
    expect(sql).toContain("LIMIT $2");
    expect(params).toEqual(["0999000011", 120]);
  });

  it("readHistoryEntriesForTaxCode lỗi: trả danh sách rỗng và ghi log", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const pool = { query: vi.fn(async () => { throw new Error("boom"); }) };
    await expect(new PostgresMstAssignmentAsyncReader(createFallbackReader([]), pool).readHistoryEntriesForTaxCode("0999000011")).resolves.toEqual([]);
    expect(errorSpy).toHaveBeenCalledWith("[mst-assignments] history read failed", "boom");
    errorSpy.mockRestore();
  });
});
