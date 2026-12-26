import { describe, expect, it, vi } from 'vitest';

import { PostgresKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/postgresKpiAdjustmentsStore.ts';

// toUpsertParams order sau cột declaration_points: $21 created_at, $23 updated_at, $25 approved_at, $27 rejected_at
const CREATED_AT = 20;
const UPDATED_AT = 22;
const APPROVED_AT = 24;
const REJECTED_AT = 26;

function buildAdjustmentRow(overrides = {}) {
  return {
    id: 'adj-1',
    month: '2026-11',
    category: 'license_support',
    mode: 'dynamic',
    license_code: 'ZB02',
    staff_name: 'Lan',
    team_name: 'Blue Team',
    tax_code: '0312345678',
    company_name: 'Acme Co',
    quantity: '2',
    unit_points: '1.5',
    extra_quantity: null,
    extra_unit_points: null,
    total_points: '3',
    references: ['REF-1'],
    note: 'Manual support',
    status: 'approved',
    // node-postgres returns TIMESTAMPTZ columns as Date objects
    created_at: new Date('2026-11-18T10:43:23.456Z'),
    updated_at: new Date('2026-11-18T10:45:00.001Z'),
    approved_at: new Date('2026-11-18T11:00:00.250Z'),
    rejected_at: null,
    history_jsonb: [],
    version: 2,
    ...overrides,
  };
}

function createPool(row) {
  return {
    query: vi.fn(async (sql) => {
      if (sql.startsWith('SELECT') && sql.includes('FROM kpi_adjustments')) {
        return { rows: [row], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    }),
  };
}

function lastUpsertParams(pool) {
  const call = pool.query.mock.calls.findLast(([sql]) => sql.startsWith('INSERT INTO kpi_adjustments'));
  return call?.[1];
}

describe('PostgresKpiAdjustmentsStore timestamp normalization', () => {
  it('khóa ghi phiếu trước khi đọc phiên bản và thực hiện lô chấm điểm', async () => {
    const pool = createPool(buildAdjustmentRow());
    const store = new PostgresKpiAdjustmentsStore(pool);
    await store.runInTransaction(async () => {
      expect(pool.query.mock.calls.at(-1)?.[0]).toBe('LOCK TABLE kpi_adjustments IN SHARE ROW EXCLUSIVE MODE');
    });
    expect(pool.query.mock.calls.at(-1)?.[0]).toBe('COMMIT');
  });

  it('reads TIMESTAMPTZ Date values (including approved_at) as ISO-8601 and writes them back unchanged', async () => {
    const pool = createPool(buildAdjustmentRow());
    const store = new PostgresKpiAdjustmentsStore(pool);

    const record = await store.readAdjustmentById('adj-1');

    expect(record).toMatchObject({
      createdAt: '2026-11-18T10:43:23.456Z',
      updatedAt: '2026-11-18T10:45:00.001Z',
      approvedAt: '2026-11-18T11:00:00.250Z',
    });
    expect(record.rejectedAt).toBeUndefined();

    // Editing an already-approved adjustment keeps current.approvedAt (kpiAdjustmentsService).
    await store.updateAdjustment({ ...record, note: 'edited', version: 3 });

    const params = lastUpsertParams(pool);
    expect(params[CREATED_AT]).toBe('2026-11-18T10:43:23.456Z');
    expect(params[UPDATED_AT]).toBe('2026-11-18T10:45:00.001Z');
    expect(params[APPROVED_AT]).toBe('2026-11-18T11:00:00.250Z');
    expect(params[REJECTED_AT]).toBeNull();
  });

  it('normalizes rejected_at Date and treats null/unparseable approved_at as absent', async () => {
    const pool = createPool(buildAdjustmentRow({
      status: 'rejected',
      approved_at: 'not-a-date',
      rejected_at: new Date('2026-11-19T01:02:03.004Z'),
    }));
    const store = new PostgresKpiAdjustmentsStore(pool);

    const record = await store.readAdjustmentById('adj-1');

    expect(record.approvedAt).toBeUndefined();
    expect(record.rejectedAt).toBe('2026-11-19T01:02:03.004Z');

    await store.updateAdjustment(record);

    const params = lastUpsertParams(pool);
    expect(params[APPROVED_AT]).toBeNull();
    expect(params[REJECTED_AT]).toBe('2026-11-19T01:02:03.004Z');
  });
});

// v4-save-paths 5.3: lưu người tạo/cập nhật, đọc đủ người duyệt, xóa mềm trong giao dịch.
const CREATED_BY = 21;
const UPDATED_BY = 23;

function createTransactionalPool(updateRows) {
  const log = [];
  const query = vi.fn(async (sql, params) => {
    log.push([sql, params]);
    if (sql.startsWith('UPDATE kpi_adjustments SET deleted_at')) {
      return { rows: updateRows, rowCount: updateRows.length };
    }
    return { rows: [], rowCount: 1 };
  });
  const release = vi.fn();
  return { log, release, query, connect: vi.fn(async () => ({ query, release })) };
}

const transactionStatements = (pool) =>
  pool.log.map(([sql]) => sql).filter((sql) => /^(BEGIN|COMMIT|ROLLBACK|UPDATE kpi_adjustments SET deleted_at)/.test(sql))
    .map((sql) => sql.split(',')[0]);

describe('PostgresKpiAdjustmentsStore người tạo và xóa mềm (v4-save-paths 5.3)', () => {
  it('ghi người tạo và người cập nhật, không ghi đè người tạo, không sửa phiếu đã xóa', async () => {
    const pool = createPool(buildAdjustmentRow());
    const store = new PostgresKpiAdjustmentsStore(pool);
    const record = await store.readAdjustmentById('adj-1');

    await store.createAdjustment({ ...record, createdBy: 'nv.lan', updatedBy: 'nv.lan' });

    const call = pool.query.mock.calls.findLast(([sql]) => sql.startsWith('INSERT INTO kpi_adjustments'));
    expect(call[1][CREATED_BY]).toBe('nv.lan');
    expect(call[1][UPDATED_BY]).toBe('nv.lan');
    expect(call[0]).toContain('COALESCE(kpi_adjustments.created_by_account_id');
    expect(call[0]).toContain('kpi_adjustments.deleted_at IS NULL');
  });

  it('đọc theo mã trả người tạo, người cập nhật, người duyệt và bỏ phiếu đã xóa', async () => {
    const pool = createPool(buildAdjustmentRow({ created_by: 'nv.lan', updated_by: 'tp.minh', approved_by: 'tp.minh', rejected_by: '' }));
    const record = await new PostgresKpiAdjustmentsStore(pool).readAdjustmentById('adj-1');

    expect(record).toMatchObject({ createdBy: 'nv.lan', updatedBy: 'tp.minh', approvedBy: 'tp.minh' });
    expect(record.rejectedBy).toBeUndefined();
    const read = pool.query.mock.calls.find(([sql]) => sql.startsWith('SELECT') && sql.includes('FROM kpi_adjustments'));
    expect(read[0]).toContain('AS created_by');
    expect(read[0]).toContain('AS approved_by');
    expect(read[0]).toContain('deleted_at IS NULL');
  });

  it('xóa mềm chạy trong giao dịch và trả phiên bản mới', async () => {
    const pool = createTransactionalPool([{ id: 'adj-1', version: 3 }]);
    const entry = { action: 'delete', actor: 'tp.minh' };

    const result = await new PostgresKpiAdjustmentsStore(pool).softDeleteAdjustment({
      id: 'adj-1', actor: 'tp.minh', deletedAt: '2026-11-24T03:10:00.000Z', expectedVersion: 2, historyEntry: entry,
    });

    expect(result).toEqual({ id: 'adj-1', deletedAt: '2026-11-24T03:10:00.000Z', deletedBy: 'tp.minh', version: 3 });
    expect(transactionStatements(pool)).toEqual(['BEGIN', 'UPDATE kpi_adjustments SET deleted_at = $2::timestamptz', 'COMMIT']);
    const update = pool.log.find(([sql]) => sql.startsWith('UPDATE kpi_adjustments SET deleted_at'));
    expect(update[1]).toEqual(['adj-1', '2026-11-24T03:10:00.000Z', 'tp.minh', JSON.stringify([entry]), 2]);
    expect(pool.release).toHaveBeenCalledTimes(1);
  });

  it('xóa mềm không khớp phiên bản hoặc phiếu đã xóa: version_conflict và hoàn tác', async () => {
    const pool = createTransactionalPool([]);

    await expect(new PostgresKpiAdjustmentsStore(pool).softDeleteAdjustment({
      id: 'adj-1', actor: 'tp.minh', deletedAt: '2026-11-24T03:10:00.000Z', expectedVersion: 1, historyEntry: {},
    })).rejects.toThrow('version_conflict');
    expect(transactionStatements(pool)).toEqual(['BEGIN', 'UPDATE kpi_adjustments SET deleted_at = $2::timestamptz', 'ROLLBACK']);
  });
});
