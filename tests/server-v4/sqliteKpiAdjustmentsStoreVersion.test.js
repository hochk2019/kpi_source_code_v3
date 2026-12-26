import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { SqliteKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/sqliteKpiAdjustmentsStore.ts';

const tempDirs = [];
afterEach(() => {
  while (tempDirs.length) fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
});

function openStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpi-adj-sqlite-version-'));
  tempDirs.push(dir);
  return new SqliteKpiAdjustmentsStore(path.join(dir, 'adjustments.sqlite'));
}

const seed = (over = {}) => ({
  id: 'g-live',
  category: 'teamwork',
  month: '2026-11',
  status: 'approved',
  staffName: 'Nguyễn Xuân Hòa',
  teamName: 'Team 1',
  quantity: 1,
  unitPoints: 5,
  totalPoints: 5,
  references: [],
  note: '',
  createdAt: '2026-11-10T08:00:00.000Z',
  updatedAt: '2026-11-10T08:00:00.000Z',
  history: [],
  createdBy: 'ql.an',
  updatedBy: 'ql.an',
  version: 2,
  ...over,
});

describe('SqliteKpiAdjustmentsStore phiên bản và giao dịch (K03)', () => {
  it('cập nhật với phiên bản hiện tại + 1 thì ghi được, giống kho PostgreSQL', async () => {
    const store = openStore();
    await store.createAdjustment(seed());

    const saved = await store.updateAdjustment(seed({ unitPoints: 10, totalPoints: 10, version: 3 }));

    expect(saved).toMatchObject({ totalPoints: 10, version: 3 });
    expect(await store.readAdjustmentById('g-live')).toMatchObject({ totalPoints: 10, version: 3 });
  });

  it('cập nhật với phiên bản cũ thì version_conflict và giữ nguyên điểm đã lưu', async () => {
    const store = openStore();
    await store.createAdjustment(seed());

    await expect(
      store.updateAdjustment(seed({ unitPoints: 0, totalPoints: 0, version: 2 })),
    ).rejects.toThrow('version_conflict');
    expect(await store.readAdjustmentById('g-live')).toMatchObject({ totalPoints: 5, version: 2 });
  });

  it('lỗi giữa giao dịch thì hoàn tác mọi ghi trong lô', async () => {
    const store = openStore();
    await store.createAdjustment(seed({ id: 'g-a' }));
    await store.createAdjustment(seed({ id: 'g-b', staffName: 'Đặng Thu Hà' }));

    await expect(
      store.runInTransaction(async (tx) => {
        await tx.updateAdjustment(seed({ id: 'g-a', unitPoints: 10, totalPoints: 10, version: 3 }));
        expect(await tx.readAdjustmentById('g-a')).toMatchObject({ totalPoints: 10, version: 3 });
        expect(await store.readAdjustmentById('g-a')).toMatchObject({ totalPoints: 5, version: 2 });
        throw new Error('disk_full');
      }),
    ).rejects.toThrow(/disk_full/);

    expect(await store.readAdjustmentById('g-a')).toMatchObject({ totalPoints: 5, version: 2 });
    expect(await store.readAdjustmentById('g-b')).toMatchObject({ totalPoints: 5, version: 2 });
  });
});
