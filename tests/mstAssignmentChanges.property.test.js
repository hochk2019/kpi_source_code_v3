import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { buildMstChanges } from '@/lib/mstAssignments.js';

// Property 1 (spec v4-save-paths-data-loss-fix, task 8.17): lô thay đổi gán MST chỉ chứa dòng thật sự đổi, và áp lô
// đó lên bảng gốc ra đúng bảng mới.
const keyOf = (row) => `${row.mst}__${row.effective_from}__${row.effective_to}`;
const person = fc.constantFrom('', 'Phương', 'Hạnh', 'Bảo', 'Hà Bé');
const date = fc.constantFrom('', '2025-01-01', '2026-01-01', '2026-06-30', '2026-12-31');
const rowArb = fc.record({
  mst: fc.constantFrom('0101234567', '0107654321', '0100000003', '0100000004', '0100000005', '0100000006'),
  company: fc.constantFrom('Công ty A', 'Công ty B', ''),
  person_import: person,
  person_export: person,
  team: fc.constantFrom('Team 1', 'Team 2', ''),
  effective_from: date,
  effective_to: date,
  status: fc.constantFrom('Đã gán nhân viên', 'Chưa gán nhân viên'),
});
// Bảng không có hai dòng trùng khóa (luật 3.11).
const tableArb = fc.array(rowArb, { maxLength: 50 }).map((rows) => [...new Map(rows.map((row) => [keyOf(row), row])).values()]);

/** Áp lô thay đổi theo nghĩa của máy chủ: delete và update tìm dòng theo `key`, create thêm dòng. */
function applyChanges(baseline, changes) {
  const rows = new Map(baseline.map((row) => [keyOf(row), row]));
  for (const change of changes) {
    if (change.op === 'create') {
      if (rows.has(keyOf(change.row))) throw new Error(`create trùng khóa ${keyOf(change.row)}`);
      rows.set(keyOf(change.row), change.row);
      continue;
    }
    const key = keyOf(change.key);
    if (!rows.has(key)) throw new Error(`${change.op} không thấy dòng ${key}`);
    rows.delete(key);
    if (change.op === 'update') rows.set(keyOf(change.row), change.row);
  }
  return rows;
}
const sorted = (rows) => [...rows].sort((a, b) => keyOf(a).localeCompare(keyOf(b)));

describe('Property 1: lô thay đổi gán MST', () => {
  it('áp buildMstChanges(baseline, next) lên baseline ra đúng next; dòng không đổi không bị gửi', () => {
    fc.assert(
      fc.property(tableArb, tableArb, (baseline, next) => {
        const changes = buildMstChanges(baseline, next);
        const baselineByKey = new Map(baseline.map((row) => [keyOf(row), row]));
        const nextByKey = new Map(next.map((row) => [keyOf(row), row]));

        expect(sorted(applyChanges(baseline, changes).values())).toEqual(sorted(next));

        for (const change of changes) {
          if (change.op === 'create') {
            expect(baselineByKey.has(keyOf(change.row))).toBe(false);
            continue;
          }
          // Sửa và xóa kèm đúng dòng gốc để máy chủ nhận ra dòng đã bị người khác sửa.
          expect(change.expected).toEqual(baselineByKey.get(keyOf(change.key)));
          if (change.op === 'update') expect(change.row).not.toEqual(change.expected);
          if (change.op === 'delete') expect(nextByKey.has(keyOf(change.key))).toBe(false);
        }
        // Dòng giống hệt ở hai bảng không xuất hiện trong lô.
        const touched = new Set(changes.map((change) => keyOf(change.op === 'create' ? change.row : change.key)));
        for (const [key, row] of nextByKey) {
          const before = baselineByKey.get(key);
          if (before && JSON.stringify(before) === JSON.stringify(row)) expect(touched.has(key)).toBe(false);
        }
        expect(touched.size).toBe(changes.length);
      }),
      { numRuns: 100 },
    );
  });

  it('bảng không đổi: lô rỗng', () => {
    fc.assert(
      fc.property(tableArb, (rows) => {
        expect(buildMstChanges(rows, rows.map((row) => ({ ...row })))).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});