/**
 * Sau khi ghi nguyên roster bằng đường cũ: lập kế hoạch chỉnh các khoảng team_memberships
 * cho khớp với danh sách nhân viên đang làm (design mục 4.5, spec team-roster-upgrade).
 * Thuần: không database, không đồng hồ — `today` do caller truyền vào.
 */
import { dayBefore } from '../mst-assignments/mstPeriodRules.js';

export type ReconcileMember = { rowId: string; teamRowId: string };
export type ReconcilePeriod = {
  id: string;
  memberRowId: string;
  teamRowId: string;
  from: string | null;
  to: string | null;
};
export type ReconcileOps = {
  close: Array<{ id: string; to: string }>;
  remove: string[];
  insert: Array<{ memberRowId: string; teamRowId: string; from: string | null }>;
};

export function planMembershipReconcile(
  members: ReconcileMember[],
  periods: ReconcilePeriod[],
  today: string,
): ReconcileOps {
  const close: ReconcileOps['close'] = [];
  const remove: ReconcileOps['remove'] = [];
  const insert: ReconcileOps['insert'] = [];
  for (const member of members || []) {
    const own = (periods || []).filter((p) => p && p.memberRowId === member.rowId);
    if (own.length === 0) {
      insert.push({ memberRowId: member.rowId, teamRowId: member.teamRowId, from: null });
      continue;
    }
    const open = own.find((p) => p.to === null);
    if (!open) {
      insert.push({ memberRowId: member.rowId, teamRowId: member.teamRowId, from: today });
      continue;
    }
    if (open.teamRowId === member.teamRowId) continue;
    if (open.from === null || open.from < today) {
      close.push({ id: open.id, to: dayBefore(today) });
    } else {
      remove.push(open.id);
    }
    insert.push({ memberRowId: member.rowId, teamRowId: member.teamRowId, from: today });
  }
  return { close, remove, insert };
}
