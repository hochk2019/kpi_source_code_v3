import { slipOptionKeyOf } from '../../../../packages/domain/src/slipPoints.js';

export const SLIP_CATALOG_CONFIG_KEY = 'kpi_slip_catalog_v1';

export const SLIP_CATALOG_INIT_NOTE = 'Khởi tạo từ danh mục hiện có';

export const CREATE_SLIP_CATALOG_VERSIONS_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS kpi_slip_catalog_versions (' +
  'version INTEGER PRIMARY KEY, ' +
  'saved_at TIMESTAMPTZ NOT NULL, ' +
  'saved_by TEXT NOT NULL, ' +
  "note TEXT NOT NULL DEFAULT '', " +
  "changes JSONB NOT NULL, " +
  'snapshot JSONB NOT NULL' +
  ')';

export type SlipCatalogVersionSummary = {
  version: number;
  savedAt: string;
  savedBy: string;
  note: string;
  changeCount: number;
};

export type SlipCatalogSavePayload = {
  catalog: Record<string, unknown>;
  version: number;
  savedAt: string;
  savedBy: string;
  note: string;
  changes: string[];
};

export function mapUsageRowsToOptionKeys(
  rows: { category?: unknown; license_code?: unknown; count?: unknown }[],
): Record<string, number> {
  const usage: Record<string, number> = {};
  for (const row of rows) {
    const category = typeof row.category === 'string' ? row.category : '';
    const licenseCode = typeof row.license_code === 'string' ? row.license_code : '';
    const optionKey = slipOptionKeyOf(category, licenseCode) || category;
    if (!optionKey) continue;
    const count = Number(row.count);
    usage[optionKey] = (usage[optionKey] ?? 0) + (Number.isFinite(count) ? count : 0);
  }
  return usage;
}