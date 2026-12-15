import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { render, screen, waitFor, cleanup } from '@testing-library/react';

import userEvent from '@testing-library/user-event';



import Login from '@/components/Login.tsx';

import KPICalculator from '@/components/KPICalculator.tsx';

import { fetchWithAuth, getViewerAuth, login } from '@/auth/localAuth.js';

import { installMockApi } from './helpers/mockApi.js';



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



describe('Login component', () => {

  it('không gắn bearer token legacy vào request và vẫn gửi cookie session', async () => {

    window.localStorage?.setItem?.('kpi_session_token', 'legacy-token');

    await fetchWithAuth('/api/v4/auth/session');

    const [, init] = fetchMock.mock.calls.at(-1);
    const headers = new Headers(init?.headers);

    expect(headers.get('Authorization')).toBeNull();
    expect(init?.credentials).toBe('include');
    expect(window.localStorage?.getItem?.('kpi_session_token')).toBeNull();

  });

  it('gắn CSRF header cho unsafe request khi cookie token tồn tại', async () => {

    document.cookie = 'kpi_csrf=test-csrf-token';

    await fetchWithAuth('/api/v4/auth/accounts', { method: 'POST' });

    const [, init] = fetchMock.mock.calls.at(-1);
    const headers = new Headers(init?.headers);

    expect(headers.get('X-CSRF-Token')).toBe('test-csrf-token');

  });

  it('không gắn CSRF header cho safe request', async () => {

    document.cookie = 'kpi_csrf=test-csrf-token';

    await fetchWithAuth('/api/v4/auth/session');

    const [, init] = fetchMock.mock.calls.at(-1);
    const headers = new Headers(init?.headers);

    expect(headers.get('X-CSRF-Token')).toBeNull();

  });

  it('đăng nhập thành công mà không lưu bearer token legacy', async () => {

    window.localStorage?.setItem?.('kpi_session_token', 'legacy-token');

    const result = await login('admin', 'admin123');

    expect(result.ok).toBe(true);
    expect(window.localStorage?.getItem?.('kpi_session_token')).toBeNull();

  });

  // cng-cx71: danh sách tài khoản chỉ dành cho quản trị có quyền quản lý tài khoản — nhân viên đăng
  // nhập mà vẫn gọi thì máy chủ trả 403 và trình duyệt báo lỗi đỏ trong console.
  it('nhân viên đăng nhập không gọi danh sách tài khoản; quản trị có quyền thì vẫn gọi', async () => {
    const accountListCalls = () =>
      fetchMock.mock.calls.filter(([url, init]) => String(url).endsWith('/api/v4/auth/accounts') && (!init?.method || init.method === 'GET'));
    const respondLogin = (user) => () =>
      new Response(JSON.stringify({ ok: true, data: { user } }), { status: 200, headers: { 'Content-Type': 'application/json' } });

    fetchMock = installMockApi({
      'POST /api/v4/auth/login': respondLogin({ username: 'nv1', name: 'NV 1', role: 'staff', permissions: { importEdit: true } }),
    });
    expect((await login('nv1', 'secret123')).ok).toBe(true);
    expect(accountListCalls()).toHaveLength(0);

    fetchMock = installMockApi({
      'POST /api/v4/auth/login': respondLogin({ username: 'admin', name: 'Admin', role: 'admin', permissions: { accountManage: true } }),
    });
    expect((await login('admin', 'admin123')).ok).toBe(true);
    expect(accountListCalls()).toHaveLength(1);

    // G2 (R9.2, design 13.1): quyen quyet dinh, khong phai vai tro — Quan ly duoc cap
    // accountManage cung doc danh sach tai khoan.
    fetchMock = installMockApi({
      'POST /api/v4/auth/login': respondLogin({ username: 'ql1', name: 'QL 1', role: 'manager', permissions: { accountManage: true } }),
    });
    expect((await login('ql1', 'secret123')).ok).toBe(true);
    expect(accountListCalls()).toHaveLength(1);
  });

  it('không fallback sang endpoint auth legacy khi API v4 trả 404', async () => {
    fetchMock = installMockApi({
      'POST /api/v4/auth/login': () =>
        new Response(JSON.stringify({ ok: false, error: 'Not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }),
    });

    const result = await login('admin', 'admin123');

    expect(result.ok).toBe(false);
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes('/api/v4/auth/login'))).toBe(true);
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes('/api/auth/login'))).toBe(false);
  });

  it('trả thông báo thân thiện khi không kết nối được backend đăng nhập', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    const result = await login('admin', 'admin123');

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Không kết nối được máy chủ\./i);
  });

  it('đăng nhập thành công và gọi callback', async () => {

    const user = userEvent.setup();

    const onLoggedIn = vi.fn();

    render(<Login onLoggedIn={onLoggedIn} />);



    await user.type(screen.getByLabelText('Tên đăng nhập'), 'admin');

    await user.type(screen.getByLabelText('Mật khẩu'), 'admin123');

    await user.click(screen.getByRole('button', { name: /đăng nhập/i }));



    await waitFor(() => expect(onLoggedIn).toHaveBeenCalled());

    expect(onLoggedIn.mock.calls[0][0]).toMatchObject({ username: 'admin', role: 'admin' });

  });



  it('hiển thị lỗi khi thông tin đăng nhập sai', async () => {

    const user = userEvent.setup();

    render(<Login onLoggedIn={vi.fn()} />);



    await user.type(screen.getByLabelText('Tên đăng nhập'), 'sai');

    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau');

    await user.click(screen.getByRole('button', { name: /đăng nhập/i }));



    await waitFor(() => expect(screen.getByText(/Sai tên đăng nhập hoặc mật khẩu/i)).toBeInTheDocument());

  });

});



describe('KPICalculator permission rendering', () => {

  it('khách chỉ xem không thấy tab tài khoản', () => {

    const viewer = getViewerAuth();

    render(<KPICalculator auth={viewer} />);



    expect(screen.queryByRole('tab', { name: /Tài khoản/i })).not.toBeInTheDocument();

    expect(screen.queryByRole('tab', { name: /Nhật ký/i })).not.toBeInTheDocument();

  });



  it('quản trị viên thấy đủ tab quản trị', async () => {

    const result = await login('admin', 'admin123');

    expect(result.ok).toBe(true);

    render(<KPICalculator auth={result.user} />);



    expect(screen.getByRole('tab', { name: /Quản trị/i })).toBeInTheDocument();

  });

});

