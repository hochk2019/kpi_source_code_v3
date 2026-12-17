import { describe, expect, it, vi } from 'vitest';

import {
  IMPORT_SNAPSHOT_MAX_ENTRIES,
  IMPORT_SNAPSHOT_TTL_MS,
  ImportSnapshotCache,
} from '../../server-v4/src/modules/declarations/declarationsImportSnapshotCache.ts';

const baseSnapshot = {
  previewHash: 'hash-a',
  rawRows: [{ so_tk: '1' }],
  fetched: 1,
  range: { from: '2026-01-01', to: '2026-01-31' },
  includeTaxCodes: [] as string[],
  excludeTaxCodes: [] as string[],
};

const lookupKey = (hash: string) => ({
  previewHash: hash,
  range: baseSnapshot.range,
  includeTaxCodes: [] as string[],
  excludeTaxCodes: [] as string[],
});

describe('ImportSnapshotCache', () => {
  it('1 — put rồi take đúng khóa, take không xóa', () => {
    const cache = new ImportSnapshotCache();
    cache.put(baseSnapshot);
    const taken = cache.take(lookupKey('hash-a'));
    expect(taken?.previewHash).toBe('hash-a');
    expect(cache.size()).toBe(1);
  });

  it('2 — take lệch range.to', () => {
    const cache = new ImportSnapshotCache();
    cache.put(baseSnapshot);
    expect(
      cache.take({
        ...lookupKey('hash-a'),
        range: { from: '2026-01-01', to: '2026-02-01' },
      }),
    ).toBeNull();
  });

  it('3 — take lệch includeTaxCodes', () => {
    const cache = new ImportSnapshotCache();
    cache.put(baseSnapshot);
    expect(
      cache.take({
        ...lookupKey('hash-a'),
        includeTaxCodes: ['0100000001'],
      }),
    ).toBeNull();
  });

  it('4 — TTL 30 phút', () => {
    let nowMs = 1_000;
    const cache = new ImportSnapshotCache({ now: () => nowMs, ttlMs: IMPORT_SNAPSHOT_TTL_MS });
    cache.put(baseSnapshot);
    nowMs += IMPORT_SNAPSHOT_TTL_MS;
    expect(cache.take(lookupKey('hash-a'))).not.toBeNull();
    nowMs += 1;
    expect(cache.take(lookupKey('hash-a'))).toBeNull();
  });

  it('5 — tối đa 5 entry, bỏ bản cũ nhất', () => {
    let nowMs = 0;
    const cache = new ImportSnapshotCache({
      now: () => nowMs,
      maxEntries: IMPORT_SNAPSHOT_MAX_ENTRIES,
    });
    for (let i = 0; i < 6; i += 1) {
      nowMs += 1;
      cache.put({ ...baseSnapshot, previewHash: `hash-${i}`, rawRows: [{ i }] });
    }
    expect(cache.size()).toBe(5);
    expect(cache.take(lookupKey('hash-0'))).toBeNull();
    expect(cache.take(lookupKey('hash-5'))?.previewHash).toBe('hash-5');
  });

  it('6 — delete', () => {
    const cache = new ImportSnapshotCache();
    cache.put(baseSnapshot);
    cache.delete('hash-a');
    expect(cache.take(lookupKey('hash-a'))).toBeNull();
    expect(cache.size()).toBe(0);
  });
});