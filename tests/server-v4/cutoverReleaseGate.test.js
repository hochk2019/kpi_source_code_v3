import { describe, expect, it } from 'vitest';

import {
  createCutoverPlan,
  createRolloutGroup,
  createEvidenceEntry,
  createInMemoryAuditEvidenceStore,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import {
  ENVIRONMENT_REQUIRED_KINDS,
  GROUP_REQUIRED_KINDS,
} from '../../server-v4/src/cutover/freshGateEvaluator.ts';
import {
  evaluateReleaseGate,
  MANDATORY_PROPERTY_TASKS,
  MANDATORY_PROPERTY_NUMBERS,
  REQUIRED_CODE_CHECKS,
} from '../../server-v4/src/cutover/releaseGate.ts';

/**
 * Task 7.3 — Automated release gate AGGREGATOR unit tests.
 *
 * Pure fixtures only (no DB, no shell, no secrets). Verifies:
 *   - all-pass fixture ⇒ gate passes + asserts no-push.
 *   - each failing case fails with a specific categorised reason:
 *       missing/failed code check, missing mandatory property,
 *       invalid vs valid deterministic-equivalence, stale fresh-gate,
 *       cross-target fresh-gate, historical (operator) evidence,
 *       violated / un-asserted no-push.
 */

const PLAN_ID = 'planA';
const OTHER_TARGET = 'envStage';
const TARGET = 'envProd';
const STARTED_MS = Date.parse('2026-01-01T00:00:00.000Z');
const NOW_MS = STARTED_MS + 24 * 60 * 60 * 1000; // start + 24h
const NOW_ISO = new Date(NOW_MS).toISOString();
const FRESH_ISO = new Date(STARTED_MS + 60 * 60 * 1000).toISOString(); // start + 1h
const STALE_ISO = new Date(STARTED_MS - 60 * 60 * 1000).toISOString(); // before start
const MAX_AGE_MS = 48 * 60 * 60 * 1000;

const GROUPS = ['grpone', 'grptwo'];

function buildPlan() {
  return createCutoverPlan({
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    startedAt: new Date(STARTED_MS).toISOString(),
    operatorOwner: 'ops',
    rollbackPolicyVersion: 'rbv1',
    routeTableVersion: 'rtv1',
    rolloutGroups: GROUPS.map((groupId) =>
      createRolloutGroup({ groupId, description: `group ${groupId}` }),
    ),
  });
}

/** Build a store that authorizes every declared group (all required kinds). */
function buildAllPassStore(options = {}) {
  const { collectedAt = FRESH_ISO, targetEnvironmentId = TARGET } = options;
  const store = createInMemoryAuditEvidenceStore();
  let seq = 0;
  const push = (kind, rolloutGroupId) => {
    seq += 1;
    store.append(
      createEvidenceEntry({
        evidenceId: `ev${seq}`,
        planId: PLAN_ID,
        targetEnvironmentId,
        kind,
        status: 'pass',
        collectedAt,
        correlationId: `corr${seq}`,
        payload: rolloutGroupId
          ? { details: { rolloutGroupId } }
          : { details: { scope: 'environment' } },
      }),
    );
  };
  // Environment-wide kinds (apply to all groups).
  for (const kind of ENVIRONMENT_REQUIRED_KINDS) push(kind);
  // Per-group kinds.
  for (const groupId of GROUPS) {
    for (const kind of GROUP_REQUIRED_KINDS) push(kind, groupId);
  }
  return store;
}

function buildFreshGateInput(options = {}) {
  return {
    plan: buildPlan(),
    evidenceStore: options.evidenceStore ?? buildAllPassStore(),
    now: NOW_ISO,
    maxAgeMs: MAX_AGE_MS,
    approver: 'release-owner',
    policyVersion: 'pv1',
    correlationId: 'gate-corr',
  };
}

function allPassCodeChecks() {
  return REQUIRED_CODE_CHECKS.map((kind) => ({
    kind,
    pass: true,
    reason: 'ok',
    source: 'code-check',
  }));
}

function allPassProperties() {
  return MANDATORY_PROPERTY_NUMBERS.map((property) => ({
    property,
    pass: true,
    reason: 'ok',
  }));
}

function baseInput(overrides = {}) {
  return {
    plan: buildPlan(),
    codeChecks: allPassCodeChecks(),
    propertyResults: allPassProperties(),
    equivalenceRecords: [],
    freshGate: buildFreshGateInput(),
    noPush: { asserted: true, containsPushCommand: false, detail: '' },
    ...overrides,
  };
}

describe('evaluateReleaseGate — all-pass fixture', () => {
  it('passes with no failures and asserts no-push', () => {
    const result = evaluateReleaseGate(baseInput());
    expect(result.pass).toBe(true);
    expect(result.failures).toEqual([]);
    expect(result.reasons).toEqual([]);
    expect(result.noPushAsserted).toBe(true);
    expect(result.freshGateResult.pass).toBe(true);
  });

  it('exposes the mandatory property policy for all 13 properties', () => {
    expect(MANDATORY_PROPERTY_NUMBERS).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
    ]);
    expect(MANDATORY_PROPERTY_TASKS[1]).toBe('1.3');
    expect(MANDATORY_PROPERTY_TASKS[13]).toBe('6.6');
  });
});

describe('evaluateReleaseGate — code checks', () => {
  it('fails when a code check failed', () => {
    const codeChecks = allPassCodeChecks().map((c) =>
      c.kind === 'build'
        ? { ...c, pass: false, reason: 'tsc error TS1005' }
        : c,
    );
    const result = evaluateReleaseGate(baseInput({ codeChecks }));
    expect(result.pass).toBe(false);
    const f = result.failures.find((x) => x.category === 'code-check');
    expect(f?.reason).toContain('build');
    expect(f?.reason).toContain('TS1005');
  });

  it('fails when a required code check is missing', () => {
    const codeChecks = allPassCodeChecks().filter(
      (c) => c.kind !== 'runtime-persistence-test',
    );
    const result = evaluateReleaseGate(baseInput({ codeChecks }));
    expect(result.pass).toBe(false);
    expect(
      result.reasons.some((r) =>
        r.includes('runtime-persistence-test') && r.includes('missing'),
      ),
    ).toBe(true);
  });

  it('rejects historical-only evidence as operator evidence', () => {
    const codeChecks = allPassCodeChecks().map((c) =>
      c.kind === 'unit-tests' ? { ...c, source: 'historical' } : c,
    );
    const result = evaluateReleaseGate(baseInput({ codeChecks }));
    expect(result.pass).toBe(false);
    const f = result.failures.find((x) => x.category === 'operator-evidence');
    expect(f?.reason).toContain('historical');
    expect(f?.reason).toContain('unit-tests');
  });
});

describe('evaluateReleaseGate — mandatory safety properties', () => {
  it('fails when a mandatory property lacks a pass result', () => {
    const propertyResults = allPassProperties().filter((p) => p.property !== 7);
    const result = evaluateReleaseGate(baseInput({ propertyResults }));
    expect(result.pass).toBe(false);
    const f = result.failures.find((x) => x.category === 'mandatory-property');
    expect(f?.reason).toContain('Property 7');
    expect(f?.reason).toContain('4.4'); // task id mapping
  });

  it('accepts a valid approved deterministic-equivalence record in place of a PBT', () => {
    const propertyResults = allPassProperties().filter((p) => p.property !== 7);
    const equivalenceRecords = [
      {
        property: 7,
        reason: 'PBT cannot spawn isolated PG; equivalent deterministic matrix used',
        testMatrix: 'matrix-p7',
        seed: 'seed-42',
        approver: 'release-owner',
        equivalentTestPassed: true,
      },
    ];
    const result = evaluateReleaseGate(
      baseInput({ propertyResults, equivalenceRecords }),
    );
    expect(result.pass).toBe(true);
    expect(result.failures).toEqual([]);
  });

  it('rejects an incomplete deterministic-equivalence record', () => {
    const propertyResults = allPassProperties().filter((p) => p.property !== 7);
    const equivalenceRecords = [
      {
        property: 7,
        reason: 'missing seed + not passed',
        testMatrix: 'matrix-p7',
        seed: '',
        approver: 'release-owner',
        equivalentTestPassed: false,
      },
    ];
    const result = evaluateReleaseGate(
      baseInput({ propertyResults, equivalenceRecords }),
    );
    expect(result.pass).toBe(false);
    const f = result.failures.find((x) => x.category === 'mandatory-property');
    expect(f?.reason).toContain('Property 7');
    expect(f?.reason).toContain('incomplete');
  });
});

describe('evaluateReleaseGate — fresh-gate artifact', () => {
  it('fails on stale fresh-gate evidence (collected before plan start)', () => {
    const staleStore = buildAllPassStore({ collectedAt: STALE_ISO });
    const freshGate = buildFreshGateInput({ evidenceStore: staleStore });
    const result = evaluateReleaseGate(baseInput({ freshGate }));
    expect(result.pass).toBe(false);
    const f = result.failures.find((x) => x.category === 'fresh-gate');
    expect(f?.reason).toContain('stale');
    expect(result.freshGateResult.pass).toBe(false);
  });

  it('fails on cross-target fresh-gate evidence', () => {
    const crossStore = buildAllPassStore({ targetEnvironmentId: OTHER_TARGET });
    const freshGate = buildFreshGateInput({ evidenceStore: crossStore });
    const result = evaluateReleaseGate(baseInput({ freshGate }));
    expect(result.pass).toBe(false);
    // Cross-target evidence is scoped out, so it reads as missing for the plan.
    const f = result.failures.find((x) => x.category === 'fresh-gate');
    expect(f).toBeTruthy();
    expect(result.freshGateResult.pass).toBe(false);
  });
});

describe('evaluateReleaseGate — no-push assertion', () => {
  it('fails when automation contains a push command', () => {
    const noPush = {
      asserted: true,
      containsPushCommand: true,
      detail: 'scripts/deploy.sh line 4: git push',
    };
    const result = evaluateReleaseGate(baseInput({ noPush }));
    expect(result.pass).toBe(false);
    expect(result.noPushAsserted).toBe(false);
    const f = result.failures.find((x) => x.category === 'no-push');
    expect(f?.reason).toContain('push command');
  });

  it('fails when the no-push assertion was not performed', () => {
    const noPush = { asserted: false, containsPushCommand: false, detail: '' };
    const result = evaluateReleaseGate(baseInput({ noPush }));
    expect(result.pass).toBe(false);
    expect(result.noPushAsserted).toBe(false);
    const f = result.failures.find((x) => x.category === 'no-push');
    expect(f?.reason).toContain('not performed');
  });
});
