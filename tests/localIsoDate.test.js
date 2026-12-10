import { describe, expect, it } from 'vitest';

import { localIsoDate } from '../src/shared/localIsoDate.js';

// cng-9gl: tên file export và date input phải theo ngày LOCAL của người dùng,
// không phải ngày UTC (trước 7h sáng giờ VN, UTC vẫn là hôm qua).
describe('localIsoDate — ngày theo múi giờ local', () => {
  it('trả yyyy-mm-dd theo giờ local, không phải UTC', () => {
    // 1h sáng ngày 15/3 theo local (bất kể múi nào) — phải ra 15/03,
    // trong khi toISOString() của cùng thời điểm có thể ra 14/03 nếu local > UTC.
    const d = new Date(2026, 2, 15, 1, 0, 0);
    expect(localIsoDate(d)).toBe('2026-03-15');
  });

  it('padding tháng/ngày một chữ số', () => {
    const d = new Date(2026, 0, 5, 12, 0, 0);
    expect(localIsoDate(d)).toBe('2026-01-05');
  });

  it('mặc định dùng thời điểm hiện tại', () => {
    expect(localIsoDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('input không hợp lệ trả chuỗi rỗng', () => {
    expect(localIsoDate(new Date(NaN))).toBe('');
  });
});
