import { normalizePersonName } from './mstAssignmentChanges.js';
import { resolveAssignee, type Period, type RosterMember } from './mstPeriodRules.js';

// Luật phân lớp tờ khai cho re-apply (design 4.7) dạng hàm thuần: không gọi DB, không đọc đồng hồ.
// Re-apply chỉ GHI ĐÈ lên người mới của giai đoạn, không bao giờ xóa tên nhân viên (T2) —
// vì lớp skippedNoAssignee đã loại mọi tờ khai mà giai đoạn không quyết định được người.

/** Một tờ khai ứng viên, đọc từ SQL của design 4.7 (tên cột giữ nguyên dạng snake_case). */
export type ReapplyCandidate = {
  id: string;
  declaration_no: string;
  branch_code: string;
  tax_code: string;
  declared_at: string;
  is_export: boolean;
  staff: string;
  team: string;
  reviewed: boolean;
  staff_edited_by_hand: boolean;
};

/** Một tờ khai sẽ đổi người phụ trách: đủ dữ liệu để ghi UPDATE, sự kiện và dòng mẫu xem trước. */
export type ReapplyChange = {
  id: string;
  key: string;
  mst: string;
  declarationNo: string;
  declaredAt: string;
  isExport: boolean;
  beforeStaff: string;
  afterStaff: string;
  beforeTeam: string;
  afterTeam: string;
};

/** Dòng mẫu của xem trước (design 4.7): tối đa 50 dòng đầu của willChange. */
export type ReapplySample = {
  so_tk: string;
  date: string;
  isExport: boolean;
  currentStaff: string;
  nextStaff: string;
  currentTeam: string;
  nextTeam: string;
};

export type ReapplyPlan = {
  total: number;
  willChange: number;
  unchanged: number;
  skippedNoAssignee: number;
  skippedReviewed: number;
  skippedManual: number;
  changes: ReapplyChange[];
  samples: ReapplySample[];
};

const SAMPLES_LIMIT = 50;

/**
 * Phân lớp từng tờ khai ứng viên; lớp nào khớp trước thắng theo thứ tự:
 * 1. unchanged — người của giai đoạn bằng người đang ghi (so qua normalizePersonName, cả hai rỗng tính bằng);
 * 2. skippedNoAssignee — giai đoạn không quyết định được người (ngoài giai đoạn, thiếu người, MST lạ, thiếu ngày);
 * 3. skippedReviewed — tờ khai đã duyệt;
 * 4. skippedManual — nhân viên đã từng bị sửa tay;
 * 5. willChange — còn lại.
 */
export function classifyReapply(
  candidates: readonly ReapplyCandidate[],
  periodsByMst: ReadonlyMap<string, readonly Period[]>,
  roster: readonly RosterMember[],
): ReapplyPlan {
  const plan: ReapplyPlan = {
    total: candidates.length,
    willChange: 0,
    unchanged: 0,
    skippedNoAssignee: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    changes: [],
    samples: [],
  };

  for (const candidate of candidates) {
    const periods = periodsByMst.get(candidate.tax_code) ?? [];
    const assignee = resolveAssignee(periods, roster, {
      declaredAt: candidate.declared_at,
      isExport: candidate.is_export,
    });

    if (normalizePersonName(assignee.staff) === normalizePersonName(candidate.staff)) {
      plan.unchanged += 1;
      continue;
    }
    if (!assignee.staff) {
      plan.skippedNoAssignee += 1;
      continue;
    }
    if (candidate.reviewed) {
      plan.skippedReviewed += 1;
      continue;
    }
    if (candidate.staff_edited_by_hand) {
      plan.skippedManual += 1;
      continue;
    }

    plan.willChange += 1;
    const change: ReapplyChange = {
      id: candidate.id,
      key: `${candidate.declaration_no}_${candidate.branch_code}`,
      mst: candidate.tax_code,
      declarationNo: candidate.declaration_no,
      declaredAt: candidate.declared_at,
      isExport: candidate.is_export,
      beforeStaff: candidate.staff,
      afterStaff: assignee.staff,
      beforeTeam: candidate.team,
      afterTeam: assignee.team,
    };
    plan.changes.push(change);
    if (plan.samples.length < SAMPLES_LIMIT) {
      plan.samples.push({
        so_tk: change.declarationNo,
        date: change.declaredAt.slice(0, 10),
        isExport: change.isExport,
        currentStaff: change.beforeStaff,
        nextStaff: change.afterStaff,
        currentTeam: change.beforeTeam,
        nextTeam: change.afterTeam,
      });
    }
  }

  return plan;
}
