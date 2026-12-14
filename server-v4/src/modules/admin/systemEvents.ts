/**
 * System event writer (design 6.1). One row per event in `system_events` —
 * sign-in, account, backup and access events written by routers across the
 * server. Routers receive the writer as an optional port: when it is absent
 * they simply skip recording. `record` never throws: a failing write must not
 * break the user-facing action it only observes, so failures are logged with
 * `console.error` and swallowed.
 *
 * Never write secrets here: no password, temporary password, session token or
 * password hash column exists in this table, and callers must keep them out of
 * `payload` too.
 */

type QueryablePool = {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[] }>;
};

export type SystemEventInput = {
  area: string;
  action: string;
  actor?: string | null;
  subject?: string | null;
  summary: string;
  payload?: Record<string, unknown>;
  ip?: string | null;
  machineName?: string | null;
  userAgent?: string | null;
};

export type SystemEventWriter = {
  record(event: SystemEventInput): Promise<void>;
};

const INSERT_SYSTEM_EVENT_SQL =
  'INSERT INTO system_events ' +
  '(area, action, actor_username, subject, summary, payload, ip, machine_name, user_agent) ' +
  'VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)';

function normalizeNullableText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, maxLength);
}

export function createSystemEventWriter(pool: QueryablePool): SystemEventWriter {
  return {
    async record(event: SystemEventInput): Promise<void> {
      try {
        await pool.query(INSERT_SYSTEM_EVENT_SQL, [
          normalizeNullableText(event.area, 64) ?? '',
          normalizeNullableText(event.action, 128) ?? '',
          normalizeNullableText(event.actor, 256),
          normalizeNullableText(event.subject, 512),
          normalizeNullableText(event.summary, 1024) ?? '',
          JSON.stringify(event.payload ?? {}),
          normalizeNullableText(event.ip, 128),
          normalizeNullableText(event.machineName, 256),
          normalizeNullableText(event.userAgent, 512),
        ]);
      } catch (error) {
        console.error('[systemEvents] failed to record event', error);
      }
    },
  };
}
