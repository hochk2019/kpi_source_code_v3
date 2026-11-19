import {
  normalizeDeclarationNumber,
  normalizeMst,
  normalizeStr,
  toIsoDate,
} from '../../legacy/legacy-normalizers.js';
import type { DeclarationsRepository } from './DeclarationsRepository.js';
import {
  buildNewRecordChangedFields,
  cloneRecord,
  createFieldReader,
  mapImportedDeclaration,
  mergeDeclarationRows,
  type DeclarationsImportPreviewRow,
  type ImportPayload,
} from './declarationsImportService.js';
import type {
  DeclarationImportCommitEntry,
  DeclarationImportRange,
  DeclarationsStore,
} from './declarationsStore.js';

export type ImportPlanIssueCode = 'missing_so_tk' | 'invalid_date' | 'invalid_row';

export type ImportPlanIssue = {
  rowNumber: number | null;
  code: ImportPlanIssueCode;
  message: string;
};

export type ImportPlan = {
  previewRows: DeclarationsImportPreviewRow[];
  commitEntries: DeclarationImportCommitEntry[];
  fetched: number;
  imported: number;
  updated: number;
  /** Always `invalid + filteredByTaxCode + unchanged`. */
  skipped: number;
  reviewLocked: number;
  invalid: number;
  filteredByTaxCode: number;
  unchanged: number;
  issues: ImportPlanIssue[];
  range: DeclarationImportRange;
};

export type DeclarationImportPlanDeps = {
  store: Pick<DeclarationsStore, 'readEcusSyncConfig'>;
  repository: Pick<
    DeclarationsRepository,
    'listDeclarationsByKeys' | 'listDeclarations' | 'coerceDeclarationRecord'
  >;
};

const ISSUE_MESSAGES: Record<ImportPlanIssueCode, string> = {
  missing_so_tk: 'Thiếu số tờ khai.',
  invalid_date: 'Ngày tờ khai trống hoặc sai định dạng (dd/mm/yyyy).',
  invalid_row: 'Dòng không đọc được.',
};

/** Classifies why a raw row could not be mapped to a declaration. */
export function describeInvalidImportRow(
  input: unknown,
  options?: { preferMonthFirst?: boolean },
): ImportPlanIssueCode {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'invalid_row';
  }
  const getField = createFieldReader(input as Record<string, unknown>);
  if (!normalizeDeclarationNumber(normalizeStr(getField('so_tk')))) {
    return 'missing_so_tk';
  }
  if (!toIsoDate(getField('date'), { preferMonthFirst: options?.preferMonthFirst })) {
    return 'invalid_date';
  }
  return 'invalid_row';
}

function resolveRowNumber(rawRow: unknown, index: number): number {
  if (rawRow && typeof rawRow === 'object' && !Array.isArray(rawRow)) {
    const value = Number((rawRow as Record<string, unknown>).source_row_number);
    if (Number.isInteger(value) && value > 0) {
      return value;
    }
  }
  return index + 1;
}

export async function buildDeclarationImportPlan(
  deps: DeclarationImportPlanDeps,
  payload: ImportPayload,
): Promise<ImportPlan> {
  const syncConfig = await deps.store.readEcusSyncConfig().catch(() => null);
  const preferMonthFirst = syncConfig?.preferMonthFirst === true;
  const rawRows = Array.isArray(payload.rawRows) ? payload.rawRows : [];
  const range = normalizeRangeInput(payload.rangeInput);
  const includeSet = new Set(normalizeTaxCodeList(payload.includeTaxCodes));
  const excludeSet = new Set(normalizeTaxCodeList(payload.excludeTaxCodes));
  const targetKeys = extractKeysFromRawRows(rawRows, { preferMonthFirst });
  const existingRows = targetKeys.length > 0
    ? await deps.repository.listDeclarationsByKeys(targetKeys)
    : await deps.repository.listDeclarations();
  const workingByKey = new Map(existingRows.map((row) => [row.key, cloneRecord(row)]));
  const previewRows: DeclarationsImportPreviewRow[] = [];
  const commitEntries: DeclarationImportCommitEntry[] = [];
  const issues: ImportPlanIssue[] = [];
  let invalid = 0;
  let filteredByTaxCode = 0;
  let unchanged = 0;
  let reviewLocked = 0;
  let imported = 0;
  let updated = 0;

  for (const [index, rawRow] of rawRows.entries()) {
    const mapped = mapImportedDeclaration(rawRow, { preferMonthFirst });
    if (!mapped) {
      invalid += 1;
      const code = describeInvalidImportRow(rawRow, { preferMonthFirst });
      issues.push({ rowNumber: resolveRowNumber(rawRow, index), code, message: ISSUE_MESSAGES[code] });
      continue;
    }
    if (shouldSkipByTaxCode(mapped.mst, includeSet, excludeSet)) {
      filteredByTaxCode += 1;
      continue;
    }

    const existing = workingByKey.get(mapped.key) ?? null;
    if (!existing) {
      const previewRow = {
        ...cloneRecord(mapped),
        status: 'new' as const,
        locked: false,
        changedFields: buildNewRecordChangedFields(mapped),
      };
      previewRows.push(previewRow);
      commitEntries.push({
        kind: 'insert',
        key: mapped.key,
        current: null,
        nextRecord: cloneRecord(mapped),
        changedFields: previewRow.changedFields.slice(),
      });
      workingByKey.set(mapped.key, cloneRecord(mapped));
      imported += 1;
      continue;
    }

    const merged = mergeDeclarationRows(existing, mapped);
    previewRows.push({
      ...cloneRecord(merged.row),
      status: 'existing',
      locked: Boolean(merged.locked),
      changedFields: merged.changedFields.slice(),
    });

    if (merged.locked && !merged.changed) {
      reviewLocked += 1;
      continue;
    }

    if (!merged.changed) {
      unchanged += 1;
      continue;
    }

    commitEntries.push({
      kind: 'update',
      key: mapped.key,
      current: cloneRecord(existing),
      nextRecord: cloneRecord(merged.row),
      changedFields: merged.changedFields.slice(),
    });
    const nextWorking = deps.repository.coerceDeclarationRecord(merged.row);
    workingByKey.set(mapped.key, cloneRecord(nextWorking ?? existing));
    updated += 1;
  }

  return {
    previewRows,
    commitEntries,
    fetched: previewRows.length,
    imported,
    updated,
    skipped: invalid + filteredByTaxCode + unchanged,
    reviewLocked,
    invalid,
    filteredByTaxCode,
    unchanged,
    issues,
    range,
  };
}

export function normalizeRangeInput(
  input:
    | {
        from?: string;
        to?: string;
      }
    | undefined,
): DeclarationImportRange {
  const from = normalizeStr(input?.from);
  const to = normalizeStr(input?.to);
  if (from || to) {
    return { from, to };
  }

  const end = new Date();
  const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
  return {
    from: formatRangeDate(start),
    to: formatRangeDate(end),
  };
}

function formatRangeDate(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function normalizeTaxCodeList(input: unknown): string[] {
  if (!Array.isArray(input)) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of input) {
    const normalized = normalizeMst(entry);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

function shouldSkipByTaxCode(mst: string, includeSet: Set<string>, excludeSet: Set<string>): boolean {
  if (includeSet.size > 0 && (!mst || !includeSet.has(mst))) {
    return true;
  }
  return Boolean(mst && excludeSet.has(mst));
}

function extractKeysFromRawRows(rawRows: unknown[], options?: { preferMonthFirst?: boolean }): string[] {
  const keys: string[] = [];
  for (const rawRow of rawRows) {
    const mapped = mapImportedDeclaration(rawRow, options);
    if (mapped?.key) {
      keys.push(mapped.key);
    }
  }
  return keys;
}
