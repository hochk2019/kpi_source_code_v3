// admin-area-upgrade B4 (design 5.2 row 6): nhom to khai trung so.

import { formatCount } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function declDuplicate(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.countDuplicateDeclarationGroups) {
    return null;
  }
  const count = await deps.countDuplicateDeclarationGroups();
  if (count <= 0) {
    return null;
  }
  return {
    id: 'decl-duplicate',
    level: 'todo',
    text: `${formatCount(count)} nhóm tờ khai trùng số`,
    action: {
      label: 'Xem tờ khai trùng',
      href: '?tab=import&importTab=list&range=all&flags=duplicate',
      requires: ['importEdit'],
    },
  };
}
