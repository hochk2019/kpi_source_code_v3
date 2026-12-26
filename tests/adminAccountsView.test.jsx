import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

// admin-area-upgrade D3 (design 10.4): muc Tai khoan — strip 5 o, toolbar, bang 7 cot,
// che do Theo quyen, URL params q/role/status/mode/account/create. Mock dung ranh gioi
// mang: adminApi + toast.
const {
  getAccounts,
  getAccount,
  updateAccount,
  createAccount,
  resetAccountPassword,
  deleteAccount,
  restoreAccount,
  revokeSession,
  startViewAs,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  getAccounts: vi.fn(),
  getAccount: vi.fn(),
  updateAccount: vi.fn(),
  createAccount: vi.fn(),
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
    getAccounts,
    getAccount,
    updateAccount,
    createAccount,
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
import { ACCOUNTS, fillCopy } from '../src/components/admin/adminCopy.js';
import AdminAccountsView from '@/components/admin/accounts/AdminAccountsView.jsx';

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

function seedAccounts() {
  return {
    ok: true,
    accounts: [
      accountView(),
      accountView({ username: 'lan', name: 'Lan', role: 'admin', roleLabel: 'Quản trị viên', permissions: getPermissionTemplate('admin'), permissionCount: ACCOUNT_PERMISSION_KEYS.length }),
      accountView({ username: 'bi.khoa', name: 'Bị Khóa', status: 'locked' }),
      accountView({ username: 'da.xoa', name: 'Đã Xóa', status: 'deleted' }),
    ],
    staffWithoutAccount: [{ memberId: 'm-huong', name: 'Nguyễn Thị Hương', teamName: 'Tổ 2' }],
    holders: 2,
  };
}

function renderView() {
  render(<AdminAccountsView currentUser={admin} views={['status', 'log', 'accounts']} onOpenView={vi.fn()} />);
}

function param(key) {
  return new URLSearchParams(window.location.search).get(key);
}

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/?tab=admin&view=accounts');
  getAccounts.mockResolvedValue(seedAccounts());
  getAccount.mockImplementation((username) => Promise.resolve(detailView({ username })));
});

afterEach(cleanup);

describe('D3 — strip va loc trang thai (design 10.4)', () => {
  it('mac dinh chi liet ke tai khoan dang dung; nut strip dat status tren URL va doi bang', async () => {
    renderView();
    await screen.findByText('thang.vd');
    expect(screen.queryByText('bi.khoa')).toBeNull();
    expect(screen.queryByText('da.xoa')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Bị khóa/ }));
    await waitFor(() => expect(param('status')).toBe('locked'));
    await screen.findByText('bi.khoa');
    expect(screen.queryByText('thang.vd')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Đã xóa, khôi phục được/ }));
    await waitFor(() => expect(param('status')).toBe('deleted'));
    await screen.findByText('da.xoa');

    fireEvent.click(screen.getByRole('button', { name: /Đang dùng/ }));
    await waitFor(() => expect(param('status')).toBe('active'));
    await screen.findByText('thang.vd');
  });

  it('strip hien so nguoi giu quyen quan ly tai khoan va so nhan vien chua co tai khoan', async () => {
    renderView();
    await screen.findByText('thang.vd');
    expect(screen.getByText(/Người có quyền quản lý tài khoản/).textContent).toContain('2');
    expect(screen.getByRole('button', { name: /Nhân viên chưa có tài khoản/ }).textContent).toContain('1');
  });
});

describe('D3 — bang theo tai khoan (design 10.4)', () => {
  it('hiển thị đúng tổng quyền trong bảng, chi tiết, hộp tạo và giữ tên cột', async () => {
    renderView();
    await screen.findByText('thang.vd');
    const total = ACCOUNT_PERMISSION_KEYS.length;
    expect(screen.getByText(`2/${total} quyền`)).toBeTruthy();
    expect(screen.getByText(`${total}/${total} quyền`)).toBeTruthy();
    expect(fillCopy(ACCOUNTS.panel.permissionsHeading, { n: 2 })).toBe(`Quyền (2/${total})`);
    expect(fillCopy(ACCOUNTS.create.roleHint, { n: 2 })).toContain(`2/${total} quyền`);
    for (const head of ['Tên đăng nhập', 'Họ tên', 'Vai trò', 'Nhân viên KPI', 'Quyền', 'Đăng nhập gần nhất', 'Trạng thái']) {
      expect(screen.getByText(head)).toBeTruthy();
    }
    expect(screen.getByText('Bấm vào một dòng để xem quyền, hoạt động và các thao tác với tài khoản đó.')).toBeTruthy();
  });

  it('badge doc them 2 so voi vai tro khi extra 2 missing 0', async () => {
    getAccounts.mockResolvedValue({
      ...seedAccounts(),
      accounts: [accountView({ extra: ['syncManage', 'importEdit'], missing: [], permissionCount: 4 })],
      staffWithoutAccount: [],
    });
    renderView();
    await screen.findByText('thang.vd');
    expect(screen.getByText('thêm 2 so với vai trò')).toBeTruthy();
  });

  it('mở tài khoản bằng nút tên đăng nhập có thể nhận tiêu điểm', async () => {
    renderView();
    const trigger = await screen.findByRole('button', { name: 'thang.vd' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    await waitFor(() => expect(getAccount).toHaveBeenCalledWith('thang.vd'));
  });

  it('bam vao mot dong dat account=<username> tren URL va mo panel', async () => {
    renderView();
    fireEvent.click(await screen.findByText('thang.vd'));
    await waitFor(() => expect(param('account')).toBe('thang.vd'));
    await waitFor(() => expect(getAccount).toHaveBeenCalledWith('thang.vd'));
    await screen.findByText('Hoạt động gần đây');
  });

  it('trang thai rong hien cau empty nguyen van', async () => {
    getAccounts.mockResolvedValue({ ok: true, accounts: [], staffWithoutAccount: [], holders: 0 });
    renderView();
    await screen.findByText('Không có tài khoản nào khớp.');
  });
});

describe('D3 — che do Theo quyen (design 10.4)', () => {
  it('chi liet ke tai khoan active cho moi quyen; bam ten mo panel', async () => {
    getAccounts.mockResolvedValue({
      ...seedAccounts(),
      accounts: [
        accountView(),
        accountView({ username: 'bi.khoa', name: 'Bị Khóa', status: 'locked', permissions: { ...getPermissionTemplate('staff'), syncManage: true } }),
      ],
    });
    renderView();
    await screen.findByText('thang.vd');

    fireEvent.click(screen.getByRole('button', { name: 'Theo quyền' }));
    await waitFor(() => expect(param('mode')).toBe('perm'));
    for (const head of ['Nhóm', 'Quyền', 'Ai đang có quyền này', 'Số người']) {
      expect(screen.getByText(head)).toBeTruthy();
    }
    expect(screen.getByText('Chỉ tính tài khoản đang dùng. Bấm vào tên để mở tài khoản đó.')).toBeTruthy();

    // syncManage: chi bi.khoa (locked) co — khong ai active nen phai la "Chua ai co".
    const syncRow = screen.getByText('Đồng bộ ECUS').closest('tr');
    expect(within(syncRow).getByText('Chưa ai có')).toBeTruthy();
    expect(within(syncRow).queryByText('bi.khoa')).toBeNull();

    // adjustSubmit: thang.vd active co quyen nay — bam ten mo panel.
    const submitRow = screen.getByText('Gửi phiếu điểm').closest('tr');
    fireEvent.click(within(submitRow).getByText('Vũ Đức Thắng'));
    await waitFor(() => expect(param('account')).toBe('thang.vd'));
    await waitFor(() => expect(getAccount).toHaveBeenCalledWith('thang.vd'));
  });
});

describe('D3 — dialog them tai khoan (design 10.4)', () => {
  it('?…&create=1 mo dialog them tai khoan', async () => {
    window.history.replaceState(null, '', '/?tab=admin&view=accounts&create=1');
    renderView();
    await screen.findByText('thang.vd');
    expect(await screen.findByText('Thêm tài khoản', { selector: 'h2, [role="heading"]' })).toBeTruthy();
    expect(screen.getByText('Hệ thống tự tạo mật khẩu tạm và hiện một lần sau khi tạo. Người dùng phải đổi mật khẩu ngay lần đăng nhập đầu tiên.')).toBeTruthy();
  });

  it('nut them tai khoan tren toolbar mo dialog', async () => {
    renderView();
    await screen.findByText('thang.vd');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm tài khoản' }));
    expect(await screen.findByLabelText('Tên đăng nhập')).toBeTruthy();
    expect(screen.getByLabelText('Tên đăng nhập').getAttribute('placeholder')).toBe('Ví dụ: huong.nt…');
  });

  it('ten dang nhap rong: cau loi nguyen van va focus vao o', async () => {
    renderView();
    await screen.findByText('thang.vd');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm tài khoản' }));
    const usernameField = await screen.findByLabelText('Tên đăng nhập');
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    await screen.findByText('Nhập tên đăng nhập.');
    expect(document.activeElement).toBe(usernameField);
    expect(createAccount).not.toHaveBeenCalled();
  });

  it('chon nhan vien tu dong dien ho ten', async () => {
    renderView();
    await screen.findByText('thang.vd');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm tài khoản' }));
    const memberSelect = await screen.findByLabelText('Nhân viên KPI');
    expect(within(memberSelect).getByText('Không gắn (tài khoản quản trị, kế toán…)')).toBeTruthy();
    fireEvent.change(memberSelect, { target: { value: 'm-huong' } });
    expect(screen.getByLabelText('Họ tên').value).toBe('Nguyễn Thị Hương');
  });

  it('tao xong mo dialog mat khau tam dung mot lan voi gia tri tu cau tra loi; Chep copy duoc', async () => {
    createAccount.mockResolvedValue({
      account: accountView({ username: 'huong.nt', name: 'Nguyễn Thị Hương' }),
      accounts: seedAccounts().accounts,
      temporaryPassword: 'tam-789-xyz',
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window.navigator, 'clipboard', { value: { writeText }, configurable: true });

    renderView();
    await screen.findByText('thang.vd');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm tài khoản' }));
    fireEvent.change(await screen.findByLabelText('Tên đăng nhập'), { target: { value: 'huong.nt' } });
    fireEvent.change(screen.getByLabelText('Họ tên'), { target: { value: 'Nguyễn Thị Hương' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));

    await waitFor(() => expect(createAccount).toHaveBeenCalledTimes(1));
    expect(createAccount.mock.calls[0][0].username).toBe('huong.nt');
    expect(createAccount.mock.calls[0][0].password).toBeUndefined();

    // Dialog mat khau tam hien dung gia tri cau tra loi.
    expect(await screen.findByText('Mật khẩu tạm của huong.nt')).toBeTruthy();
    expect(screen.getByText('tam-789-xyz')).toBeTruthy();
    expect(screen.getByText('Gửi mật khẩu này cho người dùng. Họ phải đổi mật khẩu ngay lần đăng nhập đầu tiên. Mật khẩu chỉ hiện một lần.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Chép' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('tam-789-xyz'));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Đã chép mật khẩu tạm.', expect.anything()));
  });

  it('mat khau tam khong con trong tai lieu sau khi dong dialog', async () => {
    createAccount.mockResolvedValue({
      account: accountView({ username: 'huong.nt' }),
      accounts: seedAccounts().accounts,
      temporaryPassword: 'tam-789-xyz',
    });
    renderView();
    await screen.findByText('thang.vd');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm tài khoản' }));
    fireEvent.change(await screen.findByLabelText('Tên đăng nhập'), { target: { value: 'huong.nt' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    await screen.findByText('tam-789-xyz');

    fireEvent.click(screen.getByRole('button', { name: 'Đã gửi xong' }));
    await waitFor(() => expect(screen.queryByText('tam-789-xyz')).toBeNull());
    expect(screen.queryByText(/Mật khẩu tạm của/)).toBeNull();

    // Mo lai dialog tao: khong duoc hien lai mat khau cu.
    fireEvent.click(screen.getByRole('button', { name: 'Thêm tài khoản' }));
    await screen.findByLabelText('Tên đăng nhập');
    expect(screen.queryByText('tam-789-xyz')).toBeNull();
  });

  it('loi conflict tu may chu hien cau Ten dang nhap nay da co', async () => {
    createAccount.mockRejectedValue({ status: 409, code: 'conflict', message: 'Tài khoản đã tồn tại.' });
    renderView();
    await screen.findByText('thang.vd');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm tài khoản' }));
    fireEvent.change(await screen.findByLabelText('Tên đăng nhập'), { target: { value: 'thang.vd' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    await screen.findByText('Tên đăng nhập này đã có.');
  });
});
