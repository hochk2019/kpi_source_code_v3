import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import type { EcusSyncConfig } from '@/components/importWorkspace/importWorkspaceTypes';
import { EcusConnectionForm } from '@/components/importWorkspace/settings/EcusConnectionForm';
import { normalizeEcusConnectionDraft } from '@/components/importWorkspace/settings/ecusConnectionUtils';

vi.mock('@/shared/toast', () => ({ toast: { success: vi.fn() } }));

const COPY = IMPORT_COPY.settings.connection;

function makeConfig(hasPassword = true): EcusSyncConfig {
  return {
    enabled: false,
    schedule: '0 3 * * *',
    schedulePreset: { mode: 'daily', value: 1, time: '03:00', cron: '' },
    rangeDays: 7,
    preferMonthFirst: false,
    includeTaxCodes: [],
    excludeTaxCodes: [],
    connection: {
      server: 'srv',
      database: 'db',
      user: 'sa',
      password: '',
      port: 1433,
      requestTimeout: 120,
      hasPassword,
      options: { encrypt: true, trustServerCertificate: false },
    },
  };
}

function makeApi(config = makeConfig()) {
  return {
    readEcusConfig: vi.fn().mockResolvedValue(config),
    saveEcusConfig: vi.fn(async (c: Partial<EcusSyncConfig>) => ({ ...config, connection: { ...config.connection, ...c.connection, password: '' } })),
    readEcusStatus: vi.fn().mockResolvedValue({ backend: { ok: true }, database: { ok: true }, config }),
  };
}

async function setup(api = makeApi()) {
  render(<EcusConnectionForm api={api} />);
  await screen.findByLabelText(COPY.server);
  return api;
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('EcusConnectionForm', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it('ô mật khẩu luôn trống, có placeholder giữ nguyên khi hasPassword', async () => {
    await setup();
    const pw = screen.getByLabelText(COPY.password) as HTMLInputElement;
    expect(pw.value).toBe('');
    expect(pw.type).toBe('password');
    expect(pw.autocomplete).toBe('new-password');
    expect(pw.placeholder).toBe(COPY.passwordKept);
  });

  it('lưu với mật khẩu trống → preservePassword true, body không có password', async () => {
    const api = await setup();
    type(COPY.server, 'srv2');
    fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.settings.save }));
    await waitFor(() => expect(api.saveEcusConfig).toHaveBeenCalledTimes(1));
    const [config, preserve] = api.saveEcusConfig.mock.calls[0];
    expect(preserve).toBe(true);
    expect(config.connection).not.toHaveProperty('password');
    expect(config.connection.server).toBe('srv2');
  });

  it('có nhập mật khẩu → preservePassword false và gửi password; sau lưu ô lại trống', async () => {
    const api = await setup();
    type(COPY.password, 'secret');
    fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.settings.save }));
    await waitFor(() => expect(api.saveEcusConfig).toHaveBeenCalled());
    const [config, preserve] = api.saveEcusConfig.mock.calls[0];
    expect(preserve).toBe(false);
    expect(config.connection.password).toBe('secret');
    await waitFor(() => expect((screen.getByLabelText(COPY.password) as HTMLInputElement).value).toBe(''));
  });

  it('nút kiểm tra kết nối disabled khi dirty, bật lại và gọi readEcusStatus khi sạch', async () => {
    const api = await setup();
    const testBtn = screen.getByRole('button', { name: COPY.test });
    expect(testBtn).not.toBeDisabled();
    type(COPY.database, 'db2');
    expect(testBtn).toBeDisabled();
    expect(screen.getAllByText(new RegExp(COPY.testNeedsSave)).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.settings.reset }));
    fireEvent.click(testBtn);
    expect(await screen.findByText(COPY.testOk)).toBeInTheDocument();
    expect(api.readEcusStatus).toHaveBeenCalledTimes(1);
  });

  it('validate cổng 1–65535 và timeout 10–600, không gọi save', async () => {
    const api = await setup();
    type(COPY.port, '70000');
    type(COPY.timeout, '5');
    fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.settings.save }));
    const port = await screen.findByLabelText(COPY.port);
    expect(port).toHaveAttribute('aria-invalid', 'true');
    expect(port.getAttribute('aria-describedby')).toBe('ecus-port-error');
    expect(screen.getByLabelText(COPY.timeout)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('link', { name: new RegExp(COPY.port) })).toHaveAttribute('href', '#ecus-port');
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });

  it('phản hồi thiếu connection.options: không crash, switch theo mặc định server, lưu gửi options', async () => {
    const config = makeConfig();
    delete (config.connection as Partial<EcusSyncConfig['connection']>).options;
    const api = await setup(makeApi(config));
    expect(screen.getByLabelText(COPY.encrypt)).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByLabelText(COPY.trustCert)).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByLabelText(COPY.encrypt));
    fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.settings.save }));
    await waitFor(() => expect(api.saveEcusConfig).toHaveBeenCalledTimes(1));
    expect(api.saveEcusConfig.mock.calls[0][0].connection.options).toEqual({ encrypt: true, trustServerCertificate: true });
  });

  it('phản hồi thiếu hẳn connection: form vẫn hiện, trường trống', async () => {
    const config = makeConfig();
    delete (config as Partial<EcusSyncConfig>).connection;
    await setup(makeApi(config));
    expect((screen.getByLabelText(COPY.server) as HTMLInputElement).value).toBe('');
    expect(screen.getByLabelText(COPY.trustCert)).toHaveAttribute('aria-checked', 'true');
  });

  it('normalizeEcusConnectionDraft giữ options hợp lệ, bỏ mật khẩu, thay giá trị sai kiểu', () => {
    const base = makeConfig();
    const kept = normalizeEcusConnectionDraft({ ...base, connection: { ...base.connection, password: 'x' } });
    expect(kept.connection.options).toEqual({ encrypt: true, trustServerCertificate: false });
    expect(kept.connection.password).toBe('');
    const bad = normalizeEcusConnectionDraft({
      ...base,
      connection: { ...base.connection, options: { encrypt: 'yes', trustServerCertificate: null, enableArithAbort: true } as never },
    });
    expect(bad.connection.options).toEqual({ encrypt: false, trustServerCertificate: true, enableArithAbort: true });
  });

  it('trường bắt buộc trống báo lỗi', async () => {
    const api = await setup();
    type(COPY.server, '  ');
    fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.settings.save }));
    expect(await screen.findByLabelText(COPY.server)).toHaveAttribute('aria-invalid', 'true');
    expect(api.saveEcusConfig).not.toHaveBeenCalled();
  });
});
