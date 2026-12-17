import { describe, expect, it, vi } from 'vitest';

import { DeclarationsImportJobService } from '../../server-v4/src/modules/declarations/declarationsImportJobService.ts';
import { PostgresDeclarationsImportJobStore } from '../../server-v4/src/modules/declarations/postgresDeclarationsImportJobStore.ts';

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const TIMESTAMP_PARAM_INDEXES = [8, 9, 10, 11]; // $9..$12: created_at, updated_at, started_at, finished_at

/**
 * Minimal stand-in for a `pg` pool on the import_jobs table:
 * - TIMESTAMPTZ columns come back as `Date` (like node-postgres does);
 * - JSONB columns come back parsed;
 * - a non-ISO timestamp parameter is rejected with SQLSTATE 22007.
 */
function createPgLikePool() {
  const rows = new Map();
  const upserts = [];

  const query = vi.fn(async (sql, params = []) => {
    if (sql.startsWith('INSERT INTO import_jobs')) {
      for (const index of TIMESTAMP_PARAM_INDEXES) {
        const value = params[index];
        if (value !== null && !(typeof value === 'string' && ISO_TIMESTAMP.test(value))) {
          throw Object.assign(
            new Error(`invalid input syntax for type timestamp with time zone: "${value}"`),
            { code: '22007' },
          );
        }
      }
      upserts.push(params);
      const toDate = (value) => (value === null ? null : new Date(value));
      const parseJson = (value) => (value === null ? null : JSON.parse(value));
      rows.set(params[0], {
        id: params[0],
        status: params[1],
        actor: params[2],
        reason: params[3],
        range_from: params[4],
        range_to: params[5],
        include_tax_codes: params[6],
        exclude_tax_codes: params[7],
        created_at: toDate(params[8]),
        updated_at: toDate(params[9]),
        started_at: toDate(params[10]),
        finished_at: toDate(params[11]),
        step: params[12],
        progress: params[13],
        result_jsonb: parseJson(params[14]),
        error_jsonb: parseJson(params[15]),
        owner_username: params[16],
        commit_payload_jsonb: parseJson(params[17]),
        source: params[18],
        file_name: params[19],
        row_count: params[20],
      });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('FROM import_jobs WHERE id = $1')) {
      const row = rows.get(params[0]);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (sql.includes('FROM import_jobs ORDER BY')) {
      return { rows: [...rows.values()], rowCount: rows.size };
    }
    if (sql.startsWith('DELETE FROM import_jobs WHERE status')) {
      return { rows: [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  });

  return { query, rows, upserts };
}

function buildRow(overrides = {}) {
  return {
    id: 'ecus-sync-job-1',
    status: 'queued',
    actor: 'admin',
    reason: 'manual',
    range_from: '2026-11-01',
    range_to: '2026-11-18',
    include_tax_codes: [],
    exclude_tax_codes: [],
    created_at: new Date('2026-11-18T10:43:23.456Z'),
    updated_at: new Date('2026-11-18T10:43:24.789Z'),
    started_at: null,
    finished_at: null,
    step: null,
    progress: null,
    result_jsonb: null,
    error_jsonb: null,
    owner_username: 'admin',
    commit_payload_jsonb: null,
    ...overrides,
  };
}

describe('PostgresDeclarationsImportJobStore timestamp normalization', () => {
  it('reads TIMESTAMPTZ Date values as ISO-8601 and writes them back as valid timestamp params', async () => {
    const pool = createPgLikePool();
    pool.rows.set('ecus-sync-job-1', buildRow({
      status: 'running',
      started_at: new Date('2026-11-18T10:43:25.000Z'),
      finished_at: new Date('2026-11-18T10:44:00.120Z'),
    }));
    const store = new PostgresDeclarationsImportJobStore(pool);

    const job = await store.readJob('ecus-sync-job-1');

    expect(job).toMatchObject({
      createdAt: '2026-11-18T10:43:23.456Z',
      updatedAt: '2026-11-18T10:43:24.789Z',
      startedAt: '2026-11-18T10:43:25.000Z',
      finishedAt: '2026-11-18T10:44:00.120Z',
    });

    await store.writeJob(job);

    const params = pool.upserts.at(-1);
    expect(params.slice(8, 12)).toEqual([
      '2026-11-18T10:43:23.456Z',
      '2026-11-18T10:43:24.789Z',
      '2026-11-18T10:43:25.000Z',
      '2026-11-18T10:44:00.120Z',
    ]);
  });

  it('normalizes legacy string timestamps and drops unparseable or missing values', async () => {
    const pool = createPgLikePool();
    pool.rows.set('ecus-sync-job-1', buildRow({
      created_at: 'Wed Nov 18 2026 17:43:23 GMT+0700 (Indochina Time)',
      updated_at: '2026-11-18T10:43:24.789Z',
      started_at: 'not-a-date',
      finished_at: undefined,
    }));
    const store = new PostgresDeclarationsImportJobStore(pool);

    const job = await store.readJob('ecus-sync-job-1');

    expect(job.createdAt).toBe('2026-11-18T10:43:23.000Z');
    expect(job.updatedAt).toBe('2026-11-18T10:43:24.789Z');
    expect(job.startedAt).toBeNull();
    expect(job.finishedAt).toBeNull();
  });

  it('normalizes timestamps for every row returned by listJobs', async () => {
    const pool = createPgLikePool();
    pool.rows.set('ecus-sync-job-1', buildRow());
    pool.rows.set('ecus-sync-job-2', buildRow({ id: 'ecus-sync-job-2', status: 'completed' }));
    const store = new PostgresDeclarationsImportJobStore(pool);

    const jobs = await store.listJobs(10);

    expect(jobs).toHaveLength(2);
    for (const job of jobs) {
      expect(job.createdAt).toMatch(ISO_TIMESTAMP);
      expect(job.updatedAt).toMatch(ISO_TIMESTAMP);
    }
  });

  it('lets an async ECUS commit job reach completed when pg returns Date timestamps (regression 22007)', async () => {
    const pool = createPgLikePool();
    const store = new PostgresDeclarationsImportJobStore(pool);
    const importService = {
      commitEcusImport: vi.fn().mockResolvedValue({ imported: 3, skipped: 0, errors: 0 }),
    };
    const service = new DeclarationsImportJobService(importService, store);
    const actor = { username: 'admin', permissions: { syncManage: true } };

    const job = await service.createCommitJob(actor, {
      rawRows: [{ so_tk: '1234' }],
      rangeInput: { from: '2026-11-01', to: '2026-11-18' },
      reason: 'manual',
    });

    await vi.waitFor(async () => {
      const current = await service.readJob(actor, job.id);
      expect(current?.status).toBe('completed');
    }, { timeout: 2000 });

    const finalJob = await service.readJob(actor, job.id);
    expect(finalJob.result).toEqual({ imported: 3, skipped: 0, errors: 0 });
    expect(finalJob.error).toBeNull();
    expect(importService.commitEcusImport).toHaveBeenCalledTimes(1);
    for (const params of pool.upserts) {
      for (const index of TIMESTAMP_PARAM_INDEXES) {
        if (params[index] !== null) {
          expect(params[index]).toMatch(ISO_TIMESTAMP);
        }
      }
    }
  });
});

describe('PostgresDeclarationsImportJobStore source/fileName/rowCount columns', () => {
  it('runs idempotent ADD COLUMN IF NOT EXISTS for the 3 new columns and tolerates a second initialize', async () => {
    const pool = createPgLikePool();
    await new PostgresDeclarationsImportJobStore(pool).readJob('x');
    await new PostgresDeclarationsImportJobStore(pool).readJob('x');
    const ddl = pool.query.mock.calls.map(([sql]) => sql).filter((sql) => sql.startsWith('ALTER TABLE import_jobs'));
    for (const column of ['source TEXT NOT NULL DEFAULT \'ecus\'', 'file_name TEXT NULL', 'row_count INTEGER NULL']) {
      expect(ddl.some((sql) => sql.includes(`ADD COLUMN IF NOT EXISTS ${column}`))).toBe(true);
    }
  });

  it('round-trips source, fileName and rowCount', async () => {
    const pool = createPgLikePool();
    const store = new PostgresDeclarationsImportJobStore(pool);
    const base = await (async () => {
      pool.rows.set('seed', buildRow({ id: 'seed' }));
      return store.readJob('seed');
    })();
    await store.writeJob({ ...base, id: 'file-import-job-1', source: 'file', fileName: 'a.xlsx', rowCount: 12 });
    const job = await store.readJob('file-import-job-1');
    expect(job).toMatchObject({ source: 'file', fileName: 'a.xlsx', rowCount: 12 });
  });

  it('defaults rows lacking source to ecus with null fileName/rowCount', async () => {
    const pool = createPgLikePool();
    pool.rows.set('legacy', buildRow({ id: 'legacy', source: 'weird', file_name: undefined, row_count: undefined }));
    const job = await new PostgresDeclarationsImportJobStore(pool).readJob('legacy');
    expect(job).toMatchObject({ source: 'ecus', fileName: null, rowCount: null });
  });

  it('giữ error.stage khi ghi rồi đọc lại (job thất bại biết hỏng ở bước nào)', async () => {
    const pool = createPgLikePool();
    const store = new PostgresDeclarationsImportJobStore(pool);
    pool.rows.set('seed', buildRow({ id: 'seed' }));
    const base = await store.readJob('seed');
    await store.writeJob({
      ...base,
      id: 'ecus-sync-job-stage',
      status: 'failed',
      error: { message: 'write fail', code: 'boom', stage: 'writing' },
    });
    const job = await store.readJob('ecus-sync-job-stage');
    expect(job.error).toEqual({ message: 'write fail', code: 'boom', stage: 'writing' });
  });
});

describe('PostgresDeclarationsImportJobStore retention', () => {
  it('prunes jobs older than the newest 500 after writeJob', async () => {
    const pool = createPgLikePool();
    const store = new PostgresDeclarationsImportJobStore(pool);
    pool.rows.set('seed', buildRow({ id: 'seed' }));
    const base = await store.readJob('seed');
    await store.writeJob({ ...base, id: 'job-after-create' });

    const pruneCall = pool.query.mock.calls.find(([sql]) => sql.startsWith('DELETE FROM import_jobs WHERE status'));
    expect(pruneCall).toBeDefined();
    expect(pruneCall[1]).toEqual(['queued', 'running', 500]);
  });
});
