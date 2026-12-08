// teamTimeline.js — chọn tổ của một người theo ngày tờ khai (spec team-roster-upgrade, design mục 3).
// Thuần: không đọc đồng hồ, chỉ import normalizeName/normalizeStr/mapMemberNamesToTeams và isYmd.

import { mapMemberNamesToTeams, normalizeName, normalizeStr } from "./reportingLegacySupport.js";
import { isYmd } from "./ruleTimeline.js";

const asObject = (value) => (value && typeof value === "object" ? value : {});
const asArray = (value) => (Array.isArray(value) ? value : []);

export function lastDayOfMonth(ym) {
  const match = typeof ym === "string" ? ym.match(/^(\d{4})-(\d{2})$/) : null;
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return "";
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${match[1]}-${match[2]}-${String(day).padStart(2, "0")}`;
}

const teamNameLookup = (roster) => {
  const names = new Map();
  for (const team of asArray(asObject(roster).teams)) {
    if (team && typeof team.id === "string" && typeof team.name === "string") names.set(team.id, team.name);
  }
  for (const team of asArray(asObject(roster).formerTeams)) {
    if (team && typeof team.id === "string" && typeof team.name === "string" && !names.has(team.id)) {
      names.set(team.id, team.name);
    }
  }
  return (id) => names.get(id) || "";
};

const validPeriodsOf = (memberships, memberId, teamName) =>
  memberships
    .filter(
      (p) =>
        p &&
        p.memberId === memberId &&
        (p.from === null || isYmd(p.from)) &&
        (p.to === null || isYmd(p.to)) &&
        teamName(p.teamId) !== "",
    )
    .map((p) => ({ teamId: p.teamId, team: teamName(p.teamId), from: p.from, to: p.to }))
    .sort((a, b) => {
      if (a.from === null && b.from === null) return 0;
      if (a.from === null) return -1;
      if (b.from === null) return 1;
      return a.from < b.from ? -1 : a.from > b.from ? 1 : 0;
    });

// Tra cứu kind của tổ (design 3.3 spec team-roster-manager-dates): theo team id trên roster.teams
// rồi roster.formerTeams; khi period không có team id (roster không memberships) thì theo
// normalizeName(tên tổ) trên cùng hai danh sách. Chỉ 'management' mới countOnly.
const kindLookupOf = (roster) => {
  const byId = new Map();
  const byName = new Map();
  const remember = (team) => {
    if (!team || team.kind !== "management") return;
    if (typeof team.id === "string" && team.id) byId.set(team.id, true);
    const key = normalizeName(team.name);
    if (key) byName.set(key, true);
  };
  for (const team of asArray(asObject(roster).teams)) remember(team);
  for (const team of asArray(asObject(roster).formerTeams)) remember(team);
  return { byId, byName };
};

export function buildTeamTimeline(input) {
  const roster = asObject(input);
  const byKey = new Map();
  const kindLookup = kindLookupOf(roster);
  try {
    const current = mapMemberNamesToTeams(roster);
    const byName = new Map();
    for (const [key, value] of current.entries()) {
      if (!byName.has(value.name)) {
        byName.set(value.name, {
          memberId: "",
          name: value.name,
          active: true,
          leftOn: null,
          periods: [{ teamId: "", team: value.team, from: null, to: null }],
        });
      }
      byKey.set(key, byName.get(value.name));
    }

    const memberships = asArray(roster.memberships);
    if (memberships.length > 0) {
      const teamName = teamNameLookup(roster);
      for (const team of asArray(roster.teams)) {
        for (const member of asArray(team && team.members)) {
          if (!member || typeof member.id !== "string") continue;
          const periods = validPeriodsOf(memberships, member.id, teamName);
          if (periods.length === 0) continue;
          const person = byKey.get(normalizeName(member.name));
          if (!person) continue;
          person.memberId = member.id;
          person.periods = periods;
        }
      }
      const departed = asArray(roster.departed)
        .filter((d) => d && typeof d.name === "string")
        .slice()
        .sort((a, b) => {
          const la = typeof a.leftOn === "string" ? a.leftOn : "";
          const lb = typeof b.leftOn === "string" ? b.leftOn : "";
          return la > lb ? -1 : la < lb ? 1 : 0;
        });
      for (const entry of departed) {
        const periods = validPeriodsOf(memberships, entry.id, teamName);
        if (periods.length === 0) continue;
        const person = {
          memberId: typeof entry.id === "string" ? entry.id : "",
          name: entry.name,
          active: false,
          leftOn: typeof entry.leftOn === "string" ? entry.leftOn : null,
          periods,
        };
        const keys = [normalizeName(entry.name)];
        for (const alias of asArray(entry.aliases)) {
          const aliasKey = normalizeName(alias);
          if (aliasKey && !keys.includes(aliasKey)) keys.push(aliasKey);
        }
        for (const key of keys) {
          if (key && !byKey.has(key)) byKey.set(key, person);
        }
      }
    }
  } catch {
    // never throws: dữ liệu xấu thì trả timeline rỗng, resolveTeamMember sẽ trả known:false
  }
  return { byKey, kindLookup };
}

export function resolveTeamMember(timeline, rawName, ymd) {
  const fallback = { known: false, name: normalizeStr(rawName), team: "", memberId: "", countOnly: false };
  const key = normalizeName(rawName);
  if (!key) return fallback;
  const person = timeline && timeline.byKey instanceof Map ? timeline.byKey.get(key) : undefined;
  if (!person) return fallback;
  const periods = asArray(person.periods);
  let chosen = null;
  if (isYmd(ymd)) {
    chosen =
      periods.find((p) => (p.from === null || p.from <= ymd) && (p.to === null || ymd <= p.to)) || null;
    if (!chosen) {
      for (const p of periods) {
        if (p.from === null || p.from <= ymd) chosen = p;
      }
      if (!chosen) chosen = periods[0] || null;
    }
  } else {
    chosen = periods[periods.length - 1] || null;
  }
  let countOnly = false;
  if (chosen) {
    const lookup = asObject(timeline).kindLookup;
    if (lookup && lookup.byId instanceof Map && lookup.byName instanceof Map) {
      countOnly =
        typeof chosen.teamId === "string" && chosen.teamId !== ""
          ? lookup.byId.get(chosen.teamId) === true
          : lookup.byName.get(normalizeName(chosen.team)) === true;
    }
  }
  return {
    known: true,
    name: person.name,
    team: chosen ? chosen.team : "",
    memberId: typeof person.memberId === "string" ? person.memberId : "",
    countOnly,
  };
}

export function periodsOfMember(input, memberId) {
  const roster = asObject(input);
  if (typeof memberId !== "string" || memberId === "") return [];
  const teamName = teamNameLookup(roster);
  const periods = validPeriodsOf(asArray(roster.memberships), memberId, teamName);
  if (periods.length > 0) return periods;
  for (const team of asArray(roster.teams)) {
    const found = asArray(team && team.members).some((m) => m && m.id === memberId);
    if (found) return [{ teamId: team.id, team: team.name, from: null, to: null }];
  }
  return [];
}
