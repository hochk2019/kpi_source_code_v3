import type { Pool } from 'pg';

import {
  isPlainObject,
  uiLayoutConfigKey,
  type ImportColumnsConfig,
  type UiLayoutDocument,
  type UiLayoutWriteResult,
  type UiPreferencesStore,
} from './uiPreferencesStore.js';

type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;

type ConfigDocumentRow = {
  document: unknown;
  updated_at?: unknown;
};

const READ_LAYOUT_SQL = 'SELECT document FROM config_documents WHERE config_key = $1';

// Một câu nguyên tử: chỉ thay `importData.columns`, giữ mọi phần khác của tài liệu (design D.2).
const UPSERT_IMPORT_COLUMNS_SQL =
  'INSERT INTO config_documents (config_key, document, updated_at, updated_by_account_id) ' +
  "VALUES ($1, jsonb_build_object('importData', jsonb_build_object('columns', $2::jsonb)), NOW(), $3) " +
  'ON CONFLICT (config_key) DO UPDATE SET ' +
  "document = COALESCE(config_documents.document, '{}'::jsonb) " +
  "|| jsonb_build_object('importData', " +
  "COALESCE(config_documents.document->'importData', '{}'::jsonb) " +
  "|| jsonb_build_object('columns', $2::jsonb)), " +
  'updated_at = NOW(), ' +
  'updated_by_account_id = EXCLUDED.updated_by_account_id ' +
  'RETURNING document, updated_at';

export class PostgresUiPreferencesStore implements UiPreferencesStore {
  constructor(private readonly pool: PoolLike) {}

  async readLayout(usernameKey: string): Promise<UiLayoutDocument | null> {
    const result = await this.pool.query<ConfigDocumentRow>(READ_LAYOUT_SQL, [uiLayoutConfigKey(usernameKey)]);
    const document = result.rows[0]?.document;
    return isPlainObject(document) ? document : null;
  }

  async writeImportColumns(
    usernameKey: string,
    columns: ImportColumnsConfig,
    actor: string,
  ): Promise<UiLayoutWriteResult> {
    const result = await this.pool.query<ConfigDocumentRow>(UPSERT_IMPORT_COLUMNS_SQL, [
      uiLayoutConfigKey(usernameKey),
      JSON.stringify(columns),
      actor,
    ]);
    const document = result.rows[0]?.document;
    const rawUpdatedAt = result.rows[0]?.updated_at;
    const updatedAt = rawUpdatedAt ? new Date(rawUpdatedAt as string | number | Date) : new Date();
    return {
      layout: isPlainObject(document) ? document : {},
      updatedAt: updatedAt.toISOString(),
    };
  }
}
