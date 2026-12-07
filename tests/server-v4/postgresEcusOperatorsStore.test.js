import { describe, expect, it } from 'vitest';

import { createPostgresEcusOperatorsStore } from '../../server-v4/src/modules/ecus-operators/postgresEcusOperatorsStore.ts';

function fakePool(handlers = []) {
  const calls = [];
  return {
    calls,
    async query(text, params) {
      calls.push({ text, params });
      for (const handler of handlers) {
        if (text.includes(handler.match)) {
          return handler.result;
        }
      }
      return { rows: [], rowCount: 0 };
    },
  };
}

const factsRow = (overrides = {}) => ({
  declarationNo: '10887527550',
  isImportXml: false,
  officialPc: 'MRHOC',
  officialAt: '2026-12-01 17:13:12',
  officialLocal: true,
  provisionalPc: 'MRHOC',
  provisionalAt: '2026-12-01 15:24:01',
  draftPc: 'MRHOC',
  draftFields: 31,
  draftLastAt: '2026-12-01 15:23:57',
  ...overrides,
});

describe('postgresEcusOperatorsStore.upsertFacts (design 5.1)', () => {
  it('upserts rows in one parameterised statement and returns the affected count', async () => {
    const pool = fakePool([{ match: 'INSERT INTO declaration_operators', result: { rows: [], rowCount: 2 } }]);
    const store = createPostgresEcusOperatorsStore({ pool });
    const stored = await store.upsertFacts([factsRow(), factsRow({ declarationNo: '10886368475' })], '2026-12-07T00:00:00.000Z');
    expect(stored).toBe(2);
    expect(pool.calls).toHaveLength(1);
    const { text, params } = pool.calls[0];
    expect(text).toContain('ON CONFLICT (declaration_no) DO UPDATE');
    expect(text).toContain('unnest');
    expect(params[0]).toEqual(['10887527550', '10886368475']);
    expect(params[2]).toEqual(['MRHOC', 'MRHOC']);
    expect(params[10]).toBe('2026-12-07T00:00:00.000Z');
    expect(params).toHaveLength(11);
  });

  it('does not query for an empty input', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    expect(await store.upsertFacts([], '2026-12-07T00:00:00.000Z')).toBe(0);
    expect(pool.calls).toHaveLength(0);
  });
});

describe('postgresEcusOperatorsStore.ensureMachines (design 5.1)', () => {
  it('inserts only missing machines and returns the added names', async () => {
    const pool = fakePool([
      { match: 'INSERT INTO ecus_machines', result: { rows: [{ pc_name: 'MRHOC' }], rowCount: 1 } },
    ]);
    const store = createPostgresEcusOperatorsStore({ pool });
    const added = await store.ensureMachines(['MRHOC', 'PG3-PC', 'MRHOC', ' '], 'operator-sync', '2026-12-07T00:00:00.000Z');
    expect(added).toEqual(['MRHOC']);
    expect(pool.calls).toHaveLength(1);
    expect(pool.calls[0].text).toContain('ON CONFLICT (pc_name) DO NOTHING');
    expect(pool.calls[0].params[0]).toEqual(['MRHOC', 'PG3-PC']);
    expect(pool.calls[0].params[1]).toBe('operator-sync');
  });

  it('does not query for an empty input', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    expect(await store.ensureMachines([], 'x', 'y')).toEqual([]);
    expect(pool.calls).toHaveLength(0);
  });
});

describe('postgresEcusOperatorsStore: may tinh (design 5.1, task C1)', () => {
  it('readMachines: hai cau SELECT, map may va nguoi phu trach (ngay rong = mo)', async () => {
    const pool = fakePool([
      { match: 'FROM ecus_machines ORDER BY', result: { rows: [{ pc_name: 'MRHOC', kind: 'staff', note: '' }] } },
      {
        match: 'FROM ecus_machine_owners',
        result: { rows: [{ id: '7', pc_name: 'MRHOC', staff_name: 'Nguyễn Văn Học', effective_from: '', effective_to: '2026-11-30' }] },
      },
    ]);
    const store = createPostgresEcusOperatorsStore({ pool });
    const result = await store.readMachines();
    expect(result).toEqual({
      machines: [{ pcName: 'MRHOC', kind: 'staff', note: '' }],
      owners: [{ id: '7', pcName: 'MRHOC', staffName: 'Nguyễn Văn Học', effectiveFrom: '', effectiveTo: '2026-11-30' }],
    });
    expect(pool.calls).toHaveLength(2);
  });

  it('readMachineStats: mot cau co tham so ngay, loai to da xoa, may truyen = chinh thuc roi khai tam', async () => {
    const pool = fakePool([
      {
        match: 'bool_and',
        result: { rows: [{ pc: 'MRHOC', declarations: 628, last_transmit_at: '2026-12-01 17:13:12', xml_only: false, tax_codes: 41 }] },
      },
    ]);
    const store = createPostgresEcusOperatorsStore({ pool });
    const stats = await store.readMachineStats('2026-09-08');
    expect(stats).toEqual([{ pc: 'MRHOC', declarations: 628, lastTransmitAt: '2026-12-01 17:13:12', xmlOnly: false, distinctTaxCodes: 41 }]);
    const call = pool.calls[0];
    expect(call.params).toEqual(['2026-09-08']);
    expect(call.text).toContain('d.deleted_at IS NULL');
    expect(call.text).toContain("CASE WHEN o.official_pc <> '' THEN o.official_pc ELSE o.provisional_pc END");
    expect(call.text).not.toContain('2026-09-08');
  });

  it('replaceMachine: mot transaction — upsert may, xoa nguoi cu, chen nguoi moi bang unnest', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    await store.replaceMachine({
      pcName: 'MRHOC',
      kind: 'staff',
      note: '',
      owners: [
        { staffName: 'Lê Thị Thanh', effectiveFrom: '', effectiveTo: '2026-11-30' },
        { staffName: 'Nguyễn Văn Học', effectiveFrom: '2026-12-01', effectiveTo: '' },
      ],
      actor: 'manager',
      now: '2026-12-07T03:00:00.000Z',
    });
    const texts = pool.calls.map((call) => call.text);
    expect(texts[0]).toBe('BEGIN');
    expect(texts[1]).toContain('INSERT INTO ecus_machines');
    expect(texts[2]).toContain('DELETE FROM ecus_machine_owners');
    expect(texts[3]).toContain('INSERT INTO ecus_machine_owners');
    expect(texts[4]).toBe('COMMIT');
    expect(pool.calls[3].params).toEqual(['MRHOC', ['Lê Thị Thanh', 'Nguyễn Văn Học'], ['', '2026-12-01'], ['2026-11-30', '']]);
  });

  it('replaceMachine kind shared: khong chen nguoi phu trach nao', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    await store.replaceMachine({ pcName: 'MRONE', kind: 'shared', note: '', owners: [], actor: 'manager', now: 'x' });
    expect(pool.calls.some((call) => call.text.includes('INSERT INTO ecus_machine_owners'))).toBe(false);
    expect(pool.calls.at(-1).text).toBe('COMMIT');
  });

  it('replaceMachine: COMMIT nem 23P01 (trigger hoan) thi ROLLBACK va loi lan ra nguyen ma', async () => {
    const calls = [];
    const pool = {
      async query(text) {
        calls.push(text);
        if (text === 'COMMIT') {
          throw Object.assign(new Error('machine_owner_overlap MRHOC'), { code: '23P01' });
        }
        return { rows: [], rowCount: 0 };
      },
    };
    const store = createPostgresEcusOperatorsStore({ pool });
    await expect(
      store.replaceMachine({ pcName: 'MRHOC', kind: 'staff', note: '', owners: [{ staffName: 'A', effectiveFrom: '', effectiveTo: '' }], actor: 'm', now: 'x' }),
    ).rejects.toMatchObject({ code: '23P01' });
    expect(calls.at(-1)).toBe('ROLLBACK');
  });

  it('markExternal: mot transaction, may thanh external va bo nguoi phu trach; danh sach rong khong truy van', async () => {
    const pool = fakePool([{ match: "'external'", result: { rows: [], rowCount: 2 } }]);
    const store = createPostgresEcusOperatorsStore({ pool });
    expect(await store.markExternal(['PG3-PC', 'MRHOC'], 'manager')).toBe(2);
    const texts = pool.calls.map((call) => call.text);
    expect(texts[0]).toBe('BEGIN');
    expect(texts[1]).toContain("kind = 'external'");
    expect(pool.calls[1].params).toEqual([['PG3-PC', 'MRHOC'], 'manager']);
    expect(texts[2]).toContain('DELETE FROM ecus_machine_owners WHERE pc_name = ANY($1::text[])');
    expect(texts.at(-1)).toBe('COMMIT');
    const empty = fakePool();
    expect(await createPostgresEcusOperatorsStore({ pool: empty }).markExternal([], 'm')).toBe(0);
    expect(empty.calls).toHaveLength(0);
  });

  it('readMstSummary: tong to cua MST va so to theo may, gia tri di bang tham so', async () => {
    const pool = fakePool([
      { match: 'count(*)::int AS total', result: { rows: [{ total: 15 }] } },
      { match: 'GROUP BY 1 ORDER BY 2 DESC', result: { rows: [{ pc: 'MRHOC', declarations: 12 }] } },
    ]);
    const store = createPostgresEcusOperatorsStore({ pool });
    expect(await store.readMstSummary('2300861878', '2026-09-08')).toEqual({ total: 15, byMachine: [{ pc: 'MRHOC', declarations: 12 }] });
    for (const call of pool.calls) {
      expect(call.params).toEqual(['2300861878', '2026-09-08']);
      expect(call.text).not.toContain('2300861878');
    }
  });
});
