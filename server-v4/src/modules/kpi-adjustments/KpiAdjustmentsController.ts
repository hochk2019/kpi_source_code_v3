import type { Request, Response } from 'express';
import { z } from 'zod';

import { BaseController } from '../../http/BaseController.js';
import { firstZodIssueMessage } from '../../http/zodErrorMessage.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { isPublicViewerRequest } from '../auth/publicViewer.js';
import { KpiAdjustmentsHttpError, KpiAdjustmentsService } from './kpiAdjustmentsService.js';
import type { KpiAdjustmentActor } from './kpiAdjustmentsStore.js';

const listKpiAdjustmentsQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/, 'month must be in YYYY-MM format')
    .optional(),
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  staff: z.string().trim().optional(),
  team: z.string().trim().optional(),
  category: z.string().trim().optional(),
  limit: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? undefined : value),
    z.coerce.number().int().positive().max(500).optional(),
  ),
});

// Body của POST / và PATCH /:id là SlipIntent (design mục 4): client chỉ gửi ý định.
// status, teamName, unitPoints, extraUnitPoints, mode, companyName, taxCode không còn trong
// schema nên bị zod loại bỏ — máy chủ là nơi duy nhất tính các trường đó.
const adjustmentBodySchema = z.object({
  customerId: z.string().trim().optional(),
  beneficiaryTaxCode: z.string().trim().max(30).optional(),
  serviceDate: z.string().trim().optional(),
  optionKey: z.string().trim().optional(),
  category: z.string().trim().optional(),
  licenseCode: z.string().trim().optional(),
  month: z.string().trim().optional(),
  staffName: z.string().trim().optional(),
  note: z.string().trim().optional(),
  quantity: z.coerce.number().finite().optional(),
  grade: z.coerce.number().finite().optional(),
  extraQuantity: z.coerce.number().finite().optional(),
  totalPoints: z.coerce.number().finite().optional(),
  references: z.array(z.string()).optional(),
  expectedVersion: z.coerce.number().int().positive().optional(),
});

const customerBodySchema = z.object({ taxCode: z.string().trim(), name: z.string().trim() });

const adjustmentStatusBodySchema = z.object({
  status: z.enum(['approved', 'rejected'], { message: 'Trạng thái phiếu điểm không hợp lệ.' }),
  reason: z.string().trim().max(1000, 'Lý do tối đa 1000 ký tự.').optional().default(''),
  expectedVersion: z.coerce.number().int().positive().optional(),
});

const adjustmentDeleteQuerySchema = z.object({
  expectedVersion: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? undefined : value),
    z.coerce.number().int().positive().optional(),
  ),
});

const adjustmentSettingsBodySchema = z.object({
  categories: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
  autoApprove: z
    .object({
      enabled: z.boolean().optional(),
      note: z.string().trim().nullable().optional(),
    })
    .optional(),
});

// Body của POST /grades (design 4.5): chấm điểm cả tổ, 1 đến 300 dòng.
const gradeEntriesBodySchema = z.object({
  month: z.string().trim(),
  entries: z
    .array(
      z.object({
        staffName: z.string().trim(),
        category: z.string().trim(),
        grade: z.coerce.number().finite().nullable(),
        expectedVersion: z.coerce.number().int().min(0).optional(),
      }),
    )
    .min(1)
    .max(300),
});

// Body của POST /import/preview va /import/commit (design 4.6): moi truong ngoai row
// deu la chuoi tuy chon nhu go trong Excel; tran 500 dong do service kiem.
const catalogSaveBodySchema = z.object({
  baseVersion: z.coerce.number().int().positive(),
  groups: z.array(z.record(z.string(), z.unknown())),
  types: z.array(z.record(z.string(), z.unknown())),
  note: z.string().trim().max(200).optional(),
});

const catalogRestoreBodySchema = z.object({
  baseVersion: z.coerce.number().int().positive(),
  note: z.string().trim().max(200).optional(),
});

const importRowsBodySchema = z.object({
  rows: z
    .array(
      z.object({
        row: z.coerce.number().int(),
        customerId: z.string().trim().optional(),
        beneficiaryTaxCode: z.string().trim().max(30).optional(),
        serviceDate: z.string().trim().optional(),
        staff: z.string().optional(),
        type: z.string().optional(),
        month: z.string().optional(),
        declarations: z.string().optional(),
        quantity: z.string().optional(),
        grade: z.string().optional(),
        extraQuantity: z.string().optional(),
        note: z.string().optional(),
      }),
    )
    .min(1),
});

export class KpiAdjustmentsController extends BaseController {
  constructor(
    private readonly kpiAdjustmentsService: KpiAdjustmentsService,
    private readonly authStore?: AuthStore,
  ) {
    super();
  }

  async readCustomers(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      this.handleSuccess(res, await this.kpiAdjustmentsService.readCustomers(actor, req.query.date));
    } catch (error) {
      this.handleAdjustmentError(error, res, 'read customers');
    }
  }

  async addCustomer(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = parseOrInvalidRequest(customerBodySchema, req.body ?? {});
      this.handleSuccess(res, await this.kpiAdjustmentsService.addCustomer(actor, payload));
    } catch (error) {
      this.handleAdjustmentError(error, res, 'add service customer');
    }
  }

  async list(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActorOrNull(req);
      this.requireActorOrPublicViewer(actor, req);
      const query = listKpiAdjustmentsQuerySchema.parse({
        month: pickQueryValue(req.query.month),
        status: pickQueryValue(req.query.status),
        staff: pickQueryValue(req.query.staff ?? req.query.staffName),
        team: pickQueryValue(req.query.team ?? req.query.teamName),
        category: pickQueryValue(req.query.category),
        limit: pickQueryValue(req.query.limit),
      });

      const payload = await this.kpiAdjustmentsService.listAdjustments(query);
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'list KPI adjustments');
    }
  }

  // Trang Điểm cộng trừ đọc theo tháng (design 4.1). Khách chỉ qua được khi
  // chế độ xem công khai đang bật (guard requireActorOrPublicViewer).
  async readPage(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActorOrNull(req);
      this.requireActorOrPublicViewer(actor, req);
      const payload = await this.kpiAdjustmentsService.readPage(actor, pickQueryValue(req.query.month) as string | undefined);
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'read KPI adjustments page');
    }
  }

  // Hộp thư chuông thông báo (design 4.2): luôn cần phiên đăng nhập.
  async readInbox(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = await this.kpiAdjustmentsService.readInbox(actor);
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'read KPI adjustments inbox');
    }
  }

  // Tra cứu tờ khai cho form thêm phiếu (design 4.3): luôn cần phiên;
  // quyền thao tác điểm cộng trừ do service kiểm (403 cho người chỉ đọc).
  async lookupDeclarations(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = await this.kpiAdjustmentsService.lookupDeclarations(actor, pickQueryValue(req.query.q) as string);
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'lookup declarations');
    }
  }

  async readSettings(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = await this.kpiAdjustmentsService.readSettings(actor);
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'read KPI adjustment settings');
    }
  }

  async create(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = adjustmentBodySchema.parse(req.body ?? {});
      const result = await this.kpiAdjustmentsService.createAdjustment(actor, payload);
      this.handleSuccess(res, result, 201);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'create KPI adjustment');
    }
  }

  // Chấm điểm cả tổ (design 4.5): chỉ người duyệt — quyền do service kiểm.
  async saveGrades(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = gradeEntriesBodySchema.parse(req.body ?? {});
      const result = await this.kpiAdjustmentsService.saveGrades(actor, payload);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'save grade entries');
    }
  }

  // Nhap tu Excel (design 4.6): xem truoc khong ghi gi, commit lap lai ke hoach roi tao.
  async previewImport(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = importRowsBodySchema.parse(req.body ?? {});
      const result = await this.kpiAdjustmentsService.previewImport(actor, payload);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'preview adjustment import');
    }
  }

  async commitImport(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = importRowsBodySchema.parse(req.body ?? {});
      const result = await this.kpiAdjustmentsService.commitImport(actor, payload);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'commit adjustment import');
    }
  }

  async update(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = adjustmentBodySchema.parse(req.body ?? {});
      const result = await this.kpiAdjustmentsService.updateAdjustment(
        actor,
        `${req.params.adjustmentId ?? ''}`,
        payload,
      );
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'update KPI adjustment');
    }
  }

  async changeStatus(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = parseOrInvalidRequest(adjustmentStatusBodySchema, req.body ?? {});
      const result = await this.kpiAdjustmentsService.changeStatus(actor, `${req.params.adjustmentId ?? ''}`, payload);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'change KPI adjustment status');
    }
  }

  async deleteAdjustment(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const query = parseOrInvalidRequest(adjustmentDeleteQuerySchema, {
        expectedVersion: pickQueryValue(req.query.expectedVersion),
      });
      const result = await this.kpiAdjustmentsService.deleteAdjustment(actor, `${req.params.adjustmentId ?? ''}`, query);
      this.handleSuccess(res, {
        deleted: true,
        id: result.id,
        deletedAt: result.deletedAt,
        deletedBy: result.deletedBy,
      });
    } catch (error) {
      this.handleAdjustmentError(error, res, 'delete KPI adjustment');
    }
  }

  async updateSettings(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = adjustmentSettingsBodySchema.parse(req.body ?? {});
      const result = await this.kpiAdjustmentsService.updateSettings(actor, payload);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'update KPI adjustment settings');
    }
  }

  async readCatalog(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActorOrNull(req);
      this.requireActorOrPublicViewer(actor, req);
      const result = await this.kpiAdjustmentsService.readCatalog(actor);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'read slip catalog');
    }
  }

  async saveCatalog(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = parseOrInvalidRequest(catalogSaveBodySchema, req.body ?? {});
      const result = await this.kpiAdjustmentsService.saveCatalog(actor, payload);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'save slip catalog');
    }
  }

  async listCatalogVersions(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActorOrNull(req);
      this.requireActorOrPublicViewer(actor, req);
      const result = await this.kpiAdjustmentsService.listCatalogVersions(actor);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'list slip catalog versions');
    }
  }

  async readCatalogVersion(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActorOrNull(req);
      this.requireActorOrPublicViewer(actor, req);
      const version = Number(req.params.version);
      if (!Number.isFinite(version) || version < 1) {
        throw new KpiAdjustmentsHttpError(400, 'invalid_request', 'Phiên bản danh mục không hợp lệ.');
      }
      const result = await this.kpiAdjustmentsService.readCatalogVersionDetail(actor, version);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'read slip catalog version');
    }
  }

  async restoreCatalogVersion(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const version = Number(req.params.version);
      if (!Number.isFinite(version) || version < 1) {
        throw new KpiAdjustmentsHttpError(400, 'invalid_request', 'Phiên bản danh mục không hợp lệ.');
      }
      const payload = parseOrInvalidRequest(catalogRestoreBodySchema, req.body ?? {});
      const result = await this.kpiAdjustmentsService.restoreCatalogVersion(actor, version, payload);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleAdjustmentError(error, res, 'restore slip catalog version');
    }
  }

  private async readActor(req: Request): Promise<KpiAdjustmentActor> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      throw new KpiAdjustmentsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để thao tác phiếu điểm.');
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

  // Mẫu của TeamsController.readActorOrNull: giống readActor nhưng trả null thay vì ném lỗi.
  private async readActorOrNull(req: Request): Promise<KpiAdjustmentActor | null> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      return null;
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

  // Rào đọc của design 4.1: khách vãng lai chỉ xem được khi chế độ khách đang bật.
  private requireActorOrPublicViewer(actor: KpiAdjustmentActor | null, req: Request): void {
    if (!actor && !isPublicViewerRequest(req)) {
      throw new KpiAdjustmentsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để xem phiếu điểm.');
    }
  }

  private handleAdjustmentError(error: unknown, res: Response, context: string): void {
    if (error instanceof KpiAdjustmentsHttpError) {
      res.status(error.statusCode).json({
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      });
      return;
    }

    this.handleError(error, res, context);
  }
}

// Endpoint mới trả câu tiếng Việt cho lỗi dữ liệu (design A.1); POST/PATCH cũ giữ mã `validation_error`.
function parseOrInvalidRequest<S extends z.ZodTypeAny>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new KpiAdjustmentsHttpError(
      400,
      'invalid_request',
      firstZodIssueMessage(result.error, 'Dữ liệu phiếu điểm không hợp lệ.'),
    );
  }
  return result.data;
}

function pickQueryValue(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}
