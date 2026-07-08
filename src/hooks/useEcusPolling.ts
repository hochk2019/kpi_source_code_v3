/**
 * useEcusPolling — Manages the polling lifecycle for a single async ECUS job.
 *
 * Polls `GET /api/v4/declarations/imports/ecus-jobs/:jobId` at a configurable
 * interval, tracks consecutive network failures, and integrates with
 * `backgroundOperationsStore` for persistent status indication.
 *
 * Requirements: 8.1, 8.2, 8.3, 8.4, 8.5
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  backgroundOperationsStore,
  type BackgroundOperationsStore,
} from '@/lib/backgroundOperationsStore';
import type { EcusJobStatusResponse } from '@/lib/ecusTypes';

// ─── Types ─────────────────────────────────────────────────────────────────

export interface UseEcusPollingOptions {
  /** Polling interval in ms (default 2000) */
  interval?: number;
  /** Max consecutive network failures before giving up (default 3) */
  maxRetries?: number;
  /** Callback on each successful poll */
  onStatusUpdate?: (job: EcusJobStatusResponse) => void;
  /** Callback when job reaches terminal state */
  onComplete?: (job: EcusJobStatusResponse) => void;
  /** Callback when retries exhausted */
  onRetriesExhausted?: () => void;
  /** Custom fetch function (default: window.fetch with credentials) */
  fetchFn?: (url: string, init?: RequestInit) => Promise<Response>;
  /** Override backgroundOperationsStore (useful for testing) */
  store?: BackgroundOperationsStore;
}

export interface UseEcusPollingReturn {
  /** Start polling for a job */
  startPolling: (jobId: string) => void;
  /** Stop polling (e.g. on cancel) */
  stopPolling: () => void;
  /** Whether currently polling */
  isPolling: boolean;
  /** Current consecutive failure count */
  retryCount: number;
  /** Whether retries are exhausted */
  retriesExhausted: boolean;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const ECUS_JOBS_BASE_URL = '/api/v4/declarations/imports/ecus-jobs';
const DEFAULT_INTERVAL = 2000;
const DEFAULT_MAX_RETRIES = 3;

const TERMINAL_STATUSES: ReadonlySet<string> = new Set(['completed', 'failed']);

// ─── Hook Implementation ─────────────────────────────────────────────────────

export function useEcusPolling(options?: UseEcusPollingOptions): UseEcusPollingReturn {
  const {
    interval = DEFAULT_INTERVAL,
    maxRetries = DEFAULT_MAX_RETRIES,
    onStatusUpdate,
    onComplete,
    onRetriesExhausted,
    fetchFn,
    store = backgroundOperationsStore,
  } = options ?? {};

  // ── State (triggers re-render) ──
  const [isPolling, setIsPolling] = useState(false);
  const [retriesExhausted, setRetriesExhausted] = useState(false);

  // ── Refs (stable across renders, no stale closures) ──
  const intervalIdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const retryCountRef = useRef(0);
  const jobIdRef = useRef<string | null>(null);

  // Keep latest callbacks in refs to avoid re-creating the interval
  const onStatusUpdateRef = useRef(onStatusUpdate);
  const onCompleteRef = useRef(onComplete);
  const onRetriesExhaustedRef = useRef(onRetriesExhausted);

  useEffect(() => { onStatusUpdateRef.current = onStatusUpdate; }, [onStatusUpdate]);
  useEffect(() => { onCompleteRef.current = onComplete; }, [onComplete]);
  useEffect(() => { onRetriesExhaustedRef.current = onRetriesExhausted; }, [onRetriesExhausted]);

  // Expose retryCount as a derived value from the ref for re-render purposes.
  // We use a state that we update alongside the ref.
  const [retryCount, setRetryCount] = useState(0);

  // ── Internal: clear the interval ──
  const clearPollingInterval = useCallback(() => {
    if (intervalIdRef.current !== null) {
      clearInterval(intervalIdRef.current);
      intervalIdRef.current = null;
    }
  }, []);

  // ── stopPolling ──
  const stopPolling = useCallback(() => {
    clearPollingInterval();
    setIsPolling(false);
    jobIdRef.current = null;
  }, [clearPollingInterval]);

  // ── The core poll tick ──
  const executePollTick = useCallback(async () => {
    const currentJobId = jobIdRef.current;
    if (!currentJobId) return;

    const url = `${ECUS_JOBS_BASE_URL}/${encodeURIComponent(currentJobId)}`;
    const doFetch = fetchFn ?? ((u: string, init?: RequestInit) => fetch(u, { credentials: 'include', ...init }));

    try {
      const response = await doFetch(url);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const job: EcusJobStatusResponse = await response.json();

      // Success: reset retry count
      retryCountRef.current = 0;
      setRetryCount(0);
      setRetriesExhausted(false);

      // Update background operation store with progress
      store.update(currentJobId, {
        progress: job.progress,
        label: job.step ?? 'Đồng bộ ECUS',
      });

      // Notify caller
      onStatusUpdateRef.current?.(job);

      // Check for terminal status
      if (TERMINAL_STATUSES.has(job.status)) {
        clearPollingInterval();
        setIsPolling(false);
        jobIdRef.current = null;

        // Complete the background operation
        store.complete(currentJobId, job.status === 'completed' ? 'success' : 'error');

        onCompleteRef.current?.(job);
      }
    } catch {
      // Network or parse failure: increment retry count
      retryCountRef.current += 1;
      const currentRetries = retryCountRef.current;
      setRetryCount(currentRetries);

      if (currentRetries >= maxRetries) {
        clearPollingInterval();
        setIsPolling(false);
        setRetriesExhausted(true);
        jobIdRef.current = null;

        onRetriesExhaustedRef.current?.();
      }
    }
  }, [clearPollingInterval, fetchFn, maxRetries, store]);

  // ── startPolling ──
  const startPolling = useCallback((jobId: string) => {
    // If already polling, stop previous
    clearPollingInterval();

    // Reset state
    jobIdRef.current = jobId;
    retryCountRef.current = 0;
    setRetryCount(0);
    setRetriesExhausted(false);
    setIsPolling(true);

    // Register in background operations store
    store.start({ id: jobId, kind: 'sync', label: 'Đồng bộ ECUS' });

    // Start the interval
    intervalIdRef.current = setInterval(() => {
      void executePollTick();
    }, interval);
  }, [clearPollingInterval, executePollTick, interval, store]);

  // ── Cleanup on unmount ──
  useEffect(() => {
    return () => {
      clearPollingInterval();
    };
  }, [clearPollingInterval]);

  return {
    startPolling,
    stopPolling,
    isPolling,
    retryCount,
    retriesExhausted,
  };
}

export default useEcusPolling;
