/**
 * Simple i18n utility for the KPI system
 * Supports Vietnamese (default) and can be extended for other languages
 *
 * @example
 * import { t } from '@/lib/i18n.js';
 * t('app.login'); // "Đăng nhập"
 */

const translations = {
  vi: {
    // Notification (admin-area-upgrade E2, copy 10.7)
    'notification.title': 'Việc cần bạn xử lý',
    'notification.ariaLabel': 'Việc cần bạn xử lý, {count} mục',
    'notification.empty': 'Không có việc nào đang chờ bạn.',
    'notification.systemStatus': 'Xem tình trạng hệ thống',
    'notification.scopeNote': 'Chuông chỉ hiện việc thuộc quyền của bạn.',

    // Rules Editor
    'rules.readOnly.title': 'Chế độ chỉ đọc',
    'rules.readOnly.desc': 'Bạn không có quyền chỉnh sửa quy tắc KPI. Chỉ có thể xem và kiểm thử.',
    'rules.error.formatHistory': 'Không thể định dạng thời gian lịch sử quy tắc',

    // Report Viewer
    'report.rule.activeBadge': 'Đang áp dụng',
    'report.rule.perDeclaration': 'theo ngày tờ khai',
    'report.rule.defaultName': 'Bộ quy tắc',
    'report.rule.activeLabel': 'Bộ đang áp dụng:',
    'report.unit.points': 'điểm',
    'report.unit.declarations': 'tờ khai',
    'report.section.explorerAria': 'Khám phá phạm vi báo cáo KPI',
    'report.notes.kpiCalculation': 'Điểm tự động tính theo bộ quy tắc hiện hành khi import, cộng dồn theo nhân viên và tổ đội.',

    // KPI Calculator (Shell)
    'shell.loading': 'Đang tải {module}',

    // App Shell Frame
    'shell.defaultTabLabel': 'Bảng điều hành KPI',
    'shell.nav.ariaLabel': 'Điều hướng ứng dụng',
    'shell.nav.openMenu': 'Mở menu',
    'shell.hero.commandCenterAriaLabel': 'Tìm tờ khai, doanh nghiệp, nhân viên (Ctrl K)',
    'shell.background.ariaLabel': 'Trạng thái tác vụ nền',
    'shell.background.activeCount': 'Đang xử lý {count} tác vụ nền',

    // Unsaved changes navigation guard (Req 5.1)
    'unsaved.title': 'Thay đổi chưa được lưu',
    'unsaved.message': 'Bạn có thay đổi chưa được lưu. Nếu rời đi, các thay đổi này sẽ bị mất. Bạn có chắc chắn muốn tiếp tục?',
    'unsaved.confirm': 'Rời đi',

    // MST & HQ container permission banners
    'mstHq.readonly.mst': 'Chế độ xem MST',
    'mstHq.readonly.mstDesc': 'Bạn chỉ có thể xem thông tin gán MST, không thể chỉnh sửa.',
    'mstHq.readonly.hq': 'Chế độ xem Đại lý HQ',
    'mstHq.readonly.hqDesc': 'Bạn chỉ có thể xem thông tin đại lý HQ, không thể chỉnh sửa.',

    // Login (admin-area-upgrade E1, design 10.8 — copy co dinh)
    'login.title': 'Đăng nhập hệ thống KPI',
    'login.subtitle': 'Golden Logistics. Chưa có tài khoản thì báo quản trị viên cấp.',
    'login.username': 'Tên đăng nhập',
    'login.usernamePlaceholder': 'Ví dụ: lan.dt…',
    'login.password': 'Mật khẩu',
    'login.showPassword': 'Hiện',
    'login.hidePassword': 'Ẩn',
    'login.submit': 'Đăng nhập',
    'login.submitting': 'Đang đăng nhập…',
    'login.cancel': 'Hủy',
    'login.guestLink': 'Xem không cần đăng nhập',
    'login.errorRequired': 'Nhập tên đăng nhập và mật khẩu.',
    'login.error': 'Không đăng nhập được',

    // Change Password (admin-area-upgrade E1, design 10.8 — copy co dinh)
    'changePassword.title': 'Đổi mật khẩu',
    'changePassword.forcedTitle': 'Đổi mật khẩu trước khi tiếp tục',
    'changePassword.forcedBody': 'Mật khẩu hiện tại do quản trị viên cấp. Đặt mật khẩu của riêng bạn để dùng tiếp.',
    'changePassword.currentPassword': 'Mật khẩu hiện tại',
    'changePassword.newPassword': 'Mật khẩu mới',
    'changePassword.newPasswordHint': 'Ít nhất 8 ký tự, khác mật khẩu hiện tại.',
    'changePassword.confirmPassword': 'Nhập lại mật khẩu mới',
    'changePassword.cancel': 'Hủy',
    'changePassword.logout': 'Đăng xuất',
    'changePassword.update': 'Đổi mật khẩu',
    'changePassword.updating': 'Đang xử lý…',
    'changePassword.invalidSession': 'Phiên đăng nhập không hợp lệ',
    'changePassword.passwordMismatch': 'Hai lần nhập mật khẩu mới không giống nhau.',
    'changePassword.sameAsCurrent': 'Mật khẩu mới phải khác mật khẩu hiện tại.',
    'changePassword.success': 'Đã đổi mật khẩu.',
    'changePassword.error': 'Không thể đổi mật khẩu',

    // Command Center — admin-area-upgrade E3 (copy 10.7)
    'command.triggerPlaceholder': 'Tìm tờ khai, doanh nghiệp, nhân viên…',
    'command.inputPlaceholder': 'Gõ số tờ khai, MST, tên doanh nghiệp, tên nhân viên, tên trang…',
    'command.searchAria': 'Tìm tờ khai, doanh nghiệp, nhân viên',
    'command.inputAria': 'Ô tìm kiếm tờ khai, doanh nghiệp, nhân viên',
    'command.dialogTitle': 'Tìm kiếm nhanh',
    'command.searching': 'Đang tìm…',
    'command.empty': 'Không tìm thấy "{q}". Thử gõ số tờ khai, MST hoặc tên.',
    'command.footer': 'Enter để mở, Esc để đóng. Kết quả theo quyền của bạn.',
    'command.group.declaration': 'Tờ khai',
    'command.group.company': 'Doanh nghiệp',
    'command.group.staff': 'Nhân viên',
    'command.group.account': 'Tài khoản',
    'command.group.navigation': 'Đi tới',
    'command.group.actions': 'Thao tác',
    'command.hint.declaration': 'Mở chi tiết tờ khai',
    'command.hint.company': 'Mở trong Gán MST',
    'command.hint.staff': 'Mở báo cáo nhân viên',
    'command.hint.account': 'Mở tài khoản',
    'command.hint.navigation': 'Mở trang',

    // Theme Toggle
    'theme.system': 'Theo hệ thống',
    'theme.systemDesc': 'Tự điều chỉnh theo thiết lập của Windows/macOS',
    'theme.light': 'Giao diện sáng',
    'theme.lightDesc': 'Nền sáng, phù hợp văn phòng, dễ in ấn',
    'theme.dark': 'Giao diện tối',
    'theme.darkDesc': 'Giảm chói mắt khi làm việc ban đêm',
    'theme.highContrast': 'Tương phản cao',
    'theme.highContrastDesc': 'Độ tương phản đậm, hỗ trợ người suy giảm thị lực',
    'theme.ariaLabel': 'Thay đổi theme giao diện',
    'theme.chooseStyle': 'Chọn phong cách hiển thị',
    'theme.brandPalette': 'Bảng màu thương hiệu',
    'theme.active': 'Đang dùng',
    'theme.rememberPageState': 'Nhớ trạng thái trang',
    'theme.rememberPageStateDesc': 'Mở lại trang sẽ vào đúng tab, bộ lọc nhanh và kỳ của trang Tờ khai lần trước. Chỉ áp dụng trên trình duyệt này.',
    'theme.rememberPageStateOn': 'Đã bật nhớ trạng thái trang',
    'theme.rememberPageStateOff': 'Đã tắt nhớ trạng thái trang',
    'shell.restoredFilters.message': 'Trang đang dùng bộ lọc của lần trước — có thể không hiện đủ dữ liệu.',
    'shell.restoredFilters.clear': 'Bỏ lọc',
    'shell.restoredFilters.dismiss': 'Đóng thông báo',

    // App Shell
    'app.skipToContent': 'Bỏ qua tới nội dung chính',
    'app.guestNotice': 'Đang xem với quyền hạn giới hạn (khách).',
    'app.changePassword': 'Đổi mật khẩu',
    'app.logout': 'Đăng xuất',
    'app.login': 'Đăng nhập',
    'app.loadingDashboard': 'Đang tải dữ liệu...',
  },
};

let currentLocale = 'vi';

/**
 * Get translation for a key
 * @param {string} key - Translation key (dot notation)
 * @param {object} params - Replacement parameters
 * @returns {string} Translated string or key if not found
 */
export function t(key, params = {}) {
  const locale = translations[currentLocale];

  // Fast path: flat dotted key lookup (translations stored as 'a.b.c': 'value')
  if (locale && typeof locale === 'object' && key in locale && typeof locale[key] === 'string') {
    return locale[key].replace(/\{(\w+)\}/g, (match, paramKey) => {
      return params[paramKey] !== undefined ? String(params[paramKey]) : match;
    });
  }

  // Slow path: nested key walk (translations stored as { a: { b: { c: 'value' } } })
  const keys = key.split('.');
  let value = locale;

  for (const k of keys) {
    if (value && typeof value === 'object' && k in value) {
      value = value[k];
    } else {
      return key; // Return key as fallback
    }
  }

  if (typeof value !== 'string') {
    return key;
  }

  // Replace parameters {key} with values
  return value.replace(/\{(\w+)\}/g, (match, paramKey) => {
    return params[paramKey] !== undefined ? String(params[paramKey]) : match;
  });
}

/**
 * Set current locale
 * @param {string} locale - Locale code (e.g., 'vi', 'en')
 */
export function setLocale(locale) {
  if (locale in translations) {
    currentLocale = locale;
  }
}

/**
 * Get current locale
 * @returns {string} Current locale code
 */
export function getLocale() {
  return currentLocale;
}

/**
 * Add or extend translations for a locale
 * @param {string} locale - Locale code
 * @param {object} newTranslations - Translations object to merge
 */
export function addTranslations(locale, newTranslations) {
  if (!translations[locale]) {
    translations[locale] = {};
  }
  Object.assign(translations[locale], newTranslations);
}
