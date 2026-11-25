import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';

import { createNoopKpiRulesStore } from '../../server-v4/src/modules/kpi-rules/noopKpiRulesStore.ts';
import { SqliteKpiRulesStore } from '../../server-v4/src/modules/kpi-rules/sqliteKpiRulesStore.ts';

// v4-save-paths 6.6: chế độ SQLite dự phòng ghi bộ quy tắc bền vững; lỗi giữa chừng thì không ghi gì; không có lịch sử.
const tempDirs = [];
afterEach(() => {
  while (tempDirs.length) fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
});

function createStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpi-rules-tx-'));
  tempDirs.push(dir);
  const dbFile = path.join(dir, 'rules.sqlite');
  const readStored = () => {
    const database = new Database(dbFile);
    try {
      const row = database.prepare("SELECT value FROM kv_store WHERE key = 'kpi_rules_v2'").get();
      return row ? JSON.parse(row.value) : null;
    } catch {
      return null;
    } finally {
      database.close();
    }
  };
  return { store: new SqliteKpiRulesStore(dbFile), readStored };
}

describe('SqliteKpiRulesStore.runInTransaction', () => {
  it('kho rỗng: bắt đầu từ bộ mặc định, lưu thay đổi và đọc lại được', async () => {
    const { store, readStored } = createStore();

    const result = await store.runInTransaction(async (uow) => {
      expect(uow.collection).toMatchObject({ version: 2, activeId: 'rule-v2' });
      const current = uow.collection.sets[0];
      await uow.updateRuleSet({ ...current, applyFrom: '2099-12-31', version: 1 });
      await uow.appendHistory({ ruleId: 'rule-v2', version: 1, name: 'Rule v2', action: 'save', actor: 'admin', rules: current });
      return uow.readCollection();
    });

    expect(result.sets[0]).toMatchObject({ id: 'rule-v2', applyFrom: '2099-12-31', version: 1 });
    expect(readStored().sets[0]).toMatchObject({ id: 'rule-v2', applyFrom: '2099-12-31', version: 1 });

    const again = await store.runInTransaction(async (uow) => uow.collection);
    expect(again.sets[0].applyFrom).toBe('2099-12-31');
  });

  it('thêm, đặt mặc định, xóa, thay toàn bộ', async () => {
    const { store, readStored } = createStore();
    await store.runInTransaction(async (uow) => {
      await uow.insertRuleSet({ ...uow.collection.sets[0], id: 'rule-x', name: 'Rule X' });
      await uow.setActive('rule-x');
      await uow.deleteRuleSet('rule-v2');
    });
    expect(readStored()).toMatchObject({ activeId: 'rule-x' });
    expect(readStored().sets.map((entry) => entry.id)).toEqual(['rule-x']);

    await store.runInTransaction((uow) => uow.replaceAll({ version: 2, activeId: 'a', sets: [{ id: 'a', name: 'A', groups: {}, license: {}, bonuses: {} }] }));
    expect(readStored().sets.map((entry) => entry.id)).toEqual(['a']);
  });

  it('lỗi giữa chừng: kho không đổi', async () => {
    const { store, readStored } = createStore();
    await store.runInTransaction((uow) => uow.updateRuleSet({ ...uow.collection.sets[0], name: 'Đã lưu' }));
    const before = JSON.stringify(readStored());

    await expect(store.runInTransaction(async (uow) => {
      await uow.updateRuleSet({ ...uow.collection.sets[0], name: 'Chưa lưu' });
      throw new Error('boom');
    })).rejects.toThrow('boom');

    expect(JSON.stringify(readStored())).toBe(before);
  });

  it('thêm bộ trùng mã: 409; không có lịch sử ở chế độ dự phòng', async () => {
    const { store } = createStore();
    await expect(store.runInTransaction((uow) => uow.insertRuleSet({ ...uow.collection.sets[0] }))).rejects.toMatchObject({ statusCode: 409, code: 'rule_set_exists' });
    expect(store.listHistory).toBeUndefined();
  });
});

describe('noop KPI rules store', () => {
  it('runInTransaction báo chưa cấu hình', async () => {
    await expect(createNoopKpiRulesStore().runInTransaction(async () => 1)).rejects.toThrow('KPI rules write store is not configured.');
  });
});
