const DEFAULT_ROSTER = Object.freeze({
  version: 1,
  teams: [
    {
      id: "team-1",
      name: "Team 1",
      members: [
        { id: "team-1-phuong", name: "Ph\u01b0\u01a1ng" },
        { id: "team-1-hanh", name: "H\u1ea1nh" },
        { id: "team-1-bao", name: "B\u1ea3o" },
        { id: "team-1-ha-be", name: "H\u00e0 B\u00e9" },
        { id: "team-1-huong", name: "H\u01b0\u01a1ng" },
      ],
    },
    {
      id: "team-2",
      name: "Team 2",
      members: [
        { id: "team-2-tuan", name: "Tu\u1ea5n" },
        { id: "team-2-hoa", name: "H\u00f2a" },
        { id: "team-2-thu", name: "Thu" },
        { id: "team-2-hang", name: "H\u1eb1ng" },
        { id: "team-2-huyen", name: "Huy\u1ec1n" },
      ],
    },
    {
      id: "team-3",
      name: "Team 3",
      members: [
        { id: "team-3-hoc", name: "H\u1ecdc" },
        { id: "team-3-thanh", name: "Thanh" },
        { id: "team-3-huy", name: "Huy" },
        { id: "team-3-linh", name: "Linh" },
        { id: "team-3-thao", name: "Th\u1ea3o" },
        { id: "team-3-hung", name: "H\u01b0ng" },
      ],
    },
  ],
});

function copyRosterExtras(source, target) {
  if (!source || typeof source !== "object") return target;
  if (typeof source.revision === "number") target.revision = source.revision;
  if (Array.isArray(source.departed)) target.departed = structuredClone(source.departed);
  if (Array.isArray(source.formerTeams)) target.formerTeams = structuredClone(source.formerTeams);
  if (Array.isArray(source.memberships)) target.memberships = structuredClone(source.memberships);
  return target;
}

function deepCloneRoster(roster) {
  const clone = {
    version: roster?.version ?? 1,
    teams: Array.isArray(roster?.teams)
      ? roster.teams.map((team) => {
        const teamClone = {
          id: team.id,
          name: team.name,
          members: Array.isArray(team.members)
            ? team.members.map((member) => {
              const memberClone = {
                id: member.id,
                name: member.name,
                notes: member.notes ?? "",
              };
              if (Array.isArray(member.aliases) && member.aliases.length) memberClone.aliases = [...member.aliases];
              return memberClone;
            })
            : [],
        };
        if (team.kind === "management") teamClone.kind = "management";
        if (typeof team.leadMemberId === "string" && team.leadMemberId) teamClone.leadMemberId = team.leadMemberId;
        return teamClone;
      })
      : [],
  };
  return copyRosterExtras(roster, clone);
}

export function createTeamRosterStore({
  getItem = () => null,
  writeRemote = async (_key, value) => ({ value, meta: {} }),
  updateCachedItem = () => { },
  subscribe = () => () => { },
  pushAuditLog = null,
  safeParse = (_json, fallback) => fallback,
  normalizeStr = (value) => String(value ?? "").replace(/\s+/g, " ").trim(),
  stripDiacritics = (value) =>
    normalizeStr(value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim(),
  normalizeName = (value) => stripDiacritics(value).toLowerCase(),
  sanitizeMSTRow = (row) => row,
  teamKey = "team_roster_v1",
  defaultRoster = DEFAULT_ROSTER,
  reportSubscribeError = (...args) => console.error(...args),
} = {}) {
  function slugify(value, fallback = "") {
    const base = stripDiacritics(value) || fallback;
    const slug = base
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return slug || fallback || "item";
  }

  function sanitizeAliasList(rawAliases, ownNameKey) {
    if (!Array.isArray(rawAliases)) return [];
    const seen = new Set();
    const aliases = [];
    for (const raw of rawAliases) {
      const alias = normalizeStr(raw);
      const key = normalizeName(alias);
      if (!key || key === ownNameKey || seen.has(key)) continue;
      seen.add(key);
      aliases.push(alias);
    }
    return aliases;
  }

  function sanitizeMember(member, teamId, usedMemberIds, index) {
    const name = normalizeStr(member?.name);
    if (!name) return null;

    let candidateId = normalizeStr(member?.id);
    const memberFallback = `nv-${index + 1}`;
    if (!candidateId) {
      candidateId = `${teamId}-${slugify(name, memberFallback)}`;
    }
    candidateId = slugify(candidateId, `${teamId}-nv-${index + 1}`);

    let suffix = 1;
    let finalId = candidateId;
    while (usedMemberIds.has(finalId)) {
      finalId = `${candidateId}-${suffix++}`;
    }
    usedMemberIds.add(finalId);

    const notes = normalizeStr(member?.notes);
    const aliases = sanitizeAliasList(member?.aliases, normalizeName(name));
    const result = notes ? { id: finalId, name, notes } : { id: finalId, name };
    if (aliases.length) result.aliases = aliases;
    return result;
  }

  function sanitizeTeam(team, fallbackName, usedTeamIds, index) {
    const name = normalizeStr(team?.name) || fallbackName || `Team ${index + 1}`;

    let candidateId = normalizeStr(team?.id);
    if (!candidateId) {
      candidateId = `team-${slugify(name, String(index + 1))}`;
    }
    candidateId = slugify(candidateId, `team-${index + 1}`);
    if (!candidateId.startsWith("team-")) {
      candidateId = `team-${candidateId}`;
    }

    let suffix = 1;
    let finalId = candidateId;
    while (usedTeamIds.has(finalId)) {
      finalId = `${candidateId}-${suffix++}`;
    }
    usedTeamIds.add(finalId);

    const rawMembers = Array.isArray(team?.members) ? team.members : [];
    const usedMemberIds = new Set();
    const members = rawMembers
      .map((member, idx) => sanitizeMember(member, finalId, usedMemberIds, idx))
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name, "vi", { sensitivity: "base" }));

    const result = { id: finalId, name, members };
    if (team?.kind === "management") result.kind = "management";
    const leadMemberId = normalizeStr(team?.leadMemberId);
    if (leadMemberId) result.leadMemberId = leadMemberId;
    return result;
  }

  function sanitizeRoster(data) {
    if (!data) {
      return deepCloneRoster(defaultRoster);
    }

    const teamsInput = Array.isArray(data.teams)
      ? data.teams
      : Array.isArray(data)
        ? data
        : [];

    if (!teamsInput.length) {
      return deepCloneRoster(defaultRoster);
    }

    const usedTeamIds = new Set();
    const teams = teamsInput
      .map((team, idx) => sanitizeTeam(team, team?.name, usedTeamIds, idx))
      .filter(Boolean);

    if (!teams.length) {
      return deepCloneRoster(defaultRoster);
    }

    return copyRosterExtras(data, { version: 1, teams });
  }

  function getTeamRoster() {
    const raw = safeParse(getItem(teamKey), null);
    // Đường đọc không ghi: cache chưa có dữ liệu thì chỉ trả roster mặc định. Gửi roster mặc định lên máy chủ ở đây
    // sẽ ghi đè roster thật khi trình duyệt chưa kịp nạp dữ liệu.
    return sanitizeRoster(raw);
  }

  function subscribeTeamRoster(listener) {
    const callback = typeof listener === "function" ? listener : null;
    if (!callback) {
      return () => { };
    }

    const emit = () => {
      try {
        callback(getTeamRoster());
      } catch (error) {
        reportSubscribeError("Khong the cap nhat danh sach to doi", error);
      }
    };

    const unsubscribe = subscribe(teamKey, emit);
    emit();

    return () => {
      if (typeof unsubscribe === "function") {
        unsubscribe();
      }
    };
  }

  /**
   * Lưu Tổ đội: gửi máy chủ, máy chủ xác nhận rồi mới ghi cache bằng roster máy chủ trả về. Máy chủ đồng bộ gán MST
   * trong cùng thao tác; `mstSync` cho biết bao nhiêu dòng gán MST đổi theo. Lỗi thì ném, cache giữ nguyên.
   */
  async function saveTeamRoster(next, { actor = "system", detail = "" } = {}) {
    const normalizedInput =
      Array.isArray(next?.teams) || Array.isArray(next)
        ? next
        : deepCloneRoster(defaultRoster);

    const sanitized = sanitizeRoster(
      Array.isArray(normalizedInput)
        ? { version: 1, teams: normalizedInput }
        : normalizedInput,
    );
    const response = await writeRemote(teamKey, JSON.stringify(sanitized));
    const serverValue = typeof response?.value === "string" ? safeParse(response.value, null) : response?.value;
    const roster = Array.isArray(serverValue?.teams) ? sanitizeRoster(serverValue) : sanitized;
    updateCachedItem(teamKey, JSON.stringify(roster));

    if (typeof pushAuditLog === "function") {
      pushAuditLog({
        actor,
        action: "team.save",
        detail: detail || `Cap nhat ${roster.teams.length} to doi`,
      });
    }

    return { roster, mstSync: response?.meta?.mstSync ?? null };
  }

  async function setTeamRoster(next, options = {}) {
    return (await saveTeamRoster(next, options)).roster;
  }

  function mapMemberNamesToTeams(source) {
    const roster = sanitizeRoster(
      Array.isArray(source?.teams) || Array.isArray(source)
        ? source
        : deepCloneRoster(defaultRoster),
    );

    const map = new Map();
    for (const team of roster.teams) {
      const teamName = normalizeStr(team?.name);
      if (!teamName) continue;

      for (const member of team.members || []) {
        const memberName = normalizeStr(member?.name);
        const key = normalizeName(memberName);
        if (!key || map.has(key)) continue;

        map.set(key, {
          team: teamName,
          name: memberName,
        });
      }
    }
    for (const team of roster.teams) {
      const teamName = normalizeStr(team?.name);
      if (!teamName) continue;

      for (const member of team.members || []) {
        const memberName = normalizeStr(member?.name);
        if (!memberName) continue;

        for (const alias of Array.isArray(member?.aliases) ? member.aliases : []) {
          const aliasKey = normalizeName(alias);
          if (!aliasKey || map.has(aliasKey)) continue;

          map.set(aliasKey, {
            team: teamName,
            name: memberName,
          });
        }
      }
    }
    return map;
  }

  function applyTeamRosterToMST(rosterLike, rows, options = {}) {
    const sanitizedRoster = sanitizeRoster(
      Array.isArray(rosterLike?.teams) || Array.isArray(rosterLike)
        ? rosterLike
        : deepCloneRoster(defaultRoster),
    );
    const memberMap = mapMemberNamesToTeams(sanitizedRoster);

    const previousRoster = options?.previousRoster
      ? sanitizeRoster(options.previousRoster)
      : null;

    if (previousRoster) {
      const prevById = new Map();
      for (const team of previousRoster.teams) {
        const prevTeamName = normalizeStr(team?.name);
        for (const member of team.members || []) {
          prevById.set(member.id, {
            name: normalizeStr(member?.name),
            team: prevTeamName,
          });
        }
      }

      for (const team of sanitizedRoster.teams) {
        const teamName = normalizeStr(team?.name);
        for (const member of team.members || []) {
          const info = {
            team: teamName,
            name: normalizeStr(member?.name),
          };
          const prev = prevById.get(member.id);
          if (!prev) continue;

          const prevKey = normalizeName(prev.name);
          if (prevKey) {
            memberMap.set(prevKey, info);
          }
        }
      }
    }

    const sanitizedRows = Array.isArray(rows)
      ? rows.map((row) => sanitizeMSTRow(row)).filter(Boolean)
      : [];

    let changed = false;
    const updated = sanitizedRows.map((row) => {
      const importKey = normalizeName(row.person_import);
      const exportKey = normalizeName(row.person_export);
      const importInfo = importKey ? memberMap.get(importKey) : null;
      const exportInfo = exportKey ? memberMap.get(exportKey) : null;
      const preferredInfo = importInfo || exportInfo;

      let next = row;
      const applyChanges = (updates) => {
        if (next === row) {
          next = { ...row };
        }
        Object.assign(next, updates);
        changed = true;
      };

      if (importInfo?.name && importInfo.name !== row.person_import) {
        applyChanges({ person_import: importInfo.name });
      }
      if (exportInfo?.name && exportInfo.name !== row.person_export) {
        applyChanges({ person_export: exportInfo.name });
      }

      const targetTeam = preferredInfo?.team;
      if (targetTeam && normalizeName(row.team) !== normalizeName(targetTeam)) {
        applyChanges({ team: targetTeam });
      }

      return next;
    });

    return { rows: updated, changed };
  }

  return {
    getTeamRoster,
    subscribeTeamRoster,
    setTeamRoster,
    saveTeamRoster,
    mapMemberNamesToTeams,
    applyTeamRosterToMST,
  };
}
