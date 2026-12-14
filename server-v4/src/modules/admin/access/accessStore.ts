/**
 * Access store (design 7.4/7.5, spec admin-area-upgrade) — SQL reads for the
 * access page: machines with today's hits, today's distinct ips, failed login
 * count, new machine count, and the login history page. The forwarding check
 * inputs and day boundaries follow Asia/Ho_Chi_Minh.
 */

import { vietnamYmd } from '../../../../../packages/domain/src/ruleTimeline.js';

type QueryablePool = {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

const MACHINES_SQL =
  'SELECT m.ip, m.machine_name, m.label, m.first_seen_at, m.last_seen_at, ' +
  'm.last_username, m.user_agent, m.blocked, m.blocked_at, m.blocked_by, ' +
  'COALESCE(d.hits, 0)::int AS hits_today ' +
  'FROM access_machines m ' +
  'LEFT JOIN access_daily d ON d.ip = m.ip AND d.day = $1::date ' +
  'ORDER BY m.last_seen_at DESC ' +
  'LIMIT 500';

const TODAY_IPS_SQL = 'SELECT DISTINCT ip FROM access_daily WHERE day = $1::date';

const FAILED_LOGINS_TODAY_SQL =
  "SELECT count(*)::int AS c FROM system_events " +
  "WHERE area = 'auth' AND action = 'login.failed' AND occurred_at >= $1::timestamptz";

const NEW_MACHINES_SQL =
  'SELECT count(*)::int AS c FROM access_machines WHERE first_seen_at >= $1::timestamptz';

const LOGINS_SQL =
  'SELECT id, occurred_at, actor_username, subject, action, summary, ip, machine_name, user_agent ' +
  'FROM system_events ' +
  "WHERE area = 'auth' AND action IN ('login.ok', 'login.failed', 'login.locked', 'logout') " +
  'AND (occurred_at, id) < ($1::timestamptz, $2::bigint) ' +
  'ORDER BY occurred_at DESC, id DESC ' +
  'LIMIT $3';

const MACHINE_LABELS_SQL = 'SELECT ip, label FROM access_machines WHERE label IS NOT NULL';

export function vietnamTodayYmd(now: number): string {
  return vietnamYmd(new Date(now));
}

/** Midnight of the Vietnam day containing `now`, as epoch ms (UTC+7, no DST). */
export function vietnamMidnightMs(now: number): number {
  const [year, month, day] = vietnamTodayYmd(now).split('-').map(Number);
  return Date.UTC(year, month - 1, day) - 7 * 3_600_000;
}

export function toIsoOrNull(value: unknown): string | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
  }
  return null;
}

export type MachineRow = {
  ip: string;
  machine_name: string | null;
  label: string | null;
  first_seen_at: unknown;
  last_seen_at: unknown;
  last_username: string | null;
  user_agent: string | null;
  blocked: boolean;
  hits_today: number;
};

export type LoginEventRow = {
  id: number;
  occurred_at: unknown;
  actor_username: string | null;
  subject: string | null;
  action: string;
  ip: string | null;
  machine_name: string | null;
  user_agent: string | null;
};

export type AccessStore = {
  readMachines(now: number): Promise<MachineRow[]>;
  readTodayIps(now: number): Promise<string[]>;
  countFailedLoginsToday(now: number): Promise<number>;
  countNewMachines(now: number): Promise<number>;
  readMachineLabels(): Promise<Map<string, string>>;
  readLoginEvents(input: { beforeAt: string; beforeId: number; limit: number }): Promise<LoginEventRow[]>;
};

export function createAccessStore(pool: QueryablePool): AccessStore {
  return {
    async readMachines(now: number): Promise<MachineRow[]> {
      const result = await pool.query(MACHINES_SQL, [vietnamTodayYmd(now)]);
      return result.rows.map((row) => ({
        ip: `${row?.ip ?? ''}`,
        machine_name: typeof row?.machine_name === 'string' ? row.machine_name : null,
        label: typeof row?.label === 'string' ? row.label : null,
        first_seen_at: row?.first_seen_at ?? null,
        last_seen_at: row?.last_seen_at ?? null,
        last_username: typeof row?.last_username === 'string' ? row.last_username : null,
        user_agent: typeof row?.user_agent === 'string' ? row.user_agent : null,
        blocked: row?.blocked === true,
        hits_today: Number.isFinite(Number(row?.hits_today)) ? Number(row?.hits_today) : 0,
      }));
    },

    async readTodayIps(now: number): Promise<string[]> {
      const result = await pool.query(TODAY_IPS_SQL, [vietnamTodayYmd(now)]);
      return result.rows.map((row) => `${row?.ip ?? ''}`).filter(Boolean);
    },

    async countFailedLoginsToday(now: number): Promise<number> {
      const result = await pool.query(FAILED_LOGINS_TODAY_SQL, [
        new Date(vietnamMidnightMs(now)).toISOString(),
      ]);
      return Number(result.rows[0]?.c ?? 0) || 0;
    },

    async countNewMachines(now: number): Promise<number> {
      const result = await pool.query(NEW_MACHINES_SQL, [
        new Date(now - 24 * 3_600_000).toISOString(),
      ]);
      return Number(result.rows[0]?.c ?? 0) || 0;
    },

    async readMachineLabels(): Promise<Map<string, string>> {
      const result = await pool.query(MACHINE_LABELS_SQL);
      const labels = new Map<string, string>();
      for (const row of result.rows) {
        const ip = `${row?.ip ?? ''}`.trim();
        const label = typeof row?.label === 'string' ? row.label.trim() : '';
        if (ip && label) {
          labels.set(ip, label);
        }
      }
      return labels;
    },

    async readLoginEvents(input: {
      beforeAt: string;
      beforeId: number;
      limit: number;
    }): Promise<LoginEventRow[]> {
      const result = await pool.query(LOGINS_SQL, [input.beforeAt, input.beforeId, input.limit]);
      return result.rows.map((row) => ({
        id: Number(row?.id ?? 0) || 0,
        occurred_at: row?.occurred_at ?? null,
        actor_username: typeof row?.actor_username === 'string' ? row.actor_username : null,
        subject: typeof row?.subject === 'string' ? row.subject : null,
        action: `${row?.action ?? ''}`,
        ip: typeof row?.ip === 'string' ? row.ip : null,
        machine_name: typeof row?.machine_name === 'string' ? row.machine_name : null,
        user_agent: typeof row?.user_agent === 'string' ? row.user_agent : null,
      }));
    },
  };
}
