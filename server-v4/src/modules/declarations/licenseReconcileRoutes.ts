import type { Request, Response, Router } from 'express';
import { z } from 'zod';

import { BaseController } from '../../http/BaseController.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import type { AuthAccountRecord } from '../auth/authTypes.js';
import { DeclarationsHttpError } from './declarationsService.js';
import type { ReconcileMode } from './licenseReconcilePlan.js';
import type { LicenseReconcileService } from './licenseReconcileService.js';
import type { ReconcileScope } from './postgresLicenseReconcileStore.js';

// Đối chiếu giấy phép theo yêu cầu của người dùng (design 4.4): xem trước rồi mới áp dụng.
const MAX_RECONCILE_KEYS = 5000;
const INVALID_REQUEST_MESSAGE = 'Khoảng ngày hoặc danh sách tờ khai không hợp lệ.';

/** Ngày yyyy-mm-dd có thật trên lịch (2026-13-01 và 2026-02-30 đều bị từ chối). */
function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

// Ô ngày bỏ trống (không gửi, null hoặc chuỗi rỗng) nghĩa là không chặn phía đó.
const optionalDateSchema = z.preprocess(
  (value) => (value === undefined || value === null || value === '' ? undefined : value),
  z.string().refine(isCalendarDate).optional(),
);

const reconcilePreviewBodySchema = z
  .object({
    from: optionalDateSchema,
    to: optionalDateSchema,
    keys: z.array(z.string().trim().min(1)).max(MAX_RECONCILE_KEYS).optional(),
    includeManual: z.boolean().optional(),
    mode: z.enum(['period', 'backfill']).optional(),
  })
  // Hoặc khoảng ngày, hoặc danh sách khóa; khoảng ngày phải xuôi chiều.
  .refine((body) => !(body.keys?.length && (body.from || body.to)))
  .refine((body) => !(body.from && body.to && body.from > body.to));

const reconcileApplyBodySchema = reconcilePreviewBodySchema.and(
  z.object({
    expectedWillChange: z.number().int().nonnegative(),
    previewToken: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  }),
);

type ReconcilePreviewBody = z.infer<typeof reconcilePreviewBodySchema>;

function toScope(body: ReconcilePreviewBody): ReconcileScope {
  return body.keys?.length
    ? { kind: 'keys', keys: body.keys }
    : { kind: 'range', from: body.from ?? null, to: body.to ?? null };
}

const defaultMode = (body: ReconcilePreviewBody): ReconcileMode => (body.keys?.length ? 'keys' : 'period');

class LicenseReconcileController extends BaseController {
  constructor(
    private readonly service: LicenseReconcileService | undefined,
    private readonly authStore?: AuthStore,
  ) {
    super();
  }

  async preview(req: Request, res: Response): Promise<void> {
    try {
      const account = await this.requireEditor(req);
      const service = this.requireService();
      const body = this.parseBody(reconcilePreviewBodySchema, req.body);
      if (body.mode === 'backfill' && !account.permissions.dataOverride && !account.permissions.accountManage) {
        throw new DeclarationsHttpError(403, 'forbidden', 'Chỉ quản trị viên được đối chiếu toàn bộ dữ liệu.');
      }
      const result = await service.preview(toScope(body), { mode: body.mode ?? defaultMode(body), includeManual: body.includeManual });
      res.json({ ok: true, ...result });
    } catch (error) {
      this.handleReconcileError(error, res, 'preview license reconcile');
    }
  }

  async apply(req: Request, res: Response): Promise<void> {
    try {
      const account = await this.requireEditor(req);
      const service = this.requireService();
      const body = this.parseBody(reconcileApplyBodySchema, req.body);
      if (body.mode === 'backfill' && !account.permissions.dataOverride && !account.permissions.accountManage) {
        throw new DeclarationsHttpError(403, 'forbidden', 'Chỉ quản trị viên được đối chiếu toàn bộ dữ liệu.');
      }
      const summary = await service.apply(toScope(body), {
        mode: body.mode ?? defaultMode(body),
        includeManual: body.includeManual,
        expectedWillChange: body.expectedWillChange,
        previewToken: body.previewToken,
        actor: account.username,
      });
      res.json({ ok: true, summary });
    } catch (error) {
      this.handleReconcileError(error, res, 'apply license reconcile');
    }
  }

  /** Chỉ phiên đăng nhập thật: route là POST nên khách chỉ-xem cũng nhận 401 như người chưa đăng nhập. */
  private async requireEditor(req: Request): Promise<AuthAccountRecord> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      throw new DeclarationsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để đối chiếu giấy phép.');
    }
    if (!account.permissions.importEdit && !account.permissions.accountManage) {
      throw new DeclarationsHttpError(403, 'forbidden', 'Bạn không có quyền đối chiếu giấy phép.');
    }
    return account;
  }

  /** T5: chế độ SQLite không có store đối chiếu nên không có service. */
  private requireService(): LicenseReconcileService {
    if (!this.service) {
      throw new DeclarationsHttpError(
        501,
        'not_supported',
        'Đối chiếu trên máy chủ chỉ dùng được khi máy chủ chạy PostgreSQL.',
      );
    }
    return this.service;
  }

  private parseBody<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, body: unknown): T {
    const parsed = schema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new DeclarationsHttpError(400, 'invalid_request', INVALID_REQUEST_MESSAGE);
    }
    return parsed.data;
  }

  private handleReconcileError(error: unknown, res: Response, context: string): void {
    if (error instanceof DeclarationsHttpError) {
      res.status(error.statusCode).json({ ok: false, error: { code: error.code, message: error.message } });
      return;
    }
    this.handleError(error, res, context);
  }
}

/** Gắn hai route đối chiếu vào router của module tờ khai; phải gọi trước các route có tham số id. */
export function registerLicenseReconcileRoutes(
  router: Router,
  deps: { service?: LicenseReconcileService; authStore?: AuthStore },
): void {
  const controller = new LicenseReconcileController(deps.service, deps.authStore);
  router.post('/reconcile/preview', (req, res) => void controller.preview(req, res));
  router.post('/reconcile', (req, res) => void controller.apply(req, res));
}
