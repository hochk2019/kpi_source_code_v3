import { describe, expect, it, vi } from 'vitest';

import { createPointSlipsApi } from '@/components/point-slips/pointSlipsApi.js';

const makeApi = () => {
  const request = vi.fn(() => Promise.resolve({}));
  return { request, api: createPointSlipsApi({ request }) };
};

// Design 5 (bang file): moi method mot test — method, path, body.
describe('createPointSlipsApi', () => {
  it('getPage gọi GET page với month trong query', async () => {
    const { request, api } = makeApi();
    await api.getPage('2026-11');
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/kpi-adjustments/page?month=2026-11');
  });

  it('getInbox gọi GET inbox', async () => {
    const { request, api } = makeApi();
    await api.getInbox();
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/kpi-adjustments/inbox');
  });

  it('lookupDeclarations gọi GET declaration-lookup với q trong query', async () => {
    const { request, api } = makeApi();
    await api.lookupDeclarations('30921151453');
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/kpi-adjustments/declaration-lookup?q=30921151453');
  });

  it('create POST body intent nguyên vẹn', async () => {
    const { request, api } = makeApi();
    const intent = { optionKey: 'support_fixed', month: '2026-11', staffName: 'Trần Văn Minh', quantity: 2, note: 'n' };
    await api.create(intent);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/kpi-adjustments/', intent);
  });

  it('update PATCH /:id với intent kèm expectedVersion trong body', async () => {
    const { request, api } = makeApi();
    const intent = { quantity: 3, note: 'sua' };
    await api.update('a1', intent, 5);
    expect(request).toHaveBeenCalledWith('PATCH', '/api/v4/kpi-adjustments/a1', { ...intent, expectedVersion: 5 });
  });

  it('changeStatus POST /:id/status với status, reason, expectedVersion', async () => {
    const { request, api } = makeApi();
    await api.changeStatus('a1', { status: 'rejected', reason: 'ly do', expectedVersion: 2 });
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/kpi-adjustments/a1/status', { status: 'rejected', reason: 'ly do', expectedVersion: 2 });
  });

  it('remove DELETE /:id với expectedVersion trong query', async () => {
    const { request, api } = makeApi();
    await api.remove('a1', 4);
    expect(request).toHaveBeenCalledWith('DELETE', '/api/v4/kpi-adjustments/a1?expectedVersion=4');
  });

  it('saveGrades POST /grades với body nguyên vẹn', async () => {
    const { request, api } = makeApi();
    const body = { month: '2026-10', entries: [{ staffName: 'A', category: 'teamwork', grade: 5 }] };
    await api.saveGrades(body);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/kpi-adjustments/grades', body);
  });

  it('previewImport POST /import/preview với rows trong body', async () => {
    const { request, api } = makeApi();
    const rows = [{ row: 1, staff: 'A' }];
    await api.previewImport(rows);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/kpi-adjustments/import/preview', { rows });
  });

  it('commitImport POST /import/commit với rows trong body', async () => {
    const { request, api } = makeApi();
    const rows = [{ row: 1, staff: 'A' }];
    await api.commitImport(rows);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/kpi-adjustments/import/commit', { rows });
  });

  it('saveSettings PUT /settings với patch nguyên vẹn', async () => {
    const { request, api } = makeApi();
    const patch = { autoApprove: { enabled: true } };
    await api.saveSettings(patch);
    expect(request).toHaveBeenCalledWith('PUT', '/api/v4/kpi-adjustments/settings', patch);
  });

  it('getCatalog gọi GET /catalog', async () => {
    const { request, api } = makeApi();
    await api.getCatalog();
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/kpi-adjustments/catalog');
  });

  it('saveCatalog PUT /catalog với body nguyên vẹn', async () => {
    const { request, api } = makeApi();
    const body = { baseVersion: 5, groups: [], types: [], note: 'cap nhat' };
    await api.saveCatalog(body);
    expect(request).toHaveBeenCalledWith('PUT', '/api/v4/kpi-adjustments/catalog', body);
  });

  it('getCatalogVersions gọi GET /catalog/versions', async () => {
    const { request, api } = makeApi();
    await api.getCatalogVersions();
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/kpi-adjustments/catalog/versions');
  });

  it('getCatalogVersion gọi GET /catalog/versions/:version', async () => {
    const { request, api } = makeApi();
    await api.getCatalogVersion(3);
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/kpi-adjustments/catalog/versions/3');
  });

  it('restoreCatalogVersion POST /catalog/versions/:version/restore với body', async () => {
    const { request, api } = makeApi();
    await api.restoreCatalogVersion(3, { baseVersion: 5, note: 'khoi phuc' });
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/kpi-adjustments/catalog/versions/3/restore', {
      baseVersion: 5,
      note: 'khoi phuc',
    });
  });
});
