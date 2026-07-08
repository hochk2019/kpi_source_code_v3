import { describe, expect, it } from 'vitest';

import { clampTimeout } from '@/lib/ecusTimeoutUtils';

describe('clampTimeout', () => {
  it('returns a value within [10, 600] for a normal input', () => {
    expect(clampTimeout(120)).toBe(120);
  });

  it('clamps values below minimum to 10', () => {
    expect(clampTimeout(5)).toBe(10);
    expect(clampTimeout(0)).toBe(10);
  });

  it('clamps negative values to min', () => {
    expect(clampTimeout(-50)).toBe(10);
  });

  it('clamps values above maximum to 600', () => {
    expect(clampTimeout(999)).toBe(600);
  });

  it('rounds decimals to the nearest integer', () => {
    expect(clampTimeout(120.4)).toBe(120);
    expect(clampTimeout(120.5)).toBe(121);
    expect(clampTimeout(120.9)).toBe(121);
  });

  it('returns min (10) for NaN', () => {
    expect(clampTimeout(NaN)).toBe(10);
  });

  it('returns max (600) for Infinity', () => {
    expect(clampTimeout(Infinity)).toBe(600);
  });

  it('returns min (10) for -Infinity', () => {
    expect(clampTimeout(-Infinity)).toBe(10);
  });

  it('respects custom min/max parameters', () => {
    expect(clampTimeout(5, 1, 100)).toBe(5);
    expect(clampTimeout(200, 1, 100)).toBe(100);
    expect(clampTimeout(-5, 1, 100)).toBe(1);
  });

  it('clamps boundary values correctly', () => {
    expect(clampTimeout(10)).toBe(10);
    expect(clampTimeout(600)).toBe(600);
  });
});
