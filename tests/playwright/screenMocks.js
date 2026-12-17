// Mock các API màn đã làm lại (tờ khai, tổ đội, đại lý HQ, điểm cộng trừ).
// Handler đọc `state` lúc có request, nên beforeEach của từng spec sửa được dữ liệu
// sau khi fixture đã gắn route. Không đụng admin, báo cáo, hay shared-sync.

import { jsonResponse, safeParse } from '../helpers/mockApiState.js';
import {
  ACCOUNT_PERMISSION_KEYS,
  getPermissionTemplate,
  normalizeRoleKey,
  ROLE_LABELS,
} from '../../packages/domain/src/accountRoles.js';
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

// ---------------------------------------------------------------------------
// cng-qiy9: du lieu gia cho 5 muc cua trang Quan tri (handler nam trong createAdminHandlers,
// tests/helpers/mockApiState.js). Moi moc thoi gian neo quanh VISUAL_TODAY; dong ho anh chup la
// 09:00 gio Viet Nam cung ngay. Cac con so (tai khoan, may, file sao luu, nhat ky) duoc dung tu cung
// mot bo hang nen strip, todo va bang khop nhau; test canh giu: tests/playwright-mock/adminMockState.test.js.
// ---------------------------------------------------------------------------

const vn = (day, time) => new Date(`${day}T${time}+07:00`).toISOString();

function dayFrom(offset) {
  const ms = Date.parse(`${VISUAL_TODAY}T00:00:00Z`) + offset * 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

function vietnamDay(iso) {
  return new Date(Date.parse(iso) + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const ADMIN_PEOPLE = {
  admin: 'Quản trị viên',
  'minh.tv': 'Trần Văn Minh',
  'huong.nt': 'Nguyễn Thị Hương',
  'thanh.lm': 'Lê Minh Thành',
  'duc.hq': 'Hoàng Quốc Đức',
  'mai.vt': 'Vũ Thị Mai',
  'trang.dtt': 'Đặng Thu Trang',
  'cuong.bv': 'Bùi Văn Cường',
};

const ADMIN_AREA_LABELS = {
  declarations: 'Tờ khai',
  mst: 'Gán MST',
  teams: 'Tổ đội',
  rules: 'Quy tắc KPI',
  adjustments: 'Điểm cộng trừ',
  import: 'Nhập dữ liệu',
  export: 'Xuất báo cáo',
  accounts: 'Tài khoản',
  access: 'Truy cập',
  backup: 'Sao lưu',
};

// Máy mà view Truy cập nhìn thấy; machineName là tên tra được từ mạng nội bộ, label là tên Lan tự đặt.
const ADMIN_MACHINES = [
  { ip: '192.168.1.10', machineName: 'QL-PC01', label: 'Máy phòng Quản lý', firstDay: '2026-06-03', firstTime: '08:15:00', lastSeen: '08:58:41', lastUsername: 'admin', ua: 'Chrome trên Windows', hits: 148 },
  { ip: '192.168.1.21', machineName: 'TO1-PC03', label: null, firstDay: '2026-06-03', firstTime: '08:31:00', lastSeen: '08:55:10', lastUsername: 'minh.tv', ua: 'Edge trên Windows', hits: 96 },
  { ip: '192.168.1.34', machineName: 'TO2-PC01', label: 'Máy trưởng nhóm Tổ 2', firstDay: '2026-06-05', firstTime: '09:02:00', lastSeen: '08:31:47', lastUsername: 'huong.nt', ua: 'Chrome trên Windows', hits: 71 },
  { ip: '192.168.1.87', machineName: null, label: null, firstDay: VISUAL_TODAY, firstTime: '08:39:58', lastSeen: '08:49:02', lastUsername: 'duc.hq', ua: 'Firefox trên Windows', hits: 14 },
];

function machineRef(ip) {
  return ADMIN_MACHINES.find((machine) => machine.ip === ip);
}

const ADMIN_SESSIONS = [
  { id: 'c41e9a07b3d2f685', username: 'admin', ip: '192.168.1.10', day: VISUAL_TODAY, created: '08:05:20', lastSeen: '08:58:41', current: true },
  { id: '7b02d9e1a64c3f58', username: 'minh.tv', ip: '192.168.1.21', day: VISUAL_TODAY, created: '07:52:44', lastSeen: '08:55:10', current: false },
  { id: 'e95a1c3d07b8426f', username: 'huong.nt', ip: '192.168.1.34', day: dayFrom(-1), created: '13:20:48', lastSeen: '08:31:47', current: false },
  { id: '2f8d6b40c9a1e753', username: 'duc.hq', ip: '192.168.1.87', day: VISUAL_TODAY, created: '08:41:37', lastSeen: '08:49:02', current: false },
];

// [id, ngày so với VISUAL_TODAY, giờ, tài khoản, kết quả, ip]
const ADMIN_LOGIN_ROWS = [
  [3190, 0, '08:41:37', 'duc.hq', 'ok', '192.168.1.87'],
  [3189, 0, '08:40:52', 'duc.hq', 'failed', '192.168.1.87'],
  [3188, 0, '08:40:11', 'duc.hq', 'failed', '192.168.1.87'],
  [3187, 0, '08:05:20', 'admin', 'ok', '192.168.1.10'],
  [3186, 0, '07:52:44', 'minh.tv', 'ok', '192.168.1.21'],
  [3185, -1, '17:50:09', 'minh.tv', 'logout', '192.168.1.21'],
  [3184, -1, '16:30:15', 'thanh.lm', 'ok', '192.168.1.10'],
  [3183, -1, '13:20:48', 'huong.nt', 'ok', '192.168.1.34'],
  [3182, -1, '08:12:30', 'admin', 'ok', '192.168.1.10'],
  [3181, -1, '07:58:03', 'minh.tv', 'ok', '192.168.1.21'],
  [3180, -2, '15:23:05', 'trang.dtt', 'locked', '192.168.1.21'],
  [3179, -2, '15:22:31', 'trang.dtt', 'failed', '192.168.1.21'],
  [3178, -2, '15:22:02', 'trang.dtt', 'failed', '192.168.1.21'],
  [3177, -2, '08:40:19', 'trang.dtt', 'ok', '192.168.1.21'],
];

const ADMIN_BACKUP_ROWS = [
  { day: VISUAL_TODAY, time: '03:00:19', kind: 'auto', actor: null, sizeBytes: 25790464, rows: 61842 },
  { day: dayFrom(-1), time: '16:42:33', kind: 'manual', actor: 'thanh.lm', sizeBytes: 25637888, rows: 61205 },
  { day: dayFrom(-1), time: '03:00:17', kind: 'auto', actor: null, sizeBytes: 25612288, rows: 61190 },
  { day: dayFrom(-2), time: '03:00:18', kind: 'auto', actor: null, sizeBytes: 25428992, rows: 60718 },
  { day: dayFrom(-3), time: '03:00:16', kind: 'auto', actor: null, sizeBytes: 25100288, rows: 59964 },
];

const ADMIN_SCHEMA_VERSION = 42;

function backupId({ day, time, kind }) {
  return `kpi-${day.replace(/-/g, '')}-${time.replace(/:/g, '')}-${kind}.kpibak`;
}

// grant/revoke: quyền cộng thêm / bớt so với bộ quyền mẫu của vai trò (hiện thành nhãn "thêm/bớt").
const ADMIN_ACCOUNT_ROWS = [
  { username: 'admin', role: 'admin', status: 'active', memberId: null, teamName: null, lastLogin: [0, '08:05:20'] },
  { username: 'minh.tv', role: 'lead', status: 'active', memberId: 'minh', teamName: 'Tổ 1', lastLogin: [0, '07:52:44'] },
  { username: 'huong.nt', role: 'lead', status: 'active', memberId: 'huong', teamName: 'Tổ 2', lastLogin: [-1, '13:20:48'] },
  { username: 'thanh.lm', role: 'manager', status: 'active', memberId: null, teamName: null, grant: ['accountManage'], lastLogin: [-1, '16:30:15'] },
  { username: 'duc.hq', role: 'staff', status: 'active', memberId: 'duc', teamName: 'Tổ 2', revoke: ['adjustSubmit'], lastLogin: [0, '08:41:37'] },
  { username: 'mai.vt', role: 'staff', status: 'active', memberId: 'mai', teamName: 'Tổ 2', grant: ['reportsSchedule', 'importEdit'], mustChange: true, lastLogin: [-3, '14:22:09'] },
  { username: 'trang.dtt', role: 'staff', status: 'locked', memberId: 'trang', teamName: 'Tổ 1', grant: ['importEdit'], revoke: ['reportsExport'], lastLogin: [-2, '08:40:19'] },
  { username: 'cuong.bv', role: 'staff', status: 'deleted', memberId: 'cuong', teamName: 'Tổ 1', lastLogin: [-5, '09:12:30'] },
];

const ADMIN_MEMBER_NAMES = { minh: 'Trần Văn Minh', huong: 'Nguyễn Thị Hương', duc: 'Hoàng Quốc Đức', mai: 'Vũ Thị Mai', trang: 'Đặng Thu Trang', cuong: 'Bùi Văn Cường' };

// 25 nhân viên chưa có tài khoản + 5 người đã gắn tài khoản = 30 nhân viên trong Tổ đội.
const ADMIN_STAFF_NO_ACCOUNT = [
  'Lý Đăng Khoa', 'Đỗ Bảo Ngọc', 'Phạm Quốc Huy', 'Nguyễn Thị Lan Anh', 'Trần Minh Tuấn',
  'Võ Thanh Hà', 'Lê Hoàng Nam', 'Đinh Thị Kim Chi', 'Ngô Văn Phúc', 'Dương Thùy Linh',
  'Huỳnh Gia Bảo', 'Phan Thị Hồng Nhung', 'Trịnh Văn Long', 'Lâm Thị Bích Ngân', 'Mai Xuân Trường',
  'Cao Thị Thanh Tâm', 'Tạ Quang Vinh', 'Hà Thị Thu Hiền', 'Đoàn Minh Khôi', 'Lương Thị Ngọc Mai',
  'Châu Văn Sơn', 'Kiều Thị Diệu Linh', 'Quách Đức Thịnh', 'Âu Thị Mỹ Duyên', 'Bạch Văn Hiếu',
];

function adminLogRow(id, offset, time, actor, area, summary, subject = null) {
  return {
    id,
    at: vn(dayFrom(offset), time),
    actor,
    actorName: actor ? ADMIN_PEOPLE[actor] : 'Hệ thống',
    area,
    areaLabel: ADMIN_AREA_LABELS[area],
    summary,
    subject,
  };
}

function buildAdminLog() {
  const backupHref = '?tab=admin&view=backup';
  const historyHref = '?tab=import&importTab=history';
  const account = (username) => ({ label: ADMIN_PEOPLE[username], href: `?tab=admin&view=accounts&account=${username}` });
  const rows = [
    adminLogRow('event:5841', 0, '08:58:12', 'minh.tv', 'declarations', 'Gán nhân viên Hoàng Quốc Đức cho tờ khai', { label: 'Tờ khai 10234567890', href: '?tab=import&importTab=list&q=10234567890' }),
    adminLogRow('event:5840', 0, '08:50:31', 'admin', 'accounts', 'Cấp quyền "Quản lý tài khoản và phân quyền" cho Lê Minh Thành', account('thanh.lm')),
    adminLogRow('event:5838', 0, '08:41:37', 'duc.hq', 'access', 'Đăng nhập lần đầu từ máy 192.168.1.87', { label: '192.168.1.87', href: '?tab=admin&view=access&mode=machines' }),
    adminLogRow('event:5836', 0, '08:20:05', 'minh.tv', 'declarations', 'Đánh dấu đã rà soát 12 tờ khai'),
    adminLogRow('event:5834', 0, '07:52:44', 'huong.nt', 'mst', 'Gán MST 0312345678 cho Nguyễn Thị Hương', { label: 'MST 0312345678', href: '?tab=mst-hq&q=0312345678' }),
    adminLogRow('job:317', 0, '03:02:11', null, 'import', 'Đồng bộ ECUS: thêm 38, cập nhật 4', { label: 'Lịch sử nhập', href: historyHref }),
    adminLogRow('event:5821', 0, '03:00:19', null, 'backup', 'Sao lưu tự động xong, 24,6 MB', { label: backupId(ADMIN_BACKUP_ROWS[0]), href: backupHref }),
    adminLogRow('event:5798', -1, '17:20:46', 'minh.tv', 'export', 'Xuất báo cáo KPI tháng 11/2026 ra Excel', { label: 'Báo cáo KPI', href: '?tab=reports' }),
    adminLogRow('event:5790', -1, '16:42:33', 'thanh.lm', 'backup', 'Sao lưu thủ công xong, 24,5 MB', { label: backupId(ADMIN_BACKUP_ROWS[1]), href: backupHref }),
    adminLogRow('slip:128:402', -1, '15:10:27', 'thanh.lm', 'adjustments', 'Duyệt phiếu điểm +2 cho Trần Văn Minh: hỗ trợ khách gấp', { label: 'Phiếu điểm #128', href: '?tab=adjustments&slip=128' }),
    adminLogRow('event:5771', -1, '11:05:52', 'huong.nt', 'teams', 'Thêm nhân viên Lý Đăng Khoa vào Tổ 2', { label: 'Tổ 2', href: null }),
    adminLogRow('event:5762', -1, '09:30:14', 'admin', 'rules', 'Sửa quy tắc KPI: hệ số tờ khai luồng đỏ từ 1,5 thành 2', { label: 'Quy tắc KPI 2026', href: '?tab=rules' }),
    adminLogRow('event:5755', -1, '08:44:03', 'admin', 'accounts', 'Đặt lại mật khẩu cho Vũ Thị Mai', account('mai.vt')),
    adminLogRow('event:5702', -2, '15:25:40', 'admin', 'accounts', 'Khóa tài khoản Đặng Thu Trang', account('trang.dtt')),
    adminLogRow('job:309', -2, '10:12:36', 'thanh.lm', 'import', 'Nhập file to-khai-thang-11.xlsx: thêm 126, cập nhật 9', { label: 'Lịch sử nhập', href: historyHref }),
  ];
  return rows.sort((a, b) => (a.at !== b.at ? (a.at < b.at ? 1 : -1) : a.id < b.id ? 1 : -1));
}

function buildAdminAccess() {
  const machines = ADMIN_MACHINES.map((machine) => ({
    ip: machine.ip,
    machineName: machine.machineName,
    label: machine.label,
    firstSeenAt: vn(machine.firstDay, machine.firstTime),
    lastSeenAt: vn(VISUAL_TODAY, machine.lastSeen),
    lastUsername: machine.lastUsername,
    lastUserName: ADMIN_PEOPLE[machine.lastUsername],
    userAgentLabel: machine.ua,
    hitsToday: machine.hits,
    isNew: Date.parse(`${VISUAL_TODAY}T09:00:00+07:00`) - Date.parse(vn(machine.firstDay, machine.firstTime)) < 24 * 60 * 60 * 1000,
    blocked: false,
  }));
  const sessions = ADMIN_SESSIONS.map((session) => {
    const machine = machineRef(session.ip);
    return {
      id: session.id,
      username: session.username,
      name: ADMIN_PEOPLE[session.username],
      ip: session.ip,
      machineName: machine.machineName,
      machineLabel: machine.label,
      userAgentLabel: machine.ua,
      createdAt: vn(session.day, session.created),
      lastSeenAt: vn(VISUAL_TODAY, session.lastSeen),
      current: session.current,
      viewAsBy: null,
    };
  });
  const logins = buildAdminLogins();
  return {
    summary: {
      sessions: sessions.length,
      machinesToday: machines.filter((machine) => vietnamDay(machine.lastSeenAt) === VISUAL_TODAY).length,
      failedLoginsToday: logins.filter((item) => item.result === 'failed' && vietnamDay(item.at) === VISUAL_TODAY).length,
      newMachines: machines.filter((machine) => machine.isNew).length,
    },
    forwarding: { ok: true },
    sessions,
    machines,
  };
}

function buildAdminLogins() {
  return ADMIN_LOGIN_ROWS.map(([id, offset, time, username, result, ip]) => {
    const machine = machineRef(ip);
    return {
      id: String(id),
      at: vn(dayFrom(offset), time),
      username,
      result,
      ip,
      machineName: machine.machineName,
      machineLabel: machine.label,
      userAgentLabel: machine.ua,
    };
  });
}

function buildAdminBackups() {
  return {
    settings: { enabled: true, time: '03:00', keep: 14, directory: null },
    nextRunAt: vn(dayFrom(1), '03:00:00'),
    lastRestore: null,
    schemaVersion: ADMIN_SCHEMA_VERSION,
    items: ADMIN_BACKUP_ROWS.map((row) => ({
      id: backupId(row),
      createdAt: vn(row.day, row.time),
      kind: row.kind,
      actor: row.actor,
      sizeBytes: row.sizeBytes,
      rows: row.rows,
      schemaVersion: ADMIN_SCHEMA_VERSION,
      restorable: true,
    })),
  };
}

function buildAdminAccounts(sessions) {
  const accounts = ADMIN_ACCOUNT_ROWS.map((row) => {
    const role = normalizeRoleKey(row.role);
    const template = getPermissionTemplate(role);
    const permissions = { ...template };
    for (const key of row.grant ?? []) permissions[key] = true;
    for (const key of row.revoke ?? []) permissions[key] = false;
    const held = ACCOUNT_PERMISSION_KEYS.filter((key) => permissions[key] === true);
    return {
      username: row.username,
      name: ADMIN_PEOPLE[row.username],
      role,
      roleLabel: ROLE_LABELS[role],
      status: row.status,
      memberId: row.memberId,
      memberName: row.memberId ? ADMIN_MEMBER_NAMES[row.memberId] : null,
      teamName: row.teamName,
      permissions,
      permissionCount: held.length,
      extra: held.filter((key) => !template[key]),
      missing: ACCOUNT_PERMISSION_KEYS.filter((key) => template[key] && !permissions[key]),
      lastLoginAt: vn(dayFrom(row.lastLogin[0]), row.lastLogin[1]),
      mustChangePassword: row.mustChange === true,
      lockedUntil: null,
      sessionCount: sessions.filter((session) => session.username === row.username).length,
    };
  });
  const staffWithoutAccount = ADMIN_STAFF_NO_ACCOUNT.map((name, index) => ({
    memberId: `sv-${String(index + 1).padStart(2, '0')}`,
    name,
    teamName: index % 2 === 0 ? 'Tổ 2' : 'Tổ 1',
  }));
  return {
    accounts,
    staffWithoutAccount,
    holders: accounts.filter((account) => account.status === 'active' && account.permissions.accountManage === true).length,
  };
}

function formatNames(names) {
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} và ${names.length - 3} khác`;
}

function buildAdminOverview({ log, access, backups, accounts }) {
  const today = log.filter((item) => vietnamDay(item.at) === VISUAL_TODAY);
  const newMachine = access.machines.find((machine) => machine.isNew);
  const latestBackup = backups.items[0];
  const todos = [
    {
      id: 'slips-pending',
      level: 'todo',
      text: '3 phiếu điểm chờ duyệt',
      action: { label: 'Duyệt phiếu', href: '?tab=adjustments&status=pending', requires: ['adjustApprove'] },
    },
    {
      id: 'staff-no-account',
      level: 'todo',
      text: `${accounts.staffWithoutAccount.length} nhân viên trong Tổ đội chưa có tài khoản: ${formatNames(accounts.staffWithoutAccount.map((person) => person.name))}`,
      action: { label: 'Tạo tài khoản', href: '?tab=admin&view=accounts&create=1', requires: ['accountManage'] },
    },
    {
      id: 'new-machine-login',
      level: 'todo',
      text: `1 máy lạ đăng nhập lần đầu: ${newMachine.machineName || newMachine.ip}, tài khoản ${newMachine.lastUsername}`,
      action: { label: 'Xem truy cập', href: '?tab=admin&view=access&mode=logins', requires: ['accountManage'] },
    },
  ];
  return {
    generatedAt: vn(VISUAL_TODAY, '09:00:00'),
    degraded: [],
    headline: { level: 'ok', incidents: 0, todos: todos.length },
    sync: {
      supported: true,
      enabled: true,
      running: false,
      health: 'ok',
      lastAttemptAt: vn(VISUAL_TODAY, '03:02:11'),
      lastSuccessAt: vn(VISUAL_TODAY, '03:02:11'),
      nextRunAt: vn(dayFrom(1), '03:00:00'),
      consecutiveFailures: 0,
      lastError: '',
    },
    backup: {
      enabled: true,
      lastSuccessAt: latestBackup.createdAt,
      lastFailureAt: null,
      lastError: null,
      nextRunAt: backups.nextRunAt,
    },
    counts: {
      declarations: 4862,
      slips: 317,
      mstAssignments: 286,
      staff: accounts.staffWithoutAccount.length + 5,
      accountsActive: accounts.accounts.filter((account) => account.status === 'active').length,
      accountsLocked: accounts.accounts.filter((account) => account.status === 'locked').length,
    },
    activityToday: { events: today.length, actors: new Set(today.map((item) => item.actor).filter(Boolean)).size },
    todos,
    recentImports: [
      { at: vn(VISUAL_TODAY, '03:02:11'), source: 'ecus', actor: 'Hệ thống', summary: 'Đồng bộ ECUS: thêm 38, cập nhật 4', failed: false },
      { at: vn(dayFrom(-1), '03:02:05'), source: 'ecus', actor: 'Hệ thống', summary: 'Đồng bộ ECUS: thêm 52, cập nhật 7', failed: false },
      { at: vn(dayFrom(-2), '10:12:36'), source: 'file', actor: 'thanh.lm', summary: 'Nhập file to-khai-thang-11.xlsx: thêm 126, cập nhật 9', failed: false },
      { at: vn(dayFrom(-2), '03:02:09'), source: 'ecus', actor: 'Hệ thống', summary: 'Đồng bộ ECUS: thêm 41, cập nhật 6', failed: false },
      { at: vn(dayFrom(-3), '03:01:47'), source: 'ecus', actor: 'Hệ thống', summary: 'Đồng bộ ECUS lỗi', failed: true },
    ],
    // Server giới hạn recentActivity ở 6 dòng mới nhất (adminOverviewRoutes: limit 6).
    recentActivity: log.slice(0, 6),
    database: { ok: true, latencyMs: 4, sizeBytes: 58720256, schemaVersion: ADMIN_SCHEMA_VERSION },
    server: {
      startedAt: vn(dayFrom(-3), '05:30:00'),
      response: { avgMs: 38, maxMs: 412, samples: 1280 },
    },
    publicViewer: { enabled: false },
  };
}

/** Dữ liệu giả của 5 mục Quản trị, dựng mới mỗi lần gọi (không dùng chung object giữa các test). */
export function buildVisualAdminSeed() {
  const log = buildAdminLog();
  const access = buildAdminAccess();
  const backups = buildAdminBackups();
  const accounts = buildAdminAccounts(access.sessions);
  return {
    overview: buildAdminOverview({ log, access, backups, accounts }),
    log,
    logins: buildAdminLogins(),
    access,
    backups,
    accounts,
  };
}

/** Gọi sau khi fixture reset (cùng chỗ với seedVisualNovember). Chưa gọi thì các endpoint /admin/* trả { ok: true }. */
export function seedVisualAdmin(state) {
  state.adminSeed = buildVisualAdminSeed();
}
