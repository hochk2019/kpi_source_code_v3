import {
  normalizeDeclarationNumber,
  normalizeMst,
  normalizeStr,
  slugify,
} from '../../legacy/legacy-normalizers.js';
import type { DeclarationRecord, DeclarationsRepository } from './DeclarationsRepository.js';
import { checkImportDeclarationNumber, toImportIsoDate } from './declarationsImportFieldParsing.js';
import { licenceSettled, suffixOf } from './declarationsImportQuiet.js';
import {
  buildDeclarationImportPlan,
  normalizeRangeInput,
  normalizeTaxCodeList,
  selectCommitEntries,
  type ImportAssigneeLookup,
  type ImportLicenseRulesLookup,
  type ImportPlan,
} from './declarationsImportPlan.js';
import {
  computeEcusPreviewHash,
  readinessHash,
  toImportPreviewPayload,
  type ImportPreviewAction,
  type ImportPreviewPayload,
} from './declarationsImportPreviewPayload.js';
import { buildImportUpdateSummary, type ImportUpdateDetail } from './declarationsImportUpdates.js';
import { resolveUnknownTypeCodesAfterCommit } from './importUnknownTypeCodes.js';
import { recordReadiness } from './declarationReadiness.js';
import { normalizeCustomsChannel } from '../../../../packages/domain/src/customsChannel.js';
import { fixMixedUpperCase } from '../../../../packages/domain/src/companyNameCase.js';
import type { UnclassifiedTypeCode } from '../../../../packages/domain/src/unclassifiedTypeCodes.js';
import { DeclarationsHttpError } from './declarationsService.js';
import type { RecordRangeResult } from '../ecus-operators/ecusOperatorsService.js';
import type { ReconcileSummary } from './licenseReconcileService.js';
import type {
  DeclarationActor,
  DeclarationImportCommitEntry,
  DeclarationImportRange,
  DeclarationsStore,
} from './declarationsStore.js';
import type { EcusImportRunner } from './ecusCoDiscrepancyRunner.js';
import { ImportSnapshotCache } from './declarationsImportSnapshotCache.js';

export type ImportStage = 'querying' | 'planning' | 'writing' | 'finalizing';
export type ImportStageEvent = {
  stage: ImportStage;
  written?: number;
  total?: number;
  fetched?: number;
  fromSnapshot?: boolean;
};

const FIELD_ALIASES = Object.freeze({
  so_tk: ['declaration_no', 'declarationNumber', 'so_to_khai'],
  nhanh: ['branch', 'branch_code', 'chi_nhanh'],
  date: ['declared_at', 'declaredAt', 'ngay', 'ngay_dk', 'ngay_dang_ky', 'registered_at'],
  mst: ['tax_code', 'taxCode', 'ma_so_thue'],
  cong_ty: ['company_name', 'companyName', 'ten_dn'],
  loai_hinh: ['customs_type_code', 'customsTypeCode', 'ma_loai_hinh'],
  num_items: ['item_count', 'itemCount', 'items', 'muc_hang'],
  licenses: ['license_count', 'licenseCount', 'so_luong_gp', 'licenseManualCount'],
  license_codes: ['licenseCodes', 'licenseSourceCodes', 'license_source_codes'],
  license_excluded_codes: ['licenseExcludedCodes', 'license_excluded_codes'],
  agency: ['dai_ly', 'agency_text', 'agencyText'],
  nhan_vien: ['staff_name_snapshot', 'staffName'],
  team: ['team_name_snapshot', 'teamName'],
  // `co_count_num`: cột số dòng C/O của truy vấn ECUS mặc định (`ecusSyncConfig.ts`); đặt trước nhãn `co`.
  co_line_count: ['coLineCount', 'co_count_num', 'co', 'co_lines'],
  is_export: ['isExport'],
  ma_hq: ['customs_office_code', 'customsOfficeCode', 'ma_dia_diem_dk', 'ma_dd_dk'],
  ten_hq: ['customs_office_name', 'customsOfficeName', 'ten_dia_diem_dk'],
  customs_channel: ['customs_channel', 'phan_luong', 'pluong', 'customsChannel'],
});

export type ImportPayload = {
  rawRows?: unknown[];
  rangeInput?: {
    from?: string;
    to?: string;
  };
  includeTaxCodes?: string[];
  excludeTaxCodes?: string[];
  requestTimeout?: number;
  /** Chỉ Nguồn Excel: kiểm và chuẩn hóa số tờ khai (QĐ-5), hiểu ô ngày số serial là ngày Excel (cng-q2t); ECUS giữ hành vi cũ. */
  strictDeclarationNumber?: boolean;
  /** R2.4: checkbox "Tự gán nhân viên theo bảng gán MST" của wizard Excel; `false` tắt gán, mặc định (và ECUS) luôn gán. */
  autoAssignStaff?: boolean;
  /** Chỉ đồng bộ ECUS: đọc `preferMonthFirst` từ cấu hình ECUS; nhập file luôn hiểu ngày theo dd/mm. */
  useEcusPreferMonthFirst?: boolean;
  includeHardDeleted?: boolean;
};

export type DeclarationsImportPreviewRow = Record<string, unknown> & {
  status: 'new' | 'existing';
  locked: boolean;
  changedFields: string[];
  /** Set by `toImportPreviewPayload`; absent on raw plan rows. */
  action?: ImportPreviewAction;
};

export type DeclarationsImportPreviewResponse = {
  rows: DeclarationsImportPreviewRow[];
  limited: boolean;
  fetched: number;
  range: DeclarationImportRange;
  previewHash: string;
} & Partial<Pick<ImportPreviewPayload, 'source' | 'summary' | 'issues' | 'issuesTruncated' | 'rowsTruncated' | 'rowsByAction'>>;

export type DeclarationsImportCommitRequest = ImportPayload & {
  fetchedTotal?: number;
  actor?: string;
  reason?: string;
  previewHash?: string;
  /** ECUS chỉ nhập lại tờ đã xóa khi người dùng chọn rõ ràng. */
  restoreDeleted?: boolean;
};

export type MstRegistrationSummary = { added: number; failed: boolean };

export type MstDiscoveryPort = {
  register(items: Array<{ mst: string; company: string }>, actor: string, source: 'ecus' | 'file'): Promise<number>;
};

/** Cổng đối chiếu giấy phép sau khi ghi nhập; lỗi nằm trong `failed`, không ném (design 5.2). */
export type ImportLicenseReconcilePort = {
  reconcileKeys(keys: string[], input: { mode: 'import' | 'keys'; actor: string }): Promise<ReconcileSummary>;
};

export type DeclarationsImportCommitResponse = {
  pending?: number;
  fetched: number;
  imported: number;
  updated: number;
  skipped: number;
  reviewLocked: number;
  /** Số tờ đã xóa không được nhập lại. */
  deletedSkipped: number;
  /** Số dòng sẽ được khôi phục. Bằng 0 khi người dùng chọn không khôi phục. */
  restored: number;
  runAt: string;
  actor: string;
  reason: string;
  range: DeclarationImportRange;
  mstRegistration: MstRegistrationSummary;
  /** Tổng kết đối chiếu giấy phép sau commit; null khi máy chủ không nối phần này. */
  licenseReconcile?: ReconcileSummary | null;
  /** Tổng kết ghi nhận máy truyền từ ECUS sau commit (design 5.4); null khi commit mang rawRows hoặc máy chủ không nối phần này. */
  operators?: RecordRangeResult | null;
  /** Chi tiết tờ khai đã có bị cập nhật (task 14.3); danh sách job chỉ giữ `updatesCount`. */
  updates?: ImportUpdateDetail[];
  updatesCount?: number;
  updatesTruncated?: boolean;
  /** Loại hình chưa có trong quy tắc KPI của các tờ vừa ghi nhập (spec unknown-type-codes R2.3); rỗng khi không có hoặc không phân loại được. */
  unknownTypeCodes?: UnclassifiedTypeCode[];
  usedPreviewSnapshot?: boolean;
};

function collectMstDiscoveryItems(entries: readonly DeclarationImportCommitEntry[]): Array<{ mst: string; company: string }> {
  const seen = new Set<string>();
  const items: Array<{ mst: string; company: string }> = [];
  for (const entry of entries) {
    const mst = normalizeStr(entry.nextRecord?.mst);
    const company = normalizeStr(entry.nextRecord?.cong_ty);
    if (!mst) continue;
    const key = `${mst}\u0000${company}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ mst, company });
  }
  return items;
}

export async function registerMstDiscoveryAfterCommit(input: {
  port?: MstDiscoveryPort;
  entries: readonly DeclarationImportCommitEntry[];
  actor: string;
  source: 'ecus' | 'file';
}): Promise<MstRegistrationSummary> {
  const items = collectMstDiscoveryItems(input.entries);
  if (!input.port || items.length === 0) return { added: 0, failed: false };
  try {
    return { added: await input.port.register(items, input.actor, input.source), failed: false };
  } catch (error) {
    console.warn('[mst-register]', error);
    return { added: 0, failed: true };
  }
}

const IMPORT_RECONCILE_FAILURE = 'Máy chủ gặp lỗi khi đối chiếu giấy phép.';

function failedImportReconcileSummary(): ReconcileSummary {
  return {
    checked: 0,
    changed: 0,
    stamped: 0,
    skippedNoSource: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    skippedBeforeApplyFrom: 0,
    alreadyCurrent: 0,
    ruleStamp: '',
    ruleSetName: '',
    failed: IMPORT_RECONCILE_FAILURE,
  };
}

/** Đối chiếu sau khi ghi nhập không bao giờ được làm hỏng chính việc nhập (R3.2). */
export async function reconcileLicenseKeysAfterCommit(input: {
  port?: ImportLicenseReconcilePort;
  entries: readonly DeclarationImportCommitEntry[];
  actor: string;
}): Promise<ReconcileSummary | null> {
  if (!input.port) return null;
  try {
    return await input.port.reconcileKeys(
      input.entries.map((entry) => entry.key),
      { mode: 'import', actor: input.actor },
    );
  } catch (error) {
    console.error('[license-reconcile] import reconcile failed', error instanceof Error ? error.message : error);
    return failedImportReconcileSummary();
  }
}

type ResolvedImportSource = {
  rawRows: unknown[];
  fetched: number;
  limited: boolean;
  range: DeclarationImportRange;
};

function isPromiseLike(value: unknown): value is Promise<unknown> {
  return Boolean(value) && typeof (value as Promise<unknown>).then === 'function';
}

type MergeResult = {
  row: Record<string, unknown>;
  changed: boolean;
  locked?: boolean;
  /** Tờ đã rà soát được bổ sung ít nhất một trường còn trống (không tính nâng hậu tố số tờ khai). */
  filledReviewed?: boolean;
  changedFields: string[];
};

export class DeclarationsImportService {
  constructor(
    private readonly repository: DeclarationsRepository,
    private readonly store: DeclarationsStore,
    private readonly ecusImportRunner: EcusImportRunner | null = null,
    private readonly assignees?: ImportAssigneeLookup,
    private readonly mstDiscovery?: MstDiscoveryPort,
    private readonly licenseRules?: ImportLicenseRulesLookup,
    private readonly licenseReconcile?: ImportLicenseReconcilePort,
    private readonly operators?: {
      recordRange(range: DeclarationImportRange, actor: string, keys: readonly string[], pending?: readonly string[]): Promise<RecordRangeResult>;
    },
    private readonly snapshotCache: ImportSnapshotCache = new ImportSnapshotCache(),
  ) {}

  async previewEcusImport(
    actor: DeclarationActor,
    payload: ImportPayload,
    options: {
      /** Giới hạn số dòng LẤY từ ECUS. */
      limit?: number;
      /** Giới hạn số dòng TRẢ VỀ (chỉ cắt `rows`, không đổi summary/previewHash). */
      rowsLimit?: number;
      requestTimeout?: number;
    } = {},
  ): Promise<DeclarationsImportPreviewResponse> {
    this.requireSyncManage(actor);
    const source = await this.resolveImportSource(payload, {
      limit: options.limit,
      requestTimeout: options.requestTimeout,
    });
    const plan = await this.buildImportPlan({
      ...payload,
      strictDeclarationNumber: false,
      rawRows: source.rawRows,
      rangeInput: source.range,
      useEcusPreferMonthFirst: true,
      includeHardDeleted: true,
    });

    const preview = toImportPreviewPayload(plan, {
      source: 'ecus',
      fetched: source.fetched,
      limited: source.limited,
      range: source.range,
      rawRows: source.rawRows,
      rowsLimit: options.rowsLimit,
    });

    if (!Array.isArray(payload.rawRows) && source.limited === false) {
      this.snapshotCache.put({
        previewHash: preview.previewHash,
        rawRows: source.rawRows,
        fetched: source.fetched,
        range: source.range,
        includeTaxCodes: snapshotTaxCodeList(payload.includeTaxCodes),
        excludeTaxCodes: snapshotTaxCodeList(payload.excludeTaxCodes),
      });
    }

    return preview;
  }

  async commitEcusImport(
    actor: DeclarationActor,
    payload: DeclarationsImportCommitRequest,
    hooks?: { onStage?: (event: ImportStageEvent) => void | Promise<void> },
  ): Promise<DeclarationsImportCommitResponse> {
    this.requireSyncManage(actor);
    const pendingStageHooks: Promise<unknown>[] = [];
    const emitStage = async (event: ImportStageEvent) => {
      try {
        const outcome = hooks?.onStage?.(event);
        if (isPromiseLike(outcome)) {
          pendingStageHooks.push(outcome);
          await outcome;
        }
      } catch {
        // Stage hooks are best-effort and must not break commit.
      }
    };
    const flushStageHooks = async () => {
      if (pendingStageHooks.length === 0) {
        return;
      }
      const pending = pendingStageHooks.splice(0, pendingStageHooks.length);
      await Promise.allSettled(pending);
    };

    let usedPreviewSnapshot = false;
    const filterKey = buildSnapshotFilterKey(payload);
    let source: ResolvedImportSource;

    if (Array.isArray(payload.rawRows)) {
      source = await this.resolveImportSource(payload);
    } else if (payload.previewHash) {
      const snapshot = this.snapshotCache.take({
        previewHash: payload.previewHash,
        range: filterKey.range,
        includeTaxCodes: filterKey.includeTaxCodes,
        excludeTaxCodes: filterKey.excludeTaxCodes,
      });
      if (snapshot) {
        source = {
          rawRows: snapshot.rawRows,
          fetched: snapshot.fetched,
          limited: false,
          range: snapshot.range,
        };
        usedPreviewSnapshot = true;
      } else {
        await emitStage({ stage: 'querying' });
        source = await this.resolveImportSource(payload);
      }
    } else {
      await emitStage({ stage: 'querying' });
      source = await this.resolveImportSource(payload);
    }

    await emitStage({
      stage: 'planning',
      fetched: source.fetched,
      fromSnapshot: usedPreviewSnapshot,
    });

    const plan = await this.buildImportPlan({
      ...payload,
      strictDeclarationNumber: false,
      rawRows: source.rawRows,
      rangeInput: source.range,
      useEcusPreferMonthFirst: true,
      includeHardDeleted: true,
    });
    if (payload.previewHash && payload.previewHash !== readinessHash(computeEcusPreviewHash(source.rawRows, plan.restoredKeys), plan)) {
      throw new DeclarationsHttpError(
        409,
        'preview_stale',
        'Dữ liệu ECUS hoặc danh sách tờ đã xóa đã thay đổi. Vui lòng xem lại trước khi đồng bộ.',
      );
    }
    const runAt = new Date().toISOString();
    const commitActor = actor.username || 'ecus-bridge-service';
    const reason = normalizeStr(payload.reason) || 'manual';
    const fetchedTotal = Number.isFinite(Number(payload.fetchedTotal))
      ? Number(payload.fetchedTotal)
      : source.fetched;

    const write = selectCommitEntries(plan, payload.restoreDeleted === true);
    const writingTotal = write.entries.length;
    await emitStage({ stage: 'writing', written: 0, total: writingTotal });

    try {
      await recordReadiness(this.store, plan, payload.restoreDeleted === true, {
        entries: write.entries,
        restoreDeletedKeys: write.restored ? plan.restoredKeys : [],
        actor: commitActor,
        reason,
        runAt,
        range: plan.range,
        onProgress: (written, total) => {
          const outcome = hooks?.onStage?.({ stage: 'writing', written, total });
          if (isPromiseLike(outcome)) {
            pendingStageHooks.push(outcome);
          }
        },
      });
    } finally {
      // Chờ các lần ghi tiến trình đang dở: không để chúng đè lên trạng thái cuối (completed/failed) của job.
      await flushStageHooks();
    }

    await emitStage({ stage: 'finalizing' });
    await flushStageHooks();
    const mstRegistration = await registerMstDiscoveryAfterCommit({
      port: this.mstDiscovery,
      entries: write.entries,
      actor: commitActor,
      source: 'ecus',
    });
    const licenseReconcile = await reconcileLicenseKeysAfterCommit({
      port: this.licenseReconcile,
      entries: write.entries,
      actor: commitActor,
    });
    // design 5.4: commit lay tu ECUS (khong mang rawRows) thi ghi nhan may truyen; loi cua
    // recordRange khong bao gio lam hong commit vi service tu nuot loi ben trong.
    let operators = null;
    if (!Array.isArray(payload.rawRows) && this.operators) {
      // Xét các bản ghi thực sự có trong lượt ECUS, gồm tờ về thêm nhật ký dù nội dung không đổi.
      const restoredKeys = new Set(plan.restoredKeys);
      const candidates = plan.previewRows.flatMap(row =>
        (row.status === 'new' || row.status === 'existing') &&
        typeof row.key === 'string' && !row.locked && !restoredKeys.has(row.key) ? [row.key] : []);
      if (candidates.length) {
        operators = plan.pendingRows?.length
          ? await this.operators.recordRange(source.range, commitActor, candidates, plan.pendingRows.map(row => row.number))
          : await this.operators.recordRange(source.range, commitActor, candidates);
      }
    }
    const unknownTypeCodes = await resolveUnknownTypeCodesAfterCommit({
      licenseRules: this.licenseRules,
      entries: write.entries,
    });

    if (payload.previewHash) {
      this.snapshotCache.delete(payload.previewHash);
    }

    return {
      fetched: fetchedTotal,
      ...(plan.pendingRows?.length ? { pending: plan.pendingRows.length } : {}),
      imported: write.imported,
      updated: write.updated,
      skipped: write.skipped,
      reviewLocked: plan.reviewLocked,
      deletedSkipped: write.deletedSkipped,
      restored: write.restored,
      runAt,
      actor: commitActor,
      reason,
      range: source.range,
      mstRegistration,
      licenseReconcile,
      operators,
      unknownTypeCodes,
      usedPreviewSnapshot,
      ...buildImportUpdateSummary(write.entries),
    };
  }

  private async resolveImportSource(
    payload: ImportPayload,
    options: {
      limit?: number;
      requestTimeout?: number;
    } = {},
  ): Promise<ResolvedImportSource> {
    const range = normalizeRangeInput(payload.rangeInput);
    if (Array.isArray(payload.rawRows)) {
      return {
        rawRows: payload.rawRows,
        fetched: payload.rawRows.length,
        limited: false,
        range,
      };
    }

    if (!this.ecusImportRunner) {
      return {
        rawRows: [],
        fetched: 0,
        limited: false,
        range,
      };
    }

    const fetched = await this.ecusImportRunner.fetch(range, {
      limit: options.limit,
      includeTaxCodes: normalizeOptionalTaxCodeList(payload.includeTaxCodes),
      excludeTaxCodes: normalizeOptionalTaxCodeList(payload.excludeTaxCodes),
      requestTimeout: options.requestTimeout ?? payload.requestTimeout,
    });

    return {
      rawRows: fetched.rawRows,
      fetched: fetched.fetched,
      limited: fetched.limited,
      range: fetched.range,
    };
  }

  clearPreviewSnapshots(): void {
    this.snapshotCache.clear();
  }

  /** Shared read-only planning step; callers MUST enforce permissions before committing. */
  buildImportPlan(payload: ImportPayload): Promise<ImportPlan> {
    return buildDeclarationImportPlan(
      {
        store: this.store, repository: this.repository, assignees: this.assignees, licenseRules: this.licenseRules,
        readiness: {
          source: payload.strictDeclarationNumber ? 'file' : 'ecus',
          lookup: this.ecusImportRunner?.fetchReadiness?.bind(this.ecusImportRunner),
        },
      },
      payload,
    );
  }

  private requireSyncManage(actor: DeclarationActor): void {
    if (!actor.permissions?.syncManage) {
      throw new DeclarationsHttpError(403, 'forbidden', 'Bạn không có quyền quản lý đồng bộ ECUS.');
    }
  }
}

export function mapImportedDeclaration(
  input: unknown,
  options?: { preferMonthFirst?: boolean; strictDeclarationNumber?: boolean },
): DeclarationRecord | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }

  const record = input as Record<string, unknown>;
  const getField = createFieldReader(record);
  const soTkInput = normalizeStr(getField('so_tk'));
  const soTkCheck = options?.strictDeclarationNumber && soTkInput ? checkImportDeclarationNumber(soTkInput) : null;
  if (soTkCheck && !soTkCheck.ok) return null;
  const soTkRaw = soTkCheck && soTkCheck.ok ? soTkCheck.value : soTkInput;
  const soTk = normalizeDeclarationNumber(soTkRaw);
  const nhanh = normalizeStr(getField('nhanh'));
  const date = toImportIsoDate(getField('date'), {
    preferMonthFirst: options?.preferMonthFirst,
    acceptExcelSerial: options?.strictDeclarationNumber === true,
  });

  if (!soTk || !date) {
    return null;
  }

  const loaiHinh = normalizeStr(getField('loai_hinh'));
  const mst = normalizeMst(getField('mst'));
  const company = fixMixedUpperCase(normalizeStr(getField('cong_ty')));
  const agency = normalizeStr(getField('agency'));
  const nhanVien = normalizeStr(getField('nhan_vien'));
  const team = normalizeStr(getField('team'));
  const sourceCodes = extractLicenseCodes(getField('license_codes'));
  const excludedCodes = extractLicenseCodes(getField('license_excluded_codes'));
  const visibleCodes = sourceCodes.filter((code) => !excludedCodes.includes(code));
  const explicitLicenseCount = toFiniteInteger(getField('licenses'));
  const licenseCount = visibleCodes.length > 0 ? visibleCodes.length : explicitLicenseCount;
  const itemCount = toFiniteInteger(getField('num_items'));
  const coLineCount = parseImportCoLineCount(getField('co_line_count'));
  const maHq = normalizeStr(getField('ma_hq'));
  const tenHq = normalizeStr(getField('ten_hq'));
  const customsChannel = normalizeCustomsChannel(getField('customs_channel'));
  const isExport = resolveIsExport(soTk, loaiHinh, getField('is_export'));
  const key = `${soTk}_${nhanh}`;
  const declarationId =
    normalizeStr(getField('declaration_id')) ||
    normalizeStr(getField('id')) ||
    `decl-${slugify(key, 'declaration')}`;

  return {
    declaration_id: declarationId,
    id: slugify(key, declarationId),
    key,
    declaration_no: soTk,
    declaration_no_raw: soTkRaw || soTk,
    so_tk: soTk,
    so_tk_full: soTkRaw || soTk,
    so_tk_suffix: digitsSuffix(soTkRaw),
    branch_code: nhanh,
    branch: nhanh,
    nhanh,
    declared_at: date,
    date,
    tax_code: mst,
    mst,
    company_name: company,
    cong_ty: company,
    customs_type_code: loaiHinh,
    ma_loai_hinh: loaiHinh,
    loai_hinh: loaiHinh,
    customs_office_code: maHq,
    ma_hq: maHq,
    customs_office_name: tenHq,
    ten_hq: tenHq,
    customs_channel: customsChannel,
    item_count: itemCount,
    num_items: itemCount,
    muc_hang: itemCount,
    license_count: licenseCount,
    licenses: licenseCount,
    so_luong_gp: licenseCount,
    licenseManualCount: licenseCount,
    staff_name_snapshot: nhanVien,
    nhan_vien: nhanVien,
    team_name_snapshot: team,
    team,
    agency_text: agency,
    agency,
    dai_ly: agency,
    is_export: isExport,
    isExport,
    licenseCodes: visibleCodes,
    licenseSourceCodes: sourceCodes,
    licenseExcludedCodes: excludedCodes,
    ...deriveImportCoStatus(record, coLineCount),
  };
}

function mergeDeclarationRows(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): MergeResult {
  if (!existing) {
    return { row: cloneRecord(incoming), changed: true, changedFields: buildNewRecordChangedFields(incoming) };
  }

  // Q4: phien ban suffix thap hon khong bao gio cham vao ban ghi hien co (ke ca da ra soat).
  if (suffixOf(incoming.so_tk_full ?? incoming.so_tk) < suffixOf(existing.so_tk_full ?? existing.so_tk)) {
    return { row: cloneRecord(existing), changed: false, changedFields: [] };
  }

  const merged = cloneRecord(existing);
  const changedFields = new Set<string>();
  let changed = false;
  const assign = (field: string, value: unknown) => {
    // Bản ghi DB có thể thiếu hẳn trường (vd. reader PG không trả `co`, `co_codes`): thiếu ≡ ''/[] (cng-uj0).
    if (isEmptyValue(merged[field]) && isEmptyValue(value)) return;
    if (!isEqualValue(merged[field], value)) {
      merged[field] = Array.isArray(value) ? value.slice() : value;
      changed = true;
      changedFields.add(field);
    }
  };

  if (existing.reviewed) {
    fillReviewedBlanks(merged, incoming, assign);
    const filledReviewed = changedFields.size > 0;
    promoteSuffixFields(merged, incoming, assign);
    return {
      row: merged,
      changed,
      changedFields: Array.from(changedFields),
      locked: true,
      filledReviewed,
    };
  }

  const skipFields = new Set([
    'declaration_id',
    'id',
    'key',
    'so_tk',
    'declaration_no',
    'nhan_vien',
    'staff_name_snapshot',
    'team',
    'team_name_snapshot',
    'agency',
    'dai_ly',
    'agency_text',
    'licenses',
    'so_luong_gp',
    'license_count',
    'licenseManualCount',
    'licenseCodes',
    'licenseSourceCodes',
    'licenseExcludedCodes',
    'reviewed',
    'reviewed_at',
  ]);
  const deferSuffixFields = new Set(['so_tk_full', 'so_tk_suffix', 'declaration_no_raw']);
  // QĐ-2 A: giá trị rỗng/0/false/[] của nguồn sau không ghi đè giá trị đang có (gồm nhóm C/O).
  const keepIfBlankText = new Set(['mst', 'tax_code', 'cong_ty', 'company_name', 'loai_hinh', 'customs_type_code', 'ma_loai_hinh', 'co', 'ma_hq', 'customs_office_code', 'ten_hq', 'customs_office_name', 'customs_channel']);
  const keepIfNonPositive = new Set(['num_items', 'item_count', 'muc_hang']);

  for (const [field, value] of Object.entries(incoming)) {
    if (skipFields.has(field) || deferSuffixFields.has(field)) {
      continue;
    }

    if (keepIfBlankText.has(field) && !normalizeStr(value) && normalizeStr(merged[field])) continue;
    if (keepIfNonPositive.has(field) && toFiniteInteger(value) <= 0 && toFiniteInteger(merged[field]) > 0) continue;
    if (field === 'has_co' && !value && merged.has_co === true) continue;
    if (field === 'co_codes' && !normalizeStringList(value).length && normalizeStringList(merged.co_codes).length) continue;
    // Cờ xuất khẩu suy từ loại hình: dòng sau thiếu loại hình (loại hình cũ được giữ) thì giữ cờ cũ.
    if ((field === 'is_export' || field === 'isExport') && !normalizeStr(incoming.loai_hinh) && normalizeStr(merged.loai_hinh)) continue;

    if (field === 'co_line_count') {
      const count = parseImportCoLineCount(value);
      // 0 không bao giờ đổi giá trị: số cũ > 0 được giữ (QĐ-2), số cũ ≤ 0/thiếu vốn đã tương đương 0.
      if (count > 0) assign(field, count);
      continue;
    }

    if (field === 'has_co') {
      if (Boolean(merged.has_co) !== Boolean(value)) assign(field, Boolean(value));
      continue;
    }

    if (field === 'is_export' || field === 'isExport') {
      assign(field, Boolean(value));
      continue;
    }

    if (field === 'co') {
      // Q2: co khong bao gio danh dau thay doi; gia tri khong rong chep thang vao dong gop.
      if (normalizeStr(value)) merged[field] = value;
      continue;
    }

    if (field === 'licenseCodes' || field === 'licenseSourceCodes' || field === 'licenseExcludedCodes' || field === 'co_codes') {
      assign(field, normalizeStringList(value));
      continue;
    }

    assign(field, value);
  }

  promoteSuffixFields(merged, incoming, assign);

  fillIfBlank(merged, incoming, 'nhan_vien', 'staff_name_snapshot', assign, changedFields);
  fillIfBlank(merged, incoming, 'team', 'team_name_snapshot', assign, changedFields);
  if (!existing.payerState) fillAgencyAliasesIfBlank(merged, incoming, assign, changedFields);
  if (!licenceSettled(existing)) {
    // Q1: giay phep da chot (co ma nguon hoac dau quy tac) thi dot nhap sau khong cham nua.
    fillNumericIfPresent(merged, incoming, 'licenses', 'license_count', assign, changedFields);
    fillNumericIfPresent(merged, incoming, 'licenses', 'so_luong_gp', assign, changedFields);
    fillNumericIfPresent(merged, incoming, 'licenses', 'licenseManualCount', assign, changedFields);
    fillListIfBlank(merged, incoming, 'licenseCodes', assign, changedFields);
    fillListIfBlank(merged, incoming, 'licenseSourceCodes', assign, changedFields);
    fillListIfBlank(merged, incoming, 'licenseExcludedCodes', assign, changedFields);
  }

  return {
    row: merged,
    changed,
    changedFields: Array.from(changedFields),
  };
}

const REVIEWED_FILLABLE_TEXT = ['mst', 'tax_code', 'cong_ty', 'company_name', 'ma_hq', 'customs_office_code', 'ten_hq', 'customs_office_name', 'customs_channel'];
const REVIEWED_FILLABLE_COUNT = ['num_items', 'item_count', 'muc_hang'];
const CUSTOMS_TYPE_FIELDS = ['loai_hinh', 'customs_type_code', 'ma_loai_hinh', 'is_export', 'isExport'];

/**
 * Tờ đã rà soát (Lan chốt 2026-12-13): import chỉ bổ sung trường dữ liệu nguồn còn trống, không bao giờ
 * ghi đè giá trị đã có. Nhân viên, tổ, đại lý, giấy phép là phần người rà soát quyết định nên không đụng tới.
 */
function fillReviewedBlanks(
  merged: Record<string, unknown>,
  incoming: Record<string, unknown>,
  assign: (field: string, value: unknown) => void,
): void {
  for (const field of REVIEWED_FILLABLE_TEXT) {
    if (!normalizeStr(merged[field]) && normalizeStr(incoming[field])) assign(field, incoming[field]);
  }
  for (const field of REVIEWED_FILLABLE_COUNT) {
    if (toFiniteInteger(merged[field]) <= 0 && toFiniteInteger(incoming[field]) > 0) assign(field, incoming[field]);
  }
  // Cờ xuất khẩu suy từ loại hình nên đi cùng loại hình.
  if (!normalizeStr(merged.loai_hinh) && normalizeStr(incoming.loai_hinh)) {
    for (const field of CUSTOMS_TYPE_FIELDS) assign(field, incoming[field]);
  }
  // C/O là một nhóm: chỉ bổ sung khi tờ chưa có thông tin C/O nào.
  const hasCoInfo = merged.has_co === true
    || toFiniteInteger(merged.co_line_count) > 0
    || normalizeStringList(merged.co_codes).length > 0;
  if (!hasCoInfo && incoming.has_co === true) {
    assign('has_co', true);
    assign('co_line_count', incoming.co_line_count);
    assign('co_codes', normalizeStringList(incoming.co_codes));
    // Q2: `co` không bao giờ đánh dấu thay đổi.
    merged.co = incoming.co;
  }
}

function promoteSuffixFields(
  merged: Record<string, unknown>,
  incoming: Record<string, unknown>,
  assign: (field: string, value: unknown) => void,
): void {
  const incomingFull = incoming.so_tk_full ?? incoming.so_tk;
  const currentFull = merged.so_tk_full ?? merged.so_tk;
  if (suffixDigit(incomingFull) > suffixDigit(currentFull)) {
    assign('so_tk_full', incoming.so_tk_full);
    assign('so_tk_suffix', digitsSuffix(incoming.so_tk_full));
    assign('declaration_no_raw', incoming.declaration_no_raw ?? incoming.so_tk_full);
  }
}

function suffixDigit(value: unknown): number {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length > 11 ? Number(digits.slice(11)) : 0;
}

function digitsSuffix(value: unknown): string {
  return String(value ?? '').replace(/\D/g, '').slice(11);
}

export { digitsSuffix, mergeDeclarationRows, resolveIsExport, suffixDigit };

export function buildNewRecordChangedFields(record: Record<string, unknown>): string[] {
  return Object.entries(record)
    .filter(([, value]) => !isEmptyValue(value))
    .map(([field]) => field);
}

export function createFieldReader(record: Record<string, unknown>) {
  const lookup = new Map<string, string>();
  for (const key of Object.keys(record)) {
    lookup.set(key.toLowerCase(), key);
  }

  return (field: keyof typeof FIELD_ALIASES | string): unknown => {
    const candidates = [field, ...(FIELD_ALIASES[field as keyof typeof FIELD_ALIASES] ?? [])];
    for (const candidate of candidates) {
      const sourceKey = lookup.get(String(candidate).toLowerCase());
      if (!sourceKey) {
        continue;
      }
      const value = record[sourceKey];
      if (value !== undefined) {
        return value;
      }
    }
    return undefined;
  };
}

function normalizeOptionalTaxCodeList(input: unknown): string[] | undefined {
  return Array.isArray(input) ? normalizeTaxCodeList(input) : undefined;
}

function snapshotTaxCodeList(input: unknown): string[] {
  return normalizeTaxCodeList(input).slice().sort((left, right) => left.localeCompare(right));
}

function buildSnapshotFilterKey(payload: ImportPayload): {
  range: DeclarationImportRange;
  includeTaxCodes: string[];
  excludeTaxCodes: string[];
} {
  return {
    range: normalizeRangeInput(payload.rangeInput),
    includeTaxCodes: snapshotTaxCodeList(payload.includeTaxCodes),
    excludeTaxCodes: snapshotTaxCodeList(payload.excludeTaxCodes),
  };
}

function extractLicenseCodes(value: unknown): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const collector = (code: unknown) => {
    const normalized = normalizeStr(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!normalized || seen.has(normalized)) {
      return;
    }
    seen.add(normalized);
    result.push(normalized);
  };

  collectLicenseCodes(value, collector);
  return result;
}

function collectLicenseCodes(value: unknown, collector: (code: unknown) => void): void {
  if (value === null || value === undefined) {
    return;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      collectLicenseCodes(entry, collector);
    }
    return;
  }

  if (typeof value === 'object') {
    for (const nested of Object.values(value as Record<string, unknown>)) {
      collectLicenseCodes(nested, collector);
    }
    return;
  }

  const text = String(value);
  for (const match of text.matchAll(/<TS_XNK_MA_BT[^>]*>([^<]+)<\/TS_XNK_MA_BT>/gi)) {
    collector(match[1]);
  }
  for (const part of text.split(/[\s,;|]+/g)) {
    collector(part);
  }
}

const AGENCY_ALIAS_FIELDS = ['agency', 'dai_ly', 'agency_text'] as const;

function resolveAgencyValue(record: Record<string, unknown>): string {
  for (const field of AGENCY_ALIAS_FIELDS) {
    const value = normalizeStr(record[field]);
    if (value) return value;
  }
  return '';
}

/** N02: PG đọc/ghi qua `agency_text`; đồng bộ cả alias một lần, không gọi fillIfBlank hai lần trên cùng `agency`. */
function fillAgencyAliasesIfBlank(
  current: Record<string, unknown>,
  incoming: Record<string, unknown>,
  assign: (field: string, value: unknown) => void,
  changedFields: Set<string>,
): void {
  const currentValue = resolveAgencyValue(current);
  const incomingValue = resolveAgencyValue(incoming);
  if (!currentValue && incomingValue) {
    for (const field of AGENCY_ALIAS_FIELDS) {
      assign(field, incomingValue);
    }
    changedFields.add('agency');
  }
}

function fillIfBlank(
  current: Record<string, unknown>,
  incoming: Record<string, unknown>,
  sourceField: string,
  mirrorField: string,
  assign: (field: string, value: unknown) => void,
  changedFields: Set<string>,
): void {
  const currentValue = normalizeStr(current[sourceField]);
  const incomingValue = normalizeStr(incoming[sourceField]);
  if (!currentValue && incomingValue) {
    assign(sourceField, incoming[sourceField]);
    assign(mirrorField, incomingValue);
    changedFields.add(sourceField);
  }
}

function fillNumericIfPresent(
  current: Record<string, unknown>,
  incoming: Record<string, unknown>,
  sourceField: string,
  mirrorField: string,
  assign: (field: string, value: unknown) => void,
  changedFields: Set<string>,
): void {
  if (toFiniteInteger(current[sourceField]) > 0) {
    return;
  }

  const value = incoming[sourceField] ?? incoming[mirrorField];
  const parsed = toFiniteInteger(value);
  if (parsed <= 0) {
    return;
  }

  if (toFiniteInteger(current[sourceField]) !== parsed) {
    assign(sourceField, parsed);
    changedFields.add(sourceField);
  }
  if (toFiniteInteger(current[mirrorField]) !== parsed) {
    assign(mirrorField, parsed);
  }
}

function fillListIfBlank(
  current: Record<string, unknown>,
  incoming: Record<string, unknown>,
  field: string,
  assign: (field: string, value: unknown) => void,
  changedFields: Set<string>,
): void {
  const currentValues = normalizeStringList(current[field]);
  const incomingValues = normalizeStringList(incoming[field]);
  if (currentValues.length === 0 && incomingValues.length > 0) {
    assign(field, incomingValues);
    changedFields.add(field);
  }
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of value) {
    const normalized = normalizeStr(entry);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

function deriveImportCoStatus(record: Record<string, unknown>, coLineCount: number) {
  const directCodes = normalizeStringList(record.co_codes);
  const inferredCodes = directCodes.length > 0 ? directCodes : inferCodesFromRecord(record);
  const finalLineCount = Math.max(coLineCount, inferredCodes.length);
  const coLabel = normalizeStr(record.co).toLowerCase();
  const hasCo = Boolean(finalLineCount > 0 || record.has_co === true || coLabel === 'co' || coLabel === 'có');

  return {
    co: hasCo ? 'Có' : '',
    has_co: hasCo,
    co_codes: inferredCodes,
    co_line_count: finalLineCount,
  };
}

function inferCodesFromRecord(record: Record<string, unknown>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const collector = (code: unknown) => {
    const normalized = normalizeStr(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!normalized || seen.has(normalized)) {
      return;
    }
    seen.add(normalized);
    result.push(normalized);
  };

  for (const [key, value] of Object.entries(record)) {
    const normalizedKey = key.toLowerCase();
    if (
      normalizedKey === 'co' ||
      normalizedKey === 'co_codes' ||
      normalizedKey.includes('ma_bt') ||
      normalizedKey.includes('bieu_thue')
    ) {
      collectLicenseCodes(value, collector);
    }
  }

  return result;
}

function parseImportCoLineCount(value: unknown): number {
  if (value === null || value === undefined) {
    return 0;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
  }
  if (typeof value === 'string') {
    const match = value.replace(/,/g, '.').match(/-?\d+(?:\.\d+)?/);
    if (!match) {
      return 0;
    }
    const normalized = Number(match[0]);
    return Number.isFinite(normalized) && normalized > 0 ? Math.round(normalized) : 0;
  }
  if (Array.isArray(value)) {
    return value.reduce((total, entry) => total + parseImportCoLineCount(entry), 0);
  }
  if (typeof value === 'object') {
    const candidate = (value as Record<string, unknown>).count ?? (value as Record<string, unknown>).total;
    return parseImportCoLineCount(candidate);
  }
  return 0;
}

function resolveIsExport(soTk: string, loaiHinh: string, rawValue: unknown): boolean {
  if (typeof rawValue === 'boolean') {
    return rawValue;
  }
  if (typeof rawValue === 'number') {
    return rawValue !== 0;
  }
  const normalized = normalizeStr(rawValue).toLowerCase();
  if (normalized) {
    if (['1', 'true', 't', 'yes'].includes(normalized)) {
      return true;
    }
    if (['0', 'false', 'f', 'no'].includes(normalized)) {
      return false;
    }
  }

  // Mã loại hình (A11/B11/…) là nguồn đáng tin khi có — nó quyết định chiều xuất/nhập.
  const type = loaiHinh.toUpperCase();
  if (type) {
    return new Set(['B11', 'B12', 'B13', 'E42', 'E52', 'E62', 'E82', 'G22', 'G23', 'G24', 'G61', 'H21']).has(type);
  }

  // Fallback khi thiếu loại hình (Excel không có cột Loại hình — cng-oeqt):
  // prefix số tờ khai, chấp nhận cả 11 số (dạng thật phổ biến) lẫn 12 số.
  const number = soTk.replace(/\D/g, '');
  if (/^30\d{9,10}$/.test(number)) {
    return true;
  }
  if (/^10\d{9,10}$/.test(number)) {
    return false;
  }

  return false;
}

function isEqualValue(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    if (left.length !== right.length) {
      return false;
    }
    for (let index = 0; index < left.length; index += 1) {
      if (!isEqualValue(left[index], right[index])) {
        return false;
      }
    }
    return true;
  }
  return false;
}

export function cloneRecord<T>(value: T): T {
  return structuredClone(value);
}

function toFiniteInteger(value: unknown): number {
  const normalized = Number(value);
  return Number.isFinite(normalized) ? Math.max(0, Math.round(normalized)) : 0;
}

function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === 'string') {
    return !value.trim();
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
}

