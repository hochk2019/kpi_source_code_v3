import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import { CoCodeConfigForm } from '@/components/importWorkspace/settings/CoCodeConfigForm';
import { findCoCodeConflicts, normalizeCoCodes } from '@/components/importWorkspace/settings/coCodeUtils';

vi.mock('@/shared/toast', () => ({ toast: { success: vi.fn() } }));

const base = { version: 1, whitelist: ['A1'], blacklist: ['B1'], updatedAt: null, updatedBy: null };

function setup(save = vi.fn(async (c: { whitelist: string[]; blacklist: string[] }) => ({ ...base, ...c }))) {
  const api = { readCoCodes: vi.fn().mockResolvedValue(base), saveCoCodes: save };
  const view = render(<CoCodeConfigForm api={api} />);
  return { api, save, ...view };
}

describe('CoCodeConfigForm', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it('normalizeCoCodes: trim, bỏ dòng trống, upper-case, bỏ trùng', () => {
    expect(normalizeCoCodes(' ab \n\n AB\r\ncd\n  ')).toEqual(['AB', 'CD']);
    expect(findCoCodeConflicts(['A', 'B'], ['B', 'C'])).toEqual(['B']);
  });

  it('chuẩn hóa danh sách và lưu body chỉ gồm whitelist, blacklist', async () => {
    const user = userEvent.setup();
    const { save } = setup();
    const wl = await screen.findByLabelText(IMPORT_COPY.settings.coCodes.whitelist);
    expect(wl).toHaveValue('A1');
    await user.clear(wl);
    await user.type(wl, ' x1 {Enter}{Enter}X1{Enter}y2');
    await user.click(screen.getByRole('button', { name: IMPORT_COPY.settings.save }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledWith({ whitelist: ['X1', 'Y2'], blacklist: ['B1'] });
    expect(Object.keys(save.mock.calls[0][0]).sort()).toEqual(['blacklist', 'whitelist']);
  });

  it('xung đột chặn lưu, báo lỗi tại trường blacklist', async () => {
    const user = userEvent.setup();
    const { save } = setup();
    const bl = await screen.findByLabelText(IMPORT_COPY.settings.coCodes.blacklist);
    await user.type(bl, '{Enter}a1');
    await user.click(screen.getByRole('button', { name: IMPORT_COPY.settings.save }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getAllByText('Mã A1 có trong cả hai danh sách.').length).toBeGreaterThan(0);
    expect(bl).toHaveAttribute('aria-invalid', 'true');
    expect(bl.getAttribute('aria-describedby')).toContain('-bl-err');
  });

  it('lưu thành công cập nhật initial (hết dirty, nút lưu disabled)', async () => {
    const user = userEvent.setup();
    const onDirtyChange = vi.fn();
    const api = {
      readCoCodes: vi.fn().mockResolvedValue(base),
      saveCoCodes: vi.fn(async (c: { whitelist: string[]; blacklist: string[] }) => ({ ...base, ...c })),
    };
    render(<CoCodeConfigForm api={api} onDirtyChange={onDirtyChange} />);
    const wl = await screen.findByLabelText(IMPORT_COPY.settings.coCodes.whitelist);
    const saveBtn = screen.getByRole('button', { name: IMPORT_COPY.settings.save });
    expect(saveBtn).toBeDisabled();
    await user.type(wl, '{Enter}c3');
    expect(saveBtn).toBeEnabled();
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    await user.click(saveBtn);
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
    expect(saveBtn).toBeDisabled();
    expect(wl).toHaveValue('A1\nC3');
  });
});

