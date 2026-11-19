import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  buildRuntimeSchemaManifest,
  requiredSchemaVersion,
  probeSchemaVersion,
  createMigrationEvidenceRecord,
  toMigrationEvidenceEntry,
  evaluateSchemaMigrationGate,
} from '../../server-v4/src/migration/schemaMigrationGate.ts';
import {
  createInMemoryAuditEvidenceStore,
  fingerprint,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';

/**
 * Property 3: Migration có thứ tự, metadata và schema gate.
 *
 * "For all danh sách migration có version duy nhất và checksum hợp lệ, engine
 *  SHALL apply chúng theo version tăng dần và lưu metadata thành công cho mỗi
 *  migration; for any actual schema version khác required schema version, data
 *  migration SHALL bị chặn và health SHALL là `blocked`."
 *
 * Validates: Requirements 3.1, 3.2, 3.3
 *
 * Chạy tối thiểu 100 iterations (numRuns >= 100) với fake data thuần, không I/O
 * và không migration thật. Sinh ngẫu nhiên tập migration + applied metadata
 * (kể cả gap / checksum-mismatch / rolled-back / store-minimum) để chứng minh
 * schema gate fail-closed đúng.
 */

const NUM_RUNS = 200;

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

/** Opaque checksum for the gate (never real SQL). */
const checksumArb = fc.stringMatching(/^[a-f0-9]{8,16}$/);

/**
 * A set of migration files with strictly unique, ascending versions and valid
 * (unique) checksums — the "well-formed" manifest input.
 */
const migrationsArb = fc
  .uniqueArray(fc.integer({ min: 1, max: 40 }), {
    minLength: 1,
    maxLength: 8,
  })
  .chain((versions) => {
    const ordered = [...versions].sort((a, b) => a - b);
    return fc.tuple(
      fc.constant(ordered),
      fc.uniqueArray(checksumArb, {
        minLength: ordered.length,
        maxLength: ordered.length,
      }),
    );
  })
  .map(([versions, checksums]) =>
    versions.map((version, i) => ({
      version,
      name: `mig_${version}`,
      up: `CREATE TABLE t_${version}();`,
      down: `DROP TABLE t_${version};`,
      checksum: checksums[i],
    })),
  );

/** A distinct checksum guaranteed different from `original`. */
function mutateChecksum(original) {
  return original.startsWith('x') ? original.slice(1) : `x${original}`;
}

/**
 * Build the perfectly-applied metadata for a manifest: every required
 * migration applied, active, correct checksum, ordered ascending.
 */
function perfectApplied(migrations) {
  return migrations.map((m) => ({
    version: m.version,
    name: m.name,
    appliedAt: new Date('2026-01-01T00:00:00.000Z'),
    checksum: m.checksum,
    rolledBack: false,
  }));
}

/**
 * A mutation applied to a perfect applied-set that MUST break the gate.
 * `index` selects which required migration to corrupt (mod length).
 */
const breakingMutationArb = fc.record({
  kind: fc.constantFrom(
    'drop-one', // missing-required-migration
    'checksum-mismatch',
    'rolled-back',
    'gap', // drop an earlier one but keep a later one
  ),
  index: fc.integer({ min: 0, max: 100 }),
});

// ---------------------------------------------------------------------------
// Helpers to build a gate + probe evaluation for a given applied set
// ---------------------------------------------------------------------------

function buildManifest(migrations, storeRequirements) {
  return buildRuntimeSchemaManifest({
    manifestVersion: 'mv1',
    migrations,
    storeRequirements,
  });
}

function evaluate(manifest, migrations, applied, { allSuccess } = {}) {
  const probe = probeSchemaVersion(manifest, applied);
  const records = migrations.map((m) =>
    createMigrationEvidenceRecord({
      metadata: {
        version: m.version,
        name: m.name,
        appliedAt: new Date('2026-01-01T00:00:00.000Z'),
        checksum: m.checksum,
        rolledBack: false,
      },
      startedAt: '2026-01-01T00:00:00.000Z',
      completedAt: '2026-01-01T00:00:01.000Z',
      rawExecutorIdentity: 'svc://migration-principal@prod',
      result: allSuccess === false ? 'failure' : 'success',
      schemaVersionAfter: m.version,
      rawLogReference: `s3://logs/${m.version}?token=SECRET`,
    }),
  );
  const store = createInMemoryAuditEvidenceStore();
  const result = evaluateSchemaMigrationGate({
    planId: 'plan-1',
    targetEnvironmentId: 'env-1',
    correlationId: 'corr-1',
    manifestVersion: 'mv1',
    probeCollectedAt: '2026-01-01T00:00:02.000Z',
    records,
    probe,
    store,
  });
  return { probe, result, records };
}

/** Assert no redacted evidence entry leaks raw SQL / secret / raw executor. */
function assertRedacted(entries, migrations) {
  const serialized = JSON.stringify(entries);
  // Raw SQL never appears.
  for (const m of migrations) {
    expect(serialized).not.toContain(m.up);
    expect(serialized).not.toContain(m.down);
    expect(serialized).not.toContain('CREATE TABLE');
    expect(serialized).not.toContain('DROP TABLE');
  }
  // Raw executor identity + raw log token never appear; only fingerprints.
  expect(serialized).not.toContain('svc://migration-principal@prod');
  expect(serialized).not.toContain('SECRET');
  expect(serialized).not.toContain('token=');
  // The fingerprint of the executor IS present (proves it was recorded, redacted).
  expect(serialized).toContain(fingerprint('svc://migration-principal@prod'));
}

// ---------------------------------------------------------------------------
// Property 3a: well-formed + fully applied => allowsDataMigration, ready
// ---------------------------------------------------------------------------

describe('Property 3: migration order, metadata, schema gate (fail-closed)', () => {
  it('allows data migration only when ordered + all-success + probe compatible', () => {
    fc.assert(
      fc.property(migrationsArb, (migrations) => {
        const manifest = buildManifest(migrations);
        const applied = perfectApplied(migrations);
        const { probe, result, records } = evaluate(manifest, migrations, applied);

        // Metadata completeness (Req 3.2): every migration carries version,
        // name, checksum, executor fingerprint, result, schemaVersionAfter.
        for (const rec of records) {
          expect(typeof rec.version).toBe('number');
          expect(typeof rec.name).toBe('string');
          expect(typeof rec.checksum).toBe('string');
          expect(rec.executorIdentity).toBe(
            fingerprint('svc://migration-principal@prod'),
          );
          expect(rec.result).toBe('success');
          expect(rec.schemaVersionAfter).toBe(rec.version);
        }

        // Ordered apply (Req 3.1): manifest is ascending; actual == required.
        expect(probe.compatible).toBe(true);
        expect(probe.health).toBe('ready');
        expect(probe.actualVersion).toBe(requiredSchemaVersion(manifest));
        expect(probe.mismatches).toHaveLength(0);

        // Gate opens only in this all-green case.
        expect(result.allowsDataMigration).toBe(true);
        expect(result.health).toBe('ready');

        assertRedacted(result.entries, migrations);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  // -------------------------------------------------------------------------
  // Property 3b: any broken applied set => blocked (Req 3.3)
  // -------------------------------------------------------------------------

  it('blocks data migration for any missing/mismatch/rolled-back/gap actual schema', () => {
    fc.assert(
      fc.property(
        migrationsArb,
        breakingMutationArb,
        (migrations, mutation) => {
          // Need >= 2 migrations to construct a genuine "gap".
          fc.pre(migrations.length >= 1);
          const manifest = buildManifest(migrations);
          const applied = perfectApplied(migrations);
          const idx = mutation.index % applied.length;

          let mutated;
          switch (mutation.kind) {
            case 'drop-one':
              mutated = applied.filter((_, i) => i !== idx);
              break;
            case 'checksum-mismatch':
              mutated = applied.map((a, i) =>
                i === idx ? { ...a, checksum: mutateChecksum(a.checksum) } : a,
              );
              break;
            case 'rolled-back':
              mutated = applied.map((a, i) =>
                i === idx ? { ...a, rolledBack: true } : a,
              );
              break;
            case 'gap': {
              // Drop the earliest; if only one migration this degenerates to
              // "missing-required-migration", still a valid block case.
              mutated = applied.slice(1);
              break;
            }
            default:
              mutated = applied;
          }

          const { probe, result } = evaluate(manifest, migrations, mutated);

          // Fail-closed: probe must report incompatible + blocked.
          expect(probe.compatible).toBe(false);
          expect(probe.health).toBe('blocked');
          expect(probe.mismatches.length).toBeGreaterThan(0);
          // Actual schema version diverges from required (Req 3.3).
          expect(probe.actualVersion).not.toBe(requiredSchemaVersion(manifest));

          // Gate must never open when probe is incompatible.
          expect(result.allowsDataMigration).toBe(false);
          expect(result.health).toBe('blocked');

          assertRedacted(result.entries, migrations);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  // -------------------------------------------------------------------------
  // Property 3c: store minimum not met => blocked even if migrations perfect
  // -------------------------------------------------------------------------

  it('blocks when a store minimum schema version exceeds the applied version', () => {
    fc.assert(
      fc.property(
        migrationsArb,
        fc.integer({ min: 1, max: 60 }),
        (migrations, extra) => {
          const maxVersion = migrations.reduce(
            (max, m) => (m.version > max ? m.version : max),
            0,
          );
          const manifest = buildManifest(migrations, [
            {
              storeId: 'kpi-adjustments',
              minimumSchemaVersion: maxVersion + extra,
            },
          ]);
          const applied = perfectApplied(migrations);
          const { probe, result } = evaluate(manifest, migrations, applied);

          expect(probe.compatible).toBe(false);
          expect(probe.health).toBe('blocked');
          expect(
            probe.mismatches.some((m) => m.reason === 'store-minimum-not-met'),
          ).toBe(true);
          expect(result.allowsDataMigration).toBe(false);
          expect(result.health).toBe('blocked');
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  // -------------------------------------------------------------------------
  // Property 3d: any failed migration result => blocked even if probe passes
  // -------------------------------------------------------------------------

  it('blocks when any migration evidence result is failure', () => {
    fc.assert(
      fc.property(migrationsArb, (migrations) => {
        const manifest = buildManifest(migrations);
        const applied = perfectApplied(migrations);
        const { probe, result } = evaluate(manifest, migrations, applied, {
          allSuccess: false,
        });

        // Probe still compatible (schema is fine)...
        expect(probe.compatible).toBe(true);
        // ...but a failure result keeps the gate closed.
        expect(result.allowsDataMigration).toBe(false);
        expect(result.health).toBe('blocked');
      }),
      { numRuns: NUM_RUNS },
    );
  });

  // -------------------------------------------------------------------------
  // Property 3e: out-of-order evidence records => blocked (Req 3.1)
  // -------------------------------------------------------------------------

  it('blocks when migration evidence contains duplicate/non-ascending versions', () => {
    fc.assert(
      fc.property(migrationsArb, (migrations) => {
        fc.pre(migrations.length >= 1);
        const manifest = buildManifest(migrations);
        const applied = perfectApplied(migrations);
        const probe = probeSchemaVersion(manifest, applied);

        // Inject a duplicate version into the records so ordering is violated.
        const dup = migrations[0];
        const records = [...migrations, dup].map((m) =>
          createMigrationEvidenceRecord({
            metadata: {
              version: m.version,
              name: m.name,
              appliedAt: new Date('2026-01-01T00:00:00.000Z'),
              checksum: m.checksum,
              rolledBack: false,
            },
            startedAt: '2026-01-01T00:00:00.000Z',
            completedAt: '2026-01-01T00:00:01.000Z',
            rawExecutorIdentity: 'svc://migration-principal@prod',
            result: 'success',
            schemaVersionAfter: m.version,
          }),
        );

        // No store here: duplicate versions would produce duplicate
        // evidenceIds which the immutable store correctly rejects; the
        // ordering invariant under test lives in the gate decision itself.
        const result = evaluateSchemaMigrationGate({
          planId: 'plan-1',
          targetEnvironmentId: 'env-1',
          correlationId: 'corr-1',
          manifestVersion: 'mv1',
          probeCollectedAt: '2026-01-01T00:00:02.000Z',
          records,
          probe,
        });

        // Non-strictly-ascending versions => not ordered => blocked.
        expect(result.allowsDataMigration).toBe(false);
        expect(result.health).toBe('blocked');
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
