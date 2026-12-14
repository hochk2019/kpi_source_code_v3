import { describe, expect, it, vi } from 'vitest';

import { PostgresAuthStore } from '../../server-v4/src/modules/auth/postgresAuthStore.ts';

// admin-area-upgrade A5 (design 4.2): các thành viên tùy chọn mới của PostgresAuthStore —
// vòng đời tài khoản (status), bộ đếm sai mật khẩu và khóa tạm, mật khẩu tạm, phiên nhiều máy.
// Fake pool theo mẫu postgresAuthStoreDeleteAccount.test.js: khẳng định câu SQL và tham số.
function createFakePool(handler) {
  const calls = [];
  const query = vi.fn(async (sql, params) => {
    calls.push([sql, params]);
    return handler ? handler(sql, params) : { rows: [], rowCount: 0 };
  });
  return { calls, query };
}

const callsMatching = (pool, pattern) => pool.calls.filter(([sql]) => pattern.test(sql));

describe('PostgresAuthStore — vòng đời tài khoản (design 4.2)', () => {
  it('listAllAccounts đọc mọi trạng thái và ánh xạ các cột mới', async () => {
    const pool = createFakePool((sql) => {
      if (/FROM auth_accounts/.test(sql)) {
        return {
          rows: [
            {
              username: 'admin',
              password_hash: 'hash',
              role: 'admin',
              display_name: 'Admin',
              permissions_override: {},
              updated_at: '2026-01-01T00:00:00.000Z',
              member_id: null,
              member_name: null,
              team_id: null,
              team_name: null,
              status: 'active',
              must_change_password: true,
              last_login_at: new Date('2026-03-01T10:00:00.000Z'),
              locked_until: null,
              created_at: new Date('2026-01-01T00:00:00.000Z'),
            },
            {
              username: 'locked.user',
              password_hash: 'hash',
              role: 'staff',
              display_name: 'Locked',
              permissions_override: {},
              updated_at: '2026-01-01T00:00:00.000Z',
              member_id: null,
              member_name: null,
              team_id: null,
              team_name: null,
              status: 'locked',
              must_change_password: false,
              last_login_at: null,
              locked_until: new Date('2026-03-01T10:05:00.000Z'),
              created_at: new Date('2026-01-02T00:00:00.000Z'),
            },
            {
              username: 'deleted.user',
              password_hash: 'hash',
              role: 'staff',
              display_name: 'Deleted',
              permissions_override: {},
              updated_at: '2026-01-01T00:00:00.000Z',
              member_id: null,
              member_name: null,
              team_id: null,
              team_name: null,
              status: 'deleted',
              must_change_password: false,
              last_login_at: null,
              locked_until: null,
              created_at: new Date('2026-01-03T00:00:00.000Z'),
            },
          ],
          rowCount: 3,
        };
      }
      return { rows: [], rowCount: 0 };
    });

    const store = new PostgresAuthStore(pool);
    const accounts = await store.listAllAccounts();

    const select = callsMatching(pool, /^SELECT .*FROM auth_accounts/)[0];
    expect(select[0]).not.toMatch(/WHERE status = 'active'/);

    expect(accounts).toHaveLength(3);
    const admin = accounts.find((entry) => entry.username === 'admin');
    expect(admin).toMatchObject({
      status: 'active',
      mustChangePassword: true,
      lockedUntil: null,
    });
    expect(admin.lastLoginAt).toBe(new Date('2026-03-01T10:00:00.000Z').toISOString());
    expect(admin.createdAt).toBe(new Date('2026-01-01T00:00:00.000Z').toISOString());

    const locked = accounts.find((entry) => entry.username === 'locked.user');
    expect(locked.status).toBe('locked');
    expect(locked.lockedUntil).toBe(new Date('2026-03-01T10:05:00.000Z').toISOString());

    const deleted = accounts.find((entry) => entry.username === 'deleted.user');
    expect(deleted.status).toBe('deleted');
  });

  it('listAccounts vẫn chỉ đọc tài khoản active', async () => {
    const pool = createFakePool((sql) => {
      if (/^SELECT .*FROM auth_accounts/.test(sql)) {
        return {
          rows: [
            {
              username: 'admin',
              password_hash: 'hash',
              role: 'admin',
              display_name: 'Admin',
              permissions_override: {},
              updated_at: '2026-01-01T00:00:00.000Z',
              member_id: null,
              member_name: null,
              team_id: null,
              team_name: null,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    });
    const store = new PostgresAuthStore(pool);
    await store.listAccounts();
    const select = callsMatching(pool, /^SELECT .*FROM auth_accounts/)[0];
    expect(select[0]).toMatch(/WHERE status = 'active'/);
  });

  it('setAccountStatus cập nhật cột status theo username', async () => {
    const pool = createFakePool();
    const store = new PostgresAuthStore(pool);
    await store.setAccountStatus('lan', 'locked');
    const update = callsMatching(pool, /UPDATE auth_accounts SET status/)[0];
    expect(update).toBeDefined();
    expect(update[1]).toEqual(['locked', 'lan']);
  });

  it('setMustChangePassword cập nhật cờ đổi mật khẩu', async () => {
    const pool = createFakePool();
    const store = new PostgresAuthStore(pool);
    await store.setMustChangePassword('admin', true);
    const update = callsMatching(pool, /UPDATE auth_accounts SET must_change_password/)[0];
    expect(update).toBeDefined();
    expect(update[1]).toEqual([true, 'admin']);
  });

  it('saveAccounts không ghi đè status trong phần ON CONFLICT (không mở khóa/chôn tài khoản)', async () => {
    const pool = createFakePool();
    const store = new PostgresAuthStore(pool);
    await store.saveAccounts([
      {
        username: 'admin',
        passwordHash: 'hash',
        role: 'admin',
        name: 'Admin',
        permissions: {},
        updatedAt: '2026-01-01T00:00:00.000Z',
        memberId: null,
        memberName: null,
        teamId: null,
        teamName: null,
      },
    ]);
    const upsert = callsMatching(pool, /INSERT INTO auth_accounts/)[0];
    expect(upsert).toBeDefined();
    const conflictPart = upsert[0].slice(upsert[0].indexOf('ON CONFLICT'));
    expect(conflictPart).not.toMatch(/status/);
  });
});

describe('PostgresAuthStore — đếm sai mật khẩu và khóa tạm (design 4.3)', () => {
  it('recordLoginSuccess xóa bộ đếm, mở khóa tạm và ghi last_login_at', async () => {
    const pool = createFakePool();
    const store = new PostgresAuthStore(pool);
    const at = new Date('2026-03-01T10:00:00.000Z');
    await store.recordLoginSuccess('admin', at);
    const update = callsMatching(pool, /UPDATE auth_accounts SET last_login_at/)[0];
    expect(update).toBeDefined();
    expect(update[0]).toMatch(/failed_login_count = 0/);
    expect(update[0]).toMatch(/locked_until = NULL/i);
    expect(update[1]).toEqual([at, 'admin']);
  });

  it('recordLoginFailure dưới 10 lần: chỉ tăng bộ đếm, không khóa', async () => {
    const pool = createFakePool((sql) => {
      if (/RETURNING failed_login_count/.test(sql)) {
        return { rows: [{ failed_login_count: 4 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const store = new PostgresAuthStore(pool);
    const result = await store.recordLoginFailure('admin', new Date('2026-03-01T10:00:00.000Z'));
    expect(result).toEqual({ failedCount: 4, lockedUntil: null });
    expect(callsMatching(pool, /locked_until = \$/).length).toBe(0);
  });

  it('recordLoginFailure lần thứ 10: khóa 5 phút và xóa bộ đếm', async () => {
    const pool = createFakePool((sql) => {
      if (/RETURNING failed_login_count/.test(sql)) {
        return { rows: [{ failed_login_count: 10 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const store = new PostgresAuthStore(pool);
    const at = new Date('2026-03-01T10:00:00.000Z');
    const result = await store.recordLoginFailure('admin', at);

    expect(result.failedCount).toBe(10);
    expect(result.lockedUntil).toEqual(new Date('2026-03-01T10:05:00.000Z'));

    const lockUpdate = callsMatching(pool, /locked_until =/)[0];
    expect(lockUpdate).toBeDefined();
    expect(lockUpdate[0]).toMatch(/failed_login_count = 0/);
    expect(lockUpdate[1]).toEqual([new Date('2026-03-01T10:05:00.000Z'), 'admin']);
  });
});

describe('PostgresAuthStore — phiên đăng nhập (design 4.2, 7.1)', () => {
  it('createSession với meta ghi ip và user_agent vào bảng phiên', async () => {
    const pool = createFakePool();
    const store = new PostgresAuthStore(pool);
    const session = await store.createSession('admin', {
      ip: '10.0.0.5',
      userAgent: 'Mozilla/5.0 Chrome',
    });
    const insert = callsMatching(pool, /INSERT INTO auth_sessions/)[0];
    expect(insert[0]).toMatch(/ip/);
    expect(insert[0]).toMatch(/user_agent/);
    expect(insert[1]).toContain('10.0.0.5');
    expect(insert[1]).toContain('Mozilla/5.0 Chrome');
    expect(session.username).toBe('admin');
  });

  it('createSession không meta vẫn chạy như cũ', async () => {
    const pool = createFakePool();
    const store = new PostgresAuthStore(pool);
    const session = await store.createSession('admin');
    expect(session.token).toBeTruthy();
    const insert = callsMatching(pool, /INSERT INTO auth_sessions/)[0];
    expect(insert).toBeDefined();
  });

  it('listSessions chỉ đọc phiên chưa hết hạn và ánh xạ cột mạng', async () => {
    const pool = createFakePool((sql) => {
      if (/FROM auth_sessions/.test(sql) && /expires_at >/.test(sql)) {
        return {
          rows: [
            {
              session_token: 'tok-1',
              username: 'admin',
              created_at: 1000,
              expires_at: 9999999999999,
              last_seen_at: 2000,
              ip: '10.0.0.5',
              machine_name: 'MAY-TINH-01',
              user_agent: 'Mozilla/5.0',
              view_as_by: null,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    });
    const store = new PostgresAuthStore(pool);
    const sessions = await store.listSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      token: 'tok-1',
      username: 'admin',
      ip: '10.0.0.5',
      machineName: 'MAY-TINH-01',
      userAgent: 'Mozilla/5.0',
      viewAsBy: null,
      lastSeenAt: 2000,
    });
    const select = callsMatching(pool, /expires_at >/)[0];
    expect(select).toBeDefined();
  });

  it('touchSessions cập nhật last_seen_at cho các token', async () => {
    const pool = createFakePool();
    const store = new PostgresAuthStore(pool);
    await store.touchSessions([
      { token: 'tok-1', at: 5000 },
      { token: 'tok-2', at: 6000 },
    ]);
    const updates = callsMatching(pool, /last_seen_at/);
    expect(updates.length).toBeGreaterThan(0);
  });

  // Regression: phát hiện khi nghiệm thu A5 trên test stack — sau khi migration 028
  // dọn permissions_override (design 3.2), các key vắng phải rơi về mẫu vai trò thay
  // vì bị normalizePermissionOverrides ép thành false tường minh (lỗi làm admin mất
  // accountManage trên hệ thống thật).
  it('key vắng trong permissions_override rơi về mẫu vai trò thay vì bị ép false', async () => {
    const pool = createFakePool((sql) => {
      if (/FROM auth_accounts/.test(sql) && /WHERE status/.test(sql)) {
        return {
          rows: [
            {
              username: 'admin',
              password_hash: 'hash',
              role: 'admin',
              display_name: 'Admin',
              // Override sau khi migration 028 dọn: không hề nhắc tới accountManage,
              // dataOverride, reportsSchedule, dataHealthManage — bốn key này phải
              // lấy giá trị mẫu admin (true).
              permissions_override: { mstEdit: true, auditView: true, teamsEdit: false },
              updated_at: '2026-01-01T00:00:00.000Z',
              member_id: null,
              member_name: null,
              team_id: null,
              team_name: null,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    });
    const store = new PostgresAuthStore(pool);
    const accounts = await store.listAccounts();
    const admin = accounts.find((entry) => entry.username === 'admin');

    expect(admin.permissions.accountManage).toBe(true);
    expect(admin.permissions.dataOverride).toBe(true);
    expect(admin.permissions.reportsSchedule).toBe(true);
    expect(admin.permissions.dataHealthManage).toBe(true);
    // Key có trong override vẫn được tôn trọng đúng giá trị.
    expect(admin.permissions.mstEdit).toBe(true);
    expect(admin.permissions.teamsEdit).toBe(false);
  });
});
