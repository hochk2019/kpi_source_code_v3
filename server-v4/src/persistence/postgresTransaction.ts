import type { Pool, PoolClient } from 'pg';

export type PgTransactionPool = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;
export type PgTransactionClient = Pick<PoolClient, 'query'>;

/**
 * Chạy `fn` trong một transaction trên một client riêng (RV-28).
 * Pool không có `connect` (fake pool trong test cũ) thì chạy trên chính pool.
 */
export async function withPgTransaction<T>(
  pool: PgTransactionPool,
  fn: (client: PgTransactionClient) => Promise<T>,
): Promise<T> {
  if (typeof pool.connect !== 'function') {
    return runTransaction(pool, fn);
  }
  const client = await pool.connect();
  try {
    return await runTransaction(client, fn);
  } finally {
    client.release();
  }
}

async function runTransaction<T>(
  target: PgTransactionClient,
  fn: (client: PgTransactionClient) => Promise<T>,
): Promise<T> {
  await target.query('BEGIN');
  try {
    const result = await fn(target);
    await target.query('COMMIT');
    return result;
  } catch (error) {
    await Promise.resolve(target.query('ROLLBACK')).catch(() => undefined);
    throw error;
  }
}
