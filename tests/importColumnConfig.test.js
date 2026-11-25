import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  IMPORT_COLUMN_IDS,
  IMPORT_SENSITIVE_COLUMNS,
  createImportColumnConfigStore,
  configureImportColumnConfigRuntime,
  getImportColumnConfig,
  resetImportColumnConfigRuntime,
  saveImportColumnConfig,
  subscribeImportColumnConfig,
} from '@/lib/importColumnConfig.js';
import { V4WriteError } from '@/lib/v4WriteRequest.js';

const serverLayout = ({ hidden, widths }) => ({ importData: { columns: { hidden, version: 2, widths: widths ?? {} } } });

// Máy chủ giả: trả tài liệu đã lưu như PUT /api/v4/ui-preferences/import-columns; cache chỉ đổi qua updateCachedLayout.
function createImportConfigHarness(initialLayout = {}, { remote } = {}) {
  let layoutState = initialLayout;
  const subscribers = new Set();
  const pushAuditLog = vi.fn();

  const readUILayoutConfig = () => ({ ...layoutState });
  const saveImportColumnsRemote = remote ?? vi.fn(async (payload) => ({
    layout: serverLayout(payload),
    updatedAt: '2026-11-24T03:10:00.000Z',
  }));
  const updateCachedLayout = vi.fn((layout) => {
    layoutState = layout && typeof layout === 'object' ? { ...layout } : {};
  });
  const subscribeKey = vi.fn((_key, listener) => {
    subscribers.add(listener);
    return () => subscribers.delete(listener);
  });

  const options = {
    readUILayoutConfig,
    saveImportColumnsRemote,
    updateCachedLayout,
    subscribeKey,
    pushAuditLog,
    uiLayoutKey: 'ui_layout_config_v1',
  };

  return {
    getLayoutState: () => layoutState,
    notifySubscribers: () => {
      for (const listener of subscribers) {
        listener();
      }
    },
    options,
    pushAuditLog,
    saveImportColumnsRemote,
    store: createImportColumnConfigStore(options),
    subscribeKey,
    updateCachedLayout,
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('importColumnConfig', () => {
  afterEach(() => {
    resetImportColumnConfigRuntime();
  });

  it('defaults to hiding sensitive columns when no config is stored', () => {
    const { store } = createImportConfigHarness();

    const config = store.getImportColumnConfig();

    expect(Array.isArray(config.hidden)).toBe(true);
    expect(config.hidden.slice().sort()).toEqual([...IMPORT_SENSITIVE_COLUMNS].sort());
    expect(config.version).toBeGreaterThanOrEqual(2);
    expect(config.widths).toEqual({});
  });

  it('upgrades legacy configs by adding sensitive columns', () => {
    const { store } = createImportConfigHarness({
      importData: {
        columns: {
          hidden: [IMPORT_COLUMN_IDS[0]],
        },
      },
    });

    const config = store.getImportColumnConfig();

    expect(config.hidden.slice().sort()).toEqual(
      [...new Set([...IMPORT_SENSITIVE_COLUMNS, IMPORT_COLUMN_IDS[0]])].sort(),
    );
    expect(config.version).toBeGreaterThanOrEqual(2);
  });

  it('normalizes hidden columns and widths before sending them to the server', async () => {
    const { getLayoutState, pushAuditLog, saveImportColumnsRemote, store } = createImportConfigHarness();

    const result = await store.saveImportColumnConfig(
      {
        hidden: [
          IMPORT_COLUMN_IDS[0],
          'khong_ton_tai',
          IMPORT_COLUMN_IDS[0],
          IMPORT_COLUMN_IDS[1],
          'history',
          'update',
          'status',
        ],
        widths: { date: 150.6, declaration: 60, khong_hop_le: 200 },
      },
      { actor: 'admin' },
    );

    expect(saveImportColumnsRemote).toHaveBeenCalledTimes(1);
    expect(saveImportColumnsRemote.mock.calls[0][0]).toEqual({
      hidden: [IMPORT_COLUMN_IDS[0], IMPORT_COLUMN_IDS[1], 'history', 'update', 'status'],
      widths: { date: 151, declaration: 80 },
    });
    expect(result.hidden.slice().sort()).toEqual(
      [...new Set([IMPORT_COLUMN_IDS[0], IMPORT_COLUMN_IDS[1], 'history', 'update', 'status'])].sort(),
    );
    expect(result.widths).toEqual({ date: 151, declaration: 80 });
    expect(getLayoutState().importData.columns.hidden.slice().sort()).toEqual(result.hidden.slice().sort());
    expect(pushAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'import.columns.update',
      }),
    );
  });

  it('updates the cache with the layout returned by the server', async () => {
    const saved = { importData: { columns: { hidden: ['history', 'update', 'status', 'agency', 'company'], version: 2, widths: {} } } };
    const remote = vi.fn(async () => ({ layout: saved, updatedAt: '2026-11-24T03:10:00.000Z' }));
    const { store, updateCachedLayout } = createImportConfigHarness({}, { remote });

    const result = await store.saveImportColumnConfig({ hidden: ['history', 'update', 'status', 'agency'] }, { actor: 'admin' });

    expect(updateCachedLayout).toHaveBeenCalledWith(saved);
    expect(result.hidden).toEqual(['history', 'update', 'status', 'agency', 'company']);
    expect(store.getImportColumnConfig().hidden).toContain('company');
  });

  it('rejects and keeps the cache when the server fails', async () => {
    const initial = { importData: { columns: { hidden: ['history', 'update', 'status'], version: 2, widths: { mst: 140 } } } };
    const remote = vi.fn(async () => {
      throw new V4WriteError(500, 'internal_error', 'Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.');
    });
    const { pushAuditLog, store, updateCachedLayout } = createImportConfigHarness(initial, { remote });
    const before = store.getImportColumnConfig();

    await expect(store.saveImportColumnConfig({ hidden: ['agency'] }, { actor: 'admin' })).rejects.toMatchObject({
      status: 500,
      message: 'Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.',
    });
    expect(updateCachedLayout).not.toHaveBeenCalled();
    expect(pushAuditLog).not.toHaveBeenCalled();
    expect(store.getImportColumnConfig()).toEqual(before);
  });

  it('does not call the server when nothing changes or every base column would be hidden', async () => {
    const { getLayoutState, saveImportColumnsRemote, store } = createImportConfigHarness();

    const unchanged = await store.saveImportColumnConfig({ hidden: [...IMPORT_SENSITIVE_COLUMNS], widths: {} });
    const hideAll = await store.saveImportColumnConfig({
      hidden: [...IMPORT_COLUMN_IDS, 'history', 'update'],
    });

    expect(unchanged.hidden.slice().sort()).toEqual([...IMPORT_SENSITIVE_COLUMNS].sort());
    const hiddenBaseColumns = hideAll.hidden.filter((key) => IMPORT_COLUMN_IDS.includes(key));
    expect(hiddenBaseColumns.length).toBeLessThan(IMPORT_COLUMN_IDS.length);
    expect(saveImportColumnsRemote).not.toHaveBeenCalled();
    expect(getLayoutState().importData).toBeUndefined();
  });

  it('runs saves one after another so an older response never overwrites a newer one', async () => {
    const first = deferred();
    const remote = vi
      .fn()
      .mockImplementationOnce(async (payload) => {
        await first.promise;
        return { layout: serverLayout(payload) };
      })
      .mockImplementationOnce(async (payload) => ({ layout: serverLayout(payload) }));
    const { getLayoutState, store, updateCachedLayout } = createImportConfigHarness({}, { remote });

    const p1 = store.saveImportColumnConfig({ widths: { mst: 150 } }, { actor: 'admin' });
    const p2 = store.saveImportColumnConfig({ widths: { mst: 170 } }, { actor: 'admin' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(remote).toHaveBeenCalledTimes(1);

    first.resolve();
    await Promise.all([p1, p2]);

    expect(remote).toHaveBeenCalledTimes(2);
    expect(updateCachedLayout.mock.calls.map((call) => call[0].importData.columns.widths.mst)).toEqual([150, 170]);
    expect(getLayoutState().importData.columns.widths).toEqual({ mst: 170 });
  });

  it('still runs the next save after a failed one', async () => {
    const remote = vi
      .fn()
      .mockImplementationOnce(async () => {
        throw new V4WriteError(0, 'network_error', 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.');
      })
      .mockImplementationOnce(async (payload) => ({ layout: serverLayout(payload) }));
    const { getLayoutState, store, updateCachedLayout } = createImportConfigHarness({}, { remote });

    const p1 = store.saveImportColumnConfig({ hidden: ['agency'] }, { actor: 'admin' });
    const p2 = store.saveImportColumnConfig({ hidden: ['agency', 'company'] }, { actor: 'admin' });

    await expect(p1).rejects.toMatchObject({ status: 0 });
    await expect(p2).resolves.toMatchObject({ hidden: ['agency', 'company'] });
    expect(updateCachedLayout).toHaveBeenCalledTimes(1);
    expect(getLayoutState().importData.columns.hidden).toEqual(['agency', 'company']);
  });

  it('throws when the server writer is not configured', async () => {
    const store = createImportColumnConfigStore({ readUILayoutConfig: () => ({}) });

    await expect(store.saveImportColumnConfig({ hidden: ['agency'] })).rejects.toThrow(
      'saveImportColumnsRemote chưa được cấu hình.',
    );
  });

  it('subscribes to layout updates and emits normalized config', async () => {
    const { notifySubscribers, store, subscribeKey } = createImportConfigHarness();
    const listener = vi.fn();

    const unsubscribe = store.subscribeImportColumnConfig(listener);

    expect(subscribeKey).toHaveBeenCalledWith('ui_layout_config_v1', expect.any(Function));
    expect(listener).toHaveBeenCalledTimes(1);

    await store.saveImportColumnConfig({ hidden: [IMPORT_COLUMN_IDS[0]] });
    notifySubscribers();

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({
        hidden: expect.arrayContaining([IMPORT_COLUMN_IDS[0]]),
      }),
    );

    unsubscribe();
  });

  it('exposes configured singleton wrappers for runtime callers', async () => {
    const harness = createImportConfigHarness();
    const listener = vi.fn();

    configureImportColumnConfigRuntime(harness.options);

    expect(getImportColumnConfig()).toEqual(
      expect.objectContaining({
        hidden: expect.arrayContaining(IMPORT_SENSITIVE_COLUMNS),
      }),
    );

    const unsubscribe = subscribeImportColumnConfig(listener);
    expect(listener).toHaveBeenCalledTimes(1);

    await saveImportColumnConfig({ hidden: [IMPORT_COLUMN_IDS[0]] }, { actor: 'admin' });
    harness.notifySubscribers();

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({
        hidden: expect.arrayContaining([IMPORT_COLUMN_IDS[0]]),
      }),
    );
    expect(harness.getLayoutState().importData.columns.hidden).toEqual(
      expect.arrayContaining([IMPORT_COLUMN_IDS[0]]),
    );

    unsubscribe();
  });
});
