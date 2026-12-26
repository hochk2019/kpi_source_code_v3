import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  canGoBack,
  createInitialWizardState,
  hasWork,
  isSourceReady,
  isWizardBusy,
  stepOf,
  validateEcusParams,
  type ImportUiError,
  type ImportWizardState,
  type WizardStatus,
} from '@/components/importWorkspace/importWizard/importWizardMachine';
import { importWizardReducer } from '@/components/importWorkspace/importWizard/importWizardReducer';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import type { ImportPreview } from '@/components/importWorkspace/importWorkspaceTypes';

const NOW = new Date(2026, 4, 13, 15, 30); // 13/05/2026 giờ địa phương
const E = IMPORT_COPY.errors;

const previewWith = (toInsert: number, toUpdate: number): ImportPreview =>
  ({ summary: { toInsert, toUpdate } }) as unknown as ImportPreview;

describe('createInitialWizardState', () => {
  it('chỉ importUpload → nguồn file, status idle', () => {
    const s = createInitialWizardState({ canUploadFile: true, canSyncEcus: false }, NOW);
    expect(s.source).toBe('file');
    expect(s.status).toBe('idle');
    expect(s.options).toEqual({ autoAssignStaff: true, restoreDeleted: true, reason: '' });
    expect(s.reviewFilter).toBe('all');
    expect(s.revalidateTarget).toBe('review');
    expect(s.requestId).toBe(0);
    expect(s.fieldErrors).toEqual({});
  });

  it('chỉ ECUS → nguồn ecus, khoảng ngày mặc định hợp lệ → sourceReady', () => {
    const s = createInitialWizardState({ canUploadFile: false, canSyncEcus: true }, NOW);
    expect(s.source).toBe('ecus');
    expect(s.options.restoreDeleted).toBe(false);
    expect(s.status).toBe('sourceReady');
  });

  it('cả hai quyền → ưu tiên file; không quyền → source null', () => {
    expect(createInitialWizardState({ canUploadFile: true, canSyncEcus: true }, NOW).source).toBe('file');
    const none = createInitialWizardState({ canUploadFile: false, canSyncEcus: false }, NOW);
    expect(none.source).toBeNull();
    expect(none.status).toBe('idle');
  });

  it('from/to mặc định: 7 ngày tính cả hôm nay', () => {
    const s = createInitialWizardState({ canUploadFile: true, canSyncEcus: true }, NOW);
    expect(s.ecus).toEqual({ from: '2026-05-07', to: '2026-05-13', includeTaxCodes: [] });
  });

  it('ngày đầu tháng: from lùi sang tháng trước', () => {
    const s = createInitialWizardState({ canUploadFile: true, canSyncEcus: true }, new Date(2026, 2, 1, 0, 5));
    expect(s.ecus.from).toBe('2026-02-23');
    expect(s.ecus.to).toBe('2026-03-01');
  });
});

describe('validateEcusParams', () => {
  const today = '2026-05-13';
  it('hợp lệ → không lỗi', () => {
    expect(validateEcusParams({ from: '2026-05-07', to: '2026-05-13' }, today)).toEqual({});
  });
  it('trống → dateRequired cho từng trường', () => {
    expect(validateEcusParams({ from: '', to: '' }, today)).toEqual({ from: E.dateRequired, to: E.dateRequired });
    expect(validateEcusParams({ from: '', to: '2026-05-13' }, today)).toEqual({ from: E.dateRequired });
  });
  it('from > to → dateOrder gán vào to', () => {
    expect(validateEcusParams({ from: '2026-05-10', to: '2026-05-09' }, today)).toEqual({ to: E.dateOrder });
  });
  it('to > today → dateFuture', () => {
    expect(validateEcusParams({ from: '2026-05-12', to: '2026-05-14' }, today)).toEqual({ to: E.dateFuture });
  });
  it('quá 31 ngày → dateRangeTooLong gán vào from; đúng 31 ngày vẫn hợp lệ', () => {
    expect(validateEcusParams({ from: '2026-04-12', to: '2026-05-13' }, today)).toEqual({ from: E.dateRangeTooLong });
    expect(validateEcusParams({ from: '2026-04-13', to: '2026-05-13' }, today)).toEqual({});
  });
});

describe('stepOf', () => {
  const steps: Array<[WizardStatus, 'review' | 'confirm', 1 | 2 | 3 | 4]> = [
    ['idle', 'review', 1],
    ['parsing', 'review', 1],
    ['sourceReady', 'review', 1],
    ['validating', 'review', 1],
    ['validating', 'confirm', 3],
    ['review', 'review', 2],
    ['confirm', 'review', 3],
    ['confirmDialog', 'review', 3],
    ['committing', 'review', 4],
    ['done', 'review', 4],
    ['failed', 'review', 4],
  ];
  it.each(steps)('%s (revalidateTarget=%s) → bước %i', (status, revalidateTarget, step) => {
    expect(stepOf({ status, revalidateTarget })).toBe(step);
  });
});

describe('hasWork', () => {
  it('null hoặc không có insert/update → false', () => {
    expect(hasWork(null)).toBe(false);
    expect(hasWork(previewWith(0, 0))).toBe(false);
  });
  it('có insert hoặc update → true', () => {
    expect(hasWork(previewWith(1, 0))).toBe(true);
    expect(hasWork(previewWith(0, 2))).toBe(true);
  });
});

describe('isSourceReady', () => {
  const base = createInitialWizardState({ canUploadFile: true, canSyncEcus: true }, NOW);
  const file = { fileName: 'a.xlsx', fileSize: 1, sheetName: 'S', sheetRows: [], rows: [{ so_tk: '1' }] };
  it('file: cần file có ít nhất 1 dòng', () => {
    expect(isSourceReady({ ...base, source: 'file', file: null })).toBe(false);
    expect(isSourceReady({ ...base, source: 'file', file: { ...file, rows: [] } })).toBe(false);
    expect(isSourceReady({ ...base, source: 'file', file })).toBe(true);
  });
  it('ecus: theo validateEcusParams', () => {
    expect(isSourceReady({ ...base, source: 'ecus' }, '2026-05-13')).toBe(true);
    expect(isSourceReady({ ...base, source: 'ecus', ecus: { ...base.ecus, to: '' } }, '2026-05-13')).toBe(false);
  });
  it('source null → false', () => {
    expect(isSourceReady({ ...base, source: null })).toBe(false);
  });
});

describe('isWizardBusy', () => {
  it('parsing/validating luôn bận', () => {
    expect(isWizardBusy({ status: 'parsing', runInBackground: false })).toBe(true);
    expect(isWizardBusy({ status: 'validating', runInBackground: false })).toBe(true);
  });
  it('committing bận trừ khi runInBackground', () => {
    expect(isWizardBusy({ status: 'committing', runInBackground: false })).toBe(true);
    expect(isWizardBusy({ status: 'committing', runInBackground: true })).toBe(false);
  });
  it('trạng thái khác không bận', () => {
    for (const status of ['idle', 'sourceReady', 'review', 'confirm', 'confirmDialog', 'done', 'failed'] as const) {
      expect(isWizardBusy({ status, runInBackground: false })).toBe(false);
    }
  });
});

describe('canGoBack', () => {
  const err = (code: string): ImportUiError => ({ stage: 'commit', code, message: 'x' });
  const st = (status: ImportWizardState['status'], error: ImportUiError | null) => ({ status, error });
  it('review và confirm được quay lại', () => {
    expect(canGoBack(st('review', null))).toBe(true);
    expect(canGoBack(st('confirm', null))).toBe(true);
  });
  it('failed: được quay lại trừ preview_stale', () => {
    expect(canGoBack(st('failed', err('server_error')))).toBe(true);
    expect(canGoBack(st('failed', null))).toBe(true);
    expect(canGoBack(st('failed', err('preview_stale')))).toBe(false);
  });
  it('trạng thái khác không quay lại', () => {
    for (const status of ['idle', 'parsing', 'sourceReady', 'validating', 'confirmDialog', 'committing', 'done'] as const) {
      expect(canGoBack(st(status, null))).toBe(false);
    }
  });
});

describe('importWizardReducer', () => {
  const BOTH = { canUploadFile: true, canSyncEcus: true };
  const TODAY = '2026-05-13';
  const reduce = (s: ImportWizardState, e: Parameters<typeof importWizardReducer>[1], access = BOTH) =>
    importWizardReducer(s, e, access);
  const init = (access = BOTH) => createInitialWizardState(access, NOW);
  const err = (code: string, stage: ImportUiError['stage'] = 'commit'): ImportUiError => ({ stage, code, message: 'x' });
  const workbook = { fileName: 'a.xlsx', fileSize: 10, sheetName: 'S', sheetRows: [] };
  const rows = [{ so_tk: '1', source_row_number: 2 }];
  const withPreview = (over: Partial<ImportWizardState> = {}): ImportWizardState => ({
    ...init(),
    source: 'file',
    file: { ...workbook, rows },
    preview: previewWith(1, 0),
    ...over,
  });
  const fileReady = (): ImportWizardState => ({ ...init(), file: { ...workbook, rows }, status: 'sourceReady' });

  it('đổi nguồn hoặc kiểm tra lô ECUS mới không dùng lại lựa chọn khôi phục cũ', () => {
    const ecus = reduce(fileReady(), { type: 'SELECT_SOURCE', source: 'ecus', today: TODAY });
    expect(ecus.options.restoreDeleted).toBe(false);
    expect(reduce(ecus, { type: 'SELECT_SOURCE', source: 'file' }).options.restoreDeleted).toBe(true);
    const validating = { ...ecus, status: 'validating' as const, options: { ...ecus.options, restoreDeleted: true } };
    const next = reduce(validating, { type: 'PREVIEW_SUCCEEDED', requestId: ecus.requestId, preview: previewWith(2, 0) });
    expect(next.options.restoreDeleted).toBe(false);
  });
  const committing = (over: Partial<ImportWizardState> = {}): ImportWizardState =>
    withPreview({ status: 'committing', requestId: 5, startedAt: 100, ...over });
  const job = { id: 'j1', status: 'running' as const };

  it('SELECT_SOURCE: đổi nguồn xóa preview; thiếu quyền hoặc sai trạng thái → cùng tham chiếu', () => {
    const s = { ...fileReady(), preview: previewWith(1, 0) };
    const n = reduce(s, { type: 'SELECT_SOURCE', source: 'ecus', today: TODAY });
    expect(n.source).toBe('ecus');
    expect(n.status).toBe('sourceReady');
    expect(n.preview).toBeNull();
    expect(reduce(s, { type: 'SELECT_SOURCE', source: 'ecus' }, { canUploadFile: true, canSyncEcus: false })).toBe(s);
    const review = withPreview({ status: 'review' });
    expect(reduce(review, { type: 'SELECT_SOURCE', source: 'ecus' })).toBe(review);
  });

  it('FILE_PARSE_STARTED: file → parsing, requestId++; nguồn ecus → cùng tham chiếu', () => {
    const s = init();
    const n = reduce(s, { type: 'FILE_PARSE_STARTED' });
    expect(n.status).toBe('parsing');
    expect(n.requestId).toBe(1);
    const ecus = reduce(s, { type: 'SELECT_SOURCE', source: 'ecus', today: TODAY });
    expect(reduce(ecus, { type: 'FILE_PARSE_STARTED' })).toBe(ecus);
  });

  it('FILE_PARSED: khớp requestId → sourceReady; lệch → cùng tham chiếu', () => {
    const parsing = reduce(init(), { type: 'FILE_PARSE_STARTED' });
    const ok = reduce(parsing, { type: 'FILE_PARSED', requestId: 1, workbook, rows });
    expect(ok.status).toBe('sourceReady');
    expect(ok.file?.rows).toEqual(rows);
    expect(reduce(parsing, { type: 'FILE_PARSED', requestId: 9, workbook, rows })).toBe(parsing);
  });

  it('FILE_REJECTED: về idle, xóa file, ghi lỗi; requestId lệch → bỏ qua', () => {
    const parsing = reduce(init(), { type: 'FILE_PARSE_STARTED' });
    const n = reduce(parsing, { type: 'FILE_REJECTED', requestId: 1, error: err('file_type', 'parse') });
    expect(n.status).toBe('idle');
    expect(n.file).toBeNull();
    expect(n.error?.code).toBe('file_type');
    expect(reduce(parsing, { type: 'FILE_REJECTED', requestId: 2, error: err('x', 'parse') })).toBe(parsing);
  });

  it('CLEAR_FILE: về idle; sai trạng thái → cùng tham chiếu', () => {
    const n = reduce(fileReady(), { type: 'CLEAR_FILE' });
    expect(n).toMatchObject({ status: 'idle', file: null, preview: null, error: null });
    const review = withPreview({ status: 'review' });
    expect(reduce(review, { type: 'CLEAR_FILE' })).toBe(review);
  });

  it('ECUS_DEFAULTS_LOADED: chỉ khi chưa chạm; đã ecusTouched → cùng tham chiếu', () => {
    const s = init();
    expect(reduce(s, { type: 'ECUS_DEFAULTS_LOADED', includeTaxCodes: ['A'] }).ecus.includeTaxCodes).toEqual(['A']);
    const touched = { ...s, ecusTouched: true };
    expect(reduce(touched, { type: 'ECUS_DEFAULTS_LOADED', includeTaxCodes: ['A'] })).toBe(touched);
  });

  it('ECUS_PARAMS_CHANGED: merge, fieldErrors, đổi ngày xóa preview (Req 4.9)', () => {
    const ecus = reduce(init(), { type: 'SELECT_SOURCE', source: 'ecus', today: TODAY });
    const bad = reduce(
      { ...ecus, preview: previewWith(1, 0) },
      { type: 'ECUS_PARAMS_CHANGED', patch: { to: '2026-05-20' }, today: TODAY },
    );
    expect(bad.status).toBe('idle');
    expect(bad.ecusTouched).toBe(true);
    expect(bad.preview).toBeNull();
    expect(bad.fieldErrors).toEqual({ to: E.dateFuture });
    const good = reduce(bad, { type: 'ECUS_PARAMS_CHANGED', patch: { to: '2026-05-13' }, today: TODAY });
    expect(good.status).toBe('sourceReady');
    expect(good.fieldErrors).toEqual({});
    expect(reduce(init(), { type: 'ECUS_PARAMS_CHANGED', patch: {}, today: TODAY })).toEqual(init());
    const f = init();
    expect(reduce(f, { type: 'ECUS_PARAMS_CHANGED', patch: { from: '' }, today: TODAY })).toBe(f);
  });

  it('SUBMIT_SOURCE: sourceReady → validating; idle → cùng tham chiếu', () => {
    const n = reduce(fileReady(), { type: 'SUBMIT_SOURCE' });
    expect(n).toMatchObject({ status: 'validating', revalidateTarget: 'review', requestId: 1 });
    const idle = init();
    expect(reduce(idle, { type: 'SUBMIT_SOURCE' })).toBe(idle);
  });

  it('PREVIEW_SUCCEEDED: sang revalidateTarget, thay rows; requestId lệch → bỏ qua', () => {
    const v = reduce(fileReady(), { type: 'SUBMIT_SOURCE' });
    const p = previewWith(2, 0);
    const newRows = [{ so_tk: '9', source_row_number: 2 }];
    const n = reduce(v, { type: 'PREVIEW_SUCCEEDED', requestId: 1, preview: p, rows: newRows });
    expect(n).toMatchObject({ status: 'review', preview: p, reviewFilter: 'all' });
    expect(n.file?.rows).toEqual(newRows);
    expect(reduce(v, { type: 'PREVIEW_SUCCEEDED', requestId: 2, preview: p })).toBe(v);
    const c = reduce({ ...v, revalidateTarget: 'confirm' }, { type: 'PREVIEW_SUCCEEDED', requestId: 1, preview: p });
    expect(c.status).toBe('confirm');
  });

  it('PREVIEW_FAILED và CANCEL_PREVIEW: về sourceReady hoặc confirm', () => {
    const v = reduce(fileReady(), { type: 'SUBMIT_SOURCE' });
    const f = reduce(v, { type: 'PREVIEW_FAILED', requestId: 1, error: err('boom', 'preview') });
    expect(f).toMatchObject({ status: 'sourceReady' });
    expect(f.error?.code).toBe('boom');
    expect(reduce(v, { type: 'PREVIEW_FAILED', requestId: 3, error: err('boom') })).toBe(v);
    const vc = { ...v, revalidateTarget: 'confirm' as const, error: err('old') };
    expect(reduce(vc, { type: 'PREVIEW_FAILED', requestId: 1, error: err('boom') }).status).toBe('confirm');
    const c = reduce(vc, { type: 'CANCEL_PREVIEW' });
    expect(c).toMatchObject({ status: 'confirm', requestId: 2, error: null });
    expect(reduce(v, { type: 'CANCEL_PREVIEW' })).toMatchObject({ status: 'sourceReady', requestId: 2 });
    const s = fileReady();
    expect(reduce(s, { type: 'CANCEL_PREVIEW' })).toBe(s);
  });

  it('SET_REVIEW_FILTER: chỉ ở review', () => {
    const r = withPreview({ status: 'review' });
    expect(reduce(r, { type: 'SET_REVIEW_FILTER', filter: 'update' }).reviewFilter).toBe('update');
    const c = withPreview({ status: 'confirm' });
    expect(reduce(c, { type: 'SET_REVIEW_FILTER', filter: 'update' })).toBe(c);
  });

  it('GO_CONFIRM: cần hasWork', () => {
    expect(reduce(withPreview({ status: 'review' }), { type: 'GO_CONFIRM' }).status).toBe('confirm');
    const none = withPreview({ status: 'review', preview: previewWith(0, 0) });
    expect(reduce(none, { type: 'GO_CONFIRM' })).toBe(none);
  });

  it('BACK: review → sourceReady (xóa preview); confirm → review; failed → confirm', () => {
    expect(reduce(withPreview({ status: 'review' }), { type: 'BACK' })).toMatchObject({ status: 'sourceReady', preview: null });
    expect(reduce(withPreview({ status: 'confirm' }), { type: 'BACK' }).status).toBe('review');
    const failed = withPreview({ status: 'failed', error: err('server_error') });
    expect(reduce(failed, { type: 'BACK' })).toMatchObject({ status: 'confirm', error: null });
  });

  it('BACK từ failed với preview_stale không đổi state; idle cũng vậy', () => {
    const stale = withPreview({ status: 'failed', error: err('preview_stale') });
    expect(reduce(stale, { type: 'BACK' })).toBe(stale);
    const idle = init();
    expect(reduce(idle, { type: 'BACK' })).toBe(idle);
  });

  it('BACK từ failed không có preview hoặc stage parse → về idle/sourceReady, không sang confirm', () => {
    // Counterexample property 1: RESUME_JOB → COMMIT_FAILED(stage parse) → BACK
    const j = { id: 'j9', startedAt: '2026-05-13T01:00:00.000Z' } as never;
    const resumed = reduce(init(), { type: 'RESUME_JOB', job: j, now: 5 });
    const failed = reduce(resumed, { type: 'COMMIT_FAILED', error: err('parse_error', 'parse') });
    const back = reduce(failed, { type: 'BACK' });
    expect(back.status).not.toBe('confirm');
    expect(['idle', 'sourceReady']).toContain(back.status);
    expect(back).toMatchObject({ preview: null, error: null, job: null, runInBackground: false });

    // preview null nhưng stage commit
    const noPreview = withPreview({ status: 'failed', preview: null, error: err('server_error') });
    expect(['idle', 'sourceReady']).toContain(reduce(noPreview, { type: 'BACK' }).status);

    // stage parse dù còn preview
    const parseErr = withPreview({ status: 'failed', error: err('parse_error', 'parse') });
    const n = reduce(parseErr, { type: 'BACK' });
    expect(n.status).toBe('sourceReady');
    expect(n.preview).toBeNull();
  });

  it('OPTIONS_CHANGED: đổi autoAssignStaff với file → validating lại; còn lại giữ confirm', () => {
    const c = withPreview({ status: 'confirm' });
    const v = reduce(c, { type: 'OPTIONS_CHANGED', options: { autoAssignStaff: false } });
    expect(v).toMatchObject({ status: 'validating', revalidateTarget: 'confirm', requestId: 1 });
    expect(v.options.autoAssignStaff).toBe(false);
    const r = reduce(c, { type: 'OPTIONS_CHANGED', options: { reason: 'abc' } });
    expect(r).toMatchObject({ status: 'confirm', requestId: 0 });
    expect(r.options.reason).toBe('abc');
    const e = reduce({ ...c, source: 'ecus' }, { type: 'OPTIONS_CHANGED', options: { autoAssignStaff: false } });
    expect(e.status).toBe('confirm');
    const rdFile = reduce(c, { type: 'OPTIONS_CHANGED', options: { restoreDeleted: false } });
    expect(rdFile).toMatchObject({ status: 'confirm', requestId: 0 });
    expect(rdFile.options.restoreDeleted).toBe(false);
    const rdEcus = reduce({ ...c, source: 'ecus' }, { type: 'OPTIONS_CHANGED', options: { restoreDeleted: false } });
    expect(rdEcus).toMatchObject({ status: 'confirm', requestId: 0 });
    expect(rdEcus.options.restoreDeleted).toBe(false);
    const idle = init();
    expect(reduce(idle, { type: 'OPTIONS_CHANGED', options: { reason: 'x' } })).toBe(idle);
  });

  it('OPEN/CLOSE_CONFIRM_DIALOG', () => {
    const c = withPreview({ status: 'confirm' });
    const d = reduce(c, { type: 'OPEN_CONFIRM_DIALOG' });
    expect(d.status).toBe('confirmDialog');
    expect(reduce(d, { type: 'CLOSE_CONFIRM_DIALOG' }).status).toBe('confirm');
    const none = withPreview({ status: 'confirm', preview: previewWith(0, 0) });
    expect(reduce(none, { type: 'OPEN_CONFIRM_DIALOG' })).toBe(none);
    expect(reduce(c, { type: 'CLOSE_CONFIRM_DIALOG' })).toBe(c);
  });

  it('COMMIT_START: committing, đặt startedAt; lần hai bị bỏ qua (Req 4.10)', () => {
    const d = withPreview({ status: 'confirmDialog', result: null, error: err('old') });
    const n = reduce(d, { type: 'COMMIT_START', now: 1234 });
    expect(n).toMatchObject({ status: 'committing', startedAt: 1234, requestId: 1, job: null, error: null, runInBackground: false });
    expect(reduce(n, { type: 'COMMIT_START', now: 9999 })).toBe(n);
    const none = withPreview({ status: 'confirmDialog', preview: previewWith(0, 0) });
    expect(reduce(none, { type: 'COMMIT_START', now: 1 })).toBe(none);
  });

  it('COMMIT_JOB_CREATED: chỉ ecus và đúng requestId', () => {
    const c = committing({ source: 'ecus' });
    expect(reduce(c, { type: 'COMMIT_JOB_CREATED', requestId: 5, job }).job).toEqual(job);
    expect(reduce(c, { type: 'COMMIT_JOB_CREATED', requestId: 6, job })).toBe(c);
    const f = committing();
    expect(reduce(f, { type: 'COMMIT_JOB_CREATED', requestId: 5, job })).toBe(f);
  });

  it('JOB_UPDATED: chỉ khi trùng job.id', () => {
    const c = committing({ source: 'ecus', job });
    const upd = { ...job, progress: 50 };
    expect(reduce(c, { type: 'JOB_UPDATED', job: upd }).job).toEqual(upd);
    expect(reduce(c, { type: 'JOB_UPDATED', job: { ...upd, id: 'other' } })).toBe(c);
    const noJob = committing();
    expect(reduce(noJob, { type: 'JOB_UPDATED', job: upd })).toBe(noJob);
  });

  it('B9: JOB_UPDATED giữ cờ fromSnapshot sau các lần cập nhật sau, detail luôn là sự kiện mới nhất', () => {
    const c = committing({ source: 'ecus', job });
    const first = reduce(c, {
      type: 'JOB_UPDATED',
      job: { ...job, step: 'planning', detail: { stage: 'planning', fromSnapshot: true } },
    });
    expect(first.job?.fromSnapshot).toBe(true);
    const second = reduce(first, {
      type: 'JOB_UPDATED',
      job: { ...job, step: 'writing', detail: { stage: 'writing', written: 1, total: 2 } },
    });
    expect(second.job?.fromSnapshot).toBe(true);
    expect(second.job?.detail?.stage).toBe('writing');
    expect(second.job?.detail).toEqual({ stage: 'writing', written: 1, total: 2 });
    expect(second.job?.step).toBe('writing');
  });

  it('JOB_UPDATED: không có detail.fromSnapshot thì không đặt cờ; false không bật cờ', () => {
    const c = committing({ source: 'ecus', job });
    const a = reduce(c, { type: 'JOB_UPDATED', job: { ...job, detail: { stage: 'writing', written: 1, total: 2 } } });
    expect(a.job?.fromSnapshot).toBeUndefined();
    const b = reduce(c, { type: 'JOB_UPDATED', job: { ...job, detail: { stage: 'planning', fromSnapshot: false } } });
    expect(b.job?.fromSnapshot).toBeFalsy();
  });

  it('COMMIT_JOB_CREATED bắt đầu job mới, không mang cờ fromSnapshot cũ', () => {
    const stale = committing({ source: 'ecus', job: { ...job, fromSnapshot: true } });
    expect(reduce(stale, { type: 'COMMIT_JOB_CREATED', requestId: 5, job: { id: 'j2', status: 'queued' } }).job).toEqual({
      id: 'j2',
      status: 'queued',
    });
  });

  it('COMMIT_SUCCEEDED / COMMIT_FAILED chỉ từ committing', () => {
    const result = { imported: 1 } as never;
    expect(reduce(committing(), { type: 'COMMIT_SUCCEEDED', result })).toMatchObject({ status: 'done', result });
    expect(reduce(committing(), { type: 'COMMIT_FAILED', error: err('x') })).toMatchObject({ status: 'failed' });
    const idle = init();
    expect(reduce(idle, { type: 'COMMIT_SUCCEEDED', result })).toBe(idle);
    expect(reduce(idle, { type: 'COMMIT_FAILED', error: err('x') })).toBe(idle);
  });

  it('RUN_IN_BACKGROUND: cần ecus và đã có job', () => {
    expect(reduce(committing({ source: 'ecus', job }), { type: 'RUN_IN_BACKGROUND' }).runInBackground).toBe(true);
    const noJob = committing({ source: 'ecus' });
    expect(reduce(noJob, { type: 'RUN_IN_BACKGROUND' })).toBe(noJob);
    const file = committing({ job });
    expect(reduce(file, { type: 'RUN_IN_BACKGROUND' })).toBe(file);
  });

  it('RETRY nhánh preview_stale → validating lại ở bước 1', () => {
    const f = withPreview({ status: 'failed', error: err('preview_stale'), requestId: 3 });
    expect(reduce(f, { type: 'RETRY' })).toMatchObject({ status: 'validating', revalidateTarget: 'review', requestId: 4, error: null });
  });

  it('RETRY nhánh poll có job → committing, giữ job', () => {
    const f = withPreview({ status: 'failed', source: 'ecus', job, error: err('poll_timeout', 'poll'), requestId: 3 });
    const n = reduce(f, { type: 'RETRY' });
    expect(n).toMatchObject({ status: 'committing', error: null, requestId: 3 });
    expect(n.job).toEqual(job);
  });

  it('RETRY nhánh còn lại → gửi lại commit như COMMIT_START', () => {
    const f = withPreview({ status: 'failed', error: err('server_error'), requestId: 3, startedAt: 77, job });
    const n = reduce(f, { type: 'RETRY' });
    expect(n).toMatchObject({ status: 'committing', requestId: 4, job: null, error: null, startedAt: 77, runInBackground: false });
    const idle = init();
    expect(reduce(idle, { type: 'RETRY' })).toBe(idle);
  });

  it('RESUME_JOB: vào committing nền với startedAt của job; thiếu quyền ECUS → bỏ qua', () => {
    const j = { id: 'j9', startedAt: '2026-05-13T01:00:00.000Z' } as never;
    const n = reduce(init(), { type: 'RESUME_JOB', job: j, now: 5 });
    expect(n).toMatchObject({ status: 'committing', source: 'ecus', runInBackground: true });
    expect(n.job).toEqual({ id: 'j9', status: 'running' });
    expect(n.startedAt).toBe(Date.parse('2026-05-13T01:00:00.000Z'));
    expect(reduce(init(), { type: 'RESUME_JOB', job: { id: 'j' } as never, now: 5 }).startedAt).toBe(5);
    const s = init({ canUploadFile: true, canSyncEcus: false });
    expect(reduce(s, { type: 'RESUME_JOB', job: j, now: 5 }, { canUploadFile: true, canSyncEcus: false })).toBe(s);
  });

  it('RESET: giữ source, xóa file/preview/kết quả; bị chặn khi committing/parsing/validating', () => {
    const done = withPreview({ status: 'done', result: { imported: 1 } as never });
    const n = reduce(done, { type: 'RESET', now: NOW.getTime() });
    expect(n).toMatchObject({ status: 'idle', source: 'file', file: null, preview: null, result: null });
    expect(n.ecus.from).toBe('2026-05-07');
    const ecusDone = { ...done, source: 'ecus' as const };
    expect(reduce(ecusDone, { type: 'RESET', now: NOW.getTime() })).toMatchObject({ source: 'ecus', status: 'sourceReady' });
    for (const status of ['committing', 'parsing', 'validating'] as const) {
      const busy = withPreview({ status });
      expect(reduce(busy, { type: 'RESET', now: 1 })).toBe(busy);
    }
  });
});

describe('importWizardReducer — Property 1: bất biến', () => {
  // **Validates: Requirements 4.1, 4.4, 4.5**
  type Access = { canUploadFile: boolean; canSyncEcus: boolean };
  type Ev = Parameters<typeof importWizardReducer>[1];

  /** Status được phép xử lý từng event (superset của bảng chuyển trạng thái); ngoài tập này reducer phải trả đúng tham chiếu cũ. */
  const ALLOWED: Record<string, WizardStatus[] | undefined> = {
    SELECT_SOURCE: ['idle', 'sourceReady'],
    FILE_PARSE_STARTED: ['idle', 'sourceReady'],
    FILE_PARSED: ['parsing'],
    FILE_REJECTED: ['parsing', 'idle', 'sourceReady'],
    CLEAR_FILE: ['idle', 'sourceReady'],
    ECUS_PARAMS_CHANGED: ['idle', 'sourceReady'],
    SUBMIT_SOURCE: ['sourceReady'],
    PREVIEW_SUCCEEDED: ['validating'],
    PREVIEW_FAILED: ['validating'],
    CANCEL_PREVIEW: ['validating'],
    SET_REVIEW_FILTER: ['review'],
    GO_CONFIRM: ['review'],
    BACK: ['review', 'confirm', 'failed'],
    OPTIONS_CHANGED: ['confirm'],
    OPEN_CONFIRM_DIALOG: ['confirm'],
    CLOSE_CONFIRM_DIALOG: ['confirmDialog'],
    COMMIT_START: ['confirmDialog'],
    COMMIT_JOB_CREATED: ['committing'],
    JOB_UPDATED: ['committing'],
    COMMIT_SUCCEEDED: ['committing'],
    COMMIT_FAILED: ['committing'],
    RUN_IN_BACKGROUND: ['committing'],
    RETRY: ['failed'],
    RESUME_JOB: ['idle', 'sourceReady'],
    RESET: ['idle', 'sourceReady', 'review', 'confirm', 'confirmDialog', 'done', 'failed'],
  };

  const ymd = fc.constantFrom('2026-05-01', '2026-05-07', '2026-05-13', '2026-05-20', '2026-03-01', 'bad', '');
  const errorArb: fc.Arbitrary<ImportUiError> = fc.record({
    stage: fc.constantFrom('parse', 'preview', 'commit', 'poll'),
    code: fc.constantFrom('preview_stale', 'network', 'server'),
    message: fc.constant('x'),
  });
  const previewArb = fc
    .record({ toInsert: fc.integer({ min: 0, max: 3 }), toUpdate: fc.integer({ min: 0, max: 3 }) })
    .map((summary) => ({ summary }) as unknown as ImportPreview);
  const rowsArb = fc.array(fc.constant({ so_tk: '1', source_row_number: 2 }), { maxLength: 2 });
  const jobArb = fc.record({
    id: fc.constantFrom('j1', 'j2'),
    status: fc.constantFrom('running', 'completed', 'failed'),
  });
  const reqId = fc.integer({ min: 0, max: 30 });
  const sourceArb = fc.constantFrom('file', 'ecus');

  const eventArb: fc.Arbitrary<Ev> = fc.oneof(
    fc.record({ type: fc.constant('SELECT_SOURCE'), source: sourceArb, today: fc.option(ymd, { nil: undefined }) }),
    fc.record({ type: fc.constant('FILE_PARSE_STARTED') }),
    fc.record({
      type: fc.constant('FILE_PARSED'),
      requestId: reqId,
      workbook: fc.constant({ fileName: 'a.xlsx', fileSize: 1, sheetName: 'S', sheetRows: [] }),
      rows: rowsArb,
    }),
    fc.record({ type: fc.constant('FILE_REJECTED'), requestId: fc.option(reqId, { nil: undefined }), error: errorArb }),
    fc.record({ type: fc.constant('CLEAR_FILE') }),
    fc.record({ type: fc.constant('ECUS_DEFAULTS_LOADED'), includeTaxCodes: fc.constant(['0100']) }),
    fc.record({
      type: fc.constant('ECUS_PARAMS_CHANGED'),
      patch: fc.record({ from: ymd, to: ymd }, { requiredKeys: [] }),
      today: ymd,
    }),
    fc.record({ type: fc.constant('SUBMIT_SOURCE') }),
    fc.record({ type: fc.constant('PREVIEW_SUCCEEDED'), requestId: reqId, preview: previewArb, rows: fc.option(rowsArb, { nil: undefined }) }),
    fc.record({ type: fc.constant('PREVIEW_FAILED'), requestId: reqId, error: errorArb }),
    fc.record({ type: fc.constant('CANCEL_PREVIEW') }),
    fc.record({ type: fc.constant('SET_REVIEW_FILTER'), filter: fc.constantFrom('all', 'insert', 'update', 'unchanged', 'locked') }),
    fc.record({ type: fc.constant('GO_CONFIRM') }),
    fc.record({ type: fc.constant('BACK') }),
    fc.record({
      type: fc.constant('OPTIONS_CHANGED'),
      options: fc.record({ autoAssignStaff: fc.boolean(), restoreDeleted: fc.boolean(), reason: fc.constantFrom('', 'lý do') }, { requiredKeys: [] }),
    }),
    fc.record({ type: fc.constant('OPEN_CONFIRM_DIALOG') }),
    fc.record({ type: fc.constant('CLOSE_CONFIRM_DIALOG') }),
    fc.record({ type: fc.constant('COMMIT_START'), now: fc.integer({ min: 1, max: 1000 }) }),
    fc.record({ type: fc.constant('COMMIT_JOB_CREATED'), requestId: reqId, job: jobArb }),
    fc.record({ type: fc.constant('JOB_UPDATED'), job: jobArb }),
    fc.record({ type: fc.constant('COMMIT_SUCCEEDED'), result: fc.constant({ imported: 1 }) }),
    fc.record({ type: fc.constant('COMMIT_FAILED'), error: errorArb }),
    fc.record({ type: fc.constant('RUN_IN_BACKGROUND') }),
    fc.record({ type: fc.constant('RETRY') }),
    fc.record({
      type: fc.constant('RESUME_JOB'),
      job: fc.record({ id: fc.constantFrom('j1', 'j2'), startedAt: fc.constantFrom('2026-05-13T01:00:00.000Z', '') }),
      now: fc.integer({ min: 1, max: 1000 }),
    }),
    fc.record({ type: fc.constant('RESET'), now: fc.constant(NOW.getTime()) }),
  ) as unknown as fc.Arbitrary<Ev>;

  const accessArb: fc.Arbitrary<Access> = fc.record({ canUploadFile: fc.boolean(), canSyncEcus: fc.boolean() });

  it('giữ bất biến (a)–(e) với chuỗi event ngẫu nhiên', () => {
    fc.assert(
      fc.property(accessArb, fc.array(eventArb, { minLength: 1, maxLength: 60 }), (access, events) => {
        let state = createInitialWizardState(access, NOW);
        for (const event of events) {
          const prev = state;
          state = importWizardReducer(prev, event, access);
          // (a)
          if (['review', 'confirm', 'confirmDialog'].includes(state.status)) expect(state.preview).not.toBeNull();
          // (b)
          if (state.status === 'confirmDialog') expect(hasWork(state.preview)).toBe(true);
          if (state.status === 'committing' && prev.status === 'confirmDialog') expect(hasWork(prev.preview)).toBe(true);
          // (c)
          if (state.source === 'file') expect(access.canUploadFile).toBe(true);
          if (state.source === 'ecus') expect(access.canSyncEcus).toBe(true);
          // (d)
          expect([1, 2, 3, 4]).toContain(stepOf(state));
          if (event.type !== 'RESUME_JOB') expect(stepOf(state) - stepOf(prev)).toBeLessThanOrEqual(1);
          // (e)
          const allowed = ALLOWED[event.type];
          const outside =
            event.type === 'ECUS_DEFAULTS_LOADED'
              ? prev.ecusTouched
              : event.type === 'RESET'
                ? ['committing', 'parsing', 'validating'].includes(prev.status)
                : allowed !== undefined && !allowed.includes(prev.status);
          if (outside) expect(state).toBe(prev);
        }
      }),
      { numRuns: 300 },
    );
  });
});
