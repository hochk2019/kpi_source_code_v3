import { describe, expect, it } from 'vitest';

import { resolveIsExport } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';

// cng-oeqt: số tờ khai thật có 11 chữ số (vd 30925482014). Regex cũ đòi đúng 12 số
// nên fallback theo prefix không bao giờ khớp — tờ xuất khẩu (30…) bị nhận nhầm.
describe('resolveIsExport — fallback theo prefix số tờ khai', () => {
  it('nhận tờ xuất khẩu 11 số bắt đầu 30', () => {
    expect(resolveIsExport('30925482014', '', undefined)).toBe(true);
  });

  it('nhận tờ nhập khẩu 11 số bắt đầu 10', () => {
    expect(resolveIsExport('10925482014', '', undefined)).toBe(false);
  });

  it('vẫn nhận tờ 12 số bắt đầu 30', () => {
    expect(resolveIsExport('309254820140', '', undefined)).toBe(true);
  });

  it('vẫn nhận tờ 12 số bắt đầu 10', () => {
    expect(resolveIsExport('109254820140', '', undefined)).toBe(false);
  });

  it('giá trị boolean có sẵn được ưu tiên', () => {
    expect(resolveIsExport('30925482014', '', false)).toBe(false);
    expect(resolveIsExport('10925482014', '', true)).toBe(true);
  });
});
