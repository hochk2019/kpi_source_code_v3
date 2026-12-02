import { describe, expect, it } from 'vitest';
import { filterDeclRows, normalizeDeclSearchFilters } from '../packages/domain/src/declSearch.js';

describe('filterDeclRows needsReconcile (spec kpi-reconcile-and-rules C1)', () => {
  const rows = [
    { so_tk: '00000000001', nhanh: 'N1', licenseReconcileState: 'stale' },
    { so_tk: '00000000002', nhanh: 'N1', licenseReconcileState: 'current' },
    { so_tk: '00000000003', nhanh: 'N1' },
  ];

  it('needsReconcile=1 trên 3 dòng (stale, current, không có trạng thái) → còn 1 dòng', () => {
    const result = filterDeclRows(rows, { needsReconcile: '1' });
    expect(result.map((row) => row.so_tk)).toEqual(['00000000001']);
  });

  it('filterNeedsReconcile cũng bật bộ lọc (bí danh)', () => {
    const result = filterDeclRows(rows, { filterNeedsReconcile: true });
    expect(result).toHaveLength(1);
  });

  it('context.reconcileStateOf thắng trường licenseReconcileState của dòng', () => {
    // dòng không mang trường trạng thái (cache trình duyệt): chỉ có hàm của context quyết định
    const cacheRows = [
      { so_tk: '00000000001', nhanh: 'N1' },
      { so_tk: '00000000002', nhanh: 'N1' },
    ];
    const reconcileStateOf = (row) => (row.so_tk === '00000000002' ? 'stale' : 'current');
    const result = filterDeclRows(cacheRows, { needsReconcile: true }, { reconcileStateOf });
    expect(result.map((row) => row.so_tk)).toEqual(['00000000002']);
  });

  it('không truyền needsReconcile → không lọc gì', () => {
    expect(filterDeclRows(rows, {})).toHaveLength(3);
  });

  it('normalizeDeclSearchFilters giữ needsReconcile qua vòng chuẩn hoá', () => {
    const normalized = normalizeDeclSearchFilters({ filterNeedsReconcile: '1' });
    expect(normalized.needsReconcile).toBe(true);
  });
});
