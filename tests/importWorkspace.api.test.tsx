import { describe, expect, it, vi } from 'vitest';
import { ImportApiError } from '@/components/importWorkspace/importApiErrors';
import {
  createImportWorkspaceApi,
  toFileImportPayloadRow,
} from '@/components/importWorkspace/importWorkspaceApi';

const BASE = '/api/v4/declarations/imports';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function setup(response: Response | Error = jsonResponse(200, { ok: true })) {
  const fetchFn = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response.clone();
  });
  return { fetchFn, api: createImportWorkspaceApi(fetchFn as any) };
}

function lastCall(fetchFn: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchFn.mock.calls.at(-1) as [string, RequestInit];
  return { url, init, body: init.body ? JSON.parse(String(init.body)) : undefined };
}

describe('createImportWorkspaceApi — wizard', () => {
  it('previewFile: POST /file-preview, trả preview', async () => {
    const { fetchFn, api } = setup(jsonResponse(200, { ok: true, preview: { source: 'file' } }));
    const rows = [{ so_tk: '1', source_row_number: 2 }];
    const preview = await api.previewFile({ rows, fileName: 'a.xlsx', rowsLimit: 2000 });
    const { url, init, body } = lastCall(fetchFn);
    expect(preview).toEqual({ source: 'file' });
    expect(url).toBe(`${BASE}/file-preview`);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(init.cache).toBeUndefined();
    expect(body).toEqual({ rows, fileName: 'a.xlsx', rowsLimit: 2000 });
  });

  it('commitFile gửi previewHash và restoreDeleted, trả result', async () => {
    const { fetchFn, api } = setup(jsonResponse(200, { ok: true, result: { imported: 3 } }));
    const hash = 'a'.repeat(32);
    const result = await api.commitFile({ rows: [], fileName: 'a.xlsx', reason: 'r', previewHash: hash, restoreDeleted: false });
    const { url, body } = lastCall(fetchFn);
    expect(result).toEqual({ imported: 3 });
    expect(url).toBe(`${BASE}/file-commit`);
    expect(body.previewHash).toBe(hash);
    expect(body.reason).toBe('r');
    expect(body.restoreDeleted).toBe(false);
  });

  it('previewEcus / commitEcus / readJob dùng đúng URL và trả dữ liệu', async () => {
    const { fetchFn, api } = setup(jsonResponse(200, { ok: true, preview: { source: 'ecus' }, job: { id: 'j 1' } }));
    expect(await api.previewEcus({ from: '2026-05-01', to: '2026-05-07' })).toEqual({ source: 'ecus' });
    expect(lastCall(fetchFn).url).toBe(`${BASE}/ecus-preview`);
    expect(await api.commitEcus({ from: 'a', to: 'b', previewHash: 'h', async: true, restoreDeleted: false })).toEqual({ id: 'j 1' });
    expect(lastCall(fetchFn).url).toBe(`${BASE}/ecus-commit`);
    expect(lastCall(fetchFn).body.async).toBe(true);
    expect(lastCall(fetchFn).body.restoreDeleted).toBe(false);
    await api.readJob('j 1');
    const { url, init } = lastCall(fetchFn);
    expect(url).toBe(`${BASE}/ecus-jobs/j%201`);
    expect(init.method).toBe('GET');
    expect(init.cache).toBe('no-store');
    expect(init.body).toBeUndefined();
  });

  it('chuyển tiếp AbortSignal', async () => {
    const { fetchFn, api } = setup(jsonResponse(200, { ok: true, job: {} }));
    const controller = new AbortController();
    await api.readJob('x', controller.signal);
    expect(lastCall(fetchFn).init.signal).toBe(controller.signal);
  });
});

describe('createImportWorkspaceApi — lịch sử', () => {
  it("status 'running' gửi thành status=active; bỏ query khi 'all'", async () => {
    const { fetchFn, api } = setup(jsonResponse(200, { ok: true, scope: 'own', jobs: [{ id: 'a' }] }));
    const data = await api.listJobs({ source: 'file', status: 'running', limit: 50 });
    expect(data).toEqual({ jobs: [{ id: 'a' }], scope: 'own' });
    const params = new URL(lastCall(fetchFn).url, 'http://x').searchParams;
    expect(params.get('status')).toBe('active');
    expect(params.get('source')).toBe('file');
    expect(params.get('limit')).toBe('50');

    await api.listJobs({ source: 'all', status: 'all', limit: 20 });
    const all = new URL(lastCall(fetchFn).url, 'http://x').searchParams;
    expect(all.has('status')).toBe(false);
    expect(all.has('source')).toBe(false);
  });

  it('thiếu jobs/scope → mặc định rỗng và all', async () => {
    const { api } = setup();
    expect(await api.listJobs({ source: 'all', status: 'failed', limit: 5 })).toEqual({ jobs: [], scope: 'all' });
  });
});

describe('createImportWorkspaceApi — cấu hình', () => {
  it('saveEcusConfig không gửi password khi rỗng', async () => {
    const { fetchFn, api } = setup(jsonResponse(200, { ok: true, config: { enabled: true } }));
    const config = { enabled: true, connection: { server: 's', password: '', options: { encrypt: true, trustServerCertificate: false } } };
    expect(await api.saveEcusConfig(config as any, true)).toEqual({ enabled: true });
    const { url, init, body } = lastCall(fetchFn);
    expect(url).toBe(`${BASE}/ecus-config`);
    expect(init.method).toBe('PUT');
    expect(body.preservePassword).toBe(true);
    expect('password' in body.config.connection).toBe(false);
    expect(body.config.connection.server).toBe('s');
  });

  it('saveEcusConfig giữ password khi có giá trị và chấp nhận config không có connection', async () => {
    const { fetchFn, api } = setup(jsonResponse(200, { ok: true, config: {} }));
    await api.saveEcusConfig({ connection: { password: 'x', options: {} } } as any, false);
    expect(lastCall(fetchFn).body.config.connection.password).toBe('x');
    await api.saveEcusConfig({ rangeDays: 7 }, true);
    expect(lastCall(fetchFn).body.config).toEqual({ rangeDays: 7 });
  });

  it('readEcusStatus bỏ cờ ok', async () => {
    const { api } = setup(jsonResponse(200, { ok: true, backend: { ok: true }, database: {}, config: {} }));
    expect(await api.readEcusStatus()).toEqual({ backend: { ok: true }, database: {}, config: {} });
  });

  it('C/O codes và cảnh báo: URL, method, body', async () => {
    const { fetchFn, api } = setup(jsonResponse(200, { ok: true, config: { k: 1 } }));
    await api.readCoCodes();
    expect(lastCall(fetchFn).url).toBe(`${BASE}/co-codes`);
    await api.saveCoCodes({ whitelist: ['A'], blacklist: [] });
    expect(lastCall(fetchFn).init.method).toBe('PUT');
    expect(lastCall(fetchFn).body).toEqual({ config: { whitelist: ['A'], blacklist: [] } });
    expect(await api.readAlertConfig()).toEqual({ k: 1 });
    expect(await api.saveAlertConfig({ enabled: true } as any)).toEqual({ config: { k: 1 } });
    expect(lastCall(fetchFn).url).toBe(`${BASE}/alerts/config`);
    expect(lastCall(fetchFn).body).toEqual({ config: { enabled: true } });
  });

  it('F11: readCoCodeCatalog gọi đúng URL với months và refresh=1, giữ message khi 502 ecus_unavailable', async () => {
    const catalog = {
      range: { from: '2026-01-01', to: '2026-12-17' },
      codes: [{ code: 'B05', lineCount: 10, declarationCount: 2 }],
      noCodeLineCount: 5,
      totalLineCount: 15,
      fetchedAt: '2026-12-17T00:00:00.000Z',
    };
    const { fetchFn, api } = setup(jsonResponse(200, { ok: true, catalog }));
    expect(await api.readCoCodeCatalog({ months: 12, refresh: true })).toEqual(catalog);
    expect(lastCall(fetchFn).url).toBe(`${BASE}/co-codes/catalog?months=12&refresh=1`);
    expect(lastCall(fetchFn).init.method).toBe('GET');

    await api.readCoCodeCatalog();
    expect(lastCall(fetchFn).url).toBe(`${BASE}/co-codes/catalog?months=12`);

    const failApi = setup(
      jsonResponse(502, { ok: false, error: { code: 'ecus_unavailable', message: 'Login failed' } }),
    ).api;
    const err = await failApi.readCoCodeCatalog({ months: 12 }).catch((e) => e);
    expect(err).toBeInstanceOf(ImportApiError);
    expect(err.status).toBe(502);
    expect(err.code).toBe('ecus_unavailable');
    expect(err.message).toBe('Login failed');
  });

  it('D17: hồ sơ ECUS — 6 method đúng URL và body', async () => {
    const profile = { id: 'p1', name: 'A', isActive: true, connection: { server: 's' } };
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url.endsWith('/ecus-profiles')) {
        return jsonResponse(200, { ok: true, profiles: [profile], activeProfileId: 'p1' });
      }
      if (method === 'POST' && url.endsWith('/ecus-profiles')) {
        return jsonResponse(201, { ok: true, profile, profiles: [profile], activeProfileId: 'p1' });
      }
      if (method === 'PUT' && url.includes('/ecus-profiles/p1') && !url.endsWith('/activate') && !url.endsWith('/test')) {
        return jsonResponse(200, { ok: true, profile, profiles: [profile], activeProfileId: 'p1' });
      }
      if (method === 'DELETE' && url.endsWith('/ecus-profiles/p2')) {
        return jsonResponse(200, { ok: true, profiles: [profile], activeProfileId: 'p1' });
      }
      if (method === 'POST' && url.endsWith('/ecus-profiles/p1/activate')) {
        return jsonResponse(200, { ok: true, profiles: [profile], activeProfileId: 'p1' });
      }
      if (method === 'POST' && url.endsWith('/ecus-profiles/p1/test')) {
        return jsonResponse(200, { ok: true, database: { ok: true } });
      }
      return jsonResponse(404, { ok: false });
    });
    const api = createImportWorkspaceApi(fetchFn as never);

    expect(await api.listEcusProfiles()).toEqual({ profiles: [profile], activeProfileId: 'p1' });
    expect(lastCall(fetchFn).url).toBe(`${BASE}/ecus-profiles`);
    expect(lastCall(fetchFn).init.method).toBe('GET');

    await api.createEcusProfile({ name: 'N', connection: { server: 's', options: { encrypt: false, trustServerCertificate: true } } });
    expect(lastCall(fetchFn).init.method).toBe('POST');
    expect(lastCall(fetchFn).body).toEqual({ name: 'N', connection: { server: 's', options: { encrypt: false, trustServerCertificate: true } } });

    await api.updateEcusProfile('p1', { name: 'B', preservePassword: true });
    expect(lastCall(fetchFn).init.method).toBe('PUT');
    expect(lastCall(fetchFn).url).toBe(`${BASE}/ecus-profiles/p1`);
    expect(lastCall(fetchFn).body).toEqual({ name: 'B', preservePassword: true });

    await api.deleteEcusProfile('p2');
    expect(lastCall(fetchFn).init.method).toBe('DELETE');
    expect(lastCall(fetchFn).url).toBe(`${BASE}/ecus-profiles/p2`);

    await api.activateEcusProfile('p1');
    expect(lastCall(fetchFn).url).toBe(`${BASE}/ecus-profiles/p1/activate`);
    expect(lastCall(fetchFn).init.method).toBe('POST');

    expect(await api.testEcusProfile('p1')).toEqual({ database: { ok: true } });
    expect(lastCall(fetchFn).url).toBe(`${BASE}/ecus-profiles/p1/test`);
  });
});

describe('createImportWorkspaceApi — lỗi', () => {
  it('409 preview_stale ném ImportApiError đúng status/code', async () => {
    const { api } = setup(jsonResponse(409, { ok: false, error: { code: 'preview_stale', message: 'x' } }));
    const err = await api.commitFile({ rows: [], fileName: 'a', previewHash: 'h' }).catch((e) => e);
    expect(err).toBeInstanceOf(ImportApiError);
    expect(err.status).toBe(409);
    expect(err.code).toBe('preview_stale');
  });

  it('413 payload_too_large', async () => {
    const { api } = setup(jsonResponse(413, { error: { code: 'payload_too_large' } }));
    const err = await api.previewFile({ rows: [], fileName: 'a', rowsLimit: 1 }).catch((e) => e);
    expect(err).toBeInstanceOf(ImportApiError);
    expect([err.status, err.code]).toEqual([413, 'payload_too_large']);
  });

  it('fetch ném TypeError → status 0, code network', async () => {
    const { api } = setup(new TypeError('Failed to fetch'));
    const err = await api.readEcusConfig().catch((e) => e);
    expect(err).toBeInstanceOf(ImportApiError);
    expect([err.status, err.code]).toEqual([0, 'network']);
  });

  it('AbortError được ném lại nguyên trạng', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    const { api } = setup(abort);
    await expect(api.readJob('x')).rejects.toBe(abort);
  });
});

describe('toFileImportPayloadRow', () => {
  it('chuẩn hóa hàng và giữ source_row_number', () => {
    const row = toFileImportPayloadRow({ so_tk: '123', so_tk_full: '1234', source_row_number: 7, date: '2026-05-01' } as any);
    expect(row.so_tk).toBe('1234');
    expect(row.source_row_number).toBe(7);
    expect(row.date).toBe('2026-05-01');
  });
});
