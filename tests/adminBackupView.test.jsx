import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

// admin-area-upgrade D5 (design 10.6, 8.3): muc Sao luu — headline 4 trang thai, banner hoan
// tac, thanh cai dat lich + doi thu muc, tai file khoi phuc, bang danh sach, hop thoai khoi
// phuc kem preview so sanh dong. Mock dung ranh gioi mang: adminApi + toast.
const {
  getBackups,
  runBackup,
  updateBackupSettings,
  downloadBackup,
  uploadBackup,
  importServerBackup,
  previewRestore,
  restoreBackup,
  undoRestore,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  getBackups: vi.fn(),
  runBackup: vi.fn(),
  updateBackupSettings: vi.fn(),
  downloadBackup: vi.fn(),
  uploadBackup: vi.fn(),
  importServerBackup: vi.fn(),
  previewRestore: vi.fn(),
  restoreBackup: vi.fn(),
  undoRestore: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('../src/components/admin/adminApi.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    adminApi: {
      ...actual.adminApi,
      getBackups,
      runBackup,
      updateBackupSettings,
      downloadBackup,
      uploadBackup,
      importServerBackup,
      previewRestore,
      restoreBackup,
      undoRestore,
    },
  };
});

vi.mock('@/shared/toast', () => ({
  toast: { success: toastSuccess, error: toastError },
}));

import { createAdminApi } from '@/components/admin/adminApi.js';
import AdminBackupView from '@/components/admin/backup/AdminBackupView.jsx';

const admin = { username: 'lan', name: 'Lan', role: 'admin', permissions: { dataHealthManage: true } };

function backupItem(over = {}) {
  return {
    id: 'kpi-20261215-030000-auto.kpibak',
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    kind: 'auto',
    actor: null,
    sizeBytes: 4404019,
    rows: 36412,
    schemaVersion: 28,
    restorable: true,
    ...over,
  };
}

function backupsPayload(over = {}) {
  return {
    ok: true,
    settings: {
      enabled: true,
      time: '03:00',
      keep: 14,
      directory: 'D:\\KPI\\saoluu',
    },
    nextRunAt: new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString(),
    lastRestore: null,
    schemaVersion: 28,
    items: [backupItem()],
    ...over,
  };
}

function previewPayload(over = {}) {
  return {
    ok: true,
    valid: true,
    reason: null,
    createdAt: '2026-12-14T20:00:00Z',
    rows: [
      { label: 'Tờ khai', current: 1237, after: 1079 },
      { label: 'Phiếu điểm', current: 278, after: 276 },
      { label: 'MST đã gán', current: 184, after: 185 },
      { label: 'Tài khoản', current: 6, after: 6 },
      { label: 'Nhân viên', current: 20, after: 20 },
      { label: 'Tổ', current: 4, after: 4 },
      { label: 'Bộ quy tắc KPI', current: 3, after: 3 },
    ],
    otherTablesDiffer: 0,
    ...over,
  };
}

async function renderView({ payload = backupsPayload() } = {}) {
  getBackups.mockResolvedValue(payload);
  const utils = render(<AdminBackupView currentUser={admin} onOpenView={() => {}} />);
  await waitFor(() => expect(getBackups).toHaveBeenCalledTimes(1));
  return utils;
}

beforeEach(() => {
  getBackups.mockReset();
  runBackup.mockReset();
  updateBackupSettings.mockReset();
  downloadBackup.mockReset();
  uploadBackup.mockReset();
  importServerBackup.mockReset();
  previewRestore.mockReset();
  restoreBackup.mockReset();
  undoRestore.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
});

afterEach(() => {
  cleanup();
});

describe('AdminBackupView — headline 4 trang thai va banner hoan tac (bang test D5)', () => {
  it('headline ok: hien thoi diem sao luu va lan ke tiep', async () => {
    await renderView();
    expect(screen.getByText(/Dữ liệu đã được sao lưu lúc/)).toBeTruthy();
    expect(screen.getByText(/Lần kế tiếp:/)).toBeTruthy();
  });

  it('headline never: khi chua co ban sao luu nao', async () => {
    await renderView({ payload: backupsPayload({ items: [], nextRunAt: '2026-12-16T20:00:00Z' }) });
    expect(screen.getByText('Chưa có bản sao lưu nào. Bấm Sao lưu ngay.')).toBeTruthy();
  });

  it('headline stale: ban gan nhat cu hon 48 gio va kem lastError neu co', async () => {
    const threeDaysAgo = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
    await renderView({
      payload: backupsPayload({
        items: [backupItem({ createdAt: threeDaysAgo })],
        lastError: 'Thư mục không ghi được.',
      }),
    });
    expect(screen.getByText(/3 ngày chưa sao lưu được\./)).toBeTruthy();
    expect(screen.getByText(/Thư mục không ghi được\./)).toBeTruthy();
  });

  it('headline off: khi sao luu tu dong dang tat', async () => {
    await renderView({
      payload: backupsPayload({
        settings: { enabled: false, time: '03:00', keep: 14, directory: null },
        nextRunAt: null,
      }),
    });
    expect(screen.getByText('Sao lưu tự động đang tắt.')).toBeTruthy();
  });

  it('lastRestore hien banner va nut Hoan tac khoi phuc mo confirm truoc khi goi undoRestore', async () => {
    undoRestore.mockResolvedValue({ ok: true, restoredFrom: 'kpi-undo', undoId: 'x' });
    await renderView({
      payload: backupsPayload({
        lastRestore: {
          at: '2026-12-15T07:30:00Z',
          backupId: 'kpi-20261215-030000-auto.kpibak',
          undoId: 'kpi-20261215-073000-prerestore.kpibak',
          actor: 'lan',
        },
      }),
    });

    expect(screen.getByText(/Đã khôi phục dữ liệu về bản .* lúc .*\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác khôi phục' }));

    expect(undoRestore).not.toHaveBeenCalled();
    const dialog = await screen.findByText('Hoàn tác khôi phục?');
    const container = dialog.closest('[role="alertdialog"], [role="dialog"]');
    expect(within(container).getByText('Dữ liệu trở lại đúng như trước lần khôi phục vừa rồi.')).toBeTruthy();

    fireEvent.click(within(container).getByRole('button', { name: 'Hoàn tác khôi phục' }));
    await waitFor(() => expect(undoRestore).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        'Đã hoàn tác: dữ liệu trở lại đúng như trước khi khôi phục.',
        expect.anything(),
      ),
    );
    await waitFor(() => expect(getBackups).toHaveBeenCalledTimes(2));
  });
});

describe('AdminBackupView — thao tac bang, sao luu ngay, cai dat va tai len', () => {
  it('Sao luu ngay vo hieu chinh no khi dang chay roi tai lai va toast xong', async () => {
    let resolveRun;
    runBackup.mockReturnValue(new Promise((resolve) => { resolveRun = resolve; }));
    await renderView();

    const btn = screen.getByRole('button', { name: 'Sao lưu ngay' });
    fireEvent.click(btn);

    const runningBtn = await screen.findByRole('button', { name: 'Đang sao lưu…' });
    expect(runningBtn.disabled).toBe(true);
    expect(runBackup).toHaveBeenCalledTimes(1);

    resolveRun({ ok: true, item: backupItem({ id: 'kpi-20261215-090000-manual.kpibak', kind: 'manual', actor: 'lan' }) });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Đã sao lưu xong.', expect.anything()));
    await waitFor(() => expect(getBackups).toHaveBeenCalledTimes(2));
  });

  it('dong restorable false hien `Khác phiên bản cấu trúc` thay cho nut Khoi phuc', async () => {
    await renderView({
      payload: backupsPayload({
        items: [
          backupItem({ id: 'kpi-20261215-030000-auto.kpibak', restorable: true }),
          backupItem({ id: 'kpi-20261210-030000-upgrade.kpibak', kind: 'upgrade', restorable: false, schemaVersion: 27 }),
        ],
      }),
    });

    expect(screen.getByText('Khác phiên bản cấu trúc')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Khôi phục…' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Tải về' })).toHaveLength(2);
    expect(screen.getAllByText('4,2 MB')).toHaveLength(2);
    expect(screen.getAllByText('36.412')).toHaveLength(2);
    expect(screen.getByText('Sau nâng cấp')).toBeTruthy();
    expect(screen.getByText(/Mỗi bản sao lưu chứa toàn bộ dữ liệu:/)).toBeTruthy();

    downloadBackup.mockResolvedValueOnce();
    fireEvent.click(screen.getAllByRole('button', { name: 'Tải về' })[0]);
    await waitFor(() => expect(downloadBackup).toHaveBeenCalledWith('kpi-20261215-030000-auto.kpibak'));
  });

  it('doi lich giu lai / gio luu goi PUT settings va toast luu lich', async () => {
    updateBackupSettings.mockResolvedValue({ ok: true });
    await renderView();

    fireEvent.change(screen.getByLabelText('Giữ lại'), { target: { value: '30' } });
    await waitFor(() =>
      expect(updateBackupSettings).toHaveBeenCalledWith({
        enabled: true,
        time: '03:00',
        keep: 30,
        directory: 'D:\\KPI\\saoluu',
      }),
    );
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Đã lưu lịch sao lưu.', expect.anything()));
  });

  it('doi thu muc loi directory_not_writable giu dialog mo voi cau server', async () => {
    updateBackupSettings.mockRejectedValue({
      status: 400,
      code: 'directory_not_writable',
      message: 'Thư mục này không ghi được. Chọn thư mục khác.',
    });
    await renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Đổi thư mục' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Đổi thư mục lưu bản sao lưu')).toBeTruthy();
    const input = within(dialog).getByLabelText('Thư mục trên máy chủ');
    fireEvent.change(input, { target: { value: 'Z:\\khong-co' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thư mục' }));

    await waitFor(() =>
      expect(updateBackupSettings).toHaveBeenCalledWith({
        enabled: true,
        time: '03:00',
        keep: 14,
        directory: 'Z:\\khong-co',
      }),
    );
    expect(await within(dialog).findByText('Thư mục này không ghi được. Chọn thư mục khác.')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('tai len file gui binary qua uploadBackup roi mo dialog khoi phuc cho id tra ve', async () => {
    const uploaded = backupItem({ id: 'kpi-20261215-080000-upload.kpibak', kind: 'upload', actor: 'lan' });
    uploadBackup.mockResolvedValue({ ok: true, item: uploaded });
    previewRestore.mockResolvedValue(previewPayload());

    const { container } = await renderView();
    const fileInput = container.querySelector('input[type="file"]');
    const file = new File([new Uint8Array([1, 2, 3])], 'backup.kpibak', { type: 'application/octet-stream' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => expect(uploadBackup).toHaveBeenCalledWith(file));
    await waitFor(() => expect(previewRestore).toHaveBeenCalledWith(uploaded.id));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('adminApi.uploadBackup gui dung Content-Type application/octet-stream', async () => {
    const uploaded = backupItem({ id: 'kpi-20261215-080000-upload.kpibak', kind: 'upload' });
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, item: uploaded }),
    });
    const api = createAdminApi({ fetchFn: fetchSpy });
    const bytes = new Uint8Array([1, 2, 3]);
    const file = { arrayBuffer: async () => bytes.buffer };

    const result = await api.uploadBackup(file);
    expect(result.item.id).toBe(uploaded.id);
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v4/admin/backups/upload',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: bytes.buffer,
      }),
    );
  });
});

describe('RestoreDialog — preview, xac nhan va mat khau (bang test D5)', () => {
  it('mo dialog yeu cau preview, hien bot 158 / them 1 / Giong nhau va dong otherTablesDiffer khi > 0', async () => {
    previewRestore.mockResolvedValue(previewPayload({ otherTablesDiffer: 2 }));
    await renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục…' }));
    await waitFor(() => expect(previewRestore).toHaveBeenCalledWith('kpi-20261215-030000-auto.kpibak'));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('bớt 158')).toBeTruthy();
    expect(within(dialog).getByText('bớt 2')).toBeTruthy();
    expect(within(dialog).getByText('thêm 1')).toBeTruthy();
    expect(within(dialog).getAllByText('Giống nhau').length).toBeGreaterThan(0);
    expect(within(dialog).getByText('Còn 2 bảng dữ liệu khác cũng thay đổi.')).toBeTruthy();
  });

  it('nut gui vo hieu cho toi khi go KHOI PHUC (khong phan biet hoa thuong, trim) va co mat khau', async () => {
    previewRestore.mockResolvedValue(previewPayload());
    await renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục…' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('bớt 158');

    const submit = within(dialog).getByRole('button', { name: 'Khôi phục dữ liệu' });
    const confirmInput = within(dialog).getByLabelText('Gõ KHOI PHUC để xác nhận');
    const passwordInput = within(dialog).getByLabelText('Mật khẩu của bạn');

    expect(submit.disabled).toBe(true);
    fireEvent.change(confirmInput, { target: { value: 'khoi phuc' } });
    expect(submit.disabled).toBe(true);

    fireEvent.change(confirmInput, { target: { value: '  khoi phuc  ' } });
    fireEvent.change(passwordInput, { target: { value: 'bi-mat' } });
    expect(submit.disabled).toBe(false);
  });

  it('403 wrong_password giu dialog mo voi cau server va xoa o mat khau sau moi phan hoi', async () => {
    previewRestore.mockResolvedValue(previewPayload());
    restoreBackup.mockRejectedValueOnce({ status: 403, code: 'wrong_password', message: 'Mật khẩu không đúng.' });
    await renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục…' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('bớt 158');

    const confirmInput = within(dialog).getByLabelText('Gõ KHOI PHUC để xác nhận');
    const passwordInput = within(dialog).getByLabelText('Mật khẩu của bạn');
    fireEvent.change(confirmInput, { target: { value: 'KHOI PHUC' } });
    fireEvent.change(passwordInput, { target: { value: 'sai-roi' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Khôi phục dữ liệu' }));

    await waitFor(() =>
      expect(restoreBackup).toHaveBeenCalledWith('kpi-20261215-030000-auto.kpibak', {
        confirm: 'KHOI PHUC',
        password: 'sai-roi',
      }),
    );
    expect(await within(dialog).findByText('Mật khẩu không đúng.')).toBeTruthy();
    expect(passwordInput.value).toBe('');
    expect(screen.getByRole('dialog')).toBeTruthy();

    restoreBackup.mockResolvedValueOnce({ ok: true, restoredFrom: 'kpi-20261215-030000-auto.kpibak', undoId: 'u1' });
    fireEvent.change(passwordInput, { target: { value: 'dung-roi' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Khôi phục dữ liệu' }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/^Đã khôi phục dữ liệu về bản .+\.$/), expect.anything()));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(getBackups).toHaveBeenCalledTimes(2));
  });

  it('preview valid false hien ly do tu choi va khong cho submit', async () => {
    previewRestore.mockResolvedValue({
      ok: true,
      valid: false,
      reason: 'File này không phải bản sao lưu của hệ thống hoặc đã hỏng.',
      createdAt: null,
      rows: [],
      otherTablesDiffer: 0,
    });
    await renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục…' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('File này không phải bản sao lưu của hệ thống hoặc đã hỏng.')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Khôi phục dữ liệu' })).toBeNull();
  });

  it('Docker: hop doi thu muc goi y o luu tru da gan, khong goi y duong Windows', async () => {
    await renderView({
      payload: backupsPayload({
        settings: { enabled: true, time: '03:00', keep: 14, directory: null },
        directoryLocked: true,
        volumeDirectory: '/app/backups',
      }),
    });
    expect(screen.getByText('Lưu tại Ổ lưu trữ Docker (/app/backups)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đổi thư mục' }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText('Thư mục trên máy chủ');
    expect(input.getAttribute('placeholder')).toBe('/app/backups');
    expect(within(dialog).getByText('Khi chạy Docker chỉ được chọn thư mục trên ổ lưu trữ đã gắn, thường là /app/backups.')).toBeTruthy();
    expect(within(dialog).queryByPlaceholderText('Ví dụ: D:\\KPI\\saoluu…')).toBeNull();
  });

  it('V06: công bố giới hạn 64 MiB trước khi chọn tệp', async () => {
    await renderView();
    expect(screen.getByText(/Tệp tải lên tối đa 64 MiB/)).toBeTruthy();
  });

  it('V06: tệp 65 MiB bị chặn trên giao diện, không gọi tải lên', async () => {
    await renderView({ payload: backupsPayload({ maxUploadBytes: 64 * 1024 * 1024 }) });
    const input = screen.getByLabelText('Khôi phục từ file');
    const file = new File(['x'], 'lon.kpibak', { type: 'application/octet-stream' });
    Object.defineProperty(file, 'size', { value: 65 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [file] } });
    expect(uploadBackup).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalled();
  });

  it('V06: nhập bản lớn gửi tên tệp trên máy chủ', async () => {
    const uploaded = backupItem({ id: 'kpi-20261215-080000000-upload.kpibak', kind: 'upload' });
    importServerBackup.mockResolvedValue({ ok: true, item: uploaded });
    previewRestore.mockResolvedValue({ ok: true, valid: true, rows: [], otherTablesDiffer: 0 });
    await renderView();
    fireEvent.change(screen.getByLabelText('Tên tệp trên máy chủ'), { target: { value: 'ban-lon.kpibak' } });
    fireEvent.click(screen.getByRole('button', { name: 'Nhập bản lớn' }));
    await waitFor(() => expect(importServerBackup).toHaveBeenCalledWith('ban-lon.kpibak'));
  });
});
