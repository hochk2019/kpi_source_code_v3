import type { Request, Response } from 'express';
import { z } from 'zod';

import { BaseController } from '../../http/BaseController.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { AgencyCatalogHttpError, AgencyCatalogService } from './agencyCatalogService.js';
import type { HqAgencyActor } from './hqAgenciesStore.js';

const catalogBodySchema = z.object({
  taxCode: z.unknown().optional(),
  fullName: z.unknown().optional(),
  shortName: z.unknown().optional(),
});

export class AgencyCatalogController extends BaseController {
  constructor(
    private readonly agencyCatalogService: AgencyCatalogService,
    private readonly authStore?: AuthStore,
  ) {
    super();
  }

  async listItems(_req: Request, res: Response): Promise<void> {
    try {
      const payload = await this.agencyCatalogService.listItems();
      this.handleSuccess(res, payload);
    } catch (error) {
      this.handleCatalogError(error, res, 'list agency catalog');
    }
  }

  async overview(_req: Request, res: Response): Promise<void> {
    try {
      this.handleSuccess(res, await this.agencyCatalogService.overview());
    } catch (error) {
      this.handleCatalogError(error, res, 'agency overview');
    }
  }

  async seedInUse(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const body = (req.body ?? {}) as { labels?: unknown };
      this.handleSuccess(res, await this.agencyCatalogService.seedInUse(actor, body.labels));
    } catch (error) {
      this.handleCatalogError(error, res, 'seed agency catalog');
    }
  }

  async createItem(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = catalogBodySchema.parse(req.body ?? {});
      const result = await this.agencyCatalogService.createItem(actor, payload);
      this.handleSuccess(res, result, 201);
    } catch (error) {
      this.handleCatalogError(error, res, 'create agency catalog item');
    }
  }

  async updateItem(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = catalogBodySchema.parse(req.body ?? {});
      const result = await this.agencyCatalogService.updateItem(actor, `${req.params.id ?? ''}`, payload);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleCatalogError(error, res, 'update agency catalog item');
    }
  }

  async deleteItem(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const result = await this.agencyCatalogService.deleteItem(actor, `${req.params.id ?? ''}`);
      this.handleSuccess(res, result);
    } catch (error) {
      this.handleCatalogError(error, res, 'delete agency catalog item');
    }
  }

  private async readActor(req: Request): Promise<HqAgencyActor> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      throw new AgencyCatalogHttpError(401, 'auth_required', 'Bạn cần đăng nhập để thao tác Đại lý HQ.');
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

  private handleCatalogError(error: unknown, res: Response, context: string): void {
    if (error instanceof AgencyCatalogHttpError) {
      res.status(error.statusCode).json({
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      });
      return;
    }

    this.handleError(error, res, context);
  }
}
