import { describe, expect, it } from 'vitest';

import {
  KPI_TIME_ZONE,
  diffInventory,
  dueRun,
  inventoryRange,
  isLate,
  localParts,
  nextRunAt,
  planBackfillRanges,
} from '../../server-v4/src/modules/declarations/ecusAutoSyncPlan.ts';

function makeConfig(autoOverrides = {}, enabled = true) {
  return {
    enabled,
    auto: {
      everyMinutes: 30,
      workStart: '07:00',
      workEnd: '19:00',
      workDays: [1, 2, 3, 4, 5, 6],
      nightlyTime: '03:00',
      dayWindowDays: 2,
      nightWindowDays: 7,
      inventoryMonths: 13,
      lateGraceDays: 3,
      lateTrackingSince: '',
      ...autoOverrides,
    },
  };
}

function makeState(overrides = {}) {
  return {
    lastNightlyDate: '',
    lastFrequentSlot: '',
    ...overrides,
  };
}

describe('localParts', () => {
  it('splits an ISO timestamp into Ho Chi Minh parts', () => {
    expect(localParts('2026-12-07T08:10:00+07:00')).toEqual({
      date: '2026-12-07',
      time: '08:10',
      weekday: 1,
      minutes: 490,
    });
  });

  it('converts from UTC to the KPI time zone', () => {
    expect(localParts('2026-12-07T01:10:00Z')).toEqual({
      date: '2026-12-07',
      time: '08:10',
      weekday: 1,
      minutes: 490,
    });
  });

  it('marks Sunday as weekday 7', () => {
    expect(localParts('2026-12-06T10:00:00+07:00').weekday).toBe(7);
  });

  it('exposes the zone constant', () => {
    expect(KPI_TIME_ZONE).toBe('Asia/Ho_Chi_Minh');
  });
});

describe('dueRun (design 6.2 table)', () => {
  it('row 1: empty state Mon 08:10 runs the missed nightly first', () => {
    const result = dueRun(makeConfig(), makeState(), '2026-12-07T08:10:00+07:00');
    expect(result).toEqual({
      kind: 'nightly',
      slot: '2026-12-07',
      window: { from: '2026-12-01', to: '2026-12-07' },
    });
  });

  it('row 2: nightly done, Mon 08:10 -> frequent slot 16', () => {
    const result = dueRun(
      makeConfig(),
      makeState({ lastNightlyDate: '2026-12-07' }),
      '2026-12-07T08:10:00+07:00',
    );
    expect(result).toEqual({
      kind: 'frequent',
      slot: '2026-12-07#16',
      window: { from: '2026-12-06', to: '2026-12-07' },
    });
  });

  it('row 3: same frequent slot at 08:29 -> none', () => {
    const result = dueRun(
      makeConfig(),
      makeState({ lastNightlyDate: '2026-12-07', lastFrequentSlot: '2026-12-07#16' }),
      '2026-12-07T08:29:00+07:00',
    );
    expect(result.kind).toBe('none');
  });

  it('row 4: next slot at 08:30 -> frequent slot 17', () => {
    const result = dueRun(
      makeConfig(),
      makeState({ lastNightlyDate: '2026-12-07', lastFrequentSlot: '2026-12-07#16' }),
      '2026-12-07T08:30:00+07:00',
    );
    expect(result).toEqual({
      kind: 'frequent',
      slot: '2026-12-07#17',
      window: { from: '2026-12-06', to: '2026-12-07' },
    });
  });

  it('row 5: before nightlyTime -> none', () => {
    const result = dueRun(
      makeConfig(),
      makeState({ lastNightlyDate: '2026-12-06' }),
      '2026-12-07T02:59:00+07:00',
    );
    expect(result.kind).toBe('none');
  });

  it('row 6: at nightlyTime -> nightly', () => {
    const result = dueRun(
      makeConfig(),
      makeState({ lastNightlyDate: '2026-12-06' }),
      '2026-12-07T03:00:00+07:00',
    );
    expect(result).toEqual({
      kind: 'nightly',
      slot: '2026-12-07',
      window: { from: '2026-12-01', to: '2026-12-07' },
    });
  });

  it('row 7: after workEnd -> none', () => {
    const result = dueRun(
      makeConfig(),
      makeState({ lastNightlyDate: '2026-12-07' }),
      '2026-12-07T19:01:00+07:00',
    );
    expect(result.kind).toBe('none');
  });

  it('row 8: Sunday is not a work day -> none', () => {
    const result = dueRun(
      makeConfig(),
      makeState({ lastNightlyDate: '2026-12-06' }),
      '2026-12-06T10:00:00+07:00',
    );
    expect(result.kind).toBe('none');
  });

  it('row 9: disabled -> none', () => {
    const result = dueRun(makeConfig({}, false), makeState(), '2026-12-07T08:10:00+07:00');
    expect(result.kind).toBe('none');
  });

  it('row 10: nightlyTime empty -> straight to frequent', () => {
    const result = dueRun(
      makeConfig({ nightlyTime: '' }),
      makeState(),
      '2026-12-07T08:10:00+07:00',
    );
    expect(result).toEqual({
      kind: 'frequent',
      slot: '2026-12-07#16',
      window: { from: '2026-12-06', to: '2026-12-07' },
    });
  });
});

describe('nextRunAt (design 6.2)', () => {
  it('finds the next frequent slot after the current one is done', () => {
    const result = nextRunAt(
      makeConfig(),
      makeState({ lastNightlyDate: '2026-12-07', lastFrequentSlot: '2026-12-07#16' }),
      '2026-12-07T08:10:00+07:00',
    );
    expect(result).toBe('2026-12-07T08:30+07:00');
  });

  it('jumps to the next nightly over a non-work day', () => {
    const result = nextRunAt(
      makeConfig(),
      makeState({ lastNightlyDate: '2026-12-05' }),
      '2026-12-05T19:05:00+07:00',
    );
    expect(result).toBe('2026-12-06T03:00+07:00');
  });

  it('returns null when disabled', () => {
    expect(nextRunAt(makeConfig({}, false), makeState(), '2026-12-07T08:10:00+07:00')).toBeNull();
  });
});

describe('inventoryRange (design 6.2)', () => {
  it('spans from the first day of the month inventoryMonths back to today', () => {
    expect(inventoryRange(makeConfig(), '2026-12-06T10:00:00+07:00')).toEqual({
      from: '2025-11-01',
      to: '2026-12-06',
    });
  });
});

describe('diffInventory (design 6.2)', () => {
  const rows = [
    { so_tk: '10123456789', ngay_dang_ky: '2026-10-08', mst: '0100000001' },
    { so_tk: '10123456790', ngay_dang_ky: '2026-10-07', mst: '0100000002' },
  ];

  it('returns one entry per unknown number sorted by date then number', () => {
    const result = diffInventory(rows, new Set(), { include: [], exclude: [] });
    expect(result).toEqual([
      { soTk: '10123456790', date: '2026-10-07' },
      { soTk: '10123456789', date: '2026-10-08' },
    ]);
  });

  it('skips numbers already known', () => {
    const result = diffInventory(rows, new Set(['10123456789']), { include: [], exclude: [] });
    expect(result).toEqual([{ soTk: '10123456790', date: '2026-10-07' }]);
  });

  // D3 (ECUS thật, 2026-12-07): số tờ khai từ ECUS dài 12 chữ số, còn kho lưu khoá 11 chữ số đầu
  // (normalizeDeclarationNumber của máy chủ). So sánh lệch độ dài làm mọi tờ đã có bị coi là thiếu:
  // kiểm kê báo thiếu 36.631/37.047 và lượt nào cũng tải lại 6 tháng cũ nhất.
  it('matches 12-digit ECUS numbers against the stored 11-digit key', () => {
    const ecusRows = [
      { so_tk: '107612345420', ngay_dang_ky: '2026-10-08', mst: '0100000001' },
      { so_tk: '107612345630', ngay_dang_ky: '2026-10-09', mst: '0100000001' },
    ];
    const result = diffInventory(ecusRows, new Set(['10761234542']), { include: [], exclude: [] });
    expect(result).toEqual([{ soTk: '10761234563', date: '2026-10-09' }]);
  });

  it('skips rows whose number normalizes to empty', () => {
    const result = diffInventory(
      [{ so_tk: 'abc', ngay_dang_ky: '2026-10-08', mst: '0100000001' }],
      new Set(),
      { include: [], exclude: [] },
    );
    expect(result).toEqual([]);
  });

  it('skips rows whose MST is excluded', () => {
    const result = diffInventory(rows, new Set(), { include: [], exclude: ['0100000001'] });
    expect(result).toEqual([{ soTk: '10123456790', date: '2026-10-07' }]);
  });

  it('skips rows whose MST is not in a non-empty include list', () => {
    const result = diffInventory(rows, new Set(), { include: ['0100000001'], exclude: [] });
    expect(result).toEqual([{ soTk: '10123456789', date: '2026-10-08' }]);
  });

  it('keeps the first date seen for a duplicated number', () => {
    const result = diffInventory(
      [
        { so_tk: '10123456789', ngay_dang_ky: '2026-10-08', mst: '0100000001' },
        { so_tk: '10123456789', ngay_dang_ky: '2026-10-09', mst: '0100000001' },
      ],
      new Set(),
      { include: [], exclude: [] },
    );
    expect(result).toEqual([{ soTk: '10123456789', date: '2026-10-08' }]);
  });
});

describe('planBackfillRanges (design 6.2)', () => {
  it('empty input -> no range', () => {
    expect(planBackfillRanges([], 31, 6)).toEqual({ ranges: [], deferred: 0 });
  });

  it('two close dates share one range', () => {
    expect(planBackfillRanges(['2026-10-08', '2026-10-22'], 31, 6)).toEqual({
      ranges: [{ from: '2026-10-08', to: '2026-10-22' }],
      deferred: 0,
    });
  });

  it('dates far apart split into one-day ranges', () => {
    expect(planBackfillRanges(['2026-08-01', '2026-10-08'], 31, 6)).toEqual({
      ranges: [
        { from: '2026-08-01', to: '2026-08-01' },
        { from: '2026-10-08', to: '2026-10-08' },
      ],
      deferred: 0,
    });
  });

  it('caps the number of ranges and counts the deferred dates', () => {
    const dates = [];
    let cursor = new Date(Date.UTC(2026, 0, 1));
    for (let index = 0; index < 8; index += 1) {
      dates.push(cursor.toISOString().slice(0, 10));
      cursor = new Date(cursor.getTime() + 40 * 24 * 60 * 60 * 1000);
    }
    const result = planBackfillRanges(dates, 31, 6);
    expect(result.ranges).toHaveLength(6);
    expect(result.deferred).toBe(2);
  });

  it('collapses duplicate dates', () => {
    expect(planBackfillRanges(['2026-10-08', '2026-10-08'], 31, 6)).toEqual({
      ranges: [{ from: '2026-10-08', to: '2026-10-08' }],
      deferred: 0,
    });
  });
});

describe('isLate (design 6.2, grace 3)', () => {
  it('stored on the last grace day is not late', () => {
    expect(isLate('2026-11-30', '2026-12-03', 3)).toBe(false);
  });

  it('stored one day after the grace window is late', () => {
    expect(isLate('2026-11-30', '2026-12-04', 3)).toBe(true);
  });

  it('stored inside the same month is not late', () => {
    expect(isLate('2026-12-01', '2026-12-31', 3)).toBe(false);
  });

  it('empty declared date is never late', () => {
    expect(isLate('', '2026-12-31', 3)).toBe(false);
  });
});
