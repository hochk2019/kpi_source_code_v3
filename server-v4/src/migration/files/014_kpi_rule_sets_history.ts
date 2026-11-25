/**
 * Migration 014: stable rule-set key and a version history for KPI rule sets.
 * rule_key copies the id the UI uses (rules_jsonb->>'id'); the UUID id stays the internal row id.
 * kpi_rule_set_history has no FK to kpi_rule_sets on purpose: deleting a rule set keeps its history.
 * Two rows sharing rules_jsonb->>'id' make CREATE UNIQUE INDEX fail and the whole migration roll back
 * (no data lost); fix the duplicate and run it again.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE kpi_rule_sets ADD COLUMN IF NOT EXISTS rule_key TEXT NULL;
UPDATE kpi_rule_sets
   SET rule_key = COALESCE(NULLIF(rules_jsonb->>'id', ''), id::text)
 WHERE rule_key IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_kpi_rule_sets_rule_key ON kpi_rule_sets(rule_key);
CREATE TABLE IF NOT EXISTS kpi_rule_set_history (
  id BIGSERIAL PRIMARY KEY,
  rule_key TEXT NOT NULL,
  rule_version INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  snapshot JSONB NOT NULL,
  actor_username TEXT NOT NULL,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kpi_rule_set_history_saved_at
  ON kpi_rule_set_history(saved_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_kpi_rule_set_history_rule_key
  ON kpi_rule_set_history(rule_key, saved_at DESC);
`;

const down = `
DROP TABLE IF EXISTS kpi_rule_set_history;
DROP INDEX IF EXISTS uq_kpi_rule_sets_rule_key;
ALTER TABLE kpi_rule_sets DROP COLUMN IF EXISTS rule_key;
`;

export const migration014: MigrationFile = {
  version: 14,
  name: 'kpi_rule_sets_history',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};