import { describe, expect, it } from 'vitest';

import {
  filterSlips,
  formatPoints,
  monthLabel,
  monthNumbers,
  nearestEarlierMonth,
  shiftMonth,
  staffTotalChange,
} from '@/components/point-slips/model/slipView.js';

// Design 5.2/5.4: ky vong tinh tay tu bang vi du cua design, khong tinh lai theo cach cua code.

describe('formatPoints', () => {
  it('năm ví dụ của design 5.2', () => {
    expect(formatPoints(1.5)).toBe('+1,5');
    expect(formatPoints(-1.5)).toBe('−1,5');
    expect(formatPoints(0)).toBe('0,0');
    expect(formatPoints(0.05)).toBe('+0,05');
    expect(formatPoints(10)).toBe('+10,0');
  });
});

describe('monthLabel', () => {
  it('bỏ số 0 đầu tháng', () => {
    expect(monthLabel('2026-11')).toBe('Tháng 11/2026');
    expect(monthLabel('2026-01')).toBe('Tháng 1/2026');
  });
});

describe('shiftMonth', () => {
  it('qua năm cả hai chiều', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-11', 1)).toBe('2026-12');
    expect(shiftMonth('2026-11', -1)).toBe('2026-10');
  });
});

describe('nearestEarlierMonth', () => {
  it('tháng gần nhất phía trước có phiếu, bỏ qua tháng 0 phiếu', () => {
    const counts = { '2026-09': 3, '2026-10': 0, '2026-11': 5 };
    expect(nearestEarlierMonth(counts, '2026-12')).toBe('2026-11');
    expect(nearestEarlierMonth(counts, '2026-11')).toBe('2026-09');
  });
  it('không có tháng nào trước đó có phiếu thì null', () => {
    expect(nearestEarlierMonth({ '2026-11': 5 }, '2026-11')).toBe(null);
    expect(nearestEarlierMonth({}, '2026-11')).toBe(null);
    expect(nearestEarlierMonth({ '2026-10': 0 }, '2026-11')).toBe(null);
  });
});

const slip = (over) => ({
  id: 'x', staffName: 'Trần Văn Minh', teamName: 'Tổ 1', optionKey: 'support_fixed',
  fullLabel: 'Hỗ trợ (thông quan luồng xanh)', status: 'approved', totalPoints: 2,
  references: [], companyName: '', note: '', month: '2026-11', ...over,
});

describe('monthNumbers', () => {
  it('chỉ phiếu đã duyệt tính vào ba tổng điểm; chờ duyệt vẫn đếm', () => {
    const items = [
      slip({ id: 'a', totalPoints: 2 }),
      slip({ id: 'b', totalPoints: -1.5 }),
      slip({ id: 'c', totalPoints: 5, status: 'pending' }),
      slip({ id: 'd', totalPoints: 10, status: 'rejected' }),
    ];
    expect(monthNumbers(items)).toEqual({ total: 4, pending: 1, plus: 2, minus: -1.5, net: 0.5 });
  });
  it('tháng rỗng', () => {
    expect(monthNumbers([])).toEqual({ total: 0, pending: 0, plus: 0, minus: 0, net: 0 });
  });
});

describe('filterSlips', () => {
  const items = [
    slip({ id: 'a', staffName: 'Đặng Thu Hà', teamName: 'Tổ 2', note: 'ho tro khach' }),
    slip({ id: 'b', staffName: 'Trần Văn Minh', teamName: 'Tổ 1', optionKey: 'cancel_staff', fullLabel: 'Huỷ tờ khai — Do lỗi nhân viên', totalPoints: -1.5, references: ['309211514530'] }),
    slip({ id: 'c', staffName: 'Trần Văn Minh', teamName: 'Tổ 1', status: 'pending', note: 'cho duyet' }),
  ];
  const viewer = { kind: 'submitter', staffName: 'Trần Văn Minh' };
  const base = { month: '', q: '', status: '', team: '', group: '', staff: '', mine: false, slip: '', new: false, ref: '' };
  const ids = (rows) => rows.map((row) => row.id);

  it('không lọc thì giữ nguyên', () => {
    expect(ids(filterSlips(items, base, viewer))).toEqual(['a', 'b', 'c']);
  });
  it('lọc theo status', () => {
    expect(ids(filterSlips(items, { ...base, status: 'pending' }, viewer))).toEqual(['c']);
  });
  it('lọc theo team', () => {
    expect(ids(filterSlips(items, { ...base, team: 'Tổ 2' }, viewer))).toEqual(['a']);
  });
  it('lọc theo group qua catalog loại phiếu', () => {
    expect(ids(filterSlips(items, { ...base, group: 'cancel' }, viewer))).toEqual(['b']);
    expect(ids(filterSlips(items, { ...base, group: 'support' }, viewer))).toEqual(['a', 'c']);
  });
  it('lọc theo staff đúng tên chính', () => {
    expect(ids(filterSlips(items, { ...base, staff: 'Đặng Thu Hà' }, viewer))).toEqual(['a']);
  });
  it('mine chỉ giữ phiếu của viewer.staffName', () => {
    expect(ids(filterSlips(items, { ...base, mine: true }, viewer))).toEqual(['b', 'c']);
  });
  it('q không dấu: "thu ha" tìm thấy Đặng Thu Hà', () => {
    expect(ids(filterSlips(items, { ...base, q: 'thu ha' }, viewer))).toEqual(['a']);
  });
  it('q khớp số tờ khai và ghi chú', () => {
    expect(ids(filterSlips(items, { ...base, q: '309211514530' }, viewer))).toEqual(['b']);
    expect(ids(filterSlips(items, { ...base, q: 'cho duyet' }, viewer))).toEqual(['c']);
  });
  it('q khớp nhãn loại phiếu không dấu', () => {
    expect(ids(filterSlips(items, { ...base, q: 'huy to khai' }, viewer))).toEqual(['b']);
  });
});

describe('staffTotalChange', () => {
  it('chỉ phiếu đã duyệt của người đó trong tháng, loại phiếu đang sửa', () => {
    const items = [
      slip({ id: 'a', totalPoints: 2, month: '2026-11' }),
      slip({ id: 'b', totalPoints: 3, month: '2026-11', status: 'pending' }),
      slip({ id: 'c', totalPoints: 5, month: '2026-10' }),
      slip({ id: 'd', totalPoints: 7, month: '2026-11', staffName: 'Khác' }),
    ];
    // before: chi phieu a (approved, Minh, thang 11) = 2; sua a voi total moi 6 -> after 6.
    expect(staffTotalChange(items, 'Trần Văn Minh', '2026-11', 'a', 6)).toEqual({ before: 2, after: 6 });
    // them moi (khong id dang sua): before 2, them 4 -> after 6? before van 2, after = 2 + 4.
    expect(staffTotalChange(items, 'Trần Văn Minh', '2026-11', '', 4)).toEqual({ before: 2, after: 6 });
  });
});
