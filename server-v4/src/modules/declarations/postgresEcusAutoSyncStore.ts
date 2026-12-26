import type { Pool } from 'pg';

import {
  AUTO_SYNC_STATE_STORAGE_KEY,
  normalizeAutoSyncState,
  type AutoSyncState,
} from './ecusAutoSyncState.js';

type PoolLike = Pick<Pool, 'query' | 'connect'>;

const READ_STATE_SQL = 'SELECT document FROM config_documents WHERE config_key = $1';

const UPSERT_STATE_SQL =
  'INSERT INTO config_documents (config_key, document, updated_at) ' +
  'VALUES ($1, $2::jsonb, NOW()) ' +
  'ON CONFLICT (config_key) DO UPDATE SET document = EXCLUDED.document, updated_at = NOW()';

const LOCK_SQL = "SELECT pg_try_advisory_lock(hashtext('kpi_ecus_auto_sync'))";
const UNLOCK_SQL = "SELECT pg_advisory_unlock(hashtext('kpi_ecus_auto_sync'))";

// Mọi tờ khai (kể cả đã xoá mềm) kê khai từ mốc này trở đi hoặc không có ngày kê khai (design 6.4).
const KNOWN_DECLARATIONS_SQL =
  'SELECT declaration_no FROM declarations WHERE declared_at >= $1::date OR declared_at IS NULL';

const HARD_DELETED_SQL =
  "SELECT declaration_id, COALESCE(NULLIF(payload->>'so_tk', ''), split_part(payload->>'key', '_', 1)) AS declaration_no " +
  "FROM declaration_events WHERE event_type = 'delete.hard'";

// Câu duy nhất của design 6.4: đánh dấu tờ khai XML về muộn, trả số lượng theo tháng.
const MARK_LATE_SQL = `WITH marked AS (
  UPDATE declarations SET late_arrival_at = NOW()
  WHERE late_arrival_at IS NULL AND deleted_at IS NULL AND declared_at IS NOT NULL
    AND created_at >= $1::timestamptz AND declared_at >= $3::date
    AND (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
        > ((date_trunc('month', declared_at) + INTERVAL '1 month - 1 day')::date + $2::int)
  RETURNING to_char(declared_at, 'YYYY-MM') AS month)
SELECT month, count(*)::int AS count FROM marked GROUP BY month ORDER BY month DESC`;

const DAY_MS = 24 * 60 * 60 * 1000;

function shiftIsoDate(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) {
    return isoDate;
  }
  return new Date(base.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

function digitsAfterDeclPrefix(value: unknown): string {
  const text = typeof value === 'string' ? value : '';
  const match = /^decl-(\d+)/u.exec(text);
  return match ? match[1] : '';
}

export type RunLockResult<T> = { ran: true; value: T } | { ran: false };

export class PostgresEcusAutoSyncStore {
  constructor(private readonly pool: PoolLike) {}

  async readState(): Promise<AutoSyncState> {
    const result = await this.pool.query(READ_STATE_SQL, [AUTO_SYNC_STATE_STORAGE_KEY]);
    return normalizeAutoSyncState(result.rows[0]?.document);
  }

  async writeState(state: AutoSyncState): Promise<void> {
    await this.pool.query(UPSERT_STATE_SQL, [AUTO_SYNC_STATE_STORAGE_KEY, JSON.stringify(state)]);
  }

  async withRunLock<T>(fn: () => Promise<T>): Promise<RunLockResult<T>> {
    const client = await this.pool.connect();
    try {
      const lockResult = await client.query(LOCK_SQL);
      const locked = Boolean((lockResult.rows[0] as Record<string, unknown> | undefined)?.pg_try_advisory_lock);
      if (!locked) {
        return { ran: false };
      }
      try {
        const value = await fn();
        return { ran: true, value };
      } finally {
        await client.query(UNLOCK_SQL).catch(() => {});
      }
    } finally {
      client.release();
    }
  }

  async readKnownNumbers(fromIsoDate: string): Promise<Set<string>> {
    const cutoff = shiftIsoDate(fromIsoDate, -31);
    const known = new Set<string>();

    const declarations = await this.pool.query(KNOWN_DECLARATIONS_SQL, [cutoff]);
    for (const row of declarations.rows as Array<{ declaration_no?: unknown }>) {
      const number = typeof row?.declaration_no === 'string' ? row.declaration_no.trim() : '';
      if (number) {
        known.add(number);
      }
    }

    const events = await this.pool.query(HARD_DELETED_SQL);
    for (const row of events.rows as Array<{ declaration_id?: unknown; declaration_no?: string }>) {
      const digits = row.declaration_no?.trim() || digitsAfterDeclPrefix(row?.declaration_id);
      if (digits) {
        known.add(digits);
      }
    }

    return known;
  }

  async markLateArrivals(input: {
    since: string;
    graceDays: number;
    trackingSince: string;
  }): Promise<Array<{ month: string; count: number }>> {
    const result = await this.pool.query(MARK_LATE_SQL, [input.since, input.graceDays, input.trackingSince]);
    const months: Array<{ month: string; count: number }> = [];
    for (const row of result.rows as Array<{ month?: unknown; count?: unknown }>) {
      if (typeof row?.month === 'string' && row.month) {
        const count = Number(row.count);
        months.push({ month: row.month, count: Number.isFinite(count) ? Math.floor(count) : 0 });
      }
    }
    return months;
  }
}
