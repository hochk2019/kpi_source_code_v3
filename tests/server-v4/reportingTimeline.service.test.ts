import { beforeEach, describe, expect, it, vi } from 'vitest';

// Spec kpi-date-effective-scoring task B2: reporting service truyen lich ap dung vao
// buildReportData theo bang 5.3; snapshot ngay thang co khoa freshness theo lich;
// repository chuan hoa rules trong tung moc thanh KpiRuleSet.

const { readModelsCalls, monthlyCalls } = vi.hoisted(() => ({
  readModelsCalls: [] as Array<{ rows: unknown; options: Record<string, unknown> }>,
  monthlyCalls: [] as Array<Record<string, unknown>>,
}));

vi.mock('@kpi/backend-shared/reporting', async () => {
  const actual = await vi.importActual<Record<string, any>>('@kpi/backend-shared/reporting');
  return {
    ...actual,
    buildReportingReadModels: (rows: unknown, options: Record<string, unknown>) => {
      readModelsCalls.push({ rows, options });
      return actual.buildReportingReadModels(rows, options);
    },
  };
});

vi.mock('../../server-v4/src/modules/reporting/reportingAggregateBuilder.js', async () => {
  const actual = await vi.importActual<Record<string, any>>(
    '../../server-v4/src/modules/reporting/reportingAggregateBuilder.js',
  );
  return {
    ...actual,
    buildMonthlyReportingAggregates: (options: Record<string, unknown>) => {
      monthlyCalls.push(options);
      return actual.buildMonthlyReportingAggregates(options);
    },
  };
});

import { ReportingService } from '../../server-v4/src/modules/reporting/reportingService.ts';
import { KpiRulesRepository } from '../../server-v4/src/modules/kpi-rules/KpiRulesRepository.ts';

function rulesWithLicense(id: string, points: number) {
  return {
    id,
    name: id,
    description: '',
    applyFrom: '',
    updatedAt: '2026-03-01T00:00:00.000Z',
    groups: {},
    license: { defaultPoints: 0, codePoints: [{ code: 'ZZT1', points }], exclude: { codes: [], agencies: [] } },
    bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
  };
}

const RULES_V10 = rulesWithLicense('rule-v10', 0.4);
const RULES_V11 = rulesWithLicense('rule-v11', 0.5);
const RULES_OTHER = rulesWithLicense('rule-other', 0.9);

function timelineEntry(id: string, effectiveFrom: string | null, rules: unknown) {
  return {
    id,
    effectiveFrom,
    ruleSetId: (rules as { id: string }).id,
    ruleVersion: 1,
    ruleName: (rules as { id: string }).id,
    action: 'save',
    actor: 'tester',
    savedAt: '2026-12-20T00:00:00.000Z',
    rules,
  };
}

const BASELINE_V10 = timelineEntry('a', null, RULES_V10);
const FROM_1210_V11 = timelineEntry('b', '2026-12-10', RULES_V11);
const TIMELINE = [BASELINE_V10, FROM_1210_V11];

function declarationRow(soTk: string, date: string) {
  return {
    so_tk: soTk,
    date,
    loai_hinh: 'XX99',
    num_items: 1,
    licenses: 1,
    licenseSourceCodes: ['ZZT1'],
    licenseCodes: ['ZZT1'],
    nhan_vien: 'NV A',
    team: 'To 1',
    mst: '0999000021',
  };
}

function createSnapshot(overrides: Record<string, unknown> = {}) {
  return {
    declarations: [declarationRow('999000000101', '2026-11-20'), declarationRow('999000000102', '2026-12-15')],
    roster: { version: 1, teams: [] },
    ruleCollection: { version: 2 as const, activeId: 'rule-v11', sets: [RULES_V11, RULES_OTHER] },
    activeRuleSet: RULES_V11,
    adjustments: [],
    ruleTimeline: TIMELINE,
    ...overrides,
  };
}

function createRepository(overrides: Record<string, unknown> = {}) {
  return {
    readReportingSnapshot: vi.fn(async () => createSnapshot()),
    readRawMonthlyAggregateSnapshot: vi.fn(async () => null),
    readRawDefaultMonthlyAggregateSnapshot: vi.fn(async () => null),
    writeRawMonthlyAggregateSnapshot: vi.fn(async () => undefined),
    writeRawDefaultMonthlyAggregateSnapshot: vi.fn(async () => undefined),
    readRawJobRuns: vi.fn(async () => []),
    writeRawJobRuns: vi.fn(async () => undefined),
    listScheduleEntries: vi.fn(async () => []),
    writeScheduleEntries: vi.fn(async () => undefined),
    readRelationalMonthlyAggregateEntries: vi.fn(async () => []),
    readRelationalJobRuns: vi.fn(async () => []),
    ...overrides,
  } as any;
}

describe('ReportingService voi ruleTimeline (B2)', () => {
  beforeEach(() => {
    readModelsCalls.length = 0;
    monthlyCalls.length = 0;
  });

  it('khong truyen ruleId: buildReportData nhan bo dang ap dung kem lich, ruleMode timeline', async () => {
    const service = new ReportingService(createRepository());
    const response = await service.getView({});

    expect(readModelsCalls).toHaveLength(1);
    const options = readModelsCalls[0].options;
    expect((options.rules as { id: string }).id).toBe('rule-v11');
    expect(Array.isArray(options.ruleTimeline)).toBe(true);
    expect((options.ruleTimeline as unknown[]).length).toBe(2);
    expect((response as any).summary.ruleMode).toBe('timeline');
    // B sau moc 10/12 huong 0.5, A truoc moc giu 0.4 — chung minh tinh theo ngay tung dong.
    const staffItems = (response as any).staff.items as Array<{ stats?: { kpi?: number }; kpi?: number }>;
    const totalKpi = staffItems.reduce((sum, item) => sum + Number(item.stats?.kpi ?? item.kpi ?? 0), 0);
    expect(totalKpi).toBeCloseTo(0.9, 5);
  });

  it('ruleId trung bo dang ap dung: van kem lich nhu khong truyen', async () => {
    const service = new ReportingService(createRepository());
    const response = await service.getView({ ruleId: 'rule-v11' } as any);

    const options = readModelsCalls[0].options;
    expect(Array.isArray(options.ruleTimeline)).toBe(true);
    expect((response as any).summary.ruleMode).toBe('timeline');
  });

  it('ruleId la bo khac (xem thu): khong kem lich, ruleMode single', async () => {
    const service = new ReportingService(createRepository());
    const response = await service.getView({ ruleId: 'rule-other' } as any);

    const options = readModelsCalls[0].options;
    expect((options.rules as { id: string }).id).toBe('rule-other');
    expect(options.ruleTimeline === undefined || (options.ruleTimeline as unknown[]).length === 0).toBe(true);
    expect((response as any).summary.ruleMode).toBe('single');
  });

  it('snapshot ngay thang: materialize nhan lich; snapshot luu voi khoa a thi cu khi khoa la a,b', async () => {
    const written: unknown[] = [];
    const repository = createRepository({
      writeRawMonthlyAggregateSnapshot: vi.fn(async (snapshot: unknown) => {
        written.push(snapshot);
      }),
    });
    const service = new ReportingService(repository);
    const query = { from: '2026-11-01', to: '2026-12-31' };

    await service.getMonthlyAggregates(query as any);
    expect(monthlyCalls).toHaveLength(1);
    expect(Array.isArray(monthlyCalls[0].ruleTimeline)).toBe(true);
    expect(written).toHaveLength(1);

    // Lan hai, lich khong doi: dung lai snapshot da luu, khong materialize lai.
    repository.readRawMonthlyAggregateSnapshot = vi.fn(async () => written[0]);
    await service.getMonthlyAggregates(query as any);
    expect(monthlyCalls).toHaveLength(1);

    // Lan ba, lich them moc moi (khoa doi tu a,b sang a,b,c): snapshot cu bi coi la cu.
    repository.readReportingSnapshot = vi.fn(async () =>
      createSnapshot({
        ruleTimeline: [...TIMELINE, timelineEntry('c', '2026-12-20', RULES_V11)],
      }),
    );
    await service.getMonthlyAggregates(query as any);
    expect(monthlyCalls).toHaveLength(2);
  });
});

describe('KpiRulesRepository: rules trong moc lich duoc chuan hoa nhu bo quy tac (B2)', () => {
  it('snapshot co points dang chu so duoc chuan hoa thanh so nhu binh thuong', async () => {
    const rawTimelineEntry = timelineEntry('x', '2026-12-10', {
      ...RULES_V11,
      license: {
        defaultPoints: 0,
        codePoints: [{ code: 'ZZT1', points: '0.5' as unknown as number }],
        exclude: { codes: [], agencies: [] },
      },
    });
    const reader = {
      readRuleCollection: vi.fn(async () => ({
        version: 2,
        activeId: 'rule-v11',
        sets: [RULES_V11],
        timeline: [rawTimelineEntry],
      })),
    };
    const repository = new KpiRulesRepository(reader as any);
    const collection = await repository.getRuleCollection();

    expect(Array.isArray((collection as any).timeline)).toBe(true);
    const entry = (collection as any).timeline[0];
    expect(entry.effectiveFrom).toBe('2026-12-10');
    expect(entry.rules.license.codePoints[0].points).toBe(0.5);
  });

  it('collection khong co timeline: tra mang rong, khong loi', async () => {
    const reader = {
      readRuleCollection: vi.fn(async () => ({
        version: 2,
        activeId: 'rule-v11',
        sets: [RULES_V11],
      })),
    };
    const repository = new KpiRulesRepository(reader as any);
    const collection = await repository.getRuleCollection();
    expect((collection as any).timeline).toEqual([]);
  });
});
