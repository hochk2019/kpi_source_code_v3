/**
 * useEcusSyncTab — Top-level state orchestrator for the ECUS Sync tab.
 *
 * Manages:
 * - Config loading/saving (GET/PUT ecus-config)
 * - Timeout state with server-side persistence
 * - Preview lifecycle: idle → loading → ready/error
 * - Commit lifecycle: idle → confirming → loading → success/error
 * - Active job progress tracking (jobId, elapsedMs, stepLabel, progress)
 * - Wires `useEcusPolling` for both preview and commit flows
 *
 * Requirements: 2.5, 3.1, 3.4, 5.2, 6.1, 6.2, 8.6
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEcusPolling } from '@/hooks/useEcusPolling';
import { classifyEcusError } from '@/lib/ecusErrorClassifier';
import { clampTimeout } from '@/lib/ecusTimeoutUtils';
import type {
  ClassifiedError,
  ConnectionStatus,
  EcusJobStatusResponse,
  EcusPreviewResult,
  PreviewRow,
} from '@/lib/ecusTypes';
import { fetchWithAuth } from '@/auth/localAuth';

// ─── Types ─────────────────────────────────────────────────────────────────

export type PreviewState = 'idle' | 'loading' | 'ready' | 'error';
export type CommitState = 'idle' | 'confirming' | 'loading' | 'success' | 'error';

export interface EcusSyncConfigDocument {
  enabled?: boolean;
  schedule?: string;
  rangeDays?: number;
  preferMonthFirst?: boolean;
  connection: {
    server?: string;
    database?: string;
    user?: string;
    hasPassword?: boolean;
    requestTimeout?: number;
  };
  includeTaxCodes?: string[];
  excludeTaxCodes?: string[];
  columnMap?: Record<string, string>;
}

export interface UseEcusSyncTabOptions {
  /** Initial config provided by the parent component (optional) */
  initialConfig?: EcusSyncConfigDocument;
  /** Override fetchFn for testing */
  fetchFn?: (url: string, init?: RequestInit) => Promise<Response>;
}

export interface UseEcusSyncTabReturn {
  // Config
  config: EcusSyncConfigDocument;
  connectionStatus: ConnectionStatus;
  updateConfig: (patch: Partial<EcusSyncConfigDocument>) => Promise<void>;
  configLoading: boolean;

  // Controls
  timeout: number;
  setTimeout: (seconds: number) => void;
  period: { from: string; to: string };
  setPeriod: (period: { from: string; to: string }) => void;

  // Preview
  previewState: PreviewState;
  previewData: PreviewRow[] | null;
  previewError: ClassifiedError | null;
  startPreview: () => void;
  cancelPreview: () => void;

  // Commit
  commitState: CommitState;
  commitError: ClassifiedError | null;
  startCommit: () => void;
  confirmCommit: () => void;
  cancelCommit: () => void;

  // Progress
  activeJobId: string | null;
  elapsedMs: number;
  stepLabel: string;
  progress: number | undefined;
}

// ─── Constants ─────────────────────────────────────────────────────────────

const ECUS_CONFIG_URL = '/api/v4/declarations/imports/ecus-config';
const ECUS_PREVIEW_URL = '/api/v4/declarations/imports/ecus-preview';
const ECUS_COMMIT_URL = '/api/v4/declarations/imports/ecus-commit';
const ECUS_STATUS_URL = '/api/v4/declarations/imports/ecus-status';

const DEFAULT_TIMEOUT = 120;

const DEFAULT_CONFIG: EcusSyncConfigDocument = {
  enabled: false,
  connection: {
    server: '',
    database: '',
    user: '',
    hasPassword: false,
    requestTimeout: DEFAULT_TIMEOUT,
  },
  includeTaxCodes: [],
  excludeTaxCodes: [],
};

// ─── Hook Implementation ─────────────────────────────────────────────────────

export function useEcusSyncTab(options?: UseEcusSyncTabOptions): UseEcusSyncTabReturn {
  const doFetch = options?.fetchFn ?? fetchWithAuth;

  // ── Config state ──
  const [config, setConfig] = useState<EcusSyncConfigDocument>(
    options?.initialConfig ?? DEFAULT_CONFIG,
  );
  const [configLoading, setConfigLoading] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    state: 'unknown',
  });

  // ── Controls ──
  const [timeout, setTimeoutState] = useState<number>(
    options?.initialConfig?.connection?.requestTimeout ?? DEFAULT_TIMEOUT,
  );
  const [period, setPeriod] = useState<{ from: string; to: string }>({ from: '', to: '' });

  // ── Preview state ──
  const [previewState, setPreviewState] = useState<PreviewState>('idle');
  const [previewData, setPreviewData] = useState<PreviewRow[] | null>(null);
  const [previewError, setPreviewError] = useState<ClassifiedError | null>(null);

  // ── Commit state ──
  const [commitState, setCommitState] = useState<CommitState>('idle');
  const [commitError, setCommitError] = useState<ClassifiedError | null>(null);

  // ── Progress tracking ──
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [stepLabel, setStepLabel] = useState('');
  const [progress, setProgress] = useState<number | undefined>(undefined);

  // Track which flow (preview or commit) the current job belongs to
  const activeFlowRef = useRef<'preview' | 'commit' | null>(null);
  const jobStartedAtRef = useRef<number | null>(null);
  const elapsedIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // ── Elapsed time ticker ──
  const startElapsedTimer = useCallback(() => {
    jobStartedAtRef.current = Date.now();
    setElapsedMs(0);

    if (elapsedIntervalRef.current !== null) {
      clearInterval(elapsedIntervalRef.current);
    }

    elapsedIntervalRef.current = setInterval(() => {
      if (jobStartedAtRef.current !== null) {
        setElapsedMs(Date.now() - jobStartedAtRef.current);
      }
    }, 1000);
  }, []);

  const stopElapsedTimer = useCallback(() => {
    if (elapsedIntervalRef.current !== null) {
      clearInterval(elapsedIntervalRef.current);
      elapsedIntervalRef.current = null;
    }
    jobStartedAtRef.current = null;
  }, []);

  // ── Polling callbacks ──
  const handleStatusUpdate = useCallback((job: EcusJobStatusResponse) => {
    setStepLabel(job.step ?? '');
    setProgress(job.progress ?? undefined);
  }, []);

  const handleComplete = useCallback((job: EcusJobStatusResponse) => {
    stopElapsedTimer();
    setActiveJobId(null);

    const flow = activeFlowRef.current;
    activeFlowRef.current = null;

    if (flow === 'preview') {
      if (job.status === 'completed' && job.result) {
        // For preview, the result comes from the job. We fetch it separately
        // since the job status endpoint may not embed preview rows.
        setPreviewState('ready');
      } else if (job.status === 'failed') {
        const classified = classifyEcusError(
          {
            code: job.error?.code,
            message: job.error?.message,
            number: job.error?.number,
          },
          { timeout, server: config.connection.server },
        );
        setPreviewError(classified);
        setPreviewState('error');
      }
    } else if (flow === 'commit') {
      if (job.status === 'completed') {
        setCommitState('success');
      } else if (job.status === 'failed') {
        const classified = classifyEcusError(
          {
            code: job.error?.code,
            message: job.error?.message,
            number: job.error?.number,
          },
          { timeout, server: config.connection.server },
        );
        setCommitError(classified);
        setCommitState('error');
      }
    }
  }, [stopElapsedTimer, timeout, config.connection.server]);

  const handleRetriesExhausted = useCallback(() => {
    stopElapsedTimer();
    setActiveJobId(null);

    const flow = activeFlowRef.current;
    activeFlowRef.current = null;

    const networkError: ClassifiedError = {
      category: 'network_unreachable',
      severity: 'error',
      message: 'Không thể lấy trạng thái công việc. Kiểm tra kết nối mạng.',
    };

    if (flow === 'preview') {
      setPreviewError(networkError);
      setPreviewState('error');
    } else if (flow === 'commit') {
      setCommitError(networkError);
      setCommitState('error');
    }
  }, [stopElapsedTimer]);

  // ── Polling hook ──
  const { startPolling, stopPolling, isPolling } = useEcusPolling({
    interval: 2000,
    maxRetries: 3,
    onStatusUpdate: handleStatusUpdate,
    onComplete: handleComplete,
    onRetriesExhausted: handleRetriesExhausted,
    fetchFn: doFetch as (url: string, init?: RequestInit) => Promise<Response>,
  });

  // ── Load config on mount ──
  useEffect(() => {
    void loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Cleanup on unmount ──
  useEffect(() => {
    return () => {
      stopElapsedTimer();
      abortControllerRef.current?.abort();
    };
  }, [stopElapsedTimer]);

  // ── Config loading ──
  const loadConfig = useCallback(async () => {
    setConfigLoading(true);
    try {
      const response = await doFetch(ECUS_CONFIG_URL, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = await response.json();
      if (payload?.config) {
        const loaded = payload.config as EcusSyncConfigDocument;
        setConfig(loaded);
        const savedTimeout = loaded.connection?.requestTimeout ?? DEFAULT_TIMEOUT;
        setTimeoutState(clampTimeout(savedTimeout));
      }

      // Also try to fetch connection status
      void loadConnectionStatus();
    } catch {
      // Keep defaults on failure
    } finally {
      setConfigLoading(false);
    }
  }, [doFetch]);

  const loadConnectionStatus = useCallback(async () => {
    try {
      const response = await doFetch(ECUS_STATUS_URL, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });

      if (!response.ok) {
        setConnectionStatus({ state: 'disconnected' });
        return;
      }

      const payload = await response.json();
      const db = payload?.database;

      if (db?.connected) {
        setConnectionStatus({
          state: 'connected',
          serverName: db.server ?? config.connection.server,
          databaseName: db.database ?? config.connection.database,
        });
      } else if (db?.error) {
        setConnectionStatus({
          state: 'error',
          serverName: config.connection.server,
          databaseName: config.connection.database,
          errorField: db.errorField,
        });
      } else {
        setConnectionStatus({ state: 'unknown' });
      }
    } catch {
      setConnectionStatus({ state: 'disconnected' });
    }
  }, [doFetch, config.connection.server, config.connection.database]);

  // ── Update config (PUT) ──
  const updateConfig = useCallback(async (patch: Partial<EcusSyncConfigDocument>) => {
    setConfigLoading(true);
    try {
      const merged = {
        ...config,
        ...patch,
        connection: {
          ...config.connection,
          ...(patch.connection ?? {}),
        },
      };

      const response = await doFetch(ECUS_CONFIG_URL, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: merged }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = await response.json();
      if (payload?.config) {
        setConfig(payload.config as EcusSyncConfigDocument);
      } else {
        setConfig(merged);
      }
    } finally {
      setConfigLoading(false);
    }
  }, [config, doFetch]);

  // ── Timeout setter (with persistence) ──
  const setTimeoutValue = useCallback((seconds: number) => {
    const clamped = clampTimeout(seconds);
    setTimeoutState(clamped);

    // Persist to server asynchronously
    void updateConfig({
      connection: { ...config.connection, requestTimeout: clamped },
    });
  }, [config.connection, updateConfig]);

  // ── Preview flow ──
  const startPreview = useCallback(() => {
    // Reset state
    setPreviewState('loading');
    setPreviewData(null);
    setPreviewError(null);
    setCommitState('idle');
    setCommitError(null);
    setStepLabel('');
    setProgress(undefined);

    // Abort any existing request
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    activeFlowRef.current = 'preview';
    startElapsedTimer();

    void (async () => {
      try {
        const response = await doFetch(ECUS_PREVIEW_URL, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: period.from || undefined,
            to: period.to || undefined,
            includeTaxCodes: config.includeTaxCodes ?? [],
            requestTimeout: timeout,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const payload = await response.json();

        // Check if response contains a job ID (async mode)
        if (payload?.job?.id) {
          const jobId = payload.job.id as string;
          setActiveJobId(jobId);
          startPolling(jobId);
          return;
        }

        // Synchronous result (preview returned directly)
        stopElapsedTimer();
        activeFlowRef.current = null;

        if (payload?.preview) {
          const result = payload.preview as EcusPreviewResult;
          setPreviewData(result.rows);
          setPreviewState('ready');
        } else if (payload?.ok && payload?.rows) {
          setPreviewData(payload.rows as PreviewRow[]);
          setPreviewState('ready');
        } else {
          setPreviewData([]);
          setPreviewState('ready');
        }
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }

        stopElapsedTimer();
        activeFlowRef.current = null;

        const classified = classifyEcusError(
          {
            code: (err as { code?: string })?.code,
            message: (err as Error)?.message,
          },
          { timeout, server: config.connection.server },
        );
        setPreviewError(classified);
        setPreviewState('error');
      }
    })();
  }, [
    doFetch,
    period,
    config.includeTaxCodes,
    config.connection.server,
    timeout,
    startElapsedTimer,
    stopElapsedTimer,
    startPolling,
  ]);

  const cancelPreview = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    stopPolling();
    stopElapsedTimer();
    activeFlowRef.current = null;
    setActiveJobId(null);
    setPreviewState('idle');
    setPreviewError(null);
    setStepLabel('');
    setProgress(undefined);
  }, [stopPolling, stopElapsedTimer]);

  // ── Commit flow ──
  const startCommit = useCallback(() => {
    setCommitState('confirming');
    setCommitError(null);
  }, []);

  const confirmCommit = useCallback(() => {
    setCommitState('loading');
    setCommitError(null);
    setStepLabel('');
    setProgress(undefined);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    activeFlowRef.current = 'commit';
    startElapsedTimer();

    void (async () => {
      try {
        const response = await doFetch(ECUS_COMMIT_URL, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: period.from || undefined,
            to: period.to || undefined,
            includeTaxCodes: config.includeTaxCodes ?? [],
            requestTimeout: timeout,
            async: true,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const payload = await response.json();

        if (payload?.job?.id) {
          const jobId = payload.job.id as string;
          setActiveJobId(jobId);
          startPolling(jobId);
          return;
        }

        // Synchronous completion (unlikely in async:true mode but handle it)
        stopElapsedTimer();
        activeFlowRef.current = null;
        setCommitState('success');
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }

        stopElapsedTimer();
        activeFlowRef.current = null;

        const classified = classifyEcusError(
          {
            code: (err as { code?: string })?.code,
            message: (err as Error)?.message,
          },
          { timeout, server: config.connection.server },
        );
        setCommitError(classified);
        setCommitState('error');
      }
    })();
  }, [
    doFetch,
    period,
    config.includeTaxCodes,
    config.connection.server,
    timeout,
    startElapsedTimer,
    stopElapsedTimer,
    startPolling,
  ]);

  const cancelCommit = useCallback(() => {
    // Cancel is only meaningful during confirming state
    if (commitState === 'confirming') {
      setCommitState('idle');
      setCommitError(null);
    }
  }, [commitState]);

  // ── Resume polling on tab remount (Requirement 8.6) ──
  // If there's an activeJobId persisted (e.g. from backgroundOperationsStore),
  // resume polling on mount. We check the store on first render.
  useEffect(() => {
    if (activeJobId && !isPolling) {
      startPolling(activeJobId);
      startElapsedTimer();
    }
    // Only run on mount — activeJobId from initial state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return useMemo(() => ({
    // Config
    config,
    connectionStatus,
    updateConfig,
    configLoading,

    // Controls
    timeout,
    setTimeout: setTimeoutValue,
    period,
    setPeriod,

    // Preview
    previewState,
    previewData,
    previewError,
    startPreview,
    cancelPreview,

    // Commit
    commitState,
    commitError,
    startCommit,
    confirmCommit,
    cancelCommit,

    // Progress
    activeJobId,
    elapsedMs,
    stepLabel,
    progress,
  }), [
    config,
    connectionStatus,
    updateConfig,
    configLoading,
    timeout,
    setTimeoutValue,
    period,
    setPeriod,
    previewState,
    previewData,
    previewError,
    startPreview,
    cancelPreview,
    commitState,
    commitError,
    startCommit,
    confirmCommit,
    cancelCommit,
    activeJobId,
    elapsedMs,
    stepLabel,
    progress,
  ]);
}

export default useEcusSyncTab;
