import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE kpi_adjustments
  ADD COLUMN IF NOT EXISTS beneficiary_tax_code TEXT,
  ADD COLUMN IF NOT EXISTS beneficiary_name TEXT;
`.trim();

export const migration038: MigrationFile = {
  version: 38, name: 'slip_beneficiary', up,
  down: `
    ALTER TABLE kpi_adjustments
      DROP COLUMN IF EXISTS beneficiary_name,
      DROP COLUMN IF EXISTS beneficiary_tax_code;
  `.trim(),
  checksum: computeChecksum(up),
};
