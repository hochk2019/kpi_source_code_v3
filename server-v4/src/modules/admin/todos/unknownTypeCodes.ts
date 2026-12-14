// admin-area-upgrade B4 (design 5.2 row 7): loai hinh chua co trong quy tac KPI.
// Danh sach ma hien toi da 3 roi 'và {k} khác' theo nguyen tac chung cua 5.2.

import { formatCount, formatNamesList } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function unknownTypeCodes(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.readUnknownTypeCodes) {
    return null;
  }
  const codes = await deps.readUnknownTypeCodes();
  if (!codes || codes.length === 0) {
    return null;
  }
  return {
    id: 'unknown-type-codes',
    level: 'todo',
    text: `${formatCount(codes.length)} loại hình chưa có trong quy tắc KPI: ${formatNamesList(codes)}`,
    action: {
      label: 'Thêm vào quy tắc',
      href: '?tab=rules',
      requires: ['rulesEdit'],
    },
  };
}
