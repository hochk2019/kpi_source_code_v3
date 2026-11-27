import {
  Activity,
  BarChart3,
  Diff,
  FileText,
  History,
  LayoutDashboard,
  Link2,
  ScrollText,
  SlidersHorizontal,
  Sparkles,
  UserCog,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AuthAccountView, AccountPermissions } from '@/types/index.js';

export const APP_SHELL_FALLBACK_TAB = 'dashboard';
export const APP_SHELL_SECTION_QUERY_PARAM = 'section';
export const APP_SHELL_TAB_QUERY_PARAM = 'tab';

// ─── Navigation Types ──────────────────────────────────────────────────────

export interface NavSectionDefinition {
  id: string;
  label: string;
  description: string;
}

export interface TabDefinition {
  id: string;
  icon?: LucideIcon;
  railLabel?: string;
  sectionId: string;
  label: string;
  tooltip: string;
  commandLabel: string;
  commandDescription: string;
  commandKeywords: string[];
  isVisible?: (access: AppShellAccess) => boolean;
}

export interface AppShellAccess {
  canManageAccounts: boolean;
  canUseAi: boolean;
  canViewAudit: boolean;
  canViewDataHealth: boolean;
}

export interface NavSection extends NavSectionDefinition {
  tabs: TabDefinition[];
}

export interface AppShellLocation {
  requestedSection: string | null;
  requestedTab: string | null;
  section: string | null;
  tab: string;
}

export const APP_NAVIGATION_SECTION_DEFINITIONS = Object.freeze([
  {
    id: 'overview',
    label: 'Tổng quan',
    description: 'Điểm vào mặc định để nắm sức khỏe vận hành và lối tắt ưu tiên.',
  },
  {
    id: 'operations',
    label: 'Vận hành',
    description: 'Nhập liệu, gán MST và vận hành đối tác đầu vào.',
  },
  {
    id: 'performance',
    label: 'Hiệu suất',
    description: 'Tổ đội, quy tắc KPI và báo cáo điều hành.',
  },
  {
    id: 'observability',
    label: 'Giám sát',
    description: 'Theo dõi sức khỏe dữ liệu và trợ giúp vận hành.',
  },
  {
    id: 'governance',
    label: 'Quản trị',
    description: 'Tài khoản, audit trail và truy vết export.',
  },
]);

export const APP_TAB_DEFINITIONS = Object.freeze([
  {
    id: 'dashboard',
    sectionId: 'overview',
    label: 'Tổng quan KPI',
    icon: LayoutDashboard,
    railLabel: 'Tổng quan',
    tooltip: 'Điểm vào mặc định để xem lối tắt, trạng thái và bề mặt điều hành chính',
    commandLabel: 'Đi tới dashboard Tổng quan KPI',
    commandDescription: 'Mở điểm vào mặc định với tóm tắt shell, thao tác nhanh và trạng thái vận hành',
    commandKeywords: ['dashboard', 'tong quan', 'overview', 'home', 'landing', 'kpi'],
  },
  {
    id: 'mst-hq',
    sectionId: 'operations',
    label: 'Gán MST và Đại lý',
    icon: Link2,
    railLabel: 'Gán MST và Đại lý',
    tooltip: 'Quản lý gán MST và đại lý hải quan',
    commandLabel: 'Đi tới tab Gán MST và Đại lý',
    commandDescription: 'Quản lý gán MST cho doanh nghiệp và đại lý hải quan',
    commandKeywords: ['mst', 'hq', 'gan mst', 'dai ly', 'hai quan'],
  },
  {
    id: 'import',
    sectionId: 'operations',
    // Cùng tên ở menu, thanh trên (h1) và trang (cng-6u2); "import" giữ trong từ khóa tìm kiếm.
    label: 'Nhập liệu tờ khai',
    icon: FileText,
    railLabel: 'Tờ khai',
    tooltip: 'Nhập và đồng bộ dữ liệu tờ khai từ ECUS',
    commandLabel: 'Đi tới tab Nhập liệu tờ khai',
    commandDescription: 'Nhập file Excel, đồng bộ ECUS và xử lý trùng',
    commandKeywords: ['import', 'import data', 'nhap lieu', 'to khai', 'excel', 'ecus', 'dong bo', 'du lieu'],
  },
  {
    id: 'teams',
    sectionId: 'performance',
    label: 'Quản lý Tổ đội',
    icon: Users,
    railLabel: 'Tổ đội',
    tooltip: 'Thiết lập tổ đội và phân bổ chỉ tiêu',
    commandLabel: 'Đi tới tab Quản lý Tổ đội',
    commandDescription: 'Điều phối tổ đội, KPI mục tiêu và phân công nhân sự',
    commandKeywords: ['to doi', 'team', 'phan cong'],
  },
  {
    id: 'rules',
    sectionId: 'performance',
    label: 'Quy tắc KPI',
    icon: SlidersHorizontal,
    railLabel: 'Quy tắc KPI',
    tooltip: 'Cấu hình quy tắc tính điểm KPI',
    commandLabel: 'Đi tới tab Quy tắc KPI',
    commandDescription: 'Thiết lập quy tắc tính điểm KPI và mốc hiệu lực',
    commandKeywords: ['quy tac', 'kpi', 'rule'],
  },
  {
    id: 'adjustments',
    sectionId: 'performance',
    label: 'Điểm KPI +/- Thêm',
    icon: Diff,
    railLabel: 'Điểm cộng trừ',
    tooltip: 'Cộng/trừ điểm KPI bổ sung theo tháng',
    commandLabel: 'Đi tới tab Điểm KPI +/- Thêm',
    commandDescription: 'Ghi nhận cộng trừ điểm KPI thủ công cho từng kỳ',
    commandKeywords: ['kpi', 'cong tru', 'dieu chinh'],
  },
  {
    id: 'reports',
    sectionId: 'performance',
    label: 'Báo cáo KPI',
    icon: BarChart3,
    railLabel: 'Báo cáo KPI',
    tooltip: 'Xem và xuất báo cáo KPI tổng hợp',
    commandLabel: 'Đi tới tab Báo cáo KPI',
    commandDescription: 'Mở dashboard KPI tổng hợp và biểu đồ mới nhất',
    commandKeywords: ['bao cao', 'dashboard', 'kpi', 'thong ke'],
  },
  {
    id: 'health',
    sectionId: 'operations',
    label: 'Sức khoẻ dữ liệu',
    icon: Activity,
    railLabel: 'Sức khoẻ dữ liệu',
    tooltip: 'Theo dõi dữ liệu trùng, cảnh báo và trạng thái đồng bộ',
    commandLabel: 'Mở tab Sức khoẻ dữ liệu',
    commandDescription: 'Xem trùng 11 số đầu, timeout SQL và cảnh báo',
    commandKeywords: ['suc khoe', 'du lieu', 'trung lap', 'canh bao'],
    isVisible: (access) => access.canViewDataHealth,
  },
  {
    id: 'ai',
    sectionId: 'governance',
    label: 'Trợ lý AI',
    icon: Sparkles,
    railLabel: 'Trợ lý AI',
    tooltip: 'Trợ lý AI nội bộ hỗ trợ KPI và tờ khai',
    commandLabel: 'Mở tab Trợ lý AI',
    commandDescription: 'Truy cập trợ lý AI với lịch sử hội thoại đã lưu',
    commandKeywords: ['ai', 'tro ly', 'chatbot'],
    isVisible: (access) => access.canUseAi,
  },
  {
    id: 'accounts',
    sectionId: 'governance',
    label: 'Tài khoản',
    icon: UserCog,
    railLabel: 'Tài khoản',
    tooltip: 'Quản trị tài khoản đăng nhập hệ thống',
    commandLabel: 'Quản trị tài khoản người dùng',
    commandDescription: 'Tạo, khoá hoặc phân quyền tài khoản đăng nhập',
    commandKeywords: ['tai khoan', 'admin', 'phan quyen'],
    isVisible: (access) => access.canManageAccounts,
  },
  {
    id: 'audit',
    sectionId: 'governance',
    label: 'Nhật ký',
    icon: ScrollText,
    railLabel: 'Nhật ký',
    tooltip: 'Xem nhật ký thao tác hệ thống',
    commandLabel: 'Đi tới tab Nhật ký',
    commandDescription: 'Theo dõi nhật ký thao tác và biến động hệ thống',
    commandKeywords: ['nhat ky', 'audit', 'lich su'],
    isVisible: (access) => access.canViewAudit,
  },
  {
    id: 'export-audit',
    sectionId: 'governance',
    label: 'Lịch sử export',
    icon: History,
    railLabel: 'Lịch sử xuất',
    tooltip: 'Tra cứu lịch sử tải báo cáo Excel',
    commandLabel: 'Đi tới tab Lịch sử export',
    commandDescription: 'Tra cứu lịch sử tải báo cáo Excel và người thực hiện',
    commandKeywords: ['lich su export', 'export', 'bao cao excel'],
    isVisible: (access) => access.canViewAudit,
  },
]);

const APP_TAB_DEFINITION_MAP = new Map(APP_TAB_DEFINITIONS.map((tab) => [tab.id, tab]));
const APP_SECTION_DEFINITION_MAP = new Map(
  APP_NAVIGATION_SECTION_DEFINITIONS.map((section) => [section.id, section]),
);

// ui-refresh-2026 1.2b: thu tu rail theo design.md section 2 (dashboard tam giu dau nhom 1 cho toi khi gop vao Bao cao KPI o pha 2).
export const APP_RAIL_GROUPS = Object.freeze([
  Object.freeze(['dashboard', 'reports', 'import', 'mst-hq']),
  Object.freeze(['teams', 'rules', 'adjustments']),
  Object.freeze(['health', 'accounts', 'audit', 'export-audit', 'ai']),
]);

export function buildAppRailGroups(tabs: TabDefinition[]): TabDefinition[][] {
  const byId = new Map(tabs.map((tab) => [tab.id, tab]));
  const used = new Set();
  const groups = APP_RAIL_GROUPS.map((group) =>
    group
      .filter((id) => byId.has(id))
      .map((id) => {
        used.add(id);
        return byId.get(id) as TabDefinition;
      }),
  ).filter((group) => group.length > 0);
  const rest = tabs.filter((tab) => !used.has(tab.id));
  if (rest.length > 0) {
    groups.push(rest);
  }
  return groups;
}
export function getAppShellAccess(currentUser: AuthAccountView | null | undefined): AppShellAccess {
  const permissions = currentUser?.permissions || ({} as AccountPermissions);
  return {
    canManageAccounts: !!permissions.accountManage,
    canUseAi: !!permissions.aiAssistUse || !!permissions.aiAssistManage,
    canViewAudit: !!permissions.auditView || !!permissions.accountManage,
    canViewDataHealth: !!permissions.dataHealthView || !!permissions.dataHealthManage,
  };
}

export function getVisibleAppTabs(currentUser: AuthAccountView | null | undefined): TabDefinition[] {
  const access = getAppShellAccess(currentUser);
  return APP_TAB_DEFINITIONS.filter((tab) => {
    if (typeof tab.isVisible !== 'function') {
      return true;
    }
    return tab.isVisible(access);
  });
}

export function getVisibleAppTabIds(currentUser: AuthAccountView | null | undefined): Set<string> {
  return new Set(getVisibleAppTabs(currentUser).map((tab) => tab.id));
}

export function getAppTabDefinition(tabId: string): TabDefinition | null {
  return APP_TAB_DEFINITION_MAP.get(tabId) || null;
}

export function getAppNavigationSectionDefinition(sectionId: string): NavSectionDefinition | null {
  return APP_SECTION_DEFINITION_MAP.get(sectionId) || null;
}

export function getVisibleAppNavigationSections(currentUser: AuthAccountView | null | undefined): NavSection[] {
  const visibleTabs = getVisibleAppTabs(currentUser);
  const sections: NavSection[] = APP_NAVIGATION_SECTION_DEFINITIONS.map((section) => ({
    ...section,
    tabs: [],
  }));
  const sectionMap = new Map(sections.map((section) => [section.id, section]));

  visibleTabs.forEach((tab) => {
    const section = sectionMap.get(tab.sectionId);
    if (section) {
      section.tabs.push(tab);
    }
  });

  return sections.filter((section) => section.tabs.length > 0);
}

function createSearchParams(search: string | URLSearchParams | Record<string, string> | undefined): URLSearchParams {
  if (search instanceof URLSearchParams) {
    return new URLSearchParams(search);
  }
  if (typeof search === 'string') {
    return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  }
  return new URLSearchParams(search || '');
}

export function resolveVisibleAppTab(
  requestedTab: string | null | undefined,
  currentUser: AuthAccountView | null | undefined,
  fallbackTab: string = APP_SHELL_FALLBACK_TAB,
  requestedSection: string | null = null,
): string {
  const visibleTabs = getVisibleAppTabs(currentUser);
  const visibleIds = new Set(visibleTabs.map((tab) => tab.id));
  if (requestedTab && visibleIds.has(requestedTab)) {
    return requestedTab;
  }
  if (requestedSection) {
    const sectionMatch = visibleTabs.find((tab) => tab.sectionId === requestedSection);
    if (sectionMatch) {
      return sectionMatch.id;
    }
  }
  if (visibleIds.has(fallbackTab)) {
    return fallbackTab;
  }
  return visibleTabs[0]?.id || fallbackTab;
}

export function parseAppShellLocation(
  search: string | URLSearchParams | Record<string, string> | undefined,
  currentUser: AuthAccountView | null | undefined,
  fallbackTab: string = APP_SHELL_FALLBACK_TAB,
): AppShellLocation {
  const params = createSearchParams(search);
  const requestedSection = params.get(APP_SHELL_SECTION_QUERY_PARAM);
  const requestedTab = params.get(APP_SHELL_TAB_QUERY_PARAM);
  const tab = resolveVisibleAppTab(requestedTab, currentUser, fallbackTab, requestedSection);

  return {
    requestedSection,
    requestedTab,
    section: getAppTabDefinition(tab)?.sectionId || null,
    tab,
  };
}

interface SerializeAppShellLocationOptions {
  search?: string | URLSearchParams | Record<string, string>;
  tab?: string | null;
  currentUser?: AuthAccountView | null;
  fallbackTab?: string;
}

export function serializeAppShellLocation({
  search = '',
  tab,
  currentUser,
  fallbackTab = APP_SHELL_FALLBACK_TAB,
}: SerializeAppShellLocationOptions = {}): string {
  const params = createSearchParams(search);
  const resolvedTab = resolveVisibleAppTab(tab, currentUser, fallbackTab);
  const resolvedSection = getAppTabDefinition(resolvedTab)?.sectionId || null;

  if (resolvedSection) {
    params.set(APP_SHELL_SECTION_QUERY_PARAM, resolvedSection);
  } else {
    params.delete(APP_SHELL_SECTION_QUERY_PARAM);
  }

  if (resolvedTab) {
    params.set(APP_SHELL_TAB_QUERY_PARAM, resolvedTab);
  } else {
    params.delete(APP_SHELL_TAB_QUERY_PARAM);
  }

  const nextSearch = params.toString();
  return nextSearch ? `?${nextSearch}` : '';
}

