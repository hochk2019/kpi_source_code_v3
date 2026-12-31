import { describe, expect, it, vi } from "vitest";

import { PostgresDeclarationAsyncReader } from "../../server-v4/src/modules/declarations/postgresDeclarationAsyncReader.ts";
import { LEGACY_BUSINESS_HOT_PATH_KEYS } from "../../server-v4/src/persistence/businessSnapshotReader.ts";

describe("server-v4 postgres declaration async reader", () => {
  it("ECUS tra cả nhật ký xóa vĩnh viễn theo số tờ khai, dừng nếu không đọc được", async () => {
    const pool = { query: vi.fn().mockResolvedValueOnce({ rows: [{ key: "10512345678_1" }] }).mockRejectedValueOnce(new Error("db down")) };
    const reader = new PostgresDeclarationAsyncReader({}, pool);
    expect(await reader.readDeletedDeclarationKeys(["10512345678_"], true)).toEqual(["10512345678_1"]);
    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain("delete.hard");
    expect(sql).toContain("deleted_at IS NOT NULL");
    expect(params).toEqual([["10512345678"]]);
    await expect(reader.readDeletedDeclarationKeys(["10512345678_"], true)).rejects.toThrow("db down");
  });

  it("Excel tra tờ xóa mềm theo số gốc ở mọi nhánh và dừng nếu kho dữ liệu lỗi", async () => {
    const pool = { query: vi.fn(async () => ({ rows: [{ key: "10512345678_1" }] })) };
    const reader = new PostgresDeclarationAsyncReader({ readDeclarationRows: async () => [] }, pool);
    expect(await reader.readDeletedDeclarationKeys(["10512345678_1", "10512345678_1", "10512345679_1"])).toEqual(["10512345678_1"]);
    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain("deleted_at IS NOT NULL");
    expect(sql).not.toContain("delete.hard");
    expect(params).toEqual([["10512345678", "10512345679"]]);
    expect(await reader.readDeletedDeclarationKeys([])).toEqual([]);
    expect(pool.query).toHaveBeenCalledTimes(1);

    const failing = new PostgresDeclarationAsyncReader({ readDeclarationRows: async () => [] }, { query: vi.fn(async () => { throw new Error("db down"); }) });
    await expect(failing.readDeletedDeclarationKeys(["10512345678_1"])).rejects.toThrow("db down");
  });

  it("reads canonical declarations rows from postgres before falling back to typed snapshots", async () => {
    const fallbackReader = createFallbackReader([{ so_tk: "BLOB-TK" }]);
    const pool = {
      query: vi.fn(async () => ({
        rows: [
          {
            declaration_id: "decl-1",
            declaration_no: "00000012345",
            declaration_no_raw: "12345ABC",
            branch_code: "Chi nhanh A",
            declared_at: "2026-02-14",
            tax_code: "0101234567-1",
            company_name: "Cong ty A",
            customs_type_code: "A11",
            item_count: 3,
            license_count: 2,
            staff_name_snapshot: "Lan",
            team_name_snapshot: "Blue Team",
            agency_text: "Agency A",
            is_export: false,
            co_line_count: 1,
            license_codes: ["GP01"],
            license_source_codes: ["GP01", "ZN02"],
            license_excluded_codes: ["ZN02"],
          },
        ],
      })),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool, {
      sourceKind: "dual-write",
    });

    await expect(reader.readDeclarationRows()).resolves.toEqual([
      {
        declaration_id: "decl-1",
        declaration_no: "00000012345",
        so_tk: "00000012345",
        declaration_no_raw: "12345ABC",
        so_tk_full: "12345ABC",
        branch_code: "Chi nhanh A",
        branch: "Chi nhanh A",
        nhanh: "Chi nhanh A",
        declared_at: "2026-02-14",
        date: "2026-02-14",
        tax_code: "0101234567-1",
        mst: "0101234567-1",
        company_name: "Cong ty A",
        cong_ty: "Cong ty A",
        customs_type_code: "A11",
        ma_loai_hinh: "A11",
        loai_hinh: "A11",
        item_count: 3,
        num_items: 3,
        muc_hang: 3,
        license_count: 2,
        licenses: 2,
        so_luong_gp: 2,
        staff_name_snapshot: "Lan",
        nhan_vien: "Lan",
        team_name_snapshot: "Blue Team",
        team: "Blue Team",
        agency_text: "Agency A",
        agency: "Agency A",
        dai_ly: "Agency A",
        is_export: false,
        isExport: false,
        co_line_count: 1,
        has_co: true,
        reviewed: false,
        reviewed_at: "",
        reviewed_by: "",
        licenseCodes: ["GP01"],
        licenseSourceCodes: ["GP01", "ZN02"],
        licenseExcludedCodes: ["ZN02"],
        licenseRuleStamp: "",
        licenseReconciledAt: "",
        licenseReconciled: false,
        customs_office_code: "",
        customs_channel: "",
        ma_hq: "",
        customs_office_name: "",
        ten_hq: "",
      },
    ]);
    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(fallbackReader.readDeclarationRows).not.toHaveBeenCalled();
  });

  it("maps a stamped licence reconcile row to licenseRuleStamp and licenseReconciled", async () => {
    const fallbackReader = createFallbackReader([]);
    const pool = {
      query: vi.fn(async () => ({
        rows: [
          {
            declaration_id: "decl-stamped",
            declaration_no: "00000012346",
            branch_code: "",
            license_rule_stamp: "r@1",
            license_reconciled_at: "2026-12-01T03:00:00+00:00",
          },
          {
            declaration_id: "decl-null",
            declaration_no: "00000012347",
            branch_code: "",
            license_rule_stamp: null,
            license_reconciled_at: null,
          },
        ],
      })),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool);

    const rows = await reader.readDeclarationRows();

    expect(rows[0].licenseRuleStamp).toBe("r@1");
    expect(rows[0].licenseReconciledAt).toBe("2026-12-01T03:00:00+00:00");
    expect(rows[0].licenseReconciled).toBe(true);
    expect(rows[1].licenseRuleStamp).toBe("");
    expect(rows[1].licenseReconciledAt).toBe("");
    expect(rows[1].licenseReconciled).toBe(false);
  });

  it("falls back to the compatibility reader when canonical declarations are not materialized yet", async () => {
    const fallbackRows = [{ so_tk: "FALLBACK-TK", nhanh: "Fallback Branch", mst: "0999999999" }];
    const fallbackReader = createFallbackReader(fallbackRows);
    const pool = {
      query: vi.fn().mockResolvedValueOnce({ rows: [] }),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool);

    await expect(reader.readDeclarationRows()).resolves.toEqual(fallbackRows);
    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(fallbackReader.readDeclarationRows).toHaveBeenCalledTimes(1);
  });

  it("falls back to the SQLite compatibility reader when the postgres queries fail", async () => {
    const fallbackRows = [{ so_tk: "FALLBACK-TK", nhanh: "Fallback Branch", mst: "0999999999" }];
    const fallbackReader = createFallbackReader(fallbackRows);
    const pool = {
      query: vi.fn(async () => {
        throw new Error("postgres unavailable");
      }),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool);

    await expect(reader.readDeclarationRows()).resolves.toEqual(fallbackRows);
    expect(fallbackReader.readDeclarationRows).toHaveBeenCalledTimes(1);
  });

  it("reads rows by 11-digit numbers with a parameterized declaration_no filter in batches of 500", async () => {
    const fallbackReader = createFallbackReader([]);
    const pool = {
      query: vi.fn(async (_sql, params) => ({
        rows: params[0].slice(0, 1).map((declarationNo) => ({ declaration_no: declarationNo, branch_code: "" })),
      })),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool);
    const soTks = Array.from({ length: 501 }, (_, index) => String(10500000000 + index));

    const rows = await reader.readDeclarationRowsBySoTk(["", ...soTks, soTks[0]]);

    expect(pool.query).toHaveBeenCalledTimes(2);
    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain("WHERE d.deleted_at IS NULL AND d.declaration_no = ANY($1::text[])");
    expect(sql).not.toContain(soTks[0]);
    expect(params).toEqual([soTks.slice(0, 500)]);
    expect(pool.query.mock.calls[1][1]).toEqual([soTks.slice(500)]);
    expect(rows.map((row) => row.so_tk)).toEqual([soTks[0], soTks[500]]);
    expect(fallbackReader.readDeclarationRows).not.toHaveBeenCalled();
  });

  it("returns [] without querying when no number is requested", async () => {
    const pool = { query: vi.fn() };
    const reader = new PostgresDeclarationAsyncReader(createFallbackReader([]), pool);

    await expect(reader.readDeclarationRowsBySoTk(["", ""])).resolves.toEqual([]);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("falls back to a full read when the by-number query fails", async () => {
    const fallbackRows = [{ so_tk: "FALLBACK-TK" }];
    const fallbackReader = createFallbackReader(fallbackRows);
    const pool = {
      query: vi.fn(async () => {
        throw new Error("postgres unavailable");
      }),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool);

    await expect(reader.readDeclarationRowsBySoTk(["10512345678"])).resolves.toEqual(fallbackRows);
    expect(fallbackReader.readDeclarationRows).toHaveBeenCalledTimes(1);
  });

  it("relational-store: khoảng ngày trả 0 dòng Postgres thì trả [] và không đọc fallback", async () => {
    const fallbackRows = [{ so_tk: "LEGACY-ONLY", date: "2026-03-01" }];
    const fallbackReader = createFallbackReader(fallbackRows);
    const pool = {
      query: vi.fn(async (sql) => {
        expect(sql).toContain("declared_at >= $1::date AND d.declared_at <= $2::date");
        return { rows: [] };
      }),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool, {
      sourceKind: "relational-store",
    });

    await expect(reader.readDeclarationRowsInRange("2026-01-01", "2026-01-31")).resolves.toEqual([]);
    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(pool.query.mock.calls[0][1]).toEqual(["2026-01-01", "2026-01-31"]);
    expect(fallbackReader.readDeclarationRows).not.toHaveBeenCalled();
  });

  it("relational-store: khoảng ngày có dữ liệu Postgres thì chỉ một truy vấn phạm vi", async () => {
    const fallbackReader = createFallbackReader([{ so_tk: "SHOULD-NOT-READ" }]);
    const pool = {
      query: vi.fn(async () => ({
        rows: [{ declaration_no: "00000099999", branch_code: "1", declared_at: "2026-01-15" }],
      })),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool, {
      sourceKind: "relational-store",
    });

    const rows = await reader.readDeclarationRowsInRange("2026-01-01", "2026-01-31");
    expect(rows).toHaveLength(1);
    expect(rows[0].so_tk).toBe("00000099999");
    expect(rows[0].date).toBe("2026-01-15");
    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(fallbackReader.readDeclarationRows).not.toHaveBeenCalled();
  });

  it("dual-write: khoảng ngày Postgres rỗng vẫn đọc fallback và lọc theo ngày", async () => {
    const fallbackRows = [
      { so_tk: "IN-RANGE", date: "2026-02-10" },
      { so_tk: "OUT-RANGE", date: "2025-12-01" },
    ];
    const fallbackReader = createFallbackReader(fallbackRows);
    const pool = {
      query: vi
        .fn()
        .mockImplementationOnce(async (sql) => {
          expect(sql).toContain("declared_at >= $1::date");
          return { rows: [] };
        })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool, {
      sourceKind: "dual-write",
    });

    await expect(reader.readDeclarationRowsInRange("2026-02-01", "2026-02-28")).resolves.toEqual([
      { so_tk: "IN-RANGE", date: "2026-02-10" },
    ]);
    expect(pool.query).toHaveBeenCalledTimes(2);
    expect(fallbackReader.readDeclarationRows).toHaveBeenCalledTimes(1);
  });

  it("lỗi truy vấn khoảng ngày vẫn fallback đọc đầy đủ rồi lọc (dual-write mặc định)", async () => {
    const fallbackRows = [
      { so_tk: "KEEP", date: "2026-04-05" },
      { so_tk: "DROP", date: "2026-01-01" },
    ];
    const fallbackReader = createFallbackReader(fallbackRows);
    const pool = {
      query: vi.fn(async () => {
        throw new Error("range query failed");
      }),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool);

    await expect(reader.readDeclarationRowsInRange("2026-04-01", "2026-04-30")).resolves.toEqual([
      { so_tk: "KEEP", date: "2026-04-05" },
    ]);
    expect(fallbackReader.readDeclarationRows).toHaveBeenCalledTimes(1);
  });

  it("relational-store: lỗi truy vấn khoảng ngày vẫn fallback (tương thích)", async () => {
    const fallbackRows = [{ so_tk: "AFTER-ERROR", date: "2026-05-20" }];
    const fallbackReader = createFallbackReader(fallbackRows);
    const pool = {
      query: vi.fn(async () => {
        throw new Error("postgres down");
      }),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool, {
      sourceKind: "relational-store",
    });

    await expect(reader.readDeclarationRowsInRange("2026-05-01", "2026-05-31")).resolves.toEqual(fallbackRows);
    expect(fallbackReader.readDeclarationRows).toHaveBeenCalledTimes(1);
  });

  it("biên khoảng ngày: chỉ giữ dòng có date nằm trong [from, to] khi fallback", async () => {
    const fallbackRows = [
      { so_tk: "EDGE-LOW", date: "2026-06-01" },
      { so_tk: "EDGE-HIGH", date: "2026-06-30" },
      { so_tk: "BEFORE", date: "2026-05-31" },
    ];
    const fallbackReader = createFallbackReader(fallbackRows);
    const pool = {
      query: vi.fn().mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [] }),
    };
    const reader = new PostgresDeclarationAsyncReader(fallbackReader, pool, { sourceKind: "dual-write" });

    await expect(reader.readDeclarationRowsInRange("2026-06-01", "2026-06-30")).resolves.toEqual([
      { so_tk: "EDGE-LOW", date: "2026-06-01" },
      { so_tk: "EDGE-HIGH", date: "2026-06-30" },
    ]);
  });
});

function createFallbackReader(rows) {
  return {
    getSourceKind: () => "dual-write",
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ":memory:",
    readDeclarationRows: vi.fn(async () => rows),
  };
}
