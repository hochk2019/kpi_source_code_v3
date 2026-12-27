// admin-area-upgrade D1 (design 2.1): muc nao cua trang Quan tri hien voi bo quyen nao.
// Ban client cua cung bang voi server (server-v4/src/modules/admin/adminAccess.ts).

export const ADMIN_VIEW_IDS = ['status', 'log', 'access', 'accounts', 'backup', 'schedule', 'email-accounts', 'assistant'];

export function resolveAdminViews(permissions) {
  const p = permissions || {};
  const on = (key) => p[key] === true;
  const views = [];
  if (on('dataHealthView') || on('dataHealthManage') || on('accountManage')) views.push('status');
  if (on('auditView') || on('accountManage')) views.push('log');
  if (on('accountManage')) views.push('access', 'accounts');
  if (on('dataHealthManage') || on('accountManage')) views.push('backup');
  if (on('reportsSchedule') || on('accountManage')) views.push('schedule');
  if (on('accountManage')) views.push('email-accounts');
  // spec ai-assistant: cài đặt trợ lý AI chỉ dành cho người quản lý tài khoản.
  if (on('accountManage')) views.push('assistant');
  return views;
}

// design 2.4: view la hoac khong duoc phep → muc dau tien duoc phep; khong co muc nao → null.
export function resolveAdminView(requested, views) {
  if (!views || views.length === 0) return null;
  return views.includes(requested) ? requested : views[0];
}
