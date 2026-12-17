import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDeclarationsImportJobStore } from '../../server-v4/src/modules/declarations/sqliteDeclarationsImportJobStore.ts';

let tmpDir;
let dbFile;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'import-jobs-'));
  dbFile = path.join(tmpDir, 'test.sqlite');
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function baseJob(overrides = {}) {
  return {
    id: 'job-1',
    source: 'ecus',
    fileName: null,
    rowCount: null,
    status: 'queued',
    actor: 'admin',
    reason: 'manual',
    from: '',
    to: '',
    includeTaxCodes: [],
    excludeTaxCodes: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    startedAt: null,
    finishedAt: null,
    result: null,
    error: null,
    ownerUsername: 'admin',
    commitPayload: null,
    ...overrides,
  };
}

describe('SqliteDeclarationsImportJobStore source/fileName/rowCount', () => {
  it('round-trips a file job', async () => {
    const store = new SqliteDeclarationsImportJobStore(dbFile);
    await store.writeJob(baseJob({ id: 'file-import-job-1', source: 'file', fileName: 'a.xlsx', rowCount: 7 }));
    const job = await store.readJob('file-import-job-1');
    expect(job).toMatchObject({ source: 'file', fileName: 'a.xlsx', rowCount: 7 });
  });

  it('normalizes legacy JSON jobs missing the new fields', async () => {
    const store = new SqliteDeclarationsImportJobStore(dbFile);
    await store.writeJob(baseJob({ id: 'seed' }));
    const legacy = { ...baseJob({ id: 'legacy' }) };
    delete legacy.source;
    delete legacy.fileName;
    delete legacy.rowCount;
    const db = new Database(dbFile);
    db.prepare('UPDATE kv_store SET value = ? WHERE key = ?').run(JSON.stringify([legacy]), 'import_jobs_v1');
    db.close();
    const job = await store.readJob('legacy');
    expect(job).toMatchObject({ source: 'ecus', fileName: null, rowCount: null });
  });

  it('giữ error.stage khi ghi rồi đọc lại', async () => {
    const store = new SqliteDeclarationsImportJobStore(dbFile);
    await store.writeJob(baseJob({ id: 'job-stage', status: 'failed', error: { message: 'write fail', stage: 'writing' } }));
    const job = await store.readJob('job-stage');
    expect(job.error).toEqual({ message: 'write fail', stage: 'writing' });
  });
});
