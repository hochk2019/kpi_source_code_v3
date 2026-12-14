// admin-area-upgrade B4 (design 5.2 row 9): tai khoan active gan voi nhan vien da nghi.

import { formatCount, formatNamesList } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function accountDeparted(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.listDepartedAccounts) {
    return null;
  }
  const usernames = await deps.listDepartedAccounts();
  if (!usernames || usernames.length === 0) {
    return null;
  }
  return {
    id: 'account-departed',
    level: 'todo',
    text: `${formatCount(usernames.length)} tài khoản gắn với nhân viên đã nghỉ: ${formatNamesList(usernames)}`,
    action: {
      label: 'Xem tài khoản',
      href: '?tab=admin&view=accounts',
      requires: ['accountManage'],
    },
  };
}
