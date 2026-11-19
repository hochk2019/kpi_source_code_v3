import { describe, it, vi, beforeEach, afterEach, expect } from 'vitest';
import fc from 'fast-check';
import { act, renderHook } from '@testing-library/react';
import { RETRY_DELAYS_MS, useImportJobPoller } from '@/components/importWorkspace/importWizard/useImportJobPoller';
import type { ImportJob, ImportJobStatus } from '@/components/importWorkspace/importWorkspaceTypes';

// Thay thế ecusPollingTerminalStatus (P7) và ecusPollingRetryBound (P8) cho useImportJobPoller.
// Validates: Requirements 4.3, 4.6

const makeJob = (status: ImportJobStatus): ImportJob => ({
  id: 'job-1', source: 'ecus', status, actor: 'a', reason: '', fileName: null, rowCount: null,
  from: '', to: '', includeTaxCodes: [], excludeTaxCodes: [], createdAt: '', updatedAt: '',
  startedAt: null, finishedAt: null, result: null, error: null,
});
const flush = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };

describe('useImportJobPoller properties', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('trạng thái terminal dừng poll sau lần đọc đó', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom<ImportJobStatus>('completed', 'failed'),
        fc.integer({ min: 0, max: 4 }),
        async (terminal, runningCount) => {
          let calls = 0;
          const readJob = vi.fn(async () => makeJob(++calls <= runningCount ? 'running' : terminal));
          const onTerminal = vi.fn();
          const { result, unmount } = renderHook(() =>
            useImportJobPoller({ readJob, onUpdate: vi.fn(), onTerminal, onGiveUp: vi.fn() }));
          act(() => result.current.start('job-1', Date.now()));
          await flush(60_000);
          const ok = readJob.mock.calls.length === runningCount + 1
            && onTerminal.mock.calls.length === 1 && !result.current.polling;
          unmount();
          return ok;
        },
      ),
      { numRuns: 15 },
    );
  });

  it('lỗi liên tiếp không quá 1 + 3 lần đọc rồi onGiveUp(poll_failed)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 2 }), async (successesBefore) => {
        let calls = 0;
        const readJob = vi.fn(async () => {
          if (++calls <= successesBefore) return makeJob('running');
          throw new Error('network');
        });
        const onGiveUp = vi.fn();
        const { result, unmount } = renderHook(() =>
          useImportJobPoller({ readJob, onUpdate: vi.fn(), onTerminal: vi.fn(), onGiveUp }));
        act(() => result.current.start('job-1', Date.now()));
        await flush(120_000);
        const ok = readJob.mock.calls.length === successesBefore + 1 + RETRY_DELAYS_MS.length
          && onGiveUp.mock.calls.length === 1
          && onGiveUp.mock.calls[0][0].code === 'poll_failed'
          && !result.current.polling;
        unmount();
        return ok;
      }),
      { numRuns: 9 },
    );
    expect(RETRY_DELAYS_MS.length).toBe(3);
  });
});
