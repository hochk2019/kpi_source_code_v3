import { randomUUID } from 'node:crypto';

import type { Pool } from 'pg';

import { stripDiacritics } from '../../legacy/legacy-normalizers.js';
import { withPgTransaction } from '../../persistence/postgresTransaction.js';
import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { dayAfter } from '../mst-assignments/mstPeriodRules.js';
import { syncMstAssignmentsWithRoster } from '../mst-assignments/mstRosterSync.js';
import { PostgresTeamCommandsStore, type ApplyTeamCommandInput, type ApplyTeamCommandResult, type TeamEventRecord } from './postgresTeamCommandsStore.js';
import { planMembershipReconcile } from './teamMembershipReconcile.js';
import { cloneTeamRoster, normalizeTeamRoster, type TeamRoster } from './teamRosterDocument.js';
import type { TeamRosterWriteResult, TeamsStore } from './teamsStore.js';

type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;

const ACTIVE_TEAM_ROSTER_SNAPSHOT_KEY = 'active';

const CREATE_TEAMS_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS teams (' +
  'id TEXT PRIMARY KEY, ' +
  'snapshot_key TEXT NOT NULL, ' +
  "legacy_team_id TEXT NOT NULL DEFAULT '', " +
  "name TEXT NOT NULL DEFAULT '', " +
  'sort_order INTEGER NOT NULL DEFAULT 0, ' +
  'active INTEGER NOT NULL DEFAULT 1, ' +
  'updated_at TIMESTAMPTZ NOT NULL' +
  ')';

const CREATE_TEAMS_INDEX_SQL =
  'CREATE INDEX IF NOT EXISTS idx_teams_snapshot_key_sort_order ON teams(snapshot_key, sort_order)';

const CREATE_TEAM_MEMBERS_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS team_members (' +
  'id TEXT PRIMARY KEY, ' +
  'team_id TEXT NOT NULL, ' +
  'snapshot_key TEXT NOT NULL, ' +
  "legacy_member_id TEXT NOT NULL DEFAULT '', " +
  "full_name TEXT NOT NULL DEFAULT '', " +
  "notes TEXT NOT NULL DEFAULT '', " +
  'sort_order INTEGER NOT NULL DEFAULT 0, ' +
  'active INTEGER NOT NULL DEFAULT 1, ' +
  'updated_at TIMESTAMPTZ NOT NULL, ' +
  'FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE' +
  ')';

const CREATE_TEAM_MEMBERS_TEAM_INDEX_SQL =
  'CREATE INDEX IF NOT EXISTS idx_team_members_team_id_sort_order ON team_members(team_id, sort_order)';

const CREATE_TEAM_MEMBERS_SNAPSHOT_INDEX_SQL =
  'CREATE INDEX IF NOT EXISTS idx_team_members_snapshot_key_sort_order ON team_members(snapshot_key, sort_order)';

// Lưu Tổ đội giữ nguyên mã dòng (`id`) của tổ và nhân viên còn trong roster: các bảng khác (gán MST) tham chiếu
// mã dòng này, nên xóa hết rồi chèn lại với mã mới làm đứt liên kết (lỗi 1.19).
export const LOCK_TEAM_ROSTER_SQL = "SELECT pg_advisory_xact_lock(hashtext('team_roster'))";

const READ_TEAM_ROW_IDS_SQL = 'SELECT id, legacy_team_id FROM teams WHERE snapshot_key = $1';

const READ_TEAM_MEMBER_ROW_IDS_SQL =
  'SELECT id, team_id, legacy_member_id, full_name FROM team_members WHERE snapshot_key = $1';

const UPSERT_TEAM_SQL =
  'INSERT INTO teams (id, snapshot_key, legacy_team_id, name, sort_order, active, updated_at) ' +
  'VALUES ($1, $2, $3, $4, $5, $6, $7) ' +
  'ON CONFLICT (id) DO UPDATE SET legacy_team_id = EXCLUDED.legacy_team_id, name = EXCLUDED.name, ' +
  'sort_order = EXCLUDED.sort_order, active = 1, updated_at = EXCLUDED.updated_at';

const UPSERT_TEAM_MEMBER_SQL =
  'INSERT INTO team_members (id, team_id, snapshot_key, legacy_member_id, full_name, notes, sort_order, active, updated_at) ' +
  'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ' +
  'ON CONFLICT (id) DO UPDATE SET team_id = EXCLUDED.team_id, legacy_member_id = EXCLUDED.legacy_member_id, ' +
  'full_name = EXCLUDED.full_name, notes = EXCLUDED.notes, sort_order = EXCLUDED.sort_order, active = 1, ' +
  'updated_at = EXCLUDED.updated_at';

const DELETE_STALE_TEAM_MEMBERS_SQL = 'DELETE FROM team_members WHERE snapshot_key = $2 AND active = 1 AND NOT (id = ANY($1::text[]))';
const DELETE_STALE_TEAMS_SQL = 'DELETE FROM teams WHERE snapshot_key = $2 AND active = 1 AND NOT (id = ANY($1::text[]))';

// team-roster-upgrade B3 (design 5.2 khối cuối): sau khi upsert/xóa xong, đường ghi cũ chỉnh lại
// team_memberships, xóa lead lạc tổ và ghi một event roster_replaced — chỉ khi bảng đã có (migration 020).
const TEAM_MEMBERSHIPS_READY_SQL = "SELECT to_regclass('team_memberships') IS NOT NULL AS ready";
const READ_ACTIVE_MEMBER_ROWS_SQL = 'SELECT id, team_id, legacy_member_id FROM team_members WHERE snapshot_key = $1 AND active = 1';
const READ_ALL_MEMBERSHIP_PERIODS_SQL =
  'SELECT id, member_id, team_id, lower(valid_during)::text AS from_day, ' +
  'CASE WHEN upper_inf(valid_during) THEN NULL ELSE (upper(valid_during) - 1)::text END AS to_day ' +
  'FROM team_memberships';
// Period [from, to] gồm cả hai đầu; lưu daterange nửa mở nên đầu-cuối truyền vào đã cộng một ngày.
const CLOSE_MEMBERSHIP_SQL = 'UPDATE team_memberships SET valid_during = daterange(lower(valid_during), $2::date) WHERE id = $1';
const REMOVE_MEMBERSHIP_SQL = 'DELETE FROM team_memberships WHERE id = $1';
const INSERT_OPEN_MEMBERSHIP_SQL = 'INSERT INTO team_memberships (member_id, team_id, valid_during) VALUES ($1, $2, daterange($3::date, NULL))';
const READ_TEAMS_WITH_LEAD_SQL = "SELECT id, lead_member_key FROM teams WHERE snapshot_key = $1 AND lead_member_key <> ''";
const CLEAR_STALE_TEAM_LEADS_SQL = "UPDATE teams SET lead_member_key = '' WHERE id = ANY($1::text[])";
const INSERT_ROSTER_REPLACED_EVENT_SQL =
  "INSERT INTO team_events (event_type, payload, actor_username, occurred_at) VALUES ('roster_replaced', $1::jsonb, $2, $3::timestamptz)";

type ExistingTeamRow = { id: string; legacy_team_id: string };
type ExistingTeamMemberRow = { id: string; team_id: string; legacy_member_id: string; full_name: string };

export type RosterMemberRow = { rowId: string; legacyMemberId: string; name: string; notes: string; sortOrder: number };
export type RosterTeamRow = { rowId: string; legacyTeamId: string; name: string; sortOrder: number; members: RosterMemberRow[] };

const toNameKey = (value: unknown) => stripDiacritics(`${value ?? ''}`).toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Gán mã dòng cho roster mới, dùng lại mã dòng đang có. Mỗi mã dòng cũ chỉ dùng một lần.
 * Tổ: theo mã tổ (`legacy_team_id`). Nhân viên, theo thứ tự ưu tiên: cùng mã nhân viên và cùng tổ; cùng mã nhân viên
 * (nhân viên chuyển tổ); dòng cũ chưa có mã nhân viên thì theo tổ cũ và tên (không phân biệt dấu, hoa thường).
 * Không ghép được thì nhận mã dòng mới.
 */
export function matchRosterRowIds(
  existingTeams: readonly ExistingTeamRow[],
  existingMembers: readonly ExistingTeamMemberRow[],
  roster: TeamRoster,
): RosterTeamRow[] {
  const usedTeamIds = new Set<string>();
  const usedMemberIds = new Set<string>();
  const take = (row: ExistingTeamMemberRow | undefined) => {
    if (row) usedMemberIds.add(row.id);
    return row?.id ?? '';
  };

  const teamRows: RosterTeamRow[] = roster.teams.map((team, teamIndex) => {
    const existing = existingTeams.find((row) => row.legacy_team_id === team.id && !usedTeamIds.has(row.id));
    if (existing) usedTeamIds.add(existing.id);
    return {
      rowId: existing?.id ?? randomUUID(),
      legacyTeamId: team.id,
      name: team.name,
      sortOrder: teamIndex,
      members: team.members.map((member, memberIndex) => ({
        rowId: '',
        legacyMemberId: member.id,
        name: member.name,
        notes: member.notes ?? '',
        sortOrder: memberIndex,
      })),
    };
  });

  // Ba lượt trên toàn bộ roster để nhân viên chuyển tổ không lấy mất mã dòng của người cùng mã vẫn ở tổ cũ.
  const passes: Array<(member: RosterMemberRow, team: RosterTeamRow) => ExistingTeamMemberRow | undefined> = [
    (member, team) =>
      existingMembers.find((row) => !usedMemberIds.has(row.id) && row.legacy_member_id === member.legacyMemberId && row.team_id === team.rowId),
    (member) => existingMembers.find((row) => !usedMemberIds.has(row.id) && row.legacy_member_id && row.legacy_member_id === member.legacyMemberId),
    (member, team) =>
      existingMembers.find(
        (row) => !usedMemberIds.has(row.id) && !row.legacy_member_id && row.team_id === team.rowId && toNameKey(row.full_name) === toNameKey(member.name),
      ),
  ];
  for (const pick of passes) {
    for (const team of teamRows) {
      for (const member of team.members) {
        if (!member.rowId) member.rowId = take(pick(member, team));
      }
    }
  }
  for (const team of teamRows) {
    for (const member of team.members) {
      if (!member.rowId) member.rowId = randomUUID();
    }
  }
  return teamRows;
}

export class PostgresTeamsStore implements TeamsStore {
  private initializationPromise: Promise<void> | null = null;

  constructor(private readonly pool: PoolLike) {}

  /** Bốn phương thức lệnh của design 5.2: uỷ quyền cho PostgresTeamCommandsStore trên cùng pool. */
  applyCommand(input: ApplyTeamCommandInput): Promise<ApplyTeamCommandResult> {
    return new PostgresTeamCommandsStore(this.pool).applyCommand(input);
  }

  previewMove(input: { memberId: string; toTeamId: string; from: string }): Promise<{ willChange: number; skippedReviewed: number; changeFingerprint: string }> {
    return new PostgresTeamCommandsStore(this.pool).previewMove(input);
  }

  previewDateChange(input: { memberId: string; from: string; newFrom: string }): Promise<{ willChange: number; skippedReviewed: number; fromDate: string; toDate: string; toTeam: string; changeFingerprint: string }> {
    return new PostgresTeamCommandsStore(this.pool).previewDateChange(input);
  }

  readHistory(input: { limit: number; before: number | null }): Promise<{ events: TeamEventRecord[]; nextBefore: number | null }> {
    return new PostgresTeamCommandsStore(this.pool).readHistory(input);
  }

  readOverviewFacts(today: string): Promise<{
    runningMst: Array<{ taxCode: string; personImport: string; personExport: string }>;
    staffCounts: Array<{ name: string; declarations: number; lastDate: string }>;
  }> {
    return new PostgresTeamCommandsStore(this.pool).readOverviewFacts(today);
  }

  async writeRoster(roster: TeamRoster): Promise<TeamRoster> {
    return (await this.writeRosterWithSync(roster, { actor: 'system' })).roster;
  }

  async writeRosterWithSync(roster: TeamRoster, options: { actor?: string } = {}): Promise<TeamRosterWriteResult> {
    await this.ensureInitialized();

    const normalized = normalizeTeamRoster(roster);
    const updatedAt = new Date().toISOString();
    // Thăm dò ngoài giao dịch: bảng team_memberships chỉ có sau migration 020; database cũ thì bỏ qua
    // toàn bộ phần chỉnh memberships/lead/event mà đường ghi roster vẫn chạy như trước (design 5.2 khối cuối).
    const membershipsReady = await this.probeTeamMembershipsReady();

    return withPgTransaction(this.pool, async (client) => {
      await client.query(LOCK_TEAM_ROSTER_SQL);
      const existingTeams = await client.query<ExistingTeamRow>(READ_TEAM_ROW_IDS_SQL, [ACTIVE_TEAM_ROSTER_SNAPSHOT_KEY]);
      const existingMembers = await client.query<ExistingTeamMemberRow>(READ_TEAM_MEMBER_ROW_IDS_SQL, [
        ACTIVE_TEAM_ROSTER_SNAPSHOT_KEY,
      ]);
      const teamRows = matchRosterRowIds(existingTeams.rows ?? [], existingMembers.rows ?? [], normalized);

      for (const team of teamRows) {
        await client.query(UPSERT_TEAM_SQL, [
          team.rowId,
          ACTIVE_TEAM_ROSTER_SNAPSHOT_KEY,
          team.legacyTeamId,
          team.name,
          team.sortOrder,
          1,
          updatedAt,
        ]);
      }

      for (const team of teamRows) {
        for (const member of team.members) {
          await client.query(UPSERT_TEAM_MEMBER_SQL, [
            member.rowId,
            team.rowId,
            ACTIVE_TEAM_ROSTER_SNAPSHOT_KEY,
            member.legacyMemberId,
            member.name,
            member.notes,
            member.sortOrder,
            1,
            updatedAt,
          ]);
        }
      }

      // Thứ tự bắt buộc: nhân viên đã được chuyển sang tổ mới ở bước trên rồi mới xóa dòng thừa; xóa tổ sau cùng,
      // vì khóa ngoại ON DELETE CASCADE từ team_members sang teams sẽ xóa luôn nhân viên còn trỏ vào tổ bị xóa.
      const keptMemberIds = teamRows.flatMap((team) => team.members.map((member) => member.rowId));
      await client.query(DELETE_STALE_TEAM_MEMBERS_SQL, [keptMemberIds, ACTIVE_TEAM_ROSTER_SNAPSHOT_KEY]);
      await client.query(DELETE_STALE_TEAMS_SQL, [teamRows.map((team) => team.rowId), ACTIVE_TEAM_ROSTER_SNAPSHOT_KEY]);

      if (membershipsReady) {
        // Sau khi ghi nguyên roster: chỉnh các khoảng team_memberships cho khớp người đang làm (design 4.5),
        // xóa lead không còn là người của tổ, rồi ghi đúng một event roster_replaced.
        const today = vietnamYmd(new Date(updatedAt));
        const activeMemberRows = await client.query<{ id: string; team_id: string; legacy_member_id: string }>(
          READ_ACTIVE_MEMBER_ROWS_SQL,
          [ACTIVE_TEAM_ROSTER_SNAPSHOT_KEY],
        );
        const periodRows = await client.query<{ id: string | number; member_id: string; team_id: string; from_day: string | null; to_day: string | null }>(
          READ_ALL_MEMBERSHIP_PERIODS_SQL,
        );
        const activeRows = activeMemberRows.rows ?? [];
        const ops = planMembershipReconcile(
          activeRows.map((row) => ({ rowId: row.id, teamRowId: row.team_id })),
          (periodRows.rows ?? []).map((row) => ({
            id: `${row.id}`,
            memberRowId: row.member_id,
            teamRowId: row.team_id,
            from: row.from_day ?? null,
            to: row.to_day ?? null,
          })),
          today,
        );
        for (const op of ops.close) {
          await client.query(CLOSE_MEMBERSHIP_SQL, [op.id, dayAfter(op.to)]);
        }
        for (const id of ops.remove) {
          await client.query(REMOVE_MEMBERSHIP_SQL, [id]);
        }
        for (const op of ops.insert) {
          await client.query(INSERT_OPEN_MEMBERSHIP_SQL, [op.memberRowId, op.teamRowId, op.from]);
        }

        const leadRows = await client.query<{ id: string; lead_member_key: string }>(READ_TEAMS_WITH_LEAD_SQL, [ACTIVE_TEAM_ROSTER_SNAPSHOT_KEY]);
        const staleLeadTeamIds = (leadRows.rows ?? [])
          .filter((row) => !activeRows.some((member) => member.team_id === row.id && member.legacy_member_id === row.lead_member_key))
          .map((row) => row.id);
        if (staleLeadTeamIds.length > 0) {
          await client.query(CLEAR_STALE_TEAM_LEADS_SQL, [staleLeadTeamIds]);
        }

        const memberCount = teamRows.reduce((count, team) => count + team.members.length, 0);
        await client.query(INSERT_ROSTER_REPLACED_EVENT_SQL, [
          JSON.stringify({ teams: teamRows.length, members: memberCount }),
          options.actor ?? 'system',
          updatedAt,
        ]);
      }

      // Đồng bộ gán MST trong cùng giao dịch (đã giữ khóa `team_roster`, giờ mới lấy khóa `mst_assignments`):
      // nhân viên đổi tên hoặc chuyển tổ thì dòng gán MST đổi theo; đồng bộ lỗi thì Tổ đội cũng không lưu.
      const mstSync = await syncMstAssignmentsWithRoster(client, { actor: options.actor ?? 'system', now: updatedAt });

      return { roster: cloneTeamRoster(normalized), mstSync };
    });
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initializationPromise) {
      this.initializationPromise = initializeTeamsStorage(this.pool).catch((error) => {
        this.initializationPromise = null;
        throw error;
      });
    }

    await this.initializationPromise;
  }

  // Chỉ coi là sẵn sàng khi nhận được đúng một dòng ready = true; database cũ, fake pool trả rỗng
  // hoặc chính câu thăm dò lỗi đều tính là chưa sẵn sàng và phần reconcile bị bỏ qua — hướng an toàn là
  // giữ nguyên hành vi cũ của đường ghi roster (R5). Lỗi kết nối thật vẫn làm các câu trong giao dịch
  // ngay sau đó thất bại như trước, không bị che.
  private async probeTeamMembershipsReady(): Promise<boolean> {
    try {
      const result = await this.pool.query(TEAM_MEMBERSHIPS_READY_SQL);
      return result.rows?.[0]?.ready === true;
    } catch {
      return false;
    }
  }
}

async function initializeTeamsStorage(pool: PoolLike): Promise<void> {
  await pool.query(CREATE_TEAMS_TABLE_SQL);
  await pool.query(CREATE_TEAMS_INDEX_SQL);
  await pool.query(CREATE_TEAM_MEMBERS_TABLE_SQL);
  await pool.query(CREATE_TEAM_MEMBERS_TEAM_INDEX_SQL);
  await pool.query(CREATE_TEAM_MEMBERS_SNAPSHOT_INDEX_SQL);
}
