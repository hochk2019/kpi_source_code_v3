import type { Request, Response } from 'express';
import { z } from 'zod';

import { BaseController } from '../../http/BaseController.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { isPublicViewerActor, isPublicViewerRequest, publicViewerActor } from '../auth/publicViewer.js';
import { DeclarationsAlertsService } from './declarationsAlertsService.js';
import { DeclarationsCoMonitoringService } from './declarationsCoMonitoringService.js';
import type { EcusCoCodeCatalogService } from './ecusCoCodeCatalogService.js';
import { DeclarationsEcusSyncService } from './declarationsEcusSyncService.js';
import {
  fileImportCommitBodySchema,
  fileImportPreviewBodySchema,
  type DeclarationsFileImportService,
} from './declarationsFileImportService.js';
import {
  type DeclarationsImportCommitRequest,
  type DeclarationsImportService,
} from './declarationsImportService.js';
import { validateImportRange } from './declarationsImportQuiet.js';
import { DeclarationsImportJobService } from './declarationsImportJobService.js';
import type { DeclarationActor } from './declarationsStore.js';
import { DeclarationsHttpError, DeclarationsService } from './declarationsService.js';
import { readEcusBridgeActor, readEcusSyncManageActor } from './ecusBridgeAccess.js';
import type { SyncActivityLogStore } from './ecusSyncActivityLog.js';

const listDeclarationsQuerySchema = z.object({
  mst: z.string().trim().optional(),
  soTk: z.string().trim().optional(),
  branch: z.string().trim().optional(),
  limit: z
    .preprocess(
      (value) => (value === undefined || value === null || value === '' ? undefined : value),
      z.coerce.number().int().positive().max(500).optional()
    ),
});

const importSearchQuerySchema = z.object({
  page: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? undefined : value),
    z.coerce.number().int().positive().optional(),
  ),
  pageSize: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? undefined : value),
    z.coerce.number().int().positive().optional(),
  ),
});

const importSearchFilterSchema = z.object({
  query: z.union([z.string(), z.array(z.string())]).optional(),
  q: z.union([z.string(), z.array(z.string())]).optional(),
  mst: z.string().optional(),
  company: z.string().optional(),
  statuses: z.union([z.array(z.string()), z.string()]).optional(),
  status: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  range: z.object({ from: z.string().optional(), to: z.string().optional() }).optional(),
  noStaff: z.union([z.boolean(), z.string()]).optional(),
  filterNoStaff: z.union([z.boolean(), z.string()]).optional(),
  needsReconcile: z.union([z.boolean(), z.string()]).optional(),
  filterNeedsReconcile: z.union([z.boolean(), z.string()]).optional(),
  noTeam: z.union([z.boolean(), z.string()]).optional(),
  filterNoTeam: z.union([z.boolean(), z.string()]).optional(),
  duplicate: z.union([z.boolean(), z.string()]).optional(),
  filterDuplicate11: z.union([z.boolean(), z.string()]).optional(),
  coMode: z.string().optional(),
  coMin: z.coerce.number().optional(),
  coThreshold: z.coerce.number().optional(),
  coFilterMin: z.coerce.number().optional(),
  includeDeleted: z.union([z.boolean(), z.string()]).optional(),
  showDeleted: z.union([z.boolean(), z.string()]).optional(),
  withDeleted: z.union([z.boolean(), z.string()]).optional(),
  include_deleted: z.union([z.boolean(), z.string()]).optional(),
}).passthrough();

const deletedDeclarationsQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  type: z.string().trim().optional(),
});

const declarationEventsQuerySchema = z.object({
  limit: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? undefined : value),
    z.coerce.number().int().positive().max(500).optional(),
  ),
});

const declarationPatchBodySchema = z.object({
  nhan_vien: z.string().trim().optional(),
  staffName: z.string().trim().optional(),
  staff_name_snapshot: z.string().trim().optional(),
  team: z.string().trim().optional(),
  teamName: z.string().trim().optional(),
  team_name_snapshot: z.string().trim().optional(),
  agency: z.string().trim().optional(),
  dai_ly: z.string().trim().optional(),
  agencyText: z.string().trim().optional(),
  agency_text: z.string().trim().optional(),
  licenses: z.union([z.coerce.number().finite(), z.literal('')]).optional(),
  so_luong_gp: z.union([z.coerce.number().finite(), z.literal('')]).optional(),
  licenseManualCount: z.union([z.coerce.number().finite(), z.null()]).optional(),
  license_count: z.union([z.coerce.number().finite(), z.literal('')]).optional(),
  licenseCodes: z.array(z.string().trim()).optional(),
  license_codes: z.array(z.string().trim()).optional(),
  licenseSourceCodes: z.array(z.string().trim()).optional(),
  license_source_codes: z.array(z.string().trim()).optional(),
  licenseExcludedCodes: z.array(z.string().trim()).optional(),
  license_excluded_codes: z.array(z.string().trim()).optional(),
});

const ecusRangeSchema = z
  .object({
    from: z.string().trim().optional(),
    to: z.string().trim().optional(),
  })
  .optional();

const ecusImportPreviewBodySchema = z.object({
  rawRows: z.array(z.unknown()).optional(),
  range: ecusRangeSchema,
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  limit: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? undefined : value),
    z.coerce.number().int().positive().max(5000).optional(),
  ),
  rowsLimit: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? undefined : value),
    z.coerce.number().int().positive().max(5000).optional(),
  ),
  includeTaxCodes: z.array(z.string().trim()).optional(),
  excludeTaxCodes: z.array(z.string().trim()).optional(),
  requestTimeout: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? undefined : value),
    z.coerce.number().int().min(10).max(600).optional(),
  ),
});

const ecusImportCommitBodySchema = ecusImportPreviewBodySchema.extend({
  fetchedTotal: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? undefined : value),
    z.coerce.number().int().nonnegative().optional(),
  ),
  actor: z.string().trim().optional(),
  reason: z.string().trim().optional(),
  previewHash: z.string().trim().optional(),
  async: z.boolean().optional().default(false),
  restoreDeleted: z.boolean().optional(),
});

const declarationAlertConfigBodySchema = z.object({
  config: z.record(z.unknown()).optional().default({}),
});

const coMonitoringConfigBodySchema = z.object({
  config: z.record(z.unknown()).optional().default({}),
});

const ecusSyncConfigBodySchema = z.object({
  config: z.record(z.unknown()).optional().default({}),
  preservePassword: z.boolean().optional().default(false),
});

const declarationAlertKeysBodySchema = z.object({
  keys: z.array(z.string().trim()).optional().default([]),
});

export class DeclarationsController extends BaseController {
  constructor(
    private readonly declarationsService: DeclarationsService,
    private readonly declarationsImportService: DeclarationsImportService,
    private readonly declarationsImportJobService: DeclarationsImportJobService,
    private readonly declarationsAlertsService: DeclarationsAlertsService,
    private readonly declarationsCoMonitoringService: DeclarationsCoMonitoringService,
    private readonly declarationsEcusSyncService: DeclarationsEcusSyncService,
    private readonly authStore?: AuthStore,
    private readonly activityLogStore?: SyncActivityLogStore,
    private readonly declarationsFileImportService?: DeclarationsFileImportService,
    private readonly coCodeCatalogService: EcusCoCodeCatalogService | null = null,
  ) {
    super();
  }

  async list(req: Request, res: Response): Promise<void> {
    try {
      const query = listDeclarationsQuerySchema.parse({
        mst: pickQueryValue(req.query.mst),
        soTk: pickQueryValue(req.query.soTk ?? req.query.so_tk),
        branch: pickQueryValue(req.query.branch ?? req.query.nhanh),
        limit: pickQueryValue(req.query.limit),
      });

      const payload = await this.declarationsService.listDeclarations(query);
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleError(error, res, 'list declarations');
    }
  }

  async searchLegacyImportDeclarations(req: Request, res: Response): Promise<void> {
    try {
      await this.readActor(req, 'Bạn cần đăng nhập để tra cứu tờ khai.');
      const query = importSearchQuerySchema.parse({
        page: pickQueryValue(req.query.page),
        pageSize: pickQueryValue(req.query.pageSize),
      });
      const filters = importSearchFilterSchema.parse(req.query ?? {});
      const result = await this.declarationsService.searchImportDeclarations({
        filters,
        page: query.page,
        pageSize: query.pageSize,
      });
      res.json({ ok: true, ...result });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'search legacy import declarations');
    }
  }

  async searchImportDeclarations(req: Request, res: Response): Promise<void> {
    try {
      await this.readActor(req, 'Bạn cần đăng nhập để tra cứu tờ khai.');
      const query = importSearchQuerySchema.parse({
        page: pickQueryValue(req.query.page),
        pageSize: pickQueryValue(req.query.pageSize),
      });
      const filters = importSearchFilterSchema.parse(req.query ?? {});
      const result = await this.declarationsService.searchImportDeclarations({
        filters,
        page: query.page,
        pageSize: query.pageSize,
      });
      res.json({ ok: true, ...result });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'search import declarations');
    }
  }

  async listDeletedDeclarations(req: Request, res: Response): Promise<void> {
    try {
      await this.readActor(req, 'Bạn cần đăng nhập để xem danh sách tờ khai đã xoá.');
      const query = deletedDeclarationsQuerySchema.parse({
        type: pickQueryValue(req.query.type),
        from: pickQueryValue(req.query.from),
        to: pickQueryValue(req.query.to),
      });
      const rows = await this.declarationsService.listDeletedDeclarations(query);
      res.json({ ok: true, rows });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'list deleted declarations');
    }
  }

  async listEvents(req: Request, res: Response): Promise<void> {
    try {
      const query = declarationEventsQuerySchema.parse({
        limit: pickQueryValue(req.query.limit),
      });

      const payload = await this.declarationsService.listDeclarationEvents(
        `${req.params.declarationId ?? ''}`,
        query,
      );
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleDeclarationsError(error, res, 'list declaration events');
    }
  }

  async update(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để chỉnh sửa tờ khai.');
      const payload = declarationPatchBodySchema.parse(req.body ?? {});
      const result = await this.declarationsService.patchDeclaration(
        actor,
        `${req.params.declarationId ?? ''}`,
        payload,
      );
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleDeclarationsError(error, res, 'update declaration');
    }
  }

  async previewEcusImport(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const payload = ecusImportPreviewBodySchema.parse(req.body ?? {});
      validateImportRange(payload.range ?? { from: payload.from, to: payload.to });
      const preview = await this.declarationsImportService.previewEcusImport(
        actor,
        {
          rawRows: payload.rawRows,
          rangeInput: payload.range ?? { from: payload.from, to: payload.to },
          includeTaxCodes: payload.includeTaxCodes,
          excludeTaxCodes: payload.excludeTaxCodes,
        },
        {
          limit: payload.limit,
          rowsLimit: payload.rowsLimit,
          requestTimeout: payload.requestTimeout,
        },
      );

      res.json({ ok: true, preview });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'preview ECUS import');
    }
  }

  async commitEcusImport(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const payload = ecusImportCommitBodySchema.parse(req.body ?? {});
      validateImportRange(payload.range ?? { from: payload.from, to: payload.to });
      if (payload.async) {
        const job = await this.declarationsImportJobService.createCommitJob(actor, {
          rawRows: payload.rawRows,
          fetchedTotal: payload.fetchedTotal,
          actor: payload.actor,
          reason: payload.reason,
          previewHash: payload.previewHash,
          rangeInput: payload.range ?? { from: payload.from, to: payload.to },
          includeTaxCodes: payload.includeTaxCodes,
          excludeTaxCodes: payload.excludeTaxCodes,
          requestTimeout: payload.requestTimeout,
          restoreDeleted: payload.restoreDeleted,
        } satisfies DeclarationsImportCommitRequest);

        res.json({ ok: true, job });
        return;
      }

      const result = await this.declarationsImportService.commitEcusImport(
        actor,
        {
          rawRows: payload.rawRows,
          fetchedTotal: payload.fetchedTotal,
          actor: payload.actor,
          reason: payload.reason,
          previewHash: payload.previewHash,
          rangeInput: payload.range ?? { from: payload.from, to: payload.to },
          includeTaxCodes: payload.includeTaxCodes,
          excludeTaxCodes: payload.excludeTaxCodes,
          requestTimeout: payload.requestTimeout,
          restoreDeleted: payload.restoreDeleted,
        } satisfies DeclarationsImportCommitRequest,
      );

      res.json({ ok: true, result });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'commit ECUS import');
    }
  }

  async previewFileImport(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để import tờ khai từ file Excel.');
      if (!this.declarationsFileImportService) {
        throw new DeclarationsHttpError(
          503,
          'file_import_unavailable',
          'Máy chủ chưa cấu hình chức năng import tờ khai từ file.',
        );
      }

      const payload = fileImportPreviewBodySchema.parse(req.body ?? {});
      const preview = await this.declarationsFileImportService.previewFileImport(actor, payload);
      res.json({ ok: true, preview });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'preview file import');
    }
  }

  async commitFileImport(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để import tờ khai từ file Excel.');
      if (!this.declarationsFileImportService) {
        throw new DeclarationsHttpError(
          503,
          'file_import_unavailable',
          'Máy chủ chưa cấu hình chức năng import tờ khai từ file.',
        );
      }

      const payload = fileImportCommitBodySchema.parse(req.body ?? {});
      const result = await this.declarationsFileImportService.commitFileImport(actor, payload);
      res.json({ ok: true, result });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'commit file import');
    }
  }

  async readEcusImportJob(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const jobId = `${req.params.jobId ?? ''}`.trim();
      if (!jobId) {
        throw new DeclarationsHttpError(400, 'invalid_request', 'Thiếu jobId đồng bộ ECUS.');
      }

      const job = await this.declarationsImportJobService.readJob(actor, jobId);
      if (!job) {
        throw new DeclarationsHttpError(404, 'not_found', 'Không tìm thấy job đồng bộ ECUS.');
      }

      res.json({ ok: true, job });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'read ECUS import job');
    }
  }

  async readEcusConfig(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const config = await this.declarationsEcusSyncService.readConfig(actor);
      res.json({ ok: true, config });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'read ECUS sync config');
    }
  }

  async updateEcusConfig(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const payload = ecusSyncConfigBodySchema.parse(req.body ?? {});
      const config = await this.declarationsEcusSyncService.updateConfig(actor, payload.config, {
        preservePassword: payload.preservePassword,
      });
      res.json({ ok: true, config });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'update ECUS sync config');
    }
  }

  async listEcusProfiles(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const payload = await this.declarationsEcusSyncService.listProfiles(actor);
      res.json({ ok: true, ...payload });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'list ECUS connection profiles');
    }
  }

  async createEcusProfile(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const body = isRecord(req.body) ? req.body : {};
      const payload = await this.declarationsEcusSyncService.createProfile(actor, {
        name: body.name,
        connection: body.connection,
      });
      res.status(201).json({ ok: true, ...payload });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'create ECUS connection profile');
    }
  }

  async updateEcusProfile(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const body = isRecord(req.body) ? req.body : {};
      const payload = await this.declarationsEcusSyncService.updateProfile(actor, `${req.params.id ?? ''}`, {
        name: body.name,
        connection: body.connection,
        preservePassword: body.preservePassword === true,
      });
      res.json({ ok: true, ...payload });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'update ECUS connection profile');
    }
  }

  async deleteEcusProfile(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const payload = await this.declarationsEcusSyncService.deleteProfile(actor, `${req.params.id ?? ''}`);
      res.json({ ok: true, ...payload });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'delete ECUS connection profile');
    }
  }

  async activateEcusProfile(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const payload = await this.declarationsEcusSyncService.activateProfile(actor, `${req.params.id ?? ''}`);
      res.json({ ok: true, ...payload });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'activate ECUS connection profile');
    }
  }

  async testEcusProfile(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const database = await this.declarationsEcusSyncService.testProfile(actor, `${req.params.id ?? ''}`);
      res.json({ ok: true, database });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'test ECUS connection profile');
    }
  }

  async readEcusStatus(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      const payload = await this.declarationsEcusSyncService.readStatus(actor);
      res.json({ ok: true, ...payload });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'read ECUS sync status');
    }
  }

  async readEcusSyncActivityLog(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusBridgeActor(req, this.authStore);
      if (!actor.permissions?.syncManage) {
        res.status(403).json({ ok: false, error: 'forbidden' });
        return;
      }
      if (!this.activityLogStore) {
        res.json({ ok: true, entries: [] });
        return;
      }
      const limitParam = req.query.limit;
      const limit = typeof limitParam === 'string' && /^\d+$/.test(limitParam)
        ? Math.min(Number(limitParam), 100)
        : 100;
      const entries = await this.activityLogStore.readEntries(limit);
      res.json({ ok: true, entries });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'read ECUS sync activity log');
    }
  }

  async readLegacyEcusConfig(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusSyncManageActor(req, this.authStore);
      const config = await this.declarationsEcusSyncService.readConfig(actor);
      res.json({ ok: true, config });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'read legacy ECUS sync config');
    }
  }

  async updateLegacyEcusConfig(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusSyncManageActor(req, this.authStore);
      const rawBody = isRecord(req.body) ? req.body : {};
      const { preservePassword, config: wrappedConfig, ...legacyConfig } = rawBody;
      const payload = ecusSyncConfigBodySchema.parse({
        config: isRecord(wrappedConfig) ? wrappedConfig : legacyConfig,
        preservePassword,
      });
      const config = await this.declarationsEcusSyncService.updateConfig(actor, payload.config, {
        preservePassword: payload.preservePassword,
      });
      res.json({ ok: true, config });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'update legacy ECUS sync config');
    }
  }

  async readLegacyEcusStatus(req: Request, res: Response): Promise<void> {
    try {
      const actor = await readEcusSyncManageActor(req, this.authStore);
      const payload = await this.declarationsEcusSyncService.readStatus(actor);
      res.json({ ok: true, ...payload });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'read legacy ECUS sync status');
    }
  }

  async readCoCodeCatalog(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để quản lý cấu hình C/O.');
      if (!this.coCodeCatalogService) {
        throw new DeclarationsHttpError(404, 'not_found', 'Không có danh mục mã C/O.');
      }
      const catalog = await this.coCodeCatalogService.readCatalog(actor, {
        months: pickQueryValue(req.query.months),
        refresh: pickQueryValue(req.query.refresh),
      });
      res.json({ ok: true, catalog });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'read C/O code catalog');
    }
  }

  async readCoCodeConfig(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để quản lý cấu hình C/O.');
      const config = await this.declarationsCoMonitoringService.readCoCodeConfig(actor);
      res.json({ ok: true, config });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'read C/O code config');
    }
  }

  async updateCoCodeConfig(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để quản lý cấu hình C/O.');
      const payload = coMonitoringConfigBodySchema.parse(req.body ?? {});
      const config = await this.declarationsCoMonitoringService.updateCoCodeConfig(actor, payload.config);
      res.json({ ok: true, config });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'update C/O code config');
    }
  }

  async listImportAlerts(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để xem hoặc quản lý cảnh báo tờ khai.');
      const payload = isPublicViewerRequest(req) && isPublicViewerActor(actor)
        ? await this.declarationsAlertsService.listAlertsPublic(actor)
        : await this.declarationsAlertsService.listAlerts(actor);
      res.json({ ok: true, ...payload });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'list declaration alerts');
    }
  }

  async readImportAlertConfig(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để xem hoặc quản lý cảnh báo tờ khai.');
      const config = await this.declarationsAlertsService.readAlertConfig(actor);
      res.json({ ok: true, config });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'read declaration alert config');
    }
  }

  async updateImportAlertConfig(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để xem hoặc quản lý cảnh báo tờ khai.');
      const payload = declarationAlertConfigBodySchema.parse(req.body ?? {});
      const result = await this.declarationsAlertsService.updateAlertConfig(actor, payload.config);
      res.json({ ok: true, ...result });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'update declaration alert config');
    }
  }

  async markImportAlertsReviewed(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để xem hoặc quản lý cảnh báo tờ khai.');
      const payload = declarationAlertKeysBodySchema.parse(req.body ?? {});
      const result = await this.declarationsAlertsService.markReviewed(actor, payload.keys);
      res.json({ ok: true, ...result });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'mark declaration alerts reviewed');
    }
  }

  async unmarkImportAlertsReviewed(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để xem hoặc quản lý cảnh báo tờ khai.');
      const payload = declarationAlertKeysBodySchema.parse(req.body ?? {});
      const result = await this.declarationsAlertsService.unmarkReviewed(actor, payload.keys);
      res.json({ ok: true, ...result });
    } catch (error) {
      this.handleDeclarationsError(error, res, 'unmark declaration alerts reviewed');
    }
  }

  private async readActor(req: Request, authRequiredMessage: string): Promise<DeclarationActor> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      if (isPublicViewerRequest(req)) {
        return publicViewerActor();
      }
      throw new DeclarationsHttpError(401, 'auth_required', authRequiredMessage);
    }

    return {
      username: account.username,
      role: account.role,
      name: account.name,
      permissions: account.permissions,
      memberId: account.memberId,
      memberName: account.memberName,
      teamId: account.teamId,
      teamName: account.teamName,
    };
  }

  private handleDeclarationsError(error: unknown, res: Response, context: string): void {
    if (error instanceof DeclarationsHttpError) {
      res.status(error.statusCode).json({
        ok: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
      return;
    }

    this.handleError(error, res, context);
  }
}

function pickQueryValue(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
