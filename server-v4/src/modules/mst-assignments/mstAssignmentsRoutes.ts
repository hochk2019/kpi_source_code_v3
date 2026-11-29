import express, { type Router } from 'express';

import type { DomainModule } from '../../app/domain-module.js';
import type { AuthStore } from '../auth/authStore.js';
import { allowPublicViewer } from '../auth/publicViewer.js';
import type { TeamRosterAsyncReader } from '../teams/teamRosterAsyncReader.js';
import type { MstAssignmentAsyncReader } from './mstAssignmentAsyncReader.js';
import { MstAssignmentsController } from './MstAssignmentsController.js';
import { MstAssignmentsRepository } from './MstAssignmentsRepository.js';
import { MstAssignmentsService, type MstPeriodsOverviewReader, type MstReapplyStore } from './mstAssignmentsService.js';
import { createUnsupportedMstAssignmentsStore, type MstAssignmentsStore } from './mstAssignmentsStore.js';

export function buildMstAssignmentsRouter(
  domainModule: DomainModule,
  reader: MstAssignmentAsyncReader,
  store?: MstAssignmentsStore,
  authStore?: AuthStore,
  periodsReader?: MstPeriodsOverviewReader,
  teamsReader?: Pick<TeamRosterAsyncReader, 'readTeamRoster'>,
  reapplyStore?: MstReapplyStore,
): Router {
  const router = express.Router();
  const repository = new MstAssignmentsRepository(reader);
  // Không có store ghi (chế độ lưu dự phòng, test cũ): lệnh ghi trả 501 thay vì báo thành công giả.
  const service = new MstAssignmentsService(repository, store ?? createUnsupportedMstAssignmentsStore(), reader, { periodsReader, teamsReader, reapplyStore });
  const controller = new MstAssignmentsController(service, authStore);

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  // Design 4: đọc được bằng phiên đăng nhập hoặc khách chỉ-xem (service quyết định 401).
  router.get('/overview', allowPublicViewer, (req, res) => void controller.getOverview(req, res));
  router.get('/detail', allowPublicViewer, (req, res) => void controller.getDetail(req, res));
  router.get('/', (req, res) => controller.list(req, res));
  router.get('/resolve', (req, res) => controller.resolve(req, res));
  router.get('/history', (req, res) => void controller.listHistory(req, res));
  router.post('/batch', (req, res) => void controller.applyChanges(req, res));
  router.post('/company-sync', (req, res) => void controller.syncCompanyNames(req, res));
  router.post('/discover', (req, res) => void controller.discover(req, res));
  // Re-apply (design 4.7): preview là thao tác đọc nên ai đọc được module cũng xem trước được;
  // apply là thao tác ghi nên service bắt quyền quản lý như các route ghi khác.
  router.post('/reapply/preview', allowPublicViewer, (req, res) => void controller.previewReapply(req, res));
  router.post('/reapply', (req, res) => void controller.applyReapply(req, res));

  return router;
}
