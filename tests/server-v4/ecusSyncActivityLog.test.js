import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createSyncActivityLogEntry,
} from '../../server-v4/src/modules/declarations/ecusSyncActivityLog.ts';
import { DeclarationsImportJobService } from '../../server-v4/src/modules/declarations/declarationsImportJobService.ts';

// ---------------------------------------------------------------------------
// Unit tests for createSyncActivityLogEntry
// ---------------------------------------------------------------------------

describe('createSyncActivityLogEntry', () => {
  it('creates a valid entry with all required fields', () => {
    const entry = createSyncActivityLogEntry({
      operation: 'commit',
      outcome: 'success',
      rowCount: 42,
      durationMs: 5000,
      jobId: 'ecus-sync-job-abc',
    });

    expect(entry.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(entry.operation).toBe('commit');
    expect(entry.outcome).toBe('success');
    expect(entry.rowCount).toBe(42);
    expect(entry.durationMs).toBe(5000);
    expect(entry.jobId).toBe('ecus-sync-job-abc');
    expect(entry.errorMessage).toBeUndefined();
  });

  it('creates an error entry with errorMessage', () => {
    const entry = createSyncActivityLogEntry({
      operation: 'commit',
      outcome: 'error',
      rowCount: 0,
      durationMs: 1200,
      jobId: 'ecus-sync-job-xyz',
      errorMessage: 'Connection timed out',
    });

    expect(entry.outcome).toBe('error');
    expect(entry.errorMessage).toBe('Connection timed out');
    expect(entry.rowCount).toBe(0);
  });

  it('clamps negative rowCount and durationMs to 0', () => {
    const entry = createSyncActivityLogEntry({
      operation: 'preview',
      outcome: 'cancelled',
      rowCount: -10,
      durationMs: -500,
    });

    expect(entry.rowCount).toBe(0);
    expect(entry.durationMs).toBe(0);
  });

  it('rounds non-integer rowCount and durationMs', () => {
    const entry = createSyncActivityLogEntry({
      operation: 'commit',
      outcome: 'success',
      rowCount: 10.7,
      durationMs: 1234.5,
    });

    expect(entry.rowCount).toBe(11);
    expect(entry.durationMs).toBe(1235);
  });

  it('omits jobId and errorMessage when not provided', () => {
    const entry = createSyncActivityLogEntry({
      operation: 'preview',
      outcome: 'success',
      rowCount: 5,
      durationMs: 800,
    });

    expect(entry).not.toHaveProperty('jobId');
    expect(entry).not.toHaveProperty('errorMessage');
  });
});

// ---------------------------------------------------------------------------
// In-memory activity log store for integration tests
// ---------------------------------------------------------------------------

function createInMemoryActivityLogStore() {
  const entries = [];
  return {
    async appendEntry(entry) { entries.unshift(entry); while (entries.length > 100) entries.pop(); },
    async readEntries(limit = 100) { return entries.slice(0, limit); },
    _entries: entries,
  };
}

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

function createMockImportService(result = { imported: 15, skipped: 2, errors: 0 }) {
  return {
    commitEcusImport: vi.fn().mockResolvedValue(result),
  };
}

function createFailingImportService(error) {
  return {
    commitEcusImport: vi.fn().mockRejectedValue(error),
  };
}

const actor = { username: 'operator-1', permissions: { syncManage: true } };
const payload = {
  rawRows: [{ so_tk: '9999' }],
  rangeInput: { from: '2024-06-01', to: '2024-06-30' },
  reason: 'scheduled',
  includeTaxCodes: [],
  excludeTaxCodes: [],
};

// ---------------------------------------------------------------------------
// Integration: DeclarationsImportJobService logs activity on commit completion
// ---------------------------------------------------------------------------

describe('DeclarationsImportJobService activity logging', () => {
  let jobStore;
  let activityLogStore;

  beforeEach(() => {
    jobStore = createInMemoryJobStore();
    activityLogStore = createInMemoryActivityLogStore();
  });

  it('logs a success entry after commit completes successfully', async () => {
    const importService = createMockImportService({ imported: 15, skipped: 2, errors: 0 });
    const service = new DeclarationsImportJobService(importService, jobStore, activityLogStore);

    const job = await service.createCommitJob(actor, payload);

    await vi.waitFor(async () => {
      const current = await jobStore.readJob(job.id);
      expect(current?.status).toBe('completed');
    }, { timeout: 3000 });

    const entries = await activityLogStore.readEntries();
    expect(entries.length).toBe(1);

    const entry = entries[0];
    expect(entry.operation).toBe('commit');
    expect(entry.outcome).toBe('success');
    expect(entry.rowCount).toBe(15);
    expect(entry.durationMs).toBeGreaterThanOrEqual(0);
    expect(entry.jobId).toBe(job.id);
    expect(entry.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(entry.errorMessage).toBeUndefined();
  });

  it('logs an error entry after commit fails', async () => {
    const sqlError = new Error('Connection timed out');
    sqlError.code = 'ETIMEOUT';
    const importService = createFailingImportService(sqlError);
    const service = new DeclarationsImportJobService(importService, jobStore, activityLogStore);

    const job = await service.createCommitJob(actor, payload);

    await vi.waitFor(async () => {
      const current = await jobStore.readJob(job.id);
      expect(current?.status).toBe('failed');
    }, { timeout: 3000 });

    const entries = await activityLogStore.readEntries();
    expect(entries.length).toBe(1);

    const entry = entries[0];
    expect(entry.operation).toBe('commit');
    expect(entry.outcome).toBe('error');
    expect(entry.rowCount).toBe(0);
    expect(entry.durationMs).toBeGreaterThanOrEqual(0);
    expect(entry.jobId).toBe(job.id);
    expect(entry.errorMessage).toBe('Connection timed out');
  });

  it('does not fail the job if activity log store throws', async () => {
    const importService = createMockImportService({ imported: 3, skipped: 0, errors: 0 });
    const brokenLogStore = {
      async appendEntry() { throw new Error('Disk full'); },
      async readEntries() { return []; },
    };
    const service = new DeclarationsImportJobService(importService, jobStore, brokenLogStore);

    const job = await service.createCommitJob(actor, payload);

    await vi.waitFor(async () => {
      const current = await jobStore.readJob(job.id);
      expect(current?.status).toBe('completed');
    }, { timeout: 3000 });

    // Job still completes despite logging failure
    const finalJob = await jobStore.readJob(job.id);
    expect(finalJob.status).toBe('completed');
    expect(finalJob.result.imported).toBe(3);
  });

  it('does not log anything if no activity log store is provided', async () => {
    const importService = createMockImportService();
    const service = new DeclarationsImportJobService(importService, jobStore);

    const job = await service.createCommitJob(actor, payload);

    await vi.waitFor(async () => {
      const current = await jobStore.readJob(job.id);
      expect(current?.status).toBe('completed');
    }, { timeout: 3000 });

    // No crash, job completes normally
    const finalJob = await jobStore.readJob(job.id);
    expect(finalJob.status).toBe('completed');
  });
});
