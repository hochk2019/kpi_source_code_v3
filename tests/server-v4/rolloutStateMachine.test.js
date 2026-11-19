import { describe, expect, it } from 'vitest';

import {
  createCutoverPlan,
  createRolloutGroup,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import {
  RolloutStateMachine,
  WriteRouter,
  createRouteTable,
  isLegalTransition,
  routeForState,
} from '../../server-v4/src/cutover/rolloutStateMachine.ts';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makePlan(overrides = {}) {
  const groups = overrides.rolloutGroups ?? [
    createRolloutGroup({ groupId: 'auth', description: 'auth writes', health: 'ready' }),
    createRolloutGroup({
      groupId: 'declarations',
      description: 'declaration writes',
      health: 'ready',
    }),
  ];
  return createCutoverPlan({
    planId: 'plan-a',
    targetEnvironmentId: 'env-prod',
    startedAt: '2026-01-01T00:00:00.000Z',
    operatorOwner: 'ops',
    rollbackPolicyVersion: 'v1',
    routeTableVersion: 'rt-1',
    rolloutGroups: groups,
    ...overrides,
  });
}

function makeTable(overrides = {}) {
  return createRouteTable({
    version: 'rt-1',
    declaredGroupIds: ['auth', 'declarations'],
    rules: [
      { module: 'auth', groupId: 'auth' },
      { module: 'declarations', operation: 'import', groupId: 'declarations' },
      { module: 'declarations', groupId: 'declarations' },
    ],
    ...overrides,
  });
}

function transitionArgs(overrides = {}) {
  return {
    approver: 'release-owner',
    effectiveAt: '2026-01-02T00:00:00.000Z',
    correlationId: 'corr-1',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Route table
// ---------------------------------------------------------------------------

describe('createRouteTable', () => {
  it('rejects rules referencing undeclared groups', () => {
    expect(() =>
      createRouteTable({
        version: 'rt-1',
        declaredGroupIds: ['auth'],
        rules: [{ module: 'teams', groupId: 'teams' }],
      }),
    ).toThrow(/undeclared group/);
  });

  it('rejects duplicate (module, operation) rules', () => {
    expect(() =>
      createRouteTable({
        version: 'rt-1',
        declaredGroupIds: ['auth'],
        rules: [
          { module: 'auth', groupId: 'auth' },
          { module: 'auth', groupId: 'auth' },
        ],
      }),
    ).toThrow(/Duplicate route rule/);
  });

  it('freezes the table and its rules', () => {
    const table = makeTable();
    expect(Object.isFrozen(table)).toBe(true);
    expect(Object.isFrozen(table.rules)).toBe(true);
    expect(Object.isFrozen(table.rules[0])).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// State machine transitions
// ---------------------------------------------------------------------------

describe('RolloutStateMachine transitions', () => {
  it('binds to the plan route table version', () => {
    const machine = new RolloutStateMachine(makePlan());
    expect(machine.routeTableVersion).toBe('rt-1');
  });

  it('walks the happy path planned -> postgres-primary and audits each hop', () => {
    const machine = new RolloutStateMachine(makePlan());
    const path = [
      'backfill-verified',
      'dual-write-baking',
      'promotion-ready',
      'postgres-primary',
    ];
    let previous = 'planned';
    for (const toState of path) {
      const { group, transition } = machine.transition(
        transitionArgs({ groupId: 'auth', toState }),
      );
      expect(group.state).toBe(toState);
      expect(transition.groupId).toBe('auth');
      expect(transition.previousRoute).toBe(routeForState(previous));
      expect(transition.newRoute).toBe(routeForState(toState));
      expect(transition.approver).toBe('release-owner');
      expect(transition.effectiveAt).toBe('2026-01-02T00:00:00.000Z');
      previous = toState;
    }
    expect(machine.routeOf('auth')).toBe('postgres');
    expect(machine.getGroup('auth').health).toBe('ready');
  });

  it('rejects an illegal transition', () => {
    const machine = new RolloutStateMachine(makePlan());
    expect(() =>
      machine.transition(transitionArgs({ groupId: 'auth', toState: 'postgres-primary' })),
    ).toThrow(/Illegal rollout transition/);
  });

  it('rejects a transition for an unknown group', () => {
    const machine = new RolloutStateMachine(makePlan());
    expect(() =>
      machine.transition(transitionArgs({ groupId: 'ghost', toState: 'backfill-verified' })),
    ).toThrow(/Unknown rollout group/);
  });

  it('rollback from postgres-primary holds degraded and returns to sqlite route', () => {
    const machine = new RolloutStateMachine(makePlan());
    for (const toState of [
      'backfill-verified',
      'dual-write-baking',
      'promotion-ready',
      'postgres-primary',
    ]) {
      machine.transition(transitionArgs({ groupId: 'auth', toState }));
    }
    const { group, transition } = machine.transition(
      transitionArgs({ groupId: 'auth', toState: 'rollback-active' }),
    );
    expect(group.health).toBe('degraded');
    expect(transition.previousRoute).toBe('postgres');
    expect(transition.newRoute).toBe('sqlite');
    expect(machine.routeOf('auth')).toBe('sqlite');
  });

  it('isLegalTransition mirrors the state table', () => {
    expect(isLegalTransition('planned', 'backfill-verified')).toBe(true);
    expect(isLegalTransition('planned', 'postgres-primary')).toBe(false);
    expect(isLegalTransition('postgres-primary', 'rollback-active')).toBe(true);
    expect(isLegalTransition('final-postgres-only', 'planned')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// WriteRouter — operation-to-group resolution, no group spoofing
// ---------------------------------------------------------------------------

describe('WriteRouter', () => {
  it('rejects a route table whose version differs from the plan', () => {
    const machine = new RolloutStateMachine(makePlan());
    const table = makeTable({ version: 'rt-2' });
    expect(() => new WriteRouter(machine, table)).toThrow(/does not match plan/);
  });

  it('resolves a module operation to its declared group and route', () => {
    const machine = new RolloutStateMachine(makePlan());
    const router = new WriteRouter(machine, makeTable());
    const decision = router.resolve({ module: 'auth', operation: 'createUser' });
    expect(decision.groupId).toBe('auth');
    expect(decision.route).toBe('sqlite');
    expect(decision.blocked).toBe(false);
  });

  it('prefers an exact (module, operation) rule over the module-wide rule', () => {
    const machine = new RolloutStateMachine(makePlan());
    const router = new WriteRouter(machine, makeTable());
    const decision = router.resolve({ module: 'declarations', operation: 'import' });
    expect(decision.groupId).toBe('declarations');
  });

  it('ignores any caller-supplied group (anti group-spoofing)', () => {
    const machine = new RolloutStateMachine(makePlan());
    const router = new WriteRouter(machine, makeTable());
    // A spoofed `group` property must not influence resolution.
    const decision = router.resolve({
      module: 'auth',
      operation: 'createUser',
      group: 'declarations',
    });
    expect(decision.groupId).toBe('auth');
  });

  it('blocks unknown route-table coverage instead of guessing a route', () => {
    const machine = new RolloutStateMachine(makePlan());
    const router = new WriteRouter(machine, makeTable());
    const decision = router.resolve({ module: 'reporting', operation: 'write' });
    expect(decision.blocked).toBe(true);
    expect(decision.reason).toMatch(/No route-table coverage/);
  });

  it('routes a postgres-primary group to postgres with no sqlite fallback', () => {
    const machine = new RolloutStateMachine(makePlan());
    for (const toState of [
      'backfill-verified',
      'dual-write-baking',
      'promotion-ready',
      'postgres-primary',
    ]) {
      machine.transition(transitionArgs({ groupId: 'auth', toState }));
    }
    const router = new WriteRouter(machine, makeTable());
    const decision = router.resolve({ module: 'auth', operation: 'createUser' });
    expect(decision.route).toBe('postgres');
    expect(decision.blocked).toBe(false);
  });

  it('reports blocked when the resolved group health is blocked', () => {
    const plan = makePlan({
      rolloutGroups: [
        createRolloutGroup({ groupId: 'auth', description: 'auth', health: 'blocked' }),
        createRolloutGroup({
          groupId: 'declarations',
          description: 'decl',
          health: 'ready',
        }),
      ],
    });
    const machine = new RolloutStateMachine(plan);
    const router = new WriteRouter(machine, makeTable());
    const decision = router.resolve({ module: 'auth', operation: 'createUser' });
    expect(decision.blocked).toBe(true);
    expect(decision.reason).toMatch(/health is blocked/);
  });
});
