/**
 * Task 3.3 — Reconciliation reporter for the v4 production write cutover.
 *
 * Design ref (spec §"Data inventory, backfill và reconciliation" → "Reconciliation"):
 *   Mỗi dataset có `ReconciliationReport` gồm count source/destination,
 *   missing/extra keys, duplicate keys, canonicalized business-field
 *   mismatches, sample/reference của discrepancies (đã redaction), checksum/hash
 *   theo partition và status. So sánh ưu tiên theo khóa xác định trong manifest
 *   và field nghiệp vụ đã phê duyệt, KHÔNG chỉ count tổng. Bất kỳ mismatch nào
 *   `blocked`; reconciliation sạch mới tạo fresh evidence. Sau mỗi backfill/re-run
 *   phải tạo report mới, không tái dùng report cũ.
 *
 * Requirements: R4.3 (đối soát count + key + business fields), R4.4 (mismatch →
 * `blocked` + danh sách sai khác có thể truy vết), R4.5 (report sạch → fresh
 * reconciliation evidence).
 *
 * SCOPE / SAFETY:
 *   - PURE reporter: no I/O, no DB. Source (SQLite snapshot) và destination
 *     (PostgreSQL) được cung cấp qua fake in-memory readers ở test. KHÔNG kết
 *     nối DB thật.
 *   - ADDITIVE: this module NEVER changes any existing signature. It reuses the
 *     frozen `DataMigrationManifest`/`ManifestDataset` from Task 3.1 and the
 *     redaction/evidence contracts from `cutoverControlPlane.ts`. It may
 *     reference `productionBackfillRunner.ts` counters conceptually but does not
 *     import or alter it.
 *   - REDACTION: discrepancies store only key FINGERPRINTS, field NAMES and
 *     counts — never raw sensitive values. Field-level mismatches carry
 *     one-way fingerprints of the canonicalized source/destination values so a
 *     reviewer can prove divergence without seeing the raw data.
 *   - FRESH REPORTS ONLY: every call produces a NEW report + evidence; a caller
 *     must not reuse a prior report after a re-run.
 */

import crypto from 'node:crypto';

import {
  createEvidenceEntry,
  fingerprint,
  type AuditEvidenceStore,
  type EvidenceLedgerEntry,
  type EvidenceStatus,
  type RolloutHealthStatus,
} from '../cutover/cutoverControlPlane.js';
import {
  assertManifestMatchesPlan,
  type DataMigrationManifest,
  type ManifestDataset,
} from './dataMigrationManifest.js';

// ---------------------------------------------------------------------------
// Row source contract (fake in-memory readers; NEVER a real DB)
// ---------------------------------------------------------------------------

/**
 * A canonical row is a flat record keyed by SOURCE field names. Both the
 * source snapshot reader and the destination reader must return rows keyed by
 * the manifest's source field names so comparison is apples-to-apples. The
 * destination reader is responsible for mapping PostgreSQL columns back to the
 * source field names via the manifest mapping (see {@link mapDestinationRow}).
 */
export type CanonicalRow = Readonly<Record<string, unknown>>;

/**
 * Reads all rows for one allowlisted dataset. Implementations are provided by
 * the caller (a read-only SQLite snapshot adapter for source, a PostgreSQL
 * adapter for destination). This reporter never opens a connection itself.
 */
export interface DatasetRowReader {
  /** Return every row for the dataset, keyed by SOURCE field names. */
  readRows(dataset: ManifestDataset): readonly CanonicalRow[];
}

// ---------------------------------------------------------------------------
// Discrepancy result types (redacted)
// ---------------------------------------------------------------------------

/** Classes of discrepancy detected during reconciliation. */
export type DiscrepancyKind =
  | 'missing-key' // present in source, absent in destination
  | 'extra-key' // present in destination, absent in source
  | 'duplicate-key-source' // key appears more than once in source
  | 'duplicate-key-destination' // key appears more than once in destination
  | 'field-mismatch'; // key matches but a business field differs

/**
 * A single redacted discrepancy. Only a key FINGERPRINT and (for field
 * mismatches) a field NAME + one-way value fingerprints are retained; raw
 * business values never appear here.
 */
export interface RedactedDiscrepancy {
  readonly kind: DiscrepancyKind;
  /** One-way fingerprint of the composite identifier key. */
  readonly keyFingerprint: string;
  /** Business field name (only for `field-mismatch`). */
  readonly field?: string;
  /** One-way fingerprint of the canonical source value (field-mismatch only). */
  readonly sourceValueFingerprint?: string;
  /** One-way fingerprint of the canonical destination value (field-mismatch). */
  readonly destinationValueFingerprint?: string;
  /** How many times a duplicated key occurred (duplicate-* only). */
  readonly occurrences?: number;
}

/** Per-partition checksum evidence. A partition defaults to the whole dataset. */
export interface PartitionChecksum {
  readonly partitionKey: string;
  readonly sourceRowCount: number;
  readonly destinationRowCount: number;
  readonly sourceChecksum: string;
  readonly destinationChecksum: string;
  readonly checksumMatches: boolean;
}

/** Reconciliation status for one dataset / the overall run. */
export type ReconciliationStatus = 'clean' | 'blocked';

/** Reconciliation report for a single dataset. */
export interface DatasetReconciliationReport {
  readonly sourceTable: string;
  readonly destinationTable: string;
  readonly sourceCount: number;
  readonly destinationCount: number;
  readonly missingKeyCount: number;
  readonly extraKeyCount: number;
  readonly duplicateKeyCount: number;
  readonly fieldMismatchCount: number;
  /** All redacted discrepancies (bounded by `maxDiscrepancySamples`). */
  readonly discrepancies: readonly RedactedDiscrepancy[];
  /** True when more discrepancies existed than were sampled. */
  readonly discrepanciesTruncated: boolean;
  readonly partitions: readonly PartitionChecksum[];
  readonly status: ReconciliationStatus;
}

/** Full reconciliation run report across every dataset in scope. */
export interface ReconciliationRunReport {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly snapshotId: string;
  readonly correlationId: string;
  readonly generatedAt: string;
  /** Run-unique nonce making each fresh report distinct (no reuse after re-run). */
  readonly runId: string;
  readonly status: ReconciliationStatus;
  readonly health: RolloutHealthStatus;
  readonly datasets: readonly DatasetReconciliationReport[];
  /** Ids of evidence entries appended for this run. */
  readonly evidenceIds: readonly string[];
}

// ---------------------------------------------------------------------------
// Options + dependencies
// ---------------------------------------------------------------------------

/** Partitions a dataset's rows for per-partition checksum comparison. */
export interface DatasetPartitioner {
  /**
   * Return a stable partition key for a row (keyed by source field names).
   * Defaults to a single `all` partition when not supplied.
   */
  partitionKeyOf(row: CanonicalRow, dataset: ManifestDataset): string;
}

export interface ReconciliationReporterDependencies {
  readonly source: DatasetRowReader;
  readonly destination: DatasetRowReader;
  readonly evidenceStore?: AuditEvidenceStore;
  /** Optional partitioner; defaults to a single `all` partition. */
  readonly partitioner?: DatasetPartitioner;
  /** Clock for `generatedAt`/evidence timestamps; defaults to `Date`. */
  readonly now?: () => Date;
}

export interface RunReconciliationOptions {
  readonly manifest: DataMigrationManifest;
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly correlationId: string;
  readonly expectedSnapshotVersion?: string;
  readonly expectedSourceSchemaVersion?: number;
  readonly expectedDestinationSchemaVersion?: number;
  /** Max redacted discrepancies retained per dataset (default 50, min 1). */
  readonly maxDiscrepancySamples?: number;
}

// ---------------------------------------------------------------------------
// Helpers: canonicalization, keying, checksums
// ---------------------------------------------------------------------------

/**
 * Canonicalize a value for deterministic comparison. Null/undefined collapse
 * to a single sentinel; objects/arrays serialize with sorted keys; everything
 * else stringifies. This makes `null`, `undefined` and equivalent structures
 * compare equal source↔destination.
 */
export function canonicalizeValue(value: unknown): string {
  if (value === null || value === undefined) return '\u0000null';
  if (typeof value === 'object') {
    return JSON.stringify(value, deepSortedKeys(value));
  }
  return `${typeof value}:${String(value)}`;
}

function deepSortedKeys(root: unknown): string[] {
  const keys = new Set<string>();
  const walk = (node: unknown): void => {
    if (node && typeof node === 'object' && !Array.isArray(node)) {
      for (const key of Object.keys(node)) {
        keys.add(key);
        walk((node as Record<string, unknown>)[key]);
      }
    }
  };
  walk(root);
  return [...keys].sort();
}

/** Build a stable composite key string from the manifest identifier keys. */
export function compositeKey(row: CanonicalRow, keys: readonly string[]): string {
  return JSON.stringify(keys.map((k) => canonicalizeValue(row[k])));
}

/**
 * Map a destination row (keyed by PostgreSQL destination column names) back to
 * source-field-keyed form using the manifest mapping. Provided as a helper for
 * destination readers so both sides compare in the same key space.
 */
export function mapDestinationRow(
  destRow: Readonly<Record<string, unknown>>,
  dataset: ManifestDataset,
): CanonicalRow {
  const out: Record<string, unknown> = {};
  for (const m of dataset.mapping) {
    out[m.sourceField] = destRow[m.destinationField];
  }
  return out;
}

/**
 * Deterministic checksum over a set of canonical rows restricted to the
 * compared fields (keys + business fields). Order-independent.
 */
function checksumRows(
  rows: readonly CanonicalRow[],
  fields: readonly string[],
): string {
  const hash = crypto.createHash('sha256');
  const canonicalRows = rows
    .map((row) => fields.map((f) => `${f}=${canonicalizeValue(row[f])}`).join('\u0001'))
    .sort();
  for (const line of canonicalRows) {
    hash.update(line);
    hash.update('\n');
  }
  return hash.digest('hex');
}

/** Index rows by composite key, tracking duplicates. */
function indexByKey(
  rows: readonly CanonicalRow[],
  keys: readonly string[],
): { byKey: Map<string, CanonicalRow>; duplicates: Map<string, number> } {
  const byKey = new Map<string, CanonicalRow>();
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = compositeKey(row, keys);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!byKey.has(key)) byKey.set(key, row);
  }
  const duplicates = new Map<string, number>();
  for (const [key, count] of counts) {
    if (count > 1) duplicates.set(key, count);
  }
  return { byKey, duplicates };
}

// ---------------------------------------------------------------------------
// Core: reconcile one dataset
// ---------------------------------------------------------------------------

function reconcileDataset(
  dataset: ManifestDataset,
  sourceRows: readonly CanonicalRow[],
  destinationRows: readonly CanonicalRow[],
  partitioner: DatasetPartitioner,
  maxSamples: number,
): DatasetReconciliationReport {
  const keys = dataset.keys;
  const businessFields = dataset.businessFields;
  const comparedFields = [...keys, ...businessFields];

  const src = indexByKey(sourceRows, keys);
  const dst = indexByKey(destinationRows, keys);

  const discrepancies: RedactedDiscrepancy[] = [];
  let truncated = false;
  const push = (d: RedactedDiscrepancy): void => {
    if (discrepancies.length < maxSamples) discrepancies.push(Object.freeze(d));
    else truncated = true;
  };

  let missingKeyCount = 0;
  let extraKeyCount = 0;
  let duplicateKeyCount = 0;
  let fieldMismatchCount = 0;

  // Duplicate keys (source + destination).
  for (const [key, occurrences] of src.duplicates) {
    duplicateKeyCount += 1;
    push({
      kind: 'duplicate-key-source',
      keyFingerprint: fingerprint(key),
      occurrences,
    });
  }
  for (const [key, occurrences] of dst.duplicates) {
    duplicateKeyCount += 1;
    push({
      kind: 'duplicate-key-destination',
      keyFingerprint: fingerprint(key),
      occurrences,
    });
  }

  // Missing keys (source only) + field-level comparison for matched keys.
  for (const [key, sourceRow] of src.byKey) {
    const destRow = dst.byKey.get(key);
    if (!destRow) {
      missingKeyCount += 1;
      push({ kind: 'missing-key', keyFingerprint: fingerprint(key) });
      continue;
    }
    for (const field of businessFields) {
      const sourceValue = canonicalizeValue(sourceRow[field]);
      const destValue = canonicalizeValue(destRow[field]);
      if (sourceValue !== destValue) {
        fieldMismatchCount += 1;
        push({
          kind: 'field-mismatch',
          keyFingerprint: fingerprint(key),
          field,
          sourceValueFingerprint: fingerprint(sourceValue),
          destinationValueFingerprint: fingerprint(destValue),
        });
      }
    }
  }

  // Extra keys (destination only).
  for (const key of dst.byKey.keys()) {
    if (!src.byKey.has(key)) {
      extraKeyCount += 1;
      push({ kind: 'extra-key', keyFingerprint: fingerprint(key) });
    }
  }

  // Per-partition checksums (defaults to a single `all` partition).
  const partitions = buildPartitionChecksums(
    dataset,
    sourceRows,
    destinationRows,
    comparedFields,
    partitioner,
  );

  const clean =
    missingKeyCount === 0 &&
    extraKeyCount === 0 &&
    duplicateKeyCount === 0 &&
    fieldMismatchCount === 0 &&
    sourceRows.length === destinationRows.length &&
    partitions.every((p) => p.checksumMatches);

  return Object.freeze({
    sourceTable: dataset.sourceTable,
    destinationTable: dataset.destinationTable,
    sourceCount: sourceRows.length,
    destinationCount: destinationRows.length,
    missingKeyCount,
    extraKeyCount,
    duplicateKeyCount,
    fieldMismatchCount,
    discrepancies: Object.freeze([...discrepancies]),
    discrepanciesTruncated: truncated,
    partitions: Object.freeze(partitions),
    status: clean ? 'clean' : 'blocked',
  });
}

function buildPartitionChecksums(
  dataset: ManifestDataset,
  sourceRows: readonly CanonicalRow[],
  destinationRows: readonly CanonicalRow[],
  comparedFields: readonly string[],
  partitioner: DatasetPartitioner,
): PartitionChecksum[] {
  const srcByPartition = groupByPartition(sourceRows, dataset, partitioner);
  const dstByPartition = groupByPartition(destinationRows, dataset, partitioner);
  const partitionKeys = new Set<string>([
    ...srcByPartition.keys(),
    ...dstByPartition.keys(),
  ]);
  const partitions: PartitionChecksum[] = [];
  for (const partitionKey of [...partitionKeys].sort()) {
    const srcPart = srcByPartition.get(partitionKey) ?? [];
    const dstPart = dstByPartition.get(partitionKey) ?? [];
    const sourceChecksum = checksumRows(srcPart, comparedFields);
    const destinationChecksum = checksumRows(dstPart, comparedFields);
    partitions.push(
      Object.freeze({
        partitionKey,
        sourceRowCount: srcPart.length,
        destinationRowCount: dstPart.length,
        sourceChecksum,
        destinationChecksum,
        checksumMatches:
          sourceChecksum === destinationChecksum &&
          srcPart.length === dstPart.length,
      }),
    );
  }
  return partitions;
}

function groupByPartition(
  rows: readonly CanonicalRow[],
  dataset: ManifestDataset,
  partitioner: DatasetPartitioner,
): Map<string, CanonicalRow[]> {
  const grouped = new Map<string, CanonicalRow[]>();
  for (const row of rows) {
    const key = partitioner.partitionKeyOf(row, dataset);
    const bucket = grouped.get(key) ?? [];
    bucket.push(row);
    grouped.set(key, bucket);
  }
  return grouped;
}

// ---------------------------------------------------------------------------
// Reporter
// ---------------------------------------------------------------------------

export interface ReconciliationReporter {
  run(options: RunReconciliationOptions): ReconciliationRunReport;
}

const SINGLE_PARTITIONER: DatasetPartitioner = {
  partitionKeyOf(): string {
    return 'all';
  },
};

export function createReconciliationReporter(
  deps: ReconciliationReporterDependencies,
): ReconciliationReporter {
  const partitioner = deps.partitioner ?? SINGLE_PARTITIONER;
  const now = deps.now ?? (() => new Date());

  return {
    run(options: RunReconciliationOptions): ReconciliationRunReport {
      const { manifest, planId, targetEnvironmentId, correlationId } = options;
      const maxSamples = Math.max(1, options.maxDiscrepancySamples ?? 50);

      // Fail-closed: the manifest must bind to the expected plan/schema.
      assertManifestMatchesPlan(manifest, {
        planId,
        snapshotVersion: options.expectedSnapshotVersion,
        sourceSchemaVersion: options.expectedSourceSchemaVersion,
        destinationSchemaVersion: options.expectedDestinationSchemaVersion,
      });

      const generatedAt = now().toISOString();
      // Run-unique nonce so every run yields a FRESH, distinct report/evidence
      // id — a caller must never reuse a prior report after a re-run, even when
      // the clock/correlation id are identical.
      const runNonce = crypto.randomUUID();
      const evidenceIds: string[] = [];
      const datasets: DatasetReconciliationReport[] = [];

      for (const dataset of manifest.datasets) {
        const sourceRows = deps.source.readRows(dataset);
        const destinationRows = deps.destination.readRows(dataset);
        const report = reconcileDataset(
          dataset,
          sourceRows,
          destinationRows,
          partitioner,
          maxSamples,
        );
        datasets.push(report);

        if (deps.evidenceStore) {
          const status: EvidenceStatus =
            report.status === 'clean' ? 'pass' : 'blocked';
          const entry = createEvidenceEntry({
            evidenceId: `reconciliation-${planId}-${dataset.sourceTable}-${fingerprint(runNonce)}`,
            planId,
            targetEnvironmentId,
            kind: 'reconciliation',
            status,
            collectedAt: generatedAt,
            correlationId,
            payload: {
              details: {
                sourceTable: dataset.sourceTable,
                destinationTable: dataset.destinationTable,
                sourceCount: report.sourceCount,
                destinationCount: report.destinationCount,
                missingKeyCount: report.missingKeyCount,
                extraKeyCount: report.extraKeyCount,
                duplicateKeyCount: report.duplicateKeyCount,
                fieldMismatchCount: report.fieldMismatchCount,
                partitionCount: report.partitions.length,
                status: report.status,
              },
            },
          });
          deps.evidenceStore.append(entry);
          evidenceIds.push(entry.evidenceId);
        }
      }

      const clean = datasets.every((d) => d.status === 'clean');
      return Object.freeze({
        planId,
        targetEnvironmentId,
        snapshotId: manifest.snapshot.snapshotId,
        correlationId,
        generatedAt,
        runId: runNonce,
        status: clean ? 'clean' : 'blocked',
        health: clean ? 'ready' : 'blocked',
        datasets: Object.freeze([...datasets]),
        evidenceIds: Object.freeze([...evidenceIds]),
      });
    },
  };
}
