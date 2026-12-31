// @vitest-environment jsdom
import { beforeEach, describe, it, expect, vi } from 'vitest';

vi.mock('@/auth/localAuth.js', () => ({
  fetchWithAuth: vi.fn(),
}));

vi.mock('@/lib/storageClient.js', async () => {
  const actual = await vi.importActual('@/lib/storageClient.js');
  return {
    ...actual,
    setItem: vi.fn(async (key, value) => {
      actual.updateCachedItem(key, value);
      return value;
    }),
  };
});

import {

  computeKPI,

  DEFAULT_RULES,

  saveRules,

  deleteRule,

  loadRules,

  loadRuleSets,

  exportRuleCollection,

  restoreRuleCollection,

  addRuleSet,
  restoreRuleVersion,
  fetchRulesHistoryFromServer,
  setDefaultRule,
} from '@/lib/rules.js';
import { fetchWithAuth } from '@/auth/localAuth.js';
import { clearStorageCache, getItem, subscribe, updateCachedItem } from '@/lib/storageClient.js';
import { DECL_KEY, RULES_KEY } from '@/lib/store.js';
import { createKpiRulesFakeServer } from './helpers/kpiRulesFakeServer.js';

// v4-save-paths 6.12: lệnh ghi quy tắc đi qua API /api/v4/kpi-rules (máy chủ giả), không còn PUT shared-sync.
const rulesServer = createKpiRulesFakeServer();
const writeCalls = () => rulesServer.state.calls;
const cachedRules = () => JSON.parse(getItem(RULES_KEY) ?? 'null');

beforeEach(() => {
  clearStorageCache();
  rulesServer.reset();
  fetchWithAuth.mockReset();
  fetchWithAuth.mockImplementation(async (url, init = {}) => rulesServer.respond(url, init) ?? { ok: true, status: 200, json: async () => ({}) });
});



describe('computeKPI', () => {

  it('uses muc_hang when num_items is missing', () => {

    const row = { loaiHinh: 'A11', muc_hang: 25 };

    const point = computeKPI(row, DEFAULT_RULES);

    expect(point).toBe(5.2);

  });



  it('still honors explicit num_items when provided', () => {

    const row = { loaiHinh: 'A11', muc_hang: 25, num_items: 5 };

    const point = computeKPI(row, DEFAULT_RULES);

    // base 0.2 + 5 mục hàng × 0.2

    expect(point).toBe(1.2);

  });



  it('cộng điểm theo mã giấy phép và loại trừ theo đại lý', () => {

    const row = {

      loaiHinh: 'E11',

      num_items: 3,

      licenseCodes: ['ZB02', 'ZB03', 'ZC01'],

      agency: 'G&B',

    };

    const point = computeKPI(row, DEFAULT_RULES);

    // Nhóm 1: base 0.2 + 3 × 0.1 = 0.5

    // Licenses: ZB02 và ZB03 bị loại khi đại lý G&B, chỉ còn ZC01 → 0.3 điểm

    expect(point).toBe(0.8);

  });



  it('cộng điểm C/O khi được bật', () => {

    const row = {

      loaiHinh: 'E41',

      num_items: 1,

      licenseCodes: [],

      has_co: true,

    };

    const point = computeKPI(row, DEFAULT_RULES);

    // Nhóm 2: base 0.2 + 1 × 0.15 = 0.35, + C/O 0.3 → 0.65

    expect(point).toBe(0.7);

  });



  it('cộng điểm theo số dòng áp C/O khi có cấu hình', () => {

    const row = {

      loaiHinh: 'E41',

      num_items: 1,

      co_line_count: 5,

      has_co: true,

    };

    const point = computeKPI(row, DEFAULT_RULES);

    // 0.35 + 0.3 + (5 × 0.05) = 0.9

    expect(point).toBe(0.9);

  });

});



// đổi có chủ đích: v4-save-paths 6.12 (deleteRule, restoreRuleCollection thành async và chờ máy chủ)
describe('deleteRule', () => {
  it('không cho phép xóa bộ quy tắc cuối cùng', async () => {
    const onlyRule = loadRuleSets().sets[0];
    await expect(deleteRule(onlyRule.id)).rejects.toThrow(/cuối cùng/i);
    expect(writeCalls()).toEqual([]);
  });

  it('xóa bộ quy tắc phụ và giữ lại các bộ khác', async () => {
    const extra = await saveRules({ ...DEFAULT_RULES, id: 'rule-phu', name: 'Rule phụ' }, { actor: 'tester', ruleId: 'rule-phu' });
    const before = loadRuleSets();
    expect(before.sets.some((entry) => entry.id === extra.id)).toBe(true);

    const afterDelete = await deleteRule(extra.id, { actor: 'tester' });
    expect(afterDelete.sets.some((entry) => entry.id === extra.id)).toBe(false);

    const persisted = loadRuleSets();
    expect(persisted.sets.some((entry) => entry.id === extra.id)).toBe(false);
    expect(persisted.sets.length).toBeGreaterThanOrEqual(1);
    expect(writeCalls().at(-1)).toMatchObject({ method: 'DELETE', path: '/api/v4/kpi-rules/sets/rule-phu?expectedVersion=' + extra.version });
  });
});

describe('loadRuleSets & loadRules', () => {
  it('không phát thay đổi RULES_KEY khi chỉ đọc bộ quy tắc đã lưu', async () => {
    const snapshot = exportRuleCollection();
    await restoreRuleCollection(snapshot, { actor: 'tester' });

    let notifications = 0;
    const unsubscribe = subscribe(RULES_KEY, () => {
      notifications += 1;
    });
    try {
      loadRuleSets();
      loadRules(snapshot.activeId);
      expect(notifications).toBe(0);
    } finally {
      unsubscribe();
    }
  });

  // v4-save-paths 6.13 (KT-15): đường đọc chỉ chuẩn hóa trong bộ nhớ, không gửi lệnh nào.
  it.each([
    ['cache rỗng', null],
    ['dữ liệu thiếu trường', {}],
    ['một bộ quy tắc kiểu cũ', { ...DEFAULT_RULES, id: 'legacy-rule', name: 'Legacy Rule' }],
  ])('đọc với %s: không gọi máy chủ', (_label, stored) => {
    if (stored) updateCachedItem(RULES_KEY, stored);
    const collection = loadRuleSets();
    loadRules();
    expect(collection.sets.length).toBeGreaterThanOrEqual(1);
    expect(collection.sets.some((entry) => entry.id === collection.activeId)).toBe(true);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('bậc "từ X trở lên" (to = null sau khi qua JSON) vẫn có tác dụng', () => {
    const base = DEFAULT_RULES.groups.group1;
    const rule = {
      ...DEFAULT_RULES, id: 'rule-v2',
      groups: { ...DEFAULT_RULES.groups, group1: { ...base, perItem: 0, tierMode: 'highest', tiers: [{ from: 1, to: 9, add: 1 }, { from: 10, to: null, add: 5 }] } },
    };
    updateCachedItem(RULES_KEY, { version: 2, activeId: 'rule-v2', sets: [rule] });

    const loaded = loadRules('rule-v2');
    const expected = Math.round((Number(base.base || 0) + 5) * 10) / 10;
    expect(loaded.groups.group1.tiers).toHaveLength(2);
    expect(computeKPI({ loaiHinh: base.codes[0], num_items: 50 }, loaded)).toBe(expected);
    expect(computeKPI({ loaiHinh: base.codes[0], num_items: 5 }, loaded)).toBe(Math.round((Number(base.base || 0) + 1) * 10) / 10);
  });
});

describe('exportRuleCollection & restoreRuleCollection', () => {
  it('sao lưu và khôi phục bộ quy tắc thành công', async () => {
    const snapshot = exportRuleCollection();
    const backup = JSON.parse(JSON.stringify(snapshot));
    const target = { ...backup.sets[0], name: 'Bộ khôi phục kiểm thử' };
    const restoredData = { version: backup.version, activeId: target.id, sets: [target] };

    const restored = await restoreRuleCollection(restoredData, { actor: 'tester' });
    expect(restored.activeId).toBe(target.id);
    expect(restored.sets).toHaveLength(1);
    expect(restored.sets[0].name).toBe('Bộ khôi phục kiểm thử');
    expect(writeCalls().at(-1)).toMatchObject({ method: 'POST', path: '/api/v4/kpi-rules/collection/restore' });

    const persisted = loadRuleSets();
    expect(persisted.activeId).toBe(target.id);
    expect(persisted.sets).toHaveLength(1);
  });
});

describe('lệnh ghi quy tắc đi qua API (v4-save-paths 6.12)', () => {
  const twoSets = () => ({
    version: 2, activeId: 'rule-v2',
    sets: [{ ...DEFAULT_RULES, id: 'rule-v2', name: 'Rule v2', version: 3 }, { ...DEFAULT_RULES, id: 'rule-x', name: 'Rule X', version: 1 }],
  });
  const seed = () => {
    rulesServer.reset(twoSets());
    updateCachedItem(RULES_KEY, twoSets());
  };

  it('saveRules bộ có sẵn: gửi phiên bản đã tải, cache = tập máy chủ trả về, trả bộ máy chủ đã lưu', async () => {
    seed();
    const saved = await saveRules({ ...loadRules('rule-v2'), applyFrom: '2099-12-31' }, { actor: 'admin' });

    expect(writeCalls()).toHaveLength(1);
    expect(writeCalls()[0]).toMatchObject({
      method: 'PUT', path: '/api/v4/kpi-rules/sets/rule-v2',
      body: { expectedVersion: 3, action: 'save', ruleSet: { id: 'rule-v2', applyFrom: '2099-12-31' } },
    });
    expect(saved).toMatchObject({ id: 'rule-v2', version: 4, applyFrom: '2099-12-31' });
    expect(cachedRules()).toEqual(JSON.parse(JSON.stringify(rulesServer.state.collection)));
    expect(loadRules('rule-v2')).toMatchObject({ version: 4, applyFrom: '2099-12-31' });
  });

  it('saveRules lỗi: ném câu của máy chủ, cache không đổi, không tính lại KPI', async () => {
    seed();
    updateCachedItem(DECL_KEY, [{ so_tk: 'TK1', date: '2026-11-10', loaiHinh: 'A11', kpi: 999 }]);
    const rulesBefore = getItem(RULES_KEY);
    const declBefore = getItem(DECL_KEY);
    rulesServer.state.failWith = { status: 409, code: 'version_conflict', message: 'Bộ quy tắc "Rule v2" đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.' };

    await expect(saveRules(loadRules('rule-v2'), { actor: 'admin' })).rejects.toThrow('đã được chỉnh sửa bởi người khác');
    expect(getItem(RULES_KEY)).toBe(rulesBefore);
    expect(getItem(DECL_KEY)).toBe(declBefore);
  });

  // design 7.4 (kpi-reconcile-and-rules): trình duyệt không còn tự tính lại KPI khi lưu; việc đối chiếu do máy chủ làm.
  it('saveRules thành công: không tự tính lại KPI trên trình duyệt, cache tờ khai giữ nguyên', async () => {
    seed();
    updateCachedItem(DECL_KEY, [{ so_tk: 'TK1', date: '2026-11-10', loaiHinh: 'A11', num_items: 5, kpi: 999 }]);
    const declBefore = getItem(DECL_KEY);
    await saveRules(loadRules('rule-v2'), { actor: 'admin', setAsDefault: true });
    expect(getItem(DECL_KEY)).toBe(declBefore);
  });

  it('saveRules với returnResult: trả bộ đã lưu kèm licenseReconcile của máy chủ (null khi máy chủ không gửi)', async () => {
    seed();
    const summary = { changed: 4, stamped: 6, alreadyCurrent: 20, failed: null };
    rulesServer.state.licenseReconcile = summary;
    const result = await saveRules(loadRules('rule-v2'), { actor: 'admin', setAsDefault: true, returnResult: true });
    expect(result.ruleSet).toMatchObject({ id: 'rule-v2', version: 4 });
    expect(result.licenseReconcile).toEqual(summary);

    rulesServer.state.licenseReconcile = undefined;
    const plain = await saveRules(loadRules('rule-v2'), { actor: 'admin', returnResult: true });
    expect(plain.licenseReconcile).toBeNull();
  });

  it('saveRules bộ chưa có và addRuleSet: tạo bộ mới, trả bộ có mã của máy chủ', async () => {
    seed();
    const created = await saveRules({ ...DEFAULT_RULES, id: 'rule-moi', name: 'Bộ mới' }, { actor: 'admin' });
    expect(writeCalls()[0]).toMatchObject({ method: 'POST', path: '/api/v4/kpi-rules/sets', body: { ruleSet: { id: 'rule-moi' } } });
    expect(created).toMatchObject({ id: 'rule-moi', name: 'Bộ mới' });

    const added = await addRuleSet({ ...DEFAULT_RULES, id: 'rule-them', name: 'Bộ thêm' }, { actor: 'admin' });
    expect(writeCalls()[1]).toMatchObject({ method: 'POST', path: '/api/v4/kpi-rules/sets' });
    expect(added.id).toBe('rule-them');
    expect(loadRuleSets().sets.map((entry) => entry.id)).toEqual(['rule-v2', 'rule-x', 'rule-moi', 'rule-them']);
  });

  it('không gửi bậc "từ X trở lên" dưới dạng to = null', async () => {
    seed();
    const base = DEFAULT_RULES.groups.group1;
    const rule = { ...loadRules('rule-v2'), groups: { ...DEFAULT_RULES.groups, group1: { ...base, perItem: 0, tierMode: 'highest', tiers: [{ from: 1, to: 9, add: 1 }, { from: 10, add: 5 }] } } };
    await saveRules(rule, { actor: 'admin' });

    const openTiers = [{ from: 1, to: 9, add: 1 }, { from: 10, add: 5 }];
    expect(writeCalls()[0].body.ruleSet.groups.group1.tiers).toEqual(openTiers);

    // Đọc lại rồi lưu lần nữa (đường người dùng đi mỗi lần bấm Lưu): bậc mở vẫn còn và vẫn được tính.
    const expected = Math.round((Number(base.base || 0) + 5) * 10) / 10;
    expect(computeKPI({ loaiHinh: base.codes[0], num_items: 50 }, loadRules('rule-v2'))).toBe(expected);
    await saveRules(loadRules('rule-v2'), { actor: 'admin' });
    expect(writeCalls()[1].body.ruleSet.groups.group1.tiers).toEqual(openTiers);
    expect(computeKPI({ loaiHinh: base.codes[0], num_items: 50 }, loadRules('rule-v2'))).toBe(expected);
  });

  it('restoreRuleVersion: ghi đè có chủ đích (không gửi expectedVersion), trả phiên bản mới của máy chủ', async () => {
    seed();
    // Bản lưu cũ có ngày áp dụng dạng ISO: gửi đúng phần ngày để máy chủ không từ chối.
    const snapshot = { ...DEFAULT_RULES, id: 'rule-v2', name: 'Rule v2 cũ', version: 1, applyFrom: '2026-03-01T00:00:00.000Z' };
    const restored = await restoreRuleVersion(snapshot, { actor: 'admin' });

    const call = writeCalls()[0];
    expect(call).toMatchObject({ method: 'PUT', path: '/api/v4/kpi-rules/sets/rule-v2', body: { action: 'restore', restoredFromVersion: 1 } });
    expect(call.body).not.toHaveProperty('expectedVersion');
    expect(call.body.ruleSet.applyFrom).toBe('2026-03-01');
    expect(restored).toMatchObject({ id: 'rule-v2', name: 'Rule v2 cũ', version: 4 });
  });

  it('setDefaultRule: chờ máy chủ rồi mới đổi cache; bộ đã mặc định thì không gửi', async () => {
    seed();
    const same = await setDefaultRule('rule-v2', { actor: 'admin' });
    expect(same.activeId).toBe('rule-v2');
    expect(writeCalls()).toEqual([]);

    const updated = await setDefaultRule('rule-x', { actor: 'admin', expectedVersion: 1 });
    expect(writeCalls()[0]).toMatchObject({
      method: 'POST',
      path: '/api/v4/kpi-rules/rule-x/activate',
      body: { expectedVersion: 1 },
    });
    expect(updated.activeId).toBe('rule-x');
    expect(cachedRules().activeId).toBe('rule-x');
  });

  it('setDefaultRule, deleteRule, restoreRuleCollection lỗi: ném lỗi, cache không đổi', async () => {
    seed();
    const before = getItem(RULES_KEY);
    rulesServer.state.failWith = { status: 403, code: 'forbidden', message: 'Bạn không có quyền quản lý bộ quy tắc KPI.' };

    await expect(setDefaultRule('rule-x', { actor: 'nv' })).rejects.toThrow('Bạn không có quyền quản lý bộ quy tắc KPI.');
    await expect(deleteRule('rule-x', { actor: 'nv' })).rejects.toThrow('Bạn không có quyền quản lý bộ quy tắc KPI.');
    await expect(restoreRuleCollection(twoSets(), { actor: 'nv' })).rejects.toThrow('Bạn không có quyền quản lý bộ quy tắc KPI.');
    expect(getItem(RULES_KEY)).toBe(before);
  });

  it('trả cảnh báo đối chiếu thất bại sau khi đổi bộ mặc định thành công', async () => {
    seed();
    const collection = { ...twoSets(), activeId:'rule-x' };
    fetchWithAuth.mockImplementation(async () => ({ok:true,status:200,json:async()=>({ok:true,data:{collection,licenseReconcile:{failed:'Thử lại'}}})}));
    expect(await setDefaultRule('rule-x')).toMatchObject({activeId:'rule-x',reconcileFailure:'Thử lại'});
    expect(cachedRules()).not.toHaveProperty('reconcileFailure');
  });

  it('máy chủ trả dữ liệu thiếu tập quy tắc: báo lỗi, cache không đổi', async () => {
    seed();
    const before = getItem(RULES_KEY);
    fetchWithAuth.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, data: {} }) }));
    await expect(setDefaultRule('rule-x', { actor: 'admin' })).rejects.toThrow('Máy chủ không trả về bộ quy tắc đã lưu. Vui lòng tải lại trang.');
    expect(getItem(RULES_KEY)).toBe(before);
  });
});

// mst-assignment-periods R14.10 (O1, Lan chốt 01/12/2026): tờ khai có nhiều đại lý thì loại trừ
// giấy phép khi BẤT KỲ đại lý nào của tờ khai loại trừ mã đó.
describe('computeKPI: tờ khai nhiều đại lý (R14.10)', () => {
  const rules = {
    ...DEFAULT_RULES,
    license: {
      ...DEFAULT_RULES.license,
      exclude: {
        codes: [],
        agencies: [
          { agency: 'AAA', codes: ['ZB02'] },
          { agency: 'BBB LOGISTICS', codes: ['ZB03'] },
        ],
      },
    },
  };
  const row = (agency) => ({ loaiHinh: 'E11', num_items: 3, licenseCodes: ['ZB02', 'ZB03', 'ZC01'], agency });

  it.each([
    ['AAA', 1.0, 'một đại lý: như trước, chỉ loại ZB02'],
    ['AAA, BBB LOGISTICS', 0.8, 'hai đại lý: gộp loại trừ ZB02 và ZB03'],
    ['bbb logistics; aaa', 0.8, 'dấu chấm phẩy, khác hoa thường, đảo thứ tự'],
    ['AAA, CCC', 1.0, 'đại lý lạ trong danh sách không loại thêm gì'],
    ['CCC', 1.4, 'đại lý lạ: không loại gì'],
    ['', 1.4, 'không có đại lý: không loại gì'],
  ])('đại lý "%s" → %s điểm (%s)', (agency, expected) => {
    expect(computeKPI(row(agency), rules)).toBe(expected);
  });
});

describe('fetchRulesHistoryFromServer (design 7.6)', () => {
  it('giu nguyen truong may chu gui: id chuoi cua hang lich su, ruleId, version, actor, action, snapshot', async () => {
    const rules = {
      id: 'rule-v2', name: 'Rule v2', version: 4, applyFrom: '',
      groups: { group1: { key: 'group1', title: 'Nhóm 1', codes: ['A11'], base: 1, perItem: 0.1, tiers: [] } },
      license: { defaultPoints: 0.3, codePoints: [], exclude: { codes: [], agencies: [] } },
      bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
    };
    rulesServer.state.history.unshift({
      id: 7, ruleId: 'rule-v2', version: 4, name: 'Rule v2',
      action: 'import', actor: 'lan', savedAt: '2026-12-01T10:00:00.000Z', rules,
    });

    const entries = await fetchRulesHistoryFromServer();

    expect(entries).toHaveLength(1);
    expect(entries[0].id).toBe('7');
    expect(entries[0].ruleId).toBe('rule-v2');
    expect(entries[0].version).toBe(4);
    expect(entries[0].action).toBe('import');
    expect(entries[0].actor).toBe('lan');
    expect(entries[0].snapshot).toBeTruthy();
    expect(entries[0].snapshot.name).toBe('Rule v2');
    expect(entries[0].updatedAt).toBe('2026-12-01T10:00:00.000Z');
  });

  it('entry khong co rules hop le bi loai bo', async () => {
    rulesServer.state.history.unshift({ id: 8, ruleId: 'x', version: 1, action: 'save', actor: 'a', savedAt: '2026-12-01T10:00:00.000Z', rules: null });
    const entries = await fetchRulesHistoryFromServer();
    expect(entries.find((entry) => entry.id === '8')).toBeUndefined();
  });
});

describe('normalizeRule: nhom dong (them Nhom 4+)', () => {
  it('giu nguyen group4 khi chuan hoa thay vi xoa lang', async () => {
    const { normalizeRule } = await import('@/lib/rules.js');
    const input = {
      id: 'rule-v2',
      groups: {
        group1: { key: 'group1', title: 'Nhóm 1', codes: ['E11'], base: 0.2, perItem: 0.1, tierMode: 'per_item', tiers: [] },
        group4: { key: 'group4', title: 'Nhóm 4', description: 'Phức tạp cao', codes: ['C11'], base: 0.5, perItem: 0.3, tierMode: 'per_item', tiers: [] },
      },
    };
    const out = normalizeRule(input);
    expect(out.groups.group4).toBeDefined();
    expect(out.groups.group4.title).toBe('Nhóm 4');
    expect(out.groups.group4.codes).toEqual(['C11']);
    expect(out.groups.group4.base).toBe(0.5);
    expect(out.groups.group1).toBeDefined();
  });

  it('bi danh cu group34 van xep vao group3, khong sinh nhom group34 rieng', async () => {
    const { normalizeRule } = await import('@/lib/rules.js');
    const input = {
      id: 'rule-v2',
      groups: {
        group34: { key: 'group34', title: 'Nhóm 3 cũ', codes: ['H11'], base: 0.2, perItem: 0.2, tierMode: 'per_item', tiers: [] },
      },
    };
    const out = normalizeRule(input);
    expect(out.groups.group34).toBeUndefined();
    expect(out.groups.group3.codes).toEqual(['H11']);
  });
});


// spec unknown-type-codes: sau khi lưu bộ quy tắc thành công, phát window event "kpi:rules-saved"
// để danh sách mã loại hình chưa phân loại (useUnknownTypeCodes) tải lại ngay.
describe('saveRules phat su kien kpi:rules-saved', () => {
  it('luu thanh cong: event kpi:rules-saved duoc dispatch', async () => {
    const events = [];
    const listener = () => events.push('saved');
    window.addEventListener('kpi:rules-saved', listener);
    try {
      await saveRules({ ...DEFAULT_RULES, id: 'rule-event-test', name: 'Rule event' }, { actor: 'tester', ruleId: 'rule-event-test' });
    } finally {
      window.removeEventListener('kpi:rules-saved', listener);
    }
    expect(events).toEqual(['saved']);
  });
});
