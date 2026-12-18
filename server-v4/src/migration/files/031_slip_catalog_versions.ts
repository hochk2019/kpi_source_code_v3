/**
 * Migration 031: version history for slip type catalog (spec slip-type-catalog §2).
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE TABLE IF NOT EXISTS kpi_slip_catalog_versions (
  version INTEGER PRIMARY KEY,
  saved_at TIMESTAMPTZ NOT NULL,
  saved_by TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  changes JSONB NOT NULL,
  snapshot JSONB NOT NULL
);
`;

const down = `
DROP TABLE IF EXISTS kpi_slip_catalog_versions;
`;

export const migration031: MigrationFile = {
  version: 31,
  name: 'slip_catalog_versions',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};