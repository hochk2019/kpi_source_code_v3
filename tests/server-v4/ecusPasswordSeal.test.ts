import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import Database from 'better-sqlite3';
import express from 'express';
import mssql from 'mssql';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_ROLE, MANAGER_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { resetSecretBoxForTests, sealSecret } from '../../server-v4/src/config/secretBox.ts';
import { buildDeclarationsRouter } from '../../server-v4/src/modules/declarations/declarationsRoutes.ts';
import {
  DeclarationsEcusSyncService,
  createDefaultEcusSqlHealthCheck,
} from '../../server-v4/src/modules/declarations/declarationsEcusSyncService.ts';
import {
  ECUS_SYNC_CONFIG_STORAGE_KEY,
  normalizeEcusSyncConfig,
  type EcusSyncConfigDocument,
} from '../../server-v4/src/modules/declarations/ecusSyncConfig.ts';
import { PostgresDeclarationsStore } from '../../server-v4/src/modules/declarations/postgresDeclarationsStore.ts';
import { SqliteDeclarationsStore } from '../../server-v4/src/modules/declarations/sqliteDeclarationsStore.ts';

const UNREADABLE =
  'Mật khẩu ECUS đã lưu không giải mã được (khóa mã hóa đã thay đổi). Hãy nhập lại mật khẩu ở Cấu hình nguồn → Kết nối ECUS.';
const KEY_A = 'khoa-a-ma-hoa-cau-hinh-ecus-1234567890';
const KEY_B = 'khoa-b-ma-hoa-cau-hinh-ecus-1234567890';
const ENV_KEYS = [
  'KPI_CONFIG_ENCRYPTION_KEY',
  'KPI_CONFIG_ENCRYPTION_KEY_FILE',
  'ECUS_SQL_SERVER',
  'ECUS_SQL_DATABASE',
  'ECUS_SQL_USER',
  'ECUS_SQL_PASSWORD',
] as const;
const savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};
const tempDirs: string[] = [];
const connectionPools: Array<{ config: { password?: string; server?: string } }> = [];
const OriginalConnectionPool = mssql.ConnectionPool;

class MockConnectionPool {
  config: { password?: string; server?: string };

  connected = false;

  constructor(config: { password?: string; server?: string }) {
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
    input() {
      return this;
    },
    query: async () => ({ recordset: [] }),
  });
}

vi.mock('../../apps/ecus-bridge/src/bridgeSecureCredentials.js', () => ({
  getSecureSqlCredentials: () => ({
    server: '',
    database: '',
    user: '',
    password: process.env.ECUS_SQL_PASSWORD ?? '',
  }),
  resetSecureSqlCredentialCache: () => {},
}));

function useKey(value: string): void {
  process.env.KPI_CONFIG_ENCRYPTION_KEY = value;
  delete process.env.KPI_CONFIG_ENCRYPTION_KEY_FILE;
  resetSecretBoxForTests();
}

function plainConfig(): EcusSyncConfigDocument {
  return normalizeEcusSyncConfig({
    activeProfileId: 'default',
    connection: { server: 'S1', database: 'DB1', user: 'sa', password: 'p1', requestTimeout: 120 },
    profiles: [
      {
        id: 'default',
        name: 'Mặc định',
        connection: { server: 'S1', database: 'DB1', user: 'sa', password: 'p1', requestTimeout: 120 },
        updatedAt: null,
        updatedBy: null,
      },
      {
        id: 'phu',
        name: 'Phụ',
        connection: { server: 'S2', database: 'DB2', user: 'sa', password: 'p2', requestTimeout: 120 },
        updatedAt: null,
        updatedBy: null,
      },
    ],
  });
}

function expectStoredPasswordsSealed(stored: EcusSyncConfigDocument): void {
  const passwords = [stored.connection.password, ...stored.profiles.map((profile) => profile.connection.password)];
  expect(passwords).toEqual([expect.stringMatching(/^enc:v1:/), expect.stringMatching(/^enc:v1:/), expect.stringMatching(/^enc:v1:/)]);
  const serialized = JSON.stringify(stored);
  expect(serialized.includes('"p1"')).toBe(false);
  expect(serialized.includes('"p2"')).toBe(false);
}

function readSqliteRaw(dbFile: string): EcusSyncConfigDocument {
  const database = new Database(dbFile, { readonly: true, fileMustExist: true });
  try {
    const row = database.prepare('SELECT value FROM kv_store WHERE key = ?').get(ECUS_SYNC_CONFIG_STORAGE_KEY) as {
      value: string;
    };
    return JSON.parse(row.value) as EcusSyncConfigDocument;
  } finally {
    database.close();
  }
}

function createTempDb(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpi-ecus-seal-'));
  tempDirs.push(dir);
  return path.join(dir, 'store.sqlite');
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

beforeEach(() => {
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  useKey(KEY_A);
  connectionPools.length = 0;
  (mssql as { ConnectionPool: unknown }).ConnectionPool = MockConnectionPool;
});

afterEach(() => {
  (mssql as { ConnectionPool: unknown }).ConnectionPool = OriginalConnectionPool;
  resetSecretBoxForTests();
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('niêm phong mật khẩu ECUS khi lưu (E2)', () => {
  it('E2.1 kho PostgreSQL và SQLite ghi mật khẩu đã niêm phong, không còn p1/p2', async () => {
    const input = plainConfig();
    const calls: Array<{ text: string; params?: unknown[] }> = [];
    const pool = {
      query: async (text: string, params?: unknown[]) => {
        calls.push({ text, params });
        return { rows: [] };
      },
    };
    const postgres = new PostgresDeclarationsStore(pool as never);
    await postgres.writeEcusSyncConfig(input, 'tester');
    const upsert = calls.find((call) => call.text.includes('INSERT INTO config_documents'));
    const postgresStored = JSON.parse(String(upsert?.params?.[1])) as EcusSyncConfigDocument;
    expectStoredPasswordsSealed(postgresStored);

    const dbFile = createTempDb();
    const sqlite = new SqliteDeclarationsStore(dbFile);
    await sqlite.writeEcusSyncConfig(input, 'tester');
    expectStoredPasswordsSealed(readSqliteRaw(dbFile));
  });

  it('E2.2 GET cấu hình và hồ sơ không trả mật khẩu, hasPassword đúng', async () => {
    const dbFile = createTempDb();
    const store = new SqliteDeclarationsStore(dbFile);
    await store.writeEcusSyncConfig(plainConfig(), 'tester');
    const app = express();
    app.use(express.json());
    app.use(
      buildDeclarationsRouter(
        { id: 'declarations', name: 'declarations', version: '4.0.0', basePath: '/api/v4/declarations', dependencies: [] },
        { getLegacyDbFile: () => null, readDeclarationRows: async () => [] } as never,
        store,
        createAuthStore() as never,
      ),
    );

    const configResponse = await request(app).get('/imports/ecus-config').set('Cookie', 'kpi_session=session-manager');
    const profilesResponse = await request(app).get('/imports/ecus-profiles').set('Cookie', 'kpi_session=session-manager');

    expect(configResponse.status).toBe(200);
    expect(configResponse.body.config.connection.password).toBe('');
    expect(configResponse.body.config.connection.hasPassword).toBe(true);
    expect(profilesResponse.status).toBe(200);
    expect(profilesResponse.body.profiles).toHaveLength(2);
    for (const profile of profilesResponse.body.profiles) {
      expect(profile.connection.password).toBe('');
      expect(profile.connection.hasPassword).toBe(true);
    }
    const serialized = `${JSON.stringify(configResponse.body)}${JSON.stringify(profilesResponse.body)}`;
    expect(serialized.includes('"p1"')).toBe(false);
    expect(serialized.includes('"p2"')).toBe(false);
    expect(serialized).not.toContain('enc:v1:');
  });

  it('E2.3 sửa hồ sơ preservePassword giữ nguyên từng ký tự chuỗi niêm phong', async () => {
    const dbFile = createTempDb();
    const store = new SqliteDeclarationsStore(dbFile);
    await store.writeEcusSyncConfig(plainConfig(), 'tester');
    const before = readSqliteRaw(dbFile).profiles.find((profile) => profile.id === 'phu')?.connection.password;
    const service = new DeclarationsEcusSyncService(store);
    const response = await service.updateProfile(
      { username: 'manager', permissions: { syncManage: true } } as never,
      'phu',
      { connection: { server: 'S2-b' }, preservePassword: true },
    );

    const after = readSqliteRaw(dbFile).profiles.find((profile) => profile.id === 'phu')?.connection.password;
    expect(before?.startsWith('enc:v1:')).toBe(true);
    expect(after).toBe(before);
    expect(response.profile.connection.password).toBe('');
    expect(response.profile.connection.hasPassword).toBe(true);
    expect(response.profile.connection.server).toBe('S2-b');
  });

  it('E2.4 runner fetch mở mật khẩu đã niêm phong trước khi đưa xuống SQL', async () => {
    const { createDefaultCoDiscrepancyRunner } = await import(
      '../../server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts'
    );
    const sealed = sealSecret('p1');
    const runner = createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig: async () =>
        ({
          connection: { server: 'SRV-A', database: 'ECUS5VNACCS', password: sealed, requestTimeout: 120 },
        }) as never,
    });

    await runner.fetch({ from: '2026-12-01', to: '2026-12-01' });

    expect(connectionPools.at(-1)?.config.password).toBe('p1');
    expect(JSON.stringify(connectionPools.at(-1)?.config)).not.toContain('enc:v1:');
  });

  it('E2.5 mật khẩu niêm phong bằng khóa khác thì runner báo 409 đúng câu', async () => {
    const { createDefaultCoDiscrepancyRunner } = await import(
      '../../server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts'
    );
    const sealed = sealSecret('p1');
    useKey(KEY_B);
    const runner = createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig: async () =>
        ({
          connection: { server: 'SRV-A', database: 'ECUS5VNACCS', password: sealed, requestTimeout: 120 },
        }) as never,
    });

    await expect(runner.fetch({ from: '2026-12-01', to: '2026-12-01' })).rejects.toMatchObject({
      statusCode: 409,
      code: 'ecus_password_unreadable',
      message: UNREADABLE,
    });
    expect(connectionPools).toHaveLength(0);
  });

  it('E2.6 health check và testProfile trả lỗi khóa, không ném và không mở kết nối', async () => {
    const sealed = sealSecret('p1');
    useKey(KEY_B);
    const stored = normalizeEcusSyncConfig({
      connection: { server: 'SRV-A', database: 'ECUS5VNACCS', password: sealed, requestTimeout: 120 },
    });
    const health = await createDefaultEcusSqlHealthCheck()(stored);
    expect(health).toMatchObject({
      ok: false,
      state: 'error',
      code: 'ecus_password_unreadable',
      message: UNREADABLE,
    });
    expect(connectionPools).toHaveLength(0);
    expect(JSON.stringify(health)).not.toContain(sealed);
    expect(JSON.stringify(health)).not.toContain('p1');

    const sqlHealthCheck = vi.fn(async () => {
      throw new Error('khong-duoc-mo-ket-noi');
    });
    const service = new DeclarationsEcusSyncService(
      {
        readEcusSyncConfig: async () => stored,
      } as never,
      sqlHealthCheck,
    );
    const probe = await service.testProfile(
      { username: 'manager', permissions: { syncManage: true } } as never,
      'default',
    );
    expect(probe).toMatchObject({ ok: false, code: 'ecus_password_unreadable', message: UNREADABLE });
    expect(sqlHealthCheck).not.toHaveBeenCalled();
    expect(JSON.stringify(probe)).not.toContain(sealed);
  });

  it('E2.7 tài liệu cũ mật khẩu thường vẫn kết nối được và lần lưu sau ghi enc:v1', async () => {
    const { createDefaultCoDiscrepancyRunner } = await import(
      '../../server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts'
    );
    const dbFile = createTempDb();
    const store = new SqliteDeclarationsStore(dbFile);
    await store.writeEcusSyncConfig(normalizeEcusSyncConfig({ connection: { server: 'S0', database: 'DB0', password: '' } }), 'tester');
    const legacy = normalizeEcusSyncConfig({
      connection: { server: 'SRV-A', database: 'ECUS5VNACCS', user: 'sa', password: 'p1', requestTimeout: 120 },
    });
    const database = new Database(dbFile);
    try {
      database
        .prepare('INSERT INTO kv_store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
        .run(ECUS_SYNC_CONFIG_STORAGE_KEY, JSON.stringify(legacy));
    } finally {
      database.close();
    }

    const runner = createDefaultCoDiscrepancyRunner({ getLegacyDbFile: () => null } as never, {
      loadConfig: () => store.readEcusSyncConfig(),
    });
    await runner.fetch({ from: '2026-12-01', to: '2026-12-01' });
    expect(connectionPools.at(-1)?.config.password).toBe('p1');

    const current = await store.readEcusSyncConfig();
    await store.writeEcusSyncConfig(current as EcusSyncConfigDocument, 'tester');
    const stored = readSqliteRaw(dbFile);
    expect(stored.connection.password.startsWith('enc:v1:')).toBe(true);
    expect(JSON.stringify(stored).includes('"p1"')).toBe(false);
  });
});
