import type { Pool } from 'pg';

import {
  filterPresetsConfigKey,
  normalizeUserPresetEntry,
  type FilterPresetUserEntry,
  type FilterPresetsStore,
} from './filterPresetsStore.js';

type PoolLike = Pick<Pool, 'query'>;

type ConfigDocumentRow = {
  document: unknown;
  updated_at?: unknown;
};

const READ_SQL = 'SELECT document FROM config_documents WHERE config_key = $1';

const UPSERT_SQL =
  'INSERT INTO config_documents (config_key, document, updated_at, updated_by_account_id) ' +
  'VALUES ($1, $2::jsonb, NOW(), $3) ' +
  'ON CONFLICT (config_key) DO UPDATE SET ' +
  'document = EXCLUDED.document, updated_at = NOW(), updated_by_account_id = EXCLUDED.updated_by_account_id ' +
  'RETURNING updated_at';

// Bộ lọc đã lưu theo tài khoản, lưu trong config_documents (một dòng JSON mỗi tài khoản).
export class PostgresFilterPresetsStore implements FilterPresetsStore {
  constructor(private readonly pool: PoolLike) {}

  async readUserEntry(usernameKey: string): Promise<FilterPresetUserEntry | null> {
    const result = await this.pool.query<ConfigDocumentRow>(READ_SQL, [
      filterPresetsConfigKey(usernameKey),
    ]);
    const document = result.rows[0]?.document;
    if (!document || typeof document !== 'object') {
      return null;
    }
    return normalizeUserPresetEntry(document);
  }

  async writeUserEntry(
    usernameKey: string,
    entry: FilterPresetUserEntry | null,
    actor: string,
  ): Promise<{ updatedAt: string }> {
    const document = entry ?? { presets: [], updatedAt: null };
    const result = await this.pool.query<ConfigDocumentRow>(UPSERT_SQL, [
      filterPresetsConfigKey(usernameKey),
      JSON.stringify(document),
      actor,
    ]);
    const rawUpdatedAt = result.rows[0]?.updated_at;
    const updatedAt = rawUpdatedAt
      ? new Date(rawUpdatedAt as string | number | Date).toISOString()
      : new Date().toISOString();
    return { updatedAt };
  }
}
