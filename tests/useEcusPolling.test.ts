import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { createBackgroundOperationsStore } from '@/lib/backgroundOperationsStore';
import type { EcusJobStatusResponse } from '@/lib/ecusTypes';

// Use dynamic import so the module resolves after vitest setup
const { useEcusPolling } = await import('@/hooks/useEcusPolling');

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeJobResponse(overrides: Partial<EcusJobStatusResponse> = {}): EcusJobStatusResponse {
  return {
    id: 'job-1',
    status: 'running',
    actor: 'system',
    reason: 'preview',
    from: '2025-01-01',
    to: '2025-01-31',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    startedAt: '2025-01-01T00:00:01Z',
    finishedAt: null,
    step: 'querying',
    progress: 0.5,
    result: null,
    error: null,
    ...overrides,
  };
}

function createMockFetch(responses: Array<EcusJobStatusResponse | Error>) {
  let callIndex = 0;
  return vi.fn(async () => {
    const response = responses[callIndex] ?? responses[responses.length - 1];
    callIndex++;
    if (response instanceof Error) {
      throw response;
    }
    return {
      ok: true,
      json: async () => response,
    } as Response;
  });
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('useEcusPolling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns initial state correctly', () => {
    const store = createBackgroundOperationsStore();
    const { result } = renderHook(() => useEcusPolling({ store }));

    expect(result.current.isPolling).toBe(false);
    expect(result.current.retryCount).toBe(0);
    expect(result.current.retriesExhausted).toBe(false);
  });

  it('startPolling sets isPolling to true and registers in store', () => {
    const store = createBackgroundOperationsStore();
    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: createMockFetch([makeJobResponse()]) }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    expect(result.current.isPolling).toBe(true);
    expect(store.getSnapshot()).toHaveLength(1);
    expect(store.getSnapshot()[0].id).toBe('job-1');
    expect(store.getSnapshot()[0].kind).toBe('sync');
    expect(store.getSnapshot()[0].label).toBe('Đồng bộ ECUS');
    expect(store.getSnapshot()[0].status).toBe('running');
  });

  it('polls the job endpoint at the configured interval', async () => {
    const store = createBackgroundOperationsStore();
    const mockFetch = createMockFetch([makeJobResponse()]);

    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000 }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    // No call yet (first poll after interval)
    expect(mockFetch).not.toHaveBeenCalled();

    // Advance past first interval
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Second tick
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('calls onStatusUpdate on each successful poll', async () => {
    const store = createBackgroundOperationsStore();
    const onStatusUpdate = vi.fn();
    const job = makeJobResponse({ step: 'processing', progress: 0.7 });
    const mockFetch = createMockFetch([job]);

    renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000, onStatusUpdate }),
    );

    act(() => {
      // We need the hook instance — but since we don't return, use a fresh render
    });

    // Re-render with startPolling
    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000, onStatusUpdate }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(onStatusUpdate).toHaveBeenCalledWith(job);
  });

  it('resets retry count on successful poll', async () => {
    const store = createBackgroundOperationsStore();
    const mockFetch = vi.fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => makeJobResponse(),
      } as Response);

    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000 }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    // First tick: failure
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.retryCount).toBe(1);

    // Second tick: success
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.retryCount).toBe(0);
  });

  it('stops polling on terminal status "completed" and calls onComplete', async () => {
    const store = createBackgroundOperationsStore();
    const onComplete = vi.fn();
    const completedJob = makeJobResponse({ status: 'completed', progress: 1 });
    const mockFetch = createMockFetch([completedJob]);

    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000, onComplete }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current.isPolling).toBe(false);
    expect(onComplete).toHaveBeenCalledWith(completedJob);
    // Store should mark operation as success
    expect(store.getSnapshot()[0].status).toBe('success');
  });

  it('stops polling on terminal status "failed" and marks store as error', async () => {
    const store = createBackgroundOperationsStore();
    const onComplete = vi.fn();
    const failedJob = makeJobResponse({ status: 'failed', error: { message: 'timeout' } });
    const mockFetch = createMockFetch([failedJob]);

    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000, onComplete }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current.isPolling).toBe(false);
    expect(onComplete).toHaveBeenCalledWith(failedJob);
    expect(store.getSnapshot()[0].status).toBe('error');
  });

  it('increments retryCount on network failure', async () => {
    const store = createBackgroundOperationsStore();
    const mockFetch = createMockFetch([new Error('network error')]);

    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000, maxRetries: 3 }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.retryCount).toBe(1);
    expect(result.current.isPolling).toBe(true);

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.retryCount).toBe(2);
    expect(result.current.isPolling).toBe(true);
  });

  it('stops polling and sets retriesExhausted after maxRetries consecutive failures', async () => {
    const store = createBackgroundOperationsStore();
    const onRetriesExhausted = vi.fn();
    const mockFetch = createMockFetch([new Error('network error')]);

    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000, maxRetries: 3, onRetriesExhausted }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    // 3 consecutive failures
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current.retryCount).toBe(3);
    expect(result.current.retriesExhausted).toBe(true);
    expect(result.current.isPolling).toBe(false);
    expect(onRetriesExhausted).toHaveBeenCalledTimes(1);
  });

  it('stopPolling clears interval and sets isPolling to false', async () => {
    const store = createBackgroundOperationsStore();
    const mockFetch = createMockFetch([makeJobResponse()]);

    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000 }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });
    expect(result.current.isPolling).toBe(true);

    act(() => {
      result.current.stopPolling();
    });
    expect(result.current.isPolling).toBe(false);

    // No further calls after stop
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('updates store progress on each successful poll', async () => {
    const store = createBackgroundOperationsStore();
    const job = makeJobResponse({ step: 'processing', progress: 0.8 });
    const mockFetch = createMockFetch([job]);

    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000 }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    const op = store.getSnapshot()[0];
    expect(op.progress).toBe(0.8);
    expect(op.label).toBe('processing');
  });

  it('cleans up interval on unmount', async () => {
    const store = createBackgroundOperationsStore();
    const mockFetch = createMockFetch([makeJobResponse()]);

    const { result, unmount } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000 }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    unmount();

    // Advancing time should not call fetch (interval cleared)
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('uses default interval of 2000ms', async () => {
    const store = createBackgroundOperationsStore();
    const mockFetch = createMockFetch([makeJobResponse()]);

    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    // At 1000ms — no call yet
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(mockFetch).not.toHaveBeenCalled();

    // At 2000ms — first call
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('treats non-ok HTTP response as a failure', async () => {
    const store = createBackgroundOperationsStore();
    const mockFetch = vi.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({}),
    }) as unknown as Response);

    const { result } = renderHook(() =>
      useEcusPolling({ store, fetchFn: mockFetch, interval: 1000, maxRetries: 3 }),
    );

    act(() => {
      result.current.startPolling('job-1');
    });

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current.retryCount).toBe(1);
  });
});
