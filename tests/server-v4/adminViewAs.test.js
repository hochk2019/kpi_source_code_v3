import express from 'express';
import { describe, expect, it } from 'vitest';
import request from 'supertest';

import { getSessionTokenFromRequest } from '../../server-v4/src/modules/auth/authShared.ts';

// admin-area-upgrade B6 (design 4.6): view-as tren server.
// Vong 1: getSessionTokenFromRequest uu tien kpi_view_as khi cookie co mat va khong rong.

function reqWithCookies(cookieHeader) {
  return { headers: { cookie: cookieHeader } };
}

describe('B6 vong 1 — getSessionTokenFromRequest precedence (design 4.6)', () => {
  it('request voi chi kpi_session=A → token A', () => {
    expect(getSessionTokenFromRequest(reqWithCookies('kpi_session=A'))).toBe('A');
  });

  it('request voi kpi_session=A; kpi_view_as=B → token B', () => {
    expect(getSessionTokenFromRequest(reqWithCookies('kpi_session=A; kpi_view_as=B'))).toBe('B');
  });

  it('kpi_view_as rong → token A', () => {
    expect(getSessionTokenFromRequest(reqWithCookies('kpi_session=A; kpi_view_as='))).toBe('A');
  });
});

// Vong 2: POST /api/v4/admin/view-as — guard quyen, 409/404, session 30 phut, event.

import { adminModule } from '../../server-v4/src/modules/admin/admin.module.ts';
import { buildAdminRouter } from '../../server-v4/src/modules/admin/adminRoutes.ts';

function createPoolStub() {
  return {
    async query() {
      return { rows: [] };
    },
  };
}

function createEventsStub() {
  const recorded = [];
  return {
    recorded,
    async record(event) {
      recorded.push(event);
    },
  };
}

// Store gia in-memory: accounts theo status, sessions co viewAsBy/expiresAt that.
function createAuthStoreStub({ accounts = [], sessions = [] } = {}) {
  const state = { sessions: [...sessions] };
  return {
    state,
    async readSession(token) {
      return state.sessions.find((entry) => entry.token === token) ?? null;
    },
    async createSession(username, meta = {}) {
      const now = Date.now();
      const session = {
        token: `tok-${username}-${state.sessions.length}`,
        username,
        createdAt: now,
        expiresAt: now + (meta.ttlMs ?? 7 * 24 * 60 * 60 * 1000),
        viewAsBy: meta.viewAsBy ?? null,
      };
      state.sessions.push(session);
      return session;
    },
    async deleteSession(token) {
      const index = state.sessions.findIndex((entry) => entry.token === token);
      if (index >= 0) {
        state.sessions.splice(index, 1);
      }
    },
    async deleteSessionsForUser() {},
    async listAccounts() {
      return accounts.filter((account) => (account.status ?? 'active') === 'active');
    },
    async listAllAccounts() {
      return accounts;
    },
  };
}

const HOLDER = {
  username: 'anh.holder',
  name: 'Anh Holder',
  role: 'admin',
  status: 'active',
  permissions: { accountManage: true },
};

const TARGET = {
  username: 'ha.dt',
  name: 'Hà ĐT',
  role: 'staff',
  status: 'active',
  permissions: {},
};

const NON_HOLDER = {
  username: 'be.thuong',
  name: 'Bé Thường',
  role: 'staff',
  status: 'active',
  permissions: {},
};

const LOCKED = { ...TARGET, username: 'bi.khoa', status: 'locked' };
const DELETED = { ...TARGET, username: 'da.xoa', status: 'deleted' };

function buildViewAsApp({ authStore, events } = {}) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v4/admin',
    buildAdminRouter(adminModule, {
      pool: createPoolStub(),
      authStore: authStore ?? createAuthStoreStub(),
      events,
    }),
  );
  return app;
}

function holderSessionSetup() {
  const authStore = createAuthStoreStub({
    accounts: [HOLDER, TARGET, NON_HOLDER, LOCKED, DELETED],
    sessions: [
      { token: 'holder-token', username: 'anh.holder', createdAt: Date.now(), expiresAt: Date.now() + 3600e3 },
      { token: 'nonholder-token', username: 'be.thuong', createdAt: Date.now(), expiresAt: Date.now() + 3600e3 },
    ],
  });
  const events = createEventsStub();
  const app = buildViewAsApp({ authStore, events });
  return { app, authStore, events };
}

describe('B6 vong 2 — POST /admin/view-as (design 4.6)', () => {
  it('tai khoan khong co quyen accountManage → 403', async () => {
    const { app } = holderSessionSetup();
    const res = await request(app)
      .post('/api/v4/admin/view-as')
      .set('Cookie', 'kpi_session=nonholder-token')
      .send({ username: 'ha.dt' });
    expect(res.status).toBe(403);
  });

  it('target la chinh minh → 409 self_forbidden', async () => {
    const { app } = holderSessionSetup();
    const res = await request(app)
      .post('/api/v4/admin/view-as')
      .set('Cookie', 'kpi_session=holder-token')
      .send({ username: 'anh.holder' });
    expect(res.status).toBe(409);
    expect(res.body?.error?.code).toBe('self_forbidden');
  });

  it('target bi khoa → 404 not_found', async () => {
    const { app } = holderSessionSetup();
    const res = await request(app)
      .post('/api/v4/admin/view-as')
      .set('Cookie', 'kpi_session=holder-token')
      .send({ username: 'bi.khoa' });
    expect(res.status).toBe(404);
    expect(res.body?.error?.code).toBe('not_found');
  });

  it('target da xoa → 404 not_found', async () => {
    const { app } = holderSessionSetup();
    const res = await request(app)
      .post('/api/v4/admin/view-as')
      .set('Cookie', 'kpi_session=holder-token')
      .send({ username: 'da.xoa' });
    expect(res.status).toBe(404);
    expect(res.body?.error?.code).toBe('not_found');
  });

  it('holder → target ha.dt: 200, cookie kpi_view_as, session 30 phut co viewAsBy, event view_as.start', async () => {
    const { app, authStore, events } = holderSessionSetup();
    const before = Date.now();
    const res = await request(app)
      .post('/api/v4/admin/view-as')
      .set('Cookie', 'kpi_session=holder-token')
      .send({ username: 'ha.dt' });
    expect(res.status).toBe(200);

    const setCookie = (res.headers['set-cookie'] ?? []).join(';');
    expect(setCookie).toContain('kpi_view_as=');

    const session = authStore.state.sessions.find((entry) => entry.username === 'ha.dt');
    expect(session).toBeTruthy();
    expect(session.viewAsBy).toBe('anh.holder');
    const ttl = session.expiresAt - before;
    expect(ttl).toBeGreaterThan(29 * 60 * 1000);
    expect(ttl).toBeLessThanOrEqual(30 * 60 * 1000 + 1000);

    const start = events.recorded.find((event) => event.action === 'view_as.start');
    expect(start).toBeTruthy();
    expect(start.actor).toBe('anh.holder');
    expect(start.area).toBe('account');
    expect(start.summary).toBe('Xem thử với quyền của ha.dt');
  });

  it('da co cookie kpi_view_as → 409 view_as_active', async () => {
    const { app } = holderSessionSetup();
    const res = await request(app)
      .post('/api/v4/admin/view-as')
      .set('Cookie', 'kpi_session=holder-token; kpi_view_as=some-view-token')
      .send({ username: 'ha.dt' });
    expect(res.status).toBe(409);
    expect(res.body?.error?.code).toBe('view_as_active');
  });
});

// Vong 3: POST /admin/view-as/stop — luon 200, xoa session, xoa cookie, event view_as.stop.

describe('B6 vong 3 — POST /admin/view-as/stop (design 4.6)', () => {
  it('stop xoa session xem-thu, xoa cookie, event view_as.stop actor = view_as_by, luon 200', async () => {
    const authStore = createAuthStoreStub({
      accounts: [HOLDER, TARGET],
      sessions: [
        { token: 'holder-token', username: 'anh.holder', createdAt: Date.now(), expiresAt: Date.now() + 3600e3 },
        {
          token: 'view-token',
          username: 'ha.dt',
          createdAt: Date.now(),
          expiresAt: Date.now() + 1800e3,
          viewAsBy: 'anh.holder',
        },
      ],
    });
    const events = createEventsStub();
    const app = buildViewAsApp({ authStore, events });

    const res = await request(app)
      .post('/api/v4/admin/view-as/stop')
      .set('Cookie', 'kpi_session=holder-token; kpi_view_as=view-token')
      .send({});
    expect(res.status).toBe(200);

    expect(authStore.state.sessions.find((entry) => entry.token === 'view-token')).toBeUndefined();
    expect(authStore.state.sessions.find((entry) => entry.token === 'holder-token')).toBeTruthy();

    const setCookie = (res.headers['set-cookie'] ?? []).join(';');
    expect(setCookie).toContain('kpi_view_as=;');

    const stop = events.recorded.find((event) => event.action === 'view_as.stop');
    expect(stop).toBeTruthy();
    expect(stop.actor).toBe('anh.holder');
    expect(stop.area).toBe('account');
    expect(stop.summary).toBe('Thoát xem thử quyền của ha.dt');
  });

  it('stop khi khong co cookie kpi_view_as van tra 200', async () => {
    const { app } = holderSessionSetup();
    const res = await request(app)
      .post('/api/v4/admin/view-as/stop')
      .set('Cookie', 'kpi_session=holder-token')
      .send({});
    expect(res.status).toBe(200);
    expect(res.body?.ok).toBe(true);
  });
});

// Vong 4: viewAsWriteGuard — chan moi ghi khi dang xem-thu, ngoai le duy nhat stop.

import { createViewAsWriteGuard } from '../../server-v4/src/modules/admin/viewAsWriteGuard.ts';

const READ_ONLY_SENTENCE =
  'Đang xem thử với quyền của tài khoản khác nên không lưu được. Bấm "Thoát xem thử" để làm việc bình thường.';

function buildGuardApp() {
  const reached = [];
  const app = express();
  app.use(express.json());
  app.use(createViewAsWriteGuard());
  app.post('/api/v4/declarations/bulk', (req, res) => {
    reached.push('bulk');
    res.json({ ok: true });
  });
  app.get('/api/v4/declarations/page', (req, res) => {
    reached.push('page');
    res.json({ ok: true });
  });
  app.post('/api/v4/admin/view-as/stop', (req, res) => {
    reached.push('stop');
    res.json({ ok: true });
  });
  app.post('/api/v4/admin/view-as', (req, res) => {
    reached.push('view-as-start');
    res.json({ ok: true });
  });
  return { app, reached };
}

describe('B6 vong 4 — viewAsWriteGuard (design 4.6)', () => {
  it('dang xem-thu + POST /api/v4/declarations/bulk → 403 view_as_read_only dung cau, handler KHONG chay', async () => {
    const { app, reached } = buildGuardApp();
    const res = await request(app)
      .post('/api/v4/declarations/bulk')
      .set('Cookie', 'kpi_session=s; kpi_view_as=v')
      .send({});
    expect(res.status).toBe(403);
    expect(res.body?.error?.code).toBe('view_as_read_only');
    expect(res.body?.error?.message).toBe(READ_ONLY_SENTENCE);
    expect(reached).toEqual([]);
  });

  it('dang xem-thu + POST /admin/view-as (start) cung bi chan — ngoai le duy nhat la stop', async () => {
    const { app, reached } = buildGuardApp();
    const res = await request(app)
      .post('/api/v4/admin/view-as')
      .set('Cookie', 'kpi_session=s; kpi_view_as=v')
      .send({});
    expect(res.status).toBe(403);
    expect(reached).toEqual([]);
  });

  it('dang xem-thu + POST /admin/view-as/stop → duoc phep di qua', async () => {
    const { app, reached } = buildGuardApp();
    const res = await request(app)
      .post('/api/v4/admin/view-as/stop')
      .set('Cookie', 'kpi_session=s; kpi_view_as=v')
      .send({});
    expect(res.status).toBe(200);
    expect(reached).toEqual(['stop']);
  });

  it('dang xem-thu + GET /api/v4/declarations/page → di qua toi handler', async () => {
    const { app, reached } = buildGuardApp();
    const res = await request(app)
      .get('/api/v4/declarations/page')
      .set('Cookie', 'kpi_session=s; kpi_view_as=v');
    expect(res.status).toBe(200);
    expect(reached).toEqual(['page']);
  });

  it('khong co cookie kpi_view_as + POST → di qua binh thuong', async () => {
    const { app, reached } = buildGuardApp();
    const res = await request(app)
      .post('/api/v4/declarations/bulk')
      .set('Cookie', 'kpi_session=s')
      .send({});
    expect(res.status).toBe(200);
    expect(reached).toEqual(['bulk']);
  });

  it('cookie kpi_view_as rong + POST → di qua binh thuong', async () => {
    const { app, reached } = buildGuardApp();
    const res = await request(app)
      .post('/api/v4/declarations/bulk')
      .set('Cookie', 'kpi_session=s; kpi_view_as=')
      .send({});
    expect(res.status).toBe(200);
    expect(reached).toEqual(['bulk']);
  });
});

// Vong 5: GET /auth/session — viewAs/viewAsBy trong response + don cookie xem-thu cu.

import { buildV4App } from '../../server-v4/src/index.ts';
import { authModule } from '../../server-v4/src/modules/auth/auth.module.ts';

function createSessionAuthStore({ accounts = [], sessions = [] } = {}) {
  const state = { sessions: [...sessions] };
  return {
    state,
    async listAccounts() {
      return accounts.filter((account) => (account.status ?? 'active') === 'active');
    },
    async saveAccounts() {},
    async readSession(token) {
      return state.sessions.find((entry) => entry.token === token) ?? null;
    },
    async createSession(username, meta = {}) {
      const now = Date.now();
      const session = {
        token: `tok-${state.sessions.length}`,
        username,
        createdAt: now,
        expiresAt: now + (meta.ttlMs ?? 3600e3),
        viewAsBy: meta.viewAsBy ?? null,
      };
      state.sessions.push(session);
      return session;
    },
    async deleteSession(token) {
      const index = state.sessions.findIndex((entry) => entry.token === token);
      if (index >= 0) {
        state.sessions.splice(index, 1);
      }
    },
    async deleteSessionsForUser() {},
  };
}

function buildSessionTestApp({ authStore } = {}) {
  return buildV4App({
    modules: [authModule],
    persistence: {
      mode: 'sqlite-dual-write',
      sourceKind: 'dual-write',
      authStore: authStore ?? createSessionAuthStore(),
      dispose: async () => {},
    },
  });
}

function sessionFixtures() {
  const now = Date.now();
  return {
    accounts: [
      { username: 'anh.holder', name: 'Anh Holder', role: 'admin', status: 'active', permissions: { accountManage: true } },
      { username: 'ha.dt', name: 'Hà ĐT', role: 'staff', status: 'active', permissions: {} },
    ],
    sessions: [
      { token: 'real-token', username: 'anh.holder', createdAt: now, expiresAt: now + 3600e3 },
      { token: 'view-token', username: 'ha.dt', createdAt: now, expiresAt: now + 1800e3, viewAsBy: 'anh.holder' },
    ],
  };
}

describe('B6 vong 5 — GET /auth/session viewAs/viewAsBy (design 4.6)', () => {
  it('dang xem-thu: response co viewAs = tai khoan duoc xem, viewAsBy = quan tri vien', async () => {
    const fixtures = sessionFixtures();
    const authStore = createSessionAuthStore(fixtures);
    const app = buildSessionTestApp({ authStore });

    const res = await request(app)
      .get('/api/v4/auth/session')
      .set('Cookie', 'kpi_session=real-token; kpi_view_as=view-token');

    expect(res.status).toBe(200);
    expect(res.body?.data?.user?.username).toBe('ha.dt');
    expect(res.body?.data?.viewAs).toEqual({ username: 'ha.dt', name: 'Hà ĐT' });
    expect(res.body?.data?.viewAsBy).toBe('anh.holder');
  });

  it('phien thuong khong xem-thu: viewAs null, viewAsBy null', async () => {
    const fixtures = sessionFixtures();
    const authStore = createSessionAuthStore(fixtures);
    const app = buildSessionTestApp({ authStore });

    const res = await request(app)
      .get('/api/v4/auth/session')
      .set('Cookie', 'kpi_session=real-token');

    expect(res.status).toBe(200);
    expect(res.body?.data?.user?.username).toBe('anh.holder');
    expect(res.body?.data?.viewAs).toBeNull();
    expect(res.body?.data?.viewAsBy).toBeNull();
  });

  it('cookie kpi_view_as cu (session khong con): xoa cookie do, tra loi cho kpi_session that voi viewAs null', async () => {
    const fixtures = sessionFixtures();
    fixtures.sessions = fixtures.sessions.filter((entry) => entry.token !== 'view-token');
    const authStore = createSessionAuthStore(fixtures);
    const app = buildSessionTestApp({ authStore });

    const res = await request(app)
      .get('/api/v4/auth/session')
      .set('Cookie', 'kpi_session=real-token; kpi_view_as=view-token');

    expect(res.status).toBe(200);
    expect(res.body?.data?.user?.username).toBe('anh.holder');
    expect(res.body?.data?.viewAs).toBeNull();

    const setCookie = (res.headers['set-cookie'] ?? []).join(';');
    expect(setCookie).toContain('kpi_view_as=;');
  });
});

// Vong 6: wiring — viewAsWriteGuard duoc cai trong build-v4-app che do postgres,
// dung thu tu 7.3 (sau csrf, truoc accessTracker); sqlite khong cai.

describe('B6 vong 6 — wiring build-v4-app (design 7.3)', () => {
  async function importBuild() {
    const module = await import('../../server-v4/src/index.ts');
    return module.buildV4App;
  }

  const POSTGRES_INPUT = {
    persistenceMode: 'postgres',
    postgresUrl: 'postgres://kpi:test@127.0.0.1:1/kpi_test',
  };

  it('postgres mode: POST bat ky voi cookie kpi_view_as → 403 view_as_read_only truoc ca routing', async () => {
    const buildV4App = await importBuild();
    const app = buildV4App({ ...POSTGRES_INPUT });

    const res = await request(app)
      .post('/api/v4/admin/accounts')
      .set('Cookie', 'kpi_view_as=some-token')
      .send({});
    expect(res.status).toBe(403);
    expect(res.body?.error?.code).toBe('view_as_read_only');
  });

  it('postgres mode: POST /api/v4/admin/view-as/stop van di qua guard (ngoai le duy nhat)', async () => {
    const buildV4App = await importBuild();
    const app = buildV4App({ ...POSTGRES_INPUT });

    const res = await request(app)
      .post('/api/v4/admin/view-as/stop')
      .set('Cookie', 'kpi_view_as=some-token')
      .send({});
    // guard phai cho qua — response khong phai 403 view_as_read_only
    expect(res.body?.error?.code).not.toBe('view_as_read_only');
  });

  it('sqlite mode: guard khong duoc cai — POST voi kpi_view_as khong bi chan boi guard', async () => {
    const buildV4App = await importBuild();
    const app = buildV4App({
      modules: [authModule],
      persistence: {
        mode: 'sqlite-dual-write',
        sourceKind: 'dual-write',
        dispose: async () => {},
      },
    });

    const res = await request(app)
      .post('/api/v4/admin/accounts')
      .set('Cookie', 'kpi_view_as=some-token')
      .send({});
    expect(res.body?.error?.code).not.toBe('view_as_read_only');
  });
});
