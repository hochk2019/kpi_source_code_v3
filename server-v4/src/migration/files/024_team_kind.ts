/**
 * Migration 024: team kind (spec team-roster-manager-dates, design 3.1).
 * Adds teams.kind distinguishing ordinary teams ('team') from the management group
 * ('management'). Existing rows keep the default 'team', so the migration is a no-op
 * for current data. Every statement can be run again safely.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE teams ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'team';
ALTER TABLE teams DROP CONSTRAINT IF EXISTS teams_kind_check;
ALTER TABLE teams ADD CONSTRAINT teams_kind_check CHECK (kind IN ('team', 'management'));
`;

const down = `
ALTER TABLE teams DROP CONSTRAINT IF EXISTS teams_kind_check;
ALTER TABLE teams DROP COLUMN IF EXISTS kind;
`;

export const migration024: MigrationFile = {
  version: 24,
  name: 'team_kind',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
