import { describe, expect, it } from 'vitest';

import { createInMemoryAuditEvidenceStore } from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import { BoundedRepairQueue } from '../../server-v4/src/cutover/dualWriteCoordinator.ts';
import {
  aggregateBakeMetrics,
  evaluateBake,
  hasCompleteTelemetry,
  percentile,
  runBakeEvaluation,
} from '../../server-v4/src/cutover/bakeEvaluator.ts';

// ---------------------------------------------------------------------------
// Fixtures (pure, no I/O — a fake clock is just a number)
// ---------------------------------------------------------------------------

const BAKE_START = '2026-02-01T00:00:00.000Z';
const BAKE_START_MS = Date.parse(BAKE_START);

const DEFAULT_PRIMARY = {
  destination: 'sqlite-primary',
  outcome: 'success',
  attempts: 1,
  timedOut: false,
  latencyMs: 5,
};
const DEFAULT_SHADOW = {
  destination: 'postgres-shadow',
  outcome: 'success',
  attempts: 1,
  timedOut: false,
  latencyMs: 7,
};

/**
 * Build a journal event with complete telemetry by default. Passing
 * `primary`/`shadow` as an object merges over the defaults; passing them as
 * `undefined` (via the `hasOwnProperty` check) drops the provenance entirely so
 * tests can simulate missing telemetry.
 */
function event(overrides = {}) {
  const hasPrimary = Object.prototype.hasOwnProperty.call(overrides, 'primary');
  const hasShadow = Object.prototype.hasOwnProperty.call(overrides, 'shadow');
  const { primary: primaryOverride, shadow: shadowOverride, ...rest } = overrides;

  const primary = hasPrimary
    ? primaryOverride && { ...DEFAULT_PRIMARY, ...primaryOverride }
    : { ...DEFAULT_PRIMARY };
  const shadow = hasShadow
    ? shadowOverride && { ...DEFAULT_SHADOW, ...shadowOverride }
    : { ...DEFAULT_SHADOW };

  return {
    planId: 'plan-a',
    targetEnvironmentId: 'env-prod',
    groupId: 'auth',
    correlationId: 'corr-1',
    idempotencyKey: 'idem-1',
    operation: 'upsert',
    route: 'sqlite-dual-write',
    outcome: 'success',
    primary,
    shadow,
    resultsMatch: true,
    mismatchClass: undefined,
    queueState: 'none',
    timestamp: '2026-02-01T00:00:01.000Z',
    ...rest,
  };
}

/** A permissive policy that passes when metrics are healthy. */
function policy(overrides = {}) {
  return {
    minDurationMs: 60_000,
    minSampleSize: 5,
    maxErrorRatio: 0.05,
    maxP95LatencyMs: 100,
    maxP99LatencyMs: 200,
    maxMismatchRatio: 0.01,
    maxQueueDepth: 10,
    maxQueueAgeMs: 30_000,
    ...overrides,
  };
}

function aggregateInput(overrides = {}) {
  return {
    planId: 'plan-a',
    targetEnvironmentId: 'env-prod',
    groupId: 'auth',
    events: [],
    bakeStartedAt: BAKE_START,
    now: BAKE_START_MS + 120_000,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// percentile
// ---------------------------------------------------------------------------

describe('percentile (nearest-rank)', () => {
  it('returns 0 for an empty sample', () => {
    expect(percentile([], 0.5)).toBe(0);
  });

  it('returns min/max at the boundaries', () => {
    const v = [10, 20, 30, 40];
    expect(percentile(v, 0)).toBe(10);
    expect(percentile(v, 1)).toBe(40);
  });

  it('computes p50/p95/p99 by nearest rank', () => {
    const v = Array.from({ length: 100 }, (_, i) => i + 1); // 1..100
    expect(percentile(v, 0.5)).toBe(50);
    expect(percentile(v, 0.95)).toBe(95);
    expect(percentile(v, 0.99)).toBe(99);
  });

  it('is order-independent', () => {
    expect(percentile([40, 10, 30, 20], 0.5)).toBe(percentile([10, 20, 30, 40], 0.5));
  });
});

// ---------------------------------------------------------------------------
// hasCompleteTelemetry
// ---------------------------------------------------------------------------

describe('hasCompleteTelemetry', () => {
  it('accepts a fully-populated event', () => {
    expect(hasCompleteTelemetry(event())).toBe(true);
  });

  it('rejects an event missing a shadow provenance', () => {
    expect(hasCompleteTelemetry(event({ shadow: undefined }))).toBe(false);
  });

  it('rejects negative or non-finite latency', () => {
    expect(hasCompleteTelemetry(event({ primary: { latencyMs: -1 } }))).toBe(false);
    expect(hasCompleteTelemetry(event({ primary: { latencyMs: Number.NaN } }))).toBe(false);
  });

  it('rejects an unknown outcome', () => {
    expect(hasCompleteTelemetry(event({ shadow: { outcome: 'weird' } }))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// aggregateBakeMetrics
// ---------------------------------------------------------------------------

describe('aggregateBakeMetrics', () => {
  it('aggregates latency percentiles, error ratio and mismatch ratio', () => {
    const events = [];
    // 10 healthy events with primary latency 1..10, shadow 2..11.
    for (let i = 1; i <= 10; i += 1) {
      events.push(
        event({
          idempotencyKey: `idem-${i}`,
          primary: { latencyMs: i },
          shadow: { latencyMs: i + 1 },
        }),
      );
    }
    // one shadow error
    events.push(
      event({
        idempotencyKey: 'idem-err',
        outcome: 'partial-failure',
        shadow: { outcome: 'failure', latencyMs: 12 },
        resultsMatch: false,
      }),
    );
    // one comparable mismatch (both success but results differ)
    events.push(
      event({
        idempotencyKey: 'idem-mm',
        primary: { latencyMs: 3 },
        shadow: { latencyMs: 3 },
        resultsMatch: false,
        mismatchClass: 'result-fingerprint-divergence',
      }),
    );

    const m = aggregateBakeMetrics(aggregateInput({ events }));

    expect(m.sampleSize).toBe(12);
    expect(m.missingTelemetryCount).toBe(0);
    expect(m.primary.errorCount).toBe(0);
    expect(m.shadow.errorCount).toBe(1);
    expect(m.shadow.errorRatio).toBeCloseTo(1 / 12, 10);
    // comparable = both-success events = 11 (all except the shadow-failure)
    expect(m.comparableCount).toBe(11);
    expect(m.mismatchCount).toBe(1);
    expect(m.mismatchRatio).toBeCloseTo(1 / 11, 10);
    expect(m.primary.latency.p50).toBeGreaterThan(0);
  });

  it('counts missing telemetry separately and excludes it from samples', () => {
    const events = [
      event({ idempotencyKey: 'ok-1' }),
      event({ idempotencyKey: 'bad-1', shadow: undefined }),
      event({ idempotencyKey: 'bad-2', primary: { latencyMs: -5 } }),
    ];
    const m = aggregateBakeMetrics(aggregateInput({ events }));
    expect(m.sampleSize).toBe(1);
    expect(m.missingTelemetryCount).toBe(2);
    expect(m.totalEvents).toBe(3);
  });

  it('ignores events from other groups', () => {
    const events = [event({ idempotencyKey: 'a', groupId: 'auth' }), event({ idempotencyKey: 'b', groupId: 'billing' })];
    const m = aggregateBakeMetrics(aggregateInput({ events, groupId: 'auth' }));
    expect(m.sampleSize).toBe(1);
  });

  it('reads queue depth/age from an injected BoundedRepairQueue', () => {
    const queue = new BoundedRepairQueue(10);
    queue.enqueue({
      correlationId: 'c',
      idempotencyKey: 'k',
      groupId: 'auth',
      operation: 'upsert',
      enqueuedAt: '2026-02-01T00:00:00.000Z',
      shadowProvenance: {
        destination: 'postgres-shadow',
        outcome: 'failure',
        attempts: 1,
        timedOut: false,
        latencyMs: 5,
      },
    });
    const now = BAKE_START_MS + 5_000;
    const m = aggregateBakeMetrics(aggregateInput({ events: [], repairQueue: queue, now }));
    expect(m.queueDepth).toBe(1);
    expect(m.queueOldestAgeMs).toBe(5_000);
  });

  it('counts retry exhaustion', () => {
    const events = [
      event({ idempotencyKey: 'r', shadow: { outcome: 'timeout', attempts: 3, timedOut: true, latencyMs: 15 } }),
    ];
    const m = aggregateBakeMetrics(aggregateInput({ events }));
    expect(m.shadow.retryExhaustionCount).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// evaluateBake — pass, boundaries, fail-closed
// ---------------------------------------------------------------------------

function healthyMetrics(overrides = {}) {
  const events = [];
  for (let i = 0; i < 8; i += 1) {
    events.push(event({ idempotencyKey: `idem-${i}`, primary: { latencyMs: 5 }, shadow: { latencyMs: 7 } }));
  }
  return aggregateBakeMetrics(aggregateInput({ events, now: BAKE_START_MS + 120_000, ...overrides }));
}

describe('evaluateBake — pass', () => {
  it('passes and is ready when all conditions are met', () => {
    const result = evaluateBake(healthyMetrics(), policy());
    expect(result.pass).toBe(true);
    expect(result.health).toBe('ready');
    expect(result.alert).toBe(false);
    expect(result.breaches).toHaveLength(0);
  });

  it('passes at exact threshold equality (boundary inclusive)', () => {
    const m = healthyMetrics();
    // Set thresholds exactly equal to observed values.
    const p = policy({
      minDurationMs: m.elapsedMs,
      minSampleSize: m.sampleSize,
      maxErrorRatio: m.shadow.errorRatio,
      maxP95LatencyMs: Math.max(m.primary.latency.p95, m.shadow.latency.p95),
      maxP99LatencyMs: Math.max(m.primary.latency.p99, m.shadow.latency.p99),
      maxMismatchRatio: m.mismatchRatio,
      maxQueueDepth: m.queueDepth,
      maxQueueAgeMs: m.queueOldestAgeMs,
    });
    const result = evaluateBake(m, p);
    expect(result.pass).toBe(true);
  });
});

describe('evaluateBake — fail-closed', () => {
  it('fails when duration is insufficient', () => {
    const m = healthyMetrics({ now: BAKE_START_MS + 1_000 });
    const result = evaluateBake(m, policy());
    expect(result.pass).toBe(false);
    expect(result.health).toBe('degraded');
    expect(result.alert).toBe(true);
    expect(result.breaches.map((b) => b.code)).toContain('insufficient-duration');
  });

  it('fails when sample size is insufficient', () => {
    const m = healthyMetrics();
    const result = evaluateBake(m, policy({ minSampleSize: 100 }));
    expect(result.pass).toBe(false);
    expect(result.breaches.map((b) => b.code)).toContain('insufficient-samples');
  });

  it('NEVER passes when telemetry is missing', () => {
    const events = [];
    for (let i = 0; i < 8; i += 1) events.push(event({ idempotencyKey: `ok-${i}` }));
    events.push(event({ idempotencyKey: 'missing', shadow: undefined }));
    const m = aggregateBakeMetrics(aggregateInput({ events }));
    // Even with a very permissive policy, missing telemetry blocks the pass.
    const result = evaluateBake(m, policy({ minSampleSize: 1 }));
    expect(result.pass).toBe(false);
    expect(result.breaches.map((b) => b.code)).toContain('missing-telemetry');
  });

  it('fails when error ratio exceeds threshold', () => {
    const events = [];
    for (let i = 0; i < 4; i += 1) events.push(event({ idempotencyKey: `ok-${i}` }));
    for (let i = 0; i < 4; i += 1) {
      events.push(event({ idempotencyKey: `err-${i}`, outcome: 'partial-failure', shadow: { outcome: 'failure', latencyMs: 9 }, resultsMatch: false }));
    }
    const m = aggregateBakeMetrics(aggregateInput({ events }));
    const result = evaluateBake(m, policy({ maxErrorRatio: 0.1 }));
    expect(result.pass).toBe(false);
    const breach = result.breaches.find((b) => b.code === 'error-ratio-exceeded');
    expect(breach).toBeDefined();
    expect(breach.destination).toBe('postgres-shadow');
  });

  it('fails when p95/p99 latency exceeds threshold', () => {
    const events = [];
    for (let i = 0; i < 10; i += 1) {
      events.push(event({ idempotencyKey: `slow-${i}`, shadow: { latencyMs: 500 } }));
    }
    const m = aggregateBakeMetrics(aggregateInput({ events }));
    const result = evaluateBake(m, policy());
    const codes = result.breaches.map((b) => b.code);
    expect(codes).toContain('p95-latency-exceeded');
    expect(codes).toContain('p99-latency-exceeded');
  });

  it('fails when mismatch ratio exceeds threshold', () => {
    const events = [];
    for (let i = 0; i < 10; i += 1) {
      events.push(event({ idempotencyKey: `mm-${i}`, resultsMatch: false, mismatchClass: 'divergence' }));
    }
    const m = aggregateBakeMetrics(aggregateInput({ events }));
    const result = evaluateBake(m, policy());
    expect(result.breaches.map((b) => b.code)).toContain('mismatch-ratio-exceeded');
  });

  it('fails when queue depth or age is over the bound', () => {
    const m = healthyMetrics({ queueDepth: 50, queueOldestAgeMs: 999_999 });
    const result = evaluateBake(m, policy());
    const codes = result.breaches.map((b) => b.code);
    expect(codes).toContain('queue-depth-exceeded');
    expect(codes).toContain('queue-age-exceeded');
  });
});

// ---------------------------------------------------------------------------
// runBakeEvaluation — evidence emission (no routing)
// ---------------------------------------------------------------------------

describe('runBakeEvaluation', () => {
  it('emits a passing dual-write-bake evidence entry when healthy', () => {
    const store = createInMemoryAuditEvidenceStore();
    const events = [];
    for (let i = 0; i < 8; i += 1) events.push(event({ idempotencyKey: `ev-${i}` }));
    const { evaluation, evidence } = runBakeEvaluation({
      ...aggregateInput({ events }),
      policy: policy(),
      evidenceStore: store,
      collectedAt: '2026-02-01T00:03:00.000Z',
    });
    expect(evaluation.pass).toBe(true);
    expect(evidence.kind).toBe('dual-write-bake');
    expect(evidence.status).toBe('pass');
    const stored = store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' });
    expect(stored).toHaveLength(1);
    expect(stored[0].payload.details.pass).toBe(true);
  });

  it('emits a degraded evidence entry on breach and never mutates routing', () => {
    const store = createInMemoryAuditEvidenceStore();
    const { evaluation, evidence } = runBakeEvaluation({
      ...aggregateInput({ events: [], now: BAKE_START_MS + 1_000 }),
      policy: policy(),
      evidenceStore: store,
    });
    expect(evaluation.pass).toBe(false);
    expect(evaluation.health).toBe('degraded');
    expect(evidence.status).toBe('degraded');
    // Evidence records the verdict but there is no route field to mutate.
    expect(evidence.payload.details.breachCount).toBeGreaterThan(0);
  });
});
