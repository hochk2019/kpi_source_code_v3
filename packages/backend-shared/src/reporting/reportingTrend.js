import { monthRange, sameMonthLastYear, trendMonths } from '../../../../shared/reportPeriods.js';
import { buildLegacyReportData } from './legacyReportingBridge.js';
import { groupRowsByMonth } from './reportingReadModels.js';
import { serviceDateInRange } from '../../../domain/src/reportingServicePeriod.js';

const UNASSIGNED_TEAM_KEY = '__unassigned_team__';

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeRoster(input) {
  if (!isRecord(input)) {
    return { version: 1, teams: [] };
  }
  return { ...input, teams: Array.isArray(input.teams) ? input.teams.filter(isRecord) : [] };
}

function buildMonthReport(rows, key, options) {
  const range = monthRange(key);
  return buildLegacyReportData(rows, {
    roster: options.roster,
    rules: options.rules,
    ruleTimeline: options.ruleTimeline,
    adjustments: options.adjustments,
    from: range.from,
    to: range.to,
  });
}

function toPeriodLabel(key) {
  const [year, month] = key.split('-');
  return `${month}/${year}`;
}

/**
 * Chuỗi tháng cho "Xu hướng 6 tháng" (design 3.3): mỗi tháng được tính như khi chọn đúng tháng đó
 * làm kỳ, nên số tờ khai không bao giờ lẫn phiếu điểm.
 */
export function buildReportingTrend(rowsInput, options = {}) {
  const keys = trendMonths(options.to, options.months ?? 6);
  if (keys.length === 0) {
    return { series: [] };
  }
  const rows = Array.isArray(rowsInput) ? rowsInput.filter(isRecord) : [];
  const grouped = groupRowsByMonth(rows);
  const reportOptions = {
    roster: normalizeRoster(options.roster),
    rules: options.rules,
    ruleTimeline: options.ruleTimeline,
    adjustments: Array.isArray(options.adjustments) ? options.adjustments.filter(isRecord) : [],
  };
  const series = keys.map((key) => {
    const report = buildMonthReport(grouped.get(key) ?? [], key, reportOptions);
    const teamItems = Array.isArray(report?.teams?.list) ? report.teams.list : [];
    const prevKey = sameMonthLastYear(key);
    const prevRows = grouped.get(prevKey);
    const prevHasService = reportOptions.adjustments.some((adj) =>
      adj.status === 'approved' && adj.serviceDate?.slice?.(0, 7) === prevKey && serviceDateInRange(adj));
    const prevSummary = prevRows?.length || prevHasService ? buildMonthReport(prevRows ?? [], prevKey, reportOptions).summary : null;
    return {
      key,
      period: toPeriodLabel(key),
      decls: Number(report?.summary?.decls) || 0,
      kpi: Number(report?.summary?.kpi) || 0,
      declsPrev: prevSummary ? Number(prevSummary.decls) || 0 : null,
      kpiPrev: prevSummary ? Number(prevSummary.kpi) || 0 : null,
      teams: teamItems
        .filter((team) => team.countOnly !== true && team.key !== UNASSIGNED_TEAM_KEY)
        .map((team) => ({
          key: String(team.key ?? ''),
          name: String(team.name ?? ''),
          kpi: Number(team.stats?.kpi) || 0,
          decls: Number(team.stats?.decls) || 0,
        })),
    };
  });
  return { series };
}
