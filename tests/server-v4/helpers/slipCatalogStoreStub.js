import { vi } from 'vitest';

import { slipOptionKeyOf } from '../../../packages/domain/src/slipPoints.js';

/** Stub catalog persistence on mock KpiAdjustmentsStore (slip-type-catalog Lô S). */
export function slipCatalogStoreStub(getRecords = () => []) {
  let catalogDoc = null;
  const catalogVersions = [];
  const clone = (v) => structuredClone(v);

  return {
    readSlipCatalogDocument: vi.fn(async () => (catalogDoc ? clone(catalogDoc) : null)),
    hasSlipCatalogDocument: vi.fn(async () => Boolean(catalogDoc?.version > 0)),
    saveSlipCatalogDocument: vi.fn(async (payload) => {
      catalogDoc = clone(payload.catalog);
      if (!catalogVersions.some((v) => v.version === payload.version)) {
        catalogVersions.push({
          version: payload.version,
          savedAt: payload.savedAt,
          savedBy: payload.savedBy,
          note: payload.note,
          changes: payload.changes.slice(),
          snapshot: clone(payload.catalog),
        });
      }
    }),
    listSlipCatalogVersions: vi.fn(async () =>
      catalogVersions
        .slice()
        .sort((a, b) => b.version - a.version)
        .map((entry) => ({
          version: entry.version,
          savedAt: entry.savedAt,
          savedBy: entry.savedBy,
          note: entry.note,
          changeCount: entry.changes.length,
        })),
    ),
    readSlipCatalogVersion: vi.fn(async (version) => {
      const entry = catalogVersions.find((v) => v.version === version);
      if (!entry) return null;
      return {
        version: entry.version,
        savedAt: entry.savedAt,
        savedBy: entry.savedBy,
        note: entry.note,
        changes: entry.changes.slice(),
      };
    }),
    readSlipCatalogSnapshot: vi.fn(async (version) => {
      const entry = catalogVersions.find((v) => v.version === version);
      return entry ? clone(entry.snapshot) : null;
    }),
    countSlipUsageByOptionKey: vi.fn(async () => {
      const usage = {};
      for (const record of getRecords()) {
        if (record?.deletedAt) continue;
        const key = slipOptionKeyOf(record.category, record.licenseCode) || record.category;
        usage[key] = (usage[key] ?? 0) + 1;
      }
      return usage;
    }),
  };
}