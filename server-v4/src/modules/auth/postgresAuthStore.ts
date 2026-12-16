import type { Pool } from 'pg';

import type { AuthStore } from './authStore.js';
import type {
  AccountAdminRecord,
  AuthAccountRecord,
  AuthAccountStatus,
  AuthSessionRecord,
  CreateSessionMeta,
  SessionAdminRecord,
} from './authTypes.js';
import {
  LOGIN_LOCK_AFTER,
  LOGIN_LOCK_MINUTES,
  createSessionRecord,
  normalizePermissionOverrides,
  normalizeStoredAccountRecord,
  normalizeStoredAccounts,
  normalizeUsername,
  sortAuthAccounts,
  toPermissionOverrides,
} from './authShared.js';

type PoolLike = Pick<Pool, 'query'>;

type AuthAccountRow = {
  username?: unknown;
  password_hash?: unknown;
  role?: unknown;
  display_name?: unknown;
  permissions_override?: unknown;
  updated_at?: unknown;
  member_id?: unknown;
  member_name?: unknown;
  team_id?: unknown;
  team_name?: unknown;
  status?: unknown;
  must_change_password?: unknown;
  last_login_at?: unknown;
  locked_until?: unknown;
  created_at?: unknown;
};

type AuthSessionRow = {
  session_token?: unknown;
  username?: unknown;
  created_at?: unknown;
  expires_at?: unknown;
  last_seen_at?: unknown;
  ip?: unknown;
  machine_name?: unknown;
  user_agent?: unknown;
  view_as_by?: unknown;
};

// design 4.1: bootstrap fallback cho cài đặt mới; nâng cấp schema trên hệ thống
// đang chạy luôn đi qua migration (028), không qua các câu CREATE này.
const CREATE_AUTH_ACCOUNTS_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS auth_accounts (' +
  'username TEXT PRIMARY KEY, ' +
  'password_hash TEXT NOT NULL, ' +
  'role TEXT NOT NULL, ' +
  'display_name TEXT NOT NULL, ' +
  "permissions_override JSONB NOT NULL DEFAULT '{}'::jsonb, " +
  'member_id TEXT NULL, ' +
  'member_name TEXT NULL, ' +
  'team_id TEXT NULL, ' +
  'team_name TEXT NULL, ' +
  "status TEXT NOT NULL DEFAULT 'active', " +
  'must_change_password BOOLEAN NOT NULL DEFAULT FALSE, ' +
  'last_login_at TIMESTAMPTZ NULL, ' +
  'failed_login_count INTEGER NOT NULL DEFAULT 0, ' +
  'locked_until TIMESTAMPTZ NULL, ' +
  'created_at TIMESTAMPTZ NULL, ' +
  'updated_at TEXT NOT NULL' +
  ')';

const CREATE_AUTH_SESSIONS_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS auth_sessions (' +
  'session_token TEXT PRIMARY KEY, ' +
  'username TEXT NOT NULL REFERENCES auth_accounts(username) ON DELETE CASCADE, ' +
  'created_at BIGINT NOT NULL, ' +
  'expires_at BIGINT NOT NULL, ' +
  'last_seen_at BIGINT NULL, ' +
  'ip TEXT NULL, ' +
  'machine_name TEXT NULL, ' +
  'user_agent TEXT NULL, ' +
  'view_as_by TEXT NULL' +
  ')';

const CREATE_AUTH_SESSION_USERNAME_INDEX_SQL =
  'CREATE INDEX IF NOT EXISTS idx_auth_sessions_username ON auth_sessions(username)';

const CREATE_AUTH_SESSION_EXPIRY_INDEX_SQL =
  'CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at ON auth_sessions(expires_at)';

const READ_AUTH_ACCOUNTS_SQL =
  'SELECT username, password_hash, role, display_name, permissions_override, updated_at, member_id, member_name, team_id, team_name ' +
  'FROM auth_accounts ' +
  "WHERE status = 'active' " +
  'ORDER BY username ASC';

const READ_ALL_AUTH_ACCOUNTS_SQL =
  'SELECT username, password_hash, role, display_name, permissions_override, updated_at, member_id, member_name, team_id, team_name, ' +
  'status, must_change_password, last_login_at, locked_until, created_at ' +
  'FROM auth_accounts ' +
  'ORDER BY username ASC';

// design 4.2: ON CONFLICT không đụng cột status — kẻo sửa hồ sơ một tài khoản
// đang khóa lại mở khóa nó, hay làm sống lại tài khoản đã xóa. Khóa/mở khóa/
// xóa/khôi phục đi qua setAccountStatus. Bốn cột mới (must_change_password,
// last_login_at, failed_login_count, locked_until) cũng không nằm trong upsert
// nên không bao giờ bị saveAccounts ghi đè.
const UPSERT_AUTH_ACCOUNT_SQL =
  'INSERT INTO auth_accounts ' +
  '(username, password_hash, role, display_name, permissions_override, updated_at, member_id, member_name, team_id, team_name, status) ' +
  "VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, 'active') " +
  'ON CONFLICT (username) DO UPDATE SET ' +
  'password_hash = EXCLUDED.password_hash, ' +
  'role = EXCLUDED.role, ' +
  'display_name = EXCLUDED.display_name, ' +
  'permissions_override = EXCLUDED.permissions_override, ' +
  'updated_at = EXCLUDED.updated_at, ' +
  'member_id = EXCLUDED.member_id, ' +
  'member_name = EXCLUDED.member_name, ' +
  'team_id = EXCLUDED.team_id, ' +
  'team_name = EXCLUDED.team_name';

const SET_ACCOUNT_STATUS_SQL =
  'UPDATE auth_accounts SET status = $1 WHERE username = $2';

const SET_MUST_CHANGE_PASSWORD_SQL =
  'UPDATE auth_accounts SET must_change_password = $1 WHERE username = $2';

const RECORD_LOGIN_SUCCESS_SQL =
  'UPDATE auth_accounts SET last_login_at = $1, failed_login_count = 0, locked_until = NULL WHERE username = $2';

const INCREMENT_FAILED_LOGIN_SQL =
  'UPDATE auth_accounts SET failed_login_count = failed_login_count + 1 WHERE username = $1 RETURNING failed_login_count';

const LOCK_LOGIN_SQL =
  'UPDATE auth_accounts SET failed_login_count = 0, locked_until = $1 WHERE username = $2';

const CLEAR_LOGIN_LOCK_SQL =
  'UPDATE auth_accounts SET failed_login_count = 0, locked_until = NULL WHERE username = $1';

const READ_AUTH_SESSION_SQL =
  'SELECT session_token, username, created_at, expires_at, view_as_by ' +
  'FROM auth_sessions ' +
  'WHERE session_token = $1';

const LIST_AUTH_SESSIONS_SQL =
  'SELECT session_token, username, created_at, expires_at, last_seen_at, ip, machine_name, user_agent, view_as_by ' +
  'FROM auth_sessions ' +
  'WHERE expires_at > $1 ' +
  'ORDER BY created_at DESC';

const TOUCH_AUTH_SESSION_SQL =
  'UPDATE auth_sessions SET last_seen_at = $1 WHERE session_token = $2';

const PRUNE_AUTH_SESSIONS_SQL = 'DELETE FROM auth_sessions WHERE expires_at <= $1';
const INSERT_AUTH_SESSION_SQL =
  'INSERT INTO auth_sessions (session_token, username, created_at, expires_at, ip, machine_name, user_agent, view_as_by) ' +
  'VALUES ($1, $2, $3, $4, $5, $6, $7, $8)';
const DELETE_AUTH_SESSION_SQL = 'DELETE FROM auth_sessions WHERE session_token = $1';
const DELETE_AUTH_SESSIONS_FOR_USER_SQL = 'DELETE FROM auth_sessions WHERE username = $1';

export class PostgresAuthStore implements AuthStore {
  private initializationPromise: Promise<void> | null = null;

  constructor(private readonly pool: PoolLike) {}

  async listAccounts(): Promise<AuthAccountRecord[]> {
    await this.ensureInitialized();
    const result = await this.pool.query<AuthAccountRow>(READ_AUTH_ACCOUNTS_SQL);
    const { accounts, mutated } = normalizeStoredAccounts(
      result.rows.map((row) => ({
        username: row.username,
        passwordHash: row.password_hash,
        role: row.role,
        name: row.display_name,
        permissions: normalizePermissionOverrides(row.permissions_override),
        updatedAt: row.updated_at,
        memberId: row.member_id,
        memberName: row.member_name,
        teamId: row.team_id,
        teamName: row.team_name,
      })),
    );

    if (mutated) {
      await this.saveAccounts(accounts);
    }

    return accounts;
  }

  async listAllAccounts(): Promise<AccountAdminRecord[]> {
    await this.ensureInitialized();
    const result = await this.pool.query<AuthAccountRow>(READ_ALL_AUTH_ACCOUNTS_SQL);
    const records: AccountAdminRecord[] = [];

    for (const row of result.rows) {
      const base = normalizeStoredAccountRecord({
        username: row.username,
        passwordHash: row.password_hash,
        role: row.role,
        name: row.display_name,
        permissions: normalizePermissionOverrides(row.permissions_override),
        updatedAt: row.updated_at,
        memberId: row.member_id,
        memberName: row.member_name,
        teamId: row.team_id,
        teamName: row.team_name,
      });
      if (!base) {
        continue;
      }

      records.push({
        ...base,
        status: normalizeAccountStatus(row.status),
        mustChangePassword: row.must_change_password === true,
        lastLoginAt: toIsoStringOrNull(row.last_login_at),
        lockedUntil: toIsoStringOrNull(row.locked_until),
        createdAt: toIsoStringOrNull(row.created_at),
      });
    }

    sortAuthAccounts(records);
    return records;
  }

  async saveAccounts(accounts: readonly AuthAccountRecord[]): Promise<void> {
    await this.ensureInitialized();
    const normalized = Array.from(accounts)
      .map((entry) => normalizeStoredAccountRecord(entry))
      .filter((entry): entry is AuthAccountRecord => Boolean(entry));
    sortAuthAccounts(normalized);

    for (const account of normalized) {
      await this.upsertAccountRow(account);
    }
    // cng-gtdy.23: KHÔNG còn luật "vắng mặt trong danh sách = đã xóa". Luật đó
    // khiến một lượt sửa bất kỳ đan xen với lượt tạo tài khoản (hoặc ngược lại)
    // đánh dấu xóa tài khoản mới. Xóa mềm chỉ qua setAccountStatus.
  }

  // cng-gtdy.23: ghi đúng một dòng — sửa một tài khoản không đụng các dòng khác.
  async saveAccount(account: AuthAccountRecord): Promise<void> {
    await this.ensureInitialized();
    const normalized = normalizeStoredAccountRecord(account);
    if (!normalized) {
      return;
    }

    await this.upsertAccountRow(normalized);
  }

  private async upsertAccountRow(account: AuthAccountRecord): Promise<void> {
    await this.pool.query(UPSERT_AUTH_ACCOUNT_SQL, [
      account.username,
      account.passwordHash,
      account.role,
      account.name,
      JSON.stringify(toPermissionOverrides(account.role, account.permissions)),
      account.updatedAt,
      account.memberId,
      account.memberName,
      account.teamId,
      account.teamName,
    ]);
  }

  async setAccountStatus(username: string, status: AuthAccountStatus): Promise<void> {
    const normalizedUsername = normalizeUsername(username);
    if (!normalizedUsername) {
      return;
    }

    await this.ensureInitialized();
    await this.pool.query(SET_ACCOUNT_STATUS_SQL, [status, normalizedUsername]);
  }

  async setMustChangePassword(username: string, value: boolean): Promise<void> {
    const normalizedUsername = normalizeUsername(username);
    if (!normalizedUsername) {
      return;
    }

    await this.ensureInitialized();
    await this.pool.query(SET_MUST_CHANGE_PASSWORD_SQL, [value === true, normalizedUsername]);
  }

  async recordLoginSuccess(username: string, at: Date): Promise<void> {
    const normalizedUsername = normalizeUsername(username);
    if (!normalizedUsername) {
      return;
    }

    await this.ensureInitialized();
    await this.pool.query(RECORD_LOGIN_SUCCESS_SQL, [at, normalizedUsername]);
  }

  async clearLoginLock(username: string): Promise<void> {
    const normalizedUsername = normalizeUsername(username);
    if (!normalizedUsername) {
      return;
    }

    await this.ensureInitialized();
    await this.pool.query(CLEAR_LOGIN_LOCK_SQL, [normalizedUsername]);
  }

  async recordLoginFailure(
    username: string,
    at: Date,
  ): Promise<{ failedCount: number; lockedUntil: Date | null }> {
    const normalizedUsername = normalizeUsername(username);
    if (!normalizedUsername) {
      return { failedCount: 0, lockedUntil: null };
    }

    await this.ensureInitialized();
    const result = await this.pool.query<{ failed_login_count?: unknown }>(
      INCREMENT_FAILED_LOGIN_SQL,
      [normalizedUsername],
    );
    const failedCount = normalizeCount(result.rows[0]?.failed_login_count);

    // design 4.3: lần sai thứ 10 khóa tạm 5 phút và xóa bộ đếm.
    if (failedCount >= LOGIN_LOCK_AFTER) {
      const lockedUntil = new Date(at.getTime() + LOGIN_LOCK_MINUTES * 60 * 1000);
      await this.pool.query(LOCK_LOGIN_SQL, [lockedUntil, normalizedUsername]);
      return { failedCount, lockedUntil };
    }

    return { failedCount, lockedUntil: null };
  }

  async readSession(token: string): Promise<AuthSessionRecord | null> {
    const normalizedToken = `${token ?? ''}`.trim();
    if (!normalizedToken) {
      return null;
    }

    await this.ensureInitialized();
    const result = await this.pool.query<AuthSessionRow>(READ_AUTH_SESSION_SQL, [normalizedToken]);
    return normalizeSessionRow(result.rows[0]);
  }

  async listSessions(): Promise<SessionAdminRecord[]> {
    await this.ensureInitialized();
    const result = await this.pool.query<AuthSessionRow>(LIST_AUTH_SESSIONS_SQL, [Date.now()]);
    const sessions: SessionAdminRecord[] = [];

    for (const row of result.rows) {
      const base = normalizeSessionRow(row);
      if (!base) {
        continue;
      }

      sessions.push({
        ...base,
        lastSeenAt: normalizeTimestamp(row.last_seen_at),
        ip: normalizeTextOrNull(row.ip),
        machineName: normalizeTextOrNull(row.machine_name),
        userAgent: normalizeTextOrNull(row.user_agent),
        viewAsBy: normalizeTextOrNull(row.view_as_by),
      });
    }

    return sessions;
  }

  async touchSessions(seen: Array<{ token: string; at: number }>): Promise<void> {
    if (!Array.isArray(seen) || seen.length === 0) {
      return;
    }

    await this.ensureInitialized();
    for (const entry of seen) {
      const token = `${entry?.token ?? ''}`.trim();
      const at = normalizeTimestamp(entry?.at);
      if (!token || at === null) {
        continue;
      }

      await this.pool.query(TOUCH_AUTH_SESSION_SQL, [at, token]);
    }
  }

  async createSession(username: string, meta?: CreateSessionMeta): Promise<AuthSessionRecord> {
    await this.ensureInitialized();
    const session = createSessionRecord(username);
    if (meta?.ttlMs && Number.isFinite(meta.ttlMs) && meta.ttlMs > 0) {
      session.expiresAt = session.createdAt + Math.trunc(meta.ttlMs);
    }

    await this.pool.query(PRUNE_AUTH_SESSIONS_SQL, [Date.now()]);
    await this.pool.query(INSERT_AUTH_SESSION_SQL, [
      session.token,
      session.username,
      session.createdAt,
      session.expiresAt,
      normalizeTextOrNull(meta?.ip),
      normalizeTextOrNull(meta?.machineName),
      normalizeTextOrNull(meta?.userAgent),
      normalizeTextOrNull(meta?.viewAsBy),
    ]);

    return session;
  }

  async deleteSession(token: string): Promise<void> {
    const normalizedToken = `${token ?? ''}`.trim();
    if (!normalizedToken) {
      return;
    }

    await this.ensureInitialized();
    await this.pool.query(DELETE_AUTH_SESSION_SQL, [normalizedToken]);
  }

  async deleteSessionsForUser(username: string): Promise<void> {
    const normalizedUsername = `${username ?? ''}`.trim();
    if (!normalizedUsername) {
      return;
    }

    await this.ensureInitialized();
    await this.pool.query(DELETE_AUTH_SESSIONS_FOR_USER_SQL, [normalizedUsername]);
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initializationPromise) {
      this.initializationPromise = initializeAuthStorage(this.pool).catch((error) => {
        this.initializationPromise = null;
        throw error;
      });
    }

    await this.initializationPromise;
  }
}

async function initializeAuthStorage(pool: PoolLike): Promise<void> {
  await pool.query(CREATE_AUTH_ACCOUNTS_TABLE_SQL);
  await pool.query(CREATE_AUTH_SESSIONS_TABLE_SQL);
  await pool.query(CREATE_AUTH_SESSION_USERNAME_INDEX_SQL);
  await pool.query(CREATE_AUTH_SESSION_EXPIRY_INDEX_SQL);
}

function normalizeSessionRow(row: AuthSessionRow | undefined): AuthSessionRecord | null {
  if (!row) {
    return null;
  }

  const token = `${row.session_token ?? ''}`.trim();
  const username = `${row.username ?? ''}`.trim();
  const createdAt = normalizeTimestamp(row.created_at);
  const expiresAt = normalizeTimestamp(row.expires_at);

  if (!token || !username || createdAt === null || expiresAt === null) {
    return null;
  }

  return {
    token,
    username,
    createdAt,
    expiresAt,
    viewAsBy: normalizeTextOrNull(row.view_as_by),
  };
}

function normalizeTimestamp(value: unknown): number | null {
  const normalized = Number(value);
  return Number.isFinite(normalized) && normalized > 0 ? Math.trunc(normalized) : null;
}

function normalizeAccountStatus(value: unknown): AuthAccountStatus {
  const normalized = `${value ?? ''}`.trim().toLowerCase();
  if (normalized === 'locked' || normalized === 'deleted') {
    return normalized;
  }
  return 'active';
}

function normalizeCount(value: unknown): number {
  const normalized = Number(value);
  return Number.isFinite(normalized) && normalized > 0 ? Math.trunc(normalized) : 0;
}

function normalizeTextOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function toIsoStringOrNull(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
  }
  return null;
}
