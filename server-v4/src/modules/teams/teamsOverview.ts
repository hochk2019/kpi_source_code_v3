/**
 * Số liệu tổng quan trang Tổ đội + mục "Cần xử lý" (design mục 5.3, spec team-roster-upgrade).
 * Thuần: facts (runningMst, staffCounts, accounts) do caller đọc DB rồi truyền vào.
 */
import {
  buildTeamTimeline,
  resolveTeamMember,
} from '../../../../packages/domain/src/teamTimeline.js';
import { normalizePersonName } from '../mst-assignments/mstAssignmentChanges.js';

// teamTimeline chỉ gán memberId khi người đó có dòng memberships; người thiếu dòng
// (ví dụ fixture/import cũ) vẫn là thành viên thật — tra id theo tên chuẩn từ roster.
const memberIdsByName = (roster: TeamRosterLike): Map<string, string> => {
  const ids = new Map<string, string>();
  const remember = (name: string, id: string) => {
    const key = normalizePersonName(name);
    if (key && id && !ids.has(key)) ids.set(key, id);
  };
  for (const team of roster.teams || []) {
    for (const member of (team && team.members) || []) {
      if (member) remember(member.name, member.id);
    }
  }
  for (const entry of roster.departed || []) {
    if (entry) remember(entry.name, entry.id);
  }
  return ids;
};

type TeamRosterLike = {
  teams?: Array<{
    id: string;
    name: string;
    kind?: 'team' | 'management';
    leadMemberId?: string;
    members?: Array<{ id: string; name: string; notes?: string; aliases?: string[] }>;
  }>;
  departed?: Array<{ id: string; name: string; leftOn: string; lastTeamId: string; aliases?: string[] }>;
  formerTeams?: Array<{ id: string; name: string }>;
  memberships?: Array<{ memberId: string; teamId: string; from: string | null; to: string | null }>;
};

export type TeamsOverviewInput = {
  roster: TeamRosterLike;
  runningMst: Array<{ taxCode: string; personImport: string; personExport: string }>;
  staffCounts: Array<{ name: string; declarations: number; lastDate: string }>;
  accounts: Array<{ username: string; memberId: string | null }> | null;
};

export type TeamsOverview = {
  mstByMember: Record<string, number>;
  attention: {
    unknownStaff: Array<{ name: string; declarations: number; lastDate: string }>;
    departedWithMst: Array<{ memberId: string; name: string; mst: number }>;
    unknownMstStaff: Array<{ name: string; mst: number }>;
    teamsWithoutLead: Array<{ teamId: string; name: string }>;
    membersWithoutAccount: Array<{ memberId: string; name: string }>;
  };
  accountByMember: Record<string, string> | null;
};

export function buildTeamsOverview(input: TeamsOverviewInput): TeamsOverview {
  const roster = input && input.roster ? input.roster : {};
  const timeline = buildTeamTimeline(roster);
  const idsByName = memberIdsByName(roster);
  const resolve = (name: string) => resolveTeamMember(timeline, name, '');
  const memberKeyOf = (resolved: { name: string; memberId: string }): string =>
    resolved.memberId || idsByName.get(normalizePersonName(resolved.name)) || resolved.name;

  const codesByMember = new Map<string, Set<string>>();
  const codesByUnknown = new Map<string, Set<string>>();
  const remember = (map: Map<string, Set<string>>, key: string, taxCode: string) => {
    const bucket = map.get(key) || new Set<string>();
    bucket.add(taxCode);
    map.set(key, bucket);
  };
  for (const row of input.runningMst || []) {
    if (!row || typeof row.taxCode !== 'string') continue;
    const memberKeys = new Set<string>();
    const unknownNames = new Set<string>();
    for (const raw of [row.personImport, row.personExport]) {
      const trimmed = typeof raw === 'string' ? raw.trim() : '';
      if (!trimmed) continue;
      const resolved = resolve(trimmed);
      if (resolved.known) {
        memberKeys.add(memberKeyOf(resolved));
      } else {
        unknownNames.add(trimmed);
      }
    }
    for (const key of memberKeys) remember(codesByMember, key, row.taxCode);
    for (const name of unknownNames) remember(codesByUnknown, name, row.taxCode);
  }

  const mstByMember: Record<string, number> = {};
  for (const [key, codes] of codesByMember) mstByMember[key] = codes.size;

  const departedWithMst = (roster.departed || [])
    .filter((entry) => entry && typeof entry.id === 'string' && (mstByMember[entry.id] || 0) > 0)
    .map((entry) => ({ memberId: entry.id, name: entry.name, mst: mstByMember[entry.id] }));

  const unknownMstStaff = Array.from(codesByUnknown.entries()).map(([name, codes]) => ({
    name,
    mst: codes.size,
  }));

  const unknownStaff = (input.staffCounts || [])
    .filter((row) => row && typeof row.name === 'string' && row.name.trim() !== '')
    .filter((row) => !resolve(row.name).known)
    .map((row) => ({ name: row.name, declarations: row.declarations, lastDate: row.lastDate }))
    .sort((a, b) => b.declarations - a.declarations);

  const teamsWithoutLead = (roster.teams || [])
    .filter((team) => team && team.kind !== 'management' && (team.members || []).length > 0 && !team.leadMemberId)
    .map((team) => ({ teamId: team.id, name: team.name }));

  let accountByMember: Record<string, string> | null = null;
  const membersWithoutAccount: Array<{ memberId: string; name: string }> = [];
  if (input.accounts !== null) {
    accountByMember = {};
    for (const account of input.accounts || []) {
      if (account && account.memberId) accountByMember[account.memberId] = account.username;
    }
    for (const team of roster.teams || []) {
      for (const member of (team && team.members) || []) {
        if (member && typeof member.id === 'string' && !accountByMember[member.id]) {
          membersWithoutAccount.push({ memberId: member.id, name: member.name });
        }
      }
    }
  }

  return {
    mstByMember,
    attention: { unknownStaff, departedWithMst, unknownMstStaff, teamsWithoutLead, membersWithoutAccount },
    accountByMember,
  };
}
