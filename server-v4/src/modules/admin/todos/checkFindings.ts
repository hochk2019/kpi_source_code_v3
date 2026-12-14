// admin-area-upgrade B4 (design 5.2 row 12+ / 5.4): todos tu ket qua kiem tra du lieu ban dem.
// Chi map duoc 3 id co dinh cua 5.4; id la (neu co) bo qua vi khong co copy co dinh.

import { formatCount, formatNamesList } from './todoFormat.js';
import type { StoredCheckFinding, Todo, TodoRuleDeps } from './types.js';

function textOf(finding: StoredCheckFinding): { text: string; action: Todo['action'] } | null {
  const n = formatCount(finding.count);
  switch (finding.id) {
    case 'check-mst-departed':
      return {
        text: `${n} MST đang gán cho nhân viên đã nghỉ`,
        action: { label: 'Gán MST', href: '?tab=mst-hq', requires: ['mstEdit'] },
      };
    case 'check-decl-unknown-staff':
      return {
        text: `${n} tờ khai gán cho người không có trong Tổ đội: ${formatNamesList(finding.sample)}`,
        action: {
          label: 'Mở danh sách tờ khai',
          href: '?tab=import&importTab=list&range=all',
          requires: ['importEdit'],
        },
      };
    case 'check-slips-departed':
      return {
        text: `${n} phiếu điểm chờ duyệt của nhân viên đã nghỉ`,
        action: { label: 'Duyệt phiếu', href: '?tab=adjustments&status=pending', requires: ['adjustApprove'] },
      };
    default:
      return null;
  }
}

export async function checkFindings(deps: TodoRuleDeps): Promise<Todo[]> {
  if (!deps.readStoredCheckFindings) {
    return [];
  }
  const findings = await deps.readStoredCheckFindings();
  const todos: Todo[] = [];
  for (const finding of findings ?? []) {
    if (!finding || finding.count <= 0) {
      continue;
    }
    const mapped = textOf(finding);
    if (!mapped) {
      continue;
    }
    todos.push({
      id: finding.id,
      level: 'todo',
      text: mapped.text,
      action: mapped.action,
    });
  }
  return todos;
}
