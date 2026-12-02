import { describe, expect, it } from 'vitest';
import { PostgresDeclarationsStore } from '../../server-v4/src/modules/declarations/postgresDeclarationsStore.ts';

const WRITE_OR_TX = /^\s*(BEGIN|COMMIT|ROLLBACK|INSERT|UPDATE|DELETE)\b/i;

function createFakePool({ failOnClientQuery = null } = {}) {
  const clientLog = [];
  const clientFull = [];
  const poolLog = [];
  const state = { released: 0, connects: 0, clientQueries: 0 };
  const client = {
    query: async (sql, params) => {
      clientLog.push(`${sql}`.trim().split(/\s+/)[0].toUpperCase());
      clientFull.push({ sql: `${sql}`, params: Array.isArray(params) ? params.slice() : [] });
      state.clientQueries += 1;
      if (failOnClientQuery !== null && state.clientQueries === failOnClientQuery) {
        throw new Error('client boom');
      }
      return { rows: [], rowCount: 1 };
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
  return { pool, clientLog, clientFull, poolLog, state };
}

function makeEntries(count) {
  return Array.from({ length: count }, (_, index) => ({
    kind: 'insert',
    key: `${1000 + index}_N1`,
    current: null,
    nextRecord: { so_tk: `${1000 + index}`, nhanh: 'N1', declaration_id: `decl-${index}` },
    changedFields: [],
  }));
}

const commitMeta = {
  actor: 'tester',
  reason: 'test',
  runAt: '2026-01-01T00:00:00.000Z',
  range: { from: '2026-01-01', to: '2026-01-02' },
};

function poolWrites(poolLog) {
  return poolLog.filter((sql) => WRITE_OR_TX.test(sql));
}

describe('PostgresDeclarationsStore transactions (RV-28)', () => {
  it('commitImportedDeclarations: lỗi ở hàng thứ 3 → BEGIN…ROLLBACK, không COMMIT, release, pool không nhận ghi', async () => {
    // query 1 = BEGIN; mỗi hàng 1 UPSERT + 1 DELETE (không có license) → hàng 3 UPSERT là query thứ 6
    const { pool, clientLog, poolLog, state } = createFakePool({ failOnClientQuery: 6 });
    const store = new PostgresDeclarationsStore(pool);

    await expect(
      store.commitImportedDeclarations({ entries: makeEntries(5), ...commitMeta }),
    ).rejects.toThrow('client boom');

    expect(clientLog[0]).toBe('BEGIN');
    expect(clientLog.at(-1)).toBe('ROLLBACK');
    expect(clientLog).not.toContain('COMMIT');
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('commitImportedDeclarations: thành công dùng đúng một client', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool();
    const store = new PostgresDeclarationsStore(pool);

    await store.commitImportedDeclarations({ entries: makeEntries(2), ...commitMeta });

    expect(state.connects).toBe(1);
    expect(state.released).toBe(1);
    expect(clientLog[0]).toBe('BEGIN');
    expect(clientLog.at(-1)).toBe('COMMIT');
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('markDeclarationsReviewed / unmarkDeclarationsReviewed: một client, COMMIT, trả số hàng cập nhật', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool();
    const store = new PostgresDeclarationsStore(pool);

    await expect(store.markDeclarationsReviewed(['1001_N1', '1002_N1'], 'tester')).resolves.toBe(2);
    expect(clientLog).toEqual(['BEGIN', 'UPDATE', 'UPDATE', 'COMMIT']);

    clientLog.length = 0;
    await expect(store.unmarkDeclarationsReviewed(['1001_N1'], 'tester')).resolves.toBe(1);
    expect(clientLog).toEqual(['BEGIN', 'UPDATE', 'COMMIT']);

    expect(state.connects).toBe(2);
    expect(state.released).toBe(2);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('markDeclarationsReviewed: lỗi giữa chừng → ROLLBACK, không COMMIT, release', async () => {
    const { pool, clientLog, state } = createFakePool({ failOnClientQuery: 3 });
    const store = new PostgresDeclarationsStore(pool);

    await expect(store.markDeclarationsReviewed(['1001_N1', '1002_N1'], 'tester')).rejects.toThrow(
      'client boom',
    );
    expect(clientLog).toEqual(['BEGIN', 'UPDATE', 'UPDATE', 'ROLLBACK']);
    expect(state.released).toBe(1);
  });

  it('patchDeclaration: một client, BEGIN…COMMIT, trả record có declaration_id', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool();
    const store = new PostgresDeclarationsStore(pool);
    const target = {
      id: '1001_N1',
      key: '1001_N1',
      declarationId: 'decl-1',
      soTk: '1001',
      nhanh: 'N1',
      current: { so_tk: '1001', nhanh: 'N1', nhan_vien: 'A' },
    };

    const record = await store.patchDeclaration(
      target,
      { patch: { nhan_vien: 'B' }, requestedFields: ['nhan_vien'] },
      { username: 'tester' },
    );

    expect(record.declaration_id).toBe('decl-1');
    expect(clientLog).toEqual(['BEGIN', 'UPDATE', 'INSERT', 'COMMIT']);
    expect(state.connects).toBe(1);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('patchDeclaration: lỗi ghi sự kiện → ROLLBACK, không COMMIT', async () => {
    const { pool, clientLog, state } = createFakePool({ failOnClientQuery: 3 });
    const store = new PostgresDeclarationsStore(pool);
    const target = {
      id: '1001_N1',
      key: '1001_N1',
      declarationId: 'decl-1',
      soTk: '1001',
      nhanh: 'N1',
      current: { so_tk: '1001', nhanh: 'N1' },
    };

    await expect(
      store.patchDeclaration(
        target,
        { patch: { nhan_vien: 'B' }, requestedFields: ['nhan_vien'] },
        { username: 'tester' },
      ),
    ).rejects.toThrow('client boom');
    expect(clientLog).toEqual(['BEGIN', 'UPDATE', 'INSERT', 'ROLLBACK']);
    expect(state.released).toBe(1);
  });
});

describe('patchDeclaration đóng dấu sửa tay (spec kpi-reconcile-and-rules B5)', () => {
  const makeTarget = () => ({
    id: '1001_N1',
    key: '1001_N1',
    declarationId: 'decl-1',
    soTk: '1001',
    nhanh: 'N1',
    current: { so_tk: '1001', nhanh: 'N1', nhan_vien: 'A' },
  });

  const stampUpdates = (clientFull) =>
    clientFull.filter((entry) => entry.sql.includes('license_rule_stamp'));

  it('patch licenses: 3 → UPDATE mang license_rule_stamp = manual kèm dấu thời gian của patch', async () => {
    const { pool, clientFull } = createFakePool();
    const store = new PostgresDeclarationsStore(pool);

    const record = await store.patchDeclaration(
      makeTarget(),
      { patch: { licenses: 3 }, requestedFields: ['licenses'] },
      { username: 'tester' },
    );

    const stamped = stampUpdates(clientFull);
    expect(stamped).toHaveLength(1);
    expect(stamped[0].sql).toContain("license_rule_stamp = 'manual'");
    expect(stamped[0].sql).toContain('license_reconciled_at');
    expect(stamped[0].params[0]).toBe('decl-1');
    expect(stamped[0].params[1]).toBe(record.updatedAt);
  });

  it('patch licenseSourceCodes → dấu manual cũng được ghi', async () => {
    const { pool, clientFull } = createFakePool();
    const store = new PostgresDeclarationsStore(pool);

    await store.patchDeclaration(
      makeTarget(),
      {
        patch: { licenseSourceCodes: ['ABC123'] },
        requestedFields: ['licenseSourceCodes'],
      },
      { username: 'tester' },
    );

    expect(stampUpdates(clientFull)).toHaveLength(1);
  });

  it('patch chỉ nhan_vien → không UPDATE nào mang license_rule_stamp', async () => {
    const { pool, clientFull } = createFakePool();
    const store = new PostgresDeclarationsStore(pool);

    await store.patchDeclaration(
      makeTarget(),
      { patch: { nhan_vien: 'B' }, requestedFields: ['nhan_vien'] },
      { username: 'tester' },
    );

    expect(stampUpdates(clientFull)).toHaveLength(0);
  });
});
