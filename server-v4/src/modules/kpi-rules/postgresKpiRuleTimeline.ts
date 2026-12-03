import { normalizeRuleTimeline } from '../../../../packages/domain/src/ruleTimeline.js';
import type { PgTransactionClient } from '../../persistence/postgresTransaction.js';
import type { RuleTimelineEntry, StoredRuleSet } from './kpiRulesStore.js';

// Bảng do migration 019 tạo. Chỉ đọc các mốc đang hiệu lực; mốc đã bị thay vẫn nằm trong bảng
// nhưng không còn ảnh hưởng tới việc chọn quy tắc.
export const READ_RULE_TIMELINE_SQL =
  'SELECT id::text AS id, effective_from, rule_key, rule_version, rule_name, snapshot, action, actor_username, saved_at ' +
  'FROM kpi_rule_timeline WHERE superseded_at IS NULL';

export const SUPERSEDE_RULE_TIMELINE_SQL = 'UPDATE kpi_rule_timeline SET superseded_at = NOW() WHERE id = ANY($1::bigint[])';

// Câu UPDATE đóng các mốc bị thay phải chạy trước: chỉ mục unique của migration 019 từ chối INSERT
// nếu một mốc cùng ngày bắt đầu vẫn còn hiệu lực.
export const INSERT_RULE_TIMELINE_SQL =
  'INSERT INTO kpi_rule_timeline (effective_from, rule_key, rule_version, rule_name, snapshot, action, actor_username) ' +
  'VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)';

export type RuleTimelineRow = {
  id?: unknown;
  effective_from?: unknown;
  rule_key?: unknown;
  rule_version?: unknown;
  rule_name?: unknown;
  snapshot?: unknown;
  action?: unknown;
  actor_username?: unknown;
  saved_at?: unknown;
};

/** Đọc các mốc đang hiệu lực và chuẩn hoá qua module dùng chung (T1): cùng một thứ tự với trình duyệt. */
export async function readTimelineEntries(client: PgTransactionClient): Promise<RuleTimelineEntry[]> {
  const result = await client.query<RuleTimelineRow>(READ_RULE_TIMELINE_SQL);
  return normalizeRuleTimeline((result.rows ?? []).map(toRuleTimelineEntry));
}

export function toRuleTimelineEntry(row: RuleTimelineRow): RuleTimelineEntry {
  return {
    id: `${row.id ?? ''}`,
    effectiveFrom: toYmd(row.effective_from),
    ruleSetId: `${row.rule_key ?? ''}`,
    ruleVersion: Number(row.rule_version) || 0,
    ruleName: `${row.rule_name ?? ''}`,
    action: `${row.action ?? ''}`,
    actor: `${row.actor_username ?? ''}`,
    savedAt: toIsoString(row.saved_at),
    rules: parseSnapshot(row.snapshot) as Record<string, unknown>,
  };
}

// Cột DATE của pg về dạng Date ở nửa đêm giờ địa phương: lấy năm/tháng/ngày địa phương,
// không dùng toISOString() (sẽ lùi một ngày ở múi giờ dương).
export function toYmd(value: unknown): string | null {
  if (value == null || value === '') {
    return null;
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return null;
    }
    const year = value.getFullYear();
    const month = `${value.getMonth() + 1}`.padStart(2, '0');
    const day = `${value.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  const raw = `${value}`.trim();
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : null;
}

export function parseSnapshot(value: unknown): StoredRuleSet {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as StoredRuleSet;
  }
  try {
    return JSON.parse(`${value ?? ''}`) as StoredRuleSet;
  } catch {
    return { id: '', name: '' };
  }
}

export function toIsoString(value: unknown): string {
  const parsed = value instanceof Date ? value : new Date(`${value ?? ''}`);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
}
