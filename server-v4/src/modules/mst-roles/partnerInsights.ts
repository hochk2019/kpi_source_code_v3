import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { normalizeAgencyKey } from '../../../../packages/domain/src/licenseSummary.js';
import type { PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { buildRulesForDate, type LicenseReconcileRules } from '../declarations/licenseReconcileService.js';
import { createPostgresMstRoleStore } from './postgresMstRoleStore.js';
import { MstRoleError } from './mstCommercialRoles.js';

// Không quy tất cả tờ của khách cho một đại lý. Ưu tiên quyết định trên tờ, chỉ nhận nhãn HQ khớp trọn vẹn khi chưa có quyết định.
const attributed = `SELECT d.*, CASE WHEN d.payer_decision IS NULL THEN a.tax_code
  WHEN d.payer_decision->>'state'='agency' THEN coalesce(d.payer_decision->>'payerTaxCode',a.tax_code) END AS payer
  FROM declarations d LEFT JOIN customs_agencies a ON lower(trim(d.agency_text))=lower(trim(a.label))
    AND (d.payer_decision IS NULL OR d.payer_decision->>'payerLegacyKey' IS NOT NULL) AND a.tax_code<>''
  WHERE d.deleted_at IS NULL AND d.declared_at <= $1::date`;

export async function readAgencyVolumes(pool: PgTransactionPool) {
  const { rows } = await pool.query(`SELECT payer,count(DISTINCT id)::int n FROM (${attributed}
    AND d.declared_at >= $1::date-89) t WHERE payer IS NOT NULL GROUP BY payer`, [vietnamYmd(new Date())]);
  return Object.fromEntries(rows.map(row => [row.payer, row.n]));
}

export async function readPartnerInsights(pool: PgTransactionPool, permissions: Record<string, boolean>, taxCode: string,
  rules?: LicenseReconcileRules) {
  const today = vietnamYmd(new Date());
  const store = createPostgresMstRoleStore(pool);
  const profile = await store.profile(taxCode);
  if (!profile) throw new MstRoleError(404, 'not_found', 'Không tìm thấy hồ sơ.');
  const active = (await store.history(taxCode)).filter(r => r.effectiveFrom <= today)
    .sort((a,b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  const agency = active ? active.role === 'agency' : !!profile.agencyId;
  const canSeeStaff = permissions.mstEdit || permissions.accountManage;
  const { rows } = await pool.query(`WITH relevant AS (
    SELECT DISTINCT id,declared_at,declaration_no FROM (${attributed}) t WHERE ${agency ? 'payer' : 'tax_code'}=$2
  ), machines AS (
    SELECT o.official_pc pc, coalesce(m.kind,'') kind, count(distinct d.id)::int declarations
    FROM relevant d JOIN declaration_operators o ON o.declaration_no=d.declaration_no
    LEFT JOIN ecus_machines m ON m.pc_name=o.official_pc
    WHERE $3::boolean AND d.declared_at >= $1::date-89 AND o.official_pc<>'' GROUP BY 1,2
  )
  SELECT count(*) FILTER (WHERE declared_at >= date_trunc('month',$1::date))::int AS m0,
    count(*) FILTER (WHERE declared_at >= date_trunc('month',$1::date)-interval '1 month'
      AND declared_at < date_trunc('month',$1::date))::int AS m1,
    count(*) FILTER (WHERE declared_at >= $1::date-89)::int AS d90,
    to_char(max(declared_at),'YYYY-MM-DD') AS "lastDate",
    (SELECT jsonb_agg(machines ORDER BY declarations DESC,pc) FROM machines) machines FROM relevant`,
  [today, taxCode, !!canSeeStaff]);
  const slips = permissions.adjustApprove ? (await pool.query(`SELECT count(*)::int AS count,
    coalesce(sum(total_points),0)::float AS points FROM kpi_adjustments
    WHERE deleted_at IS NULL AND status='approved' AND customer_tax_code=$1 AND service_date BETWEEN $2::date-89 AND $2::date`,
  [taxCode,today])).rows[0] : null;
  const loaded = agency && rules ? await rules.load() : null;
  const label = profile.originalName || profile.agencyName;
  const exclusions = loaded ? buildRulesForDate(loaded)(today).ruleSet.license.exclude.agencies
    .filter(entry => entry.taxCode ? entry.taxCode.replace(/-/g, '') === taxCode.replace(/-/g, '')
      : normalizeAgencyKey(entry.agency) === normalizeAgencyKey(label)).flatMap(entry => entry.codes) : null;
  return { ...rows[0], machines: rows[0].machines ?? [], slips, agency, exclusions };
}
