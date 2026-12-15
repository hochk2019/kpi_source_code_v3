import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// admin-area-upgrade D1 (design 5.1, 10.2): muc Tinh trang he thong — mot request overview,
// cau chu nguyen van design. Mock dung ranh gioi mang: adminApi + toast.
const { getOverview, runDataCheck, toastSuccess } = vi.hoisted(() => ({
  getOverview: vi.fn(),
  runDataCheck: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('../src/components/admin/adminApi.js', () => ({
  adminApi: { getOverview, runDataCheck },
}));

vi.mock('@/shared/toast', () => ({
  toast: { success: toastSuccess, error: vi.fn() },
}));

import AdminStatusView from '@/components/admin/status/AdminStatusView.jsx';

function overview(over = {}) {
  return {
    ok: true,
    generatedAt: '2026-12-14T07:05:00Z',
    degraded: [],
    headline: { level: 'ok', incidents: 0, todos: 1 },
    sync: {
      supported: true,
      enabled: true,
      health: 'ok',
      lastSuccessAt: '2026-12-14T01:00:00Z',
      lastAttemptAt: '2026-12-14T01:00:00Z',
      nextRunAt: '2026-12-14T09:00:00Z',
      consecutiveFailures: 0,
      lastError: '',
    },
    backup: { enabled: true, lastSuccessAt: '2026-12-13T20:00:00Z', lastFailureAt: null, lastError: null, nextRunAt: null },
    counts: { declarations: 1237, slips: 278, mstAssignments: 184, staff: 23, accountsActive: 5, accountsLocked: 1 },
    activityToday: { events: 42, actors: 4 },
    todos: [
      {
        id: 'decl-no-staff',
        level: 'todo',
        text: '12 tờ khai chưa gán nhân viên',
        action: { label: 'Mở danh sách tờ khai', href: '?tab=import&importTab=list&range=all&flags=noStaff', requires: ['importEdit'] },
      },
    ],
    recentImports: [{ at: '2026-12-14T01:00:00Z', source: 'ecus', actor: 'Hệ thống', summary: 'thêm 116 tờ khai', failed: false }],
    recentActivity: [
      { id: 'sys:1', at: '2026-12-14T06:00:00Z', actor: 'lan', actorName: 'Lan', area: 'backup', areaLabel: 'Sao lưu', summary: 'Sao lưu thủ công xong, 990 KB', subject: null },
    ],
    database: { ok: true, latencyMs: 6, sizeBytes: 50331648, schemaVersion: 28 },
    server: { startedAt: '2026-12-14T00:44:00Z', response: { avgMs: 38, maxMs: 410, samples: 120 } },
    publicViewer: { enabled: true },
    ...over,
  };
}

const viewer = (permissions) => ({ username: 'u1', name: 'U1', role: 'staff', permissions });
const ALL_VIEWS = ['status', 'log', 'access', 'accounts', 'backup'];

function renderView(permissions = { accountManage: true }, views = ALL_VIEWS) {
  const onOpenView = vi.fn();
  render(<AdminStatusView currentUser={viewer(permissions)} views={views} onOpenView={onOpenView} />);
  return { onOpenView };
}

beforeEach(() => {
  getOverview.mockReset();
  runDataCheck.mockReset();
  toastSuccess.mockReset();
});

afterEach(cleanup);

describe('D1 — Tinh trang he thong (design 10.2)', () => {
  it('headline incident 2, todos 5 → hai cau dung design', async () => {
    getOverview.mockResolvedValue(overview({ headline: { level: 'incident', incidents: 2, todos: 5 } }));
    renderView();
    expect(await screen.findByText('Có 2 sự cố cần xử lý ngay.')).toBeTruthy();
    expect(screen.getByText('5 việc cần xử lý.')).toBeTruthy();
  });

  it('Cập nhật lúc {giờ} duoc dien gio (placeholder co dau tieng Viet)', async () => {
    getOverview.mockResolvedValue(overview({ generatedAt: '2026-12-12T07:05:00Z' }));
    renderView();
    expect(await screen.findByText('Cập nhật lúc 14:05 12/12/2026')).toBeTruthy();
  });

  it('headline ok → Hệ thống đang chạy bình thường.', async () => {
    getOverview.mockResolvedValue(overview());
    renderView();
    expect(await screen.findByText('Hệ thống đang chạy bình thường.')).toBeTruthy();
  });

  it('todo can importEdit, nguoi xem khong co importEdit va khong co accountManage → hien chu, khong co nut', async () => {
    getOverview.mockResolvedValue(overview());
    renderView({ dataHealthView: true }, ['status']);
    expect(await screen.findByText('12 tờ khai chưa gán nhân viên')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Mở danh sách tờ khai' })).toBeNull();
  });

  it('nguoi xem co quyen → nut la link dung href', async () => {
    getOverview.mockResolvedValue(overview());
    renderView({ dataHealthView: true, importEdit: true }, ['status']);
    const link = await screen.findByRole('link', { name: 'Mở danh sách tờ khai' });
    expect(link.getAttribute('href')).toBe('?tab=import&importTab=list&range=all&flags=noStaff');
  });

  it("degraded ['counts'] → cac dong Kho dữ liệu cua counts hien partRow", async () => {
    getOverview.mockResolvedValue(overview({ degraded: ['counts'], counts: null }));
    renderView();
    const section = await screen.findByRole('region', { name: 'Kho dữ liệu' });
    expect(within(section).getAllByText('Không đọc được phần này. Bấm Tải lại.').length).toBeGreaterThanOrEqual(2);
    expect(within(section).getByText('Bình thường, trả lời trong 6 mili giây')).toBeTruthy();
  });

  it('request overview loi → cau loi 10.1 + nut Tải lại goi lai', async () => {
    getOverview.mockRejectedValueOnce(new Error('mang')).mockResolvedValueOnce(overview());
    renderView();
    expect(await screen.findByText('Không tải được dữ liệu. Kiểm tra mạng rồi bấm Tải lại.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(await screen.findByText('Hệ thống đang chạy bình thường.')).toBeTruthy();
    expect(getOverview).toHaveBeenCalledTimes(2);
  });

  it('nguoi xem khong co accountManage → khong co muc Thông tin kỹ thuật', async () => {
    getOverview.mockResolvedValue(overview());
    renderView({ dataHealthView: true }, ['status']);
    await screen.findByText('Hệ thống đang chạy bình thường.');
    expect(screen.queryByText('Thông tin kỹ thuật (cho người cài đặt)')).toBeNull();
  });

  it('co accountManage → co muc Thông tin kỹ thuật voi phien ban cau truc', async () => {
    getOverview.mockResolvedValue(overview());
    renderView();
    expect(await screen.findByText('Thông tin kỹ thuật (cho người cài đặt)')).toBeTruthy();
    expect(screen.getByText('Phiên bản cấu trúc dữ liệu')).toBeTruthy();
  });

  it('mount → dung mot lan goi adminApi.getOverview', async () => {
    getOverview.mockResolvedValue(overview());
    renderView();
    await screen.findByText('Hệ thống đang chạy bình thường.');
    expect(getOverview).toHaveBeenCalledTimes(1);
  });

  it('dai so: Đồng bộ ECUS, Thao tác hôm nay của 4 người, Tờ khai đang lưu 1.237', async () => {
    getOverview.mockResolvedValue(overview());
    renderView();
    const strip = await screen.findByTestId('admin-status-strip');
    expect(within(strip).getByText('Bình thường')).toBeTruthy();
    expect(within(strip).getByText('Thao tác hôm nay của 4 người')).toBeTruthy();
    expect(within(strip).getByText('1.237')).toBeTruthy();
  });

  it('Kiểm tra lại dữ liệu → Đang kiểm tra…, xong thi toast va tai lai', async () => {
    getOverview.mockResolvedValue(overview());
    let finish;
    runDataCheck.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderView();
    await userEvent.click(await screen.findByRole('button', { name: 'Kiểm tra lại dữ liệu' }));
    expect(screen.getByRole('button', { name: 'Đang kiểm tra…' })).toBeTruthy();
    finish({ ok: true });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Đã kiểm tra xong dữ liệu.', { prefix: false }));
    await waitFor(() => expect(getOverview).toHaveBeenCalledTimes(2));
  });
});
