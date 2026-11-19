import { describe, expect, it } from 'vitest';

import {
  ManifestValidationError,
  createSourceSnapshot,
  createManifestDataset,
  createDataMigrationManifest,
  assertManifestMatchesPlan,
} from '../../server-v4/src/migration/dataMigrationManifest.ts';

// ---------------------------------------------------------------------------
// Fixtures / helpers
// ---------------------------------------------------------------------------

function makeSnapshot(overrides = {}) {
  return createSourceSnapshot({
    mode: 'read-only-copy',
    snapshotAt: '2026-02-01T00:00:00.000Z',
    resourceId: 'sqlite://kpi/storage',
    rawSourceLocation: 'e:/data/storage.sqlite#snap-1',
    ...overrides,
  });
}

function makeDataset(overrides = {}) {
  return createManifestDataset({
    sourceTable: 'kpi_adjustments',
    destinationTable: 'kpi_adjustments',
    inScope: true,
    keys: ['id'],
    businessFields: ['amount', 'reason'],
    mapping: [
      { sourceField: 'id', destinationField: 'id' },
      { sourceField: 'amount', destinationField: 'amount' },
      { sourceField: 'reason', destinationField: 'reason' },
    ],
    transformation: { transformationId: 'identity', version: '1.0.0' },
    expectedSourceCount: 42,
    ownership: { owner: 'team-kpi', steward: 'role-data-steward' },
    classification: 'confidential',
    ...overrides,
  });
}

function makeManifest(overrides = {}) {
  return createDataMigrationManifest({
    manifestVersion: 'm-1',
    planId: 'plan-1',
    snapshotVersion: 'snap-v1',
    sourceSchemaVersion: 12,
    destinationSchemaVersion: 12,
    snapshot: makeSnapshot(),
    datasets: [makeDataset()],
    ...overrides,
  });
}

// ---------------------------------------------------------------------------
// createSourceSnapshot
// ---------------------------------------------------------------------------

describe('createSourceSnapshot', () => {
  it('redacts the raw source location into a fingerprint', () => {
    const snap = makeSnapshot();
    expect(snap.snapshotId).toMatch(/^[0-9a-f]{24}$/);
    expect(snap.location.fingerprint).toBe(snap.snapshotId);
    // Raw location must not leak.
    expect(JSON.stringify(snap)).not.toContain('storage.sqlite');
  });

  it('is frozen', () => {
    const snap = makeSnapshot();
    expect(Object.isFrozen(snap)).toBe(true);
    expect(Object.isFrozen(snap.location)).toBe(true);
  });

  it('rejects a snapshot that is not read-only or quiesced', () => {
    expect(() => makeSnapshot({ mode: 'live' })).toThrow(ManifestValidationError);
  });

  it('accepts a quiesced snapshot', () => {
    const snap = makeSnapshot({ mode: 'quiesced' });
    expect(snap.mode).toBe('quiesced');
  });

  it('rejects a resourceId that leaks secret material', () => {
    expect(() =>
      makeSnapshot({ resourceId: 'postgres://user:pass@host/db' }),
    ).toThrow(/Redaction/);
  });
});

// ---------------------------------------------------------------------------
// createManifestDataset
// ---------------------------------------------------------------------------

describe('createManifestDataset', () => {
  it('builds a frozen, in-scope dataset', () => {
    const ds = makeDataset();
    expect(Object.isFrozen(ds)).toBe(true);
    expect(Object.isFrozen(ds.mapping)).toBe(true);
    expect(ds.inScope).toBe(true);
    expect(ds.classification).toBe('confidential');
  });

  it('rejects an internal/denied table', () => {
    expect(() => makeDataset({ sourceTable: '_migrations' })).toThrow(
      /Internal\/unknown table/,
    );
    expect(() => makeDataset({ sourceTable: 'sqlite_sequence' })).toThrow(
      ManifestValidationError,
    );
  });

  it('rejects an out-of-scope dataset', () => {
    expect(() => makeDataset({ inScope: false })).toThrow(/not in scope/);
  });

  it('requires at least one key', () => {
    expect(() => makeDataset({ keys: [] })).toThrow(/identifier key/);
  });

  it('requires at least one business field', () => {
    expect(() => makeDataset({ businessFields: [] })).toThrow(/business field/);
  });

  it('requires a non-empty mapping', () => {
    expect(() => makeDataset({ mapping: [] })).toThrow(/mapping/);
  });

  it('rejects a key with no mapping entry', () => {
    expect(() =>
      makeDataset({
        keys: ['missing_key'],
        mapping: [{ sourceField: 'id', destinationField: 'id' }],
      }),
    ).toThrow(/no mapping entry/);
  });

  it('rejects a business field with no mapping entry', () => {
    expect(() =>
      makeDataset({
        businessFields: ['ghost'],
        mapping: [{ sourceField: 'id', destinationField: 'id' }],
        keys: ['id'],
      }),
    ).toThrow(/no mapping entry/);
  });

  it('rejects a negative or non-integer expected count', () => {
    expect(() => makeDataset({ expectedSourceCount: -1 })).toThrow(
      /non-negative integer/,
    );
    expect(() => makeDataset({ expectedSourceCount: 1.5 })).toThrow(
      ManifestValidationError,
    );
  });

  it('accepts an empty (zero-row) dataset count', () => {
    const ds = makeDataset({ expectedSourceCount: 0 });
    expect(ds.expectedSourceCount).toBe(0);
  });

  it('requires an owner', () => {
    expect(() => makeDataset({ ownership: { owner: '' } })).toThrow(
      /ownership.owner/,
    );
  });

  it('rejects an invalid classification', () => {
    expect(() => makeDataset({ classification: 'top-secret' })).toThrow(
      /invalid classification/,
    );
  });
});

// ---------------------------------------------------------------------------
// createDataMigrationManifest
// ---------------------------------------------------------------------------

describe('createDataMigrationManifest', () => {
  it('builds a frozen versioned manifest', () => {
    const m = makeManifest();
    expect(Object.isFrozen(m)).toBe(true);
    expect(Object.isFrozen(m.datasets)).toBe(true);
    expect(m.planId).toBe('plan-1');
    expect(m.snapshotVersion).toBe('snap-v1');
    expect(m.sourceSchemaVersion).toBe(12);
    expect(m.destinationSchemaVersion).toBe(12);
  });

  it('requires at least one dataset', () => {
    expect(() => makeManifest({ datasets: [] })).toThrow(
      /at least one allowlisted dataset/,
    );
  });

  it('rejects duplicate source tables', () => {
    expect(() =>
      makeManifest({ datasets: [makeDataset(), makeDataset()] }),
    ).toThrow(/Duplicate source table/);
  });

  it('rejects duplicate destination tables', () => {
    expect(() =>
      makeManifest({
        datasets: [
          makeDataset({ sourceTable: 'a', destinationTable: 'dupe' }),
          makeDataset({ sourceTable: 'b', destinationTable: 'dupe' }),
        ],
      }),
    ).toThrow(/Duplicate destination table/);
  });

  it('rejects a non read-only/quiesced snapshot on the manifest', () => {
    // Bypass the snapshot builder to prove the manifest-level guard.
    const badSnapshot = { ...makeSnapshot(), mode: 'live' };
    expect(() => makeManifest({ snapshot: badSnapshot })).toThrow(
      /read-only or quiesced/,
    );
  });

  it('rejects a negative schema version', () => {
    expect(() => makeManifest({ sourceSchemaVersion: -1 })).toThrow(
      /non-negative integer/,
    );
  });

  it('rejects mismatched expected plan binding', () => {
    expect(() =>
      makeManifest({ expected: { planId: 'other-plan' } }),
    ).toThrow(/does not match expected/);
  });

  it('rejects mismatched expected schema versions', () => {
    expect(() =>
      makeManifest({ expected: { sourceSchemaVersion: 99 } }),
    ).toThrow(/does not match expected/);
    expect(() =>
      makeManifest({ expected: { destinationSchemaVersion: 99 } }),
    ).toThrow(/does not match expected/);
  });

  it('accepts a matching expected plan binding', () => {
    const m = makeManifest({
      expected: {
        planId: 'plan-1',
        snapshotVersion: 'snap-v1',
        sourceSchemaVersion: 12,
        destinationSchemaVersion: 12,
      },
    });
    expect(m.planId).toBe('plan-1');
  });
});

// ---------------------------------------------------------------------------
// assertManifestMatchesPlan
// ---------------------------------------------------------------------------

describe('assertManifestMatchesPlan', () => {
  it('returns the allowlisted source tables when valid', () => {
    const m = makeManifest({
      datasets: [
        makeDataset({ sourceTable: 'a', destinationTable: 'a' }),
        makeDataset({ sourceTable: 'b', destinationTable: 'b' }),
      ],
    });
    expect(assertManifestMatchesPlan(m, { planId: 'plan-1' })).toEqual([
      'a',
      'b',
    ]);
  });

  it('rejects a plan id mismatch', () => {
    const m = makeManifest();
    expect(() => assertManifestMatchesPlan(m, { planId: 'nope' })).toThrow(
      /does not match plan/,
    );
  });

  it('rejects snapshot/schema mismatch when supplied', () => {
    const m = makeManifest();
    expect(() =>
      assertManifestMatchesPlan(m, { planId: 'plan-1', snapshotVersion: 'x' }),
    ).toThrow(ManifestValidationError);
    expect(() =>
      assertManifestMatchesPlan(m, {
        planId: 'plan-1',
        sourceSchemaVersion: 99,
      }),
    ).toThrow(ManifestValidationError);
    expect(() =>
      assertManifestMatchesPlan(m, {
        planId: 'plan-1',
        destinationSchemaVersion: 99,
      }),
    ).toThrow(ManifestValidationError);
  });
});
