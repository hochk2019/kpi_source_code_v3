import type { Pool } from 'pg';

import type { DeclarationsImportJobStatus } from './declarationsImportJobService.js';
import type { DeclarationsImportJobStore, StoredImportJob } from './declarationsImportJobStore.js';
import type { DeclarationsImportCommitResponse } from './declarationsImportService.js';

type PoolLike = Pick<Pool, 'query'>;

type CanonicalImportJobRow = {
  id?: unknown;
  status?: unknown;
  actor?: unknown;
  reason?: unknown;
  range_from?: unknown;
  range_to?: unknown;
  include_tax_codes?: unknown;
  exclude_tax_codes?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  started_at?: unknown;
  finished_at?: unknown;
  step?: unknown;
  progress?: unknown;
  result_jsonb?: unknown;
  error_jsonb?: unknown;
  owner_username?: unknown;
  commit_payload_jsonb?: unknown;
  source?: unknown;
  file_name?: unknown;
  row_count?: unknown;
};

const CREATE_IMPORT_JOBS_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS import_jobs (' +
  '  id TEXT PRIMARY KEY,' +
  '  status TEXT NOT NULL DEFAULT \'queued\',' +
  '  actor TEXT NOT NULL DEFAULT \'\',' +
  '  reason TEXT NOT NULL DEFAULT \'manual\',' +
  '  range_from TEXT NOT NULL DEFAULT \'\',' +
  '  range_to TEXT NOT NULL DEFAULT \'\',' +
  '  include_tax_codes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],' +
  '  exclude_tax_codes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],' +
  '  created_at TIMESTAMPTZ NOT NULL,' +
  '  updated_at TIMESTAMPTZ NOT NULL,' +
  '  started_at TIMESTAMPTZ NULL,' +
  '  finished_at TIMESTAMPTZ NULL,' +
  '  step TEXT NULL,' +
  '  progress DOUBLE PRECISION NULL,' +
  '  result_jsonb JSONB NULL,' +
  '  error_jsonb JSONB NULL,' +
  '  owner_username TEXT NOT NULL DEFAULT \'\',' +
  '  commit_payload_jsonb JSONB NULL' +
  ')';

const CREATE_IMPORT_JOBS_STATUS_INDEX_SQL =
  'CREATE INDEX IF NOT EXISTS idx_import_jobs_status_updated_at ' +
  'ON import_jobs(status, updated_at DESC)';

const UPSERT_IMPORT_JOB_SQL =
  'INSERT INTO import_jobs (' +
  '  id, status, actor, reason, range_from, range_to,' +
  '  include_tax_codes, exclude_tax_codes,' +
  '  created_at, updated_at, started_at, finished_at,' +
  '  step, progress,' +
  '  result_jsonb, error_jsonb, owner_username, commit_payload_jsonb,' +
  '  source, file_name, row_count' +
  ') VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)' +
  ' ON CONFLICT (id) DO UPDATE SET' +
  '  status = EXCLUDED.status,' +
  '  actor = EXCLUDED.actor,' +
  '  reason = EXCLUDED.reason,' +
  '  range_from = EXCLUDED.range_from,' +
  '  range_to = EXCLUDED.range_to,' +
  '  include_tax_codes = EXCLUDED.include_tax_codes,' +
  '  exclude_tax_codes = EXCLUDED.exclude_tax_codes,' +
  '  created_at = EXCLUDED.created_at,' +
  '  updated_at = EXCLUDED.updated_at,' +
  '  started_at = EXCLUDED.started_at,' +
  '  finished_at = EXCLUDED.finished_at,' +
  '  step = EXCLUDED.step,' +
  '  progress = EXCLUDED.progress,' +
  '  result_jsonb = EXCLUDED.result_jsonb,' +
  '  error_jsonb = EXCLUDED.error_jsonb,' +
  '  owner_username = EXCLUDED.owner_username,' +
  '  commit_payload_jsonb = EXCLUDED.commit_payload_jsonb,' +
  '  source = EXCLUDED.source,' +
  '  file_name = EXCLUDED.file_name,' +
  '  row_count = EXCLUDED.row_count';

const READ_IMPORT_JOB_SQL =
  'SELECT id, status, actor, reason, range_from, range_to,' +
  '  include_tax_codes, exclude_tax_codes,' +
  '  created_at, updated_at, started_at, finished_at,' +
  '  step, progress,' +
  '  result_jsonb, error_jsonb, owner_username, commit_payload_jsonb,' +
  '  source, file_name, row_count' +
  ' FROM import_jobs WHERE id = $1';

const LIST_IMPORT_JOBS_SQL =
  'SELECT id, status, actor, reason, range_from, range_to,' +
  '  include_tax_codes, exclude_tax_codes,' +
  '  created_at, updated_at, started_at, finished_at,' +
  '  step, progress,' +
  '  result_jsonb, error_jsonb, owner_username, commit_payload_jsonb,' +
  '  source, file_name, row_count' +
  ' FROM import_jobs ORDER BY updated_at DESC LIMIT $1';

const DELETE_IMPORT_JOB_SQL = 'DELETE FROM import_jobs WHERE id = $1';

/** Giữ tối đa bản ghi mới nhất; không xóa job đang chờ hoặc đang chạy. */
export const IMPORT_JOB_RETENTION = 500;

const PRUNE_OLD_IMPORT_JOBS_SQL =
  'DELETE FROM import_jobs WHERE status NOT IN ($1, $2) AND id NOT IN (' +
  'SELECT id FROM import_jobs ORDER BY updated_at DESC LIMIT $3' +
  ')';

export class PostgresDeclarationsImportJobStore implements DeclarationsImportJobStore {
  private initializationPromise: Promise<void> | null = null;

  constructor(private readonly pool: PoolLike) {}

  async writeJob(job: StoredImportJob): Promise<void> {
    await this.ensureInitialized();
    await this.pool.query(UPSERT_IMPORT_JOB_SQL, [
      job.id,
      job.status,
      job.actor,
      job.reason,
      job.from,
      job.to,
      job.includeTaxCodes,
      job.excludeTaxCodes,
      job.createdAt,
      job.updatedAt,
      job.startedAt ?? null,
      job.finishedAt ?? null,
      job.step ?? null,
      job.progress ?? null,
      job.result ? JSON.stringify(job.result) : null,
      job.error ? JSON.stringify(job.error) : null,
      job.ownerUsername,
      job.commitPayload ? JSON.stringify(job.commitPayload) : null,
      job.source ?? 'ecus',
      job.fileName ?? null,
      job.rowCount ?? null,
    ]);
    await this.pool.query(PRUNE_OLD_IMPORT_JOBS_SQL, ['queued', 'running', IMPORT_JOB_RETENTION]);
  }

  async readJob(id: string): Promise<StoredImportJob | null> {
    await this.ensureInitialized();
    const result = await this.pool.query<CanonicalImportJobRow>(READ_IMPORT_JOB_SQL, [id]);
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return normalizeImportJobRow(row);
  }

  async listJobs(limit = 50): Promise<StoredImportJob[]> {
    await this.ensureInitialized();
    const result = await this.pool.query<CanonicalImportJobRow>(LIST_IMPORT_JOBS_SQL, [limit]);
    return result.rows.map(normalizeImportJobRow);
  }

  async deleteJob(id: string): Promise<void> {
    await this.ensureInitialized();
    await this.pool.query(DELETE_IMPORT_JOB_SQL, [id]);
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initializationPromise) {
      this.initializationPromise = initializeImportJobStorage(this.pool).catch((error) => {
        this.initializationPromise = null;
        throw error;
      });
    }
    await this.initializationPromise;
  }
}

async function initializeImportJobStorage(pool: PoolLike): Promise<void> {
  await pool.query(CREATE_IMPORT_JOBS_TABLE_SQL);
  await pool.query(CREATE_IMPORT_JOBS_STATUS_INDEX_SQL);
  // Add step and progress columns for existing tables (idempotent)
  await pool.query(
    'ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS step TEXT NULL',
  );
  await pool.query(
    'ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS progress DOUBLE PRECISION NULL',
  );
  await pool.query(
    "ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'ecus'",
  );
  await pool.query('ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS file_name TEXT NULL');
  await pool.query('ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS row_count INTEGER NULL');
}

function normalizeImportJobRow(row: CanonicalImportJobRow): StoredImportJob {
  const status = normalizeStatus(row.status);
  const includeTaxCodes = Array.isArray(row.include_tax_codes)
    ? row.include_tax_codes.filter((item): item is string => typeof item === 'string')
    : [];
  const excludeTaxCodes = Array.isArray(row.exclude_tax_codes)
    ? row.exclude_tax_codes.filter((item): item is string => typeof item === 'string')
    : [];

  return {
    id: String(row.id ?? ''),
    source: row.source === 'file' ? 'file' : 'ecus',
    fileName: typeof row.file_name === 'string' ? row.file_name : null,
    rowCount: toRowCount(row.row_count),
    status,
    actor: String(row.actor ?? ''),
    reason: String(row.reason ?? 'manual'),
    from: String(row.range_from ?? ''),
    to: String(row.range_to ?? ''),
    includeTaxCodes,
    excludeTaxCodes,
    createdAt: toIsoTimestamp(row.created_at) ?? '',
    updatedAt: toIsoTimestamp(row.updated_at) ?? '',
    startedAt: toIsoTimestamp(row.started_at),
    finishedAt: toIsoTimestamp(row.finished_at),
    step: typeof row.step === 'string' ? row.step : undefined,
    progress: typeof row.progress === 'number' ? row.progress : undefined,
    result: parseJsonField(row.result_jsonb) as DeclarationsImportCommitResponse | null,
    error: parseErrorField(row.error_jsonb),
    ownerUsername: String(row.owner_username ?? ''),
    commitPayload: parseJsonField(row.commit_payload_jsonb),
  };
}

/**
 * `pg` returns TIMESTAMPTZ columns as `Date`. `String(date)` yields the
 * locale form (`Wed Nov 18 2026 17:43:23 GMT+0700 (...)`), which PostgreSQL
 * rejects (22007) when the job is written back. Always normalize to ISO-8601.
 */
function toIsoTimestamp(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value.trim());
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return null;
}

function toRowCount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeStatus(value: unknown): DeclarationsImportJobStatus {
  if (value === 'running' || value === 'completed' || value === 'failed') {
    return value;
  }
  return 'queued';
}

function parseJsonField(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return null; }
  }
  if (typeof value === 'object') return value as Record<string, unknown>;
  return null;
}

function parseErrorField(value: unknown): { message: string; code?: string; number?: number; stage?: string } | null {
  const parsed = parseJsonField(value);
  if (parsed && typeof parsed.message === 'string') {
    const error: { message: string; code?: string; number?: number; stage?: string } = { message: parsed.message };
    if (typeof parsed.code === 'string') {
      error.code = parsed.code;
    }
    if (typeof parsed.number === 'number') {
      error.number = parsed.number;
    }
    if (typeof parsed.stage === 'string') {
      error.stage = parsed.stage;
    }
    return error;
  }
  return null;
}
