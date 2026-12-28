import { z } from 'zod';
import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { withPgTransaction, type PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { MstRoleError } from './mstCommercialRoles.js';
import { createPostgresMstRoleStore, lockMstRoles } from './postgresMstRoleStore.js';
import { isRegistrableTaxCode } from '../mst-assignments/mstPeriodRules.js';

type Actor = { username: string; permissions?: { mstEdit?: boolean; accountManage?: boolean } };
function checkWrite(actor: Actor, taxCode: string) {
  if (!actor.permissions?.mstEdit && !actor.permissions?.accountManage) {
    throw new MstRoleError(403, 'forbidden', 'Bạn cần quyền Sửa MST.');
  }
  if (!isRegistrableTaxCode(taxCode)) throw new MstRoleError(400, 'invalid_mst', 'MST chưa hợp lệ.');
}

const names = z.object({
  fullName: z.string().trim().min(1).max(250), shortName: z.string().trim().max(80),
  expectedRevision: z.string().regex(/^[1-9]\d{0,18}$/).nullable(),
}).strict();

export async function savePartnerNames(pool: PgTransactionPool, actor: Actor, taxCode: string, body: unknown) {
  checkWrite(actor, taxCode);
  const parsed = names.safeParse(body);
  if (!parsed.success) throw new MstRoleError(400, 'invalid_name', 'Tên doanh nghiệp cần 1–250 ký tự. Tên viết tắt tối đa 80 ký tự.');
  const fullName = parsed.data.fullName.replace(/\s+/g, ' ');
  const shortName = parsed.data.shortName.replace(/\s+/g, ' ');
  return withPgTransaction(pool, async client => {
    await lockMstRoles(client);
    const profile = await createPostgresMstRoleStore(pool, client).profile(taxCode);
    if (!profile) throw new MstRoleError(404, 'not_found', 'Không tìm thấy hồ sơ.');
    if ((profile.nameRevision ?? null) !== parsed.data.expectedRevision) {
      throw new MstRoleError(409, 'stale_name', 'Tên đã được sửa ở nơi khác. Tải lại hồ sơ trước khi sửa.');
    }
    if (profile.fullName === fullName && profile.shortName === shortName) return;
    if (!profile.nameRevision) {
      await client.query(`INSERT INTO partner_name_history(tax_code, revision, full_name, short_name, changed_by)
        VALUES ($1,0,$2,$3,'Tên ban đầu')`, [taxCode, profile.fullName || profile.name, profile.shortName || '']);
    }
    await client.query(`INSERT INTO partner_name_history(tax_code, revision, full_name, short_name, changed_by)
      VALUES ($1,$2::bigint+1,$3,$4,$5)`, [taxCode, profile.nameRevision || '0', fullName, shortName, actor.username]);
  });
}

type Sources = { role: string | null; legacyCodes: string[]; codes: string[]; reviewedBy: string | null };
export function classifyLink({ role, legacyCodes, codes, reviewedBy }: Sources) {
  const agencyTaxCodes = [...new Set((role ? codes : legacyCodes).filter(Boolean))];
  const differs = legacyCodes.length && (legacyCodes.some(code => !agencyTaxCodes.includes(code))
    || agencyTaxCodes.some(code => !legacyCodes.includes(code)));
  const source = !role ? 'legacy' : !differs ? 'confirmed' : reviewedBy ? 'reviewed' : 'conflict';
  return { agencyTaxCodes, source };
}

type Client = Sources & {
  taxCode: string; name: string; legacyNames: string[]; currentNames: string[];
  personImport: string; personExport: string; effectiveFrom: string; d90: number;
  signature: string; reviewedAt: Date | null; hasProfile: boolean;
};

// Liên kết HQ không có ngày hiệu lực. Chỉ bổ sung vào danh sách hôm nay, không suy ngược lịch sử.
export async function readPartnerLinks(pool: PgTransactionPool, withCounts = false, taxCode: string | null = null) {
  const result = await pool.query<Client>(`
    WITH active AS (
      SELECT DISTINCT ON(tax_code) * FROM mst_commercial_roles
      WHERE effective_from <= $1::date AND ($2::text IS NULL OR tax_code=$2)
      ORDER BY tax_code,effective_from DESC,revision DESC
    ), legacy AS (
      SELECT b.tax_code,min(b.company_name) company_name,
        array_agg(coalesce(a.tax_code,'') ORDER BY l.agent_name_normalized) old_codes,
        array_agg(l.agent_name ORDER BY l.agent_name_normalized) old_names
      FROM tax_code_agency_bindings b JOIN tax_code_agency_binding_agents l ON l.binding_id=b.id
      LEFT JOIN customs_agencies a ON a.label_normalized=l.agent_name_normalized
      WHERE ($2::text IS NULL OR b.tax_code=$2) GROUP BY b.tax_code
    ), combined AS (
      SELECT coalesce(h.tax_code,r.tax_code) mst,h.company_name,h.old_codes,h.old_names,r.role,r.effective_from,
        md5(jsonb_build_array(h.old_codes,h.old_names,r.revision)::text) signature,
        CASE WHEN r.role='via_agency' THEN jsonb_build_array(jsonb_build_object('taxCode',r.agency_tax_code,'name',r.agency_name))
          || r.additional_agencies ELSE '[]'::jsonb END parties
      FROM legacy h FULL JOIN active r ON r.tax_code=h.tax_code
      WHERE h.tax_code IS NOT NULL OR r.role='via_agency'
    )
    SELECT k.mst "taxCode",coalesce(n.full_name,nullif(ma.company_name,''),s.name,k.company_name,k.mst) name,
      k.role,k.signature,coalesce(k.old_codes,'{}') "legacyCodes",coalesce(k.old_names,'{}') "legacyNames",
      (ma.id IS NOT NULL OR s.tax_code IS NOT NULL OR EXISTS(SELECT FROM customs_agencies WHERE tax_code=k.mst)
        OR EXISTS(SELECT FROM mst_assignments WHERE tax_code=k.mst)) AS "hasProfile",
      ARRAY(SELECT p->>'taxCode' FROM jsonb_array_elements(k.parties) p) codes,
      CASE WHEN k.role='direct' THEN ARRAY['Khách trực tiếp'] WHEN k.role='agency' THEN ARRAY['Đại lý thuê Golden']
        ELSE ARRAY(SELECT coalesce(nullif(pn.short_name,''),pn.full_name,p->>'name') FROM jsonb_array_elements(k.parties) p
          LEFT JOIN partner_names pn ON pn.tax_code=p->>'taxCode') END "currentNames",
      coalesce(to_char(k.effective_from,'YYYY-MM-DD'),'') "effectiveFrom",
      v.reviewed_by "reviewedBy",v.reviewed_at "reviewedAt",
      coalesce(nullif(i.full_name,''),ma.person_import_name,'') "personImport",
      coalesce(nullif(e.full_name,''),ma.person_export_name,'') "personExport",
      ${withCounts ? 'coalesce(d.n,0)' : '0'} AS d90
    FROM combined k LEFT JOIN partner_names n ON n.tax_code=k.mst
    LEFT JOIN service_customers s ON s.tax_code=k.mst
    LEFT JOIN partner_link_reviews v ON v.tax_code=k.mst AND v.signature=k.signature
    LEFT JOIN LATERAL (SELECT * FROM mst_assignments WHERE tax_code=k.mst AND valid_during @> $1::date
       ORDER BY lower(valid_during) DESC NULLS LAST,updated_at DESC LIMIT 1) ma ON true
    LEFT JOIN team_members i ON i.id=ma.import_member_id LEFT JOIN team_members e ON e.id=ma.export_member_id
    ${withCounts ? `LEFT JOIN (SELECT tax_code,count(*)::int n FROM declarations WHERE deleted_at IS NULL
      AND declared_at BETWEEN $1::date-89 AND $1::date GROUP BY tax_code) d ON d.tax_code=k.mst` : ''}
    ORDER BY name,k.mst`, [vietnamYmd(new Date()), taxCode]);
  const clients = result.rows.map(row => ({ ...row, ...classifyLink(row) }));
  return { clients, conflicts: clients.filter(row => row.source === 'conflict') };
}

export async function reviewPartnerLinks(pool: PgTransactionPool, actor: Actor, taxCode: string, body: unknown) {
  checkWrite(actor, taxCode);
  const parsed = z.object({ signature: z.string().regex(/^[0-9a-f]{32}$/) }).strict().safeParse(body);
  if (!parsed.success) throw new MstRoleError(400, 'invalid_review', 'Thiếu thông tin đối chiếu.');
  return withPgTransaction(pool, async client => {
    await lockMstRoles(client);
    const [row] = (await readPartnerLinks(client, false, taxCode)).conflicts;
    if (!row || row.signature !== parsed.data.signature) {
      throw new MstRoleError(409, 'stale_link', 'Quan hệ đã thay đổi. Tải lại để đối chiếu.');
    }
    await client.query('INSERT INTO partner_link_reviews(tax_code,signature,reviewed_by) VALUES ($1,$2,$3)',
      [taxCode, row.signature, actor.username]);
    return { reviewed: true };
  });
}
