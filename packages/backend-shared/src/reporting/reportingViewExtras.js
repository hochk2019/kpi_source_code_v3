import { toAdjustmentTotalsArray } from '../../../../shared/kpiAdjustments.js';
import { buildDailySeries, countDeclarationRows, countLicensedDecls } from '../../../../shared/reportDaily.js';
import { previousWindow } from '../../../../shared/reportPeriods.js';
import { buildLegacyReportData } from './legacyReportingBridge.js';
import { serviceDateInRange } from '../../../domain/src/reportingServicePeriod.js';

const UNASSIGNED_TEAM_KEY = '__unassigned_team__';
const UNASSIGNED_STAFF_KEY = '__unassigned_staff__';

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toList(value) {
  return Array.isArray(value) ? value : [];
}

function buildAdjustmentMetrics(rows, adjustmentSummary) {
  const totals = toAdjustmentTotalsArray(isRecord(adjustmentSummary) ? adjustmentSummary : {});
  const totalPoints = totals.reduce((sum, item) => {
    const value = Number(item?.points || 0);
    return Number.isFinite(value) ? sum + value : sum;
  }, 0);
  let entryCount = 0;
  let positive = 0;
  let negative = 0;
  let neutral = 0;
  for (const row of toList(rows)) {
    if (!row?.isAdjustment) continue;
    entryCount += 1;
    const value = Number(row.kpi || 0);
    if (!Number.isFinite(value) || Math.abs(value) < 0.0001) neutral += 1;
    else if (value > 0) positive += 1;
    else negative += 1;
  }
  return { totalPoints, entryCount, positive, negative, neutral };
}

function extendItem(item, range) {
  const rows = toList(item?.rows);
  return {
    ...item,
    daily: buildDailySeries(rows, range),
    licensedDecls: countLicensedDecls(rows),
    rowCount: countDeclarationRows(rows),
    adjustmentMetrics: buildAdjustmentMetrics(rows, item?.adjustmentSummary),
  };
}

/** Thêm daily, licensedDecls, rowCount, adjustmentMetrics (design 2 và 3.4); không sửa đầu vào. */
export function attachViewExtras(readModels, { from, to } = {}) {
  const range = {
    from: from || readModels?.summary?.range?.from || '',
    to: to || readModels?.summary?.range?.to || '',
  };
  const staffItems = toList(readModels?.staff?.items).map((item) => extendItem(item, range));
  const teamItems = toList(readModels?.teams?.items).map((item) => extendItem(item, range));
  const allRows = staffItems.flatMap((item) => toList(item.rows));
  const summary = readModels?.summary ?? {};
  return {
    ...readModels,
    summary: {
      ...summary,
      daily: buildDailySeries(allRows, range),
      summary: { ...(summary.summary ?? {}), licensedDecls: countLicensedDecls(allRows) },
    },
    staff: { ...readModels?.staff, items: staffItems },
    teams: { ...readModels?.teams, items: teamItems },
  };
}

/** Tóm tắt kỳ liền trước (design 3.4); null khi không tính được kỳ trước. */
export function buildPreviousSummary(rowsInput, options = {}) {
  const window = previousWindow(options.from, options.to);
  if (!window) return null;
  const report = buildLegacyReportData(toList(rowsInput).filter(isRecord), {
    roster: isRecord(options.roster) ? options.roster : { version: 1, teams: [] },
    rules: options.rules,
    ruleTimeline: options.ruleTimeline,
    adjustments: toList(options.adjustments).filter(isRecord),
    from: window.from,
    to: window.to,
  });
  const teams = toList(report?.teams?.list)
    .filter((team) => team.countOnly !== true && team.key !== UNASSIGNED_TEAM_KEY)
    .map((team) => ({
      key: String(team.key ?? ''),
      name: String(team.name ?? ''),
      kpi: Number(team.stats?.kpi) || 0,
      decls: Number(team.stats?.decls) || 0,
    }));
  const staff = toList(report?.staff?.list)
    .filter((person) => person.countOnly !== true && person.key !== UNASSIGNED_STAFF_KEY)
    .map((person, index) => ({
      key: String(person.key ?? ''),
      name: String(person.name ?? ''),
      kpi: Number(person.stats?.kpi) || 0,
      decls: Number(person.stats?.decls) || 0,
      rank: index + 1,
    }));
  return {
    range: window,
    summary: { decls: Number(report?.summary?.decls) || 0, kpi: Number(report?.summary?.kpi) || 0 },
    teams,
    staff,
    adjustments: sumAdjustmentsInWindow(options.adjustments, window),
  };
}

/** Tổng phiếu trong một khoảng ngày, lọc theo tháng YYYY-MM giống buildReportData (A1 spec report-adjustments-stats). */
function sumAdjustmentsInWindow(adjustmentsInput, window) {
  const result = { positive: 0, negative: 0, net: 0, approvedCount: 0, pendingCount: 0, rejectedCount: 0 };
  const startMonth = typeof window?.from === 'string' ? window.from.slice(0, 7) : '';
  const endMonth = typeof window?.to === 'string' ? window.to.slice(0, 7) : '';
  for (const adj of toList(adjustmentsInput).filter(isRecord)) {
    if (!serviceDateInRange(adj, window?.from, window?.to)) continue;
    const month = typeof adj.month === 'string' ? adj.month.slice(0, 7) : '';
    if (!month || (startMonth && month < startMonth) || (endMonth && month > endMonth)) continue;
    if (adj.status === 'pending') result.pendingCount += 1;
    else if (adj.status === 'rejected') result.rejectedCount += 1;
    else if (adj.status === 'approved') {
      result.approvedCount += 1;
      const points = Number(adj.totalPoints) || 0;
      if (points > 0) result.positive += points;
      else if (points < 0) result.negative += Math.abs(points);
    }
  }
  result.positive = Math.round(result.positive * 100) / 100;
  result.negative = Math.round(result.negative * 100) / 100;
  result.net = Math.round((result.positive - result.negative) * 100) / 100;
  return result;
}

/** Bỏ `rows` của từng nhân viên, từng tổ và từng thành viên trong tổ; giữ mọi thứ khác. */
export function stripDetailRows(readModels) {
  const strip = (item) => {
    const { rows: _rows, ...rest } = item ?? {};
    return rest;
  };
  const stripTeamItem = (item) => {
    const { rows: _rows, members, ...rest } = item ?? {};
    if (!Array.isArray(members)) {
      return rest;
    }
    return {
      ...rest,
      members: members.map((member) => strip(member)),
    };
  };
  return {
    ...readModels,
    staff: { ...readModels?.staff, items: toList(readModels?.staff?.items).map(strip) },
    teams: { ...readModels?.teams, items: toList(readModels?.teams?.items).map(stripTeamItem) },
  };
}

/** Các dòng của một nhân viên hoặc một tổ theo key; [] khi không thấy. */
export function pickDetailRows(readModels, scope, key) {
  const items = toList(scope === 'team' ? readModels?.teams?.items : readModels?.staff?.items);
  const found = items.find((item) => item?.key === key);
  return toList(found?.rows);
}
