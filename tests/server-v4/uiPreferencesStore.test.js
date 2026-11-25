import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ensureSqliteKvStore } from '@kpi/backend-shared/persistence';

import { PostgresUiPreferencesStore } from '../../server-v4/src/modules/ui-preferences/postgresUiPreferencesStore.ts';
import { SqliteUiPreferencesStore } from '../../server-v4/src/modules/ui-preferences/sqliteUiPreferencesStore.ts';
import {
  createUnsupportedUiPreferencesStore,
  uiLayoutConfigKey,
} from '../../server-v4/src/modules/ui-preferences/uiPreferencesStore.ts';

const COLS = { hidden: ['history', 'update', 'status', 'agency'], version: 2, widths: { mst: 140 } };

const tempDirs = [];
afterEach(() => {
  while (tempDirs.length) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

function createDbFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpi-ui-prefs-'));
  tempDirs.push(dir);
  return path.join(dir, 'ui-prefs.sqlite');
}

function createFakePool(rowsFor) {
  const calls = [];
  return {
    calls,
    query: vi.fn(async (sql, params) => {
      calls.push([sql, params]);
      return { rows: rowsFor(sql, params), rowCount: 1 };
    }),
  };
}

describe('PostgresUiPreferencesStore', () => {
  it('readLayout trả null khi chưa có dòng, dùng khóa theo tài khoản', async () => {
    const pool = createFakePool(() => []);
    const store = new PostgresUiPreferencesStore(pool);

    await expect(store.readLayout('admin')).resolves.toBeNull();
    expect(pool.calls).toHaveLength(1);
    expect(pool.calls[0][0]).toMatch(/^SELECT document FROM config_documents WHERE config_key = \$1$/);
    expect(pool.calls[0][1]).toEqual(['ui_layout_config_v1:account:admin']);
  });

  it('writeImportColumns chạy đúng một câu UPSERT và trả layout, updatedAt ISO', async () => {
    const saved = { other: 1, importData: { columns: COLS } };
    const pool = createFakePool(() => [{ document: saved, updated_at: new Date('2026-11-24T03:10:00.000Z') }]);
    const store = new PostgresUiPreferencesStore(pool);

    const result = await store.writeImportColumns('admin', COLS, 'admin');

    expect(pool.calls).toHaveLength(1);
    const [sql, params] = pool.calls[0];
    expect(sql).toContain('INSERT INTO config_documents');
    expect(sql).toContain('ON CONFLICT (config_key) DO UPDATE');
    expect(sql).toContain('RETURNING document, updated_at');
    expect(sql).not.toMatch(/CREATE|ALTER/i);
    expect(params).toEqual(['ui_layout_config_v1:account:admin', JSON.stringify(COLS), 'admin']);
    expect(result).toEqual({ layout: saved, updatedAt: '2026-11-24T03:10:00.000Z' });
  });
});

describe('SqliteUiPreferencesStore', () => {
  it('ghi rồi đọc lại cấu hình cột của tài khoản', async () => {
    const store = new SqliteUiPreferencesStore(createDbFile());

    const written = await store.writeImportColumns('admin', COLS, 'admin');

    expect(written.layout).toEqual({ importData: { columns: COLS } });
    expect(new Date(written.updatedAt).toISOString()).toBe(written.updatedAt);
    await expect(store.readLayout('admin')).resolves.toEqual({ importData: { columns: COLS } });
    await expect(store.readLayout('nv.lan')).resolves.toBeNull();
  });

  it('giữ phần khác của tài liệu khi ghi cấu hình cột', async () => {
    const dbFile = createDbFile();
    const database = new Database(dbFile);
    try {
      ensureSqliteKvStore(database);
      database
        .prepare('INSERT INTO kv_store (key, value) VALUES (?, ?)')
        .run(uiLayoutConfigKey('admin'), JSON.stringify({ other: 1, importData: { x: 1 } }));
    } finally {
      database.close();
    }
    const store = new SqliteUiPreferencesStore(dbFile);

    await store.writeImportColumns('admin', COLS, 'admin');

    await expect(store.readLayout('admin')).resolves.toEqual({ other: 1, importData: { x: 1, columns: COLS } });
  });
});

describe('createUnsupportedUiPreferencesStore', () => {
  it('đọc và ghi đều báo 501 persistence_unsupported bằng câu tiếng Việt', async () => {
    const store = createUnsupportedUiPreferencesStore();

    await expect(store.readLayout('a')).rejects.toMatchObject({
      status: 501,
      code: 'persistence_unsupported',
      message: 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ thao tác này.',
    });
    await expect(store.writeImportColumns('a', COLS, 'a')).rejects.toMatchObject({ status: 501 });
  });
});
