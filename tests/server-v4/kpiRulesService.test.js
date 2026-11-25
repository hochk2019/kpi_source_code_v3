import { describe, expect, it } from 'vitest';

import { KpiRulesService } from '../../server-v4/src/modules/kpi-rules/kpiRulesService.ts';
import { createMemoryKpiRulesStore } from '../helpers/kpiRulesMemoryStore.js';

// v4-save-paths 6.7: thao tác ghi bộ quy tắc qua một giao dịch của store; không còn bản sao trong bộ nhớ của service.
const actor = (username, permissions) => ({ username, role: 'staff', name: username, permissions, memberId: null, memberName: null, teamId: null, teamName: null });
const MANAGER = actor('admin', { rulesEdit: true });
const STAFF = actor('nv.lan', {});
const set = (id, name, extra = {}) => ({ id, name, version: 3, applyFrom: '', groups: { g: { tiers: [{ from: 1, to: 5, add: 2 }] } }, license: {}, bonuses: {}, ...extra });
const seed = () => ({ version: 2, activeId: 'rule-v2', sets: [set('rule-v2', 'Rule v2'), set('rule-x', 'Rule X')] });

function setup(options) {
  const store = createMemoryKpiRulesStore(seed(), options);
  const repository = { getRuleCollection: async () => store.state.collection };
  return { store, service: new KpiRulesService(repository, store) };
}

describe('KpiRulesService ghi bộ quy tắc', () => {
  it('không có quyền: 403, không mở giao dịch', async () => {
    const { service, store } = setup();
    const forbidden = { statusCode: 403, code: 'forbidden', message: 'Bạn không có quyền quản lý bộ quy tắc KPI.' };
    await expect(service.saveRuleSet(STAFF, 'rule-v2', { ruleSet: set('rule-v2', 'X') })).rejects.toMatchObject(forbidden);
    await expect(service.createRuleSet(STAFF, { ruleSet: set('rule-n', 'N') })).rejects.toMatchObject(forbidden);
    await expect(service.deleteRuleSet(STAFF, 'rule-x', {})).rejects.toMatchObject(forbidden);
    await expect(service.restoreCollection(STAFF, { collection: seed() })).rejects.toMatchObject(forbidden);
    expect(store.runInTransaction).not.toHaveBeenCalled();
  });

  it('lưu: phiên bản +1, giữ nguyên văn nội dung, ghi một mục lịch sử save', async () => {
    const { service, store } = setup();
    const result = await service.saveRuleSet(MANAGER, 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2', { applyFrom: '2099-12-31', la: 1 }), expectedVersion: 3 });

    expect(result.ruleSet).toMatchObject({ id: 'rule-v2', version: 4, applyFrom: '2099-12-31', la: 1, groups: { g: { tiers: [{ from: 1, to: 5, add: 2 }] } } });
    expect(result.collection.sets.find((entry) => entry.id === 'rule-v2').version).toBe(4);
    expect(store.state.history).toHaveLength(1);
    expect(store.state.history[0]).toMatchObject({ ruleId: 'rule-v2', version: 4, name: 'Rule v2', action: 'save', actor: 'admin' });
    expect(store.state.history[0].rules.applyFrom).toBe('2099-12-31');
    expect(store.calls.setActive).toBe(0);
  });

  it('import và khôi phục phiên bản ghi lịch sử theo đúng loại; setAsDefault đổi bộ mặc định', async () => {
    const { service, store } = setup();
    await service.saveRuleSet(MANAGER, 'rule-x', { ruleSet: set('rule-x', 'Rule X'), action: 'import', setAsDefault: true });
    await service.saveRuleSet(MANAGER, 'rule-x', { ruleSet: set('rule-x', 'Rule X'), action: 'restore' });
    expect(store.state.history.map((entry) => entry.action)).toEqual(['restore', 'import']);
    expect(store.state.collection.activeId).toBe('rule-x');
  });

  it('lệch phiên bản: 409 và không ghi gì', async () => {
    const { service, store } = setup();
    await expect(service.saveRuleSet(MANAGER, 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2'), expectedVersion: 1 })).rejects.toMatchObject({ statusCode: 409, code: 'version_conflict' });
    expect(store.state.collection).toEqual(seed());
    expect(store.state.history).toEqual([]);
  });

  it('thêm bộ mới: chèn một dòng, không ghi lịch sử', async () => {
    const { service, store } = setup();
    const result = await service.createRuleSet(MANAGER, { ruleSet: set('rule-new', 'Bộ mới'), setAsDefault: true });
    expect(result.ruleSet).toMatchObject({ id: 'rule-new', version: 4 });
    expect(result.collection).toMatchObject({ activeId: 'rule-new' });
    expect(result.collection.sets).toHaveLength(3);
    expect(store.calls).toMatchObject({ insertRuleSet: 1, replaceAll: 0, appendHistory: 0 });
  });

  it('xóa bộ mặc định: bộ đầu tiên còn lại thành mặc định', async () => {
    const { service, store } = setup();
    const result = await service.deleteRuleSet(MANAGER, 'rule-v2', { expectedVersion: 3 });
    expect(result.collection).toMatchObject({ activeId: 'rule-x' });
    expect(result.collection.sets.map((entry) => entry.id)).toEqual(['rule-x']);
    await expect(service.deleteRuleSet(MANAGER, 'rule-x', {})).rejects.toMatchObject({ statusCode: 409, code: 'last_rule_set' });
    expect(store.state.collection.sets).toHaveLength(1);
  });

  it('đặt mặc định: bộ đã mặc định thì không ghi; bộ khác thì đổi; không có thì 404', async () => {
    const { service, store } = setup();
    await service.activateRuleSet(MANAGER, 'rule-v2');
    expect(store.calls.setActive).toBe(0);
    const result = await service.activateRuleSet(MANAGER, 'rule-x');
    expect(result).toMatchObject({ activeId: 'rule-x', ruleSetCount: 2, collection: { activeId: 'rule-x' } });
    await expect(service.activateRuleSet(MANAGER, 'khong-co')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('khôi phục toàn bộ: thay tập quy tắc, ghi lịch sử restore_collection cho từng bộ', async () => {
    const { service, store } = setup();
    const result = await service.restoreCollection(MANAGER, { collection: { activeId: 'b', sets: [set('a', 'A', { version: 7 }), set('b', 'B')] } });
    expect(result.collection).toMatchObject({ version: 2, activeId: 'b' });
    expect(result.collection.sets.map((entry) => [entry.id, entry.version])).toEqual([['a', 7], ['b', 3]]);
    expect(store.state.history.map((entry) => [entry.ruleId, entry.action]).sort()).toEqual([['a', 'restore_collection'], ['b', 'restore_collection']]);
    await expect(service.restoreCollection(MANAGER, { collection: { activeId: 'a', sets: [set('a', 'A'), set('a', 'A2')] } })).rejects.toMatchObject({ statusCode: 400, code: 'duplicate_rule_id' });
  });

  it('đọc tập quy tắc luôn qua nguồn đọc, không giữ bản sao sau khi ghi', async () => {
    const { service, store } = setup();
    await service.saveRuleSet(MANAGER, 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2') });
    store.state.collection = { version: 2, activeId: 'khac', sets: [set('khac', 'Khác')] };
    await expect(service.getRuleCollection()).resolves.toMatchObject({ activeId: 'khac', ruleSetCount: 1 });
  });

  it('lịch sử: đọc từ store; chế độ không lưu lịch sử trả 501', async () => {
    const { service } = setup();
    await service.saveRuleSet(MANAGER, 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2') });
    await expect(service.listHistory({ limit: 20 })).resolves.toHaveLength(1);
    await expect(setup({ withHistory: false }).service.listHistory({ limit: 20 })).rejects.toMatchObject({
      statusCode: 501, code: 'persistence_unsupported', message: 'Chế độ lưu dự phòng (SQLite) chưa lưu lịch sử quy tắc.',
    });
  });
});