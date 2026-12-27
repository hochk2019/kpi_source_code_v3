import { describe, expect, it } from 'vitest';

import {
  APP_SHELL_FALLBACK_TAB,
  APP_SHELL_SECTION_QUERY_PARAM,
  APP_SHELL_TAB_QUERY_PARAM,
  getAppShellAccess,
  getVisibleAppNavigationSections,
  getVisibleAppTabs,
  parseAppShellLocation,
  resolveHydratedDeepLink,
  resolveVisibleAppTab,
  serializeAppShellLocation,
} from '@/lib/appShellNavigation';

describe('appShellNavigation', () => {
  it('giữ bộ tab nền cho tài khoản khách', () => {
    const tabs = getVisibleAppTabs({ username: 'guest', role: 'viewer', permissions: {} }).map((tab) => tab.id);

    expect(tabs).toEqual(['mst-hq', 'import', 'teams', 'rules', 'adjustments', 'reports']);
  });

  it('mở rộng tab theo quyền điều hướng nâng cao', () => {
    const currentUser = {
      username: 'admin',
      role: 'admin',
      permissions: {
        accountManage: true,
        dataHealthManage: true,
      },
    };

    const access = getAppShellAccess(currentUser);
    const tabs = getVisibleAppTabs(currentUser).map((tab) => tab.id);

    expect(access).toEqual({
      adminViews: ['status', 'log', 'access', 'accounts', 'backup', 'schedule', 'email-accounts', 'assistant'],
    });
    expect(tabs).toEqual([
      'mst-hq',
      'import',
      'teams',
      'rules',
      'adjustments',
      'reports',
      'admin',
    ]);
  });

  it('admin-area-upgrade A1: rail không còn Trợ lý AI và ?tab=ai về Báo cáo KPI', () => {
    const admin = {
      username: 'admin',
      role: 'admin',
      permissions: { accountManage: true, dataHealthManage: true },
    };
    const guest = { username: 'guest', role: 'viewer', permissions: {} };

    expect(getVisibleAppTabs(admin).map((tab) => tab.railLabel)).not.toContain('Trợ lý AI');
    expect(getVisibleAppTabs(admin).map((tab) => tab.id)).not.toContain('ai');
    expect(resolveVisibleAppTab('ai', admin)).toBe('reports');
    expect(resolveVisibleAppTab('ai', guest)).toBe('reports');
    expect(parseAppShellLocation('?tab=ai', admin).tab).toBe('reports');
  });

  it('gom tab nhìn thấy thành các nhóm shell theo domain', () => {
    const currentUser = {
      username: 'ops-admin',
      role: 'admin',
      permissions: {
        accountManage: true,
        dataHealthView: true,
      },
    };

    const sections = getVisibleAppNavigationSections(currentUser).map((section) => ({
      id: section.id,
      tabs: section.tabs.map((tab) => tab.id),
    }));

    expect(sections).toEqual([
      { id: 'operations', tabs: ['mst-hq', 'import'] },
      { id: 'performance', tabs: ['teams', 'rules', 'adjustments', 'reports'] },
      { id: 'governance', tabs: ['admin'] },
    ]);
  });

  it('fallback về dashboard khi tab yêu cầu không khả dụng', () => {
    const currentUser = { username: 'guest', role: 'viewer', permissions: {} };

    expect(resolveVisibleAppTab('health', currentUser)).toBe(APP_SHELL_FALLBACK_TAB);
    expect(resolveVisibleAppTab('does-not-exist', currentUser)).toBe(APP_SHELL_FALLBACK_TAB);
  });

  it('fallback theo section khi chỉ còn section hợp lệ trong URL', () => {
    const currentUser = { username: 'guest', role: 'viewer', permissions: {} };

    expect(resolveVisibleAppTab('health', currentUser, APP_SHELL_FALLBACK_TAB, 'operations')).toBe('mst-hq');
  });

  it('parse shell location về tab nhìn thấy được và giữ section tương ứng', () => {
    const currentUser = { username: 'guest', role: 'viewer', permissions: {} };

    expect(parseAppShellLocation('?section=operations&tab=import', currentUser)).toMatchObject({
      section: 'operations',
      tab: 'import',
      requestedSection: 'operations',
      requestedTab: 'import',
    });

    expect(parseAppShellLocation('?section=governance&tab=accounts', currentUser)).toMatchObject({
      section: 'performance',
      tab: 'reports',
    });
  });

  it('serialize shell location với section/tab chuẩn hóa', () => {
    const currentUser = { username: 'guest', role: 'viewer', permissions: {} };

    expect(
      serializeAppShellLocation({
        search: '?foo=bar',
        tab: 'import',
        currentUser,
      }),
    ).toBe(`?foo=bar&${APP_SHELL_SECTION_QUERY_PARAM}=operations&${APP_SHELL_TAB_QUERY_PARAM}=import`);

    expect(
      serializeAppShellLocation({
        search: '?foo=bar',
        tab: 'health',
        currentUser,
      }),
    ).toBe(`?foo=bar&${APP_SHELL_SECTION_QUERY_PARAM}=performance&${APP_SHELL_TAB_QUERY_PARAM}=reports`);
  });

  it('spec 2.1: bang giai quyet URL - reports mac dinh, dashboard alias ve reports', () => {
    const currentUser = { username: 'guest', role: 'viewer', permissions: {} };

    expect(APP_SHELL_FALLBACK_TAB).toBe('reports');
    expect(parseAppShellLocation('', currentUser).tab).toBe('reports');
    expect(parseAppShellLocation('?tab=dashboard', currentUser).tab).toBe('reports');
    expect(resolveVisibleAppTab('dashboard', currentUser)).toBe('reports');
    expect(parseAppShellLocation('?tab=import', currentUser).tab).toBe('import');
    expect(parseAppShellLocation('?tab=unknown', currentUser).tab).toBe('reports');
  });

  it('spec 2.1: nhan tab chuan moi theo design muc 2, khong con dashboard', () => {
    const labels = new Map(getVisibleAppTabs({ username: 'admin', role: 'admin', permissions: { dataHealthView: true } }).map((tab) => [tab.id, tab.label]));

    expect(labels.get('import')).toBe('Tờ khai');
    expect(labels.get('mst-hq')).toBe('Gán MST và Đại lý');
    expect(labels.get('teams')).toBe('Tổ đội');
    expect(labels.get('adjustments')).toBe('Điểm cộng trừ');
    expect(labels.get('admin')).toBe('Quản trị');
    expect(labels.has('dashboard')).toBe(false);
    expect(labels.has('health')).toBe(false);
    expect(labels.has('accounts')).toBe(false);
    expect(labels.has('audit')).toBe(false);
    expect(labels.has('export-audit')).toBe(false);
  });
});


const TODAY = new Date(2026, 11, 7);

describe('planTabShellWrite — nhớ trạng thái trang (Lan chọn 2026-12-07, thay phương án B)', () => {
  const guest = { username: 'guest', role: 'viewer', permissions: {} };
  const load = () => import('@/lib/appShellNavigation');

  it('pickRememberedParams chỉ giữ tab con và lọc nhanh, bỏ kỳ/tìm kiếm/trang số', async () => {
    const { pickRememberedParams } = await load();
    expect(pickRememberedParams('?tab=import&importTab=list&flags=noStaff&q=abc&month=2026-11&page=3')).toBe(
      'importTab=list&flags=noStaff',
    );
    expect(pickRememberedParams('mstTab=hq&staff=X&state=pending')).toBe('mstTab=hq&state=pending');
    expect(pickRememberedParams('')).toBe('');
  });

  describe('đang TẮT (mặc định)', () => {
    it('chuyển trang: không nhớ gì, trang mới về tab đầu dù bộ nhớ cũ còn', async () => {
      const { planTabShellWrite } = await load();
      const plan = planTabShellWrite({
        currentSearch: '?tab=mst-hq&mstTab=hq&staff=H%C3%A0&section=operations',
        activeTab: 'import',
        previousTab: 'mst-hq',
        memory: { import: 'importTab=list&flags=noStaff' },
        currentUser: guest,
      });
      expect(plan.memory).toEqual({});
      expect(plan.nextSearch).toContain('tab=import');
      expect(plan.nextSearch).not.toContain('importTab');
      expect(plan.nextSearch).not.toContain('staff');
    });

    it('F5 tải lại: về mặc định, chỉ giữ tab/section', async () => {
      const { planTabShellWrite } = await load();
      const plan = planTabShellWrite({
        currentSearch: '?tab=import&section=operations&importTab=list&flags=noStaff&q=abc',
        activeTab: 'import',
        previousTab: null,
        navigationType: 'reload',
        currentUser: guest,
      });
      expect(plan.nextSearch).toContain('tab=import');
      expect(plan.nextSearch).not.toContain('importTab');
      expect(plan.nextSearch).not.toContain('flags');
      expect(plan.nextSearch).not.toContain('q=');
    });

    it('mở link chia sẻ có sẵn bộ lọc: mở đúng chỗ đó', async () => {
      const { planTabShellWrite } = await load();
      const plan = planTabShellWrite({
        currentSearch: '?tab=mst-hq&staff=X&section=operations',
        activeTab: 'mst-hq',
        previousTab: null,
        navigationType: 'navigate',
        memory: {},
        currentUser: guest,
      });
      expect(plan.nextSearch).toContain('staff=X');
    });

    it('Back/Forward (popstate) giữ nguyên URL', async () => {
      const { planTabShellWrite } = await load();
      const plan = planTabShellWrite({
        currentSearch: '?tab=mst-hq&mstTab=mst&staff=H%C3%A0&section=operations',
        activeTab: 'mst-hq',
        previousTab: 'import',
        currentUser: guest,
      });
      expect(plan.nextSearch).toContain('staff=H%C3%A0');
    });
  });

  describe('đang BẬT', () => {
    it('chuyển trang: cất tab con + lọc nhanh + kỳ của trang Tờ khai, không cất tìm kiếm/trang số', async () => {
      const { planTabShellWrite } = await load();
      const plan = planTabShellWrite({
        currentSearch: '?tab=import&section=operations&importTab=list&flags=noStaff&q=abc&month=2026-11&page=3',
        activeTab: 'mst-hq',
        previousTab: 'import',
        memory: {},
        remember: true,
        currentUser: guest,
        today: TODAY,
      });
      expect(plan.memory.import).toBe('importTab=list&flags=noStaff&month=2026-11');
      expect(plan.nextSearch).toContain('tab=mst-hq');
      expect(plan.nextSearch).not.toContain('flags');
    });

    it('quay lại trang đã ghé: mở đúng tab con + lọc nhanh đã nhớ', async () => {
      const { planTabShellWrite } = await load();
      const plan = planTabShellWrite({
        currentSearch: '?tab=mst-hq&section=operations&mstTab=hq',
        activeTab: 'import',
        previousTab: 'mst-hq',
        memory: { import: 'importTab=list&flags=noTeam' },
        remember: true,
        currentUser: guest,
      });
      expect(plan.nextSearch).toContain('tab=import');
      expect(plan.nextSearch).toContain('importTab=list');
      expect(plan.nextSearch).toContain('flags=noTeam');
      expect(plan.memory['mst-hq']).toBe('mstTab=hq');
    });

    it('F5 tải lại trang Tờ khai: giữ tab con + lọc nhanh + kỳ/tháng, bỏ tìm kiếm/trang số', async () => {
      const { planTabShellWrite } = await load();
      const plan = planTabShellWrite({
        currentSearch: '?tab=import&section=operations&importTab=list&flags=noStaff&q=abc&month=2026-11&page=3',
        activeTab: 'import',
        previousTab: null,
        navigationType: 'reload',
        memory: {},
        remember: true,
        currentUser: guest,
        today: TODAY,
      });
      expect(plan.nextSearch).toContain('importTab=list');
      expect(plan.nextSearch).toContain('flags=noStaff');
      expect(plan.nextSearch).toContain('month=2026-11');
      expect(plan.nextSearch).not.toContain('q=');
      expect(plan.nextSearch).not.toContain('page=');
      expect(plan.memory.import).toBe('importTab=list&flags=noStaff&month=2026-11');
    });

    it('mở lại trang không kèm bộ lọc (lần sau, đóng máy rồi mở): khôi phục trạng thái đã nhớ', async () => {
      const { planTabShellWrite } = await load();
      const plan = planTabShellWrite({
        currentSearch: '?tab=import&section=operations',
        activeTab: 'import',
        previousTab: null,
        navigationType: 'navigate',
        memory: { import: 'importTab=list&flags=noStaff' },
        remember: true,
        currentUser: guest,
      });
      expect(plan.nextSearch).toContain('importTab=list');
      expect(plan.nextSearch).toContain('flags=noStaff');
    });

    it('mở link chia sẻ có sẵn bộ lọc: link thắng bộ nhớ', async () => {
      const { planTabShellWrite } = await load();
      const plan = planTabShellWrite({
        currentSearch: '?tab=import&section=operations&importTab=list&q=309',
        activeTab: 'import',
        previousTab: null,
        navigationType: 'navigate',
        memory: { import: 'importTab=list&flags=noStaff' },
        remember: true,
        currentUser: guest,
      });
      expect(plan.nextSearch).toContain('q=309');
      expect(plan.nextSearch).not.toContain('flags');
    });
  });

  it('extractTabContentParams bỏ tab/section, giữ thứ tự tham số còn lại', async () => {
    const { extractTabContentParams } = await load();
    expect(extractTabContentParams('?tab=a&section=s&q=1&staff=2')).toBe('q=1&staff=2');
    expect(extractTabContentParams('?q=1')).toBe('q=1');
    expect(extractTabContentParams('?tab=a&section=s')).toBe('');
  });
});

describe('planTabReselect — click lại mục sidebar của tab đang mở = về trang gốc', () => {
  it('xoá bộ nhớ của đúng tab đó và chỉ giữ tab/section trên URL', async () => {
    const { planTabReselect } = await import('@/lib/appShellNavigation');
    const plan = planTabReselect({
      currentSearch: '?mstTab=mst&staff=H%C3%A0&section=operations&tab=mst-hq',
      tab: 'mst-hq',
      memory: { 'mst-hq': 'mstTab=mst&staff=H%C3%A0', import: 'importTab=list' },
    });
    expect(plan.nextSearch).toBe('?tab=mst-hq&section=operations');
    expect(plan.memory).toEqual({ import: 'importTab=list' });
  });

  it('URL đã sạch: nextSearch giữ nguyên để nơi gọi không ghi lịch sử thừa', async () => {
    const { planTabReselect } = await import('@/lib/appShellNavigation');
    const plan = planTabReselect({ currentSearch: '?tab=teams&section=config', tab: 'teams', memory: {} });
    expect(plan.nextSearch).toBe('?tab=teams&section=config');
    expect(plan.memory).toEqual({});
  });

  it('không sửa object bộ nhớ truyền vào', async () => {
    const { planTabReselect } = await import('@/lib/appShellNavigation');
    const memory = { teams: 'q=1' };
    planTabReselect({ currentSearch: '?tab=teams&q=1', tab: 'teams', memory });
    expect(memory).toEqual({ teams: 'q=1' });
  });
});

describe('Nhớ kỳ/tháng trang Tờ khai + cảnh báo đang lọc (Lan 2026-12-07, lần 2)', () => {
  const guest = { username: 'guest', role: 'viewer', permissions: {} };
  const load = () => import('@/lib/appShellNavigation');

  it('pickRememberedParams: chỉ trang Tờ khai nhớ kỳ/tháng; tháng hiện tại là mặc định nên không cần nhớ', async () => {
    const { pickRememberedParams } = await load();
    expect(pickRememberedParams('importTab=list&range=custom&from=2026-01-01&to=2026-03-31&q=1', 'import', TODAY)).toBe(
      'importTab=list&range=custom&from=2026-01-01&to=2026-03-31',
    );
    expect(pickRememberedParams('importTab=list&month=2026-11', 'import', TODAY)).toBe('importTab=list&month=2026-11');
    expect(pickRememberedParams('importTab=list&month=2026-12', 'import', TODAY)).toBe('importTab=list');
    expect(pickRememberedParams('status=pending&month=2026-11', 'point-slips', TODAY)).toBe('status=pending');
    expect(pickRememberedParams('importTab=list&month=2026-11')).toBe('importTab=list');
  });

  it('filterPartOf: bỏ tab con, chỉ còn phần lọc', async () => {
    const { filterPartOf } = await load();
    expect(filterPartOf('?tab=import&importTab=list&flags=noStaff&month=2026-11&q=1', 'import', TODAY)).toBe(
      'flags=noStaff&month=2026-11',
    );
    expect(filterPartOf('?tab=mst-hq&mstTab=hq', 'mst-hq', TODAY)).toBe('');
  });

  it('quay lại trang: kỳ/tháng + lọc nhanh khôi phục từ bộ nhớ được báo là restoredFilters', async () => {
    const { planTabShellWrite } = await load();
    const plan = planTabShellWrite({
      currentSearch: '?tab=mst-hq&section=operations&mstTab=hq',
      activeTab: 'import',
      previousTab: 'mst-hq',
      memory: { import: 'importTab=list&flags=noTeam&month=2026-11' },
      remember: true,
      currentUser: guest,
      today: TODAY,
    });
    expect(plan.nextSearch).toContain('month=2026-11');
    expect(plan.restoredFilters).toBe('flags=noTeam&month=2026-11');
  });

  it('F5 khi bật mà URL đang có lọc: cũng báo restoredFilters', async () => {
    const { planTabShellWrite } = await load();
    const plan = planTabShellWrite({
      currentSearch: '?tab=import&section=operations&importTab=list&range=year',
      activeTab: 'import',
      previousTab: null,
      navigationType: 'reload',
      remember: true,
      currentUser: guest,
      today: TODAY,
    });
    expect(plan.restoredFilters).toBe('range=year');
  });

  it('không báo khi: chỉ khôi phục tab con, mở link chia sẻ có lọc, hoặc đang tắt', async () => {
    const { planTabShellWrite } = await load();
    const onlySubTab = planTabShellWrite({
      currentSearch: '?tab=mst-hq&mstTab=hq',
      activeTab: 'import',
      previousTab: 'mst-hq',
      memory: { import: 'importTab=list' },
      remember: true,
      currentUser: guest,
      today: TODAY,
    });
    expect(onlySubTab.restoredFilters).toBe('');
    const sharedLink = planTabShellWrite({
      currentSearch: '?tab=import&importTab=list&flags=noStaff',
      activeTab: 'import',
      previousTab: null,
      navigationType: 'navigate',
      memory: { import: 'importTab=list&month=2026-10' },
      remember: true,
      currentUser: guest,
      today: TODAY,
    });
    expect(sharedLink.restoredFilters).toBe('');
    const off = planTabShellWrite({
      currentSearch: '?tab=import&importTab=list&flags=noStaff',
      activeTab: 'import',
      previousTab: null,
      navigationType: 'reload',
      remember: false,
      currentUser: guest,
      today: TODAY,
    });
    expect(off.restoredFilters).toBe('');
  });

  it('planClearFilters: Bỏ lọc giữ tab con và tham số khác, xoá lọc khỏi URL và bộ nhớ của trang', async () => {
    const { planClearFilters } = await load();
    const plan = planClearFilters({
      currentSearch: '?tab=import&section=operations&importTab=list&flags=noStaff&month=2026-11&decl=k1',
      tab: 'import',
      memory: { import: 'importTab=list&flags=noStaff&month=2026-11', 'mst-hq': 'mstTab=hq&state=pending' },
      today: TODAY,
    });
    expect(plan.nextSearch).toContain('importTab=list');
    expect(plan.nextSearch).toContain('decl=k1');
    expect(plan.nextSearch).not.toContain('flags');
    expect(plan.nextSearch).not.toContain('month');
    expect(plan.memory).toEqual({ import: 'importTab=list', 'mst-hq': 'mstTab=hq&state=pending' });
  });
});

// cng-agoy: lúc khởi động phiên chưa tải nên tab cần quyền bị hạ về tab dự phòng và URL bị viết lại;
// khi phiên tải xong phải khôi phục đúng link người dùng mở, trừ khi họ đã tự chuyển tab khác.
describe('resolveHydratedDeepLink (cng-agoy)', () => {
  const admin = { username: 'admin', role: 'admin', permissions: { dataHealthView: true } };
  const staff = { username: 'nv1', role: 'staff', permissions: {} };

  it('khôi phục tab cần quyền và tham số con khi phiên có quyền tải xong', () => {
    expect(
      resolveHydratedDeepLink({ bootSearch: '?tab=admin&view=log', bootTab: 'reports', currentTab: 'reports', currentUser: admin }),
    ).toEqual({ tab: 'admin', search: '?tab=admin&view=log&section=governance' });
  });

  it('không làm gì khi người dùng đã tự chuyển sang tab khác trong lúc chờ', () => {
    expect(
      resolveHydratedDeepLink({ bootSearch: '?tab=admin', bootTab: 'reports', currentTab: 'import', currentUser: admin }),
    ).toBeNull();
  });

  it('không làm gì khi tài khoản vẫn không có quyền xem tab đó', () => {
    expect(resolveHydratedDeepLink({ bootSearch: '?tab=admin', bootTab: 'reports', currentTab: 'reports', currentUser: staff })).toBeNull();
  });

  it('không làm gì khi link lúc khởi động đã mở đúng tab (không bị hạ)', () => {
    expect(resolveHydratedDeepLink({ bootSearch: '?tab=import', bootTab: 'import', currentTab: 'import', currentUser: admin })).toBeNull();
    expect(resolveHydratedDeepLink({ bootSearch: '', bootTab: 'reports', currentTab: 'reports', currentUser: admin })).toBeNull();
  });
});

// admin-area-upgrade D1 (design 2.1, 2.3): tab Quan tri theo adminViews; luc phien chua tai xong
// thi giu nguyen tab duoc yeu cau (khong viet lai URL ve reports).
describe('D1 — tab admin va cold-load (design 2.1, 2.3)', () => {
  const guest = { username: 'guest', role: 'viewer', permissions: {} };
  const auditor = { username: 'nk', role: 'staff', permissions: { auditView: true } };

  it('getAppShellAccess tra adminViews theo resolveAdminViews', () => {
    expect(getAppShellAccess(auditor).adminViews).toEqual(['log']);
    expect(getAppShellAccess(guest).adminViews).toEqual([]);
  });

  it('tab admin hien khi co it nhat mot muc, dung nhan va bieu tuong cua design', () => {
    expect(getVisibleAppTabs(guest).map((tab) => tab.id)).not.toContain('admin');
    const tab = getVisibleAppTabs(auditor).find((entry) => entry.id === 'admin');
    expect(tab).toMatchObject({
      sectionId: 'governance',
      label: 'Quản trị',
      railLabel: 'Quản trị',
      tooltip: 'Tình trạng hệ thống, nhật ký, truy cập, tài khoản, sao lưu và lịch gửi báo cáo',
      commandLabel: 'Đi tới Quản trị',
    });
  });

  it('phien chua tai xong: ?tab=admin cua khach van giu admin', () => {
    expect(resolveVisibleAppTab('admin', guest, APP_SHELL_FALLBACK_TAB, null, { authResolved: false })).toBe('admin');
    expect(parseAppShellLocation('?tab=admin&view=accounts', guest, APP_SHELL_FALLBACK_TAB, { authResolved: false }).tab).toBe('admin');
    expect(
      serializeAppShellLocation({ search: '?tab=admin&view=accounts', tab: 'admin', currentUser: guest, authResolved: false }),
    ).toContain('tab=admin');
  });

  it('phien chua tai xong nhung tab khong ton tai → van ve tab du phong', () => {
    expect(resolveVisibleAppTab('khong-co', guest, APP_SHELL_FALLBACK_TAB, null, { authResolved: false })).toBe('reports');
  });

  it('phien da biet la khach → reports', () => {
    expect(resolveVisibleAppTab('admin', guest, APP_SHELL_FALLBACK_TAB, null, { authResolved: true })).toBe('reports');
    expect(parseAppShellLocation('?tab=admin', guest).tab).toBe('reports');
  });
});

// admin-area-upgrade D6 (design 2.2): bon tab cu health/accounts/audit/export-audit tro thanh
// alias ve admin; khi alias ap dung va URL chua co view thi tiem view mac dinh cua muc tuong ung.
describe('D6 — alias tab cũ về Quản trị (design 2.2)', () => {
  const holder = { username: 'admin', role: 'admin', permissions: { accountManage: true, dataHealthManage: true } };
  const guest = { username: 'guest', role: 'viewer', permissions: {} };

  it('parse: ?tab=health|accounts|audit|export-audit của holder resolve về admin', () => {
    for (const legacy of ['health', 'accounts', 'audit', 'export-audit']) {
      expect(parseAppShellLocation(`?tab=${legacy}`, holder).tab).toBe('admin');
    }
  });

  it('planTabShellWrite: ?tab=health → admin với view=status', async () => {
    const { planTabShellWrite } = await import('@/lib/appShellNavigation');
    const plan = planTabShellWrite({ currentSearch: '?tab=health', activeTab: 'admin', previousTab: null, currentUser: holder });
    expect(plan.nextSearch).toContain('tab=admin');
    expect(plan.nextSearch).toContain('view=status');
    expect(plan.nextSearch).not.toContain('health');
  });

  it('planTabShellWrite: ?tab=accounts → view=accounts', async () => {
    const { planTabShellWrite } = await import('@/lib/appShellNavigation');
    const plan = planTabShellWrite({ currentSearch: '?tab=accounts', activeTab: 'admin', previousTab: null, currentUser: holder });
    expect(plan.nextSearch).toContain('tab=admin');
    expect(plan.nextSearch).toContain('view=accounts');
  });

  it('planTabShellWrite: ?tab=audit → view=log', async () => {
    const { planTabShellWrite } = await import('@/lib/appShellNavigation');
    const plan = planTabShellWrite({ currentSearch: '?tab=audit', activeTab: 'admin', previousTab: null, currentUser: holder });
    expect(plan.nextSearch).toContain('tab=admin');
    expect(plan.nextSearch).toContain('view=log');
  });

  it('planTabShellWrite: ?tab=export-audit → view=log kèm area=export', async () => {
    const { planTabShellWrite } = await import('@/lib/appShellNavigation');
    const plan = planTabShellWrite({ currentSearch: '?tab=export-audit', activeTab: 'admin', previousTab: null, currentUser: holder });
    expect(plan.nextSearch).toContain('tab=admin');
    expect(plan.nextSearch).toContain('view=log');
    expect(plan.nextSearch).toContain('area=export');
  });

  it('URL đã có view sẵn thì không ghi đè view của alias', async () => {
    const { planTabShellWrite } = await import('@/lib/appShellNavigation');
    const plan = planTabShellWrite({ currentSearch: '?tab=health&view=backup', activeTab: 'admin', previousTab: null, currentUser: holder });
    expect(plan.nextSearch).toContain('view=backup');
    expect(plan.nextSearch).not.toContain('view=status');
  });

  it('parse: ?tab=reports&view=schedule của người đặt lịch resolve về admin', () => {
    const scheduler = { username: 'nv', role: 'staff', permissions: { reportsSchedule: true } };
    expect(parseAppShellLocation('?tab=reports&view=schedule', scheduler).tab).toBe('admin');
    expect(parseAppShellLocation('?tab=reports&view=schedule', guest).tab).toBe('reports');
  });

  it('planTabShellWrite: ?tab=reports&view=schedule → admin với view=schedule', async () => {
    const { planTabShellWrite } = await import('@/lib/appShellNavigation');
    const scheduler = { username: 'nv', role: 'staff', permissions: { reportsSchedule: true } };
    const plan = planTabShellWrite({
      currentSearch: '?tab=reports&view=schedule',
      activeTab: 'admin',
      previousTab: null,
      currentUser: scheduler,
    });
    expect(plan.nextSearch).toContain('tab=admin');
    expect(plan.nextSearch).toContain('view=schedule');
    expect(plan.nextSearch).not.toContain('tab=reports');
  });

  it('khách không có quyền admin: fallback reports, không tiêm view', async () => {
    const { planTabShellWrite } = await import('@/lib/appShellNavigation');
    expect(resolveVisibleAppTab('health', guest)).toBe('reports');
    const plan = planTabShellWrite({ currentSearch: '?tab=health', activeTab: 'reports', previousTab: null, currentUser: guest });
    expect(plan.nextSearch).toContain('tab=reports');
    expect(plan.nextSearch).not.toContain('view=status');
  });

  it('điều hướng trong app bằng id tab cũ: activeTab legacy → tiêm view, không kéo tham số tab nguồn', async () => {
    const { planTabShellWrite } = await import('@/lib/appShellNavigation');
    const plan = planTabShellWrite({
      currentSearch: '?tab=reports&view=weekly',
      activeTab: 'accounts',
      previousTab: 'reports',
      currentUser: holder,
    });
    expect(plan.nextSearch).toContain('tab=admin');
    expect(plan.nextSearch).toContain('view=accounts');
    expect(plan.nextSearch).not.toContain('weekly');
  });

  it('điều hướng trong app bằng export-audit → view=log kèm area=export', async () => {
    const { planTabShellWrite } = await import('@/lib/appShellNavigation');
    const plan = planTabShellWrite({
      currentSearch: '?tab=reports',
      activeTab: 'export-audit',
      previousTab: 'reports',
      currentUser: holder,
    });
    expect(plan.nextSearch).toContain('tab=admin');
    expect(plan.nextSearch).toContain('view=log');
    expect(plan.nextSearch).toContain('area=export');
  });

  it('khách điều hướng tab cũ trong app → fallback, không tiêm view', async () => {
    const { planTabShellWrite } = await import('@/lib/appShellNavigation');
    const plan = planTabShellWrite({
      currentSearch: '?tab=reports',
      activeTab: 'health',
      previousTab: 'reports',
      currentUser: guest,
    });
    expect(plan.nextSearch).toContain('tab=reports');
    expect(plan.nextSearch).not.toContain('view=status');
  });

  it('rail của holder có đúng 7 mục theo thứ tự design, khách có 6', async () => {
    const { buildAppRailGroups } = await import('@/lib/appShellNavigation');
    const holderRail = buildAppRailGroups(getVisibleAppTabs(holder)).flat().map((tab) => tab.railLabel);
    expect(holderRail).toEqual([
      'Báo cáo KPI',
      'Tờ khai',
      'Gán MST và Đại lý',
      'Tổ đội',
      'Quy tắc KPI',
      'Điểm cộng trừ',
      'Quản trị',
    ]);
    const guestRail = buildAppRailGroups(getVisibleAppTabs(guest)).flat().map((tab) => tab.railLabel);
    expect(guestRail).toHaveLength(6);
    expect(guestRail).not.toContain('Quản trị');
  });

  it('cột trái chia nhóm Báo cáo, Vận hành và Hệ thống', async () => {
    const { buildAppRailSections } = await import('@/lib/appShellNavigation');
    const sections = buildAppRailSections(getVisibleAppTabs(holder));
    expect(sections.map((section) => [section.label, section.tabs.map((tab) => tab.railLabel)])).toEqual([
      ['Báo cáo', ['Báo cáo KPI']],
      ['Vận hành', ['Tờ khai', 'Gán MST và Đại lý', 'Tổ đội', 'Quy tắc KPI', 'Điểm cộng trừ']],
      ['Hệ thống', ['Quản trị']],
    ]);
    const guestSections = buildAppRailSections(getVisibleAppTabs(guest));
    expect(guestSections.map((section) => section.label)).toEqual(['Báo cáo', 'Vận hành']);
  });
});
