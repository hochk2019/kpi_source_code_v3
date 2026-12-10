import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveImportWorkspaceAccess } from '@/components/importWorkspace/importWorkspaceAccess';
import type { ImportWorkspaceApi } from '@/components/importWorkspace/importWorkspaceApi';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import type { ImportJob, ImportUpdateDetail } from '@/components/importWorkspace/importWorkspaceTypes';
import { ImportUpdatesDialog } from '@/components/importWorkspace/ImportUpdatesDialog';
import { formatUpdateValue } from '@/components/importWorkspace/importUpdatesFormat';
import { ImportHistoryTab } from '@/components/importWorkspace/history/ImportHistoryTab';
import { ImportResultPanel } from '@/components/importWorkspace/importWizard/ImportResultPanel';

const U = IMPORT_COPY.updates;

const UPDATES: ImportUpdateDetail[] = [
  {
    key: '10865541563_HN', soTk: '10865541563', nhanh: 'HN', reason: 'source_changed', inBatch: false,
    fields: [
      { field: 'cong_ty', before: 'Công ty Cũ', after: 'Công ty Mới' },
      { field: 'num_items', before: 1, after: 2 },
      { field: 'co_codes', before: null, after: [] },
    ],
  },
  {
    key: '10865541564_HN', soTk: '108655415642', nhanh: 'HN', reason: 'suffix_promoted', inBatch: true,
    fields: [{ field: 'so_tk_full', before: '10865541564', after: '108655415642' }],
  },
  {
    key: '10865541565_HN', soTk: '10865541565', nhanh: 'HN', reason: 'filled_blank',
    fields: [{ field: 'nhan_vien', before: '', after: 'Lan' }],
  },
];

const job = (overrides: Partial<ImportJob> = {}): ImportJob => ({
  id: 'j1', source: 'ecus', status: 'completed', actor: 'admin', reason: '', fileName: null, rowCount: null,
  from: '2026-05-07', to: '2026-05-13', includeTaxCodes: [], excludeTaxCodes: [],
  createdAt: '2026-05-13T02:15:00.000Z', updatedAt: '2026-05-13T02:15:18.000Z',
  startedAt: '2026-05-13T02:15:00.000Z', finishedAt: '2026-05-13T02:15:18.000Z',
  result: { fetched: 120, imported: 117, updated: 3, skipped: 0, reviewLocked: 0, runAt: '', actor: 'admin', reason: '', updatesCount: 3 },
  error: null,
  ...overrides,
});

const detailApi = (result: Record<string, unknown> | null) =>
  ({ readImportJob: vi.fn().mockResolvedValue(job({ result: result as ImportJob['result'] })) });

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

describe('ImportUpdatesDialog', () => {
  it('liệt kê tờ khai, lý do tiếng Việt và bảng Tên trường/Trước/Sau có caption + scope', async () => {
    const api = detailApi({ ...job().result, updates: UPDATES, updatesTruncated: false });
    render(<ImportUpdatesDialog open jobId="j1" source="ecus" updatedCount={3} api={api} onOpenChange={() => undefined} />);

    const dialog = await screen.findByRole('dialog', { name: U.title });
    expect(api.readImportJob).toHaveBeenCalledWith('j1', expect.anything());
    expect(await within(dialog).findByText(U.reason.source_changed)).toBeTruthy();
    expect(within(dialog).getByText(U.reason.suffix_promoted)).toBeTruthy();
    expect(within(dialog).getByText(U.reason.filled_blank)).toBeTruthy();
    expect(within(dialog).getByText(U.inBatch)).toBeTruthy();

    const table = within(dialog).getByRole('table', { name: 'Trường thay đổi của tờ khai 10865541563' });
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers).toEqual([U.columns.field, U.columns.before, U.columns.after]);
    const companyRow = within(table).getByRole('rowheader', { name: IMPORT_COPY.fieldLabels.cong_ty }).closest('tr') as HTMLElement;
    expect(within(companyRow).getByText('Công ty Cũ')).toBeTruthy();
    expect(within(companyRow).getByText('Công ty Mới')).toBeTruthy();
    // null → [] chỉ là chuẩn hóa ô trống: không thành hàng, gom thành ghi chú.
    expect(within(table).queryByRole('rowheader', { name: IMPORT_COPY.fieldLabels.co_codes })).toBeNull();
    expect(within(dialog).getByText('Chuẩn hóa 1 trường trống (giá trị hiển thị không đổi).')).toBeTruthy();

    const staffTable = within(dialog).getByRole('table', { name: 'Trường thay đổi của tờ khai 10865541565' });
    expect(within(staffTable).getByText(U.blank)).toBeTruthy();
  });

  it('job file dùng nhãn nguồn File Excel; job cũ không có updates hiện thông báo; truncated hiện ghi chú', async () => {
    const { unmount } = render(
      <ImportUpdatesDialog open jobId="f1" source="file" updatedCount={1} onOpenChange={() => undefined}
        api={detailApi({ updated: 1, updates: [UPDATES[0]], updatesCount: 600, updatesTruncated: true })} />,
    );
    expect(await screen.findByText(U.reasonFileSourceChanged)).toBeTruthy();
    expect(screen.getByText('Chỉ liệt kê 1/600 tờ khai đầu tiên.')).toBeTruthy();
    unmount();

    render(<ImportUpdatesDialog open jobId="old" source="ecus" updatedCount={89} onOpenChange={() => undefined} api={detailApi({ updated: 89 })} />);
    expect(await screen.findByText(U.unavailable)).toBeTruthy();
  });

  it('formatUpdateValue: rỗng → (trống), boolean → Có/Không, mảng nối dấu phẩy', () => {
    expect(formatUpdateValue(null)).toBe(U.blank);
    expect(formatUpdateValue('')).toBe(U.blank);
    expect(formatUpdateValue([])).toBe(U.blank);
    expect(formatUpdateValue(true)).toBe(U.yes);
    expect(formatUpdateValue(['GP01', 'GP02'])).toBe('GP01, GP02');
    expect(formatUpdateValue(0)).toBe('0');
  });
});

describe('Lịch sử nhập: số Cập nhật mở chi tiết', () => {
  const ACCESS = resolveImportWorkspaceAccess({ role: 'staff', permissions: { syncManage: true } });

  it('chỉ job hoàn tất có updated > 0 mới có nút; bấm mở Dialog', async () => {
    const zero = job({ id: 'z', result: { ...job().result!, updated: 0, updatesCount: 0 } });
    const listJobs = vi.fn().mockResolvedValue({ jobs: [job(), zero], scope: 'all' });
    const readImportJob = vi.fn().mockResolvedValue(job({ result: { ...job().result!, updates: UPDATES } }));
    const api = { listJobs, readImportJob } as unknown as ImportWorkspaceApi;
    render(<ImportHistoryTab access={ACCESS} api={api} onStartImport={() => undefined} />);

    const table = await screen.findByRole('table', { name: IMPORT_COPY.history.tableCaption, hidden: true });
    const buttons = within(table).getAllByRole('button', { name: 'Xem chi tiết 3 tờ khai cập nhật', hidden: true });
    expect(buttons).toHaveLength(1);

    await userEvent.click(buttons[0]);
    expect(await screen.findByRole('dialog', { name: U.title })).toBeTruthy();
    expect(readImportJob).toHaveBeenCalledWith('j1', expect.anything());
  });
});

describe('Bước Kết quả: liên kết Xem chi tiết cập nhật', () => {
  const base = { status: 'done' as const, source: 'file' as const, error: null, onOpenList: () => undefined,
    onReset: () => undefined, onRetry: () => undefined, onBackToReview: () => undefined, headingRef: { current: null } };
  const result = { ...job().result!, jobId: 'f1' };

  it('hiện khi updated > 0 và gọi onShowUpdates; ẩn khi updated = 0', async () => {
    const onShowUpdates = vi.fn();
    const { unmount } = render(<ImportResultPanel {...base} result={result} onShowUpdates={onShowUpdates} />);
    await userEvent.click(screen.getByRole('button', { name: U.open }));
    expect(onShowUpdates).toHaveBeenCalledTimes(1);
    unmount();

    render(<ImportResultPanel {...base} result={{ ...result, updated: 0 }} onShowUpdates={onShowUpdates} />);
    expect(screen.queryByRole('button', { name: U.open })).toBeNull();
  });
});
