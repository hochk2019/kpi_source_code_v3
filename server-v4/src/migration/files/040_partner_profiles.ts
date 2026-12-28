import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE TABLE IF NOT EXISTS partner_name_history (
 tax_code text NOT NULL, revision bigint NOT NULL, full_name text NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 250),
 short_name text NOT NULL CHECK (length(short_name)<=80), changed_by text NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tax_code, revision)
);
CREATE OR REPLACE VIEW partner_names AS
 SELECT DISTINCT ON (tax_code) tax_code, revision, full_name, short_name
 FROM partner_name_history ORDER BY tax_code, revision DESC;
CREATE TABLE IF NOT EXISTS partner_link_reviews (
 tax_code text NOT NULL, signature text NOT NULL, reviewed_by text NOT NULL,
 reviewed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tax_code, signature)
);`.trim();

export const migration040: MigrationFile = {
  version: 40, name: 'partner_profiles', up, checksum: computeChecksum(up),
  down: 'DROP VIEW IF EXISTS partner_names; DROP TABLE IF EXISTS partner_name_history, partner_link_reviews;',
};
