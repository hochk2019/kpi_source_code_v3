import { createHash } from 'node:crypto';
import type { ImportPlan, ImportPlanIssue } from './declarationsImportPlan.js';
import type { DeclarationsImportPreviewRow } from './declarationsImportService.js';
import type { DeclarationImportRange } from './declarationsStore.js';

export type ImportPreviewAction = 'insert' | 'update' | 'unchanged' | 'locked';

export type ImportPreviewSource = 'file' | 'ecus';

export type ImportPreviewSummary = {
  received: number;
  toInsert: number;
  toUpdate: number;
  unchanged: number;
  reviewLocked: number;
  /** Tờ đã rà soát sẽ được bổ sung trường còn trống (nằm trong toUpdate). */
  reviewedFilled: number;
  /** Tờ đã xóa sẽ được khôi phục vì vẫn có trong nguồn (nằm trong toInsert; QĐ-03). */
  restored: number;
  invalid: number;
  filteredByTaxCode: number;
  /** Số dòng vẫn nhập nhưng có cảnh báo; không thuộc công thức `received`. */
  warnings: number;
  /** R2.5: số dòng xem trước cuối cùng không có nhân viên phụ trách. */
  unassigned: number;
  /** R2.5: số MST mới (chưa có trong bảng gán); mã mẫu nằm ở `newTaxCodeSamples`. */
  newTaxCodes: number;
};

export type ImportPreviewPayloadRow = DeclarationsImportPreviewRow & { action: ImportPreviewAction };

export type ImportPreviewPayload = {
  source: ImportPreviewSource;
  summary: ImportPreviewSummary;
  rows: ImportPreviewPayloadRow[];
  rowsTruncated: boolean;
  limited: boolean;
  issues: ImportPlanIssue[];
  issuesTruncated: boolean;
  fetched: number;
  range: DeclarationImportRange;
  previewHash: string;
  /** R2.5: tối đa 50 MST mới đầu tiên để hiển thị ở bước xem lại. */
  newTaxCodeSamples: string[];
};

export type ImportPreviewPayloadOptions = {
  source: ImportPreviewSource;
  fetched: number;
  limited: boolean;
  range: DeclarationImportRange;
  rawRows: unknown[];
  rowsLimit?: number;
};

export const DEFAULT_PREVIEW_ROWS_LIMIT = 5000;
export const PREVIEW_ISSUES_LIMIT = 1000;

const ACTION_ORDER: Record<ImportPreviewAction, number> = {
  update: 0,
  insert: 1,
  locked: 2,
  unchanged: 3,
};

export function computeRawRowsHash(rawRows: unknown[]): string {
  const normalized = JSON.stringify(rawRows ?? []);
  return createHash('sha256').update(normalized).digest('hex').slice(0, 32);
}

/**
 * Mirrors the plan counters: a new row inserts, a row with changed fields updates
 * (even when locked), otherwise locked rows stay `locked` and the rest `unchanged`.
 */
function resolveAction(row: DeclarationsImportPreviewRow): ImportPreviewAction {
  if (row.status === 'new') {
    return 'insert';
  }
  if (Array.isArray(row.changedFields) && row.changedFields.length > 0) {
    return 'update';
  }
  return row.locked ? 'locked' : 'unchanged';
}

function resolveRowsLimit(rowsLimit: number | undefined): number {
  return Number.isFinite(rowsLimit) && rowsLimit && rowsLimit > 0
    ? Math.floor(rowsLimit)
    : DEFAULT_PREVIEW_ROWS_LIMIT;
}

export function toImportPreviewPayload(
  plan: ImportPlan,
  options: ImportPreviewPayloadOptions,
): ImportPreviewPayload {
  const limit = resolveRowsLimit(options.rowsLimit);
  // Array.prototype.sort is stable, so rows keep source order inside each action group.
  const sorted = plan.previewRows
    .map((row) => ({ ...row, action: resolveAction(row) }))
    .sort((a, b) => ACTION_ORDER[a.action] - ACTION_ORDER[b.action]);
  // Lỗi trước cảnh báo (sort ổn định giữ thứ tự dòng trong mỗi nhóm), rồi mới cắt theo giới hạn.
  const orderedIssues = [...plan.issues].sort(
    (a, b) => Number(a.severity === 'warning') - Number(b.severity === 'warning'),
  );

  return {
    source: options.source,
    summary: {
      received: Array.isArray(options.rawRows) ? options.rawRows.length : plan.fetched,
      toInsert: plan.imported,
      toUpdate: plan.updated,
      unchanged: plan.unchanged,
      reviewLocked: plan.reviewLocked,
      reviewedFilled: plan.reviewedFilled ?? 0,
      restored: plan.restored ?? 0,
      invalid: plan.invalid,
      filteredByTaxCode: plan.filteredByTaxCode,
      warnings: plan.warnings ?? 0,
      unassigned: plan.assignment.unassigned,
      newTaxCodes: plan.assignment.newTaxCodes.length,
    },
    rows: sorted.slice(0, limit),
    rowsTruncated: sorted.length > limit,
    limited: options.limited,
    issues: orderedIssues.slice(0, PREVIEW_ISSUES_LIMIT),
    issuesTruncated: orderedIssues.length > PREVIEW_ISSUES_LIMIT,
    fetched: options.fetched,
    range: options.range,
    previewHash: computeRawRowsHash(options.rawRows),
    newTaxCodeSamples: plan.assignment.newTaxCodes.slice(0, 50),
  };
}
