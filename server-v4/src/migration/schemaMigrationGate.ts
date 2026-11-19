/**
 * Task 2.2 — Runtime schema manifest + migration evidence adapter +
 * read-only schema-version probe for the v4 production write cutover.
 *
 * Design ref (spec §"Schema và migration"):
 *   1. A runtime schema manifest: ordered migration versions/checksums the
 *      v4 release requires, plus a minimum schema version per PostgreSQL store.
 *   2. `applyPending` runs (elsewhere) via the migration principal — this
 *      module only *describes* and *gates*; it never mutates a database.
 *   3. Migration Evidence per migration: version, name, checksum,
 *      started/completed time, executor identity, result, schema version
 *      after apply, and a redacted log reference.
 *   4. A read-only runtime schema probe compares required vs actual schema.
 *      Any mismatch is `blocked`: no backfill, dual-write, or promotion.
 *
 * SAFETY / SCOPE:
 *   - This module is ADDITIVE. It does NOT change any existing
 *     `migrationEngine.ts` symbol signature. It consumes the read-only
 *     `MigrationEngine` / `MigrationMetadata` / `MigrationFile` contracts.
 *   - The probe is strictly READ-ONLY: it reads applied metadata + an actual
 *     schema descriptor and NEVER applies, mutates, or rolls back anything.
 *   - Evidence is emitted through the redacted `EvidenceLedgerEntry` contract
 *     from cutoverControlPlane.ts (`kind: 'schema-migration'`). Only
 *     versions/checksums/fingerprints/counts enter payloads — never raw SQL,
 *     connection targets, or secrets.
 *   - Fail-closed: any ordering gap, checksum mismatch, missing required
 *     migration, or schema-version divergence yields `blocked`.
 */

import {
  createEvidenceEntry,
  fingerprint,
  type AuditEvidenceStore,
  type EvidenceLedgerEntry,
  type EvidenceStatus,
  type RolloutHealthStatus,
} from '../cutover/cutoverControlPlane.js';
import type {
  MigrationEngine,
  MigrationFile,
  MigrationMetadata,
} from './migrationEngine.js';

// ---------------------------------------------------------------------------
// Runtime schema manifest
// ---------------------------------------------------------------------------

/** One required migration the v4 runtime expects, in version order. */
export interface RequiredMigration {
  readonly version: number;
  readonly name: string;
  /** Checksum the runtime expects for this migration's `up` SQL. */
  readonly checksum: string;
}

/** Minimum schema version a single PostgreSQL store needs to operate. */
export interface StoreSchemaRequirement {
  /** Logical store identifier, e.g. `auth`, `kpi-adjustments`. */
  readonly storeId: string;
  /** Lowest migration version that must be applied for this store. */
  readonly minimumSchemaVersion: number;
}

/**
 * The runtime schema manifest: the ordered set of migrations the v4 release
 * requires and the minimum schema version per PostgreSQL store. Bound to a
 * manifest version so evidence can prove which contract was gated against.
 */
export interface RuntimeSchemaManifest {
  readonly manifestVersion: string;
  /** Ordered (ascending version) required migrations. */
  readonly requiredMigrations: readonly RequiredMigration[];
  /** Per-store minimum schema version requirements. */
  readonly storeRequirements: readonly StoreSchemaRequirement[];
}

/**
 * The highest required migration version across the manifest, i.e. the schema
 * version the runtime as a whole expects. Returns 0 for an empty manifest.
 */
export function requiredSchemaVersion(manifest: RuntimeSchemaManifest): number {
  return manifest.requiredMigrations.reduce(
    (max, m) => (m.version > max ? m.version : max),
    0,
  );
}

/**
 * Build a runtime schema manifest from the migration files the v4 release
 * ships (typically `allMigrations`). Migrations are sorted ascending and
 * checksums are copied from the files. This is a pure, read-only projection —
 * it never touches a database.
 *
 * @throws if two migration files share the same version (ambiguous manifest).
 */
export function buildRuntimeSchemaManifest(input: {
  manifestVersion: string;
  migrations: readonly MigrationFile[];
  storeRequirements?: readonly StoreSchemaRequirement[];
}): RuntimeSchemaManifest {
  const seen = new Set<number>();
  const required: RequiredMigration[] = [];
  for (const m of input.migrations) {
    if (seen.has(m.version)) {
      throw new Error(`Duplicate migration version in manifest: ${m.version}`);
    }
    seen.add(m.version);
    required.push({ version: m.version, name: m.name, checksum: m.checksum });
  }
  required.sort((a, b) => a.version - b.version);
  return Object.freeze({
    manifestVersion: input.manifestVersion,
    requiredMigrations: Object.freeze(required),
    storeRequirements: Object.freeze([...(input.storeRequirements ?? [])]),
  });
}

// ---------------------------------------------------------------------------
// Read-only schema-version probe
// ---------------------------------------------------------------------------

/** Reasons a schema probe can report a mismatch. Fail-closed by design. */
export type SchemaMismatchReason =
  | 'missing-required-migration'
  | 'checksum-mismatch'
  | 'version-gap'
  | 'rolled-back-required-migration'
  | 'store-minimum-not-met';

/** One detected discrepancy between required and actual schema. */
export interface SchemaMismatch {
  readonly reason: SchemaMismatchReason;
  readonly version: number;
  /** Redacted, human-safe description (never raw SQL/secret material). */
  readonly detail: string;
}

/** Result of the read-only schema-version probe. */
export interface SchemaProbeResult {
  /** True only when actual schema fully satisfies the manifest. */
  readonly compatible: boolean;
  /** Fail-closed health overlay: `ready` if compatible, else `blocked`. */
  readonly health: RolloutHealthStatus;
  readonly requiredVersion: number;
  readonly actualVersion: number;
  readonly mismatches: readonly SchemaMismatch[];
}

/**
 * Read-only comparison of the runtime schema manifest against the schema the
 * database actually has applied. Consumes the *already-fetched* applied
 * metadata (e.g. from `MigrationEngine.getApplied()`), so this function is
 * pure and performs no I/O and no mutation.
 *
 * A migration is considered satisfied only when an active (not rolled back)
 * applied record exists with a matching checksum. The actual schema version is
 * the highest contiguous required version that is satisfied — a gap caps the
 * effective version so a later migration cannot mask an earlier hole.
 */
export function probeSchemaVersion(
  manifest: RuntimeSchemaManifest,
  appliedMetadata: readonly MigrationMetadata[],
): SchemaProbeResult {
  const requiredVersion = requiredSchemaVersion(manifest);
  const mismatches: SchemaMismatch[] = [];

  // Index applied metadata by version (last write wins; callers pass the
  // active set, but we defensively prefer non-rolled-back records).
  const appliedByVersion = new Map<number, MigrationMetadata>();
  for (const meta of appliedMetadata) {
    const existing = appliedByVersion.get(meta.version);
    if (!existing || (existing.rolledBack && !meta.rolledBack)) {
      appliedByVersion.set(meta.version, meta);
    }
  }

  const ordered = [...manifest.requiredMigrations].sort(
    (a, b) => a.version - b.version,
  );

  let contiguousSatisfied = 0;
  let gapOpened = false;
  for (const req of ordered) {
    const applied = appliedByVersion.get(req.version);
    let satisfied = true;

    if (!applied) {
      mismatches.push({
        reason: 'missing-required-migration',
        version: req.version,
        detail: `Required migration ${req.version} ("${req.name}") is not applied`,
      });
      satisfied = false;
    } else if (applied.rolledBack) {
      mismatches.push({
        reason: 'rolled-back-required-migration',
        version: req.version,
        detail: `Required migration ${req.version} ("${req.name}") is rolled back`,
      });
      satisfied = false;
    } else if (applied.checksum !== req.checksum) {
      mismatches.push({
        reason: 'checksum-mismatch',
        version: req.version,
        detail: `Checksum mismatch for migration ${req.version}: expected ${req.checksum}, actual ${applied.checksum}`,
      });
      satisfied = false;
    }

    if (satisfied && !gapOpened) {
      contiguousSatisfied = req.version;
    } else if (!satisfied) {
      gapOpened = true;
    }
  }

  // A gap means a higher migration was applied while an earlier required one
  // is missing/invalid — flag it explicitly so legacy/partial schema is never
  // treated as compatible.
  if (gapOpened) {
    const highestSatisfied = ordered
      .filter(
        (req) =>
          appliedByVersion.get(req.version) &&
          !appliedByVersion.get(req.version)!.rolledBack &&
          appliedByVersion.get(req.version)!.checksum === req.checksum,
      )
      .reduce((max, req) => (req.version > max ? req.version : max), 0);
    if (highestSatisfied > contiguousSatisfied) {
      mismatches.push({
        reason: 'version-gap',
        version: contiguousSatisfied,
        detail: `Schema has a gap: satisfied up to ${contiguousSatisfied} but later migrations are applied`,
      });
    }
  }

  const actualVersion = contiguousSatisfied;

  // Per-store minimum schema version requirements.
  for (const store of manifest.storeRequirements) {
    if (actualVersion < store.minimumSchemaVersion) {
      mismatches.push({
        reason: 'store-minimum-not-met',
        version: store.minimumSchemaVersion,
        detail: `Store "${store.storeId}" requires schema >= ${store.minimumSchemaVersion}, actual ${actualVersion}`,
      });
    }
  }

  const compatible = mismatches.length === 0;
  return Object.freeze({
    compatible,
    health: compatible ? ('ready' as const) : ('blocked' as const),
    requiredVersion,
    actualVersion,
    mismatches: Object.freeze(mismatches),
  });
}

/**
 * Read-only async wrapper that fetches applied migrations from a
 * `MigrationEngine` (via its read-only `getApplied()`) and probes them against
 * the manifest. Only `getApplied()` is invoked — never `applyPending`,
 * `rollbackLast`, or any mutating method.
 */
export async function probeSchemaVersionFromEngine(
  manifest: RuntimeSchemaManifest,
  engine: Pick<MigrationEngine, 'getApplied'>,
): Promise<SchemaProbeResult> {
  const applied = await engine.getApplied();
  return probeSchemaVersion(manifest, applied);
}

// ---------------------------------------------------------------------------
// Migration evidence adapter
// ---------------------------------------------------------------------------

/** Outcome of applying (or attempting) a single migration. */
export type MigrationResult = 'success' | 'failure';

/**
 * Redacted record of a single migration's execution, ready to be turned into
 * an `EvidenceLedgerEntry`. The raw SQL / logs are never stored — only a
 * redacted `logReference` fingerprint.
 */
export interface MigrationEvidenceRecord {
  readonly version: number;
  readonly name: string;
  readonly checksum: string;
  /** ISO-8601 timestamps. */
  readonly startedAt: string;
  readonly completedAt: string;
  /** Redacted executor (migration principal) identity reference. */
  readonly executorIdentity: string;
  readonly result: MigrationResult;
  /** Schema version after this migration applied. */
  readonly schemaVersionAfter: number;
  /** Redacted reference to the migration log (never the raw log). */
  readonly logReference?: string;
}

/**
 * Build a redacted migration evidence record from applied metadata plus
 * execution context. The executor identity is fingerprinted (one-way) so no
 * raw principal name leaks into the ledger.
 */
export function createMigrationEvidenceRecord(input: {
  metadata: MigrationMetadata;
  startedAt: string;
  completedAt: string;
  rawExecutorIdentity: string;
  result: MigrationResult;
  schemaVersionAfter: number;
  rawLogReference?: string;
}): MigrationEvidenceRecord {
  return Object.freeze({
    version: input.metadata.version,
    name: input.metadata.name,
    checksum: input.metadata.checksum,
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    executorIdentity: fingerprint(input.rawExecutorIdentity),
    result: input.result,
    schemaVersionAfter: input.schemaVersionAfter,
    logReference:
      input.rawLogReference !== undefined
        ? fingerprint(input.rawLogReference)
        : undefined,
  });
}

/**
 * Convert a migration evidence record into a redacted `schema-migration`
 * evidence ledger entry. Payload carries only versions/checksums/fingerprints
 * and status. A failed migration is `blocked`, never `pass`.
 */
export function toMigrationEvidenceEntry(input: {
  planId: string;
  targetEnvironmentId: string;
  correlationId: string;
  record: MigrationEvidenceRecord;
}): EvidenceLedgerEntry {
  const status: EvidenceStatus =
    input.record.result === 'success' ? 'pass' : 'blocked';
  return createEvidenceEntry({
    evidenceId: `schema-migration-${input.planId}-${input.record.version}`,
    planId: input.planId,
    targetEnvironmentId: input.targetEnvironmentId,
    kind: 'schema-migration',
    status,
    collectedAt: input.record.completedAt,
    correlationId: input.correlationId,
    payload: {
      details: {
        version: input.record.version,
        name: input.record.name,
        checksum: input.record.checksum,
        startedAt: input.record.startedAt,
        completedAt: input.record.completedAt,
        executorIdentity: input.record.executorIdentity,
        result: input.record.result,
        schemaVersionAfter: input.record.schemaVersionAfter,
        ...(input.record.logReference !== undefined
          ? { logReference: input.record.logReference }
          : {}),
      },
    },
  });
}

/**
 * Convert a read-only schema probe result into a redacted `schema-migration`
 * evidence entry. Compatible probes are `pass`; any mismatch is `blocked` and
 * records the number/reasons of mismatches (never raw SQL).
 */
export function toSchemaProbeEvidenceEntry(input: {
  planId: string;
  targetEnvironmentId: string;
  correlationId: string;
  collectedAt: string;
  manifestVersion: string;
  probe: SchemaProbeResult;
}): EvidenceLedgerEntry {
  const status: EvidenceStatus = input.probe.compatible ? 'pass' : 'blocked';
  const reasons = input.probe.mismatches
    .map((m) => `${m.reason}@${m.version}`)
    .join(',');
  return createEvidenceEntry({
    evidenceId: `schema-probe-${input.planId}-${input.manifestVersion}`,
    planId: input.planId,
    targetEnvironmentId: input.targetEnvironmentId,
    kind: 'schema-migration',
    status,
    collectedAt: input.collectedAt,
    correlationId: input.correlationId,
    payload: {
      details: {
        manifestVersion: input.manifestVersion,
        requiredVersion: input.probe.requiredVersion,
        actualVersion: input.probe.actualVersion,
        compatible: input.probe.compatible,
        mismatchCount: input.probe.mismatches.length,
        ...(reasons ? { mismatchReasons: reasons } : {}),
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Migration evidence adapter (fail-closed orchestration, read-only probe)
// ---------------------------------------------------------------------------

/** Aggregate gate outcome combining migration evidence + schema probe. */
export interface SchemaMigrationGateResult {
  /** True only when all migrations succeeded AND the probe is compatible. */
  readonly allowsDataMigration: boolean;
  readonly health: RolloutHealthStatus;
  readonly probe: SchemaProbeResult;
  readonly entries: readonly EvidenceLedgerEntry[];
}

/**
 * Migration evidence adapter. Given a set of migration evidence records and a
 * read-only schema probe result, it emits redacted ledger entries and decides
 * whether data migration / backfill / promotion may proceed. It performs NO
 * database mutation — callers run the actual migration under operator
 * authorization elsewhere and pass the resulting metadata in.
 *
 * Fail-closed: data migration is allowed only when every migration record is
 * `success` AND the schema probe is compatible. Any failure or mismatch keeps
 * health `blocked` and blocks downstream backfill/promotion. All entries are
 * appended to the immutable audit store when one is supplied.
 */
export function evaluateSchemaMigrationGate(input: {
  planId: string;
  targetEnvironmentId: string;
  correlationId: string;
  manifestVersion: string;
  /** ISO-8601 timestamp the probe evidence was collected at. */
  probeCollectedAt: string;
  records: readonly MigrationEvidenceRecord[];
  probe: SchemaProbeResult;
  store?: AuditEvidenceStore;
}): SchemaMigrationGateResult {
  const entries: EvidenceLedgerEntry[] = [];

  // Preserve ordered apply: records must be strictly ascending by version.
  const sorted = [...input.records].sort((a, b) => a.version - b.version);
  let ordered = true;
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i]!.version <= sorted[i - 1]!.version) {
      ordered = false;
    }
  }

  for (const record of sorted) {
    entries.push(
      toMigrationEvidenceEntry({
        planId: input.planId,
        targetEnvironmentId: input.targetEnvironmentId,
        correlationId: input.correlationId,
        record,
      }),
    );
  }

  entries.push(
    toSchemaProbeEvidenceEntry({
      planId: input.planId,
      targetEnvironmentId: input.targetEnvironmentId,
      correlationId: input.correlationId,
      collectedAt: input.probeCollectedAt,
      manifestVersion: input.manifestVersion,
      probe: input.probe,
    }),
  );

  const allSucceeded = sorted.every((r) => r.result === 'success');
  const allowsDataMigration =
    ordered && allSucceeded && input.probe.compatible;

  if (input.store) {
    for (const entry of entries) {
      input.store.append(entry);
    }
  }

  return Object.freeze({
    allowsDataMigration,
    health: allowsDataMigration ? ('ready' as const) : ('blocked' as const),
    probe: input.probe,
    entries: Object.freeze(entries),
  });
}
