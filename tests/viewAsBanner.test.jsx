import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// admin-area-upgrade D4 (design 4.6, 7.6, 10.9): banner xem thu, man hinh may bi chan,
// shell state trong localAuth (403 machine_blocked / view_as_read_only).
const {
  stopViewAs,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  stopViewAs: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('../src/components/admin/adminApi.js', () => ({
  adminApi: { stopViewAs },
}));

vi.mock('@/shared/toast', () => ({
  toast: { success: toastSuccess, error: toastError },
}));

import ViewAsBanner from '@/components/appShell/ViewAsBanner.jsx';
import MachineBlockedScreen from '@/components/appShell/MachineBlockedScreen.jsx';
import { fetchWithAuth, getShellState, subscribeShellState } from '@/auth/localAuth.js';

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  stopViewAs.mockReset();
  stopViewAs.mockResolvedValue({ ok: true });
  toastSuccess.mockReset();
  toastError.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ViewAsBanner — copy va thoat xem thu (bang test D4)', () => {
  it('khi co viewAs, banner hien ten nguoi duoc xem voi copy nguyen van', () => {
    render(<ViewAsBanner viewAs={{ username: 'thang.vd', name: 'Vũ Đức Thắng' }} onExited={() => {}} />);

    expect(screen.getByText(/Đang xem thử với quyền của Vũ Đức Thắng\./)).toBeTruthy();
    expect(screen.getByText(/Bạn thấy đúng những gì tài khoản này thấy\. Chỉ xem, không lưu được gì\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thoát xem thử' })).toBeTruthy();
  });

  it('Thoat xem thu POST stop roi tai lai phien, toast nguyen van', async () => {
    const onExited = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, {
      ok: true,
      data: { user: { username: 'lan', role: 'admin', name: 'Lan', permissions: {} }, viewAs: null },
    }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ViewAsBanner viewAs={{ username: 'thang.vd', name: 'Vũ Đức Thắng' }} onExited={onExited} />);

    fireEvent.click(screen.getByRole('button', { name: 'Thoát xem thử' }));

    await waitFor(() => expect(stopViewAs).toHaveBeenCalledTimes(1));
    // tai lai phien: goi lai /auth/session
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/auth/session'))).toBe(true));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Đã thoát xem thử, trở lại tài khoản của bạn.', expect.anything()));
    await waitFor(() => expect(onExited).toHaveBeenCalledTimes(1));
  });
});

describe('MachineBlockedScreen — copy nguyen van 10.9', () => {
  it('hien dung tieu de va cua noi than', () => {
    render(<MachineBlockedScreen />);

    expect(screen.getByRole('heading', { name: 'Máy này đã bị chặn' })).toBeTruthy();
    expect(screen.getByText('Máy này đã bị chặn truy cập hệ thống KPI. Liên hệ quản trị viên.')).toBeTruthy();
  });
});

describe('localAuth shell state — 403 machine_blocked va view_as_read_only (7.6, 4.6)', () => {
  it('403 machine_blocked dat shell state machineBlocked', async () => {
    const states = [];
    const unsubscribe = subscribeShellState((state) => states.push(state));
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(403, {
      ok: false,
      error: { code: 'machine_blocked', message: 'Máy này đã bị chặn truy cập hệ thống KPI. Liên hệ quản trị viên.' },
    }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWithAuth('/api/v4/anything');
    expect(response.status).toBe(403);

    await waitFor(() => expect(getShellState().machineBlocked).toBeTruthy());
    expect(getShellState().machineBlocked.message).toContain('Máy này đã bị chặn truy cập hệ thống KPI');
    expect(states.length).toBeGreaterThan(0);
    unsubscribe();
  });

  it('403 view_as_read_only hien toast cau server va tai lai phien mot lan', async () => {
    const message = 'Đang xem thử với quyền của tài khoản khác nên không lưu được. Bấm "Thoát xem thử" để làm việc bình thường.';
    const fetchMock = vi.fn().mockImplementation((url) => {
      if (String(url).includes('/auth/session')) {
        return Promise.resolve(jsonResponse(200, {
          ok: true,
          data: { user: { username: 'lan', role: 'admin', name: 'Lan', permissions: {} }, viewAs: null },
        }));
      }
      return Promise.resolve(jsonResponse(403, { ok: false, error: { code: 'view_as_read_only', message } }));
    });
    vi.stubGlobal('fetch', fetchMock);

    await fetchWithAuth('/api/v4/anything', { method: 'POST' });

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(message, expect.anything()));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/auth/session'))).toBe(true));
  });

  it('phan hoi khong phai 403 thi khong dong vao shell state', async () => {
    const before = getShellState().machineBlocked;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, { ok: true, data: {} })));

    await fetchWithAuth('/api/v4/anything');
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(getShellState().machineBlocked).toBe(before);
  });
});
