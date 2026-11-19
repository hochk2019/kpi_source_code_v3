import { describe, expect, it } from 'vitest';

import { buildDeclarationWriteCutoverStatus } from '../../server-v4/src/app/declarationsWriteCutover.ts';
import { createEmptyImporterCompatTrafficSnapshot } from '../../server-v4/src/app/importerCompatTraffic.ts';

function createShadowGroup(overrides = {}) {
  return {
    id: 'declarations-shadow-alerts',
    label: 'Alerts config/review',
    status: 'pass',
    detail: 'Alerts routes are green.',
    compatRouteIds: ['alerts-list'],
    observedCompatHits: 0,
    blockedCompatHits: 0,
    ...overrides,
  };
}

describe('declarations write cutover policy', () => {
  it('is ready only when shadow parity is green and migrated compat routes are blocked with zero hits', () => {
    const status = buildDeclarationWriteCutoverStatus({
      shadowGroups: [createShadowGroup()],
      importerCompat: createEmptyImporterCompatTrafficSnapshot('block-migrated'),
    });

    expect(status).toMatchObject({
      readiness: 'ready',
      recommendedWritePath: 'canonical-v4',
      requiredGuardMode: 'block-migrated',
      observedGuardMode: 'block-migrated',
      observedMigratedCompatHits: 0,
      shadowGateStatus: 'pass',
    });
    expect(status.summary).toContain('ready');
    expect(status.operatorAction).toContain('/api/v4/declarations/*');
    expect(status.verificationGates).toEqual([
      'postgresDeclarationsRoute',
      'legacyCompatRoutes',
      'importerCompatTraffic',
      'runtimeRoutes',
      'v4RolloutStatus',
    ]);
    expect(status.rollbackSteps[0]).toContain('KPI_API_IMPORTER_COMPAT_GUARD_MODE=off');
  });

  it('holds cutover when compat guard mode is not enforcing migrated legacy blocks', () => {
    const status = buildDeclarationWriteCutoverStatus({
      shadowGroups: [createShadowGroup()],
      importerCompat: createEmptyImporterCompatTrafficSnapshot('off'),
    });

    expect(status).toMatchObject({
      readiness: 'hold',
      recommendedWritePath: 'monolith-legacy',
      observedGuardMode: 'off',
      shadowGateStatus: 'pass',
    });
    expect(status.blockers).toContain(
      'Compat guard mode must be `block-migrated` before declarations write cutover.',
    );
    expect(status.operatorAction).toContain('monolith `/api/*` write flows');
  });

  it('blocks cutover when any declaration shadow group is still failing', () => {
    const status = buildDeclarationWriteCutoverStatus({
      shadowGroups: [
        createShadowGroup({
          id: 'declarations-shadow-ecus-preview-commit',
          label: 'ECUS preview/commit',
          status: 'fail',
          detail: 'Canonical ECUS routes are missing.',
        }),
      ],
      importerCompat: createEmptyImporterCompatTrafficSnapshot('block-migrated'),
    });

    expect(status).toMatchObject({
      readiness: 'blocked',
      recommendedWritePath: 'monolith-legacy',
      shadowGateStatus: 'fail',
    });
    expect(status.detail).toContain('ECUS preview/commit');
    expect(status.operatorAction).toContain('shadow parity failures');
  });
});

// ===========================================================================
// Task 5.1 — DeclarationCutoverPolicy + DeclarationMigrationGuard
// ===========================================================================

import { vi } from 'vitest';

import { createInMemoryAuditEvidenceStore } from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import {
  createDeclarationCutoverPolicy,
  findMigratedMarker,
  policyCoversOperation,
  canonicalizeScopeKey,
} from '../../server-v4/src/cutover/declarationCutoverPolicy.ts';
import {
  assertImporterWriteAllowed,
  evaluateImporterWriteGuard,
  DeclarationMigrationGuardError,
} from '../../server-v4/src/cutover/declarationMigrationGuard.ts';

const GUARD_FIXED_NOW = () => '2026-02-01T00:00:00.000Z';

function makeGuardPolicy(overrides = {}) {
  return createDeclarationCutoverPolicy({
    policyVersion: '2026.02.1',
    planId: 'plan-a',
    targetEnvironmentId: 'env-prod',
    rolloutGroupId: 'declaration-importer',
    approvedBy: 'redacted://approver/data-owner',
    approvedAt: '2026-01-15T00:00:00.000Z',
    guardMode: 'block-migrated',
    effectiveOperations: ['ecus-commit'],
    migratedMarkers: [
      { scopeKey: '10865541563_HN', scopeKind: 'declaration-key', markerReference: 'mig-ev-1' },
    ],
    ...overrides,
  });
}

/** A fake SQLite importer store; records whether the write was reached. */
function makeFakeImporterStore() {
  return {
    commitImportedDeclarations: vi.fn().mockResolvedValue(undefined),
  };
}

describe('DeclarationCutoverPolicy builder', () => {
  it('builds and freezes an approved policy', () => {
    const policy = makeGuardPolicy();
    expect(policy.policyVersion).toBe('2026.02.1');
    expect(Object.isFrozen(policy)).toBe(true);
    expect(Object.isFrozen(policy.migratedMarkers)).toBe(true);
    expect(() => {
      policy.guardMode = 'off';
    }).toThrow();
    expect(policy.guardMode).toBe('block-migrated');
  });

  it('canonicalizes migrated marker scope keys', () => {
    const policy = makeGuardPolicy();
    expect(policy.migratedMarkers[0].scopeKey).toBe(canonicalizeScopeKey('10865541563_HN'));
  });

  it('rejects invalid guard mode', () => {
    expect(() => makeGuardPolicy({ guardMode: 'nope' })).toThrow(/invalid guardMode/);
  });

  it('rejects invalid scope kind', () => {
    expect(() =>
      makeGuardPolicy({
        migratedMarkers: [{ scopeKey: 'x', scopeKind: 'bogus', markerReference: 'r' }],
      }),
    ).toThrow(/invalid scopeKind/);
  });

  it('rejects empty required fields', () => {
    expect(() => makeGuardPolicy({ approvedBy: '  ' })).toThrow(/approvedBy/);
    expect(() => makeGuardPolicy({ effectiveOperations: [] })).toThrow(/effectiveOperations/);
  });

  it('rejects duplicate migrated markers', () => {
    expect(() =>
      makeGuardPolicy({
        migratedMarkers: [
          { scopeKey: 'A_HN', scopeKind: 'declaration-key', markerReference: 'r1' },
          { scopeKey: 'a_hn', scopeKind: 'declaration-key', markerReference: 'r2' },
        ],
      }),
    ).toThrow(/duplicate migrated marker/);
  });
});

describe('migrated-marker lookup', () => {
  it('resolves markers from the approved policy only (canonicalized match)', () => {
    const policy = makeGuardPolicy();
    const found = findMigratedMarker(policy, [
      { scopeKind: 'declaration-key', scopeKey: '10865541563_hn' },
    ]);
    expect(found?.markerReference).toBe('mig-ev-1');
  });

  it('returns undefined for scopes not in the policy', () => {
    const policy = makeGuardPolicy();
    expect(
      findMigratedMarker(policy, [{ scopeKind: 'declaration-key', scopeKey: 'other_key' }]),
    ).toBeUndefined();
  });

  it('reports operation coverage', () => {
    const policy = makeGuardPolicy();
    expect(policyCoversOperation(policy, 'ecus-commit')).toBe(true);
    expect(policyCoversOperation(policy, 'other-op')).toBe(false);
  });
});

describe('DeclarationMigrationGuard evaluation', () => {
  it('blocks a migrated scope in block-migrated mode', () => {
    const store = createInMemoryAuditEvidenceStore();
    const decision = evaluateImporterWriteGuard({
      policy: makeGuardPolicy(),
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      rolloutGroupId: 'declaration-importer',
      request: {
        operation: 'ecus-commit',
        correlationId: 'corr-block',
        scopeCandidates: [{ scopeKind: 'declaration-key', scopeKey: '10865541563_HN' }],
      },
      store,
      now: GUARD_FIXED_NOW,
    });

    expect(decision.outcome).toBe('block');
    expect(decision.reasonCode).toBe('blocked-migrated-scope');
    expect(decision.health).toBe('blocked');
    expect(decision.matchedMarker?.markerReference).toBe('mig-ev-1');

    const evidence = decision.evidence;
    expect(evidence.kind).toBe('declaration-guard');
    expect(evidence.status).toBe('blocked');
    expect(evidence.correlationId).toBe('corr-block');
    expect(evidence.payload.details.rolloutGroupId).toBe('declaration-importer');
    expect(evidence.payload.details.operation).toBe('ecus-commit');
    expect(evidence.payload.details.migratedMarkerReference).toBe('mig-ev-1');
    expect(evidence.payload.details.policyVersion).toBe('2026.02.1');
    expect(store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' }).length).toBe(1);
  });

  it('allows a non-migrated scope in block-migrated mode', () => {
    const decision = evaluateImporterWriteGuard({
      policy: makeGuardPolicy(),
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      rolloutGroupId: 'declaration-importer',
      request: {
        operation: 'ecus-commit',
        correlationId: 'corr-allow',
        scopeCandidates: [{ scopeKind: 'declaration-key', scopeKey: 'fresh_key' }],
      },
      now: GUARD_FIXED_NOW,
    });
    expect(decision.outcome).toBe('allow');
    expect(decision.reasonCode).toBe('allowed-not-migrated');
    expect(decision.health).toBe('ready');
    expect(decision.evidence.status).toBe('pass');
  });

  it('allows but records provenance when guard mode is off', () => {
    const decision = evaluateImporterWriteGuard({
      policy: makeGuardPolicy({ guardMode: 'off' }),
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      rolloutGroupId: 'declaration-importer',
      request: {
        operation: 'ecus-commit',
        correlationId: 'corr-off',
        scopeCandidates: [{ scopeKind: 'declaration-key', scopeKey: '10865541563_HN' }],
      },
      now: GUARD_FIXED_NOW,
    });
    expect(decision.outcome).toBe('allow');
    expect(decision.reasonCode).toBe('allowed-guard-off');
    expect(decision.health).toBe('degraded');
    expect(decision.evidence.status).toBe('degraded');
    expect(decision.evidence.payload.details.guardMode).toBe('off');
  });

  it('fails closed when policy is missing', () => {
    const decision = evaluateImporterWriteGuard({
      policy: null,
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      rolloutGroupId: 'declaration-importer',
      request: {
        operation: 'ecus-commit',
        correlationId: 'corr-nopolicy',
        scopeCandidates: [{ scopeKind: 'declaration-key', scopeKey: 'anything' }],
      },
      now: GUARD_FIXED_NOW,
    });
    expect(decision.outcome).toBe('block');
    expect(decision.reasonCode).toBe('blocked-policy-missing');
    expect(decision.health).toBe('blocked');
  });

  it('blocks operations outside the policy scope', () => {
    const decision = evaluateImporterWriteGuard({
      policy: makeGuardPolicy(),
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      rolloutGroupId: 'declaration-importer',
      request: {
        operation: 'unknown-op',
        correlationId: 'corr-oos',
        scopeCandidates: [{ scopeKind: 'declaration-key', scopeKey: 'fresh_key' }],
      },
      now: GUARD_FIXED_NOW,
    });
    expect(decision.outcome).toBe('block');
    expect(decision.reasonCode).toBe('blocked-operation-out-of-scope');
  });
});

describe('assertImporterWriteAllowed (guard before SQLite write)', () => {
  const guardContext = (policy) => ({
    policy,
    planId: 'plan-a',
    targetEnvironmentId: 'env-prod',
    rolloutGroupId: 'declaration-importer',
    now: GUARD_FIXED_NOW,
  });

  it('NEGATIVE: migrated record is rejected before the SQLite store is called', async () => {
    const store = makeFakeImporterStore();
    const request = {
      operation: 'ecus-commit',
      correlationId: 'corr-neg',
      scopeCandidates: [{ scopeKind: 'declaration-key', scopeKey: '10865541563_HN' }],
    };

    let thrown;
    try {
      assertImporterWriteAllowed({ ...guardContext(makeGuardPolicy()), request });
      await store.commitImportedDeclarations({ entries: [] });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DeclarationMigrationGuardError);
    expect(thrown.decision.reasonCode).toBe('blocked-migrated-scope');
    expect(store.commitImportedDeclarations).not.toHaveBeenCalled();
  });

  it('POSITIVE: a non-migrated record reaches the SQLite store write', async () => {
    const store = makeFakeImporterStore();
    assertImporterWriteAllowed({
      ...guardContext(makeGuardPolicy()),
      request: {
        operation: 'ecus-commit',
        correlationId: 'corr-pos',
        scopeCandidates: [{ scopeKind: 'declaration-key', scopeKey: 'fresh_key' }],
      },
    });
    await store.commitImportedDeclarations({ entries: [] });
    expect(store.commitImportedDeclarations).toHaveBeenCalledTimes(1);
  });

  it('NEGATIVE: missing policy blocks the write before the store call', async () => {
    const store = makeFakeImporterStore();
    expect(() =>
      assertImporterWriteAllowed({
        ...guardContext(null),
        request: {
          operation: 'ecus-commit',
          correlationId: 'corr-neg2',
          scopeCandidates: [{ scopeKind: 'declaration-key', scopeKey: 'fresh_key' }],
        },
      }),
    ).toThrow(DeclarationMigrationGuardError);
    expect(store.commitImportedDeclarations).not.toHaveBeenCalled();
  });
});
