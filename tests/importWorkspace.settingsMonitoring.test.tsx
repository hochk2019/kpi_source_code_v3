import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoDiscrepancyMonitorForm } from '@/components/importWorkspace/settings/CoDiscrepancyMonitorForm';
import { DeclarationAlertConfigForm } from '@/components/importWorkspace/settings/DeclarationAlertConfigForm';
import type { ImportWorkspaceApi } from '@/components/importWorkspace/importWorkspaceApi';

vi.mock('@/shared/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const coConfig = {
  enabled: true, cron: '0 2 * * *', rangeDays: 7, threshold: 5, sampleLimit: 50, updatedAt: null, updatedBy: null,
};
const coState = {
  lastRunAt: null, range: null, mismatchCount: 3, totalChecked: 40, status: 'idle', error: null,
  durationMs: 0, mismatches: [], triggered: false, limited: false, actor: null, reason: null,
};
const alertConfig = { enabled: true, thresholdDays: 7, autoResolveReviewed: false, channel: 'in-app' };

function makeApi(over: Partial<ImportWorkspaceApi> = {}) {
  return {
    readCoDiscrepancy: vi.fn().mockResolvedValue({ config: coConfig, state: coState }),
    saveCoDiscrepancyConfig: vi.fn(async (c) => c),
    runCoDiscrepancy: vi.fn().mockResolvedValue({}),
    readAlertConfig: vi.fn().mockResolvedValue(alertConfig),
    saveAlertConfig: vi.fn(async (c) => ({ config: c })),
    ...over,
  } as unknown as ImportWorkspaceApi & Record<string, ReturnType<typeof vi.fn>>;
}

afterEach(cleanup);

describe('CoDiscrepancyMonitorForm', () => {
  let api: ReturnType<typeof makeApi>;
  beforeEach(() => { api = makeApi(); });

  async function open() {
    render(<CoDiscrepancyMonitorForm api={api} />);
    return screen.findByLabelText('Số ngày đối soát');
  }

  it.each([
    ['Số ngày đối soát', '0'],
    ['Số ngày đối soát', '32'],
    ['Số mẫu chênh lệch lưu lại', '201'],
    ['Ngưỡng cảnh báo chênh lệch', '-1'],
  ])('chặn lưu khi %s = %s', async (label, value) => {
    await open();
    const input = screen.getByLabelText(label);
    fireEvent.change(input, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));
    await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'));
    expect(input).toHaveAttribute('aria-describedby');
    expect(api.saveCoDiscrepancyConfig).not.toHaveBeenCalled();
  });

  it('lưu gửi đúng body', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Số mẫu chênh lệch lưu lại'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));
    await waitFor(() => expect(api.saveCoDiscrepancyConfig).toHaveBeenCalledWith({ ...coConfig, sampleLimit: 100 }));
  });

  it('"Chạy đối soát ngay" gọi API rồi tải lại trạng thái', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Chạy đối soát ngay' }));
    await waitFor(() => expect(api.runCoDiscrepancy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(api.readCoDiscrepancy).toHaveBeenCalledTimes(2));
  });
});

describe('DeclarationAlertConfigForm', () => {
  it.each(['0', '91'])('chặn lưu khi thresholdDays = %s', async (value) => {
    const api = makeApi();
    render(<DeclarationAlertConfigForm api={api} />);
    const input = await screen.findByLabelText('Cảnh báo sau (ngày)');
    fireEvent.change(input, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));
    await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'));
    expect(api.saveAlertConfig).not.toHaveBeenCalled();
  });

  it('kênh chỉ đọc; lưu gửi đúng body', async () => {
    const api = makeApi();
    render(<DeclarationAlertConfigForm api={api} />);
    expect(await screen.findByLabelText('Kênh gửi')).toHaveAttribute('readonly');
    fireEvent.change(screen.getByLabelText('Cảnh báo sau (ngày)'), { target: { value: '14' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));
    await waitFor(() =>
      expect(api.saveAlertConfig).toHaveBeenCalledWith({ ...alertConfig, thresholdDays: 14 }),
    );
  });
});

