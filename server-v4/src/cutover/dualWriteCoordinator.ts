/**
 * Dual-write coordinator for the v4 production write cutover (Task 4.2).
 *
 * This module is ADDITIVE. It only *imports* stable contracts from
 * {@link ./cutoverControlPlane} (EvidenceLedgerEntry, createEvidenceEntry,
 * RolloutHealthStatus, AuditEvidenceStore, WriteRoute) — no existing symbol
 * signature is changed.
 *
 * Responsibilities (state `dual-write-baking`):
 *   - SQLite is the PRIMARY write target: it decides request success/failure.
 *   - PostgreSQL is the SHADOW write target: it is written in parallel to be
 *     compared, but a shadow failure NEVER fails the request. It DOES, however,
 *     emit explicit partial-failure evidence/counters (never silently swallowed).
 *   - Correlation id + idempotency key per write: replaying the same
 *     idempotency key does not duplicate side effects (both destinations and
 *     the journal are deduplicated).
 *   - Timeout/retry provenance: each destination records attempts, whether a
 *     timeout occurred, and total latency.
 *   - Explicit partial-failure policy: primary success + shadow failure/timeout
 *     => request success, but `partial-failure` outcome, a repair-queue enqueue
 *     and a partial-failure counter. Primary failure => request FAILS.
 *
 * SAFETY:
 *   - No real DB / no I/O beyond the injected writer callbacks. Callers inject
 *     in-memory / production writers. This module is deterministic given an
 *     injected clock.
 *   - Journal events carry only correlation/idempotency ids, outcomes, latency,
 *     retry provenance and a normalized comparison — no raw business payload.
 *   - The repair queue is bounded; enqueue past the bound reports an overflow
 *     rather than growing without limit.
 */

import {
  createEvidenceEntry,
  type AuditEvidenceStore,
  type EvidenceLedgerEntry,
  type RolloutHealthStatus,
  type WriteRoute,
} from './cutoverControlPlane.js';

// ---------------------------------------------------------------------------
// Outcomes and provenance
// ---------------------------------------------------------------------------

/** Which destination a single write attempt targeted. */
export type WriteDestination = 'sqlite-primary' | 'postgres-shadow';

/** Result classification for a single destination write. */
export type DestinationOutcome = 'success' | 'failure' | 'timeout';

/**
 * Overall dual-write request outcome:
 *   - `success`          — both destinations succeeded.
 *   - `partial-failure`  — primary succeeded, shadow failed/timed out.
 *   - `primary-failure`  — primary failed/timed out; request FAILS.
 */
export type DualWriteOutcome = 'success' | 'partial-failure' | 'primary-failure';

/** Repair-queue state after a request is processed. */
export type RepairQueueState = 'none' | 'enqueued' | 'overflow' | 'deduplicated';

/** Timeout/retry provenance for a single destination. */
export interface DestinationProvenance {
  readonly destination: WriteDestination;
  readonly outcome: DestinationOutcome;
  /** Total attempts made (>= 1). */
  readonly attempts: number;
  /** True if at least one attempt hit the timeout budget. */
  readonly timedOut: boolean;
  /** Total latency in milliseconds across all attempts. */
  readonly latencyMs: number;
  /** Optional redacted error class (no raw messages/payloads). */
  readonly errorClass?: string;
}

/**
 * A single dual-write journal event. It carries correlation + idempotency ids,
 * both destination provenances, a normalized comparison, the queue state and
 * the resolved outcome. It NEVER carries raw business payloads.
 */
export interface DualWriteJournalEvent {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly groupId: string;
  readonly correlationId: string;
  readonly idempotencyKey: string;
  readonly operation: string;
  readonly route: WriteRoute;
  readonly outcome: DualWriteOutcome;
  readonly primary: DestinationProvenance;
  readonly shadow: DestinationProvenance;
  /** True when both destinations produced a matching normalized result. */
  readonly resultsMatch: boolean;
  /** Redacted mismatch class when results differ, else undefined. */
  readonly mismatchClass?: string;
  readonly queueState: RepairQueueState;
  /** ISO-8601 timestamp from the injected clock. */
  readonly timestamp: string;
}

/** The public result returned to a caller for one write. */
export interface DualWriteResult {
  /** True iff the request should be treated as successful (primary succeeded). */
  readonly requestSucceeded: boolean;
  readonly outcome: DualWriteOutcome;
  readonly event: DualWriteJournalEvent;
  /** True when this request was a replay of an already-processed idempotency key. */
  readonly deduplicated: boolean;
}

// ---------------------------------------------------------------------------
// Injected writer contract (fake in-memory or real store)
// ---------------------------------------------------------------------------

/** Outcome the writer reports for a single attempt. */
export interface WriteAttemptResult {
  readonly outcome: DestinationOutcome;
  /** Normalized, redacted result fingerprint for comparison (no payload). */
  readonly resultFingerprint?: string;
  /** Redacted error class when outcome is not success. */
  readonly errorClass?: string;
}

/**
 * A destination writer. Given a request it performs one write attempt and
 * reports the outcome. Retries/timeout budgets are orchestrated by the
 * coordinator, not the writer. Writers must be idempotent w.r.t. the request's
 * idempotency key (the coordinator also deduplicates at its own layer).
 */
export type DestinationWriter = (request: DualWriteRequest) => WriteAttemptResult;

/** A write request as seen by the coordinator. */
export interface DualWriteRequest {
  readonly groupId: string;
  readonly operation: string;
  readonly correlationId: string;
  /** Idempotency key; replays with the same key do not duplicate side effects. */
  readonly idempotencyKey: string;
}

/** Monotonic-ish clock returning epoch millis; injected for determinism. */
export type Clock = () => number;

// ---------------------------------------------------------------------------
// Bounded repair queue
// ---------------------------------------------------------------------------

/** An item awaiting shadow repair after a partial failure. */
export interface RepairQueueItem {
  readonly correlationId: string;
  readonly idempotencyKey: string;
  readonly groupId: string;
  readonly operation: string;
  readonly enqueuedAt: string;
  readonly shadowProvenance: DestinationProvenance;
}

/**
 * A bounded repair queue. Enqueue past `maxDepth` reports `overflow` instead of
 * growing without limit (design: "giới hạn queue"). Idempotency keys are
 * deduplicated so a replay does not enqueue twice.
 */
export class BoundedRepairQueue {
  private readonly items: RepairQueueItem[] = [];
  private readonly seen = new Set<string>();
  private readonly maxDepth: number;

  constructor(maxDepth = 1000) {
    if (maxDepth < 1) throw new Error('Repair queue maxDepth must be >= 1');
    this.maxDepth = maxDepth;
  }

  get depth(): number {
    return this.items.length;
  }

  /** Age in ms of the oldest queued item relative to `now`, else 0. */
  oldestAgeMs(now: number): number {
    const head = this.items[0];
    if (!head) return 0;
    return Math.max(0, now - Date.parse(head.enqueuedAt));
  }

  list(): readonly RepairQueueItem[] {
    return Object.freeze([...this.items]);
  }

  /**
   * Enqueue a repair item. Returns the resulting queue state:
   *   - `deduplicated` if the idempotency key is already queued,
   *   - `overflow` if the queue is full,
   *   - `enqueued` otherwise.
   */
  enqueue(item: RepairQueueItem): RepairQueueState {
    if (this.seen.has(item.idempotencyKey)) return 'deduplicated';
    if (this.items.length >= this.maxDepth) return 'overflow';
    this.items.push(Object.freeze({ ...item }));
    this.seen.add(item.idempotencyKey);
    return 'enqueued';
  }
}

// ---------------------------------------------------------------------------
// Coordinator configuration
// ---------------------------------------------------------------------------

export interface DualWriteCoordinatorConfig {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly primaryWriter: DestinationWriter;
  readonly shadowWriter: DestinationWriter;
  /** Max attempts per destination (1 = no retry). Default 1. */
  readonly maxAttempts?: number;
  /** Simulated per-attempt latency budget in ms; used for provenance. Default 5. */
  readonly attemptLatencyMs?: number;
  /** Injected clock for deterministic timestamps. */
  readonly clock: Clock;
  /** Bounded repair queue (shared across requests). */
  readonly repairQueue?: BoundedRepairQueue;
  /** Optional immutable audit store for partial-failure evidence. */
  readonly evidenceStore?: AuditEvidenceStore;
}

// ---------------------------------------------------------------------------
// Counters (partial-failure observability)
// ---------------------------------------------------------------------------

export interface DualWriteCounters {
  readonly total: number;
  readonly success: number;
  readonly partialFailure: number;
  readonly primaryFailure: number;
  readonly deduplicated: number;
  readonly shadowTimeouts: number;
  readonly mismatches: number;
}

// ---------------------------------------------------------------------------
// DualWriteCoordinator
// ---------------------------------------------------------------------------

/**
 * Coordinates a SQLite-primary + PostgreSQL-shadow write during the
 * `dual-write-baking` bake phase. Primary decides request success; shadow
 * failures produce explicit partial-failure evidence, counters and a
 * repair-queue enqueue but never fail the request.
 */
export class DualWriteCoordinator {
  private readonly cfg: Required<
    Pick<DualWriteCoordinatorConfig, 'planId' | 'targetEnvironmentId' | 'primaryWriter' | 'shadowWriter' | 'clock'>
  > & {
    maxAttempts: number;
    attemptLatencyMs: number;
    repairQueue: BoundedRepairQueue;
    evidenceStore?: AuditEvidenceStore;
  };

  private readonly processed = new Map<string, DualWriteResult>();
  private evidenceSeq = 0;
  private counters: DualWriteCounters = {
    total: 0,
    success: 0,
    partialFailure: 0,
    primaryFailure: 0,
    deduplicated: 0,
    shadowTimeouts: 0,
    mismatches: 0,
  };

  constructor(config: DualWriteCoordinatorConfig) {
    const maxAttempts = config.maxAttempts ?? 1;
    if (maxAttempts < 1) throw new Error('maxAttempts must be >= 1');
    this.cfg = {
      planId: config.planId,
      targetEnvironmentId: config.targetEnvironmentId,
      primaryWriter: config.primaryWriter,
      shadowWriter: config.shadowWriter,
      clock: config.clock,
      maxAttempts,
      attemptLatencyMs: config.attemptLatencyMs ?? 5,
      repairQueue: config.repairQueue ?? new BoundedRepairQueue(),
      evidenceStore: config.evidenceStore,
    };
  }

  getCounters(): DualWriteCounters {
    return Object.freeze({ ...this.counters });
  }

  get queue(): BoundedRepairQueue {
    return this.cfg.repairQueue;
  }

  /**
   * Execute one dual write. Ordering: primary first (it decides success), then
   * shadow. A replay of an already-processed idempotency key returns the prior
   * result without re-invoking the writers (no duplicate side effects).
   */
  write(request: DualWriteRequest): DualWriteResult {
    const prior = this.processed.get(request.idempotencyKey);
    if (prior) {
      this.counters = { ...this.counters, deduplicated: this.counters.deduplicated + 1 };
      const dedupEvent: DualWriteJournalEvent = Object.freeze({
        ...prior.event,
        queueState: 'deduplicated',
        timestamp: this.nowIso(),
      });
      return Object.freeze({ ...prior, deduplicated: true, event: dedupEvent });
    }

    // Primary is authoritative and runs first.
    const primary = this.runDestination('sqlite-primary', this.cfg.primaryWriter, request);
    const shadow = this.runDestination('postgres-shadow', this.cfg.shadowWriter, request);

    const primaryOk = primary.provenance.outcome === 'success';
    const shadowOk = shadow.provenance.outcome === 'success';

    let outcome: DualWriteOutcome;
    if (!primaryOk) outcome = 'primary-failure';
    else if (!shadowOk) outcome = 'partial-failure';
    else outcome = 'success';

    const resultsMatch =
      primaryOk && shadowOk
        ? primary.result.resultFingerprint === shadow.result.resultFingerprint
        : false;
    const mismatchClass =
      primaryOk && shadowOk && !resultsMatch ? 'result-fingerprint-divergence' : undefined;

    // Explicit partial-failure policy: enqueue a repair for the shadow so the
    // failure is never silently swallowed. Primary failures do NOT enqueue a
    // shadow repair (request failed; there is nothing to converge yet).
    let queueState: RepairQueueState = 'none';
    if (outcome === 'partial-failure') {
      queueState = this.cfg.repairQueue.enqueue({
        correlationId: request.correlationId,
        idempotencyKey: request.idempotencyKey,
        groupId: request.groupId,
        operation: request.operation,
        enqueuedAt: this.nowIso(),
        shadowProvenance: shadow.provenance,
      });
    }

    const event: DualWriteJournalEvent = Object.freeze({
      planId: this.cfg.planId,
      targetEnvironmentId: this.cfg.targetEnvironmentId,
      groupId: request.groupId,
      correlationId: request.correlationId,
      idempotencyKey: request.idempotencyKey,
      operation: request.operation,
      route: 'sqlite-dual-write' as WriteRoute,
      outcome,
      primary: primary.provenance,
      shadow: shadow.provenance,
      resultsMatch,
      mismatchClass,
      queueState,
      timestamp: this.nowIso(),
    });

    this.updateCounters(outcome, shadow.provenance, mismatchClass !== undefined);

    // Emit redacted evidence for anything that is not a clean success so the
    // partial/primary failure is observable in the immutable audit trail.
    if (outcome !== 'success') {
      this.recordEvidence(event);
    }

    const result: DualWriteResult = Object.freeze({
      requestSucceeded: primaryOk,
      outcome,
      event,
      deduplicated: false,
    });
    this.processed.set(request.idempotencyKey, result);
    return result;
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  /**
   * Run a destination with bounded retries. Retries on `failure`/`timeout` up
   * to `maxAttempts`; stops early on `success`. Latency accrues per attempt so
   * the provenance reflects real retry cost.
   */
  private runDestination(
    destination: WriteDestination,
    writer: DestinationWriter,
    request: DualWriteRequest,
  ): { provenance: DestinationProvenance; result: WriteAttemptResult } {
    let attempts = 0;
    let timedOut = false;
    let latencyMs = 0;
    let last: WriteAttemptResult = { outcome: 'failure' };

    while (attempts < this.cfg.maxAttempts) {
      attempts += 1;
      latencyMs += this.cfg.attemptLatencyMs;
      last = writer(request);
      if (last.outcome === 'timeout') timedOut = true;
      if (last.outcome === 'success') break;
    }

    const provenance: DestinationProvenance = Object.freeze({
      destination,
      outcome: last.outcome,
      attempts,
      timedOut,
      latencyMs,
      errorClass: last.outcome === 'success' ? undefined : last.errorClass,
    });
    return { provenance, result: last };
  }

  private updateCounters(
    outcome: DualWriteOutcome,
    shadow: DestinationProvenance,
    mismatch: boolean,
  ): void {
    this.counters = {
      total: this.counters.total + 1,
      success: this.counters.success + (outcome === 'success' ? 1 : 0),
      partialFailure: this.counters.partialFailure + (outcome === 'partial-failure' ? 1 : 0),
      primaryFailure: this.counters.primaryFailure + (outcome === 'primary-failure' ? 1 : 0),
      deduplicated: this.counters.deduplicated,
      shadowTimeouts: this.counters.shadowTimeouts + (shadow.timedOut ? 1 : 0),
      mismatches: this.counters.mismatches + (mismatch ? 1 : 0),
    };
  }

  private recordEvidence(event: DualWriteJournalEvent): void {
    const store = this.cfg.evidenceStore;
    if (!store) return;
    const health: RolloutHealthStatus =
      event.outcome === 'primary-failure' ? 'blocked' : 'degraded';
    const entry: EvidenceLedgerEntry = createEvidenceEntry({
      evidenceId: `dw-bake-${event.groupId}-${event.idempotencyKey}-${this.evidenceSeq++}`,
      planId: this.cfg.planId,
      targetEnvironmentId: this.cfg.targetEnvironmentId,
      kind: 'dual-write-bake',
      status: health,
      collectedAt: event.timestamp,
      correlationId: event.correlationId,
      payload: {
        details: {
          groupId: event.groupId,
          operation: event.operation,
          outcome: event.outcome,
          primaryOutcome: event.primary.outcome,
          primaryAttempts: event.primary.attempts,
          primaryTimedOut: event.primary.timedOut,
          primaryLatencyMs: event.primary.latencyMs,
          shadowOutcome: event.shadow.outcome,
          shadowAttempts: event.shadow.attempts,
          shadowTimedOut: event.shadow.timedOut,
          shadowLatencyMs: event.shadow.latencyMs,
          resultsMatch: event.resultsMatch,
          mismatchClass: event.mismatchClass ?? 'none',
          queueState: event.queueState,
        },
      },
    });
    store.append(entry);
  }

  private nowIso(): string {
    return new Date(this.cfg.clock()).toISOString();
  }
}
