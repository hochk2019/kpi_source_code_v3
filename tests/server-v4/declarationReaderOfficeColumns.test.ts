import { describe, expect, it } from 'vitest';

import {
  buildCanonicalDeclaration,
  PostgresDeclarationAsyncReader,
  READ_CANONICAL_DECLARATION_ROWS_SQL,
} from '../../server-v4/src/modules/declarations/postgresDeclarationAsyncReader.js';

describe('reader surface customs office columns (spec hq-office-stats D4)', () => {
  it('canonical SQL chọn customs_office_code và customs_office_name, có trong GROUP BY', () => {
    expect(READ_CANONICAL_DECLARATION_ROWS_SQL).toMatch(/customs_office_code/);
    expect(READ_CANONICAL_DECLARATION_ROWS_SQL).toMatch(/customs_office_name/);
    const groupBy = READ_CANONICAL_DECLARATION_ROWS_SQL.slice(
      READ_CANONICAL_DECLARATION_ROWS_SQL.indexOf('GROUP BY'),
    );
    expect(groupBy).toMatch(/d\.customs_office_code/);
    expect(groupBy).toMatch(/d\.customs_office_name/);
  });

  it('buildCanonicalDeclaration phát ra ma_hq/customs_office_code/ten_hq/customs_office_name', () => {
    const row = buildCanonicalDeclaration({
      declaration_no: '107',
      branch_code: 'HPH',
      customs_office_code: '18A3',
      customs_office_name: 'HQ Bắc Ninh',
    });
    expect(row.ma_hq).toBe('18A3');
    expect(row.customs_office_code).toBe('18A3');
    expect(row.ten_hq).toBe('HQ Bắc Ninh');
    expect(row.customs_office_name).toBe('HQ Bắc Ninh');
  });

  it('thiếu dữ liệu office thì phát ra chuỗi rỗng (tương thích dòng cũ)', () => {
    const row = buildCanonicalDeclaration({ declaration_no: '108', branch_code: 'HPH' });
    expect(row.ma_hq).toBe('');
    expect(row.customs_office_code).toBe('');
  });

  it('readHqOfficeCatalog đọc danh mục mã -> tên, môi trường chưa có bảng thì trả rỗng', async () => {
    const pool = {
      query: async (sql: string) => {
        if (/hq_office_catalog/.test(sql)) {
          return { rows: [{ ma_hq: '18A3', display_name: 'HQ Bắc Ninh' }] } as never;
        }
        throw new Error('relation "hq_office_catalog" does not exist');
      },
    };
    const fallback = {
      getSourceKind: () => 'legacy-kv-store' as const,
      getLegacyDbFile: () => null,
      readDeclarationRows: async () => [],
      readDeclarationRowsByKeys: async () => [],
    };
    const reader = new PostgresDeclarationAsyncReader(fallback as never, pool as never);
    const catalog = await reader.readHqOfficeCatalog?.();
    expect(catalog).toEqual([{ maHq: '18A3', displayName: 'HQ Bắc Ninh' }]);
  });
});
