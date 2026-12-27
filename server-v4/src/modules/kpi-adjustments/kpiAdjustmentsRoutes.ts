import express, { type Router } from 'express';

import type { DomainModule } from '../../app/domain-module.js';
import type { AuthStore } from '../auth/authStore.js';
import { allowPublicViewer } from '../auth/publicViewer.js';
import type { AdjustmentAsyncReader } from './adjustmentAsyncReader.js';
import { KpiAdjustmentsController } from './KpiAdjustmentsController.js';
import { KpiAdjustmentsRepository } from './KpiAdjustmentsRepository.js';
import { createNoopKpiAdjustmentsStore } from './noopKpiAdjustmentsStore.js';
import { KpiAdjustmentsService } from './kpiAdjustmentsService.js';
import type { KpiAdjustmentsStore } from './kpiAdjustmentsStore.js';

export function buildKpiAdjustmentsRouter(
  domainModule: DomainModule,
  reader: AdjustmentAsyncReader,
  store?: KpiAdjustmentsStore,
  authStore?: AuthStore,
  slipReaders?: {
    teamsReader: { readTeamRoster(): Promise<unknown> };
    declarationsReader: { readDeclarationRows(): Promise<unknown[]> };
    kpiRulesReader?: { readRuleCollection(): Promise<unknown> };
  },
): Router {
  const router = express.Router();
  const repository = new KpiAdjustmentsRepository(reader);
  const readers = {
    readRoster: async () => (slipReaders ? slipReaders.teamsReader.readTeamRoster() : null),
    readDeclarations: async () => (slipReaders ? slipReaders.declarationsReader.readDeclarationRows() : []),
    readKpiRuleCollection: async () => (
      slipReaders?.kpiRulesReader ? slipReaders.kpiRulesReader.readRuleCollection() : null
    ),
  };
  const service = new KpiAdjustmentsService(repository, store ?? createNoopKpiAdjustmentsStore(), readers);
  const controller = new KpiAdjustmentsController(service, authStore);

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  router.get('/settings', (req, res) => void controller.readSettings(req, res));
  router.put('/settings', (req, res) => void controller.updateSettings(req, res));
  router.get('/customers', (req, res) => void controller.readCustomers(req, res));
  router.post('/customers', (req, res) => void controller.addCustomer(req, res));
  // Đường cố định đăng ký trước /:adjustmentId (design 4.1, 4.2, 4.3).
  router.get('/catalog', allowPublicViewer, (req, res) => void controller.readCatalog(req, res));
  router.put('/catalog', (req, res) => void controller.saveCatalog(req, res));
  router.get('/catalog/versions', allowPublicViewer, (req, res) => void controller.listCatalogVersions(req, res));
  router.get('/catalog/versions/:version', allowPublicViewer, (req, res) => void controller.readCatalogVersion(req, res));
  router.post('/catalog/versions/:version/restore', (req, res) => void controller.restoreCatalogVersion(req, res));
  router.get('/page', allowPublicViewer, (req, res) => void controller.readPage(req, res));
  router.get('/inbox', (req, res) => void controller.readInbox(req, res));
  router.get('/declaration-lookup', (req, res) => void controller.lookupDeclarations(req, res));
  router.post('/grades', (req, res) => void controller.saveGrades(req, res));
  router.post('/import/preview', (req, res) => void controller.previewImport(req, res));
  router.post('/import/commit', (req, res) => void controller.commitImport(req, res));
  router.get('/', allowPublicViewer, (req, res) => void controller.list(req, res));
  router.post('/', (req, res) => void controller.create(req, res));
  router.patch('/:adjustmentId', (req, res) => void controller.update(req, res));
  router.post('/:adjustmentId/status', (req, res) => void controller.changeStatus(req, res));
  router.delete('/:adjustmentId', (req, res) => void controller.deleteAdjustment(req, res));

  return router;
}
