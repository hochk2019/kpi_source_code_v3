// admin-area-upgrade B4 (design 5.2 row 5): phieu diem cho duyet.

import { formatCount } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function slipsPending(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.countPendingSlips) {
    return null;
  }
  const count = await deps.countPendingSlips();
  if (count <= 0) {
    return null;
  }
  return {
    id: 'slips-pending',
    level: 'todo',
    text: `${formatCount(count)} phiếu điểm chờ duyệt`,
    action: {
      label: 'Duyệt phiếu',
      href: '?tab=adjustments&status=pending',
      requires: ['adjustApprove'],
    },
  };
}
