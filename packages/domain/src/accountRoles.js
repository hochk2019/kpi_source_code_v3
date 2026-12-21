export const ACCOUNT_PERMISSION_KEYS = Object.freeze([
  'importUpload',
  'importEdit',
  'syncManage',
  'alertsManage',
  'mstEdit',
  'teamsEdit',
  'rulesEdit',
  'adjustSubmit',
  'adjustApprove',
  'adjustOverridePoints',
  'adjustManageTypes',
  'reportsExport',
  'reportsSchedule',
  'dataHealthView',
  'auditView',
  'dataOverride',
  'dataHealthManage',
  'accountManage',
  'aiUse',
]);

export const DEFAULT_ROLE = 'staff';

export const TEAM_LEAD_ROLE = 'lead';

export const MANAGER_ROLE = 'manager';

export const ADMIN_ROLE = 'admin';

const ROLE_PERMISSION_TEMPLATES = Object.freeze({
  [DEFAULT_ROLE]: Object.freeze({
    importUpload: false,
    importEdit: false,
    syncManage: false,
    alertsManage: false,
    mstEdit: false,
    teamsEdit: false,
    rulesEdit: false,
    adjustSubmit: true,
    adjustApprove: false,
    adjustOverridePoints: false,
    adjustManageTypes: false,
    reportsExport: true,
    reportsSchedule: false,
    dataHealthView: false,
    auditView: false,
    dataOverride: false,
    dataHealthManage: false,
    accountManage: false,
    aiUse: false,
  }),
  [TEAM_LEAD_ROLE]: Object.freeze({
    importUpload: false,
    importEdit: true,
    syncManage: false,
    alertsManage: true,
    mstEdit: true,
    teamsEdit: true,
    rulesEdit: false,
    adjustSubmit: true,
    adjustApprove: true,
    adjustOverridePoints: false,
    adjustManageTypes: false,
    reportsExport: true,
    reportsSchedule: false,
    dataHealthView: true,
    auditView: true,
    dataOverride: false,
    dataHealthManage: false,
    accountManage: false,
    aiUse: false,
  }),
  [MANAGER_ROLE]: Object.freeze({
    importUpload: true,
    importEdit: true,
    syncManage: true,
    alertsManage: true,
    mstEdit: true,
    teamsEdit: true,
    rulesEdit: true,
    adjustSubmit: true,
    adjustApprove: true,
    adjustOverridePoints: true,
    adjustManageTypes: true,
    reportsExport: true,
    reportsSchedule: false,
    dataHealthView: true,
    auditView: true,
    dataOverride: false,
    dataHealthManage: false,
    accountManage: false,
    aiUse: false,
  }),
  [ADMIN_ROLE]: Object.freeze({
    importUpload: true,
    importEdit: true,
    syncManage: true,
    alertsManage: true,
    mstEdit: true,
    teamsEdit: true,
    rulesEdit: true,
    adjustSubmit: true,
    adjustApprove: true,
    adjustOverridePoints: true,
    adjustManageTypes: true,
    reportsExport: true,
    reportsSchedule: true,
    dataHealthView: true,
    auditView: true,
    dataOverride: true,
    dataHealthManage: true,
    accountManage: true,
    aiUse: true,
  }),
});

export const ROLE_LABELS = Object.freeze({
  [DEFAULT_ROLE]: 'Nhân viên',
  [TEAM_LEAD_ROLE]: 'Trưởng nhóm',
  [MANAGER_ROLE]: 'Quản lý',
  [ADMIN_ROLE]: 'Quản trị viên',
});

// design 3.1: nhan quyen tieng Viet (cau nhat ky, chi tiet nhat ky phia may chu).
export const PERMISSION_LABELS = Object.freeze({
  importUpload: 'Tải file Excel tờ khai',
  importEdit: 'Sửa và gán tờ khai',
  syncManage: 'Đồng bộ ECUS',
  alertsManage: 'Rà soát tờ khai và xử lý cảnh báo',
  mstEdit: 'Sửa gán MST và đại lý',
  teamsEdit: 'Sửa tổ đội',
  rulesEdit: 'Sửa quy tắc KPI',
  adjustSubmit: 'Gửi phiếu điểm',
  adjustApprove: 'Duyệt phiếu điểm',
  adjustOverridePoints: 'Ghi đè điểm chuẩn',
  adjustManageTypes: 'Quản lý danh mục phiếu điểm',
  reportsExport: 'Xuất báo cáo',
  reportsSchedule: 'Đặt lịch gửi báo cáo',
  dataHealthView: 'Xem tình trạng hệ thống',
  auditView: 'Xem nhật ký',
  dataOverride: 'Thao tác dữ liệu nâng cao',
  dataHealthManage: 'Sao lưu và khôi phục dữ liệu',
  accountManage: 'Quản lý tài khoản và phân quyền',
  aiUse: 'Dùng trợ lý AI',
});

export function normalizeRoleKey(role) {
  const raw = typeof role === 'string' ? role.trim().toLowerCase() : '';
  if (raw && ROLE_PERMISSION_TEMPLATES[raw]) {
    return raw;
  }
  return DEFAULT_ROLE;
}

export function resolveRoleTemplate(role) {
  const key = normalizeRoleKey(role);
  return ROLE_PERMISSION_TEMPLATES[key] || ROLE_PERMISSION_TEMPLATES[DEFAULT_ROLE];
}

export function getPermissionTemplate(role) {
  const template = resolveRoleTemplate(role);
  const permissions = {};
  for (const key of ACCOUNT_PERMISSION_KEYS) {
    if (key === 'reportsExport') {
      permissions[key] = template[key] !== false;
    } else {
      permissions[key] = !!template[key];
    }
  }
  return permissions;
}

export function listRoleOptions() {
  return Object.keys(ROLE_LABELS).map((value) => ({
    value,
    label: ROLE_LABELS[value],
  }));
}

export function isAdminRole(role) {
  return normalizeRoleKey(role) === ADMIN_ROLE;
}

export function clonePermissions(permissions) {
  const result = {};
  for (const key of ACCOUNT_PERMISSION_KEYS) {
    result[key] = permissions?.[key] === true;
    if (key === 'reportsExport') {
      result[key] = permissions?.[key] !== false;
    }
  }
  return result;
}

export function mergePermissions(baseRole, overrides = {}) {
  const base = getPermissionTemplate(baseRole);
  const merged = { ...base };
  if (overrides && typeof overrides === 'object') {
    for (const key of ACCOUNT_PERMISSION_KEYS) {
      if (key === 'reportsExport') {
        if (overrides[key] === false) {
          merged[key] = false;
        } else if (overrides[key] === true) {
          merged[key] = true;
        }
      } else if (overrides[key] !== undefined) {
        merged[key] = !!overrides[key];
      }
    }
  }
  return merged;
}
