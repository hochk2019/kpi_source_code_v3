import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  createCutoverPlan,
  createRolloutGroup,
  createInMemoryAuditEvidenceStore,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import { RolloutStateMachine } from '../../server-v4/src/cutover/rolloutStateMachine.ts';
import {
  executeRollback,
  selectConfirmedRoute,
  missingMetadataFields,
  REQUIRED_METADATA_FIELDS,
} from '../../server-v4/src/cutover/rollbackCommand.ts';

/**
 * Property 12: Rollback dùng confirmed route và giữ degraded.
 *
 * "For any rollout history có ít nhất một confirmed route, rollback SHALL chọn
 *  confirmed route mới nhất, lưu audit before/after, actor, reason và time;
 *  after completion group SHALL giữ `degraded` cho đến khi fresh gate mới pass."
 *
 * **Validates: Requirements 8.4, 8.5**
 *
 * Bất biến được chứng minh (>= 100 iterations, fake state machine/store thuần,
 * KHÔNG DB thật / secret thật; timestamp = new Date(ms).toISOString()):
 *   1. accept ⟺ (đủ metadata ∧ group known ∧ có confirmed route ∧ transition
 *      hợp lệ). Bất kỳ điều kiện nào sai -> reject fail-closed.
 *   2. confirmedRoute == previousRoute của transition promote group ĐÓ lên
 *      live route (postgres) — không cross-group; ở đây là `sqlite`.
 *   3. Sau accept: state == `rollback-active` + health == `degraded`
 *      (không auto-recover ready).
 *   4. reject (missing-metadata / unknown-group / no-confirmed-route /
 *      illegal-state) -> route/state KHÔNG đổi.
 *   5. Evidence redacted đầy đủ metadata: kind `rollback-plan`, status
 *      `degraded`, giữ actor/approver/reason/incidentId/correlationId và
 *      previous/new route.
 */

const NUM_RUNS = 200;
const PLAN_ID = 'plan-6-5';
const TARGET = 'env-prod-target';
const STARTED_AT = '2026-03-01T00:00:00.000Z';

const PROMOTE_STEPS = [
  'backfill-verified',
  'dual-write-baking',
  'promotion-ready',
  'postgres-primary',
];

const iso = (ms) => new Date(ms).toISOString();

function makePlan(groupIds) {
  return createCutoverPlan({
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    startedAt: STARTED_AT,
    operatorOwner: 'release-owner',
    rollbackPolicyVersion: 'rbp-1',
    routeTableVersion: 'rt-1',
    rolloutGroups: groupIds.map((groupId) =>
      createRolloutGroup({ groupId, description: `${groupId} surface` }),
    ),
  });
}

/**
 * Promote a group through the legal lifecycle up to `postgres-primary`,
 * returning the audited transitions (confirmed route history for that group).
 * Timestamps are derived from `baseMs` via new Date(ms).toISOString().
 */
function promoteToPostgres(machine, groupId, baseMs) {
  const history = [];
  PROMOTE_STEPS.forEach((toState, i) => {
    const { transition } = machine.transition({
      groupId,
      toState,
      approver: 'promotion-approver',
      effectiveAt: iso(baseMs + i * 60_000),
      correlationId: `${groupId}-promote-${i}`,
    });
    history.push(transition);
  });
  return history;
}

// A base metadata value; individual fields may be blanked by the generator.
const BASE_METADATA = Object.freeze({
  actor: 'oncall-operator',
  approver: 'incident-commander',
  reason: 'error rate spike after promotion',
  incidentId: 'INC-4242',
  correlationId: 'corr-rb-1',
});

// fast-check: choose, per required field, whether it is present or blanked.
const metadataMaskArb = fc.record(
  Object.fromEntries(REQUIRED_METADATA_FIELDS.map((f) => [f, fc.boolean()])),
);

function buildMetadata(mask, corrSuffix) {
  const md = { ...BASE_METADATA, correlationId: `corr-rb-${corrSuffix}` };
  for (const field of REQUIRED_METADATA_FIELDS) {
    // mask[field] === true means "blank this field" (simulate missing).
    if (mask[field]) md[field] = '   ';
  }
  return md;
}

// Scenario generator:
//  - 1..3 declared groups, each independently promoted-or-not to postgres.
//  - a target groupId that is either one of the declared groups or unknown.
//  - a metadata mask (each field present/blank).
//  - history assembled by interleaving multiple groups' promotion transitions.
const scenarioArb = fc
  .record({
    groupCount: fc.integer({ min: 1, max: 3 }),
    // per-group: promote to postgres-primary or leave planned.
    promoteFlags: fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }),
    // whether to include each group's history in the passed history array.
    includeHistoryFlags: fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }),
    targetPick: fc.integer({ min: 0, max: 3 }), // 0..count-1 => known, count => unknown
    metadataMask: metadataMaskArb,
    baseMs: fc.integer({ min: Date.UTC(2026, 2, 5), max: Date.UTC(2026, 5, 1) }),
    effectiveOffset: fc.integer({ min: 0, max: 10_000_000 }),
    interleave: fc.boolean(),
  })
  .map((raw) => {
    const groupIds = Array.from({ length: raw.groupCount }, (_, i) => `grp-${i}`);
    const targetGroupId =
      raw.targetPick < raw.groupCount ? groupIds[raw.targetPick] : 'ghost-unknown';
    return { ...raw, groupIds, targetGroupId };
  });

describe('Property 12: Rollback dùng confirmed route và giữ degraded', () => {
  it('accept ⟺ (đủ metadata ∧ known ∧ confirmed route ∧ transition hợp lệ); confirmedRoute đúng; degraded hold; reject không đổi state', () => {
    fc.assert(
      fc.property(scenarioArb, (s) => {
        const machine = new RolloutStateMachine(makePlan(s.groupIds));

        // Promote selected groups, capturing per-group histories.
        const perGroupHistory = new Map();
        s.groupIds.forEach((groupId, i) => {
          if (s.promoteFlags[i]) {
            const base = s.baseMs + i * 3_600_000;
            perGroupHistory.set(groupId, promoteToPostgres(machine, groupId, base));
          } else {
            perGroupHistory.set(groupId, []);
          }
        });

        // Assemble the history we pass to executeRollback: include selected
        // groups' transitions, optionally interleaved (mixed-group history).
        const included = [];
        s.groupIds.forEach((groupId, i) => {
          if (s.includeHistoryFlags[i]) included.push(...perGroupHistory.get(groupId));
        });
        const history = s.interleave
          ? [...included].sort((a, b) => (a.effectiveAt < b.effectiveAt ? -1 : 1))
          : included;

        // Snapshot pre-state for every group (to prove reject => unchanged).
        const stateBefore = new Map(
          s.groupIds.map((g) => [g, machine.stateOf(g)]),
        );

        const metadata = buildMetadata(s.metadataMask, s.targetPick);
        const missing = missingMetadataFields(metadata);
        const known = s.groupIds.includes(s.targetGroupId);

        // Independently derive the expected confirmed route for the target.
        const liveRoute = known ? machine.routeOf(s.targetGroupId) : undefined;
        const targetGroupIncluded =
          known && s.includeHistoryFlags[s.groupIds.indexOf(s.targetGroupId)];
        const expectedConfirmed = known
          ? selectConfirmedRoute({
              groupId: s.targetGroupId,
              liveRoute,
              history,
            })
          : undefined;
        // A legal `-> rollback-active` transition requires postgres-primary.
        const legalRollback =
          known && machine.stateOf(s.targetGroupId) === 'postgres-primary';

        const store = createInMemoryAuditEvidenceStore();
        const result = executeRollback(machine, {
          groupId: s.targetGroupId,
          metadata,
          effectiveAt: iso(s.baseMs + 100_000_000 + s.effectiveOffset),
          history,
          store,
        });

        // Expected acceptance predicate.
        const shouldAccept =
          missing.length === 0 &&
          known &&
          expectedConfirmed !== undefined &&
          legalRollback;

        expect(result.ok).toBe(shouldAccept);

        if (result.ok) {
          // --- Invariant 2: confirmed route == previousRoute of promotion. ---
          expect(result.confirmedRoute).toBe(expectedConfirmed);
          // The confirmed route is the route the group was promoted FROM.
          expect(result.confirmedRoute).toBe('sqlite');
          expect(result.previousRoute).toBe('postgres');
          // Sanity: the target group actually had its own history included.
          expect(targetGroupIncluded).toBe(true);

          // --- Invariant 3: rollback-active + degraded hold. ---
          expect(machine.stateOf(s.targetGroupId)).toBe('rollback-active');
          expect(result.health).toBe('degraded');
          expect(machine.getGroup(s.targetGroupId).health).toBe('degraded');

          // --- Invariant 5: redacted evidence carries full metadata. ---
          expect(result.evidence.kind).toBe('rollback-plan');
          expect(result.evidence.status).toBe('degraded');
          const details = result.evidence.payload.details;
          expect(details.rolloutGroupId).toBe(s.targetGroupId);
          expect(details.previousRoute).toBe('postgres');
          expect(details.newRoute).toBe('sqlite');
          expect(details.actor).toBe(metadata.actor);
          expect(details.approver).toBe(metadata.approver);
          expect(details.reason).toBe(metadata.reason);
          expect(details.incidentId).toBe(metadata.incidentId);
          expect(details.heldHealth).toBe('degraded');
          expect(result.evidence.correlationId).toBe(metadata.correlationId);

          // Audited transition before/after + approver + time present.
          expect(result.transition.previousRoute).toBe('postgres');
          expect(result.transition.newRoute).toBe('sqlite');
          expect(result.transition.approver).toBe(metadata.approver);
          expect(typeof result.transition.effectiveAt).toBe('string');

          // Persisted exactly one evidence entry.
          const entries = store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET });
          expect(entries).toHaveLength(1);

          // --- Invariant 1 (no cross-group): every OTHER group unchanged. ---
          for (const g of s.groupIds) {
            if (g === s.targetGroupId) continue;
            expect(machine.stateOf(g)).toBe(stateBefore.get(g));
          }
        } else {
          // --- Invariant 4: reject => NO route/state change anywhere. ---
          for (const g of s.groupIds) {
            expect(machine.stateOf(g)).toBe(stateBefore.get(g));
          }
          // Rejection code must reflect the FIRST failing gate, in order:
          // metadata -> unknown-group -> no-confirmed-route -> illegal-state.
          if (missing.length > 0) {
            expect(result.code).toBe('missing-metadata');
            expect(result.missingFields).toEqual(missing);
          } else if (!known) {
            expect(result.code).toBe('unknown-group');
          } else if (expectedConfirmed === undefined) {
            expect(result.code).toBe('no-confirmed-route');
          } else {
            expect(result.code).toBe('illegal-state');
          }
          // No evidence persisted on rejection.
          const entries = store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET });
          expect(entries).toHaveLength(0);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('confirmed-route selection never crosses group boundaries (mixed history)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 3 }),
        fc.integer({ min: Date.UTC(2026, 2, 5), max: Date.UTC(2026, 5, 1) }),
        (groupCount, baseMs) => {
          const groupIds = Array.from({ length: groupCount }, (_, i) => `mg-${i}`);
          const machine = new RolloutStateMachine(makePlan(groupIds));
          const mixed = [];
          groupIds.forEach((g, i) => {
            mixed.push(...promoteToPostgres(machine, g, baseMs + i * 3_600_000));
          });
          // For each group, the selected confirmed route uses ONLY that group's
          // promotion transition (sqlite -> postgres), regardless of ordering.
          for (const g of groupIds) {
            expect(
              selectConfirmedRoute({ groupId: g, liveRoute: 'postgres', history: mixed }),
            ).toBe('sqlite');
          }
          // An undeclared group id resolves to no confirmed route.
          expect(
            selectConfirmedRoute({ groupId: 'nope', liveRoute: 'postgres', history: mixed }),
          ).toBeUndefined();
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
