import type Database from 'better-sqlite3';
import {
  ensureSqliteKvStore,
  readDeclarationRowsSnapshot,
} from '@kpi/backend-shared/persistence';

import { cloneDeclarationRecord } from './declarationsStore.js';
import { readCanonicalSqliteDeclarationRows } from './sqliteDeclarationRowsTable.js';

export const DECLARATION_ROWS_STORAGE_KEY = 'decl_rows_v1';
export const DECLARATION_DELETE_LOG_STORAGE_KEY = 'decl_deleted_log_v1';
export const READ_KV_VALUE_SQL = 'SELECT value FROM kv_store WHERE key = ?';
export const UPSERT_KV_VALUE_SQL =
  'INSERT INTO kv_store (key, value) VALUES (?, ?) ' +
  'ON CONFLICT(key) DO UPDATE SET value = excluded.value';

export function readStoredArray(database: Database, key: string): unknown[] {
  ensureSqliteKvStore(database);
  const row = database.prepare(READ_KV_VALUE_SQL).get(key) as { value?: string | null } | undefined;
  if (!row?.value) {
    return [];
  }

  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function readStoredObject(database: Database, key: string): Record<string, unknown> | null {
  ensureSqliteKvStore(database);
  const row = database.prepare(READ_KV_VALUE_SQL).get(key) as { value?: string | null } | undefined;
  if (!row?.value) {
    return null;
  }

  try {
    const parsed = JSON.parse(row.value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function writeStoredValue(database: Database, key: string, value: unknown): void {
  ensureSqliteKvStore(database);
  database.prepare(UPSERT_KV_VALUE_SQL).run(key, JSON.stringify(value));
}

export function readRows(database: Database): Record<string, unknown>[] {
  const canonicalRows = readCanonicalSqliteDeclarationRows(database);
  if (canonicalRows.length > 0) {
    return canonicalRows;
  }

  const typedSnapshotRows = readDeclarationRowsSnapshot(database) ?? [];
  if (typedSnapshotRows.length > 0) {
    return typedSnapshotRows.map((entry) => cloneDeclarationRecord(entry));
  }

  return readStoredArray(database, DECLARATION_ROWS_STORAGE_KEY)
    .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
    .map((entry) => cloneDeclarationRecord(entry as Record<string, unknown>));
}
