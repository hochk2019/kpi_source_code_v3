import { describe, expect, it } from 'vitest';

import {
  createCutoverPlan,
  createRolloutGroup,
  createEvidenceEntry,
  createInMemoryAuditEvidenceStore,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import { RolloutStateMachine } from '../../server-v4/src/cutover/rolloutStateMachine.ts';
import {
  ENVIRONMENT_REQUIRED_KINDS,
  GROUP_REQUIRED_KINDS,
} from '../../server-v4/src/cutover/freshGateEvaluator.ts';
import {
  recordCutoverCompletion,
  reconcileGroupSets,
  isRecorded,
} from '../../server-v4/src/cutover/completionRecorder.ts';

// ---------------------------------------------------------------------------
// Fixtures (pure; no I/O, no real secrets)
// ---------------------------------------------------------------------------

const PLAN_ID = 'plan-a';
const TARGET = 'env-prod';
const OTHER_TARGET = 'env-staging';
const STARTED_AT = '2026-01-01T00:00:00.000Z';
const NOW = '2026-01-02T00:00:00.000Z'; // 24h after plan start
const MAX_AGE_MS = 48 * 60 * 60 * 1000; // 48h window
const FRESH_AT = '2026-01-01T12:00:00.000Z';
const STALE_AT = '2025-12-01T00:00:00.000Z'; // before plan start => stale

function makePlan(groupIds = ['auth', 'orders']) {
  return createCutoverPlan({
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    startedAt: STARTED_AT,
    operatorOwner: 'op-owner',
    rollbackPolicyVersion: 'rbk-v1',
    routeTableVersion: 'rt-v1',
    rolloutGroups: groupIds.map((id) =>
      createRolloutGroup({ groupId: id, description: `group ${id}` }),
    ),
  });
}

function makeEntry(overrides = {}) {
  return createEvidenceEntry({
    evidenceId: overrides.evidenceId ?? `ev-${Math.random().toString(36).slice(2)}`,
    planId: overrides.planId ?? PLAN_ID,
    targetEnvironmentId: overrides.targetEnvironmentId ?? TARGET,
    kind: overrides.kind ?? 'provisioning',
    status: overrides.status ?? 'pass',
    collectedAt: overrides.collectedAt ?? FRESH_AT,
    correlationId: overrides.correlationId ?? 'corr-1',
    payload: overrides.payload ?? { details: { note: 'ok' } },
  });
}

/** Seed a full, fresh, in-scope, passing evidence set for a group. */
function seedComplete(store, groupId, opts = {}) {
  for (const kind of ENVIRONMENT_REQUIRED_KINDS) {
    store.append(
      makeEntry({ evidenceId: `env-${kind}`, kind, payload: { details: { note: kind } } }),
    );
  }
  for (const kind of GROUP_REQUIRED_KINDS) {
    store.append(
      makeEntry({
        evidenceId: `grp-${groupId}-${kind}`,
        kind,
        collectedAt: opts.collectedAt ?? FRESH_AT,
        targetEnvironmentId: opts.targetEnvironmentId ?? TARGET,
        status: opts.status ?? 'pass',
        payload: { details: { rolloutGroupId: groupId } },
      }),
    );
  }
}

/**
 * Seed environment kinds once (plan-wide) plus per-group kinds for all groups.
 * Environment evidence ids are shared so we only append them for the first
 * group to avoid immutable-store duplicate rejections.
 */
function seedAll(store, groupIds, opts = {}) {
  for (const kind of ENVIRONMENT_REQUIRED_KINDS) {
    store.append(
      makeEntry({ evidenceId: `env-${kind}`, kind, payload: { details: { note: kind } } }),
    );
  }
  for (const groupId of groupIds) {
    for (const kind of GROUP_REQUIRED_KINDS) {
      store.append(
        makeEntry({
          evidenceId: `grp-${groupId}-${kind}`,
          kind,
          collectedAt: opts.collectedAt ?? FRESH_AT,
          status: opts.status ?? 'pass',
          payload: { details: { rolloutGroupId: groupId } },
        }),
      );
    }
  }
}

/** Drive every declared group through to `postgres-primary`. */
function promoteAll(machine, groupIds) {
  const transitions = {};
  for (const groupId of groupIds) {
    for (const toState of [
      'backfill-verified',
      'dual-write-baking',
      'promotion-ready',
      'postgres-primary',
    ]) {
      const { transition } = machine.transition({
        groupId,
        toState,
        approver: 'release-approver',
        effectiveAt: FRESH_AT,
        correlationId: `corr-${groupId}-${toState}`,
      });
      if (toState === 'postgres-primary') transitions[groupId] = transition;
    }
  }
  return transitions;
}

function baseInput(plan, machine, store, overrides = {}) {
  return {
    plan,
    machine,
    evidenceStore: store,
    now: NOW,
    maxAgeMs: MAX_AGE_MS,
    releaseApprover: 'release-approver',
    policyVersion: 'gate-v1',
    correlationId: 'corr-complete',
    completionId: 'completion-1',
    ...overrides,
  };
}

/** Build a happy-path (plan, machine, store, groupInputs) tuple. */
function happyPath(groupIds = ['auth', 'orders']) {
  const plan = makePlan(groupIds);
  const machine = new RolloutStateMachine(plan);
  const store = createInMemoryAuditEvidenceStore();
  seedAll(store, groupIds);
  const transitions = promoteAll(machine, groupIds);
  const groupInputs = {};
  for (const id of groupIds) groupInputs[id] = { lastTransition: transitions[id] };
  return { plan, machine, store, groupInputs };
}

// ---------------------------------------------------------------------------
// PASS CASE
// ---------------------------------------------------------------------------

describe('recordCutoverCompletion — pass case', () => {
  it('records an immutable completion when all declared groups are postgres-primary and env is ready', () => {
    const { plan, machine, store, groupInputs } = happyPath(['auth', 'orders']);

    const outcome = recordCutoverCompletion(baseInput(plan, machine, store, { groupInputs }));

    expect(outcome.recorded).toBe(true);
    expect(isRecorded(outcome)).toBe(true);
    if (!isRecorded(outcome)) return;
    const { record } = outcome;

    // Core links.
    expect(record.completionId).toBe('completion-1');
    expect(record.planId).toBe(PLAN_ID);
    expect(record.targetEnvironmentId).toBe(TARGET);
    expect(record.completedAt).toBe(NOW);
    expect(record.releaseApprover).toBe('release-approver');
    expect(record.correlationId).toBe('corr-complete');

    // Group-route evidence: every declared group postgres-primary on postgres.
    expect([...record.groupRoutes].map((r) => r.groupId).sort()).toEqual(['auth', 'orders']);
    for (const r of record.groupRoutes) {
      expect(r.state).toBe('postgres-primary');
      expect(r.route).toBe('postgres');
      expect(r.transition).toBeDefined();
      expect(r.transition.newRoute).toBe('postgres');
    }

    // Environment-health evidence linked and `ready`.
    expect(record.environmentHealth.health).toBe('ready');
    expect(record.environmentHealth.snapshotHash).toMatch(/^[0-9a-f]+$/);
    expect(record.environmentHealth.groupHealth.auth).toBe('ready');
    expect(record.environmentHealth.groupHealth.orders).toBe('ready');

    // Fresh-gate evidence linked, passing, with satisfied evidence ids.
    expect(record.freshGate.pass).toBe(true);
    expect([...record.freshGate.authorizedGroups].sort()).toEqual(['auth', 'orders']);
    expect(record.freshGate.gateHash).toMatch(/^[0-9a-f]+$/);
    expect(record.freshGate.satisfiedEvidenceIds.auth.provisioning).toBe('env-provisioning');
    expect(record.freshGate.satisfiedEvidenceIds.orders.reconciliation).toBe(
      'grp-orders-reconciliation',
    );
  });

  it('freezes the completion record (immutable)', () => {
    const { plan, machine, store, groupInputs } = happyPath();
    const outcome = recordCutoverCompletion(baseInput(plan, machine, store, { groupInputs }));
    expect(isRecorded(outcome)).toBe(true);
    if (!isRecorded(outcome)) return;
    expect(Object.isFrozen(outcome.record)).toBe(true);
    expect(Object.isFrozen(outcome.record.groupRoutes)).toBe(true);
    expect(Object.isFrozen(outcome.record.environmentHealth)).toBe(true);
    expect(Object.isFrozen(outcome.record.freshGate)).toBe(true);
    expect(() => {
      // @ts-expect-error mutation must throw in strict frozen object
      outcome.record.releaseApprover = 'tamper';
    }).toThrow();
  });
});

// ---------------------------------------------------------------------------
// REJECT CASES
// ---------------------------------------------------------------------------

describe('recordCutoverCompletion — reject cases', () => {
  it('rejects when a declared group is missing from the state machine', () => {
    // Plan declares an extra group the machine never sees.
    const plan = makePlan(['auth', 'orders', 'ghost']);
    // Machine built from a plan without the ghost group.
    const machineOnly = new RolloutStateMachine(makePlan(['auth', 'orders']));
    const store = createInMemoryAuditEvidenceStore();
    seedAll(store, ['auth', 'orders', 'ghost']);
    const transitions = promoteAll(machineOnly, ['auth', 'orders']);
    const groupInputs = { auth: { lastTransition: transitions.auth }, orders: { lastTransition: transitions.orders } };

    const outcome = recordCutoverCompletion(
      baseInput(plan, machineOnly, store, { groupInputs }),
    );
    expect(outcome.recorded).toBe(false);
    if (outcome.recorded) return;
    expect(outcome.unmet.some((u) => u.reason === 'missing-group' && u.groupId === 'ghost')).toBe(
      true,
    );
  });

  it('rejects when a group is present but not declared by the plan (undeclared)', () => {
    // Machine has an extra group the plan does not declare.
    const declaredPlan = makePlan(['auth']);
    const machineWithExtra = new RolloutStateMachine(makePlan(['auth', 'stowaway']));
    const store = createInMemoryAuditEvidenceStore();
    seedAll(store, ['auth']);
    promoteAll(machineWithExtra, ['auth', 'stowaway']);

    const outcome = recordCutoverCompletion(
      baseInput(declaredPlan, machineWithExtra, store),
    );
    expect(outcome.recorded).toBe(false);
    if (outcome.recorded) return;
    expect(
      outcome.unmet.some((u) => u.reason === 'undeclared-group' && u.groupId === 'stowaway'),
    ).toBe(true);
  });

  it('rejects when a declared group is still on sqlite (planned)', () => {
    const groupIds = ['auth', 'orders'];
    const plan = makePlan(groupIds);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();
    seedAll(store, groupIds);
    // Only promote auth; orders stays `planned` (sqlite).
    promoteAll(machine, ['auth']);

    const outcome = recordCutoverCompletion(baseInput(plan, machine, store));
    expect(outcome.recorded).toBe(false);
    if (outcome.recorded) return;
    expect(
      outcome.unmet.some(
        (u) => u.reason === 'group-not-postgres-primary' && u.groupId === 'orders',
      ),
    ).toBe(true);
    expect(
      outcome.unmet.some((u) => u.reason === 'group-route-not-postgres' && u.groupId === 'orders'),
    ).toBe(true);
  });

  it('rejects when a declared group is still dual-write-baking', () => {
    const groupIds = ['auth'];
    const plan = makePlan(groupIds);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();
    seedAll(store, groupIds);
    machine.transition({ groupId: 'auth', toState: 'backfill-verified', approver: 'a', effectiveAt: FRESH_AT, correlationId: 'c1' });
    machine.transition({ groupId: 'auth', toState: 'dual-write-baking', approver: 'a', effectiveAt: FRESH_AT, correlationId: 'c2' });

    const outcome = recordCutoverCompletion(baseInput(plan, machine, store));
    expect(outcome.recorded).toBe(false);
    if (outcome.recorded) return;
    expect(
      outcome.unmet.some(
        (u) => u.reason === 'group-not-postgres-primary' && u.groupId === 'auth',
      ),
    ).toBe(true);
  });

  it('rejects when a declared group is in rollback-active', () => {
    const groupIds = ['auth'];
    const plan = makePlan(groupIds);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();
    seedAll(store, groupIds);
    promoteAll(machine, ['auth']);
    // Roll auth back after promotion.
    machine.transition({ groupId: 'auth', toState: 'rollback-active', approver: 'a', effectiveAt: FRESH_AT, correlationId: 'c-rb' });

    const outcome = recordCutoverCompletion(baseInput(plan, machine, store));
    expect(outcome.recorded).toBe(false);
    if (outcome.recorded) return;
    expect(
      outcome.unmet.some(
        (u) => u.reason === 'group-not-postgres-primary' && u.groupId === 'auth',
      ),
    ).toBe(true);
  });

  it('rejects when environment health is degraded (missing fresh gate evidence for a group)', () => {
    // Groups are postgres-primary but one group lacks reconciliation evidence,
    // so both the health projection and the fresh gate fail.
    const groupIds = ['auth', 'orders'];
    const plan = makePlan(groupIds);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();
    // Seed env + auth fully; orders only partially (no reconciliation).
    for (const kind of ENVIRONMENT_REQUIRED_KINDS) {
      store.append(makeEntry({ evidenceId: `env-${kind}`, kind, payload: { details: { note: kind } } }));
    }
    for (const kind of GROUP_REQUIRED_KINDS) {
      store.append(makeEntry({ evidenceId: `grp-auth-${kind}`, kind, payload: { details: { rolloutGroupId: 'auth' } } }));
    }
    // orders: only backfill (missing reconciliation + dual-write-bake).
    store.append(makeEntry({ evidenceId: 'grp-orders-backfill', kind: 'backfill', payload: { details: { rolloutGroupId: 'orders' } } }));
    promoteAll(machine, groupIds);

    const outcome = recordCutoverCompletion(baseInput(plan, machine, store));
    expect(outcome.recorded).toBe(false);
    if (outcome.recorded) return;
    // Fresh gate reports the missing evidence.
    expect(outcome.unmet.some((u) => u.reason === 'fresh-gate-not-passed')).toBe(true);
  });

  it('rejects when environment health is blocked (blocked reconciliation evidence)', () => {
    const groupIds = ['auth'];
    const plan = makePlan(groupIds);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();
    for (const kind of ENVIRONMENT_REQUIRED_KINDS) {
      store.append(makeEntry({ evidenceId: `env-${kind}`, kind, payload: { details: { note: kind } } }));
    }
    store.append(makeEntry({ evidenceId: 'grp-auth-backfill', kind: 'backfill', payload: { details: { rolloutGroupId: 'auth' } } }));
    // reconciliation is BLOCKED.
    store.append(makeEntry({ evidenceId: 'grp-auth-reconciliation', kind: 'reconciliation', status: 'blocked', payload: { details: { rolloutGroupId: 'auth' } } }));
    store.append(makeEntry({ evidenceId: 'grp-auth-dual-write-bake', kind: 'dual-write-bake', payload: { details: { rolloutGroupId: 'auth' } } }));
    promoteAll(machine, groupIds);

    const outcome = recordCutoverCompletion(baseInput(plan, machine, store));
    expect(outcome.recorded).toBe(false);
    if (outcome.recorded) return;
    expect(
      outcome.unmet.some((u) => u.reason === 'environment-not-ready') ||
        outcome.unmet.some((u) => u.reason === 'fresh-gate-not-passed'),
    ).toBe(true);
  });

  it('rejects when final fresh-gate evidence is stale (collected before plan start)', () => {
    const groupIds = ['auth'];
    const plan = makePlan(groupIds);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();
    for (const kind of ENVIRONMENT_REQUIRED_KINDS) {
      store.append(makeEntry({ evidenceId: `env-${kind}`, kind, payload: { details: { note: kind } } }));
    }
    for (const kind of GROUP_REQUIRED_KINDS) {
      store.append(
        makeEntry({
          evidenceId: `grp-auth-${kind}`,
          kind,
          collectedAt: STALE_AT, // stale
          payload: { details: { rolloutGroupId: 'auth' } },
        }),
      );
    }
    promoteAll(machine, groupIds);

    const outcome = recordCutoverCompletion(baseInput(plan, machine, store));
    expect(outcome.recorded).toBe(false);
    if (outcome.recorded) return;
    expect(
      outcome.unmet.some((u) => u.reason === 'fresh-gate-not-passed' && /stale/.test(u.detail)),
    ).toBe(true);
  });

  it('rejects when final fresh-gate evidence is cross-target', () => {
    const groupIds = ['auth'];
    const plan = makePlan(groupIds);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();
    for (const kind of ENVIRONMENT_REQUIRED_KINDS) {
      store.append(makeEntry({ evidenceId: `env-${kind}`, kind, payload: { details: { note: kind } } }));
    }
    for (const kind of GROUP_REQUIRED_KINDS) {
      store.append(
        makeEntry({
          evidenceId: `grp-auth-${kind}`,
          kind,
          targetEnvironmentId: OTHER_TARGET, // cross-target
          payload: { details: { rolloutGroupId: 'auth' } },
        }),
      );
    }
    promoteAll(machine, groupIds);

    const outcome = recordCutoverCompletion(baseInput(plan, machine, store));
    expect(outcome.recorded).toBe(false);
    if (outcome.recorded) return;
    // Cross-target group evidence lands in a different scope, so from the plan
    // scope the required kinds are missing -> fresh-gate-not-passed.
    expect(outcome.unmet.some((u) => u.reason === 'fresh-gate-not-passed')).toBe(true);
  });

  it('rejects an empty plan (no declared groups)', () => {
    const plan = makePlan([]);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();
    const outcome = recordCutoverCompletion(baseInput(plan, machine, store));
    expect(outcome.recorded).toBe(false);
    if (outcome.recorded) return;
    expect(outcome.unmet.some((u) => u.reason === 'no-declared-groups')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// reconcileGroupSets (unit)
// ---------------------------------------------------------------------------

describe('reconcileGroupSets', () => {
  it('returns no unmet conditions when declared and actual sets match', () => {
    const plan = makePlan(['auth', 'orders']);
    const machine = new RolloutStateMachine(plan);
    expect(reconcileGroupSets({ plan, machine })).toEqual([]);
  });

  it('flags both missing and undeclared groups', () => {
    const plan = makePlan(['auth', 'ghost']);
    const machine = new RolloutStateMachine(makePlan(['auth', 'stowaway']));
    const unmet = reconcileGroupSets({ plan, machine });
    expect(unmet.some((u) => u.reason === 'missing-group' && u.groupId === 'ghost')).toBe(true);
    expect(unmet.some((u) => u.reason === 'undeclared-group' && u.groupId === 'stowaway')).toBe(
      true,
    );
  });
});
