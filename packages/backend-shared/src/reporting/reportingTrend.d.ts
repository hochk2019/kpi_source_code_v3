export type ReportingTrendTeam = { key: string; name: string; kpi: number; decls: number };

export type ReportingTrendMonth = {
  key: string;
  period: string;
  decls: number;
  kpi: number;
  declsPrev: number | null;
  kpiPrev: number | null;
  teams: ReportingTrendTeam[];
};

export function buildReportingTrend(
  rowsInput: readonly Record<string, unknown>[],
  options?: Record<string, unknown>,
): { series: ReportingTrendMonth[] };
