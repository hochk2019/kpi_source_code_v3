import bcrypt from 'bcryptjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { ADMIN_ROLE, DEFAULT_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildV4App, createRuntimePersistence } from '../../server-v4/src/index.ts';
import { authModule } from '../../server-v4/src/modules/auth/auth.module.ts';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '../../server-v4/src/modules/auth/authShared.ts';

const TEST_DB_FILE = ':memory:';

async function createAuthOnlyApp({ uiPreferencesStore } = {}) {
  const persistence = createRuntimePersistence({
    dbFile: TEST_DB_FILE,
    persistenceMode: 'sqlite-dual-write',
    postgresUrl: null,
    postgresLegacySqliteFallback: false,
  });

  const passwordHash = await bcrypt.hash('admin123', 10);
  const accountFields = (username, role, name) => ({
    username,
    passwordHash,
    role,
    name,
    permissions: getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: new Date().toISOString(),
  });
  await persistence.authStore.saveAccounts([
    accountFields('admin', ADMIN_ROLE, 'Admin User'),
    accountFields('nv.lan', DEFAULT_ROLE, 'Nhân viên Lan'),
  ]);
  if (uiPreferencesStore) {
    persistence.uiPreferencesStore = uiPreferencesStore;
  }

  const app = buildV4App({
    modules: [authModule],
    persistence,
  });
  // Để test thay/spy store của đúng persistence mà app đang dùng.
  app.locals.testPersistence = persistence;

  return app;
}

async function disposeApp(app) {
  await app?.locals?.runtimePersistenceDispose?.();
}

describe('server-v4 shared sync routes', () => {
  let app = null;

  afterEach(async () => {
    await disposeApp(app);
    app = null;
  });

  it('mounts canonical shared-sync routes with auth and read/write behavior', async () => {
    app = await createAuthOnlyApp();
    const agent = request.agent(app);

    const unauthorized = await agent.get('/api/v4/shared-sync/bootstrap');
    expect(unauthorized.status).toBe(401);

    const loginResponse = await agent.post('/api/v4/auth/login').send({
      username: 'admin',
      password: 'admin123',
    });

    expect(loginResponse.status).toBe(200);
    const csrfToken = getCookieValue(loginResponse, CSRF_COOKIE_NAME);
    expect(csrfToken).toBeTruthy();

    const bootstrapResponse = await agent.get('/api/v4/shared-sync/bootstrap');
    expect(bootstrapResponse.status).toBe(200);
    expect(bootstrapResponse.body).toMatchObject({
      mode: 'shared-light',
      data: expect.objectContaining({
        kpi_users_v1: expect.any(String),
      }),
      deferredKeys: expect.any(Array),
      meta: expect.objectContaining({
        requestId: expect.any(String),
        durationMs: expect.any(Number),
      }),
    });

    const readDeclarations = await agent.get('/api/v4/shared-sync/storage/decl_rows_v1');
    expect(readDeclarations.status).toBe(200);
    expect(readDeclarations.body).toMatchObject({
      ok: true,
      key: 'decl_rows_v1',
      value: [],
      raw: '[]',
    });

    const writeRoster = await agent
      .put('/api/v4/shared-sync/storage/team_roster_v1')
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({
        value: {
          version: 1,
          teams: [
            {
              id: 'blue-team',
              name: 'Blue Team',
              members: [],
            },
          ],
        },
      });

    expect(writeRoster.status).toBe(200);
    expect(writeRoster.body).toMatchObject({
      ok: true,
      key: 'team_roster_v1',
      value: expect.objectContaining({
        version: 1,
        teams: expect.arrayContaining([
          expect.objectContaining({
            name: 'Blue Team',
            members: [],
          }),
        ]),
      }),
    });

  });

  // v4-save-paths 8.14: lưu Tổ đội qua shared-sync kiểm quyền, trả kết quả đồng bộ gán MST; đọc lịch sử gán MST.
  describe('team_roster_v1 và mst_history_v1 (v4-save-paths 8.14)', () => {
    const ROSTER = { version: 1, teams: [{ id: 'team-blue', name: 'Blue Team', members: [{ id: 'team-blue-lan', name: 'Lan' }] }] };
    const HISTORY_ENTRY = {
      id: 'mst-evt-7', mst: '0101234567', field: 'person_import', from: 'A', to: 'B', actor: 'admin',
      timestamp: '2026-11-24T03:10:00.000Z', rowKey: '0101234567__2026-01-01__', type: 'update',
    };

    async function loginTo(username) {
      const agent = request.agent(app);
      const response = await agent.post('/api/v4/auth/login').send({ username, password: 'admin123' });
      expect(response.status).toBe(200);
      return { agent, csrf: getCookieValue(response, CSRF_COOKIE_NAME) };
    }
    const putKey = ({ agent, csrf }, key, value) => agent.put(`/api/v4/shared-sync/storage/${key}`).set(CSRF_HEADER_NAME, csrf).send({ value });

    it('người có quyền lưu Tổ đội: 200, phản hồi có meta.mstSync và ghi tên người thao tác', async () => {
      app = await createAuthOnlyApp();
      const persistence = app.locals.testPersistence;
      const writeSpy = vi.spyOn(persistence.teamsStore, 'writeRosterWithSync');
      const admin = await loginTo('admin');

      const response = await putKey(admin, 'team_roster_v1', ROSTER);

      expect(response.status).toBe(200);
      expect(response.body.value.teams[0].members).toEqual([{ id: 'team-blue-lan', name: 'Lan' }]);
      // Chế độ lưu dự phòng (SQLite) không đồng bộ gán MST và nói rõ điều đó.
      expect(response.body.meta.mstSync).toEqual({ status: 'unsupported', updatedRows: 0, historyCount: 0 });
      expect(response.body.meta.requestId).toEqual(expect.any(String));
      expect(writeSpy.mock.calls[0][1]).toEqual({ actor: 'admin' });
    });

    it('tài khoản thường lưu Tổ đội: 403, roster không đổi; ghim Trung tâm lệnh vẫn lưu được', async () => {
      app = await createAuthOnlyApp();
      const persistence = app.locals.testPersistence;
      const writeSpy = vi.spyOn(persistence.teamsStore, 'writeRosterWithSync');
      const staff = await loginTo('nv.lan');

      const forbidden = await putKey(staff, 'team_roster_v1', ROSTER);
      expect(forbidden.status).toBe(403);
      expect(forbidden.body.error).toMatchObject({ code: 'forbidden', message: 'Bạn không có quyền quản lý tổ đội.' });
      expect(writeSpy).not.toHaveBeenCalled();

      const pins = await putKey(staff, 'kpi_command_center_pins_v1', ['bao-cao']);
      expect(pins.status).toBe(200);
      expect(pins.body.value).toEqual(['bao-cao']);
    });

    it('GET mst_history_v1 đọc lịch sử từ bộ đọc; bộ đọc không có lịch sử thì rỗng; PUT hai khóa MST vẫn 404', async () => {
      app = await createAuthOnlyApp();
      const persistence = app.locals.testPersistence;
      const admin = await loginTo('admin');

      const empty = await admin.agent.get('/api/v4/shared-sync/storage/mst_history_v1');
      expect(empty.status).toBe(200);
      expect(empty.body.value).toEqual([]);

      persistence.mstAssignmentsReader.readHistoryEntries = vi.fn(async () => [HISTORY_ENTRY]);
      const filled = await admin.agent.get('/api/v4/shared-sync/storage/mst_history_v1');
      expect(filled.body.value).toEqual([HISTORY_ENTRY]);
      expect(persistence.mstAssignmentsReader.readHistoryEntries).toHaveBeenCalledWith(500);

      for (const key of ['mst_rows_v2', 'mst_history_v1']) {
        expect((await putKey(admin, key, [])).status).toBe(404);
      }
    });
  });

  describe('ui_layout_config_v1 đọc theo tài khoản đang đăng nhập', () => {
    const ADMIN_LAYOUT = { importData: { columns: { hidden: ['history', 'update', 'status', 'agency'], version: 2, widths: { mst: 140 } } } };
    const STAFF_LAYOUT = { importData: { columns: { hidden: ['agency'], version: 2, widths: {} } } };

    function createLayoutStore() {
      const layouts = new Map([['admin', ADMIN_LAYOUT], ['nv.lan', STAFF_LAYOUT]]);
      return {
        readLayout: vi.fn(async (usernameKey) => layouts.get(usernameKey) ?? null),
        writeImportColumns: vi.fn(),
      };
    }

    async function loginAs(username) {
      const agent = request.agent(app);
      const response = await agent.post('/api/v4/auth/login').send({ username, password: 'admin123' });
      expect(response.status).toBe(200);
      return { agent, csrf: getCookieValue(response, CSRF_COOKIE_NAME) };
    }

    it('GET storage và bootstrap trả cấu hình đã lưu của admin', async () => {
      const store = createLayoutStore();
      app = await createAuthOnlyApp({ uiPreferencesStore: store });
      const { agent } = await loginAs('admin');

      const storage = await agent.get('/api/v4/shared-sync/storage/ui_layout_config_v1');
      expect(storage.status).toBe(200);
      expect(JSON.parse(storage.body.raw)).toEqual(ADMIN_LAYOUT);
      expect(store.readLayout).toHaveBeenCalledWith('admin');

      const bootstrap = await agent.get('/api/v4/shared-sync/bootstrap');
      expect(bootstrap.status).toBe(200);
      expect(JSON.parse(bootstrap.body.data.ui_layout_config_v1)).toEqual(ADMIN_LAYOUT);
    });

    it('staff luôn thấy cột Trạng thái, Lịch sử, Cập nhật bị ẩn', async () => {
      app = await createAuthOnlyApp({ uiPreferencesStore: createLayoutStore() });
      const { agent } = await loginAs('nv.lan');

      const storage = await agent.get('/api/v4/shared-sync/storage/ui_layout_config_v1');
      expect(JSON.parse(storage.body.raw).importData.columns.hidden).toEqual(['agency', 'status', 'history', 'update']);
    });

    it('store lỗi thì trả {} chứ không 500; PUT shared-sync vẫn 404', async () => {
      const store = createLayoutStore();
      store.readLayout.mockRejectedValue(new Error('db down'));
      app = await createAuthOnlyApp({ uiPreferencesStore: store });
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { agent, csrf } = await loginAs('admin');

      const storage = await agent.get('/api/v4/shared-sync/storage/ui_layout_config_v1');
      expect(storage.status).toBe(200);
      expect(storage.body.raw).toBe('{}');
      expect(errorSpy).toHaveBeenCalledWith('[ui-preferences] read failed', 'db down');
      errorSpy.mockRestore();

      const put = await agent
        .put('/api/v4/shared-sync/storage/ui_layout_config_v1')
        .set(CSRF_HEADER_NAME, csrf)
        .send({ value: ADMIN_LAYOUT });
      expect(put.status).toBe(404);
      expect(store.writeImportColumns).not.toHaveBeenCalled();
    });
  });
});

function getCookieValue(response, name) {
  const cookie = response.headers['set-cookie']?.find((entry) => entry.startsWith(`${name}=`));
  return cookie?.split(';')[0]?.split('=')[1] ?? '';
}
