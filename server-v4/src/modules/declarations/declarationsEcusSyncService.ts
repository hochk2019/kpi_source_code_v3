import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

import { normalizeStr } from '../../legacy/legacy-normalizers.js';
import {
  createDefaultEcusSyncConfig,
  ECUS_PASSWORD_UNREADABLE_MESSAGE,
  ecusProfileNamesEqual,
  formatEcusSyncConfigForClient,
  MAX_ECUS_CONNECTION_PROFILES,
  mergeEcusSyncConfig,
  normalizeEcusProfileName,
  normalizeEcusSyncConfig,
  openEcusConnectionSecrets,
  requestTimeoutToMs,
  type EcusConnectionProfile,
  type EcusProfileView,
  type EcusSyncConfigDocument,
} from './ecusSyncConfig.js';
import type { DeclarationActor, DeclarationsStore } from './declarationsStore.js';
import { DeclarationsHttpError } from './declarationsService.js';

type SqlRequestLike = {
  timeout?: number;
  query: (statement: string) => Promise<unknown>;
};

type SqlPoolLike = {
  request: () => SqlRequestLike;
};

type SqlPoolManager = {
  getPool: (config: Record<string, unknown>) => Promise<SqlPoolLike>;
  close: () => Promise<void>;
};

type SqlBridgeModule = {
  buildSqlConnectionConfig: (config: unknown) => Record<string, unknown>;
  createSqlPoolManager: () => SqlPoolManager;
};

const require = createRequire(import.meta.url);
const { buildSqlConnectionConfig, createSqlPoolManager } =
  require('../../../../apps/ecus-bridge/src/sqlBridge.js') as SqlBridgeModule;

export type EcusSqlHealthCheck = (
  config: EcusSyncConfigDocument,
) => Promise<Record<string, unknown>>;

export function createDefaultEcusSqlHealthCheck(): EcusSqlHealthCheck {
  return async (config) => {
    const opened = openEcusConnectionSecrets(config);
    if (!opened.ok) {
      return {
        ok: false,
        state: 'error',
        code: 'ecus_password_unreadable',
        message: ECUS_PASSWORD_UNREADABLE_MESSAGE,
      };
    }
    const rawConnectionConfig = buildSqlConnectionConfig(opened.config);
    const server = normalizeStr(rawConnectionConfig.server);
    const database = normalizeStr(rawConnectionConfig.database);
    if (!server || !database) {
      return {
        ok: false,
        state: 'not_configured',
        message: 'Chưa cấu hình máy chủ hoặc cơ sở dữ liệu SQL Server',
      };
    }

    // Convert requestTimeout from seconds (config unit) → milliseconds (SQL pool/request unit).
    // Default: 120s = 120000ms.
    const timeoutMs = requestTimeoutToMs(rawConnectionConfig.requestTimeout);
    const connectionConfig = { ...rawConnectionConfig, requestTimeout: timeoutMs };

    const sqlPoolManager = createSqlPoolManager();
    try {
      const pool = await sqlPoolManager.getPool(connectionConfig);
      const request = pool.request();
      if (timeoutMs > 0) {
        request.timeout = timeoutMs;
      }

      await request.query('SELECT 1 AS ok');
      return {
        ok: true,
        state: 'ready',
        server,
        database,
        checkedAt: new Date().toISOString(),
      };
    } catch (error) {
      const errorRecord = isRecord(error) ? error : {};
      return {
        ok: false,
        state: isSqlTimeoutError(error) ? 'timeout' : 'error',
        message: error instanceof Error ? error.message : 'Không thể kết nối SQL Server',
        code: errorRecord.code ?? null,
        number: errorRecord.number ?? null,
        checkedAt: new Date().toISOString(),
      };
    } finally {
      await sqlPoolManager.close();
    }
  };
}

export class DeclarationsEcusSyncService {
  constructor(
    private readonly store: DeclarationsStore,
    private readonly sqlHealthCheck: EcusSqlHealthCheck = createDefaultEcusSqlHealthCheck(),
    private readonly hooks: { onSourceChanged?: () => void } = {},
  ) {}

  async readConfig(actor: DeclarationActor): Promise<
    ReturnType<typeof formatEcusSyncConfigForClient>
  > {
    this.requireSyncManager(actor);
    return formatEcusSyncConfigForClient(await this.readConfigInternal());
  }

  async updateConfig(
    actor: DeclarationActor,
    patch: Record<string, unknown>,
    options: {
      preservePassword?: boolean;
    } = {},
  ): Promise<ReturnType<typeof formatEcusSyncConfigForClient>> {
    this.requireSyncManager(actor);
    const current = await this.readConfigInternal();
    const merged = mergeEcusSyncConfig(current, patch, {
      preservePassword: options.preservePassword === true,
    });
    const next: EcusSyncConfigDocument = {
      ...merged,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.username,
    };
    const stored = await this.store.writeEcusSyncConfig(next, actor.username);
    return formatEcusSyncConfigForClient(stored);
  }

  async listProfiles(actor: DeclarationActor): Promise<{
    profiles: EcusProfileView[];
    activeProfileId: string;
  }> {
    this.requireSyncManager(actor);
    const view = formatEcusSyncConfigForClient(await this.readConfigInternal());
    return { profiles: view.profiles, activeProfileId: view.activeProfile.id };
  }

  async createProfile(
    actor: DeclarationActor,
    input: { name?: unknown; connection?: unknown },
  ): Promise<{ profile: EcusProfileView; profiles: EcusProfileView[]; activeProfileId: string }> {
    this.requireSyncManager(actor);
    const current = await this.readConfigInternal();
    const name = this.requireProfileName(input.name);
    this.assertProfileNameAvailable(current.profiles, name);
    if (current.profiles.length >= MAX_ECUS_CONNECTION_PROFILES) {
      throw new DeclarationsHttpError(409, 'profile_limit', 'Tối đa 10 hồ sơ.');
    }
    const now = new Date().toISOString();
    const created: EcusConnectionProfile = {
      id: `profile-${randomUUID()}`,
      name,
      connection: normalizeEcusSyncConfig({ connection: isRecord(input.connection) ? input.connection : {} }).connection,
      updatedAt: now,
      updatedBy: actor.username,
    };
    const stored = await this.store.writeEcusSyncConfig(
      normalizeEcusSyncConfig({
        ...current,
        profiles: [...current.profiles, created],
        updatedAt: now,
        updatedBy: actor.username,
      }),
      actor.username,
    );
    return this.profileMutationResult(stored, created.id);
  }

  async updateProfile(
    actor: DeclarationActor,
    id: string,
    input: { name?: unknown; connection?: unknown; preservePassword?: boolean },
  ): Promise<{ profile: EcusProfileView; profiles: EcusProfileView[]; activeProfileId: string }> {
    this.requireSyncManager(actor);
    const current = await this.readConfigInternal();
    const existing = this.requireProfile(current, id);
    const name = input.name === undefined ? existing.name : this.requireProfileName(input.name);
    this.assertProfileNameAvailable(current.profiles, name, existing.id);
    const connectionPatch = isRecord(input.connection) ? input.connection : null;
    const connection = connectionPatch
      ? mergeProfileConnection(existing.connection, connectionPatch, input.preservePassword === true)
      : existing.connection;
    const now = new Date().toISOString();
    const profiles = current.profiles.map((profile) =>
      profile.id === existing.id ? { ...profile, name, connection, updatedAt: now, updatedBy: actor.username } : profile,
    );
    const stored = await this.store.writeEcusSyncConfig(
      normalizeEcusSyncConfig({
        ...current,
        profiles,
        updatedAt: now,
        updatedBy: actor.username,
      }),
      actor.username,
    );
    this.hooks.onSourceChanged?.();
    return this.profileMutationResult(stored, existing.id);
  }

  async deleteProfile(
    actor: DeclarationActor,
    id: string,
  ): Promise<{ profiles: EcusProfileView[]; activeProfileId: string }> {
    this.requireSyncManager(actor);
    const current = await this.readConfigInternal();
    this.requireProfile(current, id);
    if (current.profiles.length <= 1) {
      throw new DeclarationsHttpError(409, 'profile_last', 'Phải còn ít nhất một hồ sơ.');
    }
    if (id === current.activeProfileId) {
      throw new DeclarationsHttpError(409, 'profile_active', 'Không xóa được hồ sơ đang dùng.');
    }
    const now = new Date().toISOString();
    const stored = await this.store.writeEcusSyncConfig(
      normalizeEcusSyncConfig({
        ...current,
        profiles: current.profiles.filter((profile) => profile.id !== id),
        updatedAt: now,
        updatedBy: actor.username,
      }),
      actor.username,
    );
    this.hooks.onSourceChanged?.();
    const view = formatEcusSyncConfigForClient(stored);
    return { profiles: view.profiles, activeProfileId: view.activeProfile.id };
  }

  async activateProfile(
    actor: DeclarationActor,
    id: string,
  ): Promise<{ profiles: EcusProfileView[]; activeProfileId: string }> {
    this.requireSyncManager(actor);
    const current = await this.readConfigInternal();
    this.requireProfile(current, id);
    const now = new Date().toISOString();
    const stored = await this.store.writeEcusSyncConfig(
      normalizeEcusSyncConfig({
        ...current,
        activeProfileId: id,
        updatedAt: now,
        updatedBy: actor.username,
      }),
      actor.username,
    );
    this.hooks.onSourceChanged?.();
    const view = formatEcusSyncConfigForClient(stored);
    return { profiles: view.profiles, activeProfileId: view.activeProfile.id };
  }

  async testProfile(actor: DeclarationActor, id: string): Promise<Record<string, unknown>> {
    this.requireSyncManager(actor);
    const current = await this.readConfigInternal();
    this.requireProfile(current, id);
    const probe = normalizeEcusSyncConfig({ ...current, activeProfileId: id });
    const opened = openEcusConnectionSecrets(probe);
    if (!opened.ok) {
      return {
        ok: false,
        state: 'error',
        code: 'ecus_password_unreadable',
        message: ECUS_PASSWORD_UNREADABLE_MESSAGE,
      };
    }
    return normalizeSqlHealthPayload(await this.sqlHealthCheck(opened.config));
  }

  async readStatus(actor: DeclarationActor): Promise<{
    backend: {
      ok: true;
      state: 'online';
      checkedAt: string;
    };
    database: Record<string, unknown>;
    config: ReturnType<typeof formatEcusSyncConfigForClient>;
  }> {
    this.requireSyncManager(actor);
    const config = await this.readConfigInternal();
    const [database] = await Promise.all([this.sqlHealthCheck(config)]);

    return {
      backend: {
        ok: true,
        state: 'online',
        checkedAt: new Date().toISOString(),
      },
      database: normalizeSqlHealthPayload(database),
      config: formatEcusSyncConfigForClient(config),
    };
  }

  private async readConfigInternal(): Promise<EcusSyncConfigDocument> {
    const stored = await this.store.readEcusSyncConfig();
    return stored ? normalizeEcusSyncConfig(stored) : createDefaultEcusSyncConfig();
  }

  private requireProfile(config: EcusSyncConfigDocument, id: string): EcusConnectionProfile {
    const profile = config.profiles.find((entry) => entry.id === id);
    if (!profile) {
      throw new DeclarationsHttpError(404, 'profile_not_found', 'Hồ sơ không còn tồn tại. Hãy tải lại trang.');
    }
    return profile;
  }

  private requireProfileName(value: unknown): string {
    const name = normalizeEcusProfileName(value);
    if (!name) {
      throw new DeclarationsHttpError(400, 'invalid_profile_name', 'Nhập tên hồ sơ (tối đa 60 ký tự).');
    }
    return name;
  }

  private assertProfileNameAvailable(profiles: EcusConnectionProfile[], name: string, exceptId?: string): void {
    const taken = profiles.some((profile) => profile.id !== exceptId && ecusProfileNamesEqual(profile.name, name));
    if (taken) {
      throw new DeclarationsHttpError(409, 'profile_name_taken', 'Tên hồ sơ đã tồn tại.');
    }
  }

  private profileMutationResult(
    stored: EcusSyncConfigDocument,
    id: string,
  ): { profile: EcusProfileView; profiles: EcusProfileView[]; activeProfileId: string } {
    const view = formatEcusSyncConfigForClient(stored);
    const profile = view.profiles.find((entry) => entry.id === id);
    if (!profile) {
      throw new DeclarationsHttpError(404, 'profile_not_found', 'Hồ sơ không còn tồn tại. Hãy tải lại trang.');
    }
    return { profile, profiles: view.profiles, activeProfileId: view.activeProfile.id };
  }

  private requireSyncManager(actor: DeclarationActor): void {
    if (actor.permissions?.syncManage === true) {
      return;
    }

    throw new DeclarationsHttpError(
      403,
      'forbidden',
      'Tài khoản hiện không có quyền quản lý đồng bộ ECUS.',
    );
  }
}

function mergeProfileConnection(
  current: EcusSyncConfigDocument['connection'],
  patch: Record<string, unknown>,
  preservePassword: boolean,
): EcusSyncConfigDocument['connection'] {
  const optionsPatch = isRecord(patch.options) ? patch.options : {};
  const next: EcusSyncConfigDocument['connection'] = {
    ...current,
    ...patch,
    options: {
      ...current.options,
      ...optionsPatch,
    },
  };
  if (preservePassword && !Object.prototype.hasOwnProperty.call(patch, 'password')) {
    next.password = current.password || '';
  } else if (!Object.prototype.hasOwnProperty.call(patch, 'password')) {
    next.password = '';
  } else {
    next.password = patch.password == null ? '' : String(patch.password);
  }
  return next;
}

function normalizeSqlHealthPayload(value: unknown): Record<string, unknown> {
  if (isRecord(value)) {
    return { ...value };
  }

  return {
    ok: false,
    state: 'error',
    message: 'Không thể kiểm tra trạng thái SQL Server',
  };
}

function isSqlTimeoutError(value: unknown): boolean {
  const record = isRecord(value) ? value : {};
  const code = normalizeStr(record.code).toUpperCase();
  const message =
    value instanceof Error ? value.message.toLowerCase() : normalizeStr(record.message).toLowerCase();
  return code.includes('TIMEOUT') || message.includes('timeout') || message.includes('timed out');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
