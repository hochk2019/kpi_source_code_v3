import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EcusSourcePanel } from '@/components/importWorkspace/importWizard/EcusSourcePanel';
import { mapEcusStatusToConnection } from '@/components/importWorkspace/importWizard/ecusSourceMapping';
import type { EcusConnectionState } from '@/components/importWorkspace/importWizard/ecusSourceMapping';
import { validateEcusParams } from '@/components/importWorkspace/importWizard/importWizardMachine';
import type { EcusFieldErrors } from '@/components/importWorkspace/importWizard/importWizardMachine';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import type { EcusStatus } from '@/components/importWorkspace/importWorkspaceTypes';

afterEach(cleanup);

const ecus = { from: '2026-05-01', to: '2026-05-07', includeTaxCodes: ['0100109106'] };

function setup(connection: EcusConnectionState, fieldErrors: EcusFieldErrors = {}, params = ecus) {
  const onChange = vi.fn();
  const onOpenSettings = vi.fn();
  render(
    <EcusSourcePanel
      ecus={params}
      connection={connection}
      onChange={onChange}
      onOpenSettings={onOpenSettings}
      fieldErrors={fieldErrors}
    />,
  );
  return { onChange, onOpenSettings };
}

describe('EcusSourcePanel - trạng thái kết nối', () => {
  it('loading: hiện đang kiểm tra, không có cảnh báo', () => {
    setup({ state: 'loading' });
    expect(screen.getByText(IMPORT_COPY.source.ecus.checking)).toBeTruthy();
    expect(screen.queryByText(IMPORT_COPY.source.ecus.connectionWarning)).toBeNull();
  });

  it('ready: hiện nhãn kết nối, không có cảnh báo', () => {
    setup({ state: 'ready', label: 'srv/ecus', checkedAt: '2026-05-07T01:02:00.000Z' });
    expect(screen.getByTestId('ecus-connection').textContent).toContain('srv/ecus');
    expect(screen.queryByText(IMPORT_COPY.source.ecus.connectionWarning)).toBeNull();
  });

  it.each([
    [{ state: 'not_configured' } as EcusConnectionState, IMPORT_COPY.source.ecus.notConfigured],
    [{ state: 'timeout', message: 'quá hạn' } as EcusConnectionState, IMPORT_COPY.source.ecus.timeout],
    [{ state: 'error', message: 'sai mật khẩu' } as EcusConnectionState, IMPORT_COPY.source.ecus.connectionError],
  ])('%j: hiện cảnh báo và link mở cấu hình', (connection, text) => {
    const { onOpenSettings } = setup(connection);
    expect(screen.getByTestId('ecus-connection').textContent).toContain(text);
    expect(screen.getByText(IMPORT_COPY.source.ecus.connectionWarning)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.source.ecus.openSettings }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});

describe('EcusSourcePanel - tham số', () => {
  it('có input ngày id ecus-from/ecus-to và gửi patch khi đổi', () => {
    const { onChange } = setup({ state: 'loading' });
    const from = screen.getByLabelText(IMPORT_COPY.source.ecus.from) as HTMLInputElement;
    expect(from.id).toBe('ecus-from');
    expect((screen.getByLabelText(IMPORT_COPY.source.ecus.to) as HTMLInputElement).id).toBe('ecus-to');
    fireEvent.change(from, { target: { value: '2026-05-02' } });
    expect(onChange).toHaveBeenCalledWith({ from: '2026-05-02' });
  });

  it('khoảng > 31 ngày: lỗi dateRangeTooLong gắn aria-invalid và aria-describedby', () => {
    const range = { from: '2026-03-01', to: '2026-05-07', includeTaxCodes: [] };
    const fieldErrors = validateEcusParams(range, '2026-05-07');
    expect(fieldErrors.from).toBe(IMPORT_COPY.errors.dateRangeTooLong);
    setup({ state: 'loading' }, fieldErrors, range);
    const from = screen.getByLabelText(IMPORT_COPY.source.ecus.from);
    expect(from.getAttribute('aria-invalid')).toBe('true');
    const id = from.getAttribute('aria-describedby')!.split(' ')[0];
    expect(document.getElementById(id)?.textContent).toBe(IMPORT_COPY.errors.dateRangeTooLong);
  });

  it('chip MST mặc định hiện ra và bỏ được từng chip', () => {
    const { onChange } = setup({ state: 'loading' });
    expect(screen.getByText('0100109106')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ MST 0100109106' }));
    expect(onChange).toHaveBeenCalledWith({ includeTaxCodes: [] });
  });

  it('Enter thêm MST hợp lệ, bỏ trùng', () => {
    const { onChange } = setup({ state: 'loading' });
    const input = screen.getByLabelText(IMPORT_COPY.source.ecus.mstLabel, { selector: 'input' });
    expect(input.id).toBe('ecus-mst-input');
    fireEvent.change(input, { target: { value: '0100109106, 0101234567' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith({ includeTaxCodes: ['0100109106', '0101234567'] });
  });

  it('MST sai: không thêm, hiện lỗi trường với aria-invalid', () => {
    const { onChange } = setup({ state: 'loading' });
    const input = screen.getByLabelText(IMPORT_COPY.source.ecus.mstLabel, { selector: 'input' });
    fireEvent.change(input, { target: { value: '123abc' } });
    fireEvent.click(screen.getByRole('button', { name: IMPORT_COPY.source.ecus.addMst }));
    expect(onChange).not.toHaveBeenCalled();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const id = input.getAttribute('aria-describedby')!.split(' ')[0];
    expect(document.getElementById(id)?.textContent).toContain('123abc');
  });
});

describe('D16: hồ sơ đang dùng trên EcusSourcePanel', () => {
  it('hiện dòng Hồ sơ đang dùng khi status có activeProfile', () => {
    setup({
      state: 'ready',
      label: 'srv/db',
      checkedAt: '2026-05-07T01:02:00.000Z',
      activeProfileName: 'Dự phòng',
    });
    expect(screen.getByText('Hồ sơ đang dùng: Dự phòng')).toBeTruthy();
  });

  it('không hiện dòng khi thiếu activeProfile', () => {
    setup({ state: 'ready', label: 'srv/db', checkedAt: '2026-05-07T01:02:00.000Z' });
    expect(screen.queryByText(/Hồ sơ đang dùng/)).toBeNull();
  });
});

describe('mapEcusStatusToConnection', () => {
  const base = (database: Record<string, unknown>, configExtra: Record<string, unknown> = {}): EcusStatus => ({
    backend: { ok: true, state: 'ok', checkedAt: '2026-05-07T00:00:00.000Z' },
    database,
    config: {
      connection: { server: 'srv', database: 'db', options: { encrypt: false, trustServerCertificate: true } },
      ...configExtra,
    } as EcusStatus['config'],
  });

  it('ánh xạ 4 trạng thái', () => {
    expect(mapEcusStatusToConnection(base({ ok: true }))).toEqual({
      state: 'ready',
      label: 'srv/db',
      checkedAt: '2026-05-07T00:00:00.000Z',
      activeProfileName: undefined,
    });
    expect(mapEcusStatusToConnection(base({ ok: true }, { activeProfile: { id: 'p', name: 'Dự phòng' } }))).toEqual(
      expect.objectContaining({ activeProfileName: 'Dự phòng' }),
    );
    expect(mapEcusStatusToConnection(base({ ok: false, state: 'not_configured' }))).toEqual({ state: 'not_configured' });
    expect(mapEcusStatusToConnection(base({ ok: false, state: 'timeout', message: 'm' }))).toEqual({ state: 'timeout', message: 'm' });
    expect(mapEcusStatusToConnection(base({ ok: false, state: 'error', message: 'x' }))).toEqual({ state: 'error', message: 'x' });
  });
});
