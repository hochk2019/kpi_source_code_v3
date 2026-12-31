import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveImportWorkspaceAccess } from '@/components/importWorkspace/importWorkspaceAccess';
import type { ImportWorkspaceApi } from '@/components/importWorkspace/importWorkspaceApi';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import type { ImportJob } from '@/components/importWorkspace/importWorkspaceTypes';
import { ImportHistoryTab } from '@/components/importWorkspace/history/ImportHistoryTab';

const baseJob: ImportJob = {
  id: 'j1', source: 'file', status: 'completed', actor: 'lan.tt', reason: '',
  fileName: 'to_khai_thang5.xlsx', rowCount: 4830, from: '', to: '', includeTaxCodes: [], excludeTaxCodes: [],
  createdAt: '2026-05-13T02:15:00.000Z', updatedAt: '2026-05-13T02:15:18.000Z',
  startedAt: '2026-05-13T02:15:00.000Z', finishedAt: '2026-05-13T02:15:18.000Z',
  result: { fetched: 4830, imported: 1200, updated: 300, skipped: 3290, reviewLocked: 40, runAt: '', actor: 'lan.tt', reason: '' },
  error: null,
};
const staleJob: ImportJob = {
  ...baseJob, id: 'j2', source: 'ecus', status: 'failed', actor: 'admin', fileName: null,
  from: '2026-05-07', to: '2026-05-13', result: null,
  startedAt: '2026-05-13T01:00:00.000Z', finishedAt: '2026-05-13T01:15:00.000Z',
  error: { message: 'raw', code: 'job_stale' },
};

const ACCESS = resolveImportWorkspaceAccess({ role: 'staff', permissions: { importUpload: true } });
const READ_ONLY = resolveImportWorkspaceAccess({ role: 'staff', permissions: {} });

const makeApi = (listJobs: ReturnType<typeof vi.fn>) => ({ listJobs }) as unknown as ImportWorkspaceApi;

describe('ImportHistoryTab', () => {
  it('tải danh sách chờ hiện tại từ lịch sử khi người nhập yêu cầu', async () => {
    const listPending = vi.fn().mockResolvedValue({ rows: [] });
    const api = { ...makeApi(vi.fn().mockResolvedValue({ jobs: [], scope: 'all' })), listPending };
    render(<ImportHistoryTab access={ACCESS} api={api} onStartImport={() => undefined} />);
    expect(listPending).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: IMPORT_COPY.pending.title }));
    expect(await screen.findByText(IMPORT_COPY.pending.empty)).toBeTruthy();
    expect(listPending).toHaveBeenCalledTimes(1);
  });
  it('tách số dòng chờ khỏi các dòng bỏ qua khác trong lịch sử', async () => {
    const job = { ...baseJob, result: { ...baseJob.result, skipped: 3, pending: 2 } };
    const listJobs = vi.fn().mockResolvedValue({ jobs: [job], scope: 'all' });
    render(<ImportHistoryTab access={ACCESS} api={makeApi(listJobs)} onStartImport={() => undefined} />);
    const table = await screen.findByRole('table', { hidden: true });
    expect(within(table).getByText('2 dòng chờ')).toBeTruthy();
    expect(within(table).getByText('1')).toBeTruthy();
  });

  beforeEach(() => {
    window.history.replaceState(null, '', '/?importTab=history');
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    proto.hasPointerCapture = () => false;
    proto.releasePointerCapture = () => undefined;
    proto.scrollIntoView = () => undefined;
  });
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('render bảng (caption, scope col) và thẻ mobile từ dữ liệu mẫu', async () => {
    const listJobs = vi.fn().mockResolvedValue({ jobs: [baseJob, staleJob], scope: 'all' });
    render(<ImportHistoryTab access={ACCESS} api={makeApi(listJobs)} onStartImport={() => undefined} />);
    const table = await screen.findByRole('table', { name: IMPORT_COPY.history.tableCaption, hidden: true });
    const headers = within(table).getAllByRole('columnheader', { hidden: true });
    expect(headers).toHaveLength(10);
    headers.forEach((h) => expect(h.getAttribute('scope')).toBe('col'));
    expect(within(table).getByText('to_khai_thang5.xlsx')).toBeTruthy();
    expect(within(table).getByText('07/05/2026 – 13/05/2026')).toBeTruthy();
    expect(within(table).getByText('1.200')).toBeTruthy();
    expect(within(table).getByText('00:18')).toBeTruthy();
    expect(screen.getAllByRole('listitem', { hidden: true })).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 2, name: IMPORT_COPY.history.title })).toBeTruthy();
  });

  it('lỗi job hiển thị ở hàng phụ colSpan; job_stale dùng errors.jobStale', async () => {
    const listJobs = vi.fn().mockResolvedValue({ jobs: [staleJob], scope: 'all' });
    render(<ImportHistoryTab access={ACCESS} api={makeApi(listJobs)} onStartImport={() => undefined} />);
    const table = await screen.findByRole('table', { hidden: true });
    const cell = within(table).getByText(IMPORT_COPY.errors.jobStale, { exact: false });
    expect(cell.closest('td')?.getAttribute('colspan')).toBe('10');
    expect(within(table).queryByText('raw')).toBeNull();
  });

  it('scope own hiện ghi chú', async () => {
    const listJobs = vi.fn().mockResolvedValue({ jobs: [baseJob], scope: 'own' });
    render(<ImportHistoryTab access={ACCESS} api={makeApi(listJobs)} onStartImport={() => undefined} />);
    expect(await screen.findByText(IMPORT_COPY.history.scopeOwn)).toBeTruthy();
  });

  it('đổi bộ lọc nguồn gọi lại API với query đúng và cập nhật URL', async () => {
    const listJobs = vi.fn().mockResolvedValue({ jobs: [baseJob], scope: 'all' });
    render(<ImportHistoryTab access={ACCESS} api={makeApi(listJobs)} onStartImport={() => undefined} />);
    await screen.findByRole('table', { hidden: true });
    await userEvent.click(screen.getByRole('combobox', { name: IMPORT_COPY.history.filters.source }));
    await userEvent.click(await screen.findByRole('option', { name: IMPORT_COPY.history.source.ecus }));
    await waitFor(() =>
      expect(listJobs).toHaveBeenLastCalledWith({ source: 'ecus', status: 'all', limit: 50 }, expect.anything()),
    );
    expect(window.location.search).toContain('historySource=ecus');
    expect(window.location.search).toContain('importTab=history');
  });

  it('rỗng: EmptyState có hành động gọi onStartImport', async () => {
    const onStart = vi.fn();
    const listJobs = vi.fn().mockResolvedValue({ jobs: [], scope: 'all' });
    render(<ImportHistoryTab access={ACCESS} api={makeApi(listJobs)} onStartImport={onStart} />);
    expect(await screen.findByText(IMPORT_COPY.history.empty.title)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: IMPORT_COPY.history.empty.action }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('rỗng nhưng không có tab Nhập dữ liệu: không có nút hành động', async () => {
    const listJobs = vi.fn().mockResolvedValue({ jobs: [], scope: 'all' });
    render(<ImportHistoryTab access={READ_ONLY} api={makeApi(listJobs)} onStartImport={() => undefined} />);
    expect(await screen.findByText(IMPORT_COPY.history.empty.title)).toBeTruthy();
    expect(screen.queryByRole('button', { name: IMPORT_COPY.history.empty.action })).toBeNull();
  });

  it('lỗi tải hiện role=alert', async () => {
    const listJobs = vi.fn().mockRejectedValue(new Error('Mất mạng'));
    render(<ImportHistoryTab access={ACCESS} api={makeApi(listJobs)} onStartImport={() => undefined} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Mất mạng');
  });
});
