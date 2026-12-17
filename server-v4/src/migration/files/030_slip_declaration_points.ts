/**
 * Migration 030: declaration_points on kpi_adjustments (spec ecus-import-overhaul §11.2).
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE kpi_adjustments ADD COLUMN IF NOT EXISTS declaration_points NUMERIC(12,2) NULL;
`;

const down = `
ALTER TABLE kpi_adjustments DROP COLUMN IF EXISTS declaration_points;
`;

export const migration030: MigrationFile = {
  version: 30,
  name: 'slip_declaration_points',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};