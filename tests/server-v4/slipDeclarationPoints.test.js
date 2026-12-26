import { describe, expect, it, vi } from 'vitest';

import { computeKPI, DEFAULT_RULES } from '../../packages/domain/src/reportingKpiComputation.js';
import { buildReportData } from '../../packages/domain/src/reportingLegacyMath.js';
import { kpiPointsForDeclarationRow } from '../../packages/domain/src/slipDeclarationKpi.js';
import { createDefaultAdjustmentSettings } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsStore.ts';
import { KpiAdjustmentsService } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsService.ts';
import { PostgresKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/postgresKpiAdjustmentsStore.ts';
import { migration030 } from '../../server-v4/src/migration/files/030_slip_declaration_points.ts';
import { allMigrations } from '../../server-v4/src/migration/files/index.ts';
import { sanitizeAdjustment } from '../../server-v4/src/modules/kpi-adjustments/KpiAdjustmentsRepository.ts';
import { createDeclarationPageService } from '../../server-v4/src/modules/declarations/declarationPageService.ts';
import { planImportRows } from '../../server-v4/src/modules/kpi-adjustments/slipImport.ts';
import { buildTeamTimeline } from '../../packages/domain/src/teamTimeline.js';
import { LEAD, MANAGER, ROSTER, TODAY } from './helpers/slipFixtures.js';
import { slipCatalogStoreStub } from './helpers/slipCatalogStoreStub.js';

const channelRulesBody = {
  ...DEFAULT_RULES,
  bonuses: {
    ...DEFAULT_RULES.bonuses,
    channel: { enabled: true, xanh: 0, vang: 0.5, do: 0.9 },
  },
};

function ruleCollection(overrides = {}) {
  return {
    activeId: 'r1',
    sets: [{ id: 'r1', name: 'Test', ...channelRulesBody }],
    timeline: [{ effectiveFrom: null, rules: channelRulesBody }],
    ...overrides,
  };
}

const DECL_08 = {
  so_tk: '106712345670',
  date: '2026-11-05',
  loai_hinh: 'E11',
  muc_hang: 1,
  customs_channel: 'vang',
};

const DECL_12 = {
  so_tk: '206712345671',
  date: '2026-11-06',
  loai_hinh: 'E11',
  muc_hang: 1,
  customs_channel: 'do',
};

function createStore() {
  const rows = new Map();
  const settings = createDefaultAdjustmentSettings();
  return {
    rows,
    readAdjustmentById: vi.fn(async (id) => rows.get(id) ?? null),
    createAdjustment: vi.fn(async (record) => {
      rows.set(record.id, structuredClone(record));
      return structuredClone(record);
    }),
    updateAdjustment: vi.fn(async (record) => {
      rows.set(record.id, structuredClone(record));
      return structuredClone(record);
    }),
    readSettings: vi.fn(async () => structuredClone(settings)),
    writeSettings: vi.fn(async (next) => next),
    softDeleteAdjustment: vi.fn(),
    ...slipCatalogStoreStub(() => [...rows.values()]),
  };
}

function createService(store, declarations = [], rules = ruleCollection()) {
  return new KpiAdjustmentsService(
    {
      listAdjustments: async () => [...store.rows.values()],
    },
    store,
    {
      readRoster: async () => ROSTER,
      readDeclarations: async () => declarations,
      readKpiRuleCollection: async () => rules,
      now: () => new Date(`${TODAY}T12:00:00Z`),
    },
  );
}

describe('Lô L — kpiPointsForDeclarationRow', () => {
  it('L2: tờ E11 vàng cho 0,8 điểm với quy tắc mẫu', () => {
    expect(kpiPointsForDeclarationRow(DECL_08, ruleCollection().timeline, channelRulesBody)).toBe(0.8);
    expect(computeKPI(DECL_08, channelRulesBody)).toBe(0.8);
  });
});

describe('Lô L — resolveSlipFields + service', () => {
  it('L2: cancel_staff một tờ 0,8 → unit −1,5, declaration 0,8, total −2,3', async () => {
    const store = createStore();
    const result = await createService(store, [DECL_08]).createAdjustment(LEAD, {
      optionKey: 'cancel_staff',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['106712345670'],
      note: 'Huỷ sai',
    });
    expect(result).toMatchObject({
      unitPoints: -1.5,
      quantity: 1,
      declarationPoints: 0.8,
      totalPoints: -2.3,
    });
  });

  it('L3: hai tờ 0,8 và 1,2 → quantity 2, declaration 2, total −5', async () => {
    const store = createStore();
    const result = await createService(store, [DECL_08, DECL_12]).createAdjustment(LEAD, {
      optionKey: 'cancel_staff',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['106712345670', '206712345671'],
      note: 'Huỷ hai tờ',
    });
    expect(result).toMatchObject({
      quantity: 2,
      declarationPoints: 2,
      totalPoints: -5,
    });
  });

  it('L4: hai ngày hai bộ quy tắc khác nhau', async () => {
    const rulesEarly = {
      ...DEFAULT_RULES,
      groups: {
        ...DEFAULT_RULES.groups,
        group1: { ...DEFAULT_RULES.groups.group1, base: 0.1 },
      },
    };
    const rulesLate = {
      ...DEFAULT_RULES,
      groups: {
        ...DEFAULT_RULES.groups,
        group1: { ...DEFAULT_RULES.groups.group1, base: 0.4 },
      },
    };
    const collection = {
      activeId: 'late',
      sets: [
        { id: 'early', ...rulesEarly },
        { id: 'late', ...rulesLate },
      ],
      timeline: [
        { effectiveFrom: null, rules: rulesEarly },
        { effectiveFrom: '2026-06-01', rules: rulesLate },
      ],
    };
    const d1 = { so_tk: '106712345680', date: '2026-05-10', loai_hinh: 'E11', muc_hang: 1 };
    const d2 = { so_tk: '206712345681', date: '2026-07-10', loai_hinh: 'E11', muc_hang: 1 };
    const store = createStore();
    const result = await createService(store, [d1, d2], collection).createAdjustment(LEAD, {
      optionKey: 'cancel_staff',
      month: '2026-07',
      staffName: 'Hà bé',
      references: ['106712345680', '206712345681'],
      note: 'x',
    });
    expect(result.declarationPoints).toBe(0.7);
    expect(result.totalPoints).toBe(-3.7);
  });

  it('L5: tờ không tồn tại → 0 điểm tờ, không lỗi', async () => {
    const store = createStore();
    const result = await createService(store, []).createAdjustment(LEAD, {
      optionKey: 'cancel_staff',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['999999999990'],
      note: 'x',
    });
    expect(result).toMatchObject({ declarationPoints: 0, totalPoints: -1.5 });
  });

  it('L6: cancel_customer và correction_staff → declarationPoints null', async () => {
    const store = createStore();
    const svc = createService(store, [DECL_08]);
  const customer = await svc.createAdjustment(LEAD, {
      optionKey: 'cancel_customer',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['106712345670'],
      note: 'x',
    });
    expect(customer.declarationPoints).toBeNull();
    expect(customer.totalPoints).toBe(1.5);
    const correction = await svc.createAdjustment(LEAD, {
      optionKey: 'correction_staff',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['106712345670'],
      note: 'x',
    });
    expect(correction.declarationPoints).toBeNull();
  });

  it('L7: ghi đè total −9, declaration vẫn lưu', async () => {
    const store = createStore();
    const result = await createService(store, [DECL_08]).createAdjustment(MANAGER, {
      optionKey: 'cancel_staff',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['106712345670'],
      note: 'x',
      totalPoints: -9,
    });
    expect(result.totalPoints).toBe(-9);
    expect(result.declarationPoints).toBe(0.8);
  });

  it('K01: lặp cùng tờ trong references → 1 tờ và −2,3', async () => {
    const store = createStore();
    const result = await createService(store, [DECL_08]).createAdjustment(LEAD, {
      optionKey: 'cancel_staff',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['106712345670', '106712345670'],
      note: 'Huỷ sai',
    });
    expect(result).toMatchObject({ quantity: 1, declarationPoints: 0.8, totalPoints: -2.3 });
  });

  it('K01: cùng tờ 11 và 12 chữ số → 1 tờ và −2,3; hai gốc khác vẫn 2 tờ', async () => {
    const store = createStore();
    const svc = createService(store, [DECL_08, DECL_12]);
    const one = await svc.createAdjustment(LEAD, {
      optionKey: 'cancel_staff',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['10671234567', '106712345670'],
      note: 'x',
    });
    expect(one).toMatchObject({ quantity: 1, totalPoints: -2.3 });
    const two = await svc.createAdjustment(LEAD, {
      optionKey: 'cancel_staff',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['106712345670', '206712345671'],
      note: 'x',
    });
    expect(two).toMatchObject({ quantity: 2, declarationPoints: 2, totalPoints: -5 });
  });

  it('K02: đổi cancel_customer → cancel_staff: −2,3 ngay lần đầu, lưu lại vẫn −2,3; đổi ngược +1,5', async () => {
    const store = createStore();
    const svc = createService(store, [DECL_08]);
    const created = await svc.createAdjustment(LEAD, {
      optionKey: 'cancel_customer',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['106712345670'],
      note: 'x',
    });
    expect(created).toMatchObject({ category: 'cancel_customer', totalPoints: 1.5, declarationPoints: null });
    const firstSave = await svc.updateAdjustment(LEAD, created.id, {
      optionKey: 'cancel_staff',
      expectedVersion: created.version,
    });
    expect(firstSave).toMatchObject({
      category: 'cancel_staff',
      unitPoints: -1.5,
      quantity: 1,
      declarationPoints: 0.8,
      totalPoints: -2.3,
    });
    const secondSave = await svc.updateAdjustment(LEAD, firstSave.id, {
      optionKey: 'cancel_staff',
      expectedVersion: firstSave.version,
    });
    expect(secondSave.totalPoints).toBe(-2.3);
    const back = await svc.updateAdjustment(LEAD, secondSave.id, {
      optionKey: 'cancel_customer',
      expectedVersion: secondSave.version,
    });
    expect(back).toMatchObject({ category: 'cancel_customer', totalPoints: 1.5, declarationPoints: null });
  });

  it('L8: sửa đổi tờ tham chiếu tính lại', async () => {
    const store = createStore();
    const svc = createService(store, [DECL_08, DECL_12]);
    const created = await svc.createAdjustment(LEAD, {
      optionKey: 'cancel_staff',
      month: '2026-11',
      staffName: 'Hà bé',
      references: ['106712345670'],
      note: 'x',
    });
    const updated = await svc.updateAdjustment(LEAD, created.id, {
      references: ['106712345670', '206712345671'],
      note: 'x',
      expectedVersion: created.version,
    });
    expect(updated.declarationPoints).toBe(2);
    expect(updated.totalPoints).toBe(-5);
  });

  it('L11: declaration-lookup có kpiPoints', async () => {
    const store = createStore();
    const svc = createService(store, [DECL_08]);
    const payload = await svc.lookupDeclarations(LEAD, '106712345');
    expect(payload.items[0]).toMatchObject({ kpiPoints: 0.8 });
  });

  it('L12: nhập Excel cancel_staff giống L2', async () => {
    const store = createStore();
    const svc = createService(store, [DECL_08]);
    const commit = await svc.commitImport(LEAD, {
      rows: [
        {
          row: 2,
          type: 'Huỷ tờ khai (do lỗi nhân viên)',
          month: '11/2026',
          staff: 'Hà bé',
          declarations: '106712345670',
          note: 'Nhập excel',
        },
      ],
    });
    expect(commit.created).toBe(1);
    const saved = [...store.rows.values()][0];
    expect(saved).toMatchObject({ declarationPoints: 0.8, totalPoints: -2.3 });
  });

  it('L13: báo cáo KPI tháng trừ đúng 2,3 từ phiếu đã duyệt', () => {
    const report = buildReportData([], {
      roster: ROSTER,
      rules: DEFAULT_RULES,
      from: '2026-11-01',
      to: '2026-11-30',
      adjustments: [
        {
          id: 'adj-x',
          category: 'cancel_staff',
          month: '2026-11',
          status: 'approved',
          staffName: 'Đặng Thu Hà',
          teamName: 'Team 1',
          totalPoints: -2.3,
          quantity: 1,
          date: '2026-11-10',
        },
      ],
    });
    expect(report.adjustments.totalPoints).toBeCloseTo(-2.3, 5);
    const staff = report.staff.list.find((entry) => entry.name === 'Đặng Thu Hà');
    expect(staff.stats.kpi).toBeCloseTo(-2.3, 5);
  });
});

describe('Lô L — kho PostgreSQL + SQLite (L9)', () => {
  it('PostgreSQL: ghi đọc declarationPoints; phiếu cũ thiếu cột → null', async () => {
    const row = {
      id: 'adj-dp',
      month: '2026-11',
      category: 'cancel_staff',
      staff_name: 'Lan',
      team_name: 'T1',
      quantity: '1',
      unit_points: '-1.5',
      extra_quantity: null,
      extra_unit_points: null,
      declaration_points: '0.8',
      total_points: '-2.3',
      references: ['106712345670'],
      note: 'n',
      status: 'approved',
      created_at: new Date('2026-11-01T00:00:00Z'),
      updated_at: new Date('2026-11-01T00:00:00Z'),
      history_jsonb: [],
      version: 1,
    };
    const pool = {
      query: vi.fn(async (sql) => {
        if (sql.includes('FROM kpi_adjustments') && sql.includes('SELECT')) {
          return { rows: [{ ...row }] };
        }
        if (sql.startsWith('INSERT INTO kpi_adjustments')) {
          return { rows: [], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      }),
    };
    const store = new PostgresKpiAdjustmentsStore(pool);
    const read = await store.readAdjustmentById('adj-dp');
    expect(read?.declarationPoints).toBe(0.8);

    row.declaration_points = null;
    const legacy = await store.readAdjustmentById('adj-dp');
    expect(legacy?.declarationPoints).toBeUndefined();
  });

  it('SQLite snapshot JSON: sanitize giữ declarationPoints; thiếu trường thì không có', () => {
    const withPoints = sanitizeAdjustment(
      { id: 'a1', category: 'cancel_staff', month: '2026-11', status: 'approved', declarationPoints: 0.8, totalPoints: -2.3 },
      0,
    );
    expect(withPoints?.declarationPoints).toBe(0.8);
    const legacy = sanitizeAdjustment(
      { id: 'a2', category: 'cancel_staff', month: '2026-11', status: 'approved', totalPoints: -1.5 },
      1,
    );
    expect(legacy?.declarationPoints).toBeUndefined();
  });
});

describe('Lô L — migration 030 (L10)', () => {
  it('chạy up hai lần không lỗi (idempotent)', async () => {
    const query = vi.fn(async () => ({ rows: [] }));
    await query(migration030.up);
    await query(migration030.up);
    expect(query).toHaveBeenCalledTimes(2);
    expect(migration030.up).toContain('declaration_points');
    expect(allMigrations.find((m) => m.version === 30)?.name).toBe('slip_declaration_points');
  });
});

describe('Lô L — customs_channel trang tờ khai (L1)', () => {
  const baseRow = {
    so_tk: '30921000099',
    so_tk_full: '30921000099',
    branch: 'HCM',
    declared_at: '2026-11-05',
    date: '2026-11-05',
    customs_channel: 'do',
  };

  it('danh sách và chi tiết trả customs_channel; thiếu thì rỗng', async () => {
    const emptyRow = { ...baseRow, so_tk: '30921000100', so_tk_full: '30921000100', customs_channel: '' };
    const service = createDeclarationPageService({
      readAllRows: async () => [baseRow, emptyRow],
      findByKey: async (key) => {
        if (key.includes('099')) return baseRow;
        if (key.includes('100')) return emptyRow;
        return null;
      },
    });
    const page = await service.readPage({ range: 'all' });
    const rows = page.rows;
    expect(rows.find((r) => r.so_tk === '30921000099')?.customs_channel).toBe('do');
    expect(rows.find((r) => r.so_tk === '30921000100')?.customs_channel).toBe('');
    const detail = await service.readDetail('30921000099_HCM', { guest: true });
    expect(detail.row.customs_channel).toBe('do');
    const detailEmpty = await service.readDetail('30921000100_HCM', { guest: true });
    expect(detailEmpty.row.customs_channel).toBe('');
  });
});

describe('planImportRows — declarationPointsFor', () => {
  it('gọi declarationPointsFor cho cancel_staff', () => {
    const spikes = vi.fn(() => 0.8);
    const plan = planImportRows({
      rows: [{ row: 2, type: 'Huỷ tờ khai (do lỗi nhân viên)', month: '11/2026', staff: 'Hà bé', declarations: '106712345670', note: 'x' }],
      existing: [],
      settings: createDefaultAdjustmentSettings(),
      timeline: buildTeamTimeline(ROSTER),
      today: TODAY,
      actor: LEAD,
      declarationPointsFor: spikes,
    });
    expect(spikes).toHaveBeenCalledWith('cancel_staff', ['106712345670']);
    expect(plan.rows[0].ok).toBe(true);
    expect(plan.rows[0].fields?.declarationPoints).toBe(0.8);
  });
});