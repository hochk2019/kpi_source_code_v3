/**
 * Declaration migration guard for the v4 production write cutover.
 *
 * Scope (Task 5.1, part 2 of 2): a guard that MUST run BEFORE any SQLite
 * importer write. It resolves the migrated-scope markers from an approved
 * {@link DeclarationCutoverPolicy} (never from client-declared scope), and:
 *
 *   - guard mode `block-migrated`: if the importer request targets a migrated
 *     declaration scope, the write is REJECTED (fail-closed) before the SQLite
 *     store is ever called, and a redacted audit/evidence entry is emitted.
 *   - guard mode `off`: the write is ALLOWED, but a provenance evidence entry
 *     is still recorded so the decision is auditable.
 *   - policy missing / guard inactive: fail-closed `blocked` — never bypass via
 *     a SQLite fallback.
 *
 * The rejection audit carries: rollout group, operation, correlation ID,
 * migrated-marker reference, policy version, guard mode and a reason code —
 * matching design "Staged writes và declaration/importer guard" (R7.1–7.4).
 *
 * SAFETY: this module reuses the redaction/evidence contracts from
 * {@link ./cutoverControlPlane}. It performs no SQLite I/O itself; callers wire
 * it in front of their store write. Payloads carry only redacted references.
 */

import {
  createEvidenceEntry,
  type AuditEvidenceStore,
  type EvidenceLedgerEntry,
  type EvidenceStatus,
  type RolloutHealthStatus,
} from './cutoverControlPlane.js';
import {
  findMigratedMarker,
  policyCoversOperation,
  type DeclarationCutoverPolicy,
  type DeclarationMigratedMarker,
  type DeclarationScopeCandidate,
} from './declarationCutoverPolicy.js';

// ---------------------------------------------------------------------------
// Reason codes
// ---------------------------------------------------------------------------

/** Stable reason codes recorded on guard decisions. */
export type GuardReasonCode =
  | 'allowed-not-migrated'
  | 'allowed-guard-off'
  | 'blocked-migrated-scope'
  | 'blocked-policy-missing'
  | 'blocked-operation-out-of-scope';

// ---------------------------------------------------------------------------
// Request / decision contracts
// ---------------------------------------------------------------------------

/**
 * An importer write request presented to the guard. The `scopeCandidates` are
 * derived from the importer payload by the caller; the guard resolves migrated
 * status from the approved policy, NOT from any client-declared flag.
 */
export interface ImporterWriteRequest {
  /** Declaration operation being attempted (e.g. `ecus-commit`). */
  readonly operation: string;
  /** Correlation ID of the importer request. */
  readonly correlationId: string;
  /** Scope candidates resolved from the importer records. */
  readonly scopeCandidates: readonly DeclarationScopeCandidate[];
}

/** Whether the guard permits the SQLite importer write to proceed. */
export type GuardDecisionOutcome = 'allow' | 'block';

/** The result of evaluating the guard for an importer write request. */
export interface GuardDecision {
  readonly outcome: GuardDecisionOutcome;
  readonly reasonCode: GuardReasonCode;
  readonly health: RolloutHealthStatus;
  /** The matched migrated marker, when the block was due to migrated scope. */
  readonly matchedMarker?: DeclarationMigratedMarker;
  /** The redacted evidence entry describing the decision (for audit). */
  readonly evidence: EvidenceLedgerEntry;
}

/** Error thrown by {@link assertImporterWriteAllowed} on a blocking decision. */
export class DeclarationMigrationGuardError extends Error {
  readonly decision: GuardDecision;
  constructor(decision: GuardDecision) {
    super(
      `Declaration importer write blocked (${decision.reasonCode}) for operation "${decision.evidence.payload.details?.operation ?? 'unknown'}"`,
    );
    this.name = 'DeclarationMigrationGuardError';
    this.decision = decision;
  }
}

// ---------------------------------------------------------------------------
// Evidence assembly
// ---------------------------------------------------------------------------

let evidenceCounter = 0;

function nextEvidenceId(correlationId: string): string {
  evidenceCounter += 1;
  return `decl-guard-${correlationId}-${evidenceCounter}`;
}

function buildEvidence(input: {
  policy: DeclarationCutoverPolicy | null;
  planId: string;
  targetEnvironmentId: string;
  rolloutGroupId: string;
  operation: string;
  correlationId: string;
  status: EvidenceStatus;
  reasonCode: GuardReasonCode;
  guardMode: string;
  policyVersion: string;
  matchedMarker?: DeclarationMigratedMarker;
  collectedAt: string;
}): EvidenceLedgerEntry {
  const details: Record<string, string | number | boolean> = {
    rolloutGroupId: input.rolloutGroupId,
    operation: input.operation,
    reasonCode: input.reasonCode,
    guardMode: input.guardMode,
    policyVersion: input.policyVersion,
  };
  if (input.matchedMarker) {
    details.migratedMarkerReference = input.matchedMarker.markerReference;
    details.migratedScopeKind = input.matchedMarker.scopeKind;
  }
  return createEvidenceEntry({
    evidenceId: nextEvidenceId(input.correlationId),
    planId: input.planId,
    targetEnvironmentId: input.targetEnvironmentId,
    kind: 'declaration-guard',
    status: input.status,
    collectedAt: input.collectedAt,
    correlationId: input.correlationId,
    payload: { details },
  });
}

// ---------------------------------------------------------------------------
// Guard evaluation
// ---------------------------------------------------------------------------

export interface EvaluateGuardOptions {
  /**
   * Approved, frozen policy governing declaration cutover. `null`/`undefined`
   * means no approved policy exists → fail-closed `blocked`.
   */
  readonly policy: DeclarationCutoverPolicy | null | undefined;
  /** Plan the guard is evaluated under (used when policy is missing). */
  readonly planId: string;
  readonly targetEnvironmentId: string;
  /** Rollout group id (used when policy is missing). */
  readonly rolloutGroupId: string;
  /** The importer write request. */
  readonly request: ImporterWriteRequest;
  /** Optional immutable audit store; the evidence is appended when supplied. */
  readonly store?: AuditEvidenceStore;
  /** Deterministic clock for tests; defaults to `new Date().toISOString()`. */
  readonly now?: () => string;
}

/**
 * Evaluate the declaration migration guard for an importer write request.
 * Emits a redacted evidence entry for every decision. This function is pure
 * with respect to the policy — it never mutates the policy and resolves
 * migrated scope only from the approved policy's markers.
 */
export function evaluateImporterWriteGuard(
  options: EvaluateGuardOptions,
): GuardDecision {
  const now = options.now ?? (() => new Date().toISOString());
  const collectedAt = now();
  const { request } = options;

  // Fail-closed: no approved policy means we cannot authorize any scope.
  if (!options.policy) {
    const evidence = buildEvidence({
      policy: null,
      planId: options.planId,
      targetEnvironmentId: options.targetEnvironmentId,
      rolloutGroupId: options.rolloutGroupId,
      operation: request.operation,
      correlationId: request.correlationId,
      status: 'blocked',
      reasonCode: 'blocked-policy-missing',
      guardMode: 'none',
      policyVersion: 'none',
      collectedAt,
    });
    options.store?.append(evidence);
    return Object.freeze({
      outcome: 'block' as const,
      reasonCode: 'blocked-policy-missing' as const,
      health: 'blocked' as const,
      evidence,
    });
  }

  const policy = options.policy;

  const finalize = (
    status: EvidenceStatus,
    reasonCode: GuardReasonCode,
    outcome: GuardDecisionOutcome,
    health: RolloutHealthStatus,
    matchedMarker?: DeclarationMigratedMarker,
  ): GuardDecision => {
    const evidence = buildEvidence({
      policy,
      planId: policy.planId,
      targetEnvironmentId: policy.targetEnvironmentId,
      rolloutGroupId: policy.rolloutGroupId,
      operation: request.operation,
      correlationId: request.correlationId,
      status,
      reasonCode,
      guardMode: policy.guardMode,
      policyVersion: policy.policyVersion,
      matchedMarker,
      collectedAt,
    });
    options.store?.append(evidence);
    return Object.freeze({
      outcome,
      reasonCode,
      health,
      matchedMarker,
      evidence,
    });
  };

  // The policy must actually govern this operation.
  if (!policyCoversOperation(policy, request.operation)) {
    return finalize(
      'blocked',
      'blocked-operation-out-of-scope',
      'block',
      'blocked',
    );
  }

  const matchedMarker = findMigratedMarker(policy, request.scopeCandidates);

  // Guard inactive → allow, but still record provenance for auditability.
  if (policy.guardMode === 'off') {
    return finalize('degraded', 'allowed-guard-off', 'allow', 'degraded');
  }

  // block-migrated mode.
  if (matchedMarker) {
    return finalize(
      'blocked',
      'blocked-migrated-scope',
      'block',
      'blocked',
      matchedMarker,
    );
  }

  return finalize('pass', 'allowed-not-migrated', 'allow', 'ready');
}

/**
 * Assert an importer write is allowed. Runs {@link evaluateImporterWriteGuard}
 * and THROWS {@link DeclarationMigrationGuardError} on a blocking decision so
 * the caller never reaches the SQLite store write. On an allowing decision it
 * returns the decision (which still carries provenance evidence).
 *
 * Wire this in front of the SQLite importer store write, e.g.:
 *
 * ```ts
 * assertImporterWriteAllowed({ ...guardContext, request });
 * await store.commitImportedDeclarations(...); // only reached if allowed
 * ```
 */
export function assertImporterWriteAllowed(
  options: EvaluateGuardOptions,
): GuardDecision {
  const decision = evaluateImporterWriteGuard(options);
  if (decision.outcome === 'block') {
    throw new DeclarationMigrationGuardError(decision);
  }
  return decision;
}
