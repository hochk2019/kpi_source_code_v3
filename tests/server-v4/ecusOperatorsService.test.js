import { describe, expect, it } from 'vitest';

import {
  createEcusOperatorsService,
  mapOperatorRows,
  splitRangeSteps,
  createEcusMachinesService,
  readMachinesRoster,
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

describe('recordRange + chia theo nguoi truyen (C4, design 5.3)', () => {
  const ROW = { so_tk: '999000000021', official_pc: 'HABE', official_at: '2026-12-01 09:00:00', official_local: 1, is_import_xml: 0 };

  function splitStore({ failSplit = false } = {}) {
    return {
      upsertFacts: async (rows) => rows.length,
      ensureMachines: async () => [],
      readMachines: async () => ({
        machines: [{ pcName: 'HABE', kind: 'staff', note: '' }],
        owners: [{ id: '1', pcName: 'HABE', staffName: 'Đặng Thu Hà', effectiveFrom: '', effectiveTo: '' }],
      }),
      readSplitCandidates: async (input) => {
        if (failSplit) {
          throw new Error('db down');
        }
        splitCalls.push(input);
        return [
          { id: 's1', key: '999000000021_HCM', taxCode: '0999000031', declaredAt: '2026-12-01', staff: 'Lê Thị Thanh', team: 'Tổ 1', reviewed: false,
            facts: { isImportXml: false, officialPc: 'HABE', officialAt: '2026-12-01 09:00:00', officialLocal: true, provisionalPc: '', provisionalAt: '', draftPc: '', draftFields: 0, draftLastAt: '' },
            decision: null },
        ];
      },
      applySettlement: async (input) => {
        applyCalls.push(input);
        return input.changes.length;
      },
    };
  }
  let splitCalls = [];
  let applyCalls = [];
  const runner = { fetchOperators: async () => [ROW] };
  const roster = async () => ({ members: [], names: [], memberTeams: [], teamOn: () => 'Tổ 3' });

  it('chỉ ghi nhận máy và chia tờ đã được nhận trong lô hỗn hợp',async()=>{
    applyCalls=[];
    const service=createEcusOperatorsService({store:splitStore(),runner,split:{readRoster:roster}});
    const result=await service.recordRange({from:'2026-12-01',to:'2026-12-02'},'auto-sync',['10890577634_']);
    expect(result.stored).toBe(0);
    expect(result.split.changed).toBe(0);
  });

  it('sau khi ghi facts: chia to cua MST chia trong khoang, su kien operator_auto, tra split.changed', async () => {
    splitCalls = [];
    applyCalls = [];
    const service = createEcusOperatorsService({ store: splitStore(), runner, split: { readRoster: roster } });
    const result = await service.recordRange({ from: '2026-12-01', to: '2026-12-02' }, 'auto-sync');
    expect(result).toEqual({ fetched: 1, stored: 1, machinesAdded: 0, failed: '', split: { changed: 1 } });
    expect(splitCalls).toEqual([{ from: '2026-12-01', to: '2026-12-02' }]);
    expect(applyCalls[0].eventType).toBe('operator_auto');
    expect(applyCalls[0].changes[0]).toMatchObject({ afterStaff: 'Đặng Thu Hà', afterTeam: 'Tổ 3', decision: 'auto' });
  });

  it('loi khi chia: dong bo van ok (facts da ghi), failed mang cau loi', async () => {
    const service = createEcusOperatorsService({ store: splitStore({ failSplit: true }), runner, split: { readRoster: roster } });
    const result = await service.recordRange({ from: '2026-12-01', to: '2026-12-01' }, 'auto-sync');
    expect(result.stored).toBe(1);
    expect(result.failed).toBe('Chưa tự chia được tờ khai theo người truyền: db down');
    expect(result.split).toBeUndefined();
  });

  it('khong noi che do chia: khong doc ung vien, khong co split', async () => {
    splitCalls = [];
    const service = createEcusOperatorsService({ store: splitStore(), runner });
    const result = await service.recordRange({ from: '2026-12-01', to: '2026-12-01' }, 'auto-sync');
    expect(result.split).toBeUndefined();
    expect(splitCalls).toEqual([]);
  });

  it('lay facts loi: dung lai, khong chia', async () => {
    splitCalls = [];
    const failing = { fetchOperators: async () => { throw new Error('timeout'); } };
    const service = createEcusOperatorsService({ store: splitStore(), runner: failing, split: { readRoster: roster } });
    const result = await service.recordRange({ from: '2026-12-01', to: '2026-12-01' }, 'auto-sync');
    expect(result.failed).toContain('Chưa lấy được thông tin máy từ ECUS: timeout');
    expect(splitCalls).toEqual([]);
  });
});


// Fixture M của design 4.4: Sơn ở Tổ 1 tới hết 2026-11-30, sang Ban quản lý (management) từ 2026-12-01.
const ROSTER_M = {
  version: 1,
  teams: [
    { id: 'team-ban-quan-ly', name: 'Ban quản lý', kind: 'management', members: [{ id: 'son', name: 'Phạm Văn Sơn' }] },
    { id: 't1', name: 'Tổ 1', members: [{ id: 'ha', name: 'Đặng Thu Hà' }] },
  ],
  formerTeams: [],
  departed: [],
  memberships: [
    { memberId: 'son', teamId: 't1', from: null, to: '2026-11-30' },
    { memberId: 'son', teamId: 'team-ban-quan-ly', from: '2026-12-01', to: null },
    { memberId: 'ha', teamId: 't1', from: null, to: null },
  ],
};

describe('readMachinesRoster — countOnlyOn từ timeline (design 4.4)', () => {
  it('countOnlyOn đúng theo ngày: Sơn countOnly trong tháng 12, không countOnly trong tháng 11; Hà không bao giờ', async () => {
    const roster = await readMachinesRoster({ readTeamRoster: async () => ROSTER_M });
    expect(roster.countOnlyOn('Phạm Văn Sơn', '2026-12-02')).toBe(true);
    expect(roster.countOnlyOn('Phạm Văn Sơn', '2026-11-15')).toBe(false);
    expect(roster.countOnlyOn('Đặng Thu Hà', '2026-12-02')).toBe(false);
  });

  it('không có teamsReader: countOnlyOn mặc định false', async () => {
    const roster = await readMachinesRoster(undefined);
    expect(roster.countOnlyOn('Phạm Văn Sơn', '2026-12-02')).toBe(false);
  });
});

describe('mstSummary — gợi ý chia bỏ qua người count-only hôm nay (design 4.4)', () => {
  function summaryStore(byStaff) {
    return {
      readMstSummary: async () => ({ total: 30, byMachine: [] }),
      readMachines: async () => ({ machines: [], owners: [] }),
      readMstByStaff: async () => byStaff,
      readMstModes: async () => [],
    };
  }

  it('[Hà, Sơn(manager)] hôm nay trong tháng 12: bỏ Sơn còn 1 người — không gợi ý chia', async () => {
    const service = createEcusMachinesService({
      store: summaryStore([
        { staffName: 'Đặng Thu Hà', declarations: 18 },
        { staffName: 'Phạm Văn Sơn', declarations: 12 },
      ]),
      runner: { fetchOperators: async () => [] },
      readRoster: async () => readMachinesRoster({ readTeamRoster: async () => ROSTER_M }),
      now: () => new Date('2026-12-05T10:00:00'),
    });
    const summary = await service.mstSummary('0999000031');
    expect(summary.suggestSplit).toEqual({ suggest: false, people: [] });
  });

  it('[Hà, Sơn] hôm nay trong tháng 11 (Sơn chưa count-only): vẫn gợi ý chia như thường', async () => {
    const service = createEcusMachinesService({
      store: summaryStore([
        { staffName: 'Đặng Thu Hà', declarations: 18 },
        { staffName: 'Phạm Văn Sơn', declarations: 12 },
      ]),
      runner: { fetchOperators: async () => [] },
      readRoster: async () => readMachinesRoster({ readTeamRoster: async () => ROSTER_M }),
      now: () => new Date('2026-11-15T10:00:00'),
    });
    const summary = await service.mstSummary('0999000031');
    expect(summary.suggestSplit.suggest).toBe(true);
    expect(summary.suggestSplit.people).toEqual(['Đặng Thu Hà', 'Phạm Văn Sơn']);
  });
});

describe('splitPreview — trả skippedManager (design 4.4)', () => {
  it('preview có skippedManager từ plan', async () => {
    const store = {
      readMachines: async () => ({
        machines: [{ pcName: 'MAYSON', kind: 'staff', note: '' }],
        owners: [{ id: '1', pcName: 'MAYSON', staffName: 'Phạm Văn Sơn', effectiveFrom: '', effectiveTo: '' }],
      }),
      readSplitCandidates: async () => [
        { id: 's1', key: '999000000021_HCM', taxCode: '0999000031', declaredAt: '2026-12-02', staff: 'Đặng Thu Hà', team: 'Tổ 1', reviewed: false,
          facts: { isImportXml: false, officialPc: 'MAYSON', officialAt: '2026-12-02 09:00:00', officialLocal: true, provisionalPc: '', provisionalAt: '', draftPc: '', draftFields: 0, draftLastAt: '' },
          decision: null },
      ],
    };
    const service = createEcusMachinesService({
      store,
      runner: { fetchOperators: async () => [] },
      readRoster: async () => readMachinesRoster({ readTeamRoster: async () => ROSTER_M }),
      now: () => new Date('2026-12-05T10:00:00'),
    });
    const preview = await service.splitPreview({ mst: '0999000031' });
    expect(preview.skippedManager).toBe(1);
    expect(preview.willChange).toBe(0);
  });
});
