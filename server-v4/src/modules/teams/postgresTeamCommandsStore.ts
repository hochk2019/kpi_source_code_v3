/**
 * postgresTeamCommandsStore.ts — spec team-roster-upgrade, design mục 5.1 và 5.2.
 * Task B1: các hằng SQL đọc và rowsToRosterState (thuần).
 * Task B2: PostgresTeamCommandsStore — applyCommand/previewMove/readHistory/readOverviewFacts.
 */

import { randomUUID } from 'node:crypto';

import type { Pool } from 'pg';

import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { withPgTransaction, type PgTransactionClient } from '../../persistence/postgresTransaction.js';
import { normalizePersonName } from '../mst-assignments/mstAssignmentChanges.js';
import { syncMstAssignmentsWithRoster, type MstRosterSyncResult } from '../mst-assignments/mstRosterSync.js';
import { LOCK_TEAM_ROSTER_SQL } from './postgresTeamsStore.js';
import type { TeamRoster } from './teamRosterDocument.js';
import {
  applyTeamCommand as planCommand,
  TeamPlanError,
  toRosterDocument,
  type MemberState,
  type MembershipState,
  type PlanEffect,
  type RosterState,
  type TeamCommand,
  type TeamState,
} from './teamRosterPlan.js';

type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;

export const READ_TEAM_ROWS_SQL =
  'SELECT id, legacy_team_id, lead_member_key, active, name, kind ' +
  "FROM teams WHERE snapshot_key = 'active' ORDER BY sort_order, name";

export const READ_TEAM_MEMBER_ROWS_SQL =
  'SELECT id, legacy_member_id, team_id, full_name, notes, aliases, active, left_on::text AS left_on ' +
  "FROM team_members WHERE snapshot_key = 'active'";

export const READ_TEAM_MEMBERSHIP_ROWS_SQL =
  'SELECT m.member_id, m.team_id, lower(m.valid_during)::text AS from_day, ' +
  'CASE WHEN upper_inf(m.valid_during) THEN NULL ELSE (upper(m.valid_during) - 1)::text END AS to_day ' +
  'FROM team_memberships m ORDER BY m.member_id, lower(m.valid_during) NULLS FIRST';

export const READ_TEAM_REVISION_SQL = 'SELECT COALESCE(MAX(id), 0)::int AS revision FROM team_events';

// --- SQL ghi của applyCommand (design 5.2 bước 5-7). Mọi câu đều tham số hóa, không nội suy giá trị.

const UPSERT_COMMAND_TEAM_SQL =
  'INSERT INTO teams (id, snapshot_key, legacy_team_id, name, sort_order, active, lead_member_key, kind, updated_at) ' +
  'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ' +
  'ON CONFLICT (id) DO UPDATE SET legacy_team_id = EXCLUDED.legacy_team_id, name = EXCLUDED.name, ' +
  'sort_order = EXCLUDED.sort_order, active = EXCLUDED.active, lead_member_key = EXCLUDED.lead_member_key, ' +
  'kind = EXCLUDED.kind, updated_at = EXCLUDED.updated_at';

const UPSERT_COMMAND_MEMBER_SQL =
  'INSERT INTO team_members (id, team_id, snapshot_key, legacy_member_id, full_name, notes, aliases, sort_order, active, left_on, updated_at) ' +
  'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) ' +
  'ON CONFLICT (id) DO UPDATE SET team_id = EXCLUDED.team_id, legacy_member_id = EXCLUDED.legacy_member_id, ' +
  'full_name = EXCLUDED.full_name, notes = EXCLUDED.notes, aliases = EXCLUDED.aliases, ' +
  'sort_order = EXCLUDED.sort_order, active = EXCLUDED.active, left_on = EXCLUDED.left_on, updated_at = EXCLUDED.updated_at';

const DELETE_MEMBER_ROW_SQL = 'DELETE FROM team_members WHERE id = $1';
const DELETE_ALL_MEMBERSHIPS_SQL = 'DELETE FROM team_memberships';

// Period [from, to] gồm cả hai đầu; lưu daterange nửa mở [from, to + 1 ngày), đầu rỗng là vô hạn
// (đối xứng với câu đọc ở mục 5.1: upper - 1 ngày).
const INSERT_MEMBERSHIP_SQL =
  'INSERT INTO team_memberships (member_id, team_id, valid_during) VALUES ($1, $2, daterange($3::date, $4::date))';

const INSERT_TEAM_EVENT_SQL =
  'INSERT INTO team_events (event_type, payload, actor_username, occurred_at) VALUES ($1, $2::jsonb, $3, $4::timestamptz)';

// Guard của removeMember (design 5.2 bước 4): MST theo mã dòng HOẶC theo tên; tờ khai theo tên; tài khoản theo legacy id.
const COUNT_MST_REFERENCES_SQL =
  'SELECT COUNT(*)::int AS count FROM mst_assignments ' +
  'WHERE import_member_id = $1 OR export_member_id = $1 ' +
  'OR lower(person_import_name) = ANY($2::text[]) OR lower(person_export_name) = ANY($2::text[])';

const COUNT_DECLARATION_REFERENCES_SQL =
  'SELECT COUNT(*)::int AS count FROM declarations WHERE deleted_at IS NULL AND lower(staff_name_snapshot) = ANY($1::text[])';

const COUNT_ACCOUNT_REFERENCES_SQL = 'SELECT COUNT(*)::int AS count FROM auth_accounts WHERE member_id = $1';

// Ứng viên đóng dấu lại tổ khi chuyển tổ (design 5.2): tờ khai chưa xóa, từ ngày chuyển trở đi,
// của đúng các tên (tên mới + tên gọi khác, so chữ thường).
const READ_MOVE_CANDIDATES_SQL =
  "SELECT d.id::text AS id, d.declaration_no, d.branch_code, COALESCE(d.team_name_snapshot, '') AS team, d.reviewed " +
  'FROM declarations d ' +
  'WHERE d.deleted_at IS NULL AND d.declared_at >= $1::date AND lower(d.staff_name_snapshot) = ANY($2::text[])';

// Sửa ngày giai đoạn (team-roster-manager-dates 2.6): hiệu ứng có toDate thì dải ứng viên khép kín cả hai đầu.
const READ_RANGE_CANDIDATES_SQL =
  "SELECT d.id::text AS id, d.declaration_no, d.branch_code, COALESCE(d.team_name_snapshot, '') AS team, d.reviewed " +
  'FROM declarations d ' +
  'WHERE d.deleted_at IS NULL AND d.declared_at >= $1::date AND lower(d.staff_name_snapshot) = ANY($2::text[]) ' +
  'AND d.declared_at <= $3::date';

// Phòng thủ lần hai: không bao giờ chạm tờ khai đã rà soát hoặc đã xóa.
const UPDATE_MOVE_DECLARATIONS_SQL =
  'UPDATE declarations d SET team_name_snapshot = $2 ' +
  'WHERE d.id::text = ANY($1::text[]) AND d.deleted_at IS NULL AND d.reviewed = FALSE ' +
  'RETURNING d.id::text AS id';

const INSERT_MOVE_DECLARATION_EVENTS_SQL =
  'INSERT INTO declaration_events (declaration_id, event_type, payload, actor_username, occurred_at) ' +
  "SELECT u.id, 'team_move', u.payload::jsonb, $3, $4::timestamptz " +
  'FROM unnest($1::text[], $2::text[]) AS u(id, payload)';

const RENAME_TEAM_DECLARATIONS_SQL = 'UPDATE declarations SET team_name_snapshot = $2 WHERE lower(team_name_snapshot) = lower($1)';
const RENAME_TEAM_ADJUSTMENTS_SQL = 'UPDATE kpi_adjustments SET team_name_snapshot = $2 WHERE lower(team_name_snapshot) = lower($1)';
const COUNT_TEAMS_WITH_NAME_SQL =
  "SELECT COUNT(*)::int AS count FROM teams WHERE snapshot_key = 'active' AND lower(name) = lower($1) AND legacy_team_id <> $2";
const RENAME_TEAM_ACCOUNTS_SQL = 'UPDATE auth_accounts SET team_name = $1 WHERE team_id = $2';
const RENAME_MEMBER_ACCOUNTS_SQL = 'UPDATE auth_accounts SET member_name = $2 WHERE member_id = $1';

const READ_TEAM_HISTORY_SQL =
  'SELECT id, event_type, payload, actor_username, occurred_at ' +
  'FROM team_events WHERE ($2::bigint IS NULL OR id < $2) ORDER BY id DESC LIMIT $1';

const READ_RUNNING_MST_SQL = 'SELECT tax_code, person_import_name, person_export_name FROM mst_assignments WHERE valid_during @> $1::date';

const READ_STAFF_COUNTS_SQL =
  'SELECT staff_name_snapshot AS name, COUNT(*)::int AS declarations, MAX(declared_at)::text AS last_date ' +
  'FROM declarations ' +
  "WHERE deleted_at IS NULL AND COALESCE(staff_name_snapshot, '') <> '' AND declared_at >= ($1::date - 365) " +
  'GROUP BY staff_name_snapshot';

export type TeamRosterRowSets = {
  teams: unknown;
  members: unknown;
  memberships: unknown;
};

/**
 * Dựng RosterState từ các dòng SQL của mục 5.1. Id trong state là legacy id (id mà giao diện
 * biết); id dòng (row id) chỉ dùng để nối team_id/member_id giữa các bảng, và làm dự phòng khi
 * legacy id trống. Dòng không nối được (membership trỏ member/team không có, member trỏ team
 * không có) bị bỏ qua.
 */
export function rowsToRosterState(rows: TeamRosterRowSets): RosterState {
  const teamLegacyByRowId = new Map<string, string>();
  const teams: TeamState[] = [];
  for (const row of Array.isArray(rows.teams) ? rows.teams : []) {
    const rowId = text((row as Record<string, unknown>)?.id);
    const legacy = text((row as Record<string, unknown>)?.legacy_team_id) || rowId;
    if (!rowId || !legacy) {
      continue;
    }
    teamLegacyByRowId.set(rowId, legacy);
    const kind = text((row as Record<string, unknown>)?.kind) === 'management' ? 'management' : 'team';
    teams.push({
      id: legacy,
      name: text((row as Record<string, unknown>)?.name),
      active: isActive((row as Record<string, unknown>)?.active),
      leadMemberId: text((row as Record<string, unknown>)?.lead_member_key) || null,
      kind,
    });
  }
  const activeManagement = teams.filter((t) => t.active && t.kind === 'management');
  if (activeManagement.length > 0) {
    const rest = teams.filter((t) => !(t.active && t.kind === 'management'));
    teams.length = 0;
    teams.push(...activeManagement, ...rest);
  }

  const memberLegacyByRowId = new Map<string, string>();
  const members: MemberState[] = [];
  for (const row of Array.isArray(rows.members) ? rows.members : []) {
    const record = row as Record<string, unknown>;
    const rowId = text(record?.id);
    const legacy = text(record?.legacy_member_id) || rowId;
    const teamId = teamLegacyByRowId.get(text(record?.team_id));
    if (!rowId || !legacy || !teamId) {
      continue;
    }
    memberLegacyByRowId.set(rowId, legacy);
    members.push({
      id: legacy,
      name: text(record?.full_name),
      notes: text(record?.notes),
      aliases: aliasesOf(record?.aliases),
      active: isActive(record?.active),
      teamId,
      leftOn: text(record?.left_on) || null,
    });
  }

  const memberships: MembershipState[] = [];
  for (const row of Array.isArray(rows.memberships) ? rows.memberships : []) {
    const record = row as Record<string, unknown>;
    const memberId = memberLegacyByRowId.get(text(record?.member_id));
    const teamId = teamLegacyByRowId.get(text(record?.team_id));
    if (!memberId || !teamId) {
      continue;
    }
    memberships.push({
      memberId,
      teamId,
      from: text(record?.from_day) || null,
      to: text(record?.to_day) || null,
    });
  }

  return { teams, members, memberships };
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isActive(value: unknown): boolean {
  return value === true || value === 1 || value === '1';
}

function aliasesOf(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((entry) => text(entry)).filter((entry) => entry.length > 0);
}

// --- Store (design 5.2). Id trong state/interface là legacy id; mã dòng (row id) chỉ là khóa nội bộ:
// tra từ chính các dòng đã đọc khi persist và khi guard MST.

export type TeamEventRecord = { id: number; type: string; payload: Record<string, unknown>; actor: string; at: string };

export type ApplyTeamCommandInput = {
  command: TeamCommand;
  expectedRevision: number;
  actor: string;
  today: string;
  now: string;
};

export type ApplyTeamCommandResult = { roster: TeamRoster; mstSync: MstRosterSyncResult; declarations: number };

type MoveCandidateRow = { id?: unknown; declaration_no?: unknown; branch_code?: unknown; team?: unknown; reviewed?: unknown };

type MoveCandidate = { id: string; declarationNo: string; branchCode: string; team: string; reviewed: boolean };

const toBoolean = (value: unknown): boolean => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return ['true', '1', 't'].includes(value.trim().toLowerCase());
  return false;
};

const countOf = (rows: unknown): number => {
  const first = Array.isArray(rows) ? (rows[0] as Record<string, unknown> | undefined) : undefined;
  const value = first?.count;
  return typeof value === 'number' ? value : Number.parseInt(`${value ?? 0}`, 10) || 0;
};

/** Ngày kế tiếp của một ngày yyyy-mm-dd (đầu-cuối period là inclusive, daterange lưu nửa mở). */
const dayAfter = (ymd: string): string => {
  const date = new Date(ymd + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

async function readRevision(client: PgTransactionClient): Promise<number> {
  const result = await client.query(READ_TEAM_REVISION_SQL);
  const row = (result.rows?.[0] ?? {}) as Record<string, unknown>;
  return typeof row.revision === 'number' ? row.revision : Number.parseInt(`${row.revision ?? 0}`, 10) || 0;
}

async function readRowSets(client: PgTransactionClient): Promise<{ teams: unknown[]; members: unknown[]; memberships: unknown[] }> {
  const teams = await client.query(READ_TEAM_ROWS_SQL);
  const members = await client.query(READ_TEAM_MEMBER_ROWS_SQL);
  const memberships = await client.query(READ_TEAM_MEMBERSHIP_ROWS_SQL);
  return { teams: teams.rows ?? [], members: members.rows ?? [], memberships: memberships.rows ?? [] };
}

/** legacy id -> mã dòng, từ chính các dòng SQL (legacy rỗng thì dự phòng bằng mã dòng, đúng rowsToRosterState). */
function rowIdLookup(rows: unknown[], legacyKey: 'legacy_team_id' | 'legacy_member_id'): Map<string, string> {
  const lookup = new Map<string, string>();
  for (const row of rows) {
    const record = row as Record<string, unknown>;
    const rowId = typeof record.id === 'string' ? record.id : '';
    const legacy = (typeof record[legacyKey] === 'string' ? (record[legacyKey] as string) : '') || rowId;
    if (rowId && legacy) lookup.set(legacy, rowId);
  }
  return lookup;
}

function candidatesOf(rows: unknown[]): MoveCandidate[] {
  return (rows as MoveCandidateRow[]).map((row) => ({
    id: typeof row.id === 'string' ? row.id.trim() : '',
    declarationNo: typeof row.declaration_no === 'string' ? row.declaration_no : '',
    branchCode: typeof row.branch_code === 'string' ? row.branch_code : '',
    team: typeof row.team === 'string' ? row.team : '',
    reviewed: toBoolean(row.reviewed),
  }));
}

function splitMoveCandidates(candidates: MoveCandidate[], toTeam: string): { willChange: MoveCandidate[]; skippedReviewed: MoveCandidate[] } {
  const target = normalizePersonName(toTeam);
  const differs = (row: MoveCandidate) => normalizePersonName(row.team) !== target;
  return {
    willChange: candidates.filter((row) => !row.reviewed && differs(row)),
    skippedReviewed: candidates.filter((row) => row.reviewed && differs(row)),
  };
}

function restampFingerprint(rows: MoveCandidate[], toTeam: string): string {
  return rows
    .map((row) => [row.id, row.declarationNo, row.team, toTeam].join('\u001f'))
    .sort()
    .join('\u001e');
}

/**
 * Kho lệnh Tổ đội (design 5.2). applyCommand chạy trong MỘT transaction: khóa roster, so revision,
 * lập kế hoạch bằng applyTeamCommand thuần, guard các hiệu ứng có thể từ chối TRƯỚC khi ghi,
 * persist state mới, ghi hiệu ứng, chèn team_events, đồng bộ MST, đọc lại document với revision mới.
 */
export class PostgresTeamCommandsStore {
  constructor(private readonly pool: PoolLike) {}

  async applyCommand(input: ApplyTeamCommandInput): Promise<ApplyTeamCommandResult> {
    return withPgTransaction(this.pool, async (client) => {
      await client.query(LOCK_TEAM_ROSTER_SQL);

      const revision = await readRevision(client);
      if (revision !== input.expectedRevision) {
        throw new TeamPlanError(409, 'roster_stale', 'Tổ đội vừa được người khác sửa. Tải lại rồi thực hiện lại.');
      }

      const rowSets = await readRowSets(client);
      const state = rowsToRosterState(rowSets);
      const plan = planCommand(state, input.command, { today: input.today });
      const teamRowIds = rowIdLookup(rowSets.teams, 'legacy_team_id');
      const memberRowIds = rowIdLookup(rowSets.members, 'legacy_member_id');

      // Bước 4: hiệu ứng có thể từ chối, trước mọi câu ghi. Ứng viên chuyển tổ đọc lần đầu ở đây
      // và được giữ lại cho bước ghi — lệch expected thì preview_stale và rollback không ghi gì.
      const restampRows = new Map<PlanEffect, MoveCandidate[]>();
      for (const effect of plan.effects) {
        if (effect.type === 'guardUnused') {
          await this.guardUnused(client, effect, memberRowIds);
        }
        if (effect.type === 'restampDeclarations') {
          const rows = await this.readMoveCandidates(client, effect);
          const { willChange } = splitMoveCandidates(rows, effect.toTeam);
          if (effect.expected !== willChange.length) {
            throw new TeamPlanError(409, 'preview_stale', 'Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi thực hiện.');
          }
          if (effect.expectedFingerprint && restampFingerprint(willChange, effect.toTeam) !== effect.expectedFingerprint) {
            throw new TeamPlanError(409, 'preview_stale', 'Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi thực hiện.');
          }
          restampRows.set(effect, willChange);
        }
      }

      // Bước 5: persist state — upsert tổ, upsert nhân viên, xóa dòng removeMember, dựng lại periods.
      const finalTeamRowIds = new Map<string, string>();
      const finalMemberRowIds = new Map<string, string>();
      for (const [index, team] of plan.state.teams.entries()) {
        const rowId = teamRowIds.get(team.id) ?? randomUUID();
        finalTeamRowIds.set(team.id, rowId);
        await client.query(UPSERT_COMMAND_TEAM_SQL, [
          rowId,
          'active',
          team.id,
          team.name,
          index,
          team.active ? 1 : 0,
          team.leadMemberId ?? '',
          team.kind === 'management' ? 'management' : 'team',
          input.now,
        ]);
      }

      const memberIndexByTeam = new Map<string, number>();
      for (const member of plan.state.members) {
        const index = memberIndexByTeam.get(member.teamId) ?? 0;
        memberIndexByTeam.set(member.teamId, index + 1);
        const rowId = memberRowIds.get(member.id) ?? randomUUID();
        finalMemberRowIds.set(member.id, rowId);
        await client.query(UPSERT_COMMAND_MEMBER_SQL, [
          rowId,
          finalTeamRowIds.get(member.teamId) ?? '',
          'active',
          member.id,
          member.name,
          member.notes ?? '',
          JSON.stringify(member.aliases),
          index,
          member.active ? 1 : 0,
          member.leftOn,
          input.now,
        ]);
      }

      if (input.command.type === 'removeMember') {
        const removedRowId = memberRowIds.get(input.command.memberId);
        if (removedRowId) {
          await client.query(DELETE_MEMBER_ROW_SQL, [removedRowId]);
        }
      }

      await client.query(DELETE_ALL_MEMBERSHIPS_SQL);
      for (const period of plan.state.memberships) {
        const memberRowId = finalMemberRowIds.get(period.memberId);
        const teamRowId = finalTeamRowIds.get(period.teamId);
        if (!memberRowId || !teamRowId) {
          continue;
        }
        await client.query(INSERT_MEMBERSHIP_SQL, [memberRowId, teamRowId, period.from, period.to ? dayAfter(period.to) : null]);
      }

      // Bước 6: hiệu ứng ghi. Số dòng đổi được gom vào payload của event tương ứng ở bước 7.
      let renamedDeclarations = 0;
      let renamedAdjustments = 0;
      let restampedCount = 0;
      let restampApplied = false;
      for (const effect of plan.effects) {
        if (effect.type === 'renameTeam') {
          const owners = countOf((await client.query(COUNT_TEAMS_WITH_NAME_SQL, [effect.from, effect.teamId])).rows);
          if (owners > 0) {
            throw new TeamPlanError(
              409,
              'team_rename_ambiguous',
              `Không đổi được tên ${effect.from} vì còn tổ khác đang dùng tên này. Lịch sử tờ khai và phiếu chưa xác định được đúng tổ.`,
            );
          }
          const declarations = await client.query(RENAME_TEAM_DECLARATIONS_SQL, [effect.from, effect.to]);
          const adjustments = await client.query(RENAME_TEAM_ADJUSTMENTS_SQL, [effect.from, effect.to]);
          await client.query(RENAME_TEAM_ACCOUNTS_SQL, [effect.to, effect.teamId]);
          renamedDeclarations = declarations.rowCount ?? 0;
          renamedAdjustments = adjustments.rowCount ?? 0;
        }
        if (effect.type === 'renameMember') {
          await client.query(RENAME_MEMBER_ACCOUNTS_SQL, [effect.memberId, effect.to]);
        }
        if (effect.type === 'restampDeclarations') {
          const rows = restampRows.get(effect) ?? [];
          if (rows.length > 0) {
            const ids = rows.map((row) => row.id);
            const updated = await client.query(UPDATE_MOVE_DECLARATIONS_SQL, [ids, effect.toTeam]);
            const updatedIds = new Set(
              ((updated.rows ?? []) as Array<{ id?: unknown }>).map((row) => (typeof row.id === 'string' ? row.id.trim() : '')).filter(Boolean),
            );
            const confirmed = rows.filter((row) => updatedIds.has(row.id));
            if (confirmed.length > 0) {
              await client.query(INSERT_MOVE_DECLARATION_EVENTS_SQL, [
                confirmed.map((row) => row.id),
                confirmed.map((row) =>
                  JSON.stringify({
                    key: row.declarationNo + '_' + row.branchCode,
                    source: input.command.type === 'moveMember' ? 'team_move' : 'team_date_fix',
                    changes: [{ field: 'team', before: row.team, after: effect.toTeam }],
                  }),
                ),
                input.actor,
                input.now,
              ]);
            }
            restampedCount = confirmed.length;
          } else {
            restampedCount = 0;
          }
          restampApplied = true;
        }
      }

      // Bước 7: nhật ký lệnh. team_renamed kèm số dòng tờ khai/điểm cộng trừ đã đổi;
      // member_moved kèm số tờ khai đã đóng dấu lại (chỉ khi lệnh có restamp).
      for (const event of plan.events) {
        const payload: Record<string, unknown> = { ...(event.payload as Record<string, unknown>) };
        if (event.type === 'team_renamed') {
          payload.declarations = renamedDeclarations;
          payload.adjustments = renamedAdjustments;
        }
        if (event.type === 'member_moved' && restampApplied) {
          payload.declarations = restampedCount;
        }
        if (event.type === 'period_date_changed') {
          payload.declarations = restampedCount;
        }
        await client.query(INSERT_TEAM_EVENT_SQL, [event.type, JSON.stringify(payload), input.actor, input.now]);
      }

      // Bước 8-9: đồng bộ MST trong cùng transaction rồi đọc lại document với revision mới.
      const mstSync = await syncMstAssignmentsWithRoster(client, { actor: input.actor, now: input.now });
      const nextRevision = await readRevision(client);
      const finalState = rowsToRosterState(await readRowSets(client));
      // Document luôn đủ shape TeamRoster (version + teams), cộng thêm các trường mở rộng của mục 5.1.
      return { roster: toRosterDocument(finalState, nextRevision) as unknown as TeamRoster, mstSync, declarations: restampedCount };
    });
  }

  /** Bước 4 của một removeMember: bất kỳ tham chiếu nào còn thì member_in_use, không ghi gì. */
  private async guardUnused(client: PgTransactionClient, effect: PlanEffect & { type: 'guardUnused' }, memberRowIds: Map<string, string>): Promise<void> {
    const rowId = memberRowIds.get(effect.memberId) ?? '';
    const names = effect.names.map((name) => name.toLowerCase());
    const mst = countOf((await client.query(COUNT_MST_REFERENCES_SQL, [rowId, names])).rows);
    const declarations = countOf((await client.query(COUNT_DECLARATION_REFERENCES_SQL, [names])).rows);
    const accounts = countOf((await client.query(COUNT_ACCOUNT_REFERENCES_SQL, [effect.memberId])).rows);
    if (mst > 0 || declarations > 0 || accounts > 0) {
      const name = effect.names[0] ?? '';
      throw new TeamPlanError(409, 'member_in_use', name + ' đã có dữ liệu trong hệ thống. Hãy dùng “Cho nghỉ”.');
    }
  }

  private async readMoveCandidates(client: PgTransactionClient, effect: PlanEffect & { type: 'restampDeclarations' }): Promise<MoveCandidate[]> {
    const names = effect.names.map((name) => name.toLowerCase());
    const result = effect.toDate
      ? await client.query(READ_RANGE_CANDIDATES_SQL, [effect.fromDate, names, effect.toDate])
      : await client.query(READ_MOVE_CANDIDATES_SQL, [effect.fromDate, names]);
    return candidatesOf(result.rows ?? []);
  }

  /** Xem trước chuyển tổ (design 5.2): không transaction, không ghi; lỗi lập kế hoạch trả nguyên vẹn. */
  async previewMove(input: { memberId: string; toTeamId: string; from: string }): Promise<{ willChange: number; skippedReviewed: number; changeFingerprint: string }> {
    const state = rowsToRosterState(await readRowSets(this.pool));
    const plan = planCommand(
      state,
      { type: 'moveMember', memberId: input.memberId, toTeamId: input.toTeamId, from: input.from, updateDeclarations: true },
      { today: vietnamYmd(new Date()) },
    );
    const effect = plan.effects.find((entry): entry is PlanEffect & { type: 'restampDeclarations' } => entry.type === 'restampDeclarations');
    if (!effect) {
      return { willChange: 0, skippedReviewed: 0, changeFingerprint: '' };
    }
    const rows = await this.readMoveCandidates(this.pool, effect);
    const { willChange, skippedReviewed } = splitMoveCandidates(rows, effect.toTeam);
    return { willChange: willChange.length, skippedReviewed: skippedReviewed.length, changeFingerprint: restampFingerprint(willChange, effect.toTeam) };
  }

  /** Xem trước sửa ngày giai đoạn (team-roster-manager-dates 2.6): không transaction, không ghi;
   * không hiệu ứng (kind start) thì năm trường về 0/rỗng; lỗi lập kế hoạch trả nguyên vẹn. */
  async previewDateChange(input: { memberId: string; from: string; newFrom: string }): Promise<{ willChange: number; skippedReviewed: number; fromDate: string; toDate: string; toTeam: string; changeFingerprint: string }> {
    const state = rowsToRosterState(await readRowSets(this.pool));
    const plan = planCommand(
      state,
      { type: 'changePeriodStart', memberId: input.memberId, from: input.from, newFrom: input.newFrom, updateDeclarations: true },
      { today: vietnamYmd(new Date()) },
    );
    const effect = plan.effects.find((entry): entry is PlanEffect & { type: 'restampDeclarations' } => entry.type === 'restampDeclarations');
    if (!effect) {
      return { willChange: 0, skippedReviewed: 0, fromDate: '', toDate: '', toTeam: '', changeFingerprint: '' };
    }
    const rows = await this.readMoveCandidates(this.pool, effect);
    const { willChange, skippedReviewed } = splitMoveCandidates(rows, effect.toTeam);
    return {
      willChange: willChange.length,
      skippedReviewed: skippedReviewed.length,
      fromDate: effect.fromDate,
      toDate: effect.toDate ?? '',
      toTeam: effect.toTeam,
      changeFingerprint: restampFingerprint(willChange, effect.toTeam),
    };
  }

  /** Lịch sử lệnh, mới nhất trước; nextBefore là id nhỏ nhất của trang chỉ khi trang đầy. */
  async readHistory(input: { limit: number; before: number | null }): Promise<{ events: TeamEventRecord[]; nextBefore: number | null }> {
    const result = await this.pool.query(READ_TEAM_HISTORY_SQL, [input.limit, input.before]);
    const events: TeamEventRecord[] = (result.rows ?? []).map((row: Record<string, unknown>) => ({
      id: typeof row.id === 'number' ? row.id : Number.parseInt(`${row.id ?? 0}`, 10) || 0,
      type: typeof row.event_type === 'string' ? row.event_type : '',
      payload: (row.payload ?? {}) as Record<string, unknown>,
      actor: typeof row.actor_username === 'string' ? row.actor_username : '',
      at: row.occurred_at instanceof Date ? row.occurred_at.toISOString() : `${row.occurred_at ?? ''}`,
    }));
    const nextBefore = events.length === input.limit && events.length > 0 ? events[events.length - 1].id : null;
    return { events, nextBefore };
  }

  /** Hai câu số liệu cho trang tổng quan (design 5.3): MST đang chạy hôm nay, đếm tờ khai theo tên trong 365 ngày. */
  async readOverviewFacts(today: string): Promise<{
    runningMst: Array<{ taxCode: string; personImport: string; personExport: string }>;
    staffCounts: Array<{ name: string; declarations: number; lastDate: string }>;
  }> {
    const mst = await this.pool.query(READ_RUNNING_MST_SQL, [today]);
    const counts = await this.pool.query(READ_STAFF_COUNTS_SQL, [today]);
    return {
      runningMst: (mst.rows ?? []).map((row: Record<string, unknown>) => ({
        taxCode: typeof row.tax_code === 'string' ? row.tax_code : '',
        personImport: typeof row.person_import_name === 'string' ? row.person_import_name : '',
        personExport: typeof row.person_export_name === 'string' ? row.person_export_name : '',
      })),
      staffCounts: (counts.rows ?? []).map((row: Record<string, unknown>) => ({
        name: typeof row.name === 'string' ? row.name : '',
        declarations: typeof row.declarations === 'number' ? row.declarations : Number.parseInt(`${row.declarations ?? 0}`, 10) || 0,
        lastDate: typeof row.last_date === 'string' ? row.last_date : `${row.last_date ?? ''}`,
      })),
    };
  }
}
