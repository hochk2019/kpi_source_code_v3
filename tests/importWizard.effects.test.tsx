import { act, renderHook } from '@testing-library/react';
import { useReducer } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportApiError } from '@/components/importWorkspace/importApiErrors';
import { useImportWizardEffects } from '@/components/importWorkspace/importWizard/useImportWizardEffects';
import { jobFailureError } from '@/components/importWorkspace/importWizard/useImportWizardCommitEffects';
import {
  createInitialWizardState,
  type ImportWizardEvent,
} from '@/components/importWorkspace/importWizard/importWizardMachine';
import { importWizardReducer } from '@/components/importWorkspace/importWizard/importWizardReducer';
import { ACTIVE_IMPORT_JOB_KEY } from '@/components/importWorkspace/importWizard/activeImportJobStorage';
import type {
  ImportCommitResult,
  ImportJob,
  ImportPreview,
} from '@/components/importWorkspace/importWorkspaceTypes';
import { backgroundOperationsStore } from '@/lib/backgroundOperationsStore';

const mocks = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  readImportWorkbook: vi.fn(),
  mapSheetRows: vi.fn(),
}));

vi.mock('@/shared/toast', () => ({ toast: mocks.toast }));
vi.mock('@/components/importWorkspace/importWizard/excelImportParsing', async () => {
  const actual = await vi.importActual<typeof import('@/components/importWorkspace/importWizard/excelImportParsing')>(
    '@/components/importWorkspace/importWizard/excelImportParsing',
  );
  return { ...actual, readImportWorkbook: mocks.readImportWorkbook, mapSheetRows: mocks.mapSheetRows };
});

const preview = (over: Partial<ImportPreview> = {}): ImportPreview => ({
  source: 'file',
  summary: { received: 5000, toInsert: 3, toUpdate: 1, unchanged: 0, reviewLocked: 0, invalid: 0, filteredByTaxCode: 0, unassigned: 0, newTaxCodes: 0 },
  rows: [], rowsTruncated: false, limited: false, issues: [], issuesTruncated: false,
  fetched: 320, range: { from: '', to: '' }, previewHash: 'hash-1', ...over,
});
const result: ImportCommitResult = {
  fetched: 5, imported: 3, updated: 1, skipped: 1, reviewLocked: 0, runAt: '', actor: 'a', reason: '',
};
const makeJob = (status: ImportJob['status'], over: Partial<ImportJob> = {}): ImportJob => ({
  id: 'job-1', source: 'ecus', status, actor: 'a', reason: '', fileName: null, rowCount: null,
  from: '', to: '', includeTaxCodes: [], excludeTaxCodes: [], createdAt: '', updatedAt: '',
  startedAt: null, finishedAt: null, result: null, error: null, ...over,
});

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
};

function makeApi() {
  return {
    previewFile: vi.fn(async () => preview()),
    previewEcus: vi.fn(async () => preview({ source: 'ecus' })),
    commitFile: vi.fn(async () => result),
    commitEcus: vi.fn(async () => makeJob('queued')),
    readJob: vi.fn(async () => makeJob('completed', { result })),
    readEcusStatus: vi.fn(async () => ({
      backend: { ok: true, state: 'ok', checkedAt: '2026-05-01T00:00:00Z' },
      database: { ok: true },
      config: { includeTaxCodes: ['0101234567'], connection: { server: 's', database: 'd' } },
    })),
  };
}

function setup(access: { canUploadFile: boolean; canSyncEcus: boolean }, api = makeApi()) {
  const onCommitted = vi.fn(async () => undefined);
  const announce = vi.fn();
  const hook = renderHook(() => {
    const [state, dispatch] = useReducer(
      (s: ReturnType<typeof createInitialWizardState>, e: ImportWizardEvent) => importWizardReducer(s, e, access),
      access,
      (a) => createInitialWizardState(a),
    );
    const effects = useImportWizardEffects(state, dispatch, { api, onCommitted, announce });
    return { state, dispatch, ...effects };
  });
  const send = async (event: ImportWizardEvent) => {
    await act(async () => { hook.result.current.dispatch(event); await vi.advanceTimersByTimeAsync(0); });
  };
  const flush = async (ms = 0) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
  return { ...hook, api, onCommitted, announce, send, flush };
}

const bigRows = Array.from({ length: 5000 }, (_, i) => ({ so_tk: String(i), source_row_number: i + 2 }));

async function loadFile(h: ReturnType<typeof setup>) {
  mocks.readImportWorkbook.mockResolvedValue({ fileName: 'a.xlsx', fileSize: 10, sheetName: 'S', sheetRows: bigRows });
  mocks.mapSheetRows.mockReturnValue(bigRows);
  await act(async () => {
    await h.result.current.handleFileChosen(new File(['x'], 'a.xlsx'));
    await vi.advanceTimersByTimeAsync(0);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-05-10T10:00:00'));
  sessionStorage.clear();
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
});
afterEach(() => {
  vi.useRealTimers();
  backgroundOperationsStore.clear();
  Object.values(mocks.toast).forEach((m) => m.mockReset());
  mocks.readImportWorkbook.mockReset();
  mocks.mapSheetRows.mockReset();
});

describe('useImportWizardEffects: nguồn Excel', () => {
  it('file 5.000 dòng phát đúng 1 file-preview và 1 file-commit; onCommitted 1 lần trước toast', async () => {
    const h = setup({ canUploadFile: true, canSyncEcus: false });
    await loadFile(h);
    expect(h.result.current.state.status).toBe('sourceReady');
    expect(h.result.current.state.file?.rows).toHaveLength(5000);

    await h.send({ type: 'SUBMIT_SOURCE' });
    expect(h.api.previewFile).toHaveBeenCalledTimes(1);
    const previewBody = (h.api.previewFile.mock.calls[0] as unknown[])[0] as { rows: unknown[]; rowsLimit: number; fileName: string };
    expect(previewBody.rows).toHaveLength(5000);
    expect(previewBody.rowsLimit).toBe(2000);
    expect(previewBody.fileName).toBe('a.xlsx');
    expect(h.result.current.state.status).toBe('review');

    await h.send({ type: 'GO_CONFIRM' });
    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    expect(h.api.commitFile).toHaveBeenCalledTimes(1);
    expect((h.api.commitFile.mock.calls[0] as unknown[])[0]).toMatchObject({ previewHash: 'hash-1', fileName: 'a.xlsx', autoAssignStaff: true });
    expect(h.result.current.state.status).toBe('done');
    expect(h.onCommitted).toHaveBeenCalledTimes(1);
    expect(mocks.toast.success).toHaveBeenCalledTimes(1);
    expect(mocks.toast.success.mock.calls[0][1]).toEqual({ prefix: false });
    expect(h.announce).toHaveBeenCalled();
    expect(h.api.previewFile).toHaveBeenCalledTimes(1);
  });

  it('wizard map sheet với autoAssignStaff: false dù checkbox mặc định đang bật', async () => {
    const h = setup({ canUploadFile: true, canSyncEcus: false });

    await loadFile(h);

    expect(h.result.current.state.options.autoAssignStaff).toBe(true);
    expect(mocks.mapSheetRows).toHaveBeenCalledTimes(1);
    expect(mocks.mapSheetRows).toHaveBeenCalledWith(bigRows, { autoAssignStaff: false });
  });

  it('đổi "Tự gán" ở bước xác nhận map lại sheet với autoAssignStaff: false, gọi lại file-preview và gửi option trong preview/commit', async () => {
    const h = setup({ canUploadFile: true, canSyncEcus: false });
    await loadFile(h);
    await h.send({ type: 'SUBMIT_SOURCE' });
    expect((h.api.previewFile.mock.calls[0] as unknown[])[0]).toMatchObject({ autoAssignStaff: true });
    await h.send({ type: 'GO_CONFIRM' });

    mocks.mapSheetRows.mockClear();
    await h.send({ type: 'OPTIONS_CHANGED', options: { autoAssignStaff: false } });

    expect(mocks.mapSheetRows).toHaveBeenCalledTimes(1);
    expect(mocks.mapSheetRows).toHaveBeenCalledWith(bigRows, { autoAssignStaff: false });
    expect(h.api.previewFile).toHaveBeenCalledTimes(2);
    expect((h.api.previewFile.mock.calls[1] as unknown[])[0]).toMatchObject({ autoAssignStaff: false });
    expect(h.result.current.state.status).toBe('confirm');

    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    expect((h.api.commitFile.mock.calls[0] as unknown[])[0]).toMatchObject({ autoAssignStaff: false, restoreDeleted: true });
  });

  it('H6: bỏ chọn restoreDeleted ở file → commitFile nhận restoreDeleted: false và không gọi lại file-preview', async () => {
    const h = setup({ canUploadFile: true, canSyncEcus: false });
    await loadFile(h);
    await h.send({ type: 'SUBMIT_SOURCE' });
    await h.send({ type: 'GO_CONFIRM' });
    await h.send({ type: 'OPTIONS_CHANGED', options: { restoreDeleted: false } });
    expect(h.api.previewFile).toHaveBeenCalledTimes(1);
    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    expect((h.api.commitFile.mock.calls[0] as unknown[])[0]).toMatchObject({ restoreDeleted: false });
  });

  it('file bị từ chối khi parse → FILE_REJECTED với lỗi parse', async () => {
    const { ImportParseError } = await vi.importActual<typeof import('@/components/importWorkspace/importWizard/excelImportParsing')>(
      '@/components/importWorkspace/importWizard/excelImportParsing',
    );
    mocks.readImportWorkbook.mockRejectedValue(new ImportParseError({ stage: 'parse', code: 'file_type', message: 'x' }));
    const h = setup({ canUploadFile: true, canSyncEcus: false });
    await act(async () => { await h.result.current.handleFileChosen(new File(['x'], 'a.xls')); await vi.advanceTimersByTimeAsync(0); });
    expect(h.result.current.state.status).toBe('idle');
    expect(h.result.current.state.error?.code).toBe('file_type');
  });

  it('phản hồi preview đến sau khi hủy bị bỏ qua', async () => {
    const d = deferred<ImportPreview>();
    const api = makeApi();
    api.previewFile.mockReturnValue(d.promise);
    const h = setup({ canUploadFile: true, canSyncEcus: false }, api);
    await loadFile(h);
    await h.send({ type: 'SUBMIT_SOURCE' });
    expect(h.result.current.state.status).toBe('validating');
    await h.send({ type: 'CANCEL_PREVIEW' });
    await act(async () => { d.resolve(preview()); await vi.advanceTimersByTimeAsync(0); });
    expect(h.result.current.state.status).toBe('sourceReady');
    expect(h.result.current.state.preview).toBeNull();
  });

  it('lỗi 409 khi ghi file → failed với preview_stale', async () => {
    const api = makeApi();
    api.commitFile.mockRejectedValue(new ImportApiError(409, '', 'stale'));
    const h = setup({ canUploadFile: true, canSyncEcus: false }, api);
    await loadFile(h);
    await h.send({ type: 'SUBMIT_SOURCE' });
    await h.send({ type: 'GO_CONFIRM' });
    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    expect(h.result.current.state.status).toBe('failed');
    expect(h.result.current.state.error).toMatchObject({ stage: 'commit', code: 'preview_stale', status: 409 });
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });
});

describe('jobFailureError', () => {
  it('B15: chuyển job.error.stage sang failedStage, giữ nguyên stage = commit', () => {
    const e = jobFailureError(makeJob('failed', { error: { message: 'm', code: 'c', stage: 'planning' } }));
    expect(e.failedStage).toBe('planning');
    expect(e).toMatchObject({ stage: 'commit', code: 'c', message: 'm' });
  });

  it('không có error.stage → không có failedStage', () => {
    expect(jobFailureError(makeJob('failed', { error: { message: 'm', code: 'c' } })).failedStage).toBeUndefined();
    expect(jobFailureError(makeJob('failed', { error: null }))).toMatchObject({ code: 'job_failed' });
  });

  it('preview_stale vẫn dùng câu previewStale và mang failedStage nếu có', () => {
    const e = jobFailureError(makeJob('failed', { error: { message: 'x', code: 'preview_stale', stage: 'querying' } }));
    expect(e.code).toBe('preview_stale');
    expect(e.failedStage).toBe('querying');
  });
});

describe('useImportWizardEffects: nguồn ECUS', () => {
  const ecus = { canUploadFile: false, canSyncEcus: true };

  it('nạp MST mặc định + trạng thái kết nối từ readEcusStatus', async () => {
    const h = setup(ecus);
    await h.flush();
    expect(h.api.readEcusStatus).toHaveBeenCalledTimes(1);
    expect(h.result.current.connection.state).toBe('ready');
    expect(h.result.current.state.ecus.includeTaxCodes).toEqual(['0101234567']);
  });

  it('preview + commit async gửi from/to, previewHash; lưu job; poll tới completed', async () => {
    const h = setup(ecus);
    await h.flush();
    const { from, to } = h.result.current.state.ecus;
    await h.send({ type: 'SUBMIT_SOURCE' });
    expect(h.api.previewEcus).toHaveBeenCalledWith(
      { from, to, includeTaxCodes: ['0101234567'], rowsLimit: 2000 }, expect.anything(),
    );
    await h.send({ type: 'GO_CONFIRM' });
    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    expect(h.api.commitEcus).toHaveBeenCalledTimes(1);
    expect((h.api.commitEcus.mock.calls[0] as unknown[])[0]).toMatchObject({
      from, to, async: true, previewHash: 'hash-1', fetchedTotal: 320, restoreDeleted: false,
    });
    expect(h.result.current.state.job?.id).toBe('job-1');
    expect(sessionStorage.getItem(ACTIVE_IMPORT_JOB_KEY)).toContain('job-1');
    expect(h.api.readJob).not.toHaveBeenCalled();

    await h.flush(1000);
    expect(h.api.readJob).toHaveBeenCalledTimes(1);
    expect(h.result.current.state.status).toBe('done');
    expect(sessionStorage.getItem(ACTIVE_IMPORT_JOB_KEY)).toBeNull();
    expect(h.onCommitted).toHaveBeenCalledTimes(1);
    expect(mocks.toast.success.mock.calls[0][1]).toEqual({ prefix: false });
  });

  it('"Chạy nền" đăng ký backgroundOperationsStore và complete khi xong', async () => {
    const api = makeApi();
    api.readJob.mockResolvedValueOnce(makeJob('running')).mockResolvedValue(makeJob('completed', { result }));
    const h = setup(ecus, api);
    await h.flush();
    await h.send({ type: 'SUBMIT_SOURCE' });
    await h.send({ type: 'GO_CONFIRM' });
    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    await h.send({ type: 'RUN_IN_BACKGROUND' });
    const ops = backgroundOperationsStore.getSnapshot();
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ id: 'job-1', kind: 'sync', status: 'running' });
    expect(mocks.toast.info.mock.calls[0][1]).toEqual({ prefix: false });

    await h.flush(1000);
    expect(h.result.current.state.status).toBe('committing');
    await h.flush(2000);
    expect(h.result.current.state.status).toBe('done');
    expect(backgroundOperationsStore.getSnapshot()[0].status).toBe('success');
  });

  it('job failed khi chạy nền → failed, toast lỗi, complete(error)', async () => {
    const api = makeApi();
    api.readJob.mockResolvedValue(makeJob('failed', { error: { message: 'boom', code: 'preview_stale' } }));
    const h = setup(ecus, api);
    await h.flush();
    await h.send({ type: 'SUBMIT_SOURCE' });
    await h.send({ type: 'GO_CONFIRM' });
    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    await h.send({ type: 'RUN_IN_BACKGROUND' });
    await h.flush(1000);
    expect(h.result.current.state.status).toBe('failed');
    expect(h.result.current.state.error?.code).toBe('preview_stale');
    expect(mocks.toast.error).toHaveBeenCalledTimes(1);
    expect(mocks.toast.error.mock.calls[0][1]).toEqual({ prefix: false });
    expect(backgroundOperationsStore.getSnapshot()[0].status).toBe('error');
  });

  it('B16: poller onUpdate nhận job có detail → JOB_UPDATED mang detail vào state.job', async () => {
    const api = makeApi();
    const detail = { stage: 'writing' as const, written: 25, total: 60 };
    api.readJob
      .mockResolvedValueOnce(makeJob('running', { step: 'writing', progress: 0.49, detail }))
      .mockResolvedValue(makeJob('completed', { result }));
    const h = setup(ecus, api);
    await h.flush();
    await h.send({ type: 'SUBMIT_SOURCE' });
    await h.send({ type: 'GO_CONFIRM' });
    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    await h.flush(1000);
    expect(h.result.current.state.status).toBe('committing');
    expect(h.result.current.state.job).toMatchObject({ id: 'job-1', step: 'writing', progress: 0.49, detail });
  });

  it('B16: detail.fromSnapshot của một lần poll được giữ lại ở lần poll sau (không có detail.fromSnapshot)', async () => {
    const api = makeApi();
    api.readJob
      .mockResolvedValueOnce(makeJob('running', { step: 'planning', detail: { stage: 'planning', fromSnapshot: true } }))
      .mockResolvedValueOnce(makeJob('running', { step: 'writing', detail: { stage: 'writing', written: 1, total: 2 } }))
      .mockResolvedValue(makeJob('completed', { result }));
    const h = setup(ecus, api);
    await h.flush();
    await h.send({ type: 'SUBMIT_SOURCE' });
    await h.send({ type: 'GO_CONFIRM' });
    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    await h.flush(1000);
    expect(h.result.current.state.job?.fromSnapshot).toBe(true);
    await h.flush(2000);
    expect(h.result.current.state.job).toMatchObject({ step: 'writing', fromSnapshot: true });
    expect(h.result.current.state.job?.detail?.stage).toBe('writing');
  });

  it('job thất bại có error.stage → state.error.failedStage (B15 qua poll)', async () => {
    const api = makeApi();
    api.readJob.mockResolvedValue(makeJob('failed', { error: { message: 'boom', code: 'x', stage: 'writing' } }));
    const h = setup(ecus, api);
    await h.flush();
    await h.send({ type: 'SUBMIT_SOURCE' });
    await h.send({ type: 'GO_CONFIRM' });
    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    await h.flush(1000);
    expect(h.result.current.state.status).toBe('failed');
    expect(h.result.current.state.error).toMatchObject({ stage: 'commit', code: 'x', failedStage: 'writing' });
  });

  it('RESUME_JOB tiếp tục poll job đã lưu', async () => {
    const h = setup(ecus);
    await h.flush();
    await h.send({ type: 'RESUME_JOB', job: makeJob('running', { id: 'job-9' }), now: Date.now() });
    await h.flush(1000);
    expect(h.api.readJob).toHaveBeenCalledWith('job-9', expect.anything());
    expect(h.result.current.state.status).toBe('done');
  });

  it('unmount hủy request commit đang chờ; phản hồi muộn không làm đổi state', async () => {
    const d = deferred<ImportJob>();
    const api = makeApi();
    api.commitEcus.mockReturnValue(d.promise);
    const h = setup(ecus, api);
    await h.flush();
    await h.send({ type: 'SUBMIT_SOURCE' });
    await h.send({ type: 'GO_CONFIRM' });
    await h.send({ type: 'OPEN_CONFIRM_DIALOG' });
    await h.send({ type: 'COMMIT_START', now: Date.now() });
    const signal = (api.commitEcus.mock.calls[0] as unknown[])[1] as AbortSignal;
    h.unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => { d.resolve(makeJob('queued')); await vi.advanceTimersByTimeAsync(0); });
    expect(sessionStorage.getItem(ACTIVE_IMPORT_JOB_KEY)).toBeNull();
  });
});
