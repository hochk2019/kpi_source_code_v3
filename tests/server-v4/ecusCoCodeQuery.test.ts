import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import mssql from 'mssql';

import {
  buildDefaultEcusQuery,
  DEFAULT_ECUS_QUERY,
} from '../../server-v4/src/modules/declarations/ecusSyncConfig.ts';

/** Chuỗi DEFAULT_ECUS_QUERY tại HEAD lô A (trước buildDefaultEcusQuery) — C3.1. */
const LOT_A_DEFAULT_ECUS_QUERY_AT_HEAD = [
  'WITH base AS (',
  '  SELECT',
  '    lp._DTokhaiMDID AS md_id,',
  '    CAST(lp.So_TK AS nvarchar(50)) AS so_tk,',
  '    CAST(lp.Ngay_DK AS date) AS ngay_dang_ky,',
  '    LTRIM(RTRIM(lp.Ma_LH)) AS loai_hinh,',
  '    LTRIM(RTRIM(lp.Ma_DN)) AS mst,',
  '    LTRIM(RTRIM(lp.TEN_DV)) AS cong_ty',
  '  FROM dbo.DTBLP AS lp',
  '  WHERE lp.Ngay_DK >= @from AND lp.Ngay_DK <= @to',
  '  UNION ALL',
  '  SELECT',
  '    md._DToKhaiMDID AS md_id,',
  '    CAST(md.SOTK AS nvarchar(50)) AS so_tk,',
  '    CAST(md.NGAY_DK AS date) AS ngay_dang_ky,',
  '    LTRIM(RTRIM(md.MA_LH)) AS loai_hinh,',
  '    LTRIM(RTRIM(md.MA_DV)) AS mst,',
  "    LTRIM(RTRIM(COALESCE(NULLIF(md.[_Ten_DV_L1], ''), NULLIF(md.[_Ten_DV_L2], ''), NULLIF(md.[_Ten_DV_L3], ''), NULLIF(md.TEN_HQ, ''), md.MA_DV))) AS cong_ty",
  '  FROM dbo.DTOKHAIMD AS md',
  '  LEFT HASH JOIN (SELECT DISTINCT lp2._DTokhaiMDID AS md_id FROM dbo.DTBLP AS lp2) AS lpx ON lpx.md_id = md._DToKhaiMDID',
  '  WHERE md.NGAY_DK >= @from AND md.NGAY_DK <= @to',
  '    AND lpx.md_id IS NULL',
  '), item_agg AS (',
  '  SELECT',
  '    h._DToKhaiMDID AS md_id,',
  '    COUNT(*) AS muc_hang,',
  "    SUM(CASE WHEN LEFT(UPPER(LTRIM(RTRIM(CAST(h.TS_XNK_MA_BT AS nvarchar(10))))), 3) LIKE 'B%'",
  "              AND LEFT(UPPER(LTRIM(RTRIM(CAST(h.TS_XNK_MA_BT AS nvarchar(10))))), 3) NOT IN ('B01', 'B02', 'B03', 'B30')",
  '             THEN 1 ELSE 0 END) AS co_count_num',
  '  FROM (SELECT DISTINCT b.md_id FROM base AS b) AS ids',
  '  INNER HASH JOIN dbo.DHANGMDDK AS h ON h._DToKhaiMDID = ids.md_id',
  '  GROUP BY h._DToKhaiMDID',
  ')',
  'SELECT',
  '  src.so_tk,',
  '  src.ngay_dang_ky,',
  '  src.loai_hinh,',
  '  src.mst,',
  "  LTRIM(RTRIM(COALESCE(src.cong_ty, NULLIF(md.[_Ten_DV_L1], ''), NULLIF(md.[_Ten_DV_L2], ''), NULLIF(md.[_Ten_DV_L3], ''), NULLIF(md.TEN_HQ, ''), md.MA_DV))) AS cong_ty,",
  '  ISNULL(items.muc_hang, 0) AS muc_hang,',
  '  ISNULL(licenses.license_count, 0) AS license_count,',
  "  ISNULL(licenses.license_codes, N'') AS license_codes,",
  '  ISNULL(items.co_count_num, 0) AS co_count_num,',
  '  ISNULL(LTRIM(RTRIM(md.MA_HQ)), N\'\') AS ma_hq,',
  '  ISNULL(LTRIM(RTRIM(md.TEN_HQ)), N\'\') AS ten_hq',
  'FROM base AS src',
  'LEFT JOIN dbo.DTOKHAIMD AS md ON md._DToKhaiMDID = src.md_id',
  'LEFT HASH JOIN dbo.DTOKHAIMD_VNACCS2 AS md2 ON md2._DToKhaiMDID = src.md_id',
  'LEFT HASH JOIN item_agg AS items ON items.md_id = src.md_id',
  'OUTER APPLY (',
  '  SELECT',
  '    COUNT(*) AS license_count,',
  '    STUFF((',
  "      SELECT ',' + codes2.code",
  '      FROM (',
  '        SELECT DISTINCT LTRIM(RTRIM(code)) AS code',
  '        FROM (',
  '          SELECT md.MA_GP AS code',
  '          UNION ALL SELECT md2.MA_GP2',
  '          UNION ALL SELECT md2.MA_GP3',
  '          UNION ALL SELECT md2.MA_GP4',
  '          UNION ALL SELECT md2.MA_GP5',
  '        ) AS raw_codes2',
  "        WHERE LTRIM(RTRIM(code)) <> ''",
  '      ) AS codes2',
  "      FOR XML PATH(''), TYPE",
  "    ).value('.', 'nvarchar(max)'), 1, 1, '') AS license_codes",
  '  FROM (',
  '    SELECT DISTINCT LTRIM(RTRIM(code)) AS code',
  '    FROM (',
  '      SELECT md.MA_GP AS code',
  '      UNION ALL SELECT md2.MA_GP2',
  '      UNION ALL SELECT md2.MA_GP3',
  '      UNION ALL SELECT md2.MA_GP4',
  '      UNION ALL SELECT md2.MA_GP5',
  '    ) AS raw_codes',
  "    WHERE LTRIM(RTRIM(code)) <> ''",
  '  ) AS codes',
  ') AS licenses',
  'ORDER BY src.ngay_dang_ky, src.so_tk',
].join('\n');

function expectSingleOrderBy(sql: string): void {
  expect(sql.match(/ORDER BY/g)?.length).toBe(1);
  expect(sql.trimEnd().endsWith('ORDER BY src.ngay_dang_ky, src.so_tk')).toBe(true);
}

const connectionPools: Array<{ config: { server?: string; requestTimeout?: number } }> = [];
const queryCalls: string[] = [];
const OriginalConnectionPool = mssql.ConnectionPool;

class MockConnectionPool {
  config: { server?: string; requestTimeout?: number };

  connected = false;

  constructor(config: { server?: string; requestTimeout?: number }) {
    this.config = config;
    connectionPools.push(this);
  }

  connect = async () => {
    this.connected = true;
    return this;
  };

  close = async () => {
    this.connected = false;
  };

  request = () => ({
    timeout: undefined as number | undefined,
    input() {
      return this;
    },
    query: async (statement: string) => {
      queryCalls.push(statement);
      return { recordset: [] };
    },
  });
}

vi.mock('../../apps/ecus-bridge/src/bridgeSecureCredentials.js', () => ({
  getSecureSqlCredentials: () => ({
    server: `${process.env.ECUS_SQL_SERVER ?? ''}`.trim(),
    database: `${process.env.ECUS_SQL_DATABASE ?? ''}`.trim(),
    user: `${process.env.ECUS_SQL_USER ?? ''}`.trim(),
    password: process.env.ECUS_SQL_PASSWORD ?? '',
  }),
  resetSecureSqlCredentialCache: () => {},
}));

const RANGE = { from: '2026-12-01', to: '2026-12-01' };

describe('buildDefaultEcusQuery (C3)', () => {
  it('C3.1 null === DEFAULT_ECUS_QUERY (đã có phan_luong sau lô I)', () => {
    expect(buildDefaultEcusQuery(null)).toBe(DEFAULT_ECUS_QUERY);
    expect(DEFAULT_ECUS_QUERY).toContain('phan_luong');
    expect(DEFAULT_ECUS_QUERY).not.toBe(LOT_A_DEFAULT_ECUS_QUERY_AT_HEAD);
    expectSingleOrderBy(buildDefaultEcusQuery(null));
  });

  it('C3.2 blacklist b01 và B30 — NOT IN và vẫn LIKE B%', () => {
    const sql = buildDefaultEcusQuery({ blacklist: ['b01', ' B30 '] });
    expect(sql).toContain("NOT IN ('B01', 'B30')");
    expect(sql).toContain("LIKE 'B%'");
    expectSingleOrderBy(sql);
  });

  it('C3.3 whitelist B05 B18 — IN và không LIKE B%', () => {
    const sql = buildDefaultEcusQuery({
      whitelist: ['B05', 'B18'],
      blacklist: ['B01'],
    });
    expect(sql).toContain("IN ('B05', 'B18')");
    expect(sql).not.toContain("LIKE 'B%'");
    expectSingleOrderBy(sql);
  });

  it('C3.4 whitelist có mã thì bỏ qua blacklist — không NOT IN', () => {
    const sql = buildDefaultEcusQuery({
      whitelist: ['B05', 'B01'],
      blacklist: ['B01'],
    });
    expect(sql).toContain("IN ('B05', 'B01')");
    expect(sql).not.toContain('NOT IN');
    expectSingleOrderBy(sql);
  });

  it('C3.5 chuẩn hóa whitelist — IN B05 B18, bỏ trùng', () => {
    const sql = buildDefaultEcusQuery({ whitelist: ['b-05', ' b18 ', 'B05'] });
    expect(sql).toContain("IN ('B05', 'B18')");
    expectSingleOrderBy(sql);
  });

  it('C3.6 blacklist lọc injection và mã không hợp lệ', () => {
    const sql = buildDefaultEcusQuery({
      blacklist: ["B01'); DROP TABLE x;--", 'B0', 'b5x', '12', ''],
    });
    expect(sql).toContain("NOT IN ('B01', 'B0', 'B5X', '12')");
    expect(sql.toUpperCase()).not.toContain('DROP');
    expectSingleOrderBy(sql);
  });

  it('C3.7 whitelist B0512 — IN chỉ ba ký tự B05', () => {
    const sql = buildDefaultEcusQuery({ whitelist: ['B0512'] });
    expect(sql).toContain("IN ('B05')");
    expectSingleOrderBy(sql);
  });

  it('C3.11 các biến thể trên vẫn một ORDER BY cuối', () => {
    const variants = [
      buildDefaultEcusQuery(null),
      buildDefaultEcusQuery({ blacklist: ['B01'] }),
      buildDefaultEcusQuery({ whitelist: ['B05'] }),
    ];
    for (const sql of variants) {
      expectSingleOrderBy(sql);
    }
  });
});

describe('runner áp mã C/O vào truy vấn mặc định (C3)', () => {
  beforeEach(() => {
    connectionPools.length = 0;
    queryCalls.length = 0;
    (mssql as { ConnectionPool: unknown }).ConnectionPool = MockConnectionPool;
  });

  afterEach(() => {
    (mssql as { ConnectionPool: unknown }).ConnectionPool = OriginalConnectionPool;
  });

  it('C3.8 config query mặc định và loadCoCodes blacklist B01 — SQL có NOT IN (B01)', async () => {
    const { createDefaultCoDiscrepancyRunner } = await import(
      '../../server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts'
    );
    const runner = createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig: async () =>
        ({
          connection: { server: 'SRV-A', database: 'ECUS5VNACCS', requestTimeout: 120 },
          query: DEFAULT_ECUS_QUERY,
        }) as never,
      loadCoCodes: async () => ({ blacklist: ['B01'] }) as never,
    });

    await runner.fetch(RANGE);

    const executed = queryCalls.at(-1) ?? '';
    expect(executed).toContain("NOT IN ('B01')");
    expect(executed).not.toContain("NOT IN ('B01', 'B02', 'B03', 'B30')");
  });

  it('C3.9 truy vấn tùy biến — giữ nguyên, không gọi buildDefaultEcusQuery', async () => {
    const configMod = await import('../../server-v4/src/modules/declarations/ecusSyncConfig.ts');
    const buildSpy = vi.spyOn(configMod, 'buildDefaultEcusQuery');
    const customQuery = 'SELECT 1 AS so_tk WHERE d >= @from AND d <= @to ORDER BY d';
    const { createDefaultCoDiscrepancyRunner } = await import(
      '../../server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts'
    );
    const runner = createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig: async () =>
        ({
          connection: { server: 'SRV-A', database: 'ECUS5VNACCS', requestTimeout: 120 },
          query: customQuery,
        }) as never,
      loadCoCodes: async () => ({ blacklist: ['B01'] }) as never,
    });

    await runner.fetch(RANGE);

    expect(buildSpy).not.toHaveBeenCalled();
    expect(queryCalls.at(-1)).toBe(customQuery);
    buildSpy.mockRestore();
  });
});

describe('updateCoCodeConfig (C3)', () => {
  it('C3.10 thành công gọi onSourceChanged một lần', async () => {
    const { createNoopDeclarationsStore } = await import(
      '../../server-v4/src/modules/declarations/noopDeclarationsStore.ts'
    );
    const { DeclarationsCoMonitoringService } = await import(
      '../../server-v4/src/modules/declarations/declarationsCoMonitoringService.ts'
    );
    const { MANAGER_ROLE, getPermissionTemplate } = await import('../../packages/domain/src/accountRoles.js');

    const base = createNoopDeclarationsStore();
    const store = {
      ...base,
      async writeCoCodeConfig(config: Awaited<ReturnType<typeof base.readCoCodeConfig>>) {
        return structuredClone(config)!;
      },
    };
    const onSourceChanged = vi.fn();
    const service = new DeclarationsCoMonitoringService(store, { onSourceChanged });
    const actor = {
      username: 'manager',
      role: MANAGER_ROLE,
      permissions: getPermissionTemplate(MANAGER_ROLE),
    };

    await service.updateCoCodeConfig(actor as never, { blacklist: ['B01', 'B02'] });

    expect(onSourceChanged).toHaveBeenCalledTimes(1);
  });
});