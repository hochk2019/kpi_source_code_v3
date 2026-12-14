/**
 * Migration 028: admin area — auth account/session columns for sign-in and access
 * monitoring (design 4.1), the system_events log table (design 6.1), the access
 * tracking tables (design 7.2), and the one-time clean-up of stored permission
 * overrides (design 3.2): the keys whose meaning changes or that are gone are
 * removed from every override so that, after deploy, accountManage, dataHealthManage,
 * dataOverride and reportsSchedule are true exactly for the accounts with role admin
 * — the same people who hold those powers today. PostgreSQL only: the SQLite
 * fallback never runs migrations, so it gets no such clean-up (development mode).
 * Every statement is idempotent and can be run again safely.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ NULL;
ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS failed_login_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ NULL;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS last_seen_at BIGINT NULL;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS ip TEXT NULL;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS machine_name TEXT NULL;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS user_agent TEXT NULL;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS view_as_by TEXT NULL;

UPDATE auth_accounts
SET permissions_override = permissions_override
  - 'accountManage' - 'dataHealthManage' - 'aiAssistUse' - 'aiAssistManage' - 'notificationView'
WHERE permissions_override ?| ARRAY['accountManage','dataHealthManage','aiAssistUse','aiAssistManage','notificationView'];

CREATE TABLE IF NOT EXISTS system_events (
  id BIGSERIAL PRIMARY KEY,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  area TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_username TEXT NULL,
  subject TEXT NULL,
  summary TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip TEXT NULL, machine_name TEXT NULL, user_agent TEXT NULL
);
CREATE INDEX IF NOT EXISTS idx_system_events_occurred_at ON system_events (occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_system_events_area ON system_events (area, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_events_actor ON system_events (actor_username, occurred_at DESC);

CREATE TABLE IF NOT EXISTS access_machines (
  ip TEXT PRIMARY KEY, machine_name TEXT NULL, label TEXT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_username TEXT NULL, user_agent TEXT NULL,
  blocked BOOLEAN NOT NULL DEFAULT FALSE, blocked_at TIMESTAMPTZ NULL, blocked_by TEXT NULL );
CREATE TABLE IF NOT EXISTS access_daily (
  day DATE NOT NULL, ip TEXT NOT NULL, hits INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ip) );
`;

const down = `
DROP TABLE IF EXISTS system_events;
DROP TABLE IF EXISTS access_machines;
DROP TABLE IF EXISTS access_daily;

ALTER TABLE auth_sessions DROP COLUMN IF EXISTS view_as_by;
ALTER TABLE auth_sessions DROP COLUMN IF EXISTS user_agent;
ALTER TABLE auth_sessions DROP COLUMN IF EXISTS machine_name;
ALTER TABLE auth_sessions DROP COLUMN IF EXISTS ip;
ALTER TABLE auth_sessions DROP COLUMN IF EXISTS last_seen_at;
ALTER TABLE auth_accounts DROP COLUMN IF EXISTS locked_until;
ALTER TABLE auth_accounts DROP COLUMN IF EXISTS failed_login_count;
ALTER TABLE auth_accounts DROP COLUMN IF EXISTS last_login_at;
ALTER TABLE auth_accounts DROP COLUMN IF EXISTS must_change_password;
`;

export const migration028: MigrationFile = {
  version: 28,
  name: 'admin_area',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
