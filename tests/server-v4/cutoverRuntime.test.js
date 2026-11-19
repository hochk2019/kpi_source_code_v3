import { describe, expect, it } from 'vitest';

import {
  createCutoverPlan,
  createRolloutGroup,
  createInMemoryAuditEvidenceStore,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import { createRecordingAlertSink } from '../../server-v4/src/cutover/alertAdapter.ts';
import {
  composeCutoverRuntime,
  isCutoverRuntimeEnabled,
  parseCutoverEnabledFlag,
  validateFinalNoFallback,
  assertFinalNoFallback,
  checkSqliteRetirementReady,
} from '../../server-v4/src/cutover/cutoverRuntime.ts';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const PLAN_ID = 'plan-cut';
const TARGET = 'env-prod';

function makePlan(groups) {
  const rolloutGroups =
    groups ??
    [
      createRolloutGroup({ groupId: 'auth', description: 'auth writes' }),
      createRolloutGroup({ groupId: 'declarations', description: 'declaration writes' }),
    ];
  return createCutoverPlan({
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    startedAt: '2026-01-01T00:00:00.000Z',
    operatorOwner: 'op',
    rollbackPolicyVersion: 'rbk-v1',
    routeTableVersion: 'rt-v1',
    rolloutGroups,
  });
}

const ROUTE_RULES = [
  { module: 'auth', groupId: 'auth' },
  { module: 'declarations', groupId: 'declarations' },
];

function composeEnabled(overrides = {}) {
  const plan = overrides.plan ?? makePlan();
  return composeCutoverRuntime({
    featureConfig: { cutoverEnabled: true, persistenceMode: 'postgres' },
    plan,
    routeRules: overrides.routeRules ?? ROUTE_RULES,
    evidenceStore: overrides.evidenceStore ?? createInMemoryAuditEvidenceStore(),
    alertSink: overrides.alertSink ?? createRecordingAlertSink(),
    declarationPolicy: overrides.declarationPolicy,
  });
}

// ---------------------------------------------------------------------------
// Feature/config gate
// ---------------------------------------------------------------------------

describe('cutover feature gate', () => {
  it('is OFF by default (cutoverEnabled unset)', () => {
    expect(isCutoverRuntimeEnabled({ persistenceMode: 'postgres' })).toBe(false);
    expect(isCutoverRuntimeEnabled({ persistenceMode: 'sqlite-dual-write' })).toBe(false);
  });

  it('is OFF for postgres mode without the flag (behavior unchanged)', () => {
    const runtime = composeCutoverRuntime({
      featureConfig: { persistenceMode: 'postgres' },
      plan: makePlan(),
      routeRules: ROUTE_RULES,
      evidenceStore: createInMemoryAuditEvidenceStore(),
      alertSink: createRecordingAlertSink(),
    });
    expect(runtime.enabled).toBe(false);
    if (!runtime.enabled) {
      expect(runtime.reason).toMatch(/disabled/);
    }
  });

  it('is ON only when cutoverEnabled === true', () => {
    expect(isCutoverRuntimeEnabled({ cutoverEnabled: true, persistenceMode: 'postgres' })).toBe(
      true,
    );
  });

  it('parses env-style flag values', () => {
    expect(parseCutoverEnabledFlag('1')).toBe(true);
    expect(parseCutoverEnabledFlag('true')).toBe(true);
    expect(parseCutoverEnabledFlag('TRUE')).toBe(true);
    expect(parseCutoverEnabledFlag('0')).toBe(false);
    expect(parseCutoverEnabledFlag('false')).toBe(false);
    expect(parseCutoverEnabledFlag(undefined)).toBe(false);
    expect(parseCutoverEnabledFlag(null)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Composition wiring
// ---------------------------------------------------------------------------

describe('composeCutoverRuntime (enabled)', () => {
  it('wires state machine, router, route table and alert adapter', () => {
    const runtime = composeEnabled();
    expect(runtime.enabled).toBe(true);
    if (!runtime.enabled) return;
    expect(runtime.routeTable.version).toBe('rt-v1');
    expect(runtime.stateMachine.stateOf('auth')).toBe('planned');
    // Router resolves module -> group via the plan's route table.
    const resolution = runtime.router.resolve({ module: 'auth' });
    expect(resolution.groupId).toBe('auth');
    // Planned auth group is blocked (default group health is blocked).
    expect(resolution.blocked).toBe(true);
  });

  it('router does not trust a caller-supplied group (unknown module blocked)', () => {
    const runtime = composeEnabled();
    if (!runtime.enabled) throw new Error('expected enabled');
    const resolution = runtime.router.resolve({ module: 'unknown-surface' });
    expect(resolution.blocked).toBe(true);
    expect(resolution.reason).toMatch(/coverage/);
  });

  it('projectHealth returns an environment snapshot', () => {
    const runtime = composeEnabled();
    if (!runtime.enabled) throw new Error('expected enabled');
    const snapshot = runtime.projectHealth({ generatedAt: '2026-01-02T00:00:00.000Z' });
    expect(snapshot.planId).toBe(PLAN_ID);
    expect(snapshot.targetEnvironmentId).toBe(TARGET);
    expect(Array.isArray(snapshot.groups)).toBe(true);
  });

  it('guardImporterWrite fails closed when no declaration policy is present', () => {
    const runtime = composeEnabled();
    if (!runtime.enabled) throw new Error('expected enabled');
    const decision = runtime.guardImporterWrite({
      rolloutGroupId: 'declarations',
      request: {
        operation: 'ecus-commit',
        correlationId: 'corr-imp-1',
        scopeCandidates: [],
      },
      now: () => '2026-01-02T00:00:00.000Z',
    });
    expect(decision.outcome).toBe('block');
  });

  it('rejects route rules referencing an undeclared group', () => {
    expect(() =>
      composeEnabled({ routeRules: [{ module: 'auth', groupId: 'ghost' }] }),
    ).toThrow(/undeclared group/);
  });

  it('evaluateGate returns a fail-closed result when no evidence exists', () => {
    const runtime = composeEnabled();
    if (!runtime.enabled) throw new Error('expected enabled');
    const result = runtime.evaluateGate({
      now: '2026-01-02T00:00:00.000Z',
      maxAgeMs: 48 * 60 * 60 * 1000,
      approver: 'release-owner',
      policyVersion: 'gate-v1',
      correlationId: 'corr-1',
      declarationGroupIds: ['declarations'],
    });
    expect(result.pass).toBe(false);
    expect(result.unmet.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Final no-fallback validator
// ---------------------------------------------------------------------------

const FINAL_OK_CONFIG = {
  dbFile: null,
  persistenceMode: 'postgres',
  postgresUrl: 'secret://kpi/pg-runtime',
  postgresLegacySqliteFallback: false,
};

describe('validateFinalNoFallback', () => {
  it('passes for a strict postgres-only config', () => {
    const result = validateFinalNoFallback(FINAL_OK_CONFIG);
    expect(result.ok).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('rejects non-postgres persistence mode', () => {
    const result = validateFinalNoFallback({
      ...FINAL_OK_CONFIG,
      persistenceMode: 'sqlite-dual-write',
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain('MODE_NOT_POSTGRES');
  });

  it('rejects enabled legacy SQLite fallback', () => {
    const result = validateFinalNoFallback({
      ...FINAL_OK_CONFIG,
      postgresLegacySqliteFallback: true,
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain(
      'LEGACY_SQLITE_FALLBACK_ENABLED',
    );
  });

  it('rejects a missing PostgreSQL URL', () => {
    const result = validateFinalNoFallback({ ...FINAL_OK_CONFIG, postgresUrl: null });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain('MISSING_POSTGRES_URL');
  });

  it('rejects a configured dbFile (latent SQLite route)', () => {
    const result = validateFinalNoFallback({
      ...FINAL_OK_CONFIG,
      dbFile: '/var/data/storage.sqlite',
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain('DBFILE_DEMANDED_FOR_PRIMARY');
  });

  it('reports EVERY violation at once (fail-closed, full picture)', () => {
    const result = validateFinalNoFallback({
      dbFile: '/var/data/storage.sqlite',
      persistenceMode: 'sqlite-dual-write',
      postgresUrl: null,
      postgresLegacySqliteFallback: true,
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code).sort()).toEqual(
      [
        'DBFILE_DEMANDED_FOR_PRIMARY',
        'LEGACY_SQLITE_FALLBACK_ENABLED',
        'MISSING_POSTGRES_URL',
        'MODE_NOT_POSTGRES',
      ].sort(),
    );
  });
});

describe('assertFinalNoFallback', () => {
  const finalGroups = [
    createRolloutGroup({
      groupId: 'auth',
      description: 'auth',
      state: 'final-postgres-only',
      health: 'ready',
      route: 'postgres',
    }),
  ];
  const nonFinalGroups = [
    createRolloutGroup({ groupId: 'auth', description: 'auth' }),
  ];

  it('throws when a group is final and config permits fallback', () => {
    expect(() =>
      assertFinalNoFallback({
        config: { ...FINAL_OK_CONFIG, postgresLegacySqliteFallback: true },
        groups: finalGroups,
      }),
    ).toThrow(/Final no-fallback validation failed/);
  });

  it('does not throw when a group is final and config is strict', () => {
    const result = assertFinalNoFallback({ config: FINAL_OK_CONFIG, groups: finalGroups });
    expect(result.ok).toBe(true);
  });

  it('is a no-op when no group is in final mode (behavior unchanged)', () => {
    // A fallback-permitting config must NOT throw when nothing is final.
    const result = assertFinalNoFallback({
      config: { ...FINAL_OK_CONFIG, postgresLegacySqliteFallback: true },
      groups: nonFinalGroups,
    });
    expect(result.ok).toBe(false); // reports the violation
    // but did not throw because no group is final
  });
});

// ---------------------------------------------------------------------------
// SQLite retirement checker (report-only)
// ---------------------------------------------------------------------------

describe('checkSqliteRetirementReady', () => {
  const promotedGroups = [
    createRolloutGroup({
      groupId: 'auth',
      description: 'auth',
      state: 'postgres-primary',
      health: 'ready',
      route: 'postgres',
    }),
  ];

  it('reports retirement-ready when every precondition holds', () => {
    const result = checkSqliteRetirementReady({
      groups: promotedGroups,
      retentionSatisfied: true,
      restoreDrillPassed: true,
      freshGatePassed: true,
      repairQueueDrained: true,
    });
    expect(result.status).toBe('retirement-ready');
  });

  it('reports not-ready and lists unmet conditions when retention missing', () => {
    const result = checkSqliteRetirementReady({
      groups: promotedGroups,
      retentionSatisfied: false,
      restoreDrillPassed: true,
      freshGatePassed: true,
      repairQueueDrained: true,
    });
    expect(result.status).toBe('not-ready');
    if (result.status === 'not-ready') {
      expect(result.unmet).toContain('retention window not satisfied');
    }
  });

  it('reports not-ready when a group is not yet promoted', () => {
    const result = checkSqliteRetirementReady({
      groups: [createRolloutGroup({ groupId: 'auth', description: 'auth' })],
      retentionSatisfied: true,
      restoreDrillPassed: true,
      freshGatePassed: true,
      repairQueueDrained: true,
    });
    expect(result.status).toBe('not-ready');
  });
});
