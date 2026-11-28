import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { buildHistoryEvents, makeRowKey, planChanges } from '../../server-v4/src/modules/mst-assignments/mstAssignmentChanges.ts';
import { periodsOverlap } from '../../server-v4/src/modules/mst-assignments/mstPeriodRules.ts';

// Property 2 (spec v4-save-paths-data-loss-fix, task 8.4): lịch sử gán MST tính ở máy chủ giống hệt cách tính cũ ở
// giao diện. "Đáp án" dưới đây chép nguyên `diffMSTRows` và `makeMSTRowKey` từ src/lib/mstAssignments.js tại commit
// cce1045 (trước khi nhóm C2 sửa đường ghi); chỉ thay các hàm tiêm vào bằng bản tối giản tương đương. KHÔNG sửa đáp án.
const normalizeStr = (value) => String(value ?? '').trim();
const normalizeMST = (value) => String(value ?? '').replace(/\D/g, '');
const toISODate = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? '')) ? String(value) : '');
const trackedFields = ['person_import', 'person_export', 'effective_from', 'effective_to'];

function makeMSTRowKey(row) {
  if (!row) return '';
  const mst = normalizeMST(row.mst);
  const effective = toISODate(row?.effective_from) || '';
  const effectiveTo = toISODate(row?.effective_to) || '';
  return `${mst || ''}__${effective}__${effectiveTo}`;
}

function diffMSTRows(prevRows, nextRows) {
  const prevMap = new Map();
  for (const row of Array.isArray(prevRows) ? prevRows : []) {
    prevMap.set(makeMSTRowKey(row), row);
  }
  const nextMap = new Map();
  for (const row of Array.isArray(nextRows) ? nextRows : []) {
    nextMap.set(makeMSTRowKey(row), row);
  }
  const entries = [];
  for (const [key, row] of nextMap) {
    const prev = prevMap.get(key);
    if (!prev) {
      for (const field of trackedFields) {
        const value = normalizeStr(row?.[field]);
        if (!value) continue;
        entries.push({ mst: row.mst, field, from: '', to: value, rowKey: key, type: 'create' });
      }
      continue;
    }
    for (const field of trackedFields) {
      const prevValue = normalizeStr(prev?.[field]);
      const nextValue = normalizeStr(row?.[field]);
      if (prevValue === nextValue) continue;
      entries.push({ mst: row.mst, field, from: prevValue, to: nextValue, rowKey: key, type: 'update' });
    }
  }
  for (const [key, row] of prevMap) {
    if (nextMap.has(key)) continue;
    for (const field of trackedFields) {
      const prevValue = normalizeStr(row?.[field]);
      if (!prevValue) continue;
      entries.push({ mst: row.mst, field, from: prevValue, to: '', rowKey: key, type: 'delete' });
    }
  }
  return entries;
}

const person = fc.constantFrom('', 'Phương', 'Hạnh', 'Bảo', 'Hà Bé');
const date = fc.constantFrom('', '2025-01-01', '2026-01-01', '2026-06-30', '2026-12-31');
const rowArb = fc.record({
  mst: fc.constantFrom('0101234567', '0107654321', '0100000003', '0100000004', '0100000005'),
  company: fc.constantFrom('Công ty A', 'Công ty B', ''),
  person_import: person,
  person_export: person,
  team: fc.constantFrom('Team 1', 'Team 2', ''),
  effective_from: date,
  effective_to: date,
  status: fc.constantFrom('Đã gán nhân viên', 'Chưa gán nhân viên'),
});
// Mỗi bảng không có hai dòng trùng khóa (luật 3.11): giữ dòng đầu tiên của mỗi khóa.
// Từ A3 (mst-assignment-periods): bảng hợp lệ còn không được có hai giai đoạn chồng ngày cùng MST —
// hệ thống thật không bao giờ sinh trạng thái đó (planChanges/DB trigger từ chối), nên generator cũng
// chỉ sinh input hợp lệ: bỏ dòng chồng ngày với dòng đã giữ, cùng tinh thần "giữ dòng đầu tiên".
const tableArb = fc.array(rowArb, { maxLength: 50 }).map((rows) => {
  const kept = [];
  for (const row of rows) {
    if (kept.some((keptRow) => makeRowKey(keptRow) === makeRowKey(row))) continue;
    if (kept.some((keptRow) => keptRow.mst === row.mst && periodsOverlap(keptRow, row))) continue;
    kept.push(row);
  }
  return kept;
});

const sameRow = (a, b) => Object.keys(a).every((field) => a[field] === b[field]);
const tuples = (list) => list.map((entry) => [entry.rowKey, entry.field, entry.from, entry.to, entry.type].join('|')).sort();
const eventTuples = (events) => events.map((event) => [event.payload.rowKey, event.payload.field, event.payload.from, event.payload.to, event.eventType].join('|')).sort();
const withIds = (rows) => rows.map((row, index) => ({ id: `row-${index}`, ...row }));

/** Lô thay đổi theo khóa dòng. `pairMoves`: ghép dòng bị xóa với dòng mới cùng MST thành một lần sửa đổi khóa. */
function buildChanges(prev, next, pairMoves) {
  const prevByKey = new Map(prev.map((row) => [makeRowKey(row), row]));
  const nextByKey = new Map(next.map((row) => [makeRowKey(row), row]));
  const changes = [];
  const removed = prev.filter((row) => !nextByKey.has(makeRowKey(row)));
  const added = next.filter((row) => !prevByKey.has(makeRowKey(row)));
  if (pairMoves) {
    for (const row of [...added]) {
      const from = removed.findIndex((candidate) => candidate.mst === row.mst);
      if (from < 0) continue;
      const [before] = removed.splice(from, 1);
      added.splice(added.indexOf(row), 1);
      changes.push({ op: 'update', key: before, expected: before, row });
    }
  }
  for (const row of removed) changes.push({ op: 'delete', key: row, expected: row });
  for (const row of added) changes.push({ op: 'create', row });
  for (const [key, row] of nextByKey) {
    const before = prevByKey.get(key);
    if (before && !sameRow(before, row)) changes.push({ op: 'update', key: before, expected: before, row });
  }
  return changes;
}

describe('Property 2: lịch sử gán MST ở máy chủ trùng diffMSTRows cũ', () => {
  it('cùng tập (khóa dòng, trường, từ, đến, loại) với mọi cặp bảng trước/sau', () => {
    fc.assert(
      fc.property(tableArb, tableArb, fc.boolean(), (prev, next, pairMoves) => {
        const changes = buildChanges(prev, next, pairMoves);
        const plan = planChanges(withIds(prev), changes);
        const events = buildHistoryEvents(plan, 'admin', '2026-11-24T03:10:00.000Z');

        expect(eventTuples(events)).toEqual(tuples(diffMSTRows(prev, next)));
        expect(events.every((event) => event.actor === 'admin' && event.taxCode === event.payload.mst)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});