import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_ROLE, MANAGER_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildDeclarationsRouter } from '../../server-v4/src/modules/declarations/declarationsRoutes.ts';
import { DeclarationsEcusSyncService } from '../../server-v4/src/modules/declarations/declarationsEcusSyncService.ts';
import { DeclarationsImportService } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { createNoopDeclarationsStore } from '../../server-v4/src/modules/declarations/noopDeclarationsStore.ts';
import { normalizeEcusSyncConfig } from '../../server-v4/src/modules/declarations/ecusSyncConfig.ts';
import type { EcusSyncConfigDocument } from '../../server-v4/src/modules/declarations/ecusSyncConfig.ts';

const ACTOR = { username: 'manager', permissions: { syncManage: true } };

function connection(server: string, password = '') {
  return {
    server,
    database: 'ECUS5VNACCS',
    user: 'sa',
    password,
    requestTimeout: 120,
    options: { encrypt: false, trustServerCertificate: true, enableArithAbort: true },
  };
}

function createMemoryStore(initial: unknown = null) {
  let document = initial == null ? null : structuredClone(initial);
  const base = createNoopDeclarationsStore();
  return {
    ...base,
    async readEcusSyncConfig() {
      return document == null ? null : (structuredClone(document) as EcusSyncConfigDocument);
    },
    async writeEcusSyncConfig(config: EcusSyncConfigDocument) {
      document = structuredClone(config);
      return structuredClone(config) as EcusSyncConfigDocument;
    },
    snapshot() {
      return document == null ? null : (structuredClone(document) as EcusSyncConfigDocument);
    },
  };
}

function createAuthStore() {
  const accounts = [
    {
      username: 'manager',
      role: MANAGER_ROLE,
      name: 'Quản lý',
      passwordHash: 'x',
      permissions: getPermissionTemplate(MANAGER_ROLE),
      memberId: null,
      memberName: null,
      teamId: null,
      teamName: null,
    },
    {
      username: 'staff',
      role: DEFAULT_ROLE,
      name: 'Nhân viên',
      passwordHash: 'x',
      permissions: getPermissionTemplate(DEFAULT_ROLE),
      memberId: null,
      memberName: null,
      teamId: null,
      teamName: null,
    },
  ];
  const sessions = new Map([
    ['session-manager', 'manager'],
    ['session-staff', 'staff'],
  ]);
  return {
    async listAccounts() {
      return accounts.map((account) => ({ ...account, permissions: { ...account.permissions } }));
    },
    async saveAccounts() {},
    async readSession(token: string) {
      const username = sessions.get(token);
      if (!username) {
        return null;
      }
      return { token, username, createdAt: Date.now(), expiresAt: Date.now() + 60_000 };
    },
    async createSession() {
      return null;
    },
    async deleteSession() {},
    async deleteSessionsForUser() {},
  };
}

function buildApp(options: {
  store?: ReturnType<typeof createMemoryStore>;
  sqlHealthCheck?: (config: unknown) => Promise<Record<string, unknown>>;
  runner?: { fetch: ReturnType<typeof vi.fn> };
} = {}) {
  const store = options.store ?? createMemoryStore();
  const app = express();
  app.use(express.json());
  app.use(
    buildDeclarationsRouter(
      {
        id: 'declarations',
        name: 'declarations',
        version: '4.0.0',
        basePath: '/api/v4/declarations',
        dependencies: [],
      },
      { getLegacyDbFile: () => null, readDeclarationRows: async () => [] } as never,
      store,
      createAuthStore() as never,
      {
        sqlHealthCheck: options.sqlHealthCheck as never,
        ecusImportRunner: options.runner as never,
      },
    ),
  );
  return { app, store };
}

function asManager(agent: request.Test) {
  return agent.set('Cookie', 'kpi_session=session-manager');
}

function asStaff(agent: request.Test) {
  return agent.set('Cookie', 'kpi_session=session-staff');
}

describe('hồ sơ kết nối ECUS (C2)', () => {
  it('C2.1 normalize tài liệu cũ không có profiles', () => {
    const config = normalizeEcusSyncConfig({ connection: { server: 'S1' } });
    expect(config.profiles).toHaveLength(1);
    expect(config.profiles[0]).toMatchObject({ id: 'default', name: 'Mặc định' });
    expect(config.profiles[0]?.connection.server).toBe('S1');
    expect(config.activeProfileId).toBe('default');
  });

  it('C2.2 activeProfileId không khớp thì dùng hồ sơ đầu và connection gốc của hồ sơ đó', () => {
    const config = normalizeEcusSyncConfig({
      activeProfileId: 'missing',
      connection: { server: 'IGNORED' },
      profiles: [
        { id: 'a', name: 'A', connection: { server: 'S-A' }, updatedAt: null, updatedBy: null },
        { id: 'b', name: 'B', connection: { server: 'S-B' }, updatedAt: null, updatedBy: null },
      ],
    });
    expect(config.activeProfileId).toBe('a');
    expect(config.connection.server).toBe('S-A');
  });

  it('C2.3 tạo hồ sơ trả 201, tên đã trim, id mới, không lộ mật khẩu, hồ sơ đang dùng không đổi', async () => {
    const { app, store } = buildApp();
    const response = await asManager(request(app).post('/imports/ecus-profiles')).send({
      name: '  Dự phòng ',
      connection: { server: 'S2', password: 'secret-keep' },
    });

    expect(response.status).toBe(201);
    expect(response.body.profile.name).toBe('Dự phòng');
    expect(response.body.profile.id).toMatch(/^profile-[0-9a-f-]{36}$/);
    expect(response.body.profile.connection.password).toBe('');
    expect(response.body.profile.connection.hasPassword).toBe(true);
    expect(JSON.stringify(response.body)).not.toContain('secret-keep');
    expect(response.body.activeProfileId).toBe('default');
    const saved = store.snapshot();
    const created = saved?.profiles.find((profile) => profile.id === response.body.profile.id);
    expect(created?.connection.password).toBe('secret-keep');
  });

  it('C2.4 tạo trùng tên không phân biệt hoa thường thì 409 profile_name_taken', async () => {
    const { app } = buildApp();
    await asManager(request(app).post('/imports/ecus-profiles')).send({
      name: 'Dự phòng',
      connection: { server: 'S2' },
    });
    const response = await asManager(request(app).post('/imports/ecus-profiles')).send({
      name: 'dự PHÒNG',
      connection: { server: 'S3' },
    });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('profile_name_taken');
  });

  it('C2.5 tên rỗng hoặc 61 ký tự thì 400 invalid_profile_name', async () => {
    const { app } = buildApp();
    const empty = await asManager(request(app).post('/imports/ecus-profiles')).send({
      name: '   ',
      connection: { server: 'S2' },
    });
    const long = await asManager(request(app).post('/imports/ecus-profiles')).send({
      name: 'a'.repeat(61),
      connection: { server: 'S2' },
    });
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('invalid_profile_name');
    expect(long.status).toBe(400);
    expect(long.body.error.code).toBe('invalid_profile_name');
  });

  it('C2.6 tạo hồ sơ thứ 11 thì 409 profile_limit', async () => {
    const profiles = Array.from({ length: 10 }, (_, index) => ({
      id: index === 0 ? 'default' : `profile-00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      name: `Hồ sơ ${index}`,
      connection: connection(`S${index}`),
      updatedAt: null,
      updatedBy: null,
    }));
    const { app } = buildApp({
      store: createMemoryStore({
        activeProfileId: 'default',
        connection: connection('S0'),
        profiles,
      }),
    });
    const response = await asManager(request(app).post('/imports/ecus-profiles')).send({
      name: 'Hồ sơ thừa',
      connection: { server: 'S-extra' },
    });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('profile_limit');
  });

  it('C2.7 sửa hồ sơ preservePassword true và không gửi mật khẩu thì mật khẩu cũ còn trong kho', async () => {
    const { app, store } = buildApp();
    const created = await asManager(request(app).post('/imports/ecus-profiles')).send({
      name: 'Dự phòng',
      connection: { server: 'S2', password: 'secret-keep' },
    });
    const id = created.body.profile.id as string;
    const response = await asManager(request(app).put(`/imports/ecus-profiles/${id}`)).send({
      connection: { server: 'S2-b' },
      preservePassword: true,
    });
    expect(response.status).toBe(200);
    expect(response.body.profile.connection.password).toBe('');
    expect(response.body.profile.connection.hasPassword).toBe(true);
    const saved = store.snapshot();
    expect(saved?.profiles.find((profile) => profile.id === id)?.connection.password).toBe('secret-keep');
    expect(saved?.profiles.find((profile) => profile.id === id)?.connection.server).toBe('S2-b');
  });

  it('C2.8 xóa hồ sơ đang dùng thì 409 profile_active', async () => {
    const { app } = buildApp();
    await asManager(request(app).post('/imports/ecus-profiles')).send({
      name: 'Dự phòng',
      connection: { server: 'S2' },
    });
    const response = await asManager(request(app).delete('/imports/ecus-profiles/default'));
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('profile_active');
  });

  it('C2.9 chỉ còn một hồ sơ thì xóa trả 409 profile_last, ưu tiên hơn profile_active', async () => {
    const { app } = buildApp();
    const response = await asManager(request(app).delete('/imports/ecus-profiles/default'));
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('profile_last');
  });

  it('C2.10 activate hồ sơ B đổi activeProfileId, config.connection và gọi onSourceChanged một lần', async () => {
    const store = createMemoryStore({
      activeProfileId: 'default',
      connection: connection('S1'),
      profiles: [
        { id: 'default', name: 'Mặc định', connection: connection('S1'), updatedAt: null, updatedBy: null },
        { id: 'b', name: 'B', connection: connection('S-B'), updatedAt: null, updatedBy: null },
      ],
    });
    const onSourceChanged = vi.fn();
    const service = new DeclarationsEcusSyncService(store, async () => ({ ok: true }), { onSourceChanged });
    const activated = await service.activateProfile(ACTOR as never, 'b');
    expect(activated.activeProfileId).toBe('b');
    expect(onSourceChanged).toHaveBeenCalledTimes(1);
    const config = await service.readConfig(ACTOR as never);
    expect(config.connection.server).toBe('S-B');
    expect(config.activeProfile).toEqual({ id: 'b', name: 'B' });
  });

  it('C2.11 PUT ecus-config connection.server S9 chỉ đổi hồ sơ đang dùng', async () => {
    const { app, store } = buildApp({
      store: createMemoryStore({
        activeProfileId: 'default',
        connection: connection('S1'),
        profiles: [
          { id: 'default', name: 'Mặc định', connection: connection('S1'), updatedAt: null, updatedBy: null },
          { id: 'b', name: 'B', connection: connection('S-B'), updatedAt: null, updatedBy: null },
        ],
      }),
    });
    const response = await asManager(request(app).put('/imports/ecus-config')).send({
      config: { connection: { server: 'S9' } },
      preservePassword: true,
    });
    expect(response.status).toBe(200);
    expect(response.body.config.connection.server).toBe('S9');
    const saved = store.snapshot();
    expect(saved?.profiles.find((profile) => profile.id === 'default')?.connection.server).toBe('S9');
    expect(saved?.profiles.find((profile) => profile.id === 'b')?.connection.server).toBe('S-B');
  });

  it('C2.12 test hồ sơ không đang dùng đưa đúng kết nối của hồ sơ đó cho sqlHealthCheck', async () => {
    const sqlHealthCheck = vi.fn(async () => ({ ok: true, state: 'ready', database: 'DB-B' }));
    const { app } = buildApp({
      sqlHealthCheck,
      store: createMemoryStore({
        activeProfileId: 'default',
        connection: connection('S1', 'pw-active'),
        profiles: [
          { id: 'default', name: 'Mặc định', connection: connection('S1', 'pw-active'), updatedAt: null, updatedBy: null },
          { id: 'b', name: 'B', connection: connection('S-B', 'pw-b'), updatedAt: null, updatedBy: null },
        ],
      }),
    });
    const response = await asManager(request(app).post('/imports/ecus-profiles/b/test'));
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.database).toMatchObject({ ok: true, database: 'DB-B' });
    expect(sqlHealthCheck).toHaveBeenCalledTimes(1);
    expect(sqlHealthCheck.mock.calls[0]?.[0]).toMatchObject({
      connection: { server: 'S-B', password: 'pw-b' },
    });
  });

  it('C2.13 id lạ ở PUT, DELETE, activate, test thì 404 profile_not_found', async () => {
    const { app } = buildApp();
    const put = await asManager(request(app).put('/imports/ecus-profiles/missing')).send({ name: 'A' });
    const del = await asManager(request(app).delete('/imports/ecus-profiles/missing'));
    const activate = await asManager(request(app).post('/imports/ecus-profiles/missing/activate'));
    const test = await asManager(request(app).post('/imports/ecus-profiles/missing/test'));
    for (const response of [put, del, activate, test]) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('profile_not_found');
    }
  });

  it('C2.14 actor không có syncManage thì 403 ở cả 6 route', async () => {
    const { app } = buildApp();
    const responses = await Promise.all([
      asStaff(request(app).get('/imports/ecus-profiles')),
      asStaff(request(app).post('/imports/ecus-profiles')).send({ name: 'A', connection: { server: 'S' } }),
      asStaff(request(app).put('/imports/ecus-profiles/default')).send({ name: 'A' }),
      asStaff(request(app).delete('/imports/ecus-profiles/default')),
      asStaff(request(app).post('/imports/ecus-profiles/default/activate')),
      asStaff(request(app).post('/imports/ecus-profiles/default/test')),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(403);
    }
  });

  it('C2.15 GET ecus-status có activeProfile của hồ sơ đang dùng', async () => {
    const { app } = buildApp({
      store: createMemoryStore({
        activeProfileId: 'b',
        connection: connection('S-B'),
        profiles: [
          { id: 'default', name: 'Mặc định', connection: connection('S1'), updatedAt: null, updatedBy: null },
          { id: 'b', name: 'Dự phòng', connection: connection('S-B'), updatedAt: null, updatedBy: null },
        ],
      }),
      sqlHealthCheck: async () => ({ ok: true, state: 'ready' }),
    });
    const response = await asManager(request(app).get('/imports/ecus-status'));
    expect(response.status).toBe(200);
    expect(response.body.config.activeProfile).toEqual({ id: 'b', name: 'Dự phòng' });
  });

  it('C2.16 preview, activate hồ sơ khác, commit cùng previewHash thì fetch chạy lại', async () => {
    const rawRows = [
      {
        so_tk: '10865541563',
        ngay_dang_ky: '2026-01-15',
        loai_hinh: 'A11',
        mst: '0100000001',
        cong_ty: 'Công ty A',
        muc_hang: 1,
        license_count: 0,
        license_codes: '',
        co_count_num: 0,
        ma_hq: '03',
        ten_hq: 'HQ',
      },
    ];
    const fetch = vi.fn(async (range: { from: string; to: string }) => ({
      rawRows,
      fetched: rawRows.length,
      limited: false,
      range,
    }));
    const store = createMemoryStore({
      activeProfileId: 'default',
      connection: connection('S1'),
      profiles: [
        { id: 'default', name: 'Mặc định', connection: connection('S1'), updatedAt: null, updatedBy: null },
        { id: 'b', name: 'B', connection: connection('S-B'), updatedAt: null, updatedBy: null },
      ],
    });
    store.commitImportedDeclarations = vi.fn(async () => {});
    const repository = {
      listDeclarationsByKeys: vi.fn(async () => []),
      listDeclarations: vi.fn(async () => []),
      listDeclarationsBySoTk: vi.fn(async () => []),
      listDeletedDeclarationKeys: vi.fn(async () => []),
      coerceDeclarationRecord: (row: unknown) => row,
    };
    const importService = new DeclarationsImportService(
      repository as never,
      store,
      { fetch, fetchInventory: vi.fn(async () => []), fetchOperators: vi.fn(async () => []) },
    );
    const service = new DeclarationsEcusSyncService(store, async () => ({ ok: true }), {
      onSourceChanged: () => importService.clearPreviewSnapshots(),
    });
    const preview = await importService.previewEcusImport(ACTOR as never, {
      rangeInput: { from: '2026-01-01', to: '2026-01-31' },
    });
    await service.activateProfile(ACTOR as never, 'b');
    const result = await importService.commitEcusImport(ACTOR as never, {
      rangeInput: { from: '2026-01-01', to: '2026-01-31' },
      previewHash: preview.previewHash,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(result.usedPreviewSnapshot).toBe(false);
  });
});
