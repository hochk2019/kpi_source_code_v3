import { describe, expect, it } from 'vitest';

import { createPostgresEcusOperatorsStore } from '../../server-v4/src/modules/ecus-operators/postgresEcusOperatorsStore.ts';

function fakePool(handlers = []) {
  const calls = [];
  return {
    calls,
    async query(text, params) {
      calls.push({ text, params });
      for (const handler of handlers) {
        if (text.includes(handler.match)) {
          return handler.result;
        }
      }
      return { rows: [], rowCount: 0 };
    },
  };
}

const factsRow = (overrides = {}) => ({
  declarationNo: '10887527550',
  isImportXml: false,
  officialPc: 'MRHOC',
  officialAt: '2026-12-01 17:13:12',
  officialLocal: true,
  provisionalPc: 'MRHOC',
  provisionalAt: '2026-12-01 15:24:01',
  draftPc: 'MRHOC',
  draftFields: 31,
  draftLastAt: '2026-12-01 15:23:57',
  ...overrides,
});

describe('postgresEcusOperatorsStore.upsertFacts (design 5.1)', () => {
  it('upserts rows in one parameterised statement and returns the affected count', async () => {
    const pool = fakePool([{ match: 'INSERT INTO declaration_operators', result: { rows: [], rowCount: 2 } }]);
    const store = createPostgresEcusOperatorsStore({ pool });
    const stored = await store.upsertFacts([factsRow(), factsRow({ declarationNo: '10886368475' })], '2026-12-07T00:00:00.000Z');
    expect(stored).toBe(2);
    expect(pool.calls).toHaveLength(1);
    const { text, params } = pool.calls[0];
    expect(text).toContain('ON CONFLICT (declaration_no) DO UPDATE');
    expect(text).toContain('unnest');
    expect(params[0]).toEqual(['10887527550', '10886368475']);
    expect(params[2]).toEqual(['MRHOC', 'MRHOC']);
    expect(params[10]).toBe('2026-12-07T00:00:00.000Z');
    expect(params).toHaveLength(11);
  });

  it('does not query for an empty input', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    expect(await store.upsertFacts([], '2026-12-07T00:00:00.000Z')).toBe(0);
    expect(pool.calls).toHaveLength(0);
  });
});

describe('postgresEcusOperatorsStore.ensureMachines (design 5.1)', () => {
  it('inserts only missing machines and returns the added names', async () => {
    const pool = fakePool([
      { match: 'INSERT INTO ecus_machines', result: { rows: [{ pc_name: 'MRHOC' }], rowCount: 1 } },
    ]);
    const store = createPostgresEcusOperatorsStore({ pool });
    const added = await store.ensureMachines(['MRHOC', 'PG3-PC', 'MRHOC', ' '], 'operator-sync', '2026-12-07T00:00:00.000Z');
    expect(added).toEqual(['MRHOC']);
    expect(pool.calls).toHaveLength(1);
    expect(pool.calls[0].text).toContain('ON CONFLICT (pc_name) DO NOTHING');
    expect(pool.calls[0].params[0]).toEqual(['MRHOC', 'PG3-PC']);
    expect(pool.calls[0].params[1]).toBe('operator-sync');
  });

  it('does not query for an empty input', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    expect(await store.ensureMachines([], 'x', 'y')).toEqual([]);
    expect(pool.calls).toHaveLength(0);
  });
});
