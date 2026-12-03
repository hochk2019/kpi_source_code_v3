/**
 * postgresTeamCommandsStore.ts — spec team-roster-upgrade, design mục 5.1 và 5.2.
 * Task B1: chỉ các hằng SQL đọc và rowsToRosterState (thuần). Phần ghi lệnh thêm ở task B2.
 */

import type { MemberState, MembershipState, RosterState, TeamState } from './teamRosterPlan.js';

export const READ_TEAM_ROWS_SQL =
  'SELECT id, legacy_team_id, lead_member_key, active, name ' +
  "FROM teams WHERE snapshot_key = 'active' ORDER BY sort_order, name";

export const READ_TEAM_MEMBER_ROWS_SQL =
  'SELECT id, legacy_member_id, team_id, full_name, notes, aliases, active, left_on::text AS left_on ' +
  "FROM team_members WHERE snapshot_key = 'active'";

export const READ_TEAM_MEMBERSHIP_ROWS_SQL =
  'SELECT m.member_id, m.team_id, lower(m.valid_during)::text AS from_day, ' +
  'CASE WHEN upper_inf(m.valid_during) THEN NULL ELSE (upper(m.valid_during) - 1)::text END AS to_day ' +
  'FROM team_memberships m ORDER BY m.member_id, lower(m.valid_during) NULLS FIRST';

export const READ_TEAM_REVISION_SQL = 'SELECT COALESCE(MAX(id), 0)::int AS revision FROM team_events';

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
    teams.push({
      id: legacy,
      name: text((row as Record<string, unknown>)?.name),
      active: isActive((row as Record<string, unknown>)?.active),
      leadMemberId: text((row as Record<string, unknown>)?.lead_member_key) || null,
    });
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
