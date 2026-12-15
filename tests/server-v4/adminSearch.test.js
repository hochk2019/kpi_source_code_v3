import express from 'express';
import { describe, expect, it, afterEach } from 'vitest';
import request from 'supertest';

import { adminModule } from '../../server-v4/src/modules/admin/admin.module.ts';
import { buildAdminRouter } from '../../server-v4/src/modules/admin/adminRoutes.ts';

// admin-area-upgrade B5 (design 11.2 server part): GET /api/v4/admin/search?q=
// cho o tim kiem Ctrl K — 4 nhom declaration/company/staff/account, toi da 5 muc/nhom.
// Bang test bat buoc cua task: moi dong mot test tuong ung ben duoi.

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
  };
}

function buildTestApp({ pool, authStore } = {}) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v4/admin',
    buildAdminRouter(adminModule, {
      pool: pool ?? createPoolStub(),
      authStore: authStore ?? createAuthStoreStub(),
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

const STAFF_ACCOUNT = {
  ...MANAGE_ACCOUNT,
  username: 'nv.staff',
  role: 'staff',
  permissions: {},
};

function sessionFor(username) {
  return {
    token: `tok-${username}`,
    username,
    createdAt: Date.now() - 3_600_000,
    expiresAt: Date.now() + 60_000,
    lastSeenAt: Date.now() - 60_000,
    ip: '192.168.1.15',
    machineName: 'KETOAN-02',
    userAgent: 'Mozilla/5.0 Chrome/120',
    viewAsBy: null,
  };
}

function authStoreWith(...usernames) {
  const accounts = usernames.map((name) => (name === 'anh.manage' ? MANAGE_ACCOUNT : STAFF_ACCOUNT));
  const sessions = usernames.map((name) => sessionFor(name));
  return createAuthStoreStub({ accounts, sessions });
}

function queriesTo(pool, marker) {
  return pool.calls.filter((call) => call.text.includes(marker));
}

afterEach(() => {
  delete process.env.KPI_V4_PUBLIC_VIEWER;
});

describe('GET /api/v4/admin/search (design 11.2)', () => {
  it('bang test: q=1 → groups rong va KHONG query nao duoc gui', async () => {
    const pool = createPoolStub();
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=1').set('Cookie', 'kpi_session=tok-anh.manage');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, groups: [] });
    expect(pool.calls).toEqual([]);
  });

  it('bang test: q=10512 → declaration query chay voi 10512% va staff query cung chay', async () => {
    const pool = createPoolStub();
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=10512').set('Cookie', 'kpi_session=tok-anh.manage');
    expect(res.status).toBe(200);
    const declQueries = queriesTo(pool, 'declarations');
    expect(declQueries.length).toBe(1);
    expect(`${declQueries[0].values?.[0]}`).toBe('10512%');
    expect(queriesTo(pool, 'team_members').length).toBe(1);
  });

  it('bang test: q=sjg → KHONG declaration query; company va staff query voi %sjg%', async () => {
    const pool = createPoolStub();
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=sjg').set('Cookie', 'kpi_session=tok-anh.manage');
    expect(res.status).toBe(200);
    expect(queriesTo(pool, 'declarations').length).toBe(0);
    const companyQueries = queriesTo(pool, 'mst_assignments');
    expect(companyQueries.length).toBe(1);
    expect(companyQueries[0].values ?? []).toContain('%sjg%');
    const staffQueries = queriesTo(pool, 'team_members');
    expect(staffQueries.length).toBe(1);
    expect(staffQueries[0].values ?? []).toContain('%sjg%');
  });

  it('bang test: 7 cong ty khop → chi 5 items trong nhom company', async () => {
    const pool = createPoolStub((text) => {
      if (text.includes('mst_assignments')) {
        return {
          rows: Array.from({ length: 7 }, (_, i) => ({
            tax_code: `031234500${i}`,
            company_name: `Cong ty SJG so ${i + 1}`,
          })),
        };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=sjg').set('Cookie', 'kpi_session=tok-anh.manage');
    expect(res.status).toBe(200);
    const company = (res.body.groups ?? []).find((group) => group.kind === 'company');
    expect(company).toBeTruthy();
    expect(company.items.length).toBe(5);
  });

  it('bang test: caller khong accountManage → khong nhom account, khong account query', async () => {
    const pool = createPoolStub((text) => {
      if (text.includes('auth_accounts')) {
        return { rows: [{ username: 'nv.staff', display_name: 'Staff', role: 'staff' }] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ pool, authStore: authStoreWith('nv.staff') });
    const res = await request(app).get('/api/v4/admin/search?q=staff').set('Cookie', 'kpi_session=tok-nv.staff');
    expect(res.status).toBe(200);
    expect((res.body.groups ?? []).some((group) => group.kind === 'account')).toBe(false);
    expect(queriesTo(pool, 'auth_accounts').length).toBe(0);
  });

  it('bang test: guest + public viewer tat → 401', async () => {
    delete process.env.KPI_V4_PUBLIC_VIEWER;
    const pool = createPoolStub();
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=sjg');
    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);
    expect(pool.calls).toEqual([]);
  });

  it('bang test: guest + public viewer bat → 200 khong nhom account', async () => {
    process.env.KPI_V4_PUBLIC_VIEWER = 'true';
    const pool = createPoolStub();
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=sjg');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect((res.body.groups ?? []).some((group) => group.kind === 'account')).toBe(false);
    expect(queriesTo(pool, 'auth_accounts').length).toBe(0);
  });

  it('bang test: declaration item href dung ?tab=import&importTab=list&range=all&q=<11 digits>', async () => {
    const pool = createPoolStub((text) => {
      if (text.includes('declarations')) {
        return {
          rows: [{
            declaration_no: '10512345678',
            company_name: 'Cong ty ABC',
            declared_at: '2026-12-10T03:00:00.000Z',
            staff_name_snapshot: 'Nguyen Van A',
          }],
        };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=10512').set('Cookie', 'kpi_session=tok-anh.manage');
    expect(res.status).toBe(200);
    const decl = (res.body.groups ?? []).find((group) => group.kind === 'declaration');
    expect(decl).toBeTruthy();
    expect(decl.items[0].href).toBe('?tab=import&importTab=list&range=all&q=10512345678');
    expect(decl.items[0].title).toBe('10512345678');
    expect(decl.items[0].subtitle).toContain('Cong ty ABC');
    expect(decl.items[0].subtitle).toContain('Nguyen Van A');
  });

  it('bang test: declaration item khong co nhan vien → subtitle chua chua gan nhan vien', async () => {
    const pool = createPoolStub((text) => {
      if (text.includes('declarations')) {
        return {
          rows: [{
            declaration_no: '10512345678',
            company_name: 'Cong ty ABC',
            declared_at: '2026-12-10T03:00:00.000Z',
            staff_name_snapshot: null,
          }],
        };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=10512').set('Cookie', 'kpi_session=tok-anh.manage');
    const decl = (res.body.groups ?? []).find((group) => group.kind === 'declaration');
    expect(decl.items[0].subtitle).toContain('chưa gán nhân viên');
  });

  it('bang test: q 61 ky tu → groups rong, khong query', async () => {
    const pool = createPoolStub();
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get(`/api/v4/admin/search?q=${'a'.repeat(61)}`).set('Cookie', 'kpi_session=tok-anh.manage');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, groups: [] });
    expect(pool.calls).toEqual([]);
  });

  it('staff item: subtitle ten to va href reports view=staff', async () => {
    const pool = createPoolStub((text) => {
      if (text.includes('team_members')) {
        return { rows: [{ full_name: 'Trần Thị Sáu', team_name: 'Tổ 1' }] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=sau').set('Cookie', 'kpi_session=tok-anh.manage');
    const staff = (res.body.groups ?? []).find((group) => group.kind === 'staff');
    expect(staff).toBeTruthy();
    expect(staff.items[0].title).toBe('Trần Thị Sáu');
    expect(staff.items[0].subtitle).toBe('Tổ 1');
    // param staff la KEY nhan vien (khong dau, thuong) — trang bao cao doc key nay de mo dialog chi tiet.
    expect(staff.items[0].href).toBe('?tab=reports&view=staff&staff=tran%20thi%20sau');
  });

  it('account item chi cho accountManage: subtitle role label va href admin accounts', async () => {
    const pool = createPoolStub((text) => {
      if (text.includes('auth_accounts')) {
        return { rows: [{ username: 'ha.dt', display_name: 'Ha DT', role: 'manager' }] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=ha').set('Cookie', 'kpi_session=tok-anh.manage');
    const account = (res.body.groups ?? []).find((group) => group.kind === 'account');
    expect(account).toBeTruthy();
    expect(account.items[0].title).toBe('ha.dt');
    expect(account.items[0].subtitle).toBe('Quản lý');
    expect(account.items[0].href).toBe('?tab=admin&view=accounts&account=ha.dt');
  });

  it('company item: subtitle MST va href tab=mst-hq', async () => {
    const pool = createPoolStub((text) => {
      if (text.includes('mst_assignments')) {
        return { rows: [{ tax_code: '0312345678', company_name: 'Cong ty SJG' }] };
      }
      return { rows: [] };
    });
    const app = buildTestApp({ pool, authStore: authStoreWith('anh.manage') });
    const res = await request(app).get('/api/v4/admin/search?q=sjg').set('Cookie', 'kpi_session=tok-anh.manage');
    const company = (res.body.groups ?? []).find((group) => group.kind === 'company');
    expect(company.items[0].title).toBe('Cong ty SJG');
    expect(company.items[0].subtitle).toBe('MST 0312345678');
    expect(company.items[0].href).toBe('?tab=mst-hq&q=0312345678');
  });
});
