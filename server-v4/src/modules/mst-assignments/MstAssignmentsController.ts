import type { Request, Response } from 'express';
import { z } from 'zod';

import { BaseController } from '../../http/BaseController.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { MstAssignmentsHttpError } from './mstAssignmentChanges.js';
import { MstAssignmentsService, type MstAssignmentsActor } from './mstAssignmentsService.js';

const listAssignmentsQuerySchema = z.object({
  mst: z.string().trim().optional(),
});

const resolveAssignmentQuerySchema = z.object({
  mst: z.string().trim().min(1),
  date: z.string().trim().optional(),
  direction: z.enum(['import', 'export']).default('import'),
});

const detailQuerySchema = z.object({
  mst: z.string().trim().min(1),
});

export class MstAssignmentsController extends BaseController {
  constructor(
    private readonly mstAssignmentsService: MstAssignmentsService,
    private readonly authStore?: AuthStore,
  ) {
    super();
  }

  async list(req: Request, res: Response): Promise<void> {
    try {
      const query = listAssignmentsQuerySchema.parse(req.query);
      const response = await this.mstAssignmentsService.listAssignments(query);
      this.handleSuccess(res, response);
    } catch (error) {
      this.handleError(error, res, 'list mst assignments');
    }
  }

  async resolve(req: Request, res: Response): Promise<void> {
    try {
      const query = resolveAssignmentQuerySchema.parse(req.query);
      const response = await this.mstAssignmentsService.resolveAssignment(query);
      this.handleSuccess(res, response);
    } catch (error) {
      this.handleError(error, res, 'resolve mst assignment');
    }
  }

  async applyChanges(req: Request, res: Response): Promise<void> {
    try {
      this.handleSuccess(res, await this.mstAssignmentsService.applyChanges(await this.readActor(req), req.body));
    } catch (error) {
      this.handleMstError(error, res, 'save mst assignments');
    }
  }

  async syncCompanyNames(req: Request, res: Response): Promise<void> {
    try {
      this.handleSuccess(res, await this.mstAssignmentsService.syncCompanyNames(await this.readActor(req), req.body));
    } catch (error) {
      this.handleMstError(error, res, 'sync mst company names');
    }
  }

  async discover(req: Request, res: Response): Promise<void> {
    try {
      this.handleSuccess(res, await this.mstAssignmentsService.discover(await this.readActor(req), req.body));
    } catch (error) {
      this.handleMstError(error, res, 'discover mst assignments');
    }
  }

  async previewReapply(req: Request, res: Response): Promise<void> {
    try {
      this.handleSuccess(res, await this.mstAssignmentsService.previewReapply(await this.readActor(req), req, req.body));
    } catch (error) {
      this.handleMstError(error, res, 'preview mst reapply');
    }
  }

  async applyReapply(req: Request, res: Response): Promise<void> {
    try {
      this.handleSuccess(res, await this.mstAssignmentsService.applyReapply(await this.readActor(req), req.body));
    } catch (error) {
      this.handleMstError(error, res, 'apply mst reapply');
    }
  }

  async listHistory(req: Request, res: Response): Promise<void> {
    try {
      this.handleSuccess(res, await this.mstAssignmentsService.listHistory(await this.readActor(req), req.query));
    } catch (error) {
      this.handleMstError(error, res, 'list mst assignment history');
    }
  }

  async getOverview(req: Request, res: Response): Promise<void> {
    try {
      this.handleSuccess(res, await this.mstAssignmentsService.getOverview(await this.readActor(req), req));
    } catch (error) {
      this.handleMstError(error, res, 'read mst assignments overview');
    }
  }

  async getDetail(req: Request, res: Response): Promise<void> {
    try {
      const query = detailQuerySchema.parse(req.query);
      this.handleSuccess(res, await this.mstAssignmentsService.getDetail(await this.readActor(req), req, query));
    } catch (error) {
      this.handleMstError(error, res, 'read mst assignment detail');
    }
  }

  /** Người đang đăng nhập, hoặc null; service quyết định 401/403. */
  private async readActor(req: Request): Promise<MstAssignmentsActor> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    return account ? { username: account.username, permissions: account.permissions } : null;
  }

  private handleMstError(error: unknown, res: Response, context: string): void {
    if (error instanceof MstAssignmentsHttpError) {
      res.status(error.statusCode).json({
        ok: false,
        error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) },
      });
      return;
    }

    this.handleError(error, res, context);
  }
}
