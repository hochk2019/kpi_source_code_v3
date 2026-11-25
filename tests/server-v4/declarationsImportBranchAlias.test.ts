import { describe, expect, it } from 'vitest';
import { buildReportData } from '../../packages/domain/src/reportingLegacyMath.js';
import {
  findBranchAliasCandidate,
  rebindToCandidate,
  soTksFromKeys,
} from '../../server-v4/src/modules/declarations/declarationsImportBranchAlias.ts';
import {
  buildDeclarationImportPlan,
  type DeclarationImportPlanDeps,
} from '../../server-v4/src/modules/declarations/declarationsImportPlan.ts';

// QĐ-1 A (task 3.5): gộp tờ khai lệch nhánh khi một bên nhánh rỗng và chỉ có đúng 1 ứng viên.
type Row = Record<string, unknown> & { key: string };
const X = '10512345678';

/** Store giả trong bộ nhớ (khóa → bản ghi); áp `commitEntries` sau mỗi plan như store thật. */
function makeStore() {
  const rows = new Map<string, Row>();
  const copy = (row: Row) => structuredClone(row);
  const deps: DeclarationImportPlanDeps = {
    store: { readEcusSyncConfig: async () => null } as unknown as DeclarationImportPlanDeps['store'],
    repository: {
      listDeclarationsByKeys: async (keys: string[]) => keys.filter((key) => rows.has(key)).map((key) => copy(rows.get(key)!)),
      listDeclarations: async () => [...rows.values()].map(copy),
      listDeclarationsBySoTk: async (soTks: string[]) =>
        [...rows.values()].filter((row) => soTks.includes(String(row.so_tk))).map(copy),
      coerceDeclarationRecord: (row: unknown) => row,
    } as unknown as DeclarationImportPlanDeps['repository'],
  };
  async function importRows(rawRows: unknown[]) {
    const plan = await buildDeclarationImportPlan(deps, { rawRows });
    for (const entry of plan.commitEntries) rows.set(entry.key, copy(entry.nextRecord as Row));
    return plan;
  }
  return { rows, importRows };
}

const ecusRow = () => ({ so_tk: '105123456780', ngay_dang_ky: new Date(Date.UTC(2026, 6, 5)), mst: '0101234567', muc_hang: 7 });
const excelRow = (nhanh: string) => ({
  so_tk: '105123456780',
  nhanh,
  date: '2026-07-05',
  mst: '0101234567',
  num_items: 3,
  nhan_vien: 'Lan',
});
const keys = (rows: Map<string, Row>) => [...rows.keys()].sort();

describe('buildDeclarationImportPlan branch alias (QĐ-1)', () => {
  it('ECUS then Excel branch 1 → one record keeping the ECUS key', async () => {
    const store = makeStore();
    await store.importRows([ecusRow()]);
    const plan = await store.importRows([excelRow('1')]);
    expect(plan).toMatchObject({ imported: 0, updated: 1 });
    expect(plan.previewRows[0]).toMatchObject({ status: 'existing', key: `${X}_`, nhanh: '' });
    expect(keys(store.rows)).toEqual([`${X}_`]);
    expect(store.rows.get(`${X}_`)).toMatchObject({ nhan_vien: 'Lan', nhanh: '' });

    const report = buildReportData([...store.rows.values()], { from: '2026-07-01', to: '2026-07-31' }) as {
      summary: { decls: number };
    };
    expect(report.summary.decls).toBe(1);
  });

  it('Excel branch 1 then ECUS → one record keeping the Excel key', async () => {
    const store = makeStore();
    await store.importRows([excelRow('1')]);
    await store.importRows([ecusRow()]);
    expect(keys(store.rows)).toEqual([`${X}_1`]);
    expect(store.rows.get(`${X}_1`)).toMatchObject({ nhanh: '1', nhan_vien: 'Lan', num_items: 7 });
  });

  it('two branch candidates → ECUS row creates a new record', async () => {
    const store = makeStore();
    await store.importRows([excelRow('1')]);
    await store.importRows([excelRow('2')]);
    const plan = await store.importRows([ecusRow()]);
    expect(plan.imported).toBe(1);
    expect(keys(store.rows)).toEqual([`${X}_`, `${X}_1`, `${X}_2`]);
  });

  it('both branches non-empty and different → separate records', async () => {
    const store = makeStore();
    await store.importRows([excelRow('1')]);
    await store.importRows([excelRow('2')]);
    expect(keys(store.rows)).toEqual([`${X}_1`, `${X}_2`]);
  });

  it('same batch ECUS then Excel branch 1 → one record, imported=1, updated=1', async () => {
    const store = makeStore();
    const plan = await store.importRows([ecusRow(), excelRow('1')]);
    expect(plan).toMatchObject({ imported: 1, updated: 1 });
    expect(keys(store.rows)).toEqual([`${X}_`]);
  });

  it('review-locked candidate → reviewLocked=1 and no new record', async () => {
    const store = makeStore();
    await store.importRows([ecusRow()]);
    store.rows.set(`${X}_`, { ...store.rows.get(`${X}_`)!, reviewed: true });
    const plan = await store.importRows([excelRow('1')]);
    expect(plan).toMatchObject({ imported: 0, updated: 0, reviewLocked: 1 });
    expect(keys(store.rows)).toEqual([`${X}_`]);
  });
});

describe('branch alias helpers', () => {
  const row = (nhanh: string, so_tk = X) => ({ key: `${so_tk}_${nhanh}`, so_tk, nhanh });

  it('findBranchAliasCandidate requires exactly one candidate with an empty branch on one side', () => {
    expect(findBranchAliasCandidate(row(''), [row('1')])).toEqual(row('1'));
    expect(findBranchAliasCandidate(row(''), [row('1'), row('2')])).toBeNull();
    expect(findBranchAliasCandidate(row('2'), [row('1')])).toBeNull();
    expect(findBranchAliasCandidate(row('1'), [row(''), row('2')])).toEqual(row(''));
    expect(findBranchAliasCandidate(row('1'), [row('', '10599999999')])).toBeNull();
  });

  it('rebindToCandidate copies identity fields and drops the ones the candidate lacks', () => {
    const mapped = { key: `${X}_1`, id: 'a', declaration_id: 'decl-a', nhanh: '1', branch: '1', branch_code: '1', mst: 'm' };
    const rebound = rebindToCandidate(mapped, { key: `${X}_`, id: 'b', declaration_id: 'decl-b', nhanh: '', branch: '' });
    expect(rebound).toEqual({ key: `${X}_`, id: 'b', declaration_id: 'decl-b', nhanh: '', branch: '', mst: 'm' });
    expect(mapped.key).toBe(`${X}_1`);
  });

  it('soTksFromKeys returns unique 11-digit numbers', () => {
    expect(soTksFromKeys([`${X}_`, `${X}_1`, '10599999999_A_B', 'broken'])).toEqual([X, '10599999999']);
  });
});
