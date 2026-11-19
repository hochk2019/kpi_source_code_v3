import { describe, expect, it } from 'vitest';
import { PostgresDeclarationLifecycleStore } from '../../server-v4/src/modules/declarations/postgresDeclarationLifecycleStore.ts';
import { createNoopDeclarationLifecycleStore } from '../../server-v4/src/modules/declarations/declarationLifecycleStore.ts';
import { PostgresDeclarationsStore } from '../../server-v4/src/modules/declarations/postgresDeclarationsStore.ts';

const actor = { username: 'tester', role: 'admin', permissions: {} };

/** rowsByKey: `${so_tk}_${nhanh}` → mảng hàng trả về cho SELECT. */
function createFakePool({ rowsByKey = {}, failOn = null, failParam0 = null, marksDoc = null } = {}) {
  const log = [];
  const state = { released: 0, connects: 0 };
  const client = {
    query: async (sql, params = []) => {
      const text = `${sql}`.trim();
      log.push({ sql: text, params, verb: text.split(/\s+/)[0].toUpperCase() });
      if (failOn && failOn.test(text) && (failParam0 === null || params[0] === failParam0)) {
        throw new Error('client boom');
      }
      if (/FROM config_documents/i.test(text)) {
        return { rows: marksDoc ? [{ document: marksDoc }] : [], rowCount: 0 };
      }
      if (/^SELECT/i.test(text)) {
        return { rows: rowsByKey[`${params[0]}_${params[1]}`] ?? [], rowCount: 0 };
      }
      return { rows: [], rowCount: 1 };
    },
    release: () => {
      state.released += 1;
    },
  };
  const pool = {
    query: async (sql) =>
      /FROM config_documents/i.test(`${sql}`)
        ? { rows: marksDoc ? [{ document: marksDoc }] : [], rowCount: 0 }
        : { rows: [], rowCount: 0 },
    connect: async () => {
      state.connects += 1;
      return client;
    },
  };
  return { pool, log, state };
}

const activeRow = { id: 'decl-1', tax_code: '0101', company_name: 'ACME', is_deleted: false };
const deletedRow = { ...activeRow, is_deleted: true };
const verbs = (log) => log.map((entry) => entry.verb);

describe('PostgresDeclarationLifecycleStore', () => {
  it('softDelete: hàng đang có → done + event delete.soft, một client', async () => {
    const { pool, log, state } = createFakePool({ rowsByKey: { '1001_N1': [activeRow] } });
    const store = new PostgresDeclarationLifecycleStore(pool);

    const outcomes = await store.softDelete([{ key: '1001_N1', soTk: '1001', nhanh: 'N1' }], actor, 'lý do');

    expect(outcomes).toEqual([{ key: '1001_N1', outcome: 'done' }]);
    expect(verbs(log)).toEqual(['BEGIN', 'SELECT', 'UPDATE', 'INSERT', 'COMMIT']);
    const insert = log.find((entry) => entry.verb === 'INSERT');
    expect(insert.params[0]).toBe('decl-1');
    expect(insert.params[1]).toBe('delete.soft');
    expect(JSON.parse(insert.params[2])).toMatchObject({
      key: '1001_N1',
      so_tk: '1001',
      nhanh: 'N1',
      mst: '0101',
      ten_dn: 'ACME',
      type: 'soft',
      reason: 'lý do',
    });
    expect(state.connects).toBe(1);
    expect(state.released).toBe(1);
  });

  it('hàng ECUS không có chi nhánh (khóa "so_tk_"): soft delete, restore, hard delete đều tìm thấy hàng', async () => {
    const { pool, log } = createFakePool({ rowsByKey: { '1001_': [activeRow] } });
    const store = new PostgresDeclarationLifecycleStore(pool);

    expect(await store.softDelete([{ key: '1001_', soTk: '1001', nhanh: '' }], actor, 'r')).toEqual([
      { key: '1001_', outcome: 'done' },
    ]);
    const { pool: pool2 } = createFakePool({ rowsByKey: { '1001_': [deletedRow] } });
    const store2 = new PostgresDeclarationLifecycleStore(pool2);
    expect((await store2.restore(['1001_'], actor, 'r')).map((o) => o.outcome)).toEqual(['done']);
    const { pool: pool3 } = createFakePool({ rowsByKey: { '1001_': [deletedRow] } });
    const store3 = new PostgresDeclarationLifecycleStore(pool3);
    expect((await store3.hardDelete(['1001_', '_N1'], actor, 'r')).map((o) => o.outcome)).toEqual([
      'done',
      'not_found',
    ]);
    expect(log.find((entry) => entry.verb === 'SELECT').params).toEqual(['1001', '']);
  });

  it('softDelete: xóa lại → already; key lạ → not_found; không ghi gì', async () => {
    const { pool, log } = createFakePool({ rowsByKey: { '1001_N1': [deletedRow] } });
    const store = new PostgresDeclarationLifecycleStore(pool);

    const outcomes = await store.softDelete(
      [
        { key: '1001_N1', soTk: '1001', nhanh: 'N1' },
        { key: '9999_N1', soTk: '9999', nhanh: 'N1' },
      ],
      actor,
      '',
    );

    expect(outcomes).toEqual([
      { key: '1001_N1', outcome: 'already' },
      { key: '9999_N1', outcome: 'not_found' },
    ]);
    expect(verbs(log)).not.toContain('UPDATE');
    expect(verbs(log)).not.toContain('INSERT');
  });

  it('restore: hàng đã xóa mềm → done + event restore; chưa xóa → already; key lạ → not_found', async () => {
    const { pool, log } = createFakePool({
      rowsByKey: { '1001_N1': [deletedRow], '1002_N1': [activeRow] },
    });
    const store = new PostgresDeclarationLifecycleStore(pool);

    const outcomes = await store.restore(['1001_N1', '1002_N1', '9999_N1', 'khongco'], actor, 'r');

    expect(outcomes.map((o) => o.outcome)).toEqual(['done', 'already', 'not_found', 'not_found']);
    const inserts = log.filter((entry) => entry.verb === 'INSERT');
    expect(inserts).toHaveLength(1);
    expect(inserts[0].params[1]).toBe('restore');
    expect(log.find((entry) => entry.verb === 'UPDATE').sql).toContain('deleted_at = NULL');
  });

  it('hardDelete: xóa declaration_license_codes trước declarations, rồi ghi event delete.hard', async () => {
    const { pool, log } = createFakePool({ rowsByKey: { '1001_N1': [deletedRow] } });
    const store = new PostgresDeclarationLifecycleStore(pool);

    const outcomes = await store.hardDelete(['1001_N1', '9999_N1'], actor, 'r');

    expect(outcomes).toEqual([
      { key: '1001_N1', outcome: 'done' },
      { key: '9999_N1', outcome: 'not_found' },
    ]);
    const deletes = log.filter((entry) => entry.verb === 'DELETE').map((entry) => entry.sql);
    expect(deletes[0]).toContain('declaration_license_codes');
    expect(deletes[1]).toContain('FROM declarations');
    expect(log.find((entry) => entry.verb === 'INSERT').params[1]).toBe('delete.hard');
    expect(verbs(log).at(-1)).toBe('COMMIT');
  });

  it('lỗi giữa chừng → ROLLBACK, không COMMIT, release', async () => {
    const { pool, log, state } = createFakePool({
      rowsByKey: { '1001_N1': [deletedRow] },
      failOn: /^INSERT/i,
    });
    const store = new PostgresDeclarationLifecycleStore(pool);

    await expect(store.hardDelete(['1001_N1'], actor, 'r')).rejects.toThrow('client boom');
    expect(verbs(log).at(-1)).toBe('ROLLBACK');
    expect(verbs(log)).not.toContain('COMMIT');
    expect(state.released).toBe(1);
  });

  it('readDuplicateReviewMarks: thiếu document → {}; có document → chuẩn hóa', async () => {
    const empty = createFakePool();
    expect(await new PostgresDeclarationLifecycleStore(empty.pool).readDuplicateReviewMarks()).toEqual({});

    const marks = { '1001_N1': { note: 'n', actor: 'a', updatedAt: 't' } };
    const filled = createFakePool({ marksDoc: marks });
    expect(await new PostgresDeclarationLifecycleStore(filled.pool).readDuplicateReviewMarks()).toEqual(marks);
  });

  it('resolveDuplicates nhóm delete: patch keeper, đánh dấu rà soát, xóa mềm removeKeys, xóa dấu nhóm', async () => {
    const keeper = { id: 'decl-1', tax_code: '0101', company_name: 'ACME', is_deleted: false };
    const dup = { id: 'decl-2', tax_code: '0101', company_name: 'ACME', is_deleted: false };
    const { pool, log } = createFakePool({
      rowsByKey: { '1001_N1': [keeper], '1002_N1': [dup] },
      marksDoc: { '1001_N1': { note: 'x', actor: 'a', updatedAt: 't' }, '9_N1': { note: 'y', actor: 'a', updatedAt: 't' } },
    });
    const store = new PostgresDeclarationLifecycleStore(pool);

    const result = await store.resolveDuplicates(
      [
        {
          resolution: 'delete',
          prefix: 'P',
          keeperKey: '1001_N1',
          removeKeys: ['1002_N1'],
          keeperPatch: { nhan_vien: 'Lan', kpi: 5, reviewed: true },
        },
      ],
      actor,
    );

    expect(result).toEqual({ deleteGroups: 1, reviewGroups: 0, removed: 1, marked: 0, skippedReviewLocked: 0 });
    const update = log.find((entry) => /^UPDATE declarations SET staff_name_snapshot/.test(entry.sql));
    expect(update.params).toEqual(['decl-1', 'Lan']);
    expect(update.sql).not.toContain('kpi');
    expect(log.some((entry) => entry.sql.includes('reviewed = TRUE') && entry.params[0] === '1001')).toBe(true);
    const event = log.find((entry) => entry.verb === 'INSERT' && entry.params[1] === 'delete.soft');
    expect(JSON.parse(event.params[2]).reason).toBe('duplicate:P');
    const upsert = log.find((entry) => /INSERT INTO config_documents/.test(entry.sql));
    expect(JSON.parse(upsert.params[1])).toEqual({ '9_N1': { note: 'y', actor: 'a', updatedAt: 't' } });
    expect(verbs(log).at(-1)).toBe('COMMIT');
  });

  it('resolveDuplicates nhóm review: ghi dấu từng key vào config document', async () => {
    const { pool, log } = createFakePool();
    const store = new PostgresDeclarationLifecycleStore(pool);

    const result = await store.resolveDuplicates(
      [{ resolution: 'review', prefix: 'P', keys: ['1001_N1', '1002_N1'], note: 'Chờ' }],
      actor,
    );

    expect(result).toMatchObject({ reviewGroups: 1, marked: 2 });
    const upsert = log.find((entry) => /INSERT INTO config_documents/.test(entry.sql));
    expect(upsert.params[0]).toBe('duplicate_review_marks_v1');
    const doc = JSON.parse(upsert.params[1]);
    expect(Object.keys(doc)).toEqual(['1001_N1', '1002_N1']);
    expect(doc['1001_N1']).toMatchObject({ note: 'Chờ', actor: 'tester' });
  });

  it('resolveDuplicates: lỗi ở nhóm thứ 2 → ROLLBACK, không ghi dấu', async () => {
    const row = { id: 'decl-1', tax_code: '', company_name: '', is_deleted: false };
    const { pool, log } = createFakePool({
      rowsByKey: { '1001_N1': [row], '1002_N1': [{ ...row, id: 'decl-2' }], '1003_N1': [{ ...row, id: 'decl-3' }] },
      failOn: /^INSERT INTO declaration_events/,
      failParam0: 'decl-3',
    });
    const store = new PostgresDeclarationLifecycleStore(pool);

    await expect(
      store.resolveDuplicates(
        [
          { resolution: 'delete', prefix: 'A', keeperKey: '1001_N1', removeKeys: ['1002_N1'] },
          { resolution: 'delete', prefix: 'B', keeperKey: '1001_N1', removeKeys: ['1003_N1'] },
        ],
        actor,
      ),
    ).rejects.toThrow('client boom');
    expect(verbs(log).at(-1)).toBe('ROLLBACK');
    expect(verbs(log)).not.toContain('COMMIT');
    expect(log.some((entry) => /INSERT INTO config_documents/.test(entry.sql))).toBe(false);
  });

  it('resolveDuplicates: keeper không tồn tại → bỏ qua nhóm, không xóa bản sao', async () => {
    const { pool, log } = createFakePool({
      rowsByKey: { '1002_N1': [{ id: 'decl-2', tax_code: '', company_name: '', is_deleted: false }] },
    });
    const store = new PostgresDeclarationLifecycleStore(pool);

    const result = await store.resolveDuplicates(
      [{ resolution: 'delete', prefix: 'P', keeperKey: '9999_N1', removeKeys: ['1002_N1'] }],
      actor,
    );

    expect(result).toMatchObject({ deleteGroups: 0, removed: 0 });
    expect(verbs(log)).not.toContain('INSERT');
  });
});

describe('createNoopDeclarationLifecycleStore', () => {
  it('mọi thao tác ném 503 lifecycle_unavailable', async () => {
    const store = createNoopDeclarationLifecycleStore();
    for (const call of [
      () => store.softDelete([], actor, ''),
      () => store.restore([], actor, ''),
      () => store.hardDelete([], actor, ''),
      () => store.resolveDuplicates([], actor),
      () => store.readDuplicateReviewMarks(),
    ]) {
      await expect(call()).rejects.toMatchObject({
        statusCode: 503,
        code: 'lifecycle_unavailable',
        message: 'Chức năng xoá/khôi phục tờ khai chưa sẵn sàng trên máy chủ này.',
      });
    }
  });
});

describe('listDeletedDeclarations SQL (E14)', () => {
  it('loại các sự kiện xóa đã có sự kiện restore muộn hơn', async () => {
    const queries = [];
    const pool = {
      query: async (sql) => {
        queries.push(`${sql}`);
        return { rows: [], rowCount: 0 };
      },
    };
    const store = new PostgresDeclarationsStore(pool);

    await store.listDeletedDeclarations({});

    const listSql = queries.find((sql) => /event_type ILIKE 'delete%'/.test(sql));
    expect(listSql).toContain("r.event_type = 'restore'");
    expect(listSql).toContain('r.occurred_at > declaration_events.occurred_at');
  });
});

