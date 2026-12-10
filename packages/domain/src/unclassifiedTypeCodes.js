import { detectGroup } from './reportingKpiComputation.js';
import { isYmd, resolveRuleForDate } from './ruleTimeline.js';

/**
 * Mã loại hình chưa có trong quy tắc KPI (spec unknown-type-codes R2, design mục 3).
 * @param {Array<{ code: unknown, date: unknown, count?: number }>} items
 * @param {{ timeline?: Array<import('./ruleTimeline').RuleTimelineEntry>, fallbackRules?: unknown }} options
 * @returns {Array<{ code: string, count: number, firstDate: string, lastDate: string }>}
 */
export function listUnclassifiedTypeCodes(items, { timeline = [], fallbackRules = null } = {}) {
  if (!Array.isArray(items)) return [];
  const byCode = new Map();
  for (const item of items) {
    const code = item?.code == null ? '' : String(item.code).trim().toUpperCase();
    if (!code) continue;
    const date = isYmd(item?.date) ? item.date : '';
    const rules = resolveRuleForDate(Array.isArray(timeline) ? timeline : [], date, fallbackRules);
    if (detectGroup(code, rules).group !== null) continue;

    const count = Number.isFinite(Number(item?.count)) && Number(item.count) > 0 ? Math.floor(Number(item.count)) : 1;
    const current = byCode.get(code) ?? { code, count: 0, firstDate: '', lastDate: '' };
    current.count += count;
    if (date) {
      if (!current.firstDate || date < current.firstDate) current.firstDate = date;
      if (!current.lastDate || date > current.lastDate) current.lastDate = date;
    }
    byCode.set(code, current);
  }
  return [...byCode.values()].sort((a, b) => b.count - a.count || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
}
