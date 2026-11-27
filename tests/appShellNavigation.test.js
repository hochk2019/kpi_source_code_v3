import { describe, expect, it } from 'vitest';

import {
  APP_SHELL_FALLBACK_TAB,
  APP_SHELL_SECTION_QUERY_PARAM,
  APP_SHELL_TAB_QUERY_PARAM,
  getAppShellAccess,
  getVisibleAppNavigationSections,
  getVisibleAppTabs,
  parseAppShellLocation,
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
        aiAssistManage: true,
        dataHealthManage: true,
      },
    };

    const access = getAppShellAccess(currentUser);
    const tabs = getVisibleAppTabs(currentUser).map((tab) => tab.id);

    expect(access).toMatchObject({
      canManageAccounts: true,
      canUseAi: true,
      canViewAudit: true,
      canViewDataHealth: true,
    });
    expect(tabs).toEqual([
      'mst-hq',
      'import',
      'teams',
      'rules',
      'adjustments',
      'reports',
      'health',
      'ai',
      'accounts',
      'audit',
      'export-audit',
    ]);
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
      { id: 'operations', tabs: ['mst-hq', 'import', 'health'] },
      { id: 'performance', tabs: ['teams', 'rules', 'adjustments', 'reports'] },
      { id: 'governance', tabs: ['accounts', 'audit', 'export-audit'] },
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
    expect(labels.get('health')).toBe('Sức khoẻ dữ liệu');
    expect(labels.has('dashboard')).toBe(false);
  });
});

