import { normalizeRoleKey } from '../../../packages/domain/src/accountRoles.js';

export type ImportWorkspaceTabId = 'list' | 'import' | 'history' | 'settings';

export interface ImportWorkspaceAccess {
  canViewList: boolean;
  canEditRows: boolean;
  canEditReviewedRows: boolean;
  canHardDelete: boolean;
  canUploadFile: boolean;
  canSyncEcus: boolean;
  canViewHistory: boolean;
  canViewAllHistory: boolean;
  canManageSources: boolean;
  canManageAlerts: boolean;
  canReviewRows: boolean;
  visibleTabs: ImportWorkspaceTabId[];
}

type AccessUser = { role?: string; permissions?: Record<string, unknown> } | null | undefined;

/** Nơi duy nhất suy quyền của khu Nhập liệu tờ khai; mô phỏng rule server. */
export function resolveImportWorkspaceAccess(user: AccessUser): ImportWorkspaceAccess {
  if (!user) {
    return {
      canViewList: false, canEditRows: false, canEditReviewedRows: false, canHardDelete: false,
      canUploadFile: false, canSyncEcus: false, canViewHistory: false, canViewAllHistory: false,
      canManageSources: false, canManageAlerts: false, canReviewRows: false, visibleTabs: [],
    };
  }
  const permissions = user.permissions ?? {};
  const has = (key: string): boolean => permissions[key] === true;
  const roleKey = normalizeRoleKey(user.role);

  const canUploadFile = has('importUpload') || has('syncManage');
  // Server: syncManage + vai trò admin/manager (ecusBridgeAccess.ts:76-79).
  const canSyncEcus = has('syncManage') && (roleKey === 'admin' || roleKey === 'manager');
  const canViewHistory = has('syncManage') || has('importUpload');
  const canManageSources = canSyncEcus;
  const canManageAlerts = has('alertsManage');

  const visibleTabs: ImportWorkspaceTabId[] = ['list'];
  if (canUploadFile || canSyncEcus) visibleTabs.push('import');
  if (canViewHistory) visibleTabs.push('history');
  if (canManageSources || canManageAlerts) visibleTabs.push('settings');

  return {
    canViewList: true,
    canEditRows: has('importEdit') || has('accountManage'),
    canEditReviewedRows: has('accountManage'),
    canHardDelete: has('accountManage'),
    canUploadFile,
    canSyncEcus,
    canViewHistory,
    canViewAllHistory: has('syncManage'),
    canManageSources,
    canManageAlerts,
    canReviewRows: has('alertsManage'),
    visibleTabs,
  };
}
