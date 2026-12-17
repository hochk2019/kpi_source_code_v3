import { randomUUID } from 'node:crypto';

import type { DeclarationActor } from './declarationsStore.js';
import type {
  DeclarationsImportCommitRequest,
  DeclarationsImportCommitResponse,
  DeclarationsImportService,
  ImportStageEvent,
} from './declarationsImportService.js';
import type { DeclarationsImportJobStore, StoredImportJob } from './declarationsImportJobStore.js';
import { DeclarationsHttpError } from './declarationsService.js';
import { createSyncActivityLogEntry, type SyncActivityLogStore } from './ecusSyncActivityLog.js';

const MAX_TRACKED_JOBS = 50;
const STALE_JOB_TIMEOUT_MS = 15 * 60 * 1000;
const STALE_JOB_MESSAGE =
  'Job đồng bộ ECUS không cập nhật trạng thái quá 15 phút nên đã bị đánh dấu thất bại. Vui lòng chạy lại đồng bộ.';

export type DeclarationsImportJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export type DeclarationsImportJobRecord = {
  id: string;
  source: 'ecus' | 'file';
  fileName: string | null;
  rowCount: number | null;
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
    stage?: string;
  } | null;
  detail?: ImportStageEvent;
};

export type ListJobsStatusFilter = 'all' | 'active' | 'completed' | 'failed';

export type ListJobsForActorFilters = {
  limit?: number;
  source?: 'all' | 'ecus' | 'file';
  status?: ListJobsStatusFilter;
};

export type ListJobsForActorResult = {
  scope: 'all' | 'own';
  total: number;
  jobs: DeclarationsImportJobRecord[];
};

export type RecordFileImportJobInput = {
  /** Omit to create a new job; pass an existing id to update it. */
  id?: string;
  status?: DeclarationsImportJobStatus;
  fileName?: string | null;
  rowCount?: number | null;
  actor?: string;
  reason?: string;
  ownerUsername?: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  result?: DeclarationsImportCommitResponse | null;
  error?: DeclarationsImportJobRecord['error'];
  commitPayload?: Record<string, unknown> | null;
};

const LIST_FOR_ACTOR_FETCH_LIMIT = 200;

function buildCommitJobRecord(
  actor: DeclarationActor,
  normalizedPayload: ReturnType<typeof normalizeCommitPayload>,
): StoredImportJob {
  const now = new Date().toISOString();
  const normalizedRange = {
    from: normalizedPayload.rangeInput?.from ?? '',
    to: normalizedPayload.rangeInput?.to ?? '',
  };
  return {
    id: `ecus-sync-job-${randomUUID()}`,
    source: 'ecus',
    fileName: null,
    rowCount: null,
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
}

export class DeclarationsImportJobService {
  private readonly now: () => number;
  private readonly liveJobDetails = new Map<string, ImportStageEvent>();
  private readonly lastWritingPersistMs = new Map<string, number>();

  constructor(
    private readonly importService: DeclarationsImportService,
    private readonly store?: DeclarationsImportJobStore,
    private readonly activityLogStore?: SyncActivityLogStore,
    options?: { now?: () => number },
  ) {
    this.now = options?.now ?? Date.now;
  }

  async createCommitJob(
    actor: DeclarationActor,
    payload: DeclarationsImportCommitRequest,
  ): Promise<DeclarationsImportJobRecord> {
    const normalizedPayload = normalizeCommitPayload(payload);
    const job = buildCommitJobRecord(actor, normalizedPayload);

    await this.writeJob(job);
    void this.runCommitJob(job.id, actor, normalizedPayload);
    return toPublicJob(job);
  }

  /**
   * Thân của createCommitJob nhưng chờ runCommitJob chạy xong rồi đọc lại job đã lưu
   * (design 6.5 — bộ đồng bộ tự động cần biết kết quả ngay trong cùng lượt).
   */
  async createCommitJobAndWait(
    actor: DeclarationActor,
    payload: DeclarationsImportCommitRequest,
  ): Promise<DeclarationsImportJobRecord> {
    const normalizedPayload = normalizeCommitPayload(payload);
    const job = buildCommitJobRecord(actor, normalizedPayload);

    await this.writeJob(job);
    await this.runCommitJob(job.id, actor, normalizedPayload);
    const stored = await this.store?.readJob(job.id);
    return toPublicJob(stored ?? job);
  }

  async readJob(actor: DeclarationActor, jobId: string): Promise<DeclarationsImportJobRecord | null> {
    if (!actor.permissions?.syncManage) {
      return null;
    }

    const job = await this.store?.readJob(jobId);
    if (!job) {
      return null;
    }

    return this.attachLiveDetail(toPublicJob(await this.expireStaleJob(job)));
  }

  async listJobs(actor: DeclarationActor): Promise<DeclarationsImportJobRecord[]> {
    if (!actor.permissions?.syncManage) {
      return [];
    }

    const jobs = await this.store?.listJobs(MAX_TRACKED_JOBS);
    if (!jobs) {
      return [];
    }

    const current = await Promise.all(jobs.map((job) => this.expireStaleJob(job)));
    return current.map((job) => this.attachLiveDetail(toPublicJob(job)));
  }

  /** Creates or updates a file-import job record. No store → no-op. */
  async recordFileImportJob(input: RecordFileImportJobInput): Promise<DeclarationsImportJobRecord | null> {
    if (!this.store) {
      return null;
    }

    const now = new Date().toISOString();
    const existing = input.id ? await this.store.readJob(input.id) : null;
    const status = input.status ?? existing?.status ?? 'running';
    const job: StoredImportJob = {
      id: input.id ?? existing?.id ?? `file-import-job-${randomUUID()}`,
      source: 'file',
      fileName: input.fileName ?? existing?.fileName ?? null,
      rowCount: input.rowCount ?? existing?.rowCount ?? null,
      status,
      actor: input.actor ?? existing?.actor ?? '',
      reason: input.reason ?? existing?.reason ?? '',
      from: '',
      to: '',
      includeTaxCodes: [],
      excludeTaxCodes: [],
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      startedAt: input.startedAt ?? existing?.startedAt ?? now,
      finishedAt:
        input.finishedAt !== undefined
          ? input.finishedAt
          : (existing?.finishedAt ?? (status === 'completed' || status === 'failed' ? now : null)),
      result: input.result !== undefined ? input.result : (existing?.result ?? null),
      error: input.error !== undefined ? input.error : (existing?.error ?? null),
      ownerUsername: input.ownerUsername ?? existing?.ownerUsername ?? '',
      commitPayload: input.commitPayload ?? existing?.commitPayload ?? null,
    };

    await this.writeJob(job);
    return toPublicJob(job);
  }

  async listJobsForActor(
    actor: DeclarationActor,
    filters: ListJobsForActorFilters = {},
  ): Promise<ListJobsForActorResult> {
    const { limit = 50, source = 'all', status = 'all' } = filters;
    const scope = resolveJobScope(actor);

    const jobs = await this.store?.listJobs(LIST_FOR_ACTOR_FETCH_LIMIT);
    if (!jobs) {
      return { scope, total: 0, jobs: [] };
    }

    const current = await Promise.all(jobs.map((job) => this.expireStaleJob(job)));
    const filtered = current
      .filter((job) => scope === 'all' || (job.source === 'file' && job.ownerUsername === actor.username))
      .filter((job) => source === 'all' || job.source === source)
      .filter((job) => matchesStatusFilter(job.status, status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { scope, total: filtered.length, jobs: filtered.slice(0, limit).map(toListJob) };
  }

  /**
   * Chi tiết một job (kể cả `result.updates`) theo cùng phạm vi quyền với listJobsForActor:
   * syncManage thấy mọi job; importUpload chỉ job file của mình. Ngoài phạm vi → null (404).
   */
  async readJobForActor(actor: DeclarationActor, jobId: string): Promise<DeclarationsImportJobRecord | null> {
    const scope = resolveJobScope(actor);
    const job = await this.store?.readJob(jobId);
    if (!job) {
      return null;
    }
    if (scope === 'own' && !(job.source === 'file' && job.ownerUsername === actor.username)) {
      return null;
    }
    return this.attachLiveDetail(toPublicJob(await this.expireStaleJob(job)));
  }

  /**
   * Runs detached (`void`) from createCommitJob, so it must never reject:
   * every failure, including store errors on the first write, ends in failJob.
   */
  private async runCommitJob(
    jobId: string,
    actor: DeclarationActor,
    payload: DeclarationsImportCommitRequest,
  ): Promise<void> {
    try {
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

      const result = await this.importService.commitEcusImport(actor, payload, {
        onStage: (event) => this.handleImportStageEvent(jobId, event),
      });

      const current = await this.store?.readJob(jobId);
      if (!current) {
        return;
      }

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
      this.clearLiveJob(jobId);

      // Log sync activity on success
      await this.logActivity(jobId, 'commit', 'success', result);
    } catch (error) {
      await this.failJob(jobId, error);
    }
  }

  private async failJob(jobId: string, error: unknown): Promise<void> {
    const details = (error ?? {}) as { code?: string; number?: number };
    const lastStage = this.liveJobDetails.get(jobId)?.stage;
    const errorInfo = {
      message: error instanceof Error ? error.message : 'Không thể đồng bộ ECUS',
      code: details.code,
      number: details.number,
      stage: lastStage,
    };

    try {
      const current = await this.store?.readJob(jobId);
      if (!current) {
        return;
      }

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
    } catch (writeError) {
      console.error(`[declarations-import-job] Không thể ghi trạng thái failed cho job ${jobId}:`, writeError);
      return;
    }

    // Log sync activity on failure
    await this.logActivityFailure(jobId, 'commit', errorInfo.message);
    this.clearLiveJob(jobId);
  }

  /**
   * A queued/running job whose updatedAt is older than STALE_JOB_TIMEOUT_MS is
   * treated as abandoned (e.g. process restart): persisted and returned as failed.
   */
  private async expireStaleJob(job: StoredImportJob): Promise<StoredImportJob> {
    if (job.status !== 'queued' && job.status !== 'running') {
      return job;
    }

    const updatedAtMs = Date.parse(job.updatedAt);
    const nowMs = Date.now();
    if (Number.isNaN(updatedAtMs) || nowMs - updatedAtMs <= STALE_JOB_TIMEOUT_MS) {
      return job;
    }

    const now = new Date(nowMs).toISOString();
    const failed: StoredImportJob = {
      ...job,
      status: 'failed',
      step: 'failed',
      progress: job.progress ?? 0,
      result: null,
      error: { message: STALE_JOB_MESSAGE, code: 'job_stale' },
      finishedAt: now,
      updatedAt: now,
    };

    try {
      await this.writeJob(failed);
    } catch (writeError) {
      console.error(`[declarations-import-job] Không thể lưu trạng thái job_stale cho job ${job.id}:`, writeError);
    }
    return failed;
  }

  private async handleImportStageEvent(jobId: string, event: ImportStageEvent): Promise<void> {
    this.liveJobDetails.set(jobId, event);
    const mapped = mapImportStageToJobProgress(event);
    if (!mapped) {
      return;
    }

    const { step, progress } = mapped;
    if (step === 'writing') {
      const written = event.written ?? 0;
      const total = event.total ?? 0;
      const isFinal = total > 0 && written === total;
      const lastMs = this.lastWritingPersistMs.get(jobId) ?? 0;
      const nowMs = this.now();
      if (!isFinal && nowMs - lastMs < 1000) {
        return;
      }
      this.lastWritingPersistMs.set(jobId, nowMs);
    }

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

  private attachLiveDetail(job: DeclarationsImportJobRecord): DeclarationsImportJobRecord {
    if (job.status !== 'running' && job.status !== 'queued') {
      return job;
    }
    const detail = this.liveJobDetails.get(job.id);
    return detail ? { ...job, detail } : job;
  }

  private clearLiveJob(jobId: string): void {
    this.liveJobDetails.delete(jobId);
    this.lastWritingPersistMs.delete(jobId);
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

function mapImportStageToJobProgress(
  event: ImportStageEvent,
): { step: string; progress: number } | null {
  if (event.stage === 'querying') {
    return { step: 'querying', progress: 0.05 };
  }
  if (event.stage === 'planning') {
    return { step: 'planning', progress: 0.2 };
  }
  if (event.stage === 'writing') {
    const written = event.written ?? 0;
    const total = event.total ?? 0;
    if (total <= 0) {
      return { step: 'writing', progress: 0.9 };
    }
    const fraction = written / total;
    return { step: 'writing', progress: Math.round((0.2 + 0.7 * fraction) * 100) / 100 };
  }
  if (event.stage === 'finalizing') {
    return { step: 'finalizing', progress: 0.92 };
  }
  return null;
}

function resolveJobScope(actor: DeclarationActor): 'all' | 'own' {
  if (actor.permissions?.syncManage) {
    return 'all';
  }
  if (actor.permissions?.importUpload) {
    return 'own';
  }
  throw new DeclarationsHttpError(403, 'forbidden', 'Bạn không có quyền xem lịch sử nhập liệu.');
}

function matchesStatusFilter(status: DeclarationsImportJobStatus, filter: ListJobsStatusFilter): boolean {
  if (filter === 'all') {
    return true;
  }
  if (filter === 'active') {
    return status === 'queued' || status === 'running';
  }
  return status === filter;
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
    restoreDeleted: payload.restoreDeleted,
  };
}

/** Bản nhẹ cho danh sách: bỏ `result.updates`, giữ `updatesCount`. */
function toListJob(job: StoredImportJob): DeclarationsImportJobRecord {
  const publicJob = toPublicJob(job);
  if (!publicJob.result || !('updates' in publicJob.result)) {
    return publicJob;
  }
  const { updates, ...result } = publicJob.result;
  return {
    ...publicJob,
    result: { ...result, updatesCount: result.updatesCount ?? (Array.isArray(updates) ? updates.length : 0) },
  };
}

function toPublicJob(job: StoredImportJob): DeclarationsImportJobRecord {
  return {
    id: job.id,
    source: job.source ?? 'ecus',
    fileName: job.fileName,
    rowCount: job.rowCount,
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
