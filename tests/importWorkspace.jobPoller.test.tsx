import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportApiError } from '@/components/importWorkspace/importApiErrors';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import {
  nextPollDelay,
  useImportJobPoller,
} from '@/components/importWorkspace/importWizard/useImportJobPoller';
import type { ImportJob, ImportJobStatus } from '@/components/importWorkspace/importWorkspaceTypes';

const makeJob = (status: ImportJobStatus): ImportJob => ({
  id: 'job-1', source: 'ecus', status, actor: 'a', reason: '', fileName: null, rowCount: null,
  from: '', to: '', includeTaxCodes: [], excludeTaxCodes: [], createdAt: '', updatedAt: '',
  startedAt: null, finishedAt: null, result: null, error: null,
});

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
};

const flush = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };

function setup(readJob: (id: string, signal: AbortSignal) => Promise<ImportJob>) {
  const handlers = { onUpdate: vi.fn(), onTerminal: vi.fn(), onGiveUp: vi.fn() };
  const hook = renderHook(() => useImportJobPoller({ readJob, ...handlers }));
  act(() => hook.result.current.start('job-1', Date.now()));
  return { ...hook, ...handlers };
}

describe('nextPollDelay', () => {
  it('lịch 2s / 5s / 10s theo elapsed', () => {
    expect(nextPollDelay(0)).toBe(2000);
    expect(nextPollDelay(29_999)).toBe(2000);
    expect(nextPollDelay(30_000)).toBe(5000);
    expect(nextPollDelay(299_999)).toBe(5000);
    expect(nextPollDelay(300_000)).toBe(10000);
    expect(nextPollDelay(2 * 3600_000)).toBe(10000);
  });
});

describe('useImportJobPoller', () => {
  beforeEach(() => { vi.useFakeTimers(); setVisibility('visible'); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('poll lần đầu sau 1s rồi 2s, 5s, 10s theo elapsed; không dùng setInterval', async () => {
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');
    const readJob = vi.fn(async () => makeJob('running'));
    const { result, onUpdate } = setup(readJob);
    expect(result.current.polling).toBe(true);
    await flush(999);
    expect(readJob).not.toHaveBeenCalled();
    await flush(1);
    expect(readJob).toHaveBeenCalledTimes(1); // t=1s
    await flush(1999);
    expect(readJob).toHaveBeenCalledTimes(1);
    await flush(1);
    expect(readJob).toHaveBeenCalledTimes(2); // t=3s
    await flush(2000 * 13); // t=29s → còn trong cửa sổ 2s
    expect(readJob).toHaveBeenCalledTimes(15);
    expect(onUpdate).toHaveBeenCalledTimes(15);
    expect(setIntervalSpy).not.toHaveBeenCalled();
  });

  it('chuyển sang 5s sau 30s và 10s sau 5 phút', async () => {
    const times: number[] = [];
    const t0 = Date.now();
    const readJob = vi.fn(async () => { times.push(Date.now() - t0); return makeJob('running'); });
    setup(readJob);
    await flush(6 * 60_000);
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    const at = (elapsed: number) => gaps[times.slice(1).findIndex((t) => t > elapsed)];
    expect(at(10_000)).toBe(2000);
    expect(at(60_000)).toBe(5000);
    expect(at(330_000)).toBe(10000);
  });

  it('số lần poll trong 5 phút đầu ≤ 70', async () => {
    const readJob = vi.fn(async () => makeJob('running'));
    setup(readJob);
    await flush(5 * 60_000);
    expect(readJob.mock.calls.length).toBeLessThanOrEqual(70);
    expect(readJob.mock.calls.length).toBeGreaterThan(40);
  });

  it('lỗi liên tiếp: retry 2s/4s/8s rồi onGiveUp(poll_failed)', async () => {
    const readJob = vi.fn(async () => { throw new TypeError('fetch failed'); });
    const { onGiveUp, result } = setup(readJob);
    await flush(1000);
    expect(readJob).toHaveBeenCalledTimes(1);
    await flush(1999); expect(readJob).toHaveBeenCalledTimes(1);
    await flush(1); expect(readJob).toHaveBeenCalledTimes(2);
    await flush(3999); expect(readJob).toHaveBeenCalledTimes(2);
    await flush(1); expect(readJob).toHaveBeenCalledTimes(3);
    await flush(7999); expect(readJob).toHaveBeenCalledTimes(3);
    expect(onGiveUp).not.toHaveBeenCalled();
    await flush(1); expect(readJob).toHaveBeenCalledTimes(4);
    expect(onGiveUp).toHaveBeenCalledTimes(1);
    expect(onGiveUp).toHaveBeenCalledWith({ stage: 'poll', code: 'poll_failed', message: IMPORT_COPY.errors.pollFailed });
    expect(result.current.polling).toBe(false);
    await flush(60_000);
    expect(readJob).toHaveBeenCalledTimes(4);
  });

  it('một lần thành công reset bộ đếm lỗi', async () => {
    let call = 0;
    const readJob = vi.fn(async () => {
      call += 1;
      if (call === 3 || call === 4 || call === 6 || call === 7 || call === 8) throw new ImportApiError(503, 'x', 'x');
      return makeJob('running');
    });
    const { onGiveUp } = setup(readJob);
    await flush(7000); // t=1s,3s ok; t=5s,7s lỗi (2 lỗi liên tiếp)
    expect(readJob).toHaveBeenCalledTimes(4);
    await flush(4000); // t=11s: call 5 thành công → reset
    expect(readJob).toHaveBeenCalledTimes(5);
    await flush(8000); // t=13s,15s,19s: call 6,7,8 lỗi (3 lỗi liên tiếp)
    expect(readJob).toHaveBeenCalledTimes(8);
    await flush(8000); // t=27s: call 9 thành công, chưa bỏ cuộc
    expect(readJob).toHaveBeenCalledTimes(9);
    expect(onGiveUp).not.toHaveBeenCalled();
  });

  it('404 → onGiveUp(job_not_found) ngay, không retry', async () => {
    const readJob = vi.fn(async () => { throw new ImportApiError(404, 'not_found', 'nf'); });
    const { onGiveUp } = setup(readJob);
    await flush(1000);
    expect(onGiveUp).toHaveBeenCalledWith({ stage: 'poll', code: 'job_not_found', message: IMPORT_COPY.errors.jobNotFound });
    await flush(60_000);
    expect(readJob).toHaveBeenCalledTimes(1);
  });

  it.each(['completed', 'failed'] as const)('dừng khi job %s và gọi onTerminal', async (status) => {
    const readJob = vi.fn()
      .mockResolvedValueOnce(makeJob('running'))
      .mockResolvedValue(makeJob(status));
    const { onTerminal, onUpdate, result } = setup(readJob);
    await flush(1000 + 2000);
    expect(readJob).toHaveBeenCalledTimes(2);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onTerminal).toHaveBeenCalledWith(expect.objectContaining({ status }));
    expect(result.current.polling).toBe(false);
    await flush(60_000);
    expect(readJob).toHaveBeenCalledTimes(2);
  });

  it('hidden không poll; visible poll lại ngay', async () => {
    const readJob = vi.fn(async () => makeJob('running'));
    setup(readJob);
    await flush(1000);
    expect(readJob).toHaveBeenCalledTimes(1);
    act(() => setVisibility('hidden'));
    await flush(60_000);
    expect(readJob).toHaveBeenCalledTimes(1);
    await act(async () => { setVisibility('visible'); await vi.advanceTimersByTimeAsync(0); });
    expect(readJob).toHaveBeenCalledTimes(2);
  });

  it('unmount abort request đang chạy và xóa timer', async () => {
    let signal: AbortSignal | undefined;
    const readJob = vi.fn((_id: string, s: AbortSignal) => { signal = s; return new Promise<ImportJob>(() => undefined); });
    const { unmount } = setup(readJob);
    await flush(1000);
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stop() xóa timer đang chờ', async () => {
    const readJob = vi.fn(async () => makeJob('running'));
    const { result } = setup(readJob);
    act(() => result.current.stop());
    expect(vi.getTimerCount()).toBe(0);
    await flush(10_000);
    expect(readJob).not.toHaveBeenCalled();
  });
});
