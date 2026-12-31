import express, { type Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';

import type { DomainModule } from '../../app/domain-module.js';
import { validateBody } from '../../middleware/validateBody.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { allowPublicViewer } from '../auth/publicViewer.js';
import { DeclarationsController } from './declarationsController.js';
import { DeclarationsAlertsService } from './declarationsAlertsService.js';
import { DeclarationsCoMonitoringService } from './declarationsCoMonitoringService.js';
import { EcusCoCodeCatalogCache, EcusCoCodeCatalogService } from './ecusCoCodeCatalogService.js';
import {
  createDefaultEcusSqlHealthCheck,
  DeclarationsEcusSyncService,
  type EcusSqlHealthCheck,
} from './declarationsEcusSyncService.js';
import {
  DeclarationsFileImportService,
  fileImportCommitBodySchema,
  fileImportPreviewBodySchema,
} from './declarationsFileImportService.js';
import { DeclarationsImportService } from './declarationsImportService.js';
import { createEcusOperatorsService, readMachinesRoster } from '../ecus-operators/ecusOperatorsService.js';
import { createPostgresEcusOperatorsStore } from '../ecus-operators/postgresEcusOperatorsStore.js';
import { applyAutomaticReview } from '../ecus-operators/operatorReviewService.js';
import { DeclarationsImportJobService } from './declarationsImportJobService.js';
import { DeclarationsImportJobsController } from './declarationsImportJobsController.js';
import { DeclarationsLifecycleController } from './declarationsLifecycleController.js';
import { DeclarationsLifecycleService } from './declarationsLifecycleService.js';
import { DeclarationsRepository } from './DeclarationsRepository.js';
import type { DeclarationAsyncReader } from './declarationAsyncReader.js';
import { DeclarationsService } from './declarationsService.js';
import type { DeclarationsStore } from './declarationsStore.js';
import type { DeclarationsImportJobStore } from './declarationsImportJobStore.js';
import type { SyncActivityLogStore } from './ecusSyncActivityLog.js';
import { createImportAssigneeLookup } from './importAssigneeLookup.js';
import { createImportLicenseRules } from './importLicenseRules.js';
import { createDeclarationPageService, createTeamResolverLoader, type SlipRef } from './declarationPageService.js';
import { registerDeclarationPageRoutes } from './declarationPageRoutes.js';
import { createPostgresDeclarationPageStore } from './postgresDeclarationPageStore.js';
import { PostgresEcusAutoSyncStore } from './postgresEcusAutoSyncStore.js';
import { EcusAutoSyncService } from './ecusAutoSyncService.js';
import { registerEcusAutoSyncRoutes } from './ecusAutoSyncRoutes.js';
import { registerLicenseReconcileRoutes } from './licenseReconcileRoutes.js';
import { LicenseReconcileService, type LicenseReconcileStore } from './licenseReconcileService.js';
import type { KpiRulesAsyncReader } from '../kpi-rules/kpiRulesAsyncReader.js';
import type { MstAssignmentAsyncReader } from '../mst-assignments/mstAssignmentAsyncReader.js';
import type { MstAssignmentsStore } from '../mst-assignments/mstAssignmentsStore.js';
import type { TeamRosterAsyncReader } from '../teams/teamRosterAsyncReader.js';
import {
  createDefaultCoDiscrepancyRunner,
  type CoDiscrepancyRunner,
} from './ecusCoDiscrepancyRunner.js';
import {
  createNoopDeclarationLifecycleStore,
  type DeclarationLifecycleStore,
} from './declarationLifecycleStore.js';
import { createNoopDeclarationsStore } from './noopDeclarationsStore.js';

// ---------------------------------------------------------------------------
// Route-level Zod schemas for request body validation
// ---------------------------------------------------------------------------

const ecusRangeSchema = z
  .object({ from: z.string().trim().optional(), to: z.string().trim().optional() })
  .optional();

const ecusSyncConfigSchema = z.object({
  config: z.record(z.unknown()).optional().default({}),
  preservePassword: z.boolean().optional().default(false),
});

const ecusImportPreviewSchema = z.object({
  rawRows: z.array(z.unknown()).optional(),
  range: ecusRangeSchema,
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  limit: z.preprocess(
    (v) => (v === undefined || v === null || v === '' ? undefined : v),
    z.coerce.number().int().positive().max(5000).optional(),
  ),
  // Chỉ giới hạn số dòng TRẢ VỀ trong preview (khác `limit` = số dòng LẤY từ ECUS).
  rowsLimit: z.preprocess(
    (v) => (v === undefined || v === null || v === '' ? undefined : v),
    z.coerce.number().int().positive().max(5000).optional(),
  ),
  requestTimeout: z.preprocess(
    (v) => (v === undefined || v === null || v === '' ? undefined : v),
    z.coerce.number().int().min(10).max(600).optional(),
  ),
  includeTaxCodes: z.array(z.string().trim()).optional(),
  excludeTaxCodes: z.array(z.string().trim()).optional(),
});

const ecusImportCommitSchema = ecusImportPreviewSchema.extend({
  fetchedTotal: z.preprocess(
    (v) => (v === undefined || v === null || v === '' ? undefined : v),
    z.coerce.number().int().nonnegative().optional(),
  ),
  actor: z.string().trim().optional(),
  reason: z.string().trim().optional(),
  previewHash: z.string().trim().optional(),
  async: z.boolean().optional().default(false),
  restoreDeleted: z.boolean().optional(),
});

const alertConfigSchema = z.object({
  config: z.record(z.unknown()).optional().default({}),
});

const alertKeysSchema = z.object({
  keys: z.array(z.string().trim()).optional().default([]),
});

const declarationPatchSchema = z.object({
  nhan_vien: z.string().trim().optional(),
  staffName: z.string().trim().optional(),
  staff_name_snapshot: z.string().trim().optional(),
  team: z.string().trim().optional(),
  teamName: z.string().trim().optional(),
  team_name_snapshot: z.string().trim().optional(),
  agency: z.string().trim().optional(),
  dai_ly: z.string().trim().optional(),
  agencyText: z.string().trim().optional(),
  agency_text: z.string().trim().optional(),
  licenses: z.union([z.coerce.number().finite(), z.literal('')]).optional(),
  so_luong_gp: z.union([z.coerce.number().finite(), z.literal('')]).optional(),
  licenseManualCount: z.union([z.coerce.number().finite(), z.null()]).optional(),
  license_count: z.union([z.coerce.number().finite(), z.literal('')]).optional(),
  licenseCodes: z.array(z.string().trim()).optional(),
  license_codes: z.array(z.string().trim()).optional(),
  licenseSourceCodes: z.array(z.string().trim()).optional(),
  license_source_codes: z.array(z.string().trim()).optional(),
  licenseExcludedCodes: z.array(z.string().trim()).optional(),
  license_excluded_codes: z.array(z.string().trim()).optional(),
});

export function buildDeclarationsRouter(
  domainModule: DomainModule,
  reader: DeclarationAsyncReader,
  store: DeclarationsStore = createNoopDeclarationsStore(),
  authStore?: AuthStore,
  options: {
    ecusImportRunner?: CoDiscrepancyRunner;
    coDiscrepancyRunner?: CoDiscrepancyRunner;
    sqlHealthCheck?: EcusSqlHealthCheck;
    jobStore?: DeclarationsImportJobStore;
    lifecycleStore?: DeclarationLifecycleStore;
    activityLogStore?: SyncActivityLogStore;
    mstAssignmentsReader?: MstAssignmentAsyncReader;
    mstAssignmentsStore?: MstAssignmentsStore;
    teamsReader?: TeamRosterAsyncReader;
    licenseReconcileStore?: LicenseReconcileStore;
    kpiRulesReader?: KpiRulesAsyncReader;
    /** Pool PostgreSQL cho trang danh sach moi (design 3.3); khong co thi /page dung ban song sinh trong bo nho. Can ca connect cho khoa chay cua dong bo tu dong (design 6.4). */
    pool?: Pick<Pool, 'query' | 'connect'>;
    /** Cac phieu diem tham chieu so to khai cho trang chi tiet (design 4.1); vang mat thi slips = []. */
    slipsByDeclaration?: (numbers: string[]) => Promise<SlipRef[]>;
    /** Ngo ra cho build-v4-app: router gan service dong bo tu dong vao day luc build (design 6.5) — chi khi co pool PostgreSQL. */
    autoSyncServiceOut?: { current: EcusAutoSyncService | undefined };
  } = {},
): Router {
  const router = express.Router();
  const lifecycleStore = options.lifecycleStore ?? createNoopDeclarationLifecycleStore();
  // C1: bộ nạp quy tắc áp dụng — repository dùng để gắn licenseReconcileState lên dòng search (design 4.5);
  // không có reader (SQLite) thì dòng không mang trường trạng thái.
  const importLicenseRules = options.kpiRulesReader ? createImportLicenseRules(options.kpiRulesReader) : undefined;
  const repository = new DeclarationsRepository(reader, importLicenseRules);
  const service = new DeclarationsService(repository, store);
  const ecusFetchRunner =
    options.ecusImportRunner ??
    options.coDiscrepancyRunner ??
    createDefaultCoDiscrepancyRunner(reader, {
      loadConfig: () => store.readEcusSyncConfig(),
      loadCoCodes: () => store.readCoCodeConfig(),
    });
  // R2: bảng tra người phụ trách theo MST cho kế hoạch nhập; thiếu một trong hai reader thì không gán.
  const assignees =
    options.mstAssignmentsReader && options.teamsReader
      ? createImportAssigneeLookup(options.mstAssignmentsReader, options.teamsReader)
      : undefined;
  const mstAssignmentsStore = options.mstAssignmentsStore;
  const mstDiscovery = mstAssignmentsStore
    ? {
        register: async (items: Array<{ mst: string; company: string }>, actor: string, source: 'ecus' | 'file') => {
          const result = await mstAssignmentsStore.registerDiscoveredTaxCodes({
            items,
            actor,
            source,
            now: new Date().toISOString(),
          });
          return result.added.length;
        },
      }
    : undefined;
  // Đối chiếu giấy phép trên máy chủ chỉ có ở chế độ PostgreSQL (T5); thiếu store thì không nối vào nhập liệu.
  const licenseReconcileService =
    options.licenseReconcileStore && options.kpiRulesReader
      ? new LicenseReconcileService(options.licenseReconcileStore, createImportLicenseRules(options.kpiRulesReader), undefined, options.teamsReader)
      : undefined;
  // design 5.4: ghi nhan may truyen tu ECUS sau moi commit lay tu ECUS — chi che do PostgreSQL,
  // va chi khi runner that su co fetchOperators (runner gia trong test co the thieu).
  const operatorsRunner = (options.coDiscrepancyRunner ?? ecusFetchRunner) as Partial<CoDiscrepancyRunner>;
  const operatorsService =
    options.pool && typeof operatorsRunner.fetchOperators === 'function'
      ? createEcusOperatorsService({
          store: createPostgresEcusOperatorsStore({ pool: options.pool }),
          runner: operatorsRunner as CoDiscrepancyRunner,
          // C4 (T14): sau moi lan dong bo, to cua MST chia duoc ghi lai theo nguoi truyen.
          split: { readRoster: () => readMachinesRoster(options.teamsReader) },
          onReview: async keys => applyAutomaticReview(options.pool!, await readMachinesRoster(options.teamsReader), keys),
        })
      : undefined;
  const importService = new DeclarationsImportService(
    repository,
    store,
    ecusFetchRunner,
    assignees,
    mstDiscovery,
    importLicenseRules,
    licenseReconcileService,
    operatorsService,
  );
  const importJobService = new DeclarationsImportJobService(importService, options.jobStore, options.activityLogStore);
  // Dong bo ECUS tu dong (design 6.5): chi co khi pool PostgreSQL hien dien; runner ECUS that khong bao gio
  // bi goi tru khi lich bat trong cau hinh (mac dinh tat).
  const autoSyncService = options.pool
    ? new EcusAutoSyncService({
        pendingDeclarations: store.pendingDeclarations,
        store: new PostgresEcusAutoSyncStore(options.pool),
        jobService: importJobService,
        runner: ecusFetchRunner,
        readConfig: () => store.readEcusSyncConfig(),
        writeConfig: (config) => store.writeEcusSyncConfig(config, 'auto-sync'),
      })
    : undefined;
  if (options.autoSyncServiceOut) {
    options.autoSyncServiceOut.current = autoSyncService;
  }
  const fileImportService = new DeclarationsFileImportService(importService, store, importJobService, mstDiscovery, licenseReconcileService, importLicenseRules);
  const alertsService = new DeclarationsAlertsService(repository, store, importLicenseRules);
  const coCodeCatalogCache = new EcusCoCodeCatalogCache();
  const onSourceChanged = () => {
    importService.clearPreviewSnapshots();
    coCodeCatalogCache.clear();
  };
  const coMonitoringService = new DeclarationsCoMonitoringService(store, { onSourceChanged });
  const ecusSyncService = new DeclarationsEcusSyncService(
    store,
    options.sqlHealthCheck ?? createDefaultEcusSqlHealthCheck(),
    { onSourceChanged },
  );
  const controller = new DeclarationsController(
    service,
    importService,
    importJobService,
    alertsService,
    coMonitoringService,
    ecusSyncService,
    authStore,
    options.activityLogStore,
    fileImportService,
    new EcusCoCodeCatalogService(store, ecusFetchRunner, coCodeCatalogCache),
  );

  const importJobsController = new DeclarationsImportJobsController(importJobService, authStore);
  const lifecycleController = new DeclarationsLifecycleController(
    new DeclarationsLifecycleService(repository, lifecycleStore),
    authStore,
  );

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  router.get('/imports/ecus-config', (req, res) => void controller.readEcusConfig(req, res));
  router.put('/imports/ecus-config', validateBody(ecusSyncConfigSchema), (req, res) => void controller.updateEcusConfig(req, res));
  router.get('/imports/ecus-profiles', (req, res) => void controller.listEcusProfiles(req, res));
  router.post('/imports/ecus-profiles', (req, res) => void controller.createEcusProfile(req, res));
  router.put('/imports/ecus-profiles/:id', (req, res) => void controller.updateEcusProfile(req, res));
  router.delete('/imports/ecus-profiles/:id', (req, res) => void controller.deleteEcusProfile(req, res));
  router.post('/imports/ecus-profiles/:id/activate', (req, res) => void controller.activateEcusProfile(req, res));
  router.post('/imports/ecus-profiles/:id/test', (req, res) => void controller.testEcusProfile(req, res));
  router.get('/imports/ecus-status', (req, res) => void controller.readEcusStatus(req, res));
  router.post('/imports/ecus-preview', validateBody(ecusImportPreviewSchema), (req, res) => void controller.previewEcusImport(req, res));
  router.post('/imports/ecus-commit', validateBody(ecusImportCommitSchema), (req, res) => void controller.commitEcusImport(req, res));
  router.post('/imports/file-preview', validateBody(fileImportPreviewBodySchema), (req, res) =>
    void controller.previewFileImport(req, res),
  );
  router.post('/imports/file-commit', validateBody(fileImportCommitBodySchema), (req, res) =>
    void controller.commitFileImport(req, res),
  );
  router.get('/imports/jobs', (req, res) => void importJobsController.listImportJobs(req, res));
  router.get('/imports/pending', async (req, res) => {
    try {
      const account = await readSessionAccount(authStore, readSessionTokenFromRequest(req));
      if (!account?.permissions?.syncManage && !account?.permissions?.importUpload) {
        res.status(account ? 403 : 401).json({
          ok: false, error: {
            code: account ? 'forbidden' : 'auth_required',
            message: account ? 'Bạn không có quyền xem tờ khai chờ.' : 'Bạn cần đăng nhập để xem tờ khai chờ.',
          },
        });
        return;
      }
      const rows = await store.pendingDeclarations?.list() ?? [];
      res.json({ ok: true, rows: account.permissions.syncManage ? rows :
        rows.filter(row => row.source === 'file' && row.ownerUsername === account.username) });
    } catch {
      res.status(500).json({ ok: false, error: { code: 'internal_error', message: 'Chưa lấy được danh sách tờ khai chờ.' } });
    }
  });
  router.get('/imports/jobs/:jobId', (req, res) => void importJobsController.readImportJob(req, res));
  router.get('/imports/ecus-jobs/:jobId', (req, res) => void controller.readEcusImportJob(req, res));
  router.get('/imports/ecus-activity-log', (req, res) => void controller.readEcusSyncActivityLog(req, res));
  router.get('/imports/search', allowPublicViewer, (req, res) => void controller.searchImportDeclarations(req, res));
  router.get('/imports/deleted-declarations', allowPublicViewer, (req, res) =>
    void controller.listDeletedDeclarations(req, res),
  );
  router.post('/imports/delete', (req, res) => void lifecycleController.deleteDeclarations(req, res));
  router.post('/imports/restore', (req, res) => void lifecycleController.restoreDeclarations(req, res));
  router.post('/imports/duplicates/resolve', (req, res) => void lifecycleController.resolveDuplicates(req, res));
  router.get('/imports/duplicates/marks', allowPublicViewer, (req, res) => void lifecycleController.readDuplicateMarks(req, res));
  router.get('/imports/co-codes/catalog', (req, res) => void controller.readCoCodeCatalog(req, res));
  router.get('/imports/co-codes', (req, res) => void controller.readCoCodeConfig(req, res));
  router.put('/imports/co-codes', (req, res) => void controller.updateCoCodeConfig(req, res));
  router.get('/imports/alerts', allowPublicViewer, (req, res) => void controller.listImportAlerts(req, res));
  router.get('/imports/alerts/config', (req, res) => void controller.readImportAlertConfig(req, res));
  router.put('/imports/alerts/config', validateBody(alertConfigSchema), (req, res) => void controller.updateImportAlertConfig(req, res));
  router.post('/imports/alerts/review', validateBody(alertKeysSchema), (req, res) => void controller.markImportAlertsReviewed(req, res));
  router.post('/imports/alerts/unreview', validateBody(alertKeysSchema), (req, res) => void controller.unmarkImportAlertsReviewed(req, res));
  router.get('/', (req, res) => void controller.list(req, res));
  // Phải đứng trước các route có :declarationId để "reconcile" không bị đọc thành một id.
  registerLicenseReconcileRoutes(router, { service: licenseReconcileService, authStore });
  // Trang danh sach moi (design 3.3): cung phai dang ky truoc cac route co :declarationId.
  const declarationPageService = createDeclarationPageService({
    store: options.pool ? createPostgresDeclarationPageStore(options.pool) : undefined,
    readAllRows: () => repository.listDeclarations(),
    licenseRules: importLicenseRules,
    // Design 4.1/4.2: chi tiet va sua hang loat dung chung repository va service cua module.
    findByKey: (key) => repository.readDeclarationByIdentifier(key),
    listEvents: async (key) => (await service.listDeclarationEvents(key, { limit: 50 })).items,
    patchDeclaration: (actor, key, patch, patchOptions) => service.patchDeclaration(actor, key, patch, patchOptions),
    createTeamResolver: options.teamsReader ? createTeamResolverLoader(options.teamsReader) : undefined,
    slipsByDeclaration: options.slipsByDeclaration,
  });
  registerDeclarationPageRoutes(router, { service: declarationPageService, authStore });
  // Dong bo tu dong (design 6.6): dang ky truoc cac route co :declarationId de "sync" khong bi doc thanh id.
  registerEcusAutoSyncRoutes(router, { service: autoSyncService, authStore });
  router.get('/:declarationId/events', (req, res) => void controller.listEvents(req, res));
  router.patch('/:declarationId', validateBody(declarationPatchSchema), (req, res) => void controller.update(req, res));

  return router;
}

