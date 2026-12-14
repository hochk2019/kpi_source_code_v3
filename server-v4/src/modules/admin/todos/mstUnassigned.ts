// admin-area-upgrade B4 (design 5.2 row 4): MST chua co nguoi phu trach.

import { formatCount } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function mstUnassigned(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.countUnassignedMst) {
    return null;
  }
  const count = await deps.countUnassignedMst();
  if (count <= 0) {
    return null;
  }
  return {
    id: 'mst-unassigned',
    level: 'todo',
    text: `${formatCount(count)} MST chưa có người phụ trách`,
    action: {
      label: 'Gán MST',
      href: '?tab=mst-hq',
      requires: ['mstEdit'],
    },
  };
}
