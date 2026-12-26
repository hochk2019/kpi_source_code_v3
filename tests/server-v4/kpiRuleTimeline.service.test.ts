import { describe, expect, it } from 'vitest';

import { KpiRulesService } from '../../server-v4/src/modules/kpi-rules/kpiRulesService.ts';
import { createMemoryKpiRulesStore } from '../helpers/kpiRulesMemoryStore.js';

// spec kpi-date-effective-scoring A3 (design 4.2): mọi lệnh thay đổi bộ quy tắc đang áp dụng
// ghi một mốc vào lịch áp dụng trong cùng giao dịch. Kỳ vọng lấy từ bảng test của spec, không từ code.
const actor = (username: string, permissions: Record<string, boolean>) => ({
  username, role: 'staff', name: username, permissions, memberId: null, memberName: null, teamId: null, teamName: null,
});
const MANAGER = actor('admin', { rulesEdit: true });
// 17:30 UTC = 00:30 ngày hôm sau giờ Việt Nam → kiểm chứng việc lấy "hôm nay" theo giờ Việt.
const FIXED_CLOCK = () => new Date('2026-12-04T17:30:00Z');
const set = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id, name, version: 3, applyFrom: '', updatedAt: '2026-11-01T00:00:00.000Z',
  groups: { g: { tiers: [{ from: 1, to: 5, add: 2 }] } }, license: {}, bonuses: {}, ...extra,
});
const seed = () => ({ version: 2 as const, activeId: 'rule-v2', sets: [set('rule-v2', 'Rule v2'), set('rule-x', 'Rule X')] });

function setup(options?: { timelineError?: Error }) {
  const store = createMemoryKpiRulesStore(seed(), options);
  const repository = { getRuleCollection: async () => store.state.collection };
  return { store, service: new KpiRulesService(repository as never, store as never, undefined, FIXED_CLOCK) };
}

describe('KpiRulesService ghi lịch áp dụng (A3)', () => {
  it('lưu bộ đang áp dụng, lịch rỗng: ghi mốc gốc (ảnh chụp trước khi lưu) rồi mốc save', async () => {
    const { service, store } = setup();
    await service.saveRuleSet(MANAGER, 'rule-v2', {
      ruleSet: set('rule-v2', 'Rule v2'), expectedVersion: 3, effectiveFrom: '2026-12-10',
    } as never);

    expect(store.state.timeline).toHaveLength(2);
    const [baseline, entry] = store.state.timeline;
    expect(baseline).toMatchObject({
      effectiveFrom: null, action: 'baseline', actor: 'admin', ruleSetId: 'rule-v2', ruleVersion: 3,
    });
    expect(baseline.rules).toMatchObject({ version: 3, applyFrom: '' });
    expect(entry).toMatchObject({
      effectiveFrom: '2026-12-10', action: 'save', actor: 'admin', ruleSetId: 'rule-v2', ruleVersion: 4,
    });
    expect(entry.rules).toMatchObject({ version: 4, applyFrom: '2026-12-10' });
  });

  it('lưu lại với ngày sớm hơn: mốc cũ từ ngày đó trở đi bị thay, mốc mới hiệu lực', async () => {
    const { service, store } = setup();
    await service.saveRuleSet(MANAGER, 'rule-v2', {
      ruleSet: set('rule-v2', 'Rule v2'), expectedVersion: 3, effectiveFrom: '2026-12-10',
    } as never);
    await service.saveRuleSet(MANAGER, 'rule-v2', {
      ruleSet: set('rule-v2', 'Rule v2'), expectedVersion: 4, effectiveFrom: '2026-12-01',
    } as never);

    expect(store.state.timeline).toHaveLength(3);
    const [baseline, replaced, current] = store.state.timeline;
    expect(baseline.effectiveFrom).toBeNull();
    expect(baseline.supersededAt).toBeUndefined();
    expect(replaced.effectiveFrom).toBe('2026-12-10');
    expect(replaced.supersededAt).toBeTruthy();
    expect(current).toMatchObject({ effectiveFrom: '2026-12-01', action: 'save', ruleVersion: 5 });
    expect(current.supersededAt).toBeUndefined();
  });

  it('lưu bộ không áp dụng: không ghi mốc nào', async () => {
    const { service, store } = setup();
    await service.saveRuleSet(MANAGER, 'rule-x', {
      ruleSet: set('rule-x', 'Rule X'), expectedVersion: 3, effectiveFrom: '2026-12-10',
    } as never);
    expect(store.state.timeline).toEqual([]);
  });

  it('đặt mặc định: mốc action activate; bộ được đặt giữ nguyên phiên bản và thời điểm cập nhật', async () => {
    const { service, store } = setup();
    await service.activateRuleSet(MANAGER, 'rule-x', { effectiveFrom: '2026-12-15' } as never);

    expect(store.state.timeline).toHaveLength(2);
    const [baseline, entry] = store.state.timeline;
    expect(baseline).toMatchObject({ effectiveFrom: null, action: 'baseline', ruleSetId: 'rule-v2' });
    expect(entry).toMatchObject({
      effectiveFrom: '2026-12-15', action: 'activate', actor: 'admin', ruleSetId: 'rule-x', ruleVersion: 3,
    });
    expect(entry.rules).toMatchObject({ version: 3, applyFrom: '2026-12-15', updatedAt: '2026-11-01T00:00:00.000Z' });
    const ruleX = store.state.collection.sets.find((row: { id: string }) => row.id === 'rule-x');
    expect(ruleX).toMatchObject({ version: 3, applyFrom: '2026-12-15', updatedAt: '2026-11-01T00:00:00.000Z' });
  });

  it('K04: bộ B đổi sau xem trước thì kích hoạt với phiên bản cũ trả 409 và giữ nguyên lịch', async () => {
    const { service, store } = setup();
    await service.saveRuleSet(MANAGER, 'rule-x', {
      ruleSet: set('rule-x', 'Rule X'), expectedVersion: 3, effectiveFrom: '2026-12-10',
    } as never);
    expect(store.state.collection.sets.find((row: { id: string }) => row.id === 'rule-x')?.version).toBe(4);
    const timelineBefore = JSON.parse(JSON.stringify(store.state.timeline));
    const activeBefore = store.state.collection.activeId;

    await expect(
      service.activateRuleSet(MANAGER, 'rule-x', { effectiveFrom: '2026-12-15', expectedVersion: 3 } as never),
    ).rejects.toMatchObject({ statusCode: 409, code: 'stale_rule_set' });

    expect(store.state.collection.activeId).toBe(activeBefore);
    expect(store.state.timeline).toEqual(timelineBefore);
    expect(store.calls.setActive).toBe(0);
  });

  it('thêm bộ mới làm mặc định: mốc action create', async () => {
    const { service, store } = setup();
    await service.createRuleSet(MANAGER, {
      ruleSet: set('rule-new', 'Bộ mới'), setAsDefault: true, effectiveFrom: '2026-12-20',
    } as never);

    expect(store.state.timeline).toHaveLength(2);
    const [baseline, entry] = store.state.timeline;
    expect(baseline).toMatchObject({ effectiveFrom: null, action: 'baseline', ruleSetId: 'rule-v2' });
    expect(entry).toMatchObject({
      effectiveFrom: '2026-12-20', action: 'create', actor: 'admin', ruleSetId: 'rule-new',
    });
    expect(entry.rules).toMatchObject({ applyFrom: '2026-12-20' });
  });

  it('khôi phục toàn bộ: mốc action restore_collection cho bộ đang áp dụng sau khôi phục', async () => {
    const { service, store } = setup();
    await service.restoreCollection(MANAGER, {
      collection: { activeId: 'b', sets: [set('a', 'A', { version: 7 }), set('b', 'B')] },
      effectiveFrom: '2026-12-25',
    } as never);

    expect(store.state.timeline).toHaveLength(2);
    const [baseline, entry] = store.state.timeline;
    expect(baseline).toMatchObject({ effectiveFrom: null, action: 'baseline', ruleSetId: 'rule-v2' });
    expect(entry).toMatchObject({
      effectiveFrom: '2026-12-25', action: 'restore_collection', actor: 'admin', ruleSetId: 'b',
    });
    expect(entry.rules).toMatchObject({ version: 3, applyFrom: '2026-12-25' });
  });

  it('không gửi ngày áp dụng: mặc định hôm nay theo giờ Việt Nam', async () => {
    const { service, store } = setup();
    await service.saveRuleSet(MANAGER, 'rule-v2', {
      ruleSet: set('rule-v2', 'Rule v2'), expectedVersion: 3,
    } as never);
    const entry = store.state.timeline[1];
    expect(entry.effectiveFrom).toBe('2026-12-05');
    expect(entry.rules).toMatchObject({ applyFrom: '2026-12-05' });
  });

  it('ngày áp dụng không hợp lệ: 400 invalid_effective_from, không mở giao dịch', async () => {
    const { service, store } = setup();
    await expect(service.saveRuleSet(MANAGER, 'rule-v2', {
      ruleSet: set('rule-v2', 'Rule v2'), expectedVersion: 3, effectiveFrom: '2026-02-30',
    } as never)).rejects.toMatchObject({ statusCode: 400, code: 'invalid_effective_from' });
    expect(store.runInTransaction).not.toHaveBeenCalled();
    expect(store.state.timeline).toEqual([]);
  });

  it('xóa bộ đang áp dụng: 409 active_rule_set, không ghi gì; xóa bộ thường vẫn được', async () => {
    const { service, store } = setup();
    await expect(service.deleteRuleSet(MANAGER, 'rule-v2', { expectedVersion: 3 } as never))
      .rejects.toMatchObject({ statusCode: 409, code: 'active_rule_set' });
    expect(store.state.collection.sets).toHaveLength(2);
    expect(store.state.timeline).toEqual([]);

    const result = await service.deleteRuleSet(MANAGER, 'rule-x', { expectedVersion: 3 } as never);
    expect(result.collection.sets.map((row: { id: string }) => row.id)).toEqual(['rule-v2']);
    expect(result.collection.activeId).toBe('rule-v2');
    expect(store.state.timeline).toEqual([]);
  });

  it('body chứa timeline: bị bỏ qua, mốc chỉ do máy chủ ghi', async () => {
    const { service, store } = setup();
    await service.saveRuleSet(MANAGER, 'rule-v2', {
      ruleSet: set('rule-v2', 'Rule v2'), expectedVersion: 3, effectiveFrom: '2026-12-10',
      timeline: [{ id: 'gia', effectiveFrom: '1999-01-01', action: 'save', rules: {} }],
    } as never);
    expect(store.state.timeline).toHaveLength(2);
    expect(store.state.timeline.every((row: { id: string }) => row.id !== 'gia')).toBe(true);
  });

  it('store lỗi khi ghi mốc: toàn bộ giao dịch hoàn tác, tập quy tắc không đổi', async () => {
    const { service, store } = setup({ timelineError: new Error('mat ket noi') });
    await expect(service.saveRuleSet(MANAGER, 'rule-v2', {
      ruleSet: set('rule-v2', 'Rule v2'), expectedVersion: 3, effectiveFrom: '2026-12-10',
    } as never)).rejects.toThrow('mat ket noi');
    expect(store.state.collection).toEqual(seed());
    expect(store.state.timeline).toEqual([]);
    expect(store.state.history).toEqual([]);
  });
});
