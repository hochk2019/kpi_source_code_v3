import { officialEcus } from './fixtures/officialEcus.ts';
import { describe, expect, it, vi } from 'vitest';

import { DeclarationsImportJobService } from '../../server-v4/src/modules/declarations/declarationsImportJobService.ts';
import {
  DeclarationsImportService,
  type ImportStageEvent,
} from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { mapImportedDeclaration } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { ImportSnapshotCache } from '../../server-v4/src/modules/declarations/declarationsImportSnapshotCache.ts';
import { PostgresDeclarationsStore } from '../../server-v4/src/modules/declarations/postgresDeclarationsStore.ts';

const ACTOR = { username: 'prog-user', permissions: { syncManage: true } };
const range = { from: '2026-01-01', to: '2026-01-31' };

function makeRawRows(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    so_tk: `10865541${String(500 + index).padStart(3, '0')}`,
    phan_luong: 'Xanh', ngay_dang_ky: '2026-01-10',
    loai_hinh: 'A11',
    mst: '0100000001',
    cong_ty: 'Công ty',
    muc_hang: 1,
    license_count: 0,
    license_codes: '',
    co_count_num: 0,
    ma_hq: '03',
    ten_hq: 'HQ',
  }));
}

function buildService(entryCount: number, storeOverrides: Record<string, unknown> = {}) {
  const rawRows = makeRawRows(entryCount);
  let fetchCalls = 0;
  const runner = {
    ...officialEcus('2026-01-10', '0100000001'),
    fetch: vi.fn(async (r) => {
      fetchCalls += 1;
      return { rawRows, fetched: rawRows.length, limited: false, range: r };
    }),
    fetchInventory: vi.fn(async () => []),
    fetchOperators: vi.fn(async () => []),
  };
  const progressCalls: Array<[number, number]> = [];
  const store = {
    readEcusSyncConfig: vi.fn(async () => null),
    commitImportedDeclarations: vi.fn(async (input) => {
      if (storeOverrides.commitImportedDeclarations) {
        return storeOverrides.commitImportedDeclarations(input);
      }
      const entries = input.entries ?? [];
      let written = 0;
      const total = entries.length;
      for (const _entry of entries) {
        written += 1;
        if (written === total || (written % 25 === 0 && written !== total)) {
          try {
            input.onProgress?.(written, total);
          } catch {
            /* mirror store contract */
          }
        }
      }
    }),
    ...storeOverrides,
  };
  const repository = {
    listDeclarationsByKeys: vi.fn(async () => []),
    listDeclarations: vi.fn(async () => []),
    coerceDeclarationRecord: (row: unknown) => row,
  };
  const stageLog: ImportStageEvent[] = [];
  const importService = new DeclarationsImportService(
    repository,
    store,
    runner,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    new ImportSnapshotCache(),
  );
  const wrappedCommit = async (...args: Parameters<typeof importService.commitEcusImport>) => {
    const hooks = args[2];
    return importService.commitEcusImport(args[0], args[1], {
      onStage: (event) => {
        stageLog.push({ ...event });
        hooks?.onStage?.(event);
      },
    });
  };
  return {
    importService,
    wrappedCommit,
    store,
    runner,
    stageLog,
    progressCalls,
    rawRows,
    getFetchCalls: () => fetchCalls,
  };
}

function createJobStore() {
  const jobs = new Map<string, unknown>();
  return {
    async writeJob(job: { id: string }) {
      jobs.set(job.id, structuredClone(job));
    },
    async readJob(id: string) {
      return jobs.get(id) ?? null;
    },
    async listJobs(limit = 50) {
      return [...jobs.values()].slice(0, limit);
    },
    _snapshots: [] as Array<{ step?: string; progress?: number }>,
    recordWrite(job: { step?: string; progress?: number }) {
      this._snapshots.push({ step: job.step, progress: job.progress });
    },
  };
}

function formatStages(log: ImportStageEvent[]) {
  return log.map((event) => {
    if (event.stage === 'writing') {
      return `writing(${event.written}/${event.total})`;
    }
    if (event.stage === 'planning') {
      return `planning${event.fromSnapshot ? ':snapshot' : ''}`;
    }
    return event.stage;
  });
}

describe('commit progress (S3)', () => {
function createProgressFakePool() {
  return {
    query: async () => ({ rows: [], rowCount: 1 }),
    connect: async () => ({
      query: async () => ({ rows: [], rowCount: 1 }),
      release: () => {},
    }),
  };
}

  it('1 — store giả 60 entry: onProgress [25,60] [50,60] [60,60]', async () => {
    const store = new PostgresDeclarationsStore(createProgressFakePool() as never);
    const calls: Array<[number, number]> = [];
    await store.commitImportedDeclarations({
      entries: makeRawRows(60).map((row, index) => ({
        kind: 'insert' as const,
        key: `k-${index}`,
        current: null,
        nextRecord: mapImportedDeclaration(row) as Record<string, unknown>,
        changedFields: [],
      })),
      actor: 'a',
      reason: 'r',
      runAt: new Date().toISOString(),
      range,
      onProgress: (w, t) => calls.push([w, t]),
    });
    expect(calls).toEqual([
      [25, 60],
      [50, 60],
      [60, 60],
    ]);
  });

  it('2 — store giả 50 entry', async () => {
    const store = new PostgresDeclarationsStore(createProgressFakePool() as never);
    const calls: Array<[number, number]> = [];
    await store.commitImportedDeclarations({
      entries: makeRawRows(50).map((row, index) => ({
        kind: 'insert' as const,
        key: `k-${index}`,
        current: null,
        nextRecord: mapImportedDeclaration(row) as Record<string, unknown>,
        changedFields: [],
      })),
      actor: 'a',
      reason: 'r',
      runAt: new Date().toISOString(),
      range,
      onProgress: (w, t) => calls.push([w, t]),
    });
    expect(calls).toEqual([
      [25, 50],
      [50, 50],
    ]);
  });

  it('3 — commit từ runner 60 entry: chuỗi stage', async () => {
    const { wrappedCommit, stageLog } = buildService(60);
    await wrappedCommit(ACTOR, { rangeInput: range });
    expect(formatStages(stageLog)).toEqual([
      'querying',
      'planning',
      'writing(0/60)',
      'writing(25/60)',
      'writing(50/60)',
      'writing(60/60)',
      'finalizing',
    ]);
  });

  it('4 — commit dùng ảnh chụp: không querying, planning.fromSnapshot', async () => {
    const { importService, wrappedCommit, stageLog, rawRows } = buildService(3);
    const preview = await importService.previewEcusImport(ACTOR, { rangeInput: range });
    stageLog.length = 0;
    await wrappedCommit(ACTOR, { rangeInput: range, previewHash: preview.previewHash });
    expect(stageLog.some((e) => e.stage === 'querying')).toBe(false);
    expect(stageLog.find((e) => e.stage === 'planning')?.fromSnapshot).toBe(true);
    void rawRows;
  });

  it('5 — job đồng hồ đứng, 60 entry', async () => {
    const jobStore = createJobStore();
    let nowMs = 10_000;
    const { importService } = buildService(60);
    const jobService = new DeclarationsImportJobService(importService, jobStore, undefined, {
      now: () => nowMs,
    });
    const originalWrite = jobStore.writeJob.bind(jobStore);
    jobStore.writeJob = async (job) => {
      if (job.step) {
        jobStore.recordWrite(job);
      }
      return originalWrite(job);
    };

    const job = await jobService.createCommitJobAndWait(ACTOR, { rangeInput: range, reason: 't' });
    expect(job.status).toBe('completed');
    expect(jobStore._snapshots.map((s) => [s.step, s.progress])).toEqual([
      ['connecting', 0],
      ['querying', 0.05],
      ['planning', 0.2],
      ['writing', 0.2],
      ['writing', 0.9],
      ['finalizing', 0.92],
      ['completed', 1],
    ]);
  });

  it('6 — job mỗi sự kiện +1000 ms', async () => {
    let nowMs = 0;
    const jobStore = createJobStore();
    const { importService } = buildService(60);
    const jobService = new DeclarationsImportJobService(importService, jobStore, undefined, {
      now: () => nowMs,
    });
    const originalCommit = importService.commitEcusImport.bind(importService);
    importService.commitEcusImport = async (actor, payload, hooks) => {
      const wrap = (event: ImportStageEvent) => {
        nowMs += 1000;
        hooks?.onStage?.(event);
      };
      return originalCommit(actor, payload, { onStage: wrap });
    };
    const originalWrite = jobStore.writeJob.bind(jobStore);
    jobStore.writeJob = async (job) => {
      if (job.step) {
        jobStore.recordWrite(job);
      }
      return originalWrite(job);
    };

    await jobService.createCommitJobAndWait(ACTOR, { rangeInput: range, reason: 't' });
    const progresses = jobStore._snapshots.filter((s) => s.step === 'writing').map((s) => s.progress);
    expect(progresses).toContain(0.49);
    expect(progresses).toContain(0.78);
  });

  it('7 — readJob giữa chừng có detail', async () => {
    const jobStore = createJobStore();
    let releaseCommit: (() => void) | undefined;
    const block = new Promise<void>((resolve) => {
      releaseCommit = resolve;
    });
    const { importService } = buildService(60);
    importService.commitEcusImport = vi.fn(async (_actor, _payload, hooks) => {
      hooks?.onStage?.({ stage: 'querying' });
      hooks?.onStage?.({ stage: 'planning', fetched: 60 });
      hooks?.onStage?.({ stage: 'writing', written: 0, total: 60 });
      hooks?.onStage?.({ stage: 'writing', written: 25, total: 60 });
      await block;
      return {
        fetched: 60,
        imported: 60,
        updated: 0,
        skipped: 0,
        reviewLocked: 0,
        runAt: new Date().toISOString(),
        actor: 'prog-user',
        reason: 'manual',
        range,
        mstRegistration: { added: 0, failed: false },
        usedPreviewSnapshot: false,
      };
    });
    const jobService = new DeclarationsImportJobService(importService, jobStore);
    const job = await jobService.createCommitJob(ACTOR, { rangeInput: range });
    await vi.waitFor(async () => {
      const current = await jobService.readJob(ACTOR, job.id);
      expect(current?.detail).toEqual({ stage: 'writing', written: 25, total: 60 });
    });
    releaseCommit?.();
    await vi.waitFor(async () => {
      const current = await jobService.readJob(ACTOR, job.id);
      expect(current?.status).toBe('completed');
    });
  });

  it('8 — store lỗi khi ghi', async () => {
    const jobStore = createJobStore();
    const { importService, store } = buildService(10);
    store.commitImportedDeclarations.mockImplementation(async () => {
      throw new Error('write fail');
    });
    const jobService = new DeclarationsImportJobService(importService, jobStore);
    const job = await jobService.createCommitJobAndWait(ACTOR, { rangeInput: range });
    expect(job.status).toBe('failed');
    expect(job.error?.stage).toBe('writing');
    expect(job.result).toBeNull();
    const after = await jobService.readJob(ACTOR, job.id);
    expect(after?.detail).toBeUndefined();
  });

  it('9 — onStage ném lỗi vẫn commit thành công', async () => {
    const { importService } = buildService(5);
    await expect(
      importService.commitEcusImport(ACTOR, { rangeInput: range }, { onStage: () => { throw new Error('boom'); } }),
    ).resolves.toMatchObject({ imported: 5 });
  });

  it('10 — onStage bất đồng bộ bị từ chối trong lúc ghi vẫn commit thành công', async () => {
    const { importService } = buildService(60);
    await expect(
      importService.commitEcusImport(ACTOR, { rangeInput: range }, {
        onStage: (event) =>
          event.stage === 'writing' && (event.written ?? 0) > 0
            ? Promise.reject(new Error('job store down'))
            : undefined,
      }),
    ).resolves.toMatchObject({ imported: 60 });
  });

  it('11 — store lỗi: chờ hook tiến trình đang dở xong rồi mới báo lỗi (không để ghi tiến trình đè trạng thái failed)', async () => {
    const { importService, store } = buildService(60);
    let settled = false;
    store.commitImportedDeclarations.mockImplementation(async (input) => {
      input.onProgress?.(25, 60);
      throw new Error('write fail');
    });
    await expect(
      importService.commitEcusImport(ACTOR, { rangeInput: range }, {
        onStage: (event) =>
          event.stage === 'writing' && event.written === 25
            ? new Promise<void>((resolve) => {
                setTimeout(() => {
                  settled = true;
                  resolve();
                }, 30);
              })
            : undefined,
      }),
    ).rejects.toThrow('write fail');
    expect(settled).toBe(true);
  });
});
