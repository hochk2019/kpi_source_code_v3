import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  createAccessIdentity,
  createEnvironmentIsolationEvidence,
  compareV3Isolation,
  collectV3IsolationAudit,
  redactSecret,
  redactEndpoint,
  fingerprint,
  createInMemoryAuditEvidenceStore,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';

/**
 * Property 13: V3 isolation yêu cầu khác biệt bốn chiều (FOUR-dimensional).
 *
 * "For any pair of redacted V3 and target environment identity bundles,
 *  isolation SHALL pass (isolated=true, health=ready) only if the
 *  endpoint/resource, secret, dataset, AND access identity dimensions are all
 *  distinct; for any shared endpoint/resource, secret, dataset, principal,
 *  role/permission-set, or network scope, environment health SHALL be
 *  `blocked` with traceable redacted conflict evidence — and no raw secret is
 *  ever exposed in that evidence."
 *
 * Access identity is FOUR-dimensional's 4th dimension and is itself composed
 * of three subdimensions (principal / role / network-scope). Access counts as
 * shared if ANY subdimension matches — the aggregate must never mask a shared
 * subdimension.
 *
 * Validates: Requirements 9.2, 9.3
 *
 * Chạy tối thiểu 100 iterations (numRuns >= 100) với fake data thuần, không I/O.
 */

const NUM_RUNS = 250;

// ---------------------------------------------------------------------------
// Generators
//
// Raw identity material is generated as short opaque tokens that never match
// the redaction guard's forbidden patterns (no `scheme://user:pass@host` and
// no `password=`/`token:` assignments). Fingerprints are derived by the module
// itself, so canonicalization is exercised end-to-end.
// ---------------------------------------------------------------------------

/** A raw, non-secret-looking identity token, e.g. `id-a1b2`. */
const rawTokenArb = fc
  .stringMatching(/^[a-z0-9]{1,12}$/)
  .map((s) => `id-${s || 'x'}`);

/** Distinct pair helper: given a base + salt, guarantees two distinct tokens. */
function distinctPair(base, salt) {
  return [base, `${base}#${salt}`];
}

const ISO_MIN = Date.UTC(2026, 0, 1);
const ISO_MAX = Date.UTC(2027, 0, 1);
const isoTimestampArb = fc
  .integer({ min: ISO_MIN, max: ISO_MAX })
  .map((ms) => new Date(ms).toISOString());

const correlationIdArb = fc.stringMatching(/^[a-z0-9-]{1,16}$/).map((s) => `corr-${s || 'x'}`);

/**
 * The four independent "sameness" switches. `true` means that dimension is
 * SHARED between V3 and target (should produce a conflict). Access is split
 * into its three subdimensions so we can assert each independently.
 */
const sharingArb = fc.record({
  endpointShared: fc.boolean(),
  secretShared: fc.boolean(),
  datasetShared: fc.boolean(),
  principalShared: fc.boolean(),
  roleShared: fc.boolean(),
  networkShared: fc.boolean(),
});

const identityMaterialArb = fc.record({
  endpointRaw: rawTokenArb,
  secretRaw: rawTokenArb,
  datasetRaw: rawTokenArb,
  principalRaw: rawTokenArb,
  roleRaw: rawTokenArb,
  networkRaw: rawTokenArb,
  endpointResourceId: fc.stringMatching(/^[a-z0-9/-]{1,20}$/).map((s) => `pg://${s || 'r'}`),
  secretRef: fc.stringMatching(/^[a-z0-9/-]{1,20}$/).map((s) => `secret://${s || 'r'}`),
  version: isoTimestampArb,
  planId: fc.constant('plan-iso'),
  targetEnvironmentId: fc.constant('env-prod'),
  v3CollectedAt: isoTimestampArb,
  targetCollectedAt: isoTimestampArb,
  v3Correlation: correlationIdArb,
  targetCorrelation: correlationIdArb,
});

// ---------------------------------------------------------------------------
// Bundle builders
// ---------------------------------------------------------------------------

function buildBundles(material, sharing) {
  // For each dimension, when shared the target reuses V3's raw value; otherwise
  // the target uses a salted-distinct raw value (guaranteeing a distinct
  // fingerprint under a collision-free hash).
  const salt = 't';
  const [epV3, epT] = sharing.endpointShared
    ? [material.endpointRaw, material.endpointRaw]
    : distinctPair(material.endpointRaw, salt);
  const [scV3, scT] = sharing.secretShared
    ? [material.secretRaw, material.secretRaw]
    : distinctPair(material.secretRaw, salt);
  const [dsV3, dsT] = sharing.datasetShared
    ? [material.datasetRaw, material.datasetRaw]
    : distinctPair(material.datasetRaw, salt);
  const [prV3, prT] = sharing.principalShared
    ? [material.principalRaw, material.principalRaw]
    : distinctPair(material.principalRaw, salt);
  const [roV3, roT] = sharing.roleShared
    ? [material.roleRaw, material.roleRaw]
    : distinctPair(material.roleRaw, salt);
  const [nsV3, nsT] = sharing.networkShared
    ? [material.networkRaw, material.networkRaw]
    : distinctPair(material.networkRaw, salt);

  const v3 = createEnvironmentIsolationEvidence({
    planId: material.planId,
    environmentKind: 'v3-test',
    collectedAt: material.v3CollectedAt,
    correlationId: material.v3Correlation,
    runtimeConfigurationIdentity: 'rt-v3',
    persistenceEndpointOrResourceIdentity: redactEndpoint({
      resourceId: material.endpointResourceId,
      rawConnectionTarget: epV3,
    }),
    secretReferenceOrFingerprint: redactSecret({
      secretRef: material.secretRef,
      version: material.version,
      rawSecret: scV3,
    }),
    dataSetIdentity: fingerprint(dsV3),
    accessIdentity: createAccessIdentity({
      rawPrincipal: prV3,
      rawRole: roV3,
      rawNetworkScope: nsV3,
    }),
  });

  const target = createEnvironmentIsolationEvidence({
    planId: material.planId,
    environmentKind: 'target-production',
    collectedAt: material.targetCollectedAt,
    correlationId: material.targetCorrelation,
    runtimeConfigurationIdentity: 'rt-target',
    persistenceEndpointOrResourceIdentity: redactEndpoint({
      resourceId: `${material.endpointResourceId}-t`,
      rawConnectionTarget: epT,
    }),
    secretReferenceOrFingerprint: redactSecret({
      secretRef: `${material.secretRef}-t`,
      version: material.version,
      rawSecret: scT,
    }),
    dataSetIdentity: fingerprint(dsT),
    accessIdentity: createAccessIdentity({
      rawPrincipal: prT,
      rawRole: roT,
      rawNetworkScope: nsT,
    }),
  });

  return { v3, target };
}

const EXPECTED_CONFLICT_DIMENSION = {
  endpointShared: 'endpoint-or-resource',
  secretShared: 'secret-reference',
  datasetShared: 'dataset-identity',
  principalShared: 'access-principal',
  roleShared: 'access-role',
  networkShared: 'access-network-scope',
};

function expectedConflictDimensions(sharing) {
  return Object.keys(EXPECTED_CONFLICT_DIMENSION)
    .filter((k) => sharing[k])
    .map((k) => EXPECTED_CONFLICT_DIMENSION[k]);
}

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

describe('Property 13: V3 isolation four-dimensional invariant', () => {
  it('isolated iff all four dimensions (and every access subdimension) differ', () => {
    fc.assert(
      fc.property(identityMaterialArb, sharingArb, (material, sharing) => {
        const { v3, target } = buildBundles(material, sharing);
        const result = compareV3Isolation(v3, target);

        const anyShared =
          sharing.endpointShared ||
          sharing.secretShared ||
          sharing.datasetShared ||
          sharing.principalShared ||
          sharing.roleShared ||
          sharing.networkShared;

        // Core invariant: ready ⟺ nothing shared; otherwise blocked.
        expect(result.isolated).toBe(!anyShared);
        expect(result.health).toBe(anyShared ? 'blocked' : 'ready');
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('produces exactly one conflict per shared dimension/subdimension', () => {
    fc.assert(
      fc.property(identityMaterialArb, sharingArb, (material, sharing) => {
        const { v3, target } = buildBundles(material, sharing);
        const result = compareV3Isolation(v3, target);

        const expected = expectedConflictDimensions(sharing).sort();
        const actual = result.conflicts.map((c) => c.dimension).sort();
        expect(actual).toEqual(expected);

        // Every conflict must carry traceable redacted fingerprints + both
        // correlation IDs (the redacted evidence trail).
        for (const conflict of result.conflicts) {
          expect(typeof conflict.v3Fingerprint).toBe('string');
          expect(typeof conflict.targetFingerprint).toBe('string');
          // Shared dimension => fingerprints equal (proves it is the shared one).
          expect(conflict.v3Fingerprint).toBe(conflict.targetFingerprint);
          expect(conflict.v3CorrelationId).toBe(v3.correlationId);
          expect(conflict.targetCorrelationId).toBe(target.correlationId);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('a single shared access subdimension alone forces blocked (no masking)', () => {
    // Isolate each access subdimension: only one shared at a time, all other
    // dimensions distinct. This guards against the aggregate access identity
    // hiding a shared subdimension.
    const accessKeyArb = fc.constantFrom('principalShared', 'roleShared', 'networkShared');
    fc.assert(
      fc.property(identityMaterialArb, accessKeyArb, (material, sharedKey) => {
        const sharing = {
          endpointShared: false,
          secretShared: false,
          datasetShared: false,
          principalShared: false,
          roleShared: false,
          networkShared: false,
          [sharedKey]: true,
        };
        const { v3, target } = buildBundles(material, sharing);
        const result = compareV3Isolation(v3, target);

        expect(result.isolated).toBe(false);
        expect(result.health).toBe('blocked');
        expect(result.conflicts).toHaveLength(1);
        expect(result.conflicts[0].dimension).toBe(EXPECTED_CONFLICT_DIMENSION[sharedKey]);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('audit evidence is blocked-on-conflict and never leaks a raw secret', () => {
    fc.assert(
      fc.property(identityMaterialArb, sharingArb, (material, sharing) => {
        const { v3, target } = buildBundles(material, sharing);
        const store = createInMemoryAuditEvidenceStore();
        const audit = collectV3IsolationAudit({
          planId: material.planId,
          targetEnvironmentId: material.targetEnvironmentId,
          v3,
          target,
          store,
        });

        const anyShared = expectedConflictDimensions(sharing).length > 0;
        expect(audit.comparison.health).toBe(anyShared ? 'blocked' : 'ready');

        // One conflict evidence entry per shared dimension + two bundle entries.
        const conflictEntries = audit.entries.filter(
          (e) => typeof e.evidenceId === 'string' && e.evidenceId.includes('-conflict-'),
        );
        expect(conflictEntries).toHaveLength(expectedConflictDimensions(sharing).length);
        for (const entry of conflictEntries) {
          expect(entry.status).toBe('blocked');
        }

        // Redaction: the raw secret values must not appear anywhere in the
        // serialized evidence ledger.
        const serialized = JSON.stringify(audit.entries);
        const salt = 't';
        const [scV3, scT] = sharing.secretShared
          ? [material.secretRaw, material.secretRaw]
          : distinctPair(material.secretRaw, salt);
        expect(serialized).not.toContain(scV3);
        expect(serialized).not.toContain(scT);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
