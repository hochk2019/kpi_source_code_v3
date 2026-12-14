import express from 'express';
import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { adminModule } from '../../server-v4/src/modules/admin/admin.module.ts';
import { buildAdminRouter } from '../../server-v4/src/modules/admin/adminRoutes.ts';

// admin-area-upgrade B3 (design 7.4/7.5): GET /api/v4/admin/access, /access/logins,
// DELETE /admin/sessions/:id, PATCH /admin/machines/:ip.
// App test dung buildAdminRouter truc tiep voi pool/authStore gia (mau adminLogRoutes.test.js).

function createPoolStub(handler) {
  const calls = [];
  return {
    calls,
    async query(text, values) {
      calls.push({ text: `${text}`, values });
      if (handler) {
        return handler(`${text}`, values);
      }
      return { rows: [] };
    },
  };
}

function createAuthStoreStub({ accounts = [], sessions = [] } = {}) {
  return {
    async readSession(token) {
      return sessions.find((entry) => entry.token === token) ?? null;
    },
    async deleteSession() {},
    async listAccounts() {
      return accounts;
    },
    async listAllAccounts() {
      return accounts.filter((account) => account.status !== 'deleted');
    },
    async listSessions() {
      return sessions;
    },
  };
}

function buildTestApp({ pool, authStore, events, machineBlockReload } = {}) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v4/admin',
    buildAdminRouter(adminModule, {
      pool: pool ?? createPoolStub(),
      authStore: authStore ?? createAuthStoreStub(),
      events,
      machineBlockReload,
    }),
  );
  return app;
}

const MANAGE_ACCOUNT = {
  username: 'anh.manage',
  name: 'Anh Manage',
  role: 'manager',
  status: 'active',
  permissions: { accountManage: true },
  memberId: null,
  memberName: null,
  teamName: null,
  mustChangePassword: false,
  lastLoginAt: null,
  lockedUntil: null,
};

const AUDIT_ACCOUNT = {
  ...MANAGE_ACCOUNT,
  username: 'anh.audit',
  permissions: { auditView: true },
};

function sessionFor(username, overrides = {}) {
  return {
    token: `tok-${username}`,
    username,
    createdAt: Date.now() - 3_600_000,
    expiresAt: Date.now() + 60_000,
    lastSeenAt: Date.now() - 60_000,
    ip: '192.168.1.15',
    machineName: 'KETOAN-02',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120',
    viewAsBy: null,
    ...overrides,
  };
}

function loginAs(agent, username) {
  return agent.set('Cookie', `kpi_session=tok-${username}`);
}

function machineRow(overrides = {}) {
  return {
    ip: '192.168.1.15',
    machine_name: 'KETOAN-02',
    label: null,
    first_seen_at: new Date(Date.now() - 10 * 24 * 3_600_000),
    last_seen_at: new Date(),
    last_username: 'anh.manage',
    user_agent: 'Mozilla/5.0 Chrome/120',
    blocked: false,
    ...overrides,
  };
}

describe('GET /admin/access — quyen va shape (bang test B3)', () => {
  it('caller chi co auditView bi 403', async () => {
    const authStore = createAuthStoreStub({ accounts: [AUDIT_ACCOUNT], sessions: [sessionFor('anh.audit')] });
    const app = buildTestApp({ authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/access'), 'anh.audit');

    expect(response.status).toBe(403);
  });

  it('caller auditView bi 403 tren /access/logins', async () => {
    const authStore = createAuthStoreStub({ accounts: [AUDIT_ACCOUNT], sessions: [sessionFor('anh.audit')] });
    const app = buildTestApp({ authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/access/logins'), 'anh.audit');

    expect(response.status).toBe(403);
  });

  it('holder duoc 200; session khong lo token, id la 16 ky tu hex; current=true voi phien cua caller', async () => {
    const manageSession = sessionFor('anh.manage');
    const otherSession = sessionFor('anh.manage', {
      token: 'tok-other-machine',
      ip: '192.168.1.21',
      machineName: null,
    });
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [manageSession, otherSession],
    });
    const pool = createPoolStub((text) => {
      if (text.includes('access_machines')) {
        return { rows: [machineRow()] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    const response = await loginAs(request(app).get('/api/v4/admin/access'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(Array.isArray(response.body.sessions)).toBe(true);
    expect(response.body.sessions.length).toBe(2);
    for (const session of response.body.sessions) {
      expect(session.id).toMatch(/^[0-9a-f]{16}$/);
      expect(session.token).toBeUndefined();
      expect(JSON.stringify(session)).not.toContain('tok-');
    }
    const current = response.body.sessions.find((entry) => entry.current === true);
    expect(current).toBeDefined();
    expect(current.ip).toBe('192.168.1.15');
    expect(typeof response.body.summary.sessions).toBe('number');
    expect(response.body.forwarding).toEqual({ ok: expect.any(Boolean) });
  });

  it('machine shape: lastUserName la ten hien thi; khong co last_username → Khach (khong dang nhap)', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const pool = createPoolStub((text) => {
      if (text.includes('access_machines') && text.includes('access_daily')) {
        return {
          rows: [
            machineRow(),
            machineRow({ ip: '192.168.1.30', last_username: null, machine_name: null, label: 'Máy quét' }),
          ],
        };
      }
      if (text.includes('access_machines')) {
        return { rows: [] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    const response = await loginAs(request(app).get('/api/v4/admin/access'), 'anh.manage');

    expect(response.status).toBe(200);
    const machines = response.body.machines;
    expect(Array.isArray(machines)).toBe(true);
    const known = machines.find((entry) => entry.ip === '192.168.1.15');
    expect(known.lastUsername).toBe('anh.manage');
    expect(known.lastUserName).toBe('Anh Manage');
    const guest = machines.find((entry) => entry.ip === '192.168.1.30');
    expect(guest.lastUserName).toBe('Khách (không đăng nhập)');
    expect(guest.label).toBe('Máy quét');
  });
});

describe('forwarding.ok (design 7.5, bang test B3)', () => {
  it('hom nay dung mot ip 127.0.0.1 trong access_daily + hai username co phien hom nay → forwarding.ok false', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [
        sessionFor('anh.manage'),
        sessionFor('anh.khac', { token: 'tok-khac' }),
      ],
    });
    const pool = createPoolStub((text) => {
      if (text.includes('DISTINCT') && text.includes('access_daily')) {
        return { rows: [{ ip: '127.0.0.1' }] };
      }
      if (text.includes('access_machines')) {
        return { rows: [] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    const response = await loginAs(request(app).get('/api/v4/admin/access'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.forwarding.ok).toBe(false);
  });

  it('nhieu ip khac loopback trong ngay → forwarding.ok true', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage'), sessionFor('anh.khac', { token: 'tok-khac' })],
    });
    const pool = createPoolStub((text) => {
      if (text.includes('DISTINCT') && text.includes('access_daily')) {
        return { rows: [{ ip: '192.168.1.15' }, { ip: '192.168.1.21' }] };
      }
      if (text.includes('access_machines')) {
        return { rows: [] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    const response = await loginAs(request(app).get('/api/v4/admin/access'), 'anh.manage');

    expect(response.body.forwarding.ok).toBe(true);
  });

  it('mot ip loopback nhung chi mot username co phien hom nay → forwarding.ok true', async () => {
    const yesterdayMs = Date.now() - 26 * 3_600_000;
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [
        sessionFor('anh.manage'),
        sessionFor('anh.khac', { token: 'tok-khac', lastSeenAt: yesterdayMs }),
      ],
    });
    const pool = createPoolStub((text) => {
      if (text.includes('DISTINCT') && text.includes('access_daily')) {
        return { rows: [{ ip: '127.0.0.1' }] };
      }
      if (text.includes('access_machines')) {
        return { rows: [] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    const response = await loginAs(request(app).get('/api/v4/admin/access'), 'anh.manage');

    expect(response.body.forwarding.ok).toBe(true);
  });
});

describe('GET /admin/access/logins — lich su dang nhap (design 7.4)', () => {
  it('items map action → result; khong lo payload; co machineLabel tu access_machines', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const pool = createPoolStub((text) => {
      if (text.includes('system_events')) {
        return {
          rows: [
            {
              id: 42,
              occurred_at: new Date('2026-12-15T02:00:00Z'),
              actor_username: 'anh.manage',
              subject: 'anh.manage',
              action: 'login.ok',
              ip: '192.168.1.15',
              machine_name: 'KETOAN-02',
              user_agent: 'Mozilla/5.0 Chrome/120',
            },
            {
              id: 41,
              occurred_at: new Date('2026-12-15T01:00:00Z'),
              actor_username: null,
              subject: 'anh.manage',
              action: 'login.failed',
              ip: '192.168.1.21',
              machine_name: null,
              user_agent: 'Mozilla/5.0 Firefox/121',
            },
          ],
        };
      }
      if (text.includes('access_machines') && text.includes('label')) {
        return { rows: [{ ip: '192.168.1.15', label: 'Máy của Lan' }] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    const response = await loginAs(request(app).get('/api/v4/admin/access/logins'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.items).toHaveLength(2);
    const [first, second] = response.body.items;
    expect(first.result).toBe('ok');
    expect(first.username).toBe('anh.manage');
    expect(first.machineLabel).toBe('Máy của Lan');
    expect(first.machineName).toBe('KETOAN-02');
    expect(second.result).toBe('failed');
    expect(second.machineLabel).toBeNull();
    expect(JSON.stringify(response.body)).not.toContain('password');
  });

  it('login.locked → locked, logout → logout', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const pool = createPoolStub((text) => {
      if (text.includes('system_events')) {
        return {
          rows: [
            { id: 2, occurred_at: new Date(), actor_username: 'a', subject: 'a', action: 'login.locked', ip: null, machine_name: null, user_agent: null },
            { id: 1, occurred_at: new Date(), actor_username: 'a', subject: 'a', action: 'logout', ip: null, machine_name: null, user_agent: null },
          ],
        };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    const response = await loginAs(request(app).get('/api/v4/admin/access/logins'), 'anh.manage');

    expect(response.body.items.map((entry) => entry.result)).toEqual(['locked', 'logout']);
  });

  it('trang dau khong can before; nextBefore xuat hien khi con trang tiep', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const rows = Array.from({ length: 3 }, (_, index) => ({
      id: 100 - index,
      occurred_at: new Date(Date.now() - index * 1000),
      actor_username: 'a',
      subject: 'a',
      action: 'login.ok',
      ip: null,
      machine_name: null,
      user_agent: null,
    }));
    const pool = createPoolStub((text) => {
      if (text.includes('system_events')) {
        return { rows };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    const response = await loginAs(
      request(app).get('/api/v4/admin/access/logins?limit=3'),
      'anh.manage',
    );

    expect(response.status).toBe(200);
    expect(response.body.nextBefore).toBeTruthy();
    expect(typeof response.body.nextBefore).toBe('string');
  });

  it('it hon limit → nextBefore null', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const pool = createPoolStub((text) => {
      if (text.includes('system_events')) {
        return {
          rows: [
            { id: 1, occurred_at: new Date(), actor_username: 'a', subject: 'a', action: 'login.ok', ip: null, machine_name: null, user_agent: null },
          ],
        };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    const response = await loginAs(
      request(app).get('/api/v4/admin/access/logins?limit=50'),
      'anh.manage',
    );

    expect(response.body.nextBefore).toBeNull();
  });
});

describe('PATCH /admin/machines/:ip (bang test B3, design 7.4)', () => {
  it('chan loopback → 409 block_forbidden voi cau may chu', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const app = buildTestApp({ authStore });

    const response = await loginAs(
      request(app).patch('/api/v4/admin/machines/127.0.0.1').send({ blocked: true }),
      'anh.manage',
    );

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('block_forbidden');
    expect(response.body.error.message).toBe('Không chặn được chính máy chủ.');
  });

  it('chan ip cua chinh caller → 409 voi cau may ban dang dung', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const pool = createPoolStub((text) => {
      if (text.includes('DISTINCT') && text.includes('access_daily')) {
        return { rows: [{ ip: '192.168.1.15' }, { ip: '192.168.1.30' }] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    const response = await loginAs(
      request(app)
        .patch('/api/v4/admin/machines/192.168.1.30')
        .set('X-Forwarded-For', '192.168.1.30')
        .send({ blocked: true }),
      'anh.manage',
    );

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('Không chặn được máy bạn đang dùng.');
  });

  it('chan khi forwarding.ok false → 409 voi cau chua nhan duoc dia chi may that', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage'), sessionFor('anh.khac', { token: 'tok-khac' })],
    });
    const pool = createPoolStub((text) => {
      if (text.includes('DISTINCT') && text.includes('access_daily')) {
        return { rows: [{ ip: '127.0.0.1' }] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ authStore, pool });

    // Caller o loopback (khong XFF) nen rule 1/2 khong bat — ip muon chan la may khac.
    const response = await loginAs(
      request(app).patch('/api/v4/admin/machines/192.168.1.99').send({ blocked: true }),
      'anh.manage',
    );

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('Chưa chặn được vì hệ thống chưa nhận được địa chỉ máy thật.');
  });

  it('chan ip khac hop le → 200, goi hook reload guard, ghi event machine.blocked', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const writes = [];
    const pool = {
      calls: [],
      async query(text, values) {
        this.calls.push({ text: `${text}`, values });
        if (`${text}`.includes('DISTINCT') && `${text}`.includes('access_daily')) {
          return { rows: [{ ip: '192.168.1.15' }, { ip: '192.168.1.21' }] };
        }
        if (`${text}`.includes('UPDATE access_machines') || `${text}`.includes('INSERT INTO access_machines')) {
          writes.push({ text: `${text}`, values });
        }
        if (`${text}`.includes('SELECT') && `${text}`.includes('access_machines') && `${text}`.includes('machine_name')) {
          return { rows: [{ label: null, machine_name: 'KETOAN-02' }] };
        }
        return { rows: [] };
      },
    };
    const events = { record: vi.fn(async () => {}) };
    const machineBlockReload = vi.fn(async () => {});
    const app = buildTestApp({ authStore, pool, events, machineBlockReload });

    const response = await loginAs(
      request(app)
        .patch('/api/v4/admin/machines/192.168.1.21')
        .set('X-Forwarded-For', '192.168.1.15')
        .send({ blocked: true }),
      'anh.manage',
    );

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(writes.length).toBeGreaterThanOrEqual(1);
    const blockWrite = writes.find((entry) => entry.text.includes('blocked'));
    expect(blockWrite).toBeDefined();
    expect(blockWrite.values).toContain(true);
    expect(machineBlockReload).toHaveBeenCalledTimes(1);
    expect(events.record).toHaveBeenCalledTimes(1);
    const event = events.record.mock.calls[0][0];
    expect(event.area).toBe('access');
    expect(event.action).toBe('machine.blocked');
    expect(event.summary).toBe('Chặn máy KETOAN-02');
  });

  it('dat label "Máy của Lan" → luu, event machine.named voi summary dung mau', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const writes = [];
    const pool = {
      calls: [],
      async query(text, values) {
        this.calls.push({ text: `${text}`, values });
        if ((`${text}`.includes('UPDATE access_machines') || `${text}`.includes('INSERT INTO access_machines'))) {
          writes.push({ text: `${text}`, values });
        }
        return { rows: [] };
      },
    };
    const events = { record: vi.fn(async () => {}) };
    const app = buildTestApp({ authStore, pool, events });

    const response = await loginAs(
      request(app).patch('/api/v4/admin/machines/192.168.1.15').send({ label: 'Máy của Lan' }),
      'anh.manage',
    );

    expect(response.status).toBe(200);
    const labelWrite = writes.find((entry) => entry.text.includes('label'));
    expect(labelWrite).toBeDefined();
    expect(labelWrite.values).toContain('Máy của Lan');
    const event = events.record.mock.calls[0][0];
    expect(event.action).toBe('machine.named');
    expect(event.summary).toBe('Đặt tên máy 192.168.1.15: Máy của Lan');
  });

  it('label 61 ky tu → 400 invalid_request', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const app = buildTestApp({ authStore });

    const response = await loginAs(
      request(app).patch('/api/v4/admin/machines/192.168.1.15').send({ label: 'x'.repeat(61) }),
      'anh.manage',
    );

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_request');
  });

  it('bo chan → event machine.unblocked voi summary Bo chan may', async () => {
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [sessionFor('anh.manage')],
    });
    const pool = {
      calls: [],
      async query(text, values) {
        this.calls.push({ text: `${text}`, values });
        if (`${text}`.includes('SELECT') && `${text}`.includes('access_machines') && `${text}`.includes('machine_name')) {
          return { rows: [{ label: 'Máy của Lan', machine_name: 'KETOAN-02' }] };
        }
        return { rows: [] };
      },
    };
    const events = { record: vi.fn(async () => {}) };
    const machineBlockReload = vi.fn(async () => {});
    const app = buildTestApp({ authStore, pool, events, machineBlockReload });

    const response = await loginAs(
      request(app).patch('/api/v4/admin/machines/192.168.1.15').send({ blocked: false }),
      'anh.manage',
    );

    expect(response.status).toBe(200);
    const event = events.record.mock.calls[0][0];
    expect(event.action).toBe('machine.unblocked');
    expect(event.summary).toBe('Bỏ chặn máy Máy của Lan');
    expect(machineBlockReload).toHaveBeenCalledTimes(1);
  });
});

describe('DELETE /admin/sessions/:id (bang test B3, design 7.4)', () => {
  it('xoa phien cua chinh minh → 409 self_forbidden voi cau nguyen van', async () => {
    const ownSession = sessionFor('anh.manage');
    const authStore = createAuthStoreStub({
      accounts: [MANAGE_ACCOUNT],
      sessions: [ownSession],
    });
    const app = buildTestApp({ authStore });

    // id la 16 hex dau cua sha256(token) — tinh trong test bang crypto.
    const crypto = await import('node:crypto');
    const id = crypto.createHash('sha256').update('tok-anh.manage').digest('hex').slice(0, 16);

    const response = await loginAs(request(app).delete(`/api/v4/admin/sessions/${id}`), 'anh.manage');

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('self_forbidden');
    expect(response.body.error.message).toBe(
      'Không tự đăng xuất phiên đang dùng ở đây. Dùng "Đăng xuất" trong menu tài khoản.',
    );
  });

  it('caller chi co auditView bi 403 khi xoa phien nguoi khac', async () => {
    const authStore = createAuthStoreStub({
      accounts: [AUDIT_ACCOUNT],
      sessions: [sessionFor('anh.audit'), sessionFor('anh.manage', { token: 'tok-victim' })],
    });
    const app = buildTestApp({ authStore });

    const crypto = await import('node:crypto');
    const id = crypto.createHash('sha256').update('tok-victim').digest('hex').slice(0, 16);

    const response = await loginAs(request(app).delete(`/api/v4/admin/sessions/${id}`), 'anh.audit');

    expect(response.status).toBe(403);
  });

  it('xoa phien nguoi khac → 200, store deleteSession duoc goi, event session.revoked', async () => {
    const victim = sessionFor('anh.manage', { token: 'tok-victim', ip: '192.168.1.21', machineName: 'KETOAN-02' });
    const deleted = [];
    const authStore = {
      async readSession(token) {
        return [sessionFor('anh.manage'), victim].find((entry) => entry.token === token) ?? null;
      },
      async deleteSession(token) {
        deleted.push(token);
      },
      async listAccounts() {
        return [MANAGE_ACCOUNT];
      },
      async listAllAccounts() {
        return [MANAGE_ACCOUNT];
      },
      async listSessions() {
        return [sessionFor('anh.manage'), victim];
      },
    };
    const pool = createPoolStub((text) => {
      if (text.includes('access_machines')) {
        return { rows: [] };
      }
      return { rows: [] };
    });
    const events = { record: vi.fn(async () => {}) };
    const app = buildTestApp({ authStore, pool, events });

    const crypto = await import('node:crypto');
    const id = crypto.createHash('sha256').update('tok-victim').digest('hex').slice(0, 16);

    const response = await loginAs(request(app).delete(`/api/v4/admin/sessions/${id}`), 'anh.manage');

    expect(response.status).toBe(200);
    expect(deleted).toEqual(['tok-victim']);
    const event = events.record.mock.calls[0][0];
    expect(event.action).toBe('session.revoked');
    expect(event.summary).toBe('Đăng xuất anh.manage khỏi máy KETOAN-02');
  });
});
