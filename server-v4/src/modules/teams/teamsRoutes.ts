import express, { type Router } from 'express';
import { z } from 'zod';

import type { DomainModule } from '../../app/domain-module.js';
import { validateBody } from '../../middleware/validateBody.js';
import type { AuthStore } from '../auth/authStore.js';
import { allowPublicViewer } from '../auth/publicViewer.js';
import type { TeamRosterAsyncReader } from './teamRosterAsyncReader.js';
import { TeamsController } from './TeamsController.js';
import { TeamsRepository } from './TeamsRepository.js';
import { createNoopTeamsStore } from './noopTeamsStore.js';
import { TeamsService } from './teamsService.js';
import type { TeamsStore } from './teamsStore.js';

const replaceRosterBodySchema = z.union([
  z
    .object({
      version: z.unknown().optional(),
      teams: z.array(z.unknown()).optional(),
    })
    .passthrough(),
  z.array(z.unknown()),
]);

export function buildTeamsRouter(
  domainModule: DomainModule,
  reader: TeamRosterAsyncReader,
  store: TeamsStore = createNoopTeamsStore(),
  authStore?: AuthStore,
): Router {
  const router = express.Router();
  const repository = new TeamsRepository(reader);
  const service = new TeamsService(repository, store, authStore);
  const controller = new TeamsController(service, authStore);

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  // Design 5.4: hai route đọc mở cho khách chỉ-xem (service quyết định 401 khi cờ tắt).
  router.get('/overview', allowPublicViewer, (req, res) => void controller.getOverview(req, res));
  router.get('/history', allowPublicViewer, (req, res) => void controller.getHistory(req, res));
  router.post('/move-preview', (req, res) => void controller.postMovePreview(req, res));
  router.post('/date-change-preview', (req, res) => void controller.postDateChangePreview(req, res));
  router.post('/commands', (req, res) => void controller.postCommands(req, res));

  router.get('/', (req, res) => controller.list(req, res));
  router.put('/', validateBody(replaceRosterBodySchema), (req, res) => controller.replace(req, res));

  return router;
}
