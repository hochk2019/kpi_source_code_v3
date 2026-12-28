import { describe, expect, it } from 'vitest';

import { buildOverview } from '../../server-v4/src/modules/admin/overview.ts';

const NOW = new Date('2026-12-15T10:00:00+07:00').getTime();

function baseDeps(overrides = {}) {
  return {
    now: () => NOW,
    startedAt: '2026-12-15T01:00:00.000Z',
    viewerHoldsAccountManage: true,
    readSyncStatus: async () => ({
      supported: true,
      enabled: true,
      health: 'ok',
      lastSuccessAt: '2026-12-15T00:00:00Z',
      lastAttemptAt: '2026-12-15T00:00:00Z',
      nextRunAt: '2026-12-15T01:00:00Z',
      consecutiveFailures: 0,
      lastError: '',
    }),
    readBackupStatus: async () => ({
      enabled: true,
      lastSuccessAt: '2026-12-14T17:30:00Z',
      lastFailureAt: null,
      lastError: null,
      nextRunAt: '2026-12-15T17:30:00Z',
    }),
    readCounts: async () => ({
      declarations: 100,
      slips: 5,
      mstAssignments: 40,
      staff: 12,
      accountsActive: 10,
      accountsLocked: 1,
    }),
    readActivityToday: async () => ({ events: 20, actors: 4 }),
    readRecentImports: async () => [],
    readRecentActivity: async () => [],
    readDatabaseStats: async () => ({ latencyMs: 3, sizeBytes: 123456, schemaVersion: 28 }),
    responseSnapshot: () => ({ avgMs: 12, maxMs: 40, samples: 30 }),
    isPublicViewerEnabled: () => false,
    todoDeps: { now: () => NOW },
    ...overrides,
  };
}

describe('buildOverview (design 5.1 shape)', () => {
  it('answers the fixed shape with generatedAt, headline ok and all fields populated', async () => {
    const overview = await buildOverview(baseDeps());
    expect(overview.ok).toBe(true);
    expect(overview.generatedAt).toBe(new Date(NOW).toISOString());
    expect(overview.degraded).toEqual([]);
    expect(overview.headline).toEqual({ level: 'ok', incidents: 0, todos: 0 });
    expect(overview.sync?.health).toBe('ok');
    expect(overview.backup?.enabled).toBe(true);
    expect(overview.counts?.declarations).toBe(100);
    expect(overview.activityToday).toEqual({ events: 20, actors: 4 });
    expect(overview.database).toEqual({ ok: true, latencyMs: 3, sizeBytes: 123456, schemaVersion: 28 });
    expect(overview.server).toEqual({
      startedAt: '2026-12-15T01:00:00.000Z',
      response: { avgMs: 12, maxMs: 40, samples: 30 },
    });
    expect(overview.publicViewer).toEqual({ enabled: false });
    expect(Array.isArray(overview.todos)).toBe(true);
    expect(Array.isArray(overview.recentImports)).toBe(true);
    expect(Array.isArray(overview.recentActivity)).toBe(true);
  });

  it('one incident todo → headline.level incident with incidents 1', async () => {
    const overview = await buildOverview(
      baseDeps({
        todoDeps: {
          now: () => NOW,
          readSyncStatus: async () => ({
            consecutiveFailures: 4,
            lastAttemptAt: '2026-12-14T07:00:00Z',
            lastError: 'x',
          }),
        },
      }),
    );
    expect(overview.headline.level).toBe('incident');
    expect(overview.headline.incidents).toBe(1);
    expect(overview.headline.todos).toBe(1);
    expect(overview.todos[0].id).toBe('sync-failing');
  });

  it('a rule that throws is skipped; its id lands in degraded and the overview still resolves', async () => {
    const overview = await buildOverview(
      baseDeps({
        todoDeps: {
          now: () => NOW,
          readSyncStatus: async () => {
            throw new Error('sync store down');
          },
          countPendingSlips: async () => 2,
        },
      }),
    );
    expect(overview.degraded).toContain('sync-failing');
    expect(overview.todos.some((todo) => todo.id === 'slips-pending')).toBe(true);
  });

  it('a throwing sub-read puts null in its field and the field name in degraded', async () => {
    const overview = await buildOverview(
      baseDeps({
        readCounts: async () => {
          throw new Error('db down');
        },
        readDatabaseStats: async () => {
          throw new Error('db down');
        },
      }),
    );
    expect(overview.counts).toBeNull();
    expect(overview.database).toBeNull();
    expect(overview.degraded).toContain('counts');
    expect(overview.degraded).toContain('database');
    expect(overview.sync).not.toBeNull();
  });

  it('viewer without accountManage: todo new-machine-login is left out', async () => {
    const deps = baseDeps({
      viewerHoldsAccountManage: false,
      todoDeps: {
        now: () => NOW,
        listNewMachineLogins: async () => [{ ip: '192.168.1.57', username: 'lan.dt', machineName: null }],
      },
    });
    const withManage = await buildOverview(baseDeps({
      todoDeps: {
        now: () => NOW,
        listNewMachineLogins: async () => [{ ip: '192.168.1.57', username: 'lan.dt', machineName: null }],
      },
    }));
    expect(withManage.todos.some((todo) => todo.id === 'new-machine-login')).toBe(true);

    const overview = await buildOverview(deps);
    expect(overview.todos.some((todo) => todo.id === 'new-machine-login')).toBe(false);
    expect(overview.headline.todos).toBe(0);
  });

  it('stored check findings appear as todos with the fixed text', async () => {
    const overview = await buildOverview(
      baseDeps({
        todoDeps: {
          now: () => NOW,
          readStoredCheckFindings: async () => [{ id: 'check-mst-departed', count: 3, sample: [] }],
        },
      }),
    );
    const finding = overview.todos.find((todo) => todo.id === 'check-mst-departed');
    expect(finding?.text).toBe('3 MST đang gán cho nhân viên đã nghỉ');
  });
});

// ==== vong 4: overviewReaders — readers SQL that, fake pool ====
import {
  countDeclarationsWithoutStaff,
  countDuplicateDeclarationGroups,
  countPendingSlips,
  countUnassignedMst,
  createBackupStatusReader,
  createCountsReader,
  createDatabaseStatsReader,
  createRecentImportsReader,
  listDepartedAccounts,
  listNewMachineLogins,
  listStaleAccounts,
  listStaffWithoutAccount,
  readActivityToday,
} from '../../server-v4/src/modules/admin/overviewReaders.ts';

function createFakePool(handler) {
  const calls = [];
  const query = async (sql, params) => {
    calls.push([sql, params]);
    return handler ? handler(sql, params) : { rows: [], rowCount: 0 };
  };
  return { calls, query };
}

const DAY_MS = 24 * 60 * 60 * 1000;

describe('overviewReaders — account lists', () => {
  it('listStaleAccounts: never logged in and created 91 days ago is stale; 10 days is not', async () => {
    const now = new Date('2026-12-15T10:00:00+07:00').getTime();
    const pool = createFakePool(() => ({
      rows: [
        { username: 'thang.vd', last_login_at: null, created_at: new Date(now - 91 * DAY_MS) },
        { username: 'new.user', last_login_at: null, created_at: new Date(now - 10 * DAY_MS) },
        { username: 'active.user', last_login_at: new Date(now - 5 * DAY_MS), created_at: new Date(now - 200 * DAY_MS) },
        { username: 'quiet.user', last_login_at: new Date(now - 91 * DAY_MS), created_at: new Date(now - 200 * DAY_MS) },
      ],
    }));
    const result = await listStaleAccounts(pool, { now: () => now });
    expect(result.sort()).toEqual(['quiet.user', 'thang.vd']);
    const [sql] = pool.calls[0];
    expect(sql).toMatch(/FROM auth_accounts/);
    expect(sql).toMatch(/status = 'active'/);
  });

  it('listDepartedAccounts: left_on today or earlier counts; future left_on does not', async () => {
    // Hom nay VN: 2026-12-15
    const pool = createFakePool(() => ({
      rows: [
        { username: 'departed.user', left_on: '2026-12-01' },
        { username: 'leaving.user', left_on: '2026-12-31' },
        { username: 'today.user', left_on: '2026-12-15' },
      ],
    }));
    const result = await listDepartedAccounts(pool, { vietnamToday: () => '2026-12-15' });
    expect(result.sort()).toEqual(['departed.user', 'today.user']);
  });
});

describe('overviewReaders — staff without account', () => {
  it('listStaffWithoutAccount passes the Vietnam today into the membership validity check', async () => {
    const pool = createFakePool(() => ({ rows: [{ full_name: 'Nguyen Van A' }] }));
    const result = await listStaffWithoutAccount(pool, { vietnamToday: () => '2026-12-15' });
    expect(result).toEqual(['Nguyen Van A']);
    const [sql, params] = pool.calls[0];
    expect(sql).toMatch(/team_memberships/);
    expect(sql).toMatch(/valid_during @>/);
    expect(sql).toMatch(/auth_accounts/);
    expect(params).toContain('2026-12-15');
  });
});

describe('overviewReaders — new machine logins (design 5.2 row 11)', () => {
  it('passes a 24h cutoff and maps ip/username/machineName pairs', async () => {
    const now = new Date('2026-12-15T10:00:00+07:00').getTime();
    const pool = createFakePool(() => ({
      rows: [{ actor_username: 'lan.dt', ip: '192.168.1.57', machine_name: null }],
    }));
    const result = await listNewMachineLogins(pool, { now: () => now });
    expect(result).toEqual([{ ip: '192.168.1.57', username: 'lan.dt', machineName: null }]);
    const [sql, params] = pool.calls[0];
    expect(sql).toMatch(/login\.ok/);
    expect(sql).toMatch(/NOT EXISTS/);
    // design 5.2 row 11: cap (actor, ip) chua tung dang nhap truoc event nay,
    // nhung tai khoan phai co it nhat mot login.ok truoc do (lan dau cua tai khoan moi khong tinh).
    expect(sql).toMatch(/other\.actor_username = e\.actor_username/);
    expect(sql).toMatch(/older\.occurred_at < e\.occurred_at/);
    expect(params[0]).toBe(new Date(now - 24 * 60 * 60 * 1000).toISOString());
  });
});

describe('overviewReaders — counts', () => {
  it('countDeclarationsWithoutStaff counts non-deleted rows with empty staff snapshot', async () => {
    const pool = createFakePool(() => ({ rows: [{ n: '146' }] }));
    expect(await countDeclarationsWithoutStaff(pool)).toBe(146);
    const [sql] = pool.calls[0];
    expect(sql).toMatch(/deleted_at IS NULL/);
    expect(sql).toMatch(/staff_name_snapshot/);
  });

  it('countPendingSlips counts pending non-deleted slips', async () => {
    const pool = createFakePool(() => ({ rows: [{ n: '3' }] }));
    expect(await countPendingSlips(pool)).toBe(3);
    const [sql] = pool.calls[0];
    expect(sql).toMatch(/status = 'pending'/);
    expect(sql).toMatch(/deleted_at IS NULL/);
  });

  it('countDuplicateDeclarationGroups counts declaration_no groups with more than one row', async () => {
    const pool = createFakePool(() => ({ rows: [{ n: '2' }] }));
    expect(await countDuplicateDeclarationGroups(pool)).toBe(2);
    const [sql] = pool.calls[0];
    expect(sql).toMatch(/GROUP BY declaration_no/);
    expect(sql).toMatch(/HAVING/i);
  });

  it('countUnassignedMst counts rows with neither import nor export assignee', async () => {
    const pool = createFakePool(() => ({ rows: [{ n: '107' }] }));
    expect(await countUnassignedMst(pool)).toBe(107);
    const [sql] = pool.calls[0];
    expect(sql).toMatch(/import_member_id/);
    expect(sql).toMatch(/export_member_id/);
    expect(sql).toContain('service_only');
    expect(sql).toContain('effective_from DESC, revision DESC');
  });

  it('createCountsReader returns the fixed six counters', async () => {
    const pool = createFakePool(() => ({
      rows: [{ declarations: '100', slips: '5', mstassignments: '40', staff: '12', accountsactive: '10', accountslocked: '1' }],
    }));
    const counts = await createCountsReader(pool)();
    expect(counts).toEqual({
      declarations: 100,
      slips: 5,
      mstAssignments: 40,
      staff: 12,
      accountsActive: 10,
      accountsLocked: 1,
    });
  });

  it('createCountsReader staff SQL only counts active snapshot rows', async () => {
    const pool = createFakePool(() => ({
      rows: [{ declarations: '0', slips: '0', mstassignments: '0', staff: '8', accountsactive: '0', accountslocked: '0' }],
    }));
    await createCountsReader(pool)();
    const [sql] = pool.calls[0];
    expect(sql).toMatch(/team_members WHERE snapshot_key = 'active' AND active = 1/);
  });
});

describe('overviewReaders — activity and imports', () => {
  it('readActivityToday counts events and distinct actors since Vietnam midnight', async () => {
    const pool = createFakePool(() => ({ rows: [{ events: '20', actors: '4' }] }));
    const result = await readActivityToday(pool, { vietnamToday: () => '2026-12-15' });
    expect(result).toEqual({ events: 20, actors: 4 });
    const [sql, params] = pool.calls[0];
    expect(sql).toMatch(/system_events/);
    expect(sql).toMatch(/COUNT\(DISTINCT/i);
    expect(params[0]).toBe('2026-12-15');
  });

  // Hoi quy D1: `date AT TIME ZONE` bi PostgreSQL ep sang timestamptz theo gio phien (UTC) roi doi
  // ra gio VN → moc 07:00 hom nay (tuong lai) nen dem 0. Phai doi ngay sang timestamp truoc.
  it('readActivityToday lay moc nua dem gio VN dung (ep ::timestamp truoc AT TIME ZONE)', async () => {
    const pool = createFakePool(() => ({ rows: [{ events: '1', actors: '1' }] }));
    await readActivityToday(pool, { vietnamToday: () => '2026-12-15' });
    const [sql] = pool.calls[0];
    expect(sql).toContain("$1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'");
  });

  it('createRecentImportsReader maps rows to the fixed shape with source file/ecus', async () => {
    const pool = createFakePool(() => ({
      rows: [
        {
          id: 'j1',
          status: 'completed',
          actor: 'lan.dt',
          source: 'file',
          file_name: 'tk.xlsx',
          finished_at: new Date('2026-12-15T09:00:00Z'),
          updated_at: new Date('2026-12-15T09:00:00Z'),
          result_jsonb: { imported: 3, updated: 2 },
        },
        {
          id: 'j2',
          status: 'failed',
          actor: null,
          source: 'ecus',
          file_name: null,
          finished_at: null,
          updated_at: new Date('2026-12-15T08:00:00Z'),
          result_jsonb: null,
        },
      ],
    }));
    const items = await createRecentImportsReader(pool)();
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      at: new Date('2026-12-15T09:00:00Z').toISOString(),
      source: 'file',
      actor: 'lan.dt',
      summary: 'Nhập file tk.xlsx: thêm 3, cập nhật 2',
      failed: false,
    });
    expect(items[1].source).toBe('ecus');
    expect(items[1].failed).toBe(true);
    expect(items[1].summary).toBe('Đồng bộ ECUS lỗi');
  });
});

describe('overviewReaders — database stats', () => {
  it('createDatabaseStatsReader measures latency, size and schema version', async () => {
    let tick = 0;
    const pool = createFakePool((sql) => {
      if (/pg_database_size/.test(sql)) {
        return { rows: [{ size_bytes: '123456', schema_version: '28' }] };
      }
      return { rows: [{ '?column?': 1 }] };
    });
    const stats = await createDatabaseStatsReader(pool, { now: () => (tick += 5) })();
    expect(stats.sizeBytes).toBe(123456);
    expect(stats.schemaVersion).toBe(28);
    expect(typeof stats.latencyMs).toBe('number');
    const schemaSql = pool.calls.map(([sql]) => sql).join('\n');
    expect(schemaSql).toMatch(/_migrations/);
  });
});

// ==== vong 5: HTTP routes GET /overview, GET /inbox, POST /check/run ====
import express from 'express';
import request from 'supertest';
import { adminModule } from '../../server-v4/src/modules/admin/admin.module.ts';
import { buildAdminRouter } from '../../server-v4/src/modules/admin/adminRoutes.ts';

function createAuthStoreStub4({ accounts = [], sessions = [] } = {}) {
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

function sessionFor4(username) {
  return {
    token: `tok-${username}`,
    username,
    createdAt: Date.now() - 3_600_000,
    expiresAt: Date.now() + 60_000,
    lastSeenAt: Date.now() - 60_000,
    ip: '192.168.1.15',
    machineName: 'KETOAN-02',
    userAgent: 'Mozilla/5.0',
    viewAsBy: null,
  };
}

const STATUS_ACCOUNT = {
  username: 'chi.status',
  name: 'Chi Status',
  role: 'staff',
  status: 'active',
  permissions: { dataHealthView: true },
  memberId: null,
};

const MANAGE_ACCOUNT4 = {
  ...STATUS_ACCOUNT,
  username: 'anh.manage',
  permissions: { accountManage: true },
};

const PLAIN_STAFF = {
  ...STATUS_ACCOUNT,
  username: 'nv.thuong',
  permissions: { importEdit: true },
};

function accountsList4() {
  return [STATUS_ACCOUNT, MANAGE_ACCOUNT4, PLAIN_STAFF, { ...PLAIN_STAFF, username: 'mst.only', permissions: { mstEdit: true } }];
}

function sessionsList4() {
  return [sessionFor4('chi.status'), sessionFor4('anh.manage'), sessionFor4('nv.thuong'), sessionFor4('mst.only')];
}

// Pool tra du lieu toi thieu de moi sub-read thanh cong (khong degraded).
function createOverviewPool() {
  const calls = [];
  const query = async (sql, params) => {
    calls.push([`${sql}`, params]);
    const text = `${sql}`;
    if (/FROM _migrations|pg_database_size/.test(text)) {
      return { rows: [{ size_bytes: '1000000', schema_version: '28' }] };
    }
    if (/import_jobs/.test(text)) {
      return { rows: [] };
    }
    if (/system_events/.test(text) && /count/.test(text) && !/login/.test(text)) {
      return { rows: [{ events: '5', actors: '2' }] };
    }
    if (/system_events/.test(text)) {
      return { rows: [] };
    }
    if (/mst_assignments/.test(text) && /count/.test(text)) {
      return { rows: [{ n: '0' }] };
    }
    if (/kpi_adjustments/.test(text) && /count/.test(text) && !/declarations/.test(text)) {
      return { rows: [{ n: '0' }] };
    }
    if (/declarations/.test(text) && /count/.test(text)) {
      return { rows: [{ n: '0' }] };
    }
    if (/declarations\s*WHERE/.test(text)) {
      return { rows: [{ n: '0' }] };
    }
    if (/GROUP BY staff_name_snapshot|staff_name_snapshot AS staff_name/.test(text)) {
      return { rows: [] };
    }
    if (/FROM team_members\b/.test(text) && !/team_memberships/.test(text)) {
      return { rows: [] };
    }
    if (/team_memberships/.test(text)) {
      return { rows: [] };
    }
    if (/auth_accounts/.test(text)) {
      return { rows: [] };
    }
    if (/config_documents/.test(text)) {
      return { rows: [] };
    }
    if (/HAVING count/.test(text)) {
      return { rows: [{ n: '0' }] };
    }
    // Cac bang log (audit_logs_v1, team_events, declaration_events, ...) mac dinh rong —
    // tra rows rac o day lam mapper log source throw voi Invalid Date.
    return { rows: [] };
  };
  return { calls, query };
}

function buildOverviewApp({ pool, authStore, ports, responseTimer, startedAt } = {}) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v4/admin',
    buildAdminRouter(adminModule, {
      pool: pool ?? createOverviewPool(),
      authStore: authStore ?? createAuthStoreStub4({ accounts: accountsList4(), sessions: sessionsList4() }),
      ports,
      responseTimer,
      startedAt,
    }),
  );
  return app;
}

function defaultPorts(overrides = {}) {
  return {
    readSyncStatus: async () => ({
      supported: true,
      enabled: true,
      health: 'ok',
      lastSuccessAt: '2026-12-15T01:00:00.000Z',
      lastAttemptAt: '2026-12-15T01:00:00.000Z',
      nextRunAt: '2026-12-15T02:00:00.000Z',
      consecutiveFailures: 0,
      lastError: '',
    }),
    readUnknownTypeCodes: async () => ({ items: [], total: 0 }),
    isPublicViewerEnabled: () => false,
    schemaVersion: async () => 28,
    ...overrides,
  };
}

describe('GET /admin/overview (design 5.1)', () => {
  it('guest gets 401, user without the status view gets 403', async () => {
    const app = buildOverviewApp({ ports: defaultPorts() });
    const guest = await request(app).get('/api/v4/admin/overview');
    expect(guest.status).toBe(401);

    const staff = await request(app).get('/api/v4/admin/overview').set('Cookie', 'kpi_session=tok-nv.thuong');
    expect(staff.status).toBe(403);
  });

  it('status holder gets 200 with the fixed shape keys and empty degraded', async () => {
    const app = buildOverviewApp({ ports: defaultPorts(), startedAt: '2026-12-15T00:00:00.000Z' });
    const res = await request(app).get('/api/v4/admin/overview').set('Cookie', 'kpi_session=tok-chi.status');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    for (const key of [
      'generatedAt', 'degraded', 'headline', 'sync', 'backup', 'counts', 'activityToday',
      'todos', 'recentImports', 'recentActivity', 'database', 'server', 'publicViewer',
    ]) {
      expect(res.body).toHaveProperty(key);
    }
    expect(res.body.degraded).toEqual([]);
    expect(res.body.headline).toEqual({ level: 'ok', incidents: 0, todos: expect.any(Number) });
    expect(res.body.database.schemaVersion).toBe(28);
    expect(res.body.database.ok).toBe(true);
    expect(res.body.server.startedAt).toBe('2026-12-15T00:00:00.000Z');
    expect(res.body.counts).toEqual({
      declarations: 0, slips: 0, mstAssignments: 0, staff: 0, accountsActive: 0, accountsLocked: 0,
    });
    expect(res.body.sync.health).toBe('ok');
  });

  it('viewer with only dataHealthView sees no new-machine-login todo and no auth item in recentActivity', async () => {
    // Pool co mot cap may la va mot su kien login.ok gan nhat.
    const base = createOverviewPool();
    const query = async (sql, params) => {
      const text = `${sql}`;
      if (/NOT EXISTS/.test(text) && /login\.ok/.test(text)) {
        return { rows: [{ actor_username: 'lan.dt', ip: '192.168.1.57', machine_name: null }] };
      }
      if (/FROM system_events/.test(text) && /ORDER BY/.test(text) && !/count/i.test(text)) {
        return {
          rows: [{
            id: '99', occurred_at: new Date('2026-12-15T09:00:00Z'), area: 'auth', action: 'login.ok',
            actor_username: 'lan.dt', subject: '', summary: 'Đăng nhập', payload: {}, ip: '192.168.1.57',
            machine_name: null, user_agent: 'x',
          }],
        };
      }
      return base.query(sql, params);
    };
    const app = buildOverviewApp({ pool: { query, calls: [] }, ports: defaultPorts() });
    const res = await request(app).get('/api/v4/admin/overview').set('Cookie', 'kpi_session=tok-chi.status');
    expect(res.status).toBe(200);
    expect(res.body.todos.map((t) => t.id)).not.toContain('new-machine-login');
    expect((res.body.recentActivity ?? []).filter((item) => item.area === 'auth')).toEqual([]);
  });

  it('accountManage holder does see the new-machine-login todo', async () => {
    const base = createOverviewPool();
    const query = async (sql, params) => {
      const text = `${sql}`;
      if (/NOT EXISTS/.test(text) && /login\.ok/.test(text)) {
        return { rows: [{ actor_username: 'lan.dt', ip: '192.168.1.57', machine_name: null }] };
      }
      return base.query(sql, params);
    };
    const app = buildOverviewApp({ pool: { query, calls: [] }, ports: defaultPorts() });
    const res = await request(app).get('/api/v4/admin/overview').set('Cookie', 'kpi_session=tok-anh.manage');
    expect(res.status).toBe(200);
    const todo = res.body.todos.find((t) => t.id === 'new-machine-login');
    expect(todo).toBeDefined();
    expect(todo.text).toBe('1 máy lạ đăng nhập lần đầu: 192.168.1.57, tài khoản lan.dt');
  });

  it('a throwing sub-read still answers 200 with the field in degraded and null value', async () => {
    const app = buildOverviewApp({
      ports: defaultPorts({
        readSyncStatus: async () => { throw new Error('sync service down'); },
      }),
    });
    const res = await request(app).get('/api/v4/admin/overview').set('Cookie', 'kpi_session=tok-chi.status');
    expect(res.status).toBe(200);
    expect(res.body.degraded).toContain('sync');
    expect(res.body.sync).toBeNull();
    // todo sync-failing cung mat nguon nhung khong crash trang.
    expect(res.body.todos.map((t) => t.id)).not.toContain('sync-failing');
  });

  it('a throwing todo rule puts the rule id in degraded, not a 500', async () => {
    const base = createOverviewPool();
    const query = async (sql, params) => {
      const text = `${sql}`;
      if (/kpi_adjustments/.test(text) && /pending/.test(text)) {
        throw new Error('slips table broken');
      }
      return base.query(sql, params);
    };
    const app = buildOverviewApp({ pool: { query, calls: [] }, ports: defaultPorts() });
    const res = await request(app).get('/api/v4/admin/overview').set('Cookie', 'kpi_session=tok-chi.status');
    expect(res.status).toBe(200);
    expect(res.body.degraded).toContain('slips-pending');
  });

  it('stored check findings become todos (row: check-mst-departed count 3)', async () => {
    const base = createOverviewPool();
    const query = async (sql, params) => {
      const text = `${sql}`;
      if (/config_documents/.test(text) && /SELECT/.test(text)) {
        return {
          rows: [{
            document: {
              ranAt: '2026-12-15T02:30:00.000Z',
              findings: [{ id: 'check-mst-departed', count: 3, sample: ['0100100512'] }],
            },
          }],
        };
      }
      return base.query(sql, params);
    };
    const app = buildOverviewApp({ pool: { query, calls: [] }, ports: defaultPorts() });
    const res = await request(app).get('/api/v4/admin/overview').set('Cookie', 'kpi_session=tok-chi.status');
    expect(res.status).toBe(200);
    const todo = res.body.todos.find((t) => t.id === 'check-mst-departed');
    expect(todo).toBeDefined();
    expect(todo.text).toBe('3 MST đang gán cho nhân viên đã nghỉ');
  });

  it('publicViewer.enabled follows the port', async () => {
    const app = buildOverviewApp({ ports: defaultPorts({ isPublicViewerEnabled: () => true }) });
    const res = await request(app).get('/api/v4/admin/overview').set('Cookie', 'kpi_session=tok-chi.status');
    expect(res.body.publicViewer).toEqual({ enabled: true });
  });
});

describe('GET /admin/inbox (design 5.5)', () => {
  it('chuông quản trị gộp cảnh báo dịch vụ và không hiện cho người chỉ xem tình trạng', async () => {
    const { pool, ports } = inboxPool();
    const orig = pool.query;
    pool.query = (sql, params) => sql.includes('service_review_count')
      ? Promise.resolve({ rows: [{ service_review_count: '2' }] }) : orig(sql, params);
    const app = buildOverviewApp({ pool, ports });
    for (const [user, count] of [['anh.manage', 1], ['chi.status', 0], ['mst.only', 1]]) {
      const res = await request(app).get('/api/v4/admin/inbox').set('Cookie', 'kpi_session=tok-' + user);
      expect(res.status).toBe(200);
      expect(res.body.items.filter(item => item.id === 'mst-service-review')).toHaveLength(count);
      if (user === 'mst.only') expect(res.body.items).toHaveLength(1);
    }
  });
  function inboxPool({ machineLogin = false, syncFailing = false } = {}) {
    const base = createOverviewPool();
    const query = async (sql, params) => {
      const text = `${sql}`;
      if (/NOT EXISTS/.test(text) && /login\.ok/.test(text)) {
        return { rows: machineLogin ? [{ actor_username: 'lan.dt', ip: '192.168.1.57', machine_name: null }] : [] };
      }
      return base.query(sql, params);
    };
    const ports = defaultPorts(
      syncFailing
        ? {
            readSyncStatus: async () => ({
              supported: true, enabled: true, health: 'failing',
              lastSuccessAt: '', lastAttemptAt: '2026-12-15T07:00:00.000Z', nextRunAt: null,
              consecutiveFailures: 3, lastError: 'hết thời gian chờ',
            }),
          }
        : {},
    );
    return { pool: { query, calls: [] }, ports };
  }

  it('guest gets 401', async () => {
    const { pool, ports } = inboxPool();
    const res = await request(buildOverviewApp({ pool, ports })).get('/api/v4/admin/inbox');
    expect(res.status).toBe(401);
  });

  it('staff without admin views gets 200 with empty items', async () => {
    const { pool, ports } = inboxPool({ machineLogin: true, syncFailing: true });
    const res = await request(buildOverviewApp({ pool, ports }))
      .get('/api/v4/admin/inbox')
      .set('Cookie', 'kpi_session=tok-nv.thuong');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, items: [], count: 0 });
  });

  it('dataHealthView user sees incidents only, not new-machine-login', async () => {
    const { pool, ports } = inboxPool({ machineLogin: true, syncFailing: true });
    const res = await request(buildOverviewApp({ pool, ports }))
      .get('/api/v4/admin/inbox')
      .set('Cookie', 'kpi_session=tok-chi.status');
    expect(res.status).toBe(200);
    const ids = res.body.items.map((item) => item.id);
    expect(ids).toContain('sync-failing');
    expect(ids).not.toContain('new-machine-login');
    expect(res.body.count).toBe(res.body.items.length);
  });

  it('accountManage holder sees both incidents and new-machine-login', async () => {
    const { pool, ports } = inboxPool({ machineLogin: true, syncFailing: true });
    const res = await request(buildOverviewApp({ pool, ports }))
      .get('/api/v4/admin/inbox')
      .set('Cookie', 'kpi_session=tok-anh.manage');
    expect(res.status).toBe(200);
    const ids = res.body.items.map((item) => item.id);
    expect(ids).toContain('sync-failing');
    expect(ids).toContain('new-machine-login');
  });
});

describe('POST /admin/check/run (design 5.4)', () => {
  it('guest gets 401, staff without status view gets 403', async () => {
    const app = buildOverviewApp({ ports: defaultPorts() });
    expect((await request(app).post('/api/v4/admin/check/run')).status).toBe(401);
    expect(
      (await request(app).post('/api/v4/admin/check/run').set('Cookie', 'kpi_session=tok-nv.thuong')).status,
    ).toBe(403);
  });

  it('status holder triggers the check: config_documents is written and findings returned', async () => {
    const writes = [];
    const base = createOverviewPool();
    const query = async (sql, params) => {
      const text = `${sql}`;
      if (/INSERT INTO config_documents/.test(text)) {
        writes.push(params);
        return { rows: [], rowCount: 1 };
      }
      if (/kpi_adjustments ka/.test(text) || /mst_assignments ma/.test(text)) {
        return { rows: [{ count: '2', sample: ['x'] }] };
      }
      return base.query(sql, params);
    };
    const app = buildOverviewApp({ pool: { query, calls: [] }, ports: defaultPorts() });
    const res = await request(app).post('/api/v4/admin/check/run').set('Cookie', 'kpi_session=tok-chi.status');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(Array.isArray(res.body.findings)).toBe(true);
    expect(writes.length).toBe(1);
    expect(writes[0][0]).toBe('admin_data_check_v1');
    const written = JSON.parse(writes[0][1]);
    expect(written.findings.find((f) => f.id === 'check-mst-departed').count).toBe(2);
  });
});

// G2 (R6.4, design 5.1 backup + 5.2 row 2): trang thai sao luu doc tu cai dat va su kien
// backup/created, backup/failed — truoc day khong duoc noi nen o "Ban sao luu gan nhat"
// luon trong va su co backup-stale khong bao gio bat.
describe('overviewReaders — backup status', () => {
  const ROW = {
    document: { enabled: true, time: '03:00', keep: 14 },
    settings_at: new Date('2026-12-01T00:00:00.000Z'),
    last_success: new Date('2026-12-12T20:00:00.000Z'),
    last_failure: new Date('2026-12-14T20:00:00.000Z'),
    last_failure_summary: 'Sao lưu tự động lỗi: ổ đĩa đầy',
  };
  const poolWith = (row) => ({ query: async () => ({ rows: row ? [row] : [] }) });

  it('lan loi moi hon lan thanh cong: lastError la ly do sau "lỗi: "', async () => {
    const status = await createBackupStatusReader(poolWith(ROW))();
    expect(status).toEqual({
      enabled: true,
      lastSuccessAt: '2026-12-12T20:00:00.000Z',
      lastFailureAt: '2026-12-14T20:00:00.000Z',
      lastError: 'ổ đĩa đầy',
      nextRunAt: expect.any(String),
      settingsChangedAt: '2026-12-01T00:00:00.000Z',
    });
  });

  it('lan loi cu hon lan thanh cong: lastError null', async () => {
    const status = await createBackupStatusReader(poolWith({ ...ROW, last_failure: new Date('2026-12-10T20:00:00.000Z') }))();
    expect(status.lastError).toBeNull();
    expect(status.lastFailureAt).toBe('2026-12-10T20:00:00.000Z');
  });

  it('tat sao luu tu dong: enabled false, nextRunAt null', async () => {
    const status = await createBackupStatusReader(poolWith({ ...ROW, document: { enabled: false, time: '03:00' } }))();
    expect(status.enabled).toBe(false);
    expect(status.nextRunAt).toBeNull();
  });

  it('chua co document cai dat, chua tung sao luu: mac dinh bat, cac moc null', async () => {
    const status = await createBackupStatusReader(
      poolWith({ document: null, settings_at: null, last_success: null, last_failure: null, last_failure_summary: null }),
    )();
    expect(status).toMatchObject({ enabled: true, lastSuccessAt: null, lastFailureAt: null, lastError: null, settingsChangedAt: null });
  });
});

describe('GET /admin/overview — backup (R6.4)', () => {
  function poolWithBackup(row) {
    const base = createOverviewPool();
    return {
      calls: base.calls,
      async query(sql, params) {
        if (/area = 'backup'/.test(String(sql))) {
          base.calls.push([String(sql), params]);
          return { rows: [row] };
        }
        return base.query(sql, params);
      },
    };
  }

  it('lan sao luu thanh cong cuoi 3 ngay truoc → o sao luu co gio, todo backup-stale la su co', async () => {
    const lastSuccess = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000 - 60_000);
    const pool = poolWithBackup({
      document: { enabled: true, time: '03:00', keep: 14 },
      settings_at: new Date('2026-11-01T00:00:00.000Z'),
      last_success: lastSuccess,
      last_failure: null,
      last_failure_summary: null,
    });
    const app = buildOverviewApp({ pool, ports: defaultPorts() });
    const res = await request(app).get('/api/v4/admin/overview').set('Cookie', 'kpi_session=tok-chi.status');

    expect(res.status).toBe(200);
    expect(res.body.backup).toEqual({
      enabled: true,
      lastSuccessAt: lastSuccess.toISOString(),
      lastFailureAt: null,
      lastError: null,
      nextRunAt: expect.any(String),
    });
    const stale = res.body.todos.find((todo) => todo.id === 'backup-stale');
    expect(stale).toMatchObject({ level: 'incident', text: '3 ngày chưa sao lưu được dữ liệu' });
    expect(res.body.headline.level).toBe('incident');
  });

  it('chuong cua nguoi mo duoc status cung thay su co sao luu', async () => {
    const pool = poolWithBackup({
      document: { enabled: true, time: '03:00' },
      settings_at: new Date('2026-11-01T00:00:00.000Z'),
      last_success: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      last_failure: null,
      last_failure_summary: null,
    });
    const app = buildOverviewApp({ pool, ports: defaultPorts() });
    const res = await request(app).get('/api/v4/admin/inbox').set('Cookie', 'kpi_session=tok-chi.status');

    expect(res.status).toBe(200);
    expect(res.body.items.map((item) => item.id)).toContain('backup-stale');
  });
});
