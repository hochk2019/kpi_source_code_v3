import { describe, expect, it } from 'vitest';

import { slugify } from '../../packages/backend-shared/src/reporting/reportExport.js';

// cng-54iw: chữ đ/Đ không nằm trong dải combining mark của NFD nên bị xoá hẳn
// khỏi tên file export — "Vũ Đức Thắng" thành "vu-uc-thang".
describe('slugify tên file export — giữ chữ đ tiếng Việt', () => {
  it('chuyển đ thành d, không xoá hẳn', () => {
    expect(slugify('Vũ Đức Thắng')).toBe('vu-duc-thang');
  });

  it('xử lý chữ Đ hoa', () => {
    expect(slugify('Đội 1')).toBe('doi-1');
  });

  it('vẫn bỏ dấu thanh như cũ', () => {
    expect(slugify('Nguyễn Văn An')).toBe('nguyen-van-an');
  });

  it('fallback khi chuỗi rỗng', () => {
    expect(slugify('')).toBe('bao-cao');
  });
});
