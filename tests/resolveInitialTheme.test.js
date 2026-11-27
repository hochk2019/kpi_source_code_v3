import { describe, expect, it } from 'vitest';

import { resolveInitialTheme } from '../src/lib/resolveInitialTheme.js';

describe('resolveInitialTheme', () => {
  it('lần đầu mở, máy tối → giao diện tối', () => {
    expect(resolveInitialTheme(null, true)).toBe('dark');
  });

  it('lần đầu mở, máy sáng → giao diện sáng', () => {
    expect(resolveInitialTheme(null, false)).toBe('light');
  });

  it('đã lưu sáng thì thắng cả khi máy tối', () => {
    expect(resolveInitialTheme('light', true)).toBe('light');
  });

  it('đã lưu tối thì thắng cả khi máy sáng', () => {
    expect(resolveInitialTheme('dark', false)).toBe('dark');
  });

  it('lựa chọn cụ thể khác (high-contrast) được giữ nguyên', () => {
    expect(resolveInitialTheme('high-contrast', false)).toBe('high-contrast');
  });

  it('lưu system thì theo máy', () => {
    expect(resolveInitialTheme('system', true)).toBe('dark');
    expect(resolveInitialTheme('system', false)).toBe('light');
  });

  it('giá trị lạ → theo máy', () => {
    expect(resolveInitialTheme('gibberish', true)).toBe('dark');
    expect(resolveInitialTheme(undefined, false)).toBe('light');
  });
});
