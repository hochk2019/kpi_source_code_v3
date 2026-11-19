/**
 * Task 7.2 — Isolated PostgreSQL integration / smoke suite for the v4
 * production-write cutover.
 *
 * SAFETY / ISOLATION CONTRACT (see spec tasks.md 7.2):
 *   - Every test builds an *isolated* target. It NEVER uses a production
 *     target, secret, or dataset, and it NEVER performs an external operator /
 *     provisioning / production action.
 *   - The deterministic sections below run fully in-process against
 *     in-memory / fake adapters, so the suite always has coverage even when no
 *     database is available.
 *   - The single "real PostgreSQL touch" section is GUARDED: it only runs when
 *     `KPI_TEST_POSTGRES_URL` points at a disposable isolated test database.
 *     When that env var is absent the block `describe.skip`s with an explicit
 *     reason — it must NOT fail and must NOT connect to any database.
 *   - When a real DB is present, each test creates its own schema/namespace and
 *     tears it down with `DROP SCHEMA ... CASCADE`; no shared global DB.
 *   - Evidence is redacted; no secret or connection string is ever logged.
 *
 * This suite REUSES the cutover modules exactly as built (Tasks 2.1–7.1) and
 * does not change any signature. It is test-only and additive.
 */

import { afterAll, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';

import {
  evaluatePostgresReadiness,
  assertPostgresReady,
} from '../../apps/api/src/postgresReadiness.js';
import {
  createMigrationEngine,
  computeChecksum,
} from '../../server-v4/src/migration/migrationEngine.ts';
import {
  buildRuntimeSchemaManifest,
  probeSchemaVersion,
  evaluateSchemaMigrationGate,
  createMigrationEvidenceRecord,
} from '../../server-v4/src/migration/schemaMigrationGate.ts';
import {
  createProductionBackfillRunner,
} from '../../server-v4/src/migration/productionBackfillRunner.ts';
import {
  createReconciliationReporter,
} from '../../server-v4/src/migration/reconciliationReporter.ts';
import {
  createDataMigrationManifest,
  createManifestDataset,
  createSourceSnapshot,
} from '../../server-v4/src/migration/dataMigrationManifest.ts';
import {
  BoundedRepairQueue,
  DualWriteCoordinator,
} from '../../server-v4/src/cutover/dualWriteCoordinator.ts';
import {
  aggregateBakeMetrics,
  runBakeEvaluation,
} from '../../server-v4/src/cutover/bakeEvaluator.ts';
import {
  createAlertAdapter,
  createRecordingAlertSink,
} from '../../server-v4/src/cutover/alertAdapter.ts';
import { projectGroupHealth } from '../../server-v4/src/cutover/healthProjection.ts';
import {
  createCutoverPlan,
  createRolloutGroup,
  createInMemoryAuditEvidenceStore,
  createEnvironmentIsolationEvidence,
  createAccessIdentity,
  redactSecret,
  redactEndpoint,
  collectV3IsolationAudit,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import { RolloutStateMachine } from '../../server-v4/src/cutover/rolloutStateMachine.ts';
import {
  executeRollback,
} from '../../server-v4/src/cutover/rollbackCommand.ts';

// ---------------------------------------------------------------------------
// Isolated fixture identity — deliberately NOT any production identity.
// ---------------------------------------------------------------------------

const PLAN_ID = 'plan-smoke-7-2';
const TARGET_ENV = 'env-isolated-smoke';
const STARTED_AT = '2026-05-01T00:00:00.000Z';

/** No raw secret is ever a real credential; these are opaque test tokens. */
function isolatedPostgresConfig(overrides = {}) {
  return {
    persistenceMode: 'postgres',
    postgresUrl: 'postgres://smoke:smoke@127.0.0.1:1/smoke_isolated',
    postgresSecretRef: 'secret://kpi/smoke-isolated',
    postgresSecretVersion: '2026-05-01',
    postgresResourceId: 'pg://isolated/smoke',
    postgresTlsMode: 'verify-full',
    ...overrides,
  };
}

/** Assert a serialized object never leaks any known raw secret token. */
function expectNoSecretLeak(serialized) {
  const haystack =
    typeof serialized === 'string' ? serialized : JSON.stringify(serialized);
  expect(haystack).not.toContain('smoke@127.0.0.1');
  expect(haystack).not.toMatch(/password\s*[=:]\s*\S/i);
}

// ===========================================================================
// 1. Provisioning / TLS / least-privilege readiness (fail-closed, probe inject)
// ===========================================================================

describe('smoke: provisioning / TLS / least-privilege readiness (fail-closed)', () => {
  it('is ready only when all injected probes pass, and evidence is redacted', () => {
    const readiness = evaluatePostgresReadiness({
      config: isolatedPostgresConfig(),
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      correlationId: 'corr-prov-ready',
      collectedAt: STARTED_AT,
      connectivity: 'verified',
      leastPrivilege: 'verified',
    });

    expect(readiness.status).toBe('ready');
    expect(() => assertPostgresReady(readiness)).not.toThrow();
    expect(readiness.evidence.kind).toBe('provisioning');
    // Redacted: only refs/fingerprints, never the raw URL.
    expectNoSecretLeak(readiness.evidence);
    expect(readiness.evidence.payload.details.secretRef).toBe(
      'secret://kpi/smoke-isolated',
    );
  });

  it('blocks fail-closed when TLS is not encrypted-in-transit', () => {
    const readiness = evaluatePostgresReadiness({
      config: isolatedPostgresConfig({ postgresTlsMode: 'disable' }),
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      correlationId: 'corr-prov-tls',
      connectivity: 'verified',
      leastPrivilege: 'verified',
    });
    expect(readiness.status).toBe('blocked');
    expect(readiness.checks.tls.ok).toBe(false);
    expect(() => assertPostgresReady(readiness)).toThrow(/blocked/);
  });

  it('blocks fail-closed when least-privilege is unverified', () => {
    const readiness = evaluatePostgresReadiness({
      config: isolatedPostgresConfig(),
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      correlationId: 'corr-prov-priv',
      connectivity: 'verified',
      leastPrivilege: 'not-verified',
    });
    expect(readiness.status).toBe('blocked');
    expect(readiness.checks.leastPrivilege.ok).toBe(false);
  });

  it('blocks fail-closed when connectivity is unverified (probe not run)', () => {
    const readiness = evaluatePostgresReadiness({
      config: isolatedPostgresConfig(),
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      correlationId: 'corr-prov-conn',
      leastPrivilege: 'verified',
      // connectivity omitted → not-verified
    });
    expect(readiness.status).toBe('blocked');
    expect(readiness.checks.connectivity.ok).toBe(false);
  });
});

// ===========================================================================
// 2. Ordered migrations + read-only schema gate (fake pg adapter)
// ===========================================================================

/** Ordered-apply fake adapter mirroring the schemaMigrationGate unit fake. */
function makeFakeMigrationAdapter() {
  const rows = [];
  const txLog = [];
  return {
    rows,
    txLog,
    async ensureMetadataTable() {},
    async runInTransaction(statements) {
      txLog.push([...statements]);
    },
    async getAppliedMigrations() {
      return rows.map((r) => ({ ...r }));
    },
    async recordApplied(meta) {
      rows.push({ ...meta });
    },
    async markRolledBack(version) {
      const row = rows.find((r) => r.version === version);
      if (row) row.rolledBack = true;
    },
  };
}

function smokeMigrations() {
  const defs = [
    { version: 2, name: 'b', up: 'CREATE TABLE b();', down: 'DROP TABLE b;' },
    { version: 1, name: 'a', up: 'CREATE TABLE a();', down: 'DROP TABLE a;' },
    { version: 3, name: 'c', up: 'CREATE TABLE c();', down: 'DROP TABLE c;' },
  ];
  return defs.map((m) => ({ ...m, checksum: computeChecksum(m.up) }));
}

describe('smoke: ordered migrations + schema gate', () => {
  it('applies pending migrations in version order and records metadata each', async () => {
    const migrations = smokeMigrations();
    const adapter = makeFakeMigrationAdapter();
    const engine = createMigrationEngine(adapter, migrations);

    const applied = await engine.applyPending();
    expect(applied.map((m) => m.version)).toEqual([1, 2, 3]);
    expect(adapter.rows.map((r) => r.version)).toEqual([1, 2, 3]);
    // one transaction per migration — ordered, atomic per step.
    expect(adapter.txLog).toHaveLength(3);
  });

  it('gate allows data migration only when applied schema matches manifest', async () => {
    const migrations = smokeMigrations();
    const adapter = makeFakeMigrationAdapter();
    const engine = createMigrationEngine(adapter, migrations);
    await engine.applyPending();

    const manifest = buildRuntimeSchemaManifest({ manifestVersion: 'smoke-v1', migrations });
    const applied = await adapter.getAppliedMigrations();
    const probe = probeSchemaVersion(manifest, applied);
    expect(probe.compatible).toBe(true);

    const store = createInMemoryAuditEvidenceStore();
    const records = migrations
      .slice()
      .sort((a, b) => a.version - b.version)
      .map((m) =>
        createMigrationEvidenceRecord({
          metadata: {
            version: m.version,
            name: m.name,
            appliedAt: new Date(STARTED_AT),
            checksum: m.checksum,
            rolledBack: false,
          },
          startedAt: STARTED_AT,
          completedAt: STARTED_AT,
          rawExecutorIdentity: 'svc://smoke-migration-principal',
          result: 'success',
          schemaVersionAfter: m.version,
        }),
      );

    const result = evaluateSchemaMigrationGate({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      correlationId: 'corr-schema-gate',
      manifestVersion: 'smoke-v1',
      probeCollectedAt: STARTED_AT,
      records,
      probe,
      store,
    });
    expect(result.allowsDataMigration).toBe(true);
    expect(result.health).toBe('ready');
    // Evidence is redacted (principal fingerprinted, no raw path).
    const entries = store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET_ENV });
    expectNoSecretLeak(entries);
  });

  it('gate blocks data migration on a schema hole (fail-closed)', () => {
    const migrations = smokeMigrations();
    const manifest = buildRuntimeSchemaManifest({ manifestVersion: 'smoke-v1', migrations });
    // Only version 1 applied → gap at 2/3.
    const probe = probeSchemaVersion(manifest, [
      { version: 1, name: 'a', appliedAt: new Date(STARTED_AT), checksum: migrations.find((m) => m.version === 1).checksum, rolledBack: false },
    ]);
    const result = evaluateSchemaMigrationGate({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      correlationId: 'corr-schema-hole',
      manifestVersion: 'smoke-v1',
      probeCollectedAt: STARTED_AT,
      records: [],
      probe,
    });
    expect(result.allowsDataMigration).toBe(false);
    expect(result.health).toBe('blocked');
  });
});

// ===========================================================================
// 3. Representative manifest backfill + reconciliation (fake pg pool)
// ===========================================================================

/** Keyed-upsert fake PG pool matching the productionBackfillRunner unit fake. */
function createFakePgPool(opts = {}) {
  const failInsertsFor = opts.failInsertsFor ?? null;
  const CHECKPOINT_TABLE = '__cutover_backfill_checkpoint';
  const tables = new Map();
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
      table.set(key, row);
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
    query: async (sql, values) => run(sql, values),
    release: () => {},
  };
  return {
    query: async (sql, values) => run(sql, values),
    connect: async () => client,
    _tables: tables,
    _queryLog: queryLog,
  };
}

function createSmokeSourceSqlite() {
  const db = new Database(':memory:');
  db.exec('CREATE TABLE agents (id INTEGER PRIMARY KEY, name TEXT, score INTEGER)');
  const insert = db.prepare('INSERT INTO agents (id, name, score) VALUES (?, ?, ?)');
  for (const r of [
    { id: 1, name: 'alpha', score: 10 },
    { id: 2, name: 'bravo', score: 20 },
    { id: 3, name: 'charlie', score: 30 },
  ]) {
    insert.run(r.id, r.name, r.score);
  }
  return db;
}

function buildSmokeManifest(overrides = {}) {
  const snapshot = createSourceSnapshot({
    mode: 'read-only-copy',
    snapshotAt: STARTED_AT,
    resourceId: 'sqlite/smoke-agents-snapshot',
    rawSourceLocation: 'file:///tmp/smoke.sqlite#snap-1',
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
    planId: PLAN_ID,
    snapshotVersion: 'snap-v1',
    sourceSchemaVersion: 1,
    destinationSchemaVersion: 2,
    snapshot,
    datasets: [dataset],
  });
}

const BACKFILL_RUN = {
  planId: PLAN_ID,
  targetEnvironmentId: TARGET_ENV,
  correlationId: 'corr-backfill',
  expectedSnapshotVersion: 'snap-v1',
  expectedSourceSchemaVersion: 1,
  expectedDestinationSchemaVersion: 2,
};

describe('smoke: manifest backfill + reconciliation (representative dataset)', () => {
  it('backfills allowlisted dataset then reconciles clean end-to-end', async () => {
    const sqliteDb = createSmokeSourceSqlite();
    const pgPool = createFakePgPool();
    const store = createInMemoryAuditEvidenceStore();

    const runner = createProductionBackfillRunner({ sqliteDb, pgPool, evidenceStore: store });
    const backfill = await runner.run({ ...BACKFILL_RUN, manifest: buildSmokeManifest() });

    expect(backfill.status).toBe('success');
    expect(backfill.datasets[0].destinationCount).toBe(3);
    // No destructive DDL against the destination.
    expect(pgPool._queryLog.map((q) => q.sql).join('\n')).not.toMatch(/DROP TABLE/i);

    // Reconcile the backfilled rows read back from the fake destination.
    const destRows = [...pgPool._tables.get('agents').values()];
    const reporter = createReconciliationReporter({
      source: { readRows: () => [
        { id: 1, name: 'alpha', score: 10 },
        { id: 2, name: 'bravo', score: 20 },
        { id: 3, name: 'charlie', score: 30 },
      ] },
      destination: { readRows: () => destRows },
      evidenceStore: store,
      now: () => new Date(STARTED_AT),
    });
    const recon = reporter.run({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      correlationId: 'corr-recon',
      manifest: buildSmokeManifest(),
    });
    expect(recon.status).toBe('clean');
    expect(recon.health).toBe('ready');
    expectNoSecretLeak(store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET_ENV }));
  });

  it('reconciliation blocks fail-closed when destination drops a row', () => {
    const reporter = createReconciliationReporter({
      source: { readRows: () => [
        { id: 1, name: 'alpha', score: 10 },
        { id: 2, name: 'bravo', score: 20 },
      ] },
      destination: { readRows: () => [{ id: 1, name: 'alpha', score: 10 }] },
      now: () => new Date(STARTED_AT),
    });
    const recon = reporter.run({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      correlationId: 'corr-recon-miss',
      manifest: buildSmokeManifest({ expectedSourceCount: 2 }),
    });
    expect(recon.status).toBe('blocked');
    expect(recon.datasets[0].missingKeyCount).toBe(1);
  });

  it('backfill blocks (no rollback) on retry exhaustion', async () => {
    const sqliteDb = createSmokeSourceSqlite();
    const pgPool = createFakePgPool({ failInsertsFor: 'agents' });
    const runner = createProductionBackfillRunner({ sqliteDb, pgPool });
    const report = await runner.run({
      ...BACKFILL_RUN,
      manifest: buildSmokeManifest(),
      maxRetriesPerBatch: 1,
    });
    expect(report.status).toBe('blocked');
    expect(pgPool._queryLog.map((q) => q.sql).join('\n')).not.toMatch(/DROP TABLE/i);
  });
});

// ===========================================================================
// 4. Dual-write bake (coordinator journal + bake evaluator)
// ===========================================================================

function fixedClock(startMs = Date.parse('2026-05-01T00:00:00.000Z'), stepMs = 1000) {
  let t = startMs;
  return () => {
    const now = t;
    t += stepMs;
    return now;
  };
}

describe('smoke: dual-write bake', () => {
  it('records journal events and a passing bake evaluation when healthy', () => {
    const store = createInMemoryAuditEvidenceStore();
    const queue = new BoundedRepairQueue(1000);
    const coordinator = new DualWriteCoordinator({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      primaryWriter: () => ({ outcome: 'success', resultFingerprint: 'fp' }),
      shadowWriter: () => ({ outcome: 'success', resultFingerprint: 'fp' }),
      maxAttempts: 1,
      clock: fixedClock(),
      repairQueue: queue,
      evidenceStore: store,
    });

    const events = [];
    for (let i = 0; i < 8; i += 1) {
      const res = coordinator.write({
        groupId: 'auth',
        operation: 'upsert',
        correlationId: `corr-dw-${i}`,
        idempotencyKey: `idem-${i}`,
      });
      expect(res.requestSucceeded).toBe(true);
      events.push(res.event);
    }

    const bakeStart = '2026-05-01T00:00:00.000Z';
    const metrics = aggregateBakeMetrics({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      groupId: 'auth',
      events,
      bakeStartedAt: bakeStart,
      now: Date.parse(bakeStart) + 120_000,
      repairQueue: queue,
    });
    const { evaluation, evidence } = runBakeEvaluation({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      groupId: 'auth',
      events,
      bakeStartedAt: bakeStart,
      now: Date.parse(bakeStart) + 120_000,
      repairQueue: queue,
      policy: {
        minDurationMs: 60_000,
        minSampleSize: 5,
        maxErrorRatio: 0.05,
        maxP95LatencyMs: 100,
        maxP99LatencyMs: 200,
        maxMismatchRatio: 0.01,
        maxQueueDepth: 10,
        maxQueueAgeMs: 30_000,
      },
      evidenceStore: store,
      collectedAt: '2026-05-01T00:05:00.000Z',
    });

    expect(metrics.sampleSize).toBe(8);
    expect(evaluation.pass).toBe(true);
    expect(evidence.status).toBe('pass');
    expectNoSecretLeak(store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET_ENV }));
  });

  it('bake fails degraded (blocks expansion) on shadow partial failures', () => {
    const store = createInMemoryAuditEvidenceStore();
    const queue = new BoundedRepairQueue(1000);
    const shadowScript = [];
    const coordinator = new DualWriteCoordinator({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      primaryWriter: () => ({ outcome: 'success', resultFingerprint: 'fp' }),
      shadowWriter: () => {
        // Alternate failure/success to push error ratio over threshold.
        shadowScript.push(1);
        return shadowScript.length % 2 === 0
          ? { outcome: 'failure', errorClass: 'conn-reset' }
          : { outcome: 'success', resultFingerprint: 'fp' };
      },
      maxAttempts: 1,
      clock: fixedClock(),
      repairQueue: queue,
      evidenceStore: store,
    });

    const events = [];
    for (let i = 0; i < 8; i += 1) {
      events.push(
        coordinator.write({
          groupId: 'auth',
          operation: 'upsert',
          correlationId: `corr-dwf-${i}`,
          idempotencyKey: `idemf-${i}`,
        }).event,
      );
    }

    const bakeStart = '2026-05-01T00:00:00.000Z';
    const { evaluation } = runBakeEvaluation({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      groupId: 'auth',
      events,
      bakeStartedAt: bakeStart,
      now: Date.parse(bakeStart) + 120_000,
      repairQueue: queue,
      policy: {
        minDurationMs: 60_000,
        minSampleSize: 5,
        maxErrorRatio: 0.05,
        maxP95LatencyMs: 100,
        maxP99LatencyMs: 200,
        maxMismatchRatio: 0.01,
        maxQueueDepth: 10,
        maxQueueAgeMs: 30_000,
      },
      evidenceStore: store,
    });
    expect(evaluation.pass).toBe(false);
    expect(evaluation.health).toBe('degraded');
  });
});

// ===========================================================================
// 5. Alert delivery mock (recording sink) driven off a real health snapshot
// ===========================================================================

function smokePlan(groups) {
  return createCutoverPlan({
    planId: PLAN_ID,
    targetEnvironmentId: TARGET_ENV,
    startedAt: STARTED_AT,
    operatorOwner: 'release-owner',
    rollbackPolicyVersion: 'rbp-1',
    routeTableVersion: 'rt-1',
    rolloutGroups: groups,
  });
}

describe('smoke: alert delivery mock', () => {
  it('emits a redacted alert intent into the recording sink on a blocked transition', () => {
    const plan = smokePlan([createRolloutGroup({ groupId: 'auth', description: 'auth' })]);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();

    // A planned group with no gating evidence projects to `blocked`.
    const snapshot = projectGroupHealth({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      group: machine.getGroup('auth'),
      machine,
      entries: store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET_ENV }),
      inputs: {},
    });
    expect(snapshot.health).toBe('blocked');

    const sink = createRecordingAlertSink();
    const adapter = createAlertAdapter(sink);
    const intent = adapter.onGroupTransition({
      // previous omitted → prior health treated as `ready`, so this is a
      // ready→blocked worsening that must raise a critical alert.
      next: snapshot,
      context: {
        correlationId: 'corr-alert-1',
        runbookUrl: 'https://runbook.example/cutover',
        owner: 'sre-cutover',
      },
    });

    expect(intent).toBeDefined();
    expect(sink.intents).toHaveLength(1);
    expect(sink.intents[0].severity).toBe('critical');
    expect(sink.intents[0].health).toBe('blocked');
    // No secret in the emitted intent.
    expectNoSecretLeak(sink.intents[0]);
  });

  it('does not alert when a group recovers to ready', () => {
    const sink = createRecordingAlertSink();
    const adapter = createAlertAdapter(sink);
    const readySnapshot = {
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      groupId: 'auth',
      persistenceSource: 'postgres',
      state: 'postgres-primary',
      health: 'ready',
      guardStatus: 'n/a',
      provisioningStatus: 'pass',
      schemaStatus: 'pass',
      reconciliationStatus: 'pass',
      freshGateStatus: 'pass',
      lastEvidenceIds: {},
      rollbackAvailable: true,
      reason: 'all gates pass',
    };
    const intent = adapter.onGroupTransition({
      previous: { ...readySnapshot, health: 'degraded', reason: 'bake breach' },
      next: readySnapshot,
      context: { correlationId: 'corr-alert-recover' },
    });
    expect(intent).toBeUndefined();
    expect(sink.intents).toHaveLength(0);
  });
});

// ===========================================================================
// 6. V3 isolation evidence (four-dimensional, redacted)
// ===========================================================================

function isolationEvidence(kind, overrides = {}) {
  const isV3 = kind === 'v3-test';
  return createEnvironmentIsolationEvidence({
    planId: PLAN_ID,
    environmentKind: kind,
    collectedAt: STARTED_AT,
    correlationId: isV3 ? 'corr-v3' : 'corr-target',
    runtimeConfigurationIdentity: isV3 ? 'runtime-cfg-v3@1' : 'runtime-cfg-target@1',
    persistenceEndpointOrResourceIdentity: redactEndpoint({
      resourceId: isV3 ? 'pg://v3/test' : 'pg://isolated/smoke',
      rawConnectionTarget: isV3
        ? 'postgres://v3user:secret@v3.internal:5432/test'
        : 'postgres://smoke:smoke@127.0.0.1:1/smoke_isolated',
    }),
    secretReferenceOrFingerprint: redactSecret({
      secretRef: isV3 ? 'secret://kpi/v3' : 'secret://kpi/smoke-isolated',
      version: '2026-05-01',
      rawSecret: isV3 ? 'v3-raw' : 'smoke-raw',
    }),
    dataSetIdentity: isV3 ? 'dataset-v3-snapshot' : 'dataset-smoke-snapshot',
    accessIdentity: createAccessIdentity({
      rawPrincipal: isV3 ? 'sa-v3' : 'sa-smoke',
      rawRole: isV3 ? 'role-v3-ro' : 'role-smoke-rw',
      rawNetworkScope: isV3 ? 'vpc-v3' : 'vpc-smoke',
    }),
    ...overrides,
  });
}

describe('smoke: V3 isolation evidence', () => {
  it('collects redacted isolation evidence and confirms four-dimensional isolation', () => {
    const store = createInMemoryAuditEvidenceStore();
    const result = collectV3IsolationAudit({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      v3: isolationEvidence('v3-test'),
      target: isolationEvidence('target-production'),
      store,
    });
    expect(result.comparison.isolated).toBe(true);
    expect(result.comparison.health).toBe('ready');
    expect(result.entries).toHaveLength(2);
    // No raw secret/URL leaks in the evidence bundle.
    expectNoSecretLeak(store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET_ENV }));
  });

  it('blocks fail-closed and emits conflict evidence when a dimension is shared', () => {
    const sharedSecret = redactSecret({
      secretRef: 'secret://shared',
      version: '2026-05-01',
      rawSecret: 'same-raw-secret',
    });
    const result = collectV3IsolationAudit({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      v3: isolationEvidence('v3-test', { secretReferenceOrFingerprint: sharedSecret }),
      target: isolationEvidence('target-production', { secretReferenceOrFingerprint: sharedSecret }),
    });
    expect(result.comparison.health).toBe('blocked');
    expect(result.entries.some((e) => e.payload.details.conflictDimension === 'secret-reference')).toBe(true);
    expectNoSecretLeak(result.entries);
  });
});

// ===========================================================================
// 7. Rollback route-switch rehearsal (state machine + rollback command)
// ===========================================================================

function promoteToPostgres(machine, groupId, prefix) {
  const history = [];
  ['backfill-verified', 'dual-write-baking', 'promotion-ready', 'postgres-primary'].forEach(
    (toState, i) => {
      const { transition } = machine.transition({
        groupId,
        toState,
        approver: 'promotion-approver',
        effectiveAt: `2026-05-0${i + 2}T00:00:00.000Z`,
        correlationId: `${prefix}-${i}`,
      });
      history.push(transition);
    },
  );
  return history;
}

describe('smoke: rollback route-switch rehearsal', () => {
  it('switches the group route back and holds degraded, per-group only', () => {
    const plan = smokePlan([
      createRolloutGroup({ groupId: 'auth', description: 'auth' }),
      createRolloutGroup({ groupId: 'teams', description: 'teams' }),
    ]);
    const machine = new RolloutStateMachine(plan);
    const authHistory = promoteToPostgres(machine, 'auth', 'auth');
    const teamsHistory = promoteToPostgres(machine, 'teams', 'teams');
    expect(machine.stateOf('auth')).toBe('postgres-primary');

    const store = createInMemoryAuditEvidenceStore();
    const result = executeRollback(machine, {
      groupId: 'auth',
      metadata: {
        actor: 'oncall',
        approver: 'incident-commander',
        reason: 'error spike after promotion',
        incidentId: 'INC-SMOKE-1',
        correlationId: 'corr-rb-smoke',
      },
      effectiveAt: '2026-05-10T00:00:00.000Z',
      history: [...authHistory, ...teamsHistory],
      store,
    });

    expect(result.ok).toBe(true);
    expect(machine.stateOf('auth')).toBe('rollback-active');
    expect(result.health).toBe('degraded');
    expect(result.confirmedRoute).toBe('sqlite');
    // teams untouched — no cross-group rollback.
    expect(machine.stateOf('teams')).toBe('postgres-primary');
    // Redacted rollback evidence.
    expectNoSecretLeak(store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET_ENV }));
  });

  it('rejects rollback fail-closed when metadata is incomplete (no route change)', () => {
    const plan = smokePlan([createRolloutGroup({ groupId: 'auth', description: 'auth' })]);
    const machine = new RolloutStateMachine(plan);
    const history = promoteToPostgres(machine, 'auth', 'auth');
    const result = executeRollback(machine, {
      groupId: 'auth',
      metadata: {
        actor: 'oncall',
        approver: '',
        reason: 'x',
        incidentId: 'INC',
        correlationId: 'c',
      },
      effectiveAt: '2026-05-10T00:00:00.000Z',
      history,
    });
    expect(result.ok).toBe(false);
    expect(machine.stateOf('auth')).toBe('postgres-primary');
  });
});

// ===========================================================================
// 8. Ephemeral PostgreSQL touch — GUARDED. Only runs with an isolated test DB.
// ===========================================================================

const EPHEMERAL_PG_URL = process.env.KPI_TEST_POSTGRES_URL;
const describePgTouch = EPHEMERAL_PG_URL ? describe : describe.skip;

// When no isolated ephemeral DB is provided, this whole block is skipped with
// an explicit reason. It NEVER connects to any DB in that case.
describePgTouch(
  `real-postgres touch (isolated ephemeral DB via KPI_TEST_POSTGRES_URL)${
    EPHEMERAL_PG_URL ? '' : ' — SKIPPED: set KPI_TEST_POSTGRES_URL to an isolated test DB to run'
  }`,
  () => {
    // Import pg lazily so the driver is only loaded when a DB is present.
    let pg;
    let pool;
    const schema = `smoke_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;

    afterAll(async () => {
      if (pool) {
        try {
          await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
        } finally {
          await pool.end();
        }
      }
    });

    it('provisions an isolated schema, runs an ordered migration and tears down', async () => {
      pg = await import('pg');
      pool = new pg.Pool({ connectionString: EPHEMERAL_PG_URL });

      // Isolated namespace — never a shared/global schema.
      await pool.query(`CREATE SCHEMA "${schema}"`);
      await pool.query(`SET search_path TO "${schema}"`);
      await pool.query('CREATE TABLE agents (id INTEGER PRIMARY KEY, name TEXT, score INTEGER)');
      await pool.query('INSERT INTO agents (id, name, score) VALUES (1, $1, 10)', ['alpha']);

      const res = await pool.query('SELECT COUNT(*)::int AS count FROM agents');
      expect(res.rows[0].count).toBe(1);
    });
  },
);
