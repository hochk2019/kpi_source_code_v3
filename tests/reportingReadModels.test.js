import { beforeEach, describe, expect, it, vi } from 'vitest';

const { buildLegacyReportDataMock, aggregateLegacyCompaniesMock } = vi.hoisted(() => ({
  buildLegacyReportDataMock: vi.fn(),
  aggregateLegacyCompaniesMock: vi.fn(),
}));

vi.mock('../packages/backend-shared/src/reporting/legacyReportingBridge.js', () => ({
  buildLegacyReportData: buildLegacyReportDataMock,
  aggregateLegacyCompanies: aggregateLegacyCompaniesMock,
}));

describe('reportingReadModels shared bridge', () => {
  beforeEach(() => {
    vi.resetModules();
    buildLegacyReportDataMock.mockReset();
    aggregateLegacyCompaniesMock.mockReset();
  });

  it('routes reporting read-model construction through the shared legacy bridge', async () => {
    buildLegacyReportDataMock.mockReturnValue({
      range: { from: '2026-02-01', to: '2026-02-28' },
      rules: { id: 'legacy-kpi', name: 'Legacy KPI' },
      summary: { decls: 1, kpi: 1.2 },
      trend: { series: [], teamSeries: [], comparison: null, topTeams: [] },
      adjustments: { list: [], applied: [], totalsByCategory: {} },
      staff: {
        list: [
          {
            key: 'lan',
            name: 'Lan',
            teamLabel: 'Blue Team',
            teamNames: ['Blue Team'],
            stats: { decls: 1, kpi: 1.2 },
            rows: [{ so_tk: 'TK1' }],
          },
        ],
        keysHash: 'lan',
      },
      teams: {
        list: [
          {
            key: 'blue-team',
            name: 'Blue Team',
            memberNames: ['Lan'],
            members: [],
            stats: { decls: 1, kpi: 1.2 },
            rows: [{ so_tk: 'TK1' }],
          },
        ],
        keysHash: 'blue-team',
      },
    });
    aggregateLegacyCompaniesMock.mockImplementation((rows, options = {}) => [
      {
        marker: `${rows.length}:${options.includeStaff === true}:${options.includeTeam === true}`,
      },
    ]);

    const { buildReportingReadModels } = await import('../packages/backend-shared/src/reporting/reportingReadModels.js');

    const result = buildReportingReadModels(
      [{ so_tk: 'TK1' }],
      {
        roster: { version: 1, teams: [] },
        rules: { id: 'legacy-kpi', name: 'Legacy KPI' },
        from: '2026-02-01',
        to: '2026-02-28',
        adjustments: [{ id: 'adj-1' }],
        limit: 1,
      }
    );

    expect(buildLegacyReportDataMock).toHaveBeenCalledWith(
      [{ so_tk: 'TK1' }],
      expect.objectContaining({
        roster: { version: 1, teams: [] },
        rules: { id: 'legacy-kpi', name: 'Legacy KPI' },
        from: '2026-02-01',
        to: '2026-02-28',
        adjustments: [{ id: 'adj-1' }],
      })
    );
    expect(aggregateLegacyCompaniesMock).toHaveBeenCalledTimes(4);
    expect(result.summary.companies.staff).toEqual([{ marker: '1:true:false' }]);
    expect(result.summary.companies.teams).toEqual([{ marker: '1:true:true' }]);
    expect(result.staff.items[0].companies).toEqual([{ marker: '1:false:false' }]);
    expect(result.teams.items[0].companies).toEqual([{ marker: '1:true:false' }]);
  });

  it('routes monthly aggregate construction through the shared legacy bridge', async () => {
    buildLegacyReportDataMock.mockImplementation((rows, options = {}) => ({
      summary: { decls: rows.length, kpi: rows.length },
      staff: { list: [], keysHash: '' },
      teams: { list: [], keysHash: '' },
      range: { from: options.from || '', to: options.to || '' },
      rules: options.rules || { id: 'default', name: 'Default KPI' },
      trend: { series: [], teamSeries: [], comparison: null, topTeams: [] },
      adjustments: {},
    }));

    const { buildMonthlyReportingAggregates } = await import('../packages/backend-shared/src/reporting/reportingReadModels.js');

    const result = buildMonthlyReportingAggregates(
      [
        { date: '2026-02-15', so_tk: 'TK2' },
        { date: '2026-01-10', so_tk: 'TK1' },
      ],
      {
        roster: { version: 1, teams: [] },
        rules: { id: 'legacy-kpi', name: 'Legacy KPI' },
        adjustments: [],
        from: '2026-01-01',
        to: '2026-02-28',
      }
    );

    expect(buildLegacyReportDataMock).toHaveBeenCalledTimes(2);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toEqual(expect.objectContaining({ period: '2026-02' }));
    expect(result.items[1]).toEqual(expect.objectContaining({ period: '2026-01' }));
  });

  it('tinh companyInsights phia server tu toan bo rows dau vao trong ky', async () => {
    buildLegacyReportDataMock.mockImplementation((rows, options = {}) => ({
      summary: { decls: rows.length, kpi: 0 },
      staff: { list: [], keysHash: '' },
      teams: { list: [], keysHash: '' },
      range: { from: options.from || '', to: options.to || '' },
      rules: options.rules || { id: 'default', name: 'Default KPI' },
      trend: { series: [], teamSeries: [], comparison: null, topTeams: [] },
      adjustments: {},
    }));
    aggregateLegacyCompaniesMock.mockReturnValue([]);

    const { buildReportingReadModels } = await import('../packages/backend-shared/src/reporting/reportingReadModels.js');

    const result = buildReportingReadModels(
      [
        { mst: 'MST1', cong_ty: 'Cong ty A', date: '2026-02-10', loai_hinh: 'B11', so_tk: '100', kpi: 1 },
        { mst: 'MST1', cong_ty: 'Cong ty A', date: '2026-02-12', loai_hinh: 'A12', so_tk: '101', kpi: 1 },
        { mst: 'MST2', cong_ty: 'Cong ty B', date: '2025-12-05', loai_hinh: 'B11', so_tk: '102', kpi: 1 },
        { mst: 'MST2', cong_ty: 'Cong ty B', date: '2026-02-03', loai_hinh: 'B11', so_tk: '103', kpi: 1 },
      ],
      {
        roster: { version: 1, teams: [] },
        rules: { id: 'legacy-kpi', name: 'Legacy KPI' },
        from: '2026-02-01',
        to: '2026-02-28',
        adjustments: [],
      }
    );

    const insights = result.summary.companyInsights;
    expect(insights).toBeDefined();
    expect(insights.companyCount).toBe(2);
    // MST1 xuat hien dau tien trong ky => moi; MST2 da co tu 2025 => khong moi
    expect(insights.newCompanyCount).toBe(1);
    expect(insights.newCompanies[0]).toEqual(expect.objectContaining({ mst: 'MST1', firstDate: '2026-02-10', decls: 2 }));
    // sap xep theo so to khai giam dan: MST1 (2) truoc MST2 (1)
    expect(insights.companies.map((row) => row.mst)).toEqual(['MST1', 'MST2']);
    expect(insights.companies[0]).toEqual(expect.objectContaining({ isNew: true, decls: 2, kpi: 2 }));
    expect(insights.companies[1]).toEqual(expect.objectContaining({ isNew: false, decls: 1 }));
    // loai hinh trong ky: B11 x2, A12 x1 (row MST2 truoc ky khong tinh)
    expect(insights.loaiHinh).toEqual([
      { code: 'B11', decls: 2 },
      { code: 'A12', decls: 1 },
    ]);
    expect(insights.importCount + insights.exportCount).toBe(3);
  });
});

describe('assignmentCounts trong read model', () => {
  beforeEach(() => {
    vi.resetModules();
    buildLegacyReportDataMock.mockReset();
    buildLegacyReportDataMock.mockReturnValue({
      range: { from: '2026-02-01', to: '2026-02-28' },
      rules: { id: 'legacy-kpi', name: 'Legacy KPI' },
      summary: {},
      trend: { series: [], teamSeries: [], comparison: null, topTeams: [] },
      adjustments: { list: [], applied: [], totalsByCategory: {} },
      staff: { list: [], keysHash: '' },
      teams: { list: [], keysHash: '' },
    });
    aggregateLegacyCompaniesMock.mockReturnValue([]);
  });

  it('counts rows missing staff or team, skipping deleted rows', async () => {
    const { buildReportingReadModels } = await import('../packages/backend-shared/src/reporting/reportingReadModels.js');
    const result = buildReportingReadModels(
      [
        { so_tk: 'A', nhan_vien: 'Lan', team: 'Blue' },
        { so_tk: 'B', nhan_vien: '', team: 'Blue' },
        { so_tk: 'C', nhan_vien: 'Lan', team: '  ' },
        { so_tk: 'D', nhan_vien: null, team: null },
        { so_tk: 'E', nhan_vien: '', team: '', deleted_at: '2026-02-01' },
      ],
      { from: '2026-02-01', to: '2026-02-28' },
    );
    expect(result.summary.assignmentCounts).toEqual({
      total: 4,
      missingStaff: 2,
      missingTeam: 2,
    });
  });

  it('returns zero counts for empty input', async () => {
    const { buildReportingReadModels } = await import('../packages/backend-shared/src/reporting/reportingReadModels.js');
    const result = buildReportingReadModels([], { from: '2026-02-01', to: '2026-02-28' });
    expect(result.summary.assignmentCounts).toEqual({ total: 0, missingStaff: 0, missingTeam: 0 });
  });

  it('copies unknownTypeCodes of the legacy report into the summary (unknown-type-codes R2.2)', async () => {
    buildLegacyReportDataMock.mockReturnValue({
      range: { from: '2026-02-01', to: '2026-02-28' },
      rules: { id: 'legacy-kpi', name: 'Legacy KPI' },
      summary: {},
      trend: { series: [], teamSeries: [], comparison: null, topTeams: [] },
      staff: { list: [] },
      teams: { list: [] },
      unknownTypeCodes: [{ code: 'E54', count: 1, firstDate: '2026-02-09', lastDate: '2026-02-09' }],
    });
    const { buildReportingReadModels } = await import('../packages/backend-shared/src/reporting/reportingReadModels.js');
    const result = buildReportingReadModels([], { from: '2026-02-01', to: '2026-02-28' });
    expect(result.summary.unknownTypeCodes).toEqual([{ code: 'E54', count: 1, firstDate: '2026-02-09', lastDate: '2026-02-09' }]);
  });

  it('defaults unknownTypeCodes to an empty list', async () => {
    const { buildReportingReadModels } = await import('../packages/backend-shared/src/reporting/reportingReadModels.js');
    const result = buildReportingReadModels([], { from: '2026-02-01', to: '2026-02-28' });
    expect(result.summary.unknownTypeCodes).toEqual([]);
  });
});
