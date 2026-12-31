import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE TABLE IF NOT EXISTS declaration_pending (
  declaration_no text NOT NULL,
  tax_code text NOT NULL,
  branch_code text NOT NULL,
  source text NOT NULL CHECK (source IN ('ecus', 'file')),
  detail jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (declaration_no, tax_code, branch_code, source)
);
DROP TRIGGER IF EXISTS trg_declaration_pending_updated_at ON declaration_pending;
CREATE TRIGGER trg_declaration_pending_updated_at
  BEFORE UPDATE ON declaration_pending
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();`.trim();

export const migration041: MigrationFile = {
  version: 41, name: 'declaration_pending', up, checksum: computeChecksum(up),
  down: 'DROP TABLE IF EXISTS declaration_pending;',
};
