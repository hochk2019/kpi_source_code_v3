/*
 * Property 2: Preservation - Hành vi ngoài điều kiện lỗi giữ nguyên (mức store).
 * **Validates: Requirements 3.1, 3.2, 3.4, 3.6, 3.7, 3.8, 3.9, 3.11, 3.12, 3.13, 3.14**
 *
 * Chỉ đầu vào không thỏa isBugCondition: đọc, ghi khóa khác (Tổ đội, cài đặt Điểm KPI +/-, trang Đại lý HQ),
 * thao tác bị chặn ở client. Chỉ giả `fetch` (tests/helpers/v4SavePathsHarness.js); không import cờ nhóm.
 * Mọi hằng "quan sát" lấy từ lần chạy trên mã chưa sửa (HEAD e3e5e05).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';

import { clearStorageCache, getItem, updateCachedItem } from '@/lib/storageClient.js';
import {
  KPI_ADJUSTMENT_CATEGORY_CONFIG, MST_ASSIGNMENT_STATUS, getTeamRoster, normalizeMST, normalizeName, normalizeStr,
  roundAdjustmentPoint, saveKpiAdjustmentSettings, setTeamRoster, toISODate, upsertHQAgencies,
} from '@/lib/store.js';
import { computeAdjustmentTotal } from '@/lib/kpiAdjustments/entries.js';
import { createKpiAdjustmentStore } from '@/lib/kpiAdjustments.js';
import { createMSTAssignmentStore } from '@/lib/mstAssignments.js';
import { IMPORT_AUX_COLUMN_IDS, IMPORT_COLUMN_IDS, createImportColumnConfigStore } from '@/lib/importColumnConfig.js';
import { deleteRule, loadRuleSets } from '@/lib/rules.js';
import { safeParse } from '@/lib/storeCoreHelpers.js';
import { createDefaultRuleSetV2 } from '../packages/domain/src/defaultRules.js';
import { captureUnhandledRejections, flushAsync, installFetchStub, settle } from './helpers/v4SavePathsHarness.js';

const PBT = { numRuns: 100, seed: 20261124 };
const half = fc.integer({ min: -40, max: 40 }).map((n) => n / 2);
const STORAGE_PREFIX = '/api/v4/shared-sync/storage/';
const storagePutKeys = (stub) =>
  stub.calls.filter((c) => c.method === 'PUT' && c.path.startsWith(STORAGE_PREFIX)).map((c) => decodeURIComponent(c.path.slice(STORAGE_PREFIX.length)));
const noCalls = (spies) => Object.values(spies).every((spy) => spy.mock.calls.length === 0);

function seedCache(entries) {
  clearStorageCache();
  for (const [key, value] of Object.entries(entries)) updateCachedItem(key, JSON.stringify(value));
}

let unhandled = null;
beforeEach(() => {
  clearStorageCache();
  unhandled = captureUnhandledRejections();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  unhandled?.restore();
  vi.restoreAllMocks();
  clearStorageCache();
});

/** Gọi `run` với fetch giả (mode ok, khóa bị chặn trả 200 để mã chưa sửa chạy êm); trả kết quả và stub. */
async function withStub(run) {
  const stub = installFetchStub({ mode: 'ok', guardedPutStatus: 200 });
  try {
    const outcome = await settle(run);
    await flushAsync();
    return { outcome, stub };
  } finally {
    stub.restore();
  }
}

describe('PR-A Điểm KPI +/- (mức store)', () => {
  // Quan sát trên mã chưa sửa (HEAD e3e5e05): loại 'grade'/'fixed' và 'hybrid' ở chế độ khác 'dynamic'
  // (không phân biệt hoa thường; chế độ lạ hoặc rỗng = chế độ đầu tiên 'fixed') lấy đúng điểm đơn vị;
  // loại còn lại (kể cả loại không có trong cấu hình) = điểm đơn vị × số lượng; loại có extraPointConfig
  // cộng điểm thêm × số lượng thêm (thiếu điểm thêm thì dùng defaultUnit 0,5); làm tròn 2 chữ số.
  function observedTotal({ category, unitPoints, quantity, mode, extraQuantity, extraUnitPoints }) {
    const config = KPI_ADJUSTMENT_CATEGORY_CONFIG[category] || { type: 'quantity' };
    const fixedBase =
      config.type === 'grade' || config.type === 'fixed' || (config.type === 'hybrid' && String(mode).toLowerCase() !== 'dynamic');
    const base = fixedBase ? unitPoints : unitPoints * quantity;
    const extra = config.extraPointConfig ? (extraUnitPoints ?? config.extraPointConfig.defaultUnit) * extraQuantity : 0;
    return Math.round((base + extra) * 100) / 100;
  }

  it('PR-A1 computeAdjustmentTotal giữ công thức tổng điểm (3.6)', () => {
    const count = fc.integer({ min: 0, max: 200 });
    const category = fc.constantFrom(...Object.keys(KPI_ADJUSTMENT_CATEGORY_CONFIG), 'loai_khong_co');
    const mode = fc.constantFrom('fixed', 'dynamic', 'Dynamic', '', 'khac');
    fc.assert(
      fc.property(category, mode, half, count, fc.option(half, { nil: undefined }), count, (cat, md, unit, qty, extraUnit, extraQty) => {
        const input = { category: cat, unitPoints: unit, quantity: qty, mode: md, extraQuantity: extraQty, extraUnitPoints: extraUnit };
        expect(computeAdjustmentTotal(input, { normalizeStr, roundAdjustmentPoint })).toBeCloseTo(observedTotal(input), 10);
      }),
      PBT,
    );
  });

  it('PR-A2 mapAdjustmentsByMonth chỉ gom phiếu đã duyệt (3.7)', () => {
    const store = createKpiAdjustmentStore({ getItem: () => null, setItem: vi.fn(), updateCachedItem: vi.fn(), normalizeStr, normalizeMST, roundAdjustmentPoint });
    const entry = fc.record({
      id: fc.string({ minLength: 1, maxLength: 8 }), status: fc.constantFrom('pending', 'approved', 'rejected'),
      month: fc.constantFrom('2026-10', '2026-11', '2026-12', ''), totalPoints: half,
    });
    fc.assert(
      fc.property(fc.array(entry, { maxLength: 30 }), (list) => {
        const map = store.mapAdjustmentsByMonth(list);
        const grouped = [...map.values()].flat();
        const approvedWithMonth = list.filter((item) => item.status === 'approved' && item.month);
        expect(grouped.every((item) => item.status === 'approved')).toBe(true);
        expect(grouped).toHaveLength(approvedWithMonth.length);
        for (const item of approvedWithMonth) expect(map.get(item.month)).toContain(item);
      }),
      PBT,
    );
  });

  it('PR-A3 saveKpiAdjustmentSettings lưu qua PUT /api/v4/kpi-adjustments/settings (3.4)', async () => {
    const { outcome, stub } = await withStub(() =>
      saveKpiAdjustmentSettings({ autoApprove: { enabled: true } }, { actor: 'admin', permissions: { adjustApprove: true } }),
    );
    // Quan sát (HEAD e3e5e05): 1 PUT settings, body { categories:{}, autoApprove:{ enabled:true, note:null } };
    // thêm 1 PUT shared-sync audit_logs_v1 (nhật ký quản trị, ngoài phạm vi, bead cng-3tx) nên không khẳng định khóa đó.
    expect(outcome.ok).toBe(true);
    const settingsPuts = stub.callsTo('PUT', /^\/api\/v4\/kpi-adjustments\/settings$/);
    expect(settingsPuts).toHaveLength(1);
    expect(settingsPuts[0].body).toMatchObject({ autoApprove: { enabled: true } });
    expect(storagePutKeys(stub).filter((key) => key !== 'audit_logs_v1')).toEqual([]);
  });
});

describe('PR-B Quy tắc KPI (mức store)', () => {
  const ruleSet = (id, name, extra = {}) => ({ ...createDefaultRuleSetV2(), id, name, version: 1, updatedAt: '2026-11-01T00:00:00.000Z', ...extra });

  it('PR-B1 deleteRule chặn xóa bộ cuối cùng và không gửi lệnh nào (3.9)', async () => {
    seedCache({ kpi_rules_v2: { version: 2, activeId: 'rule-v2', sets: [ruleSet('rule-v2', 'Rule v2')] } });
    const { outcome, stub } = await withStub(() => deleteRule('rule-v2', { actor: 'admin' }));
    // Quan sát (HEAD e3e5e05): ném "Không thể xóa bộ quy tắc cuối cùng" (không có dấu chấm cuối; câu có dấu chấm
    // là hộp thoại ở hook, xem PR-H7), không gửi lệnh nào.
    expect(outcome.ok).toBe(false);
    expect(outcome.error.message).toContain('Không thể xóa bộ quy tắc cuối cùng');
    expect(stub.calls).toEqual([]);
  });

  it('PR-B2 loadRuleSets đọc đủ trường của từng bộ, không gửi lệnh nào (3.1)', async () => {
    const base = createDefaultRuleSetV2();
    const tiers = [{ from: 1, to: 5, add: 0.1 }, { from: 6, to: 20, add: 0.2 }];
    const groups = { ...base.groups, group2: { ...base.groups.group2, tierMode: 'highest', tiers } };
    const seed = { version: 2, activeId: 'rule-x', sets: [ruleSet('rule-v2', 'Rule v2', { applyFrom: '2099-12-31', groups }), ruleSet('rule-x', 'Rule X')] };
    seedCache({ kpi_rules_v2: seed });
    const { outcome, stub } = await withStub(() => loadRuleSets());
    const pick = (set) => ({ id: set.id, name: set.name, applyFrom: set.applyFrom, groups: set.groups, license: set.license, bonuses: set.bonuses });
    // Quan sát: dữ liệu đúng định dạng được đọc nguyên văn (cùng id, tên, ngày, nhóm, bậc điểm, giấy phép, thưởng).
    expect(outcome.ok).toBe(true);
    expect(outcome.value.activeId).toBe('rule-x');
    expect(outcome.value.sets.map(pick)).toEqual(seed.sets.map(pick));
    expect(stub.calls).toEqual([]);
  });
});

describe('PR-C Gán MST và Đại lý (mức store)', () => {
  function createStore(rows) {
    const spies = { setItem: vi.fn(), removeItem: vi.fn(), updateCachedItem: vi.fn(), saveMstChanges: vi.fn() };
    const store = createMSTAssignmentStore({
      getItem: (key) => (key === 'mst_rows_v2' ? JSON.stringify(rows) : null), setItem: spies.setItem, removeItem: spies.removeItem,
      updateCachedItem: spies.updateCachedItem, mstApi: { saveMstChanges: spies.saveMstChanges },
      normalizeStr, normalizeMST, normalizeName, toISODate, safeParse,
    });
    return { store, spies };
  }

  // Quan sát trên mã chưa sửa (HEAD e3e5e05): trạng thái đầu vào không rỗng được GIỮ (đưa về nhãn chuẩn nếu
  // khớp không phân biệt hoa thường/dấu, nhãn lạ giữ nguyên); chỉ khi rỗng mới suy từ hai người phụ trách.
  function observedStatus(input) {
    const raw = normalizeStr(input.status ?? '');
    if (raw) return Object.values(MST_ASSIGNMENT_STATUS).find((label) => normalizeName(label) === normalizeName(raw)) ?? raw;
    const assigned = normalizeStr(input.person_import) && normalizeStr(input.person_export);
    return assigned ? MST_ASSIGNMENT_STATUS.ASSIGNED : MST_ASSIGNMENT_STATUS.PENDING;
  }

  it('PR-C1 getMSTMap chuẩn hóa MST và trạng thái (3.11)', () => {
    const person = fc.constantFrom('', '  ', 'Phương', ' Hạnh ', 'Lan');
    const row = fc.record({
      mstChars: fc.array(fc.constantFrom(...'0123456789', ' ', '-', '.', 'A', 'x'), { minLength: 1, maxLength: 14 }),
      person_import: person, person_export: person,
      status: fc.constantFrom(undefined, '', 'Đã gán nhân viên', 'chưa gán nhân viên', '  DA GAN NHAN VIEN ', 'Tạm dừng'),
    });
    fc.assert(
      fc.property(fc.array(row, { minLength: 1, maxLength: 8 }), (inputs) => {
        const rows = inputs.map(({ mstChars, status, ...people }, index) => ({
          mst: mstChars.join(''), company: `Công ty ${index}`, ...people, team: 'Team 1', effective_from: '2026-01-01', effective_to: '',
          ...(status === undefined ? {} : { status }),
        }));
        const { store, spies } = createStore(rows);
        const result = store.getMSTMap();
        const kept = rows.filter((item) => /\d/.test(item.mst));
        expect(result).toHaveLength(kept.length);
        for (const item of kept) {
          const found = result.find((entry) => entry.company === item.company);
          expect([found.mst, found.status]).toEqual([item.mst.replace(/\D/g, ''), observedStatus(item)]);
        }
        expect(noCalls(spies)).toBe(true);
      }),
      PBT,
    );
  });

  it('PR-C2 saveMSTRow chặn ở client trước khi ghi (3.8, 3.11)', async () => {
    const rowA = { mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1', effective_from: '2026-01-01', effective_to: '', status: 'Đã gán nhân viên' };
    const { store, spies } = createStore([rowA, { ...rowA, effective_from: '2026-07-01' }]);
    const keyA = '0101234567__2026-01-01__';
    const results = {
      invalid: await store.saveMSTRow({ ...rowA, mst: 'không có số' }, { actor: 'admin' }),
      conflict: await store.saveMSTRow({ ...rowA, effective_from: '2026-07-01' }, { originalKey: keyA, actor: 'admin' }),
      noChange: await store.saveMSTRow({ ...rowA }, { originalKey: keyA, actor: 'admin' }),
      notFound: await store.saveMSTRow({ ...rowA }, { originalKey: '0999999999__2026-01-01__', actor: 'admin' }),
    };
    expect(Object.fromEntries(Object.entries(results).map(([name, value]) => [name, [value.ok, value.reason]]))).toEqual({
      invalid: [false, 'invalid'], conflict: [false, 'conflict'], noChange: [false, 'no-change'], notFound: [false, 'not-found'],
    });
    expect(noCalls(spies)).toBe(true);
  });

  it('PR-C3 getMSTFor chọn đúng dòng có hiệu lực tại ngày tra (3.12)', () => {
    const iso = (offset) => new Date(Date.UTC(2020, 0, 1) + offset * 86_400_000).toISOString().slice(0, 10);
    const scenario = fc
      .uniqueArray(fc.integer({ min: 0, max: 3000 }), { minLength: 2, maxLength: 10 })
      .filter((list) => list.length % 2 === 0)
      .chain((list) => {
        const days = [...list].sort((a, b) => a - b);
        const ranges = days.filter((_, i) => i % 2 === 0).map((from, i) => [from, days[i * 2 + 1]]);
        const pick = fc.integer({ min: 0, max: ranges.length - 1 })
          .chain((index) => fc.tuple(fc.constant(index), fc.integer({ min: ranges[index][0], max: ranges[index][1] })));
        return fc.record({ ranges: fc.constant(ranges), openLast: fc.boolean(), pick });
      });
    fc.assert(
      fc.property(scenario, ({ ranges, openLast, pick: [index, day] }) => {
        const rows = ranges.map(([from, to], i) => ({
          mst: '0101234567', company: `Khoảng ${i}`, person_import: `NV ${i}`, person_export: `NV ${i}`, team: 'Team 1',
          effective_from: iso(from), effective_to: openLast && i === ranges.length - 1 ? '' : iso(to),
        }));
        rows.push({ ...rows[0], mst: '0107654321', company: 'MST khác' });
        expect(createStore(rows).store.getMSTFor('0101-234-567', iso(day))?.company).toBe(`Khoảng ${index}`);
      }),
      PBT,
    );
  });

  it('PR-C4 upsertHQAgencies trên trang Đại lý HQ giữ cách ghi theo danh mục đầy đủ (3.13)', async () => {
    const hq = (mst, company, agent) => ({ mst, company, agent, agents: [agent] });
    seedCache({
      hq_agencies_v1: [hq('0101234567', 'Công ty A', 'Đại lý 1'), hq('0107654321', 'Công ty B', 'Đại lý 2'), hq('0100000003', 'Công ty C', 'Đại lý 3')],
      decl_rows_v1: Array.from({ length: 250 }, (_, i) => ({ so_tk: String(10000000000 + i), mst: '0107654321', agency: 'Đại lý 2' })),
    });
    const rows = [hq('0101234567', 'Công ty A', 'Đại lý 1'), hq('0107654321', 'Công ty B', 'Đại lý 9'), hq('0100000009', 'Công ty Z', 'Đại lý 7')];
    const { outcome, stub } = await withStub(() => upsertHQAgencies(rows, { actor: 'admin' }));
    const posts = stub.callsTo('POST', /^\/api\/v4\/hq-agencies$/).map((call) => call.body.mst).sort();
    const deletes = stub.callsTo('DELETE', /^\/api\/v4\/hq-agencies\//).map((call) => call.path.split('/').pop()).sort();
    const patches = stub.callsTo('PATCH', /^\/api\/v4\/shared-sync\/declarations$/).map((call) => call.body.updates.length);
    // Quan sát (HEAD e3e5e05): POST 0100000009 và 0107654321, DELETE 0100000003 (MST không còn trong danh mục),
    // 0 PATCH tờ khai (getDeclRows đã áp Đại lý HQ mới từ cache trước khi so sánh), PUT shared-sync chỉ audit_logs_v1.
    expect(outcome.ok).toBe(true);
    expect({ posts, deletes }).toEqual({ posts: ['0100000009', '0107654321'], deletes: ['0100000003'] });
    expect(patches.every((size) => size <= 200)).toBe(true);
    expect(storagePutKeys(stub).filter((key) => key !== 'audit_logs_v1')).toEqual([]);
  });
});

describe('PR-D cấu hình cột tab Danh sách (mức store)', () => {
  const VALID_IDS = [...IMPORT_COLUMN_IDS, ...IMPORT_AUX_COLUMN_IDS];
  const DEFAULT_HIDDEN = ['history', 'update', 'status'];
  const CURRENT = { hidden: ['history', 'update', 'status', 'agency'], version: 2, widths: { mst: 140 } };
  function createStore(layout) {
    const spies = { write: vi.fn(async (next) => next), remote: vi.fn(async (next) => next), cache: vi.fn() };
    const store = createImportColumnConfigStore({
      readUILayoutConfig: () => layout, writeUILayoutConfig: spies.write, saveImportColumnsRemote: spies.remote, updateCachedLayout: spies.cache,
    });
    return { store, spies };
  }

  it('PR-D1 saveImportColumnConfig không ghi khi cấu hình không đổi (3.8, 3.14)', async () => {
    const { store, spies } = createStore({ importData: { columns: CURRENT } });
    const same = await store.saveImportColumnConfig({ hidden: [...CURRENT.hidden], widths: { ...CURRENT.widths } }, { actor: 'admin' });
    expect(same).toEqual(CURRENT);
    expect(noCalls(spies)).toBe(true);
  });

  // Quan sát trên mã chưa sửa (HEAD e3e5e05): store KHÔNG chặn yêu cầu ẩn hết cột dữ liệu; nó đổi thành cấu hình
  // mặc định (ẩn history, update, status), giữ độ rộng rồi ghi. Việc chặn "ẩn hết" nằm ở hook (PR-H5).
  // Chỉ khẳng định giá trị trả về, không khẳng định đường ghi (đường ghi là phần lỗi nhóm D sẽ đổi).
  it('PR-D1 saveImportColumnConfig ẩn hết cột dữ liệu thì về cấu hình mặc định, giữ độ rộng (3.14)', async () => {
    const { store } = createStore({ importData: { columns: CURRENT } });
    const hideAll = await store.saveImportColumnConfig({ hidden: [...IMPORT_COLUMN_IDS] }, { actor: 'admin' });
    expect(hideAll).toEqual({ hidden: DEFAULT_HIDDEN, version: 2, widths: { mst: 140 } });
  });

  it('PR-D2 getImportColumnConfig chuẩn hóa cấu hình đã lưu (3.1, 3.14)', () => {
    const hiddenKey = fc.oneof(fc.constantFrom(...VALID_IDS), fc.constantFrom(...VALID_IDS).map((key) => ` ${key} `), fc.constantFrom('la', '', 'agency2', 42));
    const widthValue = fc.oneof(fc.integer({ min: -500, max: 2000 }), fc.double({ min: -100, max: 900, noNaN: true }), fc.constantFrom(null, 'abc', '150', Number.NaN));
    const layout = fc.record({
      hidden: fc.oneof(fc.array(hiddenKey, { maxLength: 20 }), fc.constant([...IMPORT_COLUMN_IDS])),
      version: fc.constantFrom(undefined, 1, 2, 3), widths: fc.dictionary(fc.constantFrom(...VALID_IDS, 'la'), widthValue, { maxKeys: 6 }),
    });
    fc.assert(
      fc.property(layout, (columns) => {
        const result = createStore({ importData: { columns } }).store.getImportColumnConfig();
        const inputKeys = columns.hidden.filter((key) => typeof key === 'string').map((key) => key.trim()).filter((key) => VALID_IDS.includes(key));
        const version = Number.isFinite(columns.version) ? columns.version : 1;
        const expectedSet = new Set([...inputKeys, ...(version < 2 ? DEFAULT_HIDDEN : [])]);
        expect(new Set(result.hidden).size).toBe(result.hidden.length);
        expect(result.hidden.every((key) => VALID_IDS.includes(key))).toBe(true);
        if (IMPORT_COLUMN_IDS.every((key) => expectedSet.has(key))) {
          expect([result.hidden, result.version]).toEqual([DEFAULT_HIDDEN, 2]);
        } else {
          expect([new Set(result.hidden), result.version]).toEqual([expectedSet, Math.max(version, 2)]);
        }
        // Quan sát: độ rộng chỉ giữ mã cột hợp lệ có giá trị số hữu hạn, làm tròn, tối thiểu 80.
        const expectedWidths = Object.fromEntries(
          Object.entries(columns.widths)
            .filter(([key, value]) => VALID_IDS.includes(key) && Number.isFinite(Number(value)))
            .map(([key, value]) => [key, Math.max(80, Math.round(Number(value)))]),
        );
        expect(result.widths).toEqual(expectedWidths);
      }),
      PBT,
    );
  });
});

describe('PR-T Tổ đội (mức store)', () => {
  it('PR-T1 setTeamRoster ghi đúng 1 PUT team_roster_v1 và đọc lại roster đã chuẩn hóa (3.2)', async () => {
    const roster = {
      version: 1,
      teams: [
        { id: 'team-1', name: ' Team 1 ', members: [{ id: 'team-1-phuong', name: 'Phương' }, { name: '  Hạnh ' }] },
        { name: 'Team 2', members: [{ id: 'team-2-tuan', name: 'Tuấn', notes: 'Ca sáng' }, { name: '' }] },
      ],
    };
    const { outcome, stub } = await withStub(() => setTeamRoster(roster, { actor: 'admin' }));
    // Quan sát (HEAD e3e5e05): tên được cắt khoảng trắng, nhân viên tên rỗng bị bỏ, thiếu mã thì sinh mã từ tên,
    // nhân viên xếp theo tên; PUT team_roster_v1 một lần (thêm PUT audit_logs_v1, ngoài phạm vi).
    const OBSERVED_ROSTER = {
      version: 1,
      teams: [
        { id: 'team-1', name: 'Team 1', members: [{ id: 'team-1-hanh', name: 'Hạnh' }, { id: 'team-1-phuong', name: 'Phương' }] },
        { id: 'team-team-2', name: 'Team 2', members: [{ id: 'team-2-tuan', name: 'Tuấn', notes: 'Ca sáng' }] },
      ],
    };
    const rosterPuts = stub.callsTo('PUT', /^\/api\/v4\/shared-sync\/storage\/team_roster_v1$/);
    expect(outcome.ok).toBe(true);
    expect(outcome.value).toEqual(OBSERVED_ROSTER);
    expect(rosterPuts.map((call) => JSON.parse(call.body.value))).toEqual([OBSERVED_ROSTER]);
    expect(storagePutKeys(stub).filter((key) => !['team_roster_v1', 'audit_logs_v1'].includes(key))).toEqual([]);
    expect([getTeamRoster(), JSON.parse(getItem('team_roster_v1'))]).toEqual([OBSERVED_ROSTER, OBSERVED_ROSTER]);
  });
});
