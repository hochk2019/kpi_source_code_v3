import { computeLicenseSnapshot, normalizeLicenseCode } from './licenseSummary.js';

/**
 * Dấu đặc biệt: số lượng giấy phép do người dùng nhập tay,
 * không đến từ một lần đối chiếu theo quy tắc.
 */
export const MANUAL_LICENSE_STAMP = 'manual';

/**
 * Dấu phiên bản của một bộ quy tắc, dạng `${id}@${updatedAt}`.
 * Trả '' khi bộ quy tắc không có id (bộ quy tắc ẩn danh không đóng dấu được).
 *
 * @param {{ id?: unknown, updatedAt?: unknown } | null | undefined} ruleSet
 * @returns {string}
 */
export function ruleStampOf(ruleSet) {
  const id = ruleSet && typeof ruleSet.id === 'string' ? ruleSet.id.trim() : '';
  if (!id) {
    return '';
  }
  const updatedAt = ruleSet && typeof ruleSet.updatedAt === 'string' ? ruleSet.updatedAt : '';
  return `${id}@${updatedAt}`;
}

function uniqueLicenseCodes(list) {
  const result = [];
  const seen = new Set();
  if (!Array.isArray(list)) {
    return result;
  }
  for (const item of list) {
    const normalized = normalizeLicenseCode(item);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

/**
 * Đối chiếu một tập mã giấy phép gốc với bộ quy tắc.
 * Thuần túy: không đọc đồng hồ, không đọc lưu trữ.
 *
 * @param {{ sourceCodes?: unknown, agencyText?: unknown }} input
 * @param {Record<string, unknown> | null | undefined} ruleSet
 * @returns {{ sourceCodes: string[], includedCodes: string[], excludedCodes: string[] }}
 */
export function reconcileLicenseCodes(input, ruleSet) {
  const codes = uniqueLicenseCodes(input && input.sourceCodes);
  if (!codes.length) {
    return { sourceCodes: [], includedCodes: [], excludedCodes: [] };
  }
  const agencyText = input && typeof input.agencyText === 'string' ? input.agencyText : '';
  const snapshot = computeLicenseSnapshot(
    { licenseSourceCodes: codes, agency: agencyText },
    ruleSet,
  );
  return {
    sourceCodes: snapshot.sourceCodes,
    includedCodes: snapshot.includedCodes,
    excludedCodes: snapshot.excludedCodes,
  };
}

/**
 * Xếp trạng thái đối chiếu của một tờ khai so với bộ quy tắc đang áp dụng.
 *
 * @param {object} input
 * @param {number} input.sourceCount số mã gốc của tờ khai
 * @param {string | null | undefined} input.stamp dấu đối chiếu đang lưu trên tờ khai
 * @param {string | null | undefined} input.activeStamp dấu của bộ quy tắc đang áp dụng
 * @param {boolean} input.reviewed tờ khai đã được rà soát tay chưa
 * @param {string | null | undefined} input.declaredAt ngày tờ khai, so sánh chuỗi ISO
 * @param {string | null | undefined} input.activeApplyFrom ngày hiệu lực của bộ quy tắc đang áp dụng
 * @returns {'none' | 'manual' | 'current' | 'frozen' | 'stale'}
 */
export function licenseReconcileState(input) {
  const sourceCount = input && typeof input.sourceCount === 'number' ? input.sourceCount : 0;
  if (!(sourceCount > 0)) {
    return 'none';
  }
  const stamp = input && typeof input.stamp === 'string' ? input.stamp : '';
  if (stamp === MANUAL_LICENSE_STAMP) {
    return 'manual';
  }
  const activeStamp = input && typeof input.activeStamp === 'string' ? input.activeStamp : '';
  if (stamp && stamp === activeStamp) {
    return 'current';
  }
  if (stamp) {
    if (input && input.reviewed === true) {
      return 'frozen';
    }
    const declaredAt = input && typeof input.declaredAt === 'string' ? input.declaredAt : '';
    const activeApplyFrom =
      input && typeof input.activeApplyFrom === 'string' ? input.activeApplyFrom : '';
    if (activeApplyFrom && declaredAt && declaredAt < activeApplyFrom) {
      return 'frozen';
    }
  }
  return 'stale';
}

/**
 * Áp kết quả đối chiếu lên một bản ghi tờ khai.
 * Trả một bản sao mới; bản ghi gốc không đổi.
 * Không có mã gốc nào thì trả nguyên bản ghi.
 *
 * @param {Record<string, unknown>} record
 * @param {{ sourceCodes: string[], includedCodes: string[], excludedCodes: string[] }} result
 * @returns {Record<string, unknown>}
 */
export function applyLicenseReconcileToRecord(record, result) {
  if (!record || typeof record !== 'object') {
    return record;
  }
  if (!result || !Array.isArray(result.sourceCodes) || result.sourceCodes.length === 0) {
    return record;
  }
  const includedCodes = Array.isArray(result.includedCodes) ? result.includedCodes : [];
  const count = includedCodes.length;
  return {
    ...record,
    licenseSourceCodes: result.sourceCodes.slice(),
    licenseCodes: includedCodes.slice(),
    licenseExcludedCodes: Array.isArray(result.excludedCodes) ? result.excludedCodes.slice() : [],
    license_count: count,
    licenses: count,
    so_luong_gp: count,
    licenseManualCount: count,
  };
}
