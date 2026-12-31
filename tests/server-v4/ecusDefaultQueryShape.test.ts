import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ECUS_QUERY,
  DEFAULT_ECUS_QUERY_BEFORE_CUSTOMS_CHANNEL,
  isLegacyDefaultEcusQuery,
  buildDefaultEcusQuery,
  normalizeEcusSyncConfig,
} from '../../server-v4/src/modules/declarations/ecusSyncConfig.ts';

/** Truy vấn mặc định đã lưu tại HEAD (trước S1). */
const LEGACY_DEFAULT_ECUS_QUERY_AT_HEAD = [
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
  '  WHERE md.NGAY_DK >= @from AND md.NGAY_DK <= @to',
  '    AND NOT EXISTS (SELECT 1 FROM dbo.DTBLP AS lp WHERE lp._DTokhaiMDID = md._DToKhaiMDID)',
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
  '  ISNULL(co_counts.co_count_num, 0) AS co_count_num,',
  '  ISNULL(LTRIM(RTRIM(md.MA_HQ)), N\'\') AS ma_hq,',
  '  ISNULL(LTRIM(RTRIM(md.TEN_HQ)), N\'\') AS ten_hq',
  'FROM base AS src',
  'LEFT JOIN dbo.DTOKHAIMD AS md ON md._DToKhaiMDID = src.md_id',
  'LEFT JOIN dbo.DTOKHAIMD_VNACCS2 AS md2 ON md2._DToKhaiMDID = src.md_id',
  'OUTER APPLY (',
  '  SELECT COUNT(*) AS muc_hang',
  '  FROM dbo.DHANGMDDK AS h',
  '  WHERE h._DToKhaiMDID = src.md_id',
  ') AS items',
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
  'OUTER APPLY (',
  '  SELECT COUNT(*) AS co_count_num',
  '  FROM dbo.DHANGMDDK AS h2',
  '  WHERE h2._DToKhaiMDID = src.md_id',
  "    AND LEFT(UPPER(LTRIM(RTRIM(CAST(h2.TS_XNK_MA_BT AS nvarchar(10))))), 3) LIKE 'B%'",
  "    AND LEFT(UPPER(LTRIM(RTRIM(CAST(h2.TS_XNK_MA_BT AS nvarchar(10))))), 3) NOT IN ('B01', 'B02', 'B03', 'B30')",
  ') AS co_counts',
  'ORDER BY src.ngay_dang_ky, src.so_tk',
].join('\n');

const EXPECTED_ALIASES = [
  'ecus_source_id',
  'so_tk',
  'ngay_dang_ky',
  'loai_hinh',
  'mst',
  'cong_ty',
  'muc_hang',
  'license_count',
  'license_codes',
  'co_count_num',
  'ma_hq',
  'ten_hq',
  'phan_luong',
];

describe('DEFAULT_ECUS_QUERY shape (S1)', () => {
  it('1 — không còn OUTER APPLY đếm muc_hang, co_counts, NOT EXISTS', () => {
    expect(DEFAULT_ECUS_QUERY).not.toMatch(/OUTER APPLY \(\n  SELECT COUNT\(\*\)/);
    expect(DEFAULT_ECUS_QUERY).not.toContain('co_counts');
    expect(DEFAULT_ECUS_QUERY).not.toContain('NOT EXISTS');
  });

  it('2 — HASH JOIN, item_agg, một lần DHANGMDDK', () => {
    // E1–E5 có 4 lần HASH JOIN (phiếu bảng test ghi 3 — thiếu nhánh base DTBLP); giữ theo mã E1–E5.
    expect(DEFAULT_ECUS_QUERY.match(/HASH JOIN/g)?.length).toBe(4);
    expect(DEFAULT_ECUS_QUERY).toContain('item_agg AS (');
    expect(DEFAULT_ECUS_QUERY.match(/dbo\.DHANGMDDK/g)?.length).toBe(1);
  });

  it('3 — một ORDER BY cuối đúng thứ tự', () => {
    expect(DEFAULT_ECUS_QUERY.match(/ORDER BY/g)?.length).toBe(1);
    expect(DEFAULT_ECUS_QUERY.trimEnd().endsWith('ORDER BY src.ngay_dang_ky, src.so_tk')).toBe(true);
  });

  it('4 — SELECT ngoài giữ đủ 13 alias, gồm ID bản nguồn ECUS', () => {
    const fromBaseIndex = DEFAULT_ECUS_QUERY.indexOf('FROM base AS src');
    const selectIndex = DEFAULT_ECUS_QUERY.lastIndexOf('SELECT', fromBaseIndex);
    const outerSelect = DEFAULT_ECUS_QUERY.slice(selectIndex, fromBaseIndex);
    const aliasPattern = (alias: string) =>
      alias === 'so_tk' || alias === 'ngay_dang_ky' || alias === 'loai_hinh' || alias === 'mst'
        ? new RegExp(`\\bsrc\\.${alias}\\b`)
        : new RegExp(`\\bAS ${alias}\\b`);
    for (const alias of EXPECTED_ALIASES) {
      expect(outerSelect).toMatch(aliasPattern(alias));
    }
    const order = EXPECTED_ALIASES.map((alias) => {
      const index = outerSelect.search(aliasPattern(alias));
      expect(index).toBeGreaterThanOrEqual(0);
      return index;
    });
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i]).toBeGreaterThan(order[i - 1]);
    }
  });

  it('5 — legacy HEAD query được nhận diện', () => {
    expect(isLegacyDefaultEcusQuery(LEGACY_DEFAULT_ECUS_QUERY_AT_HEAD)).toBe(true);
  });

  it('6 — query mới không phải legacy', () => {
    expect(isLegacyDefaultEcusQuery(DEFAULT_ECUS_QUERY)).toBe(false);
  });

  it('nâng đúng mặc định ngay trước khi thêm ID nguồn, giữ truy vấn tự viết', () => {
    const sourceId = '  md._DToKhaiMDID AS ecus_source_id,\n';
    expect(DEFAULT_ECUS_QUERY).toContain(sourceId);
    const previous = DEFAULT_ECUS_QUERY.replace(sourceId, '');
    expect(isLegacyDefaultEcusQuery(previous)).toBe(true);
    expect(normalizeEcusSyncConfig({ query: previous }).query).toBe(DEFAULT_ECUS_QUERY);
    const custom = previous.replace('src.so_tk,', 'src.so_tk AS custom_no,');
    expect(normalizeEcusSyncConfig({ query: custom }).query).toBe(custom);
    expect(buildDefaultEcusQuery({ whitelist: ['B05'] })).toContain(sourceId);
  });

  it('7 — truy vấn tùy biện', () => {
    expect(isLegacyDefaultEcusQuery('SELECT 1 AS so_tk')).toBe(false);
  });

  it('8 — normalize nâng cấp default cũ', () => {
    const normalized = normalizeEcusSyncConfig({ query: LEGACY_DEFAULT_ECUS_QUERY_AT_HEAD });
    expect(normalized.query).toBe(DEFAULT_ECUS_QUERY);
  });

  it('9 — normalize giữ truy vấn tùy biện', () => {
    const custom = 'SELECT so_tk FROM t WHERE d >= @from AND d <= @to';
    const normalized = normalizeEcusSyncConfig({ query: custom });
    expect(normalized.query).toBe(custom);
  });

  it('10 — lô I3: buildDefaultEcusQuery có md.PLUONG trong base và phan_luong ngoài, một ORDER BY', () => {
    const sql = buildDefaultEcusQuery(null);
    expect(sql.indexOf('md.PLUONG')).toBeGreaterThan(-1);
    expect(sql.indexOf('md.PLUONG')).toBeLessThan(sql.indexOf('item_agg AS'));
    expect(sql).toMatch(/AS phan_luong/);
    expect(sql.match(/ORDER BY/g)?.length).toBe(1);
  });

  it('11 — lô I4: mặc định lô A–F (trước phân luồng) được nâng cấp', () => {
    expect(isLegacyDefaultEcusQuery(DEFAULT_ECUS_QUERY_BEFORE_CUSTOMS_CHANNEL)).toBe(true);
    const normalized = normalizeEcusSyncConfig({ query: DEFAULT_ECUS_QUERY_BEFORE_CUSTOMS_CHANNEL });
    expect(normalized.query).toBe(DEFAULT_ECUS_QUERY);
    expect(normalized.query).toContain('phan_luong');
  });
});
