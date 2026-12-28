import type { PgTransactionClient, PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { withPgTransaction } from '../../persistence/postgresTransaction.js';
import type { MstRoleProfile, MstRoleStore, MstRoleVersion } from './mstCommercialRoles.js';

const PROFILE_SQL = `
  SELECT $1::text AS "taxCode",
         COALESCE(n.full_name, NULLIF(c.company_name, ''), s.name, a.label, $1) AS name,
         COALESCE(n.full_name,NULLIF(a.full_name,''),NULLIF(c.company_name,''),s.name,a.label,$1) AS "fullName",
         COALESCE(n.short_name,a.short_name,'') AS "shortName", n.revision::text AS "nameRevision",
         (SELECT jsonb_agg(jsonb_build_object('fullName',full_name,'shortName',short_name,'revision',revision::text,
           'changedBy',changed_by,'changedAt',changed_at) ORDER BY revision DESC)
          FROM partner_name_history WHERE tax_code=seed.tax_code) AS "nameHistory",
         CASE WHEN c.tax_code IS NOT NULL OR s.tax_code IS NOT NULL
           THEN COALESCE(NULLIF(c.company_name, ''), s.name, $1) END AS "customerName",
         a.id::text AS "agencyId", a.label AS "agencyName",
         COALESCE(a.label,NULLIF(c.company_name,''),s.name) AS "originalName",
         c.tax_code IS NOT NULL AS "opensDeclarations",
         (s.tax_code IS NOT NULL OR a.id IS NOT NULL) AS "handlesServices",
         s.tax_code IS NOT NULL AS "serviceRegistered"
  FROM (SELECT $1::text AS tax_code) seed
  LEFT JOIN LATERAL (
    SELECT tax_code, company_name FROM mst_assignments m WHERE m.tax_code = seed.tax_code
    ORDER BY (valid_during @> CURRENT_DATE) DESC, lower(valid_during) DESC NULLS LAST, updated_at DESC
    LIMIT 1
  ) c ON TRUE
  LEFT JOIN partner_names n ON n.tax_code = seed.tax_code
  LEFT JOIN service_customers s ON s.tax_code = seed.tax_code
  LEFT JOIN customs_agencies a ON a.tax_code = seed.tax_code
  WHERE c.tax_code IS NOT NULL OR s.tax_code IS NOT NULL OR a.id IS NOT NULL
`;

const HISTORY_SQL = `
  SELECT revision::text, tax_code AS "taxCode", role,
    additional_agencies AS "additionalAgencies", allow_direct AS "allowDirect",
    agency_tax_code AS "agencyTaxCode", agency_name AS "agencyName",
    opens_declarations AS "opensDeclarations", handles_services AS "handlesServices",
    to_char(effective_from, 'YYYY-MM-DD') AS "effectiveFrom", changed_by AS "changedBy",
    changed_at AS "changedAt"
  FROM mst_commercial_roles
  WHERE tax_code = $1
  ORDER BY revision DESC
`;

const AGENCIES_SQL = `
  WITH applicable AS (
    SELECT DISTINCT ON (tax_code) tax_code, role
    FROM mst_commercial_roles WHERE effective_from <= $1::date
    ORDER BY tax_code, effective_from DESC, revision DESC
  ),
  candidates AS (
    SELECT tax_code FROM customs_agencies WHERE tax_code <> '' AND tax_code <> '9999999999998'
    UNION
    SELECT tax_code FROM applicable WHERE role = 'agency'
  )
  SELECT k.tax_code AS "taxCode", COALESCE(NULLIF(n.short_name,''),n.full_name,a.label, c.company_name, s.name, k.tax_code) AS name
  FROM candidates k
  LEFT JOIN partner_names n ON n.tax_code=k.tax_code
  LEFT JOIN applicable r ON r.tax_code = k.tax_code
  LEFT JOIN customs_agencies a ON a.tax_code = k.tax_code
  LEFT JOIN service_customers s ON s.tax_code = k.tax_code
  LEFT JOIN LATERAL (
    SELECT NULLIF(company_name, '') AS company_name FROM mst_assignments m WHERE m.tax_code = k.tax_code
    ORDER BY (valid_during @> $1::date) DESC, lower(valid_during) DESC NULLS LAST, updated_at DESC
    LIMIT 1
  ) c ON TRUE
  WHERE (r.role = 'agency' AND (a.id IS NOT NULL OR c.company_name IS NOT NULL OR s.tax_code IS NOT NULL))
     OR (r.role IS NULL AND a.id IS NOT NULL)
  ORDER BY name, k.tax_code
`;

const LINKED_CLIENTS_CTE = `
  WITH applicable AS (
    SELECT DISTINCT ON (tax_code, effective_from) tax_code, effective_from, agency_tax_code, additional_agencies
    FROM mst_commercial_roles
    WHERE tax_code IN (SELECT tax_code FROM mst_commercial_roles WHERE agency_tax_code = $1
      OR additional_agencies @> jsonb_build_array(jsonb_build_object('taxCode', $1::text)))
    ORDER BY tax_code, effective_from, revision DESC
  ),
  periods AS (
    SELECT tax_code, agency_tax_code, additional_agencies, effective_from, lead(effective_from) OVER (PARTITION BY tax_code ORDER BY effective_from) AS until
    FROM applicable
  ),
  linked AS (
    SELECT tax_code, effective_from FROM periods
    WHERE (agency_tax_code = $1 OR additional_agencies @> jsonb_build_array(jsonb_build_object('taxCode', $1::text)))
      AND (until IS NULL OR until > $2::date)
      AND ($3::date IS NULL OR effective_from < $3::date)
  )
`;

type AgencyClient = { taxCode: string; name: string; effectiveFrom: string };

export async function readMstAgencyClients(
  target: PgTransactionClient, taxCode: string, from: string, until: string | null, onlyDay = false,
): Promise<AgencyClient[]> {
  const result = await target.query<AgencyClient>(`${LINKED_CLIENTS_CTE},
    clients AS (
      SELECT tax_code, MIN(effective_from) AS effective_from FROM linked
      WHERE NOT $4::boolean OR effective_from <= $2::date
      GROUP BY tax_code
    )
    SELECT k.tax_code AS "taxCode", COALESCE(m.company_name, s.name, a.label, k.tax_code) AS name,
      to_char(k.effective_from, 'YYYY-MM-DD') AS "effectiveFrom"
    FROM clients k
    LEFT JOIN service_customers s ON s.tax_code = k.tax_code
    LEFT JOIN customs_agencies a ON a.tax_code = k.tax_code
    LEFT JOIN LATERAL (
      SELECT NULLIF(company_name, '') AS company_name FROM mst_assignments
      WHERE tax_code = k.tax_code
      ORDER BY (valid_during @> $2::date) DESC, lower(valid_during) DESC NULLS LAST, updated_at DESC
      LIMIT 1
    ) m ON TRUE
    ORDER BY name, k.tax_code`, [taxCode, from, until, onlyDay]);
  return result.rows;
}

export async function lockMstRoles(target: PgTransactionClient): Promise<void> {
  await target.query('LOCK TABLE mst_commercial_roles IN SHARE ROW EXCLUSIVE MODE');
}

export function createPostgresMstRoleStore(pool: PgTransactionPool, target: PgTransactionClient = pool): MstRoleStore {
  return {
    async insertPartner(taxCode, name, username, shortName) {
      const result = await target.query(
        'INSERT INTO service_customers (tax_code, name, created_by) VALUES ($1, $2, $3) ON CONFLICT (tax_code) DO NOTHING',
        [taxCode, name, username],
      );
      if (result.rowCount && shortName) {
        await target.query('INSERT INTO partner_name_history(tax_code,revision,full_name,short_name,changed_by) VALUES ($1,1,$2,$3,$4)',
          [taxCode,name,shortName,username]);
      }
      return result.rowCount === 1;
    },
    async profile(taxCode) {
      const result = await target.query<MstRoleProfile>(PROFILE_SQL, [taxCode]);
      return result.rows[0] ?? null;
    },
    async history(taxCode) {
      const result = await target.query<Omit<MstRoleVersion, 'changedAt'> & { changedAt: Date }>(HISTORY_SQL, [taxCode]);
      return result.rows.map(row => ({ ...row, changedAt: row.changedAt.toISOString() }));
    },
    async agencies(on) {
      return (await target.query<{ taxCode: string; name: string }>(AGENCIES_SQL, [on])).rows;
    },
    async agencyInUse(taxCode, from, until) {
      return (await target.query<{ used: boolean }>(LINKED_CLIENTS_CTE + `
        SELECT EXISTS (SELECT FROM linked) OR EXISTS (
          SELECT FROM customs_agencies a
          JOIN tax_code_agency_binding_agents l ON l.agent_name_normalized=a.label_normalized
          JOIN tax_code_agency_bindings b ON b.id=l.binding_id
          WHERE a.tax_code=$1 AND b.tax_code<>$1 AND NOT EXISTS (
            SELECT FROM mst_commercial_roles r WHERE r.tax_code=b.tax_code AND r.effective_from <= $2::date
          )
        ) AS used`, [taxCode, from, until])).rows[0]?.used ?? false;
    },
    clientsOn(taxCode, day) {
      return readMstAgencyClients(target, taxCode, day, null, true);
    },
    async hqAgencies(taxCode) {
      const result = await target.query<{ name: string }>(
        'SELECT a.agent_name AS name FROM tax_code_agency_bindings b '
          + 'JOIN tax_code_agency_binding_agents a ON a.binding_id=b.id '
          + 'WHERE b.tax_code=$1 ORDER BY a.agent_order, a.id',
        [taxCode],
      );
      return result.rows.map(entry => entry.name);
    },
    async append(taxCode, row, username) {
      await target.query(
        'INSERT INTO mst_commercial_roles (tax_code, revision, role, agency_tax_code, agency_name, opens_declarations, handles_services, effective_from, changed_by, additional_agencies, allow_direct) '
          + 'SELECT $1, COALESCE(MAX(revision), 0) + 1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10 FROM mst_commercial_roles WHERE tax_code = $1',
        [taxCode, row.role, row.agencyTaxCode, row.agencyName, row.opensDeclarations, row.handlesServices, row.effectiveFrom, username,
          JSON.stringify(row.additionalAgencies ?? []), Boolean(row.allowDirect)],
      );
    },
    transaction(run) {
      return withPgTransaction(pool, async client => {
        // Đồng bộ ghi liên kết khách và đổi vai trò đại lý mà vẫn cho phép đọc.
        await lockMstRoles(client);
        return run(createPostgresMstRoleStore(pool, client));
      });
    },
  };
}
