import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { createNoopKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/noopKpiAdjustmentsStore.ts';
import { SqliteKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/sqliteKpiAdjustmentsStore.ts';

// v4-save-paths 5.4 (KT-11): chế độ SQLite dự phòng chưa hỗ trợ xóa phiếu, phải báo 501 thay vì báo thành công giả.
const INPUT = { id: 'adj-1', actor: 'tp.minh', deletedAt: '2026-11-24T03:10:00.000Z', expectedVersion: 1, historyEntry: {} };

const tempDirs = [];
afterEach(() => {
  while (tempDirs.length) fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
});

describe('softDeleteAdjustment ở store dự phòng', () => {
  it('SQLite trả 501 persistence_unsupported kèm câu tiếng Việt', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpi-adj-soft-delete-'));
    tempDirs.push(dir);
    const store = new SqliteKpiAdjustmentsStore(path.join(dir, 'adjustments.sqlite'));

    await expect(store.softDeleteAdjustment(INPUT)).rejects.toMatchObject({
      statusCode: 501,
      code: 'persistence_unsupported',
      message: 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ xóa điểm KPI bổ sung.',
    });
  });

  it('noop ném lỗi chưa cấu hình như các hàm ghi khác', async () => {
    const store = createNoopKpiAdjustmentsStore();
    await expect(store.softDeleteAdjustment(INPUT)).rejects.toThrow('KPI adjustments write store is not configured.');
    await expect(store.updateAdjustment({})).rejects.toThrow('KPI adjustments write store is not configured.');
  });
});