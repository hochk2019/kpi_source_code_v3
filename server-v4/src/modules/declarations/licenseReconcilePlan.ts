import { reconcileLicenseCodes } from '../../../../packages/domain/src/licenseReconcile.js';
import type { KpiRuleSet } from '../kpi-rules/kpiRuleDefaults.js';

// Luật phân lớp tờ khai cho đối chiếu giấy phép (design 4.1) dạng hàm thuần:
// không gọi DB, không đọc đồng hồ. Lớp nào khớp trước thắng theo thứ tự của bảng phân lớp,
// nên reviewed/manual được loại TRƯỚC khi so mã — tờ khai đã duyệt không bao giờ bị đụng vào (R2.4).

/** Một tờ khai ứng viên, đọc từ SQL của design 4.2 (tên cột giữ nguyên dạng snake_case). */
export type ReconcileCandidate = {
  id: string;
  key: string;
  declaration_no: string;
  declared_at: string;
  tax_code: string;
  agency_text: string;
  reviewed: boolean;
  license_count: number;
  source_codes: string[];
  excluded_codes: string[];
  rule_stamp: string;
};

export type ReconcileMode = 'import' | 'rule_change' | 'period' | 'keys' | 'backfill';

export type ReconcileOptions = {
  mode: ReconcileMode;
  ruleSet: KpiRuleSet;
  activeStamp: string;
  /** '' = không chặn dưới; chỉ mode 'rule_change' dùng (L3). */
  applyFrom: string;
  includeManual: boolean;
  /** Chỉ true cho mode 'backfill' (tờ đã duyệt vẫn không đổi trừ khi cờ này bật). */
  includeReviewed: boolean;
};

/** Một tờ khai sẽ đổi mã loại trừ/số giấy phép, hoặc chỉ cần ghi lại dấu đối chiếu (stampOnly). */
export type ReconcileChange = {
  id: string;
  key: string;
  declaration_no: string;
  declared_at: string;
  beforeExcluded: string[];
  afterExcluded: string[];
  beforeCount: number;
  afterCount: number;
  /** Mã và số giấy phép đã đúng, chỉ dấu đối chiếu cần ghi (không sinh sự kiện). */
  stampOnly: boolean;
  /** Tờ khai từng bị sửa tay giấy phép và đang được ghi đè theo lựa chọn includeManual. */
  overrodeManual: boolean;
};

export type ReconcilePlan = {
  /** Tờ khai đổi mã loại trừ hoặc số giấy phép. */
  willChange: ReconcileChange[];
  /** Tờ khai chỉ cần ghi lại dấu (stampOnly). */
  willStamp: ReconcileChange[];
  skippedNoSource: number;
  skippedReviewed: number;
  skippedManual: number;
  skippedBeforeApplyFrom: number;
  alreadyCurrent: number;
};

function sameCodeSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((code) => rightSet.has(code));
}

function toChange(
  candidate: ReconcileCandidate,
  afterExcluded: string[],
  afterCount: number,
  stampOnly: boolean,
): ReconcileChange {
  return {
    id: candidate.id,
    key: candidate.key,
    declaration_no: candidate.declaration_no,
    declared_at: candidate.declared_at,
    beforeExcluded: [...candidate.excluded_codes],
    afterExcluded,
    beforeCount: candidate.license_count,
    afterCount,
    stampOnly,
    overrodeManual: candidate.rule_stamp === 'manual',
  };
}

/**
 * Phân lớp từng tờ khai ứng viên; lớp nào khớp trước thắng theo thứ tự của bảng 4.1:
 * 1. source_codes rỗng -> skippedNoSource (T6: không bao giờ đụng vào tờ khai không có mã nguồn);
 * 2. reviewed và không includeReviewed -> skippedReviewed;
 * 3. stamp 'manual' và không includeManual -> skippedManual (T4);
 * 4. mode 'rule_change', applyFrom không rỗng, declared_at < applyFrom -> skippedBeforeApplyFrom (L3);
 * 5. kết quả đối chiếu trùng mã loại trừ đã lưu (so như tập hợp) và license_count đã đúng:
 *    stamp trùng activeStamp -> alreadyCurrent, ngược lại -> willStamp;
 * 6. còn lại -> willChange (overrodeManual khi dấu cũ là 'manual').
 */
export function classifyLicenseReconcile(
  candidates: readonly ReconcileCandidate[],
  options: ReconcileOptions,
): ReconcilePlan {
  const plan: ReconcilePlan = {
    willChange: [],
    willStamp: [],
    skippedNoSource: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    skippedBeforeApplyFrom: 0,
    alreadyCurrent: 0,
  };

  for (const candidate of candidates) {
    if (candidate.source_codes.length === 0) {
      plan.skippedNoSource += 1;
      continue;
    }
    if (candidate.reviewed && !options.includeReviewed) {
      plan.skippedReviewed += 1;
      continue;
    }
    if (candidate.rule_stamp === 'manual' && !options.includeManual) {
      plan.skippedManual += 1;
      continue;
    }
    if (
      options.mode === 'rule_change' &&
      options.applyFrom !== '' &&
      candidate.declared_at < options.applyFrom
    ) {
      plan.skippedBeforeApplyFrom += 1;
      continue;
    }

    const result = reconcileLicenseCodes(
      { sourceCodes: candidate.source_codes, agencyText: candidate.agency_text },
      options.ruleSet,
    );
    const afterCount = result.includedCodes.length;
    const alreadyAligned =
      sameCodeSet(result.excludedCodes, candidate.excluded_codes) && candidate.license_count === afterCount;

    if (alreadyAligned) {
      if (candidate.rule_stamp === options.activeStamp) {
        plan.alreadyCurrent += 1;
      } else {
        plan.willStamp.push(toChange(candidate, result.excludedCodes, afterCount, true));
      }
      continue;
    }

    plan.willChange.push(toChange(candidate, result.excludedCodes, afterCount, false));
  }

  return plan;
}
