import { describe, expect, it } from 'vitest';

// admin-area-upgrade D1 (design 10): ngay gio theo gio Viet Nam, dung luong, thoi gian tuong doi.
import { formatBytes, formatDateTime, formatNumber, formatRelative } from '@/components/admin/adminFormat.js';

describe('D1 — formatBytes', () => {
  it('831488 → 812 KB', () => {
    expect(formatBytes(831488)).toBe('812 KB');
  });

  it('4404019 → 4,2 MB', () => {
    expect(formatBytes(4404019)).toBe('4,2 MB');
  });
});

describe('D1 — formatDateTime', () => {
  it("'2026-12-14T07:00:00Z' → '14:00 14/12/2026' (gio Viet Nam)", () => {
    expect(formatDateTime('2026-12-14T07:00:00Z')).toBe('14:00 14/12/2026');
  });

  it('cung ngay voi now → HH:mm hom nay', () => {
    expect(formatDateTime('2026-12-14T07:00:00Z', new Date('2026-12-14T10:00:00Z'))).toBe('14:00 hôm nay');
  });

  it('gia tri rong → chuoi rong', () => {
    expect(formatDateTime(null)).toBe('');
  });
});

describe('D1 — formatRelative', () => {
  const now = new Date('2026-12-14T10:00:00Z');

  it('30 giay truoc → Vừa xong', () => {
    expect(formatRelative('2026-12-14T09:59:30Z', now)).toBe('Vừa xong');
  });

  it('5 phut truoc → 5 phút trước', () => {
    expect(formatRelative('2026-12-14T09:55:00Z', now)).toBe('5 phút trước');
  });

  it('3 gio truoc → 3 giờ trước', () => {
    expect(formatRelative('2026-12-14T07:00:00Z', now)).toBe('3 giờ trước');
  });

  it('hon mot ngay → ngay gio day du', () => {
    expect(formatRelative('2026-12-12T07:00:00Z', now)).toBe('14:00 12/12/2026');
  });
});

describe('D1 — formatNumber', () => {
  it('nhom so vi-VN', () => {
    expect(formatNumber(1237)).toBe('1.237');
  });
});
