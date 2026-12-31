import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  readImportWorkbook: vi.fn(),
  mapSheetRows: vi.fn(),
}));

vi.mock('@/auth/localAuth', () => ({ fetchWithAuth: mocks.fetch }));
vi.mock('@/shared/toast', () => ({ toast: mocks.toast }));
vi.mock('@/hooks/useAppDialog', () => ({ useAppDialog: () => ({ alert: vi.fn(), confirm: vi.fn() }) }));
vi.mock('@/components/importWorkspace/importWizard/excelImportParsing', async () => {
  const actual = await vi.importActual<typeof import('@/components/importWorkspace/importWizard/excelImportParsing')>(
    '@/components/importWorkspace/importWizard/excelImportParsing',
  );
  return { ...actual, readImportWorkbook: mocks.readImportWorkbook, mapSheetRows: mocks.mapSheetRows };
});

import { ImportAnnouncerProvider } from '@/components/importWorkspace/ImportLiveRegion';
import { resolveImportWorkspaceAccess } from '@/components/importWorkspace/importWorkspaceAccess';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import { ImportWizard } from '@/components/importWorkspace/importWizard/ImportWizard';
import { ACTIVE_IMPORT_JOB_KEY } from '@/components/importWorkspace/importWizard/activeImportJobStorage';
import { backgroundOperationsStore } from '@/lib/backgroundOperationsStore';

const MANAGER = resolveImportWorkspaceAccess({ role: 'manager', permissions: { importUpload: true, syncManage: true } });
const STAFF = resolveImportWorkspaceAccess({ role: 'staff', permissions: { importUpload: true } });

const preview = (source: 'file' | 'ecus') => ({
  source,
  summary: { received: 4, toInsert: 3, toUpdate: 1, unchanged: 0, reviewLocked: 0, invalid: 0, filteredByTaxCode: 0, unassigned: 0, newTaxCodes: 0 },
  rows: [], rowsTruncated: false, limited: false, issues: [], issuesTruncated: false,
  fetched: 4, range: { from: '', to: '' }, previewHash: 'hash-1',
});
const result = { fetched: 4, imported: 3, updated: 1, skipped: 0, reviewLocked: 0, runAt: '2026-05-10T10:00:00Z', actor: 'qa', reason: '', jobId: 'job-1' };
const job = (status: string, extra: Record<string, unknown> = {}) => ({ id: 'job-1', status, ...extra });

type Handler = (body: Record<string, unknown> | null) => { status?: number; json?: unknown } | Error;
let routes: Record<string, Handler> = {};
let calls: Array<{ path: string; body: Record<string, any> | null }> = [];

function installServer(overrides: Record<string, Handler> = {}) {
  routes = {
    'POST /file-preview': () => ({ json: { preview: preview('file') } }),
    'POST /file-commit': () => ({ json: { result } }),
    'POST /ecus-preview': () => ({ json: { preview: preview('ecus') } }),
    'POST /ecus-commit': () => ({ json: { job: job('queued') } }),
    'GET /ecus-jobs/job-1': () => ({ json: { job: job('completed', { result }) } }),
    'GET /ecus-status': () => ({
      json: {
        backend: { ok: true, state: 'ok', checkedAt: '2026-05-10T00:00:00Z' },
        database: { ok: true },
        config: { includeTaxCodes: ['0101234567'], connection: { server: 'srv', database: 'db' } },
      },
    }),
    ...overrides,
  };
  mocks.fetch.mockImplementation(async (url: string, init: RequestInit = {}) => {
    const path = url.replace('/api/v4/declarations/imports', '');
    const body = init.body ? JSON.parse(String(init.body)) : null;
    calls.push({ path, body });
    const out = routes[`${init.method ?? 'GET'} ${path}`]?.(body);
    if (out instanceof Error) throw out;
    const status = out?.status ?? 200;
    return new Response(JSON.stringify(out?.json ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  });
}
const callsTo = (path: string) => calls.filter((c) => c.path === path);

function mount(access = STAFF) {
  const props = { onCommitted: vi.fn(async () => undefined), onOpenList: vi.fn(), onOpenSettings: vi.fn() };
  const view = render(
    <ImportAnnouncerProvider>
      <ImportWizard access={access} currentUser={null} {...props} />
    </ImportAnnouncerProvider>,
  );
  return { ...props, view };
}

const click = async (name: string | RegExp) => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
};

async function chooseFile(container: HTMLElement) {
  mocks.readImportWorkbook.mockResolvedValue({ fileName: 'a.xlsx', fileSize: 10, sheetName: 'S', sheetRows: [{ x: 1 }] });
  mocks.mapSheetRows.mockReturnValue([{ so_tk: '1', source_row_number: 2 }]);
  const input = container.querySelector('#import-file-input') as HTMLInputElement;
  await act(async () => {
    fireEvent.change(input, { target: { files: [new File(['x'], 'a.xlsx')] } });
  });
  await screen.findByText(/a\.xlsx ·/);
}

const beforeUnloadPrevented = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-05-10T10:00:00'));
  sessionStorage.clear();
  calls = [];
  installServer();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  backgroundOperationsStore.clear();
  Object.values(mocks.toast).forEach((m) => m.mockReset());
  mocks.readImportWorkbook.mockReset();
  mocks.mapSheetRows.mockReset();
  mocks.fetch.mockReset();
});

async function runExcelToConfirm(container: HTMLElement) {
  await chooseFile(container);
  await click(IMPORT_COPY.source.submit);
  await screen.findByRole('heading', { name: IMPORT_COPY.review.title });
  await click(IMPORT_COPY.wizard.next);
  await screen.findByRole('heading', { name: IMPORT_COPY.confirm.title });
}

describe('ImportWizard: luồng Excel', () => {
  it('lô chỉ có tờ chờ vẫn lưu được và cho xem lại lý do mà chưa tính KPI', async () => {
    const row = {
      number: '108905776340', mst: '0101234567', branch: '', date: '2026-12-10',
      source: 'file', reason: 'channel', rowNumber: 2, message: 'Chưa có luồng hợp lệ.', sourceId: '',
    };
    const p = preview('file');
    const pending = { ...p, fetched: 1, pendingRows: [row], summary: { ...p.summary, received: 1, toInsert: 0, toUpdate: 0, pending: 1 } };
    installServer({
      'POST /file-preview': () => ({ json: { preview: pending } }),
      'POST /file-commit': () => ({ json: { result: { ...result, fetched: 1, imported: 0, updated: 0, skipped: 1, pending: 1 } } }),
      'GET /pending': () => ({ json: { rows: [row] } }),
    });
    const m = mount();
    await chooseFile(m.view.container);
    await click(IMPORT_COPY.source.submit);
    await screen.findByRole('heading', { name: IMPORT_COPY.review.title });
    expect(screen.getByText('108905776340')).toBeTruthy();
    expect(screen.getByText('10/12/2026')).toBeTruthy();
    expect(screen.getByText('Chưa có luồng hợp lệ.')).toBeTruthy();
    await click(IMPORT_COPY.wizard.next);
    await click('Lưu danh sách chờ');
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/chưa tính KPI/)).toBeTruthy();
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu danh sách chờ' })); });
    await screen.findByRole('heading', { name: IMPORT_COPY.result.doneTitle });
    expect(callsTo('/file-commit')).toHaveLength(1);
    expect(screen.getByText(/1 dòng chờ/)).toBeTruthy();
    expect(callsTo('/pending')).toHaveLength(0);
    await click(/Danh sách tờ khai chờ/);
    expect(await screen.findByText('108905776340')).toBeTruthy();
    expect(screen.getByText('Chờ phân luồng')).toBeTruthy();
    routes['GET /pending'] = () => ({ json: { rows: [] } });
    await click('Tải lại danh sách');
    expect(await screen.findByText('Không có tờ khai nào đang chờ.')).toBeTruthy();
    expect(screen.queryByText('108905776340')).toBeNull();
  });

  it('chọn file → kiểm tra → xác nhận → hộp thoại → kết quả từ server → onCommitted trước nút mở danh sách', async () => {
    const m = mount();
    await runExcelToConfirm(m.view.container);
    expect(document.activeElement?.textContent).toBe(IMPORT_COPY.confirm.title);
    await click(IMPORT_COPY.confirm.start);
    const dialog = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: IMPORT_COPY.dialog.confirm })); });

    await screen.findByRole('heading', { name: IMPORT_COPY.result.doneTitle });
    expect(callsTo('/file-commit')).toHaveLength(1);
    expect(callsTo('/file-commit')[0].body).toMatchObject({ previewHash: 'hash-1', fileName: 'a.xlsx' });
    expect(m.onCommitted).toHaveBeenCalledTimes(1);
    const open = await screen.findByRole('button', { name: IMPORT_COPY.result.openList });
    fireEvent.click(open);
    expect(m.onOpenList).toHaveBeenCalledTimes(1);
  });

  it('nút "Xem trong danh sách" chưa hiện khi onCommitted còn chạy', async () => {
    let finish!: () => void;
    const m = mount();
    m.onCommitted.mockImplementation(() => new Promise<undefined>((r) => { finish = () => r(undefined); }));
    await runExcelToConfirm(m.view.container);
    await click(IMPORT_COPY.confirm.start);
    const dialog = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: IMPORT_COPY.dialog.confirm })); });
    await screen.findByRole('heading', { name: IMPORT_COPY.result.doneTitle });
    expect(screen.queryByRole('button', { name: IMPORT_COPY.result.openList })).toBeNull();
    await act(async () => { finish(); });
    expect(await screen.findByRole('button', { name: IMPORT_COPY.result.openList })).toBeTruthy();
  });

  it('đổi "Tự gán nhân viên" gọi lại file-preview', async () => {
    const m = mount();
    await runExcelToConfirm(m.view.container);
    expect(callsTo('/file-preview')).toHaveLength(1);
    await act(async () => { fireEvent.click(screen.getByRole('checkbox', { name: IMPORT_COPY.confirm.autoAssign })); });
    await waitFor(() => expect(callsTo('/file-preview')).toHaveLength(2));
    await screen.findByRole('button', { name: IMPORT_COPY.confirm.start });
  });

  it('H6 & H7 (file): giữ chọn → restoreDeleted true; bỏ chọn khôi phục → trừ số thêm mới và gửi restoreDeleted false', async () => {
    const restoredPreview = {
      ...preview('file'),
      summary: { ...preview('file').summary, toInsert: 123, toUpdate: 1, restored: 1 },
    };
    installServer({ 'POST /file-preview': () => ({ json: { preview: restoredPreview } }) });
    const m = mount();
    await runExcelToConfirm(m.view.container);
    expect(screen.getByText(/Sẽ thêm mới 123 · cập nhật 1/)).toBeTruthy();

    await click(IMPORT_COPY.confirm.start);
    let dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Xác nhận nhập 124 tờ khai')).toBeTruthy();
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: IMPORT_COPY.dialog.cancel })); });

    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: 'Khôi phục 1 tờ khai đã xóa (vẫn còn trong dữ liệu nguồn)' }));
    });
    expect(callsTo('/file-preview')).toHaveLength(1);
    expect(screen.getByText(/Sẽ thêm mới 122 · cập nhật 1/)).toBeTruthy();
    await click(IMPORT_COPY.confirm.start);
    dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Xác nhận nhập 123 tờ khai')).toBeTruthy();
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: IMPORT_COPY.dialog.confirm })); });
    await screen.findByRole('heading', { name: IMPORT_COPY.result.doneTitle });
    expect(callsTo('/file-commit')[0].body.restoreDeleted).toBe(false);
  });

  it('H7 (file): giữ chọn khôi phục → commitFile nhận restoreDeleted true', async () => {
    const restoredPreview = {
      ...preview('file'),
      summary: { ...preview('file').summary, toInsert: 123, toUpdate: 1, restored: 1 },
    };
    installServer({ 'POST /file-preview': () => ({ json: { preview: restoredPreview } }) });
    const m = mount();
    await runExcelToConfirm(m.view.container);
    await click(IMPORT_COPY.confirm.start);
    const dialog = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: IMPORT_COPY.dialog.confirm })); });
    await screen.findByRole('heading', { name: IMPORT_COPY.result.doneTitle });
    expect(callsTo('/file-commit')[0].body.restoreDeleted).toBe(true);
  });

  it.each([
    [413, IMPORT_COPY.errors.payloadTooLarge],
    [500, IMPORT_COPY.errors.server],
  ])('commit lỗi %i → hiện thông điệp; Excel 500 có ghi chú không ghi gì', async (status, message) => {
    installServer({ 'POST /file-commit': () => ({ status, json: { error: { message: 'x' } } }) });
    const m = mount();
    await runExcelToConfirm(m.view.container);
    await click(IMPORT_COPY.confirm.start);
    const dialog = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: IMPORT_COPY.dialog.confirm })); });
    await screen.findByRole('heading', { name: IMPORT_COPY.result.failedTitle });
    expect(screen.getByText(message)).toBeTruthy();
    if (status === 500) expect(screen.getByText(IMPORT_COPY.result.atomicNote)).toBeTruthy();
    expect(screen.getByRole('button', { name: IMPORT_COPY.result.retry })).toBeTruthy();
  });

  it('409: có nút "Kiểm tra lại", không có "Thử lại"; bấm kiểm tra lại gọi lại file-preview', async () => {
    installServer({ 'POST /file-commit': () => ({ status: 409, json: { error: { code: 'preview_stale' } } }) });
    const m = mount();
    await runExcelToConfirm(m.view.container);
    await click(IMPORT_COPY.confirm.start);
    const dialog = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: IMPORT_COPY.dialog.confirm })); });
    await screen.findByRole('heading', { name: IMPORT_COPY.result.failedTitle });
    expect(screen.queryByRole('button', { name: IMPORT_COPY.result.retry })).toBeNull();
    await click(IMPORT_COPY.result.recheck);
    await waitFor(() => expect(callsTo('/file-preview')).toHaveLength(2));
  });

  it('lỗi mạng khi kiểm tra: hiện thông điệp mạng và ở lại bước 1', async () => {
    installServer({ 'POST /file-preview': () => new TypeError('Failed to fetch') });
    const m = mount();
    await chooseFile(m.view.container);
    await click(IMPORT_COPY.source.submit);
    expect(await screen.findByText(IMPORT_COPY.errors.network)).toBeTruthy();
    expect(screen.getByRole('heading', { name: IMPORT_COPY.source.title })).toBeTruthy();
  });
});

describe('ImportWizard: luồng ECUS', () => {
  async function selectEcus() {
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: /Đồng bộ ECUS/ })); });
    await screen.findByText(new RegExp(IMPORT_COPY.source.ecus.connected));
  }

  it('mặc định 7 ngày, commit async + previewHash, poll tới completed; "Chạy nền" gỡ beforeunload', async () => {
    const m = mount(MANAGER);
    await selectEcus();
    expect((screen.getByLabelText(IMPORT_COPY.source.ecus.from) as HTMLInputElement).value).toBe('04/05/2026');
    expect((screen.getByLabelText(IMPORT_COPY.source.ecus.to) as HTMLInputElement).value).toBe('10/05/2026');
    expect(screen.getByText('0101234567')).toBeTruthy();

    await click(IMPORT_COPY.source.submit);
    expect(callsTo('/ecus-preview')[0].body).toMatchObject({ from: '2026-05-04', to: '2026-05-10' });
    await screen.findByRole('heading', { name: IMPORT_COPY.review.title });
    await click(IMPORT_COPY.wizard.next);
    await click(IMPORT_COPY.confirm.start);
    const dialog = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: IMPORT_COPY.dialog.confirm })); });

    await screen.findByRole('heading', { name: IMPORT_COPY.progress.title });
    expect(callsTo('/ecus-commit')[0].body).toMatchObject({ async: true, previewHash: 'hash-1', from: '2026-05-04' });
    expect(sessionStorage.getItem(ACTIVE_IMPORT_JOB_KEY)).toContain('job-1');
    expect(beforeUnloadPrevented()).toBe(true);
    await click(IMPORT_COPY.progress.background);
    expect(beforeUnloadPrevented()).toBe(false);

    await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
    await screen.findByRole('heading', { name: IMPORT_COPY.result.doneTitle });
    expect(m.onCommitted).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(ACTIVE_IMPORT_JOB_KEY)).toBeNull();
  });

  it('mount mới với job trong sessionStorage → tiếp tục poll tới kết quả', async () => {
    sessionStorage.setItem(
      ACTIVE_IMPORT_JOB_KEY,
      JSON.stringify({ jobId: 'job-1', source: 'ecus', startedAt: Date.now() - 5000, rowCount: 4 }),
    );
    mount(MANAGER);
    await screen.findByRole('heading', { name: IMPORT_COPY.progress.title });
    expect(screen.getByText(IMPORT_COPY.progress.backgroundBanner)).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
    await screen.findByRole('heading', { name: IMPORT_COPY.result.doneTitle });
    expect(callsTo('/ecus-jobs/job-1').length).toBeGreaterThan(0);
  });

  it('không resume khi thiếu quyền ECUS', async () => {
    sessionStorage.setItem(
      ACTIVE_IMPORT_JOB_KEY,
      JSON.stringify({ jobId: 'job-1', source: 'ecus', startedAt: Date.now(), rowCount: 4 }),
    );
    mount(STAFF);
    expect(screen.queryByRole('heading', { name: IMPORT_COPY.progress.title })).toBeNull();
  });

  it('H5 & H7 (ECUS): bỏ chọn khôi phục trừ số thêm mới ở dòng tổng/hộp thoại và gửi restoreDeleted false', async () => {
    const restoredPreview = {
      ...preview('ecus'),
      summary: { ...preview('ecus').summary, toInsert: 123, toUpdate: 1, restored: 1 },
    };
    installServer({ 'POST /ecus-preview': () => ({ json: { preview: restoredPreview } }) });
    mount(MANAGER);
    await selectEcus();
    await click(IMPORT_COPY.source.submit);
    await screen.findByRole('heading', { name: IMPORT_COPY.review.title });
    await click(IMPORT_COPY.wizard.next);
    await screen.findByRole('heading', { name: IMPORT_COPY.confirm.title });

    const restore = screen.getByRole('checkbox', { name: /Khôi phục 1 tờ khai đã xóa/ });
    expect(restore.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText(/thuộc tờ đã xóa 1/)).toBeTruthy();
    expect(screen.getByText(/Sẽ thêm mới 122 · cập nhật 1/)).toBeTruthy();
    await act(async () => { fireEvent.click(restore); });
    expect(screen.getByText(/Sẽ thêm mới 123 · cập nhật 1/)).toBeTruthy();
    await act(async () => { fireEvent.click(restore); });
    expect(screen.getByText(/Sẽ thêm mới 122 · cập nhật 1/)).toBeTruthy();
    await click(IMPORT_COPY.confirm.start);
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Xác nhận nhập 123 tờ khai')).toBeTruthy();
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: IMPORT_COPY.dialog.confirm })); });
    await screen.findByRole('heading', { name: IMPORT_COPY.progress.title });
    expect(callsTo('/ecus-commit')[0].body.restoreDeleted).toBe(false);
  });

  it('H7 (ECUS): chủ động chọn khôi phục → commitEcus nhận restoreDeleted true', async () => {
    const restoredPreview = {
      ...preview('ecus'),
      summary: { ...preview('ecus').summary, toInsert: 123, toUpdate: 1, restored: 1 },
    };
    installServer({ 'POST /ecus-preview': () => ({ json: { preview: restoredPreview } }) });
    mount(MANAGER);
    await selectEcus();
    await click(IMPORT_COPY.source.submit);
    await screen.findByRole('heading', { name: IMPORT_COPY.review.title });
    await click(IMPORT_COPY.wizard.next);
    const restore = await screen.findByRole('checkbox', { name: /Khôi phục 1 tờ khai đã xóa/ });
    await act(async () => { fireEvent.click(restore); });
    await click(IMPORT_COPY.confirm.start);
    const dialog = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: IMPORT_COPY.dialog.confirm })); });
    await screen.findByRole('heading', { name: IMPORT_COPY.progress.title });
    expect(callsTo('/ecus-commit')[0].body.restoreDeleted).toBe(true);
  });
});

describe('ImportWizard: quyền', () => {
  it('không có quyền nguồn nào → không render', () => {
    const none = resolveImportWorkspaceAccess({ role: 'staff', permissions: {} });
    const { view } = mount(none);
    expect(view.container.querySelector('h2')).toBeNull();
  });
});
