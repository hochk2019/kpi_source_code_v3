import type { Request, Response } from 'express';
import { z } from 'zod';

import { BaseController } from '../../http/BaseController.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { isPublicViewerRequest, publicViewerActor } from '../auth/publicViewer.js';
import type { DeclarationsLifecycleService } from './declarationsLifecycleService.js';
import { DeclarationsHttpError } from './declarationsService.js';
import type { DeclarationActor } from './declarationsStore.js';

export const declarationKeySchema = z.string().trim().min(3).max(64);

export const declarationDeleteBodySchema = z.object({
  keys: z.array(declarationKeySchema).min(1).max(500),
  mode: z.enum(['soft', 'hard']),
  reason: z.string().trim().max(200).optional(),
});

export const declarationRestoreBodySchema = z.object({
  keys: z.array(declarationKeySchema).min(1).max(500),
  reason: z.string().trim().max(200).optional(),
});

const duplicatePrefixSchema = z.string().trim().min(1).max(32);

export const duplicateResolveBodySchema = z.object({
  groups: z
    .array(
      z.discriminatedUnion('resolution', [
        z.object({
          resolution: z.literal('delete'),
          prefix: duplicatePrefixSchema,
          keeperKey: declarationKeySchema,
          removeKeys: z.array(declarationKeySchema).min(1).max(50),
          keeperPatch: z.record(z.unknown()).optional(),
          keeperReviewed: z.boolean().optional(),
        }),
        z.object({
          resolution: z.literal('review'),
          prefix: duplicatePrefixSchema,
          keys: z.array(declarationKeySchema).min(1).max(50),
          note: z.string().trim().max(500).optional(),
        }),
      ]),
    )
    .min(1)
    .max(200),
});

export class DeclarationsLifecycleController extends BaseController {
  constructor(
    private readonly lifecycleService: DeclarationsLifecycleService,
    private readonly authStore?: AuthStore,
  ) {
    super();
  }

  async deleteDeclarations(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để xoá tờ khai.');
      const parsed = declarationDeleteBodySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new DeclarationsHttpError(400, 'invalid_request', 'Dữ liệu xoá tờ khai không hợp lệ.');
      }
      const result = await this.lifecycleService.deleteDeclarations(actor, parsed.data);
      res.json({ ok: true, result });
    } catch (error) {
      this.handleLifecycleError(error, res, 'delete declarations');
    }
  }

  async restoreDeclarations(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để khôi phục tờ khai.');
      const parsed = declarationRestoreBodySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new DeclarationsHttpError(400, 'invalid_request', 'Dữ liệu khôi phục tờ khai không hợp lệ.');
      }
      const result = await this.lifecycleService.restoreDeclarations(actor, parsed.data);
      res.json({ ok: true, result });
    } catch (error) {
      this.handleLifecycleError(error, res, 'restore declarations');
    }
  }

  async resolveDuplicates(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req, 'Bạn cần đăng nhập để xử lý tờ khai trùng.');
      const parsed = duplicateResolveBodySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new DeclarationsHttpError(400, 'invalid_request', 'Dữ liệu xử lý tờ khai trùng không hợp lệ.');
      }
      const result = await this.lifecycleService.resolveDuplicates(actor, parsed.data);
      res.json({ ok: true, result });
    } catch (error) {
      this.handleLifecycleError(error, res, 'resolve duplicate declarations');
    }
  }

  async readDuplicateMarks(req: Request, res: Response): Promise<void> {
    try {
      await this.readActor(req, 'Bạn cần đăng nhập để xem dấu xử lý trùng.');
      const marks = await this.lifecycleService.readDuplicateMarks();
      res.json({ ok: true, marks });
    } catch (error) {
      this.handleLifecycleError(error, res, 'read duplicate review marks');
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

  private handleLifecycleError(error: unknown, res: Response, context: string): void {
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
