import express, { type Router } from 'express';

import type { DomainModule } from '../../app/domain-module.js';
import type { AuthStore } from '../auth/authStore.js';
import type { MstAssignmentAsyncReader } from './mstAssignmentAsyncReader.js';
import { MstAssignmentsController } from './MstAssignmentsController.js';
import { MstAssignmentsRepository } from './MstAssignmentsRepository.js';
import { MstAssignmentsService } from './mstAssignmentsService.js';
import { createUnsupportedMstAssignmentsStore, type MstAssignmentsStore } from './mstAssignmentsStore.js';

export function buildMstAssignmentsRouter(
  domainModule: DomainModule,
  reader: MstAssignmentAsyncReader,
  store?: MstAssignmentsStore,
  authStore?: AuthStore,
): Router {
  const router = express.Router();
  const repository = new MstAssignmentsRepository(reader);
  // Không có store ghi (chế độ lưu dự phòng, test cũ): lệnh ghi trả 501 thay vì báo thành công giả.
  const service = new MstAssignmentsService(repository, store ?? createUnsupportedMstAssignmentsStore(), reader);
  const controller = new MstAssignmentsController(service, authStore);

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  router.get('/', (req, res) => controller.list(req, res));
  router.get('/resolve', (req, res) => controller.resolve(req, res));
  router.get('/history', (req, res) => void controller.listHistory(req, res));
  router.post('/batch', (req, res) => void controller.applyChanges(req, res));
  router.post('/company-sync', (req, res) => void controller.syncCompanyNames(req, res));

  return router;
}
