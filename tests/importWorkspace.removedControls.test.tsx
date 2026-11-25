import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/store.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  refreshDeclRowsFromServer: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/hooks/useAppDialog', () => ({
  useAppDialog: () => ({ alert: vi.fn(), confirm: vi.fn() }),
}));

import DataImporter from '@/components/DataImporter';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import { ShellPageTitleContext } from '../packages/ui/src/pageTitleContext';

const ADMIN = {
  role: 'admin',
  permissions: { importUpload: true, syncManage: true, alertsManage: true, importEdit: true },
};

const REMOVED_TEXTS = [
  'Upsert theo 11 số đầu',
  'Ghi đè toàn bộ dữ liệu hiện có',
  'Quản lý Nhập liệu',
  'Import dữ liệu',
  'Hiển thị dữ liệu đã lưu',
];

const expectNoRemovedControls = () => {
  const body = document.body.textContent ?? '';
  for (const text of REMOVED_TEXTS) expect(body).not.toContain(text);
  expect(screen.queryByRole('tab', { name: 'Xem trước' })).toBeNull();
  expect(screen.queryByRole('tab', { name: 'Lịch sử' })).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Import dữ liệu' })).toBeNull();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
};

describe('Khu Nhập liệu: control thừa không còn render (Req 9.5)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ ok: true, items: [], rows: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })),
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });

  it('đi qua 4 tab: không có control/tab/tiêu đề đã gỡ, đúng 1 h1', () => {
    render(<DataImporter currentUser={ADMIN} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual([
      IMPORT_COPY.tabs.list,
      IMPORT_COPY.tabs.import,
      IMPORT_COPY.tabs.history,
      IMPORT_COPY.tabs.settings,
    ]);
    expectNoRemovedControls();
    for (const tab of tabs) {
      fireEvent.mouseDown(tab);
      fireEvent.focus(tab);
      fireEvent.click(tab);
      expect(tab.getAttribute('aria-selected')).toBe('true');
      expectNoRemovedControls();
    }
  });

  // cng-6u2: trong app shell, h1 "Nhập liệu tờ khai" nằm ở thanh trên; trang không render h1 thứ hai.
  it('trong app shell: trang không tự render h1', () => {
    render(
      <ShellPageTitleContext.Provider value>
        <DataImporter currentUser={ADMIN} />
      </ShellPageTitleContext.Provider>,
    );
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);
  });

  it('các file đã xóa ở 12.1–12.4 không còn trong src', () => {
    const removed = [
      'components/dataImporter/DataImporterShell.jsx',
      'components/dataImporter/dataImporterShellProps.js',
      'components/dataImporter/DataImporterFileActions.jsx',
      'components/dataImporter/DataImporterImportPreviewSummary.jsx',
      'components/dataImporter/dataImporterWorkflowGuideState.js',
      'components/dataImporter/DataImporterWorkflowGuide.jsx',
      'components/dataImporter/DataImporterSyncConfigPanel.jsx',
      'components/dataImporter/DataImporterCoCodeConfigPanel.jsx',
      'components/dataImporter/DataImporterMonitoringPanel.jsx',
      'components/dataImporter/dataImporterSyncPanelProps.js',
      'components/dataImporter/useDataImporterSync.js',
      'components/dataImporter/useDataImporterCoMonitoring.js',
      'components/ecus-sync/EcusSyncTab.tsx',
      'components/ecus-sync/ConfigPanel.tsx',
      'components/ecus-sync/ControlsBar.tsx',
      'components/ecus-sync/ProgressIndicator.tsx',
      'components/ecus-sync/ErrorPresenter.tsx',
      'components/ecus-sync/TimeoutControl.tsx',
      'components/ecus-sync/index.ts',
      'hooks/useEcusSyncTab.ts',
      'hooks/useEcusPolling.ts',
    ];
    const stillThere = removed.filter((p) => existsSync(resolve(process.cwd(), 'src', p)));
    expect(stillThere).toEqual([]);
  });
});
