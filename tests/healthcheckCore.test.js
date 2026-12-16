/* eslint-env node */

/* @vitest-environment node */

import { beforeAll, describe, expect, it, vi } from 'vitest';

let healthcheckCore;
let healthcheckEntry;
let runHealthcheck;

beforeAll(async () => {
  healthcheckCore = await import('../scripts/healthcheck-core.mjs');
  healthcheckEntry = await import('../scripts/healthcheck.mjs');
  ({ runHealthcheck } = healthcheckCore);
});

const DEFAULT_ENV = { KPI_DISABLE_CRON: '1' };

function createLogger() {
  return {
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
}

function createServerModule({
  sqlOk = true,
  sqlStatus,
  sqlError = null,
  dbAvailable = true,
  dbQueryError = null,
  dbInitState,
} = {}) {
  return {
    DB_FILE: 'test.sqlite',
    getDatabaseHandle() {
      if (!dbAvailable) {
        return null;
      }
      return {
        prepare() {
          return {
            get() {
              if (dbQueryError) {
                throw dbQueryError;
              }
              return 1;
            },
          };
        },
      };
    },
    getDatabaseInitState() {
      return dbInitState;
    },
    async checkSqlServerHealth() {
      if (sqlError) {
        throw sqlError;
      }
      if (sqlStatus) {
        return sqlStatus;
      }
      return sqlOk ? { ok: true } : { ok: false, state: 'error', message: 'SQL down' };
    },
  };
}

async function runWithServerModule(serverModule, logger = createLogger()) {
  const exitCode = await runHealthcheck({
    logger,
    env: { ...DEFAULT_ENV },
    serverModule,
    startAt: Date.now(),
  });

  return { exitCode, logger };
}

describe('healthcheck core', () => {
  it('không gọi getDataHealthSnapshot dù serverModule có hàm này (cng-p9sw)', async () => {
    const getDataHealthSnapshot = vi.fn(async () => {
      throw new Error('không được gọi');
    });

    const { exitCode, logger } = await runWithServerModule({
      ...createServerModule(),
      getDataHealthSnapshot,
    });

    expect(exitCode).toBe(0);
    expect(getDataHealthSnapshot).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith(expect.stringContaining('Hoàn tất health check sau'));
    expect(healthcheckCore).not.toHaveProperty('BACKUP_REMEDIATION_COMMAND');
    expect(healthcheckCore).not.toHaveProperty('IGNORED_BACKUP_ISSUE_CODES');
    expect(healthcheckEntry).not.toHaveProperty('BACKUP_REMEDIATION_COMMAND');
    expect(healthcheckEntry).not.toHaveProperty('IGNORED_BACKUP_ISSUE_CODES');
  });

  it('ghi warning khi SQLite vua duoc seed lai', async () => {
    const { exitCode, logger } = await runWithServerModule(
      createServerModule({
        dbInitState: {
          seeded: true,
          insertedEntries: 7,
        },
      })
    );

    expect(exitCode).toBe(0);
    expect(logger.warn).toHaveBeenCalledWith(
      '⚠️ Cảnh báo: SQLite vừa được seed lại với 7 khóa mặc định. Hãy kiểm tra và khôi phục sao lưu nếu cần.'
    );
  });

  it('ghi thong tin khi SQLite bo sung khoa mac dinh con thieu', async () => {
    const { exitCode, logger } = await runWithServerModule(
      createServerModule({
        dbInitState: {
          missingInserted: 3,
        },
      })
    );

    expect(exitCode).toBe(0);
    expect(logger.log).toHaveBeenCalledWith('ℹ️ SQLite đã bổ sung 3 khóa mặc định còn thiếu trong lần khởi động này.');
  });

  it('tra ve ma loi khi khong lay duoc ket noi SQLite', async () => {
    const { exitCode, logger } = await runWithServerModule(createServerModule({ dbAvailable: false }));

    expect(exitCode).toBe(1);
    expect(logger.error).toHaveBeenCalledWith('Không thể lấy kết nối SQLite.');
  });

  it('tra ve ma loi khi truy van SQLite that bai du da co ket noi', async () => {
    const { exitCode, logger } = await runWithServerModule(
      createServerModule({
        dbQueryError: new Error('database locked'),
      })
    );

    expect(exitCode).toBe(1);
    expect(logger.error).toHaveBeenCalledWith('❌ Không thể truy vấn SQLite:', 'database locked');
  });

  it('tra ve ma loi khi khong the tai backend', async () => {
    const logger = createLogger();

    const exitCode = await runHealthcheck({
      logger,
      env: { KPI_DISABLE_CRON: '1' },
      serverModuleLoader: async () => {
        throw new Error('backend missing');
      },
      startAt: Date.now(),
    });

    expect(exitCode).toBe(1);
    expect(logger.error).toHaveBeenCalledWith('Không thể tải backend để kiểm tra:', 'backend missing');
  });

  it('ghi canh bao thong tin khi SQL Server chua cau hinh', async () => {
    const { exitCode, logger } = await runWithServerModule(
      createServerModule({
        sqlStatus: { ok: false, state: 'not_configured' },
      })
    );

    expect(exitCode).toBe(0);
    expect(logger.warn).toHaveBeenCalledWith('ℹ️ SQL Server chưa cấu hình — bỏ qua kiểm tra này.');
  });

  it('ghi canh bao khi SQL Server tra ve trang thai loi', async () => {
    const { exitCode, logger } = await runWithServerModule(
      createServerModule({
        sqlStatus: { ok: false, state: 'error', message: 'SQL down' },
      })
    );

    expect(exitCode).toBe(0);
    expect(logger.warn).toHaveBeenCalledWith('⚠️ Không thể kết nối SQL Server:', 'SQL down');
  });

  it('ghi canh bao khi kiem tra SQL Server nem loi', async () => {
    const { exitCode, logger } = await runWithServerModule(
      createServerModule({
        sqlError: new Error('driver unavailable'),
      })
    );

    expect(exitCode).toBe(0);
    expect(logger.warn).toHaveBeenCalledWith('⚠️ Không thể kiểm tra SQL Server:', 'driver unavailable');
  });
});
