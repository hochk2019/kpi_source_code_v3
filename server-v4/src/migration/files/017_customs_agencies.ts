/**
 * Migration 017: customs agency catalog.
 * Seeds the catalog from existing binding-agent names without changing bindings.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE TABLE IF NOT EXISTS customs_agencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_code TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL DEFAULT '',
  short_name TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL,
  label_normalized TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT 'system'
);

CREATE TRIGGER trg_customs_agencies_updated_at
  BEFORE UPDATE ON customs_agencies
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE UNIQUE INDEX IF NOT EXISTS idx_customs_agencies_label
  ON customs_agencies(label_normalized);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customs_agencies_tax_code
  ON customs_agencies(tax_code) WHERE tax_code <> '';

INSERT INTO customs_agencies (short_name, label, label_normalized)
SELECT MIN(agent_name), MIN(agent_name), agent_name_normalized
FROM tax_code_agency_binding_agents
WHERE agent_name_normalized <> ''
GROUP BY agent_name_normalized
ON CONFLICT (label_normalized) DO NOTHING;
`;

const down = `
DROP TRIGGER IF EXISTS trg_customs_agencies_updated_at ON customs_agencies;
DROP TABLE IF EXISTS customs_agencies;
`;

export const migration017: MigrationFile = {
  version: 17,
  name: 'customs_agencies',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
