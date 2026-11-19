import { describe, expect, it } from 'vitest';

import {
  createCutoverPlan,
  createRolloutGroup,
  createEvidenceEntry,
  createInMemoryAuditEvidenceStore,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import {
  evaluateFreshGate,
  evaluateGroupGate,
  classifyEntry,
  buildApprovalAudit,
  ENVIRONMENT_REQUIRED_KINDS,
  GROUP_REQUIRED_KINDS,
  DECLARATION_REQUIRED_KIND,
} from '../../server-v4/src/cutover/freshGateEvaluator.ts';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const PLAN_ID = 'plan-a';
const TARGET = 'env-prod';
const STARTED_AT = '2026-01-01T00:00:00.000Z';
const NOW = '2026-01-02T00:00:00.000Z'; // 24h after plan start
const MAX_AGE_MS = 48 * 60 * 60 * 1000; // 48h window
// A fresh timestamp: after start, before now, within maxAge.
const FRESH_AT = '2026-01-01T12:00:00.000Z';

function makePlan(groupIds = ['auth']) {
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

/** All required kinds for a (non-declaration) group. */
function allRequiredKinds() {
  return [...ENVIRONMENT_REQUIRED_KINDS, ...GROUP_REQUIRED_KINDS];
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

/**
 * Seed a store with a full, fresh, in-scope, passing evidence set for a group.
 * Environment kinds are plan-wide (no rolloutGroupId); group kinds carry the
 * group detail. Declaration groups additionally get a declaration-guard entry.
 */
function seedComplete(store, groupId, { declaration = false } = {}) {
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
        payload: { details: { rolloutGroupId: groupId } },
      }),
    );
  }
  if (declaration) {
    store.append(
      makeEntry({
        evidenceId: `grp-${groupId}-decl`,
        kind: DECLARATION_REQUIRED_KIND,
        payload: { details: { rolloutGroupId: groupId } },
      }),
    );
  }
}

function baseInput(plan, store, overrides = {}) {
  return {
    plan,
    evidenceStore: store,
    now: NOW,
    maxAgeMs: MAX_AGE_MS,
    approver: 'release-approver',
    policyVersion: 'gate-v1',
    correlationId: 'corr-gate',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// classifyEntry
// ---------------------------------------------------------------------------

describe('classifyEntry', () => {
  const plan = makePlan();
  const nowMs = Date.parse(NOW);

  it('accepts a fresh, in-scope, passing entry', () => {
    const entry = makeEntry();
    expect(classifyEntry({ entry, plan, nowMs, maxAgeMs: MAX_AGE_MS })).toBeUndefined();
  });

  it('flags cross-plan and cross-target evidence', () => {
    expect(
      classifyEntry({ entry: makeEntry({ planId: 'other' }), plan, nowMs, maxAgeMs: MAX_AGE_MS }),
    ).toBe('cross-plan');
    expect(
      classifyEntry({
        entry: makeEntry({ targetEnvironmentId: 'other-env' }),
        plan,
        nowMs,
        maxAgeMs: MAX_AGE_MS,
      }),
    ).toBe('cross-target');
  });

  it('flags stale evidence (before start, older than maxAge, or in the future)', () => {
    // Collected at/ before plan start.
    expect(
      classifyEntry({
        entry: makeEntry({ collectedAt: STARTED_AT }),
        plan,
        nowMs,
        maxAgeMs: MAX_AGE_MS,
      }),
    ).toBe('stale');
    // Older than maxAge relative to now (use a tiny window).
    expect(
      classifyEntry({ entry: makeEntry(), plan, nowMs, maxAgeMs: 1 }),
    ).toBe('stale');
    // Future timestamp.
    expect(
      classifyEntry({
        entry: makeEntry({ collectedAt: '2026-02-01T00:00:00.000Z' }),
        plan,
        nowMs,
        maxAgeMs: MAX_AGE_MS,
      }),
    ).toBe('stale');
  });

  it('flags blocked and degraded statuses', () => {
    expect(
      classifyEntry({ entry: makeEntry({ status: 'blocked' }), plan, nowMs, maxAgeMs: MAX_AGE_MS }),
    ).toBe('blocked');
    expect(
      classifyEntry({ entry: makeEntry({ status: 'degraded' }), plan, nowMs, maxAgeMs: MAX_AGE_MS }),
    ).toBe('degraded');
  });
});

// ---------------------------------------------------------------------------
// evaluateGroupGate + evaluateFreshGate — happy path
// ---------------------------------------------------------------------------

describe('evaluateFreshGate — all-pass', () => {
  it('authorizes a group with complete, fresh, in-scope, passing evidence', () => {
    const plan = makePlan(['auth']);
    const store = createInMemoryAuditEvidenceStore();
    seedComplete(store, 'auth');

    const result = evaluateFreshGate(baseInput(plan, store));

    expect(result.pass).toBe(true);
    expect(result.authorizedGroups).toEqual(['auth']);
    expect(result.unmet).toEqual([]);
    expect(result.groups[0].authorized).toBe(true);
    // Every required kind is satisfied by an evidence id.
    for (const kind of allRequiredKinds()) {
      expect(result.groups[0].satisfiedEvidenceIds[kind]).toBeTruthy();
    }
    // Approval audit is redacted and lists only authorized groups.
    expect(result.approvalAudit.authorizedGroups).toEqual(['auth']);
    expect(result.approvalAudit.evaluatedAt).toBe(NOW);
    expect(result.approvalAudit.policyVersion).toBe('gate-v1');
  });

  it('requires declaration-guard evidence for declaration groups', () => {
    const plan = makePlan(['declarations']);
    const store = createInMemoryAuditEvidenceStore();
    // Seed WITHOUT the declaration-guard entry first.
    seedComplete(store, 'declarations', { declaration: false });

    const missing = evaluateFreshGate(
      baseInput(plan, store, { declarationGroupIds: ['declarations'] }),
    );
    expect(missing.pass).toBe(false);
    expect(missing.unmet.some((u) => u.kind === DECLARATION_REQUIRED_KIND && u.reason === 'missing')).toBe(true);

    // Now add the declaration-guard entry -> authorized.
    store.append(
      makeEntry({
        evidenceId: 'grp-declarations-decl',
        kind: DECLARATION_REQUIRED_KIND,
        payload: { details: { rolloutGroupId: 'declarations' } },
      }),
    );
    const ok = evaluateFreshGate(
      baseInput(plan, store, { declarationGroupIds: ['declarations'] }),
    );
    expect(ok.pass).toBe(true);
    expect(ok.authorizedGroups).toEqual(['declarations']);
  });
});

// ---------------------------------------------------------------------------
// Fail-closed conditions
// ---------------------------------------------------------------------------

describe('evaluateFreshGate — fail-closed', () => {
  it('fails when a required kind is missing (reports unmet: missing)', () => {
    const plan = makePlan(['auth']);
    const store = createInMemoryAuditEvidenceStore();
    seedComplete(store, 'auth');
    // Rebuild the store without reconciliation.
    const store2 = createInMemoryAuditEvidenceStore();
    for (const e of store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET })) {
      if (e.kind !== 'reconciliation') store2.append(e);
    }
    const result = evaluateFreshGate(baseInput(plan, store2));
    expect(result.pass).toBe(false);
    expect(result.authorizedGroups).toEqual([]);
    const rec = result.unmet.find((u) => u.kind === 'reconciliation');
    expect(rec?.reason).toBe('missing');
  });

  it('fails on stale evidence (older than maxAge)', () => {
    const plan = makePlan(['auth']);
    const store = createInMemoryAuditEvidenceStore();
    seedComplete(store, 'auth');
    // maxAge = 1ms makes every FRESH_AT entry stale relative to NOW.
    const result = evaluateFreshGate(baseInput(plan, store, { maxAgeMs: 1 }));
    expect(result.pass).toBe(false);
    expect(result.unmet.every((u) => u.reason === 'stale')).toBe(true);
  });

  it('fails on cross-target evidence set', () => {
    const plan = makePlan(['auth']);
    const store = createInMemoryAuditEvidenceStore();
    seedComplete(store, 'auth');
    // Evaluate against a plan for a DIFFERENT target: the store scope won't match,
    // so the ledger returns no entries -> everything missing.
    const otherPlan = createCutoverPlan({
      planId: PLAN_ID,
      targetEnvironmentId: 'env-staging',
      startedAt: STARTED_AT,
      operatorOwner: 'op',
      rollbackPolicyVersion: 'rbk-v1',
      routeTableVersion: 'rt-v1',
      rolloutGroups: [createRolloutGroup({ groupId: 'auth', description: 'auth' })],
    });
    const result = evaluateFreshGate(baseInput(otherPlan, store));
    expect(result.pass).toBe(false);
    expect(result.unmet.every((u) => u.reason === 'missing')).toBe(true);
  });

  it('fails when a required entry is blocked or degraded', () => {
    const plan = makePlan(['auth']);
    const store = createInMemoryAuditEvidenceStore();
    seedComplete(store, 'auth');
    // Append a newer BLOCKED reconciliation entry for the group.
    store.append(
      makeEntry({
        evidenceId: 'grp-auth-reconciliation-blocked',
        kind: 'reconciliation',
        status: 'blocked',
        collectedAt: '2026-01-01T18:00:00.000Z',
        payload: { details: { rolloutGroupId: 'auth' } },
      }),
    );
    const result = evaluateFreshGate(baseInput(plan, store));
    expect(result.pass).toBe(false);
    const rec = result.unmet.find((u) => u.kind === 'reconciliation');
    expect(rec?.reason).toBe('blocked');
  });

  it('invalidates approval when adverse (degraded) evidence coexists with a passing entry', () => {
    const plan = makePlan(['auth']);
    const store = createInMemoryAuditEvidenceStore();
    seedComplete(store, 'auth');
    // A passing bake exists; add a fresh DEGRADED bake for the same group.
    store.append(
      makeEntry({
        evidenceId: 'grp-auth-bake-degraded',
        kind: 'dual-write-bake',
        status: 'degraded',
        collectedAt: '2026-01-01T20:00:00.000Z',
        payload: { details: { rolloutGroupId: 'auth' } },
      }),
    );
    const result = evaluateFreshGate(baseInput(plan, store));
    expect(result.pass).toBe(false);
    expect(result.authorizedGroups).toEqual([]);
    const bake = result.unmet.find((u) => u.kind === 'dual-write-bake');
    expect(bake?.reason).toBe('degraded');
  });

  it('fails closed for a plan with no declared groups', () => {
    const plan = makePlan([]);
    const store = createInMemoryAuditEvidenceStore();
    const result = evaluateFreshGate(baseInput(plan, store));
    expect(result.pass).toBe(false);
    expect(result.authorizedGroups).toEqual([]);
    expect(result.groups).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Partial authorization + scope
// ---------------------------------------------------------------------------

describe('evaluateFreshGate — partial + scope', () => {
  it('authorizes only groups that pass; gate fails while any group is unmet', () => {
    const plan = makePlan(['auth', 'teams']);
    const store = createInMemoryAuditEvidenceStore();
    // auth complete; teams only has environment kinds (group kinds missing).
    seedComplete(store, 'auth');

    const result = evaluateFreshGate(baseInput(plan, store));
    expect(result.pass).toBe(false); // teams unmet
    expect(result.authorizedGroups).toEqual(['auth']);
    // teams is missing its group-scoped kinds.
    const teamsUnmet = result.unmet.filter((u) => u.groupId === 'teams');
    expect(teamsUnmet.length).toBeGreaterThan(0);
    expect(teamsUnmet.every((u) => u.reason === 'missing')).toBe(true);
    // approval audit never lists teams (out-of-scope of authorization).
    expect(result.approvalAudit.authorizedGroups).toEqual(['auth']);
  });

  it('does not let one group borrow another group-scoped evidence', () => {
    const plan = makePlan(['auth', 'teams']);
    const store = createInMemoryAuditEvidenceStore();
    // Both share environment kinds; group kinds only for auth.
    for (const kind of ENVIRONMENT_REQUIRED_KINDS) {
      store.append(makeEntry({ evidenceId: `env-${kind}`, kind }));
    }
    for (const kind of GROUP_REQUIRED_KINDS) {
      store.append(
        makeEntry({
          evidenceId: `grp-auth-${kind}`,
          kind,
          payload: { details: { rolloutGroupId: 'auth' } },
        }),
      );
    }
    const teams = evaluateGroupGate({
      entries: store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET }),
      groupId: 'teams',
      plan,
      nowMs: Date.parse(NOW),
      maxAgeMs: MAX_AGE_MS,
      declarationGroupIds: new Set(),
    });
    expect(teams.authorized).toBe(false);
    // teams cannot see auth's group-scoped backfill/reconciliation/bake.
    for (const kind of GROUP_REQUIRED_KINDS) {
      expect(teams.unmet.some((u) => u.kind === kind && u.reason === 'missing')).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Input validation + redaction
// ---------------------------------------------------------------------------

describe('evaluateFreshGate — validation & redaction', () => {
  it('rejects a non-positive or non-finite maxAgeMs', () => {
    const plan = makePlan(['auth']);
    const store = createInMemoryAuditEvidenceStore();
    expect(() => evaluateFreshGate(baseInput(plan, store, { maxAgeMs: 0 }))).toThrow();
    expect(() => evaluateFreshGate(baseInput(plan, store, { maxAgeMs: -1 }))).toThrow();
    expect(() =>
      evaluateFreshGate(baseInput(plan, store, { maxAgeMs: Number.POSITIVE_INFINITY })),
    ).toThrow();
  });

  it('rejects an invalid now timestamp', () => {
    const plan = makePlan(['auth']);
    const store = createInMemoryAuditEvidenceStore();
    expect(() => evaluateFreshGate(baseInput(plan, store, { now: 'not-a-date' }))).toThrow();
  });

  it('buildApprovalAudit rejects secret-looking material', () => {
    expect(() =>
      buildApprovalAudit({
        planId: PLAN_ID,
        targetEnvironmentId: TARGET,
        approver: 'password=hunter2',
        evaluatedAt: NOW,
        policyVersion: 'gate-v1',
        authorizedGroups: ['auth'],
        correlationId: 'c1',
      }),
    ).toThrow(/Redaction/);
  });
});
