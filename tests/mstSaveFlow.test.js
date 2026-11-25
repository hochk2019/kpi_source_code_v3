import { describe, expect, it, vi } from 'vitest';

import { createMstSaveFlow } from '@/lib/mstSaveFlow.js';

// v4-save-paths 8.19 (sửa 1.15, 1.20): lưu bảng Gán MST chỉ đụng Đại lý HQ của MST có Đại lý đổi, không bao giờ xóa.
const parseAgencyList = (value) => (Array.isArray(value) ? value : String(value ?? '').split(/[\s,;|]+/)).map((item) => String(item).trim()).filter(Boolean);
const formatAgencyList = (list) => parseAgencyList(list).join(', ');
const hq = (mst, company, agent) => ({ mst, company, agent, agents: parseAgencyList(agent) });
const mstRow = (mst, overrides = {}) => ({ mst, company: `Công ty ${mst}`, person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1', effective_from: '2026-01-01', effective_to: '', ...overrides });
const HQ_ROWS = ['1', '2', '3', '4', '5'].map((n) => hq(`010000000${n}`, `HQ ${n}`, `DL${n}`));

function createFlow({ hqRows = HQ_ROWS, failHqFor = [] } = {}) {
  const cache = new Map([['hq_agencies_v1', JSON.stringify(hqRows)]]);
  const mstStore = {
    upsertMSTRows: vi.fn(async (rows) => ({ ok: true, changed: rows.length, rows })),
    saveMSTRow: vi.fn(async (row) => ({ ok: true, row, key: `${row.mst}__2026-01-01__`, previousKey: null })),
  };
  const hqStore = { syncDeclarationsWithAgencies: vi.fn(async () => 0), upsertHQAgencies: vi.fn(), saveHQAgencyRow: vi.fn() };
  const declarationsWriteApi = {
    upsertHqAgency: vi.fn(async ({ mst }) => {
      if (failHqFor.includes(mst)) throw new Error('Bạn không có quyền quản lý Đại lý HQ.');
      return {};
    }),
    deleteHqAgency: vi.fn(),
  };
  const flow = createMstSaveFlow({
    mstStore, hqStore, declarationsWriteApi, parseAgencyList, formatAgencyList,
    getHQAgencies: () => JSON.parse(cache.get('hq_agencies_v1')),
    updateCachedItem: (key, value) => cache.set(key, typeof value === 'string' ? value : JSON.stringify(value)),
    hqKey: 'hq_agencies_v1',
  });
  const cachedHq = () => JSON.parse(cache.get('hq_agencies_v1'));
  return { flow, mstStore, hqStore, declarationsWriteApi, cachedHq };
}

describe('createMstSaveFlow.saveMstTable', () => {
  it('bảng 2 MST không đổi Đại lý, danh mục HQ có 5 MST: không ghi, không xóa Đại lý HQ nào', async () => {
    const { flow, mstStore, declarationsWriteApi, hqStore, cachedHq } = createFlow();
    const rows = [mstRow('0100000001', { agency: 'DL1' }), mstRow('0100000002', { agents: ['DL2'] })];

    const result = await flow.saveMstTable(rows, { actor: 'admin', detail: 't', baseline: rows });

    expect(result).toEqual({ mst: { changed: 2 }, hq: { saved: [], failed: [], declarationsError: null } });
    expect(mstStore.upsertMSTRows).toHaveBeenCalledTimes(1);
    expect(mstStore.upsertMSTRows.mock.calls[0][1]).toMatchObject({ actor: 'admin', detail: 't', baseline: rows });
    expect(declarationsWriteApi.upsertHqAgency).not.toHaveBeenCalled();
    expect(declarationsWriteApi.deleteHqAgency).not.toHaveBeenCalled();
    expect(hqStore.upsertHQAgencies).not.toHaveBeenCalled();
    expect(cachedHq()).toEqual(HQ_ROWS);
  });

  it('một MST đổi Đại lý: chỉ MST đó được lưu, cache và tờ khai cập nhật cho đúng MST đó', async () => {
    const { flow, declarationsWriteApi, hqStore, cachedHq } = createFlow();
    const rows = [mstRow('0100000001', { agency: 'DL1' }), mstRow('0100000002', { agency: 'DL9, DL2' }), mstRow('0100000009')];

    const result = await flow.saveMstTable(rows, { actor: 'admin' });

    expect(declarationsWriteApi.upsertHqAgency.mock.calls).toEqual([[{ mst: '0100000002', company: 'HQ 2', agents: ['DL9', 'DL2'] }]]);
    expect(result.hq).toEqual({ saved: ['0100000002'], failed: [], declarationsError: null });
    expect(cachedHq().find((row) => row.mst === '0100000002')).toEqual({ mst: '0100000002', company: 'HQ 2', agents: ['DL9', 'DL2'], agent: 'DL9, DL2' });
    expect(cachedHq().filter((row) => row.mst !== '0100000002')).toEqual(HQ_ROWS.filter((row) => row.mst !== '0100000002'));
    const [changedByMst, options] = hqStore.syncDeclarationsWithAgencies.mock.calls[0];
    expect([...changedByMst.keys()]).toEqual(['0100000002']);
    expect(options).toEqual({ actor: 'admin' });
  });

  it('MST chưa có trong danh mục HQ: thêm mới với tên công ty của dòng gán MST', async () => {
    const { flow, declarationsWriteApi, cachedHq } = createFlow();
    await flow.saveMstTable([mstRow('0100000009', { 'Đại lý HQ': 'DL7' })], { actor: 'admin' });
    expect(declarationsWriteApi.upsertHqAgency).toHaveBeenCalledWith({ mst: '0100000009', company: 'Công ty 0100000009', agents: ['DL7'] });
    expect(cachedHq()).toHaveLength(6);
  });

  it('lưu Đại lý HQ lỗi cho một MST: MST đó vào danh sách lỗi kèm lý do, MST khác vẫn lưu, gán MST đã lưu', async () => {
    const { flow, cachedHq, hqStore } = createFlow({ failHqFor: ['0100000001'] });
    const rows = [mstRow('0100000001', { agency: 'DLX' }), mstRow('0100000002', { agency: 'DLY' })];

    const result = await flow.saveMstTable(rows, { actor: 'nv' });

    expect(result).toEqual({
      mst: { changed: 2 },
      hq: { saved: ['0100000002'], failed: [{ mst: '0100000001', message: 'Bạn không có quyền quản lý Đại lý HQ.' }], declarationsError: null },
    });
    expect(cachedHq().find((row) => row.mst === '0100000001').agent).toBe('DL1');
    expect([...hqStore.syncDeclarationsWithAgencies.mock.calls[0][0].keys()]).toEqual(['0100000002']);
  });

  it('lưu gán MST lỗi: ném luôn, không chạy bước Đại lý HQ', async () => {
    const { flow, mstStore, declarationsWriteApi } = createFlow();
    mstStore.upsertMSTRows.mockRejectedValue(new Error('Bạn không có quyền cập nhật gán MST.'));
    await expect(flow.saveMstTable([mstRow('0100000001', { agency: 'DLX' })], { actor: 'nv' })).rejects.toThrow('Bạn không có quyền cập nhật gán MST.');
    expect(declarationsWriteApi.upsertHqAgency).not.toHaveBeenCalled();
  });

  it('cập nhật tờ khai lỗi: Đại lý HQ vẫn tính là đã lưu, lỗi được báo riêng', async () => {
    const { flow, hqStore } = createFlow();
    hqStore.syncDeclarationsWithAgencies.mockRejectedValue(new Error('mất mạng'));
    const result = await flow.saveMstTable([mstRow('0100000001', { agency: 'DLX' })], { actor: 'admin' });
    expect(result.hq).toEqual({ saved: ['0100000001'], failed: [], declarationsError: 'mất mạng' });
  });
});

describe('createMstSaveFlow.saveMstRowWithAgency', () => {
  it('lưu dòng thành công và Đại lý đổi: lưu Đại lý HQ của đúng MST đó', async () => {
    const { flow, mstStore, declarationsWriteApi } = createFlow();
    const row = mstRow('0100000001', { agency: 'DLX' });
    const result = await flow.saveMstRowWithAgency(row, { originalKey: 'k', actor: 'admin', detail: 'd' });

    expect(mstStore.saveMSTRow).toHaveBeenCalledWith(row, { originalKey: 'k', actor: 'admin', detail: 'd' });
    expect(result).toMatchObject({ ok: true, hq: { saved: ['0100000001'], failed: [] } });
    expect(declarationsWriteApi.upsertHqAgency).toHaveBeenCalledWith({ mst: '0100000001', company: 'HQ 1', agents: ['DLX'] });
  });

  it('dòng không đổi và Đại lý không đổi: không gọi Đại lý HQ', async () => {
    const { flow, mstStore, declarationsWriteApi } = createFlow();
    mstStore.saveMSTRow.mockResolvedValue({ ok: false, reason: 'no-change', row: mstRow('0100000001'), key: 'k' });
    const result = await flow.saveMstRowWithAgency(mstRow('0100000001', { agency: 'DL1' }), { originalKey: 'k', actor: 'admin' });
    expect(result).toMatchObject({ ok: false, reason: 'no-change', hq: { saved: [], failed: [] } });
    expect(declarationsWriteApi.upsertHqAgency).not.toHaveBeenCalled();
  });

  it('dòng không đổi nhưng Đại lý đổi: lưu Đại lý HQ và báo đã lưu', async () => {
    const { flow, mstStore } = createFlow();
    mstStore.saveMSTRow.mockResolvedValue({ ok: false, reason: 'no-change', row: mstRow('0100000001'), key: 'k' });
    const result = await flow.saveMstRowWithAgency(mstRow('0100000001', { agency: 'DLX' }), { originalKey: 'k', actor: 'admin' });
    expect(result).toMatchObject({ ok: true, key: 'k', previousKey: 'k', agencyOnly: true, hq: { saved: ['0100000001'] } });
  });

  it('dòng bị từ chối (trùng, đã bị sửa, không hợp lệ): không gọi Đại lý HQ', async () => {
    const { flow, mstStore, declarationsWriteApi } = createFlow();
    mstStore.saveMSTRow.mockResolvedValue({ ok: false, reason: 'stale' });
    const result = await flow.saveMstRowWithAgency(mstRow('0100000001', { agency: 'DLX' }), { actor: 'admin' });
    expect(result).toMatchObject({ ok: false, reason: 'stale', hq: { saved: [], failed: [] } });
    expect(declarationsWriteApi.upsertHqAgency).not.toHaveBeenCalled();
  });
});