import { describe, expect, it } from 'vitest';

import {
  createMigrationEngine,
} from '../../server-v4/src/migration/migrationEngine.ts';
import {
  buildRuntimeSchemaManifest,
  requiredSchemaVersion,
  probeSchemaVersion,
  probeSchemaVersionFromEngine,
  createMigrationEvidenceRecord,
  toMigrationEvidenceEntry,
  toSchemaProbeEvidenceEntry,
  evaluateSchemaMigrationGate,
} from '../../server-v4/src/migration/schemaMigrationGate.ts';
import {
  createInMemoryAuditEvidenceStore,
  fingerprint,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** Deterministic migration files (checksums are opaque strings for the gate). */
function makeMigrations() {
  return [
    { version: 1, name: 'a', up: 'CREATE TABLE a();', down: 'DROP TABLE a;', checksum: 'c1' },
    { version: 2, name: 'b', up: 'CREATE TABLE b();', down: 'DROP TABLE b;', checksum: 'c2' },
    { version: 3, name: 'c', up: 'CREATE TABLE c();', down: 'DROP TABLE c;', checksum: 'c3' },
  ];
}

function appliedMeta(version, name, checksum, rolledBack = false) {
  return {
    version,
    name,
    appliedAt: new Date('2026-01-01T00:00:00.000Z'),
    checksum,
    rolledBack,
  };
}

/**
 * Fake PostgreSQL migration adapter recording ordered apply + per-migration
 * metadata in-memory. Proves the read-only probe never mutates: applies happen
 * only through applyPending, and the probe reads the recorded metadata.
 */
function makeFakeAdapter() {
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

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

describe('buildRuntimeSchemaManifest', () => {
  it('sorts required migrations ascending and copies checksums', () => {
    const manifest = buildRuntimeSchemaManifest({
      manifestVersion: 'v1',
      migrations: [
        { version: 3, name: 'c', up: '', down: '', checksum: 'c3' },
        { version: 1, name: 'a', up: '', down: '', checksum: 'c1' },
        { version: 2, name: 'b', up: '', down: '', checksum: 'c2' },
      ],
    });
    expect(manifest.requiredMigrations.map((m) => m.version)).toEqual([1, 2, 3]);
    expect(manifest.requiredMigrations[2].checksum).toBe('c3');
    expect(requiredSchemaVersion(manifest)).toBe(3);
  });

  it('rejects duplicate migration versions', () => {
    expect(() =>
      buildRuntimeSchemaManifest({
        manifestVersion: 'v1',
        migrations: [
          { version: 1, name: 'a', up: '', down: '', checksum: 'c1' },
          { version: 1, name: 'dup', up: '', down: '', checksum: 'c1b' },
        ],
      }),
    ).toThrow(/Duplicate migration version/);
  });

  it('requiredSchemaVersion returns 0 for an empty manifest', () => {
    const manifest = buildRuntimeSchemaManifest({ manifestVersion: 'v0', migrations: [] });
    expect(requiredSchemaVersion(manifest)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Read-only schema probe
// ---------------------------------------------------------------------------

describe('probeSchemaVersion', () => {
  const manifest = buildRuntimeSchemaManifest({
    manifestVersion: 'v1',
    migrations: makeMigrations(),
  });

  it('is compatible when all required migrations are applied with matching checksums', () => {
    const result = probeSchemaVersion(manifest, [
      appliedMeta(1, 'a', 'c1'),
      appliedMeta(2, 'b', 'c2'),
      appliedMeta(3, 'c', 'c3'),
    ]);
    expect(result.compatible).toBe(true);
    expect(result.health).toBe('ready');
    expect(result.actualVersion).toBe(3);
    expect(result.requiredVersion).toBe(3);
    expect(result.mismatches).toHaveLength(0);
  });

  it('blocks when a required migration is missing', () => {
    const result = probeSchemaVersion(manifest, [
      appliedMeta(1, 'a', 'c1'),
      appliedMeta(2, 'b', 'c2'),
    ]);
    expect(result.compatible).toBe(false);
    expect(result.health).toBe('blocked');
    expect(result.actualVersion).toBe(2);
    expect(result.mismatches.some((m) => m.reason === 'missing-required-migration' && m.version === 3)).toBe(true);
  });

  it('blocks on checksum mismatch (legacy schema not treated as compatible)', () => {
    const result = probeSchemaVersion(manifest, [
      appliedMeta(1, 'a', 'c1'),
      appliedMeta(2, 'b', 'WRONG'),
      appliedMeta(3, 'c', 'c3'),
    ]);
    expect(result.compatible).toBe(false);
    expect(result.health).toBe('blocked');
    expect(result.mismatches.some((m) => m.reason === 'checksum-mismatch' && m.version === 2)).toBe(true);
  });

  it('blocks on a version gap so a later migration cannot mask an earlier hole', () => {
    const result = probeSchemaVersion(manifest, [
      appliedMeta(1, 'a', 'c1'),
      // version 2 missing
      appliedMeta(3, 'c', 'c3'),
    ]);
    expect(result.compatible).toBe(false);
    expect(result.actualVersion).toBe(1);
    expect(result.mismatches.some((m) => m.reason === 'missing-required-migration' && m.version === 2)).toBe(true);
    expect(result.mismatches.some((m) => m.reason === 'version-gap')).toBe(true);
  });

  it('blocks when a required migration is rolled back', () => {
    const result = probeSchemaVersion(manifest, [
      appliedMeta(1, 'a', 'c1'),
      appliedMeta(2, 'b', 'c2'),
      appliedMeta(3, 'c', 'c3', true),
    ]);
    expect(result.compatible).toBe(false);
    expect(result.mismatches.some((m) => m.reason === 'rolled-back-required-migration' && m.version === 3)).toBe(true);
  });

  it('enforces per-store minimum schema version', () => {
    const withStores = buildRuntimeSchemaManifest({
      manifestVersion: 'v1',
      migrations: makeMigrations(),
      storeRequirements: [{ storeId: 'auth', minimumSchemaVersion: 3 }],
    });
    const result = probeSchemaVersion(withStores, [
      appliedMeta(1, 'a', 'c1'),
      appliedMeta(2, 'b', 'c2'),
    ]);
    expect(result.compatible).toBe(false);
    expect(result.mismatches.some((m) => m.reason === 'store-minimum-not-met')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Read-only probe against engine (proves getApplied-only, no mutation)
// ---------------------------------------------------------------------------

describe('probeSchemaVersionFromEngine', () => {
  it('reads applied migrations via getApplied and never mutates', async () => {
    const migrations = makeMigrations().map((m) => ({
      ...m,
      // engine.validate() recomputes checksums; use real checksums here.
    }));
    const adapter = makeFakeAdapter();
    // Seed the fake adapter with applied rows directly (simulating a prior
    // operator-run apply). The probe must only read them.
    adapter.rows.push(appliedMeta(1, 'a', 'c1'), appliedMeta(2, 'b', 'c2'), appliedMeta(3, 'c', 'c3'));
    const engine = createMigrationEngine(adapter, migrations);

    // Manifest uses the opaque checksums recorded above.
    const manifest = buildRuntimeSchemaManifest({ manifestVersion: 'v1', migrations });

    const before = adapter.txLog.length;
    const result = await probeSchemaVersionFromEngine(manifest, engine);

    expect(result.compatible).toBe(true);
    // No transaction ran during probing → strictly read-only.
    expect(adapter.txLog.length).toBe(before);
  });
});

// ---------------------------------------------------------------------------
// Fake PostgreSQL adapter: ordered apply + per-migration metadata
// ---------------------------------------------------------------------------

describe('ordered apply + per-migration metadata (fake pg adapter)', () => {
  it('applies pending migrations in version order and records metadata each', async () => {
    // Provide migrations out of order to prove the engine sorts them.
    const migrations = [
      { version: 2, name: 'b', up: 'CREATE TABLE b();', down: 'DROP TABLE b;', checksum: '' },
      { version: 1, name: 'a', up: 'CREATE TABLE a();', down: 'DROP TABLE a;', checksum: '' },
      { version: 3, name: 'c', up: 'CREATE TABLE c();', down: 'DROP TABLE c;', checksum: '' },
    ];
    // Compute real checksums so engine.validate() passes.
    const { computeChecksum } = await import('../../server-v4/src/migration/migrationEngine.ts');
    for (const m of migrations) m.checksum = computeChecksum(m.up);

    const adapter = makeFakeAdapter();
    const engine = createMigrationEngine(adapter, migrations);
    const applied = await engine.applyPending();

    // Ordered ascending.
    expect(applied.map((m) => m.version)).toEqual([1, 2, 3]);
    // Metadata recorded for each.
    expect(adapter.rows.map((r) => r.version)).toEqual([1, 2, 3]);
    expect(adapter.rows.every((r) => typeof r.checksum === 'string' && r.checksum.length > 0)).toBe(true);
    // One transaction per migration.
    expect(adapter.txLog).toHaveLength(3);
  });
});

// ---------------------------------------------------------------------------
// Migration evidence adapter (redaction + fail-closed)
// ---------------------------------------------------------------------------

describe('migration evidence records + entries', () => {
  it('fingerprints executor identity and log reference (no raw material)', () => {
    const record = createMigrationEvidenceRecord({
      metadata: appliedMeta(1, 'a', 'c1'),
      startedAt: '2026-01-01T00:00:00.000Z',
      completedAt: '2026-01-01T00:00:05.000Z',
      rawExecutorIdentity: 'svc://migration-principal',
      result: 'success',
      schemaVersionAfter: 1,
      rawLogReference: 's3://logs/secret-path',
    });
    expect(record.executorIdentity).toBe(fingerprint('svc://migration-principal'));
    expect(record.logReference).toBe(fingerprint('s3://logs/secret-path'));
    expect(JSON.stringify(record)).not.toContain('secret-path');
  });

  it('maps a successful migration record to a pass entry', () => {
    const entry = toMigrationEvidenceEntry({
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      correlationId: 'corr-1',
      record: createMigrationEvidenceRecord({
        metadata: appliedMeta(2, 'b', 'c2'),
        startedAt: '2026-01-01T00:00:00.000Z',
        completedAt: '2026-01-01T00:00:05.000Z',
        rawExecutorIdentity: 'svc://mig',
        result: 'success',
        schemaVersionAfter: 2,
      }),
    });
    expect(entry.kind).toBe('schema-migration');
    expect(entry.status).toBe('pass');
    expect(entry.payload.details.version).toBe(2);
    expect(entry.payload.details.schemaVersionAfter).toBe(2);
  });

  it('maps a failed migration record to a blocked entry', () => {
    const entry = toMigrationEvidenceEntry({
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      correlationId: 'corr-1',
      record: createMigrationEvidenceRecord({
        metadata: appliedMeta(2, 'b', 'c2'),
        startedAt: '2026-01-01T00:00:00.000Z',
        completedAt: '2026-01-01T00:00:05.000Z',
        rawExecutorIdentity: 'svc://mig',
        result: 'failure',
        schemaVersionAfter: 1,
      }),
    });
    expect(entry.status).toBe('blocked');
  });

  it('maps an incompatible probe to a blocked entry with reasons', () => {
    const manifest = buildRuntimeSchemaManifest({ manifestVersion: 'v1', migrations: makeMigrations() });
    const probe = probeSchemaVersion(manifest, [appliedMeta(1, 'a', 'c1')]);
    const entry = toSchemaProbeEvidenceEntry({
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      correlationId: 'corr-1',
      collectedAt: '2026-01-01T00:00:00.000Z',
      manifestVersion: 'v1',
      probe,
    });
    expect(entry.status).toBe('blocked');
    expect(entry.payload.details.compatible).toBe(false);
    expect(entry.payload.details.mismatchCount).toBeGreaterThan(0);
    expect(String(entry.payload.details.mismatchReasons)).toContain('missing-required-migration');
  });
});

// ---------------------------------------------------------------------------
// Gate evaluation (fail-closed orchestration)
// ---------------------------------------------------------------------------

describe('evaluateSchemaMigrationGate', () => {
  const manifest = buildRuntimeSchemaManifest({ manifestVersion: 'v1', migrations: makeMigrations() });

  function successRecords() {
    return [1, 2, 3].map((v) =>
      createMigrationEvidenceRecord({
        metadata: appliedMeta(v, String(v), `c${v}`),
        startedAt: '2026-01-01T00:00:00.000Z',
        completedAt: `2026-01-01T00:00:0${v}.000Z`,
        rawExecutorIdentity: 'svc://mig',
        result: 'success',
        schemaVersionAfter: v,
      }),
    );
  }

  it('allows data migration only when all migrations succeed and probe is compatible', () => {
    const store = createInMemoryAuditEvidenceStore();
    const probe = probeSchemaVersion(manifest, [
      appliedMeta(1, 'a', 'c1'),
      appliedMeta(2, 'b', 'c2'),
      appliedMeta(3, 'c', 'c3'),
    ]);
    const result = evaluateSchemaMigrationGate({
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      correlationId: 'corr-1',
      manifestVersion: 'v1',
      probeCollectedAt: '2026-01-01T00:00:10.000Z',
      records: successRecords(),
      probe,
      store,
    });
    expect(result.allowsDataMigration).toBe(true);
    expect(result.health).toBe('ready');
    // 3 migration entries + 1 probe entry appended to the immutable store.
    expect(store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' })).toHaveLength(4);
  });

  it('blocks data migration when the schema probe is incompatible', () => {
    const probe = probeSchemaVersion(manifest, [appliedMeta(1, 'a', 'c1')]);
    const result = evaluateSchemaMigrationGate({
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      correlationId: 'corr-1',
      manifestVersion: 'v1',
      probeCollectedAt: '2026-01-01T00:00:10.000Z',
      records: successRecords(),
      probe,
    });
    expect(result.allowsDataMigration).toBe(false);
    expect(result.health).toBe('blocked');
  });

  it('blocks data migration when any migration failed', () => {
    const records = successRecords();
    records[1] = createMigrationEvidenceRecord({
      metadata: appliedMeta(2, 'b', 'c2'),
      startedAt: '2026-01-01T00:00:00.000Z',
      completedAt: '2026-01-01T00:00:02.000Z',
      rawExecutorIdentity: 'svc://mig',
      result: 'failure',
      schemaVersionAfter: 1,
    });
    const probe = probeSchemaVersion(manifest, [
      appliedMeta(1, 'a', 'c1'),
      appliedMeta(2, 'b', 'c2'),
      appliedMeta(3, 'c', 'c3'),
    ]);
    const result = evaluateSchemaMigrationGate({
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      correlationId: 'corr-1',
      manifestVersion: 'v1',
      probeCollectedAt: '2026-01-01T00:00:10.000Z',
      records,
      probe,
    });
    expect(result.allowsDataMigration).toBe(false);
    expect(result.health).toBe('blocked');
  });
});
