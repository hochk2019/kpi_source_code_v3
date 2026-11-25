import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';

import { createMstSaveFlow } from '@/lib/mstSaveFlow.js';

// Property 6 (spec v4-save-paths-data-loss-fix, task 8.20): lưu gán MST chỉ đụng Đại lý HQ của MST có Đại lý đổi;
// không bao giờ xóa Đại lý HQ, kể cả của MST không có trong bảng đang lưu (lỗi 1.20).
const parseAgencyList = (value) => [...new Set((Array.isArray(value) ? value : String(value ?? '').split(/[\s,;|]+/)).map((item) => String(item).trim()).filter(Boolean))];
const formatAgencyList = (list) => parseAgencyList(list).join(', ');
const mstOf = (n) => String(100000000 + n).padStart(10, '0');

const agents = fc.uniqueArray(fc.constantFrom('FCL', 'AIR', 'SEA', 'ROAD', 'RAIL'), { maxLength: 3 });
const catalogArb = fc.uniqueArray(fc.integer({ min: 0, max: 39 }), { maxLength: 30 }).chain((ids) =>
  fc.tuple(...ids.map((id) => agents.map((list) => ({ mst: mstOf(id), company: `HQ ${id}`, agents: list, agent: formatAgencyList(list) })))));
// Bảng gán MST: MST chồng lấn danh mục; cột Đại lý HQ có thể vắng, là chuỗi (cột "agency") hoặc mảng (cột "agents").
const tableRowArb = fc.record({
  id: fc.integer({ min: 0, max: 49 }),
  column: fc.constantFrom('none', 'agency', 'agents'),
  list: agents,
}).map(({ id, column, list }) => ({
  mst: mstOf(id), company: `Công ty ${id}`, person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1', effective_from: '2026-01-01', effective_to: '',
  ...(column === 'agency' ? { agency: formatAgencyList(list) } : column === 'agents' ? { agents: list } : {}),
}));
const tableArb = fc.uniqueArray(tableRowArb, { maxLength: 30, selector: (row) => row.mst });

describe('Property 6: lưu gán MST chỉ đụng Đại lý HQ của MST đổi', () => {
  it('không xóa Đại lý HQ nào; chỉ MST có Đại lý khác danh mục được lưu; Đại lý HQ của MST khác giữ nguyên trong cache', async () => {
    await fc.assert(
      fc.asyncProperty(catalogArb, tableArb, async (catalog, table) => {
        const cache = new Map([['hq_agencies_v1', JSON.stringify(catalog)]]);
        const mstStore = { upsertMSTRows: vi.fn(async (rows) => ({ ok: true, changed: rows.length, rows })), saveMSTRow: vi.fn() };
        const hqStore = { syncDeclarationsWithAgencies: vi.fn(async () => 0), upsertHQAgencies: vi.fn(), deleteHQAgencyRow: vi.fn(), saveHQAgencyRow: vi.fn() };
        const declarationsWriteApi = { upsertHqAgency: vi.fn(async () => ({})), deleteHqAgency: vi.fn() };
        const flow = createMstSaveFlow({
          mstStore, hqStore, declarationsWriteApi, parseAgencyList, formatAgencyList,
          getHQAgencies: () => JSON.parse(cache.get('hq_agencies_v1')),
          updateCachedItem: (key, value) => cache.set(key, typeof value === 'string' ? value : JSON.stringify(value)),
        });

        const result = await flow.saveMstTable(table, { actor: 'admin' });

        const catalogByMst = new Map(catalog.map((row) => [row.mst, row]));
        const expectedChanged = table
          .filter((row) => 'agency' in row || 'agents' in row)
          .filter((row) => formatAgencyList(row.agents ?? row.agency) !== (catalogByMst.get(row.mst)?.agent ?? ''))
          .map((row) => row.mst);

        // Một vòng lưu gán MST, không xóa và không ghi lại cả danh mục Đại lý HQ.
        expect(mstStore.upsertMSTRows).toHaveBeenCalledTimes(1);
        expect(declarationsWriteApi.deleteHqAgency).not.toHaveBeenCalled();
        expect(hqStore.upsertHQAgencies).not.toHaveBeenCalled();
        expect(hqStore.deleteHQAgencyRow).not.toHaveBeenCalled();
        // Chỉ MST có Đại lý đổi được lưu.
        expect(declarationsWriteApi.upsertHqAgency.mock.calls.map(([body]) => body.mst).sort()).toEqual([...expectedChanged].sort());
        expect([...result.hq.saved].sort()).toEqual([...expectedChanged].sort());
        expect(result.hq.failed).toEqual([]);

        // Cache: MST không đổi giữ nguyên văn; MST đổi mang Đại lý mới; không MST nào biến mất.
        const after = new Map(JSON.parse(cache.get('hq_agencies_v1')).map((row) => [row.mst, row]));
        for (const row of catalog) {
          expect(after.has(row.mst)).toBe(true);
          if (!expectedChanged.includes(row.mst)) expect(after.get(row.mst)).toEqual(row);
        }
        for (const row of table.filter((entry) => expectedChanged.includes(entry.mst))) {
          expect(after.get(row.mst).agent).toBe(formatAgencyList(row.agents ?? row.agency));
        }
        expect(after.size).toBe(new Set([...catalogByMst.keys(), ...expectedChanged]).size);
      }),
      { numRuns: 100 },
    );
  });
});