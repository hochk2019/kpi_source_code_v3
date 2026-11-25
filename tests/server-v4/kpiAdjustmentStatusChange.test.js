import { describe, expect, it } from 'vitest';

import {
  buildDeleteHistoryEntry,
  buildStatusChangeRecord,
  createAdjustmentHistoryEntry,
} from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentStatusChange.ts';

const NOW = '2026-11-24T03:10:00.000Z';

function buildCurrent(overrides = {}) {
  return {
    id: 'adj-1',
    category: 'support_misc',
    month: '2026-11',
    status: 'pending',
    staffName: 'Lan',
    teamName: 'Team 1',
    quantity: 1,
    unitPoints: 2,
    totalPoints: 2,
    references: [],
    note: 'Ghi chú gốc',
    createdAt: '2026-11-24T02:00:00.000Z',
    createdBy: 'nv.lan',
    updatedAt: '2026-11-24T02:00:00.000Z',
    updatedBy: 'nv.lan',
    history: [{ action: 'create', actor: 'nv.lan', detail: 'Ghi chú gốc', timestamp: '2026-11-24T02:00:00.000Z' }],
    version: 2,
    ...overrides,
  };
}

describe('kpiAdjustmentStatusChange', () => {
  it('từ chối: lý do nằm trong lịch sử, ghi chú gốc giữ nguyên, phiên bản tăng 1', () => {
    const current = buildCurrent();
    const next = buildStatusChangeRecord(current, { status: 'rejected', reason: 'Thiếu chứng từ', actor: 'tp.minh', now: NOW });

    expect(next.status).toBe('rejected');
    expect(next.note).toBe('Ghi chú gốc');
    expect(next.version).toBe(3);
    expect(next.rejectedBy).toBe('tp.minh');
    expect(next.rejectedAt).toBe(NOW);
    expect(next.approvedBy).toBeUndefined();
    expect(next.approvedAt).toBeUndefined();
    expect(next.updatedAt).toBe(NOW);
    expect(next.updatedBy).toBe('tp.minh');
    expect(next.history).toHaveLength(2);
    expect(next.history.at(-1)).toMatchObject({ action: 'status.rejected', detail: 'Thiếu chứng từ', actor: 'tp.minh' });
    // bản gốc không bị sửa
    expect(current.history).toHaveLength(1);
    expect(current.status).toBe('pending');
  });

  it('duyệt phiếu đã từ chối: có người duyệt, không còn người từ chối', () => {
    const current = buildCurrent({ status: 'rejected', rejectedAt: '2026-11-24T02:30:00.000Z', rejectedBy: 'tp.minh' });
    const next = buildStatusChangeRecord(current, { status: 'approved', reason: '', actor: 'tp.hoa', now: NOW });

    expect(next.status).toBe('approved');
    expect(next.approvedAt).toBe(NOW);
    expect(next.approvedBy).toBe('tp.hoa');
    expect(next.rejectedAt).toBeUndefined();
    expect(next.rejectedBy).toBeUndefined();
    expect(next.history.at(-1)).toMatchObject({ action: 'status.approved', detail: '' });
  });

  it('mục lịch sử có cả ts và timestamp, mã bắt đầu adj-hist-', () => {
    const entry = createAdjustmentHistoryEntry({ action: 'update', actor: 'nv.lan', detail: 'x', now: NOW });
    expect(entry.ts).toBe(NOW);
    expect(entry.timestamp).toBe(NOW);
    expect(entry.id.startsWith('adj-hist-')).toBe(true);
    expect(entry).not.toHaveProperty('changes');

    const withChanges = createAdjustmentHistoryEntry({ action: 'update', actor: 'nv.lan', changes: { note: ['a', 'b'] }, now: NOW });
    expect(withChanges.changes).toEqual({ note: ['a', 'b'] });
    expect(withChanges.detail).toBe('');
  });

  it('người tạo không đổi; phiếu chưa có version coi là 1', () => {
    const next = buildStatusChangeRecord(buildCurrent({ version: undefined }), { status: 'approved', actor: 'tp.minh', now: NOW });
    expect(next.createdBy).toBe('nv.lan');
    expect(next.version).toBe(2);
  });

  it('mục lịch sử xóa', () => {
    expect(buildDeleteHistoryEntry('tp.minh', NOW)).toMatchObject({ action: 'delete', actor: 'tp.minh', ts: NOW, timestamp: NOW });
  });
});