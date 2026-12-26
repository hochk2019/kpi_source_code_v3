import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refreshMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/store.js', () => ({ refreshDeclRowsFromServer: refreshMock }));

vi.mock('@/hooks/useAppDialog', () => ({
  useAppDialog: () => ({ alert: vi.fn(), confirm: vi.fn() }),
}));

vi.mock('@/components/declarations/DeclarationsListTab.jsx', () => ({
  default: () => <div data-testid="list-tab-stub" />,
}));

const syncApiMock = vi.hoisted(() => ({ getSyncStatus: vi.fn(), runSync: vi.fn() }));
vi.mock('@/components/declarations/declarationsApi.js', () => ({
  createDeclarationsApi: () => syncApiMock,
}));

const leaveMock = vi.hoisted(() => vi.fn());
vi.mock('@/components/importWorkspace/settings/ImportSettingsTab', async () => {
  const { useEffect } = await import('react');
  return {
    ImportSettingsTab: ({ registerLeaveGuard }: { registerLeaveGuard?: (g: (() => Promise<boolean>) | null) => void }) => {
      useEffect(() => {
        registerLeaveGuard?.(leaveMock);
        return () => registerLeaveGuard?.(null);
      }, [registerLeaveGuard]);
      return <div data-testid="settings-tab-stub" />;
    },
  };
});

import ImportWorkspacePage from '@/components/importWorkspace/ImportWorkspacePage';
import type { ImportWorkspacePanelContext } from '@/components/importWorkspace/ImportWorkspacePage';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';

const STAFF = { role: 'staff', permissions: { importUpload: true } };
const MANAGER = {
  role: 'manager',
  permissions: { importUpload: true, syncManage: true, alertsManage: true },
};
const VIEWER = { role: 'staff', permissions: {} };

const tabNames = () => screen.getAllByRole('tab').map((t) => t.textContent);

describe('ImportWorkspacePage', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    leaveMock.mockReset();
    leaveMock.mockResolvedValue(true);
    refreshMock.mockReset();
    refreshMock.mockResolvedValue([]);
    syncApiMock.getSyncStatus.mockReset();
    syncApiMock.runSync.mockReset();
  });
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('staff chỉ importUpload: 3 tab, không có Cấu hình nguồn', () => {
    render(<ImportWorkspacePage currentUser={STAFF} />);
    expect(tabNames()).toEqual([
      IMPORT_COPY.tabs.list,
      IMPORT_COPY.tabs.import,
      IMPORT_COPY.tabs.history,
    ]);
    expect(screen.getByRole('tablist', { name: IMPORT_COPY.tabs.ariaLabel })).toBeTruthy();
    expect(screen.queryByText(IMPORT_COPY.permission.readOnly.title)).toBeNull();
  });

  it('manager đủ quyền: 4 tab', () => {
    render(<ImportWorkspacePage currentUser={MANAGER} />);
    expect(tabNames()).toHaveLength(4);
  });

  it('chỉ có quyền rà soát vẫn thao tác được, không hiện thông báo chỉ xem', () => {
    render(<ImportWorkspacePage currentUser={{ role: 'staff', permissions: { alertsManage: true } }} />);
    expect(screen.queryByText(IMPORT_COPY.permission.readOnly.title)).toBeNull();
  });

  it('chỉ có quyền xem: 1 tab và banner chỉ đọc', () => {
    render(<ImportWorkspacePage currentUser={VIEWER} />);
    expect(tabNames()).toEqual([IMPORT_COPY.tabs.list]);
    expect(screen.getByText(IMPORT_COPY.permission.readOnly.title)).toBeTruthy();
  });

  it('user null: EmptyState noAccess, không có tab', () => {
    render(<ImportWorkspacePage currentUser={null} />);
    expect(screen.getByText(IMPORT_COPY.permission.noAccess.title)).toBeTruthy();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
  });

  it('trigger mang đúng id focus target', () => {
    render(<ImportWorkspacePage currentUser={STAFF} />);
    expect(screen.getByRole('tab', { name: IMPORT_COPY.tabs.import }).id).toBe('data-importer-stage-1');
    expect(screen.getByRole('tab', { name: IMPORT_COPY.tabs.list }).id).toBe('data-importer-stage-2');
    expect(screen.getByRole('tab', { name: IMPORT_COPY.tabs.history }).id).toBe('data-importer-stage-3');
  });

  it('focus vào trigger Lịch sử thì chọn tab đó', () => {
    render(<ImportWorkspacePage currentUser={STAFF} />);
    act(() => {
      document.getElementById('data-importer-stage-3')!.focus();
    });
    expect(
      screen.getByRole('tab', { name: IMPORT_COPY.tabs.history }).getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('list và import luôn mount (hidden), history unmount khi không chọn', () => {
    render(
      <ImportWorkspacePage
        currentUser={STAFF}
        renderPanels={() => ({
          list: <p>panel-list</p>,
          import: <p>panel-import</p>,
          history: <p>panel-history</p>,
        })}
      />,
    );
    expect(screen.getByText('panel-list')).toBeTruthy();
    expect(screen.getByText('panel-import', { selector: 'p' }).closest('[role="tabpanel"]')?.hasAttribute('hidden')).toBe(true);
    expect(screen.queryByText('panel-history')).toBeNull();
    fireEvent.mouseDown(screen.getByRole('tab', { name: IMPORT_COPY.tabs.history }));
    fireEvent.focus(screen.getByRole('tab', { name: IMPORT_COPY.tabs.history }));
    expect(screen.getByText('panel-history')).toBeTruthy();
  });

  it('onCommitted gọi refreshDeclRowsFromServer rồi tăng listRefreshToken', async () => {
    let ctx!: ImportWorkspacePanelContext;
    render(
      <ImportWorkspacePage
        currentUser={STAFF}
        renderPanels={(c) => {
          ctx = c;
          return { list: <p data-testid="token">{c.listRefreshToken}</p> };
        }}
      />,
    );
    expect(screen.getByTestId('token').textContent).toBe('0');
    await act(async () => {
      await ctx.onCommitted();
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId('token').textContent).toBe('1'));
  });

  it('onOpenList / onOpenSettings đổi tab', async () => {
    let ctx!: ImportWorkspacePanelContext;
    render(
      <ImportWorkspacePage
        currentUser={MANAGER}
        renderPanels={(c) => {
          ctx = c;
          return {};
        }}
      />,
    );
    act(() => ctx.onOpenSettings());
    expect(
      screen.getByRole('tab', { name: IMPORT_COPY.tabs.settings }).getAttribute('aria-selected'),
    ).toBe('true');
    act(() => ctx.onOpenList());
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: IMPORT_COPY.tabs.list }).getAttribute('aria-selected')).toBe('true'),
    );
  });

  it('không render h1', () => {
    const { container } = render(<ImportWorkspacePage currentUser={MANAGER} />);
    expect(container.querySelector('h1')).toBeNull();
  });

  it('rời tab Cấu hình nguồn: guard từ chối thì ở lại, đồng ý thì chuyển', async () => {
    render(<ImportWorkspacePage currentUser={MANAGER} />);
    const tab = (name: string) => screen.getByRole('tab', { name });
    fireEvent.mouseDown(tab(IMPORT_COPY.tabs.settings));
    fireEvent.click(tab(IMPORT_COPY.tabs.settings));
    await waitFor(() => expect(tab(IMPORT_COPY.tabs.settings).getAttribute('aria-selected')).toBe('true'));
    leaveMock.mockResolvedValueOnce(false);
    fireEvent.mouseDown(tab(IMPORT_COPY.tabs.list));
    fireEvent.click(tab(IMPORT_COPY.tabs.list));
    await waitFor(() => expect(leaveMock).toHaveBeenCalledTimes(1));
    expect(tab(IMPORT_COPY.tabs.settings).getAttribute('aria-selected')).toBe('true');
    leaveMock.mockResolvedValueOnce(true);
    fireEvent.mouseDown(tab(IMPORT_COPY.tabs.list));
    fireEvent.click(tab(IMPORT_COPY.tabs.list));
    await waitFor(() => expect(tab(IMPORT_COPY.tabs.list).getAttribute('aria-selected')).toBe('true'));
  });

  it('trạng thái đồng bộ nằm ở hàng tab chung của workspace (R5.3), thấy cả khi xem tab khác', async () => {
    syncApiMock.getSyncStatus.mockResolvedValue({ ok: true, supported: true, enabled: false, running: false, health: 'off' });
    render(<ImportWorkspacePage currentUser={MANAGER} />);
    const sentence = await screen.findByText(/Đồng bộ tự động đang tắt\./);
    const tabrow = screen.getByTestId('import-tabrow');
    expect(tabrow.contains(sentence)).toBe(true);
    expect(tabrow.contains(screen.getByRole('tablist', { name: IMPORT_COPY.tabs.ariaLabel }))).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: IMPORT_COPY.tabs.history }));
    expect(screen.getByText(/Đồng bộ tự động đang tắt\./)).toBeTruthy();
  });
});
