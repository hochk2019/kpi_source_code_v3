import { describe, expect, it } from 'vitest';
import { PostgresHqAgenciesStore } from '../../server-v4/src/modules/hq-agencies/postgresHqAgenciesStore.ts';
import { PostgresTeamsStore } from '../../server-v4/src/modules/teams/postgresTeamsStore.ts';

const WRITE_OR_TX = /^\s*(BEGIN|COMMIT|ROLLBACK|INSERT|UPDATE|DELETE)\b/i;

function createFakePool({ failOnClientQuery = null } = {}) {
  const clientLog = [];
  const poolLog = [];
  const state = { released: 0, connects: 0, clientQueries: 0 };
  const client = {
    query: async (sql) => {
      clientLog.push(`${sql}`.trim().split(/\s+/)[0].toUpperCase());
      state.clientQueries += 1;
      if (failOnClientQuery !== null && state.clientQueries === failOnClientQuery) {
        throw new Error('client boom');
      }
      return { rows: [{ id: '00000000-0000-0000-0000-000000000001' }], rowCount: 1 };
    },
    release: () => {
      state.released += 1;
    },
  };
  const pool = {
    query: async (sql) => {
      poolLog.push(`${sql}`);
      return { rows: [], rowCount: 0 };
    },
    connect: async () => {
      state.connects += 1;
      return client;
    },
  };
  return { pool, clientLog, poolLog, state };
}

function poolWrites(poolLog) {
  return poolLog.filter((sql) => WRITE_OR_TX.test(sql));
}

const roster = {
  version: 1,
  teams: [
    {
      id: 'team-a',
      name: 'Team A',
      members: [
        { id: 'm-1', name: 'An' },
        { id: 'm-2', name: 'Binh' },
      ],
    },
  ],
};

const binding = {
  mst: '0101234567',
  company: 'Cong ty A',
  agents: ['Dai ly 1', 'Dai ly 2'],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const history = [
  {
    type: 'updated',
    field: 'agents',
    from: [],
    to: ['Dai ly 1', 'Dai ly 2'],
    actor: 'tester',
    timestamp: '2026-01-01T00:00:00.000Z',
  },
];

describe('PostgresTeamsStore transactions (RV-28)', () => {
  it('writeRoster: BEGIN, ghi, COMMIT trên cùng một client rồi release', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool();
    const store = new PostgresTeamsStore(pool);

    const result = await store.writeRoster(roster);

    expect(result.teams).toHaveLength(1);
    expect(clientLog).toEqual(['BEGIN', 'DELETE', 'DELETE', 'INSERT', 'INSERT', 'INSERT', 'COMMIT']);
    expect(state.connects).toBe(1);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('writeRoster: lỗi ở INSERT member → ROLLBACK, không COMMIT, release', async () => {
    // 1 BEGIN, 2-3 DELETE, 4 INSERT team, 5 INSERT member đầu tiên
    const { pool, clientLog, poolLog, state } = createFakePool({ failOnClientQuery: 5 });
    const store = new PostgresTeamsStore(pool);

    await expect(store.writeRoster(roster)).rejects.toThrow('client boom');

    expect(clientLog).toEqual(['BEGIN', 'DELETE', 'DELETE', 'INSERT', 'INSERT', 'ROLLBACK']);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });
});

describe('PostgresHqAgenciesStore transactions (RV-28)', () => {
  it('upsertBinding: BEGIN, ghi, COMMIT trên cùng một client rồi release', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool();
    const store = new PostgresHqAgenciesStore(pool);

    const result = await store.upsertBinding(binding, history);

    expect(result.mst).toBe(binding.mst);
    expect(clientLog).toEqual(['BEGIN', 'INSERT', 'DELETE', 'INSERT', 'INSERT', 'INSERT', 'COMMIT']);
    expect(state.connects).toBe(1);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('upsertBinding: lỗi ở INSERT agent → ROLLBACK, không COMMIT, release', async () => {
    // 1 BEGIN, 2 UPSERT, 3 DELETE agents, 4 INSERT agent đầu tiên
    const { pool, clientLog, poolLog, state } = createFakePool({ failOnClientQuery: 4 });
    const store = new PostgresHqAgenciesStore(pool);

    await expect(store.upsertBinding(binding, history)).rejects.toThrow('client boom');

    expect(clientLog).toEqual(['BEGIN', 'INSERT', 'DELETE', 'INSERT', 'ROLLBACK']);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('deleteBinding: BEGIN, SELECT, INSERT event, DELETE, COMMIT trên cùng một client', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool();
    const store = new PostgresHqAgenciesStore(pool);

    await store.deleteBinding(binding.mst, history);

    expect(clientLog).toEqual(['BEGIN', 'SELECT', 'INSERT', 'DELETE', 'COMMIT']);
    expect(state.connects).toBe(1);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('deleteBinding: lỗi ở DELETE → ROLLBACK, không COMMIT, release', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool({ failOnClientQuery: 4 });
    const store = new PostgresHqAgenciesStore(pool);

    await expect(store.deleteBinding(binding.mst, history)).rejects.toThrow('client boom');

    expect(clientLog).toEqual(['BEGIN', 'SELECT', 'INSERT', 'DELETE', 'ROLLBACK']);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });
});
