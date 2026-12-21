import { beforeEach, describe, expect, it, vi } from 'vitest';

const { buildMonthlyReportingAggregatesMock, buildReportingReadModelsMock } = vi.hoisted(() => ({
  buildMonthlyReportingAggregatesMock: vi.fn(),
  buildReportingReadModelsMock: vi.fn(),
}));

vi.mock('../../server-v4/src/modules/reporting/reportingAggregateBuilder.js', async () => {
  const actual = await vi.importActual('../../server-v4/src/modules/reporting/reportingAggregateBuilder.js');

  return {
    ...actual,
    buildMonthlyReportingAggregates: buildMonthlyReportingAggregatesMock,
  };
});

vi.mock('@kpi/backend-shared/reporting', async () => {
  const actual = await vi.importActual('@kpi/backend-shared/reporting');
  return {
    ...actual,
    buildReportingReadModels: buildReportingReadModelsMock,
  };
});

import { ReportingService } from '../../server-v4/src/modules/reporting/reportingService.ts';

describe('ReportingService route surface', () => {
  beforeEach(() => {
    buildMonthlyReportingAggregatesMock.mockReset();
    buildReportingReadModelsMock.mockReset();
    buildMonthlyReportingAggregatesMock.mockImplementation((_rows, options = {}) => ({
      range: {
        from: options.from || '',
        to: options.to || '',
      },
      ruleSet: {
        id: options.rules?.id || 'default',
        name: options.rules?.name || 'Default KPI',
      },
      generatedAt: '2026-03-14T10:00:00.000Z',
      cache: {
        queryKey: JSON.stringify({
          from: options.from || '',
          to: options.to || '',
          limit:
            Number.isFinite(options.limit) && Number(options.limit) > 0 ? Math.trunc(Number(options.limit)) : 0,
        }),
        reused: false,
      },
      total: 1,
      items: [
        {
          period: '2026-02',
          label: '02/2026',
          range: {
            from: '2026-02-01',
            to: '2026-02-28',
          },
          summary: {
            decls: 1,
            import: 0,
            export: 0,
            items: 1,
            licenses: 0,
            kpi: 1,
            co: 0,
            coLines: 0,
            companyCount: 0,
          },
          topTeams: [],
          topStaff: [],
        },
      ],
    }));
    buildReportingReadModelsMock.mockImplementation((_rows, options = {}) => {
      const ruleSet = {
        id: options.rules?.id || 'default',
        name: options.rules?.name || 'Default KPI',
      };
      const range = {
        from: options.from || '',
        to: options.to || '',
      };

      return {
        summary: {
          range,
          ruleSet,
          summary: {},
          trend: {
            series: [],
            teamSeries: [],
            comparison: null,
            topTeams: [],
          },
          adjustments: {
            list: [],
            applied: [],
            totalPoints: 0,
            pendingCount: 0,
            approvedCount: 0,
            rejectedCount: 0,
            appliedCount: 0,
            totalsByCategory: {},
          },
          companies: {
            staff: [],
            teams: [],
          },
        },
        staff: {
          range,
          ruleSet,
          total: 0,
          keysHash: '',
          items: [],
        },
        teams: {
          range,
          ruleSet,
          total: 0,
          keysHash: '',
          items: [],
        },
      };
    });
  });

  it('does not expose retired compatibility read helpers', async () => {
    const service = new ReportingService({});

    expect(typeof service.getView).toBe('function');
    expect(typeof service.getObservability).toBe('function');
    expect('getSummary' in service).toBe(false);
    expect('getStaff' in service).toBe(false);
    expect('getTeams' in service).toBe(false);
  });

  it('rebuilds active monthly aggregates when stored projection metadata is stale', async () => {
    const currentRuleSet = createRuleSet({
      updatedAt: '2026-03-14T00:00:00.000Z',
    });
    const repository = createRepository({
      readReportingSnapshot: vi.fn(async () =>
        createReportingSnapshot({
          declarations: [{ date: '2026-02-15', so_tk: 'TK1' }],
          activeRuleSet: currentRuleSet,
          ruleCollection: {
            activeId: currentRuleSet.id,
            sets: [currentRuleSet],
          },
        }),
      ),
      readRawMonthlyAggregateSnapshot: vi.fn(async () => ({
        generatedAt: '2026-03-13T09:00:00.000Z',
        range: {
          from: '2026-02-01',
          to: '2026-02-28',
        },
        ruleSet: {
          id: 'default',
          name: 'Default KPI',
        },
        cache: {
          queryKey: '{"from":"2026-02-01","to":"2026-02-28","limit":0}',
        },
        total: 1,
        items: [{ period: '2026-02' }],
        projectionState: {
          schemaVersion: 1,
          snapshotKey: 'kpi_reporting_monthly_aggregates_v1',
          refreshedAt: '2026-03-13T09:00:00.000Z',
          freshnessKey: '',
          owner: {
            ruleSetId: 'default',
            ruleUpdatedAt: '2026-03-01T00:00:00.000Z',
          },
        },
      })),
    });
    const service = new ReportingService(repository);

    const response = await service.getMonthlyAggregates({
      from: '2026-02-01',
      to: '2026-02-28',
    });

    expect(repository.writeRawMonthlyAggregateSnapshot).toHaveBeenCalledTimes(1);
    expect(repository.writeRawMonthlyAggregateSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        projectionState: expect.objectContaining({
          snapshotKey: 'kpi_reporting_monthly_aggregates_v1',
          owner: expect.objectContaining({
            ruleUpdatedAt: '2026-03-14T00:00:00.000Z',
          }),
        }),
      }),
    );
    expect(response.cache.reused).toBe(false);
    expect(repository.writeRawJobRuns).toHaveBeenCalledTimes(1);
  });

  it('builds the reporting view from the shared read-model bundle', async () => {
    const boostedRuleSet = createRuleSet({
      id: 'boosted-kpi',
      name: 'Boosted KPI',
    });
    const snapshot = createReportingSnapshot({
      declarations: [{ date: '2026-02-15', so_tk: 'TK1', nhan_vien: 'Lan' }],
      roster: {
        version: 2,
        teams: [{ id: 'blue-team', label: 'Blue Team', members: ['Lan'] }],
      },
      adjustments: [{ id: 'adj-1', status: 'approved', points: 2 }],
      activeRuleSet: createRuleSet(),
      ruleCollection: {
        activeId: 'default',
        sets: [createRuleSet(), boostedRuleSet],
      },
    });
    const repository = createRepository({
      readReportingSnapshot: vi.fn(async () => snapshot),
      readRawMonthlyAggregateSnapshot: vi.fn(async () => null),
    });
    buildReportingReadModelsMock.mockReturnValue({
      summary: {
        range: { from: '2026-02-01', to: '2026-02-28' },
        ruleSet: { id: 'boosted-kpi', name: 'Boosted KPI' },
        summary: { decls: 1, items: 2, kpi: 4 },
        trend: { series: [], teamSeries: [], comparison: null, topTeams: [] },
        adjustments: {
          list: [{ id: 'adj-1' }],
          applied: [{ id: 'adj-1' }],
          totalPoints: 2,
          pendingCount: 0,
          approvedCount: 1,
          rejectedCount: 0,
          appliedCount: 1,
          totalsByCategory: { support: { points: 2, quantity: 1 } },
        },
        companies: {
          staff: [{ name: 'Acme' }],
          teams: [{ name: 'Acme' }],
        },
      },
      staff: {
        range: { from: '2026-02-01', to: '2026-02-28' },
        ruleSet: { id: 'boosted-kpi', name: 'Boosted KPI' },
        total: 1,
        keysHash: 'staff-hash',
        items: [{ key: 'lan', name: 'Lan' }],
      },
      teams: {
        range: { from: '2026-02-01', to: '2026-02-28' },
        ruleSet: { id: 'boosted-kpi', name: 'Boosted KPI' },
        total: 1,
        keysHash: 'team-hash',
        items: [{ key: 'blue team', name: 'Blue Team' }],
      },
    });
    const service = new ReportingService(repository);

    const response = await service.getView({
      from: '2026-02-01',
      to: '2026-02-28',
      ruleId: 'boosted-kpi',
      limit: 1,
    });

    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(1);
    expect(buildReportingReadModelsMock).toHaveBeenCalledWith(snapshot.declarations, {
      roster: snapshot.roster,
      rules: boostedRuleSet,
      from: '2026-02-01',
      to: '2026-02-28',
      adjustments: snapshot.adjustments,
      today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    expect(buildReportingReadModelsMock.mock.calls[0][1]).not.toHaveProperty('limit');
    expect(response).toEqual({
      meta: {
        servedAt: expect.any(String),
        aggregateStatus: {
          available: false,
          generatedAt: '',
          queryKey: '',
          total: 0,
          range: {
            from: '',
            to: '',
          },
        },
      },
      summary: {
        range: { from: '2026-02-01', to: '2026-02-28' },
        ruleSet: { id: 'boosted-kpi', name: 'Boosted KPI' },
        // spec report-page-upgrade A4: the view now also carries licensedDecls, daily, previous and a
        // six-month trend series; the values passed through from the read model are unchanged.
        summary: { decls: 1, items: 2, kpi: 4, licensedDecls: 0 },
        daily: expect.any(Array),
        previous: expect.objectContaining({ range: { from: '2026-01-01', to: '2026-01-31' } }),
        trend: { series: expect.any(Array), teamSeries: [], comparison: null, topTeams: [] },
        adjustments: {
          list: [{ id: 'adj-1' }],
          applied: [{ id: 'adj-1' }],
          totalPoints: 2,
          pendingCount: 0,
          approvedCount: 1,
          rejectedCount: 0,
          appliedCount: 1,
          totalsByCategory: { support: { points: 2, quantity: 1 } },
        },
        companies: {
          staff: [{ name: 'Acme' }],
          teams: [{ name: 'Acme' }],
        },
      },
      staff: {
        range: { from: '2026-02-01', to: '2026-02-28' },
        ruleSet: { id: 'boosted-kpi', name: 'Boosted KPI' },
        total: 1,
        keysHash: 'staff-hash',
        items: [expect.objectContaining({ key: 'lan', name: 'Lan', rowCount: 0 })],
      },
      teams: {
        range: { from: '2026-02-01', to: '2026-02-28' },
        ruleSet: { id: 'boosted-kpi', name: 'Boosted KPI' },
        total: 1,
        keysHash: 'team-hash',
        items: [expect.objectContaining({ key: 'blue team', name: 'Blue Team', rowCount: 0 })],
      },
    });
  });
});

describe('ReportingService view extras (spec report-page-upgrade A4)', () => {
  async function buildExtrasService() {
    const actual = await vi.importActual('@kpi/backend-shared/reporting');
    buildReportingReadModelsMock.mockImplementation(actual.buildReportingReadModels);
    const { M, T } = await import('../helpers/reportFixtures.js');
    const repository = createRepository({
      readReportingSnapshot: vi.fn(async () => createReportingSnapshot({ declarations: T, roster: M })),
    });
    return new ReportingService(repository);
  }

  const NOV = { from: '2026-11-01', to: '2026-11-30' };

  it('getView: twelve months of trend, previous summary, daily series and per-item extras', async () => {
    const service = await buildExtrasService();
    const view = await service.getView(NOV);

    // 12 tháng để màn hình chọn được 6 hoặc 12 tháng mà không gọi lại server.
    expect(view.summary.trend.series.map((entry) => entry.key)).toEqual([
      '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05',
      '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11',
    ]);
    expect(view.summary.trend.series.at(-1).decls).toBe(2);
    expect(view.summary.previous.range).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(view.summary.daily).toHaveLength(30);
    expect(view.summary.summary.licensedDecls).toBe(0);
    const ha = view.staff.items.find((item) => item.name === 'Đặng Thu Hà');
    expect(ha.rowCount).toBe(1);
    expect(ha.daily).toHaveLength(30);
    expect(ha.adjustmentMetrics.entryCount).toBe(0);
    expect(view.teams.items.find((item) => item.name === 'Tổ 1').rowCount).toBe(2);
  });

  // cng-k62d: /view nhận ?limit — trước đây danh sách nhân viên bị cắt TRƯỚC khi tính chuỗi theo ngày
  // và số tờ khai có giấy phép của cả kỳ, nên tổng của kỳ bị thiếu.
  it('getView: limit chỉ cắt danh sách, không làm sai tổng của kỳ', async () => {
    const service = await buildExtrasService();
    const full = await service.getView(NOV);
    const limited = await service.getView({ ...NOV, limit: 1 });

    expect(full.staff.items.filter((item) => item.rowCount > 0).length).toBeGreaterThan(1);
    expect(limited.staff.items).toHaveLength(1);
    expect(limited.teams.items.length).toBeLessThanOrEqual(1);
    expect(limited.summary.daily).toEqual(full.summary.daily);
    expect(limited.summary.summary.licensedDecls).toBe(full.summary.summary.licensedDecls);
  });

  it('getView: rows are kept by default and dropped with rows: false', async () => {
    const service = await buildExtrasService();
    const withRows = await service.getView(NOV);
    const withoutRows = await service.getView({ ...NOV, rows: false });

    expect(withRows.staff.items.every((item) => Array.isArray(item.rows))).toBe(true);
    for (const item of [...withoutRows.staff.items, ...withoutRows.teams.items]) {
      expect(item).not.toHaveProperty('rows');
      expect(item).toHaveProperty('daily');
    }
  });

  it('getDetail: rows of one staff key, empty for an unknown key', async () => {
    const service = await buildExtrasService();
    const view = await service.getView(NOV);
    const ha = view.staff.items.find((item) => item.name === 'Đặng Thu Hà');

    const rows = await service.getDetail(NOV, 'staff', ha.key);
    expect(rows).toHaveLength(1);
    expect(rows[0].so_tk).toBe('r4');
    await expect(service.getDetail(NOV, 'team', 'unknown')).resolves.toEqual([]);
  });
});

function createRepository(overrides = {}) {
  return {
    readReportingSnapshot: vi.fn(async () => createReportingSnapshot()),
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
  };
}

function createReportingSnapshot(overrides = {}) {
  const activeRuleSet = overrides.activeRuleSet || createRuleSet();
  return {
    declarations: [],
    roster: {
      version: 1,
      teams: [],
    },
    ruleCollection: overrides.ruleCollection || {
      activeId: activeRuleSet.id,
      sets: [activeRuleSet],
    },
    activeRuleSet,
    adjustments: [],
    ...overrides,
  };
}

function createRuleSet(overrides = {}) {
  return {
    id: 'default',
    name: 'Default KPI',
    description: 'Default rule set',
    applyFrom: '2026-01-01',
    updatedAt: '2026-03-01T00:00:00.000Z',
    groups: {},
    license: {
      bonus: 0,
      thresholds: {
        full: 0,
        partial: 0,
      },
    },
    bonuses: {
      financial: {
        export: 0,
        import: 0,
      },
      training: {
        points: 0,
        perLine: 0,
      },
    },
    ...overrides,
  };
}
