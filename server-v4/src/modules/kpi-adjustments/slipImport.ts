// Chấm điểm cả tổ và nhập từ Excel (spec kpi-adjustments-upgrade, design 4.5 va 4.6).
// Thuần: không đọc đồng hồ, không I/O — service truyền rows sống, settings, timeline, today.

import { GRADE_CATEGORIES, resolveSlipUnits } from '../../../../packages/domain/src/slipPoints.js';
import { lastDayOfMonth, resolveTeamMember, type TeamTimeline } from '../../../../packages/domain/src/teamTimeline.js';
import { normalizeName } from '../../../../packages/domain/src/reportingLegacySupport.js';

import type { KpiAdjustmentActor } from './kpiAdjustmentsStore.js';

type GradeEntry = { staffName?: unknown; category?: unknown; grade?: unknown };

export type GradeAction =
  | { type: 'skip' }
  | { type: 'create'; staffName: string; teamName: string; category: string; month: string; grade: number }
  | { type: 'update'; id: string; grade: number; wasPending: boolean }
  | { type: 'delete'; id: string };

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

// design 4.5 muc 1: month theo kiem tra 3 va 4 cua 3.2; moi dong kiem tieu chi, nhan vien,
// muc chấm, trùng nhau — loi dau tien thang, tra { ok: false, message }.
export function planGradeEntries(input: {
  month: unknown;
  entries: GradeEntry[];
  rows: Record<string, unknown>[];
  settings: unknown;
  timeline: TeamTimeline;
  today: string;
  actor: KpiAdjustmentActor;
}): { ok: false; message: string } | { ok: true; actions: GradeAction[] } {
  const month = str(input.month);
  if (!MONTH_RE.test(month)) return { ok: false, message: 'Tháng tính điểm phải có dạng yyyy-mm.' };
  if (month > input.today.slice(0, 7)) return { ok: false, message: 'Tháng tính điểm không được sau tháng hiện tại.' };

  const lastDay = lastDayOfMonth(month);
  const rows = Array.isArray(input.rows) ? input.rows : [];
  const entries = Array.isArray(input.entries) ? input.entries : [];

  // Kiểm toàn bộ trước: một dòng hỏng thì không viết gì (design 4.5 muc 1).
  const seen = new Map<string, number>();
  const resolvedEntries: { staffName: string; teamName: string; category: string; grade: number | null }[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const n = index + 1;
    const entry = entries[index] ?? {};
    const category = str(entry.category);
    if (!GRADE_CATEGORIES.includes(category)) {
      return { ok: false, message: `Dòng ${n}: tiêu chí không hợp lệ.` };
    }
    const typed = str(entry.staffName);
    const resolved = resolveTeamMember(input.timeline, typed, lastDay);
    if (!resolved.known) {
      return { ok: false, message: `Dòng ${n}: không tìm thấy nhân viên "${typed}" ở trang Tổ đội.` };
    }
    const grade = entry.grade;
    const units = resolveSlipUnits(category, input.settings);
    const validGrade = typeof grade === 'number' && (units?.grades ?? []).some((g: { value: number }) => g.value === grade);
    if (grade !== null && !validGrade) {
      return { ok: false, message: `Dòng ${n}: mức đánh giá không hợp lệ.` };
    }
    const key = `${normalizeName(resolved.name)}|${category}`;
    const earlier = seen.get(key);
    if (earlier !== undefined) {
      return { ok: false, message: `Dòng ${n}: trùng với dòng ${earlier}.` };
    }
    seen.set(key, n);
    resolvedEntries.push({ staffName: resolved.name, teamName: resolved.team ?? '', category, grade: grade === null ? null : (grade as number) });
  }

  // Bang hanh dong cua design 4.5 muc 2. Phiếu bị từ chối không tính là sống — khớp luật
  // trùng phiếu chấm điểm ở 3.5 buoc 3 (status khac rejected moi chan tao moi).
  const actions: GradeAction[] = resolvedEntries.map((entry) => {
    const live = rows.find(
      (row) =>
        row.category === entry.category &&
        row.month === month &&
        row.status !== 'rejected' &&
        normalizeName(typeof row.staffName === 'string' ? row.staffName : '') === normalizeName(entry.staffName),
    );
    if (!live) {
      if (entry.grade === null) return { type: 'skip' };
      return { type: 'create', staffName: entry.staffName, teamName: entry.teamName, category: entry.category, month, grade: entry.grade };
    }
    if (entry.grade === null) return { type: 'delete', id: String(live.id) };
    const sameApproved = live.status === 'approved' && live.totalPoints === entry.grade;
    if (sameApproved) return { type: 'skip' };
    return { type: 'update', id: String(live.id), grade: entry.grade, wasPending: live.status === 'pending' };
  });

  return { ok: true, actions };
}
