// admin-area-upgrade B4 (design 5.2 row 3): to khai chua gan nhan vien.

import { formatCount } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function declNoStaff(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.countDeclarationsWithoutStaff) {
    return null;
  }
  const count = await deps.countDeclarationsWithoutStaff();
  if (count <= 0) {
    return null;
  }
  return {
    id: 'decl-no-staff',
    level: 'todo',
    text: `${formatCount(count)} tờ khai chưa gán nhân viên`,
    action: {
      label: 'Mở danh sách tờ khai',
      href: '?tab=import&importTab=list&range=all&flags=noStaff',
      requires: ['importEdit'],
    },
  };
}
