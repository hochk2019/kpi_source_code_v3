// Mock các API màn đã làm lại (tờ khai, tổ đội, đại lý HQ, điểm cộng trừ).
// Handler đọc `state` lúc có request, nên beforeEach của từng spec sửa được dữ liệu
// sau khi fixture đã gắn route. Không đụng admin, báo cáo, hay shared-sync.

import { jsonResponse, safeParse } from '../helpers/mockApiState.js';
import { updateCachedItem } from '../../src/lib/storageClient.js';

export const DECL_STORAGE_KEY = 'decl_rows_v1';
export const VISUAL_TODAY = '2026-11-20';

export function ensureScreenFields(state) {
  state.mockToday = null;
  state.roster = null;
  state.agencies = [];
  state.nextMember = 1;
  return state;
}

function todayIso(state) {
  if (typeof state.mockToday === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(state.mockToday)) {
    return state.mockToday;
  }
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function defaultRoster() {
  return {
    version: 1,
    revision: 1,
    teams: [{ id: 'team-1', name: 'Tổ 1', leadMemberId: null, members: [] }],
    formerTeams: [],
    departed: [],
    memberships: [],
  };
}

function ensureRoster(state) {
  if (!state.roster) state.roster = defaultRoster();
  return state.roster;
}

function emptyAttention(roster) {
  return {
    unknownStaff: [],
    departedWithMst: [],
    unknownMstStaff: [],
    teamsWithoutLead: (roster.teams || [])
      .filter((team) => !team.leadMemberId)
      .map((team) => ({ teamId: team.id, name: team.name })),
    membersWithoutAccount: [],
  };
}

function overviewPayload(state) {
  const roster = ensureRoster(state);
  return {
    roster,
    mstByMember: {},
    attention: emptyAttention(roster),
    accountByMember: null,
    canEdit: true,
    today: todayIso(state),
  };
}

function searchParamsOf(url) {
  try {
    return new URL(url, 'http://localhost').searchParams;
  } catch {
    return new URLSearchParams();
  }
}

function readDeclRows(state) {
  const stored = safeParse(state.sharedStorage.get(DECL_STORAGE_KEY), []);
  return Array.isArray(stored) ? stored : [];
}

function rowDate(row) {
  return String(row?.declared_at || row?.date || '').slice(0, 10);
}

function toPageRow(row) {
  const soTk = String(row?.so_tk || '');
  const full = String(row?.so_tk_full || row?.so_tk || '');
  const date = rowDate(row);
  const branch = String(row?.branch || row?.nhanh || '');
  return {
    so_tk: soTk,
    so_tk_full: full,
    branch,
    key: row?.key || (soTk ? `${soTk}_${branch}` : full),
    declared_at: date,
    date,
    mst: String(row?.mst || ''),
    company_name: String(row?.company_name || row?.cong_ty || ''),
    customs_type_code: String(row?.customs_type_code || row?.loai_hinh || ''),
    item_count: Number(row?.item_count ?? row?.num_items ?? 0),
    license_count: Number(row?.license_count ?? 0),
    co_line_count: Number(row?.co_line_count ?? 0),
    staff_name_snapshot: String(row?.staff_name_snapshot || row?.nhan_vien || ''),
    team_name_snapshot: String(row?.team_name_snapshot || row?.team || ''),
    reviewed: Boolean(row?.reviewed),
  };
}

function monthBounds(month) {
  const [year, mon] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

function matchesQuery(row, q) {
  if (!q) return true;
  const haystack = [row.so_tk, row.so_tk_full, row.mst, row.company_name].join(' ').toLowerCase();
  return haystack.includes(q.toLowerCase());
}

function declarationsPage(state, url) {
  const params = searchParamsOf(url);
  const today = todayIso(state);
  const month = params.get('month') || '';
  const range = params.get('range') || 'month';
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  let period;
  let inPeriod;
  if (range === 'custom' && from && to) {
    period = { from, to, ignored: false };
    inPeriod = (date) => date >= from && date <= to;
  } else {
    const key = /^\d{4}-\d{2}$/.test(month) ? month : today.slice(0, 7);
    period = { ...monthBounds(key), ignored: false };
    inPeriod = (date) => date.startsWith(key);
  }

  const q = params.get('q') || '';
  const filtered = readDeclRows(state)
    .map(toPageRow)
    .filter((row) => row.declared_at && inPeriod(row.declared_at) && matchesQuery(row, q))
    .sort((a, b) => b.declared_at.localeCompare(a.declared_at));

  if (params.get('keysOnly') === '1') {
    return { total: filtered.length, keys: filtered.map((row) => row.key).slice(0, 500) };
  }

  const page = Math.max(1, Number(params.get('page') || 1));
  const pageSize = Math.max(1, Number(params.get('pageSize') || 50));
  const start = (page - 1) * pageSize;
  const staff = [...new Set(filtered.map((row) => row.staff_name_snapshot).filter(Boolean))];
  const teams = [...new Set(filtered.map((row) => row.team_name_snapshot).filter(Boolean))];
  const types = [...new Set(filtered.map((row) => row.customs_type_code).filter(Boolean))];
  return {
    period,
    total: filtered.length,
    page,
    pageSize,
    rows: filtered.slice(start, start + pageSize),
    strip: {
      total: filtered.length,
      noStaff: filtered.filter((row) => !row.staff_name_snapshot).length,
      noTeam: filtered.filter((row) => !row.team_name_snapshot).length,
      stale: 0,
      late: 0,
      unreviewed: filtered.filter((row) => !row.reviewed).length,
    },
    options: { staff, teams, types, offices: [] },
  };
}

function slipsPage(state, url) {
  const today = todayIso(state);
  const requested = searchParamsOf(url).get('month') || '';
  const month = /^\d{4}-\d{2}$/.test(requested) ? requested : today.slice(0, 7);
  return {
    month,
    today,
    items: [],
    monthCounts: { [month]: 0 },
    viewer: { kind: 'approver', username: 'admin', staffName: '', canOverridePoints: true },
    autoApprove: { enabled: false },
    people: [],
    teams: [],
    types: [],
  };
}

function handleTeamCommand(state, init) {
  const body = safeParse(init?.body, {});
  const roster = ensureRoster(state);
  if (Number(body?.expectedRevision) !== Number(roster.revision)) {
    return jsonResponse(
      { ok: false, error: { code: 'roster_stale', message: 'Dữ liệu tổ đội đã đổi. Tải lại rồi thử lại.' } },
      409,
    );
  }
  const command = body?.command || {};
  if (command.type !== 'addMember') {
    return jsonResponse(
      { ok: false, error: { code: 'unsupported', message: 'Lệnh này chưa có trong mock Playwright.' } },
      400,
    );
  }
  const team = roster.teams.find((entry) => entry.id === command.teamId);
  if (!team) {
    return jsonResponse({ ok: false, error: { code: 'not_found', message: 'Không thấy tổ.' } }, 404);
  }
  const id = `member-${state.nextMember}`;
  state.nextMember += 1;
  team.members.push({
    id,
    name: String(command.name || ''),
    aliases: Array.isArray(command.aliases) ? command.aliases : [],
    notes: String(command.notes || ''),
  });
  roster.revision += 1;
  return jsonResponse({ ok: true, data: { roster } });
}

function handleCreateAgency(state, init) {
  const body = safeParse(init?.body, {});
  const item = {
    id: `agency-${state.agencies.length + 1}`,
    taxCode: String(body?.taxCode || ''),
    fullName: String(body?.fullName || ''),
    shortName: String(body?.shortName || ''),
    label: String(body?.label || body?.shortName || body?.fullName || ''),
    labelNormalized: String(body?.labelNormalized || ''),
    usageCount: 0,
  };
  state.agencies.push(item);
  return jsonResponse({ ok: true, data: { item } });
}

export function attachScreenMocks(handlerMap, state) {
  handlerMap.set('GET /api/v4/declarations/page', ({ url }) =>
    jsonResponse({ ok: true, data: declarationsPage(state, url) }),
  );
  handlerMap.set('GET /api/v4/declarations/sync/status', () =>
    jsonResponse({
      ok: true,
      data: {
        supported: true,
        health: 'ok',
        running: false,
        lastSuccessAt: '2026-11-20T02:00:00.000Z',
        nextRunAt: '2026-11-21T02:00:00.000Z',
        consecutiveFailures: 0,
      },
    }),
  );
  handlerMap.set('GET /api/v4/declarations/sync/inbox', () =>
    jsonResponse({ ok: true, data: { items: [] } }),
  );
  handlerMap.set('GET /api/v4/teams/overview', () =>
    jsonResponse({ ok: true, data: overviewPayload(state) }),
  );
  handlerMap.set('POST /api/v4/teams/commands', ({ init }) => handleTeamCommand(state, init));
  handlerMap.set('GET /api/v4/hq-agencies/catalog', () =>
    jsonResponse({ ok: true, data: { items: state.agencies } }),
  );
  handlerMap.set('POST /api/v4/hq-agencies/catalog', ({ init }) => handleCreateAgency(state, init));
  handlerMap.set('GET /api/v4/kpi-adjustments/page', ({ url }) =>
    jsonResponse({ ok: true, data: slipsPage(state, url) }),
  );
  handlerMap.set('GET /api/v4/kpi-adjustments/inbox', () =>
    jsonResponse({ ok: true, data: { pending: [], rejected: [], count: 0 } }),
  );
}

const VISUAL_ROWS = [
  {
    so_tk: '10234567890',
    so_tk_full: '10234567890',
    date: '2026-11-15',
    declared_at: '2026-11-15',
    mst: '0101234567',
    company_name: 'Công ty Playwright',
    cong_ty: 'Công ty Playwright',
    customs_type_code: 'A11',
    loai_hinh: 'A11',
    item_count: 5,
    num_items: 5,
    staff_name_snapshot: 'Trần Văn Minh',
    nhan_vien: 'Trần Văn Minh',
    team_name_snapshot: 'Tổ 1',
    team: 'Tổ 1',
    branch: 'HCM',
    nhanh: 'HCM',
    reviewed: true,
  },
  {
    so_tk: '10999999999',
    so_tk_full: '10999999999',
    date: '2026-11-02',
    declared_at: '2026-11-02',
    mst: '0312345678',
    company_name: 'Công ty Hợp Tác',
    cong_ty: 'Công ty Hợp Tác',
    customs_type_code: 'A11',
    loai_hinh: 'A11',
    item_count: 2,
    num_items: 2,
    staff_name_snapshot: 'Nguyễn Thị Hương',
    nhan_vien: 'Nguyễn Thị Hương',
    team_name_snapshot: 'Tổ 2',
    team: 'Tổ 2',
    branch: 'HCM',
    nhanh: 'HCM',
    reviewed: true,
  },
  {
    so_tk: '30111111111',
    so_tk_full: '30111111111',
    date: '2026-10-18',
    declared_at: '2026-10-18',
    mst: '0101234567',
    company_name: 'Công ty Tháng Mười',
    cong_ty: 'Công ty Tháng Mười',
    customs_type_code: 'B11',
    loai_hinh: 'B11',
    item_count: 1,
    num_items: 1,
    staff_name_snapshot: 'Trần Văn Minh',
    nhan_vien: 'Trần Văn Minh',
    team_name_snapshot: 'Tổ 1',
    team: 'Tổ 1',
    branch: 'HCM',
    nhanh: 'HCM',
    reviewed: false,
  },
];

const VISUAL_ROSTER = {
  version: 1,
  revision: 2,
  teams: [
    {
      id: 'team-1',
      name: 'Tổ 1',
      leadMemberId: 'minh',
      members: [{ id: 'minh', name: 'Trần Văn Minh', aliases: [], notes: '' }],
    },
    {
      id: 'team-2',
      name: 'Tổ 2',
      leadMemberId: 'huong',
      members: [{ id: 'huong', name: 'Nguyễn Thị Hương', aliases: [], notes: '' }],
    },
  ],
  formerTeams: [],
  departed: [],
  memberships: [],
};

/** Dữ liệu tháng 11/2026 cố định cho ảnh visual. Gọi sau khi fixture reset cache, trước lúc đăng nhập. */
export function seedVisualNovember(state) {
  state.mockToday = VISUAL_TODAY;
  state.roster = structuredClone(VISUAL_ROSTER);
  state.nextMember = 3;
  const rows = structuredClone(VISUAL_ROWS);
  state.sharedStorage.set(DECL_STORAGE_KEY, JSON.stringify(rows));
  updateCachedItem(DECL_STORAGE_KEY, JSON.stringify(rows));
  updateCachedItem('team_roster_v1', JSON.stringify(state.roster));
}
