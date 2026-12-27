// admin-area-upgrade B1 (design 2.1): ban sao phia server cua resolveAdminViews.
// Phai khop nguyen van voi src/components/admin/adminAccess.js phia client —
// mot quyen chi "bat" khi la boolean that (=== true), khong nhan chuoi hay so.

export const ADMIN_VIEW_IDS = ['status', 'log', 'access', 'accounts', 'backup', 'schedule', 'email-accounts', 'assistant'] as const;

export type AdminViewId = (typeof ADMIN_VIEW_IDS)[number];

export function resolveAdminViews(
  permissions: Record<string, unknown> | null | undefined,
): AdminViewId[] {
  const p = permissions ?? {};
  const on = (key: string) => p[key] === true;
  const views: AdminViewId[] = [];
  if (on('dataHealthView') || on('dataHealthManage') || on('accountManage')) views.push('status');
  if (on('auditView') || on('accountManage')) views.push('log');
  if (on('accountManage')) views.push('access', 'accounts');
  if (on('dataHealthManage') || on('accountManage')) views.push('backup');
  if (on('reportsSchedule') || on('accountManage')) views.push('schedule');
  if (on('accountManage')) views.push('email-accounts');
  if (on('accountManage')) views.push('assistant');
  return views;
}
