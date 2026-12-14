import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { buildDeclarationsRouter } from '../../server-v4/src/modules/declarations/declarationsRoutes.ts';
import { PUBLIC_VIEWER_ENV } from '../../server-v4/src/modules/auth/publicViewer.ts';
import {
  applyDeclarationPatch,
} from '../../server-v4/src/modules/declarations/declarationsStore.ts';

function record(overrides) {
  return {
    so_tk: '30921000001',
    so_tk_full: '30921000001',
    branch: 'HCM',
    declared_at: '2026-11-05',
    date: '2026-11-05',
    mst: '0300000001',
    company_name: 'Công ty Gamma',
    customs_type_code: 'A11',
    item_count: 3,
    nhan_vien: 'Đặng Thu Hà',
    staff_name_snapshot: 'Đặng Thu Hà',
    team: 'Tổ 1',
    team_name_snapshot: 'Tổ 1',
    is_export: false,
    co_line_count: 0,
    reviewed: false,
    licenseSourceCodes: [],
    licenseRuleStamp: '',
    ...overrides,
  };
}

const ROWS = [
  record({ so_tk: '30921000001', so_tk_full: '30921000001', declared_at: '2026-11-05', date: '2026-11-05' }),
  record({
    so_tk: '30921000002',
    so_tk_full: '30921000002',
    declared_at: '2026-11-10',
    date: '2026-11-10',
    mst: '0300000002',
    reviewed: true,
  }),
  record({
    so_tk: '30921000003',
    so_tk_full: '30921000003',
    declared_at: '2026-11-12',
    date: '2026-11-12',
    mst: '0300000003',
    nhan_vien: 'Lê Thị Mai',
    staff_name_snapshot: 'Lê Thị Mai',
    team: 'Tổ 2',
    team_name_snapshot: 'Tổ 2',
  }),
];

function createDummyDomainModule(id, basePath) {
  return { id, name: id, version: '4.0.0', basePath, dependencies: [] };
}

function createDeclarationsReader(rows) {
  return {
    getSourceKind: () => 'relational-store',
    getHotPathKeys: () => [],
    getLegacyDbFile: () => null,
    readDeclarationRows: async () => JSON.parse(JSON.stringify(rows)),
  };
}

/** Store trong bo nho: ap patch that bang applyDeclarationPatch va ghi event update. */
function createWorkingStore(rows) {
  const state = new Map();
  for (const row of rows) {
    const key = `${row.so_tk}_${row.branch || 'HCM'}`;
    state.set(key, { ...row });
  }
  const events = new Map();
  return {
    state,
    events,
    readEcusSyncConfig: async () => null,
    writeEcusSyncConfig: async () => {},
    readCoCodeConfig: async () => null,
    writeCoCodeConfig: async () => {},
    readCoDiscrepancyConfig: async () => null,
    writeCoDiscrepancyConfig: async () => {},
    readCoDiscrepancyState: async () => null,
    writeCoDiscrepancyState: async () => {},
    listImportAlerts: async () => [],
    readImportAlertConfig: async () => null,
    writeImportAlertConfig: async () => {},
    markImportAlertsReviewed: async () => ({ updated: 0 }),
    unmarkImportAlertsReviewed: async () => ({ updated: 0 }),
    readDeclarationAlertConfig: async () => null,
    writeDeclarationAlertConfig: async () => {},
    readDeclarationAlertState: async () => null,
    writeDeclarationAlertState: async () => {},
    markDeclarationsReviewed: async () => ({ updated: 0 }),
    unmarkDeclarationsReviewed: async () => ({ updated: 0 }),
    listDeletedDeclarations: async () => [],
    async patchDeclaration(target, normalizedPatch, actor) {
      const current = state.get(target.key) ?? target.current;
      const result = applyDeclarationPatch(current, normalizedPatch);
      const next = { ...current, ...result.nextRecord };
      state.set(target.key, next);
      const list = events.get(target.key) ?? [];
      list.push({
        id: `ev-${list.length + 1}`,
        kind: 'update',
        timestamp: '2026-12-05T03:00:11.000Z',
        actor: actor?.username ?? 'tester',
        changes: result.historyChanges ?? [],
      });
      events.set(target.key, list);
      return next;
    },
    async listDeclarationEvents(target) {
      return events.get(target.key) ?? [];
    },
  };
}

function createLifecycleStore() {
  return {
    softDelete: async () => [],
    restore: async () => [],
    hardDelete: async () => [],
    resolveDuplicates: async () => ({
      deleteGroups: 0,
      reviewGroups: 0,
      removed: 0,
      marked: 0,
      skippedReviewLocked: 0,
    }),
    readDuplicateReviewMarks: async () => ({}),
  };
}

function accountOf(username, permissions) {
  return {
    username,
    role: 'admin',
    name: username,
    passwordHash: 'x',
    permissions: {
      importEdit: false,
      accountManage: false,
      ...permissions,
    },
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
  };
}

/** authStore gia: token 'tok-admin' co quyen importEdit; 'tok-viewer' khong co quyen sua. */
function createAuthStore() {
  const sessions = {
    'tok-admin': { username: 'admin', expiresAt: Date.now() + 60000 },
    'tok-viewer': { username: 'viewer', expiresAt: Date.now() + 60000 },
    'tok-overrider': { username: 'overrider', expiresAt: Date.now() + 60000 },
  };
  const accounts = [
    accountOf('admin', { importEdit: true }),
    accountOf('viewer', {}),
    accountOf('overrider', { importEdit: true, dataOverride: true }),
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

function createTeamsReader() {
  return {
    getSourceKind: () => 'relational-store',
    getHotPathKeys: () => [],
    getLegacyDbFile: () => null,
    readTeamRoster: async () => ({
      teams: [
        { id: 't1', name: 'Tổ 1', members: [{ id: 'm1', name: 'Đặng Thu Hà' }] },
        { id: 't2', name: 'Tổ 2', members: [{ id: 'm2', name: 'Lê Thị Mai' }] },
      ],
      formerTeams: [],
      memberships: [],
      departed: [],
    }),
  };
}

function buildTestApp({ rows = ROWS, store, slipsByDeclaration, withTeams = true } = {}) {
  const app = express();
  app.use(express.json());
  const module_ = createDummyDomainModule('declarations', '/api/v4/declarations');
  const router = buildDeclarationsRouter(
    module_,
    createDeclarationsReader(rows),
    store ?? createWorkingStore(rows),
    createAuthStore(),
    {
      lifecycleStore: createLifecycleStore(),
      ...(withTeams ? { teamsReader: createTeamsReader() } : {}),
      ...(slipsByDeclaration ? { slipsByDeclaration } : {}),
    },
  );
  app.use(module_.basePath, router);
  return app;
}

function asAdmin(req) {
  return req.set('Cookie', ['kpi_session=tok-admin']);
}

function asOverrider(req) {
  return req.set('Cookie', ['kpi_session=tok-overrider']);
}

describe('GET /api/v4/declarations/detail (design 4.1)', () => {
  const originalEnv = process.env[PUBLIC_VIEWER_ENV];
  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env[PUBLIC_VIEWER_ENV];
    } else {
      process.env[PUBLIC_VIEWER_ENV] = originalEnv;
    }
  });

  it('chi tiet mot key quen thuoc: co row dung shape trang, events da map, slips tu port', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const slipsByDeclaration = async (numbers) => {
      expect(numbers).toContain('30921000001');
      return [
        { id: 's1', month: '2026-11', staffName: 'Lê Thị Mai', label: 'Hỗ trợ', points: 14.5, status: 'approved' },
      ];
    };
    const app = buildTestApp({ slipsByDeclaration });
    // tao mot event bang cach patch truoc
    await asAdmin(request(app).patch('/api/v4/declarations/30921000001_HCM')).send({ team: 'Tổ 9' });
    const res = await asAdmin(request(app).get('/api/v4/declarations/detail?key=30921000001_HCM'));
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.row).toBeTruthy();
    expect(res.body.row.key).toBe('30921000001_HCM');
    expect(res.body.row.operator).toBeNull();
    expect(res.body.row).toHaveProperty('licenseReconcileState');
    expect(res.body.eventsHidden).toBe(false);
    expect(Array.isArray(res.body.events)).toBe(true);
    expect(res.body.events.length).toBeGreaterThan(0);
    const [first] = res.body.events;
    expect(first.at).toBe('2026-12-05T03:00:11.000Z');
    expect(first.actor).toBe('admin');
    expect(first.type).toBe('patch');
    expect(Array.isArray(first.changes)).toBe(true);
    expect(first.changes[0]).toHaveProperty('field');
    expect(res.body.slips).toHaveLength(1);
    expect(res.body.slips[0]).toMatchObject({ id: 's1', month: '2026-11', points: 14.5, status: 'approved' });
  });

  it('khach chi-xem: events rong va eventsHidden true, van co row va slips', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp({ slipsByDeclaration: async () => [] });
    const res = await request(app).get('/api/v4/declarations/detail?key=30921000001_HCM');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.row).toBeTruthy();
    expect(res.body.events).toEqual([]);
    expect(res.body.eventsHidden).toBe(true);
    expect(Array.isArray(res.body.slips)).toBe(true);
  });

  it('key khong ton tai: 404 "Không tìm thấy tờ khai."', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const res = await request(app).get('/api/v4/declarations/detail?key=00000000000_XXX');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Không tìm thấy tờ khai.');
  });
});

describe('POST /api/v4/declarations/bulk (design 4.2)', () => {
  const originalEnv = process.env[PUBLIC_VIEWER_ENV];
  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env[PUBLIC_VIEWER_ENV];
    } else {
      process.env[PUBLIC_VIEWER_ENV] = originalEnv;
    }
  });

  it('k2 da ra soat + actor khong phai quan tri, k3 da la cua Mai: changed 1, skippedReviewed 1, unchanged 1', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const res = await asAdmin(request(app).post('/api/v4/declarations/bulk')).send({
      keys: ['30921000001_HCM', '30921000002_HCM', '30921000003_HCM'],
      patch: { nhan_vien: 'Lê Thị Mai' },
    });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.changed).toBe(1);
    expect(res.body.skippedReviewed).toBe(1);
    expect(res.body.unchanged).toBe(1);
    expect(res.body.failed).toEqual([]);
  });

  it('P4: actor importEdit + dataOverride sua hang loat 2 to (mot da ra soat): changed 2, khong bi khoa', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const res = await asOverrider(request(app).post('/api/v4/declarations/bulk')).send({
      keys: ['30921000001_HCM', '30921000002_HCM'],
      patch: { nhan_vien: 'Lê Thị Mai' },
    });
    expect(res.status).toBe(200);
    expect(res.body.changed).toBe(2);
    expect(res.body.skippedReviewed).toBe(0);
  });

  it('mot to da ra soat (form chi tiet) + actor chi co importEdit: sua tay duoc, changed 1 (QD Lan 2026-12-13)', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const res = await asAdmin(request(app).post('/api/v4/declarations/bulk')).send({
      keys: ['30921000002_HCM'],
      patch: { nhan_vien: 'Lê Thị Mai' },
    });
    expect(res.status).toBe(200);
    expect(res.body.changed).toBe(1);
    expect(res.body.skippedReviewed).toBe(0);
  });

  it('patch nhan_vien khong kem team: team cua k1 mang theo "Tổ 2" theo timeline ngay dang ky', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const store = createWorkingStore(ROWS);
    const app = buildTestApp({ store });
    const res = await asAdmin(request(app).post('/api/v4/declarations/bulk')).send({
      keys: ['30921000001_HCM'],
      patch: { nhan_vien: 'Lê Thị Mai' },
    });
    expect(res.status).toBe(200);
    expect(res.body.changed).toBe(1);
    const saved = store.state.get('30921000001_HCM');
    expect(saved.nhan_vien).toBe('Lê Thị Mai');
    expect(saved.team).toBe('Tổ 2');
  });

  it('501 keys: 400 "Mỗi lần xử lý tối đa 500 tờ khai."', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const keys = [];
    for (let index = 0; index < 501; index += 1) {
      keys.push(`k${index}`);
    }
    const res = await asAdmin(request(app).post('/api/v4/declarations/bulk')).send({
      keys,
      patch: { nhan_vien: 'Lê Thị Mai' },
    });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Mỗi lần xử lý tối đa 500 tờ khai.');
  });

  it('khong co phien: 401 (ke ca khi public viewer bat, vi bulk la POST ghi du lieu)', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const res = await request(app).post('/api/v4/declarations/bulk').send({
      keys: ['30921000001_HCM'],
      patch: { nhan_vien: 'Lê Thị Mai' },
    });
    expect(res.status).toBe(401);
  });

  it('phien khong co quyen sua: 403', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const res = await request(app)
      .post('/api/v4/declarations/bulk')
      .set('Cookie', ['kpi_session=tok-viewer'])
      .send({
        keys: ['30921000001_HCM'],
        patch: { nhan_vien: 'Lê Thị Mai' },
      });
    expect(res.status).toBe(403);
  });

  it('patch rong: 400 "Thiếu danh sách tờ khai hoặc nội dung thay đổi."', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const res = await asAdmin(request(app).post('/api/v4/declarations/bulk')).send({
      keys: ['30921000001_HCM'],
      patch: {},
    });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Thiếu danh sách tờ khai hoặc nội dung thay đổi.');
  });
});
