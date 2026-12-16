import process from 'node:process';

import {
  createRuntimeAdminContext,
  ensureSqliteBaseline,
} from './runtime-v4-admin.mjs';

async function createDefaultServerModule({ env, logger }) {
  const runtimeContext = await createRuntimeAdminContext({ env, logger });
  await ensureSqliteBaseline(runtimeContext);

  const dbFile = runtimeContext?.config?.dbFile;
  const BetterSqlite3 = (await import('better-sqlite3')).default;
  const sqlite =
    typeof dbFile === 'string' && dbFile.trim()
      ? new BetterSqlite3(dbFile === ':memory:' ? ':memory:' : dbFile)
      : null;

  return {
    DB_FILE: dbFile,
    getDatabaseHandle() {
      return sqlite;
    },
    getDatabaseInitState() {
      return null;
    },
    async checkSqlServerHealth() {
      return {
        ok: false,
        state: 'not_configured',
        message: 'SQL Server health bridge chưa được cấu hình cho script healthcheck runtime-v4.',
      };
    },
    async dispose() {
      sqlite?.close?.();
      await runtimeContext?.dispose?.();
    },
  };
}

export async function runHealthcheck({
  logger = console,
  env = process.env,
  serverModuleLoader,
  serverModule: providedServerModule,
  startAt = Date.now(),
} = {}) {
  env.KPI_SKIP_LISTEN = env.KPI_SKIP_LISTEN || '1';
  env.KPI_DISABLE_CRON = env.KPI_DISABLE_CRON || '1';

  logger.log('🔍 Đang chạy health check backend...');
  let loadedServerModule = null;

  try {
    const serverModule =
      providedServerModule ??
      (await (serverModuleLoader ?? createDefaultServerModule)({ env, logger }));
    loadedServerModule = serverModule;
    const { DB_FILE, getDatabaseHandle, checkSqlServerHealth, getDatabaseInitState } = serverModule;
    const db = typeof serverModule.getDatabaseHandle === 'function' ? serverModule.getDatabaseHandle() : getDatabaseHandle?.();

    if (!db) {
      logger.error('Không thể lấy kết nối SQLite.');
      return 1;
    }

    try {
      db.prepare('SELECT 1').get();
      logger.log(`✅ SQLite sẵn sàng (${DB_FILE || 'in-memory'})`);
      if (typeof getDatabaseInitState === 'function') {
        const initInfo = getDatabaseInitState();
        if (initInfo?.seeded) {
          logger.warn(
            `⚠️ Cảnh báo: SQLite vừa được seed lại với ${initInfo.insertedEntries} khóa mặc định. Hãy kiểm tra và khôi phục sao lưu nếu cần.`
          );
        } else if (initInfo?.missingInserted) {
          logger.log(`ℹ️ SQLite đã bổ sung ${initInfo.missingInserted} khóa mặc định còn thiếu trong lần khởi động này.`);
        }
      }
    } catch (err) {
      logger.error('❌ Không thể truy vấn SQLite:', err.message);
      return 1;
    }

    if (typeof checkSqlServerHealth === 'function') {
      try {
        const sqlStatus = await checkSqlServerHealth();
        if (sqlStatus.ok) {
          logger.log('✅ SQL Server: sẵn sàng hoặc chưa cấu hình (không bắt buộc khi chạy nội bộ).');
        } else if (sqlStatus.state === 'not_configured') {
          logger.warn('ℹ️ SQL Server chưa cấu hình — bỏ qua kiểm tra này.');
        } else {
          logger.warn('⚠️ Không thể kết nối SQL Server:', sqlStatus.message || sqlStatus.state);
        }
      } catch (err) {
        logger.warn('⚠️ Không thể kiểm tra SQL Server:', err.message);
      }
    }

    const elapsed = Date.now() - startAt;
    logger.log(`Hoàn tất health check sau ${Math.round(elapsed)}ms.`);
    return 0;
  } catch (err) {
    logger.error('Không thể tải backend để kiểm tra:', err.message);
    return 1;
  } finally {
    if (!providedServerModule) {
      await loadedServerModule?.dispose?.();
    }
  }
}
