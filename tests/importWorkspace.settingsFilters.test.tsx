import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import type { EcusSyncConfig } from '@/components/importWorkspace/importWorkspaceTypes';
import { EcusFilterScheduleForm } from '@/components/importWorkspace/settings/EcusFilterScheduleForm';

vi.mock('@/shared/toast', () => ({ toast: { success: vi.fn() } }));

const COPY = IMPORT_COPY.settings.filters;

function makeAuto() {
  return {
    everyMinutes: 30,
    workStart: '07:00',
    workEnd: '19:00',
    workDays: [1, 2, 3, 4, 5, 6],
    nightlyTime: '03:00',
    dayWindowDays: 2,
    nightWindowDays: 7,
    inventoryMonths: 13,
    lateGraceDays: 3,
    lateTrackingSince: '2026-11-01',
  };
}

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
    auto: makeAuto(),
    connection: { server: 's', options: { encrypt: true, trustServerCertificate: false }, hasPassword: true },
  } as EcusSyncConfig;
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

  it('hiển thị MST đã lưu và các trường auto theo cấu hình', async () => {
    await setup();
    expect((screen.getByLabelText(COPY.include) as HTMLTextAreaElement).value).toBe('0100109106');
    expect((screen.getByLabelText(COPY.autoEvery) as HTMLSelectElement).value).toBe('30');
    expect((screen.getByLabelText(COPY.autoWorkFrom) as HTMLInputElement).value).toBe('07:00');
    expect((screen.getByLabelText(COPY.autoWorkTo) as HTMLInputElement).value).toBe('19:00');
    expect((screen.getByLabelText(COPY.autoNightlyAt) as HTMLInputElement).value).toBe('03:00');
    expect((screen.getByLabelText(COPY.autoDayWindow) as HTMLInputElement).value).toBe('2');
    expect((screen.getByLabelText(COPY.autoNightWindow) as HTMLInputElement).value).toBe('7');
    expect((screen.getByLabelText(COPY.autoInventory) as HTMLInputElement).value).toBe('13');
    expect((screen.getByLabelText(COPY.autoLateGrace) as HTMLInputElement).value).toBe('3');
    // Thứ Hai..thứ Bảy tick, Chủ nhật không tick.
    expect((screen.getByLabelText('Thứ Hai') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Chủ nhật') as HTMLInputElement).checked).toBe(false);
  });

  it('cấu hình thiếu auto thì điền mặc định của 6.1', async () => {
    const config = makeConfig();
    delete (config as Record<string, unknown>).auto;
    const api = makeApi(config);
    render(<EcusFilterScheduleForm api={api} />);
    await screen.findByLabelText(COPY.include);
    expect((screen.getByLabelText(COPY.autoEvery) as HTMLSelectElement).value).toBe('30');
    expect((screen.getByLabelText(COPY.autoInventory) as HTMLInputElement).value).toBe('13');
    expect((screen.getByLabelText(COPY.autoLateGrace) as HTMLInputElement).value).toBe('3');
  });

  it('MST sai báo lỗi tại trường, liệt kê giá trị sai và không gọi API', async () => {
    const api = await setup();
    type(COPY.exclude, '123, 0100109106');
    save();
    const input = screen.getByLabelText(COPY.exclude);
    await waitFor(() => expect(input.getAttribute('aria-invalid')).toBe('true'));
    expect(document.getElementById('ecus-exclude-mst-error')?.textContent).toBe(COPY.invalidMst.replace('{values}', '123'));
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('giờ làm việc kết thúc trước giờ bắt đầu báo lỗi và không lưu', async () => {
    const api = await setup();
    type(COPY.autoWorkFrom, '19:00');
    type(COPY.autoWorkTo, '07:00');
    save();
    await waitFor(() => expect(screen.getByLabelText(COPY.autoWorkTo).getAttribute('aria-invalid')).toBe('true'));
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('dayWindowDays ngoài 1–7 báo lỗi', async () => {
    const api = await setup();
    type(COPY.autoDayWindow, '8');
    save();
    await waitFor(() => expect(screen.getByLabelText(COPY.autoDayWindow).getAttribute('aria-invalid')).toBe('true'));
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('nightWindowDays ngoài 1–31 báo lỗi', async () => {
    const api = await setup();
    type(COPY.autoNightWindow, '0');
    save();
    await waitFor(() => expect(screen.getByLabelText(COPY.autoNightWindow).getAttribute('aria-invalid')).toBe('true'));
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('inventoryMonths ngoài 1–24 báo lỗi', async () => {
    const api = await setup();
    type(COPY.autoInventory, '25');
    save();
    await waitFor(() => expect(screen.getByLabelText(COPY.autoInventory).getAttribute('aria-invalid')).toBe('true'));
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('lateGraceDays ngoài 0–15 báo lỗi', async () => {
    const api = await setup();
    type(COPY.autoLateGrace, '16');
    save();
    await waitFor(() => expect(screen.getByLabelText(COPY.autoLateGrace).getAttribute('aria-invalid')).toBe('true'));
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('lượt ban đêm để trống là hợp lệ (tắt) và vẫn lưu được', async () => {
    const api = await setup();
    type(COPY.autoNightlyAt, '');
    save();
    await waitFor(() => expect(api.saveEcusConfig).toHaveBeenCalledTimes(1));
    const [config] = api.saveEcusConfig.mock.calls[0];
    expect(config.auto.nightlyTime).toBe('');
  });

  it('lưu gửi enabled + auto đã parse, preservePassword true, không gửi connection/lịch cũ/lateTrackingSince', async () => {
    const api = await setup();
    type(COPY.include, '0100109106\n0100109106-001, 0100109107');
    type(COPY.autoDayWindow, '5');
    fireEvent.click(screen.getByLabelText('Chủ nhật'));
    save();
    await waitFor(() => expect(api.saveEcusConfig).toHaveBeenCalledTimes(1));
    const [config, preserve] = api.saveEcusConfig.mock.calls[0];
    expect(preserve).toBe(true);
    expect(config).not.toHaveProperty('connection');
    expect(config).not.toHaveProperty('schedulePreset');
    expect(config).not.toHaveProperty('schedule');
    expect(config).not.toHaveProperty('rangeDays');
    expect(config.enabled).toBe(true);
    expect(config.includeTaxCodes).toEqual(['0100109106', '0100109106001', '0100109107']);
    expect(config.auto).toMatchObject({
      everyMinutes: 30,
      workStart: '07:00',
      workEnd: '19:00',
      workDays: [1, 2, 3, 4, 5, 6, 7],
      nightlyTime: '03:00',
      dayWindowDays: 5,
      nightWindowDays: 7,
      inventoryMonths: 13,
      lateGraceDays: 3,
    });
    expect(config.auto).not.toHaveProperty('lateTrackingSince');
  });
});
