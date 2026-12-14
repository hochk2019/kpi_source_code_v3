import { describe, expect, it } from 'vitest';

import {
  formatLogCursor,
  mergeLogPages,
  parseLogCursor,
} from '../../server-v4/src/modules/admin/logMerge.ts';

// admin-area-upgrade B2 (design 6.3): mergeLogPages la ham thuan — sap xep theo
// `at` giam dan roi `id` (chuoi) giam dan, tra dung `limit` muc dau tien.
function item(id, at) {
  return {
    id,
    at,
    actor: 'admin',
    actorName: 'Quản trị',
    area: 'declarations',
    areaLabel: 'Tờ khai',
    summary: `việc ${id}`,
    subject: null,
  };
}

describe('server-v4 admin mergeLogPages (design 6.3)', () => {
  it('merge of [a 10:00, c 08:00] and [b 09:00], limit 2 → [a, b]', () => {
    const a = item('a', '2026-12-10T10:00:00.000Z');
    const c = item('c', '2026-12-10T08:00:00.000Z');
    const b = item('b', '2026-12-10T09:00:00.000Z');

    const merged = mergeLogPages([[a, c], [b]], 2);

    expect(merged.map((entry) => entry.id)).toEqual(['a', 'b']);
  });

  it('two items with the same `at` → the higher id string first', () => {
    const low = item('decl:10', '2026-12-10T10:00:00.000Z');
    const high = item('decl:9', '2026-12-10T10:00:00.000Z');

    const merged = mergeLogPages([[low], [high]], 10);

    expect(merged.map((entry) => entry.id)).toEqual(['decl:9', 'decl:10']);
  });

  it('limit lon hon tong so muc thi tra het, khong them muc nao', () => {
    const a = item('a', '2026-12-10T10:00:00.000Z');
    const merged = mergeLogPages([[a], []], 50);
    expect(merged).toHaveLength(1);
  });

  it('khong thay doi mang dau vao (thuan tuy)', () => {
    const a = item('a', '2026-12-10T10:00:00.000Z');
    const b = item('b', '2026-12-10T09:00:00.000Z');
    const page = [a, b];
    mergeLogPages([page], 5);
    expect(page.map((entry) => entry.id)).toEqual(['a', 'b']);
  });
});

describe('server-v4 admin log cursor (design 6.3)', () => {
  it('formatLogCursor tao chuoi <at>|<id>', () => {
    expect(formatLogCursor(item('decl:42', '2026-12-10T10:00:00.000Z'))).toBe('2026-12-10T10:00:00.000Z|decl:42');
  });

  it('parseLogCursor doc lai dung at va id', () => {
    expect(parseLogCursor('2026-12-10T10:00:00.000Z|decl:42')).toEqual({
      at: '2026-12-10T10:00:00.000Z',
      id: 'decl:42',
    });
  });

  it('parseLogCursor voi id chua dau | van doc dung (cat o dau | dau tien)', () => {
    expect(parseLogCursor('2026-12-10T10:00:00.000Z|slip:a|b')).toEqual({
      at: '2026-12-10T10:00:00.000Z',
      id: 'slip:a|b',
    });
  });

  it('parseLogCursor voi chuoi rac tra null', () => {
    expect(parseLogCursor('')).toBeNull();
    expect(parseLogCursor('khong-co-phan-cach')).toBeNull();
    expect(parseLogCursor('|decl:42')).toBeNull();
    expect(parseLogCursor('2026-12-10T10:00:00.000Z|')).toBeNull();
    expect(parseLogCursor(null)).toBeNull();
    expect(parseLogCursor(undefined)).toBeNull();
  });
});
