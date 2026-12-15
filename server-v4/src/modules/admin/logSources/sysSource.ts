// admin-area-upgrade B2 (design 6.2): nguon sys — bang system_events do
// server-v4/src/modules/admin/systemEvents.ts ghi (A5, backup sau nay).
// Anh xa area goc sang admin area: auth/account -> accounts, backup -> backup,
// access -> access. Row auth/access an voi caller khong co accountManage (L10).

import type { LogItem } from '../logMerge.js';
import {
  applyCommonSqlFilters,
  cursorCondition,
  resolveActorName,
  type LogSource,
  type Queryable,
  type SqlParts,
} from './index.js';

const AREA_MAP: Record<string, { area: string; areaLabel: string }> = {
  auth: { area: 'accounts', areaLabel: 'Tài khoản' },
  account: { area: 'accounts', areaLabel: 'Tài khoản' },
  backup: { area: 'backup', areaLabel: 'Sao lưu' },
  access: { area: 'access', areaLabel: 'Truy cập' },
};

// Bo loc theo admin area khi route truyen ?area= (row-level, vi sys da vung).
const AREA_FILTER: Record<string, string> = {
  accounts: "area IN ('auth', 'account')",
  backup: "area = 'backup'",
  access: "area = 'access'",
};

function toIso(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date(String(value)).toISOString();
}

export function mapSysRow(row: Record<string, unknown>, accountNames: ReadonlyMap<string, string>): LogItem {
  const rawArea = typeof row.area === 'string' ? row.area : '';
  const mapped = AREA_MAP[rawArea] ?? { area: rawArea, areaLabel: rawArea };
  const actor = typeof row.actor_username === 'string' && row.actor_username.length > 0 ? row.actor_username : null;
  const subjectText = typeof row.subject === 'string' && row.subject.length > 0 ? row.subject : null;
  return {
    id: `sys:${String(row.id)}`,
    at: toIso(row.occurred_at),
    actor,
    actorName: resolveActorName(actor, accountNames),
    area: mapped.area,
    areaLabel: mapped.areaLabel,
    summary: typeof row.summary === 'string' ? row.summary : '',
    subject:
      rawArea === 'account' && subjectText
        ? { label: `Tài khoản ${subjectText}`, href: `?tab=admin&view=accounts&account=${encodeURIComponent(subjectText)}` }
        : null,
  };
}

export function createSysSource(pool: Queryable): LogSource {
  return {
    id: 'sys',
    areas: ['accounts', 'backup', 'access'],
    async fetchPage({ before, limit, filters }) {
      const parts: SqlParts = { where: [], params: [] };
      if (!filters.includeAuthAccess) {
        parts.where.push("area NOT IN ('auth', 'access')");
        // L10 (design 13.10): tom tat "Dang xuat {u} khoi may {may}" mang ten may/IP.
        parts.where.push("action <> 'session.revoked'");
      }
      if (filters.area && AREA_FILTER[filters.area]) {
        parts.where.push(AREA_FILTER[filters.area]);
      }
      cursorCondition(parts, 'sys', 'occurred_at', before);
      applyCommonSqlFilters(parts, { at: 'occurred_at', actor: 'actor_username', qColumns: ['actor_username', 'summary', 'payload::text'] }, filters);
      parts.params.push(limit);
      const whereSql = parts.where.length > 0 ? `WHERE ${parts.where.join(' AND ')}` : '';
      const sql = `
        SELECT id, occurred_at, area, action, actor_username, subject, summary, payload
        FROM system_events
        ${whereSql}
        ORDER BY occurred_at DESC, id::text COLLATE "C" DESC
        LIMIT $${parts.params.length}
      `;
      const result = await pool.query(sql, parts.params);
      const accountNames = filters.accountNames ?? new Map<string, string>();
      return result.rows.map((row) => mapSysRow(row, accountNames));
    },
  };
}
