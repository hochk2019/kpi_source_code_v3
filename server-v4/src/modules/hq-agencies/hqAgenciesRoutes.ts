import express, { type Router } from 'express';

import type { DomainModule } from '../../app/domain-module.js';
import type { AuthStore } from '../auth/authStore.js';
import type { AgencyCatalogStore } from './agencyCatalogStore.js';
import { AgencyCatalogController } from './AgencyCatalogController.js';
import { AgencyCatalogService } from './agencyCatalogService.js';
import type { HqAgenciesAsyncReader } from './hqAgenciesAsyncReader.js';
import { HqAgenciesController } from './HqAgenciesController.js';
import { HqAgenciesRepository } from './HqAgenciesRepository.js';
import { HqAgenciesService } from './hqAgenciesService.js';
import { createNoopHqAgenciesStore } from './noopHqAgenciesStore.js';
import type { HqAgenciesStore } from './hqAgenciesStore.js';

export function buildHqAgenciesRouter(
  domainModule: DomainModule,
  reader: HqAgenciesAsyncReader,
  store?: HqAgenciesStore,
  authStore?: AuthStore,
  agencyCatalogStore?: AgencyCatalogStore,
): Router {
  const router = express.Router();
  const repository = new HqAgenciesRepository(reader);
  const service = new HqAgenciesService(repository, store ?? createNoopHqAgenciesStore(), agencyCatalogStore);
  const controller = new HqAgenciesController(service, authStore);
  const agencyCatalogService = new AgencyCatalogService(agencyCatalogStore);
  const agencyCatalogController = new AgencyCatalogController(agencyCatalogService, authStore);

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  router.get('/catalog', (req, res) => void agencyCatalogController.listItems(req, res));
  router.get('/catalog/overview', (req, res) => void agencyCatalogController.overview(req, res));
  router.post('/catalog/seed-in-use', (req, res) => void agencyCatalogController.seedInUse(req, res));
  router.post('/catalog', (req, res) => void agencyCatalogController.createItem(req, res));
  router.put('/catalog/:id', (req, res) => void agencyCatalogController.updateItem(req, res));
  router.delete('/catalog/:id', (req, res) => void agencyCatalogController.deleteItem(req, res));
  router.get('/history', (req, res) => void controller.listHistory(req, res));
  router.get('/', (req, res) => void controller.listBindings(req, res));
  router.post('/', (req, res) => void controller.upsertBinding(req, res));
  router.delete('/:taxCode', (req, res) => void controller.deleteBinding(req, res));

  return router;
}
