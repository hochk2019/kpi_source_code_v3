import { describe, it, expect } from 'vitest';

import {
  createCutoverPlan,
  createRolloutGroup,
  createEvidenceEntry,
  createRouteTransition,
  createInMemoryAuditEvidenceStore,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import { RolloutStateMachine } from '../../server-v4/src/cutover/rolloutStateMachine.ts';
import {
  projectGroupHealth,
  projectEnvironmentHealth,
  handleHealthDashboard,
} from '../../server-v4/src/cutover/healthProjection.ts';
import {
  createAlertAdapter,
  createRecordingAlertSink,
  buildAlertIntent,
  shouldAlert,
} from '../../server-v4/src/cutover/alertAdapter.ts';

// ---------------------------------------------------------------------------
// Fixtures (pure — no I/O, no DB, no secret material)
// ---------------------------------------------------------------------------

const PLAN_ID = 'plan-6-1';
const TARGET = 'env-prod-target';
const STARTED_AT = '2026-02-01T00:00:00.000Z';
const COLLECTED_AT = '2026-02-02T00:00:00.000Z';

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

function group(groupId, state, health = 'ready') {
  return createRolloutGroup({ groupId, description: `${groupId} surface`, state, health });
}

function passEvidence(kind, groupId, status = 'pass') {
  return createEvidenceEntry({
    evidenceId: `${kind}-${groupId}`,
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    kind,
    status,
    collectedAt: COLLECTED_AT,
    correlationId: `corr-${kind}-${groupId}`,
    payload: { details: { rolloutGroupId: groupId } },
  });
}

/** A minimal passing BakeEvaluation-shaped object for the group. */
function bakePass(groupId) {
  return {
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    groupId,
    pass: true,
    health: 'ready',
    breaches: [],
    alert: false,
    metrics: { sampleSize: 100, missingTelemetryCount: 0 },
  };
}

function bakeDegraded(groupId) {
  return {
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    groupId,
    pass: false,
    health: 'degraded',
    breaches: [{ code: 'error-ratio-exceeded', observed: 0.2, threshold: 0.05 }],
    alert: true,
    metrics: { sampleSize: 100, missingTelemetryCount: 0 },
  };
}

/** Fully-gated store for a postgres-primary group. */
function fullyGatedStore(groupId) {
  const store = createInMemoryAuditEvidenceStore();
  store.append(passEvidence('provisioning', groupId));
  store.append(passEvidence('schema-migration', groupId));
  store.append(passEvidence('reconciliation', groupId));
  return store;
}

// ---------------------------------------------------------------------------
// Health policy: non-relational source is NEVER `ready`
// ---------------------------------------------------------------------------

describe('healthProjection — non-relational source policy', () => {
  it('a postgres-primary group with all gates pass is `ready`', () => {
    const plan = makePlan([group('auth', 'postgres-primary')]);
    const machine = new RolloutStateMachine(plan);
    const store = fullyGatedStore('auth');
    store.append({
      ...passEvidence('dual-write-bake', 'auth'),
    });

    const snap = projectEnvironmentHealth({
      plan,
      machine,
      evidenceStore: store,
      groupInputs: { auth: { bake: bakePass('auth') } },
      generatedAt: COLLECTED_AT,
    });

    expect(snap.health).toBe('ready');
    const g = snap.groups[0];
    expect(g.persistenceSource).toBe('postgres');
    expect(g.health).toBe('ready');
    expect(g.provisioningStatus).toBe('pass');
    expect(g.freshGateStatus).toBe('pass');
  });

  it('a dual-write-baking (sqlite-dual-write) group is never `ready` even with all gates pass', () => {
    const plan = makePlan([group('auth', 'dual-write-baking')]);
    const machine = new RolloutStateMachine(plan);
    const store = fullyGatedStore('auth');

    const snap = projectGroupHealth({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET,
      group: plan.rolloutGroups[0],
      machine,
      entries: store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET }),
      inputs: { bake: bakePass('auth') },
    });

    expect(snap.persistenceSource).toBe('sqlite-dual-write');
    // Non-relational source cannot be ready; degrades at best.
    expect(snap.health).toBe('degraded');
    expect(snap.reason).toContain('non-relational-source');
  });

  it('a planned (sqlite) group with missing gates is `blocked`', () => {
    const plan = makePlan([group('auth', 'planned', 'blocked')]);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();

    const snap = projectEnvironmentHealth({
      plan,
      machine,
      evidenceStore: store,
      generatedAt: COLLECTED_AT,
    });

    expect(snap.groups[0].persistenceSource).toBe('sqlite');
    expect(snap.groups[0].health).toBe('blocked');
    // Unknown coverage is fail-closed.
    expect(snap.groups[0].provisioningStatus).toBe('unknown');
  });
});

// ---------------------------------------------------------------------------
// Blocked / degraded evidence propagation
// ---------------------------------------------------------------------------

describe('healthProjection — evidence + overlays', () => {
  it('blocked provisioning evidence blocks a postgres-primary group', () => {
    const plan = makePlan([group('teams', 'postgres-primary')]);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();
    store.append(passEvidence('provisioning', 'teams', 'blocked'));
    store.append(passEvidence('schema-migration', 'teams'));
    store.append(passEvidence('reconciliation', 'teams'));

    const snap = projectEnvironmentHealth({
      plan,
      machine,
      evidenceStore: store,
      groupInputs: { teams: { bake: bakePass('teams') } },
      generatedAt: COLLECTED_AT,
    });

    expect(snap.health).toBe('blocked');
    expect(snap.groups[0].provisioningStatus).toBe('blocked');
    expect(snap.groups[0].reason).toContain('provisioning=blocked');
  });

  it('a bake breach degrades an otherwise-ready group', () => {
    const plan = makePlan([group('reporting', 'postgres-primary')]);
    const machine = new RolloutStateMachine(plan);
    const store = fullyGatedStore('reporting');

    const snap = projectGroupHealth({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET,
      group: plan.rolloutGroups[0],
      machine,
      entries: store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET }),
      inputs: { bake: bakeDegraded('reporting') },
    });

    expect(snap.health).toBe('degraded');
    expect(snap.bake?.pass).toBe(false);
    expect(snap.bake?.breachCodes).toContain('error-ratio-exceeded');
  });

  it('surfaces guard status and rollback availability + last transition', () => {
    const plan = makePlan([group('declaration-importer', 'postgres-primary')]);
    const machine = new RolloutStateMachine(plan);
    const store = fullyGatedStore('declaration-importer');
    const transition = createRouteTransition({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET,
      groupId: 'declaration-importer',
      previousRoute: 'sqlite',
      newRoute: 'postgres',
      approver: 'op',
      effectiveAt: COLLECTED_AT,
      correlationId: 'corr-tr',
    });

    const guard = {
      outcome: 'allow',
      reasonCode: 'allowed-not-migrated',
      health: 'ready',
      evidence: passEvidence('declaration-guard', 'declaration-importer'),
    };

    const snap = projectGroupHealth({
      planId: PLAN_ID,
      targetEnvironmentId: TARGET,
      group: plan.rolloutGroups[0],
      machine,
      entries: store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET }),
      inputs: { bake: bakePass('declaration-importer'), guard, lastTransition: transition, rollbackRoute: 'sqlite' },
    });

    expect(snap.guardStatus).toBe('active-allow');
    expect(snap.rollbackAvailable).toBe(true);
    expect(snap.lastTransition?.correlationId).toBe('corr-tr');
  });

  it('environment health is the worst across groups', () => {
    const plan = makePlan([
      group('auth', 'postgres-primary'),
      group('teams', 'dual-write-baking'),
    ]);
    const machine = new RolloutStateMachine(plan);
    const store = createInMemoryAuditEvidenceStore();
    for (const g of ['auth', 'teams']) {
      store.append(passEvidence('provisioning', g));
      store.append(passEvidence('schema-migration', g));
      store.append(passEvidence('reconciliation', g));
    }

    const snap = projectEnvironmentHealth({
      plan,
      machine,
      evidenceStore: store,
      groupInputs: { auth: { bake: bakePass('auth') }, teams: { bake: bakePass('teams') } },
      generatedAt: COLLECTED_AT,
    });

    // teams is dual-write-baking => degraded; auth is ready => env degraded.
    expect(snap.health).toBe('degraded');
    expect(snap.reason).toContain('teams');
  });
});

// ---------------------------------------------------------------------------
// Dashboard handler (read-only, pure)
// ---------------------------------------------------------------------------

describe('handleHealthDashboard', () => {
  it('returns 200 for ready, 503 for blocked', () => {
    const plan = makePlan([group('auth', 'postgres-primary')]);
    const machine = new RolloutStateMachine(plan);
    const readyStore = fullyGatedStore('auth');
    const ready = handleHealthDashboard({
      plan,
      machine,
      evidenceStore: readyStore,
      groupInputs: { auth: { bake: bakePass('auth') } },
      generatedAt: COLLECTED_AT,
    });
    expect(ready.status).toBe(200);
    expect(ready.body.health).toBe('ready');

    const blockedPlan = makePlan([group('auth', 'planned', 'blocked')]);
    const blocked = handleHealthDashboard({
      plan: blockedPlan,
      machine: new RolloutStateMachine(blockedPlan),
      evidenceStore: createInMemoryAuditEvidenceStore(),
      generatedAt: COLLECTED_AT,
    });
    expect(blocked.status).toBe(503);
    expect(blocked.body.health).toBe('blocked');
  });
});

// ---------------------------------------------------------------------------
// Alert adapter — redaction, correlation, transition gating
// ---------------------------------------------------------------------------

describe('alertAdapter', () => {
  function snapshot(overrides) {
    return {
      planId: PLAN_ID,
      targetEnvironmentId: TARGET,
      groupId: 'auth',
      persistenceSource: 'postgres',
      state: 'postgres-primary',
      health: 'blocked',
      guardStatus: 'n/a',
      provisioningStatus: 'blocked',
      schemaStatus: 'pass',
      reconciliationStatus: 'pass',
      freshGateStatus: 'blocked',
      lastEvidenceIds: { provisioning: 'provisioning-auth' },
      rollbackAvailable: false,
      reason: 'provisioning=blocked',
      ...overrides,
    };
  }

  it('emits a redacted critical alert on transition into blocked', () => {
    const sink = createRecordingAlertSink();
    const adapter = createAlertAdapter(sink);
    const intent = adapter.onGroupTransition({
      previous: snapshot({ health: 'ready', reason: 'ready' }),
      next: snapshot(),
      context: { correlationId: 'corr-1', runbookUrl: 'https://runbook/auth', owner: 'sre' },
    });

    expect(intent).toBeDefined();
    expect(intent.severity).toBe('critical');
    expect(intent.health).toBe('blocked');
    expect(intent.correlationId).toBe('corr-1');
    expect(intent.evidenceIds).toContain('provisioning-auth');
    expect(intent.runbookUrl).toBe('https://runbook/auth');
    expect(sink.intents).toHaveLength(1);
  });

  it('emits a warning alert on transition into degraded', () => {
    const sink = createRecordingAlertSink();
    const adapter = createAlertAdapter(sink);
    const intent = adapter.onGroupTransition({
      previous: snapshot({ health: 'ready', reason: 'ready' }),
      next: snapshot({ health: 'degraded', reason: 'bake=degraded' }),
      context: { correlationId: 'corr-2' },
    });
    expect(intent.severity).toBe('warning');
    expect(intent.health).toBe('degraded');
  });

  it('does NOT alert on recovery to ready', () => {
    const sink = createRecordingAlertSink();
    const adapter = createAlertAdapter(sink);
    const intent = adapter.onGroupTransition({
      previous: snapshot({ health: 'blocked' }),
      next: snapshot({ health: 'ready', reason: 'ready' }),
      context: { correlationId: 'corr-3' },
    });
    expect(intent).toBeUndefined();
    expect(sink.intents).toHaveLength(0);
  });

  it('does NOT re-alert when health and reason are unchanged', () => {
    const sink = createRecordingAlertSink();
    const adapter = createAlertAdapter(sink);
    adapter.onGroupTransition({
      previous: snapshot({ health: 'ready', reason: 'ready' }),
      next: snapshot(),
      context: { correlationId: 'corr-a' },
    });
    const second = adapter.onGroupTransition({
      previous: snapshot(),
      next: snapshot(),
      context: { correlationId: 'corr-b' },
    });
    expect(second).toBeUndefined();
    expect(sink.intents).toHaveLength(1);
  });

  it('re-alerts when still blocked but the reason changed', () => {
    expect(
      shouldAlert({
        previousHealth: 'blocked',
        nextHealth: 'blocked',
        previousReason: 'provisioning=blocked',
        nextReason: 'schema=blocked',
      }),
    ).toBe(true);
  });

  it('buildAlertIntent rejects a ready snapshot', () => {
    expect(() => buildAlertIntent({ snapshot: snapshot({ health: 'ready' }), correlationId: 'x' })).toThrow();
  });

  it('buildAlertIntent rejects a reason carrying secret material', () => {
    expect(() =>
      buildAlertIntent({
        snapshot: snapshot({ reason: 'password=hunter2' }),
        correlationId: 'x',
      }),
    ).toThrow(/Redaction/);
  });
});
