import express, { type Express, type Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
// Vá pg một lần khi khởi động: đếm phiên bản dữ liệu sau mỗi lần ghi (perf-read-speedup design 5.1).
import '../persistence/pgWriteVersion.js';
import { createPgPool } from '../persistence/createPgPool.js';

import { slipOptionKeyOf } from '../../../packages/domain/src/slipPoints.js';
import { fullLabelForRow } from '../modules/kpi-adjustments/slipCatalogBridge.js';
import type { SlipRef } from '../modules/declarations/declarationPageService.js';

import { gzipJsonResponses } from './gzip-json-response.js';
import { apiVersionHeaders, notFoundHandler, errorFormatter } from '../middleware/apiContract.js';
import { resolveServerV4Config, type ServerV4ConfigInput } from '../config/server-v4-config.js';
import { buildAlertsRouter } from '../modules/alerts/alertsRoutes.js';
import { createAlertsRuntime, type AlertsRuntime } from '../modules/alerts/alertsRuntime.js';
import { buildAuthRouter } from '../modules/auth/authRoutes.js';
import { createSystemEventWriter, type SystemEventWriter } from '../modules/admin/systemEvents.js';
import { buildAdminRouter } from '../modules/admin/adminRoutes.js';
import { createResponseTimer, type ResponseTimer } from '../modules/admin/responseTimer.js';
import {
  createNightlyDataCheck,
  type NightlyDataCheckHandle,
} from '../modules/admin/dataCheck.js';
import { createBackupRunner } from '../modules/admin/backup/backupWriter.js';
import {
  createMaintenanceFlag,
  createMaintenanceWriteGuard,
  type MaintenanceFlag,
} from '../modules/admin/backup/maintenance.js';
import { createRestoreRunner } from '../modules/admin/backup/restoreRunner.js';
import {
  createBackupSchedule,
  type BackupScheduleHandle,
} from '../modules/admin/backup/backupSchedule.js';
import { readSyncStatusSnapshot } from '../modules/declarations/ecusAutoSyncStatus.js';
import { listUnknownTypeCodes } from '../modules/kpi-rules/unknownTypeCodesService.js';
import { isPublicViewerEnabled } from '../modules/auth/publicViewer.js';
import { createAccessTracker, type AccessTracker } from '../modules/admin/access/accessTracker.js';
import {
  createMachineBlockGuard,
  type MachineBlockGuard,
} from '../modules/admin/access/machineBlockGuard.js';
import { readClientNetwork } from '../http/clientNetwork.js';
import { buildSharedSyncRouter } from './shared-sync/sharedSyncRoutes.js';
import { buildDeclarationsRouter } from '../modules/declarations/declarationsRoutes.js';
import { createImportLicenseRules } from '../modules/declarations/importLicenseRules.js';
import { LicenseReconcileService } from '../modules/declarations/licenseReconcileService.js';
import type { KpiRuleSet } from '../modules/kpi-rules/kpiRuleDefaults.js';
import {
  buildFilterPresetsRouter,
  type FilterPresetsRuntime,
} from '../modules/filter-presets/filterPresetsRoutes.js';
import { createFilterPresetsRuntime } from '../modules/filter-presets/filterPresetsRuntime.js';
import type { EcusSqlHealthCheck } from '../modules/declarations/declarationsEcusSyncService.js';
import {
  shouldStartAutoSyncTicker,
  startAutoSyncTicker,
  type EcusAutoSyncService,
} from '../modules/declarations/ecusAutoSyncService.js';
import { createDefaultCoDiscrepancyRunner, type CoDiscrepancyRunner } from '../modules/declarations/ecusCoDiscrepancyRunner.js';
import type { DeclarationsImportJobStore } from '../modules/declarations/declarationsImportJobStore.js';
import { buildAiRouter, startAiBriefingTicker } from '../modules/ai-assistant/aiRoutes.js';
import { AiService, type AiServiceDeps } from '../modules/ai-assistant/aiService.js';
import {createEvidenceReader} from '../modules/ai-assistant/aiEvidence.js';
import { createOperationsReader } from '../modules/ai-assistant/aiOperations.js';
import { createMemoryAiStore } from '../modules/ai-assistant/aiStore.js';
import { createPostgresAiStore } from '../modules/ai-assistant/postgresAiStore.js';
import type { ReportView } from '../modules/ai-assistant/aiTools.js';
import { MstAssignmentsRepository } from '../modules/mst-assignments/MstAssignmentsRepository.js';
import { MstAssignmentsService } from '../modules/mst-assignments/mstAssignmentsService.js';
import { createUnsupportedMstAssignmentsStore } from '../modules/mst-assignments/mstAssignmentsStore.js';
import type { ReportingService } from '../modules/reporting/reportingService.js';
import { buildEcusOperatorsRouter } from '../modules/ecus-operators/ecusOperatorsRoutes.js';
import { buildHqAgenciesRouter } from '../modules/hq-agencies/hqAgenciesRoutes.js';
import { buildKpiAdjustmentsRouter } from '../modules/kpi-adjustments/kpiAdjustmentsRoutes.js';
import {
  buildKpiRulesRouter,
  type KpiRulesRuntime,
} from '../modules/kpi-rules/kpiRulesRoutes.js';
import { buildMstAssignmentsRouter } from '../modules/mst-assignments/mstAssignmentsRoutes.js';
import { buildMstRolesRouter } from '../modules/mst-roles/mstRolesRoutes.js';
import {
  buildReportingRouter,
  type ReportingRuntime,
} from '../modules/reporting/reportingRoutes.js';
import {
  createReportDeliveryRuntime,
  maybeStartReportDeliveryScheduler,
} from '../modules/report-delivery/reportDeliveryRuntime.js';
import { buildTeamsRouter } from '../modules/teams/teamsRoutes.js';
import { buildUiPreferencesRouter } from '../modules/ui-preferences/uiPreferencesRoutes.js';
import { createRuntimePersistence, type RuntimePersistence } from '../persistence/runtimePersistence.js';
import { createCsrfProtection } from './csrfProtection.js';
import { createViewAsWriteGuard } from '../modules/admin/viewAsWriteGuard.js';
import {
  FILE_IMPORT_BODY_LIMIT,
  FILE_IMPORT_BODY_PATHS,
  bodyParseErrorHandler,
  requireSessionCookie,
} from './largeBodyParser.js';
import {
  createImporterCompatTrafficTracker,
  type ImporterCompatGuardMode,
  type ImporterCompatTrafficTracker,
} from './importerCompatTraffic.js';
import { moduleCatalog } from './module-catalog.js';
import { serializeDomainModules, type DomainModule } from './domain-module.js';
import { runtimeModuleRouteCoverage } from './runtimeRouteCoverage.js';
import { buildV4RolloutStatus } from './v4-rollout-status.js';

export type BuildV4AppOptions = ServerV4ConfigInput & {
  // Trợ lý AI: test tiêm kho, fetch giả và đồng hồ (spec ai-assistant T7).
  ai?: Partial<AiServiceDeps>;
  modules?: readonly DomainModule[];
  persistence?: RuntimePersistence;
  declarations?: {
    ecusImportRunner?: CoDiscrepancyRunner;
    coDiscrepancyRunner?: CoDiscrepancyRunner;
    sqlHealthCheck?: EcusSqlHealthCheck;
    jobStore?: DeclarationsImportJobStore;
  };
  importerCompat?: {
    guardMode?: ImporterCompatGuardMode;
    tracker?: ImporterCompatTrafficTracker;
  };
  alerts?: AlertsRuntime;
  systemEvents?: SystemEventWriter;
  // design 7.3 (admin-area-upgrade B3): test co the tiem guard/tracker gia; production tu tao
  // tu pool va chi cai o che do PostgreSQL (SQLite khong cai — xem not-allowed cua B3).
  access?: {
    tracker?: AccessTracker;
    blockGuard?: MachineBlockGuard;
  };
  // design 5.3/5.4 (admin-area-upgrade B4): test tiem timer/handle gia; production tu tao
  // tu pool va chi cai o che do PostgreSQL (SQLite khong co trang quan tri).
  admin?: {
    responseTimer?: ResponseTimer;
    nightlyDataCheck?: NightlyDataCheckHandle;
    // C1 (design 8.2): lich sao luu tu dong — test tiem handle gia de kiem dispose.
    backupSchedule?: BackupScheduleHandle;
    // C2 (design 8.5): co bao tri — test tiem co that de bat/tat.
    maintenance?: MaintenanceFlag;
  };
  filterPresets?: FilterPresetsRuntime;
  kpiRules?: KpiRulesRuntime;
  reporting?: ReportingRuntime;
  reportingDelivery?: import('../modules/report-delivery/reportDeliveryRuntime.js').ReportDeliveryRuntimeOptions;
};

function buildDefaultModuleRouter(domainModule: DomainModule): Router {
  const router = express.Router();

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  return router;
}

function resolveBuildOptions(input: readonly DomainModule[] | BuildV4AppOptions | undefined): BuildV4AppOptions {
  if (Array.isArray(input)) {
    return { modules: input };
  }

  return (input ?? {}) as BuildV4AppOptions;
}

export function buildV4App(input?: readonly DomainModule[] | BuildV4AppOptions): Express {
  const options = resolveBuildOptions(input);
  const app = express();
  const safeModules = serializeDomainModules(options.modules ?? moduleCatalog);
  const config = resolveServerV4Config(options);
  const persistence = options.persistence ?? createRuntimePersistence(config);
  // Pool rieng cho trang danh sach to khai moi (spec declarations-page-upgrade, design 3.3):
  // runtimePersistence khong expose pool nen trang dung pool nho chuyen dung; che do SQLite de trong.
  const declarationsPagePool =
    config.persistenceMode === 'postgres' && config.postgresUrl
      ? createPgPool({ connectionString: config.postgresUrl, max: 4 })
      : undefined;
  // design 9: writer nhật ký hệ thống dùng chung pool nhỏ hiện có, không tạo pool mới;
  // chế độ SQLite/test không có pool thì im lặng trừ khi test tự truyền options.systemEvents.
  const systemEvents =
    options.systemEvents ??
    (declarationsPagePool ? createSystemEventWriter(declarationsPagePool) : undefined);
  // Design 4.1: cac phieu diem tham chieu so to khai (full hoac 11 so) cho trang chi tiet.
  // Mot cau SELECT tren kpi_adjustments, moi nhat truoc, toi da 20 phieu.
  const slipsByDeclaration = declarationsPagePool
    ? async (numbers: string[]): Promise<SlipRef[]> => {
        const result = await declarationsPagePool.query(
          `SELECT id::text AS id,
                  to_char(month_start, 'YYYY-MM') AS month,
                  category,
                  license_code,
                  staff_name_snapshot AS staff_name,
                  total_points,
                  declaration_points,
                  status
           FROM kpi_adjustments
           WHERE deleted_at IS NULL AND "references" && $1::text[]
           ORDER BY month_start DESC, id DESC
           LIMIT 20`,
          [numbers],
        );
        return result.rows.map((row) => {
          const category = typeof row.category === 'string' ? row.category : '';
          const licenseCode = typeof row.license_code === 'string' ? row.license_code : undefined;
          const rawPoints = row.total_points;
          const points = rawPoints === null || rawPoints === undefined ? null : Number(rawPoints);
          const rawDeclPts = row.declaration_points;
          const declarationPoints =
            rawDeclPts === null || rawDeclPts === undefined ? null : Number(rawDeclPts);
          return {
            id: typeof row.id === 'string' ? row.id : '',
            month: typeof row.month === 'string' ? row.month : '',
            staffName: typeof row.staff_name === 'string' ? row.staff_name : '',
            label: fullLabelForRow(category, licenseCode, null, undefined, category),
            points: points !== null && Number.isFinite(points) ? points : null,
            declarationPoints:
              declarationPoints !== null && Number.isFinite(declarationPoints) ? declarationPoints : null,
            status: typeof row.status === 'string' ? row.status : '',
          };
        });
      }
    : undefined;
  const alertsRuntime = options.alerts ?? createAlertsRuntime();
  const importerCompatGuardMode =
    options.importerCompat?.guardMode ?? config.importerCompatGuardMode;
  const importerCompatTracker =
    options.importerCompat?.tracker ??
    createImporterCompatTrafficTracker({
      guardMode: importerCompatGuardMode,
    });
  const implementedModuleIds = new Set([
    'alerts',
    'auth',
    'admin',
    'kpi-rules',
    'kpi-adjustments',
    'filter-presets',
    'declarations',
    'hq-agencies',
    'mst-assignments',
    'teams',
    'reporting',
    'ecus-operators',
  ]);

  // design 7.3 (admin-area-upgrade B3): machineBlockGuard ngay sau cors, truoc gzip/body parser;
  // accessTracker sau csrf, truoc apiVersionHeaders. Chi che do PostgreSQL moi cai — SQLite bo qua
  // (not-allowed cua B3). Test tiem qua options.access; production tu tao tu pool hien co.
  const machineBlockGuard: MachineBlockGuard | undefined = declarationsPagePool
    ? options.access?.blockGuard ?? createMachineBlockGuard({ pool: declarationsPagePool })
    : undefined;
  const accessTracker: AccessTracker | undefined = declarationsPagePool
    ? options.access?.tracker ??
      createAccessTracker({ pool: declarationsPagePool, authStore: persistence.authStore })
    : undefined;
  // design 5.3/5.4 (B4): responseTimer do moi request /api/ (tru /stream) phuc vu trang
  // Tinh trang; kiem tra du lieu ban dem 02:30 ghi config_documents. Chi che do PostgreSQL.
  const responseTimer: ResponseTimer | undefined = declarationsPagePool
    ? options.admin?.responseTimer ?? createResponseTimer()
    : undefined;
  const nightlyDataCheck: NightlyDataCheckHandle | undefined = declarationsPagePool
    ? options.admin?.nightlyDataCheck ?? createNightlyDataCheck({ pool: declarationsPagePool })
    : undefined;
  // design 8.2 (admin-area-upgrade C1): schema version doc tu _migrations — dung chung
  // cho backup runner/schedule lan ports cua admin router ben duoi.
  const readSchemaVersion = async (): Promise<number> => {
    if (!declarationsPagePool) {
      return 0;
    }
    const result = await declarationsPagePool.query('SELECT max(version) AS v FROM _migrations');
    return Number(result.rows?.[0]?.v) || 0;
  };
  // C1: runner sao luu chia se busy lock voi restore (C2 sau nay) — chi PostgreSQL.
  // systemEvents co the vang trong test; khi do runner khong co cho ghi event nen khong tao.
  const backupRunner =
    declarationsPagePool && systemEvents
      ? createBackupRunner({
          pool: declarationsPagePool,
          events: systemEvents,
          schemaVersion: readSchemaVersion,
        })
      : undefined;
  const backupSchedule: BackupScheduleHandle | undefined =
    declarationsPagePool && backupRunner
      ? options.admin?.backupSchedule ??
        createBackupSchedule({
          pool: declarationsPagePool,
          runner: backupRunner,
          schemaVersion: readSchemaVersion,
        })
      : undefined;
  // C2 (design 8.4/8.5): khoi phuc giu busy lock chung cua backupRunner suot 8 buoc; ban
  // `prerestore` (buoc 6) ghi qua mot runner rieng co lock noi bo de khong tu chan chinh minh.
  const maintenance: MaintenanceFlag | undefined = declarationsPagePool
    ? options.admin?.maintenance ?? createMaintenanceFlag()
    : undefined;
  const restoreRunner =
    declarationsPagePool && systemEvents && backupRunner && maintenance
      ? (() => {
          const prerestoreRunner = createBackupRunner({
            pool: declarationsPagePool,
            events: systemEvents,
            schemaVersion: readSchemaVersion,
          });
          return createRestoreRunner({
            pool: declarationsPagePool,
            events: systemEvents,
            lock: backupRunner.lock,
            maintenance,
            schemaVersion: readSchemaVersion,
            runPrerestore: async (actor) => {
              const result = await prerestoreRunner.run('prerestore', actor);
              if (result.status !== 'ok') {
                throw new Error('prerestore busy');
              }
              return { id: result.id };
            },
            reloadBlockedIps: machineBlockGuard?.reload,
          });
        })()
      : undefined;
  // Thoi diem server khoi dong — hien thi tren trang Tinh trang (design 5.1 server.startedAt).
  const serverStartedAt = new Date().toISOString();

  app.disable('x-powered-by');
  app.use(helmet());
  const corsOrigins = resolveCorsOrigins();
  app.use(cors({ origin: corsOrigins, credentials: true }));
  if (responseTimer) {
    app.use(responseTimer.middleware);
  }
  if (machineBlockGuard) {
    app.use(machineBlockGuard.middleware);
  }
  app.use(gzipJsonResponses());
  app.use(FILE_IMPORT_BODY_PATHS, requireSessionCookie, express.json({ limit: FILE_IMPORT_BODY_LIMIT }));
  app.use(express.json());
  app.use(createCsrfProtection());
  if (maintenance) {
    // design 8.5 (C2): trong luc khoi phuc moi ghi bi chan 503, tru hai route khoi phuc.
    app.use(createMaintenanceWriteGuard(maintenance));
  }
  if (declarationsPagePool) {
    // design 4.6/7.3 (B6): trong luc xem-thu moi ghi bi chan — guard dung sau csrf,
    // truoc accessTracker. Chi che do PostgreSQL (noi module admin ton tai).
    app.use(createViewAsWriteGuard());
  }
  if (accessTracker) {
    app.use(accessTracker.middleware);
  }
  app.use(apiVersionHeaders);
  // Dong bo ECUS tu dong (design 6.5): router declarations gan service vao ref nay luc build;
  // ticker khoi dong sau vong lap module, dung lai khi dispose.
  const ecusAutoSyncServiceOut: { current: EcusAutoSyncService | undefined } = { current: undefined };
  let autoSyncTicker: { stop: () => void } | undefined;
  // Trợ lý AI (spec ai-assistant): dịch vụ báo cáo gắn vào ref này lúc build router reporting.
  const reportingServiceOut: { current?: ReportingService } = {};
  const reportDeliveryRuntime = createReportDeliveryRuntime({
    pool: declarationsPagePool ?? undefined,
    projections: persistence.projections,
    getReportingService: () => reportingServiceOut.current,
    ...options.reportingDelivery,
  });
  let reportDeliveryTicker: { stop: () => void } | undefined;
  let aiBriefingTicker: { stop: () => void } | undefined;
  app.locals.runtimePersistenceDispose = async () => {
    autoSyncTicker?.stop();
    reportDeliveryTicker?.stop();
    aiBriefingTicker?.stop();
    nightlyDataCheck?.stop();
    backupSchedule?.stop();
    await accessTracker?.dispose();
    await machineBlockGuard?.dispose();
    await alertsRuntime.dispose?.();
    await persistence.dispose();
  };

  app.get('/api/v4/health', (_req, res) => {
    const rolloutStatus = buildV4RolloutStatus({
      modules: safeModules,
      dbFile: config.dbFile,
      implementedModuleIds,
      runtimeRouteCoverage: runtimeModuleRouteCoverage,
      persistenceSourceKind: persistence.sourceKind,
      importerCompat: importerCompatTracker.snapshot(),
    });

    res.json({
      ok: true,
      version: 'v4-scaffold',
      moduleCount: safeModules.length,
      modules: safeModules.map((entry) => entry.id),
      db: rolloutStatus.health.dbFile,
      readiness: rolloutStatus.health.readiness,
      metrics: rolloutStatus.metrics,
    });
  });

  app.get('/api/v4/meta/modules', (_req, res) => {
    res.json({
      ok: true,
      modules: safeModules,
    });
  });

  app.get('/api/v4/meta/rollout', (_req, res) => {
    res.json({
      ok: true,
      ...buildV4RolloutStatus({
        modules: safeModules,
        dbFile: config.dbFile,
        implementedModuleIds,
        runtimeRouteCoverage: runtimeModuleRouteCoverage,
        persistenceSourceKind: persistence.sourceKind,
        importerCompat: importerCompatTracker.snapshot(),
      }),
    });
  });

  app.use('/api/v4/shared-sync', buildSharedSyncRouter(persistence, persistence.authStore));
  app.use('/api/v4/ui-preferences', buildUiPreferencesRouter(persistence.uiPreferencesStore, persistence.authStore));

  for (const domainModule of safeModules) {
    if (domainModule.id === 'alerts') {
      app.use(domainModule.basePath, buildAlertsRouter(domainModule, persistence.authStore, alertsRuntime));
      continue;
    }

    if (domainModule.id === 'auth') {
      app.use(
        domainModule.basePath,
        buildAuthRouter(domainModule, persistence.authStore, {
          events: systemEvents,
          readNetwork: readClientNetwork,
        }),
      );
      continue;
    }

    if (domainModule.id === 'admin') {
      // design 9 (admin-area-upgrade): pool la declarationsPagePool hien co — khong tao pool moi;
      // khong co pool (che do SQLite/test) thi moi route tinh nang cua admin tra 501 postgres_only.
      app.use(
        domainModule.basePath,
        buildAdminRouter(domainModule, {
          pool: declarationsPagePool,
          authStore: persistence.authStore,
          events: systemEvents,
          machineBlockReload: machineBlockGuard?.reload,
          responseTimer,
          startedAt: serverStartedAt,
          ports: {
            // design 5.1 (B4): dung CHUNG logic route sync/status qua snapshot da tach —
            // khong copy logic route vao day (not-allowed cua B4).
            readSyncStatus: () => readSyncStatusSnapshot(ecusAutoSyncServiceOut.current),
            readUnknownTypeCodes: () =>
              listUnknownTypeCodes(persistence.kpiRulesReader, persistence.typeCodeCountsSource),
            isPublicViewerEnabled: () => isPublicViewerEnabled(),
            schemaVersion: readSchemaVersion,
          },
          backup: backupRunner
            ? {
                runner: backupRunner,
                // PUT settings thanh cong thi len lich lai cron ngay (design 8.2/8.3);
                // schedule co the vang khi test tiem runner ma khong tiem schedule.
                onSettingsChanged: (settings) => backupSchedule?.reload(settings),
                restore: restoreRunner,
              }
            : undefined,
        }),
      );
      continue;
    }

    if (domainModule.id === 'filter-presets') {
      const filterPresetsRuntime =
        options.filterPresets ??
        createFilterPresetsRuntime({ store: persistence.filterPresetsStore });
      app.use(
        domainModule.basePath,
        buildFilterPresetsRouter(domainModule, persistence.authStore, filterPresetsRuntime),
      );
      continue;
    }

    if (domainModule.id === 'kpi-rules') {
      // design 5.3 (spec kpi-reconcile-and-rules B4): khi chạy PostgreSQL, lưu/kích hoạt/khôi phục bộ quy tắc
      // đang áp dụng tự đối chiếu giấy phép, và route reconcile-preview xem trước theo bản nháp.
      let licenseReconcile;
      if (persistence.licenseReconcileStore) {
        const reconcileStore = persistence.licenseReconcileStore;
        const rules = createImportLicenseRules(persistence.kpiRulesReader);
        const reconcileService = new LicenseReconcileService(reconcileStore, rules, undefined, persistence.teamsReader);
        licenseReconcile = {
          afterActiveRuleChange: (input: { actor: string }) => reconcileService.reconcileForRuleChange(input),
          previewDraftRuleSet: async (draft: KpiRuleSet) => {
            const applyFrom = typeof draft?.applyFrom === 'string' ? draft.applyFrom : '';
            const draftService = new LicenseReconcileService(reconcileStore, {
              load: async () => ({ ruleSet: draft, stamp: 'draft', applyFrom, baseline: await rules.load() ?? undefined }),
            }, undefined, persistence.teamsReader);
            return draftService.preview({ kind: 'from', from: applyFrom || null }, { mode: 'rule_change' });
          },
        };
      }
      const kpiRulesRouter = buildKpiRulesRouter(
        domainModule,
        persistence.kpiRulesReader,
        persistence.kpiRulesStore,
        persistence.authStore,
        options.kpiRules,
        licenseReconcile,
        persistence.typeCodeCountsSource,
        persistence.ruleEditorCatalogSource,
        persistence.declarationsReader,
        persistence.teamsReader,
      );
      app.use(domainModule.basePath, kpiRulesRouter);
      // Legacy alias: frontend calls /api/v4/rules/history (basePath mismatch)
      app.use('/api/v4/rules', kpiRulesRouter);
      continue;
    }

    if (domainModule.id === 'kpi-adjustments') {
      app.use(
        domainModule.basePath,
        buildKpiAdjustmentsRouter(
          domainModule,
          persistence.adjustmentsReader,
          persistence.adjustmentsStore,
          persistence.authStore,
          {
            teamsReader: persistence.teamsReader,
            declarationsReader: persistence.declarationsReader,
            kpiRulesReader: persistence.kpiRulesReader,
          },
        ),
      );
      continue;
    }

    if (domainModule.id === 'reporting') {
      app.use(
        domainModule.basePath,
        buildReportingRouter(domainModule, persistence.projections, {
          adjustmentsReader: persistence.adjustmentsReader,
          declarationsReader: persistence.declarationsReader,
          kpiRulesReader: persistence.kpiRulesReader,
          teamsReader: persistence.teamsReader,
          slipCatalogReader: persistence.adjustmentsStore,
        }, options.reporting, persistence.authStore, {
          // perf-read-speedup D: chi bat cache o che do PostgreSQL — o SQLite cac lan ghi
          // khong di qua pg nen bo dem phien ban khong tang, bat o do se tra so lieu cu.
          readModelCache: config.persistenceMode === 'postgres' && Boolean(config.postgresUrl),
        }, reportingServiceOut, reportDeliveryRuntime),
      );
      continue;
    }

    if (domainModule.id === 'declarations') {
      app.use(
        domainModule.basePath,
        buildDeclarationsRouter(
          domainModule,
          persistence.declarationsReader,
          persistence.declarationsStore,
          persistence.authStore,
          {
            ...options.declarations,
            jobStore: persistence.declarationsImportJobStore,
            lifecycleStore: persistence.declarationLifecycleStore,
            mstAssignmentsReader: persistence.mstAssignmentsReader,
            mstAssignmentsStore: persistence.mstAssignmentsStore,
            teamsReader: persistence.teamsReader,
            ...(persistence.licenseReconcileStore
              ? { licenseReconcileStore: persistence.licenseReconcileStore, kpiRulesReader: persistence.kpiRulesReader }
              : {}),
            ...(declarationsPagePool ? { pool: declarationsPagePool } : {}),
            ...(slipsByDeclaration ? { slipsByDeclaration } : {}),
            autoSyncServiceOut: ecusAutoSyncServiceOut,
          },
        ),
      );
      continue;
    }

    if (domainModule.id === 'ecus-operators') {
      // Design 5.3: chi che do PostgreSQL (pool cua trang to khai); runner ECUS giong router to khai.
      app.use(
        domainModule.basePath,
        buildEcusOperatorsRouter(domainModule, {
          pool: declarationsPagePool,
          runner: declarationsPagePool
            ? options.declarations?.ecusImportRunner ??
              options.declarations?.coDiscrepancyRunner ??
              createDefaultCoDiscrepancyRunner(persistence.declarationsReader, {
                loadConfig: () => persistence.declarationsStore.readEcusSyncConfig(),
                loadCoCodes: () => persistence.declarationsStore.readCoCodeConfig(),
              })
            : undefined,
          authStore: persistence.authStore,
          teamsReader: persistence.teamsReader,
        }),
      );
      continue;
    }

    if (domainModule.id === 'hq-agencies') {
      app.use(
        domainModule.basePath,
        buildHqAgenciesRouter(
          domainModule,
          persistence.hqAgenciesReader,
          persistence.hqAgenciesStore,
          persistence.authStore,
          persistence.agencyCatalogStore,
        ),
      );
      continue;
    }

    if (domainModule.id === 'mst-assignments') {
      app.use(
        domainModule.basePath,
        buildMstAssignmentsRouter(
          domainModule,
          persistence.mstAssignmentsReader,
          persistence.mstAssignmentsStore,
          persistence.authStore,
          persistence.mstPeriodsReader,
          persistence.teamsReader,
          persistence.mstReapplyStore,
        ),
      );
      continue;
    }

    if (domainModule.id === 'teams') {
      app.use(
        domainModule.basePath,
        buildTeamsRouter(
          domainModule,
          persistence.teamsReader,
          persistence.teamsStore,
          persistence.authStore,
        ),
      );
      continue;
    }

    app.use(domainModule.basePath, buildDefaultModuleRouter(domainModule));
  }

  // Design 6.5: khoi dong dong ho bam gio cua dong bo tu dong — tru khi KPI_ECUS_AUTO_SYNC=off
  // (test va script nghiem thu). Ticker tu no vo hai khi cau hinh dong bo dang tat (mac dinh).
  if (ecusAutoSyncServiceOut.current && shouldStartAutoSyncTicker(process.env)) {
    autoSyncTicker = startAutoSyncTicker(ecusAutoSyncServiceOut.current);
  }

  reportDeliveryTicker = maybeStartReportDeliveryScheduler(reportDeliveryRuntime);

  // Trợ lý AI (spec ai-assistant): /api/v4/ai. Kho PostgreSQL khi có pool, không thì kho trong bộ nhớ.
  // Số liệu đọc qua dịch vụ báo cáo dùng chung; gán MST đi qua dịch vụ gán MST sẵn có (kiểm quyền ở đó).
  {
    const mstService = new MstAssignmentsService(
      new MstAssignmentsRepository(persistence.mstAssignmentsReader),
      persistence.mstAssignmentsStore ?? createUnsupportedMstAssignmentsStore(),
      persistence.mstAssignmentsReader,
      { periodsReader: persistence.mstPeriodsReader, teamsReader: persistence.teamsReader, reapplyStore: persistence.mstReapplyStore },
    );
    const aiDeps: AiServiceDeps = {
      ...(declarationsPagePool ? {
        learning: { pool: declarationsPagePool, teamsReader: persistence.teamsReader },
        readOperations: createOperationsReader(
          declarationsPagePool,
          async () => ({
            ...await readSyncStatusSnapshot(ecusAutoSyncServiceOut.current),
            tickerActive: Boolean(autoSyncTicker),
          }),
          reportDeliveryRuntime,
        ),
      } : {}),
      ...(declarationsPagePool?{readEvidence:createEvidenceReader(declarationsPagePool,persistence)}:{}),
      store: declarationsPagePool ? createPostgresAiStore(declarationsPagePool) : createMemoryAiStore(),
      readReport: async (from, to, ruleId) => {
        const service = reportingServiceOut.current;
        if (!service) throw new Error('Dịch vụ báo cáo chưa sẵn sàng.');
        return (await service.getView({ from, to, ...(ruleId ? {ruleId} : {}), rows: false })) as unknown as ReportView;
      },
      assignMst: (actor, body) => mstService.applyChanges({ username: actor.username, permissions: actor.permissions as never }, body),
      readAssignedTaxCodes: async () =>
        (await persistence.mstAssignmentsReader.readMstAssignmentRows())
          .map((row) => String((row as { mst?: unknown })?.mst ?? '').replace(/\D/g, ''))
          .filter(Boolean),
      listAccounts: async () =>
        (await persistence.authStore.listAccounts())
          .filter((account) => (account as { disabled?: boolean }).disabled !== true)
          .map((account) => ({ username: account.username, role: account.role, name: account.name ?? account.username, permissions: account.permissions ?? {}, memberName: account.memberName ?? null, teamName: account.teamName ?? null })),
      events: systemEvents,
      ...options.ai,
    };
    const aiService = new AiService(aiDeps);
    app.use('/api/v4/ai', buildAiRouter({ service: aiService, authStore: persistence.authStore }));
    if (declarationsPagePool && process.env.KPI_AI_BRIEFING !== 'off') {
      aiBriefingTicker = startAiBriefingTicker(aiService);
    }
  }

  app.use('/api/v4/mst-roles', buildMstRolesRouter(
    declarationsPagePool, persistence.authStore, { ...createImportLicenseRules(persistence.kpiRulesReader), teams: persistence.teamsReader }, persistence.teamsReader,
  ));

  // --- API Contract: 404 catch-all and error formatter (must be last) ---
  app.use(notFoundHandler);
  app.use(bodyParseErrorHandler);
  app.use(errorFormatter);

  return app;
}

function resolveCorsOrigins(): (string | RegExp)[] {
  const raw = process.env.CORS_ORIGINS;
  if (raw) {
    return raw
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }

  return [
    /^http:\/\/localhost:\d+$/,
    /^http:\/\/127\.0\.0\.1:\d+$/,
  ];
}
