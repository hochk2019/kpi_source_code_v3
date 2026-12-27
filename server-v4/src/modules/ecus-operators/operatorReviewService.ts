import { withPgTransaction, type PgTransactionClient, type PgTransactionPool } from '../../persistence/postgresTransaction.js';
import type { MachinesRoster } from './ecusOperatorsService.js';
import { FIRST_REVIEW_DAY, readEvidence, reliableTime, shiftDay, vietnamDay, type OperatorEvidence } from './operatorEvidence.js';
import { EcusOperatorsHttpError } from './machinePlan.js';
import {
  classifyOperatorReview, defaultSettings, mayAutoApply, parseOperatorSettings, REVIEW_SETTINGS_KEY, reviewToken, validDay,
  type ReviewProposal, type ReviewSettings, type ReviewSource,
} from './operatorReviewPlan.js';

type ReviewMeta = {
  version: 1;
  source: Exclude<ReviewSource, 'suggestion'>;
  kind: ReviewProposal['kind'];
  reason: string;
  evidence: ReturnType<typeof evidenceDetails>;
};

function conflict(message = 'Dữ liệu tờ đã thay đổi. Tải lại trước khi xác nhận.') {
  return new EcusOperatorsHttpError(409, 'review_stale', message);
}

export async function readOperatorReviewSettings(db: PgTransactionClient, lock = false): Promise<ReviewSettings> {
  const {rows} = await db.query<{document: ReviewSettings}>(
    'SELECT document FROM config_documents WHERE config_key=$1' + (lock ? ' FOR SHARE' : ''), [REVIEW_SETTINGS_KEY],
  );
  return rows[0]?.document ?? defaultSettings;
}

export async function saveOperatorReviewSettings(db: PgTransactionClient, data: Record<string, unknown>, now: Date, actor: string) {
  const settings = parseOperatorSettings(data, now, actor);
  await db.query(`
    INSERT INTO config_documents(config_key, document) VALUES ($1,$2::jsonb)
    ON CONFLICT (config_key) DO UPDATE SET document=EXCLUDED.document`,
    [REVIEW_SETTINGS_KEY,JSON.stringify(settings)]);
  return settings;
}

function evidenceDetails(e: OperatorEvidence) {
  const localDraft = e.draft && reliableTime(e.draftAt);
  return {
    assignee: e.assignee, period: e.period,
    draft: { person: e.xml ? '' : e.draft || '', pc: e.draftPc || '', at: e.draftAt || '', fields: e.draftFields },
    provisional: { person: !e.xml || reliableTime(e.provisionalAt) ? e.provisional || '' : '', pc: e.provisionalPc || '', at: e.provisionalAt || '' },
    official: { person: !e.xml || e.officialLocal ? e.official || '' : '', pc: e.officialPc || '', at: e.officialAt || '' },
    localDraftEditor: e.xml && localDraft ? e.draft : '',
    xml: e.xml,
  };
}

function verifiedPeople(e: OperatorEvidence) {
  const { draft, provisional, official, localDraftEditor } = evidenceDetails(e);
  return [...new Set([e.assignee,draft.person,localDraftEditor,provisional.person,official.person].filter(Boolean))];
}

function viewOf(e: OperatorEvidence, proposal: ReviewProposal | null, settings: ReviewSettings, previewSplit: boolean) {
  const meta = e.meta as ReviewMeta | null;
  if ((e.split && !previewSplit && !meta) || (!meta && ((settings.mode === 'off' && !previewSplit) || !proposal))) return null;
  const caseKind = meta?.kind ?? proposal?.kind;
  const source = meta?.source ?? 'suggestion';
  const protectedCase = Boolean(e.reviewed || e.manual || e.ambiguous || (e.decision && !meta) ||
    (meta && (e.staff !== e.afterStaff || e.team !== e.afterTeam)));
  const details = evidenceDetails(e);
  // jsonb đổi thứ tự khóa, so theo giá trị thay vì thứ tự đọc.
  const evidenceChanged = Boolean(meta && JSON.stringify(sortFields(meta.evidence)) !== JSON.stringify(sortFields(details)));
  const canDecide = !protectedCase && !previewSplit && !e.split && Boolean(e.assignee) && e.day >= FIRST_REVIEW_DAY;
  const choices = verifiedPeople(e);
  return {
    key: e.key, no: e.no, day: e.day, mst: e.mst, company: e.company, isExport: e.isExport,
    assignee: e.assignee, staff: e.staff, team: e.team, target: proposal?.target ?? '', kind: caseKind, source,
    legacy: e.day < FIRST_REVIEW_DAY, split: e.split, protected: protectedCase, token: reviewToken(e),
    reason: meta?.reason ?? proposal?.reason, evidence: details, evidenceChanged, choices,
    canDecide, canUndo: canDecide && Boolean(meta && source !== 'undo'),
    beforeStaff: meta ? e.beforeStaff : '', beforeTeam: meta ? e.beforeTeam : '',
    decidedAt: meta ? e.decidedAt : null, decidedBy: meta ? e.decidedBy : null,
  };
}

function sortFields(value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value).sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => [k,sortFields(v)]));
  }
  return value;
}

export async function readOperatorReviewCases(
  db: PgTransactionClient, roster: MachinesRoster, params: Record<string, unknown>, now: Date,
) {
  const settings = await readOperatorReviewSettings(db);
  const today = vietnamDay(now);
  const from = params.from === undefined ? shiftDay(today,-89) : params.from;
  const to = params.to === undefined ? today : params.to;
  if (!validDay(from) || !validDay(to) || from > to || to > today || (Date.parse(to)-Date.parse(from))/86400000 >= 366) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Chọn khoảng xem tối đa 366 ngày và không vượt hôm nay.');
  }
  const key = typeof params.key === 'string' ? params.key : '';
  if (key && (key.length > 90 || !/^\d+_[^_]*$/.test(key))) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Số tờ khai hoặc nhánh chưa hợp lệ.');
  }
  const mst = typeof params.mst === 'string' ? params.mst.trim() : '';
  if (mst && !/^(?:\d{10}|\d{12}|\d{13})$/.test(mst)) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Mã số thuế chưa hợp lệ.');
  }
  const showSplit = Boolean(mst && params.previewSplit === '1');
  const page = Math.min(2000, Math.max(1, Math.floor(Number(params.page)) || 1));
  const source = typeof params.source === 'string' ? params.source : '';
  const filter = typeof params.kind === 'string' ? params.kind : '';
  const rows = await readEvidence(db,roster,key ? { keys:[key] } : { from,to,mst });
  const matches = rows
    .map(e => viewOf(e,classifyOperatorReview(e),settings,showSplit))
    .filter(item => item !== null)
    .filter(item => (!source || item.source === source) && (!filter || item.kind === filter));
  matches.sort((a,b) => b.day.localeCompare(a.day) || b.key.localeCompare(a.key));
  const size = 30;
  const current = Math.min(page,Math.max(1,Math.ceil(matches.length/size)));
  return { items: matches.slice((current-1)*size,current*size), total: matches.length, page: current, size };
}

type Change = { e: OperatorEvidence; staff: string; team: string; meta: ReviewMeta };

function historyPayload({e,staff,team,meta}: Change) {
  const action = meta.source === 'auto' ? 'Tự động' : meta.source === 'undo' ? 'Hoàn tác' : 'Chốt tay';
  const changes = [
    { field:'Xử lý lệch ECUS',before:'',after:action + '. ' + meta.reason },
    ...((staff !== e.staff) ? [{field:'nhan_vien',before:e.staff,after:staff}] : []),
    ...((team !== e.team) ? [{field:'team',before:e.team,after:team}] : []),
  ];
  return { ...meta,key:e.key,beforeStaff:e.staff,beforeTeam:e.team,afterStaff:staff,afterTeam:team,changes };
}

async function saveChanges(db: PgTransactionClient, changes: Change[], actor: string, now: string) {
  if (!changes.length) return 0;
  const entries = changes.map(({e,staff,team,meta}) => ({
    id: e.id,
    decision: staff !== e.assignee ? 'actual' : 'keep',
    before_staff: e.meta ? e.beforeStaff : e.staff,
    before_team: e.meta ? e.beforeTeam : e.team,
    staff,team,meta,
  }));
  const saved = await db.query<{declaration_id: string}>(`
    INSERT INTO declaration_operator_decisions
      (declaration_id,decision,staff_before,team_before,staff_after,team_after,decided_by,decided_at,review_meta)
    SELECT v.id,v.decision,v.before_staff,v.before_team,v.staff,v.team,$2,$3::timestamptz,v.meta
    FROM jsonb_to_recordset($1::jsonb)
      AS v(id text,decision text,before_staff text,before_team text,staff text,team text,meta jsonb)
    JOIN declarations d ON d.id=v.id AND d.deleted_at IS NULL AND NOT d.reviewed
    WHERE NOT EXISTS(SELECT 1 FROM mst_operator_modes s WHERE s.tax_code=d.tax_code)
    ON CONFLICT (declaration_id) DO UPDATE SET decision=EXCLUDED.decision, staff_after=EXCLUDED.staff_after,
      team_after=EXCLUDED.team_after, decided_by=EXCLUDED.decided_by, decided_at=EXCLUDED.decided_at, review_meta=EXCLUDED.review_meta
    WHERE declaration_operator_decisions.review_meta IS NOT NULL AND EXCLUDED.review_meta->>'source'<>'auto'
    RETURNING declaration_id`,[JSON.stringify(entries),actor,now]);
  const ids = new Set(saved.rows.map(r=>r.declaration_id));
  const applied = changes.filter(c=>ids.has(c.e.id));
  if (!applied.length) return 0;

  const moves = applied.filter(({ e, staff, team }) => staff !== e.staff || team !== e.team);
  if (moves.length) {
    await db.query(`
      UPDATE declarations d SET staff_name_snapshot=u.staff,team_name_snapshot=u.team
      FROM unnest($1::text[],$2::text[],$3::text[]) u(id,staff,team) WHERE d.id=u.id`,
      [moves.map(c=>c.e.id),moves.map(c=>c.staff),moves.map(c=>c.team)]);
  }
  await db.query(`
    INSERT INTO declaration_events(declaration_id,event_type,payload,actor_username,occurred_at)
    SELECT u.id,'operator_review',u.payload::jsonb,$3,$4::timestamptz
    FROM unnest($1::text[],$2::text[]) u(id,payload)`, [
    applied.map(c=>c.e.id), applied.map(change=>JSON.stringify(historyPayload(change))),actor,now]);
  return applied.length;
}

function toChange(
  e: OperatorEvidence, staff: string, team: string, kind: ReviewMeta['kind'], source: ReviewMeta['source'], reason: string,
): Change {
  return { e,staff,team,meta: { version:1, source, kind, reason, evidence: evidenceDetails(e) } };
}

export async function applyAutomaticReview(
  pool: PgTransactionPool, roster: MachinesRoster, keys: readonly string[], now = new Date(),
): Promise<number> {
  if (!keys.length) return 0;
  const initial = await readOperatorReviewSettings(pool);
  if (initial.mode !== 'auto') return 0;
  let changed = 0;
  const unique = [...new Set(keys)].sort();
  // Giữ giao dịch ngắn. Tờ chốt sau khi đồng bộ sẽ được kiểm tra lại sau khi khóa.
  for (let i=0;i<unique.length;i+=200) {
    const batch = unique.slice(i,i+200);
    changed += await withPgTransaction(pool,async db=>{
      const settings = await readOperatorReviewSettings(db,true);
      if (settings.mode !== 'auto' || settings.updatedAt !== initial.updatedAt || !settings.enabledAt) return 0;
      const {rows} = await db.query<{id: string}>(`
        SELECT d.id FROM declarations d
        WHERE d.declaration_no=ANY($1::text[]) AND (d.declaration_no||'_'||d.branch_code)=ANY($2::text[])
          AND d.deleted_at IS NULL AND NOT d.reviewed AND d.declared_at >= $3::date AND d.created_at >= $4::timestamptz
          AND ($5::boolean OR d.tax_code=ANY($6::text[]))
          AND NOT EXISTS(SELECT 1 FROM declaration_operator_decisions c WHERE c.declaration_id=d.id)
          AND NOT EXISTS(SELECT 1 FROM mst_operator_modes s WHERE s.tax_code=d.tax_code)
        ORDER BY d.id FOR UPDATE OF d`, [batch.map(key=>key.split('_')[0]),batch,settings.from,settings.enabledAt,
        settings.scope === 'all',settings.taxCodes]);
      if (!rows.length) return 0;
      const evidence = await readEvidence(db,roster,{ ids:rows.map(r=>r.id) });
      const changes: Change[] = [];
      for (const e of evidence) {
        const p = classifyOperatorReview(e);
        if (!p || !mayAutoApply(e,p,settings)) continue;
        const team = p.target === e.staff ? e.team : roster.teamOn?.(p.target,e.day);
        if (!team) continue;
        changes.push(toChange(e,p.target,team,p.kind,'auto',p.reason));
      }
      return saveChanges(db,changes,'system-ecus',now.toISOString());
    });
  }
  return changed;
}

export async function decideOperatorReview(
  pool: PgTransactionPool, roster: MachinesRoster, body: Record<string, unknown>, actor: string, now: Date,
) {
  const { key, token, action } = body;
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (typeof key !== 'string' || key.length > 90 || !/^\d+_[^_]*$/.test(key) ||
    typeof token !== 'string' || !/^[0-9a-f]{40}$/.test(token) ||
    (action !== 'keep' && action !== 'assign' && action !== 'undo') || reason.length > 500 || (action !== 'keep' && !reason)) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Kiểm tra lựa chọn và ghi lý do khi chọn người khác hoặc hoàn tác.');
  }
  return withPgTransaction(pool,async db=>{
    const {rows} = await db.query<{id:string}>(`
      SELECT d.id FROM declarations d WHERE d.declaration_no=$1 AND d.declaration_no||'_'||d.branch_code=$2
        AND d.deleted_at IS NULL ORDER BY d.id FOR UPDATE OF d`,[key.split('_')[0],key]);
    if (rows.length !== 1) throw conflict();
    const [e] = await readEvidence(db,roster,{ids:[rows[0].id]});
    if (!e || reviewToken(e) !== token || e.reviewed || e.split || e.ambiguous || e.day < FIRST_REVIEW_DAY ||
      e.manual || (e.decision && !e.meta)) throw conflict('Tờ đã được bảo vệ hoặc bằng chứng đã đổi. Tải lại để kiểm tra.');
    const p = classifyOperatorReview(e);
    if (!p && !e.meta) throw conflict();
    const meta = e.meta as ReviewMeta | null;
    const kind = meta?.kind ?? p?.kind ?? 'review';
    if (meta && (e.staff !== e.afterStaff || e.team !== e.afterTeam)) throw conflict();
    let staff = e.assignee;
    let team = staff === e.staff ? e.team : roster.teamOn?.(staff,e.day) || '';
    if (action === 'undo') {
      if (!meta || meta.source === 'undo') throw conflict();
      staff = e.beforeStaff;
      team = e.beforeTeam;
    } else if (action === 'assign') {
      staff = typeof body.staff === 'string' ? body.staff.trim() : '';
      team = roster.teamOn?.(staff,e.day) || '';
      if (!staff || !verifiedPeople(e).includes(staff) || !team) {
        throw new EcusOperatorsHttpError(400,'invalid_request','Chọn một người đã xác định được trong bằng chứng của tờ.');
      }
    }
    if (action === 'keep' && (!staff || !team)) throw conflict('Chưa xác định được người phụ trách và tổ tại ngày khai.');
    const change = toChange(e,staff,team,kind,action === 'undo' ? 'undo' : 'manual',
      reason || 'Quản trị viên xác nhận giữ người phụ trách.');
    if (await saveChanges(db,[change],actor,now.toISOString()) !== 1) throw conflict();
    return { ok:true };
  });
}
