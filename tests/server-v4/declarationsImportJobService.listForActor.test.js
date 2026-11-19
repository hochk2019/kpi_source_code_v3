import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { DeclarationsImportJobService } from '../../server-v4/src/modules/declarations/declarationsImportJobService.ts';

function createStore(initial = []) {
  const jobs = new Map(initial.map((job) => [job.id, structuredClone(job)]));
  return {
    async writeJob(job) { jobs.set(job.id, structuredClone(job)); },
    async readJob(id) { return jobs.has(id) ? structuredClone(jobs.get(id)) : null; },
    async listJobs(limit = 50) { return [...jobs.values()].slice(0, limit).map((job) => structuredClone(job)); },
    async deleteJob(id) { jobs.delete(id); },
  };
}

function minutesAgo(minutes) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

function job(overrides = {}) {
  const ts = overrides.createdAt ?? minutesAgo(1);
  return {
    id: 'j',
    source: 'ecus',
    fileName: null,
    rowCount: null,
    status: 'completed',
    actor: 'admin',
    reason: 'manual',
    from: '',
    to: '',
    includeTaxCodes: [],
    excludeTaxCodes: [],
    createdAt: ts,
    updatedAt: ts,
    startedAt: null,
    finishedAt: null,
    result: null,
    error: null,
    ownerUsername: 'admin',
    commitPayload: null,
    ...overrides,
  };
}

const admin = { username: 'admin', permissions: { syncManage: true } };
const uploader = { username: 'lan.tt', permissions: { importUpload: true } };

function build(jobs) {
  const store = createStore(jobs);
  return { store, service: new DeclarationsImportJobService({}, store) };
}

describe('DeclarationsImportJobService.listJobsForActor', () => {
  const fixtures = [
    job({ id: 'a', source: 'ecus', createdAt: minutesAgo(5) }),
    job({ id: 'b', source: 'file', ownerUsername: 'lan.tt', createdAt: minutesAgo(4), status: 'running', updatedAt: minutesAgo(4) }),
    job({ id: 'c', source: 'file', ownerUsername: 'other', createdAt: minutesAgo(3), status: 'failed' }),
    job({ id: 'd', source: 'file', ownerUsername: 'lan.tt', createdAt: minutesAgo(2) }),
  ];

  it('syncManage sees all jobs sorted by createdAt desc', async () => {
    const { service } = build(fixtures);
    const res = await service.listJobsForActor(admin);
    expect(res.scope).toBe('all');
    expect(res.total).toBe(4);
    expect(res.jobs.map((j) => j.id)).toEqual(['d', 'c', 'b', 'a']);
  });

  it('importUpload only sees own file jobs', async () => {
    const { service } = build(fixtures);
    const res = await service.listJobsForActor(uploader);
    expect(res.scope).toBe('own');
    expect(res.jobs.map((j) => j.id)).toEqual(['d', 'b']);
  });

  it('filters by source and active status', async () => {
    const { service } = build(fixtures);
    expect((await service.listJobsForActor(admin, { source: 'ecus' })).jobs.map((j) => j.id)).toEqual(['a']);
    expect((await service.listJobsForActor(admin, { status: 'active' })).jobs.map((j) => j.id)).toEqual(['b']);
    expect((await service.listJobsForActor(admin, { status: 'failed' })).jobs.map((j) => j.id)).toEqual(['c']);
  });

  it('applies limit but reports total before the cut', async () => {
    const { service } = build(fixtures);
    const res = await service.listJobsForActor(admin, { limit: 2 });
    expect(res.jobs).toHaveLength(2);
    expect(res.total).toBe(4);
  });

  it('marks stale running jobs failed with job_stale and persists it', async () => {
    const { service, store } = build([job({ id: 's', status: 'running', createdAt: minutesAgo(30), updatedAt: minutesAgo(30) })]);
    const res = await service.listJobsForActor(admin);
    expect(res.jobs[0].status).toBe('failed');
    expect(res.jobs[0].error.code).toBe('job_stale');
    expect((await store.readJob('s')).status).toBe('failed');
  });

  it('throws 403 without permission', async () => {
    const { service } = build(fixtures);
    await expect(service.listJobsForActor({ username: 'x', permissions: {} })).rejects.toMatchObject({
      statusCode: 403,
      code: 'forbidden',
    });
  });

  it('returns empty list without a store', async () => {
    const service = new DeclarationsImportJobService({});
    expect(await service.listJobsForActor(admin)).toEqual({ scope: 'all', total: 0, jobs: [] });
  });

  it('keeps legacy listJobs behavior', async () => {
    const { service } = build(fixtures);
    expect(await service.listJobs(uploader)).toEqual([]);
    expect(await service.listJobs(admin)).toHaveLength(4);
  });
});

describe('DeclarationsImportJobService.recordFileImportJob', () => {
  it('is a no-op without a store', async () => {
    const service = new DeclarationsImportJobService({});
    await expect(service.recordFileImportJob({ fileName: 'a.xlsx' })).resolves.toBeNull();
  });

  it('creates then updates a file job', async () => {
    const { service, store } = build([]);
    const created = await service.recordFileImportJob({
      status: 'running', fileName: 'a.xlsx', rowCount: 3, actor: 'lan.tt', reason: 'r', ownerUsername: 'lan.tt',
    });
    expect(created.id).toMatch(/^file-import-job-/);
    expect(created.source).toBe('file');
    expect(created.finishedAt).toBeNull();

    const done = await service.recordFileImportJob({ id: created.id, status: 'completed', result: { imported: 3 } });
    expect(done.createdAt).toBe(created.createdAt);
    expect(done.fileName).toBe('a.xlsx');
    expect(done.finishedAt).not.toBeNull();
    expect((await store.readJob(created.id)).ownerUsername).toBe('lan.tt');
  });
});

describe('DeclarationsImportJobService.listJobsForActor property', () => {
  /**
   * Property 9: Lịch sử theo phạm vi quyền
   * **Validates: Requirements 5.1, 5.4**
   */
  it('Property 9: history respects actor scope, ordering and limit', async () => {
    const jobArb = fc.record({
      source: fc.constantFrom('ecus', 'file'),
      owner: fc.constantFrom('lan.tt', 'other', 'admin'),
      status: fc.constantFrom('queued', 'running', 'completed', 'failed'),
      offset: fc.integer({ min: 0, max: 5000 }),
    });
    const actorArb = fc.constantFrom(
      { username: 'lan.tt', permissions: { importUpload: true } },
      { username: 'lan.tt', permissions: { syncManage: true } },
      { username: 'lan.tt', permissions: { importUpload: true, syncManage: true } },
    );

    await fc.assert(
      fc.asyncProperty(
        fc.array(jobArb, { maxLength: 40 }),
        actorArb,
        fc.integer({ min: 1, max: 60 }),
        async (specs, actor, limit) => {
          // Distinct createdAt per job (index-based) so ordering is unambiguous.
          const base = Date.now() - 10 * 60 * 1000;
          const jobs = specs.map((s, i) => job({
            id: `p-${i}`,
            source: s.source,
            ownerUsername: s.owner,
            status: s.status,
            createdAt: new Date(base - (s.offset * 100 + i) * 1000).toISOString(),
            updatedAt: new Date().toISOString(),
          }));
          const { service } = build(jobs);

          const res = await service.listJobsForActor(actor, { limit });

          const canSeeAll = actor.permissions.syncManage === true;
          const visible = jobs
            .filter((j) => canSeeAll || (j.source === 'file' && j.ownerUsername === actor.username))
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
          const expectedIds = visible.slice(0, limit).map((j) => j.id);

          expect(res.scope).toBe(canSeeAll ? 'all' : 'own');
          expect(res.jobs.length).toBeLessThanOrEqual(limit);
          expect(res.jobs.map((j) => j.id)).toEqual(expectedIds);
          const times = res.jobs.map((j) => Date.parse(j.createdAt));
          expect([...times].sort((a, b) => b - a)).toEqual(times);
        },
      ),
      { numRuns: 200 },
    );
  });
});