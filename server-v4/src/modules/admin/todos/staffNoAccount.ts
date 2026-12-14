// admin-area-upgrade B4 (design 5.2 row 8): nhan vien trong To doi chua co tai khoan.

import { formatCount, formatNamesList } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function staffNoAccount(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.listStaffWithoutAccount) {
    return null;
  }
  const names = await deps.listStaffWithoutAccount();
  if (!names || names.length === 0) {
    return null;
  }
  return {
    id: 'staff-no-account',
    level: 'todo',
    text: `${formatCount(names.length)} nhân viên trong Tổ đội chưa có tài khoản: ${formatNamesList(names)}`,
    action: {
      label: 'Tạo tài khoản',
      href: '?tab=admin&view=accounts&create=1',
      requires: ['accountManage'],
    },
  };
}
