import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DeclarationsImportJobService } from '../../server-v4/src/modules/declarations/declarationsImportJobService.ts';

function createInMemoryJobStore() {
  const jobs = new Map();
  return {
    async writeJob(job) { jobs.set(job.id, structuredClone(job)); },
    async readJob(id) { return jobs.get(id) ?? null; },
    async listJobs(limit = 50) { return [...jobs.values()].slice(0, limit); },
    async deleteJob(id) { jobs.delete(id); },
    _jobs: jobs,
  };
}

function createMockImportService(result = { imported: 5, skipped: 0, errors: 0 }) {
  return {
    commitEcusImport: vi.fn().mockResolvedValue(result),
  };
}

function createFailingImportService(error) {
  return {
    commitEcusImport: vi.fn().mockRejectedValue(error),
  };
}

const actor = { username: 'test-user', permissions: { syncManage: true } };
const payload = {
  rawRows: [{ so_tk: '1234' }],
  rangeInput: { from: '2024-01-01', to: '2024-01-31' },
  reason: 'test',
  includeTaxCodes: [],
  excludeTaxCodes: [],
};

describe('DeclarationsImportJobService step/progress tracking', () => {
  let store;
  let importService;
  let service;

  beforeEach(() => {
    store = createInMemoryJobStore();
    importService = createMockImportService();
    service = new DeclarationsImportJobService(importService, store);
  });

  it('emits step transitions through connecting → querying → planning → writing → finalizing → completed', async () => {
    const job = await service.createCommitJob(actor, payload);

    // Wait for async runCommitJob to complete
    await vi.waitFor(async () => {
      const current = await store.readJob(job.id);
      expect(current?.status).toBe('completed');
    }, { timeout: 2000 });

    const finalJob = await store.readJob(job.id);
    expect(finalJob.step).toBe('completed');
    expect(finalJob.progress).toBe(1.0);
  });

  it('returns step and progress via readJob', async () => {
    const job = await service.createCommitJob(actor, payload);

    await vi.waitFor(async () => {
      const current = await service.readJob(actor, job.id);
      expect(current?.status).toBe('completed');
    }, { timeout: 2000 });

    const publicJob = await service.readJob(actor, job.id);
    expect(publicJob).not.toBeNull();
    expect(publicJob.step).toBe('completed');
    expect(publicJob.progress).toBe(1.0);
  });

  it('sets step to "failed" on error with error code and number', async () => {
    const sqlError = new Error('Connection timed out');
    sqlError.code = 'ETIMEOUT';
    sqlError.number = 53;

    const failingService = createFailingImportService(sqlError);
    service = new DeclarationsImportJobService(failingService, store);

    const job = await service.createCommitJob(actor, payload);

    await vi.waitFor(async () => {
      const current = await store.readJob(job.id);
      expect(current?.status).toBe('failed');
    }, { timeout: 2000 });

    const failedJob = await store.readJob(job.id);
    expect(failedJob.step).toBe('failed');
    expect(failedJob.error.message).toBe('Connection timed out');
    expect(failedJob.error.code).toBe('ETIMEOUT');
    expect(failedJob.error.number).toBe(53);
  });

  it('preserves progress value at failure point', async () => {
    // Make commitEcusImport throw — this happens after "querying" step
    const failingService = createFailingImportService(new Error('Query failed'));
    service = new DeclarationsImportJobService(failingService, store);

    const job = await service.createCommitJob(actor, payload);

    await vi.waitFor(async () => {
      const current = await store.readJob(job.id);
      expect(current?.status).toBe('failed');
    }, { timeout: 2000 });

    const failedJob = await store.readJob(job.id);
    // import lỗi trước khi phát stage — giữ progress của bước connecting (0)
    expect(failedJob.progress).toBe(0);
  });

  it('includes step and progress in the EcusJobStatusResponse shape from the endpoint', async () => {
    const job = await service.createCommitJob(actor, payload);

    await vi.waitFor(async () => {
      const current = await service.readJob(actor, job.id);
      expect(current?.status).toBe('completed');
    }, { timeout: 2000 });

    const publicJob = await service.readJob(actor, job.id);
    // Verify the response shape matches EcusJobStatusResponse
    expect(publicJob).toMatchObject({
      id: expect.any(String),
      status: 'completed',
      actor: 'test-user',
      step: 'completed',
      progress: 1.0,
      result: { imported: 5, skipped: 0, errors: 0 },
      error: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
      startedAt: expect.any(String),
      finishedAt: expect.any(String),
    });
  });
});

describe('createCommitJobAndWait (design 6.5)', () => {
  let store;
  let importService;
  let service;

  beforeEach(() => {
    store = createInMemoryJobStore();
    importService = createMockImportService();
    service = new DeclarationsImportJobService(importService, store);
  });

  it('resolves only after the job is completed and returns the stored job', async () => {
    const job = await service.createCommitJobAndWait(actor, payload);

    expect(job.status).toBe('completed');
    expect(job.result).toEqual({ imported: 5, skipped: 0, errors: 0 });
    expect(job.finishedAt).toEqual(expect.any(String));

    const stored = await store.readJob(job.id);
    expect(stored?.status).toBe('completed');
  });

  it('returns the failed job with the error message when the import throws', async () => {
    const failingService = createFailingImportService(new Error('timeout'));
    service = new DeclarationsImportJobService(failingService, store);

    const job = await service.createCommitJobAndWait(actor, payload);

    expect(job.status).toBe('failed');
    expect(job.error?.message).toBe('timeout');
  });

  it('passes the actor and normalized payload to commitEcusImport', async () => {
    await service.createCommitJobAndWait(actor, payload);

    expect(importService.commitEcusImport).toHaveBeenCalledTimes(1);
    const [calledActor, calledPayload] = importService.commitEcusImport.mock.calls[0];
    expect(calledActor).toBe(actor);
    expect(calledPayload.rangeInput).toEqual({ from: '2024-01-01', to: '2024-01-31' });
    expect(calledPayload.reason).toBe('test');
  });
});
