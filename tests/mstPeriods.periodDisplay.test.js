import { describe, expect, it } from 'vitest';

import { filterItems, rangeText, stateLabel } from '@/components/mst-periods/model/periodDisplay.js';

const TODAY = '2026-11-28';

// Sáu MST đủ các trạng thái; mỗi bộ lọc chọn một tập đã biết trước.
const periodRef = (person_import, person_export, team) => ({ person_import, person_export, team });
const ITEMS = [
  {
    mst: '0101111111',
    company: 'Công ty Playwright Alpha',
    state: 'assigned',
    origin: 'manual',
    current: periodRef('Nguyễn Thị Hương', 'Trần Văn Minh', 'Tổ 1'),
    latest: periodRef('Nguyễn Thị Hương', 'Trần Văn Minh', 'Tổ 1'),
    lastChangedAt: '2026-11-25T08:00:00.000Z',
  },
  {
    mst: '0102222222',
    company: 'Công ty Beta',
    state: 'pending',
    origin: 'import',
    current: periodRef('', '', ''),
    latest: periodRef('', '', ''),
    lastChangedAt: '2026-11-27T08:00:00.000Z',
  },
  {
    mst: '0103333333',
    company: 'Công ty Gamma',
    state: 'partial',
    origin: 'manual',
    current: periodRef('Lê Thị Mai', '', 'Tổ 2'),
    latest: periodRef('Lê Thị Mai', '', 'Tổ 2'),
    lastChangedAt: '2026-11-10T08:00:00.000Z',
  },
  {
    mst: '0104444444',
    company: 'Công ty Delta',
    state: 'expired',
    origin: 'manual',
    current: null,
    latest: periodRef('Phạm Quốc Bảo', 'Vũ Đức Thắng', 'Tổ 3'),
    lastChangedAt: '2026-10-01T08:00:00.000Z',
  },
  {
    mst: '0105555555',
    company: 'Công ty Playwright Epsilon',
    state: 'conflict',
    origin: 'import',
    current: periodRef('Nguyễn Thị Hương', '', 'Tổ 1'),
    latest: periodRef('Nguyễn Thị Hương', '', 'Tổ 1'),
    lastChangedAt: null,
  },
  {
    mst: '0106666666',
    company: 'Công ty Zeta',
    state: 'assigned',
    origin: 'manual',
    current: periodRef('Đỗ Thị Lan', 'Vũ Đức Thắng', 'Tổ 3'),
    latest: periodRef('Đỗ Thị Lan', 'Vũ Đức Thắng', 'Tổ 3'),
    lastChangedAt: '2026-11-21T08:00:00.000Z',
  },
  {
    mst: '0107777777',
    company: 'Công ty Alias',
    state: 'assigned',
    origin: 'import',
    current: periodRef('Hà bé', '', 'Tổ 1'),
    latest: periodRef('Hà bé', '', 'Tổ 1'),
    lastChangedAt: '2026-11-20T08:00:00.000Z',
  },
];
const mstsOf = (items) => items.map((item) => item.mst);

describe('rangeText', () => {
  it.each([
    [{ effective_from: '', effective_to: '' }, 'Từ đầu → nay'],
    [{ effective_from: '2026-01-01', effective_to: '' }, '01/01/2026 → nay'],
    [{ effective_from: '', effective_to: '2026-06-30' }, 'Từ đầu → 30/06/2026'],
    [{ effective_from: '2026-01-01', effective_to: '2026-06-30' }, '01/01/2026 → 30/06/2026'],
  ])('rangeText(%j) → %s', (period, expected) => {
    expect(rangeText(period)).toBe(expected);
  });
});

describe('filterItems', () => {
  it('tìm theo tên viết tắt mới của MST', () => {
    const item = { ...ITEMS[0], shortName: 'Đại An GL' };
    expect(filterItems([item], { q: 'dai an gl' }, TODAY)).toEqual([item]);
  });
  it('không có bộ lọc nào → giữ nguyên toàn bộ', () => {
    expect(mstsOf(filterItems(ITEMS, {}, TODAY))).toEqual([
      '0101111111',
      '0102222222',
      '0103333333',
      '0104444444',
      '0105555555',
      '0106666666',
      '0107777777',
    ]);
  });

  it('lọc theo state pending', () => {
    expect(mstsOf(filterItems(ITEMS, { state: 'pending' }, TODAY))).toEqual(['0102222222']);
  });

  it('lọc theo q "playwright" khớp tên công ty, không phân biệt hoa thường', () => {
    expect(mstsOf(filterItems(ITEMS, { q: 'playwright' }, TODAY))).toEqual(['0101111111', '0105555555']);
  });

  it('lọc theo q không dấu vẫn khớp tên người có dấu (nguyen → Nguyễn)', () => {
    expect(mstsOf(filterItems(ITEMS, { q: 'nguyen' }, TODAY))).toEqual(['0101111111', '0105555555']);
  });

  it('lọc theo q khớp người chỉ còn ở latest (MST hết giai đoạn, current null)', () => {
    expect(mstsOf(filterItems(ITEMS, { q: 'thang' }, TODAY))).toEqual(['0104444444', '0106666666']);
  });

  it('lọc theo q khớp cả MST', () => {
    expect(mstsOf(filterItems(ITEMS, { q: '0103333' }, TODAY))).toEqual(['0103333333']);
  });

  it('lọc theo staff khớp chính xác người của current', () => {
    expect(mstsOf(filterItems(ITEMS, { staff: 'Nguyễn Thị Hương' }, TODAY))).toEqual(['0101111111', '0105555555']);
  });

  it('lọc theo staff khớp người chỉ còn ở latest (MST hết giai đoạn, current null)', () => {
    expect(mstsOf(filterItems(ITEMS, { staff: 'Phạm Quốc Bảo' }, TODAY))).toEqual(['0104444444']);
  });

  it('lọc theo staff không khớp khi chỉ gần giống', () => {
    expect(mstsOf(filterItems(ITEMS, { staff: 'Nguyễn Hương' }, TODAY))).toEqual([]);
  });

  it('lọc theo staff qua resolver: tên đầy đủ khớp hàng lưu bí danh', () => {
    const keyOf = (name) => ({ 'Đặng Thu Hà': 'Đặng Thu Hà', 'Hà bé': 'Đặng Thu Hà' })[name] ?? null;
    expect(mstsOf(filterItems(ITEMS, { staff: 'Đặng Thu Hà' }, TODAY, keyOf))).toEqual(['0107777777']);
  });

  it('lọc theo staff qua resolver: góc nhìn ngược (nhập bí danh khớp hàng tên đầy đủ)', () => {
    const keyOf = (name) => ({ 'Nguyễn Thị Hương': 'Nguyễn Thị Hương', 'Hương': 'Nguyễn Thị Hương' })[name] ?? null;
    expect(mstsOf(filterItems(ITEMS, { staff: 'Hương' }, TODAY, keyOf))).toEqual(['0101111111', '0105555555']);
  });

  it('không resolver: bí danh không khớp tên đầy đủ (giữ nguyên hành vi cũ)', () => {
    expect(mstsOf(filterItems(ITEMS, { staff: 'Hà bé' }, TODAY))).toEqual(['0107777777']);
    expect(mstsOf(filterItems(ITEMS, { staff: 'Đặng Thu Hà' }, TODAY))).toEqual([]);
  });

  it('resolver không làm tên gần giống khớp bừa', () => {
    const keyOf = (name) => ({ 'Nguyễn Thị Hương': 'k1' })[name] ?? null;
    expect(mstsOf(filterItems(ITEMS, { staff: 'Nguyễn Hương' }, TODAY, keyOf))).toEqual([]);
  });

  it('lọc theo team khớp cả team của latest', () => {
    expect(mstsOf(filterItems(ITEMS, { team: 'Tổ 3' }, TODAY))).toEqual(['0104444444', '0106666666']);
  });

  it('lọc theo origin import', () => {
    expect(mstsOf(filterItems(ITEMS, { origin: 'import' }, TODAY))).toEqual(['0102222222', '0105555555', '0107777777']);
  });

  it('lọc theo changed 7 ngày: gồm cả mốc đúng 7 ngày trước, loại mốc cũ hơn và mục không có ngày', () => {
    expect(mstsOf(filterItems(ITEMS, { changed: '7' }, TODAY))).toEqual(['0101111111', '0102222222', '0106666666']);
  });

  it('lọc theo changed 30 ngày', () => {
    expect(mstsOf(filterItems(ITEMS, { changed: '30' }, TODAY))).toEqual([
      '0101111111',
      '0102222222',
      '0103333333',
      '0106666666',
      '0107777777',
    ]);
  });

  it('kết hợp nhiều chiều lọc', () => {
    expect(mstsOf(filterItems(ITEMS, { state: 'assigned', team: 'Tổ 3', changed: '7' }, TODAY))).toEqual(['0106666666']);
  });

  it('5.000 mục lọc nhiều chiều xong trong dưới 50ms', () => {
    const big = [];
    for (let index = 0; index < 5000; index += 1) {
      const rest = index % 5;
      big.push({
        mst: `01999${String(index).padStart(5, '0')}`,
        company: `Công ty Số ${index}`,
        state: ['assigned', 'pending', 'partial', 'expired', 'conflict'][rest],
        origin: index % 2 === 0 ? 'import' : 'manual',
        current: periodRef(index % 3 === 0 ? 'Nguyễn Thị Hương' : 'Lê Thị Mai', '', `Tổ ${(index % 4) + 1}`),
        latest: periodRef(index % 3 === 0 ? 'Nguyễn Thị Hương' : 'Lê Thị Mai', '', `Tổ ${(index % 4) + 1}`),
        lastChangedAt: index % 2 === 0 ? '2026-11-25T08:00:00.000Z' : '2026-01-01T08:00:00.000Z',
      });
    }

    const started = performance.now();
    const result = filterItems(big, { state: 'assigned', q: 'nguyen', team: 'Tổ 2', changed: '7' }, TODAY);
    const elapsed = performance.now() - started;

    expect(elapsed).toBeLessThan(50);
    expect(Array.isArray(result)).toBe(true);
  });
});

describe('stateLabel', () => {
  it.each([
    [{ state: 'assigned', missing: null }, 'Đã gán'],
    [{ state: 'pending', missing: null }, 'Chờ gán'],
    [{ state: 'partial', missing: 'import' }, 'Thiếu người nhập'],
    [{ state: 'partial', missing: 'export' }, 'Thiếu người xuất'],
    [{ state: 'expired', missing: null }, 'Hết giai đoạn'],
    [{ state: 'conflict', missing: null }, 'Xung đột'],
  ])('stateLabel(%j) → %s', (input, expected) => {
    expect(stateLabel(input)).toBe(expected);
  });
});
