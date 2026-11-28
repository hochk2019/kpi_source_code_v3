/**
 * Migration 016: MST assignment periods.
 * - origin marks rows typed by hand ('manual', the default for every existing row) or created by an import.
 * - The deferred constraint trigger rejects overlapping validity periods for the same MST at commit time.
 * - down keeps the column (dropping it would lose the origin of imported rows).
 * Every statement can be run again safely (IF NOT EXISTS / CREATE OR REPLACE / DROP ... IF EXISTS).
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'manual';

CREATE OR REPLACE FUNCTION mst_assignments_reject_overlap()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.tax_code = OLD.tax_code AND NEW.valid_during = OLD.valid_during THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM mst_assignments s WHERE s.id = NEW.id AND s.valid_during = NEW.valid_during
  ) THEN
    RETURN NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM mst_assignments o
    WHERE o.tax_code = NEW.tax_code AND o.id <> NEW.id AND o.valid_during && NEW.valid_during
  ) THEN
    RAISE EXCEPTION 'mst_period_overlap %', NEW.tax_code USING ERRCODE = '23P01';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_mst_assignments_no_overlap ON mst_assignments;
CREATE CONSTRAINT TRIGGER trg_mst_assignments_no_overlap
  AFTER INSERT OR UPDATE OF tax_code, valid_during ON mst_assignments
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION mst_assignments_reject_overlap();
`;

const down = `
DROP TRIGGER IF EXISTS trg_mst_assignments_no_overlap ON mst_assignments;
DROP FUNCTION IF EXISTS mst_assignments_reject_overlap();
`;

export const migration016: MigrationFile = {
  version: 16,
  name: 'mst_assignment_periods',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
