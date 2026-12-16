import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// admin-area-upgrade E3 (design 11.2, copy 10.7): Ctrl K tra cuu server qua
// GET /api/v4/admin/search, debounce 250ms, ket qua cu khong bao gio de ket qua moi.

const { emitCommand, setTheme } = vi.hoisted(() => ({
  emitCommand: vi.fn(),
  setTheme: vi.fn(),
}));

const { fetchWithAuthMock, listAccountsMock } = vi.hoisted(() => ({
  fetchWithAuthMock: vi.fn(),
  listAccountsMock: vi.fn(() => []),
}));

let commandSubscriber = () => {};

vi.mock('@/lib/commandBus.js', () => ({
  emitCommand,
  subscribeCommand: (handler) => {
    commandSubscriber = handler;
    return () => {
      commandSubscriber = () => {};
    };
  },
}));

vi.mock('@/designSystem/useTheme.js', () => ({
  useTheme: () => ({
    theme: 'system',
    resolvedTheme: 'light',
    setTheme,
  }),
}));

vi.mock('@/auth/localAuth.js', () => ({
  fetchWithAuth: (...args) => fetchWithAuthMock(...args),
  listAccounts: listAccountsMock,
}));

import CommandCenter from '@/components/CommandCenter.tsx';
import { buildCommandCenterCommands } from '@/components/command-center/commandCenterCommands.js';

function searchResponse(groups) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ ok: true, groups }),
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderCenter(currentUser = { username: 'admin', role: 'admin', permissions: { accountManage: true } }) {
  return render(
    <CommandCenter
      currentUser={currentUser}
      onRequestLogin={() => {}}
      onRequestLogout={() => {}}
      onRequestChangePassword={() => {}}
    />,
  );
}

async function openDialogAndType(user, text) {
  await user.click(screen.getByRole('textbox', { name: /tìm tờ khai, doanh nghiệp, nhân viên/i }));
  const dialog = screen.getByRole('dialog', { name: 'Tìm kiếm nhanh' });
  const input = within(dialog).getByRole('searchbox', { name: 'Ô tìm kiếm tờ khai, doanh nghiệp, nhân viên' });
  if (text) {
    await user.type(input, text);
  }
  return { dialog, input };
}

const ADMIN_USER = { username: 'admin', role: 'admin', permissions: { accountManage: true } };
const GUEST_USER = { username: 'guest', role: 'viewer', permissions: {} };

describe('CommandCenter — E3 search server (design 11.2)', () => {
  beforeEach(() => {
    emitCommand.mockReset();
    setTheme.mockReset();
    fetchWithAuthMock.mockReset();
    listAccountsMock.mockReset();
    listAccountsMock.mockReturnValue([]);
    commandSubscriber = () => {};
    window.localStorage?.clear?.();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('go "sjg" gui dung mot request 250ms sau phim cuoi', async () => {
    vi.useFakeTimers();
    fetchWithAuthMock.mockImplementation(() => new Promise(() => {}));

    renderCenter();
    // Mo dialog qua command bus — dong bo voi fake timers, khong phu thuoc userEvent.
    act(() => {
      commandSubscriber('open:command-center', {});
    });
    const dialog = screen.getByRole('dialog', { name: 'Tìm kiếm nhanh' });
    const input = within(dialog).getByRole('searchbox', { name: 'Ô tìm kiếm tờ khai, doanh nghiệp, nhân viên' });

    // Go tung phim s → sj → sjg (fireEvent dong bo — thoi gian timer khong troi trong luc go).
    fireEvent.change(input, { target: { value: 's' } });
    fireEvent.change(input, { target: { value: 'sj' } });
    fireEvent.change(input, { target: { value: 'sjg' } });

    const searchCalls = () =>
      fetchWithAuthMock.mock.calls.filter(([url]) => String(url).includes('/api/v4/admin/search'));
    expect(searchCalls()).toHaveLength(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(249);
    });
    expect(searchCalls()).toHaveLength(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(searchCalls()).toHaveLength(1);
    expect(String(searchCalls()[0][0])).toContain('q=sjg');
  });

  it('hai truy van nhanh, cau tra loi thu nhat ve sau cung — cau tra loi thu hai van hien thi', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const first = deferred();
    const second = deferred();
    fetchWithAuthMock.mockImplementation((url) => {
      const text = String(url);
      if (text.includes('q=aaa')) return first.promise;
      if (text.includes('q=aacc')) return second.promise;
      return new Promise(() => {});
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    renderCenter();
    const { dialog, input } = await openDialogAndType(user, 'aaa');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    expect(fetchWithAuthMock.mock.calls.some(([url]) => String(url).includes('q=aaa'))).toBe(true);

    await user.clear(input);
    await user.type(input, 'aacc');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    expect(fetchWithAuthMock.mock.calls.some(([url]) => String(url).includes('q=aacc'))).toBe(true);

    // Cau tra loi thu hai (moi hon) ve truoc.
    second.resolve(
      searchResponse([
        { kind: 'company', items: [{ title: 'Công ty Mới Nhất', subtitle: 'MST 0100002', href: '?tab=mst-hq&q=0100002' }] },
      ]),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(within(dialog).getByText('Công ty Mới Nhất')).toBeInTheDocument();

    // Cau tra loi thu nhat (cu) ve sau cung — khong duoc de len ket qua moi.
    first.resolve(
      searchResponse([
        { kind: 'company', items: [{ title: 'Công ty Cũ Hơn', subtitle: 'MST 0100001', href: '?tab=mst-hq&q=0100001' }] },
      ]),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(within(dialog).queryByText('Công ty Cũ Hơn')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Công ty Mới Nhất')).toBeInTheDocument();
  });

  it('ket qua server la lien ket mo dung href', async () => {
    fetchWithAuthMock.mockResolvedValue(
      searchResponse([
        {
          kind: 'declaration',
          items: [
            {
              title: '10345678901',
              subtitle: 'Công ty ABC, 01/12/2026, chưa gán nhân viên',
              href: '?tab=import&importTab=list&range=all&q=10345678901',
            },
          ],
        },
      ]),
    );
    const user = userEvent.setup();

    renderCenter();
    const { dialog } = await openDialogAndType(user, '1034');

    const link = await within(dialog).findByRole('link', { name: /10345678901/ });
    expect(link).toHaveAttribute('href', '?tab=import&importTab=list&range=all&q=10345678901');
  });

  it('ket qua staff dung href bao cao nhan vien do client xay', async () => {
    fetchWithAuthMock.mockResolvedValue(
      searchResponse([
        {
          kind: 'staff',
          items: [{ title: 'Nguyễn Văn An', subtitle: 'Tổ 1', href: '?tab=reports&view=staff&staff=server' }],
        },
      ]),
    );
    const user = userEvent.setup();

    renderCenter();
    const { dialog } = await openDialogAndType(user, 'nguyễn');

    const link = await within(dialog).findByRole('link', { name: /Nguyễn Văn An/ });
    // Client xay lai href bang KEY nhan vien (khong dau, viet thuong — normalizeName),
    // khong dung href server tra ve: trang bao cao doc key nay de mo dialog dung nguoi.
    expect(link).toHaveAttribute('href', '?tab=reports&view=staff&staff=nguyen+van+an');
  });

  it('mot ky tu khong gui request nao', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchWithAuthMock.mockImplementation(() => new Promise(() => {}));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    renderCenter();
    await openDialogAndType(user, 's');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    const searchCalls = fetchWithAuthMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/v4/admin/search'),
    );
    expect(searchCalls).toHaveLength(0);
  });

  it('cau empty mang theo truy van', async () => {
    fetchWithAuthMock.mockResolvedValue(searchResponse([]));
    const user = userEvent.setup();

    renderCenter();
    const { dialog } = await openDialogAndType(user, 'zzzz');

    expect(
      await within(dialog).findByText(/Không tìm thấy "zzzz"\. Thử gõ số tờ khai, MST hoặc tên\./),
    ).toBeInTheDocument();
  });

  it('khong bao gio gui request toi /auth/accounts', async () => {
    fetchWithAuthMock.mockResolvedValue(searchResponse([]));
    const user = userEvent.setup();

    renderCenter();
    await openDialogAndType(user, 'admin');

    await within(screen.getByRole('dialog', { name: 'Tìm kiếm nhanh' })).findByText(
      /Không tìm thấy|Đang tìm|Đi tới/,
    );
    const accountCalls = fetchWithAuthMock.mock.calls.filter(([url]) =>
      String(url).includes('/auth/accounts'),
    );
    expect(accountCalls).toHaveLength(0);
    expect(listAccountsMock).not.toHaveBeenCalled();
  });

  it('khong co animation class tren danh sach ket qua', async () => {
    fetchWithAuthMock.mockResolvedValue(
      searchResponse([
        { kind: 'company', items: [{ title: 'Công ty X', subtitle: 'MST 01', href: '?tab=mst-hq&q=01' }] },
      ]),
    );
    const user = userEvent.setup();

    renderCenter();
    const { dialog } = await openDialogAndType(user, 'công');

    await within(dialog).findByText('Công ty X');
    const lists = dialog.querySelectorAll('ul');
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      expect(list.className).not.toMatch(/animate|transition/);
    }
    const rows = dialog.querySelectorAll('li');
    for (const row of rows) {
      expect(row.className).not.toMatch(/animate-|transition-/);
    }
  });

  it('header nhom hien copy 10.7', async () => {
    fetchWithAuthMock.mockResolvedValue(
      searchResponse([
        { kind: 'company', items: [{ title: 'Công ty X', subtitle: 'MST 01', href: '?tab=mst-hq&q=01' }] },
        { kind: 'staff', items: [{ title: 'Nguyễn Văn An', subtitle: 'Tổ 1', href: '#' }] },
      ]),
    );
    const user = userEvent.setup();

    renderCenter();
    const { dialog } = await openDialogAndType(user, 'xy');

    await within(dialog).findByText('Công ty X');
    expect(within(dialog).getByText('Doanh nghiệp')).toBeInTheDocument();
    // G2 (kpi-ui-craft 5): header nhom khong viet hoa toan bo, khong gian chu.
    expect(within(dialog).getByText('Doanh nghiệp').className).not.toMatch(/\buppercase\b|tracking-/);
    expect(within(dialog).getByText('Nhân viên')).toBeInTheDocument();
    expect(within(dialog).getByText('Mở trong Gán MST')).toBeInTheDocument();
    expect(within(dialog).getByText('Mở báo cáo nhân viên')).toBeInTheDocument();
    expect(within(dialog).getByText(/Enter để mở, Esc để đóng\. Kết quả theo quyền của bạn\./)).toBeInTheDocument();
  });
});

describe('CommandCenter — E3 command ids (design 11.2 client)', () => {
  it('cac command id da xoa khong con ton tai', () => {
    const commands = buildCommandCenterCommands({
      currentUser: ADMIN_USER,
      onRequestLogin: () => {},
      onRequestLogout: () => {},
      onRequestChangePassword: () => {},
      setTheme: () => {},
      themePreference: 'system',
    });
    const ids = commands.map((command) => command.id);
    for (const removed of [
      'reports:scope',
      'reports:dashboard',
      'reports:export',
      'data:favorites',
      'data:sync-status',
      'automation:export-dashboard',
      'notifications:open',
    ]) {
      expect(ids).not.toContain(removed);
    }
    expect(ids.some((id) => id.startsWith('account:user:'))).toBe(false);
  });

  it('giu lai navigation, theme, doi mat khau, dang nhap, dang xuat', () => {
    const commands = buildCommandCenterCommands({
      currentUser: ADMIN_USER,
      onRequestLogin: () => {},
      onRequestLogout: () => {},
      onRequestChangePassword: () => {},
      setTheme: () => {},
      themePreference: 'system',
    });
    const ids = commands.map((command) => command.id);
    expect(ids.some((id) => id.startsWith('navigate:'))).toBe(true);
    expect(ids.some((id) => id.startsWith('display:theme'))).toBe(true);
    expect(ids).toContain('account:change-password');
    expect(ids).toContain('account:logout');

    const guestCommands = buildCommandCenterCommands({
      currentUser: GUEST_USER,
      onRequestLogin: () => {},
      onRequestLogout: () => {},
      onRequestChangePassword: () => {},
      setTheme: () => {},
      themePreference: 'system',
    });
    expect(guestCommands.map((command) => command.id)).toContain('account:login');
  });

  it('admin views hien duoi nhom Di toi chi khi duoc phep', () => {
    const adminCommands = buildCommandCenterCommands({
      currentUser: ADMIN_USER,
      onRequestLogin: () => {},
      onRequestLogout: () => {},
      onRequestChangePassword: () => {},
      setTheme: () => {},
      themePreference: 'system',
    });
    const adminNav = adminCommands.filter(
      (command) => command.group === 'navigation' && command.href?.includes('tab=admin'),
    );
    expect(adminNav.length).toBeGreaterThan(0);
    expect(adminNav.some((command) => command.href === '?tab=admin&view=accounts')).toBe(true);

    const guestCommands = buildCommandCenterCommands({
      currentUser: GUEST_USER,
      onRequestLogin: () => {},
      onRequestLogout: () => {},
      onRequestChangePassword: () => {},
      setTheme: () => {},
      themePreference: 'system',
    });
    expect(
      guestCommands.filter((command) => command.group === 'navigation' && command.href?.includes('tab=admin')),
    ).toHaveLength(0);
  });

  it('report views hien duoi nhom Di toi voi href dung view', () => {
    const commands = buildCommandCenterCommands({
      currentUser: ADMIN_USER,
      onRequestLogin: () => {},
      onRequestLogout: () => {},
      onRequestChangePassword: () => {},
      setTheme: () => {},
      themePreference: 'system',
    });
    const reportNav = commands.filter(
      (command) => command.group === 'navigation' && command.href?.startsWith('?tab=reports&view='),
    );
    expect(reportNav.length).toBeGreaterThan(0);
    expect(reportNav.some((command) => command.href === '?tab=reports&view=staff')).toBe(true);
  });

  it('trong dialog, muc quan tri xuat hien duoi header Di toi khi duoc phep', async () => {
    fetchWithAuthMock.mockImplementation(() => new Promise(() => {}));
    const user = userEvent.setup();

    renderCenter(ADMIN_USER);
    const { dialog } = await openDialogAndType(user, '');

    expect(within(dialog).getByText('Đi tới')).toBeInTheDocument();
    expect(within(dialog).getByText('Quản trị: Tình trạng hệ thống')).toBeInTheDocument();

    cleanup();
    renderCenter(GUEST_USER);
    await user.click(screen.getAllByRole('textbox', { name: /tìm tờ khai, doanh nghiệp, nhân viên/i })[0]);
    const guestDialog = screen.getByRole('dialog', { name: 'Tìm kiếm nhanh' });
    expect(within(guestDialog).queryByText('Quản trị: Tình trạng hệ thống')).not.toBeInTheDocument();
    expect(within(guestDialog).queryByText('Quản trị: Tài khoản')).not.toBeInTheDocument();
  });

  it('mo command center tu command bus launcher', async () => {
    fetchWithAuthMock.mockImplementation(() => new Promise(() => {}));
    renderCenter(GUEST_USER);

    commandSubscriber('open:command-center', {});

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Tìm kiếm nhanh' })).toBeInTheDocument();
    });
  });
});
