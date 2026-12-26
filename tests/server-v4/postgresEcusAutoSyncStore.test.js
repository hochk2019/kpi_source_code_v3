import { describe, expect, it } from 'vitest';

import { PostgresEcusAutoSyncStore } from '../../server-v4/src/modules/declarations/postgresEcusAutoSyncStore.ts';
import { emptyAutoSyncState } from '../../server-v4/src/modules/declarations/ecusAutoSyncState.ts';

function makeFakePool(handlers = {}) {
  const queries = [];
  const clients = [];
  const pool = {
    queries,
    async query(text, params) {
      queries.push({ text, params });
      const handler = handlers.poolQuery;
      return handler ? handler(text, params) : { rows: [] };
    },
    async connect() {
      const clientQueries = [];
      const client = {
        clientQueries,
        released: false,
        async query(text, params) {
          clientQueries.push({ text, params });
          const handler = handlers.clientQuery;
          return handler ? handler(text, params) : { rows: [] };
        },
        release() {
          this.released = true;
        },
      };
      clients.push(client);
      return client;
    },
  };
  return { pool, clients };
}

describe('PostgresEcusAutoSyncStore.withRunLock (design 6.4)', () => {
  it('lock query returns true: fn runs, unlock is called, the client is released', async () => {
    const { pool, clients } = makeFakePool({
      clientQuery: (text) => {
        if (/pg_try_advisory_lock/u.test(text)) {
          return { rows: [{ pg_try_advisory_lock: true }] };
        }
        return { rows: [] };
      },
    });
    const store = new PostgresEcusAutoSyncStore(pool);

    let fnRan = false;
    const result = await store.withRunLock(async () => {
      fnRan = true;
      return 'gia-tri';
    });

    expect(fnRan).toBe(true);
    expect(result).toEqual({ ran: true, value: 'gia-tri' });
    const client = clients[0];
    expect(client.clientQueries.some((q) => /pg_try_advisory_lock/u.test(q.text))).toBe(true);
    expect(client.clientQueries.some((q) => /pg_advisory_unlock/u.test(q.text))).toBe(true);
    expect(client.released).toBe(true);
  });

  it('lock query returns false: { ran: false }, fn not called, the client is released', async () => {
    const { pool, clients } = makeFakePool({
      clientQuery: () => ({ rows: [{ pg_try_advisory_lock: false }] }),
    });
    const store = new PostgresEcusAutoSyncStore(pool);

    let fnRan = false;
    const result = await store.withRunLock(async () => {
      fnRan = true;
    });

    expect(result).toEqual({ ran: false });
    expect(fnRan).toBe(false);
    expect(clients[0].released).toBe(true);
  });

  it('fn throws: unlock and release still happen, the error is thrown on', async () => {
    const { pool, clients } = makeFakePool({
      clientQuery: (text) => {
        if (/pg_try_advisory_lock/u.test(text)) {
          return { rows: [{ pg_try_advisory_lock: true }] };
        }
        return { rows: [] };
      },
    });
    const store = new PostgresEcusAutoSyncStore(pool);

    await expect(
      store.withRunLock(async () => {
        throw new Error('sap giua chung');
      }),
    ).rejects.toThrow('sap giua chung');

    const client = clients[0];
    expect(client.clientQueries.some((q) => /pg_advisory_unlock/u.test(q.text))).toBe(true);
    expect(client.released).toBe(true);
  });
});

describe('PostgresEcusAutoSyncStore.readKnownNumbers (design 6.4)', () => {
  it("readKnownNumbers('2025-11-01'): one query from 2025-10-01, one for delete.hard events; both id shapes give the digits", async () => {
    const { pool } = makeFakePool({
      poolQuery: (text) => {
        if (/declaration_events/iu.test(text)) {
          return { rows: [{ declaration_id: 'decl-10859201766' }, { declaration_id: 'decl-10859201766_a' },
            { declaration_id: 'uuid', declaration_no: '10859201767' }] };
        }
        if (/\bdeclarations\b/iu.test(text)) {
          return { rows: [{ declaration_no: '10777888999' }] };
        }
        return { rows: [] };
      },
    });
    const store = new PostgresEcusAutoSyncStore(pool);

    const known = await store.readKnownNumbers('2025-11-01');

    expect(known).toBeInstanceOf(Set);
    expect(known.has('10777888999')).toBe(true);
    expect(known.has('10859201766')).toBe(true);
    expect(known.has('10859201767')).toBe(true);

    const declQuery = pool.queries.find((q) => /\bdeclarations\b/iu.test(q.text) && !/declaration_events/iu.test(q.text));
    const eventsQuery = pool.queries.find((q) => /declaration_events/iu.test(q.text));
    expect(declQuery).toBeTruthy();
    expect(eventsQuery).toBeTruthy();
    // 2025-11-01 minus 31 days is 2025-10-01
    expect(declQuery.params).toEqual(['2025-10-01']);
    expect(eventsQuery.text).toMatch(/delete\.hard/u);
  });
});

describe('PostgresEcusAutoSyncStore.markLateArrivals (design 6.4)', () => {
  it('runs the statement of design 6.4 with parameters in the order since, grace, trackingSince; rows mapped to { month, count }', async () => {
    const { pool } = makeFakePool({
      poolQuery: () => ({ rows: [{ month: '2026-10', count: 3 }, { month: '2026-11', count: 1 }] }),
    });
    const store = new PostgresEcusAutoSyncStore(pool);

    const months = await store.markLateArrivals({ since: '2026-12-01T00:00:00.000Z', graceDays: 3, trackingSince: '2026-11-01' });

    expect(months).toEqual([
      { month: '2026-10', count: 3 },
      { month: '2026-11', count: 1 },
    ]);
    expect(pool.queries).toHaveLength(1);
    const { text, params } = pool.queries[0];
    expect(text).toMatch(/UPDATE declarations SET late_arrival_at = NOW\(\)/iu);
    expect(text).toMatch(/AT TIME ZONE 'Asia\/Ho_Chi_Minh'/u);
    expect(text).toMatch(/GROUP BY month ORDER BY month DESC/iu);
    expect(params).toEqual(['2026-12-01T00:00:00.000Z', 3, '2026-11-01']);
  });
});

describe('PostgresEcusAutoSyncStore state round trip (design 6.4)', () => {
  it('writeState then readState gives the same state', async () => {
    let stored = null;
    const { pool } = makeFakePool({
      poolQuery: (text, params) => {
        if (/INSERT INTO config_documents/iu.test(text)) {
          stored = JSON.parse(params[1]);
          return { rows: [] };
        }
        if (/SELECT document FROM config_documents/iu.test(text)) {
          return { rows: stored ? [{ document: stored }] : [] };
        }
        return { rows: [] };
      },
    });
    const store = new PostgresEcusAutoSyncStore(pool);

    const state = emptyAutoSyncState();
    state.lastAttemptAt = '2026-12-07T01:00:00.000Z';
    state.lastRunKind = 'nightly';
    state.unresolved = { '10859201766': 2 };
    state.lateArrivals = [{ at: '2026-12-07T01:00:00.000Z', months: [{ month: '2026-11', count: 4 }] }];

    await store.writeState(state);
    const read = await store.readState();

    expect(read).toEqual(state);
  });

  it('readState with no document gives the empty state', async () => {
    const { pool } = makeFakePool();
    const store = new PostgresEcusAutoSyncStore(pool);

    const read = await store.readState();

    expect(read).toEqual(emptyAutoSyncState());
  });
});
