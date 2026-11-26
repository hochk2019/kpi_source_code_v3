import Database from 'better-sqlite3';
import { ensureSqliteKvStore } from '@kpi/backend-shared/persistence';

import {
  filterPresetsConfigKey,
  normalizeUserPresetEntry,
  type FilterPresetUserEntry,
  type FilterPresetsStore,
} from './filterPresetsStore.js';

type KvRow = { value: string };

const READ_SQL = 'SELECT value FROM kv_store WHERE key = ?';
const UPSERT_SQL =
  'INSERT INTO kv_store (key, value) VALUES (?, ?) ' +
  'ON CONFLICT(key) DO UPDATE SET value = excluded.value';

// Chế độ SQLite dự phòng: cùng khóa với PostgreSQL, lưu trong bảng kv_store.
export class SqliteFilterPresetsStore implements FilterPresetsStore {
  constructor(private readonly dbFile: string) {}

  async readUserEntry(usernameKey: string): Promise<FilterPresetUserEntry | null> {
    return this.withDatabase((database) => {
      const row = database.prepare(READ_SQL).get(filterPresetsConfigKey(usernameKey)) as
        | KvRow
        | undefined;
      if (!row || typeof row.value !== 'string') {
        return null;
      }
      try {
        const parsed: unknown = JSON.parse(row.value);
        return normalizeUserPresetEntry(parsed);
      } catch {
        return null;
      }
    });
  }

  async writeUserEntry(
    usernameKey: string,
    entry: FilterPresetUserEntry | null,
    _actor: string,
  ): Promise<{ updatedAt: string }> {
    const document = entry ?? { presets: [], updatedAt: null };
    return this.withDatabase((database) => {
      database
        .prepare(UPSERT_SQL)
        .run(filterPresetsConfigKey(usernameKey), JSON.stringify(document));
      return { updatedAt: new Date().toISOString() };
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
