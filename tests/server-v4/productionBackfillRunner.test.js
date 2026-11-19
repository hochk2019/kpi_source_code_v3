import { describe, expect, it, beforeEach, vi } from 'vitest';
import Database from 'better-sqlite3';

import {
  createProductionBackfillRunner,
  createInMemoryBackfillLock,
  BackfillLockError,
  CheckpointBindingError,
  CHECKPOINT_TABLE,
} from '../../server-v4/src/migration/productionBackfillRunner.ts';
import {
  createDataMigrationManifest,
  createManifestDataset,
  createSourceSnapshot,
} from '../../server-v4/src/migration/dataMigrationManifest.ts';
import { createInMemoryAuditEvidenceStore } from '../../server-v4/src/cutover/cutoverControlPlane.ts';

// ---------------------------------------------------------------------------
// Fake PostgreSQL pool with keyed-upsert semantics + checkpoint table
// ---------------------------------------------------------------------------

/**
 * Models a destination PG with keyed upsert support so idempotency is exercised
 * for real. `failInsertsFor` forces INSERT failures for a destination table to
 * drive retry-exhaustion → blocked.
 */
function createFakePgPool(opts = {}) {
  const failInsertsFor = opts.failInsertsFor ?? null;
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
      // checkpoint upsert: (plan_id, snapshot_id, dest_schema_version, last)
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
      if (failInsertsFor && tableName === failInsertsFor) {
        throw new Error(`forced insert failure for ${tableName}`);
      }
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
    _client: client,
  };
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function createSourceSqlite(rows = defaultRows()) {
  const db = new Database(':memory:');
  db.exec('CREATE TABLE agents (id INTEGER PRIMARY KEY, name TEXT, score INTEGER)');
  const insert = db.prepare('INSERT INTO agents (id, name, score) VALUES (?, ?, ?)');
  for (const r of rows) insert.run(r.id, r.name, r.score);
  return db;
}

function defaultRows() {
  return [
    { id: 1, name: 'alpha', score: 10 },
    { id: 2, name: 'bravo', score: 20 },
    { id: 3, name: 'charlie', score: 30 },
  ];
}

function buildManifest(overrides = {}) {
  const snapshot = createSourceSnapshot({
    mode: 'read-only-copy',
    snapshotAt: '2026-01-02T00:00:00.000Z',
    resourceId: 'sqlite/agents-snapshot',
    rawSourceLocation: 'file:///data/storage.sqlite#snap-1',
  });
  const dataset = createManifestDataset({
    sourceTable: 'agents',
    destinationTable: 'agents',
    inScope: true,
    keys: ['id'],
    businessFields: ['name', 'score'],
    mapping: [
      { sourceField: 'id', destinationField: 'id' },
      { sourceField: 'name', destinationField: 'name' },
      { sourceField: 'score', destinationField: 'score' },
    ],
    transformation: { transformationId: 'identity', version: '1' },
    expectedSourceCount: overrides.expectedSourceCount ?? 3,
    ownership: { owner: 'team-kpi' },
    classification: 'internal',
  });
  return createDataMigrationManifest({
    manifestVersion: '1',
    planId: 'plan-1',
    snapshotVersion: 'snap-v1',
    sourceSchemaVersion: 1,
    destinationSchemaVersion: 2,
    snapshot,
    datasets: [dataset],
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
// Tests
// ---------------------------------------------------------------------------

describe('productionBackfillRunner', () => {
  let sqliteDb;

  beforeEach(() => {
    sqliteDb = createSourceSqlite();
  });

  it('backfills only allowlisted datasets via mapping (no drop/recreate)', async () => {
    const pgPool = createFakePgPool();
    const store = createInMemoryAuditEvidenceStore();
    const runner = createProductionBackfillRunner({ sqliteDb, pgPool, evidenceStore: store });

    const report = await runner.run({ ...RUN, manifest: buildManifest() });

    expect(report.status).toBe('success');
    expect(report.health).toBe('ready');
    expect(report.datasets).toHaveLength(1);
    expect(report.datasets[0].sourceCount).toBe(3);
    expect(report.datasets[0].destinationCount).toBe(3);
    expect(report.datasets[0].verified).toBe(true);

    // No destructive DDL was issued against the destination.
    const ddl = pgPool._queryLog.map((q) => q.sql).join('\n');
    expect(ddl).not.toMatch(/DROP TABLE/i);

    // Evidence counters were emitted.
    const entries = store.list({ planId: 'plan-1', targetEnvironmentId: 'env-prod' });
    expect(entries.length).toBeGreaterThan(0);
    expect(entries[0].kind).toBe('backfill');
    expect(entries[0].payload.details.sourceCount).toBe(3);
  });

  it('is idempotent: re-running does not duplicate destination rows', async () => {
    const pgPool = createFakePgPool();
    const runner = createProductionBackfillRunner({ sqliteDb, pgPool });

    await runner.run({ ...RUN, manifest: buildManifest() });
    const firstCount = pgPool._tables.get('agents').size;

    // Fresh checkpoint was cleared on success; a second full run re-upserts.
    const runner2 = createProductionBackfillRunner({ sqliteDb, pgPool });
    const report2 = await runner2.run({ ...RUN, manifest: buildManifest() });

    expect(report2.status).toBe('success');
    expect(pgPool._tables.get('agents').size).toBe(firstCount);
    expect(pgPool._tables.get('agents').size).toBe(3);
  });

  it('rejects a concurrent backfill for the same plan/snapshot (lock)', async () => {
    const pgPool = createFakePgPool();
    const lock = createInMemoryBackfillLock();
    const key = 'plan-1::' + buildManifest().snapshot.snapshotId + '::2';
    expect(lock.tryAcquire(key)).toBe(true); // simulate an in-flight run

    const runner = createProductionBackfillRunner({ sqliteDb, pgPool, lock });
    await expect(runner.run({ ...RUN, manifest: buildManifest() })).rejects.toBeInstanceOf(
      BackfillLockError,
    );
  });

  it('blocks on retry exhaustion and preserves failure evidence (no rollback)', async () => {
    const pgPool = createFakePgPool({ failInsertsFor: 'agents' });
    const store = createInMemoryAuditEvidenceStore();
    const runner = createProductionBackfillRunner({ sqliteDb, pgPool, evidenceStore: store });

    const report = await runner.run({
      ...RUN,
      manifest: buildManifest(),
      maxRetriesPerBatch: 1,
    });

    expect(report.status).toBe('blocked');
    expect(report.health).toBe('blocked');
    expect(report.blockedDataset).toBe('agents');
    expect(report.blockedReason).toMatch(/exhausted/);
    expect(report.datasets[0].verified).toBe(false);
    // Bounded retry: with maxRetriesPerBatch=1 the batch attempts twice
    // (initial + 1 retry) then gives up — retries counter reflects both
    // failed attempts and never loops forever.
    expect(report.datasets[0].batches[0].retries).toBe(2);

    // No destructive DDL despite failure.
    const ddl = pgPool._queryLog.map((q) => q.sql).join('\n');
    expect(ddl).not.toMatch(/DROP TABLE/i);

    // Blocked evidence preserved.
    const entries = store.list({ planId: 'plan-1', targetEnvironmentId: 'env-prod' });
    expect(entries.some((e) => e.status === 'blocked')).toBe(true);
  });

  it('refuses a fresh run over an existing checkpoint binding (fail-closed)', async () => {
    const pgPool = createFakePgPool();
    // Seed a checkpoint for the same binding.
    const snapshotId = buildManifest().snapshot.snapshotId;
    pgPool._checkpoints.set(`plan-1::${snapshotId}::2`, {
      plan_id: 'plan-1',
      snapshot_id: snapshotId,
      destination_schema_version: 2,
      last_completed_dataset: 'agents',
    });

    const runner = createProductionBackfillRunner({ sqliteDb, pgPool });
    await expect(runner.run({ ...RUN, manifest: buildManifest() })).rejects.toBeInstanceOf(
      CheckpointBindingError,
    );
  });

  it('refuses resume when no checkpoint binding exists (fail-closed)', async () => {
    const pgPool = createFakePgPool();
    const runner = createProductionBackfillRunner({ sqliteDb, pgPool });
    await expect(
      runner.run({ ...RUN, manifest: buildManifest(), resume: true }),
    ).rejects.toBeInstanceOf(CheckpointBindingError);
  });

  it('resumes from a bound checkpoint, skipping the completed dataset', async () => {
    const pgPool = createFakePgPool();
    const snapshotId = buildManifest().snapshot.snapshotId;
    // Checkpoint says the single dataset already completed → nothing left to do.
    pgPool._checkpoints.set(`plan-1::${snapshotId}::2`, {
      plan_id: 'plan-1',
      snapshot_id: snapshotId,
      destination_schema_version: 2,
      last_completed_dataset: 'agents',
    });

    const runner = createProductionBackfillRunner({ sqliteDb, pgPool });
    const report = await runner.run({ ...RUN, manifest: buildManifest(), resume: true });

    expect(report.status).toBe('success');
    // Skipped: destination stays empty because the completed dataset was skipped.
    expect(pgPool._tables.has('agents')).toBe(false);
  });

  it('blocks when source count does not match expected manifest count', async () => {
    const pgPool = createFakePgPool();
    // Manifest expects 5 but source has 3.
    const report = await createProductionBackfillRunner({ sqliteDb, pgPool }).run({
      ...RUN,
      manifest: buildManifest({ expectedSourceCount: 5 }),
    });

    expect(report.status).toBe('blocked');
    expect(report.datasets[0].verified).toBe(false);
    expect(report.blockedReason).toMatch(/did not reconcile/);
  });

  it('records deterministic idempotent batch ids with counters', async () => {
    const pgPool = createFakePgPool();
    const report = await createProductionBackfillRunner({ sqliteDb, pgPool }).run({
      ...RUN,
      manifest: buildManifest(),
      batchSize: 2,
    });

    expect(report.datasets[0].batches).toHaveLength(2);
    for (const batch of report.datasets[0].batches) {
      expect(batch.batchId).toMatch(/^agents:/);
      expect(batch.correlationId).toBe('corr-1');
      expect(batch.failureCount).toBe(0);
    }
    expect(report.datasets[0].successCount).toBe(3);
  });
});
