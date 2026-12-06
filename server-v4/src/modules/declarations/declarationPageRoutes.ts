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
      if (error instanceof DeclarationsHttpError) {
        res.status(error.statusCode).json({ ok: false, error: { code: error.code, message: error.message } });
        return;
      }
      this.handleError(error, res, 'read declarations page');
    }
  }

  /** Doc duoc khi co phien dang nhap, hoac khach chi-xem khi che do public viewer dang bat. */
  private async requireReader(req: Request): Promise<void> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account && !isPublicViewerRequest(req)) {
      throw new DeclarationsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để tra cứu tờ khai.');
    }
  }
}

/** Gan route trang vao router module to khai; goi truoc cac route co tham so id. */
export function registerDeclarationPageRoutes(
  router: Router,
  deps: { service: DeclarationPageService; authStore?: AuthStore },
): void {
  const controller = new DeclarationPageController(deps.service, deps.authStore);
  router.get('/page', allowPublicViewer, (req, res) => void controller.readPage(req, res));
}
