import { describe, expect, it, vi } from 'vitest';

import { API_V4_ROUTES } from '@/lib/apiRoutes.js';
import { createMstAssignmentsApi } from '@/lib/mstAssignmentsApi.js';

// v4-save-paths 8.15: client gọi API miền /api/v4/mst-assignments, không qua shared-sync.
describe('createMstAssignmentsApi', () => {
  const setup = () => {
    const request = vi.fn(async () => ({ created: 1, updated: 0, deleted: 0, historyCount: 2, rows: [] }));
    return { request, api: createMstAssignmentsApi({ request }) };
  };

  it('khai báo đường dẫn trong API_V4_ROUTES.mstAssignments', () => {
    expect(API_V4_ROUTES.mstAssignments.batch).toBe('/api/v4/mst-assignments/batch');
    expect(API_V4_ROUTES.mstAssignments.companySync).toBe('/api/v4/mst-assignments/company-sync');
  });

  it('lưu một lô thay đổi', async () => {
    const { api, request } = setup();
    const changes = [{ op: 'create', row: { mst: '0101234567' } }];
    const result = await api.saveMstChanges({ changes, source: 'import', detail: 'Nhập Excel' });
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/mst-assignments/batch', { changes, source: 'import', detail: 'Nhập Excel' });
    expect(result).toMatchObject({ created: 1, rows: [] });
  });

  it('đồng bộ tên công ty theo MST', async () => {
    const { api, request } = setup();
    const items = [{ mst: '0101234567', company: 'Tên mới' }];
    await api.syncMstCompanyNames(items);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/mst-assignments/company-sync', { items });
  });
});