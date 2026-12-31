import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { normalizeStr } from '../../legacy/legacy-normalizers.js';
import {
  reconcileLicenseKeysAfterCommit,
  registerMstDiscoveryAfterCommit,
  type DeclarationsImportService,
  type ImportLicenseReconcilePort,
  type MstDiscoveryPort,
  type MstRegistrationSummary,
} from './declarationsImportService.js';
import type { DeclarationsImportJobService } from './declarationsImportJobService.js';
import {
  computeRawRowsHash,
  readinessHash,
  toImportPreviewPayload,
  type ImportPreviewPayload,
} from './declarationsImportPreviewPayload.js';
import { buildImportUpdateSummary } from './declarationsImportUpdates.js';
import { recordReadiness } from './declarationReadiness.js';
import { resolveUnknownTypeCodesAfterCommit } from './importUnknownTypeCodes.js';
import { selectCommitEntries, type ImportLicenseRulesLookup } from './declarationsImportPlan.js';
import type { UnclassifiedTypeCode } from '../../../../packages/domain/src/unclassifiedTypeCodes.js';
import { DeclarationsHttpError } from './declarationsService.js';
import type { DeclarationActor, DeclarationsStore } from './declarationsStore.js';
import type { ReconcileSummary } from './licenseReconcileService.js';

export const FILE_IMPORT_MAX_ROWS = 5000;
const DEFAULT_FILE_IMPORT_REASON = 'file-import';

export const fileImportCommitBodySchema = z.object({
  rows: z.array(z.record(z.unknown())).min(1).max(FILE_IMPORT_MAX_ROWS),
  fileName: z.string().trim().max(260).optional(),
  reason: z.string().trim().max(200).optional(),
  previewHash: z.string().trim().regex(/^[a-f0-9]{32}$/).optional(),
  // R2.4: checkbox "Tự gán nhân viên theo bảng gán MST" của wizard; vắng mặt = bật.
  autoAssignStaff: z.boolean().optional(),
  /** Mặc định true: dòng thêm mới trùng tờ đã xóa mềm vẫn được ghi (khôi phục). */
  restoreDeleted: z.boolean().optional(),
});

const emptyToUndefined = (value: unknown): unknown =>
  value === undefined || value === null || value === '' ? undefined : value;

const DEFAULT_FILE_PREVIEW_ROWS_LIMIT = 2000;

export const fileImportPreviewBodySchema = z.object({
  rows: z.array(z.record(z.unknown())).min(1).max(FILE_IMPORT_MAX_ROWS),
  fileName: z.string().trim().max(260).optional(),
  rowsLimit: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(FILE_IMPORT_MAX_ROWS).optional(),
  ),
  // R2.4: checkbox "Tự gán nhân viên theo bảng gán MST" của wizard; vắng mặt = bật.
  autoAssignStaff: z.boolean().optional(),
});

export type DeclarationsFilePreviewRequest = {
  rows: unknown[];
  fileName?: string;
  rowsLimit?: number;
  autoAssignStaff?: boolean;
};

export type DeclarationsFileImportRequest = {
  rows: unknown[];
  fileName?: string;
  reason?: string;
  previewHash?: string;
  autoAssignStaff?: boolean;
  restoreDeleted?: boolean;
};

export type DeclarationsFileImportResponse = {
  pending?: number;
  fetched: number;
  imported: number;
  updated: number;
  skipped: number;
  reviewLocked: number;
  deletedSkipped: number;
  restored: number;
  runAt: string;
  actor: string;
  reason: string;
  mstRegistration: MstRegistrationSummary;
  /** Tổng kết đối chiếu giấy phép sau commit; null khi máy chủ không nối phần này. */
  licenseReconcile?: ReconcileSummary | null;
  /** Số tờ khai đã có bị cập nhật; chi tiết đọc qua `GET /imports/jobs/:jobId`. */
  updatesCount?: number;
  jobId?: string;
  /** Loại hình chưa có trong quy tắc KPI của các tờ vừa ghi nhập (spec unknown-type-codes R2.3); rỗng khi không có hoặc không phân loại được. */
  unknownTypeCodes?: UnclassifiedTypeCode[];
};

/**
 * Commits declaration rows parsed from an uploaded Excel file.
 *
 * Reuses the ECUS import pipeline (`buildImportPlan` + `commitImportedDeclarations`)
 * so suffix promotion and review locks behave exactly like ECUS sync, but authorizes
 * with `importUpload` OR `syncManage` instead of `syncManage` only.
 */
export class DeclarationsFileImportService {
  constructor(
    private readonly importService: DeclarationsImportService,
    private readonly store: DeclarationsStore,
    private readonly jobService?: DeclarationsImportJobService,
    private readonly mstDiscovery?: MstDiscoveryPort,
    private readonly licenseReconcile?: ImportLicenseReconcilePort,
    private readonly licenseRules?: ImportLicenseRulesLookup,
  ) {}

  /** Dry-run: builds the import plan without writing to the store or recording a job. */
  async previewFileImport(
    actor: DeclarationActor,
    request: DeclarationsFilePreviewRequest,
  ): Promise<ImportPreviewPayload> {
    requireFileImportPermission(actor);

    const rows = Array.isArray(request.rows) ? request.rows : [];
    const plan = await this.importService.buildImportPlan({
      rawRows: rows,
      strictDeclarationNumber: true,
      autoAssignStaff: request.autoAssignStaff,
    });
    return toImportPreviewPayload(plan, {
      source: 'file',
      fetched: rows.length,
      limited: false,
      range: plan.range,
      rawRows: rows,
      rowsLimit: request.rowsLimit ?? DEFAULT_FILE_PREVIEW_ROWS_LIMIT,
    });
  }

  async commitFileImport(
    actor: DeclarationActor,
    request: DeclarationsFileImportRequest,
  ): Promise<DeclarationsFileImportResponse> {
    requireFileImportPermission(actor);

    const rows = Array.isArray(request.rows) ? request.rows : [];
    const plan = await this.importService.buildImportPlan({
      rawRows: rows,
      strictDeclarationNumber: true,
      autoAssignStaff: request.autoAssignStaff,
    });
    if (request.previewHash && readinessHash(computeRawRowsHash(rows), plan) !== request.previewHash) {
      throw new DeclarationsHttpError(
        409,
        'preview_stale',
        'Dữ liệu file đã thay đổi kể từ lúc kiểm tra. Vui lòng kiểm tra lại trước khi nhập.',
      );
    }

    const commitActor = normalizeStr(actor.username) || DEFAULT_FILE_IMPORT_REASON;
    const fileName = normalizeStr(request.fileName);
    const reason =
      normalizeStr(request.reason) ||
      (fileName ? `${DEFAULT_FILE_IMPORT_REASON}:${fileName}` : DEFAULT_FILE_IMPORT_REASON);
    const jobId = `file-import-job-${randomUUID()}`;

    const hasJob = await this.recordJob({
      id: jobId,
      status: 'running',
      fileName: fileName || null,
      rowCount: rows.length,
      actor: commitActor,
      reason,
      ownerUsername: actor.username,
      startedAt: new Date().toISOString(),
      commitPayload: { fileName: fileName || null, rowCount: rows.length },
    });

    try {
      const write = selectCommitEntries(plan, request.restoreDeleted);
      const runAt = new Date().toISOString();
      await recordReadiness(this.store, plan, request.restoreDeleted, {
        entries: write.entries,
        restoreDeletedKeys: write.restored ? plan.restoredKeys : [],
        actor: commitActor,
        reason,
        runAt,
        range: plan.range,
      });
      const mstRegistration = await registerMstDiscoveryAfterCommit({
        port: this.mstDiscovery,
        entries: write.entries,
        actor: commitActor,
        source: 'file',
      });
      const licenseReconcile = await reconcileLicenseKeysAfterCommit({
        port: this.licenseReconcile,
        entries: write.entries,
        actor: commitActor,
      });
      const unknownTypeCodes = await resolveUnknownTypeCodesAfterCommit({
        licenseRules: this.licenseRules,
        entries: write.entries,
      });

      const response: DeclarationsFileImportResponse = {
        ...(plan.pendingRows?.length ? { pending: plan.pendingRows.length } : {}),
        fetched: rows.length,
        imported: write.imported,
        updated: write.updated,
        skipped: write.skipped,
        reviewLocked: plan.reviewLocked,
        deletedSkipped: write.deletedSkipped,
        restored: write.restored,
        runAt,
        actor: commitActor,
        reason,
        mstRegistration,
        licenseReconcile,
        unknownTypeCodes,
      };
      const updateSummary = buildImportUpdateSummary(write.entries);
      response.updatesCount = updateSummary.updatesCount;
      if (hasJob) {
        await this.recordJob({
          id: jobId,
          status: 'completed',
          result: { ...response, range: plan.range, ...updateSummary },
          finishedAt: new Date().toISOString(),
        });
        response.jobId = jobId;
      }
      return response;
    } catch (error) {
      if (hasJob) {
        await this.recordJob({
          id: jobId,
          status: 'failed',
          error: {
            code: error instanceof DeclarationsHttpError ? error.code : 'file_import_failed',
            message: error instanceof Error ? error.message : String(error),
          },
          finishedAt: new Date().toISOString(),
        });
      }
      throw error;
    }
  }

  /** Job bookkeeping must never block the import itself. Returns true when a job was written. */
  private async recordJob(input: Parameters<DeclarationsImportJobService['recordFileImportJob']>[0]): Promise<boolean> {
    if (!this.jobService) {
      return false;
    }
    try {
      return (await this.jobService.recordFileImportJob(input)) !== null;
    } catch (error) {
      console.error('[declarations] failed to record file import job', error);
      return false;
    }
  }
}
function requireFileImportPermission(actor: DeclarationActor): void {
  const permissions = actor.permissions ?? {};
  if (!permissions.importUpload && !permissions.syncManage) {
    throw new DeclarationsHttpError(
      403,
      'forbidden',
      'Bạn không có quyền import tờ khai từ file Excel. Cần quyền "Import Data – tải file" hoặc "Quản lý đồng bộ ECUS".',
    );
  }
}

