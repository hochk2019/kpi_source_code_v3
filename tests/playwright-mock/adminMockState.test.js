import { describe, expect, it } from 'vitest';

import {
  ACCOUNT_PERMISSION_KEYS,
  getPermissionTemplate,
} from '../../packages/domain/src/accountRoles.js';
import { ADMIN_VIEW_IDS, resolveAdminViews } from '../../src/components/admin/adminAccess.js';
import { ACCESS, BACKUP, LOG, STATUS } from '../../src/components/admin/adminCopy.js';
import { resolveBackupHeadline } from '../../src/components/admin/backup/backupHeadline.js';
import {
  createDefaultAccountsState,
  createDefaultHandlers,
  normalisePath,
  resolveHandler,
} from '../helpers/mockApiState.js';
import { ensureScreenFields, seedVisualAdmin, VISUAL_TODAY } from '../playwright/screenMocks.js';

// cng-qiy9: lop mock /api/v4/admin/* cho anh chup khu Quan tri. Test goi handler qua resolveHandler
// giong cach fixtures.js dispatch request, roi doi chieu payload voi field ma 5 view doc.

const NOW_MS = Date.parse(`${VISUAL_TODAY}T09:00:00+07:00`);
const DAY_MS = 24 * 60 * 60 * 1000;
const BACKUP_ID = /^kpi-\d{8}-\d{6}-(auto|manual|prerestore|upgrade|upload)\.kpibak$/;

const ADMIN_GETS = [
  '/api/v4/admin/overview',
  '/api/v4/admin/log',
  '/api/v4/admin/access',
  '/api/v4/admin/access/logins',
  '/api/v4/admin/backups',
  '/api/v4/admin/accounts',
  '/api/v4/admin/inbox',
];

function freshState({ seeded = true } = {}) {
  const state = ensureScreenFields(createDefaultAccountsState());
  if (seeded) seedVisualAdmin(state);
  return state;
}

async function get(state, rawUrl) {
  const map = new Map(Object.entries(createDefaultHandlers(state)));
  const path = normalisePath(rawUrl);
  const handler = resolveHandler(map, 'GET', path);
  expect(handler, `thieu handler GET ${path}`).toBeTypeOf('function');
  const result = await handler({ method: 'GET', url: rawUrl, init: { method: 'GET' }, path });
  return { status: result.status, body: await result.json() };
}

async function dispatch(state, method, rawUrl, body) {
  const map = new Map(Object.entries(createDefaultHandlers(state)));
  const path = normalisePath(rawUrl);
  const handler = resolveHandler(map, method, path);
  expect(handler, `thieu handler ${method} ${path}`).toBeTypeOf('function');
  const init =
    body === undefined
      ? { method }
      : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const result = await handler({ method, url: rawUrl, init, path });
  return { status: result.status, body: await result.json() };
}

function vnDay(iso) {
  return new Date(Date.parse(iso) + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function collectIsoStrings(value, found = []) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) found.push(value);
  else if (Array.isArray(value)) value.forEach((entry) => collectIsoStrings(entry, found));
  else if (value && typeof value === 'object') Object.values(value).forEach((entry) => collectIsoStrings(entry, found));
  return found;
}

describe('mock admin khi chua seed', () => {
  it.each(ADMIN_GETS)('GET %s tra { ok: true } nhu truoc khi co lop mock', async (url) => {
    const { status, body } = await get(freshState({ seeded: false }), url);
    expect(status).toBe(200);
    expect(body).toEqual({ ok: true });
  });
});

describe('seedVisualAdmin — overview (AdminStatusView)', () => {
  it('co du field ma view doc', async () => {
    const { body } = await get(freshState(), '/api/v4/admin/overview');
    expect(body.ok).toBe(true);
    expect(body.degraded).toEqual([]);
    expect(Date.parse(body.generatedAt)).toBe(NOW_MS);
    expect(body.headline).toEqual({ level: 'ok', incidents: 0, todos: body.todos.length });
    expect(body.todos.length).toBeGreaterThanOrEqual(1);
    expect(body.todos.length).toBeLessThanOrEqual(4);

    for (const key of ['health', 'lastAttemptAt', 'lastSuccessAt', 'nextRunAt', 'consecutiveFailures']) {
      expect(body.sync, `sync.${key}`).toHaveProperty(key);
    }
    expect(Object.keys(STATUS.strip.syncValue)).toContain(body.sync.health);
    expect(body.sync.health).toBe('ok');

    expect(body.backup).toEqual(
      expect.objectContaining({ enabled: true, lastFailureAt: null, lastError: null }),
    );
    expect(typeof body.backup.lastSuccessAt).toBe('string');

    for (const key of ['declarations', 'slips', 'mstAssignments', 'staff', 'accountsActive', 'accountsLocked']) {
      expect(Number.isInteger(body.counts[key]), `counts.${key}`).toBe(true);
    }
    expect(body.counts.declarations).toBeGreaterThanOrEqual(1000);
    expect(body.counts.slips).toBeGreaterThanOrEqual(100);

    expect(body.activityToday).toEqual({ events: expect.any(Number), actors: expect.any(Number) });
    expect(body.database).toEqual({
      ok: true,
      latencyMs: expect.any(Number),
      sizeBytes: expect.any(Number),
      schemaVersion: expect.any(Number),
    });
    expect(typeof body.server.startedAt).toBe('string');
    expect(body.server.response.samples).toBeGreaterThan(0);
    expect(body.server.response.maxMs).toBeGreaterThanOrEqual(body.server.response.avgMs);
    expect(body.publicViewer).toEqual({ enabled: false });
  });

  it('todos: id/level/text/action dung kieu server, nut mo duoc voi quyen admin', async () => {
    const { body } = await get(freshState(), '/api/v4/admin/overview');
    const adminPermissions = getPermissionTemplate('admin');
    for (const todo of body.todos) {
      expect(typeof todo.id).toBe('string');
      expect(['incident', 'todo']).toContain(todo.level);
      expect(todo.text.length).toBeGreaterThan(5);
      expect(typeof todo.action.label).toBe('string');
      expect(todo.action.href.startsWith('?tab=')).toBe(true);
      expect(todo.action.requires.length).toBeGreaterThan(0);
      for (const key of todo.action.requires) {
        expect(ACCOUNT_PERMISSION_KEYS).toContain(key);
        expect(adminPermissions[key]).toBe(true);
      }
    }
    expect(body.todos.filter((todo) => todo.level === 'incident')).toEqual([]);
    expect(body.todos.map((todo) => todo.id)).toContain('new-machine-login');
  });

  it('recentImports va recentActivity co field view doc', async () => {
    const { body } = await get(freshState(), '/api/v4/admin/overview');
    expect(body.recentImports.length).toBeGreaterThanOrEqual(3);
    expect(body.recentImports.length).toBeLessThanOrEqual(5);
    for (const row of body.recentImports) {
      expect(Object.keys(STATUS.sources.sourceLabel)).toContain(row.source);
      expect(typeof row.at).toBe('string');
      expect(typeof row.actor).toBe('string');
      expect(typeof row.summary).toBe('string');
      expect(typeof row.failed).toBe('boolean');
    }
    const times = body.recentImports.map((row) => Date.parse(row.at));
    expect([...times].sort((a, b) => b - a)).toEqual(times);

    // Server gioi han recentActivity o 6 dong (adminOverviewRoutes limit: 6).
    expect(body.recentActivity).toHaveLength(6);
    for (const item of body.recentActivity) {
      expect(typeof item.id).toBe('string');
      expect(typeof item.at).toBe('string');
      expect(typeof item.actorName).toBe('string');
      expect(typeof item.summary).toBe('string');
    }
    for (const item of body.recentActivity) {
      expect(NOW_MS - Date.parse(item.at)).toBeLessThan(2 * DAY_MS);
      expect(Date.parse(item.at)).toBeLessThanOrEqual(NOW_MS);
    }
  });

  it('khop cheo voi nhat ky, tai khoan, truy cap va sao luu', async () => {
    const state = freshState();
    const overview = (await get(state, '/api/v4/admin/overview')).body;
    const log = (await get(state, '/api/v4/admin/log')).body;
    const accounts = (await get(state, '/api/v4/admin/accounts')).body;
    const access = (await get(state, '/api/v4/admin/access')).body;
    const backups = (await get(state, '/api/v4/admin/backups')).body;

    // activityToday = so dong nhat ky hom nay va so nguoi (bo actor rong) khac nhau.
    const today = log.items.filter((item) => vnDay(item.at) === VISUAL_TODAY);
    expect(overview.activityToday.events).toBe(today.length);
    expect(overview.activityToday.actors).toBe(new Set(today.map((item) => item.actor).filter(Boolean)).size);
    // recentActivity = 6 dong moi nhat cua nhat ky (cung object).
    expect(overview.recentActivity).toEqual(log.items.slice(0, 6));

    // counts tai khoan = bang tai khoan.
    expect(overview.counts.accountsActive).toBe(accounts.accounts.filter((a) => a.status === 'active').length);
    expect(overview.counts.accountsLocked).toBe(accounts.accounts.filter((a) => a.status === 'locked').length);

    // todo "nhan vien chua co tai khoan" dem dung so nguoi trong payload accounts.
    const staffTodo = overview.todos.find((todo) => todo.id === 'staff-no-account');
    expect(staffTodo.text.startsWith(`${accounts.staffWithoutAccount.length} nhân viên`)).toBe(true);
    for (const person of accounts.staffWithoutAccount.slice(0, 3)) expect(staffTodo.text).toContain(person.name);

    // todo may la dung voi bang may.
    const machineTodo = overview.todos.find((todo) => todo.id === 'new-machine-login');
    const newMachines = access.machines.filter((machine) => machine.isNew);
    expect(newMachines).toHaveLength(access.summary.newMachines);
    expect(machineTodo.text).toContain(newMachines[0].ip);
    expect(machineTodo.text).toContain(newMachines[0].lastUsername);

    // o sao luu = file tu dong moi nhat.
    const latest = backups.items[0];
    expect(overview.backup.lastSuccessAt).toBe(latest.createdAt);
    expect(overview.backup.nextRunAt).toBe(backups.nextRunAt);
    expect(overview.database.schemaVersion).toBe(backups.schemaVersion);
  });
});

describe('seedVisualAdmin — nhat ky (AdminLogView)', () => {
  it('moi dong co field view doc, moi nhat truoc, 10-15 dong da khu vuc', async () => {
    const { body } = await get(freshState(), '/api/v4/admin/log');
    expect(body.ok).toBe(true);
    expect(body.nextBefore).toBeNull();
    expect(body.items.length).toBeGreaterThanOrEqual(10);
    expect(body.items.length).toBeLessThanOrEqual(15);
    const ids = new Set();
    for (const item of body.items) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      expect(typeof item.at).toBe('string');
      expect(typeof item.actorName).toBe('string');
      expect(item.actorName.length).toBeGreaterThan(0);
      expect(item.actor === null || typeof item.actor === 'string').toBe(true);
      expect(LOG.areas[item.area]).toBe(item.areaLabel);
      expect(item.summary.length).toBeGreaterThan(8);
      if (item.subject) {
        expect(typeof item.subject.label).toBe('string');
        expect(item.subject.href === null || item.subject.href.startsWith('?tab=')).toBe(true);
      }
    }
    const times = body.items.map((item) => Date.parse(item.at));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(new Set(body.items.map((item) => item.area)).size).toBeGreaterThanOrEqual(7);
    expect(body.items.some((item) => item.actor === null)).toBe(true);
    expect(body.items.some((item) => item.subject === null)).toBe(true);
  });

  it('loc theo area, actor, q, from/to nhu server', async () => {
    const state = freshState();
    const all = (await get(state, '/api/v4/admin/log')).body.items;

    const byArea = (await get(state, '/api/v4/admin/log?area=accounts')).body.items;
    expect(byArea.length).toBeGreaterThan(0);
    expect(byArea.every((item) => item.area === 'accounts')).toBe(true);
    expect(byArea).toEqual(all.filter((item) => item.area === 'accounts'));

    const bySystem = (await get(state, '/api/v4/admin/log?actor=system')).body.items;
    expect(bySystem.length).toBeGreaterThan(0);
    expect(bySystem.every((item) => item.actor === null)).toBe(true);

    const actor = all.find((item) => item.actor)?.actor;
    const byActor = (await get(state, `/api/v4/admin/log?actor=${actor}`)).body.items;
    expect(byActor.every((item) => item.actor === actor)).toBe(true);

    const byQuery = (await get(state, `/api/v4/admin/log?q=${encodeURIComponent('ecus')}`)).body.items;
    expect(byQuery.length).toBeGreaterThan(0);
    expect(byQuery.every((item) => /ecus/i.test(`${item.summary} ${item.subject?.label ?? ''}`))).toBe(true);
    // q ngan hon 2 ky tu bi bo qua (design 6.3).
    expect((await get(state, '/api/v4/admin/log?q=e')).body.items).toHaveLength(all.length);

    const todayOnly = (await get(state, `/api/v4/admin/log?from=${VISUAL_TODAY}&to=${VISUAL_TODAY}`)).body.items;
    expect(todayOnly.length).toBeGreaterThan(0);
    expect(todayOnly.every((item) => vnDay(item.at) === VISUAL_TODAY)).toBe(true);
    expect(todayOnly.length).toBeLessThan(all.length);
  });

  it('khoang 7 ngay mac dinh cua view (from..to quanh moc) lay het du lieu', async () => {
    const from = new Date(Date.parse(`${VISUAL_TODAY}T00:00:00Z`) - 6 * DAY_MS).toISOString().slice(0, 10);
    const state = freshState();
    const all = (await get(state, '/api/v4/admin/log')).body.items;
    const ranged = (await get(state, `/api/v4/admin/log?from=${from}&to=${VISUAL_TODAY}`)).body.items;
    expect(ranged).toHaveLength(all.length);
  });

  it('phan trang bang before/limit khong trung, khong sot', async () => {
    const state = freshState();
    const all = (await get(state, '/api/v4/admin/log')).body.items;
    const collected = [];
    let before = '';
    for (let page = 0; page < 10; page += 1) {
      const url = `/api/v4/admin/log?limit=4${before ? `&before=${encodeURIComponent(before)}` : ''}`;
      const { body } = await get(state, url);
      expect(body.items.length).toBeLessThanOrEqual(4);
      collected.push(...body.items);
      if (!body.nextBefore) break;
      before = body.nextBefore;
    }
    expect(collected.map((item) => item.id)).toEqual(all.map((item) => item.id));
  });
});

describe('seedVisualAdmin — truy cap (AdminAccessView)', () => {
  it('strip, phien, may co field view doc va khop nhau', async () => {
    const state = freshState();
    const { body } = await get(state, '/api/v4/admin/access');
    expect(body.ok).toBe(true);
    expect(body.forwarding).toEqual({ ok: true });

    expect(body.sessions.length).toBeGreaterThanOrEqual(3);
    expect(body.sessions.length).toBeLessThanOrEqual(5);
    expect(body.summary.sessions).toBe(body.sessions.length);
    expect(body.sessions.filter((session) => session.current)).toHaveLength(1);
    expect(new Set(body.sessions.map((session) => session.id)).size).toBe(body.sessions.length);
    for (const session of body.sessions) {
      expect(session.id).toMatch(/^[0-9a-f]{16}$/);
      for (const key of ['name', 'username', 'ip', 'userAgentLabel', 'createdAt', 'lastSeenAt']) {
        expect(typeof session[key], `session.${key}`).toBe('string');
      }
      expect(session).toHaveProperty('machineName');
      expect(session).toHaveProperty('machineLabel');
      expect(session.viewAsBy).toBeNull();
      expect(Date.parse(session.lastSeenAt)).toBeLessThanOrEqual(NOW_MS);
      expect(Date.parse(session.lastSeenAt)).toBeGreaterThanOrEqual(Date.parse(session.createdAt));
      // moi phien tro ve mot may co trong bang may.
      expect(body.machines.map((machine) => machine.ip)).toContain(session.ip);
    }

    expect(body.machines.length).toBeGreaterThanOrEqual(3);
    expect(body.machines.length).toBeLessThanOrEqual(4);
    expect(body.machines.some((machine) => machine.label)).toBe(true);
    expect(body.machines.some((machine) => !machine.label && machine.machineName)).toBe(true);
    expect(body.machines.some((machine) => !machine.label && !machine.machineName && machine.isNew)).toBe(true);
    for (const machine of body.machines) {
      expect(typeof machine.ip).toBe('string');
      expect(typeof machine.lastUserName).toBe('string');
      expect(typeof machine.firstSeenAt).toBe('string');
      expect(typeof machine.lastSeenAt).toBe('string');
      expect(typeof machine.hitsToday).toBe('number');
      expect(typeof machine.blocked).toBe('boolean');
      expect(machine.isNew).toBe(NOW_MS - Date.parse(machine.firstSeenAt) < DAY_MS);
    }
    expect(body.summary.machinesToday).toBe(
      body.machines.filter((machine) => vnDay(machine.lastSeenAt) === VISUAL_TODAY).length,
    );
    expect(body.summary.newMachines).toBe(body.machines.filter((machine) => machine.isNew).length);
  });

  it('lich su dang nhap: ~10-15 luot, co sai mat khau, strip dem dung', async () => {
    const state = freshState();
    const access = (await get(state, '/api/v4/admin/access')).body;
    const { body } = await get(state, '/api/v4/admin/access/logins');
    expect(body.ok).toBe(true);
    expect(body.nextBefore).toBeNull();
    expect(body.items.length).toBeGreaterThanOrEqual(10);
    expect(body.items.length).toBeLessThanOrEqual(15);
    const machineIps = access.machines.map((machine) => machine.ip);
    for (const item of body.items) {
      expect(typeof item.id).toBe('string');
      expect(typeof item.at).toBe('string');
      expect(typeof item.username).toBe('string');
      expect(Object.keys(ACCESS.logins.results)).toContain(item.result);
      expect(typeof item.ip).toBe('string');
      expect(machineIps).toContain(item.ip);
      expect(item).toHaveProperty('machineName');
      expect(item).toHaveProperty('machineLabel');
      expect(typeof item.userAgentLabel).toBe('string');
    }
    const results = new Set(body.items.map((item) => item.result));
    for (const result of ['ok', 'failed', 'logout', 'locked']) expect(results).toContain(result);
    const times = body.items.map((item) => Date.parse(item.at));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(access.summary.failedLoginsToday).toBe(
      body.items.filter((item) => item.result === 'failed' && vnDay(item.at) === VISUAL_TODAY).length,
    );
    // ten may trong lich su khop bang may.
    for (const item of body.items) {
      const machine = access.machines.find((entry) => entry.ip === item.ip);
      expect(item.machineName).toBe(machine.machineName);
      expect(item.machineLabel).toBe(machine.label);
    }
  });

  it('phan trang lich su dang nhap bang cursor <ms>|<id> nhu server', async () => {
    const state = freshState();
    const all = (await get(state, '/api/v4/admin/access/logins')).body.items;
    const collected = [];
    let before = '';
    for (let page = 0; page < 10; page += 1) {
      const url = `/api/v4/admin/access/logins?limit=5${before ? `&before=${encodeURIComponent(before)}` : ''}`;
      const { body } = await get(state, url);
      collected.push(...body.items);
      if (!body.nextBefore) break;
      expect(body.nextBefore).toMatch(/^\d+\|\d+$/);
      before = body.nextBefore;
    }
    expect(collected.map((item) => item.id)).toEqual(all.map((item) => item.id));
  });
});

describe('seedVisualAdmin — sao luu (AdminBackupView)', () => {
  it('co settings, lich, danh sach 3-5 file day du field cho BackupTable', async () => {
    const { body } = await get(freshState(), '/api/v4/admin/backups');
    expect(body.ok).toBe(true);
    expect(body.settings).toEqual({ enabled: true, time: '03:00', keep: 14, directory: null });
    expect(typeof body.nextRunAt).toBe('string');
    expect(Date.parse(body.nextRunAt)).toBeGreaterThan(NOW_MS);
    expect(Date.parse(body.nextRunAt) - NOW_MS).toBeLessThan(DAY_MS);
    expect(body.lastRestore).toBeNull();
    expect(Number.isInteger(body.schemaVersion)).toBe(true);

    expect(body.items.length).toBeGreaterThanOrEqual(3);
    expect(body.items.length).toBeLessThanOrEqual(5);
    const kinds = new Set(body.items.map((item) => item.kind));
    expect(kinds).toContain('auto');
    expect(kinds).toContain('manual');
    for (const item of body.items) {
      expect(item.id).toMatch(BACKUP_ID);
      expect(item.id).toContain(`-${item.kind}.kpibak`);
      expect(Object.keys(BACKUP.table.kinds)).toContain(item.kind);
      expect(typeof item.createdAt).toBe('string');
      expect(item.sizeBytes).toBeGreaterThan(5 * 1024 * 1024);
      expect(item.rows).toBeGreaterThan(1000);
      expect(item.schemaVersion).toBe(body.schemaVersion);
      expect(item.restorable).toBe(true);
      expect(item.actor === null || typeof item.actor === 'string').toBe(true);
      if (item.kind === 'auto') expect(item.actor).toBeNull();
      // id file = ngay gio tao theo gio Viet Nam (may chu chay gio local VN).
      const stamp = item.id.slice(4, 19);
      const created = new Date(Date.parse(item.createdAt) + 7 * 3600 * 1000).toISOString();
      expect(stamp.replace('-', '')).toBe(created.slice(0, 19).replace(/[-:T]/g, ''));
    }
    expect(body.items.some((item) => item.kind === 'manual' && item.actor)).toBe(true);
    const ids = body.items.map((item) => item.id);
    expect([...ids].sort().reverse()).toEqual(ids);
  });

  it('headline cua view ra trang thai "ok" voi dong ho co dinh cua anh', async () => {
    const { body } = await get(freshState(), '/api/v4/admin/backups');
    const headline = resolveBackupHeadline(body, new Date(NOW_MS));
    expect(headline.status).toBe('ok');
    expect(headline.latest.id).toBe(body.items[0].id);
    expect(headline.nextRunAt).toBe(body.nextRunAt);
  });
});

describe('seedVisualAdmin — tai khoan (AdminAccountsView)', () => {
  it('5-8 tai khoan, 3 trang thai, nhan vien chua co tai khoan va holders', async () => {
    const { body } = await get(freshState(), '/api/v4/admin/accounts');
    expect(body.ok).toBe(true);
    expect(body.accounts.length).toBeGreaterThanOrEqual(5);
    expect(body.accounts.length).toBeLessThanOrEqual(8);
    const statuses = new Set(body.accounts.map((account) => account.status));
    for (const status of ['active', 'locked', 'deleted']) expect(statuses).toContain(status);
    expect(new Set(body.accounts.map((account) => account.username)).size).toBe(body.accounts.length);

    for (const account of body.accounts) {
      for (const key of ['username', 'name', 'role', 'roleLabel', 'status']) {
        expect(typeof account[key], `account.${key}`).toBe('string');
      }
      expect(account).toHaveProperty('memberId');
      expect(account).toHaveProperty('memberName');
      expect(account).toHaveProperty('teamName');
      expect(account).toHaveProperty('lastLoginAt');
      expect(account).toHaveProperty('mustChangePassword');
      expect(Object.keys(account.permissions).sort()).toEqual([...ACCOUNT_PERMISSION_KEYS].sort());

      // permissionCount/extra/missing tinh dung nhu diffPermissions cua server.
      const template = getPermissionTemplate(account.role);
      const held = ACCOUNT_PERMISSION_KEYS.filter((key) => account.permissions[key] === true);
      expect(account.permissionCount).toBe(held.length);
      expect(account.extra).toEqual(held.filter((key) => !template[key]));
      expect(account.missing).toEqual(ACCOUNT_PERMISSION_KEYS.filter((key) => template[key] && !account.permissions[key]));
    }
    expect(body.accounts.some((account) => account.extra.length > 0)).toBe(true);
    expect(body.accounts.some((account) => account.missing.length > 0)).toBe(true);
    // Moi vai tro hien trong bo loc deu co it nhat mot tai khoan.
    expect(new Set(body.accounts.map((account) => account.role)).size).toBeGreaterThanOrEqual(3);

    const holders = body.accounts.filter((account) => account.status === 'active' && account.permissions.accountManage);
    expect(body.holders).toBe(holders.length);
    expect(body.holders).toBeGreaterThanOrEqual(1);

    expect(body.staffWithoutAccount.length).toBeGreaterThan(0);
    for (const person of body.staffWithoutAccount) {
      expect(typeof person.memberId).toBe('string');
      expect(typeof person.name).toBe('string');
      expect(typeof person.teamName).toBe('string');
    }
    const linked = new Set(body.accounts.filter((account) => account.status !== 'deleted').map((a) => a.memberId));
    for (const person of body.staffWithoutAccount) expect(linked.has(person.memberId)).toBe(false);
  });

  it('tai khoan dang nhap trong mock co mat trong bang (de phien "current" khop)', async () => {
    const state = freshState();
    const { body } = await get(state, '/api/v4/admin/accounts');
    const admin = body.accounts.find((account) => account.username === 'admin');
    expect(admin.status).toBe('active');
    expect(admin.name).toBe(state.accounts.find((account) => account.username === 'admin').name);
    const access = (await get(state, '/api/v4/admin/access')).body;
    for (const session of access.sessions) {
      const owner = body.accounts.find((account) => account.username === session.username);
      expect(owner, `phien ${session.username} phai co tai khoan`).toBeTruthy();
      expect(session.name).toBe(owner.name);
      expect(owner.status).toBe('active');
    }
  });
});

describe('seedVisualAdmin — hop thu chuong va tinh nhat quan', () => {
  it('inbox = todo may la + tai khoan roi di (accountManage) + su co, nhu server', async () => {
    const state = freshState();
    const overview = (await get(state, '/api/v4/admin/overview')).body;
    const { body } = await get(state, '/api/v4/admin/inbox');
    const expected = overview.todos.filter(
      (todo) => todo.level === 'incident' || todo.id === 'new-machine-login' || todo.id === 'account-departed',
    );
    expect(body.ok).toBe(true);
    expect(body.items).toEqual(expected);
    expect(body.count).toBe(expected.length);
  });

  it('admin mo duoc ca 5 muc, khop ADMIN_VIEW_IDS', () => {
    expect(resolveAdminViews(getPermissionTemplate('admin'))).toEqual(ADMIN_VIEW_IDS);
  });

  it('moi moc thoi gian trong seed nam quanh VISUAL_TODAY (6 ngay truoc .. 1 ngay sau, tru ngay may chu khoi dong)', async () => {
    const state = freshState();
    const lowest = NOW_MS - 7 * DAY_MS;
    const highest = NOW_MS + 1.5 * DAY_MS;
    for (const url of ADMIN_GETS) {
      const { body } = await get(state, url);
      const stamps = collectIsoStrings(body).filter((value) => !value.startsWith('2026-11-16') && !/^2026-0[1-9]/.test(value));
      for (const stamp of stamps) {
        const ms = Date.parse(stamp);
        expect(ms, `${url} ${stamp}`).toBeGreaterThanOrEqual(lowest);
        expect(ms, `${url} ${stamp}`).toBeLessThanOrEqual(highest);
      }
    }
  });

  it('khong moc nao o tuong lai ngoai lich ke tiep (nextRunAt)', async () => {
    const state = freshState();
    for (const url of ADMIN_GETS) {
      const { body } = await get(state, url);
      const futures = collectIsoStrings(body).filter((value) => Date.parse(value) > NOW_MS);
      const allowed = new Set(
        [body.nextRunAt, body.sync?.nextRunAt, body.backup?.nextRunAt].filter(Boolean),
      );
      for (const stamp of futures) expect(allowed.has(stamp), `${url} ${stamp}`).toBe(true);
    }
  });

  it('seed doc lap: handler tra ban sao, seed lai cho object moi', async () => {
    const state = freshState();
    const first = (await get(state, '/api/v4/admin/log')).body;
    first.items.length = 0;
    expect((await get(state, '/api/v4/admin/log')).body.items.length).toBeGreaterThan(0);
    const before = state.adminSeed;
    seedVisualAdmin(state);
    expect(state.adminSeed).not.toBe(before);
    expect(state.adminSeed).toEqual(before);
  });
});

describe('mock admin — mutation tai khoan (auth + adminSeed)', () => {
  it('tao khong password: temporaryPassword, row active trong GET list', async () => {
    const state = freshState();
    const create = await dispatch(state, 'POST', '/api/v4/auth/accounts', {
      username: 'mock.new.user',
      name: 'Mock New User',
      role: 'staff',
      memberId: 'sv-01',
      memberName: 'Lý Đăng Khoa',
      teamName: 'Tổ 2',
    });
    expect(create.status).toBe(201);
    expect(create.body.ok).toBe(true);
    expect(create.body.data.temporaryPassword).toBe('Tam!pw01');

    const list = (await get(state, '/api/v4/admin/accounts')).body;
    const row = list.accounts.find((account) => account.username === 'mock.new.user');
    expect(row).toBeTruthy();
    expect(row.status).toBe('active');
    expect(row.mustChangePassword).toBe(true);
  });

  it('tao trung username -> 409 conflict', async () => {
    const state = freshState();
    const dup = await dispatch(state, 'POST', '/api/v4/auth/accounts', {
      username: 'huong.nt',
      role: 'staff',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('conflict');
  });

  it('PATCH quyen -> GET detail phan anh quyen moi', async () => {
    const state = freshState();
    await dispatch(state, 'PATCH', '/api/v4/auth/accounts/duc.hq', { permissions: { adjustSubmit: true } });
    const detail = (await get(state, '/api/v4/admin/accounts/duc.hq')).body;
    expect(detail.account.permissions.adjustSubmit).toBe(true);
    expect(detail.account.missing).not.toContain('adjustSubmit');
  });

  it('DELETE xoa mem -> row van con status deleted', async () => {
    const state = freshState();
    const before = (await get(state, '/api/v4/admin/accounts')).body.accounts.length;
    await dispatch(state, 'DELETE', '/api/v4/auth/accounts/duc.hq');
    const list = (await get(state, '/api/v4/admin/accounts')).body;
    expect(list.accounts.length).toBe(before);
    const row = list.accounts.find((account) => account.username === 'duc.hq');
    expect(row.status).toBe('deleted');
  });

  it('restore -> status active lai', async () => {
    const state = freshState();
    await dispatch(state, 'DELETE', '/api/v4/auth/accounts/duc.hq');
    await dispatch(state, 'POST', '/api/v4/auth/accounts/duc.hq/restore');
    const list = (await get(state, '/api/v4/admin/accounts')).body;
    expect(list.accounts.find((account) => account.username === 'duc.hq').status).toBe('active');
  });

  it('POST password khong body -> temporaryPassword', async () => {
    const state = freshState();
    const reset = await dispatch(state, 'POST', '/api/v4/auth/accounts/mai.vt/password', {});
    expect(reset.status).toBe(200);
    expect(reset.body.data.temporaryPassword).toBe('Tam!pw01');
  });

  it('GET detail tra sessions + recentActivity dung username', async () => {
    const state = freshState();
    const { body } = await get(state, '/api/v4/admin/accounts/duc.hq');
    expect(body.sessions.length).toBeGreaterThan(0);
    expect(body.sessions.every((session) => session.username === 'duc.hq')).toBe(true);
    expect(body.recentActivity.length).toBeGreaterThan(0);
    expect(body.recentActivity.every((item) => item.actor === 'duc.hq')).toBe(true);
  });
});
