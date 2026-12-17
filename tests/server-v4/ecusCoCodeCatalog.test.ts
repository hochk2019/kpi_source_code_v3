import express from 'express';
import mssql from 'mssql';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_ROLE, MANAGER_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { resetSecretBoxForTests, sealSecret } from '../../server-v4/src/config/secretBox.ts';
import { ECUS_CO_CODE_CATALOG_QUERY } from '../../server-v4/src/modules/declarations/ecusCoCodeCatalogQuery.ts';
import { buildDeclarationsRouter } from '../../server-v4/src/modules/declarations/declarationsRoutes.ts';
import { createNoopDeclarationsStore } from '../../server-v4/src/modules/declarations/noopDeclarationsStore.ts';
import type { EcusSyncConfigDocument } from '../../server-v4/src/modules/declarations/ecusSyncConfig.ts';

const VN_INSTANT = new Date('2026-12-16T17:30:00.000Z');
const KEY = 'khoa-ma-hoa-cau-hinh-ecus-1234567890';
const connectionPools: Array<{ config: { password?: string } }> = [];
const queryCalls: string[] = [];
const inputCalls: Array<{ name: string; value: unknown }> = [];
const OriginalConnectionPool = mssql.ConnectionPool;

class MockConnectionPool {
  config: { password?: string };

  connected = false;

  constructor(config: { password?: string }) {
    this.config = config;
    connectionPools.push(this);
  }

  connect = async () => {
    this.connected = true;
    return this;
  };

  close = async () => {
    this.connected = false;
  };

  request = () => ({
    timeout: undefined as number | undefined,
    input(name: string, value: unknown) {
      inputCalls.push({ name, value });
      return this;
    },
    query: async (statement: string) => {
      queryCalls.push(statement);
      return { recordset: [{ code: 'B01', line_count: 2, declaration_count: 1 }] };
    },
  });
}

vi.mock('../../apps/ecus-bridge/src/bridgeSecureCredentials.js', () => ({
  getSecureSqlCredentials: () => ({
    server: '',
    database: '',
    user: '',
    password: '',
  }),
  resetSecureSqlCredentialCache: () => {},
}));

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

function createMemoryStore(initial: unknown) {
  let document = structuredClone(initial);
  const base = createNoopDeclarationsStore();
  return {
    ...base,
    async readEcusSyncConfig() {
      return structuredClone(document) as EcusSyncConfigDocument;
    },
    async writeEcusSyncConfig(config: EcusSyncConfigDocument) {
      document = structuredClone(config);
      return structuredClone(config) as EcusSyncConfigDocument;
    },
    async readCoCodeConfig() {
      return null;
    },
    async writeCoCodeConfig(config: unknown) {
      return config;
    },
  };
}

function twoProfiles() {
  const connection = (server: string) => ({
    server,
    database: 'ECUS5VNACCS',
    user: 'sa',
    password: '',
    requestTimeout: 120,
    options: { encrypt: false, trustServerCertificate: true, enableArithAbort: true },
  });
  return {
    activeProfileId: 'default',
    connection: connection('S1'),
    profiles: [
      { id: 'default', name: 'Mặc định', connection: connection('S1'), updatedAt: null, updatedBy: null },
      { id: 'b', name: 'Dự phòng', connection: connection('S2'), updatedAt: null, updatedBy: null },
    ],
  };
}

function buildApp(runner: { fetchCoCodeCatalog: ReturnType<typeof vi.fn> }, store = createMemoryStore(twoProfiles())) {
  const app = express();
  app.use(express.json());
  app.use(
    buildDeclarationsRouter(
      { id: 'declarations', name: 'declarations', version: '4.0.0', basePath: '/api/v4/declarations', dependencies: [] },
      { getLegacyDbFile: () => null, readDeclarationRows: async () => [] } as never,
      store as never,
      createAuthStore() as never,
      { ecusImportRunner: runner as never },
    ),
  );
  return app;
}

function catalogRunner(rows: unknown[]) {
  return {
    fetch: vi.fn(),
    fetchInventory: vi.fn(),
    fetchOperators: vi.fn(),
    fetchCoCodeCatalog: vi.fn(async () => rows),
  };
}

afterEach(() => {
  vi.useRealTimers();
  (mssql as { ConnectionPool: unknown }).ConnectionPool = OriginalConnectionPool;
  resetSecretBoxForTests();
  delete process.env.KPI_CONFIG_ENCRYPTION_KEY;
  delete process.env.KPI_CONFIG_ENCRYPTION_KEY_FILE;
  connectionPools.length = 0;
  queryCalls.length = 0;
  inputCalls.length = 0;
});

describe('danh mục mã C/O (E3)', () => {
  it('E3.1 catalog 12 tháng vào ngày Việt Nam 17/12/2026 thì runner nhận đúng khoảng', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(VN_INSTANT);
    const runner = catalogRunner([]);
    const app = buildApp(runner);

    const response = await request(app).get('/imports/co-codes/catalog').set('Cookie', 'kpi_session=session-manager');

    expect(response.status).toBe(200);
    expect(runner.fetchCoCodeCatalog).toHaveBeenCalledTimes(1);
    expect(runner.fetchCoCodeCatalog.mock.calls[0]?.[0]).toEqual({ from: '2026-01-01', to: '2026-12-17' });
    expect(response.body.catalog.range).toEqual({ from: '2026-01-01', to: '2026-12-17' });
  });

  it('E3.2 chuẩn hóa mã, bỏ dòng rỗng, sắp số dòng giảm rồi mã tăng', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(VN_INSTANT);
    const runner = catalogRunner([
      { code: 'b01 ', line_count: 5, declaration_count: 2 },
      { code: null, line_count: 7, declaration_count: 3 },
      { code: 'B30', line_count: 5, declaration_count: 1 },
      { code: '', line_count: 1, declaration_count: 1 },
    ]);
    const app = buildApp(runner);

    const response = await request(app).get('/imports/co-codes/catalog?months=12').set('Cookie', 'kpi_session=session-manager');

    expect(response.status).toBe(200);
    expect(response.body.catalog.codes).toEqual([
      { code: 'B01', lineCount: 5, declarationCount: 2 },
      { code: 'B30', lineCount: 5, declarationCount: 1 },
    ]);
    expect(response.body.catalog.noCodeLineCount).toBe(8);
    expect(response.body.catalog.totalLineCount).toBe(18);
    expect(response.body.catalog.fetchedAt).toBe('2026-12-16T17:30:00.000Z');
  });

  it('E3.3 months ngoài 1..24 hoặc không phải số nguyên thì 400 bad_request', async () => {
    const runner = catalogRunner([]);
    const app = buildApp(runner);
    const cases = ['0', '25', 'abc'];

    for (const months of cases) {
      const response = await request(app)
        .get(`/imports/co-codes/catalog?months=${months}`)
        .set('Cookie', 'kpi_session=session-manager');
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('bad_request');
    }
    expect(runner.fetchCoCodeCatalog).not.toHaveBeenCalled();
  });

  it('E3.4 runner không kết nối được thì 502 và thông điệp không dài quá 200 ký tự', async () => {
    const raw = `Khong ket noi duoc ECUS. ${'x'.repeat(240)}`;
    const runner = catalogRunner([]);
    runner.fetchCoCodeCatalog.mockRejectedValue(new Error(raw));
    const app = buildApp(runner);

    const response = await request(app).get('/imports/co-codes/catalog').set('Cookie', 'kpi_session=session-manager');

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('ecus_unavailable');
    expect(response.body.error.message).toBe(raw.slice(0, 200));
    expect(response.body.error.message.length).toBe(200);
  });

  it('E3.5 gọi lại trong 10 phút dùng bộ nhớ, refresh và đổi hồ sơ thì lấy lại', async () => {
    const runner = catalogRunner([{ code: 'B01', line_count: 4, declaration_count: 1 }]);
    const app = buildApp(runner);
    const asManager = (path: string) => request(app).get(path).set('Cookie', 'kpi_session=session-manager');

    expect((await asManager('/imports/co-codes/catalog')).status).toBe(200);
    expect((await asManager('/imports/co-codes/catalog')).status).toBe(200);
    expect(runner.fetchCoCodeCatalog).toHaveBeenCalledTimes(1);

    expect((await asManager('/imports/co-codes/catalog?refresh=1')).status).toBe(200);
    expect(runner.fetchCoCodeCatalog).toHaveBeenCalledTimes(2);

    const activated = await request(app)
      .post('/imports/ecus-profiles/b/activate')
      .set('Cookie', 'kpi_session=session-manager');
    expect(activated.status).toBe(200);
    expect((await asManager('/imports/co-codes/catalog')).status).toBe(200);
    expect(runner.fetchCoCodeCatalog).toHaveBeenCalledTimes(3);

    const saved = await request(app)
      .put('/imports/co-codes')
      .set('Cookie', 'kpi_session=session-manager')
      .send({ config: { blacklist: ['B05'] } });
    expect(saved.status).toBe(200);
    expect((await asManager('/imports/co-codes/catalog')).status).toBe(200);
    expect(runner.fetchCoCodeCatalog).toHaveBeenCalledTimes(4);
  });

  it('E3.6 người không có quyền syncManage thì 403', async () => {
    const runner = catalogRunner([]);
    const app = buildApp(runner);

    const response = await request(app).get('/imports/co-codes/catalog').set('Cookie', 'kpi_session=session-staff');

    expect(response.status).toBe(403);
    expect(runner.fetchCoCodeCatalog).not.toHaveBeenCalled();
  });

  it('E3.7 câu danh mục chỉ đọc, không có từ khóa ghi và không có dấu chấm phẩy', () => {
    const statement = ECUS_CO_CODE_CATALOG_QUERY.trim();
    expect(statement.startsWith('SELECT')).toBe(true);
    expect(statement).not.toContain(';');
    expect(statement).not.toMatch(/\b(INSERT|UPDATE|DELETE|MERGE|EXEC|INTO)\b/iu);
  });

  it('runner fetchCoCodeCatalog gửi đúng câu SQL, khoảng ngày và mật khẩu đã mở', async () => {
    process.env.KPI_CONFIG_ENCRYPTION_KEY = KEY;
    delete process.env.KPI_CONFIG_ENCRYPTION_KEY_FILE;
    resetSecretBoxForTests();
    (mssql as { ConnectionPool: unknown }).ConnectionPool = MockConnectionPool;
    const { createDefaultCoDiscrepancyRunner } = await import(
      '../../server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts'
    );
    const runner = createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig: async () =>
        ({
          connection: {
            server: 'SRV-A',
            database: 'ECUS5VNACCS',
            password: sealSecret('p1'),
            requestTimeout: 120,
          },
        }) as never,
    });

    const rows = await runner.fetchCoCodeCatalog({ from: '2026-01-01', to: '2026-12-17' });

    expect(queryCalls).toEqual([ECUS_CO_CODE_CATALOG_QUERY]);
    expect(inputCalls).toEqual([
      { name: 'from', value: '2026-01-01' },
      { name: 'to', value: '2026-12-17' },
    ]);
    expect(connectionPools.at(-1)?.config.password).toBe('p1');
    expect(rows).toEqual([{ code: 'B01', line_count: 2, declaration_count: 1 }]);
  });
});
