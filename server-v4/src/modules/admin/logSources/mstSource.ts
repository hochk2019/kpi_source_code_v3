// admin-area-upgrade B2 (design 6.2): nguon mst — bang mst_assignment_events.
// Payload keys that tu writer postgresMstAssignmentsStore.ts: to, mst, from, field, rowKey.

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

function asPayload(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** {muc} theo design 6.2: nhan cua truong duoc doi. */
export function mstFieldLabel(field: string): string {
  switch (field) {
    case 'person_import':
      return 'người phụ trách nhập';
    case 'person_export':
      return 'người phụ trách xuất';
    case 'team':
      return 'tổ';
    case 'company':
      return 'tên doanh nghiệp';
    default:
      return 'thông tin';
  }
}

function summaryFor(eventType: string, mst: string, payload: Record<string, unknown>): string {
  const field = text(payload.field);
  if (eventType === 'create') {
    if (field === 'origin' && text(payload.to).startsWith('import:')) {
      return `Tự thêm MST ${mst} từ dữ liệu nhập`;
    }
    return `Thêm MST ${mst}`;
  }
  if (eventType === 'update') {
    return `Đổi ${mstFieldLabel(field)} của MST ${mst}`;
  }
  if (eventType === 'delete') {
    return `Bỏ ${mstFieldLabel(field)} của MST ${mst}`;
  }
  return `Thay đổi gán MST ${mst}`;
}

export function mapMstRow(row: Record<string, unknown>, accountNames: ReadonlyMap<string, string>): LogItem {
  const payload = asPayload(row.payload);
  const mst = text(payload.mst) || text(row.tax_code);
  const actor = typeof row.actor_username === 'string' && row.actor_username.length > 0 ? row.actor_username : null;
  return {
    id: `mst:${String(row.id)}`,
    at: toIso(row.occurred_at),
    actor,
    actorName: resolveActorName(actor, accountNames),
    area: 'mst',
    areaLabel: 'Gán MST',
    summary: summaryFor(text(row.event_type), mst, payload),
    subject: mst ? { label: `MST ${mst}`, href: `?tab=mst-hq&q=${encodeURIComponent(mst)}` } : null,
  };
}

export function createMstSource(pool: Queryable): LogSource {
  return {
    id: 'mst',
    areas: ['mst'],
    async fetchPage({ before, limit, filters }) {
      const parts: SqlParts = { where: [], params: [] };
      cursorCondition(parts, 'mst', 'occurred_at', before);
      applyCommonSqlFilters(parts, { at: 'occurred_at', actor: 'actor_username', qColumns: ['actor_username', 'tax_code', 'payload::text'] }, filters);
      parts.params.push(limit);
      const whereSql = parts.where.length > 0 ? `WHERE ${parts.where.join(' AND ')}` : '';
      const sql = `
        SELECT id, assignment_id, tax_code, event_type, payload, actor_username, occurred_at
        FROM mst_assignment_events
        ${whereSql}
        ORDER BY occurred_at DESC, id::text COLLATE "C" DESC
        LIMIT $${parts.params.length}
      `;
      const result = await pool.query(sql, parts.params);
      const accountNames = filters.accountNames ?? new Map<string, string>();
      return result.rows.map((row) => mapMstRow(row, accountNames));
    },
  };
}
