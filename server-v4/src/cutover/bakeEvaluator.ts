/**
 * Bake metric aggregation + evaluator for the v4 production write cutover
 * (Task 4.3). Requirements R5.2–R5.5.
 *
 * This module is ADDITIVE. It only *imports* stable contracts from
 * {@link ./dualWriteCoordinator} (DualWriteJournalEvent, DestinationProvenance,
 * BoundedRepairQueue, WriteDestination) and {@link ./cutoverControlPlane}
 * (EvidenceLedgerEntry, RolloutHealthStatus, createEvidenceEntry,
 * AuditEvidenceStore). No existing symbol signature is changed.
 *
 * Responsibilities:
 *   - Aggregate dual-write journal events + repair-queue metrics per
 *     (group, target environment): request/error counts and error ratio per
 *     destination, p50/p95/p99 latency per destination, normalized mismatch
 *     count/ratio, repair queue depth + oldest age, retry-exhaustion count,
 *     missing-telemetry count and sample size.
 *   - Apply a bake policy with per-metric thresholds AND a minimum bake
 *     duration + minimum sample size.
 *   - Fail-closed evaluation: bake is `ready` (pass) ONLY when the bake ran for
 *     the full minimum duration, collected enough samples, telemetry is
 *     complete, the repair queue converged (within depth/age bounds) and every
 *     metric is at-or-under its threshold. Any breach → `degraded` (block
 *     expansion) with an alert intent. Missing telemetry is NEVER treated as a
 *     pass; incomplete/absent data blocks the bake.
 *   - The evaluator NEVER changes a route. A pass only produces fresh evidence
 *     the control plane can later consume.
 *
 * SAFETY:
 *   - Pure and deterministic: no I/O, no real clock, no DB. The caller injects
 *     the observation window (start/now) and the aggregated events. This keeps
 *     the module unit-testable with a fake clock/telemetry.
 *   - Evidence payloads only carry counts/ratios/statuses — never business
 *     payloads (the journal events already redact those).
 */

import {
  createEvidenceEntry,
  type AuditEvidenceStore,
  type EvidenceLedgerEntry,
  type RolloutHealthStatus,
} from './cutoverControlPlane.js';
import {
  BoundedRepairQueue,
  type DualWriteJournalEvent,
  type WriteDestination,
} from './dualWriteCoordinator.js';

// ---------------------------------------------------------------------------
// Latency percentiles
// ---------------------------------------------------------------------------

/** p50 / p95 / p99 latency (ms) for one destination. */
export interface LatencyPercentiles {
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
}

/** Per-destination aggregate over the bake window. */
export interface DestinationMetrics {
  readonly destination: WriteDestination;
  /** Number of observed (telemetry-complete) attempts for this destination. */
  readonly sampleCount: number;
  /** Error count (failure or timeout) for this destination. */
  readonly errorCount: number;
  /** errorCount / sampleCount, or 0 when there are no samples. */
  readonly errorRatio: number;
  /** Requests that exhausted retries (>1 attempt AND still not success). */
  readonly retryExhaustionCount: number;
  readonly latency: LatencyPercentiles;
}

/** Full aggregation of a bake window for one (group, environment). */
export interface BakeMetrics {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly groupId: string;
  /** Total journal events considered (including telemetry-missing ones). */
  readonly totalEvents: number;
  /** Events with complete telemetry (both destination provenances present). */
  readonly sampleSize: number;
  /** Events that were missing required telemetry fields. */
  readonly missingTelemetryCount: number;
  readonly primary: DestinationMetrics;
  readonly shadow: DestinationMetrics;
  /** Normalized result mismatches (primary vs shadow) among comparable events. */
  readonly mismatchCount: number;
  /** Events for which a match/mismatch could be compared. */
  readonly comparableCount: number;
  /** mismatchCount / comparableCount, or 0 when nothing was comparable. */
  readonly mismatchRatio: number;
  /** Current repair-queue depth. */
  readonly queueDepth: number;
  /** Age (ms) of the oldest queued repair relative to `now`. */
  readonly queueOldestAgeMs: number;
  /** Elapsed bake duration in ms (now - bakeStart). */
  readonly elapsedMs: number;
}

// ---------------------------------------------------------------------------
// Percentile helper (nearest-rank, deterministic)
// ---------------------------------------------------------------------------

/**
 * Nearest-rank percentile over a sorted-or-unsorted numeric sample. `p` is a
 * fraction in [0, 1]. Empty input yields 0. The nearest-rank method is
 * deterministic and avoids interpolation ambiguity at boundaries.
 */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  if (p <= 0) return Math.min(...values);
  if (p >= 1) return Math.max(...values);
  const sorted = [...values].sort((a, b) => a - b);
  // Nearest-rank: rank = ceil(p * N), 1-based.
  const rank = Math.ceil(p * sorted.length);
  const index = Math.min(sorted.length - 1, Math.max(0, rank - 1));
  return sorted[index];
}

function latencyPercentiles(values: readonly number[]): LatencyPercentiles {
  return Object.freeze({
    p50: percentile(values, 0.5),
    p95: percentile(values, 0.95),
    p99: percentile(values, 0.99),
  });
}

// ---------------------------------------------------------------------------
// Telemetry completeness
// ---------------------------------------------------------------------------

/**
 * A journal event has complete telemetry when both destination provenances are
 * present with a defined outcome and non-negative latency, and the queue state
 * + timestamp are present. Anything missing is counted as missing telemetry and
 * excluded from the latency/error samples (but still counted in totalEvents).
 */
export function hasCompleteTelemetry(event: DualWriteJournalEvent): boolean {
  const provOk = (p: DualWriteJournalEvent['primary'] | undefined): boolean =>
    !!p &&
    (p.outcome === 'success' || p.outcome === 'failure' || p.outcome === 'timeout') &&
    typeof p.latencyMs === 'number' &&
    Number.isFinite(p.latencyMs) &&
    p.latencyMs >= 0 &&
    typeof p.attempts === 'number' &&
    p.attempts >= 1;
  return (
    provOk(event.primary) &&
    provOk(event.shadow) &&
    typeof event.timestamp === 'string' &&
    event.timestamp.length > 0 &&
    typeof event.queueState === 'string'
  );
}

// ---------------------------------------------------------------------------
// Aggregation
// ---------------------------------------------------------------------------

export interface AggregateInput {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly groupId: string;
  /** All journal events observed for this group during the bake window. */
  readonly events: readonly DualWriteJournalEvent[];
  /** Repair queue shared by the coordinator (depth/age snapshot). */
  readonly repairQueue?: BoundedRepairQueue;
  /** Explicit queue depth/age when no queue instance is available. */
  readonly queueDepth?: number;
  readonly queueOldestAgeMs?: number;
  /** ISO-8601 bake start; elapsed = now - bakeStart. */
  readonly bakeStartedAt: string;
  /** Epoch millis "now" from the injected clock. */
  readonly now: number;
}

function isError(outcome: string): boolean {
  return outcome === 'failure' || outcome === 'timeout';
}

/**
 * Aggregate journal events + queue metrics into {@link BakeMetrics}. Events
 * with missing telemetry are excluded from destination samples but counted in
 * `missingTelemetryCount` so the evaluator can fail-closed on incomplete data.
 */
export function aggregateBakeMetrics(input: AggregateInput): BakeMetrics {
  const primaryLatencies: number[] = [];
  const shadowLatencies: number[] = [];
  let primaryErrors = 0;
  let shadowErrors = 0;
  let primaryRetryExhaustion = 0;
  let shadowRetryExhaustion = 0;
  let sampleSize = 0;
  let missingTelemetryCount = 0;
  let mismatchCount = 0;
  let comparableCount = 0;

  for (const event of input.events) {
    if (event.groupId !== input.groupId) continue;
    if (!hasCompleteTelemetry(event)) {
      missingTelemetryCount += 1;
      continue;
    }
    sampleSize += 1;

    primaryLatencies.push(event.primary.latencyMs);
    shadowLatencies.push(event.shadow.latencyMs);

    if (isError(event.primary.outcome)) primaryErrors += 1;
    if (isError(event.shadow.outcome)) shadowErrors += 1;

    if (event.primary.attempts > 1 && isError(event.primary.outcome)) {
      primaryRetryExhaustion += 1;
    }
    if (event.shadow.attempts > 1 && isError(event.shadow.outcome)) {
      shadowRetryExhaustion += 1;
    }

    // A comparison is meaningful only when both destinations succeeded (a
    // failed destination has no result to compare). resultsMatch=false with a
    // mismatchClass is a genuine divergence.
    if (event.primary.outcome === 'success' && event.shadow.outcome === 'success') {
      comparableCount += 1;
      if (!event.resultsMatch) mismatchCount += 1;
    }
  }

  const queueDepth = input.repairQueue ? input.repairQueue.depth : input.queueDepth ?? 0;
  const queueOldestAgeMs = input.repairQueue
    ? input.repairQueue.oldestAgeMs(input.now)
    : input.queueOldestAgeMs ?? 0;

  const elapsedMs = Math.max(0, input.now - Date.parse(input.bakeStartedAt));

  const buildDest = (
    destination: WriteDestination,
    latencies: number[],
    errorCount: number,
    retryExhaustionCount: number,
  ): DestinationMetrics =>
    Object.freeze({
      destination,
      sampleCount: latencies.length,
      errorCount,
      errorRatio: latencies.length === 0 ? 0 : errorCount / latencies.length,
      retryExhaustionCount,
      latency: latencyPercentiles(latencies),
    });

  return Object.freeze({
    planId: input.planId,
    targetEnvironmentId: input.targetEnvironmentId,
    groupId: input.groupId,
    totalEvents: sampleSize + missingTelemetryCount,
    sampleSize,
    missingTelemetryCount,
    primary: buildDest('sqlite-primary', primaryLatencies, primaryErrors, primaryRetryExhaustion),
    shadow: buildDest('postgres-shadow', shadowLatencies, shadowErrors, shadowRetryExhaustion),
    mismatchCount,
    comparableCount,
    mismatchRatio: comparableCount === 0 ? 0 : mismatchCount / comparableCount,
    queueDepth,
    queueOldestAgeMs,
    elapsedMs,
  });
}

// ---------------------------------------------------------------------------
// Bake policy (thresholds + duration + sample size)
// ---------------------------------------------------------------------------

/**
 * Configured bake policy for a target environment. All thresholds are inclusive
 * upper bounds (a metric equal to the threshold PASSES; strictly greater
 * FAILS). Durations/counts are inclusive lower bounds (must meet or exceed).
 */
export interface BakePolicy {
  /** Minimum bake duration in ms the window must have run. */
  readonly minDurationMs: number;
  /** Minimum telemetry-complete sample size required. */
  readonly minSampleSize: number;
  /** Max allowed per-destination error ratio (inclusive). */
  readonly maxErrorRatio: number;
  /** Max allowed p95 latency (ms) per destination (inclusive). */
  readonly maxP95LatencyMs: number;
  /** Max allowed p99 latency (ms) per destination (inclusive). */
  readonly maxP99LatencyMs: number;
  /** Max allowed normalized mismatch ratio (inclusive). */
  readonly maxMismatchRatio: number;
  /** Max allowed repair-queue depth at evaluation time (inclusive). */
  readonly maxQueueDepth: number;
  /** Max allowed oldest repair-queue age in ms (inclusive). */
  readonly maxQueueAgeMs: number;
}

/** A single reason a bake failed. Codes are stable for alerting/audit. */
export type BakeBreachCode =
  | 'insufficient-duration'
  | 'insufficient-samples'
  | 'missing-telemetry'
  | 'error-ratio-exceeded'
  | 'p95-latency-exceeded'
  | 'p99-latency-exceeded'
  | 'mismatch-ratio-exceeded'
  | 'queue-depth-exceeded'
  | 'queue-age-exceeded';

export interface BakeBreach {
  readonly code: BakeBreachCode;
  /** Which destination the breach applies to, when destination-specific. */
  readonly destination?: WriteDestination;
  readonly observed: number;
  readonly threshold: number;
}

/** Whether the evaluator wants an alert raised (breach => true). */
export interface BakeEvaluation {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly groupId: string;
  /** True only when every condition passed and telemetry was complete. */
  readonly pass: boolean;
  /** `ready` on pass; `degraded` on any breach (fail-closed). */
  readonly health: RolloutHealthStatus;
  readonly breaches: readonly BakeBreach[];
  /** True when an alert intent should be emitted (== !pass). */
  readonly alert: boolean;
  readonly metrics: BakeMetrics;
}

// ---------------------------------------------------------------------------
// Evaluator
// ---------------------------------------------------------------------------

/**
 * Evaluate aggregated bake metrics against a policy. Fail-closed: any unmet
 * condition (short duration, too few samples, ANY missing telemetry, a metric
 * over threshold, or an unconverged queue) yields `pass=false`, `degraded` and
 * an alert. Boundary equality (observed === threshold) PASSES.
 *
 * The evaluator NEVER mutates routing state; it only reports a verdict.
 */
export function evaluateBake(metrics: BakeMetrics, policy: BakePolicy): BakeEvaluation {
  const breaches: BakeBreach[] = [];

  // Duration gate.
  if (metrics.elapsedMs < policy.minDurationMs) {
    breaches.push({
      code: 'insufficient-duration',
      observed: metrics.elapsedMs,
      threshold: policy.minDurationMs,
    });
  }

  // Sample-size gate.
  if (metrics.sampleSize < policy.minSampleSize) {
    breaches.push({
      code: 'insufficient-samples',
      observed: metrics.sampleSize,
      threshold: policy.minSampleSize,
    });
  }

  // Missing telemetry is NEVER a pass — any gap blocks the bake.
  if (metrics.missingTelemetryCount > 0) {
    breaches.push({
      code: 'missing-telemetry',
      observed: metrics.missingTelemetryCount,
      threshold: 0,
    });
  }

  // Per-destination error ratio + latency.
  for (const dest of [metrics.primary, metrics.shadow]) {
    if (dest.errorRatio > policy.maxErrorRatio) {
      breaches.push({
        code: 'error-ratio-exceeded',
        destination: dest.destination,
        observed: dest.errorRatio,
        threshold: policy.maxErrorRatio,
      });
    }
    if (dest.latency.p95 > policy.maxP95LatencyMs) {
      breaches.push({
        code: 'p95-latency-exceeded',
        destination: dest.destination,
        observed: dest.latency.p95,
        threshold: policy.maxP95LatencyMs,
      });
    }
    if (dest.latency.p99 > policy.maxP99LatencyMs) {
      breaches.push({
        code: 'p99-latency-exceeded',
        destination: dest.destination,
        observed: dest.latency.p99,
        threshold: policy.maxP99LatencyMs,
      });
    }
  }

  // Mismatch ratio.
  if (metrics.mismatchRatio > policy.maxMismatchRatio) {
    breaches.push({
      code: 'mismatch-ratio-exceeded',
      observed: metrics.mismatchRatio,
      threshold: policy.maxMismatchRatio,
    });
  }

  // Repair-queue convergence (depth + oldest age).
  if (metrics.queueDepth > policy.maxQueueDepth) {
    breaches.push({
      code: 'queue-depth-exceeded',
      observed: metrics.queueDepth,
      threshold: policy.maxQueueDepth,
    });
  }
  if (metrics.queueOldestAgeMs > policy.maxQueueAgeMs) {
    breaches.push({
      code: 'queue-age-exceeded',
      observed: metrics.queueOldestAgeMs,
      threshold: policy.maxQueueAgeMs,
    });
  }

  const pass = breaches.length === 0;
  return Object.freeze({
    planId: metrics.planId,
    targetEnvironmentId: metrics.targetEnvironmentId,
    groupId: metrics.groupId,
    pass,
    health: pass ? ('ready' as const) : ('degraded' as const),
    breaches: Object.freeze([...breaches]),
    alert: !pass,
    metrics,
  });
}

// ---------------------------------------------------------------------------
// Aggregate + evaluate + emit evidence in one call
// ---------------------------------------------------------------------------

export interface BakeEvaluatorConfig extends AggregateInput {
  readonly policy: BakePolicy;
  /** Optional immutable audit store to append the bake evidence entry. */
  readonly evidenceStore?: AuditEvidenceStore;
  /** Evidence id; defaults to a stable per-group id. */
  readonly evidenceId?: string;
  /** ISO-8601 collection timestamp for the evidence entry; defaults to now. */
  readonly collectedAt?: string;
  /** Correlation id for the evidence entry; defaults to a per-group id. */
  readonly correlationId?: string;
}

export interface BakeEvaluatorResult {
  readonly evaluation: BakeEvaluation;
  readonly evidence: EvidenceLedgerEntry;
}

/**
 * Convenience orchestration: aggregate, evaluate, and build a redacted
 * `dual-write-bake` evidence entry (status mirrors the evaluation health:
 * `pass` when ready, `degraded` on breach). Appends to the audit store when one
 * is supplied. Still performs no routing action — a pass only creates evidence.
 */
export function runBakeEvaluation(config: BakeEvaluatorConfig): BakeEvaluatorResult {
  const metrics = aggregateBakeMetrics(config);
  const evaluation = evaluateBake(metrics, config.policy);

  const collectedAt = config.collectedAt ?? new Date(config.now).toISOString();
  const evidence = createEvidenceEntry({
    evidenceId: config.evidenceId ?? `bake-${config.groupId}-${config.now}`,
    planId: config.planId,
    targetEnvironmentId: config.targetEnvironmentId,
    kind: 'dual-write-bake',
    status: evaluation.pass ? 'pass' : 'degraded',
    collectedAt,
    correlationId: config.correlationId ?? `bake-${config.groupId}`,
    payload: {
      details: {
        groupId: metrics.groupId,
        pass: evaluation.pass,
        health: evaluation.health,
        alert: evaluation.alert,
        breachCount: evaluation.breaches.length,
        breachCodes: evaluation.breaches.map((b) => b.code).join(',') || 'none',
        totalEvents: metrics.totalEvents,
        sampleSize: metrics.sampleSize,
        missingTelemetryCount: metrics.missingTelemetryCount,
        elapsedMs: metrics.elapsedMs,
        primaryErrorRatio: metrics.primary.errorRatio,
        primaryP95: metrics.primary.latency.p95,
        primaryP99: metrics.primary.latency.p99,
        shadowErrorRatio: metrics.shadow.errorRatio,
        shadowP95: metrics.shadow.latency.p95,
        shadowP99: metrics.shadow.latency.p99,
        mismatchCount: metrics.mismatchCount,
        mismatchRatio: metrics.mismatchRatio,
        queueDepth: metrics.queueDepth,
        queueOldestAgeMs: metrics.queueOldestAgeMs,
      },
    },
  });

  config.evidenceStore?.append(evidence);

  return Object.freeze({ evaluation, evidence });
}
