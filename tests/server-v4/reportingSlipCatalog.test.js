import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildDefaultSlipCatalog, normalizeSlipCatalog } from '../../packages/domain/src/slipCatalog.js';
import { createDefaultKpiRuleCollection } from '../../server-v4/src/modules/kpi-rules/kpiRuleDefaults.ts';
import { ReportingRepository } from '../../server-v4/src/modules/reporting/ReportingRepository.ts';
import { ReportingService } from '../../server-v4/src/modules/reporting/reportingService.ts';

function createProjectionPersistence() {
  const store = new Map();
  return {
    readValue: async (key) => store.get(key) ?? null,
    writeValue: async (key, value) => {
      store.set(key, value);
    },
    deleteValue: async (key) => {
      store.delete(key);
    },
    readScheduleEntries: async () => [],
    readMonthlyAggregateEntries: async () => [],
    readJobRunEntries: async () => [],
  };
}

function catalogWithRenamedMisc() {
  return normalizeSlipCatalog({
    ...buildDefaultSlipCatalog({}),
    version: 1,
    types: buildDefaultSlipCatalog({}).types.map((t) =>
      t.key === 'support_misc' ? { ...t, name: 'Hỗ trợ việc khác' } : t,
    ),
  });
}

function catalogWithCustomTraining() {
  const base = buildDefaultSlipCatalog({});
  return normalizeSlipCatalog({
    ...base,
    version: 1,
    groups: [
      ...base.groups,
      { key: 'training-custom', name: 'Đào tạo', order: 50, system: false },
    ],
    types: [
      ...base.types,
      {
        key: 'custom-x',
        category: 'custom-x',
        group: 'training-custom',
        name: 'Loại thử',
        kind: 'quantity',
        unit: 1,
        extraUnit: null,
        licenseCode: null,
        needsDeclaration: false,
        fault: 'staff',
        noteRequired: false,
        deductDeclarationPoints: false,
        system: false,
        status: 'active',
        order: 200,
        aliases: [],
      },
    ],
  });
}

function createReaders({ adjustments = [], slipCatalogReader } = {}) {
  return {
    adjustmentsReader: {
      readAdjustmentRows: async () => adjustments,
    },
    declarationsReader: {
      readDeclarationRows: async () => [],
    },
    kpiRulesReader: {
      readRuleCollection: async () => createDefaultKpiRuleCollection(),
    },
    teamsReader: {
      readTeamRoster: async () => ({ version: 1, teams: [] }),
    },
    slipCatalogReader,
  };
}

describe('báo cáo KPI nối danh mục loại phiếu (lô N)', () => {
  let projections;

  beforeEach(() => {
    projections = createProjectionPersistence();
  });

  it('N1: view dùng nhãn và nhóm từ danh mục (support_misc đổi tên)', async () => {
    let catalogDoc = catalogWithRenamedMisc();
    const slipCatalogReader = {
      hasSlipCatalogDocument: vi.fn(async () => true),
      readSlipCatalogDocument: vi.fn(async () => catalogDoc),
    };
    const repository = new ReportingRepository(projections, createReaders({
      adjustments: [
        {
          id: 'a1',
          category: 'support_misc',
          month: '2026-11',
          status: 'approved',
          staffName: 'Lan',
          teamName: 'T1',
          quantity: 1,
          totalPoints: 1,
        },
      ],
      slipCatalogReader,
    }));
    const service = new ReportingService(repository);

    const response = await service.getView({ from: '2026-11-01', to: '2026-11-30' });
    const row = response.summary.adjustments.list.find((e) => e.category === 'support_misc');

    expect(row.label).toBe('Hỗ trợ (hỗ trợ việc khác)');
    expect(row.groupKey).toBe('support');
    expect(row.groupLabel).toBe('Hỗ trợ');
    expect(row.optionKey).toBe('support_misc');
  });

  it('N2: loại tự tạo custom-x fault staff trong nhóm Đào tạo', async () => {
    const catalogDoc = catalogWithCustomTraining();
    const repository = new ReportingRepository(projections, createReaders({
      adjustments: [
        {
          id: 'a2',
          category: 'custom-x',
          month: '2026-11',
          status: 'approved',
          staffName: 'Lan',
          teamName: 'T1',
          quantity: 1,
          totalPoints: 1,
        },
      ],
      slipCatalogReader: {
        hasSlipCatalogDocument: async () => true,
        readSlipCatalogDocument: async () => catalogDoc,
      },
    }));
    const service = new ReportingService(repository);

    const response = await service.getView({ from: '2026-11-01', to: '2026-11-30' });
    const row = response.summary.adjustments.list.find((e) => e.category === 'custom-x');

    expect(row.fault).toBe('staff');
    expect(row.groupLabel).toBe('Đào tạo');
    expect(row.optionKey).toBe('custom-x');
  });

  it('N3: không có document danh mục — label legacy, không groupKey', async () => {
    const repository = new ReportingRepository(projections, createReaders({
      adjustments: [
        {
          id: 'a1',
          category: 'support_misc',
          month: '2026-11',
          status: 'approved',
          staffName: 'Lan',
          teamName: 'T1',
          quantity: 1,
          totalPoints: 1,
        },
      ],
      slipCatalogReader: {
        hasSlipCatalogDocument: async () => false,
        readSlipCatalogDocument: async () => null,
      },
    }));
    const service = new ReportingService(repository);

    const response = await service.getView({ from: '2026-11-01', to: '2026-11-30' });
    const row = response.summary.adjustments.list.find((e) => e.category === 'support_misc');

    expect(row.label).toBe('Hỗ trợ khác');
    expect(row.groupKey).toBeUndefined();
  });

  it('N4: module báo cáo không ghi danh mục', async () => {
    const hasSlipCatalogDocument = vi.fn(async () => false);
    const readSlipCatalogDocument = vi.fn(async () => null);
    const repository = new ReportingRepository(projections, createReaders({
      adjustments: [],
      slipCatalogReader: { hasSlipCatalogDocument, readSlipCatalogDocument },
    }));
    const service = new ReportingService(repository);

    await service.getView({ from: '2026-11-01', to: '2026-11-30' });

    expect(hasSlipCatalogDocument).toHaveBeenCalled();
    expect(readSlipCatalogDocument).not.toHaveBeenCalled();
    expect(await hasSlipCatalogDocument()).toBe(false);
  });
});