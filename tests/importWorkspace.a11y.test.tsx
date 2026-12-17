import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { toHaveNoViolations } from 'vitest-axe/matchers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

expect.extend({ toHaveNoViolations });

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/auth/localAuth', () => ({ fetchWithAuth: mocks.fetch }));
vi.mock('@/shared/toast', () => ({ toast: mocks.toast }));
vi.mock('@/lib/store.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  refreshDeclRowsFromServer: vi.fn(async () => []),
}));
vi.mock('@/hooks/useAppDialog', () => ({
  useAppDialog: () => ({ alert: vi.fn(), confirm: vi.fn(async () => true) }),
}));
const parsing = vi.hoisted(() => ({ read: vi.fn(), map: vi.fn() }));
vi.mock('@/components/importWorkspace/importWizard/excelImportParsing', async (orig) => ({
  ...(await orig<object>()),
  readImportWorkbook: parsing.read,
  mapSheetRows: parsing.map,
}));

import ImportWorkspacePage from '@/components/importWorkspace/ImportWorkspacePage';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';

const MANAGER = { role: 'manager', permissions: { importUpload: true, syncManage: true, alertsManage: true } };
const preview = (source: string) => ({
  source,
  summary: { received: 4, toInsert: 3, toUpdate: 1, unchanged: 0, reviewLocked: 0, invalid: 0, filteredByTaxCode: 0, unassigned: 0, newTaxCodes: 0 },
  rows: [], rowsTruncated: false, limited: false, issues: [], issuesTruncated: false,
  fetched: 4, range: { from: '', to: '' }, previewHash: 'h1',
});
const ecusConfig = {
  enabled: false, schedule: '0 3 * * *', schedulePreset: { mode: 'daily', value: 1, time: '03:00', cron: '' },
  rangeDays: 7, preferMonthFirst: false, includeTaxCodes: [], excludeTaxCodes: [],
  connection: { server: '', database: 'db', user: 'sa', password: '', port: 1433, requestTimeout: 120, hasPassword: true,
    options: { encrypt: true, trustServerCertificate: false } },
};
const job = {
  id: 'j1', source: 'file', status: 'completed', actor: 'lan.tt', reason: '', fileName: 'a.xlsx', rowCount: 4,
  from: '', to: '', includeTaxCodes: [], excludeTaxCodes: [], createdAt: '2026-05-13T02:15:00.000Z',
  updatedAt: '2026-05-13T02:15:18.000Z', startedAt: '2026-05-13T02:15:00.000Z', finishedAt: '2026-05-13T02:15:18.000Z',
  result: { fetched: 4, imported: 3, updated: 1, skipped: 0, reviewLocked: 0, runAt: '', actor: 'lan.tt', reason: '' }, error: null,
};
const ROUTES: Record<string, unknown> = {
  'POST /file-preview': { preview: preview('file') },
  'POST /file-commit': { result: { fetched: 4, imported: 3, updated: 1, skipped: 0, reviewLocked: 0, runAt: '2026-05-10T10:00:00Z', actor: 'qa', reason: '', jobId: 'job-1' } },
  'POST /ecus-commit': { job: { id: 'job-1', status: 'queued' } },
  'GET /ecus-jobs/job-1': { job: { id: 'job-1', status: 'completed', result: { fetched: 4, imported: 3, updated: 1, skipped: 0, reviewLocked: 0, runAt: '2026-05-10T10:00:00Z', actor: 'qa', reason: '', jobId: 'job-1' } } },
  'POST /ecus-preview': { preview: preview('ecus') },
  'GET /ecus-status': { backend: { ok: true, state: 'ok', checkedAt: '2026-05-10T00:00:00Z' }, database: { ok: true },
    config: { includeTaxCodes: ['0101234567'], connection: { server: 'srv', database: 'db' } } },
  'GET /ecus-config': { config: ecusConfig },
  'GET /ecus-profiles': {
    profiles: [
      { id: 'a', name: 'A', isActive: false, connection: ecusConfig.connection, updatedAt: null, updatedBy: null },
      { id: 'b', name: 'B', isActive: true, connection: { ...ecusConfig.connection, server: 'srv' }, updatedAt: null, updatedBy: null },
    ],
    activeProfileId: 'b',
  },
  'GET /jobs': { jobs: [job], scope: 'all' },
  'GET /co-codes': { config: { version: 1, whitelist: [], blacklist: [], updatedAt: null, updatedBy: null } },
  'GET /co-codes/catalog': {
    catalog: {
      range: { from: '2026-01-01', to: '2026-12-17' },
      codes: [
        { code: 'B01', lineCount: 100, declarationCount: 10 },
        { code: 'B05', lineCount: 50, declarationCount: 5 },
      ],
      noCodeLineCount: 200,
      totalLineCount: 350,
      fetchedAt: '2026-12-17T00:00:00.000Z',
    },
  },
  'GET /alerts/config': { config: { enabled: true, thresholdDays: 7, autoResolveReviewed: false, channel: 'in-app' } },
};

const check = async (container: HTMLElement) => {
  // Luật cấp trang: h1 do thanh trên của app shell cung cấp (cng-6u2), landmark do PageLayout; color-contrast không chạy được trong jsdom (A12 có test riêng).
  const off = { enabled: false };
  const results = await axe(container, {
    rules: { region: off, 'page-has-heading-one': off, 'landmark-one-main': off, 'color-contrast': off },
  });
  expect(results).toHaveNoViolations();
};
const tab = (name: string) => screen.getByRole('tab', { name });
const liveRegions = () => Array.from(document.querySelectorAll('[aria-live]')).filter((el) => !el.closest('[data-sonner-toaster]'));
const click = async (name: string | RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  sessionStorage.clear();
  const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture = () => false;
  proto.releasePointerCapture = () => undefined;
  proto.scrollIntoView = () => undefined;
  mocks.fetch.mockImplementation(async (url: string, init: RequestInit = {}) => {
    const path = url.replace('/api/v4/declarations/imports', '').split('?')[0];
    const body = ROUTES[`${init.method ?? 'GET'} ${path}`] ?? {};
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  parsing.read.mockResolvedValue({ fileName: 'a.xlsx', fileSize: 10, sheetName: 'S', sheetRows: [{ x: 1 }] });
  parsing.map.mockReturnValue([{ so_tk: '1', source_row_number: 2 }]);
});
afterEach(() => {
  cleanup();
  mocks.fetch.mockReset();
  window.history.replaceState(null, '', '/');
});

describe('ImportWorkspacePage: accessibility (A20)', () => {
  it('0 vi phạm axe ở từng tab; đúng một live region của trang (A9)', async () => {
    const user = userEvent.setup();
    const { container } = render(<ImportWorkspacePage currentUser={MANAGER} />);
    await screen.findByText('Xuất Excel');
    await check(container);
    expect(liveRegions()).toHaveLength(1);

    await user.click(tab(IMPORT_COPY.tabs.import));
    await screen.findByRole('heading', { name: IMPORT_COPY.source.title });
    await check(container);

    await user.click(tab(IMPORT_COPY.tabs.history));
    await screen.findByRole('table', { name: IMPORT_COPY.history.tableCaption, hidden: true });
    await check(container);

    await user.click(tab(IMPORT_COPY.tabs.settings));
    await screen.findByLabelText(IMPORT_COPY.settings.connection.server);
    await check(container);
    expect(liveRegions()).toHaveLength(1);
  });

  it('D18: axe mục Kết nối ECUS với 2 hồ sơ — 0 vi phạm', async () => {
    const user = userEvent.setup();
    const { container } = render(<ImportWorkspacePage currentUser={MANAGER} />);
    await user.click(tab(IMPORT_COPY.tabs.settings));
    await screen.findByRole('radiogroup', { name: IMPORT_COPY.settings.connection.profilesTitle });
    await check(container);
  });

  it('F12: axe mục Mã C/O — 0 vi phạm', async () => {
    const user = userEvent.setup();
    const { container } = render(<ImportWorkspacePage currentUser={MANAGER} />);
    await user.click(tab(IMPORT_COPY.tabs.settings));
    await screen.findByRole('radiogroup', { name: IMPORT_COPY.settings.connection.profilesTitle });
    await user.click(screen.getByRole('button', { name: IMPORT_COPY.settings.sections.coCodes }));
    await screen.findByRole('table', { name: IMPORT_COPY.settings.coCodes.tableCaption });
    await check(container);
  });

  it('phím mũi tên đổi tab (A2)', async () => {
    const user = userEvent.setup();
    render(<ImportWorkspacePage currentUser={MANAGER} />);
    act(() => tab(IMPORT_COPY.tabs.list).focus());
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(tab(IMPORT_COPY.tabs.import).getAttribute('aria-selected')).toBe('true'));
    expect(document.activeElement).toBe(tab(IMPORT_COPY.tabs.import));
  });

  it('ImportErrorSummary nhận focus sau submit form lỗi (A8)', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?importTab=settings');
    const { container } = render(<ImportWorkspacePage currentUser={MANAGER} />);
    const server = await screen.findByLabelText(IMPORT_COPY.settings.connection.server);
    await user.clear(screen.getByLabelText(IMPORT_COPY.settings.connection.database));
    await user.click(screen.getByRole('button', { name: IMPORT_COPY.settings.connection.saveProfile }));
    const alert = await screen.findByRole('alert');
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(screen.getByLabelText(IMPORT_COPY.settings.connection.database).getAttribute('aria-invalid')).toBe('true');
    await check(container);
  });
});

describe('ImportWizard: axe từng bước và focus h2 (A4)', () => {
  const openImport = async (user: ReturnType<typeof userEvent.setup>) => {
    const view = render(<ImportWorkspacePage currentUser={MANAGER} />);
    await user.click(tab(IMPORT_COPY.tabs.import));
    await screen.findByRole('heading', { name: IMPORT_COPY.source.title });
    return view;
  };

  it('Excel: bước 1 → 4', async () => {
    const user = userEvent.setup();
    const { container } = await openImport(user);
    const input = container.querySelector('#import-file-input') as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], 'a.xlsx')] } }); });
    await screen.findByText(/a\.xlsx ·/);
    await check(container);

    await click(IMPORT_COPY.source.submit);
    const review = await screen.findByRole('heading', { name: IMPORT_COPY.review.title });
    expect(document.activeElement).toBe(review);
    await check(container);

    await click(IMPORT_COPY.wizard.next);
    const confirm = await screen.findByRole('heading', { name: IMPORT_COPY.confirm.title });
    expect(document.activeElement).toBe(confirm);
    await check(container);

    await click(IMPORT_COPY.confirm.start);
    const dialog = await screen.findByRole('alertdialog');
    await check(document.body);
    await act(async () => { fireEvent.click(dialog.querySelector('button:last-of-type') as HTMLElement); });
    const done = await screen.findByRole('heading', { name: IMPORT_COPY.result.doneTitle });
    expect(document.activeElement).toBe(done);
    await check(container);
  });

  it('ECUS: bước 1 và bước 4 (tiến trình/kết quả)', async () => {
    const user = userEvent.setup();
    const { container } = await openImport(user);
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: /Đồng bộ ECUS/ })); });
    await screen.findByText(new RegExp(IMPORT_COPY.source.ecus.connected));
    await check(container);
    await click(IMPORT_COPY.source.submit);
    await screen.findByRole('heading', { name: IMPORT_COPY.review.title });
    await click(IMPORT_COPY.wizard.next);
    await screen.findByRole('heading', { name: IMPORT_COPY.confirm.title });
    await click(IMPORT_COPY.confirm.start);
    const dialog = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(dialog.querySelector('button:last-of-type') as HTMLElement); });
    await screen.findByRole('heading', { name: IMPORT_COPY.progress.title });
    await check(container);
    const done = await screen.findByRole('heading', { name: IMPORT_COPY.result.doneTitle }, { timeout: 4000 });
    await waitFor(() => expect(document.activeElement).toBe(done));
    await check(container);
    expect(liveRegions()).toHaveLength(1);
  }, 10000);

  it('H9: axe bước Xác nhận có checkbox khôi phục tờ đã xóa — 0 vi phạm', async () => {
    const user = userEvent.setup();
    mocks.fetch.mockImplementation(async (url: string, init: RequestInit = {}) => {
      const path = url.replace('/api/v4/declarations/imports', '').split('?')[0];
      const key = `${init.method ?? 'GET'} ${path}`;
      const body = key === 'POST /ecus-preview'
        ? { preview: { ...preview('ecus'), summary: { ...preview('ecus').summary, restored: 2 } } }
        : (ROUTES[key] ?? {});
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const { container } = await openImport(user);
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: /Đồng bộ ECUS/ })); });
    await screen.findByText(new RegExp(IMPORT_COPY.source.ecus.connected));
    await click(IMPORT_COPY.source.submit);
    await screen.findByRole('heading', { name: IMPORT_COPY.review.title });
    await click(IMPORT_COPY.wizard.next);
    await screen.findByRole('heading', { name: IMPORT_COPY.confirm.title });
    await screen.findByRole('checkbox', { name: 'Khôi phục 2 tờ khai đã xóa (vẫn còn trong dữ liệu nguồn)' });
    await check(container);
  });
});
