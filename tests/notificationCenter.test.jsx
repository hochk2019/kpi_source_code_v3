import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { fetchNotificationHistory, inboxState, syncInboxState, unknownState, unknownArgs, authState } = vi.hoisted(() => ({
  fetchNotificationHistory: vi.fn(),
  inboxState: { value: { pending: [], rejected: [], count: 0 } },
  syncInboxState: { value: { items: [], count: 0, ack: vi.fn() } },
  unknownState: { value: { items: [], total: 0 } },
  unknownArgs: { value: undefined },
  authState: { value: null },
}));

let streamHandler = () => {};

vi.mock('@/lib/notificationClient.js', () => ({
  fetchNotificationHistory,
  subscribeNotificationStream: (handler) => {
    streamHandler = handler;
    return () => {
      streamHandler = () => {};
    };
  },
}));

vi.mock('@/components/point-slips/usePointSlipInbox.js', () => ({
  usePointSlipInbox: () => inboxState.value,
}));

vi.mock('@/components/declarations/useSyncInbox.js', () => ({
  useSyncInbox: () => syncInboxState.value,
}));

vi.mock('@/lib/useUnknownTypeCodes.js', () => ({
  useUnknownTypeCodes: (args) => {
    unknownArgs.value = args;
    return unknownState.value;
  },
}));

vi.mock('@/auth/localAuth.js', async (importActual) => ({
  ...(await importActual()),
  getAuth: () => authState.value,
}));

vi.mock('@/lib/commandBus.js', () => ({
  subscribeCommand: () => () => {},
}));

import NotificationCenter from '@/components/NotificationCenter.tsx';

function getUnreadBadge() {
  return document.querySelector('button[aria-label="Thông báo hệ thống"] span.bg-red-500');
}

describe('NotificationCenter', () => {
  beforeEach(() => {
    streamHandler = () => {};
    inboxState.value = { pending: [], rejected: [], count: 0 };
    syncInboxState.value = { items: [], count: 0, ack: vi.fn() };
    unknownState.value = { items: [], total: 0 };
    unknownArgs.value = undefined;
    authState.value = null;
    fetchNotificationHistory.mockReset();
    fetchNotificationHistory.mockResolvedValue([
      {
        id: 'history-1',
        type: 'sync',
        title: 'Lịch sử gần nhất',
        message: 'Đã đồng bộ thành công',
        severity: 'success',
        createdAt: '2026-03-30T09:00:00.000Z',
      },
    ]);
  });

  afterEach(() => {
    cleanup();
  });

  it('giữ unread badge cho tới khi người dùng đánh dấu tất cả đã đọc', async () => {
    const user = userEvent.setup();

    render(<NotificationCenter />);

    await waitFor(() => {
      expect(fetchNotificationHistory).toHaveBeenCalledWith(20);
    });

    streamHandler({
      id: 'stream-1',
      type: 'alert',
      title: 'Cảnh báo mới',
      message: 'Có lỗi đồng bộ cần kiểm tra',
      severity: 'warning',
      createdAt: '2026-03-30T10:00:00.000Z',
    });

    await waitFor(() => {
      expect(getUnreadBadge()).not.toBeNull();
      expect(getUnreadBadge()).toHaveTextContent('1');
    });

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));

    const dialogButton = screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' });
    expect(dialogButton).toBeEnabled();
    expect(screen.getByText('Cảnh báo mới')).toBeInTheDocument();
    expect(screen.getByText('Mới')).toBeInTheDocument();
    expect(getUnreadBadge()).not.toBeNull();

    await user.click(dialogButton);

    await waitFor(() => {
      expect(screen.queryByText('Mới')).not.toBeInTheDocument();
      expect(getUnreadBadge()).toBeNull();
      expect(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' })).toBeDisabled();
    });
  });

  it('vẫn nhóm lịch sử theo ngày và không hiện bulk action khả dụng khi không có unread', async () => {
    const user = userEvent.setup();

    render(<NotificationCenter />);

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));

    expect(await screen.findByText('Lịch sử gần nhất')).toBeInTheDocument();
    expect(screen.getByText('30/3/2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' })).toBeDisabled();
    expect(within(screen.getByRole('button', { name: 'Thông báo hệ thống' })).queryByText('1')).toBeNull();
  });
});

describe('NotificationCenter — block Điểm cộng trừ (design 5.9, copy 6.8)', () => {
  beforeEach(() => {
    streamHandler = () => {};
    inboxState.value = { pending: [], rejected: [], count: 0 };
    syncInboxState.value = { items: [], count: 0, ack: vi.fn() };
    unknownState.value = { items: [], total: 0 };
    unknownArgs.value = undefined;
    authState.value = null;
    fetchNotificationHistory.mockReset();
    fetchNotificationHistory.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  const pendingSlip = (over = {}) => ({
    id: 'slip-p1',
    month: '2026-11',
    staffName: 'Trần Văn Minh',
    fullLabel: 'Hỗ trợ (thông quan luồng xanh)',
    totalPoints: 2,
    createdBy: 'lan',
    createdAt: '2026-11-10T08:00:00.000Z',
    ...over,
  });
  const rejectedSlip = (over = {}) => ({
    id: 'slip-r1',
    month: '2026-11',
    fullLabel: 'Huỷ tờ khai — Do lỗi nhân viên',
    totalPoints: -1.5,
    reason: 'thiếu số tờ khai',
    rejectedBy: 'admin',
    rejectedAt: '2026-11-12T09:00:00.000Z',
    ...over,
  });

  it('badge cộng thêm count của inbox điểm cộng trừ', async () => {
    inboxState.value = { pending: [pendingSlip()], rejected: [rejectedSlip()], count: 2 };
    render(<NotificationCenter />);

    await waitFor(() => expect(fetchNotificationHistory).toHaveBeenCalledWith(20));

    streamHandler({
      id: 'stream-1',
      type: 'alert',
      severity: 'warning',
      createdAt: '2026-03-30T10:00:00.000Z',
    });

    await waitFor(() => {
      expect(getUnreadBadge()).not.toBeNull();
      expect(getUnreadBadge()).toHaveTextContent('3');
    });
  });

  it('hiện count của inbox trên badge kể cả khi không có sự kiện chưa đọc', async () => {
    inboxState.value = { pending: [pendingSlip()], rejected: [], count: 1 };
    render(<NotificationCenter />);

    await waitFor(() => {
      expect(getUnreadBadge()).not.toBeNull();
      expect(getUnreadBadge()).toHaveTextContent('1');
    });
  });

  it('block liệt kê phiếu chờ duyệt với câu copy và link Mở phiếu đúng href', async () => {
    const user = userEvent.setup();
    inboxState.value = { pending: [pendingSlip()], rejected: [], count: 1 };
    render(<NotificationCenter />);

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));

    expect(await screen.findByText('Điểm cộng trừ')).toBeInTheDocument();
    expect(
      screen.getByText('lan gửi phiếu Hỗ trợ (thông quan luồng xanh) cho Trần Văn Minh (+2,0 điểm), chờ bạn duyệt.'),
    ).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Mở phiếu' });
    expect(link.getAttribute('href')).toBe('?tab=adjustments&month=2026-11&slip=slip-p1');
  });

  it('block liệt kê phiếu của mình bị từ chối kèm lý do', async () => {
    const user = userEvent.setup();
    inboxState.value = { pending: [], rejected: [rejectedSlip()], count: 1 };
    render(<NotificationCenter />);

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));

    expect(
      await screen.findByText('Phiếu Huỷ tờ khai — Do lỗi nhân viên của bạn bị từ chối: thiếu số tờ khai'),
    ).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Mở phiếu' });
    expect(link.getAttribute('href')).toBe('?tab=adjustments&month=2026-11&slip=slip-r1');
  });

  it('không có phiếu (count 0): không hiện block', async () => {
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));
    expect(await screen.findByRole('button', { name: 'Đánh dấu tất cả đã đọc' })).toBeInTheDocument();
    expect(screen.queryByTestId('point-slips-bell-block')).toBeNull();
  });

  it('quá 5 dòng: hiện 5 dòng và link Xem tất cả n phiếu chờ duyệt', async () => {
    const user = userEvent.setup();
    const pending = Array.from({ length: 6 }, (_, index) =>
      pendingSlip({ id: `slip-p${index + 1}`, createdBy: `nguoi${index + 1}` }),
    );
    inboxState.value = { pending, rejected: [], count: 6 };
    render(<NotificationCenter />);

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));

    await screen.findByText('Điểm cộng trừ');
    expect(screen.getAllByRole('link', { name: 'Mở phiếu' })).toHaveLength(5);
    const seeAll = screen.getByRole('link', { name: 'Xem tất cả 6 phiếu chờ duyệt' });
    expect(seeAll.getAttribute('href')).toBe('?tab=adjustments&status=pending');
  });

  it('đúng 5 dòng thì không có link xem tất cả', async () => {
    const user = userEvent.setup();
    const pending = Array.from({ length: 5 }, (_, index) =>
      pendingSlip({ id: `slip-p${index + 1}`, createdBy: `nguoi${index + 1}` }),
    );
    inboxState.value = { pending, rejected: [], count: 5 };
    render(<NotificationCenter />);

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));

    await screen.findByText('Điểm cộng trừ');
    expect(screen.getAllByRole('link', { name: 'Mở phiếu' })).toHaveLength(5);
    expect(screen.queryByRole('link', { name: /Xem tất cả/ })).toBeNull();
  });

  it('sync inbox: count cộng vào badge kể cả khi không có sự kiện chưa đọc', async () => {
    syncInboxState.value = {
      items: [
        { kind: 'late_arrivals', text: 'Đã bổ sung 14 tờ khai về muộn: tháng 10/2026 (12 tờ).', at: '2026-12-06T10:30:00+07:00' },
        { kind: 'sync_failed', text: 'Đồng bộ ECUS lỗi 2 lần liên tiếp. Mất kết nối.', at: '2026-12-06T09:00:00+07:00' },
      ],
      count: 2,
      ack: vi.fn(),
    };
    render(<NotificationCenter />);

    await waitFor(() => {
      expect(getUnreadBadge()).not.toBeNull();
      expect(getUnreadBadge()).toHaveTextContent('2');
    });
  });

  it('block Đồng bộ tờ khai: text, link đúng href theo kind, Đã xem gọi ack đúng kind', async () => {
    const user = userEvent.setup();
    const ack = vi.fn();
    syncInboxState.value = {
      items: [
        { kind: 'late_arrivals', text: 'Đã bổ sung 14 tờ khai về muộn: tháng 10/2026 (12 tờ).', at: '2026-12-06T10:30:00+07:00' },
        { kind: 'sync_failed', text: 'Đồng bộ ECUS lỗi 2 lần liên tiếp. Mất kết nối.', at: '2026-12-06T09:00:00+07:00' },
      ],
      count: 2,
      ack,
    };
    render(<NotificationCenter />);

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));

    expect(await screen.findByText('Đồng bộ tờ khai')).toBeInTheDocument();
    expect(screen.getByText(/Đã bổ sung 14 tờ khai về muộn/)).toBeInTheDocument();
    expect(screen.getByText(/Đồng bộ ECUS lỗi 2 lần liên tiếp/)).toBeInTheDocument();

    const lateLink = screen.getByRole('link', { name: 'Xem tờ khai về muộn' });
    expect(lateLink.getAttribute('href')).toBe('?tab=import&importTab=list&range=all&flags=late');
    const settingsLink = screen.getByRole('link', { name: 'Mở Cấu hình nguồn' });
    expect(settingsLink.getAttribute('href')).toBe('?tab=import&importTab=settings');

    const ackButtons = screen.getAllByRole('button', { name: 'Đã xem' });
    expect(ackButtons).toHaveLength(2);
    await user.click(ackButtons[0]);
    expect(ack).toHaveBeenCalledWith('late_arrivals');
  });

  it('sync inbox count 0: không hiện block Đồng bộ tờ khai', async () => {
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));
    expect(await screen.findByRole('button', { name: 'Đánh dấu tất cả đã đọc' })).toBeInTheDocument();
    expect(screen.queryByTestId('sync-bell-block')).toBeNull();
  });

  // spec unknown-type-codes R4.4: block Quy tắc KPI trên chuông khi có mã loại hình chưa phân loại.
  it('block Quy tắc KPI: admin thấy dòng cảnh báo, link Thêm vào quy tắc và badge +1', async () => {
    authState.value = { username: 'admin', permissions: { rulesEdit: true } };
    unknownState.value = {
      items: [{ code: 'E54', count: 2, firstDate: '2026-12-09', lastDate: '2026-12-09' }],
      total: 2,
    };
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await waitFor(() => {
      expect(getUnreadBadge()).not.toBeNull();
      expect(getUnreadBadge()).toHaveTextContent('1');
    });

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));
    expect(await screen.findByText('Quy tắc KPI')).toBeInTheDocument();
    expect(screen.getByText(/2 tờ khai có loại hình chưa có trong quy tắc KPI: E54/)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Thêm vào quy tắc' });
    expect(link.getAttribute('href')).toBe('?tab=rules');
  });

  it('block Quy tắc KPI: nhiều mã thì mỗi mã kèm số tờ trong ngoặc', async () => {
    authState.value = { username: 'admin', permissions: { rulesEdit: true } };
    unknownState.value = {
      items: [
        { code: 'E54', count: 1 },
        { code: 'X99', count: 3 },
      ],
      total: 4,
    };
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));
    expect(await screen.findByText(/4 tờ khai có loại hình chưa có trong quy tắc KPI: E54 \(1\), X99 \(3\)/)).toBeInTheDocument();
  });

  it('không có mã chưa phân loại: không hiện block Quy tắc KPI, badge không tăng', async () => {
    authState.value = { username: 'admin', permissions: { rulesEdit: true } };
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(screen.getByRole('button', { name: 'Thông báo hệ thống' }));
    expect(await screen.findByRole('button', { name: 'Đánh dấu tất cả đã đọc' })).toBeInTheDocument();
    expect(screen.queryByTestId('rules-bell-block')).toBeNull();
    expect(getUnreadBadge()).toBeNull();
  });

  it('quản trị viên (rulesEdit/accountManage): hook bật; nhân viên thường và khách: hook tắt', async () => {
    authState.value = { username: 'admin', permissions: { rulesEdit: true } };
    const { unmount } = render(<NotificationCenter />);
    await waitFor(() => expect(unknownArgs.value).toEqual({ enabled: true }));
    unmount();

    unknownArgs.value = undefined;
    authState.value = { username: 'nqba', permissions: { rulesEdit: false, accountManage: false } };
    const second = render(<NotificationCenter />);
    await waitFor(() => expect(unknownArgs.value).toEqual({ enabled: false }));
    second.unmount();

    unknownArgs.value = undefined;
    authState.value = null;
    render(<NotificationCenter />);
    await waitFor(() => expect(unknownArgs.value).toEqual({ enabled: false }));
  });
});
