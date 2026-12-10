import { afterEach, describe, expect, it, vi } from 'vitest';

import { computeKPI, detectGroup, DEFAULT_RULES } from '../packages/domain/src/reportingKpiComputation.js';
import { computeKPI as clientComputeKPI } from '@/lib/rules.js';

// Spec unknown-type-codes (R1): mã loại hình chưa có trong quy tắc không làm lỗi, không làm ngập nhật ký.
describe('loại hình chưa có trong quy tắc: bảo vệ (R1)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('detectGroup trả về không nhóm và không ghi gì ra console', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    expect(detectGroup('E54', DEFAULT_RULES)).toEqual({ key: '', group: null });

    expect(warn).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it('computeKPI không ném lỗi và vẫn cộng điểm giấy phép (0 điểm phần loại hình)', () => {
    const row = { loaiHinh: 'E54', num_items: 12, licenseCodes: ['ZB02'] };

    expect(() => computeKPI(row, DEFAULT_RULES)).not.toThrow();
    expect(computeKPI(row, DEFAULT_RULES)).toBe(0.4);
  });

  it('nhóm quy tắc thiếu danh sách mã không làm detectGroup ném lỗi', () => {
    const rules = { ...DEFAULT_RULES, groups: { broken: { title: 'Hỏng', base: 1 }, ...DEFAULT_RULES.groups } };

    expect(() => detectGroup('E54', rules)).not.toThrow();
    expect(detectGroup(DEFAULT_RULES.groups.group1.codes[0], rules).key).toBe('group1');
  });

  it('bản tính điểm phía trình duyệt cũng chịu được nhóm thiếu danh sách mã', () => {
    const rules = { ...DEFAULT_RULES, groups: { broken: { title: 'Hỏng', base: 1 }, ...DEFAULT_RULES.groups } };

    expect(() => clientComputeKPI({ loaiHinh: 'E54', num_items: 1 }, rules)).not.toThrow();
  });

  it('mã rỗng hoặc lạ kiểu dữ liệu cũng không ném lỗi', () => {
    for (const loaiHinh of [undefined, null, '', '   ', 54, {}]) {
      expect(() => computeKPI({ loaiHinh, num_items: 1 }, DEFAULT_RULES)).not.toThrow();
    }
  });
});
