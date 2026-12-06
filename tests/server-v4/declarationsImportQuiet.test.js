import { describe, expect, it } from 'vitest';
import {
  licenceSettled,
  suffixOf,
  supersededInBatch,
  validateImportRange,
} from '../../server-v4/src/modules/declarations/declarationsImportQuiet.ts';
import { mergeDeclarationRows } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { buildDeclarationImportPlan } from '../../server-v4/src/modules/declarations/declarationsImportPlan.ts';

const makePlanDeps = (existing = []) => ({
  store: { readEcusSyncConfig: async () => null },
  repository: {
    listDeclarationsByKeys: async (keys) => existing.filter((row) => keys.includes(row.key)),
    listDeclarations: async () => existing,
    coerceDeclarationRecord: (row) => row,
  },
});

// Bang test cua design.md muc 5.1 (R8): dong bo lap lai khong sinh cap nhat gia.
describe('licenceSettled (Q1)', () => {
  it('is true when licenseSourceCodes has at least one code', () => {
    expect(licenceSettled({ licenseSourceCodes: ['HDGC'] })).toBe(true);
  });

  it('is true when licenseRuleStamp is a non-empty string', () => {
    expect(licenceSettled({ licenseRuleStamp: 'manual' })).toBe(true);
  });

  it('is false when neither source codes nor stamp exist', () => {
    expect(licenceSettled({ licenseSourceCodes: [], licenseRuleStamp: '' })).toBe(false);
    expect(licenceSettled({})).toBe(false);
  });
});

describe('mergeDeclarationRows skips licence fills once the licence is settled (Q1)', () => {
  it('keeps changed false when existing has source codes and incoming carries licence numbers', () => {
    const existing = { licenses: 0, licenseCodes: [], licenseSourceCodes: ['HDGC'] };
    const incoming = { licenses: 1, licenseCodes: ['HDGC'], licenseSourceCodes: ['HDGC'] };
    const result = mergeDeclarationRows(existing, incoming);
    expect(result.changed).toBe(false);
    expect(result.changedFields).not.toContain('licenses');
    expect(result.changedFields).not.toContain('licenseCodes');
    expect(result.changedFields).not.toContain('licenseSourceCodes');
  });

  it('keeps changed false when existing has only a licence rule stamp', () => {
    const existing = { licenseRuleStamp: 'manual' };
    const incoming = { licenses: 2 };
    const result = mergeDeclarationRows(existing, incoming);
    expect(result.changed).toBe(false);
  });

  it('still fills licence fields when the licence is not settled', () => {
    const existing = { licenses: 0 };
    const incoming = { licenses: 1, licenseSourceCodes: ['ZN02'], license_count: 1 };
    const result = mergeDeclarationRows(existing, incoming);
    expect(result.row.licenses).toBe(1);
    expect(result.row.licenseSourceCodes).toEqual(['ZN02']);
    expect(result.changed).toBe(true);
  });
});

describe('co never marks a change (Q2)', () => {
  it('copies a non-blank incoming co into the merged row without marking a change', () => {
    const existing = { mst: '0100000001' };
    const incoming = { mst: '0100000001', co: 'Có' };
    const result = mergeDeclarationRows(existing, incoming);
    expect(result.changed).toBe(false);
    expect(result.changedFields).toEqual([]);
    expect(result.row.co).toBe('Có');
  });

  it('does not overwrite an existing co with a blank incoming one', () => {
    const existing = { mst: '0100000001', co: 'Có' };
    const incoming = { mst: '0100000001', co: '' };
    const result = mergeDeclarationRows(existing, incoming);
    expect(result.changed).toBe(false);
    expect(result.row.co).toBe('Có');
  });
});

describe('supersededInBatch (Q3)', () => {
  it('marks the lower-suffix row of the same key', () => {
    const rows = [
      { key: 'A_1', so_tk_full: '309241154040' },
      { key: 'A_1', so_tk_full: '309241154041' },
      { key: 'B_1', so_tk_full: '309241154042' },
    ];
    expect(supersededInBatch(rows)).toEqual(new Set([0]));
  });

  it('marks nothing when suffixes tie or keys differ', () => {
    expect(supersededInBatch([
      { key: 'A_1', so_tk_full: '309241154041' },
      { key: 'A_1', so_tk_full: '309241154041' },
    ])).toEqual(new Set());
  });

  it('plans the batch of two versions as one merge with the higher-suffix content', async () => {
    const rawRows = [
      { so_tk: '309241154040', nhanh: '1', date: '2026-05-08', mst: '0100000001', co_line_count: 10 },
      { so_tk: '309241154041', nhanh: '1', date: '2026-05-08', mst: '0100000001', co_line_count: 11 },
    ];
    const plan = await buildDeclarationImportPlan(makePlanDeps(), { rawRows });
    expect(plan.unchanged).toBe(1);
    expect(plan.imported).toBe(1);
    expect(plan.updated).toBe(0);
    const inserts = plan.commitEntries.filter((entry) => entry.kind === 'insert');
    expect(inserts).toHaveLength(1);
    expect(inserts[0].nextRecord.co_line_count).toBe(11);
  });

  it('plans the same batch twice against its own result with zero insert and zero update', async () => {
    const rawRows = [
      { so_tk: '309241154040', nhanh: '1', date: '2026-05-08', mst: '0100000001', co_line_count: 10 },
      { so_tk: '309241154041', nhanh: '1', date: '2026-05-08', mst: '0100000001', co_line_count: 11 },
    ];
    const first = await buildDeclarationImportPlan(makePlanDeps(), { rawRows });
    const stored = first.commitEntries.map((entry) => ({ ...entry.nextRecord, key: entry.key }));
    const second = await buildDeclarationImportPlan(makePlanDeps(stored), { rawRows });
    expect(second.commitEntries.filter((entry) => entry.kind === 'insert')).toHaveLength(0);
    expect(second.commitEntries.filter((entry) => entry.kind === 'update')).toHaveLength(0);
    expect(second.updated).toBe(0);
    expect(second.imported).toBe(0);
  });
});

describe('mergeDeclarationRows ignores a lower-suffix incoming row (Q4)', () => {
  it('returns the existing row unchanged when the incoming suffix is lower', () => {
    const existing = { co_line_count: 11, so_tk_full: '309241154041' };
    const incoming = { co_line_count: 10, so_tk_full: '309241154040' };
    const result = mergeDeclarationRows(existing, incoming);
    expect(result.changed).toBe(false);
    expect(result.changedFields).toEqual([]);
    expect(result.row.co_line_count).toBe(11);
    expect(result.row.so_tk_full).toBe('309241154041');
  });

  it('still merges normally when suffixes are equal', () => {
    const existing = { co_line_count: 10, so_tk_full: '309241154041' };
    const incoming = { co_line_count: 12, so_tk_full: '309241154041' };
    const result = mergeDeclarationRows(existing, incoming);
    expect(result.row.co_line_count).toBe(12);
  });

  it('suffixOf reads digits after the 11th digit', () => {
    expect(suffixOf('309241154041')).toBe(1);
    expect(suffixOf('30924115404')).toBe(0);
    expect(suffixOf('309241154040')).toBe(0);
    expect(suffixOf('')).toBe(0);
  });
});

describe('validateImportRange (Q5)', () => {
  it('throws invalid_range when to is before from', () => {
    expect(() => validateImportRange({ from: '2026-12-04', to: '2026-12-01' })).toThrowError(
      expect.objectContaining({ statusCode: 400, code: 'invalid_range' }),
    );
    expect(() => validateImportRange({ from: '2026-12-04', to: '2026-12-01' })).toThrow(
      'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.',
    );
  });

  it('throws invalid_range when the range spans more than 366 days', () => {
    expect(() => validateImportRange({ from: '2025-01-01', to: '2026-12-31' })).toThrow(
      'Khoảng ngày tối đa 366 ngày.',
    );
  });

  it('allows a missing date and a valid range', () => {
    expect(() => validateImportRange({ from: '2026-12-04' })).not.toThrow();
    expect(() => validateImportRange({})).not.toThrow();
    expect(() => validateImportRange({ from: '2026-12-01', to: '2026-12-04' })).not.toThrow();
  });
});
