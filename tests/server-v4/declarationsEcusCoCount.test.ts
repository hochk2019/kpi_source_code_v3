import { describe, expect, it } from 'vitest';
import { mapImportedDeclaration } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';

// Dòng của truy vấn ECUS mặc định (`ecusSyncConfig.ts`): không có nhánh, số C/O ở cột `co_count_num`.
const ecusRow = (coCountNum: number) => ({
  so_tk: '105123456780',
  ngay_dang_ky: '2026-07-05',
  loai_hinh: 'A11',
  mst: '0101234567',
  cong_ty: 'Cty ECUS',
  muc_hang: 7,
  license_count: 0,
  license_codes: '',
  co_count_num: coCountNum,
});

describe('mapImportedDeclaration reads ECUS co_count_num (task 7.2)', () => {
  it('maps co_count_num into co_line_count and has_co', () => {
    expect(mapImportedDeclaration(ecusRow(3))).toMatchObject({ co_line_count: 3, has_co: true, co: 'Có' });
  });

  it('keeps C/O = 0 when ECUS reports 0', () => {
    expect(mapImportedDeclaration(ecusRow(0))).toMatchObject({ co_line_count: 0, has_co: false, co: '' });
  });
});
