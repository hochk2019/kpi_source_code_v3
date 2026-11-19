import { useCallback, useEffect, useRef, useState } from 'react';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import type { ImportJob } from '../importWorkspaceTypes';
import type { ImportUiError } from '../importWizard/importWizardMachine';

export const HISTORY_SOURCE_PARAM = 'historySource';
export const HISTORY_STATUS_PARAM = 'historyStatus';
export const HISTORY_LIMIT = 50;
export const HISTORY_POLL_MS = 5000;

export interface HistoryFilters {
  source: 'all' | 'ecus' | 'file';
  status: 'all' | 'running' | 'completed' | 'failed';
}

const SOURCES: HistoryFilters['source'][] = ['all', 'ecus', 'file'];
const STATUSES: HistoryFilters['status'][] = ['all', 'running', 'completed', 'failed'];

/** Đọc bộ lọc từ query; giá trị lạ → 'all'. */
export function readHistoryFilters(search: string): HistoryFilters {
  const params = new URLSearchParams(search);
  const source = params.get(HISTORY_SOURCE_PARAM) as HistoryFilters['source'] | null;
  const status = params.get(HISTORY_STATUS_PARAM) as HistoryFilters['status'] | null;
  return {
    source: source && SOURCES.includes(source) ? source : 'all',
    status: status && STATUSES.includes(status) ? status : 'all',
  };
}

/** Trả "?..." giữ mọi param khác; 'all' thì bỏ param. */
export function serializeHistoryFilters(search: string, filters: HistoryFilters): string {
  const params = new URLSearchParams(search);
  if (filters.source === 'all') params.delete(HISTORY_SOURCE_PARAM);
  else params.set(HISTORY_SOURCE_PARAM, filters.source);
  if (filters.status === 'all') params.delete(HISTORY_STATUS_PARAM);
  else params.set(HISTORY_STATUS_PARAM, filters.status);
  const text = params.toString();
  return text ? `?${text}` : '';
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function toUiError(error: unknown): ImportUiError {
  const e = error as { status?: unknown; code?: unknown; message?: unknown } | null;
  return {
    stage: 'poll',
    status: typeof e?.status === 'number' ? e.status : undefined,
    code: typeof e?.code === 'string' ? e.code : '',
    message: typeof e?.message === 'string' && e.message ? e.message : IMPORT_COPY.errors.unknown,
  };
}

const hasActive = (jobs: ImportJob[]) => jobs.some((j) => j.status === 'queued' || j.status === 'running');
const isVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

export function useImportHistory(api: ImportWorkspaceApi, filters: HistoryFilters): {
  jobs: ImportJob[];
  scope: 'all' | 'own';
  loading: boolean;
  error: ImportUiError | null;
  lastLoadedAt: number | null;
  reload: () => void;
} {
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const [scope, setScope] = useState<'all' | 'own'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ImportUiError | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const apiRef = useRef(api);
  apiRef.current = api;

  // Ghi bộ lọc lên URL (giữ param khác), chỉ khi khác hiện tại.
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    const next = serializeHistoryFilters(search, filters);
    if (next !== search) window.history.replaceState(window.history.state, '', pathname + next + hash);
  }, [filters.source, filters.status]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;
    let inflight = false;
    let latestJobs: ImportJob[] = [];

    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const armPoll = () => {
      clearTimer();
      if (disposed || !hasActive(latestJobs) || !isVisible()) return;
      timer = setTimeout(() => {
        timer = null;
        void load();
      }, HISTORY_POLL_MS);
    };

    async function load() {
      if (disposed || inflight) return;
      clearTimer();
      const ctrl = new AbortController();
      controller = ctrl;
      inflight = true;
      setLoading(true);
      try {
        const res = await apiRef.current.listJobs(
          { source: filters.source, status: filters.status, limit: HISTORY_LIMIT },
          ctrl.signal,
        );
        if (disposed || ctrl.signal.aborted) return;
        latestJobs = res.jobs;
        setJobs(res.jobs);
        setScope(res.scope);
        setError(null);
        setLastLoadedAt(Date.now());
      } catch (cause) {
        if (disposed || ctrl.signal.aborted || isAbort(cause)) return;
        setError(toUiError(cause));
      } finally {
        if (controller === ctrl) controller = null;
        inflight = false;
        if (!disposed && !ctrl.signal.aborted) {
          setLoading(false);
          armPoll();
        }
      }
    }

    const onVisibility = () => {
      if (!isVisible()) {
        clearTimer();
        return;
      }
      if (hasActive(latestJobs) && !inflight) void load();
    };

    document.addEventListener('visibilitychange', onVisibility);
    void load();

    return () => {
      disposed = true;
      clearTimer();
      controller?.abort();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [filters.source, filters.status, tick]);

  const reload = useCallback(() => setTick((n) => n + 1), []);

  return { jobs, scope, loading, error, lastLoadedAt, reload };
}
