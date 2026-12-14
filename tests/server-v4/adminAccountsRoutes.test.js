import express from 'express';
import { describe, expect, it } from 'vitest';
import request from 'supertest';

import { adminModule } from '../../server-v4/src/modules/admin/admin.module.ts';
import { buildAdminRouter } from '../../server-v4/src/modules/admin/adminRoutes.ts';

// admin-area-upgrade B1 (design 9): GET /api/v4/admin/accounts va
// GET /api/v4/admin/accounts/:username. App test dung buildAdminRouter truc tiep
// voi pool/store gia (mau declarationPageRoutes.test.js) — khong qua buildV4App
// vi buildV4App mac dinh khong co pool (se 501 truoc khi toi guard).

function createPoolStub() {
  const calls = [];
  return {
    calls,
    async query(text, values) {
      calls.push({ text: `${text}`, values });
      return { rows: [] };
    },
  };
}

function createAuthStoreStub({ accounts = [], sessions = [], adminAccounts = null, adminSessions = [] } = {}) {
  return {
    async readSession(token) {
      return sessions.find((entry) => entry.token === token) ?? null;
    },
    async deleteSession() {},
    async listAccounts() {
      return accounts;
    },
    ...(adminAccounts
      ? {
          async listAllAccounts() {
            return adminAccounts;
          },
          async listSessions() {
            return adminSessions;
          },
        }
      : {}),
  };
}

function buildTestApp({ pool, authStore } = {}) {
  const app = express();
  app.use(
    '/api/v4/admin',
    buildAdminRouter(adminModule, {
      pool: pool ?? createPoolStub(),
      authStore: authStore ?? createAuthStoreStub(),
    }),
  );
  return app;
}

const STAFF_ACCOUNT = {
  username: 'anh.nv',
  name: 'Nguyen Van Anh',
  role: 'staff',
  status: 'active',
  permissions: { importUpload: true, reportsExport: true },
  memberId: 'mem-anh',
  memberName: 'Nguyen Van Anh',
  teamName: 'Tổ 1',
  mustChangePassword: false,
  lastLoginAt: null,
  lockedUntil: null,
};

function sessionFor(username) {
  return { token: `tok-${username}`, username, expiresAt: Date.now() + 60_000 };
}

describe('admin accounts routes — guards (bang test B1 dong 2-3)', () => {
  it('guest (khong cookie) bi 401 auth_required voi cau design tren GET /accounts', async () => {
    const app = buildTestApp();

    const response = await request(app).get('/api/v4/admin/accounts');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      ok: false,
      error: { code: 'auth_required', message: 'Bạn cần đăng nhập bằng tài khoản quản trị.' },
    });
  });

  it('guest bi 401 tren GET /accounts/:username', async () => {
    const app = buildTestApp();

    const response = await request(app).get('/api/v4/admin/accounts/anh.nv');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('auth_required');
  });

  it('dang nhap nhung khong co accountManage bi 403 voi cau design 3.3 tren GET /accounts', async () => {
    const authStore = createAuthStoreStub({
      accounts: [STAFF_ACCOUNT],
      sessions: [sessionFor('anh.nv')],
    });
    const app = buildTestApp({ authStore });

    const response = await request(app)
      .get('/api/v4/admin/accounts')
      .set('Cookie', 'kpi_session=tok-anh.nv');

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      ok: false,
      error: {
        code: 'forbidden',
        message: 'Tài khoản hiện chưa được cấp quyền quản lý tài khoản.',
      },
    });
  });

  it('dang nhap nhung khong co accountManage bi 403 tren GET /accounts/:username', async () => {
    const authStore = createAuthStoreStub({
      accounts: [STAFF_ACCOUNT],
      sessions: [sessionFor('anh.nv')],
    });
    const app = buildTestApp({ authStore });

    const response = await request(app)
      .get('/api/v4/admin/accounts/anh.nv')
      .set('Cookie', 'kpi_session=tok-anh.nv');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('forbidden');
  });

  it('quyen accountManage dang chuoi "true" (khong phai boolean) cung bi 403 — chi boolean that moi tinh', async () => {
    const authStore = createAuthStoreStub({
      accounts: [{ ...STAFF_ACCOUNT, permissions: { accountManage: 'true' } }],
      sessions: [sessionFor('anh.nv')],
    });
    const app = buildTestApp({ authStore });

    const response = await request(app)
      .get('/api/v4/admin/accounts')
      .set('Cookie', 'kpi_session=tok-anh.nv');

    expect(response.status).toBe(403);
  });
});

const ADMIN_ACCOUNT = {
  username: 'lan.admin',
  name: 'Lan Admin',
  role: 'admin',
  status: 'active',
  permissions: { accountManage: true },
  memberId: null,
  memberName: null,
  teamName: null,
  mustChangePassword: false,
  lastLoginAt: '2026-12-14T09:00:00.000Z',
  lockedUntil: null,
};

function buildHolderApp({ adminAccounts, adminSessions = [] }) {
  const authStore = createAuthStoreStub({
    accounts: [ADMIN_ACCOUNT],
    sessions: [sessionFor('lan.admin')],
    adminAccounts,
    adminSessions,
  });
  return buildTestApp({ authStore });
}

function adminGet(app, path) {
  return request(app).get(path).set('Cookie', 'kpi_session=tok-lan.admin');
}

describe('admin accounts — GET /accounts shape (bang test B1 dong 4 va 6)', () => {
  it('holder nhin thay accounts cua moi trang thai active/locked/deleted', async () => {
    const app = buildHolderApp({
      adminAccounts: [
        ADMIN_ACCOUNT,
        { ...STAFF_ACCOUNT, status: 'locked', username: 'khoa.nv' },
        { ...STAFF_ACCOUNT, status: 'deleted', username: 'xoa.nv' },
      ],
    });

    const response = await adminGet(app, '/api/v4/admin/accounts');

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    const statuses = response.body.accounts.map((entry) => entry.status).sort();
    expect(statuses).toEqual(['active', 'deleted', 'locked']);
  });

  it('diff quyen: extra/missing/permissionCount/roleLabel dung design 9', async () => {
    const app = buildHolderApp({
      adminAccounts: [
        ADMIN_ACCOUNT,
        {
          ...STAFF_ACCOUNT,
          permissions: { adjustSubmit: true, reportsExport: true, importEdit: true },
        },
        {
          ...STAFF_ACCOUNT,
          username: 'thieu.nv',
          permissions: { adjustSubmit: false, reportsExport: true },
        },
      ],
    });

    const response = await adminGet(app, '/api/v4/admin/accounts');

    const staff = response.body.accounts.find((entry) => entry.username === 'anh.nv');
    // staff template co 2 quyen true (adjustSubmit, reportsExport); them importEdit → 3.
    expect(staff.extra).toEqual(['importEdit']);
    expect(staff.missing).toEqual([]);
    expect(staff.permissionCount).toBe(3);
    expect(staff.roleLabel).toBe('Nhân viên');

    const lacking = response.body.accounts.find((entry) => entry.username === 'thieu.nv');
    expect(lacking.extra).toEqual([]);
    expect(lacking.missing).toEqual(['adjustSubmit']);
    expect(lacking.permissionCount).toBe(1);
  });

  it('khong account object nao lo passwordHash; sessionCount dem phien chua het han', async () => {
    const now = Date.now();
    const app = buildHolderApp({
      adminAccounts: [
        { ...ADMIN_ACCOUNT, passwordHash: 'bcrypt-secret-1' },
        { ...STAFF_ACCOUNT, passwordHash: 'bcrypt-secret-2' },
      ],
      adminSessions: [
        { token: 's1', username: 'anh.nv', expiresAt: now + 60_000, createdAt: now, ip: null, machineName: null, userAgent: null, lastSeenAt: null, viewAsBy: null },
        { token: 's2', username: 'anh.nv', expiresAt: now + 60_000, createdAt: now, ip: null, machineName: null, userAgent: null, lastSeenAt: null, viewAsBy: null },
        { token: 's3', username: 'anh.nv', expiresAt: now - 60_000, createdAt: now, ip: null, machineName: null, userAgent: null, lastSeenAt: null, viewAsBy: null },
        { token: 's4', username: 'lan.admin', expiresAt: now + 60_000, createdAt: now, ip: null, machineName: null, userAgent: null, lastSeenAt: null, viewAsBy: null },
      ],
    });

    const response = await adminGet(app, '/api/v4/admin/accounts');

    expect(response.status).toBe(200);
    for (const account of response.body.accounts) {
      expect(account).not.toHaveProperty('passwordHash');
    }
    const staff = response.body.accounts.find((entry) => entry.username === 'anh.nv');
    expect(staff.sessionCount).toBe(2);
  });

  it('holders dem tai khoan active co accountManage; shape day du cac truong design 9', async () => {
    const app = buildHolderApp({
      adminAccounts: [
        ADMIN_ACCOUNT,
        { ...STAFF_ACCOUNT, permissions: { accountManage: true }, username: 'phu.nv', status: 'active' },
        { ...STAFF_ACCOUNT, permissions: { accountManage: true }, username: 'khoa.nv', status: 'locked' },
        { ...STAFF_ACCOUNT, permissions: { accountManage: true }, username: 'xoa.nv', status: 'deleted' },
      ],
    });

    const response = await adminGet(app, '/api/v4/admin/accounts');

    expect(response.body.holders).toBe(2);
    expect(Array.isArray(response.body.staffWithoutAccount)).toBe(true);
    const staff = response.body.accounts.find((entry) => entry.username === 'phu.nv');
    expect(staff).toMatchObject({
      username: 'phu.nv',
      name: 'Nguyen Van Anh',
      role: 'staff',
      roleLabel: 'Nhân viên',
      status: 'active',
    });
    expect(staff).toHaveProperty('memberId');
    expect(staff).toHaveProperty('memberName');
    expect(staff).toHaveProperty('teamName');
    expect(staff).toHaveProperty('permissions');
    expect(staff).toHaveProperty('lastLoginAt');
    expect(staff).toHaveProperty('mustChangePassword');
    expect(staff).toHaveProperty('lockedUntil');
  });
});

describe('admin accounts — staffWithoutAccount (bang test B1 dong 5)', () => {
  function membershipPool(rows) {
    return {
      async query(text) {
        if (`${text}`.includes('team_memberships')) {
          return { rows };
        }
        return { rows: [] };
      },
    };
  }

  it('nhan vien dang trong to ma khong co tai khoan active/locked nao thi nam trong staffWithoutAccount', async () => {
    const pool = membershipPool([
      { member_id: 'mem-anh', name: 'Nguyen Van Anh', team_name: 'Tổ 1' },
      { member_id: 'mem-bich', name: 'Tran Thi Bich', team_name: 'Tổ 2' },
      { member_id: 'mem-cuc', name: 'Le Van Cuc', team_name: 'Tổ 1' },
      { member_id: 'mem-dung', name: 'Pham Thi Dung', team_name: 'Tổ 2' },
    ]);
    const authStore = createAuthStoreStub({
      accounts: [ADMIN_ACCOUNT],
      sessions: [sessionFor('lan.admin')],
      adminAccounts: [
        ADMIN_ACCOUNT,
        { ...STAFF_ACCOUNT, memberId: 'mem-anh', status: 'active' },
        { ...STAFF_ACCOUNT, username: 'cuc.nv', memberId: 'mem-cuc', status: 'locked' },
        { ...STAFF_ACCOUNT, username: 'dung.nv', memberId: 'mem-dung', status: 'deleted' },
      ],
    });
    const app = buildTestApp({ pool, authStore });

    const response = await adminGet(app, '/api/v4/admin/accounts');

    expect(response.status).toBe(200);
    // mem-anh co tai khoan active, mem-cuc co tai khoan locked → khong liet ke;
    // mem-dung chi co tai khoan deleted → van liet ke; mem-bich chua co tai khoan → liet ke.
    expect(response.body.staffWithoutAccount).toEqual([
      { memberId: 'mem-bich', name: 'Tran Thi Bich', teamName: 'Tổ 2' },
      { memberId: 'mem-dung', name: 'Pham Thi Dung', teamName: 'Tổ 2' },
    ]);
  });
});

describe('admin accounts — GET /accounts/:username (design 9)', () => {
  const CHROME_WIN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

  function detailApp({ adminSessions = [], machines = [] } = {}) {
    const pool = {
      async query(text) {
        if (`${text}`.includes('access_machines')) {
          return { rows: machines };
        }
        return { rows: [] };
      },
    };
    const now = Date.now();
    const authStore = createAuthStoreStub({
      accounts: [ADMIN_ACCOUNT],
      sessions: [sessionFor('lan.admin')],
      adminAccounts: [ADMIN_ACCOUNT, STAFF_ACCOUNT],
      adminSessions: adminSessions.length
        ? adminSessions
        : [
            {
              token: 'tok-caller',
              username: 'anh.nv',
              expiresAt: now + 60_000,
              createdAt: now - 3_600_000,
              lastSeenAt: now - 60_000,
              ip: '10.0.0.5',
              machineName: 'MAY-ANH',
              userAgent: CHROME_WIN_UA,
              viewAsBy: null,
            },
          ],
    });
    return buildTestApp({ pool, authStore });
  }

  it('tim thay: 200 voi account cung shape + sessions + recentActivity la mang rong (cho B2)', async () => {
    const app = detailApp();

    const response = await adminGet(app, '/api/v4/admin/accounts/anh.nv');

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.account.username).toBe('anh.nv');
    expect(response.body.account.roleLabel).toBe('Nhân viên');
    expect(response.body.account).not.toHaveProperty('passwordHash');
    expect(response.body.recentActivity).toEqual([]);
    expect(Array.isArray(response.body.sessions)).toBe(true);
  });

  it('khong tim thay: 404 not_found voi cau design', async () => {
    const app = detailApp();

    const response = await adminGet(app, '/api/v4/admin/accounts/khong.co');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      ok: false,
      error: { code: 'not_found', message: 'Không tìm thấy tài khoản.' },
    });
  });

  it('session shape theo design 7.4: id 16 hex khong phai token, userAgentLabel tieng Viet', async () => {
    const app = detailApp();

    const response = await adminGet(app, '/api/v4/admin/accounts/anh.nv');
    const session = response.body.sessions[0];

    expect(session.username).toBe('anh.nv');
    expect(session.id).toMatch(/^[0-9a-f]{16}$/);
    expect(session.id).not.toBe('tok-caller');
    expect(session.userAgentLabel).toBe('Chrome trên Windows');
    expect(session.ip).toBe('10.0.0.5');
    expect(session.machineName).toBe('MAY-ANH');
    expect(session).toHaveProperty('current');
    expect(session).toHaveProperty('viewAsBy');
    expect(session).toHaveProperty('createdAt');
    expect(session).toHaveProperty('lastSeenAt');
  });

  it('current = true dung mot phien trung token nguoi goi khi xem chinh minh', async () => {
    const now = Date.now();
    const app = detailApp({
      adminSessions: [
        { token: 'tok-lan.admin', username: 'lan.admin', expiresAt: now + 60_000, createdAt: now, lastSeenAt: null, ip: null, machineName: null, userAgent: '', viewAsBy: null },
        { token: 'tok-khac', username: 'lan.admin', expiresAt: now + 60_000, createdAt: now, lastSeenAt: null, ip: null, machineName: null, userAgent: '', viewAsBy: null },
      ],
    });

    const response = await adminGet(app, '/api/v4/admin/accounts/lan.admin');

    expect(response.body.sessions).toHaveLength(2);
    const currents = response.body.sessions.map((s) => s.current);
    expect(currents.sort()).toEqual([false, true]);
  });

  it('machineLabel lay tu access_machines theo ip, null khi khong co', async () => {
    const app = detailApp({ machines: [{ ip: '10.0.0.5', label: 'Máy quầy 3' }] });

    const response = await adminGet(app, '/api/v4/admin/accounts/anh.nv');

    expect(response.body.sessions[0].machineLabel).toBe('Máy quầy 3');
  });

  it('recentActivity: cac muc log that cua actor, shape LogItem, moi nhat truoc (design 9)', async () => {
    const pool = {
      async query(text, values) {
        const sql = `${text}`;
        if (sql.includes('access_machines')) {
          return { rows: [] };
        }
        if (sql.includes('system_events')) {
          // Mo phong filter actor phia SQL: chi tra row cua anh.nv.
          if (values && values.includes('anh.nv')) {
            return {
              rows: [
                {
                  id: 31,
                  occurred_at: new Date('2026-12-14T09:00:00.000Z'),
                  area: 'account',
                  action: 'login.ok',
                  actor_username: 'anh.nv',
                  subject: 'anh.nv',
                  summary: 'Đăng nhập',
                  payload: {},
                },
                {
                  id: 30,
                  occurred_at: new Date('2026-12-14T08:00:00.000Z'),
                  area: 'account',
                  action: 'password.changed',
                  actor_username: 'anh.nv',
                  subject: 'anh.nv',
                  summary: 'Đổi mật khẩu',
                  payload: {},
                },
              ],
            };
          }
          return { rows: [] };
        }
        return { rows: [] };
      },
    };
    const now = Date.now();
    const authStore = createAuthStoreStub({
      accounts: [ADMIN_ACCOUNT, STAFF_ACCOUNT],
      sessions: [sessionFor('lan.admin')],
      adminAccounts: [ADMIN_ACCOUNT, STAFF_ACCOUNT],
      adminSessions: [
        { token: 'tok-x', username: 'anh.nv', expiresAt: now + 60_000, createdAt: now, lastSeenAt: null, ip: null, machineName: null, userAgent: '', viewAsBy: null },
      ],
    });
    const app = buildTestApp({ pool, authStore });

    const response = await adminGet(app, '/api/v4/admin/accounts/anh.nv');

    expect(response.status).toBe(200);
    expect(response.body.recentActivity).toHaveLength(2);
    const [first, second] = response.body.recentActivity;
    expect(first.id).toBe('sys:31');
    expect(first.summary).toBe('Đăng nhập');
    expect(first.actorName).toBe('Nguyen Van Anh');
    expect(first.at > second.at).toBe(true);
    expect(second.id).toBe('sys:30');
  });

  it('recentActivity: toi da 10 muc (design 9)', async () => {
    const pool = {
      async query(text, values) {
        const sql = `${text}`;
        if (sql.includes('system_events') && values && values.includes('anh.nv')) {
          return {
            rows: Array.from({ length: 11 }, (_, index) => ({
              id: 100 + index,
              occurred_at: new Date(Date.UTC(2026, 11, 14, 9, 0, 0) - index * 60_000),
              area: 'account',
              action: 'login.ok',
              actor_username: 'anh.nv',
              subject: 'anh.nv',
              summary: 'Đăng nhập',
              payload: {},
            })),
          };
        }
        return { rows: [] };
      },
    };
    const now = Date.now();
    const authStore = createAuthStoreStub({
      accounts: [ADMIN_ACCOUNT, STAFF_ACCOUNT],
      sessions: [sessionFor('lan.admin')],
      adminAccounts: [ADMIN_ACCOUNT, STAFF_ACCOUNT],
      adminSessions: [
        { token: 'tok-x', username: 'anh.nv', expiresAt: now + 60_000, createdAt: now, lastSeenAt: null, ip: null, machineName: null, userAgent: '', viewAsBy: null },
      ],
    });
    const app = buildTestApp({ pool, authStore });

    const response = await adminGet(app, '/api/v4/admin/accounts/anh.nv');

    expect(response.status).toBe(200);
    expect(response.body.recentActivity).toHaveLength(10);
  });

});
