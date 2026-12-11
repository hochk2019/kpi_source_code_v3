/**
 * Migration 025: customs offices (spec hq-office-stats, design 2.1/2.2).
 * Adds customs_office_code/customs_office_name to declarations (empty for existing rows —
 * no backfill, offices fill in from new imports/syncs) and creates hq_office_catalog mapping
 * office codes to curated display names. Seed rows are verified against the public Tổng cục
 * Hải quan office directory (Quyết định 10/QĐ-CHQ 2025); unknown codes self-enrol at sync
 * time, so gaps here are harmless. Every statement can be run again safely.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE declarations ADD COLUMN IF NOT EXISTS customs_office_code TEXT NOT NULL DEFAULT '';
ALTER TABLE declarations ADD COLUMN IF NOT EXISTS customs_office_name TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS hq_office_catalog (
  ma_hq TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  raw_name TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'seed',
  updated_at TEXT NOT NULL DEFAULT ''
);

INSERT INTO hq_office_catalog (ma_hq, display_name, raw_name, source, updated_at) VALUES
  ('18A3', 'HQ Bắc Ninh', '', 'seed', ''),
  ('18ID', 'HQ Tiên Sơn', '', 'seed', ''),
  ('18BE', 'HQ Yên Phong', '', 'seed', ''),
  ('18BC', 'HQ Bắc Giang', '', 'seed', ''),
  ('18B1', 'HQ Thái Nguyên', '', 'seed', ''),
  ('01PR', 'HQ Vĩnh Phúc', '', 'seed', ''),
  ('01PJ', 'HQ Phú Thọ', '', 'seed', ''),
  ('01PQ', 'HQ Hòa Bình', '', 'seed', ''),
  ('01E1', 'HQ Bắc Hà Nội', '', 'seed', ''),
  ('28NJ', 'HQ Hà Nam', '', 'seed', ''),
  ('28PC', 'HQ Ninh Bình', '', 'seed', '')
ON CONFLICT (ma_hq) DO NOTHING;
`;

const down = `
DROP TABLE IF EXISTS hq_office_catalog;
ALTER TABLE declarations DROP COLUMN IF EXISTS customs_office_name;
ALTER TABLE declarations DROP COLUMN IF EXISTS customs_office_code;
`;

export const migration025: MigrationFile = {
  version: 25,
  name: 'hq_offices',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
