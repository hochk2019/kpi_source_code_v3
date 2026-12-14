// admin-area-upgrade B2 (design 6.2): nguon team — bang team_events.
// Payload keys that tu writer teamRosterPlan.ts/postgresTeamCommandsStore.ts:
// member_*: memberId, name, teamName/fromTeam/toTeam; lead_changed: teamId, teamName, from, to;
// team_created/removed: teamId, name.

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

function summaryFor(eventType: string, payload: Record<string, unknown>): string {
  const name = text(payload.name);
  const teamName = text(payload.teamName);
  switch (eventType) {
    case 'member_added':
      return `Thêm ${name} vào ${teamName}`;
    case 'member_moved':
      return `Chuyển ${name} từ ${text(payload.fromTeam)} sang ${text(payload.toTeam)}`;
    case 'member_left':
      return `Cho ${name} nghỉ`;
    case 'member_removed':
      return `Xóa ${name} khỏi ${teamName}`;
    case 'member_updated':
      return `Sửa thông tin ${name}`;
    case 'lead_changed':
      return `Đổi trưởng tổ ${teamName}`;
    case 'team_created':
      return `Tạo tổ ${name}`;
    case 'team_removed':
      return `Xóa tổ ${name}`;
    default:
      return 'Thay đổi tổ đội';
  }
}

export function mapTeamRow(row: Record<string, unknown>, accountNames: ReadonlyMap<string, string>): LogItem {
  const payload = asPayload(row.payload);
  const eventType = text(row.event_type);
  const actor = typeof row.actor_username === 'string' && row.actor_username.length > 0 ? row.actor_username : null;
  const subjectName = eventType.startsWith('member_') ? text(payload.name) : text(payload.teamName) || text(payload.name);
  return {
    id: `team:${String(row.id)}`,
    at: toIso(row.occurred_at),
    actor,
    actorName: resolveActorName(actor, accountNames),
    area: 'teams',
    areaLabel: 'Tổ đội',
    summary: summaryFor(eventType, payload),
    subject: subjectName ? { label: subjectName, href: '?tab=teams' } : null,
  };
}

export function createTeamSource(pool: Queryable): LogSource {
  return {
    id: 'team',
    areas: ['teams'],
    async fetchPage({ before, limit, filters }) {
      const parts: SqlParts = { where: [], params: [] };
      cursorCondition(parts, 'team', 'occurred_at', before);
      applyCommonSqlFilters(parts, { at: 'occurred_at', actor: 'actor_username', qColumns: ['actor_username', 'payload::text'] }, filters);
      parts.params.push(limit);
      const whereSql = parts.where.length > 0 ? `WHERE ${parts.where.join(' AND ')}` : '';
      const sql = `
        SELECT id, event_type, payload, actor_username, occurred_at
        FROM team_events
        ${whereSql}
        ORDER BY occurred_at DESC, id::text COLLATE "C" DESC
        LIMIT $${parts.params.length}
      `;
      const result = await pool.query(sql, parts.params);
      const accountNames = filters.accountNames ?? new Map<string, string>();
      return result.rows.map((row) => mapTeamRow(row, accountNames));
    },
  };
}
