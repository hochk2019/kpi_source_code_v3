import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// admin-area-upgrade D1 (design 2.1-2.4, 10.1): khung trang Quan tri — muc theo quyen, URL view,
// cold-load. Mock dung ranh gioi mang: adminApi.
const { getOverview } = vi.hoisted(() => ({ getOverview: vi.fn() }));

vi.mock('../src/components/admin/adminApi.js', () => ({
  adminApi: { getOverview, runDataCheck: vi.fn() },
}));

vi.mock('../src/components/admin/schedule/AdminScheduleView.jsx', () => ({
  default: () => <div data-testid="admin-schedule-view">Lịch gửi báo cáo</div>,
}));

vi.mock('../src/components/admin/email-accounts/AdminEmailAccountsView.jsx', () => ({
  default: () => <div data-testid="admin-email-accounts-view">Tài khoản gửi email</div>,
}));

import AdminPage from '@/components/admin/AdminPage.tsx';

const user = (permissions) => ({ username: 'u1', name: 'Người dùng', role: 'staff', permissions });
const viewParam = () => new URLSearchParams(window.location.search).get('view');

let replaceSpy;

beforeEach(() => {
  getOverview.mockReset();
  getOverview.mockReturnValue(new Promise(() => {}));
  window.history.replaceState(null, '', '/?tab=admin');
  replaceSpy = vi.spyOn(window.history, 'replaceState');
});

afterEach(() => {
  replaceSpy.mockRestore();
  cleanup();
});

describe('D1 — AdminPage: muc theo quyen (design 2.1, 2.4)', () => {
  it('chi auditView mo ?tab=admin → khong co thanh muc, hien Nhat ky, URL co view=log', async () => {
    render(<AdminPage currentUser={user({ auditView: true })} authResolved />);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(await screen.findByTestId('admin-view-log')).toBeTruthy();
    await waitFor(() => expect(viewParam()).toBe('log'));
    expect(new URLSearchParams(window.location.search).get('tab')).toBe('admin');
  });

  it('chi reportsSchedule mo ?tab=admin → khong co thanh muc, hien Lich gui, URL co view=schedule', async () => {
    render(<AdminPage currentUser={user({ reportsSchedule: true })} authResolved />);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(await screen.findByTestId('admin-view-schedule')).toBeTruthy();
    await waitFor(() => expect(viewParam()).toBe('schedule'));
    expect(screen.queryByRole('tab', { name: 'Tài khoản gửi email' })).toBeNull();
  });

  it('accountManage thay tab Tài khoản gửi email canh Lịch gửi báo cáo', async () => {
    render(<AdminPage currentUser={user({ accountManage: true })} authResolved />);
    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs).toContain('Tài khoản gửi email');
    expect(tabs.indexOf('Tài khoản gửi email')).toBe(tabs.indexOf('Lịch gửi báo cáo') + 1);
  });

  it('auditView + dataHealthView → hai muc Tình trạng hệ thống, Nhật ký', () => {
    render(<AdminPage currentUser={user({ auditView: true, dataHealthView: true })} authResolved />);
    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs).toEqual(['Tình trạng hệ thống', 'Nhật ký']);
  });

  it('?tab=admin&view=access voi chi auditView → muc dau tien duoc phep', async () => {
    window.history.replaceState(null, '', '/?tab=admin&view=access');
    render(<AdminPage currentUser={user({ auditView: true })} authResolved />);
    expect(await screen.findByTestId('admin-view-log')).toBeTruthy();
    await waitFor(() => expect(viewParam()).toBe('log'));
  });

  it('?tab=admin&view=accounts khi khong co accountManage → muc dau tien duoc phep', async () => {
    window.history.replaceState(null, '', '/?tab=admin&view=accounts');
    render(<AdminPage currentUser={user({ dataHealthView: true, auditView: true })} authResolved />);
    expect(await screen.findByTestId('admin-view-status')).toBeTruthy();
    await waitFor(() => expect(viewParam()).toBe('status'));
  });

  it('bam muc Nhật ký → URL view=log, muc duoc chon', async () => {
    render(<AdminPage currentUser={user({ auditView: true, dataHealthView: true })} authResolved />);
    await userEvent.click(screen.getByRole('tab', { name: 'Nhật ký' }));
    await waitFor(() => expect(viewParam()).toBe('log'));
    expect(screen.getByRole('tab', { name: 'Nhật ký' }).getAttribute('aria-selected')).toBe('true');
  });

  it('chuyển sang Nhật ký bằng phím mũi tên và cập nhật địa chỉ', async () => {
    render(<AdminPage currentUser={user({ auditView: true, dataHealthView: true })} authResolved />);
    screen.getByRole('tab', { name: 'Tình trạng hệ thống' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(viewParam()).toBe('log'));
    expect(screen.getByRole('tab', { name: 'Nhật ký', selected: true })).toHaveFocus();
    expect(screen.getByRole('tabpanel', { name: 'Nhật ký' })).toBeVisible();
  });
});

describe('D1 — AdminPage: mo link sau luc phien chua tai xong (design 2.3)', () => {
  it('cold load ?tab=admin&view=accounts, phien ra nguoi co accountManage → hien muc Tài khoản, URL khong bao gio thanh reports', async () => {
    window.history.replaceState(null, '', '/?tab=admin&view=accounts');
    const guest = { username: 'guest', role: 'viewer', permissions: {} };
    const { rerender } = render(<AdminPage currentUser={guest} authResolved={false} />);
    expect(screen.getByText('Đang tải…')).toBeTruthy();
    expect(viewParam()).toBe('accounts');

    rerender(<AdminPage currentUser={user({ accountManage: true })} authResolved />);
    expect(await screen.findByTestId('admin-view-accounts')).toBeTruthy();
    expect(viewParam()).toBe('accounts');
    const wroteReports = replaceSpy.mock.calls.some((call) => String(call[2] ?? '').includes('tab=reports'));
    expect(wroteReports).toBe(false);
  });
});
