import type { Request, Response } from 'express';
import { z } from 'zod';

import { BaseController } from '../../http/BaseController.js';
import { firstZodIssueMessage } from '../../http/zodErrorMessage.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { isPublicViewerRequest, publicViewerActor } from '../auth/publicViewer.js';
import { KpiRulesHttpError, KpiRulesService, type KpiRulesLicenseReconcileDeps } from './kpiRulesService.js';
import type { KpiRulesActor } from './kpiRulesStore.js';
import type { UnknownTypeCodesResult } from './unknownTypeCodesService.js';
import {
  createRuleSetBodySchema as createRuleSetWriteBodySchema,
  restoreCollectionBodySchema,
  ruleHistoryQuerySchema,
  saveRuleSetBodySchema,
} from './kpiRuleSetSchemas.js';

// Endpoint ghi mới trả câu tiếng Việt cho lỗi dữ liệu (design B.2); POST / cũ giữ mã `validation_error`.
function parseOrInvalidRequest<S extends z.ZodTypeAny>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new KpiRulesHttpError(400, 'invalid_request', firstZodIssueMessage(result.error, 'Dữ liệu bộ quy tắc KPI không hợp lệ.'));
  }
  return result.data;
}

const deleteRuleSetQuerySchema = z.object({
  expectedVersion: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? undefined : value),
    z.coerce.number().int().min(0).optional(),
  ),
});

const ruleTierSchema = z.object({
  minItems: z.coerce.number().finite(),
  points: z.coerce.number().finite(),
});

const ruleGroupSchema = z.object({
  key: z.string().trim().optional(),
  title: z.string().trim().optional(),
  description: z.string().trim().optional(),
  codes: z.array(z.string().trim()).optional(),
  base: z.coerce.number().finite().optional(),
  perItem: z.coerce.number().finite().optional(),
  tierMode: z.string().trim().optional(),
  tiers: z.array(ruleTierSchema).optional(),
});

const createRuleSetBodySchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().trim().optional(),
  applyFrom: z.string().trim().optional(),
  groups: z.record(z.string(), ruleGroupSchema).optional(),
  license: z
    .object({
      defaultPoints: z.coerce.number().finite().optional(),
      codePoints: z
        .array(
          z.object({
            code: z.string().trim().min(1),
            points: z.coerce.number().finite(),
          }),
        )
        .optional(),
      exclude: z
        .object({
          codes: z.array(z.string().trim()).optional(),
          agencies: z
            .array(
              z.object({
                agency: z.string().trim().min(1),
                codes: z.array(z.string().trim()).optional(),
              }),
            )
            .optional(),
        })
        .optional(),
    })
    .optional(),
  bonuses: z
    .object({
      co: z
        .object({
          enabled: z.boolean().optional(),
          label: z.string().trim().optional(),
          points: z.coerce.number().finite().optional(),
          perLine: z.coerce.number().finite().optional(),
        })
        .optional(),
    })
    .optional(),
});

const reconcilePreviewBodySchema = z.object({
  ruleSet: z.object({}).passthrough(),
});

export class KpiRulesController extends BaseController {
  constructor(
    private readonly kpiRulesService: KpiRulesService,
    private readonly authStore?: AuthStore,
    private readonly licenseReconcile?: Pick<KpiRulesLicenseReconcileDeps, 'previewDraftRuleSet'>,
    private readonly unknownTypeCodes?: () => Promise<UnknownTypeCodesResult>,
  ) {
    super();
  }

  async listUnknownTypeCodes(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      if (!actor.permissions.rulesEdit && !actor.permissions.accountManage) {
        throw new KpiRulesHttpError(403, 'forbidden', 'Bạn không có quyền quản lý bộ quy tắc KPI.');
      }
      const result = this.unknownTypeCodes ? await this.unknownTypeCodes() : { items: [], total: 0 };
      res.json({ ok: true, items: result.items, total: result.total });
    } catch (error) {
      this.handleRulesError(error, res, 'list unknown type codes');
    }
  }

  async list(req: Request, res: Response): Promise<void> {
    try {
      void req;
      const payload = await this.kpiRulesService.getRuleCollection();
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleError(error, res, 'list KPI rules');
    }
  }

  async create(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = createRuleSetBodySchema.parse(req.body ?? {});
      const result = await this.kpiRulesService.createRuleSetDraft(actor, payload);
      this.handleSuccess(res, result, 201);
    } catch (error) {
      this.handleRulesError(error, res, 'create KPI rule set');
    }
  }

  async activate(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const body = (req.body ?? {}) as { effectiveFrom?: unknown };
      const result = await this.kpiRulesService.activateRuleSet(actor, `${req.params.ruleSetId ?? ''}`, {
        effectiveFrom: typeof body.effectiveFrom === 'string' ? body.effectiveFrom : undefined,
      });
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleRulesError(error, res, 'activate KPI rule set');
    }
  }

  async createSet(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const body = parseOrInvalidRequest(createRuleSetWriteBodySchema, req.body ?? {});
      this.handleSuccess(res, await this.kpiRulesService.createRuleSet(actor, body as never), 201);
    } catch (error) {
      this.handleRulesError(error, res, 'create KPI rule set');
    }
  }

  async saveSet(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const body = parseOrInvalidRequest(saveRuleSetBodySchema, req.body ?? {});
      this.handleSuccess(res, await this.kpiRulesService.saveRuleSet(actor, `${req.params.ruleId ?? ''}`, body as never));
    } catch (error) {
      this.handleRulesError(error, res, 'save KPI rule set');
    }
  }

  async deleteSet(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const raw = Array.isArray(req.query.expectedVersion) ? req.query.expectedVersion[0] : req.query.expectedVersion;
      const query = parseOrInvalidRequest(deleteRuleSetQuerySchema, { expectedVersion: raw });
      this.handleSuccess(res, await this.kpiRulesService.deleteRuleSet(actor, `${req.params.ruleId ?? ''}`, query));
    } catch (error) {
      this.handleRulesError(error, res, 'delete KPI rule set');
    }
  }

  async restoreCollection(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const body = parseOrInvalidRequest(restoreCollectionBodySchema, req.body ?? {});
      this.handleSuccess(res, await this.kpiRulesService.restoreCollection(actor, body as never));
    } catch (error) {
      this.handleRulesError(error, res, 'restore KPI rule collection');
    }
  }

  /** design 5.3: xem trước đối chiếu theo bản nháp — chỉ đọc, nhưng cần cùng quyền với sửa quy tắc. */
  async reconcilePreview(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      if (!actor.permissions.rulesEdit && !actor.permissions.accountManage) {
        throw new KpiRulesHttpError(403, 'forbidden', 'Bạn không có quyền quản lý bộ quy tắc KPI.');
      }
      if (!this.licenseReconcile) {
        throw new KpiRulesHttpError(501, 'not_supported', 'Chế độ lưu dự phòng (SQLite) chưa đối chiếu giấy phép trên máy chủ.');
      }
      const body = parseOrInvalidRequest(reconcilePreviewBodySchema, req.body ?? {});
      this.handleSuccess(res, await this.licenseReconcile.previewDraftRuleSet(body.ruleSet as never));
    } catch (error) {
      this.handleRulesError(error, res, 'preview license reconcile');
    }
  }

  /** Lịch sử phiên bản: giữ dạng phản hồi mà giao diện đang đọc (`{ ok, history }`, lỗi là chuỗi). */
  async history(req: Request, res: Response): Promise<void> {
    try {
      await this.readActor(req);
      const query = parseOrInvalidRequest(ruleHistoryQuerySchema, {
        limit: Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit,
        ruleId: Array.isArray(req.query.ruleId) ? req.query.ruleId[0] : req.query.ruleId,
      });
      res.status(200).json({ ok: true, history: await this.kpiRulesService.listHistory(query) });
    } catch (error) {
      if (error instanceof KpiRulesHttpError) {
        res.status(error.statusCode).json({ ok: false, error: error.message });
        return;
      }
      console.error('[kpi-rules] history failed', error instanceof Error ? error.message : error);
      res.status(500).json({ ok: false, error: 'Máy chủ gặp lỗi khi đọc lịch sử quy tắc.' });
    }
  }

  private async readActor(req: Request): Promise<KpiRulesActor> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      if (isPublicViewerRequest(req)) {
        return publicViewerActor();
      }
      throw new KpiRulesHttpError(401, 'auth_required', 'Bạn cần đăng nhập để thao tác bộ quy tắc KPI.');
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

  private handleRulesError(error: unknown, res: Response, context: string): void {
    if (error instanceof KpiRulesHttpError) {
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
