/**
 * declarationPageRoutes: route GET /page cua trang danh sach to khai moi
 * (spec declarations-page-upgrade, design 3.3). Khach chi-xem duoc doc nhu /imports/search;
 * phai dang ky truoc cac route co tham so :declarationId.
 */
import type { Request, Response, Router } from 'express';

import { BaseController } from '../../http/BaseController.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { allowPublicViewer, isPublicViewerRequest } from '../auth/publicViewer.js';
import type { DeclarationPageService } from './declarationPageService.js';
import { DeclarationsHttpError } from './declarationsService.js';

class DeclarationPageController extends BaseController {
  constructor(
    private readonly service: DeclarationPageService,
    private readonly authStore?: AuthStore,
  ) {
    super();
  }

  async readPage(req: Request, res: Response): Promise<void> {
    try {
      await this.requireReader(req);
      const result = await this.service.readPage(req.query as Record<string, unknown>);
      res.json(result);
    } catch (error) {
      this.respond(error, res, 'read declarations page');
    }
  }

  /** GET /detail?key= — khach chi-xem van xem duoc row va slips nhung khong xem su kien (design 4.1). */
  async readDetail(req: Request, res: Response): Promise<void> {
    try {
      const account = await this.requireReader(req);
      const key = typeof req.query.key === 'string' ? req.query.key : '';
      const result = await this.service.readDetail(key, { guest: !account });
      res.json(result);
    } catch (error) {
      this.respond(error, res, 'read declaration detail');
    }
  }

  /** POST /bulk — sua hang loat; la POST ghi du lieu nen khach chi-xem khong bao gio duoc qua (401). */
  async applyBulk(req: Request, res: Response): Promise<void> {
    try {
      const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
      if (!account) {
        throw new DeclarationsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để chỉnh sửa tờ khai.');
      }
      const actor = {
        username: account.username,
        role: account.role,
        name: account.name,
        permissions: account.permissions,
        memberId: account.memberId,
        memberName: account.memberName,
        teamId: account.teamId,
        teamName: account.teamName,
      };
      const result = await this.service.applyBulk(actor, req.body as Record<string, unknown>);
      res.json(result);
    } catch (error) {
      this.respond(error, res, 'bulk update declarations');
    }
  }

  private respond(error: unknown, res: Response, context: string): void {
    if (error instanceof DeclarationsHttpError) {
      res.status(error.statusCode).json({ ok: false, error: { code: error.code, message: error.message } });
      return;
    }
    this.handleError(error, res, context);
  }

  /** Doc duoc khi co phien dang nhap, hoac khach chi-xem khi che do public viewer dang bat. */
  private async requireReader(req: Request) {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account && !isPublicViewerRequest(req)) {
      throw new DeclarationsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để tra cứu tờ khai.');
    }
    return account;
  }
}

/** Gan route trang vao router module to khai; goi truoc cac route co tham so id. */
export function registerDeclarationPageRoutes(
  router: Router,
  deps: { service: DeclarationPageService; authStore?: AuthStore },
): void {
  const controller = new DeclarationPageController(deps.service, deps.authStore);
  router.get('/page', allowPublicViewer, (req, res) => void controller.readPage(req, res));
  router.get('/detail', allowPublicViewer, (req, res) => void controller.readDetail(req, res));
  router.post('/bulk', (req, res) => void controller.applyBulk(req, res));
}
