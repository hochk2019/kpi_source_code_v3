import { useCallback, useEffect, useRef, useState } from 'react';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import type { ImportJob } from '../importWorkspaceTypes';
import type { ImportUiError } from './importWizardMachine';

/** Poller job nhập liệu có giãn cách (design: importWizard/useImportJobPoller.ts). Chỉ dùng setTimeout nối tiếp. */

export const FIRST_POLL_DELAY_MS = 1000;
export const RETRY_DELAYS_MS = [2000, 4000, 8000] as const;
const FAST_WINDOW_MS = 30_000;
const MEDIUM_WINDOW_MS = 5 * 60_000;

export interface ImportJobPollerOptions {
  readJob: (jobId: string, signal: AbortSignal) => Promise<ImportJob>;
  onUpdate: (job: ImportJob) => void;
  onTerminal: (job: ImportJob) => void;
  onGiveUp: (error: ImportUiError) => void;
  now?: () => number;
  schedule?: (attempt: number, elapsedMs: number) => number;
}

/** Độ trễ giữa hai lần poll thành công theo thời gian đã trôi qua (không tính lần đầu 1000ms). */
export function nextPollDelay(elapsedMs: number): number {
  if (elapsedMs < FAST_WINDOW_MS) return 2000;
  if (elapsedMs < MEDIUM_WINDOW_MS) return 5000;
  return 10000;
}

function defaultSchedule(attempt: number, elapsedMs: number): number {
  return attempt === 0 ? FIRST_POLL_DELAY_MS : nextPollDelay(elapsedMs);
}

function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { status?: unknown }).status === 404;
}

function isHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

export function useImportJobPoller(opts: ImportJobPollerOptions): {
  start: (jobId: string, startedAt: number) => void;
  stop: () => void;
  polling: boolean;
} {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const [polling, setPolling] = useState(false);
  const runRef = useRef(0); // tăng mỗi lần start/stop để bỏ qua callback cũ
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeRef = useRef<{ jobId: string; startedAt: number; attempt: number; failures: number } | null>(null);
  const inflightRef = useRef(false);
  const pausedRef = useRef(false);
  const pollOnceRef = useRef<(run: number) => void>(() => undefined);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    runRef.current += 1;
    clearTimer();
    abortRef.current?.abort();
    abortRef.current = null;
    activeRef.current = null;
    inflightRef.current = false;
    pausedRef.current = false;
    setPolling(false);
  }, [clearTimer]);

  const arm = useCallback((run: number, delay: number) => {
    clearTimer();
    if (isHidden()) {
      pausedRef.current = true;
      return;
    }
    pausedRef.current = false;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      pollOnceRef.current(run);
    }, delay);
  }, [clearTimer]);

  pollOnceRef.current = (run: number) => {
    const active = activeRef.current;
    if (!active || run !== runRef.current || inflightRef.current) return;
    if (isHidden()) {
      pausedRef.current = true;
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    inflightRef.current = true;
    const { jobId } = active;
    const finish = () => {
      inflightRef.current = false;
      if (abortRef.current === controller) abortRef.current = null;
    };
    const giveUp = (code: string, message: string) => {
      stop();
      optsRef.current.onGiveUp({ stage: 'poll', code, message });
    };

    optsRef.current.readJob(jobId, controller.signal).then(
      (job) => {
        finish();
        if (run !== runRef.current || !activeRef.current) return;
        activeRef.current.failures = 0;
        if (job.status === 'completed' || job.status === 'failed') {
          stop();
          optsRef.current.onTerminal(job);
          return;
        }
        optsRef.current.onUpdate(job);
        if (run !== runRef.current || !activeRef.current) return; // onUpdate có thể gọi stop()
        activeRef.current.attempt += 1;
        const o = optsRef.current;
        const elapsed = Math.max(0, (o.now ?? Date.now)() - activeRef.current.startedAt);
        arm(run, (o.schedule ?? defaultSchedule)(activeRef.current.attempt, elapsed));
      },
      (error: unknown) => {
        finish();
        if (run !== runRef.current || !activeRef.current || controller.signal.aborted) return;
        if (isNotFound(error)) {
          giveUp('job_not_found', IMPORT_COPY.errors.jobNotFound);
          return;
        }
        const state = activeRef.current;
        state.failures += 1;
        if (state.failures > RETRY_DELAYS_MS.length) {
          giveUp('poll_failed', IMPORT_COPY.errors.pollFailed);
          return;
        }
        arm(run, RETRY_DELAYS_MS[state.failures - 1]);
      },
    );
  };

  const start = useCallback((jobId: string, startedAt: number) => {
    stop();
    const run = runRef.current;
    activeRef.current = { jobId, startedAt, attempt: 0, failures: 0 };
    setPolling(true);
    const o = optsRef.current;
    arm(run, (o.schedule ?? defaultSchedule)(0, Math.max(0, (o.now ?? Date.now)() - startedAt)));
  }, [arm, stop]);

  useEffect(() => {
    const onVisibility = () => {
      if (isHidden()) {
        // Tạm dừng: hủy hẹn giờ; request đang chạy được để hoàn tất, kết quả sẽ không hẹn lại khi hidden.
        if (activeRef.current && timerRef.current !== null) {
          clearTimer();
          pausedRef.current = true;
        }
        return;
      }
      if (activeRef.current && pausedRef.current && !inflightRef.current) {
        pausedRef.current = false;
        pollOnceRef.current(runRef.current);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [clearTimer]);

  useEffect(() => stop, [stop]);

  return { start, stop, polling };
}
