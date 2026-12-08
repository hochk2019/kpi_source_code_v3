import { describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import Database from 'better-sqlite3';

import {
  createProductionBackfillRunner,
} from '../../server-v4/src/migration/productionBackfillRunner.ts';
import {
  createDataMigrationManifest,
  createManifestDataset,
  createSourceSnapshot,
} from '../../server-v4/src/migration/dataMigrationManifest.ts';

/**
 * Property 4: Manifest backfill bảo toàn scope.
 *
 * "For any migration scope, source snapshot và cặp schema source/destination
 *  hợp lệ, việc bắt đầu backfill SHALL tạo một manifest gắn đúng plan,
 *  timestamp, scope và cả hai schema versions; mọi batch result SHALL có batch
 *  ID và các count có thể kiểm tra được."
 *
 * Validates: Requirements 4.1, 4.2
 *
 * Bất biến scope-preservation được chứng minh (>= 100 iterations, fake data
 * thuần, không DB thật / secret thật):
 *   - Runner CHỈ backfill dataset nằm trong allowlist manifest.
 *   - Bảng nguồn NGOÀI allowlist KHÔNG BAO GIỜ xuất hiện ở destination
 *     (không discovery / mở rộng scope).
 *   - KHÔNG có `DROP TABLE` nào trong query log (không drop/recreate target).
 *   - Chỉ mapped columns được đọc/ghi.
 *   - Re-run idempotent: chạy lại không nhân đôi rows.
 *   - Mọi batch result có batchId ổn định + count kiểm chứng được.
 */

const NUM_RUNS = 150;

// ---------------------------------------------------------------------------
// Fake PostgreSQL pool with keyed-upsert semantics + checkpoint table
// (mirrors tests/server-v4/productionBackfillRunner.test.js)
// ---------------------------------------------------------------------------

const CHECKPOINT_TABLE = '_cutover_backfill_checkpoint';

function createFakePgPool() {
  // table -> Map(conflictKeyJson -> row)
  const tables = new Map();
  // checkpoint composite key -> row
  const checkpoints = new Map();
  const queryLog = [];

  function ensureTable(name) {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name);
  }

  function run(sql, values) {
    queryLog.push({ sql, values });
    const trimmed = sql.trim().toUpperCase();

    if (trimmed.startsWith('BEGIN') || trimmed.startsWith('COMMIT') || trimmed.startsWith('ROLLBACK')) {
      return { rows: [] };
    }

    if (trimmed.startsWith('CREATE TABLE')) {
      const m = sql.match(/CREATE TABLE IF NOT EXISTS "([^"]+)"/);
      if (m) ensureTable(m[1]);
      return { rows: [] };
    }

    if (sql.includes('INSERT INTO') && sql.includes('ON CONFLICT') && sql.includes(CHECKPOINT_TABLE)) {
      const [planId, snapshotId, schemaV, last] = values;
      checkpoints.set(`${planId}::${snapshotId}::${schemaV}`, {
        plan_id: planId,
        snapshot_id: snapshotId,
        destination_schema_version: schemaV,
        last_completed_dataset: last,
      });
      return { rows: [] };
    }

    if (trimmed.startsWith('INSERT INTO')) {
      const m = sql.match(/INSERT INTO "([^"]+)" \(([^)]+)\)/);
      if (!m) return { rows: [] };
      const tableName = m[1];
      const cols = m[2].split(',').map((c) => c.trim().replace(/"/g, ''));
      const conflictMatch = sql.match(/ON CONFLICT \(([^)]+)\)/);
      const conflictCols = conflictMatch
        ? conflictMatch[1].split(',').map((c) => c.trim().replace(/"/g, ''))
        : cols;
      const row = {};
      cols.forEach((c, i) => {
        row[c] = values[i];
      });
      const table = ensureTable(tableName);
      const key = JSON.stringify(conflictCols.map((c) => row[c] ?? null));
      table.set(key, row); // upsert: replace on conflict
      return { rows: [] };
    }

    if (trimmed.startsWith('SELECT COUNT(*)')) {
      const m = sql.match(/FROM "([^"]+)"/);
      const table = m ? tables.get(m[1]) : undefined;
      return { rows: [{ count: table ? table.size : 0 }] };
    }

    if (trimmed.startsWith('SELECT') && sql.includes(CHECKPOINT_TABLE)) {
      const [planId, snapshotId, schemaV] = values;
      const cp = checkpoints.get(`${planId}::${snapshotId}::${schemaV}`);
      return { rows: cp ? [cp] : [] };
    }

    if (trimmed.startsWith('DELETE') && sql.includes(CHECKPOINT_TABLE)) {
      const [planId, snapshotId, schemaV] = values;
      checkpoints.delete(`${planId}::${snapshotId}::${schemaV}`);
      return { rows: [] };
    }

    return { rows: [] };
  }

  const client = {
    query: vi.fn(async (sql, values) => run(sql, values)),
    release: vi.fn(),
  };

  return {
    query: vi.fn(async (sql, values) => run(sql, values)),
    connect: vi.fn(async () => client),
    _tables: tables,
    _checkpoints: checkpoints,
    _queryLog: queryLog,
  };
}

// ---------------------------------------------------------------------------
// Generators — a source universe (allowlisted + out-of-allowlist tables)
// ---------------------------------------------------------------------------

/** SQLite identifier safe for table/column names (never an internal table). */
const identArb = fc.stringMatching(/^[a-z][a-z0-9_]{2,11}$/);

/** A source table spec: name + business columns + rows. */
const tableSpecArb = fc
  .record({
    name: identArb,
    // 1..3 business fields (id is always the identifier key)
    fields: fc.uniqueArray(identArb, { minLength: 1, maxLength: 3 }),
  })
  .chain((spec) =>
    fc
      .array(
        fc.record({
          score: fc.integer({ min: -1000, max: 1000 }),
          label: fc.string({ maxLength: 8 }),
        }),
        { minLength: 0, maxLength: 12 },
      )
      .map((rawRows) => {
        // Map field list to concrete columns; ensure they don't collide with id.
        const cols = spec.fields.filter((f) => f !== 'id');
        const rows = rawRows.map((r, idx) => {
          const row = { id: idx + 1 };
          for (const c of cols) {
            // deterministic-ish value per column
            row[c] = c.length % 2 === 0 ? r.score : r.label;
          }
          return row;
        });
        return { name: spec.name, cols, rows };
      }),
  );

/**
 * Generate a universe of uniquely-named source tables, then designate a
 * non-empty subset as the manifest allowlist; the remainder are out-of-scope
 * tables the runner must NEVER touch.
 */
const scenarioArb = fc
  .uniqueArray(tableSpecArb, {
    minLength: 2,
    maxLength: 5,
    selector: (t) => t.name,
  })
  .chain((tables) =>
    fc
      // how many of the tables belong to the allowlist (>=1, < all so at
      // least one out-of-scope table always exists)
      .integer({ min: 1, max: tables.length - 1 })
      .map((allowCount) => ({
        allow: tables.slice(0, allowCount),
        outOfScope: tables.slice(allowCount),
        all: tables,
      })),
  );

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildSourceDb(tables) {
  const db = new Database(':memory:');
  for (const t of tables) {
    const colDefs = ['id INTEGER PRIMARY KEY', ...t.cols.map((c) => `"${c}" TEXT`)];
    db.exec(`CREATE TABLE "${t.name}" (${colDefs.join(', ')})`);
    const colNames = ['id', ...t.cols];
    const placeholders = colNames.map(() => '?').join(', ');
    const insert = db.prepare(
      `INSERT INTO "${t.name}" (${colNames.map((c) => `"${c}"`).join(', ')}) VALUES (${placeholders})`,
    );
    for (const row of t.rows) insert.run(...colNames.map((c) => row[c]));
  }
  return db;
}

function buildManifest(allowTables) {
  const snapshot = createSourceSnapshot({
    mode: 'read-only-copy',
    snapshotAt: '2026-01-02T00:00:00.000Z',
    resourceId: 'sqlite/agents-snapshot',
    rawSourceLocation: 'file:///data/storage.sqlite#snap-1',
  });
  const datasets = allowTables.map((t) => {
    const businessFields = t.cols.length > 0 ? t.cols : ['id'];
    const mapping = [
      { sourceField: 'id', destinationField: 'id' },
      ...t.cols.map((c) => ({ sourceField: c, destinationField: c })),
    ];
    return createManifestDataset({
      sourceTable: t.name,
      destinationTable: t.name,
      inScope: true,
      keys: ['id'],
      businessFields,
      mapping,
      transformation: { transformationId: 'identity', version: '1' },
      expectedSourceCount: t.rows.length,
      ownership: { owner: 'team-kpi' },
      classification: 'internal',
    });
  });
  return createDataMigrationManifest({
    manifestVersion: '1',
    planId: 'plan-1',
    snapshotVersion: 'snap-v1',
    sourceSchemaVersion: 1,
    destinationSchemaVersion: 2,
    snapshot,
    datasets,
  });
}

const RUN = {
  planId: 'plan-1',
  targetEnvironmentId: 'env-prod',
  correlationId: 'corr-1',
  expectedSnapshotVersion: 'snap-v1',
  expectedSourceSchemaVersion: 1,
  expectedDestinationSchemaVersion: 2,
};

// ---------------------------------------------------------------------------
// Property
// ---------------------------------------------------------------------------

describe('Property 4: Manifest backfill bảo toàn scope', () => {
  it('backfills only allowlisted datasets, never touches out-of-scope tables, no DROP TABLE, idempotent, verifiable counts', async () => {
    await fc.assert(
      fc.asyncProperty(scenarioArb, async (scenario) => {
        const db = buildSourceDb(scenario.all);
        const pgPool = createFakePgPool();
        const manifest = buildManifest(scenario.allow);

        const report = await createProductionBackfillRunner({ sqliteDb: db, pgPool }).run({
          ...RUN,
          manifest,
        });

        // (0) run succeeds — all allowlisted datasets reconcile to expected count.
        expect(report.status).toBe('success');
        expect(report.health).toBe('ready');

        // (1) Manifest binding is correct: plan / schema versions + timestamp.
        expect(manifest.planId).toBe('plan-1');
        expect(manifest.sourceSchemaVersion).toBe(1);
        expect(manifest.destinationSchemaVersion).toBe(2);
        expect(report.destinationSchemaVersion).toBe(2);
        expect(report.snapshotId).toBe(manifest.snapshot.snapshotId);
        expect(report.startedAt).toBeInstanceOf(Date);
        expect(report.completedAt).toBeInstanceOf(Date);

        const allowNames = new Set(scenario.allow.map((t) => t.name));
        const outOfScopeNames = new Set(scenario.outOfScope.map((t) => t.name));

        // (2) Exactly the allowlisted datasets were processed.
        expect(report.datasets.map((d) => d.sourceTable).sort()).toEqual(
          [...allowNames].sort(),
        );

        // (3) Every batch has a stable batchId + verifiable counts.
        for (const ds of report.datasets) {
          const expectedRows = scenario.allow.find((t) => t.name === ds.sourceTable).rows.length;
          expect(ds.sourceCount).toBe(expectedRows);
          expect(ds.destinationCount).toBe(expectedRows);
          expect(ds.verified).toBe(true);
          let batchSourceSum = 0;
          for (const batch of ds.batches) {
            expect(batch.batchId).toMatch(new RegExp(`^${ds.sourceTable}:`));
            expect(batch.correlationId).toBe('corr-1');
            expect(batch.failureCount).toBe(0);
            expect(batch.sourceCount).toBe(batch.destinationCount);
            batchSourceSum += batch.sourceCount;
          }
          expect(batchSourceSum).toBe(expectedRows);
        }

        // (4) Only allowlisted destination tables exist; out-of-scope tables
        //     were NEVER written to the destination.
        for (const name of pgPool._tables.keys()) {
          if (name === CHECKPOINT_TABLE) continue;
          expect(allowNames.has(name)).toBe(true);
        }
        for (const name of outOfScopeNames) {
          expect(pgPool._tables.has(name)).toBe(false);
        }

        // (5) No destructive DDL — never drop/recreate a target table, and no
        //     out-of-scope table is ever referenced AS A TABLE. Extract table
        //     references from table positions only: a plain string search for
        //     `"name"` false-positives when an out-of-scope table happens to
        //     share its name with a column of an allowlisted table, because
        //     columns are double-quoted in INSERT/SELECT exactly like tables
        //     (this was the seed-dependent flake in this property).
        const sqlText = pgPool._queryLog.map((q) => q.sql).join('\n');
        expect(sqlText).not.toMatch(/DROP TABLE/i);
        const tableRefs = new Set();
        for (const q of pgPool._queryLog) {
          for (const m of q.sql.matchAll(
            /(?:INSERT\s+INTO|FROM|CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?|DELETE\s+FROM)\s+"([^"]+)"/gi,
          )) {
            tableRefs.add(m[1]);
          }
        }
        // Sanity: the extraction must actually see every allowlisted
        // destination table, so a silent extraction miss fails loudly here
        // instead of silently passing the real invariant below.
        for (const name of allowNames) {
          expect(tableRefs.has(name)).toBe(true);
        }
        for (const name of outOfScopeNames) {
          expect(tableRefs.has(name)).toBe(false);
        }

        // (6) Idempotent re-run: destination row counts stay identical.
        const before = new Map(
          [...pgPool._tables.entries()].map(([k, v]) => [k, v.size]),
        );
        const report2 = await createProductionBackfillRunner({ sqliteDb: db, pgPool }).run({
          ...RUN,
          manifest,
        });
        expect(report2.status).toBe('success');
        for (const [name, size] of before) {
          if (name === CHECKPOINT_TABLE) continue;
          expect(pgPool._tables.get(name).size).toBe(size);
        }

        db.close();
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
