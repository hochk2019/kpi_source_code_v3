// admin-area-upgrade B2 (design 6.2): nguon export — mang payload.entries trong
// row reporting_projections 'kpi_reporting_export_audit_v1' (writer reportingRuntime.ts).
// Nguon bo nho: bung entries, loc/sort trong bo nho.

import type { LogItem } from '../logMerge.js';
import {
  applyMemoryFilters,
  filterMemoryItemsByCursor,
  resolveActorName,
  sortMemoryItemsNewestFirst,
  type LogSource,
  type Queryable,
} from './index.js';

export const EXPORT_AUDIT_PROJECTION_KEY = 'kpi_reporting_export_audit_v1';

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export type ExportLogItem = LogItem & { searchText?: string };

export function mapExportEntry(entry: Record<string, unknown>, accountNames: ReadonlyMap<string, string>): ExportLogItem {
  const actor = text(entry.username) || null;
  return {
    id: `export:${text(entry.id)}`,
    at: text(entry.createdAt),
    actor,
    actorName: resolveActorName(actor, accountNames),
    area: 'export',
    areaLabel: 'Xuất báo cáo',
    summary: `Xuất Excel ${text(entry.filename)}`,
    subject: { label: 'Báo cáo KPI', href: '?tab=reports' },
    searchText: JSON.stringify(entry),
  };
}

export function createExportSource(pool: Queryable): LogSource {
  return {
    id: 'export',
    areas: ['export'],
    async fetchPage({ before, limit, filters }) {
      const result = await pool.query(
        'SELECT projection_key, payload FROM reporting_projections WHERE projection_key = $1',
        [EXPORT_AUDIT_PROJECTION_KEY],
      );
      const accountNames = filters.accountNames ?? new Map<string, string>();
      const items: ExportLogItem[] = [];
      for (const row of result.rows) {
        const payload = asObject(row.payload);
        const entries = Array.isArray(payload.entries) ? payload.entries : [];
        for (const entry of entries) {
          if (entry && typeof entry === 'object') {
            items.push(mapExportEntry(entry as Record<string, unknown>, accountNames));
          }
        }
      }
      const filtered = applyMemoryFilters(filterMemoryItemsByCursor(items, before), filters);
      return sortMemoryItemsNewestFirst(filtered).slice(0, Math.max(0, limit));
    },
  };
}
