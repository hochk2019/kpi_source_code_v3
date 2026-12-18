import type { Pool } from 'pg';

import {
  buildCanonicalDeclaration,
  type CanonicalDeclarationRow,
} from '../declarations/postgresDeclarationAsyncReader.js';

const TYPE_CODE_TOTALS_SQL =
  "SELECT UPPER(TRIM(customs_type_code)) AS code, COUNT(*)::int AS count FROM declarations " +
  "WHERE deleted_at IS NULL AND COALESCE(TRIM(customs_type_code), '') <> '' GROUP BY 1 ORDER BY count DESC";

const LICENSE_CODE_TOTALS_SQL =
  'SELECT UPPER(TRIM(c.code)) AS code, COUNT(*)::int AS count FROM declaration_license_codes c ' +
  'JOIN declarations d ON d.id = c.declaration_id ' +
  "WHERE d.deleted_at IS NULL AND COALESCE(TRIM(c.code), '') <> '' " +
  'GROUP BY 1 ORDER BY count DESC';

const AGENCY_TOTALS_SQL =
  "SELECT TRIM(d.agency_text) AS value, MAX(COALESCE(NULLIF(TRIM(d.company_name), ''), '')) AS hint, COUNT(*)::int AS count " +
  'FROM declarations d ' +
  "WHERE d.deleted_at IS NULL AND COALESCE(TRIM(d.agency_text), '') <> '' " +
  'GROUP BY 1 ORDER BY count DESC';

const EXCLUDED_DECLARATIONS_COUNT_SQL =
  'SELECT COUNT(DISTINCT d.id)::int AS count FROM declarations d ' +
  'JOIN declaration_license_codes c ON c.declaration_id = d.id ' +
  "WHERE d.deleted_at IS NULL AND c.is_excluded = TRUE AND COALESCE(TRIM(c.code), '') <> ''";

const TEST_DECLARATIONS_SQL =
  'SELECT d.id, d.declaration_no, d.declaration_no_raw, d.branch_code, d.declared_at, d.tax_code, d.company_name, ' +
  'd.customs_type_code, d.item_count, d.license_count, d.staff_name_snapshot, d.team_name_snapshot, d.agency_text, ' +
  'd.is_export, d.co_line_count, d.reviewed, d.reviewed_at, d.reviewed_by, d.license_rule_stamp, d.customs_office_code, ' +
  'd.customs_office_name, d.customs_channel, d.license_reconciled_at ' +
  'FROM declarations d WHERE d.deleted_at IS NULL ORDER BY d.declared_at DESC, d.declaration_no DESC, d.branch_code DESC LIMIT $1';

export type RuleEditorCatalogPayload = {
  typeOptions: Array<{ value: string; count: number }>;
  licenseOptions: Array<{ value: string; count: number }>;
  agencyOptions: Array<{ value: string; count: number; hint: string }>;
  excludedDeclarationsCount: number;
};

export type RuleEditorCatalogSource = {
  readCatalog(): Promise<RuleEditorCatalogPayload>;
  readTestDeclarations(limit?: number): Promise<unknown[]>;
};

export class PostgresRuleEditorCatalog implements RuleEditorCatalogSource {
  constructor(private readonly pool: Pool) {}

  async readCatalog(): Promise<RuleEditorCatalogPayload> {
    const [types, licenses, agencies, excluded] = await Promise.all([
      this.pool.query<{ code: unknown; count: unknown }>(TYPE_CODE_TOTALS_SQL),
      this.pool.query<{ code: unknown; count: unknown }>(LICENSE_CODE_TOTALS_SQL),
      this.pool.query<{ value: unknown; hint: unknown; count: unknown }>(AGENCY_TOTALS_SQL),
      this.pool.query<{ count: unknown }>(EXCLUDED_DECLARATIONS_COUNT_SQL),
    ]);

    return {
      typeOptions: types.rows.map((row) => ({
        value: String(row.code ?? '').trim(),
        count: Number(row.count) || 0,
      })),
      licenseOptions: licenses.rows.map((row) => ({
        value: String(row.code ?? '').trim(),
        count: Number(row.count) || 0,
      })),
      agencyOptions: agencies.rows.map((row) => ({
        value: String(row.value ?? '').trim(),
        count: Number(row.count) || 0,
        hint: String(row.hint ?? '').trim(),
      })),
      excludedDeclarationsCount: Number(excluded.rows[0]?.count) || 0,
    };
  }

  async readTestDeclarations(limit = 50): Promise<unknown[]> {
    const safeLimit = Math.min(Math.max(Math.trunc(limit) || 50, 1), 50);
    const result = await this.pool.query<CanonicalDeclarationRow>(TEST_DECLARATIONS_SQL, [safeLimit]);
    return (Array.isArray(result.rows) ? result.rows : []).map((row) => buildCanonicalDeclaration(row));
  }
}