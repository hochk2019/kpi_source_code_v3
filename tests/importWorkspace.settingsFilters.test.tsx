import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import type { EcusSyncConfig } from '@/components/importWorkspace/importWorkspaceTypes';
import { EcusFilterScheduleForm } from '@/components/importWorkspace/settings/EcusFilterScheduleForm';

vi.mock('@/shared/toast', () => ({ toast: { success: vi.fn() } }));

const COPY = IMPORT_COPY.settings.filters;

function makeConfig(): EcusSyncConfig {
  return {
    enabled: true,
    schedule: '0 3 * * *',
    scheduleDescription: 'Lúc 03:00 hằng ngày',
    schedulePreset: { mode: 'daily', value: 1, time: '03:00', cron: '0 3 * * *' },
    rangeDays: 7,
    preferMonthFirst: false,
    includeTaxCodes: ['0100109106'],
    excludeTaxCodes: [],
    connection: { server: 's', options: { encrypt: true, trustServerCertificate: false }, hasPassword: true },
  };
}

function makeApi(config = makeConfig()) {
  return {
    readEcusConfig: vi.fn().mockResolvedValue(config),
    saveEcusConfig: vi.fn(async (c: Partial<EcusSyncConfig>) => ({ ...config, ...c })),
  };
}

async function setup() {
  const api = makeApi();
  render(<EcusFilterScheduleForm api={api} />);
  await screen.findByLabelText(COPY.include);
  return api;
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.settings.save }));

describe('EcusFilterScheduleForm', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it('hiển thị MST đã lưu và mô tả lịch chỉ đọc', async () => {
    await setup();
    expect((screen.getByLabelText(COPY.include) as HTMLTextAreaElement).value).toBe('0100109106');
    expect(screen.getByTestId('ecus-schedule-description').textContent).toContain('Lúc 03:00 hằng ngày');
  });

  it('MST sai báo lỗi tại trường, liệt kê giá trị sai và không gọi API', async () => {
    const api = await setup();
    type(COPY.exclude, '123, 0100109106');
    save();
    const input = screen.getByLabelText(COPY.exclude);
    await waitFor(() => expect(input.getAttribute('aria-invalid')).toBe('true'));
    expect(document.getElementById('ecus-exclude-mst-error')?.textContent).toBe(COPY.invalidMst.replace('{values}', '123'));
    expect(input.getAttribute('aria-describedby')).toContain('ecus-exclude-mst-error');
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('minutes ngoài 5–59 báo lỗi', async () => {
    const api = await setup();
    type(COPY.scheduleMode, 'minutes');
    type(COPY.value, '4');
    save();
    await waitFor(() => expect(screen.getByLabelText(COPY.value).getAttribute('aria-invalid')).toBe('true'));
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('custom cron sai số trường báo lỗi', async () => {
    const api = await setup();
    type(COPY.scheduleMode, 'custom');
    type(COPY.cron, '0 3 * *');
    save();
    await waitFor(() => expect(screen.getByLabelText(COPY.cron).getAttribute('aria-invalid')).toBe('true'));
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('rangeDays ngoài 1–31 báo lỗi', async () => {
    const api = await setup();
    type(COPY.rangeDays, '32');
    save();
    await waitFor(() => expect(screen.getByLabelText(COPY.rangeDays).getAttribute('aria-invalid')).toBe('true'));
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('lưu gửi preservePassword true, không gửi connection, MST đã chuẩn hóa', async () => {
    const api = await setup();
    type(COPY.include, '0100109106\n0100109106-001, 0100109107');
    type(COPY.rangeDays, '10');
    save();
    await waitFor(() => expect(api.saveEcusConfig).toHaveBeenCalledTimes(1));
    const [config, preserve] = api.saveEcusConfig.mock.calls[0];
    expect(preserve).toBe(true);
    expect(config).not.toHaveProperty('connection');
    expect(config.includeTaxCodes).toEqual(['0100109106', '0100109106001', '0100109107']);
    expect(config.rangeDays).toBe(10);
    expect(config.schedulePreset).toMatchObject({ mode: 'daily', time: '03:00' });
  });
});
