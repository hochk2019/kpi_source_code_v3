import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';

import { buildDefaultSlipCatalog, normalizeSlipCatalog } from '../../packages/domain/src/slipCatalog.js';
import { migration031 } from '../../server-v4/src/migration/files/031_slip_catalog_versions.ts';
import { createMigrationEngine, createSqliteMigrationAdapter } from '../../server-v4/src/migration/migrationEngine.ts';
import { PostgresKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/postgresKpiAdjustmentsStore.ts';
import { SqliteKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/sqliteKpiAdjustmentsStore.ts';

function createPgPoolStub() {
  const configDocs = new Map();
  const versions = [];
  const query = vi.fn(async (sql, params = []) => {
    const text = String(sql);
    if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') {
      return { rows: [], rowCount: 0 };
    }
    if (text.includes('CREATE TABLE') || text.includes('CREATE INDEX') || text.includes('ALTER TABLE')) {
      return { rows: [], rowCount: 0 };
    }
    if (text.includes('FROM config_documents') && text.includes('SELECT')) {
      const doc = configDocs.get(params[0]);
      return { rows: doc ? [{ document: doc }] : [], rowCount: doc ? 1 : 0 };
    }
    if (text.includes('INSERT INTO config_documents')) {
      const parsed = typeof params[1] === 'string' ? JSON.parse(params[1]) : params[1];
      configDocs.set(params[0], parsed);
      return { rows: [], rowCount: 1 };
    }
    if (text.includes('INSERT INTO kpi_slip_catalog_versions')) {
      versions.push({
        version: params[0],
        saved_at: params[1],
        saved_by: params[2],
        note: params[3],
        changes: typeof params[4] === 'string' ? JSON.parse(params[4]) : params[4],
        snapshot: typeof params[5] === 'string' ? JSON.parse(params[5]) : params[5],
      });
      return { rows: [], rowCount: 1 };
    }
    if (text.includes('FROM kpi_slip_catalog_versions ORDER BY')) {
      return {
        rows: versions
          .slice()
          .sort((a, b) => b.version - a.version)
          .map((v) => ({
            version: v.version,
            saved_at: v.saved_at,
            saved_by: v.saved_by,
            note: v.note,
            changes: v.changes,
          })),
        rowCount: versions.length,
      };
    }
    if (text.includes('snapshot FROM kpi_slip_catalog_versions')) {
      const found = versions.find((v) => v.version === params[0]);
      return { rows: found ? [{ snapshot: found.snapshot }] : [], rowCount: found ? 1 : 0 };
    }
    if (text.includes('FROM kpi_slip_catalog_versions WHERE version')) {
      const found = versions.find((v) => v.version === params[0]);
      return {
        rows: found
          ? [{ version: found.version, saved_at: found.saved_at, saved_by: found.saved_by, note: found.note, changes: found.changes }]
          : [],
        rowCount: found ? 1 : 0,
      };
    }
    if (text.includes('FROM kpi_adjustments')) {
      return { rows: [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  });
  return { query };
}

describe('S28 migration 031 slip catalog versions', () => {
  it('chạy migration 031 hai lần trên SQLite adapter không lỗi', async () => {
    const db = new Database(':memory:');
    const adapter = createSqliteMigrationAdapter(db);
    const engine = createMigrationEngine(adapter, [migration031]);
    const first = await engine.applyPending();
    expect(first.map((m) => m.version)).toEqual([31]);
    const second = await engine.applyPending();
    expect(second).toEqual([]);
    db.close();
  });

  it('SQLite store ghi/đọc phiên bản danh mục khứ hồi', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat031-'));
    try {
      const store = new SqliteKpiAdjustmentsStore(path.join(dir, 'adj.sqlite'));
      const catalog = normalizeSlipCatalog({
        ...buildDefaultSlipCatalog({}),
        version: 1,
        savedAt: '2026-01-01T00:00:00.000Z',
        savedBy: 'Hệ thống',
      });
      await store.saveSlipCatalogDocument({
        catalog,
        version: 1,
        savedAt: '2026-01-01T00:00:00.000Z',
        savedBy: 'Hệ thống',
        note: 'Khởi tạo từ danh mục hiện có',
        changes: [],
      });
      const listed = await store.listSlipCatalogVersions();
      expect(listed[0]).toMatchObject({ version: 1, changeCount: 0 });
      const snap = await store.readSlipCatalogSnapshot(1);
      expect(snap?.version).toBe(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('Postgres store (pool giả) lưu và liệt kê phiên bản', async () => {
    const store = new PostgresKpiAdjustmentsStore(createPgPoolStub());
    const catalog = normalizeSlipCatalog({
      ...buildDefaultSlipCatalog({}),
      version: 1,
      savedAt: '2026-02-01T00:00:00.000Z',
      savedBy: 'Hệ thống',
    });
    await store.saveSlipCatalogDocument({
      catalog,
      version: 1,
      savedAt: '2026-02-01T00:00:00.000Z',
      savedBy: 'Hệ thống',
      note: 't',
      changes: [],
    });
    const listed = await store.listSlipCatalogVersions();
    expect(listed).toHaveLength(1);
    const snap = await store.readSlipCatalogSnapshot(1);
    expect(snap?.version).toBe(1);
  });
});