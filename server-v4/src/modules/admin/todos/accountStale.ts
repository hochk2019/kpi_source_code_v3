// admin-area-upgrade B4 (design 5.2 row 10): tai khoan 90 ngay chua dang nhap.

import { formatCount, formatNamesList } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function accountStale(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.listStaleAccounts) {
    return null;
  }
  const usernames = await deps.listStaleAccounts();
  if (!usernames || usernames.length === 0) {
    return null;
  }
  return {
    id: 'account-stale',
    level: 'todo',
    text: `${formatCount(usernames.length)} tài khoản 90 ngày chưa đăng nhập: ${formatNamesList(usernames)}`,
    action: {
      label: 'Xem tài khoản',
      href: '?tab=admin&view=accounts',
      requires: ['accountManage'],
    },
  };
}
