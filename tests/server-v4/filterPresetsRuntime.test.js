/* eslint-env node */
/* @vitest-environment node */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFilterPresetsRuntime } from '../../server-v4/src/modules/filter-presets/filterPresetsRuntime.ts';
import { SqliteFilterPresetsStore } from '../../server-v4/src/modules/filter-presets/sqliteFilterPresetsStore.ts';
import { PostgresFilterPresetsStore } from '../../server-v4/src/modules/filter-presets/postgresFilterPresetsStore.ts';
import {
  createUnsupportedFilterPresetsStore,
  filterPresetsConfigKey,
} from '../../server-v4/src/modules/filter-presets/filterPresetsStore.ts';

const tempDirs = [];
afterEach(() => {
  while (tempDirs.length) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

function createDbFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpi-presets-'));
  tempDirs.push(dir);
  return path.join(dir, 'presets.sqlite');
}

function createMemoryStore() {
  const docs = new Map();
  return {
    docs,
    readUserEntry: vi.fn(async (key) => docs.get(key) ?? null),
    writeUserEntry: vi.fn(async (key, entry) => {
      docs.set(key, entry);
      return { updatedAt: entry?.updatedAt ?? null };
    }),
  };
}

const VALID_FILTERS = { query: 'CONG TY', filterNoStaff: true };

describe('createFilterPresetsRuntime', () => {
  it('liệt kê rỗng cho tài khoản chưa có bộ lọc', async () => {
    const runtime = createFilterPresetsRuntime({ store: createMemoryStore() });
    const result = await runtime.listFilterPresetsForUser('admin', { scope: 'data-importer' });
    expect(result).toEqual({ presets: [], updatedAt: null });
  });

  it('tạo, liệt kê theo scope, cập nhật và xoá một bộ lọc', async () => {
    const runtime = createFilterPresetsRuntime({ store: createMemoryStore() });

    const created = await runtime.createFilterPresetForUser(
      'Admin',
      { name: '  Tuần này  ', scope: 'data-importer', filters: VALID_FILTERS },
      { actor: 'admin' },
    );
    expect(created.preset).toMatchObject({
      name: 'Tuần này',
      scope: 'data-importer',
      filters: VALID_FILTERS,
    });
    expect(created.preset.id).toBeTruthy();

    const listed = await runtime.listFilterPresetsForUser('admin', { scope: 'data-importer' });
    expect(listed.presets).toHaveLength(1);
    expect(listed.updatedAt).toBeTruthy();

    const otherScope = await runtime.listFilterPresetsForUser('admin', { scope: 'report-viewer' });
    expect(otherScope.presets).toHaveLength(0);

    const updated = await runtime.updateFilterPresetForUser(
      'admin',
      created.preset.id,
      { name: 'Đổi tên' },
      { actor: 'admin' },
    );
    expect(updated.preset.name).toBe('Đổi tên');
    expect(updated.preset.filters).toEqual(VALID_FILTERS);

    const deleted = await runtime.deleteFilterPresetForUser('admin', created.preset.id, {
      actor: 'admin',
    });
    expect(deleted.deleted).toBe(true);
    expect(deleted.removed.name).toBe('Đổi tên');

    const afterDelete = await runtime.listFilterPresetsForUser('admin', { scope: 'data-importer' });
    expect(afterDelete.presets).toHaveLength(0);
  });

  it('tách dữ liệu theo tài khoản (không đọc/ghi chéo)', async () => {
    const store = createMemoryStore();
    const runtime = createFilterPresetsRuntime({ store });

    const created = await runtime.createFilterPresetForUser(
      'admin',
      { name: 'Của admin', filters: VALID_FILTERS },
      { actor: 'admin' },
    );

    const nvList = await runtime.listFilterPresetsForUser('nhanvien', { scope: 'data-importer' });
    expect(nvList.presets).toHaveLength(0);

    await expect(
      runtime.updateFilterPresetForUser('nhanvien', created.preset.id, { name: 'x' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      runtime.deleteFilterPresetForUser('nhanvien', created.preset.id),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('từ chối filters rỗng và id không tồn tại với mã lỗi đúng', async () => {
    const runtime = createFilterPresetsRuntime({ store: createMemoryStore() });

    await expect(
      runtime.createFilterPresetForUser('admin', { name: 'Trống', filters: {} }),
    ).rejects.toMatchObject({ code: 'INVALID_FILTERS' });
    await expect(
      runtime.updateFilterPresetForUser('admin', 'missing', { name: 'x' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(runtime.deleteFilterPresetForUser('admin', '  ')).rejects.toMatchObject({
      code: 'INVALID_ID',
    });
  });

  it('giữ tối đa 20 preset mỗi scope', async () => {
    const runtime = createFilterPresetsRuntime({ store: createMemoryStore() });
    for (let i = 0; i < 25; i += 1) {
      await runtime.createFilterPresetForUser(
        'admin',
        { name: `P${i}`, filters: { query: `q${i}` } },
        { actor: 'admin' },
      );
    }
    const listed = await runtime.listFilterPresetsForUser('admin', { scope: 'data-importer' });
    expect(listed.presets).toHaveLength(20);
    expect(listed.presets[0].name).toBe('P24');
  });

  it('sanitizeFilterPresetScope nhận scope hợp lệ và rơi về mặc định', () => {
    const runtime = createFilterPresetsRuntime({ store: createMemoryStore() });
    expect(runtime.sanitizeFilterPresetScope('report-viewer')).toBe('report-viewer');
    expect(runtime.sanitizeFilterPresetScope('linh-tinh')).toBe('linh-tinh');
    expect(runtime.sanitizeFilterPresetScope('<script>')).toBe('data-importer');
    expect(runtime.sanitizeFilterPresetScope(undefined)).toBe('data-importer');
  });
});

describe('SqliteFilterPresetsStore', () => {
  it('ghi rồi đọc lại entry của tài khoản; tài khoản khác không thấy', async () => {
    const store = new SqliteFilterPresetsStore(createDbFile());
    const entry = {
      presets: [
        {
          id: 'p1',
          scope: 'data-importer',
          name: 'T1',
          filters: VALID_FILTERS,
          createdAt: '2026-11-26T01:00:00.000Z',
          updatedAt: '2026-11-26T01:00:00.000Z',
        },
      ],
      updatedAt: '2026-11-26T01:00:00.000Z',
    };

    await store.writeUserEntry('admin', entry, 'admin');

    const read = await store.readUserEntry('admin');
    expect(read.presets).toHaveLength(1);
    expect(read.presets[0]).toMatchObject({ id: 'p1', name: 'T1' });
    await expect(store.readUserEntry('nhanvien')).resolves.toBeNull();
  });

  it('dữ liệu tồn tại qua lần khởi tạo store mới (bền sau restart)', async () => {
    const dbFile = createDbFile();
    const entry = {
      presets: [
        {
          id: 'p9',
          scope: 'report-viewer',
          name: 'Báo cáo',
          filters: { datePreset: '7d' },
          createdAt: '2026-11-26T02:00:00.000Z',
          updatedAt: '2026-11-26T02:00:00.000Z',
        },
      ],
      updatedAt: '2026-11-26T02:00:00.000Z',
    };

    await new SqliteFilterPresetsStore(dbFile).writeUserEntry('admin', entry, 'admin');
    const reopened = await new SqliteFilterPresetsStore(dbFile).readUserEntry('admin');

    expect(reopened.presets[0]).toMatchObject({ id: 'p9', scope: 'report-viewer' });
  });
});

describe('PostgresFilterPresetsStore', () => {
  it('dùng khóa theo tài khoản và câu upsert config_documents', async () => {
    const calls = [];
    const pool = {
      query: vi.fn(async (sql, params) => {
        calls.push([sql, params]);
        return { rows: [{ updated_at: new Date('2026-11-26T03:00:00.000Z') }], rowCount: 1 };
      }),
    };
    const store = new PostgresFilterPresetsStore(pool);

    await store.readUserEntry('admin');
    expect(calls[0][0]).toMatch(/^SELECT document FROM config_documents WHERE config_key = \$1$/);
    expect(calls[0][1]).toEqual([filterPresetsConfigKey('admin')]);

    await store.writeUserEntry('admin', { presets: [], updatedAt: null }, 'admin');
    const [sql, params] = calls[1];
    expect(sql).toContain('INSERT INTO config_documents');
    expect(sql).toContain('ON CONFLICT (config_key) DO UPDATE');
    expect(sql).not.toMatch(/CREATE|ALTER/i);
    expect(params[0]).toBe(filterPresetsConfigKey('admin'));
    expect(params[2]).toBe('admin');
  });
});

describe('createUnsupportedFilterPresetsStore', () => {
  it('báo 501 persistence_unsupported bằng tiếng Việt', async () => {
    const store = createUnsupportedFilterPresetsStore();
    await expect(store.readUserEntry('a')).rejects.toMatchObject({
      status: 501,
      code: 'persistence_unsupported',
    });
    await expect(store.writeUserEntry('a', null, 'a')).rejects.toMatchObject({ status: 501 });
  });
});
