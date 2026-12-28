import { describe, expect, it } from 'vitest';

import { createUnsupportedMstAssignmentsStore } from '../../server-v4/src/modules/mst-assignments/mstAssignmentsStore.ts';
import { PostgresMstAssignmentsStore } from '../../server-v4/src/modules/mst-assignments/postgresMstAssignmentsStore.ts';

// v4-save-paths 8.5: ghi lô thay đổi gán MST trong một giao dịch có khóa, theo lô (không ghi từng dòng).
const NOW = '2026-11-24T03:10:00.000Z';
const row = (overrides = {}) => ({
  mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1',
  effective_from: '2026-01-01', effective_to: '', status: 'Đã gán nhân viên', ...overrides,
});
const MEMBERS = [
  { id: 'm-phuong', team_id: 't-1', team_name: 'Team 1', full_name: 'Phương' },
  { id: 'm-hanh', team_id: 't-1', team_name: 'Team 1', full_name: 'Hạnh' },
];

function createPool({ rows = [{ id: 'a1', ...row() }], fail = null } = {}) {
  const log = [];
  const query = async (sql, params) => {
    log.push({ sql: `${sql}`, params });
    const failure = fail?.(`${sql}`);
    if (failure) throw failure;
    if (/^SELECT .* FROM mst_assignments ma/.test(sql)) return { rows: rows.map((entry) => ({ ...entry })) };
    if (/^SELECT tm\.id/.test(sql)) return { rows: MEMBERS };
    if (/^UPDATE mst_assignments ma SET company_name/.test(sql)) return { rows: [], rowCount: 2 };
    return { rows: [], rowCount: 1 };
  };
  return { log, query, connect: async () => ({ query, release() {} }) };
}
// Ba từ đầu của mỗi câu lệnh, đủ để nhận ra loại câu và bảng.
const heads = (pool) => pool.log.map(({ sql }) => sql.trim().split(/\s+/).slice(0, 3).join(' '));
const LOCK = "SELECT pg_advisory_xact_lock(hashtext('mst_assignments'))";
const find = (pool, pattern) => pool.log.find(({ sql }) => pattern.test(sql));
const writes = (pool) => pool.log.filter(({ sql }) => /^(INSERT|UPDATE|DELETE)\b/.test(sql));

describe('PostgresMstAssignmentsStore.applyChanges', () => {
  it('một lô tạo + sửa: khóa, đọc một lần, ghi theo lô, ghi lịch sử, đọc lại, COMMIT', async () => {
    const pool = createPool();
    const created = row({ mst: '0107654321', company: 'Công ty B', person_import: 'Người ngoài', person_export: '', team: '', status: '' });
    const result = await new PostgresMstAssignmentsStore(pool).applyChanges({
      changes: [{ op: 'create', row: created }, { op: 'update', key: row(), expected: row(), row: row({ person_import: 'Hạnh' }) }],
      actor: 'admin',
      now: NOW,
    });

    expect(heads(pool)).toEqual([
      'BEGIN',
      LOCK,
      'SELECT ma.id AS',
      'SELECT tm.id, tm.full_name,',
      'INSERT INTO mst_assignments',
      'UPDATE mst_assignments ma',
      'INSERT INTO mst_assignment_events',
      'SELECT ma.id AS',
      'COMMIT',
    ]);
    expect(pool.log[2].params).toEqual([['0107654321', '0101234567']]);
    expect(pool.log[2].sql).toContain('WHERE ma.tax_code = ANY($1::text[])');

    const insert = find(pool, /^INSERT INTO mst_assignments/);
    expect(insert.sql).toContain('FROM unnest(');
    expect(insert.sql).toContain("daterange(NULLIF(u.effective_from, '')::date, NULLIF(u.effective_to, '')::date, '[]')");
    // Tên không có trong Tổ đội: khóa ngoại rỗng, tên đã nhập vẫn được lưu; trạng thái rỗng được tự đặt.
    expect(insert.params.slice(1, 8)).toEqual([['0107654321'], ['Công ty B'], [null], [null], [null], ['Người ngoài'], ['']]);
    expect(insert.params.at(-2)).toEqual(['Chưa gán nhân viên']);
    expect(insert.params.at(-1)).toBe('admin');

    const update = find(pool, /^UPDATE mst_assignments ma SET company_name/);
    expect(update.sql).toContain('WHERE ma.id = u.id');
    expect(update.params[0]).toEqual(['a1']);
    expect(update.params[3]).toEqual(['m-hanh']);

    const events = find(pool, /^INSERT INTO mst_assignment_events/);
    expect(events.params[1]).toEqual(['0107654321', '0107654321', '0101234567']);
    expect(events.params[2]).toEqual(['create', 'create', 'update']);
    expect(JSON.parse(events.params[3][2])).toEqual({ field: 'person_import', from: 'Phương', to: 'Hạnh', rowKey: '0101234567__2026-01-01__', mst: '0101234567' });
    // Sự kiện của dòng mới gắn với mã dòng vừa tạo.
    expect(events.params[0][0]).toBe(insert.params[0][0]);
    expect(events.params[0][2]).toBe('a1');

    expect(result).toMatchObject({ created: 1, updated: 1, deleted: 0, historyCount: 3 });
    expect(result.rows).toEqual([row()]);
  });

  it('xóa: một câu DELETE theo danh sách mã dòng, lịch sử delete', async () => {
    const pool = createPool();
    const result = await new PostgresMstAssignmentsStore(pool).applyChanges({ changes: [{ op: 'delete', key: row(), expected: row() }], actor: 'admin', now: NOW });
    expect(find(pool, /^DELETE FROM mst_assignments WHERE id = ANY\(\$1::text\[\]\)/).params).toEqual([['a1']]);
    expect(find(pool, /^INSERT INTO mst_assignment_events/).params[2]).toEqual(['delete', 'delete', 'delete']);
    expect(result).toMatchObject({ created: 0, updated: 0, deleted: 1, historyCount: 3 });
  });

  it('dòng đã bị người khác sửa: 409 mst_row_stale, ROLLBACK, không có câu ghi', async () => {
    const pool = createPool();
    const stale = { op: 'update', key: row(), expected: row({ person_export: 'Hương' }), row: row({ person_import: 'Bảo' }) };
    await expect(new PostgresMstAssignmentsStore(pool).applyChanges({ changes: [stale], actor: 'admin', now: NOW })).rejects.toMatchObject({ statusCode: 409, code: 'mst_row_stale' });
    expect(heads(pool).at(-1)).toBe('ROLLBACK');
    expect(writes(pool)).toEqual([]);
  });

  it('tạo dòng trùng khóa: 409; xóa dòng không còn: 404', async () => {
    const store = (pool) => new PostgresMstAssignmentsStore(pool);
    await expect(store(createPool()).applyChanges({ changes: [{ op: 'create', row: row() }], actor: 'admin', now: NOW })).rejects.toMatchObject({ statusCode: 409, code: 'mst_row_conflict' });
    const missing = row({ effective_from: '2024-01-01' });
    await expect(store(createPool()).applyChanges({ changes: [{ op: 'delete', key: missing, expected: missing }], actor: 'admin', now: NOW })).rejects.toMatchObject({ statusCode: 404, code: 'mst_row_not_found' });
  });

  it('khóa duy nhất của DB báo trùng (23505): 409 mst_row_conflict', async () => {
    const pool = createPool({ rows: [], fail: (sql) => (/^INSERT INTO mst_assignments/.test(sql) ? Object.assign(new Error('dup'), { code: '23505' }) : null) });
    await expect(new PostgresMstAssignmentsStore(pool).applyChanges({ changes: [{ op: 'create', row: row() }], actor: 'admin', now: NOW })).rejects.toMatchObject({ statusCode: 409, code: 'mst_row_conflict' });
    expect(heads(pool).at(-1)).toBe('ROLLBACK');
  });

  it('trigger của DB báo chồng ngày (23P01): 409 mst_period_overlap', async () => {
    const pool = createPool({ rows: [], fail: (sql) => (/^INSERT INTO mst_assignments/.test(sql) ? Object.assign(new Error('mst_period_overlap 0999000011'), { code: '23P01' }) : null) });
    await expect(new PostgresMstAssignmentsStore(pool).applyChanges({ changes: [{ op: 'create', row: row() }], actor: 'admin', now: NOW })).rejects.toMatchObject({
      statusCode: 409,
      code: 'mst_period_overlap',
      message: 'Giai đoạn chồng ngày với giai đoạn khác của cùng MST. Tải lại trang và thử lại.',
    });
    expect(heads(pool).at(-1)).toBe('ROLLBACK');
  });
});

describe('PostgresMstAssignmentsStore.syncCompanyNames', () => {
  it('một câu UPDATE theo MST, chỉ dòng có tên khác; không ghi lịch sử', async () => {
    const pool = createPool();
    const result = await new PostgresMstAssignmentsStore(pool).syncCompanyNames({ items: [{ mst: '0101234567', company: 'Tên mới' }], actor: 'admin' });

    const update = find(pool, /^UPDATE mst_assignments ma SET company_name/);
    expect(update.sql).toContain('ma.company_name <> u.company');
    expect(update.params).toEqual([['0101234567'], ['Tên mới'], 'admin']);
    expect(find(pool, /^INSERT INTO mst_assignment_events/)).toBeUndefined();
    expect(heads(pool).slice(0, 2)).toEqual(['BEGIN', LOCK]);
    expect(result).toEqual({ updated: 2, rows: [row()] });
  });
});

describe('PostgresMstAssignmentsStore.registerDiscoveredTaxCodes', () => {
  const pendingRow = (overrides = {}) => ({
    mst: '0999000012',
    company: 'Công ty mới',
    person_import: '',
    person_export: '',
    team: '',
    effective_from: '',
    effective_to: '',
    status: 'Chưa gán nhân viên',
    ...overrides,
  });

  function createRegistrationPool({ inserted = [{ id: 'new-row-1', tax_code: '0999000012' }], rows = [{ id: 'new-row-1', ...pendingRow() }] } = {}) {
    const log = [];
    const query = async (sql, params) => {
      log.push({ sql: `${sql}`, params });
      if (/^INSERT INTO mst_assignments/.test(sql) && `${sql}`.includes('WHERE NOT EXISTS')) {
        return { rows: inserted.map((entry) => ({ ...entry })), rowCount: inserted.length };
      }
      if (/^SELECT .* FROM mst_assignments ma/.test(sql)) return { rows: rows.map((entry) => ({ ...entry })) };
      return { rows: [], rowCount: 1 };
    };
    return { log, query, connect: async () => ({ query, release() {} }) };
  }

  it('de-duplicates items by MST and filters invalid tax codes before the INSERT query', async () => {
    const pool = createRegistrationPool();
    await new PostgresMstAssignmentsStore(pool).registerDiscoveredTaxCodes({
      items: [
        { mst: '0999000012', company: 'Công ty mới' },
        { mst: '0999000012', company: 'Tên khác của cùng MST' },
        { mst: '9999999999998', company: 'Công ty dùng thử' },
      ],
      actor: 'admin',
      source: 'file',
      now: NOW,
    });

    const insert = find(pool, /^INSERT INTO mst_assignments/);
    expect(insert.sql).toContain('WHERE NOT EXISTS');
    expect(insert.sql).toContain('service_only');
    expect(insert.sql).toContain('mst_commercial_roles');
    expect(insert.sql).toContain("'import'");
    expect(insert.params[0]).toHaveLength(1);
    expect(insert.params[1]).toEqual(['0999000012']);
    expect(insert.params[2]).toEqual(['Công ty mới']);
    expect(insert.params[3]).toBe('admin');
    expect(JSON.stringify(insert.params)).not.toContain('9999999999998');
  });

  it('writes one create event per returned row and returns added tax codes plus all rows after the write', async () => {
    const pool = createRegistrationPool();
    const result = await new PostgresMstAssignmentsStore(pool).registerDiscoveredTaxCodes({
      items: [{ mst: '0999000012', company: 'Công ty mới' }],
      actor: 'admin',
      source: 'file',
      now: NOW,
    });

    const events = find(pool, /^INSERT INTO mst_assignment_events/);
    expect(events.params[0]).toEqual(['new-row-1']);
    expect(events.params[1]).toEqual(['0999000012']);
    expect(events.params[2]).toEqual(['create']);
    expect(JSON.parse(events.params[3][0])).toEqual({
      field: 'origin',
      from: '',
      to: 'import:file',
      rowKey: '0999000012____',
      mst: '0999000012',
    });
    expect(events.params[4]).toBe('admin');
    expect(events.params[5]).toBe(NOW);
    expect(result).toEqual({ added: ['0999000012'], rows: [pendingRow()] });
    expect(heads(pool)).toEqual([
      'BEGIN',
      LOCK,
      'INSERT INTO mst_assignments',
      'INSERT INTO mst_assignment_events',
      'SELECT ma.id AS',
      'COMMIT',
    ]);
  });

  it('returns no added tax code and writes no event when the database guard returns no row', async () => {
    const pool = createRegistrationPool({ inserted: [] });
    const result = await new PostgresMstAssignmentsStore(pool).registerDiscoveredTaxCodes({
      items: [{ mst: '0999000012', company: 'Công ty mới' }],
      actor: 'admin',
      source: 'scan',
      now: NOW,
    });

    expect(result.added).toEqual([]);
    expect(find(pool, /^INSERT INTO mst_assignment_events/)).toBeUndefined();
  });

  it.each([
    ['ecus', 'import:ecus'],
    ['scan', 'scan'],
  ])('maps registration source %s to history destination %s', async (source, destination) => {
    const pool = createRegistrationPool();
    await new PostgresMstAssignmentsStore(pool).registerDiscoveredTaxCodes({
      items: [{ mst: '0999000012', company: 'Công ty mới' }],
      actor: 'admin',
      source,
      now: NOW,
    });

    const events = find(pool, /^INSERT INTO mst_assignment_events/);
    expect(JSON.parse(events.params[3][0]).to).toBe(destination);
  });
});

describe('createUnsupportedMstAssignmentsStore', () => {
  it('chế độ lưu dự phòng báo 501 thay vì báo thành công giả', async () => {
    const store = createUnsupportedMstAssignmentsStore();
    const expected = { statusCode: 501, code: 'persistence_unsupported', message: 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ lưu gán MST.' };
    await expect(store.applyChanges({ changes: [], actor: 'admin', now: NOW })).rejects.toMatchObject(expected);
    await expect(store.syncCompanyNames({ items: [], actor: 'admin' })).rejects.toMatchObject(expected);
    await expect(store.registerDiscoveredTaxCodes({ items: [], actor: 'admin', source: 'scan', now: NOW })).rejects.toMatchObject(expected);
  });
});
