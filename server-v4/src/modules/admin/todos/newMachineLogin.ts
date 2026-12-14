// admin-area-upgrade B4 (design 5.2 row 11): may la dang nhap lan dau trong 24h.
// Text dung cap dau tien (ten may neu co, khong thi ip); nhieu hon 1 cap thi them 'và {k} lần khác'.

import { formatCount } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function newMachineLogin(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.listNewMachineLogins) {
    return null;
  }
  const pairs = await deps.listNewMachineLogins();
  if (!pairs || pairs.length === 0) {
    return null;
  }
  const first = pairs[0];
  const machine = first.machineName || first.ip;
  const tail = pairs.length > 1 ? ` và ${pairs.length - 1} lần khác` : '';
  return {
    id: 'new-machine-login',
    level: 'todo',
    text: `${formatCount(pairs.length)} máy lạ đăng nhập lần đầu: ${machine}, tài khoản ${first.username}${tail}`,
    action: {
      label: 'Xem truy cập',
      href: '?tab=admin&view=access&mode=logins',
      requires: ['accountManage'],
    },
  };
}
