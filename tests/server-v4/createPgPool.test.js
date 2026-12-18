import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPgPool } from '../../server-v4/src/persistence/createPgPool.ts';

// Đo thật 18/12: PostgreSQL khởi động lại khi API đang mở → client rảnh phát 'error' trên Pool;
// không có listener thì Node ném lỗi và cả tiến trình API thoát (exit code 1).
describe('createPgPool', () => {
  const pools = [];
  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(pools.splice(0).map((pool) => pool.end().catch(() => undefined)));
  });

  it('gắn listener error: lỗi kết nối rảnh được ghi log, không làm sập tiến trình', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const pool = createPgPool({ connectionString: 'postgres://u:p@127.0.0.1:1/none', max: 1 });
    pools.push(pool);

    expect(pool.listenerCount('error')).toBe(1);
    expect(() => pool.emit('error', new Error('Connection terminated unexpectedly'), {})).not.toThrow();
    expect(logged).toHaveBeenCalledTimes(1);
    expect(String(logged.mock.calls[0].join(' '))).toContain('Connection terminated unexpectedly');
  });

  it('giữ nguyên cấu hình truyền vào', () => {
    const pool = createPgPool({ connectionString: 'postgres://u:p@127.0.0.1:1/none', max: 4 });
    pools.push(pool);
    expect(pool.options.max).toBe(4);
  });
});
