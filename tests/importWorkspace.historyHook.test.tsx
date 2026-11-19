import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportApiError } from '@/components/importWorkspace/importApiErrors';
import type { ImportWorkspaceApi } from '@/components/importWorkspace/importWorkspaceApi';
import type { ImportJob, ImportJobStatus } from '@/components/importWorkspace/importWorkspaceTypes';
import {
  readHistoryFilters,
  serializeHistoryFilters,
  useImportHistory,
  type HistoryFilters,
} from '@/components/importWorkspace/history/useImportHistory';

const makeJob = (id: string, status: ImportJobStatus): ImportJob => ({
  id, source: 'ecus', status, actor: 'a', reason: '', fileName: null, rowCount: null,
  from: '', to: '', includeTaxCodes: [], excludeTaxCodes: [], createdAt: '', updatedAt: '',
  startedAt: null, finishedAt: null, result: null, error: null,
});

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
};

const flush = async (ms = 0) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };

const ALL: HistoryFilters = { source: 'all', status: 'all' };

function makeApi(listJobs: ReturnType<typeof vi.fn>): ImportWorkspaceApi {
  return { listJobs } as unknown as ImportWorkspaceApi;
}

describe('history filter query helpers', () => {
  it('đọc giá trị hợp lệ, giá trị lạ về all', () => {
    expect(readHistoryFilters('?historySource=file&historyStatus=failed')).toEqual({ source: 'file', status: 'failed' });
    expect(readHistoryFilters('?historySource=x&historyStatus=y')).toEqual(ALL);
  });

  it('serialize giữ param khác và bỏ param khi all', () => {
    expect(serializeHistoryFilters('?importTab=history', { source: 'ecus', status: 'running' }))
      .toBe('?importTab=history&historySource=ecus&historyStatus=running');
    expect(serializeHistoryFilters('?importTab=history&historySource=ecus', ALL)).toBe('?importTab=history');
  });
});

describe('useImportHistory', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility('visible');
    window.history.replaceState(null, '', '/?importTab=history');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('poll mỗi 5s khi có job running và dừng khi hết job đang chạy', async () => {
    const listJobs = vi.fn()
      .mockResolvedValueOnce({ jobs: [makeJob('1', 'running')], scope: 'all' })
      .mockResolvedValueOnce({ jobs: [makeJob('1', 'running')], scope: 'all' })
      .mockResolvedValue({ jobs: [makeJob('1', 'completed')], scope: 'all' });
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');
    const { result } = renderHook(() => useImportHistory(makeApi(listJobs), ALL));
    await flush();
    expect(listJobs).toHaveBeenCalledTimes(1);
    expect(result.current.jobs).toHaveLength(1);
    expect(result.current.lastLoadedAt).not.toBeNull();

    await flush(4999);
    expect(listJobs).toHaveBeenCalledTimes(1);
    await flush(1);
    expect(listJobs).toHaveBeenCalledTimes(2);
    await flush(5000);
    expect(listJobs).toHaveBeenCalledTimes(3);
    expect(result.current.jobs[0].status).toBe('completed');

    await flush(30_000);
    expect(listJobs).toHaveBeenCalledTimes(3);
    expect(setIntervalSpy).not.toHaveBeenCalled();
  });

  it('không poll khi không có job queued/running', async () => {
    const listJobs = vi.fn().mockResolvedValue({ jobs: [makeJob('1', 'failed')], scope: 'own' });
    const { result } = renderHook(() => useImportHistory(makeApi(listJobs), ALL));
    await flush(20_000);
    expect(listJobs).toHaveBeenCalledTimes(1);
    expect(result.current.scope).toBe('own');
  });

  it('tab ẩn không poll; hiện lại thì tải ngay', async () => {
    const listJobs = vi.fn().mockResolvedValue({ jobs: [makeJob('1', 'queued')], scope: 'all' });
    renderHook(() => useImportHistory(makeApi(listJobs), ALL));
    await flush();
    expect(listJobs).toHaveBeenCalledTimes(1);

    act(() => setVisibility('hidden'));
    await flush(20_000);
    expect(listJobs).toHaveBeenCalledTimes(1);

    act(() => setVisibility('visible'));
    await flush();
    expect(listJobs).toHaveBeenCalledTimes(2);
  });

  it('đổi bộ lọc gọi lại với query đúng và cập nhật URL, giữ param khác', async () => {
    const listJobs = vi.fn().mockResolvedValue({ jobs: [], scope: 'all' });
    const { rerender } = renderHook(({ f }) => useImportHistory(makeApi(listJobs), f), {
      initialProps: { f: ALL },
    });
    await flush();
    expect(listJobs.mock.calls[0][0]).toEqual({ source: 'all', status: 'all', limit: 50 });

    rerender({ f: { source: 'file', status: 'running' } });
    await flush();
    expect(listJobs).toHaveBeenCalledTimes(2);
    expect(listJobs.mock.calls[1][0]).toEqual({ source: 'file', status: 'running', limit: 50 });
    expect(window.location.search).toBe('?importTab=history&historySource=file&historyStatus=running');
  });

  it('reload gọi lại; lỗi có message tiếng Việt', async () => {
    const listJobs = vi.fn()
      .mockRejectedValueOnce(new ImportApiError(0, 'network', 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'))
      .mockResolvedValue({ jobs: [], scope: 'all' });
    const { result } = renderHook(() => useImportHistory(makeApi(listJobs), ALL));
    await flush();
    expect(result.current.error?.message).toBe('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
    expect(result.current.loading).toBe(false);

    act(() => result.current.reload());
    await flush();
    expect(listJobs).toHaveBeenCalledTimes(2);
    expect(result.current.error).toBeNull();
  });

  it('unmount abort request đang chạy và không poll tiếp', async () => {
    let signal: AbortSignal | undefined;
    const listJobs = vi.fn((_q: unknown, s?: AbortSignal) => {
      signal = s;
      return new Promise(() => undefined);
    });
    const { unmount } = renderHook(() => useImportHistory(makeApi(listJobs), ALL));
    await flush();
    unmount();
    expect(signal?.aborted).toBe(true);
    await flush(20_000);
    expect(listJobs).toHaveBeenCalledTimes(1);
  });
});
