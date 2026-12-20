import {
  Command as CommandIcon,
  LogIn,
  LogOut,
  MoonStar,
  MonitorSmartphone,
  Settings2,
  Sun,
} from 'lucide-react';

import { emitCommand } from '@/lib/commandBus.js';
import { getVisibleAppTabs } from '@/lib/appShellNavigation';
import { resolveAdminViews } from '@/components/admin/adminAccess.js';
import { FRAME as ADMIN_FRAME_COPY } from '@/components/admin/adminCopy.js';
import { REPORT_VIEWS, REPORT_VIEW_LABELS } from '@/components/reporting/reportViews.js';

// admin-area-upgrade E3 (design 11.2): command center chi con dieu huong (tabs, cac muc Quan tri
// duoc phep, cac view Bao cao) + thao tac ca nhan (theme, doi mat khau, dang nhap/xuat).
// Ket qua tim kiem du lieu (to khai/doanh nghiep/nhan vien/tai khoan) do server tra ve — xem
// useCommandCenterState. Khong con pin/recent/usage, khong doc danh sach tai khoan phia client.

export const COMMAND_CENTER_GROUP_TITLES = Object.freeze({
  navigation: 'Đi tới',
  actions: 'Thao tác',
});

const ADMIN_VIEW_KEYWORDS = {
  status: ['tinh trang', 'he thong', 'suc khoe', 'status'],
  log: ['nhat ky', 'log', 'audit'],
  access: ['truy cap', 'phien', 'dang nhap', 'access'],
  accounts: ['tai khoan', 'nguoi dung', 'accounts'],
  backup: ['sao luu', 'khoi phuc', 'backup'],
  schedule: ['lich gui', 'bao cao', 'schedule'],
};

const REPORT_VIEW_KEYWORDS = {
  overview: ['bao cao', 'tong quan'],
  teams: ['bao cao', 'to doi', 'teams'],
  staff: ['bao cao', 'nhan vien', 'staff'],
  companies: ['bao cao', 'doanh nghiep', 'cong ty'],
  hq: ['bao cao', 'hai quan'],
  adjustments: ['bao cao', 'diem cong tru'],
};

function buildAdminViewCommands(currentUser) {
  const views = resolveAdminViews(currentUser?.permissions);
  const tabs = ADMIN_FRAME_COPY?.tabs || {};
  return views.map((view) => ({
    id: `navigate:admin:${view}`,
    group: 'navigation',
    label: `Quản trị: ${tabs[view] || view}`,
    description: 'Mở trang Quản trị đúng mục này',
    icon: CommandIcon,
    keywords: ['quan tri', 'admin', ...(ADMIN_VIEW_KEYWORDS[view] || [])],
    href: `?tab=admin&view=${view}`,
  }));
}

function buildReportViewCommands() {
  return REPORT_VIEWS.map((view) => ({
    id: `navigate:reports:${view}`,
    group: 'navigation',
    label: `Báo cáo: ${REPORT_VIEW_LABELS[view] || view}`,
    description: 'Mở trang Báo cáo KPI đúng view này',
    icon: CommandIcon,
    keywords: REPORT_VIEW_KEYWORDS[view] || ['bao cao'],
    href: `?tab=reports&view=${view}`,
  }));
}

export function buildCommandCenterCommands({
  currentUser,
  onRequestLogin,
  onRequestLogout,
  onRequestChangePassword,
  setTheme,
  themePreference,
}) {
  const isLoggedIn = Boolean(currentUser?.username && currentUser.username !== 'guest');
  const loginHandler = typeof onRequestLogin === 'function' ? onRequestLogin : () => {};
  const logoutHandler = typeof onRequestLogout === 'function' ? onRequestLogout : () => {};
  const changePasswordHandler =
    typeof onRequestChangePassword === 'function' ? onRequestChangePassword : () => {};
  const themeHandler = typeof setTheme === 'function' ? setTheme : () => {};

  const commands = [
    ...getVisibleAppTabs(currentUser).map((tab) => ({
      id: `navigate:${tab.id}`,
      group: 'navigation',
      label: tab.commandLabel || `Đi tới tab ${tab.label}`,
      description: tab.commandDescription || tab.tooltip,
      icon: tab.icon || CommandIcon,
      keywords: tab.commandKeywords || [],
      run: () => emitCommand('navigate:tab', { tab: tab.id }),
    })),
    ...buildAdminViewCommands(currentUser),
    ...buildReportViewCommands(),
    {
      id: 'display:theme-light',
      group: 'actions',
      label: 'Chuyển sang giao diện sáng',
      description: 'Tông sáng phù hợp môi trường văn phòng',
      icon: Sun,
      keywords: ['theme', 'giao dien', 'light'],
      run: () => themeHandler('light'),
      hidden: themePreference === 'light',
    },
    {
      id: 'display:theme-dark',
      group: 'actions',
      label: 'Chuyển sang giao diện tối',
      description: 'Giảm chói mắt khi làm việc ban đêm',
      icon: MoonStar,
      keywords: ['theme', 'dark', 'toi'],
      run: () => themeHandler('dark'),
      hidden: themePreference === 'dark',
    },
    {
      id: 'display:theme-system',
      group: 'actions',
      label: 'Theo dõi theme của Windows',
      description: 'Tự đồng bộ với chế độ sáng/tối của hệ điều hành',
      icon: MonitorSmartphone,
      keywords: ['theme', 'system'],
      run: () => themeHandler('system'),
      hidden: themePreference === 'system',
    },
    {
      id: 'display:theme-contrast',
      group: 'actions',
      label: 'Bật theme tương phản cao',
      description: 'Tăng độ tương phản, hỗ trợ người khiếm thị',
      icon: CommandIcon,
      keywords: ['theme', 'high contrast', 'tương phản'],
      run: () => themeHandler('high-contrast'),
      hidden: themePreference === 'high-contrast',
    },
  ];

  if (isLoggedIn) {
    commands.push(
      {
        id: 'account:change-password',
        group: 'actions',
        label: 'Đổi mật khẩu đăng nhập',
        description: 'Tăng cường bảo mật cho tài khoản nội bộ',
        icon: Settings2,
        keywords: ['mat khau', 'bao mat'],
        run: changePasswordHandler,
      },
      {
        id: 'account:logout',
        group: 'actions',
        label: 'Đăng xuất khỏi hệ thống',
        description: 'Kết thúc phiên làm việc hiện tại',
        icon: LogOut,
        keywords: ['dang xuat', 'logout'],
        run: logoutHandler,
      },
    );
  } else {
    commands.push({
      id: 'account:login',
      group: 'actions',
      label: 'Đăng nhập quản trị',
      description: 'Mở hộp thoại đăng nhập tài khoản admin',
      icon: LogIn,
      keywords: ['dang nhap', 'admin'],
      run: loginHandler,
    });
  }

  return commands.filter((command) => !command.hidden);
}
