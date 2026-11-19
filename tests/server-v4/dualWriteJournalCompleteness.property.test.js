import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import { createInMemoryAuditEvidenceStore } from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import {
  BoundedRepairQueue,
  DualWriteCoordinator,
} from '../../server-v4/src/cutover/dualWriteCoordinator.ts';

/**
 * Property 6: Dual-write journal đầy đủ theo request.
 *
 * "For any request ghi v4 hợp lệ trong group đang bake, journal SHALL lưu cùng
 *  correlation ID, outcome và latency của cả SQLite lẫn PostgreSQL, cùng
 *  normalized comparison và queue state; không event nào được gán sang group
 *  khác."
 *
 * **Validates: Requirements 5.1, 5.2**
 *
 * Bất biến được chứng minh (>= 100 iterations, fake in-memory writers + injected
 * clock, KHÔNG DB thật / secret thật):
 *   1. Mỗi write request tạo ĐÚNG MỘT journal event đầy đủ trường: planId,
 *      targetEnvironmentId, groupId, correlationId, idempotencyKey, operation,
 *      route, outcome, primary/shadow provenance (attempts/timedOut/latencyMs),
 *      resultsMatch/mismatchClass, queueState, timestamp — và KHÔNG bao giờ
 *      gán sang group/plan/env khác request đầu vào.
 *   2. Outcome đúng theo cặp (primary, shadow):
 *        - primary fail/timeout           => primary-failure (request FAIL, không enqueue)
 *        - primary ok + shadow fail/timeout => partial-failure (request OK + enqueue/overflow/dedup)
 *        - cả hai ok                       => success (không enqueue)
 *   3. Replay cùng idempotencyKey => deduplicated: writer KHÔNG bị gọi lại,
 *      queue KHÔNG nhân đôi, event.queueState === 'deduplicated'.
 *   4. Counters khớp với chuỗi request thực tế.
 *   5. Journal KHÔNG chứa raw business payload (chỉ ids/outcome/latency/fingerprint class).
 */

const NUM_RUNS = 200;

const GROUPS = ['auth', 'teams', 'kpi-rules', 'declarations', 'reporting-projections'];
const OPERATIONS = ['upsert', 'update', 'delete', 'create', 'import'];
const OUTCOMES = ['success', 'failure', 'timeout'];

// Các key/field mà một journal event hợp lệ được phép chứa. Dùng để chốt
// "không lộ payload nghiệp vụ": bất kỳ field lạ nào sẽ làm test fail.
const ALLOWED_EVENT_KEYS = new Set([
  'planId',
  'targetEnvironmentId',
  'groupId',
  'correlationId',
  'idempotencyKey',
  'operation',
  'route',
  'outcome',
  'primary',
  'shadow',
  'resultsMatch',
  'mismatchClass',
  'queueState',
  'timestamp',
]);

const ALLOWED_PROVENANCE_KEYS = new Set([
  'destination',
  'outcome',
  'attempts',
  'timedOut',
  'latencyMs',
  'errorClass',
]);

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

// Id an toàn (không rỗng, chỉ chữ-số) — tránh ký tự lạ gây nhiễu assertion.
const idString = fc
  .string({ minLength: 1, maxLength: 10 })
  .map((s) => s.replace(/[^a-zA-Z0-9]/g, 'x'))
  .filter((s) => s.length > 0);

// Kịch bản 1 đích: chuỗi kết quả cho từng attempt. maxAttempts được truyền
// riêng; ta sinh tối đa 4 attempt-result để writer có đủ script.
const attemptResult = fc.record({
  outcome: fc.constantFrom(...OUTCOMES),
  // resultFingerprint chỉ dùng khi success; sinh nhỏ để đôi khi trùng => match.
  resultFingerprint: fc.constantFrom('fpA', 'fpB', 'fpC'),
  errorClass: fc.constantFrom('conn-reset', 'deadline', 'disk-full', 'lock'),
});

const scenario = fc.record({
  groupId: fc.constantFrom(...GROUPS),
  operation: fc.constantFrom(...OPERATIONS),
  correlationId: idString,
  idempotencyKey: idString,
  primaryScript: fc.array(attemptResult, { minLength: 1, maxLength: 4 }),
  shadowScript: fc.array(attemptResult, { minLength: 1, maxLength: 4 }),
  // replay lại request này ngay sau đó?
  replay: fc.boolean(),
});

// ---------------------------------------------------------------------------
// Fake in-memory writers + injected clock
// ---------------------------------------------------------------------------

/**
 * Writer đọc theo script; hết script thì trả 'success'. Đếm số lần gọi để
 * assert dedup/retry chính xác. Mô phỏng writer nghiệp vụ nhưng KHÔNG I/O thật.
 */
function scriptedWriter(script) {
  const queue = [...script];
  const writer = () => {
    writer.calls += 1;
    const next = queue.length > 0 ? queue.shift() : { outcome: 'success', resultFingerprint: 'fpZ' };
    // Chỉ giữ các field mà WriteAttemptResult định nghĩa.
    if (next.outcome === 'success') {
      return { outcome: 'success', resultFingerprint: next.resultFingerprint };
    }
    return { outcome: next.outcome, errorClass: next.errorClass };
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

// Kết quả "cuối cùng" mà runDestination sẽ chốt cho một script + maxAttempts:
// retry trên failure/timeout, dừng sớm khi success.
function resolveDestination(script, maxAttempts) {
  let attempts = 0;
  let timedOut = false;
  let last = { outcome: 'failure' };
  const q = [...script];
  while (attempts < maxAttempts) {
    attempts += 1;
    const next = q.length > 0 ? q.shift() : { outcome: 'success', resultFingerprint: 'fpZ' };
    last = next.outcome === 'success'
      ? { outcome: 'success', resultFingerprint: next.resultFingerprint }
      : { outcome: next.outcome, errorClass: next.errorClass };
    if (last.outcome === 'timeout') timedOut = true;
    if (last.outcome === 'success') break;
  }
  return { attempts, timedOut, last };
}

// ---------------------------------------------------------------------------
// Payload-leak guard: không field nào ngoài whitelist; không giá trị nào chứa
// dấu hiệu payload nghiệp vụ thô.
// ---------------------------------------------------------------------------

function assertNoPayloadLeak(event) {
  for (const key of Object.keys(event)) {
    expect(ALLOWED_EVENT_KEYS.has(key)).toBe(true);
  }
  for (const prov of [event.primary, event.shadow]) {
    for (const key of Object.keys(prov)) {
      expect(ALLOWED_PROVENANCE_KEYS.has(key)).toBe(true);
    }
  }
}

// ---------------------------------------------------------------------------
// Property 6.1 + 6.2 + 6.5: journal đầy đủ, outcome đúng, không lộ payload.
// ---------------------------------------------------------------------------

describe('Property 6 — dual-write journal đầy đủ theo request', () => {
  it('mỗi request tạo đúng một event đầy đủ, outcome đúng, không gán sang group khác', () => {
    fc.assert(
      fc.property(
        scenario,
        fc.integer({ min: 1, max: 4 }),
        fc.integer({ min: 1, max: 5 }),
        (sc, maxAttempts, maxDepth) => {
          const primaryWriter = scriptedWriter(sc.primaryScript);
          const shadowWriter = scriptedWriter(sc.shadowScript);
          const queue = new BoundedRepairQueue(maxDepth);
          const store = createInMemoryAuditEvidenceStore();
          const coordinator = new DualWriteCoordinator({
            planId: 'plan-6',
            targetEnvironmentId: 'env-prod',
            primaryWriter,
            shadowWriter,
            maxAttempts,
            clock: fixedClock(),
            repairQueue: queue,
            evidenceStore: store,
          });

          const req = {
            groupId: sc.groupId,
            operation: sc.operation,
            correlationId: sc.correlationId,
            idempotencyKey: sc.idempotencyKey,
          };
          const res = coordinator.write(req);
          const ev = res.event;

          // --- 6.1 Journal đầy đủ trường + đúng request, không gán chéo ---
          expect(ev.planId).toBe('plan-6');
          expect(ev.targetEnvironmentId).toBe('env-prod');
          expect(ev.groupId).toBe(sc.groupId);
          expect(ev.correlationId).toBe(sc.correlationId);
          expect(ev.idempotencyKey).toBe(sc.idempotencyKey);
          expect(ev.operation).toBe(sc.operation);
          expect(ev.route).toBe('sqlite-dual-write');
          expect(typeof ev.timestamp).toBe('string');
          expect(Number.isNaN(Date.parse(ev.timestamp))).toBe(false);

          // Provenance đầy đủ cho cả hai đích.
          expect(ev.primary.destination).toBe('sqlite-primary');
          expect(ev.shadow.destination).toBe('postgres-shadow');
          for (const prov of [ev.primary, ev.shadow]) {
            expect(prov.attempts).toBeGreaterThanOrEqual(1);
            expect(prov.attempts).toBeLessThanOrEqual(maxAttempts);
            expect(typeof prov.timedOut).toBe('boolean');
            expect(prov.latencyMs).toBe(prov.attempts * 5); // attemptLatencyMs mặc định
          }

          // --- Đối chiếu với mô phỏng độc lập của retry engine ---
          const expPrimary = resolveDestination(sc.primaryScript, maxAttempts);
          const expShadow = resolveDestination(sc.shadowScript, maxAttempts);
          expect(ev.primary.outcome).toBe(expPrimary.last.outcome);
          expect(ev.primary.attempts).toBe(expPrimary.attempts);
          expect(ev.primary.timedOut).toBe(expPrimary.timedOut);
          expect(ev.shadow.outcome).toBe(expShadow.last.outcome);
          expect(ev.shadow.attempts).toBe(expShadow.attempts);
          expect(ev.shadow.timedOut).toBe(expShadow.timedOut);

          const primaryOk = expPrimary.last.outcome === 'success';
          const shadowOk = expShadow.last.outcome === 'success';

          // --- 6.2 Outcome đúng theo (primary, shadow) ---
          if (!primaryOk) {
            expect(ev.outcome).toBe('primary-failure');
            expect(res.requestSucceeded).toBe(false);
            expect(ev.queueState).toBe('none'); // primary fail => KHÔNG enqueue
            expect(queue.depth).toBe(0);
          } else if (!shadowOk) {
            expect(ev.outcome).toBe('partial-failure');
            expect(res.requestSucceeded).toBe(true);
            // partial => enqueue (hoặc overflow nếu queue đầy); không bao giờ 'none'.
            expect(['enqueued', 'overflow']).toContain(ev.queueState);
          } else {
            expect(ev.outcome).toBe('success');
            expect(res.requestSucceeded).toBe(true);
            expect(ev.queueState).toBe('none');
            expect(queue.depth).toBe(0);
          }

          // --- Normalized comparison ---
          if (primaryOk && shadowOk) {
            const match = expPrimary.last.resultFingerprint === expShadow.last.resultFingerprint;
            expect(ev.resultsMatch).toBe(match);
            expect(ev.mismatchClass).toBe(match ? undefined : 'result-fingerprint-divergence');
          } else {
            expect(ev.resultsMatch).toBe(false);
            expect(ev.mismatchClass).toBe(undefined);
          }

          // --- 6.5 Không lộ payload nghiệp vụ ---
          assertNoPayloadLeak(ev);

          // Evidence chỉ ghi khi outcome != success; và cũng redacted.
          const entries = store.list({ planId: 'plan-6', targetEnvironmentId: 'env-prod' });
          if (ev.outcome === 'success') {
            expect(entries).toHaveLength(0);
          } else {
            expect(entries).toHaveLength(1);
            expect(entries[0].kind).toBe('dual-write-bake');
            expect(entries[0].status).toBe(
              ev.outcome === 'primary-failure' ? 'blocked' : 'degraded',
            );
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 6.3 + 6.4: replay cùng idempotencyKey => dedup, không nhân đôi
// side-effect / queue; counters khớp chuỗi request.
// ---------------------------------------------------------------------------

describe('Property 6 — dedup replay + counters', () => {
  it('replay cùng idempotencyKey không gọi lại writer, không nhân đôi queue', () => {
    fc.assert(
      fc.property(
        scenario,
        fc.integer({ min: 1, max: 4 }),
        fc.integer({ min: 1, max: 5 }),
        (sc, maxAttempts, maxDepth) => {
          const primaryWriter = scriptedWriter(sc.primaryScript);
          const shadowWriter = scriptedWriter(sc.shadowScript);
          const queue = new BoundedRepairQueue(maxDepth);
          const coordinator = new DualWriteCoordinator({
            planId: 'plan-6',
            targetEnvironmentId: 'env-prod',
            primaryWriter,
            shadowWriter,
            maxAttempts,
            clock: fixedClock(),
            repairQueue: queue,
          });

          const req = {
            groupId: sc.groupId,
            operation: sc.operation,
            correlationId: sc.correlationId,
            idempotencyKey: sc.idempotencyKey,
          };

          const first = coordinator.write(req);
          const primaryCallsAfterFirst = primaryWriter.calls;
          const shadowCallsAfterFirst = shadowWriter.calls;
          const depthAfterFirst = queue.depth;

          expect(first.deduplicated).toBe(false);

          // Replay N lần: mọi lần đều dedup, không gọi lại writer, queue không đổi.
          const replays = sc.replay ? 3 : 1;
          for (let i = 0; i < replays; i += 1) {
            const replay = coordinator.write(req);
            expect(replay.deduplicated).toBe(true);
            expect(replay.event.queueState).toBe('deduplicated');
            // outcome/route/group giữ nguyên như lần đầu (event kế thừa).
            expect(replay.outcome).toBe(first.outcome);
            expect(replay.event.groupId).toBe(sc.groupId);
            expect(replay.event.correlationId).toBe(sc.correlationId);
          }

          expect(primaryWriter.calls).toBe(primaryCallsAfterFirst);
          expect(shadowWriter.calls).toBe(shadowCallsAfterFirst);
          expect(queue.depth).toBe(depthAfterFirst);

          // Counters: 1 request thực + `replays` dedup.
          const c = coordinator.getCounters();
          expect(c.total).toBe(1);
          expect(c.deduplicated).toBe(replays);
          expect(c.success + c.partialFailure + c.primaryFailure).toBe(1);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('counters khớp một chuỗi request đa dạng (kể cả replay trùng key)', () => {
    fc.assert(
      fc.property(
        fc.array(scenario, { minLength: 1, maxLength: 12 }),
        fc.integer({ min: 1, max: 4 }),
        fc.integer({ min: 1, max: 5 }),
        (scenarios, maxAttempts, maxDepth) => {
          // Writer dùng chung cho cả chuỗi: mỗi request có script riêng nên ta
          // xây một writer "định tuyến theo idempotencyKey" để tất định.
          const scriptByKey = new Map();
          for (const sc of scenarios) {
            if (!scriptByKey.has(sc.idempotencyKey)) {
              scriptByKey.set(sc.idempotencyKey, {
                primary: [...sc.primaryScript],
                shadow: [...sc.shadowScript],
                group: sc.groupId,
                operation: sc.operation,
                correlationId: sc.correlationId,
              });
            }
          }

          const makeRoutingWriter = (side) => {
            const w = (request) => {
              w.calls += 1;
              const s = scriptByKey.get(request.idempotencyKey);
              const q = s[`_${side}Cursor`] ?? (s[`_${side}Cursor`] = { arr: [...s[side]] });
              const next = q.arr.length > 0
                ? q.arr.shift()
                : { outcome: 'success', resultFingerprint: 'fpZ' };
              return next.outcome === 'success'
                ? { outcome: 'success', resultFingerprint: next.resultFingerprint }
                : { outcome: next.outcome, errorClass: next.errorClass };
            };
            w.calls = 0;
            return w;
          };

          const primaryWriter = makeRoutingWriter('primary');
          const shadowWriter = makeRoutingWriter('shadow');
          const coordinator = new DualWriteCoordinator({
            planId: 'plan-6',
            targetEnvironmentId: 'env-prod',
            primaryWriter,
            shadowWriter,
            maxAttempts,
            clock: fixedClock(),
            repairQueue: new BoundedRepairQueue(maxDepth),
          });

          const seen = new Set();
          let expTotal = 0;
          let expDedup = 0;
          let expSuccess = 0;
          let expPartial = 0;
          let expPrimaryFail = 0;

          for (const sc of scenarios) {
            const res = coordinator.write({
              groupId: sc.groupId,
              operation: sc.operation,
              correlationId: sc.correlationId,
              idempotencyKey: sc.idempotencyKey,
            });
            if (seen.has(sc.idempotencyKey)) {
              expDedup += 1;
              expect(res.deduplicated).toBe(true);
            } else {
              seen.add(sc.idempotencyKey);
              expTotal += 1;
              if (res.outcome === 'success') expSuccess += 1;
              else if (res.outcome === 'partial-failure') expPartial += 1;
              else expPrimaryFail += 1;
            }
          }

          const c = coordinator.getCounters();
          expect(c.total).toBe(expTotal);
          expect(c.deduplicated).toBe(expDedup);
          expect(c.success).toBe(expSuccess);
          expect(c.partialFailure).toBe(expPartial);
          expect(c.primaryFailure).toBe(expPrimaryFail);
          expect(c.success + c.partialFailure + c.primaryFailure).toBe(expTotal);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
