import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  buildDeclarationImportPlan,
  describeInvalidImportRow,
  type DeclarationImportPlanDeps,
} from '../../server-v4/src/modules/declarations/declarationsImportPlan.ts';
import { mapImportedDeclaration } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';

type Existing = Record<string, unknown> & { key: string };

function makeDeps(existing: Existing[] = []): DeclarationImportPlanDeps {
  return {
    store: { readEcusSyncConfig: async () => null } as unknown as DeclarationImportPlanDeps['store'],
    repository: {
      listDeclarationsByKeys: async (keys: string[]) => existing.filter((row) => keys.includes(row.key)),
      listDeclarations: async () => existing,
      coerceDeclarationRecord: (row: unknown) => row,
    } as unknown as DeclarationImportPlanDeps['repository'],
  };
}

const goodRow = (soTk: string, extra: Record<string, unknown> = {}) => ({
  so_tk: soTk,
  nhanh: '1',
  date: '2026-05-08',
  mst: '0100000001',
  ...extra,
});

describe('buildDeclarationImportPlan counters and issues', () => {
  it('reports missing_so_tk with Vietnamese message', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), { rawRows: [{ date: '2026-05-08', nhanh: '1' }] });
    expect(plan.invalid).toBe(1);
    expect(plan.issues).toEqual([{ rowNumber: 1, code: 'missing_so_tk', message: 'Thiếu số tờ khai.' }]);
  });

  it('reports invalid_date and invalid_row', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), {
      rawRows: [goodRow('10512345678', { date: 'not-a-date' }), 'oops'],
    });
    expect(plan.issues.map((issue) => issue.code)).toEqual(['invalid_date', 'invalid_row']);
    expect(plan.issues[0].message).toBe('Ngày tờ khai trống hoặc sai định dạng (dd/mm/yyyy).');
    expect(plan.issues[1].message).toBe('Dòng không đọc được.');
    expect(describeInvalidImportRow(null)).toBe('invalid_row');
  });

  it('uses source_row_number when positive integer, else index + 1', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), {
      rawRows: [{ source_row_number: 7 }, { source_row_number: 0 }, { source_row_number: 'x' }],
    });
    expect(plan.issues.map((issue) => issue.rowNumber)).toEqual([7, 2, 3]);
  });

  it('counts filteredByTaxCode for MST outside includeTaxCodes', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), {
      rawRows: [goodRow('10512345678'), goodRow('10512345679', { mst: '0200000002' })],
      includeTaxCodes: ['0100000001'],
    });
    expect(plan.filteredByTaxCode).toBe(1);
    expect(plan.imported).toBe(1);
    expect(plan.invalid).toBe(0);
  });

  it('counts unchanged rows and keeps skipped = invalid + filtered + unchanged', async () => {
    const unchangedRaw = goodRow('10512345678');
    const existing = mapImportedDeclaration(unchangedRaw) as unknown as Existing;
    const plan = await buildDeclarationImportPlan(makeDeps([existing]), {
      rawRows: [unchangedRaw, { nhanh: '1' }, goodRow('10512345679', { mst: '0200000002' }), goodRow('10512345680')],
      includeTaxCodes: ['0100000001'],
    });
    expect(plan.unchanged).toBe(1);
    expect(plan.invalid).toBe(1);
    expect(plan.filteredByTaxCode).toBe(1);
    expect(plan.imported).toBe(1);
    expect(plan.skipped).toBe(plan.invalid + plan.filteredByTaxCode + plan.unchanged);
    expect(plan.skipped).toBe(3);
  });
});

describe('buildDeclarationImportPlan conservation property', () => {
  /**
   * Property 3 (phần bảo toàn): mọi hàng đầu vào được tính đúng một lần.
   * **Validates: Requirements 2.1, 4.4**
   */
  it('received = toInsert + toUpdate + unchanged + reviewLocked + invalid + filteredByTaxCode; issues = invalid', async () => {
    const rowArb = fc.record({
      kind: fc.constantFrom('valid', 'valid', 'valid', 'no_so_tk', 'no_date', 'garbage'),
      id: fc.integer({ min: 0, max: 5 }),
      mstIn: fc.boolean(),
      variant: fc.constantFrom('a', 'b'),
    });
    const existingArb = fc.record({
      id: fc.integer({ min: 0, max: 5 }),
      reviewed: fc.boolean(),
      variant: fc.constantFrom('a', 'b'),
    });
    const toRaw = (r: { kind: string; id: number; mstIn: boolean; variant: string }) => {
      const base = goodRow(`1051234560${r.id}`, {
        mst: r.mstIn ? '0100000001' : '0200000002',
        ten_dn: `Cong ty ${r.variant}`,
      });
      if (r.kind === 'no_so_tk') return { ...base, so_tk: '' };
      if (r.kind === 'no_date') return { ...base, date: 'bad' };
      if (r.kind === 'garbage') return 'oops';
      return base;
    };

    await fc.assert(
      fc.asyncProperty(
        fc.array(rowArb, { maxLength: 15 }),
        fc.array(existingArb, { maxLength: 6 }),
        async (rows, existingSeeds) => {
          const existing = existingSeeds
            .map((seed) => {
              const raw = goodRow(`1051234560${seed.id}`, { ten_dn: `Cong ty ${seed.variant}` });
              const mapped = mapImportedDeclaration(raw) as unknown as Existing;
              return { ...mapped, reviewed: seed.reviewed };
            })
            .filter((row, i, all) => all.findIndex((other) => other.key === row.key) === i);
          const rawRows = rows.map(toRaw);
          const plan = await buildDeclarationImportPlan(makeDeps(existing), {
            rawRows,
            includeTaxCodes: ['0100000001'],
          });
          const toInsert = plan.commitEntries.filter((entry) => entry.kind === 'insert').length;
          const toUpdate = plan.commitEntries.filter((entry) => entry.kind === 'update').length;
          expect(rawRows.length).toBe(
            toInsert + toUpdate + plan.unchanged + plan.reviewLocked + plan.invalid + plan.filteredByTaxCode,
          );
          expect(toInsert).toBe(plan.imported);
          expect(toUpdate).toBe(plan.updated);
          expect(plan.issues.length).toBe(plan.invalid);
          expect(plan.skipped).toBe(plan.invalid + plan.filteredByTaxCode + plan.unchanged);
        },
      ),
      { numRuns: 200 },
    );
  });
});
