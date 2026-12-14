// admin-area-upgrade B2 (design 6.2): nguon job — bang import_jobs,
// chi cac row status completed/failed. Thoi gian: finished_at else updated_at.
// imported/updated lay tu result_jsonb.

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

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function counter(result: Record<string, unknown>, key: string): number {
  const value = result[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function mapJobRow(row: Record<string, unknown>, accountNames: ReadonlyMap<string, string>): LogItem {
  const isFile = text(row.source) === 'file';
  const fileName = text(row.file_name);
  const failed = text(row.status) === 'failed';
  const result = asObject(row.result_jsonb);
  const imported = counter(result, 'imported');
  const updated = counter(result, 'updated');
  let summary: string;
  if (failed) {
    summary = isFile ? `Nhập file ${fileName} lỗi` : 'Đồng bộ ECUS lỗi';
  } else if (isFile) {
    summary = `Nhập file ${fileName}: thêm ${imported}, cập nhật ${updated}`;
  } else {
    summary = `Đồng bộ ECUS: thêm ${imported}, cập nhật ${updated}`;
  }
  const actor = typeof row.actor === 'string' && row.actor.length > 0 ? row.actor : null;
  return {
    id: `job:${String(row.id)}`,
    at: toIso(row.finished_at ?? row.updated_at),
    actor,
    actorName: resolveActorName(actor, accountNames),
    area: 'import',
    areaLabel: 'Nhập dữ liệu',
    summary,
    subject: { label: 'Lịch sử nhập', href: '?tab=import&importTab=history' },
  };
}

export function createJobSource(pool: Queryable): LogSource {
  return {
    id: 'job',
    areas: ['import'],
    async fetchPage({ before, limit, filters }) {
      const parts: SqlParts = { where: ["status IN ('completed', 'failed')"], params: [] };
      cursorCondition(parts, 'job', 'COALESCE(finished_at, updated_at)', before);
      applyCommonSqlFilters(
        parts,
        { at: 'COALESCE(finished_at, updated_at)', actor: 'actor', qColumns: ['actor', 'file_name', 'result_jsonb::text', 'error_jsonb::text'] },
        filters,
      );
      parts.params.push(limit);
      const sql = `
        SELECT id, status, actor, source, file_name, range_from, range_to,
               started_at, finished_at, updated_at, result_jsonb, error_jsonb
        FROM import_jobs
        WHERE ${parts.where.join(' AND ')}
        ORDER BY COALESCE(finished_at, updated_at) DESC, id::text COLLATE "C" DESC
        LIMIT $${parts.params.length}
      `;
      const result = await pool.query(sql, parts.params);
      const accountNames = filters.accountNames ?? new Map<string, string>();
      return result.rows.map((row) => mapJobRow(row, accountNames));
    },
  };
}
