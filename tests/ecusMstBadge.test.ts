import { describe, expect, it } from 'vitest';

import { formatMstBadge } from '@/lib/ecusMstBadge';

describe('formatMstBadge', () => {
  it('returns "Tất cả MST" for an empty array', () => {
    expect(formatMstBadge([])).toBe('Tất cả MST');
  });

  it('returns "1 MST" for a single tax code', () => {
    expect(formatMstBadge(['0123456789'])).toBe('1 MST');
  });

  it('returns "{count} MST" for multiple tax codes', () => {
    expect(formatMstBadge(['MST1', 'MST2', 'MST3'])).toBe('3 MST');
  });

  it('counts correctly for larger arrays', () => {
    const codes = Array.from({ length: 25 }, (_, i) => `TAX${i}`);
    expect(formatMstBadge(codes)).toBe('25 MST');
  });
});
