import type { Pool } from 'pg';

import { withPgTransaction, type PgTransactionClient } from '../../persistence/postgresTransaction.js';
import { MstAssignmentsHttpError } from './mstAssignmentChanges.js';
import { classifyReapply, type ReapplyCandidate, type ReapplyChange, type ReapplyPlan } from './mstReapplyPlan.js';
import type { Period, RosterMember } from './mstPeriodRules.js';
import { LOCK_MST_ASSIGNMENTS_SQL, MST_ROW_PROJECTION_SQL, READ_ACTIVE_MEMBERS_SQL } from './postgresMstAssignmentsStore.js';

type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;

// SQL của re-apply (design 4.7). Ứng viên: tờ khai chưa xóa của các MST đã chọn, trong khoảng ngày
// nếu có; cờ "đã sửa tay nhân viên" nhìn vào sự kiện manual_patch có changes[].field = 'nhan_vien'
// (đúng hình dạng mà sửa từng dòng của postgresDeclarationsStore ghi).
const READ_REAPPLY_PERIODS_SQL = `${MST_ROW_PROJECTION_SQL} WHERE ma.tax_code = ANY($1::text[])`;

const READ_REAPPLY_CANDIDATES_SQL =
  'SELECT d.id::text AS id, d.declaration_no, d.branch_code, d.tax_code, d.declared_at::text AS declared_at, ' +
  'd.is_export, ' +
  "COALESCE(d.staff_name_snapshot, '') AS staff, " +
  "COALESCE(d.team_name_snapshot, '') AS team, " +
  'd.reviewed, ' +
  'EXISTS (' +
  'SELECT 1 FROM declaration_events e ' +
  "WHERE e.declaration_id = d.id::text AND e.event_type = 'manual_patch' " +
  `AND e.payload -> 'changes' @> '[{"field":"nhan_vien"}]'::jsonb` +
  ') AS staff_edited_by_hand, ' +
  // ecus-operator-attribution design 5.6: auto bảo vệ như actual.
  'EXISTS (SELECT 1 FROM declaration_operator_decisions x ' +
  "WHERE x.declaration_id = d.id::text AND (x.decision IN ('actual', 'auto') OR x.review_meta IS NOT NULL)) AS operator_decided " +
  'FROM declarations d ' +
  'WHERE d.deleted_at IS NULL AND d.tax_code = ANY($1::text[]) ' +
  'AND ($2::date IS NULL OR d.declared_at >= $2::date) ' +
  'AND ($3::date IS NULL OR d.declared_at <= $3::date) ' +
  'ORDER BY d.tax_code, d.declared_at, d.declaration_no';

// Ghi đè người/tổ của đúng các id willChange; phòng thủ lần hai sau classify: không bao giờ chạm
// dòng đã duyệt hoặc đã xóa (design 4.7, rủi ro bảng 9).
const UPDATE_REAPPLY_DECLARATIONS_SQL =
  'UPDATE declarations d SET staff_name_snapshot = u.staff, team_name_snapshot = u.team ' +
  'FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, staff, team) ' +
  'WHERE d.id::text = u.id AND d.deleted_at IS NULL AND d.reviewed = FALSE ' +
  'AND NOT EXISTS (SELECT 1 FROM declaration_operator_decisions c WHERE c.declaration_id=d.id AND c.review_meta IS NOT NULL) ' +
  'RETURNING d.id::text AS id';

const INSERT_REAPPLY_EVENTS_SQL =
  'INSERT INTO declaration_events (declaration_id, event_type, payload, actor_username, occurred_at) ' +
  'SELECT u.id, \'mst_reapply\', u.payload::jsonb, $3, $4::timestamptz ' +
  'FROM unnest($1::text[], $2::text[]) AS u(id, payload)';

export type MstReapplyInput = { msts: string[]; from: string | null; to: string | null; includeManual?: boolean };
export type MstReapplyApplyInput = MstReapplyInput & {
  expectedWillChange: number;
  expectedChangeFingerprint?: string;
  actor: string;
  now: string;
};

type CandidateRow = {
  id?: unknown;
  declaration_no?: unknown;
  branch_code?: unknown;
  tax_code?: unknown;
  declared_at?: unknown;
  is_export?: unknown;
  staff?: unknown;
  team?: unknown;
  reviewed?: unknown;
  staff_edited_by_hand?: unknown;
  operator_decided?: unknown;
};

type PeriodRow = {
  mst?: unknown;
  person_import?: unknown;
  person_export?: unknown;
  team?: unknown;
  effective_from?: unknown;
  effective_to?: unknown;
};

type MemberRow = {
  full_name?: unknown;
  team_name?: unknown;
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

const toBoolean = (value: unknown): boolean => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return ['true', '1', 't'].includes(value.trim().toLowerCase());
  return false;
};

/** Sự kiện của một tờ khai đổi người: key theo format của mapImportedDeclaration; team chỉ khi khác. */
function buildReapplyEventPayload(change: ReapplyChange): Record<string, unknown> {
  const changes: Array<Record<string, string>> = [{ field: 'nhan_vien', before: change.beforeStaff, after: change.afterStaff }];
  if (change.beforeTeam !== change.afterTeam) {
    changes.push({ field: 'team', before: change.beforeTeam, after: change.afterTeam });
  }
  const payload: Record<string, unknown> = { key: change.key, source: 'mst_reapply', mst: change.mst, changes };
  if (change.editedByHand) payload.overrodeManual = true;
  return payload;
}

/**
 * Đường re-apply gán MST cho tờ khai (design 4.7). Preview đọc thường; apply chạy trong MỘT
 * transaction: khóa bảng MST, đọc lại giai đoạn/roster/ứng viên bên trong, classify lại và so
 * với `expectedWillChange` — lệch thì 409 reapply_stale và không ghi gì (không tin số liệu browser).
 */
export class PostgresMstReapplyStore {
  constructor(private readonly pool: PoolLike) {}

  async previewReapply(input: MstReapplyInput): Promise<ReapplyPlan> {
    const { periodsByMst, roster, candidates } = await this.readInputs(this.pool, input);
    return classifyReapply(candidates, periodsByMst, roster, { includeManual: input.includeManual });
  }

  async applyReapply(input: MstReapplyApplyInput): Promise<{ changed: number }> {
    return withPgTransaction(this.pool, async (client) => {
      await client.query(LOCK_MST_ASSIGNMENTS_SQL);
      const { periodsByMst, roster, candidates } = await this.readInputs(client, input);
      const plan = classifyReapply(candidates, periodsByMst, roster, { includeManual: input.includeManual });

      if (plan.willChange !== input.expectedWillChange) {
        throw new MstAssignmentsHttpError(409, 'reapply_stale', 'Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi áp dụng.');
      }
      if (input.expectedChangeFingerprint && plan.changeFingerprint !== input.expectedChangeFingerprint) {
        throw new MstAssignmentsHttpError(409, 'reapply_stale', 'Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi áp dụng.');
      }
      if (plan.changes.length === 0) {
        return { changed: 0 };
      }

      const ids = plan.changes.map((change) => change.id);
      await client.query('SELECT id FROM declarations WHERE id=ANY($1::text[]) ORDER BY id FOR UPDATE',[ids]);
      const updated = await client.query<{ id?: unknown }>(UPDATE_REAPPLY_DECLARATIONS_SQL, [
        ids,
        plan.changes.map((change) => change.afterStaff),
        plan.changes.map((change) => change.afterTeam),
      ]);
      const updatedIds = (updated.rows ?? []).map((row) => text(row.id)).filter(Boolean);
      const updatedSet = new Set(updatedIds);
      const confirmed = plan.changes.filter((change) => updatedSet.has(change.id));
      if (confirmed.length > 0) {
        await client.query(INSERT_REAPPLY_EVENTS_SQL, [
          confirmed.map((change) => change.id),
          confirmed.map((change) => JSON.stringify(buildReapplyEventPayload(change))),
          input.actor,
          input.now,
        ]);
      }
      return { changed: confirmed.length };
    });
  }

  /** Ba câu đọc của cả preview lẫn apply: giai đoạn của các MST, roster đang hoạt động, ứng viên. */
  private async readInputs(
    client: PgTransactionClient,
    input: MstReapplyInput,
  ): Promise<{ periodsByMst: Map<string, Period[]>; roster: RosterMember[]; candidates: ReapplyCandidate[] }> {
    const periodsResult = await client.query<PeriodRow>(READ_REAPPLY_PERIODS_SQL, [input.msts]);
    const membersResult = await client.query<MemberRow>(READ_ACTIVE_MEMBERS_SQL);
    const candidatesResult = await client.query<CandidateRow>(READ_REAPPLY_CANDIDATES_SQL, [input.msts, input.from, input.to]);

    const periodsByMst = new Map<string, Period[]>();
    for (const row of periodsResult.rows ?? []) {
      const period: Period = {
        mst: text(row.mst),
        effective_from: text(row.effective_from),
        effective_to: text(row.effective_to),
        person_import: text(row.person_import),
        person_export: text(row.person_export),
        team: text(row.team),
      };
      const periods = periodsByMst.get(period.mst) ?? [];
      periods.push(period);
      periodsByMst.set(period.mst, periods);
    }

    const roster: RosterMember[] = (membersResult.rows ?? [])
      .map((row) => ({ full_name: text(row.full_name), team_name: text(row.team_name) }))
      .filter((member) => member.full_name !== '');

    const candidates: ReapplyCandidate[] = (candidatesResult.rows ?? []).map((row) => ({
      id: text(row.id),
      declaration_no: text(row.declaration_no),
      branch_code: text(row.branch_code),
      tax_code: text(row.tax_code),
      declared_at: text(row.declared_at),
      is_export: toBoolean(row.is_export),
      staff: text(row.staff),
      team: text(row.team),
      reviewed: toBoolean(row.reviewed),
      staff_edited_by_hand: toBoolean(row.staff_edited_by_hand),
      operator_decided: toBoolean(row.operator_decided),
    }));

    return { periodsByMst, roster, candidates };
  }
}
