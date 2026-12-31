import { useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject } from 'react';
import { backgroundOperationsStore } from '@/lib/backgroundOperationsStore';
import { toast } from '@/shared/toast';
import { ImportApiError } from '../importApiErrors';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { toFileImportPayloadRow } from '../importWorkspaceApi';
import type { ImportJob } from '../importWorkspaceTypes';
import { clearActiveImportJob, saveActiveImportJob } from './activeImportJobStorage';
import type { ImportUiError, ImportWizardEvent, ImportWizardState } from './importWizardMachine';
import { useImportJobPoller } from './useImportJobPoller';

/** Side-effect nhánh ghi (committing / done / failed / chạy nền) của wizard; tách khỏi useImportWizardEffects. */

export interface CommitEffectsDeps {
  api: Pick<ImportWorkspaceApi, 'commitFile' | 'commitEcus' | 'readJob'>;
  onCommitted: () => Promise<void>;
  announce: (message: string) => void;
}

/** Lỗi gọi API → `ImportUiError`; HTTP 409 không kèm code vẫn coi là `preview_stale`. */
export function toImportUiError(error: unknown, stage: ImportUiError['stage']): ImportUiError {
  if (error instanceof ImportApiError) {
    return {
      stage,
      status: error.status,
      code: error.code || (error.status === 409 ? 'preview_stale' : 'unknown'),
      message: error.message,
    };
  }
  return { stage, code: 'unknown', message: IMPORT_COPY.errors.unknown };
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

export function jobFailureError(job: ImportJob): ImportUiError {
  const code = job.error?.code ?? 'job_failed';
  const message =
    code === 'preview_stale'
      ? IMPORT_COPY.errors.previewStale
      : job.error?.message || IMPORT_COPY.errors.unknown;
  const failedStage = job.error?.stage;
  return failedStage ? { stage: 'commit', code, message, failedStage } : { stage: 'commit', code, message };
}

export function useImportWizardCommitEffects(
  state: ImportWizardState,
  dispatch: Dispatch<ImportWizardEvent>,
  stateRef: MutableRefObject<ImportWizardState>,
  deps: CommitEffectsDeps,
): void {
  const depsRef = useRef(deps);
  depsRef.current = deps;
  const bgIdRef = useRef<string | null>(null);
  const settledKeyRef = useRef<string | null>(null);

  const poller = useImportJobPoller({
    readJob: (jobId, signal) => depsRef.current.api.readJob(jobId, signal),
    onUpdate: (job) =>
      dispatch({
        type: 'JOB_UPDATED',
        job: { id: job.id, status: job.status, step: job.step, progress: job.progress, detail: job.detail },
      }),
    onTerminal: (job) => {
      clearActiveImportJob();
      if (job.status === 'completed' && job.result) {
        dispatch({ type: 'COMMIT_SUCCEEDED', result: job.result });
      } else {
        dispatch({
          type: 'COMMIT_FAILED',
          error: job.status === 'completed'
            ? { stage: 'commit', code: 'result_missing', message: IMPORT_COPY.errors.unknown }
            : jobFailureError(job),
        });
      }
    },
    onGiveUp: (error) => dispatch({ type: 'COMMIT_FAILED', error }),
  });

  // committing: ghi file / tạo job ECUS / poll job
  useEffect(() => {
    if (state.status !== 'committing') return undefined;
    const s = stateRef.current;
    const { requestId } = s;
    const controller = new AbortController();
    const { signal } = controller;
    const reason = s.options.reason.trim() || undefined;
    const previewHash = s.preview?.previewHash ?? '';

    if (s.source === 'file' && s.file) {
      const body = {
        rows: s.file.rows.map(toFileImportPayloadRow),
        fileName: s.file.fileName,
        reason,
        previewHash,
        autoAssignStaff: s.options.autoAssignStaff,
        restoreDeleted: s.options.restoreDeleted,
      };
      depsRef.current.api.commitFile(body, signal).then(
        (result) => {
          if (!signal.aborted) dispatch({ type: 'COMMIT_SUCCEEDED', result });
        },
        (error: unknown) => {
          if (signal.aborted || isAbortError(error)) return;
          dispatch({ type: 'COMMIT_FAILED', error: toImportUiError(error, 'commit') });
        },
      );
    } else if (s.source === 'ecus') {
      if (s.job) {
        poller.start(s.job.id, s.startedAt ?? Date.now());
      } else {
        const body = {
          from: s.ecus.from,
          to: s.ecus.to,
          includeTaxCodes: s.ecus.includeTaxCodes,
          previewHash,
          fetchedTotal: s.preview?.fetched,
          reason,
          async: true,
          restoreDeleted: s.options.restoreDeleted,
        };
        const startedAt = s.startedAt ?? Date.now();
        depsRef.current.api.commitEcus(body, signal).then(
          (job) => {
            if (signal.aborted) return;
            saveActiveImportJob({ jobId: job.id, source: 'ecus', startedAt, rowCount: s.preview?.fetched ?? 0 });
            dispatch({ type: 'COMMIT_JOB_CREATED', requestId, job: { id: job.id, status: job.status } });
            poller.start(job.id, startedAt);
          },
          (error: unknown) => {
            if (signal.aborted || isAbortError(error)) return;
            dispatch({ type: 'COMMIT_FAILED', error: toImportUiError(error, 'commit') });
          },
        );
      }
    }
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy lại khi vào trạng thái/yêu cầu mới; dữ liệu đọc từ stateRef
  }, [state.status, state.requestId]);

  // rời trạng thái committing → dừng poll
  const stopPoller = poller.stop;
  useEffect(() => {
    if (state.status !== 'committing') stopPoller();
  }, [state.status, stopPoller]);

  // RUN_IN_BACKGROUND / RESUME_JOB → đăng ký tác vụ nền
  const jobId = state.job?.id ?? null;
  useEffect(() => {
    if (!state.runInBackground || !jobId || bgIdRef.current === jobId) return;
    bgIdRef.current = jobId;
    backgroundOperationsStore.start({ id: jobId, kind: 'sync', label: IMPORT_COPY.background.label });
    toast.info(IMPORT_COPY.toast.runningInBackground, { prefix: false });
  }, [state.runInBackground, jobId]);

  // done
  useEffect(() => {
    if (state.status !== 'done') return;
    const key = `done:${state.requestId}:${state.startedAt}`;
    if (settledKeyRef.current === key) return;
    settledKeyRef.current = key;
    const result = stateRef.current.result;
    if (!result) return;
    void (async () => {
      try {
        await depsRef.current.onCommitted();
      } catch {
        // làm mới danh sách lỗi không được chặn thông báo kết quả
      }
      const vars = { imported: result.imported, updated: result.updated, skipped: Math.max(0, result.skipped - (result.pending ?? 0)) };
      const pendingInfo = result.pending ? ' ' + formatCopy(IMPORT_COPY.pending.count, { count: result.pending }) + '.' : '';
      depsRef.current.announce(formatCopy(IMPORT_COPY.result.announceDone, vars) + pendingInfo);
      toast.success(formatCopy(IMPORT_COPY.toast.importDone, vars) + pendingInfo, { prefix: false });
      if (bgIdRef.current) {
        backgroundOperationsStore.complete(bgIdRef.current, 'success');
        bgIdRef.current = null;
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  // failed
  useEffect(() => {
    if (state.status !== 'failed') return;
    const key = `failed:${state.requestId}:${state.startedAt}:${state.error?.code}`;
    if (settledKeyRef.current === key) return;
    settledKeyRef.current = key;
    const message = stateRef.current.error?.message ?? IMPORT_COPY.errors.unknown;
    depsRef.current.announce(formatCopy(IMPORT_COPY.result.announceFailed, { message }));
    if (bgIdRef.current) {
      toast.error(formatCopy(IMPORT_COPY.toast.importFailed, { message }), { prefix: false });
      backgroundOperationsStore.complete(bgIdRef.current, 'error');
      bgIdRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);
}
