import express, { type Request, type Response, type Router } from 'express';

import type { DomainModule } from '../../app/domain-module.js';
import type { ReportingProjectionPersistence } from '../../persistence/reportingProjectionPersistence.js';
import type { AuthStore } from '../auth/authStore.js';
import { allowPublicViewer } from '../auth/publicViewer.js';
import { ReportingController } from './ReportingController.js';
import { ReportingRepository, type ReportingRepositoryReaders } from './ReportingRepository.js';
import { ReportingService, type ReportingServiceOptions } from './reportingService.js';
import type { ReportDeliveryRuntime } from '../report-delivery/reportDeliveryRuntime.js';

export type ReportingRouterReaders = ReportingRepositoryReaders;

export type ReportingRuntime = {
  exportReport?: (req: Request, res: Response) => Promise<void> | void;
  listExportAudit?: (req: Request, res: Response) => Promise<void> | void;
  exportAdminAudit?: (req: Request, res: Response) => Promise<void> | void;
};

export function buildReportingRouter(
  domainModule: DomainModule,
  projections: ReportingProjectionPersistence,
  readers: ReportingRouterReaders,
  runtime?: ReportingRuntime,
  authStore?: AuthStore,
  serviceOptions: ReportingServiceOptions = {},
  // Trợ lý AI (spec ai-assistant T3) đọc số qua CHÍNH dịch vụ này để dùng chung cache báo cáo.
  serviceOut?: { current?: ReportingService },
  delivery?: ReportDeliveryRuntime,
): Router {
  const router = express.Router();
  const repository = new ReportingRepository(projections, readers);
  const service = new ReportingService(repository, serviceOptions);
  if (serviceOut) serviceOut.current = service;
  const controller = new ReportingController(service, authStore, delivery);

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  router.get('/view', allowPublicViewer, (req, res) => void controller.getView(req, res));
  router.get('/detail', allowPublicViewer, (req, res) => void controller.getDetail(req, res));
  router.get('/observability', (req, res) => void controller.getObservability(req, res));
  router.get('/aggregates/monthly', allowPublicViewer, (req, res) => void controller.getMonthlyAggregates(req, res));
  router.post('/exports', async (req, res) => {
    const handler = runtime?.exportReport;
    if (typeof handler !== 'function') {
      res.status(503).json({ ok: false, error: 'Report export runtime chưa sẵn sàng.' });
      return;
    }
    await handler(req, res);
  });
  router.get('/exports/audit', async (req, res) => {
    const handler = runtime?.listExportAudit;
    if (typeof handler !== 'function') {
      res.status(503).json({ ok: false, error: 'Report export audit runtime chưa sẵn sàng.' });
      return;
    }
    await handler(req, res);
  });
  router.get('/audit/export', async (req, res) => {
    const handler = runtime?.exportAdminAudit;
    if (typeof handler !== 'function') {
      res.status(503).json({ ok: false, error: 'Admin audit export runtime chưa sẵn sàng.' });
      return;
    }
    await handler(req, res);
  });
  router.get('/schedules', (req, res) => void controller.listSchedules(req, res));
  router.post('/schedules', (req, res) => void controller.saveSchedule(req, res));
  router.delete('/schedules/:id', (req, res) => void controller.deleteSchedule(req, res));
  router.get('/delivery-runs', (req, res) => void controller.listDeliveryRuns(req, res));
  router.post('/schedules/:id/test-send', (req, res) => void controller.testSendSchedule(req, res));
  router.get('/sender-accounts', (req, res) => void controller.listSenderAccounts(req, res));
  router.post('/sender-accounts', (req, res) => void controller.createSenderAccount(req, res));
  router.patch('/sender-accounts/:id', (req, res) => void controller.updateSenderAccount(req, res));
  router.post('/sender-accounts/:id/verify', (req, res) => void controller.verifySenderAccount(req, res));
  router.post('/sender-accounts/:id/default', (req, res) => void controller.setDefaultSenderAccount(req, res));

  return router;
}
