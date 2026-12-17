/**
 * Migration 029: customs_channel on declarations (spec ecus-import-overhaul §10.1).
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE declarations ADD COLUMN IF NOT EXISTS customs_channel TEXT NOT NULL DEFAULT '';
`;

const down = `
ALTER TABLE declarations DROP COLUMN IF EXISTS customs_channel;
`;

export const migration029: MigrationFile = {
  version: 29,
  name: 'declaration_customs_channel',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};