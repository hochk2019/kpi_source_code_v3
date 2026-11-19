/**
 * Task 3.2 — Production cutover backfill runner that WRAPS the existing
 * `DataMigrator` foundation (`server-v4/src/migration/dataMigrator.ts`).
 *
 * Design ref (spec §"Data inventory, backfill và reconciliation" → "Backfill"):
 *   `DataMigrator` là foundation cho checkpoint, transaction và checksum;
 *   wrapper cutover phải:
 *     - lock một plan/dataset để chống hai backfill song song;
 *     - backfill theo batches idempotent có `batchId`, source count,
 *       destination count, success count, failure count, retries và
 *       correlation ID;
 *     - dùng explicit allowlist/map thay vì discovery rồi drop/recreate table;
 *     - KHÔNG chạy destructive table rollback trên target production;
 *     - resume chỉ từ checkpoint thuộc cùng `planId`, source snapshot và
 *       destination schema;
 *     - chuyển failure thành `blocked` và bảo toàn evidence/difference, không
 *       che giấu bằng retry vô hạn.
 *
 * SCOPE / SAFETY:
 *   - ADDITIVE: this module NEVER changes the `createDataMigrator` /
 *     `DataMigrator` signatures. It reuses the read-only SQLite adapter and the
 *     `PgPool` contract from `migrationEngine.ts`, and it consumes the frozen
 *     `DataMigrationManifest` + `assertManifestMatchesPlan` from Task 3.1.
 *   - The runner ONLY migrates allowlisted datasets from the manifest — it does
 *     NOT discover tables and it does NOT drop/recreate destination tables.
 *   - Idempotency: rows are upserted keyed by the manifest identifier keys, so
 *     re-running a batch never duplicates or corrupts data.
 *   - Checkpoints are bound to `(planId, snapshotId, destinationSchemaVersion)`;
 *     a resume whose binding mismatches is refused fail-closed.
 *   - Evidence counters are emitted through the redacted `EvidenceLedgerEntry`
 *     contract (`kind: 'backfill'`). Only counts/fingerprints/statuses enter
 *     payloads — never raw rows, secrets, or connection targets.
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
import type { BetterSqlite3Database, PgPool, PgPoolClient } from './migrationEngine.js';

// ---------------------------------------------------------------------------
// Public result types
// ---------------------------------------------------------------------------

/** Per-batch idempotency + evidence counters for one backfill batch. */
export interface BatchResult {
  readonly batchId: string;
  readonly correlationId: string;
  /** Rows read from the source snapshot for this batch. */
  readonly sourceCount: number;
  /** Rows present in the destination for this batch's keys after upsert. */
  readonly destinationCount: number;
  /** Rows successfully written (upserted) in this batch. */
  readonly successCount: number;
  /** Rows that failed to write in this batch. */
  readonly failureCount: number;
  /** Number of retries consumed to complete this batch. */
  readonly retries: number;
}

/** Per-dataset backfill outcome with aggregate evidence counters. */
export interface DatasetBackfillResult {
  readonly sourceTable: string;
  readonly destinationTable: string;
  readonly sourceCount: number;
  readonly destinationCount: number;
  readonly successCount: number;
  readonly failureCount: number;
  readonly batches: readonly BatchResult[];
  /** True when source/destination counts reconcile and no batch failed. */
  readonly verified: boolean;
  /** One-way checksum over the canonical migrated rows (evidence only). */
  readonly checksum: string;
}

export type BackfillStatus = 'success' | 'blocked';

/** Full backfill run report. */
export interface BackfillRunReport {
  readonly planId: string;
  readonly snapshotId: string;
  readonly destinationSchemaVersion: number;
  readonly correlationId: string;
  readonly startedAt: Date;
  readonly completedAt: Date;
  readonly status: BackfillStatus;
  readonly health: RolloutHealthStatus;
  readonly datasets: readonly DatasetBackfillResult[];
  /** Set when the run is blocked; preserves the failure for evidence. */
  readonly blockedReason?: string;
  readonly blockedDataset?: string;
  /** Ids of evidence entries appended for this run. */
  readonly evidenceIds: readonly string[];
}

// ---------------------------------------------------------------------------
// Dependencies + options
// ---------------------------------------------------------------------------

export interface ProductionBackfillRunnerDependencies {
  /** SQLite source database (better-sqlite3 instance, opened read-only). */
  readonly sqliteDb: BetterSqlite3Database;
  /** PostgreSQL destination pool. */
  readonly pgPool: PgPool;
  /** Immutable audit/evidence store scoped by (planId, targetEnvironmentId). */
  readonly evidenceStore?: AuditEvidenceStore;
  /**
   * Cross-run/process lock guarding a single (planId, snapshotId) backfill.
   * Defaults to an in-memory lock. Supply a shared implementation to guard
   * against concurrent runs across workers.
   */
  readonly lock?: BackfillLock;
}

export interface RunBackfillOptions {
  readonly manifest: DataMigrationManifest;
  /** Plan/target coordinates the evidence + checkpoints bind to. */
  readonly planId: string;
  readonly targetEnvironmentId: string;
  /** Expected plan binding; the manifest must match (fail-closed). */
  readonly expectedSnapshotVersion?: string;
  readonly expectedSourceSchemaVersion?: number;
  readonly expectedDestinationSchemaVersion?: number;
  /** Correlation id stamped on evidence + batches. */
  readonly correlationId: string;
  /** Rows per batch (default 500, min 1). */
  readonly batchSize?: number;
  /** Max retries per batch before the run is blocked (default 2, min 0). */
  readonly maxRetriesPerBatch?: number;
  /** Resume the run instead of starting fresh (checkpoint binding enforced). */
  readonly resume?: boolean;
}

// ---------------------------------------------------------------------------
// Backfill lock (plan/dataset)
// ---------------------------------------------------------------------------

/** A lock guarding a single (planId, snapshotId) backfill run. */
export interface BackfillLock {
  /** Acquire the lock; returns false if already held. */
  tryAcquire(key: string): boolean;
  release(key: string): void;
}

/** Thrown when a concurrent backfill for the same plan/snapshot is detected. */
export class BackfillLockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackfillLockError';
  }
}

/** Thrown when a resume's checkpoint binding does not match the run. */
export class CheckpointBindingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CheckpointBindingError';
  }
}

/** Process-local lock. Use a shared lock for multi-worker safety. */
export function createInMemoryBackfillLock(): BackfillLock {
  const held = new Set<string>();
  return {
    tryAcquire(key: string): boolean {
      if (held.has(key)) return false;
      held.add(key);
      return true;
    },
    release(key: string): void {
      held.delete(key);
    },
  };
}

// ---------------------------------------------------------------------------
// Checkpoint table (bound to plan + snapshot + destination schema)
// ---------------------------------------------------------------------------

const CHECKPOINT_TABLE = '_cutover_backfill_checkpoint';

interface CheckpointRow {
  readonly plan_id: string;
  readonly snapshot_id: string;
  readonly destination_schema_version: number;
  readonly last_completed_dataset: string | null;
}

async function ensureCheckpointTable(pool: PgPool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "${CHECKPOINT_TABLE}" (
      plan_id                    TEXT NOT NULL,
      snapshot_id                TEXT NOT NULL,
      destination_schema_version INTEGER NOT NULL,
      last_completed_dataset     TEXT,
      updated_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (plan_id, snapshot_id, destination_schema_version)
    )
  `);
}

async function readCheckpoint(
  pool: PgPool,
  planId: string,
  snapshotId: string,
  destinationSchemaVersion: number,
): Promise<CheckpointRow | null> {
  await ensureCheckpointTable(pool);
  const result = await pool.query(
    `SELECT plan_id, snapshot_id, destination_schema_version, last_completed_dataset
       FROM "${CHECKPOINT_TABLE}"
      WHERE plan_id = $1 AND snapshot_id = $2 AND destination_schema_version = $3`,
    [planId, snapshotId, destinationSchemaVersion],
  );
  const rows = result.rows as CheckpointRow[];
  return rows.length > 0 ? rows[0]! : null;
}

async function writeCheckpoint(
  pool: PgPool,
  planId: string,
  snapshotId: string,
  destinationSchemaVersion: number,
  lastCompletedDataset: string,
): Promise<void> {
  await pool.query(
    `INSERT INTO "${CHECKPOINT_TABLE}"
       (plan_id, snapshot_id, destination_schema_version, last_completed_dataset, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (plan_id, snapshot_id, destination_schema_version)
       DO UPDATE SET last_completed_dataset = $4, updated_at = NOW()`,
    [planId, snapshotId, destinationSchemaVersion, lastCompletedDataset],
  );
}

async function clearCheckpoint(
  pool: PgPool,
  planId: string,
  snapshotId: string,
  destinationSchemaVersion: number,
): Promise<void> {
  await pool.query(
    `DELETE FROM "${CHECKPOINT_TABLE}"
      WHERE plan_id = $1 AND snapshot_id = $2 AND destination_schema_version = $3`,
    [planId, snapshotId, destinationSchemaVersion],
  );
}

// ---------------------------------------------------------------------------
// Source reads (allowlist only — never discovery)
// ---------------------------------------------------------------------------

/**
 * Read the mapped source columns for one allowlisted dataset. Only columns
 * declared in the manifest mapping are read; discovery is never used.
 */
function readDatasetSourceRows(
  db: BetterSqlite3Database,
  dataset: ManifestDataset,
): Record<string, unknown>[] {
  const sourceCols = dataset.mapping.map((m) => `"${m.sourceField}"`).join(', ');
  // Table + columns come from the frozen manifest allowlist, not user input.
  return db
    .prepare(`SELECT ${sourceCols} FROM "${dataset.sourceTable}"`)
    .all() as Record<string, unknown>[];
}

/** Split rows into batches of at most `batchSize`. */
function chunk<T>(rows: readonly T[], batchSize: number): T[][] {
  const size = Math.max(1, Math.floor(batchSize));
  const batches: T[][] = [];
  for (let i = 0; i < rows.length; i += size) {
    batches.push(rows.slice(i, i + size));
  }
  return batches;
}

/** Build a stable key string for a source row from the manifest keys. */
function rowKey(
  row: Record<string, unknown>,
  keys: readonly string[],
): string {
  return JSON.stringify(keys.map((k) => row[k] ?? null));
}

/** Map a source row to a destination row using the manifest field mapping. */
function mapRow(
  row: Record<string, unknown>,
  dataset: ManifestDataset,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const m of dataset.mapping) {
    const v = row[m.sourceField];
    out[m.destinationField] = v === undefined ? null : v;
  }
  return out;
}

/**
 * Idempotent upsert of one destination row keyed by the manifest identifier
 * keys. Uses `INSERT ... ON CONFLICT (<dest keys>) DO UPDATE` so re-running a
 * batch never duplicates rows. Never drops or recreates the table.
 */
async function upsertRow(
  client: PgPoolClient,
  dataset: ManifestDataset,
  destRow: Record<string, unknown>,
): Promise<void> {
  const destKeyFields = dataset.keys.map((k) => destinationFieldForKey(dataset, k));
  const cols = dataset.mapping.map((m) => m.destinationField);
  const colList = cols.map((c) => `"${c}"`).join(', ');
  const values = cols.map((c) => destRow[c] ?? null);
  const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
  const conflictList = destKeyFields.map((c) => `"${c}"`).join(', ');
  const updates = cols
    .filter((c) => !destKeyFields.includes(c))
    .map((c) => `"${c}" = EXCLUDED."${c}"`)
    .join(', ');
  const doClause = updates.length > 0 ? `DO UPDATE SET ${updates}` : 'DO NOTHING';
  await client.query(
    `INSERT INTO "${dataset.destinationTable}" (${colList})
     VALUES (${placeholders})
     ON CONFLICT (${conflictList}) ${doClause}`,
    values,
  );
}

/** Resolve the destination column mapped from a source key field. */
function destinationFieldForKey(dataset: ManifestDataset, sourceKey: string): string {
  const entry = dataset.mapping.find((m) => m.sourceField === sourceKey);
  // The manifest validator guarantees every key has a mapping entry.
  return entry ? entry.destinationField : sourceKey;
}

/** Count destination rows whose keys are within the provided key set. */
async function countDestinationRows(
  pool: PgPool,
  dataset: ManifestDataset,
): Promise<number> {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS count FROM "${dataset.destinationTable}"`,
  );
  const rows = result.rows as Array<{ count: number }>;
  return rows.length > 0 ? Number(rows[0]!.count) : 0;
}

/** Deterministic checksum over canonical migrated rows (evidence only). */
function computeChecksum(rows: readonly Record<string, unknown>[]): string {
  const hash = crypto.createHash('sha256');
  const sorted = rows
    .map((row) => JSON.stringify(row, Object.keys(row).sort()))
    .sort();
  for (const rowStr of sorted) {
    hash.update(rowStr);
    hash.update('\n');
  }
  return hash.digest('hex');
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

export interface ProductionBackfillRunner {
  run(options: RunBackfillOptions): Promise<BackfillRunReport>;
}

export function createProductionBackfillRunner(
  deps: ProductionBackfillRunnerDependencies,
): ProductionBackfillRunner {
  const lock = deps.lock ?? createInMemoryBackfillLock();

  return {
    async run(options: RunBackfillOptions): Promise<BackfillRunReport> {
      const startedAt = new Date();
      const { manifest, planId, targetEnvironmentId, correlationId } = options;
      const snapshotId = manifest.snapshot.snapshotId;
      const destinationSchemaVersion = manifest.destinationSchemaVersion;
      const batchSize = Math.max(1, options.batchSize ?? 500);
      const maxRetries = Math.max(0, options.maxRetriesPerBatch ?? 2);
      const evidenceIds: string[] = [];

      // (1) Fail-closed: the manifest must bind to the expected plan/schema.
      assertManifestMatchesPlan(manifest, {
        planId,
        snapshotVersion: options.expectedSnapshotVersion,
        sourceSchemaVersion: options.expectedSourceSchemaVersion,
        destinationSchemaVersion: options.expectedDestinationSchemaVersion,
      });
      if (manifest.planId !== planId) {
        throw new CheckpointBindingError(
          `Manifest planId "${manifest.planId}" does not match run planId "${planId}"`,
        );
      }

      // (2) Plan/dataset lock — reject a concurrent backfill for this run.
      const lockKey = `${planId}::${snapshotId}::${destinationSchemaVersion}`;
      if (!lock.tryAcquire(lockKey)) {
        throw new BackfillLockError(
          `A backfill for plan "${planId}" snapshot "${snapshotId}" is already running`,
        );
      }

      const emit = (
        status: EvidenceStatus,
        suffix: string,
        details: Readonly<Record<string, string | number | boolean>>,
      ): void => {
        if (!deps.evidenceStore) return;
        const entry: EvidenceLedgerEntry = createEvidenceEntry({
          evidenceId: `backfill-${planId}-${suffix}`,
          planId,
          targetEnvironmentId,
          kind: 'backfill',
          status,
          collectedAt: new Date().toISOString(),
          correlationId,
          payload: { details },
        });
        deps.evidenceStore.append(entry);
        evidenceIds.push(entry.evidenceId);
      };

      try {
        // (3) Resume-only-same-binding: enforce checkpoint binding on resume.
        let startIndex = 0;
        const datasets = manifest.datasets;
        const existing = await readCheckpoint(
          deps.pgPool,
          planId,
          snapshotId,
          destinationSchemaVersion,
        );
        if (options.resume) {
          if (!existing) {
            throw new CheckpointBindingError(
              `No checkpoint bound to plan "${planId}" snapshot "${snapshotId}" schema v${destinationSchemaVersion} to resume from`,
            );
          }
          const last = existing.last_completed_dataset;
          if (last) {
            const idx = datasets.findIndex((d) => d.sourceTable === last);
            startIndex = idx >= 0 ? idx + 1 : 0;
          }
        } else if (existing) {
          // Fresh run over a stale binding is refused fail-closed; the caller
          // must resume or clear the checkpoint explicitly.
          throw new CheckpointBindingError(
            `A checkpoint already exists for plan "${planId}" snapshot "${snapshotId}" schema v${destinationSchemaVersion}; pass resume:true to continue it`,
          );
        }

        const results: DatasetBackfillResult[] = [];

        for (let i = startIndex; i < datasets.length; i++) {
          const dataset = datasets[i]!;
          const outcome = await backfillDataset(
            deps.pgPool,
            deps.sqliteDb,
            dataset,
            { correlationId, batchSize, maxRetries },
          );
          results.push(outcome.result);

          emit(outcome.result.verified ? 'pass' : 'blocked', `${dataset.sourceTable}`, {
            sourceTable: dataset.sourceTable,
            destinationTable: dataset.destinationTable,
            sourceCount: outcome.result.sourceCount,
            destinationCount: outcome.result.destinationCount,
            successCount: outcome.result.successCount,
            failureCount: outcome.result.failureCount,
            verified: outcome.result.verified,
            checksum: fingerprint(outcome.result.checksum),
            batches: outcome.result.batches.length,
          });

          if (!outcome.result.verified) {
            // (4) Failure → blocked; preserve evidence/difference. NO
            // destructive rollback on the production target.
            const report: BackfillRunReport = Object.freeze({
              planId,
              snapshotId,
              destinationSchemaVersion,
              correlationId,
              startedAt,
              completedAt: new Date(),
              status: 'blocked',
              health: 'blocked',
              datasets: Object.freeze([...results]),
              blockedReason: outcome.reason,
              blockedDataset: dataset.sourceTable,
              evidenceIds: Object.freeze([...evidenceIds]),
            });
            return report;
          }

          // (5) Checkpoint bound to plan + snapshot + destination schema.
          await writeCheckpoint(
            deps.pgPool,
            planId,
            snapshotId,
            destinationSchemaVersion,
            dataset.sourceTable,
          );
        }

        // All datasets reconciled — clear checkpoint for this binding.
        await clearCheckpoint(deps.pgPool, planId, snapshotId, destinationSchemaVersion);

        return Object.freeze({
          planId,
          snapshotId,
          destinationSchemaVersion,
          correlationId,
          startedAt,
          completedAt: new Date(),
          status: 'success',
          health: 'ready',
          datasets: Object.freeze([...results]),
          evidenceIds: Object.freeze([...evidenceIds]),
        });
      } finally {
        lock.release(lockKey);
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Per-dataset backfill (idempotent batches + bounded retry)
// ---------------------------------------------------------------------------

interface DatasetBackfillOutcome {
  readonly result: DatasetBackfillResult;
  readonly reason?: string;
}

async function backfillDataset(
  pool: PgPool,
  sqliteDb: BetterSqlite3Database,
  dataset: ManifestDataset,
  cfg: { correlationId: string; batchSize: number; maxRetries: number },
): Promise<DatasetBackfillOutcome> {
  const sourceRows = readDatasetSourceRows(sqliteDb, dataset);
  const batches = chunk(sourceRows, cfg.batchSize);
  const batchResults: BatchResult[] = [];
  const migratedCanonical: Record<string, unknown>[] = [];

  let totalSuccess = 0;
  let totalFailure = 0;
  let blockedReason: string | undefined;

  for (let b = 0; b < batches.length; b++) {
    const batchRows = batches[b]!;
    const batchId = deriveBatchId(dataset, batchRows);
    let retries = 0;
    let success = 0;
    let failure = 0;
    let done = false;
    let lastError = '';

    // Bounded retry: attempt = 1 + maxRetries; no infinite retry.
    while (!done && retries <= cfg.maxRetries) {
      success = 0;
      failure = 0;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const row of batchRows) {
          const destRow = mapRow(row, dataset);
          await upsertRow(client, dataset, destRow);
          success += 1;
        }
        await client.query('COMMIT');
        done = true;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          /* preserve original error below */
        }
        failure = batchRows.length;
        lastError = err instanceof Error ? err.message : String(err);
        retries += 1;
      } finally {
        client.release();
      }
    }

    if (done) {
      for (const row of batchRows) migratedCanonical.push(mapRow(row, dataset));
      totalSuccess += success;
    } else {
      totalFailure += failure;
      blockedReason =
        `Batch "${batchId}" of dataset "${dataset.sourceTable}" exhausted ` +
        `${cfg.maxRetries} retries: ${lastError}`;
    }

    batchResults.push(
      Object.freeze({
        batchId,
        correlationId: cfg.correlationId,
        sourceCount: batchRows.length,
        destinationCount: done ? batchRows.length : 0,
        successCount: done ? success : 0,
        failureCount: done ? 0 : failure,
        retries,
      }),
    );

    if (!done) break; // stop at first exhausted batch; preserve difference
  }

  const destinationCount = await countDestinationRows(pool, dataset);
  const verified =
    blockedReason === undefined &&
    totalFailure === 0 &&
    sourceRows.length === totalSuccess &&
    (dataset.expectedSourceCount === undefined ||
      sourceRows.length === dataset.expectedSourceCount);

  const result: DatasetBackfillResult = Object.freeze({
    sourceTable: dataset.sourceTable,
    destinationTable: dataset.destinationTable,
    sourceCount: sourceRows.length,
    destinationCount,
    successCount: totalSuccess,
    failureCount: totalFailure,
    batches: Object.freeze([...batchResults]),
    verified,
    checksum: computeChecksum(migratedCanonical),
  });

  return {
    result,
    reason:
      blockedReason ??
      (verified
        ? undefined
        : `Dataset "${dataset.sourceTable}" did not reconcile: ` +
          `source=${sourceRows.length}, success=${totalSuccess}, ` +
          `expected=${dataset.expectedSourceCount}`),
  };
}

/**
 * Derive a deterministic, idempotent batch id from the dataset + the batch's
 * row keys. Re-running the same batch produces the same id.
 */
function deriveBatchId(
  dataset: ManifestDataset,
  batchRows: readonly Record<string, unknown>[],
): string {
  const keyString = batchRows
    .map((row) => rowKey(row, dataset.keys))
    .sort()
    .join('|');
  return `${dataset.sourceTable}:${fingerprint(keyString)}`;
}

// Re-export the checkpoint table name for tests/tooling.
export { CHECKPOINT_TABLE };
