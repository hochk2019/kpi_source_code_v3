import { licenseReconcileState, ruleStampOf } from '../../../../packages/domain/src/licenseReconcile.js';

/**
 * Trạng thái đối chiếu của một dòng tờ khai trên giao diện.
 *
 * - Dòng từ server search đã có sẵn `licenseReconcileState` thì dùng luôn.
 * - Dòng cache (không có trường đó) thì tính từ dấu đối chiếu bằng đúng
 *   hàm thuần của domain, với bộ quy tắc đang áp dụng.
 * - Trả undefined khi dòng không mang dữ liệu đối chiếu nào
 *   (SQLite mode: không có cột dấu) — giao diện không hiển thị gì.
 *
 * Badge, thẻ tóm tắt và bộ lọc phía client đều đi qua hàm này.
 *
 * @param {Record<string, unknown> | null | undefined} row
 * @param {{ id?: unknown, updatedAt?: unknown, applyFrom?: unknown } | null | undefined} activeRule
 * @returns {'none' | 'manual' | 'current' | 'frozen' | 'stale' | undefined}
 */
export function rowReconcileState(row, activeRule) {
  if (!row || typeof row !== 'object') {
    return undefined;
  }
  if (typeof row.licenseReconcileState === 'string' && row.licenseReconcileState) {
    return row.licenseReconcileState;
  }
  const hasReconcileData =
    'licenseRuleStamp' in row || 'licenseReconciledAt' in row || 'licenseReconciled' in row;
  if (!hasReconcileData) {
    return undefined;
  }
  return licenseReconcileState({
    sourceCount: Array.isArray(row.licenseSourceCodes) ? row.licenseSourceCodes.length : 0,
    stamp: typeof row.licenseRuleStamp === 'string' ? row.licenseRuleStamp : '',
    activeStamp: ruleStampOf(activeRule),
    activeApplyFrom: activeRule && typeof activeRule.applyFrom === 'string' ? activeRule.applyFrom : '',
    reviewed: row.reviewed === true,
    declaredAt: typeof row.date === 'string' ? row.date : '',
  });
}
