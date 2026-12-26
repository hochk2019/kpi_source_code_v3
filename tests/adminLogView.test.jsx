import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

// admin-area-upgrade D2 (design 6.3, 10.3): muc Nhat ky — bang hop nhat, bo loc ghi URL,
// tai them theo cursor, panel chi tiet theo `event` tren URL. Mock dung ranh gioi mang: adminApi.
const { getLog, getLogDetail, downloadLogCsv } = vi.hoisted(() => ({
  getLog: vi.fn(),
  getLogDetail: vi.fn(),
  downloadLogCsv: vi.fn(),
}));

vi.mock('../src/components/admin/adminApi.js', () => ({
  adminApi: { getLog, getLogDetail, downloadLogCsv },
}));

import AdminLogView from '@/components/admin/log/AdminLogView.jsx';

const user = { username: 'u1', name: 'Người dùng', role: 'staff', permissions: { auditView: true } };

function logItem(over = {}) {
  return {
    id: 'sys:1',
    at: '2026-12-15T02:00:00Z',
    actor: 'lan',
    actorName: 'Lan',
    area: 'backup',
    areaLabel: 'Sao lưu',
    summary: 'Sao lưu thủ công xong, 990 KB',
    subject: null,
    ...over,
  };
}

function page(items, nextBefore = null) {
  return { ok: true, items, nextBefore };
}

function renderView() {
  render(<AdminLogView currentUser={user} views={['status', 'log']} onOpenView={vi.fn()} />);
}

function param(key) {
  return new URLSearchParams(window.location.search).get(key);
}

beforeEach(() => {
  getLog.mockReset();
  getLogDetail.mockReset();
  downloadLogCsv.mockReset();
  downloadLogCsv.mockResolvedValue(undefined);
  window.history.replaceState(null, '', '/?tab=admin&view=log');
});

afterEach(cleanup);

describe('D2 — bo loc ghi URL va mot refetch theo sau (design 2.4, 10.3)', () => {
  it('go chu vao o tim kiem: sau cho 300 ms URL co q va dung mot refetch', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    renderView();
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(1));
    expect(getLog.mock.calls[0][0].q).toBeUndefined();

    fireEvent.change(screen.getByLabelText('Tìm số tờ khai, MST, tên người, việc đã làm…'), { target: { value: '3092' } });
    await waitFor(() => expect(param('q')).toBe('3092'), { timeout: 1500 });
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(2));
    expect(getLog.mock.calls[1][0].q).toBe('3092');
  });

  it('chon khu vuc: URL co area va refetch voi area do', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    renderView();
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText('Khu vực'), { target: { value: 'export' } });
    await waitFor(() => expect(param('area')).toBe('export'));
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(2));
    expect(getLog.mock.calls[1][0].area).toBe('export');
  });

  it('chon nguoi: URL co actor va refetch voi actor do', async () => {
    getLog.mockResolvedValue(
      page([logItem(), logItem({ id: 'sys:2', actor: 'thang.vd', actorName: 'Thắng', summary: 'Tải bản sao lưu 09:16 15/12/2026' })]),
    );
    renderView();
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(1));
    await screen.findByText('Tải bản sao lưu 09:16 15/12/2026');

    fireEvent.change(screen.getByLabelText('Người thực hiện'), { target: { value: 'thang.vd' } });
    await waitFor(() => expect(param('actor')).toBe('thang.vd'));
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(2));
    expect(getLog.mock.calls[1][0].actor).toBe('thang.vd');
  });

  it('chon khoang thoi gian: URL co range va refetch voi from/to tuong ung', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    renderView();
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText('Khoảng thời gian'), { target: { value: 'today' } });
    await waitFor(() => expect(param('range')).toBe('today'));
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(2));
    const args = getLog.mock.calls[1][0];
    expect(args.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(args.from).toBe(args.to);
  });

  it('chon khoang ngay tuy chon: hien hai o ngay, ghi from/to vao URL', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    renderView();
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText('Khoảng thời gian'), { target: { value: 'custom' } });
    await waitFor(() => expect(param('range')).toBe('custom'));
    const from = await screen.findByLabelText('Từ ngày');
    fireEvent.change(from, { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-10' } });
    await waitFor(() => expect(param('from')).toBe('2026-12-01'));
    expect(param('to')).toBe('2026-12-10');
    // Moi thay doi bo loc (range, from, to) la mot commit rieng, moi commit mot refetch: 1 + 3 = 4.
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(4));
    const lastArgs = getLog.mock.calls[3][0];
    expect(lastArgs.from).toBe('2026-12-01');
    expect(lastArgs.to).toBe('2026-12-10');
  });
});

describe('D2 — tai them va xoa bo loc', () => {
  it('đổi bộ lọc phải bỏ con trỏ cũ và không trộn trang cũ nếu lần tải mới lỗi', async () => {
    let fail;
    getLog.mockResolvedValueOnce(page([logItem()], 'cursor-old'))
      .mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    renderView();
    await screen.findByRole('button', { name: 'Tải thêm' });
    fireEvent.change(screen.getByLabelText('Khu vực'), { target: { value: 'export' } });
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('button', { name: 'Tải thêm' })).toBeNull();
    expect(screen.queryByText(logItem().summary)).toBeNull();
    fail(new Error('offline'));
    await waitFor(() => expect(screen.queryByText('Đang tải…')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Tải thêm' })).toBeNull();
  });

  it('nội dung nhật ký có nút mở chi tiết bằng bàn phím', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    getLogDetail.mockResolvedValue({ ok: true, item: { ...logItem(), changes: [], facts: [] } });
    renderView();
    const trigger = await screen.findByRole('button', { name: logItem().summary });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    await waitFor(() => expect(getLogDetail).toHaveBeenCalledWith('sys:1'));
  });

  it('Tai them gui before = nextBefore va noi them dong vao cuoi bang', async () => {
    getLog
      .mockResolvedValueOnce(page([logItem()], '2026-12-15T02:00:00Z|sys:1'))
      .mockResolvedValueOnce(page([logItem({ id: 'sys:9', summary: 'Đổi lịch sao lưu' })]));
    renderView();
    expect(await screen.findByText('Sao lưu thủ công xong, 990 KB')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Tải thêm' }));
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(2));
    expect(getLog.mock.calls[1][0].before).toBe('2026-12-15T02:00:00Z|sys:1');
    expect(await screen.findByText('Đổi lịch sao lưu')).toBeTruthy();
    expect(screen.getByText('Sao lưu thủ công xong, 990 KB')).toBeTruthy();
  });

  it('nextBefore null thi khong co nut Tai them', async () => {
    getLog.mockResolvedValue(page([logItem()], null));
    renderView();
    expect(await screen.findByText('Sao lưu thủ công xong, 990 KB')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tải thêm' })).toBeNull();
  });

  it('Xoa bo loc chi hien khi co bo loc; bam thi xoa het va an di', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    renderView();
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: 'Xóa bộ lọc' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Khu vực'), { target: { value: 'export' } });
    expect(await screen.findByRole('button', { name: 'Xóa bộ lọc' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    await waitFor(() => expect(param('area')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Xóa bộ lọc' })).toBeNull();
  });
});

describe('D2 — bang va panel chi tiet (design 10.3)', () => {
  it('dong trong: hien cau trong nguyen van', async () => {
    getLog.mockResolvedValue(page([]));
    renderView();
    expect(await screen.findByText('Không có dòng nào khớp bộ lọc.')).toBeTruthy();
  });

  it('footer dem so dong dang hien, nguyen van design', async () => {
    getLog.mockResolvedValue(page([logItem(), logItem({ id: 'sys:2' })]));
    renderView();
    expect(
      await screen.findByText('Đang hiện 2 dòng mới nhất khớp bộ lọc. Nhật ký do máy chủ ghi, không ai sửa hay xóa được.'),
    ).toBeTruthy();
  });

  it('link doi tuong la the <a href> that', async () => {
    getLog.mockResolvedValue(
      page([logItem({ subject: { label: 'Tờ khai 3092', href: '?tab=import&importTab=list&q=3092' } })]),
    );
    renderView();
    const link = await screen.findByRole('link', { name: 'Tờ khai 3092' });
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe('?tab=import&importTab=list&q=3092');
  });

  it('bam dong: URL co event=<id> va panel mo voi request chi tiet', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    getLogDetail.mockResolvedValue({
      ok: true,
      item: { ...logItem(), changes: [], facts: [] },
    });
    renderView();
    fireEvent.click(await screen.findByText('Sao lưu thủ công xong, 990 KB'));
    await waitFor(() => expect(param('event')).toBe('sys:1'));
    await waitFor(() => expect(getLogDetail).toHaveBeenCalledWith('sys:1'));
  });

  it('chi tiet khong co thay doi: hien "Không có chi tiết thay đổi."', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    getLogDetail.mockResolvedValue({
      ok: true,
      item: { ...logItem(), changes: [], facts: [] },
    });
    window.history.replaceState(null, '', '/?tab=admin&view=log&event=sys:1');
    renderView();
    expect(await screen.findByText('Không có chi tiết thay đổi.')).toBeTruthy();
  });

  it('chi tiet co thay doi: bang Muc/Truoc/Sau va tieu de la nhan khu vuc', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    getLogDetail.mockResolvedValue({
      ok: true,
      item: {
        ...logItem(),
        areaLabel: 'Tờ khai',
        changes: [{ label: 'Nhân viên', before: 'Trống', after: 'Đỗ Thị Lan' }],
        facts: [{ label: 'Lý do', value: 'Nhập thiếu' }],
      },
    });
    window.history.replaceState(null, '', '/?tab=admin&view=log&event=sys:1');
    renderView();
    const panel = await screen.findByRole('dialog');
    expect(within(panel).getByText('Tờ khai')).toBeTruthy();
    expect(within(panel).getByText('Chi tiết thay đổi')).toBeTruthy();
    expect(within(panel).getByText('Mục')).toBeTruthy();
    expect(within(panel).getByText('Trước')).toBeTruthy();
    expect(within(panel).getByText('Sau')).toBeTruthy();
    expect(within(panel).getByText('Đỗ Thị Lan')).toBeTruthy();
    expect(within(panel).getByText('Nhập thiếu')).toBeTruthy();
  });

  it('nut Mo {doi tuong} la link that toi href cua subject', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    getLogDetail.mockResolvedValue({
      ok: true,
      item: {
        ...logItem(),
        subject: { label: 'tờ khai', href: '?tab=import&importTab=list&q=3092' },
        changes: [],
        facts: [],
      },
    });
    window.history.replaceState(null, '', '/?tab=admin&view=log&event=sys:1');
    renderView();
    const link = await screen.findByRole('link', { name: 'Mở tờ khai' });
    expect(link.getAttribute('href')).toBe('?tab=import&importTab=list&q=3092');
  });

  it('Xem moi viec cua {nguoi}: dat actor vao URL va dong panel', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    getLogDetail.mockResolvedValue({
      ok: true,
      item: { ...logItem(), changes: [], facts: [] },
    });
    window.history.replaceState(null, '', '/?tab=admin&view=log&event=sys:1');
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: 'Xem mọi việc của Lan' }));
    await waitFor(() => expect(param('actor')).toBe('lan'));
    expect(param('event')).toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('D2 — deep link va CSV', () => {
  it('?tab=admin&view=log&area=export chon san "Xuất báo cáo" va request voi area do', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    window.history.replaceState(null, '', '/?tab=admin&view=log&area=export');
    renderView();
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(1));
    expect(getLog.mock.calls[0][0].area).toBe('export');
    expect(screen.getByLabelText('Khu vực').value).toBe('export');
  });

  it('Tai CSV goi download voi bo loc hien tai', async () => {
    getLog.mockResolvedValue(page([logItem()]));
    window.history.replaceState(null, '', '/?tab=admin&view=log&area=export&q=3092');
    renderView();
    await waitFor(() => expect(getLog).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Tải CSV' }));
    await waitFor(() => expect(downloadLogCsv).toHaveBeenCalledTimes(1));
    expect(downloadLogCsv.mock.calls[0][0].area).toBe('export');
    expect(downloadLogCsv.mock.calls[0][0].q).toBe('3092');
  });
});

// G2 (kpi-ui-craft 3 mat do bang 36-40px): cot ngan (tieu de, nguoi thuc hien, khu vuc,
// doi tuong) khong xuong dong — chi cot "Viec da lam" duoc xuong dong.
describe('G2 — mat do bang Nhat ky', () => {
  it('tieu de cot va cac cot ngan khong xuong dong', async () => {
    getLog.mockResolvedValue(
      page([logItem({ actorName: 'Quản trị viên', areaLabel: 'Tài khoản', subject: { label: 'Tài khoản accept-g1-nv', href: '?tab=admin&view=accounts&account=x' } })]),
    );
    renderView();
    const actor = await screen.findByText('Quản trị viên', { selector: 'td' });
    for (const head of ['Thời gian', 'Người thực hiện', 'Khu vực', 'Đối tượng']) {
      expect(screen.getByRole('columnheader', { name: head }).className).toMatch(/whitespace-nowrap/);
    }
    expect(actor.closest('td').className).toMatch(/whitespace-nowrap/);
    expect(screen.getByText('Tài khoản', { selector: 'td' }).className).toMatch(/whitespace-nowrap/);
    expect(screen.getByRole('link', { name: 'Tài khoản accept-g1-nv' }).closest('td').className).toMatch(/whitespace-nowrap/);
  });
});
