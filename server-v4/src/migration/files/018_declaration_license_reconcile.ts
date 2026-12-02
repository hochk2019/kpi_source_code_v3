/**
 * Migration 018: licence reconcile stamp on declarations.
 * - license_reconciled_at marks when the row was last reconciled (NULL until the first reconcile).
 * - license_rule_stamp records `${ruleSetId}@${updatedAt}` of the rule set the row was reconciled
 *   with, or 'manual' when the stored exclusions were written by hand.
 * - No existing row is changed: both columns stay NULL until a reconcile writes them.
 * Every statement can be run again safely (IF NOT EXISTS / DROP ... IF EXISTS).
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE declarations ADD COLUMN IF NOT EXISTS license_reconciled_at TIMESTAMPTZ NULL;
ALTER TABLE declarations ADD COLUMN IF NOT EXISTS license_rule_stamp TEXT NULL;
CREATE INDEX IF NOT EXISTS idx_declarations_license_rule_stamp
  ON declarations (license_rule_stamp) WHERE deleted_at IS NULL;
`;

const down = `
DROP INDEX IF EXISTS idx_declarations_license_rule_stamp;
ALTER TABLE declarations DROP COLUMN IF EXISTS license_rule_stamp;
ALTER TABLE declarations DROP COLUMN IF EXISTS license_reconciled_at;
`;

export const migration018: MigrationFile = {
  version: 18,
  name: 'declaration_license_reconcile',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
