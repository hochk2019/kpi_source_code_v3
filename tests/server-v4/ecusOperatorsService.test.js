import { describe, expect, it } from 'vitest';

import {
  createEcusOperatorsService,
  mapOperatorRows,
  splitRangeSteps,
} from '../../server-v4/src/modules/ecus-operators/ecusOperatorsService.ts';

describe('mapOperatorRows (design 4)', () => {
  it('maps the raw row of declaration 108875275500 exactly', () => {
    const rows = mapOperatorRows([
      {
        so_tk: '108875275500',
        official_pc: 'MRHOC',
        official_at: '2026-12-01 17:13:12',
        official_local: 1,
        provisional_pc: 'MRHOC',
        provisional_at: '2026-12-01 15:24:01',
        draft_pc: 'MRHOC',
        draft_fields: 31,
        draft_last_at: '2026-12-01 15:23:57',
        is_import_xml: 0,
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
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
    });
  });

  it('maps the raw row of 108863684750 (xml import, non-local official, no draft)', () => {
    const rows = mapOperatorRows([
      {
        so_tk: '108863684750',
        is_import_xml: 1,
        official_pc: 'PG3-PC',
        official_at: '2026-11-27 00:00:00',
        official_local: 0,
        provisional_pc: '',
        provisional_at: '',
        draft_pc: '',
        draft_fields: 0,
        draft_last_at: '',
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].isImportXml).toBe(true);
    expect(rows[0].officialLocal).toBe(false);
    expect(rows[0].draftPc).toBe('');
    expect(rows[0].draftFields).toBe(0);
  });

  it('normalises machine names like normalizePcName', () => {
    const rows = mapOperatorRows([
      { so_tk: '100000000010', official_pc: ' MrHoc ', official_at: '2026-12-01 10:00:00' },
    ]);
    expect(rows[0].officialPc).toBe('MRHOC');
  });

  it('keeps the row with official_pc when a number appears twice', () => {
    const rows = mapOperatorRows([
      { so_tk: '100000000010', official_pc: '', official_at: '2026-12-01 09:00:00', draft_pc: 'DRAFTPC' },
      { so_tk: '100000000010', official_pc: 'MRHOC', official_at: '2026-12-01 08:00:00' },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].officialPc).toBe('MRHOC');
  });

  it('keeps the greater official_at when both rows have official_pc', () => {
    const rows = mapOperatorRows([
      { so_tk: '100000000010', official_pc: 'PCC', official_at: '2026-12-01 09:00:00' },
      { so_tk: '100000000010', official_pc: 'MRHOC', official_at: '2026-12-01 10:00:00' },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].officialPc).toBe('MRHOC');
  });

  it('skips rows without a declaration number', () => {
    expect(mapOperatorRows([{ so_tk: '' }, { so_tk: null }, {}])).toEqual([]);
  });
});

describe('splitRangeSteps (design 5.3)', () => {
  it('splits 20 days into 3 consecutive steps of at most 7 days, oldest first', () => {
    expect(splitRangeSteps('2026-01-01', '2026-01-20')).toEqual([
      { from: '2026-01-01', to: '2026-01-07' },
      { from: '2026-01-08', to: '2026-01-14' },
      { from: '2026-01-15', to: '2026-01-20' },
    ]);
  });

  it('keeps a single day as one step', () => {
    expect(splitRangeSteps('2026-01-05', '2026-01-05')).toEqual([{ from: '2026-01-05', to: '2026-01-05' }]);
  });
});

function buildService({ runnerSteps, storeBehavior } = {}) {
  const fetchCalls = [];
  const upsertCalls = [];
  const ensureCalls = [];
  const runner = {
    async fetchOperators(range) {
      fetchCalls.push(range);
      const key = `${range.from}_${range.to}`;
      const step = runnerSteps?.[key];
      if (step?.error) {
        throw new Error(step.error);
      }
      return step?.rows ?? [];
    },
  };
  const store = {
    async upsertFacts(rows, now) {
      upsertCalls.push({ rows, now });
      return storeBehavior?.upsertCount ?? rows.length;
    },
    async ensureMachines(names, actor, now) {
      ensureCalls.push({ names, actor, now });
      return storeBehavior?.ensureReturns ?? names;
    },
  };
  const service = createEcusOperatorsService({ store, runner, now: () => '2026-12-07T01:00:00.000Z' });
  return { service, fetchCalls, upsertCalls, ensureCalls };
}

const rawRow = (soTk, pc) => ({
  so_tk: soTk,
  official_pc: pc,
  official_at: '2026-12-01 17:13:12',
  official_local: 1,
  is_import_xml: 0,
});

describe('EcusOperatorsService.recordRange (design 5.3)', () => {
  it('fetches 20 days in 3 consecutive steps, oldest first, and adds up counts', async () => {
    const { service, fetchCalls } = buildService({
      runnerSteps: {
        '2026-01-01_2026-01-07': { rows: [rawRow('100000000010', 'PCA')] },
        '2026-01-08_2026-01-14': { rows: [rawRow('100000000020', 'PCB'), rawRow('100000000030', 'PCB')] },
        '2026-01-15_2026-01-20': { rows: [] },
      },
    });
    const result = await service.recordRange({ from: '2026-01-01', to: '2026-01-20' }, 'operator-sync');
    expect(fetchCalls).toEqual([
      { from: '2026-01-01', to: '2026-01-07' },
      { from: '2026-01-08', to: '2026-01-14' },
      { from: '2026-01-15', to: '2026-01-20' },
    ]);
    expect(result).toEqual({ fetched: 3, stored: 3, machinesAdded: 2, failed: '' });
  });

  it('stops when a step throws, keeps what it has and reports the failure', async () => {
    const { service, fetchCalls, upsertCalls } = buildService({
      runnerSteps: {
        '2026-01-01_2026-01-07': { rows: [rawRow('100000000010', 'PCA')] },
        '2026-01-08_2026-01-14': { error: 'timeout' },
        '2026-01-15_2026-01-20': { rows: [rawRow('100000000020', 'PCB')] },
      },
    });
    const result = await service.recordRange({ from: '2026-01-01', to: '2026-01-20' }, 'operator-sync');
    expect(result.failed).toMatch(/^Chưa lấy được thông tin máy từ ECUS:/u);
    expect(result.failed).toContain('timeout');
    expect(result.stored).toBe(1);
    expect(upsertCalls).toHaveLength(1);
    expect(fetchCalls).toHaveLength(2);
  });

  it('counts only newly added machines', async () => {
    const { service, ensureCalls } = buildService({
      runnerSteps: {
        '2026-01-01_2026-01-07': {
          rows: [rawRow('100000000010', 'PCA'), rawRow('100000000020', 'PCB'), rawRow('100000000030', 'PCC')],
        },
      },
      storeBehavior: { ensureReturns: ['PCC'] },
    });
    const result = await service.recordRange({ from: '2026-01-01', to: '2026-01-07' }, 'operator-sync');
    expect(ensureCalls).toHaveLength(1);
    expect(ensureCalls[0].names.sort()).toEqual(['PCA', 'PCB', 'PCC']);
    expect(result.machinesAdded).toBe(1);
  });
});
