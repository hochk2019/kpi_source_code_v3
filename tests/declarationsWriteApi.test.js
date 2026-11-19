import { describe, expect, it, vi } from 'vitest';
import { createDeclarationsWriteApi } from '@/lib/declarationsWriteApi.js';

const okResponse = (body) => ({ ok: true, status: 200, json: async () => body });
const errResponse = (status, code, message) => ({
  ok: false,
  status,
  json: async () => ({ ok: false, error: { code, message } }),
});

function setup(response = okResponse({ ok: true })) {
  const fetchFn = vi.fn(async () => response);
  return { fetchFn, api: createDeclarationsWriteApi(fetchFn) };
}

describe('declarationsWriteApi', () => {
  it('patchDeclaration encodes key and sends PATCH', async () => {
    const { fetchFn, api } = setup();
    await api.patchDeclaration('a/b_1', { staff: 'X' });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('/api/v4/declarations/a%2Fb_1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ staff: 'X' });
  });

  it('delete/restore post body and unwrap result', async () => {
    const { fetchFn, api } = setup(okResponse({ ok: true, result: { done: 1 } }));
    expect(await api.deleteDeclarations({ keys: ['k1'], mode: 'soft', reason: 'r' })).toEqual({ done: 1 });
    expect(fetchFn.mock.calls[0][0]).toBe('/api/v4/declarations/imports/delete');
    expect(fetchFn.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchFn.mock.calls[0][1].body)).toEqual({ keys: ['k1'], mode: 'soft', reason: 'r' });
    await api.restoreDeclarations({ keys: ['k1'] });
    expect(fetchFn.mock.calls[1][0]).toBe('/api/v4/declarations/imports/restore');
    expect(JSON.parse(fetchFn.mock.calls[1][1].body)).toEqual({ keys: ['k1'] });
  });

  it('review/unreview send { keys } and return updated', async () => {
    const { fetchFn, api } = setup(okResponse({ ok: true, updated: 2 }));
    const res = await api.reviewDeclarations(['a', 'b']);
    expect(res.updated).toBe(2);
    await api.unreviewDeclarations(['a']);
    expect(fetchFn.mock.calls[0][0]).toBe('/api/v4/declarations/imports/alerts/review');
    expect(fetchFn.mock.calls[1][0]).toBe('/api/v4/declarations/imports/alerts/unreview');
    expect(JSON.parse(fetchFn.mock.calls[1][1].body)).toEqual({ keys: ['a'] });
  });

  it('resolveDuplicates posts groups; readDuplicateMarks GETs marks', async () => {
    const { fetchFn, api } = setup(okResponse({ ok: true, result: { removed: 1 }, marks: { k: { note: 'n' } } }));
    expect(await api.resolveDuplicates({ groups: [{ resolution: 'review' }] })).toEqual({ removed: 1 });
    expect(fetchFn.mock.calls[0][0]).toBe('/api/v4/declarations/imports/duplicates/resolve');
    expect(await api.readDuplicateMarks()).toEqual({ k: { note: 'n' } });
    expect(fetchFn.mock.calls[1][0]).toBe('/api/v4/declarations/imports/duplicates/marks');
    expect(fetchFn.mock.calls[1][1].method).toBe('GET');
    expect(fetchFn.mock.calls[1][1].body).toBeUndefined();
  });

  it('hq agency upsert and delete use correct URL/method', async () => {
    const { fetchFn, api } = setup();
    await api.upsertHqAgency({ taxCode: '0101' });
    await api.deleteHqAgency('01 01');
    expect(fetchFn.mock.calls[0][0]).toBe('/api/v4/hq-agencies');
    expect(fetchFn.mock.calls[0][1].method).toBe('POST');
    expect(fetchFn.mock.calls[1][0]).toBe('/api/v4/hq-agencies/01%2001');
    expect(fetchFn.mock.calls[1][1].method).toBe('DELETE');
  });

  it('throws Error with status, code, message on 403 and 409', async () => {
    for (const [status, code, message] of [
      [403, 'forbidden', 'Bạn không có quyền xoá tờ khai.'],
      [409, 'review_locked', 'Nhóm trùng có tờ khai đã rà soát.'],
    ]) {
      const { api } = setup(errResponse(status, code, message));
      await expect(api.deleteDeclarations({ keys: ['k'], mode: 'soft' })).rejects.toMatchObject({
        status,
        code,
        message,
      });
    }
  });

  it('falls back to generic message when body is not JSON', async () => {
    const { api } = setup({ ok: false, status: 500, json: async () => { throw new Error('x'); } });
    await expect(api.reviewDeclarations(['a'])).rejects.toMatchObject({ status: 500, code: '' });
  });
});
