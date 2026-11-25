/**
 * Migration 015: write path for MST assignments.
 * - Captured names (person_import_name, person_export_name, team_name): the name the user typed is kept even when
 *   it does not match a team-roster member, or after that member is removed. The UPDATEs copy the names currently
 *   shown through the joins, so reads return the same values as before.
 * - Unique key (tax_code, valid_during): two rows with the same MST and validity are rejected. Existing duplicates
 *   make the migration fail and roll back (no data lost); fix them and run it again.
 * - The ON DELETE CASCADE foreign key from mst_assignment_events is dropped so deleting an assignment row keeps its
 *   history (same approach as migration 012 for declaration_events); events carry tax_code instead.
 * - down keeps the columns (dropping them would lose typed names) and does not restore the foreign key (events of
 *   deleted rows would block it).
 * Every statement can be run again safely (IF EXISTS / IF NOT EXISTS / WHERE ... = '').
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS person_import_name TEXT NOT NULL DEFAULT '';
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS person_export_name TEXT NOT NULL DEFAULT '';
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS team_name TEXT NOT NULL DEFAULT '';
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS created_by_username TEXT NULL;
ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS updated_by_username TEXT NULL;
UPDATE mst_assignments ma SET person_import_name = tm.full_name
  FROM team_members tm WHERE tm.id = ma.import_member_id AND ma.person_import_name = '';
UPDATE mst_assignments ma SET person_export_name = tm.full_name
  FROM team_members tm WHERE tm.id = ma.export_member_id AND ma.person_export_name = '';
UPDATE mst_assignments ma SET team_name = t.name
  FROM teams t WHERE t.id = ma.team_id AND ma.team_name = '';
CREATE UNIQUE INDEX IF NOT EXISTS uq_mst_assignments_tax_code_valid_during
  ON mst_assignments(tax_code, valid_during);
ALTER TABLE mst_assignment_events DROP CONSTRAINT IF EXISTS mst_assignment_events_assignment_id_fkey;
ALTER TABLE mst_assignment_events ADD COLUMN IF NOT EXISTS tax_code TEXT NOT NULL DEFAULT '';
UPDATE mst_assignment_events e SET tax_code = ma.tax_code
  FROM mst_assignments ma WHERE ma.id = e.assignment_id AND e.tax_code = '';
CREATE INDEX IF NOT EXISTS idx_mst_assignment_events_occurred_at
  ON mst_assignment_events(occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_mst_assignment_events_tax_code
  ON mst_assignment_events(tax_code, occurred_at DESC);
`;

const down = `
DROP INDEX IF EXISTS idx_mst_assignment_events_tax_code;
DROP INDEX IF EXISTS idx_mst_assignment_events_occurred_at;
DROP INDEX IF EXISTS uq_mst_assignments_tax_code_valid_during;
`;

export const migration015: MigrationFile = {
  version: 15,
  name: 'mst_assignments_write_path',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};