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
    expect(plan.issues).toEqual([{ rowNumber: 1, code: 'missing_so_tk', severity: 'error', message: 'Thiếu số tờ khai.' }]);
    expect(plan.warnings).toBe(0);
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

  it('counts a row as unchanged when the stored record lacks C/O fields the file also lacks (cng-uj0)', async () => {
    const raw = goodRow('10512345678', { cong_ty: 'DD S4 ECUS', loai_hinh: 'B11', muc_hang: 7 });
    // Reader PostgreSQL (`buildCanonicalDeclaration`) không trả `co`, `co_codes`.
    const { co: _co, co_codes: _coCodes, ...stored } = mapImportedDeclaration(raw) as unknown as Existing;
    const same = await buildDeclarationImportPlan(makeDeps([stored as Existing]), { rawRows: [raw] });
    expect(same.previewRows[0].changedFields).toEqual([]);
    expect(same).toMatchObject({ unchanged: 1, updated: 0 });
    expect(same.commitEntries).toEqual([]);

    const withStaff = await buildDeclarationImportPlan(makeDeps([stored as Existing]), {
      rawRows: [{ ...raw, nhan_vien: 'DD NV4' }],
    });
    expect(withStaff).toMatchObject({ unchanged: 0, updated: 1 });
    expect(withStaff.previewRows[0].changedFields).toContain('nhan_vien');
    const coFields = withStaff.previewRows[0].changedFields.filter((field) => /^(co|has_co|co_codes|co_line_count)$/.test(field));
    expect(coFields).toEqual([]);
  });
});

describe('buildDeclarationImportPlan strict declaration number (Nguồn Excel) and import dates', () => {
  const plan = (rawRows: unknown[], strictDeclarationNumber?: boolean) =>
    buildDeclarationImportPlan(makeDeps(), { rawRows, strictDeclarationNumber });

  it('reports invalid_so_tk with the raw value for exponent numbers', async () => {
    const result = await plan([goodRow('1.05123E+11')], true);
    expect(result.invalid).toBe(1);
    expect(result.issues[0].code).toBe('invalid_so_tk');
    expect(result.issues[0].message).toBe(
      'Số tờ khai "1.05123E+11" không hợp lệ (cần 11 hoặc 12 chữ số, không có chữ hoặc dạng số mũ).',
    );
  });

  it.each(['3051234567', 'TK105123456780', 'abc'])('reports invalid_so_tk for %s', async (soTk) => {
    const result = await plan([goodRow(soTk)], true);
    expect(result.issues[0].code).toBe('invalid_so_tk');
  });

  it('normalizes spaced declaration numbers to digits', async () => {
    const result = await plan([goodRow('105 123 456 780')], true);
    expect(result.imported).toBe(1);
    expect(result.previewRows[0].so_tk_full).toBe('105123456780');
    expect(result.previewRows[0].key).toBe('10512345678_1');
  });

  it('keeps the old ECUS behavior without strictDeclarationNumber', async () => {
    const result = await plan([goodRow('3051234567')]);
    expect(result.imported).toBe(1);
  });

  it.each([['31/02/2026'], [45843]])('rejects import date %s as invalid_date', async (date) => {
    const result = await plan([goodRow('105123456780', { date })]);
    expect(result.issues[0].code).toBe('invalid_date');
  });

  it('adds a so_tk_normalized warning without dropping the row', async () => {
    const result = await plan([goodRow('105 123 456 780')], true);
    expect(result).toMatchObject({ imported: 1, invalid: 0, warnings: 1 });
    expect(result.issues).toEqual([
      {
        rowNumber: 1,
        code: 'so_tk_normalized',
        severity: 'warning',
        message: 'Số tờ khai "105 123 456 780" đã được chuyển thành 105123456780.',
      },
    ]);

    const dotted = await plan([goodRow('105.123.456.780')], true);
    expect(dotted.warnings).toBe(1);
    expect(dotted.previewRows[0].so_tk_full).toBe('105123456780');
  });

  it('adds no warning for clean numbers or for ECUS rows', async () => {
    for (const result of [await plan([goodRow('105123456780')], true), await plan([goodRow('105 123 456 780')])]) {
      expect(result.warnings).toBe(0);
      expect(result.issues).toEqual([]);
    }
  });

  it('keeps row order in plan issues and counts warnings apart from invalid', async () => {
    const result = await plan([goodRow('105 123 456 780'), goodRow('1.05123E+11')], true);
    expect(result).toMatchObject({ invalid: 1, warnings: 1 });
    expect(result.issues.map((issue) => issue.severity)).toEqual(['warning', 'error']);
  });
});

describe('buildDeclarationImportPlan Excel serial dates (Nguồn Excel, cng-q2t)', () => {
  const plan = (rawRows: unknown[], strictDeclarationNumber?: boolean) =>
    buildDeclarationImportPlan(makeDeps(), { rawRows, strictDeclarationNumber });

  it.each([
    ['client gửi số serial trong date', { date: 46208 }],
    ['frontend gửi ngày đã quy đổi và raw_date gốc', { date: '2026-07-05', raw_date: '46208' }],
  ])('imports the row with a date_serial_converted warning (%s)', async (_label, extra) => {
    const result = await plan([goodRow('105123456780', { ...extra, source_row_number: 2 })], true);
    expect(result).toMatchObject({ imported: 1, invalid: 0, warnings: 1 });
    expect(result.previewRows[0].date).toBe('2026-07-05');
    expect(result.issues).toEqual([
      {
        rowNumber: 2,
        code: 'date_serial_converted',
        severity: 'warning',
        message: 'Ô ngày dạng số 46208 đã được hiểu là 05/07/2026.',
      },
    ]);
  });

  it('counts a row with two warnings once', async () => {
    const result = await plan([goodRow('105 123 456 780', { date: 46208 })], true);
    expect(result.warnings).toBe(1);
    expect(result.issues.map((issue) => issue.code)).toEqual(['so_tk_normalized', 'date_serial_converted']);
  });

  it('keeps invalid_date for serials outside 2000–2099 and for ECUS rows', async () => {
    const outOfRange = await plan([goodRow('105123456780', { date: 73051 })], true);
    const ecus = await plan([goodRow('105123456780', { date: 46208 })]);
    for (const result of [outOfRange, ecus]) {
      expect(result).toMatchObject({ imported: 0, invalid: 1, warnings: 0 });
      expect(result.issues).toEqual([expect.objectContaining({ code: 'invalid_date', severity: 'error' })]);
    }
  });

  it('adds no date warning for text dates', async () => {
    const result = await plan([goodRow('105123456780', { date: '2026-07-05', raw_date: '05/07/2026' })], true);
    expect(result.warnings).toBe(0);
    expect(result.issues).toEqual([]);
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
