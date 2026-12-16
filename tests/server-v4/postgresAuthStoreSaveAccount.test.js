import { describe, expect, it, vi } from 'vitest';

import { PostgresAuthStore } from '../../server-v4/src/modules/auth/postgresAuthStore.ts';

// cng-gtdy.23: hợp đồng ghi mới của PostgresAuthStore.
//   - saveAccount(record): upsert đúng một dòng, không đụng dòng khác.
//   - saveAccounts(records): upsert hàng loạt nhưng KHÔNG còn tự đánh dấu xóa
//     tài khoản vắng mặt — trước đây luật "vắng mặt = đã xóa" khiến hai quản
//     trị viên ghi đan xen (một người tạo tài khoản đúng lúc người kia sửa)
//     làm tài khoản mới bị chuyển thành deleted. Xóa mềm chỉ qua setAccountStatus.
function createFakePool() {
  const calls = [];
  return { calls, query: vi.fn(async (sql, params) => { calls.push([sql, params]); return { rows: [], rowCount: 0 }; }) };
}

const account = (username, role = 'staff') => ({
  username,
  passwordHash: '$2a$10$abcdefghijklmnopqrstuv',
  role,
  name: username,
  permissions: {},
  updatedAt: '2026-12-16T00:00:00.000Z',
});

const deactivations = (pool) => pool.calls.filter(([sql]) => /UPDATE auth_accounts SET status = 'deleted'/.test(sql));
const inserts = (pool) => pool.calls.filter(([sql]) => /INSERT INTO auth_accounts/.test(sql));

describe('PostgresAuthStore.saveAccount', () => {
  it('upsert đúng một dòng và không phát lệnh đánh dấu xóa nào', async () => {
    const pool = createFakePool();
    await new PostgresAuthStore(pool).saveAccount(account('lan'));

    expect(inserts(pool)).toHaveLength(1);
    expect(inserts(pool)[0][1][0]).toBe('lan');
    expect(deactivations(pool)).toHaveLength(0);
  });

  it('không đụng cột status trong câu upsert (tài khoản đang khóa/đã xóa không bị hồi sinh)', async () => {
    const pool = createFakePool();
    await new PostgresAuthStore(pool).saveAccount(account('lan'));

    const [statement] = inserts(pool)[0];
    expect(statement).not.toMatch(/DO UPDATE SET[^;]*status/i);
  });
});

describe('PostgresAuthStore.saveAccounts (hợp đồng mới)', () => {
  it('không đánh dấu xóa tài khoản vắng mặt trong danh sách', async () => {
    const pool = createFakePool();
    await new PostgresAuthStore(pool).saveAccounts([account('admin', 'admin'), account('lan')]);

    expect(inserts(pool)).toHaveLength(2);
    expect(deactivations(pool)).toHaveLength(0);
  });
});
