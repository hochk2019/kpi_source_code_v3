import { describe, expect, it } from 'vitest';

import { computeKPI, DEFAULT_RULES } from '../shared/reportingKpiComputation.js';

describe('shared/reportingKpiComputation', () => {
  it('uses muc_hang when num_items is missing', () => {
    const row = { loaiHinh: 'A11', muc_hang: 25 };

    expect(computeKPI(row, DEFAULT_RULES)).toBe(5.2);
  });

  it('still honors explicit num_items when provided', () => {
    const row = { loaiHinh: 'A11', muc_hang: 25, num_items: 5 };

    expect(computeKPI(row, DEFAULT_RULES)).toBe(1.2);
  });

  it('adds license points and honors excluded agencies', () => {
    const row = {
      loaiHinh: 'E11',
      num_items: 3,
      licenseCodes: ['ZB02', 'ZB03', 'ZC01'],
      agency: 'G&B',
    };

    expect(computeKPI(row, DEFAULT_RULES)).toBe(0.8);
  });

  it('adds C/O points and line-count bonuses when enabled', () => {
    const row = {
      loaiHinh: 'E41',
      num_items: 1,
      has_co: true,
      co_line_count: 5,
    };

    expect(computeKPI(row, DEFAULT_RULES)).toBe(0.9);
  });
});

// v4-save-paths 6.13: JSON biến Infinity thành null, nên bậc "từ X trở lên" được lưu với to = null hoặc không có to.
describe('shared/reportingKpiComputation: bậc "từ X trở lên"', () => {
  const base = DEFAULT_RULES.groups.group1;
  const rulesWith = (openTier) => ({
    ...DEFAULT_RULES,
    groups: { ...DEFAULT_RULES.groups, group1: { ...base, perItem: 0, tierMode: 'highest', tiers: [{ from: 1, to: 9, add: 1 }, openTier] } },
  });
  const row = (items) => ({ loaiHinh: base.codes[0], num_items: items });
  const points = (add) => Math.round((Number(base.base || 0) + add) * 10) / 10;

  it.each([
    ['to = null', { from: 10, to: null, add: 5 }],
    ['không có to', { from: 10, add: 5 }],
  ])('%s vẫn được tính cho số mục lớn', (_label, openTier) => {
    expect(computeKPI(row(50), rulesWith(openTier))).toBe(points(5));
    expect(computeKPI(row(5), rulesWith(openTier))).toBe(points(1));
  });
});

// mst-assignment-periods R14.10 (O1): loại trừ giấy phép khi bất kỳ đại lý nào của tờ khai loại trừ mã đó.
describe('shared/reportingKpiComputation: tờ khai nhiều đại lý (R14.10)', () => {
  const rules = {
    ...DEFAULT_RULES,
    license: {
      ...DEFAULT_RULES.license,
      exclude: {
        codes: [],
        agencies: [
          { agency: 'AAA', codes: ['ZB02'] },
          { agency: 'BBB LOGISTICS', codes: ['ZB03'] },
        ],
      },
    },
  };
  const row = (agency) => ({ loaiHinh: 'E11', num_items: 3, licenseCodes: ['ZB02', 'ZB03', 'ZC01'], agency });

  it.each([
    ['AAA', 1.0],
    ['AAA, BBB LOGISTICS', 0.8],
    ['bbb logistics; aaa', 0.8],
    ['AAA, CCC', 1.0],
    ['CCC', 1.4],
    ['', 1.4],
  ])('đại lý "%s" → %s điểm', (agency, expected) => {
    expect(computeKPI(row(agency), rules)).toBe(expected);
  });
});
