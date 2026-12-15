import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

// admin-area-upgrade D4 (design 10.5, 7.4): muc Truy cap — strip 4 o, seg 3 che do ghi `mode`
// len URL, bang phien/may/lich su dang nhap, canh bao forwarding, dialog dat ten/chan may.
// Mock dung ranh gioi mang: adminApi + toast.
const {
  getAccess,
  getAccessLogins,
  revokeSession,
  patchMachine,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  getAccess: vi.fn(),
  getAccessLogins: vi.fn(),
  revokeSession: vi.fn(),
  patchMachine: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('../src/components/admin/adminApi.js', () => ({
  adminApi: { getAccess, getAccessLogins, revokeSession, patchMachine },
}));

vi.mock('@/shared/toast', () => ({
  toast: { success: toastSuccess, error: toastError },
}));

import AdminAccessView from '@/components/admin/access/AdminAccessView.jsx';

const admin = { username: 'lan', name: 'Lan', role: 'admin', permissions: { accountManage: true } };

function sessionRow(over = {}) {
  return {
    id: 'a1b2c3d4e5f60718',
    username: 'lan',
    name: 'Lan',
    ip: '192.168.1.10',
    machineName: 'KETOAN-01',
    machineLabel: null,
    userAgentLabel: 'Chrome trên Windows',
    createdAt: '2026-12-15T01:00:00Z',
    lastSeenAt: '2026-12-15T02:00:00Z',
    current: false,
    viewAsBy: null,
    ...over,
  };
}

function machineRow(over = {}) {
  return {
    ip: '192.168.1.10',
    machineName: 'KETOAN-01',
    label: null,
    firstSeenAt: '2026-12-10T01:00:00Z',
    lastSeenAt: '2026-12-15T02:00:00Z',
    lastUsername: 'lan',
    lastUserName: 'Lan',
    userAgentLabel: 'Chrome trên Windows',
    hitsToday: 42,
    isNew: false,
    blocked: false,
    ...over,
  };
}

function accessPayload(over = {}) {
  return {
    ok: true,
    summary: { sessions: 2, machinesToday: 5, failedLoginsToday: 1, newMachines: 1 },
    forwarding: { ok: true },
    sessions: [
      sessionRow({ current: true }),
      sessionRow({ id: 'ffffc3d4e5f60718', username: 'thang.vd', name: 'Vũ Đức Thắng', ip: '192.168.1.20', machineName: 'KETOAN-02' }),
    ],
    machines: [
      machineRow(),
      machineRow({ ip: '192.168.1.20', machineName: 'KETOAN-02', lastUsername: 'thang.vd', lastUserName: 'Vũ Đức Thắng' }),
      machineRow({ ip: '192.168.1.57', machineName: null, label: null, lastUsername: null, lastUserName: 'Khách (không đăng nhập)', isNew: true }),
    ],
    ...over,
  };
}

function loginRow(over = {}) {
  return {
    id: 'ev-1',
    at: '2026-12-15T02:30:00Z',
    username: 'lan',
    result: 'ok',
    ip: '192.168.1.10',
    machineName: 'KETOAN-01',
    machineLabel: null,
    userAgentLabel: 'Chrome trên Windows',
    ...over,
  };
}

async function renderView({ payload = accessPayload(), logins } = {}) {
  getAccess.mockResolvedValue(payload);
  getAccessLogins.mockResolvedValue(logins ?? { ok: true, items: [], nextBefore: null });
  const utils = render(<AdminAccessView currentUser={admin} onOpenView={() => {}} />);
  await waitFor(() => expect(getAccess).toHaveBeenCalledTimes(1));
  return utils;
}

function modeInUrl() {
  return new URLSearchParams(window.location.search).get('mode');
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  getAccess.mockReset();
  getAccessLogins.mockReset();
  revokeSession.mockReset();
  revokeSession.mockResolvedValue({ ok: true });
  patchMachine.mockReset();
  patchMachine.mockResolvedValue({ ok: true });
  toastSuccess.mockReset();
  toastError.mockReset();
});

afterEach(() => {
  cleanup();
});

describe('AdminAccessView — strip va che do (bang test D4)', () => {
  it('doi che do ghi `mode` len URL va doi bang tuong ung', async () => {
    await renderView({
      logins: {
        ok: true,
        items: [loginRow(), loginRow({ id: 'ev-2', result: 'failed', username: 'thang.vd' })],
        nextBefore: null,
      },
    });

    expect(screen.getByRole('columnheader', { name: 'Người dùng' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Lịch sử đăng nhập' }));
    await waitFor(() => expect(modeInUrl()).toBe('logins'));
    await screen.findByText('Sai mật khẩu');
    expect(screen.getByRole('columnheader', { name: 'Kết quả' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Máy đã truy cập' }));
    await waitFor(() => expect(modeInUrl()).toBe('machines'));
    expect(screen.getByRole('columnheader', { name: 'Người dùng gần nhất' })).toBeTruthy();
  });

  it('phien cua chinh minh hien `Máy bạn đang dùng` va khong co nut dang xuat', async () => {
    await renderView();

    expect(screen.getByText('Máy bạn đang dùng')).toBeTruthy();
    const rows = screen.getAllByRole('row');
    const ownRow = rows.find((row) => within(row).queryByText('Máy bạn đang dùng'));
    expect(within(ownRow).queryByRole('button', { name: 'Đăng xuất máy này' })).toBeNull();

    const otherRow = rows.find((row) => within(row).queryByText('Vũ Đức Thắng'));
    expect(within(otherRow).getByRole('button', { name: 'Đăng xuất máy này' })).toBeTruthy();
  });

  it('forwarding.ok false hien canh bao nguyen van va vo hieu nut Chan may', async () => {
    await renderView({ payload: accessPayload({ forwarding: { ok: false } }) });

    fireEvent.click(screen.getByRole('button', { name: 'Máy đã truy cập' }));
    await screen.findByText(/Hệ thống chưa nhận được địa chỉ máy thật/);
    const blockButtons = screen.getAllByRole('button', { name: 'Chặn máy' });
    expect(blockButtons.length).toBeGreaterThan(0);
    for (const button of blockButtons) {
      expect(button.disabled).toBe(true);
    }
  });

  it('o may: dong mot la label roi ten mang roi `Chưa có tên`; dong hai la ten con lai va IP', async () => {
    await renderView({
      payload: accessPayload({
        machines: [
          machineRow({ ip: '192.168.1.10', machineName: 'KETOAN-01', label: 'Máy của Lan' }),
          machineRow({ ip: '192.168.1.20', machineName: 'KETOAN-02', label: null }),
          machineRow({ ip: '192.168.1.57', machineName: null, label: null, isNew: true }),
        ],
      }),
    });

    fireEvent.click(screen.getByRole('button', { name: 'Máy đã truy cập' }));
    await screen.findByText('Máy của Lan');
    expect(screen.getByText('KETOAN-02')).toBeTruthy();
    expect(screen.getByText('Chưa có tên')).toBeTruthy();
    // dong hai: may co label hien ten mang + IP ben duoi
    const labelledCell = screen.getByText('Máy của Lan').closest('td');
    expect(labelledCell.textContent).toContain('KETOAN-01');
    expect(labelledCell.textContent).toContain('192.168.1.10');
    // may khong ten khong label: dong hai chi co IP
    const unnamedCell = screen.getByText('Chưa có tên').closest('td');
    expect(unnamedCell.textContent).toContain('192.168.1.57');
  });

  it('dat ten may qua dialog, PATCH va tai lai; thanh cong toast `Đã lưu tên máy.`', async () => {
    await renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Máy đã truy cập' }));
    const nameButtons = await screen.findAllByRole('button', { name: 'Đặt tên máy' });
    fireEvent.click(nameButtons[0]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Đặt tên cho máy 192\.168\.1\./)).toBeTruthy();
    fireEvent.change(within(dialog).getByPlaceholderText('Ví dụ: Máy của Lan…'), { target: { value: 'Máy quét' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu tên máy' }));

    await waitFor(() => expect(patchMachine).toHaveBeenCalledWith(expect.stringMatching(/^192\.168\.1\./), { label: 'Máy quét' }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Đã lưu tên máy.', expect.anything()));
    await waitFor(() => expect(getAccess).toHaveBeenCalledTimes(2));
  });

  it('chan may qua dialog xac nhan roi PATCH blocked true; bo chan khong can dialog', async () => {
    await renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Máy đã truy cập' }));
    const blockButtons = await screen.findAllByRole('button', { name: 'Chặn máy' });
    fireEvent.click(blockButtons[0]);

    await screen.findByText(/Chặn máy .+\?/);
    const dialog = screen.getByText(/Chặn máy .+\?/).closest('[role="alertdialog"], [role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(within(dialog).getByText(/không mở được hệ thống KPI/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Chặn máy' }));

    await waitFor(() => expect(patchMachine).toHaveBeenCalledWith(expect.any(String), { blocked: true }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/^Đã chặn máy .+\.$/), expect.anything()));
    await waitFor(() => expect(getAccess).toHaveBeenCalledTimes(2));
  });

  it('409 tu may chu hien nguyen cau server va tai lai du lieu', async () => {
    patchMachine.mockRejectedValue({ status: 409, message: 'Không chặn được máy bạn đang dùng.' });
    await renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Máy đã truy cập' }));
    const blockButtons = await screen.findAllByRole('button', { name: 'Chặn máy' });
    fireEvent.click(blockButtons[0]);
    await screen.findByText(/Chặn máy .+\?/);
    const dialog = screen.getByText(/Chặn máy .+\?/).closest('[role="alertdialog"], [role="dialog"]');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Chặn máy' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Không chặn được máy bạn đang dùng.', expect.anything()));
  });

  it('che do lich su: ket qua map dung copy va Tai them gui cursor before', async () => {
    await renderView({
      logins: {
        ok: true,
        items: [
          loginRow({ id: 'ev-1', result: 'ok' }),
          loginRow({ id: 'ev-2', result: 'failed' }),
          loginRow({ id: 'ev-3', result: 'locked' }),
          loginRow({ id: 'ev-4', result: 'logout' }),
        ],
        nextBefore: '2026-12-15T01:00:00Z',
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Lịch sử đăng nhập' }));
    await screen.findByText('Thành công');
    expect(screen.getByText('Sai mật khẩu')).toBeTruthy();
    expect(screen.getByText('Bị tạm khóa')).toBeTruthy();
    expect(screen.getByText('Đăng xuất')).toBeTruthy();

    getAccessLogins.mockResolvedValue({ ok: true, items: [loginRow({ id: 'ev-5' })], nextBefore: null });
    fireEvent.click(screen.getByRole('button', { name: 'Tải thêm' }));
    await waitFor(() => expect(getAccessLogins).toHaveBeenCalledWith(expect.objectContaining({ before: '2026-12-15T01:00:00Z' })));
  });

  it('footer nguyen van o moi che do', async () => {
    await renderView();
    expect(screen.getByText(/Một tài khoản đăng nhập được trên nhiều máy cùng lúc/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Máy đã truy cập' }));
    await screen.findByText(/Máy lạ là máy lần đầu truy cập trong 24 giờ qua/);

    fireEvent.click(screen.getByRole('button', { name: 'Lịch sử đăng nhập' }));
    await screen.findByText(/Sai mật khẩu 10 lần liên tiếp thì tài khoản tạm khóa 5 phút/);
  });
});
