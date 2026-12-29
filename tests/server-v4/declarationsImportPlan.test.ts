import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  buildDeclarationImportPlan,
  describeInvalidImportRow,
  type DeclarationImportPlanDeps,
  type ImportAssigneeLookup,
} from '../../server-v4/src/modules/declarations/declarationsImportPlan.ts';
import { mapImportedDeclaration } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import {
  resolveAssignee,
  type Period,
  type RosterMember,
} from '../../server-v4/src/modules/mst-assignments/mstPeriodRules.ts';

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
  it('ưu tiên vai trò theo ngày, dùng đúng tên HQ cũ chưa có MST khi chưa có vai trò', async () => {
    const deps = makeDeps();
    const base = { mst: '0100000001', direct: false, opens: true };
    const old = { name: 'ABC', taxCode: '', legacyKey: 'hq:link-82' };
    deps.store.readPayerRoles = async () => [
      { ...base, revision: '3', day: '2027-01-01', candidates: [], direct: true },
      { ...base, revision: '2', day: '2026-12-30', candidates: [], opens: false },
      { ...base, revision: '1', day: '2026-12-29', candidates: [{ name: 'FCL', taxCode: '0110161401' }] },
      { ...base, revision: 'legacy', day: '2026-12-01', candidates: [old], source: 'legacy' },
    ];
    const result = await buildDeclarationImportPlan(deps, { rawRows: [
      goodRow('10512345671', { date: '2026-12-26' }),
      goodRow('10512345672', { date: '2026-12-28', agency: 'JNB' }),
      goodRow('10512345673', { date: '2026-12-29' }),
      goodRow('10512345674', { date: '2026-12-30' }),
      goodRow('10512345675', { date: '2027-01-01' }),
    ] });
    expect(result.previewRows.map(row => [row.payerState, row.agency])).toEqual([
      ['agency', 'ABC'], ['pending', ''], ['agency', 'FCL'], [undefined, ''], ['direct', ''],
    ]);
    expect(result.commitEntries[1].nextRecord.payerDecision).toMatchObject({ source: 'legacy', rawAgency: 'JNB' });
  });
  it('uses only dated payer evidence for new declarations and never concatenates all available agencies', async () => {
    const deps = makeDeps();
    const fcl = { name: 'FCL', taxCode: '0110161401' };
    const other = { name: 'JNB', taxCode: '0110161402' };
    deps.store.readPayerRoles = async () => [
      { mst: '0100000001', revision: '2', day: '2026-12-12', candidates: [fcl, other], direct: true, opens: true },
      { mst: '0100000001', revision: '1', day: '2026-11-01', candidates: [fcl], direct: false, opens: true },
    ];
    deps.repository.listDeletedDeclarationKeys = async () => ['10512345676_1'];
    const result = await buildDeclarationImportPlan(deps, { rawRows: [
      goodRow('10512345671', { date: '2026-11-30' }),
      goodRow('10512345672', { date: '2026-12-01' }),
      goodRow('10512345673', { date: '2026-12-12' }),
      goodRow('10512345674', { date: '2026-12-12', agency: 'jnb' }),
      goodRow('10512345675', { date: '2026-12-12', agency: 'JNB, FCL' }),
      goodRow('10512345676', { date: '2026-12-12' }),
    ] });
    expect(result.previewRows.map(row => [row.payerState, row.agency])).toEqual([
      [undefined, ''], ['agency', 'FCL'], ['pending', ''], ['agency', 'JNB'], ['pending', ''], [undefined, ''],
    ]);
    expect(result.commitEntries[2].nextRecord.payerDecision).toMatchObject({ direct: true, candidates: [fcl, other] });
  });
  it('counts a reviewed declaration that only gets blank fields filled as updated + reviewedFilled (cng-p1w3)', async () => {
    const existing = { ...(mapImportedDeclaration(goodRow('10512345678')) as unknown as Existing), reviewed: true };
    const plan = await buildDeclarationImportPlan(makeDeps([existing]), {
      rawRows: [goodRow('10512345678', { cong_ty: 'Cty Bo Sung' })],
    });
    expect(plan.updated).toBe(1);
    expect(plan.reviewedFilled).toBe(1);
    expect(plan.reviewLocked).toBe(0);
    expect(plan.commitEntries[0].nextRecord).toMatchObject({ cong_ty: 'Cty Bo Sung', reviewed: true });
  });

  it('counts new rows whose key belongs to a soft-deleted declaration as restored (QĐ-03, cng-fgum)', async () => {
    const deps = makeDeps();
    const asked: string[][] = [];
    (deps.repository as Record<string, unknown>).listDeletedDeclarationKeys = async (keys: string[]) => {
      asked.push(keys);
      return keys.filter((key) => key === '10512345678_1');
    };
    const plan = await buildDeclarationImportPlan(deps, {
      rawRows: [goodRow('10512345678'), goodRow('10512345679')],
    });
    expect(plan.imported).toBe(2);
    expect(plan.restored).toBe(1);
    expect(asked).toEqual([['10512345678_1', '10512345679_1']]);
  });

  it('restored is 0 when the repository cannot list deleted keys (SQLite)', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), { rawRows: [goodRow('10512345678')] });
    expect(plan.restored).toBe(0);
    expect(plan.reviewedFilled).toBe(0);
  });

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
    expect(plan.issues[0].message).toBe('Ngày tờ khai sai định dạng (dd/mm/yyyy): "not-a-date".');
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
          expect(plan.issues.filter((issue) => issue.severity === 'error').length).toBe(plan.invalid);
          expect(plan.skipped).toBe(plan.invalid + plan.filteredByTaxCode + plan.unchanged);
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('buildDeclarationImportPlan assignee lookup (R2)', () => {
  // Lookup giả theo bảng của tasks.md B1: MST 0999000011 có giai đoạn 2026-01-01..2026-06-30
  // Hương (nhập) / Minh (xuất) thuộc "Tổ 1"; MST 0999000012 không có trong bảng gán.
  const PERIODS: Period[] = [
    {
      mst: '0999000011',
      effective_from: '2026-01-01',
      effective_to: '2026-06-30',
      person_import: 'Nguyễn Thị Hương',
      person_export: 'Trần Văn Minh',
      team: 'Tổ 1',
    },
  ];
  const ROSTER: RosterMember[] = [
    { full_name: 'Nguyễn Thị Hương', team_name: 'Tổ 1' },
    { full_name: 'Trần Văn Minh', team_name: 'Tổ 1' },
  ];

  function makeLookupFake() {
    const state = { loadCalls: 0 };
    const lookup: ImportAssigneeLookup = {
      async load() {
        state.loadCalls += 1;
        return {
          resolve: (input: { mst: string; declaredAt: string; isExport: boolean }) =>
            resolveAssignee(PERIODS.filter((period) => period.mst === input.mst), ROSTER, input),
          isKnown: (mst: string) => PERIODS.some((period) => period.mst === mst),
        };
      },
    };
    return { lookup, state };
  }

  const mstRow = (soTk: string, extra: Record<string, unknown> = {}) => ({
    so_tk: soTk,
    nhanh: '1',
    date: '2026-03-01',
    mst: '0999000011',
    ...extra,
  });

  const depsWithLookup = (existing: Existing[] = []) => {
    const fake = makeLookupFake();
    return { deps: { ...makeDeps(existing), assignees: fake.lookup }, fake };
  };

  it('resolves staff and team of an import row inside the period (R2.1)', async () => {
    const { deps, fake } = depsWithLookup();
    const plan = await buildDeclarationImportPlan(deps, { rawRows: [mstRow('10512345678')] });
    expect(plan.previewRows[0]).toMatchObject({
      nhan_vien: 'Nguyễn Thị Hương',
      staff_name_snapshot: 'Nguyễn Thị Hương',
      team: 'Tổ 1',
      team_name_snapshot: 'Tổ 1',
    });
    expect(fake.state.loadCalls).toBe(1);
  });

  it('resolves the export person of an export declaration', async () => {
    const { deps } = depsWithLookup();
    const plan = await buildDeclarationImportPlan(deps, { rawRows: [mstRow('10512345678', { is_export: true })] });
    expect(plan.previewRows[0]).toMatchObject({ nhan_vien: 'Trần Văn Minh', team: 'Tổ 1' });
  });

  it('calls load() once for several rows', async () => {
    const { deps, fake } = depsWithLookup();
    await buildDeclarationImportPlan(deps, {
      rawRows: [mstRow('10512345678'), mstRow('10512345679'), mstRow('10512345680')],
    });
    expect(fake.state.loadCalls).toBe(1);
  });

  it('leaves staff empty outside every period (L2)', async () => {
    const { deps } = depsWithLookup();
    const plan = await buildDeclarationImportPlan(deps, { rawRows: [mstRow('10512345678', { date: '2026-09-01' })] });
    expect(plan.previewRows[0].nhan_vien).toBe('');
    expect(plan.previewRows[0].team).toBe('');
  });

  it('keeps the staff name the file already carries (R2.2)', async () => {
    const { deps } = depsWithLookup();
    const plan = await buildDeclarationImportPlan(deps, {
      rawRows: [mstRow('10512345678', { nhan_vien: 'Người Khác' })],
    });
    expect(plan.previewRows[0].nhan_vien).toBe('Người Khác');
  });

  it('never changes the staff of an existing declaration (R2.3)', async () => {
    const raw = mstRow('10512345678');
    const existing = {
      ...(mapImportedDeclaration(raw) as unknown as Existing),
      nhan_vien: 'Cũ',
      staff_name_snapshot: 'Cũ',
      team: 'Tổ Cũ',
      team_name_snapshot: 'Tổ Cũ',
    };
    const { deps } = depsWithLookup([existing]);
    const plan = await buildDeclarationImportPlan(deps, { rawRows: [raw] });
    expect(plan.previewRows[0].nhan_vien).toBe('Cũ');
    expect(plan.commitEntries).toEqual([]);
    expect(plan.unchanged).toBe(1);
  });

  it('fills the staff of an existing declaration whose staff is empty', async () => {
    const raw = mstRow('10512345678');
    const existing = mapImportedDeclaration(raw) as unknown as Existing;
    const { deps } = depsWithLookup([existing]);
    const plan = await buildDeclarationImportPlan(deps, { rawRows: [raw] });
    expect(plan.updated).toBe(1);
    const [entry] = plan.commitEntries;
    expect(entry.kind).toBe('update');
    expect(entry.nextRecord).toMatchObject({ nhan_vien: 'Nguyễn Thị Hương', team: 'Tổ 1' });
  });

  it('leaves a reviewed declaration untouched and counts it as reviewLocked', async () => {
    const raw = mstRow('10512345678');
    const existing = { ...(mapImportedDeclaration(raw) as unknown as Existing), reviewed: true };
    const { deps } = depsWithLookup([existing]);
    const plan = await buildDeclarationImportPlan(deps, { rawRows: [raw] });
    expect(plan.reviewLocked).toBe(1);
    expect(plan.commitEntries).toEqual([]);
    expect(plan.previewRows[0].nhan_vien).toBe('');
  });

  it('reports an unknown MST in assignment.newTaxCodes and leaves staff empty', async () => {
    const { deps } = depsWithLookup();
    const plan = await buildDeclarationImportPlan(deps, {
      rawRows: [mstRow('10512345678', { mst: '0999000012' })],
    });
    expect(plan.previewRows[0].nhan_vien).toBe('');
    expect(plan.assignment.newTaxCodes).toEqual(['0999000012']);
  });

  it('never reports the trial tax code 9999999999998 as new (T4)', async () => {
    const { deps } = depsWithLookup();
    const plan = await buildDeclarationImportPlan(deps, {
      rawRows: [
        mstRow('10512345678', { mst: '0999000012' }),
        mstRow('10512345679', { mst: '9999999999998' }),
      ],
    });
    expect(plan.assignment.newTaxCodes).toEqual(['0999000012']);
  });

  it('does not report the known MST or invalid/filtered rows in newTaxCodes', async () => {
    const { deps } = depsWithLookup();
    const plan = await buildDeclarationImportPlan(deps, {
      rawRows: [
        mstRow('10512345678'),
        mstRow('10512345679', { mst: '0999000012' }),
        mstRow('10512345680', { mst: '0300000003' }),
        { nhanh: '1', mst: '0400000004' },
      ],
      includeTaxCodes: ['0999000011', '0999000012', '0400000004'],
    });
    // 0300000003 bị lọc (không thuộc includeTaxCodes); 0400000004 thiếu số tờ khai (invalid).
    expect(plan.assignment.newTaxCodes).toEqual(['0999000012']);
  });

  it('counts preview rows left without staff in assignment.unassigned', async () => {
    const { deps } = depsWithLookup();
    const plan = await buildDeclarationImportPlan(deps, {
      rawRows: [
        mstRow('10512345678', { mst: '0999000012' }),
        mstRow('10512345679', { mst: '0999000012' }),
        mstRow('10512345680', { date: '2026-09-01' }),
        mstRow('10512345681'),
      ],
    });
    expect(plan.assignment.unassigned).toBe(3);
  });

  it('does not call load() and keeps staff empty when autoAssignStaff is false', async () => {
    const { deps, fake } = depsWithLookup();
    const plan = await buildDeclarationImportPlan(deps, { rawRows: [mstRow('10512345678')], autoAssignStaff: false });
    expect(fake.state.loadCalls).toBe(0);
    expect(plan.previewRows[0].nhan_vien).toBe('');
    expect(plan.assignment.newTaxCodes).toEqual([]);
  });

  it('without a lookup in deps the plan is the plan before this task plus assignment', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), { rawRows: [mstRow('10512345678')] });
    expect(plan.previewRows[0].nhan_vien).toBe('');
    expect(plan.imported).toBe(1);
    expect(plan.assignment).toEqual({ unassigned: 1, newTaxCodes: [] });
  });

  it('rejects with the same error when load() rejects', async () => {
    const failure = new Error('assignments store down');
    const lookup: ImportAssigneeLookup = {
      load: async () => {
        throw failure;
      },
    };
    await expect(
      buildDeclarationImportPlan({ ...makeDeps(), assignees: lookup }, { rawRows: [mstRow('10512345678')] }),
    ).rejects.toBe(failure);
  });
});

describe('buildDeclarationImportPlan license reconcile (B3)', () => {
  const licenseRuleSet = {
    license: {
      defaultPoints: 1,
      codePoints: [],
      exclude: { codes: ['AA01'], agencies: [] },
    },
  };
  const licenseRow = () => goodRow('10512345678', { license_codes: ['AA01', 'CC03'] });
  const depsWithLicenseRules = (load: () => Promise<{ ruleSet: unknown } | null>, existing: Existing[] = []) => ({
    ...makeDeps(existing),
    licenseRules: { load },
  });

  it('reconciles a new row in the preview row and the commit entry', async () => {
    const plan = await buildDeclarationImportPlan(
      depsWithLicenseRules(async () => ({ ruleSet: licenseRuleSet })) as unknown as DeclarationImportPlanDeps,
      { rawRows: [licenseRow()] },
    );

    for (const row of [plan.previewRows[0], plan.commitEntries[0].nextRecord]) {
      expect(row.licenseExcludedCodes).toEqual(['AA01']);
      expect(row.licenseCodes).toEqual(['CC03']);
      expect(row.license_count).toBe(1);
      expect(row.licenseSourceCodes).toEqual(['AA01', 'CC03']);
    }
  });

  it('keeps the current mapping when deps have no licenseRules lookup', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), { rawRows: [licenseRow()] });

    expect(plan.previewRows[0].licenseExcludedCodes).toEqual([]);
    expect(plan.previewRows[0].licenseCodes).toEqual(['AA01', 'CC03']);
    expect(plan.previewRows[0].license_count).toBe(2);
  });

  it('keeps the current mapping and does not throw when licenseRules.load() rejects', async () => {
    const plan = await buildDeclarationImportPlan(
      depsWithLicenseRules(async () => {
        throw new Error('rules store down');
      }) as unknown as DeclarationImportPlanDeps,
      { rawRows: [licenseRow()] },
    );

    expect(plan.previewRows[0].licenseExcludedCodes).toEqual([]);
    expect(plan.previewRows[0].licenseCodes).toEqual(['AA01', 'CC03']);
    expect(plan.previewRows[0].license_count).toBe(2);
  });

  it('does not reconcile an existing row inside the plan', async () => {
    const raw = licenseRow();
    const existing = mapImportedDeclaration(raw) as unknown as Existing;
    const plan = await buildDeclarationImportPlan(
      depsWithLicenseRules(async () => ({ ruleSet: licenseRuleSet }), [existing]) as unknown as DeclarationImportPlanDeps,
      { rawRows: [raw] },
    );

    expect(plan.unchanged).toBe(1);
    expect(plan.commitEntries).toEqual([]);
  });
});


describe('buildDeclarationImportPlan — đại lý alias (N02)', () => {
  it('tờ trống đại lý nhập ABC: commit có agency_text; nhập lần hai unchanged', async () => {
    const mappedBase = mapImportedDeclaration(goodRow('10512345678')) as Record<string, unknown>;
    const existing = {
      ...(mappedBase as Existing),
      agency: '',
      agency_text: '',
      dai_ly: '',
    };
    const plan1 = await buildDeclarationImportPlan(makeDeps([existing]), {
      rawRows: [goodRow('10512345678', { agency: 'ABC' })],
    });
    expect(plan1.updated).toBe(1);
    expect(plan1.commitEntries[0]?.nextRecord).toMatchObject({
      agency: 'ABC',
      agency_text: 'ABC',
      dai_ly: 'ABC',
    });

    const afterFirst = plan1.commitEntries[0].nextRecord as Existing;
    const plan2 = await buildDeclarationImportPlan(makeDeps([afterFirst]), {
      rawRows: [goodRow('10512345678', { agency: 'ABC' })],
    });
    expect(plan2.unchanged).toBe(1);
    expect(plan2.commitEntries).toEqual([]);
  });

  it('đại lý đã có: nguồn trống không cập nhật', async () => {
    const existing = mapImportedDeclaration(goodRow('10512345678', { agency: 'Đại lý cũ' })) as unknown as Existing;
    const plan = await buildDeclarationImportPlan(makeDeps([existing]), {
      rawRows: [goodRow('10512345678', { agency: '' })],
    });
    expect(plan.unchanged).toBe(1);
  });
});

describe('buildDeclarationImportPlan — canonicalStaff theo timeline (design 5.6)', () => {
  // Stub lookup co canonicalStaff: 'huong nt' la alias cua Nguyen Thi Huong o To 2;
  // nguoi la tra rong (unknown).
  function makeCanonicalLookupStub() {
    const lookup: ImportAssigneeLookup = {
      async load() {
        return {
          resolve: () => ({ staff: '', team: '', reason: 'no_period' }),
          isKnown: () => false,
          canonicalStaff: (name: string) =>
            name.toLowerCase() === 'huong nt'
              ? { name: 'Nguyễn Thị Hương', team: 'Tổ 2' }
              : { name: '', team: '' },
        };
      },
    };
    return lookup;
  }

  function makeTransferCanonicalStub() {
    const lookup: ImportAssigneeLookup = {
      async load() {
        return {
          resolve: () => ({ staff: '', team: '', reason: 'no_period' }),
          isKnown: () => false,
          canonicalStaff: (name: string, declaredAt: string) => {
            if (name !== 'Nguyễn Thị Hương') return { name: '', team: '' };
            if (declaredAt < '2026-11-15') return { name: 'Nguyễn Thị Hương', team: 'Tổ A' };
            return { name: 'Nguyễn Thị Hương', team: 'Tổ B' };
          },
        };
      },
    };
    return lookup;
  }

  it('N03: không team trong file — đóng dấu Tổ A/B theo ngày chuyển 15/11', async () => {
    const deps = { ...makeDeps(), assignees: makeTransferCanonicalStub() };
    const cases = [
      { date: '2026-11-14', team: 'Tổ A' },
      { date: '2026-11-15', team: 'Tổ B' },
      { date: '2026-11-16', team: 'Tổ B' },
    ] as const;
    for (const [index, item] of cases.entries()) {
      const plan = await buildDeclarationImportPlan(deps, {
        rawRows: [
          goodRow(`1051234567${index}`, {
            date: item.date,
            nhan_vien: 'Nguyễn Thị Hương',
            team: '',
          }),
        ],
      });
      expect(plan.previewRows[0]).toMatchObject({
        nhan_vien: 'Nguyễn Thị Hương',
        team: item.team,
        team_name_snapshot: item.team,
      });
    }
  });

  it('N03: tắt gán từ MST vẫn tra tổ của nhân viên đã có trong Excel theo ngày', async () => {
    const plan = await buildDeclarationImportPlan(
      { ...makeDeps(), assignees: makeTransferCanonicalStub() },
      {
        rawRows: [
          goodRow('10512345670', { date: '2026-11-14', nhan_vien: 'Nguyễn Thị Hương' }),
          goodRow('10512345671', { date: '2026-11-15', nhan_vien: '' }),
        ],
        autoAssignStaff: false,
      },
    );
    expect(plan.previewRows[0]).toMatchObject({ nhan_vien: 'Nguyễn Thị Hương', team: 'Tổ A' });
    expect(plan.previewRows[1]).toMatchObject({ nhan_vien: '', team: '' });
    expect(plan.assignment.newTaxCodes).toEqual([]);
  });

  it("staff 'huong nt' khong team, ngay 2026-12-05: ten chuan 'Nguyễn Thị Hương', team 'Tổ 2'", async () => {
    const raw = {
      so_tk: '10512345678',
      nhanh: '1',
      date: '2026-12-05',
      mst: '0100000001',
      nhan_vien: 'huong nt',
    };
    const plan = await buildDeclarationImportPlan(
      { ...makeDeps(), assignees: makeCanonicalLookupStub() },
      { rawRows: [raw] },
    );
    expect(plan.previewRows[0]).toMatchObject({
      nhan_vien: 'Nguyễn Thị Hương',
      staff_name_snapshot: 'Nguyễn Thị Hương',
      team: 'Tổ 2',
      team_name_snapshot: 'Tổ 2',
    });
  });

  it("staff 'Người lạ' team 'Tổ X': giu nguyen, khong ghi de", async () => {
    const raw = {
      so_tk: '10512345679',
      nhanh: '1',
      date: '2026-12-05',
      mst: '0100000001',
      nhan_vien: 'Người lạ',
      team: 'Tổ X',
    };
    const plan = await buildDeclarationImportPlan(
      { ...makeDeps(), assignees: makeCanonicalLookupStub() },
      { rawRows: [raw] },
    );
    expect(plan.previewRows[0]).toMatchObject({
      nhan_vien: 'Người lạ',
      team: 'Tổ X',
    });
  });
});

describe('buildDeclarationImportPlan — file import ignores ECUS preferMonthFirst (cng-uiz)', () => {
  it('parses 05/07/2026 as 5 July when ECUS prefers month-first but payload is file import', async () => {
    const deps: DeclarationImportPlanDeps = {
      store: {
        readEcusSyncConfig: async () => ({ preferMonthFirst: true }),
      } as unknown as DeclarationImportPlanDeps['store'],
      repository: makeDeps().repository,
    };
    const plan = await buildDeclarationImportPlan(deps, {
      rawRows: [goodRow('105123456780', { date: '05/07/2026' })],
      strictDeclarationNumber: true,
    });
    expect(plan.previewRows[0].date).toBe('2026-07-05');
  });
});

describe('buildDeclarationImportPlan invalid_date messages (cng-q2t)', () => {
  it('includes raw_date in invalid_date when provided', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), {
      rawRows: [goodRow('105123456780', { date: '', raw_date: '31/02/2026' })],
      strictDeclarationNumber: true,
    });
    expect(plan.issues[0]).toMatchObject({
      code: 'invalid_date',
      message: 'Ngày tờ khai sai định dạng (dd/mm/yyyy): "31/02/2026".',
    });
  });

  it('keeps generic message when date cell is empty', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), {
      rawRows: [{ so_tk: '105123456780', nhanh: '1', date: '' }],
      strictDeclarationNumber: true,
    });
    expect(plan.issues[0].message).toBe('Ngày tờ khai trống hoặc sai định dạng (dd/mm/yyyy).');
  });
});

describe('buildDeclarationImportPlan duplicate_in_file (cng-310)', () => {
  it('warns when later row repeats the same declaration key in one file', async () => {
    const base = goodRow('105123456780', { source_row_number: 1 });
    const middle = goodRow('105999999990', { source_row_number: 2 });
    const dup = goodRow('105123456780', { source_row_number: 3 });
    const plan = await buildDeclarationImportPlan(makeDeps(), {
      rawRows: [base, middle, dup],
      strictDeclarationNumber: true,
    });
    const dupIssues = plan.issues.filter((issue) => issue.code === 'duplicate_in_file');
    expect(dupIssues).toHaveLength(1);
    expect(dupIssues[0].message).toBe(
      'Dòng 3 trùng tờ khai 105123456780 với dòng 1 trong cùng file; dùng dòng 3.',
    );
    expect(plan.imported + plan.updated).toBeGreaterThan(0);
  });
});

describe('buildDeclarationImportPlan declaration_prefix (cng-618)', () => {
  const planFor = (soTk: string) =>
    buildDeclarationImportPlan(makeDeps(), {
      rawRows: [goodRow(soTk)],
      strictDeclarationNumber: true,
    });

  it('does not warn for 10 and 30 prefixes', async () => {
    for (const soTk of ['10123456789', '30123456789']) {
      const plan = await planFor(soTk);
      expect(plan.issues.some((issue) => issue.code === 'declaration_prefix')).toBe(false);
    }
  });

  it('warns for other valid 11-digit prefixes', async () => {
    const plan = await planFor('20123456789');
    expect(plan.issues).toEqual([
      expect.objectContaining({
        code: 'declaration_prefix',
        severity: 'warning',
        message: 'Số tờ khai 20123456789 không bắt đầu bằng 10 (nhập) hoặc 30 (xuất) — kiểm tra lại.',
      }),
    ]);
    expect(plan.imported).toBe(1);
  });
});

describe('duplicate_in_file — chỉ nguồn file, đếm warnings theo dòng (nghiệm thu cng-310)', () => {
  it('dòng vừa trùng vừa sai tiền tố chỉ tính 1 dòng cảnh báo', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), {
      rawRows: [
        goodRow('20123456789', { source_row_number: 1 }),
        goodRow('20123456789', { source_row_number: 2 }),
      ],
      strictDeclarationNumber: true,
    });
    expect(plan.issues.map((issue) => `${issue.rowNumber}:${issue.code}`)).toEqual([
      '1:declaration_prefix',
      '2:duplicate_in_file',
      '2:declaration_prefix',
    ]);
    expect(plan.warnings).toBe(2);
  });

  it('đồng bộ ECUS không cảnh báo trùng trong file', async () => {
    const plan = await buildDeclarationImportPlan(makeDeps(), {
      rawRows: [goodRow('105123456780'), goodRow('105123456780')],
    });
    expect(plan.issues.some((issue) => issue.code === 'duplicate_in_file')).toBe(false);
  });
});
