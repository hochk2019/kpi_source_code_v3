import { randomUUID } from 'node:crypto';

import type { DeclarationActor } from './declarationsStore.js';
import type {
  DeclarationsImportCommitRequest,
  DeclarationsImportCommitResponse,
  DeclarationsImportService,
} from './declarationsImportService.js';
import type { DeclarationsImportJobStore, StoredImportJob } from './declarationsImportJobStore.js';
import { createSyncActivityLogEntry, type SyncActivityLogStore } from './ecusSyncActivityLog.js';

const MAX_TRACKED_JOBS = 50;

export type DeclarationsImportJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export type DeclarationsImportJobRecord = {
  id: string;
  status: DeclarationsImportJobStatus;
  actor: string;
  reason: string;
  from: string;
  to: string;
  includeTaxCodes: string[];
  excludeTaxCodes: string[];
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  /** Current execution step, e.g. "connecting", "querying", "processing", "completed" */
  step?: string;
  /** Progress fraction in [0, 1] if available */
  progress?: number;
  result: DeclarationsImportCommitResponse | null;
  error: {
    message: string;
    code?: string;
    number?: number;
  } | null;
};

export class DeclarationsImportJobService {
  constructor(
    private readonly importService: DeclarationsImportService,
    private readonly store?: DeclarationsImportJobStore,
    private readonly activityLogStore?: SyncActivityLogStore,
  ) {}

  async createCommitJob(
    actor: DeclarationActor,
    payload: DeclarationsImportCommitRequest,
  ): Promise<DeclarationsImportJobRecord> {
    const now = new Date().toISOString();
    const normalizedPayload = normalizeCommitPayload(payload);
    const normalizedRange = {
      from: normalizedPayload.rangeInput?.from ?? '',
      to: normalizedPayload.rangeInput?.to ?? '',
    };
    const job: StoredImportJob = {
      id: `ecus-sync-job-${randomUUID()}`,
      status: 'queued',
      actor: actor.username || 'ecus-bridge-service',
      reason: normalizedPayload.reason ?? 'manual',
      from: normalizedRange.from,
      to: normalizedRange.to,
      includeTaxCodes: normalizedPayload.includeTaxCodes ?? [],
      excludeTaxCodes: normalizedPayload.excludeTaxCodes ?? [],
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      finishedAt: null,
      result: null,
      error: null,
      ownerUsername: actor.username || '',
      commitPayload: normalizedPayload as unknown as Record<string, unknown>,
    };

    await this.writeJob(job);
    void this.runCommitJob(job.id, actor, normalizedPayload);
    return toPublicJob(job);
  }

  async readJob(actor: DeclarationActor, jobId: string): Promise<DeclarationsImportJobRecord | null> {
    if (!actor.permissions?.syncManage) {
      return null;
    }

    const job = await this.store?.readJob(jobId);
    if (!job) {
      return null;
    }

    return toPublicJob(job);
  }

  async listJobs(actor: DeclarationActor): Promise<DeclarationsImportJobRecord[]> {
    if (!actor.permissions?.syncManage) {
      return [];
    }

    const jobs = await this.store?.listJobs(MAX_TRACKED_JOBS);
    if (!jobs) {
      return [];
    }

    return jobs.map(toPublicJob);
  }

  private async runCommitJob(
    jobId: string,
    actor: DeclarationActor,
    payload: DeclarationsImportCommitRequest,
  ): Promise<void> {
    const queued = await this.store?.readJob(jobId);
    if (!queued) {
      return;
    }

    // Step: connecting (progress 0)
    await this.writeJob({
      ...queued,
      status: 'running',
      step: 'connecting',
      progress: 0,
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      error: null,
    });

    try {
      // Step: querying (progress 0.3)
      await this.updateJobStep(jobId, 'querying', 0.3);

      const result = await this.importService.commitEcusImport(actor, payload);

      // Step: processing (progress 0.7)
      await this.updateJobStep(jobId, 'processing', 0.7);

      const current = await this.store?.readJob(jobId);
      if (!current) {
        return;
      }

      // Step: completed (progress 1.0)
      await this.writeJob({
        ...current,
        status: 'completed',
        step: 'completed',
        progress: 1.0,
        result,
        error: null,
        finishedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      // Log sync activity on success
      await this.logActivity(jobId, 'commit', 'success', result);
    } catch (error) {
      const current = await this.store?.readJob(jobId);
      if (!current) {
        return;
      }

      const errorInfo = {
        message: error instanceof Error ? error.message : 'Không thể đồng bộ ECUS',
        code: (error as { code?: string }).code,
        number: (error as { number?: number }).number,
      };

      await this.writeJob({
        ...current,
        status: 'failed',
        step: 'failed',
        progress: current.progress ?? 0,
        result: null,
        error: errorInfo,
        finishedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      // Log sync activity on failure
      await this.logActivityFailure(jobId, 'commit', errorInfo.message);
    }
  }

  private async updateJobStep(jobId: string, step: string, progress: number): Promise<void> {
    const current = await this.store?.readJob(jobId);
    if (!current) {
      return;
    }
    await this.writeJob({
      ...current,
      step,
      progress,
      updatedAt: new Date().toISOString(),
    });
  }

  private async writeJob(job: StoredImportJob): Promise<void> {
    await this.store?.writeJob(job);
  }

  private async logActivity(
    jobId: string,
    operation: 'preview' | 'commit',
    outcome: 'success' | 'error' | 'cancelled',
    result?: DeclarationsImportCommitResponse | null,
  ): Promise<void> {
    if (!this.activityLogStore) {
      return;
    }

    try {
      const job = await this.store?.readJob(jobId);
      const durationMs = computeDurationMs(job?.startedAt, job?.finishedAt);
      const rowCount = (result as Record<string, unknown> | null | undefined)?.imported;

      const entry = createSyncActivityLogEntry({
        operation,
        outcome,
        rowCount: typeof rowCount === 'number' ? rowCount : 0,
        durationMs,
        jobId,
      });

      await this.activityLogStore.appendEntry(entry);
    } catch {
      // Activity logging is best-effort; do not fail the job
    }
  }

  private async logActivityFailure(
    jobId: string,
    operation: 'preview' | 'commit',
    errorMessage: string,
  ): Promise<void> {
    if (!this.activityLogStore) {
      return;
    }

    try {
      const job = await this.store?.readJob(jobId);
      const durationMs = computeDurationMs(job?.startedAt, job?.finishedAt);

      const entry = createSyncActivityLogEntry({
        operation,
        outcome: 'error',
        rowCount: 0,
        durationMs,
        jobId,
        errorMessage,
      });

      await this.activityLogStore.appendEntry(entry);
    } catch {
      // Activity logging is best-effort; do not fail the job
    }
  }
}

function computeDurationMs(startedAt: string | null | undefined, finishedAt: string | null | undefined): number {
  if (!startedAt || !finishedAt) {
    return 0;
  }
  const start = Date.parse(startedAt);
  const end = Date.parse(finishedAt);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return 0;
  }
  return Math.max(0, end - start);
}

function normalizeCommitPayload(payload: DeclarationsImportCommitRequest): DeclarationsImportCommitRequest {
  return {
    ...payload,
    rawRows: Array.isArray(payload.rawRows) ? payload.rawRows : undefined,
    fetchedTotal:
      Number.isFinite(Number(payload.fetchedTotal)) && Number(payload.fetchedTotal) >= 0
        ? Number(payload.fetchedTotal)
        : undefined,
    actor: typeof payload.actor === 'string' ? payload.actor.trim() : undefined,
    reason: typeof payload.reason === 'string' ? payload.reason.trim() : undefined,
    rangeInput: {
      from: typeof payload.rangeInput?.from === 'string' ? payload.rangeInput.from : '',
      to: typeof payload.rangeInput?.to === 'string' ? payload.rangeInput.to : '',
    },
    includeTaxCodes: Array.isArray(payload.includeTaxCodes)
      ? payload.includeTaxCodes.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : undefined,
    excludeTaxCodes: Array.isArray(payload.excludeTaxCodes)
      ? payload.excludeTaxCodes.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : undefined,
  };
}

function toPublicJob(job: StoredImportJob): DeclarationsImportJobRecord {
  return {
    id: job.id,
    status: job.status,
    actor: job.actor,
    reason: job.reason,
    from: job.from,
    to: job.to,
    includeTaxCodes: [...job.includeTaxCodes],
    excludeTaxCodes: [...job.excludeTaxCodes],
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    step: job.step,
    progress: job.progress,
    result: job.result,
    error: job.error,
  };
}
