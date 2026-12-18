import { describe, expect, it } from 'vitest';

import { PostgresRuleEditorCatalog } from '../../server-v4/src/modules/kpi-rules/postgresRuleEditorCatalog.ts';

function createPool(handlers) {
  return {
    query(sql, params = []) {
      if (sql.includes('is_excluded')) return Promise.resolve(handlers.excluded());
      if (sql.includes('declared_at DESC')) return Promise.resolve(handlers.testRows(params));
      if (sql.includes('customs_type_code')) return Promise.resolve(handlers.types());
      if (sql.includes('agency_text')) return Promise.resolve(handlers.agencies());
      if (sql.includes('declaration_license_codes')) return Promise.resolve(handlers.licenses());
      return Promise.resolve({ rows: [] });
    },
  };
}

describe('PostgresRuleEditorCatalog', () => {
  it('gom danh muc goi y va to khai thu', async () => {
    const catalog = new PostgresRuleEditorCatalog(
      createPool({
        types: () => ({ rows: [{ code: 'A11', count: 3 }] }),
        licenses: () => ({ rows: [{ code: 'ZB02', count: 2 }] }),
        agencies: () => ({ rows: [{ value: 'G&B', hint: 'Công ty A', count: 1 }] }),
        excluded: () => ({ rows: [{ count: 4 }] }),
        testRows: () => ({
          rows: [
            {
              id: 'decl-1',
              declaration_no: '10500000001',
              declaration_no_raw: '10500000001',
              branch_code: '',
              declared_at: '2026-12-01',
              tax_code: '0100000001',
              company_name: 'Công ty A',
              customs_type_code: 'A11',
              item_count: 2,
              license_count: 0,
              staff_name_snapshot: 'Lan',
              team_name_snapshot: 'Tổ 1',
              agency_text: 'G&B',
              is_export: false,
              co_line_count: 0,
              reviewed: false,
              reviewed_at: null,
              reviewed_by: null,
              license_rule_stamp: null,
              customs_office_code: null,
              customs_office_name: null,
              customs_channel: null,
              license_reconciled_at: null,
            },
          ],
        }),
      }),
    );

    await expect(catalog.readCatalog()).resolves.toEqual({
      typeOptions: [{ value: 'A11', count: 3 }],
      licenseOptions: [{ value: 'ZB02', count: 2 }],
      agencyOptions: [{ value: 'G&B', count: 1, hint: 'Công ty A' }],
      excludedDeclarationsCount: 4,
    });

    const rows = await catalog.readTestDeclarations(50);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(
      expect.objectContaining({
        so_tk: '10500000001',
        loai_hinh: 'A11',
        nhan_vien: 'Lan',
      }),
    );
  });
});