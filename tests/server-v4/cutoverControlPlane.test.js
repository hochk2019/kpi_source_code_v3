import { describe, expect, it } from 'vitest';

import {
  createRolloutGroup,
  createCutoverPlan,
  createRouteTransition,
  createEvidenceEntry,
  redactSecret,
  redactEndpoint,
  fingerprint,
  assertRedactedPayload,
  serializeEvidenceEntry,
  deserializeEvidenceEntry,
  scopeKey,
  createInMemoryAuditEvidenceStore,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeEvidence(overrides = {}) {
  return createEvidenceEntry({
    evidenceId: 'ev-1',
    planId: 'plan-a',
    targetEnvironmentId: 'env-prod',
    kind: 'provisioning',
    status: 'pass',
    collectedAt: '2026-01-01T00:00:00.000Z',
    correlationId: 'corr-1',
    payload: { details: { tls: true, latencyMs: 12 } },
    ...overrides,
  });
}

// ---------------------------------------------------------------------------
// Redaction
// ---------------------------------------------------------------------------

describe('redaction', () => {
  it('redactSecret keeps ref/version and only a one-way fingerprint', () => {
    const raw = 'super-secret-password-value';
    const redacted = redactSecret({
      secretRef: 'secret-manager://kpi/pg-runtime',
      version: '2026-01-01',
      rawSecret: raw,
    });
    expect(redacted.secretRef).toBe('secret-manager://kpi/pg-runtime');
    expect(redacted.version).toBe('2026-01-01');
    expect(redacted.fingerprint).toBe(fingerprint(raw));
    // The raw secret must not be recoverable/present anywhere on the object.
    expect(JSON.stringify(redacted)).not.toContain(raw);
  });

  it('redactEndpoint discards the raw connection target', () => {
    const rawTarget = 'postgres://runtime:hunter2@db.internal:5432/kpi';
    const endpoint = redactEndpoint({
      resourceId: 'pg://prod/kpi',
      rawConnectionTarget: rawTarget,
    });
    expect(endpoint.resourceId).toBe('pg://prod/kpi');
    expect(JSON.stringify(endpoint)).not.toContain('hunter2');
    expect(endpoint.fingerprint).toBe(fingerprint(rawTarget));
  });

  it('fingerprint is deterministic and non-reversible in length', () => {
    expect(fingerprint('a')).toBe(fingerprint('a'));
    expect(fingerprint('a')).not.toBe(fingerprint('b'));
    expect(fingerprint('a')).toHaveLength(24);
  });

  it('assertRedactedPayload rejects credential URLs in details', () => {
    expect(() =>
      assertRedactedPayload({
        details: { conn: 'postgres://u:p@host:5432/db' },
      }),
    ).toThrow(/Redaction violation/);
  });

  it('assertRedactedPayload rejects token/password-like assignments', () => {
    expect(() =>
      assertRedactedPayload({ details: { note: 'password=abc123' } }),
    ).toThrow(/Redaction violation/);
  });

  it('assertRedactedPayload allows clean redacted details', () => {
    expect(() =>
      assertRedactedPayload({ details: { tls: true, count: 42, ref: 'secret://x' } }),
    ).not.toThrow();
  });

  it('createEvidenceEntry blocks secret material at construction', () => {
    expect(() =>
      makeEvidence({ payload: { details: { url: 'mysql://a:b@h/db' } } }),
    ).toThrow(/Redaction violation/);
  });
});

// ---------------------------------------------------------------------------
// Value builders
// ---------------------------------------------------------------------------

describe('value builders', () => {
  it('createRolloutGroup defaults to safe blocked/sqlite planned state', () => {
    const group = createRolloutGroup({ groupId: 'auth', description: 'auth writes' });
    expect(group).toMatchObject({
      groupId: 'auth',
      state: 'planned',
      health: 'blocked',
      route: 'sqlite',
    });
    expect(Object.isFrozen(group)).toBe(true);
  });

  it('createCutoverPlan rejects duplicate group ids', () => {
    const g1 = createRolloutGroup({ groupId: 'auth', description: 'a' });
    const g2 = createRolloutGroup({ groupId: 'auth', description: 'b' });
    expect(() =>
      createCutoverPlan({
        planId: 'plan-a',
        targetEnvironmentId: 'env-prod',
        startedAt: '2026-01-01T00:00:00.000Z',
        operatorOwner: 'ops',
        rollbackPolicyVersion: 'v1',
        routeTableVersion: 'rt-1',
        rolloutGroups: [g1, g2],
      }),
    ).toThrow(/Duplicate rollout group/);
  });

  it('createCutoverPlan freezes plan and group list', () => {
    const plan = createCutoverPlan({
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      startedAt: '2026-01-01T00:00:00.000Z',
      operatorOwner: 'ops',
      rollbackPolicyVersion: 'v1',
      routeTableVersion: 'rt-1',
      rolloutGroups: [createRolloutGroup({ groupId: 'auth', description: 'a' })],
    });
    expect(Object.isFrozen(plan)).toBe(true);
    expect(Object.isFrozen(plan.rolloutGroups)).toBe(true);
    expect(plan.rolloutGroups).toHaveLength(1);
  });

  it('createRouteTransition captures previous/new route and approver', () => {
    const transition = createRouteTransition({
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      groupId: 'auth',
      previousRoute: 'sqlite-dual-write',
      newRoute: 'postgres',
      approver: 'release-owner',
      effectiveAt: '2026-01-02T00:00:00.000Z',
      correlationId: 'corr-9',
    });
    expect(transition.previousRoute).toBe('sqlite-dual-write');
    expect(transition.newRoute).toBe('postgres');
    expect(transition.approver).toBe('release-owner');
    expect(Object.isFrozen(transition)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

describe('serialization', () => {
  it('serializes and round-trips an evidence entry', () => {
    const entry = makeEvidence();
    const json = serializeEvidenceEntry(entry);
    const back = deserializeEvidenceEntry(json);
    expect(back).toEqual(entry);
  });

  it('produces deterministic, key-ordered output regardless of insertion order', () => {
    const a = makeEvidence({
      payload: { details: { b: 2, a: 1 } },
    });
    const b = makeEvidence({
      payload: { details: { a: 1, b: 2 } },
    });
    expect(serializeEvidenceEntry(a)).toBe(serializeEvidenceEntry(b));
  });

  it('deserialize re-validates redaction and rejects tampered payloads', () => {
    const tampered = JSON.stringify({
      evidenceId: 'ev-x',
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      kind: 'provisioning',
      status: 'pass',
      collectedAt: '2026-01-01T00:00:00.000Z',
      correlationId: 'corr-1',
      payload: { details: { leaked: 'postgres://u:p@h/db' } },
    });
    expect(() => deserializeEvidenceEntry(tampered)).toThrow(/Redaction violation/);
  });
});

// ---------------------------------------------------------------------------
// Audit immutability + scoping
// ---------------------------------------------------------------------------

describe('audit evidence store', () => {
  it('scopeKey combines planId and targetEnvironmentId', () => {
    expect(scopeKey({ planId: 'p', targetEnvironmentId: 'e' })).toBe('p::e');
  });

  it('appends and lists entries per scope', () => {
    const store = createInMemoryAuditEvidenceStore();
    const e1 = makeEvidence({ evidenceId: 'ev-1' });
    const e2 = makeEvidence({ evidenceId: 'ev-2' });
    store.append(e1);
    store.append(e2);
    const list = store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' });
    expect(list.map((e) => e.evidenceId)).toEqual(['ev-1', 'ev-2']);
  });

  it('rejects appending a duplicate evidenceId within a scope (immutability)', () => {
    const store = createInMemoryAuditEvidenceStore();
    store.append(makeEvidence({ evidenceId: 'ev-1' }));
    expect(() => store.append(makeEvidence({ evidenceId: 'ev-1' }))).toThrow(
      /Immutable audit violation/,
    );
  });

  it('stored entries are frozen and cannot be mutated', () => {
    const store = createInMemoryAuditEvidenceStore();
    store.append(makeEvidence({ evidenceId: 'ev-1' }));
    const [stored] = store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' });
    expect(Object.isFrozen(stored)).toBe(true);
    expect(() => {
      // @ts-expect-error intentional mutation attempt on frozen object
      stored.status = 'blocked';
    }).toThrow();
  });

  it('list returns a defensive copy that does not affect the store', () => {
    const store = createInMemoryAuditEvidenceStore();
    store.append(makeEvidence({ evidenceId: 'ev-1' }));
    const list = store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' });
    expect(() => list.push(makeEvidence({ evidenceId: 'ev-2' }))).toThrow();
    expect(store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' })).toHaveLength(1);
  });

  it('isolates entries by (planId, targetEnvironmentId) scope', () => {
    const store = createInMemoryAuditEvidenceStore();
    store.append(makeEvidence({ evidenceId: 'ev-1', planId: 'plan-a', targetEnvironmentId: 'env-prod' }));
    store.append(makeEvidence({ evidenceId: 'ev-1', planId: 'plan-b', targetEnvironmentId: 'env-prod' }));
    store.append(makeEvidence({ evidenceId: 'ev-1', planId: 'plan-a', targetEnvironmentId: 'env-staging' }));
    expect(store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' })).toHaveLength(1);
    expect(store.list({ planId: 'plan-b', targetEnvironmentId: 'env-prod' })).toHaveLength(1);
    expect(store.list({ planId: 'plan-a', targetEnvironmentId: 'env-staging' })).toHaveLength(1);
  });

  it('get fetches a scoped entry by id and does not leak across scopes', () => {
    const store = createInMemoryAuditEvidenceStore();
    store.append(makeEvidence({ evidenceId: 'ev-1', planId: 'plan-a' }));
    expect(store.get({ planId: 'plan-a', targetEnvironmentId: 'env-prod' }, 'ev-1')).toBeDefined();
    expect(store.get({ planId: 'plan-b', targetEnvironmentId: 'env-prod' }, 'ev-1')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Task 2.3 — V3 isolation collector / comparator
// ---------------------------------------------------------------------------

import {
  createAccessIdentity,
  createEnvironmentIsolationEvidence,
  reconcileRolloutClaim,
  compareV3Isolation,
  collectV3IsolationAudit,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';

function makeIsolationEvidence(kind, overrides = {}) {
  const base = {
    planId: 'plan-a',
    environmentKind: kind,
    collectedAt: '2026-02-01T00:00:00.000Z',
    correlationId: kind === 'v3-test' ? 'corr-v3' : 'corr-target',
    runtimeConfigurationIdentity:
      kind === 'v3-test' ? 'runtime-cfg-v3@1' : 'runtime-cfg-target@1',
    persistenceEndpointOrResourceIdentity: redactEndpoint({
      resourceId: kind === 'v3-test' ? 'pg://v3/test' : 'pg://prod/kpi',
      rawConnectionTarget:
        kind === 'v3-test'
          ? 'postgres://v3user:secret@v3.internal:5432/test'
          : 'postgres://runtime:secret@prod.internal:5432/kpi',
    }),
    secretReferenceOrFingerprint: redactSecret({
      secretRef:
        kind === 'v3-test' ? 'secret://kpi/v3' : 'secret://kpi/prod',
      version: '2026-02-01',
      rawSecret: kind === 'v3-test' ? 'v3-raw-secret' : 'prod-raw-secret',
    }),
    dataSetIdentity: kind === 'v3-test' ? 'dataset-v3-snapshot' : 'dataset-prod-snapshot',
    accessIdentity: createAccessIdentity({
      rawPrincipal: kind === 'v3-test' ? 'sa-v3' : 'sa-prod',
      rawRole: kind === 'v3-test' ? 'role-v3-ro' : 'role-prod-rw',
      rawNetworkScope: kind === 'v3-test' ? 'vpc-v3' : 'vpc-prod',
    }),
  };
  return createEnvironmentIsolationEvidence({ ...base, ...overrides });
}

describe('V3 isolation — access identity + evidence bundle', () => {
  it('createAccessIdentity fingerprints all three subdimensions and drops raw values', () => {
    const id = createAccessIdentity({
      rawPrincipal: 'service-account-42',
      rawRole: 'kpi-runtime-writer',
      rawNetworkScope: 'vpc-prod-allowlist',
    });
    expect(id.principalFingerprint).toBe(fingerprint('service-account-42'));
    expect(id.roleFingerprint).toBe(fingerprint('kpi-runtime-writer'));
    expect(id.networkScopeFingerprint).toBe(fingerprint('vpc-prod-allowlist'));
    const serialized = JSON.stringify(id);
    expect(serialized).not.toContain('service-account-42');
    expect(serialized).not.toContain('kpi-runtime-writer');
    expect(serialized).not.toContain('vpc-prod-allowlist');
    expect(Object.isFrozen(id)).toBe(true);
  });

  it('createEnvironmentIsolationEvidence rejects secret material in free-form identities', () => {
    expect(() =>
      makeIsolationEvidence('v3-test', { dataSetIdentity: 'postgres://u:p@h/db' }),
    ).toThrow(/Redaction violation/);
  });

  it('createEnvironmentIsolationEvidence freezes the bundle', () => {
    const evidence = makeIsolationEvidence('v3-test');
    expect(Object.isFrozen(evidence)).toBe(true);
    expect(evidence.environmentKind).toBe('v3-test');
  });
});

describe('V3 isolation — historical claim reconciliation', () => {
  const fresh = makeIsolationEvidence('v3-test', {
    runtimeConfigurationIdentity: 'runtime-cfg-v3@7',
  });

  it('marks a matching claim as verified', () => {
    const result = reconcileRolloutClaim(
      { claimId: 'c1', assertedRuntimeConfigurationIdentity: 'runtime-cfg-v3@7' },
      fresh,
    );
    expect(result.status).toBe('verified');
  });

  it('marks a mismatching claim as contradicted', () => {
    const result = reconcileRolloutClaim(
      { claimId: 'c2', assertedRuntimeConfigurationIdentity: 'runtime-cfg-v3@3' },
      fresh,
    );
    expect(result.status).toBe('contradicted');
  });

  it('marks a claim with no assertion as unverified', () => {
    const result = reconcileRolloutClaim({ claimId: 'c3', note: 'legacy doc' }, fresh);
    expect(result.status).toBe('unverified');
  });
});

describe('V3 isolation — four-dimensional comparator', () => {
  it('passes and sets ready when all four dimensions differ', () => {
    const result = compareV3Isolation(
      makeIsolationEvidence('v3-test'),
      makeIsolationEvidence('target-production'),
    );
    expect(result.isolated).toBe(true);
    expect(result.health).toBe('ready');
    expect(result.conflicts).toHaveLength(0);
  });

  it('rejects arguments in the wrong environment-kind order', () => {
    expect(() =>
      compareV3Isolation(
        makeIsolationEvidence('target-production'),
        makeIsolationEvidence('v3-test'),
      ),
    ).toThrow(/v3-test/);
  });

  it('flags a shared endpoint/resource as blocked', () => {
    const shared = redactEndpoint({
      resourceId: 'pg://shared',
      rawConnectionTarget: 'postgres://x:y@shared:5432/db',
    });
    const result = compareV3Isolation(
      makeIsolationEvidence('v3-test', { persistenceEndpointOrResourceIdentity: shared }),
      makeIsolationEvidence('target-production', {
        persistenceEndpointOrResourceIdentity: shared,
      }),
    );
    expect(result.isolated).toBe(false);
    expect(result.health).toBe('blocked');
    expect(result.conflicts.map((c) => c.dimension)).toContain('endpoint-or-resource');
  });

  it('flags a shared secret fingerprint as blocked', () => {
    const shared = redactSecret({
      secretRef: 'secret://shared',
      version: '2026-02-01',
      rawSecret: 'same-raw-secret',
    });
    const result = compareV3Isolation(
      makeIsolationEvidence('v3-test', { secretReferenceOrFingerprint: shared }),
      makeIsolationEvidence('target-production', { secretReferenceOrFingerprint: shared }),
    );
    expect(result.isolated).toBe(false);
    expect(result.conflicts.map((c) => c.dimension)).toContain('secret-reference');
  });

  it('flags a shared dataset identity as blocked', () => {
    const result = compareV3Isolation(
      makeIsolationEvidence('v3-test', { dataSetIdentity: 'dataset-shared' }),
      makeIsolationEvidence('target-production', { dataSetIdentity: 'dataset-shared' }),
    );
    expect(result.isolated).toBe(false);
    expect(result.conflicts.map((c) => c.dimension)).toContain('dataset-identity');
  });

  it('flags a shared access principal even when role/network differ', () => {
    const result = compareV3Isolation(
      makeIsolationEvidence('v3-test', {
        accessIdentity: createAccessIdentity({
          rawPrincipal: 'sa-shared',
          rawRole: 'role-v3',
          rawNetworkScope: 'vpc-v3',
        }),
      }),
      makeIsolationEvidence('target-production', {
        accessIdentity: createAccessIdentity({
          rawPrincipal: 'sa-shared',
          rawRole: 'role-prod',
          rawNetworkScope: 'vpc-prod',
        }),
      }),
    );
    expect(result.isolated).toBe(false);
    expect(result.conflicts.map((c) => c.dimension)).toEqual(['access-principal']);
  });

  it('flags a shared access role as blocked', () => {
    const result = compareV3Isolation(
      makeIsolationEvidence('v3-test', {
        accessIdentity: createAccessIdentity({
          rawPrincipal: 'sa-v3',
          rawRole: 'role-shared',
          rawNetworkScope: 'vpc-v3',
        }),
      }),
      makeIsolationEvidence('target-production', {
        accessIdentity: createAccessIdentity({
          rawPrincipal: 'sa-prod',
          rawRole: 'role-shared',
          rawNetworkScope: 'vpc-prod',
        }),
      }),
    );
    expect(result.conflicts.map((c) => c.dimension)).toEqual(['access-role']);
  });

  it('flags a shared network scope as blocked', () => {
    const result = compareV3Isolation(
      makeIsolationEvidence('v3-test', {
        accessIdentity: createAccessIdentity({
          rawPrincipal: 'sa-v3',
          rawRole: 'role-v3',
          rawNetworkScope: 'vpc-shared',
        }),
      }),
      makeIsolationEvidence('target-production', {
        accessIdentity: createAccessIdentity({
          rawPrincipal: 'sa-prod',
          rawRole: 'role-prod',
          rawNetworkScope: 'vpc-shared',
        }),
      }),
    );
    expect(result.conflicts.map((c) => c.dimension)).toEqual(['access-network-scope']);
  });

  it('reports multiple conflicts when several dimensions are shared', () => {
    const sharedEndpoint = redactEndpoint({
      resourceId: 'pg://shared',
      rawConnectionTarget: 'postgres://x:y@shared:5432/db',
    });
    const sharedAccess = createAccessIdentity({
      rawPrincipal: 'sa-shared',
      rawRole: 'role-shared',
      rawNetworkScope: 'vpc-shared',
    });
    const result = compareV3Isolation(
      makeIsolationEvidence('v3-test', {
        persistenceEndpointOrResourceIdentity: sharedEndpoint,
        accessIdentity: sharedAccess,
      }),
      makeIsolationEvidence('target-production', {
        persistenceEndpointOrResourceIdentity: sharedEndpoint,
        accessIdentity: sharedAccess,
      }),
    );
    expect(result.isolated).toBe(false);
    expect(result.conflicts.map((c) => c.dimension)).toEqual([
      'endpoint-or-resource',
      'access-principal',
      'access-role',
      'access-network-scope',
    ]);
  });
});

describe('V3 isolation — audit collector', () => {
  it('emits one redacted evidence entry per environment when isolated', () => {
    const store = createInMemoryAuditEvidenceStore();
    const result = collectV3IsolationAudit({
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      v3: makeIsolationEvidence('v3-test'),
      target: makeIsolationEvidence('target-production'),
      store,
    });
    expect(result.comparison.isolated).toBe(true);
    expect(result.entries).toHaveLength(2);
    expect(result.entries.every((e) => e.kind === 'v3-isolation')).toBe(true);
    expect(result.entries.every((e) => e.status === 'pass')).toBe(true);
    const stored = store.list({ planId: 'plan-a', targetEnvironmentId: 'env-prod' });
    expect(stored).toHaveLength(2);
    // Entries carry redacted access fingerprints for BOTH environments.
    const kinds = stored.map((e) => e.payload.details.environmentKind);
    expect(kinds).toEqual(['v3-test', 'target-production']);
  });

  it('emits blocked bundle entries plus conflict evidence when a dimension is shared', () => {
    const shared = redactSecret({
      secretRef: 'secret://shared',
      version: '2026-02-01',
      rawSecret: 'same-raw-secret',
    });
    const result = collectV3IsolationAudit({
      planId: 'plan-a',
      targetEnvironmentId: 'env-prod',
      v3: makeIsolationEvidence('v3-test', { secretReferenceOrFingerprint: shared }),
      target: makeIsolationEvidence('target-production', {
        secretReferenceOrFingerprint: shared,
      }),
    });
    expect(result.comparison.health).toBe('blocked');
    // 2 bundle entries + 1 conflict entry.
    expect(result.entries).toHaveLength(3);
    expect(result.entries.every((e) => e.status === 'blocked')).toBe(true);
    const conflict = result.entries[2];
    expect(conflict.payload.details.conflictDimension).toBe('secret-reference');
    expect(conflict.payload.details.v3CorrelationId).toBe('corr-v3');
    expect(conflict.payload.details.targetCorrelationId).toBe('corr-target');
    // Conflict evidence never leaks a raw secret — only fingerprints.
    expect(JSON.stringify(conflict)).not.toContain('same-raw-secret');
  });
});
