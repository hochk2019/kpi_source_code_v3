import { describe, expect, it } from 'vitest';

import {
  createReconciliationReporter,
  canonicalizeValue,
  compositeKey,
  mapDestinationRow,
} from '../../server-v4/src/migration/reconciliationReporter.ts';
import {
  createDataMigrationManifest,
  createManifestDataset,
  createSourceSnapshot,
} from '../../server-v4/src/migration/dataMigrationManifest.ts';
import { createInMemoryAuditEvidenceStore } from '../../server-v4/src/cutover/cutoverControlPlane.ts';

// ---------------------------------------------------------------------------
// Fixtures: a single-dataset manifest keyed by `id` with business fields.
// ---------------------------------------------------------------------------

const PLAN_ID = 'plan-recon-1';
const TARGET_ENV = 'target-prod-1';

function buildManifest() {
  const snapshot = createSourceSnapshot({
    mode: 'read-only-copy',
    snapshotAt: '2026-01-01T00:00:00.000Z',
    resourceId: 'sqlite-snapshot-1',
    rawSourceLocation: '/var/data/storage.sqlite#snap1',
  });
  const users = createManifestDataset({
    sourceTable: 'users',
    destinationTable: 'pg_users',
    inScope: true,
    keys: ['id'],
    businessFields: ['name', 'score'],
    mapping: [
      { sourceField: 'id', destinationField: 'user_id' },
      { sourceField: 'name', destinationField: 'full_name' },
      { sourceField: 'score', destinationField: 'kpi_score' },
    ],
    transformation: { transformationId: 'identity', version: '1' },
    expectedSourceCount: 3,
    ownership: { owner: 'team-kpi' },
    classification: 'internal',
  });
  return createDataMigrationManifest({
    manifestVersion: '1',
    planId: PLAN_ID,
    snapshotVersion: 'snap-v1',
    sourceSchemaVersion: 1,
    destinationSchemaVersion: 1,
    snapshot,
    datasets: [users],
  });
}

/** Reader over a fixed row list (rows keyed by SOURCE field names). */
function reader(rows) {
  return { readRows: () => rows };
}

/** Reader whose destination rows are keyed by DESTINATION columns, mapped back. */
function destReaderFromDestColumns(destRows) {
  return {
    readRows: (dataset) => destRows.map((r) => mapDestinationRow(r, dataset)),
  };
}

function runReconcile(sourceRows, destRows, opts = {}) {
  const manifest = buildManifest();
  const reporter = createReconciliationReporter({
    source: reader(sourceRows),
    destination: reader(destRows),
    evidenceStore: opts.store,
    now: () => new Date('2026-02-02T00:00:00.000Z'),
  });
  return reporter.run({
    planId: PLAN_ID,
    targetEnvironmentId: TARGET_ENV,
    correlationId: 'corr-1',
    manifest,
    ...opts.runOptions,
  });
}

const S = (id, name, score) => ({ id, name, score });

// ---------------------------------------------------------------------------
// Clean dataset
// ---------------------------------------------------------------------------

describe('reconciliationReporter — clean dataset', () => {
  it('reports clean + ready when source and destination match', () => {
    const rows = [S(1, 'A', 10), S(2, 'B', 20), S(3, 'C', 30)];
    const report = runReconcile(rows, [...rows]);

    expect(report.status).toBe('clean');
    expect(report.health).toBe('ready');
    const d = report.datasets[0];
    expect(d.sourceCount).toBe(3);
    expect(d.destinationCount).toBe(3);
    expect(d.missingKeyCount).toBe(0);
    expect(d.extraKeyCount).toBe(0);
    expect(d.duplicateKeyCount).toBe(0);
    expect(d.fieldMismatchCount).toBe(0);
    expect(d.discrepancies).toHaveLength(0);
    expect(d.partitions[0].checksumMatches).toBe(true);
  });

  it('is order-independent (row order does not affect clean status)', () => {
    const src = [S(1, 'A', 10), S(2, 'B', 20)];
    const dst = [S(2, 'B', 20), S(1, 'A', 10)];
    expect(runReconcile(src, dst).status).toBe('clean');
  });

  it('produces fresh reconciliation evidence for a clean run (R4.5)', () => {
    const store = createInMemoryAuditEvidenceStore();
    const rows = [S(1, 'A', 10), S(2, 'B', 20), S(3, 'C', 30)];
    const report = runReconcile(rows, [...rows], { store });

    expect(report.evidenceIds).toHaveLength(1);
    const entries = store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET_ENV });
    expect(entries).toHaveLength(1);
    expect(entries[0].kind).toBe('reconciliation');
    expect(entries[0].status).toBe('pass');
    expect(entries[0].payload.details.status).toBe('clean');
  });
});

// ---------------------------------------------------------------------------
// Missing / extra keys
// ---------------------------------------------------------------------------

describe('reconciliationReporter — missing/extra keys', () => {
  it('detects a missing key (present in source, absent in destination)', () => {
    const src = [S(1, 'A', 10), S(2, 'B', 20)];
    const dst = [S(1, 'A', 10)];
    const report = runReconcile(src, dst);

    expect(report.status).toBe('blocked');
    expect(report.health).toBe('blocked');
    const d = report.datasets[0];
    expect(d.missingKeyCount).toBe(1);
    expect(d.discrepancies.some((x) => x.kind === 'missing-key')).toBe(true);
  });

  it('detects an extra key (present in destination, absent in source)', () => {
    const src = [S(1, 'A', 10)];
    const dst = [S(1, 'A', 10), S(9, 'Z', 90)];
    const report = runReconcile(src, dst);

    expect(report.status).toBe('blocked');
    const d = report.datasets[0];
    expect(d.extraKeyCount).toBe(1);
    expect(d.discrepancies.some((x) => x.kind === 'extra-key')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Duplicate keys
// ---------------------------------------------------------------------------

describe('reconciliationReporter — duplicate keys', () => {
  it('detects duplicate keys in the source', () => {
    const src = [S(1, 'A', 10), S(1, 'A', 10), S(2, 'B', 20)];
    const dst = [S(1, 'A', 10), S(2, 'B', 20)];
    const report = runReconcile(src, dst);

    expect(report.status).toBe('blocked');
    const d = report.datasets[0];
    expect(d.duplicateKeyCount).toBeGreaterThanOrEqual(1);
    const dup = d.discrepancies.find((x) => x.kind === 'duplicate-key-source');
    expect(dup).toBeDefined();
    expect(dup.occurrences).toBe(2);
  });

  it('detects duplicate keys in the destination', () => {
    const src = [S(1, 'A', 10), S(2, 'B', 20)];
    const dst = [S(1, 'A', 10), S(2, 'B', 20), S(2, 'B', 20)];
    const report = runReconcile(src, dst);

    expect(report.status).toBe('blocked');
    const dup = report.datasets[0].discrepancies.find(
      (x) => x.kind === 'duplicate-key-destination',
    );
    expect(dup).toBeDefined();
    expect(dup.occurrences).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// Canonical business-field mismatch
// ---------------------------------------------------------------------------

describe('reconciliationReporter — field-level mismatch', () => {
  it('detects a business-field mismatch on a matched key (R4.3)', () => {
    const src = [S(1, 'A', 10), S(2, 'B', 20)];
    const dst = [S(1, 'A', 10), S(2, 'B-CHANGED', 20)];
    const report = runReconcile(src, dst);

    expect(report.status).toBe('blocked');
    const d = report.datasets[0];
    expect(d.fieldMismatchCount).toBe(1);
    const mismatch = d.discrepancies.find((x) => x.kind === 'field-mismatch');
    expect(mismatch).toBeDefined();
    expect(mismatch.field).toBe('name');
    // Redaction: fingerprints only, never raw values.
    expect(mismatch.sourceValueFingerprint).toBeDefined();
    expect(mismatch.destinationValueFingerprint).toBeDefined();
    expect(mismatch.sourceValueFingerprint).not.toBe(
      mismatch.destinationValueFingerprint,
    );
  });

  it('does not report a mismatch when only physical representation differs', () => {
    // null vs undefined canonicalize equal.
    const src = [{ id: 1, name: 'A', score: null }];
    const dst = [{ id: 1, name: 'A', score: undefined }];
    expect(runReconcile(src, dst).status).toBe('clean');
  });

  it('detects a numeric business-field mismatch', () => {
    const src = [S(1, 'A', 10)];
    const dst = [S(1, 'A', 999)];
    const report = runReconcile(src, dst);
    const mismatch = report.datasets[0].discrepancies.find(
      (x) => x.kind === 'field-mismatch',
    );
    expect(mismatch.field).toBe('score');
  });
});

// ---------------------------------------------------------------------------
// Redaction: discrepancies never carry raw values
// ---------------------------------------------------------------------------

describe('reconciliationReporter — redaction', () => {
  it('never stores raw key or business values in discrepancies', () => {
    const src = [{ id: 'SECRET-KEY', name: 'raw-secret-name', score: 1 }];
    const dst = [{ id: 'SECRET-KEY', name: 'other', score: 1 }];
    const report = runReconcile(src, dst);
    const serialized = JSON.stringify(report.datasets[0].discrepancies);
    expect(serialized).not.toContain('SECRET-KEY');
    expect(serialized).not.toContain('raw-secret-name');
  });

  it('bounds retained discrepancies by maxDiscrepancySamples', () => {
    const src = Array.from({ length: 10 }, (_, i) => S(i, `n${i}`, i));
    const dst = [];
    const report = runReconcile(src, dst, {
      runOptions: { maxDiscrepancySamples: 3 },
    });
    const d = report.datasets[0];
    expect(d.missingKeyCount).toBe(10);
    expect(d.discrepancies.length).toBe(3);
    expect(d.discrepanciesTruncated).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Partition checksums + destination mapping helper
// ---------------------------------------------------------------------------

describe('reconciliationReporter — partitions and mapping', () => {
  it('compares per-partition checksums when a partitioner is supplied', () => {
    const manifest = buildManifest();
    const src = [S(1, 'A', 10), S(2, 'B', 20)];
    const dst = [S(1, 'A', 10), S(2, 'B-CHANGED', 20)];
    const reporter = createReconciliationReporter({
      source: reader(src),
      destination: reader(dst),
      partitioner: { partitionKeyOf: (row) => (row.id % 2 === 0 ? 'even' : 'odd') },
      now: () => new Date('2026-02-02T00:00:00.000Z'),
    });
    const report = reporter.run({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      correlationId: 'corr-1',
      manifest,
    });
    const d = report.datasets[0];
    expect(d.partitions.map((p) => p.partitionKey)).toEqual(['even', 'odd']);
    const even = d.partitions.find((p) => p.partitionKey === 'even');
    const odd = d.partitions.find((p) => p.partitionKey === 'odd');
    expect(odd.checksumMatches).toBe(true); // id 1 unchanged
    expect(even.checksumMatches).toBe(false); // id 2 changed
  });

  it('maps destination columns back to source fields via the manifest', () => {
    const manifest = buildManifest();
    const src = [S(1, 'A', 10)];
    const reporter = createReconciliationReporter({
      source: reader(src),
      destination: destReaderFromDestColumns([
        { user_id: 1, full_name: 'A', kpi_score: 10 },
      ]),
      now: () => new Date('2026-02-02T00:00:00.000Z'),
    });
    const report = reporter.run({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET_ENV,
      correlationId: 'corr-1',
      manifest,
    });
    expect(report.status).toBe('clean');
  });
});

// ---------------------------------------------------------------------------
// Fail-closed manifest binding + fresh report per run
// ---------------------------------------------------------------------------

describe('reconciliationReporter — fail-closed + freshness', () => {
  it('rejects a manifest whose planId does not match the run', () => {
    const manifest = buildManifest();
    const reporter = createReconciliationReporter({
      source: reader([]),
      destination: reader([]),
    });
    expect(() =>
      reporter.run({
        planId: 'other-plan',
        targetEnvironmentId: TARGET_ENV,
        correlationId: 'corr-1',
        manifest,
      }),
    ).toThrow();
  });

  it('produces a NEW report on every run (no reuse after re-run)', () => {
    const store = createInMemoryAuditEvidenceStore();
    const dirty = runReconcile([S(1, 'A', 10)], [], { store });
    expect(dirty.status).toBe('blocked');
    // Re-run after a "fix": clean, distinct evidence id, appended immutably.
    const store2 = createInMemoryAuditEvidenceStore();
    const clean = runReconcile([S(1, 'A', 10)], [S(1, 'A', 10)], { store: store2 });
    expect(clean.status).toBe('clean');
    expect(clean.evidenceIds[0]).not.toBe(dirty.evidenceIds[0]);
  });
});

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

describe('reconciliationReporter — pure helpers', () => {
  it('canonicalizeValue collapses null and undefined', () => {
    expect(canonicalizeValue(null)).toBe(canonicalizeValue(undefined));
  });

  it('compositeKey is stable across equal rows', () => {
    expect(compositeKey({ id: 1, extra: 9 }, ['id'])).toBe(
      compositeKey({ id: 1 }, ['id']),
    );
  });
});
