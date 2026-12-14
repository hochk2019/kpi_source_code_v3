// admin-area-upgrade B2 (design 6.2): nguon agency — bang tax_code_agency_binding_events.
// Payload keys that tu writer postgresHqAgenciesStore.ts: to, from, field —
// KHONG co ma so thue trong payload, phai lay cot tax_code cua row.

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

export function mapAgencyRow(row: Record<string, unknown>, accountNames: ReadonlyMap<string, string>): LogItem {
  const taxCode = typeof row.tax_code === 'string' ? row.tax_code : '';
  const actor = typeof row.actor_username === 'string' && row.actor_username.length > 0 ? row.actor_username : null;
  return {
    id: `agency:${String(row.id)}`,
    at: toIso(row.occurred_at),
    actor,
    actorName: resolveActorName(actor, accountNames),
    area: 'mst',
    areaLabel: 'Gán MST',
    summary: `Đổi đại lý hải quan của MST ${taxCode}`,
    subject: taxCode ? { label: `MST ${taxCode}`, href: `?tab=mst-hq&q=${encodeURIComponent(taxCode)}` } : null,
  };
}

export function createAgencySource(pool: Queryable): LogSource {
  return {
    id: 'agency',
    areas: ['mst'],
    async fetchPage({ before, limit, filters }) {
      const parts: SqlParts = { where: [], params: [] };
      cursorCondition(parts, 'agency', 'occurred_at', before);
      applyCommonSqlFilters(parts, { at: 'occurred_at', actor: 'actor_username', qColumns: ['actor_username', 'tax_code', 'payload::text'] }, filters);
      parts.params.push(limit);
      const whereSql = parts.where.length > 0 ? `WHERE ${parts.where.join(' AND ')}` : '';
      const sql = `
        SELECT id, binding_id, tax_code, event_type, payload, actor_username, occurred_at
        FROM tax_code_agency_binding_events
        ${whereSql}
        ORDER BY occurred_at DESC, id::text COLLATE "C" DESC
        LIMIT $${parts.params.length}
      `;
      const result = await pool.query(sql, parts.params);
      const accountNames = filters.accountNames ?? new Map<string, string>();
      return result.rows.map((row) => mapAgencyRow(row, accountNames));
    },
  };
}
