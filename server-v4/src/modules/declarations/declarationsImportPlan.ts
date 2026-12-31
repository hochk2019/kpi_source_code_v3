import {
  applyLicenseReconcileToRecord,
  reconcileLicenseCodes,
} from '../../../../packages/domain/src/licenseReconcile.js';
import {
  normalizeDeclarationNumber,
  normalizeMst,
  normalizeStr,
} from '../../legacy/legacy-normalizers.js';
import type { KpiRuleSet } from '../kpi-rules/kpiRuleDefaults.js';
import { payerKey, resolvePayer, type Decision, type PayerRole } from '../mst-roles/payerResolution.js';
import { resolveRuleEntry } from '../../../../packages/domain/src/ruleTimeline.js';
import type { RuleTimelineEntry } from '../../../../packages/domain/src/ruleTimeline.js';
import { isRegistrableTaxCode, type Assignee } from '../mst-assignments/mstPeriodRules.js';
import type { DeclarationRecord, DeclarationsRepository } from './DeclarationsRepository.js';
import { findBranchAliasCandidate, rebindToCandidate, soTksFromKeys } from './declarationsImportBranchAlias.js';
import {
  checkImportDeclarationNumber,
  describeDateSerialConversion,
  describeDeclarationPrefixWarning,
  formatInvalidDateMessage,
  formatInvalidSoTkMessage,
  formatSoTkNormalizedMessage,
  toImportIsoDate,
} from './declarationsImportFieldParsing.js';
import {
  buildNewRecordChangedFields,
  cloneRecord,
  createFieldReader,
  mapImportedDeclaration,
  mergeDeclarationRows,
  type DeclarationsImportPreviewRow,
  type ImportPayload,
} from './declarationsImportService.js';
import { supersededInBatch } from './declarationsImportQuiet.js';
import { checkReadiness, type ReadinessSource } from './declarationReadiness.js';
import type { PendingDeclaration } from './declarationPending.js';
import type {
  DeclarationImportCommitEntry,
  DeclarationImportRange,
  DeclarationsStore,
} from './declarationsStore.js';

export type ImportPlanIssueCode =
  | 'missing_so_tk'
  | 'invalid_date'
  | 'invalid_row'
  | 'invalid_so_tk'
  | 'deleted_branch_conflict'
  | 'so_tk_normalized'
  | 'date_serial_converted'
  | 'duplicate_in_file'
  | 'declaration_prefix';

/** `error`: dòng bị bỏ (đếm vào `invalid`); `warning`: dòng vẫn nhập (đếm vào `warnings`). */
export type ImportPlanIssueSeverity = 'error' | 'warning';

export type ImportPlanIssue = {
  rowNumber: number | null;
  code: ImportPlanIssueCode;
  severity: ImportPlanIssueSeverity;
  message: string;
};

export type ImportPlan = {
  pendingRows?: PendingDeclaration[];
  channelFills?: [number, string][];
  reboundSources?: Array<{ key: string; number: string; mst: string; branch: string }>;
  previewRows: DeclarationsImportPreviewRow[];
  commitEntries: DeclarationImportCommitEntry[];
  fetched: number;
  imported: number;
  updated: number;
  /** Invalid, filtered, unchanged and pending rows. */
  skipped: number;
  reviewLocked: number;
  /** Tờ đã rà soát được bổ sung trường còn trống (đã nằm trong `updated`). */
  reviewedFilled: number;
  /** Số tờ có thể khôi phục hoặc nhập lại, đã tính trong `imported`. */
  restored: number;
  /** Khóa cần người dùng xác nhận khi đồng bộ ECUS. */
  restoredKeys: string[];
  invalid: number;
  filteredByTaxCode: number;
  unchanged: number;
  /** Số dòng vẫn nhập nhưng có cảnh báo (không cộng vào `skipped`). */
  warnings: number;
  issues: ImportPlanIssue[];
  range: DeclarationImportRange;
  /** R2.5: số dòng xem trước cuối cùng không có nhân viên; MST mới (chưa có giai đoạn nào, hợp lệ theo T4). */
  assignment: {
    unassigned: number;
    newTaxCodes: string[];
  };
};

/**
 * Bảng tra người phụ trách theo MST cho kế hoạch nhập (design 5.1): `load()` đọc một lần
 * trước vòng lặp dòng; lỗi của `load()` không được nuốt — kế hoạch phải thất bại theo.
 */
export type ImportAssigneeLookup = {
  load(): Promise<{
    resolve(input: { mst: string; declaredAt: string; isExport: boolean }): Assignee;
    isKnown(mst: string): boolean;
    canonicalStaff?(name: string, declaredAt: string): { name: string; team: string };
  }>;
};

/**
 * Bộ quy tắc giấy phép cho kế hoạch nhập (design 5.1): nạp một lần trước vòng lặp;
 * khác bảng tra nhân viên, lỗi nạp bị nuốt thành null để việc nhập không hỏng theo (R3.5).
 */
export type ImportLicenseRulesLookup = {
  load(): Promise<{
    ruleSet: KpiRuleSet;
    /** Lịch áp dụng kèm bản chụp quy tắc từng mốc (spec unknown-type-codes R2.3 dùng để phân loại loại hình). */
    timeline?: Array<{ entry: RuleTimelineEntry; ruleSet: KpiRuleSet; stamp: string }>;
  } | null>;
};

export type DeclarationImportPlanDeps = {
  readiness?: ReadinessSource;
  store: Pick<DeclarationsStore, 'readEcusSyncConfig' | 'readPayerRoles'>;
  repository: Pick<
    DeclarationsRepository,
    'listDeclarationsByKeys' | 'listDeclarations' | 'coerceDeclarationRecord'
  > & Partial<Pick<DeclarationsRepository, 'listDeclarationsBySoTk' | 'listDeletedDeclarationKeys'>>;
  assignees?: ImportAssigneeLookup;
  licenseRules?: ImportLicenseRulesLookup;
};

const ISSUE_MESSAGES: Record<ImportPlanIssueCode, string> = {
  missing_so_tk: 'Thiếu số tờ khai.',
  invalid_date: 'Ngày tờ khai trống hoặc sai định dạng (dd/mm/yyyy).',
  invalid_row: 'Dòng không đọc được.',
  invalid_so_tk: 'Số tờ khai không hợp lệ (cần 11 hoặc 12 chữ số).',
  deleted_branch_conflict: 'Số tờ khai trùng với tờ đã xóa nhưng chưa xác định được nhánh. Hãy đối chiếu cột Nhánh với tờ đã lưu.',
  so_tk_normalized: 'Số tờ khai đã được chuẩn hóa.',
  date_serial_converted: 'Ô ngày dạng số đã được hiểu là ngày Excel.',
  duplicate_in_file: '',
  declaration_prefix: '',
};

type ImportMapOptions = { preferMonthFirst?: boolean; strictDeclarationNumber?: boolean };

/** Classifies why a raw row could not be mapped to a declaration. */
export function describeInvalidImportRow(input: unknown, options?: ImportMapOptions): ImportPlanIssueCode {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'invalid_row';
  }
  const getField = createFieldReader(input as Record<string, unknown>);
  const soTkInput = normalizeStr(getField('so_tk'));
  if (options?.strictDeclarationNumber && soTkInput && !checkImportDeclarationNumber(soTkInput).ok) {
    return 'invalid_so_tk';
  }
  if (!normalizeDeclarationNumber(soTkInput)) {
    return 'missing_so_tk';
  }
  const acceptExcelSerial = options?.strictDeclarationNumber === true;
  if (!toImportIsoDate(getField('date'), { preferMonthFirst: options?.preferMonthFirst, acceptExcelSerial })) {
    return 'invalid_date';
  }
  return 'invalid_row';
}

/** Số tờ khai gốc của dòng (đã bỏ khoảng trắng hai đầu), dùng cho thông điệp issue. */
function readRawSoTk(rawRow: unknown): string {
  if (!rawRow || typeof rawRow !== 'object' || Array.isArray(rawRow)) {
    return '';
  }
  return normalizeStr(createFieldReader(rawRow as Record<string, unknown>)('so_tk'));
}

/** Ngày gốc của dòng: `raw_date` (chữ gốc của ô, frontend gửi kèm) hoặc chính `date` (client gửi số serial). */
function readRawDate(rawRow: unknown): unknown {
  if (!rawRow || typeof rawRow !== 'object' || Array.isArray(rawRow)) {
    return '';
  }
  const getField = createFieldReader(rawRow as Record<string, unknown>);
  return normalizeStr(getField('raw_date')) || getField('date');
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

function resolveImportedPayer(
  role: PayerRole | undefined, rawAgency: string, day: string, ruleSet: KpiRuleSet | undefined,
): Decision | null {
  const decision = resolvePayer(role, rawAgency);
  const label = rawAgency.trim().toUpperCase();
  if (decision?.state !== 'pending' || decision.source !== 'role' || role?.needsReview || !label) return decision;

  // Nhãn cũ chỉ có nghĩa với MST và giai đoạn khai báo trong ngoại lệ đã lưu.
  const aliases = new Set<string | null>();
  for (const exception of ruleSet?.license?.exceptions ?? []) {
    if (normalizeMst(exception.taxCode) !== role?.mst || exception.legacyAgency?.trim().toUpperCase() !== label ||
        exception.from > day || (exception.to && exception.to < day)) continue;
    if (exception.scope === 'direct') aliases.add(null);
    if (exception.scope === 'agency' && exception.agencyTaxCode) aliases.add(normalizeMst(exception.agencyTaxCode));
  }
  if (aliases.size !== 1) return decision;
  const [payerTaxCode] = aliases;
  if (payerTaxCode === null && decision.direct && !decision.candidates.length) {
    return { ...decision, state: 'direct' };
  }
  if (payerTaxCode && decision.candidates.some(agency => agency.taxCode === payerTaxCode)) {
    return { ...decision, state: 'agency', payerTaxCode };
  }
  return decision;
}

export async function buildDeclarationImportPlan(
  deps: DeclarationImportPlanDeps,
  payload: ImportPayload,
): Promise<ImportPlan> {
  const syncConfig = await deps.store.readEcusSyncConfig().catch(() => null);
  const preferMonthFirst =
    payload.useEcusPreferMonthFirst === true && syncConfig?.preferMonthFirst === true;
  const rawRows = Array.isArray(payload.rawRows) ? payload.rawRows : [];
  const range = normalizeRangeInput(payload.rangeInput);
  const includeSet = new Set(normalizeTaxCodeList(payload.includeTaxCodes));
  const excludeSet = new Set(normalizeTaxCodeList(payload.excludeTaxCodes));
  const mapOptions = { preferMonthFirst, strictDeclarationNumber: payload.strictDeclarationNumber === true };
  const targetKeys = extractKeysFromRawRows(rawRows, mapOptions);
  const existingRows = targetKeys.length > 0
    ? await deps.repository.listDeclarationsByKeys(targetKeys)
    : await deps.repository.listDeclarations();
  const workingByKey = new Map(existingRows.map((row) => [row.key, cloneRecord(row)]));
  // QĐ-1: nạp thêm bản ghi cùng Số 11 (mọi nhánh) để tìm ứng viên lệch nhánh.
  if (targetKeys.length > 0 && deps.repository.listDeclarationsBySoTk) {
    for (const row of await deps.repository.listDeclarationsBySoTk(soTksFromKeys(targetKeys))) {
      if (!workingByKey.has(row.key)) workingByKey.set(row.key, cloneRecord(row));
    }
  }
  // Chỉ đối chiếu các khóa chưa có bản đang hoạt động. Tờ đã nhập lại vẫn cập nhật bình thường.
  const missingKeys = targetKeys.filter((key) => !workingByKey.has(key));
  const deletedKeys = new Set<string>();
  const deletedByNumber = new Map<string, Array<{ key: string; so_tk: string; nhanh: string }>>();
  const loadDeletedBranches = payload.includeHardDeleted === true || payload.strictDeclarationNumber === true;
  if (loadDeletedBranches && missingKeys.length && deps.repository.listDeletedDeclarationKeys) {
    for (const key of await deps.repository.listDeletedDeclarationKeys(missingKeys, payload.includeHardDeleted === true)) {
      if (workingByKey.has(key) || deletedKeys.has(key)) continue;
      deletedKeys.add(key);
      const separator = key.indexOf('_');
      const soTk = key.slice(0, separator);
      const rows = deletedByNumber.get(soTk) ?? [];
      rows.push({ key, so_tk: soTk, nhanh: key.slice(separator + 1) });
      deletedByNumber.set(soTk, rows);
    }
  }
  const mappedRows = rawRows.map((rawRow) => mapImportedDeclaration(rawRow, mapOptions));
  const pendingRows: PendingDeclaration[] = [];
  const reboundSources: NonNullable<ImportPlan['reboundSources']> = [];
  const channelFills: [number, string][] = [];
  const readiness = deps.readiness ? await checkReadiness(mappedRows.map((row, index) => {
    if (!row || shouldSkipByTaxCode(row.mst, includeSet, excludeSet)) return null;
    const field = createFieldReader(rawRows[index] as Record<string, unknown>);
    return {
      number: normalizeStr(row.so_tk_full).replace(/\D/g, ''), date: normalizeStr(row.date),
      branch: normalizeStr(row.nhanh), mst: normalizeMst(row.mst),
      rawChannel: normalizeStr(field('customs_channel')), rowNumber: resolveRowNumber(rawRows[index], index),
      sourceId: payload.strictDeclarationNumber ? '' : normalizeStr(field('ecus_source_id')),
    };
  }), deps.readiness) : [];
  const fileBranchesByNumber = new Map<string, Set<string>>();
  if (payload.strictDeclarationNumber && deletedByNumber.size) {
    mappedRows.forEach((row, index) => {
      const check = readiness[index];
      if (!row?.nhanh || !deletedByNumber.has(row.so_tk) || shouldSkipByTaxCode(row.mst, includeSet, excludeSet) ||
          (check && !('channel' in check))) return;
      const branches = fileBranchesByNumber.get(row.so_tk) ?? new Set<string>();
      branches.add(row.nhanh);
      fileBranchesByNumber.set(row.so_tk, branches);
    });
  }
  const roles = new Map<string, PayerRole[]>();
  const codes = new Set(mappedRows.filter(r => r && !workingByKey.has(r.key) && String(r.date) >= '2026-12-01')
    .map(r => String(r?.mst ?? '')).filter(Boolean));
  if (codes.size && deps.store.readPayerRoles) {
    for (const r of await deps.store.readPayerRoles([...codes])) {
      const group = roles.get(r.mst) ?? [];
      group.push(r);
      roles.set(r.mst, group);
    }
  }
  const restoreCandidates = roles.size && !loadDeletedBranches && missingKeys.length
    ? new Set(await deps.repository.listDeletedDeclarationKeys?.(missingKeys) ?? []) : null;
  const autoAssignStaff = payload.autoAssignStaff !== false;
  // Tắt gán theo MST vẫn tra tổ theo ngày nếu Excel đã có nhân viên.
  const needsRoster = mappedRows.some((row) => row && normalizeStr(row.nhan_vien));
  const lookup = deps.assignees && (autoAssignStaff || needsRoster) ? await deps.assignees.load() : null;
  // R3.5: không đọc được quy tắc giấy phép thì nhập vẫn tiếp tục như trước; phần đối chiếu sau commit tự báo lỗi.
  const licenseRules = deps.licenseRules
    ? await deps.licenseRules.load().catch(() => null)
    : null;
  const timeline = licenseRules?.timeline?.map(r => r.entry) ?? [];
  const ruleSetOn = (day: string) => {
    const hit = timeline.length ? resolveRuleEntry(timeline, day) : null;
    return (hit && licenseRules?.timeline?.find(r => r.entry === hit)?.ruleSet) ?? licenseRules?.ruleSet;
  };
  const withLicensePolicy = (record: DeclarationRecord, ruleSet = ruleSetOn(String(record.date ?? ''))): DeclarationRecord => {
    if (!ruleSet || record.reviewed || record.licenseRuleStamp === 'manual') return record;
    const result = reconcileLicenseCodes({
      ...record, sourceCodes: record.licenseSourceCodes, agencyText: record.agency_text ?? record.agency,
    }, ruleSet);
    const next = applyLicenseReconcileToRecord(record, result) as DeclarationRecord;
    if (result.pendingCodes?.length) next.licensePendingCodes = result.pendingCodes;
    return next;
  };
  const previewRows: DeclarationsImportPreviewRow[] = [];
  const commitEntries: DeclarationImportCommitEntry[] = [];
  const issues: ImportPlanIssue[] = [];
  const mappedMsts = new Set<string>();
  let invalid = 0;
  let filteredByTaxCode = 0;
  let unchanged = 0;
  let reviewLocked = 0;
  let reviewedFilled = 0;
  let imported = 0;
  let updated = 0;
  let warnings = 0;

  // Q3: map truoc mot lan de tinh cac dong bi thay the trong chinh batch nay;
  // dong do khong bao gio duoc merge, dem vao unchanged.
  const superseded = supersededInBatch(
    mappedRows.map((row, i) => !row || (readiness[i] && !('channel' in readiness[i])) ? { key: '' } : row),
  );
  const firstRowNumberByKey = new Map<string, number>();

  for (const [index, rawRow] of rawRows.entries()) {
    let mapped = mappedRows[index];
    if (!mapped) {
      invalid += 1;
      const code = describeInvalidImportRow(rawRow, mapOptions);
      const message =
        code === 'invalid_so_tk'
          ? formatInvalidSoTkMessage(readRawSoTk(rawRow))
          : code === 'invalid_date'
            ? formatInvalidDateMessage(String(readRawDate(rawRow) ?? '').trim())
            : ISSUE_MESSAGES[code];
      issues.push({ rowNumber: resolveRowNumber(rawRow, index), code, severity: 'error', message });
      continue;
    }
    if (shouldSkipByTaxCode(mapped.mst, includeSet, excludeSet)) {
      filteredByTaxCode += 1;
      continue;
    }

    const check = readiness[index];
    if (check && 'pending' in check) {
      pendingRows.push(check.pending);
      continue;
    }
    if (check && 'superseded' in check) {
      unchanged += 1;
      continue;
    }
    if (check && check.channel !== mapped.customs_channel) {
      mapped.customs_channel = check.channel;
      channelFills.push([index, check.channel]);
    }
    if (mapOptions.strictDeclarationNumber) {
      // Nguồn Excel: cảnh báo không bỏ dòng; `warnings` đếm số dòng, không đếm số cảnh báo.
      const rowNumber = resolveRowNumber(rawRow, index);
      const rowWarnings: ImportPlanIssue[] = [];
      // cng-310: hai dòng cùng tờ khai trong một file — dòng sau thắng, báo để người nhập biết.
      // Chỉ nguồn file: ECUS có thể trả nhiều dòng cùng một tờ khai một cách hợp lệ.
      const declarationKey = String(mapped.key ?? '');
      const firstRow = declarationKey ? firstRowNumberByKey.get(declarationKey) : undefined;
      if (firstRow !== undefined && firstRow !== rowNumber) {
        const soTkLabel = String(mapped.so_tk_full ?? mapped.so_tk ?? '').trim();
        rowWarnings.push({
          rowNumber,
          code: 'duplicate_in_file',
          severity: 'warning',
          message: `Dòng ${rowNumber} trùng tờ khai ${soTkLabel} với dòng ${firstRow} trong cùng file; dùng dòng ${rowNumber}.`,
        });
      } else if (declarationKey && firstRow === undefined) {
        firstRowNumberByKey.set(declarationKey, rowNumber);
      }
      const rawSoTk = readRawSoTk(rawRow);
      const fullSoTk = String(mapped.so_tk_full ?? '');
      if (rawSoTk && rawSoTk !== fullSoTk) {
        const message = formatSoTkNormalizedMessage(rawSoTk, fullSoTk);
        rowWarnings.push({ rowNumber, code: 'so_tk_normalized', severity: 'warning', message });
      }
      const dateMessage = describeDateSerialConversion(readRawDate(rawRow), String(mapped.date ?? ''));
      if (dateMessage) {
        rowWarnings.push({ rowNumber, code: 'date_serial_converted', severity: 'warning', message: dateMessage });
      }
      const prefixMessage = describeDeclarationPrefixWarning(mapped.so_tk ?? mapped.so_tk_full);
      if (prefixMessage) {
        rowWarnings.push({ rowNumber, code: 'declaration_prefix', severity: 'warning', message: prefixMessage });
      }
      if (rowWarnings.length > 0) {
        warnings += 1;
        issues.push(...rowWarnings);
      }
    }

    const mappedMst = String(mapped.mst ?? '');
    if (mappedMst) {
      mappedMsts.add(mappedMst);
    }
    // R2.1/R2.2: chỉ gán khi dòng chưa có nhân viên; merge sau đó giữ R2.3 (fillIfBlank).
    if (autoAssignStaff && lookup && !normalizeStr(mapped.nhan_vien)) {
      const hit = lookup.resolve({
        mst: mappedMst,
        declaredAt: String(mapped.date ?? ''),
        isExport: mapped.is_export === true,
      });
      if (hit.staff) {
        mapped.nhan_vien = hit.staff;
        mapped.staff_name_snapshot = hit.staff;
        if (!normalizeStr(mapped.team)) {
          mapped.team = hit.team;
          mapped.team_name_snapshot = hit.team;
        }
      }
    }
    // R6.2 (design 5.6): dòng đã có nhân viên thì chuẩn hóa tên qua alias và đóng dấu tổ
    // của ngày tờ khai; không bao giờ ghi đè tổ dòng đã mang sẵn.
    if (lookup && normalizeStr(mapped.nhan_vien) && lookup.canonicalStaff) {
      const canonical = lookup.canonicalStaff(normalizeStr(mapped.nhan_vien), String(mapped.date ?? ''));
      if (canonical.name && canonical.name !== normalizeStr(mapped.nhan_vien)) {
        mapped.nhan_vien = canonical.name;
        mapped.staff_name_snapshot = canonical.name;
      }
      if (canonical.name && !normalizeStr(mapped.team)) {
        mapped.team = canonical.team;
        mapped.team_name_snapshot = canonical.team;
      }
    }

    if (superseded.has(index)) {
      unchanged += 1;
      continue;
    }

    const originalBranch = normalizeStr(mapped.nhanh);
    const mappedNumber = mapped.so_tk;
    let existing = workingByKey.get(mapped.key) ?? null;
    const deleted = deletedByNumber.get(mappedNumber) ?? [];
    const deletedAlias = findBranchAliasCandidate(mapped, deleted);
    if (payload.strictDeclarationNumber && !existing && !deletedKeys.has(mapped.key) && deleted.length &&
        (!deletedAlias || deleted.length > 1 || (fileBranchesByNumber.get(mappedNumber)?.size ?? 0) > 1 ||
          [...workingByKey.values()].some(row => row.so_tk === mappedNumber && row.key !== deletedAlias.key))) {
      invalid += 1;
      issues.push({ rowNumber: resolveRowNumber(rawRow, index), code: 'deleted_branch_conflict', severity: 'error',
        message: ISSUE_MESSAGES.deleted_branch_conflict });
      continue;
    }
    const alias = existing || deletedKeys.has(mapped.key) ? null : findBranchAliasCandidate(mapped, workingByKey.values());
    if (alias) {
      // Gộp như hàng cùng khóa: giữ khóa, nhánh, id, declaration_id của ứng viên (QĐ-1).
      mapped = rebindToCandidate(mapped, alias);
      existing = alias;
    }
    if (!existing && !deletedKeys.has(mapped.key)) {
      if (deletedAlias) {
        mapped = rebindToCandidate(mapped, deletedAlias);
        existing = workingByKey.get(mapped.key) ?? null;
      } else if (!mapped.nhanh && deleted.length > 1) {
        // Không tự chọn một nhánh khi nguồn thiếu nhánh. Yêu cầu xác nhận nhập lại từ nguồn.
        deletedKeys.add(mapped.key);
      }
    }
    if (originalBranch !== normalizeStr(mapped.nhanh)) {
      reboundSources.push({ key: mapped.key, number: normalizeStr(mapped.so_tk_full), mst: mappedMst, branch: originalBranch });
    }
    if (!existing) {
      const day = String(mapped.date ?? '');
      const role = day >= '2026-12-01' && !deletedKeys.has(mapped.key) && !restoreCandidates?.has(mapped.key)
        ? roles.get(mappedMst)?.find(r => r.day <= day) : undefined;
      const ruleSet = ruleSetOn(day);
      const decision = resolveImportedPayer(role, String(mapped.agency_text ?? ''), day, ruleSet);
      if (decision) {
        const key = decision.payerTaxCode ?? decision.payerLegacyKey;
        const agency = decision.candidates.find(a => payerKey(a) === key)?.name ?? '';
        mapped.agency_text = mapped.agency = mapped.dai_ly = agency;
        mapped.payerDecision = decision;
        mapped.payerState = decision.state;
        mapped.payerTaxCode = decision.payerTaxCode;
        mapped.payerCandidates = decision.candidates;
        mapped.allowDirect = decision.direct;
        mapped.payerSuggestion = decision.state === 'pending' ? decision.candidates[0]?.name : '';
      }
      mapped = withLicensePolicy(mapped, ruleSet);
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
    if (merged.changed && !merged.locked) merged.row = withLicensePolicy(merged.row as DeclarationRecord);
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
    if (merged.filledReviewed) {
      reviewedFilled += 1;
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

  const insertKeys = commitEntries.filter((entry) => entry.kind === 'insert').map((entry) => entry.key);
  const restoredKeys = restoreCandidates ? insertKeys.filter(key => restoreCandidates.has(key)) : loadDeletedBranches
    ? insertKeys.filter((key) => deletedKeys.has(key))
    : (await deps.repository.listDeletedDeclarationKeys?.(insertKeys) ?? []).filter(key => insertKeys.includes(key));
  const restored = restoredKeys.length;

  return {
    previewRows,
    commitEntries,
    fetched: previewRows.length,
    imported,
    updated,
    skipped: invalid + filteredByTaxCode + unchanged + pendingRows.length,
    pendingRows,
    reboundSources,
    channelFills,
    reviewLocked,
    reviewedFilled,
    restored,
    restoredKeys,
    invalid,
    filteredByTaxCode,
    unchanged,
    warnings,
    issues,
    range,
    assignment: {
      unassigned: previewRows.filter((row) => !normalizeStr(row.nhan_vien)).length,
      newTaxCodes: autoAssignStaff && lookup
        ? Array.from(mappedMsts).filter((mst) => isRegistrableTaxCode(mst) && !lookup.isKnown(mst))
        : [],
    },
  };
}

/**
 * Một tờ có thể tạo cả lệnh thêm và sửa khi nguồn lặp dòng.
 * Đếm tờ bị bỏ qua theo khóa, nhưng đếm số dòng bỏ qua theo lệnh.
 */
export function selectCommitEntries(
  plan: ImportPlan,
  restoreDeleted: boolean | undefined,
): {
  entries: DeclarationImportCommitEntry[];
  imported: number;
  updated: number;
  skipped: number;
  deletedSkipped: number;
  restored: number;
} {
  if (restoreDeleted !== false) {
    return {
      entries: plan.commitEntries,
      imported: plan.imported,
      updated: plan.updated,
      skipped: plan.skipped,
      deletedSkipped: 0,
      restored: plan.restored,
    };
  }

  const deleted = new Set(plan.restoredKeys);
  const entries = plan.commitEntries.filter((entry) => !deleted.has(entry.key));
  const deletedSkipped = deleted.size;
  const imported = plan.imported - deletedSkipped;
  return {
    entries,
    imported,
    updated: entries.length - imported,
    skipped: plan.skipped + (plan.commitEntries.length - entries.length),
    deletedSkipped,
    restored: 0,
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

function extractKeysFromRawRows(rawRows: unknown[], options?: ImportMapOptions): string[] {
  const keys: string[] = [];
  for (const rawRow of rawRows) {
    const mapped = mapImportedDeclaration(rawRow, options);
    if (mapped?.key) {
      keys.push(mapped.key);
    }
  }
  return keys;
}
