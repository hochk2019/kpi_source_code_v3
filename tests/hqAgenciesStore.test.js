import { describe, expect, it } from 'vitest';

import { createHQAgencyStore, formatHqSaveStepError, HqSaveStepError } from '@/lib/hqAgencies.js';

function createHarness() {
  const storage = new Map();
  const auditLogs = [];
  const mstRows = [];
  let declRows = [];
  const mstSyncCalls = [];
  const patchCalls = [];
  const apiCalls = [];
  const setItemCalls = [];

  const normalizeStr = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
  const normalizeMST = (value) => String(value ?? '').replace(/\D/g, '');
  const safeParse = (json, fallback) => {
    try {
      const value = JSON.parse(json);
      return value ?? fallback;
    } catch {
      return fallback;
    }
  };
  const getItem = (key) => (storage.has(key) ? storage.get(key) : null);
  const updateCachedItem = (key, value) => {
    storage.set(key, String(value));
  };
  const getMSTMap = () => mstRows.map((row) => ({ ...row }));
  // đổi có chủ đích: v4-save-paths 8.18 (tên công ty ở Gán MST đổi qua endpoint riêng, không lưu lại cả bảng MST)
  const fail = { mstSync: null, patch: null };
  const syncMstCompanyNames = async (items, options = {}) => {
    mstSyncCalls.push({ items, options });
    if (fail.mstSync) throw new Error(fail.mstSync);
    let updated = 0;
    for (const item of items) {
      for (const row of mstRows) {
        if (row.mst === item.mst && row.company !== item.company) {
          row.company = item.company;
          updated += 1;
        }
      }
    }
    return { updated, rows: mstRows };
  };
  const getDeclRows = () => declRows.map((row) => ({ ...row }));
  const patchDeclRows = async (updates, options = {}) => {
    patchCalls.push({ updates, options });
    if (fail.patch) throw new Error(fail.patch);
  };
  const declarationsWriteApi = {
    upsertHqAgency: async (body) => {
      apiCalls.push({ method: 'upsert', body });
      return {};
    },
    deleteHqAgency: async (taxCode) => {
      apiCalls.push({ method: 'delete', taxCode });
      return {};
    },
  };

  return {
    apiCalls,
    fail,
    auditLogs,
    getDeclRows,
    getItem,
    mstRows,
    mstSyncCalls,
    patchCalls,
    setDeclRows(nextRows) {
      declRows = nextRows.map((row) => ({ ...row }));
    },
    setItemCalls,
    storage,
    store: createHQAgencyStore({
      getItem,
      declarationsWriteApi,
      patchDeclRows,
      updateCachedItem,
      getDeclarationKey: (row) => row?.so_tk ?? '',
      pushAuditLog: (entry) => auditLogs.unshift(entry),
      normalizeStr,
      normalizeMST,
      safeParse,
      getMSTMap,
      syncMstCompanyNames,
      getDeclRows,
      // Nếu code còn ghi cục bộ qua setItem thì test này phát hiện.
      setItem: (...args) => setItemCalls.push(args),
    }),
  };
}

describe('createHQAgencyStore (ghi qua /api/v4/hq-agencies)', () => {
  it('parseAgencyList giữ nguyên nhãn có khoảng trắng và chỉ tách bằng dấu phẩy/chấm phẩy/gạch đứng/xuống dòng', () => {
    const harness = createHarness();

    expect(harness.store.parseAgencyList('FC LOGISTICS, G&B')).toEqual(['FC LOGISTICS', 'G&B']);
  });

  it('chuẩn hoá, gộp theo MST và POST từng binding thay vì ghi cục bộ', async () => {
    const harness = createHarness();

    const storedCount = await harness.store.upsertHQAgencies(
      [
        { mst: '010-123-4567', company: '  Công ty A  ', agent: 'FCL' },
        { mst: '0101234567', company: 'Công ty A cập nhật', agent: ' Air ' },
      ],
      { actor: 'tester' },
    );

    expect(storedCount).toBe(1);
    expect(harness.apiCalls).toEqual([
      {
        method: 'upsert',
        body: { mst: '0101234567', company: 'Công ty A cập nhật', agents: ['FCL', 'Air'] },
      },
    ]);
    expect(JSON.parse(harness.getItem('hq_agencies_v1') || '[]')).toEqual([
      {
        mst: '0101234567',
        company: 'Công ty A cập nhật',
        agent: 'FCL, Air',
        agents: ['FCL', 'Air'],
      },
    ]);
    expect(harness.setItemCalls).toHaveLength(0);
    expect(harness.auditLogs[0]).toMatchObject({ actor: 'tester', action: 'hq.save' });
  });

  it('không gọi API cho binding không đổi', async () => {
    const harness = createHarness();
    await harness.store.upsertHQAgencies([{ mst: '0101234567', company: 'A', agent: 'FCL' }]);
    harness.apiCalls.length = 0;

    await harness.store.upsertHQAgencies([{ mst: '0101234567', company: 'A', agent: 'FCL' }]);

    expect(harness.apiCalls).toEqual([]);
  });

  it('đồng bộ MST rows và PATCH agency của tờ khai, chỉ hàng có agency đổi', async () => {
    const harness = createHarness();
    harness.mstRows.push({ mst: '0101234567', company: 'Tên cũ', person_import: '', person_export: '', team: '' });
    harness.setDeclRows([
      { so_tk: 'TK01', mst: '0101234567', cong_ty: 'Tên cũ' },
      { so_tk: 'TK02', mst: '0101234567', cong_ty: 'Tên cũ', agency: 'FCL' },
      { so_tk: 'TK03', mst: '0999999999', cong_ty: 'Khác' },
    ]);

    await harness.store.upsertHQAgencies(
      [{ mst: '0101234567', company: 'Công ty Golden', agent: 'FCL' }],
      { actor: 'tester' },
    );

    expect(harness.mstSyncCalls).toHaveLength(1);
    expect(harness.mstSyncCalls[0].items).toEqual([{ mst: '0101234567', company: 'Công ty Golden' }]);
    expect(harness.mstRows[0].company).toBe('Công ty Golden');
    expect(harness.patchCalls).toHaveLength(1);
    expect(harness.patchCalls[0].updates).toEqual([{ key: 'TK01', updates: { agency: 'FCL' } }]);
    expect(harness.setItemCalls).toHaveLength(0);
  });

  it('PATCH tờ khai theo lô 200 key', async () => {
    const harness = createHarness();
    harness.setDeclRows(
      Array.from({ length: 450 }, (_, i) => ({ so_tk: `TK${i}`, mst: '0101234567', cong_ty: 'A' })),
    );

    await harness.store.upsertHQAgencies([{ mst: '0101234567', company: 'A', agent: 'FCL' }]);

    expect(harness.patchCalls.map((call) => call.updates.length)).toEqual([200, 200, 50]);
  });

  it('cập nhật rồi xoá qua DELETE /hq-agencies/:taxCode', async () => {
    const harness = createHarness();

    await harness.store.upsertHQAgencies(
      [{ mst: '0101234567', company: 'Công ty A', agent: 'FCL' }],
      { actor: 'seed' },
    );

    const saved = await harness.store.saveHQAgencyRow(
      { mst: '0101234567', company: 'Công ty B', agents: ['Sea', 'Road'] },
      { actor: 'editor', previousMst: '0101234567' },
    );

    expect(saved).toMatchObject({ mst: '0101234567', company: 'Công ty B', agent: 'Sea, Road' });
    expect(harness.apiCalls.at(-1)).toEqual({
      method: 'upsert',
      body: { mst: '0101234567', company: 'Công ty B', agents: ['Sea', 'Road'] },
    });

    expect(await harness.store.deleteHQAgencyRow('0101234567', { actor: 'editor' })).toBe(1);
    expect(harness.apiCalls.at(-1)).toEqual({ method: 'delete', taxCode: '0101234567' });
    expect(harness.store.getHQAgencies()).toEqual([]);
    expect(harness.setItemCalls).toHaveLength(0);
  });

  it('API lỗi → ném lỗi và không đổi cache', async () => {
    const harness = createHarness();
    const failing = createHQAgencyStore({
      getItem: harness.getItem,
      declarationsWriteApi: {
        upsertHqAgency: async () => {
          throw new Error('boom');
        },
        deleteHqAgency: async () => ({}),
      },
      updateCachedItem: (key, value) => harness.storage.set(key, value),
      normalizeStr: (v) => String(v ?? '').trim(),
      normalizeMST: (v) => String(v ?? '').replace(/\D/g, ''),
      safeParse: (json, fallback) => {
        try {
          return JSON.parse(json) ?? fallback;
        } catch {
          return fallback;
        }
      },
    });

    await expect(
      failing.upsertHQAgencies([{ mst: '0101234567', company: 'A', agent: 'FCL' }]),
    ).rejects.toThrow('boom');
    expect(harness.getItem('hq_agencies_v1')).toBeNull();
  });
});


// v4-save-paths 8.18: lưu Đại lý HQ xong thì hai bước kéo theo đều chạy; bước nào lỗi được báo đích danh.
describe('createHQAgencyStore: bước kéo theo sau khi lưu Đại lý HQ (v4-save-paths 8.18)', () => {
  function seedFollowUps(harness) {
    harness.mstRows.push({ mst: '0101234567', company: 'Tên cũ', person_import: '', person_export: '', team: '' });
    harness.setDeclRows([{ so_tk: 'TK01', mst: '0101234567', cong_ty: 'Tên cũ' }]);
  }
  const save = (harness) => harness.store.upsertHQAgencies([{ mst: '0101234567', company: 'Công ty Golden', agent: 'FCL' }], { actor: 'tester' });

  it('đồng bộ tên công ty lỗi: bước tờ khai vẫn chạy, Đại lý HQ đã lưu, lỗi nêu đúng bước', async () => {
    const harness = createHarness();
    seedFollowUps(harness);
    harness.fail.mstSync = 'Bạn không có quyền cập nhật gán MST.';

    const error = await save(harness).catch((caught) => caught);

    expect(error).toBeInstanceOf(HqSaveStepError);
    expect(error.agenciesSaved).toBe(true);
    expect(error.failedSteps).toEqual([{ step: 'mst-company', message: 'Bạn không có quyền cập nhật gán MST.' }]);
    expect(harness.patchCalls).toHaveLength(1);
    expect(JSON.parse(harness.getItem('hq_agencies_v1'))[0]).toMatchObject({ mst: '0101234567', company: 'Công ty Golden' });
    expect(formatHqSaveStepError(error)).toBe('Đã lưu Đại lý HQ. Chưa cập nhật được: tên công ty ở Gán MST (Bạn không có quyền cập nhật gán MST.). Vui lòng thử lại.');
  });

  it('cả hai bước lỗi: báo đủ hai bước', async () => {
    const harness = createHarness();
    seedFollowUps(harness);
    harness.fail.mstSync = 'lỗi A';
    harness.fail.patch = 'lỗi B';

    const error = await save(harness).catch((caught) => caught);

    expect(error.failedSteps).toEqual([{ step: 'mst-company', message: 'lỗi A' }, { step: 'declarations', message: 'lỗi B' }]);
    expect(formatHqSaveStepError(error)).toBe('Đã lưu Đại lý HQ. Chưa cập nhật được: tên công ty ở Gán MST (lỗi A); Đại lý HQ trên tờ khai (lỗi B). Vui lòng thử lại.');
  });

  it('tên công ty không đổi thì không gọi đồng bộ; lỗi lưu Đại lý HQ không phải lỗi bước kéo theo', async () => {
    const harness = createHarness();
    harness.mstRows.push({ mst: '0101234567', company: 'Công ty Golden' });
    await save(harness);
    expect(harness.mstSyncCalls).toEqual([]);
    expect(formatHqSaveStepError(new Error('boom'))).toBe('boom');
  });

  it('syncDeclarationsWithAgencies chỉ cập nhật tờ khai của các MST được truyền vào', async () => {
    const harness = createHarness();
    harness.setDeclRows([{ so_tk: 'TK01', mst: '0101234567' }, { so_tk: 'TK02', mst: '0107654321' }]);
    const changed = new Map([['0101234567', { mst: '0101234567', company: 'A', agents: ['FCL'], agent: 'FCL' }]]);

    await harness.store.syncDeclarationsWithAgencies(changed, { actor: 'tester' });

    expect(harness.patchCalls.map((call) => call.updates)).toEqual([[{ key: 'TK01', updates: { agency: 'FCL' } }]]);
  });
});