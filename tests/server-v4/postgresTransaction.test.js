import { describe, expect, it } from 'vitest';
import { withPgTransaction } from '../../server-v4/src/persistence/postgresTransaction.ts';

function createFakePool() {
  const log = [];
  const client = {
    query: async (sql) => {
      log.push(`client:${sql}`);
      return { rows: [] };
    },
    release: () => log.push('release'),
  };
  const pool = {
    query: async (sql) => {
      log.push(`pool:${sql}`);
      return { rows: [] };
    },
    connect: async () => client,
  };
  return { pool, client, log };
}

describe('withPgTransaction', () => {
  it('chạy BEGIN, fn, COMMIT trên cùng một client và release', async () => {
    const { pool, log } = createFakePool();
    const result = await withPgTransaction(pool, async (c) => {
      await c.query('SELECT 1');
      return 42;
    });
    expect(result).toBe(42);
    expect(log).toEqual(['client:BEGIN', 'client:SELECT 1', 'client:COMMIT', 'release']);
  });

  it('ROLLBACK, ném lại lỗi gốc, không COMMIT và vẫn release', async () => {
    const { pool, log } = createFakePool();
    const boom = new Error('boom');
    await expect(
      withPgTransaction(pool, async () => {
        throw boom;
      }),
    ).rejects.toBe(boom);
    expect(log).toEqual(['client:BEGIN', 'client:ROLLBACK', 'release']);
  });

  it('nuốt lỗi của chính lệnh ROLLBACK', async () => {
    const { pool, client, log } = createFakePool();
    client.query = async (sql) => {
      log.push(`client:${sql}`);
      if (sql === 'ROLLBACK') throw new Error('rollback failed');
      return { rows: [] };
    };
    const boom = new Error('boom');
    await expect(
      withPgTransaction(pool, async () => {
        throw boom;
      }),
    ).rejects.toBe(boom);
    expect(log).toContain('release');
  });

  it('pool không có connect thì chạy trên chính pool', async () => {
    const { pool, log } = createFakePool();
    delete pool.connect;
    const result = await withPgTransaction(pool, async (c) => {
      expect(c).toBe(pool);
      await c.query('SELECT 1');
      return 'ok';
    });
    expect(result).toBe('ok');
    expect(log).toEqual(['pool:BEGIN', 'pool:SELECT 1', 'pool:COMMIT']);
  });
});
