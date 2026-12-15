import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import request from 'supertest';

import { ADMIN_ROLE, DEFAULT_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildV4App } from '../../server-v4/src/index.ts';
import { authModule } from '../../server-v4/src/modules/auth/auth.module.ts';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME, SESSION_COOKIE_NAME } from '../../server-v4/src/modules/auth/authShared.ts';

describe('server-v4 auth routes', () => {
  it('supports login, session restore, account management, password flows, and logout with cookie-backed sessions', async () => {
    const authStore = createAuthStore([
      createAccount({
        username: 'admin',
        password: 'admin123',
        role: ADMIN_ROLE,
        name: 'Admin User',
      }),
      createAccount({
        username: 'staff',
        password: 'staff123',
        role: DEFAULT_ROLE,
        name: 'Staff User',
      }),
    ]);
    const app = buildV4App({
      modules: [authModule],
      persistence: {
        mode: 'sqlite-dual-write',
        sourceKind: 'dual-write',
        authStore,
        dispose: async () => {},
      },
    });

    const loginResponse = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'admin', password: 'admin123' });

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.data.user).toMatchObject({
      username: 'admin',
      role: ADMIN_ROLE,
      name: 'Admin User',
    });

    const cookie = getCookieHeader(loginResponse);
    const csrfToken = getCookieValue(loginResponse, CSRF_COOKIE_NAME);

    const sessionResponse = await request(app)
      .get('/api/v4/auth/session')
      .set('Cookie', cookie);

    expect(sessionResponse.status).toBe(200);
    expect(sessionResponse.body.data.user).toMatchObject({
      username: 'admin',
      role: ADMIN_ROLE,
    });

    const accountsResponse = await request(app)
      .get('/api/v4/auth/accounts')
      .set('Cookie', cookie);

    expect(accountsResponse.status).toBe(200);
    expect(accountsResponse.body.data.accounts).toHaveLength(2);

    const createResponse = await request(app)
      .post('/api/v4/auth/accounts')
      .set('Cookie', cookie)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({
        username: 'new.staff',
        password: 'newstaff123',
        role: DEFAULT_ROLE,
        name: 'New Staff',
        memberId: 'member-1',
        memberName: 'New Staff',
        teamId: 'team-1',
        teamName: 'Blue Team',
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.data.account).toMatchObject({
      username: 'new.staff',
      role: DEFAULT_ROLE,
      memberId: 'member-1',
      teamName: 'Blue Team',
    });

    const updateResponse = await request(app)
      .patch('/api/v4/auth/accounts/new.staff')
      .set('Cookie', cookie)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({
        name: 'Updated Staff',
        teamName: 'Red Team',
      });

    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.account).toMatchObject({
      username: 'new.staff',
      name: 'Updated Staff',
      teamName: 'Red Team',
    });

    const setPasswordResponse = await request(app)
      .post('/api/v4/auth/accounts/new.staff/password')
      .set('Cookie', cookie)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({
        password: 'newstaff456',
      });

    expect(setPasswordResponse.status).toBe(200);
    expect(setPasswordResponse.body.data.account).toMatchObject({
      username: 'new.staff',
      name: 'Updated Staff',
    });

    const newStaffLoginResponse = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'new.staff', password: 'newstaff456' });

    expect(newStaffLoginResponse.status).toBe(200);
    expect(newStaffLoginResponse.body.data.user).toMatchObject({
      username: 'new.staff',
    });

    const newStaffCookie = getCookieHeader(newStaffLoginResponse);
    const newStaffCsrfToken = getCookieValue(newStaffLoginResponse, CSRF_COOKIE_NAME);

    const changeOwnPasswordResponse = await request(app)
      .post('/api/v4/auth/password/change')
      .set('Cookie', newStaffCookie)
      .set(CSRF_HEADER_NAME, newStaffCsrfToken)
      .send({
        username: 'new.staff',
        currentPassword: 'newstaff456',
        newPassword: 'newstaff789',
      });

    expect(changeOwnPasswordResponse.status).toBe(200);
    expect(changeOwnPasswordResponse.body.data.account).toMatchObject({
      username: 'new.staff',
      name: 'Updated Staff',
    });

    const changedPasswordCookie = getCookieHeader(changeOwnPasswordResponse);
    const changedPasswordCsrfToken = getCookieValue(changeOwnPasswordResponse, CSRF_COOKIE_NAME);

    const oldPasswordLoginResponse = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'new.staff', password: 'newstaff456' });

    expect(oldPasswordLoginResponse.status).toBe(401);
    expect(oldPasswordLoginResponse.body.error).toMatchObject({
      code: 'invalid_credentials',
    });

    const reloginResponse = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'new.staff', password: 'newstaff789' });

    expect(reloginResponse.status).toBe(200);

    const deleteResponse = await request(app)
      .delete('/api/v4/auth/accounts/new.staff')
      .set('Cookie', cookie)
      .set(CSRF_HEADER_NAME, csrfToken);

    expect(deleteResponse.status).toBe(200);
    expect(deleteResponse.body.data.accounts).toHaveLength(2);

    const logoutResponse = await request(app)
      .post('/api/v4/auth/logout')
      .set('Cookie', changedPasswordCookie)
      .set(CSRF_HEADER_NAME, changedPasswordCsrfToken);

    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.body).toEqual({
      ok: true,
      data: {},
    });

    const postLogoutSessionResponse = await request(app)
      .get('/api/v4/auth/session')
      .set('Cookie', changedPasswordCookie);

    expect(postLogoutSessionResponse.status).toBe(200);
    expect(postLogoutSessionResponse.body).toEqual({
      ok: true,
      data: {
        user: null,
        expiresAt: null,
        // admin-area-upgrade B6 (design 4.6): session answer luon kem cap viewAs/viewAsBy.
        viewAs: null,
        viewAsBy: null,
      },
    });
  });

  it('rejects unauthenticated access, invalid credentials, and invalid account payloads', async () => {
    const authStore = createAuthStore([
      createAccount({
        username: 'admin',
        password: 'admin123',
        role: ADMIN_ROLE,
        name: 'Admin User',
      }),
    ]);
    const app = buildV4App({
      modules: [authModule],
      persistence: {
        mode: 'sqlite-dual-write',
        sourceKind: 'dual-write',
        authStore,
        dispose: async () => {},
      },
    });

    const unauthenticatedResponse = await request(app).get('/api/v4/auth/accounts');
    expect(unauthenticatedResponse.status).toBe(401);
    expect(unauthenticatedResponse.body.error).toMatchObject({
      code: 'auth_required',
    });

    const invalidLoginResponse = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'admin', password: 'wrong-password' });

    expect(invalidLoginResponse.status).toBe(401);
    expect(invalidLoginResponse.body.error).toMatchObject({
      code: 'invalid_credentials',
    });

    const loginResponse = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'admin', password: 'admin123' });
    const cookie = getCookieHeader(loginResponse);
    const csrfToken = getCookieValue(loginResponse, CSRF_COOKIE_NAME);

    const invalidCreateResponse = await request(app)
      .post('/api/v4/auth/accounts')
      .set('Cookie', cookie)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({
        username: 'too-short',
        password: '123',
      });

    expect(invalidCreateResponse.status).toBe(400);
    expect(invalidCreateResponse.body.error).toMatchObject({
      code: 'validation_error',
    });

    const invalidSetPasswordResponse = await request(app)
      .post('/api/v4/auth/accounts/admin/password')
      .set('Cookie', cookie)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({
        password: '123',
      });

    expect(invalidSetPasswordResponse.status).toBe(400);
    expect(invalidSetPasswordResponse.body.error).toMatchObject({
      code: 'validation_error',
    });
  });

  it('forbids non-admin account management, enforces self-change boundaries, and blocks the last admin delete/demotion', async () => {
    const authStore = createAuthStore([
      createAccount({
        username: 'admin',
        password: 'admin123',
        role: ADMIN_ROLE,
        name: 'Admin User',
      }),
      createAccount({
        username: 'staff',
        password: 'staff123',
        role: DEFAULT_ROLE,
        name: 'Staff User',
      }),
    ]);
    const app = buildV4App({
      modules: [authModule],
      persistence: {
        mode: 'sqlite-dual-write',
        sourceKind: 'dual-write',
        authStore,
        dispose: async () => {},
      },
    });

    const staffLoginResponse = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    const staffCookie = getCookieHeader(staffLoginResponse);
    const staffCsrfToken = getCookieValue(staffLoginResponse, CSRF_COOKIE_NAME);

    const forbiddenResponse = await request(app)
      .get('/api/v4/auth/accounts')
      .set('Cookie', staffCookie);

    expect(forbiddenResponse.status).toBe(403);
    expect(forbiddenResponse.body.error).toMatchObject({
      code: 'forbidden',
    });

    const forbiddenPasswordResetResponse = await request(app)
      .post('/api/v4/auth/accounts/admin/password')
      .set('Cookie', staffCookie)
      .set(CSRF_HEADER_NAME, staffCsrfToken)
      .send({
        password: 'admin456',
      });

    expect(forbiddenPasswordResetResponse.status).toBe(403);
    expect(forbiddenPasswordResetResponse.body.error).toMatchObject({
      code: 'forbidden',
    });

    const forbiddenDeleteResponse = await request(app)
      .delete('/api/v4/auth/accounts/admin')
      .set('Cookie', staffCookie)
      .set(CSRF_HEADER_NAME, staffCsrfToken);

    expect(forbiddenDeleteResponse.status).toBe(403);
    expect(forbiddenDeleteResponse.body.error).toMatchObject({
      code: 'forbidden',
    });

    const forbiddenOwnPasswordResponse = await request(app)
      .post('/api/v4/auth/password/change')
      .set('Cookie', staffCookie)
      .set(CSRF_HEADER_NAME, staffCsrfToken)
      .send({
        username: 'admin',
        currentPassword: 'staff123',
        newPassword: 'admin456',
      });

    expect(forbiddenOwnPasswordResponse.status).toBe(403);
    expect(forbiddenOwnPasswordResponse.body.error).toMatchObject({
      code: 'forbidden',
    });

    const adminLoginResponse = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'admin', password: 'admin123' });
    const adminCookie = getCookieHeader(adminLoginResponse);
    const adminCsrfToken = getCookieValue(adminLoginResponse, CSRF_COOKIE_NAME);

    const lastAdminResponse = await request(app)
      .patch('/api/v4/auth/accounts/admin')
      .set('Cookie', adminCookie)
      .set(CSRF_HEADER_NAME, adminCsrfToken)
      .send({ role: DEFAULT_ROLE });

    expect(lastAdminResponse.status).toBe(409);
    expect(lastAdminResponse.body.error).toMatchObject({
      code: 'last_admin',
      message: 'Phải còn ít nhất một tài khoản đang dùng có quyền quản lý tài khoản.',
    });

    const lastAdminDeleteResponse = await request(app)
      .delete('/api/v4/auth/accounts/admin')
      .set('Cookie', adminCookie)
      .set(CSRF_HEADER_NAME, adminCsrfToken);

    expect(lastAdminDeleteResponse.status).toBe(409);
    expect(lastAdminDeleteResponse.body.error).toMatchObject({
      code: 'last_admin',
      message: 'Phải còn ít nhất một tài khoản đang dùng có quyền quản lý tài khoản.',
    });

    const wrongCurrentPasswordResponse = await request(app)
      .post('/api/v4/auth/password/change')
      .set('Cookie', staffCookie)
      .set(CSRF_HEADER_NAME, staffCsrfToken)
      .send({
        username: 'staff',
        currentPassword: 'wrong-password',
        newPassword: 'staff456',
      });

    expect(wrongCurrentPasswordResponse.status).toBe(401);
    expect(wrongCurrentPasswordResponse.body.error).toMatchObject({
      code: 'invalid_credentials',
    });
  });

  it('rejects cookie-authenticated mutations when the csrf token is missing', async () => {
    const authStore = createAuthStore([
      createAccount({
        username: 'admin',
        password: 'admin123',
        role: ADMIN_ROLE,
        name: 'Admin User',
      }),
    ]);
    const app = buildV4App({
      modules: [authModule],
      persistence: {
        mode: 'sqlite-dual-write',
        sourceKind: 'dual-write',
        authStore,
        dispose: async () => {},
      },
    });

    const loginResponse = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'admin', password: 'admin123' });
    const cookie = getCookieHeader(loginResponse);

    const response = await request(app)
      .post('/api/v4/auth/logout')
      .set('Cookie', cookie);

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: 'csrf_invalid',
    });
  });
});

describe('server-v4 auth routes — admin-area-upgrade A3 (quyền và guard tài khoản)', () => {
  function buildAppWith(accounts) {
    const authStore = createAuthStore(accounts);
    return buildV4App({
      modules: [authModule],
      persistence: {
        mode: 'sqlite-dual-write',
        sourceKind: 'dual-write',
        authStore,
        dispose: async () => {},
      },
    });
  }

  async function login(app, username, password) {
    const response = await request(app).post('/api/v4/auth/login').send({ username, password });
    return {
      status: response.status,
      cookie: getCookieHeader(response),
      csrfToken: getCookieValue(response, CSRF_COOKIE_NAME),
    };
  }

  it('P1: staff có accountManage đọc được danh sách tài khoản', async () => {
    const app = buildAppWith([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE, name: 'Admin' }),
      createAccount({
        username: 'staffmgr',
        password: 'staff123',
        role: DEFAULT_ROLE,
        name: 'Staff Manager',
        permissions: { accountManage: true },
      }),
    ]);

    const session = await login(app, 'staffmgr', 'staff123');
    expect(session.status).toBe(200);

    const response = await request(app).get('/api/v4/auth/accounts').set('Cookie', session.cookie);
    expect(response.status).toBe(200);
    expect(response.body.data.accounts.length).toBeGreaterThan(0);
  });

  it('P1: admin mất accountManage bị chặn với câu thông báo của P1', async () => {
    const app = buildAppWith([
      createAccount({
        username: 'admin',
        password: 'admin123',
        role: ADMIN_ROLE,
        name: 'Admin',
        permissions: { accountManage: false },
      }),
      createAccount({
        username: 'holder',
        password: 'holder123',
        role: DEFAULT_ROLE,
        name: 'Holder',
        permissions: { accountManage: true },
      }),
    ]);

    const session = await login(app, 'admin', 'admin123');
    expect(session.status).toBe(200);

    const response = await request(app).get('/api/v4/auth/accounts').set('Cookie', session.cookie);
    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: 'forbidden',
      message: 'Tài khoản hiện chưa được cấp quyền quản lý tài khoản.',
    });
  });

  it('G1: sửa quyền bỏ accountManage của holder duy nhất bị chặn; có holder thứ hai thì được', async () => {
    const onlyHolderApp = buildAppWith([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE, name: 'Admin' }),
    ]);
    const onlySession = await login(onlyHolderApp, 'admin', 'admin123');

    const stripResponse = await request(onlyHolderApp)
      .patch('/api/v4/auth/accounts/admin')
      .set('Cookie', onlySession.cookie)
      .set(CSRF_HEADER_NAME, onlySession.csrfToken)
      .send({ permissions: { accountManage: false } });

    expect(stripResponse.status).toBe(409);
    expect(stripResponse.body.error).toMatchObject({
      code: 'last_admin',
      message: 'Phải còn ít nhất một tài khoản đang dùng có quyền quản lý tài khoản.',
    });

    const twoHolderApp = buildAppWith([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE, name: 'Admin' }),
      createAccount({
        username: 'second',
        password: 'second123',
        role: DEFAULT_ROLE,
        name: 'Second Holder',
        permissions: { accountManage: true },
      }),
    ]);
    const session = await login(twoHolderApp, 'admin', 'admin123');

    const okResponse = await request(twoHolderApp)
      .patch('/api/v4/auth/accounts/second')
      .set('Cookie', session.cookie)
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .send({ permissions: { accountManage: false } });

    expect(okResponse.status).toBe(200);
    expect(okResponse.body.data.account.permissions.accountManage).toBe(false);
  });

  it('G2: không tự xóa tài khoản của chính mình kể cả khi còn holder khác', async () => {
    const app = buildAppWith([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE, name: 'Admin' }),
      createAccount({
        username: 'second',
        password: 'second123',
        role: DEFAULT_ROLE,
        name: 'Second Holder',
        permissions: { accountManage: true },
      }),
    ]);
    const session = await login(app, 'second', 'second123');

    const response = await request(app)
      .delete('/api/v4/auth/accounts/second')
      .set('Cookie', session.cookie)
      .set(CSRF_HEADER_NAME, session.csrfToken);

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'self_forbidden',
      message: 'Bạn không tự khóa hay xóa tài khoản của chính mình được.',
    });
  });

  it('G3: đổi vai trò staff sang manager thì quyền về đúng mẫu manager', async () => {
    const app = buildAppWith([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE, name: 'Admin' }),
      createAccount({
        username: 'staff',
        password: 'staff123',
        role: DEFAULT_ROLE,
        name: 'Staff',
        permissions: { importUpload: true },
      }),
    ]);
    const session = await login(app, 'admin', 'admin123');

    const response = await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', session.cookie)
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .send({ role: 'manager' });

    expect(response.status).toBe(200);
    expect(response.body.data.account.role).toBe('manager');
    expect(response.body.data.account.permissions).toEqual(getPermissionTemplate('manager'));
  });

  it('G1: đổi vai trò của holder duy nhất sang staff (mất accountManage theo mẫu) bị chặn 409', async () => {
    const app = buildAppWith([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE, name: 'Admin' }),
    ]);
    const session = await login(app, 'admin', 'admin123');

    const response = await request(app)
      .patch('/api/v4/auth/accounts/admin')
      .set('Cookie', session.cookie)
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .send({ role: 'staff' });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'last_admin',
      message: 'Phải còn ít nhất một tài khoản đang dùng có quyền quản lý tài khoản.',
    });
  });
});

function createAuthStore(initialAccounts) {
  let accounts = clone(initialAccounts);
  const sessions = new Map();
  let sessionCounter = 0;

  return {
    async listAccounts() {
      return clone(accounts);
    },
    async saveAccounts(nextAccounts) {
      accounts = clone(nextAccounts);
    },
    async readSession(token) {
      return clone(sessions.get(token) ?? null);
    },
    async createSession(username) {
      const session = {
        token: `session-${++sessionCounter}`,
        username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
      };
      sessions.set(session.token, session);
      return clone(session);
    },
    async deleteSession(token) {
      sessions.delete(token);
    },
    async deleteSessionsForUser(username) {
      for (const [token, session] of sessions.entries()) {
        if (session.username === username) {
          sessions.delete(token);
        }
      }
    },
  };
}

function createAccount({ username, password, role, name, permissions }) {
  return {
    username,
    passwordHash: bcrypt.hashSync(password, 10),
    role,
    name,
    permissions: permissions ? { ...getPermissionTemplate(role), ...permissions } : getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: '2026-03-13T00:00:00.000Z',
  };
}

function getCookieHeader(response) {
  return [
    getCookiePair(response, SESSION_COOKIE_NAME),
    getCookiePair(response, CSRF_COOKIE_NAME),
  ].join('; ');
}

function getCookieValue(response, name) {
  return getCookiePair(response, name).slice(name.length + 1);
}

function getCookiePair(response, name) {
  const cookie = response.headers['set-cookie']?.find((entry) => entry.startsWith(`${name}=`));
  expect(cookie).toBeTruthy();
  return cookie.split(';', 1)[0];
}

function clone(value) {
  return value === null ? null : JSON.parse(JSON.stringify(value));
}
