import type { PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { isRegistrableTaxCode } from '../mst-assignments/mstPeriodRules.js';

export type Agency = { taxCode: string; name: string; legacyKey?: string };
export type PayerRole = {
  mst: string; day: string; revision: string; candidates: Agency[]; direct: boolean; opens: boolean;
  source?: 'legacy' | 'role';
  needsReview?: boolean;
};
export type Decision = Pick<PayerRole, 'revision' | 'candidates' | 'direct' | 'source'> & {
  state: 'pending' | 'agency' | 'direct'; payerTaxCode: string | null;
  payerLegacyKey?: string | null; rawAgency?: string;
};

export function payerKey(agency: Agency): string {
  return agency.taxCode || agency.legacyKey || '';
}

type RoleRow = Omit<PayerRole, 'candidates'> & {
  candidates: Array<Agency & { history?: Array<{ day: string; eligible: boolean }> }>;
};

// Một đại lý có thể ngừng làm đại lý rồi làm lại. Giữ cả mốc không còn ứng viên
// để tra ngày khai không lấy nhầm liên kết của giai đoạn trước.
function legacyPeriods(row: RoleRow, until?: string): PayerRole[] {
  if (!isRegistrableTaxCode(row.mst) || (until && until <= row.day)) return [];
  const links = row.candidates.filter(a => a.taxCode !== row.mst && a.name.trim());
  if (!links.length) return [];
  const days = new Set([row.day]);
  for (const link of links) {
    for (const { day } of link.history ?? []) {
      if (day > row.day && (!until || day < until)) days.add(day);
    }
  }
  const needsReview = row.candidates.length > 1;
  return [...days].sort().reverse().map(day => {
    const candidates = links.filter(a => a.history?.find(h => h.day <= day)?.eligible !== false)
      .map(({ name, taxCode, legacyKey }) => isRegistrableTaxCode(taxCode)
        ? { taxCode, name } : { taxCode: '', name, legacyKey });
    return { ...row, day, candidates, needsReview, revision: needsReview ? 'legacy:multi' : row.revision };
  });
}

// Một lần đọc cho tất cả MST. Liên kết HQ không có ngày phải đứng SAU mọi phiên bản
// có ngày, kể cả phiên bản có hiệu lực trước ngày bắt đầu xét tờ khai.
export async function readPayerRoles(pool: PgTransactionPool, codes: string[]) {
  if (!codes.length) return [];
  const result = await pool.query<RoleRow>(`
    WITH dated AS (
      SELECT DISTINCT ON (tax_code, effective_from) tax_code AS mst, revision, effective_from,
        opens_declarations AS opens, (allow_direct OR role = 'direct') AS direct,
        CASE WHEN agency_tax_code IS NULL THEN '[]'::jsonb ELSE
          jsonb_build_array(jsonb_build_object('taxCode', agency_tax_code, 'name', agency_name)) || additional_agencies END AS parties
      FROM mst_commercial_roles r WHERE tax_code = ANY($1::text[])
      ORDER BY tax_code, effective_from DESC, r.revision DESC
    ), combined AS (
      SELECT mst, revision::text, to_char(effective_from, 'YYYY-MM-DD') AS day, opens, direct, 'role' AS source,
        COALESCE((SELECT jsonb_agg(jsonb_build_object('taxCode', p->>'taxCode',
          'name', coalesce(nullif(a.label,''), p->>'name')) ORDER BY ord)
          FROM jsonb_array_elements(parties) WITH ORDINALITY AS x(p,ord)
          LEFT JOIN customs_agencies a ON a.tax_code = p->>'taxCode' AND a.tax_code <> ''), '[]'::jsonb) AS candidates
      FROM dated
      UNION ALL
      SELECT b.tax_code, 'legacy', '2026-12-01', true, false, 'legacy',
        jsonb_agg(jsonb_build_object('taxCode', coalesce(a.tax_code,''), 'name', coalesce(a.label,l.agent_name),
          'legacyKey', 'hq:' || coalesce(a.id::text, 'link-' || l.id::text),
          'history', h.history) ORDER BY l.agent_order,l.id)
      FROM tax_code_agency_bindings b
      JOIN tax_code_agency_binding_agents l ON l.binding_id=b.id
      LEFT JOIN customs_agencies a ON a.label_normalized=l.agent_name_normalized
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object('day', to_char(effective_from, 'YYYY-MM-DD'),
          'eligible', role = 'agency') ORDER BY effective_from DESC, revision DESC) AS history
        FROM mst_commercial_roles WHERE tax_code=a.tax_code AND a.tax_code<>''
      ) h ON true
      WHERE b.tax_code = ANY($1::text[]) GROUP BY b.tax_code
    )
    SELECT * FROM combined ORDER BY mst, (source='legacy'), day DESC`, [codes]);
  const roles: PayerRole[] = [];
  const firstRole = new Map<string, string>();
  for (const row of result.rows) {
    if (row.source === 'legacy') {
      roles.push(...legacyPeriods(row, firstRole.get(row.mst)));
    } else {
      firstRole.set(row.mst, row.day);
      roles.push(row);
    }
  }
  return roles;
}

export function resolvePayer(role: PayerRole | undefined, rawAgency: string): Decision | null {
  if (!role?.opens || (!role.direct && !role.candidates.length)) return null;
  const { revision, candidates, direct, source = 'role' } = role;
  const name = rawAgency.trim().toUpperCase();
  const matches = candidates.filter(a => a.name.trim().toUpperCase() === name);
  const single = !role.needsReview && !name && !direct && candidates.length === 1;
  // Với nhiều liên kết cũ không có lịch sử hiệu lực, luôn cần người xác nhận.
  const match = !role.needsReview && matches.length === 1 && (source !== 'legacy' || candidates.length === 1);
  const agency = single ? candidates[0] : match ? matches[0] : null;
  const state = agency ? 'agency' : direct && !candidates.length && !name ? 'direct' : 'pending';
  return {
    revision, candidates, direct, source, rawAgency: rawAgency.trim(), state, payerTaxCode: agency?.taxCode || null,
    ...(agency?.legacyKey ? { payerLegacyKey: agency.legacyKey } : {}),
  };
}
