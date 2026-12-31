import { createHash } from 'node:crypto';
import type { ImportPlan, ImportPlanIssue } from './declarationsImportPlan.js';
import type { DeclarationsImportPreviewRow } from './declarationsImportService.js';
import type { DeclarationImportRange } from './declarationsStore.js';

export type ImportPreviewAction = 'insert' | 'update' | 'unchanged' | 'locked';

export type ImportPreviewSource = 'file' | 'ecus';

export type ImportPreviewSummary = {
  pending?: number;
  received: number;
  toInsert: number;
  toUpdate: number;
  unchanged: number;
  reviewLocked: number;
  /** Tờ đã rà soát sẽ được bổ sung trường còn trống (nằm trong toUpdate). */
  reviewedFilled: number;
  /** Tờ có thể khôi phục hoặc nhập lại (đã nằm trong toInsert). */
  restored: number;
  restoreUpdates?: number;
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

export type ImportPreviewRowsByAction = Record<ImportPreviewAction, number>;

export type ImportPreviewPayload = {
  pendingRows?: ImportPlan['pendingRows'];
  source: ImportPreviewSource;
  summary: ImportPreviewSummary;
  rows: ImportPreviewPayloadRow[];
  /** Số dòng thực trả của từng trạng thái sau khi chia đều `rowsLimit`. */
  rowsByAction: ImportPreviewRowsByAction;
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

const ACTION_SEQUENCE: ImportPreviewAction[] = ['update', 'insert', 'locked', 'unchanged'];

const ACTION_ORDER: Record<ImportPreviewAction, number> = {
  update: 0,
  insert: 1,
  locked: 2,
  unchanged: 3,
};

function emptyRowsByAction(): ImportPreviewRowsByAction {
  return { update: 0, insert: 0, locked: 0, unchanged: 0 };
}

/**
 * Chia L dòng cho các trạng thái: mỗi vòng chia đều phần còn lại (chia nguyên,
 * phần dư theo thứ tự update → insert → locked → unchanged). Trạng thái cần ít
 * hơn phần chia thì lấy đủ và phần thừa chia lại cho trạng thái còn lại.
 */
function allocateEvenPreviewRows(
  sorted: ImportPreviewPayloadRow[],
  limit: number,
): { rows: ImportPreviewPayloadRow[]; rowsByAction: ImportPreviewRowsByAction } {
  const groups: Record<ImportPreviewAction, ImportPreviewPayloadRow[]> = {
    update: [],
    insert: [],
    locked: [],
    unchanged: [],
  };
  for (const row of sorted) {
    groups[row.action].push(row);
  }

  const counts = emptyRowsByAction();
  for (const action of ACTION_SEQUENCE) {
    counts[action] = groups[action].length;
  }
  const quotas = fairActionQuotas(counts, limit);
  const rows: ImportPreviewPayloadRow[] = [];
  const rowsByAction = emptyRowsByAction();
  for (const action of ACTION_SEQUENCE) {
    const taken = groups[action].slice(0, quotas[action]);
    rows.push(...taken);
    rowsByAction[action] = taken.length;
  }
  return { rows, rowsByAction };
}

function fairActionQuotas(counts: ImportPreviewRowsByAction, limit: number): ImportPreviewRowsByAction {
  const quotas = emptyRowsByAction();
  const total = ACTION_SEQUENCE.reduce((sum, action) => sum + counts[action], 0);
  if (total <= limit) {
    for (const action of ACTION_SEQUENCE) {
      quotas[action] = counts[action];
    }
    return quotas;
  }

  let remaining = limit;
  let open = ACTION_SEQUENCE.filter((action) => counts[action] > 0);
  while (remaining > 0 && open.length > 0) {
    const share = Math.floor(remaining / open.length);
    const extra = remaining % open.length;
    let consumed = 0;
    const nextOpen: ImportPreviewAction[] = [];
    for (let index = 0; index < open.length; index += 1) {
      const action = open[index];
      if (!action) {
        continue;
      }
      const offer = share + (index < extra ? 1 : 0);
      const need = counts[action] - quotas[action];
      const take = Math.min(need, offer);
      quotas[action] += take;
      consumed += take;
      if (quotas[action] < counts[action]) {
        nextOpen.push(action);
      }
    }
    if (consumed === 0) {
      break;
    }
    remaining -= consumed;
    open = nextOpen;
  }
  return quotas;
}

export function computeRawRowsHash(rawRows: unknown[]): string {
  const normalized = JSON.stringify(rawRows ?? []);
  return createHash('sha256').update(normalized).digest('hex').slice(0, 32);
}

/** Yêu cầu xem lại khi danh sách khôi phục hoặc quyết định nhận dòng thay đổi. */
export function computeImportPreviewHash(rawRows: unknown[], plan: ImportPlan): string {
  const sourceHash = computeRawRowsHash(rawRows);
  const hash = plan.restoredKeys?.length
    ? computeRawRowsHash([{ sourceHash, restoredKeys: [...plan.restoredKeys].sort() }])
    : sourceHash;
  const conflicts = plan.issues.filter(issue => issue.code === 'deleted_branch_conflict');
  if (conflicts.length) return computeRawRowsHash([hash, plan.pendingRows, plan.channelFills, conflicts]);
  return plan.pendingRows?.length || plan.channelFills?.length
    ? computeRawRowsHash([hash, plan.pendingRows, plan.channelFills])
    : hash;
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

  const allocated = allocateEvenPreviewRows(sorted, limit);
  const restored = new Set(plan.restoredKeys);
  const restoreUpdates = restored.size
    ? plan.commitEntries.filter((entry) => entry.kind === 'update' && restored.has(entry.key)).length
    : 0;

  return {
    source: options.source,
    ...(plan.pendingRows?.length ? { pendingRows: plan.pendingRows.slice(0, PREVIEW_ISSUES_LIMIT) } : {}),
    summary: {
      ...(plan.pendingRows?.length ? { pending: plan.pendingRows.length } : {}),
      received: Array.isArray(options.rawRows) ? options.rawRows.length : plan.fetched,
      toInsert: plan.imported,
      toUpdate: plan.updated,
      unchanged: plan.unchanged,
      reviewLocked: plan.reviewLocked,
      reviewedFilled: plan.reviewedFilled ?? 0,
      restored: plan.restored ?? 0,
      ...(restoreUpdates ? { restoreUpdates } : {}),
      invalid: plan.invalid,
      filteredByTaxCode: plan.filteredByTaxCode,
      warnings: plan.warnings ?? 0,
      unassigned: plan.assignment.unassigned,
      newTaxCodes: plan.assignment.newTaxCodes.length,
    },
    rows: allocated.rows,
    rowsByAction: allocated.rowsByAction,
    rowsTruncated: sorted.length > limit,
    limited: options.limited,
    issues: orderedIssues.slice(0, PREVIEW_ISSUES_LIMIT),
    issuesTruncated: orderedIssues.length > PREVIEW_ISSUES_LIMIT,
    fetched: options.fetched,
    range: options.range,
    previewHash: computeImportPreviewHash(options.rawRows, plan),
    newTaxCodeSamples: plan.assignment.newTaxCodes.slice(0, 50),
  };
}
