import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import mssql from 'mssql';

const connectionPools: Array<{ config: { server?: string; requestTimeout?: number } }> = [];
const queryCalls: string[] = [];
const inputCalls: Array<{ name: string; value: unknown }> = [];
const OriginalConnectionPool = mssql.ConnectionPool;

class MockConnectionPool {
  config: { server?: string; requestTimeout?: number };

  connected = false;

  constructor(config: { server?: string; requestTimeout?: number }) {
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
    input(name: string, _type: unknown, value: unknown) {
      inputCalls.push({ name, value });
      return this;
    },
    query: async (statement: string) => {
      queryCalls.push(statement);
      return { recordset: [] };
    },
  });
}

vi.mock('../../apps/ecus-bridge/src/bridgeSecureCredentials.js', () => ({
  getSecureSqlCredentials: () => ({
    server: `${process.env.ECUS_SQL_SERVER ?? ''}`.trim(),
    database: `${process.env.ECUS_SQL_DATABASE ?? ''}`.trim(),
    user: `${process.env.ECUS_SQL_USER ?? ''}`.trim(),
    password: process.env.ECUS_SQL_PASSWORD ?? '',
  }),
  resetSecureSqlCredentialCache: () => {},
}));

const RANGE = { from: '2026-12-01', to: '2026-12-01' };
const SQL_ENV_KEYS = ['ECUS_SQL_SERVER', 'ECUS_SQL_DATABASE', 'ECUS_SQL_USER', 'ECUS_SQL_PASSWORD'] as const;
const savedEnv: Partial<Record<(typeof SQL_ENV_KEYS)[number], string | undefined>> = {};

function clearSqlEnv(): void {
  for (const key of SQL_ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
}

function restoreSqlEnv(): void {
  for (const key of SQL_ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
}

function resetCaptures(): void {
  connectionPools.length = 0;
  queryCalls.length = 0;
  inputCalls.length = 0;
}

type RunnerModule = typeof import('../../server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts');
type ConfigModule = typeof import('../../server-v4/src/modules/declarations/ecusSyncConfig.ts');

async function loadRunner(): Promise<{ runnerMod: RunnerModule; configMod: ConfigModule }> {
  const [runnerMod, configMod] = await Promise.all([
    import('../../server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts'),
    import('../../server-v4/src/modules/declarations/ecusSyncConfig.ts'),
  ]);
  return { runnerMod, configMod };
}

describe('runner đọc cấu hình ECUS đã lưu (C1)', () => {
  beforeEach(() => {
    clearSqlEnv();
    resetCaptures();
    // Runner nạp sqlBridge bằng createRequire nên vi.mock('mssql') không tới pool.
    // Thay ConnectionPool trên đúng module mssql mà bridge đang giữ.
    (mssql as { ConnectionPool: unknown }).ConnectionPool = MockConnectionPool;
  });

  afterEach(() => {
    (mssql as { ConnectionPool: unknown }).ConnectionPool = OriginalConnectionPool;
    restoreSqlEnv();
  });

  it('C1.1 loadConfig có server SRV-A và requestTimeout 360 thì cấu hình SQL dùng server đó và 360000 ms', async () => {
    const { runnerMod } = await loadRunner();
    const reader = { getLegacyDbFile: () => null };
    const runner = runnerMod.createDefaultCoDiscrepancyRunner(reader as never, {
      loadConfig: async () =>
        ({
          connection: {
            server: 'SRV-A',
            database: 'ECUS5VNACCS',
            requestTimeout: 360,
          },
        }) as never,
    });

    await runner.fetch(RANGE);

    expect(connectionPools.at(-1)?.config).toMatchObject({
      server: 'SRV-A',
      requestTimeout: 360000,
    });
  });

  it('C1.2 loadConfig trả null và không có file cũ thì lỗi 400 bad_request vì chưa cấu hình SQL Server', async () => {
    const { runnerMod } = await loadRunner();
    const loadConfig = vi.fn(async () => null);
    const runner = runnerMod.createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig,
    });

    await expect(runner.fetch(RANGE)).rejects.toMatchObject({
      statusCode: 400,
      code: 'bad_request',
      message: expect.stringContaining('Chưa cấu hình kết nối SQL Server'),
    });
    expect(loadConfig).toHaveBeenCalledTimes(1);
    expect(connectionPools).toHaveLength(0);
  });

  it('C1.3 loadConfig ném lỗi thì rơi về cách cũ và không ném lỗi của loadConfig', async () => {
    const { runnerMod } = await loadRunner();
    const loadConfig = vi.fn(async () => {
      throw new Error('config-store-down');
    });
    const runner = runnerMod.createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig,
    });

    try {
      await runner.fetch(RANGE);
      expect.unreachable('fetch phải báo chưa cấu hình');
    } catch (error) {
      expect(error).toMatchObject({
        statusCode: 400,
        code: 'bad_request',
      });
      expect(error instanceof Error ? error.message : '').toContain('Chưa cấu hình kết nối SQL Server');
      expect(error instanceof Error ? error.message : '').not.toContain('config-store-down');
    }
    expect(loadConfig).toHaveBeenCalledTimes(1);
  });

  it('C1.4 cấu hình lưu includeTaxCodes 0101 và fetch không truyền bộ lọc thì bộ lọc xuống bridge chứa 0101', async () => {
    const { runnerMod } = await loadRunner();
    const runner = runnerMod.createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig: async () =>
        ({
          connection: { server: 'SRV-A', database: 'ECUS5VNACCS', requestTimeout: 120 },
          includeTaxCodes: ['0101'],
        }) as never,
    });

    await runner.fetch(RANGE);

    expect(inputCalls.map((entry) => entry.value)).toContain('0101');
  });

  it('C1.5 cấu hình lưu query đời cũ thì truy vấn chạy là DEFAULT_ECUS_QUERY mới', async () => {
    const { runnerMod, configMod } = await loadRunner();
    const legacyQuery = ['SELECT lp.So_TK FROM dbo.DTBLP AS lp', ') AS items', ') AS co_counts'].join(' ');
    const runner = runnerMod.createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig: async () =>
        ({
          connection: { server: 'SRV-A', database: 'ECUS5VNACCS', requestTimeout: 120 },
          query: legacyQuery,
        }) as never,
    });

    await runner.fetch(RANGE);

    expect(queryCalls).toContain(configMod.DEFAULT_ECUS_QUERY);
    expect(queryCalls.some((statement) => statement.includes(') AS co_counts'))).toBe(false);
  });

  it('C1.6 fetchInventory và fetchOperators cũng dùng loadConfig', async () => {
    const { runnerMod } = await loadRunner();
    const loadConfig = vi.fn(async () => ({
      connection: { server: 'SRV-B', database: 'ECUS5VNACCS', requestTimeout: 180 },
    }));
    const runner = runnerMod.createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig: loadConfig as never,
    });

    await runner.fetchInventory(RANGE);
    await runner.fetchOperators(RANGE);

    expect(loadConfig).toHaveBeenCalledTimes(2);
    expect(connectionPools[0]?.config).toMatchObject({
      server: 'SRV-B',
      requestTimeout: 180000,
    });
  });

  it('C1.7 declarationsRoutes dựng runner mặc định gọi store.readEcusSyncConfig khi fetch', async () => {
    const express = (await import('express')).default;
    const request = (await import('supertest')).default;
    const { buildDeclarationsRouter } = await import(
      '../../server-v4/src/modules/declarations/declarationsRoutes.ts'
    );
    const { createNoopDeclarationsStore } = await import(
      '../../server-v4/src/modules/declarations/noopDeclarationsStore.ts'
    );
    const { MANAGER_ROLE, getPermissionTemplate } = await import('../../packages/domain/src/accountRoles.js');
    const readEcusSyncConfig = vi.fn(async () => null);
    const store = createNoopDeclarationsStore();
    store.readEcusSyncConfig = readEcusSyncConfig;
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
        { getLegacyDbFile: () => null } as never,
        store,
        {
          async listAccounts() {
            return [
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
            ];
          },
          async saveAccounts() {},
          async readSession(token: string) {
            if (token !== 'session-manager') {
              return null;
            }
            return {
              token,
              username: 'manager',
              createdAt: Date.now(),
              expiresAt: Date.now() + 60_000,
            };
          },
          async createSession() {
            return null;
          },
          async deleteSession() {},
          async deleteSessionsForUser() {},
        },
      ),
    );

    const response = await request(app)
      .post('/imports/ecus-preview')
      .set('Cookie', 'kpi_session=session-manager')
      .send({ from: '2026-12-01', to: '2026-12-01' });

    expect(readEcusSyncConfig).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'bad_request',
      message: expect.stringContaining('Chưa cấu hình kết nối SQL Server'),
    });
  });
});
