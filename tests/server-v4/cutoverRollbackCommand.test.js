import { describe, it, expect } from 'vitest';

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
  buildRollbackEvidence,
  REQUIRED_METADATA_FIELDS,
} from '../../server-v4/src/cutover/rollbackCommand.ts';

// ---------------------------------------------------------------------------
// Fixtures (pure — no I/O, no DB, no secret material)
// ---------------------------------------------------------------------------

const PLAN_ID = 'plan-6-2';
const TARGET = 'env-prod-target';
const STARTED_AT = '2026-03-01T00:00:00.000Z';

function group(groupId, state = 'planned', health = 'blocked') {
  return createRolloutGroup({
    groupId,
    description: `${groupId} surface`,
    state,
    health,
  });
}

function makePlan(groups) {
  return createCutoverPlan({
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    startedAt: STARTED_AT,
    operatorOwner: 'release-owner',
    rollbackPolicyVersion: 'rbp-1',
    routeTableVersion: 'rt-1',
    rolloutGroups: groups,
  });
}

/**
 * Drive a group through the legal lifecycle up to `postgres-primary`,
 * collecting the audited transitions as the confirmed route history.
 */
function promoteToPostgres(machine, groupId, corrPrefix) {
  const history = [];
  const steps = [
    'backfill-verified',
    'dual-write-baking',
    'promotion-ready',
    'postgres-primary',
  ];
  steps.forEach((toState, i) => {
    const { transition } = machine.transition({
      groupId,
      toState,
      approver: 'promotion-approver',
      effectiveAt: `2026-03-0${i + 2}T00:00:00.000Z`,
      correlationId: `${corrPrefix}-${i}`,
    });
    history.push(transition);
  });
  return history;
}

function fullMetadata(overrides = {}) {
  return {
    actor: 'oncall-operator',
    approver: 'incident-commander',
    reason: 'error rate spike after promotion',
    incidentId: 'INC-4242',
    correlationId: 'corr-rb-1',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Metadata validation (fail-closed)
// ---------------------------------------------------------------------------

describe('rollback metadata validation', () => {
  it('reports no missing fields when all present', () => {
    expect(missingMetadataFields(fullMetadata())).toEqual([]);
  });

  it('flags every required field individually when blank/absent', () => {
    for (const field of REQUIRED_METADATA_FIELDS) {
      const md = fullMetadata({ [field]: '   ' });
      expect(missingMetadataFields(md)).toEqual([field]);
    }
  });

  it('treats undefined metadata as all fields missing', () => {
    expect(missingMetadataFields(undefined)).toEqual([...REQUIRED_METADATA_FIELDS]);
  });
});

// ---------------------------------------------------------------------------
// Confirmed-route selection (per group, latest wins, no cross-group)
// ---------------------------------------------------------------------------

describe('selectConfirmedRoute', () => {
  it('picks the previousRoute of the promotion onto the live route', () => {
    const machine = new RolloutStateMachine(makePlan([group('auth')]));
    const history = promoteToPostgres(machine, 'auth', 'auth');
    const confirmed = selectConfirmedRoute({
      groupId: 'auth',
      liveRoute: 'postgres',
      history,
    });
    // promotion-ready route is sqlite, promoted onto postgres.
    expect(confirmed).toBe('sqlite');
  });

  it('never selects another group history (anti cross-group)', () => {
    const plan = makePlan([group('auth'), group('teams')]);
    const machine = new RolloutStateMachine(plan);
    const authHistory = promoteToPostgres(machine, 'auth', 'auth');
    const teamsHistory = promoteToPostgres(machine, 'teams', 'teams');
    const combined = [...authHistory, ...teamsHistory];
    // Selecting for teams must ignore auth entries.
    const confirmed = selectConfirmedRoute({
      groupId: 'teams',
      liveRoute: 'postgres',
      history: combined,
    });
    expect(confirmed).toBe('sqlite');
    // A group with no history returns undefined.
    expect(
      selectConfirmedRoute({ groupId: 'unknown', liveRoute: 'postgres', history: combined }),
    ).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// executeRollback — happy path
// ---------------------------------------------------------------------------

describe('executeRollback', () => {
  it('atomically rolls back, holds degraded, and emits redacted audit', () => {
    const machine = new RolloutStateMachine(makePlan([group('auth')]));
    const history = promoteToPostgres(machine, 'auth', 'auth');
    expect(machine.stateOf('auth')).toBe('postgres-primary');
    expect(machine.routeOf('auth')).toBe('postgres');

    const store = createInMemoryAuditEvidenceStore();
    const result = executeRollback(machine, {
      groupId: 'auth',
      metadata: fullMetadata(),
      effectiveAt: '2026-03-10T00:00:00.000Z',
      history,
      store,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // Route switched atomically; group held degraded (no auto-recover).
    expect(machine.stateOf('auth')).toBe('rollback-active');
    expect(result.health).toBe('degraded');
    expect(result.previousRoute).toBe('postgres');
    expect(result.confirmedRoute).toBe('sqlite');

    // Audited transition before/after.
    expect(result.transition.previousRoute).toBe('postgres');
    expect(result.transition.approver).toBe('incident-commander');

    // Redacted evidence persisted with full rollback metadata.
    const entries = store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET });
    expect(entries).toHaveLength(1);
    const ev = entries[0];
    expect(ev.kind).toBe('rollback-plan');
    expect(ev.status).toBe('degraded');
    expect(ev.payload.details.rolloutGroupId).toBe('auth');
    expect(ev.payload.details.newRoute).toBe('sqlite');
    expect(ev.payload.details.actor).toBe('oncall-operator');
    expect(ev.payload.details.incidentId).toBe('INC-4242');
    expect(ev.payload.details.heldHealth).toBe('degraded');
  });

  it('rolls back the correct group only in a multi-group history', () => {
    const plan = makePlan([group('auth'), group('teams')]);
    const machine = new RolloutStateMachine(plan);
    const authHistory = promoteToPostgres(machine, 'auth', 'auth');
    const teamsHistory = promoteToPostgres(machine, 'teams', 'teams');

    const result = executeRollback(machine, {
      groupId: 'teams',
      metadata: fullMetadata({ correlationId: 'corr-teams-rb' }),
      effectiveAt: '2026-03-11T00:00:00.000Z',
      history: [...authHistory, ...teamsHistory],
    });

    expect(result.ok).toBe(true);
    // Only teams moved; auth is untouched.
    expect(machine.stateOf('teams')).toBe('rollback-active');
    expect(machine.stateOf('auth')).toBe('postgres-primary');
  });
});

// ---------------------------------------------------------------------------
// executeRollback — fail-closed rejections (no route change)
// ---------------------------------------------------------------------------

describe('executeRollback fail-closed', () => {
  it('rejects when any metadata field is missing and does NOT change route', () => {
    const machine = new RolloutStateMachine(makePlan([group('auth')]));
    const history = promoteToPostgres(machine, 'auth', 'auth');

    const result = executeRollback(machine, {
      groupId: 'auth',
      metadata: fullMetadata({ approver: '' }),
      effectiveAt: '2026-03-10T00:00:00.000Z',
      history,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('missing-metadata');
    expect(result.missingFields).toEqual(['approver']);
    // Route unchanged.
    expect(machine.stateOf('auth')).toBe('postgres-primary');
  });

  it('rejects an unknown group without touching the state machine', () => {
    const machine = new RolloutStateMachine(makePlan([group('auth')]));
    const result = executeRollback(machine, {
      groupId: 'ghost',
      metadata: fullMetadata(),
      effectiveAt: '2026-03-10T00:00:00.000Z',
      history: [],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('unknown-group');
  });

  it('rejects when no confirmed prior route exists for the group', () => {
    // Group promoted to postgres-primary but with EMPTY history.
    const machine = new RolloutStateMachine(makePlan([group('auth')]));
    promoteToPostgres(machine, 'auth', 'auth');
    const result = executeRollback(machine, {
      groupId: 'auth',
      metadata: fullMetadata(),
      effectiveAt: '2026-03-10T00:00:00.000Z',
      history: [],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('no-confirmed-route');
    expect(machine.stateOf('auth')).toBe('postgres-primary');
  });

  it('rejects an illegal-state rollback (group not in postgres-primary)', () => {
    // Group still `planned` — rollback-active is not legal from planned.
    const machine = new RolloutStateMachine(makePlan([group('auth')]));
    const result = executeRollback(machine, {
      groupId: 'auth',
      metadata: fullMetadata(),
      effectiveAt: '2026-03-10T00:00:00.000Z',
      // Fabricate a confirmed route so we reach the transition gate.
      history: [
        {
          planId: PLAN_ID,
          targetEnvironmentId: TARGET,
          groupId: 'auth',
          previousRoute: 'postgres',
          newRoute: 'sqlite',
          approver: 'a',
          effectiveAt: STARTED_AT,
          correlationId: 'c',
        },
      ],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('illegal-state');
    expect(machine.stateOf('auth')).toBe('planned');
  });
});

// ---------------------------------------------------------------------------
// Evidence builder redaction guard
// ---------------------------------------------------------------------------

describe('buildRollbackEvidence redaction', () => {
  it('throws when the reason carries secret-looking material', () => {
    expect(() =>
      buildRollbackEvidence({
        evidenceId: 'rb-leak',
        planId: PLAN_ID,
        targetEnvironmentId: TARGET,
        groupId: 'auth',
        previousRoute: 'postgres',
        confirmedRoute: 'sqlite',
        metadata: fullMetadata({ reason: 'password=hunter2' }),
        collectedAt: STARTED_AT,
      }),
    ).toThrow(/Redaction violation/);
  });
});
