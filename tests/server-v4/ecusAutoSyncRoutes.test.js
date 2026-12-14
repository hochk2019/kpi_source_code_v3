import express from 'express';
import request from 'supertest';
import { describe, it, expect, vi } from 'vitest';

import { registerEcusAutoSyncRoutes } from '../../server-v4/src/modules/declarations/ecusAutoSyncRoutes.ts';

function accountOf(username, permissions, role = 'admin') {
  return {
    username,
    role,
    name: username,
    passwordHash: 'x',
    permissions: { importEdit: false, accountManage: false, ...permissions },
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
  };
}

/** tok-admin: admin co syncManage; tok-viewer: khong co syncManage; tok-staff-sync: nhan vien duoc cap syncManage (QD-02). */
function createAuthStore() {
  const sessions = {
    'tok-admin': { username: 'admin', expiresAt: Date.now() + 60000 },
    'tok-viewer': { username: 'viewer', expiresAt: Date.now() + 60000 },
    'tok-staff-sync': { username: 'staffsync', expiresAt: Date.now() + 60000 },
  };
  const accounts = [
    accountOf('admin', { syncManage: true }),
    accountOf('viewer', {}),
    accountOf('staffsync', { syncManage: true }, 'staff'),
  ];
  return {
    listAccounts: async () => accounts,
    saveAccounts: async () => {},
    readSession: async (token) => sessions[token] ?? null,
    createSession: async () => null,
    deleteSession: async () => {},
    deleteSessionsForUser: async () => {},
  };
}

function stateOf(overrides = {}) {
  return {
    lastAttemptAt: '',
    lastSuccessAt: '',
    lastRunKind: '',
    lastError: '',
    consecutiveFailures: 0,
    lastNightlyDate: '',
    lastFrequentSlot: '',
    lastInventory: { at: '', checked: 0, missing: 0, backfilled: 0, deferred: 0 },
    unresolved: {},
    lateArrivals: [],
    lastLateScanAt: '',
    ackFailureAt: '',
    ackLateAt: '',
    ...overrides,
  };
}

function configOf(overrides = {}) {
  return {
    enabled: false,
    includeTaxCodes: [],
    excludeTaxCodes: [],
    auto: {
      everyMinutes: 30,
      workStart: '07:00',
      workEnd: '19:00',
      workDays: [1, 2, 3, 4, 5, 6],
      nightlyTime: '03:00',
      dayWindowDays: 2,
      nightWindowDays: 7,
      inventoryMonths: 13,
      lateGraceDays: 3,
      lateTrackingSince: '2026-01-01',
    },
    ...overrides,
  };
}

function createFakeService({ config = configOf(), state = stateOf(), running = false } = {}) {
  return {
    running,
    planInputs: vi.fn(async () => ({ config, state, nowIso: '2026-10-26T03:30:00.000Z' })),
    run: vi.fn(async () => ({ status: 'ok' })),
    scanLate: vi.fn(async () => ({ status: 'ok' })),
    acknowledge: vi.fn(async () => ({ status: 'ok' })),
  };
}

function buildTestApp({ service, withService = true } = {}) {
  const app = express();
  app.use(express.json());
  const router = express.Router();
  registerEcusAutoSyncRoutes(router, {
    service: withService ? (service ?? createFakeService()) : undefined,
    authStore: createAuthStore(),
  });
  app.use('/api/v4/declarations', router);
  return app;
}

function asAdmin(req) {
  return req.set('Cookie', ['kpi_session=tok-admin']);
}

function asViewer(req) {
  return req.set('Cookie', ['kpi_session=tok-viewer']);
}

describe('GET /api/v4/declarations/sync/status (design 6.6)', () => {
  it('khách (không phiên): 200 đủ trường nền, KHÔNG có lastError', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/api/v4/declarations/sync/status');

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.supported).toBe(true);
    expect(res.body.enabled).toBe(false);
    expect(res.body.health).toBe('off');
    expect(res.body).toHaveProperty('running');
    expect(res.body).toHaveProperty('lastSuccessAt');
    expect(res.body).toHaveProperty('lastAttemptAt');
    expect(res.body).toHaveProperty('nextRunAt');
    expect(res.body).not.toHaveProperty('lastError');
    expect(res.body).not.toHaveProperty('consecutiveFailures');
    expect(res.body).not.toHaveProperty('lateArrivals');
  });

  it('không có service (SQLite): supported false, health unsupported', async () => {
    const app = buildTestApp({ withService: false });
    const res = await request(app).get('/api/v4/declarations/sync/status');

    expect(res.status).toBe(200);
    expect(res.body.supported).toBe(false);
    expect(res.body.health).toBe('unsupported');
  });

  it('admin có syncManage: thấy lastError và các trường riêng tư', async () => {
    const service = createFakeService({
      state: stateOf({
        consecutiveFailures: 2,
        lastError: 'Đồng bộ ECUS không chạy được: timeout',
        lastAttemptAt: '2026-10-26T03:00:00.000Z',
        unresolved: { '30100000011': 2 },
        lateArrivals: [{ at: '2026-10-26T03:00:00.000Z', months: [{ month: '2026-10', count: 12 }] }],
      }),
      config: configOf({ enabled: true }),
    });
    const app = buildTestApp({ service });
    const res = await asAdmin(request(app).get('/api/v4/declarations/sync/status'));

    expect(res.status).toBe(200);
    expect(res.body.health).toBe('failing');
    expect(res.body.lastError).toContain('timeout');
    expect(res.body.consecutiveFailures).toBe(2);
    expect(res.body.unresolved).toEqual(['30100000011']);
    expect(res.body.lateArrivals).toHaveLength(1);
  });

  it('viewer không syncManage: vẫn 200 nhưng không có trường riêng tư', async () => {
    const service = createFakeService({ state: stateOf({ consecutiveFailures: 3, lastError: 'x' }) });
    const app = buildTestApp({ service });
    const res = await asViewer(request(app).get('/api/v4/declarations/sync/status'));

    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('lastError');
  });

  it('health: enabled nhưng chưa attempt là never; không lỗi là ok', async () => {
    const neverService = createFakeService({ config: configOf({ enabled: true }) });
    const resNever = await request(buildTestApp({ service: neverService })).get('/api/v4/declarations/sync/status');
    expect(resNever.body.health).toBe('never');

    const okService = createFakeService({
      config: configOf({ enabled: true }),
      state: stateOf({ lastAttemptAt: '2026-10-26T03:00:00.000Z', lastSuccessAt: '2026-10-26T03:00:00.000Z' }),
    });
    const resOk = await request(buildTestApp({ service: okService })).get('/api/v4/declarations/sync/status');
    expect(resOk.body.health).toBe('ok');
  });

  it('nextRunAt null khi tắt, là chuỗi khi bật', async () => {
    const offRes = await request(buildTestApp()).get('/api/v4/declarations/sync/status');
    expect(offRes.body.nextRunAt).toBeNull();

    const onService = createFakeService({ config: configOf({ enabled: true }) });
    const onRes = await request(buildTestApp({ service: onService })).get('/api/v4/declarations/sync/status');
    expect(typeof onRes.body.nextRunAt).toBe('string');
  });
});

describe('POST /api/v4/declarations/sync/run (design 6.6)', () => {
  it('chưa đăng nhập: 401', async () => {
    const app = buildTestApp();
    const res = await request(app).post('/api/v4/declarations/sync/run').send({});
    expect(res.status).toBe(401);
  });

  it('thiếu quyền syncManage: 403', async () => {
    const app = buildTestApp();
    const res = await asViewer(request(app).post('/api/v4/declarations/sync/run')).send({});
    expect(res.status).toBe(403);
  });

  it('hợp lệ: 202 started, khởi động run manual không chờ', async () => {
    const service = createFakeService();
    const app = buildTestApp({ service });
    const res = await asAdmin(request(app).post('/api/v4/declarations/sync/run')).send({});

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ ok: true, started: true });
    expect(service.run).toHaveBeenCalledTimes(1);
    expect(service.run.mock.calls[0][0]).toBe('manual');
  });

  it('nhân viên được cấp quyền syncManage (không cần vai trò quản lý): 202 và thấy trạng thái riêng tư', async () => {
    const service = createFakeService({ state: stateOf({ consecutiveFailures: 1, lastError: 'loi rieng' }) });
    const app = buildTestApp({ service });
    const asStaffSync = (req) => req.set('Cookie', ['kpi_session=tok-staff-sync']);

    const run = await asStaffSync(request(app).post('/api/v4/declarations/sync/run')).send({});
    expect(run.status).toBe(202);
    expect(service.run).toHaveBeenCalledTimes(1);

    const status = await asStaffSync(request(app).get('/api/v4/declarations/sync/status'));
    expect(status.body.lastError).toBe('loi rieng');

    const ack = await asStaffSync(request(app).post('/api/v4/declarations/sync/inbox/ack')).send({ kind: 'sync_failed' });
    expect(ack.status).not.toBe(403);
  });

  it('đang busy: 409 sync_busy với câu tiếng Việt', async () => {
    const service = createFakeService({ running: true });
    const app = buildTestApp({ service });
    const res = await asAdmin(request(app).post('/api/v4/declarations/sync/run')).send({});

    expect(res.status).toBe(409);
    expect(res.body.error?.code ?? res.body.code).toBe('sync_busy');
    expect(JSON.stringify(res.body)).toContain('Đang có một lượt đồng bộ chạy');
    expect(service.run).not.toHaveBeenCalled();
  });

  it('không có service (SQLite): 400', async () => {
    const app = buildTestApp({ withService: false });
    const res = await asAdmin(request(app).post('/api/v4/declarations/sync/run')).send({});
    expect(res.status).toBe(400);
  });
});

describe('GET /api/v4/declarations/sync/inbox (design 6.6)', () => {
  it('chưa đăng nhập: 401', async () => {
    const res = await request(buildTestApp()).get('/api/v4/declarations/sync/inbox');
    expect(res.status).toBe(401);
  });

  it('user không quyền: items rỗng count 0', async () => {
    const service = createFakeService({
      state: stateOf({
        consecutiveFailures: 3,
        lastAttemptAt: '2026-10-26T03:00:00.000Z',
        lastError: 'Đồng bộ ECUS không chạy được: timeout',
      }),
    });
    const res = await asViewer(request(buildTestApp({ service })).get('/api/v4/declarations/sync/inbox'));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, items: [], count: 0 });
  });

  it('user có quyền: thấy sync_failed khi lỗi >= 2 lần liên tiếp', async () => {
    const service = createFakeService({
      state: stateOf({
        consecutiveFailures: 3,
        lastAttemptAt: '2026-10-26T03:00:00.000Z',
        lastError: 'Đồng bộ ECUS không chạy được: timeout',
      }),
    });
    const res = await asAdmin(request(buildTestApp({ service })).get('/api/v4/declarations/sync/inbox'));

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect(res.body.items[0].kind).toBe('sync_failed');
    expect(res.body.items[0].text).toBe('Đồng bộ ECUS lỗi 3 lần liên tiếp. Đồng bộ ECUS không chạy được: timeout');
  });

  it('late_arrivals: gộp months mới nhất trước', async () => {
    const service = createFakeService({
      state: stateOf({
        lateArrivals: [
          { at: '2026-10-26T03:00:00.000Z', months: [{ month: '2026-10', count: 12 }] },
          { at: '2026-09-26T03:00:00.000Z', months: [{ month: '2026-09', count: 2 }] },
        ],
      }),
    });
    const res = await asAdmin(request(buildTestApp({ service })).get('/api/v4/declarations/sync/inbox'));

    expect(res.status).toBe(200);
    const item = res.body.items.find((entry) => entry.kind === 'late_arrivals');
    expect(item).toBeTruthy();
    expect(item.text).toBe('Đã bổ sung 14 tờ khai về muộn: tháng 10/2026 (12 tờ), tháng 9/2026 (2 tờ).');
  });

  it('ack sync_failed rồi: item bị che tới khi attempt mới hơn', async () => {
    const service = createFakeService({
      state: stateOf({
        consecutiveFailures: 3,
        lastAttemptAt: '2026-10-26T03:00:00.000Z',
        lastError: 'e',
        ackFailureAt: '2026-10-26T04:00:00.000Z',
      }),
    });
    const res = await asAdmin(request(buildTestApp({ service })).get('/api/v4/declarations/sync/inbox'));
    expect(res.body.items.find((entry) => entry.kind === 'sync_failed')).toBeUndefined();

    service.planInputs.mockImplementation(async () => ({
      config: configOf(),
      state: stateOf({
        consecutiveFailures: 4,
        lastAttemptAt: '2026-10-26T05:00:00.000Z',
        lastError: 'e',
        ackFailureAt: '2026-10-26T04:00:00.000Z',
      }),
      nowIso: '2026-10-26T05:30:00.000Z',
    }));
    const res2 = await asAdmin(request(buildTestApp({ service })).get('/api/v4/declarations/sync/inbox'));
    expect(res2.body.items.find((entry) => entry.kind === 'sync_failed')).toBeTruthy();
  });
});

describe('POST /api/v4/declarations/sync/inbox/ack (design 6.6)', () => {
  it('chưa đăng nhập: 401; thiếu quyền: 403', async () => {
    const app = buildTestApp();
    expect((await request(app).post('/api/v4/declarations/sync/inbox/ack').send({ kind: 'sync_failed' })).status).toBe(401);
    expect((await asViewer(request(app).post('/api/v4/declarations/sync/inbox/ack')).send({ kind: 'sync_failed' })).status).toBe(403);
  });

  it('hợp lệ: gọi service.acknowledge đúng kind', async () => {
    const service = createFakeService();
    const app = buildTestApp({ service });
    const res = await asAdmin(request(app).post('/api/v4/declarations/sync/inbox/ack')).send({ kind: 'late_arrivals' });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(service.acknowledge).toHaveBeenCalledWith('late_arrivals');
  });

  it('kind sai: 400', async () => {
    const service = createFakeService();
    const app = buildTestApp({ service });
    const res = await asAdmin(request(app).post('/api/v4/declarations/sync/inbox/ack')).send({ kind: 'whatever' });
    expect(res.status).toBe(400);
    expect(service.acknowledge).not.toHaveBeenCalled();
  });
});
