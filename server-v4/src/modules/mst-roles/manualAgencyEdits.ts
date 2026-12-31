import { createHash } from 'node:crypto';
import { z } from 'zod';
import { reconcileLicenseCodes } from '../../../../packages/domain/src/licenseReconcile.js';
import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { kpiPointsForDeclarationRow } from '../../../../packages/domain/src/slipDeclarationKpi.js';
import { buildTeamTimeline, resolveTeamMember } from '../../../../packages/domain/src/teamTimeline.js';
import { withPgTransaction, type PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { buildRulesForDate, type LicenseReconcileRules } from '../declarations/licenseReconcileService.js';
import { buildCanonicalDeclaration, type CanonicalDeclarationRow } from '../declarations/postgresDeclarationAsyncReader.js';
import { isRegistrableTaxCode } from '../mst-assignments/mstPeriodRules.js';
import type { TeamRosterAsyncReader } from '../teams/teamRosterAsyncReader.js';
import { MstRoleError } from './mstCommercialRoles.js';

type Editor = { username: string; permissions: { importEdit?: boolean; accountManage?: boolean; dataOverride?: boolean } };
type AgencyEditContext = { rules: LicenseReconcileRules; teams: Pick<TeamRosterAsyncReader, 'readTeamRoster'> };
type Entry = { key: string; name: string; label: string; taxCode?: string };
type CatalogRow = { id: string | null; tax_code: string; label: string; name: string };
type Target = CanonicalDeclarationRow & {
  id: string; number: string; branch: string; day: string; company: string; agency: string;
  decision: { state: string; decidedBy?: string; payerTaxCode?: string | null; payerLegacyKey?: string } | null;
  codes: string[]; included: string[]; stamp: string | null; version: string; license_count: number; reviewed: boolean;
  staff_name_snapshot: string;
};

function requireEditor(actor: Editor) {
  if (!actor.permissions.importEdit && !actor.permissions.accountManage) {
    throw new MstRoleError(403, 'forbidden', 'Bạn cần quyền sửa tờ khai để gán đại lý.');
  }
}

const catalogSql = `
  WITH applicable AS (
    SELECT DISTINCT ON (tax_code) tax_code, role FROM mst_commercial_roles
    WHERE effective_from <= $1::date ORDER BY tax_code, effective_from DESC, revision DESC
  )
  SELECT a.id::text, a.tax_code, a.label, coalesce(nullif(a.short_name,''),a.label) AS name
  FROM customs_agencies a
  UNION ALL
  SELECT NULL::text, r.tax_code, coalesce(c.company_name,s.name,r.tax_code),
    coalesce(nullif(n.short_name,''),n.full_name,s.name,c.company_name,r.tax_code) AS name
  FROM applicable r
  LEFT JOIN partner_names n ON n.tax_code=r.tax_code
  LEFT JOIN service_customers s ON s.tax_code=r.tax_code
  LEFT JOIN LATERAL (
    SELECT nullif(company_name,'') AS company_name FROM mst_assignments WHERE tax_code=r.tax_code
    ORDER BY (valid_during @> $1::date) DESC, lower(valid_during) DESC NULLS LAST, updated_at DESC, id LIMIT 1
  ) c ON true WHERE r.role='agency'
  ORDER BY id NULLS LAST, tax_code`;

export async function listManualAgencies(db: PgTransactionPool, actor: Editor) {
  requireEditor(actor);
  const { rows } = await db.query<CatalogRow>(catalogSql, [vietnamYmd(new Date())]);
  const entries = new Map<string, Entry>();
  for (const row of rows) {
    const normalized = row.tax_code.replace(/[\s.-]/g, '');
    const taxCode = isRegistrableTaxCode(normalized) ? normalized : undefined;
    const key = taxCode ? `mst:${taxCode}` : row.id ? `hq:${row.id}` : null;
    if (!key) continue;
    const existing = entries.get(key);
    if (!existing) entries.set(key, { key, name: row.name, label: row.label, ...(taxCode && { taxCode }) });
    else if (!row.id) entries.set(key, { ...existing, name: row.name });
  }
  return { items: [...entries.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.key.localeCompare(b.key)) };
}

const inputFields = z.object({
  ids: z.array(z.string().trim().min(1).max(255)).min(1).max(500),
  agencyKey: z.string().min(1).max(100).nullable(),
  mode: z.enum(['single', 'bulk']),
}).strict();
const confirmFields = inputFields.extend({ token: z.string().regex(/^[0-9a-f]{64}$/) });
type Selection = z.infer<typeof inputFields>;

function stale(): never {
  throw new MstRoleError(409, 'stale', 'Tờ khai, đại lý hoặc điểm đã thay đổi. Hãy xem trước KPI lần nữa.');
}

function validateSelection(input: Selection) {
  if (new Set(input.ids).size !== input.ids.length || (input.mode === 'single' && input.ids.length !== 1)) {
    throw new MstRoleError(400, 'invalid_request', 'Danh sách tờ khai đã chọn không hợp lệ.');
  }
}

async function readRows(db: PgTransactionPool, ids: string[], lock: boolean) {
  const { rows } = await db.query<Target>(`SELECT d.id,d.declaration_no AS number,d.branch_code AS branch,
    coalesce(to_char(d.declared_at,'YYYY-MM-DD'),'') AS day,d.company_name AS company,d.agency_text AS agency,
    d.tax_code,d.declaration_no_raw,
    d.payer_decision AS decision,d.license_rule_stamp AS stamp,d.updated_at::text AS version,
    d.license_count,d.item_count,d.customs_type_code,d.co_line_count,d.is_export,d.reviewed,d.customs_channel,d.staff_name_snapshot,
    ARRAY(SELECT code FROM declaration_license_codes WHERE declaration_id=d.id AND trim(code)<>'' ORDER BY code) AS codes,
    ARRAY(SELECT code FROM declaration_license_codes WHERE declaration_id=d.id AND trim(code)<>'' AND NOT is_excluded ORDER BY code) AS included
    FROM declarations d WHERE d.deleted_at IS NULL AND (d.id=ANY($1::text[])
      OR d.declaration_no || '_' || d.branch_code=ANY($1::text[])) ORDER BY d.id ${lock ? 'FOR UPDATE OF d' : ''}`, [ids]);
  if (rows.length !== ids.length) stale();
  const matches = new Map<string, Target>();
  for (const row of rows) {
    matches.set(row.id, row);
    matches.set(`${row.number}_${row.branch}`, row);
  }
  const selected = ids.map(id => matches.get(id) ?? stale());
  if (new Set(selected.map(row => row.id)).size !== ids.length) stale();
  return selected;
}

function points(row: Target, ruleSet: unknown, agency: string, count: number, stamp: string | null, included: string[]) {
  return kpiPointsForDeclarationRow(buildCanonicalDeclaration({
    ...row, declared_at: row.day, agency_text: agency, license_count: count, license_rule_stamp: stamp,
    license_codes: included, license_source_codes: row.codes,
  }), [], ruleSet);
}

async function plan(db: PgTransactionPool, actor: Editor, input: Selection, context: AgencyEditContext, lock: boolean) {
  const { ids, mode, agencyKey } = input;
  const { items: agencies } = await listManualAgencies(db, actor);
  const agency = agencies.find(item => item.key === agencyKey);
  const direct = agencyKey === 'direct';
  const state = direct ? 'direct' : agency ? 'agency' : 'unassigned';
  if (agencyKey && !agency && !direct) throw new MstRoleError(409, 'invalid_agency', 'Đại lý không còn trong danh mục. Hãy mở lại ô chọn.');
  const rows = await readRows(db, ids, lock);
  const [active, roster] = await Promise.all([context.rules.load(), context.teams.readTeamRoster()]);
  if (!active) throw new MstRoleError(409, 'no_rules', 'Chưa đọc được quy tắc KPI để xem trước.');
  const rulesOn = buildRulesForDate(active);
  const teamTimeline = buildTeamTimeline(roster);
  const agencyText = agency?.label ?? '';
  const agencyLegacy = agency && !agency.taxCode ? agency.key : null;
  const canOverride = actor.permissions.dataOverride || actor.permissions.accountManage;
  const changes = rows.map(row => {
    const { ruleSet, stamp: ruleStamp } = rulesOn(row.day);
    const countOnly = resolveTeamMember(teamTimeline, row.staff_name_snapshot, row.day).countOnly === true;
    const before = countOnly ? 0 : points(row, ruleSet, row.agency, row.license_count, row.stamp, row.included);
    const beforeAgency = row.decision?.state === 'direct' ? 'Trực tiếp' :
      row.decision?.state === 'pending' ? 'Chờ xác nhận' : row.agency || 'Chưa gán';
    const locked = ids.length > 1 && row.reviewed && !canOverride;
    const sameChoice = !!row.decision?.decidedBy && row.agency === agencyText && (agency
      ? row.decision.state === 'agency' && (agency.taxCode ? row.decision.payerTaxCode === agency.taxCode : row.decision.payerLegacyKey === agencyLegacy)
      : row.decision.state === state);
    const changed = !locked && !sameChoice;
    const result = changed && row.codes.length && row.stamp !== 'manual'
      ? reconcileLicenseCodes({
        sourceCodes: row.codes, agencyText, tax_code: row.tax_code, date: row.day,
        so_tk_full: row.declaration_no_raw || row.number,
        payerState: state, payerTaxCode: agency?.taxCode,
      }, ruleSet) : null;
    const count = result ? result.includedCodes.length : row.license_count;
    const stamp = result ? ruleStamp : row.stamp;
    const item = {
      id: row.id, number: row.number, branch: row.branch, day: row.day, company: row.company,
      beforeAgency, afterAgency: changed ? (direct ? 'Trực tiếp' : agencyText || 'Chưa gán') : beforeAgency,
      before, after: changed && !countOnly ? points(row, ruleSet, agencyText, count, stamp, result?.includedCodes ?? row.included) : before,
      countOnly,
      beforeLicenses: row.license_count, afterLicenses: count,
      ...(result && { ...result, pendingCodes: result.pendingCodes ?? [] }),
      status: changed ? 'change' : locked ? 'reviewed' : 'unchanged',
    };
    return { row, item, result, count, stamp };
  });
  const payload = { state, payerTaxCode: agency?.taxCode ?? null, payerLegacyKey: agencyLegacy };
  const token = createHash('sha256').update(JSON.stringify([actor.username, mode, ids, agencyKey, payload, changes])).digest('hex');
  const items = changes.map(change => change.item);
  const sum = (field: 'before' | 'after') => items.reduce((total, item) => total + Math.round(item[field] * 100), 0);
  const before = sum('before');
  const after = sum('after');
  const changed = items.filter(item => item.status === 'change').length;
  const skippedReviewed = items.filter(item => item.status === 'reviewed').length;
  return { changes, payload, agencyText, preview: {
    token, items, changed, skippedReviewed, unchanged: items.length - changed - skippedReviewed,
    before: before / 100, after: after / 100, delta: (after - before) / 100,
  } };
}

export async function previewAgencyEdit(db: PgTransactionPool, actor: Editor, input: unknown, context: AgencyEditContext) {
  requireEditor(actor);
  const parsed = inputFields.safeParse(input);
  if (!parsed.success) throw new MstRoleError(400, 'invalid_request', 'Chọn đại lý và từ 1 đến 500 tờ khai.');
  validateSelection(parsed.data);
  return (await plan(db, actor, parsed.data, context, false)).preview;
}

export async function applyAgencyEdit(db: PgTransactionPool, actor: Editor, input: unknown, context: AgencyEditContext) {
  requireEditor(actor);
  const parsed = confirmFields.safeParse(input);
  if (!parsed.success) throw new MstRoleError(400, 'invalid_request', 'Hãy xem trước KPI trước khi lưu đại lý.');
  validateSelection(parsed.data);
  return withPgTransaction(db, async client => {
    await client.query("SELECT pg_advisory_xact_lock_shared(hashtext('kpi_rule_sets'))");
    await client.query("SELECT pg_advisory_xact_lock_shared(hashtext('team_roster'))");
    await client.query('LOCK TABLE mst_commercial_roles, customs_agencies, partner_names, service_customers, mst_assignments IN SHARE MODE');
    const { changes, agencyText, payload, preview } = await plan(client, actor, parsed.data, context, true);
    if (preview.token !== parsed.data.token) stale();
    const decision = JSON.stringify({ ...payload, decidedBy: actor.username, decidedAt: new Date().toISOString() });
    for (const { row, item, result, count, stamp } of changes) {
      if (item.status !== 'change') continue;
      if (result) {
        await client.query('UPDATE declaration_license_codes SET is_excluded=upper(trim(code))=ANY($2::text[]) WHERE declaration_id=$1',
          [row.id, result.excludedCodes]);
      }
      await client.query(`UPDATE declarations SET agency_text=$2, payer_decision=$3::jsonb, license_count=$4,
        license_rule_stamp=$5, license_reconciled_at=CASE WHEN $6 THEN now() ELSE license_reconciled_at END WHERE id=$1`,
      [row.id, agencyText, decision, count, stamp, !!result]);
      const fields = [{ field: 'agency', before: item.beforeAgency, after: item.afterAgency }];
      if (count !== row.license_count) fields.push({ field: 'license_count', before: String(row.license_count), after: String(count) });
      await client.query(`INSERT INTO declaration_events (declaration_id,event_type,payload,actor_username,occurred_at)
        VALUES ($1,'manual_patch',$2::jsonb,$3,now())`, [row.id, JSON.stringify({
        source: 'manual_agency_edit', key: `${row.number}_${row.branch}`, changes: fields, beforeKpi: item.before, afterKpi: item.after,
      }), actor.username]);
    }
    return preview;
  });
}
