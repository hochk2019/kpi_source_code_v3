import { describe, expect, it, vi } from 'vitest';

import { KpiRulesService } from '../../server-v4/src/modules/kpi-rules/kpiRulesService.ts';
import { createMemoryKpiRulesStore } from '../helpers/kpiRulesMemoryStore.js';
import { LicenseReconcileService } from '../../server-v4/src/modules/declarations/licenseReconcileService.ts';

// v4-save-paths 6.7: thao tác ghi bộ quy tắc qua một giao dịch của store; không còn bản sao trong bộ nhớ của service.
const actor = (username, role, permissions) => ({ username, role, name: username, permissions, memberId: null, memberName: null, teamId: null, teamName: null });
const ADMIN = actor('admin', 'admin', { rulesEdit: true });
const STAFF = actor('nv.lan', 'staff', {});
const set = (id, name, extra = {}) => ({ id, name, version: 3, applyFrom: '', groups: { g: { tiers: [{ from: 1, to: 5, add: 2 }] } }, license: {}, bonuses: {}, ...extra });
const seed = () => ({ version: 2, activeId: 'rule-v2', sets: [set('rule-v2', 'Rule v2'), set('rule-x', 'Rule X')] });

function setup(options) {
  const store = createMemoryKpiRulesStore(seed(), options);
  const repository = { getRuleCollection: async () => store.state.collection };
  return { store, service: new KpiRulesService(repository, store) };
}

describe('KpiRulesService ghi bộ quy tắc', () => {
  const exception = { taxCode:'2300284356', codes:['XJ02'], scope:'direct', action:'exclude', from:'2026-01-01', reason:'Khách tự xin' };
  it('chặn ngoại lệ trùng ở mọi đường ghi, không tạo lịch sử', async () => {
    const { service, store } = setup();
    const invalid = set('rule-v2','Bộ lỗi',{ license:{ exceptions:[exception,exception] } });
    for (const run of [
      () => service.saveRuleSet(ADMIN,'rule-v2',{ruleSet:invalid,action:'import'}),
      () => service.createRuleSet(ADMIN,{ruleSet:{...invalid,id:'new'}}),
      () => service.restoreCollection(ADMIN,{collection:{activeId:invalid.id,sets:[invalid]}}),
    ]) await expect(run()).rejects.toMatchObject({ statusCode:400, code:'invalid_license_exception' });
    expect(store.state.collection).toEqual(seed());
  });

  it('đòi xem trước đúng kỳ, đúng người và đúng số liệu trước khi ghi hồi tố', async () => {
    const { store } = setup();
    const draft = set('rule-v2','Bộ mới',{license:{exceptions:[exception]},applyFrom:'2026-01-01'});
    const body = {ruleSet:draft,effectiveFrom:draft.applyFrom,confirmLicenseHistory:true};
    let previewToken = 'v1';
    const preview = async ruleSet => new LicenseReconcileService({
      readCandidates: async () => [{id:'t1',row_version:previewToken,tax_code:exception.taxCode,
        source_codes:['XJ02'], excluded_codes:[],license_count:1,declared_at:'2026-01-15',payer_decision:{state:'direct'}}]
    },{load:async()=>({ruleSet,stamp:'draft',applyFrom:ruleSet.applyFrom})})
      .preview({kind:'from',from:ruleSet.applyFrom},{mode:'rule_change'});
    const service = new KpiRulesService({},store,undefined,()=>new Date('2026-12-31T00:00:00Z'),preview);
    const save = extras => service.saveRuleSet(ADMIN,'rule-v2',{...body,...extras});
    const error = {statusCode:409,code:'license_history_confirmation'};
    await expect(save({})).rejects.toMatchObject(error);
    const {historyToken} = await service.previewLicenses(ADMIN,draft,preview);
    await expect(save({historyToken,confirmLicenseHistory:false})).rejects.toMatchObject(error);
    await expect(save({historyToken,effectiveFrom:'2026-01-02'})).rejects.toMatchObject(error);
    previewToken = 'v2';
    await expect(save({historyToken})).rejects.toMatchObject(error);
    expect(store.state.history).toHaveLength(0);
    const latest = await service.previewLicenses(ADMIN,draft,preview);
    const result = await save({historyToken: latest.historyToken});
    expect(result.ruleSet.license.exceptions).toEqual([exception]);
    await expect(service.activateRuleSet(ADMIN,'rule-x',{effectiveFrom:draft.applyFrom})).rejects.toMatchObject(error);
  });
  it('không có quyền: 403, không mở giao dịch', async () => {
    const { service, store } = setup();
    const forbidden = { statusCode: 403, code: 'forbidden', message: 'Bạn không có quyền quản lý bộ quy tắc KPI.' };
    await expect(service.saveRuleSet(STAFF, 'rule-v2', { ruleSet: set('rule-v2', 'X') })).rejects.toMatchObject(forbidden);
    await expect(service.createRuleSet(STAFF, { ruleSet: set('rule-n', 'N') })).rejects.toMatchObject(forbidden);
    await expect(service.deleteRuleSet(STAFF, 'rule-x', {})).rejects.toMatchObject(forbidden);
    await expect(service.restoreCollection(STAFF, { collection: seed() })).rejects.toMatchObject(forbidden);
    expect(store.runInTransaction).not.toHaveBeenCalled();
  });

  it.each([
    actor('quan-ly', 'manager', { rulesEdit: true, accountManage: true }),
    actor('admin-chi-xem', 'admin', { rulesEdit: false, accountManage: true }),
  ])('giữ nguyên dữ liệu khi $username không được phép sửa quy tắc', async (denied) => {
    const { service, store } = setup();
    await expect(service.saveRuleSet(denied, 'rule-v2', { ruleSet: set('rule-v2', 'X') }))
      .rejects.toMatchObject({ statusCode: 403, code: 'forbidden' });
    expect(store.runInTransaction).not.toHaveBeenCalled();
    expect(store.state.collection).toEqual(seed());
  });

  it('lưu: phiên bản +1, giữ nguyên văn nội dung, ghi một mục lịch sử save', async () => {
    const { service, store } = setup();
    const result = await service.saveRuleSet(ADMIN, 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2', { applyFrom: '2099-12-31', la: 1 }), expectedVersion: 3 });

    expect(result.ruleSet).toMatchObject({ id: 'rule-v2', version: 4, la: 1, groups: { g: { tiers: [{ from: 1, to: 5, add: 2 }] } } });
    // T8: bộ đang áp dụng thì applyFrom do máy chủ đóng dấu theo ngày áp dụng (mặc định hôm nay), không giữ giá trị gửi lên.
    expect(result.ruleSet.applyFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(result.ruleSet.applyFrom).not.toBe('2099-12-31');
    expect(result.collection.sets.find((entry) => entry.id === 'rule-v2').version).toBe(4);
    expect(store.state.history).toHaveLength(1);
    expect(store.state.history[0]).toMatchObject({ ruleId: 'rule-v2', version: 4, name: 'Rule v2', action: 'save', actor: 'admin' });
    expect(store.state.history[0].rules.applyFrom).toBe(result.ruleSet.applyFrom);
    expect(store.calls.setActive).toBe(0);
  });

  it('import và khôi phục phiên bản ghi lịch sử theo đúng loại; setAsDefault đổi bộ mặc định', async () => {
    const { service, store } = setup();
    await service.saveRuleSet(ADMIN, 'rule-x', { ruleSet: set('rule-x', 'Rule X'), action: 'import', setAsDefault: true });
    await service.saveRuleSet(ADMIN, 'rule-x', { ruleSet: set('rule-x', 'Rule X'), action: 'restore' });
    expect(store.state.history.map((entry) => entry.action)).toEqual(['restore', 'import']);
    expect(store.state.collection.activeId).toBe('rule-x');
  });

  it('lệch phiên bản: 409 và không ghi gì', async () => {
    const { service, store } = setup();
    await expect(service.saveRuleSet(ADMIN, 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2'), expectedVersion: 1 })).rejects.toMatchObject({ statusCode: 409, code: 'version_conflict' });
    expect(store.state.collection).toEqual(seed());
    expect(store.state.history).toEqual([]);
  });

  it('thêm bộ mới: chèn một dòng, không ghi lịch sử', async () => {
    const { service, store } = setup();
    const result = await service.createRuleSet(ADMIN, { ruleSet: set('rule-new', 'Bộ mới'), setAsDefault: true });
    expect(result.ruleSet).toMatchObject({ id: 'rule-new', version: 4 });
    expect(result.collection).toMatchObject({ activeId: 'rule-new' });
    expect(result.collection.sets).toHaveLength(3);
    expect(store.calls).toMatchObject({ insertRuleSet: 1, replaceAll: 0, appendHistory: 0 });
  });

  it('xóa bộ đang áp dụng: 409 active_rule_set; xóa bộ thường được, bộ cuối cùng không xóa được', async () => {
    const { service, store } = setup();
    await expect(service.deleteRuleSet(ADMIN, 'rule-v2', { expectedVersion: 3 })).rejects.toMatchObject({ statusCode: 409, code: 'active_rule_set' });
    expect(store.state.collection.sets).toHaveLength(2);
    const result = await service.deleteRuleSet(ADMIN, 'rule-x', { expectedVersion: 3 });
    expect(result.collection).toMatchObject({ activeId: 'rule-v2' });
    expect(result.collection.sets.map((entry) => entry.id)).toEqual(['rule-v2']);
    await expect(service.deleteRuleSet(ADMIN, 'rule-v2', {})).rejects.toMatchObject({ statusCode: 409, code: 'last_rule_set' });
    expect(store.state.collection.sets).toHaveLength(1);
  });

  it('đặt mặc định: bộ đã mặc định thì không ghi; bộ khác thì đổi; không có thì 404', async () => {
    const { service, store } = setup();
    await service.activateRuleSet(ADMIN, 'rule-v2');
    expect(store.calls.setActive).toBe(0);
    const result = await service.activateRuleSet(ADMIN, 'rule-x');
    expect(result).toMatchObject({ activeId: 'rule-x', ruleSetCount: 2, collection: { activeId: 'rule-x' } });
    await expect(service.activateRuleSet(ADMIN, 'khong-co')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('khôi phục toàn bộ: thay tập quy tắc, ghi lịch sử restore_collection cho từng bộ', async () => {
    const { service, store } = setup();
    const result = await service.restoreCollection(ADMIN, { collection: { activeId: 'b', sets: [set('a', 'A', { version: 7 }), set('b', 'B')] } });
    expect(result.collection).toMatchObject({ version: 2, activeId: 'b' });
    expect(result.collection.sets.map((entry) => [entry.id, entry.version])).toEqual([['a', 7], ['b', 3]]);
    expect(store.state.history.map((entry) => [entry.ruleId, entry.action]).sort()).toEqual([['a', 'restore_collection'], ['b', 'restore_collection']]);
    await expect(service.restoreCollection(ADMIN, { collection: { activeId: 'a', sets: [set('a', 'A'), set('a', 'A2')] } })).rejects.toMatchObject({ statusCode: 400, code: 'duplicate_rule_id' });
  });

  it('đọc tập quy tắc luôn qua nguồn đọc, không giữ bản sao sau khi ghi', async () => {
    const { service, store } = setup();
    await service.saveRuleSet(ADMIN, 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2') });
    store.state.collection = { version: 2, activeId: 'khac', sets: [set('khac', 'Khác')] };
    await expect(service.getRuleCollection()).resolves.toMatchObject({ activeId: 'khac', ruleSetCount: 1 });
  });

  it('lịch sử: đọc từ store; chế độ không lưu lịch sử trả 501', async () => {
    const { service } = setup();
    await service.saveRuleSet(ADMIN, 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2') });
    await expect(service.listHistory({ limit: 20 })).resolves.toHaveLength(1);
    await expect(setup({ withHistory: false }).service.listHistory({ limit: 20 })).rejects.toMatchObject({
      statusCode: 501, code: 'persistence_unsupported', message: 'Chế độ lưu dự phòng (SQLite) chưa lưu lịch sử quy tắc.',
    });
  });
});

// spec kpi-reconcile-and-rules B4 (design 5.3): lưu/kích hoạt/khôi phục bộ đang áp dụng thì gọi callback
// đối chiếu sau khi giao dịch đã ghi xong; kết quả nằm trong trường licenseReconcile của phản hồi.
describe('KpiRulesService afterActiveRuleChange (B4)', () => {
  const SUMMARY = {
    checked: 10, changed: 2, stamped: 3, skippedNoSource: 4, skippedReviewed: 1,
    skippedManual: 0, skippedBeforeApplyFrom: 0, alreadyCurrent: 0,
    ruleStamp: 'rule-v2@2026-12-01', ruleSetName: 'Rule v2', failed: null,
  };

  function setupWithCallback(callback) {
    const store = createMemoryKpiRulesStore(seed());
    const repository = { getRuleCollection: async () => store.state.collection };
    const service = new KpiRulesService(repository, store, callback);
    return { store, service };
  }

  it('lưu bộ đang áp dụng: callback gọi đúng một lần sau khi ghi, licenseReconcile là kết quả của nó', async () => {
    const seen = [];
    const afterActiveRuleChange = vi.fn(async ({ actor }) => {
      seen.push({ actor, versionNow: store.state.collection.sets.find((entry) => entry.id === 'rule-v2').version });
      return SUMMARY;
    });
    const { store, service } = setupWithCallback(afterActiveRuleChange);

    const result = await service.saveRuleSet(ADMIN, 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2') });

    expect(afterActiveRuleChange).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([{ actor: 'admin', versionNow: 4 }]);
    expect(result.licenseReconcile).toEqual(SUMMARY);
    expect(result.ruleSet).toMatchObject({ id: 'rule-v2', version: 4 });
  });

  it('lưu bộ KHÔNG áp dụng: callback không gọi, licenseReconcile null', async () => {
    const afterActiveRuleChange = vi.fn(async () => SUMMARY);
    const { service } = setupWithCallback(afterActiveRuleChange);

    const result = await service.saveRuleSet(ADMIN, 'rule-x', { ruleSet: set('rule-x', 'Rule X') });

    expect(afterActiveRuleChange).not.toHaveBeenCalled();
    expect(result.licenseReconcile).toBeNull();
  });

  it('kích hoạt: callback gọi đúng một lần', async () => {
    const afterActiveRuleChange = vi.fn(async () => SUMMARY);
    const { service } = setupWithCallback(afterActiveRuleChange);

    const result = await service.activateRuleSet(ADMIN, 'rule-x');

    expect(afterActiveRuleChange).toHaveBeenCalledTimes(1);
    expect(afterActiveRuleChange).toHaveBeenCalledWith({ actor: 'admin' });
    expect(result.licenseReconcile).toEqual(SUMMARY);
  });

  it('callback ném lỗi: việc lưu vẫn thành công, licenseReconcile.failed là câu tiếng Việt', async () => {
    const afterActiveRuleChange = vi.fn(async () => { throw new Error('reconcile store down'); });
    const { store, service } = setupWithCallback(afterActiveRuleChange);

    const result = await service.saveRuleSet(ADMIN, 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2') });

    expect(result.ruleSet).toMatchObject({ id: 'rule-v2', version: 4 });
    expect(store.state.collection.sets.find((entry) => entry.id === 'rule-v2').version).toBe(4);
    expect(typeof result.licenseReconcile.failed).toBe('string');
    expect(result.licenseReconcile.failed.length).toBeGreaterThan(0);
    expect(result.licenseReconcile.failed).not.toBe('reconcile store down');
  });

  it('khôi phục toàn bộ: callback gọi đúng một lần', async () => {
    const afterActiveRuleChange = vi.fn(async () => SUMMARY);
    const { service } = setupWithCallback(afterActiveRuleChange);

    const result = await service.restoreCollection(ADMIN, { collection: { activeId: 'a', sets: [set('a', 'A')] } });

    expect(afterActiveRuleChange).toHaveBeenCalledTimes(1);
    expect(result.licenseReconcile).toEqual(SUMMARY);
  });

  it('thêm bộ mới và xóa bộ: callback không gọi', async () => {
    const afterActiveRuleChange = vi.fn(async () => SUMMARY);
    const { service } = setupWithCallback(afterActiveRuleChange);

    const created = await service.createRuleSet(ADMIN, { ruleSet: set('rule-new', 'Mới'), setAsDefault: true });
    const deleted = await service.deleteRuleSet(ADMIN, 'rule-v2', {});

    expect(afterActiveRuleChange).not.toHaveBeenCalled();
    expect(created.licenseReconcile).toBeNull();
    expect(deleted.licenseReconcile).toBeNull();
  });
});
