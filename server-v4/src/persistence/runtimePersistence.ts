import type { ServerV4Config, ServerV4PersistenceMode } from '../config/server-v4-config.js';
import type { BusinessSnapshotSourceKind } from './businessSnapshotReader.js';
import { createPgPool } from './createPgPool.js';
import {
  createAdjustmentAsyncReader,
  type AdjustmentAsyncReader,
} from '../modules/kpi-adjustments/adjustmentAsyncReader.js';
import type { KpiAdjustmentsStore } from '../modules/kpi-adjustments/kpiAdjustmentsStore.js';
import type { AuthStore } from '../modules/auth/authStore.js';
import { PostgresAuthStore } from '../modules/auth/postgresAuthStore.js';
import { SqliteAuthStore } from '../modules/auth/sqliteAuthStore.js';
import { PostgresAdjustmentAsyncReader } from '../modules/kpi-adjustments/postgresAdjustmentAsyncReader.js';
import { PostgresKpiAdjustmentsStore } from '../modules/kpi-adjustments/postgresKpiAdjustmentsStore.js';
import { SqliteKpiAdjustmentsStore } from '../modules/kpi-adjustments/sqliteKpiAdjustmentsStore.js';
import {
  createDeclarationAsyncReader,
  type DeclarationAsyncReader,
} from '../modules/declarations/declarationAsyncReader.js';
import type { DeclarationLifecycleStore } from '../modules/declarations/declarationLifecycleStore.js';
import { PostgresDeclarationLifecycleStore } from '../modules/declarations/postgresDeclarationLifecycleStore.js';
import { SqliteDeclarationLifecycleStore } from '../modules/declarations/sqliteDeclarationLifecycleStore.js';
import type { DeclarationsStore } from '../modules/declarations/declarationsStore.js';
import { PostgresDeclarationAsyncReader } from '../modules/declarations/postgresDeclarationAsyncReader.js';
import { PostgresDeclarationsStore } from '../modules/declarations/postgresDeclarationsStore.js';
import { SqliteDeclarationsStore } from '../modules/declarations/sqliteDeclarationsStore.js';
import type { DeclarationsImportJobStore } from '../modules/declarations/declarationsImportJobStore.js';
import { PostgresDeclarationsImportJobStore } from '../modules/declarations/postgresDeclarationsImportJobStore.js';
import { SqliteDeclarationsImportJobStore } from '../modules/declarations/sqliteDeclarationsImportJobStore.js';
import type { FilterPresetsStore } from '../modules/filter-presets/filterPresetsStore.js';
import { PostgresFilterPresetsStore } from '../modules/filter-presets/postgresFilterPresetsStore.js';
import { SqliteFilterPresetsStore } from '../modules/filter-presets/sqliteFilterPresetsStore.js';
import type { AgencyCatalogStore } from '../modules/hq-agencies/agencyCatalogStore.js';
import type { HqAgenciesAsyncReader } from '../modules/hq-agencies/hqAgenciesAsyncReader.js';
import { NoopHqAgenciesAsyncReader } from '../modules/hq-agencies/noopHqAgenciesAsyncReader.js';
import { PostgresHqAgenciesAsyncReader } from '../modules/hq-agencies/postgresHqAgenciesAsyncReader.js';
import type { HqAgenciesStore } from '../modules/hq-agencies/hqAgenciesStore.js';
import { PostgresAgencyCatalogStore } from '../modules/hq-agencies/postgresAgencyCatalogStore.js';
import { PostgresHqAgenciesStore } from '../modules/hq-agencies/postgresHqAgenciesStore.js';
import { SqliteHqAgenciesAsyncReader } from '../modules/hq-agencies/sqliteHqAgenciesAsyncReader.js';
import { SqliteHqAgenciesStore } from '../modules/hq-agencies/sqliteHqAgenciesStore.js';
import {
  createKpiRulesAsyncReader,
  type KpiRulesAsyncReader,
} from '../modules/kpi-rules/kpiRulesAsyncReader.js';
import type { KpiRulesStore } from '../modules/kpi-rules/kpiRulesStore.js';
import { PostgresKpiRulesStore } from '../modules/kpi-rules/postgresKpiRulesStore.js';
import { PostgresKpiRulesAsyncReader } from '../modules/kpi-rules/postgresKpiRulesAsyncReader.js';
import { SqliteKpiRulesStore } from '../modules/kpi-rules/sqliteKpiRulesStore.js';
import {
  createMstAssignmentAsyncReader,
  type MstAssignmentAsyncReader,
} from '../modules/mst-assignments/mstAssignmentAsyncReader.js';
import { createUnsupportedMstAssignmentsStore, type MstAssignmentsStore } from '../modules/mst-assignments/mstAssignmentsStore.js';
import type { MstPeriodsDetailReader, MstReapplyStore } from '../modules/mst-assignments/mstAssignmentsService.js';
import { PostgresMstAssignmentAsyncReader } from '../modules/mst-assignments/postgresMstAssignmentAsyncReader.js';
import { PostgresMstAssignmentsStore } from '../modules/mst-assignments/postgresMstAssignmentsStore.js';
import { PostgresMstPeriodsReader } from '../modules/mst-assignments/postgresMstPeriodsReader.js';
import { PostgresMstReapplyStore } from '../modules/mst-assignments/postgresMstReapplyStore.js';
import type { LicenseReconcileStore } from '../modules/declarations/licenseReconcileService.js';
import { PostgresLicenseReconcileStore } from '../modules/declarations/postgresLicenseReconcileStore.js';
import { PostgresRuleEditorCatalog, type RuleEditorCatalogSource } from '../modules/kpi-rules/postgresRuleEditorCatalog.js';
import { PostgresTypeCodeCounts } from '../modules/kpi-rules/postgresTypeCodeCounts.js';
import type { TypeCodeCountsSource } from '../modules/kpi-rules/unknownTypeCodesService.js';
import {
  createTeamRosterAsyncReader,
  type TeamRosterAsyncReader,
} from '../modules/teams/teamRosterAsyncReader.js';
import { PostgresTeamRosterAsyncReader } from '../modules/teams/postgresTeamRosterAsyncReader.js';
import { PostgresTeamsStore } from '../modules/teams/postgresTeamsStore.js';
import { SqliteTeamsStore } from '../modules/teams/sqliteTeamsStore.js';
import type { TeamsStore } from '../modules/teams/teamsStore.js';
import { PostgresUiPreferencesStore } from '../modules/ui-preferences/postgresUiPreferencesStore.js';
import { SqliteUiPreferencesStore } from '../modules/ui-preferences/sqliteUiPreferencesStore.js';
import type { UiPreferencesStore } from '../modules/ui-preferences/uiPreferencesStore.js';
import { createPostgresReportingProjectionPersistence } from './reportingProjectionPostgres.js';
import {
  createSqliteReportingProjectionPersistence,
  type ReportingProjectionPersistence,
} from './reportingProjectionPersistence.js';
import { NoopBusinessSnapshotReader } from './noopBusinessSnapshotReader.js';
import { SqliteBusinessSnapshotReader } from './sqliteBusinessSnapshotReader.js';

export interface RuntimePersistence {
  mode: ServerV4PersistenceMode;
  sourceKind: BusinessSnapshotSourceKind;
  adjustmentsReader: AdjustmentAsyncReader;
  adjustmentsStore: KpiAdjustmentsStore;
  authStore: AuthStore;
  declarationsReader: DeclarationAsyncReader;
  declarationsStore: DeclarationsStore;
  declarationLifecycleStore: DeclarationLifecycleStore;
  declarationsImportJobStore: DeclarationsImportJobStore;
  filterPresetsStore: FilterPresetsStore;
  hqAgenciesReader: HqAgenciesAsyncReader;
  hqAgenciesStore: HqAgenciesStore;
  /** Danh mục đại lý hải quan — chỉ có ở chế độ PostgreSQL; SQLite để trống (route trả 501). */
  agencyCatalogStore?: AgencyCatalogStore;
  kpiRulesReader: KpiRulesAsyncReader;
  kpiRulesStore: KpiRulesStore;
  mstAssignmentsReader: MstAssignmentAsyncReader;
  mstAssignmentsStore: MstAssignmentsStore;
  /** Bộ đọc giai đoạn cho GET /overview và /detail — chỉ có ở chế độ PostgreSQL; SQLite để trống (route trả 501). */
  mstPeriodsReader?: MstPeriodsDetailReader;
  /** Đường re-apply gán MST cho tờ khai — chỉ có ở chế độ PostgreSQL; SQLite để trống (route trả 501). */
  mstReapplyStore?: MstReapplyStore;
  /** Đối chiếu giấy phép trên máy chủ — chỉ có ở chế độ PostgreSQL; SQLite để trống (route trả 501). */
  licenseReconcileStore?: LicenseReconcileStore;
  /** Đếm tờ khai theo loại hình và ngày (spec unknown-type-codes) — chỉ có ở chế độ PostgreSQL. */
  typeCodeCountsSource?: TypeCodeCountsSource;
  ruleEditorCatalogSource?: RuleEditorCatalogSource;
  teamsReader: TeamRosterAsyncReader;
  teamsStore: TeamsStore;
  uiPreferencesStore: UiPreferencesStore;
  projections: ReportingProjectionPersistence;
  dispose(): Promise<void>;
}

export function createRuntimePersistence(
  config: Pick<
    ServerV4Config,
    'dbFile' | 'persistenceMode' | 'postgresUrl' | 'postgresLegacySqliteFallback'
  >
): RuntimePersistence {
  if (config.persistenceMode === 'postgres') {
    if (!config.postgresUrl) {
      throw new Error('KPI_API_POSTGRES_URL is required when KPI_API_PERSISTENCE_MODE=postgres.');
    }
    const legacyDbFile = config.postgresLegacySqliteFallback
      ? requireDbFile(
          config.dbFile,
          'KPI_API_DB_FILE is required when KPI_API_POSTGRES_LEGACY_SQLITE_FALLBACK is enabled.',
        )
      : null;

    const reader = new NoopBusinessSnapshotReader({
      sourceKind: 'relational-store',
    });
    const pool = createPgPool({ connectionString: config.postgresUrl });
    const authStore = new PostgresAuthStore(pool);
    const adjustmentsStore = new PostgresKpiAdjustmentsStore(pool);
    const declarationsStore = new PostgresDeclarationsStore(pool);
    const declarationLifecycleStore = new PostgresDeclarationLifecycleStore(pool);
    const declarationsImportJobStore = new PostgresDeclarationsImportJobStore(pool);
    const hqAgenciesStore = new PostgresHqAgenciesStore(pool);
    const agencyCatalogStore = new PostgresAgencyCatalogStore(pool);
    const kpiRulesStore = new PostgresKpiRulesStore(pool);
    const teamsStore = new PostgresTeamsStore(pool);
    const adjustmentsReader = createAdjustmentAsyncReader(reader);
    const declarationsReader = createDeclarationAsyncReader(reader);
    const kpiRulesReader = createKpiRulesAsyncReader(reader);
    const mstAssignmentsReader = createMstAssignmentAsyncReader(reader);
    const teamsReader = createTeamRosterAsyncReader(reader);
    const projections = createPostgresReportingProjectionPersistence(config.postgresUrl, {
      pool,
      managePool: false,
    });
    const postgresHqFallbackReader = legacyDbFile
      ? new SqliteHqAgenciesAsyncReader(legacyDbFile, {
          sourceKind: 'dual-write',
        })
      : new NoopHqAgenciesAsyncReader({
          sourceKind: 'relational-store',
        });
    const postgresAdjustmentsReader = new PostgresAdjustmentAsyncReader(adjustmentsReader, pool, {
      sourceKind: 'relational-store',
    });
    const postgresDeclarationsReader = new PostgresDeclarationAsyncReader(declarationsReader, pool, {
      sourceKind: 'relational-store',
    });
    const postgresHqAgenciesReader = new PostgresHqAgenciesAsyncReader(
      postgresHqFallbackReader,
      pool,
      {
        legacyDbFile,
        sourceKind: 'relational-store',
      },
    );
    const postgresKpiRulesReader = new PostgresKpiRulesAsyncReader(kpiRulesReader, pool, {
      sourceKind: 'relational-store',
    });
    const postgresMstAssignmentsReader = new PostgresMstAssignmentAsyncReader(
      mstAssignmentsReader,
      pool,
      { sourceKind: 'relational-store' },
    );
    const postgresTeamsReader = new PostgresTeamRosterAsyncReader(teamsReader, pool, {
      sourceKind: 'relational-store',
    });

    return {
      mode: config.persistenceMode,
      sourceKind: postgresKpiRulesReader.getSourceKind(),
      adjustmentsReader: postgresAdjustmentsReader,
      adjustmentsStore,
      authStore,
      declarationsReader: postgresDeclarationsReader,
      declarationsStore,
      declarationLifecycleStore,
      declarationsImportJobStore,
      filterPresetsStore: new PostgresFilterPresetsStore(pool),
      hqAgenciesReader: postgresHqAgenciesReader,
      hqAgenciesStore,
      agencyCatalogStore,
      kpiRulesReader: postgresKpiRulesReader,
      kpiRulesStore,
      mstAssignmentsReader: postgresMstAssignmentsReader,
      mstAssignmentsStore: new PostgresMstAssignmentsStore(pool),
      mstPeriodsReader: new PostgresMstPeriodsReader(pool),
      mstReapplyStore: new PostgresMstReapplyStore(pool),
      licenseReconcileStore: new PostgresLicenseReconcileStore(pool),
      typeCodeCountsSource: new PostgresTypeCodeCounts(pool),
      ruleEditorCatalogSource: new PostgresRuleEditorCatalog(pool),
      teamsReader: postgresTeamsReader,
      teamsStore,
      uiPreferencesStore: new PostgresUiPreferencesStore(pool),
      projections,
      dispose: () => pool.end(),
    };
  }
  const dbFile = requireDbFile(
    config.dbFile,
    'KPI_API_DB_FILE is required when KPI_API_PERSISTENCE_MODE=sqlite-dual-write.',
  );

  const reader = new SqliteBusinessSnapshotReader(dbFile, {
    sourceKind: 'dual-write',
  });
  const authStore = new SqliteAuthStore(dbFile);
  const adjustmentsStore = new SqliteKpiAdjustmentsStore(dbFile);
  const declarationsStore = new SqliteDeclarationsStore(dbFile);
  const declarationLifecycleStore = new SqliteDeclarationLifecycleStore(dbFile);
  const declarationsImportJobStore = new SqliteDeclarationsImportJobStore(dbFile);
  const hqAgenciesStore = new SqliteHqAgenciesStore(dbFile);
  const kpiRulesStore = new SqliteKpiRulesStore(dbFile);
  const teamsStore = new SqliteTeamsStore(dbFile);
  const adjustmentsReader = createAdjustmentAsyncReader(reader);
  const declarationsReader = createDeclarationAsyncReader(reader);
  const hqAgenciesReader = new SqliteHqAgenciesAsyncReader(dbFile);
  const kpiRulesReader = createKpiRulesAsyncReader(reader);
  const mstAssignmentsReader = createMstAssignmentAsyncReader(reader);
  const teamsReader = createTeamRosterAsyncReader(reader);
  const projections = createSqliteReportingProjectionPersistence(dbFile);

  return {
    mode: config.persistenceMode,
    sourceKind: reader.getSourceKind(),
    adjustmentsReader,
    adjustmentsStore,
    authStore,
    declarationsReader,
    declarationsStore,
    declarationLifecycleStore,
    declarationsImportJobStore,
    filterPresetsStore: new SqliteFilterPresetsStore(dbFile),
    hqAgenciesReader,
    hqAgenciesStore,
    kpiRulesReader,
    kpiRulesStore,
    mstAssignmentsReader,
    mstAssignmentsStore: createUnsupportedMstAssignmentsStore(),
    teamsReader,
    teamsStore,
    uiPreferencesStore: new SqliteUiPreferencesStore(dbFile),
    projections,
    dispose: async () => {},
  };
}

function requireDbFile(dbFile: string | null, errorMessage: string): string {
  if (typeof dbFile === 'string' && dbFile.trim()) {
    return dbFile;
  }

  throw new Error(errorMessage);
}
