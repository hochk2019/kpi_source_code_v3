import type { PgTransactionClient } from '../../persistence/postgresTransaction.js';
import type { MachinesRoster } from './ecusOperatorsService.js';
import type { SignalRow } from './operatorSignals.js';

export const FIRST_REVIEW_DAY = '2026-12-01';
export const vietnamDay = (now = new Date()) => new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
export const shiftDay = (day: string, by: number) => new Date(Date.parse(day) + by * 86400000).toISOString().slice(0, 10);

export type OperatorEvidence = SignalRow & {
  id: string; staff: string; team: string; reviewed: boolean; changed: string;
  enrolled: string; restored: boolean;
  draftPc: string; draftAt: string; draftFields: number;
  provisionalPc: string; provisionalAt: string; officialPc: string; officialAt: string;
  officialLocal: boolean; xml: boolean; split: boolean; ambiguous: boolean; manual: boolean;
  decision: string; beforeStaff: string; beforeTeam: string; afterStaff: string; afterTeam: string;
  decidedAt: string; decidedBy: string; meta: Record<string, unknown> | null;
};

const STAGES = ['draft','provisional','official'] as const;
const owners = STAGES.map(stage => `
  LEFT JOIN ecus_machines m_${stage} ON m_${stage}.pc_name=f.${stage}_pc AND m_${stage}.kind='staff'
  LEFT JOIN ecus_machine_owners o_${stage} ON o_${stage}.pc_name=m_${stage}.pc_name
    AND (o_${stage}.effective_from IS NULL OR o_${stage}.effective_from<=d.declared_at)
    AND (o_${stage}.effective_to IS NULL OR o_${stage}.effective_to>=d.declared_at)`).join('');
const evidenceSql = `
 SELECT d.id, d.declaration_no AS no, d.declaration_no||'_'||d.branch_code AS key, d.declared_at::text AS day,
   d.tax_code AS mst, d.company_name AS company, d.is_export AS "isExport", a.id::text AS period,
   COALESCE(NULLIF(tm.full_name,''), CASE WHEN d.is_export THEN a.person_export_name ELSE a.person_import_name END, '') AS assignee,
   d.staff_name_snapshot AS staff,d.team_name_snapshot AS team,d.reviewed,d.updated_at::text AS changed,
   d.created_at::text AS enrolled,
   f.is_import_xml AS xml, f.official_local AS "officialLocal", f.draft_fields AS "draftFields",
   f.draft_last_at AS "draftAt",f.provisional_at AS "provisionalAt",f.official_at AS "officialAt",
   f.draft_pc AS "draftPc", f.provisional_pc AS "provisionalPc",f.official_pc AS "officialPc",
   o_draft.staff_name AS draft, o_provisional.staff_name AS provisional, o_official.staff_name AS official,
   s.tax_code IS NOT NULL AS split, c.decision,c.review_meta AS meta, c.decided_at::text AS "decidedAt",
   c.decided_by AS "decidedBy",c.staff_before AS "beforeStaff",c.team_before AS "beforeTeam",
   c.staff_after AS "afterStaff",c.team_after AS "afterTeam",
   EXISTS(SELECT 1 FROM declarations b WHERE b.declaration_no=d.declaration_no AND b.id<>d.id AND b.deleted_at IS NULL) AS ambiguous,
   EXISTS(SELECT 1 FROM declaration_events e WHERE e.declaration_id=d.id AND
     e.event_type IN ('restore','delete.hard','delete.soft')) AS restored,
   EXISTS(SELECT 1 FROM declaration_events e WHERE e.declaration_id=d.id AND
      (e.event_type='operator_decision' OR (e.event_type IN ('manual_patch','bulk_patch') AND
       (e.payload->'changes' @> '[{"field":"nhan_vien"}]'::jsonb OR e.payload->'changes' @> '[{"field":"team"}]'::jsonb)))) AS manual
 FROM declarations d
 JOIN declaration_operators f ON f.declaration_no=d.declaration_no
 LEFT JOIN mst_assignments a ON a.tax_code=d.tax_code AND a.valid_during @> d.declared_at
 LEFT JOIN team_members tm ON tm.id=(CASE WHEN d.is_export THEN a.export_member_id ELSE a.import_member_id END)
 LEFT JOIN mst_operator_modes s ON s.tax_code=d.tax_code
 LEFT JOIN declaration_operator_decisions c ON c.declaration_id=d.id
 ${owners}
 WHERE d.deleted_at IS NULL AND d.declared_at IS NOT NULL AND d.declaration_no<>''`;

type Selection = { from: string; to: string; mst?: string } | { ids: string[] } | { keys: string[] };
export async function readEvidence(db: PgTransactionClient, roster: MachinesRoster, sel: Selection) {
  const byDay = 'from' in sel;
  const condition = byDay
    ? 'd.declared_at BETWEEN $1::date AND $2::date' + (sel.mst ? ' AND d.tax_code=$3' : '')
    : 'ids' in sel ? 'd.id=ANY($1::text[])'
      : "d.declaration_no=ANY($1::text[]) AND (d.declaration_no||'_'||d.branch_code)=ANY($2::text[])";
  const values = byDay ? [sel.from,sel.to,...(sel.mst ? [sel.mst] : [])] :
    'ids' in sel ? [sel.ids] : [sel.keys.map(k=>k.split('_')[0]),sel.keys];
  const {rows} = await db.query<OperatorEvidence>(evidenceSql + ' AND ' + condition, values);
  const cache = new Map<string,string>();
  function canonical(name: string, day: string) {
    if (!name) return '';
    const key = day+'|'+name;
    if (!cache.has(key)) cache.set(key, roster.eligibleOn ? roster.eligibleOn(name,day) :
      roster.countOnlyOn?.(name,day) || !roster.teamOn?.(name,day) ? '' : name);
    return cache.get(key) ?? '';
  }
  for (const row of rows) {
    for (const stage of STAGES) row[stage] = canonical(row[stage],row.day);
    row.assignee = canonical(row.assignee,row.day);
  }
  return rows;
}

export function reliableTime(at: string) {
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(at) && !at.endsWith('00:00:00');
}

export function signalFromEvidence(e: OperatorEvidence): SignalRow | null {
  if (!e.assignee || !e.mst || !e.period || e.split || e.ambiguous || e.xml) return null;
  const official = e.officialLocal && reliableTime(e.officialAt) ? e.official : '';
  const provisional = reliableTime(e.provisionalAt) && (!official || e.provisionalAt <= e.officialAt) ? e.provisional : '';
  const draft = reliableTime(e.draftAt) && (!official || e.draftAt <= e.officialAt) ? e.draft : '';
  if (e.day < FIRST_REVIEW_DAY && (!official || draft !== official || provisional !== official)) return null;
  const { key, no, day, mst, company, isExport, period, assignee } = e;
  return { key, no, day, mst, company, isExport, period, assignee, draft, provisional, official };
}

export async function readSignalRows(db: PgTransactionClient, roster: MachinesRoster, today: string, days: number) {
  const rows = await readEvidence(db,roster,{ from: shiftDay(today,1-days), to: today });
  return rows.map(signalFromEvidence).filter((row): row is SignalRow => row !== null);
}
