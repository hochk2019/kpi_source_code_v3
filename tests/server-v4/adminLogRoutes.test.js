import express from 'express';
import { describe, expect, it } from 'vitest';
import request from 'supertest';

import { adminModule } from '../../server-v4/src/modules/admin/admin.module.ts';
import { buildAdminRouter } from '../../server-v4/src/modules/admin/adminRoutes.ts';

// admin-area-upgrade B2 (design 6.3): GET /api/v4/admin/log.
// App test dung buildAdminRouter truc tiep voi pool/authStore gia (mau adminAccountsRoutes.test.js).
// Pool gia tra row theo bang trong cau SQL; shape row giong writer that (da probe 2026-12-15).

function sysRow(overrides) {
  return {
    id: 10,
    occurred_at: new Date('2026-12-14T17:58:24.609Z'),
    area: 'auth',
    action: 'login.ok',
    actor_username: 'admin',
    subject: 'admin',
    summary: 'Đăng nhập',
    payload: {},
    ...overrides,
  };
}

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

const AUDIT_ACCOUNT = {
  username: 'anh.audit',
  name: 'Anh Audit',
  role: 'manager',
  status: 'active',
  permissions: { auditView: true },
  memberId: null,
  memberName: null,
  teamName: null,
  mustChangePassword: false,
  lastLoginAt: null,
  lockedUntil: null,
};

const HEALTH_ACCOUNT = {
  ...AUDIT_ACCOUNT,
  username: 'anh.health',
  permissions: { dataHealthView: true },
};

const MANAGE_ACCOUNT = {
  ...AUDIT_ACCOUNT,
  username: 'anh.manage',
  permissions: { accountManage: true },
};

function sessionFor(username) {
  return { token: `tok-${username}`, username, expiresAt: Date.now() + 60_000 };
}

function loginAs(agent, username) {
  return agent.set('Cookie', `kpi_session=tok-${username}`);
}

describe('admin log routes — quyen (bang test B2)', () => {
  it('caller chi co auditView duoc 200 GET /admin/log', async () => {
    const authStore = createAuthStoreStub({ accounts: [AUDIT_ACCOUNT], sessions: [sessionFor('anh.audit')] });
    const app = buildTestApp({ authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log'), 'anh.audit');

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(Array.isArray(response.body.items)).toBe(true);
  });

  it('caller chi co dataHealthView bi 403', async () => {
    const authStore = createAuthStoreStub({ accounts: [HEALTH_ACCOUNT], sessions: [sessionFor('anh.health')] });
    const app = buildTestApp({ authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log'), 'anh.health');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('forbidden');
  });

  it('guest bi 401', async () => {
    const app = buildTestApp();

    const response = await request(app).get('/api/v4/admin/log');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('auth_required');
  });
});

describe('admin log routes — chon nguon va bo loc (bang test B2)', () => {
  it('GET /admin/log?area=teams chi hoi nguon team', async () => {
    const pool = createPoolStub((sql) => {
      if (/team_events/.test(sql)) {
        return {
          rows: [
            {
              id: 40,
              event_type: 'member_moved',
              payload: { memberId: 'm-1', name: 'Nguyễn Thị Hằng', fromTeam: 'Tổ 1', toTeam: 'Tổ 2', from: '2026-12-01' },
              actor_username: 'admin',
              occurred_at: new Date('2026-12-10T03:00:00.000Z'),
            },
          ],
        };
      }
      return { rows: [] };
    });
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log?area=teams'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].area).toBe('teams');
    const tables = pool.calls.map((call) => call.text);
    expect(tables.some((sql) => /team_events/.test(sql))).toBe(true);
    expect(tables.some((sql) => /system_events|declaration_events|mst_assignment_events/.test(sql))).toBe(false);
  });

  it('GET /admin/log?q=a (1 ky tu) bo qua q: khong co ILIKE trong SQL', async () => {
    const pool = createPoolStub();
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log?q=a'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(pool.calls.every((call) => !/ILIKE/.test(call.text))).toBe(true);
  });

  it('GET /admin/log?q=ab (2 ky tu) ap dung ILIKE trong SQL', async () => {
    const pool = createPoolStub();
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    await loginAs(request(app).get('/api/v4/admin/log?q=ab'), 'anh.manage');

    expect(pool.calls.some((call) => /ILIKE/.test(call.text) && call.values?.includes('%ab%'))).toBe(true);
  });

  it('51 rows, limit 50 → 50 items va nextBefore tu muc thu 50', async () => {
    const rows = Array.from({ length: 51 }, (_, index) =>
      sysRow({ id: 100 + index, occurred_at: new Date(Date.UTC(2026, 11, 10, 3, 0, 0) - index * 60_000) }),
    );
    const pool = createPoolStub((sql) => (/system_events/.test(sql) ? { rows } : { rows: [] }));
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(50);
    const fiftieth = response.body.items[49];
    expect(response.body.nextBefore).toBe(`${fiftieth.at}|${fiftieth.id}`);
  });

  it('it hon limit+1 rows → nextBefore null', async () => {
    const pool = createPoolStub((sql) => (/system_events/.test(sql) ? { rows: [sysRow({})] } : { rows: [] }));
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log'), 'anh.manage');

    expect(response.body.nextBefore).toBeNull();
  });

  it('trang 2 qua before: nguon nhan cursor va tra tiep cac muc cu hon', async () => {
    const rows = Array.from({ length: 51 }, (_, index) =>
      sysRow({ id: 100 + index, occurred_at: new Date(Date.UTC(2026, 11, 10, 3, 0, 0) - index * 60_000) }),
    );
    // Pool gia mo phong cursor nhu SQL that: chi tra row cu hon cursor.
    const pool = createPoolStub((sql, values) => {
      if (!/system_events/.test(sql)) {
        return { rows: [] };
      }
      if (values && typeof values[0] === 'string' && /^\d{4}-/.test(values[0])) {
        const beforeAt = values[0];
        return { rows: rows.filter((row) => row.occurred_at.toISOString() < beforeAt) };
      }
      return { rows };
    });
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const page1 = await loginAs(request(app).get('/api/v4/admin/log'), 'anh.manage');
    expect(page1.body.nextBefore).not.toBeNull();

    const page2 = await loginAs(
      request(app).get(`/api/v4/admin/log?before=${encodeURIComponent(page1.body.nextBefore)}`),
      'anh.manage',
    );

    expect(page2.status).toBe(200);
    const firstIds = new Set(page1.body.items.map((item) => item.id));
    expect(page2.body.items.length).toBeGreaterThan(0);
    expect(page2.body.items.every((item) => !firstIds.has(item.id))).toBe(true);
  });
});

describe('admin log routes — visibility L10 (bang test B2)', () => {
  function visibilityPool() {
    return createPoolStub((sql) => {
      if (!/system_events/.test(sql)) {
        return { rows: [] };
      }
      const all = [
        sysRow({ id: 11, area: 'auth', action: 'login.ok', summary: 'Đăng nhập' }),
        sysRow({ id: 12, area: 'access', action: 'machine.blocked', summary: 'Chặn máy 10.0.0.2' }),
        sysRow({ id: 13, area: 'account', action: 'permissions.updated', subject: 'demo.creator', summary: 'Đổi quyền tài khoản demo.creator' }),
      ];
      // Mo phong menh de visibility cua nguon sys that.
      if (/NOT IN \('auth', 'access'\)/.test(sql)) {
        return { rows: all.filter((row) => row.area !== 'auth' && row.area !== 'access') };
      }
      return { rows: all };
    });
  }

  it('caller auditView khong thay login.ok hay machine.blocked nhung thay su kien account/permissions', async () => {
    const authStore = createAuthStoreStub({ accounts: [AUDIT_ACCOUNT], sessions: [sessionFor('anh.audit')] });
    const app = buildTestApp({ pool: visibilityPool(), authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log'), 'anh.audit');

    expect(response.status).toBe(200);
    const actions = response.body.items.map((item) => item.summary);
    expect(actions).not.toContain('Đăng nhập');
    expect(actions).not.toContain('Chặn máy 10.0.0.2');
    expect(actions).toContain('Đổi quyền tài khoản demo.creator');
  });

  it('caller accountManage thay ca ba loai', async () => {
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool: visibilityPool(), authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log'), 'anh.manage');

    const actions = response.body.items.map((item) => item.summary);
    expect(actions).toContain('Đăng nhập');
    expect(actions).toContain('Chặn máy 10.0.0.2');
    expect(actions).toContain('Đổi quyền tài khoản demo.creator');
  });
});


// ============================================================
// Vong 8 — detail + CSV export (bang test B2)
// ============================================================

describe('admin log detail (bang test B2)', () => {
  function detailPool(handler) {
    return createPoolStub((sql, values) => {
      if (handler) {
        const handled = handler(sql, values);
        if (handled) {
          return handled;
        }
      }
      return { rows: [] };
    });
  }

  it('detail mst update: change { label: Nguoi phu trach nhap, before, after }', async () => {
    const pool = detailPool((sql, values) => {
      if (/mst_assignment_events/.test(sql) && values?.[0] === '77') {
        return {
          rows: [
            {
              id: 77,
              event_type: 'update',
              payload: { field: 'person_import', mst: '0700828007', from: '', to: 'Nguyễn Vũ Phương Huyền' },
              tax_code: '0700828007',
              actor_username: 'anh.manage',
              occurred_at: new Date('2026-12-10T03:00:00.000Z'),
            },
          ],
        };
      }
      return null;
    });
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=mst:77'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.item.id).toBe('mst:77');
    expect(response.body.item.summary).toBe('Đổi người phụ trách nhập của MST 0700828007');
    expect(response.body.item.changes).toEqual([
      { label: 'Người phụ trách nhập', before: '', after: 'Nguyễn Vũ Phương Huyền' },
    ]);
  });

  it('detail export: co fact Ma xac thuc file', async () => {
    const entry = {
      id: 'ex-1',
      createdAt: '2026-12-10T02:00:00.000Z',
      username: 'anh.manage',
      filename: 'bao-cao.xlsx',
      shortSignature: '5EC36BB9D7F37226',
      ipAddress: '10.0.0.9',
    };
    const pool = detailPool((sql) => {
      if (/reporting_projections/.test(sql)) {
        return { rows: [{ projection_key: 'kpi_reporting_export_audit_v1', payload: { entries: [entry] } }] };
      }
      return null;
    });
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=export:ex-1'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.item.summary).toBe('Xuất Excel bao-cao.xlsx');
    expect(response.body.item.facts).toContainEqual({ label: 'Mã xác thực file', value: '5EC36BB9D7F37226' });
  });

  it('detail cua login.ok voi caller auditView → 404 not_found', async () => {
    const pool = detailPool((sql, values) => {
      if (/system_events/.test(sql) && values?.[0] === '11') {
        return {
          rows: [
            {
              id: 11,
              occurred_at: new Date('2026-12-14T17:58:24.609Z'),
              area: 'auth',
              action: 'login.ok',
              actor_username: 'admin',
              subject: 'admin',
              summary: 'Đăng nhập',
              payload: {},
              ip: '10.0.0.2',
              machine_name: 'KETOAN-02',
              user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0',
            },
          ],
        };
      }
      return null;
    });
    const authStore = createAuthStoreStub({ accounts: [AUDIT_ACCOUNT], sessions: [sessionFor('anh.audit')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=sys:11'), 'anh.audit');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });

  it('detail login.ok voi caller accountManage → 200, facts May + Trinh duyet', async () => {
    const pool = detailPool((sql, values) => {
      if (/system_events/.test(sql) && values?.[0] === '11') {
        return {
          rows: [
            {
              id: 11,
              occurred_at: new Date('2026-12-14T17:58:24.609Z'),
              area: 'auth',
              action: 'login.ok',
              actor_username: 'admin',
              subject: 'admin',
              summary: 'Đăng nhập',
              payload: {},
              ip: '10.0.0.2',
              machine_name: 'KETOAN-02',
              user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0',
            },
          ],
        };
      }
      return null;
    });
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=sys:11'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.item.facts).toContainEqual({ label: 'Máy', value: 'KETOAN-02' });
    expect(response.body.item.facts).toContainEqual({ label: 'Trình duyệt', value: 'Chrome trên Windows' });
  });

  // G2 (L10, design 13.10): cau tom tat "Đăng xuất {u} khỏi máy {máy}" mang ten may/IP
  // nen su kien account/session.revoked chi danh cho nguoi co accountManage.
  function revokedPool() {
    return detailPool((sql, values) => {
      if (/system_events/.test(sql) && values?.[0] === '12') {
        return {
          rows: [
            {
              id: 12,
              occurred_at: new Date('2026-12-16T01:07:00.000Z'),
              area: 'account',
              action: 'session.revoked',
              actor_username: 'admin',
              subject: 'nv.a',
              summary: 'Đăng xuất nv.a khỏi máy KETOAN-02',
              payload: {},
              ip: '10.0.0.2',
              machine_name: null,
              user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0',
            },
          ],
        };
      }
      return null;
    });
  }

  it('detail cua account/session.revoked voi caller auditView → 404 (khong lo ten may)', async () => {
    const authStore = createAuthStoreStub({ accounts: [AUDIT_ACCOUNT], sessions: [sessionFor('anh.audit')] });
    const app = buildTestApp({ pool: revokedPool(), authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=sys:12'), 'anh.audit');

    expect(response.status).toBe(404);
    expect(JSON.stringify(response.body)).not.toContain('KETOAN-02');
  });

  it('detail cua account/session.revoked voi caller accountManage → 200', async () => {
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool: revokedPool(), authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=sys:12'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.item.summary).toBe('Đăng xuất nv.a khỏi máy KETOAN-02');
  });

  it('detail export voi caller auditView: co Ma xac thuc file, KHONG co fact May', async () => {
    const entry = {
      id: 'ex-1',
      createdAt: '2026-12-10T02:00:00.000Z',
      username: 'anh.audit',
      filename: 'bao-cao.xlsx',
      shortSignature: '5EC36BB9D7F37226',
      ipAddress: '10.0.0.9',
    };
    const pool = detailPool((sql) => {
      if (/reporting_projections/.test(sql)) {
        return { rows: [{ projection_key: 'kpi_reporting_export_audit_v1', payload: { entries: [entry] } }] };
      }
      return null;
    });
    const authStore = createAuthStoreStub({ accounts: [AUDIT_ACCOUNT], sessions: [sessionFor('anh.audit')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=export:ex-1'), 'anh.audit');

    expect(response.status).toBe(200);
    expect(response.body.item.facts).toContainEqual({ label: 'Mã xác thực file', value: '5EC36BB9D7F37226' });
    expect(response.body.item.facts.every((fact) => fact.label !== 'Máy')).toBe(true);
  });

  it('detail decl:999999 khong ton tai → 404 not_found', async () => {
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=decl:999999'), 'anh.manage');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ ok: false, error: { code: 'not_found', message: 'Không tìm thấy mục nhật ký.' } });
  });

  it('detail khong co id hoac id xau → 404 not_found', async () => {
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ authStore });

    const missing = await loginAs(request(app).get('/api/v4/admin/log/detail'), 'anh.manage');
    const bad = await loginAs(request(app).get('/api/v4/admin/log/detail?id=khac'), 'anh.manage');

    expect(missing.status).toBe(404);
    expect(bad.status).toBe(404);
  });

  it('detail decl manual_patch: changes dich ten truong sang tieng Viet', async () => {
    const pool = detailPool((sql, values) => {
      if (/declaration_events/.test(sql) && values?.[0] === '55') {
        return {
          rows: [
            {
              id: 55,
              declaration_id: 'd-1',
              event_type: 'manual_patch',
              payload: {
                key: '10883473161_',
                changes: [
                  { field: 'nhan_vien', before: 'A', after: 'B' },
                  { field: 'unknown_field', before: '1', after: '2' },
                ],
              },
              actor_username: 'anh.manage',
              occurred_at: new Date('2026-12-10T03:00:00.000Z'),
              declaration_no: '10883473161',
            },
          ],
        };
      }
      return null;
    });
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=decl:55'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.item.changes).toEqual([
      { label: 'Nhân viên', before: 'A', after: 'B' },
      { label: 'unknown_field', before: '1', after: '2' },
    ]);
  });

  it('detail sys permissions.updated: changes added/removed voi nhan 3.1, Khong/Co', async () => {
    const pool = detailPool((sql, values) => {
      if (/system_events/.test(sql) && values?.[0] === '21') {
        return {
          rows: [
            {
              id: 21,
              occurred_at: new Date('2026-12-14T17:58:24.609Z'),
              area: 'account',
              action: 'permissions.updated',
              actor_username: 'admin',
              subject: 'demo.creator',
              summary: 'Đổi quyền tài khoản demo.creator',
              payload: { added: ['auditView'], removed: ['reportsExport'] },
              ip: null,
              machine_name: null,
              user_agent: null,
            },
          ],
        };
      }
      return null;
    });
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=sys:21'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.item.changes).toEqual([
      { label: 'Xem nhật ký', before: 'Không', after: 'Có' },
      { label: 'Xuất báo cáo', before: 'Có', after: 'Không' },
    ]);
  });

  it('detail decl delete.soft: fact ly do xoa', async () => {
    const pool = detailPool((sql, values) => {
      if (/declaration_events/.test(sql) && values?.[0] === '56') {
        return {
          rows: [
            {
              id: 56,
              declaration_id: 'd-1',
              event_type: 'delete.soft',
              payload: { so_tk: '99900000001', reason: 'Nhập trùng' },
              actor_username: 'anh.manage',
              occurred_at: new Date('2026-12-10T03:00:00.000Z'),
              declaration_no: '99900000001',
            },
          ],
        };
      }
      return null;
    });
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/detail?id=decl:56'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.body.item.facts).toContainEqual({ label: 'Lý do xóa', value: 'Nhập trùng' });
  });
});

describe('admin log CSV export (bang test B2)', () => {
  it('GET /admin/log/export bat dau bang BOM UTF-8 va header cua design 6.3', async () => {
    const pool = createPoolStub((sql) => {
      if (/team_events/.test(sql)) {
        return {
          rows: [
            {
              id: 40,
              event_type: 'team_created',
              payload: { teamId: 't-1', name: 'Tổ 1', kind: 'core' },
              actor_username: 'anh.manage',
              occurred_at: new Date('2026-12-10T03:00:00.000Z'),
            },
          ],
        };
      }
      return { rows: [] };
    });
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/export'), 'anh.manage');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/text\/csv/);
    expect(response.text.startsWith('﻿Thời gian;Người thực hiện;Khu vực;Việc đã làm;Đối tượng')).toBe(true);
    expect(response.text.charCodeAt(0)).toBe(0xfeff);
    expect(response.headers['content-disposition']).toMatch(/nhat-ky-\d{8}-\d{4}\.csv/);
  });

  it('CSV voi caller auditView: khong co dong auth/access nao', async () => {
    const pool = createPoolStub((sql) => {
      if (/system_events/.test(sql)) {
        const all = [
          sysRow({ id: 11, area: 'auth', action: 'login.ok', summary: 'Đăng nhập' }),
          sysRow({ id: 12, area: 'access', action: 'machine.blocked', summary: 'Chặn máy 10.0.0.2' }),
          sysRow({ id: 13, area: 'account', action: 'permissions.updated', subject: 'demo.creator', summary: 'Đổi quyền tài khoản demo.creator' }),
        ];
        if (/NOT IN \('auth', 'access'\)/.test(sql)) {
          return { rows: all.filter((row) => row.area !== 'auth' && row.area !== 'access') };
        }
        return { rows: all };
      }
      return { rows: [] };
    });
    const authStore = createAuthStoreStub({ accounts: [AUDIT_ACCOUNT], sessions: [sessionFor('anh.audit')] });
    const app = buildTestApp({ pool, authStore });

    const response = await loginAs(request(app).get('/api/v4/admin/log/export'), 'anh.audit');

    expect(response.status).toBe(200);
    expect(response.text).not.toContain('Đăng nhập');
    expect(response.text).not.toContain('Chặn máy');
    expect(response.text).toContain('Đổi quyền tài khoản demo.creator');
  });

  it('CSV dataHealthView only → 403; guest → 401', async () => {
    const authStore = createAuthStoreStub({ accounts: [HEALTH_ACCOUNT], sessions: [sessionFor('anh.health')] });
    const app = buildTestApp({ authStore });

    const forbidden = await loginAs(request(app).get('/api/v4/admin/log/export'), 'anh.health');
    const guest = await request(app).get('/api/v4/admin/log/export');

    expect(forbidden.status).toBe(403);
    expect(guest.status).toBe(401);
  });

  it('CSV export ap dung filter area: chi hoi nguon khop area', async () => {
    const pool = createPoolStub();
    const authStore = createAuthStoreStub({ accounts: [MANAGE_ACCOUNT], sessions: [sessionFor('anh.manage')] });
    const app = buildTestApp({ pool, authStore });

    await loginAs(request(app).get('/api/v4/admin/log/export?area=teams'), 'anh.manage');

    const tables = pool.calls.map((call) => call.text);
    expect(tables.some((sql) => /team_events/.test(sql))).toBe(true);
    expect(tables.some((sql) => /system_events|declaration_events/.test(sql))).toBe(false);
  });
});
