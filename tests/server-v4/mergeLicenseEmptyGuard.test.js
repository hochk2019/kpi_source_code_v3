import { describe, expect, it } from 'vitest';

import { mergeDeclarationRows } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';

// cng-n9j (QĐ-2): kiểm chứng nhóm giấy phép được bảo vệ khi gộp các đợt import.
// Nhóm license không qua vòng merge thường (skipFields) mà do fillListIfBlank + cổng
// licenceSettled xử lý: mảng rỗng không bao giờ xoá mã đang có, và mã đã chốt thì
// đợt nhập sau không ghi đè. Test này khoá hành vi đó để chống hồi quy.
describe('mergeDeclarationRows — nhóm giấy phép được bảo vệ khi gộp', () => {
  const existing = {
    so_tk: '30925482014',
    licenseCodes: ['N42', 'N43'],
    licenseSourceCodes: ['N42'],
  };

  it('mảng licenseCodes rỗng không xoá mã đang có', () => {
    const result = mergeDeclarationRows(existing, { so_tk: '30925482014', licenseCodes: [] });
    expect(result.row.licenseCodes).toEqual(['N42', 'N43']);
  });

  it('mảng licenseSourceCodes rỗng không xoá mã đang có', () => {
    const result = mergeDeclarationRows(existing, { so_tk: '30925482014', licenseSourceCodes: [] });
    expect(result.row.licenseSourceCodes).toEqual(['N42']);
  });

  it('mã giấy phép đã chốt thì đợt nhập sau không ghi đè (Q1)', () => {
    const result = mergeDeclarationRows(existing, { so_tk: '30925482014', licenseCodes: ['N99'] });
    expect(result.row.licenseCodes).toEqual(['N42', 'N43']);
  });

  it('ghi mới bình thường khi bản ghi cũ chưa có mã', () => {
    const result = mergeDeclarationRows(
      { so_tk: '30925482014' },
      { so_tk: '30925482014', licenseCodes: ['N42'] },
    );
    expect(result.row.licenseCodes).toEqual(['N42']);
  });
});
