import { describe, expect, it } from 'vitest';

import { detectGroup } from '../packages/domain/src/reportingKpiComputation.js';
import { buildReportData } from '../packages/domain/src/reportingLegacyMath.js';
import { resolveRuleForDate, rulesWithLaterCodes } from '../packages/domain/src/ruleTimeline.js';
import { listUnclassifiedTypeCodes } from '../packages/domain/src/unclassifiedTypeCodes.js';

// Spec unknown-type-codes R3 (design mục 2): mã được thêm vào quy tắc sau áp dụng cho tờ khai trước đó,
// nhưng mã đã bị bỏ có chủ ý thì giữ nguyên.

const NO_LICENSE = { defaultPoints: 0, codePoints: [], exclude: { codes: [], agencies: [] } };
const NO_BONUS = { co: { enabled: false, points: 0, perLine: 0 } };

function group(key, codes, base) {
  return { key, title: key, codes, base, perItem: 0, tiers: [], tierMode: 'highest' };
}

function rules(groups) {
  return { id: 'r', name: 'r', groups, license: NO_LICENSE, bonuses: NO_BONUS };
}

function entry(id, effectiveFrom, ruleSet) {
  return {
    id,
    effectiveFrom,
    ruleSetId: 'r',
    ruleVersion: 1,
    ruleName: 'r',
    action: 'save',
    actor: 'tester',
    savedAt: '2026-12-20T00:00:00.000Z',
    rules: ruleSet,
  };
}

const B = entry('1', null, rules({ g1: group('g1', ['A11'], 1) }));
const E1 = entry('2', '2026-11-01', rules({ g1: group('g1', ['A11'], 1), g2: group('g2', ['B13'], 3) }));
const E2 = entry(
  '3',
  '2026-12-15',
  rules({ g1: group('g1', ['A11'], 1), g2: group('g2', ['B13'], 4), g3: group('g3', ['E54'], 2) }),
);
const TIMELINE = [B, E1, E2];

function groupFor(date, code, timeline = TIMELINE) {
  return detectGroup(code, resolveRuleForDate(timeline, date, null)).group;
}

describe('rulesWithLaterCodes: bảng test design mục 2 (R3.1)', () => {
  it.each([
    ['2026-10-05', 'E54', 2],
    ['2026-11-20', 'E54', 2],
    ['2026-12-20', 'E54', 2],
    ['2026-10-05', 'B13', 3],
  ])('ngày %s mã %s được tính theo nhóm có điểm gốc %d', (date, code, base) => {
    const found = groupFor(date, code);
    expect(found).not.toBeNull();
    expect(found.base).toBe(base);
    expect(found.codes).toContain(code);
  });

  it('mã không bản nào có thì vẫn chưa phân loại', () => {
    expect(groupFor('2026-11-20', 'Z99')).toBeNull();
  });

  it('nhóm riêng của quy tắc của ngày luôn được ưu tiên', () => {
    expect(groupFor('2026-12-20', 'E54')).toBe(E2.rules.groups.g3);
  });

  it('không có mã nào được thêm thì trả lại đúng bộ quy tắc của mốc', () => {
    expect(rulesWithLaterCodes(TIMELINE, E2)).toBe(E2.rules);
  });

  it('không sửa đầu vào', () => {
    const before = JSON.stringify(TIMELINE);
    rulesWithLaterCodes(TIMELINE, B);
    expect(JSON.stringify(TIMELINE)).toBe(before);
  });
});

describe('rulesWithLaterCodes: mã bị bỏ có chủ ý (R3.2)', () => {
  const RB = entry('1', null, rules({ g1: group('g1', ['A11', 'C22'], 1) }));
  const R1 = entry('2', '2026-11-01', rules({ g1: group('g1', ['A11'], 1) }));
  const R2 = entry('3', '2026-12-01', rules({ g1: group('g1', ['A11', 'C22'], 1) }));

  it('tờ khai trong khoảng mã bị bỏ không được tính lại', () => {
    expect(groupFor('2026-11-10', 'C22', [RB, R1, R2])).toBeNull();
  });
});

describe('báo cáo dùng phân loại muộn (R3.1, R3.3)', () => {
  it('tờ E54 ngày 05/10 được 2 điểm khi bản 15/12 thêm E54', () => {
    const row = { so_tk: '999000000201', date: '2026-10-05', loai_hinh: 'E54', num_items: 1, nhan_vien: 'NV A', team: 'To 1', mst: '0999000021' };
    const data = buildReportData([row], { roster: [], rules: E2.rules, ruleTimeline: TIMELINE });
    expect(data.rows.find((item) => item.so_tk === row.so_tk)?.kpi).toBe(2);
  });
});

describe('listUnclassifiedTypeCodes (R2, design mục 3)', () => {
  const FALLBACK = rules({ g1: group('g1', ['A11'], 1) });

  it('gom theo mã đã chuẩn hóa, đếm số tờ, ngày đầu và cuối, sắp theo số tờ rồi theo mã', () => {
    const items = [
      { code: 'E54', date: '2026-12-09' },
      { code: ' e54 ', date: '2026-12-01' },
      { code: 'E54', date: 'ngày sai' },
      { code: 'X99', date: '2026-11-03', count: 3 },
      { code: 'A11', date: '2026-11-03' },
      { code: '', date: '2026-11-03' },
      { code: null, date: '2026-11-03' },
    ];

    expect(listUnclassifiedTypeCodes(items, { timeline: [], fallbackRules: FALLBACK })).toEqual([
      { code: 'E54', count: 3, firstDate: '2026-12-01', lastDate: '2026-12-09' },
      { code: 'X99', count: 3, firstDate: '2026-11-03', lastDate: '2026-11-03' },
    ]);
  });

  it('mã được một bản quy tắc sau phân loại thì không còn trong danh sách', () => {
    const items = [
      { code: 'E54', date: '2026-10-05' },
      { code: 'Z99', date: '2026-10-05' },
    ];

    expect(listUnclassifiedTypeCodes(items, { timeline: TIMELINE, fallbackRules: FALLBACK })).toEqual([
      { code: 'Z99', count: 1, firstDate: '2026-10-05', lastDate: '2026-10-05' },
    ]);
  });

  it('đầu vào rỗng hoặc sai kiểu trả danh sách rỗng', () => {
    expect(listUnclassifiedTypeCodes(null, { timeline: [], fallbackRules: FALLBACK })).toEqual([]);
    expect(listUnclassifiedTypeCodes([], {})).toEqual([]);
  });
});

describe('buildReportData trả mã chưa phân loại của kỳ (R2.2)', () => {
  it('chỉ đếm tờ khai trong kỳ, mã được phân loại muộn không bị liệt kê', () => {
    const base = { num_items: 1, nhan_vien: 'NV A', team: 'To 1', mst: '0999000021' };
    const rows = [
      { ...base, so_tk: '999000000301', date: '2026-12-02', loai_hinh: 'Z99' },
      { ...base, so_tk: '999000000302', date: '2026-12-03', loai_hinh: 'Z99' },
      { ...base, so_tk: '999000000303', date: '2026-12-04', loai_hinh: 'E54' },
      { ...base, so_tk: '999000000304', date: '2026-11-20', loai_hinh: 'Z99' },
    ];
    const data = buildReportData(rows, {
      roster: [],
      rules: E2.rules,
      ruleTimeline: TIMELINE,
      from: '2026-12-01',
      to: '2026-12-31',
    });

    expect(data.unknownTypeCodes).toEqual([{ code: 'Z99', count: 2, firstDate: '2026-12-02', lastDate: '2026-12-03' }]);
  });
});
