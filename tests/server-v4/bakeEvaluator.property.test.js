import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  aggregateBakeMetrics,
  evaluateBake,
  hasCompleteTelemetry,
} from '../../server-v4/src/cutover/bakeEvaluator.ts';

/**
 * Property 7: Bake chỉ pass khi toàn bộ ngưỡng đạt (Task 4.5).
 *
 * Validates: Requirements 5.3, 5.4, 5.5
 *
 * Bất biến (fail-closed): bake pass (`ready`) KHI VÀ CHỈ KHI mọi điều kiện đạt:
 *   - elapsed >= minDurationMs (đủ thời lượng)
 *   - sampleSize >= minSampleSize (đủ mẫu)
 *   - missingTelemetryCount === 0 (telemetry đầy đủ — KHÔNG BAO GIỜ pass khi thiếu)
 *   - errorRatio / p95 / p99 / mismatchRatio <= threshold (boundary equality PASS)
 *   - queueDepth / queueOldestAgeMs <= bound
 * Bất kỳ điều kiện fail → pass=false, health='degraded', alert=true (block promotion).
 * Evaluator KHÔNG đổi route (module thuần, chỉ trả verdict + metrics).
 *
 * Chiến lược:
 *   - Sinh chuỗi DualWriteJournalEvent (latency/outcome/telemetry-đầy-đủ-hay-thiếu),
 *     queue depth/age, elapsed duration (qua now - bakeStart) và policy thresholds.
 *   - Tính "oracle" độc lập bằng aggregate + so sánh trực tiếp từng điều kiện,
 *     rồi khẳng định pass ⟺ oracle. Không so trùng token cấu trúc.
 *   - Timestamp luôn dựng từ fc.integer + new Date(ms).toISOString() để tránh flake.
 */

const NUM_RUNS = 200;

const BAKE_START_MS = Date.UTC(2026, 1, 1, 0, 0, 0); // 2026-02-01T00:00:00.000Z
const BAKE_STARTED_AT = new Date(BAKE_START_MS).toISOString();
const PLAN_ID = 'plan-a';
const ENV_ID = 'env-prod';
const GROUP_ID = 'auth';

const OUTCOME = fc.constantFrom('success', 'failure', 'timeout');

/** A destination provenance with complete telemetry. */
const provenanceArb = (destination) =>
  fc.record({
    outcome: OUTCOME,
    attempts: fc.integer({ min: 1, max: 4 }),
    latencyMs: fc.integer({ min: 0, max: 400 }),
  }).map(({ outcome, attempts, latencyMs }) =>
    Object.freeze({
      destination,
      outcome,
      attempts,
      timedOut: outcome === 'timeout',
      latencyMs,
    }),
  );

/**
 * A journal event. `complete` decides whether telemetry is intact. When
 * incomplete, we drop one provenance so hasCompleteTelemetry() is false —
 * exercising the "missing telemetry NEVER passes" invariant.
 */
const eventArb = fc
  .record({
    complete: fc.boolean(),
    primary: provenanceArb('sqlite-primary'),
    shadow: provenanceArb('postgres-shadow'),
    resultsMatch: fc.boolean(),
    dropShadow: fc.boolean(),
    tsOffsetMs: fc.integer({ min: 0, max: 60_000 }),
    // Occasionally emit an event for a different group; it must be ignored.
    otherGroup: fc.boolean(),
  })
  .map((r) => {
    const base = {
      planId: PLAN_ID,
      targetEnvironmentId: ENV_ID,
      groupId: r.otherGroup ? 'billing' : GROUP_ID,
      correlationId: 'corr',
      idempotencyKey: 'idem',
      operation: 'upsert',
      route: 'sqlite-dual-write',
      outcome: 'success',
      primary: r.primary,
      shadow: r.shadow,
      resultsMatch: r.resultsMatch,
      mismatchClass: r.resultsMatch ? undefined : 'divergence',
      queueState: 'none',
      timestamp: new Date(BAKE_START_MS + r.tsOffsetMs).toISOString(),
    };
    if (r.complete) return base;
    // Break telemetry: drop a provenance (undefined) so completeness fails.
    return r.dropShadow ? { ...base, shadow: undefined } : { ...base, primary: undefined };
  });

const policyArb = fc.record({
  minDurationMs: fc.integer({ min: 0, max: 120_000 }),
  minSampleSize: fc.integer({ min: 0, max: 20 }),
  maxErrorRatio: fc.double({ min: 0, max: 1, noNaN: true }),
  maxP95LatencyMs: fc.integer({ min: 0, max: 400 }),
  maxP99LatencyMs: fc.integer({ min: 0, max: 400 }),
  maxMismatchRatio: fc.double({ min: 0, max: 1, noNaN: true }),
  maxQueueDepth: fc.integer({ min: 0, max: 50 }),
  maxQueueAgeMs: fc.integer({ min: 0, max: 120_000 }),
});

const scenarioArb = fc.record({
  events: fc.array(eventArb, { minLength: 0, maxLength: 25 }),
  queueDepth: fc.integer({ min: 0, max: 60 }),
  queueOldestAgeMs: fc.integer({ min: 0, max: 150_000 }),
  elapsedMs: fc.integer({ min: 0, max: 150_000 }),
  policy: policyArb,
});

function buildInput(scenario) {
  return {
    planId: PLAN_ID,
    targetEnvironmentId: ENV_ID,
    groupId: GROUP_ID,
    events: scenario.events,
    queueDepth: scenario.queueDepth,
    queueOldestAgeMs: scenario.queueOldestAgeMs,
    bakeStartedAt: BAKE_STARTED_AT,
    now: BAKE_START_MS + scenario.elapsedMs,
  };
}

/**
 * Independent oracle: recompute the pass decision straight from the aggregated
 * metrics. This intentionally mirrors the spec conditions (not the source's
 * breach list) so the test cross-checks intent, not implementation shape.
 */
function oraclePass(metrics, policy) {
  const conditions = [
    metrics.elapsedMs >= policy.minDurationMs,
    metrics.sampleSize >= policy.minSampleSize,
    metrics.missingTelemetryCount === 0,
    metrics.primary.errorRatio <= policy.maxErrorRatio,
    metrics.shadow.errorRatio <= policy.maxErrorRatio,
    metrics.primary.latency.p95 <= policy.maxP95LatencyMs,
    metrics.shadow.latency.p95 <= policy.maxP95LatencyMs,
    metrics.primary.latency.p99 <= policy.maxP99LatencyMs,
    metrics.shadow.latency.p99 <= policy.maxP99LatencyMs,
    metrics.mismatchRatio <= policy.maxMismatchRatio,
    metrics.queueDepth <= policy.maxQueueDepth,
    metrics.queueOldestAgeMs <= policy.maxQueueAgeMs,
  ];
  return conditions.every(Boolean);
}

describe('Property 7 — bake pass ⟺ every threshold met (fail-closed)', () => {
  it('pass ⟺ all conditions met; breach → degraded + alert; never mutates metrics identity', () => {
    fc.assert(
      fc.property(scenarioArb, (scenario) => {
        const input = buildInput(scenario);
        const metrics = aggregateBakeMetrics(input);
        const result = evaluateBake(metrics, scenario.policy);

        // pass ⟺ independent oracle over the same aggregated metrics.
        expect(result.pass).toBe(oraclePass(metrics, scenario.policy));

        // Fail-closed coupling: health/alert are fully determined by pass.
        if (result.pass) {
          expect(result.health).toBe('ready');
          expect(result.alert).toBe(false);
          expect(result.breaches).toHaveLength(0);
        } else {
          expect(result.health).toBe('degraded');
          expect(result.alert).toBe(true);
          expect(result.breaches.length).toBeGreaterThan(0);
        }

        // Evaluator carries the same metrics through; it does not fabricate a route.
        expect(result.metrics).toBe(metrics);
        expect('route' in result).toBe(false);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('missing telemetry NEVER passes, even under the most permissive policy', () => {
    // Every event has a full-window duration and satisfies all numeric bounds,
    // but at least one event has broken telemetry — the bake must fail-closed.
    const permissive = {
      minDurationMs: 0,
      minSampleSize: 0,
      maxErrorRatio: 1,
      maxP95LatencyMs: Number.MAX_SAFE_INTEGER,
      maxP99LatencyMs: Number.MAX_SAFE_INTEGER,
      maxMismatchRatio: 1,
      maxQueueDepth: Number.MAX_SAFE_INTEGER,
      maxQueueAgeMs: Number.MAX_SAFE_INTEGER,
    };
    fc.assert(
      fc.property(
        fc.array(eventArb, { minLength: 0, maxLength: 20 }),
        fc.boolean(),
        (events, dropShadow) => {
          const broken = dropShadow
            ? { ...makeHealthyEvent(0), shadow: undefined }
            : { ...makeHealthyEvent(0), primary: undefined };
          const all = [...events.filter((e) => e.groupId === GROUP_ID), broken];
          // Precondition sanity: the broken event is indeed missing telemetry.
          fc.pre(!hasCompleteTelemetry(broken));
          const metrics = aggregateBakeMetrics({
            ...buildInput({
              events: all,
              queueDepth: 0,
              queueOldestAgeMs: 0,
              elapsedMs: 120_000,
            }),
          });
          expect(metrics.missingTelemetryCount).toBeGreaterThan(0);
          const result = evaluateBake(metrics, permissive);
          expect(result.pass).toBe(false);
          expect(result.health).toBe('degraded');
          expect(result.breaches.map((b) => b.code)).toContain('missing-telemetry');
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('each condition is load-bearing: knocking out any single condition flips a pass to a fail', () => {
    // Start from a scenario that PASSES (tight-but-satisfied policy), then push
    // exactly one condition past its bound and assert the bake now fails.
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 50 }), { minLength: 5, maxLength: 15 }),
        fc.integer({ min: 0, max: 9 }),
        (latencies, knockout) => {
          const events = latencies.map((lat, i) => makeHealthyEvent(i, lat));
          const metrics = aggregateBakeMetrics(
            buildInput({
              events,
              queueDepth: 2,
              queueOldestAgeMs: 5_000,
              elapsedMs: 120_000,
            }),
          );

          // A policy that exactly satisfies every condition (boundary equality).
          const base = {
            minDurationMs: metrics.elapsedMs,
            minSampleSize: metrics.sampleSize,
            maxErrorRatio: Math.max(metrics.primary.errorRatio, metrics.shadow.errorRatio),
            maxP95LatencyMs: Math.max(metrics.primary.latency.p95, metrics.shadow.latency.p95),
            maxP99LatencyMs: Math.max(metrics.primary.latency.p99, metrics.shadow.latency.p99),
            maxMismatchRatio: metrics.mismatchRatio,
            maxQueueDepth: metrics.queueDepth,
            maxQueueAgeMs: metrics.queueOldestAgeMs,
          };

          // Boundary equality must PASS.
          expect(evaluateBake(metrics, base).pass).toBe(true);

          // Now knock out exactly one condition and require a fail.
          const knocked = { ...base };
          switch (knockout) {
            case 0:
              knocked.minDurationMs = metrics.elapsedMs + 1;
              break;
            case 1:
              knocked.minSampleSize = metrics.sampleSize + 1;
              break;
            case 2:
              knocked.maxErrorRatio = base.maxErrorRatio - 0.0001;
              break;
            case 3:
              knocked.maxP95LatencyMs = base.maxP95LatencyMs - 1;
              break;
            case 4:
              knocked.maxP99LatencyMs = base.maxP99LatencyMs - 1;
              break;
            case 5:
              knocked.maxMismatchRatio = base.maxMismatchRatio - 0.0001;
              break;
            case 6:
              knocked.maxQueueDepth = metrics.queueDepth - 1;
              break;
            case 7:
              knocked.maxQueueAgeMs = metrics.queueOldestAgeMs - 1;
              break;
            case 8:
            case 9:
            default:
              // No-op knockouts collapse to a still-satisfied policy; skip them
              // by only asserting when the knockout actually tightens a bound.
              break;
          }

          // Determine whether the knockout truly tightened below the observed
          // value. Only then must the bake fail (avoid vacuous assertions when
          // e.g. errorRatio is already 0 and subtracting yields a negative bound
          // that is still >= observed only if observed is 0).
          const tightened = oraclePass(metrics, knocked) === false;
          if (knockout <= 7 && tightened) {
            const result = evaluateBake(metrics, knocked);
            expect(result.pass).toBe(false);
            expect(result.health).toBe('degraded');
            expect(result.alert).toBe(true);
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});

/** A single healthy, telemetry-complete event with both destinations succeeding. */
function makeHealthyEvent(i, latencyMs = 5) {
  return {
    planId: PLAN_ID,
    targetEnvironmentId: ENV_ID,
    groupId: GROUP_ID,
    correlationId: `corr-${i}`,
    idempotencyKey: `idem-${i}`,
    operation: 'upsert',
    route: 'sqlite-dual-write',
    outcome: 'success',
    primary: Object.freeze({
      destination: 'sqlite-primary',
      outcome: 'success',
      attempts: 1,
      timedOut: false,
      latencyMs,
    }),
    shadow: Object.freeze({
      destination: 'postgres-shadow',
      outcome: 'success',
      attempts: 1,
      timedOut: false,
      latencyMs,
    }),
    resultsMatch: true,
    mismatchClass: undefined,
    queueState: 'none',
    timestamp: new Date(BAKE_START_MS + i).toISOString(),
  };
}
