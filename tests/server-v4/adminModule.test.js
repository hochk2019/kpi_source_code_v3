import { describe, expect, it } from 'vitest';
import request from 'supertest';

import { buildV4App, moduleCatalog } from '../../server-v4/src/index.ts';
import { resolveAdminViews } from '../../server-v4/src/modules/admin/adminAccess.ts';
import { requireView } from '../../server-v4/src/modules/admin/adminHttp.ts';

// admin-area-upgrade B1 (design 2.1): ban sao phia server cua resolveAdminViews —
// cung mot bang voi client, bat buoc boolean that su (=== true).
describe('server-v4 admin resolveAdminViews (design 2.1)', () => {
  it('resolveAdminViews({ auditView: true }) → [log]', () => {
    expect(resolveAdminViews({ auditView: true })).toEqual(['log']);
  });

  it('resolveAdminViews({ accountManage: true }) → du 8 view (them email-accounts va assistant)', () => {
    expect(resolveAdminViews({ accountManage: true })).toEqual([
      'status',
      'log',
      'access',
      'accounts',
      'backup',
      'schedule',
      'email-accounts',
      'assistant',
    ]);
  });

  it('resolveAdminViews({ reportsSchedule: true }) → [schedule]', () => {
    expect(resolveAdminViews({ reportsSchedule: true })).toEqual(['schedule']);
  });

  it('resolveAdminViews({ dataHealthView: true }) → [status]', () => {
    expect(resolveAdminViews({ dataHealthView: true })).toEqual(['status']);
  });

  it('resolveAdminViews({ dataHealthManage: true }) → [status, backup]', () => {
    expect(resolveAdminViews({ dataHealthManage: true })).toEqual(['status', 'backup']);
  });

  it("resolveAdminViews({ accountManage: 'true' }) → [] vi khong phai boolean that", () => {
    expect(resolveAdminViews({ accountManage: 'true' })).toEqual([]);
  });
});

describe('server-v4 admin module wiring (design 9)', () => {
  it('catalog chua module admin voi basePath /api/v4/admin', () => {
    const admin = moduleCatalog.find((entry) => entry.id === 'admin');

    expect(admin).toBeDefined();
    expect(admin.basePath).toBe('/api/v4/admin');
    expect(admin.routeGroups.length).toBeGreaterThan(0);
  });

  it('khong co pool: GET /api/v4/admin/accounts tra 501 postgres_only voi cau design 9', async () => {
    const app = buildV4App();

    const response = await request(app).get('/api/v4/admin/accounts');

    expect(response.status).toBe(501);
    expect(response.body).toEqual({
      ok: false,
      error: {
        code: 'postgres_only',
        message: 'Tính năng này chỉ có trên hệ thống PostgreSQL.',
      },
    });
  });

  it('khong co pool: GET /api/v4/admin/accounts/:username cung 501 postgres_only', async () => {
    const app = buildV4App();

    const response = await request(app).get('/api/v4/admin/accounts/abc');

    expect(response.status).toBe(501);
    expect(response.body.error.code).toBe('postgres_only');
    expect(response.body.error.message).toBe('Tính năng này chỉ có trên hệ thống PostgreSQL.');
  });
});

describe('requireView helper (tasks B1)', () => {
  function fakeRes() {
    return {
      statusCode: null,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
  }

  function fakeReq(token = '') {
    return { headers: token ? { cookie: `kpi_session=${token}` } : {} };
  }

  function storeWith(account, token = 'tok') {
    return {
      async readSession(t) {
        return t === token ? { token: t, username: account.username, expiresAt: Date.now() + 60_000 } : null;
      },
      async deleteSession() {},
      async listAccounts() {
        return [account];
      },
    };
  }

  it('account co dataHealthView di qua requireView(status)', async () => {
    const account = { username: 'xem.nv', permissions: { dataHealthView: true } };
    const res = fakeRes();

    const actor = await requireView('status')(fakeReq('tok'), res, storeWith(account));

    expect(actor?.username).toBe('xem.nv');
    expect(res.statusCode).toBeNull();
  });

  it('account khong co view do bi 403; guest bi 401', async () => {
    const account = { username: 'thuong.nv', permissions: { importUpload: true } };
    const resForbidden = fakeRes();

    const denied = await requireView('status')(fakeReq('tok'), resForbidden, storeWith(account));

    expect(denied).toBeNull();
    expect(resForbidden.statusCode).toBe(403);

    const resGuest = fakeRes();
    const guest = await requireView('log')(fakeReq(), resGuest, storeWith(account));

    expect(guest).toBeNull();
    expect(resGuest.statusCode).toBe(401);
  });
});
