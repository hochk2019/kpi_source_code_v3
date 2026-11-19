/**
 * Cutover control-plane contracts for the v4 production write cutover.
 *
 * Scope (Task 1.1): stable TypeScript contracts + value builders for
 *   - CutoverPlan
 *   - EvidenceLedger entries
 *   - rollout group
 *   - route transition
 *   - rollout health status
 *   - redacted evidence payloads
 * plus an immutable audit/evidence persistence abstraction keyed by
 * (planId, targetEnvironmentId).
 *
 * SAFETY: payloads only ever carry a secret *reference*, version, and a
 * one-way fingerprint. Raw secrets, full connection URLs, and tokens must
 * never enter these value objects. See {@link redactSecret}.
 *
 * This module is contract-only. It does NOT wire runtime routing, mutate
 * persistence composition, or perform any operator/provisioning action.
 */

import crypto from 'node:crypto';

// ---------------------------------------------------------------------------
// Shared enums / literal unions
// ---------------------------------------------------------------------------

/** Rollout health overlay applied to any rollout state. */
export type RolloutHealthStatus = 'ready' | 'degraded' | 'blocked';

/** Lifecycle state of a single rollout group's write route. */
export type RolloutState =
  | 'planned'
  | 'backfill-verified'
  | 'dual-write-baking'
  | 'promotion-ready'
  | 'postgres-primary'
  | 'rollback-active'
  | 'retirement-ready'
  | 'final-postgres-only';

/** Where the primary write for a group currently lands. */
export type WriteRoute = 'sqlite' | 'sqlite-dual-write' | 'postgres';

/** Kinds of evidence recorded in the ledger for the fresh approval gate. */
export type EvidenceKind =
  | 'provisioning'
  | 'schema-migration'
  | 'backfill'
  | 'reconciliation'
  | 'dual-write-bake'
  | 'declaration-guard'
  | 'v3-isolation'
  | 'rollback-plan'
  | 'route-transition'
  | 'health-projection';

/** Verdict recorded on an evidence entry. */
export type EvidenceStatus = 'pass' | 'blocked' | 'degraded';

// ---------------------------------------------------------------------------
// Redacted secret reference (one-way, never reversible)
// ---------------------------------------------------------------------------

/**
 * A redacted reference to a managed secret. Carries only what is safe to
 * persist in an audit trail. The `fingerprint` is a one-way hash and cannot
 * be used to reconstruct the secret value.
 */
export interface RedactedSecretRef {
  /** Managed reference identifier, e.g. `secret-manager://kpi/pg-runtime`. */
  readonly secretRef: string;
  /** Secret version or rotation timestamp identifier. */
  readonly version: string;
  /** One-way fingerprint of the secret value (never the value itself). */
  readonly fingerprint: string;
}

/** Redacted identity of a persistence endpoint or provider resource. */
export interface RedactedEndpointIdentity {
  /** Redacted endpoint/resource identity (host/db name or provider id). */
  readonly resourceId: string;
  /** One-way fingerprint of the full connection target. */
  readonly fingerprint: string;
}

// ---------------------------------------------------------------------------
// Rollout group
// ---------------------------------------------------------------------------

export interface RolloutGroup {
  /** Stable group identifier declared by the plan (never from user input). */
  readonly groupId: string;
  /** Human-readable description of the group's write surface. */
  readonly description: string;
  /** Current lifecycle state. */
  readonly state: RolloutState;
  /** Health overlay for this group. */
  readonly health: RolloutHealthStatus;
  /** Current primary write route for the group. */
  readonly route: WriteRoute;
}

// ---------------------------------------------------------------------------
// CutoverPlan
// ---------------------------------------------------------------------------

export interface CutoverPlan {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  /** ISO-8601 timestamp; fresh evidence must be collected after this. */
  readonly startedAt: string;
  readonly operatorOwner: string;
  readonly rollbackPolicyVersion: string;
  /** Route table version; groups are declared, never hard-coded elsewhere. */
  readonly routeTableVersion: string;
  readonly rolloutGroups: readonly RolloutGroup[];
}

// ---------------------------------------------------------------------------
// Route transition (audited)
// ---------------------------------------------------------------------------

export interface RouteTransition {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly groupId: string;
  readonly previousRoute: WriteRoute;
  readonly newRoute: WriteRoute;
  readonly approver: string;
  /** ISO-8601 effective timestamp of the transition. */
  readonly effectiveAt: string;
  readonly correlationId: string;
}

// ---------------------------------------------------------------------------
// Evidence ledger entry (immutable)
// ---------------------------------------------------------------------------

/**
 * Redacted payload attached to a ledger entry. Callers should only place
 * already-redacted fields here. This type intentionally forbids arbitrary
 * secret material by convention; see {@link assertRedactedPayload}.
 */
export interface RedactedEvidencePayload {
  readonly secret?: RedactedSecretRef;
  readonly endpoint?: RedactedEndpointIdentity;
  /** Arbitrary redacted key/value details (fingerprints, counts, statuses). */
  readonly details?: Readonly<Record<string, string | number | boolean>>;
}

export interface EvidenceLedgerEntry {
  readonly evidenceId: string;
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly kind: EvidenceKind;
  readonly status: EvidenceStatus;
  /** ISO-8601 collection timestamp. */
  readonly collectedAt: string;
  readonly correlationId: string;
  readonly payload: RedactedEvidencePayload;
}

// ---------------------------------------------------------------------------
// Redaction helpers
// ---------------------------------------------------------------------------

/** Compute a stable, non-reversible fingerprint for a sensitive value. */
export function fingerprint(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 24);
}

/**
 * Build a redacted secret reference. The raw secret is fingerprinted and
 * discarded; the returned object never contains the secret value.
 */
export function redactSecret(input: {
  secretRef: string;
  version: string;
  rawSecret: string;
}): RedactedSecretRef {
  return Object.freeze({
    secretRef: input.secretRef,
    version: input.version,
    fingerprint: fingerprint(input.rawSecret),
  });
}

/**
 * Build a redacted endpoint identity from a full connection target. The raw
 * target is fingerprinted and discarded.
 */
export function redactEndpoint(input: {
  resourceId: string;
  rawConnectionTarget: string;
}): RedactedEndpointIdentity {
  return Object.freeze({
    resourceId: input.resourceId,
    fingerprint: fingerprint(input.rawConnectionTarget),
  });
}

/** Patterns that must never appear in a redacted payload. */
const FORBIDDEN_PAYLOAD_PATTERNS: readonly RegExp[] = [
  // connection URLs carrying credentials, e.g. postgres://user:pass@host
  /[a-z][a-z0-9+.-]*:\/\/[^/\s]*:[^/\s]*@/i,
  // credential assignments with an inline value, e.g. `password=abc`,
  // `token: xyz`. A URI scheme like `secret://ref` is NOT matched because the
  // separator is immediately followed by `//` (handled by the URL pattern).
  /(password|passwd|pwd|secret|token|apikey|api_key)\s*[=:](?!\/\/)\s*\S/i,
];

/**
 * Throw if a payload appears to contain a raw secret, full credential URL, or
 * token. Used as a defensive guard before persisting evidence. Legitimate
 * managed references (e.g. `secret://kpi/pg`) are permitted.
 */
export function assertRedactedPayload(payload: RedactedEvidencePayload): void {
  const details = payload.details;
  if (!details) return;
  for (const [, value] of Object.entries(details)) {
    if (typeof value !== 'string') continue;
    for (const pattern of FORBIDDEN_PAYLOAD_PATTERNS) {
      if (pattern.test(value)) {
        throw new Error(
          `Redaction violation: detail appears to contain secret material`,
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Value builders
// ---------------------------------------------------------------------------

export function createRolloutGroup(input: {
  groupId: string;
  description: string;
  state?: RolloutState;
  health?: RolloutHealthStatus;
  route?: WriteRoute;
}): RolloutGroup {
  return Object.freeze({
    groupId: input.groupId,
    description: input.description,
    state: input.state ?? 'planned',
    health: input.health ?? 'blocked',
    route: input.route ?? 'sqlite',
  });
}

export function createCutoverPlan(input: {
  planId: string;
  targetEnvironmentId: string;
  startedAt: string;
  operatorOwner: string;
  rollbackPolicyVersion: string;
  routeTableVersion: string;
  rolloutGroups: readonly RolloutGroup[];
}): CutoverPlan {
  const seen = new Set<string>();
  for (const group of input.rolloutGroups) {
    if (seen.has(group.groupId)) {
      throw new Error(`Duplicate rollout group id: ${group.groupId}`);
    }
    seen.add(group.groupId);
  }
  return Object.freeze({
    planId: input.planId,
    targetEnvironmentId: input.targetEnvironmentId,
    startedAt: input.startedAt,
    operatorOwner: input.operatorOwner,
    rollbackPolicyVersion: input.rollbackPolicyVersion,
    routeTableVersion: input.routeTableVersion,
    rolloutGroups: Object.freeze([...input.rolloutGroups]),
  });
}

export function createRouteTransition(input: {
  planId: string;
  targetEnvironmentId: string;
  groupId: string;
  previousRoute: WriteRoute;
  newRoute: WriteRoute;
  approver: string;
  effectiveAt: string;
  correlationId: string;
}): RouteTransition {
  return Object.freeze({ ...input });
}

export function createEvidenceEntry(input: {
  evidenceId: string;
  planId: string;
  targetEnvironmentId: string;
  kind: EvidenceKind;
  status: EvidenceStatus;
  collectedAt: string;
  correlationId: string;
  payload: RedactedEvidencePayload;
}): EvidenceLedgerEntry {
  assertRedactedPayload(input.payload);
  return Object.freeze({
    evidenceId: input.evidenceId,
    planId: input.planId,
    targetEnvironmentId: input.targetEnvironmentId,
    kind: input.kind,
    status: input.status,
    collectedAt: input.collectedAt,
    correlationId: input.correlationId,
    payload: Object.freeze({
      secret: input.payload.secret,
      endpoint: input.payload.endpoint,
      details: input.payload.details
        ? Object.freeze({ ...input.payload.details })
        : undefined,
    }),
  });
}

// ---------------------------------------------------------------------------
// Serialization (stable, deterministic)
// ---------------------------------------------------------------------------

/**
 * Serialize an evidence entry to a stable JSON string. Keys are emitted in a
 * fixed order so that fingerprints/hashes over serialized evidence are stable.
 */
export function serializeEvidenceEntry(entry: EvidenceLedgerEntry): string {
  return JSON.stringify(entry, stableKeyOrder(entry));
}

export function deserializeEvidenceEntry(json: string): EvidenceLedgerEntry {
  const parsed = JSON.parse(json) as EvidenceLedgerEntry;
  // Re-run redaction guard on ingest to reject tampered payloads.
  assertRedactedPayload(parsed.payload ?? {});
  return parsed;
}

/**
 * Build a JSON.stringify replacer array giving a deterministic key order.
 * Uses the union of all keys found anywhere in the object, sorted, so nested
 * objects (payload/details) serialize deterministically too.
 */
function stableKeyOrder(value: unknown): string[] {
  const keys = new Set<string>();
  const walk = (node: unknown): void => {
    if (node && typeof node === 'object' && !Array.isArray(node)) {
      for (const key of Object.keys(node)) {
        keys.add(key);
        walk((node as Record<string, unknown>)[key]);
      }
    }
  };
  walk(value);
  return [...keys].sort();
}

// ---------------------------------------------------------------------------
// Immutable audit / evidence persistence abstraction
// ---------------------------------------------------------------------------

/** Composite key scoping evidence to a plan + target environment. */
export interface AuditScopeKey {
  readonly planId: string;
  readonly targetEnvironmentId: string;
}

export function scopeKey(key: AuditScopeKey): string {
  return `${key.planId}::${key.targetEnvironmentId}`;
}

/**
 * Immutable append-only store for audit/evidence entries, keyed by
 * (planId, targetEnvironmentId). Entries are never mutated or removed; an
 * attempt to append an entry with an existing evidenceId is rejected.
 */
export interface AuditEvidenceStore {
  /** Append an immutable entry. Rejects duplicate evidenceId within scope. */
  append(entry: EvidenceLedgerEntry): void;
  /** List all entries for a scope, in append order (defensive copies). */
  list(key: AuditScopeKey): readonly EvidenceLedgerEntry[];
  /** Fetch a single entry by id within a scope, or undefined. */
  get(key: AuditScopeKey, evidenceId: string): EvidenceLedgerEntry | undefined;
}

class CrossScopeError extends Error {}

/**
 * In-memory reference implementation of {@link AuditEvidenceStore}. Suitable
 * for tests and as a contract reference; not a production persistence layer.
 */
export function createInMemoryAuditEvidenceStore(): AuditEvidenceStore {
  const byScope = new Map<string, EvidenceLedgerEntry[]>();
  const idsByScope = new Map<string, Set<string>>();

  return {
    append(entry: EvidenceLedgerEntry): void {
      const key = scopeKey(entry);
      // Guard: entry scope must match its own plan/target coordinates.
      if (entry.planId === undefined || entry.targetEnvironmentId === undefined) {
        throw new CrossScopeError('Evidence entry missing scope coordinates');
      }
      // Re-validate redaction on the write path.
      assertRedactedPayload(entry.payload);
      const ids = idsByScope.get(key) ?? new Set<string>();
      if (ids.has(entry.evidenceId)) {
        throw new Error(
          `Immutable audit violation: evidenceId "${entry.evidenceId}" already exists for ${key}`,
        );
      }
      const list = byScope.get(key) ?? [];
      // Freeze to enforce immutability of stored entries.
      list.push(Object.freeze({ ...entry }));
      byScope.set(key, list);
      ids.add(entry.evidenceId);
      idsByScope.set(key, ids);
    },

    list(key: AuditScopeKey): readonly EvidenceLedgerEntry[] {
      const list = byScope.get(scopeKey(key)) ?? [];
      // Defensive copy so callers cannot mutate the backing array.
      return Object.freeze([...list]);
    },

    get(key: AuditScopeKey, evidenceId: string): EvidenceLedgerEntry | undefined {
      const list = byScope.get(scopeKey(key)) ?? [];
      return list.find((entry) => entry.evidenceId === evidenceId);
    },
  };
}
// ===========================================================================
// Task 2.3 — V3 isolation evidence collector/auditor + comparator
// ===========================================================================
//
// Requirements R9.1 / R9.2 / R9.3 + design "Cô lập V3":
//   - Collect fresh, redacted isolation evidence for BOTH the V3 test
//     environment and the target production environment.
//   - Each bundle carries: runtime configuration identity, persistence
//     endpoint/resource identity, secret reference/fingerprint, dataset
//     identity, and access identity (principal/service-account,
//     role/permission-set, network-scope) — all redacted.
//   - Reconcile historical rollout claims against fresh evidence and mark
//     each claim verified / contradicted / unverified. Historical docs never
//     substitute for fresh evidence.
//   - The comparator evaluates each dimension independently. Isolation only
//     passes when endpoint/resource, secret, dataset AND access identity all
//     differ. Access identity counts as shared if ANY of principal,
//     role/permission-set, or network-scope match. Any shared dimension
//     produces conflict evidence (dimension + both fingerprints + correlation
//     IDs), sets target-environment health to `blocked`, and blocks migration.
//
// SAFETY: only redacted references/fingerprints are stored. Raw secrets,
// endpoints, principals, roles, or network scopes never enter these objects.

/** Which environment an isolation evidence bundle describes. */
export type EnvironmentKind = 'v3-test' | 'target-production';

/**
 * Redacted access identity. Every subdimension is a one-way fingerprint of
 * the raw identity; raw principal names, roles, or network scopes are never
 * stored. Isolation treats access identity as shared if ANY subdimension
 * fingerprint matches between environments.
 */
export interface RedactedAccessIdentity {
  /** Fingerprint of the principal / service-account identity. */
  readonly principalFingerprint: string;
  /** Fingerprint of the role / permission-set identity. */
  readonly roleFingerprint: string;
  /** Fingerprint of the network-scope identity (VPC/project/allowlist). */
  readonly networkScopeFingerprint: string;
}

/**
 * A fully redacted isolation evidence bundle for one environment. Bound to a
 * plan and stamped with a fresh collection timestamp + correlation ID.
 */
export interface EnvironmentIsolationEvidence {
  readonly planId: string;
  readonly environmentKind: EnvironmentKind;
  /** ISO-8601 collection timestamp (must be fresh, i.e. > plan.startedAt). */
  readonly collectedAt: string;
  readonly correlationId: string;
  /** Fingerprint/version of the runtime persistence configuration. */
  readonly runtimeConfigurationIdentity: string;
  /** Redacted persistence endpoint or provider resource identity. */
  readonly persistenceEndpointOrResourceIdentity: RedactedEndpointIdentity;
  /** Secret reference/version + one-way fingerprint. */
  readonly secretReferenceOrFingerprint: RedactedSecretRef;
  /** Redacted dataset/snapshot/tenant identity. */
  readonly dataSetIdentity: string;
  /** Redacted access identity (principal + role + network scope). */
  readonly accessIdentity: RedactedAccessIdentity;
}

/** Reconciliation verdict for a historical rollout claim vs fresh evidence. */
export type ClaimReconciliationStatus = 'verified' | 'contradicted' | 'unverified';

/** A historical rollout claim to reconcile against fresh evidence. */
export interface HistoricalRolloutClaim {
  readonly claimId: string;
  /** The runtime configuration identity the historical claim asserts. */
  readonly assertedRuntimeConfigurationIdentity?: string;
  /** Free-form scope description (redacted; never secret material). */
  readonly note?: string;
}

export interface ClaimReconciliationResult {
  readonly claimId: string;
  readonly status: ClaimReconciliationStatus;
  readonly reason: string;
}

/** Dimensions the isolation comparator evaluates independently. */
export type IsolationDimension =
  | 'endpoint-or-resource'
  | 'secret-reference'
  | 'dataset-identity'
  | 'access-principal'
  | 'access-role'
  | 'access-network-scope';

/** A single detected isolation conflict between V3 and target. */
export interface IsolationConflict {
  readonly dimension: IsolationDimension;
  /** Redacted V3 fingerprint for the conflicting dimension. */
  readonly v3Fingerprint: string;
  /** Redacted target fingerprint for the conflicting dimension. */
  readonly targetFingerprint: string;
  readonly v3CorrelationId: string;
  readonly targetCorrelationId: string;
}

export interface IsolationComparisonResult {
  /** True only when all four dimensions differ (access = all subdimensions). */
  readonly isolated: boolean;
  /** Resulting target-environment health: `ready` if isolated else `blocked`. */
  readonly health: RolloutHealthStatus;
  readonly conflicts: readonly IsolationConflict[];
}

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------

/**
 * Build a redacted access identity from raw principal/role/network-scope
 * values. Raw values are fingerprinted and discarded.
 */
export function createAccessIdentity(input: {
  rawPrincipal: string;
  rawRole: string;
  rawNetworkScope: string;
}): RedactedAccessIdentity {
  return Object.freeze({
    principalFingerprint: fingerprint(input.rawPrincipal),
    roleFingerprint: fingerprint(input.rawRole),
    networkScopeFingerprint: fingerprint(input.rawNetworkScope),
  });
}

/**
 * Build an isolation evidence bundle. The bundle is frozen and the redaction
 * guard runs over the free-form identities that could carry secret material.
 */
export function createEnvironmentIsolationEvidence(input: {
  planId: string;
  environmentKind: EnvironmentKind;
  collectedAt: string;
  correlationId: string;
  runtimeConfigurationIdentity: string;
  persistenceEndpointOrResourceIdentity: RedactedEndpointIdentity;
  secretReferenceOrFingerprint: RedactedSecretRef;
  dataSetIdentity: string;
  accessIdentity: RedactedAccessIdentity;
}): EnvironmentIsolationEvidence {
  // Defensive: reject secret-looking material in the free-form string fields.
  assertRedactedPayload({
    details: {
      runtimeConfigurationIdentity: input.runtimeConfigurationIdentity,
      dataSetIdentity: input.dataSetIdentity,
      resourceId: input.persistenceEndpointOrResourceIdentity.resourceId,
      secretRef: input.secretReferenceOrFingerprint.secretRef,
    },
  });
  return Object.freeze({
    planId: input.planId,
    environmentKind: input.environmentKind,
    collectedAt: input.collectedAt,
    correlationId: input.correlationId,
    runtimeConfigurationIdentity: input.runtimeConfigurationIdentity,
    persistenceEndpointOrResourceIdentity: input.persistenceEndpointOrResourceIdentity,
    secretReferenceOrFingerprint: input.secretReferenceOrFingerprint,
    dataSetIdentity: input.dataSetIdentity,
    accessIdentity: input.accessIdentity,
  });
}

// ---------------------------------------------------------------------------
// Historical claim reconciliation
// ---------------------------------------------------------------------------

/**
 * Reconcile a historical rollout claim against fresh V3 evidence. Historical
 * documents are never treated as fresh evidence:
 *   - `verified`     — the claim asserts a runtime config identity that
 *                      matches the fresh evidence.
 *   - `contradicted` — the claim asserts a runtime config identity that does
 *                      NOT match the fresh evidence.
 *   - `unverified`   — the claim asserts nothing fresh evidence can confirm.
 */
export function reconcileRolloutClaim(
  claim: HistoricalRolloutClaim,
  freshEvidence: EnvironmentIsolationEvidence,
): ClaimReconciliationResult {
  const asserted = claim.assertedRuntimeConfigurationIdentity;
  if (asserted === undefined || asserted === '') {
    return Object.freeze({
      claimId: claim.claimId,
      status: 'unverified' as const,
      reason: 'Claim has no runtime configuration assertion to verify against fresh evidence',
    });
  }
  if (asserted === freshEvidence.runtimeConfigurationIdentity) {
    return Object.freeze({
      claimId: claim.claimId,
      status: 'verified' as const,
      reason: 'Claim runtime configuration identity matches fresh evidence',
    });
  }
  return Object.freeze({
    claimId: claim.claimId,
    status: 'contradicted' as const,
    reason: 'Claim runtime configuration identity contradicts fresh evidence',
  });
}

// ---------------------------------------------------------------------------
// Four-dimensional isolation comparator
// ---------------------------------------------------------------------------

/**
 * Compare V3 and target isolation evidence across four dimensions
 * (endpoint/resource, secret, dataset, access). Access identity is evaluated
 * per subdimension (principal, role, network scope) and is considered shared
 * if ANY subdimension matches. Every shared dimension yields a conflict with
 * both redacted fingerprints and correlation IDs. Isolation passes only when
 * there are zero conflicts; otherwise target health is `blocked`.
 */
export function compareV3Isolation(
  v3: EnvironmentIsolationEvidence,
  target: EnvironmentIsolationEvidence,
): IsolationComparisonResult {
  if (v3.environmentKind !== 'v3-test') {
    throw new Error('First argument must be v3-test isolation evidence');
  }
  if (target.environmentKind !== 'target-production') {
    throw new Error('Second argument must be target-production isolation evidence');
  }

  const conflicts: IsolationConflict[] = [];
  const pushConflict = (
    dimension: IsolationDimension,
    v3Fingerprint: string,
    targetFingerprint: string,
  ): void => {
    conflicts.push(
      Object.freeze({
        dimension,
        v3Fingerprint,
        targetFingerprint,
        v3CorrelationId: v3.correlationId,
        targetCorrelationId: target.correlationId,
      }),
    );
  };

  if (
    v3.persistenceEndpointOrResourceIdentity.fingerprint ===
    target.persistenceEndpointOrResourceIdentity.fingerprint
  ) {
    pushConflict(
      'endpoint-or-resource',
      v3.persistenceEndpointOrResourceIdentity.fingerprint,
      target.persistenceEndpointOrResourceIdentity.fingerprint,
    );
  }

  if (
    v3.secretReferenceOrFingerprint.fingerprint ===
    target.secretReferenceOrFingerprint.fingerprint
  ) {
    pushConflict(
      'secret-reference',
      v3.secretReferenceOrFingerprint.fingerprint,
      target.secretReferenceOrFingerprint.fingerprint,
    );
  }

  if (v3.dataSetIdentity === target.dataSetIdentity) {
    pushConflict('dataset-identity', v3.dataSetIdentity, target.dataSetIdentity);
  }

  if (
    v3.accessIdentity.principalFingerprint ===
    target.accessIdentity.principalFingerprint
  ) {
    pushConflict(
      'access-principal',
      v3.accessIdentity.principalFingerprint,
      target.accessIdentity.principalFingerprint,
    );
  }

  if (v3.accessIdentity.roleFingerprint === target.accessIdentity.roleFingerprint) {
    pushConflict(
      'access-role',
      v3.accessIdentity.roleFingerprint,
      target.accessIdentity.roleFingerprint,
    );
  }

  if (
    v3.accessIdentity.networkScopeFingerprint ===
    target.accessIdentity.networkScopeFingerprint
  ) {
    pushConflict(
      'access-network-scope',
      v3.accessIdentity.networkScopeFingerprint,
      target.accessIdentity.networkScopeFingerprint,
    );
  }

  const isolated = conflicts.length === 0;
  return Object.freeze({
    isolated,
    health: isolated ? ('ready' as const) : ('blocked' as const),
    conflicts: Object.freeze([...conflicts]),
  });
}

// ---------------------------------------------------------------------------
// Collector: build ledger entries for both bundles + comparator conflicts
// ---------------------------------------------------------------------------

export interface V3IsolationAuditResult {
  readonly comparison: IsolationComparisonResult;
  /** One `v3-isolation` evidence entry per environment bundle + conflicts. */
  readonly entries: readonly EvidenceLedgerEntry[];
}

/**
 * Collect V3 isolation audit evidence for BOTH environments and, when a shared
 * dimension is detected, emit conflict evidence entries. Each entry references
 * only redacted fingerprints. The overall status is `blocked` when not
 * isolated, `pass` when isolated. Every entry is appended to the immutable
 * audit store when one is supplied.
 */
export function collectV3IsolationAudit(input: {
  planId: string;
  targetEnvironmentId: string;
  v3: EnvironmentIsolationEvidence;
  target: EnvironmentIsolationEvidence;
  evidenceIdPrefix?: string;
  store?: AuditEvidenceStore;
}): V3IsolationAuditResult {
  const comparison = compareV3Isolation(input.v3, input.target);
  const prefix = input.evidenceIdPrefix ?? 'v3-iso';
  const status: EvidenceStatus = comparison.isolated ? 'pass' : 'blocked';
  const entries: EvidenceLedgerEntry[] = [];

  const bundleEntry = (
    bundle: EnvironmentIsolationEvidence,
    suffix: string,
  ): EvidenceLedgerEntry =>
    createEvidenceEntry({
      evidenceId: `${prefix}-${suffix}`,
      planId: input.planId,
      targetEnvironmentId: input.targetEnvironmentId,
      kind: 'v3-isolation',
      status,
      collectedAt: bundle.collectedAt,
      correlationId: bundle.correlationId,
      payload: {
        endpoint: bundle.persistenceEndpointOrResourceIdentity,
        secret: bundle.secretReferenceOrFingerprint,
        details: {
          environmentKind: bundle.environmentKind,
          runtimeConfigurationIdentity: bundle.runtimeConfigurationIdentity,
          dataSetIdentity: bundle.dataSetIdentity,
          accessPrincipalFingerprint: bundle.accessIdentity.principalFingerprint,
          accessRoleFingerprint: bundle.accessIdentity.roleFingerprint,
          accessNetworkScopeFingerprint: bundle.accessIdentity.networkScopeFingerprint,
        },
      },
    });

  entries.push(bundleEntry(input.v3, 'v3'));
  entries.push(bundleEntry(input.target, 'target'));

  comparison.conflicts.forEach((conflict, index) => {
    entries.push(
      createEvidenceEntry({
        evidenceId: `${prefix}-conflict-${index}-${conflict.dimension}`,
        planId: input.planId,
        targetEnvironmentId: input.targetEnvironmentId,
        kind: 'v3-isolation',
        status: 'blocked',
        collectedAt: input.target.collectedAt,
        correlationId: input.target.correlationId,
        payload: {
          details: {
            conflictDimension: conflict.dimension,
            v3Fingerprint: conflict.v3Fingerprint,
            targetFingerprint: conflict.targetFingerprint,
            v3CorrelationId: conflict.v3CorrelationId,
            targetCorrelationId: conflict.targetCorrelationId,
          },
        },
      }),
    );
  });

  if (input.store) {
    for (const entry of entries) {
      input.store.append(entry);
    }
  }

  return Object.freeze({ comparison, entries: Object.freeze([...entries]) });
}
