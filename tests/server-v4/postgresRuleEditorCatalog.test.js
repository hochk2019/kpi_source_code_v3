import { describe, expect, it, vi } from 'vitest';

import { PostgresRuleEditorCatalog } from '../../server-v4/src/modules/kpi-rules/postgresRuleEditorCatalog.ts';

function createPool(handlers) {
  return {
    query(sql, params = []) {
      if (sql.includes('WITH company_sources')) return Promise.resolve(handlers.companies());
      if (sql.includes('declared_at DESC')) return Promise.resolve(handlers.testRows(params));
      if (sql.includes('is_excluded')) return Promise.resolve(handlers.excluded());
      if (sql.includes('customs_type_code')) return Promise.resolve(handlers.types());
      if (sql.includes('agency_text')) return Promise.resolve(handlers.agencies());
      if (sql.includes('declaration_license_codes')) return Promise.resolve(handlers.licenses());
      return Promise.resolve({ rows: [] });
    },
  };
}

describe('PostgresRuleEditorCatalog', () => {
  it('lọc theo số tờ, MST hoặc tên trước khi giới hạn kết quả', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const catalog = new PostgresRuleEditorCatalog({ query });
    await catalog.readTestDeclarations(50, '108947176330');
    const [byNumber, numberParams] = query.mock.calls[0];
    expect(numberParams).toEqual([50, '108947176330']);
    expect(byNumber).toMatch(/WHERE d\.deleted_at IS NULL[\s\S]*d\.declaration_no_raw[\s\S]*d\.tax_code[\s\S]*LIMIT \$1/);
    await catalog.readTestDeclarations(50, 'Công Ty_%');
    const [byName, nameParams] = query.mock.calls[1];
    expect(nameParams).toEqual([50, 'cong ty\\_\\%']);
    expect(byName).toMatch(/WHERE d\.deleted_at IS NULL[\s\S]*d\.company_name[\s\S]*LIMIT \$1/);
  });

  it('gom danh muc goi y va to khai thu', async () => {
    const catalog = new PostgresRuleEditorCatalog(
      createPool({
        types: () => ({ rows: [{ code: 'A11', count: 3 }] }),
        licenses: () => ({ rows: [{ code: 'ZB02', count: 2 }] }),
        agencies: () => ({ rows: [{ value: 'G&B', hint: 'Công ty A', count: 1 }] }),
        excluded: () => ({ rows: [{ count: 4 }] }),
        companies: () => ({ rows: [{ mst: '0310195581001', company: 'Chi nhánh giao nhận Kornet', short_name: 'KORNET' }] }),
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
              payer_state: 'agency',
              payer_tax_code: '0103440965',
              license_source_codes: ['CZ02'],
              license_excluded_codes: ['CZ02'],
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

    await expect(catalog.readCatalog(true)).resolves.toEqual({
      typeOptions: [{ value: 'A11', count: 3 }],
      licenseOptions: [{ value: 'ZB02', count: 2 }],
      agencyOptions: [{ value: 'G&B', count: 1, hint: 'Công ty A' }],
      companyOptions: [{ value: '0310195581001', hint: 'Chi nhánh giao nhận Kornet', keywords: ['KORNET'] }],
      excludedDeclarationsCount: 4,
    });
    await expect(catalog.readCatalog()).resolves.toMatchObject({
      companyOptions: [],
      licenseOptions: [{ value: 'ZB02', count: 2 }],
    });

    const rows = await catalog.readTestDeclarations(50);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(
      expect.objectContaining({
        so_tk: '10500000001',
        payerTaxCode: '0103440965',
        licenseSourceCodes: ['CZ02'],
        loai_hinh: 'A11',
        nhan_vien: 'Lan',
      }),
    );
  });
});
