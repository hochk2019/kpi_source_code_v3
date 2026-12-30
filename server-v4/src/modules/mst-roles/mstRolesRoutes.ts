import express, { type Request, type Response } from 'express';
import type { PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import type { AuthStore } from '../auth/authStore.js';
import type { AuthAccountRecord } from '../auth/authTypes.js';
import { MstCommercialRoles, MstRoleError } from './mstCommercialRoles.js';
import { createPostgresMstRoleStore } from './postgresMstRoleStore.js';
import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { readPartnerLinks, reviewPartnerLinks, savePartnerNames } from './partnerLinks.js';
import { readAgencyVolumes, readPartnerInsights } from './partnerInsights.js';
import { confirmPayers, listPendingPayers, previewPayers } from './declarationPayers.js';
import { applyAgencyEdit, listManualAgencies, previewAgencyEdit } from './manualAgencyEdits.js';
import type { LicenseReconcileRules } from '../declarations/licenseReconcileService.js';
import type { TeamRosterAsyncReader } from '../teams/teamRosterAsyncReader.js';

export function buildMstRolesRouter(
  pool: PgTransactionPool | null | undefined, authStore: AuthStore, rules?: LicenseReconcileRules,
  teams?: Pick<TeamRosterAsyncReader, 'readTeamRoster'>,
) {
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

  if (pool) {
    router.get('/partner-links', handle(async (_service, actor) => {
      const [links, volumes] = await Promise.all([readPartnerLinks(pool),readAgencyVolumes(pool)]);
      return { counts: links.clients.reduce<Record<string,number>>((counts, row) => {
        for (const code of row.agencyTaxCodes) counts[code] = (counts[code] ?? 0) + 1;
        return counts;
      }, {}), volumes, conflicts: links.conflicts, canManage: !!(actor.permissions.mstEdit || actor.permissions.accountManage) };
    }));
    router.post('/:mst/review-links', handle((_service, actor, req) =>
      reviewPartnerLinks(pool, actor, String(req.params.mst), req.body)));
    router.put('/:mst/names', handle(async (service, actor, req) => {
      const mst = String(req.params.mst);
      await savePartnerNames(pool, actor, mst, req.body);
      return service.read(mst, actor);
    }));
    router.get('/:mst/insights', handle((_service, actor, req) =>
      readPartnerInsights(pool, actor.permissions, String(req.params.mst), rules)));
  }
  if (pool && rules) {
    router.get('/pending-payers', handle((_service, actor, req) => listPendingPayers(pool, actor, req.query)));
    router.post('/preview-payers', handle((_service, actor, req) => previewPayers(pool, actor, req.body, rules)));
    router.post('/confirm-payers', handle((_service, actor, req) => confirmPayers(pool, actor, req.body, rules)));
  }
  if (pool && rules && teams) {
    const context = { rules, teams };
    router.get('/agency-edits/catalog', handle((_service, actor) => listManualAgencies(pool, actor)));
    router.post('/agency-edits/preview', handle((_service, actor, req) => previewAgencyEdit(pool, actor, req.body, context)));
    router.post('/agency-edits/apply', handle((_service, actor, req) => applyAgencyEdit(pool, actor, req.body, context)));
  }
  router.post('/partners', handle((service, actor, req) => service.createPartner(actor, req.body)));
  router.get('/:mst/payer', handle((service, _actor, req) =>
    service.suggestion(String(req.params.mst), typeof req.query.date === 'string' ? req.query.date : '')));
  router.get('/:mst/clients', handle(async (service, _actor, req) => {
    const mst = String(req.params.mst);
    const date = typeof req.query.date === 'string' ? req.query.date : '';
    if (!pool || date !== vietnamYmd(new Date())) return service.clientsOn(mst, date);
    const { clients } = await readPartnerLinks(pool,true);
    return { items: clients.filter(row => row.agencyTaxCodes.includes(mst)), includesLegacy: true };
  }));
  router.get('/:mst/agencies', handle((service, _actor, req) =>
    service.agenciesOn(typeof req.query.date === 'string' ? req.query.date : '')));
  const canReview = (actor: AuthAccountRecord) => !!rules && !!(actor.permissions.importEdit || actor.permissions.accountManage);
  router.get('/:mst', handle(async (service, actor, req) => ({
    ...await service.read(String(req.params.mst), actor), canReviewPayers: canReview(actor),
  })));
  router.put('/:mst', handle(async (service, actor, req) => ({
    ...await service.save(String(req.params.mst), actor, req.body), canReviewPayers: canReview(actor),
  })));
  return router;
}
