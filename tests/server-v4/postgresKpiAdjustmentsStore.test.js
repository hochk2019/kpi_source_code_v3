import { describe, expect, it, vi } from 'vitest';

import { PostgresKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/postgresKpiAdjustmentsStore.ts';

// toUpsertParams order: $20 created_at, $22 updated_at, $24 approved_at, $26 rejected_at
const CREATED_AT = 19;
const UPDATED_AT = 21;
const APPROVED_AT = 23;
const REJECTED_AT = 25;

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
