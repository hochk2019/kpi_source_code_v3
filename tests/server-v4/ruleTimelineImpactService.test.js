import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { KpiRulesRepository } from '../../server-v4/src/modules/kpi-rules/KpiRulesRepository.ts';
import { simulateRuleTimelineImpact } from '../../server-v4/src/modules/kpi-rules/ruleTimelineImpactService.ts';

function constantRule(id, name, base, version = 1) {
  return {
    id,
    name,
    version,
    applyFrom: '',
    updatedAt: '2026-11-01T00:00:00.000Z',
    groups: { g: { codes: ['A11'], base, tiers: [] } },
    license: {},
    bonuses: {},
  };
}

function mockRepos({ rows, collection }) {
  const declarationsRepository = {
    listDeclarations: async () => rows,
  };
  const rulesRepository = {
    getRuleCollection: async () => collection,
  };
  return { declarationsRepository, rulesRepository };
}

const ROW_BEFORE = {
  date: '2026-11-28',
  loaiHinh: 'A11',
  num_items: 1,
  nhan_vien: 'Lan',
  team: 'T1',
};
const ROW_AFTER = {
  date: '2026-12-15',
  loaiHinh: 'A11',
  num_items: 1,
  nhan_vien: 'Lan',
  team: 'T1',
};

describe('simulateRuleTimelineImpact · setDefault (K04)', () => {
  it('người chỉ đếm tờ không được cộng điểm khi xem trước ngoại lệ',async()=>{
    const base = constantRule('a','A',1);
    const draftRule = {...base,license:{defaultPoints:2,exceptions:[{taxCode:'0104498189',scope:'all',action:'include',codes:['CZ02'],from:'2026-01-01',reason:'Golden xin'}]}};
    const repos=mockRepos({rows:[{...ROW_AFTER,mst:'0104498189',licenseSourceCodes:['CZ02'],licenseCodes:[],licenseReconciled:true}],
      collection:{activeId:'a',sets:[base],timeline:[]}});
    const result=await simulateRuleTimelineImpact(repos.declarationsRepository,repos.rulesRepository,
      {draftRule,effectiveFrom:'2026-01-01'},{teams:[{id:'m',kind:'management',name:'Quản lý',members:[{id:'l',name:'Lan'}]}]});
    expect(result.impact).toMatchObject({totalBefore:0,totalAfter:0,byTeam:[{team:'Quản lý',diff:0}]});
  });
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('đặt mặc định bộ B: tờ trước ngày hiệu lực giữ điểm A, tờ sau ngày hiệu lực dùng điểm B đã lưu', async () => {
    const setA = constantRule('set-a', 'Bộ A', 1);
    const setB = constantRule('set-b', 'Bộ B', 5);
    const { declarationsRepository, rulesRepository } = mockRepos({
      rows: [ROW_BEFORE, ROW_AFTER],
      collection: { version: 2, activeId: 'set-a', sets: [setA, setB], timeline: [] },
    });

    const draftWithWrongPoints = {
      ...setB,
      groups: { g: { codes: ['A11'], base: 100, tiers: [] } },
    };

    const result = await simulateRuleTimelineImpact(declarationsRepository, rulesRepository, {
      effectiveFrom: '2026-12-01',
      impactMode: 'setDefault',
      draftRule: draftWithWrongPoints,
      collectionActiveId: 'set-a',
    });

    // ROW_BEFORE: 1→1, ROW_AFTER: 1→5
    expect(result.impact.totalBefore).toBe(2);
    expect(result.impact.totalAfter).toBe(6);
    expect(result.impact.byStaff[0]).toMatchObject({ before: 2, after: 6, diff: 4 });
  });

  it('chế độ save vẫn dùng bản nháp, không lấy bản đã lưu cùng id', async () => {
    const setA = constantRule('set-a', 'Bộ A', 1);
    const setB = constantRule('set-b', 'Bộ B', 5);
    const { declarationsRepository, rulesRepository } = mockRepos({
      rows: [ROW_AFTER],
      collection: { version: 2, activeId: 'set-a', sets: [setA, setB], timeline: [] },
    });

    const draft = {
      ...setA,
      groups: { g: { codes: ['A11'], base: 100, tiers: [] } },
    };

    const result = await simulateRuleTimelineImpact(declarationsRepository, rulesRepository, {
      effectiveFrom: '2026-12-01',
      impactMode: 'save',
      draftRule: draft,
    });

    expect(result.impact.totalBefore).toBe(1);
    expect(result.impact.totalAfter).toBe(100);
  });

  it('đặt mặc định chính bộ đang áp dụng: điểm không đổi', async () => {
    const setA = constantRule('set-a', 'Bộ A', 1);
    const setB = constantRule('set-b', 'Bộ B', 5);
    const { declarationsRepository, rulesRepository } = mockRepos({
      rows: [ROW_AFTER],
      collection: { version: 2, activeId: 'set-a', sets: [setA, setB], timeline: [] },
    });

    const result = await simulateRuleTimelineImpact(declarationsRepository, rulesRepository, {
      effectiveFrom: '2026-12-01',
      impactMode: 'setDefault',
      draftRule: { ...setA, groups: { g: { codes: ['A11'], base: 99, tiers: [] } } },
    });

    expect(result.impact.totalBefore).toBe(1);
    expect(result.impact.totalAfter).toBe(1);
    expect(result.impact.byStaff[0].diff).toBe(0);
  });

  it('id bộ không tồn tại: báo lỗi rõ', async () => {
    const setA = constantRule('set-a', 'Bộ A', 1);
    const { declarationsRepository, rulesRepository } = mockRepos({
      rows: [ROW_AFTER],
      collection: { version: 2, activeId: 'set-a', sets: [setA], timeline: [] },
    });

    await expect(
      simulateRuleTimelineImpact(declarationsRepository, rulesRepository, {
        effectiveFrom: '2026-12-01',
        impactMode: 'setDefault',
        draftRule: { id: 'khong-co', name: 'Ảo' },
      }),
    ).rejects.toThrow(/Không tìm thấy bộ quy tắc/i);
  });

  it('KpiRulesRepository giữ version: setDefault lấy điểm bản đã lưu dù nháp gửi điểm khác', async () => {
    const setA = constantRule('set-a', 'Bộ A', 1);
    const setB = constantRule('set-b', 'Bộ B', 5, 4);
    const rulesRepository = new KpiRulesRepository({
      readRuleCollection: async () => ({
        version: 2,
        activeId: 'set-a',
        sets: [setA, setB],
        timeline: [],
      }),
    });
    const declarationsRepository = { listDeclarations: async () => [ROW_AFTER] };

    const result = await simulateRuleTimelineImpact(declarationsRepository, rulesRepository, {
      effectiveFrom: '2026-12-01',
      impactMode: 'setDefault',
      draftRule: {
        ...setB,
        version: 4,
        groups: { g: { codes: ['A11'], base: 100, tiers: [] } },
      },
      collectionActiveId: 'set-a',
    });

    expect(result.impact.totalBefore).toBe(1);
    expect(result.impact.totalAfter).toBe(5);
  });

  it('KpiRulesRepository giữ version: phiên bản nháp cũ hơn bản lưu', async () => {
    const setA = constantRule('set-a', 'Bộ A', 1);
    const setB = constantRule('set-b', 'Bộ B', 5, 7);
    const rulesRepository = new KpiRulesRepository({
      readRuleCollection: async () => ({
        version: 2,
        activeId: 'set-a',
        sets: [setA, setB],
        timeline: [],
      }),
    });

    await expect(
      simulateRuleTimelineImpact(
        { listDeclarations: async () => [ROW_AFTER] },
        rulesRepository,
        {
          effectiveFrom: '2026-12-01',
          impactMode: 'setDefault',
          draftRule: { ...setB, version: 6 },
          collectionActiveId: 'set-a',
        },
      ),
    ).rejects.toMatchObject({
      code: 'stale_rule_set',
      statusCode: 409,
    });
  });

  it('phiên bản nháp cũ hơn bản đã lưu: từ chối xem trước', async () => {
    const setA = constantRule('set-a', 'Bộ A', 1);
    const setB = constantRule('set-b', 'Bộ B', 5, 3);
    const { declarationsRepository, rulesRepository } = mockRepos({
      rows: [ROW_AFTER],
      collection: { version: 2, activeId: 'set-a', sets: [setA, setB], timeline: [] },
    });

    await expect(
      simulateRuleTimelineImpact(declarationsRepository, rulesRepository, {
        effectiveFrom: '2026-12-01',
        impactMode: 'setDefault',
        draftRule: { ...setB, version: 2 },
        collectionActiveId: 'set-a',
      }),
    ).rejects.toThrow(/cập nhật|xem lại/i);
  });

  it('activeId danh bạ khác máy chủ: từ chối xem trước', async () => {
    const setA = constantRule('set-a', 'Bộ A', 1);
    const setB = constantRule('set-b', 'Bộ B', 5);
    const { declarationsRepository, rulesRepository } = mockRepos({
      rows: [ROW_AFTER],
      collection: { version: 2, activeId: 'set-a', sets: [setA, setB], timeline: [] },
    });

    await expect(
      simulateRuleTimelineImpact(declarationsRepository, rulesRepository, {
        effectiveFrom: '2026-12-01',
        impactMode: 'setDefault',
        draftRule: setB,
        collectionActiveId: 'set-b',
      }),
    ).rejects.toThrow(/xem lại|thay đổi/i);
  });
});
