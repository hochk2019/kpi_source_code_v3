import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { fetchWithAuth, inboxState, syncInboxState, unknownState, unknownArgs, authState, adminInboxState } = vi.hoisted(() => ({
  fetchWithAuth: vi.fn(),
  inboxState: { value: { pending: [], rejected: [], count: 0 } },
  syncInboxState: { value: { items: [], count: 0, ack: vi.fn() } },
  unknownState: { value: { items: [], total: 0 } },
  unknownArgs: { value: undefined },
  authState: { value: null },
  adminInboxState: { value: { ok: true, items: [], count: 0 } },
}));

vi.mock('@/auth/localAuth.js', async (importActual) => ({
  ...(await importActual()),
  getAuth: () => authState.value,
  fetchWithAuth,
}));

vi.mock('@/components/point-slips/usePointSlipInbox.js', () => ({
  usePointSlipInbox: () => inboxState.value,
}));

vi.mock('@/components/declarations/useSyncInbox.js', async (importActual) => ({
  ...await importActual(),
  useSyncInbox: () => syncInboxState.value,
}));

vi.mock('@/lib/useUnknownTypeCodes.js', () => ({
  useUnknownTypeCodes: (args) => {
    unknownArgs.value = args;
    return unknownState.value;
  },
}));

vi.mock('@/lib/commandBus.js', () => ({
  subscribeCommand: () => () => {},
}));

import NotificationCenter from '@/components/NotificationCenter.tsx';

function jsonResponse(body, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

function inboxCalls() {
  return fetchWithAuth.mock.calls.filter(([url]) => String(url).includes('/api/v4/admin/inbox'));
}

function alertsCalls() {
  return fetchWithAuth.mock.calls.filter(([url]) => String(url).includes('/api/v4/alerts'));
}

function getBadge() {
  return document.querySelector('[data-testid="bell-badge"]');
}

function bellButton() {
  return screen.getByRole('button', { name: /Việc cần bạn xử lý/ });
}

const adminUser = { username: 'admin', permissions: { accountManage: true } };
const statusViewer = { username: 'lan', permissions: { dataHealthView: true } };
const plainUser = { username: 'nqba', permissions: {} };

describe('Chuông vận hành', () => {
  const actor = { ...adminUser, role: 'admin', permissions: { accountManage: true, aiUse: true, syncManage: true } };
  const warnings = [
    {id:'backup-stale',level:'error',title:'Sao lưu',detail:'Trễ',action:'Sao lưu',href:'/?tab=admin&view=backup'},
    {id:'sync-failing',level:'error',title:'ECUS',detail:'Lỗi',action:'Đồng bộ',href:'/?tab=import'},
    {id:'payers',level:'warning',title:'Bên thuê',detail:'3 tờ chờ',action:'Mở bên thuê',href:'/?tab=import&payers=1'},
    {id:'reports',level:'ok',title:'Gửi báo cáo',detail:'Đã gửi'},
  ];
  it('tự tải, đếm theo nhóm, gộp với quản trị và đồng bộ, tự mất khi hết việc', async () => {
    const user = userEvent.setup();
    authState.value = actor;
    let items = warnings;
    adminInboxState.value = {count:2,items:[{id:'backup-stale',text:'Sao lưu quá hạn'},{id:'sync-failing',text:'ECUS lỗi'}]};
    syncInboxState.value = {count:1,items:[{kind:'sync_failed',text:'Đồng bộ đã lỗi'}],ack:vi.fn()};
    fetchWithAuth.mockImplementation(async (url) => jsonResponse(String(url).endsWith('/ai/operations') ?
      {ok:true,data:{items,checkedAt:new Date().toISOString()}} :
      String(url).endsWith('/admin/inbox') ? adminInboxState.value : {ok:true,count:0,items:[]}));
    render(<NotificationCenter />);
    await waitFor(()=>expect(fetchWithAuth.mock.calls.some(([url])=>String(url).endsWith('/ai/operations'))).toBe(true));
    await user.click(bellButton());
    expect((await screen.findByRole('link',{name:'Mở bên thuê'})).getAttribute('href')).toContain('payers=1');
    expect(getBadge().textContent).toBe('3');
    expect(screen.queryByText('ECUS lỗi')).toBeNull();
    expect(screen.queryByText('Đã gửi')).toBeNull();
    items = [];
    await user.click(bellButton());
    await user.click(bellButton());
    await waitFor(()=>expect(screen.queryByText('Mở bên thuê')).toBeNull());
    expect(getBadge().textContent).toBe('2');
  });
  it('không gọi nguồn vận hành khi xem thay hoặc là nhân viên', async () => {
    authState.value = {...actor,viewAs:'member'};
    const view = render(<NotificationCenter />);
    authState.value = {...actor,role:'staff'};
    view.rerender(<NotificationCenter />);
    await userEvent.setup().click(bellButton());
    expect(fetchWithAuth.mock.calls.some(([url])=>String(url).endsWith('/ai/operations'))).toBe(false);
  });
  it('không báo lại lỗi ECUS đã xem bằng bản sao từ quản trị, ẩn cảnh báo sao lưu đã hết', async () => {
    authState.value = actor;
    adminInboxState.value = {count:2,items:[{id:'sync-failing',text:'ECUS lỗi'},{id:'backup-stale',text:'Quá hạn'}]};
    fetchWithAuth.mockImplementation(async url => jsonResponse(String(url).endsWith('/ai/operations')
      ? {ok:true,data:{items:[{id:'backup',level:'ok'},warnings[1]]}}
      : String(url).endsWith('/admin/inbox') ? adminInboxState.value : {ok:true,count:0,items:[]}));
    const user = userEvent.setup();
    render(<NotificationCenter />);
    await user.click(bellButton());
    await waitFor(()=>expect(inboxCalls().length).toBeGreaterThan(1));
    expect(screen.queryByText('ECUS lỗi')).toBeNull();
    expect(screen.queryByText('Quá hạn')).toBeNull();
    expect(getBadge()).toBeNull();
  });
  it('đọc lại khi đồng bộ xong trong lúc chuông vẫn chờ phản hồi cũ', async () => {
    let release;
    const first = new Promise(resolve => {release=resolve;});
    authState.value = actor;
    let count=0;
    fetchWithAuth.mockImplementation(async url => {
      if (!String(url).endsWith('/ai/operations')) return jsonResponse({ok:true,items:[],count:0});
      const old = ++count === 1;
      if (old) await first;
      return jsonResponse({ok:true,data:{items:old?[]:[warnings[2]]}});
    });
    render(<NotificationCenter />);
    await waitFor(()=>expect(count).toBe(1));
    window.dispatchEvent(new Event('kpi:declarations-sync-changed'));
    release();
    await waitFor(()=>expect(count).toBe(2));
    await waitFor(()=>expect(getBadge()?.textContent).toBe('1'));
  });
  it('hết lượt đồng bộ thì cập nhật, bỏ kết quả trả muộn khi đổi người xem', async () => {
    authState.value = actor;
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    let count = 0;
    fetchWithAuth.mockImplementation(async url => {
      if (!String(url).endsWith('/ai/operations')) return jsonResponse({ok:true,items:[],count:0});
      count++;
      if (count === 2) await pending;
      return jsonResponse({ok:true,data:{items:[warnings[2]]}});
    });
    const view = render(<NotificationCenter />);
    await waitFor(()=>expect(getBadge()?.textContent).toBe('1'));
    window.dispatchEvent(new Event('kpi:declarations-sync-changed'));
    await waitFor(()=>expect(count).toBe(2));
    authState.value = plainUser;
    view.rerender(<NotificationCenter />);
    release();
    await userEvent.setup().click(bellButton());
    expect(getBadge()).toBeNull();
    expect(screen.queryByText('Mở bên thuê')).toBeNull();
  });
});

beforeEach(() => {
  inboxState.value = { pending: [], rejected: [], count: 0 };
  syncInboxState.value = { items: [], count: 0, ack: vi.fn() };
  unknownState.value = { items: [], total: 0 };
  unknownArgs.value = undefined;
  authState.value = null;
  adminInboxState.value = { ok: true, items: [], count: 0 };
  fetchWithAuth.mockReset();
  fetchWithAuth.mockImplementation(async (url) => {
    if (String(url).includes('/api/v4/admin/inbox')) {
      return jsonResponse(adminInboxState.value);
    }
    return jsonResponse({ ok: true });
  });
});

afterEach(() => {
  cleanup();
});

describe('NotificationCenter — không còn live events (design 11.1)', () => {
  it('không có request nào tới /api/v4/alerts khi mount, khi mở chuông hay khi shell render lại', async () => {
    authState.value = adminUser;
    const user = userEvent.setup();
    const { rerender } = render(<NotificationCenter />);

    await waitFor(() => expect(inboxCalls()).toHaveLength(1));
    expect(alertsCalls()).toHaveLength(0);

    await user.click(bellButton());
    await waitFor(() => expect(inboxCalls()).toHaveLength(2));
    expect(alertsCalls()).toHaveLength(0);

    // Shell render lại khi đổi tab: component không remount, không request mới.
    rerender(<NotificationCenter />);
    rerender(<NotificationCenter />);
    expect(alertsCalls()).toHaveLength(0);
    expect(inboxCalls()).toHaveLength(2);
  });
});

describe('NotificationCenter — admin inbox (design 5.5)', () => {
  it('quyền sửa MST thấy liên kết kiểm tra MST dịch vụ khi mở chuông', async () => {
    authState.value = { username: 'staff', permissions: { mstEdit: true } };
    const href = '?section=operations&tab=mst-hq&mstTab=mst&state=review';
    adminInboxState.value = { ok: true, count: 1, items: [
      { id: 'mst-service-review', text: '1 MST chỉ làm dịch vụ có tờ khai', action: { href, label: 'Kiểm tra vai trò' } },
    ] };
    render(<NotificationCenter />);
    await userEvent.setup().click(bellButton());
    expect(await screen.findByRole('link', { name: 'Kiểm tra vai trò' })).toHaveAttribute('href', href);
  });

  it('user không có admin views nào không bao giờ gọi /api/v4/admin/inbox', async () => {
    authState.value = { username: 'nqba', permissions: { rulesEdit: true } };
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(bellButton());
    await screen.findByText('Việc cần bạn xử lý', { selector: 'span' });
    expect(inboxCalls()).toHaveLength(0);

    cleanup();
    authState.value = plainUser;
    render(<NotificationCenter />);
    await user.click(bellButton());
    await waitFor(() => expect(screen.getByText(/Chuông chỉ hiện việc thuộc quyền của bạn/)).toBeInTheDocument());
    expect(inboxCalls()).toHaveLength(0);
  });

  it('holder gọi inbox đúng 1 lần khi mount và thêm 1 lần mỗi lần mở chuông', async () => {
    authState.value = adminUser;
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await waitFor(() => expect(inboxCalls()).toHaveLength(1));

    await user.click(bellButton());
    await waitFor(() => expect(inboxCalls()).toHaveLength(2));

    // Đóng rồi mở lại: thêm đúng 1 request.
    await user.click(bellButton());
    await user.click(bellButton());
    await waitFor(() => expect(inboxCalls()).toHaveLength(3));
  });

  it('badge cộng dồn slips + sync + unknown codes + admin items', async () => {
    authState.value = adminUser;
    adminInboxState.value = {
      ok: true,
      items: [{ id: 'backup-stale', level: 'incident', text: '3 ngày chưa sao lưu được dữ liệu', action: null }],
      count: 1,
    };
    inboxState.value = { pending: [{ id: 's1', month: '2026-11', staffName: 'A', fullLabel: 'L', totalPoints: 1, createdBy: 'x', createdAt: '' }], rejected: [], count: 1 };
    syncInboxState.value = { items: [{ kind: 'sync_failed', text: 'Lỗi', at: '' }], count: 1, ack: vi.fn() };
    unknownState.value = { items: [{ code: 'E54', count: 1 }], total: 1 };
    authState.value = { username: 'admin', role: 'admin', permissions: { accountManage: true, rulesEdit: true } };

    render(<NotificationCenter />);

    await waitFor(() => {
      expect(getBadge()).not.toBeNull();
      expect(getBadge()).toHaveTextContent('4');
    });
    expect(bellButton()).toHaveAttribute('aria-label', 'Việc cần bạn xử lý, 4 mục');
  });

  it('admin incident row hiển thị text và action dạng link', async () => {
    authState.value = adminUser;
    adminInboxState.value = {
      ok: true,
      items: [
        {
          id: 'backup-stale',
          level: 'incident',
          text: '3 ngày chưa sao lưu được dữ liệu',
          action: { label: 'Mở mục Sao lưu', href: '?tab=admin&view=backup', requires: ['dataHealthManage'] },
        },
      ],
      count: 1,
    };
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(bellButton());

    expect(await screen.findByText('3 ngày chưa sao lưu được dữ liệu')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Mở mục Sao lưu' });
    expect(link.getAttribute('href')).toBe('?tab=admin&view=backup');
  });

  it('lỗi inbox bị nuốt: chuông vẫn mở bình thường, admin không cộng vào badge', async () => {
    authState.value = adminUser;
    fetchWithAuth.mockImplementation(async () => {
      throw new Error('network down');
    });
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await waitFor(() => expect(inboxCalls()).toHaveLength(1));
    await user.click(bellButton());
    expect(await screen.findByText(/Không có việc nào đang chờ bạn/)).toBeInTheDocument();
    expect(getBadge()).toBeNull();
  });
});

describe('NotificationCenter — footer và trạng thái trống (copy 10.7)', () => {
  it('user mở được status thấy footer link Xem tình trạng hệ thống', async () => {
    authState.value = statusViewer;
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(bellButton());

    const link = await screen.findByRole('link', { name: 'Xem tình trạng hệ thống' });
    expect(link.getAttribute('href')).toBe('?tab=admin&view=status');
    expect(screen.queryByText(/Chuông chỉ hiện việc thuộc quyền của bạn/)).toBeNull();
  });

  it('user không mở được status thấy dòng Chuông chỉ hiện việc thuộc quyền của bạn và không có link', async () => {
    authState.value = { username: 'nqba', permissions: { rulesEdit: true } };
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(bellButton());

    expect(await screen.findByText('Chuông chỉ hiện việc thuộc quyền của bạn.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Xem tình trạng hệ thống' })).toBeNull();
  });

  it('mọi inbox đều trống: hiện câu Không có việc nào đang chờ bạn', async () => {
    authState.value = plainUser;
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(bellButton());

    expect(await screen.findByText('Không có việc nào đang chờ bạn.')).toBeInTheDocument();
  });

  it('tiêu đề panel là Việc cần bạn xử lý và không còn nút đánh dấu đã đọc', async () => {
    authState.value = plainUser;
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(bellButton());

    expect(await screen.findByText('Việc cần bạn xử lý', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đánh dấu/ })).toBeNull();
  });

  // G2 (kpi-ui-craft 8): khung noi phai dong bang Escape va tra focus ve nut; nut bao trang thai.
  it('Escape dong khung chuong va tra focus ve nut chuong; aria-expanded theo trang thai', async () => {
    authState.value = plainUser;
    const user = userEvent.setup();
    render(<NotificationCenter />);

    expect(bellButton()).toHaveAttribute('aria-expanded', 'false');
    await user.click(bellButton());
    expect(await screen.findByText('Việc cần bạn xử lý', { selector: 'span' })).toBeInTheDocument();
    expect(bellButton()).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');

    expect(screen.queryByText('Việc cần bạn xử lý', { selector: 'span' })).toBeNull();
    expect(bellButton()).toHaveAttribute('aria-expanded', 'false');
    expect(bellButton()).toHaveFocus();
  });

  it('tieu de khung khong viet hoa toan bo, khong gian chu (kpi-ui-craft 5)', async () => {
    authState.value = plainUser;
    const user = userEvent.setup();
    render(<NotificationCenter />);
    await user.click(bellButton());

    const heading = (await screen.findByText('Việc cần bạn xử lý', { selector: 'span' })).parentElement;
    expect(heading.className).not.toMatch(/\buppercase\b|tracking-/);
  });
});

describe('NotificationCenter — block Điểm cộng trừ (giữ nguyên design 5.9)', () => {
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

  it('hiện count của inbox trên badge', async () => {
    inboxState.value = { pending: [pendingSlip()], rejected: [], count: 1 };
    render(<NotificationCenter />);

    await waitFor(() => {
      expect(getBadge()).not.toBeNull();
      expect(getBadge()).toHaveTextContent('1');
    });
  });

  it('block liệt kê phiếu chờ duyệt với câu copy và link Mở phiếu đúng href', async () => {
    const user = userEvent.setup();
    inboxState.value = { pending: [pendingSlip()], rejected: [], count: 1 };
    render(<NotificationCenter />);

    await user.click(bellButton());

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

    await user.click(bellButton());

    expect(
      await screen.findByText('Phiếu Huỷ tờ khai — Do lỗi nhân viên của bạn bị từ chối: thiếu số tờ khai'),
    ).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Mở phiếu' });
    expect(link.getAttribute('href')).toBe('?tab=adjustments&month=2026-11&slip=slip-r1');
  });

  it('không có phiếu (count 0): không hiện block', async () => {
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(bellButton());
    expect(await screen.findByText('Không có việc nào đang chờ bạn.')).toBeInTheDocument();
    expect(screen.queryByTestId('point-slips-bell-block')).toBeNull();
  });

  it('quá 5 dòng: hiện 5 dòng và link Xem tất cả n phiếu chờ duyệt', async () => {
    const user = userEvent.setup();
    const pending = Array.from({ length: 6 }, (_, index) =>
      pendingSlip({ id: `slip-p${index + 1}`, createdBy: `nguoi${index + 1}` }),
    );
    inboxState.value = { pending, rejected: [], count: 6 };
    render(<NotificationCenter />);

    await user.click(bellButton());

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

    await user.click(bellButton());

    await screen.findByText('Điểm cộng trừ');
    expect(screen.getAllByRole('link', { name: 'Mở phiếu' })).toHaveLength(5);
    expect(screen.queryByRole('link', { name: /Xem tất cả/ })).toBeNull();
  });
});

describe('NotificationCenter — block Đồng bộ tờ khai (giữ nguyên)', () => {
  it('sync inbox: count cộng vào badge', async () => {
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
      expect(getBadge()).not.toBeNull();
      expect(getBadge()).toHaveTextContent('2');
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

    await user.click(bellButton());

    expect(await screen.findByText('Đồng bộ tờ khai')).toBeInTheDocument();
    expect(screen.getByText(/Đã bổ sung 14 tờ khai về muộn/)).toBeInTheDocument();
    expect(screen.getByText(/Đồng bộ ECUS lỗi 2 lần liên tiếp/)).toBeInTheDocument();

    const lateLink = screen.getByRole('link', { name: 'Xem tờ khai về muộn' });
    expect(lateLink.getAttribute('href')).toBe('?tab=import&importTab=list&range=all&flags=late');
    const settingsLink = screen.getByRole('link', { name: 'Mở Cấu hình nguồn' });
    expect(settingsLink.getAttribute('href')).toBe('?tab=import&importTab=settings&importSection=filters');

    const ackButtons = screen.getAllByRole('button', { name: 'Đã xem' });
    expect(ackButtons).toHaveLength(2);
    await user.click(ackButtons[0]);
    expect(ack).toHaveBeenCalledWith('late_arrivals');
  });

  it('sync inbox count 0: không hiện block Đồng bộ tờ khai', async () => {
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(bellButton());
    expect(await screen.findByText('Không có việc nào đang chờ bạn.')).toBeInTheDocument();
    expect(screen.queryByTestId('sync-bell-block')).toBeNull();
  });
});

describe('NotificationCenter — block Quy tắc KPI (giữ nguyên R4.4)', () => {
  it('admin thấy dòng cảnh báo, link Thêm vào quy tắc và badge +1', async () => {
    authState.value = { username: 'admin', role: 'admin', permissions: { rulesEdit: true } };
    unknownState.value = {
      items: [{ code: 'E54', count: 2, firstDate: '2026-12-09', lastDate: '2026-12-09' }],
      total: 2,
    };
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await waitFor(() => {
      expect(getBadge()).not.toBeNull();
      expect(getBadge()).toHaveTextContent('1');
    });

    await user.click(bellButton());
    expect(await screen.findByText('Quy tắc KPI')).toBeInTheDocument();
    expect(screen.getByText(/2 tờ khai có loại hình chưa có trong quy tắc KPI: E54/)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Thêm vào quy tắc' });
    expect(link.getAttribute('href')).toBe('?tab=rules');
  });

  it('nhiều mã thì mỗi mã kèm số tờ trong ngoặc', async () => {
    authState.value = { username: 'admin', role: 'admin', permissions: { rulesEdit: true } };
    unknownState.value = {
      items: [
        { code: 'E54', count: 1 },
        { code: 'X99', count: 3 },
      ],
      total: 4,
    };
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(bellButton());
    expect(await screen.findByText(/4 tờ khai có loại hình chưa có trong quy tắc KPI: E54 \(1\), X99 \(3\)/)).toBeInTheDocument();
  });

  it('không có mã chưa phân loại: không hiện block, badge không tăng', async () => {
    authState.value = { username: 'admin', role: 'admin', permissions: { rulesEdit: true } };
    const user = userEvent.setup();
    render(<NotificationCenter />);

    await user.click(bellButton());
    expect(await screen.findByText('Không có việc nào đang chờ bạn.')).toBeInTheDocument();
    expect(screen.queryByTestId('rules-bell-block')).toBeNull();
    expect(getBadge()).toBeNull();
  });

  it('quản trị viên có quyền sửa thấy lối tắt, quản lý và khách thì không', async () => {
    authState.value = { username: 'admin', role: 'admin', permissions: { rulesEdit: true } };
    const { unmount } = render(<NotificationCenter />);
    await waitFor(() => expect(unknownArgs.value).toEqual({ enabled: true }));
    unmount();

    unknownArgs.value = undefined;
    authState.value = { username: 'nqba', role: 'manager', permissions: { rulesEdit: true, accountManage: true } };
    const second = render(<NotificationCenter />);
    await waitFor(() => expect(unknownArgs.value).toEqual({ enabled: false }));
    second.unmount();

    unknownArgs.value = undefined;
    authState.value = null;
    render(<NotificationCenter />);
    await waitFor(() => expect(unknownArgs.value).toEqual({ enabled: false }));
  });
});
