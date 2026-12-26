import { describe, expect, it, vi } from 'vitest';

import { ReportingService } from '../../server-v4/src/modules/reporting/reportingService.ts';
import {
  buildDefaultMonthlyAggregateQuery,
  buildMonthlyReportingAggregates,
} from '../../server-v4/src/modules/reporting/reportingAggregateBuilder.ts';
import { buildReportingReadModels } from '@kpi/backend-shared/reporting';

const RULES = {
  id: 'default',
  name: 'Default KPI',
  description: '',
  applyFrom: '2026-01-01',
  updatedAt: '2026-03-01T00:00:00.000Z',
  groups: {},
  license: { defaultPoints: 0, codePoints: [], exclude: { codes: [], agencies: [] } },
  bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
};

const ROSTER = {
  version: 1,
  teams: [{ id: 't1', name: 'Tổ 1', members: [{ id: 'm1', name: 'Lan' }] }],
};

const approvedSlip = (over = {}) => ({
  id: 'adj-nov',
  month: '2026-11',
  status: 'approved',
  staffName: 'Lan',
  teamName: 'Tổ 1',
  category: 'support_misc',
  quantity: 1,
  unitPoints: 5,
  totalPoints: 5,
  ...over,
});

function createRepository(snapshot) {
  return {
    readReportingSnapshot: vi.fn(async () => snapshot),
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
  };
}

function snapshotWith(adjustments) {
  return {
    declarations: [],
    roster: ROSTER,
    ruleCollection: { activeId: 'default', sets: [RULES] },
    activeRuleSet: RULES,
    adjustments,
    ruleTimeline: [],
  };
}

describe('K05 tháng chỉ có phiếu cộng trừ', () => {
  it('chi tiết tháng trả 5 khi chỉ có phiếu đã duyệt +5', async () => {
    const view = buildReportingReadModels([], {
      roster: ROSTER,
      rules: RULES,
      from: '2026-11-01',
      to: '2026-11-30',
      adjustments: [approvedSlip()],
    });
    expect(view.summary.summary.kpi).toBe(5);
  });

  it('tổng hợp tháng có khoảng ngày gồm tháng chỉ có phiếu đã duyệt', async () => {
    const result = await buildMonthlyReportingAggregates({
      rows: [],
      roster: ROSTER,
      rules: RULES,
      adjustments: [approvedSlip()],
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(result.items.map((item) => item.period)).toEqual(['2026-11']);
    expect(result.items[0].summary.kpi).toBe(5);
  });

  it('tổng hợp tháng mặc định không truyền khoảng ngày vẫn lấy tháng chỉ có phiếu', async () => {
    const service = new ReportingService(createRepository(snapshotWith([approvedSlip()])));
    const result = await service.getMonthlyAggregates({});
    expect(result.items.map((item) => item.period)).toEqual(['2026-11']);
    expect(result.items[0].summary.kpi).toBe(5);
    expect(result.total).toBe(1);
  });

  it('sau khi thu hồi phiếu, tổng hợp tháng khớp chi tiết và không còn điểm 5', async () => {
    const revoked = approvedSlip({ status: 'rejected' });
    const view = buildReportingReadModels([], {
      roster: ROSTER,
      rules: RULES,
      from: '2026-11-01',
      to: '2026-11-30',
      adjustments: [revoked],
    });
    expect(view.summary.summary.kpi).toBe(0);

    const ranged = await buildMonthlyReportingAggregates({
      rows: [],
      roster: ROSTER,
      rules: RULES,
      adjustments: [revoked],
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(ranged.items.every((item) => item.summary.kpi === 0)).toBe(true);

    const service = new ReportingService(createRepository(snapshotWith([revoked])));
    const monthly = await service.getMonthlyAggregates({});
    expect(monthly.items.every((item) => item.summary.kpi === 0)).toBe(true);
    expect(monthly.items.some((item) => item.summary.kpi === 5)).toBe(false);
  });

  it('khoảng mặc định lấy hợp tháng có tờ và tháng có phiếu hợp lệ', () => {
    const query = buildDefaultMonthlyAggregateQuery(
      [{ date: '2026-10-15', so_tk: 'TK1' }],
      [approvedSlip()],
    );
    expect(query).toEqual({ from: '2026-10-01', to: '2026-11-30' });
  });
});
