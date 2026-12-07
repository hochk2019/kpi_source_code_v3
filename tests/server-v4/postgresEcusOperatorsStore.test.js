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

describe('postgresEcusOperatorsStore: chot nguoi lam (design 5.1, task C2)', () => {
  const change = (overrides = {}) => ({
    id: 'd1',
    choice: 'actual',
    decision: 'actual',
    writeStaff: true,
    beforeStaff: 'Lê Thị Thanh',
    afterStaff: 'Nguyễn Văn Học',
    beforeTeam: 'Tổ 1',
    afterTeam: 'Tổ 2',
    ...overrides,
  });

  it('applySettlement 2 thay doi actual: mot transaction, UPDATE co reviewed = FALSE, 2 dong quyet dinh, 2 su kien operator_decision', async () => {
    const pool = fakePool([{ match: 'INSERT INTO declaration_events', result: { rows: [], rowCount: 2 } }]);
    const store = createPostgresEcusOperatorsStore({ pool });
    const changed = await store.applySettlement({
      changes: [change(), change({ id: 'd2' })],
      actor: 'manager',
      now: '2026-12-07T03:00:00.000Z',
    });
    expect(changed).toBe(2);
    const texts = pool.calls.map((call) => call.text);
    expect(texts[0]).toBe('BEGIN');
    expect(texts.at(-1)).toBe('COMMIT');
    const update = pool.calls.find((call) => call.text.startsWith('UPDATE declarations'));
    expect(update.text).toContain('reviewed = FALSE');
    expect(update.params).toEqual([['d1', 'd2'], ['Nguyễn Văn Học', 'Nguyễn Văn Học'], ['Tổ 2', 'Tổ 2']]);
    const upsert = pool.calls.find((call) => call.text.startsWith('INSERT INTO declaration_operator_decisions'));
    expect(upsert.params[0]).toEqual(['d1', 'd2']);
    expect(upsert.params[1]).toEqual(['actual', 'actual']);
    const events = pool.calls.find((call) => call.text.startsWith('INSERT INTO declaration_events'));
    expect(events.params[0]).toEqual(['d1', 'd2']);
    expect(events.params[2]).toBe('operator_decision');
    expect(JSON.parse(events.params[1][0])).toEqual({
      choice: 'actual',
      decision: 'actual',
      beforeStaff: 'Lê Thị Thanh',
      afterStaff: 'Nguyễn Văn Học',
      beforeTeam: 'Tổ 1',
      afterTeam: 'Tổ 2',
    });
    expect(pool.calls.some((call) => call.text.startsWith('DELETE FROM declaration_operator_decisions'))).toBe(false);
  });

  it('applySettlement clear: tra lai nguoi, XOA dong quyet dinh, van ghi su kien; keep khong UPDATE to khai', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    await store.applySettlement({
      changes: [
        change({ choice: 'clear', decision: null, afterStaff: 'Lê Thị Thanh', beforeStaff: 'Nguyễn Văn Học' }),
        change({ id: 'd2', choice: 'keep', decision: 'keep', writeStaff: false, afterStaff: 'Lê Thị Thanh', afterTeam: 'Tổ 1' }),
      ],
      actor: 'manager',
      now: 'x',
    });
    const update = pool.calls.find((call) => call.text.startsWith('UPDATE declarations'));
    expect(update.params[0]).toEqual(['d1']);
    const del = pool.calls.find((call) => call.text.startsWith('DELETE FROM declaration_operator_decisions'));
    expect(del.params).toEqual([['d1']]);
    expect(del.text).toContain('d.reviewed = FALSE');
    const upsert = pool.calls.find((call) => call.text.startsWith('INSERT INTO declaration_operator_decisions'));
    expect(upsert.params[0]).toEqual(['d2']);
    const events = pool.calls.find((call) => call.text.startsWith('INSERT INTO declaration_events'));
    expect(events.params[0]).toEqual(['d1', 'd2']);
  });

  it('applySettlement eventType operator_auto (C4 dung lai); danh sach rong khong truy van', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    await store.applySettlement({ changes: [change({ decision: 'auto' })], actor: 'system', now: 'x', eventType: 'operator_auto' });
    expect(pool.calls.find((call) => call.text.startsWith('INSERT INTO declaration_events')).params[2]).toBe('operator_auto');
    const empty = fakePool();
    expect(await createPostgresEcusOperatorsStore({ pool: empty }).applySettlement({ changes: [], actor: 'm', now: 'x' })).toBe(0);
    expect(empty.calls).toHaveLength(0);
  });

  it('readSettleCandidates: mot cau theo key, map facts va quyet dinh (khong facts -> null)', async () => {
    const pool = fakePool([
      {
        match: 'declaration_operator_decisions c',
        result: {
          rows: [
            {
              id: 'd1', key: '10887527550_HCM', tax_code: '0999000031', declared_at: '2026-12-01', staff: 'Lê Thị Thanh', team: 'Tổ 1',
              reviewed: false, facts_no: '10887527550', is_import_xml: false, official_pc: 'MRHOC', official_at: '2026-12-01 17:13:12',
              official_local: true, provisional_pc: '', provisional_at: '', draft_pc: '', draft_fields: 0, draft_last_at: '',
              decision: 'keep', staff_before: 'Lê Thị Thanh', team_before: 'Tổ 1', staff_after: 'Lê Thị Thanh', team_after: 'Tổ 1',
            },
            { id: 'd2', key: '10887527551_HCM', tax_code: '', declared_at: '', staff: '', team: '', reviewed: true, facts_no: null, decision: null },
          ],
        },
      },
    ]);
    const store = createPostgresEcusOperatorsStore({ pool });
    const rows = await store.readSettleCandidates(['10887527550_HCM', '10887527551_HCM']);
    expect(pool.calls).toHaveLength(1);
    expect(pool.calls[0].params).toEqual([['10887527550_HCM', '10887527551_HCM']]);
    expect(pool.calls[0].text).toContain('d.deleted_at IS NULL');
    expect(rows[0].facts).toMatchObject({ officialPc: 'MRHOC', officialLocal: true });
    expect(rows[0].decision).toEqual({ decision: 'keep', staffBefore: 'Lê Thị Thanh', teamBefore: 'Tổ 1', staffAfter: 'Lê Thị Thanh', teamAfter: 'Tổ 1' });
    expect(rows[1]).toMatchObject({ reviewed: true, facts: null, decision: null });
  });
});

describe('postgresEcusOperatorsStore: che do chia (design 5.1, task C4)', () => {
  it('readSplitCandidates: chi to cua MST co dong mst_operator_modes; MST rong va khoang ngay di bang tham so', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    await store.readSplitCandidates({});
    await store.readSplitCandidates({ mst: '0999000031', from: '2026-12-01', to: '2026-12-31' });
    expect(pool.calls[0].text).toContain('d.tax_code IN (SELECT m.tax_code FROM mst_operator_modes m)');
    expect(pool.calls[0].text).toContain('d.deleted_at IS NULL');
    expect(pool.calls[0].params).toEqual(['', null, null]);
    expect(pool.calls[1].params).toEqual(['0999000031', '2026-12-01', '2026-12-31']);
  });

  it('putMstMode upsert, deleteMstMode chi xoa dong che do (quyet dinh auto cu giu nguyen)', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    await store.putMstMode('0999000031', 'manager', '2026-12-07T03:00:00.000Z');
    await store.deleteMstMode('0999000031');
    expect(pool.calls[0].text).toContain('INSERT INTO mst_operator_modes');
    expect(pool.calls[0].text).toContain('ON CONFLICT (tax_code) DO UPDATE');
    expect(pool.calls[0].params).toEqual(['0999000031', 'manager', '2026-12-07T03:00:00.000Z']);
    expect(pool.calls[1].text).toBe('DELETE FROM mst_operator_modes WHERE tax_code = $1');
    expect(pool.calls.some((call) => call.text.includes('declaration_operator_decisions'))).toBe(false);
  });

  it('applySettlement chia lai: dong quyet dinh giu originStaff/originTeam', async () => {
    const pool = fakePool();
    const store = createPostgresEcusOperatorsStore({ pool });
    await store.applySettlement({
      changes: [{ id: 'd1', choice: 'split', decision: 'auto', writeStaff: true, beforeStaff: 'B', afterStaff: 'C', beforeTeam: 'T2', afterTeam: 'T3', originStaff: 'A', originTeam: 'T1' }],
      actor: 'auto-sync',
      now: 'x',
      eventType: 'operator_auto',
    });
    const upsert = pool.calls.find((call) => call.text.startsWith('INSERT INTO declaration_operator_decisions'));
    expect(upsert.params.slice(1, 6)).toEqual([['auto'], ['A'], ['T1'], ['C'], ['T3']]);
  });

  it('readMstModes va readMstByStaff', async () => {
    const pool = fakePool([
      { match: 'FROM mst_operator_modes ORDER BY', result: { rows: [{ tax_code: '0999000031' }] } },
      { match: 'v.actual_staff AS staff', result: { rows: [{ staff: 'Đặng Thu Hà', declarations: 9 }] } },
    ]);
    const store = createPostgresEcusOperatorsStore({ pool });
    expect(await store.readMstModes()).toEqual(['0999000031']);
    expect(await store.readMstByStaff('0999000031', '2026-09-08')).toEqual([{ staffName: 'Đặng Thu Hà', declarations: 9 }]);
  });
});
