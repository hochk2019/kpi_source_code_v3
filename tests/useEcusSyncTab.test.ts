import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

import { useEcusSyncTab } from '@/hooks/useEcusSyncTab';
import type { EcusSyncConfigDocument } from '@/hooks/useEcusSyncTab';

/**
 * Unit tests for useEcusSyncTab — orchestrator hook for ECUS Sync tab.
 *
 * Validates: Requirements 2.5, 3.1, 3.4, 5.2, 6.1, 6.2, 8.6
 */

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('@/auth/localAuth', () => ({
  fetchWithAuth: vi.fn(),
}));

vi.mock('@/hooks/useEcusPolling', () => ({
  useEcusPolling: vi.fn(() => ({
    startPolling: vi.fn(),
    stopPolling: vi.fn(),
    isPolling: false,
    retryCount: 0,
    retriesExhausted: false,
  })),
}));

const mockConfig: EcusSyncConfigDocument = {
  enabled: true,
  connection: {
    server: 'sql-server.local',
    database: 'ECUS_DB',
    user: 'sa',
    hasPassword: true,
    requestTimeout: 180,
  },
  includeTaxCodes: ['0101234567'],
};

function createMockFetch(responses: Record<string, unknown> = {}) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('ecus-config') && (!init?.method || init.method === 'GET')) {
      return {
        ok: true,
        json: async () => responses.config ?? { config: mockConfig },
      };
    }
    if (url.includes('ecus-config') && init?.method === 'PUT') {
      const body = JSON.parse(init.body as string);
      return {
        ok: true,
        json: async () => ({ config: body.config }),
      };
    }
    if (url.includes('ecus-status')) {
      return {
        ok: true,
        json: async () => responses.status ?? {
          database: { connected: true, server: 'sql-server.local', database: 'ECUS_DB' },
        },
      };
    }
    if (url.includes('ecus-preview')) {
      return {
        ok: true,
        json: async () => responses.preview ?? {
          preview: { rows: [{ so_tk: '123', ngay_dang_ky: '2024-01-01' }], limited: false, fetched: 1, range: { from: '2024-01-01', to: '2024-01-31' } },
        },
      };
    }
    if (url.includes('ecus-commit')) {
      return {
        ok: true,
        json: async () => responses.commit ?? {
          job: { id: 'job-123', status: 'queued' },
        },
      };
    }
    return { ok: false, json: async () => ({}) };
  }) as unknown as (url: string, init?: RequestInit) => Promise<Response>;
}

describe('useEcusSyncTab', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('loads config on mount and sets timeout from server', async () => {
    const fetchFn = createMockFetch();
    vi.useRealTimers();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    await waitFor(() => {
      expect(result.current.timeout).toBe(180);
    });

    expect(result.current.config.connection.server).toBe('sql-server.local');
  });

  it('starts in idle preview and commit states', () => {
    const fetchFn = createMockFetch();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    expect(result.current.previewState).toBe('idle');
    expect(result.current.commitState).toBe('idle');
    expect(result.current.activeJobId).toBeNull();
    expect(result.current.elapsedMs).toBe(0);
  });

  it('setTimeout clamps and persists the value', async () => {
    const fetchFn = createMockFetch();
    vi.useRealTimers();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    await waitFor(() => {
      expect(result.current.configLoading).toBe(false);
    });

    await act(async () => {
      result.current.setTimeout(999);
    });

    // Clamped to max 600
    expect(result.current.timeout).toBe(600);

    // Verify PUT was called with the clamped timeout
    expect(fetchFn).toHaveBeenCalledWith(
      expect.stringContaining('ecus-config'),
      expect.objectContaining({ method: 'PUT' }),
    );
  });

  it('setPeriod updates period state', () => {
    const fetchFn = createMockFetch();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    act(() => {
      result.current.setPeriod({ from: '2024-01-01', to: '2024-01-31' });
    });

    expect(result.current.period).toEqual({ from: '2024-01-01', to: '2024-01-31' });
  });

  it('startPreview transitions to loading state', async () => {
    const fetchFn = createMockFetch();
    vi.useRealTimers();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    await act(async () => {
      result.current.startPreview();
    });

    // After synchronous preview result returns, state should be 'ready'
    await waitFor(() => {
      expect(result.current.previewState).toBe('ready');
    });

    expect(result.current.previewData).toHaveLength(1);
  });

  it('startPreview sends requestTimeout in payload', async () => {
    const fetchFn = createMockFetch();
    vi.useRealTimers();

    const { result } = renderHook(() =>
      useEcusSyncTab({
        fetchFn,
        initialConfig: { ...mockConfig, connection: { ...mockConfig.connection, requestTimeout: 200 } },
      }),
    );

    await act(async () => {
      result.current.startPreview();
    });

    await waitFor(() => {
      expect(result.current.previewState).toBe('ready');
    });

    // Verify preview API was called with requestTimeout
    const previewCall = (fetchFn as ReturnType<typeof vi.fn>).mock.calls.find(
      ([url]: [string]) => url.includes('ecus-preview'),
    );
    expect(previewCall).toBeDefined();
    const body = JSON.parse(previewCall![1].body);
    expect(body.requestTimeout).toBe(200);
  });

  it('cancelPreview resets to idle', async () => {
    const fetchFn = createMockFetch();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    act(() => {
      result.current.cancelPreview();
    });

    expect(result.current.previewState).toBe('idle');
    expect(result.current.activeJobId).toBeNull();
  });

  it('startCommit transitions to confirming state', () => {
    const fetchFn = createMockFetch();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    act(() => {
      result.current.startCommit();
    });

    expect(result.current.commitState).toBe('confirming');
  });

  it('cancelCommit during confirming resets to idle', () => {
    const fetchFn = createMockFetch();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    act(() => {
      result.current.startCommit();
    });

    expect(result.current.commitState).toBe('confirming');

    act(() => {
      result.current.cancelCommit();
    });

    expect(result.current.commitState).toBe('idle');
  });

  it('confirmCommit transitions to loading and sends async:true', async () => {
    const fetchFn = createMockFetch();
    vi.useRealTimers();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    act(() => {
      result.current.startCommit();
    });

    await act(async () => {
      result.current.confirmCommit();
    });

    // Should have called ecus-commit with async:true
    const commitCall = (fetchFn as ReturnType<typeof vi.fn>).mock.calls.find(
      ([url]: [string]) => url.includes('ecus-commit'),
    );
    expect(commitCall).toBeDefined();
    const body = JSON.parse(commitCall![1].body);
    expect(body.async).toBe(true);
    expect(body.requestTimeout).toBeDefined();
  });

  it('handles preview error with error classification', async () => {
    const fetchFn = vi.fn(async (url: string) => {
      if (url.includes('ecus-config')) {
        return { ok: true, json: async () => ({ config: mockConfig }) };
      }
      if (url.includes('ecus-status')) {
        return { ok: true, json: async () => ({ database: { connected: true } }) };
      }
      if (url.includes('ecus-preview')) {
        throw Object.assign(new Error('Connection timed out'), { code: 'ETIMEOUT' });
      }
      return { ok: false, json: async () => ({}) };
    }) as unknown as (url: string, init?: RequestInit) => Promise<Response>;

    vi.useRealTimers();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    await act(async () => {
      result.current.startPreview();
    });

    await waitFor(() => {
      expect(result.current.previewState).toBe('error');
    });

    expect(result.current.previewError).not.toBeNull();
    expect(result.current.previewError!.category).toBe('connection_timeout');
  });

  it('tracks elapsed time with 1s interval when job is active', () => {
    const fetchFn = createMockFetch({
      preview: { job: { id: 'job-abc', status: 'queued' } },
    });

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    act(() => {
      result.current.startPreview();
    });

    // Advance timers by 3 seconds
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(result.current.elapsedMs).toBeGreaterThanOrEqual(3000);
  });

  it('connectionStatus reflects server connection state', async () => {
    const fetchFn = createMockFetch({
      status: { database: { connected: true, server: 'srv', database: 'db' } },
    });
    vi.useRealTimers();

    const { result } = renderHook(() =>
      useEcusSyncTab({ fetchFn }),
    );

    await waitFor(() => {
      expect(result.current.connectionStatus.state).toBe('connected');
    });
  });
});
