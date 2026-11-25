import { describe, expect, it, vi } from 'vitest';

import { createKpiAdjustmentsApi } from '@/lib/kpiAdjustments/adjustmentsApi.js';

// v4-save-paths 5.9: client gọi API miền /api/v4/kpi-adjustments, không qua shared-sync.
describe('createKpiAdjustmentsApi', () => {
  const setup = () => {
    const request = vi.fn(async () => ({ id: 'srv' }));
    return { request, api: createKpiAdjustmentsApi({ request }) };
  };

  it('tạo phiếu', async () => {
    const { api, request } = setup();
    await expect(api.create({ a: 1 })).resolves.toEqual({ id: 'srv' });
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/kpi-adjustments', { a: 1 });
  });

  it('sửa phiếu, mã phiếu được mã hóa trong URL', async () => {
    const { api, request } = setup();
    await api.update('a b', { x: 1 });
    expect(request).toHaveBeenCalledWith('PATCH', '/api/v4/kpi-adjustments/a%20b', { x: 1 });
  });

  it('duyệt hoặc từ chối qua endpoint riêng', async () => {
    const { api, request } = setup();
    await api.changeStatus('id1', { status: 'rejected', reason: 'r', expectedVersion: 2 });
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/kpi-adjustments/id1/status', { status: 'rejected', reason: 'r', expectedVersion: 2 });
  });

  it('xóa kèm expectedVersion khi có', async () => {
    const { api, request } = setup();
    await api.remove('id1', { expectedVersion: 3 });
    expect(request).toHaveBeenLastCalledWith('DELETE', '/api/v4/kpi-adjustments/id1?expectedVersion=3', undefined);
    await api.remove('id 2');
    expect(request).toHaveBeenLastCalledWith('DELETE', '/api/v4/kpi-adjustments/id%202', undefined);
  });

  it('không bắt lỗi của request', async () => {
    const request = vi.fn(async () => { throw new Error('Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.'); });
    await expect(createKpiAdjustmentsApi({ request }).create({})).rejects.toThrow('Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.');
  });
});
