import { describe, expect, it, vi } from 'vitest';

import { PostgresAuthStore } from '../../server-v4/src/modules/auth/postgresAuthStore.ts';

// Hồi quy: xóa tài khoản ở chế độ PostgreSQL trả 200 nhưng dòng vẫn `active` (saveAccounts chỉ upsert),
// nên tài khoản đã xóa vẫn đăng nhập được. Phát hiện khi nghiệm thu nhóm D của spec v4-save-paths-data-loss-fix.
function createFakePool() {
  const calls = [];
  return { calls, query: vi.fn(async (sql, params) => { calls.push([sql, params]); return { rows: [], rowCount: 0 }; }) };
}

const account = (username, role = 'staff') => ({ username, passwordHash: '$2a$10$abcdefghijklmnopqrstuv', role, name: username });
const deactivations = (pool) => pool.calls.filter(([sql]) => /UPDATE auth_accounts SET status = 'deleted'/.test(sql));

describe('PostgresAuthStore.saveAccounts', () => {
  it('đánh dấu đã xóa các tài khoản không còn trong danh sách', async () => {
    const pool = createFakePool();
    await new PostgresAuthStore(pool).saveAccounts([account('admin', 'admin'), account('lan')]);

    const [statement] = deactivations(pool);
    expect(statement).toBeDefined();
    expect(statement[0]).toMatch(/status = 'active'/);
    expect(statement[1]).toEqual([['admin', 'lan']]);
    expect(pool.calls.filter(([sql]) => /INSERT INTO auth_accounts/.test(sql))).toHaveLength(2);
  });

  it('danh sách rỗng thì không đánh dấu xóa tài khoản nào', async () => {
    const pool = createFakePool();
    await new PostgresAuthStore(pool).saveAccounts([]);
    expect(deactivations(pool)).toHaveLength(0);
  });
});
