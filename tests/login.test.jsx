import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// admin-area-upgrade E1 (design 10.8, 11.3): form dang nhap — Enter submit mot lan, loi client
// co role=alert + focus o trong dau tien, cau server 401/429 hien nguyen van, nut Hien/An,
// name/autocomplete/label bound, khong placeholder 'admin', giu URL sau dang nhap.
// Mock dung ranh gioi mang qua installMockApi (fetch).
import Login from '@/components/Login.tsx';
import { installMockApi } from './helpers/mockApi.js';

// Integration block cuoi file render App that: stub cac manh nang nhung giu Login + localAuth
// that (ranh gioi mang qua installMockApi). KPICalculator stub mo nut mo modal dang nhap qua
// prop onLoginRequest giong shell that.
vi.mock('@/components/KPICalculator.tsx', () => ({
  default: function KPICalculatorStub({ activeTab, onLoginRequest }) {
    return (
      <div>
        <div data-testid="active-tab">{activeTab}</div>
        <button type="button" onClick={() => onLoginRequest?.()}>
          Mở đăng nhập
        </button>
      </div>
    );
  },
}));

vi.mock('@/components/ChangePasswordDialog.jsx', () => ({
  default: function ChangePasswordDialogStub() {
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

let fetchMock;

beforeEach(() => {
  cleanup();
  window.localStorage?.clear?.();
  fetchMock = installMockApi();
});

afterEach(() => {
  window.localStorage?.clear?.();
  cleanup();
  vi.unstubAllGlobals();
});

function loginPostCalls() {
  return fetchMock.mock.calls.filter((call) =>
    String(call[0]).includes('/api/v4/auth/login'),
  );
}

async function typeCredentials(user, { username = 'admin', password = 'admin123' } = {}) {
  await user.type(screen.getByLabelText('Tên đăng nhập'), username);
  await user.type(screen.getByLabelText('Mật khẩu'), password);
}

describe('Login component (E1)', () => {
  it('nhan Enter trong o mat khau submit dung mot lan', async () => {
    const user = userEvent.setup();
    const onLoggedIn = vi.fn();
    render(<Login onLoggedIn={onLoggedIn} />);

    await typeCredentials(user);
    screen.getByLabelText('Mật khẩu').focus();
    await user.keyboard('{Enter}');

    await waitFor(() => expect(onLoggedIn).toHaveBeenCalledTimes(1));
    expect(loginPostCalls()).toHaveLength(1);
  });

  it('de trong ca hai o: hien cau nhac voi role=alert, focus o ten dang nhap, khong goi mang', async () => {
    const user = userEvent.setup();
    render(<Login onLoggedIn={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Nhập tên đăng nhập và mật khẩu.');
    expect(document.activeElement).toBe(screen.getByLabelText('Tên đăng nhập'));
    expect(loginPostCalls()).toHaveLength(0);
  });

  it('loi 401 hien nguyen cau server tra ve', async () => {
    fetchMock = installMockApi({
      'POST /api/v4/auth/login': () =>
        new Response(
          JSON.stringify({
            ok: false,
            error: { code: 'invalid_credentials', message: 'Sai tên đăng nhập hoặc mật khẩu. Còn 9 lần thử, sau đó tài khoản tạm khóa 5 phút.' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        ),
    });

    const user = userEvent.setup();
    render(<Login onLoggedIn={vi.fn()} />);

    await typeCredentials(user, { username: 'admin', password: 'sai-pass' });
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Sai tên đăng nhập hoặc mật khẩu. Còn 9 lần thử, sau đó tài khoản tạm khóa 5 phút.',
    );
  });

  it('loi 429 hien nguyen cau server tra ve', async () => {
    fetchMock = installMockApi({
      'POST /api/v4/auth/login': () =>
        new Response(
          JSON.stringify({
            ok: false,
            error: { code: 'too_many_attempts', message: 'Tài khoản tạm khóa vì nhập sai mật khẩu 10 lần. Thử lại sau 5 phút.' },
          }),
          { status: 429, headers: { 'Content-Type': 'application/json' } },
        ),
    });

    const user = userEvent.setup();
    render(<Login onLoggedIn={vi.fn()} />);

    await typeCredentials(user, { username: 'admin', password: 'sai-pass' });
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Tài khoản tạm khóa vì nhập sai mật khẩu 10 lần. Thử lại sau 5 phút.',
    );
  });

  it('loi mang hien cau copy chuan', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    const user = userEvent.setup();
    render(<Login onLoggedIn={vi.fn()} />);

    await typeCredentials(user);
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  });

  it('nut Hien/An doi type input va khong submit form', async () => {
    const user = userEvent.setup();
    render(<Login onLoggedIn={vi.fn()} />);

    const passwordInput = screen.getByLabelText('Mật khẩu');
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Hiện' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Ẩn' }));
    expect(passwordInput).toHaveAttribute('type', 'password');

    expect(loginPostCalls()).toHaveLength(0);
  });

  it('input co name, autocomplete va label bound; khong co placeholder admin', async () => {
    render(<Login onLoggedIn={vi.fn()} />);

    const usernameInput = screen.getByLabelText('Tên đăng nhập');
    expect(usernameInput).toHaveAttribute('name', 'username');
    expect(usernameInput).toHaveAttribute('autocomplete', 'username');

    const passwordInput = screen.getByLabelText('Mật khẩu');
    expect(passwordInput).toHaveAttribute('name', 'password');
    expect(passwordInput).toHaveAttribute('autocomplete', 'current-password');

    expect(screen.queryByPlaceholderText('admin')).toBeNull();
  });

  it('dang nhap thanh cong goi onLoggedIn voi user', async () => {
    const user = userEvent.setup();
    const onLoggedIn = vi.fn();
    render(<Login onLoggedIn={onLoggedIn} />);

    await typeCredentials(user);
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    await waitFor(() => expect(onLoggedIn).toHaveBeenCalledTimes(1));
    expect(onLoggedIn.mock.calls[0][0]).toMatchObject({ username: 'admin' });
  });
});

describe('Login trong App shell (E1)', () => {
  it('sau dang nhap voi ?tab=import&importTab=history trong URL thi URL do van nguyen', async () => {
    window.history.pushState({}, '', '/?tab=import&importTab=history');
    const App = (await import('@/App.tsx')).default;

    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: 'Mở đăng nhập' }));

    await screen.findByLabelText('Tên đăng nhập');
    await typeCredentials(user);
    await user.click(await screen.findByRole('button', { name: 'Đăng nhập' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Đăng nhập' })).toBeNull();
    });

    const params = new URLSearchParams(window.location.search);
    expect(params.get('tab')).toBe('import');
    expect(params.get('importTab')).toBe('history');

    window.history.pushState({}, '', '/');
  });
});
