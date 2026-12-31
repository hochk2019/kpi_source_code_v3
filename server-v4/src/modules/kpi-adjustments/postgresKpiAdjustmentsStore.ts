import type { Pool } from 'pg';
import type { ServiceCustomer } from './serviceCustomers.js';
import { conflictsWithServiceSlip, duplicateServiceSlipError } from './slipRules.js';

import { withPgTransaction, type PgTransactionClient } from '../../persistence/postgresTransaction.js';

import {
  cloneAdjustmentSettings,
  createDefaultAdjustmentSettings,
  normalizeAdjustmentSettings,
  type KpiAdjustmentSettingsDocument,
  type KpiAdjustmentSoftDeleteInput,
  type KpiAdjustmentSoftDeleteResult,
  type KpiAdjustmentStoredRecord,
  type KpiAdjustmentsStore,
  type SlipCatalogSavePayload,
  type SlipCatalogVersionDetail,
  type SlipCatalogVersionSummary,
} from './kpiAdjustmentsStore.js';
import {
  CREATE_SLIP_CATALOG_VERSIONS_TABLE_SQL,
  SLIP_CATALOG_CONFIG_KEY,
  mapUsageRowsToOptionKeys,
} from './slipCatalogStoreShared.js';

type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;

type CanonicalAdjustmentRow = {
  id?: unknown;
  month?: unknown;
  category?: unknown;
  mode?: unknown;
  license_code?: unknown;
  staff_name?: unknown;
  team_name?: unknown;
  tax_code?: unknown;
  company_name?: unknown;
  customer_id?: unknown;
  customer_name?: unknown;
  customer_tax_code?: unknown;
  customer_kind?: unknown;
  beneficiary_tax_code?: unknown;
  beneficiary_name?: unknown;
  service_date?: unknown;
  quantity?: unknown;
  unit_points?: unknown;
  extra_quantity?: unknown;
  extra_unit_points?: unknown;
  declaration_points?: unknown;
  total_points?: unknown;
  references?: unknown;
  note?: unknown;
  status?: unknown;
  created_at?: unknown;
  created_by?: unknown;
  updated_at?: unknown;
  updated_by?: unknown;
  approved_at?: unknown;
  approved_by?: unknown;
  rejected_at?: unknown;
  rejected_by?: unknown;
  history_jsonb?: unknown;
  version?: unknown;
};

type ConfigDocumentRow = {
  document?: unknown;
};

const SETTINGS_KEY = 'kpi_adjustment_settings_v1';

const CREATE_KPI_ADJUSTMENTS_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS kpi_adjustments (' +
  'id TEXT PRIMARY KEY, ' +
  'month_start DATE NOT NULL, ' +
  'category TEXT NOT NULL, ' +
  'mode TEXT NULL, ' +
  'license_code TEXT NULL, ' +
  'staff_member_id TEXT NULL, ' +
  'team_id TEXT NULL, ' +
  "staff_name_snapshot TEXT NOT NULL DEFAULT '', " +
  "team_name_snapshot TEXT NOT NULL DEFAULT '', " +
  'tax_code TEXT NULL, ' +
  'company_name TEXT NULL, ' +
  'customer_id TEXT, customer_name TEXT, customer_tax_code TEXT, customer_kind TEXT, service_date DATE, ' +
  'beneficiary_tax_code TEXT, beneficiary_name TEXT, ' +
  'quantity NUMERIC(12,2) NOT NULL DEFAULT 0, ' +
  'unit_points NUMERIC(12,2) NOT NULL DEFAULT 0, ' +
  'extra_quantity NUMERIC(12,2) NULL, ' +
  'extra_unit_points NUMERIC(12,2) NULL, ' +
  'total_points NUMERIC(12,2) NOT NULL DEFAULT 0, ' +
  `"references" TEXT[] NOT NULL DEFAULT ARRAY[]::text[], ` +
  "note TEXT NOT NULL DEFAULT '', " +
  "status TEXT NOT NULL DEFAULT 'pending', " +
  'created_at TIMESTAMPTZ NOT NULL, ' +
  'created_by_account_id TEXT NULL, ' +
  'updated_at TIMESTAMPTZ NOT NULL, ' +
  'updated_by_account_id TEXT NULL, ' +
  'approved_at TIMESTAMPTZ NULL, ' +
  'approved_by_account_id TEXT NULL, ' +
  'rejected_at TIMESTAMPTZ NULL, ' +
  'rejected_by_account_id TEXT NULL, ' +
  `history_jsonb JSONB NOT NULL DEFAULT '[]'::jsonb` +
  ')';

const CREATE_KPI_ADJUSTMENTS_MONTH_STATUS_INDEX_SQL =
  'CREATE INDEX IF NOT EXISTS idx_kpi_adjustments_month_status ON kpi_adjustments(month_start, status)';

const ENSURE_VERSION_COLUMN_SQL =
  'ALTER TABLE kpi_adjustments ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1';

const CREATE_CONFIG_DOCUMENTS_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS config_documents (' +
  'config_key TEXT PRIMARY KEY, ' +
  `document JSONB NOT NULL DEFAULT '{}'::jsonb, ` +
  'updated_at TIMESTAMPTZ NOT NULL, ' +
  'updated_by_account_id TEXT NULL' +
  ')';

const READ_ADJUSTMENT_BY_ID_SQL =
  'SELECT ' +
  'id::text AS id, ' +
  "COALESCE(to_char(month_start, 'YYYY-MM'), '') AS month, " +
  "COALESCE(category, '') AS category, " +
  "COALESCE(mode, '') AS mode, " +
  "COALESCE(license_code, '') AS license_code, " +
  "COALESCE(staff_name_snapshot, '') AS staff_name, " +
  "COALESCE(team_name_snapshot, '') AS team_name, " +
  "COALESCE(tax_code, '') AS tax_code, " +
  "COALESCE(company_name, '') AS company_name, " +
  "customer_id, customer_name, customer_tax_code, customer_kind, to_char(service_date, 'YYYY-MM-DD') AS service_date, " +
  'beneficiary_tax_code, beneficiary_name, ' +
  'quantity, ' +
  'unit_points, ' +
  'extra_quantity, ' +
  'extra_unit_points, ' +
  'declaration_points, ' +
  'total_points, ' +
  'COALESCE("references", ARRAY[]::text[]) AS "references", ' +
  "COALESCE(note, '') AS note, " +
  "COALESCE(status, '') AS status, " +
  'created_at, ' +
  "COALESCE(created_by_account_id, '') AS created_by, " +
  'updated_at, ' +
  "COALESCE(updated_by_account_id, '') AS updated_by, " +
  'approved_at, ' +
  "COALESCE(approved_by_account_id, '') AS approved_by, " +
  'rejected_at, ' +
  "COALESCE(rejected_by_account_id, '') AS rejected_by, " +
  "COALESCE(history_jsonb, '[]'::jsonb) AS history_jsonb, " +
  'COALESCE(version, 1) AS version ' +
  'FROM kpi_adjustments ' +
  'WHERE id = $1 AND deleted_at IS NULL';

const READ_SERVICE_DUPLICATE_CANDIDATES_SQL = READ_ADJUSTMENT_BY_ID_SQL.replace(
  'WHERE id = $1 AND deleted_at IS NULL',
  "WHERE month_start=$1::date AND category=$2 AND id<>$3 AND deleted_at IS NULL AND status<>'rejected'",
);

const UPSERT_ADJUSTMENT_SQL =
  'INSERT INTO kpi_adjustments (' +
  'id, month_start, category, mode, license_code, staff_member_id, team_id, staff_name_snapshot, team_name_snapshot, ' +
  'tax_code, company_name, quantity, unit_points, extra_quantity, extra_unit_points, declaration_points, total_points, "references", note, ' +
  'status, created_at, created_by_account_id, updated_at, updated_by_account_id, approved_at, approved_by_account_id, ' +
  'rejected_at, rejected_by_account_id, history_jsonb, version, ' +
  'customer_id, customer_name, customer_tax_code, customer_kind, service_date, beneficiary_tax_code, beneficiary_name' +
  ') VALUES (' +
  '$1, $2::date, $3, $4, $5, $6, $7, $8, $9, ' +
  '$10, $11, $12, $13, $14, $15, $16, $17, $18::text[], $19, ' +
  '$20, $21::timestamptz, $22, $23::timestamptz, $24, $25::timestamptz, $26, ' +
  '$27::timestamptz, $28, $29::jsonb, $30, $31, $32, $33, $34, $35::date, $36, $37' +
  ') ON CONFLICT (id) DO UPDATE SET ' +
  'month_start = EXCLUDED.month_start, ' +
  'category = EXCLUDED.category, ' +
  'mode = EXCLUDED.mode, ' +
  'license_code = EXCLUDED.license_code, ' +
  'staff_member_id = EXCLUDED.staff_member_id, ' +
  'team_id = EXCLUDED.team_id, ' +
  'staff_name_snapshot = EXCLUDED.staff_name_snapshot, ' +
  'team_name_snapshot = EXCLUDED.team_name_snapshot, ' +
  'tax_code = EXCLUDED.tax_code, ' +
  'company_name = EXCLUDED.company_name, ' +
  'customer_id = EXCLUDED.customer_id, customer_name = EXCLUDED.customer_name, ' +
  'customer_tax_code = EXCLUDED.customer_tax_code, customer_kind = EXCLUDED.customer_kind, ' +
  'service_date = EXCLUDED.service_date, ' +
  'beneficiary_tax_code = EXCLUDED.beneficiary_tax_code, beneficiary_name = EXCLUDED.beneficiary_name, ' +
  'quantity = EXCLUDED.quantity, ' +
  'unit_points = EXCLUDED.unit_points, ' +
  'extra_quantity = EXCLUDED.extra_quantity, ' +
  'extra_unit_points = EXCLUDED.extra_unit_points, ' +
  'declaration_points = EXCLUDED.declaration_points, ' +
  'total_points = EXCLUDED.total_points, ' +
  `"references" = EXCLUDED."references", ` +
  'note = EXCLUDED.note, ' +
  'status = EXCLUDED.status, ' +
  'created_by_account_id = COALESCE(kpi_adjustments.created_by_account_id, EXCLUDED.created_by_account_id), ' +
  'updated_at = EXCLUDED.updated_at, ' +
  'updated_by_account_id = EXCLUDED.updated_by_account_id, ' +
  'approved_at = EXCLUDED.approved_at, ' +
  'approved_by_account_id = EXCLUDED.approved_by_account_id, ' +
  'rejected_at = EXCLUDED.rejected_at, ' +
  'rejected_by_account_id = EXCLUDED.rejected_by_account_id, ' +
  'history_jsonb = EXCLUDED.history_jsonb, ' +
  'version = EXCLUDED.version ' +
  'WHERE kpi_adjustments.version = $30 - 1 AND kpi_adjustments.deleted_at IS NULL';

const SOFT_DELETE_ADJUSTMENT_SQL =
  'UPDATE kpi_adjustments SET deleted_at = $2::timestamptz, deleted_by_account_id = $3, ' +
  'updated_at = $2::timestamptz, updated_by_account_id = $3, ' +
  "history_jsonb = COALESCE(history_jsonb, '[]'::jsonb) || $4::jsonb, version = version + 1 " +
  'WHERE id = $1 AND deleted_at IS NULL AND version = $5 RETURNING id, version';

const READ_SETTINGS_SQL =
  'SELECT document ' +
  'FROM config_documents ' +
  'WHERE config_key = $1';

const UPSERT_SETTINGS_SQL =
  'INSERT INTO config_documents (config_key, document, updated_at, updated_by_account_id) ' +
  'VALUES ($1, $2::jsonb, $3::timestamptz, $4) ' +
  'ON CONFLICT (config_key) DO UPDATE SET ' +
  'document = EXCLUDED.document, ' +
  'updated_at = EXCLUDED.updated_at, ' +
  'updated_by_account_id = EXCLUDED.updated_by_account_id';

// Một dòng/MST. Đọc lịch sử một lần cho cả lô Excel có nhiều ngày thực hiện.
const CUSTOMER_DIRECTORY_SQL = `
  WITH companies AS (
    SELECT DISTINCT ON (tax_code) tax_code, company_name
    FROM mst_assignments
    WHERE tax_code <> '' AND tax_code <> '9999999999998'
    ORDER BY tax_code, (valid_during @> CURRENT_DATE) DESC, lower(valid_during) DESC NULLS LAST, updated_at DESC
  ), history AS (
    SELECT tax_code, jsonb_agg(jsonb_build_object(
      'role', role, 'effectiveFrom', to_char(effective_from, 'YYYY-MM-DD'),
      'opensDeclarations', opens_declarations, 'handlesServices', handles_services,
      'agencyTaxCodes', array_remove(ARRAY[agency_tax_code] ||
        ARRAY(SELECT a->>'taxCode' FROM jsonb_array_elements(additional_agencies) a), NULL)
    ) ORDER BY effective_from DESC, revision DESC) AS versions
    FROM mst_commercial_roles GROUP BY tax_code
  ), links AS (
    SELECT b.tax_code, array_agg(DISTINCT a.tax_code) AS codes
    FROM tax_code_agency_bindings b
    JOIN tax_code_agency_binding_agents l ON l.binding_id = b.id
    JOIN customs_agencies a ON a.label_normalized = l.agent_name_normalized
    WHERE a.tax_code <> '' GROUP BY b.tax_code
  ), legacy_license_aliases AS (
    SELECT lower(trim(e->>'legacyAgency')) AS label_normalized, r.tax_code
    FROM kpi_rule_sets k
    CROSS JOIN LATERAL jsonb_array_elements(CASE
      WHEN jsonb_typeof(k.rules_jsonb#>'{license,exceptions}') = 'array'
      THEN k.rules_jsonb#>'{license,exceptions}' ELSE '[]'::jsonb END) e
    JOIN LATERAL (
      SELECT tax_code, role, opens_declarations, agency_tax_code, additional_agencies
      FROM mst_commercial_roles
      WHERE tax_code = replace(trim(e->>'taxCode'), '-', '')
        AND to_char(effective_from, 'YYYY-MM-DD') <= e->>'from'
      ORDER BY effective_from DESC, revision DESC LIMIT 1
    ) r ON r.opens_declarations AND (
      (e->>'scope' = 'direct' AND r.role = 'direct') OR
      (e->>'scope' = 'agency' AND r.role = 'via_agency' AND (
        r.agency_tax_code = replace(trim(e->>'agencyTaxCode'), '-', '') OR EXISTS (
          SELECT 1 FROM jsonb_array_elements(r.additional_agencies) party
          WHERE party->>'taxCode' = replace(trim(e->>'agencyTaxCode'), '-', '')
        )
      ))
    )
    WHERE k.is_active AND trim(e->>'legacyAgency') <> ''
  ), retired_labels AS (
    SELECT DISTINCT alias.label_normalized FROM legacy_license_aliases alias
    WHERE NOT EXISTS (
      SELECT 1 FROM tax_code_agency_binding_agents agent
      JOIN tax_code_agency_bindings binding ON binding.id = agent.binding_id
      WHERE agent.agent_name_normalized = alias.label_normalized AND NOT EXISTS (
        SELECT 1 FROM legacy_license_aliases confirmed
        WHERE confirmed.label_normalized = alias.label_normalized AND confirmed.tax_code = binding.tax_code
      )
    )
  )
  SELECT COALESCE('agency:' || a.id::text, 'mst:' || COALESCE(c.tax_code, s.tax_code)) AS id,
         COALESCE(n.full_name,a.label, NULLIF(c.company_name, ''), s.name, c.tax_code) AS name,
         COALESCE(c.tax_code, s.tax_code, a.tax_code, '') AS "taxCode",
         CASE WHEN a.id IS NOT NULL THEN 'agency' WHEN c.tax_code IS NULL THEN 'service' ELSE 'company' END AS kind,
         s.tax_code IS NOT NULL AS service,
         COALESCE(n.full_name,NULLIF(c.company_name, ''), s.name) AS "companyName",
         a.id::text AS "agencyId", COALESCE(n.full_name,a.full_name) AS "fullName",
         COALESCE(n.short_name,a.short_name) AS "shortName", a.label AS "hqLabel",
         c.tax_code IS NOT NULL AS "opensDeclarations",
         (s.tax_code IS NOT NULL OR a.id IS NOT NULL) AS "handlesServices",
         COALESCE(l.codes, '{}') AS "agencyTaxCodes", h.versions AS "roleHistory"
  FROM companies c FULL JOIN service_customers s ON c.tax_code = s.tax_code
  FULL JOIN customs_agencies a ON a.tax_code = COALESCE(c.tax_code, s.tax_code)
  LEFT JOIN partner_names n ON n.tax_code = COALESCE(c.tax_code, s.tax_code, a.tax_code)
  LEFT JOIN history h ON h.tax_code = COALESCE(c.tax_code, s.tax_code, a.tax_code)
  LEFT JOIN links l ON l.tax_code = COALESCE(c.tax_code, s.tax_code, a.tax_code)
  WHERE a.id IS NULL OR a.tax_code <> '' OR NOT EXISTS (
    SELECT 1 FROM retired_labels t WHERE t.label_normalized = a.label_normalized
  )
  UNION ALL
  SELECT 'unlisted:' || b.agent_name_normalized, min(b.agent_name), '', 'unlisted', FALSE,
         NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, '{}', NULL
  FROM tax_code_agency_binding_agents b
  WHERE b.agent_name_normalized <> '' AND NOT EXISTS (
    SELECT 1 FROM customs_agencies a WHERE a.label_normalized = b.agent_name_normalized
  ) AND NOT EXISTS (
    SELECT 1 FROM retired_labels t WHERE t.label_normalized = b.agent_name_normalized
  )
  GROUP BY b.agent_name_normalized
  ORDER BY name, id`;

export class PostgresKpiAdjustmentsStore implements KpiAdjustmentsStore {
  private initializationPromise: Promise<void> | null = null;

  constructor(
    private readonly pool: PoolLike,
    private readonly txClient: PgTransactionClient | null = null,
  ) {}

  private queryTarget(): PoolLike | PgTransactionClient {
    return this.txClient ?? this.pool;
  }

  async readCustomers(): Promise<ServiceCustomer[]> {
    const result = await this.queryTarget().query<ServiceCustomer>(CUSTOMER_DIRECTORY_SQL);
    return result.rows;
  }

  async insertServiceCustomer(taxCode: string, name: string, actor: string): Promise<boolean> {
    const result = await this.queryTarget().query(
      'INSERT INTO service_customers (tax_code, name, created_by) VALUES ($1, $2, $3) ON CONFLICT (tax_code) DO NOTHING',
      [taxCode, name, actor],
    );
    return result.rowCount === 1;
  }

  async runInTransaction<T>(work: (store: KpiAdjustmentsStore) => Promise<T>): Promise<T> {
    if (this.txClient) {
      return work(this);
    }
    await this.ensureInitialized();
    return withPgTransaction(this.pool, async (client) => {
      // Giữ phiên bản ô ổn định từ lúc đọc đến lúc lưu cả lô. Báo cáo vẫn có thể đọc phiếu.
      await client.query('LOCK TABLE kpi_adjustments IN SHARE ROW EXCLUSIVE MODE');
      const txStore = new PostgresKpiAdjustmentsStore(this.pool, client);
      txStore.initializationPromise = Promise.resolve();
      return work(txStore);
    });
  }

  async readAdjustmentById(id: string): Promise<KpiAdjustmentStoredRecord | null> {
    const normalizedId = `${id ?? ''}`.trim();
    if (!normalizedId) {
      return null;
    }

    await this.ensureInitialized();
    const result = await this.queryTarget().query<CanonicalAdjustmentRow>(READ_ADJUSTMENT_BY_ID_SQL, [normalizedId]);
    return normalizeCanonicalAdjustment(result.rows[0]);
  }

  async createAdjustment(record: KpiAdjustmentStoredRecord): Promise<KpiAdjustmentStoredRecord> {
    return this.writeAdjustment(record, false);
  }

  async updateAdjustment(record: KpiAdjustmentStoredRecord): Promise<KpiAdjustmentStoredRecord> {
    return this.writeAdjustment(record, true);
  }

  private async writeAdjustment(record: KpiAdjustmentStoredRecord, updating: boolean): Promise<KpiAdjustmentStoredRecord> {
    await this.ensureInitialized();
    if (record.customerId && record.status !== 'rejected') {
      if (!this.txClient) {
        // Cùng khóa với ghi phiếu theo lô. Hai yêu cầu đến cùng lúc chỉ một yêu cầu được ghi.
        return this.runInTransaction(store => updating ? store.updateAdjustment(record) : store.createAdjustment(record));
      }
      const existing = await this.txClient.query<CanonicalAdjustmentRow>(READ_SERVICE_DUPLICATE_CANDIDATES_SQL,
        [record.month + '-01', record.category, record.id]);
      for (const row of existing.rows) {
        const item = normalizeCanonicalAdjustment(row);
        if (item && item.id !== record.id && conflictsWithServiceSlip(item,record)) throw duplicateServiceSlipError();
      }
    }
    const result = await this.queryTarget().query(UPSERT_ADJUSTMENT_SQL, toUpsertParams(record));
    if (updating && result.rowCount === 0) {
      throw new Error('version_conflict');
    }
    return cloneRecord(record);
  }

  async softDeleteAdjustment(input: KpiAdjustmentSoftDeleteInput): Promise<KpiAdjustmentSoftDeleteResult> {
    await this.ensureInitialized();
    const run = async (client: PgTransactionClient) => {
      const result = await client.query<{ id?: unknown; version?: unknown }>(SOFT_DELETE_ADJUSTMENT_SQL, [
        input.id,
        input.deletedAt,
        input.actor,
        JSON.stringify([input.historyEntry]),
        input.expectedVersion,
      ]);
      const row = result.rows[0];
      if (!row) {
        throw new Error('version_conflict');
      }
      return {
        id: normalizeText(row.id) || input.id,
        deletedAt: input.deletedAt,
        deletedBy: input.actor,
        version: normalizeNumber(row.version) || input.expectedVersion + 1,
      };
    };
    if (this.txClient) {
      return run(this.txClient);
    }
    return withPgTransaction(this.pool, run);
  }

  async readSettings(): Promise<KpiAdjustmentSettingsDocument> {
    await this.ensureInitialized();
    const result = await this.pool.query<ConfigDocumentRow>(READ_SETTINGS_SQL, [SETTINGS_KEY]);
    if (!result.rows[0]) {
      return cloneAdjustmentSettings(createDefaultAdjustmentSettings());
    }

    return normalizeAdjustmentSettings(result.rows[0].document);
  }

  async writeSettings(settings: KpiAdjustmentSettingsDocument): Promise<KpiAdjustmentSettingsDocument> {
    const normalized = cloneAdjustmentSettings(settings);
    await this.ensureInitialized();
    await this.pool.query(UPSERT_SETTINGS_SQL, [
      SETTINGS_KEY,
      JSON.stringify(normalized),
      normalized.updatedAt ?? new Date().toISOString(),
      null,
    ]);

    return cloneAdjustmentSettings(normalized);
  }

  async readSlipCatalogDocument(): Promise<Record<string, unknown> | null> {
    await this.ensureInitialized();
    const result = await this.pool.query<ConfigDocumentRow>(READ_SETTINGS_SQL, [SLIP_CATALOG_CONFIG_KEY]);
    const doc = result.rows[0]?.document;
    return doc && typeof doc === 'object' && !Array.isArray(doc) ? (doc as Record<string, unknown>) : null;
  }

  async hasSlipCatalogDocument(): Promise<boolean> {
    const doc = await this.readSlipCatalogDocument();
    return Boolean(doc && typeof doc.version === 'number' && doc.version > 0);
  }

  async saveSlipCatalogDocument(payload: SlipCatalogSavePayload): Promise<void> {
    await this.ensureInitialized();
    await withPgTransaction(this.pool, async (client) => {
      await client.query(UPSERT_SETTINGS_SQL, [
        SLIP_CATALOG_CONFIG_KEY,
        JSON.stringify(payload.catalog),
        payload.savedAt,
        null,
      ]);
      await client.query(
        'INSERT INTO kpi_slip_catalog_versions (version, saved_at, saved_by, note, changes, snapshot) ' +
          'VALUES ($1, $2::timestamptz, $3, $4, $5::jsonb, $6::jsonb) ' +
          'ON CONFLICT (version) DO NOTHING',
        [
          payload.version,
          payload.savedAt,
          payload.savedBy,
          payload.note,
          JSON.stringify(payload.changes),
          JSON.stringify(payload.catalog),
        ],
      );
    });
  }

  async listSlipCatalogVersions(): Promise<SlipCatalogVersionSummary[]> {
    await this.ensureInitialized();
    const result = await this.pool.query<{
      version?: unknown;
      saved_at?: unknown;
      saved_by?: unknown;
      note?: unknown;
      changes?: unknown;
    }>(
      'SELECT version, saved_at, saved_by, note, changes FROM kpi_slip_catalog_versions ORDER BY version DESC',
    );
    return result.rows.map((row) => {
      const changes = Array.isArray(row.changes) ? row.changes : [];
      return {
        version: Number(row.version) || 0,
        savedAt: normalizeTimestamp(row.saved_at),
        savedBy: normalizeText(row.saved_by),
        note: normalizeText(row.note),
        changeCount: changes.length,
      };
    });
  }

  async readSlipCatalogVersion(version: number): Promise<SlipCatalogVersionDetail | null> {
    await this.ensureInitialized();
    const result = await this.pool.query<{
      version?: unknown;
      saved_at?: unknown;
      saved_by?: unknown;
      note?: unknown;
      changes?: unknown;
    }>('SELECT version, saved_at, saved_by, note, changes FROM kpi_slip_catalog_versions WHERE version = $1', [version]);
    const row = result.rows[0];
    if (!row) return null;
    const changes = Array.isArray(row.changes) ? row.changes.map((c) => String(c)) : [];
    return {
      version: Number(row.version) || 0,
      savedAt: normalizeTimestamp(row.saved_at),
      savedBy: normalizeText(row.saved_by),
      note: normalizeText(row.note),
      changes,
    };
  }

  async readSlipCatalogSnapshot(version: number): Promise<Record<string, unknown> | null> {
    await this.ensureInitialized();
    const result = await this.pool.query<{ snapshot?: unknown }>(
      'SELECT snapshot FROM kpi_slip_catalog_versions WHERE version = $1',
      [version],
    );
    const snap = result.rows[0]?.snapshot;
    return snap && typeof snap === 'object' && !Array.isArray(snap) ? (snap as Record<string, unknown>) : null;
  }

  async countSlipUsageByOptionKey(): Promise<Record<string, number>> {
    await this.ensureInitialized();
    const result = await this.pool.query<{ category?: unknown; license_code?: unknown; count?: unknown }>(
      'SELECT category, license_code, COUNT(*)::int AS count FROM kpi_adjustments WHERE deleted_at IS NULL GROUP BY category, license_code',
    );
    return mapUsageRowsToOptionKeys(result.rows);
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initializationPromise) {
      this.initializationPromise = initializeKpiAdjustmentsStorage(this.pool).catch((error) => {
        this.initializationPromise = null;
        throw error;
      });
    }

    await this.initializationPromise;
  }
}

async function initializeKpiAdjustmentsStorage(pool: PoolLike): Promise<void> {
  await pool.query(CREATE_KPI_ADJUSTMENTS_TABLE_SQL);
  await pool.query(CREATE_KPI_ADJUSTMENTS_MONTH_STATUS_INDEX_SQL);
  await pool.query(ENSURE_VERSION_COLUMN_SQL);
  await pool.query(CREATE_CONFIG_DOCUMENTS_TABLE_SQL);
  await pool.query(CREATE_SLIP_CATALOG_VERSIONS_TABLE_SQL);
}

function toUpsertParams(record: KpiAdjustmentStoredRecord): unknown[] {
  return [
    record.id,
    `${record.month}-01`,
    record.category,
    record.mode ?? null,
    record.licenseCode ?? null,
    null,
    null,
    record.staffName,
    record.teamName,
    record.taxCode ?? null,
    record.companyName ?? null,
    record.quantity,
    record.unitPoints,
    record.extraQuantity ?? null,
    record.extraUnitPoints ?? null,
    record.declarationPoints ?? null,
    record.totalPoints,
    Array.isArray(record.references) ? record.references.slice() : [],
    record.note,
    record.status,
    record.createdAt,
    record.createdBy ?? null,
    record.updatedAt,
    record.updatedBy ?? null,
    record.approvedAt ?? null,
    record.approvedBy ?? null,
    record.rejectedAt ?? null,
    record.rejectedBy ?? null,
    JSON.stringify(Array.isArray(record.history) ? record.history : []),
    record.version ?? 1,
    record.customerId ?? null,
    record.customerName ?? null,
    record.customerTaxCode ?? null,
    record.customerKind ?? null,
    record.serviceDate ?? null,
    record.beneficiaryTaxCode ?? null,
    record.beneficiaryName ?? null,
  ];
}

function normalizeCanonicalAdjustment(row: CanonicalAdjustmentRow | undefined): KpiAdjustmentStoredRecord | null {
  if (!row) {
    return null;
  }

  const id = normalizeText(row.id);
  const category = normalizeText(row.category);
  const month = normalizeText(row.month);
  if (!id || !category || !month) {
    return null;
  }

  return {
    id,
    category,
    month,
    status: normalizeStatus(row.status),
    staffName: normalizeText(row.staff_name),
    teamName: normalizeText(row.team_name),
    quantity: normalizeNumber(row.quantity),
    unitPoints: normalizeNumber(row.unit_points),
    totalPoints: normalizeNumber(row.total_points),
    references: normalizeStringArray(row.references),
    note: normalizeText(row.note),
    createdAt: normalizeTimestamp(row.created_at),
    updatedAt: normalizeTimestamp(row.updated_at),
    history: normalizeHistory(row.history_jsonb),
    mode: normalizeOptionalText(row.mode),
    licenseCode: normalizeOptionalText(row.license_code),
    companyName: normalizeOptionalText(row.company_name),
    customerId: normalizeOptionalText(row.customer_id),
    customerName: normalizeOptionalText(row.customer_name),
    customerTaxCode: normalizeOptionalText(row.customer_tax_code),
    customerKind: normalizeOptionalText(row.customer_kind),
    serviceDate: normalizeOptionalText(row.service_date),
    ...(row.beneficiary_tax_code ? {
      beneficiaryTaxCode: normalizeOptionalText(row.beneficiary_tax_code),
      beneficiaryName: normalizeOptionalText(row.beneficiary_name),
    } : {}),
    taxCode: normalizeOptionalText(row.tax_code),
    extraQuantity: normalizeOptionalNumber(row.extra_quantity),
    extraUnitPoints: normalizeOptionalNumber(row.extra_unit_points),
    declarationPoints: normalizeOptionalNumber(row.declaration_points),
    createdBy: normalizeOptionalText(row.created_by),
    updatedBy: normalizeOptionalText(row.updated_by),
    approvedAt: normalizeTimestamp(row.approved_at) || undefined,
    approvedBy: normalizeOptionalText(row.approved_by),
    rejectedAt: normalizeTimestamp(row.rejected_at) || undefined,
    rejectedBy: normalizeOptionalText(row.rejected_by),
    version: normalizeNumber(row.version) || 1,
  };
}

function cloneRecord(record: KpiAdjustmentStoredRecord): KpiAdjustmentStoredRecord {
  return {
    ...record,
    references: Array.isArray(record.references) ? record.references.slice() : [],
    history: Array.isArray(record.history) ? record.history.slice() : [],
  };
}

function normalizeText(value: unknown): string {
  return `${value ?? ''}`.trim();
}

function normalizeOptionalText(value: unknown): string | undefined {
  const normalized = normalizeText(value);
  return normalized || undefined;
}

// `pg` returns TIMESTAMPTZ as `Date`; `${date}` is not valid input for
// `$n::timestamptz` (22007) when the record is written back, so emit ISO-8601.
function normalizeTimestamp(value: unknown): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }

  const raw = normalizeText(value);
  if (!raw) {
    return '';
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
}

function normalizeNumber(value: unknown): number {
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : 0;
}

function normalizeOptionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : undefined;
}

function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeText(entry)).filter(Boolean);
  }

  if (typeof value !== 'string' || !value.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map((entry) => normalizeText(entry)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function normalizeHistory(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value.slice();
  }

  if (typeof value !== 'string' || !value.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeStatus(value: unknown): KpiAdjustmentStoredRecord['status'] {
  const normalized = normalizeText(value).toLowerCase();
  if (normalized === 'approved' || normalized === 'rejected') {
    return normalized;
  }
  return 'pending';
}
