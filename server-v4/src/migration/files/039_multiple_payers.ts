import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE mst_commercial_roles
  ADD COLUMN IF NOT EXISTS additional_agencies JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS allow_direct BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE declarations ADD COLUMN IF NOT EXISTS payer_decision JSONB;
CREATE INDEX IF NOT EXISTS idx_declarations_pending_payer ON declarations (declared_at, id)
  WHERE deleted_at IS NULL AND payer_decision->>'state' = 'pending';
`.trim();

export const migration039: MigrationFile = {
  version: 39, name: 'multiple_payers', up, checksum: computeChecksum(up),
  down: `DROP INDEX IF EXISTS idx_declarations_pending_payer;
    ALTER TABLE declarations DROP COLUMN IF EXISTS payer_decision;
    ALTER TABLE mst_commercial_roles DROP COLUMN IF EXISTS additional_agencies, DROP COLUMN IF EXISTS allow_direct;`,
};
