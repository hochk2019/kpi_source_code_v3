import { describe, expect, it, vi } from 'vitest';

import { API_V4_ROUTES } from '@/lib/apiRoutes.js';
import { createRulesApi } from '@/lib/rulesApi.js';

// v4-save-paths 6.11: client gọi API miền /api/v4/kpi-rules, không qua shared-sync.
describe('createRulesApi', () => {
  const setup = () => {
    const request = vi.fn(async () => ({ collection: { activeId: 'rule-v2', sets: [] } }));
    return { request, api: createRulesApi({ request }) };
  };
  const ruleSet = { id: 'rule-v2', name: 'Rule v2' };

  it('khai báo đường dẫn trong API_V4_ROUTES.rules', () => {
    expect(API_V4_ROUTES.rules.sets).toBe('/api/v4/kpi-rules/sets');
    expect(API_V4_ROUTES.rules.collectionRestore).toBe('/api/v4/kpi-rules/collection/restore');
    expect(API_V4_ROUTES.rules.activate('rule x')).toBe('/api/v4/kpi-rules/rule%20x/activate');
    expect(API_V4_ROUTES.rules.history).toBe('/api/v4/rules/history');
  });

  it('thêm bộ mới', async () => {
    const { api, request } = setup();
    await api.createRuleSet({ ruleSet, setAsDefault: true });
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/kpi-rules/sets', { ruleSet, setAsDefault: true });
  });

  it('lưu bộ quy tắc, mã được mã hóa trong URL', async () => {
    const { api, request } = setup();
    await api.saveRuleSet('rule x', { ruleSet, expectedVersion: 3, setAsDefault: false, action: 'import', restoredFromVersion: 2 });
    expect(request).toHaveBeenCalledWith('PUT', '/api/v4/kpi-rules/sets/rule%20x', {
      ruleSet, expectedVersion: 3, setAsDefault: false, action: 'import', restoredFromVersion: 2,
    });
  });

  it('xóa kèm expectedVersion khi có', async () => {
    const { api, request } = setup();
    await api.deleteRuleSet('rule-x', { expectedVersion: 3 });
    expect(request).toHaveBeenLastCalledWith('DELETE', '/api/v4/kpi-rules/sets/rule-x?expectedVersion=3', undefined);
    await api.deleteRuleSet('rule-x');
    expect(request).toHaveBeenLastCalledWith('DELETE', '/api/v4/kpi-rules/sets/rule-x', undefined);
  });

  it('đặt mặc định và khôi phục toàn bộ', async () => {
    const { api, request } = setup();
    await api.activateRuleSet('rule-x');
    expect(request).toHaveBeenLastCalledWith('POST', '/api/v4/kpi-rules/rule-x/activate', {});
    const collection = { version: 2, activeId: 'rule-v2', sets: [ruleSet] };
    await api.restoreRuleCollection(collection);
    expect(request).toHaveBeenLastCalledWith('POST', '/api/v4/kpi-rules/collection/restore', { collection });
  });

  it('xem trước đối chiếu theo bản nháp: POST reconcile-preview kèm bộ quy tắc nháp (design 7.4)', async () => {
    const { api, request } = setup();
    await api.previewReconcile('rule x', ruleSet);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/kpi-rules/sets/rule%20x/reconcile-preview', { ruleSet });
  });

  it('không bắt lỗi của request', async () => {
    const request = vi.fn(async () => { throw new Error('Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.'); });
    await expect(createRulesApi({ request }).activateRuleSet('rule-x')).rejects.toThrow('Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.');
  });
});