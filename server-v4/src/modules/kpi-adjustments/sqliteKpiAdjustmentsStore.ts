import Database from 'better-sqlite3';
import {
  ensureSqliteKvStore,
  readAdjustmentRowsSnapshot,
  writeAdjustmentRowsSnapshot,
} from '@kpi/backend-shared/persistence';

import {
  cloneAdjustmentSettings,
  createDefaultAdjustmentSettings,
  normalizeAdjustmentSettings,
  type KpiAdjustmentSettingsDocument,
  type KpiAdjustmentSoftDeleteResult,
  type KpiAdjustmentStoredRecord,
  type KpiAdjustmentsStore,
  type SlipCatalogSavePayload,
  type SlipCatalogVersionDetail,
  type SlipCatalogVersionSummary,
} from './kpiAdjustmentsStore.js';
import { KpiAdjustmentsHttpError } from './kpiAdjustmentsService.js';
import { SLIP_CATALOG_CONFIG_KEY } from './slipCatalogStoreShared.js';
import { slipOptionKeyOf } from '../../../../packages/domain/src/slipPoints.js';

const LEGACY_ADJUSTMENTS_KEY = 'kpi_adjustments_v1';
const LEGACY_SETTINGS_KEY = 'kpi_adjustment_settings_v1';

const CREATE_SQLITE_CATALOG_VERSIONS_SQL =
  'CREATE TABLE IF NOT EXISTS kpi_slip_catalog_versions (' +
  'version INTEGER PRIMARY KEY, ' +
  'saved_at TEXT NOT NULL, ' +
  'saved_by TEXT NOT NULL, ' +
  "note TEXT NOT NULL DEFAULT '', " +
  'changes TEXT NOT NULL, ' +
  'snapshot TEXT NOT NULL' +
  ')';

export class SqliteKpiAdjustmentsStore implements KpiAdjustmentsStore {
  private transactionDatabase?: Database;

  constructor(private readonly dbFile: string) {}

  async readAdjustmentById(id: string): Promise<KpiAdjustmentStoredRecord | null> {
    const normalizedId = `${id ?? ''}`.trim();
    if (!normalizedId) {
      return null;
    }

    return this.withDatabase((database) => {
      const rows = this.readAdjustmentRows(database);
      return rows.find((entry) => entry.id === normalizedId) ?? null;
    });
  }

  async createAdjustment(record: KpiAdjustmentStoredRecord): Promise<KpiAdjustmentStoredRecord> {
    return this.withDatabase((database) => {
      const rows = this.readAdjustmentRows(database);
      rows.unshift(cloneRecord(record));
      this.writeAdjustmentRows(database, rows);
      return cloneRecord(record);
    });
  }

  async updateAdjustment(record: KpiAdjustmentStoredRecord): Promise<KpiAdjustmentStoredRecord> {
    return this.withDatabase((database) => {
      const rows = this.readAdjustmentRows(database);
      const index = rows.findIndex((entry) => entry.id === record.id);
      if (index < 0) {
        throw new Error(`KPI adjustment "${record.id}" was not found in sqlite store.`);
      }

      // Giống kho PostgreSQL: bản ghi gửi lên mang phiên bản mới, chỉ ghi khi kho còn đúng phiên bản trước đó.
      const nextVersion = record.version ?? 1;
      const currentVersion = rows[index].version ?? 1;
      if (currentVersion !== nextVersion - 1) {
        throw new Error('version_conflict');
      }

      rows[index] = cloneRecord(record);
      this.writeAdjustmentRows(database, rows);
      return cloneRecord(record);
    });
  }

  // KT-11: chế độ SQLite dự phòng chưa hỗ trợ xóa mềm; báo rõ thay vì báo thành công giả.
  async softDeleteAdjustment(): Promise<KpiAdjustmentSoftDeleteResult> {
    throw new KpiAdjustmentsHttpError(
      501,
      'persistence_unsupported',
      'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ xóa phiếu điểm.',
    );
  }

  async readSettings(): Promise<KpiAdjustmentSettingsDocument> {
    return this.withDatabase((database) => {
      this.ensureKvStore(database);
      const row = database.prepare('SELECT value FROM kv_store WHERE key = ?').get(LEGACY_SETTINGS_KEY) as
        | { value?: string | null }
        | undefined;
      if (!row?.value) {
        return cloneAdjustmentSettings(createDefaultAdjustmentSettings());
      }

      try {
        return normalizeAdjustmentSettings(JSON.parse(row.value));
      } catch {
        return cloneAdjustmentSettings(createDefaultAdjustmentSettings());
      }
    });
  }

  async writeSettings(settings: KpiAdjustmentSettingsDocument): Promise<KpiAdjustmentSettingsDocument> {
    const normalized = cloneAdjustmentSettings(settings);

    return this.withDatabase((database) => {
      this.ensureKvStore(database);
      database
        .prepare(
          'INSERT INTO kv_store (key, value) VALUES (?, ?) ' +
            'ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        )
        .run(LEGACY_SETTINGS_KEY, JSON.stringify(normalized));

      return cloneAdjustmentSettings(normalized);
    });
  }

  async readSlipCatalogDocument(): Promise<Record<string, unknown> | null> {
    return this.withDatabase((database) => {
      this.ensureKvStore(database);
      const row = database.prepare('SELECT value FROM kv_store WHERE key = ?').get(SLIP_CATALOG_CONFIG_KEY) as
        | { value?: string | null }
        | undefined;
      if (!row?.value) return null;
      try {
        const parsed = JSON.parse(row.value);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    });
  }

  async hasSlipCatalogDocument(): Promise<boolean> {
    const doc = await this.readSlipCatalogDocument();
    return Boolean(doc && typeof doc.version === 'number' && (doc.version as number) > 0);
  }

  async saveSlipCatalogDocument(payload: SlipCatalogSavePayload): Promise<void> {
    return this.withDatabase((database) => {
      this.ensureCatalogTables(database);
      database
        .prepare(
          'INSERT INTO kv_store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        )
        .run(SLIP_CATALOG_CONFIG_KEY, JSON.stringify(payload.catalog));
      database
        .prepare(
          'INSERT OR IGNORE INTO kpi_slip_catalog_versions (version, saved_at, saved_by, note, changes, snapshot) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run(
          payload.version,
          payload.savedAt,
          payload.savedBy,
          payload.note,
          JSON.stringify(payload.changes),
          JSON.stringify(payload.catalog),
        );
    });
  }

  async listSlipCatalogVersions(): Promise<SlipCatalogVersionSummary[]> {
    return this.withDatabase((database) => {
      this.ensureCatalogTables(database);
      const rows = database
        .prepare(
          'SELECT version, saved_at, saved_by, note, changes FROM kpi_slip_catalog_versions ORDER BY version DESC',
        )
        .all() as Array<Record<string, unknown>>;
      return rows.map((row) => {
        let changes: unknown[] = [];
        try {
          changes = JSON.parse(String(row.changes ?? '[]'));
        } catch {
          changes = [];
        }
        return {
          version: Number(row.version) || 0,
          savedAt: String(row.saved_at ?? ''),
          savedBy: String(row.saved_by ?? ''),
          note: String(row.note ?? ''),
          changeCount: Array.isArray(changes) ? changes.length : 0,
        };
      });
    });
  }

  async readSlipCatalogVersion(version: number): Promise<SlipCatalogVersionDetail | null> {
    return this.withDatabase((database) => {
      this.ensureCatalogTables(database);
      const row = database
        .prepare('SELECT version, saved_at, saved_by, note, changes FROM kpi_slip_catalog_versions WHERE version = ?')
        .get(version) as Record<string, unknown> | undefined;
      if (!row) return null;
      let changes: string[] = [];
      try {
        const parsed = JSON.parse(String(row.changes ?? '[]'));
        changes = Array.isArray(parsed) ? parsed.map((c) => String(c)) : [];
      } catch {
        changes = [];
      }
      return {
        version: Number(row.version) || 0,
        savedAt: String(row.saved_at ?? ''),
        savedBy: String(row.saved_by ?? ''),
        note: String(row.note ?? ''),
        changes,
      };
    });
  }

  async readSlipCatalogSnapshot(version: number): Promise<Record<string, unknown> | null> {
    return this.withDatabase((database) => {
      this.ensureCatalogTables(database);
      const row = database
        .prepare('SELECT snapshot FROM kpi_slip_catalog_versions WHERE version = ?')
        .get(version) as Record<string, unknown> | undefined;
      if (!row?.snapshot) return null;
      try {
        const parsed = JSON.parse(String(row.snapshot));
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    });
  }

  async runInTransaction<T>(work: (store: KpiAdjustmentsStore) => Promise<T>): Promise<T> {
    if (this.transactionDatabase) return work(this);
    const database = new Database(this.dbFile);
    try {
      database.exec('BEGIN IMMEDIATE');
      const scopedStore = new SqliteKpiAdjustmentsStore(this.dbFile);
      scopedStore.transactionDatabase = database;
      try {
        const result = await work(scopedStore);
        database.exec('COMMIT');
        return result;
      } catch (error) {
        try {
          database.exec('ROLLBACK');
        } catch {
          // Giữ lỗi gốc nếu SQLite đã tự hoàn tác do lỗi ghi.
        }
        throw error;
      }
    } finally {
      database.close();
    }
  }

  async countSlipUsageByOptionKey(): Promise<Record<string, number>> {
    const rows = await this.withDatabase((database) => this.readAdjustmentRows(database));
    const usage: Record<string, number> = {};
    for (const row of rows) {
      if (row.deletedAt) continue;
      const optionKey = slipOptionKeyOf(row.category, row.licenseCode) || row.category;
      usage[optionKey] = (usage[optionKey] ?? 0) + 1;
    }
    return usage;
  }

  private readAdjustmentRows(database: Database): KpiAdjustmentStoredRecord[] {
    const rows = readAdjustmentRowsSnapshot(database);
    if (!Array.isArray(rows)) {
      return [];
    }

    return rows
      .map((entry) => normalizeStoredRecord(entry))
      .filter((entry): entry is KpiAdjustmentStoredRecord => Boolean(entry));
  }

  private writeAdjustmentRows(database: Database, rows: readonly KpiAdjustmentStoredRecord[]): void {
    const snapshot = rows.map((entry) => cloneRecord(entry));
    const updatedAt = new Date().toISOString();

    writeAdjustmentRowsSnapshot(database, snapshot, { updatedAt });
    this.ensureKvStore(database);
    database
      .prepare(
        'INSERT INTO kv_store (key, value) VALUES (?, ?) ' +
          'ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      )
      .run(LEGACY_ADJUSTMENTS_KEY, JSON.stringify(snapshot));
  }

  private ensureKvStore(database: Database): void {
    ensureSqliteKvStore(database);
  }

  private ensureCatalogTables(database: Database): void {
    this.ensureKvStore(database);
    database.exec(CREATE_SQLITE_CATALOG_VERSIONS_SQL);
  }

  private withDatabase<T>(work: (database: Database) => T): T {
    if (this.transactionDatabase) return work(this.transactionDatabase);
    const database = new Database(this.dbFile);

    try {
      return work(database);
    } finally {
      database.close();
    }
  }
}

function normalizeStoredRecord(value: unknown): KpiAdjustmentStoredRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const id = normalizeText(record.id);
  const category = normalizeText(record.category);
  const month = normalizeText(record.month);
  const status = normalizeStatus(record.status);

  if (!id || !category || !month) {
    return null;
  }

  return {
    ...record,
    id,
    category,
    month,
    status,
    staffName: normalizeText(record.staffName ?? record.staff_name ?? record.staff),
    teamName: normalizeText(record.teamName ?? record.team_name ?? record.team),
    quantity: normalizeNumber(record.quantity, 0),
    unitPoints: normalizeNumber(record.unitPoints ?? record.unit_points, 0),
    totalPoints: normalizeNumber(record.totalPoints ?? record.total_points, 0),
    references: normalizeStringArray(record.references),
    note: normalizeText(record.note),
    createdAt: normalizeText(record.createdAt ?? record.created_at),
    updatedAt: normalizeText(record.updatedAt ?? record.updated_at),
    history: Array.isArray(record.history) ? record.history.slice() : [],
    mode: normalizeOptionalText(record.mode),
    licenseCode: normalizeOptionalText(record.licenseCode ?? record.license_code),
    companyName: normalizeOptionalText(record.companyName ?? record.company_name),
    taxCode: normalizeOptionalText(record.taxCode ?? record.tax_code),
    extraQuantity: normalizeOptionalNumber(record.extraQuantity ?? record.extra_quantity),
    extraUnitPoints: normalizeOptionalNumber(record.extraUnitPoints ?? record.extra_unit_points),
    declarationPoints: normalizeOptionalNumber(record.declarationPoints ?? record.declaration_points),
    createdBy: normalizeOptionalText(record.createdBy ?? record.created_by),
    updatedBy: normalizeOptionalText(record.updatedBy ?? record.updated_by),
    approvedAt: normalizeOptionalText(record.approvedAt ?? record.approved_at),
    approvedBy: normalizeOptionalText(record.approvedBy ?? record.approved_by),
    rejectedAt: normalizeOptionalText(record.rejectedAt ?? record.rejected_at),
    rejectedBy: normalizeOptionalText(record.rejectedBy ?? record.rejected_by),
    version: normalizeNumber(record.version, 1) || 1,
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

function normalizeNumber(value: unknown, fallback: number): number {
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : fallback;
}

function normalizeOptionalNumber(value: unknown): number | undefined {
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : undefined;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((entry) => normalizeText(entry)).filter(Boolean);
}

function normalizeStatus(value: unknown): KpiAdjustmentStoredRecord['status'] {
  const normalized = normalizeText(value).toLowerCase();
  if (normalized === 'approved' || normalized === 'rejected') {
    return normalized;
  }
  return 'pending';
}
