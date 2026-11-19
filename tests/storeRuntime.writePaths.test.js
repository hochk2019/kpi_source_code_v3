import { afterEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';

vi.mock('../src/lib/storageClient.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    setItem: vi.fn(actual.setItem),
    updateCachedItem: vi.fn(actual.updateCachedItem),
  };
});

import * as storageClient from '../src/lib/storageClient.js';
import { DECL_KEY, pushImportLog, setData } from '../src/lib/storeRuntime.js';

describe('storeRuntime write paths (W10/W11)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(storageClient.setItem).mockClear();
    vi.mocked(storageClient.updateCachedItem).mockClear();
  });

  it('pushImportLog is a no-op: no setItem, no fetch', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    vi.spyOn(console, 'debug').mockImplementation(() => {});
    expect(() => pushImportLog({ msg: 'x', kind: 'manual-import', actor: 'tester' })).not.toThrow();
    expect(() => pushImportLog('plain', { a: 1 })).not.toThrow();
    expect(storageClient.setItem).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('setData only updates the cache and never calls the network', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    const rows = [{ so_tk: '1', ngay_dk: '2026-01-01' }];
    await setData(rows);
    expect(storageClient.updateCachedItem).toHaveBeenCalledWith(DECL_KEY, JSON.stringify(rows));
    expect(storageClient.setItem).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('property: setData/pushImportLog never issue PUT to decl_rows_v1 or import_logs_v1', async () => {
    // **Validates: Requirements 7.6**
    vi.spyOn(console, 'debug').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.record({ so_tk: fc.string(), agency: fc.string() }), { minLength: 1, maxLength: 50 }),
        async (rows) => {
          await setData(rows);
          pushImportLog({ msg: 'm', updatedDeclarations: rows });
          const puts = fetchSpy.mock.calls.filter(([, o]) => String(o?.method).toUpperCase() === 'PUT');
          expect(puts).toHaveLength(0);
        },
      ),
      { numRuns: 200 },
    );
  });
});
