import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DeclarationsImportJobService } from '../../server-v4/src/modules/declarations/declarationsImportJobService.ts';

function createInMemoryJobStore() {
  const jobs = new Map();
  return {
    async writeJob(job) { jobs.set(job.id, structuredClone(job)); },
    async readJob(id) { return jobs.has(id) ? structuredClone(jobs.get(id)) : null; },
    async listJobs(limit = 50) { return [...jobs.values()].slice(0, limit).map((job) => structuredClone(job)); },
    async deleteJob(id) { jobs.delete(id); },
  };
}

/** Wraps a store so that the given writeJob call numbers (1-based) reject. */
function failWritesOn(store, shouldFail, error) {
  let calls = 0;
  const writeJob = store.writeJob.bind(store);
  store.writeJob = async (job) => {
    calls += 1;
    if (shouldFail(calls)) {
      throw error;
    }
    return writeJob(job);
  };
  return store;
}

function createPgTimestampError() {
  return Object.assign(
    new Error('invalid input syntax for type timestamp with time zone: "Wed Nov 18 2026 17:43:23 GMT+0700"'),
    { code: '22007' },
  );
}

function buildStoredJob(overrides = {}) {
  const timestamp = new Date().toISOString();
  return {
    id: 'ecus-sync-job-test',
    status: 'queued',
    actor: 'test-user',
    reason: 'manual',
    from: '2026-11-01',
    to: '2026-11-18',
    includeTaxCodes: [],
    excludeTaxCodes: [],
    createdAt: timestamp,
    updatedAt: timestamp,
    startedAt: null,
    finishedAt: null,
    result: null,
    error: null,
    ownerUsername: 'test-user',
    commitPayload: null,
    ...overrides,
  };
}

function minutesAgo(minutes) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

const actor = { username: 'test-user', permissions: { syncManage: true } };
const payload = {
  rawRows: [{ so_tk: '1234' }],
  rangeInput: { from: '2026-11-01', to: '2026-11-18' },
  reason: 'test',
};

describe('DeclarationsImportJobService failure handling', () => {
  let unhandledRejection;
  let consoleError;

  beforeEach(() => {
    unhandledRejection = vi.fn();
    process.on('unhandledRejection', unhandledRejection);
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.off('unhandledRejection', unhandledRejection);
    consoleError.mockRestore();
  });

  it('marks the job failed (no unhandled rejection) when the first runCommitJob write throws', async () => {
    // write #1 = queued (createCommitJob), write #2 = running (first write of runCommitJob)
    const store = failWritesOn(createInMemoryJobStore(), (call) => call === 2, createPgTimestampError());
    const importService = { commitEcusImport: vi.fn().mockResolvedValue({ imported: 1 }) };
    const service = new DeclarationsImportJobService(importService, store);

    const job = await service.createCommitJob(actor, payload);

    await vi.waitFor(async () => {
      expect((await store.readJob(job.id))?.status).toBe('failed');
    }, { timeout: 2000 });

    const failedJob = await store.readJob(job.id);
    expect(failedJob.step).toBe('failed');
    expect(failedJob.finishedAt).toEqual(expect.any(String));
    expect(failedJob.error).toMatchObject({
      code: '22007',
      message: expect.stringContaining('invalid input syntax for type timestamp'),
    });
    expect(importService.commitEcusImport).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(unhandledRejection).not.toHaveBeenCalled();
  });

  it('only logs via console.error when writing the failed status also throws', async () => {
    const store = failWritesOn(createInMemoryJobStore(), (call) => call >= 2, createPgTimestampError());
    const importService = { commitEcusImport: vi.fn().mockResolvedValue({ imported: 1 }) };
    const service = new DeclarationsImportJobService(importService, store);

    const job = await service.createCommitJob(actor, payload);

    await vi.waitFor(() => {
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining(job.id),
        expect.objectContaining({ code: '22007' }),
      );
    }, { timeout: 2000 });

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(unhandledRejection).not.toHaveBeenCalled();
    expect((await store.readJob(job.id)).status).toBe('queued');
  });

  it('does not reject when the store read itself fails inside runCommitJob', async () => {
    const store = createInMemoryJobStore();
    const readError = new Error('connection terminated');
    store.readJob = vi.fn().mockRejectedValue(readError);
    const service = new DeclarationsImportJobService(
      { commitEcusImport: vi.fn() },
      store,
    );

    await service.createCommitJob(actor, payload);

    await vi.waitFor(() => {
      expect(consoleError).toHaveBeenCalledWith(expect.any(String), readError);
    }, { timeout: 2000 });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(unhandledRejection).not.toHaveBeenCalled();
  });
});

describe('DeclarationsImportJobService stale job detection', () => {
  it('returns and persists a queued job older than 15 minutes as failed with job_stale', async () => {
    const store = createInMemoryJobStore();
    const stale = minutesAgo(16);
    await store.writeJob(buildStoredJob({ createdAt: stale, updatedAt: stale }));
    const service = new DeclarationsImportJobService({ commitEcusImport: vi.fn() }, store);

    const job = await service.readJob(actor, 'ecus-sync-job-test');

    expect(job.status).toBe('failed');
    expect(job.step).toBe('failed');
    expect(job.error.code).toBe('job_stale');
    expect(job.error.message).toContain('15 phút');
    expect(job.finishedAt).toEqual(expect.any(String));

    const persisted = await store.readJob('ecus-sync-job-test');
    expect(persisted.status).toBe('failed');
    expect(persisted.error.code).toBe('job_stale');
  });

  it('expires stale running jobs in listJobs but keeps fresh and terminal jobs unchanged', async () => {
    const store = createInMemoryJobStore();
    await store.writeJob(buildStoredJob({ id: 'stale-running', status: 'running', step: 'querying', progress: 0.3, updatedAt: minutesAgo(20) }));
    await store.writeJob(buildStoredJob({ id: 'fresh-running', status: 'running', updatedAt: minutesAgo(14) }));
    await store.writeJob(buildStoredJob({ id: 'old-completed', status: 'completed', updatedAt: minutesAgo(60) }));
    const service = new DeclarationsImportJobService({ commitEcusImport: vi.fn() }, store);

    const jobs = await service.listJobs(actor);
    const byId = Object.fromEntries(jobs.map((job) => [job.id, job]));

    expect(byId['stale-running']).toMatchObject({ status: 'failed', progress: 0.3, error: { code: 'job_stale' } });
    expect(byId['fresh-running'].status).toBe('running');
    expect(byId['fresh-running'].error).toBeNull();
    expect(byId['old-completed'].status).toBe('completed');
    expect((await store.readJob('stale-running')).status).toBe('failed');
    expect((await store.readJob('fresh-running')).status).toBe('running');
  });

  it('still returns the stale job as failed when persisting it throws', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const store = createInMemoryJobStore();
      const stale = minutesAgo(30);
      await store.writeJob(buildStoredJob({ updatedAt: stale }));
      failWritesOn(store, () => true, new Error('db down'));
      const service = new DeclarationsImportJobService({ commitEcusImport: vi.fn() }, store);

      const job = await service.readJob(actor, 'ecus-sync-job-test');

      expect(job.status).toBe('failed');
      expect(job.error.code).toBe('job_stale');
      expect(consoleError).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });
});
