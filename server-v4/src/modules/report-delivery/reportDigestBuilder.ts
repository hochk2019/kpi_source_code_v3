import type { ReportingViewResponse } from '../reporting/reportingService.js';
import { createReportDigestWorkbook } from './reportDigestWorkbook.js';

type ReportDigestRange = { from: string; to: string };

type ReportDigestTotals = {
  decls: number;
  kpi: number;
  imports?: number;
  exports?: number;
};

type ReportDigestPrevious = Omit<ReportDigestTotals, 'imports' | 'exports'> & { range: ReportDigestRange };

export type ReportDigestOverview = ReportDigestTotals & {
  unassignedDecls?: number;
  previous?: ReportDigestPrevious;
};

export type ReportDigestStaffRow = ReportDigestTotals & {
  name: string;
  team?: string;
  adjustmentPoints?: number;
  unassigned?: boolean;
  countOnly?: boolean;
};

export type ReportDigestInput = {
  periodKey: string;
  range: ReportDigestRange;
  summary: ReportDigestTotals & {
    companyCount?: number;
    adjustmentPoints?: number;
    unassignedDecls?: number;
  };
  previous?: ReportDigestPrevious;
  staff: ReportDigestStaffRow[];
  teams?: ReportDigestStaffRow[];
  daily?: Array<{ date: string; decls: number; kpi: number }>;
};

export type ReportDigestWorkbook = {
  filename: string;
  buffer: Buffer;
  summaryText: string;
  overview?: ReportDigestOverview;
};

export async function buildReportDigestWorkbook(input: ReportDigestInput): Promise<ReportDigestWorkbook> {
  const workbook = createReportDigestWorkbook(input);
  const { decls, kpi, imports, exports, unassignedDecls } = input.summary;
  return {
    filename: `bao-cao-kpi-${input.periodKey}.xlsx`,
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
    summaryText: `${decls} tờ, ${kpi} điểm`,
    overview: { decls, kpi, imports, exports, unassignedDecls, previous: input.previous },
  };
}

type SourceSummary = ReportingViewResponse['summary'];
type SourceStaff = ReportingViewResponse['staff']['items'][number];
type SourceRow = Pick<SourceStaff, 'key' | 'name' | 'teamLabel' | 'stats'> & {
  countOnly?: unknown;
  adjustmentMetrics?: Pick<SourceStaff['adjustmentMetrics'], 'totalPoints'>;
};

type ReportDigestSource = {
  summary: {
    summary: Pick<SourceSummary['summary'], 'decls' | 'kpi' | 'import' | 'export' | 'companyCount'>;
    daily: SourceSummary['daily'];
    previous: Pick<NonNullable<SourceSummary['previous']>, 'range' | 'summary'> | null;
    adjustments: Pick<SourceSummary['adjustments'], 'totalPoints'>;
  };
  staff: { items: SourceRow[] };
  teams: { items: SourceRow[] };
};

function toDigestRow(item: SourceRow, unassignedKey: string): ReportDigestStaffRow {
  return {
    name: item.name,
    team: item.teamLabel,
    decls: item.stats?.decls ?? 0,
    kpi: item.stats?.kpi ?? 0,
    imports: item.stats?.import,
    exports: item.stats?.export,
    adjustmentPoints: item.adjustmentMetrics?.totalPoints,
    unassigned: item.key === unassignedKey,
    countOnly: item.countOnly === true,
  };
}

export function digestInputFromView(
  periodKey: string,
  range: ReportDigestRange,
  view: ReportDigestSource,
): ReportDigestInput {
  const { summary, daily, previous, adjustments } = view.summary;
  const staff = view.staff.items.map((item) => toDigestRow(item, '__unassigned_staff__'));
  return {
    periodKey,
    range,
    summary: {
      decls: summary.decls,
      kpi: summary.kpi,
      imports: summary.import,
      exports: summary.export,
      companyCount: summary.companyCount,
      adjustmentPoints: adjustments.totalPoints,
      unassignedDecls: staff.find((row) => row.unassigned)?.decls ?? 0,
    },
    previous: previous ? { range: previous.range, ...previous.summary } : undefined,
    staff,
    teams: view.teams.items.map((item) => toDigestRow(item, '__unassigned_team__')),
    daily,
  };
}
