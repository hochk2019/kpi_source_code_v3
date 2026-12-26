import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// admin-area-upgrade E1 (design 10.8, 4.4): doi mat khau — loi client mismatch/khac-mat-khau-cu,
// success toast 'Da doi mat khau.', forced mode khi mustChangePassword (khong nut dong, Escape
// va click ngoai khong dong, nut phu 'Dang xuat'), autocomplete dung chuan.
// Mock dung ranh gioi: fetch qua installMockApi + toast module.
const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/shared/toast', () => ({
  toast: { success: toastSuccess, error: toastError, info: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/components/KPICalculator.tsx', () => ({
  default: function KPICalculatorStub({ activeTab }) {
    return <div data-testid="active-tab">{activeTab}</div>;
  },
}));

vi.mock('@/components/Login.jsx', () => ({
  default: function LoginStub() {
    return null;
  },
}));

vi.mock('@/components/ThemeToggle.jsx', () => ({
  default: function ThemeToggleStub() {
    return null;
  },
}));

vi.mock('@/components/NotificationCenter.tsx', () => ({
  default: function NotificationCenterStub() {
    return null;
  },
}));

vi.mock('@/components/CommandCenter.tsx', () => ({
  default: function CommandCenterStub() {
    return null;
  },
}));

vi.mock('@/lib/storageClient.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getSyncStatus: vi.fn(() => ({
      waitingForBackend: false,
      remoteEnabled: true,
      pendingWrites: 0,
      nextRetryAt: null,
      retryDelayMs: 0,
      lastError: '',
    })),
    initSharedStorage: vi.fn(async () => null),
    loadSharedBootstrap: vi.fn(async () => null),
    subscribeSyncStatus: vi.fn(() => () => {}),
  };
});

vi.mock('@/hooks/useTooltipTitles.js', () => ({
  default: vi.fn(() => {}),
}));

vi.mock('@/lib/commandBus.js', () => ({
  subscribeCommand: vi.fn(() => () => {}),
}));

import ChangePasswordDialog from '@/components/ChangePasswordDialog.tsx';
import { installMockApi } from './helpers/mockApi.js';

let fetchMock;

beforeEach(() => {
  cleanup();
  window.localStorage?.clear?.();
  toastSuccess.mockClear();
  toastError.mockClear();
  fetchMock = installMockApi();
});

afterEach(() => {
  window.localStorage?.clear?.();
  cleanup();
  vi.unstubAllGlobals();
});

function passwordChangeCalls() {
  return fetchMock.mock.calls.filter((call) =>
    String(call[0]).includes('/api/v4/auth/password/change'),
  );
}

function installPasswordChangeSuccess() {
  fetchMock = installMockApi({
    'POST /api/v4/auth/password/change': () =>
      new Response(
        JSON.stringify({
          ok: true,
          data: { account: { username: 'lan.dt', role: 'staff', mustChangePassword: false } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
  });
}

async function fillForm(
  user,
  { current = 'mat-khau-cu-123', next = 'mat-khau-moi-456', confirm = 'mat-khau-moi-456' } = {},
) {
  await user.type(screen.getByLabelText('Mật khẩu hiện tại'), current);
  await user.type(screen.getByLabelText('Mật khẩu mới'), next);
  await user.type(screen.getByLabelText('Nhập lại mật khẩu mới'), confirm);
}

const currentUser = { username: 'lan.dt', role: 'staff' };

describe('ChangePasswordDialog (E1)', () => {
  it('che do thuong: tieu de Doi mat khau, co nut Huy, khong co nut Dang xuat', () => {
    render(<ChangePasswordDialog currentUser={currentUser} onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Đổi mật khẩu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hủy' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull();
  });

  it('hai lan nhap mat khau moi khac nhau hien cau loi chuan, khong goi mang', async () => {
    const user = userEvent.setup();
    render(<ChangePasswordDialog currentUser={currentUser} onClose={vi.fn()} />);

    await fillForm(user, { confirm: 'khac-han-789' });
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Hai lần nhập mật khẩu mới không giống nhau.',
    );
    expect(passwordChangeCalls()).toHaveLength(0);
  });

  it('mat khau moi trung mat khau hien tai hien cau loi chuan', async () => {
    const user = userEvent.setup();
    render(<ChangePasswordDialog currentUser={currentUser} onClose={vi.fn()} />);

    await fillForm(user, { next: 'mat-khau-cu-123', confirm: 'mat-khau-cu-123' });
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Mật khẩu mới phải khác mật khẩu hiện tại.',
    );
    expect(passwordChangeCalls()).toHaveLength(0);
  });

  it('thanh cong: dong dialog va toast Da doi mat khau.', async () => {
    installPasswordChangeSuccess();
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ChangePasswordDialog currentUser={currentUser} onClose={onClose} />);

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    expect(toastSuccess).toHaveBeenCalledWith('Đã đổi mật khẩu.', expect.anything());
  });

  it('loi server hien nguyen cau server tra ve', async () => {
    fetchMock = installMockApi({
      'POST /api/v4/auth/password/change': () =>
        new Response(JSON.stringify({ ok: false, error: { code: 'invalid_credentials', message: 'Mật khẩu hiện tại không đúng.' } }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
    });

    const user = userEvent.setup();
    render(<ChangePasswordDialog currentUser={currentUser} onClose={vi.fn()} />);

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Mật khẩu hiện tại không đúng.');
  });

  it('input co autocomplete dung chuan va label bound', () => {
    render(<ChangePasswordDialog currentUser={currentUser} onClose={vi.fn()} />);

    expect(screen.getByLabelText('Mật khẩu hiện tại')).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
    expect(screen.getByLabelText('Mật khẩu mới')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('Nhập lại mật khẩu mới')).toHaveAttribute(
      'autocomplete',
      'new-password',
    );
  });

  it('forced: tieu de bat buoc, khong nut Huy, co nut Dang xuat', () => {
    render(<ChangePasswordDialog currentUser={currentUser} onClose={vi.fn()} forced />);

    expect(screen.getByText('Đổi mật khẩu trước khi tiếp tục')).toBeInTheDocument();
    expect(
      screen.getByText('Mật khẩu hiện tại do quản trị viên cấp. Đặt mật khẩu của riêng bạn để dùng tiếp.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hủy' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeInTheDocument();
  });

  it('forced: Escape va click ra ngoai khong dong dialog', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { container } = render(
      <ChangePasswordDialog currentUser={currentUser} onClose={onClose} forced />,
    );

    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = container.firstChild;
    await user.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();

    expect(screen.getByText('Đổi mật khẩu trước khi tiếp tục')).toBeInTheDocument();
  });

  it('mo dialog focus vao mat khau hien tai; Tab va Shift+Tab quay vong trong hop', async () => {
    const user = userEvent.setup();
    render(<ChangePasswordDialog currentUser={currentUser} onClose={vi.fn()} />);

    expect(screen.getByLabelText('Mật khẩu hiện tại')).toHaveFocus();

    await user.tab();
    expect(screen.getByLabelText('Mật khẩu mới')).toHaveFocus();

    await user.tab();
    expect(screen.getByLabelText('Nhập lại mật khẩu mới')).toHaveFocus();

    const cancelButton = screen.getByRole('button', { name: 'Hủy' });
    const submitButton = screen.getByRole('button', { name: 'Đổi mật khẩu' });
    await user.tab();
    expect(cancelButton).toHaveFocus();
    await user.tab();
    expect(submitButton).toHaveFocus();

    await user.tab();
    expect(screen.getByLabelText('Mật khẩu hiện tại')).toHaveFocus();

    submitButton.focus();
    await user.tab({ shift: true });
    expect(cancelButton).toHaveFocus();
  });

  it('dong dialog tra focus ve nut mo truoc do', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    function OpenerHarness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Mở đổi mật khẩu
          </button>
          {open ? (
            <ChangePasswordDialog
              currentUser={currentUser}
              onClose={(changed) => {
                setOpen(false);
                onClose(changed);
              }}
            />
          ) : null}
        </>
      );
    }

    render(<OpenerHarness />);

    const opener = screen.getByRole('button', { name: 'Mở đổi mật khẩu' });
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Hủy' }));

    expect(onClose).toHaveBeenCalledWith(false);
    expect(opener).toHaveFocus();
  });

  it('forced: nut Dang xuat goi onLogout', async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();
    render(
      <ChangePasswordDialog currentUser={currentUser} onClose={vi.fn()} forced onLogout={onLogout} />,
    );

    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});

describe('ChangePasswordDialog trong App shell (E1)', () => {
  it('session co mustChangePassword thi dialog tu mo o che do bat buoc', async () => {
    const mustChangeUser = {
      username: 'lan.dt',
      role: 'staff',
      name: 'Lan',
      permissions: {},
      mustChangePassword: true,
    };
    fetchMock = installMockApi({
      'GET /api/v4/auth/session': () =>
        new Response(
          JSON.stringify({ ok: true, data: { user: mustChangeUser }, user: mustChangeUser }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    });

    const App = (await import('@/App.tsx')).default;
    render(<App />);

    expect(await screen.findByText('Đổi mật khẩu trước khi tiếp tục')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hủy' })).toBeNull();
  });
});
