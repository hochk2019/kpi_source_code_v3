import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import { resolveImportWorkspaceAccess } from '@/components/importWorkspace/importWorkspaceAccess';
import { ImportSettingsTab } from '@/components/importWorkspace/settings/ImportSettingsTab';
import { resolveSettingsSections } from '@/components/importWorkspace/settings/importSettingsSections';

vi.mock('@/shared/toast', () => ({ toast: { success: vi.fn() } }));
const confirmMock = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useAppDialog', () => ({
  useAppDialog: () => ({ alert: vi.fn(), confirm: confirmMock }),
  AppDialogProvider: ({ children }: { children: unknown }) => children,
}));

const COPY = IMPORT_COPY.settings;
const MANAGER = { role: 'manager', permissions: { syncManage: true, importUpload: true } };
const ALERTS_ONLY = { role: 'staff', permissions: { alertsManage: true } };

const coCodes = { version: 1, whitelist: ['A1'], blacklist: [], updatedAt: null, updatedBy: null };
const ecusConfig = {
  enabled: false,
  schedule: '0 3 * * *',
  schedulePreset: { mode: 'daily', value: 1, time: '03:00', cron: '' },
  rangeDays: 7,
  preferMonthFirst: false,
  includeTaxCodes: [],
  excludeTaxCodes: [],
  connection: {
    server: 'srv', database: 'db', user: 'sa', password: '', port: 1433, requestTimeout: 120,
    hasPassword: true, options: { encrypt: true, trustServerCertificate: false },
  },
};
const coConfig = { enabled: true, cron: '0 2 * * *', rangeDays: 7, threshold: 5, sampleLimit: 50, updatedAt: null, updatedBy: null };
const coState = {
  lastRunAt: null, range: null, mismatchCount: 0, totalChecked: 0, status: 'idle', error: null,
  durationMs: 0, mismatches: [], triggered: false, limited: false, actor: null, reason: null,
};
const alertConfig = { enabled: true, thresholdDays: 7, autoResolveReviewed: false, channel: 'in-app' };

function makeApi() {
  return {
    readEcusConfig: vi.fn().mockResolvedValue(ecusConfig),
    saveEcusConfig: vi.fn(),
    readEcusStatus: vi.fn(),
    readCoCodes: vi.fn().mockResolvedValue(coCodes),
    saveCoCodes: vi.fn(),
    readCoDiscrepancy: vi.fn().mockResolvedValue({ config: coConfig, state: coState }),
    saveCoDiscrepancyConfig: vi.fn(),
    runCoDiscrepancy: vi.fn(),
    readAlertConfig: vi.fn().mockResolvedValue(alertConfig),
    saveAlertConfig: vi.fn(),
  };
}
function renderTab(user: typeof MANAGER | typeof ALERTS_ONLY, api = makeApi(), registerLeaveGuard?: (g: (() => Promise<boolean>) | null) => void) {
  const access = resolveImportWorkspaceAccess(user);
  render(
    <ImportSettingsTab access={access} api={api as never} registerLeaveGuard={registerLeaveGuard} />,
  );
  return api;
}

const navButton = (name: string) => within(screen.getByRole('navigation', { name: COPY.sectionSelect })).getByRole('button', { name });

describe('ImportSettingsTab', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    confirmMock.mockReset();
  });
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('resolveSettingsSections theo quyền', () => {
    expect(resolveSettingsSections(resolveImportWorkspaceAccess(MANAGER))).toEqual(['connection', 'filters', 'coCodes', 'coMonitor']);
    expect(resolveSettingsSections(resolveImportWorkspaceAccess(ALERTS_ONLY))).toEqual(['alerts']);
    expect(resolveSettingsSections(resolveImportWorkspaceAccess({ role: 'admin', permissions: { syncManage: true, alertsManage: true } }))).toHaveLength(5);
  });

  it('quyền nguồn: 4 section, mặc định connection, ghi importSection lên URL', async () => {
    const user = userEvent.setup();
    renderTab(MANAGER);
    expect(await screen.findByLabelText(COPY.connection.server)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: COPY.title })).toBeTruthy();
    expect(within(screen.getByRole('navigation', { name: COPY.sectionSelect })).getAllByRole('button')).toHaveLength(4);
    expect(navButton(COPY.sections.connection).getAttribute('aria-current')).toBe('page');
    await user.click(navButton(COPY.sections.coCodes));
    expect(await screen.findByLabelText(COPY.coCodes.whitelist)).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get('importSection')).toBe('coCodes');
  });

  it('chỉ alertsManage: chỉ thấy section alerts', async () => {
    renderTab(ALERTS_ONLY);
    expect(await screen.findByLabelText(COPY.alerts.thresholdDays)).toBeTruthy();
    expect(within(screen.getByRole('navigation', { name: COPY.sectionSelect })).getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByLabelText(COPY.connection.server)).toBeNull();
  });

  it('đọc importSection từ URL; giá trị không được phép → section đầu', async () => {
    window.history.replaceState(null, '', '/?importSection=coCodes');
    renderTab(MANAGER);
    expect(await screen.findByLabelText(COPY.coCodes.whitelist)).toBeTruthy();
    cleanup();
    window.history.replaceState(null, '', '/?importSection=alerts');
    renderTab(MANAGER);
    expect(await screen.findByLabelText(COPY.connection.server)).toBeTruthy();
  });

  it('đổi section khi dirty: hỏi xác nhận, Hủy giữ section cũ, Đồng ý chuyển', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?importSection=coCodes');
    renderTab(MANAGER);
    const wl = await screen.findByLabelText(COPY.coCodes.whitelist);
    await user.type(wl, 'Z9');
    confirmMock.mockResolvedValueOnce(false);
    await user.click(navButton(COPY.sections.connection));
    await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
    expect(confirmMock.mock.calls[0][0]).toBe(COPY.unsavedConfirm);
    expect(screen.getByLabelText(COPY.coCodes.whitelist)).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get('importSection')).toBe('coCodes');

    confirmMock.mockResolvedValueOnce(true);
    await user.click(navButton(COPY.sections.connection));
    expect(await screen.findByLabelText(COPY.connection.server)).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get('importSection')).toBe('connection');
  });

  it('form sạch: đổi section không hỏi xác nhận', async () => {
    const user = userEvent.setup();
    renderTab(MANAGER);
    await screen.findByLabelText(COPY.connection.server);
    await user.click(navButton(COPY.sections.coCodes));
    expect(await screen.findByLabelText(COPY.coCodes.whitelist)).toBeTruthy();
    expect(confirmMock).not.toHaveBeenCalled();
  });

  it('đăng ký leaveGuard: sạch → true không hỏi; dirty → hỏi xác nhận', async () => {
    const user = userEvent.setup();
    let guard: (() => Promise<boolean>) | null = null;
    window.history.replaceState(null, '', '/?importSection=coCodes');
    renderTab(MANAGER, makeApi(), (g) => { guard = g; });
    const wl = await screen.findByLabelText(COPY.coCodes.whitelist);
    await waitFor(() => expect(guard).not.toBeNull());
    await expect(guard!()).resolves.toBe(true);
    expect(confirmMock).not.toHaveBeenCalled();
    await user.type(wl, 'Z9');
    confirmMock.mockResolvedValueOnce(false);
    await expect(guard!()).resolves.toBe(false);
    expect(confirmMock).toHaveBeenCalledTimes(1);
  });
  it('dirty bật beforeunload', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?importSection=coCodes');
    renderTab(MANAGER);
    const wl = await screen.findByLabelText(COPY.coCodes.whitelist);
    await user.type(wl, 'Z9');
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
