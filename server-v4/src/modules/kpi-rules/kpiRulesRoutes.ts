import express, { type Request, type Response, type Router } from 'express';
import { z } from 'zod';

import type { DomainModule } from '../../app/domain-module.js';
import { validateBody } from '../../middleware/validateBody.js';
import type { AuthStore } from '../auth/authStore.js';
import { allowPublicViewer } from '../auth/publicViewer.js';
import { KpiRulesController } from './KpiRulesController.js';
import { KpiRulesRepository } from './KpiRulesRepository.js';
import type { KpiRulesAsyncReader } from './kpiRulesAsyncReader.js';
import { createNoopKpiRulesStore } from './noopKpiRulesStore.js';
import { KpiRulesService, type KpiRulesLicenseReconcileDeps } from './kpiRulesService.js';
import type { KpiRulesStore } from './kpiRulesStore.js';
import type { DeclarationAsyncReader } from '../declarations/declarationAsyncReader.js';
import { DeclarationsRepository } from '../declarations/DeclarationsRepository.js';
import type { RuleEditorCatalogSource } from './postgresRuleEditorCatalog.js';
import { simulateRuleImpact, type RuleImpactSimulateInput } from './ruleImpactSimulateService.js';
import { simulateRuleTimelineImpact, type RuleTimelineImpactInput } from './ruleTimelineImpactService.js';
import { listUnknownTypeCodes, type TypeCodeCountsSource } from './unknownTypeCodesService.js';

export type KpiRulesRuntime = {
  getRulesHistory?: (req: Request, res: Response) => Promise<void> | void;
};

const createRuleSetRouteSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().trim().optional(),
  applyFrom: z.string().trim().optional(),
  groups: z.record(z.string(), z.object({}).passthrough()).optional(),
  license: z.object({}).passthrough().optional(),
  bonuses: z.object({}).passthrough().optional(),
});

export function buildKpiRulesRouter(
  domainModule: DomainModule,
  reader: KpiRulesAsyncReader,
  store?: KpiRulesStore,
  authStore?: AuthStore,
  runtime?: KpiRulesRuntime,
  licenseReconcile?: KpiRulesLicenseReconcileDeps,
  typeCodeCounts?: TypeCodeCountsSource,
  ruleEditorCatalog?: RuleEditorCatalogSource,
  declarationsReader?: DeclarationAsyncReader,
  teams?: Pick<import('../teams/teamRosterAsyncReader.js').TeamRosterAsyncReader,'readTeamRoster'>,
): Router {
  const router = express.Router();
  const repository = new KpiRulesRepository(reader);
  const declarationsRepository = declarationsReader ? new DeclarationsRepository(declarationsReader) : null;
  const service = new KpiRulesService(repository, store ?? createNoopKpiRulesStore(), licenseReconcile?.afterActiveRuleChange, undefined, licenseReconcile?.previewDraftRuleSet);
  const controller = new KpiRulesController(
    service,
    authStore,
    licenseReconcile,
    () => listUnknownTypeCodes(reader, typeCodeCounts),
    ruleEditorCatalog,
    declarationsRepository && repository
      ? {
          impact: async (input: RuleImpactSimulateInput) =>
            simulateRuleImpact(declarationsRepository, repository, input, await teams?.readTeamRoster()),
          timeline: async (input: RuleTimelineImpactInput) =>
            simulateRuleTimelineImpact(declarationsRepository, repository, input, await teams?.readTeamRoster()),
        }
      : undefined,
  );

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  // Lịch sử phiên bản: ưu tiên runtime được tiêm vào; không có thì đọc từ store. Không có store: 503 như cũ.
  router.get('/history', allowPublicViewer, async (req, res) => {
    const handler = runtime?.getRulesHistory;
    if (typeof handler === 'function') {
      await handler(req, res);
      return;
    }
    if (!store) {
      res.status(503).json({ ok: false, error: 'Rules history runtime chưa sẵn sàng.' });
      return;
    }
    await controller.history(req, res);
  });

  // Các đường cố định khai báo trước `/:ruleSetId/...`.
  router.post('/sets', (req, res) => void controller.createSet(req, res));
  // design 5.3: xem trước đối chiếu theo bản nháp; đăng ký trước PUT /sets/:ruleId.
  router.post('/sets/:ruleId/reconcile-preview', (req, res) => void controller.reconcilePreview(req, res));
  router.put('/sets/:ruleId', (req, res) => void controller.saveSet(req, res));
  router.delete('/sets/:ruleId', (req, res) => void controller.deleteSet(req, res));
  router.post('/collection/restore', (req, res) => void controller.restoreCollection(req, res));

  router.get('/unknown-type-codes', (req, res) => void controller.listUnknownTypeCodes(req, res));
  router.get('/editor-catalog', allowPublicViewer, (req, res) => void controller.editorCatalog(req, res));
  router.get('/test-declarations', allowPublicViewer, (req, res) => void controller.testDeclarations(req, res));
  router.post('/rule-impact-simulate', (req, res) => void controller.ruleImpactSimulate(req, res));
  router.post('/rule-timeline-impact', (req, res) => void controller.ruleTimelineImpact(req, res));
  router.get('/', (req, res) => void controller.list(req, res));
  router.post('/', validateBody(createRuleSetRouteSchema), (req, res) => void controller.create(req, res));
  router.post('/:ruleSetId/activate', (req, res) => void controller.activate(req, res));

  return router;
}
