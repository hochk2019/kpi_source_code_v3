import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

// Một vai trò theo MST, độc lập với giai đoạn phân công và quan hệ đại lý HQ.
const up = `
CREATE TABLE IF NOT EXISTS service_customers (
  tax_code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT NOT NULL
);
ALTER TABLE kpi_adjustments
  ADD COLUMN IF NOT EXISTS customer_id TEXT,
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS customer_tax_code TEXT,
  ADD COLUMN IF NOT EXISTS customer_kind TEXT,
  ADD COLUMN IF NOT EXISTS service_date DATE;
`;

const down = `
ALTER TABLE kpi_adjustments
  DROP COLUMN IF EXISTS customer_id,
  DROP COLUMN IF EXISTS customer_name,
  DROP COLUMN IF EXISTS customer_tax_code,
  DROP COLUMN IF EXISTS customer_kind,
  DROP COLUMN IF EXISTS service_date;
DROP TABLE IF EXISTS service_customers;
`;

export const migration035: MigrationFile = {
  version: 35,
  name: 'service_customers',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
