import { createHash } from 'node:crypto';
import { z } from 'zod';
import { reconcileLicenseCodes } from '../../../../packages/domain/src/licenseReconcile.js';
import { kpiPointsForDeclarationRow } from '../../../../packages/domain/src/slipDeclarationKpi.js';
import { buildTeamTimeline, resolveTeamMember } from '../../../../packages/domain/src/teamTimeline.js';
import { withPgTransaction, type PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { buildRulesForDate, type LicenseReconcileRules } from '../declarations/licenseReconcileService.js';
import { buildCanonicalDeclaration, type CanonicalDeclarationRow } from '../declarations/postgresDeclarationAsyncReader.js';
import { MstRoleError } from './mstCommercialRoles.js';
import { isRegistrableTaxCode } from '../mst-assignments/mstPeriodRules.js';
import { payerKey, readPayerRoles, resolvePayer, type Decision, type PayerRole } from './payerResolution.js';

export { readPayerRoles, resolvePayer, type PayerRole } from './payerResolution.js';
type Editor = { username: string; permissions: { importEdit?: boolean; accountManage?: boolean } };
type Mode = 'pending' | 'review';
type Target = {
  id: string; number: string; branch: string; mst: string; company: string; day: string;
  agency: string; decision: Decision | null; total: number;
};
type Locked = Target & CanonicalDeclarationRow & {
  count: number; codes: string[]; included: string[]; stamp: string; version: string;
};

function requireEdit(actor: Editor) {
  if (!actor.permissions.importEdit && !actor.permissions.accountManage) {
    throw new MstRoleError(403, 'forbidden', 'Bạn cần quyền sửa tờ khai để xác nhận bên thuê.');
  }
}
function stale(): never {
  throw new MstRoleError(409, 'stale', 'Tờ khai, bên thuê hoặc điểm đã thay đổi. Hãy tải lại và xem trước lần nữa.');
}

// Không suy đoán đại lý cho tờ đã chốt, kể cả khi người dùng chủ động xóa tên.
const editable = `d.deleted_at IS NULL AND NOT d.reviewed AND d.declared_at >= DATE '2026-12-01'
  AND d.payer_decision->>'decidedBy' IS NULL AND d.payer_decision->>'decidedAt' IS NULL
  AND NOT EXISTS (SELECT 1 FROM declaration_events e WHERE e.declaration_id=d.id
    AND e.event_type='manual_patch' AND e.payload->'changes' @> '[{"field":"agency"}]'::jsonb)`;
const pending = `d.payer_decision->>'state'='pending' AND trim(d.agency_text)=''`;
const review = `((d.payer_decision IS NULL AND trim(d.agency_text)='')
    OR d.payer_decision->>'state' IN ('agency','direct'))`;
const columns = `d.id,d.declaration_no AS number,d.branch_code AS branch,d.company_name AS company,
  d.tax_code AS mst,to_char(d.declared_at,'YYYY-MM-DD') AS day,d.agency_text AS agency,d.payer_decision AS decision`;
const matches = `($1='' OR position(lower($1) in lower(concat_ws(' ',d.tax_code,d.declaration_no,d.company_name)))>0)`;

// Ngày kết thúc không tính vào giai đoạn. Vai trò chỉ dịch vụ cũng kết thúc hiệu lực dự phòng của liên kết HQ.
function periods(roles: PayerRole[]) {
  const until = new Map<string, string>();
  return roles.flatMap(role => {
    const end = until.get(role.mst);
    until.set(role.mst, role.day);
    const choice = resolvePayer(role, '');
    if (!choice || (end && end <= role.day)) return [];
    // Tính trước các tên nguồn có thể khớp bằng đúng bộ phân loại lúc nhập.
    // Liên kết cũ có thể đổi nhiều lần mà không có số phiên bản.
    const matched = Object.fromEntries(['', ...role.candidates.map(a => a.name)].flatMap(name => {
      const resolved = resolvePayer(role, name);
      if (!resolved || resolved.state === 'pending') return [];
      const key = resolved.payerTaxCode || resolved.payerLegacyKey || '';
      const label = role.candidates.find(a => payerKey(a) === key)?.name ?? '';
      return [[name.trim().toUpperCase(), { key, label }]];
    }));
    return [{
      mst: role.mst, start_day: role.day, end_day: end, matched,
    }];
  });
}

const periodJoin = `JOIN jsonb_to_recordset($3::jsonb)
  AS p(mst text,start_day date,end_day date,matched jsonb)
  ON p.mst=d.tax_code AND p.start_day<=d.declared_at AND (p.end_day IS NULL OR d.declared_at<p.end_day)
  CROSS JOIN LATERAL (SELECT p.matched->upper(trim(coalesce(d.payer_decision->>'rawAgency',''))) AS proposed) evidence`;
const changed = `(d.payer_decision IS NULL OR
    d.agency_text IS DISTINCT FROM proposed->>'label'
    OR coalesce(d.payer_decision->>'payerTaxCode',d.payer_decision->>'payerLegacyKey','')
       IS DISTINCT FROM proposed->>'key')`;

function currentDecision(roles: PayerRole[], row: Target) {
  const role = roles.find(r => r.mst === row.mst && r.day <= row.day);
  return resolvePayer(role, row.decision?.rawAgency || '');
}

export async function listPendingPayers(pool: PgTransactionPool, actor: Editor, query: Record<string, unknown>) {
  requireEdit(actor);
  const page = z.coerce.number().int().min(1).max(100000).catch(1).parse(query.page);
  const exact = typeof query.exactMst === 'string' ? query.exactMst : '';
  if (exact && !isRegistrableTaxCode(exact)) throw new MstRoleError(400, 'invalid_request', 'Mã số thuế không hợp lệ.');
  const where = exact ? 'd.tax_code=$1' : matches;
  const q = exact || (typeof query.q === 'string' ? query.q.trim().slice(0, 80) : '');
  const reviewing = query.mode === 'review';
  const args: (string | number)[] = [q, (page - 1) * 50];
  let roles: PayerRole[] = [];
  if (reviewing) {
    // Chỉ tải lịch sử của MST liên quan. PostgreSQL lọc theo giai đoạn trước khi phân trang.
    const codes = await pool.query<{ mst: string }>(`SELECT DISTINCT d.tax_code AS mst FROM declarations d
      WHERE ${editable} AND ${review} AND ${where}`, [q]);
    roles = await readPayerRoles(pool, codes.rows.map(r => r.mst));
    args.push(JSON.stringify(periods(roles)));
  }
  const { rows } = await pool.query<Target>(`
    SELECT ${columns}, count(*) OVER()::int AS total
    FROM declarations d ${reviewing ? periodJoin : ''}
    WHERE ${editable} AND ${reviewing ? review + ' AND ' + changed : pending} AND ${where}
    ORDER BY d.declared_at DESC,d.id LIMIT 50 OFFSET $2`, args);
  if (!reviewing) roles = await readPayerRoles(pool, [...new Set(rows.map(r => r.mst).filter(Boolean))]);
  const items = rows.map(row => {
    const decision = currentDecision(roles, row);
    const agency = row.decision?.state === 'direct' ? 'Trực tiếp' : row.agency;
    return { ...row, agency, decision: decision ?? { state: 'pending', candidates: [], direct: false } };
  });
  return { items, total: rows[0]?.total ?? 0 };
}

const selection = z.object({
  ids: z.array(z.string().min(1).max(255)).min(1).max(50),
  payerTaxCode: z.string().min(1).max(64).nullable(),
  mode: z.enum(['pending', 'review']),
}).strict();
const confirmInput = selection.extend({ token: z.string().length(64) });

async function selectedRows(db: PgTransactionPool, ids: string[], mode: Mode, lock: boolean) {
  const result = await db.query<Locked>(`SELECT ${columns},
    d.license_count AS count,d.license_rule_stamp AS stamp,d.updated_at::text AS version,
    d.declaration_no_raw,d.staff_name_snapshot,
    d.item_count,d.customs_type_code,d.co_line_count,d.is_export,d.customs_channel,
    ARRAY(SELECT code FROM declaration_license_codes WHERE declaration_id=d.id ORDER BY code) AS codes,
    ARRAY(SELECT code FROM declaration_license_codes WHERE declaration_id=d.id AND NOT is_excluded ORDER BY code) AS included
    FROM declarations d WHERE d.id=ANY($1::text[]) AND ${editable} AND ${mode === 'pending' ? pending : review}
    ORDER BY d.id ${lock ? 'FOR UPDATE OF d' : ''}`, [ids]);
  if (result.rows.length !== ids.length || new Set(ids).size !== ids.length) stale();
  return result.rows;
}

function points(row: Locked, ruleSet: unknown, agency: string, count: number, stamp: string, included: string[]) {
  const canonical = buildCanonicalDeclaration({
    ...row, declared_at: row.day, agency_text: agency, license_count: count, license_rule_stamp: stamp,
    license_codes: included, license_source_codes: row.codes,
  });
  return kpiPointsForDeclarationRow(canonical, [], ruleSet);
}

async function plan(db: PgTransactionPool, actor: Editor, input: z.infer<typeof selection>, rules: LicenseReconcileRules, lock: boolean) {
  const { ids, mode, payerTaxCode } = input;
  const rows = await selectedRows(db, ids, mode, lock);
  const roles = await readPayerRoles(db, [...new Set(rows.map(r => r.mst))]);
  const active = await rules.load();
  if (!active) throw new MstRoleError(409, 'no_rules', 'Chưa đọc được quy tắc KPI để đối chiếu giấy phép.');
  const forDate = buildRulesForDate(active);
  const teams = buildTeamTimeline(await rules.teams?.readTeamRoster());
  const changes = rows.map(row => {
    const decision = currentDecision(roles, row);
    if (!decision) stale();
    if (mode === 'review' && row.decision) {
      const same = decision.state === row.decision.state
        && decision.payerTaxCode === row.decision.payerTaxCode && decision.payerLegacyKey === row.decision.payerLegacyKey;
      const expected = decision.candidates.find(a => payerKey(a) === (decision.payerTaxCode || decision.payerLegacyKey))?.name ?? '';
      if (same && expected === row.agency) stale();
    }
    const agency = decision.candidates.find(a => payerKey(a) === payerTaxCode);
    if (payerTaxCode ? !agency : !decision.direct) {
      throw new MstRoleError(409, 'invalid_payer', 'Bên thuê không hợp lệ với tất cả tờ đã chọn.');
    }
    const name = agency?.name ?? '';
    const { ruleSet, stamp: ruleStamp } = forDate(row.day);
    const result = row.codes.length && row.stamp !== 'manual'
      ? reconcileLicenseCodes({
        sourceCodes: row.codes, agencyText: name, tax_code: row.mst, date: row.day,
        so_tk_full: row.declaration_no_raw || row.number,
        payerState: agency ? 'agency' : 'direct', payerTaxCode: agency?.taxCode,
      }, ruleSet) : null;
    const count = result ? result.includedCodes.length : row.count;
    const stamp = result ? ruleStamp : row.stamp;
    const countOnly = resolveTeamMember(teams, row.staff_name_snapshot, row.day).countOnly;
    const item = {
      id: row.id, beforeAgency: row.decision?.state === 'direct' ? 'Trực tiếp' : row.agency,
      afterAgency: name || 'Trực tiếp',
      ...(result && { ...result, pendingCodes: result.pendingCodes ?? [] }),
      before: countOnly ? 0 : points(row, ruleSet, row.agency, row.count, row.stamp, row.included),
      after: countOnly ? 0 : points(row, ruleSet, name, count, stamp, result?.includedCodes ?? row.included),
    };
    return { row, decision, item, name, count, stamp, result, ruleStamp, agency };
  });
  const token = createHash('sha256').update(JSON.stringify([actor.username, mode, payerTaxCode, changes])).digest('hex');
  const items = changes.map(c => c.item);
  const sum = (field: 'before' | 'after') => items.reduce((total, it) => total + Math.round(it[field] * 100), 0);
  const before = sum('before'), after = sum('after');
  return { changes, preview: { token, items, before: before / 100, after: after / 100, delta: (after - before) / 100 } };
}

export async function previewPayers(pool: PgTransactionPool, actor: Editor, input: unknown, rules: LicenseReconcileRules) {
  requireEdit(actor);
  const parsed = selection.safeParse(input);
  if (!parsed.success) throw new MstRoleError(400, 'invalid_request', 'Chọn từ 1 đến 50 tờ khai và một bên thuê.');
  return (await plan(pool, actor, parsed.data, rules, false)).preview;
}

export async function confirmPayers(pool: PgTransactionPool, actor: Editor, input: unknown, rules: LicenseReconcileRules) {
  requireEdit(actor);
  const parsed = confirmInput.safeParse(input);
  if (!parsed.success) throw new MstRoleError(400, 'invalid_request', 'Hãy xem trước điểm KPI trước khi xác nhận.');
  return withPgTransaction(pool, async client => {
    // Chỉ giữ khóa trong lượt ghi tối đa 50 tờ. Không để quan hệ hoặc quy tắc đổi
    // giữa bước đối chiếu bản xem trước và khi ghi xong, vẫn cho phép đọc đồng thời.
    await client.query("SELECT pg_advisory_xact_lock_shared(hashtext('kpi_rule_sets'))");
    await client.query('LOCK TABLE mst_commercial_roles, customs_agencies, tax_code_agency_bindings, tax_code_agency_binding_agents IN SHARE MODE');
    const { changes, preview } = await plan(client, actor, parsed.data, rules, true);
    if (preview.token !== parsed.data.token) stale();
    for (const { row, decision, item, name, count, stamp, result, agency } of changes) {
      const updated = { ...decision, state: agency ? 'agency' : 'direct', payerTaxCode: agency?.taxCode || null,
        payerLegacyKey: agency?.legacyKey, decidedBy: actor.username, decidedAt: new Date().toISOString() };
      if (result) {
        await client.query('UPDATE declaration_license_codes SET is_excluded = upper(trim(code)) = ANY($2::text[]) WHERE declaration_id = $1',
          [row.id, result.excludedCodes]);
      }
      await client.query(`UPDATE declarations SET agency_text=$2, payer_decision=$3::jsonb, license_count=$4,
        license_rule_stamp=$5, license_reconciled_at=CASE WHEN $6 THEN now() ELSE license_reconciled_at END WHERE id=$1`,
      [row.id, name, JSON.stringify(updated), count, stamp, !!result]);
      const fields = [{ field: 'agency', before: item.beforeAgency || 'Chưa xác nhận', after: item.afterAgency }];
      if (count !== row.count) fields.push({ field: 'license_count', before: String(row.count), after: String(count) });
      await client.query(`INSERT INTO declaration_events (declaration_id,event_type,payload,actor_username,occurred_at)
        VALUES ($1,'update',$2::jsonb,$3,now())`, [row.id, JSON.stringify({
        key: row.number + '_' + row.branch, source: 'confirm_payer', changes: fields,
        mode: parsed.data.mode, beforeKpi: item.before, afterKpi: item.after,
      }), actor.username]);
    }
    return { changed: changes.length };
  });
}
