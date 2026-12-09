import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

let initSharedStorage;
let sharedSetItem;
let sharedGetItem;
let refreshSharedKeys;
let loadSharedBootstrap;
let resetStorageClientForTestsFn;

function createSuccessResponse(data) {
  return {
    ok: true,
    json: async () => data,
  };
}

describe('storageClient Direct Connection Mode', () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.spyOn(console, 'error').mockImplementation(() => { });

    const storageModule = await import('@/lib/storageClient.js');
    initSharedStorage = storageModule.initSharedStorage;
    sharedSetItem = storageModule.setItem;
    sharedGetItem = storageModule.getItem;
    refreshSharedKeys = storageModule.refreshSharedKeys;
    loadSharedBootstrap = storageModule.loadSharedBootstrap;
    resetStorageClientForTestsFn = storageModule.resetStorageClientForTests;
    resetStorageClientForTestsFn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    resetStorageClientForTestsFn?.();
  });

  it('initSharedStorage returns true unconditionally in direct mode', async () => {
    const result = await initSharedStorage({ baseUrl: 'http://localhost.test' });
    expect(result).toBe(true);
  });

  it('setItem pushes directly to backend and updates cache', async () => {
    const fetchMock = vi.fn(async () => createSuccessResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await initSharedStorage({ baseUrl: '' });

    const payload = JSON.stringify([{ so_tk: 'TEST-1' }]);
    await sharedSetItem('decl_rows_v1', payload);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('/api/v4/shared-sync/storage/decl_rows_v1');
    expect(sharedGetItem('decl_rows_v1')).toBe(payload);
  });

  it('refreshSharedKeys fetches values from backend and updates cache', async () => {
    const fetchMock = vi.fn(async () => createSuccessResponse({ raw: '["data"]', value: ['data'] }));
    vi.stubGlobal('fetch', fetchMock);

    await initSharedStorage({ baseUrl: '' });

    const results = await refreshSharedKeys(['test_key']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results['test_key']).toEqual(['data']);
    expect(sharedGetItem('test_key')).toBe('["data"]');
  });

  // Hồi quy 14.2/14.1: VITE_API_BASE khác origin (vd. :6000) không được ghép thẳng vào URL,
  // phải để fetchWithAuth/buildUrl chọn dev proxy, nếu không trình duyệt chặn ERR_UNSAFE_PORT.
  it('không ghép VITE_API_BASE khác origin vào URL shared-sync (đi qua buildUrl)', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_API_BASE', 'http://127.0.0.1:6000');
    try {
      const mod = await import('@/lib/storageClient.js');
      const fetchMock = vi.fn(async () => createSuccessResponse({ raw: '[]', value: [] }));
      vi.stubGlobal('fetch', fetchMock);
      await mod.initSharedStorage();
      await mod.refreshSharedKeys(['decl_rows_v1']);
      await mod.setItem('team_roster_v1', '[]');
      for (const [url] of fetchMock.mock.calls) {
        expect(String(url)).not.toContain(':6000');
        expect(String(url)).toContain('/api/v4/shared-sync/storage/');
      }
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('refreshSharedKeys handles missing values correctly', async () => {
    const fetchMock = vi.fn(async () => createSuccessResponse({ raw: null, value: null }));
    vi.stubGlobal('fetch', fetchMock);

    const results = await refreshSharedKeys(['test_key_null']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results['test_key_null']).toBe(null);
    expect(sharedGetItem('test_key_null')).toBe(null);
  });

  // Hồi quy BC-B7/BC-B8/PR-H7: máy chủ chưa có dữ liệu (raw null) không được xóa cache cục bộ,
  // nếu không mở trang là mất hết quy tắc/dữ liệu đang hiển thị.
  it('refreshSharedKeys giữ nguyên cache cục bộ khi máy chủ trả raw null', async () => {
    const fetchMock = vi.fn(async () => createSuccessResponse({ raw: null, value: null }));
    vi.stubGlobal('fetch', fetchMock);

    const seed = JSON.stringify({ sets: [{ id: 'rule-x' }], activeId: 'rule-x' });
    const { updateCachedItem } = await import('@/lib/storageClient.js');
    updateCachedItem('kpi_rules_v2', seed);

    const results = await refreshSharedKeys(['kpi_rules_v2']);
    expect(results['kpi_rules_v2']).toBe(null);
    expect(sharedGetItem('kpi_rules_v2')).toBe(seed);
  });

  it('loadSharedBootstrap nạp snapshot nhẹ từ máy chủ vào cache và báo đúng', async () => {
    const fetchMock = vi.fn(async () => createSuccessResponse({
      mode: 'shared-light',
      data: {
        kpi_rules_v2: JSON.stringify({ sets: [{ id: 'r1', name: 'Rule v2 ACCPT' }], activeId: 'r1' }),
        team_roster_v1: null,
      },
      deferredKeys: ['mst_rows_v2'],
    }));
    vi.stubGlobal('fetch', fetchMock);

    await initSharedStorage({ baseUrl: '' });
    const ok = await loadSharedBootstrap();

    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('/api/v4/shared-sync/bootstrap');
    expect(calledUrl).toContain('mode=shared-light');
    const rulesRaw = JSON.parse(sharedGetItem('kpi_rules_v2'));
    expect(rulesRaw.sets[0].name).toBe('Rule v2 ACCPT');
    expect(sharedGetItem('team_roster_v1')).toBe(null);
    // Khóa hoãn không được nạp trong light bootstrap
    expect(sharedGetItem('mst_rows_v2')).toBe(null);
  });

  it('loadSharedBootstrap báo sai khi máy chủ từ chối (chưa đăng nhập)', async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetchMock);

    const ok = await loadSharedBootstrap();
    expect(ok).toBe(false);
  });

  it('loadSharedBootstrap báo sai khi lỗi mạng', async () => {
    const fetchMock = vi.fn(async () => { throw new Error('network'); });
    vi.stubGlobal('fetch', fetchMock);

    const ok = await loadSharedBootstrap();
    expect(ok).toBe(false);
  });

  it('patchDeclRows: lỗi máy chủ được báo bằng câu tiếng Việt của máy chủ, kèm status và code', async () => {
    const { patchDeclRows } = await import('@/lib/storageClient.js');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 413,
      json: async () => ({ ok: false, error: { code: 'payload_too_large', message: 'Dữ liệu gửi lên vượt giới hạn 100 KB.' } }),
    })));

    const error = await patchDeclRows([{ key: 'TK1_', updates: { team: 'A' } }]).catch((err) => err);

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('Dữ liệu gửi lên vượt giới hạn 100 KB.');
    expect(error.status).toBe(413);
    expect(error.code).toBe('payload_too_large');
  });

  it('patchDeclRows: lỗi không có nội dung JSON thì báo câu tiếng Việt mặc định kèm mã HTTP', async () => {
    const { patchDeclRows } = await import('@/lib/storageClient.js');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 502,
      json: async () => {
        throw new Error('not json');
      },
    })));

    const error = await patchDeclRows([{ key: 'TK1_', updates: { team: 'A' } }]).catch((err) => err);

    expect(error.message).toBe('Không lưu được tờ khai lên máy chủ (HTTP 502). Vui lòng thử lại.');
    expect(error.status).toBe(502);
  });

  it('refreshSharedKeys với nội dung trùng cache hiện tại KHÔNG notify listener (E1: chống refetch thừa khi boot)', async () => {
    const { subscribe } = await import('@/lib/storageClient.js');
    const raw = JSON.stringify([{ id: 'rule-v2' }]);
    // Cache đã có sẵn cùng nội dung (bootstrap nạp trước khi render).
    const fetchMock = vi.fn(async () => createSuccessResponse({ raw, value: [{ id: 'rule-v2' }] }));
    vi.stubGlobal('fetch', fetchMock);
    await initSharedStorage({ baseUrl: '' });
    await refreshSharedKeys(['kpi_rules_v2']);
    expect(sharedGetItem('kpi_rules_v2')).toBe(raw);

    const listener = vi.fn();
    const unsubscribe = subscribe('kpi_rules_v2', listener);
    // Refresh lần nữa — server trả y hệt nội dung: listener không được phép chạy.
    await refreshSharedKeys(['kpi_rules_v2']);
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('refreshSharedKeys với nội dung MỚI vẫn notify listener như cũ', async () => {
    const { subscribe } = await import('@/lib/storageClient.js');
    let raw = JSON.stringify([{ id: 'rule-v2' }]);
    const fetchMock = vi.fn(async () => createSuccessResponse({ raw, value: [] }));
    vi.stubGlobal('fetch', fetchMock);
    await initSharedStorage({ baseUrl: '' });
    await refreshSharedKeys(['kpi_rules_v2']);

    const listener = vi.fn();
    const unsubscribe = subscribe('kpi_rules_v2', listener);
    raw = JSON.stringify([{ id: 'rule-v2', changed: true }]);
    await refreshSharedKeys(['kpi_rules_v2']);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('setItem ghi nội dung mới vẫn notify (không phá luồng chỉnh sửa cục bộ)', async () => {
    const { subscribe } = await import('@/lib/storageClient.js');
    const fetchMock = vi.fn(async () => createSuccessResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    await initSharedStorage({ baseUrl: '' });

    const listener = vi.fn();
    const unsubscribe = subscribe('team_roster_v1', listener);
    await sharedSetItem('team_roster_v1', JSON.stringify([{ name: 'A' }]));
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});

