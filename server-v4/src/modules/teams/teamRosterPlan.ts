/**
 * teamRosterPlan.ts — spec team-roster-upgrade, design mục 4.
 * Lệnh thuần trên state tổ đội: không đọc đồng hồ, không đọc database, không sửa đầu vào.
 * Mỗi lệnh trả state mới cùng events (ghi team_events) và effects (việc store phải làm tiếp).
 */

import { normalizeStr, slugify } from '../../legacy/legacy-normalizers.js';
import { normalizePersonName } from '../mst-assignments/mstAssignmentChanges.js';
import { dayAfter, dayBefore } from '../mst-assignments/mstPeriodRules.js';
import { isYmd } from '../../../../packages/domain/src/ruleTimeline.js';

export type TeamState = { id: string; name: string; active: boolean; leadMemberId: string | null; kind?: 'team' | 'management' };
export type MemberState = {
  id: string;
  name: string;
  notes: string;
  aliases: string[];
  active: boolean;
  teamId: string;
  leftOn: string | null;
};
export type MembershipState = { memberId: string; teamId: string; from: string | null; to: string | null };
export type RosterState = { teams: TeamState[]; members: MemberState[]; memberships: MembershipState[] };
export type PlanContext = { today: string };
export type TeamEvent = { type: string; payload: Record<string, unknown> };
export type PlanEffect =
  | { type: 'renameTeam'; teamId: string; from: string; to: string }
  | { type: 'renameMember'; memberId: string; to: string }
  | { type: 'restampDeclarations'; memberId: string; names: string[]; toTeam: string; fromDate: string; toDate?: string; expected: number; expectedFingerprint?: string }
  | { type: 'guardUnused'; memberId: string; names: string[] };
export type PlanResult = { state: RosterState; events: TeamEvent[]; effects: PlanEffect[] };

export type TeamCommand =
  | { type: 'createTeam'; name: string; kind?: 'team' | 'management' }
  | { type: 'renameTeam'; teamId: string; name: string }
  | { type: 'reorderTeams'; teamIds: string[] }
  | { type: 'removeTeam'; teamId: string }
  | { type: 'setTeamLead'; teamId: string; memberId: string | null }
  | { type: 'addMember'; teamId: string; name: string; aliases?: string[]; notes?: string }
  | { type: 'updateMember'; memberId: string; name?: string; aliases?: string[]; notes?: string }
  | { type: 'moveMember'; memberId: string; toTeamId: string; from: string; updateDeclarations?: boolean; expectedDeclarations?: number; expectedDeclarationFingerprint?: string }
  | { type: 'leaveMember'; memberId: string; from: string }
  | { type: 'returnMember'; memberId: string; teamId: string; from: string }
  | { type: 'removeMember'; memberId: string }
  | { type: 'changePeriodStart'; memberId: string; from: string; newFrom: string; updateDeclarations?: boolean; expectedDeclarations?: number; expectedDeclarationFingerprint?: string }
  | { type: 'changeLeaveDate'; memberId: string; leftOn: string; newLeftOn: string };

export class TeamPlanError extends Error {
  constructor(readonly statusCode: number, readonly code: string, message: string) {
    super(message);
    this.name = 'TeamPlanError';
  }
}

const keyOf = (text: string): string => normalizePersonName(text);
const fmtDmy = (iso: string): string => iso.split('-').reverse().join('/');

function fail(statusCode: number, code: string, message: string): never {
  throw new TeamPlanError(statusCode, code, message);
}

const notFound = (): never => fail(404, 'not_found', 'Không tìm thấy tổ hoặc nhân viên. Tải lại trang rồi thử lại.');
const noChange = (): never => fail(409, 'no_change', 'Không có gì thay đổi.');

function requireActiveTeam(state: RosterState, teamId: string): TeamState {
  const team = state.teams.find((t) => t.id === teamId && t.active);
  if (!team) notFound();
  return team as TeamState;
}

function requireMember(state: RosterState, memberId: string): MemberState {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) notFound();
  return member as MemberState;
}

function validateName(value: unknown): string {
  const text = normalizeStr(value);
  if (!text || text.length > 80) fail(400, 'invalid_name', 'Tên không được để trống và dài tối đa 80 ký tự.');
  return text;
}

function validateNotes(value: unknown): string {
  const text = normalizeStr(value);
  if (text.length > 300) fail(400, 'invalid_notes', 'Ghi chú dài tối đa 300 ký tự.');
  return text;
}

function requireDate(value: unknown, today: string): string {
  if (!isYmd(value)) fail(400, 'invalid_date', 'Ngày không hợp lệ.');
  const date = value as string;
  if (date > today) fail(400, 'date_in_future', 'Chưa hỗ trợ ngày trong tương lai. Hãy thực hiện vào đúng ngày đó.');
  return date;
}

function cleanAliases(input: unknown, ownNameKey: string): string[] {
  const list = Array.isArray(input) ? input : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of list) {
    const text = normalizeStr(raw);
    if (!text) continue;
    if (text.length > 80) fail(400, 'invalid_name', 'Tên không được để trống và dài tối đa 80 ký tự.');
    const key = keyOf(text);
    if (!key || key === ownNameKey || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out.slice(0, 5);
}

function takenConflict(state: RosterState, key: string, exceptId: string | null): MemberState | undefined {
  return state.members.find(
    (m) => m.active && m.id !== exceptId && (keyOf(m.name) === key || m.aliases.some((a) => keyOf(a) === key)),
  );
}

function failIfTaken(state: RosterState, text: string, exceptId: string | null): void {
  const conflict = takenConflict(state, keyOf(text), exceptId);
  if (!conflict) return;
  const team = state.teams.find((t) => t.id === conflict.teamId);
  fail(409, 'member_name_taken', `Tên ${text} đang được dùng cho ${conflict.name} (${team?.name ?? ''}).`);
}

function failIfDeparted(state: RosterState, key: string): void {
  const departed = state.members.find((m) => !m.active && keyOf(m.name) === key);
  if (!departed) return;
  fail(409, 'member_departed', `${departed.name} là nhân viên đã nghỉ từ ${fmtDmy(departed.leftOn ?? '')}. Hãy dùng “Cho đi làm lại”.`);
}

function failIfTeamNameTaken(state: RosterState, text: string, exceptTeamId: string | null): void {
  const key = keyOf(text);
  const conflict = state.teams.find((t) => t.active && t.id !== exceptTeamId && keyOf(t.name) === key);
  if (conflict) fail(409, 'team_name_taken', `Đã có tổ tên ${conflict.name}.`);
}

function newTeamId(state: RosterState, name: string): string {
  const base = `team-${slugify(name)}`;
  let id = base;
  let n = 2;
  while (state.teams.some((t) => t.id === id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  return id;
}

function newMemberId(state: RosterState, teamId: string, name: string): string {
  const base = slugify(`${teamId}-${slugify(name)}`);
  let id = base;
  let n = 2;
  while (state.members.some((m) => m.id === id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  return id;
}

function clearLead(state: RosterState, memberId: string, memberName: string, events: TeamEvent[]): void {
  const team = state.teams.find((t) => t.leadMemberId === memberId);
  if (!team) return;
  team.leadMemberId = null;
  events.push({ type: 'lead_changed', payload: { teamId: team.id, teamName: team.name, from: memberName, to: '' } });
}

const teamNameOf = (state: RosterState, teamId: string): string => state.teams.find((t) => t.id === teamId)?.name ?? '';

const cmpPeriods = (a: { from: string | null }, b: { from: string | null }): number => {
  if (a.from === null && b.from === null) return 0;
  if (a.from === null) return -1;
  if (b.from === null) return 1;
  return a.from < b.from ? -1 : a.from > b.from ? 1 : 0;
};

function planCreateTeam(state: RosterState, cmd: { name: string; kind?: 'team' | 'management' }, events: TeamEvent[]): void {
  const text = validateName(cmd.name);
  failIfTeamNameTaken(state, text, null);
  const id = newTeamId(state, text);
  const kind = cmd.kind === 'management' ? 'management' : 'team';
  if (kind === 'management') {
    const existing = state.teams.find((t) => t.active && t.kind === 'management');
    if (existing) fail(409, 'management_exists', `Đã có nhóm quản lý ${existing.name}.`);
    state.teams.unshift({ id, name: text, active: true, leadMemberId: null, kind: 'management' });
  } else {
    state.teams.push({ id, name: text, active: true, leadMemberId: null });
  }
  events.push({ type: 'team_created', payload: { teamId: id, name: text, kind } });
}

function failIfRenameAmbiguous(state: RosterState, team: TeamState): void {
  const key = keyOf(team.name);
  const other = state.teams.find((entry) => entry.id !== team.id && keyOf(entry.name) === key);
  if (!other) return;
  fail(
    409,
    'team_rename_ambiguous',
    `Không đổi được tên ${team.name} vì còn tổ khác đang dùng tên này. Lịch sử tờ khai và phiếu chưa xác định được đúng tổ.`,
  );
}

function planRenameTeam(state: RosterState, cmd: { teamId: string; name: string }, events: TeamEvent[], effects: PlanEffect[]): void {
  const team = requireActiveTeam(state, cmd.teamId);
  const text = validateName(cmd.name);
  if (text === team.name) noChange();
  failIfTeamNameTaken(state, text, team.id);
  failIfRenameAmbiguous(state, team);
  const from = team.name;
  team.name = text;
  events.push({ type: 'team_renamed', payload: { teamId: team.id, from, to: text } });
  effects.push({ type: 'renameTeam', teamId: team.id, from, to: text });
}

function planReorderTeams(state: RosterState, cmd: { teamIds: string[] }, events: TeamEvent[]): void {
  const management = state.teams.filter((t) => t.active && t.kind === 'management');
  const activeTeams = state.teams.filter((t) => t.active && t.kind !== 'management');
  const activeIds = activeTeams.map((t) => t.id);
  const input = Array.isArray(cmd.teamIds) ? cmd.teamIds : [];
  const valid = input.length === activeIds.length && input.every((id) => activeIds.includes(id));
  if (!valid) fail(400, 'invalid_order', 'Danh sách tổ không khớp. Tải lại trang rồi thử lại.');
  if (input.every((id, index) => id === activeIds[index])) noChange();
  const byId = new Map(state.teams.map((t) => [t.id, t]));
  const reordered = input.map((id) => byId.get(id) as TeamState);
  const inactive = state.teams.filter((t) => !t.active);
  state.teams = [...management, ...reordered, ...inactive];
  events.push({ type: 'teams_reordered', payload: { order: reordered.map((t) => t.name) } });
}

function planRemoveTeam(state: RosterState, cmd: { teamId: string }, events: TeamEvent[]): void {
  const team = requireActiveTeam(state, cmd.teamId);
  const count = state.members.filter((m) => m.active && m.teamId === team.id).length;
  if (count > 0) fail(409, 'team_not_empty', `${team.name} còn ${count} nhân viên. Chuyển họ sang tổ khác trước.`);
  team.active = false;
  team.leadMemberId = null;
  events.push({ type: 'team_removed', payload: { teamId: team.id, name: team.name } });
}

function planSetTeamLead(state: RosterState, cmd: { teamId: string; memberId: string | null }, events: TeamEvent[]): void {
  const team = requireActiveTeam(state, cmd.teamId);
  if (team.kind === 'management') fail(409, 'lead_not_allowed', 'Nhóm quản lý không có trưởng tổ.');
  const oldName = team.leadMemberId ? state.members.find((m) => m.id === team.leadMemberId)?.name ?? '' : '';
  if (cmd.memberId === null) {
    if (team.leadMemberId === null) noChange();
    team.leadMemberId = null;
    events.push({ type: 'lead_changed', payload: { teamId: team.id, teamName: team.name, from: oldName, to: '' } });
    return;
  }
  const member = requireMember(state, cmd.memberId);
  if (!member.active || member.teamId !== team.id) {
    fail(409, 'lead_not_in_team', `Trưởng tổ phải là nhân viên đang ở ${team.name}.`);
  }
  if (team.leadMemberId === member.id) noChange();
  team.leadMemberId = member.id;
  events.push({ type: 'lead_changed', payload: { teamId: team.id, teamName: team.name, from: oldName, to: member.name } });
}

function planAddMember(state: RosterState, cmd: { teamId: string; name: string; aliases?: string[]; notes?: string }, events: TeamEvent[]): void {
  const team = requireActiveTeam(state, cmd.teamId);
  const text = validateName(cmd.name);
  failIfTaken(state, text, null);
  failIfDeparted(state, keyOf(text));
  const notes = validateNotes(cmd.notes ?? '');
  const aliases = cleanAliases(cmd.aliases, keyOf(text));
  for (const alias of aliases) failIfTaken(state, alias, null);
  const id = newMemberId(state, team.id, text);
  state.members.push({ id, name: text, notes, aliases, active: true, teamId: team.id, leftOn: null });
  state.memberships.push({ memberId: id, teamId: team.id, from: null, to: null });
  events.push({ type: 'member_added', payload: { memberId: id, name: text, teamId: team.id, teamName: team.name } });
}

function planUpdateMember(state: RosterState, cmd: { memberId: string; name?: string; aliases?: string[]; notes?: string }, events: TeamEvent[], effects: PlanEffect[]): void {
  const member = requireMember(state, cmd.memberId);
  if (!member.active) fail(409, 'member_inactive', `${member.name} đã nghỉ. Hãy dùng “Cho đi làm lại”.`);
  const renamed = cmd.name !== undefined && validateName(cmd.name) !== member.name;
  const finalName = cmd.name !== undefined ? validateName(cmd.name) : member.name;
  if (renamed) {
    failIfTaken(state, finalName, member.id);
    failIfDeparted(state, keyOf(finalName));
  }
  const finalNameKey = keyOf(finalName);
  let nextAliases = cmd.aliases !== undefined ? cleanAliases(cmd.aliases, finalNameKey) : [...member.aliases];
  if (renamed && keyOf(member.name) !== finalNameKey && !nextAliases.some((a) => keyOf(a) === keyOf(member.name))) {
    nextAliases.unshift(member.name);
  }
  nextAliases = nextAliases.slice(0, 5);
  for (const alias of nextAliases) failIfTaken(state, alias, member.id);
  const notes = cmd.notes !== undefined ? validateNotes(cmd.notes) : member.notes;

  const changes: Array<{ field: string; from: string; to: string }> = [];
  if (renamed) changes.push({ field: 'name', from: member.name, to: finalName });
  const aliasesSame = nextAliases.length === member.aliases.length && nextAliases.every((a, i) => a === member.aliases[i]);
  if (!aliasesSame) changes.push({ field: 'aliases', from: member.aliases.join(', '), to: nextAliases.join(', ') });
  if (notes !== member.notes) changes.push({ field: 'notes', from: member.notes, to: notes });
  if (changes.length === 0) noChange();

  member.name = finalName;
  member.aliases = nextAliases;
  member.notes = notes;
  if (renamed) effects.push({ type: 'renameMember', memberId: member.id, to: finalName });
  events.push({ type: 'member_updated', payload: { memberId: member.id, name: finalName, changes } });
}

function planMoveMember(state: RosterState, cmd: { memberId: string; toTeamId: string; from: string; updateDeclarations?: boolean; expectedDeclarations?: number; expectedDeclarationFingerprint?: string }, ctx: PlanContext, events: TeamEvent[], effects: PlanEffect[]): void {
  const member = requireMember(state, cmd.memberId);
  if (!member.active) fail(409, 'member_inactive', `${member.name} đã nghỉ. Hãy dùng “Cho đi làm lại”.`);
  const team = requireActiveTeam(state, cmd.toTeamId);
  const date = requireDate(cmd.from, ctx.today);

  const mine = state.memberships.filter((p) => p.memberId === member.id).sort(cmpPeriods);
  const before = mine.map((p) => ({ teamId: p.teamId, from: p.from, to: p.to }));
  const kept = mine.filter((p) => p.from === null || p.from < date).map((p) => ({ ...p }));
  const closing = kept.find((p) => p.to === null || p.to >= date);
  if (closing) closing.to = dayBefore(date);
  const prev = kept.length > 0 ? kept[kept.length - 1] : null;
  const merged = prev !== null && prev.teamId === team.id && prev.to === dayBefore(date);
  const result = merged
    ? [...kept.slice(0, -1), { memberId: member.id, teamId: team.id, from: prev.from, to: null }]
    : [...kept, { memberId: member.id, teamId: team.id, from: date, to: null }];

  const simplify = (list: Array<{ teamId: string; from: string | null; to: string | null }>) =>
    list.map((p) => ({ teamId: p.teamId, from: p.from, to: p.to })).sort(cmpPeriods);
  if (JSON.stringify(simplify(result)) === JSON.stringify(simplify(before))) {
    fail(409, 'same_team', `${member.name} đã ở ${team.name} từ ngày đó.`);
  }

  state.memberships = state.memberships.filter((p) => p.memberId !== member.id);
  state.memberships.push(...result);
  const fromTeamName = teamNameOf(state, member.teamId);
  member.teamId = team.id;
  clearLead(state, member.id, member.name, events);
  events.push({ type: 'member_moved', payload: { memberId: member.id, name: member.name, fromTeam: fromTeamName, toTeam: team.name, from: date } });
  if (cmd.updateDeclarations) {
    effects.push({ type: 'restampDeclarations', memberId: member.id, names: [member.name, ...member.aliases], toTeam: team.name, fromDate: date, expected: cmd.expectedDeclarations ?? -1, expectedFingerprint: cmd.expectedDeclarationFingerprint });
  }
}

function planLeaveMember(state: RosterState, cmd: { memberId: string; from: string }, ctx: PlanContext, events: TeamEvent[]): void {
  const member = requireMember(state, cmd.memberId);
  if (!member.active) fail(409, 'member_inactive', `${member.name} đã nghỉ. Hãy dùng “Cho đi làm lại”.`);
  const date = requireDate(cmd.from, ctx.today);
  const open = state.memberships.find((p) => p.memberId === member.id && p.to === null);
  if (open && open.from !== null && !(date > open.from)) {
    fail(400, 'invalid_date', `Ngày nghỉ phải sau ngày vào tổ (${fmtDmy(open.from)}).`);
  }
  if (open) open.to = dayBefore(date);
  member.active = false;
  member.leftOn = date;
  clearLead(state, member.id, member.name, events);
  events.push({ type: 'member_left', payload: { memberId: member.id, name: member.name, teamName: teamNameOf(state, member.teamId), from: date } });
}

function planReturnMember(state: RosterState, cmd: { memberId: string; teamId: string; from: string }, ctx: PlanContext, events: TeamEvent[]): void {
  const member = requireMember(state, cmd.memberId);
  if (member.active) fail(409, 'member_active', `${member.name} đang làm việc.`);
  const team = requireActiveTeam(state, cmd.teamId);
  const date = requireDate(cmd.from, ctx.today);
  if (member.leftOn && date < member.leftOn) {
    fail(400, 'invalid_date', `Ngày đi làm lại không được trước ngày nghỉ (${fmtDmy(member.leftOn)}).`);
  }
  failIfTaken(state, member.name, member.id);
  for (const alias of member.aliases) failIfTaken(state, alias, member.id);
  state.memberships.push({ memberId: member.id, teamId: team.id, from: date, to: null });
  member.active = true;
  member.leftOn = null;
  member.teamId = team.id;
  events.push({ type: 'member_returned', payload: { memberId: member.id, name: member.name, teamName: team.name, from: date } });
}

function planRemoveMember(state: RosterState, cmd: { memberId: string }, events: TeamEvent[], effects: PlanEffect[]): void {
  const member = requireMember(state, cmd.memberId);
  const mine = state.memberships.filter((p) => p.memberId === member.id);
  if (mine.length !== 1) fail(409, 'member_in_use', `${member.name} đã có dữ liệu trong hệ thống. Hãy dùng “Cho nghỉ”.`);
  const teamName = teamNameOf(state, member.teamId);
  state.memberships = state.memberships.filter((p) => p.memberId !== member.id);
  state.members = state.members.filter((m) => m.id !== member.id);
  for (const team of state.teams) {
    if (team.leadMemberId === member.id) team.leadMemberId = null;
  }
  effects.push({ type: 'guardUnused', memberId: member.id, names: [member.name, ...member.aliases] });
  events.push({ type: 'member_removed', payload: { memberId: member.id, name: member.name, teamName } });
}

function sortedMine(state: RosterState, memberId: string): MembershipState[] {
  return state.memberships.filter((p) => p.memberId === memberId).sort(cmpPeriods);
}

function planChangePeriodStart(
  state: RosterState,
  cmd: { memberId: string; from: string; newFrom: string; updateDeclarations?: boolean; expectedDeclarations?: number; expectedDeclarationFingerprint?: string },
  ctx: PlanContext,
  events: TeamEvent[],
  effects: PlanEffect[],
): void {
  const member = requireMember(state, cmd.memberId);
  if (!isYmd(cmd.from) || !isYmd(cmd.newFrom)) fail(400, 'invalid_date', 'Ngày không hợp lệ.');
  const newDate = requireDate(cmd.newFrom, ctx.today);
  const oldDate = cmd.from;
  if (newDate === oldDate) noChange();

  const mine = sortedMine(state, member.id);
  const index = mine.findIndex((p) => p.from === oldDate);
  if (index < 0) fail(409, 'period_not_found', 'Giai đoạn này vừa thay đổi. Tải lại trang rồi thử lại.');
  const target = mine[index] as MembershipState;
  const prev = index > 0 ? (mine[index - 1] as MembershipState) : null;

  if (target.to !== null && newDate > target.to) {
    fail(400, 'invalid_date', `Ngày mới phải trước hoặc bằng ngày kết thúc giai đoạn (${fmtDmy(target.to)}).`);
  }

  let kind: 'move' | 'return' | 'start';
  if (prev === null) {
    kind = 'start';
    target.from = newDate;
  } else if (prev.to === dayBefore(oldDate)) {
    kind = 'move';
    if (prev.from !== null && newDate <= prev.from) {
      fail(400, 'invalid_date', `Ngày mới phải sau ngày bắt đầu giai đoạn trước (${fmtDmy(prev.from)}).`);
    }
    prev.to = dayBefore(newDate);
    target.from = newDate;
  } else {
    kind = 'return';
    if (newDate <= (prev.to as string)) {
      fail(400, 'invalid_date', `Ngày đi làm lại không được trước ngày nghỉ (${fmtDmy(dayAfter(prev.to as string))}).`);
    }
    target.from = newDate;
  }

  const team = teamNameOf(state, target.teamId);
  const fromTeam = prev === null ? '' : teamNameOf(state, prev.teamId);
  events.push({
    type: 'period_date_changed',
    payload: { memberId: member.id, name: member.name, kind, team, fromTeam, oldDate, newDate },
  });
  if (kind !== 'start' && cmd.updateDeclarations) {
    const earlier = newDate < oldDate;
    effects.push({
      type: 'restampDeclarations',
      memberId: member.id,
      names: [member.name, ...member.aliases],
      toTeam: earlier ? team : fromTeam,
      fromDate: earlier ? newDate : oldDate,
      toDate: dayBefore(earlier ? oldDate : newDate),
      expected: cmd.expectedDeclarations ?? -1,
      expectedFingerprint: cmd.expectedDeclarationFingerprint,
    });
  }
}

function planChangeLeaveDate(
  state: RosterState,
  cmd: { memberId: string; leftOn: string; newLeftOn: string },
  ctx: PlanContext,
  events: TeamEvent[],
): void {
  const member = requireMember(state, cmd.memberId);
  if (!isYmd(cmd.leftOn) || !isYmd(cmd.newLeftOn)) fail(400, 'invalid_date', 'Ngày không hợp lệ.');
  const newDate = requireDate(cmd.newLeftOn, ctx.today);
  const oldDate = cmd.leftOn;
  if (newDate === oldDate) noChange();

  const mine = sortedMine(state, member.id);
  const index = mine.findIndex((p, i) => {
    if (p.to === null || dayAfter(p.to) !== oldDate) return false;
    const next = i + 1 < mine.length ? (mine[i + 1] as MembershipState) : null;
    if (next !== null) return next.from !== oldDate;
    return !member.active && member.leftOn === oldDate;
  });
  if (index < 0) fail(409, 'period_not_found', 'Giai đoạn này vừa thay đổi. Tải lại trang rồi thử lại.');
  const target = mine[index] as MembershipState;
  const next = index + 1 < mine.length ? (mine[index + 1] as MembershipState) : null;

  if (target.from !== null && newDate <= target.from) {
    fail(400, 'invalid_date', `Ngày nghỉ phải sau ngày vào tổ (${fmtDmy(target.from)}).`);
  }
  if (next !== null && next.from !== null && newDate > next.from) {
    fail(400, 'invalid_date', `Ngày nghỉ không được sau ngày đi làm lại (${fmtDmy(next.from)}).`);
  }

  target.to = dayBefore(newDate);
  if (next === null) member.leftOn = newDate;
  events.push({
    type: 'period_date_changed',
    payload: { memberId: member.id, name: member.name, kind: 'leave', team: teamNameOf(state, target.teamId), fromTeam: '', oldDate, newDate },
  });
}

export function applyTeamCommand(state: RosterState, command: TeamCommand, ctx: PlanContext): PlanResult {
  const next = structuredClone(state) as RosterState;
  const events: TeamEvent[] = [];
  const effects: PlanEffect[] = [];
  switch (command.type) {
    case 'createTeam':
      planCreateTeam(next, command, events);
      break;
    case 'renameTeam':
      planRenameTeam(next, command, events, effects);
      break;
    case 'reorderTeams':
      planReorderTeams(next, command, events);
      break;
    case 'removeTeam':
      planRemoveTeam(next, command, events);
      break;
    case 'setTeamLead':
      planSetTeamLead(next, command, events);
      break;
    case 'addMember':
      planAddMember(next, command, events);
      break;
    case 'updateMember':
      planUpdateMember(next, command, events, effects);
      break;
    case 'moveMember':
      planMoveMember(next, command, ctx, events, effects);
      break;
    case 'leaveMember':
      planLeaveMember(next, command, ctx, events);
      break;
    case 'returnMember':
      planReturnMember(next, command, ctx, events);
      break;
    case 'removeMember':
      planRemoveMember(next, command, events, effects);
      break;
    case 'changePeriodStart':
      planChangePeriodStart(next, command, ctx, events, effects);
      break;
    case 'changeLeaveDate':
      planChangeLeaveDate(next, command, ctx, events);
      break;
    default:
      notFound();
  }
  return { state: next, events, effects };
}

type RosterMemberWire = { id: string; name: string; notes?: string; aliases?: string[] };

function memberWire(member: MemberState): RosterMemberWire {
  const wire: RosterMemberWire = { id: member.id, name: member.name };
  if (member.notes) wire.notes = member.notes;
  if (member.aliases.length > 0) wire.aliases = [...member.aliases];
  return wire;
}

export function toRosterDocument(state: RosterState, revision: number): Record<string, unknown> {
  const teams = state.teams
    .filter((t) => t.active)
    .map((team) => {
      const members = state.members
        .filter((m) => m.active && m.teamId === team.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' }))
        .map(memberWire);
      const wire: Record<string, unknown> = { id: team.id, name: team.name };
      if (team.kind === 'management') wire.kind = 'management';
      if (team.leadMemberId) wire.leadMemberId = team.leadMemberId;
      wire.members = members;
      return wire;
    });
  const departed = state.members.filter((m) => !m.active).map((m) => ({ ...memberWire(m), leftOn: m.leftOn ?? '', lastTeamId: m.teamId }));
  const referenced = new Set(state.memberships.map((p) => p.teamId));
  const formerTeams = state.teams
    .filter((t) => !t.active && referenced.has(t.id))
    .map((t) => (t.kind === 'management' ? { id: t.id, name: t.name, kind: 'management' } : { id: t.id, name: t.name }));
  const doc: Record<string, unknown> = { version: 1, revision, teams };
  if (departed.length > 0) doc.departed = departed;
  if (formerTeams.length > 0) doc.formerTeams = formerTeams;
  if (state.memberships.length > 0) {
    doc.memberships = state.memberships.map((p) => ({ memberId: p.memberId, teamId: p.teamId, from: p.from, to: p.to }));
  }
  return doc;
}
