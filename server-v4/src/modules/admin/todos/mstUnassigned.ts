// admin-area-upgrade B4 (design 5.2 row 4): MST chua co nguoi phu trach.

import { formatCount } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function mstServiceReview(deps: TodoRuleDeps): Promise<Todo | null> {
  const count = await deps.countServiceDeclarations?.();
  if (!count) return null;
  return {
    id: 'mst-service-review',
    level: 'todo',
    text: `${formatCount(count)} MST chỉ làm dịch vụ có tờ khai`,
    action: {
      label: 'Kiểm tra vai trò',
      href: '?section=operations&tab=mst-hq&mstTab=mst&state=review',
      requires: ['mstEdit'],
    },
  };
}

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
