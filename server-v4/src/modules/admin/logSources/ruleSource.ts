// admin-area-upgrade B2 (design 6.2): nguon rule — bang kpi_rule_set_history.
// Cot thoi gian: saved_at. Cot: id, rule_key, rule_version, name, action, actor_username.

import type { LogItem } from '../logMerge.js';
import {
  applyCommonSqlFilters,
  cursorCondition,
  resolveActorName,
  type LogSource,
  type Queryable,
  type SqlParts,
} from './index.js';

function toIso(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date(String(value)).toISOString();
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function summaryFor(action: string, name: string, version: unknown): string {
  switch (action) {
    case 'save':
      return `Lưu bộ quy tắc ${name}, phiên bản ${String(version)}`;
    case 'restore':
      return `Khôi phục bộ quy tắc ${name} về phiên bản ${String(version)}`;
    case 'restore_collection':
      return 'Khôi phục toàn bộ bộ quy tắc';
    default:
      return `Thay đổi bộ quy tắc ${name}`;
  }
}

export function mapRuleRow(row: Record<string, unknown>, accountNames: ReadonlyMap<string, string>): LogItem {
  const name = text(row.name);
  const actor = typeof row.actor_username === 'string' && row.actor_username.length > 0 ? row.actor_username : null;
  return {
    id: `rule:${String(row.id)}`,
    at: toIso(row.saved_at),
    actor,
    actorName: resolveActorName(actor, accountNames),
    area: 'rules',
    areaLabel: 'Quy tắc KPI',
    summary: summaryFor(text(row.action), name, row.rule_version),
    subject: name ? { label: `Bộ quy tắc ${name}`, href: '?tab=rules' } : null,
  };
}

export function createRuleSource(pool: Queryable): LogSource {
  return {
    id: 'rule',
    areas: ['rules'],
    async fetchPage({ before, limit, filters }) {
      const parts: SqlParts = { where: [], params: [] };
      cursorCondition(parts, 'rule', 'saved_at', before);
      applyCommonSqlFilters(parts, { at: 'saved_at', actor: 'actor_username', qColumns: ['actor_username', 'name', 'rule_key'] }, filters);
      parts.params.push(limit);
      const whereSql = parts.where.length > 0 ? `WHERE ${parts.where.join(' AND ')}` : '';
      const sql = `
        SELECT id, rule_key, rule_version, name, action, actor_username, saved_at
        FROM kpi_rule_set_history
        ${whereSql}
        ORDER BY saved_at DESC, id::text COLLATE "C" DESC
        LIMIT $${parts.params.length}
      `;
      const result = await pool.query(sql, parts.params);
      const accountNames = filters.accountNames ?? new Map<string, string>();
      return result.rows.map((row) => mapRuleRow(row, accountNames));
    },
  };
}
