import { describe, expect, it, vi } from 'vitest';

import { readSharedSyncValue, writeSharedSyncValue } from '../../server-v4/src/app/shared-sync/sharedSyncStorage.ts';

function createProjectionsStore() {
  const data = new Map();
  return {
    readValue: vi.fn(async (key) => data.get(key)),
    writeValue: vi.fn(async (key, value) => { data.set(key, value); }),
  };
}

// cng-3tx: nhật ký hành động quản trị phải ghi/đọc được qua shared-sync storage;
// trước khi sửa server trả 404 khi ghi và luôn đọc ra [] nên trang Nhật ký luôn trống.
describe('audit_logs_v1 shared-sync storage (cng-3tx)', () => {
  it('ghi nhật ký audit vào projections và đọc lại nguyên vẹn', async () => {
    const projections = createProjectionsStore();
    const persistence = { projections };
    const entries = [
      { ts: '2026-12-09T01:00:00.000Z', actor: 'lan', action: 'mst.assign', detail: 'Gán nhân viên MST', category: 'mst' },
      { ts: '2026-12-09T02:00:00.000Z', actor: 'lan', action: 'adjustments.create', detail: 'Cộng điểm', category: 'adjustments' },
    ];

    // Client thật (writeAuditLogs trong src/lib/auditLog.js) gửi chuỗi JSON, không gửi mảng.
    await expect(writeSharedSyncValue(persistence, 'audit_logs_v1', JSON.stringify(entries))).resolves.toEqual(entries);
    expect(projections.writeValue).toHaveBeenCalledWith('audit_logs_v1', { entries });

    await expect(readSharedSyncValue(persistence, 'audit_logs_v1')).resolves.toEqual(entries);
  });

  it('đọc trả mảng rỗng khi chưa từng lưu', async () => {
    const persistence = { projections: createProjectionsStore() };
    await expect(readSharedSyncValue(persistence, 'audit_logs_v1')).resolves.toEqual([]);
  });

  it('ghi loại bỏ mục không phải bản ghi và giá trị không phải mảng thành rỗng', async () => {
    const projections = createProjectionsStore();
    const persistence = { projections };
    const valid = { ts: '2026-12-09T01:00:00.000Z', actor: 'lan', action: 'a.b' };

    await expect(
      writeSharedSyncValue(persistence, 'audit_logs_v1', [valid, null, 'rac', 42]),
    ).resolves.toEqual([valid]);
    await expect(writeSharedSyncValue(persistence, 'audit_logs_v1', 'khong-phai-mang')).resolves.toEqual([]);
  });
});
