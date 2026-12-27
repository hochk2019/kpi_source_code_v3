import { z } from 'zod';
import { reconcileLicenseCodes } from '../../../../packages/domain/src/licenseReconcile.js';
import { withPgTransaction, type PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { buildRulesForDate, type LicenseReconcileRules } from '../declarations/licenseReconcileService.js';
import { MstRoleError } from './mstCommercialRoles.js';

type Agency = { taxCode: string; name: string };
export type PayerRole = {
  mst: string; day: string; revision: string; candidates: Agency[]; direct: boolean; opens: boolean;
};
type Decision = Pick<PayerRole, 'revision' | 'candidates' | 'direct'> & {
  state: 'pending' | 'agency' | 'direct'; payerTaxCode: string | null;
};
type Editor = { username: string; permissions: { importEdit?: boolean; accountManage?: boolean } };

export async function readPayerRoles(pool: PgTransactionPool, codes: string[]) {
  if (!codes.length) return [];
  const result = await pool.query<PayerRole>(`
    SELECT DISTINCT ON (tax_code, effective_from) tax_code AS mst, revision::text AS revision,
      to_char(effective_from, 'YYYY-MM-DD') AS day, opens_declarations AS opens,
      (allow_direct OR role = 'direct') AS direct,
      CASE WHEN agency_tax_code IS NULL THEN '[]'::jsonb ELSE
        jsonb_build_array(jsonb_build_object('taxCode', agency_tax_code, 'name', agency_name)) || additional_agencies END AS candidates
    FROM mst_commercial_roles r WHERE tax_code = ANY($1::text[])
    ORDER BY tax_code, effective_from DESC, r.revision DESC`, [codes]);
  return result.rows;
}

// Chỉ một tên khớp chính xác mới đủ để chọn. Không dùng gợi ý làm đầu vào điểm giấy phép.
export function resolvePayer(role: PayerRole | undefined, rawAgency: string): Decision | null {
  if (!role?.opens || (!role.direct && !role.candidates.length)) return null;
  const { revision, candidates, direct } = role;
  const name = rawAgency.trim().toUpperCase();
  const matches = candidates.filter(a => a.name.trim().toUpperCase() === name);
  const single = !name && !direct && candidates.length === 1;
  const agency = single ? candidates[0] : matches.length === 1 ? matches[0] : null;
  const state = agency ? 'agency' : direct && !candidates.length && !name ? 'direct' : 'pending';
  return { revision, candidates, direct, state, payerTaxCode: agency?.taxCode ?? null };
}

function requireEdit(actor: Editor) {
  if (!actor.permissions.importEdit && !actor.permissions.accountManage) {
    throw new MstRoleError(403, 'forbidden', 'Bạn cần quyền sửa tờ khai để xác nhận bên thuê.');
  }
}

const pending = `d.deleted_at IS NULL AND d.payer_decision->>'state' = 'pending'
  AND NOT d.reviewed AND d.declared_at >= DATE '2026-12-01' AND COALESCE(d.agency_text,'') = ''`;
export async function listPendingPayers(pool: PgTransactionPool, actor: Editor, query: Record<string, unknown>) {
  requireEdit(actor);
  const page = z.coerce.number().int().min(1).max(100000).catch(1).parse(query.page);
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 80) : '';
  const { rows } = await pool.query(`
    SELECT d.id, d.declaration_no AS number, d.branch_code AS branch, d.tax_code AS mst, d.company_name AS company,
      to_char(d.declared_at, 'YYYY-MM-DD') AS day, d.payer_decision AS decision, count(*) OVER()::int AS total
    FROM declarations d WHERE ${pending}
      AND ($1 = '' OR position(lower($1) in lower(concat_ws(' ', d.tax_code,d.declaration_no,d.company_name))) > 0)
    ORDER BY d.declared_at, d.id LIMIT 50 OFFSET $2`, [q, (page - 1) * 50]);
  return { items: rows, total: rows[0]?.total ?? 0 };
}

const confirmInput = z.object({
  ids: z.array(z.string().min(1).max(255)).min(1).max(50),
  payerTaxCode: z.string().min(1).max(13).nullable(),
}).strict();
type Locked = { id: string; day: string; decision: Decision; stamp: string; count: number; codes: string[]; key: string };

export async function confirmPayers(pool: PgTransactionPool, actor: Editor, input: unknown, rules: LicenseReconcileRules) {
  requireEdit(actor);
  const parsed = confirmInput.safeParse(input);
  if (!parsed.success) throw new MstRoleError(400, 'invalid_request', 'Chọn từ 1 đến 50 tờ khai và một bên thuê.');
  const { ids, payerTaxCode } = parsed.data;
  const active = await rules.load();
  const forDate = active && buildRulesForDate(active);
  return withPgTransaction(pool, async client => {
    const { rows } = await client.query<Locked>(`
      SELECT d.id, d.declaration_no || '_' || d.branch_code AS key, to_char(d.declared_at, 'YYYY-MM-DD') AS day,
        d.payer_decision AS decision, d.license_count AS count, d.license_rule_stamp AS stamp,
        ARRAY(SELECT code FROM declaration_license_codes WHERE declaration_id = d.id) AS codes
      FROM declarations d WHERE ${pending} AND d.id = ANY($1::text[]) ORDER BY d.id FOR UPDATE`, [ids]);
    if (rows.length !== ids.length) throw new MstRoleError(409, 'stale', 'Có tờ đã thay đổi hoặc được rà soát. Hãy tải lại danh sách.');
    for (const row of rows) {
      const agency = row.decision.candidates.find(a => a.taxCode === payerTaxCode);
      if (payerTaxCode ? !agency : !row.decision.direct) {
        throw new MstRoleError(409, 'invalid_payer', 'Bên thuê không hợp lệ với tất cả tờ đã chọn.');
      }
      const name = agency?.name ?? '';
      const updated = { ...row.decision, state: agency ? 'agency' : 'direct', payerTaxCode, decidedBy: actor.username, decidedAt: new Date().toISOString() };
      let count = row.count;
      let stamp = row.stamp;
      const recalc = row.codes.length > 0 && stamp !== 'manual';
      if (recalc) {
        if (!forDate) throw new MstRoleError(409, 'no_rules', 'Chưa đọc được quy tắc KPI để đối chiếu giấy phép.');
        const applicable = forDate(row.day);
        const result = reconcileLicenseCodes({ sourceCodes: row.codes, agencyText: name }, applicable.ruleSet);
        count = result.includedCodes.length;
        stamp = applicable.stamp;
        await client.query('UPDATE declaration_license_codes SET is_excluded = upper(trim(code)) = ANY($2::text[]) WHERE declaration_id = $1',
          [row.id, result.excludedCodes]);
      }
      await client.query(`UPDATE declarations SET agency_text=$2, payer_decision=$3::jsonb, license_count=$4,
        license_rule_stamp=$5, license_reconciled_at=CASE WHEN $6 THEN now() ELSE license_reconciled_at END WHERE id=$1`,
      [row.id, name, JSON.stringify(updated), count, stamp, recalc]);
      const changes = [{ field: 'agency', before: 'Chờ xác nhận', after: name || 'Trực tiếp' }];
      if (count !== row.count) changes.push({ field: 'license_count', before: String(row.count), after: String(count) });
      await client.query(`INSERT INTO declaration_events (declaration_id,event_type,payload,actor_username,occurred_at)
        VALUES ($1,'update',$2::jsonb,$3,now())`, [row.id, JSON.stringify({ key: row.key, source: 'confirm_payer', changes }), actor.username]);
    }
    return { changed: rows.length };
  });
}
