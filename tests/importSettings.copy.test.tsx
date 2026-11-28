import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CoDiscrepancyMonitorForm } from '@/components/importWorkspace/settings/CoDiscrepancyMonitorForm';
import { DeclarationAlertConfigForm } from '@/components/importWorkspace/settings/DeclarationAlertConfigForm';

function coMonitorApi(status: string) {
  return {
    readCoDiscrepancy: vi.fn().mockResolvedValue({
      config: { enabled: false, cron: '30 4 * * *', rangeDays: 3, threshold: 10, sampleLimit: 500 },
      state: {
        lastRunAt: null, range: null, mismatchCount: 0, totalChecked: 0,
        status, error: null, durationMs: 0, mismatches: [],
        triggered: false, limited: false, actor: null, reason: null,
      },
    }),
    saveCoDiscrepancyConfig: vi.fn(),
    runCoDiscrepancy: vi.fn(),
  } as never;
}

function alertApi(channel: string) {
  return {
    readAlertConfig: vi.fn().mockResolvedValue({
      enabled: true, thresholdDays: 2, autoResolveReviewed: true, channel,
    }),
    saveAlertConfig: vi.fn(),
  } as never;
}

describe('trạng thái đối soát C/O hiển thị tiếng Việt', () => {
  it('không hiển thị "idle" thô', async () => {
    render(<CoDiscrepancyMonitorForm api={coMonitorApi('idle')} />);
    await waitFor(() => expect(screen.getByText('Chạy đối soát ngay')).toBeTruthy());
    expect(screen.queryByText('idle')).toBeNull();
  });

  it('ok/error được dịch, giá trị lạ vẫn hiển thị nguyên', async () => {
    const { unmount } = render(<CoDiscrepancyMonitorForm api={coMonitorApi('ok')} />);
    await waitFor(() => expect(screen.getByText('Chạy đối soát ngay')).toBeTruthy());
    expect(screen.queryByText(/\bok\b/)).toBeNull();
    unmount();
    render(<CoDiscrepancyMonitorForm api={coMonitorApi('error')} />);
    await waitFor(() => expect(screen.getAllByText('Chạy đối soát ngay').length).toBeGreaterThan(0));
  });
});

describe('kênh gửi cảnh báo hiển thị tiếng Việt', () => {
  it('không hiển thị "audit" thô', async () => {
    render(<DeclarationAlertConfigForm api={alertApi('audit')} />);
    await waitFor(() => expect(screen.getByLabelText('Kênh gửi')).toBeTruthy());
    const input = screen.getByLabelText('Kênh gửi') as HTMLInputElement;
    expect(input.value).not.toBe('audit');
    expect(input.value).toMatch(/nhật ký/i);
  });
});
