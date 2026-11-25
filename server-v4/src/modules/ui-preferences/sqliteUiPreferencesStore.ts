import Database from 'better-sqlite3';
import { ensureSqliteKvStore } from '@kpi/backend-shared/persistence';

import {
  isPlainObject,
  mergeImportColumns,
  uiLayoutConfigKey,
  type ImportColumnsConfig,
  type UiLayoutDocument,
  type UiLayoutWriteResult,
  type UiPreferencesStore,
} from './uiPreferencesStore.js';

type KvRow = { value: string };

const READ_SQL = 'SELECT value FROM kv_store WHERE key = ?';
const UPSERT_SQL =
  'INSERT INTO kv_store (key, value) VALUES (?, ?) ' +
  'ON CONFLICT(key) DO UPDATE SET value = excluded.value';

// Chế độ SQLite dự phòng: cùng khóa với PostgreSQL, lưu trong bảng kv_store (2.25).
export class SqliteUiPreferencesStore implements UiPreferencesStore {
  constructor(private readonly dbFile: string) {}

  async readLayout(usernameKey: string): Promise<UiLayoutDocument | null> {
    return this.withDatabase((database) => readDocument(database, uiLayoutConfigKey(usernameKey)));
  }

  async writeImportColumns(
    usernameKey: string,
    columns: ImportColumnsConfig,
    _actor: string,
  ): Promise<UiLayoutWriteResult> {
    const key = uiLayoutConfigKey(usernameKey);
    return this.withDatabase((database) => {
      const write = database.transaction(() => {
        const layout = mergeImportColumns(readDocument(database, key), columns);
        database.prepare(UPSERT_SQL).run(key, JSON.stringify(layout));
        return layout;
      });
      const layout = write();
      return { layout, updatedAt: new Date().toISOString() };
    });
  }

  private withDatabase<T>(work: (database: Database) => T): T {
    const database = new Database(this.dbFile);
    try {
      ensureSqliteKvStore(database);
      return work(database);
    } finally {
      database.close();
    }
  }
}

function readDocument(database: Database, key: string): UiLayoutDocument | null {
  const row = database.prepare(READ_SQL).get(key) as KvRow | undefined;
  if (!row || typeof row.value !== 'string') {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(row.value);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
