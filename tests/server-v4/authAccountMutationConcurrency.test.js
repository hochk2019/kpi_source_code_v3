import bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';

import { ADMIN_ROLE, DEFAULT_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { AuthService } from '../../server-v4/src/modules/auth/authService.ts';

// cng-gtdy.23: hai quản trị viên thao tác đồng thời không được ghi đè nhau.
// Fake store triển khai hợp đồng MỚI của PostgresAuthStore:
//   - saveAccount(record): upsert đúng một dòng, giữ nguyên cột quản trị.
//   - saveAccounts(records): upsert hàng loạt, KHÔNG còn tự đánh dấu xóa
//     tài khoản vắng mặt (xóa mềm chỉ qua setAccountStatus).
// holdWrites + gates cho phép test giữ một lượt ghi lại giữa chừng để tạo
// xen kẽ đọc-ghi xác định (cả hai luồng đọc trước khi một trong hai ghi).

function deferred() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function stripAdminFields(account) {
  const {
    status: _status,
    mustChangePassword: _mustChangePassword,
    lastLoginAt: _lastLoginAt,
    lockedUntil: _lockedUntil,
    createdAt: _createdAt,
    failedCount: _failedCount,
    ...base
  } = account;
  return base;
}

function createAccount({ username, password, role, name, permissions }) {
  return {
    username,
    passwordHash: bcrypt.hashSync(password ?? 'mat-khau-123', 10),
    role,
    name: name ?? username,
    permissions: permissions ?? getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: '2026-12-16T00:00:00.000Z',
  };
}

function createStore(initialAccounts, { blobMode = false } = {}) {
  let accounts = initialAccounts.map((entry) => ({
    status: 'active',
    mustChangePassword: false,
    lastLoginAt: null,
    lockedUntil: null,
    createdAt: null,
    failedCount: 0,
    ...entry,
  }));
  const sessions = new Map();
  let sessionCounter = 0;

  const store = {
    holdWrites: false,
    gates: [],
    saveAccountsCalls: 0,
    saveAccountCalls: 0,
    statusWrites: [],
  };

  async function holdIfNeeded() {
    if (store.holdWrites) {
      const gate = deferred();
      store.gates.push(gate);
      await gate.promise;
    }
  }

  function upsertOne(record) {
    const index = accounts.findIndex((entry) => entry.username === record.username);
    if (index < 0) {
      accounts.push({
        ...stripAdminFields(record),
        status: 'active',
        mustChangePassword: false,
        lastLoginAt: null,
        lockedUntil: null,
        createdAt: null,
        failedCount: 0,
      });
      return;
    }
    const current = accounts[index];
    const adminFields = {
      status: current.status,
      mustChangePassword: current.mustChangePassword,
      lastLoginAt: current.lastLoginAt,
      lockedUntil: current.lockedUntil,
      createdAt: current.createdAt,
      failedCount: current.failedCount,
    };
    accounts[index] = { ...stripAdminFields(record), ...adminFields, username: current.username };
  }

  return Object.assign(store, {
    async listAccounts() {
      return clone(accounts.filter((entry) => entry.status === 'active').map(stripAdminFields));
    },
    async listAllAccounts() {
      return clone(accounts);
    },
    async saveAccount(record) {
      store.saveAccountCalls += 1;
      await holdIfNeeded();
      upsertOne(clone(record));
    },
    async saveAccounts(records) {
      store.saveAccountsCalls += 1;
      await holdIfNeeded();
      if (blobMode) {
        // SqliteAuthStore: danh sách lưu thay thế toàn bộ blob — tài khoản
        // vắng mặt biến mất hẳn (xóa cứng), không có cột quản trị.
        accounts = records.map((entry) => ({
          status: 'active',
          mustChangePassword: false,
          lastLoginAt: null,
          lockedUntil: null,
          createdAt: null,
          failedCount: 0,
          ...clone(entry),
        }));
        return;
      }
      for (const record of records) {
        upsertOne(clone(record));
      }
      // Hợp đồng mới của PostgresAuthStore: KHÔNG đánh dấu xóa tài khoản vắng mặt.
    },
    async setAccountStatus(username, status) {
      store.statusWrites.push([username, status]);
      await holdIfNeeded();
      const account = accounts.find((entry) => entry.username === username);
      if (account) {
        account.status = status;
      }
    },
    async setMustChangePassword(username, value) {
      const account = accounts.find((entry) => entry.username === username);
      if (account) {
        account.mustChangePassword = value === true;
      }
    },
    async clearLoginLock() {},
    async recordLoginSuccess() {},
    async readSession(token) {
      return clone(sessions.get(token) ?? null);
    },
    async createSession(username) {
      const session = {
        token: `session-${++sessionCounter}`,
        username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 3_600_000,
      };
      sessions.set(session.token, session);
      return clone(session);
    },
    async deleteSession(token) {
      sessions.delete(token);
    },
    async deleteSessionsForUser(username) {
      for (const [token, session] of sessions.entries()) {
        if (session.username === username) {
          sessions.delete(token);
        }
      }
    },
    snapshot(username) {
      return clone(accounts.find((entry) => entry.username === username) ?? null);
    },
  });
}

function clone(value) {
  return value === null || value === undefined ? value : JSON.parse(JSON.stringify(value));
}

async function flush(ticks = 30) {
  for (let index = 0; index < ticks; index += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

async function releaseWrites(store) {
  store.holdWrites = false;
  for (const gate of store.gates) {
    gate.resolve();
  }
}

async function adminSession(store, service) {
  void service;
  return store.createSession('admin');
}

function buildService(store) {
  return new AuthService(store, { events: { record: async () => {} } });
}

describe('ghi tài khoản đồng thời (cng-gtdy.23)', () => {
  it('tạo, sửa, xóa, đặt lại mật khẩu ghi đúng một dòng — không gọi saveAccounts khi store có saveAccount', async () => {
    const store = createStore([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE }),
      createAccount({ username: 'staff', password: 'staff123', role: DEFAULT_ROLE }),
    ]);
    const service = buildService(store);
    const session = await adminSession(store, service);

    await service.createAccount(session.token, { username: 'newbie', password: 'mat-khau-123', role: DEFAULT_ROLE });
    await service.updateAccount(session.token, 'staff', { permissions: { rulesEdit: true } });
    await service.setAccountPassword(session.token, { username: 'staff', password: 'mat-khau-moi-123' });
    await service.deleteAccount(session.token, 'newbie');

    expect(store.saveAccountCalls).toBeGreaterThan(0);
    expect(store.saveAccountsCalls).toBe(0);
    expect(store.snapshot('newbie').status).toBe('deleted');
    expect(store.snapshot('staff').permissions.rulesEdit).toBe(true);
  });

  it('xóa tài khoản đánh dấu deleted tường minh qua setAccountStatus', async () => {
    const store = createStore([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE }),
      createAccount({ username: 'staff', password: 'staff123', role: DEFAULT_ROLE }),
    ]);
    const service = buildService(store);
    const session = await adminSession(store, service);

    await service.deleteAccount(session.token, 'staff');

    expect(store.statusWrites).toContainEqual(['staff', 'deleted']);
    expect(store.snapshot('staff').status).toBe('deleted');
    // saveAccounts không còn tự hủy nên nếu service chỉ trông chờ vào nó thì
    // tài khoản vẫn active — test này đỏ trên mã cũ.
  });

  it('hai quản trị viên cùng bật hai quyền khác nhau của một tài khoản: cả hai quyền đều được lưu', async () => {
    const store = createStore([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE }),
      createAccount({ username: 'staff', password: 'staff123', role: DEFAULT_ROLE }),
    ]);
    const service = buildService(store);
    const session = await adminSession(store, service);

    store.holdWrites = true;
    const first = service.updateAccount(session.token, 'staff', { permissions: { rulesEdit: true } });
    await vi.waitFor(() => expect(store.gates.length).toBeGreaterThanOrEqual(1));
    const second = service.updateAccount(session.token, 'staff', { permissions: { mstEdit: true } });
    // Cho lượt thứ hai đủ thời gian chạy tới điểm ghi (nếu không có khóa loại trừ).
    await flush();
    await releaseWrites(store);
    await Promise.allSettled([first, second]);
    await flush();

    const staff = store.snapshot('staff');
    expect(staff.permissions.rulesEdit).toBe(true);
    expect(staff.permissions.mstEdit).toBe(true);
  });

  it('hai quản trị viên cùng gỡ quyền quản lý của hai holder cuối: một yêu cầu bị từ chối last_admin', async () => {
    const holderPermissions = { ...getPermissionTemplate(ADMIN_ROLE) };
    const store = createStore([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE, permissions: { ...holderPermissions } }),
      createAccount({ username: 'holder2', password: 'holder123', role: ADMIN_ROLE, permissions: { ...holderPermissions } }),
    ]);
    const service = buildService(store);
    const session = await adminSession(store, service);

    store.holdWrites = true;
    const first = service.updateAccount(session.token, 'admin', { permissions: { accountManage: false } })
      .then(() => 'ok', (error) => error.code);
    await vi.waitFor(() => expect(store.gates.length).toBeGreaterThanOrEqual(1));
    const second = service.updateAccount(session.token, 'holder2', { permissions: { accountManage: false } })
      .then(() => 'ok', (error) => error.code);
    await flush();
    await releaseWrites(store);
    const [firstResult, secondResult] = await Promise.all([first, second]);
    await flush();

    // Bất biến quan trọng: không bao giờ mất hết người giữ quyền quản lý tài
    // khoản. Không có khóa loại trừ thì cả hai lượt cùng đọc thấy 2 holder, cùng
    // được phép ('ok', 'ok') và hệ thống còn 0 holder. Có khóa thì lượt sau đọc
    // trạng thái mới và bị chặn — bằng 'last_admin' (guard G1) hoặc 'forbidden'
    // (actor vừa bị lượt trước gỡ quyền nên không còn quyền thao tác); cả hai
    // đều là chặn đúng.
    const outcomes = [firstResult, secondResult].sort();
    expect(outcomes).not.toEqual(['ok', 'ok']);
    expect(outcomes.some((entry) => entry === 'last_admin' || entry === 'forbidden')).toBe(true);
    const remaining = [store.snapshot('admin'), store.snapshot('holder2')]
      .filter((entry) => entry.status === 'active' && entry.permissions.accountManage === true);
    expect(remaining.length).toBeGreaterThanOrEqual(1);
  });

  it('store không có saveAccount (SQLite fallback): tạo và xóa vẫn đúng qua saveAccounts', async () => {
    const base = createStore(
      [
        createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE }),
        createAccount({ username: 'staff', password: 'staff123', role: DEFAULT_ROLE }),
      ],
      { blobMode: true },
    );
    // SQLite fallback không có các thành viên tùy chọn: bỏ chúng khỏi store.
    delete base.saveAccount;
    delete base.listAllAccounts;
    delete base.setAccountStatus;
    delete base.setMustChangePassword;
    delete base.clearLoginLock;
    delete base.recordLoginSuccess;
    const service = buildService(base);
    const session = await adminSession(base, service);

    await service.createAccount(session.token, { username: 'newbie', password: 'mat-khau-123', role: DEFAULT_ROLE });
    expect(base.snapshot('newbie')).not.toBeNull();

    await service.deleteAccount(session.token, 'newbie');
    // SQLite: xóa là ghi lại danh sách không còn tài khoản đó (xóa cứng).
    expect(base.snapshot('newbie')).toBeNull();
  });
});
