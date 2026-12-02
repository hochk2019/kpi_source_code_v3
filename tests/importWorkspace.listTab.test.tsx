import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({
  container: {} as Record<string, unknown>,
  refresh: vi.fn(),
  summaryCardsProps: null as Record<string, unknown> | null,
}));

vi.mock('@/lib/store.js', () => ({
  refreshDeclRowsFromServer: (...args: unknown[]) => hoisted.refresh(...args),
}));

vi.mock('@/components/dataImporter/useDataImporterContainerProps.js', () => ({
  default: () => hoisted.container,
}));
vi.mock('@/components/dataImporter/DataImporterDeletedRowsDialog.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterColumnConfigDialog.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterDeletedRowsDialog.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterDuplicateDiffDialog.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterDuplicateReviewDialog.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterSummaryCards.jsx', () => ({
  default: (props: Record<string, unknown>) => {
    hoisted.summaryCardsProps = props;
    return null;
  },
}));
vi.mock('@/components/dataImporter/DataImporterUpdatedRowsBanner.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterResultsPanel.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterDuplicateWorkflowControls.jsx', () => ({
  default: ({ extraToolsContent }: { extraToolsContent?: React.ReactNode }) => (
    <>{extraToolsContent}</>
  ),
}));
vi.mock('@/components/dataImporter/DataImporterFilterPresetControls.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterGridToolbarControls.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterQueryFilterControls.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterSelectionActions.jsx', () => ({ default: () => null }));
// Panel thật để kiểm tra các tùy chọn import không còn render.
import ImportListTab from '@/components/importWorkspace/ImportListTab';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';

function makeContainer(over: Record<string, unknown> = {}) {
  return {
    mode: 'saved',
    hasRows: true,
    loadSavedRows: vi.fn(),
    fetchAlerts: vi.fn(),
    fetchSyncConfig: vi.fn(),
    listControlsPanelProps: {
      mode: 'saved',
      total: 3,
      queryFilterControlsProps: {},
    },
    resultsPanelProps: {},
    ...over,
  };
}

describe('ImportListTab', () => {
  beforeEach(() => {
    hoisted.container = makeContainer();
    hoisted.refresh.mockReset();
    hoisted.refresh.mockResolvedValue([]);
  });
  afterEach(cleanup);

  it('không có 3 tùy chọn import và nút "Hiển thị dữ liệu đã lưu"', () => {
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    expect(screen.queryByText(/Upsert theo 11 số đầu/)).toBeNull();
    expect(screen.queryByText(/Ghi đè toàn bộ/)).toBeNull();
    expect(screen.queryByText(/Tự gán nhân viên/)).toBeNull();
    expect(screen.queryByText('Hiển thị dữ liệu đã lưu')).toBeNull();
  });

  it('refreshToken 0 → 1 gọi tải lại đúng 1 lần với bypassConfirm', async () => {
    const { rerender } = render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    const load = hoisted.container.loadSavedRows as ReturnType<typeof vi.fn>;
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1)); // lần tải khi mount
    rerender(<ImportListTab legacyProps={{}} refreshToken={1} />);
    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenLastCalledWith({ bypassConfirm: true, preserveFilters: true });
    rerender(<ImportListTab legacyProps={{}} refreshToken={1} />);
    expect(load).toHaveBeenCalledTimes(2);
  });

  // Hồi quy 14.2: mở thẳng tab Danh sách (mode mặc định 'saved', cache trống)
  // phải nạp decl_rows_v1 từ máy chủ rồi mới đọc danh sách.
  it('mount ở mode saved: nạp từ máy chủ trước, sau đó mới tải danh sách', async () => {
    const order: string[] = [];
    hoisted.refresh.mockImplementation(async () => {
      order.push('refresh');
    });
    hoisted.container = makeContainer({
      loadSavedRows: vi.fn(() => {
        order.push('load');
      }),
    });
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    await waitFor(() => expect(order).toEqual(['refresh', 'load']));
    expect(hoisted.container.loadSavedRows).toHaveBeenCalledWith({ bypassConfirm: true, preserveFilters: true });
  });

  it('mount: tải danh sách với preserveFilters để không xoá filter từ deep-link (cng-bsed)', async () => {
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    const load = hoisted.container.loadSavedRows as ReturnType<typeof vi.fn>;
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    expect(load).toHaveBeenCalledWith({ bypassConfirm: true, preserveFilters: true });
  });

  it('nạp từ máy chủ lỗi vẫn tải danh sách từ cache', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    hoisted.refresh.mockRejectedValueOnce(new Error('offline'));
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    const load = hoisted.container.loadSavedRows as ReturnType<typeof vi.fn>;
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    warn.mockRestore();
  });

  it('chưa tải xong lần đầu thì không hiện EmptyState', async () => {
    let release: () => void = () => {};
    hoisted.refresh.mockImplementation(() => new Promise<void>((r) => { release = r; }));
    hoisted.container = makeContainer({ hasRows: false });
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    await waitFor(() => expect(hoisted.refresh).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(IMPORT_COPY.list.empty.title)).toBeNull();
    release();
    await screen.findByText(IMPORT_COPY.list.empty.title);
  });

  it('refreshToken đổi làm mới cả alerts và cấu hình đồng bộ (banner "vừa cập nhật")', () => {
    const { rerender } = render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    const alerts = hoisted.container.fetchAlerts as ReturnType<typeof vi.fn>;
    const syncConfig = hoisted.container.fetchSyncConfig as ReturnType<typeof vi.fn>;
    expect(alerts).not.toHaveBeenCalled();
    expect(syncConfig).not.toHaveBeenCalled();
    rerender(<ImportListTab legacyProps={{}} refreshToken={1} />);
    expect(alerts).toHaveBeenCalledTimes(1);
    expect(syncConfig).toHaveBeenCalledTimes(1);
  });

  it('mount khi mode khác saved thì tải dữ liệu đã lưu', async () => {
    hoisted.container = makeContainer({ mode: 'preview' });
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    const load = hoisted.container.loadSavedRows as ReturnType<typeof vi.fn>;
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    // Quay lại từ preview import: reset phiên như cũ, không giữ filter.
    expect(load).toHaveBeenCalledWith({ bypassConfirm: true, preserveFilters: false });
  });

  it('không có tờ khai: EmptyState, có hành động mở tab import khi có quyền', async () => {
    hoisted.container = makeContainer({ hasRows: false });
    const onOpenImport = vi.fn();
    render(
      <ImportListTab legacyProps={{}} refreshToken={0} canOpenImport onOpenImport={onOpenImport} />,
    );
    expect(await screen.findByText(IMPORT_COPY.list.empty.title)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.list.empty.action }));
    expect(onOpenImport).toHaveBeenCalledTimes(1);
  });

  it('không có tờ khai và không có quyền nhập: không có nút hành động', async () => {
    hoisted.container = makeContainer({ hasRows: false });
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    expect(await screen.findByText(IMPORT_COPY.list.empty.title)).toBeTruthy();
    expect(screen.queryByRole('button', { name: IMPORT_COPY.list.empty.action })).toBeNull();
  });

  it('có quyền xem dữ liệu đã lưu: nút "Danh sách tờ khai đã xóa" mở dialog', () => {
    const onOpenDeletedList = vi.fn();
    hoisted.container = makeContainer({ canViewSavedRows: true, onOpenDeletedList });
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    fireEvent.click(screen.getByTestId('deleted-list-trigger'));
    expect(onOpenDeletedList).toHaveBeenCalledTimes(1);
  });

  it('không có quyền xem dữ liệu đã lưu: không có nút tờ khai đã xóa', () => {
    hoisted.container = makeContainer({ canViewSavedRows: false, onOpenDeletedList: vi.fn() });
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    expect(screen.queryByTestId('deleted-list-trigger')).toBeNull();
  });

  describe('the Can doi chieu lai (C1)', () => {
    it('needsReconcile bat/tat filter qua cardActions', () => {
      const onFilterNeedsReconcileChange = vi.fn();
      hoisted.container = makeContainer({
        listControlsPanelProps: {
          mode: 'saved',
          total: 3,
          queryFilterControlsProps: { filterNeedsReconcile: true, onFilterNeedsReconcileChange },
        },
      });
      render(<ImportListTab legacyProps={{}} refreshToken={0} />);
      const props = hoisted.summaryCardsProps as {
        cardActions?: { needsReconcile?: { active: boolean; onToggle: (v: boolean) => void } };
      } | null;
      expect(props?.cardActions?.needsReconcile?.active).toBe(true);
      props?.cardActions?.needsReconcile?.onToggle(false);
      expect(onFilterNeedsReconcileChange).toHaveBeenCalledWith(false);
    });

    it('khach chi xem: cot va bo loc van hien, khong co cong cu doi chieu', () => {
      const onFilterNeedsReconcileChange = vi.fn();
      hoisted.container = makeContainer({
        isReadOnlyForEdits: true,
        listControlsPanelProps: {
          mode: 'saved',
          total: 3,
          queryFilterControlsProps: { onFilterNeedsReconcileChange },
        },
      });
      render(<ImportListTab legacyProps={{}} refreshToken={0} />);
      const props = hoisted.summaryCardsProps as {
        cardActions?: { needsReconcile?: { active: boolean; onToggle: (v: boolean) => void } };
      } | null;
      expect(props?.cardActions?.needsReconcile?.active).toBe(false);
      props?.cardActions?.needsReconcile?.onToggle(true);
      expect(onFilterNeedsReconcileChange).toHaveBeenCalledWith(true);
    });
  });
});
