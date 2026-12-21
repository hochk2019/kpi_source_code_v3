import { describe, expect, it } from 'vitest';

import { mapImportedDeclaration } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { migration032 } from '../../server-v4/src/migration/files/032_company_name_case.ts';

const row = (congTy: string) => ({ so_tk: '10865541580', nhanh: 'HN', date: '2026-08-01', mst: '0100000001', cong_ty: congTy, loai_hinh: 'A11' });

describe('mapImportedDeclaration: sửa tên công ty lỗi chữ hoa trộn từ ECUS (spec agency-machine-triage F7)', () => {
  it('viết hoa nốt chữ có dấu khi tên vốn viết hoa toàn bộ', () => {
    expect(mapImportedDeclaration(row('CôNG TY TNHH SơN SAMHWA VINA'))).toMatchObject({
      cong_ty: 'CÔNG TY TNHH SƠN SAMHWA VINA',
      company_name: 'CÔNG TY TNHH SƠN SAMHWA VINA',
    });
  });

  it('giữ nguyên tên viết hoa đầu từ', () => {
    expect(mapImportedDeclaration(row('Công ty TNHH Em-Tech Việt Nam'))).toMatchObject({ cong_ty: 'Công ty TNHH Em-Tech Việt Nam' });
  });
});

describe('migration 032: sửa dữ liệu tên công ty đã có', () => {
  it('sửa ba bảng có tên công ty bằng cùng quy tắc, dọn hàm tạm', () => {
    expect(migration032.version).toBe(32);
    for (const table of ['declarations', 'mst_assignments', 'tax_code_agency_bindings']) {
      expect(migration032.up).toContain(`UPDATE ${table}`);
    }
    expect(migration032.up).toContain('[ABCDEFGHIJKLMNOPQRSTUVWXYZ]');
    expect(migration032.up).toContain('[abcdefghijklmnopqrstuvwxyz]');
    expect(migration032.up).toMatch(/DROP FUNCTION IF EXISTS kpi_fix_mixed_upper_case/);
  });
});
