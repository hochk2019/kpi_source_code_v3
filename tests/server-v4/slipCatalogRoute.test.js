import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import {
  ADMIN_ROLE,
  DEFAULT_ROLE,
  MANAGER_ROLE,
  TEAM_LEAD_ROLE,
  getPermissionTemplate,
} from '../../packages/domain/src/accountRoles.js';
import { buildDefaultSlipCatalog, normalizeSlipCatalog } from '../../packages/domain/src/slipCatalog.js';
import { buildV4App } from '../../server-v4/src/index.ts';
import { kpiAdjustmentsModule } from '../../server-v4/src/modules/kpi-adjustments/kpi-adjustments.module.ts';
import { SLIP_CATALOG_INIT_NOTE } from '../../server-v4/src/modules/kpi-adjustments/slipCatalogStoreShared.ts';

const TEST_CSRF = 'test-csrf';
const sessionHeaders = (token) => ({
  Cookie: `kpi_session=${token}; kpi_csrf=${TEST_CSRF}`,
  'X-CSRF-Token': TEST_CSRF,
});

const ROSTER = {
  version: 1,
  teams: [{ id: 't1', name: 'Blue Team', members: [{ id: 'm1', name: 'Staff User' }] }],
  memberships: [{ memberId: 'm1', teamId: 't1', from: null, to: null }],
};

function createAccount({ username, role, name, memberName = null }) {
  return {
    username,
    passwordHash: 'unused',
    role,
    name,
    permissions: getPermissionTemplate(role),
    memberId: memberName ? 'm1' : null,
    memberName,
    teamId: memberName ? 't1' : null,
    teamName: memberName ? 'Blue Team' : null,
    updatedAt: '2026-12-01T00:00:00.000Z',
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
      return structuredClone(accounts);
    },
    async saveAccounts() {},
    async readSession(token) {
      return structuredClone(sessions.get(token) ?? null);
    },
    async createSession(username) {
      const session = {
        token: `session-${username}`,
        username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
      };
      sessions.set(session.token, session);
      return structuredClone(session);
    },
    async deleteSession(token) {
      sessions.delete(token);
    },
    async deleteSessionsForUser(username) {
      for (const [token, session] of sessions.entries()) {
        if (session.username === username) sessions.delete(token);
      }
    },
  };
}

function createCatalogStore() {
  const records = new Map();
  let catalogDoc = null;
  const catalogVersions = [];
  let settings = {
    categories: {},
    updatedAt: null,
    updatedBy: null,
    autoApprove: { enabled: false, note: null, updatedAt: null, updatedBy: null },
  };
  const clone = (v) => structuredClone(v);
  return {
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
      records.set(record.id, clone(record));
      return clone(record);
    }),
    softDeleteAdjustment: vi.fn(async ({ id, deletedAt, actor, expectedVersion, historyEntry }) => {
      const current = records.get(id);
      if (!current || current.deletedAt || (current.version ?? 1) !== expectedVersion) throw new Error('version_conflict');
      records.set(id, {
        ...current,
        deletedAt,
        deletedBy: actor,
        version: expectedVersion + 1,
        history: [...(current.history ?? []), historyEntry],
      });
      return { id, deletedAt, deletedBy: actor, version: expectedVersion + 1 };
    }),
    readSettings: vi.fn(async () => clone(settings)),
    writeSettings: vi.fn(async (next) => {
      settings = clone(next);
      return clone(settings);
    }),
    readSlipCatalogDocument: vi.fn(async () => (catalogDoc ? clone(catalogDoc) : null)),
    hasSlipCatalogDocument: vi.fn(async () => Boolean(catalogDoc?.version > 0)),
    saveSlipCatalogDocument: vi.fn(async (payload) => {
      catalogDoc = clone(payload.catalog);
      if (!catalogVersions.some((v) => v.version === payload.version)) {
        catalogVersions.push({
          version: payload.version,
          savedAt: payload.savedAt,
          savedBy: payload.savedBy,
          note: payload.note,
          changes: payload.changes.slice(),
          snapshot: clone(payload.catalog),
        });
      }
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
        const key = record.category === 'license_support'
          ? `license_zb${(record.licenseCode || 'ZB99').replace('ZB', '').toLowerCase()}`
          : record.category;
        usage[key] = (usage[key] ?? 0) + 1;
      }
      return usage;
    }),
  };
}

function buildApp(store, accounts) {
  return buildV4App({
    modules: [kpiAdjustmentsModule],
    persistence: {
      mode: 'postgres',
      sourceKind: 'relational-store',
      adjustmentsReader: { readAdjustmentRows: async () => [...store.records.values()] },
      adjustmentsStore: store,
      authStore: createAuthStore(accounts),
      teamsReader: { readTeamRoster: async () => ROSTER },
      declarationsReader: { readDeclarationRows: async () => [] },
      kpiRulesReader: { readRuleCollection: async () => ({ timeline: [], sets: [] }) },
      dispose: async () => {},
    },
  });
}

const ACCOUNTS = [
  createAccount({ username: 'staff', role: DEFAULT_ROLE, name: 'Staff User', memberName: 'Staff User' }),
  createAccount({ username: 'lead', role: TEAM_LEAD_ROLE, name: 'Lead User' }),
  createAccount({ username: 'manager', role: MANAGER_ROLE, name: 'Manager User' }),
  createAccount({ username: 'admin', role: ADMIN_ROLE, name: 'Admin User' }),
];

describe('slip-type-catalog Lô S API', () => {
  it('S15 GET /catalog lần đầu khởi tạo v1', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    const response = await request(app).get('/api/v4/kpi-adjustments/catalog').set(sessionHeaders('session-manager'));
    expect(response.status).toBe(200);
    expect(response.body.data.catalog.version).toBe(1);
    expect(response.body.data.catalog.savedBy).toBe('Hệ thống');
    const versions = await request(app).get('/api/v4/kpi-adjustments/catalog/versions').set(sessionHeaders('session-manager'));
    expect(versions.body.data.versions[0]).toMatchObject({
      version: 1,
      savedBy: 'Hệ thống',
      note: SLIP_CATALOG_INIT_NOTE,
    });
  });

  it('S16 manager PUT đổi tên support_misc', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await request(app).get('/api/v4/kpi-adjustments/catalog').set(sessionHeaders('session-manager'));
    const base = normalizeSlipCatalog(await store.readSlipCatalogDocument());
    const types = base.types.map((t) => (t.key === 'support_misc' ? { ...t, name: 'Hỗ trợ việc khác' } : t));
    const put = await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: 1, groups: base.groups, types, note: '' });
    expect(put.status).toBe(200);
    expect(put.body.data.version.version).toBe(2);
    expect(put.body.data.version.changes[0]).toBe('Đổi tên: Hỗ trợ · Hỗ trợ khác → Hỗ trợ việc khác');
    const page = await request(app).get('/api/v4/kpi-adjustments/page').set(sessionHeaders('session-manager')).query({ month: '2026-11' });
    const misc = page.body.data.types.find((t) => t.optionKey === 'support_misc');
    expect(misc.name).toBe('Hỗ trợ việc khác');
  });

  it('S17 lead chỉ đổi mức được, đổi tên 403', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await request(app).get('/api/v4/kpi-adjustments/catalog').set(sessionHeaders('session-lead'));
    const base = normalizeSlipCatalog(await store.readSlipCatalogDocument());
    const unitOnly = base.types.map((t) => (t.key === 'support_fixed' ? { ...t, unit: 8 } : t));
    const ok = await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-lead'))
      .send({ baseVersion: 1, groups: base.groups, types: unitOnly });
    expect(ok.status).toBe(200);
    const renamed = base.types.map((t) => (t.key === 'support_misc' ? { ...t, name: 'Khác' } : t));
    const forbidden = await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-lead'))
      .send({ baseVersion: ok.body.data.version.version, groups: base.groups, types: renamed });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('forbidden_manage');
  });

  it('S18 staff PUT 403', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await request(app).get('/api/v4/kpi-adjustments/catalog').set(sessionHeaders('session-staff'));
    const base = normalizeSlipCatalog(await store.readSlipCatalogDocument());
    const types = base.types.map((t) => (t.key === 'support_fixed' ? { ...t, unit: 7 } : t));
    const response = await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-staff'))
      .send({ baseVersion: 1, groups: base.groups, types });
    expect(response.status).toBe(403);
  });

  it('S19 baseVersion cũ 409', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await request(app).get('/api/v4/kpi-adjustments/catalog').set(sessionHeaders('session-manager'));
    const base = normalizeSlipCatalog(await store.readSlipCatalogDocument());
    const types = base.types.map((t) => (t.key === 'support_fixed' ? { ...t, unit: 9 } : t));
    await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: 1, groups: base.groups, types });
    const conflict = await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: 1, groups: base.groups, types });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('catalog_conflict');
  });

  it('S20 PUT không đổi 400 no_changes', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await request(app).get('/api/v4/kpi-adjustments/catalog').set(sessionHeaders('session-manager'));
    const base = normalizeSlipCatalog(await store.readSlipCatalogDocument());
    const response = await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: 1, groups: base.groups, types: base.types });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('no_changes');
  });

  const initCatalog = async (app) => {
    await request(app).get('/api/v4/kpi-adjustments/catalog').set(sessionHeaders('session-manager'));
  };

  const readCatalogBase = async (store) => normalizeSlipCatalog(await store.readSlipCatalogDocument());

  const CUSTOM_S21 = {
    key: 'custom-s21',
    category: 'custom-s21',
    group: 'support',
    name: 'Đào tạo kiểm thử',
    kind: 'quantity',
    unit: 1,
    extraUnit: null,
    licenseCode: null,
    needsDeclaration: false,
    fault: null,
    noteRequired: true,
    deductDeclarationPoints: false,
    system: false,
    status: 'active',
    order: 120,
    aliases: [],
  };

  it('S21 custom type: điểm, tờ khai, ghi chú', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await initCatalog(app);
    const base = await readCatalogBase(store);
    const types = [...base.types, CUSTOM_S21];
    const saved = await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: 1, groups: base.groups, types });
    expect(saved.status).toBe(200);
    const ok = await request(app)
      .post('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-manager'))
      .send({
        category: 'custom-s21',
        month: '2026-11',
        quantity: 2,
        staffName: 'Staff User',
        note: 'Có ghi chú',
      });
    expect(ok.status).toBe(201);
    expect(ok.body.data.totalPoints).toBe(2);
    const base2 = await readCatalogBase(store);
    const withDecl = base2.types.map((t) => (t.key === 'custom-s21' ? { ...t, needsDeclaration: true } : t));
    await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: base2.version, groups: base2.groups, types: withDecl });
    const noRef = await request(app)
      .post('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-manager'))
      .send({ category: 'custom-s21', month: '2026-10', quantity: 1, staffName: 'Staff User', note: 'n' });
    expect(noRef.status).toBe(400);
    expect(noRef.body.error.code).toBe('reference_required');
    const noNote = await request(app)
      .post('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-manager'))
      .send({
        category: 'custom-s21',
        month: '2026-09',
        quantity: 1,
        staffName: 'Staff User',
        references: ['12345678901'],
      });
    expect(noNote.status).toBe(400);
    expect(noNote.body.error.code).toBe('note_required');
  });

  it('S22 archived: không tạo mới; sửa ghi chú phiếu cũ', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await initCatalog(app);
    const created = await request(app)
      .post('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-manager'))
      .send({
        category: 'license_support',
        licenseCode: 'ZB99',
        month: '2026-11',
        quantity: 1,
        staffName: 'Staff User',
        note: 'Phiếu cũ',
      });
    expect(created.status).toBe(201);
    const base = await readCatalogBase(store);
    const types = base.types.map((t) => (t.key === 'license_zb99' ? { ...t, status: 'archived' } : t));
    await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: base.version, groups: base.groups, types });
    const blocked = await request(app)
      .post('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-manager'))
      .send({
        category: 'license_support',
        licenseCode: 'ZB99',
        month: '2026-10',
        quantity: 1,
        staffName: 'Staff User',
        note: 'Mới',
      });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error.code).toBe('type_archived');
    const patched = await request(app)
      .patch(`/api/v4/kpi-adjustments/${created.body.data.id}`)
      .set(sessionHeaders('session-manager'))
      .send({ note: 'Đã sửa ghi chú', expectedVersion: 1 });
    expect(patched.status).toBe(200);
    expect(patched.body.data.note).toBe('Đã sửa ghi chú');
  });

  it('S22b đổi sang loại đã ngừng qua optionKey: type_archived, phiếu không đổi', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await initCatalog(app);
    const created = await request(app)
      .post('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-manager'))
      .send({
        category: 'support_fixed',
        month: '2026-11',
        quantity: 1,
        staffName: 'Staff User',
        note: 'Phiếu support_fixed',
      });
    expect(created.status).toBe(201);
    const base = await readCatalogBase(store);
    const types = base.types.map((t) => (t.key === 'support_misc' ? { ...t, status: 'archived' } : t));
    await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: base.version, groups: base.groups, types });
    const blocked = await request(app)
      .patch(`/api/v4/kpi-adjustments/${created.body.data.id}`)
      .set(sessionHeaders('session-manager'))
      .send({ optionKey: 'support_misc', note: 'Đổi loại', expectedVersion: 1 });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error.code).toBe('type_archived');
    expect(store.records.get(created.body.data.id)).toMatchObject({
      note: 'Phiếu support_fixed',
      category: 'support_fixed',
    });
  });

  it('S23 import Excel alias sau khi đổi tên support_misc', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await initCatalog(app);
    const base = await readCatalogBase(store);
    const types = base.types.map((t) => (t.key === 'support_misc' ? { ...t, name: 'Hỗ trợ việc khác' } : t));
    await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: 1, groups: base.groups, types });
    const preview = await request(app)
      .post('/api/v4/kpi-adjustments/import/preview')
      .set(sessionHeaders('session-manager'))
      .send({
        rows: [{ row: 2, staff: 'Staff User', type: 'Hỗ trợ (hỗ trợ khác)', month: '11/2026', quantity: '1', note: 'nk' }],
      });
    expect(preview.status).toBe(200);
    expect(preview.body.data.rows[0]).toMatchObject({ ok: true });
    expect(preview.body.data.rows[0].fields?.category).toBe('support_misc');
  });

  it('S24 đổi mức license_zb02; tạo phiếu ZB02', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await initCatalog(app);
    const base = await readCatalogBase(store);
    const types = base.types.map((t) => (t.key === 'license_zb02' ? { ...t, unit: 3 } : t));
    await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: 1, groups: base.groups, types });
    const slip = await request(app)
      .post('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-manager'))
      .send({
        category: 'license_support',
        licenseCode: 'ZB02',
        month: '2026-11',
        quantity: 1,
        staffName: 'Staff User',
        note: 'ZB02',
      });
    expect(slip.status).toBe(201);
    expect(slip.body.data.totalPoints).toBe(3);
  });

  it('S25 khôi phục v1 sau khi thêm loại tự tạo có phiếu', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await initCatalog(app);
    const base = await readCatalogBase(store);
    const custom = {
      ...CUSTOM_S21,
      key: 'custom-restore',
      category: 'custom-restore',
      name: 'Loại khôi phục',
      needsDeclaration: false,
      noteRequired: false,
    };
    const typesV2 = [...base.types, custom];
    await request(app)
      .put('/api/v4/kpi-adjustments/catalog')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: 1, groups: base.groups, types: typesV2 });
    const slip = await request(app)
      .post('/api/v4/kpi-adjustments')
      .set(sessionHeaders('session-manager'))
      .send({
        category: 'custom-restore',
        month: '2026-11',
        quantity: 1,
        staffName: 'Staff User',
        note: 'n',
      });
    expect(slip.status).toBe(201);
    const current = await readCatalogBase(store);
    const restored = await request(app)
      .post('/api/v4/kpi-adjustments/catalog/versions/1/restore')
      .set(sessionHeaders('session-manager'))
      .send({ baseVersion: current.version, note: '' });
    expect(restored.status).toBe(200);
    expect(restored.body.data.version.changes[0]).toBe('Khôi phục phiên bản v1');
    const after = await readCatalogBase(store);
    const kept = after.types.find((t) => t.key === 'custom-restore');
    expect(kept).toMatchObject({ status: 'archived' });
  });

  it('S27 PUT settings categories khi đã có danh mục 410', async () => {
    const store = createCatalogStore();
    const app = buildApp(store, ACCOUNTS);
    await request(app).get('/api/v4/kpi-adjustments/catalog').set(sessionHeaders('session-manager'));
    const blocked = await request(app)
      .put('/api/v4/kpi-adjustments/settings')
      .set(sessionHeaders('session-manager'))
      .send({ categories: { support_fixed: { defaultUnit: 1 } } });
    expect(blocked.status).toBe(410);
    expect(blocked.body.error.code).toBe('settings_categories_moved');
    const ok = await request(app)
      .put('/api/v4/kpi-adjustments/settings')
      .set(sessionHeaders('session-manager'))
      .send({ autoApprove: { enabled: true } });
    expect(ok.status).toBe(200);
  });
});