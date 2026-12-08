import { normalizeStr, slugify } from '../../legacy/legacy-normalizers.js';
import { isYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { normalizeName } from '../../../../packages/domain/src/reportingLegacySupport.js';

export type TeamMember = {
  id: string;
  name: string;
  notes?: string;
  aliases?: string[];
};

export type TeamRecord = {
  id: string;
  name: string;
  kind?: 'team' | 'management';
  leadMemberId?: string;
  members: TeamMember[];
};

export type DepartedMember = {
  id: string;
  name: string;
  notes?: string;
  aliases?: string[];
  leftOn: string;
  lastTeamId: string;
};

export type FormerTeam = {
  id: string;
  name: string;
  kind?: 'team' | 'management';
};

export type TeamMembership = {
  memberId: string;
  teamId: string;
  from: string | null;
  to: string | null;
};

export type TeamRoster = {
  version: 1;
  revision?: number;
  teams: TeamRecord[];
  departed?: DepartedMember[];
  formerTeams?: FormerTeam[];
  memberships?: TeamMembership[];
};

const EMPTY_ROSTER: TeamRoster = Object.freeze({
  version: 1,
  teams: [],
});

export function createEmptyTeamRoster(): TeamRoster {
  return structuredClone(EMPTY_ROSTER);
}

export function cloneTeamRoster(roster: TeamRoster): TeamRoster {
  return structuredClone(roster);
}

export function normalizeTeamRoster(input: unknown): TeamRoster {
  if (!input || typeof input !== 'object') {
    return createEmptyTeamRoster();
  }

  const teamsInput = Array.isArray((input as { teams?: unknown[] }).teams)
    ? (input as { teams: unknown[] }).teams
    : Array.isArray(input)
      ? input
      : [];

  if (!teamsInput.length) {
    return createEmptyTeamRoster();
  }

  const usedTeamIds = new Set<string>();
  const teams = teamsInput
    .map((team, index) => normalizeTeamRecord(team, usedTeamIds, index))
    .filter((team): team is TeamRecord => Boolean(team));

  const result: TeamRoster = {
    version: 1,
    teams,
  };

  const source = input as {
    revision?: unknown;
    departed?: unknown;
    formerTeams?: unknown;
    memberships?: unknown;
  };
  if (typeof source.revision === 'number' && Number.isInteger(source.revision) && source.revision >= 0) {
    result.revision = source.revision;
  }
  if (Array.isArray(source.departed)) {
    result.departed = source.departed
      .map((entry) => normalizeDepartedMember(entry))
      .filter((entry): entry is DepartedMember => Boolean(entry));
  }
  if (Array.isArray(source.formerTeams)) {
    result.formerTeams = source.formerTeams
      .map((entry) => normalizeFormerTeam(entry))
      .filter((entry): entry is FormerTeam => Boolean(entry));
  }
  if (Array.isArray(source.memberships)) {
    result.memberships = source.memberships
      .map((entry) => normalizeMembership(entry))
      .filter((entry): entry is TeamMembership => Boolean(entry));
  }

  return result;
}

function normalizeAliasList(rawAliases: unknown, ownNameKey: string): string[] {
  if (!Array.isArray(rawAliases)) return [];
  const seen = new Set<string>();
  const aliases: string[] = [];
  for (const raw of rawAliases) {
    const alias = normalizeStr(raw);
    const key = normalizeName(alias);
    if (!key || key === ownNameKey || seen.has(key)) continue;
    seen.add(key);
    aliases.push(alias);
  }
  return aliases;
}

function normalizeDepartedMember(input: unknown): DepartedMember | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as { id?: unknown; name?: unknown; notes?: unknown; aliases?: unknown; leftOn?: unknown; lastTeamId?: unknown };
  const id = normalizeStr(raw.id);
  const name = normalizeStr(raw.name);
  if (!id || !name) return null;
  const result: DepartedMember = {
    id,
    name,
    leftOn: normalizeStr(raw.leftOn),
    lastTeamId: normalizeStr(raw.lastTeamId),
  };
  const notes = normalizeStr(raw.notes);
  if (notes) result.notes = notes;
  const aliases = normalizeAliasList(raw.aliases, normalizeName(name));
  if (aliases.length) result.aliases = aliases;
  return result;
}

function normalizeFormerTeam(input: unknown): FormerTeam | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as { id?: unknown; name?: unknown; kind?: unknown };
  const id = normalizeStr(raw.id);
  const name = normalizeStr(raw.name);
  if (!id || !name) return null;
  const result: FormerTeam = { id, name };
  if (raw.kind === 'management') result.kind = 'management';
  return result;
}

function normalizeMembership(input: unknown): TeamMembership | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as { memberId?: unknown; teamId?: unknown; from?: unknown; to?: unknown };
  const memberId = normalizeStr(raw.memberId);
  const teamId = normalizeStr(raw.teamId);
  if (!memberId || !teamId) return null;
  const from = normalizeMembershipDay(raw.from);
  const to = normalizeMembershipDay(raw.to);
  if (from === undefined || to === undefined) return null;
  return { memberId, teamId, from, to };
}

function normalizeMembershipDay(raw: unknown): string | null | undefined {
  if (raw === null || raw === undefined) return null;
  const day = normalizeStr(raw);
  if (!day) return null;
  return isYmd(day) ? day : undefined;
}

function normalizeTeamRecord(
  input: unknown,
  usedTeamIds: Set<string>,
  index: number,
): TeamRecord | null {
  if (!input || typeof input !== 'object') {
    return null;
  }

  const rawTeam = input as { id?: unknown; name?: unknown; leadMemberId?: unknown; members?: unknown[] };
  const name = normalizeStr(rawTeam.name) || `Team ${index + 1}`;
  const teamId = dedupeId(normalizeTeamId(rawTeam.id, name, index), usedTeamIds);
  const usedMemberIds = new Set<string>();
  const membersInput = Array.isArray(rawTeam.members) ? rawTeam.members : [];
  const members = membersInput
    .map((member, memberIndex) => normalizeTeamMember(member, teamId, usedMemberIds, memberIndex))
    .filter((member): member is TeamMember => Boolean(member))
    .sort((left, right) => left.name.localeCompare(right.name, 'vi', { sensitivity: 'base' }));

  const result: TeamRecord = {
    id: teamId,
    name,
    members,
  };
  if ((rawTeam as { kind?: unknown }).kind === 'management') result.kind = 'management';
  const leadMemberId = normalizeStr(rawTeam.leadMemberId);
  if (leadMemberId) result.leadMemberId = leadMemberId;
  return result;
}

function normalizeTeamMember(
  input: unknown,
  teamId: string,
  usedMemberIds: Set<string>,
  index: number,
): TeamMember | null {
  if (!input || typeof input !== 'object') {
    return null;
  }

  const rawMember = input as { id?: unknown; name?: unknown; notes?: unknown; aliases?: unknown };
  const name = normalizeStr(rawMember.name);
  if (!name) {
    return null;
  }

  const id = dedupeId(normalizeMemberId(rawMember.id, teamId, name, index), usedMemberIds);
  const notes = normalizeStr(rawMember.notes);
  const aliases = normalizeAliasList(rawMember.aliases, normalizeName(name));

  const result: TeamMember = notes ? { id, name, notes } : { id, name };
  if (aliases.length) result.aliases = aliases;
  return result;
}

function normalizeTeamId(rawId: unknown, name: string, index: number): string {
  const source = normalizeStr(rawId) || `team-${slugify(name, String(index + 1))}`;
  const slug = slugify(source, `team-${index + 1}`);
  return slug.startsWith('team-') ? slug : `team-${slug}`;
}

function normalizeMemberId(rawId: unknown, teamId: string, name: string, index: number): string {
  const source = normalizeStr(rawId) || `${teamId}-${slugify(name, `member-${index + 1}`)}`;
  return slugify(source, `${teamId}-member-${index + 1}`);
}

function dedupeId(candidate: string, usedIds: Set<string>): string {
  let nextId = candidate;
  let suffix = 1;

  while (usedIds.has(nextId)) {
    nextId = `${candidate}-${suffix}`;
    suffix += 1;
  }

  usedIds.add(nextId);
  return nextId;
}
