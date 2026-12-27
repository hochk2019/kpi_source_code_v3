import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE TABLE IF NOT EXISTS operator_signal_ack (
  signal_id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('later','support')),
  until_day DATE,
  actor TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE declaration_operator_decisions ADD COLUMN IF NOT EXISTS review_meta JSONB;
CREATE INDEX IF NOT EXISTS idx_decl_manual_operator ON declaration_events (declaration_id)
  WHERE event_type IN ('manual_patch', 'bulk_patch', 'operator_review', 'operator_decision');
`.trim();

const down = `
DROP INDEX IF EXISTS idx_decl_manual_operator;
ALTER TABLE declaration_operator_decisions DROP COLUMN IF EXISTS review_meta;
DROP TABLE IF EXISTS operator_signal_ack;
`.trim();

export const migration036: MigrationFile = {
  version: 36, name: 'operator_review', up, down, checksum: computeChecksum(up),
};
