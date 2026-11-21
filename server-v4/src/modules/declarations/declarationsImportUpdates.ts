import { normalizeStr } from '../../legacy/legacy-normalizers.js';
import type { DeclarationImportCommitEntry } from './declarationsStore.js';

/**
 * Chi tiết phần "Cập nhật" của một lần nhập (task 14.3): với mỗi tờ khai đã có bị
 * cập nhật, liệt kê trường thay đổi (trước/sau) và lý do. Chỉ đọc `commitEntries`
 * của ImportPlan; không đổi quy tắc gộp.
 */
export type ImportUpdateReason = 'source_changed' | 'suffix_promoted' | 'filled_blank';

export type ImportUpdateFieldChange = {
  field: string;
  before: unknown;
  after: unknown;
};

export type ImportUpdateDetail = {
  key: string;
  soTk: string;
  nhanh: string;
  reason: ImportUpdateReason;
  /** true khi khóa đã được ghi trước đó trong cùng lô (gộp dòng trùng/hậu tố trong lô). */
  inBatch: boolean;
  fields: ImportUpdateFieldChange[];
};

export type ImportUpdateSummary = {
  updates: ImportUpdateDetail[];
  updatesCount: number;
  updatesTruncated: boolean;
};

export const MAX_IMPORT_UPDATE_DETAILS = 500;

/** Trường kỹ thuật không hiển thị cho người dùng. */
const TECHNICAL_FIELDS = new Set([
  'id',
  'declaration_id',
  'key',
  'updated_at',
  'updatedAt',
  'created_at',
  'createdAt',
  'source_row_number',
  'reviewed',
  'reviewed_at',
]);

/** Nhóm alias: phần tử đầu là tên trường đại diện được báo cáo. */
const ALIAS_GROUPS: string[][] = [
  ['so_tk_full', 'declaration_no_raw'],
  ['so_tk', 'declaration_no'],
  ['nhanh', 'branch_code', 'branch'],
  ['date', 'declared_at'],
  ['mst', 'tax_code'],
  ['cong_ty', 'company_name'],
  ['loai_hinh', 'customs_type_code', 'ma_loai_hinh'],
  ['num_items', 'item_count', 'muc_hang'],
  ['licenses', 'license_count', 'so_luong_gp', 'licenseManualCount'],
  ['nhan_vien', 'staff_name_snapshot'],
  ['team', 'team_name_snapshot'],
  ['agency', 'agency_text', 'dai_ly'],
  ['is_export', 'isExport'],
];

const CANONICAL_BY_FIELD = new Map<string, string>(
  ALIAS_GROUPS.flatMap((group) => group.map((field) => [field, group[0]] as [string, string])),
);

const SUFFIX_FIELDS = new Set(['so_tk_full', 'so_tk_suffix', 'declaration_no_raw']);

/** Trường nhập tay: mergeDeclarationRows chỉ điền khi đang trống. */
const MANUAL_FIELDS = new Set([
  'nhan_vien',
  'staff_name_snapshot',
  'team',
  'team_name_snapshot',
  'agency',
  'agency_text',
  'dai_ly',
  'licenses',
  'license_count',
  'so_luong_gp',
  'licenseManualCount',
  'licenseCodes',
  'licenseSourceCodes',
  'licenseExcludedCodes',
]);

const REASON_PRIORITY: ImportUpdateReason[] = ['source_changed', 'suffix_promoted', 'filled_blank'];

export function buildImportUpdateSummary(
  entries: DeclarationImportCommitEntry[],
  limit = MAX_IMPORT_UPDATE_DETAILS,
): ImportUpdateSummary {
  const seenKeys = new Set<string>();
  const updates: ImportUpdateDetail[] = [];
  let updatesCount = 0;

  for (const entry of entries) {
    const inBatch = seenKeys.has(entry.key);
    seenKeys.add(entry.key);
    if (entry.kind !== 'update' || !entry.current) {
      continue;
    }
    updatesCount += 1;
    if (updates.length >= limit) {
      continue;
    }
    updates.push(toUpdateDetail(entry, inBatch));
  }

  return { updates, updatesCount, updatesTruncated: updatesCount > updates.length };
}

function toUpdateDetail(entry: DeclarationImportCommitEntry, inBatch: boolean): ImportUpdateDetail {
  const current = (entry.current ?? {}) as Record<string, unknown>;
  const next = (entry.nextRecord ?? {}) as Record<string, unknown>;
  const reasons = new Set<ImportUpdateReason>();
  const fields: ImportUpdateFieldChange[] = [];
  const reported = new Set<string>();

  for (const field of entry.changedFields) {
    if (TECHNICAL_FIELDS.has(field)) {
      continue;
    }
    const canonical = CANONICAL_BY_FIELD.get(field) ?? field;
    reasons.add(classifyField(field, readGroupValue(current, field, canonical)));
    if (reported.has(canonical)) {
      continue;
    }
    reported.add(canonical);
    fields.push({
      field: canonical,
      before: toJsonValue(readGroupValue(current, field, canonical)),
      after: toJsonValue(readGroupValue(next, field, canonical)),
    });
  }

  return {
    key: entry.key,
    soTk: normalizeStr(next.so_tk_full ?? next.so_tk ?? current.so_tk),
    nhanh: normalizeStr(next.nhanh ?? current.nhanh),
    reason: REASON_PRIORITY.find((reason) => reasons.has(reason)) ?? 'source_changed',
    inBatch,
    fields,
  };
}

/** Bản ghi đã có có thể chỉ lưu một alias (vd. `cong_ty` mà không có `company_name`). */
function readGroupValue(record: Record<string, unknown>, field: string, canonical: string): unknown {
  if (record[field] !== undefined) return record[field];
  if (record[canonical] !== undefined) return record[canonical];
  const group = ALIAS_GROUPS.find((members) => members[0] === canonical) ?? [];
  const alias = group.find((member) => record[member] !== undefined);
  return alias ? record[alias] : undefined;
}

function classifyField(field: string, before: unknown): ImportUpdateReason {
  if (SUFFIX_FIELDS.has(field)) {
    return 'suffix_promoted';
  }
  if (MANUAL_FIELDS.has(field) && isBlank(before)) {
    return 'filled_blank';
  }
  return 'source_changed';
}

function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'number') return !Number.isFinite(value) || value <= 0;
  return normalizeStr(value) === '';
}

function toJsonValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => toJsonValue(item));
  if (value && typeof value === 'object') {
    try {
      return JSON.parse(JSON.stringify(value));
    } catch {
      return String(value);
    }
  }
  return value;
}
