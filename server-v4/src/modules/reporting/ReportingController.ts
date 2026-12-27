import type { Request, Response } from 'express';
import { z } from 'zod';

import { BaseController } from '../../http/BaseController.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { isPublicViewerRequest, publicViewerActor } from '../auth/publicViewer.js';
import { ReportingService } from './reportingService.js';
import type { ReportDeliveryRuntime } from '../report-delivery/reportDeliveryRuntime.js';
import { sendScheduleTestMail } from '../report-delivery/reportDeliveryRuntime.js';
import { shouldStartReportDeliveryScheduler } from '../report-delivery/reportDeliveryScheduler.js';
import { isReportSmtpConfigured } from '../report-delivery/reportDeliveryMailer.js';
import { SenderAccountError, type SenderAccountDraft } from '../report-delivery/senderAccountModel.js';

class ReportingHttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const testSendRequestSchema = z.object({
  confirmation: z.object({
    senderAddress: z.string().min(1),
    recipients: z.array(z.string().min(1)).min(1),
  }).optional(),
});

const reportingQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  ruleId: z.string().trim().optional(),
  limit: z
    .preprocess(
      (value) => (value === undefined || value === null || value === '' ? undefined : value),
      z.coerce.number().int().positive().max(500).optional()
    ),
  rows: z.preprocess((value) => (value === '0' ? false : undefined), z.boolean().optional()),
});

const detailQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  ruleId: z.string().trim().optional(),
  scope: z.string().trim().optional(),
  key: z.string().trim().optional(),
});

const schedulesQuerySchema = z.object({
  asOf: z.string().trim().optional(),
});

const observabilityQuerySchema = z.object({
  jobSearch: z.string().trim().optional(),
  jobStatus: z.string().trim().optional(),
  jobPage: z
    .preprocess(
      (value) => (value === undefined || value === null || value === '' ? undefined : value),
      z.coerce.number().int().positive().optional()
    ),
  jobPageSize: z
    .preprocess(
      (value) => (value === undefined || value === null || value === '' ? undefined : value),
      z.coerce.number().int().positive().max(100).optional()
    ),
  periodSearch: z.string().trim().optional(),
  periodPage: z
    .preprocess(
      (value) => (value === undefined || value === null || value === '' ? undefined : value),
      z.coerce.number().int().positive().optional()
    ),
  periodPageSize: z
    .preprocess(
      (value) => (value === undefined || value === null || value === '' ? undefined : value),
      z.coerce.number().int().positive().max(100).optional()
    ),
});

const scheduleMutationSchema = z.object({
  id: z.string().trim().optional(),
  name: z.string().trim().optional(),
  frequency: z.enum(['weekly', 'monthly']).optional(),
  time: z.string().trim().optional(),
  dayOfWeek: z
    .preprocess(
      (value) => (value === undefined || value === null || value === '' ? undefined : value),
      z.coerce.number().int().min(1).max(7).nullable().optional()
    ),
  dayOfMonth: z
    .preprocess(
      (value) => (value === undefined || value === null || value === '' ? undefined : value),
      z.coerce.number().int().min(1).max(31).nullable().optional()
    ),
  recipients: z.union([z.array(z.string()), z.string()]).optional(),
  formats: z.union([z.array(z.string()), z.string()]).optional(),
  deliveryChannels: z.union([z.array(z.string()), z.string()]).optional(),
  deliveryStatus: z.string().trim().optional(),
  lastDeliveryAt: z.string().trim().optional(),
  lastDeliveryError: z.string().trim().optional(),
  active: z.union([z.boolean(), z.string()]).optional(),
  lastRun: z.string().trim().optional(),
  nextRun: z.string().trim().optional(),
});

export class ReportingController extends BaseController {
  constructor(
    private readonly reportingService: ReportingService,
    private readonly authStore?: AuthStore,
    private readonly delivery?: ReportDeliveryRuntime,
  ) {
    super();
  }

  private async readActor(req: Request): Promise<{ username: string; role: string; permissions: Record<string, boolean> }> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      if (isPublicViewerRequest(req)) {
        const viewer = publicViewerActor();
        return { username: viewer.username, role: viewer.role, permissions: viewer.permissions };
      }
      throw new ReportingHttpError(401, 'auth_required', 'Bạn cần đăng nhập để xem báo cáo.');
    }
    return { username: account.username, role: account.role, permissions: account.permissions };
  }

  private handleReportingError(error: unknown, res: Response, context: string): void {
    if (error instanceof ReportingHttpError) {
      res.status(error.statusCode).json({
        ok: false,
        error: { code: error.code, message: error.message },
      });
      return;
    }
    if (error instanceof SenderAccountError) {
      res.status(error.statusCode).json({
        ok: false,
        error: { code: error.code, message: error.message },
      });
      return;
    }
    this.handleError(error, res, context);
  }

  async getView(req: Request, res: Response): Promise<void> {
    try {
      await this.readActor(req);
      const query = reportingQuerySchema.parse({
        from: pickQueryValue(req.query.from),
        to: pickQueryValue(req.query.to),
        ruleId: pickQueryValue(req.query.ruleId),
        limit: pickQueryValue(req.query.limit),
        rows: pickQueryValue(req.query.rows),
      });
      const payload = await this.reportingService.getView(query);
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleReportingError(error, res, 'build reporting view');
    }
  }

  async getDetail(req: Request, res: Response): Promise<void> {
    try {
      await this.readActor(req);
      const query = detailQuerySchema.parse({
        from: pickQueryValue(req.query.from),
        to: pickQueryValue(req.query.to),
        ruleId: pickQueryValue(req.query.ruleId),
        scope: pickQueryValue(req.query.scope),
        key: pickQueryValue(req.query.key),
      });
      if (query.scope !== 'staff' && query.scope !== 'team') {
        throw new ReportingHttpError(400, 'invalid_scope', 'scope phải là staff hoặc team.');
      }
      const key = query.key ?? '';
      const rows = await this.reportingService.getDetail(
        { from: query.from, to: query.to, ruleId: query.ruleId },
        query.scope,
        key,
      );
      this.handleSuccess(res, {
        range: { from: query.from ?? '', to: query.to ?? '' },
        scope: query.scope,
        key,
        rows,
      });
    } catch (error) {
      this.handleReportingError(error, res, 'read reporting detail rows');
    }
  }

  async getMonthlyAggregates(req: Request, res: Response): Promise<void> {
    try {
      await this.readActor(req);
      const query = reportingQuerySchema.parse({
        from: pickQueryValue(req.query.from),
        to: pickQueryValue(req.query.to),
        limit: pickQueryValue(req.query.limit),
      });
      const payload = await this.reportingService.getMonthlyAggregates(query);
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleReportingError(error, res, 'list monthly reporting aggregates');
    }
  }

  async getObservability(req: Request, res: Response): Promise<void> {
    try {
      await this.readActor(req);
      const query = observabilityQuerySchema.parse({
        jobSearch: pickQueryValue(req.query.jobSearch),
        jobStatus: pickQueryValue(req.query.jobStatus),
        jobPage: pickQueryValue(req.query.jobPage),
        jobPageSize: pickQueryValue(req.query.jobPageSize),
        periodSearch: pickQueryValue(req.query.periodSearch),
        periodPage: pickQueryValue(req.query.periodPage),
        periodPageSize: pickQueryValue(req.query.periodPageSize),
      });
      const payload = await this.reportingService.getObservability(query);
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleReportingError(error, res, 'read reporting observability');
    }
  }

  async listSchedules(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const query = schedulesQuerySchema.parse({
        asOf: pickQueryValue(req.query.asOf),
      });
      const payload = await this.reportingService.listSchedules(query);
      const canSendTest = Boolean(actor.permissions.reportsSchedule || actor.permissions.accountManage);
      this.handleSuccess(res, await this.withDeliveryState(payload, canSendTest));
    } catch (error) {
      this.handleReportingError(error, res, 'list report schedules');
    }
  }

  async saveSchedule(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      if (!actor.permissions.reportsSchedule && !actor.permissions.accountManage) {
        throw new ReportingHttpError(403, 'forbidden', 'Bạn không có quyền quản lý lịch báo cáo.');
      }
      const payload = scheduleMutationSchema.parse(req.body ?? {});
      const result = await this.reportingService.saveSchedule(payload);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleReportingError(error, res, 'save report schedule');
    }
  }

  async deleteSchedule(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      if (!actor.permissions.reportsSchedule && !actor.permissions.accountManage) {
        throw new ReportingHttpError(403, 'forbidden', 'Bạn không có quyền quản lý lịch báo cáo.');
      }
      const id = pickQueryValue(req.params.id);
      const result = await this.reportingService.deleteSchedule(typeof id === 'string' ? id : '');
      if (!result.deleted) {
        res.status(404).json({
          ok: false,
          error: {
            code: 'not_found',
            message: 'Failed to delete report schedule.',
          },
        });
        return;
      }

      this.handleSuccess(res, result);
    } catch (error) {
      this.handleReportingError(error, res, 'delete report schedule');
    }
  }

  async listDeliveryRuns(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readLoggedInActor(req);
      if (!this.canReadDeliveryRuns(actor.permissions)) {
        throw new ReportingHttpError(403, 'forbidden', 'Bạn không có quyền xem nhật ký gửi báo cáo.');
      }
      const items = this.delivery ? await this.delivery.store.listRuns() : [];
      this.handleSuccess(res, { total: items.length, items });
    } catch (error) {
      this.handleReportingError(error, res, 'list report delivery runs');
    }
  }

  async testSendSchedule(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readLoggedInActor(req);
      if (!actor.permissions.reportsSchedule && !actor.permissions.accountManage) {
        throw new ReportingHttpError(403, 'forbidden', 'Bạn không có quyền gửi thử lịch báo cáo.');
      }
      if (!this.delivery) {
        throw new ReportingHttpError(503, 'unavailable', 'Bộ gửi báo cáo chưa sẵn sàng.');
      }
      const id = pickQueryValue(req.params.id);
      const { confirmation } = testSendRequestSchema.parse(req.body ?? {});
      const result = await sendScheduleTestMail(this.delivery, typeof id === 'string' ? id : '', confirmation);
      if (!result.ok && result.error === 'Không tìm thấy lịch gửi.') {
        throw new ReportingHttpError(404, 'not_found', result.error);
      }
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleReportingError(error, res, 'test send report schedule');
    }
  }

  async listSenderAccounts(req: Request, res: Response): Promise<void> {
    try {
      await this.requireSenderAccountAdmin(req);
      const service = this.requireSenderAccountService();
      this.handleSuccess(res, await service.list());
    } catch (error) {
      this.handleReportingError(error, res, 'list sender accounts');
    }
  }

  async createSenderAccount(req: Request, res: Response): Promise<void> {
    try {
      await this.requireSenderAccountAdmin(req);
      const service = this.requireSenderAccountService();
      this.handleSuccess(res, await service.create((req.body ?? {}) as SenderAccountDraft));
    } catch (error) {
      this.handleReportingError(error, res, 'create sender account');
    }
  }

  async updateSenderAccount(req: Request, res: Response): Promise<void> {
    try {
      await this.requireSenderAccountAdmin(req);
      const service = this.requireSenderAccountService();
      const id = pickQueryValue(req.params.id);
      this.handleSuccess(res, await service.update(typeof id === 'string' ? id : '', (req.body ?? {}) as SenderAccountDraft));
    } catch (error) {
      this.handleReportingError(error, res, 'update sender account');
    }
  }

  async verifySenderAccount(req: Request, res: Response): Promise<void> {
    try {
      await this.requireSenderAccountAdmin(req);
      const service = this.requireSenderAccountService();
      const id = pickQueryValue(req.params.id);
      this.handleSuccess(res, await service.verify(typeof id === 'string' ? id : ''));
    } catch (error) {
      this.handleReportingError(error, res, 'verify sender account');
    }
  }

  async setDefaultSenderAccount(req: Request, res: Response): Promise<void> {
    try {
      await this.requireSenderAccountAdmin(req);
      const service = this.requireSenderAccountService();
      const id = pickQueryValue(req.params.id);
      this.handleSuccess(res, await service.setDefault(typeof id === 'string' ? id : ''));
    } catch (error) {
      this.handleReportingError(error, res, 'set default sender account');
    }
  }

  private async requireSenderAccountAdmin(req: Request): Promise<void> {
    const actor = await this.readLoggedInActor(req);
    if (actor.permissions.accountManage !== true) {
      throw new ReportingHttpError(403, 'forbidden', 'Bạn không có quyền quản lý tài khoản gửi email.');
    }
  }

  private requireSenderAccountService() {
    if (!this.delivery?.senderAccounts) {
      throw new ReportingHttpError(503, 'unavailable', 'Kho tài khoản gửi email chưa sẵn sàng.');
    }
    return this.delivery.senderAccounts;
  }

  private async readLoggedInActor(req: Request): Promise<{ username: string; role: string; permissions: Record<string, boolean> }> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      throw new ReportingHttpError(401, 'auth_required', 'Bạn cần đăng nhập để xem báo cáo.');
    }
    return { username: account.username, role: account.role, permissions: account.permissions };
  }

  private canReadDeliveryRuns(permissions: Record<string, boolean>): boolean {
    return Boolean(permissions.reportsExport || permissions.reportsSchedule || permissions.accountManage);
  }

  private async withDeliveryState<T extends { items: Array<Record<string, unknown> | object> }>(
    payload: T,
    canSendTest: boolean,
  ): Promise<T & {
    deliveryRuntime: { enabled: boolean; smtpConfigured: boolean; senderAddress?: string };
  }> {
    const env = this.delivery?.env ?? process.env;
    const deliveryRuntime = this.delivery?.readStatus
      ? await this.delivery.readStatus(canSendTest)
      : {
          enabled: shouldStartReportDeliveryScheduler(env),
          smtpConfigured: isReportSmtpConfigured(env),
        };
    if (!this.delivery) {
      return { ...payload, deliveryRuntime };
    }

    const runs = await this.delivery.store.listRuns(500);
    const latestBySchedule = new Map<string, (typeof runs)[number]>();
    for (const run of runs) {
      if (run.periodKey.startsWith('test:')) {
        continue;
      }
      if (!latestBySchedule.has(run.scheduleId)) {
        latestBySchedule.set(run.scheduleId, run);
      }
    }

    const items = payload.items.map((item) => {
      const record = item as Record<string, unknown>;
      const latest = latestBySchedule.get(String(record.id || ''));
      if (!latest) {
        return record;
      }
      return {
        ...record,
        deliveryStatus: latest.status === 'sent' ? 'success' : 'error',
        lastDeliveryAt: latest.createdAt,
        lastDeliveryError: latest.error,
        lastRun: latest.createdAt,
      };
    });

    return { ...payload, items, deliveryRuntime };
  }
}

function pickQueryValue(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}
