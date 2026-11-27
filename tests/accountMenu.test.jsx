import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import AccountMenu from '@/components/appShell/AccountMenu.tsx';

beforeEach(() => {
  // Radix needs these in jsdom
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.HTMLElement.prototype.hasPointerCapture = vi.fn();
  window.HTMLElement.prototype.releasePointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
});

const authUser = {
  id: 'u1',
  username: 'lan',
  name: 'Lan Anh',
  role: 'admin',
  permissions: [],
};

describe('AccountMenu', () => {
  it('khách (auth=null): hiện nút "Đăng nhập"', () => {
    render(<AccountMenu auth={null} onLogin={vi.fn()} onLogout={vi.fn()} onChangePassword={vi.fn()} />);
    expect(screen.getByRole('button', { name: /đăng nhập/i })).toBeTruthy();
  });

  it('khách: bấm nút gọi onLogin', async () => {
    const onLogin = vi.fn();
    render(<AccountMenu auth={null} onLogin={onLogin} onLogout={vi.fn()} onChangePassword={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /đăng nhập/i }));
    expect(onLogin).toHaveBeenCalledTimes(1);
  });

  it('đã đăng nhập: nút hiện tên người dùng', () => {
    render(<AccountMenu auth={authUser} onLogin={vi.fn()} onLogout={vi.fn()} onChangePassword={vi.fn()} />);
    expect(screen.getByRole('button', { name: /lan anh/i })).toBeTruthy();
  });

  it('đã đăng nhập: mở menu thấy "Đổi mật khẩu" và "Đăng xuất"', async () => {
    render(<AccountMenu auth={authUser} onLogin={vi.fn()} onLogout={vi.fn()} onChangePassword={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /lan anh/i }));
    expect(await screen.findByText(/đổi mật khẩu/i)).toBeTruthy();
    expect(screen.getByText(/đăng xuất/i)).toBeTruthy();
  });

  it('bấm "Đổi mật khẩu" gọi onChangePassword', async () => {
    const onChangePassword = vi.fn();
    render(<AccountMenu auth={authUser} onLogin={vi.fn()} onLogout={vi.fn()} onChangePassword={onChangePassword} />);
    await userEvent.click(screen.getByRole('button', { name: /lan anh/i }));
    await userEvent.click(await screen.findByText(/đổi mật khẩu/i));
    expect(onChangePassword).toHaveBeenCalledTimes(1);
  });

  it('bấm "Đăng xuất" gọi onLogout', async () => {
    const onLogout = vi.fn();
    render(<AccountMenu auth={authUser} onLogin={vi.fn()} onLogout={onLogout} onChangePassword={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /lan anh/i }));
    await userEvent.click(await screen.findByText(/đăng xuất/i));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
