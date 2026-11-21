import type { Request, Response } from 'express';
import { z } from 'zod';

import { BaseController } from '../../http/BaseController.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import type { DeclarationsImportJobService } from './declarationsImportJobService.js';
import { DeclarationsHttpError } from './declarationsService.js';
import type { DeclarationActor } from './declarationsStore.js';

const emptyToUndefined = (value: unknown): unknown =>
  value === undefined || value === null || value === '' ? undefined : value;

const importJobsQuerySchema = z.object({
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).optional()),
  source: z.enum(['all', 'ecus', 'file']).optional(),
  status: z.enum(['all', 'active', 'completed', 'failed']).optional(),
});

function pickQueryValue(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

export class DeclarationsImportJobsController extends BaseController {
  constructor(
    private readonly importJobService: DeclarationsImportJobService,
    private readonly authStore?: AuthStore,
  ) {
    super();
  }

  async listImportJobs(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để xem lịch sử nhập liệu.');
      const parsed = importJobsQuerySchema.safeParse({
        limit: pickQueryValue(req.query.limit),
        source: pickQueryValue(req.query.source),
        status: pickQueryValue(req.query.status),
      });
      if (!parsed.success) {
        throw new DeclarationsHttpError(400, 'invalid_request', 'Tham số lọc lịch sử không hợp lệ.');
      }

      const { scope, total, jobs } = await this.importJobService.listJobsForActor(actor, parsed.data);
      res.json({ ok: true, scope, total, jobs });
    } catch (error) {
      this.handleJobsError(error, res, 'list import jobs');
    }
  }

  async readImportJob(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để xem lịch sử nhập liệu.');
      const jobId = `${req.params.jobId ?? ''}`.trim();
      if (!jobId) {
        throw new DeclarationsHttpError(400, 'invalid_request', 'Thiếu mã lô nhập.');
      }

      const job = await this.importJobService.readJobForActor(actor, jobId);
      if (!job) {
        throw new DeclarationsHttpError(404, 'not_found', 'Không tìm thấy lô nhập.');
      }
      res.json({ ok: true, job });
    } catch (error) {
      this.handleJobsError(error, res, 'read import job');
    }
  }

  private async readActor(req: Request, authRequiredMessage: string): Promise<DeclarationActor> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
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

  private handleJobsError(error: unknown, res: Response, context: string): void {
    if (error instanceof DeclarationsHttpError) {
      res.status(error.statusCode).json({
        ok: false,
        error: { code: error.code, message: error.message },
      });
      return;
    }

    this.handleError(error, res, context);
  }
}
