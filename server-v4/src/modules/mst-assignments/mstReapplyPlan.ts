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
  /** ecus-operator-attribution design 5.6: tờ đã chốt người làm (actual/auto) — re-apply không ghi đè. */
  operator_decided?: boolean;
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
  /** Tờ khai từng bị sửa tay nhân viên và đang được ghi đè theo lựa chọn includeManual. */
  editedByHand: boolean;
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
  editedByHand: boolean;
};

export type ReapplyPlan = {
  total: number;
  willChange: number;
  unchanged: number;
  skippedNoAssignee: number;
  skippedReviewed: number;
  skippedManual: number;
  /** Tờ đã chốt người làm thực tế (actual/auto), không phụ thuộc includeManual. */
  skippedOperatorDecision: number;
  /** Số tờ đã sửa tay nằm trong willChange (chỉ khác 0 khi includeManual). */
  manualOverridden: number;
  changes: ReapplyChange[];
  samples: ReapplySample[];
  /** Dấu vân tay danh sách tờ + giá trị trước/sau; apply so với lượt xem trước. */
  changeFingerprint: string;
};

export function reapplyChangeFingerprint(changes: readonly ReapplyChange[]): string {
  return changes
    .map((change) =>
      [change.id, change.declarationNo, change.beforeStaff, change.afterStaff, change.beforeTeam, change.afterTeam].join('\u001f'),
    )
    .sort()
    .join('\u001e');
}

/** includeManual: người dùng chủ động chọn ghi đè cả tờ khai đã sửa tay nhân viên (mặc định không). */
export type ReapplyOptions = { includeManual?: boolean };

const SAMPLES_LIMIT = 50;

/**
 * Phân lớp từng tờ khai ứng viên; lớp nào khớp trước thắng theo thứ tự:
 * 1. unchanged — người của giai đoạn bằng người đang ghi (so qua normalizePersonName, cả hai rỗng tính bằng);
 * 2. skippedNoAssignee — giai đoạn không quyết định được người (ngoài giai đoạn, thiếu người, MST lạ, thiếu ngày);
 * 3. skippedReviewed — tờ khai đã duyệt;
 * 3b. skippedOperatorDecision — đã chốt người làm thực tế (actual/auto), kể cả khi includeManual;
 * 4. skippedManual — nhân viên đã từng bị sửa tay (trừ khi includeManual: khi đó vào willChange);
 * 5. willChange — còn lại.
 */
export function classifyReapply(
  candidates: readonly ReapplyCandidate[],
  periodsByMst: ReadonlyMap<string, readonly Period[]>,
  roster: readonly RosterMember[],
  options: ReapplyOptions = {},
): ReapplyPlan {
  const includeManual = options.includeManual === true;
  const plan: ReapplyPlan = {
    total: candidates.length,
    willChange: 0,
    unchanged: 0,
    skippedNoAssignee: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    skippedOperatorDecision: 0,
    manualOverridden: 0,
    changes: [],
    samples: [],
    changeFingerprint: '',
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
    if (candidate.operator_decided) {
      plan.skippedOperatorDecision += 1;
      continue;
    }
    if (candidate.staff_edited_by_hand && !includeManual) {
      plan.skippedManual += 1;
      continue;
    }
    if (candidate.staff_edited_by_hand) plan.manualOverridden += 1;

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
      editedByHand: candidate.staff_edited_by_hand,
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
        editedByHand: change.editedByHand,
      });
    }
  }

  plan.changeFingerprint = reapplyChangeFingerprint(plan.changes);
  return plan;
}
