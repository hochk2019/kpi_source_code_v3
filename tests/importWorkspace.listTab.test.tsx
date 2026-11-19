import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({ container: {} as Record<string, unknown> }));

vi.mock('@/components/dataImporter/useDataImporterContainerProps.js', () => ({
  default: () => hoisted.container,
}));
vi.mock('@/components/dataImporter/DataImporterDeletedRowsDialog.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterColumnConfigDialog.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterDeletedRowsDialog.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterDuplicateDiffDialog.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterDuplicateReviewDialog.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterSummaryCards.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterUpdatedRowsBanner.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterResultsPanel.jsx', () => ({ default: () => null }));
vi.mock('@/components/dataImporter/DataImporterDuplicateWorkflowControls.jsx', () => ({ default: () => null }));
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
  });
  afterEach(cleanup);

  it('không có 3 tùy chọn import và nút "Hiển thị dữ liệu đã lưu"', () => {
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    expect(screen.queryByText(/Upsert theo 11 số đầu/)).toBeNull();
    expect(screen.queryByText(/Ghi đè toàn bộ/)).toBeNull();
    expect(screen.queryByText(/Tự gán nhân viên/)).toBeNull();
    expect(screen.queryByText('Hiển thị dữ liệu đã lưu')).toBeNull();
  });

  it('refreshToken 0 → 1 gọi tải lại đúng 1 lần với bypassConfirm', () => {
    const { rerender } = render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    const load = hoisted.container.loadSavedRows as ReturnType<typeof vi.fn>;
    expect(load).not.toHaveBeenCalled();
    rerender(<ImportListTab legacyProps={{}} refreshToken={1} />);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith({ bypassConfirm: true });
    rerender(<ImportListTab legacyProps={{}} refreshToken={1} />);
    expect(load).toHaveBeenCalledTimes(1);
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

  it('mount khi mode khác saved thì tải dữ liệu đã lưu', () => {
    hoisted.container = makeContainer({ mode: 'preview' });
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    const load = hoisted.container.loadSavedRows as ReturnType<typeof vi.fn>;
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith({ bypassConfirm: true });
  });

  it('không có tờ khai: EmptyState, có hành động mở tab import khi có quyền', () => {
    hoisted.container = makeContainer({ hasRows: false });
    const onOpenImport = vi.fn();
    render(
      <ImportListTab legacyProps={{}} refreshToken={0} canOpenImport onOpenImport={onOpenImport} />,
    );
    expect(screen.getByText(IMPORT_COPY.list.empty.title)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.list.empty.action }));
    expect(onOpenImport).toHaveBeenCalledTimes(1);
  });

  it('không có tờ khai và không có quyền nhập: không có nút hành động', () => {
    hoisted.container = makeContainer({ hasRows: false });
    render(<ImportListTab legacyProps={{}} refreshToken={0} />);
    expect(screen.getByText(IMPORT_COPY.list.empty.title)).toBeTruthy();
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
});
