/**
 * Task 3.1 — Versioned `DataMigrationManifest` contract for the v4 production
 * write cutover (data migration / backfill).
 *
 * Design ref (spec §"Data inventory và manifest"):
 *   Before backfill, build a versioned manifest per dataset carrying:
 *     - plan / snapshot / source-schema / destination-schema versions
 *     - an allowlisted dataset (only approved datasets may migrate)
 *     - identifier keys + ordered business fields to compare
 *     - source→destination mapping
 *     - transformation id + version
 *     - expected source row count
 *     - ownership + data classification
 *     - a redacted source-location fingerprint + read-only snapshot proof
 *
 * This module is CONTRACT-ONLY: pure types + a builder/validator that
 * validates and freezes. It performs NO I/O and NEVER mutates a database.
 *
 * Fail-closed: the builder rejects unknown/internal tables, a source snapshot
 * that is not read-only / quiesced, missing mapping/keys/fields, and a
 * manifest whose plan/schema versions do not match the expected plan.
 *
 * SAFETY: the raw source location is fingerprinted (one-way) and discarded;
 * only redacted references / fingerprints ever enter the manifest. The
 * redaction guard from cutoverControlPlane.ts runs over free-form fields.
 */

import {
  assertRedactedPayload,
  fingerprint,
  type RedactedEndpointIdentity,
} from '../cutover/cutoverControlPlane.js';

// ---------------------------------------------------------------------------
// Shared enums / literal unions
// ---------------------------------------------------------------------------

/**
 * Data classification of a dataset. Drives downstream redaction/handling.
 * Ordered from least to most sensitive.
 */
export type DataClassification =
  | 'public'
  | 'internal'
  | 'confidential'
  | 'restricted';

const VALID_CLASSIFICATIONS: ReadonlySet<DataClassification> = new Set([
  'public',
  'internal',
  'confidential',
  'restricted',
]);

/**
 * How the source SQLite snapshot was made safe for backfill. Only these two
 * modes are accepted; anything else is rejected fail-closed.
 */
export type SnapshotMode = 'read-only-copy' | 'quiesced';

const VALID_SNAPSHOT_MODES: ReadonlySet<SnapshotMode> = new Set([
  'read-only-copy',
  'quiesced',
]);

/**
 * Tables that are internal to the runtime and must NEVER be auto-included in a
 * production data migration. Discovery must not expand scope onto these.
 */
const INTERNAL_TABLE_DENYLIST: ReadonlySet<string> = new Set([
  '_migrations',
  'sqlite_sequence',
  'sqlite_stat1',
  'sqlite_master',
]);

// ---------------------------------------------------------------------------
// Sub-contracts
// ---------------------------------------------------------------------------

/**
 * A single source→destination field mapping. `sourceField` names the SQLite
 * column; `destinationField` names the PostgreSQL column it lands in.
 */
export interface FieldMapping {
  readonly sourceField: string;
  readonly destinationField: string;
}

/** Named + versioned transformation applied when copying a dataset. */
export interface TransformationRef {
  /** Stable transformation identifier, e.g. `identity`, `normalize-utc`. */
  readonly transformationId: string;
  /** Transformation version so evidence can prove which logic ran. */
  readonly version: string;
}

/** Ownership metadata for a dataset (redacted; never secret material). */
export interface DatasetOwnership {
  /** Redacted owner reference, e.g. team/role identifier. */
  readonly owner: string;
  /** Optional steward/contact reference (redacted). */
  readonly steward?: string;
}

/**
 * A read-only proof that the source snapshot is safe to backfill from. The raw
 * source location is fingerprinted and discarded — only the fingerprint and a
 * redacted endpoint identity are retained.
 */
export interface SourceSnapshot {
  /** Snapshot mode; must be read-only or quiesced. */
  readonly mode: SnapshotMode;
  /** ISO-8601 timestamp the snapshot was taken. */
  readonly snapshotAt: string;
  /** Stable snapshot identity (fingerprint of the raw snapshot handle). */
  readonly snapshotId: string;
  /** Redacted source location identity (one-way fingerprint). */
  readonly location: RedactedEndpointIdentity;
}

// ---------------------------------------------------------------------------
// DataMigrationManifest
// ---------------------------------------------------------------------------

/**
 * A single allowlisted dataset within a migration manifest. Every dataset is
 * explicitly approved (`inScope: true`) — datasets are never inferred.
 */
export interface ManifestDataset {
  /** Source table/entity name (must not be an internal/denied table). */
  readonly sourceTable: string;
  /** Destination PostgreSQL table/entity name. */
  readonly destinationTable: string;
  /** Whether this dataset is approved to migrate. Must be true to be valid. */
  readonly inScope: boolean;
  /** Identifier keys used to match rows source↔destination. Non-empty. */
  readonly keys: readonly string[];
  /** Ordered business fields to compare during reconciliation. Non-empty. */
  readonly businessFields: readonly string[];
  /** Explicit source→destination field mapping. Non-empty. */
  readonly mapping: readonly FieldMapping[];
  /** Transformation applied while copying the dataset. */
  readonly transformation: TransformationRef;
  /** Expected source row count (non-negative). */
  readonly expectedSourceCount: number;
  readonly ownership: DatasetOwnership;
  readonly classification: DataClassification;
}

/**
 * The versioned data migration manifest for a cutover plan. Binds the plan,
 * snapshot, and source/destination schema versions to a frozen, validated set
 * of allowlisted datasets.
 */
export interface DataMigrationManifest {
  readonly manifestVersion: string;
  readonly planId: string;
  /** Snapshot version identifier bound to this manifest. */
  readonly snapshotVersion: string;
  /** Source SQLite schema version. */
  readonly sourceSchemaVersion: number;
  /** Destination PostgreSQL schema version. */
  readonly destinationSchemaVersion: number;
  /** Read-only source snapshot proof. */
  readonly snapshot: SourceSnapshot;
  /** Allowlisted datasets (all `inScope: true`). Non-empty. */
  readonly datasets: readonly ManifestDataset[];
}

// ---------------------------------------------------------------------------
// Validation error
// ---------------------------------------------------------------------------

/** Thrown when a manifest configuration is missing or invalid. */
export class ManifestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ManifestValidationError';
  }
}

// ---------------------------------------------------------------------------
// Builders (validate + freeze)
// ---------------------------------------------------------------------------

/**
 * Build a redacted source snapshot proof. The raw source location is
 * fingerprinted (one-way) and discarded. Rejects a snapshot that is neither
 * read-only nor quiesced (fail-closed).
 */
export function createSourceSnapshot(input: {
  mode: SnapshotMode;
  snapshotAt: string;
  resourceId: string;
  rawSourceLocation: string;
}): SourceSnapshot {
  if (!VALID_SNAPSHOT_MODES.has(input.mode)) {
    throw new ManifestValidationError(
      `Source snapshot must be read-only or quiesced, got "${input.mode}"`,
    );
  }
  requireNonEmpty(input.snapshotAt, 'snapshot.snapshotAt');
  requireNonEmpty(input.resourceId, 'snapshot.resourceId');
  requireNonEmpty(input.rawSourceLocation, 'snapshot.rawSourceLocation');
  // Defensive: the resourceId must not carry secret material.
  assertRedactedPayload({ details: { resourceId: input.resourceId } });
  return Object.freeze({
    mode: input.mode,
    snapshotAt: input.snapshotAt,
    snapshotId: fingerprint(input.rawSourceLocation),
    location: Object.freeze({
      resourceId: input.resourceId,
      fingerprint: fingerprint(input.rawSourceLocation),
    }),
  });
}

/**
 * Build and validate a single allowlisted dataset. Rejects unknown/internal
 * tables, out-of-scope datasets, and missing mapping/keys/fields.
 */
export function createManifestDataset(input: {
  sourceTable: string;
  destinationTable: string;
  inScope: boolean;
  keys: readonly string[];
  businessFields: readonly string[];
  mapping: readonly FieldMapping[];
  transformation: TransformationRef;
  expectedSourceCount: number;
  ownership: DatasetOwnership;
  classification: DataClassification;
}): ManifestDataset {
  requireNonEmpty(input.sourceTable, 'dataset.sourceTable');
  requireNonEmpty(input.destinationTable, 'dataset.destinationTable');

  if (INTERNAL_TABLE_DENYLIST.has(input.sourceTable)) {
    throw new ManifestValidationError(
      `Internal/unknown table "${input.sourceTable}" cannot be migrated`,
    );
  }
  if (!input.inScope) {
    throw new ManifestValidationError(
      `Dataset "${input.sourceTable}" is not in scope (inScope must be true)`,
    );
  }
  if (input.keys.length === 0) {
    throw new ManifestValidationError(
      `Dataset "${input.sourceTable}" must declare at least one identifier key`,
    );
  }
  if (input.businessFields.length === 0) {
    throw new ManifestValidationError(
      `Dataset "${input.sourceTable}" must declare at least one business field`,
    );
  }
  if (input.mapping.length === 0) {
    throw new ManifestValidationError(
      `Dataset "${input.sourceTable}" must declare a source→destination mapping`,
    );
  }
  for (const m of input.mapping) {
    requireNonEmpty(m.sourceField, 'mapping.sourceField');
    requireNonEmpty(m.destinationField, 'mapping.destinationField');
  }
  // Every key and business field must have a mapping entry so no compared
  // column is silently unmapped.
  const mappedSourceFields = new Set(input.mapping.map((m) => m.sourceField));
  for (const key of input.keys) {
    requireNonEmpty(key, 'dataset.keys[]');
    if (!mappedSourceFields.has(key)) {
      throw new ManifestValidationError(
        `Key "${key}" of dataset "${input.sourceTable}" has no mapping entry`,
      );
    }
  }
  for (const field of input.businessFields) {
    requireNonEmpty(field, 'dataset.businessFields[]');
    if (!mappedSourceFields.has(field)) {
      throw new ManifestValidationError(
        `Business field "${field}" of dataset "${input.sourceTable}" has no mapping entry`,
      );
    }
  }
  requireNonEmpty(input.transformation.transformationId, 'transformation.transformationId');
  requireNonEmpty(input.transformation.version, 'transformation.version');
  if (
    !Number.isInteger(input.expectedSourceCount) ||
    input.expectedSourceCount < 0
  ) {
    throw new ManifestValidationError(
      `Dataset "${input.sourceTable}" expectedSourceCount must be a non-negative integer`,
    );
  }
  requireNonEmpty(input.ownership.owner, 'ownership.owner');
  if (!VALID_CLASSIFICATIONS.has(input.classification)) {
    throw new ManifestValidationError(
      `Dataset "${input.sourceTable}" has invalid classification "${input.classification}"`,
    );
  }
  // Defensive: owner/steward references must not carry secret material.
  assertRedactedPayload({
    details: {
      owner: input.ownership.owner,
      ...(input.ownership.steward !== undefined
        ? { steward: input.ownership.steward }
        : {}),
    },
  });

  return Object.freeze({
    sourceTable: input.sourceTable,
    destinationTable: input.destinationTable,
    inScope: true,
    keys: Object.freeze([...input.keys]),
    businessFields: Object.freeze([...input.businessFields]),
    mapping: Object.freeze(input.mapping.map((m) => Object.freeze({ ...m }))),
    transformation: Object.freeze({ ...input.transformation }),
    expectedSourceCount: input.expectedSourceCount,
    ownership: Object.freeze({ ...input.ownership }),
    classification: input.classification,
  });
}

/**
 * Build and validate a versioned `DataMigrationManifest`. Validates the plan,
 * snapshot, and schema versions match the expected plan; rejects a non
 * read-only/quiesced snapshot, empty/duplicate datasets, and mismatched plan
 * bindings. The returned manifest and all nested structures are frozen.
 *
 * @throws {ManifestValidationError} when configuration is missing or invalid.
 */
export function createDataMigrationManifest(input: {
  manifestVersion: string;
  planId: string;
  snapshotVersion: string;
  sourceSchemaVersion: number;
  destinationSchemaVersion: number;
  snapshot: SourceSnapshot;
  datasets: readonly ManifestDataset[];
  /** Expected plan binding this manifest must match (fail-closed). */
  expected?: {
    planId?: string;
    snapshotVersion?: string;
    sourceSchemaVersion?: number;
    destinationSchemaVersion?: number;
  };
}): DataMigrationManifest {
  requireNonEmpty(input.manifestVersion, 'manifestVersion');
  requireNonEmpty(input.planId, 'planId');
  requireNonEmpty(input.snapshotVersion, 'snapshotVersion');
  requireSchemaVersion(input.sourceSchemaVersion, 'sourceSchemaVersion');
  requireSchemaVersion(input.destinationSchemaVersion, 'destinationSchemaVersion');

  if (!VALID_SNAPSHOT_MODES.has(input.snapshot.mode)) {
    throw new ManifestValidationError(
      `Manifest snapshot must be read-only or quiesced, got "${input.snapshot.mode}"`,
    );
  }

  if (input.datasets.length === 0) {
    throw new ManifestValidationError(
      'Manifest must declare at least one allowlisted dataset',
    );
  }

  // Reject duplicate source or destination tables within the allowlist.
  const seenSource = new Set<string>();
  const seenDestination = new Set<string>();
  for (const dataset of input.datasets) {
    if (!dataset.inScope) {
      throw new ManifestValidationError(
        `Dataset "${dataset.sourceTable}" is not in scope`,
      );
    }
    if (INTERNAL_TABLE_DENYLIST.has(dataset.sourceTable)) {
      throw new ManifestValidationError(
        `Internal/unknown table "${dataset.sourceTable}" cannot be migrated`,
      );
    }
    if (seenSource.has(dataset.sourceTable)) {
      throw new ManifestValidationError(
        `Duplicate source table in manifest: "${dataset.sourceTable}"`,
      );
    }
    if (seenDestination.has(dataset.destinationTable)) {
      throw new ManifestValidationError(
        `Duplicate destination table in manifest: "${dataset.destinationTable}"`,
      );
    }
    seenSource.add(dataset.sourceTable);
    seenDestination.add(dataset.destinationTable);
  }

  // Fail-closed plan/schema binding checks.
  const expected = input.expected;
  if (expected) {
    if (expected.planId !== undefined && expected.planId !== input.planId) {
      throw new ManifestValidationError(
        `Manifest planId "${input.planId}" does not match expected "${expected.planId}"`,
      );
    }
    if (
      expected.snapshotVersion !== undefined &&
      expected.snapshotVersion !== input.snapshotVersion
    ) {
      throw new ManifestValidationError(
        `Manifest snapshotVersion "${input.snapshotVersion}" does not match expected "${expected.snapshotVersion}"`,
      );
    }
    if (
      expected.sourceSchemaVersion !== undefined &&
      expected.sourceSchemaVersion !== input.sourceSchemaVersion
    ) {
      throw new ManifestValidationError(
        `Manifest sourceSchemaVersion ${input.sourceSchemaVersion} does not match expected ${expected.sourceSchemaVersion}`,
      );
    }
    if (
      expected.destinationSchemaVersion !== undefined &&
      expected.destinationSchemaVersion !== input.destinationSchemaVersion
    ) {
      throw new ManifestValidationError(
        `Manifest destinationSchemaVersion ${input.destinationSchemaVersion} does not match expected ${expected.destinationSchemaVersion}`,
      );
    }
  }

  return Object.freeze({
    manifestVersion: input.manifestVersion,
    planId: input.planId,
    snapshotVersion: input.snapshotVersion,
    sourceSchemaVersion: input.sourceSchemaVersion,
    destinationSchemaVersion: input.destinationSchemaVersion,
    snapshot: Object.freeze({
      ...input.snapshot,
      location: Object.freeze({ ...input.snapshot.location }),
    }),
    datasets: Object.freeze([...input.datasets]),
  });
}

/**
 * Validate an already-constructed manifest against an expected plan binding
 * without rebuilding it. Returns the list of allowlisted source tables when
 * valid; throws {@link ManifestValidationError} otherwise. Pure, no I/O.
 */
export function assertManifestMatchesPlan(
  manifest: DataMigrationManifest,
  expected: {
    planId: string;
    snapshotVersion?: string;
    sourceSchemaVersion?: number;
    destinationSchemaVersion?: number;
  },
): readonly string[] {
  if (manifest.planId !== expected.planId) {
    throw new ManifestValidationError(
      `Manifest planId "${manifest.planId}" does not match plan "${expected.planId}"`,
    );
  }
  if (
    expected.snapshotVersion !== undefined &&
    manifest.snapshotVersion !== expected.snapshotVersion
  ) {
    throw new ManifestValidationError(
      `Manifest snapshotVersion "${manifest.snapshotVersion}" does not match "${expected.snapshotVersion}"`,
    );
  }
  if (
    expected.sourceSchemaVersion !== undefined &&
    manifest.sourceSchemaVersion !== expected.sourceSchemaVersion
  ) {
    throw new ManifestValidationError(
      `Manifest sourceSchemaVersion ${manifest.sourceSchemaVersion} does not match ${expected.sourceSchemaVersion}`,
    );
  }
  if (
    expected.destinationSchemaVersion !== undefined &&
    manifest.destinationSchemaVersion !== expected.destinationSchemaVersion
  ) {
    throw new ManifestValidationError(
      `Manifest destinationSchemaVersion ${manifest.destinationSchemaVersion} does not match ${expected.destinationSchemaVersion}`,
    );
  }
  return Object.freeze(manifest.datasets.map((d) => d.sourceTable));
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function requireNonEmpty(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ManifestValidationError(`${field} must be a non-empty string`);
  }
}

function requireSchemaVersion(value: number, field: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new ManifestValidationError(
      `${field} must be a non-negative integer`,
    );
  }
}
