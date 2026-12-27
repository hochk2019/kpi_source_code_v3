// admin-area-upgrade B2 (design 6.2): nguon decl — bang declaration_events.
// {so} = phan cua payload.key truoc dau '_' cuoi cung, hoac payload.so_tk;
// operator_auto/operator_decision khong co key trong payload nen join
// declarations qua declaration_id de lay declaration_no.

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

/** {so} theo design: phan truoc dau '_' cuoi cua payload.key, hoac payload.so_tk. */
export function declarationNumber(payload: Record<string, unknown>, joinedNo: string): string {
  const key = text(payload.key);
  if (key) {
    const separator = key.lastIndexOf('_');
    const cut = separator > 0 ? key.slice(0, separator) : key;
    if (cut) {
      return cut;
    }
  }
  return text(payload.so_tk) || joinedNo;
}

function summaryFor(eventType: string, so: string, payload: Record<string, unknown>): string {
  switch (eventType) {
    case 'manual_patch':
      return `Sửa tay tờ khai ${so}`;
    case 'delete.soft':
      return `Xóa tờ khai ${so}`;
    case 'delete.hard':
      return `Xóa vĩnh viễn tờ khai ${so}`;
    case 'restore':
      return `Khôi phục tờ khai ${so}`;
    case 'mst_reapply':
      return `Áp dụng lại gán MST cho tờ khai ${so}`;
    case 'operator_auto':
      return `Tự chuyển tờ khai cho ${text(payload.afterStaff)} theo người khai ECUS`;
    case 'operator_decision':
      return `Chốt người phụ trách tờ khai: ${text(payload.afterStaff)}`;
    case 'operator_review':
      if (payload.source === 'undo') return `Hoàn tác xử lý lệch tờ khai ${so}`;
      return `${payload.source === 'auto' ? 'Tự xử lý' : 'Xác nhận'} người làm tờ khai ${so}. KPI tính cho ${text(payload.afterStaff)}`;
    default:
      return 'Thay đổi tờ khai';
  }
}

export function mapDeclRow(row: Record<string, unknown>, accountNames: ReadonlyMap<string, string>): LogItem {
  const payload = asPayload(row.payload);
  const eventType = text(row.event_type);
  const so = declarationNumber(payload, text(row.declaration_no));
  const actor = typeof row.actor_username === 'string' && row.actor_username.length > 0 ? row.actor_username : null;
  return {
    id: `decl:${String(row.id)}`,
    at: toIso(row.occurred_at),
    actor,
    actorName: resolveActorName(actor, accountNames),
    area: 'declarations',
    areaLabel: 'Tờ khai',
    summary: summaryFor(eventType, so, payload),
    subject: so
      ? {
          label: `Tờ khai ${so}`,
          href: eventType === 'delete.hard' ? null : `?tab=import&importTab=list&range=all&q=${encodeURIComponent(so)}`,
        }
      : null,
  };
}

export function createDeclSource(pool: Queryable): LogSource {
  return {
    id: 'decl',
    areas: ['declarations'],
    async fetchPage({ before, limit, filters }) {
      const parts: SqlParts = { where: [], params: [] };
      cursorCondition(parts, 'decl', 'e.occurred_at', before, 'e.id');
      applyCommonSqlFilters(parts, { at: 'e.occurred_at', actor: 'e.actor_username', qColumns: ['e.actor_username', 'e.payload::text'] }, filters);
      parts.params.push(limit);
      const whereSql = parts.where.length > 0 ? `WHERE ${parts.where.join(' AND ')}` : '';
      const sql = `
        SELECT e.id, e.declaration_id, e.event_type, e.payload, e.actor_username, e.occurred_at,
               d.declaration_no
        FROM declaration_events e
        LEFT JOIN declarations d ON d.id = e.declaration_id
        ${whereSql}
        ORDER BY e.occurred_at DESC, e.id::text COLLATE "C" DESC
        LIMIT $${parts.params.length}
      `;
      const result = await pool.query(sql, parts.params);
      const accountNames = filters.accountNames ?? new Map<string, string>();
      return result.rows.map((row) => mapDeclRow(row, accountNames));
    },
  };
}
