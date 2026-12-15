import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

// admin-area-upgrade D3 (design 10.4, 4.5, 3.4): panel chi tiet tai khoan — tick quyen gui
// PATCH full map, vai tro, dat lai theo vai tro, xac nhan truoc dat lai mat khau/xoa, tai
// khoan deleted chi con nut khoi phuc. Mock dung ranh gioi mang: adminApi + toast.
const {
  getAccount,
  updateAccount,
  resetAccountPassword,
  deleteAccount,
  restoreAccount,
  revokeSession,
  startViewAs,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  getAccount: vi.fn(),
  updateAccount: vi.fn(),
  resetAccountPassword: vi.fn(),
  deleteAccount: vi.fn(),
  restoreAccount: vi.fn(),
  revokeSession: vi.fn(),
  startViewAs: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('../src/components/admin/adminApi.js', () => ({
  adminApi: {
    getAccount,
    updateAccount,
    resetAccountPassword,
    deleteAccount,
    restoreAccount,
    revokeSession,
    startViewAs,
  },
}));

vi.mock('@/shared/toast', () => ({
  toast: { success: toastSuccess, error: toastError },
}));

import { ACCOUNT_PERMISSION_KEYS, getPermissionTemplate } from '../packages/domain/src/accountRoles.js';
import AccountPanel from '@/components/admin/accounts/AccountPanel.jsx';

const admin = { username: 'lan', name: 'Lan', role: 'admin', permissions: { accountManage: true } };

function accountView(over = {}) {
  return {
    username: 'thang.vd',
    name: 'Vũ Đức Thắng',
    role: 'staff',
    roleLabel: 'Nhân viên',
    status: 'active',
    memberId: 'm-thang',
    memberName: 'Vũ Đức Thắng',
    teamName: 'Tổ 1',
    permissions: getPermissionTemplate('staff'),
    permissionCount: 2,
    extra: [],
    missing: [],
    lastLoginAt: '2026-12-15T02:00:00Z',
    mustChangePassword: false,
    lockedUntil: null,
    sessionCount: 0,
    ...over,
  };
}

function detailView(accountOver = {}, over = {}) {
  return {
    ok: true,
    account: accountView(accountOver),
    sessions: [],
    recentActivity: [],
    ...over,
  };
}

function renderPanel(props = {}) {
  return render(
    <AccountPanel
      username="thang.vd"
      currentUser={admin}
      staffWithoutAccount={[]}
      onClose={vi.fn()}
      onChanged={vi.fn()}
      onOpenView={vi.fn()}
      {...props}
    />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  getAccount.mockResolvedValue(detailView());
  updateAccount.mockImplementation(() =>
    Promise.resolve({ account: accountView(), accounts: [] }),
  );
});

afterEach(cleanup);

describe('D3 panel — quyen (design 10.4, 4.5)', () => {
  it('tick quyen chi gui dung o vua doi (hai quan tri cung sua khong ghi de nhau) va toast nguyen van', async () => {
    renderPanel();
    const checkbox = await screen.findByRole('checkbox', { name: /Đồng bộ ECUS/ });
    expect(checkbox.checked).toBe(false);

    fireEvent.click(checkbox);
    await waitFor(() => expect(updateAccount).toHaveBeenCalledTimes(1));
    const [username, payload] = updateAccount.mock.calls[0];
    expect(username).toBe('thang.vd');
    // G2: gui map day du lam mat quyen nguoi khac vua cap (panel cu) — chi gui khoa vua doi;
    // may chu ap len quyen hien tai.
    expect(payload).toEqual({ permissions: { syncManage: true } });

    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Đã cấp quyền "Đồng bộ ECUS" cho thang.vd.', expect.anything()),
    );
  });

  // G2 (design 10.4, 13.1): "Không cần" danh cho tai khoan GIU quyen accountManage ma khong
  // gan nhan vien — theo quyen, khong theo vai tro.
  it('Nhan vien KPI: giu accountManage (vai tro Quan ly) khong gan nhan vien → "Không cần"', async () => {
    getAccount.mockResolvedValue(
      detailView({ role: 'manager', roleLabel: 'Quản lý', memberId: null, memberName: null, permissions: { ...getPermissionTemplate('manager'), accountManage: true } }),
    );
    renderPanel();
    expect(await screen.findByText('Không cần')).toBeTruthy();
    expect(screen.queryByText('Chưa gắn')).toBeNull();
  });

  it('Nhan vien KPI: vai tro admin nhung khong giu accountManage, khong gan nhan vien → "Chưa gắn"', async () => {
    getAccount.mockResolvedValue(
      detailView({ role: 'admin', roleLabel: 'Quản trị viên', memberId: null, memberName: null, permissions: { ...getPermissionTemplate('admin'), accountManage: false } }),
    );
    renderPanel();
    expect(await screen.findByText('Chưa gắn')).toBeTruthy();
    expect(screen.queryByText('Không cần')).toBeNull();
  });

  it('tieu de nhom quyen (Tờ khai) khong viet hoa toan bo, khong gian chu (kpi-ui-craft 5)', async () => {
    renderPanel();
    const heading = await screen.findByRole('heading', { name: 'Tờ khai' });
    expect(heading.className).not.toMatch(/\buppercase\b|tracking-/);
  });

  it('bo tick quyen gui toast go quyen', async () => {
    renderPanel();
    const checkbox = await screen.findByRole('checkbox', { name: /Gửi phiếu điểm/ });
    expect(checkbox.checked).toBe(true);

    fireEvent.click(checkbox);
    await waitFor(() => expect(updateAccount).toHaveBeenCalledTimes(1));
    expect(updateAccount.mock.calls[0][1]).toEqual({ permissions: { adjustSubmit: false } });
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Đã gỡ quyền "Gửi phiếu điểm" của thang.vd.', expect.anything()),
    );
  });

  it('409 last_admin: hien cau may chu va hoan nguyen checkbox', async () => {
    getAccount.mockResolvedValue(
      detailView({ username: 'lan', role: 'admin', roleLabel: 'Quản trị viên', permissions: getPermissionTemplate('admin'), permissionCount: 17 }),
    );
    updateAccount.mockRejectedValue({
      status: 409,
      code: 'last_admin',
      message: 'Phải còn ít nhất một tài khoản đang dùng có quyền quản lý tài khoản.',
    });
    renderPanel({ username: 'lan' });
    const checkbox = await screen.findByRole('checkbox', { name: /Quản lý tài khoản và phân quyền/ });
    expect(checkbox.checked).toBe(true);

    fireEvent.click(checkbox);
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'Phải còn ít nhất một tài khoản đang dùng có quyền quản lý tài khoản.',
        expect.anything(),
      ),
    );
    await waitFor(() => expect(checkbox.checked).toBe(true));
  });

  it('badge Thêm so với vai trò / Bớt so với vai trò tren cac quyen lech mau', async () => {
    getAccount.mockResolvedValue(
      detailView({ extra: ['syncManage'], missing: ['adjustSubmit'], permissions: { ...getPermissionTemplate('staff'), syncManage: true, adjustSubmit: false } }),
    );
    renderPanel();
    await screen.findByRole('checkbox', { name: /Đồng bộ ECUS/ });
    const syncRow = screen.getByText('Đồng bộ ECUS').closest('label');
    expect(within(syncRow).getByText('Thêm so với vai trò')).toBeTruthy();
    const submitRow = screen.getByText('Gửi phiếu điểm').closest('label');
    expect(within(submitRow).getByText('Bớt so với vai trò')).toBeTruthy();
  });
});

describe('D3 panel — vai tro (design 10.4, 3.4)', () => {
  it('doi vai tro gui PATCH role va hien toast vai tro', async () => {
    renderPanel();
    await screen.findByText('Vai trò là chức danh và bộ quyền mẫu. Quyền thật của tài khoản là các ô đánh dấu bên dưới.');
    const roleSelect = screen.getByLabelText('Vai trò');
    fireEvent.change(roleSelect, { target: { value: 'manager' } });
    await waitFor(() => expect(updateAccount).toHaveBeenCalledTimes(1));
    expect(updateAccount.mock.calls[0][1]).toEqual({ role: 'manager' });
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        'Đã đổi vai trò của thang.vd thành Quản lý và đặt quyền theo vai trò mới.',
        expect.anything(),
      ),
    );
  });

  it('Dat lai theo vai tro gui dung template cua vai tro hien tai', async () => {
    getAccount.mockResolvedValue(
      detailView({ extra: ['syncManage'], permissions: { ...getPermissionTemplate('staff'), syncManage: true }, permissionCount: 3 }),
    );
    renderPanel();
    fireEvent.click(await screen.findByText('Đặt lại theo vai trò Nhân viên'));
    await waitFor(() => expect(updateAccount).toHaveBeenCalledTimes(1));
    expect(updateAccount.mock.calls[0][1]).toEqual({ permissions: getPermissionTemplate('staff') });
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Đã đặt quyền của thang.vd về đúng vai trò Nhân viên.', expect.anything()),
    );
  });
});

describe('D3 panel — thao tac tai khoan (design 10.4)', () => {
  it('dat lai mat khau hoi xac nhan truoc, xac nhan moi goi API', async () => {
    resetAccountPassword.mockResolvedValue({ account: accountView(), accounts: [], temporaryPassword: 'reset-456' });
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Đặt lại mật khẩu' }));

    expect(await screen.findByText('Đặt lại mật khẩu cho thang.vd?')).toBeTruthy();
    expect(screen.getByText('Mật khẩu cũ hết hiệu lực và tài khoản bị đăng xuất khỏi mọi máy đang dùng.')).toBeTruthy();
    expect(resetAccountPassword).not.toHaveBeenCalled();

    const dialog = screen.getByText('Đặt lại mật khẩu cho thang.vd?').closest('[role="alertdialog"], [role="dialog"]');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đặt lại mật khẩu' }));
    await waitFor(() => expect(resetAccountPassword).toHaveBeenCalledWith('thang.vd'));
    // Sau dat lai cung hien dialog mat khau tam mot lan.
    expect(await screen.findByText('reset-456')).toBeTruthy();
  });

  it('xoa hoi xac nhan truoc, xac nhan moi goi API', async () => {
    deleteAccount.mockResolvedValue({ accounts: [] });
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa' }));

    expect(await screen.findByText('Xóa tài khoản thang.vd?')).toBeTruthy();
    expect(
      screen.getByText('Tài khoản bị đăng xuất khỏi mọi máy và không đăng nhập được nữa. Khôi phục được trong mục "Đã xóa".'),
    ).toBeTruthy();
    expect(deleteAccount).not.toHaveBeenCalled();

    const dialog = screen.getByText('Xóa tài khoản thang.vd?').closest('[role="alertdialog"], [role="dialog"]');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xóa tài khoản' }));
    await waitFor(() => expect(deleteAccount).toHaveBeenCalledWith('thang.vd'));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Đã xóa thang.vd. Khôi phục được trong mục "Đã xóa".', expect.anything()),
    );
  });

  it('khoa va mo khoa gui PATCH status voi toast nguyen van', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Khóa tài khoản' }));
    await waitFor(() => expect(updateAccount).toHaveBeenCalledWith('thang.vd', { status: 'locked' }));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Đã khóa thang.vd. Tài khoản bị đăng xuất khỏi mọi máy.', expect.anything()),
    );
  });

  it('tai khoan bi khoa hien nut Mo khoa', async () => {
    getAccount.mockResolvedValue(detailView({ status: 'locked' }));
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Mở khóa' }));
    await waitFor(() => expect(updateAccount).toHaveBeenCalledWith('thang.vd', { status: 'active' }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Đã mở lại thang.vd.', expect.anything()));
  });

  it('tai khoan deleted chi hien nut Khoi phuc tai khoan', async () => {
    getAccount.mockResolvedValue(detailView({ status: 'deleted' }));
    restoreAccount.mockResolvedValue({ account: accountView(), accounts: [] });
    renderPanel();
    await screen.findByText('Hoạt động gần đây');

    expect(screen.getByRole('button', { name: 'Khôi phục tài khoản' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Xóa' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Khóa tài khoản' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mở khóa' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Đặt lại mật khẩu' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Xem thử với quyền này' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục tài khoản' }));
    await waitFor(() => expect(restoreAccount).toHaveBeenCalledWith('thang.vd'));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Đã khôi phục thang.vd.', expect.anything()));
  });
});

describe('D3 panel — phien va hoat dong (design 10.4, 7.4)', () => {
  it('hien phien dang nhap va dang xuat duoc mot may', async () => {
    getAccount.mockResolvedValue(
      detailView({ sessionCount: 1 }, {
        sessions: [{
          id: 'a1b2c3d4e5f60718',
          username: 'thang.vd',
          name: 'Vũ Đức Thắng',
          ip: '10.0.0.5',
          machineName: 'KHO-01',
          machineLabel: 'Máy kho',
          userAgentLabel: 'Chrome trên Windows',
          createdAt: '2026-12-15T01:00:00Z',
          lastSeenAt: '2026-12-15T02:00:00Z',
          current: false,
          viewAsBy: null,
        }],
      }),
    );
    revokeSession.mockResolvedValue({ ok: true });
    renderPanel();

    await screen.findByText('Đang đăng nhập trên');
    expect(screen.getByText(/Máy kho/).textContent).toContain('Chrome trên Windows');
    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất máy này' }));
    await waitFor(() => expect(revokeSession).toHaveBeenCalledWith('a1b2c3d4e5f60718'));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Đã đăng xuất thang.vd khỏi máy đó.', expect.anything()));
  });

  it('khong co phien nao hien cau empty nguyen van', async () => {
    renderPanel();
    await screen.findByText('Đang đăng nhập trên');
    expect(screen.getByText('Không đăng nhập ở máy nào.')).toBeTruthy();
  });

  it('khong co hoat dong hien cau empty va link Xem tat ca trong Nhat ky', async () => {
    const onOpenView = vi.fn();
    renderPanel({ onOpenView });
    await screen.findByText('Chưa có hoạt động nào.');
    fireEvent.click(screen.getByText('Xem tất cả trong Nhật ký'));
    expect(onOpenView).toHaveBeenCalledWith('log', { actor: 'thang.vd' });
  });
});
