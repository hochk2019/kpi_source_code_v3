import { describe, expect, it } from 'vitest';

import { emptyAutoSyncState, normalizeAutoSyncState } from '../../server-v4/src/modules/declarations/ecusAutoSyncState.ts';

describe('normalizeAutoSyncState', () => {
  it('null input gives the empty state', () => {
    expect(normalizeAutoSyncState(null)).toEqual(emptyAutoSyncState());
  });

  it('undefined and non-object input give the empty state', () => {
    expect(normalizeAutoSyncState(undefined)).toEqual(emptyAutoSyncState());
    expect(normalizeAutoSyncState('junk')).toEqual(emptyAutoSyncState());
  });

  it('empty state has the documented shape', () => {
    expect(emptyAutoSyncState()).toEqual({
      lastAttemptAt: '',
      lastSuccessAt: '',
      lastRunKind: '',
      lastError: '',
      consecutiveFailures: 0,
      lastNightlyDate: '',
      lastFrequentSlot: '',
      lastInventory: { at: '', checked: 0, missing: 0, backfilled: 0, deferred: 0 },
      unresolved: {},
      lateArrivals: [],
      lastLateScanAt: '',
      ackFailureAt: '',
      ackLateAt: '',
    });
  });

  it('keeps valid fields of a stored state', () => {
    const stored = {
      lastAttemptAt: '2026-12-07T03:00:00+07:00',
      lastSuccessAt: '2026-12-07T03:04:00+07:00',
      lastRunKind: 'nightly',
      lastError: '',
      consecutiveFailures: 2,
      lastNightlyDate: '2026-12-07',
      lastFrequentSlot: '2026-12-07#16',
      lastInventory: { at: '2026-12-07T03:01:00+07:00', checked: 100, missing: 2, backfilled: 1, deferred: 0 },
      unresolved: { '10123456789': 1 },
      lateArrivals: [{ at: '2026-12-07T03:02:00+07:00', months: [{ month: '2026-10', count: 12 }] }],
      lastLateScanAt: '2026-12-07T03:00:00+07:00',
      ackFailureAt: '',
      ackLateAt: '',
    };
    expect(normalizeAutoSyncState(stored)).toEqual(stored);
  });

  it('falls back field by field for invalid values', () => {
    const result = normalizeAutoSyncState({
      lastAttemptAt: 42,
      consecutiveFailures: 'many',
      lastInventory: { at: 1, checked: 'x' },
      unresolved: 'junk',
      lateArrivals: 'junk',
    });
    expect(result.lastAttemptAt).toBe('');
    expect(result.consecutiveFailures).toBe(0);
    expect(result.lastInventory).toEqual({ at: '', checked: 0, missing: 0, backfilled: 0, deferred: 0 });
    expect(result.unresolved).toEqual({});
    expect(result.lateArrivals).toEqual([]);
  });

  it('keeps at most 20 lateArrivals entries', () => {
    const lateArrivals = [];
    for (let index = 0; index < 25; index += 1) {
      lateArrivals.push({ at: `2026-12-${String(index + 1).padStart(2, '0')}T03:00:00+07:00`, months: [] });
    }
    const result = normalizeAutoSyncState({ lateArrivals });
    expect(result.lateArrivals).toHaveLength(20);
    expect(result.lateArrivals[0].at).toBe(lateArrivals[0].at);
  });

  it('keeps at most 200 unresolved entries', () => {
    const unresolved = {};
    for (let index = 0; index < 250; index += 1) {
      unresolved[`1000000000${index}`] = 1;
    }
    const result = normalizeAutoSyncState({ unresolved });
    expect(Object.keys(result.unresolved)).toHaveLength(200);
  });

  it('drops malformed lateArrivals entries', () => {
    const result = normalizeAutoSyncState({
      lateArrivals: [
        { at: '2026-12-07T03:00:00+07:00', months: [{ month: '2026-10', count: 12 }] },
        { at: 42 },
        'junk',
        { at: '2026-12-06T03:00:00+07:00', months: [{ month: 5, count: 'x' }] },
      ],
    });
    expect(result.lateArrivals).toEqual([
      { at: '2026-12-07T03:00:00+07:00', months: [{ month: '2026-10', count: 12 }] },
      { at: '2026-12-06T03:00:00+07:00', months: [] },
    ]);
  });

  it('drops non-numeric unresolved counts', () => {
    const result = normalizeAutoSyncState({
      unresolved: { '10123456789': 2, bad: 'x', '10123456790': 0 },
    });
    expect(result.unresolved).toEqual({ '10123456789': 2, '10123456790': 0 });
  });
});
