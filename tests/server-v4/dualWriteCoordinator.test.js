import { describe, expect, it } from 'vitest';

import { createInMemoryAuditEvidenceStore } from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import {
  BoundedRepairQueue,
  DualWriteCoordinator,
} from '../../server-v4/src/cutover/dualWriteCoordinator.ts';

// ---------------------------------------------------------------------------
// Fixtures / fakes (in-memory writers — NO real DB)
// ---------------------------------------------------------------------------

/**
 * A scripted fake writer: yields the next queued attempt result per call, or a
 * default. Records how many times it was invoked so we can assert
 * dedup / retry behaviour precisely.
 */
function makeWriter(script = []) {
  const queue = [...script];
  const writer = () => {
    writer.calls += 1;
    return queue.length > 0 ? queue.shift() : { outcome: 'success', resultFingerprint: 'fp' };
  };
  writer.calls = 0;
  return writer;
}

function fixedClock(startMs = Date.parse('2026-02-01T00:00:00.000Z'), stepMs = 1000) {
  let t = startMs;
  return () => {
    const now = t;
    t += stepMs;
    return now;
  };
}

function makeCoordinator(overrides = {}) {
  const store = overrides.evidenceStore ?? createInMemoryAuditEvidenceStore();
  const queue = overrides.repairQueue ?? new BoundedRepairQueue(overrides.maxDepth ?? 1000);
  const coordinator = new DualWriteCoordinator({
    planId: 'plan-a',
    targetEnvironmentId: 'env-prod',
    primaryWriter: overrides.primaryWriter ?? makeWriter(),
    shadowWriter: overrides.shadowWriter ?? makeWriter(),
    maxAttempts: overrides.maxAttempts ?? 1,
    clock: overrides.clock ?? fixedClock(),
    repairQueue: queue,
    evidenceStore: store,
  });
  return { coordinator, store, queue };
}

function request(overrides = {}) {
  return {
    groupId: 'auth',
    operation: 'upsert',
    correlationId: 'corr-1',
    idempotencyKey: 'idem-1',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Success / success
// ---------------------------------------------------------------------------

describe('DualWriteCoordinator — both succeed', () => {
  it('marks request success and enqueues nothing', () => {
    const { coordinator, queue, store } = makeCoordinator();
    const res = coordinator.write(request());

    expect(res.requestSucceeded).toBe(true);
    expect(res.outcome).toBe('success');
    expect(res.event.route).toBe('sqlite-dual-write');
    expect(res.event.queueState).toBe('none');
    expect(res.event.resultsMatch).toBe(true);
    expect(queue.depth).toBe(0);
    // No evidence recorded on a clean success.
    expect(store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' })).toHaveLength(0);
  });

  it('flags a mismatch when fingerprints diverge but still succeeds', () => {
    const { coordinator } = makeCoordinator({
      primaryWriter: makeWriter([{ outcome: 'success', resultFingerprint: 'A' }]),
      shadowWriter: makeWriter([{ outcome: 'success', resultFingerprint: 'B' }]),
    });
    const res = coordinator.write(request());
    expect(res.outcome).toBe('success');
    expect(res.requestSucceeded).toBe(true);
    expect(res.event.resultsMatch).toBe(false);
    expect(res.event.mismatchClass).toBe('result-fingerprint-divergence');
    expect(coordinator.getCounters().mismatches).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Partial failure (shadow) — request still succeeds, evidence + queue emitted
// ---------------------------------------------------------------------------

describe('DualWriteCoordinator — shadow partial failure', () => {
  it('keeps request success but enqueues repair and records evidence', () => {
    const { coordinator, queue, store } = makeCoordinator({
      shadowWriter: makeWriter([{ outcome: 'failure', errorClass: 'conn-reset' }]),
    });
    const res = coordinator.write(request());

    expect(res.requestSucceeded).toBe(true);
    expect(res.outcome).toBe('partial-failure');
    expect(res.event.queueState).toBe('enqueued');
    expect(res.event.shadow.outcome).toBe('failure');
    expect(res.event.shadow.errorClass).toBe('conn-reset');
    expect(queue.depth).toBe(1);

    const entries = store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' });
    expect(entries).toHaveLength(1);
    expect(entries[0].kind).toBe('dual-write-bake');
    expect(entries[0].status).toBe('degraded');
    expect(entries[0].payload.details.outcome).toBe('partial-failure');
    expect(coordinator.getCounters().partialFailure).toBe(1);
  });

  it('records shadow timeout provenance', () => {
    const { coordinator } = makeCoordinator({
      shadowWriter: makeWriter([{ outcome: 'timeout', errorClass: 'deadline' }]),
    });
    const res = coordinator.write(request());
    expect(res.outcome).toBe('partial-failure');
    expect(res.event.shadow.timedOut).toBe(true);
    expect(coordinator.getCounters().shadowTimeouts).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Primary failure — request FAILS
// ---------------------------------------------------------------------------

describe('DualWriteCoordinator — primary failure', () => {
  it('fails the request and does not enqueue a shadow repair', () => {
    const { coordinator, queue, store } = makeCoordinator({
      primaryWriter: makeWriter([{ outcome: 'failure', errorClass: 'disk-full' }]),
    });
    const res = coordinator.write(request());

    expect(res.requestSucceeded).toBe(false);
    expect(res.outcome).toBe('primary-failure');
    expect(res.event.queueState).toBe('none');
    expect(queue.depth).toBe(0);

    const entries = store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' });
    expect(entries).toHaveLength(1);
    expect(entries[0].status).toBe('blocked');
    expect(coordinator.getCounters().primaryFailure).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Retry / timeout provenance
// ---------------------------------------------------------------------------

describe('DualWriteCoordinator — retry provenance', () => {
  it('retries the shadow up to maxAttempts and records attempts + latency', () => {
    const shadowWriter = makeWriter([
      { outcome: 'timeout', errorClass: 'deadline' },
      { outcome: 'success', resultFingerprint: 'fp' },
    ]);
    const { coordinator } = makeCoordinator({ shadowWriter, maxAttempts: 3 });
    const res = coordinator.write(request());

    expect(res.outcome).toBe('success');
    expect(res.event.shadow.attempts).toBe(2);
    expect(res.event.shadow.timedOut).toBe(true);
    expect(res.event.shadow.latencyMs).toBe(10); // 2 attempts * default 5ms
    expect(shadowWriter.calls).toBe(2);
  });

  it('stops retrying after the first success', () => {
    const primaryWriter = makeWriter([{ outcome: 'success', resultFingerprint: 'fp' }]);
    const { coordinator } = makeCoordinator({ primaryWriter, maxAttempts: 3 });
    coordinator.write(request());
    expect(primaryWriter.calls).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Idempotency — replay does not duplicate side effects
// ---------------------------------------------------------------------------

describe('DualWriteCoordinator — idempotency', () => {
  it('does not re-invoke writers or re-enqueue on replay', () => {
    const primaryWriter = makeWriter();
    const shadowWriter = makeWriter([{ outcome: 'failure', errorClass: 'x' }]);
    const { coordinator, queue } = makeCoordinator({ primaryWriter, shadowWriter });

    const first = coordinator.write(request());
    expect(first.deduplicated).toBe(false);
    expect(queue.depth).toBe(1);

    const replay = coordinator.write(request());
    expect(replay.deduplicated).toBe(true);
    expect(replay.event.queueState).toBe('deduplicated');
    // Writers not called again.
    expect(primaryWriter.calls).toBe(1);
    expect(shadowWriter.calls).toBe(1);
    // Queue not grown.
    expect(queue.depth).toBe(1);
    expect(coordinator.getCounters().deduplicated).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Bounded repair queue
// ---------------------------------------------------------------------------

describe('BoundedRepairQueue', () => {
  it('reports overflow past maxDepth instead of growing unbounded', () => {
    const { coordinator, queue } = makeCoordinator({
      maxDepth: 1,
      shadowWriter: () => ({ outcome: 'failure', errorClass: 'x' }),
    });
    const r1 = coordinator.write(request({ idempotencyKey: 'k1', correlationId: 'c1' }));
    const r2 = coordinator.write(request({ idempotencyKey: 'k2', correlationId: 'c2' }));

    expect(r1.event.queueState).toBe('enqueued');
    expect(r2.event.queueState).toBe('overflow');
    expect(queue.depth).toBe(1);
  });

  it('tracks oldest item age from a clock', () => {
    const queue = new BoundedRepairQueue(10);
    expect(queue.oldestAgeMs(1000)).toBe(0);
    queue.enqueue({
      correlationId: 'c',
      idempotencyKey: 'k',
      groupId: 'auth',
      operation: 'upsert',
      enqueuedAt: new Date(1000).toISOString(),
      shadowProvenance: {
        destination: 'postgres-shadow',
        outcome: 'failure',
        attempts: 1,
        timedOut: false,
        latencyMs: 5,
      },
    });
    expect(queue.oldestAgeMs(6000)).toBe(5000);
  });
});
