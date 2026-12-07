/* eslint-env node */
/* @vitest-environment node */

// Bộ lọc đã lưu của trang Tờ khai mới (C8) gửi tham số URL của trang (design 7.2): range dạng
// chuỗi, month, from/to, q, flags… Máy chủ từng chỉ nhận khoá của trang cũ nên trả 400
// "Không có điều kiện lọc hợp lệ để lưu." (phát hiện D2, 2026-12-07).
import { describe, expect, it } from 'vitest';

import { sanitizePresetFilters } from '../../server-v4/src/modules/filter-presets/filterPresetsStore.ts';

describe('sanitizePresetFilters — tham số trang Tờ khai mới', () => {
  it('giữ đủ bộ lọc của trang mới', () => {
    expect(
      sanitizePresetFilters({
        range: 'custom',
        from: '2026-11-01',
        to: '2026-11-10',
        q: 'ACCEPT',
        staff: 'Lê Thị Mai',
        team: 'Tổ 2',
        type: 'A11',
        kind: 'import',
        flags: 'noStaff,late',
        deleted: '1',
        sort: 'soTk_asc',
        size: 100,
      }),
    ).toEqual({
      range: 'custom',
      from: '2026-11-01',
      to: '2026-11-10',
      q: 'ACCEPT',
      staff: 'Lê Thị Mai',
      team: 'Tổ 2',
      type: 'A11',
      kind: 'import',
      flags: 'noStaff,late',
      deleted: '1',
      sort: 'soTk_asc',
      size: 100,
    });
  });

  it('chỉ tháng + một cờ dải số cũng là bộ lọc hợp lệ', () => {
    expect(sanitizePresetFilters({ range: 'month', month: '2026-11', flags: 'noStaff' })).toEqual({
      range: 'month',
      month: '2026-11',
      flags: 'noStaff',
    });
  });

  it('giá trị lạ bị bỏ, không lọt vào bộ lọc', () => {
    expect(
      sanitizePresetFilters({ range: 'weird', month: 'abc', flags: 'evil,late', kind: 'x', deleted: 'yes', size: 7, sort: 'drop' }),
    ).toEqual({ flags: 'late' });
  });

  it('dạng cũ của trang nhập liệu vẫn giữ nguyên', () => {
    expect(sanitizePresetFilters({ query: 'x', range: { from: '2026-01-01', to: '' }, filterNoStaff: true })).toEqual({
      query: 'x',
      range: { from: '2026-01-01', to: '' },
      filterNoStaff: true,
    });
  });
});
