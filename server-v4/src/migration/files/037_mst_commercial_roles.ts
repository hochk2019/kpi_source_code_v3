import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE TABLE IF NOT EXISTS mst_commercial_roles (
  revision BIGINT NOT NULL CHECK (revision > 0),
  tax_code TEXT NOT NULL CHECK (tax_code ~ '^([0-9]{10}|[0-9]{12}|[0-9]{13})$' AND tax_code <> '9999999999998'),
  role TEXT NOT NULL CHECK (role IN ('direct', 'via_agency', 'agency')),
  agency_tax_code TEXT,
  agency_name TEXT,
  opens_declarations BOOLEAN NOT NULL,
  handles_services BOOLEAN NOT NULL,
  effective_from DATE NOT NULL,
  changed_by TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tax_code, revision),
  CHECK (opens_declarations OR handles_services),
  CHECK (
    (role = 'via_agency' AND agency_tax_code IS NOT NULL AND agency_tax_code <> tax_code AND agency_name IS NOT NULL)
    OR (role <> 'via_agency' AND agency_tax_code IS NULL AND agency_name IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_mst_commercial_roles_period
  ON mst_commercial_roles (tax_code, effective_from DESC, revision DESC);
`.trim();

export const migration037: MigrationFile = {
  version: 37, name: 'mst_commercial_roles', up,
  down: 'DROP TABLE IF EXISTS mst_commercial_roles;',
  checksum: computeChecksum(up),
};
