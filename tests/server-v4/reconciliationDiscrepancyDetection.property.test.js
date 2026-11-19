import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  createReconciliationReporter,
} from '../../server-v4/src/migration/reconciliationReporter.ts';
import {
  createDataMigrationManifest,
  createManifestDataset,
  createSourceSnapshot,
} from '../../server-v4/src/migration/dataMigrationManifest.ts';
import { createInMemoryAuditEvidenceStore } from '../../server-v4/src/cutover/cutoverControlPlane.ts';

/**
 * Property 5: Reconciliation phát hiện mọi sai khác trong scope.
 *
 * "For all cặp dữ liệu source/destination canonical trong một migration scope,
 *  reconciliation SHALL kiểm tra count, tập khóa định danh và business values
 *  đã khai báo; for any missing row, key mismatch hoặc business-value mismatch,
 *  health SHALL là `blocked` với discrepancy traceable, còn dataset sạch SHALL
 *  đủ điều kiện tạo reconciliation evidence mới."
 *
 * Validates: Requirements 4.3, 4.4, 4.5
 *
 * Bất biến được chứng minh (>= 100 iterations, fake in-memory readers thuần,
 * KHÔNG DB thật / secret thật):
 *   - Với mọi cặp (source, destination) trong scope manifest, reporter phát
 *     hiện ĐÚNG LOẠI + ĐÚNG SỐ LƯỢNG mỗi discrepancy: missing-key, extra-key,
 *     duplicate-key-source/destination và field-mismatch.
 *   - Report clean ⟺ source và destination khớp hoàn toàn trên keys +
 *     business fields (không mutation nào áp dụng).
 *   - Bất kỳ mismatch nào ⇒ status `blocked` + health `blocked`.
 *   - Discrepancy được redacted: không lộ raw key/business value.
 *   - Report luôn fresh: mỗi run tạo runId + evidenceId mới, không tái dùng.
 */

const NUM_RUNS = 200;

const PLAN_ID = 'plan-recon-p5';
const TARGET_ENV = 'target-prod-p5';

/**
 * Structural tokens that legitimately appear in the redacted discrepancy JSON:
 *   - schema field names surfaced as metadata (`"field":"name"` / `"score"`)
 *   - discrepancy metadata object keys
 *   - discrepancy `kind` literals
 * A generated business value that happens to equal one of these is a structural
 * token match, not a raw-value leak, so the redaction assertion skips it.
 */
const RESERVED_TOKENS = new Set([
  // business field names (surfaced as `field` metadata)
  'name',
  'score',
  // discrepancy metadata object keys
  'kind',
  'keyFingerprint',
  'field',
  'sourceValueFingerprint',
  'destinationValueFingerprint',
  'occurrences',
  // discrepancy kind literals
  'missing-key',
  'extra-key',
  'field-mismatch',
  'duplicate-key-source',
  'duplicate-key-destination',
]);

// ---------------------------------------------------------------------------
// Manifest: single dataset keyed by `id` with two business fields.
// ---------------------------------------------------------------------------

function buildManifest() {
  const snapshot = createSourceSnapshot({
    mode: 'read-only-copy',
    snapshotAt: '2026-01-01T00:00:00.000Z',
    resourceId: 'sqlite-snapshot-p5',
    rawSourceLocation: '/var/data/storage.sqlite#snap-p5',
  });
  const dataset = createManifestDataset({
    sourceTable: 'kpi_rows',
    destinationTable: 'pg_kpi_rows',
    inScope: true,
    keys: ['id'],
    businessFields: ['name', 'score'],
    mapping: [
      { sourceField: 'id', destinationField: 'row_id' },
      { sourceField: 'name', destinationField: 'row_name' },
      { sourceField: 'score', destinationField: 'row_score' },
    ],
    transformation: { transformationId: 'identity', version: '1' },
    expectedSourceCount: 0,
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
    datasets: [dataset],
  });
}

/** Reader over a fixed row list (rows keyed by SOURCE field names). */
function reader(rows) {
  return { readRows: () => rows };
}

function runReconcile(sourceRows, destRows, store) {
  const manifest = buildManifest();
  const reporter = createReconciliationReporter({
    source: reader(sourceRows),
    destination: reader(destRows),
    evidenceStore: store,
    now: () => new Date('2026-02-02T00:00:00.000Z'),
  });
  return reporter.run({
    planId: PLAN_ID,
    targetEnvironmentId: TARGET_ENV,
    correlationId: 'corr-p5',
    manifest,
  });
}

// ---------------------------------------------------------------------------
// Generators — base rows + controlled mutations
// ---------------------------------------------------------------------------

const nameArb = fc.string({ maxLength: 10 });
const scoreArb = fc.integer({ min: -1000, max: 1000 });

/** A base set of rows with UNIQUE ids so the "clean" baseline is unambiguous. */
const baseRowsArb = fc
  .uniqueArray(fc.integer({ min: 1, max: 500 }), { minLength: 1, maxLength: 12 })
  .chain((ids) =>
    fc
      .tuple(
        fc.array(nameArb, { minLength: ids.length, maxLength: ids.length }),
        fc.array(scoreArb, { minLength: ids.length, maxLength: ids.length }),
      )
      .map(([names, scores]) =>
        ids.map((id, i) => ({ id, name: names[i], score: scores[i] })),
      ),
  );

/**
 * A controlled mutation plan. Counts are bounded by the base row set at apply
 * time. `newKeyCount` inserts brand-new ids into destination (extra-key).
 */
const mutationArb = fc.record({
  missing: fc.nat({ max: 5 }), // drop this many keys from destination
  fieldChanges: fc.nat({ max: 5 }), // change a business field on this many matched keys
  dupSource: fc.nat({ max: 3 }), // duplicate this many source keys
  dupDest: fc.nat({ max: 3 }), // duplicate this many destination keys
  extra: fc.nat({ max: 5 }), // add this many brand-new keys to destination
  // which business field to mutate for each field change
  fieldPick: fc.array(fc.constantFrom('name', 'score'), { maxLength: 5 }),
});

// A value guaranteed to differ from the original for the chosen field.
function mutateField(row, field, salt) {
  if (field === 'name') {
    return { ...row, name: `${row.name}\u2764CHANGED-${salt}` };
  }
  // score: pick a value guaranteed distinct from the original.
  return { ...row, score: row.score + 100000 + salt };
}

/**
 * Apply the mutation plan to a base row set, producing (source, destination)
 * plus the EXACT expected discrepancy counts.
 */
function applyMutations(base, mut) {
  const source = base.map((r) => ({ ...r }));
  let dest = base.map((r) => ({ ...r }));

  const n = base.length;
  const missing = Math.min(mut.missing, n);
  // Field changes only apply to keys that remain present in destination.
  const remainingForFieldChange = n - missing;
  const fieldChanges = Math.min(mut.fieldChanges, remainingForFieldChange);
  const dupSource = Math.min(mut.dupSource, n);
  const dupDest = Math.min(mut.dupDest, Math.max(0, n - missing));

  // 1) Missing keys: drop the last `missing` base keys from destination.
  //    (Take from the tail so the head stays available for field-changes.)
  const missingIds = new Set(base.slice(n - missing).map((r) => r.id));
  dest = dest.filter((r) => !missingIds.has(r.id));

  // 2) Field changes: mutate a business field on the first `fieldChanges`
  //    destination rows that are NOT dropped. Each such row yields exactly one
  //    field-mismatch discrepancy.
  let changed = 0;
  const changedIds = new Set();
  for (let i = 0; i < dest.length && changed < fieldChanges; i += 1) {
    const field = mut.fieldPick[changed] ?? 'name';
    dest[i] = mutateField(dest[i], field, changed + 1);
    changedIds.add(dest[i].id);
    changed += 1;
  }

  // 3) Duplicate source keys: append duplicates of the first `dupSource` base
  //    rows into the source. `dupSource <= n` and base ids are unique, so each
  //    duplicated id is DISTINCT => exactly `dupSource` duplicate-key-source
  //    entries (the reporter counts one entry per duplicated KEY, not per row).
  for (let i = 0; i < dupSource; i += 1) {
    source.push({ ...base[i] });
  }

  // 4) Duplicate destination keys: append ONE duplicate for each of the first
  //    `dupDest` still-present, un-field-changed destination rows. Each key is
  //    duplicated at most once so the count of DISTINCT duplicated keys equals
  //    `dupDestApplied`. Duplicating a field-changed row would still hash to
  //    that row's (mutated) value, so skip those to isolate the duplicate
  //    signal from the field-mismatch signal.
  let dupDestApplied = 0;
  const dupDestSeen = new Set();
  for (let i = 0; i < dest.length && dupDestApplied < dupDest; i += 1) {
    const id = dest[i].id;
    if (changedIds.has(id)) continue; // keep counts crisp vs field-mismatch
    if (dupDestSeen.has(id)) continue; // duplicate each key at most once
    dupDestSeen.add(id);
    dest.push({ ...dest[i] });
    dupDestApplied += 1;
  }

  // 5) Extra keys: brand-new ids not present in source.
  const usedIds = new Set(base.map((r) => r.id));
  let extraApplied = 0;
  let nextId = 1000;
  while (extraApplied < mut.extra) {
    while (usedIds.has(nextId)) nextId += 1;
    usedIds.add(nextId);
    dest.push({ id: nextId, name: `x${nextId}`, score: nextId });
    nextId += 1;
    extraApplied += 1;
  }

  return {
    source,
    dest,
    expected: {
      missingKeyCount: missing,
      extraKeyCount: mut.extra,
      // reporter counts one duplicate-key entry per duplicated key (source + dest)
      duplicateKeyCount: dupSource + dupDestApplied,
      fieldMismatchCount: fieldChanges,
    },
  };
}

const scenarioArb = fc
  .tuple(baseRowsArb, mutationArb)
  .map(([base, mut]) => ({ base, ...applyMutations(base, mut) }));

// ---------------------------------------------------------------------------
// Property
// ---------------------------------------------------------------------------

describe('Property 5: Reconciliation phát hiện mọi sai khác trong scope', () => {
  it('detects the exact kind + count of every discrepancy; clean iff identical; redacted; fresh', () => {
    fc.assert(
      fc.property(scenarioArb, (scenario) => {
        const { base, source, dest, expected } = scenario;
        const store = createInMemoryAuditEvidenceStore();
        const report = runReconcile(source, dest, store);
        const d = report.datasets[0];

        const hasAnyMismatch =
          expected.missingKeyCount > 0 ||
          expected.extraKeyCount > 0 ||
          expected.duplicateKeyCount > 0 ||
          expected.fieldMismatchCount > 0;

        // (1) Exact discrepancy counts per class.
        expect(d.missingKeyCount).toBe(expected.missingKeyCount);
        expect(d.extraKeyCount).toBe(expected.extraKeyCount);
        expect(d.duplicateKeyCount).toBe(expected.duplicateKeyCount);
        expect(d.fieldMismatchCount).toBe(expected.fieldMismatchCount);

        // (2) Clean iff no mutation applied; any mismatch => blocked health.
        if (hasAnyMismatch) {
          expect(report.status).toBe('blocked');
          expect(report.health).toBe('blocked');
          expect(d.status).toBe('blocked');
        } else {
          expect(report.status).toBe('clean');
          expect(report.health).toBe('ready');
          expect(d.status).toBe('clean');
          // clean baseline: source and dest must be identical up to order
          expect(source.length).toBe(base.length);
          expect(dest.length).toBe(base.length);
        }

        // (3) Discrepancy traceability: each retained discrepancy carries a key
        //     fingerprint, and the right classes are present when expected.
        const kinds = new Set(d.discrepancies.map((x) => x.kind));
        if (!d.discrepanciesTruncated) {
          if (expected.missingKeyCount > 0) expect(kinds.has('missing-key')).toBe(true);
          if (expected.extraKeyCount > 0) expect(kinds.has('extra-key')).toBe(true);
          if (expected.fieldMismatchCount > 0) {
            expect(kinds.has('field-mismatch')).toBe(true);
          }
        }
        for (const disc of d.discrepancies) {
          expect(typeof disc.keyFingerprint).toBe('string');
          expect(disc.keyFingerprint.length).toBeGreaterThan(0);
          if (disc.kind === 'field-mismatch') {
            expect(disc.field === 'name' || disc.field === 'score').toBe(true);
            expect(typeof disc.sourceValueFingerprint).toBe('string');
            expect(typeof disc.destinationValueFingerprint).toBe('string');
            expect(disc.sourceValueFingerprint).not.toBe(
              disc.destinationValueFingerprint,
            );
          }
        }

        // (4) Redaction: no raw key or business value leaks into discrepancies.
        //
        // The redacted discrepancy JSON legitimately contains STRUCTURAL tokens
        // (schema field names + discrepancy metadata keys/kind literals). A
        // fast-check-generated business value that happens to equal one of those
        // tokens (e.g. name === "name") is NOT a raw-value leak: it appears as a
        // reserved structural token, not as leaked business data. Skip those to
        // avoid false-positives while still asserting real redaction for every
        // other value.
        const serialized = JSON.stringify(d.discrepancies);
        for (const row of source) {
          // raw id/name/score never appear verbatim in the redacted output
          if (String(row.id).length >= 3 && !RESERVED_TOKENS.has(String(row.id))) {
            expect(serialized).not.toContain(`"${row.id}"`);
          }
          if (row.name && row.name.length >= 4 && !RESERVED_TOKENS.has(row.name)) {
            // So trên giá trị đã redact, không trên chuỗi JSON: tên như `"nam`
            // trùng khung JSON `"name"` là dương tính giả. Fingerprint là hex,
            // nên tên toàn hex chỉ kiểm tra bằng-nhau để tránh khớp ngẫu nhiên.
            const redactedValues = d.discrepancies.flatMap((disc) =>
              Object.entries(disc)
                .filter(([k]) => k !== 'kind' && k !== 'field')
                .map(([, v]) => String(v)),
            );
            const allHex = /^[0-9a-f]+$/.test(row.name);
            for (const value of redactedValues) {
              if (allHex) expect(value).not.toBe(row.name);
              else expect(value).not.toContain(row.name);
            }
          }
        }

        // (5) Freshness: a fresh runId + evidence id every run.
        expect(typeof report.runId).toBe('string');
        expect(report.runId.length).toBeGreaterThan(0);
        expect(report.evidenceIds).toHaveLength(1);
        const entries = store.list({
          planId: PLAN_ID,
          targetEnvironmentId: TARGET_ENV,
        });
        expect(entries).toHaveLength(1);
        expect(entries[0].kind).toBe('reconciliation');
        expect(entries[0].status).toBe(hasAnyMismatch ? 'blocked' : 'pass');
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('re-running the same scenario yields a NEW report/evidence id (no reuse)', () => {
    const src = [{ id: 1, name: 'A', score: 10 }];
    const first = runReconcile(src, [], createInMemoryAuditEvidenceStore());
    const second = runReconcile(src, [], createInMemoryAuditEvidenceStore());
    expect(first.status).toBe('blocked');
    expect(second.status).toBe('blocked');
    expect(first.runId).not.toBe(second.runId);
    expect(first.evidenceIds[0]).not.toBe(second.evidenceIds[0]);
  });
});
