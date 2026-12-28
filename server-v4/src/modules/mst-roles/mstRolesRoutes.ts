import express, { type Request, type Response } from 'express';
import type { PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import type { AuthStore } from '../auth/authStore.js';
import type { AuthAccountRecord } from '../auth/authTypes.js';
import { MstCommercialRoles, MstRoleError } from './mstCommercialRoles.js';
import { createPostgresMstRoleStore } from './postgresMstRoleStore.js';
import { confirmPayers, listPendingPayers } from './declarationPayers.js';
import type { LicenseReconcileRules } from '../declarations/licenseReconcileService.js';

export function buildMstRolesRouter(pool: PgTransactionPool | null | undefined, authStore: AuthStore, rules?: LicenseReconcileRules) {
  const router = express.Router();
  const roles = pool ? new MstCommercialRoles(createPostgresMstRoleStore(pool)) : null;

  const handle = (run: (service: MstCommercialRoles, actor: AuthAccountRecord, req: Request) => Promise<unknown>) =>
    async (req: Request, res: Response) => {
      try {
        const actor = await readSessionAccount(authStore, readSessionTokenFromRequest(req));
        if (!actor) throw new MstRoleError(401, 'unauthenticated', 'Đăng nhập để xem vai trò MST.');
        if (!roles) throw new MstRoleError(501, 'not_supported', 'Vai trò MST theo giai đoạn cần máy chủ PostgreSQL.');
        res.json({ ok: true, data: await run(roles, actor, req) });
      } catch (error) {
        if (error instanceof MstRoleError) {
          res.status(error.status).json({ ok: false, error: { code: error.code, message: error.message } });
          return;
        }
        console.error('mst roles route failed', error);
        res.status(500).json({ ok: false, error: { code: 'internal_error', message: 'Không xử lý được vai trò MST.' } });
      }
    };

  if (pool && rules) {
    router.get('/pending-payers', handle((_service, actor, req) => listPendingPayers(pool, actor, req.query)));
    router.post('/confirm-payers', handle((_service, actor, req) => confirmPayers(pool, actor, req.body, rules)));
  }
  router.post('/partners', handle((service, actor, req) => service.createPartner(actor, req.body)));
  router.get('/:mst/payer', handle((service, _actor, req) =>
    service.suggestion(String(req.params.mst), typeof req.query.date === 'string' ? req.query.date : '')));
  router.get('/:mst/clients', handle((service, _actor, req) =>
    service.clientsOn(String(req.params.mst), typeof req.query.date === 'string' ? req.query.date : '')));
  router.get('/:mst/agencies', handle((service, _actor, req) =>
    service.agenciesOn(typeof req.query.date === 'string' ? req.query.date : '')));
  router.get('/:mst', handle((service, actor, req) => service.read(String(req.params.mst), actor)));
  router.put('/:mst', handle((service, actor, req) => service.save(String(req.params.mst), actor, req.body)));
  return router;
}
