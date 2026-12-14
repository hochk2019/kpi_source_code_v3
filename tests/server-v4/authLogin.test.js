import bcrypt from 'bcryptjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { ADMIN_ROLE, DEFAULT_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildV4App } from '../../server-v4/src/index.ts';
import { authModule } from '../../server-v4/src/modules/auth/auth.module.ts';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME, SESSION_COOKIE_NAME } from '../../server-v4/src/modules/auth/authShared.ts';

// admin-area-upgrade A5 (design 4.3): luồng đăng nhập — khóa tạm sau 10 lần sai,
// nhiều máy cùng lúc, sự kiện hệ thống. Fake store triển khai đủ các thành viên
// tùy chọn của design 4.2 với ngữ nghĩa y hệt PostgresAuthStore.
const T0 = new Date('2026-03-15T10:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('server-v4 auth login (design 4.3)', () => {
  it('tên đăng nhập không tồn tại → 401 và câu thông báo mới, sự kiện login.failed actor null', async () => {
    const { app, events } = buildLoginApp();

    const response = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'khong.co', password: 'whatever123' });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: 'invalid_credentials',
      message: 'Sai tên đăng nhập hoặc mật khẩu.',
    });

    const failed = events.filter((entry) => entry.action === 'login.failed');
    expect(failed).toHaveLength(1);
    expect(failed[0].area).toBe('auth');
    expect(failed[0].actor ?? null).toBeNull();
    expect(failed[0].payload).toEqual({ username: 'khong.co' });
  });

  it('lần sai đầu tiên → 401 kèm "Còn 9 lần thử, sau đó tài khoản tạm khóa 5 phút."', async () => {
    const { app } = buildLoginApp();

    const response = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'sai-mat-khau' });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: 'invalid_credentials',
      message: 'Sai tên đăng nhập hoặc mật khẩu. Còn 9 lần thử, sau đó tài khoản tạm khóa 5 phút.',
    });
  });

  it('lần sai thứ 9 → thông báo "Còn 1 lần thử"', async () => {
    const { app } = buildLoginApp();

    let response;
    for (let count = 0; count < 9; count += 1) {
      response = await request(app)
        .post('/api/v4/auth/login')
        .send({ username: 'staff', password: 'sai-mat-khau' });
    }

    expect(response.status).toBe(401);
    expect(response.body.error.message).toContain('Còn 1 lần thử');
  });

  it('lần sai thứ 10 → 429 login_locked "Thử lại sau 5 phút.", có retryAfterSeconds, sự kiện login.locked', async () => {
    const { app, events } = buildLoginApp();

    let response;
    for (let count = 0; count < 10; count += 1) {
      response = await request(app)
        .post('/api/v4/auth/login')
        .send({ username: 'staff', password: 'sai-mat-khau' });
    }

    expect(response.status).toBe(429);
    expect(response.body.error).toMatchObject({
      code: 'login_locked',
      message: 'Tài khoản tạm khóa vì nhập sai mật khẩu 10 lần. Thử lại sau 5 phút.',
    });
    expect(response.body.error.retryAfterSeconds).toBe(300);

    const locked = events.filter((entry) => entry.action === 'login.locked');
    expect(locked).toHaveLength(1);
    expect(locked[0].area).toBe('auth');
  });

  it('đúng mật khẩu 2 phút sau khi khóa vẫn 429 "Thử lại sau 3 phút."', async () => {
    const { app } = buildLoginApp();
    await lockAccount(app, 'staff');

    vi.setSystemTime(new Date(T0.getTime() + 2 * 60 * 1000));
    const response = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });

    expect(response.status).toBe(429);
    expect(response.body.error.message).toBe(
      'Tài khoản tạm khóa vì nhập sai mật khẩu 10 lần. Thử lại sau 3 phút.',
    );
  });

  it('đúng mật khẩu sau 5 phút 1 giây → 200 và bộ đếm về 0', async () => {
    const { app, store } = buildLoginApp();
    await lockAccount(app, 'staff');

    vi.setSystemTime(new Date(T0.getTime() + 5 * 60 * 1000 + 1000));
    const response = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });

    expect(response.status).toBe(200);
    expect(store.snapshot('staff').failedCount).toBe(0);
  });

  it('3 lần sai, đăng nhập đúng, rồi sai 1 lần → thông báo "Còn 9 lần thử"', async () => {
    const { app } = buildLoginApp();

    for (let count = 0; count < 3; count += 1) {
      await request(app)
        .post('/api/v4/auth/login')
        .send({ username: 'staff', password: 'sai-mat-khau' });
    }
    const okResponse = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    expect(okResponse.status).toBe(200);

    const response = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'sai-mat-khau' });

    expect(response.status).toBe(401);
    expect(response.body.error.message).toContain('Còn 9 lần thử');
  });

  it('tài khoản bị khóa (locked) → 403 account_locked và sự kiện login.failed', async () => {
    const { app, store, events } = buildLoginApp();
    store.setStatus('staff', 'locked');

    const response = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: 'account_locked',
      message: 'Tài khoản đã bị khóa. Liên hệ quản trị viên.',
    });
    expect(events.some((entry) => entry.action === 'login.failed')).toBe(true);
  });

  it('đăng nhập hai lần cùng tài khoản → hai token khác nhau và cả hai còn dùng được', async () => {
    const { app } = buildLoginApp();

    const first = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    const second = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    const firstToken = cookieValue(first, SESSION_COOKIE_NAME);
    const secondToken = cookieValue(second, SESSION_COOKIE_NAME);
    expect(firstToken).toBeTruthy();
    expect(secondToken).toBeTruthy();
    expect(firstToken).not.toBe(secondToken);

    for (const token of [firstToken, secondToken]) {
      const sessionResponse = await request(app)
        .get('/api/v4/auth/session')
        .set('Cookie', `${SESSION_COOKIE_NAME}=${token}`);
      expect(sessionResponse.status).toBe(200);
      expect(sessionResponse.body.data.user?.username).toBe('staff');
    }
  });

  it('đăng nhập đúng ghi sự kiện login.ok với actor là tài khoản', async () => {
    const { app, events } = buildLoginApp();

    await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });

    const ok = events.filter((entry) => entry.action === 'login.ok');
    expect(ok).toHaveLength(1);
    expect(ok[0].actor).toBe('staff');
  });

  it('đăng xuất ghi sự kiện auth/logout', async () => {
    const { app, events } = buildLoginApp();

    const login = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    const token = cookieValue(login, SESSION_COOKIE_NAME);
    const csrf = cookieValue(login, CSRF_COOKIE_NAME);

    const logoutResponse = await request(app)
      .post('/api/v4/auth/logout')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`)
      .set(CSRF_HEADER_NAME, csrf);

    expect(logoutResponse.status).toBe(200);
    const logout = events.filter((entry) => entry.action === 'logout');
    expect(logout).toHaveLength(1);
    expect(logout[0].area).toBe('auth');
    expect(logout[0].actor).toBe('staff');
  });

  it('store không có recordLoginFailure → sai mật khẩu luôn 401 câu trơn, không khóa', async () => {
    const { app } = buildLoginApp({ optionalMembers: false });

    for (let count = 0; count < 12; count += 1) {
      const response = await request(app)
        .post('/api/v4/auth/login')
        .send({ username: 'staff', password: 'sai-mat-khau' });
      expect(response.status).toBe(401);
      expect(response.body.error).toMatchObject({
        code: 'invalid_credentials',
        message: 'Sai tên đăng nhập hoặc mật khẩu.',
      });
    }
  });
});

async function lockAccount(app, username) {
  for (let count = 0; count < 10; count += 1) {
    await request(app)
      .post('/api/v4/auth/login')
      .send({ username, password: 'sai-mat-khau' });
  }
}

function buildLoginApp({ optionalMembers = true } = {}) {
  const events = [];
  const store = createFullStore([
    createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE }),
    createAccount({ username: 'staff', password: 'staff123', role: DEFAULT_ROLE }),
  ], { optionalMembers });
  const app = buildV4App({
    modules: [authModule],
    persistence: {
      mode: 'sqlite-dual-write',
      sourceKind: 'dual-write',
      authStore: store,
      dispose: async () => {},
    },
    systemEvents: {
      record: async (event) => {
        events.push(event);
      },
    },
  });
  return { app, store, events };
}

function createFullStore(initialAccounts, { optionalMembers = true } = {}) {
  let accounts = initialAccounts.map((entry) => ({
    ...entry,
    status: entry.status ?? 'active',
    mustChangePassword: entry.mustChangePassword ?? false,
    lastLoginAt: null,
    lockedUntil: null,
    createdAt: null,
    failedCount: 0,
  }));
  const sessions = new Map();
  let sessionCounter = 0;

  const base = {
    async listAccounts() {
      return clone(accounts.filter((entry) => entry.status === 'active').map(stripAdminFields));
    },
    async saveAccounts(nextAccounts) {
      const incoming = new Map(nextAccounts.map((entry) => [entry.username, entry]));
      accounts = accounts.map((entry) => {
        const next = incoming.get(entry.username);
        return next ? { ...entry, ...stripAdminFields(next), status: entry.status } : entry;
      });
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
    // tiện ích riêng của test
    snapshot(username) {
      return clone(accounts.find((entry) => entry.username === username) ?? null);
    },
    setStatus(username, status) {
      const account = accounts.find((entry) => entry.username === username);
      if (account) {
        account.status = status;
      }
    },
    sessionsOf(username) {
      return [...sessions.values()].filter((entry) => entry.username === username).length;
    },
  };

  if (!optionalMembers) {
    return base;
  }

  return {
    ...base,
    async listAllAccounts() {
      return clone(accounts);
    },
    async setAccountStatus(username, status) {
      base.setStatus(username, status);
    },
    async setMustChangePassword(username, value) {
      const account = accounts.find((entry) => entry.username === username);
      if (account) {
        account.mustChangePassword = value === true;
      }
    },
    async recordLoginSuccess(username, at) {
      const account = accounts.find((entry) => entry.username === username);
      if (account) {
        account.lastLoginAt = at.toISOString();
        account.failedCount = 0;
        account.lockedUntil = null;
      }
    },
    async recordLoginFailure(username, at) {
      const account = accounts.find((entry) => entry.username === username);
      if (!account) {
        return { failedCount: 0, lockedUntil: null };
      }
      account.failedCount += 1;
      if (account.failedCount >= 10) {
        const count = account.failedCount;
        account.lockedUntil = new Date(at.getTime() + 5 * 60 * 1000).toISOString();
        account.failedCount = 0;
        return { failedCount: count, lockedUntil: new Date(account.lockedUntil) };
      }
      return { failedCount: account.failedCount, lockedUntil: null };
    },
    async listSessions() {
      return [...sessions.values()].filter((entry) => entry.expiresAt > Date.now()).map(clone);
    },
    async touchSessions() {},
  };
}

function stripAdminFields(account) {
  const {
    status: _status,
    mustChangePassword: _mustChangePassword,
    lastLoginAt: _lastLoginAt,
    lockedUntil: _lockedUntil,
    createdAt: _createdAt,
    failedCount: _failedCount,
    ...base
  } = account;
  return base;
}

function createAccount({ username, password, role, name, status, mustChangePassword }) {
  return {
    username,
    passwordHash: bcrypt.hashSync(password, 10),
    role,
    name: name ?? username,
    permissions: getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: '2026-03-13T00:00:00.000Z',
    status,
    mustChangePassword,
  };
}

function cookieValue(response, name) {
  const cookie = response.headers['set-cookie']?.find((entry) => entry.startsWith(`${name}=`));
  return cookie ? cookie.split(';', 1)[0].slice(name.length + 1) : '';
}

function clone(value) {
  return value === null || value === undefined ? value : JSON.parse(JSON.stringify(value));
}
