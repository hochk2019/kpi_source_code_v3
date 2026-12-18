import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import {
  ADMIN_ROLE,
  DEFAULT_ROLE,
  TEAM_LEAD_ROLE,
  getPermissionTemplate,
} from '../../packages/domain/src/accountRoles.js';
import { slipOptionKeyOf } from '../../packages/domain/src/slipPoints.js';
import { buildV4App } from '../../server-v4/src/index.ts';
import { DEFAULT_RULES } from '../../packages/domain/src/reportingKpiComputation.js';
import { kpiAdjustmentsModule } from '../../server-v4/src/modules/kpi-adjustments/kpi-adjustments.module.ts';
import { SqliteKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/sqliteKpiAdjustmentsStore.ts';

describe('server-v4 kpi adjustments route', () => {
  it('lists filtered KPI adjustments through the async adjustments seam', async () => {
    const adjustmentsReader = {
      readAdjustmentRows: vi.fn(async () => [
        {
          id: 'adj-approved',
          category: 'support_dynamic',
          staffName: 'Lan',
          teamName: 'Blue Team',
          month: '2026-02',
          status: 'approved',
          totalPoints: 2.5,
          quantity: 3,
          updatedAt: '2026-03-01T09:00:00.000Z',
        },
        {
          id: 'adj-pending',
          category: 'cancel_staff',
          staff: 'Lan',
          team: 'Blue Team',
          period: '2026-02-15',
          status: 'pending',
          total: -1.5,
          updatedAt: '2026-03-02T09:00:00.000Z',
        },
        {
          id: 'adj-rejected',
          category: 'support_dynamic',
          staffName: 'Minh',
          teamName: 'Red Team',
          month: '2026-01',
          status: 'rejected',
          totalPoints: 1,
        },
      ]),
    };
    const app = buildV4App({
      modules: [kpiAdjustmentsModule],
      persistence: {
        mode: 'postgres',
        sourceKind: 'relational-store',
        adjustmentsReader,
        adjustmentsStore: createAdjustmentsStoreStub(),
        authStore: createAuthStore([createAccount({ username: 'staff', role: DEFAULT_ROLE, name: 'Staff User' })]),
        dispose: async () => {},
      },
    });

    const response = await request(app)
      .get('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-staff'))
      .query({ month: '2026-02', staff: 'lan', team: 'blue', limit: 5 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      total: 2,
      summary: {
        pendingCount: 1,
        approvedCount: 1,
        rejectedCount: 0,
        totalPoints: 1,
        approvedPoints: 2.5,
      },
    });
    expect(response.body.data.items).toEqual([
      expect.objectContaining({
        id: 'adj-pending',
        category: 'cancel_staff',
        categoryLabel: 'Cancel Staff',
        month: '2026-02',
        status: 'pending',
        staffName: 'Lan',
        teamName: 'Blue Team',
        totalPoints: -1.5,
      }),
      expect.objectContaining({
        id: 'adj-approved',
        category: 'support_dynamic',
        categoryLabel: 'Support Dynamic',
        month: '2026-02',
        status: 'approved',
        staffName: 'Lan',
        teamName: 'Blue Team',
        totalPoints: 2.5,
      }),
    ]);
    expect(adjustmentsReader.readAdjustmentRows).toHaveBeenCalledTimes(1);
  });

  it('validates adjustment list queries', async () => {
    const app = buildV4App({
      modules: [kpiAdjustmentsModule],
      persistence: {
        mode: 'sqlite-dual-write',
        sourceKind: 'dual-write',
        adjustmentsReader: {
          readAdjustmentRows: async () => [],
        },
        adjustmentsStore: createAdjustmentsStoreStub(),
        authStore: createAuthStore([createAccount({ username: 'staff', role: DEFAULT_ROLE, name: 'Staff User' })]),
        dispose: async () => {},
      },
    });

    const response = await request(app)
      .get('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-staff'))
      .query({ month: '2026-2', status: 'draft' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'validation_error',
    });
  });

  it('requires an authenticated session for mutation routes', async () => {
    const app = buildV4App({
      modules: [kpiAdjustmentsModule],
      persistence: {
        mode: 'postgres',
        sourceKind: 'relational-store',
        adjustmentsReader: {
          readAdjustmentRows: async () => [],
        },
        adjustmentsStore: createAdjustmentsStoreStub(),
        authStore: createAuthStore([]),
        ...slipReaderStubs(),
        dispose: async () => {},
      },
    });

    const response = await request(app).post('/api/v4/kpi-adjustments').send({
      category: 'support_misc',
      month: '2026-02',
    });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: 'auth_required',
    });
  });

  it('owns adjustment writes and settings writes behind session-backed permissions', async () => {
    const store = createAdjustmentsStoreStub();
    const authStore = createAuthStore([
      createAccount({
        username: 'admin',
        role: ADMIN_ROLE,
        name: 'Admin User',
      }),
      createAccount({
        username: 'staff',
        role: DEFAULT_ROLE,
        name: 'Staff User',
        memberName: 'Staff User',
      }),
    ]);

    const app = buildV4App({
      modules: [kpiAdjustmentsModule],
      persistence: {
        mode: 'postgres',
        sourceKind: 'relational-store',
        adjustmentsReader: {
          readAdjustmentRows: async () => [],
        },
        adjustmentsStore: store,
        authStore,
        ...slipReaderStubs(),
        dispose: async () => {},
      },
    });

    const createResponse = await request(app)
      .post('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-staff'))
      .send({
        category: 'support_misc',
        month: '2026-02',
        staffName: 'Staff User',
        teamName: 'Blue Team',
        quantity: 2,
        unitPoints: 1.25,
        note: 'Need manual support credit',
      });

    // A3: máy chủ tự tính điểm — unitPoints và teamName do client gửi bị bỏ qua.
    expect(createResponse.status).toBe(201);
    expect(createResponse.body.data).toMatchObject({
      category: 'support_misc',
      month: '2026-02',
      staffName: 'Staff User',
      status: 'pending',
      unitPoints: 0.1,
      totalPoints: 0.2,
      teamName: 'Blue Team',
    });
    expect(store.createAdjustment).toHaveBeenCalledTimes(1);
    expect(store.createAdjustment.mock.calls[0][0]).toMatchObject({
      category: 'support_misc',
      month: '2026-02',
      status: 'pending',
      totalPoints: 0.2,
      createdBy: 'staff',
      updatedBy: 'staff',
    });

    const createdId = createResponse.body.data.id;

    const settingsReadResponse = await request(app)
      .get('/api/v4/kpi-adjustments/settings')
      .set(sessionHeaders('session-staff'));

    expect(settingsReadResponse.status).toBe(200);
    expect(settingsReadResponse.body.data.autoApprove.enabled).toBe(false);

    const forbiddenSettingsResponse = await request(app)
      .put('/api/v4/kpi-adjustments/settings')
      .set(sessionHeaders('session-staff'))
      .send({
        autoApprove: {
          enabled: true,
        },
      });

    expect(forbiddenSettingsResponse.status).toBe(403);
    expect(forbiddenSettingsResponse.body.error).toMatchObject({
      code: 'forbidden',
    });

    const settingsUpdateResponse = await request(app)
      .put('/api/v4/kpi-adjustments/settings')
      .set(sessionHeaders('session-admin'))
      .send({
        autoApprove: {
          enabled: true,
          note: 'Auto-approve staff submissions during QA',
        },
      });

    expect(settingsUpdateResponse.status).toBe(200);
    expect(settingsUpdateResponse.body.data).toMatchObject({
      updatedBy: 'admin',
      autoApprove: expect.objectContaining({
        enabled: true,
        updatedBy: 'admin',
        note: 'Auto-approve staff submissions during QA',
      }),
    });
    expect(store.writeSettings).toHaveBeenCalledTimes(1);

    const autoApprovedCreateResponse = await request(app)
      .post('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-staff'))
      .send({
        category: 'support_misc',
        month: '2026-03',
        staffName: 'Staff User',
        quantity: 1,
        note: 'Hỗ trợ ca đêm',
      });

    expect(autoApprovedCreateResponse.status).toBe(201);
    expect(autoApprovedCreateResponse.body.data).toMatchObject({
      status: 'approved',
      totalPoints: 0.1,
    });
    expect(store.createAdjustment).toHaveBeenCalledTimes(2);
    expect(store.createAdjustment.mock.calls[1][0]).toMatchObject({
      status: 'approved',
      approvedBy: 'admin',
      totalPoints: 0.1,
    });

    // A3: PATCH không nhận status — muốn duyệt phải qua POST /:id/status.
    const patchResponse = await request(app)
      .patch(`/api/v4/kpi-adjustments/${createdId}`)
      .set(sessionHeaders('session-admin'))
      .send({
        status: 'approved',
        note: 'Approved after review',
      });

    expect(patchResponse.status).toBe(200);
    expect(patchResponse.body.data).toMatchObject({
      id: createdId,
      status: 'pending',
      note: 'Approved after review',
    });
    expect(store.updateAdjustment).toHaveBeenCalledTimes(1);
    expect(store.updateAdjustment.mock.calls[0][0]).toMatchObject({
      id: createdId,
      status: 'pending',
      updatedBy: 'admin',
    });
  });
});

const TEST_CSRF_TOKEN = 'test-csrf-token';

function sessionHeaders(sessionToken) {
  return {
    Cookie: `kpi_session=${sessionToken}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    'X-CSRF-Token': TEST_CSRF_TOKEN,
  };
}
// kpi-adjustments-upgrade A3: ghi phiếu cần trang Tổ đội (chọn tổ, tên gọi khác) và tờ khai.
// 'Staff User' ở Blue Team suốt mọi tháng để phiếu của staff luôn hợp lệ.
const ROUTE_ROSTER = {
  version: 1,
  teams: [
    { id: 't-blue', name: 'Blue Team', members: [ { id: 'm-staff', name: 'Staff User' } ] },
  ],
  memberships: [ { memberId: 'm-staff', teamId: 't-blue', from: null, to: null } ],
};

function slipReaderStubs() {
  return {
    teamsReader: { readTeamRoster: async () => ROUTE_ROSTER },
    declarationsReader: { readDeclarationRows: async () => [] },
    kpiRulesReader: {
      readRuleCollection: async () => ({
        activeId: 'route-default',
        sets: [{ id: 'route-default', ...DEFAULT_RULES }],
        timeline: [{ effectiveFrom: null, rules: DEFAULT_RULES }],
      }),
    },
  };
}

function createAdjustmentsStoreStub() {
  const records = new Map();
  let catalogDoc = null;
  const catalogVersions = [];
  let settings = {
    categories: {},
    updatedAt: null,
    updatedBy: null,
    autoApprove: {
      enabled: false,
      note: null,
      updatedAt: null,
      updatedBy: null,
    },
  };

  return {
    readAdjustmentById: vi.fn(async (id) => clone(records.get(id) ?? null)),
    createAdjustment: vi.fn(async (record) => {
      records.set(record.id, clone(record));
      return clone(record);
    }),
    updateAdjustment: vi.fn(async (record) => {
      records.set(record.id, clone(record));
      return clone(record);
    }),
    readSettings: vi.fn(async () => clone(settings)),
    writeSettings: vi.fn(async (nextSettings) => {
      settings = clone(nextSettings);
      return clone(settings);
    }),
    readSlipCatalogDocument: vi.fn(async () => (catalogDoc ? clone(catalogDoc) : null)),
    hasSlipCatalogDocument: vi.fn(async () => Boolean(catalogDoc && catalogDoc.version > 0)),
    saveSlipCatalogDocument: vi.fn(async (payload) => {
      catalogDoc = clone(payload.catalog);
      catalogVersions.push({
        version: payload.version,
        savedAt: payload.savedAt,
        savedBy: payload.savedBy,
        note: payload.note,
        changes: payload.changes.slice(),
        snapshot: clone(payload.catalog),
      });
    }),
    listSlipCatalogVersions: vi.fn(async () =>
      catalogVersions
        .slice()
        .sort((a, b) => b.version - a.version)
        .map((entry) => ({
          version: entry.version,
          savedAt: entry.savedAt,
          savedBy: entry.savedBy,
          note: entry.note,
          changeCount: entry.changes.length,
        })),
    ),
    readSlipCatalogVersion: vi.fn(async (version) => {
      const entry = catalogVersions.find((v) => v.version === version);
      if (!entry) return null;
      return {
        version: entry.version,
        savedAt: entry.savedAt,
        savedBy: entry.savedBy,
        note: entry.note,
        changes: entry.changes.slice(),
      };
    }),
    readSlipCatalogSnapshot: vi.fn(async (version) => {
      const entry = catalogVersions.find((v) => v.version === version);
      return entry ? clone(entry.snapshot) : null;
    }),
    countSlipUsageByOptionKey: vi.fn(async () => {
      const usage = {};
      for (const record of records.values()) {
        if (record.deletedAt) continue;
        const key = slipOptionKeyOf(record.category, record.licenseCode) || record.category;
        usage[key] = (usage[key] ?? 0) + 1;
      }
      return usage;
    }),
    softDeleteAdjustment: vi.fn(async (input) => {
      const record = records.get(input.id);
      if (!record || record.deletedAt || (record.version ?? 1) !== input.expectedVersion) {
        throw new Error('version_conflict');
      }
      records.set(input.id, {
        ...record,
        deletedAt: input.deletedAt,
        deletedBy: input.actor,
        version: input.expectedVersion + 1,
        history: [...(record.history ?? []), input.historyEntry],
      });
      return {
        id: input.id,
        deletedAt: input.deletedAt,
        deletedBy: input.actor,
        version: input.expectedVersion + 1,
      };
    }),
  };
}

function createAuthStore(accounts) {
  const sessions = new Map(
    accounts.map((account) => [
      `session-${account.username}`,
      {
        token: `session-${account.username}`,
        username: account.username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
      },
    ]),
  );

  return {
    async listAccounts() {
      return clone(accounts);
    },
    async saveAccounts() {},
    async readSession(token) {
      return clone(sessions.get(token) ?? null);
    },
    async createSession(username) {
      const session = {
        token: `session-${username}`,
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

function createAccount({ username, role, name, memberName = null }) {
  return {
    username,
    passwordHash: 'unused-for-route-tests',
    role,
    name,
    permissions: getPermissionTemplate(role),
    memberId: null,
    memberName,
    teamId: null,
    teamName: null,
    updatedAt: '2026-03-14T00:00:00.000Z',
  };
}

function clone(value) {
  return value === null ? null : JSON.parse(JSON.stringify(value));
}

// v4-save-paths 5.7: POST /:id/status (KT-01), DELETE /:id (KT-02), expectedVersion ở PATCH.
function createStatefulAdjustmentsStore() {
  const records = new Map();
  const base = createAdjustmentsStoreStub();
  return {
    ...base,
    records,
    readAdjustmentById: vi.fn(async (id) => {
      const row = records.get(id);
      return row && !row.deletedAt ? clone(row) : null;
    }),
    createAdjustment: vi.fn(async (record) => {
      records.set(record.id, clone(record));
      return clone(record);
    }),
    updateAdjustment: vi.fn(async (record) => {
      const current = records.get(record.id);
      if (!current || current.deletedAt || (current.version ?? 1) !== record.version - 1) throw new Error('version_conflict');
      records.set(record.id, clone(record));
      return clone(record);
    }),
    softDeleteAdjustment: vi.fn(async (input) => {
      const current = records.get(input.id);
      if (!current || current.deletedAt || (current.version ?? 1) !== input.expectedVersion) throw new Error('version_conflict');
      records.set(input.id, { ...current, deletedAt: input.deletedAt, deletedBy: input.actor, version: input.expectedVersion + 1 });
      return { id: input.id, deletedAt: input.deletedAt, deletedBy: input.actor, version: input.expectedVersion + 1 };
    }),
  };
}

function buildLifecycleApp(store = createStatefulAdjustmentsStore()) {
  const authStore = createAuthStore([
    createAccount({ username: 'staff', role: DEFAULT_ROLE, name: 'Staff User', memberName: 'Staff User' }),
    createAccount({ username: 'lead', role: TEAM_LEAD_ROLE, name: 'Lead User' }),
  ]);
  const app = buildV4App({
    modules: [kpiAdjustmentsModule],
    persistence: {
      mode: 'postgres',
      sourceKind: 'relational-store',
      adjustmentsReader: { readAdjustmentRows: async () => [] },
      adjustmentsStore: store,
      authStore,
      ...slipReaderStubs(),
      dispose: async () => {},
    },
  });
  const createAs = async (username, body = {}) => {
    const response = await request(app).post('/api/v4/kpi-adjustments').set(sessionHeaders(`session-${username}`))
      .send({ category: 'support_misc', month: '2026-11', quantity: 1, staffName: 'Staff User', note: 'Ghi chú gốc', ...body });
    expect(response.status).toBe(201);
    return response.body.data;
  };
  return { app, store, createAs };
}

describe('server-v4 kpi adjustments status and delete routes (v4-save-paths 5.7)', () => {
  const tempDirs = [];
  afterEach(() => {
    while (tempDirs.length) fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  });

  it('khai báo hai route mới trong catalog', () => {
    const routes = kpiAdjustmentsModule.routeGroups.flatMap((group) => group.routes).map((route) => `${route.method} ${route.path}`);
    expect(routes).toContain('POST /:adjustmentId/status');
    expect(routes).toContain('DELETE /:adjustmentId');
  });

  it('đổi trạng thái: cần đăng nhập, cần quyền duyệt, lý do nằm trong lịch sử, chặn tự duyệt', async () => {
    const { app, createAs } = buildLifecycleApp();
    const created = await createAs('staff');
    expect(created).toMatchObject({ createdBy: 'staff', version: 1 });
    const url = `/api/v4/kpi-adjustments/${created.id}/status`;

    const anonymous = await request(app).post(url).send({ status: 'rejected' });
    expect(anonymous.status).toBe(401);

    const byStaff = await request(app).post(url).set(sessionHeaders('session-staff')).send({ status: 'rejected' });
    expect(byStaff.status).toBe(403);
    expect(byStaff.body.error.message).toBe('Bạn không có quyền duyệt phiếu điểm.');

    const invalid = await request(app).post(url).set(sessionHeaders('session-lead')).send({ status: 'xyz' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error).toMatchObject({ code: 'invalid_request', message: 'Trạng thái phiếu điểm không hợp lệ.' });

    const rejected = await request(app).post(url).set(sessionHeaders('session-lead'))
      .send({ status: 'rejected', reason: 'Thiếu chứng từ', expectedVersion: 1 });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data).toMatchObject({
      id: created.id, status: 'rejected', note: 'Ghi chú gốc', version: 2, createdBy: 'staff', updatedBy: 'lead', rejectedBy: 'lead',
    });
    const last = rejected.body.data.history.at(-1);
    expect(last).toMatchObject({ action: 'status.rejected', detail: 'Thiếu chứng từ', actor: 'lead' });
    expect(rejected.body.data.history.every((entry) => typeof entry.ts === 'string' && entry.ts)).toBe(true);

    const own = await createAs('lead');
    const self = await request(app).post(`/api/v4/kpi-adjustments/${own.id}/status`).set(sessionHeaders('session-lead')).send({ status: 'approved' });
    expect(self.status).toBe(403);
    expect(self.body.error).toMatchObject({ code: 'self_approval_forbidden', message: 'Bạn không thể tự duyệt phiếu do mình tạo.' });
  });

  it('xóa: người tạo khi còn chờ duyệt, người duyệt xóa mọi phiếu', async () => {
    const { app, store, createAs } = buildLifecycleApp();

    const pending = await createAs('staff');
    const deleted = await request(app).delete(`/api/v4/kpi-adjustments/${pending.id}`).query({ expectedVersion: 1 }).set(sessionHeaders('session-staff'));
    expect(deleted.status).toBe(200);
    expect(deleted.body.data).toMatchObject({ deleted: true, id: pending.id, deletedBy: 'staff' });
    expect(typeof deleted.body.data.deletedAt).toBe('string');
    expect(store.records.get(pending.id).deletedAt).toBeTruthy();

    const again = await request(app).delete(`/api/v4/kpi-adjustments/${pending.id}`).set(sessionHeaders('session-staff'));
    expect(again.status).toBe(404);

    const approved = await createAs('staff');
    const approve = await request(app).post(`/api/v4/kpi-adjustments/${approved.id}/status`).set(sessionHeaders('session-lead')).send({ status: 'approved' });
    expect(approve.status).toBe(200);
    const byCreator = await request(app).delete(`/api/v4/kpi-adjustments/${approved.id}`).set(sessionHeaders('session-staff'));
    expect(byCreator.status).toBe(403);
    expect(byCreator.body.error).toMatchObject({ code: 'delete_forbidden', message: 'Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt hoặc bị từ chối.' });

    const byLead = await request(app).delete(`/api/v4/kpi-adjustments/${approved.id}`).set(sessionHeaders('session-lead'));
    expect(byLead.status).toBe(200);
    expect(byLead.body.data).toMatchObject({ deleted: true, deletedBy: 'lead' });

    const badVersion = await request(app).delete(`/api/v4/kpi-adjustments/${approved.id}`).query({ expectedVersion: 'abc' }).set(sessionHeaders('session-lead'));
    expect(badVersion.status).toBe(400);
    expect(badVersion.body.error.code).toBe('invalid_request');
  });

  it('PATCH với expectedVersion cũ trả 409', async () => {
    const { app, createAs } = buildLifecycleApp();
    const created = await createAs('staff');
    const first = await request(app).patch(`/api/v4/kpi-adjustments/${created.id}`).set(sessionHeaders('session-staff')).send({ note: 'Sửa lần 1', expectedVersion: 1 });
    expect(first.status).toBe(200);
    expect(first.body.data.version).toBe(2);

    const stale = await request(app).patch(`/api/v4/kpi-adjustments/${created.id}`).set(sessionHeaders('session-staff')).send({ note: 'Sửa lần 2', expectedVersion: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toMatchObject({
      code: 'version_conflict', message: 'Phiếu điểm đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.',
    });
  });

  it('chế độ SQLite dự phòng: xóa trả 501 kèm câu tiếng Việt', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpi-adj-route-'));
    tempDirs.push(dir);
    const { app, createAs } = buildLifecycleApp(new SqliteKpiAdjustmentsStore(path.join(dir, 'adjustments.sqlite')));
    const created = await createAs('staff');

    const response = await request(app).delete(`/api/v4/kpi-adjustments/${created.id}`).set(sessionHeaders('session-staff'));
    expect(response.status).toBe(501);
    expect(response.body.error).toMatchObject({
      code: 'persistence_unsupported', message: 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ xóa phiếu điểm.',
    });
  });
});

// A4 (spec kpi-adjustments-upgrade, design 4.1 va 4.2): rào đọc, GET /page, GET /inbox.
describe('server-v4 kpi adjustments read guard and page routes', () => {
  const PUBLIC_VIEWER_ENV = 'KPI_V4_PUBLIC_VIEWER';
  let savedEnv;

  const buildReadApp = () => buildV4App({
    modules: [kpiAdjustmentsModule],
    persistence: {
      mode: 'postgres',
      sourceKind: 'relational-store',
      adjustmentsReader: { readAdjustmentRows: async () => [] },
      adjustmentsStore: createAdjustmentsStoreStub(),
      authStore: createAuthStore([
        createAccount({ username: 'staff', role: DEFAULT_ROLE, name: 'Staff User', memberName: 'Staff User' }),
      ]),
      ...slipReaderStubs(),
      dispose: async () => {},
    },
  });

  afterEach(() => {
    if (savedEnv === undefined) {
      delete process.env[PUBLIC_VIEWER_ENV];
    } else {
      process.env[PUBLIC_VIEWER_ENV] = savedEnv;
    }
  });

  const viewerOff = () => {
    savedEnv = process.env[PUBLIC_VIEWER_ENV];
    delete process.env[PUBLIC_VIEWER_ENV];
  };
  const viewerOn = () => {
    savedEnv = process.env[PUBLIC_VIEWER_ENV];
    process.env[PUBLIC_VIEWER_ENV] = 'true';
  };

  it('GET / khong phien va che do khach tat: 401 auth_required', async () => {
    viewerOff();
    const response = await request(buildReadApp()).get('/api/v4/kpi-adjustments');
    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: 'auth_required',
      message: 'Bạn cần đăng nhập để xem phiếu điểm.',
    });
  });

  it('GET /page khong phien va che do khach tat: 401 auth_required', async () => {
    viewerOff();
    const response = await request(buildReadApp()).get('/api/v4/kpi-adjustments/page');
    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: 'auth_required',
      message: 'Bạn cần đăng nhập để xem phiếu điểm.',
    });
  });

  it('GET /page khong phien nhung che do khach bat: 200, viewer khach, autoApprove an', async () => {
    viewerOn();
    const response = await request(buildReadApp()).get('/api/v4/kpi-adjustments/page').query({ month: '2026-11' });
    expect(response.status).toBe(200);
    expect(response.body.data.viewer.kind).toBe('guest');
    expect(response.body.data.autoApprove).toEqual({ enabled: false, updatedBy: null, updatedAt: null });
    expect(response.body.data.month).toBe('2026-11');
    expect(response.body.data.types).toHaveLength(16);
  });

  it('GET /page co phien: 200, viewer la tai khoan dang nhap', async () => {
    viewerOff();
    const response = await request(buildReadApp())
      .get('/api/v4/kpi-adjustments/page')
      .set(sessionHeaders('session-staff'))
      .query({ month: '2026-11' });
    expect(response.status).toBe(200);
    expect(response.body.data.viewer.username).toBe('staff');
    expect(response.body.data.viewer.staffName).toBe('Staff User');
    expect(Array.isArray(response.body.data.items)).toBe(true);
    expect(Array.isArray(response.body.data.people)).toBe(true);
  });

  it('GET /inbox khong phien: 401 du che do khach bat', async () => {
    viewerOn();
    const response = await request(buildReadApp()).get('/api/v4/kpi-adjustments/inbox');
    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({ code: 'auth_required' });
  });

  it('GET /inbox co phien: 200 voi hinh dang hop thu', async () => {
    viewerOff();
    const response = await request(buildReadApp())
      .get('/api/v4/kpi-adjustments/inbox')
      .set(sessionHeaders('session-staff'));
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ pendingCount: 0, pending: [], rejected: [], count: 0 });
  });
});

// kpi-adjustments-upgrade A5 (design 4.3): tra cứu tờ khai cho form thêm phiếu.
describe('server-v4 kpi adjustments declaration lookup', () => {
  const DECLARATIONS = [
    {
      so_tk_full: '106712345670',
      so_tk: '10671234567',
      cong_ty: 'Công ty A',
      mst: '0101234567',
      nhan_vien: 'Staff User',
      date: '2026-11-15',
    },
  ];

  const readerAccount = () => {
    const account = createAccount({ username: 'viewer', role: DEFAULT_ROLE, name: 'Viewer User' });
    account.permissions = { ...account.permissions, adjustSubmit: false, adjustApprove: false };
    return account;
  };

  const buildLookupApp = (accounts) => buildV4App({
    modules: [kpiAdjustmentsModule],
    persistence: {
      mode: 'postgres',
      sourceKind: 'relational-store',
      adjustmentsReader: { readAdjustmentRows: async () => [] },
      adjustmentsStore: createAdjustmentsStoreStub(),
      authStore: createAuthStore(accounts),
      teamsReader: { readTeamRoster: async () => ROUTE_ROSTER },
      declarationsReader: { readDeclarationRows: async () => DECLARATIONS },
      dispose: async () => {},
    },
  });

  it('GET /declaration-lookup khong phien: 401 auth_required', async () => {
    const app = buildLookupApp([createAccount({ username: 'staff', role: DEFAULT_ROLE, name: 'Staff User' })]);
    const response = await request(app).get('/api/v4/kpi-adjustments/declaration-lookup').query({ q: '106712' });
    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({ code: 'auth_required' });
  });

  it('GET /declaration-lookup tai khoan khong quyen diem cong tru: 403 forbidden', async () => {
    const app = buildLookupApp([readerAccount()]);
    const response = await request(app)
      .get('/api/v4/kpi-adjustments/declaration-lookup')
      .set(sessionHeaders('session-viewer'))
      .query({ q: '106712' });
    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: 'forbidden',
      message: 'Bạn không có quyền thao tác phiếu điểm.',
    });
  });

  it('GET /declaration-lookup co quyen: 200, tim theo so to khai, duoi 3 ky tu thi rong', async () => {
    const app = buildLookupApp([
      createAccount({ username: 'staff', role: DEFAULT_ROLE, name: 'Staff User', memberName: 'Staff User' }),
    ]);
    const found = await request(app)
      .get('/api/v4/kpi-adjustments/declaration-lookup')
      .set(sessionHeaders('session-staff'))
      .query({ q: '106712' });
    expect(found.status).toBe(200);
    expect(found.body.data.items).toHaveLength(1);
    expect(found.body.data.items[0]).toMatchObject({
      soTk: '106712345670',
      month: '2026-11',
      company: 'Công ty A',
      mst: '0101234567',
      staffRaw: 'Staff User',
      staffName: 'Staff User',
      deleted: false,
      slips: [],
    });
    const short = await request(app)
      .get('/api/v4/kpi-adjustments/declaration-lookup')
      .set(sessionHeaders('session-staff'))
      .query({ q: '10' });
    expect(short.status).toBe(200);
    expect(short.body.data.items).toEqual([]);
  });
});
