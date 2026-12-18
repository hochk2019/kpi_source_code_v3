import { Pool, type PoolConfig } from 'pg';

/**
 * Pool PostgreSQL có listener 'error'. Khi PostgreSQL khởi động lại, client đang rảnh phát 'error'
 * trên Pool; thiếu listener thì Node ném lỗi và cả tiến trình API thoát. pg tự bỏ client hỏng —
 * chỉ cần ghi log.
 */
export function createPgPool(config: PoolConfig): Pool {
  const pool = new Pool(config);
  pool.on('error', (error) => {
    console.error('[kpi-api] PostgreSQL idle client error:', error instanceof Error ? error.message : error);
  });
  return pool;
}
