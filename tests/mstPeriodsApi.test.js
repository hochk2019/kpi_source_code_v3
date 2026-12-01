import { describe, expect, it, vi } from 'vitest';

import { createMstPeriodsApi } from '@/components/mst-periods/mstPeriodsApi.js';
import { requestV4Json, V4WriteError } from '@/lib/v4WriteRequest.js';

const setup = () => {
  const request = vi.fn(async () => ({}));
  return { request, api: createMstPeriodsApi({ request }) };
};

describe('createMstPeriodsApi', () => {
  it('getOverview gọi GET /overview không thân', async () => {
    const { api, request } = setup();
    await api.getOverview();
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/mst-assignments/overview');
  });

  it('getDetail gọi GET /detail kèm mst trong query', async () => {
    const { api, request } = setup();
    await api.getDetail('0101234567');
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/mst-assignments/detail?mst=0101234567');
  });

  it('getHistory gọi GET /history kèm mst; có limit thì thêm limit', async () => {
    const { api, request } = setup();
    await api.getHistory('0101234567');
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/mst-assignments/history?mst=0101234567');
    await api.getHistory('0101234567', { limit: 50 });
    expect(request).toHaveBeenLastCalledWith('GET', '/api/v4/mst-assignments/history?mst=0101234567&limit=50');
  });

  it('resolveAssignment gọi GET /resolve kèm mst, date, direction', async () => {
    const { api, request } = setup();
    await api.resolveAssignment({ mst: '0101234567', date: '2026-07-20', direction: 'export' });
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/mst-assignments/resolve?mst=0101234567&date=2026-07-20&direction=export');
  });

  it('resolveAssignment chỉ gửi tham số được truyền', async () => {
    const { api, request } = setup();
    await api.resolveAssignment({ mst: '0101234567' });
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/mst-assignments/resolve?mst=0101234567');
  });

  it('discover gọi POST /discover với thân dryRun', async () => {
    const { api, request } = setup();
    await api.discover({ dryRun: true });
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/mst-assignments/discover', { dryRun: true });
    await api.discover();
    expect(request).toHaveBeenLastCalledWith('POST', '/api/v4/mst-assignments/discover', { dryRun: false });
  });

  it('previewReapply gọi POST /reapply/preview với đúng thân', async () => {
    const { api, request } = setup();
    const body = { msts: ['0101234567', '0107654321'], from: '2026-01-01', to: '2026-12-31' };
    await api.previewReapply(body);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/mst-assignments/reapply/preview', body);
  });

  it('applyReapply gọi POST /reapply với thân kèm expectedWillChange', async () => {
    const { api, request } = setup();
    const body = { msts: ['0101234567'], from: '', to: '', expectedWillChange: 6 };
    await api.applyReapply(body);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/mst-assignments/reapply', body);
  });

  it('includeManual true được gửi kèm ở cả preview lẫn apply; false hoặc thiếu thì không gửi', async () => {
    const { api, request } = setup();
    await api.previewReapply({ msts: ['0101234567'], includeManual: true });
    expect(request).toHaveBeenLastCalledWith('POST', '/api/v4/mst-assignments/reapply/preview', {
      msts: ['0101234567'],
      from: undefined,
      to: undefined,
      includeManual: true,
    });
    await api.applyReapply({ msts: ['0101234567'], expectedWillChange: 20, includeManual: true });
    expect(request).toHaveBeenLastCalledWith('POST', '/api/v4/mst-assignments/reapply', {
      msts: ['0101234567'],
      from: undefined,
      to: undefined,
      expectedWillChange: 20,
      includeManual: true,
    });
    await api.previewReapply({ msts: ['0101234567'], includeManual: false });
    expect(request.mock.calls.at(-1)[2]).not.toHaveProperty('includeManual');
  });

  it('lỗi máy chủ truyền nguyên cho nơi gọi', async () => {
    const failure = Object.assign(new Error('Dòng MST đã được người khác chỉnh sửa.'), { status: 409, code: 'mst_row_stale' });
    const request = vi.fn(async () => {
      throw failure;
    });
    const api = createMstPeriodsApi({ request });

    await expect(api.getOverview()).rejects.toBe(failure);
  });

  it('qua requestV4Json thật: phong bì lỗi máy chủ thành V4WriteError có status/code/câu tiếng Việt', async () => {
    const fetchFn = vi.fn(async () => new Response(
      JSON.stringify({ ok: false, error: { code: 'mst_period_overlap', message: 'MST 0101234567: giai đoạn chồng ngày.' } }),
      { status: 409, headers: { 'Content-Type': 'application/json' } },
    ));
    const api = createMstPeriodsApi({
      request: (method, url, body) => requestV4Json(method, url, body, { fetchFn }),
    });

    const error = await api.applyReapply({ msts: ['0101234567'], expectedWillChange: 1 }).catch((caught) => caught);
    expect(error).toBeInstanceOf(V4WriteError);
    expect(error).toMatchObject({ status: 409, code: 'mst_period_overlap', message: 'MST 0101234567: giai đoạn chồng ngày.' });

    const [, init] = fetchFn.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ msts: ['0101234567'], expectedWillChange: 1 });
  });

  it('qua requestV4Json thật: phản hồi ok trả phần data của phong bì', async () => {
    const overview = { items: [], counts: { total: 0 }, today: '2026-11-28' };
    const fetchFn = vi.fn(async () => new Response(
      JSON.stringify({ ok: true, data: overview }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ));
    const api = createMstPeriodsApi({
      request: (method, url, body) => requestV4Json(method, url, body, { fetchFn }),
    });

    await expect(api.getOverview()).resolves.toEqual(overview);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('/api/v4/mst-assignments/overview');
    expect(init.method).toBe('GET');
    expect(init.body).toBeUndefined();
  });
});
