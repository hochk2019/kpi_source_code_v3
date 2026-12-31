import type { Pool } from 'pg';

import { escapeLike } from '../declarations/declarationPageQuery.js';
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

const COMPANY_OPTIONS_SQL = `
  WITH company_sources AS (
    SELECT tax_code, full_name AS company, short_name, 1 AS priority FROM partner_names
    UNION ALL
    SELECT tax_code, name, NULL, 2 FROM service_customers
    UNION ALL
    SELECT tax_code, label, short_name, 3 FROM customs_agencies
    UNION ALL
    (SELECT DISTINCT ON (tax_code) tax_code, company_name, NULL, 4
     FROM mst_assignments ORDER BY tax_code, updated_at DESC NULLS LAST, id DESC)
    UNION ALL
    (SELECT DISTINCT ON (tax_code) tax_code, company_name, NULL, 5
     FROM declarations WHERE deleted_at IS NULL
     ORDER BY tax_code, NULLIF(TRIM(company_name), '') IS NULL, declared_at DESC NULLS LAST, id DESC)
  ), normalized AS (
    SELECT regexp_replace(tax_code, '[-[:space:]]', '', 'g') AS mst,
      NULLIF(TRIM(company), '') AS company, NULLIF(TRIM(short_name), '') AS short_name, priority
    FROM company_sources
  )
  SELECT DISTINCT ON (mst) mst, company, short_name
  FROM normalized WHERE mst ~ '^[0-9]{10}([0-9]{3})?$'
  ORDER BY mst, company IS NULL, priority, company, short_name
`;

const TEST_DECLARATIONS_SQL =
  "SELECT d.id::text AS declaration_id, d.declaration_no, d.declaration_no_raw, d.branch_code, to_char(d.declared_at,'YYYY-MM-DD') AS declared_at, d.tax_code, d.company_name, " +
  'd.customs_type_code, d.item_count, d.license_count, d.staff_name_snapshot, d.team_name_snapshot, d.agency_text, ' +
  'd.is_export, d.co_line_count, d.reviewed, d.reviewed_at, d.reviewed_by, d.license_rule_stamp, d.customs_office_code, ' +
  "d.payer_decision->>'state' AS payer_state, d.payer_decision->>'payerTaxCode' AS payer_tax_code, " +
  "d.payer_decision->'candidates' AS payer_candidates, d.payer_decision->'direct' AS allow_direct, " +
  'ARRAY(SELECT DISTINCT code FROM declaration_license_codes WHERE declaration_id=d.id) AS license_source_codes, ' +
  'ARRAY(SELECT DISTINCT code FROM declaration_license_codes WHERE declaration_id=d.id AND NOT is_excluded) AS license_codes, ' +
  'ARRAY(SELECT DISTINCT code FROM declaration_license_codes WHERE declaration_id=d.id AND is_excluded) AS license_excluded_codes, ' +
  'd.customs_office_name, d.customs_channel, d.license_reconciled_at ' +
  'FROM declarations d WHERE d.deleted_at IS NULL';

// Một số tờ cũ chỉ lưu 11 chữ số ở trường số gốc, chữ số sửa đổi nằm riêng.
const FULL_DECLARATION_NO = "d.declaration_no || COALESCE(d.branch_code, '')";
const TEST_DECLARATIONS_BY_NUMBER_SQL = `
  AND (d.declaration_no LIKE $2 || '%' OR d.declaration_no_raw LIKE $2 || '%'
    OR ${FULL_DECLARATION_NO} LIKE $2 || '%' OR d.tax_code LIKE $2 || '%')
`;
const TEST_DECLARATIONS_BY_NAME_SQL = `
  AND regexp_replace(replace(lower(normalize(COALESCE(d.company_name, ''), NFD)), 'đ', 'd'),
    U&'[\\0300-\\036f]', '', 'g') LIKE '%' || $2 || '%' ESCAPE '\\'
`;
const TEST_DECLARATIONS_ORDER_SQL = 'd.declared_at DESC, d.declaration_no DESC, d.branch_code DESC, d.id DESC LIMIT $1';

export type RuleEditorCatalogPayload = {
  typeOptions: Array<{ value: string; count: number }>;
  licenseOptions: Array<{ value: string; count: number }>;
  agencyOptions: Array<{ value: string; count: number; hint: string }>;
  companyOptions: Array<{ value: string; hint: string; keywords: string[] }>;
  excludedDeclarationsCount: number;
};

export type RuleEditorCatalogSource = {
  readCatalog(includeCompanies?: boolean): Promise<RuleEditorCatalogPayload>;
  readTestDeclarations(limit?: number, search?: string): Promise<unknown[]>;
};

export class PostgresRuleEditorCatalog implements RuleEditorCatalogSource {
  constructor(private readonly pool: Pool) {}

  async readCatalog(includeCompanies = false): Promise<RuleEditorCatalogPayload> {
    const [types, licenses, agencies, excluded, companies] = await Promise.all([
      this.pool.query<{ code: unknown; count: unknown }>(TYPE_CODE_TOTALS_SQL),
      this.pool.query<{ code: unknown; count: unknown }>(LICENSE_CODE_TOTALS_SQL),
      this.pool.query<{ value: unknown; hint: unknown; count: unknown }>(AGENCY_TOTALS_SQL),
      this.pool.query<{ count: unknown }>(EXCLUDED_DECLARATIONS_COUNT_SQL),
      includeCompanies
        ? this.pool.query<{ mst: string; company: string | null; short_name: string | null }>(COMPANY_OPTIONS_SQL)
        : Promise.resolve({ rows: [] }),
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
      companyOptions: companies.rows.map((row) => ({
        value: row.mst,
        hint: row.company ?? '',
        keywords: row.short_name ? [row.short_name] : [],
      })),
      excludedDeclarationsCount: Number(excluded.rows[0]?.count) || 0,
    };
  }

  async readTestDeclarations(limit = 50, search = ''): Promise<unknown[]> {
    const safeLimit = Math.min(Math.max(Math.trunc(limit) || 50, 1), 50);
    const query = search.trim().slice(0, 120);
    const digits = query.replace(/[\s-]/g, '');
    const numeric = /^\d+$/.test(digits);
    const where = !query ? '' : numeric ? TEST_DECLARATIONS_BY_NUMBER_SQL : TEST_DECLARATIONS_BY_NAME_SQL;
    const rank = numeric
      ? `(d.declaration_no_raw = $2 OR ${FULL_DECLARATION_NO} = $2 OR d.declaration_no = $2) DESC NULLS LAST, `
      : '';
    const name = query.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const params = query ? [safeLimit, numeric ? digits : escapeLike(name)] : [safeLimit];
    const result = await this.pool.query<CanonicalDeclarationRow>(
      TEST_DECLARATIONS_SQL + where + ' ORDER BY ' + rank + TEST_DECLARATIONS_ORDER_SQL, params,
    );
    return (Array.isArray(result.rows) ? result.rows : []).map((row) => buildCanonicalDeclaration(row));
  }
}
