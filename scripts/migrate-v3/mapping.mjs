// Ánh xạ dữ liệu v3 (kho khoá–giá trị SQLite) sang v4 (PostgreSQL). Hàm thuần, không I/O.
// Quyết định 21/12/2026 (Lan giao tự quyết, báo cáo sau):
// - Tổ đội lấy theo danh sách thật Lan dựng trên máy thử, bỏ 5 nhân viên giả.
// - Tên tắt của v3 đổi sang họ tên đầy đủ; tên tắt được giữ làm tên gọi khác (alias).
// - "Team 1/2/3" của v3 đổi thành "Tổ 1/2/3"; nhóm "Thúy Hà" là nhóm quản lý.

export const FAKE_STAFF = Object.freeze(['Vũ Đức Thắng', 'Đỗ Thị Lan', 'Phạm Quốc Bảo', 'Lê Thị Mai', 'Trần Văn Minh']);

export const TEAM_NAME_MAP = Object.freeze({
  'Team 1': 'Tổ 1',
  'Team 2': 'Tổ 2',
  'Team 3': 'Tổ 3',
  'Thúy Hà': 'Quản lý',
});

// Tên dùng trong v3 → họ tên trong danh sách Tổ đội thật (đối chiếu tên gọi khác Lan đã nhập).
export const V3_NAME_MAP = Object.freeze({
  'Học': 'Nguyễn Văn Học',
  'Huyền': 'Nguyễn Vũ Phương Huyền',
  'Thu': 'Nguyễn Thị Thu',
  'Huy': 'Dương Hoàng Huy',
  'Thảo': 'Nguyễn Phương Thảo',
  'Hòa': 'Nguyễn Xuân Hòa',
  'Phương': 'Nguyễn Thị Phương',
  'Hạnh': 'Lê Thị Hồng Hạnh',
  'Tuấn': 'Phạm Văn Tuấn',
  'Thanh': 'Nguyễn Thị Thanh',
  'Linh': 'Nguyễn Thế Linh',
  'Hà Bé': 'Đặng Thu Hà',
  'Hằng': 'Nguyễn Thị Hằng',
  'Hương': 'Ngô Thúy Hương',
  'Bảo': 'Phùng Hoàng Quốc Bảo',
  'Quốc Bảo': 'Phùng Hoàng Quốc Bảo',
  'Hưng': 'Trần Quang Hưng',
  'Hà Mới': 'Nguyễn Thị Thu Hà',
  'Thúy Hà': 'Nguyễn Thị Thúy Hà',
});

// Người có trong v3 nhưng chưa có trong danh sách thật: thêm như người đã nghỉ để giữ lịch sử.
export const DEPARTED_EXTRAS = Object.freeze([
  Object.freeze({ fullName: 'Hà My', teamName: 'Tổ 1', leftOn: '2026-06-01', legacyMemberId: 'team-to-1-ha-my' }),
]);

export function foldName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const text = (value) => String(value ?? '').trim();

export function splitAliases(list) {
  const out = [];
  for (const entry of Array.isArray(list) ? list : []) {
    for (const part of String(entry ?? '').split(',')) {
      const alias = part.trim();
      if (alias && !out.some((item) => foldName(item) === foldName(alias))) out.push(alias);
    }
  }
  return out;
}

function dayBefore(ymd) {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/**
 * Danh sách Tổ đội cho bản chính thức từ danh sách máy thử.
 * testTeams: [{ id, legacyTeamId, name, kind, sortOrder, active, leadMemberKey }]
 * testMembers: [{ id, teamId, legacyMemberId, fullName, aliases, leftOn, active, sortOrder, notes }]
 * Trả về teams/members/memberships (mỗi người một khoảng, từ không giới hạn tới ngày trước ngày nghỉ) và cảnh báo.
 */
export function buildProductionRoster({ testTeams, testMembers, fakeNames = FAKE_STAFF, nameMap = V3_NAME_MAP, departedExtras = DEPARTED_EXTRAS }) {
  const warnings = [];
  const fakeSet = new Set(fakeNames.map(foldName));
  const members = [];
  for (const member of testMembers) {
    if (fakeSet.has(foldName(member.fullName))) continue;
    members.push({ ...member, aliases: splitAliases(member.aliases) });
  }
  // Đội còn người, hoặc đang hoạt động (đội rỗng đã tắt thì bỏ).
  const teams = testTeams.filter((team) => team.active === 1 || members.some((member) => member.teamId === team.id));
  const teamIds = new Set(teams.map((team) => team.id));
  for (const team of teams) {
    if (team.leadMemberKey && !members.some((member) => member.legacyMemberId === team.leadMemberKey)) {
      warnings.push(`Trưởng tổ ${team.name} không còn trong danh sách — bỏ trưởng tổ.`);
      team.leadMemberKey = '';
    }
  }
  for (const extra of departedExtras) {
    const team = teams.find((entry) => entry.name === extra.teamName);
    if (!team) {
      warnings.push(`Không tìm thấy ${extra.teamName} cho ${extra.fullName}.`);
      continue;
    }
    if (members.some((member) => foldName(member.fullName) === foldName(extra.fullName))) continue;
    members.push({
      id: null,
      teamId: team.id,
      legacyMemberId: extra.legacyMemberId,
      fullName: extra.fullName,
      aliases: [],
      leftOn: extra.leftOn,
      active: 0,
      sortOrder: 99,
      notes: 'Chuyển từ v3: đã nghỉ, chưa có họ tên đầy đủ.',
    });
  }
  // Tên tắt v3 thành tên gọi khác của người tương ứng.
  for (const [shortName, fullName] of Object.entries(nameMap)) {
    const member = members.find((entry) => foldName(entry.fullName) === foldName(fullName));
    if (!member) {
      warnings.push(`Tên v3 "${shortName}" trỏ tới "${fullName}" nhưng người này không có trong danh sách.`);
      continue;
    }
    if (foldName(shortName) !== foldName(member.fullName) && !member.aliases.some((alias) => foldName(alias) === foldName(shortName))) {
      member.aliases.push(shortName);
    }
  }
  const memberships = members
    .filter((member) => teamIds.has(member.teamId))
    .map((member) => ({
      legacyMemberId: member.legacyMemberId,
      teamId: member.teamId,
      from: null,
      to: member.leftOn ? dayBefore(member.leftOn) : null,
    }));
  return { teams, members: members.filter((member) => teamIds.has(member.teamId)), memberships, warnings };
}

/** Bộ tra tên: tên v3 hoặc tên gọi khác → họ tên đầy đủ; không khớp thì giữ nguyên. */
export function createNameResolver(members, nameMap = V3_NAME_MAP) {
  const index = new Map();
  for (const member of members) {
    index.set(foldName(member.fullName), member.fullName);
  }
  for (const member of members) {
    for (const alias of member.aliases || []) {
      const key = foldName(alias);
      if (key && !index.has(key)) index.set(key, member.fullName);
    }
  }
  for (const [shortName, fullName] of Object.entries(nameMap)) {
    if (!index.has(foldName(shortName))) index.set(foldName(shortName), fullName);
  }
  const unknown = new Map();
  const resolve = (name) => {
    const raw = text(name);
    if (!raw) return '';
    const hit = index.get(foldName(raw));
    if (hit) return hit;
    unknown.set(raw, (unknown.get(raw) || 0) + 1);
    return raw;
  };
  resolve.unknown = unknown;
  return resolve;
}

export function mapTeamName(name, teamMap = TEAM_NAME_MAP) {
  const raw = text(name);
  if (!raw) return '';
  const hit = Object.entries(teamMap).find(([from]) => foldName(from) === foldName(raw));
  return hit ? hit[1] : raw;
}

/** "Luồng Xanh" / "Luồng vàng" / "Luồng đỏ" của v3 → mã phân luồng v4. */
export function mapCustomsChannel(value) {
  const folded = foldName(value).replace(/^luong\s+/, '');
  if (folded === 'xanh') return 'xanh';
  if (folded === 'vang') return 'vang';
  if (folded === 'do') return 'do';
  return '';
}

const codeList = (value) =>
  [...new Set((Array.isArray(value) ? value : []).map((code) => text(code).toUpperCase()).filter(Boolean))];

/**
 * Phần ghi đè cho một tờ khai v3 sau khi đã qua mapImportedDeclaration của v4 (khoá, mã, ngày).
 * Giữ nguyên ngữ nghĩa giấy phép v3: số nhập tay (licenseManualCount) thắng số đếm từ mã.
 */
export function mapDeclarationOverrides(row, { resolveName, teamMap = TEAM_NAME_MAP }) {
  const staff = resolveName(row.nhan_vien);
  const team = mapTeamName(row.team, teamMap);
  const sourceCodes = codeList(row.licenseSourceCodes ?? row.licenseCodes);
  const excluded = codeList(row.licenseExcludedCodes).filter((code) => sourceCodes.includes(code));
  const manual = Number(row.licenseManualCount);
  const counted = Number(row.licenses ?? row.so_luong_gp);
  const licenseCount = Number.isFinite(manual) && row.licenseManualCount !== null && row.licenseManualCount !== ''
    ? Math.max(0, Math.round(manual))
    : Number.isFinite(counted) ? Math.max(0, Math.round(counted)) : 0;
  const agency = text(row.agency) || text(row.dai_ly) || (Array.isArray(row.agents) ? row.agents.map(text).filter(Boolean).join(', ') : '');
  const overrides = {
    nhan_vien: staff,
    staff_name_snapshot: staff,
    team,
    team_name_snapshot: team,
    agency,
    agency_text: agency,
    dai_ly: agency,
    licenseSourceCodes: sourceCodes,
    licenseExcludedCodes: excluded,
    licenseCodes: sourceCodes.filter((code) => !excluded.includes(code)),
    license_count: licenseCount,
    licenses: licenseCount,
    so_luong_gp: licenseCount,
    licenseManualCount: licenseCount,
    co_line_count: Math.max(0, Math.round(Number(row.co_line_count) || 0)),
    customs_channel: mapCustomsChannel(row.phan_luong),
    customs_office_code: text(row.ma_hq).toUpperCase(),
    ma_hq: text(row.ma_hq).toUpperCase(),
  };
  if (typeof row.isExport === 'boolean') {
    overrides.is_export = row.isExport;
    overrides.isExport = row.isExport;
  }
  const review = row.reviewed === true
    ? { reviewedAt: text(row.reviewed_at) || null, reviewedBy: text(row.reviewed_by) || null }
    : null;
  const deleted = text(row.deleted_at) ? { at: text(row.deleted_at), by: text(row.deleted_by) || 'v3' } : null;
  return { overrides, review, deleted };
}

export function mapMstRow(row, { resolveName, teamMap = TEAM_NAME_MAP }) {
  return {
    mst: text(row.mst).replace(/\D/g, ''),
    company: text(row.company),
    person_import: resolveName(row.person_import),
    person_export: resolveName(row.person_export),
    team: mapTeamName(row.team, teamMap),
    effective_from: text(row.effective_from),
    effective_to: text(row.effective_to),
    status: text(row.status),
  };
}

/**
 * v3 cho phép giai đoạn cũ kết thúc đúng ngày (hoặc sau ngày) giai đoạn mới bắt đầu; v4 cấm chồng ngày
 * (ngày kết thúc tính cả ngày đó). Giai đoạn mới thắng từ ngày bắt đầu: giai đoạn cũ kết thúc hôm trước.
 */
export function normalizeMstPeriods(rows) {
  const byMst = new Map();
  for (const row of rows) {
    const list = byMst.get(row.mst) || [];
    list.push({ ...row });
    byMst.set(row.mst, list);
  }
  const out = [];
  const adjusted = [];
  for (const list of byMst.values()) {
    list.sort((a, b) => (a.effective_from || '').localeCompare(b.effective_from || ''));
    for (let index = 0; index + 1 < list.length; index += 1) {
      const current = list[index];
      const next = list[index + 1];
      if (!next.effective_from) continue;
      const end = current.effective_to || '9999-12-31';
      if (end >= next.effective_from) {
        const newTo = dayBefore(next.effective_from);
        adjusted.push({ mst: current.mst, from: current.effective_from, to: current.effective_to, newTo });
        current.effective_to = newTo;
      }
    }
    out.push(...list);
  }
  return { rows: out, adjusted };
}

export function mapMstHistoryEntry(entry, { resolveName }) {
  const isPerson = entry.field === 'person_import' || entry.field === 'person_export';
  return {
    rowKey: text(entry.rowKey),
    taxCode: text(entry.mst),
    eventType: ['create', 'update', 'delete'].includes(entry.type) ? entry.type : 'update',
    payload: {
      field: text(entry.field),
      from: isPerson ? resolveName(entry.from) : text(entry.from),
      to: isPerson ? resolveName(entry.to) : text(entry.to),
      rowKey: text(entry.rowKey),
      mst: text(entry.mst),
      source: 'v3',
    },
    actor: text(entry.actor) || 'v3',
    occurredAt: text(entry.timestamp),
  };
}

const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

export function mapAdjustment(slip, { resolveName, teamMap = TEAM_NAME_MAP }) {
  const history = Array.isArray(slip.history) ? slip.history : [];
  const rejected = [...history].reverse().find((entry) => String(entry?.action || '').includes('rejected'));
  const createdAt = text(slip.createdAt) || new Date(0).toISOString();
  return {
    id: text(slip.id),
    month: text(slip.month).slice(0, 7),
    category: text(slip.category),
    mode: text(slip.mode) || null,
    licenseCode: text(slip.licenseCode) || null,
    staffName: resolveName(slip.staffName),
    teamName: mapTeamName(slip.teamName, teamMap),
    taxCode: text(slip.taxCode) || null,
    companyName: text(slip.companyName) || null,
    quantity: num(slip.quantity),
    unitPoints: num(slip.unitPoints),
    extraQuantity: slip.extraQuantity === undefined ? null : num(slip.extraQuantity),
    extraUnitPoints: slip.extraUnitPoints === undefined ? null : num(slip.extraUnitPoints),
    declarationPoints: null,
    totalPoints: num(slip.totalPoints),
    references: (Array.isArray(slip.references) ? slip.references : []).map(text).filter(Boolean),
    note: text(slip.note),
    status: text(slip.status) || 'pending',
    createdAt,
    createdBy: text(slip.createdBy) || null,
    updatedAt: text(slip.updatedAt) || text(slip.approvedAt) || createdAt,
    updatedBy: text(slip.updatedBy) || null,
    approvedAt: text(slip.approvedAt) || null,
    approvedBy: text(slip.approvedBy) || null,
    rejectedAt: slip.status === 'rejected' ? text(slip.rejectedAt) || text(rejected?.ts) || null : null,
    rejectedBy: slip.status === 'rejected' ? text(slip.rejectedBy) || text(rejected?.actor) || null : null,
    history,
    version: 1,
  };
}

/** Tài khoản v3: đổi tên/tổ của nhân viên gắn với tài khoản sang danh sách mới (mã người, mã tổ theo legacy id v4). */
export function mapAccount(user, { resolveName, teamMap = TEAM_NAME_MAP, members, teams }) {
  const out = { ...user };
  const memberName = text(user.memberName);
  if (memberName) {
    const fullName = resolveName(memberName);
    const member = members.find((entry) => foldName(entry.fullName) === foldName(fullName));
    out.memberName = fullName;
    out.memberId = member ? member.legacyMemberId : null;
    const team = member ? teams.find((entry) => entry.id === member.teamId) : null;
    out.teamName = team ? team.name : mapTeamName(user.teamName, teamMap);
    out.teamId = team ? team.legacyTeamId : null;
  } else if (text(user.teamName)) {
    const teamName = mapTeamName(user.teamName, teamMap);
    const team = teams.find((entry) => entry.name === teamName);
    out.teamName = teamName;
    out.teamId = team ? team.legacyTeamId : null;
  }
  return out;
}

/** decl_history_v1 { rows: { key: [{ id, ts, actor, changes }] } } → sự kiện manual_patch của v4. */
export function mapDeclarationHistory(doc, { resolveName, teamMap = TEAM_NAME_MAP }) {
  const events = [];
  const rows = doc && typeof doc === 'object' && doc.rows && typeof doc.rows === 'object' ? doc.rows : {};
  for (const [key, entries] of Object.entries(rows)) {
    for (const entry of Array.isArray(entries) ? entries : []) {
      const changes = (Array.isArray(entry?.changes) ? entry.changes : []).map((change) => {
        if (change?.field === 'nhan_vien') return { ...change, before: resolveName(change.before), after: resolveName(change.after) };
        if (change?.field === 'team') return { ...change, before: mapTeamName(change.before, teamMap), after: mapTeamName(change.after, teamMap) };
        return change;
      });
      events.push({ key, actor: text(entry?.actor) || 'v3', occurredAt: text(entry?.ts), payload: { key, changes, source: 'v3' } });
    }
  }
  return events;
}
