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
  it('khi khôi phục tờ đã rà soát, chỉ điền chỗ trống và giữ giấy phép kể cả khi nguồn lặp dòng', async () => {
    const { pool, clientFull } = createFakePool();
    const client = await pool.connect();
    const originalQuery = client.query;
    client.query = async (sql, params) => {
      const result = await originalQuery(sql, params);
      return sql.includes('FOR UPDATE') ? { rows: [{ key: '1000_N1', id: 'old-id', deleted: true, reviewed_row: {
        declaration_no: '1000', branch_code: 'N1', company_name: 'Đã kiểm tra', reviewed: true, license_count: 2,
      } }] } : result;
    };
    const [entry] = makeEntries(1);
    entry.nextRecord = { ...entry.nextRecord, company_name: 'Nguồn mới', tax_code: '0100000001' };
    await new PostgresDeclarationsStore(pool).commitImportedDeclarations({
      entries: [entry, { ...entry, kind: 'update', nextRecord: { ...entry.nextRecord, tax_code: '0100000002' } }],
      restoreDeletedKeys: [entry.key], ...commitMeta,
    });
    const writes = clientFull.filter(({ sql }) => sql.startsWith('INSERT INTO declarations '));
    expect(writes).toHaveLength(2);
    for (const { params } of writes) {
      expect(params[5]).toBe('0100000001');
      expect(params[6]).toBe('Đã kiểm tra');
      expect(params[9]).toBe(2);
    }
    expect(clientFull.some(({ sql }) => sql.includes('DELETE FROM declaration_license_codes'))).toBe(false);
  });

  it('không ghi vào bản khác cùng số và nhánh khi id ban đầu đã bị xóa', async () => {
    const { pool, clientLog } = createFakePool();
    const client = await pool.connect();
    const originalQuery = client.query;
    client.query = async (sql, params) => {
      const result = await originalQuery(sql, params);
      return sql.includes('FOR UPDATE') ? { rows: [{ key: '1000_N1', id: 'other-id', deleted: false }] } : result;
    };
    const entry = { ...makeEntries(1)[0], kind: 'update', current: { declaration_id: 'decl-0' } };
    await expect(new PostgresDeclarationsStore(pool).commitImportedDeclarations({ entries: [entry], ...commitMeta }))
      .rejects.toThrow('vừa bị xóa');
    expect(clientLog).toEqual(['BEGIN', 'SELECT', 'ROLLBACK']);
  });

  it('không thêm lại tờ đang cập nhật nếu đã bị xóa vĩnh viễn sau khi lập kế hoạch', async () => {
    const { pool, clientLog } = createFakePool();
    const entry = { ...makeEntries(1)[0], kind: 'update' };
    await expect(new PostgresDeclarationsStore(pool).commitImportedDeclarations({ entries: [entry], ...commitMeta }))
      .rejects.toThrow('vừa bị xóa');
    expect(clientLog).toEqual(['BEGIN', 'SELECT', 'ROLLBACK']);
  });

  it('khôi phục đúng id cũ khi tờ đã xóa mềm có id khác với id do ECUS tạo', async () => {
    const { pool, clientFull } = createFakePool();
    const client = await pool.connect();
    const originalQuery = client.query;
    client.query = async (sql, params) => {
      const result = await originalQuery(sql, params);
      return sql.includes('FOR UPDATE') ? { rows: [{ key: '1000_N1', id: 'old-id', deleted: true }] } : result;
    };
    await new PostgresDeclarationsStore(pool).commitImportedDeclarations({
      entries: makeEntries(1), restoreDeletedKeys: ['1000_N1'], ...commitMeta,
    });
    expect(clientFull.find(({ sql }) => sql.startsWith('INSERT INTO declarations ')).params[0]).toBe('old-id');
  });

  it('ghi đúng một sự kiện khôi phục cùng giao dịch kể cả khi nguồn lặp tờ', async () => {
    const { pool, clientFull } = createFakePool();
    const client = await pool.connect();
    const originalQuery = client.query;
    client.query = async (sql, params) => {
      const result = await originalQuery(sql, params);
      return sql.includes('FOR UPDATE') ? { rows: [{ key: '1000_N1', id: 'old-id', deleted: true }] } : result;
    };
    const [entry] = makeEntries(1);
    await new PostgresDeclarationsStore(pool).commitImportedDeclarations({
      entries: [entry, { ...entry, kind: 'update' }], restoreDeletedKeys: [entry.key], ...commitMeta,
    });
    const events = clientFull.filter(({ sql }) => sql.startsWith('INSERT INTO declaration_events '));
    expect(events).toHaveLength(1);
    expect(events[0].params.slice(0, 2)).toEqual(['old-id', 'restore']);
    expect(JSON.parse(events[0].params[2])).toMatchObject({ key: '1000_N1', so_tk: '1000', nhanh: 'N1', type: 'restore' });
    expect(clientFull.at(-1).sql).toBe('COMMIT');
  });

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

  it('tờ vừa bị xóa sau bước lập kế hoạch không được hồi sinh hoặc ghi đè giấy phép', async () => {
    const { pool, clientLog, clientFull } = createFakePool();
    const client = await pool.connect();
    const originalQuery = client.query;
    client.query = async (sql, params) => {
      const result = await originalQuery(sql, params);
      return sql.startsWith('INSERT INTO declarations ') ? { ...result, rowCount: 0 } : result;
    };
    const store = new PostgresDeclarationsStore(pool);
    await expect(store.commitImportedDeclarations({ entries: makeEntries(1), ...commitMeta }))
      .rejects.toThrow(/đã xóa|vừa bị xóa/);
    expect(clientFull[1].sql).toContain('WHERE declarations.deleted_at IS NULL');
    expect(clientLog).toEqual(['BEGIN', 'INSERT', 'ROLLBACK']);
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

  it('rà soát và bỏ rà soát tờ ECUS không có chi nhánh, không lan sang chi nhánh khác', async () => {
    const { pool, clientFull } = createFakePool();
    const store = new PostgresDeclarationsStore(pool);
    const keys = ['10512345671_', '10512345671_', '10512345671_HCM', '_', '10512345671'];
    await expect(store.markDeclarationsReviewed(keys, 'tester')).resolves.toBe(2);
    await expect(store.unmarkDeclarationsReviewed(keys, 'tester')).resolves.toBe(2);
    expect(clientFull.filter(q => q.sql.startsWith('UPDATE')).map(q => q.params.slice(0, 2))).toEqual([
      ['10512345671', ''], ['10512345671', 'HCM'],
      ['10512345671', ''], ['10512345671', 'HCM'],
    ]);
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
