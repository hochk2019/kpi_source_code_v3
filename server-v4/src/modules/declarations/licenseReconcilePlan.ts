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
  declaration_no_raw?: string;
  declared_at: string;
  tax_code: string;
  agency_text: string;
  payer_decision?: unknown;
  staff_name_snapshot?: string;
  team_name_snapshot?: string;
  row_version?: string;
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
  /**
   * Quy tắc theo ngày tờ khai (design 5.4 spec kpi-date-effective-scoring): khi có, mỗi ứng viên
   * được đối chiếu bằng bộ quy tắc của ngày nó và đóng dấu bằng dấu của snapshot đó.
   * Không có thì mọi ứng viên dùng ruleSet/activeStamp như trước.
   */
  rulesForDate?: (ymd: string) => { ruleSet: KpiRuleSet; stamp: string };
  /** Chỉ dùng khi xem trước. Tính cả tờ đã khớp để so điểm của cả phạm vi. */
  observe?: (row: ReconcileCandidate, result: ReturnType<typeof reconcileLicenseCodes>, rules: KpiRuleSet) => LicensePreviewFields;
};

type LicensePreviewFields = {
  declarationNo?: string;
  taxCode: string;
  staff: string;
  team: string;
  beforePoints: number;
  afterPoints: number;
  pendingCodes: string[];
  sourceCodes: string[];
  includedCodes: string[];
};

/** Một tờ khai sẽ đổi mã loại trừ/số giấy phép, hoặc chỉ cần ghi lại dấu đối chiếu (stampOnly). */
export type ReconcileChange = Partial<LicensePreviewFields> & {
  rowVersion?: string;
  id: string;
  key: string;
  declaration_no: string;
  declared_at: string;
  agencyText: string;
  beforeExcluded: string[];
  afterExcluded: string[];
  beforeCount: number;
  afterCount: number;
  /** Mã và số giấy phép đã đúng, chỉ dấu đối chiếu cần ghi (không sinh sự kiện). */
  stampOnly: boolean;
  /** Tờ khai từng bị sửa tay giấy phép và đang được ghi đè theo lựa chọn includeManual. */
  overrodeManual: boolean;
  /** Dấu của snapshot quy tắc đã dùng để đối chiếu tờ này — là dấu sẽ ghi lên tờ khai (R4.1). */
  ruleStamp: string;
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
  ruleStamp: string,
): ReconcileChange {
  return {
    id: candidate.id,
    ...(candidate.row_version && { rowVersion: candidate.row_version }),
    key: candidate.key,
    declaration_no: candidate.declaration_no,
    declared_at: candidate.declared_at,
    agencyText: candidate.agency_text,
    beforeExcluded: [...candidate.excluded_codes],
    afterExcluded,
    beforeCount: candidate.license_count,
    afterCount,
    stampOnly,
    overrodeManual: candidate.rule_stamp === 'manual',
    ruleStamp,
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

    // Quy tắc của ngày tờ khai khi có rulesForDate, ngược lại bộ đang áp dụng như trước (design 5.4).
    const applicable = options.rulesForDate?.(candidate.declared_at) ?? {
      ruleSet: options.ruleSet,
      stamp: options.activeStamp,
    };
    const result = reconcileLicenseCodes(
      { ...candidate, sourceCodes: candidate.source_codes, agencyText: candidate.agency_text },
      applicable.ruleSet,
    );
    const details = options.observe?.(candidate, result, applicable.ruleSet);
    const afterCount = result.includedCodes.length;
    const alreadyAligned =
      sameCodeSet(result.excludedCodes, candidate.excluded_codes) && candidate.license_count === afterCount;

    if (alreadyAligned) {
      if (candidate.rule_stamp === applicable.stamp) {
        plan.alreadyCurrent += 1;
      } else {
        plan.willStamp.push(toChange(candidate, result.excludedCodes, afterCount, true, applicable.stamp));
      }
      continue;
    }

    plan.willChange.push({ ...toChange(candidate, result.excludedCodes, afterCount, false, applicable.stamp), ...details });
  }

  return plan;
}
