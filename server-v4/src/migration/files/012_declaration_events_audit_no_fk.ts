/**
 * Migration 012: let declaration_events outlive its declaration.
 * Hard delete removes the declarations row and then records a `delete.hard` audit event.
 * The FK from migration 010 (ON DELETE CASCADE) rejects that insert (23503), so the audit
 * trail would be impossible. Drop the FK; events are keyed by declaration_id text only.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE declaration_events DROP CONSTRAINT IF EXISTS declaration_events_declaration_id_fkey;
`;

const down = `
DELETE FROM declaration_events
  WHERE declaration_id NOT IN (SELECT id FROM declarations);
ALTER TABLE declaration_events
  ADD CONSTRAINT declaration_events_declaration_id_fkey
  FOREIGN KEY (declaration_id) REFERENCES declarations(id) ON DELETE CASCADE;
`;

export const migration012: MigrationFile = {
  version: 12,
  name: 'declaration_events_audit_no_fk',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
