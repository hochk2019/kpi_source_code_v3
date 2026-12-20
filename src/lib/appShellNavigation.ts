import {
  BarChart3,
  Diff,
  FileText,
  Link2,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AuthAccountView, AccountPermissions } from '@/types/index.js';
import { resolveAdminViews } from '@/components/admin/adminAccess.js';

export const APP_SHELL_FALLBACK_TAB = 'reports';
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

// admin-area-upgrade D6 (design 2.1): access cua shell chi con cac muc cua trang Quan tri;
// ba co cu (canManageAccounts/canViewAudit/canViewDataHealth) bo cung bon tab cu.
export interface AppShellAccess {
  adminViews: string[];
}

// admin-area-upgrade D1 (design 2.3): luc phien khoi dong chua tai xong (authResolved false),
// tab duoc yeu cau co trong APP_TAB_DEFINITIONS duoc giu nguyen thay vi ha ve tab du phong.
export interface AuthResolutionOptions {
  authResolved?: boolean;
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
    label: 'Tờ khai',
    icon: FileText,
    railLabel: 'Tờ khai',
    tooltip: 'Nhập và đồng bộ dữ liệu tờ khai từ ECUS',
    commandLabel: 'Đi tới tab Tờ khai',
    commandDescription: 'Nhập file Excel, đồng bộ ECUS và xử lý trùng',
    commandKeywords: ['import', 'import data', 'nhap lieu', 'to khai', 'excel', 'ecus', 'dong bo', 'du lieu'],
  },
  {
    id: 'teams',
    sectionId: 'performance',
    label: 'Tổ đội',
    icon: Users,
    railLabel: 'Tổ đội',
    tooltip: 'Thiết lập tổ đội và phân bổ chỉ tiêu',
    commandLabel: 'Đi tới tab Tổ đội',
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
    label: 'Điểm cộng trừ',
    icon: Diff,
    railLabel: 'Điểm cộng trừ',
    tooltip: 'Phiếu điểm cộng trừ theo tháng',
    commandLabel: 'Đi tới tab Điểm cộng trừ',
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
    id: 'admin',
    sectionId: 'governance',
    label: 'Quản trị',
    icon: ShieldCheck,
    railLabel: 'Quản trị',
    tooltip: 'Tình trạng hệ thống, nhật ký, truy cập, tài khoản, sao lưu và lịch gửi báo cáo',
    commandLabel: 'Đi tới Quản trị',
    commandDescription: 'Tình trạng hệ thống, nhật ký, truy cập, tài khoản, sao lưu, lịch gửi báo cáo',
    commandKeywords: ['quan tri', 'tai khoan', 'nhat ky', 'sao luu', 'truy cap', 'he thong', 'lich gui'],
    isVisible: (access) => access.adminViews.length > 0,
  },
]);

const APP_TAB_DEFINITION_MAP = new Map(APP_TAB_DEFINITIONS.map((tab) => [tab.id, tab]));
const APP_SECTION_DEFINITION_MAP = new Map(
  APP_NAVIGATION_SECTION_DEFINITIONS.map((section) => [section.id, section]),
);

// Cot navy kieu 1: Bao cao dung mot nhom; to khai va gan MST nam cung to doi, quy tac, diem trong nhom Van hanh.
// admin-area-upgrade D6: nhom cuoi chi con Quan tri.
export const APP_RAIL_SECTIONS = Object.freeze([
  Object.freeze({ label: 'Báo cáo', tabIds: Object.freeze(['reports']), dock: false }),
  Object.freeze({
    label: 'Vận hành',
    tabIds: Object.freeze(['import', 'mst-hq', 'teams', 'rules', 'adjustments']),
    dock: false,
  }),
  Object.freeze({ label: 'Hệ thống', tabIds: Object.freeze(['admin']), dock: true }),
]);

export interface AppRailSection {
  label: string;
  dock: boolean;
  tabs: TabDefinition[];
}

export function buildAppRailSections(tabs: TabDefinition[]): AppRailSection[] {
  const byId = new Map(tabs.map((tab) => [tab.id, tab]));
  const used = new Set<string>();
  const sections: AppRailSection[] = APP_RAIL_SECTIONS.map((section) => {
    const sectionTabs = section.tabIds
      .filter((id) => byId.has(id))
      .map((id) => {
        used.add(id);
        return byId.get(id) as TabDefinition;
      });
    return { label: section.label, dock: section.dock, tabs: sectionTabs };
  }).filter((section) => section.tabs.length > 0);
  const rest = tabs.filter((tab) => !used.has(tab.id));
  if (rest.length > 0) {
    sections.push({ label: '', dock: false, tabs: rest });
  }
  return sections;
}

export function buildAppRailGroups(tabs: TabDefinition[]): TabDefinition[][] {
  return buildAppRailSections(tabs).map((section) => section.tabs);
}
export function getAppShellAccess(currentUser: AuthAccountView | null | undefined): AppShellAccess {
  const permissions = currentUser?.permissions || ({} as AccountPermissions);
  return {
    adminViews: resolveAdminViews(permissions),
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


// ui-refresh-2026 2.1: tab cu khong con ton tai nhung van co the nam trong URL/bookmark cu.
// admin-area-upgrade D6 (design 2.2): bon tab quan tri cu alias ve admin.
export const APP_SHELL_TAB_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  dashboard: 'reports',
  ai: 'reports',
  health: 'admin',
  accounts: 'admin',
  audit: 'admin',
  'export-audit': 'admin',
});

// admin-area-upgrade D6 (design 2.2): khi alias ve admin ap dung va URL chua co view,
// tiem view mac dinh cua muc tuong ung — health→status, accounts→accounts, audit→log,
// export-audit→log kem area=export.
const LEGACY_ADMIN_ALIAS_DEFAULT_PARAMS: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.freeze({
  health: Object.freeze({ view: 'status' }),
  accounts: Object.freeze({ view: 'accounts' }),
  audit: Object.freeze({ view: 'log' }),
  'export-audit': Object.freeze({ view: 'log', area: 'export' }),
});

/**
 * Chuỗi content-param cho lần ghi shell khi điều hướng qua một tab cũ đã alias về admin.
 * Hai luồng (design 2.2):
 * - urlTab legacy (mở link/bookmark cũ): giữ các tham số sẵn có của URL (link chia sẻ thắng),
 *   chỉ tiêm view/area mặc định khi URL chưa có view.
 * - activeTab legacy (lệnh điều hướng trong app — command center, nút "Lịch sử xuất"): tham số
 *   trên URL thuộc tab nguồn nên không được kéo theo — chỉ tiêm bộ tham số mặc định.
 * Trả '' khi tab đích đã resolve không phải admin (khách không có quyền — rơi về tab dự phòng).
 */
function legacyAdminAliasContent(
  currentSearch: string,
  urlTab: string | null,
  activeTab: string,
  resolvedActiveTab: string,
): string {
  if (resolvedActiveTab !== 'admin') {
    return '';
  }
  const activeDefaults = LEGACY_ADMIN_ALIAS_DEFAULT_PARAMS[activeTab];
  if (activeDefaults) {
    const fresh = new URLSearchParams();
    for (const [key, value] of Object.entries(activeDefaults)) {
      fresh.set(key, value);
    }
    return fresh.toString();
  }
  const urlDefaults = urlTab ? LEGACY_ADMIN_ALIAS_DEFAULT_PARAMS[urlTab] : undefined;
  if (!urlDefaults) {
    return '';
  }
  const params = createSearchParams(currentSearch);
  params.delete(APP_SHELL_TAB_QUERY_PARAM);
  params.delete(APP_SHELL_SECTION_QUERY_PARAM);
  if (!params.has('view')) {
    for (const [key, value] of Object.entries(urlDefaults)) {
      params.set(key, value);
    }
  }
  return params.toString();
}

// Link cũ của lịch gửi: ?tab=reports&view=schedule → trang Quản trị, mục schedule.
function resolveLegacyReportScheduleTab(
  params: URLSearchParams,
  requestedTab: string | null,
): string | null {
  if (params.get('view') !== 'schedule') {
    return requestedTab;
  }
  if (requestedTab && requestedTab !== 'reports') {
    return requestedTab;
  }
  return 'admin';
}

function applyTabAlias(tabId: string | null | undefined): string | null {
  if (!tabId) {
    return null;
  }
  return APP_SHELL_TAB_ALIASES[tabId] || tabId;
}

export function resolveVisibleAppTab(
  requestedTab: string | null | undefined,
  currentUser: AuthAccountView | null | undefined,
  fallbackTab: string = APP_SHELL_FALLBACK_TAB,
  requestedSection: string | null = null,
  { authResolved = true }: AuthResolutionOptions = {},
): string {
  const visibleTabs = getVisibleAppTabs(currentUser);
  const visibleIds = new Set(visibleTabs.map((tab) => tab.id));
  const aliasedTab = applyTabAlias(requestedTab);
  if (aliasedTab && visibleIds.has(aliasedTab)) {
    return aliasedTab;
  }
  if (!authResolved && aliasedTab && APP_TAB_DEFINITION_MAP.has(aliasedTab)) {
    return aliasedTab;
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
  resolution: AuthResolutionOptions = {},
): AppShellLocation {
  const params = createSearchParams(search);
  const requestedSection = params.get(APP_SHELL_SECTION_QUERY_PARAM);
  const requestedTab = resolveLegacyReportScheduleTab(params, params.get(APP_SHELL_TAB_QUERY_PARAM));
  const tab = resolveVisibleAppTab(requestedTab, currentUser, fallbackTab, requestedSection, resolution);

  return {
    requestedSection,
    requestedTab,
    section: getAppTabDefinition(tab)?.sectionId || null,
    tab,
  };
}

interface ResolveHydratedDeepLinkOptions {
  bootSearch: string;
  bootTab: string;
  currentTab: string;
  currentUser: AuthAccountView | null | undefined;
  fallbackTab?: string;
}

// cng-agoy: lúc khởi động phiên chưa tải nên tab cần quyền bị hạ về tab dự phòng (URL bị viết lại).
// Khi phiên tải xong: trả tab + URL lúc khởi động để khôi phục, trừ khi người dùng đã tự chuyển tab
// hoặc tài khoản vẫn không có quyền.
export function resolveHydratedDeepLink({
  bootSearch,
  bootTab,
  currentTab,
  currentUser,
  fallbackTab = APP_SHELL_FALLBACK_TAB,
}: ResolveHydratedDeepLinkOptions): { tab: string; search: string } | null {
  const requestedTab = createSearchParams(bootSearch).get(APP_SHELL_TAB_QUERY_PARAM);
  if (!requestedTab || requestedTab === bootTab || currentTab !== bootTab) {
    return null;
  }
  const tab = parseAppShellLocation(bootSearch, currentUser, fallbackTab).tab;
  if (tab !== requestedTab) {
    return null;
  }
  return { tab, search: serializeAppShellLocation({ search: bootSearch, tab, currentUser, fallbackTab }) };
}

interface SerializeAppShellLocationOptions extends AuthResolutionOptions {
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
  authResolved = true,
}: SerializeAppShellLocationOptions = {}): string {
  const params = createSearchParams(search);
  const resolvedTab = resolveVisibleAppTab(tab, currentUser, fallbackTab, null, { authResolved });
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


/** Phần tham số thuộc nội dung một tab (mọi tham số trừ tab/section của shell), giữ nguyên thứ tự. */
export function extractTabContentParams(search: string | URLSearchParams | Record<string, string> | undefined): string {
  const params = createSearchParams(search);
  params.delete(APP_SHELL_TAB_QUERY_PARAM);
  params.delete(APP_SHELL_SECTION_QUERY_PARAM);
  return params.toString();
}

export interface TabShellWritePlan {
  memory: Record<string, string>;
  nextSearch: string;
  /** Phần lọc vừa được khôi phục từ bộ nhớ ('' = không có) — shell hiện cảnh báo "đang lọc". */
  restoredFilters?: string;
}

/** Tab con: importTab, importSection (Tờ khai), view (Báo cáo KPI), mstTab (Gán MST). Không phải lọc. */
export const REMEMBERED_SUBTAB_PARAMS: readonly string[] = ['importTab', 'importSection', 'view', 'mstTab'];

/**
 * Tham số được nhớ khi bật "Nhớ trạng thái trang" (Lan chọn 2026-12-07: tab con và lọc nhanh;
 * lần 2 cùng ngày: thêm kỳ/tháng nhưng CHỈ ở trang Tờ khai — REMEMBERED_PERIOD_PARAMS).
 * Ô tìm kiếm, trang số, panel đang mở… không nhớ — mở lại trang thì về mặc định.
 * Lọc nhanh: flags (dải số Tờ khai), state/changed (Gán MST), status/mine (Điểm cộng trừ), left (Tổ đội).
 */
export const REMEMBERED_STATE_PARAMS: readonly string[] = [
  ...REMEMBERED_SUBTAB_PARAMS,
  'flags',
  'state',
  'changed',
  'status',
  'mine',
  'left',
];

/** Kỳ của trang Tờ khai (tab `import`) — chỉ tab này nhớ kỳ. */
export const REMEMBERED_PERIOD_TAB = 'import';
export const REMEMBERED_PERIOD_PARAMS: readonly string[] = ['range', 'month', 'from', 'to'];

const monthKeyOf = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

/**
 * Lọc chuỗi search chỉ còn các tham số được nhớ (giữ thứ tự xuất hiện). `tab` = trang của chuỗi
 * search; chỉ trang Tờ khai giữ thêm kỳ. Tháng hiện tại là mặc định nên không cần nhớ (và không bị
 * coi là "đang lọc").
 */
export function pickRememberedParams(
  search: string | URLSearchParams | Record<string, string> | undefined,
  tab?: string | null,
  today: Date = new Date(),
): string {
  const params = createSearchParams(search);
  const withPeriod = tab === REMEMBERED_PERIOD_TAB;
  const hasRange = params.has('range');
  const kept = new URLSearchParams();
  for (const [key, value] of params) {
    if (REMEMBERED_STATE_PARAMS.includes(key)) {
      kept.append(key, value);
    } else if (withPeriod && REMEMBERED_PERIOD_PARAMS.includes(key)) {
      if (key === 'month' && !hasRange && value === monthKeyOf(today)) continue;
      kept.append(key, value);
    }
  }
  return kept.toString();
}

/** Phần "đang lọc" của các tham số được nhớ: bỏ tab con (tab con không làm ẩn dòng nào). */
export function filterPartOf(
  search: string | URLSearchParams | Record<string, string> | undefined,
  tab?: string | null,
  today: Date = new Date(),
): string {
  const params = new URLSearchParams(pickRememberedParams(search, tab, today));
  for (const key of REMEMBERED_SUBTAB_PARAMS) params.delete(key);
  return params.toString();
}

/** Kiểu điều hướng của lần tải trang (PerformanceNavigationTiming.type). */
export type ShellNavigationType = 'navigate' | 'reload' | 'back_forward' | 'prerender';

export interface PlanTabShellWriteOptions {
  /** Search hiện tại trên URL trước khi viết lại. */
  currentSearch: string;
  /** Tab shell đang active (đã resolve theo quyền). */
  activeTab: string;
  /** Tab active ngay trước đó; null khi vừa mở trang. */
  previousTab?: string | null;
  /** Bộ nhớ theo tab: tham số được nhớ (pickRememberedParams) của từng tab. */
  memory?: Record<string, string>;
  /** Người dùng đang bật "Nhớ trạng thái trang" trên trình duyệt này (mặc định bật — Lan đổi 2026-12-07). */
  remember?: boolean;
  /** Cách trang vừa được mở; chỉ có nghĩa khi previousTab là null (lần tải đầu). */
  navigationType?: ShellNavigationType;
  currentUser?: AuthAccountView | null;
  fallbackTab?: string;
  /** Ngày hôm nay (test cố định); tháng hiện tại không tính là lọc. */
  today?: Date;
  /** design 2.3: false khi phiên khởi động chưa tải xong — giữ tab được yêu cầu trên URL. */
  authResolved?: boolean;
}

/**
 * Quyết định chuỗi search mới khi shell đồng bộ URL theo tab active — "Nhớ trạng thái trang"
 * (Lan chọn 2026-12-07, thay cơ chế luôn-nhớ ngày 2026-12-05):
 * - TẮT: chuyển trang hay F5 đều về tab đầu, bộ lọc mặc định; không nhớ gì. Link chia
 *   sẻ có sẵn tham số và Back/Forward vẫn mở đúng chỗ.
 * - BẬT (mặc định từ 2026-12-07, lần 2): nhớ tab con + lọc nhanh của từng trang (REMEMBERED_STATE_PARAMS), kỳ của trang Tờ khai; quay lại trang, F5,
 *   hay mở lại trang không kèm tham số đều vào đúng chỗ đó. Link chia sẻ có tham số thắng bộ nhớ.
 */
export function planTabShellWrite({
  currentSearch,
  activeTab,
  previousTab = null,
  memory = {},
  remember = false,
  navigationType = 'navigate',
  currentUser,
  fallbackTab = APP_SHELL_FALLBACK_TAB,
  today = new Date(),
  authResolved = true,
}: PlanTabShellWriteOptions): TabShellWritePlan {
  const nextMemory: Record<string, string> = remember ? { ...memory } : {};
  const contentParams = extractTabContentParams(currentSearch);
  const urlTab = createSearchParams(currentSearch).get(APP_SHELL_TAB_QUERY_PARAM);
  // admin-area-upgrade D6: activeTab co the la id tab cu (alias) khi dieu huong bang lenh trong app —
  // canonical hoa de resolve quyen lam khoa bo nho nhat quan (tab thuong: resolved === activeTab).
  const resolvedActiveTab = resolveVisibleAppTab(activeTab, currentUser, fallbackTab, null, { authResolved });
  // restored = nội dung lấy từ bộ nhớ (không phải người dùng vừa gõ/bấm link) → báo phần lọc của
  // nó để shell hiện cảnh báo "đang lọc".
  const write = (content: string, restored: boolean): TabShellWritePlan => {
    if (remember) {
      nextMemory[resolvedActiveTab] = pickRememberedParams(content, resolvedActiveTab, today);
    }
    return {
      memory: nextMemory,
      nextSearch: serializeAppShellLocation({
        search: content ? `?${content}` : '',
        tab: activeTab,
        currentUser,
        fallbackTab,
        authResolved,
      }),
      restoredFilters: remember && restored ? filterPartOf(content, activeTab, today) : '',
    };
  };

  if (urlTab === activeTab) {
    const firstLoad = previousTab === null;
    if (firstLoad && navigationType === 'reload') {
      return write(remember ? pickRememberedParams(contentParams, activeTab, today) : '', true);
    }
    if (firstLoad && remember && contentParams === '') {
      return write(nextMemory[activeTab] || '', true);
    }
    if (remember) {
      nextMemory[activeTab] = pickRememberedParams(contentParams, activeTab, today);
    }
    return {
      memory: nextMemory,
      nextSearch: serializeAppShellLocation({ search: currentSearch, tab: activeTab, currentUser, fallbackTab, authResolved }),
      restoredFilters: '',
    };
  }

  if (remember && previousTab) {
    nextMemory[previousTab] = pickRememberedParams(contentParams, previousTab, today);
  }
  // Link cũ ?tab=reports&view=schedule chuyển sang mục Lịch gửi của Quản trị.
  if (urlTab === 'reports' && resolvedActiveTab === 'admin' && createSearchParams(currentSearch).get('view') === 'schedule') {
    return write('view=schedule', true);
  }
  // admin-area-upgrade D6 (design 2.2): URL tab cu alias ve admin — tiem view mac dinh;
  // noi dung alias thang bo nho (nguoi dung mo link co y dinh ro rang).
  const aliasContent = legacyAdminAliasContent(currentSearch, urlTab, activeTab, resolvedActiveTab);
  return write(aliasContent || (remember ? nextMemory[resolvedActiveTab] || '' : ''), true);
}

export interface PlanClearFiltersOptions {
  currentSearch: string;
  tab: string;
  memory?: Record<string, string>;
  today?: Date;
}

/**
 * Nút "Bỏ lọc" của dải cảnh báo: xoá phần lọc được nhớ (lọc nhanh, kỳ) khỏi URL và bộ nhớ của
 * đúng trang đó; giữ tab con và mọi tham số khác (panel đang mở…).
 */
export function planClearFilters({ currentSearch, tab, memory = {}, today = new Date() }: PlanClearFiltersOptions): TabShellWritePlan {
  const params = createSearchParams(currentSearch);
  const filterKeys = new Set(new URLSearchParams(filterPartOf(currentSearch, tab, today)).keys());
  for (const key of [...params.keys()]) {
    if (filterKeys.has(key) || (tab === REMEMBERED_PERIOD_TAB && REMEMBERED_PERIOD_PARAMS.includes(key))) {
      params.delete(key);
    }
  }
  const nextSearch = params.toString() ? `?${params.toString()}` : '';
  const nextMemory = { ...memory };
  if (tab in nextMemory) {
    nextMemory[tab] = pickRememberedParams(nextSearch, tab, today);
  }
  return { memory: nextMemory, nextSearch, restoredFilters: '' };
}

export interface PlanTabReselectOptions {
  /** Search hiện tại trên URL. */
  currentSearch: string;
  /** Tab đang mở vừa được click lại trên thanh điều hướng. */
  tab: string;
  memory?: Record<string, string>;
}

/**
 * Click lại mục điều hướng của tab đang mở = về trang gốc của tab đó: quên tham số đã nhớ của
 * tab và chỉ giữ tab/section trên URL. Bộ nhớ của các tab khác không đổi.
 */
export function planTabReselect({ currentSearch, tab, memory = {} }: PlanTabReselectOptions): TabShellWritePlan {
  const nextMemory: Record<string, string> = { ...memory };
  delete nextMemory[tab];

  const current = createSearchParams(currentSearch);
  const bare = new URLSearchParams();
  for (const key of [APP_SHELL_TAB_QUERY_PARAM, APP_SHELL_SECTION_QUERY_PARAM]) {
    const value = current.get(key);
    if (value) {
      bare.set(key, value);
    }
  }
  return { memory: nextMemory, nextSearch: '?' + bare.toString() };
}
