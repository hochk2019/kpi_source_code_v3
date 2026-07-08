/**
 * ECUS Sync Activity Log — tracks commit/preview operations.
 * Storage: kv_store key "ecus_sync_activity_log_v1", newest-first, capped at 100 entries.
 */

import Database from 'better-sqlite3';
import { ensureSqliteKvStore } from '@kpi/backend-shared/persistence';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SyncActivityOperation = 'preview' | 'commit';
export type SyncActivityOutcome = 'success' | 'error' | 'cancelled';

export interface SyncActivityLogEntry {
  timestamp: string; // ISO 8601
  operation: SyncActivityOperation;
  outcome: SyncActivityOutcome;
  rowCount: number;
  durationMs: number;
  jobId?: string;
  errorMessage?: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ACTIVITY_LOG_STORAGE_KEY = 'ecus_sync_activity_log_v1';
const MAX_ACTIVITY_LOG_ENTRIES = 100;
const READ_KV_VALUE_SQL = 'SELECT value FROM kv_store WHERE key = ?';
const UPSERT_KV_VALUE_SQL =
  'INSERT INTO kv_store (key, value) VALUES (?, ?) ' +
  'ON CONFLICT(key) DO UPDATE SET value = excluded.value';

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export interface CreateSyncActivityLogEntryParams {
  operation: SyncActivityOperation;
  outcome: SyncActivityOutcome;
  rowCount: number;
  durationMs: number;
  jobId?: string;
  errorMessage?: string;
}

/**
 * Creates a valid SyncActivityLogEntry with an ISO 8601 timestamp.
 */
export function createSyncActivityLogEntry(
  params: CreateSyncActivityLogEntryParams,
): SyncActivityLogEntry {
  const entry: SyncActivityLogEntry = {
    timestamp: new Date().toISOString(),
    operation: params.operation,
    outcome: params.outcome,
    rowCount: Math.max(0, Math.round(params.rowCount || 0)),
    durationMs: Math.max(0, Math.round(params.durationMs || 0)),
  };

  if (params.jobId) {
    entry.jobId = params.jobId;
  }
  if (params.errorMessage) {
    entry.errorMessage = params.errorMessage;
  }

  return entry;
}

// ---------------------------------------------------------------------------
// Store Interface
// ---------------------------------------------------------------------------

export interface SyncActivityLogStore {
  appendEntry(entry: SyncActivityLogEntry): Promise<void>;
  readEntries(limit?: number): Promise<SyncActivityLogEntry[]>;
}

// ---------------------------------------------------------------------------
// SQLite Implementation
// ---------------------------------------------------------------------------

export class SqliteSyncActivityLogStore implements SyncActivityLogStore {
  constructor(private readonly dbFile: string) {}

  async appendEntry(entry: SyncActivityLogEntry): Promise<void> {
    this.withDatabase((database) => {
      ensureSqliteKvStore(database);
      const entries = readEntriesArray(database);
      entries.unshift(entry);
      while (entries.length > MAX_ACTIVITY_LOG_ENTRIES) {
        entries.pop();
      }
      database.prepare(UPSERT_KV_VALUE_SQL).run(ACTIVITY_LOG_STORAGE_KEY, JSON.stringify(entries));
    });
  }

  async readEntries(limit: number = MAX_ACTIVITY_LOG_ENTRIES): Promise<SyncActivityLogEntry[]> {
    return this.withDatabase((database) => {
      ensureSqliteKvStore(database);
      const entries = readEntriesArray(database);
      return entries.slice(0, limit);
    });
  }

  private withDatabase<T>(work: (database: Database) => T): T {
    const database = new Database(this.dbFile);
    try {
      return work(database);
    } finally {
      database.close();
    }
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function readEntriesArray(database: Database): SyncActivityLogEntry[] {
  const row = database.prepare(READ_KV_VALUE_SQL).get(ACTIVITY_LOG_STORAGE_KEY) as
    | { value?: string | null }
    | undefined;
  if (!row?.value) {
    return [];
  }

  try {
    const parsed = JSON.parse(row.value);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map(normalizeEntry).filter((e): e is SyncActivityLogEntry => e !== null);
  } catch {
    return [];
  }
}

function normalizeEntry(value: unknown): SyncActivityLogEntry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const obj = value as Record<string, unknown>;

  const operation = normalizeOperation(obj.operation);
  const outcome = normalizeOutcome(obj.outcome);
  if (!operation || !outcome) {
    return null;
  }

  const entry: SyncActivityLogEntry = {
    timestamp: typeof obj.timestamp === 'string' ? obj.timestamp : new Date().toISOString(),
    operation,
    outcome,
    rowCount: typeof obj.rowCount === 'number' && Number.isFinite(obj.rowCount) ? Math.max(0, obj.rowCount) : 0,
    durationMs: typeof obj.durationMs === 'number' && Number.isFinite(obj.durationMs) ? Math.max(0, obj.durationMs) : 0,
  };

  if (typeof obj.jobId === 'string' && obj.jobId) {
    entry.jobId = obj.jobId;
  }
  if (typeof obj.errorMessage === 'string' && obj.errorMessage) {
    entry.errorMessage = obj.errorMessage;
  }

  return entry;
}

function normalizeOperation(value: unknown): SyncActivityOperation | null {
  if (value === 'preview' || value === 'commit') {
    return value;
  }
  return null;
}

function normalizeOutcome(value: unknown): SyncActivityOutcome | null {
  if (value === 'success' || value === 'error' || value === 'cancelled') {
    return value;
  }
  return null;
}
