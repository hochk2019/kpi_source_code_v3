/**
 * Migration 013: soft delete for KPI adjustments.
 * Deleting an adjustment keeps the row (who deleted it and when) and hides it from lists,
 * KPI totals and reports. Read paths filter on deleted_at IS NULL, hence the partial index.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE kpi_adjustments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;
ALTER TABLE kpi_adjustments ADD COLUMN IF NOT EXISTS deleted_by_account_id TEXT NULL;
CREATE INDEX IF NOT EXISTS idx_kpi_adjustments_active_month_status
  ON kpi_adjustments(month_start, status) WHERE deleted_at IS NULL;
`;

// The two columns are kept on purpose: dropping them would bring deleted adjustments back
// into lists and KPI totals. List them first when rolling the code back:
// SELECT id, deleted_by_account_id, deleted_at FROM kpi_adjustments WHERE deleted_at IS NOT NULL;
const down = `
DROP INDEX IF EXISTS idx_kpi_adjustments_active_month_status;
`;

export const migration013: MigrationFile = {
  version: 13,
  name: 'kpi_adjustments_soft_delete',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};