import bcrypt from 'bcryptjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { ADMIN_ROLE, DEFAULT_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildV4App, createRuntimePersistence } from '../../server-v4/src/index.ts';
import { authModule } from '../../server-v4/src/modules/auth/auth.module.ts';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '../../server-v4/src/modules/auth/authShared.ts';

const PATH = '/api/v4/ui-preferences/import-columns';
const SENSITIVE = ['status', 'history', 'update'];

function account(username, role) {
  return {
    username,
    role,
    name: username,
    permissions: getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: new Date().toISOString(),
  };
}

// Store giả trong bộ nhớ, theo khóa tài khoản như PostgresUiPreferencesStore.
function createMemoryStore() {
  const docs = new Map();
  return {
    docs,
    readLayout: vi.fn(async (key) => docs.get(key) ?? null),
    writeImportColumns: vi.fn(async (key, columns) => {
      const layout = { ...(docs.get(key) ?? {}), importData: { columns } };
      docs.set(key, layout);
      return { layout, updatedAt: '2026-11-24T03:10:00.000Z' };
    }),
  };
}

async function createApp(options = {}) {
  const store = 'store' in options ? options.store : createMemoryStore();
  const persistence = createRuntimePersistence({
    dbFile: ':memory:',
    persistenceMode: 'sqlite-dual-write',
    postgresUrl: null,
    postgresLegacySqliteFallback: false,
  });
  const passwordHash = await bcrypt.hash('secret123', 4);
  await persistence.authStore.saveAccounts([
    { ...account('admin', ADMIN_ROLE), passwordHash },
    { ...account('nv.lan', DEFAULT_ROLE), passwordHash },
  ]);
  persistence.uiPreferencesStore = store;
  return { app: buildV4App({ modules: [authModule], persistence }), store };
}

async function login(app, username) {
  const agent = request.agent(app);
  const response = await agent.post('/api/v4/auth/login').send({ username, password: 'secret123' });
  expect(response.status).toBe(200);
  const cookie = response.headers['set-cookie']?.find((entry) => entry.startsWith(`${CSRF_COOKIE_NAME}=`));
  const csrf = cookie?.split(';')[0]?.split('=')[1] ?? '';
  return { agent, put: (body) => agent.put(PATH).set(CSRF_HEADER_NAME, csrf).send(body) };
}

describe('server-v4 /api/v4/ui-preferences/import-columns', () => {
  let app = null;

  afterEach(async () => {
    await app?.locals?.runtimePersistenceDispose?.();
    app = null;
  });

  it('GET chưa đăng nhập trả 401 auth_required', async () => {
    ({ app } = await createApp());
    const response = await request(app).get(PATH);
    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ ok: false, error: { code: 'auth_required' } });
  });

  it('admin lưu được, trả layout máy chủ; staff chỉ thấy layout của mình', async () => {
    let store;
    ({ app, store } = await createApp());
    const admin = await login(app, 'admin');

    const saved = await admin.put({ hidden: ['agency'], widths: { mst: 140 } });
    expect(saved.status).toBe(200);
    expect(saved.body.ok).toBe(true);
    expect(saved.body.data.layout.importData.columns.hidden).toContain('agency');
    expect(saved.body.data.updatedAt).toBe('2026-11-24T03:10:00.000Z');
    expect(store.writeImportColumns).toHaveBeenCalledWith('admin', expect.any(Object), 'admin');

    const adminRead = await admin.agent.get(PATH);
    expect(adminRead.body.data.layout).toEqual(saved.body.data.layout);

    const staff = await login(app, 'nv.lan');
    const staffRead = await staff.agent.get(PATH);
    expect(staffRead.status).toBe(200);
    expect(staffRead.body.data.layout).toEqual({});
  });

  it('staff bỏ ẩn cột Trạng thái: 403 câu tiếng Việt; admin ẩn hết cột dữ liệu: 400', async () => {
    ({ app } = await createApp());
    const staff = await login(app, 'nv.lan');
    const forbidden = await staff.put({ hidden: ['history', 'update'] });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error).toEqual({
      code: 'forbidden',
      message: 'Chỉ tài khoản admin mới được thay đổi hiển thị của mục này.',
    });

    const allowed = await staff.put({ hidden: ['agency', ...SENSITIVE] });
    expect(allowed.status).toBe(200);

    const admin = await login(app, 'admin');
    const hideAll = await admin.put({
      hidden: ['date', 'declaration', 'mst', 'company', 'type', 'co', 'items', 'staff', 'team', 'agency', 'status', 'licenses', 'reconcile', 'kpi'],
    });
    expect(hideAll.status).toBe(400);
    expect(hideAll.body.error.code).toBe('at_least_one_column');

    const invalid = await admin.put({ hidden: 'agency' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error).toEqual({ code: 'invalid_request', message: 'Danh sách cột ẩn không hợp lệ.' });
  });

  it('thiếu uiPreferencesStore: 501 persistence_unsupported', async () => {
    ({ app } = await createApp({ store: undefined }));
    const admin = await login(app, 'admin');
    const response = await admin.put({ hidden: ['agency'] });
    expect(response.status).toBe(501);
    expect(response.body.error).toEqual({
      code: 'persistence_unsupported',
      message: 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ thao tác này.',
    });
  });

  it('lỗi store khác trả 500 internal_error, không lộ chi tiết', async () => {
    const store = createMemoryStore();
    store.writeImportColumns.mockRejectedValueOnce(new Error('relation "config_documents" does not exist'));
    ({ app } = await createApp({ store }));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const admin = await login(app, 'admin');
    const response = await admin.put({ hidden: ['agency'] });
    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('internal_error');
    expect(JSON.stringify(response.body)).not.toContain('config_documents');
    errorSpy.mockRestore();
  });
});
